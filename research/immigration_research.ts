import OpenAI from "openai";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { prTransitionSchema } from "./pr-transition-schema.js";
import { routeAvailabilitySchema } from "./route-availability-schema.js";
import { citizenshipReviewSchema } from "./citizenship-review-schema.js";
import { normalizeUrl, validateDatasetDocument } from "./validate-dataset.js";
import { assertResearchState, refreshResearchMetadata, saveResearchState } from "./research-state.js";

await loadDotEnv();

const DEFAULT_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
const DEFAULT_OUT = "data/all-countries.json";

const args = parseArgs(process.argv.slice(2));
const model = args.model || DEFAULT_MODEL;
const outFile = args.out || DEFAULT_OUT;
const today = new Date().toISOString().slice(0, 10);

const scriptDir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(scriptDir, "..");
const countriesPath = path.join(root, "countries.un-members-193.json");
const promptPath = path.join(scriptDir, "research_prompt.md");
const outputPath = path.resolve(root, outFile);

let client;
let promptTemplate;

async function main() {
  const countries = JSON.parse(await fs.readFile(countriesPath, "utf8"));
  promptTemplate = await fs.readFile(promptPath, "utf8");

  if (args.schemaOut) {
    const schemaOutputPath = path.resolve(root, args.schemaOut);
    await fs.mkdir(path.dirname(schemaOutputPath), { recursive: true });
    await fs.writeFile(schemaOutputPath, `${JSON.stringify(countryResearchSchema, null, 2)}\n`);
    console.log(`saved ${schemaOutputPath}`);
    return;
  }

  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === "replace_with_your_openai_api_key") {
    throw new Error("Missing OPENAI_API_KEY. Add your OpenAI API key to .env before running this script.");
  }

  client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });

  const selectedCountries = selectCountries(countries, args);
  const state = await loadState(outputPath);
  let failures = 0;
  let refreshed = 0;

  for (const country of selectedCountries) {
    const previousItem = state.results.find((item) => item.country === country && item.status === "ok");

    if (previousItem && !args.force) {
      console.log(`skip ${country}`);
      continue;
    }

    console.log(`research ${country}`);
    const startedAt = new Date().toISOString();

    try {
      const result = await researchCountry(country, previousItem?.data || null, state.meta.minimum_distinct_source_urls_per_country ?? 15);
      refreshed += 1;
      upsertResult(state, {
        country,
        status: "ok",
        started_at: startedAt,
        finished_at: new Date().toISOString(),
        data: result
      });
    } catch (error) {
      failures += 1;
      console.error(`failed ${country}: ${error.message}`);
      if (previousItem) {
        upsertResult(state, {
          ...previousItem,
          refresh_attempted_at: startedAt,
          refresh_finished_at: new Date().toISOString(),
          refresh_error: serializeError(error)
        });
      } else {
        upsertResult(state, {
          country,
          status: "error",
          started_at: startedAt,
          finished_at: new Date().toISOString(),
          error: serializeError(error)
        });
      }
    }

    refreshResearchMetadata(state, countries);
    await saveState(outputPath, state);
    await sleep(Number(args.delayMs ?? 1500));
  }

  if (refreshed === countries.length && failures === 0) {
    refreshResearchMetadata(state, countries, today);
    await saveState(outputPath, state);
  }
  if (failures) throw new Error(`${failures} countries failed; previous successful records were preserved`);
  console.log(`complete: ${refreshed} countries refreshed; output ${outputPath}`);
}

