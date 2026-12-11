import { describe, expect, it } from 'vitest';
import {
  buildDashboardQueryParams,
  dashboardQueryString,
  parseDashboardQuery,
} from './url-state';
import { DEFAULT_FILTERS, DEFAULT_SORT } from './models/country.model';

const fromQuery = (query: string) => {
  const params = new URLSearchParams(query);
  return parseDashboardQuery((name) => params.get(name));
};

describe('parseDashboardQuery', () => {
  it('defaults to visa=true and citizenship sort without params', () => {
    const state = fromQuery('');
    expect(state.filters).toEqual(DEFAULT_FILTERS);
    expect(state.sort).toEqual(DEFAULT_SORT);
    expect(state.selected).toBeNull();
  });

  it('restores filters, sort and selection from copied URL values', () => {
    const state = fromQuery(
      'q=Alpha&dnv=all&language=English&prCit=confirmed&prPath=unconfirmed&jusSoli=yes&incomeMax=100&taxMax=0&citizenshipMax=2&sort=country&direction=desc&selected=Alpha',
    );
    expect(state.filters).toEqual({
      search: 'Alpha',
      visa: 'all',
      language: 'English',
      citizenship: 'confirmed',
      pr: 'unconfirmed',
      jusSoli: 'yes',
      incomeMax: '100',
      taxMax: '0',
      citizenshipMax: '2',
    });
    expect(state.sort).toEqual({ key: 'country', direction: 'desc' });
    expect(state.selected).toBe('Alpha');
  });

  it('supports legacy aliases status, nomadTransition and citCategory', () => {
    expect(fromQuery('status=false').filters.visa).toBe('false');
    expect(fromQuery('nomadTransition=direct').filters.citizenship).toBe('confirmed');
    expect(fromQuery('citCategory=separate_profile_route').filters.citizenship).toBe('conditional');
    expect(fromQuery('citCategory=no_visa').filters.citizenship).toBe('not_applicable');
  });

  it('N/A citizenship without an explicit visa status resets visa to all', () => {
    expect(fromQuery('prCit=not_applicable').filters.visa).toBe('all');
    expect(fromQuery('prPath=research_error').filters.visa).toBe('all');
    expect(fromQuery('prCit=not_applicable&dnv=false').filters.visa).toBe('false');
  });

  it('ignores invalid sort keys and directions', () => {
    expect(fromQuery('sort=bogus&direction=sideways').sort).toEqual(DEFAULT_SORT);
  });

  it('normalizes the language through languageKey', () => {
    expect(fromQuery('language=Castilian').filters.language).toBe('Spanish');
  });
});

describe('buildDashboardQueryParams', () => {
  it('omits default values', () => {
    expect(
      buildDashboardQueryParams({
        filters: { ...DEFAULT_FILTERS },
        sort: { ...DEFAULT_SORT },
        selected: null,
      }),
    ).toEqual({});
  });

  it('round-trips non-default state through the query string', () => {
    const state = {
      filters: {
        ...DEFAULT_FILTERS,
        search: 'Spain',
        visa: 'all',
        language: 'Spanish',
        citizenship: 'confirmed',
        incomeMax: '2000',
      },
      sort: { key: 'income' as const, direction: 'desc' as const },
      selected: 'Spain',
    };
    const query = dashboardQueryString(state);
    expect(query).toContain('dnv=all');
    expect(query).toContain('sort=income');
    expect(query).toContain('selected=Spain');
    const restored = fromQuery(query);
    expect(restored.filters).toEqual(state.filters);
    expect(restored.sort).toEqual(state.sort);
    expect(restored.selected).toBe('Spain');
  });
});
