#!/usr/bin/env node
// Staging-only RLS / JWT verification.
//
// This script performs NEGATIVE and limited positive authorization tests with
// real JWTs. It must NEVER run against production. Production is refused
// before any Supabase client is created, and write tests additionally require
// ALLOW_WRITES=true plus an explicitly non-production SUPABASE_ENV.
//
// Required env:
//   SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_ENV,
//   ALLOW_WRITES=true,
//   STAGING_OWNER_EMAIL, STAGING_OWNER_PASSWORD
// Optional env (non-admin tests are skipped when absent):
//   STAGING_NON_ADMIN_EMAIL, STAGING_NON_ADMIN_PASSWORD
//
// Existing test users are expected to already exist in the staging project.
// This script does not create users and does not touch production.

import { createClient } from '@supabase/supabase-js';

const environment = (process.env.SUPABASE_ENV || '').toLowerCase();
const writableEnvironments = new Set(['local', 'development', 'staging']);

if (environment === 'production') {
  console.error('REFUSED: staging RLS tests must never run against production.');
  process.exit(1);
}
if (process.env.ALLOW_WRITES !== 'true') {
  console.error('REFUSED: staging write tests require ALLOW_WRITES=true.');
  process.exit(1);
}
if (!writableEnvironments.has(environment)) {
  console.error(
    `REFUSED: SUPABASE_ENV=${environment || '(unset)'} is not a writable test environment; expected local/development/staging.`
  );
  process.exit(1);
}

