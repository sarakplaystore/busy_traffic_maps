import { useMemo } from "react";
import {
  AREAS,
  CITIES,
  ROADS,
  dailyCorridorLoad,
  forecastArea,
  levelColor,
  LEVEL_NAME,
  rainLabel,
  shiftedClock,
  type Clock,
  type SimArea,
  type Snapshot,
} from "../lib/sim";
import type { Lang, Selection } from "../types";
import { ArrowUpRight, CarIcon, ClockIcon, CloseIcon, RainIcon, RoadIcon } from "./icons";
import { ForecastChart } from "./sparkline";
import { LevelPill, Metric, Trend } from "./ui";

interface Props {
  selection: Selection;
  snapshot: Snapshot;
  clock: Clock;
  lang: Lang;
  onClose: () => void;
  onSelect: (s: Selection) => void;
}

export function DetailDrawer({ selection, snapshot, clock, lang, onClose, onSelect }: Props) {
  return (
    <div className="drawer">
      <button className="drawer-close" onClick={onClose} aria-label="Close">
        <CloseIcon size={16} />
      </button>
      {selection.kind === "area" && <AreaDetail id={selection.id} snapshot={snapshot} clock={clock} lang={lang} onSelect={onSelect} />}
      {selection.kind === "city" && <CityDetail id={selection.id} snapshot={snapshot} clock={clock} lang={lang} onSelect={onSelect} />}
      {selection.kind === "road" && <RoadDetail id={selection.id} snapshot={snapshot} clock={clock} lang={lang} />}
    </div>
  );
}

