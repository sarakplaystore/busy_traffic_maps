import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Header } from "./components/Header";
import { MapView } from "./components/MapView";
import { DashboardPanel } from "./components/DashboardPanel";
import { RoadsPanel } from "./components/RoadsPanel";
import { HotspotsPanel } from "./components/HotspotsPanel";
import { IncidentsPanel } from "./components/IncidentsPanel";
import { TripPanel } from "./components/TripPanel";
import { DetailDrawer } from "./components/DetailDrawer";
import { useLiveData, useNow, useRecordedTraffic, type RecordedTraffic } from "./lib/api";
import { buildSnapshot, getClock, type HistoryPoint } from "./lib/live";
import type { Lang, LayerToggles, Selection, Tab } from "./types";
import { CloseIcon, LayersIcon, LiveIcon } from "./components/icons";

/** Official Waze Live Map iframe — keyless, no account, real-time traffic. */
const WAZE_LIVE_EMBED = "https://embed.waze.com/en-GB/iframe?zoom=8&lat=12.2&lon=104.9";

const TABS: { id: Tab; en: string; km: string; glyph: string }[] = [
  { id: "dashboard", en: "Overview", km: "ទូទៅ", glyph: "◔" },
  { id: "roads", en: "Roads", km: "ផ្លូវ", glyph: "〣" },
  { id: "hotspots", en: "Hotspots", km: "ចំណុច", glyph: "◉" },
  { id: "incidents", en: "Incidents", km: "ហេតុការណ៍", glyph: "▲" },
  { id: "trip", en: "Trip plan", km: "ដំណើរ", glyph: "⇄" },
];

const PLAY_TICK_MS = 900;

