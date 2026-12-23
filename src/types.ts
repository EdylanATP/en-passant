export type Page =
  | 'home'
  | 'account'
  | 'dashboard'
  | 'play'
  | 'analyze'
  | 'accounts'
  | 'puzzles'
  | 'train'
  | 'openings'
  | 'stats'
  | 'settings'
  | 'profile'
  | 'pricing'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'refund';

export type ThemeMode = 'dark' | 'light';

export type SkillKey =
  | 'tactics'
  | 'endgame'
  | 'conversion'
  | 'resourcefulness'
  | 'time'
  | 'openings';

export type BoardTheme = 'green' | 'brown' | 'blue' | 'midnight';

export interface SkillInfo {
  key: SkillKey;
  label: string;
  short: string;
  description: string;
  color: string;
}

export type PuzzleTheme = 'mate' | 'tactics' | 'endgame' | 'defense';
export type TrainingMode =
  | 'blunder'
  | 'checkmate'
  | 'tactics'
  | 'endgame'
  | 'retry'
  | 'visualize';

export interface Puzzle {
  id: string;
  title: string;
  theme: PuzzleTheme;
  fen: string;
  solution: string[];
  /** Extra first moves that also solve the puzzle (for example two good defensive moves). */
  alternatives?: string[];
  rating: number;
  explanation: string;
  hint: string;
  tags: string[];
}

export interface Opening {
  id: string;
  name: string;
  eco: string;
  side: 'White' | 'Black';
  moves: string[];
  /** Hand-written note for each move. Book lines generate notes on demand. */
  moveNotes?: string[];
  summary: string;
  ideas: string[];
  plan: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}

export type MoveLabel =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export type AccountSource = 'lichess' | 'chesscom';
export type AccentTheme = 'brass' | 'claret' | 'emerald';

export interface AccountRatings {
  bullet?: number;
  blitz?: number;
  rapid?: number;
  classical?: number;
  daily?: number;
  puzzles?: number;
}

export interface AccountDetails {
  ratings?: AccountRatings;
  profileUrl?: string;
  title?: string;
  totalGames?: number;
}

export interface ConnectedAccount {
  source: AccountSource;
  username: string;
  connectedAt: string;
  lastSyncedAt?: string;
  ratings?: AccountRatings;
  profileUrl?: string;
  title?: string;
  totalGames?: number;
}

export interface ImportedGame {
  id: string;
  source: AccountSource;
  username: string;
  url?: string;
  white: string;
  black: string;
  playerColor: 'w' | 'b';
  opponent: string;
  result: 'win' | 'loss' | 'draw';
  resultLabel: string;
  timeClass: string;
  timeControl: string;
  playedAt: number;
  opening: string;
  eco?: string;
  playerRating?: number;
  opponentRating?: number;
  rated?: boolean;
  pgn: string;
  moves: number;
  status: 'pending' | 'done' | 'error';
  error?: string;
  report?: GameReport;
}

export interface Settings {
  boardTheme: BoardTheme;
  accent: AccentTheme;
  theme: ThemeMode;
  sound: boolean;
  showEval: boolean;
  showHints: boolean;
  autoAnalyze: boolean;
}

export interface Activity {
  id: string;
  date: string;
  kind: 'puzzle' | 'game' | 'analysis' | 'opening' | 'training';
  title: string;
  detail: string;
  xp: number;
}

export interface SavedGame {
  id: string;
  date: string;
  pgn: string;
  result: 'win' | 'loss' | 'draw';
  opponent: string;
  playerColor: 'w' | 'b';
  moves: number;
  reason: string;
  timeControl: string;
}

export interface MistakeItem {
  id: string;
  ply?: number;
  fen: string;
  bestMove: string;
  bestSan: string;
  playedSan: string;
  label: MoveLabel;
  opening: string;
  date: string;
  source: string;
}

export interface AnalysisSummary {
  id: string;
  date: string;
  white: string;
  black: string;
  result: string;
  opening: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  moveCount: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  bestMoves: number;
  pgn: string;
  evalGraph: number[];
}

export interface Profile {
  name: string;
  rating: number;
  puzzleRating: number;
  xp: number;
  streak: number;
  lastActiveDate: string;
  dailyDate: string;
  dailyCount: number;
  dailyGoal: number;
  wins: number;
  losses: number;
  draws: number;
  skills: Record<SkillKey, number>;
  solvedPuzzleIds: string[];
  openingProgress: Record<string, number>;
  games: SavedGame[];
  analyses: AnalysisSummary[];
  mistakes: MistakeItem[];
  activities: Activity[];
  accounts: ConnectedAccount[];
  importedGames: ImportedGame[];
  settings: Settings;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  cp: number | null;
  mate: number | null;
  pv: string[];
}

export interface EngineEval {
  cp: number | null;
  mate: number | null;
  bestMove: string | null;
  pv: string[];
  depth: number;
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
  bestMove: string;
  bestSan: string;
  whiteBefore: number;
  whiteAfter: number;
  mateBefore: number | null;
  mateAfter: number | null;
  label: MoveLabel;
  loss: number;
  accuracy: number;
  comment: string;
  pv: string[];
}

export interface GameReport {
  id: string;
  white: string;
  black: string;
  result: string;
  opening: string;
  moves: AnalyzedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  counts: Record<MoveLabel, { w: number; b: number }>;
  evalGraph: number[];
  pgn: string;
  date: string;
  depth: number;
}
