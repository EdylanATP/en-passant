import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useApp } from './AppContext';
import { useBilling } from './BillingContext';
import { isPlainRecord, shouldAdoptCloudProfile } from '../lib/cloudProfile';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  createdAt: string;
}

export interface AuthProviderInfo {
  id: string;
  name: string;
  configured: boolean;
  envKeys: string[];
  callbackUrl: string;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';

export interface AuthNotice {
  kind: 'success' | 'signedout' | 'error';
  message: string;
}

const PROVIDER_ORDER = ['google', 'apple', 'github', 'discord', 'microsoft'];

const PROVIDER_NAMES: Record<string, string> = {
  google: 'Google',
  apple: 'Apple',
  github: 'GitHub',
  discord: 'Discord',
  microsoft: 'Microsoft',
};

const PROVIDER_ENV_KEYS: Record<string, string[]> = {
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  apple: ['APPLE_CLIENT_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'],
  github: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
  discord: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET'],
  microsoft: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
};

function fallbackProviders(): AuthProviderInfo[] {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return PROVIDER_ORDER.map((id) => ({
    id,
    name: PROVIDER_NAMES[id],
    configured: false,
    envKeys: PROVIDER_ENV_KEYS[id],
    callbackUrl: `${origin}/api/auth/callback/${id}`,
  }));
}

function cleanProviders(raw: unknown): AuthProviderInfo[] {
  if (!Array.isArray(raw)) return fallbackProviders();
  const clean: AuthProviderInfo[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id : '';
    if (!id) continue;
    clean.push({
      id,
      name: typeof item.name === 'string' && item.name ? item.name : (PROVIDER_NAMES[id] ?? id),
      configured: item.configured === true,
      envKeys: Array.isArray(item.envKeys)
        ? item.envKeys.filter((key): key is string => typeof key === 'string')
        : (PROVIDER_ENV_KEYS[id] ?? []),
      callbackUrl: typeof item.callbackUrl === 'string' ? item.callbackUrl : '',
    });
  }
  return clean.length > 0 ? clean : fallbackProviders();
}

function cleanImageUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  if (value.startsWith('https://') || value.startsWith('data:image/')) return value;
  return null;
}

