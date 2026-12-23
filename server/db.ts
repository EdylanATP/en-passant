import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface SubscriptionRow {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  plan: string;
  price_id: string | null;
  current_period_end: number | null;
  cancel_at_period_end: number;
  updated_at: number;
}

export interface SubscriptionUpdate {
  userId: string;
  customerId: string | null;
  subscriptionId: string | null;
  status: string;
  plan: string;
  priceId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

export interface Entitlement {
  userId: string;
  plan: 'free' | 'pro';
  active: boolean;
  status: string;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  subscriptionId: string | null;
  customerId: string | null;
}

export interface StoredProfile {
  profile: unknown;
  updatedAt: number;
}

export interface BillingStore {
  ensureUser(userId: string): void;
  getUser(userId: string): { id: string; stripe_customer_id: string | null } | null;
  setCustomer(userId: string, customerId: string, email?: string | null): void;
  setEmail(userId: string, email: string): void;
  upsertSubscription(update: SubscriptionUpdate): void;
  getSubscription(userId: string): SubscriptionRow | null;
  findUserIdByBilling(subscriptionId: string | null, customerId: string | null): string | null;
  entitlementFor(userId: string): Entitlement;
  hasProcessedEvent(eventId: string): boolean;
  markProcessedEvent(eventId: string, type: string): void;
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
  addAnalyticsEvent(name: string, path: string): void;
  /** Move a guest's Stripe customer and active subscription to a signed-in account. */
  linkGuestBilling(guestId: string, accountId: string): boolean;
  getProfile(userId: string): StoredProfile | null;
  saveProfile(userId: string, profile: unknown): number;
  close(): void;
}

const ACTIVE_STATUSES = new Set(['active', 'trialing']);

export function isSubscriptionActive(status: string, periodEndSeconds: number | null): boolean {
  if (!ACTIVE_STATUSES.has(status)) return false;
  if (periodEndSeconds !== null && periodEndSeconds * 1000 <= Date.now()) return false;
  return true;
}

export function createStore(dbPath = 'data/enpassant.sqlite'): BillingStore {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath, { create: true });
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      stripe_customer_id TEXT,
      email TEXT
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id TEXT PRIMARY KEY,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      status TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'pro',
      price_id TEXT,
      current_period_end INTEGER,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(stripe_customer_id);
    CREATE INDEX IF NOT EXISTS idx_subscriptions_sub ON subscriptions(stripe_subscription_id);
    CREATE TABLE IF NOT EXISTS processed_events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      processed_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      path TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const ensureUserStmt = db.query('INSERT OR IGNORE INTO users (id, created_at) VALUES (?1, ?2)');
  const getUserStmt = db.query('SELECT id, stripe_customer_id, email FROM users WHERE id = ?1');
  const setCustomerStmt = db.query(
    'UPDATE users SET stripe_customer_id = ?2, email = COALESCE(?3, email) WHERE id = ?1',
  );
  const setEmailStmt = db.query('UPDATE users SET email = ?2 WHERE id = ?1');
  const clearCustomerStmt = db.query('UPDATE users SET stripe_customer_id = NULL WHERE id = ?1');
  const upsertSubStmt = db.query(`
    INSERT INTO subscriptions (
      user_id, stripe_customer_id, stripe_subscription_id, status, plan, price_id,
      current_period_end, cancel_at_period_end, updated_at
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    ON CONFLICT(user_id) DO UPDATE SET
      stripe_customer_id = COALESCE(excluded.stripe_customer_id, subscriptions.stripe_customer_id),
      stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, subscriptions.stripe_subscription_id),
      status = excluded.status,
      plan = excluded.plan,
      price_id = COALESCE(excluded.price_id, subscriptions.price_id),
      current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end,
      updated_at = excluded.updated_at
  `);
  const getSubStmt = db.query('SELECT * FROM subscriptions WHERE user_id = ?1');
  const findBySubStmt = db.query('SELECT user_id FROM subscriptions WHERE stripe_subscription_id = ?1 LIMIT 1');
  const findByCustomerStmt = db.query(
    'SELECT id AS user_id FROM users WHERE stripe_customer_id = ?1 LIMIT 1',
  );
  const findSubByCustomerStmt = db.query(
    'SELECT user_id FROM subscriptions WHERE stripe_customer_id = ?1 LIMIT 1',
  );
  const hasEventStmt = db.query('SELECT 1 AS found FROM processed_events WHERE id = ?1');
  const markEventStmt = db.query('INSERT OR IGNORE INTO processed_events (id, type, processed_at) VALUES (?1, ?2, ?3)');
  const getMetaStmt = db.query('SELECT value FROM settings WHERE key = ?1');
  const setMetaStmt = db.query(
    'INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  const addAnalyticsStmt = db.query('INSERT INTO analytics_events (name, path, created_at) VALUES (?1, ?2, ?3)');
  const deleteSubStmt = db.query('DELETE FROM subscriptions WHERE user_id = ?1');
  const getProfileStmt = db.query('SELECT data, updated_at FROM profiles WHERE user_id = ?1');
  const saveProfileStmt = db.query(`
    INSERT INTO profiles (user_id, data, updated_at) VALUES (?1, ?2, ?3)
    ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `);

  const linkGuestBillingTx = db.transaction((guestId: string, accountId: string): boolean => {
    ensureUserStmt.run(accountId, Date.now());
    const guestSub = getSubStmt.get(guestId) as SubscriptionRow | null;
    const accountSub = getSubStmt.get(accountId) as SubscriptionRow | null;
    let moved = false;
    const guestSubActive = guestSub
      ? isSubscriptionActive(guestSub.status, guestSub.current_period_end)
      : false;
    const accountSubActive = accountSub
      ? isSubscriptionActive(accountSub.status, accountSub.current_period_end)
      : false;
    if (guestSub && (!accountSub || !accountSubActive)) {
      upsertSubStmt.run(
        accountId,
        guestSub.stripe_customer_id,
        guestSub.stripe_subscription_id,
        guestSub.status,
        guestSub.plan,
        guestSub.price_id,
        guestSub.current_period_end,
        guestSub.cancel_at_period_end,
        Date.now(),
      );
      deleteSubStmt.run(guestId);
      moved = guestSubActive;
    }
    const guestUser = getUserStmt.get(guestId) as { stripe_customer_id: string | null } | null;
    const accountUser = getUserStmt.get(accountId) as { stripe_customer_id: string | null } | null;
    let customerMoved = false;
    if (guestUser?.stripe_customer_id && !accountUser?.stripe_customer_id) {
      setCustomerStmt.run(accountId, guestUser.stripe_customer_id, null);
      customerMoved = true;
    }
    // The customer now belongs to the account. Clear the guest copy so webhook
    // lookups by customer ID find the account, not the old guest row.
    if (moved || customerMoved) clearCustomerStmt.run(guestId);
    return moved;
  });

  return {
    ensureUser(userId) {
      ensureUserStmt.run(userId, Date.now());
    },
    getUser(userId) {
      return (getUserStmt.get(userId) as { id: string; stripe_customer_id: string | null } | null) ?? null;
    },
    setCustomer(userId, customerId, email = null) {
      ensureUserStmt.run(userId, Date.now());
      setCustomerStmt.run(userId, customerId, email);
    },
    setEmail(userId, email) {
      setEmailStmt.run(userId, email);
    },
    upsertSubscription(update) {
      ensureUserStmt.run(update.userId, Date.now());
      if (update.customerId) setCustomerStmt.run(update.userId, update.customerId, null);
      upsertSubStmt.run(
        update.userId,
        update.customerId,
        update.subscriptionId,
        update.status,
        update.plan,
        update.priceId,
        update.currentPeriodEnd,
        update.cancelAtPeriodEnd ? 1 : 0,
        Date.now(),
      );
    },
    getSubscription(userId) {
      return (getSubStmt.get(userId) as SubscriptionRow | null) ?? null;
    },
    findUserIdByBilling(subscriptionId, customerId) {
      if (subscriptionId) {
        const bySub = findBySubStmt.get(subscriptionId) as { user_id: string } | null;
        if (bySub) return bySub.user_id;
      }
      if (customerId) {
        const bySubCustomer = findSubByCustomerStmt.get(customerId) as { user_id: string } | null;
        if (bySubCustomer) return bySubCustomer.user_id;
        const byCustomer = findByCustomerStmt.get(customerId) as { user_id: string } | null;
        if (byCustomer) return byCustomer.user_id;
      }
      return null;
    },
    entitlementFor(userId) {
      const row = getSubStmt.get(userId) as SubscriptionRow | null;
      if (!row) {
        return {
          userId,
          plan: 'free',
          active: false,
          status: 'none',
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          subscriptionId: null,
          customerId: null,
        };
      }
      const active = isSubscriptionActive(row.status, row.current_period_end);
      return {
        userId,
        plan: active ? 'pro' : 'free',
        active,
        status: row.status,
        currentPeriodEnd: row.current_period_end,
        cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
        subscriptionId: row.stripe_subscription_id,
        customerId: row.stripe_customer_id,
      };
    },
    hasProcessedEvent(eventId) {
      return Boolean(hasEventStmt.get(eventId));
    },
    markProcessedEvent(eventId, type) {
      markEventStmt.run(eventId, type, Date.now());
    },
    getMeta(key) {
      const row = getMetaStmt.get(key) as { value: string } | null;
      return row?.value ?? null;
    },
    setMeta(key, value) {
      setMetaStmt.run(key, value);
    },
    addAnalyticsEvent(name, path) {
      addAnalyticsStmt.run(name, path, Date.now());
    },
    linkGuestBilling(guestId, accountId) {
      if (!guestId || !accountId || guestId === accountId) return false;
      return linkGuestBillingTx(guestId, accountId);
    },
    getProfile(userId) {
      const row = getProfileStmt.get(userId) as { data: string; updated_at: number } | null;
      if (!row) return null;
      try {
        return { profile: JSON.parse(row.data) as unknown, updatedAt: row.updated_at };
      } catch {
        return null;
      }
    },
    saveProfile(userId, profile) {
      ensureUserStmt.run(userId, Date.now());
      const updatedAt = Date.now();
      saveProfileStmt.run(userId, JSON.stringify(profile), updatedAt);
      return updatedAt;
    },
    close() {
      db.close();
    },
  };
}
