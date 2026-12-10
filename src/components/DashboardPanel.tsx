import { useMemo } from "react";
import {
  AREAS,
  CITIES,
  ROADS,
  forecastArea,
  levelColor,
  nationalHistory,
  nationalScore,
  shiftedClock,
  type Clock,
  type Snapshot,
} from "../lib/sim";
import type { Lang, Selection } from "../types";
import {
  AlertIcon,
  CarIcon,
  ClockIcon,
  RainIcon,
  RoadIcon,
  TripIcon,
} from "./icons";
import { ForecastChart } from "./sparkline";
import { Gauge, LevelPill, Metric, SectionHead, Trend } from "./ui";

const INCIDENT_LABEL: Record<string, string> = {
  construction: "Works",
  flood: "Flood",
  crash: "Collision",
  breakdown: "Breakdown",
  checkpoint: "Checkpoint",
  procession: "Convoy",
};

const LEVEL_EN = ["Light", "Moderate", "Heavy", "Severe"] as const;
const LEVEL_KM = ["ស្រាល", "មធ្យម", "ធ្ងន់", "ធ្ងន់ធ្ងរ"] as const;

interface Props {
  clock: Clock;
  snapshot: Snapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  onTab: (t: "roads" | "hotspots" | "incidents" | "trip") => void;
}

