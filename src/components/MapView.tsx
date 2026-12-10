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
import { INCIDENT_META, PROBES, ROADS, levelColor, type LiveSnapshot, type Probe } from "../lib/live";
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
  snapshot: LiveSnapshot;
  lang: "en" | "km";
  theme: "dark" | "light";
  selected: Selection | null;
  onSelect: (sel: Selection | null) => void;
  layers: { roads: boolean; hotspots: boolean; incidents: boolean };
}

type ViewStamp = { zoom: number; w: number; h: number; lat: number; lng: number };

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

function FlyController({ selection, probes }: { selection: Selection | null; probes: LiveSnapshot["probes"] }) {
  const map = useMap();
  useEffect(() => {
    if (!selection) return;
    if (selection.kind === "probe") {
      const probe = probes[selection.id];
      if (probe) map.flyTo([probe.center[1], probe.center[0]], Math.max(map.getZoom(), 13.4), { duration: 0.8 });
    } else if (selection.kind === "incident") {
      // incidents are flown to by the container when one is selected
    } else if (selection.kind === "city") {
      const province = PROVINCES.find((p) => p.id === selection.id);
      if (province) map.flyTo([province.center[1], province.center[0]], province.remote ? 9.4 : 9.9, { duration: 0.8 });
    } else if (selection.kind === "road") {
      const road = ROADS.find((r) => r.id === selection.id);
      if (road) {
        const bounds = L.latLngBounds(road.path.map(([lng, lat]) => [lat, lng] as [number, number]));
        map.flyToBounds(bounds, { padding: [50, 50], duration: 0.9 });
      }
    }
  }, [map, selection, probes]);
  return null;
}

function FlyToIncident({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), 12), { duration: 0.8 });
  }, [map, target]);
  return null;
}