async function researchCountry(country, previousData, minimumSources) {
  const basePrompt = promptTemplate
    .replaceAll("{{COUNTRY}}", country)
    .replaceAll("{{TODAY}}", today) + `\nThis dataset requires at least ${minimumSources} distinct relevant source URLs per country.`;

  const comparisonContext = previousData
    ? [
        "\nPREVIOUS COUNTRY RESULT TO AUDIT AND IMPROVE:",
        JSON.stringify(previousData)
      ].join("\n")
    : "\nNo previous country result exists. Build the complete record from current sources.";

  let result = await requestCountryResearch(`${basePrompt}${comparisonContext}`);
  const firstPassUrls = uniqueSourceUrls(result);
  const unresolved = findUnresolvedPaths(result);
  let validationOptions: { minimumSources: number; priorSourceUrls?: string[]; minimumAdditionalSources?: number } = { minimumSources };

  if (firstPassUrls.length < minimumSources || unresolved.length > 0) {
    const requiredTotal = Math.max(minimumSources, unresolved.length > 0 ? 15 : 10);
    const auditPrompt = [
      basePrompt,
      "\nFOCUSED SECOND-PASS AUDIT:",
      `The first-pass draft has ${firstPassUrls.length} distinct source URLs.`,
      unresolved.length > 0
        ? `Unresolved paths detected (showing up to 80): ${unresolved.slice(0, 80).join(", ")}`
        : "No unresolved marker was detected, but source coverage is below the required minimum.",
      "Search specifically for the unresolved facts and compare the draft with the previous result.",
      "Use at least 5 additional distinct relevant URLs not already present when unresolved fields exist.",
      `Return a complete replacement JSON object with at least ${requiredTotal} distinct source URLs.`,
      "Do not invent facts. A genuinely unresolved field may remain only with a precise explanation and citations to the additional sources checked.",
      `\nFIRST-PASS SOURCE URLS:\n${firstPassUrls.join("\n")}`,
      `\nFIRST-PASS DRAFT:\n${JSON.stringify(result)}`,
      previousData ? `\nPREVIOUS RESULT:\n${JSON.stringify(previousData)}` : ""
    ].join("\n");

    result = await requestCountryResearch(auditPrompt);
    validationOptions = {
      minimumSources: requiredTotal,
      priorSourceUrls: firstPassUrls as string[],
      minimumAdditionalSources: unresolved.length > 0 ? 5 : 0
    };
  }

  validateResearchResult(country, result, { ...validationOptions, researchDate: today });
  return result;
}

async function requestCountryResearch(prompt) {

  const response = await withRetries(() =>
    client.responses.create({
      model,
      reasoning: { effort: args.reasoningEffort || "medium" },
      tools: [{ type: "web_search" }],
      tool_choice: "auto",
      input: [
        {
          role: "system",
          content: [
            "You are a meticulous immigration, tax, and nationality-law research assistant.",
            "Use current web sources. Prefer official government sources and reputable primary indexes.",
            "Return only JSON matching the schema. Do not include markdown."
          ].join(" ")
        },
        {
          role: "user",
          content: prompt
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "country_immigration_research",
          strict: true,
          schema: countryResearchSchema
        }
      }
    })
  );

  return JSON.parse(response.output_text);
}

function uniqueSourceUrls(result) {
  const urls = Array.isArray(result?.sources)
    ? result.sources.map((source) => source?.url).filter(Boolean)
    : [];

  return [...new Set(urls.map(normalizeUrl).filter(Boolean))];
}

function findUnresolvedPaths(value: any, currentPath = "", found: string[] = []): string[] {
  const unresolvedPattern = /\b(not[ _-]?found|not[ _-]?confirmed|no data|not researched|not_confirmed_in_dataset)\b/i;

  if (typeof value === "string" && unresolvedPattern.test(value)) {
    found.push(currentPath || "$");
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => findUnresolvedPaths(item, `${currentPath}[${index}]`, found));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      findUnresolvedPaths(item, currentPath ? `${currentPath}.${key}` : key, found);
    }
  }

  return found;
}

export function validateResearchResult(country: string, result: any, options: { minimumSources?: number; priorSourceUrls?: string[]; minimumAdditionalSources?: number; researchDate?: string; allowPartial?: boolean; requireNomadPrReview?: boolean; requireNomadAvailability?: boolean; requireNomadCitizenshipReview?: boolean } = {}) {
  const urls = uniqueSourceUrls(result);
  const sourceCount = urls.length;
  const unresolvedCount = findUnresolvedPaths(result).length;
  const requiredSources = Math.max(
    Number(options.minimumSources || 10),
    unresolvedCount > 0 ? 15 : 10
  );

  if (sourceCount < requiredSources) {
    throw new Error(
      `${country}: ${sourceCount} distinct source URLs returned; ${requiredSources} required` +
        (unresolvedCount > 0 ? ` because ${unresolvedCount} unresolved fields remain` : "")
    );
  }

  if ((options.minimumAdditionalSources ?? 0) > 0) {
    const previousUrls = new Set(options.priorSourceUrls || []);
    const additionalCount = urls.filter((url) => !previousUrls.has(url as string)).length;
    if (additionalCount < (options.minimumAdditionalSources ?? 0)) {
      throw new Error(
        `${country}: second pass returned ${additionalCount} additional source URLs; ` +
          `${options.minimumAdditionalSources} required`
      );
    }
  }
  const validation = validateDatasetDocument({ results: [{ country, status: "ok", data: result }] }, [country], {
    minimumSources: requiredSources,
    requireNomadPrReview: true,
    requireNomadCitizenshipReview: true,
    requireNomadAvailability: true
  });
  if (!validation.valid) throw new Error(validation.errors.join("\n"));
  if (options.researchDate && result.researched_at !== options.researchDate) {
    throw new Error(`${country}: researched_at must match the requested research date`);
  }
}

