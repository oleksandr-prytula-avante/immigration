import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../core/i18n/language.service';
import {
  citizenshipCategoryLabel as citizenshipCategoryLabelFn,
  citizenshipTrackDescription as citizenshipTrackDescriptionFn,
  citizenshipTrackLabel as citizenshipTrackLabelFn,
  citizenshipTrackTone,
  citizenshipTransitionTitle,
  formatApplicationUrlType as formatApplicationUrlTypeFn,
  formatBooleanish as formatBooleanishFn,
  formatBracketUsd as formatBracketUsdFn,
  formatCitizenshipTrack as formatCitizenshipTrackFn,
  formatIncome as formatIncomeFn,
  formatIncomeProof as formatIncomeProofFn,
  formatNullable as formatNullableFn,
  formatResearchQuality as formatResearchQualityFn,
  formatStatusMeaning as formatStatusMeaningFn,
  formatTax as formatTaxFn,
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
      <p class="empty">{{ i18n.t('details.selectCountry') }}</p>
    } @else if (row.status === 'error') {
      <h2>{{ row.country }}</h2>
      <p class="summary">{{ i18n.t('details.errorSummary') }}</p>
      <div class="detail-block">
        <h3>{{ i18n.t('details.errorTitle') }}</h3>
        <p>{{ row.error?.message ?? this.i18n.t('details.unknownError') }}</p>
      </div>
    } @else {
      @let data = row.data;
      @let route = row.nomadRoute;
      <h2>{{ row.country }}</h2>
      <p class="summary">{{ row.summary || i18n.t('details.summaryMissing') }}</p>
      <app-status-pill [label]="statusPill(row).label" [tone]="statusPill(row).tone" />
      <p class="subtext">{{ formatResearchQuality(row) }}</p>
      <p class="explain">{{ formatStatusMeaning(row) }}</p>

      <div class="detail-block">
        <h3>{{ i18n.t('details.prHeading') }}</h3>
        <app-status-pill
          [label]="transitionLabel(row.prTransition.status, i18n.current())"
          [tone]="row.prTransition.tone"
          [title]="prTransitionTitle(row.prTransition.status, i18n.current())"
        />
        <p class="summary">{{ row.prTransition.summary }}</p>
        @if (row.prTransition.review; as review) {
          <ul class="detail-list">
            <li>{{ i18n.t('details.successorStatus') }} {{ review.qualifying_status ?? i18n.t('details.noConfirmedStatus') }}</li>
            <li>{{ i18n.t('details.remoteWorkProfile') }} {{ formatBooleanish(review.remote_work_profile_supported) }}</li>
            <li>{{ i18n.t('details.statusSwitch') }} {{ formatBooleanish(review.requires_status_switch) }}</li>
            <li>{{ i18n.t('details.exitRequired') }} {{ formatBooleanish(review.requires_exit) }}</li>
            <li>{{ i18n.t('details.nomadTimePr') }} {{ formatBooleanish(review.nomad_time_counts_toward_pr) }}</li>
            <li>{{ i18n.t('details.yearsToPr') }}
              <app-sourced-value [parts]="chainYearsParts(review.years_to_pr, review.notes)" />
            </li>
            <li>{{ i18n.t('details.reviewed') }} {{ review.reviewed_at }}</li>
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
        <h3>{{ i18n.t('details.citHeading') }}</h3>
        <app-status-pill
          [label]="transitionLabel(row.nomadTransition.status, i18n.current())"
          [tone]="row.nomadTransition.tone"
          [title]="citizenshipTransitionTitle(row.nomadTransition.status, i18n.current())"
        />
        <p class="summary">{{ row.nomadTransition.description }}</p>
        @if (row.nomadTransition.review; as review) {
          <ul class="detail-list">
            <li>{{ i18n.t('details.qualifyingStatus') }} {{ review.qualifying_status ?? i18n.t('details.notEstablished') }}</li>
            <li>{{ i18n.t('details.remoteWorkProfile') }} {{ formatBooleanish(review.remote_work_profile_supported) }}</li>
            <li>{{ i18n.t('details.statusSwitch') }} {{ formatBooleanish(review.requires_status_switch) }}</li>
            <li>{{ i18n.t('details.exitRequired') }} {{ formatBooleanish(review.requires_exit) }}</li>
            <li>{{ i18n.t('details.prRequired') }} {{ formatBooleanish(review.requires_permanent_residence) }}</li>
            <li>{{ i18n.t('details.nomadTimeCit') }} {{ formatBooleanish(review.nomad_time_counts_toward_citizenship) }}</li>
            <li>{{ i18n.t('details.minChainYears') }}
              <app-sourced-value [parts]="chainYearsParts(review.years_to_citizenship, review.notes)" />
            </li>
            <li>{{ i18n.t('details.reviewed') }} {{ review.reviewed_at }}</li>
          </ul>
          <p class="explain">{{ i18n.t('details.citExplain') }}</p>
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
        <h3>{{ i18n.t('details.overview') }}</h3>
        <ul class="detail-list">
          <li>{{ i18n.t('details.routeLabel') }} {{ row.valid === true ? i18n.t('filter.yes') : row.availability === 'unconfirmed' ? i18n.t('filter.prUnconfirmed') : i18n.t('filter.no') }}</li>
          <li>{{ i18n.t('details.remoteWorkFit') }} {{ remoteWorkFit(data).value }}@if (remoteWorkFit(data).notes) {
            <span class="subtext">{{ remoteWorkFit(data).notes }}</span>
          }</li>
          <li>{{ i18n.t('details.citizenship') }}
            <app-status-pill
              [label]="transitionLabel(row.nomadTransition.status, i18n.current())"
              [tone]="row.nomadTransition.tone"
              [title]="citizenshipTransitionTitle(row.nomadTransition.status, i18n.current())"
            />
            <span class="subtext">{{ row.nomadTransition.description }}</span>
          </li>
          <li>{{ i18n.t('details.citCategory') }} {{ citizenshipCategoryLabel(row.citizenshipCategory) }}</li>
          <li>{{ i18n.t('details.confidence') }} {{ upper(data.confidence) }}</li>
          <li>{{ i18n.t('details.researchedAt') }} {{ data.researched_at ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.sourceCount') }} {{ row.sourceCount }}</li>
        </ul>
        <p class="summary">{{ data.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.routeHeading') }}</h3>
        <p>{{ route?.route_name ?? i18n.t('common.notFound') }}</p>
        @if (!route) {
          <p class="empty compact">{{ i18n.t('details.routeNotFound') }}</p>
        } @else {
          <ul class="detail-list compact">
            <li>{{ i18n.t('details.type') }} {{ route.route_type ?? i18n.t('common.notFound') }}</li>
            @if (route.availability) {
              <li>{{ i18n.t('details.availability') }} <app-sourced-value [parts]="plain(route.availability)" /></li>
            }
            <li>{{ i18n.t('details.independentApplication') }} {{ formatBooleanish(route.independent_application_possible) }}</li>
            <li>{{ i18n.t('details.localEmployer') }} {{ formatBooleanish(route.local_employer_required) }}</li>
            <li>{{ i18n.t('details.foreignContract') }} {{ formatBooleanish(route.foreign_contract_or_income_required) }}</li>
            <li>{{ i18n.t('details.tempResidence') }} {{ formatBooleanish(route.direct_temporary_residence_possible) }}</li>
            <li>{{ i18n.t('details.prByRoute') }} {{ formatBooleanish(route.direct_permanent_residence_possible) }}</li>
          </ul>
          <ul class="detail-list compact">
            <li>{{ i18n.t('details.minIncomeUsd') }} <app-sourced-value [parts]="sourcedMoney(route.minimum_monthly_income_usd)" /></li>
            <li>{{ i18n.t('details.minIncomeLocal') }} <app-sourced-value [parts]="plain(route.minimum_income_local_currency)" /></li>
            <li>{{ i18n.t('details.incomeProofMonths') }} <app-sourced-value [parts]="periodPartsValue(route.income_proof_months, 'MO')" /></li>
            <li>{{ i18n.t('details.initialValidity') }} <app-sourced-value [parts]="plain(route.initial_validity)" /></li>
            <li>{{ i18n.t('details.extension') }} <app-sourced-value [parts]="plain(route.extension_rules ?? route.initial_validity)" /></li>
            <li>{{ i18n.t('details.tempPath') }} <app-sourced-value [parts]="plain(route.path_to_temporary_residence)" /></li>
            <li>{{ i18n.t('details.permanentPath') }} <app-sourced-value [parts]="plain(route.path_to_permanent_residence)" /></li>
            <li>{{ i18n.t('details.citizenshipPath') }} <app-sourced-value [parts]="plain(route.path_to_citizenship)" /></li>
          </ul>
          @if (asRecords(route.key_requirements).length) {
            <ul class="detail-list compact">
              @for (item of asRecords(route.key_requirements); track $index) {
                <li>{{ i18n.t('details.requirement') }} {{ item.requirement ?? item }}@if (sourceIds(item).length) {
                  <span class="source-ids">{{ sourceIds(item).join(', ') }}</span>
                }</li>
              }
            </ul>
          } @else {
            <p class="empty compact">{{ i18n.t('details.keyRequirementsMissing') }}</p>
          }
        }
        <p class="summary">{{ route?.notes ?? route?.initial_validity?.value ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.visaHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.visaExplain') }}</p>
        @if (visaUrl(data); as url) {
          <div class="sources">
            <a [href]="url" target="_blank" rel="noreferrer">{{ data.visa_application.title || data.visa_application.application_url }}</a>
          </div>
          <ul class="detail-list compact">
            <li>{{ i18n.t('details.type') }} {{ formatApplicationUrlType(data.visa_application.application_url_type) }}</li>
            <li>{{ i18n.t('details.reviewed') }} {{ data.visa_application.last_checked ?? i18n.t('common.notFound') }}</li>
          </ul>
          <p class="summary">{{ data.visa_application.notes ?? '' }}</p>
        } @else {
          <p class="empty compact">{{ i18n.t('details.visaLinkMissing') }}</p>
          <p class="summary">{{ data.visa_application?.notes ?? '' }}</p>
        }
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.keyNumbers') }}</h3>
        <p class="explain">{{ i18n.t('details.keyNumbersExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.income') }} {{ formatIncome(row, i18n.current()) }}</li>
          <li>{{ i18n.t('details.incomeProof') }} {{ formatIncomeProof(route) }}</li>
          <li>{{ i18n.t('details.tax') }} {{ formatTax(row, i18n.current()) }}</li>
          <li>{{ i18n.t('details.citTimeline') }} {{ yearsDisplay(row) }}</li>
        </ul>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.taxSystem') }}</h3>
        <p class="explain">{{ i18n.t('details.taxExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.rateType') }} {{ data.taxes?.taxation_system?.rate_type ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.topRate') }} {{ topTaxRate(data) }}</li>
          <li>{{ i18n.t('details.residence') }} {{ data.taxes?.taxation_system?.tax_residency_rule ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.incomeScope') }} {{ data.taxes?.taxation_system?.income_scope ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.specialRegimes') }} {{ data.taxes?.taxation_system?.special_regimes ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.socialPayroll') }} {{ data.taxes?.taxation_system?.social_security ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.progressiveNotes') }} {{ data.taxes?.taxation_system?.progressive_tax_notes ?? i18n.t('common.notFound') }}</li>
        </ul>
        @if (asRecords(data.taxes?.taxation_system?.tax_brackets).length) {
          <div class="tax-brackets">
            @for (bracket of asRecords(data.taxes?.taxation_system?.tax_brackets); track $index) {
              <div class="tax-bracket">
                <strong>{{ formatNullable(bracket.rate_percent, (value) => value + '%') }}</strong>
                <span>{{ bracket.threshold_local ?? i18n.t('details.thresholdMissing') }}</span>
                <small>{{ formatBracketUsd(bracket.threshold_usd_approx) }}</small>
                <p>{{ bracket.applies_to ?? bracket.notes ?? '' }}</p>
              </div>
            }
          </div>
        } @else {
          <p class="empty compact">{{ i18n.t('details.noBrackets') }}</p>
        }
        <p class="summary">{{ data.taxes?.taxation_system?.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.nomadTax') }}</h3>
        <p class="explain">{{ i18n.t('details.nomadTaxExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.routeCategory') }} {{ data.taxes?.digital_nomad_taxation?.route_tax_category ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.foreignIncome') }} {{ data.taxes?.digital_nomad_taxation?.foreign_income_treatment ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.nomadRegime') }} {{ data.taxes?.digital_nomad_taxation?.special_digital_nomad_or_inbound_regime ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.socialPayroll') }} {{ data.taxes?.digital_nomad_taxation?.social_security_and_payroll ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.fixedPayments') }} {{ data.taxes?.digital_nomad_taxation?.fixed_payments?.status ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.fixedPaymentNotes') }} {{ data.taxes?.digital_nomad_taxation?.fixed_payments?.notes ?? i18n.t('common.notFound') }}</li>
        </ul>
        <p class="summary">{{ data.taxes?.digital_nomad_taxation?.notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.settlementHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.settlementExplain') }}</p>
        <p class="explain">{{ citizenshipTrackDescription(row.citizenshipTrack) }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.track') }}
            <app-status-pill
              [label]="citizenshipTrackLabel(row.citizenshipTrack)"
              [tone]="citizenshipTrackTone(row.citizenshipTrack)"
            />
          </li>
          <li>{{ i18n.t('details.rawTrack') }} {{ data.settlement_track?.classification ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.trackStrength') }} {{ data.settlement_track?.citizenship_track_strength ?? data.citizenship_track_strength ?? i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.citFromRoute') }} {{ formatCitizenshipTrack(data.settlement_track?.can_lead_to_citizenship_from_this_route) }}</li>
          <li>{{ i18n.t('details.citSwitchNeeded') }} {{ formatBooleanish(data.settlement_track?.requires_switch_to_another_status) }}</li>
          <li>{{ i18n.t('details.nomadWarning') }} {{ data.settlement_track?.nomad_only_warning ?? i18n.t('common.notFound') }}</li>
        </ul>
        <p>{{ data.timeline?.key_conditions?.value ?? i18n.t('common.notFound') + '.' }}</p>
        <p class="summary">{{ data.settlement_track?.summary ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.timelineHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.timelineExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.totalYears') }} <app-sourced-value [parts]="periodPartsValue(data.timeline?.total_years_to_citizenship)" /></li>
          <li>{{ i18n.t('details.toTemporary') }} <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_temporary_residence)" /></li>
          <li>{{ i18n.t('details.toPr') }} <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_permanent_residence_after_temporary ?? data.timeline?.permanent_residence_years)" /></li>
          <li>{{ i18n.t('details.toCit') }} <app-sourced-value [parts]="periodPartsValue(data.timeline?.years_to_citizenship_after_permanent_residence)" /></li>
          <li>{{ i18n.t('details.processingTime') }} <app-sourced-value [parts]="periodPartsValue(data.timeline?.typical_citizenship_processing_time_months ?? data.timeline?.citizenship_processing_time, 'MONTHS')" /></li>
        </ul>
        <p class="summary"><app-sourced-value [parts]="plain(data.timeline?.key_conditions ?? data.timeline?.status_transition_notes)" /></p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.familyHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.familyExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.childBirthright') }} <app-sourced-value [parts]="plain(data.child_citizenship?.birthright_citizenship)" /></li>
          <li>{{ i18n.t('details.bothMigrants') }} <app-sourced-value [parts]="plain(data.child_citizenship?.if_both_parents_migrants)" /></li>
          <li>{{ i18n.t('details.secondParentLocal') }} <app-sourced-value [parts]="plain(data.child_citizenship?.if_second_parent_local_citizen)" /></li>
          <li>{{ i18n.t('details.fatherBenefit') }} <app-sourced-value [parts]="plain(data.child_citizenship?.benefit_to_migrant_father)" /></li>
          <li>{{ i18n.t('details.marriageYears') }} <app-sourced-value [parts]="periodPartsValue(data.marriage?.years_of_marriage_or_residence_required ?? data.marriage?.years_to_citizenship_via_marriage)" /></li>
          <li>{{ i18n.t('details.marriageAccelerates') }} {{ formatBooleanish(data.marriage?.accelerates_citizenship_or_pr) }}</li>
          <li>{{ i18n.t('details.existingMarriage') }} <app-sourced-value [parts]="plain(data.marriage?.existing_marriage_effect ?? data.marriage?.existing_marriage_impact)" /></li>
        </ul>
        <p>{{ data.marriage?.requirements_and_risks?.value ?? i18n.t('common.notFound') + '.' }}</p>
        <p class="summary">{{ data.marriage?.genuine_marriage_warning?.value ?? data.child_citizenship?.parent_benefit_summary?.value ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.passportHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.passportExplain') }}</p>
        <ul class="detail-list">
          <li>{{ i18n.t('details.passportIndex') }} {{ data.passport?.index_name ?? i18n.t('details.indexNotRecorded') }}</li>
          <li>{{ i18n.t('details.rank') }} <app-sourced-value [parts]="rankParts(data.passport?.rank)" /></li>
          @if (data.passport?.mobility_score) {
            <li>{{ i18n.t('details.accessScore') }} <app-sourced-value [parts]="periodPartsValue(data.passport.mobility_score, 'DESTINATIONS')" /></li>
          }
          <li>{{ i18n.t('details.visaFree') }} <app-sourced-value [parts]="periodPartsValue(data.passport?.visa_free_destinations, 'DESTINATIONS')" /></li>
          <li>{{ i18n.t('details.languages') }} {{ (data.languages?.official_languages ?? []).join(', ') || i18n.t('common.notFound') }}</li>
          <li>{{ i18n.t('details.passportNotes') }} <app-sourced-value [parts]="plain(data.passport?.notes)" /></li>
        </ul>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.salaryHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.salaryExplain') }}</p>
        @if (data.labor_market?.average_citizen_salary; as salary) {
          <ul class="detail-list compact">
            <li>{{ i18n.t('details.salaryMin') }} <app-sourced-value [parts]="sourcedMoney(salary.min_salary_usd_monthly)" /> · {{ salary.min_salary_local_currency?.value ?? i18n.t('details.salaryLocalMissing') }}</li>
            <li>{{ i18n.t('details.salaryAvg') }} <app-sourced-value [parts]="sourcedMoney(salary.average_salary_usd_monthly)" /> · {{ salary.average_salary_local_currency?.value ?? i18n.t('details.salaryLocalMissing') }}</li>
            <li>{{ i18n.t('details.salaryMedian') }} <app-sourced-value [parts]="sourcedMoney(salary.median_salary_usd_monthly)" /> · {{ salary.median_salary_local_currency?.value ?? i18n.t('details.salaryLocalMissing') }}</li>
            <li>{{ i18n.t('details.salaryMax') }} <app-sourced-value [parts]="sourcedMoney(salary.max_salary_usd_monthly)" /> · {{ salary.max_salary_local_currency?.value ?? i18n.t('details.salaryLocalMissing') }}</li>
            <li>{{ i18n.t('details.salaryBasis') }} {{ upper(salary.salary_basis) }}</li>
            <li>{{ i18n.t('details.salaryPeriod') }} {{ upper(salary.period) }}</li>
            <li>{{ i18n.t('details.confidence') }} {{ upper(salary.confidence) }}</li>
          </ul>
          <p class="summary">{{ salary.notes ?? '' }}</p>
        } @else {
          <p class="empty compact">{{ i18n.t('details.salaryMissing') }}</p>
        }
        <p class="summary">{{ data.labor_market?.software_engineer_notes ?? '' }}</p>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.rejectedHeading') }}</h3>
        @if (asRecords(data.rejected_routes).length) {
          <ul class="detail-list compact">
            @for (rejected of asRecords(data.rejected_routes); track $index) {
              <li>
                <strong>{{ rejected.route_name ?? rejected.name ?? i18n.t('details.unnamedRoute') }}</strong>
                <span class="subtext">{{ rejected.reason ?? rejected.notes ?? i18n.t('details.reasonMissing') }}</span>
                @if (sourceIds(rejected).length) {
                  <span class="source-ids">{{ sourceIds(rejected).join(', ') }}</span>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="empty compact">{{ i18n.t('details.noRejected') }}</p>
        }
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.sourcesHeading') }}</h3>
        <p class="explain">{{ i18n.t('details.sourcesExplain') }}</p>
        <div class="sources">
          @for (source of asRecords(data.sources); track $index) {
            @if (safeHttpUrl(source.url); as url) {
              <a [href]="url" target="_blank" rel="noopener noreferrer">{{ source.title || source.url }}</a>
            } @else {
              <span>{{ source.title || source.url }} {{ i18n.t('details.invalidSourceUrl') }}</span>
            }
          } @empty {
            <p class="empty">{{ i18n.t('details.noSources') }}</p>
          }
        </div>
      </div>

      <div class="detail-block">
        <h3>{{ i18n.t('details.fullData') }}</h3>
        <details class="full-data">
          <summary>{{ i18n.t('details.fullDataSummary') }}</summary>
          <pre>{{ fullJson() }}</pre>
        </details>
      </div>
    }
  `,
})
export class CountryDetailsComponent {
  protected readonly i18n = inject(LanguageService);
  readonly detail = input<CountryDetail | null>(null);

  protected readonly transitionLabel = transitionLabel;
  protected readonly citizenshipTransitionTitle = citizenshipTransitionTitle;
  protected readonly prTransitionTitle = prTransitionTitle;
  protected formatBooleanish(...args: any[]): any {
    return (formatBooleanishFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatIncome(...args: any[]): any {
    return (formatIncomeFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatTax(...args: any[]): any {
    return (formatTaxFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatIncomeProof(...args: any[]): any {
    return (formatIncomeProofFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatResearchQuality(...args: any[]): any {
    return (formatResearchQualityFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatStatusMeaning(...args: any[]): any {
    return (formatStatusMeaningFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected citizenshipCategoryLabel(...args: any[]): any {
    return (citizenshipCategoryLabelFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected citizenshipTrackDescription(...args: any[]): any {
    return (citizenshipTrackDescriptionFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected citizenshipTrackLabel(...args: any[]): any {
    return (citizenshipTrackLabelFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected readonly citizenshipTrackTone = citizenshipTrackTone;
  protected formatCitizenshipTrack(...args: any[]): any {
    return (formatCitizenshipTrackFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatApplicationUrlType(...args: any[]): any {
    return (formatApplicationUrlTypeFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatBracketUsd(...args: any[]): any {
    return (formatBracketUsdFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected formatNullable(...args: any[]): any {
    return (formatNullableFn as (...a: any[]) => any)(...args, this.i18n.current());
  }
  protected readonly safeHttpUrl = safeHttpUrl;

  private readonly currentDetail = computed(() => this.detail());
  protected readonly fullJson = computed(() => {
    const detail = this.currentDetail();
    return detail ? JSON.stringify(detail.data, null, 2) : '';
  });

  protected statusPill(row: CountryDetail): PillParts {
    if (row.status === 'error') return { label: this.i18n.t('filter.error'), tone: 'warn' };
    if (row.valid === true) return { label: this.i18n.t('details.statusRouteYes'), tone: 'good' };
    if (row.availability === 'unconfirmed') {
      return { label: this.i18n.t('details.statusRouteUnconfirmed'), tone: 'warn' };
    }
    return { label: this.i18n.t('details.statusRouteNo'), tone: 'bad' };
  }

  protected plain(item: any): SourcedParts {
    return sourcedParts(item, undefined, this.i18n.current());
  }

  protected sourcedMoney(item: any): SourcedParts {
    return sourcedMoneyParts(item, this.i18n.current());
  }

  protected periodPartsValue(item: any, unit = 'YRS'): SourcedParts {
    return periodParts(item, unit, this.i18n.current());
  }

  protected rankParts(item: any): SourcedParts {
    return sourcedParts(item, (value) => `#${value}`, this.i18n.current());
  }

  protected chainYearsParts(years: any, notes: any): SourcedParts {
    return periodParts({ value: years, notes: years === null ? notes : null }, 'YRS', this.i18n.current());
  }

  protected yearsDisplay(row: CountryDetail): string {
    if (row.citizenshipYears !== null) return formatYears(row.citizenshipYears, this.i18n.current());
    return (
      row.citizenshipYearsText ??
      (row.status === 'error' ? this.i18n.t('filter.error') : this.i18n.t('common.notRecorded'))
    );
  }

  protected topTaxRate(data: CountryData): string {
    const raw = data.taxes?.taxation_system?.top_personal_income_tax_rate_percent;
    const number = numberValue(raw);
    if (number !== null) return `${number}%`;
    if (raw === null || raw === undefined) return this.i18n.t('common.notFound');
    return sourcedParts(raw, undefined, this.i18n.current()).display;
  }

  protected remoteWorkFit(data: CountryData): { value: string; notes: string | null } {
    const fit = data.regular_foreign_contract_remote_work_fit;
    if (fit && typeof fit === 'object') {
      return {
        value: formatBooleanishFn(fit.value, this.i18n.current()),
        notes: typeof fit.notes === 'string' && fit.notes ? fit.notes : null,
      };
    }
    return { value: formatBooleanishFn(fit, this.i18n.current()), notes: null };
  }

  protected visaUrl(data: CountryData): string | null {
    return safeHttpUrl(data.visa_application?.application_url);
  }

  protected upper(value: any): string {
    return String(value ?? this.i18n.t('common.notFoundCaps')).toUpperCase();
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
