import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Crown,
  Flame,
  Gamepad2,
  Puzzle,
  Settings as SettingsIcon,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { EmptyState, StatTile } from '../components/ui';
import { useApp } from '../state/AppContext';
import { formatPeriodEnd, useBilling } from '../state/BillingContext';
import { formatDate, timeAgo } from '../lib/chessUtils';

export function Profile() {
  const { profile, navigate } = useApp();
  const { isPro, entitlement } = useBilling();
  const renewDate = formatPeriodEnd(entitlement.currentPeriodEnd);
  const totalGames = profile.wins + profile.losses + profile.draws;
  const scoreRate = totalGames > 0 ? Math.round(((profile.wins + profile.draws * 0.5) / totalGames) * 100) : 0;
  const initials = profile.name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const puzzleTotal = profile.solvedPuzzleIds.length;
  const openingCount = Object.keys(profile.openingProgress).length;
  const avgAccuracy =
    profile.analyses.length > 0
      ? Math.round(
          profile.analyses.reduce((sum, item) => sum + (item.whiteAccuracy + item.blackAccuracy) / 2, 0) /
            profile.analyses.length,
        )
      : 0;
  const bestAccuracy = profile.analyses.reduce(
    (best, item) => Math.max(best, item.whiteAccuracy, item.blackAccuracy),
    0,
  );

  return (
    <div className="page-enter profile-page">
      <section className="profile-hero card">
        <div className="profile-hero__avatar" aria-hidden="true">
          {initials || 'P'}
        </div>
        <div className="profile-hero__text">
          <span className="eyebrow">Player profile</span>
          <h2>{profile.name}</h2>
          <div className="profile-hero__chips">
            <span className={`pill ${isPro ? 'pill--lime' : ''}`}>
              <Crown size={13} /> {isPro ? 'Pro member' : 'Free plan'}
            </span>
            <span className="pill">
              <Flame size={13} /> {profile.streak} day streak
            </span>
            <span className="pill">{profile.xp} XP</span>
          </div>
          <p>
            Your chess rating is <strong>{profile.rating}</strong> and your puzzle rating is{' '}
            <strong>{profile.puzzleRating}</strong>. They move with your games and puzzles on this
            device.
          </p>
        </div>
        <div className="profile-hero__actions">
          <button type="button" className="btn btn--lime" onClick={() => navigate('play')}>
            <Gamepad2 size={16} /> Play a game
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => navigate('settings')}>
            <SettingsIcon size={16} /> Edit profile
          </button>
        </div>
      </section>

      <div className="grid-4 profile-stats">
        <StatTile label="Chess rating" value={profile.rating} hint={`${totalGames} games finished`} icon={<TrendingUp size={17} />} />
        <StatTile label="Puzzle rating" value={profile.puzzleRating} hint={`${puzzleTotal} puzzles solved`} icon={<Puzzle size={17} />} />
        <StatTile label="Score rate" value={`${scoreRate}%`} hint={`${profile.wins}W · ${profile.draws}D · ${profile.losses}L`} icon={<Target size={17} />} />
        <StatTile label="Average accuracy" value={avgAccuracy ? `${avgAccuracy}%` : '—'} hint={bestAccuracy ? `Best game ${bestAccuracy}%` : 'Review a game to fill this in'} icon={<BarChart3 size={17} />} />
      </div>

      <div className="profile-grid">
        <section className="card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Recent games</span>
              <h3>Your sparring room record</h3>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('play')}>
              New game <ArrowRight size={14} />
            </button>
          </div>
          {profile.games.length === 0 ? (
            <EmptyState
              icon={<Gamepad2 size={22} />}
              title="No games yet"
              text="Play the computer to start your record. Finished games appear here and can be sent to game review."
              action={
                <button type="button" className="btn btn--lime btn--sm" onClick={() => navigate('play')}>
                  Play your first game
                </button>
              }
            />
          ) : (
            <ul className="profile-list">
              {profile.games.slice(0, 6).map((game) => (
                <li key={game.id} className="profile-list__row">
                  <span className={`result-dot result-dot--${game.result}`} aria-hidden="true" />
                  <div className="profile-list__main">
                    <strong>
                      {game.result === 'win' ? 'Win' : game.result === 'loss' ? 'Loss' : 'Draw'} vs {game.opponent}
                    </strong>
                    <span>
                      {formatDate(game.date)} · {game.moves} moves · {game.reason} · {game.timeControl}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Reviews</span>
              <h3>Latest game reports</h3>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('analyze')}>
              Review a game <ArrowRight size={14} />
            </button>
          </div>
          {profile.analyses.length === 0 ? (
            <EmptyState
              icon={<Sparkles size={22} />}
              title="No reviews yet"
              text="Paste a PGN or send a played game to review. You will get move grades, best-move arrows and a clear explanation for each move."
              action={
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('analyze')}>
                  Open game review
                </button>
              }
            />
          ) : (
            <ul className="profile-list">
              {profile.analyses.slice(0, 5).map((review) => (
                <li key={review.id} className="profile-list__row">
                  <div className="profile-list__main">
                    <strong>
                      {review.white} vs {review.black}
                    </strong>
                    <span>
                      {review.opening} · {review.whiteAccuracy}% / {review.blackAccuracy}% ·{' '}
                      {timeAgo(review.date)}
                    </span>
                  </div>
                  <span className="pill">{review.result}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Study</span>
              <h3>Opening lab progress</h3>
            </div>
            <BookOpen size={18} />
          </div>
          {openingCount === 0 ? (
            <EmptyState
              icon={<BookOpen size={22} />}
              title="No opening lines learned yet"
              text="Open the library, pick a starter line and replay it from memory. Learned lines show up here."
              action={
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('openings')}>
                  Browse openings
                </button>
              }
            />
          ) : (
            <ul className="profile-list">
              {Object.entries(profile.openingProgress)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([id, moves]) => (
                  <li key={id} className="profile-list__row">
                    <div className="profile-list__main">
                      <strong>{id.split('-').slice(0, 2).join(' ')}</strong>
                      <span>{moves} plies learned</span>
                    </div>
                    <span className="pill">{moves} plies</span>
                  </li>
                ))}
            </ul>
          )}
          <div className="profile-links">
            <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('stats')}>
              <TrendingUp size={16} /> Open full progress report
            </button>
            <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('pricing')}>
              <Crown size={16} /> Compare Free and Pro
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <div>
              <span className="eyebrow">Account</span>
              <h3>Plan and privacy</h3>
            </div>
            <Crown size={18} />
          </div>
          <p className="card__text">
            {isPro
              ? `You are an En Passant Pro member. Unlimited game reviews and deep review mode are active in this browser.${
                  renewDate
                    ? entitlement.cancelAtPeriodEnd
                      ? ` Your plan ends on ${renewDate}.`
                      : ` Your plan renews on ${renewDate}.`
                    : ''
                }`
              : 'You are on the Free plan. Your profile, games and reviews are stored in this browser only. Upgrade to Pro for unlimited game reviews and deeper analysis.'}
          </p>
          <div className="profile-links">
            <button type="button" className="btn btn--lime btn--full" onClick={() => navigate('pricing')}>
              <Crown size={16} /> {isPro ? 'Manage Pro subscription' : 'See Pro membership'}
            </button>
            <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate('privacy')}>
              Read the privacy policy
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
