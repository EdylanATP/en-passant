import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Download, X } from 'lucide-react';
import { getEngine } from '../lib/engine';
import type { EngineStatus } from '../lib/engine';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className={`modal ${wide ? 'modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal__head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}

export function EngineBadge() {
  const [status, setStatus] = useState<EngineStatus>(() => getEngine().getStatus());

  useEffect(() => {
    return getEngine().subscribe((next) => setStatus(next));
  }, []);

  const text =
    status === 'ready'
      ? 'Engine ready'
      : status === 'loading'
        ? 'Loading engine'
        : status === 'error'
          ? 'Engine offline'
          : 'Engine idle';

  return (
    <span className={`engine-badge engine-badge--${status}`} title="Stockfish runs in your browser">
      <span className="engine-badge__dot" />
      {text}
    </span>
  );
}

export function ProgressRing({
  value,
  size = 64,
  stroke = 6,
  color = 'var(--accent, #d7b36a)',
  track = 'rgba(255,255,255,.09)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, value)) / 100);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .5s ease' }}
        />
      </svg>
      <div className="ring__content">{children}</div>
    </div>
  );
}

function normalizeEval(value: number): number {
  if (value >= 9000) return 1;
  if (value <= -9000) return -1;
  return Math.tanh(value / 420);
}

export function EvalGraph({
  values,
  height = 150,
  selectedIndex,
  onSelect,
  minimal = false,
  color = 'var(--accent, #d7b36a)',
  markers = [],
}: {
  values: number[];
  height?: number;
  selectedIndex?: number;
  onSelect?: (index: number) => void;
  minimal?: boolean;
  color?: string;
  markers?: { index: number; color: string }[];
}) {
  const width = 720;
  const svgRef = useRef<SVGSVGElement>(null);
  const pad = minimal ? 4 : 14;
  const safeValues = values.length ? values : [0];
  const points = useMemo(() => {
    const step = safeValues.length > 1 ? (width - pad * 2) / (safeValues.length - 1) : 0;
    return safeValues.map((value, index) => {
      const normalized = normalizeEval(value);
      return {
        x: pad + index * step,
        y: height / 2 - normalized * (height / 2 - pad),
      };
    });
  }, [safeValues, height, pad]);

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - pad} L ${points[0].x.toFixed(1)} ${height - pad} Z`;

  const handleClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!onSelect || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relative = (event.clientX - rect.left) / rect.width;
    const step = safeValues.length > 1 ? 1 / (safeValues.length - 1) : 1;
    const index = Math.max(0, Math.min(safeValues.length - 1, Math.round(relative / step)));
    onSelect(index);
  };

  return (
    <svg
      ref={svgRef}
      className={`eval-graph ${onSelect ? 'eval-graph--clickable' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{ height }}
      onClick={handleClick}
      role={onSelect ? 'img' : undefined}
      aria-label={onSelect ? 'Evaluation graph. Click to jump to a move.' : 'Evaluation trend'}
    >
      <defs>
        <linearGradient id="evalArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {!minimal && (
        <line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke="rgba(255,255,255,.12)" strokeDasharray="4 5" />
      )}
      <path d={areaPath} fill="url(#evalArea)" />
      <path d={linePath} fill="none" stroke={color} strokeWidth={minimal ? 2.5 : 2.2} strokeLinejoin="round" strokeLinecap="round" />
      {!minimal &&
        markers.map((marker) => {
          const point = points[marker.index];
          if (!point) return null;
          const active = selectedIndex === marker.index;
          return (
            <circle
              key={`${marker.index}-${marker.color}`}
              cx={point.x}
              cy={point.y}
              r={active ? 5.5 : 4}
              fill={marker.color}
              stroke="#0b0f19"
              strokeWidth="1.6"
            />
          );
        })}
      {!minimal && selectedIndex !== undefined && points[selectedIndex] && (
        <>
          <line
            x1={points[selectedIndex].x}
            y1={pad}
            x2={points[selectedIndex].x}
            y2={height - pad}
            stroke="rgba(255,255,255,.32)"
            strokeWidth="1.2"
          />
          <circle cx={points[selectedIndex].x} cy={points[selectedIndex].y} r="5" fill={color} stroke="#0b0f19" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

export function StatTile({
  label,
  value,
  hint,
  icon,
  accent = 'var(--accent, #d7b36a)',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="stat-tile">
      <div className="stat-tile__top">
        <span className="stat-tile__label">{label}</span>
        {icon && (
          <span className="stat-tile__icon" style={{ color: accent, background: `${accent}1c` }}>
            {icon}
          </span>
        )}
      </div>
      <div className="stat-tile__value">{value}</div>
      {hint && <div className="stat-tile__hint">{hint}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'toggle--on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__thumb" />
    </button>
  );
}

export function StepBadge({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <span className={`step-badge ${done ? 'step-badge--done' : ''}`}>
      {done && <Check size={12} />}
      {children}
    </span>
  );
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(
    () => window.matchMedia('(display-mode: standalone)').matches,
  );

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') setPromptEvent(null);
    return choice.outcome;
  };

  return { install, installed, canPrompt: Boolean(promptEvent) };
}

export function InstallIcon() {
  return <Download size={16} />;
}
