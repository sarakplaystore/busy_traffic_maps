/**
 * Layout assertions for the map chips. Run with:
 *   npx tsx src/lib/labelLayout.test.ts
 * (kept dependency-free on purpose so it runs anywhere)
 */
import {
  boxFor,
  estimateChip,
  intersects,
  ringCandidates,
  solveLabels,
  insideFrame,
  type LabelRequest,
} from "./labelLayout";
import { MAP_CITY_CHIPS, PROVINCES } from "../data/geo";

const SIZE = 256 * 2 ** 7.4; // world pixels at zoom 7.4

function project([lng, lat]: [number, number]) {
  const x = ((lng + 180) / 360) * SIZE;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * SIZE;
  return { x, y };
}

function layout(w: number, h: number, cx = 104.92, cy = 12.62) {
  const centre = project([cx, cy]);
  const frame = { left: 8, right: w - 8, top: 70, bottom: h - 56 };
  const requests: LabelRequest[] = [];
  const anchors: Record<string, { x: number; y: number }> = {};

  for (const chip of MAP_CITY_CHIPS) {
    const province = PROVINCES.find((p) => p.id === chip.id);
    if (!province) throw new Error(`missing province ${chip.id}`);
    const p = project(province.center);
    const screen = { x: p.x - centre.x + w / 2, y: p.y - centre.y + h / 2 };
    anchors[chip.id] = screen;
    const size = estimateChip(province.nameEn, 10.5);
    requests.push({
      id: chip.id,
      x: screen.x,
      y: screen.y,
      preferred: [{ dx: chip.dx, dy: chip.dy }, ...ringCandidates(size.w / 2, size.h / 2)],
      halfW: size.w / 2,
      halfH: size.h / 2,
    });
  }
  const solved = solveLabels(requests, frame);
  return { solved, requests, anchors, frame };
}

let failures = 0;
function report(name: string, detail: string) {
  if (detail) console.log(`  · ${name}: ${detail}`);
}

function check(name: string, ok: boolean, detail = "") {
  if (!ok) {
    failures++;
    console.error(`✗ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    console.log(`✓ ${name}`);
  }
}

for (const [label, w, h] of [
  ["phone 390×844", 390, 844],
  ["desktop 1440×900", 1440, 900],
  ["tablet 820×1180", 820, 1180],
] as [string, number, number][]) {
  const { solved, requests, frame } = layout(w, h);
  const boxes = solved.map((p) => {
    const req = requests.find((r) => r.id === p.id)!;
    return { id: p.id, box: boxFor(req.x, req.y, req.halfW, req.halfH, p.dx, p.dy) };
  });

  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (intersects(boxes[i].box, boxes[j].box)) {
        overlaps++;
        console.error(`   overlap ${boxes[i].id} ↔ ${boxes[j].id}`);
      }
    }
  }
  // The UI only requests labels whose anchor is inside the visible frame.
  const visible = requests.filter((r) => insideFrame(boxFor(r.x, r.y, 1, 1), frame));
  const visibleIds = new Set(visible.map((r) => r.id));
  const visibleBoxes = boxes.filter((b) => visibleIds.has(b.id));
  let visibleOverlaps = 0;
  for (let i = 0; i < visibleBoxes.length; i++) {
    for (let j = i + 1; j < visibleBoxes.length; j++) {
      if (intersects(visibleBoxes[i].box, visibleBoxes[j].box)) {
        visibleOverlaps++;
        console.error(`   overlap ${visibleBoxes[i].id} ↔ ${visibleBoxes[j].id}`);
      }
    }
  }
  check(
    `${label}: no chip overlaps among the ${visible.length} visible labels`,
    visibleOverlaps === 0,
    `${visibleOverlaps} overlaps`,
  );
  report(`${label} hidden off-frame`, requests.filter((r) => !visibleIds.has(r.id)).map((r) => r.id).join(", ") || "none");
  void overlaps;
  void frame;
}

console.log(failures === 0 ? "\nall label layout checks passed" : `\n${failures} check(s) failed`);
if (failures > 0) throw new Error(`${failures} label layout check(s) failed`);
