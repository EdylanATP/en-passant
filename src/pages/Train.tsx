import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Lightbulb,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { Board, type BoardMove } from '../components/Board';
import { EmptyState, ProgressRing } from '../components/ui';
import { useApp } from '../state/AppContext';
import { TRAINING_CARDS } from '../data/skills';
import { PUZZLES, puzzlesForMode } from '../data/puzzles';
import { OPENINGS } from '../data/openings';
import { parseUci, playSound, uciToSan } from '../lib/chessUtils';
import type { MistakeItem, Puzzle, SkillKey, TrainingMode } from '../types';

const TRAIN_ICONS: Record<string, React.ReactNode> = {
  shield: <Shield size={22} />,
  crown: <Crown size={22} />,
  zap: <Zap size={22} />,
  target: <Target size={22} />,
  refresh: <RefreshCw size={22} />,
  eye: <Eye size={22} />,
};

const VALID_MODES: TrainingMode[] = [
  'blunder',
  'checkmate',
  'tactics',
  'endgame',
  'retry',
  'visualize',
];

function clearTimerRef(ref: { current: number | null }) {
  if (ref.current !== null) {
    window.clearTimeout(ref.current);
    ref.current = null;
  }
}

function SessionShell({
  title,
  tagline,
  color,
  icon,
  progressLabel,
  progressValue,
  solvedCount,
  onExit,
  children,
}: {
  title: string;
  tagline: string;
  color: string;
  icon: React.ReactNode;
  progressLabel: string;
  progressValue: number;
  solvedCount: number;
  onExit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="page-enter">
      <div className="session-head">
        <button type="button" className="text-btn" onClick={onExit}>
          <ArrowLeft size={16} /> Back to training room
        </button>
        <div className="session-head__main">
          <div className="session-head__icon" style={{ color, background: `${color}1c` }}>
            {icon}
          </div>
          <div>
            <h2>{title}</h2>
            <p>{tagline}</p>
          </div>
          <div className="session-head__stats">
            <span className="pill pill--lime">
              <Trophy size={14} /> {solvedCount} solved
            </span>
            <span className="pill">{progressLabel}</span>
          </div>
        </div>
        <div className="bar bar--thin session-head__bar">
          <div className="bar__fill" style={{ width: `${progressValue}%` }} />
        </div>
      </div>
      {children}
    </div>
  );
}

