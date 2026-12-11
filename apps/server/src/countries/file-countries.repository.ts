import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile, stat } from 'node:fs/promises';
import type { AppConfig } from '../config/configuration';
import { CountriesRepository, type RawDataset } from './countries.repository';

interface CachedDataset {
  mtimeMs: number;
  dataset: RawDataset;
}

/**
 * Serves the canonical research dataset from {@link AppConfig.dataFile}
 * (`data/all-countries.json` by default). The parsed document is cached and
 * re-read only when the file changes on disk.
 */
@Injectable()
export class FileCountriesRepository extends CountriesRepository {
  readonly sourceName = 'file' as const;
  private readonly logger = new Logger(FileCountriesRepository.name);
  private cache: CachedDataset | null = null;

  constructor(private readonly config: ConfigService) {
    super();
  }

  async getDataset(): Promise<RawDataset> {
    const dataFile = this.config.get<AppConfig['dataFile']>('app.dataFile');
    if (!dataFile) throw new Error('DATA_FILE is not configured.');

    const { mtimeMs } = await stat(dataFile);
    if (this.cache && this.cache.mtimeMs === mtimeMs) return this.cache.dataset;

    const parsed: unknown = JSON.parse(await readFile(dataFile, 'utf8'));
    const dataset = normalizeRawDocument(parsed);
    this.cache = { mtimeMs, dataset };
    this.logger.log(`Loaded ${dataset.results.length} countries from ${dataFile}`);
    return dataset;
  }
}

export function normalizeRawDocument(parsed: unknown): RawDataset {
  if (Array.isArray(parsed)) return { meta: {}, results: parsed, source: 'file' };
  if (parsed && typeof parsed === 'object') {
    const document = parsed as { meta?: unknown; results?: unknown };
    if (Array.isArray(document.results)) {
      return {
        meta:
          document.meta && typeof document.meta === 'object' && !Array.isArray(document.meta)
            ? (document.meta as Record<string, unknown>)
            : {},
        results: document.results as Array<Record<string, any>>,
        source: 'file',
      };
    }
  }
  throw new Error('Dataset file must be an array or an object with a results array.');
}
