import { afterEach, describe, expect, test } from 'bun:test';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { createStore } from '../server/db';
import { createApp } from '../server/index';
import { isProviderConfigured, providerStatuses } from '../server/auth';
import { signUidToken } from '../server/billing';
import {
  looksLikeProfile,
  profileActivityScore,
  shouldAdoptCloudProfile,
} from '../src/lib/cloudProfile';

const APP_URL = 'http://127.0.0.1:4173';
const COOKIE_SECRET = 'test-cookie-secret-0123456789abcdef0123456789abcdef';

const openApps: ReturnType<typeof createApp>[] = [];

afterEach(() => {
  while (openApps.length > 0) openApps.pop()?.close();
});

function makeApp(options: Parameters<typeof createApp>[0]) {
  const app = createApp(options);
  openApps.push(app);
  return app;
}

function setCookieHeader(res: Response): string {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie().join(' | ');
  return res.headers.get('set-cookie') ?? '';
}

interface TestAuth {
  $context: Promise<{
    internalAdapter: {
      createUser(input: {
        name: string;
        email: string;
        emailVerified: boolean;
        image?: string | null;
      }): Promise<{ id: string }>;
      createSession(userId: string, dontRemember?: boolean): Promise<{ token: string }>;
    };
  }>;
}

async function createIdentity(
  app: ReturnType<typeof createApp>,
  name: string,
  email: string,
  image: string | null = null,
): Promise<{ userId: string; cookie: string }> {
  // Any auth route runs the schema migration before we use the internal adapter.
  await app.fetch(new Request(`${APP_URL}/api/auth/get-session`));
  const ctx = await (app.auth as unknown as TestAuth).$context;
  const user = await ctx.internalAdapter.createUser({ name, email, emailVerified: true, image });
  const session = await ctx.internalAdapter.createSession(user.id, false);
  const signature = createHmac('sha256', COOKIE_SECRET).update(session.token).digest('base64');
  const cookie = `better-auth.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
  return { userId: user.id, cookie };
}

function socialRequest(provider: string): Request {
  return new Request(`${APP_URL}/api/auth/sign-in/social`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP_URL },
    body: JSON.stringify({
      provider,
      callbackURL: '/?auth=success',
      errorCallbackURL: '/?auth=error',
    }),
  });
}

describe('social provider configuration', () => {
  test('providers stay off until both keys are set', () => {
    expect(isProviderConfigured('google', {})).toBe(false);
    expect(isProviderConfigured('google', { GOOGLE_CLIENT_ID: 'id' })).toBe(false);
    expect(
      isProviderConfigured('google', { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }),
    ).toBe(true);

    expect(
      isProviderConfigured('github', { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' }),
    ).toBe(true);
    expect(
      isProviderConfigured('discord', { DISCORD_CLIENT_ID: 'id', DISCORD_CLIENT_SECRET: 'secret' }),
    ).toBe(true);
    expect(
      isProviderConfigured('microsoft', {
        MICROSOFT_CLIENT_ID: 'id',
        MICROSOFT_CLIENT_SECRET: 'secret',
      }),
    ).toBe(true);
    expect(isProviderConfigured('discord', { DISCORD_CLIENT_ID: 'id' })).toBe(false);
  });

  test('Apple accepts a key set or a pre-generated client secret', () => {
    expect(
      isProviderConfigured('apple', {
        APPLE_CLIENT_ID: 'app.enpassant.web',
        APPLE_TEAM_ID: 'TEAM123456',
        APPLE_KEY_ID: 'KEY1234567',
        APPLE_PRIVATE_KEY: 'line1\\nline2',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('apple', {
        APPLE_CLIENT_ID: 'app.enpassant.web',
        APPLE_CLIENT_SECRET: 'jwt-token',
      }),
    ).toBe(true);
    expect(isProviderConfigured('apple', { APPLE_CLIENT_ID: 'app.enpassant.web' })).toBe(false);
    expect(
      isProviderConfigured('apple', {
        APPLE_TEAM_ID: 'TEAM123456',
        APPLE_KEY_ID: 'KEY1234567',
        APPLE_PRIVATE_KEY: 'key',
      }),
    ).toBe(false);
  });

  test('statuses list all five providers with callback URLs', () => {
    const statuses = providerStatuses(
      { GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' },
      APP_URL,
    );
    expect(statuses.map((item) => item.id)).toEqual([
      'google',
      'apple',
      'github',
      'discord',
      'microsoft',
    ]);
    expect(statuses.map((item) => item.name)).toEqual([
      'Google',
      'Apple',
      'GitHub',
      'Discord',
      'Microsoft',
    ]);
    const google = statuses.find((item) => item.id === 'google');
    expect(google?.configured).toBe(true);
    expect(google?.callbackUrl).toBe(`${APP_URL}/api/auth/callback/google`);
    expect(google?.envKeys).toContain('GOOGLE_CLIENT_ID');
    expect(statuses.find((item) => item.id === 'apple')?.configured).toBe(false);
    expect(statuses.find((item) => item.id === 'apple')?.callbackUrl).toBe(
      `${APP_URL}/api/auth/callback/apple`,
    );
  });
});

describe('cloud profile rules', () => {
  test('looksLikeProfile rejects empty or unrelated values', () => {
    expect(looksLikeProfile(null)).toBe(false);
    expect(looksLikeProfile([])).toBe(false);
    expect(looksLikeProfile({ name: 'Ada' })).toBe(false);
    expect(looksLikeProfile({ rating: 1200 })).toBe(false);
    expect(looksLikeProfile({ name: 'Ada', rating: 1200 })).toBe(true);
    expect(looksLikeProfile({ name: 'Ada', settings: { theme: 'light' } })).toBe(true);
    expect(looksLikeProfile({ name: 'Ada', skills: { tactics: 60 } })).toBe(true);
  });

  test('activity score grows with practice and rejects invalid profiles', () => {
    expect(profileActivityScore(null)).toBe(-1);
    const quiet = { name: 'Ada', rating: 1200, xp: 10 };
    const busy = {
      name: 'Ada',
      rating: 1200,
      xp: 10,
      games: [{}, {}],
      solvedPuzzleIds: ['p1', 'p2', 'p3'],
      analyses: [{}],
      openingProgress: { italian: 12 },
    };
    expect(profileActivityScore(busy)).toBeGreaterThan(profileActivityScore(quiet));
    expect(profileActivityScore(quiet)).toBe(10);
  });

  test('cloud copy is adopted only when it has more activity', () => {
    const local = { name: 'Local', rating: 1200, xp: 40, games: [{}, {}] };
    const emptyCloud = { name: 'Cloud', rating: 1200, xp: 0 };
    const busyCloud = { name: 'Cloud', rating: 1200, xp: 40, games: [{}, {}, {}, {}] };
    expect(shouldAdoptCloudProfile(local, null)).toBe(false);
    expect(shouldAdoptCloudProfile(local, { name: 'Cloud' })).toBe(false);
    expect(shouldAdoptCloudProfile(local, emptyCloud)).toBe(false);
    expect(shouldAdoptCloudProfile(local, busyCloud)).toBe(true);
    expect(shouldAdoptCloudProfile(busyCloud, local)).toBe(false);
    expect(shouldAdoptCloudProfile(local, local)).toBe(false);
  });
});

describe('account API and sessions', () => {
  test('lists providers and hides private profile data when signed out', async () => {
    const store = createStore(':memory:');
    const app = makeApp({
      store,
      env: {
        APP_URL,
        COOKIE_SECRET,
        GOOGLE_CLIENT_ID: 'google-id',
        GOOGLE_CLIENT_SECRET: 'google-secret',
        GITHUB_CLIENT_ID: 'github-id',
        GITHUB_CLIENT_SECRET: 'github-secret',
      },
    });

    const providersRes = await app.fetch(new Request(`${APP_URL}/api/account/providers`));
    expect(providersRes.status).toBe(200);
    const providersBody = (await providersRes.json()) as {
      anyConfigured: boolean;
      providers: { id: string; configured: boolean; callbackUrl: string; envKeys: string[] }[];
    };
    expect(providersBody.anyConfigured).toBe(true);
    expect(providersBody.providers.map((item) => item.id)).toEqual([
      'google',
      'apple',
      'github',
      'discord',
      'microsoft',
    ]);
    expect(providersBody.providers.filter((item) => item.configured).map((item) => item.id)).toEqual([
      'google',
      'github',
    ]);
    expect(
      providersBody.providers.find((item) => item.id === 'google')?.envKeys,
    ).toEqual(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']);

    const meRes = await app.fetch(new Request(`${APP_URL}/api/account/me`));
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toEqual({ user: null, linkedProviders: [] });

    const profileGet = await app.fetch(new Request(`${APP_URL}/api/account/profile`));
    expect(profileGet.status).toBe(401);
    const profilePut = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: APP_URL },
        body: JSON.stringify({ profile: { name: 'Guest', rating: 1200 } }),
      }),
    );
    expect(profilePut.status).toBe(401);

    const healthRes = await app.fetch(new Request(`${APP_URL}/api/health`));
    const health = (await healthRes.json()) as { authProviders: string[] };
    expect(health.authProviders).toEqual(['google', 'github']);
  });

  test('social sign-in returns the provider URL with state protection', async () => {
    const store = createStore(':memory:');
    const app = makeApp({
      store,
      env: {
        APP_URL,
        COOKIE_SECRET,
        GOOGLE_CLIENT_ID: 'google-id',
        GOOGLE_CLIENT_SECRET: 'google-secret',
      },
    });

    const start = await app.fetch(socialRequest('google'));
    expect(start.status).toBe(200);
    const started = (await start.json()) as { url: string };
    const authorize = new URL(started.url);
    expect(authorize.origin).toBe('https://accounts.google.com');
    expect(authorize.searchParams.get('client_id')).toBe('google-id');
    expect(authorize.searchParams.get('redirect_uri')).toBe(
      `${APP_URL}/api/auth/callback/google`,
    );
    expect(authorize.searchParams.get('state')).toBeTruthy();
    expect(authorize.searchParams.get('code_challenge')).toBeTruthy();
    expect(setCookieHeader(start)).toContain('better-auth.state=');

    const missing = await app.fetch(socialRequest('discord'));
    expect([400, 404]).toContain(missing.status);
  });

  test('Apple sign-in builds a client secret from the .p8 key', async () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const pem = privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString()
      .replace(/\n/g, '\\n');
    const app = makeApp({
      store: createStore(':memory:'),
      env: {
        APP_URL,
        COOKIE_SECRET,
        APPLE_CLIENT_ID: 'app.enpassant.web',
        APPLE_TEAM_ID: 'TEAM123456',
        APPLE_KEY_ID: 'KEY1234567',
        APPLE_PRIVATE_KEY: pem,
      },
    });

    const start = await app.fetch(socialRequest('apple'));
    expect(start.status).toBe(200);
    const started = (await start.json()) as { url: string };
    const authorize = new URL(started.url);
    expect(authorize.origin).toBe('https://appleid.apple.com');
    expect(authorize.searchParams.get('client_id')).toBe('app.enpassant.web');
    expect(authorize.searchParams.get('redirect_uri')).toBe(
      `${APP_URL}/api/auth/callback/apple`,
    );
  });

  test('signed-in users can read and write only their own cloud profile', async () => {
    const store = createStore(':memory:');
    const app = makeApp({ store, env: { APP_URL, COOKIE_SECRET } });
    const ada = await createIdentity(app, 'Ada Lovelace', 'ada@example.com', 'https://example.com/ada.png');
    const grace = await createIdentity(app, 'Grace Hopper', 'grace@example.com');

    const meRes = await app.fetch(
      new Request(`${APP_URL}/api/account/me`, { headers: { Cookie: ada.cookie } }),
    );
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as {
      user: { id: string; name: string; email: string; image: string | null };
      linkedProviders: string[];
    };
    expect(me.user).toMatchObject({
      id: ada.userId,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      image: 'https://example.com/ada.png',
    });
    expect(me.linkedProviders).toEqual([]);

    const emptyProfile = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, { headers: { Cookie: ada.cookie } }),
    );
    expect(await emptyProfile.json()).toEqual({ profile: null, updatedAt: null });

    const adaProfile = { name: 'Ada', rating: 1320, xp: 120, settings: { theme: 'light' } };
    const saveRes = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: APP_URL, Cookie: ada.cookie },
        body: JSON.stringify({ profile: adaProfile }),
      }),
    );
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as { ok: boolean; updatedAt: number };
    expect(saved.ok).toBe(true);
    expect(typeof saved.updatedAt).toBe('number');

    const loaded = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, { headers: { Cookie: ada.cookie } }),
    );
    const loadedBody = (await loaded.json()) as { profile: unknown; updatedAt: number };
    expect(loadedBody.profile).toEqual(adaProfile);
    expect(loadedBody.updatedAt).toBe(saved.updatedAt);

    const wrongOrigin = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
          Cookie: ada.cookie,
        },
        body: JSON.stringify({ profile: { name: 'Hijack' } }),
      }),
    );
    expect(wrongOrigin.status).toBe(403);

    const invalid = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: APP_URL, Cookie: ada.cookie },
        body: JSON.stringify({ profile: ['not', 'a', 'profile'] }),
      }),
    );
    expect(invalid.status).toBe(400);

    const tooLarge = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: APP_URL, Cookie: ada.cookie },
        body: JSON.stringify({ profile: { name: 'Ada', pad: 'x'.repeat(2_000_100) } }),
      }),
    );
    expect(tooLarge.status).toBe(413);

    const graceBefore = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, { headers: { Cookie: grace.cookie } }),
    );
    expect(((await graceBefore.json()) as { profile: unknown }).profile).toBeNull();

    const graceSave = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: APP_URL, Cookie: grace.cookie },
        body: JSON.stringify({ profile: { name: 'Grace', rating: 1400, xp: 30 } }),
      }),
    );
    expect(graceSave.status).toBe(200);

    const adaStill = await app.fetch(
      new Request(`${APP_URL}/api/account/profile`, { headers: { Cookie: ada.cookie } }),
    );
    expect(((await adaStill.json()) as { profile: unknown }).profile).toEqual(adaProfile);
  });

  test('sign-out clears the session and the old cookie stops working', async () => {
    const store = createStore(':memory:');
    const app = makeApp({ store, env: { APP_URL, COOKIE_SECRET } });
    const ada = await createIdentity(app, 'Ada Lovelace', 'ada@example.com');

    const out = await app.fetch(
      new Request(`${APP_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: APP_URL,
          Cookie: ada.cookie,
        },
        body: '{}',
      }),
    );
    expect(out.status).toBe(200);
    expect(await out.json()).toEqual({ success: true });
    const cookies = setCookieHeader(out);
    expect(cookies).toContain('better-auth.session_token=');
    expect(cookies).toContain('Max-Age=0');

    const meRes = await app.fetch(
      new Request(`${APP_URL}/api/account/me`, { headers: { Cookie: ada.cookie } }),
    );
    expect(((await meRes.json()) as { user: unknown }).user).toBeNull();
  });
});

