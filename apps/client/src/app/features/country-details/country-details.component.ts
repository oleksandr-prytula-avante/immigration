import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  citizenshipCategoryLabel,
  citizenshipTrackDescription,
  citizenshipTrackLabel,
  citizenshipTrackTone,
  citizenshipTransitionTitle,
  formatApplicationUrlType,
  formatBooleanish,
  formatBracketUsd,
  formatCitizenshipTrack,
  formatIncome,
  formatIncomeProof,
  formatNullable,
  formatResearchQuality,
  formatStatusMeaning,
  formatTax,
  formatYears,
  numberValue,
  periodParts,
  prTransitionTitle,
  safeHttpUrl,
  sourcedMoneyParts,
  sourcedParts,
  transitionLabel,
  type SourcedParts,
} from '../../core/format';
import type { CountryData, CountryDetail, PillTone } from '../../core/models/country.model';
import { SourcedValueComponent } from '../../shared/sourced-value/sourced-value.component';
import { StatusPillComponent } from '../../shared/status-pill/status-pill.component';

interface PillParts {
  label: string;
  tone: PillTone | string;
}

/**
 * Country detail panel. Ported section-by-section from the legacy
 * dashboard renderer (`renderDetails` in the old `app.js`), including
 * sourced-value rendering, tax brackets, salary, sources and full JSON.
 */
