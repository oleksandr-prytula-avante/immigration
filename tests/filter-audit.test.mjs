import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeResults } from '../packages/domain/src/dataset-model.ts';
import { upsertCountry, currentNomadProjectionSummary, verifyImport } from '../scripts/import-to-supabase.ts';

function country(name, { income = null, tax = null, years = null, language = 'English', jusSoli = false } = {}) {
  return {
    country: name,
    best_routes: [{ route_name: 'Digital Nomad Visa', route_type: 'digital_nomad', valid_for_selection: false,
      minimum_monthly_income_usd: { value: income }, income_requirement_display: { value: 'Threshold recorded separately' } }],
    languages: { official_languages: [language] },
    taxes: { taxation_system: { top_personal_income_tax_rate_percent: tax } },
    timeline: { total_years_to_citizenship: { value: years, notes: 'Recorded general timeline' } },
    child_citizenship: { birthright_citizenship: { value: jusSoli ? 'unconditional_jus_soli' : 'conditional_jus_soli' } }
  };
}

test('upload boundary rejects impossible numeric/date values without requiring full research records', () => {
  const cases = [
    { timeline: { total_years_to_citizenship: { value: -1 } } },
    { taxes: { taxation_system: { top_personal_income_tax_rate_percent: 101 } } },
    { taxes: { social_contributions_percent: { value: -1 } } },
    { passport: { visa_required_destinations: { value: 2.5 } } },
    { passport: { rank: { value: 0 } } },
    { researched_at: '2026-02-30' },
    { sources: [{ accessed_at: 'yesterday' }] },
    { timeline: { total_years_to_citizenship: { value: Infinity } } }
  ];
  for (const values of cases) assert.throws(() => normalizeResults([{ country: 'Invalid', ...values }]), /must/);
  assert.throws(() => normalizeResults({ meta: { updated_at: '2026-02-30T00:00:00Z' }, results: [] }), /timestamp/);
  assert.throws(() => normalizeResults({ meta: { last_full_research_date: '2026-13-01' }, results: [] }), /date/);
  assert.doesNotThrow(() => normalizeResults([{ country: 'Partial' }]));
  assert.doesNotThrow(() => normalizeResults([{ country: 'Leap', researched_at: '2024-02-29' }]));
  assert.doesNotThrow(() => normalizeResults([country('Zero', { income: 0, tax: 0, years: 0 })]));
});

test('database projection stores canonical PR/CIT decisions separately from legacy settlement and country years', async () => {
  const record = { country: 'Projection', status: 'ok', data: country('Projection', { years: 7 }) };
  record.data.sources = [{ id: 'CIT', url: 'https://example.org/citizenship' }];
  record.data.digital_nomad_citizenship_review = {
    reviewed_route_names: ['Digital Nomad Visa'], status: 'confirmed', qualifying_status: 'Renewable remote-worker residence',
    remote_work_profile_supported: true, requires_status_switch: false, requires_exit: false, requires_permanent_residence: false,
    nomad_time_counts_toward_citizenship: true, years_to_citizenship: 3,
    summary: 'A separately documented reviewed chain.', requirements: ['Maintain qualifying residence.'],
    source_ids: ['CIT'], citizenship_source_ids: ['CIT'], reviewed_at: '2026-09-25', notes: 'This fixture separates chain years from general country years.'
  };
  const [row] = normalizeResults([record]);
  let columns, values;
  await upsertCountry({ async query(sql, parameters) {
    columns = sql.match(/insert into public\.countries\s*\(([\s\S]*?)\)\s*values/)[1].split(',').map(value => value.trim());
    values = parameters;
    return { rows: [{ id: 1 }] };
  } }, record, '00000000-0000-0000-0000-000000000000');
  const projected = Object.fromEntries(columns.map((key, index) => [key, values[index]]));
  assert.equal(projected.nomad_citizenship_status, row.nomadTransition.status);
  assert.equal(projected.nomad_pr_status, row.prTransition.status);
  assert.equal(projected.nomad_citizenship_years, 3);
  assert.equal(projected.years_to_citizenship, 7);
});

test('migration runner applies pending files in order once and records DDL atomically', async () => {
  const { applyPendingMigrations } = await import('../scripts/apply-supabase-migration.ts');
  const applied = new Set();
  const ddl = [];
  let transaction;
  const db = { async query(sql, parameters = []) {
    if (sql === 'select name from public.schema_migrations') return { rows: [...applied].map(name => ({ name })) };
    if (sql === 'begin') transaction = { applied: new Set(applied), ddl: [...ddl] };
    else if (sql === 'rollback') {
      applied.clear();
      for (const name of transaction.applied) applied.add(name);
      ddl.splice(0, ddl.length, ...transaction.ddl);
      transaction = null;
    } else if (sql === 'commit') transaction = null;
    else if (sql.startsWith('insert into public.schema_migrations')) applied.add(parameters[0]);
    else if (sql === 'DDL one;' || sql === 'DDL two;') ddl.push(sql);
    else if (sql === 'BROKEN;') throw new Error('Migration failed');
    return { rows: [] };
  } };
  const files = [{ name: '002_second.sql', sql: 'begin;\nDDL two;\ncommit;' }, { name: '001_first.sql', sql: 'begin;\nDDL one;\ncommit;' }];
  assert.deepEqual(await applyPendingMigrations(db, files), ['001_first.sql', '002_second.sql']);
  assert.deepEqual(ddl, ['DDL one;', 'DDL two;']);
  assert.deepEqual(await applyPendingMigrations(db, files), []);
  assert.deepEqual(ddl, ['DDL one;', 'DDL two;']);
  await assert.rejects(applyPendingMigrations(db, [...files, { name: '003_failed.sql', sql: 'begin;\nBROKEN;\ncommit;' }]), /Migration failed/);
  assert.equal(applied.has('003_failed.sql'), false);
});

