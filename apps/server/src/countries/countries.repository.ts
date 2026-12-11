/** Raw, un-normalized dataset as stored by a data source. */
export interface RawDataset {
  meta: Record<string, unknown>;
  results: Array<Record<string, any>>;
  source: 'file' | 'database';
}

export abstract class CountriesRepository {
  abstract readonly sourceName: 'file' | 'database';
  abstract getDataset(): Promise<RawDataset>;
}
