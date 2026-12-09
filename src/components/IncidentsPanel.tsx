import { useMemo, useState } from "react";
import { EVENTS, levelColor, type Incident, type IncidentType, type Snapshot } from "../lib/sim";
import type { Lang, Selection } from "../types";
import { AlertIcon, ClockIcon, ConstructionIcon, RainIcon, RoadIcon } from "./icons";
import { SectionHead } from "./ui";

const TYPE_META: Record<IncidentType, { en: string; km: string; color: string }> = {
  construction: { en: "Works", km: "ការងារ", color: "#f59e0b" },
  flood: { en: "Flooding", km: "ទឹកជំនន់", color: "#38bdf8" },
  crash: { en: "Collision", km: "ប៉ះទង្គិច", color: "#ef4444" },
  breakdown: { en: "Breakdown", km: "ខូច", color: "#a78bfa" },
  checkpoint: { en: "Checkpoint", km: "ត្រួតពិនិត្យ", color: "#94a3b8" },
  procession: { en: "Convoy", km: "ក្បួន", color: "#f472b6" },
};

const SEV_LABEL = ["", "low", "medium", "high"];

export function IncidentsPanel({
  snapshot,
  lang,
  onSelect,
}: {
  snapshot: Snapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const [filter, setFilter] = useState<IncidentType | "all">("all");
  const [today] = useState(() => new Date());

  const incidents = useMemo(
    () => (filter === "all" ? snapshot.incidents : snapshot.incidents.filter((i) => i.type === filter)),
    [snapshot, filter],
  );

  const upcoming = useMemo(() => {
    const now = snapshot.clock;
    const dayMs = 86400000;
    const startOfToday = Date.UTC(now.ict.getUTCFullYear(), now.ict.getUTCMonth(), now.ict.getUTCDate());
    return EVENTS.map((e) => {
      const target = Date.parse(`${e.date}T00:00:00Z`);
      return { ...e, inDays: Math.round((target - startOfToday) / dayMs) };
    })
      .filter((e) => e.inDays >= -1 && e.inDays <= 75)
      .sort((a, b) => a.inDays - b.inDays)
      .slice(0, 6);
  }, [snapshot.clock]);

  const counts = useMemo(() => {
    const map = new Map<IncidentType, number>();
    for (const i of snapshot.incidents) map.set(i.type, (map.get(i.type) ?? 0) + 1);
    return map;
  }, [snapshot.incidents]);

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Incident feed" : "ព័ត៌មានហេតុការណ៍"}
              <small>
                {snapshot.incidents.length} {lang === "en" ? "active · updated" : "សកម្ម"} {snapshot.clock.hourLabel}
              </small>
            </>
          }
        />
        <div className="chips-scroll">
          <button className={`chip ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>
            {lang === "en" ? "All" : "ទាំងអស់"} <b>{snapshot.incidents.length}</b>
          </button>
          {(Object.keys(TYPE_META) as IncidentType[])
            .filter((t) => (counts.get(t) ?? 0) > 0 || filter === t)
            .map((t) => (
              <button
                key={t}
                className={`chip ${filter === t ? "on" : ""}`}
                onClick={() => setFilter(t)}
                style={filter === t ? { borderColor: TYPE_META[t].color, color: TYPE_META[t].color } : undefined}
              >
                <i style={{ background: TYPE_META[t].color }} />
                {lang === "en" ? TYPE_META[t].en : TYPE_META[t].km}
                <b>{counts.get(t) ?? 0}</b>
              </button>
            ))}
        </div>
        <div className="incident-list">
          {incidents.map((inc) => (
            <IncidentRow key={inc.id} inc={inc} lang={lang} onSelect={onSelect} />
          ))}
          {incidents.length === 0 && (
            <div className="empty-inline">
              <AlertIcon size={18} />
              {lang === "en" ? "No incidents of this type right now." : "គ្មានហេតុការណ៍ប្រភេទនេះទេ។"}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Demand calendar" : "ប្រតិទិនតម្រូវការ"}
              <small>{lang === "en" ? "holidays, festivals & events" : "បុណ្យ និងព្រឹត្តិការណ៍"}</small>
            </>
          }
        />
        <div className="event-list">
          {upcoming.map((e) => (
            <div key={e.id} className={`event-row ev-${e.icon}`}>
              <span className="event-date">
                <b>{e.inDays === 0 ? (lang === "en" ? "Today" : "ថ្ងៃនេះ") : e.inDays === 1 ? (lang === "en" ? "Tmrw" : "ថ្ងៃស្អែក") : `${e.inDays}d`}</b>
                <small>{e.date.slice(5)}</small>
              </span>
              <span className="event-text">
                <b>{lang === "en" ? e.titleEn : e.titleKm}</b>
                <small>
                  {e.city} · +{Math.round((e.demand - 1) * 100)}% demand
                </small>
              </span>
              <span className="event-icon">
                {e.icon === "holiday" ? "🪔" : e.icon === "race" ? "🏃" : e.icon === "concert" ? "🎤" : e.icon === "market" ? "🛍" : "🎪"}
              </span>
            </div>
          ))}
          {upcoming.length === 0 && (
            <div className="empty-inline">
              <ClockIcon size={16} /> {lang === "en" ? "No major events in the next 75 days." : "គ្មានព្រឹត្តិការណ៍ធំក្នុង ៧៥ ថ្ងៃ។"}
            </div>
          )}
        </div>
        <p className="fine-print">
          <RainIcon size={12} />{" "}
          {today.getTime() > 0 &&
            (lang === "en"
              ? "Flood alerts rise automatically when a monsoon cell overlaps a junction."
              : "ការជូនដំណឹងទឹកជំនន់កើនឡើងដោយស្វ័យប្រវត្តិពេលមានភ្លៀង។")}
        </p>
      </section>
    </div>
  );
}

function IncidentRow({ inc, lang, onSelect }: { inc: Incident; lang: Lang; onSelect: (s: Selection) => void }) {
  const meta = TYPE_META[inc.type];
  return (
    <button className="incident-row" onClick={() => inc.areaId !== "works" && onSelect({ kind: "area", id: inc.areaId })}>
      <span className="inc-sev" style={{ background: `${meta.color}22`, color: meta.color, borderColor: `${meta.color}55` }}>
        {inc.type === "construction" ? <ConstructionIcon size={15} /> : inc.type === "flood" ? <RainIcon size={15} /> : <AlertIcon size={15} />}
      </span>
      <span className="inc-main">
        <b>
          {lang === "en" ? inc.titleEn : inc.titleKm}
          {inc.planned && <em className="planned">planned</em>}
        </b>
        <small>
          <RoadIcon size={11} /> {inc.road} · {inc.areaName} · {inc.started}
        </small>
        <span className="inc-tags">
          <i style={{ background: `${meta.color}22`, color: meta.color }}>{lang === "en" ? meta.en : meta.km}</i>
          <i className="sev" style={{ color: levelColor((inc.severity + 1) as 2 | 3 | 4) }}>
            {SEV_LABEL[inc.severity]} severity
          </i>
        </span>
      </span>
      <span className="inc-time">
        <b>+{inc.delayMin}</b>
        <small>min</small>
      </span>
    </button>
  );
}
