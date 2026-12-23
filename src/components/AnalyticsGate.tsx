import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { CONSENT_EVENT, hasConsent, type ConsentState } from '../lib/consent';

declare global {
  interface Window {
    enPassantAnalytics?: {
      __ready?: boolean;
      track?: (name: string, path?: string) => void;
      disable?: () => void;
      enable?: () => void;
      pending?: () => [string, string][];
    };
  }
}

const ANALYTICS_SCRIPT_ID = 'ep-analytics-script';

/**
 * Loads the optional first-party analytics script only after the visitor has
 * allowed analytics. Until then no analytics request is made at all.
 */
export function AnalyticsGate() {
  const { page, pageParam } = useApp();
  const [allowed, setAllowed] = useState<boolean>(() => hasConsent('analytics'));
  const loadedRef = useRef(false);

  useEffect(() => {
    const onConsent = (event: Event) => {
      const detail = (event as CustomEvent<ConsentState>).detail;
      setAllowed(Boolean(detail ? detail.analytics : hasConsent('analytics')));
    };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);

  useEffect(() => {
    if (!allowed) {
      window.enPassantAnalytics?.disable?.();
      window.dispatchEvent(new Event('enpassant:analytics-disabled'));
      return;
    }
    if (loadedRef.current || document.getElementById(ANALYTICS_SCRIPT_ID)) {
      window.enPassantAnalytics?.enable?.();
      return;
    }
    loadedRef.current = true;
    const script = document.createElement('script');
    script.id = ANALYTICS_SCRIPT_ID;
    script.src = '/analytics.js';
    script.async = true;
    script.dataset.consent = 'analytics';
    script.addEventListener('load', () => {
      window.dispatchEvent(new Event('enpassant:analytics-ready'));
    });
    document.head.appendChild(script);
  }, [allowed]);

  // Track page views only while consent is active.
  useEffect(() => {
    if (!allowed) return;
    const send = () => {
      const api = window.enPassantAnalytics;
      if (!api?.track) return;
      const path = `/#/${page}${pageParam ? `/${pageParam}` : ''}`;
      api.track('page_view', path);
    };
    if (window.enPassantAnalytics?.track) {
      send();
    } else {
      // The script may still be loading right after consent is granted.
      window.addEventListener('enpassant:analytics-ready', send, { once: true });
      return () => window.removeEventListener('enpassant:analytics-ready', send);
    }
  }, [allowed, page, pageParam]);

  return null;
}
