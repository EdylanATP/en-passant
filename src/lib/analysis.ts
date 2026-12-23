import { Chess, type Move, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  EngineEval,
  GameReport,
  MistakeItem,
  MoveLabel,
} from '../types';
import { getEngine } from './engine';
import { detectOpening, parseUci, uciToSan, uid } from './chessUtils';
import { OPENINGS } from '../data/openings';
import { explainAnalyzedMove } from './moveExplain';

const MATE_BASE = 10000;

const PIECE_VALUE: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Convert an engine score (side-to-move POV) to a white-perspective numeric score. */
function whiteScore(e: EngineEval, turn: 'w' | 'b'): { num: number; mate: number | null } {
  if (e.mate !== null) {
    const whiteMate = (turn === 'w' ? 1 : -1) * e.mate;
    const magnitude = Math.max(0, Math.min(20, Math.abs(whiteMate)));
    const num =
      whiteMate > 0
        ? MATE_BASE - magnitude * 100
        : -MATE_BASE + magnitude * 100;
    return { num, mate: whiteMate };
  }
  const cp = e.cp ?? 0;
  return { num: turn === 'w' ? cp : -cp, mate: null };
}

function winChance(moverScore: number): number {
  if (moverScore >= 9000) return 100;
  if (moverScore <= -9000) return 0;
  const cp = clamp(moverScore, -900, 900);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

function moveAccuracy(beforeMover: number, afterMover: number): number {
  // If the game was already lost or won by force before the move, no move can change that.
  if (beforeMover <= -9000) return 100;
  if (afterMover >= 9000) return 100;
  const wb = winChance(beforeMover);
  const wa = winChance(afterMover);
  const drop = Math.max(0, wb - wa);
  const accuracy = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return clamp(accuracy, 0, 100);
}

/** Plies that follow a known opening line from the built-in opening book. */
function findBookPlies(sans: string[], openingKnown: boolean): Set<number> {
  const book = new Set<number>();
  for (const opening of OPENINGS) {
    let matched = 0;
    const limit = Math.min(opening.moves.length, sans.length);
    while (matched < limit && opening.moves[matched] === sans[matched]) matched++;
    if (matched >= 3) {
      for (let i = 0; i < matched; i++) book.add(i);
    }
  }
  // When the PGN names an opening, its first moves are known theory too.
  // classify() still checks the engine score, so a trap is not marked as book.
  if (openingKnown) {
    const early = Math.min(6, sans.length);
    for (let i = 0; i < early; i++) book.add(i);
  }
  return book;
}

/** True when the move leaves a more valuable piece where the opponent's best reply captures it. */
function looksLikeSacrifice(
  fens: string[],
  evals: EngineEval[],
  index: number,
  move: Move,
): boolean {
  const reply = evals[index + 1]?.bestMove ?? evals[index + 1]?.pv?.[0] ?? null;
  if (!reply || reply.length < 4) return false;
  if (reply.slice(2, 4) !== move.to) return false;
  try {
    const before = new Chess(fens[index]);
    const piece = before.get(move.from as Square);
    if (!piece) return false;
    const value = PIECE_VALUE[piece.type] ?? 0;
    // Only real pieces count. A pawn push is not a brilliant sacrifice.
    if (value < 300) return false;
    const capturedValue = move.captured ? PIECE_VALUE[move.captured] ?? 0 : 0;
    return value > capturedValue + 50;
  } catch {
    return false;
  }
}

function classify(
  beforeMover: number,
  afterMover: number,
  loss: number,
  isEngineBest: boolean,
  isBook: boolean,
  sacrifice: boolean,
): MoveLabel {
  if (beforeMover <= -9000) return isEngineBest ? 'best' : 'good';

  if (isBook && loss <= 55) return 'book';

  if (isEngineBest) {
    // A brilliant move gives a real piece away, is still the top engine move, and keeps a winning game.
    // Exclude positions that are already completely winning (more than +5) unless it is a forced mate.
    const stillWinning = (value: number) =>
      (value >= 100 && value <= 500) || value >= 8000;
    if (sacrifice && stillWinning(beforeMover) && stillWinning(afterMover)) return 'brilliant';
    // A great move finds the one path from a bad position back into the game.
    if (beforeMover <= -120 && afterMover >= -20) return 'great';
    // The top move is always at least "best", even in a lost position where the eval falls further.
    return 'best';
  }

  if (loss <= 15) return 'excellent';
  if (loss <= 40) return 'excellent';
  if (loss <= 85) return 'good';
  if (loss <= 180) return 'inaccuracy';
  if (loss <= 350) return 'mistake';
  return 'blunder';
}

function emptyCounts(): Record<MoveLabel, { w: number; b: number }> {
  return {
    brilliant: { w: 0, b: 0 },
    great: { w: 0, b: 0 },
    best: { w: 0, b: 0 },
    excellent: { w: 0, b: 0 },
    good: { w: 0, b: 0 },
    book: { w: 0, b: 0 },
    inaccuracy: { w: 0, b: 0 },
    mistake: { w: 0, b: 0 },
    blunder: { w: 0, b: 0 },
  };
}

export interface AnalyzeProgress {
  done: number;
  total: number;
}

export interface AnalysisOutput {
  report: GameReport;
  mistakes: MistakeItem[];
}

/**
 * Analyze every move of a PGN with Stockfish.
 * The engine runs in the browser, and only one position is evaluated at a time.
 */
export async function analyzeGame(
  pgn: string,
  options: {
    movetime?: number;
    onProgress?: (progress: AnalyzeProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<AnalysisOutput> {
  const { movetime = 140, onProgress, signal } = options;
  const source = new Chess();
  try {
    source.loadPgn(pgn);
  } catch {
    throw new Error('That PGN could not be read. Check the movetext and try again.');
  }

  const history = source.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('No moves were found in that PGN.');
  }
  if (history.length > 240) {
    throw new Error('This review supports games up to 240 plies (120 moves each).');
  }

  const headers = source.getHeaders();
  const sans = history.map((move) => move.san);
  const opening = detectOpening(sans)?.name ?? headers.Opening ?? 'Uncommon opening';
  const bookPlies = findBookPlies(sans, opening !== 'Uncommon opening');

  const fens: string[] = [];
  const replay = new Chess();
  fens.push(replay.fen());
  for (const move of history) {
    replay.move(move.san);
    fens.push(replay.fen());
  }

  const engine = getEngine();
  const evals: EngineEval[] = [];
  const total = fens.length;

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      throw new DOMException('Review cancelled.', 'AbortError');
    }
    const position = new Chess(fens[i]);
    if (position.isCheckmate()) {
      // The side to move has already been checkmated.
      evals.push({ cp: null, mate: -1, bestMove: null, pv: [], depth: 0 });
    } else if (
      position.isStalemate() ||
      position.isInsufficientMaterial() ||
      position.isThreefoldRepetition() ||
      position.isDrawByFiftyMoves()
    ) {
      evals.push({ cp: 0, mate: null, bestMove: null, pv: [], depth: 0 });
    } else {
      const result = await engine.analyze(fens[i], { movetime, multiPV: 1 });
      evals.push({
        cp: result.cp,
        mate: result.mate,
        bestMove: result.bestMove,
        pv: result.pv,
        depth: result.depth,
      });
    }
    onProgress?.({ done: i + 1, total });
    // Let the browser paint the progress bar between positions.
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }

  const moves: AnalyzedMove[] = [];
  const counts = emptyCounts();
  const mistakes: MistakeItem[] = [];
  const date = new Date().toISOString();

  for (let i = 0; i < history.length; i++) {
    const move = history[i];
    const color = move.color;
    const turnBefore = color;
    const turnAfter = color === 'w' ? 'b' : 'w';
    const before = whiteScore(evals[i], turnBefore);
    const after = whiteScore(evals[i + 1], turnAfter);

    const beforeMover = color === 'w' ? before.num : -before.num;
    const afterMover = color === 'w' ? after.num : -after.num;
    const loss = Math.max(0, beforeMover - afterMover);
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
    const bestMove = evals[i].bestMove ?? '';
    const isEngineBest = Boolean(bestMove) && bestMove === uci;
    const isBook = bookPlies.has(i);
    const sacrifice = looksLikeSacrifice(fens, evals, i, move);
    const label = classify(beforeMover, afterMover, loss, isEngineBest, isBook, sacrifice);
    const accuracy = moveAccuracy(beforeMover, afterMover);
    const bestSan = bestMove ? uciToSan(fens[i], bestMove) : move.san;

    counts[label][color] += 1;

    const analyzed: AnalyzedMove = {
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      san: move.san,
      uci,
      color,
      fenBefore: fens[i],
      fenAfter: fens[i + 1],
      bestMove,
      bestSan,
      whiteBefore: before.num,
      whiteAfter: after.num,
      mateBefore: before.mate,
      mateAfter: after.mate,
      label,
      loss,
      accuracy,
      comment: '',
      pv: evals[i].pv,
    };
    analyzed.comment = explainAnalyzedMove(analyzed, { opening });
    moves.push(analyzed);

    if (
      bestMove &&
      (label === 'inaccuracy' || label === 'mistake' || label === 'blunder') &&
      mistakes.length < 18
    ) {
      mistakes.push({
        id: uid('mis'),
        ply: i + 1,
        fen: fens[i],
        bestMove,
        bestSan,
        playedSan: move.san,
        label,
        opening,
        date,
        source: `${headers.White || 'White'} vs ${headers.Black || 'Black'}`,
      });
    }
  }

  const whiteMoves = moves.filter((m) => m.color === 'w');
  const blackMoves = moves.filter((m) => m.color === 'b');
  const avg = (values: number[]) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

  const report: GameReport = {
    id: uid('review'),
    white: headers.White || 'White',
    black: headers.Black || 'Black',
    result: headers.Result || '*',
    opening,
    moves,
    whiteAccuracy: Math.round(avg(whiteMoves.map((m) => m.accuracy))),
    blackAccuracy: Math.round(avg(blackMoves.map((m) => m.accuracy))),
    counts,
    evalGraph: evals.map((e, index) => whiteScore(e, index % 2 === 0 ? 'w' : 'b').num),
    pgn,
    date,
    // Stockfish reports a placeholder depth such as 245 when it finds a forced mate.
    // Report the deepest normal search instead so the number stays meaningful.
    depth: Math.max(...evals.filter((e) => e.mate === null).map((e) => e.depth), 0),
  };

  return { report, mistakes };
}

/** Read only the metadata of a PGN for previews and quick validation. */
export function inspectPgn(pgn: string): {
  white: string;
  black: string;
  result: string;
  moves: number;
  opening: string;
} {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    throw new Error('That PGN could not be read. Check the movetext and try again.');
  }
  const history = chess.history({ verbose: true });
  if (!history.length) throw new Error('No moves were found in that PGN.');
  const headers = chess.getHeaders();
  return {
    white: headers.White || 'White',
    black: headers.Black || 'Black',
    result: headers.Result || '*',
    moves: Math.ceil(history.length / 2),
    opening:
      detectOpening(history.map((m) => m.san))?.name ?? headers.Opening ?? 'Uncommon opening',
  };
}

/** A helper for components that only need the SAN of a UCI move. */
export function describeUci(fen: string, uci: string): string {
  const move = parseUci(uci);
  return uciToSan(fen, `${move.from}${move.to}${move.promotion ?? ''}`);
}
