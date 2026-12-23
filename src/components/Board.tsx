import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Chess, type Square } from 'chess.js';
import type { BoardTheme } from '../types';
import { isLightSquare, parseUci, pieceImage, squareToGrid } from '../lib/chessUtils';

export interface BoardMove {
  from: string;
  to: string;
  promotion?: string;
}

interface BoardProps {
  fen: string;
  orientation?: 'white' | 'black';
  interactive?: boolean;
  onMove?: (move: BoardMove) => boolean | void;
  lastMove?: { from: string; to: string } | null;
  bestMove?: string | null;
  /** A played move to show with a red arrow (mistakes and blunders). */
  mistakeMove?: string | null;
  hintSquares?: string[];
  theme?: BoardTheme;
  size?: 'sm' | 'md' | 'lg';
  overlay?: ReactNode;
  badge?: ReactNode;
}

interface Flight {
  key: number;
  fromRow: number;
  fromCol: number;
  dx: number;
  dy: number;
  to: string;
  src: string;
}

interface BoardPiece {
  type: string;
  color: string;
}

interface DragState {
  mode: 'piece' | 'target';
  from: string;
  piece: BoardPiece | null;
  size: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  startedSelected: boolean;
}

interface PromotionState {
  from: string;
  to: string;
  color: 'w' | 'b';
}

const PROMOTION_PIECES: { type: string; name: string }[] = [
  { type: 'q', name: 'Queen' },
  { type: 'r', name: 'Rook' },
  { type: 'b', name: 'Bishop' },
  { type: 'n', name: 'Knight' },
];

function pieceAt(game: Chess, square: string): BoardPiece | null {
  try {
    return game.get(square as Square) ?? null;
  } catch {
    return null;
  }
}

/** Find the piece that moved between two positions. Returns null for jumps with many changes. */
function findFlight(
  previous: Chess,
  next: Chess,
  orientation: 'white' | 'black',
): Omit<Flight, 'key'> | null {
  if (previous.turn() === next.turn()) return null;
  const squares: string[] = [];
  for (let rank = 1; rank <= 8; rank++) {
    for (let file = 0; file < 8; file++) {
      squares.push(`${String.fromCharCode(97 + file)}${rank}`);
    }
  }

  const removed: { square: string; piece: BoardPiece }[] = [];
  const added: { square: string; piece: BoardPiece }[] = [];
  for (const square of squares) {
    const before = pieceAt(previous, square);
    const after = pieceAt(next, square);
    if (before && (!after || before.type !== after.type || before.color !== after.color)) {
      removed.push({ square, piece: before });
    }
    if (after && (!before || before.type !== after.type || before.color !== after.color)) {
      added.push({ square, piece: after });
    }
  }

  // Jumping across several moves changes many squares. Do not animate that.
  if (removed.length === 0 || added.length === 0 || removed.length > 2 || added.length > 2) {
    return null;
  }

  const moverColor = previous.turn();
  const candidates: { from: string; to: string; piece: BoardPiece }[] = [];
  for (const target of added) {
    if (target.piece.color !== moverColor) continue;
    const source = removed.find(
      (item) =>
        item.piece.color === moverColor &&
        item.piece.type === target.piece.type &&
        item.square !== target.square,
    );
    if (source) {
      candidates.push({ from: source.square, to: target.square, piece: target.piece });
    }
  }

  // Pawn promotion: the piece type changes, so match the pawn that left its square.
  if (candidates.length === 0) {
    const pawn = removed.find((item) => item.piece.color === moverColor && item.piece.type === 'p');
    const promoted = added.find((item) => item.piece.color === moverColor);
    if (pawn && promoted) {
      candidates.push({ from: pawn.square, to: promoted.square, piece: promoted.piece });
    }
  }

  if (candidates.length === 0) return null;
  // Castling moves the king and the rook. Animate the king.
  const chosen = candidates.find((item) => item.piece.type === 'k') ?? candidates[0];
  const from = squareToGrid(chosen.from, orientation);
  const to = squareToGrid(chosen.to, orientation);
  const targetPiece = pieceAt(next, chosen.to) ?? chosen.piece;
  return {
    fromRow: from.row,
    fromCol: from.col,
    dx: (to.col - from.col) * 100,
    dy: (to.row - from.row) * 100,
    to: chosen.to,
    src: pieceImage(targetPiece),
  };
}

