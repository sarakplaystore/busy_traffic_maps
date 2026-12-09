import { useMemo, useState } from "react";
import { ROADS, levelColor, type Snapshot } from "../lib/sim";
import type { Lang, Selection } from "../types";
import { CarIcon, ClockIcon, RoadIcon } from "./icons";
import { LevelPill, SectionHead } from "./ui";

type SortKey = "load" | "delay" | "length";

export function RoadsPanel({
  snapshot,
  lang,
  onSelect,
}: {
  snapshot: Snapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const [sort, setSort] = useState<SortKey>("load");
  const [onlyBusy, setOnlyBusy] = useState(false);

  const rows = useMemo(() => {
    const list = ROADS.map((r) => ({ road: r, state: snapshot.roadStates[r.id] }));
    const filtered = onlyBusy ? list.filter(({ state }) => state.level >= 3) : list;
    return filtered.sort((a, b) => {
      if (sort === "delay") return b.state.delayMin - a.state.delayMin;
      if (sort === "length") return b.road.lengthKm - a.road.lengthKm;
      return b.state.utilization - a.state.utilization;
    });
  }, [snapshot, sort, onlyBusy]);

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "National corridors" : "ផ្លូវជាតិ"}
              <small>{lang === "en" ? "tap a road to inspect and fly to it" : "ចុចផ្លូវដើម្បីមើលលម្អិត"}</small>
            </>
          }
        />
        <div className="filter-row">
          <div className="seg">
            {(
              [
                ["load", lang === "en" ? "Load" : "បន្ទុក"],
                ["delay", lang === "en" ? "Delay" : "យឺត"],
                ["length", lang === "en" ? "Length" : "ប្រវែង"],
              ] as [SortKey, string][]
            ).map(([key, label]) => (
              <button key={key} className={sort === key ? "on" : ""} onClick={() => setSort(key)}>
                {label}
              </button>
            ))}
          </div>
          <label className="switch-row">
            <input type="checkbox" checked={onlyBusy} onChange={(e) => setOnlyBusy(e.target.checked)} />
            <span className="switch" />
            <span>{lang === "en" ? "Busy only" : "កកកុញប៉ុណ្ណោះ"}</span>
          </label>
        </div>
        <div className="road-list">
          {rows.map(({ road, state }) => (
            <button key={road.id} className="road-card" onClick={() => onSelect({ kind: "road", id: road.id })}>
              <div className="road-card-head">
                <span
                  className="road-code lg"
                  style={{ borderColor: `${levelColor(state.level)}66`, color: levelColor(state.level) }}
                >
                  {road.code}
                </span>
                <div className="road-card-title">
                  <b>{lang === "en" ? road.nameEn : road.nameKm}</b>
                  <small>
                    {lang === "en"
                      ? `${road.lengthKm} km · ${road.lanes}-lane`
                      : `${road.lengthKm} គ.ម · ${road.lanes} គន្លង`}
                  </small>
                </div>
                <LevelPill level={state.level} lang={lang} compact />
              </div>
              <div className="road-load">
                <span className="bar-track">
                  <i style={{ width: `${Math.min(100, state.utilization * 100)}%`, background: levelColor(state.level) }} />
                </span>
                <b style={{ color: levelColor(state.level) }}>{Math.round(state.utilization * 100)}%</b>
              </div>
              <div className="road-stats">
                <span>
                  <CarIcon size={13} /> {state.speed} km/h
                </span>
                <span>
                  <ClockIcon size={13} /> {state.delayMin > 0 ? `+${state.delayMin} min` : "on time"}
                </span>
                <span>
                  <RoadIcon size={13} />{" "}
                  {state.slowSpots.length
                    ? state.slowSpots.map((s) => s.label).join(" · ")
                    : lang === "en"
                      ? "no slow spots"
                      : "គ្មានចំណុចយឺត"}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