function SessionDone({
  title,
  solved,
  total,
  onRestart,
  onExit,
}: {
  title: string;
  solved: number;
  total: number;
  onRestart: () => void;
  onExit: () => void;
}) {
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
  return (
    <section className="card session-done">
      <ProgressRing value={pct} size={126} stroke={10}>
        <div className="session-done__ring">
          <strong>{solved}</strong>
          <span>of {total}</span>
        </div>
      </ProgressRing>
      <span className="eyebrow">Session complete</span>
      <h3>{pct === 100 ? 'Clean sweep!' : pct >= 60 ? 'Strong session.' : 'Good reps. Go again.'}</h3>
      <p>
        You solved {solved} of {total} {title.toLowerCase()} tasks. Every correct answer added to your
        skill estimate.
      </p>
      <div className="session-done__actions">
        <button type="button" className="btn btn--lime" onClick={onRestart}>
          <RotateCcw size={16} /> Train again
        </button>
        <button type="button" className="btn btn--ghost" onClick={onExit}>
          Back to training room
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Puzzle-based sessions: Blunder Preventer, Checkmate, Tactics, Endgame */
/* ------------------------------------------------------------------ */

function PuzzleSession({
  queue,
  title,
  skill,
  tagline,
  color,
  icon,
  onExit,
}: {
  queue: Puzzle[];
  title: string;
  skill: SkillKey;
  tagline: string;
  color: string;
  icon: React.ReactNode;
  onExit: () => void;
}) {
  const { profile, recordDrill } = useApp();
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [boardFen, setBoardFen] = useState(queue[0]?.fen ?? new Chess().fen());
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<'solving' | 'wrong' | 'solved' | 'revealed'>('solving');
  const [message, setMessage] = useState('Find the best move for the side to move.');
  const [showHint, setShowHint] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const chessRef = useRef(new Chess(queue[0]?.fen ?? new Chess().fen()));
  const timerRef = useRef<number | null>(null);

  const puzzle = queue[index];

  const load = useCallback(
    (nextIndex: number) => {
      clearTimerRef(timerRef);
      const next = queue[nextIndex];
      if (!next) return;
      chessRef.current = new Chess(next.fen);
      setIndex(nextIndex);
      setBoardFen(next.fen);
      setStep(0);
      setStatus('solving');
      setMessage('Find the best move for the side to move.');
      setShowHint(false);
      setWaiting(false);
      setLastMove(null);
      setAttempts(0);
      setHintsUsed(0);
    },
    [queue],
  );

  useEffect(() => {
    return () => clearTimerRef(timerRef);
  }, []);

  const restart = () => {
    setSolvedCount(0);
    setDone(false);
    load(0);
  };

  if (!puzzle) {
    return (
      <SessionShell
        title={title}
        tagline={tagline}
        color={color}
        icon={icon}
        progressLabel="No tasks"
        progressValue={0}
        solvedCount={solvedCount}
        onExit={onExit}
      >
        <EmptyState icon={<Sparkles size={22} />} title="No tasks yet" text="Come back soon." />
      </SessionShell>
    );
  }

  if (done) {
    return (
      <SessionShell
        title={title}
        tagline={tagline}
        color={color}
        icon={icon}
        progressLabel={`${queue.length} of ${queue.length}`}
        progressValue={100}
        solvedCount={solvedCount}
        onExit={onExit}
      >
        <SessionDone title={title} solved={solvedCount} total={queue.length} onRestart={restart} onExit={onExit} />
      </SessionShell>
    );
  }

  const expected = puzzle.solution[step] ?? null;
  const userColor = puzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const side = boardFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const interactive = (status === 'solving' || status === 'wrong') && !waiting && side === userColor;
  const solved = status === 'solved';
  const revealed = status === 'revealed';
  const finished = solved || revealed;
  const expectedFrom = expected ? parseUci(expected).from : null;
  const hintSquares = showHint && expectedFrom ? [expectedFrom] : [];
  const answerArrow = revealed && expected ? expected : null;

  const handleMove = (move: BoardMove): boolean => {
    if (!interactive) return false;
    const chess = chessRef.current;
    let made;
    try {
      made = chess.move({
        from: move.from as Square,
        to: move.to as Square,
        promotion: (move.promotion ?? 'q') as PieceSymbol,
      });
    } catch {
      return false;
    }
    if (!made) return false;
    const played = `${made.from}${made.to}${made.promotion ?? ''}`;
    const isAlternative =
      step === 0 && puzzle.solution.length === 1 && Boolean(puzzle.alternatives?.includes(played));
    if (!expected || (played !== expected && !isAlternative)) {
      chess.undo();
      if (profile.settings.sound) playSound('error');
      setAttempts((value) => value + 1);
      setStatus('wrong');
      setMessage('Not the best move. Look for checks, captures and threats, then try again.');
      return true;
    }

    setShowHint(false);
    setLastMove({ from: made.from, to: made.to });
    setBoardFen(chess.fen());

    if (step === puzzle.solution.length - 1) {
      setStep(step + 1);
      setStatus('solved');
      setMessage(puzzle.explanation);
      setWaiting(false);
      setSolvedCount((value) => value + 1);
      recordDrill(`${title}: ${puzzle.title}`, attempts === 0 && hintsUsed === 0, skill);
      return true;
    }

    setStatus('solving');
    setMessage('Correct! Watch the reply…');
    setWaiting(true);
    setStep(step + 1);
    const replyUci = puzzle.solution[step + 1];
    timerRef.current = window.setTimeout(() => {
      try {
        const reply = chess.move(parseUci(replyUci) as { from: Square; to: Square; promotion?: PieceSymbol });
        setBoardFen(chess.fen());
        setStep(step + 2);
        setLastMove({ from: reply.from, to: reply.to });
        setMessage('Your move. Find the next idea.');
      } catch {
        setMessage('The line could not be replayed. Skip to the next task.');
      }
      setWaiting(false);
    }, 480);
    return true;
  };

  const showOneHint = () => {
    if (finished || waiting) return;
    if (!showHint) setHintsUsed((value) => value + 1);
    setShowHint(true);
    setMessage(puzzle.hint);
  };

  const reveal = () => {
    if (finished || waiting || !expected) return;
    clearTimerRef(timerRef);
    setStatus('revealed');
    setShowHint(true);
    setWaiting(false);
    if (profile.settings.sound) playSound('error');
    setMessage(`The best move was ${uciToSan(boardFen, expected)}. ${puzzle.explanation}`);
  };

  const next = () => {
    if (index + 1 >= queue.length) setDone(true);
    else load(index + 1);
  };

  return (
    <SessionShell
      title={title}
      tagline={tagline}
      color={color}
      icon={icon}
      progressLabel={`Task ${index + 1} of ${queue.length}`}
      progressValue={((index + (finished ? 1 : 0)) / queue.length) * 100}
      solvedCount={solvedCount}
      onExit={onExit}
    >
      <div className="train-session-grid">
        <section className="card drill-board-card">
          <div className="puzzle-top">
            <div className="puzzle-top__title">
              <span className="pill" style={{ color, background: `${color}18` }}>
                {puzzle.tags[0]}
              </span>
              <h3>{title === 'Checkmate Patterns' && !puzzle.title ? puzzle.title : puzzle.title}</h3>
            </div>
            <div className="puzzle-top__meta">
              <span className="pill">Rating {puzzle.rating}</span>
              <span className="pill">{side === 'w' ? 'White to move' : 'Black to move'}</span>
            </div>
          </div>
          <Board
            fen={boardFen}
            orientation={userColor === 'w' ? 'white' : 'black'}
            interactive={interactive}
            onMove={handleMove}
            lastMove={lastMove}
            bestMove={answerArrow}
            hintSquares={hintSquares}
            theme={profile.settings.boardTheme}
            size="lg"
          />
          <div
            className={`puzzle-feedback ${
              solved
                ? 'puzzle-feedback--solved'
                : revealed
                  ? 'puzzle-feedback--revealed'
                  : status === 'wrong'
                    ? 'puzzle-feedback--wrong'
                    : ''
            }`}
            role="status"
          >
            <span className="puzzle-feedback__icon">
              {solved ? <Check size={18} /> : revealed ? <Lightbulb size={18} /> : status === 'wrong' ? <RotateCcw size={18} /> : <Sparkles size={18} />}
            </span>
            <div>
              <strong>
                {solved ? 'Solved!' : revealed ? 'Solution revealed' : status === 'wrong' ? 'Try again' : waiting ? 'Correct move' : 'Your turn'}
              </strong>
              <p>{message}</p>
            </div>
          </div>
          <div className="puzzle-controls">
            <button type="button" className="btn btn--ghost" onClick={showOneHint} disabled={finished || waiting}>
              <Lightbulb size={16} /> Hint
            </button>
            <button type="button" className="btn btn--ghost" onClick={reveal} disabled={finished || waiting}>
              Show answer
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                clearTimerRef(timerRef);
                load(index);
              }}
              disabled={waiting}
            >
              <RotateCcw size={16} /> Reset
            </button>
            <span className="puzzle-controls__spacer" />
            <button type="button" className={`btn ${solved ? 'btn--lime' : 'btn--glass'}`} onClick={next} disabled={waiting}>
              {finished ? 'Next task' : 'Skip task'}
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="puzzle-tags">
            {puzzle.tags.map((tag) => (
              <span key={tag} className="tag">
                {tag}
              </span>
            ))}
          </div>
        </section>

        <aside className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">How this drill works</span>
                <h3>{title}</h3>
              </div>
            </div>
            <p className="card__text">
              {title === 'Blunder Preventer' &&
                'Each position has one move that keeps you safe or wins material. Slow down and check what your opponent threatens before you move.'}
              {title === 'Checkmate Patterns' &&
                'Look for checks first. Cover every escape square, then deliver mate. Pattern recognition comes from repetition.'}
              {title === 'Tactics Lab' &&
                'Scan for forcing moves: checks, captures and threats. Forks, pins and sacrifices decide most club games.'}
              {title === 'Endgame Lab' &&
                'In the endgame, every tempo counts. Push passed pawns, protect your passer with the king, and finish with checkmate.'}
            </p>
            <ul className="tips-list">
              <li>Use checks, captures and threats first.</li>
              <li>Ask what your opponent wants to do.</li>
              <li>Try again after a wrong move. It is part of learning.</li>
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Session progress</span>
                <h3>{solvedCount} of {queue.length} solved</h3>
              </div>
              <Trophy size={18} />
            </div>
            <div className="session-dots">
              {queue.map((item, i) => (
                <span
                  key={item.id}
                  className={`session-dot ${
                    i < index || (i === index && finished) ? 'session-dot--done' : i === index ? 'session-dot--current' : ''
                  }`}
                >
                  {i + 1}
                </span>
              ))}
            </div>
            <p className="card__footnote">Repeated puzzles build your skill estimate. New puzzles keep the challenge fresh.</p>
          </section>
        </aside>
      </div>
    </SessionShell>
  );
}

