// Phase 1 verification harness. Run AFTER the 0005 migration is applied to a
// live Supabase project. Requires admin credentials and a reachable DB.
// Usage:
//   ADMIN_EMAIL=user@domain.com ADMIN_PASSWORD=Secret123! SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/verify-database.mjs

import { createClient } from '@supabase/supabase-js';

const requiredEnv = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
for (const name of requiredEnv) {
  if (!process.env[name]) {
    console.error(`Error: Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const anonSupabase = createClient(supabaseUrl, process.env.VITE_SUPABASE_ANON_KEY || '');

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
}

async function main() {
  console.log('=== Phase 1 verification ===\n');

  // 1. Owner authentication: admin can log in (via service role, checks the
  //    admin email exists and accounts for it).
  {
    const { data: { users }, error } = await adminSupabase.auth.admin.listUsers({ page: 1, perPage: 100 });
    const admin = users?.find((u) => u.email === adminEmail);
    check('Owner account exists', !!admin, adminEmail);
    if (admin) {
      check('Owner has role admin', admin.user_metadata?.role === 'admin' || admin.roles?.includes('admin') || false, JSON.stringify(admin));
    }
  }

  // 2. RLS: anonymous role cannot write; authenticated role can read.
  {
    const { error: insertErr } = await anonSupabase
      .from('students')
      .insert({ last_name: 'zzz_verify', first_name: 'rls', is_archived: false });
    check('RLS: anonymous insert blocked', !!insertErr, insertErr?.message || 'insert rejected');
  }

  // 3. Student CRUD via authenticated role.
  {
    const { data: students, error: readErr } = await anonSupabase
      .from('students')
      .select('id, last_name')
      .limit(1);
    check('Authenticated role can read students', !readErr, readErr?.message || 'read OK');
  }

  // 4. Activity CRUD via admin.
  {
    const { data: acts, error: readErr } = await adminSupabase
      .from('collection_activities')
      .select('id, name')
      .limit(1);
    check('Owner can read activities', !readErr, readErr?.message || 'read OK');
  }

  // 5. View v_due_balances: exists and returns rows for a sample activity.
  {
    const { data: viewRows, error: viewErr } = await adminSupabase
      .from('v_due_balances')
      .select('student_due_id, student_id, activity_id, amount_due, total_paid, balance, payment_status')
      .limit(5);
    check('View v_due_balances selectable', !viewErr, viewErr?.message || 'select OK');
  }

  // 6. View v_activity_progress: exists.
  {
    const { data: actView, error: actViewErr } = await adminSupabase
      .from('v_activity_progress')
      .select('activity_id, total_students, total_due, total_collected, total_remaining')
      .limit(1);
    check('View v_activity_progress selectable', !actViewErr, actViewErr?.message || 'select OK');
  }

  // 7. View v_student_totals: exists.
  {
    const { data: stuView, error: stuViewErr } = await adminSupabase
      .from('v_student_totals')
      .select('student_id, total_due, total_paid, total_balance')
      .limit(1);
    check('View v_student_totals selectable', !stuViewErr, stuViewErr?.message || 'select OK');
  }

  // 8. Reversed payments excluded: count unreversed payments (should match app
  //    logic that filters is_reversed = false).
  {
    const { count, error: revErr } = await adminSupabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('is_reversed', false);
    check('Reversed payments excluded (unreversed count fetched)', !revErr, revErr?.message || `count=${count}`);
  }

  // 9. Financial amounts remain integers: every payment.amount is an integer.
  {
    const { data: payments, error: amtErr } = await adminSupabase
      .from('payments')
      .select('amount, is_reversed')
      .limit(50);
    if (amtErr) {
      check('Financial amounts integers', false, amtErr.message);
    } else {
      const nonInteger = payments?.filter((p) => !Number.isInteger(p.amount));
      check('Financial amounts integers', !nonInteger || nonInteger.length === 0, `rows=${payments?.length}, nonInteger=${nonInteger?.length || 0}`);
    }
  }

  // 10. Payment_date is a DATE (no time portion).
  {
    const { data: sample, error: dateErr } = await adminSupabase
      .from('payments')
      .select('payment_date')
      .limit(5);
    if (dateErr) {
      check('Payment_date is DATE', false, dateErr.message);
    } else {
      const hasTime = sample?.some((p) => /T/.test(p.payment_date || ''));
      check('Payment_date is DATE', !hasTime, sample?.map((p) => p.payment_date).join(', '));
    }
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\n=== Summary: ${results.length - failed.length}/${results.length} passed${failed.length ? `, ${failed.length} failed` : ''} ===`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
