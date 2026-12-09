import { useEffect, useMemo, useRef, useState } from "react";
import { Header } from "./components/Header";
import { MapView } from "./components/MapView";
import { DashboardPanel } from "./components/DashboardPanel";
import { RoadsPanel } from "./components/RoadsPanel";
import { HotspotsPanel } from "./components/HotspotsPanel";
import { IncidentsPanel } from "./components/IncidentsPanel";
import { TripPanel } from "./components/TripPanel";
import { DetailDrawer } from "./components/DetailDrawer";
import { getClock, buildSnapshot } from "./lib/sim";
import type { Lang, LayerToggles, Selection, Tab } from "./types";
import { LayersIcon } from "./components/icons";

const TABS: { id: Tab; en: string; km: string; glyph: string }[] = [
  { id: "dashboard", en: "Overview", km: "ទូទៅ", glyph: "◔" },
  { id: "roads", en: "Roads", km: "ផ្លូវ", glyph: "〣" },
  { id: "hotspots", en: "Hotspots", km: "ចំណុច", glyph: "◉" },
  { id: "incidents", en: "Incidents", km: "ហេតុការណ៍", glyph: "▲" },
  { id: "trip", en: "Trip plan", km: "ដំណើរ", glyph: "⇄" },
];

const PLAY_STEP_MIN = 15;
const PLAY_TICK_MS = 260;

export default function App() {
  const [offsetMin, setOffsetMin] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tab, setTab] = useState<Tab>("dashboard");
  const [selected, setSelected] = useState<Selection | null>(null);
  const [layers, setLayers] = useState<LayerToggles>({ roads: true, hotspots: true, incidents: true });
  const [layersOpen, setLayersOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [clockTick, setClockTick] = useState(0);
  const playRef = useRef<number | null>(null);

  // keep the "live" clock ticking once a minute
  useEffect(() => {
    const t = window.setInterval(() => setClockTick((v) => v + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!playing) {
      if (playRef.current) window.clearInterval(playRef.current);
      playRef.current = null;
      return;
    }
    playRef.current = window.setInterval(() => {
      setOffsetMin((m) => {
        const next = m + PLAY_STEP_MIN;
        if (next > 12 * 60) {
          setPlaying(false);
          return 12 * 60;
        }
        return next;
      });
    }, PLAY_TICK_MS);
    return () => {
      if (playRef.current) window.clearInterval(playRef.current);
    };
  }, [playing]);

  const clock = useMemo(() => getClock(offsetMin), [offsetMin, clockTick]);
  const snapshot = useMemo(() => buildSnapshot(clock), [clock]);

  const select = (sel: Selection | null) => {
    setSelected(sel);
    if (sel && window.innerWidth < 900) setPanelOpen(false);
  };

  const switchTab = (t: Tab) => {
    setTab(t);
    setPanelOpen(true);
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="app">
      <Header
        clock={clock}
        snapshot={snapshot}
        lang={lang}
        onLang={setLang}
        theme={theme}
        onTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        offsetMin={offsetMin}
        onOffset={setOffsetMin}
        playing={playing}
        onPlaying={setPlaying}
        onSelect={(s) => select(s)}
      />

      <main className="workspace">
        <aside className={`sidebar ${panelOpen ? "open" : ""}`}>
          <nav className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`tab ${tab === t.id ? "on" : ""}`}
                onClick={() => switchTab(t.id)}
              >
                <span className="tab-glyph">{t.glyph}</span>
                <span>{lang === "en" ? t.en : t.km}</span>
                {t.id === "incidents" && <i className="tab-badge">{snapshot.incidents.length}</i>}
              </button>
            ))}
          </nav>

          <div className="panel-scroll">
            {tab === "dashboard" && (
              <DashboardPanel clock={clock} snapshot={snapshot} lang={lang} onSelect={select} onTab={setTab} />
            )}
            {tab === "roads" && <RoadsPanel snapshot={snapshot} lang={lang} onSelect={select} />}
            {tab === "hotspots" && <HotspotsPanel snapshot={snapshot} lang={lang} onSelect={select} />}
            {tab === "incidents" && <IncidentsPanel snapshot={snapshot} lang={lang} onSelect={select} />}
            {tab === "trip" && <TripPanel clock={clock} snapshot={snapshot} lang={lang} onSelect={select} />}
          </div>

          <div className="sidebar-foot">
            <span>
              <i className="live-dot on" /> {clock.hourLabel} ICT
            </span>
            <span className="foot-sep">·</span>
            <span>{lang === "en" ? "Simulated live feed" : "ទិន្នន័យគំរូ"}</span>
          </div>
        </aside>

        <section className={`map-area${selected ? " has-drawer" : ""}`}>
          <MapView
            snapshot={snapshot}
            lang={lang}
            theme={theme}
            selected={selected}
            onSelect={select}
            layers={layers}
          />

          <button className="panel-toggle" onClick={() => setPanelOpen((o) => !o)} aria-label="Toggle side panel">
            {panelOpen ? "‹" : "›"}
          </button>

          <div className="map-legend">
            <div className="legend-scale">
              <span><i style={{ background: "#22c55e" }} />{lang === "en" ? "Light" : "ស្រាល"}</span>
              <span><i style={{ background: "#eab308" }} />{lang === "en" ? "Moderate" : "មធ្យម"}</span>
              <span><i style={{ background: "#f97316" }} />{lang === "en" ? "Heavy" : "ធ្ងន់"}</span>
              <span><i style={{ background: "#ef4444" }} />{lang === "en" ? "Severe" : "ធ្ងន់ធ្ងរ"}</span>
            </div>
            <span className="legend-note">
              {lang === "en" ? "colour = live load" : "ពណ៌ = បន្ទុកផ្ទាល់"}
            </span>
          </div>

          <div className="layer-control">
            <button className={`layers-btn ${layersOpen ? "on" : ""}`} onClick={() => setLayersOpen((o) => !o)}>
              <LayersIcon size={16} />
              <span>{lang === "en" ? "Layers" : "ស្រទាប់"}</span>
            </button>
            {layersOpen && (
              <div className="layers-pop">
                {(
                  [
                    ["roads", lang === "en" ? "National corridors" : "ផ្លូវជាតិ"],
                    ["hotspots", lang === "en" ? "Live junctions" : "ចំណុចប្រសព្វ"],
                    ["incidents", lang === "en" ? "Incidents" : "ហេតុការណ៍"],
                  ] as [keyof LayerToggles, string][]
                ).map(([key, label]) => (
                  <label key={key} className="switch-row">
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      onChange={(e) => setLayers((l) => ({ ...l, [key]: e.target.checked }))}
                    />
                    <span className="switch" />
                    <span>{label}</span>
                  </label>
                ))}
                <div className="layers-hint">
                  {lang === "en" ? "Junction dots appear from zoom 9." : "ចំណុចបង្ហាញពីហ្សូម ៩។"}
                </div>
              </div>
            )}
          </div>

          {selected && (
            <DetailDrawer
              selection={selected}
              snapshot={snapshot}
              clock={clock}
              lang={lang}
              onClose={() => setSelected(null)}
              onSelect={select}
            />
          )}
        </section>
      </main>
    </div>
  );
}
