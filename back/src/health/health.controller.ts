import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/configuration';

@Controller('health')
export class HealthController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  health(): {
    status: string;
    framework: string;
    dataSource: NonNullable<AppConfig['dataSource']>;
    timestamp: string;
  } {
    return {
      status: 'ok',
      framework: 'NestJS',
      dataSource: this.config.get<AppConfig['dataSource']>('app.dataSource') ?? 'auto',
      timestamp: new Date().toISOString(),
    };
  }
}
