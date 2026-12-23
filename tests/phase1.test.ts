import { describe, expect, test } from 'bun:test';
import { Chess } from 'chess.js';
import {
  gridToSquare,
  pieceGlyph,
  pieceImage,
  promotionOptions,
  replayLine,
  squareToGrid,
  uciToSan,
  parseUci,
  moveToUci,
} from '../src/lib/chessUtils';
import {
  ACTIVE_GAME_KEY,
  clearActiveGame,
  parseActiveGame,
  readActiveGame,
  writeActiveGame,
  type ActiveGameState,
} from '../src/lib/activeGame';
import { parseConsent } from '../src/lib/consent';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('chess rules used by the app (chess.js)', () => {
  test('legal move validation rejects illegal moves', () => {
    const chess = new Chess();
    expect(chess.moves()).toContain('e4');
    expect(() => chess.move('Ke2')).toThrow();
    expect(() => chess.move('Qh5')).toThrow();
    chess.move('e4');
    expect(() => chess.move('e4')).toThrow();
    expect(() => chess.move('Qh5')).toThrow();
    chess.move('e5');
    expect(chess.history()).toEqual(['e4', 'e5']);
  });

  test('castling kingside and queenside moves both pieces', () => {
    const kingside = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']) kingside.move(san);
    expect(kingside.get('g1')?.type).toBe('k');
    expect(kingside.get('f1')?.type).toBe('r');
    expect(kingside.history({ verbose: true }).at(-1)?.flags).toContain('k');

    const queenside = new Chess('r3k2r/pppq1ppp/2npbn2/4p3/4P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1');
    const move = queenside.move('O-O-O');
    expect(move.san).toBe('O-O-O');
    expect(queenside.get('c1')?.type).toBe('k');
    expect(queenside.get('d1')?.type).toBe('r');
  });

  test('en passant is legal only at once and removes the passed pawn', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    const chess = new Chess(fen);
    const ep = chess.moves({ verbose: true }).filter((move) => move.flags.includes('e'));
    expect(ep).toHaveLength(1);
    expect(ep[0].san).toBe('exd6');
    chess.move('exd6');
    expect(chess.get('d6')?.type).toBe('p');
    expect(chess.get('d5')).toBeUndefined();
    expect(chess.history({ verbose: true })[0].captured).toBe('p');

    const late = new Chess(fen);
    late.move('Nf3');
    late.move('Nc6');
    expect(late.moves({ verbose: true }).filter((move) => move.flags.includes('e'))).toHaveLength(0);
  });

  test('promotionOptions finds all four pieces and makes a promotion move', () => {
    const fen = '8/P7/8/8/8/8/7k/K7 w - - 0 1';
    expect(promotionOptions(fen, 'a7', 'a8')).toEqual(['q', 'r', 'b', 'n']);
    expect(promotionOptions(fen, 'a7', 'a7')).toEqual([]);
    expect(promotionOptions(START, 'e2', 'e4')).toEqual([]);
    expect(promotionOptions('not a fen', 'a7', 'a8')).toEqual([]);

    const capturePromo = '1r5k/P6p/8/8/8/8/8/K7 w - - 0 1';
    expect(promotionOptions(capturePromo, 'a7', 'b8')).toEqual(['q', 'r', 'b', 'n']);

    for (const piece of ['q', 'r', 'b', 'n'] as const) {
      const chess = new Chess(fen);
      const move = chess.move({ from: 'a7', to: 'a8', promotion: piece });
      expect(move.san).toBe(`a8=${piece.toUpperCase()}`);
      expect(chess.get('a8')?.type).toBe(piece);
    }
  });

  test('checkmate ends the game and blocks further moves', () => {
    const chess = new Chess();
    for (const san of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(san);
    expect(chess.isCheck()).toBe(true);
    expect(chess.isCheckmate()).toBe(true);
    expect(chess.isGameOver()).toBe(true);
    expect(() => chess.move('e4')).toThrow();
  });

  test('stalemate is a draw without check', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(chess.inCheck()).toBe(false);
    expect(chess.isStalemate()).toBe(true);
    expect(chess.isDraw()).toBe(true);
  });

  test('threefold repetition', () => {
    const chess = new Chess();
    for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) chess.move(san);
    expect(chess.isThreefoldRepetition()).toBe(true);
    expect(chess.isDraw()).toBe(true);
  });

  test('fifty-move rule', () => {
    const chess = new Chess('8/8/8/8/8/4k3/8/R3K2R w KQ - 99 60');
    expect(chess.isDrawByFiftyMoves()).toBe(false);
    chess.move('Ra2');
    expect(chess.isDrawByFiftyMoves()).toBe(true);
  });

  test('insufficient material', () => {
    expect(new Chess('8/8/4k3/8/8/4K3/8/8 w - - 0 1').isInsufficientMaterial()).toBe(true);
    expect(new Chess('8/8/4k3/8/8/4K3/7Q/8 w - - 0 1').isInsufficientMaterial()).toBe(false);
  });

  test('PGN and SAN history stays in sync after undo', () => {
    const chess = new Chess();
    chess.setHeader('White', 'Ada');
    chess.setHeader('Black', 'Engine');
    chess.move('e4');
    chess.move('d5');
    chess.move('exd5');
    expect(chess.history()).toEqual(['e4', 'd5', 'exd5']);
    expect(chess.history({ verbose: true })[2].captured).toBe('p');
    chess.undo();
    expect(chess.history()).toEqual(['e4', 'd5']);
    expect(chess.pgn()).toContain('1. e4 d5');
    expect(chess.getHeaders().White).toBe('Ada');
  });
});

