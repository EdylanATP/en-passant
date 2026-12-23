import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { importPKCS8, SignJWT } from 'jose';

type AuthEnv = Record<string, string | undefined>;

export type AuthProviderId = 'google' | 'apple' | 'github' | 'discord' | 'microsoft';

export interface AuthProviderStatus {
  id: AuthProviderId;
  name: string;
  configured: boolean;
  envKeys: string[];
  callbackUrl: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  createdAt: string;
}

const PROVIDER_NAMES: Record<AuthProviderId, string> = {
  google: 'Google',
  apple: 'Apple',
  github: 'GitHub',
  discord: 'Discord',
  microsoft: 'Microsoft',
};

const PROVIDER_ENV_KEYS: Record<AuthProviderId, string[]> = {
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  apple: ['APPLE_CLIENT_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'],
  github: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
  discord: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET'],
  microsoft: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
};

const PROVIDER_ORDER: AuthProviderId[] = ['google', 'apple', 'github', 'discord', 'microsoft'];

function value(env: AuthEnv, key: string): string {
  return env[key]?.trim() ?? '';
}

function applePrivateKey(env: AuthEnv): string {
  // Keys pasted into .env often contain literal "\n" sequences.
  return value(env, 'APPLE_PRIVATE_KEY').replace(/\\n/g, '\n');
}

export function isProviderConfigured(id: AuthProviderId, env: AuthEnv): boolean {
  if (id === 'google') {
    return Boolean(value(env, 'GOOGLE_CLIENT_ID') && value(env, 'GOOGLE_CLIENT_SECRET'));
  }
  if (id === 'github') {
    return Boolean(value(env, 'GITHUB_CLIENT_ID') && value(env, 'GITHUB_CLIENT_SECRET'));
  }
  if (id === 'discord') {
    return Boolean(value(env, 'DISCORD_CLIENT_ID') && value(env, 'DISCORD_CLIENT_SECRET'));
  }
  if (id === 'microsoft') {
    return Boolean(value(env, 'MICROSOFT_CLIENT_ID') && value(env, 'MICROSOFT_CLIENT_SECRET'));
  }
  const clientId = value(env, 'APPLE_CLIENT_ID');
  if (!clientId) return false;
  if (value(env, 'APPLE_CLIENT_SECRET')) return true;
  return Boolean(value(env, 'APPLE_TEAM_ID') && value(env, 'APPLE_KEY_ID') && applePrivateKey(env));
}

export function providerStatuses(env: AuthEnv, appUrl: string): AuthProviderStatus[] {
  return PROVIDER_ORDER.map((id) => ({
    id,
    name: PROVIDER_NAMES[id],
    configured: isProviderConfigured(id, env),
    envKeys: PROVIDER_ENV_KEYS[id],
    callbackUrl: `${appUrl}/api/auth/callback/${id}`,
  }));
}

/** Apple needs a short-lived ES256 JWT instead of a shared client secret. */
async function appleClientSecret(env: AuthEnv): Promise<string> {
  const explicit = value(env, 'APPLE_CLIENT_SECRET');
  if (explicit) return explicit;
  const clientId = value(env, 'APPLE_CLIENT_ID');
  const teamId = value(env, 'APPLE_TEAM_ID');
  const keyId = value(env, 'APPLE_KEY_ID');
  const privateKey = applePrivateKey(env);
  const key = await importPKCS8(privateKey, 'ES256');
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt(now)
    .setExpirationTime(now + 180 * 24 * 60 * 60)
    .sign(key);
}

type SocialProvidersConfig = NonNullable<BetterAuthOptions['socialProviders']>;

function buildSocialProviders(env: AuthEnv): SocialProvidersConfig {
  const providers: SocialProvidersConfig = {};
  if (isProviderConfigured('google', env)) {
    providers.google = {
      clientId: value(env, 'GOOGLE_CLIENT_ID'),
      clientSecret: value(env, 'GOOGLE_CLIENT_SECRET'),
    };
  }
  if (isProviderConfigured('apple', env)) {
    providers.apple = async () => ({
      clientId: value(env, 'APPLE_CLIENT_ID'),
      clientSecret: await appleClientSecret(env),
    });
  }
  if (isProviderConfigured('github', env)) {
    providers.github = {
      clientId: value(env, 'GITHUB_CLIENT_ID'),
      clientSecret: value(env, 'GITHUB_CLIENT_SECRET'),
    };
  }
  if (isProviderConfigured('discord', env)) {
    providers.discord = {
      clientId: value(env, 'DISCORD_CLIENT_ID'),
      clientSecret: value(env, 'DISCORD_CLIENT_SECRET'),
    };
  }
  if (isProviderConfigured('microsoft', env)) {
    providers.microsoft = {
      clientId: value(env, 'MICROSOFT_CLIENT_ID'),
      clientSecret: value(env, 'MICROSOFT_CLIENT_SECRET'),
      tenantId: value(env, 'MICROSOFT_TENANT_ID') || 'common',
    };
  }
  return providers;
}

export interface AuthLayerOptions {
  dbPath: string;
  env: AuthEnv;
  appUrl: string;
  secret: string;
}

export function createAuthLayer(options: AuthLayerOptions) {
  const { dbPath, env, appUrl, secret } = options;
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath, { create: true });
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA busy_timeout = 5000;');

  const socialProviders = buildSocialProviders(env);
  const appleEnabled = isProviderConfigured('apple', env);
  const trustedOrigins = [appUrl, ...(appleEnabled ? ['https://appleid.apple.com'] : [])];

  const auth = betterAuth({
    baseURL: appUrl,
    basePath: '/api/auth',
    secret,
    database: db,
    trustedOrigins,
    socialProviders,
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['google', 'apple', 'github', 'discord', 'microsoft'],
        updateUserInfoOnLink: true,
      },
    },
  });

  let readyPromise: Promise<void> | null = null;

  /** Create or update the tables Better Auth needs. Runs once per server process. */
  function ready(): Promise<void> {
    if (!readyPromise) {
      readyPromise = (async () => {
        const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
        if (toBeCreated.length > 0 || toBeAdded.length > 0) {
          await runMigrations();
        }
      })().catch((err) => {
        readyPromise = null;
        throw err;
      });
    }
    return readyPromise;
  }

  async function getSessionUser(headers: Headers): Promise<AuthUser | null> {
    await ready();
    let session: Awaited<ReturnType<typeof auth.api.getSession>>;
    try {
      session = await auth.api.getSession({ headers });
    } catch {
      // A stale or corrupt cookie must never break the page.
      return null;
    }
    if (!session?.user) return null;
    const user = session.user;
    return {
      id: user.id,
      name: user.name || 'Player',
      email: user.email || '',
      image: user.image ?? null,
      createdAt:
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : typeof user.createdAt === 'string'
            ? user.createdAt
            : '',
    };
  }

  function linkedProviders(userId: string): string[] {
    // Prepare lazily: the account table is created by the migration, not at construction.
    const rows = db.query('SELECT DISTINCT providerId FROM account WHERE userId = ?1').all(userId) as {
      providerId: string;
    }[];
    return rows.map((row) => row.providerId);
  }

  function close(): void {
    try {
      db.close();
    } catch {
      // Already closed.
    }
  }

  return {
    auth,
    db,
    ready,
    getSessionUser,
    linkedProviders,
    providers: providerStatuses(env, appUrl),
    close,
  };
}

export type AuthLayer = ReturnType<typeof createAuthLayer>;
