import { useEffect, useMemo, useRef, useState } from "react";
import { searchAll, timeAgo, type Clock, type LiveSnapshot, type SearchHit } from "../lib/live";
import type { Lang, Selection } from "../types";
import {
  ClockIcon,
  CloseIcon,
  GlobeIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
} from "./icons";

interface HeaderProps {
  clock: Clock;
  snapshot: LiveSnapshot;
  lang: Lang;
  onLang: (l: Lang) => void;
  theme: "dark" | "light";
  onTheme: () => void;
  onOffset: (m: number) => void;
  playing: boolean;
  onPlaying: (p: boolean) => void;
  onSelect: (sel: Selection) => void;
  onRefresh: () => void;
  refreshing: boolean;
  now: number;
}

export function Header({
  clock,
  snapshot,
  lang,
  onLang,
  theme,
  onTheme,
  onOffset,
  playing,
  onPlaying,
  onSelect,
  onRefresh,
  refreshing,
  now,
}: HeaderProps) {
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchAll(query, snapshot), [query, snapshot]);
  const national = snapshot.national;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setFocus(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (hit: SearchHit) => {
    onSelect({ kind: hit.kind === "incident" ? "incident" : hit.kind, id: hit.id } as Selection);
    setQuery("");
    setFocus(false);
  };

  const feedLive = national.realtime && clock.mode === "live";
  const updated = snapshot.lastUpdated ? timeAgo(snapshot.lastUpdated, now) : null;

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>
          <svg viewBox="0 0 40 40" width="34" height="34">
            <defs>
              <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ff9d4d" />
                <stop offset="1" stopColor="#ff3b5c" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="11" fill="#0b1322" />
            <path d="M8 28c5-2 5-9 12-9s7 7 12 5" fill="none" stroke="url(#bg1)" strokeWidth="3.6" strokeLinecap="round" />
            <circle cx="8" cy="28" r="3" fill="#34d399" />
            <circle cx="32" cy="24" r="3" fill="#ff3b5c" />
          </svg>
        </span>
        <div className="brand-text">
          <strong>
            {lang === "en" ? "Cambodia Traffic" : "ចរាចរណ៍កម្ពុជា"}
            <span className="brand-sub">{lang === "en" ? "ចរាចរណ៍កម្ពុជា" : "Cambodia Traffic"}</span>
          </strong>
          <small title={national.realtime ? `Measured by ${national.source}` : "No live traffic provider configured"}>
            <span className={`live-dot ${feedLive ? "on" : "off"}`} />
            {feedLive ? "LIVE · ICT" : clock.mode === "history" ? "REPLAY · ICT" : "MEASURED · ICT"}
            <em className={`demo-tag ${feedLive ? "ok" : "warn"}`}>
              {national.realtime ? "REAL DATA" : "NO FLOW FEED"}
            </em>
          </small>
        </div>
      </div>

      <div className="search-wrap">
        <div className="search-box">
          <SearchIcon size={16} className="search-ic" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => window.setTimeout(() => setFocus(false), 150)}
            placeholder={lang === "en" ? "Search roads, junctions, provinces…" : "ស្វែងរកផ្លូវ ចំណុច ខេត្ត…"}
            aria-label="Search"
          />
          {query ? (
            <button className="icon-btn tiny" onClick={() => setQuery("")} aria-label="Clear search">
              <CloseIcon size={14} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
        {focus && query.length > 0 && (
          <div className="search-results">
            {hits.length === 0 && (
              <div className="search-empty">{lang === "en" ? "No match in the monitored network" : "រកមិនឃើញ"}</div>
            )}
            {hits.map((h) => (
              <button key={`${h.kind}-${h.id}`} className="search-hit" onMouseDown={() => pick(h)}>
                <span className={`hit-ic ${h.kind}`}>
                  {h.kind === "road" ? "〣" : h.kind === "city" ? "◍" : h.kind === "incident" ? "▲" : "◉"}
                </span>
                <span className="hit-text">
                  <b>{h.nameEn}</b>
                  <small>
                    {h.nameKm !== h.nameEn ? `${h.nameKm} · ` : ""}
                    {h.subtitle}
                  </small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="time-machine" title={lang === "en" ? "Replay the measurements recorded in this session" : "មើលទិន្នន័យដែលបានកត់ត្រា"}>
        <button
          className={`tm-btn play ${playing ? "active" : ""}`}
          onClick={() => onPlaying(!playing)}
          title={playing ? "Pause replay" : "Replay session history"}
          aria-label={playing ? "Pause" : "Play"}
          disabled={snapshot.history.length < 2}
        >
          {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
        </button>
        <button className="tm-btn" onClick={() => onOffset(Math.min(clock.offsetMin + 60, maxOffset(snapshot)))} title="Back 1 hour">
          {lang === "en" ? "−1h" : "−១ម"}
        </button>
        <button className="tm-btn" onClick={() => onOffset(Math.min(clock.offsetMin + 15, maxOffset(snapshot)))} title="Back 15 minutes">
          −15m
        </button>
        <div className="tm-clock">
          <span className="tm-time">{clock.hourLabel}</span>
          <span className="tm-date">{clock.dayLabel}</span>
        </div>
        <button className="tm-btn" onClick={() => onOffset(Math.max(0, clock.offsetMin - 15))} title="Forward 15 minutes">
          +15m
        </button>
        <button className="tm-btn" onClick={() => onOffset(Math.max(0, clock.offsetMin - 60))} title="Forward 1 hour">
          +1h
        </button>
        <button
          className={`tm-live ${clock.mode === "live" ? "is-live" : ""}`}
          onClick={() => {
            onOffset(0);
            onPlaying(false);
          }}
        >
          <span className={`live-dot ${clock.mode === "live" ? "on" : "off"}`} />
          Live
        </button>
      </div>

      <div className="head-actions">
        <button
          className={`refresh-btn ${refreshing ? "spin" : ""} ${snapshot.errors.length ? "has-error" : ""}`}
          onClick={onRefresh}
          title={
            updated
              ? `${lang === "en" ? "Traffic updated" : "ធ្វើបច្ចុប្បន្នភាព"} ${updated}`
              : lang === "en"
                ? "Refresh data"
                : "ធ្វើបច្ចុប្បន្នភាព"
          }
        >
          <ClockIcon size={14} />
          <span>{updated ? updated : lang === "en" ? "refresh" : "ផ្ទុកឡើង"}</span>
        </button>
        <div className={`nat-badge lvl-${national.level}`} title={lang === "en" ? "Mean measured speed vs free flow" : "ល្បឿនវាស់ធៀបនឹងល្បឿនទំនេរ"}>
          <span>{national.avgRatio === null ? "—" : Math.round(national.avgRatio * 100)}</span>
          <small>{lang === "en" ? "flow" : "លំហូរ"}</small>
        </div>
        <button
          className="icon-btn"
          onClick={() => onLang(lang === "en" ? "km" : "en")}
          title="Switch language"
          aria-label="Switch language"
        >
          <GlobeIcon size={17} />
          <b>{lang === "en" ? "EN" : "ខ្ម"}</b>
        </button>
        <button className="icon-btn" onClick={onTheme} title="Toggle basemap theme" aria-label="Toggle theme">
          {theme === "dark" ? "☾" : "☀"}
        </button>
      </div>
    </header>
  );
}

function maxOffset(snapshot: LiveSnapshot): number {
  if (snapshot.history.length === 0) return 0;
  const oldest = snapshot.history[0].t;
  return Math.max(0, Math.round((Date.now() - oldest) / 60_000));
}