async function loadState(file) {
  try {
    const contents = await fs.readFile(file, "utf8");
    if (!contents.trim()) return createInitialState();
    return normalizeState(JSON.parse(contents));
  } catch (error) {
    if (error.code === "ENOENT") return createInitialState();
    if (error instanceof SyntaxError) {
      throw new Error(`Could not parse existing output JSON at ${file}: ${error.message}`);
    }
    throw error;
  }
}

function createInitialState() {
  return {
    meta: {
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      country_set: "193 UN member states",
      model
    },
    results: []
  };
}

function normalizeState(state) {
  assertResearchState(state);
  const initialState = createInitialState();

  return {
    ...initialState,
    ...state,
    meta: {
      ...initialState.meta,
      ...(state && typeof state === "object" ? state.meta : null),
      model
    },
    results: state.results
  };
}

async function saveState(file, state) {
  await saveResearchState(file, state);
}

function upsertResult(state, item) {
  const index = state.results.findIndex((result) => result.country === item.country);
  if (index >= 0) state.results[index] = item;
  else state.results.push(item);
}

function selectCountries(allCountries, parsedArgs) {
  let selected = [...allCountries];

  if (parsedArgs.country) {
    const wanted = parsedArgs.country.toLowerCase();
    selected = selected.filter((country) => country.toLowerCase() === wanted);
    if (selected.length === 0) {
      throw new Error(`Country not found in 193 UN member list: ${parsedArgs.country}`);
    }
  }

  if (parsedArgs.start) {
    const startIndex = selected.findIndex((country) => country.toLowerCase() === parsedArgs.start.toLowerCase());
    if (startIndex === -1) {
      throw new Error(`Start country not found: ${parsedArgs.start}`);
    }
    selected = selected.slice(startIndex);
  }

  if (parsedArgs.limit) {
    selected = selected.slice(0, Number(parsedArgs.limit));
  }

  return selected;
}

function parseArgs(argv: string[]): Record<string, any> {
  const parsed: Record<string, any> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;

    const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
    const next = argv[index + 1];

    if (!next || next.startsWith("--")) {
      parsed[key] = true;
    } else {
      parsed[key] = next;
      index += 1;
    }
  }

  return parsed;
}

function serializeError(error) {
  return {
    name: error?.name || "Error",
    message: error?.message || String(error),
    status: error?.status || null,
    code: error?.code || null,
    cause: serializeCause(error?.cause)
  };
}

function serializeCause(cause) {
  if (!cause) return null;

  return {
    name: cause?.name || null,
    message: cause?.message || String(cause),
    code: cause?.code || null,
    errno: cause?.errno || null,
    syscall: cause?.syscall || null,
    hostname: cause?.hostname || null
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetries(operation) {
  const maxAttempts = Number(args.maxAttempts ?? 3);
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isRetryableError(error) || attempt === maxAttempts) break;

      const delayMs = Math.min(30000, 1000 * 2 ** (attempt - 1));
      console.warn(`retry ${attempt}/${maxAttempts} after ${error.message}; waiting ${delayMs}ms`);
      await sleep(delayMs);
    }
  }

  throw lastError;
}

function isRetryableError(error) {
  if (!error) return false;
  if (isQuotaError(error)) return false;
  if (error.status === 408 || error.status === 409 || error.status === 429 || error.status >= 500) return true;
  if (error.name === "APIConnectionError" || error.message === "Connection error.") return true;
  return ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN"].includes(error.code || error.cause?.code);
}

