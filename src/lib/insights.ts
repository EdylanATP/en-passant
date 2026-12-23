import type { AccountSource, AnalyzedMove, GameReport, ImportedGame, MoveLabel } from '../types';
import { LABEL_META, LABEL_ORDER } from '../data/skills';
import { openingFamily } from '../data/openings';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface PhaseStats {
  moves: number;
  accuracy: number | null;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
}

export interface InsightDimension {
  key: string;
  title: string;
  score: number;
  detail: string;
  tip: string;
}

export interface CommonMistake {
  key: string;
  label: MoveLabel;
  count: number;
  phase: GamePhase;
  opening: string;
  example: string;
  gameId: string;
  ply: number;
}

export interface OpeningStat {
  name: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
  accuracy: number;
}

export interface ColorStats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  accuracy: number;
}

export type TimeClassKey = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | 'other';

export interface TimeClassStat {
  key: TimeClassKey;
  label: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
}

export interface OpeningSummary {
  name: string;
  family: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
  avgOpponentRating: number | null;
}

export interface RecentFormItem {
  gameId: string;
  result: 'win' | 'draw' | 'loss';
  opponent: string;
  opponentRating?: number;
  playedAt: number;
  source: AccountSource;
  url?: string;
}

export interface MonthStat {
  key: string;
  label: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
}

export interface AccountGameStats {
  total: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
  rated: number;
  colors: {
    white: { games: number; wins: number; draws: number; losses: number; scorePct: number };
    black: { games: number; wins: number; draws: number; losses: number; scorePct: number };
  };
  timeClasses: TimeClassStat[];
  openings: OpeningSummary[];
  openingFamilies: { name: string; games: number; wins: number; draws: number; losses: number; scorePct: number }[];
  recentForm: RecentFormItem[];
  currentStreak: { kind: 'win' | 'draw' | 'loss' | 'none'; count: number };
  unbeatenStreak: number;
  avgOpponentRating: number | null;
  bestWin: { opponent: string; rating: number; playedAt: number; url?: string; source: AccountSource } | null;
  toughestLoss: { opponent: string; rating: number; playedAt: number } | null;
  ratingRange: { min: number; max: number } | null;
  longestGame: { moves: number; opponent: string; result: 'win' | 'loss' | 'draw' } | null;
  avgMoves: number;
  monthly: MonthStat[];
}

export interface AccountInsights {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
  avgAccuracy: number;
  bestAccuracy: number;
  worstAccuracy: number;
  blundersPerGame: number;
  mistakesPerGame: number;
  totalMoves: number;
  labels: Record<MoveLabel, number>;
  phases: Record<GamePhase, PhaseStats>;
  colors: { white: ColorStats; black: ColorStats };
  dimensions: InsightDimension[];
  strengths: InsightDimension[];
  weaknesses: InsightDimension[];
  commonMistakes: CommonMistake[];
  openings: OpeningStat[];
}

const TIPS: Record<string, string> = {
  tactics:
    'Solve a few tactics puzzles every day. Before each move, check every check, capture and threat.',
  openings:
    'Train one opening line until the first 10 moves feel automatic. Say the plan out loud.',
  endgames:
    'Practise king-and-pawn and rook endgames. Bring your king into the game and push passed pawns.',
  defense:
    'When you are worse, look for counterplay, checks and useful trades before you defend.',
  conversion:
    'When you are ahead, trade pieces, keep your king safe and avoid risky pawn moves.',
  discipline:
    'Before each move, pause for a second and ask what your opponent wants to do next.',
};

const PHASE_TITLES: Record<GamePhase, string> = {
  opening: 'the opening',
  middlegame: 'the middlegame',
  endgame: 'the endgame',
};

function phaseForMove(move: AnalyzedMove): GamePhase {
  if (move.moveNumber <= 8) return 'opening';
  const placement = move.fenBefore.split(' ')[0] ?? '';
  let material = 0;
  for (const char of placement) {
    const lower = char.toLowerCase();
    if (lower === 'q') material += 9;
    else if (lower === 'r') material += 5;
    else if (lower === 'b' || lower === 'n') material += 3;
  }
  if (move.moveNumber >= 30 || material <= 18) return 'endgame';
  return 'middlegame';
}

