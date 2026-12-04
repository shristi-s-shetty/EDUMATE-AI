import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';

export const LoginPage: React.FC = () => {
  const {
    profile,
    authError,
    isDemoMode,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    enterDemoMode,
    supabaseConfigured,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password);
        navigate('/dashboard');
      } else if (mode === 'signup') {
        if (!displayName.trim()) throw new Error('Display name is required.');
        const msg = await signUp(email.trim(), password, displayName.trim(), inviteCode.trim() || undefined);
        setMessage(msg);
        if (msg === 'Account created and signed in.') {
          navigate('/dashboard');
        }
      } else {
        await requestPasswordReset(email.trim());
        setMessage('Password reset email sent. Check your inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-gutter-lg bg-light-surface text-light-on-surface">
      <main className="w-full max-w-4xl flex flex-col gap-gutter-xl items-center">
        <Link to="/" className="flex flex-col items-center gap-gutter-xs text-center">
          <div className="w-12 h-12 rounded-lg bg-sidebar-active flex items-center justify-center text-on-sidebar-active shadow-sm">
            <span className="material-symbols-outlined text-headline-md">school</span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Sign in to Edumate</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Your AI Teaching Assistant. Your Classroom. Your Control.
          </p>
        </Link>

        {!supabaseConfigured && (
          <div className="w-full max-w-2xl p-gutter-md rounded-lg bg-warning-container border border-warning/30 text-on-warning-container text-body-sm">
            <strong>Supabase credentials not configured yet:</strong> Copy <code>.env.example</code> to{' '}
            <code>.env.local</code> with your <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, or preview the workspace with Sample Demo Mode below.
          </div>
        )}

        {authError && (
          <div className="w-full max-w-2xl p-gutter-md rounded-lg bg-light-error-container text-light-on-error-container text-body-sm">
            {authError}
          </div>
        )}

        {profile && !isDemoMode && (
          <div className="w-full max-w-2xl p-gutter-md rounded-lg bg-blue-tint border border-light-outline-variant text-on-blue-tint text-body-sm flex items-center justify-between gap-gutter-md flex-wrap">
            <span>
              Signed in as <strong>{profile.display_name}</strong> ({profile.role}).
            </span>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="btn btn-sm btn-primary"
              >
                Go to Dashboard
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="btn btn-sm"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg w-full items-start">
          {/* Live Auth Form */}
          <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="inline-flex p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant w-fit">
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(null); setMessage(null); }}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-md ${
                  mode === 'signin' ? 'bg-light-surface-container-lowest text-light-primary shadow-sm' : 'text-light-on-surface-variant'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(null); setMessage(null); }}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-md ${
                  mode === 'signup' ? 'bg-light-surface-container-lowest text-light-primary shadow-sm' : 'text-light-on-surface-variant'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => { setMode('forgot'); setError(null); setMessage(null); }}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-md ${
                  mode === 'forgot' ? 'bg-light-surface-container-lowest text-light-primary shadow-sm' : 'text-light-on-surface-variant'
                }`}
              >
                Reset
              </button>
            </div>

            {error && (
              <div className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container text-body-sm">
                {error}
              </div>
            )}
            {message && (
              <div className="p-gutter-sm rounded bg-success-container text-on-success-container text-body-sm">
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              {mode === 'signup' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Display Name</span>
                  <input
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Dr. Elena Vance"
                    required
                  />
                </label>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Email Address</span>
                <input
                  type="email"
                  className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@school.edu"
                  required
                />
              </label>

              {mode !== 'forgot' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Password</span>
                  <input
                    type="password"
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </label>
              )}

              {mode === 'signup' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Teacher Invite Code (optional)</span>
                  <input
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Leave blank for student account"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={busy || !supabaseConfigured}
                className="w-full py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm disabled:opacity-50"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Email'}
              </button>
            </form>
          </div>

          {/* Stitch Role Cards for Sample Demo Mode */}
          <div className="lg:col-span-6 grid grid-cols-1 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border-2 border-light-primary rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-gutter-sm">
                  <div className="w-10 h-10 rounded-lg bg-lavender-tint text-on-lavender-tint flex items-center justify-center">
                    <span className="material-symbols-outlined">co_present</span>
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-sm">Teacher Studio (Sample Demo)</h2>
                    <p className="text-body-sm text-light-on-surface-variant">AI Lesson Planner, Support/Core/Challenge, Quiz Studio</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { enterDemoMode('teacher'); navigate('/teacher'); }}
                className="w-full py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Continue as Demo Teacher
              </button>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-10 h-10 rounded-lg bg-teal-tint text-on-teal-tint flex items-center justify-center">
                  <span className="material-symbols-outlined">menu_book</span>
                </div>
                <div>
                  <h2 className="font-headline text-headline-sm">Student Portal (Sample Demo)</h2>
                  <p className="text-body-sm text-light-on-surface-variant">Join classes via code, study materials, timed quiz attempts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { enterDemoMode('student'); navigate('/student'); }}
                className="w-full py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg hover:bg-light-surface-container-low"
              >
                Continue as Demo Student
              </button>
            </article>
          </div>
        </div>
      </main>
    </div>
  );
};
