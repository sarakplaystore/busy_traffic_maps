import { useMemo } from "react";
import {
  INCIDENT_META,
  driveEstimate,
  fmtKmh,
  fmtPct,
  forecastFor,
  levelColor,
  timeAgo,
  type CityView,
  type LiveIncident,
  type LiveSnapshot,
  type ProbeView,
  type RoadView,
} from "../lib/live";
import { fmtDuration } from "../lib/format";
import type { Lang, Selection } from "../types";
import { ArrowUpRight, CarIcon, ClockIcon, CloseIcon, RainIcon, RoadIcon } from "./icons";
import { RainChart } from "./sparkline";
import { LevelPill, LoadBar, Metric, SourceLine } from "./ui";

interface Props {
  selection: Selection;
  snapshot: LiveSnapshot;
  lang: Lang;
  onClose: () => void;
  onSelect: (s: Selection) => void;
  now: number;
}

export function DetailDrawer({ selection, snapshot, lang, onClose, onSelect, now }: Props) {
  return (
    <div className="drawer">
      <button className="drawer-close" onClick={onClose} aria-label="Close">
        <CloseIcon size={16} />
      </button>
      {selection.kind === "probe" && (
        <ProbeDetail probe={snapshot.probes[selection.id] ?? null} snapshot={snapshot} lang={lang} onSelect={onSelect} now={now} />
      )}
      {selection.kind === "city" && (
        <CityDetail city={snapshot.cities[selection.id] ?? null} snapshot={snapshot} lang={lang} onSelect={onSelect} now={now} />
      )}
      {selection.kind === "road" && (
        <RoadDetail road={snapshot.roads[selection.id] ?? null} snapshot={snapshot} lang={lang} onSelect={onSelect} now={now} />
      )}
      {selection.kind === "incident" && (
        <IncidentDetail
          incident={snapshot.incidents.find((i) => i.id === selection.id) ?? null}
          lang={lang}
          now={now}
        />
      )}
    </div>
  );
}

function Measurement({ sample }: { sample: ProbeView["sample"] }) {
  if (!sample) {
    return (
      <SourceLine tone="warn">
        No provider measurement at this point yet. Nothing is estimated here.
      </SourceLine>
    );
  }
  return (
    <>
      <span className="tip-sub source-tag">
        {sample.source === "tomtom"
          ? "TomTom Traffic Flow"
          : sample.source === "here"
            ? "HERE Traffic v7"
            : "Waze live map"}{" "}
        · confidence {Math.round(sample.confidence * 100)}%
      </span>
    </>
  );
}

