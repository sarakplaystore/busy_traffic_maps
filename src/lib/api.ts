/**
 * Browser-side client for the real-data API routes in `api/`.
 *
 * Every panel reads through this module. If a route answers `configured: false`
 * or fails, the UI shows the provider state instead of a number.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  HolidaysResponse,
  IncidentsResponse,
  RoutePathResponse,
  StatusResponse,
  TrafficResponse,
  WeatherResponse,
} from "../../shared/api-types";
import { PROVINCES } from "../data/geo";
import { buildHistoryPoints, trafficQuery, weatherQuery, type HistoryPoint } from "./live";

interface Envelope {
  data: unknown;
  error: string | null;
}

async function getJson(path: string, signal?: AbortSignal): Promise<Envelope> {
  try {
    const res = await fetch(path, { signal, headers: { Accept: "application/json" } });
    const text = await res.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      return { data: null, error: `unexpected response (${res.status})` };
    }
    if (!res.ok) {
      const message =
        payload && typeof payload === "object" && "error" in payload
          ? String((payload as { error: unknown }).error)
          : `HTTP ${res.status}`;
      // 400s still carry a usable, honest payload for our routes
      return { data: payload, error: message };
    }
    return { data: payload, error: null };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return { data: null, error: null };
    return { data: null, error: err instanceof Error ? err.message : "network error" };
  }
}

export interface RouteRequest {
  fromId: string;
  toId: string;
}

export interface LiveState {
  traffic: TrafficResponse | null;
  weather: WeatherResponse | null;
  holidays: HolidaysResponse | null;
  incidents: IncidentsResponse | null;
  status: StatusResponse | null;
  route: RoutePathResponse | null;
  errors: { source: string; message: string }[];
  loading: boolean;
  refreshing: boolean;
  lastTrafficAt: number | null;
  refresh: () => void;
}

type Source = "traffic" | "weather" | "holidays" | "incidents" | "status" | "route";

const INTERVALS: Record<Exclude<Source, "route">, number> = {
  traffic: 90_000,
  incidents: 180_000,
  weather: 600_000,
  holidays: 6 * 3_600_000,
  status: 300_000,
};

function routeQuery(from: string, to: string): string {
  const a = PROVINCES.find((p) => p.id === from);
  const b = PROVINCES.find((p) => p.id === to);
  if (!a || !b) return "";
  return (
    `from=${a.center[1].toFixed(5)},${a.center[0].toFixed(5)}` +
    `&to=${b.center[1].toFixed(5)},${b.center[0].toFixed(5)}` +
    `&fromId=${encodeURIComponent(a.id)}&toId=${encodeURIComponent(b.id)}` +
    `&fromName=${encodeURIComponent(a.nameEn)}&toName=${encodeURIComponent(b.nameEn)}`
  );
}

export function useLiveData(route: RouteRequest): LiveState {
  const [traffic, setTraffic] = useState<TrafficResponse | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [holidays, setHolidays] = useState<HolidaysResponse | null>(null);
  const [incidents, setIncidents] = useState<IncidentsResponse | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [routeRes, setRouteRes] = useState<RoutePathResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState<{ source: string; message: string }[]>([]);
  const [lastTrafficAt, setLastTrafficAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const mounted = useRef(true);
  const routeKey = `${route.fromId}>${route.toId}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    async (source: Source, signal: AbortSignal) => {
      let path = "";
      if (source === "traffic") path = `/api/traffic?points=${trafficQuery()}&region=cambodia`;
      if (source === "weather") path = `/api/weather?points=${weatherQuery()}`;
      if (source === "holidays") path = `/api/holidays?year=${new Date().getUTCFullYear()}`;
      if (source === "incidents") path = "/api/incidents";
      if (source === "status") path = "/api/status";
      if (source === "route") {
        const q = routeQuery(route.fromId, route.toId);
        path = route.fromId === route.toId || !q ? "" : `/api/route?${q}`;
      }
      if (!path) return;

      const { data, error } = await getJson(path, signal);
      if (!mounted.current || signal.aborted) return;

      if (data) {
        if (source === "traffic") setTraffic(data as TrafficResponse);
        if (source === "weather") setWeather(data as WeatherResponse);
        if (source === "holidays") setHolidays(data as HolidaysResponse);
        if (source === "incidents") setIncidents(data as IncidentsResponse);
        if (source === "status") setStatus(data as StatusResponse);
        if (source === "route") setRouteRes(data as RoutePathResponse);
        if (source === "traffic") setLastTrafficAt(Date.now());
      }
      setErrors((prev) => {
        const rest = prev.filter((e) => e.source !== source);
        return error ? [...rest, { source, message: error }] : rest;
      });
    },
    [route.fromId, route.toId],
  );

  // initial + polling loop for the periodic sources
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all(
      (["traffic", "weather", "holidays", "incidents", "status"] as const).map((s) => load(s, signal)),
    ).finally(() => {
      if (mounted.current) setLoading(false);
    });

    const timers = (Object.keys(INTERVALS) as (keyof typeof INTERVALS)[]).map((source) =>
      window.setInterval(() => load(source, signal), INTERVALS[source]),
    );
    return () => {
      controller.abort();
      timers.forEach((t) => window.clearInterval(t));
    };
  }, [load, tick]);

  // the route changes with the trip planner selection
  useEffect(() => {
    const controller = new AbortController();
    void load("route", controller.signal);
    return () => controller.abort();
  }, [load, routeKey, tick]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setTick((t) => t + 1);
    window.setTimeout(() => setRefreshing(false), 1200);
  }, []);

  return {
    traffic,
    weather,
    holidays,
    incidents,
    status,
    route: routeRes,
    errors,
    loading,
    refreshing,
    lastTrafficAt,
    refresh,
  };
}

export interface RecordedTraffic {
  response: TrafficResponse;
  t: number;
}

/**
 * Keeps every measured snapshot this session so the time machine can replay
 * *recorded* measurements. Nothing is interpolated or extrapolated.
 */
export function useRecordedTraffic(traffic: TrafficResponse | null): {
  entries: RecordedTraffic[];
  points: HistoryPoint[];
} {
  const [entries, setEntries] = useState<RecordedTraffic[]>([]);
  const lastKey = useRef<string>("");

  useEffect(() => {
    if (!traffic || !traffic.samples.length) return;
    const key = `${traffic.generatedAt}:${traffic.samples.length}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    const t = Date.parse(traffic.generatedAt) || Date.now();
    setEntries((prev) =>
      [...prev.filter((e) => Math.abs(e.t - t) > 20_000), { response: traffic, t }]
        .sort((a, b) => a.t - b.t)
        .slice(-240),
    );
  }, [traffic]);

  return useMemo(
    () => ({ entries, points: buildHistoryPoints(entries.map((e) => e.response)) }),
    [entries],
  );
}

/** One-second ticker for "updated 34s ago" labels. */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useSelectedRoute(route: RouteRequest) {
  return useMemo(() => routeQuery(route.fromId, route.toId), [route]);
}
