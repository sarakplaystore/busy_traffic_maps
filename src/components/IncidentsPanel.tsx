import { useMemo, useState } from "react";
import {
  INCIDENT_META,
  timeAgo,
  upcomingHolidays,
  type IncidentCategory,
  type LiveIncident,
  type LiveSnapshot,
} from "../lib/live";
import type { Lang, Selection } from "../types";
import { AlertIcon, CalendarIcon, ClockIcon, RoadIcon } from "./icons";
import { SectionHead, SourceLine } from "./ui";

export function IncidentsPanel({
  snapshot,
  lang,
  onSelect,
  now,
}: {
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
  now: number;
}) {
  const [filter, setFilter] = useState<IncidentCategory | "all">("all");

  const incidents = useMemo(
    () => (filter === "all" ? snapshot.incidents : snapshot.incidents.filter((i) => i.category === filter)),
    [snapshot.incidents, filter],
  );

  const counts = useMemo(() => {
    const map = new Map<IncidentCategory, number>();
    for (const i of snapshot.incidents) map.set(i.category, (map.get(i.category) ?? 0) + 1);
    return map;
  }, [snapshot.incidents]);

  const holidays = useMemo(() => upcomingHolidays(snapshot.holidays, snapshot.clock, 6), [snapshot.holidays, snapshot.clock]);
  const incidentsNote = snapshot.providers.find((p) => p.id === "incidents");
  const holidaysNote = snapshot.providers.find((p) => p.id === "holidays");
  const incidentsOk = incidentsNote?.configured ?? false;

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Incident feed" : "ព័ត៌មានហេតុការណ៍"}
              <small>
                {snapshot.incidents.length} {lang === "en" ? "reported" : "បានរាយការណ៍"}
                {snapshot.incidentsStatus ? ` · ${snapshot.incidentsStatus}` : ""}
              </small>
            </>
          }
        />
        <div className="chips-scroll">
          <button className={`chip ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>
            {lang === "en" ? "All" : "ទាំងអស់"} <b>{snapshot.incidents.length}</b>
          </button>
          {(Object.keys(INCIDENT_META) as IncidentCategory[])
            .filter((c) => (counts.get(c) ?? 0) > 0 || filter === c)
            .map((c) => (
              <button
                key={c}
                className={`chip ${filter === c ? "on" : ""}`}
                onClick={() => setFilter(c)}
                style={filter === c ? { borderColor: INCIDENT_META[c].color, color: INCIDENT_META[c].color } : undefined}
              >
                <i style={{ background: INCIDENT_META[c].color }} />
                {lang === "en" ? INCIDENT_META[c].en : INCIDENT_META[c].km}
                <b>{counts.get(c) ?? 0}</b>
              </button>
            ))}
        </div>

        {snapshot.incidents.length === 0 ? (
          <SourceLine tone={incidentsOk ? "muted" : "warn"}>
            {incidentsOk
              ? lang === "en"
                ? "No active incidents are reported inside Cambodia right now."
                : "គ្មានហេតុការណ៍សកម្មនៅកម្ពុជាទេ។"
              : lang === "en"
                ? "No incident key configured — the Live (Waze) view shows real-time reports. This list stays empty rather than showing sample events."
                : "មិនមានសោហេតុការណ៍ — ទិដ្ឋភាព Live (Waze) បង្ហាញរបាយការណ៍ផ្ទាល់។ បញ្ជីនេះនៅទទេជំនួសការបង្ហាញព្រឹត្តិការណ៍គំរូ។"}
          </SourceLine>
        ) : (
          <div className="incident-list">
            {incidents.map((inc) => (
              <IncidentRow key={inc.id} inc={inc} lang={lang} now={now} onSelect={onSelect} />
            ))}
            {incidents.length === 0 && (
              <div className="empty-inline">
                <AlertIcon size={18} />
                {lang === "en" ? "No incidents of this type right now." : "គ្មានហេតុការណ៍ប្រភេទនេះទេ។"}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Public holidays" : "ថ្ងៃឈប់សម្រាក"}
              <small>{holidaysNote?.detail ?? "Nager.Date"}</small>
            </>
          }
          action={<CalendarIcon size={14} />}
        />
        {holidays.length ? (
          <div className="event-list">
            {holidays.map(({ holiday, daysAway, dateLabel }) => (
              <div key={`${holiday.date}-${holiday.name}`} className="event-row">
                <span className="event-date">
                  <b>{daysAway === 0 ? (lang === "en" ? "Today" : "ថ្ងៃនេះ") : daysAway === 1 ? (lang === "en" ? "Tmrw" : "ស្អែក") : `${daysAway}d`}</b>
                  <small>{dateLabel}</small>
                </span>
                <span className="event-text">
                  <b>{holiday.nameEn}</b>
                  <small>
                    {holiday.localName ?? ""}
                    {holiday.localName ? " · " : ""}
                    {holiday.type}
                  </small>
                </span>
                <span className="event-icon">🪔</span>
              </div>
            ))}
          </div>
        ) : (
          <SourceLine tone="warn">
            {lang === "en"
              ? "Holiday feed unavailable right now — no dates are filled in."
              : "គ្មានទិន្នន័យថ្ងៃឈប់សម្រាកទេ។"}
          </SourceLine>
        )}
        <p className="fine-print">
          <ClockIcon size={12} />{" "}
          {lang === "en"
            ? "These are official public holidays from Nager.Date; no traffic effect is estimated."
            : "ថ្ងៃឈប់សម្រាកផ្លូវការពី Nager.Date។ ឥទ្ធិពលចរាចរណ៍មិនត្រូវបានប៉ាន់ស្មានទេ។"}
        </p>
      </section>
    </div>
  );
}

function IncidentRow({
  inc,
  lang,
  now,
  onSelect,
}: {
  inc: LiveIncident;
  lang: Lang;
  now: number;
  onSelect: (s: Selection) => void;
}) {
  const meta = INCIDENT_META[inc.category];
  return (
    <button className="incident-row" onClick={() => onSelect({ kind: "incident", id: inc.id })}>
      <span className="inc-sev" style={{ background: `${meta.color}22`, color: meta.color, borderColor: `${meta.color}55` }}>
        {meta.glyph}
      </span>
      <span className="inc-main">
        <b>{inc.title}</b>
        <small>
          <RoadIcon size={11} /> {inc.road || inc.from || "—"} · {inc.description || inc.provider} · {timeAgo(inc.startTime, now)}
        </small>
        <span className="inc-tags">
          <i style={{ background: `${meta.color}22`, color: meta.color }}>
            {lang === "en" ? meta.en : meta.km}
          </i>
          {inc.lengthKm !== null && (
            <i className="sev">{inc.lengthKm.toFixed(1)} km</i>
          )}
        </span>
      </span>
      <span className="inc-time">
        <b>{inc.delayMin === null ? "—" : `+${inc.delayMin}`}</b>
        <small>min</small>
      </span>
    </button>
  );
}
