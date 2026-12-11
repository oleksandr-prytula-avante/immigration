import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import type { AppConfig } from './config/configuration';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { cors: false, bodyParser: false });
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: [/^http:\/\/(127\.0\.0\.1|localhost):\d+$/],
  });
  // Uploaded dataset previews can be as large as the bundled 11 MB dataset.
  app.use(json({ limit: '25mb' }));
  app.use(urlencoded({ extended: true, limit: '25mb' }));
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  app.enableShutdownHooks();

  const port = config.get<number>('app.port') ?? 3000;
  const host = config.get<AppConfig['host']>('app.host');
  if (host) {
    await app.listen(port, host);
  } else {
    await app.listen(port);
  }

  const where = host ? `${host}:${port}` : `port ${port}`;
  console.log(`API listening on ${where} (prefix /api)`);
  console.log(`Dashboard: http://127.0.0.1:${port}/`);
}

void bootstrap();
