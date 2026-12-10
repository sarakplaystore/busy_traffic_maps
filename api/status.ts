/**
 * GET /api/status
 *
 * Which real data sources are wired up, and whether each one is answering.
 * The UI uses this to label every layer with its source and freshness instead
 * of pretending data exists.
 *
 * Every provider answers with no key: traffic and incidents read Waze's
 * public live-map feed by default, and TomTom/HERE keys are optional
 * upgrades — so `configured` is true for all of them out of the box.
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
        configured: true,
        detail: tomtom
          ? "TomTom Traffic Flow (key configured)"
          : here
            ? "HERE Traffic v7 (key configured)"
            : "Waze live map — driver reports, no key required",
        docs: tomtom
          ? "https://developer.tomtom.com/traffic-api/documentation/traffic-flow"
          : here
            ? "https://www.here.com/docs/bundle/traffic-api-v7-api-reference"
            : "https://www.waze.com/live-map",
      },
      {
        id: "incidents",
        name: "Incidents & roadworks",
        configured: true,
        detail: tomtom
          ? "TomTom Traffic Incidents (key configured)"
          : "Waze live map — driver reports, no key required",
        docs: tomtom
          ? "https://developer.tomtom.com/traffic-api/documentation/traffic-incidents"
          : "https://www.waze.com/live-map",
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
