import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { LocateError, locate, weatherSettings } from '../lib/weather';
import { openAndroidSettings } from '../native/launcher';
import {
  PRODUCT_META,
  ROUTE_ICONS,
  ROUTE_MODES,
  nearbyTransitStops,
  searchTransitPlaces,
  type PlaceSearchResult,
  type RouteMode,
  type RoutePlace,
  type SavedRoute,
} from '../lib/departures';
import { uid } from '../lib/id';
import { useStore } from '../store';

interface Props {
  initial?: SavedRoute;
  defaultHome?: RoutePlace;
  isNew: boolean;
  onSave: (route: SavedRoute) => void;
  onDelete?: () => void;
  onClose: () => void;
}

function PlacePicker({
  label,
  value,
  placeholder,
  allowGeo,
  onChange,
}: {
  label: string;
  value: RoutePlace | null;
  placeholder: string;
  allowGeo?: boolean;
  onChange: (place: RoutePlace | null) => void;
}) {
  const [query, setQuery] = useState(value?.name ?? '');
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (value?.name === query) return;
    const q = query.trim();
    if (q.length < 2) return;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setErr(null);
      try {
        const res = await searchTransitPlaces(q);
        setResults(res);
      } catch {
        setErr(t('departures.searchError'));
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query, value?.name]);

  const [canOpenGeoSettings, setCanOpenGeoSettings] = useState(false);

  const useNearby = async () => {
    setSearching(true);
    setErr(null);
    setCanOpenGeoSettings(false);
    let coords: { lat: number; lon: number };
    try {
      coords = await locate();
    } catch (e) {
      const home = weatherSettings.get().places[0];
      if (home) {
        coords = { lat: home.lat, lon: home.lon };
      } else {
        setSearching(false);
        setErr(e instanceof Error ? e.message : t('departures.geoDenied'));
        setCanOpenGeoSettings(e instanceof LocateError && e.canOpenSettings);
        return;
      }
    }
    try {
      const res = await nearbyTransitStops(coords.lat, coords.lon);
      const mapped = res
        .filter((r) => r.lat !== undefined && r.lon !== undefined)
        .map((r) => ({
          id: r.id,
          name: r.name,
          kind: 'stop' as const,
          lat: r.lat!,
          lon: r.lon!,
          products: r.products,
          distanceM: r.distanceM,
        }));
      setResults(mapped);
      if (mapped.length === 0) setErr(t('departures.noSearchResults'));
    } catch {
      setErr(t('departures.searchError'));
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="event-field">
      <span>{label}</span>
      <div className="dep-search-row">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (next.trim().length < 2) setResults([]);
            if (value && next !== value.name) onChange(null);
          }}
          placeholder={placeholder}
        />
        {allowGeo && (
          <button type="button" className="btn" onClick={useNearby} disabled={searching}>
            📍 {t('departures.nearbyBtn')}
          </button>
        )}
      </div>
      {searching && <small className="muted">{t('common.loading')}</small>}
      {err && (
        <div className="dep-err-row">
          <small className="dep-err">{err}</small>
          {canOpenGeoSettings && (
            <button type="button" className="btn small" onClick={() => openAndroidSettings('app')}>
              {t('weather.locate.openAppSettings')}
            </button>
          )}
        </div>
      )}
      {results.length > 0 && !value && (
        <div className="dep-search-results">
          {results.map((r, i) => (
            <button
              key={`${r.id ?? r.name}:${i}`}
              type="button"
              className="dep-result-btn"
              onClick={() => {
                const picked: RoutePlace = { id: r.id, name: r.name, lat: r.lat, lon: r.lon };
                onChange(picked);
                setQuery(r.name);
                setResults([]);
              }}
            >
              <strong>
                {r.kind === 'stop' ? '🚉 ' : r.kind === 'poi' ? '📌 ' : '📍 '}
                {r.name}
              </strong>
              <span className="dep-result-prods">
                {r.products?.map((p) => (
                  <span key={p} className="dep-mini-badge" style={{ background: PRODUCT_META[p].color }}>
                    {PRODUCT_META[p].short}
                  </span>
                ))}
                {r.distanceM !== undefined && <small className="muted">{r.distanceM} m</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RouteEditor({ initial, defaultHome, isNew, onSave, onDelete, onClose }: Props) {
  const { config } = useStore();
  const [mode, setMode] = useState<RouteMode>(initial?.mode ?? 'transit');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '💼');
  const [from, setFrom] = useState<RoutePlace | null>(initial?.from ?? defaultHome ?? null);
  const [to, setTo] = useState<RoutePlace | null>(initial?.to ?? null);
  const [arriveBy, setArriveBy] = useState(initial?.arriveBy ?? '');
  const [memberIds, setMemberIds] = useState<string[]>(initial?.memberIds ?? []);
  const [askDelete, setAskDelete] = useState(false);

  const toggleMember = (id: string) => {
    setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const canSave = label.trim().length > 0 && from !== null && to !== null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || !from || !to) return;
    onSave({
      id: initial?.id ?? uid(),
      label: label.trim(),
      icon,
      mode,
      from,
      to,
      arriveBy: arriveBy.trim() || undefined,
      memberIds,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('departures.addRouteTitle') : t('departures.editRouteTitle')}>
      <form onSubmit={submit} className="modal event-editor dep-editor">
        <div className="event-editor-head">
          <h2>🧭 {isNew ? t('departures.addRouteTitle') : t('departures.editRouteTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-field">
            <span>{t('departures.modeLabel')}</span>
            <div className="dep-mode-pills">
              {ROUTE_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`dep-mode-pill ${mode === m ? 'on' : ''}`}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                >
                  <span>{m === 'car' ? '🚗' : m === 'bike' ? '🚲' : '🚆'}</span>
                  <span>{t(`departures.modes.${m}`)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="event-field">
            <span>{t('departures.routeIconLabel')}</span>
            <div className="dep-icon-pills">
              {ROUTE_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`dep-icon-pill ${icon === em ? 'on' : ''}`}
                  onClick={() => setIcon(em)}
                  aria-pressed={icon === em}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="event-field">
            <span>{t('departures.routeLabelField')}</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('departures.routeLabelPlaceholder')}
              required
              autoFocus={isNew}
            />
          </div>

          <PlacePicker
            label={t('departures.fromLabel')}
            value={from}
            placeholder={t('departures.placePlaceholder')}
            allowGeo
            onChange={setFrom}
          />

          <PlacePicker label={t('departures.toLabel')} value={to} placeholder={t('departures.placePlaceholder')} onChange={setTo} />

          <div className="event-field">
            <span>{t('departures.arriveByLabel')}</span>
            <div className="dep-arrive-row">
              <input type="time" value={arriveBy} onChange={(e) => setArriveBy(e.target.value)} />
              {arriveBy && (
                <button type="button" className="btn" onClick={() => setArriveBy('')}>
                  ✕
                </button>
              )}
            </div>
            <small className="muted">{t('departures.arriveByHint')}</small>
          </div>

          {config.members.length > 0 && (
            <div className="event-field">
              <span>{t('departures.membersLabel')}</span>
              <div className="chip-row">
                {config.members.map((m) => {
                  const on = memberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => toggleMember(m.id)}
                      aria-pressed={on}
                    >
                      <Avatar member={m} size={22} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="event-editor-foot">
          {onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!canSave}>
            {t('common.save')}
          </button>
        </div>
      </form>

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('departures.deleteRouteTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('departures.deleteRouteBody', { name: initial?.label ?? '' })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
