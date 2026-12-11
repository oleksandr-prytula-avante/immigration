import { registerAs } from '@nestjs/config';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * Locates the repository root by walking up from this file's compiled
 * location (`apps/server/dist/config`) until the canonical dataset is
 * found. This keeps default paths working regardless of the process
 * working directory (npm workspace scripts run inside `apps/server`).
 */
export function resolveRepoRoot(): string {
  let dir = __dirname;
  for (let depth = 0; depth < 8; depth++) {
    if (existsSync(join(dir, 'data', 'all-countries.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export function defaultClientDistPath(): string {
  return join(resolveRepoRoot(), 'apps', 'client', 'dist', 'client', 'browser');
}

export type DataSourceMode = 'auto' | 'file' | 'database';

export interface AppConfig {
  port: number;
  host?: string;
  /** Absolute path of the fallback JSON dataset. */
  dataFile: string;
  dataSource: DataSourceMode;
  databaseUrl?: string;
  pgSslRejectUnauthorized: boolean;
  /** Absolute path of the built Angular client (dist/.../browser). */
  clientDistPath: string;
}

function parseDataSource(value: string | undefined): DataSourceMode {
  return value === 'file' || value === 'database' ? value : 'auto';
}

export default registerAs(
  'app',
  (): AppConfig => {
    const repoRoot = resolveRepoRoot();
    return {
      port: Number.parseInt(process.env.PORT ?? '3000', 10),
      host: process.env.HOST || undefined,
      dataFile: resolve(
        repoRoot,
        process.env.DATA_FILE ?? join('data', 'all-countries.json'),
      ),
      dataSource: parseDataSource(process.env.DATA_SOURCE),
      databaseUrl:
        process.env.DATABASE_URL ?? process.env.SUPABASE_DB_URL ?? undefined,
      pgSslRejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
      clientDistPath: resolve(
        repoRoot,
        process.env.CLIENT_DIST_PATH ?? defaultClientDistPath(),
      ),
    };
  },
);