/* ------------------------------------------------------------------ */
/* Retry Mistakes: positions taken from the player's analyzed games       */
/* ------------------------------------------------------------------ */

function MistakeSession({
  mistakes,
  onExit,
}: {
  mistakes: MistakeItem[];
  onExit: () => void;
}) {
  const { profile, recordDrill } = useApp();
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [status, setStatus] = useState<'solving' | 'wrong' | 'solved' | 'revealed'>('solving');
  const [message, setMessage] = useState('Find the move that was better than the one played in the game.');
  const [boardFen, setBoardFen] = useState(mistakes[0]?.fen ?? new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const chessRef = useRef(new Chess(mistakes[0]?.fen ?? new Chess().fen()));

  const item = mistakes[index];

  const load = (nextIndex: number) => {
    const next = mistakes[nextIndex];
    if (!next) return;
    chessRef.current = new Chess(next.fen);
    setIndex(nextIndex);
    setBoardFen(next.fen);
    setStatus('solving');
    setMessage('Find the move that was better than the one played in the game.');
    setLastMove(null);
    setShowAnswer(false);
  };

  const restart = () => {
    setSolvedCount(0);
    setDone(false);
    load(0);
  };

  const exit = onExit;
  const title = 'Retry Mistakes';
  const tagline = 'Turn your own errors into points';

  if (!item) {
    return (
      <SessionShell
        title={title}
        tagline={tagline}
        color="#f472b6"
        icon={<RefreshCw size={22} />}
        progressLabel="No tasks"
        progressValue={0}
        solvedCount={solvedCount}
        onExit={exit}
      >
        <EmptyState icon={<RefreshCw size={22} />} title="No mistakes saved yet" text="Analyze a game and your key errors will appear here as drills." />
      </SessionShell>
    );
  }

  if (done) {
    return (
      <SessionShell
        title={title}
        tagline={tagline}
        color="#f472b6"
        icon={<RefreshCw size={22} />}
        progressLabel={`${mistakes.length} of ${mistakes.length}`}
        progressValue={100}
        solvedCount={solvedCount}
        onExit={exit}
      >
        <SessionDone title={title} solved={solvedCount} total={mistakes.length} onRestart={restart} onExit={exit} />
      </SessionShell>
    );
  }

  const userColor = item.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const interactive = status === 'solving' || status === 'wrong';
  const solved = status === 'solved';
  const revealed = status === 'revealed';
  const finished = solved || revealed;
  const answerArrow = showAnswer ? item.bestMove : null;

  const handleMove = (move: BoardMove): boolean => {
    if (!interactive) return false;
    const chess = chessRef.current;
    let made;
    try {
      made = chess.move({
        from: move.from as Square,
        to: move.to as Square,
        promotion: (move.promotion ?? 'q') as PieceSymbol,
      });
    } catch {
      return false;
    }
    if (!made) return false;
    const played = `${made.from}${made.to}${made.promotion ?? ''}`;
    if (played !== item.bestMove) {
      chess.undo();
      if (profile.settings.sound) playSound('error');
      setStatus('wrong');
      setMessage(`That was not the fix. In the game, ${item.playedSan} was played. Find a better move.`);
      return true;
    }
    setLastMove({ from: made.from, to: made.to });
    setBoardFen(chess.fen());
    setStatus('solved');
    setMessage(`Correct! ${item.bestSan} was the move the engine wanted. You just fixed a ${item.label} from your game.`);
    setSolvedCount((value) => value + 1);
    recordDrill(`Retry Mistakes: ${item.bestSan}`, true, 'tactics');
    return true;
  };

  const reveal = () => {
    if (finished) return;
    setShowAnswer(true);
    setStatus('revealed');
    setMessage(`The fix was ${item.bestSan}. The game move was ${item.playedSan}.`);
  };

  const next = () => {
    if (index + 1 >= mistakes.length) setDone(true);
    else load(index + 1);
  };

  return (
    <SessionShell
      title={title}
      tagline={tagline}
      color="#f472b6"
      icon={<RefreshCw size={22} />}
      progressLabel={`Task ${index + 1} of ${mistakes.length}`}
      progressValue={((index + (finished ? 1 : 0)) / mistakes.length) * 100}
      solvedCount={solvedCount}
      onExit={exit}
    >
      <div className="train-session-grid">
        <section className="card drill-board-card">
          <div className="puzzle-top">
            <div className="puzzle-top__title">
              <span className="pill" style={{ color: '#f472b6', background: 'rgba(244,114,182,.12)' }}>
                Your game
              </span>
              <h3>Fix the {item.label}</h3>
            </div>
            <div className="puzzle-top__meta">
              <span className="pill">{userColor === 'w' ? 'White to move' : 'Black to move'}</span>
              <span className="pill">{item.opening}</span>
            </div>
          </div>
          <Board
            fen={boardFen}
            orientation={userColor === 'w' ? 'white' : 'black'}
            interactive={interactive}
            onMove={handleMove}
            lastMove={lastMove}
            bestMove={answerArrow}
            theme={profile.settings.boardTheme}
            size="lg"
          />
          <div
            className={`puzzle-feedback ${
              solved ? 'puzzle-feedback--solved' : revealed ? 'puzzle-feedback--revealed' : status === 'wrong' ? 'puzzle-feedback--wrong' : ''
            }`}
            role="status"
          >
            <span className="puzzle-feedback__icon">
              {solved ? <Check size={18} /> : revealed ? <Lightbulb size={18} /> : status === 'wrong' ? <RotateCcw size={18} /> : <Target size={18} />}
            </span>
            <div>
              <strong>{solved ? 'Mistake fixed!' : revealed ? 'Solution revealed' : status === 'wrong' ? 'Try again' : 'Your turn'}</strong>
              <p>{message}</p>
            </div>
          </div>
          <div className="puzzle-controls">
            <button type="button" className="btn btn--ghost" onClick={reveal} disabled={finished}>
              <Lightbulb size={16} /> Show answer
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => load(index)}
            >
              <RotateCcw size={16} /> Reset
            </button>
            <span className="puzzle-controls__spacer" />
            <button type="button" className={`btn ${solved ? 'btn--lime' : 'btn--glass'}`} onClick={next}>
              {finished ? 'Next task' : 'Skip task'}
              <ChevronRight size={16} />
            </button>
          </div>
          <p className="card__footnote">From {item.source}. The game move was {item.playedSan}; the engine preferred {item.bestSan}.</p>
        </section>

        <aside className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Your mistake library</span>
                <h3>{mistakes.length} positions to fix</h3>
              </div>
              <RefreshCw size={18} />
            </div>
            <p className="card__text">
              These positions come from games you reviewed. Seeing them again in a new context helps
              your brain recognise the pattern next time.
            </p>
            <ul className="tips-list">
              <li>First, work out what the opponent threatens.</li>
              <li>Then find a forcing move: check, capture or threat.</li>
              <li>Compare it with the move you played in the game.</li>
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Session progress</span>
                <h3>{solvedCount} of {mistakes.length} fixed</h3>
              </div>
              <Trophy size={18} />
            </div>
            <div className="session-dots">
              {mistakes.map((m, i) => (
                <span
                  key={m.id}
                  className={`session-dot ${i < index || (i === index && finished) ? 'session-dot--done' : i === index ? 'session-dot--current' : ''}`}
                >
                  {i + 1}
                </span>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </SessionShell>
  );
}

/* ------------------------------------------------------------------ */
/* Visualization: study a position, hide it, count your legal moves        */
/* ------------------------------------------------------------------ */

interface VisualQuestion {
  puzzle: Puzzle;
  count: number;
  options: number[];
}

function buildVisualQuestions(): VisualQuestion[] {
  const ids = ['royal-fork', 'absolute-pin', 'back-rank', 'legal-mate', 'smothered-mate'];
  return ids
    .map((id) => PUZZLES.find((p) => p.id === id))
    .filter((p): p is Puzzle => Boolean(p))
    .map((puzzle) => {
      const count = new Chess(puzzle.fen).moves().length;
      const candidates = new Set<number>([count, Math.max(1, count - 1), count + 1, count + 2, count + 3]);
      const options = [...candidates].sort((a, b) => a - b).slice(0, 4);
      if (!options.includes(count)) {
        options[options.length - 1] = count;
        options.sort((a, b) => a - b);
      }
      return { puzzle, count, options };
    });
}

function VisualizationSession({ onExit }: { onExit: () => void }) {
  const { profile, recordDrill } = useApp();
  const questions = useMemo(buildVisualQuestions, []);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'intro' | 'study' | 'answer' | 'result' | 'done'>('intro');
  const [countdown, setCountdown] = useState(5);
  const [selected, setSelected] = useState<number | null>(null);
  const [solvedCount, setSolvedCount] = useState(0);

  const question = questions[index];
  const title = 'Visualization';
  const tagline = 'See the board with your mind’s eye';
  const total = questions.length;

  useEffect(() => {
    if (phase !== 'study') return;
    if (countdown <= 0) {
      setPhase('answer');
      return;
    }
    const id = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [phase, countdown]);

  const startQuestion = (nextIndex: number) => {
    setIndex(nextIndex);
    setSelected(null);
    setCountdown(5);
    setPhase('study');
  };

  const restart = () => {
    setSolvedCount(0);
    setIndex(0);
    setSelected(null);
    setPhase('intro');
  };

  const choose = (option: number) => {
    if (phase !== 'answer' || selected !== null) return;
    setSelected(option);
    setPhase('result');
    if (option === question.count) {
      setSolvedCount((value) => value + 1);
      recordDrill(`Visualization: ${question.puzzle.title}`, true, 'resourcefulness');
      if (profile.settings.sound) playSound('success');
    } else if (profile.settings.sound) {
      playSound('error');
    }
  };

  const next = () => {
    if (index + 1 >= total) setPhase('done');
    else startQuestion(index + 1);
  };

  return (
    <SessionShell
      title={title}
      tagline={tagline}
      color="#60a5fa"
      icon={<Eye size={22} />}
      progressLabel={phase === 'done' ? `${total} of ${total}` : phase === 'intro' ? 'Warm-up' : `Position ${index + 1} of ${total}`}
      progressValue={phase === 'done' ? 100 : phase === 'intro' ? 0 : (index / total) * 100}
      solvedCount={solvedCount}
      onExit={onExit}
    >
      {phase === 'intro' && (
        <section className="card viz-intro">
          <div className="viz-intro__icon">
            <Eye size={30} />
          </div>
          <span className="eyebrow">Visualization drill</span>
          <h3>Look. Hide. Count.</h3>
          <p>
            You get five seconds to study a position. Then the board disappears and you must say
            how many legal moves the side to move has. This trains the board vision you use when
            you calculate ahead.
          </p>
          <div className="viz-steps">
            <div>
              <span>1</span>
              <strong>Study</strong>
              <small>Memorise piece squares and checks.</small>
            </div>
            <div>
              <span>2</span>
              <strong>Hide</strong>
              <small>The board disappears after 5 seconds.</small>
            </div>
            <div>
              <span>3</span>
              <strong>Answer</strong>
              <small>Pick the number of legal moves.</small>
            </div>
          </div>
          <button type="button" className="btn btn--lime btn--lg" onClick={() => startQuestion(0)}>
            <Play size={17} fill="currentColor" /> Start drill
          </button>
        </section>
      )}

      {phase === 'done' && (
        <SessionDone title={title} solved={solvedCount} total={total} onRestart={restart} onExit={onExit} />
      )}

      {(phase === 'study' || phase === 'answer' || phase === 'result') && (
        <div className="train-session-grid">
          <section className="card drill-board-card">
            <div className="puzzle-top">
              <div className="puzzle-top__title">
                <span className="pill" style={{ color: '#60a5fa', background: 'rgba(96,165,250,.14)' }}>
                  Visualization
                </span>
                <h3>{phase === 'result' ? question.puzzle.title : 'Count the legal moves'}</h3>
              </div>
              <div className="puzzle-top__meta">
                {phase === 'study' && (
                  <span className="pill pill--lime">
                    <Sparkles size={13} /> Hide in {Math.max(0, countdown)}s
                  </span>
                )}
                <span className="pill">{question.puzzle.fen.split(' ')[1] === 'b' ? 'Black to move' : 'White to move'}</span>
              </div>
            </div>
            <Board
              fen={question.puzzle.fen}
              orientation="white"
              interactive={false}
              theme={profile.settings.boardTheme}
              size="lg"
              badge={
                phase === 'study' ? (
                  <div className="board-thinking">
                    <Eye size={13} /> Memorise · {Math.max(0, countdown)}s
                  </div>
                ) : null
              }
              overlay={
                phase === 'answer' ? (
                  <div className="blind-overlay">
                    <EyeOff size={34} />
                    <strong>Board hidden</strong>
                    <span>Picture the position. How many legal moves does the side to move have?</span>
                  </div>
                ) : null
              }
            />

            {(phase === 'answer' || phase === 'result') && (
              <>
                <div className="viz-options" role="group" aria-label="Choose the number of legal moves">
                  {question.options.map((option) => {
                    const isCorrect = option === question.count;
                    const isPicked = selected === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        className={`viz-option ${
                          phase === 'result' && isCorrect
                            ? 'viz-option--correct'
                            : phase === 'result' && isPicked
                              ? 'viz-option--wrong'
                              : ''
                        }`}
                        onClick={() => choose(option)}
                        disabled={phase === 'result'}
                      >
                        {option}
                        <span>{option === 1 ? 'move' : 'moves'}</span>
                      </button>
                    );
                  })}
                </div>
                {phase === 'result' && (
                  <>
                    <div className={`puzzle-feedback ${selected === question.count ? 'puzzle-feedback--solved' : 'puzzle-feedback--wrong'}`} role="status">
                      <span className="puzzle-feedback__icon">
                        {selected === question.count ? <Check size={18} /> : <X size={18} />}
                      </span>
                      <div>
                        <strong>
                          {selected === question.count
                            ? 'Correct!'
                            : `Not quite. The answer is ${question.count}.`}
                        </strong>
                        <p>
                          {question.puzzle.title}. The side to move has {question.count} legal moves.
                        </p>
                      </div>
                    </div>
                    <div className="puzzle-controls">
                      <span className="puzzle-controls__spacer" />
                      <button type="button" className="btn btn--lime" onClick={next}>
                        {index + 1 >= total ? 'See results' : 'Next position'}
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            {phase === 'study' && (
              <div className="puzzle-feedback" role="status">
                <span className="puzzle-feedback__icon">
                  <Eye size={18} />
                </span>
                <div>
                  <strong>Study the position</strong>
                  <p>Note the king, the checks, the loose pieces and the pawn structure. The board hides when the timer hits zero.</p>
                </div>
              </div>
            )}
          </section>

          <aside className="stack gap-16">
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Why it helps</span>
                  <h3>Board vision</h3>
                </div>
              </div>
              <p className="card__text">
                Strong players do not need to see every square to know what is legal. They chunk the
                board into familiar patterns. This drill builds that skill one position at a time.
              </p>
              <ul className="tips-list">
                <li>Start with the king: where can it move?</li>
                <li>Check for pins and checks before you count.</li>
                <li>Knights have at most eight moves. Count them separately.</li>
              </ul>
            </section>
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Session progress</span>
                  <h3>{solvedCount} of {total} correct</h3>
                </div>
                <Trophy size={18} />
              </div>
              <div className="session-dots">
                {questions.map((q, i) => (
                  <span
                    key={q.puzzle.id}
                    className={`session-dot ${i < index || (i === index && phase === 'result') ? 'session-dot--done' : i === index ? 'session-dot--current' : ''}`}
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </SessionShell>
  );
}

/* ------------------------------------------------------------------ */
/* Training room page                                                      */
/* ------------------------------------------------------------------ */

export function Train() {
  const { profile, pageParam, navigate } = useApp();
  const mode = VALID_MODES.includes(pageParam as TrainingMode) ? (pageParam as TrainingMode) : null;
  const card = TRAINING_CARDS.find((c) => c.mode === mode) ?? null;
  const queue = useMemo(() => {
    if (!mode || mode === 'retry' || mode === 'visualize') return [];
    return puzzlesForMode(mode);
  }, [mode]);

  const retryMistakes = useMemo(() => profile.mistakes.slice(0, 12), [profile.mistakes]);
  const exit = () => navigate('train');

  if (!mode || !card) {
    const weakest = Object.entries(profile.skills).sort((a, b) => a[1] - b[1])[0][0] as SkillKey;
    const recommended = TRAINING_CARDS.find((c) => c.skill === weakest) ?? TRAINING_CARDS[0];
    const weekTraining = profile.activities.filter(
      (a) => a.kind === 'training' && Date.now() - new Date(a.date).getTime() < 7 * 86400000,
    ).length;

    return (
      <div className="page-enter">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Training room</span>
            <h2>Train the skill that costs you points</h2>
            <p>Choose a drill. Each session is short, focused and built from positions checked by Stockfish.</p>
          </div>
          <div className="heading-actions">
            <span className="pill pill--lime">
              <Sparkles size={14} /> {weekTraining} drills this week
            </span>
          </div>
        </div>

        <div className="train-grid">
          {TRAINING_CARDS.map((item) => {
            const isRecommended = item.mode === recommended.mode;
            return (
              <button
                key={item.mode}
                type="button"
                className={`train-card ${isRecommended ? 'train-card--recommended' : ''}`}
                onClick={() => navigate('train', item.mode)}
              >
                <div className="train-card__top">
                  <span className="train-card__icon" style={{ color: item.color, background: `${item.color}1a` }}>
                    {TRAIN_ICONS[item.icon]}
                  </span>
                  {isRecommended && <span className="pill pill--lime">Recommended</span>}
                </div>
                <h3>{item.name}</h3>
                <span className="train-card__tagline">{item.tagline}</span>
                <p>{item.description}</p>
                <div className="train-card__foot">
                  <span>
                    {item.mode === 'retry'
                      ? `${profile.mistakes.length} saved mistakes`
                      : item.mode === 'visualize'
                        ? '5 positions · 1 minute'
                        : `${puzzlesForMode(item.mode).length} positions`}
                  </span>
                  <span className="train-card__start">
                    Start <ChevronRight size={15} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <section className="card opening-promo">
          <div className="opening-promo__icon">
            <BookOpen size={24} />
          </div>
          <div className="opening-promo__copy">
            <span className="eyebrow">Opening Improver</span>
            <h3>Learn your openings move by move</h3>
            <p>
              Pick a line, study the ideas and then replay it from memory against the trainer. Your
              progress is saved for every opening.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--lime"
            onClick={() => navigate('openings', OPENINGS[0].id)}
          >
            Open the trainer <ChevronRight size={16} />
          </button>
        </section>

        <section className="card train-empty-note">
          <div>
            <span className="eyebrow">More ways to train</span>
            <h3>Puzzle Rush and game review</h3>
            <p>
              Try a three-minute Puzzle Rush for speed, or review one of your games and send the
              mistakes straight into Retry Mistakes.
            </p>
          </div>
          <div className="heading-actions">
            <button type="button" className="btn btn--ghost" onClick={() => navigate('puzzles')}>
              <Zap size={16} /> Puzzle Rush
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => navigate('analyze')}>
              <Target size={16} /> Review a game
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (mode === 'retry') {
    if (retryMistakes.length === 0) {
      return (
        <div className="page-enter">
          <div className="session-head">
            <button type="button" className="text-btn" onClick={exit}>
              <ArrowLeft size={16} /> Back to training room
            </button>
          </div>
          <EmptyState
            icon={<RefreshCw size={26} />}
            title="No mistakes saved yet"
            text="Review a game with the engine. Every inaccuracy, mistake and blunder becomes a position you can retry here."
            action={
              <div className="heading-actions">
                <button type="button" className="btn btn--lime" onClick={() => navigate('analyze')}>
                  <Target size={16} /> Review a game
                </button>
                <button type="button" className="btn btn--ghost" onClick={exit}>
                  Back to training room
                </button>
              </div>
            }
          />
        </div>
      );
    }
    return <MistakeSession mistakes={retryMistakes} onExit={exit} />;
  }

  if (mode === 'visualize') {
    return <VisualizationSession onExit={exit} />;
  }

  return (
    <PuzzleSession
      key={mode}
      queue={queue}
      title={card.name}
      tagline={card.tagline}
      skill={card.skill}
      color={card.color}
      icon={TRAIN_ICONS[card.icon]}
      onExit={exit}
    />
  );
}
