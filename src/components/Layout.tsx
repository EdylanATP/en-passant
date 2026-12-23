import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  Cookie,
  Crown,
  Download,
  Dumbbell,
  Flame,
  House,
  LayoutDashboard,
  LineChart,
  Link2,
  Menu,
  Moon,
  Play,
  Puzzle,
  Settings,
  Smartphone,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import type { Page } from '../types';
import { useApp } from '../state/AppContext';
import { useBilling } from '../state/BillingContext';
import { useAuth } from '../state/AuthContext';
import { todayKey } from '../lib/chessUtils';
import { mostRecentAccount, primaryRating, sourceName } from '../lib/ratings';
import { EngineBadge, Modal, ProgressRing, useInstallPrompt } from './ui';
import { CookieBanner } from './CookieBanner';
import { AnalyticsGate } from './AnalyticsGate';

const NAV_MAIN: { page: Page; label: string; icon: ReactNode }[] = [
  { page: 'home', label: 'Home', icon: <House size={18} /> },
  { page: 'play', label: 'Play', icon: <Play size={18} /> },
  { page: 'analyze', label: 'Analyze', icon: <BarChart3 size={18} /> },
  { page: 'puzzles', label: 'Puzzles', icon: <Puzzle size={18} /> },
  { page: 'train', label: 'Training', icon: <Dumbbell size={18} /> },
];

