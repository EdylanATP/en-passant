/** Helpers that decide whether local or cloud progress is the copy to keep. */

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function looksLikeProfile(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  if (typeof value.name !== 'string') return false;
  return (
    typeof value.rating === 'number' ||
    isPlainRecord(value.skills) ||
    isPlainRecord(value.settings)
  );
}

function count(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** A small activity score. More practice, games and reviews means a higher score. */
export function profileActivityScore(value: unknown): number {
  if (!looksLikeProfile(value)) return -1;
  const profile = value as Record<string, unknown>;
  const openingProgress = isPlainRecord(profile.openingProgress)
    ? Object.values(profile.openingProgress).reduce<number>((sum, item) => sum + num(item), 0)
    : 0;
  const score =
    num(profile.xp) +
    count(profile.solvedPuzzleIds) * 4 +
    count(profile.games) * 8 +
    count(profile.analyses) * 10 +
    count(profile.importedGames) * 6 +
    count(profile.mistakes) * 2 +
    num(profile.wins) * 2 +
    openingProgress * 2;
  return Math.max(0, Math.round(score));
}

/**
 * Use the cloud copy only when it is a real profile with more activity than the
 * local copy. An empty account (or a tie) keeps and uploads the local progress.
 */
export function shouldAdoptCloudProfile(local: unknown, cloud: unknown): boolean {
  if (!looksLikeProfile(cloud)) return false;
  return profileActivityScore(cloud) > profileActivityScore(local);
}
