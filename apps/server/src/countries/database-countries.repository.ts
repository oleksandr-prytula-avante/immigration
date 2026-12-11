import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import type { AppConfig } from '../config/configuration';
import { CountriesRepository, type RawDataset } from './countries.repository';

interface ResearchRunRow {
  id: string;
  metadata: Record<string, unknown>;
}

interface CountryRow {
  country: string;
  status: 'ok' | 'error';
  data: Record<string, unknown>;
  error: Record<string, unknown> | null;
}

/**
 * Serves the latest complete research run from Supabase/Postgres
 * (`public.research_runs`, `public.countries`, `public.country_snapshots`).
 * The pool is created lazily so the file fallback can be used without a
 * configured database.
 */
@Injectable()
export class DatabaseCountriesRepository
  extends CountriesRepository
  implements OnModuleDestroy
{
  readonly sourceName = 'database' as const;
  private readonly logger = new Logger(DatabaseCountriesRepository.name);
  private pool: pg.Pool | null = null;

  constructor(private readonly config: ConfigService) {
    super();
  }

  async getDataset(): Promise<RawDataset> {
    const pool = this.getPool();

    const runResult = await pool.query<ResearchRunRow>(
      `select id, metadata
       from public.research_runs
       where imported_country_count = expected_country_count
       order by imported_at desc
       limit 1`,
    );
    const run = runResult.rows[0];
    if (!run) return { meta: {}, results: [], source: 'database' };

    const countries = await pool.query<CountryRow>(
      `select
         c.name as country,
         c.status,
         c.data,
         s.error
       from public.countries c
       left join public.country_snapshots s
         on s.country_id = c.id and s.run_id = $1
       where c.last_run_id = $1
       order by c.name`,
      [run.id],
    );

    const results = countries.rows.map((row) => ({
      country: row.country,
      status: row.status,
      data: row.data,
      error: row.error,
    }));
    this.logger.log(`Loaded ${results.length} countries from database run ${run.id}`);
    return { meta: run.metadata ?? {}, results, source: 'database' };
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
    this.pool = null;
  }

  private getPool(): pg.Pool {
    if (this.pool) return this.pool;

    const connectionString =
      this.config.get<AppConfig['databaseUrl']>('app.databaseUrl');
    if (!connectionString) {
      throw new Error('Set SUPABASE_DB_URL or DATABASE_URL to use the database data source.');
    }

    this.pool = new pg.Pool({
      connectionString,
      connectionTimeoutMillis: 5_000,
      query_timeout: 15_000,
      ssl:
        process.env.PGSSLMODE === 'disable'
          ? false
          : {
              rejectUnauthorized:
                this.config.get<boolean>('app.pgSslRejectUnauthorized') ?? true,
            },
    });
    return this.pool;
  }
}
