/**
 * GET /api/weather?points=lat,lng,label;lat,lng,label
 *
 * Real current conditions from Open-Meteo. This API needs no key, so weather
 * works out of the box; rain is used to explain slow segments and to flag
 * flood risk.
 */
import { fetchJson, json, q, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import type { WeatherHour, WeatherPoint, WeatherResponse } from "../shared/api-types.js";

interface Probe {
  lat: number;
  lng: number;
  label: string;
}

function parse(raw: string | undefined): Probe[] {
  if (!raw) return [];
  return raw
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const [lat, lng, label] = c.split(",");
      return { lat: Number(lat), lng: Number(lng), label: (label ?? "").trim() };
    })
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 40);
}

export function weatherLabel(code: number | null): string {
  if (code === null) return "Unknown";
  if (code === 0) return "Clear";
  if (code <= 3) return "Cloudy";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Heavy showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const probes = parse(q(req, "points"));
  const generatedAt = new Date().toISOString();

  const base: Omit<WeatherResponse, "detail" | "points" | "configured"> = {
    provider: "open-meteo",
    generatedAt,
    attribution: "Weather © Open-Meteo (CC-BY 4.0)",
  };

  if (probes.length === 0) {
    send(res, json({ ...base, configured: true, detail: "no probe points supplied", points: [] } as WeatherResponse, 400));
    return;
  }

  const lats = probes.map((p) => p.lat.toFixed(3)).join(",");
  const lngs = probes.map((p) => p.lng.toFixed(3)).join(",");
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,is_day` +
    `&hourly=precipitation,precipitation_probability,temperature_2m&forecast_hours=13` +
    `&timezone=Asia%2FPhnom_Penh`;

  const result = await fetchJson<
    | { current?: Record<string, unknown>; hourly?: Record<string, unknown> }
    | { current?: Record<string, unknown>; hourly?: Record<string, unknown> }[]
  >(url, {
    timeoutMs: 9000,
  });

  if (!result.ok) {
    send(
      res,
      json({ ...base, configured: true, detail: `provider error: ${result.error}`, points: [] } as WeatherResponse, 200, "s-maxage=60"),
    );
    return;
  }

  const rows = Array.isArray(result.data) ? result.data : [result.data];
  const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

  const hourlyFor = (hourly: Record<string, unknown> | undefined): WeatherHour[] => {
    const times = Array.isArray(hourly?.time) ? (hourly.time as unknown[]) : [];
    const precip = Array.isArray(hourly?.precipitation) ? (hourly.precipitation as unknown[]) : [];
    const chance = Array.isArray(hourly?.precipitation_probability)
      ? (hourly.precipitation_probability as unknown[])
      : [];
    const temps = Array.isArray(hourly?.temperature_2m) ? (hourly.temperature_2m as unknown[]) : [];
    return times.map((t, i) => {
      const label = typeof t === "string" ? t.slice(11, 16) : "--:--";
      return {
        time: typeof t === "string" ? t : "",
        hourLabel: label === "24:00" ? "00:00" : label,
        precipMm: num(precip[i]),
        precipChance: num(chance[i]),
        tempC: num(temps[i]),
      };
    });
  };

  const points: WeatherPoint[] = probes.map((p, i) => {
    const row = rows[i] as
      | { current?: Record<string, unknown>; hourly?: Record<string, unknown> }
      | undefined;
    const cur = row?.current ?? {};
    const code = num(cur.weather_code);
    return {
      id: `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`,
      name: p.label,
      lat: p.lat,
      lng: p.lng,
      tempC: num(cur.temperature_2m),
      feelsC: num(cur.apparent_temperature),
      precipitationMm: num(cur.precipitation),
      rainMm: num(cur.rain),
      weatherCode: code,
      weatherLabel: weatherLabel(code),
      windKmh: num(cur.wind_speed_10m),
      humidity: num(cur.relative_humidity_2m),
      isDay: cur.is_day === 1,
      observedAt: typeof cur.time === "string" ? cur.time : null,
      hourly: hourlyFor(row?.hourly),
    };
  });

  const payload: WeatherResponse = {
    ...base,
    configured: true,
    detail: `${points.length} stations queried`,
    points,
  };

  send(res, json(payload, 200, "s-maxage=300, stale-while-revalidate=600"));
}
