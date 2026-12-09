import {
  HOTSPOTS,
  JUNCTIONS,
  ROADS,
  PROVINCES,
  EVENTS,
  type CongestionLevel,
  type Road,
  type RoadPoint,
} from "../data/geo";

/* ------------------------------------------------------------------ *
 *  Cambodia Traffic Monitor — deterministic traffic model
 *  Every value is a pure function of (clock, area) so the map is
 *  stable while you look at it and identical on reload. Swap the
 *  demand functions for a live feed later without touching the UI.
 * ------------------------------------------------------------------ */

export const ICT_OFFSET_MS = 7 * 3_600_000;

export type Profile = "city" | "tourist" | "border" | "corridor";

export interface Clock {
  epoch: number;
  offsetMin: number;
  ict: Date;
  hour: number;
  hourFrac: number;
  minute: number;
  dayKey: string;
  isWeekend: boolean;
  hourLabel: string;
  dayLabel: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getClock(offsetMin = 0, epochNow = Date.now()): Clock {
  const epoch = epochNow + offsetMin * 60_000;
  const ict = new Date(epoch + ICT_OFFSET_MS);
  const hour = ict.getUTCHours();
  const minute = ict.getUTCMinutes();
  const hourFrac = hour + minute / 60;
  const dayKey = `${ict.getUTCFullYear()}-${pad(ict.getUTCMonth() + 1)}-${pad(ict.getUTCDate())}`;
  const dow = ict.getUTCDay();
  return {
    epoch,
    offsetMin,
    ict,
    hour,
    hourFrac,
    minute,
    dayKey,
    isWeekend: dow === 0 || dow === 6,
    hourLabel: `${pad(hour)}:${pad(minute)}`,
    dayLabel: `${DAY_NAMES[dow]} ${ict.getUTCDate()} ${MONTH_NAMES[ict.getUTCMonth()]}`,
  };
}

export function shiftedClock(clock: Clock, minutes: number): Clock {
  return getClock(clock.offsetMin + minutes, clock.epoch - clock.offsetMin * 60_000);
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ---------------------------- randomness ---------------------------- */

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rand01(...parts: (string | number)[]): number {
  return hashString(parts.join("|")) / 4_294_967_295;
}

function rand(lo: number, hi: number, ...parts: (string | number)[]): number {
  return lo + rand01(...parts) * (hi - lo);
}

/* --------------------------- weather --------------------------- */

/** Monsoon rain: one seeded storm window per city per day. */
export function rainAt(clock: Clock, city: string): number {
  const month = clock.ict.getUTCMonth();
  const wet = month >= 4 && month <= 9;
  const rainsToday = rand01(city, clock.dayKey, "storm") < (wet ? 0.78 : 0.14);
  if (!rainsToday) return 0;
  const center = rand(12.5, 19.5, city, clock.dayKey, "center");
  const width = rand(1.1, 2.6, city, clock.dayKey, "width");
  const g = Math.exp(-((clock.hourFrac - center) ** 2) / (2 * width ** 2));
  const peak = rand(0.35, 1, city, clock.dayKey, "peak") * (wet ? 1 : 0.55);
  return clamp(g * peak, 0, 1);
}

export function rainLabel(intensity: number): string {
  if (intensity < 0.08) return "Dry";
  if (intensity < 0.35) return "Drizzle";
  if (intensity < 0.65) return "Showers";
  return "Heavy rain";
}

/* --------------------------- demand curve --------------------------- */

function dailyLoad(h: number, weekend: boolean, profile: Profile): number {
  const morning = Math.exp(-((h - (weekend ? 8.7 : 7.5)) ** 2) / (2 * 1.05 ** 2));
  const lunch = Math.exp(-((h - 12.3) ** 2) / (2 * 1.1 ** 2));
  const evening = Math.exp(
    -((h - (weekend ? 18.4 : 17.6)) ** 2) / (2 * (weekend ? 1.8 : 1.3) ** 2),
  );
  const night = Math.exp(-((h - 20.8) ** 2) / (2 * 1.55 ** 2));
  const early = h < 5 ? 0.5 : 1;

  if (profile === "border") {
    return clamp((0.16 + morning * 0.6 + lunch * 0.45 + evening * 0.32) * early, 0.05, 1.05);
  }
  if (profile === "tourist") {
    return clamp(
      (0.13 + morning * (weekend ? 0.36 : 0.55) + lunch * 0.42 + evening * (weekend ? 0.86 : 0.84) + night * 0.4) *
        early,
      0.05,
      1.08,
    );
  }
  if (profile === "corridor") {
    return clamp(
      (0.14 + morning * 0.62 + lunch * 0.34 + evening * 0.86 + night * 0.14) * early,
      0.05,
      1.05,
    );
  }
  return clamp((0.2 + morning * 0.72 + lunch * 0.42 + evening * 0.94 + night * 0.18) * early, 0.05, 1.08);
}

/** Cambodian holiday travel windows (2026 season rules). */
function holidayFactor(clock: Clock, profile: Profile): number {
  const m = clock.ict.getUTCMonth() + 1;
  const d = clock.ict.getUTCDate();
  const holiday =
    (m === 4 && d >= 12 && d <= 18) ||
    (m === 9 && d >= 22 && d <= 26) ||
    (m === 10 && d >= 6 && d <= 12) ||
    (m === 11 && d >= 20 && d <= 26) ||
    (m === 5 && d >= 12 && d <= 16) ||
    (m === 11 && d >= 7 && d <= 11) ||
    (m === 1 && d <= 2) ||
    (m === 12 && d >= 22);
  if (!holiday) return 1;
  if (profile === "corridor" || profile === "border") return 1.22;
  if (profile === "tourist") return 1.18;
  return 0.86;
}

/** High tourist season lift (Nov–Mar) for temple towns and the coast. */
function seasonFactor(clock: Clock, profile: Profile): number {
  const m = clock.ict.getUTCMonth() + 1;
  const high = m >= 11 || m <= 3;
  if (profile === "tourist") return high ? 1.12 : 0.92;
  if (profile === "corridor") return high ? 1.04 : 0.98;
  return 1;
}

/* ----------------------------- areas ----------------------------- */

export interface SimArea {
  id: string;
  nameEn: string;
  nameKm: string;
  city: string;
  cityKm: string;
  center: [number, number];
  kind: "hotspot" | "junction";
  profile: Profile;
  capacity: number;
  bustle: number;
  keywords: string[];
  tier: number;
}

const cityKm = (city: string) => PROVINCES.find((p) => p.nameEn === city)?.nameKm ?? city;

const BORDER_IDS = new Set(["j-bavet", "j-poipet", "j-chamyeam", "j-veun", "j-neak", "j-kohkong"]);
const TOURIST_CITIES = new Set(["Siem Reap", "Preah Sihanouk", "Kampot", "Kep"]);

function profileFor(city: string, id: string): Profile {
  if (BORDER_IDS.has(id)) return "border";
  if (TOURIST_CITIES.has(city)) return "tourist";
  return "city";
}

export const AREAS: SimArea[] = [
  ...HOTSPOTS.map<SimArea>((h) => ({
    id: h.id,
    nameEn: h.nameEn,
    nameKm: h.nameKm,
    city: h.city,
    cityKm: h.cityKm,
    center: h.center,
    kind: "hotspot",
    profile: profileFor(h.city, h.id),
    capacity: h.capacity,
    bustle: h.bustle,
    keywords: [h.nameEn, h.nameKm, h.city, ...h.keywords],
    tier: h.tier,
  })),
  ...JUNCTIONS.map<SimArea>((j) => ({
    id: j.id,
    nameEn: j.nameEn,
    nameKm: j.nameKm,
    city: j.city,
    cityKm: cityKm(j.city),
    center: j.center,
    kind: "junction",
    profile: profileFor(j.city, j.id),
    capacity: j.capacity,
    bustle: j.bustle,
    keywords: [j.nameEn, j.nameKm, j.city, ...j.roads],
    tier: 2,
  })),
];

export interface CityDef {
  id: string;
  nameEn: string;
  nameKm: string;
  center: [number, number];
  capacity: number;
  bustle: number;
  profile: Profile;
}

export const CITIES: CityDef[] = PROVINCES.map((p) => {
  const locals = AREAS.filter((a) => a.city === p.nameEn);
  const weight = p.nameEn === "Phnom Penh" ? 1.35 : p.nameEn === "Kandal" ? 1.05 : p.remote ? 0.55 : 0.82;
  return {
    id: p.id,
    nameEn: p.nameEn,
    nameKm: p.nameKm,
    center: p.center,
    capacity: locals.length ? locals.reduce((s, a) => s + a.capacity, 0) / locals.length : 2600 * weight,
    bustle: locals.length ? Math.max(...locals.map((a) => a.bustle)) : weight,
    profile: profileFor(p.nameEn, p.id),
  };
});

/* ----------------------------- state ----------------------------- */

export interface AreaState {
  id: string;
  level: CongestionLevel;
  utilization: number;
  speed: number;
  freeFlow: number;
  delayPer10: number;
  trend: number;
  rain: number;
  vehicles: number;
  note: string;
}

export function levelFromUtil(u: number): CongestionLevel {
  if (u < 0.46) return 1;
  if (u < 0.68) return 2;
  if (u < 0.9) return 3;
  return 4;
}

export function levelColor(level: CongestionLevel): string {
  return ["#22c55e", "#22c55e", "#eab308", "#f97316", "#ef4444"][level] ?? "#22c55e";
}

export const LEVEL_NAME: Record<CongestionLevel, { en: string; km: string }> = {
  1: { en: "Light", km: "ស្រាល" },
  2: { en: "Moderate", km: "មធ្យម" },
  3: { en: "Heavy", km: "ធ្ងន់" },
  4: { en: "Severe", km: "ធ្ងន់ធ្ងរ" },
};

function eventFactor(clock: Clock, city: string): number {
  return EVENTS.filter(
    (e) => e.date === clock.dayKey && (e.city === "Nationwide" || e.city === city),
  ).reduce((f, e) => f * e.demand, 1);
}

function baseUtil(area: SimArea, clock: Clock): number {
  const rain = rainAt(clock, area.city);
  const demand = dailyLoad(clock.hourFrac, clock.isWeekend, area.profile);
  const local = rand(0.9, 1.1, area.id, clock.dayKey);
  const wiggle = rand(0.97, 1.03, area.id, Math.floor(clock.epoch / 120_000));
  const u =
    demand *
    area.bustle *
    0.92 *
    local *
    wiggle *
    (0.62 + area.capacity / 24000) *
    seasonFactor(clock, area.profile) *
    holidayFactor(clock, area.profile) *
    eventFactor(clock, area.city) *
    (1 + rain * 0.32);
  return clamp(u, 0.04, 1.24);
}

export function areaState(area: SimArea, clock: Clock): AreaState {
  const u = baseUtil(area, clock);
  const past = baseUtil(area, shiftedClock(clock, -30));
  const rain = rainAt(clock, area.city);
  const freeFlow = area.kind === "junction" ? 38 : 42;
  const slow = clamp(1 - 0.98 * Math.max(0, (u - 0.28) / 0.82), 0.09, 1);
  const speed = Math.max(5, freeFlow * slow);
  const delayPer10 = Math.max(0, (10 / speed - 10 / freeFlow) * 60);
  const vehicles = Math.round((u * area.capacity) / 4);
  let note = "flowing";
  if (u > 1.02) note = "bumper-to-bumper";
  else if (u > 0.87) note = "queue building";
  else if (u > 0.68) note = "slow moving";
  else if (rain > 0.4) note = "wet roads";
  return {
    id: area.id,
    level: levelFromUtil(u),
    utilization: u,
    speed: Math.round(speed),
    freeFlow,
    delayPer10: Math.round(delayPer10),
    trend: u - past,
    rain,
    vehicles,
    note,
  };
}

/* ----------------------------- roads ----------------------------- */

export interface RoadSegment {
  path: [number, number][];
  level: CongestionLevel;
  u: number;
}

export interface RoadState {
  id: string;
  code: string;
  nameEn: string;
  nameKm: string;
  from: string;
  to: string;
  lengthKm: number;
  lanes: number;
  level: CongestionLevel;
  utilization: number;
  speed: number;
  freeFlow: number;
  delayMin: number;
  segments: RoadSegment[];
  slowSpots: { km: number; level: CongestionLevel; label: string }[];
  rain: number;
}

const ROAD_VOLUME: Record<string, number> = {
  nh1: 1.08,
  nh2: 0.72,
  nh3: 0.8,
  nh4: 1.16,
  nh5: 1.06,
  nh6: 0.88,
  nh7: 0.74,
  nh11: 0.58,
  nh48: 0.6,
};

const TOWN_ANCHORS: [string, number, number][] = [
  ["Phnom Penh", 11.5564, 104.9282],
  ["Siem Reap", 13.3611, 103.8606],
  ["Preah Sihanouk", 10.6253, 103.5234],
  ["Battambang", 13.0957, 103.2029],
  ["Kampot", 10.6104, 104.1819],
  ["Banteay Meanchey", 13.6542, 102.9517],
  ["Svay Rieng", 11.0752, 106.4621],
  ["Kratie", 12.4881, 106.0238],
  ["Stung Treng", 13.5254, 105.9741],
  ["Kampong Cham", 11.9934, 105.4654],
  ["Prey Veng", 11.4868, 105.3253],
  ["Kampong Thom", 12.7111, 104.8887],
  ["Kampong Chhnang", 12.25, 104.6667],
  ["Koh Kong", 11.615, 103.0083],
];

function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const la1 = (a[1] * Math.PI) / 180;
  const la2 = (b[1] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function roadUtilAt(road: Road, point: RoadPoint, clock: Clock, segIndex: number): number {
  const volume = ROAD_VOLUME[road.id] ?? 0.8;
  const anchor = TOWN_ANCHORS[segIndex % TOWN_ANCHORS.length];
  const rain = rainAt(clock, anchor[0]);
  const demand = dailyLoad(clock.hourFrac, clock.isWeekend, "corridor");
  const lanesFactor = road.lanes === 4 ? 1.16 : 0.92;
  let near = 0;
  for (const [, lat, lng] of TOWN_ANCHORS) {
    const d = distanceKm(point, [lng, lat]);
    if (d < 30) near = Math.max(near, (1 - d / 30) * 0.2);
  }
  const noise = 0.92 + 0.16 * rand01(road.id, segIndex, Math.floor(clock.epoch / 600_000));
  const u =
    (demand * 0.72 + 0.06) *
    volume *
    lanesFactor *
    (1 + near) *
    noise *
    holidayFactor(clock, "corridor") *
    seasonFactor(clock, "corridor") *
    (1 + rain * 0.3);
  return clamp(u, 0.05, 1.25);
}

/** Route-level load without evaluating the full road geometry. */
export function dailyCorridorLoad(clock: Clock, roadId: string, fourLane: boolean): number {
  const demand = dailyLoad(clock.hourFrac, clock.isWeekend, "corridor");
  const rain = rainAt(clock, "Phnom Penh");
  const volume = ROAD_VOLUME[roadId] ?? 0.8;
  const lanesFactor = fourLane ? 1.16 : 0.92;
  return clamp(
    (demand * 0.92 + 0.1) *
      volume *
      lanesFactor *
      holidayFactor(clock, "corridor") *
      seasonFactor(clock, "corridor") *
      (1 + rain * 0.3),
    0.05,
    1.25,
  );
}

export function travelMinutes(km: number, load: number, freeFlowKmh: number): number {
  const slow = clamp(1 - 0.42 * Math.max(0, (load - 0.3) / 0.75), 0.68, 1);
  return (km / (freeFlowKmh * slow)) * 60;
}

export function roadState(road: Road, clock: Clock): RoadState {
  const utilPerPoint = road.path.map((point, i) => roadUtilAt(road, point, clock, i));
  const smoothed = utilPerPoint.map((u, i) => {
    const prev = utilPerPoint[Math.max(0, i - 1)];
    const next = utilPerPoint[Math.min(utilPerPoint.length - 1, i + 1)];
    return (prev + u * 2 + next) / 4;
  });

  const segments: RoadSegment[] = [];
  let run: RoadPoint[] = [road.path[0]];
  let runLevel = levelFromUtil(smoothed[0]);
  for (let i = 1; i < road.path.length; i++) {
    const level = levelFromUtil((smoothed[i] + smoothed[i - 1]) / 2);
    if (level !== runLevel) {
      run.push(road.path[i]);
      segments.push({ path: run, level: runLevel, u: smoothed[i - 1] });
      run = [road.path[i]];
      runLevel = level;
    } else {
      run.push(road.path[i]);
    }
  }
  segments.push({ path: run, level: runLevel, u: smoothed[smoothed.length - 1] });

  const avg = smoothed.reduce((s, u) => s + u, 0) / smoothed.length;
  const freeFlow = road.lanes === 4 ? 88 : 68;
  const speed = Math.max(18, freeFlow * clamp(1 - 0.5 * Math.max(0, (avg - 0.32) / 0.72), 0.52, 1));
  const delayMin = Math.round(travelMinutes(road.lengthKm, avg, freeFlow) - (road.lengthKm / freeFlow) * 60);

  const pointKm = road.lengthKm / Math.max(1, road.path.length - 1);
  const slowSpots = smoothed
    .map((u, i) => ({ u, i }))
    .filter((s) => s.u > 0.66)
    .sort((a, b) => b.u - a.u)
    .slice(0, 3)
    .sort((a, b) => a.i - b.i)
    .map((s) => ({
      km: Math.round(s.i * pointKm),
      level: levelFromUtil(s.u),
      label: `km ${Math.round(s.i * pointKm)}`,
    }));

  const rain = TOWN_ANCHORS.reduce((max, [city]) => Math.max(max, rainAt(clock, city)), 0);

  return {
    id: road.id,
    code: road.code,
    nameEn: road.nameEn,
    nameKm: road.nameKm,
    from: road.from,
    to: road.to,
    lengthKm: road.lengthKm,
    lanes: road.lanes,
    level: levelFromUtil(avg),
    utilization: avg,
    speed: Math.round(speed),
    freeFlow,
    delayMin,
    segments,
    slowSpots,
    rain,
  };
}

/* --------------------------- incidents --------------------------- */

export type IncidentType = "construction" | "flood" | "crash" | "breakdown" | "checkpoint" | "procession";

export interface Incident {
  id: string;
  type: IncidentType;
  titleEn: string;
  titleKm: string;
  areaId: string;
  areaName: string;
  road: string;
  center: [number, number];
  severity: 1 | 2 | 3;
  delayMin: number;
  started: string;
  planned: boolean;
}

const INCIDENT_TEMPLATES: Record<IncidentType, { en: string[]; km: string[]; sev: (1 | 2 | 3)[] }> = {
  construction: {
    en: ["Lane widening works", "Bridge deck repair", "Drainage works", "Resurfacing crews"],
    km: ["ការពង្រីកផ្លូវ", "ការជួសជុលស្ពាន", "ការដំឡើងលូ", "ក្រុមការងាររៀបចំផ្ទៃផ្លូវ"],
    sev: [1, 2, 2],
  },
  flood: {
    en: ["Flooded underpass", "Surface flooding", "Standing water on lanes"],
    km: ["ទឹកជំនន់ក្រោមស្ពាន", "ទឹកជំនន់លើផ្ទៃផ្លូវ", "ទឹកកក់នៅលើផ្លូវ"],
    sev: [3, 2, 2],
  },
  crash: {
    en: ["Two-vehicle collision", "Moto-car collision", "Minor shoulder collision"],
    km: ["ការប៉ះទង្គិចរថយន្តពីរ", "ប៉ះទង្គិចម៉ូតូ-ឡាន", "ប៉ះទង្គិចតូចនៅស្មាផ្លូវ"],
    sev: [3, 2, 1],
  },
  breakdown: {
    en: ["Container truck stalled", "Broken-down bus", "Fuel tanker stopped"],
    km: ["ឡានកុងតឺន័រខូច", "ឡានក្រុងខូច", "ឡានដឹកប្រេងឈប់"],
    sev: [2, 2, 3],
  },
  checkpoint: {
    en: ["Police checkpoint", "Road safety stop", "Weight-in-motion check"],
    km: ["ចំណុចត្រួតពិនិត្យនគរបាល", "ការត្រួតពិនិត្យសុវត្ថិភាព", "ការត្រួតពិនិត្យទម្ងន់"],
    sev: [1, 1, 2],
  },
  procession: {
    en: ["Wedding convoy", "Temple procession", "Funeral procession"],
    km: ["ក្បួនអាពាហ៍ពិពាហ៍", "ក្បួនបុណ្យទាន", "ក្បួនបុណ្យសព"],
    sev: [2, 2, 2],
  },
};

const ROAD_FOR_AREA = (area: SimArea): string => {
  const j = JUNCTIONS.find((x) => x.id === area.id);
  if (j) return j.roads[0];
  const guess = ROADS.find((r) => r.path.some((p) => distanceKm(p, area.center) < 14));
  return guess?.code ?? "City road";
};

const STATIC_WORKS: { road: string; center: [number, number]; titleEn: string; titleKm: string; active: (h: number) => boolean }[] = [
  {
    road: "NH5",
    center: [104.762, 12.055],
    titleEn: "NH5 Prek Kdam–Kampong Chhnang widening",
    titleKm: "ការពង្រីកផ្លូវជាតិលេខ៥ ព្រែកក្តាម–កំពង់ឆ្នាំង",
    active: (h) => h >= 7 && h <= 18,
  },
  {
    road: "NH3",
    center: [104.59, 10.89],
    titleEn: "NH3 bridge repair near Angkor Chey",
    titleKm: "ជួសជុលស្ពានផ្លូវជាតិលេខ៣ ក្បែរអង្គរជ័យ",
    active: (h) => h >= 8 && h <= 17,
  },
  {
    road: "NH4",
    center: [104.05, 10.98],
    titleEn: "NH4 resurfacing km 112–128",
    titleKm: "ការរៀបចំផ្ទៃផ្លូវជាតិលេខ៤ គីឡូម៉ែត្រ ១១២–១២៨",
    active: (h) => h >= 6 && h <= 20,
  },
];

function offsetCenter(center: [number, number], key: string): [number, number] {
  return [center[0] + rand(-0.02, 0.02, key, "dx"), center[1] + rand(-0.018, 0.018, key, "dy")];
}

/** incidents are stable inside a rolling 3-hour window and change as it rolls */
export function incidentsAt(clock: Clock): Incident[] {
  const slot = Math.floor(clock.epoch / (3 * 3_600_000));
  const key = `${slot}`;
  const list: Incident[] = [];
  const nationalRain = PROVINCES.reduce((m, p) => Math.max(m, rainAt(clock, p.nameEn)), 0);
  const hour = clock.hourFrac;
  const nationalEvent = EVENTS.filter((e) => e.city === "Nationwide" && e.date === clock.dayKey).length;
  const count =
    3 +
    Math.round(rand01(clock.dayKey, key, "count") * 3) +
    (nationalRain > 0.4 ? 2 : 0) +
    nationalEvent * 2 +
    (nationalRain > 0.7 ? 1 : 0);

  const shuffled = [...AREAS].sort(
    (a, b) => rand01(a.id, key, "sort") - rand01(b.id, key, "sort"),
  );

  for (const area of shuffled.slice(0, count)) {
    const rain = rainAt(clock, area.city);
    const typeRoll = rand01(area.id, key, "type");
    let type: IncidentType;
    if (rain > 0.5 && typeRoll < 0.45) type = "flood";
    else if (typeRoll < 0.34) type = "construction";
    else if (typeRoll < 0.56) type = "crash";
    else if (typeRoll < 0.74) type = "breakdown";
    else if (typeRoll < 0.88) type = "checkpoint";
    else type = "procession";
    if (hour >= 23 || hour < 5) {
      if (type === "construction" || type === "checkpoint") type = "crash";
    }
    const tpl = INCIDENT_TEMPLATES[type];
    const idx = Math.floor(rand01(area.id, key, "idx") * tpl.en.length);
    const severity = tpl.sev[idx];
    const delay = Math.round(severity * rand(3, 9, area.id, key, "delay"));
    const startedMin = Math.round(rand(4, 90, area.id, key, "started"));
    list.push({
      id: `${area.id}-${key}-${type}`,
      type,
      titleEn: tpl.en[idx],
      titleKm: tpl.km[idx],
      areaId: area.id,
      areaName: area.nameEn,
      road: ROAD_FOR_AREA(area),
      center: offsetCenter(area.center, `${area.id}-${key}`),
      severity: (severity + (rain > 0.5 && type === "flood" ? 1 : 0)) as 1 | 2 | 3,
      delayMin: delay,
      started: clock.offsetMin === 0 ? `${startedMin} min ago` : "modelled",
      planned: false,
    });
  }

  for (const work of STATIC_WORKS) {
    if (!work.active(clock.hour)) continue;
    list.push({
      id: `works-${work.road}`,
      type: "construction",
      titleEn: work.titleEn,
      titleKm: work.titleKm,
      areaId: "works",
      areaName: work.road,
      road: work.road,
      center: work.center,
      severity: 2,
      delayMin: 9,
      started: "scheduled works",
      planned: true,
    });
  }

  return list.sort((a, b) => b.delayMin - a.delayMin);
}

/* ------------------------------ national ------------------------------ */

export interface NationalState {
  utilization: number;
  level: CongestionLevel;
  avgSpeed: number;
  incidents: number;
  rainShare: number;
  busiestArea: { nameEn: string; nameKm: string; id: string; level: CongestionLevel; city: string } | null;
  busiestRoad: { code: string; id: string; level: CongestionLevel } | null;
  delayedMinutes: number;
}

export function nationalScore(clock: Clock): number {
  const rain = rainAt(clock, "Phnom Penh");
  const demand = dailyLoad(clock.hourFrac, clock.isWeekend, "city");
  return clamp(
    (demand * 0.96 + 0.12) * seasonFactor(clock, "corridor") * holidayFactor(clock, "corridor") * (1 + rain * 0.18),
    0.05,
    1.15,
  );
}

function areasNote(u: number): string {
  if (u >= 0.9) return "gridlock";
  if (u >= 0.68) return "heavy";
  if (u >= 0.46) return "moderate";
  return "clear";
}

export function buildSnapshot(clock: Clock) {
  const areaStates: Record<string, AreaState> = {};
  for (const area of AREAS) areaStates[area.id] = areaState(area, clock);

  const cityStates: Record<string, AreaState> = {};
  for (const city of CITIES) {
    const locals = AREAS.filter((a) => a.city === city.nameEn);
    if (locals.length) {
      const states = locals.map((a) => areaStates[a.id]);
      const u = states.reduce((s, st) => s + st.utilization, 0) / states.length;
      let rain = 0;
      const cityState: AreaState = {
        id: city.id,
        level: levelFromUtil(u),
        utilization: u,
        speed: Math.round(states.reduce((s, st) => s + st.speed, 0) / states.length),
        freeFlow: 40,
        delayPer10: Math.round(states.reduce((s, st) => s + st.delayPer10, 0) / states.length),
        trend: states.reduce((s, st) => s + st.trend, 0) / states.length,
        rain,
        vehicles: states.reduce((s, st) => s + st.vehicles, 0),
        note: areasNote(u),
      };
      cityStates[city.id] = cityState;
    } else {
      rainAt(clock, city.nameEn);
      const synthetic: SimArea = {
        id: city.id,
        nameEn: city.nameEn,
        nameKm: city.nameKm,
        city: city.nameEn,
        cityKm: city.nameKm,
        center: city.center,
        kind: "hotspot",
        profile: city.profile,
        capacity: city.capacity,
        bustle: city.bustle,
        keywords: [city.nameEn],
        tier: 3,
      };
      const st = areaState(synthetic, clock);
      cityStates[city.id] = { ...st, id: city.id, speed: Math.min(st.speed, 45) };
    }
  }

  const roadStates: Record<string, RoadState> = {};
  for (const road of ROADS) roadStates[road.id] = roadState(road, clock);

  const incidents = incidentsAt(clock);
  const areaList = Object.values(areaStates);
  const totalU = areaList.reduce((s, st) => s + st.utilization, 0) / areaList.length;
  const busiest = [...AREAS].sort((a, b) => areaStates[b.id].utilization - areaStates[a.id].utilization)[0];
  const busiestRoad = [...ROADS].sort((a, b) => roadStates[b.id].utilization - roadStates[a.id].utilization)[0];
  const rainyCities = CITIES.filter((c) => rainAt(clock, c.nameEn) > 0.15).length;
  const roadList = Object.values(roadStates);

  const national: NationalState = {
    utilization: totalU,
    level: levelFromUtil(totalU),
    avgSpeed: Math.round(areaList.reduce((s, st) => s + st.speed, 0) / areaList.length),
    incidents: incidents.length,
    rainShare: rainyCities / CITIES.length,
    busiestArea: busiest
      ? {
          id: busiest.id,
          nameEn: busiest.nameEn,
          nameKm: busiest.nameKm,
          level: areaStates[busiest.id].level,
          city: busiest.city,
        }
      : null,
    busiestRoad: busiestRoad
      ? { id: busiestRoad.id, code: busiestRoad.code, level: roadStates[busiestRoad.id].level }
      : null,
    delayedMinutes: Math.round(roadList.reduce((s, r) => s + r.delayMin, 0) / roadList.length),
  };

  return { clock, areaStates, cityStates, roadStates, incidents, national };
}

export type Snapshot = ReturnType<typeof buildSnapshot>;

/* ------------------------------ forecast ------------------------------ */

export interface ForecastPoint {
  offsetMin: number;
  hourLabel: string;
  level: CongestionLevel;
  utilization: number;
  speed: number;
  rain: number;
}

export function forecastArea(area: SimArea, clock: Clock, hours = 24, stepMin = 60): ForecastPoint[] {
  const points: ForecastPoint[] = [];
  for (let m = 0; m <= hours * 60; m += stepMin) {
    const c = shiftedClock(clock, m);
    const st = areaState(area, c);
    points.push({
      offsetMin: m,
      hourLabel: `${pad(c.hour)}:${pad(c.minute)}`,
      level: st.level,
      utilization: st.utilization,
      speed: st.speed,
      rain: st.rain,
    });
  }
  return points;
}

export function nationalHistory(clock: Clock, hours = 4): { offsetMin: number; score: number }[] {
  const out = [];
  for (let m = -hours * 60; m <= 0; m += 30) {
    out.push({ offsetMin: m, score: nationalScore(shiftedClock(clock, m)) });
  }
  return out;
}

/* --------------------------- search / select --------------------------- */

export type SearchHit =
  | { kind: "area"; id: string; nameEn: string; nameKm: string; city: string; subtitle: string }
  | { kind: "road"; id: string; nameEn: string; nameKm: string; city: string; subtitle: string }
  | { kind: "city"; id: string; nameEn: string; nameKm: string; city: string; subtitle: string };

const norm = (s: string) => s.toLowerCase().replace(/[\s·.,/-]+/g, " ").trim();

export function searchAll(query: string): SearchHit[] {
  const q = norm(query);
  if (q.length < 1) return [];
  const hits: SearchHit[] = [];
  for (const a of AREAS) {
    if (a.keywords.some((k) => norm(k).includes(q)) || norm(`${a.nameEn} ${a.city}`).includes(q)) {
      hits.push({
        kind: "area",
        id: a.id,
        nameEn: a.nameEn,
        nameKm: a.nameKm,
        city: a.city,
        subtitle: `${a.city} · ${a.kind === "junction" ? "junction" : "hotspot"}`,
      });
    }
  }
  for (const r of ROADS) {
    if (norm(`${r.code} ${r.nameEn} ${r.from} ${r.to}`).includes(q)) {
      hits.push({
        kind: "road",
        id: r.id,
        nameEn: `${r.code} · ${r.nameEn}`,
        nameKm: r.nameKm,
        city: `${r.from} → ${r.to}`,
        subtitle: `National road · ${r.lengthKm} km`,
      });
    }
  }
  for (const p of PROVINCES) {
    if (norm(`${p.nameEn} ${p.nameKm}`).includes(q)) {
      hits.push({ kind: "city", id: p.id, nameEn: p.nameEn, nameKm: p.nameKm, city: p.nameEn, subtitle: "Province" });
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
    .sort((a, b) => {
      const aStarts = norm(a.nameEn).startsWith(q) ? 0 : 1;
      const bStarts = norm(b.nameEn).startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    })
    .slice(0, 8);
}

export { ROADS, HOTSPOTS, JUNCTIONS, PROVINCES, EVENTS, type CongestionLevel, type Road };
