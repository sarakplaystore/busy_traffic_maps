/**
 * Greedy label placement for the map's city chips, done in CSS pixels.
 *
 * The caller supplies each label's anchor (world pixel at the current zoom,
 * same for every label so relative geometry is all that matters), an ordered
 * list of preferred offsets and an estimate of the label's size. A candidate is
 * rejected when it overlaps a placed label, overlaps a reserved box (the city
 * node itself), or leaves the visible map frame.
 *
 * The solve is deterministic, so chips never jump between renders, and it is
 * unit-tested in `labelLayout.test.ts` for phone and desktop frames.
 */

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Candidate {
  dx: number;
  dy: number;
}

export interface LabelRequest {
  id: string;
  /** anchor in world pixels */
  x: number;
  y: number;
  /** preferred offsets in CSS px, most wanted first */
  preferred: Candidate[];
  /** half width / half height of the rendered label box, CSS px */
  halfW: number;
  halfH: number;
}

export interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Placement {
  id: string;
  dx: number;
  dy: number;
  leader: boolean;
}

const MARGIN = 4;

export function boxFor(x: number, y: number, halfW: number, halfH: number, dx = 0, dy = 0): Box {
  const cx = x + dx;
  const cy = y + dy;
  return {
    left: cx - halfW - MARGIN,
    right: cx + halfW + MARGIN,
    top: cy - halfH - MARGIN,
    bottom: cy + halfH + MARGIN,
  };
}

export function intersects(a: Box, b: Box): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

export function insideFrame(b: Box, f: Frame): boolean {
  return b.left >= f.left && b.right <= f.right && b.top >= f.top && b.bottom <= f.bottom;
}

/** ordered ring candidates around an anchor, in CSS px */
export function ringCandidates(halfW: number, halfH: number): Candidate[] {
  const rx = halfW * 2 + 14;
  const ry = halfH * 2 + 12;
  const out: Candidate[] = [];
  for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const dirs: Candidate[] = [
      { dx: 0, dy: -ry * s },
      { dx: 0, dy: ry * s },
      { dx: rx * s, dy: 0 },
      { dx: -rx * s, dy: 0 },
      { dx: rx * s, dy: -ry * s },
      { dx: -rx * s, dy: -ry * s },
      { dx: rx * s, dy: ry * s },
      { dx: -rx * s, dy: ry * s },
      { dx: rx * s * 0.75, dy: -ry * s * 0.75 },
      { dx: -rx * s * 0.75, dy: ry * s * 0.75 },
    ];
    out.push(...dirs);
  }
  return out;
}

export function solveLabels(
  requests: LabelRequest[],
  frame: Frame,
  nodeRadius = 7,
): Placement[] {
  const placed: Box[] = [];
  const out: Placement[] = [];

  for (const req of requests) {
    placed.push(boxFor(req.x, req.y, nodeRadius, nodeRadius));
  }

  for (const req of requests) {
    const candidates: Candidate[] = [];
    const seen = new Set<string>();
    for (const c of [...req.preferred, ...ringCandidates(req.halfW, req.halfH)]) {
      const key = `${Math.round(c.dx)},${Math.round(c.dy)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push(c);
    }

    let chosen: Candidate | null = null;
    let chosenBox: Box | null = null;
    let fallback: Candidate = { dx: 0, dy: 0 };

    for (const c of candidates) {
      const box = boxFor(req.x, req.y, req.halfW, req.halfH, c.dx, c.dy);
      if (!insideFrame(box, frame)) continue;
      if (placed.some((p) => intersects(box, p))) continue;
      chosen = c;
      chosenBox = box;
      break;
    }

    if (!chosen || !chosenBox) {
      // no clean slot: pick the free-est candidate and accept an overlap
      let best = Infinity;
      for (const c of candidates) {
        const box = boxFor(req.x, req.y, req.halfW, req.halfH, c.dx, c.dy);
        let cost = 0;
        for (const p of placed) {
          const ox = Math.min(box.right, p.right) - Math.max(box.left, p.left);
          const oy = Math.min(box.bottom, p.bottom) - Math.max(box.top, p.top);
          if (ox > 0 && oy > 0) cost += ox * oy;
        }
        if (!insideFrame(box, frame)) cost += 1e6;
        if (cost < best) {
          best = cost;
          fallback = c;
        }
      }
      chosen = fallback;
      chosenBox = boxFor(req.x, req.y, req.halfW, req.halfH, chosen.dx, chosen.dy);
    }

    placed.push(chosenBox);
    out.push({
      id: req.id,
      dx: chosen.dx,
      dy: chosen.dy,
      leader: Math.abs(chosen.dx) > req.halfW * 0.4 || Math.abs(chosen.dy) > req.halfH * 0.4,
    });
  }
  return out;
}

/** rough width of a chip label including the dot, value and padding */
export function estimateChip(name: string, fontPx: number): { w: number; h: number } {
  const digit = fontPx * 0.62;
  const glyph = fontPx * 0.56;
  const w = 10 + 14 + 4 + name.length * glyph + 6 + 3 * digit + 10;
  return { w, h: fontPx * 1.9 + 4 };
}
