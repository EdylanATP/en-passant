import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { AnalyzedMove, MoveLabel, Opening } from '../types';

const PIECE_NAME: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CENTRE = new Set(['d4', 'e4', 'd5', 'e5']);
const NEAR_CENTRE = new Set(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6']);

interface AttackTarget {
  square: string;
  type: PieceSymbol;
  value: number;
}

interface Mechanics {
  text: string;
  piece: PieceSymbol | null;
  captured: PieceSymbol | null;
  isCastle: boolean;
  isCheck: boolean;
  isMate: boolean;
  isPromotion: boolean;
  attacks: AttackTarget[];
}

function pawnIdea(to: string, color: 'w' | 'b'): string {
  if (color === 'b') {
    if (to === 'c6') return 'prepares the ...d5 break with pawn support';
    if (to === 'e6') return 'prepares ...d5, building a solid pawn chain';
    if (to === 'g6') return 'prepares a fianchetto for the bishop on g7';
    if (to === 'b6') return 'prepares a fianchetto for the bishop on b7';
    if (to === 'd6') return 'supports the centre, preparing ...e5 or ...c5';
    if (to === 'f5') return 'strikes at the centre from the kingside';
    if (to === 'b4' || to === 'b5') return 'gains space on the queenside';
    if (to === 'c5') return 'challenges the centre, gaining space on the queenside';
    if (to === 'h5' || to === 'h6') return 'makes space on the kingside';
  } else {
    if (to === 'g3') return 'prepares a fianchetto for the bishop on g2';
    if (to === 'b3') return 'prepares a fianchetto for the bishop on b2';
    if (to === 'd3') return 'supports the centre, opening the bishop on c1';
    if (to === 'e3') return 'supports d4, opening the bishop on f1';
    if (to === 'c3') return 'supports the centre, preparing d4';
    if (to === 'f4') return 'strikes at the centre from the kingside';
    if (to === 'b4' || to === 'b5') return 'gains space on the queenside';
    if (to === 'c4') return 'gains space on the queenside, hitting d5';
    if (to === 'h3' || to === 'h4') return 'makes space on the kingside';
  }
  if (CENTRE.has(to)) return 'takes space in the centre';
  if (NEAR_CENTRE.has(to)) return 'supports the centre';
  return '';
}

/** Describe what a move does on the board: piece, capture, check, threats and piece placement. */
function describeMechanics(fenBefore: string, fenAfter: string, uci: string, sanFallback = ''): Mechanics {
  const empty: Mechanics = {
    text: sanFallback ? `${sanFallback} continues the line.` : 'The move changes the position.',
    piece: null,
    captured: null,
    isCastle: false,
    isCheck: false,
    isMate: false,
    isPromotion: false,
    attacks: [],
  };
  try {
    const before = new Chess(fenBefore);
    const after = new Chess(fenAfter);
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promo = uci.slice(4, 5) as PieceSymbol | '';
    const piece = before.get(from);
    if (!piece) return empty;

    const color = piece.color;
    const side = color === 'w' ? 'White' : 'Black';
    const captured = before.get(to) ?? null;
    const pieceName = PIECE_NAME[piece.type];
    const fromRank = from[1];
    const isCastle = piece.type === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2;
    const isEnPassant = piece.type === 'p' && from[0] !== to[0] && !captured;
    const capturedType: PieceSymbol | null = isEnPassant ? 'p' : captured ? captured.type : null;
    const isCheck = after.inCheck();
    const isMate = after.isCheckmate();

    let text = '';
    if (isCastle) {
      text = `${side} castles ${to[0] === 'g' ? 'kingside' : 'queenside'}. The king moves to safety and the rook joins the game.`;
    } else if (promo) {
      text = `${side} promotes the pawn to a ${PIECE_NAME[promo] ?? 'queen'} on ${to}${
        capturedType ? ` and takes the ${PIECE_NAME[capturedType]}` : ''
      }.`;
    } else if (capturedType) {
      if (isEnPassant) {
        text = `${side} takes the pawn on ${to} en passant.`;
      } else {
        text = `${side} takes the ${PIECE_NAME[capturedType]} on ${to} with the ${pieceName}.`;
      }
    } else if (piece.type === 'p') {
      const idea = pawnIdea(to, color);
      text = `${side} pushes the pawn to ${to}${idea ? ` and ${idea}` : ''}.`;
    } else if (piece.type === 'b' && ['g2', 'g7', 'b2', 'b7'].includes(to)) {
      text = `${side} fianchettoes the bishop on ${to}, aiming it along the long diagonal.`;
    } else if (
      (piece.type === 'n' || piece.type === 'b') &&
      fromRank === (color === 'w' ? '1' : '8')
    ) {
      const central = CENTRE.has(to) || NEAR_CENTRE.has(to);
      text = `${side} develops the ${pieceName} to ${to}${central ? ' and takes control of the centre' : ''}.`;
    } else if (
      piece.type === 'r' &&
      ['d1', 'e1', 'd8', 'e8'].includes(to) &&
      (fromRank === '1' || fromRank === '8')
    ) {
      text = `${side} centralises the rook on ${to}.`;
    } else if (piece.type === 'q') {
      text = `${side} brings the queen to ${to}.`;
    } else {
      text = `${side} moves the ${pieceName} from ${from} to ${to}.`;
    }

    if (isMate) {
      text += ' It is checkmate — the game ends here.';
    } else if (isCheck) {
      text += ' It gives check, so the opponent must answer the threat to the king.';
    }

    const attacks: AttackTarget[] = [];
    if (!isMate) {
      for (const row of after.board()) {
        for (const square of row) {
          if (!square || square.color === color || square.type === 'k') continue;
          if (after.attackers(square.square, color).includes(to)) {
            attacks.push({
              square: square.square,
              type: square.type,
              value: PIECE_VALUE[square.type],
            });
          }
        }
      }
      attacks.sort((a, b) => b.value - a.value);
      const strong = attacks.filter((target) => target.value >= 3);
      if (strong.length >= 2) {
        text += ` The ${pieceName} forks the ${PIECE_NAME[strong[0].type]} on ${strong[0].square} and the ${PIECE_NAME[strong[1].type]} on ${strong[1].square}.`;
      } else if (strong.length === 1) {
        text += ` The ${pieceName} attacks the ${PIECE_NAME[strong[0].type]} on ${strong[0].square}.`;
      }
    }

    return {
      text,
      piece: piece.type,
      captured: capturedType,
      isCastle,
      isCheck,
      isMate,
      isPromotion: Boolean(promo),
      attacks,
    };
  } catch {
    return empty;
  }
}

function labelVerdict(label: MoveLabel, side: string, best: string, opening?: string): string {
  switch (label) {
    case 'brilliant':
      return 'Brilliant move. It gives material away, but the engine confirms it as the best move and the attack still wins.';
    case 'great':
      return `Great move. It turns a difficult position back in ${side}’s favour.`;
    case 'best':
      return 'It is Stockfish’s top choice in this position.';
    case 'excellent':
      return `A strong move. It keeps ${side}’s position on track.`;
    case 'good':
      return best
        ? `A solid move, but ${best} was sharper.`
        : `A solid move that keeps ${side} in the game.`;
    case 'book':
      return opening && opening !== 'Uncommon opening'
        ? `It is known theory in the ${opening}.`
        : 'It follows a known opening line.';
    case 'inaccuracy':
      return best ? `${best} was more precise.` : 'A more precise move was available.';
    case 'mistake':
      return best ? `This is a serious error. ${best} was much stronger.` : 'This is a serious error.';
    case 'blunder':
      return best ? `This is a blunder. ${best} had to be played.` : 'This is a blunder.';
  }
}

function positionVerdict(move: AnalyzedMove, side: string): string {
  if (move.mateAfter !== null) {
    const mateForMover = move.color === 'w' ? move.mateAfter : -move.mateAfter;
    if (mateForMover > 0) return `${side} now has a forced mate in ${mateForMover}.`;
    if (mateForMover < 0) return `${side} now faces a forced mate.`;
  }
  if (move.label === 'blunder' || move.label === 'mistake' || move.label === 'inaccuracy') {
    const scoreForMover = move.color === 'w' ? move.whiteAfter : -move.whiteAfter;
    if (scoreForMover >= 500) return `${side} is still winning.`;
    if (scoreForMover >= 150) return `${side} is still better.`;
    if (scoreForMover <= -500) return `${side} is in a lost position.`;
    if (scoreForMover <= -150) return `${side} is now worse.`;
  }
  return '';
}

/** Full explanation for one reviewed move: board action, threats and an engine verdict. */
export function explainAnalyzedMove(move: AnalyzedMove, context: { opening?: string } = {}): string {
  const mechanics = describeMechanics(move.fenBefore, move.fenAfter, move.uci, move.san);
  const side = move.color === 'w' ? 'White' : 'Black';
  const best = move.bestSan && move.bestSan !== move.san ? move.bestSan : '';
  const verdict = labelVerdict(move.label, side, best, context.opening);
  const extra = mechanics.isMate ? '' : positionVerdict(move, side);
  return [mechanics.text, verdict, extra].filter(Boolean).join(' ').trim();
}

const openingNoteCache = new Map<string, string[]>();

function openingExtra(
  opening: Opening,
  made: Move,
  mechanics: Mechanics,
  index: number,
): string {
  const name = opening.name.toLowerCase();
  const notes: string[] = [];

  if (index === 0) {
    notes.push(`This is the first move of the ${opening.name}.`);
  }

  if (/gambit/i.test(name) && mechanics.captured && mechanics.piece === 'p' && index < 6) {
    notes.push('This is the gambit: a pawn is traded away for faster development and open lines.');
  }

  if (
    /fianchetto/i.test(name) &&
    made.piece === 'b' &&
    ['g2', 'g7', 'b2', 'b7'].includes(made.to)
  ) {
    notes.push('This is the fianchetto setup named in the line.');
  }

  if (index === opening.moves.length - 1 && opening.moves.length > 1) {
    notes.push(`This move reaches the ${opening.name} position.`);
  }

  return notes.join(' ');
}

/**
 * An explanation for every move of an opening line.
 * Curated openings carry hand-written notes. Book lines are explained move by move on demand.
 */
export function getOpeningMoveNotes(opening: Opening): string[] {
  if (opening.moveNotes && opening.moveNotes.length === opening.moves.length) {
    return opening.moveNotes;
  }
  const key = `${opening.id}:${opening.moves.length}`;
  const cached = openingNoteCache.get(key);
  if (cached) return cached;

  const chess = new Chess();
  const notes = opening.moves.map((san, index) => {
    const beforeFen = chess.fen();
    let made: Move;
    try {
      made = chess.move(san);
    } catch {
      return `${san} continues the line.`;
    }
    const afterFen = chess.fen();
    const uci = `${made.from}${made.to}${made.promotion ?? ''}`;
    const mechanics = describeMechanics(beforeFen, afterFen, uci, san);
    const extra = openingExtra(opening, made, mechanics, index);
    return [mechanics.text, extra].filter(Boolean).join(' ');
  });

  openingNoteCache.set(key, notes);
  return notes;
}
