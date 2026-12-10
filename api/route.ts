/**
 * GET /api/route?from=lat,lng&to=lat,lng
 *
 * Real driving distance, duration and geometry from the public OSRM server
 * (no key). Used by the trip planner so distances and shapes are measured
 * instead of hard-coded.
 */
import { fetchJson, json, q, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import type { RoutePathResponse } from "../shared/api-types.js";

interface OsrmResponse {
  code?: string;
  routes?: {
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: [number, number][] };
  }[];
}

function parsePair(raw: string | undefined): [number, number] | null {
  if (!raw) return null;
  const [a, b] = raw.split(",").map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return [a, b]; // lat, lng
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const from = parsePair(q(req, "from"));
  const to = parsePair(q(req, "to"));
  const generatedAt = new Date().toISOString();

  const base = {
    provider: "osrm" as const,
    generatedAt,
    attribution: "Routing © OSRM / OpenStreetMap contributors (ODbL)",
  };

  if (!from || !to) {
    send(res, json({ ...base, configured: true, detail: "from and to are required as lat,lng", route: null } as RoutePathResponse, 400));
    return;
  }

  const url =
    `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}` +
    `?overview=full&geometries=geojson&alternatives=false&steps=false`;

  const result = await fetchJson<OsrmResponse>(url, { timeoutMs: 9000 });
  if (!result.ok || !result.data.routes?.length) {
    send(
      res,
      json({
        ...base,
        configured: true,
        detail: result.ok ? "no route found" : `provider error: ${result.error}`,
        route: null,
      } as RoutePathResponse, 200, "s-maxage=300"),
    );
    return;
  }

  const route = result.data.routes[0];
  const geometry: [number, number][] = (route.geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng]);

  const payload: RoutePathResponse = {
    ...base,
    configured: true,
    detail: "route from OSRM",
    route: {
      from: { id: q(req, "fromId") ?? "from", name: q(req, "fromName") ?? "", center: [from[1], from[0]] },
      to: { id: q(req, "toId") ?? "to", name: q(req, "toName") ?? "", center: [to[1], to[0]] },
      distanceKm: Number(((route.distance ?? 0) / 1000).toFixed(1)),
      durationMin: Math.round((route.duration ?? 0) / 60),
      geometry,
    },
  };

  send(res, json(payload, 200, "s-maxage=86400, stale-while-revalidate=604800"));
}
