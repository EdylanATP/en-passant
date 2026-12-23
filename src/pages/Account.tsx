import { useState } from 'react';
import {
  AlertTriangle,
  Apple,
  ArrowRight,
  Check,
  Cloud,
  CloudOff,
  Crown,
  ExternalLink,
  Gamepad2,
  Info,
  Link2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { useAuth, type AuthProviderInfo, type AuthUser } from '../state/AuthContext';
import { formatPeriodEnd, useBilling } from '../state/BillingContext';

const PROVIDER_NAMES: Record<string, string> = {
  google: 'Google',
  apple: 'Apple',
  github: 'GitHub',
  discord: 'Discord',
  microsoft: 'Microsoft',
};

function providerLabel(id: string, providers: AuthProviderInfo[]): string {
  return providers.find((provider) => provider.id === id)?.name ?? PROVIDER_NAMES[id] ?? id;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatSyncTime(timestamp: number | null): string {
  if (!timestamp) return 'Not synced yet';
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function ProviderGlyph({ id }: { id: string }) {
  if (id === 'google') {
    return (
      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
        />
      </svg>
    );
  }
  if (id === 'apple') {
    return <Apple size={19} fill="currentColor" aria-hidden="true" />;
  }
  if (id === 'github') {
    return (
      <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">
        <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.8 18.3 5.1 18.3 5.1c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3z" />
      </svg>
    );
  }
  if (id === 'discord') {
    return <Gamepad2 size={19} color="#8f9bff" aria-hidden="true" />;
  }
  if (id === 'microsoft') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect x="2" y="2" width="9" height="9" fill="#F25022" />
        <rect x="13" y="2" width="9" height="9" fill="#7FBA00" />
        <rect x="2" y="13" width="9" height="9" fill="#00A4EF" />
        <rect x="13" y="13" width="9" height="9" fill="#FFB900" />
      </svg>
    );
  }
  return <LogIn size={18} aria-hidden="true" />;
}

function UserAvatar({ user }: { user: AuthUser }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div className="avatar avatar--lg auth-user-avatar">
      {user.image && !imageFailed ? (
        <img
          src={user.image}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      ) : (
        initialsOf(user.name) || 'P'
      )}
    </div>
  );
}

