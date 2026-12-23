import type { SkillInfo, MoveLabel, PuzzleTheme, SkillKey, TrainingMode } from '../types';

export const SKILLS: SkillInfo[] = [
  {
    key: 'tactics',
    label: 'Tactics',
    short: 'Tactics',
    description: 'Spot threats, forks and winning combinations.',
    color: '#d7b36a',
  },
  {
    key: 'endgame',
    label: 'Endgames',
    short: 'Endgame',
    description: 'Convert winning endgames and save difficult ones.',
    color: '#8fb59b',
  },
  {
    key: 'conversion',
    label: 'Conversion',
    short: 'Conversion',
    description: 'Turn a better position into a win.',
    color: '#d58f63',
  },
  {
    key: 'resourcefulness',
    label: 'Defense',
    short: 'Defense',
    description: 'Find resources and counterplay in worse positions.',
    color: '#9aaec8',
  },
  {
    key: 'time',
    label: 'Time management',
    short: 'Time',
    description: 'Use your clock with purpose and stay calm.',
    color: '#cf8f95',
  },
  {
    key: 'openings',
    label: 'Openings',
    short: 'Openings',
    description: 'Start every game with a clear plan.',
    color: '#e6cc8f',
  },
];

export const LABEL_ORDER: MoveLabel[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'blunder',
];

export const LABEL_META: Record<
  MoveLabel,
  { name: string; glyph: string; color: string; bg: string; blurb: string }
> = {
  brilliant: {
    name: 'Brilliant',
    glyph: '!!',
    color: '#25c9ab',
    bg: 'rgba(37,201,171,.16)',
    blurb: 'A winning sacrifice that is also the best move.',
  },
  great: {
    name: 'Great',
    glyph: '!',
    color: '#3b9eff',
    bg: 'rgba(59,158,255,.16)',
    blurb: 'A key move that turns the game around.',
  },
  best: {
    name: 'Best',
    glyph: '★',
    color: '#8bd450',
    bg: 'rgba(139,212,80,.16)',
    blurb: 'The engine’s top choice.',
  },
  excellent: {
    name: 'Excellent',
    glyph: '✓',
    color: '#5fce8f',
    bg: 'rgba(95,206,143,.15)',
    blurb: 'A very strong move that keeps your game on track.',
  },
  good: {
    name: 'Good',
    glyph: '✓',
    color: '#95bb4a',
    bg: 'rgba(149,187,74,.15)',
    blurb: 'A solid move, but a sharper option existed.',
  },
  book: {
    name: 'Book',
    glyph: '≡',
    color: '#c49a6c',
    bg: 'rgba(196,154,108,.16)',
    blurb: 'A known opening move from theory.',
  },
  inaccuracy: {
    name: 'Inaccuracy',
    glyph: '?!',
    color: '#f5c542',
    bg: 'rgba(245,197,66,.16)',
    blurb: 'It gives away part of your advantage.',
  },
  mistake: {
    name: 'Mistake',
    glyph: '?',
    color: '#f09439',
    bg: 'rgba(240,148,57,.16)',
    blurb: 'A serious error. A much better move was available.',
  },
  blunder: {
    name: 'Blunder',
    glyph: '??',
    color: '#e5484d',
    bg: 'rgba(229,72,77,.17)',
    blurb: 'A big error that changes the game.',
  },
};

export const THEME_META: Record<
  PuzzleTheme,
  { label: string; color: string; skill: SkillKey }
> = {
  mate: { label: 'Checkmate', color: '#d7b36a', skill: 'tactics' },
  tactics: { label: 'Tactics', color: '#e6cc8f', skill: 'tactics' },
  endgame: { label: 'Endgame', color: '#8fb59b', skill: 'endgame' },
  defense: { label: 'Defense', color: '#9aaec8', skill: 'resourcefulness' },
};

export const TRAINING_CARDS: {
  mode: TrainingMode;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  color: string;
  skill: SkillKey;
}[] = [
  {
    mode: 'blunder',
    name: 'Blunder Preventer',
    tagline: 'Stop losing games in one move',
    description: 'Find the safe move before you allow a tactic.',
    icon: 'shield',
    color: '#8fb59b',
    skill: 'tactics',
  },
  {
    mode: 'checkmate',
    name: 'Checkmate Patterns',
    tagline: 'Recognise mating nets instantly',
    description: 'Train the classic mates until they become instinct.',
    icon: 'crown',
    color: '#d7b36a',
    skill: 'tactics',
  },
  {
    mode: 'tactics',
    name: 'Tactics Lab',
    tagline: 'Sharp combinations, daily reps',
    description: 'Forks, pins, skewers and queen sacrifices.',
    icon: 'zap',
    color: '#d58f63',
    skill: 'tactics',
  },
  {
    mode: 'endgame',
    name: 'Endgame Lab',
    tagline: 'Win the positions you should win',
    description: 'Promote pawns and finish with queen and king.',
    icon: 'target',
    color: '#cf8f95',
    skill: 'endgame',
  },
  {
    mode: 'retry',
    name: 'Retry Mistakes',
    tagline: 'Your errors, turned into lessons',
    description: 'Replay the critical moments from your own analyzed games.',
    icon: 'refresh',
    color: '#e6cc8f',
    skill: 'tactics',
  },
  {
    mode: 'visualize',
    name: 'Visualization',
    tagline: 'See the board in your head',
    description: 'Study the position, hide it, then count your legal moves.',
    icon: 'eye',
    color: '#9aaec8',
    skill: 'resourcefulness',
  },
];

export const BOARD_THEMES = [
  { id: 'green', name: 'Tournament green', light: '#e9eed8', dark: '#6f9b62' },
  { id: 'brown', name: 'Classic wood', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', name: 'Ocean blue', light: '#dee7f0', dark: '#6f8fb5' },
  { id: 'midnight', name: 'Midnight', light: '#aeb9cc', dark: '#44506a' },
] as const;