function ProbeDetail({
  probe,
  snapshot,
  lang,
  onSelect,
  now,
}: {
  probe: ProbeView | null;
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  now: number;
}) {
  const forecast = useMemo(() => forecastFor(probe?.weather ?? null), [probe]);
  if (!probe) return <div className="detail"><p>Unknown point.</p></div>;
  const sample = probe.sample;
  const color = levelColor(probe.level);
  const city = Object.values(snapshot.cities).find((c) => c.nameEn === probe.city);
  const road = probe.roadId ? snapshot.roads[probe.roadId] ?? null : null;
  const nearestRoad = road ?? nearestRoadTo(snapshot, probe);
  const estimate = nearestRoad
    ? driveEstimate({
        distanceKm: 10,
        osrmMinutes: null,
        level: nearestRoad.level,
        avgRatio: nearestRoad.avgRatio,
        freeFlowKmh: nearestRoad.freeFlowKmh,
      })
    : null;

  return (
    <div className="detail">
      <span className="eyebrow">
        {probe.kind === "corridor"
          ? lang === "en"
            ? "Corridor probe"
            : "ចំណុចផ្លូវ"
          : probe.kind === "junction"
            ? lang === "en"
              ? "Junction"
              : "ចំណុចប្រសព្វ"
            : lang === "en"
              ? "Hotspot"
              : "ចំណុចកកកុញ"}
      </span>
      <h2>{lang === "en" ? probe.nameEn : probe.nameKm}</h2>
      <div className="detail-sub">
        {city ? (
          <button className="chip-link" onClick={() => onSelect({ kind: "city", id: city.id })}>
            {lang === "en" ? city.nameEn : city.nameKm} <ArrowUpRight size={12} />
          </button>
        ) : (
          <span>{probe.city}</span>
        )}
        {nearestRoad && (
          <>
            <span className="dot-sep">·</span>
            <button className="chip-link" onClick={() => onSelect({ kind: "road", id: nearestRoad.road.id })}>
              {nearestRoad.road.code} <ArrowUpRight size={12} />
            </button>
          </>
        )}
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{sample ? `${sample.speedKmh} km/h` : "no data"}</b>
          <small>
            {sample
              ? lang === "en"
                ? `measured · free flow ${sample.freeFlowKmh} km/h`
                : `វាស់ · ទំនេរ ${sample.freeFlowKmh} គ.ម/ម៉`
              : lang === "en"
                ? "not measured by the provider"
                : "មិនបានវាស់"}
          </small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={probe.level} lang={lang} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "of free flow" : "នៃល្បឿនទំនេរ"} value={sample ? fmtPct(sample.ratio) : "—"} icon={<CarIcon size={13} />} />
        <Metric label={lang === "en" ? "Free flow" : "ល្បឿនទំនេរ"} value={sample ? fmtKmh(sample.freeFlowKmh) : "—"} icon={<RoadIcon size={13} />} />
        <Metric label={lang === "en" ? "Measured" : "វាស់នៅ"} value={snapshot.lastUpdated ? timeAgo(snapshot.lastUpdated, now) : "—"} icon={<ClockIcon size={13} />} />
        <Metric
          label={lang === "en" ? "Weather" : "អាកាសធាតុ"}
          value={probe.weather?.tempC !== null && probe.weather?.tempC !== undefined ? `${Math.round(probe.weather.tempC)}°C` : "—"}
          hint={probe.weather?.weatherLabel}
          icon={<RainIcon size={13} />}
          accent={(probe.weather?.rainMm ?? 0) > 0.2 ? "#38bdf8" : undefined}
        />
      </div>

      <Measurement sample={sample} />

      {estimate && (
        <div className="detail-section">
          <h3>{lang === "en" ? `Next 10 km on ${nearestRoad?.road.code}` : `១០ គ.ម បន្ទាប់`}</h3>
          <div className="detail-list">
            <div className="detail-list-row">
              <span>
                <b>{estimate.minutes === null ? "—" : fmtDuration(estimate.minutes)}</b>
                <small>{estimate.note}</small>
              </span>
              <LevelPill level={nearestRoad?.level ?? 0} lang={lang} compact />
            </div>
          </div>
        </div>
      )}

      <div className="detail-section">
        <h3>{lang === "en" ? "Rain forecast" : "ការព្យាករណ៍ភ្លៀង"}</h3>
        {forecast.length > 1 ? (
          <>
            <RainChart hours={forecast} lang={lang} height={80} />
            <span className="tip-sub source-tag">Open-Meteo hourly</span>
          </>
        ) : (
          <SourceLine tone="warn">No hourly forecast for this location.</SourceLine>
        )}
      </div>
    </div>
  );
}

function nearestRoadTo(snapshot: LiveSnapshot, probe: ProbeView): RoadView | null {
  let best: RoadView | null = null;
  let bestD = Infinity;
  for (const rv of Object.values(snapshot.roads)) {
    if (rv.measured === 0) continue;
    for (const p of rv.probes) {
      const dx = (p.center[0] - probe.center[0]) * 111 * Math.cos((probe.center[1] * Math.PI) / 180);
      const dy = (p.center[1] - probe.center[1]) * 111;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = rv;
      }
    }
  }
  return best;
}

