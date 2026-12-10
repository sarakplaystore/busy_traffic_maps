# Cambodia Traffic Monitor · ចរាចរណ៍កម្ពុជា

A busy-traffic web map for Cambodia — national road corridors, live city
junctions, incidents, 24-hour congestion forecasts and a trip planner, in
English and Khmer.

![Overview](docs/screenshot-overview.png)
![Phone view](docs/screenshot-phone.png)

## What it does

- **Network map** — NH1–NH7 and NH48 corridors drawn as live load bands, plus
  69 monitored junctions in 25 provinces. Colour encodes congestion
  (light → severe); clicking a road, junction or province opens a detail drawer
  with a 24-hour forecast.
- **Overview** — national congestion index, speed, incident count, 12-hour
  forecast for Monivong Blvd, capital ranking and the busiest corridors.
- **Roads** — every corridor with speed, added delay, slow spots (km markers),
  sortable by load, delay or length.
- **Hotspots** — province rankings with 30-minute trend and monsoon rain flags.
- **Incidents** — live incident feed (works, flooding, collisions, breakdowns,
  checkpoints, convoys) plus a holiday/festival demand calendar.
- **Trip planner** — real road distances between provinces, departure-window
  comparison and route legs.
- **Time machine** — replay the next 12 hours, jump ±15 min / ±1 h, or go back
  to live. Language toggle (EN/ខ្មែរ) and dark/light basemap.

## Data model

This demo runs on a **deterministic traffic model** (`src/lib/sim.ts`), not a
live feed. Every value is a pure function of the simulated clock and area, so
the map is stable while you look at it and identical on reload. It models:

- weekday double-peak commuter demand and lighter weekend mornings,
- Khmer holidays (Khmer New Year, Pchum Ben, Water Festival, …),
- dry vs monsoon season, with seeded afternoon storm cells per city,
- border-gate, tourist-town and corridor demand profiles,
- seeded incidents inside rolling 3-hour windows, plus scheduled works.

The statically known geography lives in `src/data/geo.ts` — road alignments
(approximate centrelines), junctions with capacities, hotspots, 25 provinces and
festival dates. To wire a real source (Google/Bing/Mapbox traffic flow, TomTom,
HERE, or a municipal feed), replace the `buildSnapshot` inputs in
`src/lib/sim.ts` and keep the rest of the UI unchanged.

## Using the UI

| Control | Where | What it does |
| --- | --- | --- |
| ▶ / pause | time machine, top bar | replays the next 12 hours in 15-minute steps |
| −1h · −15m · +15m · +1h | time machine | shift the simulated clock |
| Live | far right of the time machine | back to the current time and real-time refresh |
| globe + EN/ខ្ម | top right | switch the whole interface between English and Khmer |
| ☾ / ☀ | top right | dark or light basemap |
| Layers | map, top right | show/hide corridors, junctions, incidents |
| "‹ / ›" | map edge | collapse or reopen the side panel |
| any road / junction / province | map, lists, search | opens the detail drawer with a 24-hour forecast |

`/` focuses search. Search understands road codes (`NH4`), Khmer names
(`មុនីវង្ស`), city names and provinces.

## Test

```bash
npm test   # label-layout checks: no chip overlaps / nothing off-frame
```

The map places city chips with a small greedy solver
(`src/lib/labelLayout.ts`). A headless test asserts zero overlaps and full
in-frame placement at phone, tablet and desktop sizes, so labels cannot drift
back into each other when the layout changes.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
```

## Stack

React 18 · TypeScript · Vite · Leaflet / react-leaflet · CARTO basemap tiles
(with an offline fallback grid) · self-hosted IBM Plex Sans, Noto Sans Khmer and
JetBrains Mono.

## Notes

- Road centrelines are hand-traced approximations for visualisation, not
  survey-grade geometry; distances are rounded real-world figures.
- Basemap tiles require network access to `*.basemaps.cartocdn.com`. Without
  it the app shows a "basemap offline" notice and keeps drawing the network.
- The header carries a **DEMO DATA** badge on purpose — nothing here is a
  claim about real-time conditions.