@Component({
  selector: 'app-country-details',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusPillComponent, SourcedValueComponent],
  host: {
    class: 'details',
    id: 'detailsPanel',
    'aria-label': 'Selected country details',
  },
  template: `
    @let row = detail();
    @if (!row) {
      <p class="empty">Выберите страну в таблице, чтобы увидеть подробности.</p>
    } @else if (row.status === 'error') {
      <h2>{{ row.country }}</h2>
      <p class="summary">Запрос по этой стране завершился ошибкой.</p>
      <div class="detail-block">
        <h3>Ошибка</h3>
        <p>{{ row.error?.message ?? 'Неизвестная ошибка' }}</p>
      </div>
    } @else {
      @let data = row.data;
      @let route = row.nomadRoute;
      <h2>{{ row.country }}</h2>
      <p class="summary">{{ row.summary || 'Описание не заполнено.' }}</p>
      <app-status-pill [label]="statusPill(row).label" [tone]="statusPill(row).tone" />
      <p class="subtext">{{ formatResearchQuality(row) }}</p>
      <p class="explain">{{ formatStatusMeaning(row) }}</p>

      <div class="detail-block">
        <h3>ПМЖ после статуса номада</h3>
        <app-status-pill
          [label]="transitionLabel(row.prTransition.status)"
          [tone]="row.prTransition.tone"
          [title]="prTransitionTitle(row.prTransition.status)"
        />
        <p class="summary">{{ row.prTransition.summary }}</p>
        @if (row.prTransition.review; as review) {
          <ul class="detail-list">
            <li>Преемный статус: {{ review.qualifying_status ?? 'Подтверждённого статуса нет' }}</li>
            <li>Профиль удалённой работы: {{ formatBooleanish(review.remote_work_profile_supported) }}</li>
            <li>Требуется смена статуса: {{ formatBooleanish(review.requires_status_switch) }}</li>
            <li>Требуется выезд: {{ formatBooleanish(review.requires_exit) }}</li>
            <li>Время номада засчитывается в срок ПМЖ: {{ formatBooleanish(review.nomad_time_counts_toward_pr) }}</li>
            <li>Срок до ПМЖ по этому маршруту:
              <app-sourced-value [parts]="chainYearsParts(review.years_to_pr, review.notes)" />
            </li>
            <li>Проверено: {{ review.reviewed_at }}</li>
          </ul>
          <ul class="detail-list compact">
            @for (requirement of asStringArray(review.requirements); track $index) {
              <li>{{ requirement }}</li>
            }
          </ul>
          @if (review.years_to_pr !== null) {
            <p class="summary">{{ review.notes }}</p>
          }
          @if (asStringArray(review.source_ids).length) {
            <span class="source-ids">{{ asStringArray(review.source_ids).join(', ') }}</span>
          }
        }
      </div>

      <div class="detail-block">
        <h3>Гражданство после статуса номада</h3>
        <app-status-pill
          [label]="transitionLabel(row.nomadTransition.status)"
          [tone]="row.nomadTransition.tone"
          [title]="citizenshipTransitionTitle(row.nomadTransition.status)"
        />
        <p class="summary">{{ row.nomadTransition.description }}</p>
        @if (row.nomadTransition.review; as review) {
          <ul class="detail-list">
            <li>Подтверждающий статус: {{ review.qualifying_status ?? 'Не установлен' }}</li>
            <li>Профиль удалённой работы: {{ formatBooleanish(review.remote_work_profile_supported) }}</li>
            <li>Требуется смена статуса: {{ formatBooleanish(review.requires_status_switch) }}</li>
            <li>Требуется выезд: {{ formatBooleanish(review.requires_exit) }}</li>
            <li>Для гражданства требуется ПМЖ: {{ formatBooleanish(review.requires_permanent_residence) }}</li>
            <li>Время номада засчитывается в срок до гражданства: {{ formatBooleanish(review.nomad_time_counts_toward_citizenship) }}</li>
            <li>Минимальный срок до гражданства по этой цепочке:
              <app-sourced-value [parts]="chainYearsParts(review.years_to_citizenship, review.notes)" />
            </li>
            <li>Проверено: {{ review.reviewed_at }}</li>
          </ul>
          <p class="explain">Засчитываемое проживание не включает время рассмотрения заявки и необязательное первоначальное пребывание. Отдельный столбец «Срок» сохраняет записанный срок до гражданства по стране, который может относиться к другому маршруту.</p>
          <ul class="detail-list compact">
            @for (requirement of asStringArray(review.requirements); track $index) {
              <li>{{ requirement }}</li>
            }
          </ul>
          @if (review.years_to_citizenship !== null) {
            <p class="summary">{{ review.notes }}</p>
          }
          @if (asStringArray(review.source_ids).length) {
            <span class="source-ids">{{ asStringArray(review.source_ids).join(', ') }}</span>
          }
        }
      </div>

      <div class="detail-block">
        <h3>Обзор страны</h3>
        <ul class="detail-list">
          <li>Маршрут номада / удалённой работы: {{ row.valid === true ? 'ДА' : row.availability === 'unconfirmed' ? 'Не подтверждено' : 'НЕТ' }}</li>
          <li>Соответствие профилю удалённой работы: {{ remoteWorkFit(data).value }}@if (remoteWorkFit(data).notes) {
            <span class="subtext">{{ remoteWorkFit(data).notes }}</span>
          }</li>
          <li>Гражданство:
            <app-status-pill
              [label]="transitionLabel(row.nomadTransition.status)"
              [tone]="row.nomadTransition.tone"
              [title]="citizenshipTransitionTitle(row.nomadTransition.status)"
            />
            <span class="subtext">{{ row.nomadTransition.description }}</span>
          </li>
          <li>Категория гражданства: {{ citizenshipCategoryLabel(row.citizenshipCategory) }}</li>
          <li>Уверенность: {{ upper(data.confidence) }}</li>
          <li>Дата исследования: {{ data.researched_at ?? 'Не найдено' }}</li>
          <li>Число источников: {{ row.sourceCount }}</li>
        </ul>
        <p class="summary">{{ data.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Маршрут цифрового кочевника / удалённой работы</h3>
        <p>{{ route?.route_name ?? 'Не найдено' }}</p>
        @if (!route) {
          <p class="empty compact">Данные о маршруте не найдены.</p>
        } @else {
          <ul class="detail-list compact">
            <li>Тип: {{ route.route_type ?? 'Не найдено' }}</li>
            @if (route.availability) {
              <li>Доступность программы: <app-sourced-value [parts]="plain(route.availability)" /></li>
            }
            <li>Независимая подача: {{ formatBooleanish(route.independent_application_possible) }}</li>
            <li>Требуется локальный работодатель: {{ formatBooleanish(route.local_employer_required) }}</li>
            <li>Иностранный контракт / доход: {{ formatBooleanish(route.foreign_contract_or_income_required) }}</li>
            <li>Временный ВНЖ по начальному маршруту: {{ formatBooleanish(route.direct_temporary_residence_possible) }}</li>
            <li>ПМЖ по начальному маршруту: {{ formatBooleanish(route.direct_permanent_residence_possible) }}</li>
          </ul>
          <ul class="detail-list compact">
            <li>Минимальный доход, USD: <app-sourced-value [parts]="sourcedMoney(route.minimum_monthly_income_usd)" /></li>
            <li>Минимальный доход в местной валюте: <app-sourced-value [parts]="plain(route.minimum_income_local_currency)" /></li>
            <li>Подтверждение дохода за (мес.): <app-sourced-value [parts]="periodPartsValue(route.income_proof_months, 'MO')" /></li>
            <li>Первичное разрешение: <app-sourced-value [parts]="plain(route.initial_validity)" /></li>
            <li>Продление: <app-sourced-value [parts]="plain(route.extension_rules ?? route.initial_validity)" /></li>
            <li>Путь к временному ВНЖ: <app-sourced-value [parts]="plain(route.path_to_temporary_residence)" /></li>
            <li>Путь к ПМЖ: <app-sourced-value [parts]="plain(route.path_to_permanent_residence)" /></li>
            <li>Путь к гражданству: <app-sourced-value [parts]="plain(route.path_to_citizenship)" /></li>
          </ul>
          @if (asRecords(route.key_requirements).length) {
            <ul class="detail-list compact">
              @for (item of asRecords(route.key_requirements); track $index) {
                <li>Требование: {{ item.requirement ?? item }}@if (sourceIds(item).length) {
                  <span class="source-ids">{{ sourceIds(item).join(', ') }}</span>
                }</li>
              }
            </ul>
          } @else {
            <p class="empty compact">Ключевые требования не найдены.</p>
          }
        }
        <p class="summary">{{ route?.notes ?? route?.initial_validity?.value ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Подача на визу</h3>
        <p class="explain">Официальная ссылка для подачи — при подтверждении; иначе самый надёжный официальный маршрут или страница иммиграционной службы из датасета.</p>
        @if (visaUrl(data); as url) {
          <div class="sources">
            <a [href]="url" target="_blank" rel="noreferrer">{{ data.visa_application.title || data.visa_application.application_url }}</a>
          </div>
          <ul class="detail-list compact">
            <li>Тип: {{ formatApplicationUrlType(data.visa_application.application_url_type) }}</li>
            <li>Проверено: {{ data.visa_application.last_checked ?? 'Не найдено' }}</li>
          </ul>
          <p class="summary">{{ data.visa_application.notes ?? '' }}</p>
        } @else {
          <p class="empty compact">Официальная ссылка для подачи не найдена.</p>
          <p class="summary">{{ data.visa_application?.notes ?? '' }}</p>
        }
      </div>

      <div class="detail-block">
        <h3>Ключевые цифры</h3>
        <p class="explain">Доход — порог по маршруту, налог — верхняя или ориентировочная ставка подоходного налога, а срок до гражданства — записанный по стране и не зависит от оценки гражданства.</p>
        <ul class="detail-list">
          <li>Доход: {{ formatIncome(row) }}</li>
          <li>Подтверждение дохода: {{ formatIncomeProof(route) }}</li>
          <li>Налог: {{ formatTax(row) }}</li>
          <li>Срок до гражданства: {{ yearsDisplay(row) }}</li>
        </ul>
      </div>

      <div class="detail-block">
        <h3>Налоговая система</h3>
        <p class="explain">Значения налога — ориентировочные данные. При прогрессивной шкале показана верхняя предельная ставка, а не ожидаемая эффективная.</p>
        <ul class="detail-list">
          <li>Тип ставки: {{ data.taxes?.taxation_system?.rate_type ?? 'Не найдено' }}</li>
          <li>Верхняя / ориентировочная ставка: {{ topTaxRate(data) }}</li>
          <li>Налоговое резидентство: {{ data.taxes?.taxation_system?.tax_residency_rule ?? 'Не найдено' }}</li>
          <li>Категории доходов: {{ data.taxes?.taxation_system?.income_scope ?? 'Не найдено' }}</li>
          <li>Специальные режимы: {{ data.taxes?.taxation_system?.special_regimes ?? 'Не найдено' }}</li>
          <li>Социальные / зарплатные взносы: {{ data.taxes?.taxation_system?.social_security ?? 'Не найдено' }}</li>
          <li>О прогрессивной шкале: {{ data.taxes?.taxation_system?.progressive_tax_notes ?? 'Не найдено' }}</li>
        </ul>
        @if (asRecords(data.taxes?.taxation_system?.tax_brackets).length) {
          <div class="tax-brackets">
            @for (bracket of asRecords(data.taxes?.taxation_system?.tax_brackets); track $index) {
              <div class="tax-bracket">
                <strong>{{ formatNullable(bracket.rate_percent, (value) => value + '%') }}</strong>
                <span>{{ bracket.threshold_local ?? 'Порог не найден' }}</span>
                <small>{{ formatBracketUsd(bracket.threshold_usd_approx) }}</small>
                <p>{{ bracket.applies_to ?? bracket.notes ?? '' }}</p>
              </div>
            }
          </div>
        } @else {
          <p class="empty compact">Данные о налоговых скобках отсутствуют.</p>
        }
        <p class="summary">{{ data.taxes?.taxation_system?.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Налогообложение цифровых кочевников</h3>
        <p class="explain">Особенности налогообложения по конкретному маршруту для удалённых работников, фрилансеров и статусов в стиле номадов. Они могут отличаться от обычного налогообложения наёмных работников.</p>
        <ul class="detail-list">
          <li>Категория маршрута: {{ data.taxes?.digital_nomad_taxation?.route_tax_category ?? 'Не найдено' }}</li>
          <li>Налогообложение иностранного дохода: {{ data.taxes?.digital_nomad_taxation?.foreign_income_treatment ?? 'Не найдено' }}</li>
          <li>Специальный режим для номадов / въезжающих: {{ data.taxes?.digital_nomad_taxation?.special_digital_nomad_or_inbound_regime ?? 'Не найдено' }}</li>
          <li>Социальные / зарплатные взносы: {{ data.taxes?.digital_nomad_taxation?.social_security_and_payroll ?? 'Не найдено' }}</li>
          <li>Фиксированные платежи: {{ data.taxes?.digital_nomad_taxation?.fixed_payments?.status ?? 'Не найдено' }}</li>
          <li>Примечания о фиксированных платежах: {{ data.taxes?.digital_nomad_taxation?.fixed_payments?.notes ?? 'Не найдено' }}</li>
        </ul>
        <p class="summary">{{ data.taxes?.digital_nomad_taxation?.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Контекст оседания в стране</h3>
        <p class="explain">Эти общие сведения по стране могут описывать другой маршрут или более раннее исследование. Итоговую оценку гражданства определяет датированная проверка цепочки выше, включая подходящие преемные статусы.</p>
        <p class="explain">{{ citizenshipTrackDescription(row.citizenshipTrack) }}</p>
        <ul class="detail-list">
          <li>Категория:
            <app-status-pill
              [label]="citizenshipTrackLabel(row.citizenshipTrack)"
              [tone]="citizenshipTrackTone(row.citizenshipTrack)"
            />
          </li>
          <li>Исходная классификация: {{ data.settlement_track?.classification ?? 'Не найдено' }}</li>
          <li>Сила маршрута к гражданству: {{ data.settlement_track?.citizenship_track_strength ?? data.citizenship_track_strength ?? 'Не найдено' }}</li>
          <li>Гражданство по этому маршруту: {{ formatCitizenshipTrack(data.settlement_track?.can_lead_to_citizenship_from_this_route) }}</li>
          <li>Нужна смена статуса: {{ formatBooleanish(data.settlement_track?.requires_switch_to_another_status) }}</li>
          <li>Предупреждение о маршруте номада: {{ data.settlement_track?.nomad_only_warning ?? 'Не найдено' }}</li>
        </ul>
        <p>{{ data.timeline?.key_conditions?.value ?? 'Не найдено.' }}</p>
        <p class="summary">{{ data.settlement_track?.summary ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Срок до гражданства в стране</h3>
        <p class="explain">Столбец «Срок» показывает записанный по стране срок до гражданства независимо от оценки гражданства. Примечания поясняют соответствующий маршрут и условия.</p>
        <ul class="detail-list">
          <li>Всего лет: <app-sourced-value [parts]="periodPartsValue(data.timeline?.total_years_to_citizenship)" /></li>
          <li>До временного ВНЖ: <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_temporary_residence)" /></li>
          <li>От временного ВНЖ до ПМЖ: <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_permanent_residence_after_temporary ?? data.timeline?.permanent_residence_years)" /></li>
          <li>От ПМЖ до гражданства: <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_citizenship_after_permanent_residence)" /></li>
          <li>Срок рассмотрения заявки: <app-sourced-value [parts]="periodPartsValue(data.timeline?.typical_citizenship_processing_time_months ?? data.timeline?.citizenship_processing_time, 'MONTHS')" /></li>
        </ul>
        <p class="summary"><app-sourced-value [parts]="plain(data.timeline?.key_conditions ?? data.timeline?.status_transition_notes)" /></p>
      </div>

      <div class="detail-block">
        <h3>Брак и дети</h3>
        <p class="explain">Семейные сведения разделяют гражданство ребёнка по рождению, пользу для родителя через ребёнка и преимущества брака. Гражданство ребёнка или супруга обычно не означает автоматического гражданства для заявителя.</p>
        <ul class="detail-list">
          <li>Гражданство ребёнка по рождению: <app-sourced-value [parts]="plain(data.child_citizenship?.birthright_citizenship)" /></li>
          <li>Если оба родителя — мигранты: <app-sourced-value [parts]="plain(data.child_citizenship?.if_both_parents_migrants)" /></li>
          <li>Если второй родитель — гражданин страны: <app-sourced-value [parts]="plain(data.child_citizenship?.if_second_parent_local_citizen)" /></li>
          <li>Польза для отца-мигранта: <app-sourced-value [parts]="plain(data.child_citizenship?.benefit_to_migrant_father)" /></li>
          <li>Лет брака / проживания для гражданства: <app-sourced-value [parts]="periodPartsValue(data.marriage?.years_of_marriage_or_residence_required ?? data.marriage?.years_to_citizenship_via_marriage)" /></li>
          <li>Ускоряет ли получение гражданства или ПМЖ: {{ formatBooleanish(data.marriage?.accelerates_citizenship_or_pr) }}</li>
          <li>Влияние существующего брака: <app-sourced-value [parts]="plain(data.marriage?.existing_marriage_effect ?? data.marriage?.existing_marriage_impact)" /></li>
        </ul>
        <p>{{ data.marriage?.requirements_and_risks?.value ?? 'Не найдено.' }}</p>
        <p class="summary">{{ data.marriage?.genuine_marriage_warning?.value ?? data.child_citizenship?.parent_benefit_summary?.value ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Паспорт и языки</h3>
        <p class="explain">Значения паспорта взяты из сохранённого индекса паспортов; языки — официальные языки страны, а не гарантия практической поддержки на английском.</p>
        <ul class="detail-list">
          <li>Индекс: {{ data.passport?.index_name ?? 'Не записан' }}</li>
          <li>Место в рейтинге: <app-sourced-value [parts]="rankParts(data.passport?.rank)" /></li>
          @if (data.passport?.mobility_score) {
            <li>Совокупный доступ (индекс): <app-sourced-value [parts]="periodPartsValue(data.passport.mobility_score, 'DESTINATIONS')" /></li>
          }
          <li>Строго безвизовые направления: <app-sourced-value [parts]="periodPartsValue(data.passport?.visa_free_destinations, 'DESTINATIONS')" /></li>
          <li>Языки: {{ (data.languages?.official_languages ?? []).join(', ') || 'Не найдено' }}</li>
          <li>Примечания о паспорте: <app-sourced-value [parts]="plain(data.passport?.notes)" /></li>
        </ul>
      </div>

      <div class="detail-block">
        <h3>Средняя зарплата граждан</h3>
        <p class="explain">Зарплаты приведены для среднего гражданина или резидента, а не для иммиграционного порога дохода. Отсутствие мин./макс. означает, что надёжный диапазон зарплат ещё не сохранён.</p>
        @if (data.labor_market?.average_citizen_salary; as salary) {
          <ul class="detail-list compact">
            <li>Мин.: <app-sourced-value [parts]="sourcedMoney(salary.min_salary_usd_monthly)" /> · {{ salary.min_salary_local_currency?.value ?? 'местная валюта не найдена' }}</li>
            <li>Средняя: <app-sourced-value [parts]="sourcedMoney(salary.average_salary_usd_monthly)" /> · {{ salary.average_salary_local_currency?.value ?? 'местная валюта не найдена' }}</li>
            <li>Медианная: <app-sourced-value [parts]="sourcedMoney(salary.median_salary_usd_monthly)" /> · {{ salary.median_salary_local_currency?.value ?? 'местная валюта не найдена' }}</li>
            <li>Макс.: <app-sourced-value [parts]="sourcedMoney(salary.max_salary_usd_monthly)" /> · {{ salary.max_salary_local_currency?.value ?? 'местная валюта не найдена' }}</li>
            <li>База: {{ upper(salary.salary_basis) }}</li>
            <li>Период: {{ upper(salary.period) }}</li>
            <li>Уверенность: {{ upper(salary.confidence) }}</li>
          </ul>
          <p class="summary">{{ salary.notes ?? '' }}</p>
        } @else {
          <p class="empty compact">Данные о зарплатах не найдены.</p>
        }
        <p class="summary">{{ data.labor_market?.software_engineer_notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>Отклонённые маршруты</h3>
        @if (asRecords(data.rejected_routes).length) {
          <ul class="detail-list compact">
            @for (rejected of asRecords(data.rejected_routes); track $index) {
              <li>
                <strong>{{ rejected.route_name ?? rejected.name ?? 'Без названия' }}</strong>
                <span class="subtext">{{ rejected.reason ?? rejected.notes ?? 'Причина не указана' }}</span>
                @if (sourceIds(rejected).length) {
                  <span class="source-ids">{{ sourceIds(rejected).join(', ') }}</span>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="empty compact">Отклонённые маршруты не сохранены.</p>
        }
      </div>

      <div class="detail-block">
        <h3>Источники</h3>
        <p class="explain">Сохранённые источники по этой стране. Перед принятием решений предпочитайте официальные страницы иммиграционных служб, налоговых органов, статистики и законов.</p>
        <div class="sources">
          @for (source of asRecords(data.sources); track $index) {
            @if (safeHttpUrl(source.url); as url) {
              <a [href]="url" target="_blank" rel="noopener noreferrer">{{ source.title || source.url }}</a>
            } @else {
              <span>{{ source.title || source.url }} (недопустимый URL источника)</span>
            }
          } @empty {
            <p class="empty">Источники не указаны.</p>
          }
        </div>
      </div>

      <div class="detail-block">
        <h3>Полные данные</h3>
        <details class="full-data">
          <summary>Нормализованная запись страны</summary>
          <pre>{{ fullJson() }}</pre>
        </details>
      </div>
    }
  `,
})
export class CountryDetailsComponent {
  readonly detail = input<CountryDetail | null>(null);

