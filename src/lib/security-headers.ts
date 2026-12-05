// Security headers for the backend that serves this SPA (reverse proxy / host).
// This record is shared so documentation and server-side configuration can stay
// in sync. The authoritative copy for the Docker image is docker/nginx.conf.
//
// The browser cannot set these headers for its own responses; the server that
// serves the HTML must send them. See README.md "Security" for the checklist.
//
// Notes:
// - style-src keeps 'unsafe-inline' for React style attributes. script-src does
//   not use unsafe-eval and does not allow third-party script CDNs.
// - HSTS is only honored over HTTPS. Terminate TLS at the proxy/host. Preload is
//   intentionally omitted until every subdomain is verified and the policy is
//   deliberate.
// - Permissions-Policy disables APIs the app does not use.

export interface SecurityHeaders {
  /** Restricts how the document can be embedded. */
  'X-Frame-Options'?: string;
  /** Prevents the browser from sniffing the response MIME type. */
  'X-Content-Type-Options'?: string;
  /** Lets the client know the response was served over HTTPS. */
  'Strict-Transport-Security'?: string;
  /** Restricts how the page is loaded (inheritance chain). */
  'Content-Security-Policy'?: string;
  /** Referrer policy: omit the URL whenever possible. */
  'Referrer-Policy'?: string;
  /** Limits which browser features the page may use. */
  'Permissions-Policy'?: string;
}

export const SECURITY_HEADERS: SecurityHeaders = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "media-src 'self' data:",
  ].join('; '),
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy':
    'accelerometer=(), autoplay=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
};

/** Returns a copy of the header record (never expose internal flags). */
export function getSecurityHeaders(): Readonly<SecurityHeaders> {
  return structuredClone(SECURITY_HEADERS);
}
