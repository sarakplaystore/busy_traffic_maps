import { useMemo } from "react";
import {
  PROVINCES,
  driveEstimate,
  fmtKmh,
  fmtPct,
  levelColor,
  type LiveSnapshot,
} from "../lib/live";
import { fmtDuration } from "../lib/format";
import type { Lang, Selection } from "../types";
import { CarIcon, ClockIcon, LocateIcon, RoadIcon, TripIcon } from "./icons";
import { LevelPill, LoadBar, Metric, SectionHead, SourceLine } from "./ui";

interface Props {
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  fromId: string;
  toId: string;
  onEnds: (from: string, to: string) => void;
}

export function TripPanel({ snapshot, lang, onSelect, fromId, toId, onEnds }: Props) {
  const places = useMemo(
    () => PROVINCES.slice().sort((a, b) => a.nameEn.localeCompare(b.nameEn)),
    [],
  );
  const from = PROVINCES.find((p) => p.id === fromId) ?? PROVINCES[0];
  const to = PROVINCES.find((p) => p.id === toId) ?? PROVINCES[1];
  const route = snapshot.route;
  const routeMatches = route && route.from.id === from.id && route.to.id === to.id;

  /** corridors between the two provinces: taken from the measured probe set */
  const corridor = useMemo(() => {
    const measured = Object.values(snapshot.roads).filter((rv) => rv.measured > 0);
    const byMeasurement = measured.sort((a, b) => (a.avgRatio ?? 1) - (b.avgRatio ?? 1));
    return byMeasurement.slice(0, 3);
  }, [snapshot.roads]);

  const estimate = routeMatches && route
    ? driveEstimate({
        distanceKm: route.distanceKm,
        osrmMinutes: route.durationMin,
        level: 0,
        avgRatio:
          corridor.length && corridor[0].avgRatio !== null
            ? corridor.reduce((s, c) => s + (c.avgRatio ?? 0), 0) / corridor.length
            : null,
        freeFlowKmh:
          corridor.length && corridor[0].freeFlowKmh
            ? corridor.reduce((s, c) => s + (c.freeFlowKmh ?? 0), 0) / corridor.length
            : null,
      })
    : null;

  const swap = () => onEnds(toId, fromId);
  const live = snapshot.national.realtime;

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Trip planner" : "រៀបចំដំណើរ"}
              <small>{lang === "en" ? "OSRM route + measured corridor speed" : "ផ្លូវ OSRM + ល្បឿនវាស់"}</small>
            </>
          }
          action={<LevelPill level={corridor[0]?.level ?? 0} lang={lang} compact />}
        />
        <div className="trip-form">
          <label className="tp-field">
            <span>
              <i className="dot from" /> {lang === "en" ? "From" : "ពី"}
            </span>
            <select value={from.id} onChange={(e) => onEnds(e.target.value, to.id)}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === "en" ? p.nameEn : p.nameKm}
                </option>
              ))}
            </select>
          </label>
          <button className="swap-btn" onClick={swap} title="Swap">
            ⇅
          </button>
          <label className="tp-field">
            <span>
              <i className="dot to" /> {lang === "en" ? "To" : "ទៅ"}
            </span>
            <select value={to.id} onChange={(e) => onEnds(from.id, e.target.value)}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === "en" ? p.nameEn : p.nameKm}
                </option>
              ))}
            </select>
          </label>
        </div>

        {from.id === to.id ? (
          <div className="route-error">{lang === "en" ? "Pick two different provinces." : "សូមជ្រើសខេត្តពីរផ្សេងគ្នា។"}</div>
        ) : !routeMatches || !route ? (
          <SourceLine tone="warn">
            {snapshot.routeStatus
              ? `${lang === "en" ? "Routing says: " : "ផ្លូវ៖ "}${snapshot.routeStatus}`
              : lang === "en"
                ? "Querying the OSRM router… no distance is shown until it answers."
                : "កំពុងសួរ OSRM…"}
          </SourceLine>
        ) : (
          <>
            <div className="route-summary">
              <div className="route-big">
                <b>{estimate?.minutes === null || estimate === null ? "—" : fmtDuration(estimate.minutes)}</b>
                <small>
                  {lang === "en" ? "driving · " : "បើកបរ · "}
                  {route.distanceKm} km
                  {route.durationMin ? ` · OSRM ${fmtDuration(route.durationMin)}` : ""}
                </small>
              </div>
              <div className="route-meta">
                <span>
                  <RoadIcon size={13} /> {route.from.name} → {route.to.name}
                </span>
                <span>
                  <CarIcon size={13} /> {corridor.length ? `${fmtKmh(corridor[0].avgSpeedKmh)} measured` : "no flow measured"}
                </span>
                <span>
                  <ClockIcon size={13} /> {estimate?.note ?? "—"}
                </span>
              </div>
            </div>

            <div className="metric-grid tight">
              <Metric label={lang === "en" ? "Router distance" : "ចម្ងាយ OSRM"} value={route.distanceKm} unit="km" icon={<TripIcon size={13} />} />
              <Metric label={lang === "en" ? "Free-flow time" : "ពេលទំនេរ"} value={fmtDuration(route.durationMin)} icon={<ClockIcon size={13} />} />
              <Metric
                label={lang === "en" ? "Measured load" : "បន្ទុកវាស់"}
                value={corridor.length ? fmtPct(corridor[0].avgRatio) : "—"}
                icon={<CarIcon size={13} />}
                accent={corridor.length ? levelColor(corridor[0].level) : undefined}
              />
              <Metric label={lang === "en" ? "Corridor probes" : "ចំណុច"} value={corridor[0]?.measured ?? 0} icon={<LocateIcon size={13} />} />
            </div>

            <div className="route-legs">
              {corridor.map((rv) => (
                <button key={rv.road.id} className="leg" onClick={() => onSelect({ kind: "road", id: rv.road.id })}>
                  <span className="leg-code">{rv.road.code}</span>
                  <LoadBar value={rv.avgRatio} level={rv.level} />
                  <small>{rv.avgRatio === null ? "—" : fmtPct(rv.avgRatio)}</small>
                </button>
              ))}
            </div>

            {!live && (
              <SourceLine tone="warn">
                {lang === "en"
                  ? "The travel time is the router's free-flow estimate: no corridor on this trip currently has a provider measurement."
                  : "ពេលធ្វើដំណើរគឺការប៉ាន់ស្មានរបស់ OSRM ព្រោះមិនមានទិន្នន័យវាស់។"}
              </SourceLine>
            )}
          </>
        )}
      </section>

      <SourceLine tone="muted">
        {lang === "en"
          ? "Distances and durations come from the OSRM public router (OpenStreetMap road network). Only measured corridor speeds are added on top; nothing is extrapolated to a future departure time."
          : "ចម្ងាយមកពី OSRM (OpenStreetMap)។ មានតែល្បឿនវាស់ប៉ុណ្ណោះ។ មិនមានការប៉ាន់ស្មានសម្រាប់ពេលអនាគតទេ។"}
      </SourceLine>
    </div>
  );
}
