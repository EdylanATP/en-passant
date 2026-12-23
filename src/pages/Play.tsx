import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowUpDown,
  BarChart3,
  Bot,
  Check,
  Clock,
  Copy,
  Flag,
  Lightbulb,
  Play as PlayIcon,
  RefreshCw,
  RotateCcw,
  Undo2,
  User,
} from 'lucide-react';
import { Board, type BoardMove } from '../components/Board';
import { Modal } from '../components/ui';
import { useApp } from '../state/AppContext';
import { getEngine } from '../lib/engine';
import { setPendingPgn } from '../lib/handoff';
import { parseUci, pieceGlyph, playSound, timeAgo, todayKey } from '../lib/chessUtils';
import {
  clearActiveGame,
  readActiveGame,
  writeActiveGame,
  type ActiveGameState,
} from '../lib/activeGame';
import type { BoardTheme } from '../types';

type Color = 'w' | 'b';

interface Level {
  id: string;
  name: string;
  blurb: string;
  skill: number;
  elo: number | null;
  movetime: number;
}

const LEVELS: Level[] = [
  { id: 'rookie', name: 'Rookie', blurb: 'Learns with you (~1350)', skill: 1, elo: 1350, movetime: 220 },
  { id: 'club', name: 'Club player', blurb: 'Solid club level (~1700)', skill: 5, elo: 1700, movetime: 350 },
  { id: 'expert', name: 'Expert', blurb: 'Punishes loose moves', skill: 15, elo: null, movetime: 500 },
  { id: 'master', name: 'Master', blurb: 'Full engine strength', skill: 20, elo: null, movetime: 750 },
];

const TIME_OPTIONS = [
  { value: 0, label: 'No clock' },
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
];

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

interface PlayedMove {
  san: string;
  from: string;
  to: string;
  color: Color;
  captured?: string;
}

interface GameOverInfo {
  result: 'win' | 'loss' | 'draw';
  reason: string;
  title: string;
}

