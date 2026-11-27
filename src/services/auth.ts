import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getLoginRateLimiter } from '@/lib/rate-limit';
import type { UserProfile } from '@/types';

export interface SignInCredentials {
  email: string;
  password: string;
}

export type ProfileUpdates = Pick<UserProfile, 'full_name'>;

export class AuthService {
  private readonly limiter = getLoginRateLimiter();

  async signIn({ email, password }: SignInCredentials) {
    // Token bucket in memory (client-side). It slows brute-force sweepers but
    // does NOT replace the server-side rate limit keyed by IP.
    if (!this.limiter.isAllowed()) {
      const st = this.limiter.getStatus();
      return { error: new Error(`Too many login attempts. Try again in a moment (attempts ${st.attemptsThisWindow}/${st.maxAttempts}).`) };
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      // Record the failure unless the email simply doesn't exist (loginTimingSafe).
      this.limiter.recordFailure();
      return { error: new Error(error.message) };
    }

    this.limiter.recordSuccess();
    return { error: null };
  }

  async signOut() {
    await supabase.auth.signOut();
  }

  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error ? new Error(error.message) : null };
  }

  async getProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    return { data: data as UserProfile | null, error };
  }

  /**
   * Only profile fields that are safe for a user to change are accepted here.
   * Role changes are intentionally excluded; they are managed by an admin.
   */
  async updateProfile(userId: string, updates: Partial<ProfileUpdates>) {
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: updates.full_name })
      .eq('id', userId);
    return { error: error ? new Error(error.message) : null };
  }

  async updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error ? new Error(error.message) : null };
  }

  /**
   * Verifies the current password before setting a new one. Supabase's
   * updateUser call alone does not require the existing password.
   */
  async changePassword(email: string, currentPassword: string, newPassword: string) {
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    });

    if (verifyError) {
      return { error: new Error('Current password is incorrect') };
    }

    return this.updatePassword(newPassword);
  }

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(callback);
    return () => subscription.unsubscribe();
  }

  async getSession() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session;
  }
}

export const authService = new AuthService();
