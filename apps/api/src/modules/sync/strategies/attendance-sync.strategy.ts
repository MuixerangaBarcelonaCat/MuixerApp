import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Observable, Subscriber } from 'rxjs';
import { AttendanceStatus, EventType } from '@muixer/shared';
import { Attendance } from '../../event/attendance.entity';
import { Event } from '../../event/event.entity';
import { Person } from '../../person/person.entity';
import { LegacyApiClient } from '../legacy-api.client';
import { SyncEvent } from '../interfaces/sync-event.interface';
import { XlsxAttendanceRow } from '../interfaces/legacy-event.interface';
import { zonedTimeToUtc } from '../../../common/utils/date.util';

const LATE_CANCEL_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 hours in ms

/**
 * The legacy may write over a row freely when the row has no answer (`respondedAt` null: a note
 * only, or cleared) or when its last answer came from the sync (`respondedAt` ≤ `lastSyncedAt`).
 * Any other row was last answered in MuixerApp: app writes set `respondedAt` to now and never
 * touch `lastSyncedAt`, while the sync sets `respondedAt` to the legacy instant (always before
 * the sync time). `prefix` qualifies the columns (the ON CONFLICT target needs the table name).
 */
const legacyMayWriteSql = (prefix = '') =>
  `(${prefix}"respondedAt" IS NULL OR coalesce(${prefix}"respondedAt" <= ${prefix}"lastSyncedAt", false))`;

/**
 * Conflict-update guard, evaluated against the existing row (the INSERT target), so a write from
 * MuixerApp that lands while the sync runs is respected too:
 * - an ASSISTIT is never touched;
 * - a row the legacy may write (see `legacyMayWriteSql`) takes the legacy answer;
 * - a MuixerApp answer only gives way to a newer legacy answer, and only when it was given before
 *   the event started: from the start on, MuixerApp's answer is the roll call («No ve») and wins.
 */
const UPSERT_GUARD_SQL =
  `"attendances"."status" <> :attended AND (${legacyMayWriteSql('"attendances".')}` +
  ` OR (coalesce(EXCLUDED."respondedAt" > "attendances"."respondedAt", false)` +
  ` AND "attendances"."respondedAt" < :eventStart))`;

/** Stands in for an event with no computable start: no roll-call lock. */
const NO_EVENT_START = new Date('9999-12-31T00:00:00Z');

interface AttendanceWrite {
  person: { id: string };
  event: { id: string };
  status: AttendanceStatus;
  respondedAt: Date | null;
  lastSyncedAt: Date;
}

/**
 * Estratègia de sincronització d'assistència des del legacy APPsistència.
 * Font de dades: fitxers XLSX (GET /assistencia-export/{id}) — no el JSON de /api/assistencies,
 * perquè el XLSX inclou totes les persones (incloent les que no han respost i els "No vinc").
 * Mapeja l'estat `Vinc/Potser/No vinc/null` al AttendanceStatus.
 *
 * Des que l'assistència es passa a MuixerApp, el legacy només aporta la intenció (si algú pensa
 * vindre): la sync no escriu mai `ASSISTIT`, i una fila `ASSISTIT` de MuixerApp no la toca mai,
 * ni l'estat ni cap altre camp. La garantia és a la base de dades (condició a l'escriptura), no
 * només a la lectura prèvia, perquè un check-in pot arribar mentre la sync corre.
 */
