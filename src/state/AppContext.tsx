import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AccountDetails,
  AccountSource,
  AnalysisSummary,
  GameReport,
  ImportedGame,
  MistakeItem,
  Opening,
  Page,
  Profile,
  Puzzle,
  SavedGame,
  Settings,
  SkillKey,
} from '../types';
import { daysBetween, playSound, todayKey, uid } from '../lib/chessUtils';

const STORAGE_KEY = 'enpassant:v1';
const LEGACY_STORAGE_KEY = 'chesspilot:v1';

function defaultProfile(): Profile {
  const today = todayKey();
  return {
    name: 'Player',
    rating: 1200,
    puzzleRating: 1200,
    xp: 0,
    streak: 0,
    lastActiveDate: '',
    dailyDate: today,
    dailyCount: 0,
    dailyGoal: 3,
    wins: 0,
    losses: 0,
    draws: 0,
    skills: {
      tactics: 55,
      endgame: 52,
      conversion: 50,
      resourcefulness: 54,
      time: 58,
      openings: 56,
    },
    solvedPuzzleIds: [],
    openingProgress: {},
    games: [],
    analyses: [],
    mistakes: [],
    activities: [],
    accounts: [],
    importedGames: [],
    settings: {
      boardTheme: 'green',
      accent: 'brass',
      theme: 'dark',
      sound: true,
      showEval: true,
      showHints: true,
      autoAnalyze: false,
    },
  };
}

function safeObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function safeArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((item) => item && typeof item === 'object') as T[]) : [];
}

function safeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Clean saved or cloud progress. Corrupt or partial data falls back safely instead of crashing a page. */
export function sanitizeProfile(rawValue: unknown): Profile {
  if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) return defaultProfile();
  const parsed = rawValue as Partial<Profile>;
    const base = defaultProfile();
    const skills = safeObject(parsed.skills);
    const settings = safeObject(parsed.settings);
    const cleanSkills = { ...base.skills };
    for (const key of Object.keys(cleanSkills) as SkillKey[]) {
      const value = skills[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        cleanSkills[key] = Math.max(0, Math.min(100, value));
      }
    }
    return {
      ...base,
      ...parsed,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 24) : base.name,
      rating: typeof parsed.rating === 'number' && Number.isFinite(parsed.rating) ? parsed.rating : base.rating,
      puzzleRating:
        typeof parsed.puzzleRating === 'number' && Number.isFinite(parsed.puzzleRating)
          ? parsed.puzzleRating
          : base.puzzleRating,
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      streak: typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? Math.max(0, parsed.streak) : 0,
      wins: typeof parsed.wins === 'number' && Number.isFinite(parsed.wins) ? parsed.wins : 0,
      losses: typeof parsed.losses === 'number' && Number.isFinite(parsed.losses) ? parsed.losses : 0,
      draws: typeof parsed.draws === 'number' && Number.isFinite(parsed.draws) ? parsed.draws : 0,
      dailyGoal:
        typeof parsed.dailyGoal === 'number' && Number.isFinite(parsed.dailyGoal) && parsed.dailyGoal > 0
          ? parsed.dailyGoal
          : base.dailyGoal,
      skills: cleanSkills,
      settings: {
        ...base.settings,
        ...settings,
        theme: settings.theme === 'light' ? 'light' : 'dark',
      } as Settings,
      solvedPuzzleIds: safeStringArray(parsed.solvedPuzzleIds),
      openingProgress: safeObject(parsed.openingProgress) as Record<string, number>,
      games: safeArray(parsed.games),
      analyses: safeArray(parsed.analyses),
      mistakes: safeArray(parsed.mistakes),
      activities: safeArray(parsed.activities),
      accounts: safeArray(parsed.accounts),
      importedGames: safeArray(parsed.importedGames),
    };
}

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaultProfile();
    return sanitizeProfile(JSON.parse(raw) as unknown);
  } catch {
    return defaultProfile();
  }
}

function readHash(): { page: Page; param: string } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pagePart, ...rest] = raw.split('/');
  const pages: Page[] = [
    'home',
    'account',
    'dashboard',
    'play',
    'analyze',
    'accounts',
    'puzzles',
    'train',
    'openings',
    'stats',
    'settings',
    'profile',
    'pricing',
    'privacy',
    'terms',
    'cookies',
    'refund',
  ];
  const page = (pages.includes(pagePart as Page) ? pagePart : 'home') as Page;
  return { page, param: decodeURIComponent(rest.join('/') || '') };
}

