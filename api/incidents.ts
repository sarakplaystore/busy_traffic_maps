/**
 * GET /api/incidents
 *
 * Real incidents for Cambodia with no key, account or subscription needed.
 * When `TOMTOM_API_KEY` is configured the TomTom Traffic Incidents API is
 * used (accidents, roadworks, closures, hazards, jams; nearby flow events
 * merged in via `&flow=true`).
 *
 * Without any key the route reads Waze's public live-map feed — real driver
 * reports of accidents, hazards, closures, construction and police activity —
 * so the app works out of the box. When neither source answers the route
 * reports an empty list with the failure in `detail`; the UI never fabricates
 * incidents.
 */
import { env, fetchJson, json, q, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import {
  fetchWazeFeed,
  humanizeWazeLabel,
  splitBox,
  wazeAlertCategory,
  wazeLiveMapUrl,
  type WazeAlert,
  type WazeBox,
  type WazeJam,
} from "./_lib/waze.js";
import type { IncidentCategory, IncidentsResponse, LiveIncident } from "../shared/api-types.js";

const BBOX = { minLng: 102.3, minLat: 9.9, maxLng: 107.7, maxLat: 14.7 };
const MAX_CATEGORIES = 8;

interface TomTomIncident {
  id?: string;
  category?: number;
  iconCategory?: number;
  magnitudeOfDelay?: number;
  events?: {
    description?: string;
    code?: number;
    iconCategory?: number;
    from?: string;
    to?: string;
    length?: number;
    delay?: number;
    roadNumbers?: string[];
  }[];
  geometry?: { type?: string; coordinates?: number[] | number[][] | number[][][] };
  startTime?: string;
  endTime?: string;
}

function categoryOf(code: number | undefined): IncidentCategory {
  switch (code) {
    case 1:
      return "accident";
    case 2:
      return "weather";
    case 3:
      return "hazard";
    case 4:
    case 5:
    case 6:
      return "construction";
    case 7:
    case 8:
      return "closure";
    case 9:
      return "congestion";
    case 10:
    case 11:
    case 14:
      return "jam";
    default:
      return "other";
  }
}

const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  jam: "Traffic jam",
  accident: "Accident",
  construction: "Roadworks",
  hazard: "Hazard",
  weather: "Weather",
  closure: "Road closure",
  congestion: "Congestion",
  other: "Incident",
};

function firstPoint(coords: TomTomIncident["geometry"]): [number, number] | null {
  const c = coords?.coordinates;
  if (!c) return null;
  const walk = (v: unknown): [number, number] | null => {
    if (!Array.isArray(v)) return null;
    if (typeof v[0] === "number" && typeof v[1] === "number") return [v[0], v[1]];
    for (const child of v) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };
  return walk(c);
}

/* ------------------------- keyless Waze feed path ------------------------- */

function alertToIncident(a: WazeAlert): LiveIncident {
  const category = wazeAlertCategory(a.type);
  const label = humanizeWazeLabel(a.subtype || a.type);
  const road = a.street || a.city || "Cambodia";
  const description = a.reportDescription || label;
  return {
    id: `wz-${a.id}`,
    provider: "waze",
    category,
    title: `${label}${a.street ? ` — ${a.street}` : ""}`,
    description,
    from: "",
    to: "",
    road,
    center: [a.lng, a.lat],
    delayMin: null,
    magnitude: null,
    startTime: a.pubMillis ? new Date(a.pubMillis).toISOString() : null,
    endTime: null,
    lengthKm: null,
    sourceUrl: wazeLiveMapUrl(a.lat, a.lng),
  };
}

function jamToIncident(j: WazeJam): LiveIncident | null {
  const mid = j.line[Math.floor(j.line.length / 2)] ?? j.line[0];
  if (!mid) return null;
  const category: IncidentCategory = "jam";
  const nodes = [j.startNode, j.endNode].filter(Boolean).join(" → ");
  return {
    id: `wzj-${j.id}`,
    provider: "waze",
    category,
    title: `Traffic jam${j.street ? ` — ${j.street}` : ""}`,
    description: nodes || "Waze speed measurement",
    from: j.startNode,
    to: j.endNode,
    road: j.street || j.city || "Cambodia",
    center: [mid.x, mid.y],
    delayMin: j.delay !== null && j.delay > 0 ? Math.round(j.delay / 60) : null,
    magnitude: j.level,
    startTime: j.updateMillis ? new Date(j.updateMillis).toISOString() : null,
    endTime: null,
    lengthKm: j.length !== null && j.length > 0 ? Number((j.length / 1000).toFixed(1)) : null,
    sourceUrl: wazeLiveMapUrl(mid.y, mid.x),
  };
}

