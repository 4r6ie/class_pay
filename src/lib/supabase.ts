import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

import type { Database } from '@/types/database';

let supabase: SupabaseClient;

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('your-project-ref')) {
  console.warn(
    'Supabase environment variables not configured. ' +
    'Copy .env.example to .env and add your Supabase URL and Anon Key.'
  );
  supabase = createClient('https://placeholder.supabase.co', 'placeholder-key');
} else {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
}

export { supabase };

// Central database type (see src/types/database.ts).
export type { Database };
