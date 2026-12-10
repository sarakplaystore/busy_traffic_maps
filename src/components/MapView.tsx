import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import {
  AREAS,
  CITIES,
  ROADS,
  levelColor,
  type Snapshot,
} from "../lib/sim";
import { CAMBODIA_BOUNDS, COUNTRY_OUTLINE, MAP_CITY_CHIPS, PROVINCES } from "../data/geo";
import { estimateChip, ringCandidates, solveLabels, type Candidate, type LabelRequest } from "../lib/labelLayout";
import type { Selection } from "../types";

const TILES = {
  dark: "https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png",
  light: "https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png",
};
const LABELS = {
  dark: "https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png",
  light: "https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png",
};

const COUNTRY_VIEW: { center: [number, number]; zoom: number } = {
  center: [12.62, 104.92],
  zoom: 7.4,
};

interface MapViewProps {
  snapshot: Snapshot;
  lang: "en" | "km";
  theme: "dark" | "light";
  selected: Selection | null;
  onSelect: (sel: Selection | null) => void;
  layers: { roads: boolean; hotspots: boolean; incidents: boolean };
}

type ViewStamp = { zoom: number; w: number; h: number; lat: number; lng: number };

/** publishes the map frame so overlays can do pixel-space layout */
function ViewWatcher({ onChange }: { onChange: (v: ViewStamp) => void }) {
  const map = useMap();
  useEffect(() => {
    const run = () => {
      const size = map.getSize();
      const c = map.getCenter();
      onChange({ zoom: map.getZoom(), w: size.x, h: size.y, lat: c.lat, lng: c.lng });
    };
    run();
    map.on("moveend zoomend resize", run);
    return () => {
      map.off("moveend zoomend resize", run);
    };
  }, [map, onChange]);
  return null;
}

function FitOnMount() {
  const map = useMap();
  useEffect(() => {
    const run = () => {
      map.invalidateSize();
      map.fitBounds(CAMBODIA_BOUNDS, { paddingTopLeft: [24, 24], paddingBottomRight: [24, 24], animate: false });
    };
    run();
    const t = window.setTimeout(run, 250);
    window.addEventListener("resize", run);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", run);
    };
  }, [map]);
  return null;
}

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMap();
  useEffect(() => {
    onZoom(map.getZoom());
  }, [map, onZoom]);
  useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
  });
  return null;
}

function FlyController({ selection }: { selection: Selection | null }) {
  const map = useMap();
  useEffect(() => {
    if (!selection) return;
    if (selection.kind === "area") {
      const area = AREAS.find((a) => a.id === selection.id);
      if (area) map.flyTo([area.center[1], area.center[0]], Math.max(map.getZoom(), 13.4), { duration: 0.8 });
    } else if (selection.kind === "city") {
      const city = CITIES.find((c) => c.id === selection.id);
      const province = PROVINCES.find((p) => p.id === selection.id);
      if (city) map.flyTo([city.center[1], city.center[0]], province?.remote ? 9.4 : 9.9, { duration: 0.8 });
    } else if (selection.kind === "road") {
      const road = ROADS.find((r) => r.id === selection.id);
      if (road) {
        const bounds = L.latLngBounds(road.path.map(([lng, lat]) => [lat, lng] as [number, number]));
        map.flyToBounds(bounds, { padding: [50, 50], duration: 0.9 });
      }
    }
  }, [map, selection]);
  return null;
}

