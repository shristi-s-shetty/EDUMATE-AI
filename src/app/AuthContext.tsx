import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEMO_IDS } from '../lib/demoStore';
import type { UserRole } from '../types/database';

export interface UserProfile {
  id: string;
  display_name: string;
  role: UserRole;
  avatar_url: string | null;
}

interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  profile: UserProfile | null;
  authError: string | null;
  isDemoMode: boolean;
  supabaseConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string, teacherInviteCode?: string) => Promise<string>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  redeemTeacherInvite: (inviteCode: string) => Promise<void>;
  enterDemoMode: (role: UserRole) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const isDemoModeRef = useRef<boolean>(false);

  const setDemoFlag = (next: boolean) => {
    isDemoModeRef.current = next;
    setIsDemoMode(next);
  };

  const loadProfile = async (userId: string) => {
    if (!supabase) return;
    setAuthError(null);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name, role, avatar_url')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      setAuthError(error.message);
      return;
    }

    if (data) {
      setProfile({
        id: data.id,
        display_name: data.display_name,
        role: data.role as UserRole,
        avatar_url: data.avatar_url,
      });
    } else {
      setAuthError('Signed in, but no profile record was found for this account.');
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!supabase) {
        if (active) setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) {
        setAuthError(error.message);
      }
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      setLoading(false);
    };
    void init();

    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setDemoFlag(false);
        void loadProfile(nextSession.user.id);
      } else if (event === 'SIGNED_OUT' || !isDemoModeRef.current) {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured in .env.local.');
    setDemoFlag(false);
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) {
      setSession(data.session);
      await loadProfile(data.user.id);
    }
  };

  const signUp = async (
    email: string,
    password: string,
    displayName: string,
    teacherInviteCode?: string
  ): Promise<string> => {
    if (!supabase) throw new Error('Supabase is not configured in .env.local.');
    setDemoFlag(false);
    setAuthError(null);
    // Client signup ALWAYS registers as 'student' via handle_new_user();
    // optional teacher invite code is redeemed securely via RPC once signed in.
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName.trim() },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) throw error;

    if (teacherInviteCode?.trim() && data.session) {
      const { error: invErr } = await supabase.rpc('redeem_teacher_invite', {
        p_invite_code: teacherInviteCode.trim(),
      });
      if (invErr) {
        throw new Error(`Account created as student, but invite failed: ${invErr.message}`);
      }
    }

    if (data.session && data.user) {
      setSession(data.session);
      await loadProfile(data.user.id);
      return 'Account created and signed in.';
    }
    if (teacherInviteCode?.trim()) {
      return 'Account created! Confirm your email, sign in, and redeem your teacher invite code in Settings.';
    }
    return 'Account created! Check your email to confirm your address before signing in.';
  };

  const signOut = async () => {
    if (isDemoModeRef.current) {
      setDemoFlag(false);
      setProfile(null);
      setAuthError(null);
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    setAuthError(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!supabase) throw new Error('Supabase is not configured in .env.local.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  };

  const updatePassword = async (newPassword: string) => {
    if (!supabase) throw new Error('Supabase is not configured in .env.local.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  const redeemTeacherInvite = async (inviteCode: string) => {
    if (!supabase || !session?.user) throw new Error('Sign in required.');
    const { error } = await supabase.rpc('redeem_teacher_invite', {
      p_invite_code: inviteCode.trim(),
    });
    if (error) throw error;
    await loadProfile(session.user.id);
  };

  const enterDemoMode = (role: UserRole) => {
    setDemoFlag(true);
    setSession(null);
    setAuthError(null);
    setProfile({
      id: role === 'teacher' ? DEMO_IDS.teacherId : DEMO_IDS.studentId,
      display_name: role === 'teacher' ? 'Demo Teacher (Sample)' : 'Amina Patel (Sample)',
      role,
      avatar_url: null,
    });
  };

  const refreshProfile = async () => {
    if (session?.user) {
      await loadProfile(session.user.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        profile,
        authError,
        isDemoMode,
        supabaseConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        updatePassword,
        redeemTeacherInvite,
        enterDemoMode,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
