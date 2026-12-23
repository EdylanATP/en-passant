import { Chess } from 'chess.js';

const pgns = {
  opera: `1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  legal: `1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0`,
  scholars: `1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`,
  fools: `1. f3 e5 2. g4 Qh4# 0-1`,
  shilling: `1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,
};

for (const [name, pgn] of Object.entries(pgns)) {
  const c = new Chess();
  c.loadPgn(pgn);
  const hist = c.history({ verbose: true });
  console.log(`\n== ${name} (${hist.length} plies) ==`);
  if (name === 'opera') {
    for (const ply of [29, 30, 31, 32, 33]) {
      const g = new Chess();
      for (let i = 0; i < ply; i++) g.move(hist[i].san);
      console.log('ply', ply, 'next', hist[ply]?.san, 'fen:', g.fen());
    }
  }
  if (name === 'legal') {
    for (const ply of [12, 13]) {
      const g = new Chess();
      for (let i = 0; i < ply; i++) g.move(hist[i].san);
      console.log('ply', ply, 'next', hist[ply]?.san, 'fen:', g.fen());
    }
  }
}

const puzzles = [
  { id: 'scholars', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', sol: ['h5f7'] },
  { id: 'backrank', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', sol: ['d1d8'] },
  { id: 'smothered', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', sol: ['g5f7'] },
  { id: 'fork', fen: '2r3k1/5ppp/8/5N2/8/8/5PPP/6K1 w - - 0 1', sol: ['f5e7', 'g8f8', 'e7c8'] },
  { id: 'pin', fen: '4k3/4q3/8/8/8/8/8/4R1K1 w - - 0 1', sol: ['e1e7'] },
  { id: 'queenfork', fen: '4k3/8/8/r7/8/8/8/3QK3 w - - 0 1', sol: ['d1a4'] },
  { id: 'qkmate', fen: '7k/8/6K1/8/8/8/8/7Q w - - 0 1', sol: ['h1h7'] },
  { id: 'promo', fen: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1', sol: ['e7e8q'] },
];

for (const p of puzzles) {
  const g = new Chess(p.fen);
  console.log(`\n${p.id}: turn=${g.turn()} legal=${g.moves().length}`);
  let ok = true;
  for (const uci of p.sol) {
    let m;
    try {
      m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch (e) {
      ok = false;
      console.log('  ILLEGAL', uci, e.message);
      break;
    }
    console.log('  ', m.san, 'check=', g.inCheck(), 'mate=', g.isCheckmate());
  }
  console.log('  final fen:', g.fen(), 'ok=', ok);
}
