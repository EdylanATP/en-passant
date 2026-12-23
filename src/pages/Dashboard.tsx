import { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  Clock,
  Crown,
  Eye,
  Link2,
  Play,
  Puzzle as PuzzleIcon,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { SKILLS, THEME_META, TRAINING_CARDS } from '../data/skills';
import { PUZZLES } from '../data/puzzles';
import { OPENINGS } from '../data/openings';
import { RadarChart } from '../components/RadarChart';
import { EvalGraph, StatTile } from '../components/ui';
import { MiniBoard } from '../components/MiniBoard';
import { buildAccountGameStats, buildAccountInsights } from '../lib/insights';
import {
  mostRecentAccount,
  primaryRating,
  ratingEntries,
  sourceName,
} from '../lib/ratings';
import { timeAgo } from '../lib/chessUtils';
import type { Page, SkillKey, TrainingMode } from '../types';

const TRAIN_ICONS: Record<string, React.ReactNode> = {
  shield: <Shield size={20} />,
  crown: <Crown size={20} />,
  zap: <Zap size={20} />,
  target: <Target size={20} />,
  refresh: <RefreshCw size={20} />,
  eye: <Eye size={20} />,
};

const ACTIVITY_ICONS: Record<string, React.ReactNode> = {
  puzzle: <PuzzleIcon size={16} />,
  game: <Swords size={16} />,
  analysis: <BarChart3 size={16} />,
  opening: <BookOpen size={16} />,
  training: <Target size={16} />,
};

const RECOMMENDATION_BY_SKILL: Record<
  SkillKey,
  { mode?: TrainingMode; page?: Page; why: string }
> = {
  tactics: { mode: 'tactics', why: 'Sharp combinations are the fastest way to win more games.' },
  endgame: { mode: 'endgame', why: 'Convert your good positions into full points.' },
  conversion: { mode: 'checkmate', why: 'Practice finishing attacks while you are ahead.' },
  resourcefulness: { mode: 'blunder', why: 'Learn to spot threats before they hurt you.' },
  time: { page: 'play', why: 'Play a 5+0 game and practise calm decisions under pressure.' },
  openings: { page: 'openings', why: 'Learn one clear line and start every game with a plan.' },
};

const SKILL_TO_INSIGHT: Record<SkillKey, string> = {
  tactics: 'tactics',
  endgame: 'endgames',
  conversion: 'conversion',
  resourcefulness: 'defense',
  time: 'discipline',
  openings: 'openings',
};

function estimateRating(score: number, anchor: number): number {
  return Math.max(400, Math.min(3600, Math.round(anchor + (score - 70) * 5)));
}

function formWord(result: 'win' | 'draw' | 'loss'): string {
  return result === 'win' ? 'W' : result === 'draw' ? 'D' : 'L';
}

export function Dashboard() {
  const { profile, navigate } = useApp();

  const dailyPuzzle = PUZZLES.find((p) => p.id === 'opera-combination') ?? PUZZLES[0];
  const today = new Date();
  const dateLabel = today.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const greeting =
    today.getHours() < 12 ? 'Good morning' : today.getHours() < 18 ? 'Good afternoon' : 'Good evening';


  const gameStats = useMemo(() => buildAccountGameStats(profile.importedGames), [profile.importedGames]);
  const insights = useMemo(() => buildAccountInsights(profile.importedGames), [profile.importedGames]);
  const accountsWithRatings = profile.accounts.filter(
    (account) => ratingEntries(account.ratings).length > 0,
  );
  const mainAccount = mostRecentAccount(profile.accounts);
  const favouriteClass = gameStats
    ? [...gameStats.timeClasses].sort((a, b) => b.games - a.games)[0]?.key ?? null
    : null;
  const mainRating = mainAccount ? primaryRating(mainAccount, favouriteClass) : null;
  const anchorRating = mainRating?.value ?? profile.rating;

  const insightMap = useMemo(
    () => new Map((insights?.dimensions ?? []).map((item) => [item.key, item])),
    [insights],
  );
  const skillData = useMemo(
    () =>
      SKILLS.map((skill) => {
        const dimension = insightMap.get(SKILL_TO_INSIGHT[skill.key]);
        const score = Math.round(dimension?.score ?? profile.skills[skill.key]);
        return {
          ...skill,
          label: dimension?.title ?? skill.label,
          detail: dimension?.detail ?? skill.description,
          score,
          rating: estimateRating(score, anchorRating),
        };
      }),
    [insightMap, profile.skills, anchorRating],
  );
  const skillAxes = useMemo(
    () =>
      Object.fromEntries(skillData.map((item) => [item.key, item.score])) as Record<SkillKey, number>,
    [skillData],
  );

  const weekActivities = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return profile.activities.filter((activity) => new Date(activity.date).getTime() >= cutoff);
  }, [profile.activities]);

  const weekCounts = useMemo(() => {
    const counts = { puzzle: 0, game: 0, analysis: 0, opening: 0, training: 0 };
    for (const activity of weekActivities) counts[activity.kind] += 1;
    return counts;
  }, [weekActivities]);

  const planTasks: {
    title: string;
    hint: string;
    done: boolean;
    page: Page;
    param?: string;
    icon: React.ReactNode;
  }[] = [
    {
      title: 'Solve 3 puzzles',
      hint: 'Build pattern recognition',
      done: weekCounts.puzzle >= 3,
      page: 'puzzles',
      icon: <PuzzleIcon size={16} />,
    },
    {
      title: 'Finish one training drill',
      hint: 'Work on your weakest skill',
      done: weekCounts.training >= 1,
      page: 'train',
      icon: <Target size={16} />,
    },
    {
      title: 'Review one game',
      hint: 'Find your mistakes with the engine',
      done: weekCounts.analysis >= 1,
      page: 'analyze',
      icon: <BarChart3 size={16} />,
    },
    {
      title: 'Learn one opening line',
      hint: 'Memorise the first moves',
      done: weekCounts.opening >= 1,
      page: 'openings',
      param: OPENINGS[0].id,
      icon: <BookOpen size={16} />,
    },
    {
      title: 'Play one game vs computer',
      hint: 'Test your skills in a real game',
      done: weekCounts.game >= 1,
      page: 'play',
      icon: <Swords size={16} />,
    },
  ];
  const planDone = planTasks.filter((task) => task.done).length;

  const weakest = useMemo(() => {
    return [...skillData].sort((a, b) => a.score - b.score)[0];
  }, [skillData]);

  const recommended = useMemo(() => {
    const rec = RECOMMENDATION_BY_SKILL[weakest.key];
    if (rec.page === 'openings') {
      const opening = OPENINGS.find((o) => o.id === 'italian') ?? OPENINGS[0];
      return {
        name: 'Opening Improver',
        description: rec.why,
        color: '#d7b36a',
        icon: <BookOpen size={20} />,
        action: () => navigate('openings', opening.id),
        meta: `Start with the ${opening.name}`,
      };
    }
    if (rec.page === 'play') {
      return {
        name: 'Time Trainer',
        description: rec.why,
        color: '#d68d7f',
        icon: <Clock size={20} />,
        action: () => navigate('play'),
        meta: '5+0 quick game vs computer',
      };
    }
    const card = TRAINING_CARDS.find((c) => c.mode === rec.mode) ?? TRAINING_CARDS[0];
    return {
      name: card.name,
      description: rec.why,
      color: card.color,
      icon: TRAIN_ICONS[card.icon],
      action: () => navigate('train', card.mode),
      meta: card.tagline,
    };
  }, [weakest, navigate]);

  const latestAnalysis = profile.analyses[0];
  const accuracy = insights?.avgAccuracy ?? (latestAnalysis
    ? Math.round((latestAnalysis.whiteAccuracy + latestAnalysis.blackAccuracy) / 2)
    : null);
  const streakText =
    gameStats && gameStats.currentStreak.kind !== 'none'
      ? `${gameStats.currentStreak.count} ${gameStats.currentStreak.kind}${
          gameStats.currentStreak.count === 1
            ? ''
            : gameStats.currentStreak.kind === 'loss'
              ? 'es'
              : 's'
        }`
      : 'No games yet';

  const startFocus = () => {
    if (recommended.action) recommended.action();
  };

  return (
    <div className="page-enter dashboard-page">
      <section className="hero-panel club-hero">
        <div className="hero-panel__glow" aria-hidden="true" />
        <div className="hero-panel__copy">
          <span className="hero-date">
            <Sparkles size={13} /> {dateLabel}
          </span>
          <h2>
            {greeting}, {profile.name}.
            <br />
            <em>Your next rating is waiting.</em>
          </h2>
          <p>
            Your weakest area right now is <strong>{weakest.label.toLowerCase()}</strong>
            {insights
              ? `, across ${insights.games} reviewed ${insights.games === 1 ? 'game' : 'games'}.`
              : '. One focused session today will move the needle.'}
          </p>
          <div className="hero-panel__actions">
            <button type="button" className="btn btn--lime btn--lg" onClick={() => navigate('train')}>
              <Play size={17} fill="currentColor" />
              Start training
            </button>
            <button type="button" className="btn btn--glass btn--lg" onClick={() => navigate('accounts')}>
              <BarChart3 size={17} />
              {profile.accounts.length ? 'Open my games' : 'Connect account'}
            </button>
          </div>
        </div>

        <div className="hero-card">
          {mainAccount && mainRating ? (
            <>
              <div className="hero-card__top">
                <span className="eyebrow">{sourceName(mainAccount.source)} rating</span>
                <span className="pill pill--lime">
                  {mainAccount.title ? `${mainAccount.title} ` : ''}@{mainAccount.username}
                </span>
              </div>
              <div className="hero-card__rating">
                <strong>{mainRating.value}</strong>
                <span>{mainRating.label}</span>
              </div>
              <div className="hero-card__chips">
                {ratingEntries(mainAccount.ratings)
                  .filter((entry) => entry.key !== mainRating.key)
                  .slice(0, 5)
                  .map((entry) => (
                    <div className="hero-chip" key={entry.key}>
                      <span>{entry.label}</span>
                      <strong>{entry.value}</strong>
                    </div>
                  ))}
              </div>
              <button type="button" className="text-btn hero-card__link" onClick={() => navigate('accounts')}>
                Open all ratings <ArrowUpRight size={15} />
              </button>
            </>
          ) : (
            <>
              <div className="hero-card__top">
                <span className="eyebrow">Local rating</span>
                <span className="pill">Offline profile</span>
              </div>
              <div className="hero-card__rating">
                <strong>{profile.rating}</strong>
                <span>Club rating</span>
              </div>
              <p className="hero-card__hint">
                {mainAccount
                  ? `Sync @${mainAccount.username} to load real ratings from ${sourceName(mainAccount.source)}.`
                  : 'Connect Lichess or Chess.com to show your real ratings here.'}
              </p>
              <button type="button" className="btn btn--lime btn--full" onClick={() => navigate('accounts')}>
                <Link2 size={16} />
                Connect Lichess or Chess.com
              </button>
            </>
          )}
        </div>
      </section>

      {accountsWithRatings.length > 0 && (
        <section className="card rating-strip">
          <div className="card__head">
            <div>
              <span className="eyebrow">Live ratings</span>
              <h3>Your accounts on Lichess and Chess.com</h3>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('accounts')}>
              <RefreshCw size={14} /> Sync accounts
            </button>
          </div>
          <div className="rating-strip__accounts">
            {accountsWithRatings.map((account) => (
              <div className={`rating-account rating-account--${account.source}`} key={account.source}>
                <div className="rating-account__id">
                  <span className={`provider-mark provider-mark--${account.source}`}>
                    {account.source === 'lichess' ? 'Li' : 'Cc'}
                  </span>
                  <div>
                    <strong>
                      {account.title ? `${account.title} ` : ''}
                      {account.username}
                    </strong>
                    <span>
                      {sourceName(account.source)}
                      {account.totalGames ? ` · ${account.totalGames.toLocaleString()} games` : ''}
                    </span>
                  </div>
                </div>
                <div className="rating-account__grid">
                  {ratingEntries(account.ratings).map((entry) => (
                    <div className="rating-chip" key={entry.key}>
                      <span>{entry.label}</span>
                      <strong>{entry.value}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid grid-4 gap-16 dash-stat-row">
        <StatTile
          label="Account rating"
          value={mainRating?.value ?? profile.rating}
          hint={
            mainAccount && mainRating
              ? `${sourceName(mainAccount.source)} · ${mainRating.label}`
              : 'Connect an account for real ratings'
          }
          icon={<Trophy size={18} />}
          accent="#d7b36a"
        />
        <StatTile
          label="Puzzle rating"
          value={mainAccount?.ratings?.puzzles ?? profile.puzzleRating}
          hint={`${profile.solvedPuzzleIds.length} of ${PUZZLES.length} puzzles solved`}
          icon={<PuzzleIcon size={18} />}
          accent="#7fc7a4"
        />
        <StatTile
          label="Average accuracy"
          value={accuracy !== null ? `${accuracy}%` : '—'}
          hint={insights ? `${insights.games} reviewed games` : 'Analyze a game to see this'}
          icon={<Target size={18} />}
          accent="#e0a35a"
        />
        <StatTile
          label="Games imported"
          value={gameStats ? gameStats.total : 0}
          hint={
            gameStats
              ? `${gameStats.wins}W · ${gameStats.draws}D · ${gameStats.losses}L`
              : 'Import your games in Accounts'
          }
          icon={<Swords size={18} />}
          accent="#d68d7f"
        />
      </section>

      <div className="dash-grid">
        <div className="stack gap-16">
          <section className="card skill-card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Skill ratings</span>
                <h3>Six skills, rated like a player</h3>
              </div>
              <span className="pill">
                {insights ? `From ${insights.games} reviewed games` : 'From your training so far'}
              </span>
            </div>
            <div className="skill-layout">
              <div className="radar-wrap">
                <RadarChart skills={skillAxes} peer={60} size={300} />
                <div className="radar-legend">
                  <span>
                    <i className="dot dot--lime" /> You
                  </span>
                  <span>
                    <i className="dot dot--peer" /> Typical shape
                  </span>
                </div>
              </div>
              <div className="skill-list">
                {skillData.map((item) => (
                  <div className="skill-row skill-row--rated" key={item.key}>
                    <div className="skill-row__top">
                      <span className="skill-row__name">{item.label}</span>
                      <span className="skill-row__score" style={{ color: 'var(--accent, #d7b36a)' }}>
                        ~{item.rating}
                      </span>
                    </div>
                    <div className="skill-row__bar">
                      <div
                        className="skill-row__fill"
                        style={{ width: `${item.score}%`, background: 'var(--accent, #d7b36a)' }}
                      />
                      <div className="skill-row__peer" style={{ left: '60%' }} title="Typical score" />
                    </div>
                    <span className="skill-row__desc">
                      {item.detail} <em className="skill-row__index">{item.score}/100</em>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <p className="card__footnote">
              Skill ratings are estimates. They start from your {mainRating ? `${sourceName(mainAccount!.source)} ${mainRating.label.toLowerCase()} rating` : 'local rating'} of {anchorRating}, then move with your reviewed games and training.
            </p>
          </section>

          {gameStats && (
            <section className="card dash-pulse">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Account pulse</span>
                  <h3>Your game in numbers</h3>
                </div>
                <span className="pill">
                  <Activity size={14} /> {gameStats.total} {gameStats.total === 1 ? 'game' : 'games'}
                </span>
              </div>
              <div className="pulse-form">
                <div className="pulse-form__labels">
                  <span className="eyebrow">Recent form</span>
                  <strong>{streakText}</strong>
                </div>
                <div className="form-row">
                  {gameStats.recentForm.map((item, index) => (
                    <span
                      key={`${item.gameId}-${index}`}
                      className={`form-chip form-chip--${item.result}`}
                      title={`${formWord(item.result)} vs ${item.opponent}${
                        item.opponentRating ? ` (${item.opponentRating})` : ''
                      }`}
                    >
                      {formWord(item.result)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="pulse-grid">
                <div className="pulse-stat">
                  <span>Score rate</span>
                  <strong>{gameStats.scorePct}%</strong>
                  <small>
                    {gameStats.wins}W · {gameStats.draws}D · {gameStats.losses}L
                  </small>
                </div>
                <div className="pulse-stat">
                  <span>Average opponent</span>
                  <strong>{gameStats.avgOpponentRating ?? '—'}</strong>
                  <small>{gameStats.rated} rated games</small>
                </div>
                <div className="pulse-stat">
                  <span>Average accuracy</span>
                  <strong>{insights ? `${insights.avgAccuracy}%` : '—'}</strong>
                  <small>{insights ? `${insights.games} games reviewed` : 'Review games to see'}</small>
                </div>
                <div className="pulse-stat">
                  <span>Blunders per game</span>
                  <strong>{insights ? insights.blundersPerGame.toFixed(1) : '—'}</strong>
                  <small>{insights ? `${insights.labels.blunder} total` : 'Review games to see'}</small>
                </div>
              </div>
              {gameStats.timeClasses.length > 0 && (
                <div className="pulse-timeclasses">
                  {gameStats.timeClasses.map((item) => (
                    <div className="pulse-timeclass" key={item.key}>
                      <div className="pulse-timeclass__top">
                        <strong>{item.label}</strong>
                        <span>
                          {item.games} {item.games === 1 ? 'game' : 'games'} · {item.scorePct}%
                        </span>
                      </div>
                      <div className="scorebar" aria-hidden="true">
                        <i className="scorebar__win" style={{ width: `${(item.wins / item.games) * 100}%` }} />
                        <i className="scorebar__draw" style={{ width: `${(item.draws / item.games) * 100}%` }} />
                        <i className="scorebar__loss" style={{ width: `${(item.losses / item.games) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
                    <Swords size={14} />
                    <span>
                      Longest game: <strong>{gameStats.longestGame?.moves ?? gameStats.avgMoves} moves</strong>
                      {' · '}avg {gameStats.avgMoves} moves
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {gameStats && gameStats.openingFamilies.length > 0 && (
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Repertoire</span>
                  <h3>Openings you play most</h3>
                </div>
                <button type="button" className="text-btn" onClick={() => navigate('openings')}>
                  Open book <ArrowRight size={15} />
                </button>
              </div>
              <div className="family-list">
                {gameStats.openingFamilies.slice(0, 5).map((family) => (
                  <div className="family-row" key={family.name}>
                    <div className="family-row__top">
                      <strong>{family.name}</strong>
                      <span>{family.games} {family.games === 1 ? 'game' : 'games'} · {family.scorePct}%</span>
                    </div>
                    <div className="bar bar--thin">
                      <div className="bar__fill" style={{ width: `${family.scorePct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Recent activity</span>
                <h3>Your training log</h3>
              </div>
              <button type="button" className="text-btn" onClick={() => navigate('stats')}>
                View progress <ArrowRight size={15} />
              </button>
            </div>
            {profile.activities.length === 0 ? (
              <div className="activity-empty">
                <div className="activity-empty__icon">
                  <Sparkles size={20} />
                </div>
                <div>
                  <strong>Your first session is one click away.</strong>
                  <p>Solve a puzzle, review a game or play the computer. Everything you finish shows up here.</p>
                </div>
              </div>
            ) : (
              <ul className="activity-list">
                {profile.activities.slice(0, 5).map((activity) => (
                  <li key={activity.id} className="activity-item">
                    <span className={`activity-item__icon activity-item__icon--${activity.kind}`}>
                      {ACTIVITY_ICONS[activity.kind]}
                    </span>
                    <div className="activity-item__text">
                      <strong>{activity.title}</strong>
                      <span>{activity.detail}</span>
                    </div>
                    <div className="activity-item__meta">
                      <span className="xp">+{activity.xp} XP</span>
                      <span>{timeAgo(activity.date)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {profile.analyses.length > 0 && (
            <section className="card">
              <div className="card__head">
                <div>
                  <span className="eyebrow">Latest review</span>
                  <h3>
                    {profile.analyses[0].white} vs {profile.analyses[0].black}
                  </h3>
                </div>
                <span className="pill">{profile.analyses[0].result}</span>
              </div>
              <div className="latest-review">
                <div className="latest-review__acc">
                  <div>
                    <span>White accuracy</span>
                    <strong>{profile.analyses[0].whiteAccuracy}%</strong>
                  </div>
                  <div>
                    <span>Black accuracy</span>
                    <strong>{profile.analyses[0].blackAccuracy}%</strong>
                  </div>
                  <div>
                    <span>Key errors</span>
                    <strong>
                      {profile.analyses[0].blunders + profile.analyses[0].mistakes}
                    </strong>
                  </div>
                </div>
                <EvalGraph values={profile.analyses[0].evalGraph} height={110} minimal />
              </div>
            </section>
          )}
        </div>

        <div className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">This week’s plan</span>
                <h3>Your path to a higher rating</h3>
              </div>
              <span className="plan-count">
                {planDone}/{planTasks.length}
              </span>
            </div>
            <div className="bar bar--thin">
              <div className="bar__fill" style={{ width: `${(planDone / planTasks.length) * 100}%` }} />
            </div>
            <ul className="plan-list">
              {planTasks.map((task) => (
                <li key={task.title}>
                  <button
                    type="button"
                    className={`plan-task ${task.done ? 'plan-task--done' : ''}`}
                    onClick={() => navigate(task.page, task.param)}
                  >
                    <span className="plan-task__check">{task.done ? <Check size={14} /> : task.icon}</span>
                    <span className="plan-task__text">
                      <strong>{task.title}</strong>
                      <small>{task.hint}</small>
                    </span>
                    <ArrowRight size={15} className="plan-task__arrow" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="card card--accent">
            <div className="card__head">
              <div>
                <span className="eyebrow">Recommended for you</span>
                <h3>Focus on {weakest.label.toLowerCase()}</h3>
              </div>
              <span className="pill pill--lime">Focus area</span>
            </div>
            <div className="recommend">
              <div
                className="recommend__icon"
                style={{ color: recommended.color, background: `${recommended.color}1c` }}
              >
                {recommended.icon}
              </div>
              <div className="recommend__body">
                <strong>{recommended.name}</strong>
                <span>{recommended.meta}</span>
                <p>{recommended.description}</p>
              </div>
            </div>
            <button type="button" className="btn btn--lime btn--full" onClick={startFocus}>
              <Play size={16} fill="currentColor" />
              Start focused drill
            </button>
            <button
              type="button"
              className="text-btn text-btn--center"
              onClick={() => navigate('train')}
            >
              See all training modes <ArrowRight size={15} />
            </button>
          </section>

          <section className="card daily-card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Daily puzzle</span>
                <h3>{dailyPuzzle.title}</h3>
              </div>
              <span
                className="pill"
                style={{
                  color: THEME_META[dailyPuzzle.theme].color,
                  background: `${THEME_META[dailyPuzzle.theme].color}18`,
                }}
              >
                {THEME_META[dailyPuzzle.theme].label}
              </span>
            </div>
            <div className="daily-card__body">
              <MiniBoard fen={dailyPuzzle.fen} size="sm" className="daily-card__board" />
              <div className="daily-card__copy">
                <p>{dailyPuzzle.hint}</p>
                <div className="daily-card__meta">
                  <span>Rating {dailyPuzzle.rating}</span>
                  <span>·</span>
                  <span>White to move</span>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => navigate('puzzles', dailyPuzzle.id)}
                >
                  Solve puzzle <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
