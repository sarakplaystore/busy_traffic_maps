import type { ForecastHour } from "../lib/live";
import type { Lang } from "../types";

/**
 * Rain probability chart built only from the provider's hourly forecast.
 * Congestion is deliberately *not* projected here — there is no honest way to
 * forecast travel demand from a free data source.
 */
export function RainChart({
  hours,
  lang,
  height = 92,
}: {
  hours: ForecastHour[];
  lang: Lang;
  height?: number;
}) {
  if (hours.length < 2) return null;
  const w = 320;
  const h = height;
  const padX = 4;
  const padY = 10;
  const x = (i: number) => padX + (i / (hours.length - 1)) * (w - padX * 2);
  const y = (chance: number) => h - padY - chance * (h - padY * 2);
  const values = hours.map((p) => p.rainChance ?? 0);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(hours.length - 1).toFixed(1)},${h - padY} L${x(0).toFixed(1)},${h - padY} Z`;

  return (
    <div className="fc-chart">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="fc-svg" role="img"
        aria-label={lang === "en" ? "Rain probability, next hours" : "ប្រូបាបភ្លៀង ម៉ោងបន្ទាប់"}>
        <defs>
          <linearGradient id="rainFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0.4" />
            <stop offset="1" stopColor="#38bdf8" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1={padX} x2={w - padX} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,.14)" strokeDasharray="3 5" />
        ))}
        <path d={area} fill="url(#rainFill)" />
        <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinejoin="round" />
        {hours.map((p, i) => (p.rainChance ?? 0) >= 0.5 ? (
          <circle key={i} cx={x(i)} cy={y(p.rainChance ?? 0)} r="2.6" fill="#22d3ee" />
        ) : null)}
      </svg>
      <div className="fc-axis">
        {hours.filter((_, i) => i % 3 === 0).map((p, i) => (
          <span key={`${p.hourLabel}-${i}`}>{p.hourLabel}</span>
        ))}
      </div>
    </div>
  );
}

/** Rolling chart of measured network speed ratio this session. */
export function HistoryChart({
  values,
  height = 60,
}: {
  values: number[];
  height?: number;
}) {
  if (values.length < 2) return null;
  const w = 320;
  const h = height;
  const padX = 2;
  const padY = 6;
  const x = (i: number) => padX + (i / (values.length - 1)) * (w - padX * 2);
  const y = (v: number) => h - padY - v * (h - padY * 2);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="fc-svg history-svg" aria-hidden>
      {[0.85, 0.6, 0.4].map((t) => (
        <line key={t} x1={padX} x2={w - padX} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,.14)" strokeDasharray="3 5" />
      ))}
      <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function Sparkline({ values, color = "#38bdf8" }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const w = 88;
  const h = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const sheet = values
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${((i / (values.length - 1)) * w).toFixed(1)},${(
          h - ((v - min) / span) * (h - 4) - 2
        ).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg width={w} height={h} className="spark" aria-hidden>
      <path d={sheet} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
