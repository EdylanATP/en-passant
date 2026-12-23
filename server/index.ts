import Stripe from 'stripe';
import { existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { createStore, isSubscriptionActive, type BillingStore } from './db';
import { createAuthLayer } from './auth';
import {
  COOKIE_NAME,
  PLAN_CATALOG,
  normalizePlan,
  normalizeStripeSubscription,
  parseCookies,
  priceIdForPlan,
  publicEntitlement,
  readOrCreateUid,
  resolveCookieSecret,
  verifyUidToken,
  type PlanId,
} from './billing';

type Env = Record<string, string | undefined>;

export interface AppOptions {
  store?: BillingStore;
  env?: Env;
  distDir?: string;
}

interface StripeSubscriptionLike {
  id?: string;
  customer?: string | { id?: string } | null;
  status?: string;
  metadata?: Record<string, string> | null;
  current_period_end?: number | null;
  cancel_at_period_end?: boolean | null;
  items?: {
    data?: {
      current_period_end?: number | null;
      price?: { id?: string | null; recurring?: { interval?: string | null } | null } | null;
    }[];
  } | null;
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://lichess.org https://api.chess.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  'frame-src https://checkout.stripe.com',
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

const PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function idOf(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === 'string' ? id : null;
  }
  return null;
}

function jsonResponse(body: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export function createApp(options: AppOptions = {}) {
  const env = options.env ?? process.env;
  const store = options.store ?? createStore(env.DATABASE_PATH || 'data/enpassant.sqlite');
  const distDir = resolve(options.distDir ?? 'dist');
  const stripeKey = env.STRIPE_SECRET_KEY?.trim() || '';
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const publishableKey = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || '';
  const stripe = stripeKey ? new Stripe(stripeKey) : null;
  const cookieSecret = resolveCookieSecret(store, env.COOKIE_SECRET?.trim());
  const portFromEnv = Number(env.PORT);
  const defaultPort = Number.isFinite(portFromEnv) && portFromEnv > 0 ? portFromEnv : 4173;
  const appUrl = (env.APP_URL?.trim() || `http://127.0.0.1:${defaultPort}`).replace(/\/+$/, '');
  const secureCookies = appUrl.startsWith('https://');
  const stripeConfigured = Boolean(stripe && stripeKey);

  // Auth tables live in the same SQLite file by default. Tests that inject a store
  // get a private in-memory auth database so they never touch the real data file.
  const authDbPath =
    env.AUTH_DATABASE_PATH?.trim() ||
    env.DATABASE_PATH?.trim() ||
    (options.store ? ':memory:' : 'data/enpassant.sqlite');
  const envAuthSecret = env.BETTER_AUTH_SECRET?.trim() || '';
  const authLayer = createAuthLayer({
    dbPath: authDbPath,
    env,
    appUrl,
    secret: envAuthSecret.length >= 32 ? envAuthSecret : cookieSecret,
  });
  const configuredAuthProviders = authLayer.providers
    .filter((provider) => provider.configured)
    .map((provider) => provider.id);
  const PROFILE_MAX_CHARS = 2_000_000;

  const allowedOrigins = new Set<string>();
  try {
    allowedOrigins.add(new URL(appUrl).origin);
  } catch {
    // Ignore malformed APP_URL and fall back to the request origin.
  }

  function sameOrigin(req: Request): boolean {
    const origin = req.headers.get('origin');
    if (!origin) return true;
    try {
      if (allowedOrigins.has(origin)) return true;
      return origin === new URL(req.url).origin;
    } catch {
      return false;
    }
  }

  async function readJson(req: Request): Promise<Record<string, unknown> | null> {
    try {
      const value = (await req.json()) as unknown;
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      return value as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  function stripeErrorMessage(err: unknown): string {
    if (err && typeof err === 'object') {
      const raw = err as { type?: string; message?: string; code?: string };
      if (raw.type === 'StripeAuthenticationError') {
        return 'Stripe rejected the API key. Check that STRIPE_SECRET_KEY is a valid secret key.';
      }
      if (raw.code === 'billing_portal_configuration_missing' || raw.message?.includes('portal')) {
        return 'The Stripe Customer Portal is not configured yet. Activate it in the Stripe Dashboard, then try again.';
      }
      if (raw.type === 'StripeInvalidRequestError' && raw.message) {
        return raw.message;
      }
    }
    return 'Stripe could not complete the request. Please try again in a moment.';
  }

  /** Move Pro billing from the guest browser to the signed-in account. */
  function linkGuestBilling(req: Request, accountId: string): boolean {
    const cookies = parseCookies(req.headers.get('cookie'));
    const guestId = verifyUidToken(cookies[COOKIE_NAME], cookieSecret);
    if (!guestId || guestId === accountId) return false;
    return store.linkGuestBilling(guestId, accountId);
  }

  async function currentEntitlement(req: Request) {
    const user = await authLayer.getSessionUser(req.headers);
    if (user) {
      store.ensureUser(user.id);
      if (user.email) store.setEmail(user.id, user.email);
      linkGuestBilling(req, user.id);
      return { uid: user.id, setCookie: null, cookies: [] as string[], signedIn: true };
    }
    const { uid, setCookie } = readOrCreateUid(req.headers.get('cookie'), cookieSecret, secureCookies);
    store.ensureUser(uid);
    return { uid, setCookie, cookies: setCookie ? [setCookie] : [], signedIn: false };
  }

  async function handleApi(req: Request, url: URL): Promise<Response> {
    const method = req.method.toUpperCase();
    const path = url.pathname;

    // Better Auth owns /api/auth/*: social sign-in, callbacks, sessions and sign-out.
    if (path === '/api/auth' || path.startsWith('/api/auth/')) {
      await authLayer.ready();
      return authLayer.auth.handler(req);
    }

    if (path === '/api/health' && method === 'GET') {
      let dbOk = true;
      try {
        store.getMeta('__health');
      } catch {
        dbOk = false;
      }
      return jsonResponse({
        ok: true,
        db: dbOk ? 'ok' : 'error',
        stripeConfigured,
        webhookConfigured: Boolean(webhookSecret),
        authProviders: configuredAuthProviders,
        time: new Date().toISOString(),
      });
    }

    if (path === '/api/account/providers' && method === 'GET') {
      return jsonResponse({
        providers: authLayer.providers,
        anyConfigured: configuredAuthProviders.length > 0,
      });
    }

    if (path === '/api/account/me' && method === 'GET') {
      const user = await authLayer.getSessionUser(req.headers);
      if (!user) return jsonResponse({ user: null, linkedProviders: [] });
      store.ensureUser(user.id);
      if (user.email) store.setEmail(user.id, user.email);
      linkGuestBilling(req, user.id);
      return jsonResponse({ user, linkedProviders: authLayer.linkedProviders(user.id) });
    }

    if (path === '/api/account/profile') {
      if (method !== 'GET' && method !== 'PUT') {
        return jsonResponse({ error: 'method_not_allowed' }, 405);
      }
      const user = await authLayer.getSessionUser(req.headers);
      if (!user) {
        return jsonResponse(
          { error: 'unauthorized', message: 'Sign in to sync your progress.' },
          401,
        );
      }
      if (method === 'GET') {
        const stored = store.getProfile(user.id);
        return jsonResponse({
          profile: stored?.profile ?? null,
          updatedAt: stored?.updatedAt ?? null,
        });
      }
      if (!sameOrigin(req)) return jsonResponse({ error: 'forbidden_origin' }, 403);
      const body = await readJson(req);
      if (!body || !('profile' in body)) {
        return jsonResponse({ error: 'invalid_profile', message: 'Send a JSON body with a profile.' }, 400);
      }
      const profile = body.profile;
      if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
        return jsonResponse({ error: 'invalid_profile', message: 'The profile must be a JSON object.' }, 400);
      }
      let serialized: string;
      try {
        serialized = JSON.stringify(profile);
      } catch {
        return jsonResponse({ error: 'invalid_profile', message: 'The profile could not be saved.' }, 400);
      }
      if (serialized.length > PROFILE_MAX_CHARS) {
        return jsonResponse(
          { error: 'profile_too_large', message: 'Your progress is too large to sync. Export it instead.' },
          413,
        );
      }
      const updatedAt = store.saveProfile(user.id, profile);
      return jsonResponse({ ok: true, updatedAt });
    }

    if (path === '/api/billing/config' && method === 'GET') {
      return jsonResponse({
        configured: stripeConfigured,
        publishableKey: publishableKey || null,
        portalAvailable: stripeConfigured,
        currency: 'usd',
        plans: PLAN_CATALOG.map((plan) => ({
          id: plan.id,
          name: plan.name,
          amount: plan.amount,
          currency: plan.currency,
          interval: plan.interval,
          blurb: plan.blurb,
          checkoutReady: stripeConfigured,
        })),
      });
    }

    if (path === '/api/billing/entitlement' && method === 'GET') {
      const { uid, cookies } = await currentEntitlement(req);
      return jsonResponse({ entitlement: publicEntitlement(store.entitlementFor(uid)) }, 200, cookies);
    }

    if (path === '/api/billing/checkout') {
      if (method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!sameOrigin(req)) return jsonResponse({ error: 'forbidden_origin' }, 403);
      const body = await readJson(req);
      if (!body) return jsonResponse({ error: 'invalid_json', message: 'Send a JSON body with a plan.' }, 400);
      const plan = normalizePlan(body.plan) as PlanId;
      const { uid, cookies } = await currentEntitlement(req);
      if (!stripe) {
        return jsonResponse(
          {
            error: 'billing_not_configured',
            message:
              'Payments are not connected yet. Add STRIPE_SECRET_KEY on the server to enable Stripe Checkout.',
          },
          503,
          cookies,
        );
      }
      try {
        const user = store.getUser(uid);
        const priceId = priceIdForPlan(plan, env);
        const catalogPlan = PLAN_CATALOG.find((item) => item.id === plan) ?? PLAN_CATALOG[0];
        const lineItem = priceId
          ? { price: priceId, quantity: 1 }
          : {
              price_data: {
                currency: catalogPlan.currency,
                unit_amount: catalogPlan.amount,
                recurring: { interval: catalogPlan.interval },
                product_data: { name: `En Passant Pro (${plan})` },
              },
              quantity: 1,
            };
        const session = await stripe.checkout.sessions.create({
          mode: 'subscription',
          line_items: [lineItem],
          customer: user?.stripe_customer_id || undefined,
          client_reference_id: uid,
          metadata: { userId: uid, plan },
          subscription_data: { metadata: { userId: uid, plan } },
          allow_promotion_codes: true,
          success_url: `${appUrl}/?billing=success#/pricing`,
          cancel_url: `${appUrl}/?billing=cancelled#/pricing`,
        });
        if (!session.url) throw new Error('Stripe did not return a Checkout URL.');
        return jsonResponse({ url: session.url, plan }, 200, cookies);
      } catch (err) {
        console.error('[billing] checkout failed:', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'checkout_failed', message: stripeErrorMessage(err) }, 502, cookies);
      }
    }

    if (path === '/api/billing/portal') {
      if (method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!sameOrigin(req)) return jsonResponse({ error: 'forbidden_origin' }, 403);
      const { uid, cookies } = await currentEntitlement(req);
      if (!stripe) {
        return jsonResponse(
          {
            error: 'billing_not_configured',
            message: 'Payments are not connected yet. Add STRIPE_SECRET_KEY on the server to enable the customer portal.',
          },
          503,
          cookies,
        );
      }
      const user = store.getUser(uid);
      if (!user?.stripe_customer_id) {
        return jsonResponse(
          {
            error: 'no_billing_account',
            message: 'No billing account is linked to this browser yet. Choose a Pro plan first.',
          },
          400,
          cookies,
        );
      }
      try {
        const portal = await stripe.billingPortal.sessions.create({
          customer: user.stripe_customer_id,
          return_url: `${appUrl}/?billing=portal#/pricing`,
        });
        return jsonResponse({ url: portal.url }, 200, cookies);
      } catch (err) {
        console.error('[billing] portal failed:', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'portal_failed', message: stripeErrorMessage(err) }, 502, cookies);
      }
    }

    if (path === '/api/stripe/webhook') {
      if (method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!stripe || !webhookSecret) {
        return jsonResponse({ error: 'webhook_not_configured', message: 'Stripe webhook is not configured.' }, 503);
      }
      const rawBody = await req.text();
      const signature = req.headers.get('stripe-signature');
      let event: Stripe.Event;
      try {
        if (!signature) throw new Error('Missing Stripe-Signature header.');
        // Async verification works in Bun (SubtleCrypto) and in Node.
        event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
      } catch (err) {
        console.error('[webhook] signature check failed:', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'invalid_signature' }, 400);
      }
      if (store.hasProcessedEvent(event.id)) {
        return jsonResponse({ received: true, duplicate: true });
      }
      try {
        await applyStripeEvent(event);
        store.markProcessedEvent(event.id, event.type);
      } catch (err) {
        console.error('[webhook] handler failed:', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'webhook_handler_failed' }, 500);
      }
      return jsonResponse({ received: true });
    }

    if (path === '/api/analytics/collect') {
      if (method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
      if (!sameOrigin(req)) return jsonResponse({ error: 'forbidden_origin' }, 403);
      const body = await readJson(req);
      if (!body) return jsonResponse({ error: 'invalid_json' }, 400);
      const name = typeof body.name === 'string' && /^[a-z0-9_.:-]{1,40}$/i.test(body.name) ? body.name : null;
      const pagePath =
        typeof body.path === 'string' && body.path.startsWith('/') ? body.path.slice(0, 180) : '/';
      if (!name) return jsonResponse({ error: 'invalid_event' }, 400);
      store.addAnalyticsEvent(name, pagePath);
      return jsonResponse({ ok: true }, 202);
    }

    if (path.startsWith('/api/')) {
      return jsonResponse({ error: 'not_found' }, 404);
    }
    return jsonResponse({ error: 'not_found' }, 404);
  }

  async function applyStripeEvent(event: Stripe.Event): Promise<void> {
    if (!stripe) return;

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== 'subscription') return;
      const userId = session.client_reference_id || session.metadata?.userId || null;
      const customerId = idOf(session.customer);
      const subscriptionId = idOf(session.subscription);
      if (!userId) {
        console.warn('[webhook] checkout session has no user id; skipping', session.id);
        return;
      }
      store.ensureUser(userId);
      if (customerId) {
        store.setCustomer(userId, customerId, session.customer_details?.email ?? null);
      }
      if (subscriptionId) {
        const subscription = (await stripe.subscriptions.retrieve(subscriptionId)) as unknown as StripeSubscriptionLike;
        const normalized = normalizeStripeSubscription(subscription);
        const metaPlan = session.metadata?.plan;
        store.upsertSubscription({
          userId,
          customerId: normalized.customerId ?? customerId,
          subscriptionId: normalized.subscriptionId ?? subscriptionId,
          status: normalized.status,
          plan: metaPlan === 'yearly' || metaPlan === 'monthly' ? metaPlan : normalized.plan,
          priceId: normalized.priceId,
          currentPeriodEnd: normalized.currentPeriodEnd,
          cancelAtPeriodEnd: normalized.cancelAtPeriodEnd,
        });
      }
      return;
    }

    if (
      event.type === 'customer.subscription.created' ||
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      const subscription = event.data.object as unknown as StripeSubscriptionLike;
      const normalized = normalizeStripeSubscription(subscription);
      // Prefer the stored owner: after a guest signs in, the subscription row
      // belongs to the account even though Stripe metadata still has the guest ID.
      const userId =
        store.findUserIdByBilling(normalized.subscriptionId, normalized.customerId) ?? normalized.userId;
      if (!userId) {
        console.warn('[webhook] could not map subscription to a user:', normalized.subscriptionId);
        return;
      }
      store.upsertSubscription({
        userId,
        customerId: normalized.customerId,
        subscriptionId: normalized.subscriptionId,
        status: event.type === 'customer.subscription.deleted' ? 'canceled' : normalized.status,
        plan: normalized.plan,
        priceId: normalized.priceId,
        currentPeriodEnd: normalized.currentPeriodEnd,
        cancelAtPeriodEnd: normalized.cancelAtPeriodEnd,
      });
      return;
    }

    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = idOf(invoice.customer);
      const userId = store.findUserIdByBilling(null, customerId);
      if (userId) {
        const existing = store.getSubscription(userId);
        if (existing && isSubscriptionActive(existing.status, existing.current_period_end)) {
          store.upsertSubscription({
            userId,
            customerId: existing.stripe_customer_id,
            subscriptionId: existing.stripe_subscription_id,
            status: 'past_due',
            plan: existing.plan,
            priceId: existing.price_id,
            currentPeriodEnd: existing.current_period_end,
            cancelAtPeriodEnd: Boolean(existing.cancel_at_period_end),
          });
        }
      }
    }
  }

  function serveStatic(req: Request, url: URL): Response {
    const method = req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
    if (pathname.includes('\0')) return new Response('Bad Request', { status: 400 });
    // Hosting config file for static platforms; not part of the public site.
    if (pathname === '/_headers') return new Response('Not Found', { status: 404 });
    const indexFile = resolve(distDir, 'index.html');

    const sendFile = (filePath: string, cacheControl: string): Response => {
      const headers = new Headers({
        'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': cacheControl,
      });
      if (method === 'HEAD') return new Response(null, { status: 200, headers });
      return new Response(Bun.file(filePath), { status: 200, headers });
    };

    const isAsset = pathname.startsWith('/assets/');
    if (pathname === '/' || pathname === '') {
      if (!existsSync(indexFile)) return new Response('Build the app first: bun run build', { status: 503 });
      return sendFile(indexFile, 'no-cache');
    }

    const candidate = resolve(distDir, `.${pathname}`);
    const inside = candidate === distDir || candidate.startsWith(distDir + sep);
    if (!inside) return new Response('Not Found', { status: 404 });
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return sendFile(candidate, isAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
    }

    // Hash routing lives on the client, but fall back to index.html for real paths too.
    const acceptsHtml = (req.headers.get('accept') ?? '').includes('text/html');
    const looksLikeFile = extname(pathname) !== '';
    if (!looksLikeFile && acceptsHtml && existsSync(indexFile)) {
      return sendFile(indexFile, 'no-cache');
    }
    return new Response('Not Found', { status: 404 });
  }

  function harden(req: Request, res: Response): Response {
    const headers = new Headers(res.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('Permissions-Policy', PERMISSIONS_POLICY);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    const httpsRequest = appUrl.startsWith('https://') || req.headers.get('x-forwarded-proto') === 'https';
    if (httpsRequest) {
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }

  async function handleRequest(req: Request): Promise<Response> {
    let url: URL;
    try {
      url = new URL(req.url);
    } catch {
      return jsonResponse({ error: 'bad_request' }, 400);
    }
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, url);
      return serveStatic(req, url);
    } catch (err) {
      console.error('[server] unhandled error:', err instanceof Error ? err.stack ?? err.message : err);
      if (url.pathname.startsWith('/api/')) {
        return jsonResponse({ error: 'server_error' }, 500);
      }
      return new Response('Internal Server Error', { status: 500 });
    }
  }

  async function fetch(req: Request): Promise<Response> {
    return harden(req, await handleRequest(req));
  }

  function close(): void {
    try {
      authLayer.close();
    } finally {
      store.close();
    }
  }

  return {
    fetch,
    store,
    auth: authLayer.auth,
    close,
    config: {
      stripeConfigured,
      webhookConfigured: Boolean(webhookSecret),
      authProviders: configuredAuthProviders,
      appUrl,
      distDir,
      publishableKey: publishableKey || null,
    },
  };
}

