/**
 * Server-side helpers for the data endpoints under /api.
 *
 * Everything here runs on Vercel (Node 20+). Provider API keys never reach the
 * browser: the front end only ever talks to these routes.
 */

export interface JsonResult {
  status: number;
  body: unknown;
  cache?: string;
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function json(body: unknown, status = 200, cache = "no-store"): JsonResult {
  return { status, body, cache };
}

export async function fetchJson<T = unknown>(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<{ ok: true; data: T; status: number } | { ok: false; error: string; status: number }> {
  const { timeoutMs = 9000, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...rest, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, error: `upstream ${res.status}: ${text.slice(0, 180)}`, status: res.status };
    }
    try {
      return { ok: true, data: JSON.parse(text) as T, status: res.status };
    } catch {
      return { ok: false, error: "upstream returned non-JSON", status: 502 };
    }
  } catch (err) {
    const message = err instanceof Error ? (err.name === "AbortError" ? "upstream timeout" : err.message) : "network error";
    return { ok: false, error: message, status: 504 };
  } finally {
    clearTimeout(timer);
  }
}

/** small deterministic hash used to average tiles into a stable sampled grid */
export function hash01(...parts: (string | number)[]): number {
  let h = 2166136261;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export interface ProviderStatus {
  id: "tomtom" | "here" | "open-meteo" | "nager" | "osrm" | "osm";
  name: string;
  configured: boolean;
  ok: boolean;
  detail: string;
  url?: string;
}

/** Vercel Node function signature (kept dependency-free) */
export interface ApiRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  url?: string;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

export function send(res: ApiResponse, result: JsonResult): void {
  res.status(result.status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", result.cache ?? "no-store");
  for (const [k, v] of Object.entries(CORS_HEADERS)) res.setHeader(k, v);
  res.json(result.body);
}

export function q(req: ApiRequest, key: string): string | undefined {
  const v = req.query?.[key];
  return Array.isArray(v) ? v[0] : v;
}
