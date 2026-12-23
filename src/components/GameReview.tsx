import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  Info,
  Pause,
  Play,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Board } from './Board';
import { EvalBar } from './EvalBar';
import { MoveBadge } from './MoveBadge';
import { EvalGraph } from './ui';
import { LABEL_META, LABEL_ORDER } from '../data/skills';
import { useApp } from '../state/AppContext';
import { formatDate, formatWhiteEval, parseUci } from '../lib/chessUtils';
import { explainAnalyzedMove } from '../lib/moveExplain';
import type { AnalyzedMove, GameReport, MoveLabel } from '../types';

const ERROR_LABELS: MoveLabel[] = ['inaccuracy', 'mistake', 'blunder'];
const GRAPH_LABELS: MoveLabel[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'blunder'];

interface GameReviewProps {
  report: GameReport;
  /** Move index to show first. Use -1 for the starting position. */
  initialPly?: number;
  showMistakeButton?: boolean;
  onRetryMistakes?: () => void;
}

function isError(label: MoveLabel): boolean {
  return ERROR_LABELS.includes(label);
}

function moveLabelText(move: AnalyzedMove): string {
  return `${move.moveNumber}${move.color === 'w' ? '.' : '…'} ${move.san}`;
}

export function GameReview({
  report,
  initialPly,
  showMistakeButton = false,
  onRetryMistakes,
}: GameReviewProps) {
  const { profile } = useApp();
  const moves = report.moves;
  const lastIndex = moves.length - 1;
  const clampPly = (value: number) => Math.max(-1, Math.min(lastIndex, value));
  const [selectedPly, setSelectedPly] = useState(() => clampPly(initialPly ?? 0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showBest, setShowBest] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  // Jump to a new move when a "key moment" is opened from outside.
  useEffect(() => {
    if (initialPly !== undefined) {
      setSelectedPly(Math.max(-1, Math.min(moves.length - 1, initialPly)));
      setPlaying(false);
    }
  }, [initialPly, report.id, moves.length]);

  const selectPly = useCallback(
    (value: number) => {
      setPlaying(false);
      setSelectedPly(clampPly(value));
    },
    // clampPly only depends on lastIndex
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastIndex],
  );

  const goPrev = useCallback(() => selectPly(selectedPly - 1), [selectPly, selectedPly]);
  const goNext = useCallback(() => selectPly(selectedPly + 1), [selectPly, selectedPly]);

  // Auto-play the review one move at a time.
  useEffect(() => {
    if (!playing) return;
    if (selectedPly >= lastIndex) {
      setPlaying(false);
      return;
    }
    const delay = Math.round(1350 / speed);
    const timer = window.setTimeout(() => {
      setSelectedPly((value) => Math.min(lastIndex, value + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, selectedPly, speed, lastIndex]);

  // Arrow keys move through the game when the user is not typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === ' ') {
        event.preventDefault();
        if (selectedPly >= lastIndex) setSelectedPly(-1);
        setPlaying((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPrev, goNext, selectedPly, lastIndex]);

  // Keep the active move visible in the score list without moving the page.
  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(`[data-ply="${selectedPly + 1}"]`);
    if (!active) return;
    const box = container.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < box.top) {
      container.scrollTop -= box.top - item.top + 8;
    } else if (item.bottom > box.bottom) {
      container.scrollTop += item.bottom - box.bottom + 8;
    }
  }, [selectedPly]);

  const selectedMove = selectedPly >= 0 ? moves[selectedPly] ?? null : null;
  const currentFen = selectedMove ? selectedMove.fenAfter : moves[0].fenBefore;
  const currentIndex = selectedPly + 1;
  const currentEval = report.evalGraph[currentIndex] ?? 0;
  const lastMove = selectedMove
    ? { from: selectedMove.uci.slice(0, 2), to: selectedMove.uci.slice(2, 4) }
    : null;
  const hasDifferentBest =
    Boolean(selectedMove?.bestMove) && selectedMove?.bestMove !== selectedMove?.uci;
  const bestArrow = showBest && selectedMove && hasDifferentBest ? selectedMove.bestMove : null;
  const mistakeArrow =
    selectedMove && isError(selectedMove.label) ? selectedMove.uci : null;
  const bestSquares = selectedMove?.bestMove && hasDifferentBest
    ? [parseUci(selectedMove.bestMove).from, parseUci(selectedMove.bestMove).to]
    : [];

  const moveRows = useMemo(() => {
    const rows: { number: number; whiteIndex: number; blackIndex?: number }[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      rows.push({
        number: i / 2 + 1,
        whiteIndex: i,
        blackIndex: i + 1 < moves.length ? i + 1 : undefined,
      });
    }
    return rows;
  }, [moves]);

  const graphMarkers = useMemo(
    () =>
      moves
        .map((move, index) => ({ move, index: index + 1 }))
        .filter(({ move }) => GRAPH_LABELS.includes(move.label))
        .map(({ move, index }) => ({ index, color: LABEL_META[move.label].color })),
    [moves],
  );

  const keyMoments = useMemo(
    () =>
      moves
        .map((move, index) => ({ move, index }))
        .filter(({ move }) => isError(move.label))
        .sort((a, b) => {
          const severity: Record<string, number> = { blunder: 3, mistake: 2, inaccuracy: 1 };
          return (severity[b.move.label] ?? 0) - (severity[a.move.label] ?? 0) || b.move.loss - a.move.loss;
        })
        .slice(0, 6),
    [moves],
  );

  const meta = selectedMove ? LABEL_META[selectedMove.label] : null;
  const explanation = selectedMove
    ? explainAnalyzedMove(selectedMove, { opening: report.opening })
    : '';
  const totalBlunders = report.counts.blunder.w + report.counts.blunder.b;

  return (
    <div className="review-report">
      <section className="card review-summary">
        <div className="review-summary__players">
          <div className="review-acc">
            <span className="review-acc__side">White</span>
            <strong>{report.white}</strong>
            <div className="review-acc__score">{report.whiteAccuracy}%</div>
            <span className="review-acc__label">accuracy</span>
          </div>
          <div className="review-summary__center">
            <span className="pill pill--lime">
              {report.result === '1-0'
                ? 'White wins'
                : report.result === '0-1'
                  ? 'Black wins'
                  : report.result === '1/2-1/2'
                    ? 'Draw'
                    : 'Result'}
            </span>
            <div className="review-summary__opening">{report.opening}</div>
            <small>
              {formatDate(report.date)} · Stockfish review · depth {report.depth}
            </small>
          </div>
          <div className="review-acc review-acc--black">
            <span className="review-acc__side">Black</span>
            <strong>{report.black}</strong>
            <div className="review-acc__score">{report.blackAccuracy}%</div>
            <span className="review-acc__label">accuracy</span>
          </div>
        </div>
        <div className="review-counts">
          {LABEL_ORDER.map((label) => {
            const labelMeta = LABEL_META[label];
            const total = report.counts[label].w + report.counts[label].b;
            return (
              <div className={`review-count ${total === 0 ? 'review-count--zero' : ''}`} key={label}>
                <MoveBadge label={label} size="sm" />
                <div className="review-count__name" style={{ color: labelMeta.color }}>
                  {labelMeta.name}
                </div>
                <div className="review-count__values">
                  <span title="White">{report.counts[label].w}</span>
                  <span className="review-count__sep">/</span>
                  <span title="Black">{report.counts[label].b}</span>
                </div>
                <small>White / Black</small>
              </div>
            );
          })}
        </div>
      </section>

      <div className="review-grid">
        <div className="stack gap-16">
          <section className="card review-board-card">
            <div className="board-with-eval">
              <EvalBar white={currentEval} mate={null} orientation="white" label={true} />
              <div className="board-wrap">
                <Board
                  fen={currentFen}
                  orientation="white"
                  interactive={false}
                  lastMove={lastMove}
                  bestMove={bestArrow}
                  mistakeMove={mistakeArrow}
                  hintSquares={bestSquares}
                  theme={profile.settings.boardTheme}
                  size="lg"
                />
              </div>
            </div>

            <div className="review-controls">
              <div className="review-nav">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => selectPly(-1)}
                  disabled={selectedPly === -1}
                  aria-label="Start position"
                >
                  <ChevronsLeft size={18} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={goPrev}
                  disabled={selectedPly === -1}
                  aria-label="Previous move"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--play"
                  onClick={() => {
                    if (selectedPly >= lastIndex) setSelectedPly(-1);
                    setPlaying((value) => !value);
                  }}
                  aria-label={playing ? 'Pause review' : 'Play review'}
                  title={playing ? 'Pause' : 'Auto-play the review'}
                >
                  {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={goNext}
                  disabled={selectedPly >= lastIndex}
                  aria-label="Next move"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => selectPly(lastIndex)}
                  disabled={selectedPly >= lastIndex}
                  aria-label="Final position"
                >
                  <ChevronsRight size={18} />
                </button>
              </div>
              <div className="review-speed" role="group" aria-label="Review speed">
                {[
                  { value: 0.5, label: '0.5×' },
                  { value: 1, label: '1×' },
                  { value: 2, label: '2×' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`review-speed__btn ${speed === option.value ? 'review-speed__btn--active' : ''}`}
                    onClick={() => setSpeed(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="review-controls__meta">
              <span className="review-nav__label">
                {selectedMove ? moveLabelText(selectedMove) : 'Starting position'}
              </span>
              <span className="review-step">
                Move {Math.max(0, currentIndex)} of {moves.length}
              </span>
              <button
                type="button"
                className={`review-toggle ${showBest ? 'review-toggle--on' : ''}`}
                onClick={() => setShowBest((value) => !value)}
                aria-pressed={showBest}
              >
                {showBest ? <Eye size={14} /> : <EyeOff size={14} />}
                Best-move arrow
              </button>
            </div>
            {selectedMove && isError(selectedMove.label) && (
              <div className="arrow-legend">
                <span><i className="arrow-legend__swatch arrow-legend__swatch--bad" /> Played {selectedMove.san}</span>
                <span><i className="arrow-legend__swatch arrow-legend__swatch--best" /> Best {selectedMove.bestSan}</span>
              </div>
            )}
          </section>
        </div>

        <div className="stack gap-16">
          <section
            className={`card coach-card ${meta ? `coach-card--${selectedMove?.label}` : ''}`}
            key={selectedPly}
          >
            {selectedMove && meta ? (
              <>
                <div className="coach-card__hero">
                  <div className="coach-badge-wrap">
                    <span className="coach-badge-burst" aria-hidden="true" />
                    <MoveBadge label={selectedMove.label} size="xl" pop />
                  </div>
                  <div className="coach-card__titles">
                    <span className="eyebrow">
                      Move {selectedMove.moveNumber}
                      {selectedMove.color === 'w' ? ' · White' : ' · Black'}
                    </span>
                    <h3>
                      <span className="coach-card__label" style={{ color: meta.color }}>
                        {meta.name}
                      </span>{' '}
                      <span className="coach-card__move">{selectedMove.san}</span>
                    </h3>
                  </div>
                  <div className="coach-card__acc">
                    <span>Move accuracy</span>
                    <strong>{Math.round(selectedMove.accuracy)}%</strong>
                  </div>
                </div>

                <p className="coach-card__comment">{explanation}</p>

                <div className="coach-compare">
                  <div
                    className={`coach-pill ${
                      isError(selectedMove.label) ? 'coach-pill--played-bad' : 'coach-pill--played'
                    }`}
                  >
                    <span>Played</span>
                    <strong>{selectedMove.san}</strong>
                    <small>{selectedMove.uci}</small>
                  </div>
                  {hasDifferentBest ? (
                    <div className="coach-pill coach-pill--best">
                      <span>Best move</span>
                      <strong>{selectedMove.bestSan}</strong>
                      <small>{selectedMove.bestMove}</small>
                    </div>
                  ) : (
                    <div className="coach-pill coach-pill--best">
                      <span>Engine choice</span>
                      <strong>{selectedMove.bestSan}</strong>
                      <small>Top move</small>
                    </div>
                  )}
                  <div className="coach-pill">
                    <span>Evaluation</span>
                    <strong>{formatWhiteEval(selectedMove.whiteAfter, selectedMove.mateAfter)}</strong>
                    <small>after the move</small>
                  </div>
                </div>

                {isError(selectedMove.label) && (
                  <div className="coach-tip">
                    <Sparkles size={15} />
                    <p>
                      {selectedMove.label === 'blunder'
                        ? `This is the turning point. ${selectedMove.bestSan} kept the game alive.`
                        : selectedMove.label === 'mistake'
                          ? `Next time, look for ${selectedMove.bestSan} before you commit.`
                          : `Small slip. ${selectedMove.bestSan} was the more accurate move.`}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="coach-start">
                <div className="coach-badge-wrap">
                  <MoveBadge label="book" size="xl" />
                </div>
                <div>
                  <span className="eyebrow">Starting position</span>
                  <h3>Let’s review this game</h3>
                  <p>
                    Press <strong>Play</strong> to watch the review, or use the arrows and click any
                    move. Green arrows show the best move. Red arrows show the move that was played
                    in a mistake.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Key moments</span>
                <h3>Where the game changed</h3>
              </div>
              <span className="pill">{totalBlunders} blunders</span>
            </div>
            {keyMoments.length === 0 ? (
              <div className="moments-empty">
                <Sparkles size={16} />
                <p>No mistakes or blunders found. That was a clean game.</p>
              </div>
            ) : (
              <div className="moment-list">
                {keyMoments.map(({ move, index }) => (
                  <button
                    key={move.ply}
                    type="button"
                    className={`moment-item moment-item--${move.label} ${
                      selectedPly === index ? 'moment-item--active' : ''
                    }`}
                    onClick={() => selectPly(index)}
                  >
                    <MoveBadge label={move.label} size="md" />
                    <span className="moment-item__text">
                      <strong>
                        {move.moveNumber}
                        {move.color === 'w' ? '.' : '…'} {move.san}
                      </strong>
                      <small>
                        Best: <b>{move.bestSan}</b> · {LABEL_META[move.label].name}
                      </small>
                    </span>
                    <span className="moment-item__loss">
                      −{move.loss >= 100 ? Math.round(move.loss / 100) : (move.loss / 100).toFixed(1)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Move by move</span>
                <h3>Game score</h3>
              </div>
              <span className="pill">{Math.ceil(moves.length / 2)} moves</span>
            </div>
            <div className="movelist movelist--tall movelist--review" ref={listRef}>
              {moveRows.map((row) => (
                <div className="movelist__row" key={row.number}>
                  <span className="movelist__num">{row.number}.</span>
                  {[row.whiteIndex, row.blackIndex].map((index, slot) =>
                    index !== undefined ? (
                      <button
                        key={slot}
                        type="button"
                        data-ply={index + 1}
                        className={`movelist__move ${selectedPly === index ? 'movelist__move--selected' : ''}`}
                        onClick={() => selectPly(index)}
                      >
                        <span className="movelist__move-san">{moves[index].san}</span>
                        <MoveBadge label={moves[index].label} size="sm" />
                      </button>
                    ) : (
                      <span key={slot} className="movelist__move movelist__move--empty" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </section>

          {showMistakeButton && onRetryMistakes && (
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Mistake trainer</span>
                  <h3>Errors become drills</h3>
                </div>
              </div>
              <p className="card__text">
                Every inaccuracy, mistake and blunder from your reviews goes to your mistake
                library. Retry them later in the Training Room.
              </p>
              <button type="button" className="btn btn--lime btn--full" onClick={onRetryMistakes}>
                Retry my mistakes
              </button>
            </section>
          )}
        </div>
      </div>

      <section className="card review-graph-card">
        <div className="card__head">
          <div>
            <span className="eyebrow">Evaluation graph</span>
            <h3>How the game swung</h3>
          </div>
          <span className="pill">
            <TrendingUp size={14} /> Click to jump
          </span>
        </div>
        <EvalGraph
          values={report.evalGraph}
          height={190}
          selectedIndex={currentIndex}
          onSelect={(index) => selectPly(index - 1)}
          markers={graphMarkers}
        />
        <div className="eval-graph__legend">
          <span>Start</span>
          <span>{Math.ceil(moves.length / 2)} moves</span>
        </div>
      </section>

      <p className="review-footnote">
        <Info size={14} /> Review depth {report.depth}. A quick local review can miss deep tactics.
        Use it to find patterns, not as absolute truth.
      </p>
    </div>
  );
}