  protected readonly transitionLabel = transitionLabel;
  protected readonly citizenshipTransitionTitle = citizenshipTransitionTitle;
  protected readonly prTransitionTitle = prTransitionTitle;
  protected readonly formatBooleanish = formatBooleanish;
  protected readonly formatIncome = formatIncome;
  protected readonly formatTax = formatTax;
  protected readonly formatIncomeProof = formatIncomeProof;
  protected readonly formatResearchQuality = formatResearchQuality;
  protected readonly formatStatusMeaning = formatStatusMeaning;
  protected readonly citizenshipCategoryLabel = citizenshipCategoryLabel;
  protected readonly citizenshipTrackDescription = citizenshipTrackDescription;
  protected readonly citizenshipTrackLabel = citizenshipTrackLabel;
  protected readonly citizenshipTrackTone = citizenshipTrackTone;
  protected readonly formatCitizenshipTrack = formatCitizenshipTrack;
  protected readonly formatApplicationUrlType = formatApplicationUrlType;
  protected readonly formatBracketUsd = formatBracketUsd;
  protected readonly formatNullable = formatNullable;
  protected readonly safeHttpUrl = safeHttpUrl;

  private readonly currentDetail = computed(() => this.detail());
  protected readonly fullJson = computed(() => {
    const detail = this.currentDetail();
    return detail ? JSON.stringify(detail.data, null, 2) : '';
  });

