/**
 * Shared provider contracts between the API routes and the UI.
 *
 * These types are imported by both `api/` (server) and `src/` (browser), so the
 * wire format is checked at compile time on both sides.
 */

export type CongestionLevel = 1 | 2 | 3 | 4;

/** 1 = free flow … 4 = severe, derived from provider speeds */
export type FlowLevel = "unknown" | "free" | "slow" | "heavy" | "severe";

export interface TrafficSample {
  id: string;
  name: string;
  center: [number, number]; // [lng, lat]
  speedKmh: number;
  freeFlowKmh: number;
  /** current speed / free-flow speed, 0–1 */
  ratio: number;
  level: FlowLevel;
  /** true when the provider measured a jam here */
  congested: boolean;
  confidence: number;
  source: "tomtom" | "here" | "waze";
}

export interface TrafficResponse {
  source: "tomtom" | "here" | "waze" | "none";
  generatedAt: string;
  provider: string;
  region: string;
  /** whether traffic flow data is actually available */
  configured: boolean;
  detail: string;
  samples: TrafficSample[];
  summary: {
    measured: number;
    congested: number;
    avgRatio: number | null;
    avgSpeedKmh: number | null;
    worst: string | null;
  };
  attribution: string;
}

export type IncidentCategory =
  | "jam"
  | "accident"
  | "construction"
  | "hazard"
  | "weather"
  | "closure"
  | "congestion"
  | "other";

export interface LiveIncident {
  id: string;
  provider: string;
  category: IncidentCategory;
  title: string;
  description: string;
  from: string;
  to: string;
  road: string;
  center: [number, number];
  delayMin: number | null;
  magnitude: number | null;
  startTime: string | null;
  endTime: string | null;
  lengthKm: number | null;
  sourceUrl?: string | null;
}

export interface IncidentsResponse {
  configured: boolean;
  generatedAt: string;
  provider: string;
  detail: string;
  incidents: LiveIncident[];
  attribution: string;
  /** nearby-device traffic events (e.g. jams) are included when available */
  includesFlowEvents: boolean;
}

export interface WeatherPoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tempC: number | null;
  feelsC: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  weatherCode: number | null;
  weatherLabel: string;
  windKmh: number | null;
  humidity: number | null;
  isDay: boolean;
  observedAt: string | null;
  /** Open-Meteo hourly forecast (real model output), next 12 hours */
  hourly?: WeatherHour[];
}

export interface WeatherHour {
  /** ISO timestamp in Indochina Time */
  time: string;
  hourLabel: string;
  precipMm: number | null;
  precipChance: number | null;
  tempC: number | null;
}

export interface WeatherResponse {
  provider: "open-meteo";
  configured: boolean;
  generatedAt: string;
  detail: string;
  points: WeatherPoint[];
  attribution: string;
}

export interface Holiday {
  date: string;
  name: string;
  nameEn: string;
  localName: string | null;
  type: string;
  nationwide: boolean;
}

export interface HolidaysResponse {
  provider: "nager" | "none";
  configured: boolean;
  generatedAt: string;
  year: number;
  detail: string;
  holidays: Holiday[];
  attribution: string;
}

export interface RoutePathResponse {
  provider: "osrm" | "none";
  configured: boolean;
  generatedAt: string;
  detail: string;
  route: {
    from: { id: string; name: string; center: [number, number] };
    to: { id: string; name: string; center: [number, number] };
    distanceKm: number;
    durationMin: number;
    /** [lat, lng] pairs ready for Leaflet */
    geometry: [number, number][];
  } | null;
  attribution: string;
}

export interface StatusResponse {
  generatedAt: string;
  providers: {
    id: string;
    name: string;
    configured: boolean;
    detail: string;
    docs?: string;
  }[];
}
