import { describe, expect, it } from 'vitest';
import {
  compareDashboardRows,
  filterDashboardRows,
  languageKey,
  normalizeCitizenshipFilter,
  parseMaximum,
} from './filtering';
import {
  DEFAULT_FILTERS,
  type CountryListRow,
  type DashboardFilters,
  type TransitionReview,
} from './models/country.model';

function transition(status: string, rank: number): TransitionReview {
  return { status, label: status.toUpperCase(), tone: 'neutral', rank, review: null };
}

function row(partial: Partial<CountryListRow>): CountryListRow {
  return {
    country: 'Alpha',
    status: 'ok',
    availability: 'current',
    valid: true,
    selectionValid: false,
    confidence: 'high',
    summary: '',
    bestRouteName: 'Digital Nomad Visa',
    bestRouteType: 'digital_nomad',
    nomadRoute: null,
    citizenshipTrack: 'missing',
    citizenshipCategory: 'confirmed',
    nomadTransition: transition('confirmed', 1),
    prTransition: transition('confirmed', 1),
    languages: ['English'],
    jusSoli: false,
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

const filters = (partial: Partial<DashboardFilters> = {}): DashboardFilters => ({
  ...DEFAULT_FILTERS,
  ...partial,
});

describe('filterDashboardRows', () => {
  const rows = [
    row({ country: 'Alpha', income: 100, tax: 0, citizenshipYears: 2, jusSoli: true }),
    row({ country: 'Beta', income: 200, tax: 25, citizenshipYears: 5, languages: ['Spanish'] }),
    row({ country: 'Gamma', tax: 40 }),
    row({ country: 'Delta', income: 0, tax: 0, citizenshipYears: 0, languages: ['Spanish'] }),
  ];

  it('numeric maxima retain real zero and exclude unknown values', () => {
    expect(filterDashboardRows(rows, filters({ visa: 'all', incomeMax: '0' })).map((r) => r.country)).toEqual(['Delta']);
    expect(filterDashboardRows(rows, filters({ visa: 'all', taxMax: '0' })).map((r) => r.country)).toEqual(['Alpha', 'Delta']);
    expect(filterDashboardRows(rows, filters({ visa: 'all', citizenshipMax: '0' })).map((r) => r.country)).toEqual(['Delta']);
  });

  it('composes maxima, language, jus soli and search', () => {
    const composed = filters({
      visa: 'all',
      incomeMax: '100',
      taxMax: '0',
      citizenshipMax: '2',
      language: 'English',
      jusSoli: 'yes',
      search: 'alpha',
    });
    expect(filterDashboardRows(rows, composed).map((r) => r.country)).toEqual(['Alpha']);
    expect(
      filterDashboardRows(rows, { ...composed, jusSoli: 'no' }).map((r) => r.country),
    ).toEqual([]);
  });

  it('separates visa states including uncertain availability and research errors', () => {
    const mixed = [
      row({ country: 'Current', valid: true, availability: 'current' }),
      row({ country: 'Uncertain', valid: null, availability: 'unconfirmed' }),
      row({ country: 'None', valid: false, availability: 'not_available' }),
      row({ country: 'Failed', valid: null, availability: 'research_error', status: 'error' }),
    ];
    expect(filterDashboardRows(mixed, filters({ visa: 'true' })).map((r) => r.country)).toEqual(['Current']);
    expect(filterDashboardRows(mixed, filters({ visa: 'uncertain' })).map((r) => r.country)).toEqual(['Uncertain']);
    expect(filterDashboardRows(mixed, filters({ visa: 'false' })).map((r) => r.country)).toEqual(['None']);
    expect(filterDashboardRows(mixed, filters({ visa: 'error' })).map((r) => r.country)).toEqual(['Failed']);
  });

  it('legacy citizenship filter aliases normalize to canonical statuses', () => {
    expect(normalizeCitizenshipFilter('direct')).toBe('confirmed');
    expect(normalizeCitizenshipFilter('category:separate_profile_route')).toBe('conditional');
    expect(normalizeCitizenshipFilter('category:no_visa')).toBe('not_applicable');
    expect(normalizeCitizenshipFilter('no_citizenship_path')).toBe('not_confirmed');
    expect(normalizeCitizenshipFilter('confirmed')).toBe('confirmed');
  });

  it('not_confirmed citizenship includes conditional, unconfirmed and unavailable', () => {
    const mixed = [
      row({ country: 'Yes', nomadTransition: transition('confirmed', 1) }),
      row({ country: 'Cnd', nomadTransition: transition('conditional', 2) }),
      row({ country: 'Unk', nomadTransition: transition('unconfirmed', 3) }),
      row({ country: 'No', nomadTransition: transition('not_available', 4) }),
    ];
    expect(
      filterDashboardRows(mixed, filters({ visa: 'all', citizenship: 'not_confirmed' })).map(
        (r) => r.country,
      ),
    ).toEqual(['Cnd', 'Unk', 'No']);
  });
});

describe('compareDashboardRows', () => {
  it('keeps missing numeric values last in both directions', () => {
    const low = row({ country: 'Low', income: 100.1 });
    const high = row({ country: 'High', income: 100.4 });
    const unknown = row({ country: 'Unknown' });
    const asc = [unknown, high, low].sort((a, b) =>
      compareDashboardRows(a, b, { key: 'income', direction: 'asc' }),
    );
    expect(asc.map((r) => r.country)).toEqual(['Low', 'High', 'Unknown']);
    const desc = [unknown, high, low].sort((a, b) =>
      compareDashboardRows(a, b, { key: 'income', direction: 'desc' }),
    );
    expect(desc.map((r) => r.country)).toEqual(['High', 'Low', 'Unknown']);
  });

  it('sorts countries alphabetically with direction', () => {
    const rows = [row({ country: 'Spain' }), row({ country: 'Austria' })];
    expect(
      rows
        .sort((a, b) => compareDashboardRows(a, b, { key: 'country', direction: 'asc' }))
        .map((r) => r.country),
    ).toEqual(['Austria', 'Spain']);
  });
});

describe('helpers', () => {
  it('parseMaximum rejects empty, negative and non-finite input', () => {
    expect(parseMaximum('')).toBeNull();
    expect(parseMaximum('  ')).toBeNull();
    expect(parseMaximum('-1')).toBeNull();
    expect(parseMaximum('abc')).toBeNull();
    expect(parseMaximum('0')).toBe(0);
    expect(parseMaximum('100.5')).toBe(100.5);
  });

  it('languageKey strips parentheticals and maps legacy names', () => {
    expect(languageKey('English (official)')).toBe('English');
    expect(languageKey('Castilian')).toBe('Spanish');
    expect(languageKey('Standard Chinese')).toBe('Mandarin Chinese');
  });
});
