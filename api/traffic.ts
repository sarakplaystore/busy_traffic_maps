/**
 * GET /api/traffic?points=lng,lat,label;lng,lat,label
 *
 * Real measured traffic flow with no key, account or subscription needed.
 * TomTom is preferred when a key is configured (one request per map tile
 * covers every probe in that tile); HERE Traffic v7 is the keyed alternative.
 * With no key at all the route reads Waze's public live-map jam segments —
 * real driver reports — so the app works out of the box.
 *
 * A probe only gets a sample when a provider actually measured it: Waze
 * reports speeds on jammed stretches, so probes further than 1.2 km from any
 * live jam stay unmeasured (grey, "no data"). If every source fails the route
 * returns an empty sample list with the failure in `detail` — the UI then
 * shows "unmeasured" instead of inventing values.
 */
import {
  clamp,
  env,
  fetchJson,
  json,
  q,
  send,
  type ApiRequest,
  type ApiResponse,
} from "./_lib/http.js";
import {
  bboxOfPoints,
  distanceToJamM,
  fetchWazeFeed,
  jamFreeFlowKmh,
  jamSpeedKmh,
  splitBox,
} from "./_lib/waze.js";
import type {
  FlowLevel,
  TrafficResponse,
  TrafficSample,
} from "../shared/api-types.js";

const TOMTOM_BASE = "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute";
const HERE_BASE = "https://data.traffic.hereapi.com/v7/flow";

interface Probe {
  id: string;
  lng: number;
  lat: number;
  label: string;
}

const TILE = 0.04; // ~4.4 km tile: one request per tile
const ZOOM = 12;
const MAX_TILES = 26;

function parseProbes(raw: string | undefined): Probe[] {
  if (!raw) return [];
  return raw
    .split(";")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, i) => {
      const [lng, lat, label] = chunk.split(",");
      const x = Number(lng);
      const y = Number(lat);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { id: `p${i}`, lng: x, lat: y, label: (label ?? "").trim() || `${x.toFixed(4)},${y.toFixed(4)}` };
    })
    .filter((p): p is Probe => p !== null);
}

function levelFromRatio(ratio: number): FlowLevel {
  if (ratio >= 0.85) return "free";
  if (ratio >= 0.6) return "slow";
  if (ratio >= 0.4) return "heavy";
  return "severe";
}

function tileOf(p: Probe): string {
  return `${Math.floor(p.lng / TILE)}:${Math.floor(p.lat / TILE)}`;
}

function tomtomEnabled(): boolean {
  return Boolean(env("TOMTOM_API_KEY"));
}

function hereEnabled(): boolean {
  return Boolean(env("HERE_API_KEY"));
}

interface TomTomSegment {
  currentSpeed?: number;
  freeFlowSpeed?: number;
  confidence?: number;
  roadClosure?: boolean;
}

async function sampleTomTom(
  probes: Probe[],
  key: string,
): Promise<{ samples: TrafficSample[]; detail: string; ok: boolean }> {
  // one request per cluster; each response is a flow segment near the probe
  const byTile = new Map<string, Probe[]>();
  for (const p of probes) {
    const tile = tileOf(p);
    const list = byTile.get(tile) ?? [];
    list.push(p);
    byTile.set(tile, list);
  }
  const tiles = [...byTile.entries()].slice(0, MAX_TILES);

  const samples: TrafficSample[] = [];
  let failures = 0;
  let firstError = "";

  await Promise.all(
    tiles.map(async ([, group]) => {
      const probe = group[0];
      const url =
        `${TOMTOM_BASE}/${ZOOM}/json?` +
        `point=${probe.lat},${probe.lng}&unit=KMPH&thickness=4&key=${encodeURIComponent(key)}`;
      const res = await fetchJson<{ flowSegmentData?: TomTomSegment }>(url, {
        headers: { "User-Agent": "busy-traffic-maps/2.0" },
        timeoutMs: 8000,
      });
      if (!res.ok) {
        failures++;
        if (!firstError) firstError = res.error;
        return;
      }
      const seg = res.data.flowSegmentData;
      if (!seg || typeof seg.currentSpeed !== "number" || typeof seg.freeFlowSpeed !== "number") {
        failures++;
        if (!firstError) firstError = "response missing flowSegmentData";
        return;
      }
      const free = Math.max(1, seg.freeFlowSpeed);
      const ratio = clamp(seg.currentSpeed / free, 0, 1.5);
      for (const p of group) {
        samples.push({
          id: p.id,
          name: p.label,
          center: [p.lng, p.lat],
          speedKmh: Math.round(seg.currentSpeed),
          freeFlowKmh: Math.round(free),
          ratio: Number(ratio.toFixed(3)),
          level: levelFromRatio(ratio),
          congested: ratio < 0.7,
          confidence: typeof seg.confidence === "number" ? seg.confidence : 0.5,
          source: "tomtom",
        });
      }
    }),
  );

  return {
    ok: samples.length > 0,
    samples,
    detail:
      failures === 0
        ? `${tiles.length} tiles sampled`
        : `${tiles.length - failures}/${tiles.length} tiles sampled (${firstError})`,
  };
}

