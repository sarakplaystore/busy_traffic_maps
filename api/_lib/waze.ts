/**
 * Keyless client for the traffic feed behind Waze's public live map.
 *
 * waze.com/live-map serves alerts (accidents, closures, hazards, …) and jam
 * segments (speed, length, delay) to any browser — no account, no API key,
 * no subscription. This module is the server-side client for that same feed,
 * so the app can show real driver reports with zero configuration.
 *
 * The endpoint is *unofficial* (Waze publishes no open API), so the client is
 * deliberately polite: browser-style headers, a 60 s in-memory cache, bounded
 * concurrency and few, small boxes per request. When Waze refuses a request
 * the caller degrades to an honest "no data" state — nothing is invented.
 * TomTom/HERE keys, when configured, are still preferred by the routes.
 */
import { fetchJson } from "./http.js";
import type { IncidentCategory } from "../../shared/api-types.js";

export interface WazeBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

/** Normalised driver report (alert) from the live map. */
export interface WazeAlert {
  id: string;
  type: string;
  subtype: string;
  lng: number;
  lat: number;
  street: string;
  city: string;
  reportDescription: string;
  /** epoch ms when the report was published */
  pubMillis: number | null;
}

/** Normalised congestion segment: the live map's "jams" array. */
export interface WazeJam {
  id: string;
  /** [lng, lat] vertices of the jammed stretch */
  line: { x: number; y: number }[];
  /** current speed in m/s (Waze's native unit) */
  speed: number | null;
  /** current speed in km/h when the feed provides it directly */
  speedKph: number | null;
  /** jam length in metres */
  length: number | null;
  /** delay versus free flow, in seconds */
  delay: number | null;
  /** congestion level 0 (free) – 5 (blocked) */
  level: number | null;
  street: string;
  city: string;
  startNode: string;
  endNode: string;
  /** epoch ms of the last measurement */
  updateMillis: number | null;
}

export interface WazeFeed {
  alerts: WazeAlert[];
  jams: WazeJam[];
  /** boxes that answered (even with zero items) */
  answered: number;
  /** boxes that failed after the retry */
  errors: string[];
}

const WAZE_GEORSS = "https://www.waze.com/live-map/api/georss";

/** Waze shards the world across three servers; the wrong env answers empty. */
const WAZE_ENV = "row"; // rest of world — Cambodia

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://www.waze.com/live-map/directions",
};

const TIMEOUT_MS = 4_000;
const RETRY_DELAY_MS = 250;
const CONCURRENCY = 6;
const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 120;

interface CachedBox {
  at: number;
  alerts: WazeAlert[];
  jams: WazeJam[];
}

const cache = new Map<string, CachedBox>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function numOf(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function strOf(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/* ------------------------------ geometry ------------------------------ */

/**
 * Split `box` into a `cols` × `rows` grid (each cell padded so items just
 * outside a border are still returned; merged results are deduped by id).
 */
export function splitBox(
  box: WazeBox,
  cols: number,
  rows: number,
  padDeg = 0.03,
): WazeBox[] {
  const w = (box.maxLng - box.minLng) / Math.max(1, cols);
  const h = (box.maxLat - box.minLat) / Math.max(1, rows);
  const out: WazeBox[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      out.push({
        minLng: box.minLng + c * w - padDeg,
        minLat: box.minLat + r * h - padDeg,
        maxLng: box.minLng + (c + 1) * w + padDeg,
        maxLat: box.minLat + (r + 1) * h + padDeg,
      });
    }
  }
  return out;
}

/** Bounding box of probe points (or any lng/lat list). */
export function bboxOfPoints(points: { lng: number; lat: number }[]): WazeBox | null {
  if (points.length === 0) return null;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.lng) || !Number.isFinite(p.lat)) continue;
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
  }
  if (!Number.isFinite(minLng)) return null;
  return { minLng, minLat, maxLng, maxLat };
}

const M_PER_DEG = 111_320;

/** Local equirectangular projection into metres around `refLat`. */
function project(lng: number, lat: number, refLat: number): [number, number] {
  const k = Math.cos((refLat * Math.PI) / 180);
  return [lng * M_PER_DEG * k, lat * M_PER_DEG];
}

