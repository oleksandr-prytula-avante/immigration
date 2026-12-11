import type {
  CountryListRow,
  DashboardFilters,
  SortState,
} from './models/country.model';

/**
 * Client-side filtering/sorting over normalized rows.
 * Ported faithfully from `@immigration/domain` filter-model (which the
 * research tooling and node tests use) so the uploaded-file mode behaves
 * exactly like the server-normalized dataset.
 */

export function normalizeCitizenshipFilter(
  value: string | null | undefined,
): string | null | undefined {
  const legacy: Record<string, string> = {
    direct: 'confirmed',
    'category:confirmed': 'confirmed',
    no_citizenship_path: 'not_confirmed',
    'category:temporary_only': 'not_confirmed',
    'category:separate_profile_route': 'conditional',
    'category:unconfirmed': 'unconfirmed',
    uncertain: 'unconfirmed',
    no_nomad_route: 'not_applicable',
    'category:no_visa': 'not_applicable',
  };
  return value === null || value === undefined ? value : (legacy[value] ?? value);
}

export function parseMaximum(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function matchesMaximum(value: number | null, maximum: number | null): boolean {
  return maximum === null || (value !== null && Number.isFinite(value) && value <= maximum);
}

export function compareNullableNumbers(
  a: number | null,
  b: number | null,
  direction = 1,
): number {
  const missingA = a === null || !Number.isFinite(a);
  const missingB = b === null || !Number.isFinite(b);
  if (missingA || missingB) return missingA === missingB ? 0 : missingA ? 1 : -1;
  return (a - b) * direction;
}

export function languageKey(value: unknown): string {
  const name = String(value ?? '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
  return (
    new Map([
      ['Castilian', 'Spanish'],
      ['Standard Chinese', 'Mandarin Chinese'],
    ]).get(name) ?? name
  );
}

export function filterDashboardRows(
  rows: CountryListRow[],
  filters: DashboardFilters,
): CountryListRow[] {
  const query = filters.search.trim().toLocaleLowerCase();
  const cit = normalizeCitizenshipFilter(filters.citizenship) ?? 'all';
  return rows.filter((row) => {
    const haystack = [
      row.country,
      row.summary,
      row.bestRouteName,
      row.bestRouteType,
      row.nomadTransition.label,
      row.nomadTransition.fullLabel,
      row.nomadTransition.description,
      row.prTransition.label,
      row.prTransition.fullLabel,
      row.prTransition.summary,
      row.citizenshipYearsText,
      row.languages.join(' '),
      row.notes,
    ]
      .join(' ')
      .toLocaleLowerCase();
    if (query && !haystack.includes(query)) return false;

    const visa = filters.visa || 'all';
    if (
      visa !== 'all' &&
      (visa === 'error'
        ? row.status !== 'error'
        : visa === 'uncertain'
          ? row.availability !== 'unconfirmed'
          : String(row.valid) !== visa)
    ) {
      return false;
    }

    const language = filters.language || 'all';
    if (
      language !== 'all' &&
      (language === 'missing'
        ? row.languages.length !== 0
        : !row.languages.some(
            (name) =>
              languageKey(name).toLocaleLowerCase() ===
              languageKey(language).toLocaleLowerCase(),
          ))
    ) {
      return false;
    }

    if (
      cit === 'not_confirmed'
        ? !['conditional', 'unconfirmed', 'not_available'].includes(
            row.nomadTransition.status,
          )
        : cit !== 'all' && row.nomadTransition.status !== cit
    ) {
      return false;
    }

    if (filters.pr !== 'all' && row.prTransition.status !== filters.pr) return false;

    const jusSoli = row.jusSoli === true ? 'yes' : row.jusSoli === false ? 'no' : 'uncertain';
    if (filters.jusSoli !== 'all' && jusSoli !== filters.jusSoli) return false;

    return (
      matchesMaximum(row.income, parseMaximum(filters.incomeMax)) &&
      matchesMaximum(row.tax, parseMaximum(filters.taxMax)) &&
      matchesMaximum(row.citizenshipYears, parseMaximum(filters.citizenshipMax))
    );
  });
}

export function compareDashboardRows(
  a: CountryListRow,
  b: CountryListRow,
  sort: SortState,
): number {
  const direction = sort.direction === 'desc' ? -1 : 1;
  const key = sort.key || 'citizenship';
  const numeric: Partial<Record<string, 'income' | 'tax' | 'citizenshipYears'>> = {
    income: 'income',
    tax: 'tax',
    citizenship: 'citizenshipYears',
  };
  let primary = 0;
  if (numeric[key]) {
    primary = compareNullableNumbers(a[numeric[key]!]!, b[numeric[key]!]!, direction);
  } else if (key === 'country') {
    primary = a.country.localeCompare(b.country, 'en') * direction;
  } else {
    const rank = (row: CountryListRow): number => {
      if (key === 'prPath') return row.prTransition.rank;
      if (key === 'nomadTransition' || key === 'citizenshipTrack') return row.nomadTransition.rank;
      if (key === 'valid') return row.valid === true ? 1 : row.valid === false ? 2 : 3;
      if (key === 'jusSoli') return row.jusSoli === true ? 1 : row.jusSoli === false ? 2 : 3;
      return 0;
    };
    primary = (rank(a) - rank(b)) * direction;
  }
  return primary || a.country.localeCompare(b.country, 'en');
}

export function sortDashboardRows(
  rows: CountryListRow[],
  sort: SortState,
): CountryListRow[] {
  return [...rows].sort((a, b) => compareDashboardRows(a, b, sort));
}
