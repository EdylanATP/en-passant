import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { BillingStore, Entitlement } from './db';

export const COOKIE_NAME = 'ep_uid';
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export type PlanId = 'monthly' | 'yearly';

export interface PlanConfig {
  id: PlanId;
  name: string;
  amount: number;
  currency: string;
  interval: 'month' | 'year';
  blurb: string;
}

export const PLAN_CATALOG: PlanConfig[] = [
  {
    id: 'monthly',
    name: 'Pro monthly',
    amount: 500,
    currency: 'usd',
    interval: 'month',
    blurb: 'Billed every month. Cancel any time.',
  },
  {
    id: 'yearly',
    name: 'Pro yearly',
    amount: 4500,
    currency: 'usd',
    interval: 'year',
    blurb: 'Billed once a year. Save 25%.',
  },
];

export function normalizePlan(value: unknown): PlanId {
  return value === 'yearly' ? 'yearly' : 'monthly';
}

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function hmac(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

const UID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function signUidToken(uid: string, secret: string): string {
  return `${uid}.${hmac(uid, secret)}`;
}

export function verifyUidToken(token: string | null | undefined, secret: string): string | null {
  if (!token) return null;
  const index = token.lastIndexOf('.');
  if (index <= 0) return null;
  const uid = token.slice(0, index);
  const sig = token.slice(index + 1);
  if (!UID_PATTERN.test(uid) || !/^[0-9a-f]{64}$/i.test(sig)) return null;
  const expected = hmac(uid, secret);
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return null;
    return timingSafeEqual(a, b) ? uid : null;
  } catch {
    return null;
  }
}

export function resolveCookieSecret(store: BillingStore, envSecret?: string): string {
  if (envSecret && envSecret.length >= 16) return envSecret;
  const stored = store.getMeta('cookie_secret');
  if (stored && stored.length >= 32) return stored;
  const fresh = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
  store.setMeta('cookie_secret', fresh);
  return fresh;
}

/** Read the signed user id cookie, or create a new guest id with its Set-Cookie value. */
export function readOrCreateUid(
  cookieHeader: string | null | undefined,
  secret: string,
  secure = false,
): { uid: string; setCookie: string | null } {
  const cookies = parseCookies(cookieHeader);
  const existing = verifyUidToken(cookies[COOKIE_NAME], secret);
  if (existing) return { uid: existing, setCookie: null };
  const uid = randomUUID();
  return { uid, setCookie: serializeUidCookie(signUidToken(uid, secret), secure) };
}

export function serializeUidCookie(token: string, secure = false): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${COOKIE_MAX_AGE}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function publicEntitlement(entitlement: Entitlement) {
  return {
    plan: entitlement.plan,
    active: entitlement.active,
    status: entitlement.status,
    currentPeriodEnd: entitlement.currentPeriodEnd,
    cancelAtPeriodEnd: entitlement.cancelAtPeriodEnd,
    subscriptionId: entitlement.subscriptionId ? 'linked' : null,
    customerId: entitlement.customerId ? 'linked' : null,
    pro: entitlement.active,
  };
}

export interface NormalizedSubscription {
  userId: string | null;
  customerId: string | null;
  subscriptionId: string | null;
  status: string;
  plan: string;
  priceId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

interface StripeLikeSubscription {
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

function customerIdOf(value: StripeLikeSubscription['customer']): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return value.id ?? null;
}

/** Convert a Stripe subscription object into the row we store. Works across API versions. */
export function normalizeStripeSubscription(subscription: StripeLikeSubscription): NormalizedSubscription {
  const items = Array.isArray(subscription.items?.data) ? subscription.items.data : [];
  const firstItem = items[0];
  const price = firstItem?.price ?? null;
  const interval = price?.recurring?.interval ?? null;
  const meta = subscription.metadata ?? {};
  const periodCandidates = [
    subscription.current_period_end ?? null,
    ...items.map((item) => item.current_period_end ?? null),
  ].filter((value): value is number => typeof value === 'number' && value > 0);
  const currentPeriodEnd = periodCandidates.length > 0 ? Math.max(...periodCandidates) : null;
  const metaPlan = meta.plan === 'yearly' || meta.plan === 'monthly' ? meta.plan : null;
  const plan = metaPlan ?? (interval === 'year' ? 'yearly' : 'monthly');
  return {
    userId: meta.userId ?? null,
    customerId: customerIdOf(subscription.customer),
    subscriptionId: subscription.id ?? null,
    status: subscription.status ?? 'incomplete',
    plan,
    priceId: price?.id ?? null,
    currentPeriodEnd,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
  };
}

export function priceIdForPlan(plan: PlanId, env: Record<string, string | undefined>): string | null {
  if (plan === 'yearly') return env.STRIPE_PRICE_ID_YEARLY?.trim() || null;
  return env.STRIPE_PRICE_ID_MONTHLY?.trim() || env.STRIPE_PRICE_ID?.trim() || null;
}
