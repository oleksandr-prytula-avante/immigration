import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { DashboardFilters } from '../../core/models/country.model';

@Component({
  selector: 'app-filter-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="filters" aria-label="Filters">
      <label>
        Поиск
        <input
          type="search"
          placeholder="Страна, маршрут, ПМЖ…"
          [value]="filters().search"
          (input)="setSearch($event)"
        />
      </label>
      <label>
        Маршрут цифрового кочевника / удалённой работы
        <select [value]="filters().visa" (change)="setVisa($event)">
          <option value="all">Все</option>
          <option value="true">Да</option>
          <option value="false">Нет</option>
          <option value="uncertain">Неопределённая доступность</option>
          <option value="error">Ошибка исследования</option>
        </select>
      </label>
      <label>
        Язык
        <select [value]="filters().language" (change)="setLanguage($event)">
          <option value="all">Все</option>
          @for (language of languages(); track language) {
            <option [value]="language">{{ language.toUpperCase() }}</option>
          }
          @if (hasMissingLanguage()) {
            <option value="missing">Не найден</option>
          }
        </select>
      </label>
      <label>
        Макс. доход, USD/мес.
        <input
          type="number"
          min="0"
          step="100"
          placeholder="Напр., 3500"
          [value]="filters().incomeMax"
          (input)="setMaximum('incomeMax', $event)"
        />
      </label>
      <label>
        Макс. верхняя ставка налога, %
        <input
          type="number"
          min="0"
          max="100"
          step="1"
          placeholder="Напр., 20"
          [value]="filters().taxMax"
          (input)="setMaximum('taxMax', $event)"
        />
      </label>
      <label>
        Макс. срок до гражданства, лет
        <input
          type="number"
          min="0"
          step="1"
          placeholder="Напр., 7"
          [value]="filters().citizenshipMax"
          (input)="setMaximum('citizenshipMax', $event)"
        />
      </label>
      <label>
        Безусловное jus soli
        <select [value]="filters().jusSoli" (change)="setSelect('jusSoli', $event)">
          <option value="all">Все</option>
          <option value="yes">Да</option>
          <option value="no">Нет</option>
          <option value="uncertain">Неопределённо</option>
        </select>
      </label>
      <label>
        Гражданство
        <select [value]="filters().citizenship" (change)="setSelect('citizenship', $event)">
          <option value="all">Все</option>
          <option value="confirmed">Да — подтверждённый путь</option>
          <option value="conditional">Усл. — нужна доп. правомочность</option>
          <option value="unconfirmed">Неподтв. — путь не установлен</option>
          <option value="not_available">Нет — поддерживаемого пути нет</option>
          <option value="not_confirmed">Не подтверждено — все варианты</option>
          <option value="not_applicable">Н/П — нет визы номада</option>
          <option value="research_error">Ошибка исследования</option>
        </select>
      </label>
      <label>
        ПМЖ после статуса номада
        <select [value]="filters().pr" (change)="setSelect('pr', $event)">
          <option value="all">Все</option>
          <option value="confirmed">Да — подтверждённый путь</option>
          <option value="conditional">Условно — нужна доп. правомочность</option>
          <option value="unconfirmed">Не подтверждено</option>
          <option value="not_available">Нет — недоступно</option>
          <option value="not_applicable">Н/П — нет визы номада</option>
          <option value="research_error">Ошибка исследования</option>
        </select>
      </label>
    </section>
  `,
})
export class FilterPanelComponent {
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
