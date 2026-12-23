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

export type BillingPlanId = 'monthly' | 'yearly';

export interface BillingPlan {
  id: BillingPlanId;
  name: string;
  amount: number;
  currency: string;
  interval: 'month' | 'year';
  blurb: string;
  checkoutReady: boolean;
}

export interface BillingConfig {
  configured: boolean;
  publishableKey: string | null;
  portalAvailable: boolean;
  currency: string;
  plans: BillingPlan[];
}

export interface Entitlement {
  plan: 'free' | 'pro';
  active: boolean;
  pro?: boolean;
  status: string;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  subscriptionId: string | null;
  customerId: string | null;
}

export type BillingNotice = 'success' | 'cancelled' | 'portal' | null;

const FALLBACK_CONFIG: BillingConfig = {
  configured: false,
  publishableKey: null,
  portalAvailable: false,
  currency: 'usd',
  plans: [
    {
      id: 'monthly',
      name: 'Pro monthly',
      amount: 500,
      currency: 'usd',
      interval: 'month',
      blurb: 'Billed every month. Cancel any time.',
      checkoutReady: false,
    },
    {
      id: 'yearly',
      name: 'Pro yearly',
      amount: 4500,
      currency: 'usd',
      interval: 'year',
      blurb: 'Billed once a year. Save 25%.',
      checkoutReady: false,
    },
  ],
};

const FREE_ENTITLEMENT: Entitlement = {
  plan: 'free',
  active: false,
  status: 'none',
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  subscriptionId: null,
  customerId: null,
};

function cleanEntitlement(value: unknown): Entitlement {
  if (!value || typeof value !== 'object') return FREE_ENTITLEMENT;
  const record = value as Partial<Entitlement>;
  const active = record.active === true && record.plan === 'pro';
  return {
    plan: active ? 'pro' : 'free',
    active,
    status: typeof record.status === 'string' ? record.status : 'none',
    currentPeriodEnd: typeof record.currentPeriodEnd === 'number' ? record.currentPeriodEnd : null,
    cancelAtPeriodEnd: record.cancelAtPeriodEnd === true,
    subscriptionId: typeof record.subscriptionId === 'string' ? record.subscriptionId : null,
    customerId: typeof record.customerId === 'string' ? record.customerId : null,
  };
}

function cleanConfig(value: unknown): BillingConfig | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<BillingConfig>;
  if (!Array.isArray(record.plans)) return null;
  const plans = record.plans
    .filter((plan): plan is BillingPlan => Boolean(plan && typeof plan === 'object' && (plan.id === 'monthly' || plan.id === 'yearly')))
    .map((plan): BillingPlan => ({
      id: plan.id,
      name: typeof plan.name === 'string' ? plan.name : plan.id,
      amount: typeof plan.amount === 'number' ? plan.amount : plan.id === 'yearly' ? 4500 : 500,
      currency: typeof plan.currency === 'string' ? plan.currency : 'usd',
      interval: plan.interval === 'year' ? 'year' : 'month',
      blurb: typeof plan.blurb === 'string' ? plan.blurb : '',
      checkoutReady: plan.checkoutReady === true,
    }));
  if (plans.length === 0) return null;
  return {
    configured: record.configured === true,
    publishableKey: typeof record.publishableKey === 'string' ? record.publishableKey : null,
    portalAvailable: record.portalAvailable === true,
    currency: typeof record.currency === 'string' ? record.currency : 'usd',
    plans,
  };
}

async function readApiJson(res: Response): Promise<Record<string, unknown>> {
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) {
    throw new Error('The billing server is not reachable.');
  }
  return (await res.json()) as Record<string, unknown>;
}

export function formatPrice(amount: number, currency = 'usd'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
    }).format(amount / 100);
  } catch {
    return `$${(amount / 100).toFixed(2)}`;
  }
}

