import { Component, ChangeDetectionStrategy, computed, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { LucideAngularModule, Info, UserCheck, Grid3X3 } from 'lucide-angular';
import { EventService } from '../../services/event.service';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { AlertComponent, ToastService, TabsComponent, TabDef, ButtonComponent, BadgeComponent, CardComponent, ICON_XICALLA, ICON_PERSONA, ICON_ESTADISTIQUES, DOMAIN_ICONS } from '@muixer/ui';
import { EventFormModalComponent } from '../event-form-modal/event-form-modal.component';
import { EventNotesPanelComponent } from '../event-notes-panel/event-notes-panel.component';
import { AttendanceListComponent } from '../attendance-list/attendance-list.component';
import { EventParticipationComponent } from '../event-participation/event-participation.component';
import { SegmentManagerComponent } from '../segment-manager/segment-manager.component';
import { StatCardComponent } from '../../../../shared/components/data/stat-card/stat-card.component';
import { NodeAssignmentService, LockStatus } from '../../../pinyes/services/node-assignment.service';
import { EventDetail, EventType, AttendanceSummary, SyncEvent } from '../../models/event.model';
import { getAdultsCount } from '../event-list/event-list.component';
import { AttendanceStatus, attendanceGroupLabel, EventPhase, getEventPhase, isArrivalPhase, isStartedPhase, PerformanceMetadata, RehearsalMetadata, UserRole } from '@muixer/shared';
import { environment } from '../../../../../environments/environment';
import { saveBlob } from '../../../../core/utils/save-blob.util';
import { openPendingTab, showBlobInTab } from '../../../../core/utils/blob-tab.util';

type SyncState = 'idle' | 'running' | 'complete' | 'error';

/** Sections of the event page, each on its own tab and deep-linkable via `?tab=`. */
export type EventDetailTab = 'resum' | 'pinyes' | 'assistencia' | 'participacio';

export const EVENT_DETAIL_TABS: readonly EventDetailTab[] = [
  'resum',
  'pinyes',
  'assistencia',
  'participacio',
];

@Component({
  selector: 'app-event-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideAngularModule,
    AlertComponent,
    TabsComponent,
    ButtonComponent,
    BadgeComponent,
    CardComponent,
    EventFormModalComponent,
    EventNotesPanelComponent,
    StatCardComponent,
    SegmentManagerComponent,
    AttendanceListComponent,
    EventParticipationComponent,
  ],
  templateUrl: './event-detail.component.html',
})
export class EventDetailComponent implements OnInit, OnDestroy {
  readonly ICON_XICALLA = ICON_XICALLA;
  readonly ICON_PERSONA = ICON_PERSONA;
  readonly ICON_ESTADISTIQUES = ICON_ESTADISTIQUES;
  readonly UserCheck = UserCheck;
  readonly DOMAIN_ICONS = DOMAIN_ICONS;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  private get listBase(): string {
    return this.event()?.eventType === EventType.ACTUACIO ? '/performances' : '/rehearsals';
  }
  private readonly eventService = inject(EventService);
  private readonly nodeAssignmentService = inject(NodeAssignmentService);

  readonly EventType = EventType;

  isAdmin = computed(() => this.authService.userRole() === UserRole.ADMIN);

  event = signal<EventDetail | null>(null);
  loading = signal(true);

  showEditModal = signal(false);

  deleting = signal(false);
  deleteError = signal<string | null>(null);

  printing = signal(false);

  syncState = signal<SyncState>('idle');
  syncMessage = signal('');

  lockStatus = signal<LockStatus | null>(null);
  isEventLocked = computed(() => this.lockStatus()?.locked ?? false);
  private syncEventSource: EventSource | null = null;

  readonly activeTab = signal<EventDetailTab>('pinyes');

  readonly tabDefs: TabDef[] = [
    { id: 'resum', label: 'Resum', icon: Info },
    { id: 'pinyes', label: 'Pinyes i Figures', icon: DOMAIN_ICONS.FIGURA },
    { id: 'assistencia', label: 'Assistència', icon: UserCheck },
    { id: 'participacio', label: 'Participació', icon: Grid3X3 },
  ];

  /**
   * Tabs are mounted lazily on first visit and then kept alive (hidden) so that
   * switching back does not refetch or lose the filters the user had set.
   */
  private readonly visitedTabs = signal<ReadonlySet<EventDetailTab>>(new Set(['pinyes']));

  /** The notes panel already persisted the value; mirror it locally instead of refetching. */
  onNotesSaved(notes: string | null): void {
    this.event.update((ev) => (ev ? { ...ev, notes } : ev));
  }

  hasVisited(tab: EventDetailTab): boolean {
    return this.visitedTabs().has(tab);
  }

