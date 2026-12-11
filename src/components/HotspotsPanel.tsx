import { useMemo, useState } from "react";
import { PROVINCES, levelColor, type LiveSnapshot } from "../lib/live";
import type { Lang, Selection } from "../types";
import { RainIcon } from "./icons";
import { LevelPill, LoadBar, SectionHead, SourceLine } from "./ui";

export function HotspotsPanel({
  snapshot,
  lang,
  onSelect,
}: {
  snapshot: LiveSnapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}) {
  const [order, setOrder] = useState<"slow" | "name">("slow");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const list = PROVINCES.map((p) => ({ province: p, city: snapshot.cities[p.id] ?? null })).filter(
      (r) =>
        !query ||
        r.province.nameEn.toLowerCase().includes(query.toLowerCase()) ||
        r.province.nameKm.includes(query),
    );
    return list.sort((a, b) => {
      if (order === "name") return a.province.nameEn.localeCompare(b.province.nameEn);
      const aM = a.city?.avgRatio === null || a.city?.avgRatio === undefined ? 2 : 0;
      const bM = b.city?.avgRatio === null || b.city?.avgRatio === undefined ? 2 : 0;
      if (aM !== bM) return aM - bM;
      return (a.city?.avgRatio ?? 1) - (b.city?.avgRatio ?? 1);
    });
  }, [snapshot.cities, order, query]);

  const slowestProbes = useMemo(
    () =>
      Object.values(snapshot.probes)
        .filter((p) => p.sample !== null)
        .sort((a, b) => (a.sample?.ratio ?? 1) - (b.sample?.ratio ?? 1))
        .slice(0, 6),
    [snapshot.probes],
  );

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Slowest junctions" : "ចំណុចយឺតបំផុត"}
              <small>
                {snapshot.national.measured} {lang === "en" ? "probe points measured" : "ចំណុចបានវាស់"}
              </small>
            </>
          }
        />
        {slowestProbes.length ? (
          <div className="rising-grid">
            {slowestProbes.slice(0, 3).map((p, i) => (
              <button key={p.id} className="rising-card" onClick={() => onSelect({ kind: "probe", id: p.id })}>
                <span className="rising-rank">#{i + 1}</span>
                <b>{lang === "en" ? p.nameEn : p.nameKm}</b>
                <span className="rising-delta down">
                  {p.sample ? `${Math.round(p.sample.ratio * 100)}% free flow` : ""}
                </span>
                <span className="rising-load" style={{ color: levelColor(p.level) }}>
                  {p.sample ? `${p.sample.speedKmh} km/h` : "—"}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <SourceLine tone="warn">
            {lang === "en"
              ? "No typed junction measurements without a key — open the Live (Waze) view for real-time traffic. This list only ever shows real measurements."
              : "គ្មានទិន្នន័យស្តុបបើគ្មានសោ — បើកទិដ្ឋភាព Live (Waze) សម្រាប់ចរាចរណ៍ផ្ទាល់។ បញ្ជីនេះបង្ហាញតែការវាស់ពិតប៉ុណ្ណោះ។"}
          </SourceLine>
        )}
      </section>

      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Province rankings" : "ចំណាត់ថ្នាក់ខេត្ត"}
              <small>
                {Object.values(snapshot.cities).filter((c) => c.measured > 0).length} {lang === "en" ? "with probes" : "មានទិន្នន័យ"}
              </small>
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
            <button className={order === "slow" ? "on" : ""} onClick={() => setOrder("slow")}>
              {lang === "en" ? "Slowest" : "យឺត"}
            </button>
            <button className={order === "name" ? "on" : ""} onClick={() => setOrder("name")}>
              A–Z
            </button>
          </div>
        </div>
        <div className="ranking">
          {rows.map(({ province, city }, i) => {
            const unmeasured = !city || city.measured === 0;
            return (
              <button key={province.id} className={`rank-row${unmeasured ? " unmeasured" : ""}`} onClick={() => onSelect({ kind: "city", id: province.id })}>
                <span className="rank-num">{i + 1}</span>
                <span className="rank-name">
                  <b>{lang === "en" ? province.nameEn : province.nameKm}</b>
                  <small>
                    {city?.weather ? (
                      <>
                        {city.weather.tempC === null ? "" : `${Math.round(city.weather.tempC)}°C · `}
                        {city.weather.weatherLabel}
                        {(city.weather.rainMm ?? 0) > 0.2 && (
                          <i className="rain-tag">
                            <RainIcon size={11} />
                          </i>
                        )}
                      </>
                    ) : (
                      lang === "en" ? "weather n/a" : "គ្មានអាកាសធាតុ"
                    )}
                  </small>
                </span>
                <LoadBar value={city?.avgRatio ?? null} level={city?.level ?? 0} />
                <span className="rank-values">
                  <b style={{ color: levelColor(city?.level ?? 0) }}>
                    {unmeasured ? "—" : Math.round((city?.avgRatio ?? 0) * 100)}
                  </b>
                  <small>{city?.avgSpeedKmh !== null && city?.avgSpeedKmh !== undefined ? `${city.avgSpeedKmh} km/h` : "no flow"}</small>
                </span>
                <LevelPill level={city?.level ?? 0} lang={lang} compact />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
