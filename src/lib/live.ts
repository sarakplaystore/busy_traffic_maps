/**
 * Live data model for the map.
 *
 * Nothing here invents congestion. Every congestion value is derived from a
 * provider measurement returned by `/api/traffic`; roads, junctions and cities
 * without a measurement are `level 0` ("no data") and are drawn as unmeasured.
 * Weather, holidays and route distances come from `/api/weather`,
 * `/api/holidays` and `/api/route` (all real providers).
 */
import {
  HOTSPOTS,
  JUNCTIONS,
  PROVINCES,
  ROADS,
  type CongestionLevel,
  type Hotspot,
  type Junction,
  type Province,
  type Road,
} from "../data/geo";
import type {
  FlowLevel,
  Holiday,
  IncidentCategory,
  LiveIncident,
  RoutePathResponse,
  StatusResponse,
  TrafficResponse,
  TrafficSample,
  WeatherHour,
  WeatherPoint,
  WeatherResponse,
} from "../../shared/api-types";

export type Prose = { en: string; km: string };
export type { FlowLevel, CongestionLevel, Holiday, LiveIncident, IncidentCategory };

export const ICT_OFFSET_MS = 7 * 3_600_000;

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface Clock {
  /** "live" = the real current time; otherwise a replay of the last 24 h */
  mode: "live" | "history";
  epoch: number;
  ict: Date;
  hour: number;
  minute: number;
  hourLabel: string;
  dayLabel: string;
  dayKey: string;
  /** minutes before now (0 when live) */
  offsetMin: number;
}

/** Indochina Time clock used for every timestamp shown in the UI. */
export function getClock(epochNow = Date.now(), offsetMin = 0): Clock {
  const shown = epochNow - offsetMin * 60_000;
  const ict = new Date(shown + ICT_OFFSET_MS);
  const hour = ict.getUTCHours();
  const minute = ict.getUTCMinutes();
  return {
    mode: offsetMin === 0 ? "live" : "history",
    epoch: shown,
    ict,
    hour,
    minute,
    hourLabel: `${pad(hour)}:${pad(minute)}`,
    dayLabel: `${DAY_NAMES[ict.getUTCDay()]} ${ict.getUTCDate()} ${MONTH_NAMES[ict.getUTCMonth()]}`,
    dayKey: `${ict.getUTCFullYear()}-${pad(ict.getUTCMonth() + 1)}-${pad(ict.getUTCDate())}`,
    offsetMin,
  };
}

/** "34s ago", "3 min ago" — shown instead of fake freshness. */
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return "unknown";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "unknown";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 20) return "just now";
  if (s < 90) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  return `${Math.round(m / 60)}h ago`;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ------------------------------- levels ------------------------------- */

/** 0 means "no measurement" — never rendered as a congestion level. */
export type Level = CongestionLevel | 0;

export function levelFromRatio(ratio: number | null | undefined): Level {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return 0;
  if (ratio >= 0.85) return 1;
  if (ratio >= 0.6) return 2;
  if (ratio >= 0.4) return 3;
  return 4;
}

export const LEVEL_NAME: Record<Level, Prose> = {
  0: { en: "No data", km: "គ្មានទិន្នន័យ" },
  1: { en: "Free flow", km: "ស្រួល" },
  2: { en: "Slow", km: "យឺត" },
  3: { en: "Heavy", km: "ធ្ងន់" },
  4: { en: "Severe", km: "ធ្ងន់ធ្ងរ" },
};

export function levelColor(level: Level): string {
  switch (level) {
    case 1:
      return "#22c55e";
    case 2:
      return "#eab308";
    case 3:
      return "#f97316";
    case 4:
      return "#ef4444";
    default:
      return "#64748b";
  }
}

export function flowLabel(level: FlowLevel): string {
  switch (level) {
    case "free":
      return "Free flow";
    case "slow":
      return "Slow";
    case "heavy":
      return "Heavy";
    case "severe":
      return "Severe";
    default:
      return "Unmeasured";
  }
}

/* ------------------------------ probes ------------------------------ */

export interface Probe {
  id: string;
  nameEn: string;
  nameKm: string;
  city: string;
  center: [number, number]; // [lng, lat]
  kind: "hotspot" | "junction" | "corridor";
  roadId?: string;
  /** 1 = sampled first when the provider budget is limited */
  tier: 1 | 2 | 3;
  capacity?: number;
  bustle?: number;
}

