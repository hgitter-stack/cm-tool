import { DOCUMENT } from '@angular/common';
import { Directionality } from '@angular/cdk/bidi';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { StorageService } from '../storage/storage.service';

/** 'yi' (Yiddish, right to left) is hidden: only the secret code in the prices tab switches it on. */
export type Lang = 'de' | 'en' | 'yi';
const LANGS: readonly Lang[] = ['de', 'en', 'yi'];
export const LANG_KEY = 'cmLang';
export type Dict = Readonly<Record<string, string>>;
export type Params = Readonly<Record<string, string | number>>;
/** Translation function; plain functions take one so they stay testable without Angular. */
export type Translate = (de: string, params?: Params) => string;

/** Fills `{name}` placeholders. Without a translation this is the German text with its values. */
export function interpolate(text: string, params?: Params): string {
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}

/**
 * UI language. German is the source language: texts are written in German and German is the lookup key,
 * so `t('Speichern')` gives "Save" in English and the German text itself otherwise (or when a text is missing).
 * The other languages' texts (`en.ts`, `yi.ts`) only load when chosen, so the initial bundle stays small.
 * Placeholders: `t('{n} Karten', { n: 3 })`.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly storage = inject(StorageService);
  private readonly doc = inject(DOCUMENT);
  private readonly dir = inject(Directionality);
  private readonly dicts = signal<Partial<Record<Lang, Dict>>>({});
  private readonly loading = new Map<Lang, Promise<void>>();

  /** The chosen language (stored). */
  readonly lang = signal<Lang>(this.restore());
  /** The language actually shown: a chosen language only once its texts have loaded. */
  readonly active = computed<Lang>(() => {
    const l = this.lang();
    return l === 'de' || this.dicts()[l] ? l : 'de';
  });
  /** Language for Intl formatting: browsers hardly know Yiddish formats, so it formats like English. */
  readonly formatLang = computed<'de' | 'en'>(() => (this.active() === 'de' ? 'de' : 'en'));
  /** For Intl formatting (numbers, dates). */
  readonly locale = computed(() => (this.formatLang() === 'en' ? 'en-GB' : 'de-DE'));
  readonly rtl = computed(() => this.active() === 'yi');

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.storage.write(LANG_KEY, lang);
      void this.load();
    });
    effect(() => {
      const html = this.doc.documentElement;
      const dir = this.rtl() ? 'rtl' : 'ltr';
      html.lang = this.active();
      html.dir = dir;
      // Material reads the direction from the root Directionality, which only looks at <html dir> once at startup
      if (this.dir.value !== dir) {
        this.dir.valueSignal.set(dir);
        this.dir.change.emit(dir);
      }
    });
  }

  /** The visible button: German and English. From Yiddish it goes back to German. */
  toggle(): void {
    this.lang.update((l) => (l === 'de' ? 'en' : 'de'));
  }

  /** The secret codes in the prices tab: Yiddish on, or back to German. */
  setHidden(on: boolean): void {
    if (on) this.lang.set('yi');
    else if (this.lang() === 'yi') this.lang.set('de');
  }

  /** Loads the chosen language's texts. Awaited at startup so a stored choice never flashes German. */
  load(): Promise<void> {
    const lang = this.lang();
    if (lang === 'de' || this.dicts()[lang]) return Promise.resolve();
    let p = this.loading.get(lang);
    if (!p) {
      const file = lang === 'en' ? import('./en').then((m) => m.EN) : import('./yi').then((m) => m.YI);
      p = file.then(
        (dict) => this.dicts.update((d) => ({ ...d, [lang]: dict })),
        (e) => {
          this.loading.delete(lang);
          console.warn('Texte konnten nicht geladen werden', e);
        },
      );
      this.loading.set(lang, p);
    }
    return p;
  }

  /** Translates a German UI text. Reads signals, so templates and computed() follow a language switch. */
  t(de: string, params?: Params): string {
    const lang = this.active();
    const dict = lang === 'de' ? undefined : this.dicts()[lang];
    return interpolate(dict?.[de] ?? de, params);
  }

  private restore(): Lang {
    const v = this.storage.read(LANG_KEY);
    return LANGS.includes(v as Lang) ? (v as Lang) : 'de';
  }
}
