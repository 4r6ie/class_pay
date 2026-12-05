export interface SupabaseConfigInput {
  url: string | undefined;
  anonKey: string | undefined;
  appEnv: string | undefined;
  isProduction: boolean;
}

export interface ResolvedSupabaseConfig {
  url: string;
  anonKey: string;
}

export class SupabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseConfigurationError';
  }
}

const PLACEHOLDER_PATTERN =
  /(^|[^a-z0-9])(placeholder|your-project-ref|your-anon-key)([^a-z0-9]|$)/i;

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return false;
  return PLACEHOLDER_PATTERN.test(value) || /placeholder[-_]?key/i.test(value);
}

/**
 * Reads the `role` claim from a Supabase JWT without verifying the signature.
 * This is used only to reject an accidentally-published service-role key; it is
 * not an authentication or authorization check.
 */
function decodeJwtRole(token: string): string | undefined {
  const parts = token.split('.');
  if (parts.length !== 3) return undefined;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolve the Supabase URL and anon key without ever falling back to a
 * placeholder in a production build.
 *
 * The anon key is safe for the browser. The service-role key must never be read
 * or bundled by this application; Vite only inlines variables prefixed VITE_.
 */
export function resolveSupabaseConfig(input: SupabaseConfigInput): ResolvedSupabaseConfig {
  const url = input.url?.trim();
  const anonKey = input.anonKey?.trim();
  const missing: string[] = [];

  if (!url) missing.push('VITE_SUPABASE_URL');
  if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY');

  if (missing.length > 0) {
    const message =
      `Supabase configuration is missing ${missing.join(' and ')}. ` +
      'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the environment used for this build.';

    if (input.isProduction) {
      throw new SupabaseConfigurationError(
        `${message} The app will not start in production without a valid Supabase configuration.`,
      );
    }

    console.warn(`${message} Using a placeholder client; development only.`);
    return { url: 'https://placeholder.supabase.co', anonKey: 'placeholder-key' };
  }

  if (isPlaceholder(url) || isPlaceholder(anonKey)) {
    const message = 'Supabase configuration contains placeholder values.';
    if (input.isProduction) {
      throw new SupabaseConfigurationError(
        `${message} Set real VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY values for production.`,
      );
    }
    console.warn(`${message} Using placeholder values; development only.`);
  }

  // A service-role key must never be bundled into browser code. Reject it in
  // every environment, even if it was put in VITE_SUPABASE_ANON_KEY by mistake.
  if (anonKey && decodeJwtRole(anonKey) === 'service_role') {
    throw new SupabaseConfigurationError(
      'The configured Supabase key is a service-role key. Never expose it in the browser; use the public anon key instead.',
    );
  }

  return { url: url as string, anonKey: anonKey as string };
}