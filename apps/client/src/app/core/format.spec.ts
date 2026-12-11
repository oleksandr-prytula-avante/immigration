import { describe, expect, it } from 'vitest';
import {
  citizenshipCategoryLabel,
  citizenshipTrackDescription,
  citizenshipTrackLabel,
  citizenshipTrackTone,
  citizenshipTransitionTitle,
  formatApplicationUrlType,
  formatBooleanish,
  formatBracketUsd,
  formatCitizenshipTrack,
  formatIncome,
  formatNullable,
  formatResearchQuality,
  formatStatusMeaning,
  formatTax,
  formatYears,
  jusSoliLabel,
  jusSoliTone,
  money,
  periodParts,
  pluralRu,
  prTransitionTitle,
  safeHttpUrl,
  sourcedMoneyParts,
  sourcedParts,
  transitionLabel,
} from './format';
import type { CountryListRow } from './models/country.model';

function row(partial: Partial<CountryListRow>): CountryListRow {
  return {
    country: 'Alpha',
    status: 'ok',
    availability: 'current',
    valid: true,
    selectionValid: false,
    confidence: 'high',
    summary: '',
    bestRouteName: null,
    bestRouteType: null,
    nomadRoute: null,
    citizenshipTrack: 'missing',
    citizenshipCategory: 'confirmed',
    nomadTransition: { status: 'confirmed', label: 'YES', tone: 'good', rank: 1, review: null },
    prTransition: { status: 'confirmed', label: 'YES', tone: 'good', rank: 1, review: null },
    languages: [],
    jusSoli: null,
    income: null,
    incomeText: null,
    tax: null,
    taxText: null,
    citizenshipYears: null,
    citizenshipYearsText: null,
    sourceCount: 0,
    error: null,
    notes: '',
    ...partial,
  };
}

