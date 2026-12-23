import { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  Crown,
  Info,
  LockKeyhole,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { GameReview } from '../components/GameReview';
import { Toggle } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useBilling } from '../state/BillingContext';
import { analyzeGame, inspectPgn, type AnalysisOutput } from '../lib/analysis';
import { consumePendingPgn } from '../lib/handoff';
import {
  FREE_REVIEWS_PER_DAY,
  consumeReview,
  readReviewUsage,
  reviewsRemaining,
  type ReviewUsage,
} from '../lib/reviewQuota';
import { SAMPLE_GAMES } from '../data/sampleGames';
import type { GameReport } from '../types';

export function Analyze() {
  const { profile, saveAnalysis, navigate } = useApp();
  const { isPro, loading: billingLoading } = useBilling();
  const [quota, setQuota] = useState<ReviewUsage>(() => readReviewUsage());
  const [deep, setDeep] = useState(false);
  const remaining = isPro ? FREE_REVIEWS_PER_DAY : reviewsRemaining(quota);
  const limitReached = !isPro && !billingLoading && remaining <= 0;
  const deepActive = isPro && deep;
  const [pgnText, setPgnText] = useState(() => consumePendingPgn() ?? '');
  const [report, setReport] = useState<GameReport | null>(null);
  const [showEditor, setShowEditor] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const runRef = useRef(0);

  const preview = useMemo(() => {
    if (!pgnText.trim()) return null;
    try {
      return { ok: true as const, info: inspectPgn(pgnText) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid PGN.' };
    }
  }, [pgnText]);

  const runAnalysis = async (text: string) => {
    const pgn = text.trim();
    if (!pgn) {
      setError('Paste a PGN first, or choose one of the sample games below.');
      return;
    }
    if (!isPro && reviewsRemaining(readReviewUsage()) <= 0) {
      setQuota(readReviewUsage());
      setShowEditor(true);
      return;
    }
    const runId = runRef.current + 1;
    runRef.current = runId;
    setError('');
    setAnalyzing(true);
    setProgress({ done: 0, total: 0 });
    try {
      const output: AnalysisOutput = await analyzeGame(pgn, {
        movetime: deepActive ? 420 : 140,
        onProgress: (next) => {
          if (runRef.current === runId) setProgress(next);
        },
      });
      if (runRef.current !== runId) return;
      setReport(output.report);
      setShowEditor(false);
      saveAnalysis(output.report, output.mistakes);
      if (!isPro) {
        const consumed = consumeReview();
        setQuota(consumed.usage);
      }
    } catch (err) {
      if (runRef.current !== runId) return;
      setError(err instanceof Error ? err.message : 'The review could not be completed.');
      setShowEditor(true);
    } finally {
      if (runRef.current === runId) setAnalyzing(false);
    }
  };

  const analyzeSample = (samplePgn: string) => {
    setPgnText(samplePgn);
    void runAnalysis(samplePgn);
  };

  const useLastGame = () => {
    if (profile.games[0]) {
      setPgnText(profile.games[0].pgn);
      setError('');
    }
  };

  if (report && !showEditor) {
    return (
      <div className="page-enter">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Game review</span>
            <h2>
              {report.white} <span className="vs">vs</span> {report.black}
            </h2>
            <p>
              {report.opening} · {report.result} · {Math.ceil(report.moves.length / 2)} moves
            </p>
          </div>
          <div className="heading-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setShowEditor(true)}>
              <RefreshCw size={16} />
              Analyze another game
            </button>
          </div>
        </div>
        <GameReview
          report={report}
          showMistakeButton
          onRetryMistakes={() => navigate('train', 'retry')}
        />
      </div>
    );
  }

  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Game review</span>
          <h2>See every mistake. Fix it next game.</h2>
          <p>
            Paste a PGN and Stockfish will grade every move, show the best move, and build drills
            from your errors.
          </p>
        </div>
        {report && (
          <div className="heading-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setShowEditor(false)}>
              <ChevronLeft size={16} />
              Back to last review
            </button>
          </div>
        )}
      </div>

      {analyzing && (
        <div className="card analyze-progress">
          <div className="analyze-progress__top">
            <div>
              <strong>Stockfish is reviewing your game…</strong>
              <span>
                {progress.total > 0
                  ? `Position ${progress.done} of ${progress.total}`
                  : 'Starting the engine…'}
              </span>
            </div>
            <span className="analyze-progress__pct">
              {progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%
            </span>
          </div>
          <div className="bar">
            <div
              className="bar__fill"
              style={{
                width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 6}%`,
              }}
            />
          </div>
          <p>Keep this tab open. A full review usually takes 5–20 seconds.</p>
        </div>
      )}

      <div className="analyze-grid">
        <section className="card analyze-editor">
          <div className="card__head">
            <div>
              <span className="eyebrow">Import a game</span>
              <h3>Paste your PGN</h3>
            </div>
            {profile.games.length > 0 && (
              <button type="button" className="text-btn" onClick={useLastGame}>
                Use my last played game
              </button>
            )}
          </div>
          <textarea
            className="pgn-input"
            value={pgnText}
            onChange={(event) => {
              setPgnText(event.target.value);
              setError('');
            }}
            placeholder={`[Event "My game"]\n[White "You"]\n[Black "Opponent"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 ...`}
            spellCheck={false}
            rows={10}
            aria-label="PGN game score"
          />
          {preview && !analyzing && (
            <div className={`pgn-preview ${preview.ok ? '' : 'pgn-preview--error'}`}>
              {preview.ok ? (
                <>
                  <Sparkles size={15} />
                  <span>
                    <strong>
                      {preview.info.white} vs {preview.info.black}
                    </strong>{' '}
                    · {preview.info.moves} {preview.info.moves === 1 ? 'move' : 'moves'} ·{' '}
                    {preview.info.opening} · {preview.info.result}
                  </span>
                </>
              ) : (
                <>
                  <Info size={15} />
                  <span>{preview.error}</span>
                </>
              )}
            </div>
          )}
          {error && (
            <div className="alert alert--error">
              <div>
                <strong>Review failed.</strong>
                <span>{error}</span>
              </div>
            </div>
          )}
          <div className="analyze-plan">
            <div className="analyze-plan__quota">
              {isPro ? (
                <span className="pill pill--lime">
                  <Crown size={12} /> Pro · unlimited reviews
                </span>
              ) : (
                <span className={`pill ${remaining <= 0 ? 'pill--warn' : ''}`}>
                  {billingLoading ? 'Checking plan…' : `${remaining} of ${FREE_REVIEWS_PER_DAY} free reviews left today`}
                </span>
              )}
              <span className="analyze-plan__quota-note">
                {deepActive
                  ? 'Deep review: longer Stockfish search on every move.'
                  : 'Standard review: fast Stockfish search on every move.'}
              </span>
            </div>
            {isPro ? (
              <div className="deep-toggle">
                <div>
                  <strong>Deep review</strong>
                  <span>Longer search on every position. Takes about three times longer.</span>
                </div>
                <Toggle checked={deep} onChange={setDeep} label="Deep review mode" />
              </div>
            ) : (
              <div className="deep-toggle deep-toggle--locked">
                <div>
                  <strong>
                    <LockKeyhole size={13} /> Deep review
                  </strong>
                  <span>Deeper Stockfish search. Part of Pro membership.</span>
                </div>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('pricing')}>
                  <Crown size={14} /> Go Pro
                </button>
              </div>
            )}
          </div>
          {limitReached && (
            <div className="alert alert--info analyze-limit">
              <Crown size={18} />
              <div>
                <strong>Daily free reviews used.</strong>
                <span>
                  You have used all {FREE_REVIEWS_PER_DAY} free reviews today. They reset at midnight, or
                  Pro gives you unlimited reviews and deep review mode.
                </span>
              </div>
              <button type="button" className="btn btn--lime btn--sm" onClick={() => navigate('pricing')}>
                See Pro
              </button>
            </div>
          )}
          <div className="analyze-editor__actions">
            <button
              type="button"
              className="btn btn--lime btn--lg"
              onClick={() => void runAnalysis(pgnText)}
              disabled={analyzing || limitReached}
            >
              {analyzing ? <span className="spinner spinner--dark" /> : <Play size={17} fill="currentColor" />}
              {analyzing ? 'Reviewing…' : 'Analyze game'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setPgnText('');
                setError('');
              }}
              disabled={analyzing || !pgnText}
            >
              Clear
            </button>
          </div>
        </section>

        <aside className="stack gap-16">
          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">Sample games</span>
                <h3>Not sure what to paste?</h3>
              </div>
            </div>
            <div className="sample-list">
              {SAMPLE_GAMES.map((sample) => (
                <div className="sample-card" key={sample.id}>
                  <div>
                    <strong>{sample.title}</strong>
                    <span>{sample.subtitle}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => analyzeSample(sample.pgn)}
                    disabled={analyzing || limitReached}
                  >
                    <BarChart3 size={14} />
                    Analyze
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <div>
                <span className="eyebrow">What you get</span>
                <h3>Inside every review</h3>
              </div>
            </div>
            <ul className="feature-list">
              <li>
                <span className="feature-list__icon">
                  <Target size={16} />
                </span>
                <div>
                  <strong>Nine move ratings</strong>
                  <p>Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake and Blunder.</p>
                </div>
              </li>
              <li>
                <span className="feature-list__icon">
                  <Sparkles size={16} />
                </span>
                <div>
                  <strong>Best-move arrows</strong>
                  <p>See the move you played and the move Stockfish wanted, side by side.</p>
                </div>
              </li>
              <li>
                <span className="feature-list__icon">
                  <TrendingUp size={16} />
                </span>
                <div>
                  <strong>Animated review</strong>
                  <p>Auto-play the game, watch the pieces slide and jump to each key moment.</p>
                </div>
              </li>
              <li>
                <span className="feature-list__icon">
                  <Info size={16} />
                </span>
                <div>
                  <strong>Connected accounts</strong>
                  <p>Import your Lichess or Chess.com games, then review them all in one place.</p>
                </div>
              </li>
            </ul>
            <button
              type="button"
              className="btn btn--ghost btn--full"
              onClick={() => navigate('accounts')}
              style={{ marginTop: 14 }}
            >
              Connect Lichess or Chess.com
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