/** picks the recorded snapshot closest to the replayed clock */
function replayPoint(entries: RecordedTraffic[], clockEpoch: number): RecordedTraffic | null {
  if (!entries.length) return null;
  let best = entries[0];
  let bestD = Infinity;
  for (const e of entries) {
    const d = Math.abs(e.t - clockEpoch);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  // never pretend an old reading is the current one more than 20 min away
  return bestD <= 20 * 60_000 ? best : null;
}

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
  const [routeEnds, setRouteEnds] = useState({ fromId: "pp", toId: "sihanoukville" });
  const [liveView, setLiveView] = useState(false);
  const playRef = useRef<number | null>(null);
  const liveAutoTried = useRef(false);

  const live = useLiveData(routeEnds);
  const recorded = useRecordedTraffic(live.traffic);
  const now = useNow(15_000);

  useEffect(() => {
    if (!playing) {
      if (playRef.current) window.clearInterval(playRef.current);
      playRef.current = null;
      return;
    }
    playRef.current = window.setInterval(() => {
      setOffsetMin((m) => {
        const next = m + 1;
        const max = recorded.entries.length > 1
          ? Math.round((Date.now() - recorded.entries[0].t) / 60_000)
          : 0;
        if (next > max) {
          setPlaying(false);
          return m;
        }
        return next;
      });
    }, PLAY_TICK_MS);
    return () => {
      if (playRef.current) window.clearInterval(playRef.current);
    };
  }, [playing, recorded.entries]);

  const clock = useMemo(() => getClock(Date.now(), offsetMin), [offsetMin, now]);

  const snapshot = useMemo(() => {
    const useRecorded = offsetMin > 0;
    const traffic = useRecorded
      ? replayPoint(recorded.entries, clock.epoch)?.response ?? live.traffic
      : live.traffic;
    const history: HistoryPoint[] = useRecorded
      ? recorded.points.filter((p) => p.t <= clock.epoch)
      : recorded.points;

    return buildSnapshot({
      clock,
      traffic,
      weather: live.weather,
      holidays: live.holidays?.holidays ?? [],
      holidaysStatus: live.holidays?.detail ?? null,
      incidents: live.incidents?.incidents ?? [],
      incidentsStatus: live.incidents?.detail ?? null,
      incidentsAttribution: live.incidents?.attribution ?? null,
      status: live.status,
      route: live.route?.route ?? null,
      routeStatus: live.route && live.route.route === null ? live.route.detail : null,
      history,
      loading: live.loading,
      errors: live.errors,
    });
  }, [clock, offsetMin, recorded, live.traffic, live.weather, live.holidays, live.incidents, live.status, live.route, live.loading, live.errors]);

  /**
   * First visit without a typed feed opens the keyless Live (Waze) view once,
   * so a fresh deployment shows real traffic immediately. It never reopens
   * after the visitor closes it, and never appears when typed data is flowing.
   */
  useEffect(() => {
    if (liveView || liveAutoTried.current || live.loading) return;
    liveAutoTried.current = true;
    if (snapshot.national.realtime) return;
    try {
      if (sessionStorage.getItem("live-view-seen") === "1") return;
      sessionStorage.setItem("live-view-seen", "1");
    } catch {
      /* storage unavailable — still open once for this session */
    }
    setLiveView(true);
  }, [liveView, live.loading, snapshot.national.realtime]);

  const openLive = useCallback(() => setLiveView(true), []);
  const closeLive = useCallback(() => setLiveView(false), []);

  const select = useCallback((sel: Selection | null) => {
    setSelected(sel);
    if (sel && window.innerWidth < 900) setPanelOpen(false);
  }, []);

  const switchTab = (t: Tab) => {
    setTab(t);
    setPanelOpen(true);
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setEnds = (fromId: string, toId: string) => setRouteEnds({ fromId, toId });

  return (
    <div className="app">
      <Header
        clock={clock}
        snapshot={snapshot}
        lang={lang}
        onLang={setLang}
        theme={theme}
        onTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onOffset={setOffsetMin}
        playing={playing}
        onPlaying={setPlaying}
        onSelect={select}
        onRefresh={live.refresh}
        refreshing={live.refreshing}
        now={now}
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
                {t.id === "incidents" && snapshot.incidents.length > 0 && (
                  <i className="tab-badge">{snapshot.incidents.length}</i>
                )}
              </button>
            ))}
          </nav>

          <div className="panel-scroll">
            {tab === "dashboard" && (
              <DashboardPanel
                snapshot={snapshot}
                lang={lang}
                onSelect={select}
                onTab={switchTab}
                now={now}
                onShowLive={openLive}
              />
            )}
            {tab === "roads" && <RoadsPanel snapshot={snapshot} lang={lang} onSelect={select} />}
            {tab === "hotspots" && <HotspotsPanel snapshot={snapshot} lang={lang} onSelect={select} />}
            {tab === "incidents" && <IncidentsPanel snapshot={snapshot} lang={lang} onSelect={select} now={now} />}
            {tab === "trip" && (
              <TripPanel
                snapshot={snapshot}
                lang={lang}
                onSelect={select}
                fromId={routeEnds.fromId}
                toId={routeEnds.toId}
                onEnds={setEnds}
              />
            )}
          </div>

          <div className="sidebar-foot">
            <span>
              <i className={`live-dot ${snapshot.national.realtime && clock.mode === "live" ? "on" : "off"}`} />{" "}
              {clock.hourLabel} ICT
            </span>
            <span className="foot-sep">·</span>
            <span>
              {live.loading
                ? lang === "en"
                  ? "loading providers…"
                  : "កំពុងផ្ទុក…"
                : snapshot.national.realtime
                  ? lang === "en"
                    ? `${snapshot.national.measured} measured points`
                    : `${snapshot.national.measured} ចំណុច`
                  : lang === "en"
                    ? "no live flow feed"
                    : "គ្មានទិន្នន័យផ្ទាល់"}
            </span>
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
              <span>
                <i style={{ background: "#22c55e" }} />
                {lang === "en" ? "Free flow" : "ស្រួល"}
              </span>
              <span>
                <i style={{ background: "#eab308" }} />
                {lang === "en" ? "Slow" : "យឺត"}
              </span>
              <span>
                <i style={{ background: "#f97316" }} />
                {lang === "en" ? "Heavy" : "ធ្ងន់"}
              </span>
              <span>
                <i style={{ background: "#ef4444" }} />
                {lang === "en" ? "Severe" : "ធ្ងន់ធ្ងរ"}
              </span>
              <span className="unknown-legend">
                <i />
                {lang === "en" ? "No data" : "គ្មានទិន្នន័យ"}
              </span>
            </div>
            <span className="legend-note">
              {snapshot.national.realtime
                ? lang === "en"
                  ? `colour = measured speed · ${snapshot.national.source}`
                  : `ពណ៌ = ល្បឿនវាស់ · ${snapshot.national.source}`
                : lang === "en"
                  ? "no typed feed · Live (Waze) view has traffic"
                  : "មិនមានទិន្នន័យវាស់ · ទិដ្ឋភាព Live (Waze) មានចរាចរណ៍"}
            </span>
          </div>

          <div className="layer-control">
            <button
              className={`layers-btn live-btn ${liveView ? "on" : ""}`}
              onClick={() => setLiveView((v) => !v)}
              title={lang === "en" ? "Real-time traffic from Waze — no key needed" : "ចរាចរណ៍ផ្ទាល់ពី Waze — មិនត្រូវការសោ"}
            >
              <LiveIcon size={16} />
              <span>{lang === "en" ? "Live traffic" : "ចរាចរណ៍ផ្ទាល់"}</span>
            </button>
            <button className={`layers-btn ${layersOpen ? "on" : ""}`} onClick={() => setLayersOpen((o) => !o)}>
              <LayersIcon size={16} />
              <span>{lang === "en" ? "Layers" : "ស្រទាប់"}</span>
            </button>
            {layersOpen && (
              <div className="layers-pop">
                {(
                  [
                    ["roads", lang === "en" ? "National corridors" : "ផ្លូវជាតិ"],
                    ["hotspots", lang === "en" ? "Probe points" : "ចំណុចវាស់"],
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
                  {lang === "en" ? "Probe dots appear from zoom 8.6." : "ចំណុចបង្ហាញពីហ្សូម ៨.៦។"}
                </div>
              </div>
            )}
          </div>

          {liveView && (
            <div className="live-overlay" role="region" aria-label="Waze live map">
              <div className="live-bar">
                <span className="live-bar-icon">
                  <LiveIcon size={15} />
                </span>
                <b>{lang === "en" ? "Live traffic · Waze" : "ចរាចរណ៍ផ្ទាល់ · Waze"}</b>
                <small>
                  {lang === "en"
                    ? "real-time driver reports — no key, no account"
                    : "របាយការណ៍អ្នកបើកបរផ្ទាល់ — មិនត្រូវការសោ"}
                </small>
                <button className="live-close" onClick={closeLive}>
                  <CloseIcon size={13} />
                  {lang === "en" ? "Back to map" : "ត្រឡប់ទៅផែនទី"}
                </button>
              </div>
              <iframe
                className="live-frame"
                title={lang === "en" ? "Waze live map of Cambodia" : "ផែនទីផ្ទាល់ Waze នៃកម្ពុជា"}
                src={WAZE_LIVE_EMBED}
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              />
            </div>
          )}

          {selected && (
            <DetailDrawer
              selection={selected}
              snapshot={snapshot}
              lang={lang}
              onClose={() => setSelected(null)}
              onSelect={select}
              now={now}
            />
          )}
        </section>
      </main>
    </div>
  );
}
