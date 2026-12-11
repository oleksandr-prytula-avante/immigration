import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CountriesApiService } from '../../core/countries-api.service';
import type {
  CountryDetail,
  CountryListRow,
  TransitionReview,
} from '../../core/models/country.model';
import { DashboardPageComponent } from './dashboard-page.component';

function transition(status: string, label: string, rank: number): TransitionReview {
  return { status, label, tone: 'good', rank, review: null };
}

function row(partial: Partial<CountryListRow>): CountryListRow {
  return {
    country: 'Alpha',
    status: 'ok',
    availability: 'current',
    valid: true,
    selectionValid: false,
    confidence: 'high',
    summary: 'Alpha summary',
    bestRouteName: 'Digital Nomad Visa',
    bestRouteType: 'digital_nomad',
    nomadRoute: null,
    citizenshipTrack: 'missing',
    citizenshipCategory: 'confirmed',
    nomadTransition: transition('confirmed', 'YES', 1),
    prTransition: transition('confirmed', 'YES', 1),
    languages: ['English'],
    jusSoli: false,
    income: 1000,
    incomeText: null,
    tax: 10,
    taxText: null,
    citizenshipYears: 5,
    citizenshipYearsText: null,
    sourceCount: 2,
    error: null,
    notes: '',
    ...partial,
  };
}

const alpha = row({ country: 'Alpha' });
const beta = row({
  country: 'Beta',
  valid: false,
  availability: 'not_available',
  bestRouteName: null,
  nomadTransition: transition('not_applicable', 'N/A', 5),
  prTransition: transition('not_applicable', 'N/A', 5),
});
const failed = row({
  country: 'Failed',
  status: 'error',
  valid: null,
  availability: 'research_error',
  error: { message: 'Network failure' },
});

const alphaDetail: CountryDetail = {
  ...alpha,
  data: {
    country: 'Alpha',
    selection_summary: 'Alpha summary',
    researched_at: '2026-08-01',
    notes: 'Alpha notes',
    sources: [{ id: 'S1', title: 'Official', url: 'https://example.org/alpha' }],
  },
};