function CityDetail({
  city,
  snapshot,
  lang,
  onSelect,
  now,
}: {
  city: CityView | null;
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  now: number;
}) {
  const forecast = useMemo(() => forecastFor(city?.weather ?? null), [city]);
  if (!city) return <div className="detail"><p>Unknown province.</p></div>;
  const color = levelColor(city.level);
  const locals = city.probes
    .slice()
    .sort((a, b) => (a.sample?.ratio ?? 2) - (b.sample?.ratio ?? 2));
  const weather = city.weather;

  return (
    <div className="detail">
      <span className="eyebrow">{lang === "en" ? "Province" : "ខេត្ត"}</span>
      <h2>{lang === "en" ? city.nameEn : city.nameKm}</h2>
      <div className="detail-sub">
        <span>{lang === "en" ? city.nameKm : city.nameEn}</span>
        <span className="dot-sep">·</span>
        <span>
          {city.measured} / {city.probes.length} {lang === "en" ? "probes measured" : "ចំណុចបានវាស់"}
        </span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{city.avgRatio === null ? "no data" : `${Math.round(city.avgRatio * 100)}%`}</b>
          <small>{lang === "en" ? "of free-flow speed, measured" : "នៃល្បឿនទំនេរដែលបានវាស់"}</small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={city.level} lang={lang} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "Mean speed" : "ល្បឿនមធ្យម"} value={fmtKmh(city.avgSpeedKmh)} icon={<CarIcon size={13} />} />
        <Metric
          label={lang === "en" ? "Temperature" : "សីតុណ្ហភាព"}
          value={weather?.tempC !== null && weather?.tempC !== undefined ? `${Math.round(weather.tempC)}°C` : "—"}
          hint={weather?.weatherLabel}
          icon={<RainIcon size={13} />}
        />
        <Metric
          label={lang === "en" ? "Rain now" : "ភ្លៀងឥឡូវ"}
          value={weather?.precipitationMm !== null && weather?.precipitationMm !== undefined ? `${weather.precipitationMm.toFixed(1)} mm` : "—"}
          icon={<RainIcon size={13} />}
          accent={(weather?.rainMm ?? 0) > 0.2 ? "#38bdf8" : undefined}
        />
        <Metric label={lang === "en" ? "Updated" : "ធ្វើបច្ចុប្បន្នភាព"} value={snapshot.lastUpdated ? timeAgo(snapshot.lastUpdated, now) : "—"} icon={<ClockIcon size={13} />} />
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "Rain forecast" : "ការព្យាករណ៍ភ្លៀង"}</h3>
        {forecast.length > 1 ? (
          <>
            <RainChart hours={forecast} lang={lang} height={80} />
            <span className="tip-sub source-tag">Open-Meteo · {city.nameEn}</span>
          </>
        ) : (
          <SourceLine tone="warn">No hourly forecast available.</SourceLine>
        )}
      </div>

      <div className="detail-section">
        <h3>{lang === "en" ? "Monitored points" : "ចំណុចតាមដាន"}</h3>
        <div className="detail-list">
          {locals.map((p) => (
            <button key={p.id} className="detail-list-row" onClick={() => onSelect({ kind: "probe", id: p.id })}>
              <span>
                <b>{lang === "en" ? p.nameEn : p.nameKm}</b>
                <small>{p.sample ? `${p.sample.speedKmh} km/h` : lang === "en" ? "unmeasured" : "គ្មានទិន្នន័យ"}</small>
              </span>
              <LevelPill level={p.level} lang={lang} compact />
            </button>
          ))}
          {locals.length === 0 && <SourceLine tone="warn">No probe points in this province.</SourceLine>}
        </div>
      </div>
    </div>
  );
}

