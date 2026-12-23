import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Cookie, Megaphone, ShieldCheck, X } from 'lucide-react';
import { Toggle } from './ui';
import {
  DEFAULT_PREFERENCES,
  readConsent,
  writeConsent,
  type ConsentPreferences,
  type ConsentState,
} from '../lib/consent';

/**
 * GDPR/CCPA cookie consent banner.
 * - Nothing optional loads before a choice is saved (analytics defaults to off).
 * - "Reject non-essential" and "Accept all" are equally easy to reach.
 * - "Customize" opens per-category switches and saves the exact selection.
 * - The footer "Cookie settings" link reopens it at any time.
 */
export function CookieBanner() {
  const [consent, setConsent] = useState<ConsentState | null>(() => readConsent());
  const [visible, setVisible] = useState<boolean>(() => readConsent() === null);
  const [customize, setCustomize] = useState(false);
  const [prefs, setPrefs] = useState<ConsentPreferences>(() => {
    const stored = readConsent();
    return stored ? { analytics: stored.analytics, marketing: stored.marketing } : { ...DEFAULT_PREFERENCES };
  });
  const dialogRef = useRef<HTMLDivElement>(null);

  const openSettings = useCallback(() => {
    const stored = readConsent();
    setConsent(stored);
    setPrefs(stored ? { analytics: stored.analytics, marketing: stored.marketing } : { ...DEFAULT_PREFERENCES });
    setCustomize(true);
    setVisible(true);
  }, []);

  useEffect(() => {
    const handler = () => openSettings();
    window.addEventListener('enpassant:open-cookie-settings', handler);
    return () => window.removeEventListener('enpassant:open-cookie-settings', handler);
  }, [openSettings]);

  useEffect(() => {
    if (visible) {
      const timer = window.setTimeout(() => {
        dialogRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && consent) setVisible(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, consent]);

  if (!visible) return null;

  const save = (next: ConsentPreferences) => {
    const stored = writeConsent(next);
    setConsent(stored);
    setPrefs(next);
    setVisible(false);
    setCustomize(false);
  };

  const acceptAll = () => save({ analytics: true, marketing: true });
  const rejectNonEssential = () => save({ analytics: false, marketing: false });

  return (
    <div
      className={`cookie-layer ${customize ? 'cookie-layer--customize' : ''}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-desc"
    >
      <div className="cookie-banner" ref={dialogRef} tabIndex={-1}>
        <div className="cookie-banner__head">
          <span className="cookie-banner__icon" aria-hidden="true">
            <Cookie size={20} />
          </span>
          <div className="cookie-banner__title">
            <strong id="cookie-title">Your privacy, your choice</strong>
            <p id="cookie-desc">
              We use strictly necessary storage to run En Passant and remember your game. With your
              permission we also use first-party analytics to see which pages help players. We do not
              sell your data.
            </p>
          </div>
          {consent && (
            <button
              type="button"
              className="icon-btn cookie-banner__close"
              onClick={() => setVisible(false)}
              aria-label="Close cookie settings"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {customize && (
          <div className="cookie-banner__options">
            <div className="cookie-option">
              <span className="cookie-option__icon">
                <ShieldCheck size={17} />
              </span>
              <div className="cookie-option__text">
                <strong>Strictly necessary</strong>
                <span>Keeps your games, settings and Pro plan link working. Always on.</span>
              </div>
              <span className="cookie-option__always">Always on</span>
            </div>
            <div className="cookie-option">
              <span className="cookie-option__icon">
                <BarChart3 size={17} />
              </span>
              <div className="cookie-option__text">
                <strong>Analytics</strong>
                <span>Counts page views so we can improve the app. No advertising profile.</span>
              </div>
              <Toggle
                checked={prefs.analytics}
                onChange={(next) => setPrefs((current) => ({ ...current, analytics: next }))}
                label="Allow analytics"
              />
            </div>
            <div className="cookie-option">
              <span className="cookie-option__icon">
                <Megaphone size={17} />
              </span>
              <div className="cookie-option__text">
                <strong>Marketing</strong>
                <span>Reserved for future campaigns. No marketing scripts are active today.</span>
              </div>
              <Toggle
                checked={prefs.marketing}
                onChange={(next) => setPrefs((current) => ({ ...current, marketing: next }))}
                label="Allow marketing"
              />
            </div>
          </div>
        )}

        <div className="cookie-banner__actions">
          {customize ? (
            <>
              <button type="button" className="btn btn--ghost btn--sm" onClick={rejectNonEssential}>
                Reject non-essential
              </button>
              <button type="button" className="btn btn--lime btn--sm" onClick={() => save(prefs)}>
                Save preferences
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={acceptAll}>
                Accept all
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCustomize(true)}>
                Customize
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={rejectNonEssential}>
                Reject non-essential
              </button>
              <button type="button" className="btn btn--lime btn--sm" onClick={acceptAll}>
                Accept all
              </button>
            </>
          )}
        </div>

        <p className="cookie-banner__foot">
          Read our{' '}
          <button
            type="button"
            className="inline-link"
            onClick={() => {
              setVisible(false);
              window.location.hash = '#/cookies';
            }}
          >
            Cookie Policy
          </button>{' '}
          and{' '}
          <button
            type="button"
            className="inline-link"
            onClick={() => {
              setVisible(false);
              window.location.hash = '#/privacy';
            }}
          >
            Privacy Policy
          </button>
          .{consent ? ' You can change these choices at any time from the footer.' : ''}
        </p>
      </div>
    </div>
  );
}
