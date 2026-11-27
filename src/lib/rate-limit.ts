// Rate limiting for login attempts.
//
// This is an in-memory token bucket. It reduces accidental/screen-scraping
// brute force against the Supabase auth API, but it is NOT a replacement for
// the authoritative rate limit that must live on the server (the Supabase
// project itself, or an edge function) keyed by IP address.
//
// Values in .env (frontend only):
//   LOGIN_RATE_LIMIT       - max attempts per window (default 5)
//   LOGIN_RATE_WINDOW_MS   - window size in milliseconds (default 60000)

export interface RateLimiterOptions {
  /** Total attempts allowed in the window. */
  maxAttempts: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Soft limit: still record the failure but allow one more attempt. */
  softLimit?: number;
  /** Grace period before the bucket restarts after a success. */
  resetAfterMs?: number;
}

export class RateLimiter {
  private attempts: number;
  private windowStart: number;
  private lastSuccessAt: number | null;
  private readonly options: RateLimiterOptions;

  constructor(options: RateLimiterOptions) {
    this.options = options;
    this.attempts = 0;
    this.windowStart = Date.now();
    this.lastSuccessAt = null;
  }

  /** Record a failed attempt (e.g. bad password). Returns true if still allowed. */
  recordFailure(): boolean {
    const now = Date.now();
    this.pruneWindow(now);
    if (this.attempts < this.options.maxAttempts) {
      this.attempts += 1;
      return true;
    }
    // Soft limit: allow one extra attempt before fully locking.
    if (this.options.softLimit !== undefined && this.attempts < this.options.softLimit) {
      this.attempts += 1;
      return true;
    }
    return false;
  }

  /** Record a successful attempt. Resets the bucket with the configured grace. */
  recordSuccess(now?: number): void {
    const at = now ?? Date.now();
    this.attempts = 0;
    this.windowStart = at;
    this.lastSuccessAt = at;
    if (this.options.resetAfterMs !== undefined) {
      setTimeout(() => {
        this.attempts = 0;
        this.windowStart = at;
        this.lastSuccessAt = null;
      }, this.options.resetAfterMs);
    }
  }

  private pruneWindow(now: number): void {
    if (this.lastSuccessAt !== null && now - this.lastSuccessAt > this.options.windowMs) {
      this.attempts = 0;
      this.windowStart = now;
      this.lastSuccessAt = null;
    } else if (now - this.windowStart > this.options.windowMs) {
      this.attempts = 0;
      this.windowStart = now;
    }
  }

  /** True when the caller may proceed. */
  isAllowed(): boolean {
    const now = Date.now();
    this.pruneWindow(now);
    return this.attempts < this.options.maxAttempts;
  }

  /** Total failures recorded in the current window. */
  getAttemptCount(): number {
    const now = Date.now();
    this.pruneWindow(now);
    return this.attempts;
  }

  /** Human-readable status. */
  getStatus(): { allowed: boolean; attemptsThisWindow: number; maxAttempts: number } {
    return { allowed: this.isAllowed(), attemptsThisWindow: this.getAttemptCount(), maxAttempts: this.options.maxAttempts };
  }
}

function readIntEnv(name: string, fallback: number): number {
  const raw = import.meta.env.VITE_APP_ENV === 'production' ? import.meta.env[name] : undefined;
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Login rate limiter hooked into AuthService. */
export function createLoginRateLimiter(): RateLimiter {
  return new RateLimiter({
    maxAttempts: readIntEnv('VITE_LOGIN_RATE_LIMIT', 5),
    windowMs: readIntEnv('VITE_LOGIN_RATE_WINDOW_MS', 60_000),
    softLimit: readIntEnv('VITE_LOGIN_SOFT_LIMIT', 7),
    resetAfterMs: readIntEnv('VITE_LOGIN_RESET_AFTER_MS', 60_000),
  });
}

declare global {
  // Keep the limiter alive for the lifetime of the page.
  interface Window {
    __loginRateLimiter?: RateLimiter;
  }
}

let shared: RateLimiter | undefined;
export function getLoginRateLimiter(): RateLimiter {
  if (!shared) {
    shared = createLoginRateLimiter();
    // Ensure the limiter persists across Vite hot-reload by hoisting it
    // onto the window object, preventing per-route re-instantiation.
    window.__loginRateLimiter = shared;
  }
  return shared;
}
