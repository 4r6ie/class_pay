import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveSupabaseConfig, SupabaseConfigurationError } from './supabase-config';

afterEach(() => {
  vi.restoreAllMocks();
});

const baseInput = {
  url: undefined,
  anonKey: undefined,
  appEnv: 'production',
  isProduction: true,
} as const;

describe('resolveSupabaseConfig', () => {
  it('throws in production when the URL is missing', () => {
    expect(() => resolveSupabaseConfig({ ...baseInput, anonKey: 'anon-key' })).toThrow(
      SupabaseConfigurationError,
    );
    expect(() => resolveSupabaseConfig({ ...baseInput, anonKey: 'anon-key' })).toThrow(
      /VITE_SUPABASE_URL/,
    );
  });

  it('throws in production when the anon key is missing', () => {
    expect(() => resolveSupabaseConfig({ ...baseInput, url: 'https://project.supabase.co' })).toThrow(
      /VITE_SUPABASE_ANON_KEY/,
    );
  });

  it('throws in production when both values are missing', () => {
    expect(() => resolveSupabaseConfig(baseInput)).toThrow(/VITE_SUPABASE_URL/);
    expect(() => resolveSupabaseConfig(baseInput)).toThrow(/VITE_SUPABASE_ANON_KEY/);
  });

  it('throws in production for placeholder values', () => {
    expect(() =>
      resolveSupabaseConfig({
        ...baseInput,
        url: 'https://placeholder.supabase.co',
        anonKey: 'placeholder-key',
      }),
    ).toThrow(/placeholder/i);
  });

  it('uses a placeholder and warns in development when values are missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const config = resolveSupabaseConfig({
      url: undefined,
      anonKey: undefined,
      appEnv: 'development',
      isProduction: false,
    });

    expect(config.url).toBe('https://placeholder.supabase.co');
    expect(config.anonKey).toBe('placeholder-key');
    expect(warn).toHaveBeenCalled();
  });

  it('trims valid values in production', () => {
    const config = resolveSupabaseConfig({
      ...baseInput,
      url: '  https://project.supabase.co  ',
      anonKey: '  anon-key  ',
    });

    expect(config.url).toBe('https://project.supabase.co');
    expect(config.anonKey).toBe('anon-key');
  });

  it('rejects a service-role key even outside production', () => {
    const serviceRoleKey = 'e30.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig';

    expect(() =>
      resolveSupabaseConfig({
        url: 'https://project.supabase.co',
        anonKey: serviceRoleKey,
        appEnv: 'development',
        isProduction: false,
      }),
    ).toThrow(/service-role key/i);
  });

  it('accepts a JWT whose role claim is anon', () => {
    const anonKey = 'e30.eyJyb2xlIjoiYW5vbiJ9.sig';
    const config = resolveSupabaseConfig({
      url: 'https://project.supabase.co',
      anonKey,
      appEnv: 'production',
      isProduction: true,
    });

    expect(config.anonKey).toBe(anonKey);
  });
});