function cleanUser(raw: unknown): AuthUser | null {
  if (!isPlainRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Player',
    email: typeof raw.email === 'string' ? raw.email : '',
    image: cleanImageUrl(raw.image),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = (await res.json()) as unknown;
    return isPlainRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const RETURN_ERRORS: Record<string, string> = {
  access_denied: 'Sign-in was cancelled. You can try again at any time.',
  account_not_linked:
    'That email already uses another sign-in option. Use the original option, or a different account.',
  state_mismatch: 'The sign-in session expired. Please try again.',
  please_restart_the_process: 'The sign-in session expired. Please try again.',
  invalid_callback_url: 'The sign-in link was not valid. Please try again.',
};

/** Read and remove ?auth=... from the URL after an OAuth redirect comes back. */
function readAuthReturn(): { notice: AuthNotice | null; goToAccount: boolean } {
  try {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('auth');
    if (!status) return { notice: null, goToAccount: false };
    const error = (params.get('error') || params.get('message') || '').trim();
    const code = error.toLowerCase().replace(/\s+/g, '_');
    params.delete('auth');
    params.delete('error');
    params.delete('message');
    params.delete('code');
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', next);
    if (status === 'error' || error) {
      return {
        notice: {
          kind: 'error',
          message: RETURN_ERRORS[code] ?? 'Sign-in could not be completed. Please try again.',
        },
        goToAccount: true,
      };
    }
    return {
      notice: {
        kind: 'success',
        message: 'You are signed in. Your progress now syncs to this account.',
      },
      goToAccount: true,
    };
  } catch {
    return { notice: null, goToAccount: false };
  }
}

interface AuthContextValue {
  loading: boolean;
  serverAvailable: boolean;
  providers: AuthProviderInfo[];
  anyConfigured: boolean;
  user: AuthUser | null;
  linkedProviders: string[];
  syncState: SyncState;
  lastSyncedAt: number | null;
  syncError: string;
  actionError: string;
  clearActionError: () => void;
  busyProvider: string | null;
  signingOut: boolean;
  notice: AuthNotice | null;
  dismissNotice: () => void;
  refresh: () => Promise<void>;
  signIn: (providerId: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_TOO_LARGE = 'Your progress is too large to sync. Use Export data in Settings to keep a backup.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { profile, replaceProfile, navigate } = useApp();
  const { refresh: refreshBilling } = useBilling();

  const [loading, setLoading] = useState(true);
  const [serverAvailable, setServerAvailable] = useState(false);
  const [providers, setProviders] = useState<AuthProviderInfo[]>(fallbackProviders);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [linkedProviders, setLinkedProviders] = useState<string[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<AuthNotice | null>(null);

  const profileRef = useRef(profile);
  const userRef = useRef<AuthUser | null>(null);
  const hydratedUserRef = useRef<string | null>(null);
  const lastUploadedRef = useRef('');
  const skipUploadRef = useRef(false);
  const syncSeqRef = useRef(0);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const refresh = useCallback(async () => {
    try {
      const [provRes, meRes] = await Promise.all([
        fetch('/api/account/providers', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        }),
        fetch('/api/account/me', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        }),
      ]);
      if (!provRes.ok || !meRes.ok) throw new Error('Account server is not available.');
      const provData = await readJsonSafe(provRes);
      const meData = await readJsonSafe(meRes);
      setProviders(cleanProviders(provData.providers));
      const nextUser = cleanUser(meData.user);
      setUser(nextUser);
      setLinkedProviders(
        nextUser && Array.isArray(meData.linkedProviders)
          ? meData.linkedProviders.filter((item): item is string => typeof item === 'string')
          : [],
      );
      setServerAvailable(true);
    } catch {
      setServerAvailable(false);
      setProviders(fallbackProviders());
      setUser(null);
      setLinkedProviders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const returned = readAuthReturn();
    if (returned.notice) setNotice(returned.notice);
    if (returned.goToAccount) navigate('account');
    void refresh();
  }, [refresh, navigate]);

  const pushProfile = useCallback(async (userId: string, value: unknown): Promise<boolean> => {
    const seq = ++syncSeqRef.current;
    setSyncState('syncing');
    setSyncError('');
    let serialized: string;
    try {
      serialized = JSON.stringify(value);
    } catch {
      setSyncState('error');
      setSyncError(PROFILE_TOO_LARGE);
      return false;
    }
    if (serialized.length > 2_000_000) {
      setSyncState('error');
      setSyncError(PROFILE_TOO_LARGE);
      return false;
    }
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ profile: value }),
      });
      const data = await readJsonSafe(res);
      if (res.status === 401) {
        if (userRef.current?.id === userId) {
          hydratedUserRef.current = null;
          setUser(null);
          setLinkedProviders([]);
        }
        setSyncState('idle');
        return false;
      }
      if (!res.ok) {
        throw new Error(
          typeof data.message === 'string' ? data.message : 'Cloud sync failed. Please try again.',
        );
      }
      if (seq === syncSeqRef.current) {
        lastUploadedRef.current = serialized;
        setLastSyncedAt(typeof data.updatedAt === 'number' ? data.updatedAt : Date.now());
        setSyncState('synced');
      }
      return true;
    } catch (err) {
      if (seq === syncSeqRef.current) {
        setSyncState('error');
        setSyncError(
          err instanceof Error && err.message
            ? err.message
            : 'Cloud sync failed. Check your connection and try again.',
        );
      }
      return false;
    }
  }, []);

  const syncProfile = useCallback(
    async (account: AuthUser): Promise<void> => {
      const seq = ++syncSeqRef.current;
      setSyncState('syncing');
      setSyncError('');
      try {
        const res = await fetch('/api/account/profile', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (res.status === 401) {
          if (userRef.current?.id === account.id) {
            hydratedUserRef.current = null;
            setUser(null);
            setLinkedProviders([]);
          }
          setSyncState('idle');
          return;
        }
        const data = await readJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.message === 'string'
              ? data.message
              : 'Cloud sync could not load your saved progress.',
          );
        }
        if (userRef.current?.id !== account.id) return;
        const cloud = data.profile;
        const cloudUpdatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : null;
        const localNow = profileRef.current;
        if (shouldAdoptCloudProfile(localNow, cloud)) {
          skipUploadRef.current = true;
          replaceProfile(cloud);
          lastUploadedRef.current = JSON.stringify(cloud);
          hydratedUserRef.current = account.id;
          if (seq === syncSeqRef.current) {
            setLastSyncedAt(cloudUpdatedAt ?? Date.now());
            setSyncState('synced');
          }
          return;
        }
        hydratedUserRef.current = account.id;
        await pushProfile(account.id, localNow);
      } catch (err) {
        if (seq !== syncSeqRef.current) return;
        setSyncState('error');
        setSyncError(
          err instanceof Error && err.message
            ? err.message
            : 'Cloud sync failed. Check your connection and try again.',
        );
      }
    },
    [pushProfile, replaceProfile],
  );

  // Once a user is signed in, keep the cloud copy in step with local edits.
  useEffect(() => {
    if (!user) {
      hydratedUserRef.current = null;
      skipUploadRef.current = false;
      lastUploadedRef.current = '';
      setSyncState('idle');
      setSyncError('');
      setLastSyncedAt(null);
      return;
    }
    if (hydratedUserRef.current === user.id) return;
    hydratedUserRef.current = null;
    lastUploadedRef.current = '';
    void syncProfile(user);
  }, [user, syncProfile]);

  useEffect(() => {
    if (!user || hydratedUserRef.current !== user.id) return;
    if (skipUploadRef.current) {
      skipUploadRef.current = false;
      lastUploadedRef.current = JSON.stringify(profile);
      return;
    }
    let serialized: string;
    try {
      serialized = JSON.stringify(profile);
    } catch {
      setSyncState('error');
      setSyncError(PROFILE_TOO_LARGE);
      return;
    }
    if (serialized === lastUploadedRef.current) return;
    setSyncState('syncing');
    const account = user;
    const timer = window.setTimeout(() => {
      void pushProfile(account.id, profile);
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [profile, user, pushProfile]);

  const syncNow = useCallback(async () => {
    const account = userRef.current;
    if (!account || syncState === 'syncing') return;
    hydratedUserRef.current = null;
    await syncProfile(account);
  }, [syncProfile, syncState]);

  const signIn = useCallback(
    async (providerId: string) => {
      setActionError('');
      setNotice(null);
      const provider = providers.find((item) => item.id === providerId);
      if (provider && !provider.configured) {
        setActionError(`${provider.name} sign-in is not set up on this server yet.`);
        return;
      }
      setBusyProvider(providerId);
      try {
        const res = await fetch('/api/auth/sign-in/social', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            provider: providerId,
            callbackURL: '/?auth=success',
            errorCallbackURL: '/?auth=error',
          }),
        });
        const data = await readJsonSafe(res);
        if (!res.ok) {
          const raw = typeof data.message === 'string' ? data.message : '';
          if (res.status === 404 || /provider not found/i.test(raw)) {
            setActionError(`${provider?.name ?? 'This'} sign-in is not set up on this server yet.`);
          } else {
            setActionError(raw || 'Sign-in could not start. Please try again.');
          }
          setBusyProvider(null);
          return;
        }
        if (typeof data.url === 'string' && data.url.startsWith('https://')) {
          window.location.assign(data.url);
          return;
        }
        setActionError('The sign-in provider did not return a login link. Please try again.');
        setBusyProvider(null);
      } catch {
        setServerAvailable(false);
        setActionError('The account server is not reachable. Check your connection and try again.');
        setBusyProvider(null);
      }
    },
    [providers],
  );

  const signOut = useCallback(async () => {
    setActionError('');
    setSigningOut(true);
    try {
      const res = await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: '{}',
      });
      if (!res.ok) {
        const data = await readJsonSafe(res);
        throw new Error(typeof data.message === 'string' ? data.message : 'Sign out failed.');
      }
      syncSeqRef.current += 1;
      hydratedUserRef.current = null;
      lastUploadedRef.current = '';
      skipUploadRef.current = false;
      setUser(null);
      setLinkedProviders([]);
      setSyncState('idle');
      setSyncError('');
      setLastSyncedAt(null);
      setNotice({
        kind: 'signedout',
        message: 'You are signed out. Your progress stays on this device.',
      });
      void refreshBilling();
    } catch (err) {
      setActionError(err instanceof Error && err.message ? err.message : 'Sign out failed. Please try again.');
    } finally {
      setSigningOut(false);
    }
  }, [refreshBilling]);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      serverAvailable,
      providers,
      anyConfigured: providers.some((provider) => provider.configured),
      user,
      linkedProviders,
      syncState,
      lastSyncedAt,
      syncError,
      actionError,
      clearActionError: () => setActionError(''),
      busyProvider,
      signingOut,
      notice,
      dismissNotice: () => setNotice(null),
      refresh,
      signIn,
      signOut,
      syncNow,
    }),
    [
      loading,
      serverAvailable,
      providers,
      user,
      linkedProviders,
      syncState,
      lastSyncedAt,
      syncError,
      actionError,
      busyProvider,
      signingOut,
      notice,
      refresh,
      signIn,
      signOut,
      syncNow,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
