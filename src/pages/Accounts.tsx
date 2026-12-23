import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Link2,
  Play,
  RefreshCw,
  ShieldCheck,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { GameReview } from '../components/GameReview';
import { MoveBadge } from '../components/MoveBadge';
import { fetchAccountGames, IMPORT_ALL_CAP } from '../lib/accounts';
import {
  buildAccountGameStats,
  buildAccountInsights,
  describeCommonMistake,
  type InsightDimension,
} from '../lib/insights';
import { ratingEntries, sourceName } from '../lib/ratings';
import { analyzeGame } from '../lib/analysis';
import { timeAgo } from '../lib/chessUtils';
import { LABEL_META, LABEL_ORDER } from '../data/skills';
import type { AccountSource, ImportedGame } from '../types';

const MAX_GAMES = IMPORT_ALL_CAP;
/** Full move-by-move reports are large. Review in batches of this size to stay inside browser storage. */
const MAX_BATCH = 60;

const PROVIDERS: {
  source: AccountSource;
  name: string;
  mark: string;
  blurb: string;
  placeholder: string;
}[] = [
  {
    source: 'lichess',
    name: 'Lichess',
    mark: 'Li',
    blurb: 'Free and open chess. We read your public games by username.',
    placeholder: 'Your Lichess username',
  },
  {
    source: 'chesscom',
    name: 'Chess.com',
    mark: 'Cc',
    blurb: 'Import your public Chess.com archive. No password is needed.',
    placeholder: 'Your Chess.com username',
  },
];

function providerName(source: AccountSource): string {
  return source === 'lichess' ? 'Lichess' : 'Chess.com';
}