  /** The event day is over. */
  isPast = computed(() => this.phase() === 'after');

  /** Before the event day / on it before the start / started / after it (Valencia time): drives the attendance labels and controls. */
  phase = computed<EventPhase>(() => {
    const ev = this.event();
    return ev ? getEventPhase(ev.date, ev.startTime) : 'before';
  });

  /** From the event day on the counts are arrivals; before it, confirmations. */
  arrivals = computed(() => isArrivalPhase(this.phase()));

  /** The main stat card: arrivals from the event day on, confirmations before it. */
  mainStat = computed(() => {
    const ev = this.event();
    if (!ev) return null;
    const phase = this.phase();
    const arrivals = this.arrivals();
    return {
      label: attendanceGroupLabel(arrivals ? AttendanceStatus.ASSISTIT : AttendanceStatus.ANIRE, phase),
      value: arrivals ? ev.attendanceSummary.attended : ev.attendanceSummary.confirmed,
    };
  });

  /**
   * From the event day until it is over the main card counts arrivals, which is 0 until the roll call starts.
   * This card keeps the people who answered «Vinc» (still to arrive) plus those already here visible.
   */
  signedUpStat = computed(() => {
    const ev = this.event();
    if (!ev || !this.arrivals() || this.isPast()) return null;
    return { label: 'Apuntats', value: ev.attendanceSummary.confirmed + ev.attendanceSummary.attended };
  });

  attendanceRatio = computed(() => {
    const ev = this.event();
    if (!ev || ev.attendanceSummary.total === 0) return 0;
    const numerator = this.arrivals() ? ev.attendanceSummary.attended : ev.attendanceSummary.confirmed;
    return Math.round((numerator / ev.attendanceSummary.total) * 100);
  });

  adultsCount = computed(() => {
    const ev = this.event();
    if (!ev) return 0;
    return getAdultsCount(ev.attendanceSummary, this.arrivals());
  });

  rehearsalMetadata = computed((): RehearsalMetadata | null => {
    const ev = this.event();
    if (!ev || ev.eventType !== EventType.ASSAIG) return null;
    return ev.metadata as RehearsalMetadata;
  });

  performanceMetadata = computed((): PerformanceMetadata | null => {
    const ev = this.event();
    if (!ev || ev.eventType !== EventType.ACTUACIO) return null;
    return ev.metadata as PerformanceMetadata;
  });

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;

    const tabParam = this.route.snapshot.queryParams?.['tab'] as EventDetailTab | undefined;
    if (tabParam && EVENT_DETAIL_TABS.includes(tabParam)) {
      this.activeTab.set(tabParam);
      this.visitedTabs.update((visited) => new Set(visited).add(tabParam));
    }

