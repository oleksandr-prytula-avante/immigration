import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CountriesApiService } from './countries-api.service';
import { LanguageService } from './i18n/language.service';
import type { CountryDetail, CountryListRow } from './models/country.model';

const alphaRow = {
  country: 'Alpha',
  status: 'ok',
  detailFile: 'alpha.json',
} as unknown as CountryListRow;

const alphaDetail = {
  ...alphaRow,
  data: { country: 'Alpha', selection_summary: 'Alpha summary' },
} as unknown as CountryDetail;

describe('CountriesApiService', () => {
  let service: CountriesApiService;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    service = TestBed.inject(CountriesApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('prefers the API list when it is reachable', () => {
    let result: unknown;
    service.getCountries().subscribe((value) => (result = value));

    const request = httpMock.expectOne('api/countries');
    request.flush({ meta: {}, source: 'database', results: [alphaRow] });

    expect(result).toMatchObject({ source: 'database', results: [{ country: 'Alpha' }] });
    httpMock.verify();
  });

  it('falls back to the static list when the API is unavailable (GitHub Pages)', () => {
    let result: unknown;
    service.getCountries().subscribe((value) => (result = value));

    httpMock.expectOne('api/countries').flush('missing', { status: 404, statusText: 'Not Found' });
    const staticRequest = httpMock.expectOne('assets/static-data/list.json');
    staticRequest.flush({ meta: {}, source: 'static', results: [alphaRow] });

    expect(result).toMatchObject({ source: 'static', results: [{ country: 'Alpha' }] });
    httpMock.verify();
  });

  it('falls back to the static detail file for a country', () => {
    let result: unknown;
    service.getCountry('Alpha').subscribe((value) => (result = value));

    httpMock
      .expectOne('api/countries/Alpha')
      .flush('missing', { status: 404, statusText: 'Not Found' });
    httpMock
      .expectOne('assets/static-data/list.json')
      .flush({ meta: {}, source: 'static', results: [alphaRow] });
    httpMock.expectOne('assets/static-data/details/alpha.json').flush(alphaDetail);

    expect(result).toMatchObject({ country: 'Alpha', data: { country: 'Alpha' } });
    httpMock.verify();
  });

  it('surfaces a Russian message when neither API nor static data responds', () => {
    TestBed.inject(LanguageService).set('ru');
    let failure: Error | undefined;
    service.getCountries().subscribe({
      error: (error: Error) => (failure = error),
    });

    httpMock.expectOne('api/countries').flush(null, { status: 0, statusText: '' });
    httpMock
      .expectOne('assets/static-data/list.json')
      .flush('missing', { status: 404, statusText: 'Not Found' });

    expect(failure?.message).toBe('Не удалось связаться с сервером.');
    httpMock.verify();
  });
});
