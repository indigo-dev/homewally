/** Line icons for the modern styles. The classic style keeps its emoji / text glyphs (see `.ui-glyph`). */
const PATHS = {
  history: <path d="M3 5v5h5M3.3 10a9 9 0 1 1 1.8 7.8M12 7v5l3 2" />,
  dawn: <path d="M3 18h18M6 21h12M6 15a6 6 0 0 1 12 0M12 3v2M3 7l2 2m16-2-2 2" />,
  midday: <path d="M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />,
  dusk: <path d="M3 17h18M6 21h12M6 17a6 6 0 0 1 12 0M12 2v6m-3-3 3 3 3-3" />,
  moon: <path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z" />,
  wappStore: <path d="M4.5 12v8h15v-8M5 4h14l2 5.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM3 9.5h18M10 20v-4.5h4V20" />,
  wappQr: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-3M14 20h1m5-6h1" />,
  wappSearch: <path d="M16 16l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z" />,
  wappDownload: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />,
  wappLink: <path d="m10 14 4-4M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1" />,
  wappRemove: <path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7" />,
  wappClose: <path d="m6 6 12 12M6 18 18 6" />,
  wappCheck: <path d="m5 12 4 4L19 6" />,
  wappPlus: <path d="M12 5v14M5 12h14" />,
  wappUp: <path d="m6 15 6-6 6 6" />,
  wappDown: <path d="m6 9 6 6 6-6" />,
  wappLeft: <path d="m15 6-6 6 6 6" />,
  wappRight: <path d="m9 6 6 6-6 6" />,
  wappMore: <path strokeWidth="3" d="M5 12h.1m6.95 0h.1m6.95 0h.1" />,
  wappGrip: <path strokeWidth="2.75" d="M9 6h.1m5.9 0h.1M9 12h.1m5.9 0h.1M9 18h.1m5.9 0h.1" />,
  eye: (
    <>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.2A9.8 9.8 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a16.8 16.8 0 0 1-3.3 4" />
      <path d="M6.6 7.4C4 9.1 2 12 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.1-.9" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V19.5a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 20.5v-5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v5.5" />
    </>
  ),
  launcherGrid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
    </>
  ),
  wappsGrid: (
    <>
      <rect x="3.5" y="3.5" width="4" height="4" rx="1" />
      <rect x="10" y="3.5" width="4" height="4" rx="1" />
      <rect x="16.5" y="3.5" width="4" height="4" rx="1" />
      <rect x="3.5" y="10" width="4" height="4" rx="1" />
      <rect x="10" y="10" width="4" height="4" rx="1" />
      <rect x="16.5" y="10" width="4" height="4" rx="1" />
      <rect x="3.5" y="16.5" width="4" height="4" rx="1" />
      <rect x="10" y="16.5" width="4" height="4" rx="1" />
      <rect x="16.5" y="16.5" width="4" height="4" rx="1" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  forward: <path d="M9 5l7 7-7 7" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />,
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="10" rx="2" />
      <rect x="13" y="3" width="8" height="6" rx="2" />
      <rect x="3" y="15" width="8" height="6" rx="2" />
      <rect x="13" y="11" width="8" height="10" rx="2" />
    </>
  ),
  finance: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="3" />
      <path d="M4 7V5a2 2 0 0 1 2-2h10M21 10h-5a2.5 2.5 0 0 0 0 5h5m-4-2.5h.01" />
    </>
  ),
  prepping: (
    <>
      <path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3z" />
      <path d="M12 8.5v5M9.5 11h5" />
    </>
  ),
  cleaning: (
    <>
      <path d="M9.5 3.5 11 7l3.5 1.5L11 10l-1.5 3.5L8 10 4.5 8.5 8 7z" />
      <path d="M17.5 11.5 18.5 14l2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
      <path d="M6.5 16.5 7.2 18.3 9 19l-1.8.7-.7 1.8-.7-1.8L4 19l1.8-.7z" />
    </>
  ),
  reminders: (
    <>
      <path d="M18 15v-4a6 6 0 1 0-12 0v4l-2 2h16l-2-2z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
      <path d="M19 5.5 20.5 7M5 5.5 3.5 7" />
    </>
  ),
  pets: (
    <>
      <circle cx="6.5" cy="9.5" r="2" />
      <circle cx="17.5" cy="9.5" r="2" />
      <circle cx="10" cy="6" r="1.9" />
      <circle cx="14" cy="6" r="1.9" />
      <path d="M12 11.5c-2.7 0-5 2.4-5 5.2 0 1.6 1.2 2.8 2.8 2.8 1 0 1.6-.4 2.2-.4s1.2.4 2.2.4c1.6 0 2.8-1.2 2.8-2.8 0-2.8-2.3-5.2-5-5.2Z" />
    </>
  ),
  health: (
    <>
      <path d="M19.5 12.57 12 20l-7.5-7.43A5 5 0 1 1 12 6.01a5 5 0 1 1 7.5 6.56Z" />
      <path d="M8.5 12h2l1-2.5 1.5 5 1-2.5h1.5" />
    </>
  ),
  flatshare: (
    <>
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
      <circle cx="12" cy="13.5" r="2" />
      <path d="M12 15.5v2.5" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  person: <path d="M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5a7.5 7.5 0 0 1 15 0" />,
  room: <path d="M4 21h16M7 21V4h10v17M13.5 12.5h.1" />,
  external: <path d="M14 4h6v6M10 14 20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  timetable: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18M9 9v11M15 9v11" />
    </>
  ),
  myday: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 1-6.5 3" />
      <path d="M8.8 12.2l2.3 2.3 4.4-4.8" />
    </>
  ),
  pinboard: <path d="M4 7l2 2 3-3M4 15l2 2 3-3M12 8h8M12 16h8" />,
  shopping: (
    <>
      <path d="M3 4h2l2.4 11h11l2-8H6.2" />
      <circle cx="9.5" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </>
  ),
  birthdays: (
    <>
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M4 15.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5" />
      <path d="M8 11V8M12 11V7M16 11V8" />
    </>
  ),
  meds: (
    <>
      <path d="M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7z" />
      <path d="M8.5 8.5l7 7" />
    </>
  ),
  waste: (
    <>
      <path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" />
      <path d="M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  cycle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 3.5v3M20.5 12h-3" />
    </>
  ),
  meals: (
    <>
      <path d="M4 13a8 8 0 0 1 16 0Z" />
      <path d="M2.5 16.5h19M12 5V3.5" />
    </>
  ),
  training: (
    <>
      <path d="M6.5 8v8M17.5 8v8M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
    </>
  ),
  study: (
    <>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14z" />
      <path d="M6 11.5v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5M20.5 10.5v5" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M9.5 3h5M12 3v3M12 13.5l3-3M17.5 7.5l1.5-1.5" />
    </>
  ),
  departures: (
    <>
      <rect x="5" y="3.5" width="14" height="14" rx="3" />
      <path d="M5 10.5h14M8.5 14h.01M15.5 14h.01M8 17.5l-2 3M16 17.5l2 3" />
    </>
  ),
  weather: (
    <>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M9 2.5v1.3M2.5 9h1.3M4.4 4.4l.9.9M13.6 4.4l-.9.9" />
      <path d="M8 20h9.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" />
    </>
  ),
  games: (
    <>
      <rect x="2.5" y="7" width="19" height="11" rx="5.5" />
      <path d="M7.5 10.5v4M5.5 12.5h4" />
      <circle cx="15.5" cy="11" r="1" />
      <circle cx="17.5" cy="14" r="1" />
    </>
  ),
  apps: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
    </>
  ),
  frame: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 16l5-5 4 4 3-3 6 6" />
      <circle cx="15.5" cy="8.5" r="1.5" />
    </>
  ),
  // settings sections
  family: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="9.5" r="2.3" />
      <path d="M15.8 14.6A4.6 4.6 0 0 1 20.5 19" />
    </>
  ),
  holidays: (
    <>
      <path d="M12 4a8.5 8.5 0 0 1 8.5 8.5h-17A8.5 8.5 0 0 1 12 4z" />
      <path d="M12 12.5V20M8 20.5h8" />
    </>
  ),
  school: (
    <>
      <path d="M6 10.5a6 6 0 0 1 12 0V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
      <path d="M9.5 4.6V4a2.5 2.5 0 0 1 5 0v.6M9 14h6v3.5H9z" />
    </>
  ),
  design: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18 1.8 1.8 0 0 0 1.3-3.1 1.8 1.8 0 0 1 1.3-3.1h2.3A4.1 4.1 0 0 0 21 10.7C20.6 6.4 16.7 3 12 3z" />
      <circle cx="7.6" cy="11" r="1" />
      <circle cx="10" cy="7.3" r="1" />
      <circle cx="14.6" cy="7.6" r="1" />
    </>
  ),
  templates: (
    <>
      <path d="M12 3.5 13.7 8.3 18.5 10l-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7z" />
      <path d="M18.5 15.5 19.3 17.7 21.5 18.5l-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  view: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4M7 14h4M7 17.5h7" />
    </>
  ),
  sounds: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  device: (
    <>
      <rect x="4.5" y="2.5" width="15" height="19" rx="3" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  sync: (
    <>
      <path d="M4.5 9.5A7.5 7.5 0 0 1 18 6.5M18 3.5v3.5h-3.5" />
      <path d="M19.5 14.5A7.5 7.5 0 0 1 6 17.5M6 20.5V17h3.5" />
    </>
  ),
  battery: (
    <>
      <rect x="3" y="7" width="16" height="10" rx="2.5" />
      <path d="M21 10v4M7 10.5v3M10.5 10.5v3M14 10.5v3" />
    </>
  ),
  voice: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  backup: (
    <>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </>
  ),
  miniApps: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <path d="M17 14v6M14 17h6" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

/** Resolves a matching line-SVG icon for bundled/external Wapps so they match built-in modules in modern themes. */
export function externalWappIconName(appId: string): IconName {
  if (appId === 'study-timer') return 'timer';
  return 'miniApps';
}

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg className={`ui-icon ${className}`} viewBox="0 0 24 24" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}

/** Text glyph for the classic style plus the line icon for the others. */
export function GlyphIcon({ glyph, name }: { glyph: string; name: IconName }) {
  return (
    <>
      <span className="ui-glyph" aria-hidden>
        {glyph}
      </span>
      <Icon name={name} />
    </>
  );
}

/** Three dots for "more": always drawn, because the text character sits off centre in most fonts. */
export function MoreDots() {
  return (
    <svg className="more-dots" viewBox="0 0 24 24" aria-hidden>
      {PATHS.wappMore}
    </svg>
  );
}

/** Minimal inline house mark shown on events from the local family calendar. */
export function LocalMark({ title }: { title?: string }) {
  return (
    <span className="local-mark" title={title} aria-hidden>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 7.5 8 3l5.5 4.5" />
        <path d="M4.2 6.8V13h7.6V6.8" />
      </svg>
    </span>
  );
}
