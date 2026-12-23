import { Chess } from 'chess.js';
import type { AccountDetails, AccountRatings, AccountSource, ImportedGame } from '../types';
import { detectOpening } from './chessUtils';

const REQUEST_TIMEOUT = 25000;
const ALL_TIMEOUT = 75000;

/** Local storage stays healthy up to this many imported games. */
export const IMPORT_ALL_CAP = 500;

async function request(
  url: string,
  source: AccountSource,
  headers: Record<string, string> = {},
  timeout = REQUEST_TIMEOUT,
): Promise<Response> {
  const label = source === 'lichess' ? 'Lichess' : 'Chess.com';
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  let response: Response;
  try {
    response = await fetch(url, { headers, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`${label} took too long to answer. Check your connection and try again.`);
    }
    throw new Error(`Could not reach ${label}. Check your internet connection and try again.`);
  } finally {
    window.clearTimeout(timer);
  }

  if (response.status === 404) {
    throw new Error(`We could not find that username on ${label}. Check the spelling and try again.`);
  }
  if (response.status === 429) {
    throw new Error(`${label} is receiving many requests. Wait a minute, then try again.`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error(`${label} refused the request. Wait a moment, then try again.`);
  }
  if (!response.ok) {
    throw new Error(`${label} returned an error (${response.status}). Try again later.`);
  }
  return response;
}

function cleanUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
}

function pgnSummary(pgn: string): { moves: number; opening: string | null } | null {
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    const history = chess.history({ verbose: true });
    if (!history.length) return null;
    const headers = chess.getHeaders();
    return {
      moves: Math.ceil(history.length / 2),
      opening:
        detectOpening(history.map((move) => move.san))?.name ?? headers.Opening ?? null,
    };
  } catch {
    return null;
  }
}

function readHeader(pgn: string, name: string): string | null {
  const match = pgn.match(new RegExp(`\\[${name} "([^"]*)"\\]`));
  return match ? match[1] : null;
}

function lichessTimeControl(value: string | null, speed: string): string {
  if (value && value !== '-') return value;
  if (speed === 'bullet') return 'Bullet';
  if (speed === 'blitz') return 'Blitz';
  if (speed === 'rapid') return 'Rapid';
  if (speed === 'classical') return 'Classical';
  if (speed === 'correspondence') return 'Daily';
  return 'Standard';
}

function chesscomTimeControl(raw: unknown, timeClass: string): string {
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : '';
  if (text.includes('/')) return 'Daily';
  if (text.includes('+')) {
    const [base, inc] = text.split('+');
    const minutes = Number(base) / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}+${inc}`;
  }
  const seconds = Number(text);
  if (Number.isFinite(seconds) && seconds > 0) {
    const minutes = seconds / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}+0`;
  }
  return timeClass ? timeClass[0].toUpperCase() + timeClass.slice(1) : 'Standard';
}

function numericRating(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : undefined;
}

interface LichessGameJson {
  id?: string;
  variant?: string;
  speed?: string;
  rated?: boolean;
  createdAt?: number;
  lastMoveAt?: number;
  winner?: 'white' | 'black';
  status?: string;
  opening?: { eco?: string; name?: string };
  players?: {
    white?: { user?: { name?: string }; rating?: number };
    black?: { user?: { name?: string }; rating?: number };
  };
  pgn?: string;
  moves?: string;
}

interface LichessProfileJson {
  username?: string;
  id?: string;
  title?: string;
  url?: string;
  perfs?: Record<string, { rating?: number; games?: number }>;
  count?: { all?: number };
}

export interface AccountFetchResult {
  username: string;
  games: ImportedGame[];
  hasMore: boolean;
  details?: AccountDetails;
}

/**
 * Import a Lichess user's standard games (newest first) using the public Lichess API.
 * Pass 'all' to fetch the full available history (capped for local storage).
 * No token or password is needed.
 */
