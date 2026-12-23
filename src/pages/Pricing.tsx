import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Crown,
  ExternalLink,
  Info,
  LockKeyhole,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import {
  formatPeriodEnd,
  formatPrice,
  useBilling,
  type BillingPlanId,
} from '../state/BillingContext';

const FREE_FEATURES = [
  'Play Stockfish at four levels with real clocks',
  '3 full game reviews every day',
  'Opening explorer with 3,800+ Lichess lines',
  'Tactics, endgames and blunder drills',
  'Progress, stats and profile saved in this browser',
];

const PRO_FEATURES = [
  'Everything in the Free plan',
  'Unlimited full game reviews',
  'Deep review mode with a longer Stockfish search',
  'Pro badge in your studio',
  'Support an independent chess studio',
];

const FAQS: { q: string; a: string }[] = [
  {
    q: 'What happens when I cancel Pro?',
    a: 'You keep Pro until the end of the period you already paid for. After that, your plan returns to Free and you keep your 3 free reviews each day. You can cancel in the customer portal at any time.',
  },
  {
    q: 'Do I need to create an account?',
    a: 'No. You can use En Passant as a guest, and your Pro plan stays linked to this browser. If you sign in with Google, Apple, GitHub, Discord or Microsoft, your Pro plan moves to your account and your progress syncs across devices. Keep your Stripe receipt if you need to restore access after clearing site data.',
  },
  {
    q: 'Which payment methods can I use?',
    a: 'Stripe Checkout accepts major cards and supported wallets. Card details are entered on Stripe’s secure page and never touch the En Passant server.',
  },
  {
    q: 'How do refunds work?',
    a: 'See our Refund Policy for the full terms. You can also contact us from the details in the policy and we will help.',
  },
];