@Injectable()
export class AttendanceSyncStrategy {
  private readonly logger = new Logger(AttendanceSyncStrategy.name);

  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Person)
    private readonly personRepository: Repository<Person>,
    private readonly legacyApiClient: LegacyApiClient,
  ) {}

  /** Sincronitza l'assistència d'un sol event per UUID. Fa login al legacy, descarrega el XLSX i fa upsert dels registres. */
  executeSingleEvent(eventId: string): Observable<SyncEvent> {
    return new Observable<SyncEvent>((subscriber) => {
      this.runSingleEventSync(subscriber, eventId).catch((error: Error) => {
        subscriber.next({
          type: 'error',
          entity: 'attendance',
          message: `Error fatal: ${error.message}`,
        });
        subscriber.complete();
      });
    });
  }

  private async runSingleEventSync(subscriber: Subscriber<SyncEvent>, eventId: string): Promise<void> {
    try {
      const event = await this.eventRepository.findOne({ where: { id: eventId } });
      if (!event) {
        subscriber.next({ type: 'error', entity: 'attendance', message: 'Esdeveniment no trobat' });
        subscriber.complete();
        return;
      }

      if (!event.legacyId) {
        subscriber.next({ type: 'error', entity: 'attendance', message: 'Esdeveniment sense legacyId, no es pot sincronitzar' });
        subscriber.complete();
        return;
      }

      subscriber.next({ type: 'start', entity: 'attendance', message: `Sincronitzant assistència de "${event.title}"...` });

      try {
        await this.legacyApiClient.login();
      } catch (err) {
        subscriber.next({ type: 'error', entity: 'attendance', message: `Error de connexió: ${(err as Error).message}` });
        subscriber.complete();
        return;
      }

      const legacyIdMap = await this.buildLegacyIdMap();
      const { matched, unmatched, lateCancel } = await this.syncEventAttendance(subscriber, event, legacyIdMap);

      subscriber.next({
        type: 'complete',
        entity: 'attendance',
        message: `Assistència sincronitzada per "${event.title}". Registres: ${matched}, Baixes tardanes: ${lateCancel}, Sense match: ${unmatched}`,
        detail: { matched, unmatched, lateCancel },
      });
    } finally {
      subscriber.complete();
    }
  }

  async syncAll(subscriber: Subscriber<SyncEvent>, events: Event[]): Promise<void> {
    subscriber.next({
      type: 'progress',
      entity: 'attendance',
      message: `Sincronitzant assistència de ${events.length} esdeveniments...`,
    });

    const legacyIdMap = await this.buildLegacyIdMap();
    let totalMatched = 0;
    let totalUnmatched = 0;
    let totalLateCancel = 0;

    for (const [i, event] of events.entries()) {
      try {
        const { matched, unmatched, lateCancel } = await this.syncEventAttendance(subscriber, event, legacyIdMap);
        totalMatched += matched;
        totalUnmatched += unmatched;
        totalLateCancel += lateCancel;

        const parts = [`${event.title}: ${matched} registres`];
        if (lateCancel > 0) parts.push(`${lateCancel} baixes tardanes`);
        if (unmatched > 0) parts.push(`${unmatched} sense match`);

        subscriber.next({
          type: 'progress',
          entity: 'attendance',
          current: i + 1,
          total: events.length,
          message: parts.join(', '),
          ...(unmatched > 0 || lateCancel > 0 ? { detail: { unmatched, lateCancel } } : {}),
        });
      } catch (err) {
        subscriber.next({
          type: 'error',
          entity: 'attendance',
          message: `Error sincronitzant assistència de "${event.title}": ${(err as Error).message}`,
        });
      }
    }

    subscriber.next({
      type: 'progress',
      entity: 'attendance',
      message: `Assistència sincronitzada. Registres: ${totalMatched}, Baixes tardanes: ${totalLateCancel}, Sense match: ${totalUnmatched}`,
      detail: { matched: totalMatched, unmatched: totalUnmatched, lateCancel: totalLateCancel },
    });
  }

  private async syncEventAttendance(
    subscriber: Subscriber<SyncEvent>,
    event: Event,
    legacyIdMap: Map<string, Person>,
  ): Promise<{ matched: number; unmatched: number; lateCancel: number }> {
    const rows = await this.legacyApiClient.getAssistenciesXlsx(event.legacyId!);
    const syncTimestamp = new Date();
    const attendedPersonIds = await this.findAttendedPersonIds(event.id);

    // Use Map to deduplicate by personId (last entry wins — most recent response)
    const attendanceMap = new Map<string, AttendanceWrite>();

    const clearedPersonIds = new Set<string>();
    let unmatched = 0;

    for (const row of rows) {
      const person = legacyIdMap.get(row.legacyPersonId);
      if (!person) {
        unmatched++;
        this.logger.warn(`No person match for legacyPersonId=${row.legacyPersonId} (${row.personLabel})`);
        continue;
      }

      // An ASSISTIT marked in MuixerApp is ground truth: the legacy never touches that row.
      if (attendedPersonIds.has(person.id)) continue;

      const respondedAt = this.parseTimestamp(row.instant);
      const status = this.mapAttendanceStatus(row.estat, event.eventType);

      // No row ≡ PENDENT: someone with no answer gets no row created (see `clearAnswers`).
      if (status === AttendanceStatus.PENDENT && !respondedAt) {
        attendanceMap.delete(person.id);
        clearedPersonIds.add(person.id);
        continue;
      }

      // Overwrites if duplicate — last entry wins
      clearedPersonIds.delete(person.id);
      attendanceMap.set(person.id, {
        person: { id: person.id },
        event: { id: event.id },
        status,
        respondedAt,
        lastSyncedAt: syncTimestamp,
      });
    }

    const attendanceBatch = Array.from(attendanceMap.values());

    const eventStartMs = this.getEventStartMs(event);
    await this.upsertGuarded(attendanceBatch, eventStartMs === null ? NO_EVENT_START : new Date(eventStartMs));
    await this.clearAnswers(event.id, [...clearedPersonIds], syncTimestamp);

    const matched = attendanceBatch.length;
    await this.updateNotesOnCreate(event.id, rows, legacyIdMap, attendedPersonIds);
    const lateCancel = await this.recalculateSummary(event);
    return { matched, unmatched, lateCancel };
  }

  /**
   * Batch insert-or-update in one query. The conflict update only applies where `UPSERT_GUARD_SQL`
   * allows it, so ASSISTIT rows and answers given in MuixerApp are decided in the database, not
   * on a read taken before the write.
   */
  private async upsertGuarded(batch: AttendanceWrite[], eventStart: Date): Promise<void> {
    if (batch.length === 0) return;
    await this.attendanceRepository
      .createQueryBuilder()
      .insert()
      .into(Attendance)
      .values(batch)
      .orUpdate(['status', 'respondedAt', 'lastSyncedAt'], ['personId', 'eventId'], {
        overwriteCondition: {
          where: UPSERT_GUARD_SQL,
          parameters: { attended: AttendanceStatus.ASSISTIT, eventStart },
        },
      })
      .execute();
  }

  private async findAttendedPersonIds(eventId: string): Promise<Set<string>> {
    const attended = await this.attendanceRepository.find({
      where: { event: { id: eventId }, status: AttendanceStatus.ASSISTIT },
      relations: ['person'],
    });
    return new Set(attended.map((a) => a.person.id));
  }

  /**
   * An answer cleared back to blank in the legacy app resets the local row to PENDENT. Rows are
   * only updated, never created, and their notes are kept. A blank legacy answer never clears an
   * ASSISTIT nor an answer given in MuixerApp.
   */
  private async clearAnswers(eventId: string, personIds: string[], syncTimestamp: Date): Promise<void> {
    if (personIds.length === 0) return;
    await this.attendanceRepository
      .createQueryBuilder()
      .update(Attendance)
      .set({ status: AttendanceStatus.PENDENT, respondedAt: null, lastSyncedAt: syncTimestamp })
      .where(`"eventId" = :eventId AND "personId" IN (:...personIds) AND status <> :attended AND ${legacyMayWriteSql()}`, {
        eventId,
        personIds,
        attended: AttendanceStatus.ASSISTIT,
      })
      .execute();
  }

  /**
   * Sets notes only for newly created attendance records (no existing notes).
   * Preserves user-edited notes on re-sync per spec §5.9. ASSISTIT rows are never touched.
   * Uses batch update with CASE expression for efficiency.
   */
  private async updateNotesOnCreate(
    eventId: string,
    rows: XlsxAttendanceRow[],
    legacyIdMap: Map<string, Person>,
    attendedPersonIds: Set<string>,
  ): Promise<void> {
    const rowsWithNotes = rows.filter((r) => r.notes);
    if (rowsWithNotes.length === 0) return;

    // Build person-to-notes map for valid rows
    const notesMap = new Map<string, string>();
    for (const row of rowsWithNotes) {
      const person = legacyIdMap.get(row.legacyPersonId);
      if (person && row.notes && !attendedPersonIds.has(person.id)) {
        notesMap.set(person.id, row.notes);
      }
    }

    if (notesMap.size === 0) return;

    // Single batch update using CASE WHEN for all notes
    const personIds = Array.from(notesMap.keys());
    let caseClause = 'CASE "personId"';
    const params: Record<string, string> = { eventId, attended: AttendanceStatus.ASSISTIT };

    personIds.forEach((personId, i) => {
      caseClause += ` WHEN :pid${i} THEN :note${i}`;
      params[`pid${i}`] = personId;
      params[`note${i}`] = notesMap.get(personId)!;
    });
    caseClause += ' END';

    await this.attendanceRepository
      .createQueryBuilder()
      .update(Attendance)
      .set({ notes: () => caseClause })
      .where('"eventId" = :eventId AND "personId" IN (:...personIds) AND notes IS NULL AND status <> :attended', {
        ...params,
        personIds,
      })
      .execute();
  }

  /**
   * Normalizes raw XLSX estat values into a canonical form.
   * Handles transport variants: 'Vinc amb autocar', 'Vinc amb cotxe' → 'Vinc'
   */
  private normalizeEstat(estat: string | null): 'Vinc' | 'No vinc' | 'Potser' | null {
    if (!estat) return null;
    if (estat.startsWith('Vinc')) return 'Vinc';
    if (estat === 'No vinc') return 'No vinc';
    if (estat === 'Potser') return 'Potser';
    this.logger.warn(`Unknown estat value: "${estat}", treating as null`);
    return null;
  }

  /**
   * The legacy answer is an intention, never an attendance: attendance is taken in MuixerApp
   * (tablet, «Passa llista», the performance sweep), so this never returns ASSISTIT and the
   * mapping is the same before and after the event.
   *
   * For an ASSAIG the legacy app only offers 'Potser vinc' as the affirmative answer (upcoming
   * rehearsals export zero 'Vinc'), so 'Potser' counts as ANIRE. For an ACTUACIO 'Vinc' exists,
   * so 'Potser' is a genuine maybe → PENDENT.
   */
  mapAttendanceStatus(estat: XlsxAttendanceRow['estat'], eventType: EventType): AttendanceStatus {
    const normalized = this.normalizeEstat(estat);
    if (normalized === 'Vinc') return AttendanceStatus.ANIRE;
    if (normalized === 'No vinc') return AttendanceStatus.NO_VAIG;
    if (normalized === 'Potser' && eventType === EventType.ASSAIG) return AttendanceStatus.ANIRE;
    return AttendanceStatus.PENDENT;
  }

  computeIsLateCancel(respondedAt: Date | null, eventStartMs: number | null): boolean {
    if (!respondedAt || !eventStartMs) return false;
    const respondedMs = respondedAt.getTime();
    return respondedMs >= eventStartMs - LATE_CANCEL_WINDOW_MS && respondedMs <= eventStartMs;
  }

  private async buildLegacyIdMap(): Promise<Map<string, Person>> {
    const allPersons = await this.personRepository.find();
    const map = new Map<string, Person>();

    for (const person of allPersons) {
      // Old syncs could leave an inactive duplicate on the same legacyId: the active one wins.
      if (person.legacyId && (person.isActive || !map.has(person.legacyId))) {
        map.set(person.legacyId, person);
      }
    }

    this.logger.log(`Legacy ID map built: ${map.size} persons with legacyId (of ${allPersons.length} total)`);
    return map;
  }

  private getEventStartMs(event: Event): number | null {
    const dateStr = event.date instanceof Date
      ? event.date.toISOString().split('T')[0]
      : String(event.date);

    // startTime is a Europe/Madrid wall-clock time; the server runs in UTC.
    const dt = zonedTimeToUtc(dateStr, event.startTime || '23:59');
    return isNaN(dt.getTime()) ? null : dt.getTime();
  }

  parseTimestamp(timestamp: string | null): Date | null {
    if (!timestamp) return null;
    const match = timestamp.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
    if (!match) return null;
    const [, day, month, year, hours, minutes, seconds] = match;
    // The legacy exports Europe/Madrid wall-clock times.
    return new Date(zonedTimeToUtc(`${year}-${month}-${day}`, `${hours}:${minutes}`).getTime() + Number(seconds) * 1000);
  }

  private async recalculateSummary(event: Event): Promise<number> {
    const attendances = await this.attendanceRepository.find({
      where: { event: { id: event.id } },
      relations: ['person'],
    });

    const eventStartMs = this.getEventStartMs(event);
    const lateCancel = attendances.filter(
      (a) => a.status === AttendanceStatus.NO_VAIG && this.computeIsLateCancel(a.respondedAt, eventStartMs),
    ).length;

    const summary = {
      confirmed: attendances.filter((a) => a.status === AttendanceStatus.ANIRE).length,
      declined: attendances.filter((a) => a.status === AttendanceStatus.NO_VAIG).length,
      pending: attendances.filter((a) => a.status === AttendanceStatus.PENDENT).length,
      attended: attendances.filter((a) => a.status === AttendanceStatus.ASSISTIT).length,
      lateCancel,
      children: attendances.filter(
        (a) =>
          [AttendanceStatus.ANIRE, AttendanceStatus.ASSISTIT].includes(a.status) &&
          a.person.isXicalla,
      ).length,
      childrenAttended: attendances.filter(
        (a) => a.status === AttendanceStatus.ASSISTIT && a.person.isXicalla,
      ).length,
      total: attendances.length,
    };

    await this.eventRepository.update(event.id, { attendanceSummary: summary });
    return lateCancel;
  }
}
