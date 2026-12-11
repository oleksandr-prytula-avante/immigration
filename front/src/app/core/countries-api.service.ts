import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of, switchMap, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { LanguageService } from './i18n/language.service';
import type {
  CountryDetail,
  CountriesResponse,
} from './models/country.model';

/**
 * Client for the Nest countries API. Requests are relative (`api/...`):
 * in development the Angular dev server proxies them to Nest, in
 * production Nest serves the client at the same origin, and on static
 * hosting (GitHub Pages) the relative base keeps working under a
 * project sub-path.
 *
 * When no API is reachable, reads fall back to the pre-generated static
 * dataset (`assets/static-data/...`, produced at build time by
 * `scripts/build-static-data.mjs`). Upload preview always needs the API.
 */
@Injectable({ providedIn: 'root' })
export class CountriesApiService {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(LanguageService);
  private staticList: CountriesResponse | null = null;

  getCountries(): Observable<CountriesResponse> {
    return this.http.get<CountriesResponse>('api/countries').pipe(
      catchError((error: HttpErrorResponse) =>
        this.loadStaticList().pipe(
          catchError(() => throwError(() => this.toError(error))),
        ),
      ),
    );
  }

  getCountry(country: string): Observable<CountryDetail> {
    return this.http
      .get<CountryDetail>(`api/countries/${encodeURIComponent(country)}`)
      .pipe(
        catchError((error: HttpErrorResponse) =>
          this.loadStaticDetail(country).pipe(
            catchError(() => throwError(() => this.toError(error))),
          ),
        ),
      );
  }

  /** Validates an uploaded dataset document; nothing is persisted server-side. */
  previewDataset(document: unknown): Observable<CountriesResponse> {
    return this.http
      .post<CountriesResponse>('api/countries/preview', document)
      .pipe(catchError((error: HttpErrorResponse) => throwError(() => this.toError(error))));
  }

  private loadStaticList(): Observable<CountriesResponse> {
    if (this.staticList) return of(this.staticList);
    return this.http
      .get<CountriesResponse>('assets/static-data/list.json')
      .pipe(tap((response) => (this.staticList = response)));
  }

  private loadStaticDetail(country: string): Observable<CountryDetail> {
    return this.loadStaticList().pipe(
      switchMap((list) => {
        const row =
          list.results.find((entry) => entry.country === country) ??
          list.results.find(
            (entry) => entry.country.toLocaleLowerCase() === country.toLocaleLowerCase(),
          );
        if (!row?.detailFile) {
          return throwError(() => new Error(this.i18n.t('errors.staticUnavailable')));
        }
        return this.http.get<CountryDetail>(
          `assets/static-data/details/${row.detailFile}`,
        );
      }),
    );
  }

  private toError(error: HttpErrorResponse): Error {
    const bodyMessage = (error.error as { message?: unknown } | null)?.message;
    if (typeof bodyMessage === 'string' && bodyMessage) return new Error(bodyMessage);
    if (error.status === 0) return new Error(this.i18n.t('errors.network'));
    return new Error(`HTTP ${error.status}${error.statusText ? ` ${error.statusText}` : ''}`);
  }
}
