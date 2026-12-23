let pendingPgn: string | null = null;

/** Hand a finished game from the Play page to the Analyze page. */
export function setPendingPgn(pgn: string): void {
  pendingPgn = pgn;
  try {
    sessionStorage.setItem('enpassant:pending-pgn', pgn);
  } catch {
    // sessionStorage can be blocked; the in-memory handoff still works.
  }
}

export function consumePendingPgn(): string | null {
  if (pendingPgn) {
    const value = pendingPgn;
    pendingPgn = null;
    return value;
  }
  try {
    const stored = sessionStorage.getItem('enpassant:pending-pgn');
    sessionStorage.removeItem('enpassant:pending-pgn');
    return stored;
  } catch {
    return null;
  }
}
