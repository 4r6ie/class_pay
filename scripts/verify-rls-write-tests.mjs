#!/usr/bin/env node
/**
 * WRITE-BASED RLS TEST — ISOLATED TEST DATABASE ONLY.
 *
 * This script performs an INSERT and may perform a DELETE. It must never be
 * pointed at production or at the existing ClassPay database.
 *
 * Required environment:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   VITE_SUPABASE_ANON_KEY
 *   CLASSPAY_ALLOW_WRITE_TESTS=true
 *   CLASSPAY_CONFIRM_TEST_DATABASE_ISOLATED=true
 *   CLASSPAY_TEST_PROJECT_REF=<project ref from SUPABASE_URL>
 *
 * The project ref in SUPABASE_URL must equal CLASSPAY_TEST_PROJECT_REF.
 *
 * The script inserts a clearly marked student row as the anonymous role and
 * reports whether it was rejected specifically by RLS. If the insert is
 * unexpectedly allowed, it deletes the row with the service-role key. If the
 * process is killed before cleanup, a test row may remain; remove it manually.
 *
 * This file is deliberately not run by CI.
 */
import { createClient } from '@supabase/supabase-js';

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

const allow = process.env.CLASSPAY_ALLOW_WRITE_TESTS === 'true';
const isolated = process.env.CLASSPAY_CONFIRM_TEST_DATABASE_ISOLATED === 'true';
const expectedRef = process.env.CLASSPAY_TEST_PROJECT_REF;
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!allow) {
  fail('Set CLASSPAY_ALLOW_WRITE_TESTS=true only for an isolated test database.');
}
if (!isolated) {
  fail('Set CLASSPAY_CONFIRM_TEST_DATABASE_ISOLATED=true only after confirming the target is not production.');
}
if (!supabaseUrl || !serviceRoleKey || !anonKey) {
  fail('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and VITE_SUPABASE_ANON_KEY.');
}
if (!expectedRef) {
  fail('Set CLASSPAY_TEST_PROJECT_REF to the project ref in SUPABASE_URL.');
}

let projectRef;
try {
  projectRef = new URL(supabaseUrl).hostname.split('.')[0];
} catch {
  fail('SUPABASE_URL is not a valid URL.');
}
if (projectRef !== expectedRef) {
  fail(`Project ref mismatch: URL=${projectRef}, expected=${expectedRef}. Refusing to run.`);
}

console.warn('WARNING: Write-based RLS test. Target must be an isolated, non-production database.');
console.warn('The script inserts and may delete a test student row.');

const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const anonSupabase = createClient(supabaseUrl, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let createdId = null;

try {
  const { data, error } = await anonSupabase
    .from('students')
    .insert({
      last_name: '__classpay_write_test__',
      first_name: '__tmp__',
      // classification is NOT NULL in the schema. Including it ensures a
      // rejection is an RLS rejection (42501), not a NOT NULL error (23502).
      classification: 'regular',
      is_archived: true,
    })
    .select('id')
    .single();

  if (error) {
    const rlsRejection = error.code === '42501' || /row-level security/i.test(error.message ?? '');
    if (rlsRejection) {
      console.log('PASS  Anonymous INSERT was rejected by RLS.');
    } else {
      console.error(
        `FAIL  Anonymous INSERT was rejected, but not by RLS: ` +
        `code=${error.code ?? 'unknown'} — ${error.message ?? 'no message'}`
      );
      process.exitCode = 1;
    }
  } else {
    createdId = data?.id ?? null;
    console.log('FAIL  Anonymous INSERT was allowed.');
    if (createdId) {
      const { error: deleteError } = await adminSupabase.from('students').delete().eq('id', createdId);
      if (deleteError) {
        console.error(`CLEANUP ERROR: could not delete test row ${createdId}: ${deleteError.message}`);
        process.exitCode = 1;
      } else {
        console.log(`CLEANUP Deleted anonymous test row ${createdId}.`);
      }
    }
  }
} catch (error) {
  console.error(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (createdId) {
    const { data: stillExists, error: selectError } = await adminSupabase
      .from('students')
      .select('id')
      .eq('id', createdId)
      .maybeSingle();
    if (!selectError && stillExists) {
      const { error: deleteError } = await adminSupabase.from('students').delete().eq('id', createdId);
      if (deleteError) {
        console.error(`CLEANUP ERROR: could not delete test row ${createdId}: ${deleteError.message}`);
        process.exitCode = 1;
      } else {
        console.log(`CLEANUP Deleted anonymous test row ${createdId}.`);
      }
    }
  }
}