function moverScore(move: AnalyzedMove): number {
  return move.color === 'w' ? move.whiteBefore : -move.whiteBefore;
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function emptyPhase(): PhaseStats {
  return { moves: 0, accuracy: null, inaccuracies: 0, mistakes: 0, blunders: 0 };
}

function emptyColor(): ColorStats {
  return { games: 0, wins: 0, draws: 0, losses: 0, accuracy: 0 };
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function cleanOpening(name: string): string {
  return name && name !== 'Uncommon opening' ? name : 'your usual opening';
}

/**
 * Turn the reviewed games from a connected account into plain-language strengths,
 * weaknesses, and common mistakes.
 */
export function buildAccountInsights(games: ImportedGame[]): AccountInsights | null {
  const reviewed = games.filter(
    (game): game is ImportedGame & { report: GameReport } =>
      game.status === 'done' && Boolean(game.report),
  );
  if (!reviewed.length) return null;

  const labels = Object.fromEntries(LABEL_ORDER.map((label) => [label, 0])) as Record<MoveLabel, number>;
  const phases: Record<GamePhase, PhaseStats> = {
    opening: emptyPhase(),
    middlegame: emptyPhase(),
    endgame: emptyPhase(),
  };
  const colors = { white: emptyColor(), black: emptyColor() };

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let totalMoves = 0;
  const accuracies: number[] = [];
  const playerMoves: { move: AnalyzedMove; game: ImportedGame & { report: GameReport }; phase: GamePhase }[] = [];
  const phaseAcc: Record<GamePhase, number[]> = { opening: [], middlegame: [], endgame: [] };

  const openingMap = new Map<string, { games: number; wins: number; draws: number; losses: number; acc: number[] }>();

  for (const game of reviewed) {
    const report = game.report;
    const colorKey = game.playerColor === 'w' ? 'white' : 'black';
    const side = colors[colorKey];
    side.games += 1;
    if (game.result === 'win') {
      wins += 1;
      side.wins += 1;
    } else if (game.result === 'draw') {
      draws += 1;
      side.draws += 1;
    } else {
      losses += 1;
      side.losses += 1;
    }
    const gameAccuracy = game.playerColor === 'w' ? report.whiteAccuracy : report.blackAccuracy;
    accuracies.push(gameAccuracy);
    side.accuracy += gameAccuracy;

    const openingName = report.opening || 'Uncommon opening';
    const openingEntry =
      openingMap.get(openingName) ?? { games: 0, wins: 0, draws: 0, losses: 0, acc: [] };
    openingEntry.games += 1;
    if (game.result === 'win') openingEntry.wins += 1;
    else if (game.result === 'draw') openingEntry.draws += 1;
    else openingEntry.losses += 1;
    openingEntry.acc.push(gameAccuracy);
    openingMap.set(openingName, openingEntry);

    for (const move of report.moves) {
      if (move.color !== game.playerColor) continue;
      playerMoves.push({ move, game, phase: phaseForMove(move) });
      totalMoves += 1;
      labels[move.label] += 1;

      const phase = phaseForMove(move);
      const stats = phases[phase];
      stats.moves += 1;
      phaseAcc[phase].push(move.accuracy);
      if (move.label === 'inaccuracy') stats.inaccuracies += 1;
      if (move.label === 'mistake') stats.mistakes += 1;
      if (move.label === 'blunder') stats.blunders += 1;
    }
  }

  for (const phase of Object.keys(phases) as GamePhase[]) {
    const stats = phases[phase];
    stats.accuracy = stats.moves ? Math.round(average(phaseAcc[phase])) : null;
  }
  colors.white.accuracy = colors.white.games ? Math.round(colors.white.accuracy / colors.white.games) : 0;
  colors.black.accuracy = colors.black.games ? Math.round(colors.black.accuracy / colors.black.games) : 0;

  const avgAccuracy = Math.round(average(accuracies));
  const scorePct = reviewed.length
    ? Math.round(((wins + draws * 0.5) / reviewed.length) * 100)
    : 0;
  const blunders = labels.blunder;
  const mistakes = labels.mistake;
  const inaccuracies = labels.inaccuracy;

  const middlegameAcc = phases.middlegame.accuracy ?? avgAccuracy;
  const openingAcc = phases.opening.accuracy ?? avgAccuracy;
  const endgameAcc = phases.endgame.accuracy ?? avgAccuracy;

  const defenseAccs = playerMoves
    .filter((item) => moverScore(item.move) <= -80)
    .map((item) => item.move.accuracy);
  const conversionAccs = playerMoves
    .filter((item) => moverScore(item.move) >= 120)
    .map((item) => item.move.accuracy);
  const defenseAccuracy = defenseAccs.length >= 5 ? Math.round(average(defenseAccs)) : avgAccuracy;
  const conversionAccuracy =
    conversionAccs.length >= 5 ? Math.round(average(conversionAccs)) : avgAccuracy;

  const errorShare = totalMoves
    ? (blunders * 2.2 + mistakes + inaccuracies * 0.3) / totalMoves
    : 0;
  const disciplineScore = clamp(100 - errorShare * 230);

  const dimensions: InsightDimension[] = [
    {
      key: 'tactics',
      title: 'Tactics',
      score: Math.round(clamp(middlegameAcc)),
      detail: phases.middlegame.moves
        ? `You averaged ${middlegameAcc}% accuracy in ${phases.middlegame.moves} middlegame moves, with ${phases.middlegame.blunders} blunders.`
        : 'Not enough middlegame moves in this sample yet.',
      tip: TIPS.tactics,
    },
    {
      key: 'openings',
      title: 'Openings',
      score: Math.round(clamp(openingAcc)),
      detail: phases.opening.moves
        ? `You averaged ${openingAcc}% accuracy in the first 8 moves. ${labels.book} of your moves followed known theory.`
        : 'Not enough opening moves in this sample yet.',
      tip: TIPS.openings,
    },
    {
      key: 'endgames',
      title: 'Endgames',
      score: Math.round(clamp(endgameAcc - (phases.endgame.moves < 5 ? 6 : 0))),
      detail:
        phases.endgame.moves >= 5
          ? `You averaged ${endgameAcc}% accuracy in ${phases.endgame.moves} endgame moves, with ${phases.endgame.blunders} blunders.`
          : 'Only a few endgames in this sample. Play longer games to get a clear endgame score.',
      tip: TIPS.endgames,
    },
    {
      key: 'defense',
      title: 'Defense',
      score: Math.round(clamp(defenseAccuracy - (defenseAccs.length < 5 ? 5 : 0))),
      detail:
        defenseAccs.length >= 5
          ? `When you were worse, you still found ${defenseAccuracy}% accurate moves across ${defenseAccs.length} moves.`
          : 'Not enough difficult positions in this sample yet.',
      tip: TIPS.defense,
    },
    {
      key: 'conversion',
      title: 'Conversion',
      score: Math.round(clamp(conversionAccuracy - (conversionAccs.length < 5 ? 5 : 0))),
      detail:
        conversionAccs.length >= 5
          ? `When you were ahead, you played at ${conversionAccuracy}% accuracy across ${conversionAccs.length} moves.`
          : 'Not enough winning positions in this sample yet.',
      tip: TIPS.conversion,
    },
    {
      key: 'discipline',
      title: 'Discipline',
      score: Math.round(disciplineScore),
      detail: `You made ${blunders} blunders, ${mistakes} mistakes and ${inaccuracies} inaccuracies in ${totalMoves} moves (${(blunders / reviewed.length).toFixed(1)} blunders per game).`,
      tip: TIPS.discipline,
    },
  ];

  const sorted = [...dimensions].sort((a, b) => b.score - a.score);
  const strengths = sorted.slice(0, 3);
  const weaknesses = [...sorted].reverse().slice(0, 3);

  // Group the player's errors by type, game phase and opening.
  const errorGroups = new Map<string, CommonMistake>();
  for (const { move, game, phase } of playerMoves) {
    if (move.label !== 'inaccuracy' && move.label !== 'mistake' && move.label !== 'blunder') continue;
    const key = `${move.label}|${phase}|${game.report.opening}`;
    const existing = errorGroups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      errorGroups.set(key, {
        key,
        label: move.label,
        count: 1,
        phase,
        opening: game.report.opening,
        example: `You played ${move.san}, but ${move.bestSan} was better.`,
        gameId: game.id,
        ply: move.ply,
      });
    }
  }
  const severity: Record<string, number> = { blunder: 3, mistake: 2, inaccuracy: 1 };
  const commonMistakes = [...errorGroups.values()]
    .sort((a, b) => b.count - a.count || (severity[b.label] ?? 0) - (severity[a.label] ?? 0))
    .slice(0, 5);

  const openings: OpeningStat[] = [...openingMap.entries()]
    .map(([name, data]) => ({
      name,
      games: data.games,
      wins: data.wins,
      draws: data.draws,
      losses: data.losses,
      scorePct: Math.round(((data.wins + data.draws * 0.5) / data.games) * 100),
      accuracy: Math.round(average(data.acc)),
    }))
    .sort((a, b) => b.games - a.games || b.scorePct - a.scorePct)
    .slice(0, 8);

  return {
    games: reviewed.length,
    wins,
    draws,
    losses,
    scorePct,
    avgAccuracy,
    bestAccuracy: accuracies.length ? Math.max(...accuracies) : 0,
    worstAccuracy: accuracies.length ? Math.min(...accuracies) : 0,
    blundersPerGame: blunders / reviewed.length,
    mistakesPerGame: mistakes / reviewed.length,
    totalMoves,
    labels,
    phases,
    colors,
    dimensions,
    strengths,
    weaknesses,
    commonMistakes,
    openings,
  };
}

/** Human-readable sentence for a common mistake group. */
export function describeCommonMistake(item: CommonMistake): string {
  const plural: Record<string, string> = {
    inaccuracy: 'inaccuracies',
    mistake: 'mistakes',
    blunder: 'blunders',
  };
  const word =
    item.count === 1
      ? LABEL_META[item.label].name.toLowerCase()
      : plural[item.label] ?? LABEL_META[item.label].name.toLowerCase();
  return `${item.count} ${word} in ${PHASE_TITLES[item.phase]}${
    item.opening && item.opening !== 'Uncommon opening' ? ` (${cleanOpening(item.opening)})` : ''
  }.`;
}

const TIME_CLASS_LABELS: Record<TimeClassKey, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
  other: 'Other',
};

