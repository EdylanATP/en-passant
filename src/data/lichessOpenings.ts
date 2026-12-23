import raw from './lichess-openings.tsv?raw';
import type { Opening } from '../types';

/**
 * Opening data from the Lichess chess-openings collection.
 * Source: https://github.com/lichess-org/chess-openings (CC0).
 * The Lichess opening trainer at https://lichess.org/opening uses the same data.
 */

function parseMoves(pgn: string): string[] {
  return pgn
    .replace(/\d+\.(?:\.\.)?/g, ' ')
    .replace(/[!?]+/g, '')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token && !/^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const BLACK_LINE =
  /(defen[cs]e|counter|pirc|caro-kann|sicilian|french|alekhine|scandinavian|nimzo-indian|nimzowitsch|gr[üu]nfeld|benoni|dutch|budapest|englund|latvian|elephant|owen|st\.? george|borg|queen['’]s indian|bogo-indian|modern defense|tarrasch|slav|semi-slav|mikenas|petrov|russian game|philidor|hanham|rat defense|brazilian|polish defense|old indian|czech|gurgenidze|robatsch|hippopotamus|mengarini|gunderam|barnes defense|crab|kangaroo|mieses|duras|zukertort|lisitsyn|lemberger|pontoppidan|stonewall|basman|st\.? george|camel|chigorin defense|albin counter|budapest|old benoni|blumenfeld|budapest|kádas|kadas|reti defense|lundin|wayward queen|danvers|busch-gass|darwin|morphy defense|kostic|korn|stamma|gunderam|hippopotamus)/i;

function sideFor(name: string): 'White' | 'Black' {
  return BLACK_LINE.test(name) ? 'Black' : 'White';
}

function formatLine(moves: string[]): string {
  return moves
    .map((move, index) => `${index % 2 === 0 ? `${index / 2 + 1}. ` : ''}${move}`)
    .join(' ')
    .replace(/\.\.\. /g, '… ');
}

function makeOpening(eco: string, name: string, moves: string[], id: string): Opening {
  const side = sideFor(name);
  const plies = moves.length;
  const line = formatLine(moves);
  return {
    id,
    name,
    eco,
    side,
    moves,
    summary: `${name} is a Lichess opening line (${eco}). Main line: ${line}.`,
    ideas: [
      'Play through the line and notice where each piece belongs.',
      side === 'Black'
        ? 'Look for active counterplay before White finishes development.'
        : 'Use the first moves to build a healthy centre and a safe king.',
      'Train the line from memory, then review your own games in this opening.',
    ],
    plan: `Learn the main line and the first ${Math.min(10, plies)} plies. In your games, look for this pawn structure and piece setup, then review the key moments here.`,
    difficulty: plies <= 6 ? 'Beginner' : plies <= 10 ? 'Intermediate' : 'Advanced',
  };
}

let cache: Opening[] | null = null;

/** Every named line from the Lichess opening book (3,800+ lines). */
export function getLichessOpenings(): Opening[] {
  if (cache) return cache;
  const lines = raw.replace(/\r/g, '').split('\n');
  const used = new Set<string>();
  const result: Opening[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const [eco, name, pgn] = line.split('\t');
    if (!eco || !name || !pgn) continue;
    const moves = parseMoves(pgn);
    if (moves.length < 2) continue;
    let id = `${eco.toLowerCase()}-${slugify(name)}`;
    if (used.has(id)) {
      let n = 2;
      while (used.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    used.add(id);
    result.push(makeOpening(eco, name, moves, id));
  }
  cache = result;
  return result;
}
