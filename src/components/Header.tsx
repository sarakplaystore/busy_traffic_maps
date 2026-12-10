import { useEffect, useMemo, useRef, useState } from "react";
import type { Clock, SearchHit, Snapshot } from "../lib/sim";
import { searchAll } from "../lib/sim";
import type { Lang, Selection } from "../types";
import {
  CloseIcon,
  GlobeIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
} from "./icons";

interface HeaderProps {
  clock: Clock;
  snapshot: Snapshot;
  lang: Lang;
  onLang: (l: Lang) => void;
  theme: "dark" | "light";
  onTheme: () => void;
  offsetMin: number;
  onOffset: (m: number) => void;
  playing: boolean;
  onPlaying: (p: boolean) => void;
  onSelect: (sel: Selection) => void;
}

export function Header({
  clock,
  snapshot,
  lang,
  onLang,
  theme,
  onTheme,
  offsetMin,
  onOffset,
  playing,
  onPlaying,
  onSelect,
}: HeaderProps) {
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchAll(query), [query]);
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
    onSelect({ kind: hit.kind, id: hit.id } as Selection);
    setQuery("");
    setFocus(false);
  };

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
          <small title="Modelled live feed — swap in a real-time data source later">
            <span className={`live-dot ${offsetMin === 0 ? "on" : "off"}`} />
            {offsetMin === 0 ? "LIVE · ICT" : "TIME MACHINE"}
            <em className="demo-tag">DEMO DATA</em>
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
            {hits.length === 0 && <div className="search-empty">No match in the monitored network</div>}
            {hits.map((h) => (
              <button key={`${h.kind}-${h.id}`} className="search-hit" onMouseDown={() => pick(h)}>
                <span className={`hit-ic ${h.kind}`}>{h.kind === "road" ? "路" : h.kind === "city" ? "◍" : "◉"}</span>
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

      <div className="time-machine">
        <button
          className={`tm-btn play ${playing ? "active" : ""}`}
          onClick={() => onPlaying(!playing)}
          title={playing ? "Pause simulation" : "Play next 12 hours"}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
        </button>
        <button className="tm-btn" onClick={() => onOffset(offsetMin - 60)} title="Back 1 hour">
          −1h
        </button>
        <button className="tm-btn" onClick={() => onOffset(offsetMin - 15)} title="Back 15 minutes">
          −15m
        </button>
        <div className="tm-clock">
          <span className="tm-time">{clock.hourLabel}</span>
          <span className="tm-date">{clock.dayLabel}</span>
        </div>
        <button className="tm-btn" onClick={() => onOffset(offsetMin + 15)} title="Forward 15 minutes">
          +15m
        </button>
        <button className="tm-btn" onClick={() => onOffset(offsetMin + 60)} title="Forward 1 hour">
          +1h
        </button>
        <button
          className={`tm-live ${offsetMin === 0 ? "is-live" : ""}`}
          onClick={() => {
            onOffset(0);
            onPlaying(false);
          }}
        >
          <span className={`live-dot ${offsetMin === 0 ? "on" : "off"}`} />
          Live
        </button>
      </div>

      <div className="head-actions">
        <div className={`nat-badge lvl-${national.level}`} title="National congestion index">
          <span>{Math.round(national.utilization * 100)}</span>
          <small>{lang === "en" ? "index" : "សន្ទស្សន៍"}</small>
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