    this.loadEvent(id);
  }

  setTab(tab: string): void {
    this.activeTab.set(tab as EventDetailTab);
    this.visitedTabs.update((visited) => new Set(visited).add(tab as EventDetailTab));
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private loadEvent(id: string) {
    this.loading.set(true);
    this.eventService.getOne(id).subscribe({
      next: (ev) => {
        this.event.set(ev);
        this.loading.set(false);
        this.nodeAssignmentService.getLockStatus(id).subscribe({
          next: (status) => this.lockStatus.set(status),
        });
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate([this.listBase]);
      },
    });
  }

  onEventUpdated(updated: EventDetail) {
    this.event.set(updated);
    this.showEditModal.set(false);
    this.toast.success('Esdeveniment actualitzat correctament.');
  }

  /** The attendance tab recalculated the summary — keep the stat cards and Resum in sync. */
  onSummaryChanged(summary: AttendanceSummary) {
    this.event.update((ev) => (ev ? { ...ev, attendanceSummary: summary } : ev));
  }

  goToConfirmation() {
    const ev = this.event();
    if (!ev) return;
    this.router.navigate(['/events', ev.id, 'confirmation']);
  }


  /**
   * Shows the printable summary (header, notes, segments) the API renders as a PDF in a new tab,
   * through the browser's own viewer, so checking or printing it doesn't save a file each time.
   * It is downloaded instead where the browser has no PDF viewer (`pdfViewerEnabled` is false on
   * Android Chrome) or the popup blocker refuses the tab.
   */
  printSummary() {
    const ev = this.event();
    if (!ev || this.printing()) return;

    // Opened before the request, while still inside the click — see `openPendingTab`.
    const tab = navigator.pdfViewerEnabled === true ? openPendingTab("S'està generant el resum...") : null;

    this.printing.set(true);
    this.eventService.downloadSummaryPdf(ev.id).subscribe({
      next: ({ blob, filename }) => {
        this.printing.set(false);
        if (tab) {
          showBlobInTab(tab, blob);
        } else {
          saveBlob(blob, filename);
        }
      },
      error: () => {
        this.printing.set(false);
        tab?.close();
        this.toast.error("No s'ha pogut generar el PDF. Torneu a provar-ho més tard.");
      },
    });
  }

  deleteEvent() {
    const ev = this.event();
    if (!ev) return;
    if (!confirm(`Segur que vols eliminar "${ev.title}"? Aquesta acció no es pot desfer.`)) return;

    this.deleting.set(true);
    this.deleteError.set(null);
    this.eventService.remove(ev.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toast.success('Esdeveniment eliminat correctament.');
        this.router.navigate([this.listBase]);
      },
      error: (err) => {
        this.deleting.set(false);
        if (err?.status === 409) {
          const msg = 'No es pot eliminar un event que té registres d\'assistència.';
          this.deleteError.set(msg);
          this.toast.error(msg);
        } else {
          const msg = 'Error en eliminar l\'esdeveniment.';
          this.deleteError.set(msg);
          this.toast.error(msg);
        }
      },
    });
  }

  syncAttendance() {
    const ev = this.event();
    if (!ev || !ev.isSynced) return;

    if (!this.isAdmin()) {
      this.syncState.set('error');
      this.syncMessage.set('No teniu permisos d\'administrador per a executar la sincronització.');
      return;
    }

    const token = this.authService.getAccessToken();
    if (!token) {
      this.syncState.set('error');
      this.syncMessage.set('No s\'ha pogut obtenir el token d\'autenticació.');
      return;
    }

    this.syncState.set('running');
    this.syncMessage.set('Connectant...');

    const url = `${environment.apiUrl}/sync/events/${ev.id}/attendance?token=${encodeURIComponent(token)}`;
    this.syncEventSource = new EventSource(url);

    this.syncEventSource.onmessage = (msg) => {
      const syncEvent: SyncEvent = JSON.parse(msg.data as string);
      this.syncMessage.set(syncEvent.message);

      if (syncEvent.type === 'complete') {
        this.syncState.set('complete');
        this.closeSyncEventSource();
        this.loadEvent(ev.id);
      } else if (syncEvent.type === 'error') {
        this.syncState.set('error');
        this.closeSyncEventSource();
      }
    };

    this.syncEventSource.onerror = (err) => {
      const target = err.target as EventSource;
      if (target.readyState === EventSource.CLOSED) {
        this.syncMessage.set('No teniu permisos d\'administrador per a executar la sincronització.');
      } else {
        this.syncMessage.set('Error de connexió amb el servidor');
      }
      this.syncState.set('error');
      this.closeSyncEventSource();
    };
  }

  private closeSyncEventSource() {
    if (this.syncEventSource) {
      this.syncEventSource.close();
      this.syncEventSource = null;
    }
  }

  ngOnDestroy() {
    this.closeSyncEventSource();
  }

  goBack() {
    this.router.navigate([this.listBase]);
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('ca-ES', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  getSummaryForDisplay(summary: AttendanceSummary) {
    const phase = this.phase();
    const arrivals = isArrivalPhase(phase);
    const label = (status: AttendanceStatus) => attendanceGroupLabel(status, phase);
    const adults = getAdultsCount(summary, arrivals);
    return [
      {
        label: label(arrivals ? AttendanceStatus.ASSISTIT : AttendanceStatus.ANIRE),
        value: arrivals ? summary.attended : summary.confirmed,
        icon: 'UserCheck',
        iconClass: 'text-success',
        hidden: false,
      },
      {
        label: label(AttendanceStatus.ANIRE),
        value: summary.confirmed,
        icon: 'UserMinus',
        iconClass: isStartedPhase(phase) ? 'text-warning' : 'text-success',
        hidden: !arrivals,
      },
      {
        label: label(AttendanceStatus.NO_VAIG),
        value: summary.declined,
        icon: 'UserX',
        iconClass: 'text-error',
        hidden: false,
      },
      {
        label: 'Baixes tardanes',
        value: summary.lateCancel,
        icon: 'AlertCircle',
        iconClass: 'text-warning',
        hidden: !arrivals || summary.lateCancel === 0,
      },
      {
        label: label(AttendanceStatus.PENDENT),
        value: summary.pending,
        icon: 'Clock',
        iconClass: 'text-base-content/40',
        hidden: false,
      },
      {
        label: 'Adults',
        value: adults,
        icon: ICON_PERSONA,
        iconClass: 'text-primary',
        hidden: false,
      },
      {
        label: 'Xicalla',
        value: summary.children,
        icon: ICON_XICALLA,
        iconClass: 'text-info',
        hidden: false,
      },
      {
        label: 'Total',
        value: summary.total,
        icon: 'UsersRound',
        iconClass: 'text-base-content',
        hidden: false,
      },
    ].filter((row) => !row.hidden);
  }
}
