/**
 * GET /api/status
 *
 * Which real data sources are wired up, and whether each one is answering.
 * The UI uses this to label every layer with its source and freshness instead
 * of pretending data exists.
 */
import { env, json, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import type { StatusResponse } from "../shared/api-types.js";

export default async function handler(_req: ApiRequest, res: ApiResponse): Promise<void> {
  const payload: StatusResponse = {
    generatedAt: new Date().toISOString(),
    providers: [
      {
        id: "traffic",
        name: "Live traffic flow",
        configured: Boolean(env("TOMTOM_API_KEY") || env("HERE_API_KEY")),
        detail: env("TOMTOM_API_KEY")
          ? "TomTom Traffic Flow"
          : env("HERE_API_KEY")
            ? "HERE Traffic v7"
            : "add TOMTOM_API_KEY (or HERE_API_KEY) in Vercel to enable",
        docs: "https://developer.tomtom.com/traffic-api/documentation/traffic-flow",
      },
      {
        id: "incidents",
        name: "Incidents & roadworks",
        configured: Boolean(env("TOMTOM_API_KEY")),
        detail: env("TOMTOM_API_KEY") ? "TomTom Traffic Incidents" : "needs TOMTOM_API_KEY",
        docs: "https://developer.tomtom.com/traffic-api/documentation/traffic-incidents",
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