/** How many probes the client asks the provider for (free tiers are finite). */
export const PROBE_BUDGET = 46;

const hot = (h: Hotspot): Probe => ({
  id: h.id,
  nameEn: h.nameEn,
  nameKm: h.nameKm,
  city: h.city,
  center: h.center,
  kind: "hotspot",
  tier: h.tier,
  capacity: h.capacity,
  bustle: h.bustle,
});

const junc = (j: Junction): Probe => ({
  id: j.id,
  nameEn: j.nameEn,
  nameKm: j.nameKm,
  city: j.city,
  center: j.center,
  kind: "junction",
  tier: 2,
  capacity: j.capacity,
  bustle: j.bustle,
});

const corridorProbes = (road: Road): Probe[] => {
  const step = Math.max(1, Math.floor((road.path.length - 1) / 3));
  const count = Math.floor((road.path.length - 1) / step) + 1;
  return Array.from({ length: count }, (_, i) => {
    const point = road.path[i * step];
    const km = Math.round((i * step * road.lengthKm) / Math.max(1, road.path.length - 1));
    return {
      id: `${road.id}-k${i}`,
      nameEn: `${road.code} km ${km}`,
      nameKm: `${road.code} គ.ម ${km}`,
      city: road.from,
      center: [point[0], point[1]] as [number, number],
      kind: "corridor" as const,
      roadId: road.id,
      tier: 3 as const,
    };
  });
};

/** Ordered by importance so the sampled prefix is the most useful one. */
const orderedProbes: Probe[] = [
  ...HOTSPOTS.filter((h) => h.tier === 1).map(hot),
  ...HOTSPOTS.filter((h) => h.tier === 2).map(hot),
  ...JUNCTIONS.map(junc),
  ...HOTSPOTS.filter((h) => h.tier === 3).map(hot),
  ...ROADS.flatMap(corridorProbes),
];

export const PROBES: Probe[] = orderedProbes.slice(0, PROBE_BUDGET);

export const PROBE_BY_ID = new Map(PROBES.map((p) => [p.id, p]));

/** stable wire order — the server echoes the id in the same order */
export function trafficQuery(): string {
  return PROBES.map(
    (p) => `${p.center[0].toFixed(5)},${p.center[1].toFixed(5)},${encodeURIComponent(p.id)}`,
  ).join(";");
}

export function weatherQuery(): string {
  return PROVINCES.slice(0, 25)
    .map((c) => `${c.center[1].toFixed(3)},${c.center[0].toFixed(3)},${encodeURIComponent(c.id)}`)
    .join(";");
}

/** Mean measured ratio per recorded provider response, for the sparkline. */
export function buildHistoryPoints(responses: TrafficResponse[]): HistoryPoint[] {
  return responses
    .map((res) => {
      const samples = res.samples.filter((x) => Number.isFinite(x.ratio));
      if (!samples.length) return null;
      return {
        t: Date.parse(res.generatedAt) || 0,
        ratio: samples.reduce((sum, x) => sum + x.ratio, 0) / samples.length,
        measured: samples.length,
      };
    })
    .filter((p): p is HistoryPoint => p !== null && p.t > 0);
}

/* ------------------------------ views ------------------------------ */

export interface ProbeView extends Probe {
  sample: TrafficSample | null;
  level: Level;
  weather: WeatherPoint | null;
}

export interface RoadSegmentView {
  points: [number, number][]; // [lat, lng]
  level: Level;
  ratio: number;
}

export interface RoadView {
  road: Road;
  probes: ProbeView[];
  measured: number;
  level: Level;
  avgRatio: number | null;
  avgSpeedKmh: number | null;
  freeFlowKmh: number | null;
  segments: RoadSegmentView[];
  slowPoints: { km: number; level: Level; ratio: number; name: string }[];
}

export interface CityView {
  id: string;
  nameEn: string;
  nameKm: string;
  center: [number, number];
  probes: ProbeView[];
  measured: number;
  level: Level;
  avgRatio: number | null;
  avgSpeedKmh: number | null;
  weather: WeatherPoint | null;
}

export interface NationalView {
  measured: number;
  budget: number;
  coverage: number;
  avgRatio: number | null;
  avgSpeedKmh: number | null;
  level: Level;
  congested: number;
  incidents: number;
  rainyCities: number;
  worstProbe: ProbeView | null;
  bestProbe: ProbeView | null;
  worstRoad: RoadView | null;
  source: string;
  realtime: boolean;
}