  protected statusPill(row: CountryDetail): PillParts {
    if (row.status === 'error') return { label: 'Ошибка исследования', tone: 'warn' };
    if (row.valid === true) return { label: 'Маршрут номада / удалённой работы: ДА', tone: 'good' };
    if (row.availability === 'unconfirmed') {
      return { label: 'Доступность маршрута номада: не подтверждена', tone: 'warn' };
    }
    return { label: 'Маршрут номада / удалённой работы: НЕТ', tone: 'bad' };
  }

  protected plain(item: any): SourcedParts {
    return sourcedParts(item);
  }

  protected sourcedMoney(item: any): SourcedParts {
    return sourcedMoneyParts(item);
  }

  protected periodPartsValue(item: any, unit = 'YRS'): SourcedParts {
    return periodParts(item, unit);
  }

  protected rankParts(item: any): SourcedParts {
    return sourcedParts(item, (value) => `#${value}`);
  }

  protected chainYearsParts(years: any, notes: any): SourcedParts {
    return periodParts({ value: years, notes: years === null ? notes : null });
  }

  protected yearsDisplay(row: CountryDetail): string {
    if (row.citizenshipYears !== null) return formatYears(row.citizenshipYears);
    return (
      row.citizenshipYearsText ??
      (row.status === 'error' ? 'Ошибка исследования' : 'Не записано')
    );
  }

