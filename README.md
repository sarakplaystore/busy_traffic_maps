# Cambodia Traffic Monitor · ចរាចរណ៍កម្ពុជា

A real-data traffic map for Cambodia: measured flow on national road
corridors, live incidents, current weather and rain forecasts, and a trip
planner built on the OSRM road network — in English and Khmer.

Nothing is simulated. Every congestion value is a provider measurement; a
point the provider did not measure is drawn grey and labelled **no data**.

> _Screenshots below were captured from the previous demo build; the current
> build shows provider-backed values or an explicit "no data" state._

![Overview](docs/screenshot-overview.png)
![Phone view](docs/screenshot-phone.png)

## Data sources (all real)

| Layer | Provider | Key needed | Notes |
| --- | --- | --- | --- |
| Traffic flow | [TomTom Traffic Flow](https://developer.tomtom.com/traffic-api/documentation/traffic-flow) (fallback: [HERE Traffic v7](https://www.here.com/docs/bundle/traffic-api-v7-api-reference)) | `TOMTOM_API_KEY` or `HERE_API_KEY` | one request per 0.04° tile, 46 probe points nationwide |
| Incidents | TomTom Traffic Incidents | `TOMTOM_API_KEY` | accidents, roadworks, closures, hazards, jams |
| Weather & rain | [Open-Meteo](https://open-meteo.com/) | none | current conditions + hourly rain probability, 25 provinces |
| Public holidays | [Nager.Date](https://date.nager.at/) | none | official Cambodian holidays |
| Routing | [OSRM](https://project-osrm.org/) (OpenStreetMap) | none | real driving distance, duration and geometry |
| Basemap | CARTO tiles (OpenStreetMap data) | none | dark / light |

Keys are read **only** inside the serverless functions under `api/`. The
browser never sees them, and every response is typed by
`shared/api-types.ts`.

### Honest degradation

- No `TOMTOM_API_KEY` → `/api/traffic` answers `configured:false` with an empty
  sample list, and the UI shows "Live traffic needs a key" instead of numbers.
- Roads, junctions and provinces without a measurement are drawn grey
  (dashed), given a **No data** pill, and excluded from every average.
- Incidents, holidays and weather show an "unavailable" note when their
  provider fails — they are never filled with sample events.
- The header badge reads **REAL DATA** once a flow provider answers, and
  **NO FLOW FEED** until then.
- There is no forecast of future congestion: only Open-Meteo's own hourly rain
  forecast is charted, and travel time is either the measured corridor speed or
  the router's free-flow estimate, labelled as such.

## What it does

- **Network map** — NH1–NH7 and NH48 corridors, with measured stretches drawn
  in provider colours and unmeasured stretches dashed grey. Probe points open a
  detail drawer with speed, free-flow speed, provider confidence and rain.
- **Overview** — mean measured speed ratio, probe coverage, congested probes,
  slowest measured point, slowest province, corridors with data, rainfall
  forecast for Phnom Penh, next public holiday and source attribution.
- **Roads** — every corridor with measured speed, % of free flow, probe count
  and slow spots with km markers; filter to "measured only".
- **Hotspots** — slowest junctions measured right now and province rankings
  (temperature and rain flags come from Open-Meteo).
- **Incidents** — TomTom incident feed with category filters, plus the official
  public-holiday list.
- **Trip planner** — OSRM distance/duration between any two provinces, corridor
  loads measured right now and the resulting travel-time estimate.
- **Time machine** — replays only the measurements recorded during your
  session. It cannot show the future, and it says so.

## Using the UI

| Control | Where | What it does |
| --- | --- | --- |
| ↻ refresh | top right | re-fetch every provider immediately (auto-refresh: 90 s traffic, 3 min incidents, 10 min weather) |
| ▶ / −15m · +15m | time machine | replay the readings recorded this session |
| Live | time machine | back to the current reading |
| globe + EN/ខ្ម | top right | switch the whole interface between English and Khmer |
| ☾ / ☀ | top right | dark or light basemap |
| Layers | map, top right | show/hide corridors, probe points, incidents |
| ‹ / › | map edge | collapse or reopen the side panel |
| any road / probe / province / incident | map, lists, search | detail drawer with the raw provider values |

`/` focuses search. Search understands road codes (`NH4`), Khmer names
(`មុនីវង្ស`), city names, provinces and incident text.

## Run locally

```bash
npm install
cp .env.example .env      # optional: add TOMTOM_API_KEY for live flow
npm run dev               # http://localhost:5173 — Vite also serves api/*.ts
npm run build             # type-check (app + api + shared) and build to dist/
npm test                  # label layout + data-integrity checks
```

`npm run dev` runs the same serverless handlers as production through a small
middleware in `vite.config.ts`, so `/api/*` behaves identically locally (env
vars are read from `.env`). Weather, holidays and routing work with no key.

## Deploy

`vercel.json` builds the Vite app to `dist/` and exposes `api/*.ts` as
functions. The SPA rewrite excludes `/api/` so the functions are reachable.
Add the key in **Project → Settings → Environment Variables**:

```
TOMTOM_API_KEY = <your key>
```

then redeploy. `/api/status` reports which providers are configured. When a
required key is missing, the Overview shows an **Add key in Vercel** action and
provider links; the setup card disappears once the status endpoint confirms the
key is configured. Keys are never entered into or exposed by the browser UI.

## API

| Route | Query | Returns |
| --- | --- | --- |
| `GET /api/traffic` | `points=lng,lat,id;…` | measured speed, free-flow speed, ratio, level, confidence per probe |
| `GET /api/incidents` | `flow=1` (optional) | incidents inside Cambodia, mapped to categories |
| `GET /api/weather` | `points=lat,lng,id;…` | current conditions + 12-hour hourly rain forecast |
| `GET /api/holidays` | `year=YYYY` | official public holidays |
| `GET /api/route` | `from=lat,lng&to=lat,lng` | OSRM distance, duration and geometry |
| `GET /api/status` | – | which providers are configured and answering |

## Test

```bash
npm test
```

- `src/lib/labelLayout.test.ts` — city labels never overlap or leave the frame
  at phone, tablet and desktop sizes.
- `shared/api.test.ts` — data integrity: no provider means every value is
  `null`/unmeasured, thresholds match the documented cut-offs, travel time only
  falls back to the router when nothing was measured, and probe ids are unique.

## Stack

React 18 · TypeScript · Vite · Leaflet / react-leaflet · Vercel Functions
(`api/`) · CARTO basemap tiles · self-hosted IBM Plex Sans, Noto Sans Khmer and
JetBrains Mono.

## Notes

- Road centrelines in `src/data/geo.ts` are approximate visual alignments; they
  are used to place probe points on the provider grid, not as survey geometry.
  Distances come from OSRM, not from those lines.
- Probe points are fixed landmarks (bridges, markets, junctions, border gates)
  and corridor waypoints every ~25 % of a road's length.
- Basemap tiles and provider calls need outbound network access. Without it the
  app keeps drawing the network and labels every layer as unavailable.
- Attribution is rendered in the Overview footer: TomTom/HERE, Open-Meteo
  (CC-BY 4.0), Nager.Date, OSRM/OpenStreetMap (ODbL), CARTO.
