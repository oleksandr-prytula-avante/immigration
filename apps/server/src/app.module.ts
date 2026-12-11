import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import configuration, {
  defaultClientDistPath,
  resolveRepoRoot,
} from './config/configuration';
import { CountriesModule } from './countries/countries.module';
import { HealthModule } from './health/health.module';

const clientDistPath = resolve(
  resolveRepoRoot(),
  process.env.CLIENT_DIST_PATH ?? defaultClientDistPath(),
);
const hasClientBuild = existsSync(join(clientDistPath, 'index.html'));

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    // In production the API also serves the built Angular client.
    // In development the Angular dev server serves the UI and proxies /api.
    ...(hasClientBuild
      ? [
          ServeStaticModule.forRoot({
            rootPath: clientDistPath,
            exclude: ['/api/{*path}'],
          }),
        ]
      : []),
    CountriesModule,
    HealthModule,
  ],
})
export class AppModule {}
