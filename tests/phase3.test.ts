import { afterAll, describe, expect, test } from 'bun:test';
import Stripe from 'stripe';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, isSubscriptionActive } from '../server/db';
import {
  PLAN_CATALOG,
  normalizePlan,
  normalizeStripeSubscription,
  parseCookies,
  priceIdForPlan,
  readOrCreateUid,
  resolveCookieSecret,
  signUidToken,
  verifyUidToken,
} from '../server/billing';
import { createApp } from '../server/index';
import {
  FREE_REVIEWS_PER_DAY,
  parseReviewUsage,
  reviewsRemaining,
} from '../src/lib/reviewQuota';

const APP_URL = 'http://127.0.0.1:4173';
const tempDirs: string[] = [];

function makeDist(): string {
  const dir = mkdtempSync(join(tmpdir(), 'enpassant-dist-'));
  tempDirs.push(dir);
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>En Passant</title>');
  writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log("test");');
  writeFileSync(join(dir, 'sw.js'), 'self.addEventListener("fetch", () => {});');
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function cookiePair(res: Response): string {
  const header = res.headers.get('set-cookie') ?? '';
  return header.split(';')[0] ?? '';
}

describe('guest cookie signing', () => {
  test('round-trips a signed uid and rejects tampering', () => {
    const secret = 'test-secret-that-is-long-enough';
    const uid = '11111111-2222-4333-8444-555555555555';
    const token = signUidToken(uid, secret);
    expect(verifyUidToken(token, secret)).toBe(uid);
    expect(verifyUidToken(token, 'another-secret-that-is-long')).toBeNull();
    expect(verifyUidToken(`${uid}.${'0'.repeat(64)}`, secret)).toBeNull();
    expect(verifyUidToken('not-a-token', secret)).toBeNull();
    expect(verifyUidToken(token.replace(uid, '../../etc/passwd'), secret)).toBeNull();
  });

  test('reuses a valid cookie and creates a new signed cookie when missing', () => {
    const secret = 'unit-test-secret';
    const first = readOrCreateUid(null, secret);
    expect(first.setCookie).toContain('ep_uid=');
    expect(first.setCookie).toContain('HttpOnly');
    expect(first.setCookie).toContain('SameSite=Lax');
    const token = decodeURIComponent(first.setCookie!.split(';')[0].split('=')[1]);
    const second = readOrCreateUid(`other=1; ep_uid=${encodeURIComponent(token)}`, secret);
    expect(second.uid).toBe(first.uid);
    expect(second.setCookie).toBeNull();
    const fresh = readOrCreateUid(null, secret);
    expect(fresh.uid).not.toBe(first.uid);
  });

  test('parses cookies and persists a generated secret in the database', () => {
    expect(parseCookies('a=1; b=hello%20world; broken')).toEqual({ a: '1', b: 'hello world' });
    const store = createStore(':memory:');
    const a = resolveCookieSecret(store);
    const b = resolveCookieSecret(store);
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(b).toBe(a);
    expect(resolveCookieSecret(store, 'x'.repeat(20))).toBe('x'.repeat(20));
    store.close();
  });
});

describe('entitlement rules', () => {
  test('active subscriptions map to Pro, ended or canceled ones map to Free', () => {
    const store = createStore(':memory:');
    const uid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    expect(store.entitlementFor(uid).plan).toBe('free');

    const future = Math.floor(Date.now() / 1000) + 3600;
    store.upsertSubscription({
      userId: uid,
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      status: 'active',
      plan: 'monthly',
      priceId: 'price_1',
      currentPeriodEnd: future,
      cancelAtPeriodEnd: true,
    });
    const active = store.entitlementFor(uid);
    expect(active.plan).toBe('pro');
    expect(active.active).toBe(true);
    expect(active.cancelAtPeriodEnd).toBe(true);

    const past = Math.floor(Date.now() / 1000) - 60;
    store.upsertSubscription({
      userId: uid,
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      status: 'active',
      plan: 'monthly',
      priceId: 'price_1',
      currentPeriodEnd: past,
      cancelAtPeriodEnd: false,
    });
    expect(store.entitlementFor(uid).plan).toBe('free');

    store.upsertSubscription({
      userId: uid,
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      status: 'canceled',
      plan: 'monthly',
      priceId: 'price_1',
      currentPeriodEnd: future,
      cancelAtPeriodEnd: false,
    });
    expect(store.entitlementFor(uid).plan).toBe('free');
    expect(isSubscriptionActive('active', future)).toBe(true);
    expect(isSubscriptionActive('past_due', future)).toBe(false);
    expect(isSubscriptionActive('trialing', null)).toBe(true);
    store.close();
  });

  test('normalizes Stripe subscription shapes across API versions', () => {
    const legacy = normalizeStripeSubscription({
      id: 'sub_a',
      customer: 'cus_a',
      status: 'active',
      metadata: { userId: 'u1', plan: 'yearly' },
      current_period_end: 2_000_000_000,
      cancel_at_period_end: false,
      items: { data: [{ price: { id: 'price_a', recurring: { interval: 'year' } } }] },
    });
    expect(legacy).toMatchObject({
      userId: 'u1',
      customerId: 'cus_a',
      subscriptionId: 'sub_a',
      status: 'active',
      plan: 'yearly',
      priceId: 'price_a',
      currentPeriodEnd: 2_000_000_000,
    });

    const itemized = normalizeStripeSubscription({
      id: 'sub_b',
      customer: { id: 'cus_b' },
      status: 'trialing',
      metadata: null,
      items: {
        data: [
          { price: { id: 'price_b', recurring: { interval: 'month' } } },
          { current_period_end: 1_900_000_000 },
          { current_period_end: 1_950_000_000 },
        ],
      },
    });
    expect(itemized.customerId).toBe('cus_b');
    expect(itemized.plan).toBe('monthly');
    expect(itemized.currentPeriodEnd).toBe(1_950_000_000);
    expect(itemized.userId).toBeNull();
  });

  test('plan catalog, normalization and price env mapping', () => {
    expect(PLAN_CATALOG.map((plan) => plan.id)).toEqual(['monthly', 'yearly']);
    expect(normalizePlan('yearly')).toBe('yearly');
    expect(normalizePlan('gold')).toBe('monthly');
    expect(priceIdForPlan('monthly', { STRIPE_PRICE_ID_MONTHLY: 'price_m' })).toBe('price_m');
    expect(priceIdForPlan('monthly', { STRIPE_PRICE_ID: 'price_alias' })).toBe('price_alias');
    expect(priceIdForPlan('yearly', { STRIPE_PRICE_ID_YEARLY: 'price_y' })).toBe('price_y');
    expect(priceIdForPlan('yearly', {})).toBeNull();
  });
});

describe('review quota (free plan)', () => {
  test('resets on a new day and stops at the daily limit', () => {
    const today = '2026-12-23';
    expect(parseReviewUsage(null, today)).toEqual({ date: today, count: 0 });
    expect(parseReviewUsage('not json', today)).toEqual({ date: today, count: 0 });
    expect(parseReviewUsage(JSON.stringify({ date: '2026-12-22', count: 3 }), today)).toEqual({
      date: today,
      count: 0,
    });
    expect(parseReviewUsage(JSON.stringify({ date: today, count: -5 }), today)).toEqual({
      date: today,
      count: 0,
    });
    const usage = parseReviewUsage(JSON.stringify({ date: today, count: FREE_REVIEWS_PER_DAY }), today);
    expect(reviewsRemaining(usage)).toBe(0);
    expect(reviewsRemaining(parseReviewUsage(JSON.stringify({ date: today, count: 1 }), today))).toBe(2);
  });
});

describe('HTTP app (no Stripe keys)', () => {
  test('serves static files, SPA fallback, JSON API and blocks traversal', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({
      store,
      distDir,
      env: { APP_URL, STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' },
    });

    const root = await app.fetch(new Request(`${APP_URL}/`));
    expect(root.status).toBe(200);
    expect(root.headers.get('content-type')).toContain('text/html');

    const asset = await app.fetch(new Request(`${APP_URL}/assets/app-abc123.js`));
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain('javascript');
    expect(asset.headers.get('cache-control')).toContain('immutable');

    const sw = await app.fetch(new Request(`${APP_URL}/sw.js`));
    expect(sw.headers.get('cache-control')).toBe('no-cache');

    const spa = await app.fetch(
      new Request(`${APP_URL}/some/route`, { headers: { Accept: 'text/html' } }),
    );
    expect(spa.status).toBe(200);
    expect(await spa.text()).toContain('En Passant');

    const traversal = await app.fetch(new Request(`${APP_URL}/..%2f..%2fpackage.json`));
    expect([403, 404]).toContain(traversal.status);

    const missingApi = await app.fetch(new Request(`${APP_URL}/api/nope`));
    expect(missingApi.status).toBe(404);
    expect((await missingApi.json()) as { error: string }).toEqual({ error: 'not_found' });

    const badMethod = await app.fetch(new Request(`${APP_URL}/api/health`, { method: 'POST' }));
    expect(badMethod.status).toBe(404);
    store.close();
  });

  test('reports health and billing config without secrets', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({
      store,
      distDir,
      env: { APP_URL, STRIPE_SECRET_KEY: '', NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_public' },
    });
    const health = await app.fetch(new Request(`${APP_URL}/api/health`));
    const healthData = (await health.json()) as Record<string, unknown>;
    expect(healthData.ok).toBe(true);
    expect(healthData.db).toBe('ok');
    expect(healthData.stripeConfigured).toBe(false);

    const configRes = await app.fetch(new Request(`${APP_URL}/api/billing/config`));
    const configText = await configRes.text();
    const configData = JSON.parse(configText) as {
      configured: boolean;
      publishableKey: string;
      plans: { id: string; amount: number }[];
    };
    expect(configData.configured).toBe(false);
    expect(configData.publishableKey).toBe('pk_test_public');
    expect(configData.plans.map((plan) => plan.id)).toEqual(['monthly', 'yearly']);
    expect(configText).not.toContain('STRIPE_SECRET_KEY');
    store.close();
  });

  test('issues a guest cookie and returns clean 503 errors when Stripe is not configured', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({
      store,
      distDir,
      env: { APP_URL, STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' },
    });

    const entRes = await app.fetch(new Request(`${APP_URL}/api/billing/entitlement`));
    expect(entRes.status).toBe(200);
    expect(entRes.headers.get('set-cookie')).toContain('HttpOnly');
    const cookie = cookiePair(entRes);
    const ent = (await entRes.json()) as { entitlement: { plan: string; active: boolean } };
    expect(ent.entitlement.plan).toBe('free');
    expect(ent.entitlement.active).toBe(false);

    const checkout = await app.fetch(
      new Request(`${APP_URL}/api/billing/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ plan: 'monthly' }),
      }),
    );
    expect(checkout.status).toBe(503);
    const checkoutData = (await checkout.json()) as { error: string; message: string };
    expect(checkoutData.error).toBe('billing_not_configured');
    expect(checkoutData.message).toContain('STRIPE_SECRET_KEY');

    const portal = await app.fetch(
      new Request(`${APP_URL}/api/billing/portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: '{}',
      }),
    );
    expect(portal.status).toBe(503);

    const badJson = await app.fetch(
      new Request(`${APP_URL}/api/billing/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not-json',
      }),
    );
    expect(badJson.status).toBe(400);

    const badOrigin = await app.fetch(
      new Request(`${APP_URL}/api/billing/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
        body: JSON.stringify({ plan: 'monthly' }),
      }),
    );
    expect(badOrigin.status).toBe(403);

    const webhook = await app.fetch(
      new Request(`${APP_URL}/api/stripe/webhook`, { method: 'POST', body: '{}' }),
    );
    expect(webhook.status).toBe(503);

    const analytics = await app.fetch(
      new Request(`${APP_URL}/api/analytics/collect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'page_view', path: '/#/play' }),
      }),
    );
    expect(analytics.status).toBe(202);
    store.close();
  });
});

describe('Stripe webhook and entitlement flow (signed test events)', () => {
  const WEBHOOK_SECRET = 'whsec_test_secret_for_unit_tests';
  const dummyStripeKey = 'sk_test_dummy_key_for_signature_only';

  async function signedRequest(event: Record<string, unknown>, secret = WEBHOOK_SECRET): Promise<Request> {
    const payload = JSON.stringify(event);
    const signer = new Stripe(dummyStripeKey);
    const signature = await signer.webhooks.generateTestHeaderStringAsync({ payload, secret });
    return new Request(`${APP_URL}/api/stripe/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': signature },
      body: payload,
    });
  }

  function subscriptionEvent(
    id: string,
    type: string,
    userId: string,
    status: string,
    periodEnd: number,
  ): Record<string, unknown> {
    return {
      id,
      object: 'event',
      api_version: '2025-01-01',
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      pending_webhooks: 1,
      request: { id: null, idempotency_key: null },
      type,
      data: {
        object: {
          id: 'sub_test_123',
          object: 'subscription',
          customer: 'cus_test_123',
          status,
          metadata: { userId, plan: 'monthly' },
          cancel_at_period_end: false,
          current_period_end: periodEnd,
          items: {
            data: [
              {
                current_period_end: periodEnd,
                price: { id: 'price_test_monthly', recurring: { interval: 'month' } },
              },
            ],
          },
        },
      },
    };
  }

  test('verifies signatures, updates the database and unlocks Pro', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({
      store,
      distDir,
      env: {
        APP_URL,
        STRIPE_SECRET_KEY: dummyStripeKey,
        STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      },
    });

    const first = await app.fetch(new Request(`${APP_URL}/api/billing/entitlement`));
    const cookie = cookiePair(first);
    const entData = (await first.json()) as { entitlement: { plan: string } };
    expect(entData.entitlement.plan).toBe('free');
    // Find the uid the server created from the Set-Cookie header.
    const rawHeader = first.headers.get('set-cookie') ?? '';
    const token = decodeURIComponent(rawHeader.split(';')[0].split('=')[1]);
    const uid = token.split('.')[0];

    const future = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    const created = await app.fetch(
      await signedRequest(subscriptionEvent('evt_created_1', 'customer.subscription.created', uid, 'active', future)),
    );
    expect(created.status).toBe(200);
    expect(((await created.json()) as { received: boolean }).received).toBe(true);

    const entAfter = await app.fetch(
      new Request(`${APP_URL}/api/billing/entitlement`, { headers: { cookie } }),
    );
    const entAfterData = (await entAfter.json()) as {
      entitlement: { plan: string; active: boolean; currentPeriodEnd: number };
    };
    expect(entAfterData.entitlement.plan).toBe('pro');
    expect(entAfterData.entitlement.active).toBe(true);
    expect(entAfterData.entitlement.currentPeriodEnd).toBe(future);

    // Duplicate event is accepted but not reprocessed.
    const duplicate = await app.fetch(
      await signedRequest(subscriptionEvent('evt_created_1', 'customer.subscription.created', uid, 'active', future)),
    );
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { duplicate: boolean }).duplicate).toBe(true);

    // Bad signature is rejected.
    const bad = await app.fetch(
      await signedRequest(
        subscriptionEvent('evt_bad_1', 'customer.subscription.updated', uid, 'canceled', future),
        'whsec_wrong_secret',
      ),
    );
    expect(bad.status).toBe(400);

    // Canceled subscription removes Pro.
    const canceled = await app.fetch(
      await signedRequest(subscriptionEvent('evt_deleted_1', 'customer.subscription.deleted', uid, 'canceled', future)),
    );
    expect(canceled.status).toBe(200);
    const entFinal = await app.fetch(
      new Request(`${APP_URL}/api/billing/entitlement`, { headers: { cookie } }),
    );
    const entFinalData = (await entFinal.json()) as { entitlement: { plan: string; active: boolean; status: string } };
    expect(entFinalData.entitlement.plan).toBe('free');
    expect(entFinalData.entitlement.active).toBe(false);
    expect(entFinalData.entitlement.status).toBe('canceled');
    store.close();
  });
});