export function timeClassKey(game: ImportedGame): TimeClassKey {
  const speed = `${game.timeClass ?? ''} ${game.timeControl ?? ''}`.toLowerCase();
  if (speed.includes('bullet') || speed.includes('ultrabullet') || speed.includes('ultra bullet')) return 'bullet';
  if (speed.includes('blitz')) return 'blitz';
  if (speed.includes('rapid')) return 'rapid';
  if (speed.includes('classical')) return 'classical';
  if (speed.includes('daily') || speed.includes('correspondence') || speed.includes('/')) return 'daily';
  return 'other';
}

function pctFrom(wins: number, draws: number, games: number): number {
  return games ? Math.round(((wins + draws * 0.5) / games) * 100) : 0;
}

/**
 * Stats for every imported game, reviewed or not. Used on the dashboard and
 * the account page to show results, time controls, openings, form and ratings.
 */
export function buildAccountGameStats(games: ImportedGame[]): AccountGameStats | null {
  if (!games.length) return null;
  const sorted = [...games].sort((a, b) => b.playedAt - a.playedAt);

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let rated = 0;
  const colors = {
    white: { games: 0, wins: 0, draws: 0, losses: 0, scorePct: 0 },
    black: { games: 0, wins: 0, draws: 0, losses: 0, scorePct: 0 },
  };
  const timeMap = new Map<TimeClassKey, TimeClassStat>();
  const openingMap = new Map<string, { games: number; wins: number; draws: number; losses: number; opp: number[] }>();
  const familyMap = new Map<string, { games: number; wins: number; draws: number; losses: number }>();
  const monthMap = new Map<string, MonthStat>();
  const opponentRatings: number[] = [];
  const playerRatings: number[] = [];
  let totalMoves = 0;
  let longestGame: AccountGameStats['longestGame'] = null;
  let bestWin: AccountGameStats['bestWin'] = null;
  let toughestLoss: AccountGameStats['toughestLoss'] = null;

  for (const game of sorted) {
    if (game.result === 'win') wins += 1;
    else if (game.result === 'draw') draws += 1;
    else losses += 1;
    if (game.rated !== false) rated += 1;

    const side = game.playerColor === 'w' ? colors.white : colors.black;
    side.games += 1;
    if (game.result === 'win') side.wins += 1;
    else if (game.result === 'draw') side.draws += 1;
    else side.losses += 1;

    const tcKey = timeClassKey(game);
    const tc =
      timeMap.get(tcKey) ??
      { key: tcKey, label: TIME_CLASS_LABELS[tcKey], games: 0, wins: 0, draws: 0, losses: 0, scorePct: 0 };
    tc.games += 1;
    if (game.result === 'win') tc.wins += 1;
    else if (game.result === 'draw') tc.draws += 1;
    else tc.losses += 1;
    timeMap.set(tcKey, tc);

    const openingName = game.opening || 'Uncommon opening';
    const op =
      openingMap.get(openingName) ?? { games: 0, wins: 0, draws: 0, losses: 0, opp: [] };
    op.games += 1;
    if (game.result === 'win') op.wins += 1;
    else if (game.result === 'draw') op.draws += 1;
    else op.losses += 1;
    if (game.opponentRating) op.opp.push(game.opponentRating);
    openingMap.set(openingName, op);

    const family = openingFamily(openingName);
    const fam = familyMap.get(family) ?? { games: 0, wins: 0, draws: 0, losses: 0 };
    fam.games += 1;
    if (game.result === 'win') fam.wins += 1;
    else if (game.result === 'draw') fam.draws += 1;
    else fam.losses += 1;
    familyMap.set(family, fam);

    const played = new Date(game.playedAt);
    const monthKey = `${played.getFullYear()}-${String(played.getMonth() + 1).padStart(2, '0')}`;
    const month =
      monthMap.get(monthKey) ??
      {
        key: monthKey,
        label: played.toLocaleDateString(undefined, { month: 'short' }),
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        scorePct: 0,
      };
    month.games += 1;
    if (game.result === 'win') month.wins += 1;
    else if (game.result === 'draw') month.draws += 1;
    else month.losses += 1;
    monthMap.set(monthKey, month);

    if (game.opponentRating) {
      opponentRatings.push(game.opponentRating);
      if (game.result === 'win' && (!bestWin || game.opponentRating > bestWin.rating)) {
        bestWin = {
          opponent: game.opponent,
          rating: game.opponentRating,
          playedAt: game.playedAt,
          url: game.url,
          source: game.source,
        };
      }
      if (game.result === 'loss' && (!toughestLoss || game.opponentRating > toughestLoss.rating)) {
        toughestLoss = {
          opponent: game.opponent,
          rating: game.opponentRating,
          playedAt: game.playedAt,
        };
      }
    }
    if (game.playerRating) playerRatings.push(game.playerRating);
    totalMoves += game.moves;
    if (game.moves > 0 && (!longestGame || game.moves > longestGame.moves)) {
      longestGame = { moves: game.moves, opponent: game.opponent, result: game.result };
    }
  }

  for (const side of [colors.white, colors.black]) {
    side.scorePct = pctFrom(side.wins, side.draws, side.games);
  }
  const order: TimeClassKey[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily', 'other'];
  const timeClasses = order
    .map((key) => timeMap.get(key))
    .filter((item): item is TimeClassStat => Boolean(item))
    .filter((item) => item.games > 0)
    .map((item) => ({ ...item, scorePct: pctFrom(item.wins, item.draws, item.games) }));

  const openings: OpeningSummary[] = [...openingMap.entries()]
    .map(([name, data]) => ({
      name,
      family: openingFamily(name),
      games: data.games,
      wins: data.wins,
      draws: data.draws,
      losses: data.losses,
      scorePct: pctFrom(data.wins, data.draws, data.games),
      avgOpponentRating: data.opp.length
        ? Math.round(data.opp.reduce((sum, value) => sum + value, 0) / data.opp.length)
        : null,
    }))
    .sort((a, b) => b.games - a.games || b.scorePct - a.scorePct);

  const openingFamilies = [...familyMap.entries()]
    .map(([name, data]) => ({ name, ...data, scorePct: pctFrom(data.wins, data.draws, data.games) }))
    .sort((a, b) => b.games - a.games || b.scorePct - a.scorePct)
    .slice(0, 8);

  const recentForm: RecentFormItem[] = sorted.slice(0, 12).map((game) => ({
    gameId: game.id,
    result: game.result,
    opponent: game.opponent,
    opponentRating: game.opponentRating,
    playedAt: game.playedAt,
    source: game.source,
    url: game.url,
  }));

  let currentStreak: AccountGameStats['currentStreak'] = { kind: 'none', count: 0 };
  if (sorted.length) {
    const kind = sorted[0].result;
    let count = 0;
    for (const game of sorted) {
      if (game.result === kind) count += 1;
      else break;
    }
    currentStreak = { kind, count };
  }
  let unbeatenStreak = 0;
  for (const game of sorted) {
    if (game.result !== 'loss') unbeatenStreak += 1;
    else break;
  }

  const monthly = [...monthMap.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-8)
    .map((month) => ({ ...month, scorePct: pctFrom(month.wins, month.draws, month.games) }));

  return {
    total: sorted.length,
    wins,
    draws,
    losses,
    scorePct: pctFrom(wins, draws, sorted.length),
    rated,
    colors,
    timeClasses,
    openings,
    openingFamilies,
    recentForm,
    currentStreak,
    unbeatenStreak,
    avgOpponentRating: opponentRatings.length
      ? Math.round(opponentRatings.reduce((sum, value) => sum + value, 0) / opponentRatings.length)
      : null,
    bestWin,
    toughestLoss,
    ratingRange: playerRatings.length
      ? { min: Math.min(...playerRatings), max: Math.max(...playerRatings) }
      : null,
    longestGame,
    avgMoves: Math.round(totalMoves / sorted.length),
    monthly,
  };
}