function getGameOverInfo(chess: Chess, playerColor: Color): GameOverInfo | null {
  const playerWon = chess.turn() !== playerColor;
  if (chess.isCheckmate()) {
    return {
      result: playerWon ? 'win' : 'loss',
      reason: 'Checkmate',
      title: playerWon ? 'You win by checkmate!' : 'Checkmate. The computer wins.',
    };
  }
  if (chess.isStalemate()) {
    return { result: 'draw', reason: 'Stalemate', title: 'Draw by stalemate' };
  }
  if (chess.isInsufficientMaterial()) {
    return { result: 'draw', reason: 'Insufficient material', title: 'Draw. Not enough material.' };
  }
  if (chess.isThreefoldRepetition()) {
    return { result: 'draw', reason: 'Threefold repetition', title: 'Draw by repetition' };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { result: 'draw', reason: 'Fifty-move rule', title: 'Draw by fifty-move rule' };
  }
  if (chess.isDraw()) {
    return { result: 'draw', reason: 'Draw', title: 'Draw' };
  }
  return null;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface PlayBoot {
  saved: ActiveGameState | null;
  chess: Chess;
  history: PlayedMove[];
  lastMove: { from: string; to: string } | null;
  recorded: boolean;
}

/** Load a saved game once, before the first render, so the engine cannot move on a stale board. */
function loadBoot(): PlayBoot {
  const saved = readActiveGame();
  const fallback: PlayBoot = {
    saved: null,
    chess: new Chess(),
    history: [],
    lastMove: null,
    recorded: false,
  };
  if (!saved) return fallback;
  try {
    const chess = new Chess();
    for (const san of saved.moves) chess.move(san);
    if (chess.history().length !== saved.moves.length) return fallback;
    const history = chess.history({ verbose: true }).map((m) => ({
      san: m.san,
      from: m.from,
      to: m.to,
      color: m.color,
      captured: m.captured,
    }));
    const last = history[history.length - 1];
    return {
      saved,
      chess,
      history,
      lastMove: saved.lastMove ?? (last ? { from: last.from, to: last.to } : null),
      recorded: saved.recorded,
    };
  } catch {
    clearActiveGame();
    return fallback;
  }
}

export function Play() {
  const { profile, finishGame, navigate } = useApp();
  const bootRef = useRef<PlayBoot | null>(null);
  if (!bootRef.current) bootRef.current = loadBoot();
  const boot = bootRef.current;
  const saved = boot.saved;
  const bootLevel = LEVELS.find((l) => l.id === saved?.levelId)?.id ?? 'club';
  const bootTime = saved?.timeMinutes ?? 10;
  const bootColor: Color = saved?.playerColor ?? 'w';
  const bootOrientation: 'white' | 'black' = saved?.orientation ?? (bootColor === 'w' ? 'white' : 'black');

  const [playerColor, setPlayerColor] = useState<Color>(bootColor);
  const [levelId, setLevelId] = useState(bootLevel);
  const [timeMinutes, setTimeMinutes] = useState(bootTime);
  const level = LEVELS.find((l) => l.id === levelId) ?? LEVELS[1];

  const [fen, setFen] = useState(() => boot.chess.fen());
  const [history, setHistory] = useState<PlayedMove[]>(boot.history);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(boot.lastMove);
  const [gameOver, setGameOver] = useState<GameOverInfo | null>(saved?.gameOver ?? null);
  const [thinking, setThinking] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  /** null = live game. A number shows an earlier position from the move history. */
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [clocks, setClocks] = useState(saved?.clocks ?? { w: bootTime * 60, b: bootTime * 60 });
  const [orientation, setOrientation] = useState<'white' | 'black'>(bootOrientation);
  const [copied, setCopied] = useState(false);
  const [pgnOpen, setPgnOpen] = useState(false);
  const [gameId, setGameId] = useState(0);
  const [retryTick, setRetryTick] = useState(0);

  const chessRef = useRef(boot.chess);
  const playerColorRef = useRef<Color>(playerColor);
  const levelRef = useRef<Level>(level);
  const timeRef = useRef<number>(timeMinutes);
  const soundRef = useRef<boolean>(profile.settings.sound);
  const nameRef = useRef<string>(profile.name);
  const thinkingRef = useRef(false);
  const finishedRef = useRef(boot.recorded);
  const generationRef = useRef(0);
  const snapshotRef = useRef<ActiveGameState | null>(null);

  playerColorRef.current = playerColor;
  levelRef.current = level;
  timeRef.current = timeMinutes;
  soundRef.current = profile.settings.sound;
  nameRef.current = profile.name;

  const turn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const playerInCheck = useMemo(() => {
    try {
      return new Chess(fen).inCheck();
    } catch {
      return false;
    }
  }, [fen]);

  const recordFinished = useCallback(
    (result: 'win' | 'loss' | 'draw', reason: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const chess = chessRef.current;
      const color = playerColorRef.current;
      const hours = timeRef.current;
      const levelNow = levelRef.current;
      chess.setHeader('Event', 'En Passant sparring');
      chess.setHeader('Site', 'En Passant');
      chess.setHeader('Date', todayKey().replace(/-/g, '.'));
      chess.setHeader('White', color === 'w' ? nameRef.current : `${levelNow.name} Bot`);
      chess.setHeader('Black', color === 'b' ? nameRef.current : `${levelNow.name} Bot`);
      chess.setHeader(
        'Result',
        result === 'draw' ? '1/2-1/2' : result === 'win' ? (color === 'w' ? '1-0' : '0-1') : color === 'w' ? '0-1' : '1-0',
      );
      finishGame({
        pgn: chess.pgn(),
        result,
        opponent: `${levelNow.name} bot`,
        playerColor: color,
        moves: Math.ceil(chess.history().length / 2),
        reason,
        timeControl: hours > 0 ? `${hours}+0` : 'No clock',
      });
    },
    [finishGame],
  );

  const syncAfterMove = useCallback(
    (move: { from: string; to: string } | null, captured: boolean) => {
      const chess = chessRef.current;
      setFen(chess.fen());
      const verbose = chess.history({ verbose: true });
      setHistory(
        verbose.map((m) => ({
          san: m.san,
          from: m.from,
          to: m.to,
          color: m.color,
          captured: m.captured,
        })),
      );
      if (move) setLastMove(move);
      setHint(null);
      if (soundRef.current) playSound(captured ? 'capture' : 'move');

      const over = getGameOverInfo(chess, playerColorRef.current);
      if (over) {
        setGameOver(over);
        recordFinished(over.result, over.reason);
        if (soundRef.current) playSound(over.result === 'loss' ? 'error' : 'success');
      }
    },
    [recordFinished],
  );

  const resetGame = useCallback((color: Color, nextLevelId: string, minutes: number) => {
    generationRef.current += 1;
    thinkingRef.current = false;
    finishedRef.current = false;
    playerColorRef.current = color;
    timeRef.current = minutes;
    levelRef.current = LEVELS.find((l) => l.id === nextLevelId) ?? LEVELS[1];
    const chess = new Chess();
    chessRef.current = chess;
    setPlayerColor(color);
    setLevelId(nextLevelId);
    setTimeMinutes(minutes);
    setFen(chess.fen());
    setHistory([]);
    setLastMove(null);
    setViewPly(null);
    setGameOver(null);
    setThinking(false);
    setEngineError('');
    setHint(null);
    setHintLoading(false);
    setClocks({ w: minutes * 60, b: minutes * 60 });
    setOrientation(color === 'w' ? 'white' : 'black');
    setCopied(false);
    clearActiveGame();
    setGameId((id) => id + 1);
  }, []);

  // The computer moves when it is its turn and the game is still running.
  useEffect(() => {
    if (gameOver || finishedRef.current || thinkingRef.current) return;
    const chess = chessRef.current;
    if (chess.turn() === playerColorRef.current) return;

    const generation = generationRef.current;
    const currentLevel = levelRef.current;
    let cancelled = false;
    thinkingRef.current = true;
    setThinking(true);
    setEngineError('');

    getEngine()
      .bestMove(chess.fen(), {
        skill: currentLevel.skill,
        elo: currentLevel.elo,
        movetime: currentLevel.movetime,
      })
      .then((uci) => {
        if (cancelled || generation !== generationRef.current || finishedRef.current) return;
        if (!uci) {
          setEngineError('The engine had no move to play.');
          return;
        }
        try {
          const made = chess.move(parseUci(uci) as { from: Square; to: Square; promotion?: PieceSymbol });
          syncAfterMove({ from: made.from, to: made.to }, Boolean(made.captured));
        } catch {
          setEngineError('The engine returned an invalid move. Try a new game.');
        }
      })
      .catch((error: unknown) => {
        if (cancelled || generation !== generationRef.current) return;
        setEngineError(error instanceof Error ? error.message : 'The engine could not move.');
      })
      .finally(() => {
        // A new game or undo bumps the generation and manages its own thinking state.
        if (generation === generationRef.current) {
          thinkingRef.current = false;
          setThinking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fen, playerColor, gameOver, gameId, retryTick, syncAfterMove]);

  // Chess clocks tick once per second after the first move.
  useEffect(() => {
    if (timeMinutes === 0 || gameOver || history.length === 0) return;
    const id = window.setInterval(() => {
      const side = chessRef.current.turn();
      setClocks((previous) => ({
        ...previous,
        [side]: Math.max(0, previous[side] - 1),
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timeMinutes, gameOver, history.length]);

  // Detect flag fall.
  useEffect(() => {
    if (timeMinutes === 0 || gameOver || history.length === 0 || finishedRef.current) return;
    const loser: Color | null = clocks.w <= 0 ? 'w' : clocks.b <= 0 ? 'b' : null;
    if (!loser) return;
    const playerWon = (loser === 'w' ? 'b' : 'w') === playerColorRef.current;
    const over: GameOverInfo = {
      result: playerWon ? 'win' : 'loss',
      reason: `${loser === 'w' ? 'White' : 'Black'} ran out of time`,
      title: playerWon ? 'You win on time!' : 'You ran out of time',
    };
    setGameOver(over);
    setThinking(false);
    thinkingRef.current = false;
    generationRef.current += 1;
    recordFinished(over.result, over.reason);
    if (soundRef.current) playSound(over.result === 'loss' ? 'error' : 'success');
  }, [clocks, timeMinutes, gameOver, history.length, recordFinished]);

  // Save the live game (position, clocks, setup) so a refresh restores it safely.
  snapshotRef.current =
    history.length > 0 || gameOver
      ? {
          version: 1,
          moves: history.map((move) => move.san),
          playerColor,
          levelId,
          timeMinutes,
          clocks,
          orientation,
          lastMove,
          gameOver,
          recorded: finishedRef.current,
          savedAt: Date.now(),
        }
      : null;

  useEffect(() => {
    if (snapshotRef.current) writeActiveGame(snapshotRef.current);
    else clearActiveGame();
  }, [history, clocks, gameOver, orientation, playerColor, levelId, timeMinutes, lastMove]);

  const copyPgn = async () => {
    const pgn = chessRef.current.pgn();
    if (!pgn.trim()) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(pgn);
      ok = true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = pgn;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setPgnOpen(true);
    }
  };

  const handleBoardMove = (move: BoardMove): boolean => {
    if (viewPly !== null || gameOver || finishedRef.current) return false;
    const chess = chessRef.current;
    if (chess.turn() !== playerColorRef.current) return false;
    try {
      const made = chess.move({
        from: move.from as Square,
        to: move.to as Square,
        promotion: (move.promotion ?? 'q') as PieceSymbol,
      });
      if (!made) return false;
      syncAfterMove({ from: made.from, to: made.to }, Boolean(made.captured));
      return true;
    } catch {
      return false;
    }
  };

  const handleUndo = () => {
    if (gameOver || history.length === 0) return;
    setViewPly(null);
    generationRef.current += 1;
    thinkingRef.current = false;
    setThinking(false);
    setEngineError('');
    const chess = chessRef.current;
    chess.undo();
    if (chess.history().length > 0 && chess.turn() !== playerColorRef.current) chess.undo();
    const verbose = chess.history({ verbose: true });
    setFen(chess.fen());
    setHistory(
      verbose.map((m) => ({
        san: m.san,
        from: m.from,
        to: m.to,
        color: m.color,
        captured: m.captured,
      })),
    );
    const last = verbose[verbose.length - 1];
    setLastMove(last ? { from: last.from, to: last.to } : null);
    setHint(null);
  };

  const handleHint = async () => {
    if (gameOver || hintLoading || turn !== playerColor) return;
    const targetFen = fen;
    setHintLoading(true);
    setEngineError('');
    try {
      const result = await getEngine().analyze(targetFen, { movetime: 350, multiPV: 1 });
      if (chessRef.current.fen() === targetFen && result.bestMove) {
        setHint(result.bestMove);
        if (profile.settings.sound) playSound('success');
      }
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : 'Could not get a hint.');
    } finally {
      setHintLoading(false);
    }
  };

  const handleResign = () => {
    if (gameOver || history.length === 0) return;
    generationRef.current += 1;
    thinkingRef.current = false;
    setThinking(false);
    const over: GameOverInfo = { result: 'loss', reason: 'Resignation', title: 'You resigned' };
    setGameOver(over);
    recordFinished('loss', 'Resignation');
  };

  const reviewGame = () => {
    setPendingPgn(chessRef.current.pgn());
    navigate('analyze');
  };

  // Arrow keys step through the game history. The live game does not change.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (history.length === 0) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setViewPly((current) => Math.max(0, (current === null ? history.length : current) - 1));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setViewPly((current) => {
          if (current === null) return null;
          const next = current + 1;
          return next >= history.length ? null : next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history.length]);

  const viewing = viewPly !== null;
  const viewedIndex = viewing ? Math.min(viewPly, history.length) : history.length;
  const viewedFen = useMemo(() => {
    if (!viewing) return fen;
    const chess = new Chess();
    for (let i = 0; i < viewedIndex && i < history.length; i++) {
      try {
        chess.move(history[i].san);
      } catch {
        break;
      }
    }
    return chess.fen();
  }, [viewing, viewedIndex, fen, history]);
  const viewedLast = viewing
    ? viewedIndex > 0
      ? { from: history[viewedIndex - 1].from, to: history[viewedIndex - 1].to }
      : null
    : lastMove;

  const playerCaptured = history
    .filter((m) => m.color !== playerColor && m.captured)
    .map((m) => m.captured as string)
    .sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]);
  const opponentCaptured = history
    .filter((m) => m.color === playerColor && m.captured)
    .map((m) => m.captured as string)
    .sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]);

  const lastReview = profile.games[0];
  const boardTheme: BoardTheme = profile.settings.boardTheme;
  const moveRows: { number: number; white?: PlayedMove; black?: PlayedMove }[] = [];
  for (let i = 0; i < history.length; i += 2) {
    moveRows.push({ number: i / 2 + 1, white: history[i], black: history[i + 1] });
  }

  const renderPlayer = (color: Color) => {
    const isPlayer = color === playerColor;
    const isTurn = !gameOver && turn === color;
    const captured = isPlayer ? playerCaptured : opponentCaptured;
    const seconds = clocks[color];
    const lowTime = timeMinutes > 0 && seconds <= 20;
    return (
      <div className={`player-strip ${isTurn ? 'player-strip--active' : ''}`}>
        <div className={`player-strip__avatar ${isPlayer ? 'player-strip__avatar--you' : ''}`}>
          {isPlayer ? <User size={18} /> : <Bot size={18} />}
        </div>
        <div className="player-strip__info">
          <strong>{isPlayer ? `${profile.name} (you)` : `${level.name} bot`}</strong>
          <div className="player-strip__captured">
            {captured.map((type, index) => (
              <span key={`${type}-${index}`} className="captured-piece">
                {pieceGlyph({ type, color: isPlayer ? 'b' : 'w' })}
              </span>
            ))}
            {captured.length === 0 && <span className="player-strip__sub">{color === 'w' ? 'White' : 'Black'}</span>}
          </div>
        </div>
        {timeMinutes > 0 && (
          <div className={`clock ${lowTime ? 'clock--low' : ''} ${isTurn ? 'clock--running' : ''}`}>
            <Clock size={14} />
            {formatClock(seconds)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Sparring room</span>
          <h2>Play the computer</h2>
          <p>Test your training in a real game. The engine runs on this device and adapts to your level.</p>
        </div>
        <div className="heading-actions">
          {history.length > 0 && (
            <button type="button" className="btn btn--ghost" onClick={() => void copyPgn()}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'PGN copied' : 'Copy PGN'}
            </button>
          )}
          {gameOver && history.length > 0 && (
            <button type="button" className="btn btn--ghost" onClick={reviewGame}>
              <BarChart3 size={16} />
              Review this game
            </button>
          )}
          <button
            type="button"
            className="btn btn--lime"
            onClick={() => resetGame(playerColor, levelId, timeMinutes)}
          >
            <RotateCcw size={16} />
            New game
          </button>
        </div>
      </div>

      {engineError && (
        <div className="alert alert--error">
          <div>
            <strong>The engine hit a problem.</strong>
            <span>{engineError}</span>
          </div>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setRetryTick((t) => t + 1)}>
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      )}

      <div className="play-grid">
        <section className="card play-board-card">
          {renderPlayer(playerColor === 'w' ? 'b' : 'w')}
          <div className="board-with-eval">
            <div className="board-wrap">
              <Board
                fen={viewing ? viewedFen : fen}
                orientation={orientation}
                interactive={!viewing && !gameOver && !thinking && turn === playerColor}
                onMove={handleBoardMove}
                lastMove={viewedLast}
                bestMove={viewing ? null : hint}
                theme={boardTheme}
                size="lg"
                badge={
                  viewing ? (
                    <div className="board-thinking board-thinking--hint">
                      <PlayIcon size={13} /> Viewing move {viewedIndex} of {history.length}
                    </div>
                  ) : thinking ? (
                    <div className="board-thinking">
                      <span className="spinner" /> Computer is thinking
                    </div>
                  ) : hint ? (
                    <div className="board-thinking board-thinking--hint">
                      <Lightbulb size={13} /> Best move shown
                    </div>
                  ) : null
                }
                overlay={
                  gameOver && !viewing ? (
                    <div className={`gameover gameover--${gameOver.result}`}>
                      <span className="gameover__eyebrow">{gameOver.result === 'win' ? 'Victory' : gameOver.result === 'loss' ? 'Game over' : 'Draw'}</span>
                      <h3>{gameOver.title}</h3>
                      <p>{gameOver.reason}</p>
                      <div className="gameover__actions">
                        {history.length > 0 && (
                          <button type="button" className="btn btn--lime btn--sm" onClick={reviewGame}>
                            <BarChart3 size={15} />
                            Review game
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--glass btn--sm"
                          onClick={() => resetGame(playerColor, levelId, timeMinutes)}
                        >
                          <RotateCcw size={15} />
                          Play again
                        </button>
                      </div>
                    </div>
                  ) : null
                }
              />
            </div>
          </div>
          {renderPlayer(playerColor)}

          <div className="play-status">
            <div className="play-status__text">
              {viewing ? (
                <>
                  <strong>Viewing move {viewedIndex} of {history.length}.</strong> Use ← and → to step
                  through the game.
                </>
              ) : gameOver ? (
                <>
                  <strong>Game finished.</strong> {gameOver.reason}.
                </>
              ) : thinking ? (
                <>
                  <strong>Computer is thinking…</strong> Your move is safe while it calculates.
                </>
              ) : turn === playerColor ? (
                <>
                  <strong>Your move.</strong>{' '}
                  {playerInCheck ? 'You are in check. Find a way out.' : 'Pick up a piece and make your move.'}
                </>
              ) : (
                <>Waiting for the computer.</>
              )}
            </div>
            <div className="play-controls">
              {viewing && (
                <button
                  type="button"
                  className="btn btn--lime btn--sm"
                  onClick={() => setViewPly(null)}
                >
                  <PlayIcon size={15} /> Back to live
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setOrientation((current) => (current === 'white' ? 'black' : 'white'))}
                title="Flip the board"
              >
                <ArrowUpDown size={15} />
                Flip
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={handleUndo}
                disabled={history.length === 0 || Boolean(gameOver)}
              >
                <Undo2 size={15} />
                Undo
              </button>
              {profile.settings.showHints && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleHint}
                  disabled={Boolean(gameOver) || thinking || turn !== playerColor || hintLoading}
                >
                  <Lightbulb size={15} />
                  {hintLoading ? 'Thinking…' : 'Hint'}
                </button>
              )}
              <button
                type="button"
                className="btn btn--danger-ghost btn--sm"
                onClick={handleResign}
                disabled={history.length === 0 || Boolean(gameOver)}
              >
                <Flag size={15} />
                Resign
              </button>
            </div>
          </div>
        </section>

        <aside className="stack gap-16 play-side">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Game setup</span>
                <h3>Choose your opponent</h3>
              </div>
              <span className="pill">{level.blurb}</span>
            </div>
            <div className="setup-field">
              <label>Opponent strength</label>
              <div className="segmented segmented--wrap">
                {LEVELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={levelId === item.id ? 'segmented__item segmented__item--active' : 'segmented__item'}
                    onClick={() => resetGame(playerColor, item.id, timeMinutes)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="setup-row">
              <div className="setup-field">
                <label>Play as</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={playerColor === 'w' ? 'segmented__item segmented__item--active' : 'segmented__item'}
                    onClick={() => resetGame('w', levelId, timeMinutes)}
                  >
                    White
                  </button>
                  <button
                    type="button"
                    className={playerColor === 'b' ? 'segmented__item segmented__item--active' : 'segmented__item'}
                    onClick={() => resetGame('b', levelId, timeMinutes)}
                  >
                    Black
                  </button>
                </div>
              </div>
              <div className="setup-field">
                <label>Clock</label>
                <div className="segmented">
                  {TIME_OPTIONS.filter((option) => [0, 5, 10].includes(option.value)).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={timeMinutes === option.value ? 'segmented__item segmented__item--active' : 'segmented__item'}
                      onClick={() => resetGame(playerColor, levelId, option.value)}
                    >
                      {option.value === 0 ? 'None' : `${option.value}m`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="card__footnote">Changing a setting starts a new game. A 10-minute clock is the default.</p>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Moves</span>
                <h3>Game score</h3>
              </div>
              <span className="pill">{history.length} plies</span>
            </div>
            {moveRows.length === 0 ? (
              <div className="moves-empty">
                <PlayIcon size={20} />
                <p>Make the first move. Your game will appear here move by move.</p>
              </div>
            ) : (
              <div className="movelist movelist--scroll">
                {moveRows.map((row) => (
                  <div className="movelist__row" key={row.number}>
                    <span className="movelist__num">{row.number}.</span>
                    <span className={`movelist__san ${row.black ? '' : 'movelist__san--last'}`}>{row.white?.san}</span>
                    <span className="movelist__san">{row.black?.san ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {history.length > 0 && (
            <section className="card card--flat">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Game score</span>
                  <h3>Take your PGN with you</h3>
                </div>
              </div>
              <p className="card__text">Copy the full game score to share it or paste it into another chess site.</p>
              <button type="button" className="btn btn--ghost btn--sm btn--full" onClick={() => void copyPgn()}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? 'PGN copied' : 'Copy PGN'}
              </button>
            </section>
          )}

          {lastReview && (
            <section className="card card--flat">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Last game</span>
                  <h3>
                    {lastReview.result === 'win' ? 'Win' : lastReview.result === 'loss' ? 'Loss' : 'Draw'} vs {lastReview.opponent}
                  </h3>
                </div>
                <span className="pill">{timeAgo(lastReview.date)}</span>
              </div>
              <p className="card__text">
                {lastReview.reason} · {lastReview.moves} moves · {lastReview.timeControl}
              </p>
            </section>
          )}
        </aside>
      </div>

      <Modal
        open={pgnOpen}
        onClose={() => setPgnOpen(false)}
        title="Game PGN"
        subtitle="Clipboard access is blocked in this browser. Select the score below and copy it manually."
      >
        <textarea
          className="pgn-input"
          readOnly
          rows={9}
          value={pgnOpen ? chessRef.current.pgn() : ''}
          onFocus={(event) => event.currentTarget.select()}
          aria-label="Game PGN"
        />
        <div className="modal__actions">
          <button type="button" className="btn btn--lime" onClick={() => setPgnOpen(false)}>
            Done
          </button>
        </div>
      </Modal>
    </div>
  );
}
