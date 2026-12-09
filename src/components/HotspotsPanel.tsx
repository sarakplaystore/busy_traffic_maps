import { useMemo, useState } from "react";
import { CITIES, PROVINCES, levelColor, type Snapshot } from "../lib/sim";
import type { Lang, Selection } from "../types";
import { RainIcon, TrendDown, TrendUp } from "./icons";
import { LevelPill, SectionHead, Trend } from "./ui";

export function HotspotsPanel({
  snapshot,
  lang,
  onSelect,
}: {
  snapshot: Snapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const [order, setOrder] = useState<"busy" | "name">("busy");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const list = PROVINCES.map((p) => ({
      province: p,
      state: snapshot.cityStates[p.id],
      city: CITIES.find((c) => c.id === p.id),
    })).filter(
      (r) =>
        !query ||
        r.province.nameEn.toLowerCase().includes(query.toLowerCase()) ||
        r.province.nameKm.includes(query),
    );
    return list.sort((a, b) =>
      order === "name" ? a.province.nameEn.localeCompare(b.province.nameEn) : b.state.utilization - a.state.utilization,
    );
  }, [snapshot, order, query]);

  const rising = useMemo(
    () =>
      CITIES.map((c) => ({ city: c, state: snapshot.cityStates[c.id] }))
        .sort((a, b) => b.state.trend - a.state.trend)
        .slice(0, 3),
    [snapshot],
  );

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Rising now" : "កំពុងកើនឡើង"}
              <small>{lang === "en" ? "biggest 30-minute change" : "ការផ្លាស់ប្តូរ ៣០ នាទី"}</small>
            </>
          }
        />
        <div className="rising-grid">
          {rising.map(({ city, state }, i) => (
            <button key={city.id} className="rising-card" onClick={() => onSelect({ kind: "city", id: city.id })}>
              <span className="rising-rank">#{i + 1}</span>
              <b>{lang === "en" ? city.nameEn : city.nameKm}</b>
              <span className={`rising-delta ${state.trend > 0 ? "up" : "down"}`}>
                {state.trend > 0 ? <TrendUp size={13} /> : <TrendDown size={13} />}
                {state.trend > 0 ? "+" : ""}
                {Math.round(state.trend * 100)}%
              </span>
              <span className="rising-load" style={{ color: levelColor(state.level) }}>
                {Math.round(state.utilization * 100)}% load
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Province rankings" : "ចំណាត់ថ្នាក់ខេត្ត"}
              <small>{lang === "en" ? `${PROVINCES.length} provinces` : `${PROVINCES.length} ខេត្ត`}</small>
            </>
          }
        />
        <div className="filter-row">
          <input
            className="mini-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === "en" ? "Filter province…" : "ច្រោះខេត្ត…"}
          />
          <div className="seg">
            <button className={order === "busy" ? "on" : ""} onClick={() => setOrder("busy")}>
              {lang === "en" ? "Busiest" : "កកកុញ"}
            </button>
            <button className={order === "name" ? "on" : ""} onClick={() => setOrder("name")}>
              A–Z
            </button>
          </div>
        </div>
        <div className="ranking">
          {rows.map(({ province, state }, i) => (
            <button key={province.id} className="rank-row" onClick={() => onSelect({ kind: "city", id: province.id })}>
              <span className="rank-num">{i + 1}</span>
              <span className="rank-name">
                <b>{lang === "en" ? province.nameEn : province.nameKm}</b>
                <small>
                  {lang === "en" ? province.nameKm : province.nameEn}
                  {state.rain > 0.25 && (
                    <i className="rain-tag">
                      <RainIcon size={11} />
                    </i>
                  )}
                </small>
              </span>
              <span className="rank-bar">
                <i style={{ width: `${Math.min(100, state.utilization * 100)}%`, background: levelColor(state.level) }} />
              </span>
              <span className="rank-values">
                <b style={{ color: levelColor(state.level) }}>{Math.round(state.utilization * 100)}</b>
                <small>{state.speed} km/h</small>
              </span>
              <Trend value={state.trend} />
              <LevelPill level={state.level} lang={lang} compact />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