const requiredEnv = [
  'SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'STAGING_OWNER_EMAIL',
  'STAGING_OWNER_PASSWORD',
];
for (const name of requiredEnv) {
  if (!process.env[name]) {
    console.error(`Error: Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const ownerEmail = process.env.STAGING_OWNER_EMAIL;
const ownerPassword = process.env.STAGING_OWNER_PASSWORD;
const nonAdminEmail = process.env.STAGING_NON_ADMIN_EMAIL;
const nonAdminPassword = process.env.STAGING_NON_ADMIN_PASSWORD;

function client() {
  return createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
}
function skip(name, detail) {
  console.log(`SKIP  ${name}  ${detail}`);
}
function blocked(result) {
  return !!result.error || !Array.isArray(result.data) || result.data.length === 0;
}
async function signedInClient(email, password) {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  return { client: c, error, session: data?.session ?? null };
}

const READ_TARGETS = [
  ['students', 'id'],
  ['collection_activities', 'id'],
  ['student_dues', 'id'],
  ['payments', 'id'],
  ['v_due_balances', 'student_due_id'],
  ['v_activity_progress', 'activity_id'],
  ['v_student_totals', 'student_id'],
  ['payment_reversals', 'id'],
  ['audit_logs', 'id, action, entity_type, entity_id, created_at'],
];
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

async function main() {
  console.log(`=== Staging RLS/JWT verification (${environment}) ===\n`);
  console.log('Write tests are enabled. Target must be a non-production project.\n');

  const anonymous = client();

  // 1. Anonymous access must be blocked everywhere.
  for (const [table, columns] of READ_TARGETS) {
    const result = await anonymous.from(table).select(columns).limit(1);
    check(
      `Anonymous cannot read ${table}`,
      blocked(result),
      result.error?.message || (blocked(result) ? 'no rows returned' : 'rows visible')
    );
  }
  const anonRpc = await anonymous.rpc('reverse_payment', {
    p_payment_id: ZERO_UUID,
    p_reason: 'staging anonymous probe',
  });
  check('Anonymous cannot execute reverse_payment', !!anonRpc.error, anonRpc.error?.message || 'RPC allowed');

  // 2. Existing owner JWT must be able to read application data.
  const owner = await signedInClient(ownerEmail, ownerPassword);
  check('Owner JWT sign-in', !owner.error && !!owner.session, owner.error?.message || 'signed in');
  if (owner.error || !owner.session) {
    for (const [table] of READ_TARGETS) check(`Owner JWT can read ${table}`, false, 'owner JWT unavailable');
    check('Owner JWT sensitive audit columns blocked', false, 'owner JWT unavailable');
  } else {
    for (const [table, columns] of READ_TARGETS) {
      const result = await owner.client.from(table).select(columns).limit(1);
      check(`Owner JWT can read ${table}`, !result.error, result.error?.message || 'read OK');
    }
    const sensitive = await owner.client.from('audit_logs').select('old_data, new_data').limit(1);
    check(
      'Owner JWT sensitive audit columns blocked',
      !!sensitive.error,
      sensitive.error?.message || 'unexpectedly readable'
    );
  }

  // 3. Non-admin JWT restrictions. These are intentionally strict: current
  //    migration policies grant SELECT to 'authenticated', so reads are
  //    EXPECTED TO FAIL until a tighter policy migration is applied.
  if (!nonAdminEmail || !nonAdminPassword) {
    for (const [table] of READ_TARGETS) skip(`Non-admin cannot read ${table}`, 'no staging non-admin credentials');
    skip('Non-admin negative write tests', 'no staging non-admin credentials');
    skip('Non-admin sensitive-column tests', 'no staging non-admin credentials');
  } else {
    const other = await signedInClient(nonAdminEmail, nonAdminPassword);
    check('Non-admin JWT sign-in', !other.error && !!other.session, other.error?.message || 'signed in');
    if (other.error || !other.session) {
      for (const [table] of READ_TARGETS) check(`Non-admin cannot read ${table}`, false, 'non-admin JWT unavailable');
    } else {
      for (const [table, columns] of READ_TARGETS) {
        const result = await other.client.from(table).select(columns).limit(1);
        check(
          `Non-admin cannot read ${table}`,
          blocked(result),
          result.error?.message || (blocked(result) ? 'no rows returned' : 'rows visible (RLS gap)')
        );
      }
      const sensitive = await other.client.from('audit_logs').select('old_data, new_data').limit(1);
      check(
        'Non-admin sensitive audit columns blocked',
        !!sensitive.error,
        sensitive.error?.message || 'unexpectedly readable'
      );

      const insert = await other.client.from('students').insert({
        last_name: 'staging_rls_probe',
        first_name: 'deny',
        is_archived: false,
      });
      check('Non-admin cannot insert students', !!insert.error, insert.error?.message || 'insert allowed');

      const updateStudent = await other.client
        .from('students')
        .update({ last_name: 'staging_rls_probe' })
        .eq('id', ZERO_UUID);
      check('Non-admin cannot update students', !!updateStudent.error, updateStudent.error?.message || 'update allowed');

      const deleteStudent = await other.client.from('students').delete().eq('id', ZERO_UUID);
      check('Non-admin cannot delete students', !!deleteStudent.error, deleteStudent.error?.message || 'delete allowed');

      const updatePayment = await other.client
        .from('payments')
        .update({ amount: 0 })
        .eq('id', ZERO_UUID);
      check('Non-admin cannot update payments', !!updatePayment.error, updatePayment.error?.message || 'update allowed');

      const otherRpc = await other.client.rpc('reverse_payment', {
        p_payment_id: ZERO_UUID,
        p_reason: 'staging non-admin probe',
      });
      check('Non-admin cannot execute reverse_payment', !!otherRpc.error, otherRpc.error?.message || 'RPC allowed');
    }
  }

  const anonymousInsert = await anonymous.from('students').insert({
    last_name: 'staging_rls_probe',
    first_name: 'anonymous',
    is_archived: false,
  });
  check('Anonymous cannot insert students', !!anonymousInsert.error, anonymousInsert.error?.message || 'insert allowed');

  skip('Owner authorized reverse_payment write', 'not executed automatically; requires an explicit staging fixture and approval');

  const failed = results.filter((r) => !r.passed);
  console.log(
    `\n=== Summary: ${results.length - failed.length}/${results.length} passed${failed.length ? `, ${failed.length} failed` : ''} ===`
  );
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
