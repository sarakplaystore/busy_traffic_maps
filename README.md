# Cambodia Traffic Monitor · ចរាចរណ៍កម្ពុជា

A real-data traffic map for Cambodia: measured flow on national road
corridors, live incidents, current weather and rain forecasts, and a trip
planner built on the OSRM road network — in English and Khmer.

**Free end to end: no API key, no account, no subscription to see traffic.**
The **Live (Waze) view** streams real-time traffic straight from Waze's
official map embed — nothing to sign up for. Weather, holidays, routing and
the basemap are open services. Typed measurements (probe speeds, road stats,
incident list) light up automatically if you ever add a free TomTom/HERE key —
purely an optional upgrade, never a requirement.

Nothing is simulated. Every congestion value is a provider measurement; a
point the provider did not measure is drawn grey and labelled **no data**.

> _Screenshots below were captured from the previous demo build; the current
> build shows provider-backed values or an explicit "no data" state._

![Overview](docs/screenshot-overview.png)
![Phone view](docs/screenshot-phone.png)

## Data sources (all real)

| Layer | Provider | Key needed | Notes |
| --- | --- | --- | --- |
| Live traffic view | [Waze official Live Map iframe](https://developers.google.com/waze/iframe) | none | real-time traffic colours and closures in the visitor's browser; shown by default when no key is set |
| Traffic flow (typed) | [TomTom Traffic Flow](https://developer.tomtom.com/traffic-api/documentation/traffic-flow) or [HERE Traffic v7](https://www.here.com/docs/bundle/traffic-api-v7-api-reference) | `TOMTOM_API_KEY` or `HERE_API_KEY` (optional, free tiers) | one request per 0.04° tile measures every probe; without a key the typed panels honestly show **no data** |
| Incidents (typed) | TomTom Traffic Incidents | `TOMTOM_API_KEY` (optional, free tier) | accidents, roadworks, closures, hazards, jams |
| Weather & rain | [Open-Meteo](https://open-meteo.com/) | none | current conditions + hourly rain probability, 25 provinces |
| Public holidays | [Nager.Date](https://date.nager.at/) | none | official Cambodian holidays |
| Routing | [OSRM](https://project-osrm.org/) (OpenStreetMap) | none | real driving distance, duration and geometry |
| Basemap | CARTO tiles (OpenStreetMap data) | none | dark / light |

**No key is required to deploy or to see live traffic.** The default
deployment runs entirely on keyless providers, with the Live (Waze) view as
the real-time traffic layer. Adding `TOMTOM_API_KEY` / `HERE_API_KEY` later
switches the typed panels on — no code changes, just redeploy. Keys are read
**only** inside the serverless functions under `api/`; the browser never sees
them, and every response is typed by `shared/api-types.ts`.

### Honest degradation

- No key → the typed traffic panels show **no data**, never estimates. The
  Live (Waze) view (official embed, opened by default on first visit) shows
  real-time traffic in the meantime. Waze's own data feed is protected by
  reCAPTCHA and refuses server-side requests, so nothing is scraped.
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
- **Live (Waze) view** — one click (or first visit) covers the map with
  Waze's official real-time embed: traffic colours, jams and closures, keyed
  to nothing. Close it to return to the measured network.
- **Incidents** — TomTom incident feed with category filters, plus the official
  public-holiday list (empty with an honest note until a key is set).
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
| Live traffic | map, top right | open/close the keyless Waze real-time view (opens by default on first visit) |
| Layers | map, top right | show/hide corridors, probe points, incidents |
| ‹ / › | map edge | collapse or reopen the side panel |
| any road / probe / province / incident | map, lists, search | detail drawer with the raw provider values |

`/` focuses search. Search understands road codes (`NH4`), Khmer names
(`មុនីវង្ស`), city names, provinces and incident text.

## Run locally

```bash
npm install
cp .env.example .env      # no key needed — keys only enable typed panels
npm run dev               # http://localhost:5173 — Vite also serves api/*.ts
npm run build             # type-check (app + api + shared) and build to dist/
npm test                  # label layout + data-integrity checks
```

`npm run dev` runs the same serverless handlers as production through a small
middleware in `vite.config.ts`, so `/api/*` behaves identically locally (env
vars are read from `.env`). Weather, holidays, routing and the Live (Waze)
view work with no key; typed traffic and incidents light up if `.env` carries
a key.

## Deploy

`vercel.json` builds the Vite app to `dist/` and exposes `api/*.ts` as
functions. The SPA rewrite excludes `/api/` so the functions are reachable.

**No environment variables are required.** Push and deploy: the Live (Waze)
view and every open service work immediately.

Optionally add a key in **Project → Settings → Environment Variables** as an
upgrade (broader road coverage from licensed providers):

```
TOMTOM_API_KEY = <your key>       # optional
HERE_API_KEY = <your key>         # optional, flow only
```

then redeploy. `/api/status` reports which provider is active for each layer.
Keys are never entered into or exposed by the browser UI.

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
- The Live (Waze) view uses Waze's [official iframe embed](https://developers.google.com/waze/iframe)
  (`embed.waze.com`, no authentication). Waze's raw data feed is guarded by
  reCAPTCHA and rejects server-side requests, so the server never scrapes it —
  typed panels come only from licensed keyed providers.
- Attribution is rendered in the Overview footer: Live map © Waze, TomTom/HERE
  (when a key is configured), Open-Meteo (CC-BY 4.0), Nager.Date,
  OSRM/OpenStreetMap (ODbL), CARTO.
