import { evalToPercent, formatWhiteEval } from '../lib/chessUtils';

interface EvalBarProps {
  white: number;
  mate?: number | null;
  orientation?: 'white' | 'black';
  label?: boolean;
}

export function EvalBar({ white, mate = null, orientation = 'white', label = true }: EvalBarProps) {
  const percent = evalToPercent(white, mate);
  const text = formatWhiteEval(white, mate);
  const whiteAhead = mate !== null ? mate > 0 : white >= 0;

  return (
    <div className={`evalbar ${orientation === 'black' ? 'evalbar--flip' : ''}`}>
      {label && (
        <span className={`evalbar__value ${whiteAhead ? 'evalbar__value--light' : ''}`}>{text}</span>
      )}
      <div
        className="evalbar__track"
        role="meter"
        aria-label="Engine evaluation"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
      >
        <div className="evalbar__white" style={{ height: `${percent}%` }} />
      </div>
    </div>
  );
}