const pulseIcon = (color: string, glyph: string) =>
  L.divIcon({
    className: "incident-marker",
    html: `<span class="incident-pulse" style="--c:${color}"><b>${glyph}</b></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const INCIDENT_GLYPH: Record<string, string> = {
  construction: "⛏",
  flood: "≈",
  crash: "!",
  breakdown: "⚙",
  checkpoint: "◉",
  procession: "✿",
};

const INCIDENT_COLOR: Record<string, string> = {
  construction: "#f59e0b",
  flood: "#38bdf8",
  crash: "#ef4444",
  breakdown: "#a78bfa",
  checkpoint: "#94a3b8",
  procession: "#f472b6",
};

function projectPoint([lng, lat]: [number, number], zoom: number) {
  return L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), zoom);
}

export function MapView({ snapshot, lang, theme, selected, onSelect, layers }: MapViewProps) {
  const [zoom, setZoom] = useState(7.4);
  const [tilesDown, setTilesDown] = useState(false);
  const [view, setView] = useState<ViewStamp>({ zoom: 7.4, w: 1024, h: 720, lat: 12.62, lng: 104.92 });
  const [leafletZoom, setLeafletZoom] = useState(7.4);

  const selectedArea = selected?.kind === "area" ? AREAS.find((a) => a.id === selected.id) : null;
  const selectedRoad = selected?.kind === "road" ? ROADS.find((r) => r.id === selected.id) : null;
  const selectedCity = selected?.kind === "city" ? CITIES.find((c) => c.id === selected.id) : null;

  const showHotspots = zoom >= 9.2;
  const showSmallHotspots = zoom >= 11;
  const cityChips = useMemo(() => MAP_CITY_CHIPS, []);

  /**
   * Lay the city chips out in the visible map frame (CSS px) so they never
   * overlap and never leave the viewport. `view` tracks zoom + map centre.
   */
  const chipLayout = useMemo(() => {
    const fontPx = 10.5;
    // leaflet zoom can be fractional (fitBounds), so use it as the transform scale
    const zoomScale = 2 ** (leafletZoom - Math.round(leafletZoom));
    const centre = projectPoint([view.lng, view.lat], view.zoom);
    const toScreen = (ll: [number, number]) => {
      const p = projectPoint(ll, view.zoom);
      return { x: p.x - centre.x + view.w / 2, y: p.y - centre.y + view.h / 2 };
    };
    const frame = { left: 8, right: view.w - 8, top: 70, bottom: view.h - 56 };

    const nodes = cityChips
      .map((chip) => {
        const city = CITIES.find((c) => c.id === chip.id);
        if (!city) return null;
        const screen = toScreen(city.center as [number, number]);
        const anchorOk =
          screen.x >= frame.left &&
          screen.x <= frame.right &&
          screen.y >= frame.top &&
          screen.y <= frame.bottom;
        return anchorOk ? { chip, city, screen } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const requests: LabelRequest[] = nodes.map((n) => {
      const name = lang === "en" ? n.city.nameEn : n.city.nameKm;
      const size = estimateChip(name, fontPx);
      const preferred: Candidate[] = [];
      const tuned = cityChips.find((c) => c.id === n.chip.id);
      if (tuned) preferred.push({ dx: tuned.dx, dy: tuned.dy });
      preferred.push({ dx: 0, dy: 40 }, ...ringCandidates(size.w / 2, size.h / 2));
      return {
        id: n.chip.id,
        x: n.screen.x,
        y: n.screen.y,
        preferred,
        halfW: size.w / 2,
        halfH: size.h / 2,
      };
    });

    const solved = solveLabels(requests, frame);
    const byId = new Map(solved.map((p) => [p.id, p]));
    return nodes.map((n) => {
      const placement = byId.get(n.chip.id);
      return {
        ...n,
        dx: placement?.dx ?? 0,
        dy: placement?.dy ?? 40,
        line: placement?.leader ?? true,
        scale: zoomScale,
      };
    });
  }, [cityChips, view, leafletZoom, lang]);

  return (
    <div className="map-shell">
      <MapContainer
        center={COUNTRY_VIEW.center}
        zoom={COUNTRY_VIEW.zoom}
        minZoom={6}
        maxZoom={17}
        zoomControl={false}
        attributionControl
        className="map"
        preferCanvas
      >
        <TileLayer
          key={`base-${theme}`}
          url={TILES[theme]}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
          maxZoom={20}
          crossOrigin="anonymous"
          className="tile-base"
          eventHandlers={{ tileerror: () => setTilesDown(true), tileload: () => setTilesDown(false) }}
        />
        <TileLayer
          key={`labels-${theme}`}
          url={LABELS[theme]}
          subdomains="abcd"
          maxZoom={20}
          crossOrigin="anonymous"
          className="tile-labels"
        />
        <Polygon
          positions={COUNTRY_OUTLINE.map(([lng, lat]) => [lat, lng])}
          pathOptions={{
            color: theme === "dark" ? "#38bdf8" : "#0284c7",
            weight: 1.2,
            opacity: 0.35,
            fillColor: theme === "dark" ? "#0ea5e9" : "#7dd3fc",
            fillOpacity: theme === "dark" ? 0.05 : 0.08,
            interactive: false,
            dashArray: "1 5",
          }}
        />
        <FitOnMount />
        <ViewWatcher
          onChange={(v) => {
            setView(v);
            setLeafletZoom(v.zoom);
          }}
        />
        <ZoomWatcher onZoom={setZoom} />
        <FlyController selection={selected} />

        {layers.roads &&
          ROADS.map((road) => {
            if (road.showAtZoom && zoom < road.showAtZoom) return null;
            const state = snapshot.roadStates[road.id];
            const isSelected = selected?.kind === "road" && selected.id === road.id;
            const labelAt = road.path[Math.floor(road.path.length * 0.55)];
            return (
              <Fragment key={road.id}>
                <Polyline
                  positions={road.path.map(([lng, lat]) => [lat, lng])}
                  pathOptions={{
                    color: isSelected ? "#38bdf8" : theme === "dark" ? "#0a1020" : "#ffffff",
                    weight: isSelected ? 16 : 13,
                    opacity: isSelected ? 0.6 : 0.75,
                    lineCap: "round",
                    interactive: false,
                  }}
                />
                <Polyline
                  positions={road.path.map(([lng, lat]) => [lat, lng])}
                  pathOptions={{
                    color: levelColor(state.level),
                    weight: isSelected ? 8 : 6,
                    opacity: 0.18,
                    lineCap: "round",
                    interactive: false,
                  }}
                />
                {state.segments.map((seg, i) => (
                  <Polyline
                    key={`${road.id}-${i}`}
                    positions={seg.path.map(([lng, lat]) => [lat, lng])}
                    pathOptions={{
                      color: levelColor(seg.level),
                      weight: isSelected ? 7 : 5,
                      opacity: 1,
                      lineCap: "round",
                    }}
                    eventHandlers={{ click: () => onSelect({ kind: "road", id: road.id }) }}
                  >
                    <Tooltip sticky className="map-tip">
                      <b>{road.code}</b> · {lang === "en" ? road.nameEn : road.nameKm}
                      <br />
                      <span className="tip-sub">
                        {Math.round(seg.u * 100)}% capacity ·{" "}
                        {lang === "en" ? ["Light", "Moderate", "Heavy", "Severe"][seg.level - 1] : ["ស្រាល", "មធ្យម", "ធ្ងន់", "ធ្ងន់ធ្ងរ"][seg.level - 1]}
                      </span>
                    </Tooltip>
                  </Polyline>
                ))}
                {zoom >= 8.2 && (
                  <Marker
                    position={[labelAt[1], labelAt[0]]}
                    interactive={false}
                    icon={L.divIcon({
                      className: "road-chip-wrap",
                      html: `<span class="road-chip-seg" style="--c:${levelColor(state.level)}">${road.code}</span>`,
                      iconSize: [48, 20],
                      iconAnchor: [24, 10],
                    })}
                  />
                )}
              </Fragment>
            );
          })}

        {selectedRoad && (
          <Polyline
            positions={selectedRoad.path.map(([lng, lat]) => [lat, lng])}
            pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.9, dashArray: "2 10", lineCap: "round" }}
            interactive={false}
          />
        )}

        {layers.hotspots &&
          AREAS.filter((a) => {
            if (!showHotspots) return false;
            if (!showSmallHotspots && a.tier === 3) return false;
            return true;
          }).map((area) => {
            const st = snapshot.areaStates[area.id];
            const active = selected?.kind === "area" && selected.id === area.id;
            const color = levelColor(st.level);
            const r = area.tier === 1 ? 9 : area.tier === 2 ? 7.5 : 6;
            return (
              <CircleMarker
                key={area.id}
                center={[area.center[1], area.center[0]]}
                radius={active ? r + 4 : r}
                pathOptions={{
                  color: "#f8fafc",
                  weight: active ? 3 : 1.6,
                  fillColor: color,
                  fillOpacity: 0.92,
                  opacity: 0.95,
                }}
                eventHandlers={{ click: () => onSelect({ kind: "area", id: area.id }) }}
              >
                <Tooltip direction="top" offset={[0, -6]} className="map-tip">
                  <b>{lang === "en" ? area.nameEn : area.nameKm}</b>
                  <br />
                  <span className="tip-sub">
                    {Math.round(st.utilization * 100)}% · {st.speed} km/h
                    {st.rain > 0.3 ? " · rain" : ""}
                  </span>
                </Tooltip>
              </CircleMarker>
            );
          })}

        {zoom < 9.4 &&
          chipLayout.map(({ chip, city, dx, dy, line, scale }) => {
            const st = snapshot.cityStates[city.id];
            const color = levelColor(st.level);
            const active = selected?.kind === "city" && selected.id === city.id;
            return (
              <Marker
                key={chip.id}
                position={[city.center[1], city.center[0]]}
                zIndexOffset={active ? 400 : 100}
                icon={L.divIcon({
                  className: "city-marker",
                  html: `<span class="city-node${active ? " active" : ""}" style="--c:${color}"></span>${
                    line
                      ? `<svg class="city-leader" style="overflow:visible"><line x1="0" y1="0" x2="${(dx * scale).toFixed(1)}" y2="${(dy * scale).toFixed(1)}" /></svg>`
                      : ""
                  }<span class="city-chip${active ? " active" : ""}" style="--dx:${dx}px;--dy:${dy}px"><i style="--c:${color}"></i>${
                    lang === "en" ? city.nameEn : city.nameKm
                  }<b style="--c:${color}">${Math.round(st.utilization * 100)}</b></span>`,
                  iconSize: [0, 0],
                  iconAnchor: [0, 0],
                })}
                eventHandlers={{ click: () => onSelect({ kind: "city", id: city.id }) }}
              />
            );
          })}

        {zoom >= 10.4 &&
          AREAS.map((area) => (
            <Marker
              key={`lbl-${area.id}`}
              position={[area.center[1], area.center[0]]}
              interactive={false}
              icon={L.divIcon({
                className: "street-label-wrap",
                html: `<span class="street-label">${lang === "en" ? area.nameEn : area.nameKm}</span>`,
                iconSize: [10, 10],
                iconAnchor: [5, 22],
              })}
            />
          ))}

        {layers.incidents &&
          zoom >= 7 &&
          snapshot.incidents.map((inc) => (
            <Marker
              key={inc.id}
              position={[inc.center[1], inc.center[0]]}
              icon={pulseIcon(INCIDENT_COLOR[inc.type], INCIDENT_GLYPH[inc.type])}
              eventHandlers={{
                click: () => {
                  if (inc.areaId !== "works") onSelect({ kind: "area", id: inc.areaId });
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -12]} className="map-tip">
                <b>{lang === "en" ? inc.titleEn : inc.titleKm}</b>
                <br />
                <span className="tip-sub">
                  {inc.road} · +{inc.delayMin} min
                </span>
              </Tooltip>
            </Marker>
          ))}

        {selectedArea && (
          <>
            <Circle
              center={[selectedArea.center[1], selectedArea.center[0]]}
              radius={420}
              pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.9, fillOpacity: 0.08 }}
              interactive={false}
            />
            <CircleMarker
              center={[selectedArea.center[1], selectedArea.center[0]]}
              radius={26}
              pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.8, fill: false, dashArray: "3 7" }}
              className="area-halo"
              interactive={false}
            />
          </>
        )}

        {selectedCity && (
          <Circle
            center={[selectedCity.center[1], selectedCity.center[0]]}
            radius={1800}
            pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.8, fillColor: "#38bdf8", fillOpacity: 0.07 }}
            interactive={false}
          />
        )}
      </MapContainer>

      {tilesDown && (
        <div className="map-offline" role="status">
          <b>Basemap offline</b>
          <span>showing the monitored network only</span>
        </div>
      )}
      <div className="map-scale">
        {zoom < 9.4
          ? `${AREAS.length} monitored junctions · ${ROADS.length} national corridors`
          : `${AREAS.filter((a) => zoom >= 10.4 || a.tier !== 3).length} live junctions in view`}
      </div>
    </div>
  );
}