export async function fetchLichessGames(
  rawUsername: string,
  limit: number | 'all' = 25,
): Promise<AccountFetchResult> {
  const username = cleanUsername(rawUsername);
  if (!username) throw new Error('Enter your Lichess username.');

  const profileRes = await request(
    `https://lichess.org/api/user/${encodeURIComponent(username)}`,
    'lichess',
    { Accept: 'application/json' },
  );
  const profile = (await profileRes.json()) as LichessProfileJson;
  const displayName = profile.username ?? profile.id ?? username;
  const lookup = (profile.username ?? username).toLowerCase();
  const perfs = profile.perfs ?? {};
  const ratings: AccountRatings = {
    bullet: numericRating(perfs.bullet?.rating) ?? numericRating(perfs.ultraBullet?.rating),
    blitz: numericRating(perfs.blitz?.rating),
    rapid: numericRating(perfs.rapid?.rating),
    classical: numericRating(perfs.classical?.rating),
    daily: numericRating(perfs.correspondence?.rating),
    puzzles: numericRating(perfs.puzzle?.rating),
  };
  const details: AccountDetails = {
    ratings,
    profileUrl: profile.url ?? `https://lichess.org/@/${displayName}`,
    title: profile.title,
    totalGames: profile.count?.all,
  };

  const fetchCount = limit === 'all' ? IMPORT_ALL_CAP : Math.min(IMPORT_ALL_CAP, Math.max(1, limit));
  const gamesRes = await request(
    `https://lichess.org/api/games/user/${encodeURIComponent(lookup)}?max=${fetchCount}&pgnInJson=true&opening=true&moves=true&clocks=false&evals=false&sort=dateDesc`,
    'lichess',
    { Accept: 'application/x-ndjson' },
    limit === 'all' ? ALL_TIMEOUT : REQUEST_TIMEOUT,
  );
  const text = await gamesRes.text();
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const games: ImportedGame[] = [];
  for (const line of lines) {
    let raw: LichessGameJson;
    try {
      raw = JSON.parse(line) as LichessGameJson;
    } catch {
      continue;
    }
    if (raw.variant && raw.variant !== 'standard') continue;
    if (!raw.pgn || !raw.id) continue;
    const white = raw.players?.white?.user?.name ?? 'White';
    const black = raw.players?.black?.user?.name ?? 'Black';
    const isWhite = white.toLowerCase() === lookup;
    const isBlack = black.toLowerCase() === lookup;
    if (!isWhite && !isBlack) continue;
    const summary = pgnSummary(raw.pgn);
    if (!summary) continue;

    const playerColor: 'w' | 'b' = isWhite ? 'w' : 'b';
    const opponent = isWhite ? black : white;
    const speed = raw.speed ?? 'standard';
    games.push({
      id: `li:${raw.id}`,
      source: 'lichess',
      username: displayName,
      url: `https://lichess.org/${raw.id}`,
      white,
      black,
      playerColor,
      opponent,
      result: isWhite
        ? raw.winner === 'white'
          ? 'win'
          : raw.winner === 'black'
            ? 'loss'
            : 'draw'
        : raw.winner === 'black'
          ? 'win'
          : raw.winner === 'white'
            ? 'loss'
            : 'draw',
      resultLabel:
        raw.winner === 'white' ? '1-0' : raw.winner === 'black' ? '0-1' : '1/2-1/2',
      timeClass: speed,
      timeControl: lichessTimeControl(readHeader(raw.pgn, 'TimeControl'), speed),
      playedAt: raw.lastMoveAt ?? raw.createdAt ?? Date.now(),
      opening:
        raw.opening?.name ?? readHeader(raw.pgn, 'Opening') ?? summary.opening ?? 'Uncommon opening',
      eco: raw.opening?.eco ?? readHeader(raw.pgn, 'ECO') ?? undefined,
      playerRating: numericRating(
        isWhite ? raw.players?.white?.rating : raw.players?.black?.rating,
      ),
      opponentRating: numericRating(
        isWhite ? raw.players?.black?.rating : raw.players?.white?.rating,
      ),
      rated: raw.rated,
      pgn: raw.pgn,
      moves: summary.moves,
      status: 'pending',
    });
    if (games.length >= fetchCount) break;
  }

  return {
    username: displayName,
    games,
    hasMore: lines.length >= fetchCount || games.length >= fetchCount,
    details,
  };
}

interface ChesscomGameJson {
  url?: string;
  pgn?: string;
  time_control?: string;
  end_time?: number;
  rated?: boolean;
  time_class?: string;
  rules?: string;
  white?: { username?: string; result?: string; rating?: number };
  black?: { username?: string; result?: string; rating?: number };
}

interface ChesscomStatsJson {
  chess_bullet?: { last?: { rating?: number }; record?: { win?: number; loss?: number; draw?: number } };
  chess_blitz?: { last?: { rating?: number }; record?: { win?: number; loss?: number; draw?: number } };
  chess_rapid?: { last?: { rating?: number }; record?: { win?: number; loss?: number; draw?: number } };
  chess_daily?: { last?: { rating?: number }; record?: { win?: number; loss?: number; draw?: number } };
  tactics?: { highest?: { rating?: number } };
}

/**
 * Import a Chess.com user's standard games from the public archive API.
 * Pass 'all' to walk every archive month (capped for local storage).
 * No token or password is needed.
 */
