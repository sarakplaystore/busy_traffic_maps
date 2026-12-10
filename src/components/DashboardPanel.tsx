import { useMemo } from "react";
import {
  INCIDENT_META,
  LEVEL_NAME,
  ROADS,
  forecastFor,
  fmtKmh,
  fmtPct,
  levelColor,
  sourceNotes,
  timeAgo,
  type LiveSnapshot,
  type Prose,
} from "../lib/live";
import type { Lang, Selection, Tab } from "../types";
import {
  AlertIcon,
  CalendarIcon,
  CarIcon,
  ClockIcon,
  RainIcon,
  RoadIcon,
  TripIcon,
} from "./icons";
import { HistoryChart, RainChart } from "./sparkline";
import { Gauge, LevelPill, LoadBar, Metric, SectionHead, SourceLine } from "./ui";

interface Props {
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  onTab: (t: Tab) => void;
  now: number;
  onRefresh: () => void;
}

const t = (lang: Lang, p: Prose) => (lang === "en" ? p.en : p.km);

export function DashboardPanel({ snapshot, lang, onSelect, onTab, now, onRefresh }: Props) {
  const { national, clock } = snapshot;
  const busyCity = useMemo(
    () =>
      Object.values(snapshot.cities)
        .filter((c) => c.avgRatio !== null)
        .sort((a, b) => (a.avgRatio ?? 1) - (b.avgRatio ?? 1))[0] ?? null,
    [snapshot.cities],
  );

  const ppWeather = snapshot.cities.pp?.weather ?? null;
  const ppForecast = useMemo(() => forecastFor(ppWeather), [ppWeather]);
  const wettestHour = useMemo(
    () =>
      [...ppForecast]
        .filter((h) => h.rainChance !== null)
        .sort((a, b) => (b.rainChance ?? 0) - (a.rainChance ?? 0))[0] ?? null,
    [ppForecast],
  );

  const worstRoads = useMemo(
    () =>
      Object.values(snapshot.roads)
        .filter((r) => r.measured > 0)
        .sort((a, b) => (a.avgRatio ?? 1) - (b.avgRatio ?? 1) || a.road.code.localeCompare(b.road.code))
        .slice(0, 4),
    [snapshot.roads],
  );

  const topIncidents = snapshot.incidents.slice(0, 4);
  const notes = sourceNotes(snapshot);
  const trafficNote = notes.find((n) => n.id === "traffic");
  const incidentNote = notes.find((n) => n.id === "incidents");
  const trafficKeyMissing = Boolean(trafficNote && !trafficNote.ok);
  const incidentKeyMissing = Boolean(incidentNote && !incidentNote.ok);
  const showApiKeySetup = Boolean(
    snapshot.status && (trafficKeyMissing || incidentKeyMissing),
  );
  const updated = timeAgo(snapshot.lastUpdated, now);

  return (
    <div className="panel-body">
      <section className="card status-card">
        <div className="status-top">
          <Gauge
            value={national.avgRatio}
            level={national.level}
            label={national.level === 0 ? (lang === "en" ? "Unmeasured" : "មិនបានវាស់") : t(lang, LEVEL_NAME[national.level])}
            sublabel={lang === "en" ? "measured speed / free flow" : "ល្បឿនវាស់ / ល្បឿនទំនេរ"}
          />
          <div className="status-stats">
            <div className="status-row">
              <span>{lang === "en" ? "Mean speed" : "ល្បឿនមធ្យម"}</span>
              <b>{fmtKmh(national.avgSpeedKmh)}</b>
            </div>
            <div className="status-row">
              <span>{lang === "en" ? "Probes measured" : "ចំណុចបានវាស់"}</span>
              <b>
                {national.measured}
                <small> / {national.budget}</small>
              </b>
            </div>
            <div className="status-row">
              <span>{lang === "en" ? "Congested probes" : "ចំណុចកកកុញ"}</span>
              <b style={{ color: national.congested ? "#f97316" : undefined }}>{national.congested}</b>
            </div>
            <div className="status-row">
              <span>{lang === "en" ? "Incidents" : "ហេតុការណ៍"}</span>
              <b>{snapshot.incidents.length}</b>
            </div>
          </div>
        </div>

        {snapshot.history.length > 1 ? (
          <div className="history-strip">
            <div className="history-head">
              <span>
                {lang === "en" ? "Measured this session" : "បានវាស់ក្នុងវគ្គនេះ"} · {snapshot.history.length}
              </span>
              <small>{updated ? `${lang === "en" ? "last " : "ចុងក្រោយ "}${updated}` : ""}</small>
            </div>
            <HistoryChart values={snapshot.history.map((h) => h.ratio)} />
          </div>
        ) : (
          <SourceLine tone={national.realtime ? "ok" : "warn"}>
            {national.realtime
              ? lang === "en"
                ? `Measuring ${national.measured} probe points via ${national.source}. The session chart grows with every reading.`
                : `កំពុងវាស់ ${national.measured} ចំណុចតាម ${national.source}។`
              : lang === "en"
                ? "No traffic measurements yet — no congestion value is shown until a provider reports one."
                : "មិនមានទិន្នន័យចរាចរណ៍ទេ — មិនបង្ហាញលេខរហូតដល់មានប្រភពពិត។"}
          </SourceLine>
        )}

        {national.worstProbe && national.worstProbe.sample && (
          <button className="busiest" onClick={() => onSelect({ kind: "probe", id: national.worstProbe!.id })}>
            <span className="busiest-label">
              <AlertIcon size={14} /> {lang === "en" ? "Slowest measured point" : "ចំណុចយឺតបំផុត"}
            </span>
            <span className="busiest-name">
              <b>{lang === "en" ? national.worstProbe.nameEn : national.worstProbe.nameKm}</b>
              <small>
                {national.worstProbe.city} · {fmtKmh(national.worstProbe.sample.speedKmh)} /{" "}
                {fmtKmh(national.worstProbe.sample.freeFlowKmh)} free
              </small>
              <LevelPill level={national.worstProbe.level} lang={lang} compact />
            </span>
          </button>
        )}
      </section>

      {showApiKeySetup && (
        <section className="card setup-card" aria-labelledby="api-key-setup-title">
          <SectionHead
            title={
              <>
                <span id="api-key-setup-title">
                  {lang === "en" ? "Set up live data" : "រៀបចំទិន្នន័យផ្ទាល់"}
                </span>
                <small>
                  {trafficKeyMissing
                    ? lang === "en"
                      ? "API key required for traffic providers"
                      : "ត្រូវការសោ API សម្រាប់ចរាចរណ៍"
                    : lang === "en"
                      ? "TomTom API key required for incidents"
                      : "ត្រូវការសោ TomTom សម្រាប់ហេតុការណ៍"}
                </small>
              </>
            }
          />
          <div className="setup-requirements">
            {trafficKeyMissing && (
              <p>
                <b>{lang === "en" ? "Traffic flow:" : "លំហូរចរាចរណ៍៖"}</b>{" "}
                {lang === "en" ? (
                  <>
                    add <code>TOMTOM_API_KEY</code> or <code>HERE_API_KEY</code>.
                  </>
                ) : (
                  <>
                    បន្ថែម <code>TOMTOM_API_KEY</code> ឬ <code>HERE_API_KEY</code>។
                  </>
                )}
              </p>
            )}
            {incidentKeyMissing && (
              <p>
                <b>{lang === "en" ? "Incidents & roadworks:" : "ហេតុការណ៍ និងការជួសជុលផ្លូវ៖"}</b>{" "}
                {lang === "en" ? (
                  <>
                    add <code>TOMTOM_API_KEY</code>.
                  </>
                ) : (
                  <>
                    បន្ថែម <code>TOMTOM_API_KEY</code>។
                  </>
                )}
              </p>
            )}
          </div>
          <p className="setup-note">
            {lang === "en"
              ? "Add the key in Vercel → Project Settings → Environment Variables, then redeploy. Keys stay server-side and are never entered in this page."
              : "បន្ថែមសោនៅ Vercel → Project Settings → Environment Variables រួចដាក់ពង្រាយម្ដងទៀត។ សោនៅតែរក្សាទុកខាងម៉ាស៊ីនមេ។"}
          </p>
          <div className="setup-actions">
            <a className="link-btn" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">
              {lang === "en" ? "Add key in Vercel" : "បន្ថែមសោនៅ Vercel"} ↗
            </a>
            {trafficKeyMissing && (
              <>
                <a
                  className="link-btn"
                  href={trafficNote?.docs ?? "https://developer.tomtom.com/traffic-api/documentation/traffic-flow"}
                  target="_blank"
                  rel="noreferrer"
                >
                  {lang === "en" ? "TomTom traffic docs" : "ឯកសារចរាចរណ៍ TomTom"} ↗
                </a>
                <a
                  className="link-btn"
                  href="https://www.here.com/docs/bundle/traffic-api-v7-api-reference"
                  target="_blank"
                  rel="noreferrer"
                >
                  {lang === "en" ? "HERE traffic docs" : "ឯកសារចរាចរណ៍ HERE"} ↗
                </a>
              </>
            )}
            {incidentKeyMissing && incidentNote?.docs && (
              <a className="link-btn" href={incidentNote.docs} target="_blank" rel="noreferrer">
                {lang === "en" ? "TomTom incident docs" : "ឯកសារហេតុការណ៍ TomTom"} ↗
              </a>
            )}
            <button className="link-btn" onClick={onRefresh}>
              {lang === "en" ? "Re-check providers" : "ពិនិត្យឡើងវិញ"} ↻
            </button>
          </div>
        </section>
      )}

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Rain · next 12 h" : "ភ្លៀង · ១២ ម៉ោង"}
              <small>
                {ppWeather
                  ? `${ppWeather.name === "pp" ? (lang === "en" ? "Phnom Penh" : "ភ្នំពេញ") : ppWeather.name} · Open-Meteo`
                  : lang === "en"
                    ? "waiting for forecast"
                    : "កំពុងរង់ចាំ"}
              </small>
            </>
          }
          action={
            ppWeather ? (
              <span className="legend-inline">
                <i className="lg-rain" /> {(ppWeather.precipitationMm ?? 0).toFixed(1)} mm now
              </span>
            ) : undefined
          }
        />
        {ppForecast.length > 1 ? (
          <>
            <RainChart hours={ppForecast} lang={lang} />
            <div className="forecast-note">
              <ClockIcon size={13} />
              {wettestHour && (
                <span>
                  {lang === "en" ? "Wettest " : "ភ្លៀងច្រើនបំផុត "}
                  <b>{wettestHour.hourLabel}</b> · {Math.round((wettestHour.rainChance ?? 0) * 100)}%
                  {wettestHour.precipMm !== null ? ` (${wettestHour.precipMm.toFixed(1)} mm)` : ""}
                </span>
              )}
            </div>
          </>
        ) : (
          <SourceLine tone="warn">
            {lang === "en"
              ? "Hourly forecast unavailable right now. Rain is never estimated."
              : "មិនមានការព្យាករណ៍ម៉ោងទេ។ ភ្លៀងមិនត្រូវបានប៉ាន់ស្មានទេ។"}
          </SourceLine>
        )}
      </section>

      <div className="metric-grid">
        <Metric
          label={lang === "en" ? "Coverage" : "ការគ្របដណ្តប់"}
          value={fmtPct(national.coverage)}
          hint={`${national.measured}/${national.budget} ${lang === "en" ? "probe points" : "ចំណុច"}`}
          icon={<CarIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Slowest corridor" : "ផ្លូវយឺតបំផុត"}
          value={national.worstRoad?.road.code ?? "—"}
          accent={national.worstRoad ? levelColor(national.worstRoad.level) : undefined}
          hint={national.worstRoad ? `${fmtPct(national.worstRoad.avgRatio)} · ${fmtKmh(national.worstRoad.avgSpeedKmh)}` : lang === "en" ? "no corridor measured" : "គ្មានទិន្នន័យ"}
          icon={<RoadIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Provinces with rain" : "ខេត្តមានភ្លៀង"}
          value={snapshot.weather ? national.rainyCities : "—"}
          hint={snapshot.weather ? `of ${snapshot.weather.points.length}` : lang === "en" ? "weather offline" : "គ្មានទិន្នន័យ"}
          icon={<RainIcon size={14} />}
        />
        <Metric
          label={lang === "en" ? "Next holiday" : "បុណ្យបន្ទាប់"}
          value={nextHolidayLabel(snapshot, lang)}
          hint={snapshot.holidays.length ? `${snapshot.holidays.length} in ${new Date().getUTCFullYear()}` : lang === "en" ? "holiday feed offline" : "គ្មានទិន្នន័យ"}
          icon={<CalendarIcon size={14} />}
        />
      </div>

      {busyCity && (
        <section className="card pp-card">
          <div className="pp-head">
            <div>
              <span className="eyebrow">{lang === "en" ? "Slowest province" : "ខេត្តយឺតបំផុត"}</span>
              <h3>{lang === "en" ? busyCity.nameEn : busyCity.nameKm}</h3>
            </div>
            <div className="pp-score">
              <b style={{ color: levelColor(busyCity.level) }}>{Math.round((busyCity.avgRatio ?? 0) * 100)}</b>
              <small>{lang === "en" ? "% of free flow" : "% នៃល្បឿនទំនេរ"}</small>
            </div>
          </div>
          <div className="pp-bars">
            {Object.values(snapshot.cities)
              .filter((c) => c.measured > 0)
              .sort((a, b) => (a.avgRatio ?? 1) - (b.avgRatio ?? 1))
              .slice(0, 6)
              .map((c) => (
                <button key={c.id} className="bar-row" onClick={() => onSelect({ kind: "city", id: c.id })}>
                  <span className="bar-name">{lang === "en" ? c.nameEn : c.nameKm}</span>
                  <LoadBar value={c.avgRatio} level={c.level} />
                  <b style={{ color: levelColor(c.level) }}>{Math.round((c.avgRatio ?? 0) * 100)}</b>
                </button>
              ))}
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
        {worstRoads.length ? (
          <div className="road-mini-list">
            {worstRoads.map((rv) => (
              <button key={rv.road.id} className="road-mini" onClick={() => onSelect({ kind: "road", id: rv.road.id })}>
                <span className="road-code" style={{ borderColor: `${levelColor(rv.level)}66`, color: levelColor(rv.level) }}>
                  {rv.road.code}
                </span>
                <span className="road-mini-text">
                  <b>
                    {lang === "en" ? rv.road.from : rv.road.nameKm.split(" – ")[0]} →{" "}
                    {lang === "en" ? rv.road.to : rv.road.nameKm.split(" – ").slice(-1)[0]}
                  </b>
                  <small>
                    {fmtKmh(rv.avgSpeedKmh)} · {fmtPct(rv.avgRatio)} free flow · {rv.measured} probes
                  </small>
                </span>
                <LevelPill level={rv.level} lang={lang} compact />
              </button>
            ))}
          </div>
        ) : (
          <SourceLine tone="warn">
            {lang === "en"
              ? `${ROADS.length} national corridors are mapped, none measured yet.`
              : `ផ្លូវជាតិ ${ROADS.length} ត្រូវបានគូស ប៉ុន្តែមិនទាន់វាស់។`}
          </SourceLine>
        )}
      </section>

      <section className="card">
        <SectionHead
          title={lang === "en" ? "Incidents" : "ហេតុការណ៍"}
          action={
            <button className="link-btn" onClick={() => onTab("incidents")}>
              {lang === "en" ? "Feed" : "ព័ត៌មាន"} →
            </button>
          }
        />
        {topIncidents.length ? (
          <div className="incident-mini-list">
            {topIncidents.map((inc) => {
              const meta = INCIDENT_META[inc.category];
              return (
                <button key={inc.id} className="incident-mini" onClick={() => onSelect({ kind: "incident", id: inc.id })}>
                  <span className="inc-ic" style={{ background: `${meta.color}22`, color: meta.color }}>
                    {meta.glyph}
                  </span>
                  <span className="inc-text">
                    <b>{inc.title}</b>
                    <small>
                      {inc.road || inc.from || "Cambodia"} · {inc.from || "—"}
                    </small>
                  </span>
                  <span className="inc-delay">{inc.delayMin !== null ? `+${inc.delayMin}m` : "—"}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <SourceLine tone={incidentNote?.ok ? "muted" : "warn"}>
            {incidentNote?.ok
              ? lang === "en"
                ? "The incident feed is configured and reports no active incidents in Cambodia right now."
                : "គ្មានហេតុការណ៍សកម្មទេ។"
              : lang === "en"
                ? "Incidents load from TomTom once TOMTOM_API_KEY is set. Nothing is invented meanwhile."
                : "ហេតុការណ៍ត្រូវការសោ TomTom។ មិនមានការប្រឌិតទេ។"}
          </SourceLine>
        )}
      </section>

      <button className="trip-cta" onClick={() => onTab("trip")}>
        <TripIcon size={20} />
        <span>
          <b>{lang === "en" ? "Plan a trip" : "រៀបចំដំណើរ"}</b>
          <small>
            {lang === "en" ? "OSRM distances + measured corridor speed" : "ចម្ងាយ OSRM និងល្បឿនវាស់"}
          </small>
        </span>
        <span className="cta-arrow">→</span>
      </button>

      <p className="fine-print attribution">
        {lang === "en" ? "Sources: " : "ប្រភព៖ "}
        {snapshot.attribution.join(" · ")}
        {clock.mode === "history" && (
          <>
            {" "}
            ·{" "}
            {lang === "en"
              ? `clock replayed ${clock.offsetMin} min back`
              : `ម៉ោងថយក្រោយ ${clock.offsetMin} នាទី`}
          </>
        )}
      </p>
    </div>
  );
}

function nextHolidayLabel(snapshot: LiveSnapshot, lang: Lang): string {
  const today = snapshot.clock.dayKey;
  const next = snapshot.holidays.find((h) => h.date >= today);
  if (!next) return "—";
  const days = Math.round((Date.parse(`${next.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days === 0 ? (lang === "en" ? "Today" : "ថ្ងៃនេះ") : `${days}d`;
}
