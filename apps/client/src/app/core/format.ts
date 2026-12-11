import type { CountryListRow, PillTone } from './models/country.model';

/**
 * Presentation formatting ported from the legacy dashboard (`app.js`).
 * Functions return plain strings/parts; templates render them safely.
 */

export interface SourcedParts {
  display: string;
  notes: string | null;
  sourceIds: string[];
}

export function money(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

/** Russian plural agreement: forms = [one, few, many], e.g. ['год', 'года', 'лет']. */
export function pluralRu(value: number, forms: [string, string, string]): string {
  const mod10 = Math.abs(value) % 10;
  const mod100 = Math.abs(value) % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export function formatYears(value: number): string {
  return `${value} ${pluralRu(value, ['год', 'года', 'лет'])}`;
}

const DESTINATIONS_FORMS: [string, string, string] = [
  'направление',
  'направления',
  'направлений',
];

/** Formats a numeric period value with a Russian unit derived from the legacy unit token. */
export function formatPeriodValue(value: number, unit: string): string {
  if (unit === 'YRS') return formatYears(value);
  if (unit === 'MO' || unit === 'MONTHS') return `${value} мес.`;
  if (unit === 'DESTINATIONS') return `${value} ${pluralRu(value, DESTINATIONS_FORMS)}`;
  return `${value} ${unit}`;
}

export function numberValue(sourcedValue: any): number | null {
  if (typeof sourcedValue === 'number' && Number.isFinite(sourcedValue)) return sourcedValue;
  if (typeof sourcedValue?.value === 'number' && Number.isFinite(sourcedValue.value)) {
    return sourcedValue.value;
  }
  return null;
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function formatBooleanish(value: any): string {
  if (value === true) return 'ДА';
  if (value === false) return 'НЕТ';
  if (value === null || value === undefined) return 'НЕ НАЙДЕНО';
  if (value === 'uncertain') return 'НЕОПРЕДЕЛЁННО';
  if (value === 'partial') return 'ЧАСТИЧНО';
  return String(value).replaceAll('_', ' ').toUpperCase();
}

export function formatIncome(row: CountryListRow): string {
  if (row.income !== null && row.income !== undefined) return `${money(row.income)} / мес.`;
  return row.incomeText || 'НЕ НАЙДЕНО';
}

export function formatTax(row: CountryListRow): string {
  if (row.tax !== null && row.tax !== undefined) return `${row.tax}%`;
  return row.taxText || 'НЕ НАЙДЕНО';
}

export function formatIncomeProof(route: Record<string, any> | null | undefined): string {
  const months = numberValue(route?.income_proof_months);
  if (months !== null) return `${months} мес.`;
  return (
    route?.income_proof_months?.display_value ||
    route?.income_proof_months?.value ||
    'НЕ НАЙДЕНО'
  );
}

export function recordedPeriodText(item: any): string | null {
  const values =
    typeof item === 'string'
      ? [item]
      : [item?.display_value, item?.value, item?.local_or_formula_value, item?.notes];
  return values.find((value) => typeof value === 'string' && value.trim()) ?? null;
}

const NOT_FOUND = 'Не найдено';

/** Splits a sourced value into display text, notes and cited source ids. */
export function sourcedParts(
  item: any,
  formatter?: (value: any) => string,
): SourcedParts {
  if (item === null || item === undefined || item === '') {
    return { display: NOT_FOUND, notes: null, sourceIds: [] };
  }
  if (typeof item !== 'object' || Array.isArray(item)) {
    return {
      display: formatter ? formatter(item) : String(item),
      notes: null,
      sourceIds: [],
    };
  }
  const rawValue =
    item.display_value ?? item.value ?? item.local_or_formula_value ?? item.status;
  const display =
    rawValue === null || rawValue === undefined || rawValue === ''
      ? NOT_FOUND
      : formatter && typeof rawValue === 'number'
        ? formatter(rawValue)
        : String(rawValue);
  return {
    display,
    notes: typeof item.notes === 'string' && item.notes ? item.notes : null,
    sourceIds: Array.isArray(item.source_ids) ? item.source_ids : [],
  };
}

/** Period values: numeric sourced value with unit, otherwise recorded text. */
export function periodParts(item: any, unit = 'YRS'): SourcedParts {
  if (numberValue(item) !== null) {
    return sourcedParts(item, (value) => formatPeriodValue(value, unit));
  }
  return {
    display: recordedPeriodText(item) ?? 'Не записано',
    notes: null,
    sourceIds: Array.isArray(item?.source_ids) ? item.source_ids : [],
  };
}

export function sourcedMoneyParts(item: any): SourcedParts {
  const number = numberValue(item);
  if (number === null) {
    return {
      display: 'USD не найден',
      notes: null,
      sourceIds: Array.isArray(item?.source_ids) ? item.source_ids : [],
    };
  }
  return sourcedParts(item, (value) => `${money(value)} / мес.`);
}

export function formatBracketUsd(value: any): string {
  if (value === null || value === undefined) return 'USD не найден';
  return `~${money(value)}`;
}

export function formatNullable(
  value: any,
  formatter: (value: any) => string,
): string {
  return value === null || value === undefined ? 'НЕ НАЙДЕНО' : formatter(value);
}

export function jusSoliLabel(value: boolean | null): string {
  if (value === true) return 'ДА';
  if (value === false) return 'НЕТ';
  return 'НЕОПРЕДЕЛЁННО';
}

export function jusSoliTone(value: boolean | null): PillTone {
  if (value === true) return 'good';
  if (value === false) return 'bad';
  return 'warn';
}

export function citizenshipTrackLabel(value: string): string {
  if (value === 'strong_citizenship_track') return 'СИЛЬНЫЙ';
  if (value === 'possible_with_conversion') return 'НУЖНА КОНВЕРСИЯ';
  if (value === 'weak_or_uncertain_citizenship_track') return 'СЛАБЫЙ / НЕОПРЕДЕЛЁННЫЙ';
  if (value === 'temporary_nomad_only') return 'ТОЛЬКО ДЛЯ НОМАДОВ';
  if (String(value).startsWith('not_valid')) return 'НЕДЕЙСТВИТЕЛЕН';
  return 'НЕ НАЙДЕНО';
}

export function citizenshipTrackTone(value: string): PillTone {
  if (value === 'strong_citizenship_track') return 'good';
  if (value === 'possible_with_conversion') return 'info';
  if (value === 'weak_or_uncertain_citizenship_track') return 'warn';
  if (String(value).startsWith('not_valid')) return 'bad';
  return 'neutral';
}

export function citizenshipTrackDescription(value: string): string {
  if (value === 'strong_citizenship_track') {
    return '«Сильный» означает, что полная цепочка к гражданству подтверждена для рассматриваемого профиля — с учётом условий по проживанию, языку и другим требованиям.';
  }
  if (value === 'possible_with_conversion') {
    return '«Нужна конверсия» означает, что маршрут может быть полезен, но долгосрочное оседание зависит от продления, общих правил проживания или смены/сохранения подходящего статуса.';
  }
  if (value === 'weak_or_uncertain_citizenship_track') {
    return '«Слабый или неопределённый» означает, что маршрут существует, но связь с ПМЖ или гражданством неясна, дискреционна или недостаточно подтверждена для ранжирования.';
  }
  if (value === 'temporary_nomad_only') {
    return '«Только для номадов» означает, что статус может разрешать временную удалённую работу или пребывание, но не должен рассматриваться как путь к гражданству.';
  }
  if (String(value ?? '').startsWith('not_valid')) {
    return '«Недействителен» означает, что действующий маршрут, соответствующий обычному профилю иностранного удалённого работника, не подтверждён.';
  }
  return 'Смысл категории не сохранён в нормализованном датасете.';
}

export function citizenshipCategoryLabel(value: string): string {
  if (value === 'research_error') return 'Ошибка исследования';
  if (value === 'confirmed') return 'Подтверждённый маршрут';
  if (value === 'conditional') return 'Условно — требуется дополнительная правомочность';
  if (value === 'not_available') return 'Нет поддерживаемого пути';
  if (value === 'unconfirmed') return 'Не подтверждено';
  if (value === 'no_visa') return 'Нет визы номада';
  return 'Неизвестно';
}

export function formatStatusMeaning(row: CountryListRow): string {
  if (row.availability === 'unconfirmed') {
    return 'Записана правовая или анонсированная основа для номадов, но текущая работа программы или канал подачи не установлены. Это не подтверждает доступность.';
  }
  if (row.valid === true) {
    return '«Да» означает, что подтверждён статус цифрового кочевника или эквивалентный статус иностранного удалённого работника. ПМЖ и гражданство оценивают полную последовательность, включая отдельную подачу или смену статуса с сохранением удалённой работы за рубежом. Для гражданства нужны собственные доказательства; одного ПМЖ недостаточно.';
  }
  return '«Нет» означает, что статус цифрового кочевника или эквивалентный статус иностранного удалённого работника не подтверждён. Другие маршруты — рабочие, бизнес-, инвестиционные, гостевые и обычные виды на жительство — исключены.';
}

export function formatResearchQuality(row: CountryListRow): string {
  const confidence = row.confidence ? String(row.confidence).toUpperCase() : 'НЕ НАЙДЕНО';
  const sources = `${row.sourceCount} ${pluralRu(row.sourceCount, ['источник', 'источника', 'источников'])}`;
  return `Качество исследования: ${confidence} · ${sources}`;
}

export function formatCitizenshipTrack(value: any): string {
  if (value === true) return 'ДА, ЕСЛИ СОБЛЮДЕНЫ УСЛОВИЯ';
  if (value === false) return 'НЕТ ПОДТВЕРЖДЁННОГО ПУТИ В ЭТОЙ ОЦЕНКЕ ПО СТРАНЕ';
  if (value === 'uncertain') return 'НЕЯСНО / НУЖНА КОНВЕРСИЯ';
  return 'НЕ НАЙДЕНО';
}

export function formatApplicationUrlType(value: any): string {
  if (value === 'direct_application') return 'Прямая подача';
  if (value === 'official_route_info') return 'Официальная информация о маршруте';
  if (value === 'official_general_visa_portal') return 'Официальный визовый портал';
  if (value === 'official_immigration_home') return 'Главная страница иммиграционной службы';
  return 'НЕ НАЙДЕНО';
}

/** Short Russian pill label for a PR/citizenship transition status. */
export function transitionLabel(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'ДА';
    case 'conditional':
      return 'УСЛ.';
    case 'unconfirmed':
      return 'НЕПОДТВ.';
    case 'not_available':
      return 'НЕТ';
    case 'not_applicable':
      return 'Н/П';
    case 'research_error':
      return 'ОШИБКА';
    default:
      return status.toUpperCase();
  }
}

/** Full Russian tooltip for a citizenship (CIT) transition status. */
export function citizenshipTransitionTitle(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'Подтверждённый путь к гражданству';
    case 'conditional':
      return 'Гражданство условно: требуется дополнительная правомочность';
    case 'unconfirmed':
      return 'Путь к гражданству не установлен';
    case 'not_available':
      return 'Нет поддерживаемого пути к гражданству для вашего профиля';
    case 'not_applicable':
      return 'Нет действующего маршрута номада';
    case 'research_error':
      return 'Ошибка исследования';
    default:
      return status;
  }
}

/** Full Russian tooltip for a permanent-residence (PR) transition status. */
export function prTransitionTitle(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'Подтверждённый путь к ПМЖ';
    case 'conditional':
      return 'ПМЖ условно: требуется дополнительная правомочность';
    case 'unconfirmed':
      return 'Путь к ПМЖ не подтверждён';
    case 'not_available':
      return 'Путь к ПМЖ недоступен';
    case 'not_applicable':
      return 'Нет действующего маршрута номада';
    case 'research_error':
      return 'Ошибка исследования';
    default:
      return status;
  }
}
