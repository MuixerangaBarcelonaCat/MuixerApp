import { TestBed } from '@angular/core/testing';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { RankingCardComponent, RankingRow } from './ranking-card.component';

const rows = (n: number): RankingRow[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `r${i}`,
    label: `Nom ${i + 1}`,
    count: n - i,
  }));

const SEASONS = [
  { id: 's1', name: '2024-25' },
  { id: 's2', name: '2025-26' },
];

describe('RankingCardComponent', () => {
  const setup = (data: RankingRow[], extra: Record<string, unknown> = {}) => {
    TestBed.configureTestingModule({ providers: [allLucideIconsProvider] });
    const fixture = TestBed.createComponent(RankingCardComponent);
    const ref = fixture.componentRef;
    ref.setInput('title', 'Persones');
    ref.setInput('rows', data);
    ref.setInput('seasons', SEASONS);
    ref.setInput('scope', null);
    ref.setInput('searchLabel', 'Cerca persones');
    for (const [k, v] of Object.entries(extra)) ref.setInput(k, v);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const labels = () =>
      Array.from(el.querySelectorAll('[data-testid="ranking-label"]')).map(
        (n) => n.textContent?.trim(),
      );
    const more = () =>
      el.querySelector<HTMLButtonElement>(
        '[data-testid="ranking-more"] button',
      );
    const search = async (text: string) => {
      const input = el.querySelector<HTMLInputElement>('input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, labels, more, search };
  };

  it("shows 10 rows with a position and the count, then 10 more per «Veure'n més»", () => {
    const { fixture, el, labels, more } = setup(rows(25));
    expect(labels()).toHaveLength(10);
    expect(el.querySelector('li')?.textContent).toContain('25');
    more()!.click();
    fixture.detectChanges();
    expect(labels()).toHaveLength(20);
    more()!.click();
    fixture.detectChanges();
    expect(labels()).toHaveLength(25);
    expect(more()).toBeNull();
  });

  it("has no «Veure'n més» with 10 rows or fewer", () => {
    expect(setup(rows(10)).more()).toBeNull();
  });

  it('searches ignoring case and accents, and a new search resets the expansion', async () => {
    const data = [
      ...rows(14),
      { id: 'x', label: 'Çarça', count: 1 },
      { id: 'y', label: 'Núria', count: 1 },
    ];
    const { fixture, labels, more, search } = setup(data);
    more()!.click();
    fixture.detectChanges();
    expect(labels()).toHaveLength(16);

    await search('carca');
    expect(labels()).toEqual(['Çarça']);
    await search('NURIA');
    expect(labels()).toEqual(['Núria']);
    await search('');
    expect(labels()).toHaveLength(10);
  });

  it('shows an empty state when nothing matches', async () => {
    const { el, search } = setup(rows(3));
    await search('zzz');
    expect(el.querySelector('lib-empty-state')?.textContent).toContain(
      'No hi ha resultats.',
    );
  });

  it('renders tabs, emits the chosen one and resets search and expansion when the tab changes', async () => {
    const { fixture, el, labels, more, search } = setup(rows(25), {
      tabs: [
        { id: 'a', label: 'Assajos' },
        { id: 'b', label: 'Actuacions' },
      ],
      activeTab: 'a',
    });
    const emitted: string[] = [];
    fixture.componentInstance.tabChange.subscribe((t) => emitted.push(t));
    more()!.click();
    await search('nom 2');
    const tab = Array.from(
      el.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((t) => t.textContent?.includes('Actuacions'))!;
    tab.click();
    expect(emitted).toEqual(['b']);

    fixture.componentRef.setInput('activeTab', 'b');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input')!.value).toBe('');
    expect(labels()).toHaveLength(10);
  });

  it('renders a second tab row, emits its choice and resets search and expansion when it changes', async () => {
    const { fixture, el, labels, more, search } = setup(rows(25), {
      tabs: [{ id: 'a', label: 'Assajos' }],
      activeTab: 'a',
      subTabs: [
        { id: 'all', label: 'Totes les alçades' },
        { id: '4', label: '4 pisos' },
      ],
      activeSubTab: 'all',
    });
    const emitted: string[] = [];
    fixture.componentInstance.subTabChange.subscribe((t) => emitted.push(t));
    expect(el.querySelectorAll('lib-tabs')).toHaveLength(2);
    more()!.click();
    await search('nom 2');
    Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'))
      .find((t) => t.textContent?.includes('4 pisos'))!
      .click();
    expect(emitted).toEqual(['4']);

    fixture.componentRef.setInput('activeSubTab', '4');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input')!.value).toBe('');
    expect(labels()).toHaveLength(10);
  });

  it('has a single tab row without subTabs', () => {
    const { el } = setup(rows(3), { tabs: [{ id: 'a', label: 'Assajos' }] });
    expect(el.querySelectorAll('lib-tabs')).toHaveLength(1);
  });

  it('forwards the scope pager and resets search and expansion when the scope changes', async () => {
    const { fixture, el, labels, more } = setup(rows(25));
    const emitted: (string | null)[] = [];
    fixture.componentInstance.scopeChange.subscribe((s) => emitted.push(s));
    more()!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>(
      '[data-testid="scope-prev"] button',
    )!.click();
    expect(emitted).toEqual(['s2']);

    fixture.componentRef.setInput('scope', 's2');
    fixture.detectChanges();
    expect(labels()).toHaveLength(10);
  });

  it('dims the list while loading', () => {
    const { el } = setup(rows(3), { loading: true });
    expect(el.querySelector('.opacity-60')).not.toBeNull();
  });
});
