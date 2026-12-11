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

const FILTER_HELP = 'Доступность визы номада не связана с оседанием: «да» означает действующую программу; неопределённая доступность означает, что факт работы программы не установлен. ПМЖ и гражданство: «да» требует полного документированного пути с сохранением удалённой работы на иностранного работодателя — без локального работодателя, брака или крупных инвестиций. Отдельная подача, смена статуса и выезд допустимы; время пребывания по визе номада может не засчитываться. «Да» = подтверждено; «усл.» = требуются дополнительные условия, возможно вне вашего профиля; «неподтв.» = доказательств недостаточно; «нет» = поддерживаемого пути нет. ПМЖ само по себе не означает гражданства. Язык — официальные языки страны, а не уровень практического владения. «Срок» показывает записанный срок до гражданства независимо от оценки гражданства; если число не записано, отображается исходное пояснение. Макс.-фильтры учитывают только известные значения. «Налог» — верхняя ориентировочная ставка по стране, а не ваша эффективная ставка и не ставка именно для номадов. Jus soli — безусловное гражданство по рождению. Карточки выше описывают весь загруженный датасет.';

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
    <main class="shell">
      <section class="topbar">
        <div>
          <p class="eyebrow">Исследование иммиграции</p>
          <h1>Панель стран</h1>
        </div>
        <label class="file-button">
          <input
            id="jsonFile"
            type="file"
            accept="application/json,.json"
            (change)="onFileSelected($event)"
          />
          Загрузить JSON
        </label>
      </section>

      <section class="metrics" aria-label="Whole dataset summary">
        <article>
          <span>{{ metrics().total }}</span>
          <p>Стран в датасете</p>
        </article>
        <article>
          <span>{{ metrics().validCount }}</span>
          <p>Маршрутов номада / удалённой работы</p>
        </article>
        <article>
          <span>{{ metrics().avgIncomeText }}</span>
          <p>Средний известный порог, USD/мес.</p>
        </article>
      </section>

      <app-filter-panel
        [filters]="filters()"
        [languages]="languages()"
        [hasMissingLanguage]="hasMissingLanguage()"
        (filtersChange)="onFiltersChange($event)"
      />

      <p class="filter-help">{{ filterHelp }}</p>

      <section class="status-row">
        <p role="status">{{ statusText() }}</p>
        <p aria-live="polite">Показано стран: <span>{{ visibleRows().length }}</span></p>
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

  protected readonly filterHelp = FILTER_HELP;

  protected readonly rows = signal<CountryListRow[]>([]);
  protected readonly filters = signal<DashboardFilters>({ ...DEFAULT_FILTERS });
  protected readonly sort = signal<SortState>({ ...DEFAULT_SORT });
  protected readonly selectedCountry = signal<string | null>(null);
  protected readonly statusText = signal('Загрузка данных исследования…');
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
      avgIncomeText: avgIncome === null ? 'НЕ НАЙДЕНО' : money(avgIncome),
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
              this.statusText.set(`Не удалось загрузить данные страны: ${error.message}`);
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
      this.statusText.set(`Загружен файл: ${file.name}`);
      this.selectedCountry.set(null);
      this.syncLanguageFilter();
      this.urlSyncEnabled.set(true);
    } catch (error) {
      if (version === this.loadVersion) {
        this.statusText.set(
          `Не удалось прочитать JSON: ${error instanceof Error ? error.message : String(error)}`,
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
        this.statusText.set(loadedStatusText(response.meta));
        this.applyUrlStateAfterData();
      },
      error: (error: Error) => {
        if (version !== this.loadVersion || this.hasUploadedDataset) return;
        this.statusText.set(
          `Не удалось загрузить данные по умолчанию: ${error.message}. Загрузите файл с результатами в формате JSON.`,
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
}

function loadedStatusText(meta: Record<string, any>): string {
  const prReviewDate = meta?.digital_nomad_pr_review?.reviewed_at;
  const citReviewDate = meta?.digital_nomad_citizenship_review?.reviewed_at;
  return `Данные загружены · полное исследование от ${meta?.last_full_research_date ?? 'дата не записана'}${
    prReviewDate ? ` · проверка «номад → ПМЖ» от ${prReviewDate}` : ''
  }${citReviewDate ? ` · проверка цепочки гражданства от ${citReviewDate}` : ''}`;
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
