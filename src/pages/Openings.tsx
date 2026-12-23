import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { Board, type BoardMove } from '../components/Board';
import { useApp } from '../state/AppContext';
import { OPENINGS } from '../data/openings';
import { playSound } from '../lib/chessUtils';
import { getOpeningMoveNotes } from '../lib/moveExplain';
import type { Opening } from '../types';

function fenAfter(moves: string[], plies: number): { fen: string; lastMove: { from: string; to: string } | null } {
  const chess = new Chess();
  let lastMove: { from: string; to: string } | null = null;
  for (let i = 0; i < Math.min(plies, moves.length); i++) {
    try {
      const made = chess.move(moves[i]);
      lastMove = { from: made.from, to: made.to };
    } catch {
      break;
    }
  }
  return { fen: chess.fen(), lastMove };
}

function sanToUci(fen: string, san: string): string | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move(san);
    return `${move.from}${move.to}${move.promotion ?? ''}`;
  } catch {
    return null;
  }
}

export function Openings() {
  const { profile, pageParam, completeOpening } = useApp();
  const initial =
    OPENINGS.find((o) => o.id === pageParam) ??
    OPENINGS.find((o) => (profile.openingProgress[o.id] ?? 0) < o.moves.length) ??
    OPENINGS[0];
  const [selectedId, setSelectedId] = useState(initial.id);
  const [step, setStep] = useState(initial.moves.length);
  const [training, setTraining] = useState(false);
  const [trainingDone, setTrainingDone] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [trainIndex, setTrainIndex] = useState(0);
  const [trainFen, setTrainFen] = useState(() => new Chess().fen());
  const [trainLastMove, setTrainLastMove] = useState<{ from: string; to: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [query, setQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | 'White' | 'Black'>('all');
  const [visibleCount, setVisibleCount] = useState(60);

  const filteredOpenings = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return OPENINGS.filter((item) => {
      if (sideFilter !== 'all' && item.side !== sideFilter) return false;
      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) ||
        item.eco.toLowerCase().includes(needle) ||
        item.moves.join(' ').toLowerCase().includes(needle)
      );
    });
  }, [query, sideFilter]);

  useEffect(() => {
    setVisibleCount(60);
  }, [query, sideFilter]);

  const chessRef = useRef(new Chess());
  const opening = OPENINGS.find((o) => o.id === selectedId) ?? OPENINGS[0];
  const userColor: 'w' | 'b' = opening.side === 'White' ? 'w' : 'b';
  const orientation = opening.side === 'Black' ? 'black' : 'white';
  const learned = profile.openingProgress[opening.id] ?? 0;
  const mastered = learned >= opening.moves.length;

  useEffect(() => {
    if (!pageParam) return;
    const requested = OPENINGS.find((o) => o.id === pageParam);
    if (!requested) return;
    setSelectedId(requested.id);
    setStep(requested.moves.length);
    setTraining(false);
    setTrainingDone(false);
    setWaiting(false);
    setShowHint(false);
  }, [pageParam]);

  const preview = useMemo(() => fenAfter(opening.moves, step), [opening, step]);
  const moveNotes = useMemo(() => getOpeningMoveNotes(opening), [opening]);
  const activeNoteIndex = training ? (trainIndex > 0 ? trainIndex - 1 : -1) : step - 1;
  const activeNote = activeNoteIndex >= 0 ? moveNotes[activeNoteIndex] ?? null : null;
  const activeMove = activeNoteIndex >= 0 ? opening.moves[activeNoteIndex] ?? null : null;
  const activeMoveLabel =
    activeNoteIndex >= 0 && activeMove
      ? `${Math.floor(activeNoteIndex / 2) + 1}${activeNoteIndex % 2 === 0 ? '.' : '…'} ${activeMove}`
      : 'Starting position';

  const displayFen = training ? trainFen : preview.fen;
  const lastMove = training ? trainLastMove : preview.lastMove;
  const currentTurn: 'w' | 'b' = displayFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const expectedSan = training && !trainingDone ? opening.moves[trainIndex] : null;
  const hintUci =
    training && showHint && expectedSan && currentTurn === userColor
      ? sanToUci(trainFen, expectedSan)
      : null;
  const interactive = training && !trainingDone && !waiting && currentTurn === userColor;

  // Arrow keys step through the line while previewing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (training) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStep((value) => Math.max(0, value - 1));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setStep((value) => Math.min(opening.moves.length, value + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [training, opening.moves.length]);

  const selectOpening = (next: Opening) => {
    setSelectedId(next.id);
    setStep(next.moves.length);
    setTraining(false);
    setTrainingDone(false);
    setWaiting(false);
    setShowHint(false);
    setFeedback('');
    window.history.replaceState(null, '', `#/openings/${next.id}`);
  };

  const startTraining = (target: Opening = opening) => {
    const chess = new Chess();
    chessRef.current = chess;
    setSelectedId(target.id);
    setTraining(true);
    setTrainingDone(false);
    setWaiting(false);
    setShowHint(false);
    setTrainIndex(0);
    setTrainFen(chess.fen());
    setTrainLastMove(null);
    setFeedback(
      target.side === 'White'
        ? 'Your move. Play the opening from memory.'
        : 'Watch your opponent’s first move, then play your reply.',
    );
    window.history.replaceState(null, '', `#/openings/${target.id}`);
  };

  const stopTraining = () => {
    setTraining(false);
    setTrainingDone(false);
    setWaiting(false);
    setShowHint(false);
    setFeedback('');
    setStep(opening.moves.length);
  };

  // The trainer plays the opponent's moves after a short pause.
  useEffect(() => {
    if (!training || trainingDone) return;
    const chess = chessRef.current;
    if (chess.turn() === userColor) return;
    const san = opening.moves[trainIndex];
    if (!san) return;
    setWaiting(true);
    const currentIndex = trainIndex;
    const timer = window.setTimeout(() => {
      try {
        const made = chess.move(san);
        setTrainFen(chess.fen());
        setTrainLastMove({ from: made.from, to: made.to });
        setTrainIndex(currentIndex + 1);
        setFeedback('Your move. What comes next in the line?');
      } catch {
        setFeedback('This line could not be replayed. Restart the drill.');
        setTrainingDone(true);
      }
      setWaiting(false);
    }, 650);
    return () => window.clearTimeout(timer);
    // waiting is intentionally not a dependency: it only pauses the board while the timer runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [training, trainingDone, trainIndex, trainFen, opening, userColor]);

  const handleBoardMove = (move: BoardMove): boolean => {
    if (!interactive || !expectedSan) return false;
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

    if (made.san !== expectedSan) {
      chess.undo();
      if (profile.settings.sound) playSound('error');
      setShowHint(false);
      setFeedback(`Not in this line. Try to recall the main idea: ${opening.ideas[0].toLowerCase()}`);
      return true;
    }

    const nextIndex = trainIndex + 1;
    setTrainFen(chess.fen());
    setTrainLastMove({ from: made.from, to: made.to });
    setTrainIndex(nextIndex);
    setShowHint(false);

    if (nextIndex >= opening.moves.length) {
      setTrainingDone(true);
      setWaiting(false);
      setFeedback('Line complete! You played every move from memory.');
      completeOpening(opening, opening.moves.length);
      if (profile.settings.sound) playSound('success');
      return true;
    }

    if (profile.settings.sound) playSound('move');
    setFeedback('Correct. Watch your opponent’s reply…');
    return true;
  };

  const userTurn = training && !trainingDone && !waiting && currentTurn === userColor;
  const moveRows: { number: number; whiteIndex: number; blackIndex?: number }[] = [];
  for (let i = 0; i < opening.moves.length; i += 2) {
    moveRows.push({ number: i / 2 + 1, whiteIndex: i, blackIndex: i + 1 < opening.moves.length ? i + 1 : undefined });
  }
  const progressPct = Math.min(100, (learned / opening.moves.length) * 100);
  const sideColor = opening.side === 'White' ? '#f3ecdd' : '#20180a';
  const sideBg = opening.side === 'White' ? 'rgba(236,224,198,.12)' : 'var(--accent, #d7b36a)';

  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Opening lab</span>
          <h2>Know your first moves cold</h2>
          <p>Study a line, understand the ideas, then replay it from memory. The trainer plays your opponent’s replies.</p>
        </div>
        <div className="heading-actions">
          <span className="pill">
            <BookOpen size={14} /> {OPENINGS.length.toLocaleString()} lines from the Lichess opening book
          </span>
        </div>
      </div>

      <div className="openings-layout">
        <aside className="card opening-list-card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Opening library</span>
              <h3>Choose a line</h3>
            </div>
            <span className="pill">
              {filteredOpenings.length.toLocaleString()} {filteredOpenings.length === 1 ? 'line' : 'lines'}
            </span>
          </div>
          <div className="opening-search-wrap">
            <Search size={15} />
            <input
              className="text-input opening-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, ECO or moves…"
              aria-label="Search openings"
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                className="opening-search__clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="opening-filter-row" role="tablist" aria-label="Filter openings by side">
            {(['all', 'White', 'Black'] as const).map((side) => (
              <button
                key={side}
                type="button"
                role="tab"
                aria-selected={sideFilter === side}
                className={`filter-chip ${sideFilter === side ? 'filter-chip--active' : ''}`}
                onClick={() => setSideFilter(side)}
              >
                {side === 'all' ? 'All lines' : side === 'White' ? 'For White' : 'For Black'}
              </button>
            ))}
          </div>
          <div className="opening-list">
            {filteredOpenings.length === 0 && (
              <p className="card__text">No opening matches that search. Try a name like “Sicilian” or an ECO code like “B90”.</p>
            )}
            {filteredOpenings.slice(0, visibleCount).map((item) => {
              const done = (profile.openingProgress[item.id] ?? 0) >= item.moves.length;
              const active = item.id === opening.id;
              const started = (profile.openingProgress[item.id] ?? 0) > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`opening-item ${active ? 'opening-item--active' : ''}`}
                  onClick={() => selectOpening(item)}
                >
                  <span
                    className="opening-item__side"
                    style={{
                      background: item.side === 'White' ? 'rgba(236,224,198,.1)' : 'var(--accent, #d7b36a)',
                      color: item.side === 'White' ? '#f3ecdd' : '#20180a',
                    }}
                  >
                    {item.side === 'White' ? 'W' : 'B'}
                  </span>
                  <span className="opening-item__text">
                    <strong>{item.name}</strong>
                    <small>
                      {item.eco} · {item.side} · {Math.ceil(item.moves.length / 2)} moves
                    </small>
                  </span>
                  {done ? (
                    <span className="opening-item__done">
                      <Check size={13} />
                    </span>
                  ) : started ? (
                    <span className="opening-item__started" title="In progress" />
                  ) : null}
                </button>
              );
            })}
            {filteredOpenings.length > visibleCount && (
              <button
                type="button"
                className="btn btn--ghost opening-show-more"
                onClick={() => setVisibleCount((value) => value + 60)}
              >
                Show 60 more lines ({filteredOpenings.length - visibleCount} left)
              </button>
            )}
          </div>
        </aside>

        <div className="stack gap-16">
          <section className="card opening-hero">
            <div className="opening-hero__copy">
              <div className="opening-hero__pills">
                <span className="pill">{opening.eco}</span>
                <span className="pill" style={{ background: sideBg, color: sideColor }}>
                  For {opening.side}
                </span>
                <span className="pill">{opening.difficulty}</span>
                {mastered && (
                  <span className="pill pill--lime">
                    <Trophy size={13} /> Mastered
                  </span>
                )}
              </div>
              <h3>{opening.name}</h3>
              <p>{opening.summary}</p>
            </div>
            <div className="opening-hero__progress">
              <div className="opening-hero__progress-head">
                <span>Line progress</span>
                <strong>
                  {learned}/{opening.moves.length}
                </strong>
              </div>
              <div className="bar">
                <div className="bar__fill" style={{ width: `${progressPct}%` }} />
              </div>
              <small>{mastered ? 'You have replayed the full line.' : 'Finish the trainer to mark a line as learned.'}</small>
            </div>
          </section>

          <div className="opening-main-grid">
            <section className="card opening-board-card">
              <div className="opening-board-top">
                <div>
                  <span className="eyebrow">{training ? 'Opening trainer' : 'Line preview'}</span>
                  <h3>
                    {training
                      ? trainingDone
                        ? 'Line complete'
                        : waiting
                          ? 'Trainer is playing…'
                          : userTurn
                            ? 'Your move'
                            : 'Watch'
                      : step === 0
                        ? 'Starting position'
                        : `After ${Math.ceil(step / 2)}${step % 2 === 1 ? '.' : '…'} ${opening.moves[step - 1]}`}
                  </h3>
                </div>
                <div className="opening-board-top__meta">
                  <span className="pill">
                    <Target size={13} /> {opening.side === 'White' ? 'White to learn' : 'Black to learn'}
                  </span>
                  <span className="pill">Move {training ? Math.min(trainIndex + 1, opening.moves.length) : step} of {opening.moves.length}</span>
                </div>
              </div>

              <Board
                fen={displayFen}
                orientation={orientation}
                interactive={interactive}
                onMove={handleBoardMove}
                lastMove={lastMove}
                bestMove={hintUci}
                theme={profile.settings.boardTheme}
                size="lg"
                badge={
                  training ? (
                    <div className={`board-thinking ${trainingDone ? 'board-thinking--hint' : ''}`}>
                      {trainingDone ? <Check size={13} /> : waiting ? <span className="spinner" /> : <Sparkles size={13} />}
                      {trainingDone ? 'Memory drill complete' : waiting ? 'Trainer is replying' : userTurn ? 'Your move' : 'Watch the line'}
                    </div>
                  ) : undefined
                }
              />

              {!training ? (
                <div className="opening-preview-controls">
                  <div className="review-nav opening-nav">
                    <button type="button" className="icon-btn" onClick={() => setStep(0)} disabled={step === 0} aria-label="Start position">
                      <ChevronsLeft size={18} />
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} aria-label="Previous move">
                      <ChevronLeft size={18} />
                    </button>
                    <span className="review-nav__label">
                      {step === 0 ? 'Start' : opening.moves[step - 1]}
                    </span>
                    <button type="button" className="icon-btn" onClick={() => setStep((s) => Math.min(opening.moves.length, s + 1))} disabled={step >= opening.moves.length} aria-label="Next move">
                      <ChevronRight size={18} />
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setStep(opening.moves.length)} disabled={step >= opening.moves.length} aria-label="Final position">
                      <ChevronsRight size={18} />
                    </button>
                  </div>
                  <button type="button" className="btn btn--lime" onClick={() => startTraining()}>
                    <Play size={16} fill="currentColor" />
                    {mastered ? 'Train again' : 'Train this line'}
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={`puzzle-feedback ${trainingDone ? 'puzzle-feedback--solved' : feedback.startsWith('Not') ? 'puzzle-feedback--wrong' : ''}`}
                    role="status"
                  >
                    <span className="puzzle-feedback__icon">
                      {trainingDone ? <Check size={18} /> : waiting ? <span className="spinner" /> : <Lightbulb size={18} />}
                    </span>
                    <div>
                      <strong>{trainingDone ? 'Well played!' : waiting ? 'Trainer is replying' : userTurn ? 'Find the next move' : 'Watch'}</strong>
                      <p>{feedback}</p>
                    </div>
                  </div>
                  <div className="puzzle-controls">
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => startTraining()}
                    >
                      <RotateCcw size={16} /> Restart
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => {
                        setShowHint(true);
                        setFeedback('Hint shown. The arrow points to the move.');
                      }}
                      disabled={!userTurn || showHint}
                    >
                      <Lightbulb size={16} /> Hint
                    </button>
                    <span className="puzzle-controls__spacer" />
                    <button type="button" className="btn btn--glass" onClick={stopTraining}>
                      Stop training
                    </button>
                  </div>
                </>
              )}

              <div className="move-explain" aria-live="polite">
                <div className="move-explain__head">
                  <span className="eyebrow">
                    <Lightbulb size={13} /> Move explanation
                  </span>
                  <span className="move-explain__move">{activeMoveLabel}</span>
                </div>
                <p>
                  {activeNote ??
                    (training
                      ? 'Make or watch the next move. Its explanation appears here.'
                      : 'Starting position. Pick a move in the list or press Next to read what it does.')}
                </p>
              </div>

              <div className="opening-moves">
                <div className="opening-moves__head">
                  <span>Move list</span>
                  <small>{training ? 'Future moves stay hidden until you find them.' : 'Click a move or use ← → to step through the line.'}</small>
                </div>
                <div className="opening-moves__grid">
                  {moveRows.map((row) => (
                    <div className="opening-moves__row" key={row.number}>
                      <span className="movelist__num">{row.number}.</span>
                      {[row.whiteIndex, row.blackIndex].map((index, slot) =>
                        index !== undefined ? (
                          (() => {
                            const hidden = training && index >= trainIndex && !trainingDone;
                            const current = (training && index === trainIndex && !trainingDone) || (!training && step === index + 1);
                            return (
                              <button
                                key={slot}
                                type="button"
                                className={`opening-move ${current ? 'opening-move--current' : ''} ${!training && step > index ? 'opening-move--played' : ''}`}
                                onClick={() => {
                                  if (!training) setStep(index + 1);
                                }}
                                disabled={training || hidden}
                              >
                                {hidden ? '?' : opening.moves[index]}
                              </button>
                            );
                          })()
                        ) : (
                          <span key={slot} className="opening-move opening-move--empty" />
                        ),
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <aside className="stack gap-16">
              <section className="card">
                <div className="card__head">
                  <div>
                    <span className="eyebrow">Key ideas</span>
                    <h3>What to remember</h3>
                  </div>
                </div>
                <ul className="ideas-list">
                  {opening.ideas.map((idea, index) => (
                    <li key={idea}>
                      <span>{index + 1}</span>
                      <p>{idea}</p>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="card card--flat">
                <div className="card__head">
                  <div>
                    <span className="eyebrow">Typical plan</span>
                    <h3>What to do next</h3>
                  </div>
                  <Target size={18} />
                </div>
                <p className="card__text">{opening.plan}</p>
              </section>
              <section className="card opening-notes-card">
                <div className="card__head">
                  <div>
                    <span className="eyebrow">Move by move</span>
                    <h3>Every move explained</h3>
                  </div>
                  <span className="pill">{opening.moves.length} plies</span>
                </div>
                <ol className="opening-note-list">
                  {opening.moves.map((san, index) => {
                    const hidden = training && index >= trainIndex && !trainingDone;
                    const active = activeNoteIndex === index;
                    return (
                      <li key={`${san}-${index}`}>
                        <button
                          type="button"
                          className={`opening-note ${active ? 'opening-note--active' : ''} ${
                            hidden ? 'opening-note--hidden' : ''
                          }`}
                          onClick={() => {
                            if (!training) setStep(index + 1);
                          }}
                          disabled={training || hidden}
                        >
                          <span className="opening-note__move">
                            <b>
                              {index % 2 === 0
                                ? `${index / 2 + 1}.`
                                : `${Math.floor(index / 2) + 1}…`}
                            </b>{' '}
                            {hidden ? '?' : san}
                          </span>
                          <p>
                            {hidden
                              ? 'Finish this move in the trainer to reveal its note.'
                              : moveNotes[index]}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
              {!mastered && (
                <section className="card card--accent">
                  <div className="card__head">
                    <div>
                      <span className="eyebrow">Opening Improver</span>
                      <h3>Memorise this line</h3>
                    </div>
                    <Sparkles size={18} />
                  </div>
                  <p className="card__text">
                    The trainer plays the opponent’s moves for you. You only need to recall the moves
                    for {opening.side.toLowerCase()}. Complete the line to earn XP and raise your
                    opening score.
                  </p>
                </section>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
