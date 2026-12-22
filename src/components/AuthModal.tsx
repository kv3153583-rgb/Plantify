import React, { useState, useEffect } from 'react';
import { X, Leaf, Mail, Lock, User as UserIcon, Loader2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    authModalTab,
    signInWithGoogle,
    registerWithEmail,
    loginWithEmail,
    sendPasswordReset,
  } = useApp();

  const [tab, setTab] = useState<'login' | 'register' | 'reset'>(authModalTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    setTab(authModalTab);
    setError('');
    setInfo('');
  }, [authModalTab, authModalOpen]);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in could not complete.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (tab === 'login') {
        await loginWithEmail(email, password);
      } else if (tab === 'register') {
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');
        await registerWithEmail(name, email, password);
      } else {
        await sendPasswordReset(email);
        setInfo('Password reset link sent. Please check your inbox.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError('Email/Password sign-in is not enabled yet in the Firebase Console. Use Google Sign-In or enable Email/Password under Firebase Authentication.');
      } else {
        setError(msg.replace(/^Firebase:\s*/i, ''));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-2xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg text-[#5B685C] hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 mb-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#174E38] text-white">
            <Leaf className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              {tab === 'login' ? 'Sign in to Plantify' : tab === 'register' ? 'Create your account' : 'Reset password'}
            </h2>
            <p className="text-xs text-[#617062] dark:text-[#8E9F92]">
              Sync your cart, orders, scans, and care schedules.
            </p>
          </div>
        </div>

        {/* Google sign-in button */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#1D2821] py-2.5 text-sm font-medium text-[#242824] dark:text-[#EDF3EE] hover:bg-[#F2F7F1] dark:hover:bg-[#24322A] transition-colors disabled:opacity-60"
        >
          <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.74 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.68-5.17 3.68-8.82z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
          </svg>
          Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3 text-xs text-[#7C897D]">
          <span className="h-px flex-1 bg-[#E3ECE1] dark:bg-[#2B3830]" />
          <span>or with email</span>
          <span className="h-px flex-1 bg-[#E3ECE1] dark:bg-[#2B3830]" />
        </div>

        {/* Mode switch */}
        <div className="mb-4 grid grid-cols-2 rounded-xl bg-[#F2F7F1] dark:bg-[#121915] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
              setInfo('');
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
              tab === 'login' ? 'bg-white dark:bg-[#1D2821] text-[#174E38] dark:text-[#EDF3EE] shadow-xs' : 'text-[#617062]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
              setInfo('');
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
              tab === 'register' ? 'bg-white dark:bg-[#1D2821] text-[#174E38] dark:text-[#EDF3EE] shadow-xs' : 'text-[#617062]'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {tab === 'register' && (
            <label className="block">
              <span className="text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC]">Full name</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 focus-within:border-[#174E38]">
                <UserIcon className="h-4 w-4 text-[#6B776C]" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
            </label>
          )}

          <label className="block">
            <span className="text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC]">Email address</span>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 focus-within:border-[#174E38]">
              <Mail className="h-4 w-4 text-[#6B776C]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
          </label>

          {tab !== 'reset' && (
            <label className="block">
              <span className="text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC]">Password</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 focus-within:border-[#174E38]">
                <Lock className="h-4 w-4 text-[#6B776C]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
            </label>
          )}

          {error && <p className="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">{error}</p>}
          {info && <p className="rounded-xl bg-[#F2F7F1] dark:bg-[#1E2B23] px-3 py-2 text-xs text-[#174E38] dark:text-[#A4D2AC]">{info}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#174E38] py-2.5 text-sm font-medium text-white hover:bg-[#113C2B] disabled:opacity-60 transition-colors"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === 'login' ? 'Sign In' : tab === 'register' ? 'Create Account' : 'Send Reset Link'}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-[#617062] dark:text-[#8E9F92]">
          {tab === 'reset' ? (
            <button type="button" onClick={() => setTab('login')} className="text-[#174E38] dark:text-[#86C493] hover:underline">
              Back to sign in
            </button>
          ) : (
            <button type="button" onClick={() => setTab('reset')} className="text-[#174E38] dark:text-[#86C493] hover:underline">
              Forgot your password?
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