interface HereFlowResult {
  location?: {
    description?: string;
    shape?: { links?: { points?: { lat: number; lng: number }[] }[] };
  };
  currentFlow?: {
    speed?: number;
    freeFlow?: number;
    jamFactor?: number;
    confidence?: number;
  };
}

async function sampleHere(
  probes: Probe[],
  key: string,
): Promise<{ samples: TrafficSample[]; detail: string; ok: boolean }> {
  const samples: TrafficSample[] = [];
  let failures = 0;
  let firstError = "";
  const limited = probes.slice(0, 60);

  await Promise.all(
    limited.map(async (p) => {
      const url =
        `${HERE_BASE}?` +
        `in=circle:${p.lat.toFixed(5)},${p.lng.toFixed(5)};60&locationReferencing=shape&` +
        `apiKey=${encodeURIComponent(key)}`;
      const res = await fetchJson<{ results?: HereFlowResult[] }>(url, {
        headers: { "User-Agent": "busy-traffic-maps/2.0" },
        timeoutMs: 8000,
      });
      if (!res.ok) {
        failures++;
        if (!firstError) firstError = res.error;
        return;
      }
      const flow = res.data.results?.[0]?.currentFlow;
      if (!flow || typeof flow.speed !== "number" || typeof flow.freeFlow !== "number") {
        failures++;
        return;
      }
      const free = Math.max(1, flow.freeFlow);
      const ratio = clamp(flow.speed / free, 0, 1.5);
      samples.push({
        id: p.id,
        name: p.label,
        center: [p.lng, p.lat],
        speedKmh: Math.round(flow.speed),
        freeFlowKmh: Math.round(free),
        ratio: Number(ratio.toFixed(3)),
        level: levelFromRatio(ratio),
        congested: ratio < 0.7,
        confidence: typeof flow.confidence === "number" ? flow.confidence : 0.5,
        source: "here",
      });
    }),
  );

  return {
    ok: samples.length > 0,
    samples,
    detail:
      failures === 0
        ? `${samples.length} probes sampled`
        : `${samples.length}/${limited.length} probes sampled${firstError ? ` (${firstError})` : ""}`,
  };
}

/** Probes within this distance of a live jam segment inherit its measurement. */
const WAZE_MATCH_M = 1200;

/**
 * Keyless fallback: match each probe to the nearest live Waze jam segment
 * (the feed only publishes speeds where drivers actually are — jammed
 * stretches), deriving free flow from the jam's own delay figure. Probes with
 * no jam within WAZE_MATCH_M stay unmeasured; nothing is interpolated.
 */