test('every categorical filter separates confirmed, conditional, unknown, unavailable, no-route and failed research', async () => {
  const { filterDashboardRows } = await import('../packages/domain/src/filter-model.ts');
  const statuses = ['confirmed', 'conditional', 'unconfirmed', 'not_available', 'not_applicable', 'research_error'];
  const rows = statuses.map((status, index) => {
    const [row] = normalizeResults([country(status, { income: index * 100, tax: index * 10, years: index, jusSoli: index === 0 })]);
    return { ...row, status: status === 'research_error' ? 'error' : 'ok', valid: index < 4 ? true : index === 4 ? false : null,
      jusSoli: index < 2 ? index === 0 : null,
      nomadTransition: { status, label: status, rank: index + 1 }, prTransition: { status, label: status, rank: index + 1 } };
  });
  const result = filters => filterDashboardRows(rows, filters).map(row => row.country);
  for (const status of statuses) {
    assert.deepEqual(result({ citizenship: status }), [status], `citizenship:${status}`);
    assert.deepEqual(result({ pr: status }), [status], `pr:${status}`);
  }
  assert.deepEqual(result({ visa: 'true' }), statuses.slice(0, 4));
  assert.deepEqual(result({ visa: 'false' }), ['not_applicable']);
  assert.deepEqual(result({ visa: 'error' }), ['research_error']);
  assert.deepEqual(result({ jusSoli: 'yes' }), ['confirmed']);
  assert.deepEqual(result({ jusSoli: 'no' }), ['conditional']);
  assert.deepEqual(result({ jusSoli: 'uncertain' }), statuses.slice(2));
  assert.deepEqual(result({ citizenship: 'not_confirmed' }), ['conditional', 'unconfirmed', 'not_available']);
  assert.deepEqual(result({ citizenship: 'direct' }), ['confirmed']);
  assert.deepEqual(result({ citizenship: 'category:unconfirmed' }), ['unconfirmed']);
  assert.deepEqual(result({ citizenship: 'category:separate_profile_route' }), ['conditional']);
  assert.deepEqual(result({ citizenship: 'category:no_visa' }), ['not_applicable']);
  assert.deepEqual(result({ citizenship: 'confirmed', pr: 'not_available' }), []);
});

test('post-import verification catches diverging settlement decisions even when row counts match', async () => {
  const actual = { countries: 1, routes: 1, source_links: 1, snapshots: 1, digital_nomad_visas: 1,
    citizenship_statuses: { not_available: 1 }, pr_statuses: { confirmed: 1 } };
  const expected = { countries: 1, routes: 1, sourceLinks: 1, snapshots: 1, digitalNomadVisas: 1,
    citizenshipStatuses: { confirmed: 1 }, prStatuses: { confirmed: 1 } };
  await assert.rejects(verifyImport({ async query() { return { rows: [actual] }; } }, 'run', expected), /citizenship statuses/);
});

test('import verification counts current programmes separately from uncertain and pending availability', async () => {
  const results = ['current', 'unconfirmed', 'pending'].map(availability => {
    const data = country(availability);
    data.sources = [{ id: 'SOURCE', url: 'https://example.org/programme' }];
    data.best_routes[0].availability = { value: availability, source_ids: ['SOURCE'], notes: 'Reviewed programme availability.' };
    return { country: availability, status: 'ok', data };
  });
  const projected = [];
  for (const item of results) {
    await upsertCountry({ async query(sql, parameters) {
      const columns = sql.match(/insert into public\.countries\s*\(([\s\S]*?)\)\s*values/)[1].split(',').map(value => value.trim());
      projected.push(Object.fromEntries(columns.map((key, index) => [key, parameters[index]])));
      return { rows: [{ id: projected.length }] };
    } }, item, 'run');
  }
  assert.deepEqual(projected.map(row => row.dnv_available), [true, null, false]);
  const summary = currentNomadProjectionSummary({ results });
  assert.deepEqual(summary, { digitalNomadVisas: 1, citizenshipStatuses: { unconfirmed: 1 }, prStatuses: { unconfirmed: 1 } });
  const current = projected.filter(row => row.dnv_available === true);
  const statusCounts = key => current.reduce((counts, row) => {
    counts[row[key]] = (counts[row[key]] || 0) + 1;
    return counts;
  }, {});
  await assert.doesNotReject(verifyImport({ async query(sql) {
    assert.equal((sql.match(/dnv_available is true/g) || []).length, 3);
    return { rows: [{ countries: 3, routes: 3, source_links: 3, snapshots: 3, digital_nomad_visas: current.length,
      citizenship_statuses: statusCounts('nomad_citizenship_status'), pr_statuses: statusCounts('nomad_pr_status') }] };
  } }, 'run', { countries: 3, routes: 3, sourceLinks: 3, snapshots: 3, ...summary }));
});
