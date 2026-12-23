import type { CSSProperties } from 'react';
import type { MoveLabel } from '../types';
import { LABEL_META } from '../data/skills';

interface MoveBadgeProps {
  label: MoveLabel;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  pop?: boolean;
  className?: string;
}

/** Colourful move rating badge in the style of a game-review icon. */
export function MoveBadge({ label, size = 'md', pop = false, className = '' }: MoveBadgeProps) {
  const meta = LABEL_META[label];
  return (
    <span
      className={`move-badge move-badge--${label} move-badge--${size} ${pop ? 'move-badge--pop' : ''} ${className}`}
      style={
        {
          '--badge-color': meta.color,
          '--badge-bg': meta.bg,
        } as CSSProperties
      }
      title={meta.name}
      aria-label={meta.name}
    >
      <span className="move-badge__shine" aria-hidden="true" />
      {label === 'book' ? (
        <svg className="move-badge__book" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4 5.5c2.6-.7 5.2-.3 8 1.2 2.8-1.5 5.4-1.9 8-1.2v12.6c-2.6-.7-5.2-.3-8 1.2-2.8-1.5-5.4-1.9-8-1.2V5.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 6.7v12.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      ) : (
        <span className="move-badge__glyph">{meta.glyph}</span>
      )}
    </span>
  );
}
