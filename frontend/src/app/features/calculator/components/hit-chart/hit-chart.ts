import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../../../core/i18n/language.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/** Bars for the chance of exactly 0, 1, 2 … hits; bars from `min` on are highlighted. Plain CSS, no chart library. */
@Component({
  selector: 'app-hit-chart',
  imports: [TranslatePipe],
  template: `
    <div class="chart" role="img" [attr.aria-label]="label()">
      @for (b of bars(); track $index) {
        <div class="bar" [class.hit]="$index >= min()">
          <span class="val num">{{ b.text }}</span>
          <span class="fill" [style.height.%]="b.height"></span>
          <span class="k num">{{ $index }}</span>
        </div>
      }
    </div>
    <p class="x">{{ 'Treffer auf der Hand' | t }}</p>
  `,
  styles: `
    :host { display: block; margin-top: var(--cm-space-4); }
    .num { font-variant-numeric: tabular-nums; }
    .chart { display: flex; align-items: end; gap: var(--cm-space-2); height: 180px; }
    .bar { flex: 1; max-width: 72px; height: 100%; display: flex; flex-direction: column; justify-content: end; align-items: center; gap: var(--cm-space-1); }
    .fill { width: 100%; border-radius: 6px 6px 0 0; background: var(--mat-sys-outline-variant); }
    .hit .fill { background: var(--mat-sys-primary); }
    .val { font-size: 11px; color: var(--mat-sys-on-surface-variant); white-space: nowrap; }
    .hit .val { color: var(--mat-sys-on-surface); font-weight: 600; }
    .k { font: 700 var(--cm-text-body) var(--cm-font-brand); }
    .x { margin: var(--cm-space-1) 0 0; font-size: var(--cm-text-sm); color: var(--mat-sys-on-surface-variant); text-align: center; }
  `,
})
export class HitChart {
  private readonly i18n = inject(LanguageService);
  readonly dist = input.required<readonly number[]>();
  readonly min = input(1);
  /** Name of the group, read out before the values. */
  readonly name = input('');

  protected readonly bars = computed(() => {
    const max = Math.max(...this.dist());
    const pct = new Intl.NumberFormat(this.i18n.locale(), { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return this.dist().map((p) => ({ text: pct.format(p), height: max ? Math.max(1, (p / max) * 100) : 0 }));
  });
  protected readonly label = computed(() => this.name() + ': ' + this.bars().map((b, k) => this.i18n.t('genau {k}: {v}', { k, v: b.text })).join(', '));
}
