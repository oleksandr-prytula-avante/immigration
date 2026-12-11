import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/i18n/language.service';
import {
  citizenshipTransitionTitle,
  formatIncome,
  formatTax,
  formatYears,
  jusSoliLabel,
  jusSoliTone,
  prTransitionTitle,
  transitionLabel,
} from '../../core/format';
import type {
  CountryListRow,
  SortKey,
  SortState,
} from '../../core/models/country.model';
import { StatusPillComponent } from '../../shared/status-pill/status-pill.component';

const SORTABLE: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: 'country', label: 'Страна' },
  { key: 'income', label: 'Доход', className: 'income-col' },
  { key: 'tax', label: 'Налог (верх.)' },
  { key: 'nomadTransition', label: 'Гражданство', className: 'nomad-col' },
  { key: 'citizenship', label: 'Срок' },
  { key: 'prPath', label: 'ПМЖ', className: 'pr-col' },
  { key: 'jusSoli', label: 'Jus soli' },
];

@Component({
  selector: 'app-country-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusPillComponent],
  template: `
    <div class="table-wrap" role="region" [attr.aria-label]="i18n.t('table.regionLabel')" tabindex="0">
      <table>
        <thead>
          <tr>
            <th [class]="headerClass('country')" [attr.aria-sort]="ariaSort('country')" scope="col">
              <button type="button" (click)="toggleSort('country')">{{ i18n.t('table.country') }}</button>
            </th>
            <th class="route-col" scope="col">{{ i18n.t('table.route') }}</th>
            <th class="income-col" [attr.aria-sort]="ariaSort('income')" scope="col">
              <button type="button" (click)="toggleSort('income')">{{ i18n.t('table.income') }}</button>
            </th>
            <th [attr.aria-sort]="ariaSort('tax')" scope="col">
              <button type="button" (click)="toggleSort('tax')">{{ i18n.t('table.tax') }}</button>
            </th>
            <th class="nomad-col" [attr.aria-sort]="ariaSort('nomadTransition')" scope="col">
              <button type="button" (click)="toggleSort('nomadTransition')">{{ i18n.t('table.citizenship') }}</button>
            </th>
            <th class="years-col" [attr.aria-sort]="ariaSort('citizenship')" scope="col">
              <button type="button" (click)="toggleSort('citizenship')">{{ i18n.t('table.years') }}</button>
            </th>
            <th class="pr-col" [attr.aria-sort]="ariaSort('prPath')" scope="col">
              <button type="button" (click)="toggleSort('prPath')">{{ i18n.t('table.pr') }}</button>
            </th>
            <th [attr.aria-sort]="ariaSort('jusSoli')" scope="col">
              <button type="button" (click)="toggleSort('jusSoli')">{{ i18n.t('table.jusSoli') }}</button>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.country) {
            <tr
              [class.active]="row.country === selectedCountry()"
              [attr.data-country]="row.country"
              (click)="select(row.country)"
            >
              <td>
                <button
                  type="button"
                  class="country-name country-select"
                  aria-controls="detailsPanel"
                  [attr.aria-pressed]="row.country === selectedCountry()"
                  (click)="select(row.country)"
                >{{ row.country }}</button>
                <span class="language-chip-row">
                  @if (row.languages.length) {
                    <span class="language-chip">{{ row.languages[0] }}</span>
                    @if (row.languages.length > 1) {
                      <span class="language-chip more">+{{ row.languages.length - 1 }} {{ i18n.t('table.more') }}</span>
                    }
                  } @else {
                    <span class="language-chip">{{ i18n.t('filter.languageMissing') }}</span>
                  }
                </span>
              </td>
              <td class="route-col">
                {{ row.bestRouteName ?? (row.status === 'error' ? i18n.t('filter.error') : i18n.t('filter.no')) }}
                <span class="subtext">{{ row.bestRouteType ?? '' }}</span>
              </td>
              <td class="income-col">{{ formatIncome(row, i18n.current()) }}</td>
              <td>{{ formatTax(row, i18n.current()) }}</td>
              <td class="nomad-col" [title]="row.nomadTransition.description ?? ''">
                <app-status-pill
                  [label]="transitionLabel(row.nomadTransition.status, i18n.current())"
                  [tone]="row.nomadTransition.tone"
                  [title]="citizenshipTransitionTitle(row.nomadTransition.status, i18n.current())"
                />
              </td>
              <td class="years-col" [attr.data-years]="row.citizenshipYears ?? ''">
                @if (row.citizenshipYears !== null) {
                  {{ formatYears(row.citizenshipYears, i18n.current()) }}
                } @else if (yearsText(row).length > 60) {
                  <button
                    type="button"
                    class="timeline-note-icon"
                    [title]="yearsText(row)"
                    [attr.aria-label]="i18n.t('table.timelineAria', { country: row.country }) + ' ' + yearsText(row)"
                    aria-controls="detailsPanel"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true" focusable="false">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 11v6" />
                      <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
                    </svg>
                  </button>
                } @else {
                  <span class="timeline-note" [title]="yearsText(row)">{{ yearsText(row) }}</span>
                }
              </td>
              <td class="pr-col" [title]="row.prTransition.summary ?? ''">
                <app-status-pill
                  [label]="transitionLabel(row.prTransition.status, i18n.current())"
                  [tone]="row.prTransition.tone"
                  [title]="prTransitionTitle(row.prTransition.status, i18n.current())"
                />
              </td>
              <td>
                <app-status-pill
                  [label]="jusSoliLabel(row.jusSoli, i18n.current())"
                  [tone]="jusSoliTone(row.jusSoli)"
                />
              </td>
            </tr>
          } @empty {
            <tr><td colspan="8">{{ i18n.t('table.empty') }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class CountryTableComponent {
  protected readonly i18n = inject(LanguageService);
  readonly rows = input.required<CountryListRow[]>();
  readonly selectedCountry = input<string | null>(null);
  readonly sort = input.required<SortState>();

  readonly sortChange = output<SortKey>();
  readonly countrySelect = output<string>();

  protected readonly formatIncome = formatIncome;
  protected readonly formatTax = formatTax;
  protected readonly formatYears = formatYears;
  protected readonly jusSoliLabel = jusSoliLabel;
  protected readonly jusSoliTone = jusSoliTone;
  protected readonly transitionLabel = transitionLabel;
  protected readonly citizenshipTransitionTitle = citizenshipTransitionTitle;
  protected readonly prTransitionTitle = prTransitionTitle;
  protected readonly sortableKeys = SORTABLE.map((entry) => entry.key);

  protected yearsText(row: CountryListRow): string {
    return row.citizenshipYearsText ?? (row.status === 'error' ? this.i18n.t('filter.error') : this.i18n.t('common.notRecorded'));
  }

  protected headerClass(key: SortKey): string {
    return SORTABLE.find((entry) => entry.key === key)?.className ?? '';
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
    if (this.sort().key !== key) return 'none';
    return this.sort().direction === 'asc' ? 'ascending' : 'descending';
  }

  protected toggleSort(key: SortKey): void {
    this.sortChange.emit(key);
  }

  protected select(country: string): void {
    this.countrySelect.emit(country);
  }
}