function isQuotaError(error) {
  const message = `${error?.message || ""} ${error?.code || ""}`.toLowerCase();
  return message.includes("exceeded your current quota") || message.includes("insufficient_quota");
}

async function loadDotEnv() {
  const envPath = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), ".env");

  try {
    const contents = await fs.readFile(envPath, "utf8");

    for (const line of contents.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const separatorIndex = trimmed.indexOf("=");
      if (separatorIndex === -1) continue;

      const key = trimmed.slice(0, separatorIndex).trim();
      const rawValue = trimmed.slice(separatorIndex + 1).trim();
      if (!key || process.env[key] !== undefined) continue;

      process.env[key] = rawValue.replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

const nullableString = { type: ["string", "null"] };
const nullableNumber = { type: ["number", "null"] };
const nullableBoolean = { type: ["boolean", "null"] };
const sourceIds = { type: "array", items: { type: "string" } };

const sourcedText = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableString,
    source_ids: sourceIds,
    notes: nullableString
  },
  required: ["value", "source_ids", "notes"]
};

const sourcedNumber = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableNumber,
    source_ids: sourceIds,
    notes: nullableString
  },
  required: ["value", "source_ids", "notes"]
};

const sourcedBoolean = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableBoolean,
    source_ids: sourceIds,
    notes: nullableString
  },
  required: ["value", "source_ids", "notes"]
};

const sourcedSelectionValue = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: { type: ["boolean", "string", "null"], enum: [true, false, "needs_manual_review", "uncertain", "partial", null] },
    source_ids: sourceIds,
    notes: nullableString
  },
  required: ["value", "source_ids", "notes"]
};

const incomeRequirementDisplay = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableString,
    currency_basis: nullableString,
    usd_monthly_value: nullableNumber,
    local_or_formula_value: nullableString,
    notes: nullableString,
    source_ids: sourceIds
  },
  required: ["value", "currency_basis", "usd_monthly_value", "local_or_formula_value", "notes", "source_ids"]
};

const routeSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    route_name: { type: "string" },
    route_type: {
      type: "string",
      enum: [
        "digital_nomad",
        "remote_worker",
        "freelance_self_employed",
        "entrepreneur",
        "independent_professional",
        "points_based_or_talent",
        "education_based",
        "tourist_to_self_employed",
        "employer_sponsored",
        "other"
      ]
    },
    availability: routeAvailabilitySchema,
    valid_for_selection: { type: ["boolean", "string"], enum: [true, false, "uncertain", "partial"] },
    independent_application_possible: nullableBoolean,
    local_employer_required: nullableBoolean,
    foreign_contract_or_income_required: nullableBoolean,
    direct_temporary_residence_possible: nullableBoolean,
    direct_permanent_residence_possible: nullableBoolean,
    minimum_monthly_income_usd: sourcedNumber,
    minimum_income_local_currency: sourcedText,
    income_requirement_display: incomeRequirementDisplay,
    income_proof_months: sourcedNumber,
    key_requirements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          requirement: { type: "string" },
          source_ids: sourceIds
        },
        required: ["requirement", "source_ids"]
      }
    },
    initial_validity: sourcedText,
    extension_rules: sourcedText,
    path_to_temporary_residence: sourcedText,
    path_to_permanent_residence: sourcedText,
    path_to_citizenship: sourcedText,
    notes: nullableString,
    source_ids: sourceIds
  },
  required: [
    "route_name",
    "route_type",
    "valid_for_selection",
    "availability",
    "independent_application_possible",
    "local_employer_required",
    "foreign_contract_or_income_required",
    "direct_temporary_residence_possible",
    "direct_permanent_residence_possible",
    "minimum_monthly_income_usd",
    "minimum_income_local_currency",
    "income_requirement_display",
    "income_proof_months",
    "key_requirements",
    "initial_validity",
    "extension_rules",
    "path_to_temporary_residence",
    "path_to_permanent_residence",
    "path_to_citizenship",
    "notes",
    "source_ids"
  ]
};

const visaApplicationSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    application_url: nullableString,
    application_url_type: {
      type: "string",
      enum: [
        "direct_application",
        "official_route_info",
        "official_general_visa_portal",
        "official_immigration_home",
        "not_found"
      ]
    },
    title: nullableString,
    source_ids: sourceIds,
    last_checked: { type: "string" },
    notes: nullableString
  },
  required: [
    "application_url",
    "application_url_type",
    "title",
    "source_ids",
    "last_checked",
    "notes"
  ]
};

const averageCitizenSalarySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    min_salary_usd_monthly: sourcedNumber,
    average_salary_usd_monthly: sourcedNumber,
    median_salary_usd_monthly: sourcedNumber,
    max_salary_usd_monthly: sourcedNumber,
    min_salary_local_currency: sourcedText,
    average_salary_local_currency: sourcedText,
    median_salary_local_currency: sourcedText,
    max_salary_local_currency: sourcedText,
    currency: nullableString,
    salary_basis: nullableString,
    period: nullableString,
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    source_ids: sourceIds,
    notes: nullableString
  },
  required: [
    "min_salary_usd_monthly",
    "average_salary_usd_monthly",
    "median_salary_usd_monthly",
    "max_salary_usd_monthly",
    "min_salary_local_currency",
    "average_salary_local_currency",
    "median_salary_local_currency",
    "max_salary_local_currency",
    "currency",
    "salary_basis",
    "period",
    "confidence",
    "source_ids",
    "notes"
  ]
};

const taxationSystemSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableString,
    rate_type: {
      type: ["string", "null"],
      enum: ["flat", "progressive", "none", "territorial", "remittance_basis", "special_regime", "mixed", "uncertain", null]
    },
    top_personal_income_tax_rate_percent: nullableNumber,
    tax_residency_rule: nullableString,
    income_scope: nullableString,
    special_regimes: nullableString,
    social_security: nullableString,
    progressive_tax_notes: nullableString,
    tax_brackets: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          rate_percent: nullableNumber,
          threshold_local: nullableString,
          threshold_usd_approx: nullableNumber,
          applies_to: nullableString,
          notes: nullableString,
          source_ids: sourceIds
        },
        required: [
          "rate_percent",
          "threshold_local",
          "threshold_usd_approx",
          "applies_to",
          "notes",
          "source_ids"
        ]
      }
    },
    confidence: { type: ["string", "null"], enum: ["high", "medium_high", "medium", "low", null] },
    source_ids: sourceIds,
    reviewed_at: nullableString,
    notes: nullableString
  },
  required: [
    "value",
    "rate_type",
    "top_personal_income_tax_rate_percent",
    "tax_residency_rule",
    "income_scope",
    "special_regimes",
    "social_security",
    "progressive_tax_notes",
    "tax_brackets",
    "confidence",
    "source_ids",
    "reviewed_at",
    "notes"
  ]
};

const digitalNomadTaxationSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: nullableString,
    route_tax_category: nullableString,
    top_or_screening_pit_rate_percent: nullableNumber,
    income_tax_display: nullableString,
    tax_residency_rule: nullableString,
    foreign_income_treatment: nullableString,
    special_digital_nomad_or_inbound_regime: nullableString,
    social_security_and_payroll: nullableString,
    fixed_payments: {
      type: "object",
      additionalProperties: false,
      properties: {
        status: nullableString,
        social_security_or_payroll: nullableString,
        visa_or_state_fees: nullableString,
        other_fixed_or_transaction_taxes: nullableString,
        notes: nullableString
      },
      required: [
        "status",
        "social_security_or_payroll",
        "visa_or_state_fees",
        "other_fixed_or_transaction_taxes",
        "notes"
      ]
    },
    practical_scenarios: {
      type: "object",
      additionalProperties: false,
      properties: {
        under_tax_residency_threshold: nullableString,
        tax_resident_remote_worker: nullableString,
        self_employed_or_local_registration: nullableString
      },
      required: [
        "under_tax_residency_threshold",
        "tax_resident_remote_worker",
        "self_employed_or_local_registration"
      ]
    },
    confidence: { type: ["string", "null"], enum: ["high", "medium_high", "medium", "low", null] },
    source_ids: sourceIds,
    reviewed_at: nullableString,
    notes: nullableString
  },
  required: [
    "value",
    "route_tax_category",
    "top_or_screening_pit_rate_percent",
    "income_tax_display",
    "tax_residency_rule",
    "foreign_income_treatment",
    "special_digital_nomad_or_inbound_regime",
    "social_security_and_payroll",
    "fixed_payments",
    "practical_scenarios",
    "confidence",
    "source_ids",
    "reviewed_at",
    "notes"
  ]
};

const settlementTrackSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    classification: {
      type: "string",
      enum: [
        "strong_citizenship_track",
        "possible_with_conversion",
        "weak_or_uncertain_citizenship_track",
        "temporary_nomad_only",
        "not_valid_no_regular_remote_work_route",
        "not_valid_no_current_route_confirmed",
        "not_valid_employer_or_job_offer_required",
        "not_valid_pending_implementation"
      ]
    },
    can_lead_to_citizenship_from_this_route: { type: ["boolean", "string"], enum: [true, false, "uncertain"] },
    citizenship_track_strength: {
      type: "string",
      enum: ["strong", "possible_with_conversion", "weak_or_uncertain", "none_or_separate_route_required", "none"]
    },
    requires_switch_to_another_status: { type: ["boolean", "string"], enum: [true, false, "uncertain"] },
    nomad_only_warning: nullableString,
    years_to_citizenship: nullableNumber,
    summary: nullableString,
    source_ids: sourceIds,
    reviewed_at: nullableString,
    notes: nullableString
  },
  required: [
    "classification",
    "can_lead_to_citizenship_from_this_route",
    "citizenship_track_strength",
    "requires_switch_to_another_status",
    "nomad_only_warning",
    "years_to_citizenship",
    "summary",
    "source_ids",
    "reviewed_at",
    "notes"
  ]
};

const birthrightCitizenshipSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    value: {
      type: "string",
      enum: [
        "unconditional_jus_soli",
        "conditional_jus_soli",
        "restricted_jus_soli",
        "mostly_jus_sanguinis_or_conditional",
        "jus_sanguinis_limited",
        "restricted_jus_sanguinis",
        "uncertain"
      ]
    },
    source_ids: sourceIds,
    notes: nullableString
  },
  required: ["value", "source_ids", "notes"]
};

const countryResearchSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    country: { type: "string" },
    researched_at: { type: "string" },
    valid_for_selection: { type: ["boolean", "string"], enum: [true, false, "uncertain", "partial"] },
    selection_summary: nullableString,
    visa_application: visaApplicationSchema,
    best_routes: { type: "array", items: routeSchema },
    rejected_routes: { type: "array", items: routeSchema },
    education_or_qualification_based_residence: {
      type: "object",
      additionalProperties: false,
      properties: {
        available_without_local_employer: nullableBoolean,
        gives_temporary_residence_directly: nullableBoolean,
        gives_permanent_residence_directly: nullableBoolean,
        summary: sourcedText
      },
      required: [
        "available_without_local_employer",
        "gives_temporary_residence_directly",
        "gives_permanent_residence_directly",
        "summary"
      ]
    },
    taxes: {
      type: "object",
      additionalProperties: false,
      properties: {
        tax_residency_rule: sourcedText,
        income_tax_rate_percent: sourcedNumber,
        social_contributions_percent: sourcedNumber,
        fixed_payments_usd_monthly: sourcedNumber,
        special_tax_regimes: sourcedText,
        caveats: nullableString,
        taxation_system: taxationSystemSchema,
        digital_nomad_taxation: digitalNomadTaxationSchema
      },
      required: [
        "tax_residency_rule",
        "income_tax_rate_percent",
        "social_contributions_percent",
        "fixed_payments_usd_monthly",
        "special_tax_regimes",
        "caveats",
        "taxation_system",
        "digital_nomad_taxation"
      ]
    },
    timeline: {
      type: "object",
      additionalProperties: false,
      properties: {
        years_to_temporary_residence: sourcedNumber,
        years_to_permanent_residence_after_temporary: sourcedNumber,
        years_to_citizenship_after_permanent_residence: sourcedNumber,
        total_years_to_citizenship: sourcedNumber,
        typical_citizenship_processing_time_months: sourcedNumber,
        key_conditions: sourcedText
      },
      required: [
        "years_to_temporary_residence",
        "years_to_permanent_residence_after_temporary",
        "years_to_citizenship_after_permanent_residence",
        "total_years_to_citizenship",
        "typical_citizenship_processing_time_months",
        "key_conditions"
      ]
    },
    marriage: {
      type: "object",
      additionalProperties: false,
      properties: {
        accelerates_citizenship_or_pr: nullableBoolean,
        years_of_marriage_or_residence_required: sourcedNumber,
        existing_marriage_effect: sourcedText,
        requirements_and_risks: sourcedText
      },
      required: [
        "accelerates_citizenship_or_pr",
        "years_of_marriage_or_residence_required",
        "existing_marriage_effect",
        "requirements_and_risks"
      ]
    },
    child_citizenship: {
      type: "object",
      additionalProperties: false,
      properties: {
        citizenship_principle: { type: "string", enum: ["jus_soli", "jus_sanguinis", "mixed", "uncertain"] },
        birthright_citizenship: birthrightCitizenshipSchema,
        child_gets_citizenship_if_both_parents_migrants: nullableBoolean,
        child_gets_citizenship_if_one_parent_local_citizen: nullableBoolean,
        child_gets_citizenship_if_one_parent_permanent_resident: nullableBoolean,
        if_both_parents_migrants: sourcedText,
        if_second_parent_local_citizen: sourcedText,
        parent_benefit_summary: sourcedText,
        benefit_to_migrant_father: sourcedText
      },
      required: [
        "citizenship_principle",
        "birthright_citizenship",
        "child_gets_citizenship_if_both_parents_migrants",
        "child_gets_citizenship_if_one_parent_local_citizen",
        "child_gets_citizenship_if_one_parent_permanent_resident",
        "if_both_parents_migrants",
        "if_second_parent_local_citizen",
        "parent_benefit_summary",
        "benefit_to_migrant_father"
      ]
    },
    passport: {
      type: "object",
      additionalProperties: false,
      properties: {
        index_name: nullableString,
        rank: sourcedNumber,
        visa_free_destinations: sourcedNumber,
        mobility_score: sourcedNumber,
        visa_required_destinations: sourcedNumber,
        visa_on_arrival_or_eta_destinations: sourcedNumber,
        notes: nullableString
      },
      required: [
        "index_name",
        "rank",
        "visa_free_destinations",
        "mobility_score",
        "visa_required_destinations",
        "visa_on_arrival_or_eta_destinations",
        "notes"
      ]
    },
    languages: {
      type: "object",
      additionalProperties: false,
      properties: {
        official_languages: { type: "array", items: { type: "string" } },
        english_remote_work_practicality: sourcedText,
        russian_or_ukrainian_practicality: sourcedText
      },
      required: [
        "official_languages",
        "english_remote_work_practicality",
        "russian_or_ukrainian_practicality"
      ]
    },
    labor_market: {
      type: "object",
      additionalProperties: false,
      properties: {
        average_wage_usd_monthly: sourcedNumber,
        median_wage_usd_monthly: sourcedNumber,
        average_citizen_salary: averageCitizenSalarySchema,
        cost_of_living_note: sourcedText
      },
      required: [
        "average_wage_usd_monthly",
        "median_wage_usd_monthly",
        "average_citizen_salary",
        "cost_of_living_note"
      ]
    },
    sources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          url: { type: "string" },
          publisher: nullableString,
          source_type: {
            type: "string",
            enum: ["official_government", "law", "tax_authority", "passport_index", "statistics", "reputable_secondary", "other"]
          },
          accessed_at: { type: "string" }
        },
        required: ["id", "title", "url", "publisher", "source_type", "accessed_at"]
      }
    },
    settlement_track: settlementTrackSchema,
    digital_nomad_pr_transition: prTransitionSchema,
    digital_nomad_citizenship_review: citizenshipReviewSchema,
    citizenship_track_strength: {
      type: "string",
      enum: ["strong", "possible_with_conversion", "weak_or_uncertain", "none_or_separate_route_required", "none"]
    },
    regular_foreign_contract_remote_work_fit: sourcedSelectionValue,
    fully_matched: { type: "boolean" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    notes: nullableString
  },
  required: [
    "country",
    "researched_at",
    "valid_for_selection",
    "selection_summary",
    "visa_application",
    "best_routes",
    "rejected_routes",
    "education_or_qualification_based_residence",
    "taxes",
    "timeline",
    "marriage",
    "child_citizenship",
    "passport",
    "languages",
    "labor_market",
    "sources",
    "settlement_track",
    "digital_nomad_pr_transition",
    "digital_nomad_citizenship_review",
    "citizenship_track_strength",
    "regular_foreign_contract_remote_work_fit",
    "fully_matched",
    "confidence",
    "notes"
  ]
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