describe('DashboardPageComponent', () => {
  it('renders API rows, applies the default visa filter and shows details on selection', async () => {
    localStorage.setItem('immigration-dashboard-lang', 'ru');
    const api = {
      getCountries: vi.fn(() =>
        of({ meta: { last_full_research_date: '2026-08-15' }, source: 'file', results: [alpha, beta, failed] }),
      ),
      getCountry: vi.fn((country: string) => {
        if (country !== 'Alpha') throw new Error(`unexpected country ${country}`);
        return of(alphaDetail);
      }),
      previewDataset: vi.fn(() => of({ meta: {}, source: 'file', results: [] })),
    };

    await TestBed.configureTestingModule({
      imports: [DashboardPageComponent],
      providers: [
        provideRouter([{ path: '', component: DashboardPageComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CountriesApiService, useValue: api },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DashboardPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const visibleCountries = (): string[] =>
      Array.from(element.querySelectorAll<HTMLElement>('tr[data-country]')).map(
        (entry) => entry.dataset.country ?? '',
      );

    // Default filter is visa=true: only the current nomad route is shown.
    expect(visibleCountries()).toEqual(['Alpha']);
    expect(element.querySelector('[role="status"]')).toBeNull();
    expect(element.querySelectorAll('.metrics article span')[0]?.textContent).toContain('3');

    // Russian interface chrome (robotics-ai palette build).
    expect(element.querySelector('.brand')?.textContent).toContain('Исследование иммиграции');
    expect(element.querySelector('h1')).toBeNull();
    expect(element.querySelector('.file-button')?.textContent).toContain('Загрузить JSON');
    expect(element.textContent).toContain('Стран в датасете');
    expect(element.textContent).toContain('Маршрутов номада / удалённой работы');
    expect(element.textContent).toContain('Показано стран:');
    const headerTexts = Array.from(element.querySelectorAll('th')).map((th) => th.textContent ?? '');
    expect(headerTexts.join(' ')).toContain('Гражданство');
    expect(headerTexts.join(' ')).toContain('Срок');
    expect(headerTexts.join(' ')).toContain('ПМЖ');
    expect(headerTexts.join(' ')).toContain('Доход');
    const labels = Array.from(element.querySelectorAll('label')).map((l) => l.textContent ?? '');
    expect(labels.join(' ')).toContain('Поиск');
    expect(labels.join(' ')).toContain('Макс. доход, USD/мес.');
    expect(labels.join(' ')).toContain('Безусловное jus soli');
    expect(labels.join(' ')).toContain('ПМЖ после статуса номада');
    const uncertainOption = element.querySelector('option[value="uncertain"]');
    expect(uncertainOption?.textContent).toContain('Неопределённая доступность');
    // Alpha row: Russian pills and pluralized years.
    const alphaRow = element.querySelector('tr[data-country="Alpha"]');
    expect(alphaRow?.querySelector('.nomad-col .pill')?.textContent?.trim()).toBe('ДА');
    expect(alphaRow?.querySelector('.pr-col .pill')?.textContent?.trim()).toBe('ДА');
    expect(alphaRow?.textContent).toContain('5 лет');

    // Visa = ALL reveals every row.
    const visaSelect = element.querySelectorAll<HTMLSelectElement>('select')[0];
    visaSelect.value = 'all';
    visaSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(visibleCountries()).toContain('Beta');
    expect(visibleCountries()).toContain('Failed');

    // Text search filters locally over the normalized rows.
    const searchInput = element.querySelector<HTMLInputElement>('input[type="search"]');
    expect(searchInput).toBeTruthy();
    searchInput!.value = 'bet';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(visibleCountries()).toEqual(['Beta']);
    searchInput!.value = '';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(visibleCountries()).toContain('Beta');

    // Selecting a country loads its details from the API.
    const alphaButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('tr[data-country="Alpha"] button.country-select'),
    )[0]!;
    alphaButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getCountry).toHaveBeenCalledWith('Alpha');
    expect(element.querySelector('#detailsPanel h2')?.textContent).toBe('Alpha');
    expect(element.querySelector('#detailsPanel')?.textContent).toContain('Alpha summary');
    expect(element.querySelector('#detailsPanel')?.textContent).toContain('Official');

    // Russian detail sections.
    const detailsText = element.querySelector('#detailsPanel')?.textContent ?? '';
    expect(detailsText).toContain('Качество исследования:');
    expect(detailsText).toContain('ПМЖ после статуса номада');
    expect(detailsText).toContain('Гражданство после статуса номада');
    expect(detailsText).toContain('Обзор страны');
    expect(detailsText).toContain('Дата исследования:');
    expect(detailsText).toContain('Ключевые цифры');
    expect(detailsText).toContain('Срок до гражданства:');
    expect(detailsText).toContain('Источники');
    expect(detailsText).toContain('Полные данные');

    // Language switcher toggles the whole interface RU <-> EN.
    const langButton = (code: string): HTMLButtonElement =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('.lang-switch button')).find(
        (button) => button.textContent?.trim() === code,
      )!;
    expect(langButton('RU')).toBeTruthy();
    expect(langButton('EN')).toBeTruthy();
    expect(langButton('RU').getAttribute('aria-pressed')).toBe('true');

    langButton('EN').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('.brand')?.textContent).toContain('Immigration Research');
    expect(element.querySelector('.file-button')?.textContent).toContain('Upload JSON');
    expect(element.textContent).toContain('Countries in dataset');
    expect(element.querySelector('#detailsPanel')?.textContent).toContain('Country overview');
    expect(langButton('EN').getAttribute('aria-pressed')).toBe('true');
    expect(document.title).toBe('Immigration Research Dashboard');

    langButton('RU').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.brand')?.textContent).toContain('Исследование иммиграции');
  });
});
