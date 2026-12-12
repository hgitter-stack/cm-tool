import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to dark and mirrors it to <html>', () => {
    TestBed.inject(ThemeService);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('toggles and stores the choice', () => {
    const theme = TestBed.inject(ThemeService);
    theme.toggle();
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('"light"');
  });

  it('restores a stored light theme and ignores junk', () => {
    localStorage.setItem(THEME_KEY, '"light"');
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
    TestBed.resetTestingModule();
    localStorage.setItem(THEME_KEY, '"purple"');
    expect(TestBed.inject(ThemeService).theme()).toBe('dark');
  });
});