function segmentDistanceM(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/**
 * Shortest distance in metres from a probe to the jam's polyline, or null
 * when the jam carries no usable geometry.
 */
export function distanceToJamM(lng: number, lat: number, jam: WazeJam): number | null {
  const pts = jam.line
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => project(p.x, p.y, lat));
  if (pts.length === 0) return null;
  if (pts.length === 1) {
    const [x, y] = project(lng, lat, lat);
    return Math.hypot(x - pts[0][0], y - pts[0][1]);
  }
  const [px, py] = project(lng, lat, lat);
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segmentDistanceM(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

/* --------------------------- value derivation --------------------------- */

/** Jam speed in km/h (prefers an explicit km/h field, else converts m/s). */
export function jamSpeedKmh(jam: WazeJam): number | null {
  if (jam.speedKph !== null && jam.speedKph >= 0) return jam.speedKph;
  if (jam.speed !== null && jam.speed >= 0) return jam.speed * 3.6;
  return null;
}

/**
 * Free-flow speed implied by the jam's own delay figure:
 *   delay = length/speed − length/freeFlow  ⇒  freeFlow = length/(length/speed − delay)
 * Returns null when the inputs cannot produce a plausible speed — the caller
 * then leaves the probe unmeasured rather than guessing.
 */
export function jamFreeFlowKmh(jam: WazeJam, speedKmh: number): number | null {
  const length = jam.length;
  const delay = jam.delay;
  const v = speedKmh / 3.6;
  if (length === null || delay === null) return null;
  if (!(length > 0) || !(delay > 0) || !(v > 0)) return null;
  const tActual = length / v;
  const tFree = tActual - delay;
  if (!(tFree > 0)) return null;
  const free = (length / tFree) * 3.6;
  if (!Number.isFinite(free) || free <= speedKmh || free > 160 || free < 10) return null;
  return free;
}

/** "ACCIDENT_MAJOR" → "Accident major". */
export function humanizeWazeLabel(raw: string): string {
  const words = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  if (!words) return "Incident";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Waze alert type → the app's incident categories. */
export function wazeAlertCategory(type: string): IncidentCategory {
  const t = type.toUpperCase();
  if (t.includes("ACCIDENT")) return "accident";
  if (t.includes("WEATHER")) return "weather";
  if (t.includes("ROAD_CLOSED") || t.includes("CLOSURE")) return "closure";
  if (t.includes("CONSTRUCTION")) return "construction";
  if (t.includes("HAZARD")) return "hazard";
  if (t.includes("JAM")) return "jam";
  return "other";
}

/** Deep link to the public live map at a point (used as incident sourceUrl). */
export function wazeLiveMapUrl(lat: number, lng: number): string {
  return `https://www.waze.com/live-map/?latlng=${lat.toFixed(6)},${lng.toFixed(6)}&zoom=16`;
}

/* ------------------------------ parsing ------------------------------ */

function parseAlerts(value: unknown): WazeAlert[] {
  if (!Array.isArray(value)) return [];
  const out: WazeAlert[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const a = raw as Record<string, unknown>;
    const loc = a.location && typeof a.location === "object" ? (a.location as Record<string, unknown>) : null;
    const lng = numOf(loc?.x) ?? numOf(a.x) ?? numOf(a.longitude) ?? numOf(a.lng);
    const lat = numOf(loc?.y) ?? numOf(a.y) ?? numOf(a.latitude) ?? numOf(a.lat);
    if (lng === null || lat === null) continue;
    out.push({
      id: strOf(a.id) || `${lng.toFixed(4)},${lat.toFixed(4)}`,
      type: strOf(a.type) || "OTHER",
      subtype: strOf(a.subtype),
      lng,
      lat,
      street: strOf(a.street),
      city: strOf(a.city),
      reportDescription: strOf(a.reportDescription),
      pubMillis: numOf(a.pubMillis),
    });
  }
  return out;
}

function parseJams(value: unknown): WazeJam[] {
  if (!Array.isArray(value)) return [];
  const out: WazeJam[] = [];
  let index = 0;
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const j = raw as Record<string, unknown>;
    const line: { x: number; y: number }[] = [];
    if (Array.isArray(j.line)) {
      for (const p of j.line) {
        if (p && typeof p === "object" && !Array.isArray(p)) {
          const o = p as Record<string, unknown>;
          const x = numOf(o.x) ?? numOf(o.longitude);
          const y = numOf(o.y) ?? numOf(o.latitude);
          if (x !== null && y !== null) line.push({ x, y });
        } else if (Array.isArray(p) && p.length >= 2 && typeof p[0] === "number" && typeof p[1] === "number") {
          line.push({ x: p[0], y: p[1] });
        }
      }
    }
    out.push({
      id: strOf(j.id) || `jam-${index}`,
      line,
      speed: numOf(j.speed),
      speedKph: numOf(j.speedKPH) ?? numOf(j.speedKph),
      length: numOf(j.length),
      delay: numOf(j.delay),
      level: numOf(j.level),
      street: strOf(j.street),
      city: strOf(j.city),
      startNode: strOf(j.startNode),
      endNode: strOf(j.endNode),
      updateMillis: numOf(j.updateMillis),
    });
    index++;
  }
  return out;
}

/* ------------------------------ fetching ------------------------------ */

function boxKey(box: WazeBox, types: string): string {
  return `${types}|${box.minLng.toFixed(4)},${box.minLat.toFixed(4)},${box.maxLng.toFixed(4)},${box.maxLat.toFixed(4)}`;
}

function pruneCache(): void {
  if (cache.size <= CACHE_MAX) return;
  const now = Date.now();
  for (const [k, v] of cache) {
    if (now - v.at > CACHE_TTL_MS) cache.delete(k);
  }
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

async function fetchBoxOnce(box: WazeBox, types: string): Promise<CachedBox | string> {
  const url =
    `${WAZE_GEORSS}?top=${box.maxLat.toFixed(5)}&bottom=${box.minLat.toFixed(5)}` +
    `&left=${box.minLng.toFixed(5)}&right=${box.maxLng.toFixed(5)}` +
    `&env=${WAZE_ENV}&types=${encodeURIComponent(types)}`;

  let res = await fetchJson<{ alerts?: unknown; jams?: unknown; traffic?: unknown }>(url, {
    headers: HEADERS,
    timeoutMs: TIMEOUT_MS,
  });
  if (!res.ok) {
    // one polite retry — Waze rate-limits bursts with 429
    await sleep(RETRY_DELAY_MS);
    res = await fetchJson<{ alerts?: unknown; jams?: unknown; traffic?: unknown }>(url, {
      headers: HEADERS,
      timeoutMs: TIMEOUT_MS,
    });
  }
  if (!res.ok) return res.error;

  const data = res.data;
  const jamsRaw = Array.isArray(data.jams) ? data.jams : data.traffic;
  return { at: Date.now(), alerts: parseAlerts(data.alerts), jams: parseJams(jamsRaw) };
}

/** Run `fn` over `items` with at most `limit` in flight, preserving order. */
async function runPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Fetch alerts and/or jams (`types`) for a handful of boxes. Boxes are
 * requested with bounded concurrency; answers are cached for 60 s so refresh
 * cycles do not hammer the feed. `answered === 0` with a populated `errors`
 * means the feed refused everything — callers must then report "no data".
 */
export async function fetchWazeFeed(boxes: WazeBox[], types: string): Promise<WazeFeed> {
  const unique = new Map<string, WazeBox>();
  for (const b of boxes) unique.set(boxKey(b, types), b);
  const list = [...unique.values()];
  if (list.length === 0) return { alerts: [], jams: [], answered: 0, errors: [] };

  const results = await runPool(list, CONCURRENCY, async (box) => {
    const key = boxKey(box, types);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at <= CACHE_TTL_MS) return { ok: true as const, data: hit };
    const result = await fetchBoxOnce(box, types);
    if (typeof result === "string") return { ok: false as const, error: result };
    cache.set(key, result);
    pruneCache();
    return { ok: true as const, data: result };
  });

  const alerts: WazeAlert[] = [];
  const jams: WazeJam[] = [];
  const seenAlerts = new Set<string>();
  const seenJams = new Set<string>();
  const errors: string[] = [];
  let answered = 0;

  for (const r of results) {
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    answered++;
    for (const a of r.data.alerts) {
      const k = `a:${a.id}`;
      if (seenAlerts.has(k)) continue;
      seenAlerts.add(k);
      alerts.push(a);
    }
    for (const j of r.data.jams) {
      const k = `j:${j.id}`;
      if (seenJams.has(k)) continue;
      seenJams.add(k);
      jams.push(j);
    }
  }

  return { alerts, jams, answered, errors };
}
