import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  InputComponent,
  TabsComponent,
  TabDef,
} from '@muixer/ui';
import { Search } from 'lucide-angular';
import { ScopePagerComponent } from '../shared/scope-pager.component';

/** One row of a ranking: the name and how many times. */
export interface RankingRow {
  id: string;
  label: string;
  count: number;
}

const PAGE = 10;

/** Lower case without accents, so «carca» finds «Çarça». */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * A ranking in one card: optional tabs (and a second row of sub-tabs), a «Total · season» pager, a search box and the rows (10 at
 * a time with «Veure'n més»). Search and expansion start over when a tab or the scope changes.
 */
@Component({
  selector: 'app-ranking-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormsModule,
    InputComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  template: `
    <div class="[&_.card]:h-full" data-testid="ranking-card">
      <lib-card [title]="title()">
        <div class="mb-3 flex flex-col gap-2">
          @if (tabs().length > 0 || subTabs().length > 0) {
            <div
              class="flex flex-wrap items-center gap-x-3 gap-y-2"
              data-testid="ranking-filters"
            >
              @if (tabs().length > 0) {
                <lib-tabs
                  [tabs]="tabs()"
                  [activeId]="activeTab() ?? tabs()[0].id"
                  [ariaLabel]="title()"
                  (activeIdChange)="tabChange.emit($event)"
                />
              }
              @if (subTabs().length > 0) {
                <span
                  class="hidden h-5 w-px bg-base-300 sm:block"
                  aria-hidden="true"
                ></span>
                <lib-tabs
                  [tabs]="subTabs()"
                  [activeId]="activeSubTab() ?? subTabs()[0].id"
                  [ariaLabel]="title() + ' (segon nivell)'"
                  (activeIdChange)="subTabChange.emit($event)"
                />
              }
            </div>
          }
          <app-scope-pager
            [seasons]="seasons()"
            [value]="scope()"
            (valueChange)="scopeChange.emit($event)"
          />
          <lib-input
            size="sm"
            [ariaLabel]="searchLabel()"
            [placeholder]="searchLabel() + '...'"
            [icon]="SearchIcon"
            [ngModel]="search()"
            (ngModelChange)="onSearch($event ?? '')"
          />
        </div>
        <div [class.opacity-60]="loading()">
          @if (matches().length === 0) {
            <lib-empty-state message="No hi ha resultats." />
          } @else {
            <ol class="divide-y divide-base-200">
              @for (row of visible(); track row.id; let index = $index) {
                <li class="flex items-baseline gap-3 py-1.5 text-sm">
                  <span class="w-6 text-right text-base-content/60">{{
                    row.position
                  }}</span>
                  <span
                    class="min-w-0 flex-1 truncate"
                    data-testid="ranking-label"
                    >{{ row.label }}</span
                  >
                  <span class="font-semibold tabular-nums">{{
                    row.count
                  }}</span>
                </li>
              }
            </ol>
            @if (matches().length > limit()) {
              <div class="mt-2 flex justify-center" data-testid="ranking-more">
                <lib-button
                  variant="neutral"
                  ghost
                  size="sm"
                  (clicked)="limit.set(limit() + PAGE)"
                  >Veure'n més</lib-button
                >
              </div>
            }
          }
        </div>
      </lib-card>
    </div>
  `,
})
export class RankingCardComponent {
  protected readonly SearchIcon = Search;
  protected readonly PAGE = PAGE;

  readonly title = input.required<string>();
  readonly rows = input.required<RankingRow[]>();
  readonly tabs = input<TabDef[]>([]);
  readonly activeTab = input<string | null>(null);
  /** Optional second tab row under `tabs`. */
  readonly subTabs = input<TabDef[]>([]);
  readonly activeSubTab = input<string | null>(null);
  /** Oldest first. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  /** Season id, or null for the whole history. */
  readonly scope = input.required<string | null>();
  readonly loading = input(false);
  readonly searchLabel = input.required<string>();

  readonly tabChange = output<string>();
  readonly subTabChange = output<string>();
  readonly scopeChange = output<string | null>();

  protected readonly search = linkedSignal<unknown, string>({
    source: () => [this.activeTab(), this.activeSubTab(), this.scope()],
    computation: () => '',
  });
  protected readonly limit = linkedSignal<unknown, number>({
    source: () => [
      this.activeTab(),
      this.activeSubTab(),
      this.scope(),
      this.search(),
    ],
    computation: () => PAGE,
  });

  /** Positions come from the full ranking, so a search keeps each row's real place. */
  protected readonly matches = computed(() => {
    const needle = normalize(this.search().trim());
    return this.rows()
      .map((row, index) => ({ ...row, position: index + 1 }))
      .filter((row) => !needle || normalize(row.label).includes(needle));
  });
  protected readonly visible = computed(() =>
    this.matches().slice(0, this.limit()),
  );

  protected onSearch(text: string): void {
    this.search.set(text);
  }
}