export function DashboardPanel({ clock, snapshot, lang, onSelect, onTab }: Props) {
  const { national } = snapshot;
  const trendValues = useMemo(() => nationalHistory(clock, 4).map((p) => p.score), [clock]);
  const nowScore = nationalScore(clock);
  const prevScore = nationalScore(shiftedClock(clock, -30));
  const trend = nowScore - prevScore;

  const busiestCityState = useMemo(() => {
    const pp = CITIES.find((c) => c.id === "pp");
    if (!pp) return null;
    return { city: pp, state: snapshot.cityStates.pp };
  }, [snapshot]);

  const forecastPP = useMemo(() => {
    const area = AREAS.find((a) => a.id === "h-monivong") ?? AREAS[0];
    return forecastArea(area, clock, 12);
  }, [clock]);
  const peakPoint = useMemo(
    () => [...forecastPP.slice(1)].sort((a, b) => b.utilization - a.utilization)[0],
    [forecastPP],
  );

  const worstRoads = useMemo(
    () =>
      ROADS.map((r) => ({ road: r, state: snapshot.roadStates[r.id] }))
        .sort((a, b) => b.state.utilization - a.state.utilization)
        .slice(0, 4),
    [snapshot],
  );

  const topIncidents = useMemo(() => snapshot.incidents.slice(0, 4), [snapshot]);

  const busiestArea = national.busiestArea
    ? AREAS.find((a) => a.id === national.busiestArea?.id)
    : null;

  return (
    <div className="panel-body">
      <section className="card status-card">
        <div className="status-top">
          <Gauge
            value={national.utilization}
            level={national.level}
            label={lang === "en" ? LEVEL_EN[national.level - 1] : LEVEL_KM[national.level - 1]}
            sublabel={lang === "en" ? "national congestion index" : "សន្ទស្សន៍កកកុញជាតិ"}
          />
          <div className="status-stats">
            <div className="status-row">
              <span>{lang === "en" ? "Network speed" : "ល្បឿនបណ្តាញ"}</span>
              <b>{national.avgSpeed} km/h</b>
            </div>
            <div className="status-row">
              <span>{lang === "en" ? "Incidents" : "ហេតុការណ៍"}</span>
              <b>{national.incidents}</b>
            </div>
            <div className="status-row">
              <span>{lang === "en" ? "Trend 30m" : "និន្នាការ ៣០នាទី"}</span>
              <Trend value={trend} />
            </div>
            <div className="mini-spark" aria-hidden>
              <svg viewBox={`0 0 ${trendValues.length * 6} 30`} preserveAspectRatio="none">
                {trendValues.map((p, i) => (
                  <rect
                    key={i}
                    x={i * 6 + 1}
                    width="4"
                    y={30 - p * 26}
                    height={p * 26}
                    rx="1.3"
                    fill={levelColor(national.level)}
                    opacity={0.25 + (i / trendValues.length) * 0.65}
                  />
                ))}
              </svg>
            </div>
          </div>
        </div>
        {busiestArea && national.busiestArea && (
          <button className="busiest" onClick={() => onSelect({ kind: "area", id: busiestArea.id })}>
            <span className="busiest-label">
              <AlertIcon size={14} /> {lang === "en" ? "Busiest right now" : "កកកុញបំផុតឥឡូវ"}
            </span>
            <span className="busiest-name">
              <b>{lang === "en" ? busiestArea.nameEn : busiestArea.nameKm}</b>
              <small>{busiestArea.city}</small>
              <LevelPill level={national.busiestArea.level} lang={lang} compact />
            </span>
          </button>
        )}
      </section>

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Next 12 hours" : "១២ ម៉ោងបន្ទាប់"}
              <small>{lang === "en" ? "Monivong Blvd forecast" : "ការព្យាករណ៍មហាវិថីមុនីវង្ស"}</small>
            </>
          }
          action={
            <span className="legend-inline">
              <i className="lg-line" /> {lang === "en" ? "load" : "បន្ទុក"}
              <i className="lg-rain" /> {lang === "en" ? "rain" : "ភ្លៀង"}
            </span>
          }
        />
        <ForecastChart points={forecastPP} />
        <div className="forecast-note">
          <ClockIcon size={13} />
          {peakPoint && (
            <span>
              {lang === "en" ? "Peak " : "កំពូល "}
              <b>{peakPoint.hourLabel}</b> at {Math.round(peakPoint.utilization * 100)}%
            </span>
          )}
        </div>
      </section>

      <div className="metric-grid">
        <Metric
          label={lang === "en" ? "Junctions live" : "ចំណុចបន្តបន្ទាប់"}
          value={AREAS.length}
          hint={`${ROADS.length} ${lang === "en" ? "corridors" : "ផ្លូវជាតិ"}`}
          icon={<CarIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Avg. delay / corridor" : "ការយឺតយ៉ាវ / ផ្លូវ"}
          value={national.delayedMinutes}
          unit="min"
          icon={<ClockIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Provinces with rain" : "ខេត្តមានភ្លៀង"}
          value={Math.round(national.rainShare * CITIES.length)}
          hint={`${Math.round(national.rainShare * 100)}%`}
          icon={<RainIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Busiest corridor" : "ផ្លូវកកកុញបំផុត"}
          value={national.busiestRoad?.code ?? "—"}
          accent={national.busiestRoad ? levelColor(national.busiestRoad.level) : undefined}
          icon={<RoadIcon size={14} />}
        />
      </div>

      {busiestCityState && (
        <section className="card pp-card">
          <div className="pp-head">
            <div>
              <span className="eyebrow">{lang === "en" ? "Capital" : "រាជធានី"}</span>
              <h3>{lang === "en" ? "Phnom Penh" : "ភ្នំពេញ"}</h3>
            </div>
            <div className="pp-score">
              <b style={{ color: levelColor(busiestCityState.state.level) }}>
                {Math.round(busiestCityState.state.utilization * 100)}
              </b>
              <small>{lang === "en" ? "index" : "សន្ទស្សន៍"}</small>
            </div>
          </div>
          <div className="pp-bars">
            {CITIES.filter((c) => snapshot.cityStates[c.id] && !["pp"].includes(c.id))
              .sort((a, b) => snapshot.cityStates[b.id].utilization - snapshot.cityStates[a.id].utilization)
              .slice(0, 5)
              .map((c) => {
                const st = snapshot.cityStates[c.id];
                return (
                  <button key={c.id} className="bar-row" onClick={() => onSelect({ kind: "city", id: c.id })}>
                    <span className="bar-name">{lang === "en" ? c.nameEn : c.nameKm}</span>
                    <span className="bar-track">
                      <i style={{ width: `${Math.min(100, st.utilization * 100)}%`, background: levelColor(st.level) }} />
                    </span>
                    <b style={{ color: levelColor(st.level) }}>{Math.round(st.utilization * 100)}</b>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      <section className="card">
        <SectionHead
          title={lang === "en" ? "Corridors" : "ផ្លូវជាតិ"}
          action={
            <button className="link-btn" onClick={() => onTab("roads")}>
              {lang === "en" ? "All roads" : "ផ្លូវទាំងអស់"} →
            </button>
          }
        />
        <div className="road-mini-list">
          {worstRoads.map(({ road, state }) => (
            <button key={road.id} className="road-mini" onClick={() => onSelect({ kind: "road", id: road.id })}>
              <span className="road-code" style={{ borderColor: `${levelColor(state.level)}66`, color: levelColor(state.level) }}>
                {road.code}
              </span>
              <span className="road-mini-text">
                <b>
                  {lang === "en" ? road.from : road.nameKm.split(" – ")[0]} → {lang === "en" ? road.to : road.nameKm.split(" – ").slice(-1)[0]}
                </b>
                <small>
                  {state.speed} km/h · {state.delayMin > 0 ? `+${state.delayMin} min` : "free flow"}
                </small>
              </span>
              <LevelPill level={state.level} lang={lang} compact />
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <SectionHead
          title={lang === "en" ? "Nearby incidents" : "ហេតុការណ៍"}
          action={
            <button className="link-btn" onClick={() => onTab("incidents")}>
              {lang === "en" ? "Feed" : "ព័ត៌មាន"} →
            </button>
          }
        />
        <div className="incident-mini-list">
          {topIncidents.map((inc) => (
            <button key={inc.id} className="incident-mini" onClick={() => onSelect({ kind: "area", id: inc.areaId })}>
              <span className={`inc-ic type-${inc.type}`}>{INCIDENT_LABEL[inc.type]?.slice(0, 1)}</span>
              <span className="inc-text">
                <b>{lang === "en" ? inc.titleEn : inc.titleKm}</b>
                <small>
                  {inc.road} · {inc.areaName}
                </small>
              </span>
              <span className="inc-delay">+{inc.delayMin}m</span>
            </button>
          ))}
        </div>
      </section>

      <button className="trip-cta" onClick={() => onTab("trip")}>
        <TripIcon size={20} />
        <span>
          <b>{lang === "en" ? "Plan a trip" : "រៀបចំដំណើរ"}</b>
          <small>
            {lang === "en" ? "Compare routes & departure windows" : "ប្រៀបធៀបផ្លូវ និងពេលចេញដំណើរ"}
          </small>
        </span>
        <span className="cta-arrow">→</span>
      </button>
    </div>
  );
}
