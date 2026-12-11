import type { NormalizedCountry } from './dataset-model.js';

export interface DashboardFilters {
  search?: string;
  visa?: string;
  language?: string;
  citizenship?: string;
  pr?: string;
  jusSoli?: string;
  incomeMax?: string | number | null;
  taxMax?: string | number | null;
  citizenshipMax?: string | number | null;
  [key: string]: unknown;
}

export interface DashboardSort {
  key?: string;
  direction?: 'asc' | 'desc';
}

export function normalizeCitizenshipFilter(value: string | null | undefined): string | null | undefined;
export function parseMaximum(value: string | number | null | undefined): number | null;
export function filterDashboardRows(
  rows: NormalizedCountry[],
  filters?: DashboardFilters,
): NormalizedCountry[];
export function compareDashboardRows(
  a: NormalizedCountry,
  b: NormalizedCountry,
  sort?: DashboardSort,
): number;
