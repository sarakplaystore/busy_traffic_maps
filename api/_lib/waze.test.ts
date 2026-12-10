/**
 * Checks for the keyless Waze feed client. Run with `npm test`.
 *
 * The geometry and derivation helpers decide whether a probe point receives a
 * real measurement or stays unmeasured, so they are pinned here with known
 * values: no network calls, no fixtures from live responses — just the rules.
 */
import {
  bboxOfPoints,
  distanceToJamM,
  humanizeWazeLabel,
  jamFreeFlowKmh,
  jamSpeedKmh,
  splitBox,
  wazeAlertCategory,
  wazeLiveMapUrl,
  type WazeJam,
} from "./waze.js";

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

const jam = (over: Partial<WazeJam>): WazeJam => ({
  id: "j1",
  line: [],
  speed: null,
  speedKph: null,
  length: null,
  delay: null,
  level: null,
  street: "",
  city: "",
  startNode: "",
  endNode: "",
  updateMillis: null,
  ...over,
});

const line = (pts: [number, number][]) => pts.map(([x, y]) => ({ x, y }));

check("splitBox tiles the box without gaps (unpadded)", () => {
  const box = { minLng: 102.3, minLat: 9.9, maxLng: 107.7, maxLat: 14.7 };
  const cells = splitBox(box, 3, 2, 0);
  assert(cells.length === 6, `expected 6 cells, got ${cells.length}`);
  const lons = new Set(cells.map((c) => `${c.minLng}:${c.maxLng}`));
  const lats = new Set(cells.map((c) => `${c.minLat}:${c.maxLat}`));
  assert(lons.size === 3, "3 longitude columns");
  assert(lats.size === 2, "2 latitude rows");
  assert(Math.min(...cells.map((c) => c.minLng)) === box.minLng, "covers west edge");
  assert(Math.max(...cells.map((c) => c.maxLng)) === box.maxLng, "covers east edge");
  assert(Math.min(...cells.map((c) => c.minLat)) === box.minLat, "covers south edge");
  assert(Math.max(...cells.map((c) => c.maxLat)) === box.maxLat, "covers north edge");
});

check("splitBox pads each cell so bordering items are fetched too", () => {
  const box = { minLng: 104, minLat: 11, maxLng: 105, maxLat: 12 };
  const [cell] = splitBox(box, 2, 2, 0.03);
  assert(cell.minLng < 104 && cell.maxLng > 104.5, "padded longitudinally");
  assert(cell.minLat < 11, "padded latitudinally");
});

check("bboxOfPoints bounds the probes (and rejects nothing finite)", () => {
  const b = bboxOfPoints([
    { lng: 104.9, lat: 11.5 },
    { lng: 103.5, lat: 13.4 },
  ]);
  if (!b) throw new Error("bbox exists");
  assert(b.minLng === 103.5 && b.maxLng === 104.9, "lng bounds");
  assert(b.minLat === 11.5 && b.maxLat === 13.4, "lat bounds");
  assert(bboxOfPoints([]) === null, "empty list has no bbox");
});

check("distanceToJamM measures probe-to-jam distance in metres", () => {
  // horizontal jam at lat 11.55 spanning lng 104.9–104.95
  const j = jam({ line: line([[104.9, 11.55], [104.95, 11.55]]) });
  const on = distanceToJamM(104.92, 11.55, j);
  assert(on !== null && on < 1, `probe on the jam should be ~0 m, got ${on}`);
  const north = distanceToJamM(104.92, 11.56, j);
  // 0.01° of latitude ≈ 1113 m
  assert(north !== null && north > 1100 && north < 1130, `expected ≈1113 m, got ${north}`);
  const beyond = distanceToJamM(104.99, 11.55, j);
  assert(beyond !== null && beyond > 3000, "distance past the segment end is measured to the end");
  assert(distanceToJamM(104.92, 11.55, jam({ line: [] })) === null, "geometry-less jam → null");
});

check("jamSpeedKmh prefers km/h and converts m/s otherwise", () => {
  assert(jamSpeedKmh(jam({ speed: 10 })) === 36, "10 m/s → 36 km/h");
  assert(jamSpeedKmh(jam({ speed: 0 })) === 0, "standstill is a real 0");
  assert(jamSpeedKmh(jam({ speedKph: 25, speed: 10 })) === 25, "explicit km/h wins");
  assert(jamSpeedKmh(jam({})) === null, "no speed field → null");
});

check("jamFreeFlowKmh derives free flow from the jam's own delay", () => {
  // 1000 m at 36 km/h (10 m/s) takes 100 s; 40 s of delay ⇒ free flow 60 s ⇒ 60 km/h
  const free = jamFreeFlowKmh(jam({ length: 1000, delay: 40, speed: 10 }), 36);
  assert(free !== null && Math.abs(free - 60) < 0.5, `expected ≈60 km/h, got ${free}`);
  assert(jamFreeFlowKmh(jam({ length: 1000, delay: 0, speed: 10 }), 36) === null, "no delay → null");
  assert(jamFreeFlowKmh(jam({ length: 0, delay: 40, speed: 10 }), 36) === null, "no length → null");
  assert(jamFreeFlowKmh(jam({ length: 1000, delay: 1000, speed: 10 }), 36) === null, "delay longer than the trip → null");
  // absurdly fast derivation (>160 km/h) is rejected instead of shown
  const wild = jamFreeFlowKmh(jam({ length: 1000, delay: 99, speed: 55 }), 198);
  assert(wild === null || wild <= 160, "implausible free flow rejected");
});

check("humanizeWazeLabel reads like a title", () => {
  assert(humanizeWazeLabel("ACCIDENT_MAJOR") === "Accident major", "underscored caps");
  assert(humanizeWazeLabel("road_closed") === "Road closed", "lowercase");
  assert(humanizeWazeLabel("") === "Incident", "empty falls back");
});

check("wazeAlertCategory maps Waze types onto incident categories", () => {
  assert(wazeAlertCategory("ACCIDENT") === "accident", "accident");
  assert(wazeAlertCategory("ACCIDENT_FATAL") === "accident", "accident subtype");
  assert(wazeAlertCategory("WEATHERHAZARD") === "weather", "weather hazard is weather");
  assert(wazeAlertCategory("HAZARD") === "hazard", "hazard");
  assert(wazeAlertCategory("ROAD_CLOSED") === "closure", "closure");
  assert(wazeAlertCategory("CONSTRUCTION") === "construction", "construction");
  assert(wazeAlertCategory("JAM") === "jam", "jam");
  assert(wazeAlertCategory("POLICE") === "other", "police has no dedicated category");
});

check("wazeLiveMapUrl deep-links the public live map", () => {
  const url = wazeLiveMapUrl(11.5564, 104.9282);
  assert(url.includes("latlng=11.556400,104.928200"), `point in url: ${url}`);
  assert(url.startsWith("https://www.waze.com/live-map/"), "public live map host");
});

if (failures > 0) {
  console.error(`\n${failures} waze feed check(s) failed`);
  throw new Error("waze feed checks");
}
console.log("\nall waze feed checks passed");