async function incidentsFromWaze(wantFlow: boolean, generatedAt: string): Promise<IncidentsResponse> {
  // 3 × 2 padded boxes over Cambodia: one concurrent wave, deduped by id
  const boxes: WazeBox[] = splitBox(BBOX, 3, 2);
  const feed = await fetchWazeFeed(boxes, wantFlow ? "alerts,traffic" : "alerts");

  if (feed.answered === 0 && feed.errors.length > 0) {
    return {
      configured: true,
      generatedAt,
      provider: "Waze live map",
      detail: `Waze live-map feed unreachable (${feed.errors[0]})`,
      incidents: [],
      attribution: "Incidents © Waze",
      includesFlowEvents: wantFlow,
    };
  }

  const incidents: LiveIncident[] = [];
  for (const alert of feed.alerts) incidents.push(alertToIncident(alert));
  if (wantFlow) {
    for (const jam of feed.jams) {
      const inc = jamToIncident(jam);
      if (inc) incidents.push(inc);
    }
  }

  incidents.sort(
    (a, b) =>
      (b.delayMin ?? -1) - (a.delayMin ?? -1) ||
      (Date.parse(b.startTime ?? "") || 0) - (Date.parse(a.startTime ?? "") || 0),
  );

  return {
    configured: true,
    generatedAt,
    provider: "Waze live map",
    detail: `${incidents.length} live report${incidents.length === 1 ? "" : "s"} in Cambodia (Waze driver reports, no key)`,
    incidents: incidents.slice(0, 150),
    attribution: "Incidents © Waze",
    includesFlowEvents: wantFlow,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === "OPTIONS") {
    send(res, json({}, 204));
    return;
  }

  const key = env("TOMTOM_API_KEY");
  const wantFlow = q(req, "flow") === "1";
  const bbox = `${BBOX.minLng},${BBOX.minLat},${BBOX.maxLng},${BBOX.maxLat}`;
  const generatedAt = new Date().toISOString();

  if (!key) {
    // no subscription, no key: the public Waze live-map feed
    const payload = await incidentsFromWaze(wantFlow, generatedAt);
    send(res, json(payload, 200, "s-maxage=60, stale-while-revalidate=120"));
    return;
  }

  const empty: IncidentsResponse = {
    configured: true,
    generatedAt,
    provider: "TomTom Traffic Incidents",
    detail: "no incidents reported",
    incidents: [],
    attribution: "Incidents © TomTom",
    includesFlowEvents: false,
  };

  const categories = wantFlow ? MAX_CATEGORIES : 1;
  const url =
    `https://api.tomtom.com/traffic/services/5/incidentDetails?` +
    `key=${encodeURIComponent(key)}&bbox=${bbox}` +
    `&fields={incidents{type,geometry{type,coordinates},properties{id,category,iconCategory,magnitudeOfDelay,events{description,code,iconCategory,from,to,length,delay,roadNumbers},startTime,endTime}}}` +
    `&language=en-GB&categoryFilter=${Array.from({ length: categories }, (_, i) => i + 1).join(",")}&timeValidityFilter=present`;

  const result = await fetchJson<{ incidents?: TomTomIncident[] }>(url, {
    headers: { "User-Agent": "busy-traffic-maps/2.0" },
    timeoutMs: 9000,
  });

  if (!result.ok) {
    send(
      res,
      json({ ...empty, detail: `provider error: ${result.error}` } as IncidentsResponse, 200, "s-maxage=30"),
    );
    return;
  }

  const incidents: LiveIncident[] = [];
  for (const raw of result.data.incidents ?? []) {
    const point = firstPoint(raw.geometry);
    if (!point) continue;
    const event = raw.events?.[0];
    const icon = event?.iconCategory ?? raw.iconCategory ?? raw.category;
    const category = categoryOf(icon);
    const description = (event?.description ?? CATEGORY_LABEL[category]).replace(/\s+/g, " ").trim();
    const delaySeconds = raw.events?.reduce((s, e) => s + (e.delay ?? 0), 0) ?? 0;
    const lengthM = raw.events?.reduce((s, e) => s + (e.length ?? 0), 0) ?? 0;
    const roads = raw.events?.flatMap((e) => e.roadNumbers ?? []).filter(Boolean);

    incidents.push({
      id: raw.id ?? `${point[0].toFixed(4)},${point[1].toFixed(4)}-${incidents.length}`,
      provider: "tomtom",
      category,
      title: description || CATEGORY_LABEL[category],
      description,
      from: event?.from ?? "",
      to: event?.to ?? "",
      road: roads && roads.length > 0 ? [...new Set(roads)].join(", ") : "Cambodia",
      center: point,
      delayMin: delaySeconds > 0 ? Math.round(delaySeconds / 60) : null,
      magnitude: raw.magnitudeOfDelay ?? null,
      startTime: raw.startTime ?? null,
      endTime: raw.endTime ?? null,
      lengthKm: lengthM > 0 ? Number((lengthM / 1000).toFixed(1)) : null,
      sourceUrl: null,
    });
    if (incidents.length >= 120) break;
  }

  incidents.sort((a, b) => (b.delayMin ?? 0) - (a.delayMin ?? 0));

  const payload: IncidentsResponse = {
    configured: true,
    generatedAt,
    provider: "TomTom Traffic Incidents",
    detail: `${incidents.length} live incident${incidents.length === 1 ? "" : "s"} in Cambodia`,
    incidents,
    attribution: "Incidents © TomTom",
    includesFlowEvents: wantFlow,
  };

  send(res, json(payload, 200, "s-maxage=60, stale-while-revalidate=120"));
}
