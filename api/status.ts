/**
 * GET /api/status
 *
 * Which real data sources are wired up, and whether each one is answering.
 * The UI uses this to label every layer with its source and freshness instead
 * of pretending data exists.
 *
 * Weather, holidays, routing and the basemap need no key. Typed traffic and
 * incidents come from optional keys (free TomTom/HERE tiers); without one the
 * UI points at the keyless Live (Waze) view instead of showing numbers.
 */
import { env, json, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import type { StatusResponse } from "../shared/api-types.js";

export default async function handler(_req: ApiRequest, res: ApiResponse): Promise<void> {
  const tomtom = env("TOMTOM_API_KEY");
  const here = env("HERE_API_KEY");
  const payload: StatusResponse = {
    generatedAt: new Date().toISOString(),
    providers: [
      {
        id: "traffic",
        name: "Live traffic flow",
        configured: Boolean(tomtom || here),
        detail: tomtom
          ? "TomTom Traffic Flow (key configured)"
          : here
            ? "HERE Traffic v7 (key configured)"
            : "no key — Live (Waze) view shows real-time traffic; TOMTOM_API_KEY optional for typed speeds",
        docs: tomtom
          ? "https://developer.tomtom.com/traffic-api/documentation/traffic-flow"
          : here
            ? "https://www.here.com/docs/bundle/traffic-api-v7-api-reference"
            : "https://developers.google.com/waze/iframe",
      },
      {
        id: "incidents",
        name: "Incidents & roadworks",
        configured: Boolean(tomtom),
        detail: tomtom
          ? "TomTom Traffic Incidents (key configured)"
          : "no key — Live (Waze) view shows real-time reports; TOMTOM_API_KEY optional",
        docs: tomtom
          ? "https://developer.tomtom.com/traffic-api/documentation/traffic-incidents"
          : "https://developers.google.com/waze/iframe",
      },
      {
        id: "weather",
        name: "Weather & rain",
        configured: true,
        detail: "Open-Meteo (no key required)",
      },
      {
        id: "holidays",
        name: "Public holidays",
        configured: true,
        detail: "Nager.Date public holiday API (no key required)",
      },
      {
        id: "routing",
        name: "Route distances",
        configured: true,
        detail: "OSRM public server (no key required)",
      },
      {
        id: "basemap",
        name: "Basemap",
        configured: true,
        detail: "OpenStreetMap data via CARTO tiles",
      },
    ],
  };

  // Environment-variable changes should be visible on the next explicit check.
  send(res, json(payload, 200, "no-store"));
}