export function Account() {
  const { profile, navigate } = useApp();
  const {
    loading,
    serverAvailable,
    providers,
    anyConfigured,
    user,
    linkedProviders,
    syncState,
    lastSyncedAt,
    syncError,
    actionError,
    clearActionError,
    busyProvider,
    signingOut,
    notice,
    dismissNotice,
    signIn,
    signOut,
    syncNow,
  } = useAuth();
  const { isPro, entitlement } = useBilling();
  const [syncingNow, setSyncingNow] = useState(false);

  const initial = profile.name.trim().charAt(0).toUpperCase() || 'P';
  const proUntil = formatPeriodEnd(entitlement.currentPeriodEnd);

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      await syncNow();
    } finally {
      setSyncingNow(false);
    }
  };

  const noticeBanner = notice && (
    <div
      className={`alert ${notice.kind === 'error' ? 'alert--error' : 'alert--info'} account-notice`}
      role={notice.kind === 'error' ? 'alert' : 'status'}
    >
      <div>
        <strong>
          {notice.kind === 'success'
            ? 'Signed in'
            : notice.kind === 'signedout'
              ? 'Signed out'
              : 'Sign-in problem'}
        </strong>
        <span>{notice.message}</span>
      </div>
      <button type="button" className="icon-btn" onClick={dismissNotice} aria-label="Dismiss">
        <X size={16} />
      </button>
    </div>
  );

  // ---------- Signed-in account view ----------
  if (user) {
    const refreshBusy = syncingNow || syncState === 'syncing';
    return (
      <div className="page-enter account-auth-page">
        <div className="page-heading">
          <div>
            <span className="eyebrow">En Passant account</span>
            <h2>
              Welcome back,{' '}
              <span className="account-name-accent">{user.name.split(/\s+/)[0]}</span>.
            </h2>
            <p>
              Your progress syncs to this account. Sign in on another device to pick up where you
              stopped.
            </p>
          </div>
        </div>

        {noticeBanner}

        {actionError && (
          <div className="alert alert--error account-notice" role="alert">
            <div>
              <strong>Something went wrong</strong>
              <span>{actionError}</span>
            </div>
            <button type="button" className="icon-btn" onClick={clearActionError} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        <div className="account-auth-grid">
          <section className="card account-auth-card account-profile-card">
            <div className="account-profile-head">
              <UserAvatar key={user.image ?? user.id} user={user} />
              <div className="account-profile-id">
                <div className="account-profile-name-row">
                  <h3>{user.name}</h3>
                  <span className="pill pill--lime">
                    <Check size={13} /> Signed in
                  </span>
                </div>
                {user.email && <p className="account-profile-email">{user.email}</p>}
                <div className="account-linked-list">
                  {linkedProviders.length > 0 ? (
                    linkedProviders.map((providerId) => (
                      <span className="provider-chip" key={providerId}>
                        <span className={`provider-chip__icon provider-chip__icon--${providerId}`}>
                          <ProviderGlyph id={providerId} />
                        </span>
                        {providerLabel(providerId, providers)}
                      </span>
                    ))
                  ) : (
                    <span className="provider-chip">
                      <ShieldCheck size={14} /> Social sign-in
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="account-sync-panel">
              <div className="account-sync-head">
                <span
                  className={`account-sync-icon ${
                    syncState === 'error'
                      ? 'account-sync-icon--error'
                      : syncState === 'synced'
                        ? 'account-sync-icon--ok'
                        : ''
                  }`}
                >
                  {syncState === 'error' ? <CloudOff size={20} /> : <Cloud size={20} />}
                </span>
                <div className="account-sync-copy">
                  <strong>
                    {syncState === 'synced'
                      ? 'Progress synced'
                      : syncState === 'syncing'
                        ? 'Saving your progress…'
                        : syncState === 'error'
                          ? 'Sync needs attention'
                          : 'Cloud sync is ready'}
                  </strong>
                  <span>
                    {syncState === 'error'
                      ? syncError || 'Cloud sync failed. Try again.'
                      : `Last synced: ${formatSyncTime(lastSyncedAt)}`}
                  </span>
                </div>
                <span className="pill pill--lime">
                  <Sparkles size={13} /> {profile.xp} XP on this device
                </span>
              </div>
              <div className="account-sync-actions">
                <button
                  type="button"
                  className="btn btn--lime"
                  onClick={() => void handleSyncNow()}
                  disabled={refreshBusy}
                >
                  <RefreshCw size={15} className={refreshBusy ? 'spin' : undefined} />
                  {refreshBusy ? 'Syncing…' : 'Sync now'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void signOut()}
                  disabled={signingOut}
                >
                  <LogOut size={15} />
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
              <p className="account-sync-note">
                Sync keeps the copy with more activity. Devices you sign in to later will download
                it. Imported games, reviews, puzzles, settings and preferences travel together.
                Your Pro plan moves to this account too.
              </p>
            </div>

            {syncState === 'error' && syncError && (
              <div className="account-error" role="alert">
                <AlertTriangle size={15} />
                <span>{syncError}</span>
              </div>
            )}
          </section>

          <aside className="account-auth-side">
            <section className="card account-auth-card account-side-card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Membership</span>
                  <h3>{isPro ? 'En Passant Pro' : 'Free plan'}</h3>
                </div>
                <Crown size={20} />
              </div>
              <p>
                {isPro
                  ? `Your Pro benefits are linked to this account.${
                      proUntil ? ` They renew or end on ${proUntil}.` : ''
                    }`
                  : 'You have 3 full game reviews every day and all training tools. Pro adds unlimited reviews and a deeper search.'}
              </p>
              <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('pricing')}>
                <Crown size={15} />
                {isPro ? 'Manage Pro plan' : 'View Pro plans'}
                <ArrowRight size={15} />
              </button>
            </section>

            <section className="card account-auth-card account-side-card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Play more</span>
                  <h3>Connect your chess accounts</h3>
                </div>
                <Link2 size={19} />
              </div>
              <p>
                Import public games from Lichess or Chess.com by username. No password is needed.
                Imported games sync with your En Passant account.
              </p>
              <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('accounts')}>
                <ExternalLink size={15} />
                Open chess accounts
              </button>
            </section>

            <div className="account-auth-fineprint">
              <ShieldCheck size={14} />
              <span>
                Signed in with a social provider. We never see or store your provider password. You
                can sign out at any time.
              </span>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ---------- Signed-out sign-in view ----------
  return (
    <div className="page-enter account-auth-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">En Passant account</span>
          <h2>
            One account. <span className="account-name-accent">Every device.</span>
          </h2>
          <p>
            Sign in with Google, Apple, GitHub, Discord or Microsoft. Keep your progress, imported
            games and Pro plan with you wherever you play. No new password to remember.
          </p>
        </div>
      </div>

      {noticeBanner}

      {actionError && (
        <div className="alert alert--error account-notice" role="alert">
          <div>
            <strong>Sign-in problem</strong>
            <span>{actionError}</span>
          </div>
          <button type="button" className="icon-btn" onClick={clearActionError} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="account-auth-grid">
        <section className="card account-auth-card">
          <div className="account-auth-card__head">
            <span className="account-auth-mark">
              <LogIn size={19} />
            </span>
            <div>
              <h3>Sign in or create an account</h3>
              <p>Pick a provider you already use. It takes a few seconds.</p>
            </div>
          </div>

          {!serverAvailable && !loading && (
            <div className="alert alert--info account-auth-server-note">
              <div>
                <strong>Account server is not connected</strong>
                <span>
                  You can still play and study as a guest. Sign-in turns on when the En Passant
                  server is running.
                </span>
              </div>
            </div>
          )}

          <div className="auth-provider-list">
            {providers.map((provider) => {
              const busy = busyProvider === provider.id;
              const unavailable = !provider.configured || !serverAvailable;
              return (
                <button
                  key={provider.id}
                  type="button"
                  className={`auth-provider-btn auth-provider-btn--${provider.id}`}
                  onClick={() => void signIn(provider.id)}
                  disabled={unavailable || busyProvider !== null}
                  aria-label={`Continue with ${provider.name}`}
                  title={
                    provider.configured
                      ? `Continue with ${provider.name}`
                      : `${provider.name} sign-in is not set up on this server yet.`
                  }
                >
                  <span className="auth-provider-icon">
                    <ProviderGlyph id={provider.id} />
                  </span>
                  <span className="auth-provider-btn__text">
                    <strong>Continue with {provider.name}</strong>
                    <small>
                      {provider.configured
                        ? 'Sign in or create an account'
                        : 'Not set up on this server yet'}
                    </small>
                  </span>
                  {busy ? (
                    <span className="spinner" />
                  ) : provider.configured ? (
                    <ArrowRight size={17} />
                  ) : (
                    <span className="auth-provider-tag">Soon</span>
                  )}
                </button>
              );
            })}
          </div>

          {loading && (
            <p className="account-auth-loading">
              <span className="spinner" /> Checking sign-in options…
            </p>
          )}

          {!loading && serverAvailable && !anyConfigured && (
            <div className="auth-setup">
              <div className="auth-setup__title">
                <Info size={16} />
                <strong>Connect a provider to turn on sign-in</strong>
              </div>
              <p>
                Add the keys for one or more providers to your server <code>.env</code> file, then
                restart the server. Use these callback URLs:
              </p>
              <ul>
                {providers.map((provider) => (
                  <li key={provider.id}>
                    <strong>{provider.name}</strong>
                    <code>{provider.callbackUrl}</code>
                    <span>{provider.envKeys.join(' + ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="account-auth-guest">
            <button type="button" className="text-btn" onClick={() => navigate('home')}>
              Continue without an account
            </button>
            <span>Your progress stays in this browser.</span>
          </div>

          <p className="account-auth-terms">
            By continuing you agree to our{' '}
            <button type="button" className="inline-link" onClick={() => navigate('terms')}>
              Terms of Service
            </button>{' '}
            and{' '}
            <button type="button" className="inline-link" onClick={() => navigate('privacy')}>
              Privacy Policy
            </button>
            .
          </p>
        </section>

        <aside className="account-auth-side">
          <section className="card card--accent account-auth-card account-side-card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Why sign in</span>
                <h3>Your chess studio, carried with you</h3>
              </div>
              <Sparkles size={19} />
            </div>
            <ul className="account-benefit-list">
              <li>
                <span className="account-benefit-icon">
                  <Cloud size={16} />
                </span>
                <div>
                  <strong>Cloud progress sync</strong>
                  <span>
                    Rating, XP, puzzles, reviews, imported games and settings move to every device
                    you sign in on.
                  </span>
                </div>
              </li>
              <li>
                <span className="account-benefit-icon">
                  <Crown size={16} />
                </span>
                <div>
                  <strong>Pro follows your account</strong>
                  <span>
                    If you already have Pro in this browser, it moves to your account when you sign
                    in. No second payment.
                  </span>
                </div>
              </li>
              <li>
                <span className="account-benefit-icon">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <strong>No new password</strong>
                  <span>
                    Sign-in is handled by your provider. En Passant never sees your provider
                    password.
                  </span>
                </div>
              </li>
            </ul>
          </section>

          <section className="card account-auth-card account-guest-card">
            <div className="account-guest-head">
              <div className="avatar">{initial}</div>
              <div>
                <strong>Playing as {profile.name}</strong>
                <span>{profile.xp} XP · {profile.rating} rating on this device</span>
              </div>
            </div>
            <p>
              You can keep using En Passant as a guest. Your local progress is saved in this
              browser and uploads the first time you sign in.
            </p>
          </section>

          <div className="account-auth-fineprint">
            <ShieldCheck size={14} />
            <span>
              We only receive your basic profile from your provider: name, email address and
              avatar. Read the{' '}
              <button type="button" className="inline-link" onClick={() => navigate('privacy')}>
                Privacy Policy
              </button>
              .
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
