export const CONSENT_KEY = 'enpassant:consent:v1';
export const CONSENT_VERSION = 1;
export const CONSENT_EVENT = 'enpassant:consent-changed';

export interface ConsentState {
  version: 1;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export interface ConsentPreferences {
  analytics: boolean;
  marketing: boolean;
}

export const DEFAULT_PREFERENCES: ConsentPreferences = {
  analytics: false,
  marketing: false,
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parse stored consent. Returns null when nothing valid is stored yet. */
export function parseConsent(value: unknown): ConsentState | null {
  if (!isRecord(value)) return null;
  if (value.version !== CONSENT_VERSION) return null;
  if (typeof value.analytics !== 'boolean' || typeof value.marketing !== 'boolean') return null;
  return {
    version: 1,
    necessary: true,
    analytics: value.analytics,
    marketing: value.marketing,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  };
}

export function readConsent(): ConsentState | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    return parseConsent(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeConsent(preferences: ConsentPreferences): ConsentState {
  const state: ConsentState = {
    version: CONSENT_VERSION,
    necessary: true,
    analytics: Boolean(preferences.analytics),
    marketing: Boolean(preferences.marketing),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(state));
  } catch {
    // If storage is blocked the choice still applies for this page view.
  }
  try {
    window.dispatchEvent(new CustomEvent<ConsentState>(CONSENT_EVENT, { detail: state }));
  } catch {
    // Non-browser environments (tests) have no window events.
  }
  return state;
}

export function clearConsent(): void {
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

/** True only when valid, current consent explicitly allows the category. */
export function hasConsent(category: 'analytics' | 'marketing'): boolean {
  const state = readConsent();
  if (!state) return false;
  if (category === 'analytics') return state.analytics;
  return state.marketing;
}
