// Bot protection / anti-bot configuration.
//
// IMPORTANT: This repository does not implement CAPTCHA, reCAPTCHA, Turnstile,
// or any server-side token verification. VITE_BOT_PROTECTION_ENABLED is
// configuration-only and is disabled by default. The only active anti-bot
// control is the hidden honeypot in LoginPage. Do not describe this app as
// CAPTCHA-protected.
//
// The SPA itself cannot solve a captcha: a token would need to be verified
// server-side. This module only centralizes frontend configuration and provides
// a honeypot field plus a validation hook. It does not add server enforcement.
//
// Environment variables (frontend only):
//   VITE_BOT_PROTECTION_ENABLED  - set to "true" to enable checks
//   VITE_RECAPTCHA_V3_SITE_KEY   - reCAPTCHA v3 site key (optional; empty disables)
//   VITE_TURNSTILE_SITE_KEY      - Cloudflare Turnstile site key (optional; empty disables)
//   VITE_HONEYPOT_FIELD_NAME     - hidden form field name (default "website")

export interface BotProtectionConfig {
  enabled: boolean;
  recaptchaV3SiteKey: string;
  turnstileSiteKey: string;
  honeypotFieldName: string;
  honeypotLabel: string;
}

export const BOT_PROTECTION_CONFIG: BotProtectionConfig = {
  enabled: import.meta.env.VITE_BOT_PROTECTION_ENABLED === 'true',
  recaptchaV3SiteKey: import.meta.env.VITE_RECAPTCHA_V3_SITE_KEY ?? '',
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '',
  honeypotFieldName: import.meta.env.VITE_HONEYPOT_FIELD_NAME ?? 'website',
  honeypotLabel: 'Leave this field empty if you are human',
};

/** True when at least one captcha provider is configured.
 *  NOTE: configuration only; no provider or server verification is wired up.
 */
export function isCaptchaConfigured(): boolean {
  return Boolean(BOT_PROTECTION_CONFIG.recaptchaV3SiteKey || BOT_PROTECTION_CONFIG.turnstileSiteKey);
}

/**
 * True when bot protection is fully enabled (captcha + honeypot).
 * NOTE: the login page does not call this and does not verify a CAPTCHA token.
 * Returning true would only mean the site keys are present; it is not a
 * server-side control.
 */
export function isBotProtectionEnabled(): boolean {
  return BOT_PROTECTION_CONFIG.enabled && isCaptchaConfigured();
}

/** The honeypot field name to use in the login form. */
export function getHoneypotFieldName(): string {
  return BOT_PROTECTION_CONFIG.honeypotFieldName;
}

/**
 * Honeypot field validation: a real user's browser never fills this (it is
 * visually hidden), but bots do. Reject any submission that contains a value.
 */
export function validateHoneypot(value: string | null | undefined): { ok: boolean; error?: string } {
  if (value !== null && value !== undefined && String(value).trim() !== '') {
    return { ok: false, error: 'Unexpected form input detected' };
  }
  return { ok: true };
}
