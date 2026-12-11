/**
 * API contract types mirroring the Nest `CountriesService` responses, which
 * in turn mirror the shared `@immigration/domain` normalized rows.
 */

/** The complete research record of one country (sourced JSON values). */
export type CountryData = Record<string, any>;

export type PillTone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';

/** Normalized PR / citizenship transition as displayed in the dashboard. */
export interface TransitionReview {
  status: string;
  label: string;
  fullLabel?: string;
  tone: PillTone | string;
  rank: number;
  summary?: string;
  description?: string;
  review: Record<string, any> | null;
  [key: string]: any;
}

/** List row returned by `GET /api/countries` (everything except `data`). */
export interface CountryListRow {
  country: string;
  status: 'ok' | 'error';
  availability: string;
  valid: boolean | null;
  selectionValid: boolean;
  confidence: string | null;
  summary: string;
  bestRouteName: string | null;
  bestRouteType: string | null;
  nomadRoute: Record<string, any> | null;
  citizenshipTrack: string;
  citizenshipCategory: string;
  nomadTransition: TransitionReview;
  prTransition: TransitionReview;
  languages: string[];
  jusSoli: boolean | null;
  income: number | null;
  incomeText: string | null;
  tax: number | null;
  taxText: string | null;
  citizenshipYears: number | null;
  citizenshipYearsText: string | null;
  sourceCount: number;
  error: Record<string, any> | null;
  /** Country record notes, kept for text search parity with the legacy dashboard. */
  notes: string;
  /** Static-build detail file name; only present in the GitHub Pages bundle. */
  detailFile?: string;
}

/** Full detail returned by `GET /api/countries/:country`. */
export interface CountryDetail extends CountryListRow {
  data: CountryData;
}

export interface CountriesResponse {
  meta: Record<string, any>;
  source: string;
  results: CountryListRow[];
}

export interface DashboardFilters {
  search: string;
  visa: string;
  language: string;
  citizenship: string;
  pr: string;
  jusSoli: string;
  incomeMax: string;
  taxMax: string;
  citizenshipMax: string;
}

export type SortKey =
  | 'country'
  | 'valid'
  | 'income'
  | 'tax'
  | 'citizenship'
  | 'jusSoli'
  | 'citizenshipTrack'
  | 'nomadTransition'
  | 'prPath';

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

export const DEFAULT_FILTERS: DashboardFilters = {
  search: '',
  visa: 'true',
  language: 'all',
  citizenship: 'all',
  pr: 'all',
  jusSoli: 'all',
  incomeMax: '',
  taxMax: '',
  citizenshipMax: '',
};

export const DEFAULT_SORT: SortState = { key: 'citizenship', direction: 'asc' };