describe('board helpers', () => {
  test('grid mapping flips with orientation', () => {
    expect(squareToGrid('a8', 'white')).toEqual({ row: 0, col: 0 });
    expect(squareToGrid('h1', 'white')).toEqual({ row: 7, col: 7 });
    expect(squareToGrid('a8', 'black')).toEqual({ row: 7, col: 7 });
    expect(squareToGrid('h1', 'black')).toEqual({ row: 0, col: 0 });
    expect(gridToSquare(0, 0, 'white')).toBe('a8');
    expect(gridToSquare(0, 0, 'black')).toBe('h1');
  });

  test('UCI helpers', () => {
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(moveToUci({ from: 'a7', to: 'a8', promotion: 'n' })).toBe('a7a8n');
    expect(uciToSan(START, 'e2e4')).toBe('e4');
    expect(uciToSan(START, 'e2e5')).toBe('e2e5');
  });

  test('piece asset paths', () => {
    expect(pieceImage({ type: 'n', color: 'w' })).toContain('pieces/wN.svg');
    expect(pieceGlyph({ type: 'q', color: 'b' })).toBe('♛');
  });

  test('replayLine rejects an illegal line', () => {
    expect(replayLine(START, ['e4', 'e5']).san).toEqual(['e4', 'e5']);
    expect(() => replayLine(START, ['e4', 'e5', 'e4'])).toThrow();
    expect(() => replayLine(START, ['e4', 'e5', 'Qh9'])).toThrow();
  });
});

describe('active game persistence', () => {
  const valid: ActiveGameState = {
    version: 1,
    moves: ['e4', 'e5', 'Nf3'],
    playerColor: 'w',
    levelId: 'club',
    timeMinutes: 10,
    clocks: { w: 590, b: 600 },
    orientation: 'black',
    lastMove: { from: 'g1', to: 'f3' },
    gameOver: null,
    recorded: false,
    savedAt: 1700000000000,
  };

  test('valid save round-trips', () => {
    const parsed = parseActiveGame(valid);
    expect(parsed).toEqual(valid);
  });

  test('corrupt or unsafe saves are rejected', () => {
    expect(parseActiveGame(null)).toBeNull();
    expect(parseActiveGame('x')).toBeNull();
    expect(parseActiveGame({ ...valid, version: 2 })).toBeNull();
    expect(parseActiveGame({ ...valid, moves: ['e4', 'e5', 'Qh9'] })).toBeNull();
    expect(parseActiveGame({ ...valid, moves: 'e4' })).toBeNull();
    expect(parseActiveGame({ ...valid, levelId: 'grandmaster' })).toBeNull();
    expect(parseActiveGame({ ...valid, timeMinutes: 99 })).toBeNull();
    expect(parseActiveGame({ ...valid, playerColor: 'red' })).toBeNull();
    expect(parseActiveGame({ ...valid, orientation: 'sideways' })).toBeNull();
  });

  test('unsafe values are clamped or dropped', () => {
    const parsed = parseActiveGame({
      ...valid,
      clocks: { w: -50, b: 'x' },
      gameOver: { result: 'win', reason: 'Checkmate', title: 'You win' },
      recorded: 'yes',
      lastMove: { from: 'g1' },
    });
    expect(parsed?.clocks).toEqual({ w: 0, b: 0 });
    expect(parsed?.gameOver?.result).toBe('win');
    expect(parsed?.recorded).toBe(false);
    expect(parsed?.lastMove).toBeNull();
    expect(parseActiveGame({ ...valid, gameOver: { result: 'nonsense' } })?.gameOver).toBeNull();
  });

  test('read, write and clear ignore blocked storage', () => {
    // No localStorage exists in the Bun test runtime. Helpers must not throw.
    expect(readActiveGame()).toBeNull();
    expect(writeActiveGame(valid)).toBe(false);
    expect(() => clearActiveGame()).not.toThrow();
    expect(ACTIVE_GAME_KEY).toBe('enpassant:v1:active-game');
  });
});

describe('cookie consent parsing', () => {
  test('accepts only current, valid consent', () => {
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent({ version: 1, analytics: 'yes', marketing: false })).toBeNull();
    expect(parseConsent({ version: 2, analytics: true, marketing: false })).toBeNull();
    const parsed = parseConsent({ version: 1, analytics: true, marketing: false, updatedAt: 'now' });
    expect(parsed).toEqual({
      version: 1,
      necessary: true,
      analytics: true,
      marketing: false,
      updatedAt: 'now',
    });
  });
});