export interface HistoryPoint {
  t: number;
  /** mean speed ratio across measured probes */
  ratio: number;
  measured: number;
}

export interface ProviderInfo {
  id: string;
  name: string;
  configured: boolean;
  detail: string;
  docs?: string;
}

export interface SourceNote {
  id: string;
  label: string;
  detail: string;
  ok: boolean;
  docs?: string;
}

const PROVIDER_FALLBACK: ProviderInfo[] = [
  { id: "traffic", name: "Traffic flow", configured: false, detail: "checking providers…" },
  { id: "incidents", name: "Incidents", configured: false, detail: "checking providers…" },
  { id: "weather", name: "Weather", configured: false, detail: "checking providers…" },
  { id: "holidays", name: "Public holidays", configured: false, detail: "checking providers…" },
  { id: "routing", name: "Routing", configured: false, detail: "checking providers…" },
  { id: "basemap", name: "Basemap", configured: true, detail: "CARTO / OpenStreetMap" },
];

export interface LiveSnapshot {
  clock: Clock;
  generatedAt: string;
  now: number;
  traffic: TrafficResponse | null;
  weather: WeatherResponse | null;
  holidays: Holiday[];
  holidaysStatus: string | null;
  incidents: LiveIncident[];
  incidentsStatus: string | null;
  status: StatusResponse | null;
  providers: ProviderInfo[];
  route: RoutePathResponse["route"] | null;
  routeStatus: string | null;
  probes: Record<string, ProbeView>;
  roads: Record<string, RoadView>;
  cities: Record<string, CityView>;
  national: NationalView;
  history: HistoryPoint[];
  loading: boolean;
  errors: { source: string; message: string }[];
  lastUpdated: string | null;
  attribution: string[];
}

const EARTH_R = 6371;
export function distanceKm(a: [number, number], b: [number, number]): number {
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const la1 = (a[1] * Math.PI) / 180;
  const la2 = (b[1] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(x));
}

