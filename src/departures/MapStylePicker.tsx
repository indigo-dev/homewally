import { useState } from 'react';
import { t } from '../i18n';
import type { MapStyleId } from '../lib/departures';
import './map-style-picker.css';

interface SwatchPalette {
  bg: string;
  park: string;
  water: string;
  road: string;
  major: string;
  route: string;
  splitDark?: { bg: string; water: string; road: string; major: string };
}

const PALETTES: Record<MapStyleId, SwatchPalette> = {
  auto: {
    bg: '#f5f4f0',
    park: '#cde6b8',
    water: '#9ecdf2',
    road: '#ffffff',
    major: '#f5b969',
    route: '#2563eb',
    splitDark: { bg: '#1e293b', water: '#16213e', road: '#334155', major: '#475569' },
  },
  'ofm-bright': { bg: '#f6f5f0', park: '#cbe6b3', water: '#9fd0f5', road: '#ffffff', major: '#f6b963', route: '#2563eb' },
  'ofm-positron': { bg: '#f3f4f6', park: '#e5e7eb', water: '#d7e2ec', road: '#ffffff', major: '#cbd5e1', route: '#2563eb' },
  'ofm-liberty': { bg: '#f2efe9', park: '#d4e4bc', water: '#aadaff', road: '#ffffff', major: '#f4c977', route: '#2563eb' },
  'ofm-dark': { bg: '#1a1d21', park: '#222a24', water: '#131922', road: '#2f353d', major: '#47515e', route: '#38bdf8' },
  'ofm-fiord': { bg: '#1e2b3c', park: '#223642', water: '#142030', road: '#324861', major: '#4c6887', route: '#38bdf8' },
  'osm-standard': { bg: '#f2efe9', park: '#c8facc', water: '#aad3df', road: '#ffffff', major: '#f9b29c', route: '#2563eb' },
  'osm-de': { bg: '#f4f1ea', park: '#cde8c0', water: '#b2d7e8', road: '#ffffff', major: '#f5c77e', route: '#2563eb' },
  'osm-hot': { bg: '#f7f5f0', park: '#dbe7c9', water: '#bddcf0', road: '#ffffff', major: '#e8a87c', route: '#2563eb' },
  cyclosm: { bg: '#f4f2ec', park: '#cfe8c3', water: '#aed4ec', road: '#ffffff', major: '#2b6cb0', route: '#16a34a' },
  opentopomap: { bg: '#ece8d8', park: '#c9dfae', water: '#a7d1e8', road: '#f7f4e8', major: '#d99a5b', route: '#dc2626' },
};

const GROUPS: readonly { key: 'auto' | 'vector' | 'raster'; items: readonly MapStyleId[] }[] = [
  { key: 'auto', items: ['auto'] },
  { key: 'vector', items: ['ofm-bright', 'ofm-positron', 'ofm-liberty', 'ofm-dark', 'ofm-fiord'] },
  { key: 'raster', items: ['osm-standard', 'osm-de', 'osm-hot', 'cyclosm', 'opentopomap'] },
];

function StyleSwatch({ id }: { id: MapStyleId }) {
  const p = PALETTES[id];
  const clipId = `ms-${id}`;
  return (
    <svg className="ms-swatch" viewBox="0 0 120 56" aria-hidden>
      <rect width="120" height="56" rx="8" fill={p.bg} />
      <path d="M0 38 Q30 30 56 44 T120 36 L120 56 L0 56 Z" fill={p.water} />
      <rect x="8" y="6" width="32" height="18" rx="6" fill={p.park} />
      <path d="M0 24 L120 14 M42 0 L52 56 M86 0 L76 56" stroke={p.road} strokeWidth="3.5" fill="none" />
      <path d="M0 44 C38 36 74 22 120 10" stroke={p.major} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      {p.splitDark && (
        <>
          <defs>
            <clipPath id={clipId}>
              <polygon points="62,0 120,0 120,56 48,56" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect width="120" height="56" rx="8" fill={p.splitDark.bg} />
            <path d="M0 38 Q30 30 56 44 T120 36 L120 56 L0 56 Z" fill={p.splitDark.water} />
            <path d="M0 24 L120 14 M86 0 L76 56" stroke={p.splitDark.road} strokeWidth="3.5" fill="none" />
            <path d="M0 44 C38 36 74 22 120 10" stroke={p.splitDark.major} strokeWidth="4.5" fill="none" strokeLinecap="round" />
          </g>
        </>
      )}
      <path d="M18 42 C46 34 68 24 102 15" stroke={p.route} strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="18" cy="42" r="3.5" fill="#16a34a" stroke="#ffffff" strokeWidth="1.5" />
      <circle cx="102" cy="15" r="3.5" fill="#dc2626" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
}

export function MapStylePicker({ value, onChange }: { value: MapStyleId; onChange: (next: MapStyleId) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? GROUPS : [{ key: 'auto' as const, items: [...new Set<MapStyleId>(['auto', 'osm-standard', value])] }];
  return (
    <div className="ms-picker" role="radiogroup" aria-label={t('departures.mapStyleTitle')}>
      {shown.map((group) => (
        <div key={group.key} className="ms-group">
          {all && <div className="ms-group-label">{t(`departures.mapStyleGroups.${group.key}`)}</div>}
          <div className="ms-grid">
            {group.items.map((id) => {
              const active = value === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`sym-card ms-card ${active ? 'on' : ''}`}
                  onClick={() => onChange(id)}
                >
                  <StyleSwatch id={id} />
                  <span className="sym-card-label">{t(`departures.mapStyles.${id}.title`)}</span>
                  <span className="sym-card-note">{t(`departures.mapStyles.${id}.desc`)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!all && (
        <button type="button" className="btn ms-more" onClick={() => setAll(true)}>
          {t('departures.mapStyleMore')}
        </button>
      )}
    </div>
  );
}
