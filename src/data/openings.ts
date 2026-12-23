import type { Opening } from '../types';
import { getLichessOpenings } from './lichessOpenings';

/** Hand-written study notes for popular openings. These override the book entry with the same name. */
export const CURATED_OPENINGS: Opening[] = [
  {
    id: 'italian',
    name: 'Italian Game',
    eco: 'C50',
    side: 'White',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
    moveNotes: [
      'White takes space in the centre and opens the door for the bishop on f1 and the queen.',
      'Black mirrors the centre and stops White from playing d4 with both pawns.',
      'White develops the knight and attacks the pawn on e5.',
      'Black develops the knight and defends the pawn on e5.',
      'The bishop goes to c4 and aims at f7, the weakest point near Black’s king.',
      'Black develops the bishop to c5 and points it at f2.',
      'White prepares d4 with a second pawn, so the centre can grow.',
      'Black develops the knight and attacks the pawn on e4.',
      'White plays the main break and builds a big pawn duo with d4 and e4.',
    ],
    summary:
      'White develops quickly and aims the bishop at f7, the weakest point in Black’s camp. The Giuoco Piano line builds a big pawn centre with c3 and d4.',
    ideas: [
      'Develop the bishop to c4 before playing d4.',
      'Use c3 to support a later d4 pawn break.',
      'Castle early and put a rook on e1.',
    ],
    plan: 'Build the centre with d4, castle short, and press on f7 with the bishop and a knight on g5.',
    difficulty: 'Beginner',
  },
  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    eco: 'C60',
    side: 'White',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
    moveNotes: [
      'White takes space in the centre and opens the door for the bishop on f1 and the queen.',
      'Black mirrors the centre and stops White from playing d4 with both pawns.',
      'White develops the knight and attacks the pawn on e5.',
      'Black develops the knight and defends the pawn on e5.',
      'The bishop goes to b5 and puts pressure on the knight on c6, which guards e5.',
      'Black plays ...a6 and kicks the bishop off b5.',
      'White keeps the bishop on the a4–e8 diagonal and keeps up the pressure.',
      'Black develops the knight and attacks the pawn on e4.',
      'White castles short. The king moves to safety and the rook is ready for the centre.',
    ],
    summary:
      'The Spanish Game puts pressure on the knight that defends e5. White builds a long-term positional squeeze and often plays Re1, c3 and d4.',
    ideas: [
      'Pin the knight on c6 to the king.',
      'Keep the bishop safe on a4 after ...a6.',
      'Castle, then support e4 with Re1 and d3.',
    ],
    plan: 'Play Re1 and c3, keep the centre flexible, and expand on the kingside when Black is tied down.',
    difficulty: 'Intermediate',
  },
  {
    id: 'sicilian',
    name: 'Sicilian Defense',
    eco: 'B50',
    side: 'Black',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
    moveNotes: [
      'White takes space in the centre and opens the door for the bishop on f1 and the queen.',
      'Black plays ...c5 and challenges White’s plan of d4. The pawn also gains space on the queenside.',
      'White develops the knight and prepares d4.',
      'Black supports the centre and keeps a solid pawn chain.',
      'White opens the centre and challenges the pawn on c5.',
      'Black trades the c-pawn for the d-pawn. The c-file opens for the rooks and queen.',
      'White recaptures with the knight and places it on an active central square.',
      'Black develops the knight and attacks the pawn on e4.',
      'White develops the knight and defends the pawn on e4.',
    ],
    summary:
      'Black answers 1.e4 with an asymmetric pawn trade. The c-file opens for Black’s rooks and the position becomes sharp and full of counterplay.',
    ideas: [
      'Trade the c-pawn for White’s d-pawn.',
      'Develop the knight to f6 and hit e4.',
      'Use the open c-file for rooks and queens.',
    ],
    plan: 'Finish development with ...Nc6, ...e6 or ...g6, and strike at White’s centre with ...d5 or ...b5.',
    difficulty: 'Intermediate',
  },
  {
    id: 'french',
    name: 'French Defense',
    eco: 'C00',
    side: 'Black',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5'],
    moveNotes: [
      'White takes space in the centre and opens the door for the bishop on f1 and the queen.',
      'Black prepares ...d5 and keeps a solid pawn chain. The light-squared bishop stays inside for now.',
      'White builds a two-pawn centre with d4 and e4.',
      'Black strikes at e4 and challenges the centre.',
      'White develops the knight and defends the pawn on e4.',
      'Black pins the knight on c3 to the king and adds pressure on e4.',
      'White gains space and fixes the centre. The pawn on d4 is now the base of the chain, so it needs care.',
      'Black attacks the base of White’s pawn chain on d4 and starts counterplay.',
    ],
    summary:
      'A solid, counter-attacking defence. Black accepts a slightly cramped position in return for a strong pawn chain and pressure on White’s centre with ...c5 and ...Qc7.',
    ideas: [
      'Challenge e4 with ...d5 straight away.',
      'Pin the knight on c3 with ...Bb4.',
      'Attack the base of White’s pawn chain with ...c5.',
    ],
    plan: 'Trade on d4 at the right time, develop the light-squared bishop actively, and free the position with ...c5 and ...f6.',
    difficulty: 'Beginner',
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann Defense',
    eco: 'B10',
    side: 'Black',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
    moveNotes: [
      'White takes space in the centre and opens the door for the bishop on f1 and the queen.',
      'Black prepares ...d5 with pawn support and keeps the c8 bishop’s path open.',
      'White builds the centre with d4 and e4.',
      'Black strikes at e4 and challenges the centre.',
      'White develops the knight and defends the pawn on e4.',
      'Black trades in the centre and removes White’s e4 pawn.',
      'White recaptures with the knight and places it actively on e4.',
      'Black develops the bishop to f5, outside the pawn chain, and attacks the knight on e4.',
    ],
    summary:
      'The Caro-Kann is rock solid. Black supports ...d5 with the c-pawn, trades in the centre, and develops the light-squared bishop outside the pawn chain.',
    ideas: [
      'Play ...d5 after preparing it with ...c6.',
      'Develop the bishop to f5 before playing ...e6.',
      'Aim for a healthy structure and a safe king.',
    ],
    plan: 'Trade on d4 or e4, finish development with ...Nd7 and ...Ngf6, then castle and compete for the centre.',
    difficulty: 'Beginner',
  },
  {
    id: 'queens-gambit',
    name: "Queen's Gambit Declined",
    eco: 'D30',
    side: 'White',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    moveNotes: [
      'White takes space in the centre and clears a path for the bishop on c1.',
      'Black mirrors the centre and stops e4 for now.',
      'White offers the c-pawn to pull the d-pawn away from the centre. The pawn on c4 also attacks d5.',
      'Black declines the gambit, defends d5 with a solid pawn chain and opens a path for the bishop on f8.',
      'White develops the knight and adds a second attacker to d5.',
      'Black develops the knight and attacks the square e4.',
      'The bishop goes to g5 and pins the knight on f6 to the queen on d8.',
      'Black develops the bishop to e7, breaks the pin and prepares to castle.',
    ],
    summary:
      'White offers the c-pawn to pull Black’s d-pawn away from the centre. Black declines politely with ...e6 and keeps a strong foothold in the middle.',
    ideas: [
      'Pressure d5 with both the c-pawn and the queen.',
      'Develop the dark-squared bishop to g5 before ...Nf6 is fully settled.',
      'Play e3 and castle short for a healthy centre.',
    ],
    plan: 'Build a slow squeeze with Rc1 and Qc2, then prepare the e4 or cxd5 break at the right moment.',
    difficulty: 'Intermediate',
  },
  {
    id: 'london',
    name: 'London System',
    eco: 'D02',
    side: 'White',
    moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bf4', 'd5', 'e3', 'c5'],
    moveNotes: [
      'White takes space in the centre and clears a path for the bishop on c1.',
      'Black develops the knight and controls e4 and d5.',
      'White develops the knight and supports d4.',
      'Black builds a solid base and prepares ...d5.',
      'White develops the bishop to f4 before e3 closes the diagonal.',
      'Black claims space in the centre and contests d4.',
      'White supports d4 and opens the bishop on f1.',
      'Black attacks d4 from the queenside and gains space.',
    ],
    summary:
      'A simple, flexible setup. White develops the dark-squared bishop outside the pawn chain and builds a pyramid with e3, c3 and Nbd2.',
    ideas: [
      'Place the bishop on f4 before locking it in with e3.',
      'Support the centre with e3 and c3.',
      'Aim for a kingside attack with Bd3, Nbd2 and Ne5.',
    ],
    plan: 'Finish the pyramid, castle short, and use the rook lift or Ne5 to start a kingside attack.',
    difficulty: 'Beginner',
  },
  {
    id: 'kings-indian',
    name: "King's Indian Defense",
    eco: 'E60',
    side: 'Black',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
    moveNotes: [
      'White takes space in the centre and clears a path for the bishop on c1.',
      'Black develops the knight and keeps the centre flexible.',
      'White gains space on the queenside and prepares to build a big centre.',
      'Black prepares a fianchetto for the bishop on g7.',
      'White develops the knight and supports a later e4 or d5.',
      'Black fianchettoes the bishop on g7. The bishop aims at d4 and e5 along the long diagonal.',
      'White builds a large pawn centre with d4 and e4.',
      'Black supports the centre and prepares counterplay with ...e5 or ...c5.',
    ],
    summary:
      'Black lets White take the centre, then attacks it with a fianchettoed bishop and a kingside pawn storm. It is one of the most dynamic defences in chess.',
    ideas: [
      'Fianchetto the bishop to g7 and pressure d4.',
      'Keep the king safe by castling short.',
      'Strike back with ...e5 or ...c5 at the right moment.',
    ],
    plan: 'Castle, play ...e5 to challenge the centre, and launch ...f5 on the kingside while White attacks on the queenside.',
    difficulty: 'Advanced',
  },
];