function nearestWeather(center: [number, number], points: WeatherPoint[]): WeatherPoint | null {
  let best: WeatherPoint | null = null;
  let bestD = Infinity;
  for (const w of points) {
    const d = distanceKm(center, [w.lng, w.lat]);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best && bestD < 90 ? best : null;
}

/** Splits a road into its measured stretches (nearest few path points per probe). */
function buildSegments(road: Road, views: ProbeView[]): RoadSegmentView[] {
  const segments: RoadSegmentView[] = [];
  const pointKm = road.lengthKm / Math.max(1, road.path.length - 1);
  const reach = Math.max(5, Math.min(18, Math.ceil(14 / Math.max(pointKm, 0.01))));
  for (const view of views) {
    if (view.sample === null) continue;
    let bestIdx = 0;
    let bestD = Infinity;
    road.path.forEach((pt, i) => {
      const d = distanceKm(pt, view.center);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    });
    const from = Math.max(0, bestIdx - reach);
    const to = Math.min(road.path.length - 1, bestIdx + reach);
    const points = road.path.slice(from, to + 1).map(([lng, lat]) => [lat, lng] as [number, number]);
    if (points.length < 2) continue;
    segments.push({ points, level: view.level, ratio: view.sample.ratio });
  }
  return segments;
}

export function buildSnapshot(input: {
  clock: Clock;
  traffic: TrafficResponse | null;
  weather: WeatherResponse | null;
  holidays: Holiday[];
  holidaysStatus: string | null;
  incidents: LiveIncident[];
  incidentsStatus: string | null;
  /** attribution line from the incidents feed (empty when unkeyed) */
  incidentsAttribution?: string | null;
  status: StatusResponse | null;
  route: RoutePathResponse["route"] | null;
  routeStatus: string | null;
  history: HistoryPoint[];
  loading: boolean;
  errors: { source: string; message: string }[];
}): LiveSnapshot {
  const weatherPoints = input.weather?.points ?? [];
  const samples = new Map<string, TrafficSample>();
  for (const sample of input.traffic?.samples ?? []) samples.set(sample.id, sample);

  const probeViews = PROBES.map<ProbeView>((probe) => {
    const sample = samples.get(probe.id) ?? null;
    return {
      ...probe,
      sample,
      level: sample ? levelFromRatio(sample.ratio) : 0,
      weather: nearestWeather(probe.center, weatherPoints),
    };
  });
  const probes: Record<string, ProbeView> = {};
  for (const view of probeViews) probes[view.id] = view;

  const roads: Record<string, RoadView> = {};
  for (const road of ROADS) {
    const roadProbes = probeViews.filter((p) => p.roadId === road.id);
    const measuredViews = roadProbes.filter((p) => p.sample !== null);
    const avgRatio = measuredViews.length
      ? measuredViews.reduce((s, p) => s + (p.sample?.ratio ?? 0), 0) / measuredViews.length
      : null;
    const avgSpeed = measuredViews.length
      ? measuredViews.reduce((s, p) => s + (p.sample?.speedKmh ?? 0), 0) / measuredViews.length
      : null;
    const freeFlow = measuredViews.length
      ? measuredViews.reduce((s, p) => s + (p.sample?.freeFlowKmh ?? 0), 0) / measuredViews.length
      : null;
    const pointKm = road.lengthKm / Math.max(1, road.path.length - 1);
    roads[road.id] = {
      road,
      probes: roadProbes,
      measured: measuredViews.length,
      level: levelFromRatio(avgRatio),
      avgRatio,
      avgSpeedKmh: avgSpeed === null ? null : Math.round(avgSpeed),
      freeFlowKmh: freeFlow === null ? null : Math.round(freeFlow),
      segments: buildSegments(road, measuredViews),
      slowPoints: measuredViews
        .filter((p) => (p.sample?.ratio ?? 1) < 0.7)
        .map((p) => {
          let bestIdx = 0;
          let bestD = Infinity;
          road.path.forEach((pt, i) => {
            const d = distanceKm(pt, p.center);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          });
          return {
            km: Math.round(bestIdx * pointKm),
            level: p.level,
            ratio: p.sample?.ratio ?? 0,
            name: p.nameEn,
          };
        }),
    };
  }

  const cities: Record<string, CityView> = {};
  for (const province of PROVINCES) {
    const cityProbes = probeViews.filter(
      (p) => p.kind !== "corridor" && distanceKm(p.center, province.center) <= 14,
    );
    const measured = cityProbes.filter((p) => p.sample !== null);
    const avgRatio = measured.length
      ? measured.reduce((s, p) => s + (p.sample?.ratio ?? 0), 0) / measured.length
      : null;
    const avgSpeed = measured.length
      ? measured.reduce((s, p) => s + (p.sample?.speedKmh ?? 0), 0) / measured.length
      : null;
    cities[province.id] = {
      id: province.id,
      nameEn: province.nameEn,
      nameKm: province.nameKm,
      center: province.center,
      probes: cityProbes,
      measured: measured.length,
      level: levelFromRatio(avgRatio),
      avgRatio,
      avgSpeedKmh: avgSpeed === null ? null : Math.round(avgSpeed),
      weather: nearestWeather(province.center, weatherPoints),
    };
  }

  const measuredViews = probeViews.filter((p) => p.sample !== null);
  const avgRatio = measuredViews.length
    ? measuredViews.reduce((s, p) => s + (p.sample?.ratio ?? 0), 0) / measuredViews.length
    : null;
  const avgSpeed = measuredViews.length
    ? measuredViews.reduce((s, p) => s + (p.sample?.speedKmh ?? 0), 0) / measuredViews.length
    : null;
  const sortedByRatio = [...measuredViews].sort(
    (a, b) => (a.sample?.ratio ?? 1) - (b.sample?.ratio ?? 1),
  );
  const measuredRoads = Object.values(roads).filter((r) => r.measured > 0);
  const worstRoad =
    [...measuredRoads].sort((a, b) => (a.avgRatio ?? 1) - (b.avgRatio ?? 1))[0] ?? null;

  const rainyCities = PROVINCES.filter((p) => {
    const w = nearestWeather(p.center, weatherPoints);
    return w && ((w.rainMm ?? 0) > 0.2 || (w.precipitationMm ?? 0) > 0.2);
  }).length;

  const national: NationalView = {
    measured: measuredViews.length,
    budget: PROBES.length,
    coverage: measuredViews.length / Math.max(1, PROBES.length),
    avgRatio,
    avgSpeedKmh: avgSpeed === null ? null : Math.round(avgSpeed),
    level: levelFromRatio(avgRatio),
    congested: measuredViews.filter((p) => (p.sample?.ratio ?? 1) < 0.7).length,
    incidents: input.incidents.length,
    rainyCities,
    worstProbe: sortedByRatio[0] ?? null,
    bestProbe: sortedByRatio[sortedByRatio.length - 1] ?? null,
    worstRoad,
    source: input.traffic?.provider ?? "none",
    realtime: Boolean(input.traffic?.configured && measuredViews.length > 0),
  };

  const attribution = [
    input.traffic?.attribution,
    input.incidentsAttribution ??
      (input.incidentsStatus ? "Incidents © TomTom" : null),
    "Live map © Waze",
    input.weather?.attribution,
    "Holidays © Nager.Date",
    "Routing © OSRM / OpenStreetMap contributors",
    "Basemap © OpenStreetMap contributors, CARTO",
  ].filter((x): x is string => Boolean(x));

  return {
    clock: input.clock,
    generatedAt: new Date().toISOString(),
    now: Date.now(),
    traffic: input.traffic,
    weather: input.weather,
    holidays: input.holidays,
    holidaysStatus: input.holidaysStatus,
    incidents: input.incidents,
    incidentsStatus: input.incidentsStatus,
    status: input.status,
    providers: input.status?.providers ?? PROVIDER_FALLBACK,
    route: input.route,
    routeStatus: input.routeStatus,
    probes,
    roads,
    cities,
    national,
    history: input.history,
    loading: input.loading,
    errors: input.errors,
    lastUpdated: input.traffic?.generatedAt ?? null,
    attribution,
  };
}

/** Provider status panel: one honest line per real data source. */
export function sourceNotes(snapshot: LiveSnapshot): SourceNote[] {
  const notes: SourceNote[] = snapshot.providers.map((p) => ({
    id: p.id,
    label: p.name,
    detail: p.detail,
    ok: p.configured,
    docs: p.docs,
  }));
  const traffic = snapshot.traffic;
  if (traffic && traffic.configured && snapshot.national.measured === 0) {
    const note = notes.find((n) => n.id === "traffic");
    if (note) note.detail = `${traffic.provider}: ${traffic.detail}`;
  }
  return notes;
}

/* ------------------------------ incidents ------------------------------ */

export const INCIDENT_META: Record<
  IncidentCategory,
  Prose & { color: string; glyph: string }
> = {
  jam: { en: "Jam", km: "កកកុញ", color: "#f97316", glyph: "≡" },
  accident: { en: "Accident", km: "គ្រោះថ្នាក់", color: "#ef4444", glyph: "!" },
  construction: { en: "Roadworks", km: "ការងារផ្លូវ", color: "#f59e0b", glyph: "⛏" },
  hazard: { en: "Hazard", km: "គ្រោះថ្នាក់", color: "#eab308", glyph: "▲" },
  weather: { en: "Weather", km: "អាកាសធាតុ", color: "#38bdf8", glyph: "☂" },
  closure: { en: "Closure", km: "បិទផ្លូវ", color: "#ef4444", glyph: "⊘" },
  congestion: { en: "Congestion", km: "កកកុញ", color: "#fb923c", glyph: "≡" },
  other: { en: "Other", km: "ផ្សេងៗ", color: "#94a3b8", glyph: "•" },
};

/* ------------------------------ forecast ------------------------------ */

export interface ForecastHour {
  hourLabel: string;
  /** rain probability 0–1 from the real hourly forecast (null if none) */
  rainChance: number | null;
  precipMm: number | null;
  tempC: number | null;
  dateKey: string;
}

/** Real hourly forecast for the city nearest to a probe/city. */
export function forecastFor(point: WeatherPoint | null): ForecastHour[] {
  if (!point?.hourly?.length) return [];
  return point.hourly.map((h: WeatherHour) => ({
    hourLabel: h.hourLabel,
    rainChance: h.precipChance === null ? null : h.precipChance / 100,
    precipMm: h.precipMm,
    tempC: h.tempC,
    dateKey: h.time.slice(0, 10),
  }));
}

/* ------------------------------ holidays ------------------------------ */

export interface HolidayRow {
  holiday: Holiday;
  daysAway: number;
  dateLabel: string;
}

export function upcomingHolidays(holidays: Holiday[], clock: Clock, limit = 6): HolidayRow[] {
  const today = Date.parse(`${clock.dayKey}T00:00:00Z`);
  return holidays
    .map((h) => {
      const t = Date.parse(`${h.date}T00:00:00Z`);
      return {
        holiday: h,
        daysAway: Math.round((t - today) / 86_400_000),
        dateLabel: `${h.date.slice(8)} ${MONTH_NAMES[Number(h.date.slice(5, 7)) - 1]}`,
      };
    })
    .filter((r) => r.daysAway >= 0)
    .sort((a, b) => a.daysAway - b.daysAway)
    .slice(0, limit);
}

/* ------------------------------ travel time ------------------------------ */

/**
 * Travel time at the *measured* speed of the corridor, with the router's
 * duration kept visible when available. No modelled factors.
 */
export function driveEstimate(input: {
  distanceKm: number;
  osrmMinutes: number | null;
  level: Level;
  avgRatio: number | null;
  freeFlowKmh: number | null;
}): { minutes: number | null; basis: "measured" | "router" | "none"; note: string } {
  const { distanceKm: km, osrmMinutes, avgRatio, freeFlowKmh } = input;
  if (km <= 0) return { minutes: null, basis: "none", note: "same place" };
  if (avgRatio !== null && freeFlowKmh && freeFlowKmh > 0) {
    const speed = Math.max(6, freeFlowKmh * avgRatio);
    return {
      minutes: Math.round((km / speed) * 60),
      basis: "measured",
      note: `at measured ${Math.round(speed)} km/h`,
    };
  }
  if (osrmMinutes !== null) {
    return { minutes: osrmMinutes, basis: "router", note: "OSRM free-flow estimate" };
  }
  return { minutes: null, basis: "none", note: "no traffic measurement on this corridor" };
}

/* ------------------------------ search ------------------------------ */

export type SearchHit =
  | { kind: "probe"; id: string; nameEn: string; nameKm: string; subtitle: string }
  | { kind: "road"; id: string; nameEn: string; nameKm: string; subtitle: string }
  | { kind: "city"; id: string; nameEn: string; nameKm: string; subtitle: string }
  | { kind: "incident"; id: string; nameEn: string; nameKm: string; subtitle: string };

const norm = (s: string) => s.toLowerCase().replace(/[\s·.,/()\-]+/g, " ").trim();

export function searchAll(query: string, snapshot: LiveSnapshot | null): SearchHit[] {
  const q = norm(query);
  if (q.length < 1) return [];
  const hits: SearchHit[] = [];

  for (const p of Object.values(snapshot?.probes ?? {})) {
    if (norm(`${p.nameEn} ${p.nameKm} ${p.city}`).includes(q)) {
      hits.push({
        kind: "probe",
        id: p.id,
        nameEn: p.nameEn,
        nameKm: p.nameKm,
        subtitle: `${p.city} · ${p.sample ? `${Math.round((p.sample.ratio ?? 0) * 100)}% measured` : "unmeasured"}`,
      });
    }
  }
  for (const road of ROADS) {
    if (norm(`${road.code} ${road.nameEn} ${road.nameKm} ${road.from} ${road.to}`).includes(q)) {
      hits.push({
        kind: "road",
        id: road.id,
        nameEn: `${road.code} · ${road.nameEn}`,
        nameKm: road.nameKm,
        subtitle: `National road · ${road.lengthKm} km`,
      });
    }
  }
  for (const province of PROVINCES) {
    if (norm(`${province.nameEn} ${province.nameKm}`).includes(q)) {
      hits.push({
        kind: "city",
        id: province.id,
        nameEn: province.nameEn,
        nameKm: province.nameKm,
        subtitle: "Province",
      });
    }
  }
  for (const incident of snapshot?.incidents ?? []) {
    if (norm(`${incident.title} ${incident.road} ${incident.from} ${incident.to}`).includes(q)) {
      hits.push({
        kind: "incident",
        id: incident.id,
        nameEn: incident.title,
        nameKm: incident.title,
        subtitle: `${INCIDENT_META[incident.category].en} · ${incident.road || "Cambodia"}`,
      });
    }
  }

  const seen = new Set<string>();
  return hits
    .filter((h) => {
      const key = `${h.kind}-${h.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 9);
}

/* ------------------------------ formats ------------------------------ */

export function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return `${Math.round(v * 100)}%`;
}

export function fmtKmh(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return `${Math.round(v)} km/h`;
}

export { PROVINCES, ROADS, HOTSPOTS, JUNCTIONS };
export type { Road, Province, Hotspot, Junction };
