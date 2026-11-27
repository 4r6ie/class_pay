// Security headers for the backend that serves this SPA (Supabase Edge
// Functions / reverse proxy). This file is a shared, typed record so the same
// values can be applied both in a server-side `headers` export and in
// documentation for the deployment team.
//
// The browser SPA itself cannot set these headers for its own responses (the
// page that loads the JS is the one that decides), so the authoritative copy
// lives in the hosting layer. Keep it in sync with this record.
//
// See README.md "Security hardening" for the full checklist.

export interface SecurityHeaders {
  /** Restricts how the document can be embedded. */
  'X-Frame-Options'?: string;
  /** Prevents the browser from sniffing the response MIME type. */
  'X-Content-Type-Options'?: string;
  /** Enables the cross-site request forgery (CSRF) token check for fetch(). */
  'X-CSRF-Token'?: string;
  /** Lets the client know the response was served over HTTPS. */
  'Strict-Transport-Security'?: string;
  /** Restricts how the page is loaded (inheritance chain). */
  'Content-Security-Policy'?: string;
  /** Referrer policy: omit the URL whenever possible. */
  'Referrer-Policy'?: string;
  /** Tells browsers not to render the page in a frame. */
  'X-XSS-Protection'?: string;
  /** Permissions policy (formerly Feature Policy) to disable risky APIs. */
  'Permissions-Policy'?: string;
  /** Abort any request that tries to load this page from an unsafe origin. */
  'Cross-Origin-Opener-Policy'?: string;
  /** Breaks cross-origin data leaks to the current window. */
  'Cross-Origin-Embedder-Policy'?: string;
  /** Stops other origins from reading the response. */
  'Cross-Origin-Resource-Policy'?: string;
}

export const SECURITY_HEADERS: SecurityHeaders = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Content-Security-Policy':
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-eval' https://cdn.tailwindcss.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com; " +
    "img-src 'self' data: https:; " +
    "connect-src 'self' https://*.supabase.co; " +
    "frame-ancestors 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'; " +
    "object-src 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-XSS-Protection': '1; mode=block',
  'Permissions-Policy':
    'geolocation=(), microphone=(), camera=(), payment=(), usb=(), midi=(), sync-xhr=(), accelerometer=(), gyroscope=(), magnetometer=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** Returns a copy of the header record (never expose internal flags). */
export function getSecurityHeaders(): Readonly<SecurityHeaders> {
  return structuredClone(SECURITY_HEADERS);
}
