import { Chess } from 'chess.js';
import type { Opening } from '../types';
import { findOpeningByMoves } from '../data/openings';

export type Orientation = 'white' | 'black';

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** URL of the clean vector piece image (Lichess cburnett set). */
export function pieceImage(piece: { type: string; color: string }): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}pieces/${piece.color}${piece.type.toUpperCase()}.svg`;
}

export function pieceGlyph(piece: { type: string; color: string }): string {
  const glyphs: Record<string, string> = {
    k: '♚',
    q: '♛',
    r: '♜',
    b: '♝',
    n: '♞',
    p: '♟',
  };
  return glyphs[piece.type] ?? '';
}

export function isLightSquare(square: string): boolean {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  return (file + rank) % 2 === 1;
}

/** Returns the visual row and column of a square for the given board orientation. */
export function squareToGrid(square: string, orientation: Orientation): { row: number; col: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const row = orientation === 'white' ? 8 - rank : rank - 1;
  const col = orientation === 'white' ? file : 7 - file;
  return { row, col };
}

export function gridToSquare(row: number, col: number, orientation: Orientation): string {
  const rank = orientation === 'white' ? 8 - row : row + 1;
  const file = orientation === 'white' ? col : 7 - col;
  return `${String.fromCharCode(97 + file)}${rank}`;
}

/** Promotion pieces that are legal for a move from → to. Empty when it is not a promotion. */
export function promotionOptions(fen: string, from: string, to: string): string[] {
  try {
    const chess = new Chess(fen);
    const options = chess
      .moves({ square: from as never, verbose: true })
      .filter((move) => move.to === to && move.promotion)
      .map((move) => move.promotion as string);
    const order = ['q', 'r', 'b', 'n'];
    return order.filter((piece) => options.includes(piece));
  } catch {
    return [];
  }
}

export function parseUci(uci: string): { from: string; to: string; promotion?: string } {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  };
}

export function moveToUci(move: { from: string; to: string; promotion?: string }): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function uciToSan(fen: string, uci: string): string {
  try {
    const chess = new Chess(fen);
    const move = chess.move(parseUci(uci));
    return move.san;
  } catch {
    return uci;
  }
}

/** Format a white-perspective numeric score. Mate scores are folded into ±(10000 - n*100). */
export function formatEval(white: number, mate: number | null = null): string {
  if (mate !== null) {
    return `${mate > 0 ? '+M' : '-M'}${Math.abs(mate)}`;
  }
  if (white >= 9000) return '+M';
  if (white <= -9000) return '-M';
  const pawns = white / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

/** White's winning chances as a percentage, used by the eval bar. */
export function evalToPercent(white: number, mate: number | null = null): number {
  if (mate !== null && mate > 0) return 100;
  if (mate !== null && mate < 0) return 0;
  if (white >= 9000) return 100;
  if (white <= -9000) return 0;
  const clamped = Math.max(-900, Math.min(900, white));
  const p = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(2, Math.min(98, p));
}

/** Convert a huge mate score into a readable "M3" / "-M2" style label. */
export function formatWhiteEval(white: number, mate: number | null = null): string {
  if (mate !== null) {
    return `${mate > 0 ? '+M' : '-M'}${Math.abs(mate)}`;
  }
  return formatEval(white, null);
}

/** Find an opening from the Lichess opening book that matches the longest prefix of played moves. */
export function detectOpening(sans: string[]): Opening | null {
  return findOpeningByMoves(sans);
}

/** Build piece placement from a FEN for lightweight board snapshots. */
export function boardFromFen(fen: string): ({ type: string; color: 'w' | 'b' } | null)[][] {
  const rows = fen.split(' ')[0].split('/');
  return rows.map((row) => {
    const squares: ({ type: string; color: 'w' | 'b' } | null)[] = [];
    for (const char of row) {
      if (/\d/.test(char)) {
        for (let i = 0; i < Number(char); i++) squares.push(null);
      } else {
        squares.push({
          type: char.toLowerCase(),
          color: char === char.toUpperCase() ? 'w' : 'b',
        });
      }
    }
    return squares;
  });
}

export function playSound(kind: 'move' | 'capture' | 'success' | 'error'): void {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    const settings: Record<typeof kind, { freq: number; dur: number; type: OscillatorType }> = {
      move: { freq: 420, dur: 0.06, type: 'triangle' },
      capture: { freq: 250, dur: 0.09, type: 'square' },
      success: { freq: 640, dur: 0.14, type: 'sine' },
      error: { freq: 150, dur: 0.16, type: 'sawtooth' },
    };
    const s = settings[kind];
    osc.type = s.type;
    osc.frequency.setValueAtTime(s.freq, now);
    if (kind === 'success') osc.frequency.exponentialRampToValueAtTime(880, now + s.dur);
    if (kind === 'error') osc.frequency.exponentialRampToValueAtTime(95, now + s.dur);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + s.dur);
    osc.start(now);
    osc.stop(now + s.dur + 0.02);
    window.setTimeout(() => void ctx.close(), (s.dur + 0.08) * 1000);
  } catch {
    // Sound is a nice-to-have. Ignore browsers that block audio.
  }
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(from: string, to: string): number {
  if (!from) return Infinity;
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return iso;
  }
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

/** Validate a sequence of SAN moves from a starting FEN. Used by tests and opening preview. */
export function replayLine(startFen: string, moves: string[]): { fen: string; san: string[] } {
  const chess = new Chess(startFen);
  const san: string[] = [];
  for (const move of moves) {
    const result = chess.move(move);
    san.push(result.san);
  }
  return { fen: chess.fen(), san };
}
