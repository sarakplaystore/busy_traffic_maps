import { levelColor, type ForecastPoint } from "../lib/sim";

export function ForecastChart({
  points,
  nowIndex = 0,
  height = 96,
}: {
  points: ForecastPoint[];
  nowIndex?: number;
  height?: number;
}) {
  if (points.length === 0) return null;
  const w = 320;
  const h = height;
  const padX = 4;
  const padY = 10;
  const max = 1.2;
  const x = (i: number) => padX + (i / (points.length - 1)) * (w - padX * 2);
  const y = (u: number) => h - padY - (Math.min(u, max) / max) * (h - padY * 2);

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.utilization).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h - padY} L${x(0).toFixed(1)},${h - padY} Z`;
  const rainPts = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${(h - padY - p.rain * (h - padY * 2)).toFixed(1)}`).join(" ");

  return (
    <div className="fc-chart">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="fc-svg">
        <defs>
          <linearGradient id="fcFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0.34" />
            <stop offset="1" stopColor="#38bdf8" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.46, 0.68, 0.87].map((t) => (
          <line key={t} x1={padX} x2={w - padX} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,.14)" strokeDasharray="3 5" />
        ))}
        {rainPts && <path d={rainPts} fill="none" stroke="#22d3ee" strokeWidth="1.4" opacity="0.5" strokeDasharray="2 3" />}
        <path d={area} fill="url(#fcFill)" />
        <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinejoin="round" />
        {points.map((p, i) =>
          i % 3 === 0 ? (
            <circle key={i} cx={x(i)} cy={y(p.utilization)} r="2.6" fill={levelColor(p.level)} />
          ) : null,
        )}
        <line x1={x(nowIndex)} x2={x(nowIndex)} y1={padY - 4} y2={h - padY} stroke="#f8fafc" strokeWidth="1" opacity="0.45" />
      </svg>
      <div className="fc-axis">
        {points
          .filter((_, i) => i % 6 === 0)
          .map((p) => (
            <span key={p.offsetMin}>{p.hourLabel}</span>
          ))}
      </div>
    </div>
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
    .map((v, i) => `${i === 0 ? "M" : "L"}${((i / (values.length - 1)) * w).toFixed(1)},${(h - ((v - min) / span) * (h - 4) - 2).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={w} height={h} className="spark" aria-hidden>
      <path d={sheet} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
