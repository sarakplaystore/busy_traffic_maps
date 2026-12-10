import { useMemo, useState } from "react";
import {
  CITIES,
  ROADS,
  clamp,
  dailyCorridorLoad,
  travelMinutes,
  levelColor,
  shiftedClock,
  type Clock,
  type Snapshot,
} from "../lib/sim";
import { fmtDuration } from "../lib/format";
import type { Lang, Selection } from "../types";
import { CarIcon, ClockIcon, LocateIcon, RoadIcon, TripIcon } from "./icons";
import { SectionHead } from "./ui";

/* ---------- route graph (distances are real, in km) ---------- */

interface RouteOption {
  roadIds: string[];
  codes: string[];
  km: number;
}

const ROUTE_GRAPH: Record<string, RouteOption> = {
  "phnom penh>sihanoukville": { roadIds: ["nh4"], codes: ["NH4"], km: 232 },
  "phnom penh>siem reap": { roadIds: ["nh6"], codes: ["NH6"], km: 314 },
  "phnom penh>battambang": { roadIds: ["nh5"], codes: ["NH5"], km: 291 },
  "phnom penh>kampot": { roadIds: ["nh3"], codes: ["NH3"], km: 148 },
  "phnom penh>kep": { roadIds: ["nh3"], codes: ["NH3"], km: 164 },
  "phnom penh>kratie": { roadIds: ["nh7"], codes: ["NH7"], km: 250 },
  "phnom penh>stung treng": { roadIds: ["nh7", "nh13"], codes: ["NH7", "NH13"], km: 455 },
  "phnom penh>banteay meanchey": { roadIds: ["nh5"], codes: ["NH5"], km: 403 },
  "phnom penh>koh kong": { roadIds: ["nh4", "nh48"], codes: ["NH4", "NH48"], km: 408 },
  "phnom penh>svay rieng": { roadIds: ["nh1"], codes: ["NH1"], km: 167 },
  "phnom penh>prey veng": { roadIds: ["nh1", "nh11"], codes: ["NH1", "NH11"], km: 110 },
  "phnom penh>kampong cham": { roadIds: ["nh7"], codes: ["NH7"], km: 124 },
  "phnom penh>kandal": { roadIds: ["nh2"], codes: ["NH2"], km: 12 },
  "phnom penh>takeo": { roadIds: ["nh2"], codes: ["NH2"], km: 78 },
  "phnom penh>kampong speu": { roadIds: ["nh4"], codes: ["NH4"], km: 48 },
  "phnom penh>kampong chhnang": { roadIds: ["nh5"], codes: ["NH5"], km: 91 },
  "phnom penh>kampong thom": { roadIds: ["nh6"], codes: ["NH6"], km: 165 },
  "phnom penh>pursat": { roadIds: ["nh5"], codes: ["NH5"], km: 189 },
};
// the graph is symmetric: fill reverse pairs
for (const [key, value] of Object.entries({ ...ROUTE_GRAPH })) {
  const [a, b] = key.split(">");
  if (!ROUTE_GRAPH[`${b}>${a}`]) ROUTE_GRAPH[`${b}>${a}`] = value;
}

function routeFor(from: string, to: string): RouteOption {
  if (from === to) return { roadIds: [], codes: [], km: 0 };
  return (
    ROUTE_GRAPH[`${from}>${to}`] ?? {
      roadIds: from === "Phnom Penh" ? ["nh5"] : ["nh5", "nh6"],
      codes: from === "Phnom Penh" ? ["NH5"] : ["NH5", "NH6"],
      km: 260,
    }
  );
}

function minutesFor(roadIds: string[], km: number, clock: Clock): { minutes: number; freeMinutes: number; load: number } {
  const loads = roadIds.map((id) => {
    const road = ROADS.find((r) => r.id === id);
    if (!road) return 0.5;
    return clamp(dailyCorridorLoad(clock, id, road.lanes === 4), 0.35, 1.2);
  });
  const load = loads.length ? loads.reduce((s, x) => s + x, 0) / loads.length : 0.5;
  const freeSpeed = roadIds.some((id) => ROADS.find((r) => r.id === id)?.lanes === 4) ? 80 : 64;
  const freeMinutes = (km / freeSpeed) * 60;
  return { minutes: Math.round(travelMinutes(km, load, freeSpeed)), freeMinutes: Math.round(freeMinutes), load };
}

