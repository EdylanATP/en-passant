import { ArrowLeft, ArrowRight, Mail, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import type { Page } from '../types';

export type LegalKind = 'privacy' | 'terms' | 'cookies' | 'refund';

export const LEGAL_UPDATED = 'December 23, 2026';
export const LEGAL_CONTACT = 'support@enpassant.app';

interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface LegalDoc {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
  otherLinks: { page: Page; label: string }[];
}

function contactBlock() {
  return (
    <p>
      Questions about this policy? Email us at{' '}
      <a className="inline-link" href={`mailto:${LEGAL_CONTACT}`}>
        {LEGAL_CONTACT}
      </a>
      . We reply to privacy and billing requests as quickly as we can, usually within 5 business days.
    </p>
  );
}

const DOCS: Record<LegalKind, LegalDoc> = {
  privacy: {
    eyebrow: 'Legal · Privacy',
    title: 'Privacy Policy',
    intro: (
      <p>
        En Passant is a chess training studio that works mostly in your browser. This policy explains
        what we store, why we store it, and the choices you have. We keep it short because we collect
        very little.
      </p>
    ),
    sections: [
      {
        id: 'summary',
        title: '1. The short version',
        body: (
          <ul>
            <li>Your profile, games, reviews and settings stay on your device in local storage.</li>
            <li>
              Sign-in is optional. You can use En Passant as a guest, or sign in with Google, Apple,
              GitHub, Discord or Microsoft. We do not run advertising trackers.
            </li>
            <li>
              If you sign in, we store your basic provider profile (name, email, avatar, provider
              ID), a session cookie, and a copy of your progress so it can sync to your devices.
            </li>
            <li>
              If you buy Pro, Stripe processes the payment. Our server stores a random guest ID or
              your account ID, your Stripe customer and subscription IDs, your email, and the
              subscription status.
            </li>
            <li>Optional analytics load only after you select “Accept all” or turn on Analytics.</li>
            <li>We do not sell your personal information.</li>
          </ul>
        ),
      },
      {
        id: 'device-data',
        title: '2. Data stored on your device',
        body: (
          <>
            <p>
              En Passant saves the following in your browser’s local storage so the app works between
              visits: your display name, ratings, skills, streak and XP, saved game records, game
              reviews, opening progress, puzzle history, settings, the daily free review count, and
              the game in progress. If you do not sign in, this data is not uploaded to our server.
              If you sign in, a copy is uploaded to your account so it can sync to your devices.
            </p>
            <p>
              You can export it from Settings, and you can erase local data at any time with “Reset
              all progress” in Settings or by clearing site data in your browser.
            </p>
          </>
        ),
      },
      {
        id: 'accounts',
        title: '3. Accounts and social sign-in',
        body: (
          <>
            <p>
              Signing in is optional. When you choose Google, Apple, GitHub, Discord or Microsoft,
              your browser goes to that provider and returns a short-lived code to our server. The
              provider confirms your identity and shares your basic profile: name, email address,
              avatar image and provider account ID. We never receive your provider password.
            </p>
            <p>
              We store your provider account ID, name, email and avatar, a session token in a
              secure, signed, HttpOnly cookie, and a copy of your synced progress (profile, ratings,
              saved games, reviews, imported games and settings). We use this data to run your
              account and sync your progress. The legal basis is performing our contract with you.
              Sign-in also moves any Pro subscription from that browser to your account.
            </p>
            <p>
              You can sign out at any time. To delete your account and synced data, email us using
              the Contact section. We may keep billing records where tax or accounting law requires
              it. See our{' '}
              <a className="inline-link" href="#/cookies">
                Cookie Policy
              </a>{' '}
              for the sign-in cookies.
            </p>
          </>
        ),
      },
      {
        id: 'payments',
        title: '4. Pro membership and payments',
        body: (
          <>
            <p>
              Payments are handled by Stripe, Inc. as our payment processor. When you start a
              subscription, Stripe Checkout collects your email and payment details. We never see or
              store your full card number.
            </p>
            <p>Our server stores:</p>
            <ul>
              <li>
                a random guest identifier in a signed, HttpOnly cookie named <code>ep_uid</code>, or
                your account ID if you are signed in;
              </li>
              <li>your Stripe customer ID and subscription ID;</li>
              <li>the email address Stripe provides for your receipt;</li>
              <li>subscription status, plan, and current period end date.</li>
            </ul>
            <p>
              We use this data to unlock Pro features, show your plan status, and handle billing
              support and refund requests. The legal basis is performing our contract with you. Stripe
              acts as an independent controller for some payment-processing purposes; see the{' '}
              <a className="inline-link" href="https://stripe.com/privacy" target="_blank" rel="noreferrer">
                Stripe Privacy Policy
              </a>
              .
            </p>
          </>
        ),
      },
      {
        id: 'analytics',
        title: '5. Optional analytics',
        body: (
          <>
            <p>
              If you allow analytics, our own small script is loaded and records page-view events
              (the page path and an event name) to help us understand which parts of the studio are
              used. These events are stored on our server with a timestamp and are not linked to your
              real identity. We do not use them to build advertising profiles.
            </p>
            <p>
              Analytics is off by default. You can change your choice at any time with “Cookie
              settings” in the footer. Marketing scripts are not active today; if we add any in the
              future, they will stay blocked until you allow the Marketing category.
            </p>
          </>
        ),
      },
      {
        id: 'cookies',
        title: '6. Cookies and local storage',
        body: (
          <p>
            We use a few strictly necessary cookies for the Pro plan link, sign-in sessions and
            sign-in security, plus local storage for app features and your consent choice. The full
            list is in our{' '}
            <a className="inline-link" href="#/cookies">
              Cookie Policy
            </a>
            .
          </p>
        ),
      },
      {
        id: 'rights',
        title: '7. Your rights',
        body: (
          <>
            <p>
              Depending on where you live (for example the EU/EEA, UK, Switzerland, or California),
              you may have the right to access, correct, delete, export, or restrict the use of your
              personal data, and to withdraw consent at any time. You also have the right to object to
              processing based on legitimate interests and to lodge a complaint with your data
              protection authority.
            </p>
            <p>
              <strong>California residents (CCPA/CPRA):</strong> we do not sell or share your personal
              information for cross-context behavioural advertising, and we do not knowingly collect
              data from children under 16. You have the right to know, delete, correct, and opt out of
              sale or sharing; because we do not sell or share, there is nothing to opt out of, but
              you can still contact us with any request.
            </p>
            <p>
              To make a request about billing records, email us using the address in the Contact
              section. We may need to verify your request using the email on your Stripe receipt.
              Local profile and game data can be deleted directly in Settings.
            </p>
          </>
        ),
      },
      {
        id: 'retention',
        title: '8. Retention and security',
        body: (
          <p>
            Billing records are kept while your subscription is active and afterwards for as long as
            tax and accounting rules require. Webhook event IDs are kept to prevent duplicate
            processing. We use HTTPS in production, signed HttpOnly cookies, and verify every Stripe
            webhook signature. No method of transmission or storage is completely secure, so please
            use a strong password and keep your Stripe receipts safe.
          </p>
        ),
      },
      {
        id: 'international',
        title: '9. International transfers',
        body: (
          <p>
            Our server may be hosted in a different country from you, and Stripe processes payments
            globally. Where required, transfers rely on appropriate safeguards such as the European
            Commission’s standard contractual clauses. You can contact us for more information.
          </p>
        ),
      },
      {
        id: 'changes',
        title: '10. Children and changes',
        body: (
          <p>
            En Passant is not directed to children under 16 (or the minimum age in your country). If
            you believe a child has sent us personal data, contact us and we will delete it. We may
            update this policy; the “Last updated” date above will change and material changes will
            be highlighted in the app.
          </p>
        ),
      },
      {
        id: 'contact',
        title: '11. Contact',
        body: contactBlock(),
      },
    ],
    otherLinks: [
      { page: 'terms', label: 'Terms of Service' },
      { page: 'cookies', label: 'Cookie Policy' },
      { page: 'refund', label: 'Refund Policy' },
    ],
  },

  terms: {
    eyebrow: 'Legal · Terms',
    title: 'Terms of Service',
    intro: (
      <p>
        These terms are a plain-English agreement between you and En Passant (“we”, “us”) for using
        this website and app. By using En Passant, you agree to them. If you do not agree, please do
        not use the service.
      </p>
    ),
    sections: [
      {
        id: 'service',
        title: '1. What En Passant is',
        body: (
          <p>
            En Passant is a browser-based chess studio: you can play against a chess engine, review
            games with Stockfish, explore openings, solve puzzles, and track your training. The Free
            plan includes three full game reviews per day. Pro adds unlimited reviews, a deeper review
            mode, and a Pro badge. Features may change or be improved over time.
          </p>
        ),
      },
      {
        id: 'no-account',
        title: '2. Guest use, accounts and your data',
        body: (
          <>
            <p>
              No account is needed; you can use En Passant as a guest. Your profile and progress are
              then stored in your browser. If you clear site data or use a different browser, local
              progress is not transferred.
            </p>
            <p>
              You can also sign in with Google, Apple, GitHub, Discord or Microsoft. When you sign
              in, your progress syncs to your account and your Pro plan is linked to that account.
              Sign-in is handled by your chosen provider, and we receive only your basic profile
              (name, email address and avatar). Keep access to your provider account secure.
            </p>
            <p>
              If you use Pro as a guest, it is linked to a secure cookie in the browser you used at
              checkout. If you clear cookies, you may lose access to Pro features until we can match
              your subscription through your Stripe receipt, so keep that receipt. Signing in before
              or after checkout moves the link to your account.
            </p>
          </>
        ),
      },
      {
        id: 'pro',
        title: '3. Pro membership, billing and cancellation',
        body: (
          <>
            <p>
              Pro is a recurring subscription billed in advance through Stripe Checkout. The price
              and billing period (monthly or yearly) are shown before you pay. Your subscription
              renews automatically at the end of each period at the then-current price unless you
              cancel.
            </p>
            <p>
              You can cancel any time with “Manage subscription” on the Pro page, which opens the
              Stripe Customer Portal. Cancellation stops future charges; you keep Pro until the end of
              the period you already paid for. Stripe charges applicable taxes where required. Refund
              requests are handled under our{' '}
              <a className="inline-link" href="#/refund">
                Refund Policy
              </a>
              .
            </p>
          </>
        ),
      },
      {
        id: 'acceptable-use',
        title: '4. Acceptable use',
        body: (
          <>
            <p>You agree not to:</p>
            <ul>
              <li>use En Passant for anything unlawful, harmful or fraudulent;</li>
              <li>attempt to bypass paywalls, rate limits, or subscription checks;</li>
              <li>probe, scan or attack the service or the server that hosts it;</li>
              <li>resell or redistribute the service or its built-in content as your own product;</li>
              <li>upload content that infringes the rights of others.</li>
            </ul>
            <p>
              We may suspend access if these rules are broken or if we must do so for legal or
              security reasons.
            </p>
          </>
        ),
      },
      {
        id: 'ip',
        title: '5. Intellectual property and chess engines',
        body: (
          <>
            <p>
              En Passant’s name, design, original explanations and training content belong to us or
              are used with permission. You may use the service for your own personal chess training.
            </p>
            <p>
              The studio uses open-source components, including chess.js, Stockfish (GPL v3), and
              opening data derived from the Lichess opening database. Their licences and attributions
              remain in force. Stockfish runs inside your browser and communicates with the page
              around it; the Stockfish licence applies to the engine, not to your games.
            </p>
            <p>
              Game records you enter remain yours. We do not claim ownership of your games or your
              analysis.
            </p>
          </>
        ),
      },
      {
        id: 'disclaimer',
        title: '6. Availability and disclaimer',
        body: (
          <p>
            En Passant is provided “as is” and “as available”. The engine, opening book and move
            explanations are for training and entertainment; they may contain mistakes. We do not
            promise uninterrupted availability, error-free operation, or any particular rating
            improvement. To the maximum extent permitted by law, we exclude implied warranties such
            as fitness for a particular purpose.
          </p>
        ),
      },
      {
        id: 'liability',
        title: '7. Limitation of liability',
        body: (
          <p>
            To the maximum extent permitted by law, we are not liable for indirect, incidental,
            special or consequential damages, or for lost data, lost profits, or lost rating points.
            Our total liability for any claim connected with the service is limited to the amount you
            paid us in the 12 months before the claim arose. Nothing in these terms limits rights
            that cannot be limited by law, such as mandatory consumer rights in your country.
          </p>
        ),
      },
      {
        id: 'termination',
        title: '8. Ending use, changes and governing law',
        body: (
          <p>
            You can stop using En Passant at any time. You can cancel Pro in the customer portal.
            We may change or discontinue free features, and we may update these terms; the date above
            will change. If a material change affects your subscription, we will notify you before it
            applies. These terms are governed by the laws of the operator’s principal place of
            business, without limiting mandatory consumer protections in your country of residence.
          </p>
        ),
      },
      {
        id: 'contact',
        title: '9. Contact',
        body: contactBlock(),
      },
    ],
    otherLinks: [
      { page: 'privacy', label: 'Privacy Policy' },
      { page: 'cookies', label: 'Cookie Policy' },
      { page: 'refund', label: 'Refund Policy' },
    ],
  },

  cookies: {
    eyebrow: 'Legal · Cookies',
    title: 'Cookie Policy',
    intro: (
      <p>
        This policy lists every cookie and browser storage key En Passant uses, why it exists, and
        how long it lasts. You can change optional choices at any time with “Cookie settings” in the
        footer.
      </p>
    ),
    sections: [
      {
        id: 'what',
        title: '1. Cookies and local storage',
        body: (
          <p>
            Cookies are small values sent with web requests. Local storage keeps values in your
            browser and is not sent with requests unless our code explicitly reads it. We use a few
            strictly necessary cookies for billing and sign-in, and local storage for the app, your
            progress, and your consent choice.
          </p>
        ),
      },
      {
        id: 'necessary',
        title: '2. Strictly necessary',
        body: (
          <div className="legal-table-wrap">
            <table className="legal-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Purpose</th>
                  <th scope="col">Duration</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>ep_uid</code>
                  </td>
                  <td>HttpOnly, signed cookie</td>
                  <td>
                    Random guest ID that links this browser to its Pro subscription. Set only when
                    you load the app or start checkout. Sent same-site only.
                  </td>
                  <td>12 months</td>
                </tr>
                <tr>
                  <td>
                    <code>better-auth.session_token</code>
                  </td>
                  <td>HttpOnly, signed cookie</td>
                  <td>
                    Keeps you signed in after social sign-in. Set only when you sign in, and
                    removed when you sign out.
                  </td>
                  <td>7 days, or until you sign out</td>
                </tr>
                <tr>
                  <td>
                    <code>better-auth.session_data</code>
                  </td>
                  <td>HttpOnly cookie</td>
                  <td>Cached session details so the account page loads quickly. Set only when you sign in.</td>
                  <td>Cleared when you sign out</td>
                </tr>
                <tr>
                  <td>
                    <code>better-auth.state</code>
                  </td>
                  <td>HttpOnly, signed cookie</td>
                  <td>
                    Temporary security token that protects the social sign-in redirect (OAuth
                    state). Set only while a sign-in is in progress.
                  </td>
                  <td>5 minutes</td>
                </tr>
                <tr>
                  <td>
                    <code>enpassant:v1</code>
                  </td>
                  <td>Local storage</td>
                  <td>
                    Your profile, settings, ratings, saved games, reviews and progress. Also uploaded
                    to your account when you sign in.
                  </td>
                  <td>Until you reset or clear site data</td>
                </tr>
                <tr>
                  <td>
                    <code>enpassant:v1:active-game</code>
                  </td>
                  <td>Local storage</td>
                  <td>Saved game in progress, so a refresh does not lose your game.</td>
                  <td>Until the game ends or you start a new one</td>
                </tr>
                <tr>
                  <td>
                    <code>enpassant:v1:review-usage</code>
                  </td>
                  <td>Local storage</td>
                  <td>Counts free game reviews for the current day on the Free plan.</td>
                  <td>Reset each day</td>
                </tr>
                <tr>
                  <td>
                    <code>enpassant:consent:v1</code>
                  </td>
                  <td>Local storage</td>
                  <td>Remembers your cookie choices so we do not ask on every page.</td>
                  <td>Until you clear site data</td>
                </tr>
              </tbody>
            </table>
          </div>
        ),
      },
      {
        id: 'analytics',
        title: '3. Optional analytics (off by default)',
        body: (
          <>
            <p>
              If you allow Analytics, we load <code>/analytics.js</code> and send a small event to{' '}
              <code>/api/analytics/collect</code> when you open a page. The event contains only an
              event name (for example <code>page_view</code>), the page path, and a server
              timestamp. It does not contain your name, email, or game data. We currently use no
              third-party analytics company.
            </p>
            <p>
              Before you allow Analytics, the script is not loaded and no analytics request is sent.
              You can withdraw consent at any time; we then stop sending events.
            </p>
          </>
        ),
      },
      {
        id: 'marketing',
        title: '4. Marketing',
        body: (
          <p>
            We currently use no marketing or advertising cookies. The Marketing category in the
            consent panel is reserved and stays off unless you allow it. If we add marketing tools
            later, they will be blocked until Marketing consent is given.
          </p>
        ),
      },
      {
        id: 'stripe',
        title: '5. Stripe on checkout pages',
        body: (
          <p>
            When you open Stripe Checkout or the Stripe Customer Portal, Stripe may set its own
            strictly necessary cookies to prevent fraud and keep your payment session secure. Those
            cookies are controlled by Stripe and are covered by the{' '}
            <a className="inline-link" href="https://stripe.com/privacy" target="_blank" rel="noreferrer">
              Stripe Privacy Policy
            </a>
            . They are only used on Stripe’s pages, not on En Passant pages.
          </p>
        ),
      },
      {
        id: 'manage',
        title: '6. How to manage your choices',
        body: (
          <>
            <p>
              Use “Cookie settings” in the footer to reopen the consent panel and change Analytics or
              Marketing. You can also block or delete cookies and site data in your browser settings.
              Blocking strictly necessary storage may stop your games from being saved and may
              disconnect a Pro plan from this browser.
            </p>
            <p>
              Because there is no advertising network and no cross-site tracking, En Passant does not
              respond to “Global Privacy Control” differently from a normal reject choice: optional
              analytics stays off until you allow it.
            </p>
          </>
        ),
      },
      {
        id: 'contact',
        title: '7. Contact',
        body: contactBlock(),
      },
    ],
    otherLinks: [
      { page: 'privacy', label: 'Privacy Policy' },
      { page: 'terms', label: 'Terms of Service' },
      { page: 'refund', label: 'Refund Policy' },
    ],
  },

  refund: {
    eyebrow: 'Legal · Refunds',
    title: 'Refund Policy',
    intro: (
      <p>
        We want Pro to be fair and easy to leave. This policy explains how billing, cancellation and
        refunds work for En Passant Pro.
      </p>
    ),
    sections: [
      {
        id: 'free',
        title: '1. Free plan',
        body: (
          <p>
            The Free plan costs nothing. There is no card, no trial that turns into a charge, and
            nothing to refund.
          </p>
        ),
      },
      {
        id: 'cancel',
        title: '2. Cancel any time',
        body: (
          <>
            <p>
              You can cancel Pro at any time from the Pro page (“Manage subscription” opens the
              Stripe Customer Portal). Cancellation takes effect at the end of the period you already
              paid for. You keep Pro features until then, and you are not charged again.
            </p>
            <p>
              We do not automatically refund the unused part of a paid period when you cancel,
              except where this policy or applicable law says otherwise.
            </p>
          </>
        ),
      },
      {
        id: 'withdrawal',
        title: '3. 14-day consumer withdrawal right (EU/EEA/UK)',
        body: (
          <p>
            If you are a consumer in the European Union, European Economic Area, or the United
            Kingdom, you have a 14-day right to withdraw from a new Pro subscription. Email us within
            14 days of your first charge with your Stripe receipt, and we will refund that first
            payment to your original payment method. This does not affect your statutory rights. If
            you ask us to start Pro immediately, you acknowledge that you may lose the withdrawal
            right once the digital service has been fully provided, to the extent the law allows.
          </p>
        ),
      },
      {
        id: 'refunds',
        title: '4. Other refunds we approve',
        body: (
          <>
            <p>We will refund a charge when:</p>
            <ul>
              <li>you were charged twice for the same period by mistake;</li>
              <li>you were charged after cancelling and the portal shows your cancellation was in time;</li>
              <li>a technical fault on our side prevented you from using Pro for a significant part of the period;</li>
              <li>the law requires a refund.</li>
            </ul>
            <p>
              We normally do not refund for a change of mind after the 14-day withdrawal window, or
              for periods where you used Pro features. We may approve a fair partial refund at our
              discretion.
            </p>
          </>
        ),
      },
      {
        id: 'how',
        title: '5. How to request a refund',
        body: (
          <>
            <p>
              Email us at{' '}
              <a className="inline-link" href={`mailto:${LEGAL_CONTACT}`}>
                {LEGAL_CONTACT}
              </a>{' '}
              with the email address on your Stripe receipt and the approximate charge date. You can
              also reply to your Stripe receipt. We aim to answer refund requests within 5 business
              days.
            </p>
            <p>
              Approved refunds are sent through Stripe to the original payment method. Your bank
              usually shows the refund within 5–10 business days, depending on the payment method.
              Stripe fees and currency differences may affect the exact amount in rare cases.
            </p>
          </>
        ),
      },
      {
        id: 'chargebacks',
        title: '6. Billing disputes and chargebacks',
        body: (
          <p>
            If you see a charge you do not recognise, please contact us first so we can look it up
            by your receipt. Filing a chargeback without contacting us may suspend the linked
            subscription while the bank investigates. If a chargeback is resolved in your favour, we
            will restore Pro access when we receive the outcome from Stripe.
          </p>
        ),
      },
      {
        id: 'changes',
        title: '7. Price changes and policy updates',
        body: (
          <p>
            We may change Pro prices or this policy in the future. Price changes apply to the next
            billing period after we tell you, and you can cancel before then to avoid the new price.
            The “Last updated” date above shows when this policy last changed.
          </p>
        ),
      },
      {
        id: 'contact',
        title: '8. Contact',
        body: contactBlock(),
      },
    ],
    otherLinks: [
      { page: 'terms', label: 'Terms of Service' },
      { page: 'privacy', label: 'Privacy Policy' },
      { page: 'cookies', label: 'Cookie Policy' },
    ],
  },
};

export function LegalPage({ kind }: { kind: LegalKind }) {
  const { navigate } = useApp();
  const doc = DOCS[kind];

  const jumpTo = (id: string) => {
    const target = document.getElementById(`legal-${kind}-${id}`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="page-enter legal-page">
      <div className="legal-top">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('home')}>
          <ArrowLeft size={15} /> Back to home
        </button>
        <span className="pill">
          <ShieldCheck size={13} /> Last updated: {LEGAL_UPDATED}
        </span>
      </div>

      <header className="legal-hero card">
        <span className="eyebrow">{doc.eyebrow}</span>
        <h2>{doc.title}</h2>
        <div className="legal-hero__intro">{doc.intro}</div>
      </header>

      <div className="legal-layout">
        <nav className="legal-toc card" aria-label={`${doc.title} sections`}>
          <span className="eyebrow">On this page</span>
          <ol>
            {doc.sections.map((section) => (
              <li key={section.id}>
                <button type="button" onClick={() => jumpTo(section.id)}>
                  {section.title}
                </button>
              </li>
            ))}
          </ol>
          <div className="legal-toc__other">
            <span className="eyebrow">Other policies</span>
            {doc.otherLinks.map((link) => (
              <button key={link.page} type="button" className="text-btn" onClick={() => navigate(link.page)}>
                {link.label} <ArrowRight size={13} />
              </button>
            ))}
          </div>
        </nav>

        <article className="legal-body card" aria-label={doc.title}>
          {doc.sections.map((section) => (
            <section
              key={section.id}
              id={`legal-${kind}-${section.id}`}
              className="legal-section"
              aria-labelledby={`legal-${kind}-${section.id}-title`}
            >
              <h3 id={`legal-${kind}-${section.id}-title`}>{section.title}</h3>
              {section.body}
            </section>
          ))}
          <div className="legal-contact">
            <Mail size={17} />
            <div>
              <strong>Need to reach us?</strong>
              <span>
                Email{' '}
                <a className="inline-link" href={`mailto:${LEGAL_CONTACT}`}>
                  {LEGAL_CONTACT}
                </a>{' '}
                for privacy, billing or refund questions.
              </span>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
