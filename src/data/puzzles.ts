import type { Puzzle } from '../types';

export const PUZZLES: Puzzle[] = [
  {
    id: 'scholars-mate',
    title: "Scholar's Mate",
    theme: 'mate',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solution: ['h5f7'],
    rating: 800,
    explanation:
      'Qxf7 is checkmate. The bishop on c4 protects the queen, and the black king has no escape square.',
    hint: 'The bishop on c4 aims at f7. So does your queen.',
    tags: ['mate in 1', 'queen sacrifice', 'opening trap'],
  },
  {
    id: 'back-rank',
    title: 'Back-Rank Mate',
    theme: 'mate',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    rating: 850,
    explanation:
      'Rd8 is checkmate. The black king is trapped behind its own pawns, and the rook controls the whole eighth rank.',
    hint: 'The black king has no escape squares. Use the open file.',
    tags: ['mate in 1', 'back rank', 'rook'],
  },
  {
    id: 'smothered-mate',
    title: 'Smothered Mate',
    theme: 'mate',
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    solution: ['g5f7'],
    rating: 1050,
    explanation:
      'Nf7 is checkmate. The knight attacks h8, and the black king is smothered by its own rook and pawns.',
    hint: 'A knight on f7 attacks h8. Can the black king capture it?',
    tags: ['mate in 1', 'knight', 'smothered'],
  },
  {
    id: 'arabian-mate',
    title: 'Arabian Mate',
    theme: 'mate',
    fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
    solution: ['a7h7'],
    rating: 1100,
    explanation:
      'Rh7 is checkmate. The rook checks along the h-file, while the knight on f6 covers g8 and protects the rook.',
    hint: 'Bring the rook to the h-file. The knight guards the escape square.',
    tags: ['mate in 1', 'rook and knight', 'rook sacrifice'],
  },
  {
    id: 'ladder-mate',
    title: 'Ladder Mate',
    theme: 'mate',
    fen: 'k7/1R6/1K6/P7/8/8/8/7R w - - 0 1',
    solution: ['h1h8'],
    rating: 1150,
    explanation:
      'Rh8 is checkmate. The rook on b7 and the king on b6 take away a7, b8 and b7, so the black king has no moves.',
    hint: 'One rook cuts off the seventh rank. The other rook delivers the final check.',
    tags: ['mate in 1', 'two rooks', 'ladder'],
  },
  {
    id: 'legal-mate',
    title: "Légal's Mate",
    theme: 'tactics',
    fen: 'r2q1bnr/ppp1kBpp/2np4/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 1 7',
    solution: ['c3d5'],
    rating: 1350,
    explanation:
      'Nd5 is checkmate. Black has captured your queen, but both knights and the bishop on f7 seal every escape square.',
    hint: 'A knight check can mate a king on e7. Find the square that covers the most escapes.',
    tags: ['mate in 1', 'double knight', 'sacrifice'],
  },
  {
    id: 'opera-combination',
    title: 'The Opera Game Finish',
    theme: 'tactics',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    solution: ['b3b8', 'd7b8', 'd1d8'],
    rating: 1500,
    explanation:
      'Qb8+! deflects the knight. After ...Nxb8, Rd8 is checkmate. This is Paul Morphy at his most elegant.',
    hint: 'Give up the queen to pull the knight away from d8.',
    tags: ['queen sacrifice', 'mate in 2', 'Morphy'],
  },
  {
    id: 'royal-fork',
    title: 'Royal Fork',
    theme: 'tactics',
    fen: '2r3k1/5ppp/8/5N2/8/8/5PPP/6K1 w - - 0 1',
    solution: ['f5e7', 'g8f8', 'e7c8'],
    rating: 1100,
    explanation:
      'Ne7+ forks the king on g8 and the rook on c8. After the king moves, Nxc8 wins the rook.',
    hint: 'Find a knight check that also attacks the rook on c8.',
    tags: ['fork', 'knight', 'material'],
  },
  {
    id: 'absolute-pin',
    title: 'Absolute Pin',
    theme: 'tactics',
    fen: '4k3/4q3/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    solution: ['e1e7'],
    rating: 950,
    explanation:
      'Rxe7+ wins the queen. The king must recapture, and then your three extra pawns win the endgame easily.',
    hint: 'The queen on e7 stands between your rook and the king.',
    tags: ['pin', 'rook', 'queen win'],
  },
  {
    id: 'queen-fork',
    title: 'Fork With Check',
    theme: 'tactics',
    fen: 'r3k3/8/8/8/7Q/8/8/6K1 w - - 0 1',
    solution: ['h4e4'],
    rating: 1000,
    explanation:
      'Qe4+ forks the king on e8 and the rook on a8. The rook cannot capture your queen, so after the king moves, Qxa8 wins the rook.',
    hint: 'Find a queen check that also attacks the rook on a8 along a diagonal.',
    tags: ['fork', 'queen', 'check'],
  },
  {
    id: 'capture-the-attacker',
    title: 'Capture the Attacker',
    theme: 'tactics',
    fen: '4k3/8/8/8/8/2N5/8/3q1K2 w - - 0 1',
    solution: ['c3d1'],
    rating: 800,
    explanation:
      'Your king is in check. Nxd1 captures the queen and ends the attack at once. Your king on f1 is too far away to take the queen.',
    hint: 'The knight on c3 can reach d1. Does that help with the check?',
    tags: ['in check', 'knight', 'queen win'],
  },
  {
    id: 'queen-king-mate',
    title: 'Queen and King Mate',
    theme: 'endgame',
    fen: '7k/1Q6/6K1/8/8/8/8/8 w - - 0 1',
    solution: ['b7h7'],
    alternatives: ['b7g7', 'b7a8'],
    rating: 850,
    explanation:
      'Qh7 is checkmate. Your king on g6 protects the queen and covers g7, while the queen covers g8. Qg7 and Qa8 also deliver mate.',
    hint: 'Bring the queen to h7. Your king must protect her.',
    tags: ['mate in 1', 'endgame', 'queen'],
  },
  {
    id: 'promote-the-pawn',
    title: 'Promote the Pawn',
    theme: 'endgame',
    fen: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1',
    solution: ['e7e8q'],
    rating: 700,
    explanation:
      'e8=Q promotes to a queen. A new queen makes the rest of the game easy to finish.',
    hint: 'The pawn is one square from promotion.',
    tags: ['promotion', 'endgame', 'pawn'],
  },
  {
    id: 'runaway-pawn',
    title: 'Runaway Pawn',
    theme: 'endgame',
    fen: '8/P7/8/8/8/8/6k1/4K3 w - - 0 1',
    solution: ['a7a8q'],
    rating: 800,
    explanation:
      'a8=Q promotes immediately. The black king is too far away to stop the pawn.',
    hint: 'Push the pawn. The black king cannot reach a8 in time.',
    tags: ['promotion', 'endgame', 'pawn race'],
  },
  {
    id: 'make-luft',
    title: 'Make Luft',
    theme: 'defense',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1',
    solution: ['h7h6'],
    rating: 900,
    explanation:
      '...h6 gives your king a flight square on h7. If you do nothing, Rd8 is checkmate.',
    hint: 'Your back rank is weak. Give your king a square to breathe.',
    tags: ['defense', 'back rank', 'pawn move'],
  },
  {
    id: 'stop-scholars-mate',
    title: 'Stop the Threat',
    theme: 'defense',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 3',
    solution: ['g7g6'],
    alternatives: ['d8e7', 'd8f6'],
    rating: 900,
    explanation:
      '...g6 attacks the queen and stops Qxf7#. ...Qe7 and ...Qf6 are other good ways to block the mate threat.',
    hint: 'The queen and bishop both aim at f7. Attack the queen or defend f7.',
    tags: ['defense', 'opening', 'mate threat'],
  },
];

export const PUZZLE_THEME_LABELS = {
  mate: 'Checkmate',
  tactics: 'Tactics',
  endgame: 'Endgame',
  defense: 'Defense',
} as const;

export function puzzlesForMode(mode: string): Puzzle[] {
  switch (mode) {
    case 'blunder':
      return PUZZLES.filter((p) => ['defense', 'tactics'].includes(p.theme));
    case 'checkmate':
      return PUZZLES.filter((p) => p.theme === 'mate' || p.tags.includes('mate in 1'));
    case 'tactics':
      return PUZZLES.filter((p) => p.theme === 'tactics');
    case 'endgame':
      return PUZZLES.filter((p) => p.theme === 'endgame');
    default:
      return PUZZLES;
  }
}
