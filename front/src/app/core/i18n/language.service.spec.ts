import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LanguageService } from './language.service';
import { translations } from './translations';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(async () => {
    localStorage.removeItem('immigration-dashboard-lang');
    await TestBed.configureTestingModule({}).compileComponents();
    service = TestBed.inject(LanguageService);
  });

  it('defaults from storage or browser language and switches both ways', () => {
    const initial = service.current();
    expect(['ru', 'en']).toContain(initial);

    service.set('en');
    expect(service.current()).toBe('en');
    expect(service.t('metrics.total')).toBe('Countries in dataset');
    expect(localStorage.getItem('immigration-dashboard-lang')).toBe('en');

    service.set('ru');
    expect(service.current()).toBe('ru');
    expect(service.t('metrics.total')).toBe('Стран в датасете');
    expect(localStorage.getItem('immigration-dashboard-lang')).toBe('ru');
  });

  it('interpolates parameters', () => {
    service.set('ru');
    expect(service.t('status.loadedFile', { name: 'data.json' })).toBe('Загружен файл: data.json');
    service.set('en');
    expect(service.t('status.loadedFile', { name: 'data.json' })).toBe('Loaded file: data.json');
  });

  it('keeps a missing parameter placeholder intact', () => {
    service.set('en');
    expect(service.t('status.loadedFile')).toBe('Loaded file: {name}');
  });
});

describe('translations dictionary', () => {
  it('has identical key sets and non-empty values in both languages', () => {
    const ruKeys = Object.keys(translations.ru).sort();
    const enKeys = Object.keys(translations.en).sort();
    expect(enKeys).toEqual(ruKeys);
    expect(ruKeys.length).toBeGreaterThan(100);
    for (const lang of ['ru', 'en'] as const) {
      for (const [key, value] of Object.entries(translations[lang])) {
        expect(value.trim(), `${lang}:${key}`).not.toBe('');
      }
    }
  });

  it('translated values actually differ between languages', () => {
    expect(translations.ru['app.title']).not.toBe(translations.en['app.title']);
    expect(translations.ru['filter.search']).toBe('Поиск');
    expect(translations.en['filter.search']).toBe('Search');
  });
});
