export const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");

export const fmtPct = (n: number) => `${Math.round(n * 100)}%`;

export function fmtDelay(min: number): string {
  if (min <= 0) return "on time";
  if (min < 60) return `+${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `+${h}h ${m}m` : `+${h}h`;
}

export function fmtDuration(min: number): string {
  const total = Math.round(min);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const fmtKm = (km: number) => `${Math.round(km).toLocaleString("en-US")} km`;

/** short offset label: now, +15m, +1h 20m */
export function fmtOffset(min: number): string {
  if (min === 0) return "now";
  const sign = min > 0 ? "+" : "−";
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h && m) return `${sign}${h}h ${m}m`;
  if (h) return `${sign}${h}h`;
  return `${sign}${m}m`;
}