export function formatPeriodEnd(seconds: number | null): string {
  if (!seconds) return '';
  try {
    return new Date(seconds * 1000).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

interface BillingContextValue {
  loading: boolean;
  serverAvailable: boolean;
  config: BillingConfig;
  entitlement: Entitlement;
  isPro: boolean;
  notice: BillingNotice;
  clearNotice: () => void;
  error: string;
  clearError: () => void;
  busy: string | null;
  refresh: () => Promise<void>;
  refreshEntitlement: () => Promise<void>;
  startCheckout: (plan: BillingPlanId) => Promise<void>;
  openPortal: () => Promise<void>;
}

const BillingContext = createContext<BillingContextValue | null>(null);

function readNoticeFromUrl(): BillingNotice {
  try {
    const params = new URLSearchParams(window.location.search);
    const value = params.get('billing');
    if (value === 'success' || value === 'cancelled' || value === 'portal') {
      params.delete('billing');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', next);
      return value;
    }
  } catch {
    // Ignore URL parsing problems.
  }
  return null;
}

export function BillingProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [serverAvailable, setServerAvailable] = useState(false);
  const [config, setConfig] = useState<BillingConfig>(FALLBACK_CONFIG);
  const [entitlement, setEntitlement] = useState<Entitlement>(FREE_ENTITLEMENT);
  const [notice, setNotice] = useState<BillingNotice>(() => readNoticeFromUrl());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const refreshEntitlement = useCallback(async () => {
    try {
      const res = await fetch('/api/billing/entitlement', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Entitlement request failed.');
      const data = await readApiJson(res);
      setEntitlement(cleanEntitlement(data.entitlement));
      setServerAvailable(true);
      return;
    } catch {
      // Static preview or offline: keep the free plan and mark billing unavailable.
    }
  }, []);

  const refresh = useCallback(async () => {
    setError('');
    try {
      // Entitlement goes first so the guest cookie exists before other calls.
      const entRes = await fetch('/api/billing/entitlement', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!entRes.ok) throw new Error('Billing server unavailable.');
      const entData = await readApiJson(entRes);
      setEntitlement(cleanEntitlement(entData.entitlement));
      const cfgRes = await fetch('/api/billing/config', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (cfgRes.ok) {
        const parsed = cleanConfig(await readApiJson(cfgRes));
        if (parsed) setConfig(parsed);
      }
      setServerAvailable(true);
    } catch {
      setServerAvailable(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [refresh]);

  // After returning from Stripe Checkout, re-check the entitlement as the webhook lands.
  useEffect(() => {
    if (notice !== 'success') return;
    const delays = [1200, 3000, 6000];
    for (const delay of delays) {
      const id = window.setTimeout(() => {
        void refreshEntitlement();
      }, delay);
      timersRef.current.push(id);
    }
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [notice, refreshEntitlement]);

  const startCheckout = useCallback(async (plan: BillingPlanId) => {
    setError('');
    setBusy(`checkout:${plan}`);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = await readApiJson(res);
      if (!res.ok) {
        const message = typeof data.message === 'string' ? data.message : 'Checkout could not start. Please try again.';
        setError(message);
        return;
      }
      if (typeof data.url === 'string' && data.url.startsWith('https://')) {
        window.location.assign(data.url);
        return;
      }
      setError('Stripe did not return a checkout link. Please try again.');
    } catch {
      setServerAvailable(false);
      setError('The billing server is not reachable. Start it with "bun run start" to use Stripe Checkout.');
    } finally {
      setBusy(null);
    }
  }, []);

  const openPortal = useCallback(async () => {
    setError('');
    setBusy('portal');
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await readApiJson(res);
      if (!res.ok) {
        const message =
          typeof data.message === 'string' ? data.message : 'The billing portal could not open. Please try again.';
        setError(message);
        return;
      }
      if (typeof data.url === 'string' && data.url.startsWith('https://')) {
        window.location.assign(data.url);
        return;
      }
      setError('Stripe did not return a portal link. Please try again.');
    } catch {
      setServerAvailable(false);
      setError('The billing server is not reachable. Start it with "bun run start" to manage your subscription.');
    } finally {
      setBusy(null);
    }
  }, []);

  const value = useMemo<BillingContextValue>(
    () => ({
      loading,
      serverAvailable,
      config,
      entitlement,
      isPro: entitlement.active,
      notice,
      clearNotice: () => setNotice(null),
      error,
      clearError: () => setError(''),
      busy,
      refresh,
      refreshEntitlement,
      startCheckout,
      openPortal,
    }),
    [loading, serverAvailable, config, entitlement, notice, error, busy, refresh, refreshEntitlement, startCheckout, openPortal],
  );

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling(): BillingContextValue {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used inside BillingProvider.');
  return ctx;
}