const pulseIcon = (color: string, glyph: string) =>
  L.divIcon({
    className: "incident-marker",
    html: `<span class="incident-pulse" style="--c:${color}"><b>${glyph}</b></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

function projectPoint([lng, lat]: [number, number], zoom: number) {
  return L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), zoom);
}

export function MapView({ snapshot, lang, theme, selected, onSelect, layers }: MapViewProps) {
  const [zoom, setZoom] = useState(7.4);
  const [tilesDown, setTilesDown] = useState(false);
  const [view, setView] = useState<ViewStamp>({ zoom: 7.4, w: 1024, h: 720, lat: 12.62, lng: 104.92 });
  const [leafletZoom, setLeafletZoom] = useState(7.4);

  const selectedProbe = selected?.kind === "probe" ? snapshot.probes[selected.id] ?? null : null;
  const selectedRoad = selected?.kind === "road" ? snapshot.roads[selected.id] ?? null : null;
  const selectedCity = selected?.kind === "city" ? snapshot.cities[selected.id] ?? null : null;
  const selectedIncident =
    selected?.kind === "incident" ? snapshot.incidents.find((i) => i.id === selected.id) ?? null : null;

  const showProbes = zoom >= 8.6;
  const showCorridorProbes = zoom >= 9.6;
  const cityChips = useMemo(() => MAP_CITY_CHIPS, []);
  const measured = snapshot.national.measured;

  const chipLayout = useMemo(() => {
    const fontPx = 10.5;
    const zoomScale = 2 ** (leafletZoom - Math.round(leafletZoom));
    const centre = projectPoint([view.lng, view.lat], view.zoom);
    const toScreen = (ll: [number, number]) => {
      const p = projectPoint(ll, view.zoom);
      return { x: p.x - centre.x + view.w / 2, y: p.y - centre.y + view.h / 2 };
    };
    const frame = { left: 8, right: view.w - 8, top: 70, bottom: view.h - 56 };

    const nodes = cityChips
      .map((chip) => {
        const city = snapshot.cities[chip.id];
        if (!city) return null;
        const screen = toScreen(city.center as [number, number]);
        const anchorOk =
          screen.x >= frame.left && screen.x <= frame.right && screen.y >= frame.top && screen.y <= frame.bottom;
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
  }, [cityChips, view, leafletZoom, lang, snapshot.cities]);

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
        <FlyController selection={selected} probes={snapshot.probes} />
        <FlyToIncident target={selectedIncident ? [selectedIncident.center[1], selectedIncident.center[0]] : null} />

        {layers.roads &&
          ROADS.map((road) => {
            if (road.showAtZoom && zoom < road.showAtZoom) return null;
            const rv = snapshot.roads[road.id];
            const isSelected = selected?.kind === "road" && selected.id === road.id;
            const opacity = rv && rv.measured > 0 ? 1 : 0.4;
            const labelAt = road.path[Math.floor(road.path.length * 0.55)];
            return (
              <Fragment key={road.id}>
                <Polyline
                  positions={road.path.map(([lng, lat]) => [lat, lng])}
                  pathOptions={{
                    color: isSelected ? "#38bdf8" : theme === "dark" ? "#0a1020" : "#ffffff",
                    weight: isSelected ? 16 : 12,
                    opacity: isSelected ? 0.6 : 0.6,
                    lineCap: "round",
                    interactive: false,
                  }}
                />
                <Polyline
                  positions={road.path.map(([lng, lat]) => [lat, lng])}
                  pathOptions={{
                    color: levelColor(rv?.level ?? 0),
                    weight: isSelected ? 7 : 5,
                    opacity: rv && rv.measured > 0 ? 0.22 : 0.5,
                    dashArray: rv && rv.measured > 0 ? undefined : "4 8",
                    lineCap: "round",
                    interactive: false,
                  }}
                />
                {rv?.segments.map((seg, i) => (
                  <Polyline
                    key={`${road.id}-${i}`}
                    positions={seg.points}
                    pathOptions={{
                      color: levelColor(seg.level),
                      weight: isSelected ? 7 : 5,
                      opacity,
                      lineCap: "round",
                    }}
                    eventHandlers={{ click: () => onSelect({ kind: "road", id: road.id }) }}
                  >
                    <Tooltip sticky className="map-tip">
                      <b>{road.code}</b> · {lang === "en" ? road.nameEn : road.nameKm}
                      <br />
                      <span className="tip-sub">
                        {Math.round(seg.ratio * 100)}% of free flow · {lang === "en" ? "measured" : "វាស់"}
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
                      html: `<span class="road-chip-seg" style="--c:${levelColor(rv?.level ?? 0)};opacity:${rv && rv.measured > 0 ? 1 : 0.62}">${road.code}</span>`,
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
            positions={selectedRoad.road.path.map(([lng, lat]) => [lat, lng])}
            pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.9, dashArray: "2 10", lineCap: "round" }}
            interactive={false}
          />
        )}

        {layers.hotspots &&
          PROBES.filter((p) => p.kind !== "corridor" || showCorridorProbes).map((probe) => {
            if (!showProbes) return null;
            const view2 = snapshot.probes[probe.id];
            if (!view2) return null;
            const active = selected?.kind === "probe" && selected.id === probe.id;
            const color = levelColor(view2.level);
            const r = probe.kind === "corridor" ? 5 : probe.tier === 1 ? 8 : probe.tier === 2 ? 7 : 6;
            const unmeasured = view2.level === 0;
            return (
              <CircleMarker
                key={probe.id}
                center={[probe.center[1], probe.center[0]]}
                radius={active ? r + 4 : r}
                pathOptions={{
                  color: unmeasured ? "#94a3b8" : "#f8fafc",
                  weight: active ? 3 : 1.6,
                  fillColor: color,
                  fillOpacity: unmeasured ? 0.35 : 0.92,
                  opacity: unmeasured ? 0.7 : 0.95,
                  dashArray: unmeasured ? "2 3" : undefined,
                }}
                eventHandlers={{ click: () => onSelect({ kind: "probe", id: probe.id }) }}
              >
                <Tooltip direction="top" offset={[0, -6]} className="map-tip">
                  <b>{lang === "en" ? probe.nameEn : probe.nameKm}</b>
                  <br />
                  <span className="tip-sub">
                    {view2.sample
                      ? `${view2.sample.speedKmh} km/h · ${Math.round(view2.sample.ratio * 100)}% of ${view2.sample.freeFlowKmh} km/h free flow`
                      : `${lang === "en" ? "no measurement" : "គ្មានទិន្នន័យ"} · ${probe.city}`}
                  </span>
                  {view2.sample && (
                    <>
                      <br />
                      <span className="tip-sub">
                        {view2.sample.source === "tomtom"
                          ? "TomTom"
                          : view2.sample.source === "here"
                            ? "HERE"
                            : "Waze"}{" "}
                        · confidence {Math.round(view2.sample.confidence * 100)}%
                      </span>
                    </>
                  )}
                </Tooltip>
              </CircleMarker>
            );
          })}

        {zoom < 9.4 &&
          chipLayout.map(({ chip, city, dx, dy, line, scale }) => {
            const color = levelColor(city.level);
            const active = selected?.kind === "city" && selected.id === city.id;
            const unmeasured = city.measured === 0;
            return (
              <Marker
                key={chip.id}
                position={[city.center[1], city.center[0]]}
                zIndexOffset={active ? 400 : 100}
                icon={L.divIcon({
                  className: "city-marker",
                  html: `<span class="city-node${active ? " active" : ""}${unmeasured ? " unmeasured" : ""}" style="--c:${color}"></span>${
                    line
                      ? `<svg class="city-leader" style="overflow:visible"><line x1="0" y1="0" x2="${(dx * scale).toFixed(1)}" y2="${(dy * scale).toFixed(1)}" /></svg>`
                      : ""
                  }<span class="city-chip${active ? " active" : ""}${unmeasured ? " unmeasured" : ""}" style="--dx:${dx}px;--dy:${dy}px"><i style="--c:${color}"></i>${
                    lang === "en" ? city.nameEn : city.nameKm
                  }<b style="--c:${color}">${unmeasured ? "–" : Math.round((city.avgRatio ?? 0) * 100)}</b></span>`,
                  iconSize: [0, 0],
                  iconAnchor: [0, 0],
                })}
                eventHandlers={{ click: () => onSelect({ kind: "city", id: city.id }) }}
              />
            );
          })}

        {zoom >= 10.4 &&
          PROBES.filter((p) => p.kind !== "corridor").map((probe: Probe) => {
            const v = snapshot.probes[probe.id];
            if (!v) return null;
            return (
              <Marker
                key={`lbl-${probe.id}`}
                position={[probe.center[1], probe.center[0]]}
                interactive={false}
                icon={L.divIcon({
                  className: "street-label-wrap",
                  html: `<span class="street-label">${lang === "en" ? probe.nameEn : probe.nameKm}</span>`,
                  iconSize: [10, 10],
                  iconAnchor: [5, 22],
                })}
              />
            );
          })}

        {layers.incidents &&
          zoom >= 7 &&
          snapshot.incidents.map((inc) => {
            const meta = INCIDENT_META[inc.category];
            return (
              <Marker
                key={inc.id}
                position={[inc.center[1], inc.center[0]]}
                icon={pulseIcon(meta.color, meta.glyph)}
                eventHandlers={{ click: () => onSelect({ kind: "incident", id: inc.id }) }}
              >
                <Tooltip direction="top" offset={[0, -12]} className="map-tip">
                  <b>{inc.title}</b>
                  <br />
                  <span className="tip-sub">
                    {inc.road || "Cambodia"} · {inc.delayMin !== null ? `+${inc.delayMin} min` : meta.en}
                  </span>
                </Tooltip>
              </Marker>
            );
          })}

        {selectedProbe && (
          <>
            <Circle
              center={[selectedProbe.center[1], selectedProbe.center[0]]}
              radius={420}
              pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.9, fillOpacity: 0.08 }}
              interactive={false}
            />
            <CircleMarker
              center={[selectedProbe.center[1], selectedProbe.center[0]]}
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
        {measured > 0
          ? `${measured} measured probe points · ${snapshot.roads ? Object.values(snapshot.roads).filter((r) => r.measured > 0).length : 0} corridors with data`
          : "no live measurement — network shown for reference"}
      </div>
    </div>
  );
}
