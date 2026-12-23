import type { EngineEval, EngineLine } from '../types';

type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

interface AnalyzeOptions {
  depth?: number;
  movetime?: number;
  multiPV?: number;
}

interface PlayOptions {
  skill?: number;
  elo?: number | null;
  movetime?: number;
}

interface AnalyzeResult extends EngineEval {
  lines: EngineLine[];
}

type StatusListener = (status: EngineStatus, detail?: string) => void;

/**
 * A small UCI wrapper around the Stockfish WASM worker.
 * Stockfish 19 lite runs fully in the browser, so analysis stays on this device.
 */
class ChessEngine {
  private worker: Worker | null = null;
  private status: EngineStatus = 'idle';
  private errorDetail = '';
  private listeners = new Set<StatusListener>();
  private startupHandler: ((line: string) => void) | null = null;
  private activeHandler: ((line: string) => void) | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readyPromise: Promise<void> | null = null;

  getStatus(): EngineStatus {
    return this.status;
  }

  getError(): string {
    return this.errorDetail;
  }

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setStatus(status: EngineStatus, detail = ''): void {
    this.status = status;
    this.errorDetail = detail;
    for (const listener of this.listeners) listener(status, detail);
  }

  private workerUrl(): string {
    const base = import.meta.env.BASE_URL || '/';
    return `${base}engine/stockfish.js`;
  }

