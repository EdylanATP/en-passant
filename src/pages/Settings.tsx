import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Cpu,
  Download,
  Info,
  Lightbulb,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
  Volume2,
} from 'lucide-react';
import { Board } from '../components/Board';
import { Modal, Toggle } from '../components/ui';
import { useApp } from '../state/AppContext';
import { BOARD_THEMES } from '../data/skills';
import type { AccentTheme, BoardTheme, ThemeMode } from '../types';

const ACCENTS: { id: AccentTheme; name: string; color: string; blurb: string }[] = [
  { id: 'brass', name: 'Brass & Pine', color: '#d7b36a', blurb: 'Warm gold on deep green' },
  { id: 'claret', name: 'Claret & Ink', color: '#df9586', blurb: 'Muted wine on charcoal' },
  { id: 'emerald', name: 'Emerald & Cream', color: '#86cfab', blurb: 'Cool jade on forest' },
];

const PREVIEW_FEN = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7';

export function Settings() {
  const { profile, setSetting, updateName, resetProgress, exportData } = useApp();
  const [name, setName] = useState(profile.name);
  const [saved, setSaved] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [installed, setInstalled] = useState(
    () => window.matchMedia('(display-mode: standalone)').matches,
  );

  useEffect(() => {
    setName(profile.name);
  }, [profile.name]);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const onChange = () => setInstalled(media.matches);
    media.addEventListener?.('change', onChange);
    window.addEventListener('appinstalled', onChange);
    return () => {
      media.removeEventListener?.('change', onChange);
      window.removeEventListener('appinstalled', onChange);
    };
  }, []);

  const saveName = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    updateName(name);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="page-enter settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Settings</span>
          <h2>Make En Passant yours</h2>
          <p>Your profile, board and training preferences are saved on this device.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Profile</span>
                <h3>How should we call you?</h3>
              </div>
              <User size={18} />
            </div>
            <form className="settings-form" onSubmit={saveName}>
              <label htmlFor="profile-name">Display name</label>
              <div className="settings-form__row">
                <input
                  id="profile-name"
                  className="text-input"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setSaved(false);
                  }}
                  maxLength={24}
                  placeholder="Your name"
                />
                <button type="submit" className="btn btn--lime" disabled={!name.trim() || name.trim() === profile.name}>
                  {saved ? <Check size={16} /> : <Save size={16} />}
                  {saved ? 'Saved' : 'Save'}
                </button>
              </div>
              <p className="card__footnote">This name appears in game scores and on your dashboard.</p>
            </form>
            <div className="profile-summary">
              <div>
                <span>Chess rating</span>
                <strong>{profile.rating}</strong>
              </div>
              <div>
                <span>Puzzle rating</span>
                <strong>{profile.puzzleRating}</strong>
              </div>
              <div>
                <span>Experience</span>
                <strong>{profile.xp} XP</strong>
              </div>
              <div>
                <span>Streak</span>
                <strong>{profile.streak} days</strong>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Appearance</span>
                <h3>Light or dark room</h3>
              </div>
              <Monitor size={18} />
            </div>
            <div className="theme-mode-options" role="radiogroup" aria-label="Colour theme">
              {([
                { id: 'dark' as ThemeMode, name: 'Dark room', blurb: 'Pine, brass and cream. Easy on the eyes at night.', icon: Moon },
                { id: 'light' as ThemeMode, name: 'Tournament light', blurb: 'Warm paper, forest green and clear ink for bright rooms.', icon: Sun },
              ]).map((mode) => {
                const active = (profile.settings.theme ?? 'dark') === mode.id;
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`theme-mode-option ${active ? 'theme-mode-option--active' : ''}`}
                    onClick={() => setSetting('theme', mode.id)}
                  >
                    <span className="theme-mode-option__icon">
                      <Icon size={18} />
                    </span>
                    <span className="theme-mode-option__text">
                      <strong>{mode.name}</strong>
                      <small>{mode.blurb}</small>
                    </span>
                    {active && (
                      <span className="theme-option__check">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="card__footnote">You can also switch appearance from the sun or moon button at the top of any page.</p>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Board</span>
                <h3>Choose your colours</h3>
              </div>
              <Palette size={18} />
            </div>
            <div className="theme-layout">
              <div className="theme-preview">
                <Board fen={PREVIEW_FEN} theme={profile.settings.boardTheme} size="md" interactive={false} />
              </div>
              <div className="theme-options">
                {BOARD_THEMES.map((theme) => {
                  const active = profile.settings.boardTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      className={`theme-option ${active ? 'theme-option--active' : ''}`}
                      onClick={() => setSetting('boardTheme', theme.id as BoardTheme)}
                    >
                      <span className="theme-swatch">
                        <i style={{ background: theme.light }} />
                        <i style={{ background: theme.dark }} />
                        <i style={{ background: theme.dark }} />
                        <i style={{ background: theme.light }} />
                      </span>
                      <span className="theme-option__text">
                        <strong>{theme.name}</strong>
                        <small>
                          {theme.light} / {theme.dark}
                        </small>
                      </span>
                      {active && (
                        <span className="theme-option__check">
                          <Check size={14} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Club colours</span>
                <h3>Pick your accent</h3>
              </div>
              <Palette size={18} />
            </div>
            <div className="accent-options">
              {ACCENTS.map((accent) => {
                const active = (profile.settings.accent ?? 'brass') === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    className={`accent-option ${active ? 'accent-option--active' : ''}`}
                    onClick={() => setSetting('accent', accent.id)}
                  >
                    <span
                      className="accent-swatch"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, ${accent.color}, #0c1210 78%)`,
                      }}
                    />
                    <span className="accent-option__text">
                      <strong>{accent.name}</strong>
                      <small>{accent.blurb}</small>
                    </span>
                    {active && (
                      <span className="theme-option__check">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Training</span>
                <h3>Preferences</h3>
              </div>
            </div>
            <div className="setting-list">
              <div className="setting-row">
                <span className="setting-row__icon">
                  <Volume2 size={18} />
                </span>
                <div className="setting-row__text">
                  <strong>Sound effects</strong>
                  <span>Play soft tones for moves, correct answers and errors.</span>
                </div>
                <Toggle
                  checked={profile.settings.sound}
                  onChange={(next) => setSetting('sound', next)}
                  label="Sound effects"
                />
              </div>
              <div className="setting-row">
                <span className="setting-row__icon" style={{ color: '#ffb454' }}>
                  <Lightbulb size={18} />
                </span>
                <div className="setting-row__text">
                  <strong>Hints in games</strong>
                  <span>Allow the Hint button to suggest a move against the computer.</span>
                </div>
                <Toggle
                  checked={profile.settings.showHints}
                  onChange={(next) => setSetting('showHints', next)}
                  label="Hints in games"
                />
              </div>
            </div>
          </section>
        </div>

        <div className="stack gap-16">
          <section className="card card--accent">
            <div className="card__head">
              <div>
                <span className="eyebrow">App</span>
                <h3>{installed ? 'En Passant is installed' : 'Install En Passant as an app'}</h3>
              </div>
              <Smartphone size={18} />
            </div>
            <p className="card__text">
              En Passant is a progressive web app. It installs from the browser, opens in its own
              window and works offline after the first visit.
            </p>
            {installed ? (
              <div className="install-status install-status--done">
                <Check size={16} /> You are using the installed app.
              </div>
            ) : (
              <>
                <button type="button" className="btn btn--lime btn--full" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
                  <Download size={16} /> Use “Get the app” at the top of the page
                </button>
                <ul className="install-steps">
                  <li>
                    <span>1</span>
                    <p>
                      <strong>Android or desktop:</strong> click “Get the app” above, or open the
                      browser menu and choose “Install app”.
                    </p>
                  </li>
                  <li>
                    <span>2</span>
                    <p>
                      <strong>iPhone or iPad:</strong> tap Share in Safari, then “Add to Home Screen”.
                    </p>
                  </li>
                  <li>
                    <span>3</span>
                    <p>
                      <strong>No store needed:</strong> the app updates itself when you open it
                      online.
                    </p>
                  </li>
                </ul>
              </>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Your data</span>
                <h3>Stored on this device</h3>
              </div>
              <ShieldCheck size={18} />
            </div>
            <p className="card__text">
              Your name, progress, games and reviews stay in this browser until you sign in. Sign in from Account to sync them across devices.
              If you choose Pro, Stripe handles the payment and our server stores only your
              subscription status.
            </p>
            <button type="button" className="btn btn--ghost btn--full" onClick={exportData}>
              <Download size={16} /> Export my progress as JSON
            </button>
            <button
              type="button"
              className="btn btn--danger-ghost btn--full"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw size={16} /> Reset all progress
            </button>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">About</span>
                <h3>How En Passant works</h3>
              </div>
              <Info size={18} />
            </div>
            <ul className="about-list">
              <li>
                <span className="about-list__icon">
                  <Cpu size={16} />
                </span>
                <div>
                  <strong>Stockfish 19 Lite</strong>
                  <p>
                    Game review and the sparring opponent use Stockfish compiled to WebAssembly. It
                    runs locally in a worker, so your moves stay private. Stockfish is free software
                    under GPL-3.0.
                  </p>
                </div>
              </li>
              <li>
                <span className="about-list__icon">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <strong>chess.js rules</strong>
                  <p>
                    Legal moves, checkmate, stalemate and draw detection use chess.js, an open-source
                    chess library.
                  </p>
                </div>
              </li>
              <li>
                <span className="about-list__icon">
                  <Lightbulb size={16} />
                </span>
                <div>
                  <strong>Skill estimates</strong>
                  <p>
                                    Skill scores start from your connected rating (or your local rating) and move with your reviewed games. They are estimates, not official ratings.
                  </p>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset all progress?"
        subtitle="This clears your rating, puzzles, games, reviews and opening progress."
      >
        <p className="modal__text">
          This action cannot be undone. Export your progress first if you want to keep a copy.
        </p>
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={() => setResetOpen(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              resetProgress();
              setResetOpen(false);
            }}
          >
            <RotateCcw size={16} /> Reset everything
          </button>
        </div>
      </Modal>
    </div>
  );
}