  protected topTaxRate(data: CountryData): string {
    const raw = data.taxes?.taxation_system?.top_personal_income_tax_rate_percent;
    const number = numberValue(raw);
    if (number !== null) return `${number}%`;
    if (raw === null || raw === undefined) return 'Не найдено';
    return sourcedParts(raw).display;
  }

  protected remoteWorkFit(data: CountryData): { value: string; notes: string | null } {
    const fit = data.regular_foreign_contract_remote_work_fit;
    if (fit && typeof fit === 'object') {
      return {
        value: formatBooleanish(fit.value),
        notes: typeof fit.notes === 'string' && fit.notes ? fit.notes : null,
      };
    }
    return { value: formatBooleanish(fit), notes: null };
  }

  protected visaUrl(data: CountryData): string | null {
    return safeHttpUrl(data.visa_application?.application_url);
  }

  protected upper(value: any): string {
    return String(value ?? 'Не найдено').toUpperCase();
  }

  protected asStringArray(value: any): string[] {
    return Array.isArray(value) ? value.map((item) => String(item)) : [];
  }

  protected asRecords(value: any): Array<Record<string, any>> {
    return Array.isArray(value)
      ? value.filter((item) => item && typeof item === 'object')
      : [];
  }

  protected sourceIds(item: Record<string, any>): string[] {
    return Array.isArray(item?.source_ids) ? item.source_ids : [];
  }
}
