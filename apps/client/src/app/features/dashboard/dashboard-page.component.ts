import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  ElementRef,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CountriesApiService } from '../../core/countries-api.service';
import { LanguageService } from '../../core/i18n/language.service';
import {
  filterDashboardRows,
  languageKey,
  sortDashboardRows,
} from '../../core/filtering';
import { money } from '../../core/format';
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  type CountryData,
  type CountryDetail,
  type CountryListRow,
  type DashboardFilters,
  type SortKey,
  type SortState,
} from '../../core/models/country.model';
import {
  buildDashboardQueryParams,
  parseDashboardQuery,
  type DashboardUrlState,
} from '../../core/url-state';
import { CountryDetailsComponent } from '../country-details/country-details.component';
import { CountryTableComponent } from '../country-table/country-table.component';
import { FilterPanelComponent } from '../filter-panel/filter-panel.component';



/**
 * Dashboard page: owns dataset state (signals), filter/sort/selection,
 * URL query-state sync, canonical loading via the Nest API and local
 * JSON upload (validated server-side through the preview endpoint).
 */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FilterPanelComponent, CountryTableComponent, CountryDetailsComponent],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">IR</span>
          <span>{{ i18n.t('app.eyebrow') }}</span>
        </div>
        <div class="topbar-actions">
          <div class="lang-switch" role="group" [attr.aria-label]="i18n.t('lang.label')">
            <button
              type="button"
              (click)="i18n.set('ru')"
              [attr.aria-pressed]="i18n.current() === 'ru'"
            >RU</button>
            <button
              type="button"
              (click)="i18n.set('en')"
              [attr.aria-pressed]="i18n.current() === 'en'"
            >EN</button>
          </div>
          <label class="file-button">
            <input
              id="jsonFile"
              type="file"
              accept="application/json,.json"
              (change)="onFileSelected($event)"
            />
            {{ i18n.t('actions.upload') }}
          </label>
        </div>
      </div>
    </header>

    <main class="shell">
      <section class="metrics" aria-label="Whole dataset summary">
        <article>
          <span>{{ metrics().total }}</span>
          <p>{{ i18n.t('metrics.total') }}</p>
        </article>
        <article>
          <span>{{ metrics().validCount }}</span>
          <p>{{ i18n.t('metrics.valid') }}</p>
        </article>
        <article>
          <span>{{ metrics().avgIncomeText }}</span>
          <p>{{ i18n.t('metrics.avgIncome') }}</p>
        </article>
      </section>

      <app-filter-panel
        [filters]="filters()"
        [languages]="languages()"
        [hasMissingLanguage]="hasMissingLanguage()"
        (filtersChange)="onFiltersChange($event)"
      />

      <p class="filter-help">{{ i18n.t('table.filterHelp') }}</p>

      <section class="status-row">
        <p role="status">{{ statusText() }}</p>
        <p aria-live="polite">{{ i18n.t('table.shown') }} <span>{{ visibleRows().length }}</span></p>
      </section>

      <section class="content-grid">
        <app-country-table
          [rows]="visibleRows()"
          [selectedCountry]="selectedCountry()"
          [sort]="sort()"
          (sortChange)="onSortChange($event)"
          (countrySelect)="onCountrySelect($event)"
        />
        <app-country-details [detail]="detail()" />
      </section>
    </main>
  `,
})
export class DashboardPageComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CountriesApiService);
  protected readonly i18n = inject(LanguageService);

  protected readonly rows = signal<CountryListRow[]>([]);
  protected readonly filters = signal<DashboardFilters>({ ...DEFAULT_FILTERS });
  protected readonly sort = signal<SortState>({ ...DEFAULT_SORT });
  protected readonly selectedCountry = signal<string | null>(null);
  protected readonly statusText = signal(this.i18n.t('status.loading'));
  protected readonly detail = signal<CountryDetail | null>(null);
  private readonly urlSyncEnabled = signal(false);

  private readonly detailsComponent = viewChild(CountryDetailsComponent, {
    read: ElementRef,
  });

  private pendingUrlState: DashboardUrlState | null = null;
  private loadVersion = 0;
  private detailVersion = 0;
  private hasUploadedDataset = false;
  private uploadedRawData = new Map<string, CountryData>();

  protected readonly languages = computed<string[]>(() => {
    const languages = new Set<string>();
    for (const row of this.rows()) {
      for (const language of row.languages) {
        const key = languageKey(language);
        if (key) languages.add(key);
      }
    }
    return [...languages].sort((a, b) => a.localeCompare(b, 'en'));
  });

  protected readonly hasMissingLanguage = computed<boolean>(() =>
    this.rows().some((row) => row.languages.length === 0),
  );

  protected readonly visibleRows = computed<CountryListRow[]>(() =>
    sortDashboardRows(filterDashboardRows(this.rows(), this.filters()), this.sort()),
  );

  protected readonly metrics = computed(() => {
    const validRows = this.rows().filter((row) => row.valid === true);
    const incomes = validRows
      .map((row) => row.income)
      .filter((value): value is number => value !== null);
    const avgIncome = incomes.length
      ? Math.round(incomes.reduce((sum, value) => sum + value, 0) / incomes.length)
      : null;
    return {
      total: this.rows().length,
      validCount: validRows.length,
      avgIncomeText: avgIncome === null ? this.i18n.t('common.notFoundCaps') : money(avgIncome, this.i18n.current()),
    };
  });

  constructor() {
    // URL sync: reflect filters/sort/selection in the query string
    // (omitting defaults, exactly like the legacy dashboard).
    effect(() => {
      if (!this.urlSyncEnabled()) return;
      const params = buildDashboardQueryParams({
        filters: this.filters(),
        sort: this.sort(),
        selected: this.selectedCountry(),
      });
      untracked(() => {
        void this.router
          .navigate([], {
            relativeTo: this.route,
            queryParams: params,
            replaceUrl: true,
          })
          .catch(() => undefined);
      });
    });

    // Selection is cleared when the selected country is filtered out.
    effect(() => {
      const selected = this.selectedCountry();
      if (
        selected &&
        !this.visibleRows().some((row) => row.country === selected)
      ) {
        this.selectedCountry.set(null);
      }
    });

    // Detail loading: canonical countries come from the API, uploaded
    // countries are assembled from the locally retained raw record.
    effect(() => {
      const selected = this.selectedCountry();
      if (!selected) {
        this.detail.set(null);
        return;
      }
      if (this.hasUploadedDataset) {
        const row = this.rows().find((entry) => entry.country === selected);
        this.detail.set(
          row ? { ...row, data: this.uploadedRawData.get(selected) ?? {} } : null,
        );
        return;
      }
      const version = ++this.detailVersion;
      untracked(() => {
        this.api.getCountry(selected).subscribe({
          next: (detail) => {
            if (version === this.detailVersion && this.selectedCountry() === selected) {
              this.detail.set(detail);
            }
          },
          error: (error: Error) => {
            if (version === this.detailVersion && this.selectedCountry() === selected) {
              this.detail.set(null);
              this.statusText.set(this.i18n.t('status.loadFailedCountry', { message: error.message }));
            }
          },
        });
      });
    });
  }

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.pendingUrlState = parseDashboardQuery((name) => query.get(name));
    this.filters.set({ ...this.pendingUrlState.filters });
    this.sort.set({ ...this.pendingUrlState.sort });
    this.loadCanonical();
  }

  protected onFiltersChange(partial: Partial<DashboardFilters>): void {
    const next: DashboardFilters = { ...this.filters(), ...partial };

    const incompatible = ['not_applicable', 'research_error'] as const;
    if (
      (partial.citizenship && incompatible.includes(partial.citizenship as typeof incompatible[number])) ||
      (partial.pr && incompatible.includes(partial.pr as typeof incompatible[number]))
    ) {
      next.visa = 'all';
    }
    if (partial.visa !== undefined && partial.visa !== 'all') {
      if (next.citizenship === 'not_applicable' && partial.visa !== 'false') {
        next.citizenship = 'all';
      }
      if (next.citizenship === 'research_error' && partial.visa !== 'error') {
        next.citizenship = 'all';
      }
      if (next.pr === 'not_applicable' && partial.visa !== 'false') next.pr = 'all';
      if (next.pr === 'research_error' && partial.visa !== 'error') next.pr = 'all';
    }

    this.filters.set(next);
    this.selectedCountry.set(null);
  }

  protected onSortChange(key: SortKey): void {
    this.sort.update((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  }

  protected onCountrySelect(country: string): void {
    this.selectedCountry.set(country);
    const host = this.detailsComponent()?.nativeElement as HTMLElement | undefined;
    if (host) host.scrollTop = 0;
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const version = ++this.loadVersion;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (version !== this.loadVersion) return;
      const preview = await firstValueFrom(this.api.previewDataset(parsed));
      if (version !== this.loadVersion) return;

      this.hasUploadedDataset = true;
      this.uploadedRawData = buildRawDataMap(parsed);
      this.rows.set(preview.results);
      this.statusText.set(this.i18n.t('status.loadedFile', { name: file.name }));
      this.selectedCountry.set(null);
      this.syncLanguageFilter();
      this.urlSyncEnabled.set(true);
    } catch (error) {
      if (version === this.loadVersion) {
        this.statusText.set(
          this.i18n.t('status.readFailed', { message: error instanceof Error ? error.message : String(error) }),
        );
      }
    } finally {
      input.value = '';
    }
  }

  private loadCanonical(): void {
    const version = ++this.loadVersion;
    this.api.getCountries().subscribe({
      next: (response) => {
        if (version !== this.loadVersion || this.hasUploadedDataset) return;
        this.rows.set(response.results);
        this.statusText.set(this.loadedStatusText(response.meta));
        this.applyUrlStateAfterData();
      },
      error: (error: Error) => {
        if (version !== this.loadVersion || this.hasUploadedDataset) return;
        this.statusText.set(
          this.i18n.t('status.loadFailed', { message: error.message }),
        );
        this.rows.set([]);
        this.applyUrlStateAfterData();
      },
    });
  }

  private applyUrlStateAfterData(): void {
    const pending = this.pendingUrlState;
    if (pending) {
      const language = pending.filters.language;
      if (language !== 'all' && !this.isLanguageAvailable(language)) {
        this.filters.update((filters) => ({ ...filters, language: 'all' }));
      }
      this.selectedCountry.set(
        this.rows().some((row) => row.country === pending.selected)
          ? pending.selected
          : null,
      );
      this.pendingUrlState = null;
    }
    this.urlSyncEnabled.set(true);
  }

  private syncLanguageFilter(): void {
    const language = this.filters().language;
    if (language !== 'all' && !this.isLanguageAvailable(language)) {
      this.filters.update((filters) => ({ ...filters, language: 'all' }));
    }
  }

  private isLanguageAvailable(language: string): boolean {
    if (language === 'missing') return this.hasMissingLanguage();
    return this.languages().includes(language);
  }

  private loadedStatusText(meta: Record<string, any>): string {
    const prReviewDate = meta?.digital_nomad_pr_review?.reviewed_at;
    const citReviewDate = meta?.digital_nomad_citizenship_review?.reviewed_at;
    const date = meta?.last_full_research_date ?? this.i18n.t('status.dateNotRecorded');
    return (
      this.i18n.t('status.loaded', { date }) +
      (prReviewDate ? this.i18n.t('status.loadedPr', { date: prReviewDate }) : '') +
      (citReviewDate ? this.i18n.t('status.loadedCit', { date: citReviewDate }) : '')
    );
  }
}

function buildRawDataMap(document: unknown): Map<string, CountryData> {
  const results: unknown = Array.isArray(document)
    ? document
    : (document as { results?: unknown })?.results;
  const map = new Map<string, CountryData>();
  if (!Array.isArray(results)) return map;
  for (const item of results) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, any>;
    const data = (record.data ?? record) as CountryData;
    const country = (record.country ?? data.country) as string | undefined;
    if (typeof country === 'string' && country) map.set(country, data);
  }
  return map;
}
