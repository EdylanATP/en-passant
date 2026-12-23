import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  Check,
  ChevronRight,
  Clock,
  Lightbulb,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { Board, type BoardMove } from '../components/Board';
import { Modal } from '../components/ui';
import { useApp } from '../state/AppContext';
import { PUZZLES } from '../data/puzzles';
import { THEME_META } from '../data/skills';
import { parseUci, playSound, uciToSan } from '../lib/chessUtils';
import type { Puzzle, PuzzleTheme } from '../types';

type PuzzleStatus = 'solving' | 'wrong' | 'solved' | 'revealed';
type Filter = 'all' | PuzzleTheme;

const RUSH_SECONDS = 180;

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function Puzzles() {
  const { profile, pageParam, recordPuzzle } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [puzzle, setPuzzle] = useState<Puzzle>(() => {
    const wanted = PUZZLES.find((p) => p.id === pageParam);
    const unsolved = PUZZLES.find((p) => !profile.solvedPuzzleIds.includes(p.id));
    return wanted ?? unsolved ?? PUZZLES[0];
  });
  const [boardFen, setBoardFen] = useState(puzzle.fen);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<PuzzleStatus>('solving');
  const [message, setMessage] = useState('Find the best move for the side to move.');
  const [attempts, setAttempts] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [seconds, setSeconds] = useState(0);

  const [rushActive, setRushActive] = useState(false);
  const [rushLeft, setRushLeft] = useState(RUSH_SECONDS);
  const [rushSolved, setRushSolved] = useState(0);
  const [rushBest, setRushBest] = useState(() => {
    try {
      return (
        Number(localStorage.getItem('enpassant:rush-best') ?? localStorage.getItem('chesspilot:rush-best') ?? 0) || 0
      );
    } catch {
      return 0;
    }
  });
  const [rushResult, setRushResult] = useState<{ solved: number; best: number } | null>(null);

  const chessRef = useRef(new Chess());
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const loadPuzzle = useCallback((next: Puzzle) => {
    clearTimer();
    const chess = new Chess(next.fen);
    chessRef.current = chess;
    setPuzzle(next);
    setBoardFen(next.fen);
    setStep(0);
    setStatus('solving');
    setMessage('Find the best move for the side to move.');
    setAttempts(0);
    setHintsUsed(0);
    setShowHint(false);
    setWaiting(false);
    setLastMove(null);
    setSeconds(0);
  }, []);

  useEffect(() => {
    if (!pageParam) return;
    const wanted = PUZZLES.find((p) => p.id === pageParam);
    if (wanted) loadPuzzle(wanted);
  }, [pageParam, loadPuzzle]);

  useEffect(() => {
    return () => clearTimer();
  }, []);

  // Practice timer.
  useEffect(() => {
    if (rushActive || status === 'solved' || status === 'revealed') return;
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [rushActive, status, puzzle.id]);

  const finishRush = useCallback(
    (score: number) => {
      clearTimer();
      setRushActive(false);
      setWaiting(false);
      const best = Math.max(rushBest, score);
      setRushBest(best);
      try {
        localStorage.setItem('enpassant:rush-best', String(best));
        localStorage.removeItem('chesspilot:rush-best');
      } catch {
        // ignore storage failures
      }
      setRushResult({ solved: score, best });
    },
    [rushBest],
  );

  // Rush countdown.
  useEffect(() => {
    if (!rushActive) return;
    const id = window.setInterval(() => setRushLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [rushActive]);

  useEffect(() => {
    if (rushActive && rushLeft === 0) finishRush(rushSolved);
  }, [rushLeft, rushActive, rushSolved, finishRush]);

  const startRush = () => {
    clearTimer();
    setRushResult(null);
    setRushSolved(0);
    setRushLeft(RUSH_SECONDS);
    setRushActive(true);
    loadPuzzle(PUZZLES[0]);
  };

  const filtered = useMemo(
    () => (filter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.theme === filter)),
    [filter],
  );

  const expected = puzzle.solution[step] ?? null;
  const userColor = puzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const side = boardFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const interactive =
    !rushResult && (status === 'solving' || status === 'wrong') && !waiting && side === userColor;
  const solved = status === 'solved';
  const revealed = status === 'revealed';
  const finished = solved || revealed;
  const expectedFrom = expected ? parseUci(expected).from : null;
  const hintSquares =
    showHint && expectedFrom ? [expectedFrom, ...(revealed && expected ? [parseUci(expected).to] : [])] : [];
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
      setMessage('Not the move. Look for checks, captures and threats, then try again.');
      return true;
    }

    setShowHint(false);
    setLastMove({ from: made.from, to: made.to });
    setBoardFen(chess.fen());

    // The user's move is the final move of the puzzle.
    if (step === puzzle.solution.length - 1) {
      setStep(step + 1);
      setStatus('solved');
      setMessage(puzzle.explanation);
      setWaiting(false);
      recordPuzzle(puzzle, attempts === 0 && hintsUsed === 0, seconds * 1000);
      if (rushActive) {
        setRushSolved((value) => value + 1);
        timerRef.current = window.setTimeout(() => {
          const index = PUZZLES.findIndex((p) => p.id === puzzle.id);
          loadPuzzle(PUZZLES[(index + 1) % PUZZLES.length]);
        }, 800);
      }
      return true;
    }

    // Correct move, but the puzzle continues with a forced reply.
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
        setMessage('The puzzle line could not be replayed. Try the next puzzle.');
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

  const revealAnswer = () => {
    if (finished || waiting || !expected) return;
    clearTimer();
    setStatus('revealed');
    setShowHint(true);
    setWaiting(false);
    if (profile.settings.sound) playSound('error');
    setMessage(`The best move was ${uciToSan(boardFen, expected)}. ${puzzle.explanation}`);
  };

  const nextPuzzle = () => {
    const pool = rushActive ? PUZZLES : filtered;
    const index = pool.findIndex((p) => p.id === puzzle.id);
    const next = pool[(index + 1 + pool.length) % pool.length] ?? PUZZLES[0];
    loadPuzzle(next);
  };

  const resetPuzzle = () => {
    loadPuzzle(puzzle);
  };

  const onSelectFromList = (next: Puzzle) => {
    if (rushActive) return;
    loadPuzzle(next);
  };

  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Puzzle trainer</span>
          <h2>Sharpen your tactical eye</h2>
          <p>Find the winning move. Every puzzle is checked by an engine and comes with a clear explanation.</p>
        </div>
        <div className="heading-actions">
          {rushActive ? (
            <button type="button" className="btn btn--danger-ghost" onClick={() => finishRush(rushSolved)}>
              <X size={16} />
              End Rush
            </button>
          ) : (
            <button type="button" className="btn btn--lime" onClick={startRush}>
              <Zap size={16} />
              Puzzle Rush
            </button>
          )}
        </div>
      </div>

      {rushActive && (
        <div className="rush-bar">
          <div className="rush-bar__item">
            <Timer size={18} />
            <div>
              <span>Time left</span>
              <strong className={rushLeft <= 30 ? 'text-danger' : ''}>{formatTime(rushLeft)}</strong>
            </div>
          </div>
          <div className="rush-bar__item">
            <Zap size={18} />
            <div>
              <span>Solved</span>
              <strong>{rushSolved}</strong>
            </div>
          </div>
          <div className="rush-bar__item">
            <Trophy size={18} />
            <div>
              <span>Best</span>
              <strong>{Math.max(rushBest, rushSolved)}</strong>
            </div>
          </div>
          <p>Solve as many puzzles as you can in 3 minutes. There is no penalty for a wrong move.</p>
        </div>
      )}

      <div className="puzzles-grid">
        <section className="card puzzle-board-card">
          <div className="puzzle-top">
            <div className="puzzle-top__title">
              <span
                className="pill"
                style={{
                  color: THEME_META[puzzle.theme].color,
                  background: `${THEME_META[puzzle.theme].color}18`,
                }}
              >
                {THEME_META[puzzle.theme].label}
              </span>
              <h3>{puzzle.title}</h3>
            </div>
            <div className="puzzle-top__meta">
              <span className="pill">
                <Sparkles size={13} /> {puzzle.rating}
              </span>
              <span className="pill">
                <Clock size={13} /> {formatTime(seconds)}
              </span>
            </div>
          </div>

          <div className="puzzle-board-wrap">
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
              badge={
                rushActive ? (
                  <div className="board-thinking board-thinking--rush">
                    <Zap size={13} /> Rush · {rushSolved} solved
                  </div>
                ) : undefined
              }
            />
          </div>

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
                {solved
                  ? 'Solved!'
                  : revealed
                    ? 'Solution revealed'
                    : status === 'wrong'
                      ? 'Try again'
                      : waiting
                        ? 'Correct move'
                        : 'Your turn'}
              </strong>
              <p>{message}</p>
            </div>
          </div>

          <div className="puzzle-controls">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={showOneHint}
              disabled={finished || waiting}
            >
              <Lightbulb size={16} />
              Hint
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={revealAnswer}
              disabled={finished || waiting}
            >
              Show answer
            </button>
            <button type="button" className="btn btn--ghost" onClick={resetPuzzle} disabled={waiting}>
              <RotateCcw size={16} />
              Reset
            </button>
            <span className="puzzle-controls__spacer" />
            {!rushActive && (
              <button type="button" className="btn btn--glass" onClick={nextPuzzle} disabled={waiting}>
                <SkipForward size={16} />
                Skip
              </button>
            )}
            <button
              type="button"
              className={`btn ${solved ? 'btn--lime' : 'btn--ghost'}`}
              onClick={nextPuzzle}
              disabled={waiting}
            >
              {rushActive ? 'Next puzzle' : 'Next'}
              <ChevronRight size={16} />
            </button>
          </div>
          {!rushActive && (
            <div className="puzzle-tags">
              {puzzle.tags.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </section>

        <aside className="stack gap-16">
          {rushActive ? (
            <section className="card rush-card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Puzzle Rush</span>
                  <h3>Three minutes. As many as you can.</h3>
                </div>
                <span className="pill pill--lime">Live</span>
              </div>
              <div className="rush-card__score">
                <div>
                  <strong>{rushSolved}</strong>
                  <span>solved this run</span>
                </div>
                <div>
                  <strong>{formatTime(rushLeft)}</strong>
                  <span>time remaining</span>
                </div>
              </div>
              <p className="card__text">
                The next puzzle loads as soon as you solve one. A wrong move costs a little time, so
                trust your first idea.
              </p>
              <button type="button" className="btn btn--ghost btn--full" onClick={() => finishRush(rushSolved)}>
                Finish run
              </button>
            </section>
          ) : (
            <>
              <section className="card puzzle-list-card">
                <div className="card__head">
                  <div>
                    <span className="eyebrow">Puzzle set</span>
                    <h3>{PUZZLES.length} engine-checked puzzles</h3>
                  </div>
                  <span className="pill">
                    {profile.solvedPuzzleIds.length}/{PUZZLES.length} solved
                  </span>
                </div>
                <div className="filter-row">
                  {(['all', 'mate', 'tactics', 'endgame', 'defense'] as Filter[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`filter-chip ${filter === item ? 'filter-chip--active' : ''}`}
                      onClick={() => setFilter(item)}
                    >
                      {item === 'all' ? 'All' : THEME_META[item].label}
                    </button>
                  ))}
                </div>
                <div className="puzzle-list">
                  {filtered.map((item) => {
                    const isDone = profile.solvedPuzzleIds.includes(item.id);
                    const active = item.id === puzzle.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`puzzle-list__item ${active ? 'puzzle-list__item--active' : ''}`}
                        onClick={() => onSelectFromList(item)}
                      >
                        <span
                          className={`puzzle-list__check ${isDone ? 'puzzle-list__check--done' : ''}`}
                          style={!isDone ? { borderColor: `${THEME_META[item.theme].color}66` } : undefined}
                        >
                          {isDone ? <Check size={13} /> : <Play size={12} />}
                        </span>
                        <span className="puzzle-list__text">
                          <strong>{item.title}</strong>
                          <small>
                            {THEME_META[item.theme].label} · Rating {item.rating}
                          </small>
                        </span>
                        <ChevronRight size={15} className="puzzle-list__arrow" />
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="card">
                <div className="card__head">
                  <div>
                    <span className="eyebrow">Your puzzle stats</span>
                    <h3>Keep the streak alive</h3>
                  </div>
                </div>
                <div className="mini-stats">
                  <div>
                    <span>Puzzle rating</span>
                    <strong>{profile.puzzleRating}</strong>
                  </div>
                  <div>
                    <span>Solved</span>
                    <strong>{profile.solvedPuzzleIds.length}</strong>
                  </div>
                  <div>
                    <span>Rush best</span>
                    <strong>{rushBest}</strong>
                  </div>
                </div>
                <p className="card__footnote">
                  Solve without a hint on the first try for the biggest rating gain.
                </p>
              </section>
            </>
          )}
        </aside>
      </div>

      <Modal
        open={Boolean(rushResult)}
        onClose={() => setRushResult(null)}
        title="Puzzle Rush complete"
        subtitle="Three minutes of pure tactics."
      >
        {rushResult && (
          <div className="rush-result">
            <div className="rush-result__score">
              <span>You solved</span>
              <strong>{rushResult.solved}</strong>
              <span>{rushResult.solved === 1 ? 'puzzle' : 'puzzles'}</span>
            </div>
            <div className="rush-result__best">
              <Trophy size={16} /> Personal best: {rushResult.best}
            </div>
            <div className="rush-result__actions">
              <button
                type="button"
                className="btn btn--lime"
                onClick={() => {
                  setRushResult(null);
                  startRush();
                }}
              >
                <Play size={16} fill="currentColor" />
                Play again
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setRushResult(null)}>
                Back to puzzles
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