const NAV_STUDY: { page: Page; label: string; icon: ReactNode }[] = [
  { page: 'account', label: 'Sign in', icon: <UserRound size={18} /> },
  { page: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { page: 'openings', label: 'Openings', icon: <BookOpen size={18} /> },
  { page: 'accounts', label: 'Chess accounts', icon: <Link2 size={18} /> },
  { page: 'stats', label: 'Progress', icon: <LineChart size={18} /> },
  { page: 'pricing', label: 'Pro membership', icon: <Crown size={18} /> },
];

const PAGE_TITLES: Record<Page, string> = {
  home: 'Home',
  account: 'Account',
  dashboard: 'Dashboard',
  play: 'Play',
  analyze: 'Game review',
  accounts: 'Chess accounts',
  puzzles: 'Puzzles',
  train: 'Training',
  openings: 'Openings',
  stats: 'Progress',
  settings: 'Settings',
  profile: 'Profile',
  pricing: 'Pro membership',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  cookies: 'Cookie Policy',
  refund: 'Refund Policy',
};

const LEGAL_LINKS: { page: Page; label: string }[] = [
  { page: 'privacy', label: 'Privacy Policy' },
  { page: 'terms', label: 'Terms of Service' },
  { page: 'cookies', label: 'Cookie Policy' },
  { page: 'refund', label: 'Refund Policy' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { profile, page, navigate, setSetting } = useApp();
  const { isPro } = useBilling();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [installHelp, setInstallHelp] = useState(false);
  const { install, installed } = useInstallPrompt();
  const connectedAccount = mostRecentAccount(profile.accounts);
  const connectedRating = connectedAccount ? primaryRating(connectedAccount) : null;
  const today = todayKey();
  const dailyCount = profile.dailyDate === today ? profile.dailyCount : 0;
  const dailyPct = Math.min(100, (dailyCount / profile.dailyGoal) * 100);
  const isLight = profile.settings.theme === 'light';
  const initials = profile.name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    setMenuOpen(false);
  }, [page]);

  useEffect(() => {
    document.title = page === 'home' ? 'En Passant — Train smarter. Play better.' : `${PAGE_TITLES[page]} — En Passant`;
  }, [page]);

  const go = (target: Page) => {
    navigate(target);
    setMenuOpen(false);
  };

  const handleInstall = async () => {
    const result = await install();
    if (result === 'unavailable') setInstallHelp(true);
  };

  const openCookieSettings = () => {
    window.dispatchEvent(new Event('enpassant:open-cookie-settings'));
  };

  const NavLink = ({ item }: { item: { page: Page; label: string; icon: ReactNode } }) => (
    <button
      type="button"
      className={`nav-link ${page === item.page ? 'nav-link--active' : ''}`}
      onClick={() => go(item.page)}
      aria-current={page === item.page ? 'page' : undefined}
    >
      {item.icon}
      <span>{item.label}</span>
      {page === item.page && <span className="nav-link__dot" />}
    </button>
  );

  return (
    <div className="app-shell" data-accent={profile.settings.accent ?? 'brass'} data-theme={isLight ? 'light' : 'dark'}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-label="Close menu"
        />
      )}

      <aside className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__brand">
          <button type="button" className="brand" onClick={() => go('home')} aria-label="En Passant home">
            <span className="brand__mark" aria-hidden="true">
              ♞
            </span>
            <span className="brand__text">
              <span className="brand__word">
                En <span>Passant</span>
              </span>
              <span className="brand__tag">The chess atelier</span>
            </span>
          </button>
          <button
            type="button"
            className="icon-btn sidebar__close"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar__nav" aria-label="Main navigation">
          <span className="nav-label">Studio</span>
          {NAV_MAIN.map((item) => (
            <NavLink key={item.page} item={item} />
          ))}
          <span className="nav-label nav-label--second">Study & account</span>
          {NAV_STUDY.map((item) => (
            <NavLink
              key={item.page}
              item={
                item.page === 'account'
                  ? { ...item, label: user ? 'My account' : 'Sign in' }
                  : item
              }
            />
          ))}
        </nav>

        <div className="sidebar__bottom">
          <div className="install-card">
            <div className="install-card__icon">
              <Smartphone size={20} />
            </div>
            <div className="install-card__text">
              <strong>Take En Passant with you</strong>
              <span>Install the app on this device.</span>
            </div>
            {installed ? (
              <span className="install-card__done">Installed</span>
            ) : (
              <button type="button" className="btn btn--lime btn--sm btn--full" onClick={handleInstall}>
                <Download size={15} />
                Install app
              </button>
            )}
          </div>

          <button
            type="button"
            className={`nav-link ${page === 'settings' ? 'nav-link--active' : ''}`}
            onClick={() => go('settings')}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          <button
            type="button"
            className="sidebar__user sidebar__user--button"
            onClick={() => go('profile')}
            aria-label="Open profile and stats"
          >
            <div className="avatar">{initials || 'P'}</div>
            <div className="sidebar__user-text">
              <strong>{profile.name}</strong>
              <span>
                {isPro ? 'Pro · ' : ''}
                {connectedAccount && connectedRating
                  ? `${sourceName(connectedAccount.source)} ${connectedRating.label} ${connectedRating.value}`
                  : `${profile.rating} rating`}
              </span>
            </div>
            <div className="sidebar__user-xp">{profile.xp} XP</div>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="icon-btn topbar__menu"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar__title">
              <span className="topbar__eyebrow">En Passant</span>
              <h1>{PAGE_TITLES[page]}</h1>
            </div>
          </div>
          <div className="topbar__right">
            <div className="hide-mobile">
              <EngineBadge />
            </div>
            {!installed && (
              <button
                type="button"
                className="btn btn--ghost btn--sm hide-small"
                onClick={handleInstall}
                title="Install En Passant as an app"
              >
                <Download size={15} />
                Get the app
              </button>
            )}
            <button
              type="button"
              className="icon-btn topbar__theme"
              onClick={() => setSetting('theme', isLight ? 'dark' : 'light')}
              title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {isLight ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              type="button"
              className="streak-chip"
              onClick={() => go('stats')}
              title="Open your progress"
            >
              <Flame size={16} />
              <span>{profile.streak}</span>
            </button>
            <button
              type="button"
              className="daily-chip"
              onClick={() => go('dashboard')}
              title={`Daily goal: ${dailyCount} of ${profile.dailyGoal}`}
            >
              <ProgressRing value={dailyPct} size={34} stroke={4}>
                <span className="daily-chip__value">
                  {dailyCount}/{profile.dailyGoal}
                </span>
              </ProgressRing>
            </button>
            <button
              type="button"
              className={`btn btn--ghost btn--sm account-top-btn hide-small ${page === 'account' ? 'account-top-btn--active' : ''}`}
              onClick={() => go('account')}
              title={user ? `Signed in as ${user.name}` : 'Sign in or create an account'}
            >
              {user?.image ? (
                <img className="account-top-avatar" src={user.image} alt="" referrerPolicy="no-referrer" />
              ) : (
                <UserRound size={15} />
              )}
              <span>{user ? user.name.split(/\s+/)[0] || 'Account' : 'Sign in'}</span>
            </button>
            <button
              type="button"
              className={`btn btn--ghost btn--sm pro-top-btn ${isPro ? 'pro-top-btn--active' : ''}`}
              onClick={() => go('pricing')}
              title={isPro ? 'Pro membership and billing' : 'Open Pro membership'}
            >
              <Crown size={15} />
              <span>{isPro ? 'Pro' : 'Go Pro'}</span>
            </button>
            <button
              type="button"
              className="avatar avatar--button"
              onClick={() => go('profile')}
              aria-label="Open profile and stats"
            >
              {initials || 'P'}
            </button>
          </div>
        </header>

        <div className="page" id="main-content" tabIndex={-1}>
          {children}
        </div>

        <footer className="site-footer" aria-label="Site footer">
          <div className="site-footer__top">
            <div className="site-footer__brand">
              <div className="site-footer__wordmark">
                <span className="brand__mark" aria-hidden="true">
                  ♞
                </span>
                <span>
                  En <em>Passant</em>
                </span>
              </div>
              <p>A calm, serious chess studio. Play, study and review with a plan.</p>
            </div>
            <div className="site-footer__cols">
              <div className="site-footer__col">
                <span className="site-footer__title">Play &amp; study</span>
                <button type="button" onClick={() => go('play')}>
                  Play the computer
                </button>
                <button type="button" onClick={() => go('analyze')}>
                  Game review
                </button>
                <button type="button" onClick={() => go('openings')}>
                  Openings
                </button>
                <button type="button" onClick={() => go('puzzles')}>
                  Puzzles
                </button>
              </div>
              <div className="site-footer__col">
                <span className="site-footer__title">Account</span>
                <button type="button" onClick={() => go('account')}>
                  {user ? 'My account & sync' : 'Sign in'}
                </button>
                <button type="button" onClick={() => go('profile')}>
                  Profile &amp; stats
                </button>
                <button type="button" onClick={() => go('stats')}>
                  Progress
                </button>
                <button type="button" onClick={() => go('pricing')}>
                  Pro membership
                </button>
                <button type="button" onClick={() => go('settings')}>
                  Settings
                </button>
              </div>
              <div className="site-footer__col">
                <span className="site-footer__title">Legal</span>
                {LEGAL_LINKS.map((link) => (
                  <button key={link.page} type="button" onClick={() => go(link.page)}>
                    {link.label}
                  </button>
                ))}
                <button type="button" onClick={openCookieSettings}>
                  Cookie settings
                </button>
              </div>
            </div>
          </div>
          <div className="site-footer__bottom">
            <span>© {new Date().getFullYear()} En Passant. All rights reserved.</span>
            <span className="site-footer__note">
              Stockfish 19 Lite · chess.js · Lichess opening book
            </span>
            <button type="button" className="site-footer__cookie" onClick={openCookieSettings}>
              <Cookie size={14} /> Manage cookies
            </button>
          </div>
        </footer>
      </div>

      <nav className="mobile-nav" aria-label="Quick navigation">
        {NAV_MAIN.map((item) => (
          <button
            key={item.page}
            type="button"
            className={`mobile-nav__item ${page === item.page ? 'mobile-nav__item--active' : ''}`}
            onClick={() => go(item.page)}
            aria-current={page === item.page ? 'page' : undefined}
          >
            {item.icon}
            <span>{item.label.replace('Training', 'Train')}</span>
          </button>
        ))}
      </nav>

      <Modal
        open={installHelp}
        onClose={() => setInstallHelp(false)}
        title="Install En Passant"
        subtitle="En Passant is a progressive web app. It installs straight from your browser."
      >
        <div className="install-help">
          <div className="install-help__row">
            <div className="install-help__num">1</div>
            <div>
              <strong>Chrome, Edge or Android</strong>
              <p>
                Open the browser menu and choose <em>Install app</em> or <em>Add to Home screen</em>.
              </p>
            </div>
          </div>
          <div className="install-help__row">
            <div className="install-help__num">2</div>
            <div>
              <strong>iPhone or iPad (Safari)</strong>
              <p>
                Tap the Share button, then choose <em>Add to Home Screen</em>.
              </p>
            </div>
          </div>
          <div className="install-help__row">
            <div className="install-help__num">3</div>
            <div>
              <strong>Desktop</strong>
              <p>Look for the install icon in the address bar, or use the browser menu.</p>
            </div>
          </div>
          <p className="install-help__note">
            Once installed, En Passant opens in its own window and keeps working without a network
            after the first visit.
          </p>
        </div>
      </Modal>

      <AnalyticsGate />
      <CookieBanner />
    </div>
  );
}
