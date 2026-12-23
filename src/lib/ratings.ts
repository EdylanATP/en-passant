import type { AccountRatings, ConnectedAccount } from '../types';
import type { TimeClassKey } from './insights';

export interface RatingEntry {
  key: keyof AccountRatings;
  label: string;
  value: number;
}

const RATING_LABELS: { key: keyof AccountRatings; label: string }[] = [
  { key: 'bullet', label: 'Bullet' },
  { key: 'blitz', label: 'Blitz' },
  { key: 'rapid', label: 'Rapid' },
  { key: 'classical', label: 'Classical' },
  { key: 'daily', label: 'Daily' },
  { key: 'puzzles', label: 'Puzzles' },
];

/** Ratings in a stable display order. Missing categories are dropped. */
export function ratingEntries(ratings?: AccountRatings): RatingEntry[] {
  if (!ratings) return [];
  return RATING_LABELS.map(({ key, label }) => ({ key, label, value: ratings[key] }))
    .filter((entry): entry is RatingEntry => typeof entry.value === 'number' && entry.value > 0);
}

export function sourceName(source: ConnectedAccount['source']): string {
  return source === 'lichess' ? 'Lichess' : 'Chess.com';
}

/** Pick the main rating to show for an account. Prefers the time control the player uses most. */
export function primaryRating(
  account: ConnectedAccount,
  preferred?: TimeClassKey | null,
): RatingEntry | null {
  const entries = ratingEntries(account.ratings).filter((entry) => entry.key !== 'puzzles');
  if (!entries.length) return null;
  const preferredKey = preferred && preferred !== 'other' ? preferred : null;
  const order: (keyof AccountRatings)[] = ['rapid', 'blitz', 'classical', 'daily', 'bullet'];
  const keys = preferredKey ? [preferredKey, ...order] : order;
  for (const key of keys) {
    const hit = entries.find((entry) => entry.key === key);
    if (hit) return hit;
  }
  return entries[0];
}

/** The connected account with the freshest rating data. */
export function mostRecentAccount(accounts: ConnectedAccount[]): ConnectedAccount | null {
  const withRatings = accounts.filter((account) => ratingEntries(account.ratings).length > 0);
  const pool = withRatings.length ? withRatings : accounts;
  if (!pool.length) return null;
  return [...pool].sort((a, b) =>
    (b.lastSyncedAt ?? b.connectedAt).localeCompare(a.lastSyncedAt ?? a.connectedAt),
  )[0];
}
