import { TestBed } from '@angular/core/testing';
import { Directionality } from '@angular/cdk/bidi';
import { EN } from './en';
import { YI } from './yi';
import { LANG_KEY, LanguageService, interpolate } from './language.service';

describe('LanguageService', () => {
  beforeEach(() => localStorage.clear());

  it('shows German by default and fills placeholders', () => {
    const i18n = TestBed.inject(LanguageService);
    TestBed.tick();
    expect(i18n.active()).toBe('de');
    expect(i18n.t('{n} Karten eingelesen.', { n: 3 })).toBe('3 Karten eingelesen.');
    expect(document.documentElement.lang).toBe('de');
  });

  it('switches to English, stores the choice and falls back to German for unknown texts', async () => {
    const i18n = TestBed.inject(LanguageService);
    i18n.toggle();
    await i18n.load();
    TestBed.tick();
    expect(i18n.active()).toBe('en');
    expect(i18n.t('Abbrechen')).toBe('Cancel');
    expect(i18n.t('{n} Karten eingelesen.', { n: 3 })).toBe('3 cards read.');
    expect(i18n.t('Gibt es nicht')).toBe('Gibt es nicht');
    expect(localStorage.getItem(LANG_KEY)).toBe('"en"');
    expect(document.documentElement.lang).toBe('en');
  });

  it('restores a stored English choice and ignores junk', () => {
    localStorage.setItem(LANG_KEY, '"en"');
    expect(TestBed.inject(LanguageService).lang()).toBe('en');
    TestBed.resetTestingModule();
    localStorage.setItem(LANG_KEY, '"fr"');
    expect(TestBed.inject(LanguageService).lang()).toBe('de');
  });

  it('switches the hidden Yiddish mode on and off, right to left', async () => {
    const i18n = TestBed.inject(LanguageService);
    i18n.setHidden(true);
    await i18n.load();
    TestBed.tick();
    expect(i18n.active()).toBe('yi');
    expect(i18n.t('Abbrechen')).toBe('אָפּשטעלן');
    expect(i18n.locale()).toBe('en-GB');
    expect(document.documentElement.dir).toBe('rtl');
    expect(TestBed.inject(Directionality).value).toBe('rtl');
    // the visible button leads back to German
    i18n.toggle();
    TestBed.tick();
    expect(i18n.active()).toBe('de');
    expect(document.documentElement.dir).toBe('ltr');
    expect(TestBed.inject(Directionality).value).toBe('ltr');
  });

  it('keeps every placeholder of a German text in its translations', () => {
    const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [de, en] of Object.entries(EN)) expect(names(en), de).toBe(names(de));
    for (const [de, yi] of Object.entries(YI)) expect(names(yi), de).toBe(names(de));
    expect(interpolate('{a} und {b}', { a: 1 })).toBe('1 und {b}');
  });
});
