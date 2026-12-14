import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { CardFilter, EMPTY_FILTER, FilterKind, NumRange, isFilterActive } from '../../../shared/cards/card-filter';
import { ABILITY, ATTRIBUTES, BAN, KINDS, ListKey, MARKERS, MONSTER, RACES, RangeKey, SPELL, TRAP } from './card-filter-options';

/** Extended filter for the card search: toggle chips and from–to fields; edits the filter model in place. */
@Component({
  selector: 'app-card-filter-panel',
  imports: [TranslatePipe, NgTemplateOutlet, MatButtonModule, MatIconModule],
  template: `
    <ng-template #chips let-key="key" let-opts="opts">
      <div class="chips">
        @for (c of opts; track c.value) {
          <button type="button" class="chip" [attr.aria-pressed]="has(key, c.value)" (click)="toggle(key, c.value)">{{ c.label | t }}</button>
        }
      </div>
    </ng-template>
    <ng-template #range let-key="key" let-label="label" let-step="step" let-max="max">
      <fieldset class="range">
        <legend>{{ label | t }}</legend>
        <input type="number" inputmode="numeric" min="0" [attr.max]="max" [step]="step" [placeholder]="'von' | t" [attr.aria-label]="(label | t) + ' ' + ('von' | t)" [value]="rangeOf(key).min ?? ''" (change)="setRange(key, 'min', $event)" />
        <span aria-hidden="true">–</span>
        <input type="number" inputmode="numeric" min="0" [attr.max]="max" [step]="step" [placeholder]="'bis' | t" [attr.aria-label]="(label | t) + ' ' + ('bis' | t)" [value]="rangeOf(key).max ?? ''" (change)="setRange(key, 'max', $event)" />
      </fieldset>
    </ng-template>

    <label class="text">
      <span>{{ 'Text in der Beschreibung' | t }}</span>
      <input type="search" autocomplete="off" [value]="filter().text" (input)="setText($event)" />
    </label>
    <section>
      <h3>{{ 'Kartenart' | t }}</h3>
      <ng-container *ngTemplateOutlet="chips; context: { key: 'kinds', opts: kinds }" />
    </section>
    @if (show('monster')) {
      <section>
        <h3>{{ 'Monster' | t }}</h3>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'monster', opts: monster }" />
        <h4>{{ 'Merkmale' | t }}</h4>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'ability', opts: ability }" />
        <h4>{{ 'Eigenschaft' | t }}</h4>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'attributes', opts: attributes }" />
        <h4>{{ 'Typ' | t }}</h4>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'races', opts: races }" />
        <div class="ranges">
          <ng-container *ngTemplateOutlet="range; context: { key: 'level', label: 'Stufe / Rang', step: 1, max: 13 }" />
          <ng-container *ngTemplateOutlet="range; context: { key: 'atk', label: 'ATK', step: 100, max: 10000 }" />
          <ng-container *ngTemplateOutlet="range; context: { key: 'def', label: 'DEF', step: 100, max: 10000 }" />
          <ng-container *ngTemplateOutlet="range; context: { key: 'link', label: 'Link-Wert', step: 1, max: 6 }" />
          <ng-container *ngTemplateOutlet="range; context: { key: 'scale', label: 'Pendelbereich', step: 1, max: 13 }" />
        </div>
        <h4>{{ 'Link-Pfeile' | t }}</h4>
        <div class="pad">
          @for (m of markers; track $index) {
            @if (m.value) {
              <button type="button" class="chip" [attr.aria-pressed]="has('markers', m.value)" [attr.aria-label]="('Link-Pfeil' | t) + ' ' + (m.label | t)" (click)="toggle('markers', m.value)">{{ m.arrow }}</button>
            } @else {
              <span></span>
            }
          }
        </div>
      </section>
    }
    @if (show('spell')) {
      <section>
        <h3>{{ 'Zauberkarten' | t }}</h3>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'spell', opts: spell }" />
      </section>
    }
    @if (show('trap')) {
      <section>
        <h3>{{ 'Fallenkarten' | t }}</h3>
        <ng-container *ngTemplateOutlet="chips; context: { key: 'trap', opts: trap }" />
      </section>
    }
    <section>
      <h3>{{ 'Banlist (TCG)' | t }}</h3>
      <ng-container *ngTemplateOutlet="chips; context: { key: 'ban', opts: ban }" />
    </section>
    <button mat-button type="button" class="reset" [disabled]="!active()" (click)="filter.set(empty)"><mat-icon>filter_alt_off</mat-icon>{{ 'Filter zurücksetzen' | t }}</button>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--cm-space-3); padding: var(--cm-space-3); border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; }
    h3, h4, legend, .text span { margin: 0 0 var(--cm-space-1); padding: 0; font: 600 var(--cm-text-sm) var(--cm-font-body); color: var(--mat-sys-on-surface-variant); }
    h3, .text span { text-transform: uppercase; letter-spacing: 0.04em; }
    h4 { margin-top: var(--cm-space-2); }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip { all: unset; box-sizing: border-box; min-height: 30px; padding: 4px 10px; border: 1px solid var(--mat-sys-outline); border-radius: 999px; font-size: var(--cm-text-sm); cursor: pointer; }
    .chip:hover { background: var(--mat-sys-surface-container-high); }
    .chip[aria-pressed='true'] { background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); border-color: transparent; font-weight: 600; }
    .chip:focus-visible { outline: 3px solid var(--mat-sys-primary); outline-offset: 1px; }
    .ranges { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--cm-space-2); margin-top: var(--cm-space-2); }
    .range { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0; padding: 0; border: 0; }
    .range legend { width: 100%; }
    .text { display: flex; flex-direction: column; }
    .range input { width: 0; flex: 1; min-width: 0; }
    .range input, .text input { height: 30px; padding: 0 6px; border: 1px solid var(--mat-sys-outline); border-radius: 6px; background: transparent; color: inherit; font: inherit; }
    .pad { display: grid; grid-template-columns: repeat(3, 36px); gap: 4px; }
    .pad .chip { padding: 0; text-align: center; line-height: 28px; }
    .reset { align-self: flex-start; }
  `,
})
export class CardFilterPanel {
  readonly filter = model.required<CardFilter>();
  protected readonly empty = EMPTY_FILTER;
  protected readonly kinds = KINDS;
  protected readonly monster = MONSTER;
  protected readonly ability = ABILITY;
  protected readonly spell = SPELL;
  protected readonly trap = TRAP;
  protected readonly attributes = ATTRIBUTES;
  protected readonly races = RACES;
  protected readonly markers = MARKERS;
  protected readonly ban = BAN;
  protected readonly active = computed(() => isFilterActive(this.filter()));

  /** A kind's section shows while no kind is picked, or that kind is. */
  protected show(k: FilterKind): boolean {
    const kinds = this.filter().kinds;
    return !kinds.length || kinds.includes(k);
  }

  protected has(key: ListKey, v: string): boolean {
    return (this.filter()[key] as string[]).includes(v);
  }

  protected toggle(key: ListKey, v: string): void {
    this.filter.update((f) => {
      const list = f[key] as string[];
      return { ...f, [key]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] };
    });
  }

  protected setText(e: Event): void {
    const text = (e.target as HTMLInputElement).value;
    this.filter.update((f) => ({ ...f, text }));
  }

  protected rangeOf(key: RangeKey): NumRange {
    return this.filter()[key];
  }

  protected setRange(key: RangeKey, end: keyof NumRange, e: Event): void {
    const raw = (e.target as HTMLInputElement).value.trim();
    const n = raw === '' ? null : Math.max(0, Math.floor(Number(raw)));
    this.filter.update((f) => ({ ...f, [key]: { ...f[key], [end]: Number.isFinite(n) ? n : null } }));
  }
}
