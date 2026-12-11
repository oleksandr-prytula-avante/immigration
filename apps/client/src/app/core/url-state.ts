import { languageKey, normalizeCitizenshipFilter } from './filtering';
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  type DashboardFilters,
  type SortDirection,
  type SortKey,
  type SortState,
} from './models/country.model';

/**
 * URL query-state sync, ported from the legacy dashboard. Parameter names
 * (q, dnv, language, prCit, prPath, jusSoli, incomeMax, taxMax,
 * citizenshipMax, sort, direction, selected) and legacy aliases
 * (status, nomadTransition, citCategory) are preserved so copied links
 * keep working.
 */

export interface DashboardUrlState {
  filters: DashboardFilters;
  sort: SortState;
  selected: string | null;
}

const VALID_SORT_KEYS: SortKey[] = [
  'country',
  'valid',
  'income',
  'tax',
  'citizenship',
  'jusSoli',
  'citizenshipTrack',
  'nomadTransition',
  'prPath',
];

const VISA_OPTIONS = ['all', 'true', 'false', 'uncertain', 'error'];
const CITIZENSHIP_OPTIONS = [
  'all',
  'confirmed',
  'conditional',
  'unconfirmed',
  'not_available',
  'not_confirmed',
  'not_applicable',
  'research_error',
];
const PR_OPTIONS = [
  'all',
  'confirmed',
  'conditional',
  'unconfirmed',
  'not_available',
  'not_applicable',
  'research_error',
];
const JUS_SOLI_OPTIONS = ['all', 'yes', 'no', 'uncertain'];

type ParamGetter = (name: string) => string | null;

export function parseDashboardQuery(get: ParamGetter): DashboardUrlState {
  const filters: DashboardFilters = { ...DEFAULT_FILTERS };

  const search = get('q');
  if (search !== null) filters.search = search;

  const status = get('dnv') ?? get('status');
  if (status !== null && VISA_OPTIONS.includes(status)) filters.visa = status;

  const language = get('language');
  if (language !== null) filters.language = languageKey(language);

  const citCategory = get('citCategory');
  const citizenshipRaw =
    citCategory && citCategory !== 'all' ? `category:${citCategory}` : get('prCit') ?? get('nomadTransition');
  const citizenship = normalizeCitizenshipFilter(citizenshipRaw);
  if (citizenship && CITIZENSHIP_OPTIONS.includes(citizenship)) {
    filters.citizenship = citizenship;
  }

  const prPath = get('prPath');
  if (prPath !== null && PR_OPTIONS.includes(prPath)) filters.pr = prPath;

  const jusSoli = get('jusSoli');
  if (jusSoli !== null && JUS_SOLI_OPTIONS.includes(jusSoli)) filters.jusSoli = jusSoli;

  for (const name of ['incomeMax', 'taxMax', 'citizenshipMax'] as const) {
    const value = get(name);
    if (value !== null) filters[name] = value;
  }

  // Legacy rule: N/A / error citizenship or PR selections imply "any visa
  // route" unless the URL explicitly carries a visa status.
  if (
    status === null &&
    (filters.citizenship === 'not_applicable' ||
      filters.citizenship === 'research_error' ||
      filters.pr === 'not_applicable' ||
      filters.pr === 'research_error')
  ) {
    filters.visa = 'all';
  }

  const sortParam = get('sort');
  const directionParam = get('direction');
  const sort: SortState = {
    key:
      sortParam !== null && VALID_SORT_KEYS.includes(sortParam as SortKey)
        ? (sortParam as SortKey)
        : DEFAULT_SORT.key,
    direction:
      directionParam === 'asc' || directionParam === 'desc'
        ? (directionParam as SortDirection)
        : DEFAULT_SORT.direction,
  };

  return { filters, sort, selected: get('selected') };
}

export function buildDashboardQueryParams(state: DashboardUrlState): Record<string, string> {
  const params: Record<string, string> = {};
  const set = (name: string, value: string | null | undefined, defaultValue = ''): void => {
    if (value !== null && value !== undefined && value !== '' && value !== defaultValue) {
      params[name] = value;
    }
  };

  set('q', state.filters.search.trim());
  set('dnv', state.filters.visa, 'true');
  set('language', state.filters.language, 'all');
  set('prCit', state.filters.citizenship, 'all');
  set('prPath', state.filters.pr, 'all');
  set('jusSoli', state.filters.jusSoli, 'all');
  set('incomeMax', state.filters.incomeMax);
  set('taxMax', state.filters.taxMax);
  set('citizenshipMax', state.filters.citizenshipMax);
  set('sort', state.sort.key, DEFAULT_SORT.key);
  set('direction', state.sort.direction, DEFAULT_SORT.direction);
  set('selected', state.selected);
  return params;
}

export function dashboardQueryString(state: DashboardUrlState): string {
  return new URLSearchParams(buildDashboardQueryParams(state)).toString();
}
