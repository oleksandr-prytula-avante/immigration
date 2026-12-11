/** A full country record from the research dataset (sourced JSON values). */
export type CountryData = Record<string, any>;

/** One source as captured by the research pipeline. */
export interface CountrySource {
  id?: string;
  title?: string;
  url?: string;
  [key: string]: any;
}

export type TransitionStatus =
  | 'confirmed'
  | 'conditional'
  | 'unconfirmed'
  | 'not_available'
  | 'not_applicable'
  | 'research_error';

export type TransitionTone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';

/** Normalized PR / citizenship transition as displayed by the dashboard. */
export interface TransitionReview {
  status: TransitionStatus;
  label: string;
  fullLabel?: string;
  tone: TransitionTone;
  rank: number;
  summary?: string;
  description?: string;
  review: Record<string, any> | null;
  [key: string]: any;
}

/** Row produced by {@link normalizeResults} — the API/dashboard projection of a country. */
export interface NormalizedCountry {
  country: string;
  status: 'ok' | 'error';
  data: CountryData;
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
}

/** Raw dataset document or bare results array accepted by the dashboard. */
export type DatasetDocument =
  | CountryData[]
  | { meta?: Record<string, any>; results: Array<Record<string, any>> };

/**
 * Validates a dataset document (shape, dates, numeric ranges, duplicate
 * countries) and projects every entry to a {@link NormalizedCountry}.
 * Throws `Error` with a human-readable message on invalid input.
 */
export function normalizeResults(json: unknown): NormalizedCountry[];

export function numberValue(sourcedValue: any): number | null;
export function recordedPeriodText(item: any): string | null;
export function matchesMaximum(value: number | null, maximum: number | null): boolean;
export function compareNullableNumbers(a: number | null, b: number | null, direction?: number): number;
export function safeHttpUrl(value: unknown): string | null;
export function languageKey(value: unknown): string;
