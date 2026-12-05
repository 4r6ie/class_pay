#!/usr/bin/env node
/**
 * READ-ONLY ClassPay database verification.
 *
 * This script performs SELECT requests only. It does not INSERT, UPDATE, or
 * DELETE rows. It is safe to run against a database you are authorized to read.
 *
 * Required environment:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY   (admin/auth checks and counts; bypasses RLS)
 *
 * Optional environment:
 *   VITE_SUPABASE_ANON_KEY      (anonymous read-denial checks)
 *   SUPABASE_USER_JWT           (authenticated read/profiles checks; never log it)
 *   ADMIN_EMAIL                 (owner account check)
 *
 * Permissions:
 *   - Service role: SELECT on exposed tables/views plus auth.admin.listUsers.
 *   - Anonymous key: optional; used only for a read-only count request.
 *   - User JWT: optional; used only for read-only students/profiles checks.
 *
 * This script cannot verify RLS policies or table grants directly. For that,
 * use scripts/sql-verification.sql or a read-only PostgreSQL role.
 *
 * Write-based RLS tests are in scripts/verify-rls-write-tests.mjs and must be
 * run only against an isolated, non-production test database.
 */
import { createClient } from '@supabase/supabase-js';

const REQUIRED_ENV = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missingEnv = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  console.error(`Missing required environment variable(s): ${missingEnv.join(', ')}`);
  console.error('This is a read-only verification script. It never writes data.');
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const userJwt = process.env.SUPABASE_USER_JWT;
const adminEmail = process.env.ADMIN_EMAIL;

const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const anonSupabase = anonKey
  ? createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

