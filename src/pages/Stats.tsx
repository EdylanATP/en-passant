import { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  Clock,
  Download,
  Flame,
  Puzzle as PuzzleIcon,
  Target,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { RadarChart } from '../components/RadarChart';
import { EvalGraph, ProgressRing, StatTile } from '../components/ui';
import { CURATED_OPENINGS, OPENINGS } from '../data/openings';
import { PUZZLES } from '../data/puzzles';
import { LABEL_META, SKILLS } from '../data/skills';
import { formatDate, timeAgo, todayKey } from '../lib/chessUtils';
import { setPendingPgn } from '../lib/handoff';

export function Stats() {
  const { profile, navigate, exportData } = useApp();
  const totalGames = profile.wins + profile.losses + profile.draws;
  const winPct = totalGames ? Math.round(((profile.wins + profile.draws * 0.5) / totalGames) * 100) : 0;
  const level = Math.floor(profile.xp / 100) + 1;

  const ratingSeries = useMemo(() => {
    let rating = 1200;
    const series = [0];
    for (const game of [...profile.games].reverse()) {
      rating += game.result === 'win' ? 8 : game.result === 'loss' ? -6 : 2;
      series.push(rating - 1200);
    }
    return series;
  }, [profile.games]);

  const activityDays = useMemo(() => {
    const days: { key: string; label: string; count: number; full: string }[] = [];
    for (let i = 13; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const key = todayKey(date);
      const count = profile.activities.filter((a) => todayKey(new Date(a.date)) === key).length;
      days.push({
        key,
        label: date.toLocaleDateString(undefined, { weekday: 'narrow' }),
        count,
        full: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      });
    }
    return days;
  }, [profile.activities]);
  const maxActivity = Math.max(1, ...activityDays.map((d) => d.count));

  const dailyCount = profile.dailyDate === todayKey() ? profile.dailyCount : 0;
  const latestAnalysis = profile.analyses[0];
  const bestMoves = profile.analyses.reduce((sum, a) => sum + a.bestMoves, 0);
  const totalMovesReviewed = profile.analyses.reduce((sum, a) => sum + a.moveCount, 0);
  const bestMovePct = totalMovesReviewed ? Math.round((bestMoves / totalMovesReviewed) * 100) : null;

  const openingProgress = OPENINGS.map((opening) => ({
    opening,
    learned: profile.openingProgress[opening.id] ?? 0,
    mastered: (profile.openingProgress[opening.id] ?? 0) >= opening.moves.length,
  }));
  const masteredCount = openingProgress.filter((item) => item.mastered).length;
  // Show started lines first, then the hand-written starters. The full book has 3,800+ lines.
  const curatedIds = new Set(CURATED_OPENINGS.map((opening) => opening.id));
  const featuredOpeningProgress = [
    ...openingProgress.filter((item) => item.learned > 0 && !curatedIds.has(item.opening.id)),
    ...openingProgress.filter((item) => curatedIds.has(item.opening.id)),
  ].slice(0, 6);

  const openInReview = (pgn: string) => {
    setPendingPgn(pgn);
    navigate('analyze');
  };

  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Progress</span>
          <h2>Your chess dashboard</h2>
          <p>Every puzzle, game, review and opening you finish adds to this picture. Use it to see what is working.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn--ghost" onClick={exportData}>
            <Download size={16} /> Export my data
          </button>
        </div>
      </div>

      <section className="grid grid-4 gap-16">
        <StatTile
          label="Level"
          value={level}
          hint={`${profile.xp} XP earned`}
          icon={<Flame size={18} />}
          accent="#cf8f95"
        />
        <StatTile
          label="Chess rating"
          value={profile.rating}
          hint={`${profile.wins}W · ${profile.draws}D · ${profile.losses}L`}
          icon={<Trophy size={18} />}
          accent="var(--accent)"
        />
        <StatTile
          label="Puzzles solved"
          value={`${profile.solvedPuzzleIds.length}/${PUZZLES.length}`}
          hint={`Puzzle rating ${profile.puzzleRating}`}
          icon={<PuzzleIcon size={18} />}
          accent="#8fb59b"
        />
        <StatTile
          label="Openings mastered"
          value={`${masteredCount}/${OPENINGS.length}`}
          hint={`${Object.keys(profile.openingProgress).length} lines started`}
          icon={<BookOpen size={18} />}
          accent="#9aaec8"
        />
      </section>

      <div className="progress-grid">
        <div className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Rating journey</span>
                <h3>{totalGames === 0 ? 'Your first game starts the graph' : `${profile.rating - 1200 >= 0 ? '+' : ''}${profile.rating - 1200} since your first game`}</h3>
              </div>
              <span className="pill">
                <TrendingUp size={14} /> {profile.rating} now
              </span>
            </div>
            <EvalGraph values={ratingSeries.length > 1 ? ratingSeries : [0, 0]} height={130} minimal color="var(--accent)" />
            <div className="rating-summary">
              <div>
                <span>Games played</span>
                <strong>{totalGames}</strong>
              </div>
              <div>
                <span>Score rate</span>
                <strong>{totalGames ? `${winPct}%` : '—'}</strong>
              </div>
              <div>
                <span>Best move rate</span>
                <strong>{bestMovePct !== null ? `${bestMovePct}%` : '—'}</strong>
              </div>
              <div>
                <span>Latest review</span>
                <strong>
                  {latestAnalysis
                    ? `${Math.round((latestAnalysis.whiteAccuracy + latestAnalysis.blackAccuracy) / 2)}%`
                    : '—'}
                </strong>
              </div>
            </div>
            {totalGames === 0 && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('play')}>
                Play your first game <ArrowRight size={14} />
              </button>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Skill profile</span>
                <h3>Where you are strong, where to grow</h3>
              </div>
              <span className="pill">Peer group: 1200</span>
            </div>
            <div className="progress-skills">
              <RadarChart skills={profile.skills} peer={60} size={280} />
              <div className="progress-skill-list">
                {SKILLS.map((skill) => (
                  <div key={skill.key} className="progress-skill">
                    <div className="progress-skill__top">
                      <span>{skill.label}</span>
                      <strong style={{ color: skill.color }}>{Math.round(profile.skills[skill.key])}</strong>
                    </div>
                    <div className="progress-skill__bar">
                      <div
                        className="progress-skill__fill"
                        style={{ width: `${profile.skills[skill.key]}%`, background: skill.color }}
                      />
                      <i style={{ left: '60%' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Last 14 days</span>
                <h3>Activity</h3>
              </div>
              <span className="pill">
                {activityDays.reduce((sum, d) => sum + d.count, 0)} activities
              </span>
            </div>
            <div className="activity-bars" role="img" aria-label="Activities over the last 14 days">
              {activityDays.map((day) => (
                <div className="activity-bars__col" key={day.key} title={`${day.full}: ${day.count} activities`}>
                  <div className="activity-bars__track">
                    <div
                      className={`activity-bars__fill ${day.count === 0 ? 'activity-bars__fill--empty' : ''}`}
                      style={{ height: day.count === 0 ? '5%' : `${Math.max(12, (day.count / maxActivity) * 100)}%` }}
                    />
                  </div>
                  <span>{day.label}</span>
                </div>
              ))}
            </div>
            <p className="card__footnote">A small session every day beats one huge session each week.</p>
          </section>
        </div>

        <div className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Openings</span>
                <h3>Repertoire progress</h3>
              </div>
              <BookOpen size={18} />
            </div>
            <div className="opening-progress-list">
              {featuredOpeningProgress.map(({ opening, learned, mastered }) => (
                <div className="opening-progress" key={opening.id}>
                  <div className="opening-progress__top">
                    <span>
                      <strong>{opening.name}</strong>
                      <small>
                        {opening.eco} · {opening.side}
                      </small>
                    </span>
                    {mastered ? (
                      <span className="opening-progress__done">
                        <Check size={13} /> Mastered
                      </span>
                    ) : (
                      <small>
                        {learned}/{opening.moves.length}
                      </small>
                    )}
                  </div>
                  <div className="bar bar--thin">
                    <div
                      className="bar__fill"
                      style={{ width: `${Math.min(100, (learned / opening.moves.length) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="btn btn--ghost btn--full btn--sm" onClick={() => navigate('openings')}>
              Open the opening lab <ArrowRight size={14} />
            </button>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Game reviews</span>
                <h3>{profile.analyses.length} reviewed</h3>
              </div>
              <BarChart3 size={18} />
            </div>
            {profile.analyses.length === 0 ? (
              <div className="mini-empty">
                <p>No reviews yet. Analyze a game to see accuracy, blunders and an evaluation graph here.</p>
                <button type="button" className="btn btn--lime btn--sm" onClick={() => navigate('analyze')}>
                  Review a game
                </button>
              </div>
            ) : (
              <ul className="review-list">
                {profile.analyses.slice(0, 5).map((analysis) => (
                  <li key={analysis.id} className="review-item">
                    <div className="review-item__main">
                      <strong>
                        {analysis.white} vs {analysis.black}
                      </strong>
                      <span>
                        {analysis.opening} · {analysis.result} · {formatDate(analysis.date)}
                      </span>
                      <div className="review-item__counts">
                        <span style={{ color: LABEL_META.blunder.color }}>
                          {analysis.blunders} blunders
                        </span>
                        <span style={{ color: LABEL_META.mistake.color }}>
                          {analysis.mistakes} mistakes
                        </span>
                        <span style={{ color: LABEL_META.inaccuracy.color }}>
                          {analysis.inaccuracies} inaccuracies
                        </span>
                      </div>
                    </div>
                    <div className="review-item__side">
                      <div className="review-item__acc">
                        <span>W {analysis.whiteAccuracy}%</span>
                        <span>B {analysis.blackAccuracy}%</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => openInReview(analysis.pgn)}
                      >
                        Open <ArrowRight size={13} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Sparring history</span>
                <h3>Recent games</h3>
              </div>
              <Target size={18} />
            </div>
            {profile.games.length === 0 ? (
              <div className="mini-empty">
                <p>You have not played the computer yet. A game is the best test of what you have learned.</p>
                <button type="button" className="btn btn--lime btn--sm" onClick={() => navigate('play')}>
                  Play a game
                </button>
              </div>
            ) : (
              <div className="game-table">
                {profile.games.slice(0, 6).map((game) => (
                  <div className="game-row" key={game.id}>
                    <span className={`result-pill result-pill--${game.result}`}>
                      {game.result === 'win' ? 'Win' : game.result === 'loss' ? 'Loss' : 'Draw'}
                    </span>
                    <div className="game-row__text">
                      <strong>vs {game.opponent}</strong>
                      <span>
                        {game.reason} · {game.moves} moves · {timeAgo(game.date)}
                      </span>
                    </div>
                    <div className="game-row__side">
                      <span className="game-row__tc">
                        <Clock size={13} /> {game.timeControl}
                      </span>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => openInReview(game.pgn)}
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card card--accent">
            <div className="card__head">
              <div>
                <span className="eyebrow">Daily goal</span>
                <h3>{dailyCount}/{profile.dailyGoal} activities today</h3>
              </div>
              <ProgressRing
                value={Math.min(100, (dailyCount / profile.dailyGoal) * 100)}
                size={48}
                stroke={5}
              >
                <Flame size={16} />
              </ProgressRing>
            </div>
            <p className="card__text">
              You are on a {profile.streak}-day streak. Keep it alive with one short session today.
            </p>
            <button type="button" className="btn btn--lime btn--full" onClick={() => navigate('puzzles')}>
              Solve a puzzle <ArrowRight size={15} />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
