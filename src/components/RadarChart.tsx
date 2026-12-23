import type { SkillKey } from '../types';
import { SKILLS } from '../data/skills';

interface RadarChartProps {
  skills: Record<SkillKey, number>;
  peer?: number;
  size?: number;
}

export function RadarChart({ skills, peer = 60, size = 320 }: RadarChartProps) {
  const center = 160;
  const radius = 98;
  const count = SKILLS.length;

  const point = (index: number, value: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
    const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
    return { x: center + Math.cos(angle) * r, y: center + Math.sin(angle) * r };
  };

  const userPoints = SKILLS.map((skill, i) => point(i, skills[skill.key]));
  const peerPoints = SKILLS.map((_, i) => point(i, peer));
  const polygon = (points: { x: number; y: number }[]) =>
    points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const rings = [25, 50, 75, 100];

  return (
    <svg
      className="radar"
      viewBox="0 0 320 320"
      width={size}
      height={size}
      role="img"
      aria-label="Skill radar chart compared with players near your rating"
    >
      <defs>
        <linearGradient id="radarUser" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d7b36a" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#7fc7a4" stopOpacity="0.16" />
        </linearGradient>
      </defs>
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={polygon(SKILLS.map((_, i) => point(i, ring)))}
          fill="none"
          stroke="rgba(255,255,255,.08)"
          strokeWidth="1"
        />
      ))}
      {SKILLS.map((skill, i) => {
        const outer = point(i, 100);
        return (
          <line
            key={skill.key}
            x1={center}
            y1={center}
            x2={outer.x}
            y2={outer.y}
            stroke="rgba(255,255,255,.08)"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={polygon(peerPoints)}
        fill="rgba(141,152,174,.08)"
        stroke="rgba(141,152,174,.5)"
        strokeWidth="1.4"
        strokeDasharray="4 4"
      />
      <polygon
        points={polygon(userPoints)}
        fill="url(#radarUser)"
        stroke="var(--accent, #d7b36a)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {userPoints.map((p, i) => (
        <circle key={SKILLS[i].key} cx={p.x} cy={p.y} r="4" fill="var(--accent, #d7b36a)" stroke="#0c1210" strokeWidth="2" />
      ))}
      {SKILLS.map((skill, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const x = center + Math.cos(angle) * (radius + 28);
        const y = center + Math.sin(angle) * (radius + 26);
        const anchor = Math.abs(Math.cos(angle)) < 0.25 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
        return (
          <g key={skill.key}>
            <text x={x} y={y - 2} textAnchor={anchor} className="radar__label">
              {skill.short}
            </text>
            <text x={x} y={y + 12} textAnchor={anchor} className="radar__value">
              {Math.round(skills[skill.key])}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