function addActivity(
  profile: Profile,
  kind: Profile['activities'][number]['kind'],
  title: string,
  detail: string,
  xp: number,
): Profile {
  const today = todayKey();
  let { streak, lastActiveDate, dailyDate, dailyCount } = profile;
  if (dailyDate !== today) {
    dailyCount = 0;
    dailyDate = today;
    if (lastActiveDate !== today) {
      streak = daysBetween(lastActiveDate, today) === 1 ? streak + 1 : 1;
      lastActiveDate = today;
    }
  } else if (!lastActiveDate) {
    streak = 1;
    lastActiveDate = today;
  }

  const activity = {
    id: uid('act'),
    date: new Date().toISOString(),
    kind,
    title,
    detail,
    xp,
  };

  return {
    ...profile,
    streak,
    lastActiveDate,
    dailyDate,
    dailyCount: dailyCount + 1,
    xp: profile.xp + xp,
    activities: [activity, ...profile.activities].slice(0, 80),
  };
}

interface AppContextValue {
  profile: Profile;
  page: Page;
  pageParam: string;
  navigate: (page: Page, param?: string) => void;
  recordPuzzle: (puzzle: Puzzle, firstTry: boolean, timeMs: number) => void;
  finishGame: (game: Omit<SavedGame, 'id' | 'date'>) => void;
  completeOpening: (opening: Opening, learnedMoves: number) => void;
  saveAnalysis: (report: GameReport, mistakes: MistakeItem[]) => void;
  setConnectedAccount: (source: AccountSource, username: string, details?: AccountDetails) => void;
  clearConnectedAccount: (source: AccountSource) => void;
  addImportedGames: (games: ImportedGame[]) => void;
  updateImportedGame: (
    id: string,
    patch: Partial<ImportedGame>,
    mistakes?: MistakeItem[],
  ) => void;
  recordDrill: (title: string, correct: boolean, skill?: SkillKey) => void;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  updateName: (name: string) => void;
  /** Replace the whole profile (used when a signed-in account has newer cloud progress). */
  replaceProfile: (raw: unknown) => boolean;
  resetProgress: () => void;
  exportData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [route, setRoute] = useState(readHash);
  const [storageVersion, setStorageVersion] = useState(0);

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // The app still works if storage is full or blocked.
    }
    setStorageVersion((v) => v + 1);
  }, [profile]);

  // Apply the chosen appearance to the whole document (dark is the default).
  useEffect(() => {
    const theme = profile.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f4efe2' : '#0a0f0d');
  }, [profile.settings.theme]);

  const navigate = useCallback((page: Page, param = '') => {
    const next = `#/${page}${param ? `/${encodeURIComponent(param)}` : ''}`;
    if (window.location.hash !== next) window.location.hash = next;
    else setRoute({ page, param });
    setRoute({ page, param });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const recordPuzzle = useCallback((puzzle: Puzzle, firstTry: boolean, timeMs: number) => {
    setProfile((current) => {
      const already = current.solvedPuzzleIds.includes(puzzle.id);
      const skillKey: SkillKey =
        puzzle.theme === 'endgame'
          ? 'endgame'
          : puzzle.theme === 'defense'
            ? 'resourcefulness'
            : 'tactics';
      const nextSkills = { ...current.skills };
      nextSkills[skillKey] = Math.min(100, nextSkills[skillKey] + (firstTry ? 1.3 : 0.7));
      if (firstTry && timeMs < 20000 && puzzle.theme !== 'endgame') {
        nextSkills.time = Math.min(100, nextSkills.time + 0.15);
      }
      const newPuzzleRating = Math.max(
        400,
        current.puzzleRating + (firstTry ? 14 : 7) + Math.round((puzzle.rating - current.puzzleRating) / 25),
      );
      const next: Profile = {
        ...current,
        skills: nextSkills,
        puzzleRating: newPuzzleRating,
        solvedPuzzleIds: already
          ? current.solvedPuzzleIds
          : [...current.solvedPuzzleIds, puzzle.id],
      };
      return addActivity(
        next,
        'puzzle',
        already ? `Practiced: ${puzzle.title}` : `Solved: ${puzzle.title}`,
        puzzle.theme === 'mate'
          ? 'Checkmate pattern'
          : puzzle.theme === 'tactics'
            ? 'Tactics puzzle'
            : puzzle.theme === 'endgame'
              ? 'Endgame puzzle'
              : 'Defense puzzle',
        already ? 4 : firstTry ? 12 : 8,
      );
    });
    if (profile.settings.sound) playSound('success');
  }, [profile.settings.sound]);

  const finishGame = useCallback((game: Omit<SavedGame, 'id' | 'date'>) => {
    setProfile((current) => {
      const nextSkills = { ...current.skills };
      let rating = current.rating;
      let wins = current.wins;
      let losses = current.losses;
      let draws = current.draws;

      if (game.result === 'win') {
        rating += 8;
        wins += 1;
        nextSkills.conversion = Math.min(100, nextSkills.conversion + 0.7);
      } else if (game.result === 'loss') {
        rating = Math.max(400, rating - 6);
        losses += 1;
        nextSkills.resourcefulness = Math.min(100, nextSkills.resourcefulness + 0.35);
      } else {
        rating += 2;
        draws += 1;
        nextSkills.resourcefulness = Math.min(100, nextSkills.resourcefulness + 0.25);
      }
      nextSkills.time = Math.min(100, nextSkills.time + 0.2);

      const saved: SavedGame = {
        ...game,
        id: uid('game'),
        date: new Date().toISOString(),
      };
      const next: Profile = {
        ...current,
        rating,
        wins,
        losses,
        draws,
        skills: nextSkills,
        games: [saved, ...current.games].slice(0, 40),
      };
      return addActivity(
        next,
        'game',
        `Game vs ${game.opponent}`,
        `${game.result === 'win' ? 'Win' : game.result === 'loss' ? 'Loss' : 'Draw'} · ${game.reason}`,
        16,
      );
    });
  }, []);

  const completeOpening = useCallback((opening: Opening, learnedMoves: number) => {
    setProfile((current) => {
      const previous = current.openingProgress[opening.id] ?? 0;
      if (learnedMoves <= previous) return current;
      const gained = Math.min(3, (learnedMoves - previous) * 0.45);
      const next: Profile = {
        ...current,
        openingProgress: { ...current.openingProgress, [opening.id]: learnedMoves },
        skills: {
          ...current.skills,
          openings: Math.min(100, current.skills.openings + gained),
        },
      };
      return addActivity(
        next,
        'opening',
        `Learned ${opening.name}`,
        `${opening.eco} · ${learnedMoves} plies`,
        18,
      );
    });
  }, []);

  const saveAnalysis = useCallback((report: GameReport, mistakes: MistakeItem[]) => {
    setProfile((current) => {
      const summary: AnalysisSummary = {
        id: report.id,
        date: report.date,
        white: report.white,
        black: report.black,
        result: report.result,
        opening: report.opening,
        whiteAccuracy: report.whiteAccuracy,
        blackAccuracy: report.blackAccuracy,
        moveCount: report.moves.length,
        blunders: report.counts.blunder.w + report.counts.blunder.b,
        mistakes: report.counts.mistake.w + report.counts.mistake.b,
        inaccuracies: report.counts.inaccuracy.w + report.counts.inaccuracy.b,
        bestMoves: report.counts.best.w + report.counts.best.b,
        pgn: report.pgn,
        evalGraph: report.evalGraph,
      };
      const fingerprint = new Set(mistakes.map((m) => `${m.fen}|${m.playedSan}`));
      const keptOld = current.mistakes.filter(
        (m) => !fingerprint.has(`${m.fen}|${m.playedSan}`),
      );
      const next: Profile = {
        ...current,
        analyses: [summary, ...current.analyses].slice(0, 30),
        mistakes: [...mistakes, ...keptOld].slice(0, 50),
      };
      return addActivity(
        next,
        'analysis',
        `Reviewed ${report.white} vs ${report.black}`,
        `${report.opening} · ${report.whiteAccuracy}% / ${report.blackAccuracy}% accuracy`,
        20,
      );
    });
  }, []);

  const setConnectedAccount = useCallback(
    (source: AccountSource, username: string, details?: AccountDetails) => {
      const clean = username.trim().slice(0, 40);
      if (!clean) return;
      setProfile((current) => {
        const existing = current.accounts.find((account) => account.source === source);
        const now = new Date().toISOString();
        const sameAccount = existing?.username.toLowerCase() === clean.toLowerCase();
        const nextAccount = {
          source,
          username: clean,
          connectedAt: sameAccount ? existing?.connectedAt ?? now : now,
          lastSyncedAt: now,
          ratings: details?.ratings ?? (sameAccount ? existing?.ratings : undefined),
          profileUrl: details?.profileUrl ?? (sameAccount ? existing?.profileUrl : undefined),
          title: details?.title ?? (sameAccount ? existing?.title : undefined),
          totalGames: details?.totalGames ?? (sameAccount ? existing?.totalGames : undefined),
        };
        return {
          ...current,
          accounts: [nextAccount, ...current.accounts.filter((account) => account.source !== source)],
        };
      });
    },
    [],
  );

  const clearConnectedAccount = useCallback((source: AccountSource) => {
    setProfile((current) => ({
      ...current,
      accounts: current.accounts.filter((account) => account.source !== source),
    }));
  }, []);

  const addImportedGames = useCallback((incoming: ImportedGame[]) => {
    if (!incoming.length) return;
    setProfile((current) => {
      const map = new Map(current.importedGames.map((game) => [game.id, game]));
      for (const game of incoming) {
        const old = map.get(game.id);
        if (old) {
          // Keep an existing review when the same game is imported again.
          map.set(game.id, {
            ...game,
            status: old.status,
            report: old.report,
            error: old.error,
          });
        } else {
          map.set(game.id, game);
        }
      }
      const merged = [...map.values()]
        .sort((a, b) => b.playedAt - a.playedAt)
        .slice(0, 500);
      return { ...current, importedGames: merged };
    });
  }, []);

  const updateImportedGame = useCallback(
    (id: string, patch: Partial<ImportedGame>, mistakes?: MistakeItem[]) => {
      setProfile((current) => {
        const games = current.importedGames.map((game) => {
          if (game.id !== id) return game;
          const next = { ...game, ...patch };
          if (patch.report) {
            // The PV lines are not shown in the review UI. Drop them to save browser storage.
            next.report = {
              ...patch.report,
              moves: patch.report.moves.map((move) => ({ ...move, pv: [] })),
            };
          }
          return next;
        });

        let nextMistakes = current.mistakes;
        if (mistakes?.length) {
          const added = mistakes.slice(0, 3);
          const keys = new Set(added.map((item) => `${item.fen}|${item.playedSan}`));
          nextMistakes = [
            ...added,
            ...current.mistakes.filter((item) => !keys.has(`${item.fen}|${item.playedSan}`)),
          ].slice(0, 60);
        }

        return { ...current, importedGames: games, mistakes: nextMistakes };
      });
    },
    [],
  );

  const recordDrill = useCallback((title: string, correct: boolean, skill?: SkillKey) => {
    if (!correct) return;
    setProfile((current) => {
      const nextSkills = { ...current.skills };
      if (skill) nextSkills[skill] = Math.min(100, nextSkills[skill] + 0.8);
      const next: Profile = { ...current, skills: nextSkills };
      return addActivity(next, 'training', title, 'Training drill completed', 10);
    });
  }, []);

  const setSetting = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setProfile((current) => ({
        ...current,
        settings: { ...current.settings, [key]: value },
      }));
    },
    [],
  );

  const updateName = useCallback((name: string) => {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    setProfile((current) => ({ ...current, name: clean }));
  }, []);

  const replaceProfile = useCallback((raw: unknown): boolean => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    setProfile(sanitizeProfile(raw));
    return true;
  }, []);

  const resetProgress = useCallback(() => {
    setProfile((current) => {
      const fresh = defaultProfile();
      fresh.name = current.name;
      fresh.settings = current.settings;
      return fresh;
    });
  }, []);

  const exportData = useCallback(() => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `en-passant-progress-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [profile]);

  const value = useMemo<AppContextValue>(
    () => ({
      profile,
      page: route.page,
      pageParam: route.param,
      navigate,
      recordPuzzle,
      finishGame,
      completeOpening,
      saveAnalysis,
      setConnectedAccount,
      clearConnectedAccount,
      addImportedGames,
      updateImportedGame,
      recordDrill,
      setSetting,
      updateName,
      replaceProfile,
      resetProgress,
      exportData,
    }),
    [
      profile,
      route,
      navigate,
      recordPuzzle,
      finishGame,
      completeOpening,
      saveAnalysis,
      setConnectedAccount,
      clearConnectedAccount,
      addImportedGames,
      updateImportedGame,
      recordDrill,
      setSetting,
      updateName,
      replaceProfile,
      resetProgress,
      exportData,
      storageVersion,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