export function Pricing() {
  const { navigate } = useApp();
  const {
    loading,
    serverAvailable,
    config,
    entitlement,
    isPro,
    notice,
    clearNotice,
    error,
    clearError,
    busy,
    refresh,
    refreshEntitlement,
    startCheckout,
    openPortal,
  } = useBilling();
  const [interval, setIntervalChoice] = useState<BillingPlanId>('monthly');

  const plan = useMemo(
    () => config.plans.find((item) => item.id === interval) ?? config.plans[0],
    [config.plans, interval],
  );
  const monthly = config.plans.find((item) => item.id === 'monthly');
  const yearly = config.plans.find((item) => item.id === 'yearly');
  const yearlySaving =
    monthly && yearly ? Math.max(0, Math.round((1 - yearly.amount / 12 / monthly.amount) * 100)) : 0;
  const renewDate = formatPeriodEnd(entitlement.currentPeriodEnd);
  const period = interval === 'yearly' ? 'year' : 'month';
  const checkoutBusy = busy === `checkout:${interval}`;
  const checkoutBlocked = !serverAvailable && !loading;
  const checkoutDisabled = busy !== null || loading || !config.configured || checkoutBlocked;

  return (
    <div className="page-enter pricing-page">
      <section className="pricing-hero">
        <span className="eyebrow">
          <Crown size={13} /> En Passant Pro
        </span>
        <h2>
          Train without limits.
          <br />
          <em>Keep the studio independent.</em>
        </h2>
        <p>
          The core studio stays free. Pro is for players who review games every day and want a
          deeper Stockfish search on every move.
        </p>
        <div className="pricing-hero__chips">
          <span className="pill">
            <ShieldCheck size={13} /> Secure payments by Stripe
          </span>
          <span className="pill">
            <LockKeyhole size={13} /> Cancel any time
          </span>
          <span className="pill">
            <Sparkles size={13} /> Instant unlock after checkout
          </span>
        </div>
      </section>

      {notice === 'success' && (
        <div className={`alert ${isPro ? 'alert--success' : 'alert--info'} pricing-notice`} role="status">
          <PartyPopper size={18} />
          <div>
            <strong>{isPro ? 'Welcome to En Passant Pro.' : 'Checkout complete.'}</strong>
            <span>
              {isPro
                ? 'Unlimited reviews and deep review mode are now active in this browser.'
                : 'Stripe confirmed the payment. We are waiting for the subscription webhook — this usually takes a few seconds.'}
            </span>
          </div>
          {!isPro && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void refreshEntitlement()}>
              <RefreshCw size={14} /> Refresh status
            </button>
          )}
          <button type="button" className="icon-btn alert__close" onClick={clearNotice} aria-label="Dismiss notice">
            <X size={15} />
          </button>
        </div>
      )}
      {notice === 'cancelled' && (
        <div className="alert alert--info pricing-notice" role="status">
          <Info size={18} />
          <div>
            <strong>Checkout was cancelled.</strong>
            <span>No charge was made. You can pick a plan whenever you are ready.</span>
          </div>
          <button type="button" className="icon-btn alert__close" onClick={clearNotice} aria-label="Dismiss notice">
            <X size={15} />
          </button>
        </div>
      )}
      {notice === 'portal' && (
        <div className="alert alert--info pricing-notice" role="status">
          <Info size={18} />
          <div>
            <strong>You are back from the billing portal.</strong>
            <span>Your plan below shows the latest status we have from Stripe.</span>
          </div>
          <button type="button" className="icon-btn alert__close" onClick={clearNotice} aria-label="Dismiss notice">
            <X size={15} />
          </button>
        </div>
      )}
      {error && (
        <div className="alert alert--error pricing-notice" role="alert">
          <Info size={18} />
          <div>
            <strong>Billing message</strong>
            <span>{error}</span>
          </div>
          <button type="button" className="icon-btn alert__close" onClick={clearError} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}
      {!loading && checkoutBlocked && (
        <div className="alert alert--info pricing-notice" role="status">
          <Info size={18} />
          <div>
            <strong>Billing server is not connected in this view.</strong>
            <span>
              Start the production server with <code>bun run start</code> to unlock Stripe Checkout and the
              customer portal.
            </span>
          </div>
        </div>
      )}
      {!loading && serverAvailable && !config.configured && (
        <div className="alert alert--info pricing-notice" role="status">
          <Info size={18} />
          <div>
            <strong>Stripe keys are not set yet.</strong>
            <span>
              Add <code>STRIPE_SECRET_KEY</code>, <code>STRIPE_WEBHOOK_SECRET</code> and{' '}
              <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> to your server environment, then restart to
              enable checkout.
            </span>
          </div>
        </div>
      )}

      <div className="pricing-toggle-row">
        <div className="segmented pricing-toggle" role="tablist" aria-label="Billing period">
          <button
            type="button"
            role="tab"
            aria-selected={interval === 'monthly'}
            className={`segmented__item ${interval === 'monthly' ? 'segmented__item--active' : ''}`}
            onClick={() => setIntervalChoice('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={interval === 'yearly'}
            className={`segmented__item ${interval === 'yearly' ? 'segmented__item--active' : ''}`}
            onClick={() => setIntervalChoice('yearly')}
          >
            Yearly {yearlySaving > 0 && <span className="pricing-save">save {yearlySaving}%</span>}
          </button>
        </div>
        <span className="pricing-toggle-row__note">Prices in USD. Cancel any time from the portal.</span>
      </div>

      <div className="pricing-grid">
        <article className="pricing-card">
          <div className="pricing-card__head">
            <span className="eyebrow">Free forever</span>
            <h3>Studio</h3>
            <p className="pricing-card__desc">Everything you need to play, study and improve every day.</p>
            <div className="pricing-card__price">
              <span className="pricing-card__amount">$0</span>
              <span className="pricing-card__period">no card needed</span>
            </div>
          </div>
          <ul className="pricing-card__features">
            {FREE_FEATURES.map((feature) => (
              <li key={feature}>
                <Check size={15} /> {feature}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('play')}>
            Start playing free <ArrowRight size={15} />
          </button>
        </article>

        <article className="pricing-card pricing-card--pro">
          <span className="pricing-card__ribbon">Most popular</span>
          <div className="pricing-card__head">
            <span className="eyebrow">
              <Crown size={13} /> Pro membership
            </span>
            <h3>Pro</h3>
            <p className="pricing-card__desc">For daily players who want unlimited, deeper game reviews.</p>
            <div className="pricing-card__price">
              <span className="pricing-card__amount">{formatPrice(plan.amount, plan.currency)}</span>
              <span className="pricing-card__period">
                per {plan.interval}
                {interval === 'yearly' && yearlySaving > 0 ? ` · save ${yearlySaving}%` : ''}
              </span>
            </div>
            {interval === 'yearly' && monthly && yearly && (
              <p className="pricing-card__equiv">
                About {formatPrice(Math.round(yearly.amount / 12), yearly.currency)} a month, billed once a
                year. Monthly is {formatPrice(monthly.amount, monthly.currency)}.
              </p>
            )}
          </div>
          <ul className="pricing-card__features">
            {PRO_FEATURES.map((feature) => (
              <li key={feature}>
                <Check size={15} /> {feature}
              </li>
            ))}
          </ul>
          {isPro ? (
            <div className="pricing-active">
              <div className="pricing-active__status">
                <span className="status-dot" aria-hidden="true" />
                <div>
                  <strong>Pro is active</strong>
                  <span>
                    {renewDate
                      ? entitlement.cancelAtPeriodEnd
                        ? `Ends on ${renewDate}. You will return to Free after that.`
                        : `Renews on ${renewDate}.`
                      : 'Your subscription is active.'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--lime btn--full"
                onClick={() => void openPortal()}
                disabled={busy !== null || !config.configured}
              >
                {busy === 'portal' ? (
                  <>
                    <span className="spinner spinner--dark" /> Opening portal…
                  </>
                ) : (
                  <>
                    Manage subscription <ExternalLink size={15} />
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--full"
                onClick={() => void refreshEntitlement()}
                disabled={busy !== null}
              >
                <RefreshCw size={15} /> Refresh status
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--lime btn--lg btn--full"
                onClick={() => void startCheckout(interval)}
                disabled={checkoutDisabled}
              >
                {checkoutBusy ? (
                  <>
                    <span className="spinner spinner--dark" /> Opening secure checkout…
                  </>
                ) : (
                  <>
                    Upgrade to Pro <ArrowRight size={16} />
                  </>
                )}
              </button>
              <p className="pricing-card__footnote">
                {loading
                  ? 'Checking your plan…'
                  : !serverAvailable
                    ? 'Checkout needs the En Passant server.'
                    : !config.configured
                      ? 'Stripe keys are not set on this server yet.'
                      : `Secure checkout by Stripe. Billed ${formatPrice(plan.amount, plan.currency)} per ${period}.`}
              </p>
            </>
          )}
        </article>
      </div>

      <section className="pricing-status card">
        <div className="pricing-status__main">
          <span className="eyebrow">Your plan</span>
          <div className="pricing-status__row">
            <h3>
              {isPro ? 'En Passant Pro' : 'Free studio'}
              {isPro && <span className="pill pill--lime">Pro</span>}
            </h3>
            {loading ? (
              <span className="pricing-status__note">
                <span className="spinner" /> Checking your plan…
              </span>
            ) : (
              <span className="pricing-status__note">
                {isPro
                  ? `Status: ${entitlement.status}${
                      entitlement.cancelAtPeriodEnd && renewDate
                        ? ` · access ends ${renewDate}`
                        : renewDate
                          ? ` · renews ${renewDate}`
                          : ''
                    }`
                  : '3 free game reviews every day. Unlimited with Pro.'}
              </span>
            )}
          </div>
        </div>
        <div className="pricing-status__actions">
          {isPro && entitlement.customerId && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void openPortal()}
              disabled={busy !== null || !config.configured}
            >
              <ExternalLink size={15} /> Customer portal
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => void refresh()} disabled={busy !== null}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </section>

      <section className="pricing-faq">
        <div className="landing-section__head">
          <span className="eyebrow">Good to know</span>
          <h2>Billing questions</h2>
        </div>
        <div className="pricing-faq__grid">
          {FAQS.map((item) => (
            <details key={item.q} className="pricing-faq__item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
        <p className="pricing-legal-links">
          By subscribing you agree to our{' '}
          <button type="button" className="inline-link" onClick={() => navigate('terms')}>
            Terms of Service
          </button>
          ,{' '}
          <button type="button" className="inline-link" onClick={() => navigate('refund')}>
            Refund Policy
          </button>{' '}
          and{' '}
          <button type="button" className="inline-link" onClick={() => navigate('privacy')}>
            Privacy Policy
          </button>
          .
        </p>
      </section>
    </div>
  );
}
