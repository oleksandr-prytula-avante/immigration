import { Module } from '@nestjs/common';
import { CountriesController } from './countries.controller';
import { CountriesService } from './countries.service';
import { DatabaseCountriesRepository } from './database-countries.repository';
import { FileCountriesRepository } from './file-countries.repository';

@Module({
  controllers: [CountriesController],
  providers: [
    CountriesService,
    FileCountriesRepository,
    DatabaseCountriesRepository,
  ],
})
export class CountriesModule {}
