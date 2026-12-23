import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock3,
  Crown,
  Dumbbell,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { Board } from '../components/Board';
import { useApp } from '../state/AppContext';
import type { Page } from '../types';

const HERO_FEN = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7';

const FEATURES: {
  icon: typeof Clock3;
  title: string;
  text: string;
  cta: string;
  page: Page;
}[] = [
  {
    icon: Clock3,
    title: 'Play with real clocks',
    text: 'A Stockfish sparring partner at four levels, real chess clocks, capture counts and a board that works with drag, tap or keyboard.',
    cta: 'Start a game',
    page: 'play',
  },
  {
    icon: BarChart3,
    title: 'Review every move',
    text: 'Stockfish grades all moves from brilliant to blunder, draws the best-move arrow, and explains the idea behind each decision.',
    cta: 'Open game review',
    page: 'analyze',
  },
  {
    icon: BookOpen,
    title: 'Know your openings',
    text: 'Search 3,800+ Lichess opening lines, step through each move with clear notes and replay lines from memory with the trainer.',
    cta: 'Explore the book',
    page: 'openings',
  },
  {
    icon: Puzzle,
    title: 'Train with purpose',
    text: 'Tactics, endgames and checkmate patterns. Blunder drills turn your own game mistakes into a personal practice set.',
    cta: 'Solve a puzzle',
    page: 'puzzles',
  },
];

export function Home() {
  const { profile, navigate } = useApp();
  const games = profile.games.length;
  const reviews = profile.analyses.length;
  const puzzles = profile.solvedPuzzleIds.length;
  const openings = Object.keys(profile.openingProgress).length;
  const hasActivity = games + reviews + puzzles + openings > 0;

  return (
    <div className="home-page page-enter">
      <section className="landing-hero">
        <div className="landing-hero__copy">
          <span className="eyebrow">The chess atelier</span>
          <h1>
            Play with intent.
            <br />
            <em>Study with a plan.</em>
          </h1>
          <p className="landing-hero__lead">
            A calm, serious chess studio for players who want to improve. Spar with a chess engine,
            learn the opening book, and get clear reviews that explain every move.
          </p>
          <div className="landing-hero__actions">
            <button type="button" className="btn btn--lime btn--lg" onClick={() => navigate('play')}>
              Play the computer <ArrowRight size={17} />
            </button>
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => navigate('analyze')}>
              <BarChart3 size={17} /> Review a game
            </button>
          </div>
          <ul className="landing-hero__points">
            <li>
              <ShieldCheck size={15} /> Runs on your device. Accounts optional.
            </li>
            <li>
              <Sparkles size={15} /> Stockfish 19 Lite review engine.
            </li>
            <li>
              <BookOpen size={15} /> 3,800+ opening lines.
            </li>
          </ul>
        </div>

        <div className="landing-hero__visual" aria-hidden="true">
          <div className="landing-hero__board">
            <Board
              fen={HERO_FEN}
              orientation="white"
              interactive={false}
              theme={profile.settings.boardTheme}
              size="lg"
              lastMove={{ from: 'b1', to: 'c3' }}
              bestMove="c1g5"
            />
          </div>
          <div className="landing-float landing-float--one">
            <span className="landing-float__icon">
              <Target size={16} />
            </span>
            <div>
              <strong>Bg5</strong>
              <span>Best move · +0.4</span>
            </div>
          </div>
          <div className="landing-float landing-float--two">
            <span className="landing-float__icon">
              <Sparkles size={16} />
            </span>
            <div>
              <strong>Every move explained</strong>
              <span>Clear notes, no engine spam</span>
            </div>
          </div>
        </div>
      </section>

      {hasActivity && (
        <section className="landing-stats" aria-label="Your progress so far">
          <div>
            <strong>{games}</strong>
            <span>Games played</span>
          </div>
          <div>
            <strong>{reviews}</strong>
            <span>Game reviews</span>
          </div>
          <div>
            <strong>{puzzles}</strong>
            <span>Puzzles solved</span>
          </div>
          <div>
            <strong>{openings}</strong>
            <span>Opening lines learned</span>
          </div>
          <button type="button" className="text-btn" onClick={() => navigate('profile')}>
            Open profile <ArrowRight size={14} />
          </button>
        </section>
      )}

      <section className="landing-section">
        <div className="landing-section__head">
          <span className="eyebrow">Everything in one studio</span>
          <h2>Train the whole game, not just tactics.</h2>
          <p>Four connected rooms. Your games, mistakes and opening lines feed the next session.</p>
        </div>
        <div className="landing-features">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article className="landing-feature" key={feature.title}>
                <span className="landing-feature__icon">
                  <Icon size={20} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
                <button type="button" className="text-btn" onClick={() => navigate(feature.page)}>
                  {feature.cta} <ArrowRight size={14} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="landing-section landing-how">
        <div className="landing-section__head">
          <span className="eyebrow">A simple loop</span>
          <h2>Play. Review. Drill. Repeat.</h2>
        </div>
        <ol className="landing-steps">
          <li>
            <span className="landing-steps__num">01</span>
            <div>
              <h3>Play a real game</h3>
              <p>Pick a level and a clock. Use hints if you want. The game is saved if you refresh.</p>
            </div>
          </li>
          <li>
            <span className="landing-steps__num">02</span>
            <div>
              <h3>Review the turning points</h3>
              <p>See where the evaluation swung, what the best move was and why it worked.</p>
            </div>
          </li>
          <li>
            <span className="landing-steps__num">03</span>
            <div>
              <h3>Turn mistakes into drills</h3>
              <p>Your blunders become training positions. Solve them until the pattern is automatic.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="landing-pro">
        <div className="landing-pro__copy">
          <span className="eyebrow">
            <Crown size={13} /> En Passant Pro
          </span>
          <h2>Go deeper when you are ready.</h2>
          <p>
            Free accounts get three full game reviews a day. Pro adds unlimited reviews, deeper
            Stockfish analysis and a Pro badge for your studio.
          </p>
          <div className="landing-pro__actions">
            <button type="button" className="btn btn--lime" onClick={() => navigate('pricing')}>
              <Crown size={16} /> See Pro membership
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => navigate('puzzles')}>
              <Dumbbell size={16} /> Try a puzzle first
            </button>
          </div>
        </div>
        <ul className="landing-pro__list">
          <li>Unlimited game reviews</li>
          <li>Deep review mode with a longer Stockfish search</li>
          <li>Keeps the core studio free for everyone</li>
          <li>Cancel any time from the customer portal</li>
        </ul>
      </section>

      <section className="landing-final">
        <span className="eyebrow">Ready when you are</span>
        <h2>Your next game is waiting.</h2>
        <p>No sign-up wall. Start at the board and see where your game can go.</p>
        <button type="button" className="btn btn--lime btn--lg" onClick={() => navigate('play')}>
          Play the computer <ArrowRight size={17} />
        </button>
      </section>
    </div>
  );
}