/**
 * Full opening library: the hand-written lines first, then every named line from
 * the Lichess chess-openings dataset. Curated notes replace book entries with the same name.
 */
export const OPENINGS: Opening[] = (() => {
  const curatedNames = new Set(CURATED_OPENINGS.map((opening) => opening.name.toLowerCase()));
  const book = getLichessOpenings().filter(
    (opening) => !curatedNames.has(opening.name.toLowerCase()),
  );
  return [...CURATED_OPENINGS, ...book];
})();

/** Exact move-order lookup. Longer lines replace shorter lines that share the same prefix. */
let openingIndex: Map<string, Opening> | null = null;
const INDEX_KEY = '\u0001';

function buildOpeningIndex(): Map<string, Opening> {
  const map = new Map<string, Opening>();
  const ordered = [...OPENINGS].sort((a, b) => a.moves.length - b.moves.length);
  for (const opening of ordered) {
    if (opening.moves.length < 3) continue;
    map.set(opening.moves.join(INDEX_KEY), opening);
  }
  return map;
}

/** Find the deepest known opening line that matches the start of a game. */
export function findOpeningByMoves(sans: string[], maxPlies = 28): Opening | null {
  if (!openingIndex) openingIndex = buildOpeningIndex();
  const limit = Math.min(sans.length, maxPlies);
  for (let length = limit; length >= 3; length--) {
    const hit = openingIndex.get(sans.slice(0, length).join(INDEX_KEY));
    if (hit) return hit;
  }
  return null;
}

/** The opening family, without the variation after the colon. */
export function openingFamily(name: string): string {
  return name.split(':')[0] ?? name;
}
