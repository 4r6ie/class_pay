import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { authService, type ProfileUpdates } from '@/services/auth';
import type { UserProfile } from '@/types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updateProfile: (updates: Partial<ProfileUpdates>) => Promise<{ error: Error | null }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ error: Error | null }>;
  /** Used by the password-recovery page (requires a valid recovery session). */
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    authService
      .getSession()
      .then((initialSession) => {
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
      })
      .finally(() => {
        setLoading(false);
      });

    return unsubscribe;
  }, []);

  // Fetch the profile outside the auth callback. Supabase warns against
  // awaiting database queries inside onAuthStateChange.
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    let active = true;

    authService.getProfile(user.id).then(({ data }) => {
      if (active) setProfile(data);
    });

    return () => {
      active = false;
    };
  }, [user]);

  const signIn = async (email: string, password: string) => {
    return authService.signIn({ email, password });
  };

  const signOut = async () => {
    await authService.signOut();
  };

  const resetPassword = async (email: string) => {
    return authService.resetPassword(email);
  };

  const updateProfile = async (updates: Partial<ProfileUpdates>) => {
    if (!user) return { error: new Error('No user logged in') };

    const { error } = await authService.updateProfile(user.id, updates);

    if (!error) {
      setProfile((previous) =>
        previous ? { ...previous, ...updates } : previous
      );
    }

    return { error };
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!user?.email) {
      return { error: new Error('No authenticated user email found') };
    }

    return authService.changePassword(user.email, currentPassword, newPassword);
  };

  const updatePassword = async (newPassword: string) => {
    return authService.updatePassword(newPassword);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        loading,
        signIn,
        signOut,
        resetPassword,
        updateProfile,
        changePassword,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