function AreaDetail({
  id,
  snapshot,
  clock,
  lang,
  onSelect,
}: {
  id: string;
  snapshot: Snapshot;
  clock: Clock;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const area = AREAS.find((a) => a.id === id);
  const state = snapshot.areaStates[id];
  const forecast = useMemo(() => (area ? forecastArea(area, clock, 24) : []), [area, clock]);
  const incidents = snapshot.incidents.filter((i) => i.areaId === id);
  const city = CITIES.find((c) => c.nameEn === area?.city);

  if (!area || !state) return null;
  const peak = [...forecast].sort((a, b) => b.utilization - a.utilization)[0];
  const color = levelColor(state.level);

  return (
    <div className="detail">
      <span className="eyebrow">
        {area.kind === "junction" ? (lang === "en" ? "Junction" : "ចំណុចប្រសព្វ") : lang === "en" ? "Hotspot" : "ចំណុចកកកុញ"}
      </span>
      <h2>{lang === "en" ? area.nameEn : area.nameKm}</h2>
      <div className="detail-sub">
        <button className="chip-link" onClick={() => city && onSelect({ kind: "city", id: city.id })}>
          {lang === "en" ? area.city : area.cityKm} <ArrowUpRight size={12} />
        </button>
        <span className="dot-sep">·</span>
        <span>{area.keywords.find((k) => /NH\d/.test(k)) ?? (lang === "en" ? "city street" : "ផ្លូវក្រុង")}</span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{Math.round(state.utilization * 100)}%</b>
          <small>
            {lang === "en" ? "of capacity · " : "នៃសមត្ថភាព · "}
            {state.note}
          </small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={state.level} lang={lang} />
          <Trend value={state.trend} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "Speed" : "ល្បឿន"} value={state.speed} unit="km/h" icon={<CarIcon size={13} />} hint={`${lang === "en" ? "free flow" : "ទំនេរ"} ${state.freeFlow}`} />
        <Metric label={lang === "en" ? "Delay / 10 km" : "យឺត / ១០គ.ម"} value={state.delayPer10} unit="min" icon={<ClockIcon size={13} />} />
        <Metric label={lang === "en" ? "Vehicles / 15m" : "រថយន្ត / ១៥នាទី"} value={state.vehicles.toLocaleString("en-US")} icon={<RoadIcon size={13} />} />
        <Metric
          label={lang === "en" ? "Weather" : "អាកាសធាតុ"}
          value={state.rain > 0.08 ? rainLabel(state.rain) : lang === "en" ? "Dry" : "ស្ងួត"}
          icon={<RainIcon size={13} />}
          accent={state.rain > 0.35 ? "#38bdf8" : undefined}
        />
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "24-hour forecast" : "ការព្យាករណ៍ ២៤ ម៉ោង"}</h3>
        <ForecastChart points={forecast} />
        <div className="forecast-note">
          <ClockIcon size={13} />
          {peak && (
            <span>
              {lang === "en" ? "Worst around " : "អាក្រក់បំផុត "}
              <b>{peak.hourLabel}</b> · {Math.round(peak.utilization * 100)}%
            </span>
          )}
        </div>
      </div>

      {incidents.length > 0 && (
        <div className="detail-section">
          <h3>{lang === "en" ? "Active incidents" : "ហេតុការណ៍សកម្ម"}</h3>
          {incidents.map((inc) => (
            <div key={inc.id} className="detail-incident">
              <b>{lang === "en" ? inc.titleEn : inc.titleKm}</b>
              <span>
                +{inc.delayMin} min · {inc.started}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CityDetail({
  id,
  snapshot,
  clock,
  lang,
  onSelect,
}: {
  id: string;
  snapshot: Snapshot;
  clock: Clock;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const city = CITIES.find((c) => c.id === id);
  const state = snapshot.cityStates[id];
  const locals = useMemo(
    () =>
      AREAS.filter((a) => a.city === city?.nameEn).sort(
        (a, b) => snapshot.areaStates[b.id].utilization - snapshot.areaStates[a.id].utilization,
      ),
    [city, snapshot],
  );
  const syntheticArea = useMemo<SimArea | null>(
    () =>
      city
        ? { ...city, city: city.nameEn, cityKm: city.nameKm, kind: "hotspot", keywords: [], tier: 3 }
        : null,
    [city],
  );
  const forecast = useMemo(() => (syntheticArea ? forecastArea(syntheticArea, clock, 24) : []), [syntheticArea, clock]);

  if (!city || !state) return null;
  const color = levelColor(state.level);

  return (
    <div className="detail">
      <span className="eyebrow">{lang === "en" ? "Province" : "ខេត្ត"}</span>
      <h2>{lang === "en" ? city.nameEn : city.nameKm}</h2>
      <div className="detail-sub">
        <span>{lang === "en" ? city.nameKm : city.nameEn}</span>
        <span className="dot-sep">·</span>
        <span>{locals.length} {lang === "en" ? "monitored junctions" : "ចំណុច"}</span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{Math.round(state.utilization * 100)}%</b>
          <small>{lang === "en" ? "average city load" : "បន្ទុកមធ្យមក្រុង"}</small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={state.level} lang={lang} />
          <Trend value={state.trend} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "Speed" : "ល្បឿន"} value={state.speed} unit="km/h" icon={<CarIcon size={13} />} />
        <Metric label={lang === "en" ? "Delay / 10 km" : "យឺត / ១០គ.ម"} value={state.delayPer10} unit="min" icon={<ClockIcon size={13} />} />
        <Metric
          label={lang === "en" ? "Weather" : "អាកាសធាតុ"}
          value={state.rain > 0.08 ? rainLabel(state.rain) : lang === "en" ? "Dry" : "ស្ងួត"}
          icon={<RainIcon size={13} />}
          accent={state.rain > 0.35 ? "#38bdf8" : undefined}
        />
        <Metric label={lang === "en" ? "Vehicles / 15m" : "រថយន្ត / ១៥នាទី"} value={state.vehicles.toLocaleString("en-US")} icon={<RoadIcon size={13} />} />
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "City forecast" : "ការព្យាករណ៍ក្រុង"}</h3>
        <ForecastChart points={forecast} />
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "Busiest junctions" : "ចំណុចកកកុញបំផុត"}</h3>
        <div className="detail-list">
          {locals.map((a) => {
            const st = snapshot.areaStates[a.id];
            return (
              <button key={a.id} className="detail-list-row" onClick={() => onSelect({ kind: "area", id: a.id })}>
                <span>
                  <b>{lang === "en" ? a.nameEn : a.nameKm}</b>
                  <small>{st.speed} km/h</small>
                </span>
                <LevelPill level={st.level} lang={lang} compact />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RoadDetail({
  id,
  snapshot,
  clock,
  lang,
}: {
  id: string;
  snapshot: Snapshot;
  clock: Clock;
  lang: Lang;
}) {
  const road = ROADS.find((r) => r.id === id);
  const state = snapshot.roadStates[id];
  const hourly = useMemo(() => {
    if (!road) return [];
    return Array.from({ length: 24 }, (_, h) => {
      const c = shiftedClock(clock, (h - clock.hour) * 60);
      return { hour: h, load: dailyCorridorLoad(c, road.id, road.lanes === 4) };
    });
  }, [road, clock]);

  if (!road || !state) return null;
  const color = levelColor(state.level);

  return (
    <div className="detail">
      <span className="eyebrow">{lang === "en" ? "National road" : "ផ្លូវជាតិ"}</span>
      <h2>
        <span className="road-code lg" style={{ borderColor: `${color}66`, color }}>
          {road.code}
        </span>{" "}
        {lang === "en" ? road.from : road.nameKm.split(" – ")[0]} → {lang === "en" ? road.to : road.nameKm.split(" – ").slice(-1)[0]}
      </h2>
      <div className="detail-sub">
        <span>
          {road.lengthKm} km · {road.lanes} {lang === "en" ? "lanes" : "គន្លង"}
        </span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{Math.round(state.utilization * 100)}%</b>
          <small>{lang === "en" ? "average load" : "បន្ទុកមធ្យម"}</small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={state.level} lang={lang} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "Speed" : "ល្បឿន"} value={state.speed} unit="km/h" icon={<CarIcon size={13} />} hint={`${lang === "en" ? "free flow" : "ទំនេរ"} ${state.freeFlow}`} />
        <Metric label={lang === "en" ? "Extra time" : "ពេលបន្ថែម"} value={state.delayMin} unit="min" icon={<ClockIcon size={13} />} />
        <Metric label={lang === "en" ? "Corridor" : "ផ្លូវ"} value={road.code} icon={<RoadIcon size={13} />} />
        <Metric
          label={lang === "en" ? "Rain" : "ភ្លៀង"}
          value={state.rain > 0.08 ? rainLabel(state.rain) : lang === "en" ? "Dry" : "ស្ងួត"}
          icon={<RainIcon size={13} />}
          accent={state.rain > 0.35 ? "#38bdf8" : undefined}
        />
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "Load over the day" : "បន្ទុកពេញមួយថ្ងៃ"}</h3>
        <div className="hour-bars">
          {hourly.map((h) => (
            <div key={h.hour} className="hour-bar" title={`${String(h.hour).padStart(2, "0")}:00 — ${Math.round(h.load * 100)}%`}>
              <i
                style={{
                  height: `${Math.min(100, h.load * 100)}%`,
                  background: h.load > 0.87 ? "#ef4444" : h.load > 0.68 ? "#f97316" : h.load > 0.46 ? "#eab308" : "#22c55e",
                }}
              />
              {h.hour % 3 === 0 && <small>{String(h.hour).padStart(2, "0")}</small>}
            </div>
          ))}
        </div>
      </div>

      {state.slowSpots.length > 0 && (
        <div className="detail-section">
          <h3>{lang === "en" ? "Slow spots" : "ចំណុចយឺត"}</h3>
          <div className="slow-spots">
            {state.slowSpots.map((s) => (
              <span key={s.label} className="slow-chip" style={{ borderColor: `${levelColor(s.level)}66`, color: levelColor(s.level) }}>
                {s.label} · {LEVEL_NAME[s.level].en}
              </span>
            ))}
          </div>
        </div>
      )}

      {snapshot.incidents.filter((i) => i.road === road.code).length > 0 && (
        <div className="detail-section">
          <h3>{lang === "en" ? "On this road" : "លើផ្លូវនេះ"}</h3>
          {snapshot.incidents
            .filter((i) => i.road === road.code)
            .map((inc) => (
              <div key={inc.id} className="detail-incident">
                <b>{lang === "en" ? inc.titleEn : inc.titleKm}</b>
                <span>
                  +{inc.delayMin} min · {inc.areaName}
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
