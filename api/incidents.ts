/**
 * GET /api/incidents
 *
 * Real incidents for Cambodia from the TomTom Traffic Incidents API (the same
 * optional key as /api/traffic). Incidents, closures, roadworks, accidents,
 * hazards and weather events are all included; nearby flow events (jams) are
 * optionally merged in via `&flow=true`.
 *
 * With no key the route reports `configured: false` and an empty list, with
 * `detail` pointing at the keyless Live (Waze) view — the UI never fabricates
 * incidents.
 */
import { env, fetchJson, json, q, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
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
    // no key: honest empty answer that points at the keyless Live (Waze) view
    send(
      res,
      json({
        configured: false,
        generatedAt,
        provider: "TomTom Traffic Incidents",
        detail:
          "no incidents key configured — real-time reports are in the Live (Waze) view; TOMTOM_API_KEY is an optional free upgrade",
        incidents: [],
        attribution: "",
        includesFlowEvents: false,
      } satisfies IncidentsResponse, 200, "s-maxage=60, stale-while-revalidate=120"),
    );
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
