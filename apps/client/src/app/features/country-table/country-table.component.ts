import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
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
    <div class="table-wrap" role="region" aria-label="Сравнение стран; прокручивайте таблицу горизонтально для остальных столбцов" tabindex="0">
      <table>
        <thead>
          <tr>
            <th [class]="headerClass('country')" [attr.aria-sort]="ariaSort('country')" scope="col">
              <button type="button" (click)="toggleSort('country')">Страна</button>
            </th>
            <th class="route-col" scope="col">Маршрут номада / удалённой работы</th>
            <th class="income-col" [attr.aria-sort]="ariaSort('income')" scope="col">
              <button type="button" (click)="toggleSort('income')">Доход</button>
            </th>
            <th [attr.aria-sort]="ariaSort('tax')" scope="col">
              <button type="button" (click)="toggleSort('tax')">Налог (верх.)</button>
            </th>
            <th class="nomad-col" [attr.aria-sort]="ariaSort('nomadTransition')" scope="col">
              <button type="button" (click)="toggleSort('nomadTransition')">Гражданство</button>
            </th>
            <th class="years-col" [attr.aria-sort]="ariaSort('citizenship')" scope="col">
              <button type="button" (click)="toggleSort('citizenship')">Срок</button>
            </th>
            <th class="pr-col" [attr.aria-sort]="ariaSort('prPath')" scope="col">
              <button type="button" (click)="toggleSort('prPath')">ПМЖ</button>
            </th>
            <th [attr.aria-sort]="ariaSort('jusSoli')" scope="col">
              <button type="button" (click)="toggleSort('jusSoli')">Jus soli</button>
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
                      <span class="language-chip more">+{{ row.languages.length - 1 }} ещё</span>
                    }
                  } @else {
                    <span class="language-chip">Не найден</span>
                  }
                </span>
              </td>
              <td class="route-col">
                {{ row.bestRouteName ?? (row.status === 'error' ? 'Ошибка исследования' : 'Нет') }}
                <span class="subtext">{{ row.bestRouteType ?? '' }}</span>
              </td>
              <td class="income-col">{{ formatIncome(row) }}</td>
              <td>{{ formatTax(row) }}</td>
              <td class="nomad-col" [title]="row.nomadTransition.description ?? ''">
                <app-status-pill
                  [label]="transitionLabel(row.nomadTransition.status)"
                  [tone]="row.nomadTransition.tone"
                  [title]="citizenshipTransitionTitle(row.nomadTransition.status)"
                />
              </td>
              <td class="years-col" [attr.data-years]="row.citizenshipYears ?? ''">
                @if (row.citizenshipYears !== null) {
                  {{ formatYears(row.citizenshipYears) }}
                } @else if (yearsText(row).length > 60) {
                  <button
                    type="button"
                    class="timeline-note-icon"
                    [title]="yearsText(row)"
                    [attr.aria-label]="'Срок до гражданства (' + row.country + '): ' + yearsText(row)"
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
                  [label]="transitionLabel(row.prTransition.status)"
                  [tone]="row.prTransition.tone"
                  [title]="prTransitionTitle(row.prTransition.status)"
                />
              </td>
              <td>
                <app-status-pill
                  [label]="jusSoliLabel(row.jusSoli)"
                  [tone]="jusSoliTone(row.jusSoli)"
                />
              </td>
            </tr>
          } @empty {
            <tr><td colspan="8">Нет стран, соответствующих выбранным фильтрам.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class CountryTableComponent {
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
    return row.citizenshipYearsText ?? (row.status === 'error' ? 'Ошибка исследования' : 'Не записано');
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
