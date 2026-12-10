import { useMemo, useState } from "react";
import { ROADS, fmtKmh, fmtPct, levelColor, type LiveSnapshot } from "../lib/live";
import type { Lang, Selection } from "../types";
import { CarIcon, ClockIcon, RoadIcon } from "./icons";
import { LevelPill, LoadBar, SectionHead, SourceLine } from "./ui";

type SortKey = "load" | "speed" | "length";

export function RoadsPanel({
  snapshot,
  lang,
  onSelect,
}: {
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const [sort, setSort] = useState<SortKey>("load");
  const [onlyMeasured, setOnlyMeasured] = useState(false);

  const rows = useMemo(() => {
    const list = ROADS.map((road) => snapshot.roads[road.id] ?? null).filter(
      (rv): rv is NonNullable<typeof rv> => rv !== null,
    );
    const filtered = onlyMeasured ? list.filter((rv) => rv.measured > 0) : list;
    return filtered.sort((a, b) => {
      if (sort === "speed") return (a.avgSpeedKmh ?? Infinity) - (b.avgSpeedKmh ?? Infinity);
      if (sort === "length") return b.road.lengthKm - a.road.lengthKm;
      const aMeasured = a.avgRatio === null ? 1 : 0;
      const bMeasured = b.avgRatio === null ? 1 : 0;
      if (aMeasured !== bMeasured) return bMeasured - aMeasured;
      return (a.avgRatio ?? 1) - (b.avgRatio ?? 1);
    });
  }, [snapshot.roads, sort, onlyMeasured]);

  const measuredCount = Object.values(snapshot.roads).filter((r) => r.measured > 0).length;

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "National corridors" : "ផ្លូវជាតិ"}
              <small>
                {measuredCount} / {ROADS.length} {lang === "en" ? "measured now" : "បានវាស់"}
              </small>
            </>
          }
        />
        <div className="filter-row">
          <div className="seg">
            {(
              [
                ["load", lang === "en" ? "Load" : "បន្ទុក"],
                ["speed", lang === "en" ? "Speed" : "ល្បឿន"],
                ["length", lang === "en" ? "Length" : "ប្រវែង"],
              ] as [SortKey, string][]
            ).map(([key, label]) => (
              <button key={key} className={sort === key ? "on" : ""} onClick={() => setSort(key)}>
                {label}
              </button>
            ))}
          </div>
          <label className="switch-row">
            <input type="checkbox" checked={onlyMeasured} onChange={(e) => setOnlyMeasured(e.target.checked)} />
            <span className="switch" />
            <span>{lang === "en" ? "Measured only" : "វាស់ប៉ុណ្ណោះ"}</span>
          </label>
        </div>
        <div className="road-list">
          {rows.map((rv) => {
            const color = levelColor(rv.level);
            const unmeasured = rv.measured === 0;
            return (
              <button key={rv.road.id} className={`road-card${unmeasured ? " unmeasured" : ""}`} onClick={() => onSelect({ kind: "road", id: rv.road.id })}>
                <div className="road-card-head">
                  <span className="road-code lg" style={{ borderColor: `${color}66`, color }}>
                    {rv.road.code}
                  </span>
                  <div className="road-card-title">
                    <b>{lang === "en" ? rv.road.nameEn : rv.road.nameKm}</b>
                    <small>
                      {lang === "en"
                        ? `${rv.road.lengthKm} km · ${rv.road.lanes}-lane`
                        : `${rv.road.lengthKm} គ.ម · ${rv.road.lanes} គន្លង`}
                    </small>
                  </div>
                  <LevelPill level={rv.level} lang={lang} compact />
                </div>
                <div className="road-load">
                  <LoadBar value={rv.avgRatio} level={rv.level} />
                  <b style={{ color }}>{rv.avgRatio === null ? "—" : fmtPct(rv.avgRatio)}</b>
                </div>
                <div className="road-stats">
                  <span>
                    <CarIcon size={13} /> {fmtKmh(rv.avgSpeedKmh)}
                  </span>
                  <span>
                    <ClockIcon size={13} /> {rv.measured} {lang === "en" ? "probes" : "ចំណុច"}
                  </span>
                  <span>
                    <RoadIcon size={13} />{" "}
                    {rv.slowPoints.length
                      ? rv.slowPoints
                          .slice(0, 2)
                          .map((s) => `${s.name} · ${s.km} km`)
                          .join(" · ")
                      : unmeasured
                        ? lang === "en"
                          ? "no measurement"
                          : "គ្មានទិន្នន័យ"
                        : lang === "en"
                          ? "free flow"
                          : "ស្រួល"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      <SourceLine tone={snapshot.national.realtime ? "ok" : "warn"}>
        {lang === "en"
          ? "Percentages are provider speed ÷ free-flow speed, averaged over the probes measured on that road. Grey roads have no measurement."
          : "ភាគរយ = ល្បឿនផ្តល់ដោយប្រភព ÷ ល្បឿនទំនេរ។ ផ្លូវពណ៌ប្រផេះមិនមានទិន្នន័យ។"}
      </SourceLine>
    </div>
  );
}
