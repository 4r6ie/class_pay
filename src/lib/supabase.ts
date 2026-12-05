import { createClient } from '@supabase/supabase-js';

import { resolveSupabaseConfig } from './supabase-config';

import type { Database } from '@/types/database';

const isProduction =
  import.meta.env.PROD || import.meta.env.VITE_APP_ENV === 'production';

const config = resolveSupabaseConfig({
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  appEnv: import.meta.env.VITE_APP_ENV,
  isProduction,
});

// The anon key is safe for the browser. The service-role key must never be read
// or bundled by this application; Vite only exposes variables prefixed VITE_.
export const supabase = createClient(config.url, config.anonKey);

// Central database type (see src/types/database.ts).
export type { Database };
