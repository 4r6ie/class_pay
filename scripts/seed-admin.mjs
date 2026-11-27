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
const adminFullName = process.env.ADMIN_FULL_NAME || 'Admin';

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function main() {
  try {
    // Check whether the admin account already exists
    const { data: existingUsers, error: listError } = await supabase.auth.admin.listUsers({
      filter: { email: adminEmail },
    });

    if (listError) {
      console.error(`Error checking for existing admin account: ${listError.message}`);
      process.exit(1);
    }

    let userId;

    if (existingUsers && existingUsers.length > 0) {
      // User exists: update password
      const existingUser = existingUsers[0];
      userId = existingUser.id;

      console.log(`Admin account already exists (${adminEmail}); updating password...`);

      const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
        password: adminPassword,
      });

      if (updateError) {
        console.error(`Error updating admin password: ${updateError.message}`);
        process.exit(1);
      }

      console.log('Admin password updated successfully.');
    } else {
      // User does not exist: create with email confirmed
      console.log(`Creating admin account (${adminEmail})...`);

      const { data: createdData, error: createError } = await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { full_name: adminFullName },
      });

      if (createError) {
        console.error(`Error creating admin account: ${createError.message}`);
        process.exit(1);
      }

      userId = createdData.user.id;
      console.log('Admin account created successfully.');
    }

    // Upsert the profile row with role = 'admin'
    console.log('Upserting admin profile...');

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          role: 'admin',
          full_name: adminFullName,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

    if (profileError) {
      console.error(`Error upserting admin profile: ${profileError.message}`);
      process.exit(1);
    }

    console.log('Admin profile upserted successfully with role "admin".');
    console.log('Admin account setup complete.');
  } catch (err) {
    console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

main();