async function sampleWaze(
  probes: Probe[],
): Promise<{ samples: TrafficSample[]; detail: string; ok: boolean }> {
  const bbox = bboxOfPoints(probes);
  const boxes = bbox ? splitBox(bbox, 2, 2) : [];
  const feed = await fetchWazeFeed(boxes, "traffic");

  if (feed.answered === 0 && feed.errors.length > 0) {
    return {
      ok: false,
      samples: [],
      detail: `Waze live-map feed unreachable (${feed.errors[0]})`,
    };
  }

  const samples: TrafficSample[] = [];
  for (const p of probes) {
    let nearest: { dist: number; jam: (typeof feed.jams)[number] } | null = null;
    for (const jam of feed.jams) {
      const dist = distanceToJamM(p.lng, p.lat, jam);
      if (dist === null) continue;
      if (!nearest || dist < nearest.dist) nearest = { dist, jam };
    }
    if (!nearest || nearest.dist > WAZE_MATCH_M) continue;

    const speed = jamSpeedKmh(nearest.jam);
    if (speed === null || speed <= 0) continue;
    const free = jamFreeFlowKmh(nearest.jam, speed);
    if (free === null) continue;

    const ratio = clamp(speed / free, 0, 1.5);
    samples.push({
      id: p.id,
      name: p.label,
      center: [p.lng, p.lat],
      speedKmh: Math.round(speed),
      freeFlowKmh: Math.round(free),
      ratio: Number(ratio.toFixed(3)),
      level: levelFromRatio(ratio),
      congested: ratio < 0.7,
      // confidence reflects how close the probe sits to the reported jam
      confidence: nearest.dist <= 300 ? 0.9 : nearest.dist <= 700 ? 0.7 : 0.5,
      source: "waze",
    });
  }

  const partial =
    feed.errors.length > 0 ? ` · ${feed.errors.length} tile(s) failed` : "";
  return {
    ok: true,
    samples,
    detail:
      `${samples.length} probe(s) within ${(WAZE_MATCH_M / 1000).toFixed(1)} km of ` +
      `${feed.jams.length} live jam segment(s)${partial}`,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === "OPTIONS") {
    send(res, json({}, 204, "no-store"));
    return;
  }

  const probes = parseProbes(q(req, "points"));
  const region = q(req, "region") ?? "cambodia";
  const generatedAt = new Date().toISOString();

  // default attribution is the keyless path; keyed providers override it below
  const base: Omit<TrafficResponse, "source" | "provider" | "configured" | "detail" | "samples" | "summary"> = {
    generatedAt,
    region,
    attribution: "Traffic flow © Waze driver reports",
  };

  if (probes.length === 0) {
    send(
      res,
      json(
        {
          ...base,
          source: "none",
          provider: "none",
          configured: true,
          attribution: tomtomEnabled() || hereEnabled() ? "Traffic flow © TomTom / HERE" : base.attribution,
          detail: "no probe points supplied",
          samples: [],
          summary: { measured: 0, congested: 0, avgRatio: null, avgSpeedKmh: null, worst: null },
        } satisfies TrafficResponse,
        400,
      ),
    );
    return;
  }

  let result: { samples: TrafficSample[]; detail: string; ok: boolean; provider: string; source: TrafficResponse["source"] } | null =
    null;

  const tomtomKey = env("TOMTOM_API_KEY");
  const hereKey = env("HERE_API_KEY");

  if (tomtomKey) {
    const r = await sampleTomTom(probes, tomtomKey);
    result = { ...r, provider: "TomTom Traffic Flow", source: "tomtom" };
  }
  if ((!result || !result.ok) && hereKey) {
    const r = await sampleHere(probes, hereKey);
    if (r.ok || !result) result = { ...r, provider: "HERE Traffic v7", source: "here" };
  }
  if (!result || !result.ok) {
    // keyless default: Waze's public live-map feed, no account required
    const r = await sampleWaze(probes);
    result = { ...r, provider: "Waze live map", source: "waze" };
  }

  const attribution =
    result.source === "tomtom"
      ? "Traffic flow © TomTom"
      : result.source === "here"
        ? "Traffic flow © HERE"
        : "Traffic flow © Waze driver reports";

  const measured = result.samples.length;
  const avgRatio = measured ? result.samples.reduce((s, x) => s + x.ratio, 0) / measured : null;
  const avgSpeed = measured ? result.samples.reduce((s, x) => s + x.speedKmh, 0) / measured : null;
  const worst = [...result.samples].sort((a, b) => a.ratio - b.ratio)[0]?.name ?? null;

  const payload: TrafficResponse = {
    ...base,
    attribution,
    source: result.source,
    provider: result.provider,
    configured: true,
    detail: result.detail,
    samples: result.samples,
    summary: {
      measured,
      congested: result.samples.filter((s) => s.congested).length,
      avgRatio: avgRatio === null ? null : Number(avgRatio.toFixed(3)),
      avgSpeedKmh: avgSpeed === null ? null : Math.round(avgSpeed),
      worst,
    },
  };

  send(res, json(payload, 200, "s-maxage=45, stale-while-revalidate=120"));
}
