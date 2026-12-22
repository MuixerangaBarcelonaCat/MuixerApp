import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChartBar, StatisticsBarChartComponent } from './bar-chart.component';

const BARS: ChartBar[] = [
  {
    label: '2024-25',
    segments: [{ value: 40, tone: 'primary' }],
    notes: [{ text: '+3', tone: 'success' }],
  },
  {
    label: '2025-26',
    segments: [{ value: 80, tone: 'primary' }],
    caption: '8 xic.',
  },
];

describe('StatisticsBarChartComponent', () => {
  const render = (bars: ChartBar[], extra: Record<string, unknown> = {}) => {
    TestBed.configureTestingModule({ imports: [StatisticsBarChartComponent] });
    const fixture = TestBed.createComponent(StatisticsBarChartComponent);
    fixture.componentRef.setInput('bars', bars);
    for (const [key, value] of Object.entries(extra))
      fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture;
  };

  const el = (f: ComponentFixture<StatisticsBarChartComponent>) =>
    f.nativeElement as HTMLElement;
  const bars = (f: ComponentFixture<StatisticsBarChartComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLElement>('[data-testid="chart-bar"]'),
    );
  const segments = (bar: HTMLElement) =>
    Array.from(bar.querySelectorAll<HTMLElement>('[data-segment]'));

  it('draws one bar per entry with its value on top, label, caption and notes', () => {
    const fixture = render(BARS);

    expect(bars(fixture)).toHaveLength(2);
    expect(
      bars(fixture)[0]
        .querySelector('[data-testid="chart-value"]')
        ?.textContent?.trim(),
    ).toBe('40');
    expect(bars(fixture)[1].textContent).toContain('2025-26');
    expect(bars(fixture)[1].textContent).toContain('8 xic.');
    expect(
      bars(fixture)[0].querySelector('.text-success')?.textContent?.trim(),
    ).toBe('+3');
  });

  it('scales heights to the tallest bar', () => {
    const fixture = render(BARS);

    expect(segments(bars(fixture)[0])[0].style.height).toBe('50%');
    expect(segments(bars(fixture)[1])[0].style.height).toBe('100%');
  });

  it('mutes every bar but the last by default, and keeps the tones without highlightLast', () => {
    const highlighted = render(BARS);
    expect(segments(bars(highlighted)[0])[0].className).toContain(
      'bg-base-content/20',
    );
    expect(segments(bars(highlighted)[1])[0].className).toContain('bg-primary');

    TestBed.resetTestingModule();
    const plain = render(BARS, { highlightLast: false });
    expect(segments(bars(plain)[0])[0].className).toContain('bg-primary');
  });

  it('stacks segments and shows their total on top', () => {
    const fixture = render(
      [
        {
          label: 'set.',
          segments: [
            { value: 6, tone: 'primary' },
            { value: 2, tone: 'success' },
          ],
        },
      ],
      { highlightLast: false },
    );

    expect(
      bars(fixture)[0]
        .querySelector('[data-testid="chart-value"]')
        ?.textContent?.trim(),
    ).toBe('8');
    expect(segments(bars(fixture)[0]).map((s) => s.style.height)).toEqual([
      '75%',
      '25%',
    ]);
  });

  it('grouped: one column per segment with its own value, and a dash for a missing one', () => {
    const fixture = render(
      [
        {
          label: 'set.',
          segments: [
            { value: 30, tone: 'primary' },
            { value: null, tone: 'accent' },
          ],
        },
        {
          label: 'oct.',
          segments: [
            { value: 15, tone: 'primary' },
            { value: 60, tone: 'accent' },
          ],
        },
      ],
      { highlightLast: false, grouped: true },
    );

    const values = Array.from(
      bars(fixture)[0].querySelectorAll('[data-testid="chart-value"]'),
    ).map((v) => v.textContent?.trim());
    expect(values).toEqual(['30', '–']);
    expect(segments(bars(fixture)[0]).map((s) => s.style.height)).toEqual([
      '50%',
      '0%',
    ]);
    expect(segments(bars(fixture)[1])[1].className).toContain('bg-accent');
  });

  it('pads notes and captions so every bar keeps the same baseline', () => {
    const fixture = render(BARS);
    const lines = (bar: HTMLElement) =>
      bar.querySelectorAll('[data-testid="chart-line"]').length;

    // One note slot + one caption slot on each bar, filled or blank.
    expect(bars(fixture).map(lines)).toEqual([2, 2]);
  });

  it('survives all-zero values without dividing by zero', () => {
    const fixture = render([
      { label: 'set.', segments: [{ value: 0, tone: 'primary' }] },
    ]);

    expect(segments(bars(fixture)[0])[0].style.height).toBe('0%');
  });

  it('shows the unit and scales to a fixed max', () => {
    const fixture = render(
      [{ label: 'a', segments: [{ value: 50, tone: 'primary' }] }],
      { unit: '%', max: 100 },
    );
    const bar = bars(fixture)[0];
    expect(bar.textContent).toContain('50%');
    expect(bar.getAttribute('aria-label')).toBe('a: 50%');
    expect(segments(bar)[0].style.height).toBe('50%');
  });

  describe('stacked readability', () => {
    const STACK: ChartBar[] = [
      {
        label: 'oct.',
        details: '3 entrades, 2 eixides',
        segments: [
          { value: 40, tone: 'primary', name: 'adults' },
          { value: 8, tone: 'success', name: 'xicalla' },
          { value: 1, tone: 'muted', name: 'no informat' },
        ],
      },
    ];

    it('prints the value inside each segment tall enough, not the tiny ones', () => {
      const fixture = render(STACK, { highlightLast: false });
      const texts = segments(bars(fixture)[0]).map((s) =>
        s.textContent?.trim(),
      );
      expect(texts).toEqual(['40', '8', '']);
    });

    it('names every segment in the aria-label and adds the total and the details', () => {
      const fixture = render(STACK, { highlightLast: false });
      expect(bars(fixture)[0].getAttribute('aria-label')).toBe(
        'oct.: adults 40, xicalla 8, no informat 1; total 49; 3 entrades, 2 eixides',
      );
    });

    it('is focusable and carries the same text as a tooltip', () => {
      const fixture = render(STACK, { highlightLast: false });
      const tip = bars(fixture)[0].querySelector<HTMLElement>('.tooltip')!;
      expect(tip.getAttribute('tabindex')).toBe('0');
      expect(tip.getAttribute('data-tip')).toBe(
        'oct.: adults 40 · xicalla 8 · no informat 1 · total 49 · 3 entrades, 2 eixides',
      );
    });

    it('emphasizes the label of the last bar without muting the others', () => {
      const fixture = render([...STACK, { ...STACK[0], label: 'nov.' }], {
        highlightLast: false,
        emphasizeLast: true,
      });
      const label = (i: number) =>
        bars(fixture)[i].querySelector('[data-testid="chart-label"]')!;
      expect(label(0).className).not.toContain('font-bold');
      expect(label(1).className).toContain('font-bold');
      expect(segments(bars(fixture)[0])[0].className).toContain('bg-primary');
    });
  });
});
