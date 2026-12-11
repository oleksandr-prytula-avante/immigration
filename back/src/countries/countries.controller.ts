import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  CountriesService,
  type CountriesResponse,
  type CountryDetailResponse,
} from './countries.service';

@Controller('countries')
export class CountriesController {
  constructor(private readonly countriesService: CountriesService) {}

  /** Whole canonical dataset as normalized list rows (no full records). */
  @Get()
  listCountries(): Promise<CountriesResponse> {
    return this.countriesService.listCountries();
  }

  /**
   * Validates an uploaded dataset document (array or `{ meta, results }`)
   * and returns its normalized list rows. Nothing is persisted.
   */
  @Post('preview')
  previewDataset(@Body() body: unknown): CountriesResponse {
    return this.countriesService.previewDataset(body);
  }

  /** One country, including the complete research record. */
  @Get(':country')
  getCountry(@Param('country') country: string): Promise<CountryDetailResponse> {
    return this.countriesService.getCountry(decodeURIComponent(country));
  }
}