function formatPlayed(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function playerAccuracy(game: ImportedGame): number | null {
  if (!game.report) return null;
  return game.playerColor === 'w' ? game.report.whiteAccuracy : game.report.blackAccuracy;
}

interface QueueState {
  running: boolean;
  cancelling: boolean;
  gameIndex: number;
  gamesTotal: number;
  done: number;
  total: number;
  label: string;
}

export function Accounts() {
  const {
    profile,
    navigate,
    setConnectedAccount,
    clearConnectedAccount,
    addImportedGames,
    updateImportedGame,
  } = useApp();

  const [inputs, setInputs] = useState<Record<AccountSource, string>>(() => ({
    lichess: profile.accounts.find((account) => account.source === 'lichess')?.username ?? '',
    chesscom: profile.accounts.find((account) => account.source === 'chesscom')?.username ?? '',
  }));
  const [limit, setLimit] = useState<number | 'all'>(25);
  const [gameQuery, setGameQuery] = useState('');
  const [visibleGames, setVisibleGames] = useState(30);
  const [loading, setLoading] = useState<AccountSource | null>(null);
  const [errors, setErrors] = useState<Record<AccountSource, string>>({
    lichess: '',
    chesscom: '',
  });
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<{ id: string; ply?: number } | null>(null);
  const [filter, setFilter] = useState<'all' | 'analyzed' | 'pending'>('all');
  const [queue, setQueue] = useState<QueueState | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const accounts = profile.accounts;
  const games = profile.importedGames;

  const gamesRef = useRef(games);
  useEffect(() => {
    gamesRef.current = games;
  }, [games]);

  // Stop any running queue when the page is left.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectedGame = selected ? games.find((game) => game.id === selected.id) ?? null : null;

  const insights = useMemo(() => buildAccountInsights(games), [games]);
  const gameStats = useMemo(() => buildAccountGameStats(games), [games]);
  const doneCount = games.filter((game) => game.status === 'done').length;
  const pendingGames = games.filter((game) => game.status !== 'done');
  const pendingCount = pendingGames.length;

  const displayedGames = useMemo(() => {
    const query = gameQuery.trim().toLowerCase();
    return games.filter((game) => {
      if (filter === 'analyzed' && game.status !== 'done') return false;
      if (filter === 'pending' && game.status === 'done') return false;
      if (!query) return true;
      return (
        game.opponent.toLowerCase().includes(query) ||
        game.opening.toLowerCase().includes(query) ||
        game.white.toLowerCase().includes(query) ||
        game.black.toLowerCase().includes(query)
      );
    });
  }, [games, filter, gameQuery]);

  useEffect(() => {
    setVisibleGames(30);
  }, [filter, gameQuery]);

  const connect = async (source: AccountSource, sync = false, all = false) => {
    const connected = accounts.find((account) => account.source === source);
    const typed = inputs[source].trim() || connected?.username || '';
    if (!typed) {
      setErrors((current) => ({ ...current, [source]: `Enter your ${providerName(source)} username.` }));
      return;
    }
    setLoading(source);
    setErrors((current) => ({ ...current, [source]: '' }));
    setNotice('');
    try {
      const typedClean = typed.replace(/^@+/, '').toLowerCase();
      const sameAccount = connected?.username.toLowerCase() === typedClean;
      const owned = sameAccount
        ? games.filter((game) => game.source === source && game.username.toLowerCase() === typedClean)
        : [];
      const useAll = all || limit === 'all';
      const wanted: number | 'all' = useAll
        ? 'all'
        : sync
          ? Math.min(MAX_GAMES, owned.length + limit)
          : Math.min(MAX_GAMES, limit);
      const result = await fetchAccountGames(source, typed, wanted);
      const existingIds = new Set(gamesRef.current.map((game) => game.id));
      const newCount = result.games.filter((game) => !existingIds.has(game.id)).length;
      setConnectedAccount(source, result.username, result.details);
      addImportedGames(result.games);
      setInputs((current) => ({ ...current, [source]: result.username }));
      setNotice(
        newCount > 0
          ? `Found ${newCount} new ${newCount === 1 ? 'game' : 'games'} for ${result.username} on ${providerName(source)}.${useAll && result.hasMore ? ` Loaded the newest ${MAX_GAMES} games.` : ''}`
          : `No new games found for ${result.username} on ${providerName(source)}.`,
      );
    } catch (err) {
      setErrors((current) => ({
        ...current,
        [source]: err instanceof Error ? err.message : 'Could not import games. Try again.',
      }));
    } finally {
      setLoading(null);
    }
  };

  const disconnect = (source: AccountSource) => {
    clearConnectedAccount(source);
    setInputs((current) => ({ ...current, [source]: '' }));
    setNotice(`Disconnected ${providerName(source)}. Your imported games are still here.`);
  };

  const runQueue = async (ids?: string[]) => {
    if (queue?.running) return;
    const all = gamesRef.current;
    const targets = ids
      ? all.filter((game) => ids.includes(game.id))
      : all.filter((game) => game.status !== 'done').slice(0, MAX_BATCH);
    if (!targets.length) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setNotice('');
    setQueue({
      running: true,
      cancelling: false,
      gameIndex: 1,
      gamesTotal: targets.length,
      done: 0,
      total: 0,
      label: `${targets[0].white} vs ${targets[0].black}`,
    });

    for (let i = 0; i < targets.length; i++) {
      const game = targets[i];
      if (controller.signal.aborted) break;
      setQueue({
        running: true,
        cancelling: false,
        gameIndex: i + 1,
        gamesTotal: targets.length,
        done: 0,
        total: 0,
        label: `${game.white} vs ${game.black}`,
      });
      try {
        const output = await analyzeGame(game.pgn, {
          movetime: 85,
          signal: controller.signal,
          onProgress: (progress) =>
            setQueue((current) =>
              current
                ? { ...current, done: progress.done, total: progress.total }
                : current,
            ),
        });
        updateImportedGame(
          game.id,
          { status: 'done', report: output.report, error: undefined },
          output.mistakes.slice(0, 3),
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') break;
        updateImportedGame(game.id, {
          status: 'error',
          error: err instanceof Error ? err.message : 'Review failed.',
        });
      }
    }

    abortRef.current = null;
    setQueue(null);
  };

  const cancelQueue = () => {
    abortRef.current?.abort();
    setQueue((current) => (current ? { ...current, cancelling: true } : current));
  };

  const openGame = (id: string, ply?: number) => {
    setSelected({ id, ply });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------- Single game review view ----------
  if (selectedGame && selectedGame.report) {
    const game = selectedGame;
    return (
      <div className="page-enter">
        <div className="page-heading">
          <div>
            <span className="eyebrow">
              {providerName(game.source)} review · {game.username}
            </span>
            <h2>
              {game.white} <span className="vs">vs</span> {game.black}
            </h2>
            <p>
              {game.opening} · {game.resultLabel} · {game.moves} moves ·{' '}
              {formatPlayed(game.playedAt)} · {game.timeClass}
              {game.url && (
                <>
                  {' · '}
                  <a
                    href={game.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-link"
                  >
                    Open original <ExternalLink size={12} />
                  </a>
                </>
              )}
            </p>
          </div>
          <div className="heading-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setSelected(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <ArrowLeft size={16} />
              Back to my games
            </button>
          </div>
        </div>
        <GameReview
          report={selectedGame.report}
          initialPly={selected?.ply}
          showMistakeButton
          onRetryMistakes={() => navigate('train', 'retry')}
        />
      </div>
    );
  }

  return (
    <div className="page-enter accounts-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Connected accounts</span>
          <h2>All your games. One coach.</h2>
          <p>
            Connect Lichess or Chess.com by username. Import your games, review them with
            Stockfish, and see your strengths, weaknesses and most common mistakes.
          </p>
        </div>
        <span className="pill">
          <ShieldCheck size={14} /> Public games only · no password
        </span>
      </div>

      {notice && (
        <div className="alert alert--info account-notice">
          <div>
            <strong>{notice}</strong>
            <span>Press “Analyze all games” to turn new games into reviews.</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => setNotice('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="account-grid">
        {PROVIDERS.map((provider) => {
          const account = accounts.find((item) => item.source === provider.source);
          const count = games.filter((game) => game.source === provider.source).length;
          const busy = loading === provider.source;
          const atLimit = games.length >= MAX_GAMES;
          return (
            <section className={`card account-card account-card--${provider.source}`} key={provider.source}>
              <div className="account-card__head">
                <span className={`provider-mark provider-mark--${provider.source}`}>{provider.mark}</span>
                <div className="account-card__title">
                  <h3>{provider.name}</h3>
                  <p>{provider.blurb}</p>
                </div>
                {account ? (
                  <span className="account-status account-status--connected">
                    <Check size={13} /> Connected
                  </span>
                ) : (
                  <span className="account-status">Not connected</span>
                )}
              </div>

              {account && ratingEntries(account.ratings).length > 0 && (
                <div className="account-ratings" aria-label={`${provider.name} ratings`}>
                  {ratingEntries(account.ratings).map((entry) => (
                    <div className="account-rating" key={entry.key}>
                      <span>{entry.label}</span>
                      <strong>{entry.value}</strong>
                    </div>
                  ))}
                  <a
                    className="account-ratings__link"
                    href={account.profileUrl ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    title={`Open ${account.username} on ${sourceName(provider.source)}`}
                  >
                    {account.title && <em>{account.title}</em>}
                    @{account.username}
                    <ExternalLink size={12} />
                  </a>
                </div>
              )}

              <div className="account-form">
                <input
                  className="text-input"
                  value={inputs[provider.source]}
                  onChange={(event) => {
                    setInputs((current) => ({ ...current, [provider.source]: event.target.value }));
                    setErrors((current) => ({ ...current, [provider.source]: '' }));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void connect(provider.source, Boolean(account));
                  }}
                  placeholder={provider.placeholder}
                  aria-label={`${provider.name} username`}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy || Boolean(queue?.running)}
                />
                <button
                  type="button"
                  className="btn btn--lime"
                  onClick={() => void connect(provider.source, Boolean(account))}
                  disabled={busy || Boolean(queue?.running)}
                  title={
                    account && atLimit
                      ? `Sync the newest games. The oldest games are replaced to stay at ${MAX_GAMES}.`
                      : undefined
                  }
                >
                  {busy ? (
                    <span className="spinner spinner--dark" />
                  ) : account ? (
                    <RefreshCw size={15} />
                  ) : (
                    <Link2 size={15} />
                  )}
                  {busy ? 'Importing…' : account ? 'Sync games' : 'Connect'}
                </button>
              </div>

              <div className="account-card__foot">
                <span>
                  {account ? (
                    <>
                      <strong>{account.username}</strong> · {count} {count === 1 ? 'game' : 'games'}{' '}
                      imported
                      {account.lastSyncedAt ? ` · synced ${timeAgo(account.lastSyncedAt)}` : ''}
                    </>
                  ) : (
                    <>
                      {limit === 'all'
                        ? `Import all public games (up to ${MAX_GAMES}).`
                        : `Import the last ${limit} games, or use Import all to load your full history (up to ${MAX_GAMES}).`}
                    </>
                  )}
                  {account && atLimit ? ' · Sync games replaces the oldest games.' : ''}
                </span>
                {account && (
                  <span className="account-card__links">
                    {limit !== 'all' && !atLimit && (
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => {
                          void connect(provider.source, true);
                        }}
                        disabled={busy || Boolean(queue?.running)}
                        title={`Load ${limit} more games`}
                      >
                        Load {limit} more
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-btn text-btn--gold"
                      onClick={() => {
                        void connect(provider.source, true, true);
                      }}
                      disabled={busy || Boolean(queue?.running) || atLimit}
                      title={
                        atLimit
                          ? `You can keep up to ${MAX_GAMES} games on this device`
                          : `Import all public games (up to ${MAX_GAMES})`
                      }
                    >
                      {atLimit ? 'Game limit reached' : 'Import all'}
                    </button>
                  </span>
                )}
              </div>

              {errors[provider.source] && (
                <div className="account-error" role="alert">
                  <AlertTriangle size={15} />
                  <span>{errors[provider.source]}</span>
                </div>
              )}

              {account && (
                <button
                  type="button"
                  className="text-btn account-disconnect"
                  onClick={() => disconnect(provider.source)}
                  disabled={Boolean(queue?.running)}
                >
                  Disconnect {provider.name}
                </button>
              )}
            </section>
          );
        })}
      </div>

      <section className="card account-toolbar">
        <div className="account-toolbar__main">
          <div>
            <span className="eyebrow">Your imported games</span>
            <h3>
              {doneCount} of {games.length} reviewed
            </h3>
            <p>
              Stockfish reviews on this device. Nothing is uploaded. Quick review takes about 2–5
              seconds per game.
            </p>
          </div>
          <div className="account-toolbar__actions">
            <label className="account-limit">
              <span>Games per import</span>
              <select
                className="text-input"
                value={String(limit)}
                onChange={(event) =>
                  setLimit(event.target.value === 'all' ? 'all' : Number(event.target.value))
                }
                disabled={Boolean(queue?.running) || Boolean(loading)}
              >
                <option value="10">10 games</option>
                <option value="25">25 games</option>
                <option value="50">50 games</option>
                <option value="all">All games (up to {MAX_GAMES})</option>
              </select>
            </label>
            {queue?.running ? (
              <button type="button" className="btn btn--danger-ghost" onClick={cancelQueue} disabled={queue.cancelling}>
                {queue.cancelling ? <span className="spinner" /> : <X size={15} />}
                {queue.cancelling ? 'Stopping…' : 'Cancel review'}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--lime btn--lg"
                onClick={() => void runQueue()}
                disabled={pendingCount === 0 || Boolean(loading)}
              >
                <Play size={16} fill="currentColor" />
                {pendingCount > 0
                  ? pendingCount > MAX_BATCH
                    ? `Review ${MAX_BATCH} newest games`
                    : `Analyze all games (${pendingCount})`
                  : games.length > 0
                    ? 'All games reviewed'
                    : 'Analyze all games'}
              </button>
            )}
          </div>
        </div>

        {queue?.running && (
          <div className="account-progress">
            <div className="account-progress__top">
              <div>
                <strong>
                  Reviewing game {queue.gameIndex} of {queue.gamesTotal}: {queue.label}
                </strong>
                <span>
                  {queue.total > 0
                    ? `Position ${queue.done} of ${queue.total}`
                    : 'Starting Stockfish…'}
                </span>
              </div>
              <span className="account-progress__pct">
                {queue.total > 0
                  ? Math.round(
                      (((queue.gameIndex - 1 + queue.done / queue.total) / queue.gamesTotal) * 100),
                    )
                  : 0}
                %
              </span>
            </div>
            <div className="bar">
              <div
                className="bar__fill"
                style={{
                  width: `${
                    queue.total > 0
                      ? Math.max(
                          4,
                          ((queue.gameIndex - 1 + queue.done / queue.total) / queue.gamesTotal) *
                            100,
                        )
                      : 4
                  }%`,
                }}
              />
            </div>
            <p>Keep this tab open. You can cancel after the current position finishes.</p>
          </div>
        )}
      </section>

      {games.length === 0 && (
        <section className="card account-empty">
          <div className="account-empty__steps">
            <div>
              <span>1</span>
              <strong>Enter your username</strong>
              <p>Pick Lichess or Chess.com above. No login or password is needed.</p>
            </div>
            <div>
              <span>2</span>
              <strong>Import your games</strong>
              <p>We load your recent public games, with openings and results.</p>
            </div>
            <div>
              <span>3</span>
              <strong>Analyze all games</strong>
              <p>Stockfish reviews every move and builds your personal report.</p>
            </div>
          </div>
        </section>
      )}

      {insights && (
        <>
          <section className="card account-overview">
            <div className="card__head">
              <div>
                <span className="eyebrow">Your patterns</span>
                <h3>What your games say about your chess</h3>
              </div>
              <span className="pill pill--lime">
                <Trophy size={14} /> {insights.games} games analyzed
              </span>
            </div>
            <div className="account-metrics">
              <div className="account-metric">
                <span>Average accuracy</span>
                <strong>{insights.avgAccuracy}%</strong>
                <small>your moves across all reviewed games</small>
              </div>
              <div className="account-metric">
                <span>Score rate</span>
                <strong>{insights.scorePct}%</strong>
                <small>
                  {insights.wins}W · {insights.draws}D · {insights.losses}L
                </small>
              </div>
              <div className="account-metric">
                <span>Blunders per game</span>
                <strong>{insights.blundersPerGame.toFixed(1)}</strong>
                <small>
                  {insights.labels.blunder} blunders in {insights.games} games
                </small>
              </div>
              <div className="account-metric">
                <span>Moves reviewed</span>
                <strong>{insights.totalMoves}</strong>
                <small>
                  {insights.labels.brilliant} brilliant · {insights.labels.best} best moves
                </small>
              </div>
            </div>
            <div className="account-color-split">
              <div className="account-color-card">
                <span className="eyebrow">As White</span>
                <strong>
                  {insights.colors.white.games}{' '}
                  {insights.colors.white.games === 1 ? 'game' : 'games'}
                </strong>
                <small>
                  {insights.colors.white.games
                    ? `${insights.colors.white.accuracy}% accuracy · ${insights.colors.white.wins}W ${insights.colors.white.draws}D ${insights.colors.white.losses}L`
                    : 'No reviewed games as White yet.'}
                </small>
              </div>
              <div className="account-color-card">
                <span className="eyebrow">As Black</span>
                <strong>
                  {insights.colors.black.games}{' '}
                  {insights.colors.black.games === 1 ? 'game' : 'games'}
                </strong>
                <small>
                  {insights.colors.black.games
                    ? `${insights.colors.black.accuracy}% accuracy · ${insights.colors.black.wins}W ${insights.colors.black.draws}D ${insights.colors.black.losses}L`
                    : 'No reviewed games as Black yet.'}
                </small>
              </div>
            </div>
          </section>

          {gameStats && (
            <section className="card account-deep">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Full game history</span>
                  <h3>The numbers behind your games</h3>
                </div>
                <span className="pill">
                  <BarChart3 size={14} /> {gameStats.total} {gameStats.total === 1 ? 'game' : 'games'} ·{' '}
                  {gameStats.rated} rated
                </span>
              </div>

              <div className="deep-grid">
                <div className="deep-tile deep-tile--form">
                  <div className="deep-tile__head">
                    <span className="eyebrow">Recent form</span>
                    <Activity size={15} />
                  </div>
                  <div className="form-row">
                    {gameStats.recentForm.map((item, index) => (
                      <span
                        key={`${item.gameId}-${index}`}
                        className={`form-chip form-chip--${item.result}`}
                        title={`${item.result === 'win' ? 'Win' : item.result === 'draw' ? 'Draw' : 'Loss'} vs ${item.opponent}${
                          item.opponentRating ? ` (${item.opponentRating})` : ''
                        }`}
                      >
                        {item.result === 'win' ? 'W' : item.result === 'draw' ? 'D' : 'L'}
                      </span>
                    ))}
                  </div>
                  <div className="deep-kv">
                    <div>
                      <span>Current streak</span>
                      <strong>
                        {gameStats.currentStreak.kind === 'none'
                          ? '—'
                          : `${gameStats.currentStreak.count} ${gameStats.currentStreak.kind}${
                              gameStats.currentStreak.count === 1
                                ? ''
                                : gameStats.currentStreak.kind === 'loss'
                                  ? 'es'
                                  : 's'
                            }`}
                      </strong>
                    </div>
                    <div>
                      <span>Unbeaten run</span>
                      <strong>{gameStats.unbeatenStreak} games</strong>
                    </div>
                    <div>
                      <span>Average opponent</span>
                      <strong>{gameStats.avgOpponentRating ?? '—'}</strong>
                    </div>
                    <div>
                      <span>Average game</span>
                      <strong>{gameStats.avgMoves} moves</strong>
                    </div>
                  </div>
                  <div className="deep-highlights">
                    {gameStats.bestWin && (
                      <div className="deep-highlight">
                        <Trophy size={14} />
                        <span>
                          Best win: <strong>{gameStats.bestWin.opponent}</strong> ({gameStats.bestWin.rating})
                        </span>
                      </div>
                    )}
                    {gameStats.ratingRange && (
                      <div className="deep-highlight">
                        <TrendingUp size={14} />
                        <span>
                          Your rating in these games: <strong>{gameStats.ratingRange.min}–{gameStats.ratingRange.max}</strong>
                        </span>
                      </div>
                    )}
                    {gameStats.longestGame && (
                      <div className="deep-highlight">
                        <Swords size={14} />
                        <span>
                          Longest game: <strong>{gameStats.longestGame.moves} moves</strong> vs {gameStats.longestGame.opponent}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="deep-tile">
                  <div className="deep-tile__head">
                    <span className="eyebrow">Results by time control</span>
                    <Clock size={15} />
                  </div>
                  <div className="timeclass-list">
                    {gameStats.timeClasses.map((item) => (
                      <div className="timeclass-row" key={item.key}>
                        <div className="timeclass-row__top">
                          <strong>{item.label}</strong>
                          <span>{item.games} {item.games === 1 ? 'game' : 'games'} · {item.scorePct}% score</span>
                        </div>
                        <div className="scorebar" aria-hidden="true">
                          <i className="scorebar__win" style={{ width: `${(item.wins / item.games) * 100}%` }} />
                          <i className="scorebar__draw" style={{ width: `${(item.draws / item.games) * 100}%` }} />
                          <i className="scorebar__loss" style={{ width: `${(item.losses / item.games) * 100}%` }} />
                        </div>
                        <small>{item.wins}W · {item.draws}D · {item.losses}L</small>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="deep-tile">
                  <div className="deep-tile__head">
                    <span className="eyebrow">Colour & activity</span>
                    <CalendarDays size={15} />
                  </div>
                  <div className="timeclass-list">
                    {([
                      ['White', gameStats.colors.white],
                      ['Black', gameStats.colors.black],
                    ] as const).map(([label, side]) => (
                      <div className="timeclass-row" key={label}>
                        <div className="timeclass-row__top">
                          <strong>As {label}</strong>
                          <span>{side.games} {side.games === 1 ? 'game' : 'games'} · {side.scorePct}% score</span>
                        </div>
                        <div className="scorebar" aria-hidden="true">
                          <i className="scorebar__win" style={{ width: `${side.games ? (side.wins / side.games) * 100 : 0}%` }} />
                          <i className="scorebar__draw" style={{ width: `${side.games ? (side.draws / side.games) * 100 : 0}%` }} />
                          <i className="scorebar__loss" style={{ width: `${side.games ? (side.losses / side.games) * 100 : 0}%` }} />
                        </div>
                        <small>{side.wins}W · {side.draws}D · {side.losses}L</small>
                      </div>
                    ))}
                  </div>
                  {gameStats.monthly.length > 0 && (
                    <div className="month-bars" aria-label="Games per month">
                      {gameStats.monthly.map((month) => {
                        const max = Math.max(...gameStats.monthly.map((m) => m.games), 1);
                        return (
                          <div className="month-bar" key={month.key} title={`${month.label}: ${month.games} games · ${month.scorePct}% score`}>
                            <div className="month-bar__track">
                              <i style={{ height: `${Math.max(8, (month.games / max) * 100)}%` }} />
                            </div>
                            <span>{month.label}</span>
                            <small>{month.games}</small>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {insights && insights.totalMoves > 0 && (
                  <div className="deep-tile deep-tile--quality">
                    <div className="deep-tile__head">
                      <span className="eyebrow">Move quality</span>
                      <Target size={15} />
                    </div>
                    <div className="quality-list">
                      {LABEL_ORDER.map((label) => {
                        const meta = LABEL_META[label];
                        const count = insights.labels[label];
                        const pct = Math.round((count / insights.totalMoves) * 100);
                        return (
                          <div className={`quality-row ${count === 0 ? 'quality-row--zero' : ''}`} key={label}>
                            <span className="quality-row__dot" style={{ background: meta.color }} />
                            <span className="quality-row__name">{meta.name}</span>
                            <div className="quality-row__bar">
                              <i style={{ width: `${Math.max(count > 0 ? 3 : 0, pct)}%`, background: meta.color }} />
                            </div>
                            <strong>{count}</strong>
                            <small>{pct}%</small>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {insights && (
                  <div className="deep-tile">
                    <div className="deep-tile__head">
                      <span className="eyebrow">Accuracy by phase</span>
                      <TrendingUp size={15} />
                    </div>
                    <div className="phase-list">
                      {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
                        const stats = insights.phases[phase];
                        const name = phase === 'opening' ? 'Opening' : phase === 'middlegame' ? 'Middlegame' : 'Endgame';
                        const errors = stats.inaccuracies + stats.mistakes + stats.blunders;
                        return (
                          <div className="phase-row" key={phase}>
                            <div className="phase-row__top">
                              <strong>{name}</strong>
                              <span>{stats.accuracy !== null ? `${stats.accuracy}%` : '—'} <small>{stats.moves} moves · {errors} errors</small></span>
                            </div>
                            <div className="bar bar--thin">
                              <div className="bar__fill" style={{ width: `${stats.accuracy ?? 0}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="phase-range">
                      <div><span>Best reviewed game</span><strong>{insights.bestAccuracy}%</strong></div>
                      <div><span>Lowest reviewed game</span><strong>{insights.worstAccuracy}%</strong></div>
                    </div>
                  </div>
                )}

                {gameStats.openingFamilies.length > 0 && (
                  <div className="deep-tile">
                    <div className="deep-tile__head">
                      <span className="eyebrow">Opening families</span>
                      <BarChart3 size={15} />
                    </div>
                    <div className="family-list">
                      {gameStats.openingFamilies.map((family) => (
                        <div className="family-row" key={family.name}>
                          <div className="family-row__top">
                            <strong>{family.name}</strong>
                            <span>{family.games} · {family.scorePct}%</span>
                          </div>
                          <div className="bar bar--thin">
                            <div className="bar__fill" style={{ width: `${family.scorePct}%` }} />
                          </div>
                          <small>{family.wins}W · {family.draws}D · {family.losses}L</small>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="card sw-card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Player profile</span>
                <h3>Strengths and weaknesses</h3>
              </div>
              <span className="pill">Scores out of 100</span>
            </div>
            <div className="sw-grid">
              <div className="sw-column sw-column--strength">
                <h4>
                  <TrendingUp size={16} /> Strengths
                </h4>
                {insights.strengths.map((item) => (
                  <InsightRow key={item.key} item={item} tone="strength" />
                ))}
              </div>
              <div className="sw-column sw-column--weakness">
                <h4>
                  <Target size={16} /> Weaknesses
                </h4>
                {insights.weaknesses.map((item) => (
                  <InsightRow key={item.key} item={item} tone="weakness" />
                ))}
              </div>
            </div>
          </section>

          <div className="account-lower-grid">
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Common mistakes</span>
                  <h3>Patterns that cost you points</h3>
                </div>
                <AlertTriangle size={18} />
              </div>
              {insights.commonMistakes.length === 0 ? (
                <div className="moments-empty">
                  <Check size={16} />
                  <p>No mistakes or blunders in your reviewed games yet. Keep it up!</p>
                </div>
              ) : (
                <div className="mistake-list">
                  {insights.commonMistakes.map((item) => {
                    const meta = LABEL_META[item.label];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`mistake-pattern mistake-pattern--${item.label}`}
                        onClick={() => openGame(item.gameId, item.ply)}
                      >
                        <MoveBadge label={item.label} size="md" />
                        <span className="mistake-pattern__body">
                          <strong>
                            {describeCommonMistake(item)}
                          </strong>
                          <span>{item.example}</span>
                          <small>
                            {item.opening} · Open the game at this move
                          </small>
                        </span>
                        <span className="mistake-pattern__count" style={{ color: meta.color }}>
                          {item.count}×
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Openings</span>
                  <h3>Your most played lines</h3>
                </div>
              </div>
              {insights.openings.length === 0 ? (
                <p className="card__text">Openings will appear here after your first review.</p>
              ) : (
                <div className="opening-stat-list">
                  {insights.openings.map((opening) => (
                    <div className="opening-stat" key={opening.name}>
                      <div className="opening-stat__top">
                        <strong>{opening.name}</strong>
                        <span>{opening.accuracy}% acc</span>
                      </div>
                      <div className="opening-stat__meta">
                        <span>
                          {opening.games} {opening.games === 1 ? 'game' : 'games'} · {opening.wins}W{' '}
                          {opening.draws}D {opening.losses}L
                        </span>
                        <span>{opening.scorePct}% score</span>
                      </div>
                      <div className="bar bar--thin">
                        <div
                          className="bar__fill"
                          style={{ width: `${opening.scorePct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {games.length > 0 && !insights && !queue?.running && (
        <section className="card account-empty">
          <div className="account-empty__steps">
            <div>
              <span>1</span>
              <strong>{games.length} games are ready</strong>
              <p>Your reviews are not finished yet. Press “Analyze all games” above.</p>
            </div>
            <div>
              <span>2</span>
              <strong>Get your player profile</strong>
              <p>After the first reviews, your strengths, weaknesses and mistakes appear here.</p>
            </div>
            <div>
              <span>3</span>
              <strong>Open any game</strong>
              <p>Every reviewed game gets a full move-by-move review with best-move arrows.</p>
            </div>
          </div>
        </section>
      )}

      {games.length > 0 && (
        <section className="card account-games-card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Game library</span>
              <h3>Imported games</h3>
            </div>
            <div className="account-library-controls">
              <input
                className="text-input account-game-search"
                value={gameQuery}
                onChange={(event) => setGameQuery(event.target.value)}
                placeholder="Search opponent or opening…"
                aria-label="Search imported games"
                spellCheck={false}
              />
              <div className="account-filters" role="tablist" aria-label="Filter imported games">
                {(
                  [
                    { id: 'all', label: `All (${games.length})` },
                    { id: 'analyzed', label: `Reviewed (${doneCount})` },
                    { id: 'pending', label: `To review (${pendingCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === item.id}
                    className={`filter-chip ${filter === item.id ? 'filter-chip--active' : ''}`}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {displayedGames.length === 0 ? (
            <p className="card__text">No games in this list yet.</p>
          ) : (
            <>
            <div className="account-games">
              {displayedGames.slice(0, visibleGames).map((game) => {
                const accuracy = playerAccuracy(game);
                const colorName = game.playerColor === 'w' ? 'White' : 'Black';
                return (
                  <div className={`account-game account-game--${game.status}`} key={game.id}>
                    <span className={`result-pill result-pill--${game.result}`}>
                      {game.result === 'win' ? 'Win' : game.result === 'loss' ? 'Loss' : 'Draw'}
                    </span>
                    <div className="account-game__main">
                      <strong>vs {game.opponent}</strong>
                      <span>
                        You played {colorName} · {game.opening}
                      </span>
                      <small>
                        {formatPlayed(game.playedAt)} · {game.timeControl} · {game.moves} moves ·{' '}
                        {providerName(game.source)} @{game.username}
                      </small>
                    </div>
                    <div className="account-game__side">
                      {game.status === 'done' && accuracy !== null && (
                        <span className="account-game__acc">
                          <strong>{accuracy}%</strong>
                          <small>your accuracy</small>
                        </span>
                      )}
                      {game.status === 'pending' && <span className="pill">Not reviewed</span>}
                      {game.status === 'error' && (
                        <span className="pill pill--danger" title={game.error}>
                          Review failed
                        </span>
                      )}
                      {game.status === 'done' && (
                        <button
                          type="button"
                          className="btn btn--lime btn--sm"
                          onClick={() => openGame(game.id)}
                        >
                          Review
                        </button>
                      )}
                      {game.status !== 'done' && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => void runQueue([game.id])}
                          disabled={Boolean(queue?.running)}
                        >
                          <Play size={13} />
                          {game.status === 'error' ? 'Retry' : 'Analyze'}
                        </button>
                      )}
                      {game.url && (
                        <a
                          href={game.url}
                          target="_blank"
                          rel="noreferrer"
                          className="icon-btn account-game__link"
                          aria-label={`Open ${game.white} vs ${game.black} on ${providerName(game.source)}`}
                          title={`Open on ${providerName(game.source)}`}
                        >
                          <ExternalLink size={15} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {displayedGames.length > visibleGames && (
              <div className="account-games-more">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setVisibleGames((value) => value + 30)}
                >
                  Show 30 more games ({displayedGames.length - visibleGames} left)
                </button>
              </div>
            )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function InsightRow({ item, tone }: { item: InsightDimension; tone: 'strength' | 'weakness' }) {
  const color = tone === 'strength' ? 'var(--accent, #d7b36a)' : item.score < 55 ? '#e07a62' : '#e0a35a';
  return (
    <div className="insight-row">
      <div className="insight-row__top">
        <strong>{item.title}</strong>
        <span style={{ color }}>{item.score}</span>
      </div>
      <div className="bar bar--thin">
        <div className="bar__fill" style={{ width: `${item.score}%`, background: color }} />
      </div>
      <p>{item.detail}</p>
      {tone === 'weakness' && <small>Tip: {item.tip}</small>}
    </div>
  );
}
