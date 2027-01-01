import { useEffect, useRef, useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { locale, t } from '../i18n';
import { uid } from '../lib/id';
import { LocateError, locate } from '../lib/locate';
import { useSourceData } from '../modules/dataSources';
import '../modules/registerDataSources';
import { openAndroidSettings } from '../native/launcher';
import {
  PRODUCT_META,
  TRANSIT_PRODUCTS,
  nearbyTransitStops,
  searchTransitStops,
  useDeparturesStore,
  walkToStop,
  type DepartureStop,
  type RoutePlace,
  type StopSearchResult,
  type TransitProduct,
} from '../lib/departures';
import { useStore } from '../store';
import { PlacePicker } from './RouteEditor';

export function StopEditor({
  initial,
  defaultMember,
  isNew,
  configuredStops,
  onSave,
  onDelete,
  onClose,
}: {
  initial?: DepartureStop;
  defaultMember: string | null;
  isNew: boolean;
  configuredStops: readonly DepartureStop[];
  onSave: (stop: DepartureStop) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [selectedStop, setSelectedStop] = useState<{ id: string; name: string } | null>(
    initial ? { id: initial.stopId || initial.id, name: initial.name } : null,
  );
  const [query, setQuery] = useState(initial?.name ?? '');
  const [results, setResults] = useState<StopSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<'text' | 'nearby'>('text');
  const [canOpenGeoSettings, setCanOpenGeoSettings] = useState(false);
  const nearbyRequest = useRef<AbortController | null>(null);

  const [label, setLabel] = useState(initial?.label ?? '');
  const [walkMin, setWalkMin] = useState(String(initial?.walkMin ?? 5));
  const [products, setProducts] = useState<TransitProduct[]>(initial?.products ?? ['suburban', 'subway', 'tram', 'bus', 'regional']);
  const [directionFilter, setDirectionFilter] = useState(initial?.directionFilter ?? '');
  const [lineFilter, setLineFilter] = useState(initial?.lineFilter ?? '');
  const [memberIds, setMemberIds] = useState<string[]>(initial?.memberIds ?? (defaultMember ? [defaultMember] : []));
  const [askDelete, setAskDelete] = useState(false);
  const { home, setHome } = useDeparturesStore();
  const [walk, setWalk] = useState<{ busy?: boolean; ask?: boolean; from?: string; failed?: boolean }>({});
  const walkRequest = useRef<AbortController | null>(null);
  const suggestWalk = async (from: RoutePlace) => {
    if (!selectedStop) return;
    walkRequest.current?.abort();
    const request = new AbortController();
    walkRequest.current = request;
    setWalk({ busy: true });
    const minutes = await walkToStop(from, selectedStop, request.signal).catch(() => undefined);
    if (request.signal.aborted) return;
    if (minutes === undefined) return setWalk({ failed: true });
    setWalkMin(String(minutes));
    setWalk({ from: from.name });
  };

  useEffect(() => {
    if (searchMode !== 'text' || selectedStop?.name === query) return;
    const q = query.trim();
    if (q.length < 2) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchErr(null);
      try {
        const res = await searchTransitStops(q, request.signal);
        if (!request.signal.aborted) setResults(res);
      } catch {
        if (!request.signal.aborted) setSearchErr(t('departures.searchError'));
      } finally {
        if (!request.signal.aborted) setSearching(false);
      }
    }, 320);
    return () => {
      request.abort();
      window.clearTimeout(timer);
    };
  }, [query, searchMode, selectedStop?.name]);

  useEffect(
    () => () => {
      nearbyRequest.current?.abort();
      walkRequest.current?.abort();
    },
    [],
  );

  const { data: homePlace, feed: homePlaceFeed } = useSourceData('homePlace');
  const [offerWeather, setOfferWeather] = useState(false);
  const findNearby = async (place?: { lat: number; lon: number }) => {
    setOfferWeather(false);
    nearbyRequest.current?.abort();
    const request = new AbortController();
    nearbyRequest.current = request;
    setSearchMode('nearby');
    setResults([]);
    setSearching(true);
    setSearchErr(null);
    setCanOpenGeoSettings(false);
    let coords: { lat: number; lon: number };
    try {
      coords = place ?? (await locate());
    } catch (e) {
      if (request.signal.aborted) return;
      setOfferWeather(true);
      setSearching(false);
      setSearchErr(e instanceof Error ? e.message : t('departures.geoDenied'));
      setCanOpenGeoSettings(e instanceof LocateError && e.canOpenSettings);
      return;
    }
    if (request.signal.aborted) return;
    try {
      const res = await nearbyTransitStops(coords.lat, coords.lon, request.signal);
      if (request.signal.aborted) return;
      setResults(res);
      if (res.length === 0) setSearchErr(t('departures.noSearchResults'));
    } catch {
      if (!request.signal.aborted) setSearchErr(t('departures.searchError'));
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  };

  const toggleProduct = (p: TransitProduct) => {
    setProducts((cur) => (cur.includes(p) ? (cur.length > 1 ? cur.filter((x) => x !== p) : cur) : [...cur, p]));
  };

  const toggleMember = (id: string) => {
    setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const sameStationExists =
    !!selectedStop && configuredStops.some((stop) => (stop.stopId || stop.id) === selectedStop.id && stop.id !== initial?.id);
  const canSave = Boolean(selectedStop);

  const save = () => {
    if (!selectedStop || !canSave) return;
    const idTaken = configuredStops.some((stop) => stop.id === selectedStop.id && stop.id !== initial?.id);
    const boardId = !isNew && initial ? initial.id : idTaken ? uid() : selectedStop.id;
    onSave({
      id: boardId,
      ...(boardId !== selectedStop.id ? { stopId: selectedStop.id } : {}),
      name: selectedStop.name,
      label: label.trim() || undefined,
      walkMin: Math.max(0, Math.min(60, Math.round(Number(walkMin) || 0))),
      products,
      directionFilter: directionFilter.trim() || undefined,
      lineFilter: lineFilter.trim() || undefined,
      memberIds,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('departures.addStopTitle') : t('departures.editStopTitle')}>
      <div className="modal event-editor dep-editor">
        {homePlaceFeed}
        <div className="event-editor-head">
          <h2>🚆 {isNew ? t('departures.addStopTitle') : t('departures.editStopTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-field">
            <span>{t('departures.searchStopLabel')}</span>
            <div className="dep-search-row">
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  nearbyRequest.current?.abort();
                  setSearchMode('text');
                  setSearchErr(null);
                  setCanOpenGeoSettings(false);
                  setSearching(false);
                  setResults([]);
                  setQuery(next);
                  if (selectedStop && next !== selectedStop.name) setSelectedStop(null);
                }}
                placeholder={t('departures.searchPlaceholder')}
                autoFocus={isNew}
              />
              <button type="button" className="btn" onClick={() => findNearby()} disabled={searching}>
                📍 {t('departures.nearbyBtn')}
              </button>
            </div>
            {searching && <small className="muted">{t('common.loading')}</small>}
            {searchErr && (
              <div className="dep-err-row">
                <small className="dep-err">{searchErr}</small>
                {offerWeather && homePlace && (
                  <button type="button" className="btn" onClick={() => findNearby(homePlace)}>
                    {t('departures.useWeather', { name: homePlace.name })}
                  </button>
                )}
                {canOpenGeoSettings && (
                  <button type="button" className="btn small" onClick={() => openAndroidSettings('app')}>
                    {t('weather.locate.openAppSettings')}
                  </button>
                )}
              </div>
            )}
            {results.length > 0 && (
              <div className="dep-search-results">
                {results.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="dep-result-btn"
                    onClick={() => {
                      walkRequest.current?.abort();
                      setWalk({});
                      setSelectedStop({ id: r.id, name: r.name });
                      setQuery(r.name);
                      if (isNew) setProducts(r.products);
                      setResults([]);
                    }}
                  >
                    <strong>{r.name}</strong>
                    <span className="dep-result-prods">
                      {r.products.map((p) => (
                        <span key={p} className="dep-mini-badge" style={{ background: PRODUCT_META[p].color }}>
                          {PRODUCT_META[p].short}
                        </span>
                      ))}
                      {r.distanceM !== undefined && (
                        <small className="muted">
                          {new Intl.NumberFormat(locale(), { style: 'unit', unit: 'meter' }).format(r.distanceM)}
                        </small>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {selectedStop && (
              <small className="dep-ok">
                ✓ {selectedStop.name}
                {sameStationExists ? ` · ${t('departures.duplicateStationHint')}` : ''}
              </small>
            )}
          </div>

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('departures.customLabel')}</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t('departures.customLabelPlaceholder')}
              />
            </label>
            <div className="event-field">
              <span id="dep-walk-label">🚶 {t('departures.walkMinLabel')}</span>
              <div className="dep-walk-row">
                <input
                  type="number"
                  min={0}
                  max={60}
                  aria-labelledby="dep-walk-label"
                  value={walkMin}
                  onChange={(e) => {
                    setWalkMin(e.target.value);
                    setWalk({});
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!selectedStop || walk.busy}
                  onClick={() => (home ? void suggestWalk(home) : setWalk({ ask: true }))}
                >
                  {walk.busy ? t('common.loading') : t('departures.walkSuggest')}
                </button>
              </div>
              <small className="muted" role="status">
                {walk.from
                  ? t('departures.walkFound', { name: walk.from })
                  : walk.failed
                    ? t('departures.walkUnknown')
                    : t('departures.walkHint')}
              </small>
              {home && !walk.ask && (
                <button type="button" className="btn ghost dep-walk-other" onClick={() => setWalk({ ask: true })}>
                  {t('departures.walkOther')}
                </button>
              )}
            </div>
          </div>
          {walk.ask && (
            <PlacePicker
              label={t('departures.walkAddress')}
              value={null}
              mode="car"
              placeholder={t('departures.walkAddressPlaceholder')}
              allowGeo
              onChange={(place) => {
                if (!place) return;
                setHome(place);
                void suggestWalk(place);
              }}
            />
          )}

          <div className="event-field">
            <span>{t('departures.productsLabel')}</span>
            <div className="dep-pill-row">
              {TRANSIT_PRODUCTS.map((p) => {
                const on = products.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    className={`chip small tinted ${on ? 'on' : 'off'}`}
                    style={{
                      borderColor: on ? PRODUCT_META[p].color : undefined,
                      background: on ? `color-mix(in srgb, ${PRODUCT_META[p].color} 20%, var(--surface))` : undefined,
                    }}
                    aria-pressed={on}
                    onClick={() => toggleProduct(p)}
                  >
                    {PRODUCT_META[p].icon} {t(`departures.products.${p}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('departures.lineFilterLabel')}</span>
              <input type="text" value={lineFilter} onChange={(e) => setLineFilter(e.target.value)} placeholder="S1, 12, U4" />
            </label>
            <label className="event-field">
              <span>{t('departures.directionFilterLabel')}</span>
              <input
                type="text"
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value)}
                placeholder={t('departures.directionFilterPlaceholder')}
              />
            </label>
          </div>

          {members.length > 0 && (
            <div className="event-field">
              <span>{t('departures.membersLabel')}</span>
              <PersonPicker
                mode="multi"
                members={members}
                label={t('departures.membersLabel')}
                selectedIds={memberIds}
                onToggle={(m) => toggleMember(m.id)}
              />
            </div>
          )}
        </div>

        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('departures.deleteStopTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('departures.deleteStopConfirm', { name: selectedStop?.name ?? '' })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