interface ArrowCoords {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function arrowGeometry(uci: string | null | undefined, orientation: 'white' | 'black'): ArrowCoords | null {
  if (!uci) return null;
  const move = parseUci(uci);
  if (move.from.length !== 2 || move.to.length !== 2) return null;
  const from = squareToGrid(move.from, orientation);
  const to = squareToGrid(move.to, orientation);
  const x1 = from.col + 0.5;
  const y1 = from.row + 0.5;
  const x2 = to.col + 0.5;
  const y2 = to.row + 0.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const shorten = 0.3;
  return {
    x1,
    y1,
    x2: x2 - (dx / length) * shorten,
    y2: y2 - (dy / length) * shorten,
  };
}

export function Board({
  fen,
  orientation = 'white',
  interactive = false,
  onMove,
  lastMove,
  bestMove,
  mistakeMove,
  hintSquares = [],
  theme = 'green',
  size = 'md',
  overlay,
  badge,
}: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [promotion, setPromotion] = useState<PromotionState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const arrowId = useId().replace(/:/g, '');
  const flightKey = useRef(0);
  const suppressClickRef = useRef(false);
  const previousRef = useRef<{ fen: string; game: Chess; orientation: 'white' | 'black' } | null>(null);

  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  useEffect(() => {
    setSelected(null);
    setPromotion(null);
    setDrag(null);
    setDragOver(null);
  }, [fen]);

  // Escape closes the promotion picker so keyboard users are never trapped.
  useEffect(() => {
    if (!promotion) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPromotion(null);
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [promotion]);

  // Slide the moved piece from its old square to its new square.
  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { fen, game, orientation };
    if (!previous || previous.fen === fen || previous.orientation !== orientation) return;
    const next = findFlight(previous.game, game, orientation);
    if (!next) return;
    flightKey.current += 1;
    setFlight({ ...next, key: flightKey.current });
    const timer = window.setTimeout(() => setFlight(null), 230);
    return () => window.clearTimeout(timer);
  }, [fen, game, orientation]);