  private async init(): Promise<void> {
    if (this.status === 'ready' && this.worker) return;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      this.setStatus('loading');
      try {
        const worker = new Worker(this.workerUrl());
        this.worker = worker;

        worker.onerror = (event) => {
          const message = event.message || 'The engine worker failed to load.';
          this.setStatus('error', message);
        };

        worker.onmessage = (event: MessageEvent) => {
          const raw = event.data;
          const line = typeof raw === 'string' ? raw : String((raw as { data?: unknown })?.data ?? raw);
          if (this.activeHandler) {
            this.activeHandler(line);
          } else if (this.startupHandler) {
            this.startupHandler(line);
          }
        };

        const waitFor = (token: string, timeoutMs = 25000): Promise<void> =>
          new Promise((resolve, reject) => {
            const timer = window.setTimeout(() => {
              reject(new Error(`Engine timed out while waiting for ${token}.`));
            }, timeoutMs);
            const previous = this.startupHandler;
            this.startupHandler = (line) => {
              if (previous) previous(line);
              if (line.trim() === token || line.includes(token)) {
                window.clearTimeout(timer);
                this.startupHandler = null;
                resolve();
              }
            };
          });

        const uciok = waitFor('uciok');
        worker.postMessage('uci');
        await uciok;

        const readyok = waitFor('readyok');
        worker.postMessage('isready');
        await readyok;

        worker.postMessage('setoption name Threads value 1');
        worker.postMessage('setoption name Hash value 16');
        this.setStatus('ready');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The engine could not start.';
        this.worker?.terminate();
        this.worker = null;
        this.setStatus('error', message);
        throw error;
      } finally {
        this.readyPromise = null;
      }
    })();

    return this.readyPromise;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async analyze(fen: string, options: AnalyzeOptions = {}): Promise<AnalyzeResult> {
    const { depth, movetime = 160, multiPV = 1 } = options;

    return this.enqueue(async () => {
      await this.init();
      const worker = this.worker;
      if (!worker) throw new Error('The engine is not available.');

      return new Promise<AnalyzeResult>((resolve, reject) => {
        const lines = new Map<number, EngineLine>();
        let bestMove: string | null = null;
        let settled = false;
        let lastDepth = 0;
        let lastScoreLine: EngineLine | null = null;
        const startedAt = Date.now();

        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          this.activeHandler = null;
          if (error) {
            reject(error);
            return;
          }
          const sorted = [...lines.values()].sort((a, b) => a.multipv - b.multipv);
          const first = sorted[0] ?? lastScoreLine;
          resolve({
            cp: first?.cp ?? null,
            mate: first?.mate ?? null,
            bestMove,
            pv: first?.pv ?? [],
            depth: first?.depth ?? lastDepth,
            lines: sorted,
          });
        };

        const timer = window.setTimeout(() => {
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          finish(new Error('Engine analysis timed out.'));
        }, Math.max(6000, movetime * 8));

        this.activeHandler = (rawLine) => {
          const line = rawLine.trim();
          if (line.startsWith('info') && line.includes(' pv ')) {
            const depthMatch = line.match(/\bdepth (\d+)\b/);
            const multipvMatch = line.match(/\bmultipv (\d+)\b/);
            const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)\b/);
            const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?(?: [a-h][1-8][a-h][1-8][qrbn]?)*)/);
            const parsedDepth = depthMatch ? Number(depthMatch[1]) : lastDepth;
            if (scoreMatch && pvMatch) {
              const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
              const cp = scoreMatch[1] === 'cp' ? Number(scoreMatch[2]) : null;
              const mate = scoreMatch[1] === 'mate' ? Number(scoreMatch[2]) : null;
              const entry: EngineLine = {
                multipv,
                depth: parsedDepth,
                cp,
                mate,
                pv: pvMatch[1].split(' '),
              };
              const current = lines.get(multipv);
              if (!current || parsedDepth >= current.depth) {
                lines.set(multipv, entry);
                lastScoreLine = entry;
                lastDepth = Math.max(lastDepth, parsedDepth);
              }
            }
          } else if (line.startsWith('bestmove')) {
            const parts = line.split(/\s+/);
            bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
            finish();
          }
        };

        worker.postMessage('setoption name UCI_LimitStrength value false');
        worker.postMessage('setoption name Skill Level value 20');
        worker.postMessage(`setoption name MultiPV value ${Math.max(1, multiPV)}`);
        worker.postMessage(`position fen ${fen}`);
        if (depth && depth > 0) {
          worker.postMessage(`go depth ${depth}`);
        } else {
          const wait = Math.max(40, movetime - (Date.now() - startedAt));
          worker.postMessage(`go movetime ${wait}`);
        }
      });
    });
  }

  /** Ask Stockfish for one move at a chosen strength. Used by Play vs Computer. */
  async bestMove(fen: string, options: PlayOptions = {}): Promise<string | null> {
    const { skill = 20, elo = null, movetime = 500 } = options;

    return this.enqueue(async () => {
      await this.init();
      const worker = this.worker;
      if (!worker) throw new Error('The engine is not available.');

      return new Promise<string | null>((resolve, reject) => {
        let settled = false;

        const finish = (value: string | null, error?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          this.activeHandler = null;
          if (error) reject(error);
          else resolve(value);
        };

        const timer = window.setTimeout(() => {
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          finish(null, new Error('The computer took too long to move.'));
        }, Math.max(6000, movetime * 8));

        this.activeHandler = (rawLine) => {
          const line = rawLine.trim();
          if (line.startsWith('bestmove')) {
            const parts = line.split(/\s+/);
            finish(parts[1] && parts[1] !== '(none)' ? parts[1] : null);
          }
        };

        worker.postMessage('setoption name MultiPV value 1');
        if (elo !== null) {
          worker.postMessage('setoption name UCI_LimitStrength value true');
          worker.postMessage(`setoption name UCI_Elo value ${elo}`);
        } else {
          worker.postMessage('setoption name UCI_LimitStrength value false');
        }
        worker.postMessage(`setoption name Skill Level value ${skill}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go movetime ${movetime}`);
      });
    });
  }
}

let singleton: ChessEngine | null = null;

export function getEngine(): ChessEngine {
  if (!singleton) singleton = new ChessEngine();
  return singleton;
}

export type { AnalyzeOptions, AnalyzeResult, EngineStatus, PlayOptions };
