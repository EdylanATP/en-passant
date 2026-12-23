import { Chess } from 'chess.js';

export const ACTIVE_GAME_KEY = 'enpassant:v1:active-game';

export interface StoredGameOver {
  result: 'win' | 'loss' | 'draw';
  reason: string;
  title: string;
}

export interface ActiveGameState {
  version: 1;
  moves: string[];
  playerColor: 'w' | 'b';
  levelId: string;
  timeMinutes: number;
  clocks: { w: number; b: number };
  orientation: 'white' | 'black';
  lastMove: { from: string; to: string } | null;
  gameOver: StoredGameOver | null;
  recorded: boolean;
  savedAt: number;
}

const LEVEL_IDS = ['rookie', 'club', 'expert', 'master'];
const TIME_OPTIONS = [0, 5, 10, 15];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rebuild a chess position from stored SAN moves. Returns null for broken data. */
export function replayMoves(moves: unknown): Chess | null {
  if (!Array.isArray(moves) || !moves.every((move) => typeof move === 'string')) return null;
  try {
    const chess = new Chess();
    for (const san of moves) {
      if (!san.trim()) return null;
      chess.move(san);
    }
    return chess;
  } catch {
    return null;
  }
}

/** Validate untrusted JSON (for example from localStorage) into a safe active game. */
export function parseActiveGame(value: unknown): ActiveGameState | null {
  if (!isRecord(value)) return null;
  if (value.version !== 1) return null;
  if (replayMoves(value.moves) === null) return null;
  if (value.playerColor !== 'w' && value.playerColor !== 'b') return null;
  if (typeof value.levelId !== 'string' || !LEVEL_IDS.includes(value.levelId)) return null;
  if (typeof value.timeMinutes !== 'number' || !TIME_OPTIONS.includes(value.timeMinutes)) return null;
  if (value.orientation !== 'white' && value.orientation !== 'black') return null;

  const rawClocks = isRecord(value.clocks) ? value.clocks : {};
  const clock = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(24 * 3600, Math.floor(v))) : 0;

  let lastMove: { from: string; to: string } | null = null;
  if (isRecord(value.lastMove) && typeof value.lastMove.from === 'string' && typeof value.lastMove.to === 'string') {
    lastMove = { from: value.lastMove.from.slice(0, 2), to: value.lastMove.to.slice(0, 2) };
  }

  let gameOver: StoredGameOver | null = null;
  if (isRecord(value.gameOver)) {
    const result = value.gameOver.result;
    if (result === 'win' || result === 'loss' || result === 'draw') {
      gameOver = {
        result,
        reason: typeof value.gameOver.reason === 'string' ? value.gameOver.reason.slice(0, 80) : 'Game over',
        title: typeof value.gameOver.title === 'string' ? value.gameOver.title.slice(0, 120) : 'Game over',
      };
    }
  }

  return {
    version: 1,
    moves: (value.moves as string[]).slice(0, 600),
    playerColor: value.playerColor,
    levelId: value.levelId,
    timeMinutes: value.timeMinutes,
    clocks: { w: clock(rawClocks.w), b: clock(rawClocks.b) },
    orientation: value.orientation,
    lastMove,
    gameOver,
    recorded: value.recorded === true,
    savedAt: typeof value.savedAt === 'number' && Number.isFinite(value.savedAt) ? value.savedAt : Date.now(),
  };
}

export function readActiveGame(): ActiveGameState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_GAME_KEY);
    if (!raw) return null;
    return parseActiveGame(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeActiveGame(state: ActiveGameState): boolean {
  try {
    localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveGame(): void {
  try {
    localStorage.removeItem(ACTIVE_GAME_KEY);
  } catch {
    // Storage can be blocked in private mode.
  }
}
