export const REVIEW_QUOTA_KEY = 'enpassant:v1:review-usage';
export const FREE_REVIEWS_PER_DAY = 3;

export interface ReviewUsage {
  date: string;
  count: number;
}

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Read a stored usage blob. Anything malformed or from another day becomes a fresh count. */
export function parseReviewUsage(raw: string | null | undefined, today: string): ReviewUsage {
  if (!raw) return { date: today, count: 0 };
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== 'object') return { date: today, count: 0 };
    const record = data as { date?: unknown; count?: unknown };
    if (record.date !== today) return { date: today, count: 0 };
    const count = typeof record.count === 'number' && Number.isFinite(record.count) ? Math.floor(record.count) : 0;
    return { date: today, count: Math.max(0, count) };
  } catch {
    return { date: today, count: 0 };
  }
}

export function reviewsRemaining(usage: ReviewUsage, limit = FREE_REVIEWS_PER_DAY): number {
  return Math.max(0, limit - usage.count);
}

export function readReviewUsage(today = localDateKey()): ReviewUsage {
  try {
    return parseReviewUsage(localStorage.getItem(REVIEW_QUOTA_KEY), today);
  } catch {
    return { date: today, count: 0 };
  }
}

/** Record one completed review for today. Returns the new usage and whether it was allowed. */
export function consumeReview(
  limit = FREE_REVIEWS_PER_DAY,
  today = localDateKey(),
): { allowed: boolean; usage: ReviewUsage } {
  const current = readReviewUsage(today);
  if (current.count >= limit) return { allowed: false, usage: current };
  const next: ReviewUsage = { date: today, count: current.count + 1 };
  try {
    localStorage.setItem(REVIEW_QUOTA_KEY, JSON.stringify(next));
  } catch {
    // If storage is blocked the count cannot grow; the review still worked.
  }
  return { allowed: true, usage: next };
}