describe('guest Pro migration', () => {
  test('moving a guest subscription to a signed-in account unlocks Pro', async () => {
    const store = createStore(':memory:');
    const app = makeApp({
      store,
      env: {
        APP_URL,
        COOKIE_SECRET,
        GOOGLE_CLIENT_ID: 'google-id',
        GOOGLE_CLIENT_SECRET: 'google-secret',
      },
    });
    const guest = '11111111-1111-4111-8111-111111111111';
    const periodEnd = Math.floor(Date.now() / 1000) + 86_400;
    store.setCustomer(guest, 'cus_guest', 'guest@example.com');
    store.upsertSubscription({
      userId: guest,
      customerId: 'cus_guest',
      subscriptionId: 'sub_guest',
      status: 'active',
      plan: 'monthly',
      priceId: null,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
    });
    const guestCookie = `ep_uid=${encodeURIComponent(signUidToken(guest, COOKIE_SECRET))}`;

    const before = await app.fetch(
      new Request(`${APP_URL}/api/billing/entitlement`, { headers: { Cookie: guestCookie } }),
    );
    const beforeBody = (await before.json()) as { entitlement: { pro: boolean } };
    expect(beforeBody.entitlement.pro).toBe(true);

    const ada = await createIdentity(app, 'Ada Lovelace', 'ada@example.com');
    const after = await app.fetch(
      new Request(`${APP_URL}/api/billing/entitlement`, {
        headers: { Cookie: `${guestCookie}; ${ada.cookie}` },
      }),
    );
    expect(after.status).toBe(200);
    const afterBody = (await after.json()) as { entitlement: { pro: boolean; plan: string } };
    expect(afterBody.entitlement.pro).toBe(true);
    expect(afterBody.entitlement.plan).toBe('pro');
    expect(setCookieHeader(after)).not.toContain('ep_uid=');

    expect(store.entitlementFor(ada.userId).active).toBe(true);
    expect(store.getSubscription(ada.userId)?.stripe_customer_id).toBe('cus_guest');
    expect(store.getSubscription(ada.userId)?.stripe_subscription_id).toBe('sub_guest');
    expect(store.getSubscription(guest)).toBeNull();
    expect(store.getUser(ada.userId)?.stripe_customer_id).toBe('cus_guest');
    expect(store.getUser(guest)?.stripe_customer_id).toBeNull();
    expect(store.findUserIdByBilling('sub_guest', 'cus_guest')).toBe(ada.userId);
    expect(store.findUserIdByBilling(null, 'cus_guest')).toBe(ada.userId);

    const accountOnly = await app.fetch(
      new Request(`${APP_URL}/api/billing/entitlement`, { headers: { Cookie: ada.cookie } }),
    );
    const accountOnlyBody = (await accountOnly.json()) as { entitlement: { pro: boolean } };
    expect(accountOnlyBody.entitlement.pro).toBe(true);
  });

  test('an active account subscription is never overwritten by a guest copy', () => {
    const store = createStore(':memory:');
    const future = Math.floor(Date.now() / 1000) + 86_400;
    const guest = '22222222-2222-4222-8222-222222222222';
    store.upsertSubscription({
      userId: guest,
      customerId: 'cus_old_guest',
      subscriptionId: 'sub_old_guest',
      status: 'canceled',
      plan: 'monthly',
      priceId: null,
      currentPeriodEnd: future,
      cancelAtPeriodEnd: true,
    });
    store.upsertSubscription({
      userId: 'account-1',
      customerId: 'cus_account',
      subscriptionId: 'sub_account',
      status: 'active',
      plan: 'yearly',
      priceId: null,
      currentPeriodEnd: future,
      cancelAtPeriodEnd: false,
    });

    expect(store.linkGuestBilling(guest, 'account-1')).toBe(false);
    expect(store.getSubscription('account-1')?.stripe_subscription_id).toBe('sub_account');
    expect(store.getSubscription('account-1')?.plan).toBe('yearly');
    expect(store.getSubscription(guest)?.stripe_subscription_id).toBe('sub_old_guest');
  });
});
