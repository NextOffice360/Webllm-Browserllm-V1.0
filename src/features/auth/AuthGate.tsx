import { useState } from 'react';
import {
  RiEyeLine,
  RiEyeOffLine,
  RiFlashlightLine,
  RiLock2Line,
  RiLockUnlockLine,
  RiLogoutBoxRLine,
  RiShieldUserLine,
  RiSparkling2Line,
  RiUserAddLine,
  RiUser3Line,
} from '@remixicon/react';
import {
  DEMO_ACCOUNTS,
  getShowDemoSection,
  lockCurrentSession,
  setShowDemoSection,
  signInAsDemo,
  signInWithEmail,
  signOutSession,
  signUpAccount,
  unlockCurrentSession,
  type AuthSession,
} from '@/services/auth/authService';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { cx } from '@/utils/cx';

interface AuthGateProps {
  session: AuthSession | null;
  onSessionChange: (session: AuthSession | null) => void;
}

export function AuthScreen({ onSessionChange }: { onSessionChange: (s: AuthSession) => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(getShowDemoSection);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.ok && res.session) {
          onSessionChange(res.session);
        } else {
          setError(res.error ?? 'Sign in failed.');
        }
      } else {
        const res = await signUpAccount({ name, email, password, pin });
        if (res.ok && res.session) {
          onSessionChange(res.session);
        } else {
          setError(res.error ?? 'Sign up failed.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (demoId: string) => {
    setBusy(true);
    setError(null);
    try {
      const s = await signInAsDemo(demoId);
      onSessionChange(s);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col justify-center bg-background-full px-4 py-8">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5">
        {/* Top Brand + Theme Switch */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-gradient-to-b from-accent-500 to-accent-600 text-text-white shadow-nav-selected">
              <RiSparkling2Line className="size-5" />
            </span>
            <div>
              <h1 className="text-title-2-bold text-text-primary">Browser AI Studio</h1>
              <p className="text-body-2-regular text-text-secondary">
                Private Local AI &amp; Smart ERP Workspace
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {/* Main Sign In / Sign Up Card */}
        <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-background-secondary-default p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={cx(
                'min-h-[42px] rounded-xl text-body-2-semibold transition',
                mode === 'signin'
                  ? 'bg-background-primary-default text-text-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={cx(
                'min-h-[42px] rounded-xl text-body-2-semibold transition',
                mode === 'signup'
                  ? 'bg-background-primary-default text-text-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div role="alert" className="status-surface-err mt-4 rounded-2xl border p-3.5 text-body-2-medium">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-3.5">
            {mode === 'signup' && (
              <label className="flex flex-col gap-1.5 text-body-2-semibold text-text-primary">
                Full Name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ali Khan"
                  className="min-h-[44px] rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5 text-body-2-semibold text-text-primary">
              Email Address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="min-h-[44px] rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-body-2-semibold text-text-primary">
              Password
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 4 characters' : 'Enter password or PIN'}
                  className="min-h-[44px] w-full rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 pr-11 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 rounded-lg p-2 text-text-secondary hover:text-text-primary"
                >
                  {showPassword ? <RiEyeOffLine className="size-4" /> : <RiEyeLine className="size-4" />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <label className="flex flex-col gap-1.5 text-body-2-semibold text-text-primary">
                Quick Screen-Unlock PIN (Optional, 4–6 digits)
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g. 1234"
                  className="min-h-[44px] rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2.5 text-body-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06] disabled:opacity-50"
            >
              {mode === 'signin' ? (
                <>
                  <RiLockUnlockLine className="size-4" />
                  Sign In to Workspace
                </>
              ) : (
                <>
                  <RiUserAddLine className="size-4" />
                  Create Local Account
                </>
              )}
            </button>
          </form>
        </section>

        {/* Temporary Demo User Quick Logins */}
        {showDemo ? (
          <section className="rounded-3xl border border-accent-500/35 bg-background-primary-default p-5 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-500/15 px-2.5 py-0.5 text-caption-2-semibold text-accent-500">
                  <RiFlashlightLine className="size-3.5" />
                  TEMPORARY DEMO ACCESS
                </span>
                <h2 className="mt-1.5 text-headline-semibold text-text-primary">
                  Demo User Quick Logins
                </h2>
                <p className="mt-0.5 text-body-2-regular text-text-secondary">
                  1-tap instant login for testing. Default unlock PIN for demo users:{' '}
                  <strong className="font-mono text-text-primary">1234</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDemo(false);
                  setShowDemoSection(false);
                }}
                className="text-caption-1-semibold text-text-secondary hover:text-text-primary"
              >
                Hide
              </button>
            </div>

            <div className="mt-3.5 flex flex-col gap-2">
              {DEMO_ACCOUNTS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDemoLogin(demo.id)}
                  className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-left transition hover:border-accent-500 hover:bg-background-secondary-hover"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-500/15 text-accent-500">
                      <RiShieldUserLine className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-body-2-semibold text-text-primary">
                        {demo.name}
                      </div>
                      <div className="truncate text-caption-1-regular text-text-secondary">
                        {demo.email} · {demo.role}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-2-semibold text-text-primary">
                    {demo.badge}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowDemo(true);
              setShowDemoSection(true);
            }}
            className="text-center text-body-2-medium text-accent-500 hover:underline"
          >
            Show Temporary Demo Quick Logins
          </button>
        )}
      </div>
    </div>
  );
}

export function LockScreenOverlay({ session, onSessionChange }: AuthGateProps) {
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!session || !session.locked) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await unlockCurrentSession(secret);
      if (res.ok && res.session) {
        setSecret('');
        onSessionChange(res.session);
      } else {
        setError(res.error ?? 'Could not unlock.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-xl">
        <div className="flex flex-col items-center text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-accent-500/15 text-accent-500">
            <RiLock2Line className="size-6" />
          </span>
          <h2 className="mt-3 text-title-2-bold text-text-primary">Workspace Locked</h2>
          <p className="mt-1 text-body-2-regular text-text-secondary">
            Your loaded AI model and chats remain safely paused in memory.
          </p>

          <div className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3 text-left">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-background-primary-default text-text-primary">
              <RiUser3Line className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-body-2-semibold text-text-primary">{session.name}</div>
              <div className="truncate text-caption-1-regular text-text-secondary">
                {session.email}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="status-surface-err mt-3 rounded-xl border p-3 text-caption-1-medium">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleUnlock(e)} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-body-2-semibold text-text-primary">
            {session.hasPin ? 'Password or Quick PIN' : 'Account Password'}
            <input
              type="password"
              autoFocus
              required
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={session.isDemo ? 'Demo PIN: 1234' : 'Enter password or PIN'}
              className="min-h-[44px] rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
            />
          </label>

          {session.isDemo && (
            <p className="text-caption-1-medium text-text-secondary">
              Demo tip: Quick PIN is <strong className="font-mono text-text-primary">1234</strong>
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2.5 text-body-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06]"
          >
            <RiLockUnlockLine className="size-4" />
            Unlock Workspace
          </button>

          <button
            type="button"
            onClick={() => {
              signOutSession();
              onSessionChange(null);
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2 text-body-2-semibold text-text-secondary hover:text-text-primary"
          >
            <RiLogoutBoxRLine className="size-4" />
            Sign Out / Switch Account
          </button>
        </form>
      </div>
    </div>
  );
}

export { lockCurrentSession };
