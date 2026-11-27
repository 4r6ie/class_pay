// Phase 1 - Manually-entered roaster (new roster).
// This script is the only supported way to add the new roster. Do NOT run the
// old 41-student seed (supabase/migrations/20240101000001_seed_regular_students.sql)
// which is preserved for historical backup only.
//
// Usage:
//   ADMIN_EMAIL=user@domain.com ADMIN_PASSWORD=Secret123! node scripts/seed-roster.mjs
//   ROSTER_FILE=roster.json node scripts/seed-roster.mjs
//
// The roster file is an array of objects:
//   [
//     { last_name: " ...", first_name: " ...", middle_name: " ...", classification: "regular" | "irregular", course_year: "12", notes: " ..." }
//   ]
//
// Existing students are left untouched (idempotent upsert on student_number).

import { createClient } from '@supabase/supabase-js';

const requiredEnv = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
for (const name of requiredEnv) {
  if (!process.env[name]) {
    console.error(`Error: Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

const rosterFile = process.env.ROSTER_FILE;
if (!rosterFile) {
  console.error('Error: ROSTER_FILE is required for the new roster.');
  process.exit(1);
}

let roster;
try {
  roster = JSON.parse(await import('node:fs').promises.readFile(rosterFile, 'utf8'));
} catch (err) {
  console.error(`Error reading roster file ${rosterFile}: ${err.message}`);
  process.exit(1);
}

if (!Array.isArray(roster)) {
  console.error('Error: ROSTER_FILE must contain a JSON array of students.');
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.ADMIN_EMAIL || undefined;
const adminPassword = process.env.ADMIN_PASSWORD || undefined;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const now = new Date().toISOString();

async function main() {
  const { data: students, error: listError } = await supabase
    .from('students')
    .select('student_number, last_name, first_name')
    .eq('classification', 'regular')
    .eq('is_archived', false);

  const existing = new Map((students || []).map((s) => [s.student_number, s]));

  const toInsert = roster.filter((r) => {
    const match = existing.get(r.student_number);
    if (match) {
      // Skip duplicates that already exist.
      console.log(`SKIP student_number=${r.student_number} (already exists)`);
      return false;
    }
    return true;
  });

  if (toInsert.length === 0) {
    console.log('No new students to insert (roster is a full duplicate of the DB).');
    return;
  }

  const { data: inserted, error: insertError } = await supabase
    .from('students')
    .insert(
      toInsert.map((r) => ({
        last_name: r.last_name ?? '',
        first_name: r.first_name ?? '',
        middle_name: r.middle_name ?? null,
        classification: r.classification || 'regular',
        course_year: r.course_year ?? null,
        notes: r.notes ?? null,
        is_archived: false,
        created_at: now,
        updated_at: now,
      }))
    )
    .select('id, student_number, last_name, first_name');

  if (insertError) {
    console.error(`Error inserting roster: ${insertError.message}`);
    process.exit(1);
  }

  console.log(`Inserted ${inserted?.length ?? 0} students from the new roster.`);
  console.log('To activate the roster, confirm each student via the app UI.');
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
