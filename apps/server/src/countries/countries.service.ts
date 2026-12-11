import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  normalizeResults,
  type NormalizedCountry,
} from '@immigration/domain/dataset-model.js';
import type { AppConfig } from '../config/configuration';
import { DatabaseCountriesRepository } from './database-countries.repository';
import { FileCountriesRepository } from './file-countries.repository';
import type { RawDataset } from './countries.repository';

/**
 * List projection: every normalized field except the full country record,
 * plus the record notes so client-side text search matches the legacy
 * dashboard (which searched `data.notes`).
 */
export type CountryListRow = Omit<NormalizedCountry, 'data'> & { notes: string };

export interface CountriesResponse {
  meta: Record<string, unknown>;
  source: RawDataset['source'];
  results: CountryListRow[];
}

export interface CountryDetailResponse
  extends Omit<NormalizedCountry, 'data'> {
  data: NormalizedCountry['data'];
  notes: string;
  meta: Record<string, unknown>;
  source: RawDataset['source'];
}

/**
 * Normalizes raw datasets with the shared `@immigration/domain` rules (the
 * same code the research scripts and importer use) and serves list, detail
 * and upload-preview projections.
 */
@Injectable()
export class CountriesService {
  private readonly logger = new Logger(CountriesService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly fileRepository: FileCountriesRepository,
    private readonly databaseRepository: DatabaseCountriesRepository,
  ) {}

  /** Normalized rows for the whole canonical dataset, without full records. */
  async listCountries(): Promise<CountriesResponse> {
    const dataset = await this.getRawDataset();
    return {
      meta: dataset.meta,
      source: dataset.source,
      results: normalizeResults(dataset.results).map(toListRow),
    };
  }

  /** One fully normalized country, including its complete research record. */
  async getCountry(name: string): Promise<CountryDetailResponse> {
    const dataset = await this.getRawDataset();
    const item =
      dataset.results.find((entry) => entry.country === name) ??
      dataset.results.find(
        (entry) =>
          typeof entry.country === 'string' &&
          entry.country.toLocaleLowerCase() === name.toLocaleLowerCase(),
      );
    if (!item) throw new NotFoundException(`Country not found: ${name}`);

    const [row] = normalizeResults([item]);
    if (!row) throw new NotFoundException(`Country not found: ${name}`);
    return {
      ...row,
      notes: typeof row.data?.notes === 'string' ? row.data.notes : '',
      meta: dataset.meta,
      source: dataset.source,
    };
  }

  /**
   * Validates and normalizes an uploaded dataset document without storing
   * it. Mirrors the legacy dashboard upload: invalid files are rejected
   * with the same messages the domain validation produces.
   */
  previewDataset(body: unknown): CountriesResponse {
    try {
      const meta =
        body && typeof body === 'object' && !Array.isArray(body)
          ? ((body as { meta?: Record<string, unknown> }).meta ?? {})
          : {};
      return { meta, source: 'file', results: normalizeResults(body).map(toListRow) };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid dataset document.',
      );
    }
  }

  private async getRawDataset(): Promise<RawDataset> {
    const mode = this.config.get<AppConfig['dataSource']>('app.dataSource') ?? 'auto';
    if (mode === 'file') return this.fileRepository.getDataset();
    if (mode === 'database') return this.databaseRepository.getDataset();

    // auto: prefer the database when configured, fall back to the file.
    const databaseUrl = this.config.get<AppConfig['databaseUrl']>('app.databaseUrl');
    if (!databaseUrl) return this.fileRepository.getDataset();
    try {
      return await this.databaseRepository.getDataset();
    } catch (error) {
      this.logger.warn(
        `Database data source unavailable (${error instanceof Error ? error.message : String(error)}); falling back to ${this.config.get<string>('app.dataFile')}.`,
      );
      return this.fileRepository.getDataset();
    }
  }
}

function toListRow(row: NormalizedCountry): CountryListRow {
  const { data, ...listRow } = row;
  return {
    ...listRow,
    notes: typeof data?.notes === 'string' ? data.notes : '',
  };
}
