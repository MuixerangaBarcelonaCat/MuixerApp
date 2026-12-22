import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { TabDef, TabsComponent } from '@muixer/ui';
import { PageHeaderComponent } from '../../../shared/components/data/page-header/page-header.component';
import { SeasonService } from '../../events/services/season.service';
import {
  DEFAULT_STATISTICS_FILTERS,
  DEFAULT_STATISTICS_TAB,
  STATISTICS_TAB_IDS,
  StatisticsTabId,
  tabFromQueryParams,
} from './statistics-filters.util';
import { GeneralTabComponent } from './general-tab/general-tab.component';
import { FiguresTabComponent } from './figures-tab/figures-tab.component';
import { PersonsTabComponent } from './persons-tab/persons-tab.component';
import { DirectionsTabComponent } from './directions-tab/directions-tab.component';
import { EventsTabComponent } from './events-tab/events-tab.component';

const TABS: Record<StatisticsTabId, string> = {
  general: 'General',
  figures: 'Figures',
  persons: 'Persones',
  events: 'Events',
  directions: 'Direccions',
};

/** Technician-only statistics page: only the tab (and the open figure) live in the URL. */
@Component({
  selector: 'app-statistics-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TabsComponent,
    PageHeaderComponent,
    GeneralTabComponent,
    FiguresTabComponent,
    PersonsTabComponent,
    DirectionsTabComponent,
    EventsTabComponent,
  ],
  templateUrl: './statistics-page.component.html',
})
export class StatisticsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seasonService = inject(SeasonService);

  readonly activeTab = toSignal(
    this.route.queryParamMap.pipe(map(tabFromQueryParams)),
    {
      initialValue: DEFAULT_STATISTICS_TAB,
    },
  );

  /** General has no page filters: every chart and ranking card carries its own season selector. */
  protected readonly generalFilters = DEFAULT_STATISTICS_FILTERS;

  protected readonly seasons = toSignal(
    this.seasonService.getAll().pipe(
      map((response) => response.data),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  /** Oldest first, as the pagers want them. */
  protected readonly seasonsAscending = computed(() =>
    [...this.seasons()].sort((a, b) => a.startDate.localeCompare(b.startDate)),
  );

  protected readonly currentSeason = toSignal(
    this.seasonService.getCurrent().pipe(catchError(() => of(null))),
    {
      initialValue: null,
    },
  );

  protected readonly tabs: TabDef[] = STATISTICS_TAB_IDS.map((id) => ({
    id,
    label: TABS[id],
  }));

  selectTab(tab: string): void {
    if (!(STATISTICS_TAB_IDS as readonly string[]).includes(tab)) return;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: tab === DEFAULT_STATISTICS_TAB ? {} : { tab },
    });
  }
}
