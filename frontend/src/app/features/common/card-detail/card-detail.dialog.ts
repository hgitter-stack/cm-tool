import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { CardNameService } from '../../../core/cards/card-name.service';
import { CardInfo } from '../../../shared/deck/deck.model';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../core/i18n/language.service';

export interface CardDetailData {
  /** Passcode, any artwork of the card. */
  id: string;
}

interface Fact {
  label: string;
  value: string;
}

/** Stats and effect text of one card. Loads the text once if the cache predates it. */
@Component({
  selector: 'app-card-detail',
  imports: [MatDialogModule, MatButtonModule, TranslatePipe],
  template: `
    @if (info(); as c) {
      <h2 mat-dialog-title>{{ c.name }}</h2>
      <mat-dialog-content>
        <div class="body">
          @if (c.imageUrl) {
            <img class="art" [src]="c.imageUrl" alt="" width="240" height="350" />
          }
          <div class="text">
            @if (c.nameDe) {
              <p class="de">{{ c.nameDe }}</p>
            }
            <p class="type">{{ c.type }}</p>
            @if (facts().length) {
              <dl class="facts">
                @for (f of facts(); track f.label) {
                  <dt>{{ f.label | t }}</dt>
                  <dd class="num">{{ f.value }}</dd>
                }
              </dl>
            }
            @if (loading()) {
              <p class="hint">{{ 'Kartentext wird geladen …' | t }}</p>
            } @else if (c.descDe ?? c.desc; as text) {
              <p class="desc">{{ text }}</p>
            } @else {
              <p class="hint">{{ 'Kein Kartentext verfügbar.' | t }}</p>
            }
          </div>
        </div>
      </mat-dialog-content>
    } @else {
      <h2 mat-dialog-title>{{ 'Unbekannte Karte' | t }}</h2>
      <mat-dialog-content>
        <p class="hint">{{ loading() ? ('Karte wird geladen …' | t) : ('Zu „{id}“ gibt es keine Kartendaten.' | t: { id: data.id }) }}</p>
      </mat-dialog-content>
    }
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'Schließen' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    h2 { font-family: var(--cm-font-brand); }
    .body { display: grid; grid-template-columns: minmax(180px, 240px) 1fr; gap: var(--cm-space-5); align-items: start; }
    @media (max-width: 560px) { .body { grid-template-columns: 1fr; } }
    .art { width: 100%; height: auto; aspect-ratio: 421 / 614; border-radius: 12px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.3); }
    .de, .type, .hint { margin: 0; color: var(--mat-sys-on-surface-variant); }
    .type { font-weight: 600; }
    .facts { display: grid; grid-template-columns: auto 1fr; gap: var(--cm-space-1) var(--cm-space-3); margin: var(--cm-space-3) 0; }
    .facts dt { color: var(--mat-sys-on-surface-variant); }
    .facts dd { margin: 0; font-weight: 600; }
    .num { font-variant-numeric: tabular-nums; }
    .desc { margin: var(--cm-space-3) 0 0; white-space: pre-line; line-height: 1.5; }
  `,
})
export class CardDetailDialog {
  protected readonly data = inject<CardDetailData>(MAT_DIALOG_DATA);
  private readonly cards = inject(CardNameService);
  private readonly i18n = inject(LanguageService);

  protected readonly info = computed<CardInfo | undefined>(() => this.cards.infoOf(this.data.id));
  protected readonly loading = signal(false);

  protected readonly facts = computed<Fact[]>(() => {
    const c = this.info();
    if (!c) return [];
    const out: Fact[] = [];
    if (c.attribute) out.push({ label: this.i18n.t('Attribut'), value: c.attribute });
    if (c.race) out.push({ label: this.i18n.t('Typ'), value: c.race });
    if (c.level !== undefined) out.push({ label: this.i18n.t(/xyz/i.test(c.type) ? 'Rang' : 'Stufe'), value: String(c.level) });
    if (c.linkval !== undefined) out.push({ label: this.i18n.t('Link-Wert'), value: String(c.linkval) });
    if (c.scale !== undefined) out.push({ label: this.i18n.t('Skala'), value: String(c.scale) });
    if (c.atk !== undefined) out.push({ label: this.i18n.t('ATK'), value: String(c.atk) });
    if (c.def !== undefined) out.push({ label: this.i18n.t('DEF'), value: String(c.def) });
    if (c.archetype) out.push({ label: this.i18n.t('Archetyp'), value: c.archetype });
    if (c.banTcg) out.push({ label: this.i18n.t('TCG-Status'), value: c.banTcg });
    return out;
  });

  constructor() {
    if (this.cards.infoOf(this.data.id)?.desc === undefined) {
      this.loading.set(true);
      void this.cards.ensureDetails([this.data.id]).finally(() => this.loading.set(false));
    }
  }
}
