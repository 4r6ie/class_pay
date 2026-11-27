// Owner provisioning script.
//
// Creates the single owner (admin) account the first time it runs, and updates
// its password on subsequent runs. It also upserts the admin profile with
// role = 'admin' (the "authorized owner" that can manage all database records).
//
// Run:
//   ADMIN_EMAIL=user@domain.com ADMIN_PASSWORD=Secret123! node scripts/seed-admin.mjs
//
// Environment (all from .env.seed, server-side only):
//   SUPABASE_URL           Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY  Supabase service-role key (never shipped to the browser)
//   ADMIN_EMAIL            email of the single owner account
//   ADMIN_PASSWORD         password for the owner account
//   ADMIN_FULL_NAME        (optional) display name for the owner

import { createClient } from '@supabase/supabase-js';

const requiredEnv = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
for (const name of requiredEnv) {
  if (!process.env[name]) {
    console.error(`Error: Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
const adminFullName = process.env.ADMIN_FULL_NAME || adminEmail;

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: users, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 100 });
  if (listError) throw listError;

  const admin = users?.find((u) => u.email === adminEmail);
  let userId;

  if (admin) {
    const { error: updateError } = await supabase.auth.admin.updateUserById(admin.id, { password: adminPassword });
    if (updateError) throw updateError;
    userId = admin.id;
    console.log(`Updated password for existing owner account: ${adminEmail}`);
  } else {
    const { data, error: createError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: { full_name: adminFullName, role: 'admin' },
    });
    if (createError) throw createError;
    userId = data.user.id;
    console.log(`Created owner account: ${adminEmail}`);
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        email: adminEmail,
        full_name: adminFullName,
        role: 'admin',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  if (profileError) throw profileError;

  console.log('Owner profile ready with role = admin.');
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
