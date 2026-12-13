import { Component, computed, inject, input } from '@angular/core';
import type { CardInfo } from '../../deck/deck.model';
import { LanguageService } from '../../../core/i18n/language.service';

const BAN: Record<string, { mark: string; label: string; cls: string }> = {
  Forbidden: { mark: '0', label: 'Verboten (TCG)', cls: 'f' },
  Limited: { mark: '1', label: 'Limitiert (TCG)', cls: 'l' },
  'Semi-Limited': { mark: '2', label: 'Semi-limitiert (TCG)', cls: 's' },
};

/**
 * "OCG" for a card not released in the TCG, else null.
 * No "TCG" badge on purpose: YGOPRODeck often lists cards as TCG-only long after their OCG release (e.g. Mimighoul).
 */
export function regionOnly(info: CardInfo | undefined): 'OCG' | null {
  return info?.tcgReleased === false ? 'OCG' : null;
}

/** TCG banlist mark (top left) and region badge (bottom) over a card image; the parent must be position: relative. */
@Component({
  selector: 'app-card-flags',
  template: `
    @if (ban(); as b) {
      <span class="ban {{ b.cls }}" [attr.title]="b.label" role="img" [attr.aria-label]="b.label">{{ b.mark }}</span>
    }
    @if (region(); as r) {
      <span class="region" [attr.title]="r.label" role="img" [attr.aria-label]="r.label">{{ r.short }}</span>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .ban { position: absolute; top: -3px; left: -3px; display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; font: 700 10px/1 var(--cm-font-mono); color: #fff; box-shadow: 0 0 0 1.5px #fff; }
    .f { background: #c62828; }
    .l { background: #e65100; }
    .s { background: #8d6e00; }
    .region { position: absolute; bottom: 1px; left: 50%; translate: -50%; padding: 0 3px; border-radius: 3px; font: 700 8px/12px var(--cm-font-mono); letter-spacing: 0.02em; color: #fff; background: rgb(0 0 0 / 0.75); }
    :host(.big) .ban { top: 4px; left: 4px; width: 22px; height: 22px; font-size: 13px; }
    :host(.big) .region { bottom: 4px; font-size: 10px; line-height: 15px; padding: 0 5px; }
  `,
})
export class CardFlags {
  private readonly i18n = inject(LanguageService);
  readonly info = input<CardInfo | undefined>();
  protected readonly ban = computed(() => {
    const b = BAN[this.info()?.banTcg ?? ''];
    return b && { ...b, label: this.i18n.t(b.label) };
  });
  protected readonly region = computed(() => {
    const r = regionOnly(this.info());
    return r && { short: r, label: this.i18n.t('Nur im OCG') };
  });
}
