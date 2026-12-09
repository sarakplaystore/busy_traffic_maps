import type { ReactNode } from "react";
import { LEVEL_NAME, levelColor, type CongestionLevel } from "../lib/sim";

export function LevelPill({
  level,
  lang,
  compact = false,
}: {
  level: CongestionLevel;
  lang: "en" | "km";
  compact?: boolean;
}) {
  const color = levelColor(level);
  return (
    <span
      className={`level-pill${compact ? " compact" : ""}`}
      style={{ color, backgroundColor: `${color}1a`, borderColor: `${color}55` }}
    >
      <i style={{ background: color }} />
      {lang === "en" ? LEVEL_NAME[level].en : LEVEL_NAME[level].km}
    </span>
  );
}

export function Metric({
  label,
  value,
  unit,
  hint,
  icon,
  accent,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: string;
  icon?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        {icon}
        <span>{label}</span>
      </div>
      <div className="metric-value" style={accent ? { color: accent } : undefined}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {hint && <div className="metric-hint">{hint}</div>}
    </div>
  );
}

export function Gauge({
  value,
  level,
  label,
  sublabel,
}: {
  value: number;
  level: CongestionLevel;
  label: string;
  sublabel?: string;
}) {
  const pct = Math.min(1, Math.max(0, value));
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const color = levelColor(level);
  return (
    <div className="gauge">
      <svg viewBox="0 0 140 140" width="140" height="140" aria-hidden>
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(148,163,184,.14)" strokeWidth="10"
          strokeDasharray={`${arc} ${circumference}`} strokeLinecap="round" transform="rotate(135 70 70)" />
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${arc * pct} ${circumference}`}
          transform="rotate(135 70 70)"
          style={{ filter: `drop-shadow(0 0 8px ${color}66)`, transition: "stroke-dasharray .6s ease, stroke .4s" }}
        />
        <text x="70" y="65" textAnchor="middle" className="gauge-num">
          {Math.round(pct * 100)}
        </text>
        <text x="70" y="83" textAnchor="middle" className="gauge-unit">
          / 100
        </text>
      </svg>
      <div className="gauge-caption">
        <span style={{ color }}>{label}</span>
        {sublabel && <small>{sublabel}</small>}
      </div>
    </div>
  );
}

export function Trend({ value }: { value: number }) {
  const up = value > 0.015;
  const down = value < -0.015;
  const cls = up ? "up" : down ? "down" : "flat";
  return (
    <span className={`trend ${cls}`} title={`${(value * 100).toFixed(0)}% vs 30 min ago`}>
      {up ? "▲" : down ? "▼" : "▬"} {Math.abs(value * 100).toFixed(0)}%
    </span>
  );
}

export function SectionHead({
  title,
  action,
}: {
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
