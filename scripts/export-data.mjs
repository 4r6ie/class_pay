#!/usr/bin/env node
/**
 * Export ClassPay application data to a JSON file.
 *
 * WARNING: THIS IS NOT A FULL SUPABASE BACKUP.
 * This file contains application data only. It does not include the database
 * schema, RLS policies, grants, functions, triggers, auth users/settings,
 * storage, or the migration ledger. A restore from this file cannot
 * reconstruct those. Use a Supabase project backup or a full pg_dump for that.
 *
 * Default tables (application data; contains student names/numbers and payment
 * reference/notes data): students, collection_activities, student_dues,
 * payments, payment_reversals.
 *
 * profiles (emails) and audit_logs (full row snapshots) are opt-in because
 * they are the most sensitive. Use --include-profiles and/or
 * --include-audit-logs only when you intentionally need them.
 *
 * Usage:
 *   node scripts/export-data.mjs --out ./data-export/classpay-<timestamp>.json
 *   node scripts/export-data.mjs --out /secure/location/classpay.json --include-profiles
 *
 * Required environment:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Optional:
 *   OUT_FILE (backward-compatible; --out takes precedence)
 *   CLASSPAY_INCLUDE_PROFILES=true
 *   CLASSPAY_INCLUDE_AUDIT_LOGS=true
 *
 * Safety:
 *   - Creates the output directory with mode 0700.
 *   - Writes the file with mode 0600 and refuses to overwrite unless --force.
 *   - Prints row counts only; never prints row data or credentials.
 *   - Fails without writing a partial backup if a table cannot be read.
 */
import { createClient } from '@supabase/supabase-js';
import { chmod, mkdir, writeFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const HELP = `
Export ClassPay application data to a JSON file.

THIS IS NOT A FULL SUPABASE BACKUP. It contains application data only; it does
not include schema, RLS policies, grants, functions, triggers, auth
users/settings, storage, or the migration ledger.

Default tables:
  students, collection_activities, student_dues, payments, payment_reversals

Optional sensitive tables:
  --include-profiles       (includes email addresses)
  --include-audit-logs     (includes full row snapshots)

Options:
  --out <path>             Output path (default: data-export/classpay-<timestamp>.json)
  --include-profiles       Include profiles (PII)
  --include-audit-logs     Include audit_logs (very sensitive)
  --force                  Overwrite an existing output file
  --help                   Show this message

Required environment:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

The output file is created with mode 0600 and its directory with mode 0700.
The default output directory is git-ignored. Treat the output as PII.
`;

const { values } = parseArgs({
  options: {
    out: { type: 'string', short: 'o' },
    'include-profiles': { type: 'boolean', default: false },
    'include-audit-logs': { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

const includeProfiles =
  values['include-profiles'] || process.env.CLASSPAY_INCLUDE_PROFILES === 'true';
const includeAuditLogs =
  values['include-audit-logs'] || process.env.CLASSPAY_INCLUDE_AUDIT_LOGS === 'true';

const requiredEnv = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missingEnv = requiredEnv.filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  console.error(`Missing required environment variable(s): ${missingEnv.join(', ')}`);
  console.error('This script exports data with the service-role key. Never run it against a project you do not own.');
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const baseTables = [
  'students',
  'collection_activities',
  'student_dues',
  'payments',
  'payment_reversals',
];
const optionalTables = [
  ...(includeProfiles ? ['profiles'] : []),
  ...(includeAuditLogs ? ['audit_logs'] : []),
];
const tables = [...baseTables, ...optionalTables];

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const defaultOut = resolve(process.cwd(), 'data-export', `classpay-${timestamp}.json`);
const outPath = resolve(values.out ?? process.env.OUT_FILE ?? defaultOut);

// Never write an export into source, build, dependency, or Git-internal
// directories. Exports contain PII; keeping them in ignored folders reduces the
// risk of an accidental commit or of baking them into an image/build artifact.
const repoRoot = resolve(process.cwd());
const relativeOut = relative(repoRoot, outPath);
if (!relativeOut.startsWith('..') && !isAbsolute(relativeOut)) {
  const topLevel = relativeOut.split(/[\\/]/)[0];
  const forbidden = new Set(['.git', 'src', 'public', 'dist', 'node_modules']);
  if (forbidden.has(topLevel)) {
    console.error(`Refusing to write an export inside "${topLevel}/": ${outPath}`);
    console.error('Choose data-export/, backups/, or a location outside the repository.');
    process.exit(1);
  }
  if (topLevel !== 'data-export' && topLevel !== 'backups') {
    console.warn(
      `WARNING: ${outPath} is inside the repository but is not under data-export/ or backups/.`,
    );
    console.warn('Ensure the path is Git-ignored before committing anything.');
  }
}

async function fetchTable(tableName) {
  const pageSize = 1000;
  const rows = [];
  let from = 0;

  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase.from(tableName).select('*').range(from, to);
    if (error) {
      throw new Error(`Failed to read ${tableName}: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from = to + 1;
  }

  return rows;
}

async function main() {
  const exportedAt = new Date().toISOString();
  const exportedTables = {};

  for (const tableName of tables) {
    exportedTables[tableName] = await fetchTable(tableName);
  }

  const payload = {
    format: 'classpay-data-export',
    version: 2,
    exported_at: exportedAt,
    is_full_supabase_backup: false,
    contains_pii: true,
    tables: exportedTables,
    warnings: [
      'This is an application-data export, not a full Supabase project backup.',
      'It does not include schema, RLS policies, grants, functions, triggers, auth users/settings, storage, or the migration ledger.',
      'Treat this file as sensitive: it contains student names/numbers and payment data.',
      ...(includeProfiles ? ['profiles includes email addresses.'] : []),
      ...(includeAuditLogs
        ? ['audit_logs contains full row snapshots and may include personal data.']
        : []),
    ],
  };

  await mkdir(dirname(outPath), { recursive: true, mode: 0o700 });
  await chmod(dirname(outPath), 0o700);

  try {
    await stat(outPath);
    if (!values.force) {
      console.error(`Refusing to overwrite existing file: ${outPath}`);
      console.error('Use --force to overwrite deliberately.');
      process.exit(1);
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }

  const json = JSON.stringify(payload, null, 2);
  await writeFile(outPath, json, {
    encoding: 'utf8',
    mode: 0o600,
    flag: values.force ? 'w' : 'wx',
  });
  await chmod(outPath, 0o600);

  console.log(`Exported ${tables.length} tables to ${outPath}`);
  for (const tableName of tables) {
    console.log(`  ${tableName}: ${exportedTables[tableName].length} rows`);
  }
  console.log('This is NOT a full Supabase backup. Treat the file as PII.');
}

main().catch((error) => {
  console.error(`Export failed: ${error instanceof Error ? error.message : String(error)}`);
  console.error('No partial backup was written.');
  process.exit(1);
});