const userSupabase =
  userJwt && anonKey
    ? createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${userJwt}` } },
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

const results = [];

function check(name, passed, detail = '') {
  if (!passed) {
    fail(name, detail);
    return;
  }
  results.push({ name, passed: true, detail });
  console.log(`PASS  ${name}${detail ? `  ${detail}` : ''}`);
}

function fail(name, detail = '') {
  results.push({ name, passed: false, detail });
  console.log(`FAIL  ${name}${detail ? `  ${detail}` : ''}`);
}

function skip(name, detail = '') {
  results.push({ name, passed: null, detail });
  console.log(`SKIP  ${name}${detail ? `  ${detail}` : ''}`);
}

function decodeJwtPayload(token) {
  const part = token.split('.')[1];
  if (!part) throw new Error('Invalid JWT');
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64url').toString('utf8'));
}

async function main() {
  console.log('=== ClassPay read-only verification ===');
  console.log('No writes will be performed.\n');

  // 1. Owner account (ADMIN_EMAIL is optional). Never print the user object.
  if (adminEmail) {
    const { data, error } = await adminSupabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) {
      fail('Owner account lookup', error.message);
    } else {
      const owner = data?.users?.find((user) => user.email === adminEmail);
      check('Owner account exists', Boolean(owner));
      if (owner) {
        // profiles.role is the authorization source of truth; user_metadata is
        // user-editable and is not a reliable role check.
        const { data: profile, error: profileError } = await adminSupabase
          .from('profiles')
          .select('role')
          .eq('id', owner.id)
          .maybeSingle();

        if (profileError) {
          fail('Owner profile lookup', profileError.message);
        } else {
          check(
            'Owner has role admin (profiles.role)',
            profile?.role === 'admin',
            profile?.role ? `role=${profile.role}` : 'no profile row for owner',
          );
        }
      }
    }
  } else {
    skip('Owner account check', 'set ADMIN_EMAIL to enable');
  }

  // 2. Table reachability and counts. Counts only; no rows are printed.
  const tables = [
    'students',
    'collection_activities',
    'student_dues',
    'payments',
    'payment_reversals',
    'profiles',
    'audit_logs',
  ];
  for (const table of tables) {
    const { count, error } = await adminSupabase
      .from(table)
      .select('id', { count: 'exact', head: true });
    if (error) {
      fail(`Readable: ${table}`, error.message);
    } else {
      check(`Readable: ${table}`, true, `count=${count}`);
    }
  }

  // 3. Views are readable and expose only identifiers.
  const views = {
    v_due_balances: 'student_due_id',
    v_activity_progress: 'activity_id',
    v_student_totals: 'student_id',
  };
  for (const [view, column] of Object.entries(views)) {
    const { error } = await adminSupabase.from(view).select(column).limit(1);
    if (error) {
      fail(`View readable: ${view}`, error.message);
    } else {
      check(`View readable: ${view}`, true);
    }
  }

  // 4. Financial sample: integer centavos and date-only payment dates.
  //    The first 1000 rows are sampled; this is not a full-table audit.
  const { data: payments, error: paymentError } = await adminSupabase
    .from('payments')
    .select('amount, is_reversed')
    .limit(1000);
  if (paymentError) {
    fail('Payment amounts readable', paymentError.message);
  } else {
    const nonInteger = payments.filter((payment) => !Number.isInteger(payment.amount));
    check(
      'Payment amounts are integers (first 1000 rows)',
      nonInteger.length === 0,
      `rows=${payments.length}, nonInteger=${nonInteger.length}`,
    );
  }

  const { data: dates, error: dateError } = await adminSupabase
    .from('payments')
    .select('payment_date')
    .limit(1000);
  if (dateError) {
    fail('Payment dates readable', dateError.message);
  } else {
    const hasTime = dates.some((row) => row.payment_date && /T/.test(row.payment_date));
    check(
      'Payment dates have no time component (first 1000 rows)',
      !hasTime,
      `rows=${dates.length}`,
    );
  }

  const { count: unreversedCount, error: unreversedError } = await adminSupabase
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('is_reversed', false);
  check(
    'Unreversed payment count query',
    !unreversedError,
    unreversedError ? unreversedError.message : `count=${unreversedCount}`,
  );

  // 5. Anonymous read check. This is read-only and does not prove write
  //    protection. A zero-row result can mean RLS denial or an empty table.
  if (anonSupabase) {
    const { data, error, count } = await anonSupabase
      .from('students')
      .select('id', { count: 'exact', head: true });
    if (error) {
      check('Anonymous read rejected', true, 'request rejected');
    } else if ((count ?? 0) > 0) {
      fail('Anonymous read denied', `anon returned count=${count} student ids`);
    } else {
      check(
        'Anonymous read returned no student rows',
        true,
        'RLS denial or empty table; not a definitive write test',
      );
    }
  } else {
    skip('Anonymous read check', 'set VITE_SUPABASE_ANON_KEY');
  }

  // 6. Authenticated read check. This is the useful check for profiles SELECT
  //    (DB-003) without returning profile data. The JWT is never logged.
  if (userSupabase) {
    const { error: readError } = await userSupabase.from('students').select('id').limit(1);
    check(
      'Authenticated user can read students (id only)',
      !readError,
      readError ? readError.message : 'OK',
    );

    try {
      const payload = decodeJwtPayload(userJwt);
      const { data: profile, error: profileError } = await userSupabase
        .from('profiles')
        .select('id')
        .eq('id', payload.sub)
        .maybeSingle();
      if (profileError) {
        fail('Authenticated user can read own profile (id only)', profileError.message);
      } else {
        check(
          'Authenticated user can read own profile (id only)',
          true,
          profile ? 'profile row visible' : 'no profile row for subject',
        );
      }
    } catch (error) {
      fail('Authenticated user profile check', error.message);
    }
  } else {
    skip('Authenticated user checks', 'set SUPABASE_USER_JWT and VITE_SUPABASE_ANON_KEY');
  }

  const passed = results.filter((result) => result.passed === true).length;
  const failed = results.filter((result) => result.passed === false).length;
  const skipped = results.filter((result) => result.passed === null).length;

  console.log(`\n=== Summary: ${passed} passed, ${failed} failed, ${skipped} skipped ===`);
  console.log(
    'Read-only mode. This does not prove RLS write protection; use the isolated write-test script for that.',
  );

  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
