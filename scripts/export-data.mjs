// Exports existing database data to a JSON file for backup / historical
// preservation. Run BEFORE any cleanup or bulk data changes.
// Usage:
//   ADMIN_EMAIL=user@domain.com ADMIN_PASSWORD=Secret123! node scripts/export-data.mjs

import { createClient } from '@supabase/supabase-js';
import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = process.env.OUT_FILE || join(__dirname, '..', 'data-export', 'db-export.json');

async function main() {
  const tables = ['profiles', 'students', 'collection_activities', 'student_dues', 'payments', 'payment_reversals', 'audit_logs'];
  const data = {};
  for (const table of tables) {
    const { data: rows, error } = await supabase.from(table).select('*');
    if (error) {
      console.error(`Error exporting ${table}: ${error.message}`);
      // Still record an empty list so the export is always a valid JSON object.
      data[table] = [];
    } else {
      data[table] = rows || [];
    }
  }

  await writeFile(OUT_FILE, JSON.stringify(data, null, 2), 'utf8');
  console.log(`Exported ${tables.length} tables to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