export async function fetchChesscomGames(
  rawUsername: string,
  limit: number | 'all' = 25,
): Promise<AccountFetchResult> {
  const username = cleanUsername(rawUsername);
  if (!username) throw new Error('Enter your Chess.com username.');
  const lookup = username.toLowerCase();

  const profileRes = await request(
    `https://api.chess.com/pub/player/${encodeURIComponent(lookup)}`,
    'chesscom',
    { Accept: 'application/json' },
  );
  const profile = (await profileRes.json()) as {
    username?: string;
    name?: string;
    title?: string;
    url?: string;
    player_id?: number;
  };
  const displayName = profile.username ?? username;

  const ratingLimit = limit === 'all' ? IMPORT_ALL_CAP : Math.min(IMPORT_ALL_CAP, Math.max(1, limit));
  const details: AccountDetails = {
    profileUrl: profile.url ?? `https://www.chess.com/member/${displayName}`,
    title: profile.title,
  };
  try {
    const statsRes = await request(
      `https://api.chess.com/pub/player/${encodeURIComponent(lookup)}/stats`,
      'chesscom',
      { Accept: 'application/json' },
    );
    const stats = (await statsRes.json()) as ChesscomStatsJson;
    const gamesIn = (entry?: { record?: { win?: number; loss?: number; draw?: number } }) =>
      (entry?.record?.win ?? 0) + (entry?.record?.loss ?? 0) + (entry?.record?.draw ?? 0);
    details.ratings = {
      bullet: numericRating(stats.chess_bullet?.last?.rating),
      blitz: numericRating(stats.chess_blitz?.last?.rating),
      rapid: numericRating(stats.chess_rapid?.last?.rating),
      daily: numericRating(stats.chess_daily?.last?.rating),
      puzzles: numericRating(stats.tactics?.highest?.rating),
    };
    details.totalGames =
      gamesIn(stats.chess_bullet) +
      gamesIn(stats.chess_blitz) +
      gamesIn(stats.chess_rapid) +
      gamesIn(stats.chess_daily);
  } catch {
    // Ratings are a bonus. The game import still works if the stats endpoint is busy.
  }

  const archiveRes = await request(
    `https://api.chess.com/pub/player/${encodeURIComponent(lookup)}/games/archives`,
    'chesscom',
    { Accept: 'application/json' },
  );
  const archiveData = (await archiveRes.json()) as { archives?: string[] };
  const archives = [...(archiveData.archives ?? [])].reverse();

  const games: ImportedGame[] = [];
  let scanned = 0;
  let hasMore = false;
  const scanCap = limit === 'all' ? archives.length : 30;

  for (let archiveIndex = 0; archiveIndex < archives.length; archiveIndex++) {
    const monthUrl = archives[archiveIndex];
    if (games.length >= ratingLimit) {
      hasMore = archiveIndex < archives.length;
      break;
    }
    if (scanned >= scanCap) {
      hasMore = true;
      break;
    }
    scanned += 1;
    const monthRes = await request(monthUrl, 'chesscom', { Accept: 'application/json' });
    const monthData = (await monthRes.json()) as { games?: ChesscomGameJson[] };
    const monthGames = [...(monthData.games ?? [])].sort(
      (a, b) => (b.end_time ?? 0) - (a.end_time ?? 0),
    );

    for (const raw of monthGames) {
      if (games.length >= ratingLimit) {
        hasMore = true;
        break;
      }
      if (raw.rules && raw.rules !== 'chess') continue;
      if (!raw.pgn) continue;
      const white = raw.white?.username ?? 'White';
      const black = raw.black?.username ?? 'Black';
      const isWhite = white.toLowerCase() === lookup;
      const isBlack = black.toLowerCase() === lookup;
      if (!isWhite && !isBlack) continue;
      const summary = pgnSummary(raw.pgn);
      if (!summary) continue;

      const me = isWhite ? raw.white : raw.black;
      const opponent = isWhite ? black : white;
      const result: ImportedGame['result'] =
        me?.result === 'win' ? 'win' : me?.result === 'draw' ? 'draw' : 'loss';
      const resultLabel =
        raw.white?.result === 'win'
          ? '1-0'
          : raw.black?.result === 'win'
            ? '0-1'
            : '1/2-1/2';
      const timeClass = raw.time_class ?? 'standard';
      const endTime = raw.end_time ?? 0;
      games.push({
        id: `cc:${raw.url ?? `${white}-${black}-${endTime}`}`,
        source: 'chesscom',
        username: displayName,
        url: raw.url,
        white,
        black,
        playerColor: isWhite ? 'w' : 'b',
        opponent,
        result,
        resultLabel,
        timeClass,
        timeControl: chesscomTimeControl(raw.time_control, timeClass),
        playedAt: endTime ? endTime * 1000 : Date.now(),
        opening: readHeader(raw.pgn, 'Opening') ?? summary.opening ?? 'Uncommon opening',
        eco: readHeader(raw.pgn, 'ECO') ?? undefined,
        playerRating: numericRating(isWhite ? raw.white?.rating : raw.black?.rating),
        opponentRating: numericRating(isWhite ? raw.black?.rating : raw.white?.rating),
        rated: raw.rated,
        pgn: raw.pgn,
        moves: summary.moves,
        status: 'pending',
      });
    }
  }

  return { username: displayName, games, hasMore, details };
}

export async function fetchAccountGames(
  source: AccountSource,
  username: string,
  limit: number | 'all' = 25,
): Promise<AccountFetchResult> {
  return source === 'lichess'
    ? fetchLichessGames(username, limit)
    : fetchChesscomGames(username, limit);
}