if (import.meta.main) {
  const portArg = Number(process.argv[2]);
  const envPort = Number(process.env.PORT);
  const port =
    Number.isFinite(portArg) && portArg > 0
      ? portArg
      : Number.isFinite(envPort) && envPort > 0
        ? envPort
        : 4173;
  const hostname = process.env.HOST || '127.0.0.1';
  const app = createApp();
  const server = Bun.serve({
    port,
    hostname,
    fetch: app.fetch,
    maxRequestBodySize: 4 * 1024 * 1024,
  });
  console.log(`[server] En Passant is running at http://${hostname}:${server.port}`);
  console.log(
    `[server] Accounts: ${
      app.config.authProviders.length > 0
        ? `ready (${app.config.authProviders.join(', ')})`
        : 'no OAuth provider keys set'
    }`,
  );
  console.log(
    `[server] Stripe: ${app.config.stripeConfigured ? 'configured' : 'not configured (set STRIPE_SECRET_KEY)'}; webhook: ${
      app.config.webhookConfigured ? 'configured' : 'not configured (set STRIPE_WEBHOOK_SECRET)'
    }`,
  );
  console.log(`[server] Static files: ${app.config.distDir}; app URL: ${app.config.appUrl}`);
  const shutdown = () => {
    server.stop(true);
    app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

