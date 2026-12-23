export interface SampleGame {
  id: string;
  title: string;
  subtitle: string;
  result: string;
  pgn: string;
}

export const SAMPLE_GAMES: SampleGame[] = [
  {
    id: 'opera',
    title: 'Morphy vs Duke of Brunswick',
    subtitle: 'Paris, 1858 · The Opera Game · 1-0',
    result: '1-0',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'scholars',
    title: 'Scholar’s Mate',
    subtitle: 'A short game with one clear opening mistake · 1-0',
    result: '1-0',
    pgn: `[Event "Club Game"]
[Site "Online"]
[Date "2026.11.08"]
[White "White Player"]
[Black "Black Player"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`,
  },
  {
    id: 'shilling',
    title: 'Blackburne Shilling Trap',
    subtitle: 'A greedy capture and a fast punishment · 0-1',
    result: '0-1',
    pgn: `[Event "Club Game"]
[Site "Online"]
[Date "2026.10.21"]
[White "White Player"]
[Black "Black Player"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,
  },
  {
    id: 'fools',
    title: "Fool's Mate",
    subtitle: 'The fastest checkmate in chess · 0-1',
    result: '0-1',
    pgn: `[Event "Miniature"]
[Site "Online"]
[Date "2026.09.14"]
[White "White Player"]
[Black "Black Player"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`,
  },
];
