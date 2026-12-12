import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

export interface BarSegment {
  label: string;
  count: number;
  /** Any CSS colour, e.g. var(--cm-card-effect). */
  color: string;
}

/** Stacked horizontal bar with a legend. Segments with count 0 are skipped. */
@Component({
  selector: 'app-distribution-bar',
  imports: [TranslatePipe],
  templateUrl: './distribution-bar.html',
  styleUrl: './distribution-bar.scss',
})
export class DistributionBar {
  private readonly i18n = inject(LanguageService);
  readonly segments = input.required<readonly BarSegment[]>();
  /** What the bar shows, for screen readers, e.g. "Main Deck nach Kartentyp". */
  readonly label = input.required<string>();

  protected readonly visible = computed(() => this.segments().filter((s) => s.count > 0));
  protected readonly summary = computed(
    () => `${this.label()}: ${this.visible().map((s) => `${this.i18n.t(s.label)} ${s.count}`).join(', ') || this.i18n.t('leer')}`,
  );
}