describe('format helpers', () => {
  it('formats money as whole USD in Russian locale', () => {
    expect(money(3500)).toBe('3\u00A0500\u00A0$');
    expect(money(0)).toBe('0\u00A0$');
  });

  it('formats booleanish values in Russian', () => {
    expect(formatBooleanish(true)).toBe('ДА');
    expect(formatBooleanish(false)).toBe('НЕТ');
    expect(formatBooleanish(null)).toBe('НЕ НАЙДЕНО');
    expect(formatBooleanish('uncertain')).toBe('НЕОПРЕДЕЛЁННО');
    expect(formatBooleanish('direct_residence_clock')).toBe('DIRECT RESIDENCE CLOCK');
  });

  it('sourcedParts splits display, notes and source ids', () => {
    expect(
      sourcedParts({ value: 25, notes: 'Top rate', source_ids: ['SRC1'] }, (v) => `${v}%`),
    ).toEqual({ display: '25%', notes: 'Top rate', sourceIds: ['SRC1'] });
    expect(sourcedParts(null)).toEqual({ display: 'Не найдено', notes: null, sourceIds: [] });
    expect(sourcedParts('plain')).toEqual({ display: 'plain', notes: null, sourceIds: [] });
    expect(sourcedParts({ value: null, notes: 'only notes' }).display).toBe('Не найдено');
  });

  it('periodParts prefers numeric values and falls back to recorded text', () => {
    expect(periodParts({ value: 5, notes: 'n' })).toEqual({
      display: '5 лет',
      notes: 'n',
      sourceIds: [],
    });
    expect(periodParts({ value: 1 }).display).toBe('1 год');
    expect(periodParts({ value: 3 }).display).toBe('3 года');
    expect(periodParts({ value: null, notes: 'No fixed term' }).display).toBe('No fixed term');
    expect(periodParts(undefined).display).toBe('Не записано');
  });

  it('safeHttpUrl only allows credential-free http(s) URLs', () => {
    expect(safeHttpUrl('https://example.org/visa')).toBe('https://example.org/visa');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('https://user:pass@example.org')).toBeNull();
    expect(safeHttpUrl(42)).toBeNull();
  });

  it('jus soli label and tone distinguish yes, no and uncertain', () => {
    expect(jusSoliLabel(true)).toBe('ДА');
    expect(jusSoliTone(true)).toBe('good');
    expect(jusSoliLabel(false)).toBe('НЕТ');
    expect(jusSoliTone(false)).toBe('bad');
    expect(jusSoliLabel(null)).toBe('НЕОПРЕДЕЛЁННО');
    expect(jusSoliTone(null)).toBe('warn');
  });

  it('pluralRu agrees nouns with Russian plural rules', () => {
    const forms: [string, string, string] = ['год', 'года', 'лет'];
    expect(pluralRu(1, forms)).toBe('год');
    expect(pluralRu(2, forms)).toBe('года');
    expect(pluralRu(4, forms)).toBe('года');
    expect(pluralRu(5, forms)).toBe('лет');
    expect(pluralRu(11, forms)).toBe('лет');
    expect(pluralRu(21, forms)).toBe('год');
    expect(pluralRu(25, forms)).toBe('лет');
    expect(pluralRu(111, forms)).toBe('лет');
    expect(pluralRu(122, forms)).toBe('года');
    expect(formatYears(1)).toBe('1 год');
    expect(formatYears(7)).toBe('7 лет');
  });

  it('periodParts formats months and destinations in Russian', () => {
    expect(periodParts({ value: 3 }, 'MO').display).toBe('3 мес.');
    expect(periodParts({ value: 12 }, 'MONTHS').display).toBe('12 мес.');
    expect(periodParts({ value: 1 }, 'DESTINATIONS').display).toBe('1 направление');
    expect(periodParts({ value: 2 }, 'DESTINATIONS').display).toBe('2 направления');
    expect(periodParts({ value: 186 }, 'DESTINATIONS').display).toBe('186 направлений');
  });

  it('sourcedMoneyParts and bracket USD use Russian money formatting', () => {
    expect(sourcedMoneyParts({ value: 3500 }).display).toBe('3 500 $ / мес.');
    expect(sourcedMoneyParts(null).display).toBe('USD не найден');
    expect(formatBracketUsd(null)).toBe('USD не найден');
    expect(formatBracketUsd(1000)).toBe('~1 000 $');
    expect(formatNullable(null, (v) => `${v}%`)).toBe('НЕ НАЙДЕНО');
    expect(formatNullable(20, (v) => `${v}%`)).toBe('20%');
  });

  it('transition pill labels and titles are Russian per status', () => {
    expect(transitionLabel('confirmed')).toBe('ДА');
    expect(transitionLabel('conditional')).toBe('УСЛ.');
    expect(transitionLabel('unconfirmed')).toBe('НЕПОДТВ.');
    expect(transitionLabel('not_available')).toBe('НЕТ');
    expect(transitionLabel('not_applicable')).toBe('Н/П');
    expect(transitionLabel('research_error')).toBe('ОШИБКА');

    expect(citizenshipTransitionTitle('confirmed')).toBe('Подтверждённый путь к гражданству');
    expect(citizenshipTransitionTitle('conditional')).toMatch(/условно/i);
    expect(prTransitionTitle('confirmed')).toBe('Подтверждённый путь к ПМЖ');
    expect(prTransitionTitle('not_available')).toBe('Путь к ПМЖ недоступен');
    expect(prTransitionTitle('research_error')).toBe('Ошибка исследования');
    // Citizenship and PR titles differ where the domain meanings differ.
    expect(citizenshipTransitionTitle('confirmed')).not.toBe(prTransitionTitle('confirmed'));
  });

  it('citizenship track and category labels are Russian', () => {
    expect(citizenshipTrackLabel('strong_citizenship_track')).toBe('СИЛЬНЫЙ');
    expect(citizenshipTrackTone('strong_citizenship_track')).toBe('good');
    expect(citizenshipTrackLabel('possible_with_conversion')).toBe('НУЖНА КОНВЕРСИЯ');
    expect(citizenshipTrackLabel('temporary_nomad_only')).toBe('ТОЛЬКО ДЛЯ НОМАДОВ');
    expect(citizenshipTrackLabel('not_valid_for_nomad')).toBe('НЕДЕЙСТВИТЕЛЕН');
    expect(citizenshipTrackLabel('missing')).toBe('НЕ НАЙДЕНО');
    expect(citizenshipTrackDescription('strong_citizenship_track')).toMatch(/полная цепочка/);
    expect(citizenshipTrackDescription('missing')).toMatch(/не сохранён/);

    expect(citizenshipCategoryLabel('confirmed')).toBe('Подтверждённый маршрут');
    expect(citizenshipCategoryLabel('no_visa')).toBe('Нет визы номада');
    expect(citizenshipCategoryLabel('research_error')).toBe('Ошибка исследования');
    expect(citizenshipCategoryLabel('other')).toBe('Неизвестно');
  });

  it('status meaning, research quality and track helpers render Russian text', () => {
    expect(formatStatusMeaning(row({ valid: true }))).toMatch(/^«Да» означает/);
    expect(
      formatStatusMeaning(row({ valid: null, availability: 'unconfirmed' })),
    ).toMatch(/не установлены/);
    expect(formatStatusMeaning(row({ valid: false }))).toMatch(/^«Нет» означает/);

    expect(formatResearchQuality(row({ confidence: 'high', sourceCount: 1 }))).toBe(
      'Качество исследования: HIGH · 1 источник',
    );
    expect(formatResearchQuality(row({ confidence: null, sourceCount: 15 }))).toBe(
      'Качество исследования: НЕ НАЙДЕНО · 15 источников',
    );

    expect(formatCitizenshipTrack(true)).toBe('ДА, ЕСЛИ СОБЛЮДЕНЫ УСЛОВИЯ');
    expect(formatCitizenshipTrack(false)).toMatch(/НЕТ ПОДТВЕРЖДЁННОГО ПУТИ/);
    expect(formatCitizenshipTrack('uncertain')).toBe('НЕЯСНО / НУЖНА КОНВЕРСИЯ');
    expect(formatCitizenshipTrack(undefined)).toBe('НЕ НАЙДЕНО');

    expect(formatApplicationUrlType('direct_application')).toBe('Прямая подача');
    expect(formatApplicationUrlType('official_general_visa_portal')).toBe(
      'Официальный визовый портал',
    );
    expect(formatApplicationUrlType(undefined)).toBe('НЕ НАЙДЕНО');
  });

  it('English variants render English units and labels', () => {
    expect(money(3500, 'en')).toBe('$3,500');
    expect(formatBooleanish(true, 'en')).toBe('YES');
    expect(formatBooleanish(undefined, 'en')).toBe('NOT FOUND');
    expect(formatYears(1, 'en')).toBe('1 year');
    expect(formatYears(2, 'en')).toBe('2 years');
    expect(periodParts({ value: 3 }, 'MO', 'en').display).toBe('3 mo.');
    expect(periodParts({ value: 2 }, 'DESTINATIONS', 'en').display).toBe('2 destinations');
    expect(jusSoliLabel(true, 'en')).toBe('YES');
    expect(jusSoliLabel(null, 'en')).toBe('UNCERTAIN');
    expect(transitionLabel('confirmed', 'en')).toBe('YES');
    expect(transitionLabel('conditional', 'en')).toBe('CND');
    expect(transitionLabel('not_applicable', 'en')).toBe('N/A');
    expect(citizenshipTransitionTitle('confirmed', 'en')).toBe('Confirmed citizenship path');
    expect(prTransitionTitle('not_available', 'en')).toBe('PR path not available');
    expect(citizenshipTrackLabel('strong_citizenship_track', 'en')).toBe('STRONG');
    expect(citizenshipCategoryLabel('no_visa', 'en')).toBe('No nomad visa');
    expect(formatIncome(row({ income: 3500 }), 'en')).toBe('$3,500 / mo.');
    expect(formatTax(row({}), 'en')).toBe('NOT FOUND');
    expect(formatResearchQuality(row({ confidence: 'high', sourceCount: 1 }), 'en')).toBe(
      'Research quality: HIGH · 1 source',
    );
    expect(formatResearchQuality(row({ confidence: 'high', sourceCount: 5 }), 'en')).toBe(
      'Research quality: HIGH · 5 sources',
    );
    expect(formatStatusMeaning(row({ valid: true }), 'en')).toMatch(/^YES means/);
  });

  it('income and tax fall back to recorded text or Russian NOT FOUND', () => {
    expect(formatIncome(row({ income: 3500 }))).toBe('3 500 $ / мес.');
    expect(formatIncome(row({ incomeText: 'порог отдельно' }))).toBe('порог отдельно');
    expect(formatIncome(row({}))).toBe('НЕ НАЙДЕНО');
    expect(formatTax(row({ tax: 25 }))).toBe('25%');
    expect(formatTax(row({ taxText: 'ставка не подтверждена' }))).toBe(
      'ставка не подтверждена',
    );
    expect(formatTax(row({}))).toBe('НЕ НАЙДЕНО');
  });
});
