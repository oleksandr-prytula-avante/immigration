import type { Lang } from './i18n/translations';
import type { CountryListRow, PillTone } from './models/country.model';

/**
 * Presentation formatting ported from the legacy dashboard (`app.js`).
 * Functions return plain strings/parts; templates render them safely.
 * Text-producing helpers accept a `lang` (default Russian) so the same
 * helpers serve both interface languages.
 */

export interface SourcedParts {
  display: string;
  notes: string | null;
  sourceIds: string[];
}

export function money(value: number, lang: Lang = 'ru'): string {
  return new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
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

export function formatYears(value: number, lang: Lang = 'ru'): string {
  if (lang === 'en') return value === 1 ? '1 year' : `${value} years`;
  return `${value} ${pluralRu(value, ['год', 'года', 'лет'])}`;
}

const DESTINATIONS_FORMS: [string, string, string] = [
  'направление',
  'направления',
  'направлений',
];

/** Formats a numeric period value with a localized unit derived from the legacy unit token. */
export function formatPeriodValue(value: number, unit: string, lang: Lang = 'ru'): string {
  if (lang === 'en') {
    if (unit === 'YRS') return formatYears(value, 'en');
    if (unit === 'MO' || unit === 'MONTHS') return `${value} mo.`;
    if (unit === 'DESTINATIONS') return value === 1 ? '1 destination' : `${value} destinations`;
    return `${value} ${unit}`;
  }
  if (unit === 'YRS') return formatYears(value, 'ru');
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

export function formatBooleanish(value: any, lang: Lang = 'ru'): string {
  const en = lang === 'en';
  if (value === true) return en ? 'YES' : 'ДА';
  if (value === false) return en ? 'NO' : 'НЕТ';
  if (value === null || value === undefined) return en ? 'NOT FOUND' : 'НЕ НАЙДЕНО';
  if (value === 'uncertain') return en ? 'UNCERTAIN' : 'НЕОПРЕДЕЛЁННО';
  if (value === 'partial') return en ? 'PARTIAL' : 'ЧАСТИЧНО';
  return String(value).replaceAll('_', ' ').toUpperCase();
}

export function formatIncome(row: CountryListRow, lang: Lang = 'ru'): string {
  if (row.income !== null && row.income !== undefined) {
    return `${money(row.income, lang)} / ${lang === 'en' ? 'mo.' : 'мес.'}`;
  }
  return row.incomeText || (lang === 'en' ? 'NOT FOUND' : 'НЕ НАЙДЕНО');
}

export function formatTax(row: CountryListRow, lang: Lang = 'ru'): string {
  if (row.tax !== null && row.tax !== undefined) return `${row.tax}%`;
  return row.taxText || (lang === 'en' ? 'NOT FOUND' : 'НЕ НАЙДЕНО');
}

export function formatIncomeProof(
  route: Record<string, any> | null | undefined,
  lang: Lang = 'ru',
): string {
  const months = numberValue(route?.income_proof_months);
  if (months !== null) return `${months} ${lang === 'en' ? 'mo.' : 'мес.'}`;
  return (
    route?.income_proof_months?.display_value ||
    route?.income_proof_months?.value ||
    (lang === 'en' ? 'NOT FOUND' : 'НЕ НАЙДЕНО')
  );
}

export function recordedPeriodText(item: any): string | null {
  const values =
    typeof item === 'string'
      ? [item]
      : [item?.display_value, item?.value, item?.local_or_formula_value, item?.notes];
  return values.find((value) => typeof value === 'string' && value.trim()) ?? null;
}

/** Splits a sourced value into display text, notes and cited source ids. */
export function sourcedParts(
  item: any,
  formatter?: (value: any) => string,
  lang: Lang = 'ru',
): SourcedParts {
  const notFound = lang === 'en' ? 'Not found' : 'Не найдено';
  if (item === null || item === undefined || item === '') {
    return { display: notFound, notes: null, sourceIds: [] };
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
      ? notFound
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
export function periodParts(item: any, unit = 'YRS', lang: Lang = 'ru'): SourcedParts {
  if (numberValue(item) !== null) {
    return sourcedParts(item, (value) => formatPeriodValue(value, unit, lang), lang);
  }
  return {
    display: recordedPeriodText(item) ?? (lang === 'en' ? 'Not recorded' : 'Не записано'),
    notes: null,
    sourceIds: Array.isArray(item?.source_ids) ? item.source_ids : [],
  };
}

export function sourcedMoneyParts(item: any, lang: Lang = 'ru'): SourcedParts {
  const number = numberValue(item);
  if (number === null) {
    return {
      display: lang === 'en' ? 'USD not found' : 'USD не найден',
      notes: null,
      sourceIds: Array.isArray(item?.source_ids) ? item.source_ids : [],
    };
  }
  return sourcedParts(
    item,
    (value) => `${money(value, lang)} / ${lang === 'en' ? 'mo.' : 'мес.'}`,
    lang,
  );
}

export function formatBracketUsd(value: any, lang: Lang = 'ru'): string {
  if (value === null || value === undefined) {
    return lang === 'en' ? 'USD not found' : 'USD не найден';
  }
  return `~${money(value, lang)}`;
}

export function formatNullable(
  value: any,
  formatter: (value: any) => string,
  lang: Lang = 'ru',
): string {
  return value === null || value === undefined
    ? lang === 'en'
      ? 'NOT FOUND'
      : 'НЕ НАЙДЕНО'
    : formatter(value);
}

export function jusSoliLabel(value: boolean | null, lang: Lang = 'ru'): string {
  if (lang === 'en') {
    if (value === true) return 'YES';
    if (value === false) return 'NO';
    return 'UNCERTAIN';
  }
  if (value === true) return 'ДА';
  if (value === false) return 'НЕТ';
  return 'НЕОПРЕДЕЛЁННО';
}

export function jusSoliTone(value: boolean | null): PillTone {
  if (value === true) return 'good';
  if (value === false) return 'bad';
  return 'warn';
}

export function citizenshipTrackLabel(value: string, lang: Lang = 'ru'): string {
  const labels: Record<Lang, Record<string, string>> = {
    ru: {
      strong_citizenship_track: 'СИЛЬНЫЙ',
      possible_with_conversion: 'НУЖНА КОНВЕРСИЯ',
      weak_or_uncertain_citizenship_track: 'СЛАБЫЙ / НЕОПРЕДЕЛЁННЫЙ',
      temporary_nomad_only: 'ТОЛЬКО ДЛЯ НОМАДОВ',
    },
    en: {
      strong_citizenship_track: 'STRONG',
      possible_with_conversion: 'CONVERSION NEEDED',
      weak_or_uncertain_citizenship_track: 'WEAK / UNCERTAIN',
      temporary_nomad_only: 'NOMAD ONLY',
    },
  };
  if (String(value).startsWith('not_valid')) {
    return lang === 'en' ? 'NOT VALID' : 'НЕДЕЙСТВИТЕЛЕН';
  }
  return labels[lang][value] ?? (lang === 'en' ? 'NOT FOUND' : 'НЕ НАЙДЕНО');
}

export function citizenshipTrackTone(value: string): PillTone {
  if (value === 'strong_citizenship_track') return 'good';
  if (value === 'possible_with_conversion') return 'info';
  if (value === 'weak_or_uncertain_citizenship_track') return 'warn';
  if (String(value).startsWith('not_valid')) return 'bad';
  return 'neutral';
}

export function citizenshipTrackDescription(value: string, lang: Lang = 'ru'): string {
  const descriptions: Record<Lang, Record<string, string>> = {
    ru: {
      strong_citizenship_track:
        '«Сильный» означает, что полная цепочка к гражданству подтверждена для рассматриваемого профиля — с учётом условий по проживанию, языку и другим требованиям.',
      possible_with_conversion:
        '«Нужна конверсия» означает, что маршрут может быть полезен, но долгосрочное оседание зависит от продления, общих правил проживания или смены/сохранения подходящего статуса.',
      weak_or_uncertain_citizenship_track:
        '«Слабый или неопределённый» означает, что маршрут существует, но связь с ПМЖ или гражданством неясна, дискреционна или недостаточно подтверждена для ранжирования.',
      temporary_nomad_only:
        '«Только для номадов» означает, что статус может разрешать временную удалённую работу или пребывание, но не должен рассматриваться как путь к гражданству.',
    },
    en: {
      strong_citizenship_track:
        'Strong means the full citizenship chain is confirmed for the assessed profile, subject to its residence, language and other conditions.',
      possible_with_conversion:
        'Conversion needed means the route can be useful, but long-term settlement depends on renewal, ordinary residence rules, or switching/maintaining a qualifying status.',
      weak_or_uncertain_citizenship_track:
        'Weak or uncertain means the route exists, but the link to PR or citizenship is unclear, discretionary, or not confirmed enough for ranking.',
      temporary_nomad_only:
        'Nomad only means the status may allow temporary remote work or stay, but should not be treated as a citizenship path.',
    },
  };
  if (String(value ?? '').startsWith('not_valid')) {
    return lang === 'en'
      ? 'Not valid means no current route matching the ordinary foreign-contract remote-worker profile was confirmed.'
      : '«Недействителен» означает, что действующий маршрут, соответствующий обычному профилю иностранного удалённого работника, не подтверждён.';
  }
  return (
    descriptions[lang][value] ??
    (lang === 'en'
      ? 'Track meaning was not captured in the normalized dataset.'
      : 'Смысл категории не сохранён в нормализованном датасете.')
  );
}

export function citizenshipCategoryLabel(value: string, lang: Lang = 'ru'): string {
  const labels: Record<Lang, Record<string, string>> = {
    ru: {
      research_error: 'Ошибка исследования',
      confirmed: 'Подтверждённый маршрут',
      conditional: 'Условно — требуется дополнительная правомочность',
      not_available: 'Нет поддерживаемого пути',
      unconfirmed: 'Не подтверждено',
      no_visa: 'Нет визы номада',
    },
    en: {
      research_error: 'Research error',
      confirmed: 'Confirmed track',
      conditional: 'Conditional — additional eligibility',
      not_available: 'No supported path',
      unconfirmed: 'Unconfirmed',
      no_visa: 'No nomad visa',
    },
  };
  return labels[lang][value] ?? (lang === 'en' ? 'Unknown' : 'Неизвестно');
}

export function formatStatusMeaning(row: CountryListRow, lang: Lang = 'ru'): string {
  if (lang === 'en') {
    if (row.availability === 'unconfirmed') {
      return 'A legal or announced nomad framework is recorded, but current programme operation or the application channel is not established. This does not confirm availability.';
    }
    if (row.valid === true) {
      return 'YES means a recorded digital-nomad or equivalent foreign-remote-worker visa/status is confirmed. PR PATH and CIT review the complete sequence, including a separate application or status switch that preserves foreign remote work. Citizenship requires its own evidence; PR alone is insufficient.';
    }
    return 'NO means no recorded digital-nomad or equivalent foreign-remote-worker visa/status is confirmed. Other skilled, business, investor, visitor, or ordinary residence routes are excluded.';
  }
  if (row.availability === 'unconfirmed') {
    return 'Записана правовая или анонсированная основа для номадов, но текущая работа программы или канал подачи не установлены. Это не подтверждает доступность.';
  }
  if (row.valid === true) {
    return '«Да» означает, что подтверждён статус цифрового кочевника или эквивалентный статус иностранного удалённого работника. ПМЖ и гражданство оценивают полную последовательность, включая отдельную подачу или смену статуса с сохранением удалённой работы за рубежом. Для гражданства нужны собственные доказательства; одного ПМЖ недостаточно.';
  }
  return '«Нет» означает, что статус цифрового кочевника или эквивалентный статус иностранного удалённого работника не подтверждён. Другие маршруты — рабочие, бизнес-, инвестиционные, гостевые и обычные виды на жительство — исключены.';
}

export function formatResearchQuality(row: CountryListRow, lang: Lang = 'ru'): string {
  if (lang === 'en') {
    const confidence = row.confidence ? String(row.confidence).toUpperCase() : 'NOT FOUND';
    const sources =
      row.sourceCount === 1 ? '1 source' : `${row.sourceCount} sources`;
    return `Research quality: ${confidence} · ${sources}`;
  }
  const confidence = row.confidence ? String(row.confidence).toUpperCase() : 'НЕ НАЙДЕНО';
  const sources = `${row.sourceCount} ${pluralRu(row.sourceCount, ['источник', 'источника', 'источников'])}`;
  return `Качество исследования: ${confidence} · ${sources}`;
}

export function formatCitizenshipTrack(value: any, lang: Lang = 'ru'): string {
  if (lang === 'en') {
    if (value === true) return 'YES, IF CONDITIONS ARE MET';
    if (value === false) return 'NO CONFIRMED PATH IN THIS COUNTRY-LEVEL ASSESSMENT';
    if (value === 'uncertain') return 'UNCLEAR / CONVERSION NEEDED';
    return 'NOT FOUND';
  }
  if (value === true) return 'ДА, ЕСЛИ СОБЛЮДЕНЫ УСЛОВИЯ';
  if (value === false) return 'НЕТ ПОДТВЕРЖДЁННОГО ПУТИ В ЭТОЙ ОЦЕНКЕ ПО СТРАНЕ';
  if (value === 'uncertain') return 'НЕЯСНО / НУЖНА КОНВЕРСИЯ';
  return 'НЕ НАЙДЕНО';
}

export function formatApplicationUrlType(value: any, lang: Lang = 'ru'): string {
  const labels: Record<Lang, Record<string, string>> = {
    ru: {
      direct_application: 'Прямая подача',
      official_route_info: 'Официальная информация о маршруте',
      official_general_visa_portal: 'Официальный визовый портал',
      official_immigration_home: 'Главная страница иммиграционной службы',
    },
    en: {
      direct_application: 'Direct application',
      official_route_info: 'Official route info',
      official_general_visa_portal: 'Official visa portal',
      official_immigration_home: 'Official immigration home',
    },
  };
  return labels[lang][value] ?? (lang === 'en' ? 'NOT FOUND' : 'НЕ НАЙДЕНО');
}

/** Short pill label for a PR/citizenship transition status. */
export function transitionLabel(status: string, lang: Lang = 'ru'): string {
  const labels: Record<Lang, Record<string, string>> = {
    ru: {
      confirmed: 'ДА',
      conditional: 'УСЛ.',
      unconfirmed: 'НЕПОДТВ.',
      not_available: 'НЕТ',
      not_applicable: 'Н/П',
      research_error: 'ОШИБКА',
    },
    en: {
      confirmed: 'YES',
      conditional: 'CND',
      unconfirmed: 'UNK',
      not_available: 'NO',
      not_applicable: 'N/A',
      research_error: 'ERR',
    },
  };
  return labels[lang][status] ?? status.toUpperCase();
}

/** Full tooltip for a citizenship (CIT) transition status. */
export function citizenshipTransitionTitle(status: string, lang: Lang = 'ru'): string {
  const titles: Record<Lang, Record<string, string>> = {
    ru: {
      confirmed: 'Подтверждённый путь к гражданству',
      conditional: 'Гражданство условно: требуется дополнительная правомочность',
      unconfirmed: 'Путь к гражданству не установлен',
      not_available: 'Нет поддерживаемого пути к гражданству для вашего профиля',
      not_applicable: 'Нет действующего маршрута номада',
      research_error: 'Ошибка исследования',
    },
    en: {
      confirmed: 'Confirmed citizenship path',
      conditional: 'Conditional citizenship: additional eligibility required',
      unconfirmed: 'Citizenship path not established',
      not_available: 'No supported citizenship path for this profile',
      not_applicable: 'No current nomad route',
      research_error: 'Research failed',
    },
  };
  return titles[lang][status] ?? status;
}

/** Full tooltip for a permanent-residence (PR) transition status. */
export function prTransitionTitle(status: string, lang: Lang = 'ru'): string {
  const titles: Record<Lang, Record<string, string>> = {
    ru: {
      confirmed: 'Подтверждённый путь к ПМЖ',
      conditional: 'ПМЖ условно: требуется дополнительная правомочность',
      unconfirmed: 'Путь к ПМЖ не подтверждён',
      not_available: 'Путь к ПМЖ недоступен',
      not_applicable: 'Нет действующего маршрута номада',
      research_error: 'Ошибка исследования',
    },
    en: {
      confirmed: 'Confirmed PR path',
      conditional: 'Conditional: additional eligibility required',
      unconfirmed: 'Unconfirmed PR path',
      not_available: 'PR path not available',
      not_applicable: 'No current nomad route',
      research_error: 'Research failed',
    },
  };
  return titles[lang][status] ?? status;
}