function RoadDetail({
  road,
  snapshot,
  lang,
  onSelect,
  now,
}: {
  road: RoadView | null;
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  now: number;
}) {
  if (!road) return <div className="detail"><p>Unknown road.</p></div>;
  const color = levelColor(road.level);
  const incidents = snapshot.incidents.filter((i) => i.road === road.road.code);

  return (
    <div className="detail">
      <span className="eyebrow">{lang === "en" ? "National road" : "ផ្លូវជាតិ"}</span>
      <h2>
        <span className="road-code lg" style={{ borderColor: `${color}66`, color }}>
          {road.road.code}
        </span>{" "}
        {lang === "en" ? road.road.from : road.road.nameKm.split(" – ")[0]} →{" "}
        {lang === "en" ? road.road.to : road.road.nameKm.split(" – ").slice(-1)[0]}
      </h2>
      <div className="detail-sub">
        <span>
          {road.road.lengthKm} km · {road.road.lanes} {lang === "en" ? "lanes" : "គន្លង"}
        </span>
        <span className="dot-sep">·</span>
        <span>
          {road.measured} {lang === "en" ? "probes measured" : "ចំណុចវាស់"}
        </span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${color}44` }}>
        <div>
          <b style={{ color }}>{road.avgRatio === null ? "no data" : `${Math.round(road.avgRatio * 100)}%`}</b>
          <small>{lang === "en" ? "mean measured speed vs free flow" : "ល្បឿនវាស់ធៀបនឹងល្បឿនទំនេរ"}</small>
        </div>
        <div className="detail-headline-right">
          <LevelPill level={road.level} lang={lang} />
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "Mean speed" : "ល្បឿន"} value={fmtKmh(road.avgSpeedKmh)} icon={<CarIcon size={13} />} hint={road.freeFlowKmh === null ? undefined : `${lang === "en" ? "free flow" : "ទំនេរ"} ${road.freeFlowKmh}`} />
        <Metric label={lang === "en" ? "Corridor length" : "ប្រវែង"} value={road.road.lengthKm} unit="km" icon={<RoadIcon size={13} />} />
        <Metric label={lang === "en" ? "Probes" : "ចំណុច"} value={road.measured} icon={<RoadIcon size={13} />} />
        <Metric label={lang === "en" ? "Updated" : "ធ្វើបច្ចុប្បន្នភាព"} value={snapshot.lastUpdated ? timeAgo(snapshot.lastUpdated, now) : "—"} icon={<ClockIcon size={13} />} />
      </div>

      {road.measured === 0 && (
        <SourceLine tone="warn">
          {lang === "en"
            ? "No probe on this corridor returned a measurement. The line on the map is dashed to show that."
            : "គ្មានចំណុចវាស់នៅផ្លូវនេះទេ។"}
        </SourceLine>
      )}

      <div className="detail-section">
        <h3>{lang === "en" ? "Measured stretches" : "ផ្នែកដែលបានវាស់"}</h3>
        <div className="detail-list">
          {road.probes.map((p) => (
            <button key={p.id} className="detail-list-row" onClick={() => onSelect({ kind: "probe", id: p.id })}>
              <span>
                <b>{lang === "en" ? p.nameEn : p.nameKm}</b>
                <small>{p.sample ? `${p.sample.speedKmh} km/h · ${Math.round(p.sample.ratio * 100)}%` : lang === "en" ? "unmeasured" : "គ្មានទិន្នន័យ"}</small>
              </span>
              <span className="row-side">
                {p.sample && <LoadBar value={p.sample.ratio} level={p.level} width="56px" />}
                <LevelPill level={p.level} lang={lang} compact />
              </span>
            </button>
          ))}
          {road.probes.length === 0 && (
            <SourceLine tone="warn">{lang === "en" ? "No probe assigned to this corridor." : "គ្មានចំណុចតាមដាន។"}</SourceLine>
          )}
        </div>
      </div>

      {incidents.length > 0 && (
        <div className="detail-section">
          <h3>{lang === "en" ? "Reported on this road" : "ហេតុការណ៍លើផ្លូវនេះ"}</h3>
          {incidents.slice(0, 5).map((inc) => (
            <button key={inc.id} className="detail-incident" onClick={() => onSelect({ kind: "incident", id: inc.id })}>
              <b>{inc.title}</b>
              <span>
                {inc.from || "—"} · {inc.delayMin !== null ? `+${inc.delayMin} min` : inc.provider}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function IncidentDetail({ incident, lang, now }: { incident: LiveIncident | null; lang: Lang; now: number }) {
  if (!incident) return <div className="detail"><p>This incident is no longer reported.</p></div>;
  const meta = INCIDENT_META[incident.category];
  return (
    <div className="detail">
      <span className="eyebrow">{lang === "en" ? "Live incident" : "ហេតុការណ៍ផ្ទាល់"}</span>
      <h2>{incident.title}</h2>
      <div className="detail-sub">
        <span>{incident.road || incident.from || "Cambodia"}</span>
        <span className="dot-sep">·</span>
        <span>{timeAgo(incident.startTime, now)}</span>
      </div>

      <div className="detail-headline" style={{ borderColor: `${meta.color}44` }}>
        <div>
          <b style={{ color: meta.color }}>{lang === "en" ? meta.en : meta.km}</b>
          <small>{incident.provider}</small>
        </div>
        <div className="detail-headline-right">
          {incident.delayMin !== null && (
            <span className="inc-delay">
              +{incident.delayMin} <small>min</small>
            </span>
          )}
        </div>
      </div>

      <div className="metric-grid tight">
        <Metric label={lang === "en" ? "From" : "ពី"} value={<span className="small-value">{incident.from || "—"}</span>} />
        <Metric label={lang === "en" ? "To" : "ទៅ"} value={<span className="small-value">{incident.to || "—"}</span>} />
        <Metric label={lang === "en" ? "Length" : "ប្រវែង"} value={incident.lengthKm !== null ? incident.lengthKm.toFixed(1) : "—"} unit="km" />
        <Metric label={lang === "en" ? "Started" : "ចាប់ផ្តើម"} value={incident.startTime ? timeAgo(incident.startTime, now) : "—"} />
      </div>

      {incident.description && <p className="incident-description">{incident.description}</p>}
      {incident.sourceUrl && (
        <a className="link-btn" href={incident.sourceUrl} target="_blank" rel="noreferrer">
          {lang === "en" ? "Open source" : "ប្រភព"} ↗
        </a>
      )}
      <SourceLine tone="muted">
        {lang === "en"
          ? incident.provider === "waze"
            ? "Detail as reported by Waze driver reports."
            : "Detail as reported by TomTom Traffic Incidents."
          : incident.provider === "waze"
            ? "ព័ត៌មានពីរបាយការណ៍អ្នកបើកបរ Waze។"
            : "ព័ត៌មានពី TomTom។"}
      </SourceLine>
    </div>
  );
}
