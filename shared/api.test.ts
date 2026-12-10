/**
 * Data-integrity checks. Run with `npm test`.
 *
 * These guard the rule the app is built on: a number is only ever shown when a
 * real provider measurement backs it. No snapshot may contain invented
 * congestion, incidents, weather or route values.
 */
import { buildSnapshot, getClock, levelFromRatio, driveEstimate, PROBES } from "../src/lib/live";
import type {
  TrafficResponse,
  TrafficSample,
  WeatherResponse,
  IncidentsResponse,
} from "./api-types";

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (err) {
    failures++;
    console.error(`✗ ${name}\n  ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assert(cond: unknown, message: string) {
  if (!cond) throw new Error(message);
}

const sample = (id: string, ratio: number): TrafficSample => ({
  id,
  name: id,
  center: [104.92, 11.55],
  speedKmh: Math.round(40 * ratio),
  freeFlowKmh: 40,
  ratio,
  level: ratio >= 0.85 ? "free" : ratio >= 0.6 ? "slow" : ratio >= 0.4 ? "heavy" : "severe",
  congested: ratio < 0.7,
  confidence: 0.8,
  source: "tomtom",
});

const trafficWith = (samples: TrafficSample[]): TrafficResponse => ({
  source: "tomtom",
  provider: "TomTom Traffic Flow",
  generatedAt: new Date().toISOString(),
  region: "cambodia",
  configured: true,
  detail: "2 tiles sampled",
  samples,
  summary: {
    measured: samples.length,
    congested: samples.filter((s) => s.congested).length,
    avgRatio: samples.length ? samples.reduce((s, x) => s + x.ratio, 0) / samples.length : null,
    avgSpeedKmh: null,
    worst: null,
  },
  attribution: "Traffic flow © TomTom / HERE",
});

const weatherPoint = (id: string): WeatherResponse => ({
  provider: "open-meteo",
  configured: true,
  generatedAt: new Date().toISOString(),
  detail: "1 station",
  attribution: "Weather © Open-Meteo (CC-BY 4.0)",
  points: [
    {
      id,
      name: id,
      lat: 11.5564,
      lng: 104.9282,
      tempC: 31,
      feelsC: 36,
      precipitationMm: 0,
      rainMm: 0,
      weatherCode: 1,
      weatherLabel: "Cloudy",
      windKmh: 8,
      humidity: 62,
      isDay: true,
      observedAt: "2026-12-10T08:00",
      hourly: [
        { time: "2026-12-10T08:00", hourLabel: "08:00", precipMm: 0, precipChance: 10, tempC: 31 },
        { time: "2026-12-10T09:00", hourLabel: "09:00", precipMm: 0.4, precipChance: 60, tempC: 32 },
      ],
    },
  ],
});

const emptyIncidents: IncidentsResponse = {
  configured: false,
  generatedAt: new Date().toISOString(),
  provider: "TomTom Traffic Incidents",
  detail: "TOMTOM_API_KEY is not configured",
  incidents: [],
  attribution: "Incidents © TomTom",
  includesFlowEvents: false,
};

function baseInput(traffic: TrafficResponse | null) {
  return {
    clock: getClock(Date.parse("2026-12-10T03:00:00Z")),
    traffic,
    weather: weatherPoint("pp"),
    holidays: [],
    holidaysStatus: null,
    incidents: [],
    incidentsStatus: null,
  status: null,
    route: null,
    routeStatus: null,
    history: [],
    loading: false,
    errors: [],
  };
}

check("no provider ⇒ every congestion value is unmeasured", () => {
  const snap = buildSnapshot(baseInput(null));
  assert(snap.national.measured === 0, "measured must be 0");
  assert(snap.national.avgRatio === null, "avgRatio must stay null");
  assert(snap.national.level === 0, "level must be unmeasured");
  assert(Object.values(snap.probes).every((p) => p.level === 0), "all probes unmeasured");
  assert(Object.values(snap.roads).every((r) => r.level === 0 && r.avgRatio === null), "all roads unmeasured");
  assert(snap.national.realtime === false, "realtime must be false");
});

check("measured probes drive the network level, not the probe total", () => {
  const snap = buildSnapshot(baseInput(trafficWith([sample("h-monivong", 0.5), sample("h-norodom", 0.5)])));
  assert(snap.national.measured === 2, `expected 2 measured, got ${snap.national.measured}`);
  assert(snap.national.avgRatio === 0.5, `expected ratio 0.5, got ${snap.national.avgRatio}`);
  assert(snap.national.level === 3, "0.5 ⇒ heavy");
  assert(snap.national.congested === 2, "both congested");
  assert(snap.probes["h-monivong"].level === 3, "probe level from ratio");
  assert(snap.probes["h-russian"].level === 0, "unmeasured probe stays 0");
});

check("provider sample ids are matched, not index-positional", () => {
  const snap = buildSnapshot(baseInput(trafficWith([{ ...sample("h-russian", 0.9), name: "x" }])));
  assert(snap.probes["h-russian"].sample !== null, "h-russian measured");
  assert(snap.probes["h-monivong"].sample === null, "h-monivong unmeasured");
});

check("flow thresholds are the documented ones", () => {
  assert(levelFromRatio(0.95) === 1, "0.95 free");
  assert(levelFromRatio(0.85) === 1, "0.85 free");
  assert(levelFromRatio(0.7) === 2, "0.7 slow");
  assert(levelFromRatio(0.55) === 3, "0.55 heavy");
  assert(levelFromRatio(0.39) === 4, "0.39 severe");
  assert(levelFromRatio(null) === 0, "null unmeasured");
  assert(levelFromRatio(Number.NaN) === 0, "NaN unmeasured");
});

check("travel time falls back to the router only when nothing is measured", () => {
  const measured = driveEstimate({ distanceKm: 100, osrmMinutes: 90, level: 3, avgRatio: 0.5, freeFlowKmh: 80 });
  assert(measured.basis === "measured", "measured basis");
  assert(measured.minutes === 150, `100 km at 40 km/h = 150 min, got ${measured.minutes}`);
  const router = driveEstimate({ distanceKm: 100, osrmMinutes: 90, level: 0, avgRatio: null, freeFlowKmh: null });
  assert(router.basis === "router" && router.minutes === 90, "router fallback");
  const none = driveEstimate({ distanceKm: 100, osrmMinutes: null, level: 0, avgRatio: null, freeFlowKmh: null });
  assert(none.minutes === null && none.basis === "none", "no invented time");
});

check("probe budget is bounded and ids are unique", () => {
  assert(PROBES.length > 0 && PROBES.length <= 46, `probe count ${PROBES.length}`);
  assert(new Set(PROBES.map((p) => p.id)).size === PROBES.length, "duplicate probe ids");
});

check("no incidents configured ⇒ empty feed with an honest detail", () => {
  const snap = buildSnapshot({ ...baseInput(null), incidents: emptyIncidents.incidents, incidentsStatus: emptyIncidents.detail });
  assert(snap.incidents.length === 0, "no invented incidents");
  assert(snap.incidentsStatus?.includes("not configured"), "detail is surfaced");
});

check("weather is passed through untouched", () => {
  const snap = buildSnapshot(baseInput(null));
  const city = snap.cities["pp"];
  assert(city.weather?.tempC === 31, "temperature from provider");
  assert(city.weather?.weatherLabel === "Cloudy", "label from provider");
});

if (failures > 0) {
  console.error(`\n${failures} data-integrity check(s) failed`);
  throw new Error("data integrity");
}
console.log("\nall data-integrity checks passed");
