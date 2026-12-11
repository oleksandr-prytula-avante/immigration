import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/i18n/language.service';
import type { DashboardFilters } from '../../core/models/country.model';

@Component({
  selector: 'app-filter-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="filters" aria-label="Filters">
      <label>
        {{ i18n.t('filter.search') }}
        <input
          type="search"
          [placeholder]="i18n.t('filter.searchPlaceholder')"
          [value]="filters().search"
          (input)="setSearch($event)"
        />
      </label>
      <label>
        {{ i18n.t('filter.route') }}
        <select [value]="filters().visa" (change)="setVisa($event)">
          <option value="all">{{ i18n.t('filter.all') }}</option>
          <option value="true">{{ i18n.t('filter.yes') }}</option>
          <option value="false">{{ i18n.t('filter.no') }}</option>
          <option value="uncertain">{{ i18n.t('filter.uncertainAvailability') }}</option>
          <option value="error">{{ i18n.t('filter.error') }}</option>
        </select>
      </label>
      <label>
        {{ i18n.t('filter.language') }}
        <select [value]="filters().language" (change)="setLanguage($event)">
          <option value="all">{{ i18n.t('filter.all') }}</option>
          @for (language of languages(); track language) {
            <option [value]="language">{{ language.toUpperCase() }}</option>
          }
          @if (hasMissingLanguage()) {
            <option value="missing">{{ i18n.t('filter.languageMissing') }}</option>
          }
        </select>
      </label>
      <label>
        {{ i18n.t('filter.incomeMax') }}
        <input
          type="number"
          min="0"
          step="100"
          [placeholder]="i18n.t('filter.exampleIncome')"
          [value]="filters().incomeMax"
          (input)="setMaximum('incomeMax', $event)"
        />
      </label>
      <label>
        {{ i18n.t('filter.taxMax') }}
        <input
          type="number"
          min="0"
          max="100"
          step="1"
          [placeholder]="i18n.t('filter.exampleTax')"
          [value]="filters().taxMax"
          (input)="setMaximum('taxMax', $event)"
        />
      </label>
      <label>
        {{ i18n.t('filter.yearsMax') }}
        <input
          type="number"
          min="0"
          step="1"
          [placeholder]="i18n.t('filter.exampleYears')"
          [value]="filters().citizenshipMax"
          (input)="setMaximum('citizenshipMax', $event)"
        />
      </label>
      <label>
        {{ i18n.t('filter.jusSoli') }}
        <select [value]="filters().jusSoli" (change)="setSelect('jusSoli', $event)">
          <option value="all">{{ i18n.t('filter.all') }}</option>
          <option value="yes">{{ i18n.t('filter.yes') }}</option>
          <option value="no">{{ i18n.t('filter.no') }}</option>
          <option value="uncertain">{{ i18n.t('filter.uncertain') }}</option>
        </select>
      </label>
      <label>
        {{ i18n.t('filter.citizenship') }}
        <select [value]="filters().citizenship" (change)="setSelect('citizenship', $event)">
          <option value="all">{{ i18n.t('filter.all') }}</option>
          <option value="confirmed">{{ i18n.t('filter.citConfirmed') }}</option>
          <option value="conditional">{{ i18n.t('filter.citConditional') }}</option>
          <option value="unconfirmed">{{ i18n.t('filter.citUnconfirmed') }}</option>
          <option value="not_available">{{ i18n.t('filter.citNone') }}</option>
          <option value="not_confirmed">{{ i18n.t('filter.citNotConfirmedAll') }}</option>
          <option value="not_applicable">{{ i18n.t('filter.citNotApplicable') }}</option>
          <option value="research_error">{{ i18n.t('filter.error') }}</option>
        </select>
      </label>
      <label>
        {{ i18n.t('filter.pr') }}
        <select [value]="filters().pr" (change)="setSelect('pr', $event)">
          <option value="all">{{ i18n.t('filter.all') }}</option>
          <option value="confirmed">{{ i18n.t('filter.citConfirmed') }}</option>
          <option value="conditional">{{ i18n.t('filter.prConditional') }}</option>
          <option value="unconfirmed">{{ i18n.t('filter.prUnconfirmed') }}</option>
          <option value="not_available">{{ i18n.t('filter.prNone') }}</option>
          <option value="not_applicable">{{ i18n.t('filter.citNotApplicable') }}</option>
          <option value="research_error">{{ i18n.t('filter.error') }}</option>
        </select>
      </label>
    </section>
  `,
})
export class FilterPanelComponent {
  protected readonly i18n = inject(LanguageService);
  readonly filters = input.required<DashboardFilters>();
  readonly languages = input<string[]>([]);
  readonly hasMissingLanguage = input(false);

  readonly filtersChange = output<Partial<DashboardFilters>>();

  protected setSearch(event: Event): void {
    this.filtersChange.emit({ search: (event.target as HTMLInputElement).value });
  }

  protected setVisa(event: Event): void {
    this.filtersChange.emit({ visa: (event.target as HTMLSelectElement).value });
  }

  protected setLanguage(event: Event): void {
    this.filtersChange.emit({ language: (event.target as HTMLSelectElement).value });
  }

  protected setSelect(
    name: 'jusSoli' | 'citizenship' | 'pr',
    event: Event,
  ): void {
    this.filtersChange.emit({ [name]: (event.target as HTMLSelectElement).value });
  }

  protected setMaximum(
    name: 'incomeMax' | 'taxMax' | 'citizenshipMax',
    event: Event,
  ): void {
    this.filtersChange.emit({ [name]: (event.target as HTMLInputElement).value });
  }
}