const PLACES = CITIES.filter((c) => c.id !== "kandal").sort((a, b) => a.nameEn.localeCompare(b.nameEn));

interface Props {
  clock: Clock;
  snapshot: Snapshot;
  lang: Lang;
  onSelect: (s: Selection) => void;
}

export function TripPanel({ clock, snapshot, lang, onSelect }: Props) {
  const [fromId, setFromId] = useState("pp");
  const [toId, setToId] = useState("sihanoukville");
  const [depart, setDepart] = useState<"now" | "custom">("now");
  const [customHour, setCustomHour] = useState(clock.hour);

  const from = CITIES.find((c) => c.id === fromId) ?? CITIES[0];
  const to = CITIES.find((c) => c.id === toId) ?? CITIES[1];
  const route = routeFor(from.nameEn, to.nameEn);

  const nowPlan = useMemo(
    () => minutesFor(route.roadIds, route.km, depart === "now" ? clock : departAt(clock, customHour)),
    [route, clock, depart, customHour],
  );

  const windows = useMemo(() => {
    const out: { hour: number; minutes: number; label: string }[] = [];
    for (let h = 5; h <= 21; h += 2) {
      const c = departAt(clock, h);
      out.push({ hour: h, minutes: minutesFor(route.roadIds, route.km, c).minutes, label: `${String(h).padStart(2, "0")}:00` });
    }
    return out;
  }, [route, clock]);

  const best = useMemo(() => [...windows].sort((a, b) => a.minutes - b.minutes)[0], [windows]);
  const worst = useMemo(() => [...windows].sort((a, b) => b.minutes - a.minutes)[0], [windows]);
  const maxMin = Math.max(...windows.map((w) => w.minutes));

  const swap = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const departClock = depart === "now" ? clock : departAt(clock, customHour);
  const roadStates = route.roadIds.map((id) => ({ road: ROADS.find((r) => r.id === id)!, state: snapshot.roadStates[id] }));

  return (
    <div className="panel-body">
      <section className="card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Trip planner" : "រៀបចំដំណើរ"}
              <small>{lang === "en" ? "real distances, live load" : "ចម្ងាយពិត បន្ទុកផ្លូវផ្ទាល់"}</small>
            </>
          }
        />
        <div className="trip-form">
          <label className="tp-field">
            <span>
              <i className="dot from" /> {lang === "en" ? "From" : "ពី"}
            </span>
            <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {PLACES.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === "en" ? c.nameEn : c.nameKm}
                </option>
              ))}
            </select>
          </label>
          <button className="swap-btn" onClick={swap} title="Swap">
            ⇅
          </button>
          <label className="tp-field">
            <span>
              <i className="dot to" /> {lang === "en" ? "To" : "ទៅ"}
            </span>
            <select value={toId} onChange={(e) => setToId(e.target.value)}>
              {PLACES.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === "en" ? c.nameEn : c.nameKm}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="depart-row">
          <div className="seg">
            <button className={depart === "now" ? "on" : ""} onClick={() => setDepart("now")}>
              {lang === "en" ? "Leave now" : "ចេញឥឡូវ"}
            </button>
            <button className={depart === "custom" ? "on" : ""} onClick={() => setDepart("custom")}>
              {lang === "en" ? "Pick time" : "ជ្រើសពេល"}
            </button>
          </div>
          {depart === "custom" && (
            <div className="hour-slider">
              <input
                type="range"
                min={0}
                max={23}
                value={customHour}
                onChange={(e) => setCustomHour(Number(e.target.value))}
              />
              <b>{String(customHour).padStart(2, "0")}:00</b>
            </div>
          )}
        </div>

        {route.roadIds.length === 0 ? (
          <div className="route-error">{lang === "en" ? "Pick two different provinces." : "សូមជ្រើសខេត្តពីរផ្សេងគ្នា។"}</div>
        ) : (
          <>
            <div className="route-summary">
              <div className="route-big">
                <b>{fmtDuration(nowPlan.minutes)}</b>
                <small>
                  {lang === "en" ? "estimated drive · " : "ពេលបើកបរ · "}
                  {route.km} km
                </small>
              </div>
              <div className="route-meta">
                <span>
                  <RoadIcon size={13} /> {route.codes.join(" → ")}
                </span>
                <span>
                  <CarIcon size={13} /> {nowPlan.freeMinutes} min{" "}
                  {lang === "en" ? "free-flow" : "ផ្លូវទំនេរ"}
                </span>
                <span>
                  <ClockIcon size={13} /> +{Math.max(0, nowPlan.minutes - nowPlan.freeMinutes)} min{" "}
                  {lang === "en" ? "traffic delay" : "យឺតយ៉ាវ"}
                </span>
              </div>
            </div>

            <div className="route-legs">
              {roadStates.map(({ road, state }) => (
                <button key={road.id} className="leg" onClick={() => onSelect({ kind: "road", id: road.id })}>
                  <span className="leg-code">{road.code}</span>
                  <span className="leg-bar">
                    <i style={{ width: `${Math.min(100, state.utilization * 100)}%`, background: levelColor(state.level) }} />
                  </span>
                  <small>{Math.round(state.utilization * 100)}%</small>
                </button>
              ))}
            </div>

            <div className="window-chart">
              <div className="window-head">
                <b>{lang === "en" ? "Best departure windows" : "ពេលចេញដំណើរល្អបំផុត"}</b>
                <span className="tiny-label">{departClock.dayLabel}</span>
              </div>
              <div className="windows">
                {windows.map((w) => {
                  const bestish = w.hour === best.hour;
                  return (
                    <button
                      key={w.hour}
                      className={`window ${bestish ? "best" : ""}`}
                      onClick={() => {
                        setDepart("custom");
                        setCustomHour(w.hour);
                      }}
                    >
                      <span className="window-bar-wrap">
                        <i
                          className="window-bar"
                          style={{ height: `${(w.minutes / maxMin) * 100}%`, background: bestish ? "#34d399" : "rgba(56,189,248,.55)" }}
                        />
                      </span>
                      <small>{w.label}</small>
                      <b>{w.minutes}m</b>
                    </button>
                  );
                })}
              </div>
              <div className="window-foot">
                <span className="good">
                  ● {lang === "en" ? "Best" : "ល្អបំផុត"} {best.label} · {best.minutes} min
                </span>
                <span className="bad">
                  ● {lang === "en" ? "Worst" : "អាក្រក់បំផុត"} {worst.label} · {worst.minutes} min
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="card tips-card">
        <SectionHead
          title={
            <>
              {lang === "en" ? "Driving notes" : "កំណត់សម្គាល់ការបើកបរ"}
              <small>{lang === "en" ? "from the live model" : "ពីគំរូផ្ទាល់"}</small>
            </>
          }
        />
        <ul className="tips">
          <li>
            <LocateIcon size={14} />{" "}
            {lang === "en"
              ? "Heavy vehicles are banned in Phnom Penh city centre during weekday peak windows."
              : "រថយន្តធ្ងន់ត្រូវបានហាមឃាត់ក្នុងក្រុងភ្នំពេញពេលម៉ោងកកកុញ។"}
          </li>
          <li>
            <RoadIcon size={14} />{" "}
            {lang === "en"
              ? "NH5 northbound queues build after Prek Kdam during the 16:30–19:00 window."
              : "ផ្លូវជាតិលេខ៥ កកកុញក្រោយព្រែកក្តាម ពេល ១៦:៣០–១៩:០០។"}
          </li>
          <li>
            <ClockIcon size={14} />{" "}
            {lang === "en"
              ? "Leaving before 06:30 saves 20–35 minutes on long-haul routes."
              : "ការចេញមុនម៉ោង ៦:៣០ សន្សំបាន ២០–៣៥ នាទីលើផ្លូវឆ្ងាយ។"}
          </li>
          <li>
            <TripIcon size={14} />{" "}
            {lang === "en"
              ? "Scheduled works on NH3 and NH4 run 08:00–17:00 — expect one-lane running."
              : "ការងារតាមកាលវិភាគលើផ្លូវ NH3 និង NH4 ពី ០៨:០០–១៧:០០។"}
          </li>
        </ul>
      </section>
    </div>
  );
}

function departAt(clock: Clock, hour: number): Clock {
  const ict = clock.ict;
  const target = Date.UTC(ict.getUTCFullYear(), ict.getUTCMonth(), ict.getUTCDate(), hour, 0);
  const current = Date.UTC(ict.getUTCFullYear(), ict.getUTCMonth(), ict.getUTCDate(), clock.hour, clock.minute);
  const diffMin = Math.round((target - current) / 60000);
  return shiftedClock(clock, diffMin);
}
