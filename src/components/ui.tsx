import type { ReactNode } from "react";
import { LEVEL_NAME, levelColor, type Level } from "../lib/live";

export function LevelPill({
  level,
  lang,
  compact = false,
}: {
  level: Level;
  lang: "en" | "km";
  compact?: boolean;
}) {
  const color = levelColor(level);
  const unknown = level === 0;
  return (
    <span
      className={`level-pill${compact ? " compact" : ""}${unknown ? " unknown" : ""}`}
      style={{ color, backgroundColor: `${color}1a`, borderColor: `${color}55` }}
    >
      <i style={{ background: color }} />
      {lang === "en" ? LEVEL_NAME[level].en : LEVEL_NAME[level].km}
    </span>
  );
}

export function LoadBar({
  value,
  level,
  width = "100%",
}: {
  value: number | null;
  level: Level;
  width?: string;
}) {
  return (
    <span className="bar-track" style={{ width }}>
      <i
        style={{
          width: value === null ? "0%" : `${Math.min(100, Math.max(2, value * 100))}%`,
          background: levelColor(level),
        }}
      />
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
  value: number | null;
  level: Level;
  label: string;
  sublabel?: string;
}) {
  const pct = value === null ? 0 : Math.min(1, Math.max(0, value));
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const color = levelColor(level);
  return (
    <div className={`gauge${value === null ? " empty" : ""}`}>
      <svg viewBox="0 0 140 140" width="140" height="140" aria-hidden>
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke="rgba(148,163,184,.14)"
          strokeWidth="10"
          strokeDasharray={`${arc} ${circumference}`}
          strokeLinecap="round"
          transform="rotate(135 70 70)"
        />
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
        {value === null ? (
          <text x="70" y="76" textAnchor="middle" className="gauge-none">
            no data
          </text>
        ) : (
          <>
            <text x="70" y="65" textAnchor="middle" className="gauge-num">
              {Math.round(pct * 100)}
            </text>
            <text x="70" y="83" textAnchor="middle" className="gauge-unit">
              % speed
            </text>
          </>
        )}
      </svg>
      <div className="gauge-caption">
        <span style={{ color }}>{label}</span>
        {sublabel && <small>{sublabel}</small>}
      </div>
    </div>
  );
}

export function Trend({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  if (value === null) {
    return (
      <span className="trend flat" title="not enough measurements this session">
        — no history
      </span>
    );
  }
  const up = value > 0.015;
  const down = value < -0.015;
  const cls = up ? "up" : down ? "down" : "flat";
  return (
    <span className={`trend ${cls}`} title={`${(value * 100).toFixed(0)}% vs previous measurement`}>
      {up ? "▲" : down ? "▼" : "▬"} {Math.abs(value * 100).toFixed(0)}%{suffix}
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
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function SourceLine({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "warn" | "ok";
}) {
  return <p className={`source-line ${tone}`}>{children}</p>;
}