  const board = game.board();
  const turn = game.turn();
  const inCheck = game.inCheck();
  const files = orientation === 'white' ? 'abcdefgh' : 'hgfedcba';
  const ranks = orientation === 'white' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];

  let checkSquare: string | null = null;
  if (inCheck) {
    for (const row of board) {
      for (const piece of row) {
        if (piece && piece.type === 'k' && piece.color === turn) {
          checkSquare = piece.square;
        }
      }
    }
  }

  const legalTargets = useMemo(() => {
    if (!selected) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = game.moves({ square: selected as Square, verbose: true });
      for (const move of moves) {
        map.set(move.to, Boolean(move.captured) || move.isEnPassant());
      }
    } catch {
      // ignore invalid squares
    }
    return map;
  }, [game, selected]);

  const commitMove = (move: BoardMove) => {
    setSelected(null);
    setPromotion(null);
    setDrag(null);
    setDragOver(null);
    onMove?.(move);
  };

  /** Try a move from → to. Opens the promotion picker when a pawn reaches the last rank. */
  const attemptMove = (from: string, to: string): boolean => {
    if (!interactive || promotion) return false;
    try {
      const candidates = game
        .moves({ square: from as Square, verbose: true })
        .filter((move) => move.to === to);
      if (candidates.length === 0) return false;
      if (candidates.some((move) => move.promotion)) {
        setSelected(null);
        setDrag(null);
        setDragOver(null);
        setPromotion({ from, to, color: turn });
        return true;
      }
    } catch {
      return false;
    }
    commitMove({ from, to });
    return true;
  };

  /** Click or tap logic shared by pointer taps and keyboard activation. */
  const handleSquareTap = (square: string, piece: BoardPiece | null) => {
    if (!interactive || promotion) return;
    if (drag?.active) return;
    if (selected) {
      if (square === selected) {
        setSelected(null);
        return;
      }
      if (legalTargets.has(square)) {
        attemptMove(selected, square);
        return;
      }
    }
    if (piece && piece.color === turn) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    square: string,
    piece: BoardPiece | null,
  ) => {
    if (!interactive || promotion) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const ownPiece = Boolean(piece && piece.color === turn);
    const rect = event.currentTarget.getBoundingClientRect();
    const base: DragState = {
      mode: ownPiece ? 'piece' : 'target',
      from: square,
      piece: ownPiece ? piece : null,
      size: rect.width,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
      startedSelected: selected === square,
    };
    if (ownPiece) setSelected(square);
    setDrag(base);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in old browsers.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const moved = Math.hypot(dx, dy) > 6;
    if (drag.mode === 'piece' && !drag.active && moved && interactive) {
      setDrag({ ...drag, active: true, x: event.clientX, y: event.clientY });
    } else if (drag.active) {
      setDrag({ ...drag, x: event.clientX, y: event.clientY });
      const el = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]') as HTMLElement | null;
      const square = el?.dataset.square ?? null;
      if (square !== dragOver) setDragOver(square && legalTargets.has(square) ? square : null);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = drag;
    setDrag(null);
    setDragOver(null);
    // A pointer interaction also fires a click event afterwards. Ignore that click so
    // tap logic runs once, while keyboard activation (no pointer events) still works.
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    if (!interactive || promotion) return;

    if (current.mode === 'piece' && current.active) {
      const el = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]') as HTMLElement | null;
      const target = el?.dataset.square ?? null;
      if (target && target !== current.from) {
        if (attemptMove(current.from, target)) return;
        const targetPiece = pieceAt(game, target);
        if (targetPiece && targetPiece.color === turn) {
          setSelected(target);
          return;
        }
      }
      setSelected(null);
      return;
    }

    // A tap without movement: treat it as a normal click on the pressed square.
    const el = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]') as HTMLElement | null;
    const tapped = el && el.dataset.square ? el.dataset.square : current.from;
    if (current.mode === 'piece' && !current.active) {
      if (current.startedSelected && tapped === current.from) {
        setSelected(null);
      }
      return;
    }
    handleSquareTap(tapped, pieceAt(game, tapped));
  };

  const handlePointerCancel = () => {
    setDrag(null);
    setDragOver(null);
  };

  const handleBoardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.key === 'Escape') {
      setSelected(null);
      setPromotion(null);
    }
  };

  const bestArrow = arrowGeometry(bestMove, orientation);
  const mistakeArrow = arrowGeometry(mistakeMove, orientation);
  const draggingFrom = drag?.mode === 'piece' && drag.active ? drag.from : null;

  return (
    <div className={`board board--${size}`} data-theme={theme}>
      <div
        className="board__grid"
        role="grid"
        aria-label="Chess board"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleBoardKeyDown}
        onContextMenu={(event) => {
          if (interactive) event.preventDefault();
        }}
      >
        {Array.from({ length: 64 }).map((_, index) => {
          const row = Math.floor(index / 8);
          const col = index % 8;
          const rank = ranks[row];
          const file = files[col];
          const square = `${file}${rank}`;
          const piece = board[8 - rank][file.charCodeAt(0) - 97];
          const light = isLightSquare(square);
          const isSelected = selected === square;
          const isTarget = legalTargets.has(square);
          const isCaptureTarget = legalTargets.get(square);
          const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
          const isCheck = checkSquare === square;
          const isHint = hintSquares.includes(square);
          const isArriving = flight?.to === square;
          const isDragging = draggingFrom === square;
          const isDragOver = dragOver === square;

          return (
            <button
              key={square}
              type="button"
              role="gridcell"
              data-square={square}
              aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
              aria-pressed={isSelected || undefined}
              className={[
                'sq',
                light ? 'sq--light' : 'sq--dark',
                isSelected ? 'sq--selected' : '',
                isLast ? 'sq--last' : '',
                isCheck ? 'sq--check' : '',
                isHint ? 'sq--hint' : '',
                isArriving ? 'sq--arriving' : '',
                isDragging ? 'sq--dragging' : '',
                isDragOver ? 'sq--dragover' : '',
                interactive ? 'sq--interactive' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onPointerDown={(event) => handlePointerDown(event, square, piece)}
              onClick={() => {
                // Ignore the click that follows a pointer tap or drag.
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                handleSquareTap(square, piece);
              }}
              onDragStart={(event) => event.preventDefault()}
              tabIndex={interactive ? 0 : -1}
            >
              {col === 0 && <span className="sq__rank">{rank}</span>}
              {row === 7 && <span className="sq__file">{file}</span>}
              {isTarget && !isCaptureTarget && <span className="sq__dot" />}
              {isTarget && isCaptureTarget && <span className="sq__ring" />}
              {piece && (
                <img
                  className="piece"
                  src={pieceImage(piece)}
                  alt=""
                  draggable={false}
                />
              )}
            </button>
          );
        })}

        {flight && (
          <span
            className="piece-fly"
            key={flight.key}
            aria-hidden="true"
            style={
              {
                left: `${flight.fromCol * 12.5}%`,
                top: `${flight.fromRow * 12.5}%`,
                '--fly-x': `${flight.dx}%`,
                '--fly-y': `${flight.dy}%`,
              } as CSSProperties
            }
          >
            <img className="piece" src={flight.src} alt="" draggable={false} />
          </span>
        )}

        {(bestArrow || mistakeArrow) && (
          <svg className="board__arrow" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <marker
                id={`${arrowId}-best`}
                markerWidth="3.2"
                markerHeight="3.2"
                refX="1.8"
                refY="1.6"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M0,0 L3.2,1.6 L0,3.2 z" fill="#a7e356" />
              </marker>
              <marker
                id={`${arrowId}-bad`}
                markerWidth="3.2"
                markerHeight="3.2"
                refX="1.8"
                refY="1.6"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M0,0 L3.2,1.6 L0,3.2 z" fill="#ef5350" />
              </marker>
            </defs>
            {mistakeArrow && (
              <line
                className="board__arrow-line board__arrow-line--bad"
                x1={mistakeArrow.x1}
                y1={mistakeArrow.y1}
                x2={mistakeArrow.x2}
                y2={mistakeArrow.y2}
                stroke="#ef5350"
                strokeWidth="0.15"
                strokeLinecap="round"
                markerEnd={`url(#${arrowId}-bad)`}
                opacity="0.86"
              />
            )}
            {bestArrow && (
              <line
                className="board__arrow-line board__arrow-line--best"
                x1={bestArrow.x1}
                y1={bestArrow.y1}
                x2={bestArrow.x2}
                y2={bestArrow.y2}
                stroke="#a7e356"
                strokeWidth="0.15"
                strokeLinecap="round"
                markerEnd={`url(#${arrowId}-best)`}
                opacity="0.95"
              />
            )}
          </svg>
        )}

        {promotion && (
          <div
            className="promotion"
            role="dialog"
            aria-modal="true"
            aria-label="Choose a promotion piece"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className="promotion__card">
              <span className="promotion__title">Promote to</span>
              <div className="promotion__options">
                {PROMOTION_PIECES.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    className="promotion__btn"
                    autoFocus={item.type === 'q'}
                    aria-label={`Promote to ${item.name}`}
                    onClick={() =>
                      commitMove({ from: promotion.from, to: promotion.to, promotion: item.type })
                    }
                  >
                    <img
                      className="piece"
                      src={pieceImage({ type: item.type, color: promotion.color })}
                      alt=""
                      draggable={false}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="promotion__cancel"
                onClick={() => {
                  setPromotion(null);
                  setSelected(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {overlay && <div className="board__overlay">{overlay}</div>}
        {badge && <div className="board__badge">{badge}</div>}
      </div>

      {drag?.mode === 'piece' &&
        drag.active &&
        typeof document !== 'undefined' &&
        createPortal(
          <img
            className="piece piece--drag"
            src={pieceImage(drag.piece ?? { type: 'p', color: 'w' })}
            alt=""
            draggable={false}
            style={{ left: drag.x, top: drag.y, width: drag.size, height: drag.size }}
          />,
          document.body,
        )}
    </div>
  );
}
