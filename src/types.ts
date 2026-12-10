export type Lang = "en" | "km";

export type Selection =
  | { kind: "area"; id: string }
  | { kind: "city"; id: string }
  | { kind: "road"; id: string };

export type Tab = "dashboard" | "roads" | "hotspots" | "incidents" | "trip";

export interface LayerToggles {
  roads: boolean;
  hotspots: boolean;
  incidents: boolean;
}
