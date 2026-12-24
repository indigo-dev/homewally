import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { PersonPicker } from '../components/PersonPicker';
import { pendingPrepTarget, onPrepRequest } from '../lib/prepNav';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { BarcodeScanModal } from '../components/BarcodeScanModal';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs, WappToolbar } from '../components/ViewTabs';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import { useNinaAlerts } from '../lib/nina';
import { lookupOpenFoodFacts } from '../lib/openFoodFacts';
import {
  PREP_CATEGORY_COLORS,
  PREP_LOCATIONS,
  PREP_STATUS_BUCKETS,
  PREP_TYPE_GROUP_ICON,
  PREP_TYPE_GROUP_IDS,
  addPrepItemToShopping,
  addStarterSupplyKit,
  applyBoughtRestock,
  computeReadiness,
  dismissBoughtRestock,
  expiringItems,
  isPrepItemOnShoppingList,
  itemsNeedingRestock,
  removePrepItemFromShopping,
  suggestedRestockQty,
  waterNeedsReview,
  daysUntilExpiry,
  defaultPreppingFeature,
  enabledPreppingFeatures,
  expiryStatusOf,
  groupPrepItemsByLocation,
  groupPrepItemsByStatus,
  groupPrepItemsByTypeGroup,
  newPrepItem,
  parseYmd,
  statusBucketOfItem,
  typeGroupOfCategory,
  usePrepping,
  type PrepCategory,
  type PrepContact,
  type PrepEmergencyPlan,
  type PrepItem,
  type PrepLocation,
  type PrepStatusBucket,
  type PrepTypeGroupId,
  type PreppingFeatureId,
} from '../lib/prepping';
import {
  BUILTIN_PREP_CHECKLIST_COUNT,
  getPrepGuideChecklist,
  getPrepScenarios,
  type PrepScenario,
  type PrepScenarioId,
} from '../lib/preppingCatalog';
import { playSound } from '../lib/sounds';
import { useIsPhone, useSessionTab } from '../lib/hooks';
import { useHasShoppingSink, useShoppingSinkVersion } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { PrepIcon, ScenarioIcon } from './PrepIcon';
import { PrepItemEditor } from './PrepItemEditor';
import './prepping.css';

type FilterMode = 'type' | 'location' | 'status';

interface SupplySection {
  key: string;
  title: string;
  icon: ReactNode;
  items: PrepItem[];
}

const STATUS_ICONS: Record<PrepStatusBucket, string> = {
  expiring: '⏳',
  low: '📉',
  ok: '✓',
};

export function PreppingModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const phone = useIsPhone();
  const today = useToday();
  const { members, memberById } = useStore();
  const hasShopping = useHasShoppingSink(false);
  const shoppingVersion = useShoppingSinkVersion();
  const {
    state,
    settings,
    upsertItem,
    adjustQty,
    removeItem,
    toggleCheck,
    assignCheck,
    addCustom,
    toggleCustom,
    removeCustom,
    toggleScenario,
    resetScenario,
    updatePlan,
  } = usePrepping();

  const enabledFeatures = useMemo(() => enabledPreppingFeatures(settings), [settings]);
  const defaultTab = useMemo(() => defaultPreppingFeature(settings), [settings]);
  const [target] = useState(pendingPrepTarget);
  const filterTarget = target === 'low' || target === 'expiring' ? target : undefined;
  const [tab, setSelectedTab] = useSessionTab<PreppingFeatureId>(
    'prepping',
    defaultTab,
    enabledFeatures,
    target ? (filterTarget || target === 'inventory' ? 'inventory' : 'dashboard') : undefined,
  );
  const [planOpen, setPlanOpen] = useState(false);
  const [contact, setContact] = useState<PrepContact>();
  const [removing, setRemoving] = useState<PrepContact>();
  const [assigning, setAssigning] = useState<string>();
  const [resetting, setResetting] = useState(false);
  const [openScenarioId, setOpenScenarioId] = useState<PrepScenarioId | null>(target === 'blackout' ? 'blackout' : null);
  useEffect(
    () =>
      onPrepRequest((next) => {
        if (next === 'blackout') {
          setSelectedTab('dashboard');
          setOpenScenarioId('blackout');
        } else if (next === 'dashboard') setSelectedTab('dashboard');
        else if (settings.features.inventory) setSelectedTab('inventory');
      }),
    [setSelectedTab, settings.features.inventory],
  );

  const [filterMode, setFilterMode] = useState<FilterMode>(filterTarget ? 'status' : 'type');
  const [typeFilter, setTypeFilter] = useState<'all' | PrepTypeGroupId>('all');
  const [locationFilter, setLocationFilter] = useState<'all' | PrepLocation>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PrepStatusBucket>(filterTarget ?? 'all');

  const [editing, setEditing] = useState<{ item: PrepItem; isNew: boolean } | null>(null);
  const [addingContact, setAddingContact] = useState(false);
  const [editingHouse, setEditingHouse] = useState(false);

  const [customTitle, setCustomTitle] = useState('');
  const [customCat, setCustomCat] = useState<PrepCategory>('tools');
  const [customMemberId, setCustomMemberId] = useState('');
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [restockOpen, setRestockOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const {
    alerts: ninaAlerts,
    loading: ninaLoading,
    failed: ninaFailed,
    at: ninaAt,
  } = useNinaAlerts(Boolean(settings.ninaEnabled), settings.ninaArs, lang);

  const handleBarcode = async (raw: string) => {
    if (scanBusy) return;
    setScanBusy(true);
    setScanErr(null);
    try {
      const product = await lookupOpenFoodFacts(raw, lang);
      if (!product) {
        setScanErr(t('prepping.barcodeNotFound'));
        return;
      }
      setScanOpen(false);
      const draft = newPrepItem(product.prepCategory);
      setEditing({
        item: {
          ...draft,
          name: product.brand ? `${product.brand} ${product.name}` : product.name,
          unit: product.prepUnit,
          notes: product.quantityText ? `${product.quantityText} · EAN ${product.barcode}` : `EAN ${product.barcode}`,
        },
        isNew: true,
      });
      haptic('tap');
    } catch {
      setScanErr(t('prepping.barcodeError'));
    } finally {
      setScanBusy(false);
    }
  };

  const scenarios = useMemo(() => getPrepScenarios(lang), [lang]);
  const guideChecks = useMemo(() => getPrepGuideChecklist(lang), [lang]);
  const effectivePersons = settings.householdOverride > 0 ? settings.householdOverride : Math.max(1, members.length);

  const readiness = useMemo(
    () => computeReadiness(state, settings, members.length, BUILTIN_PREP_CHECKLIST_COUNT, today),
    [state, settings, members.length, today],
  );

  const openScenario = useMemo(
    () => (openScenarioId ? (scenarios.find((s) => s.id === openScenarioId) ?? null) : null),
    [openScenarioId, scenarios],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<PrepStatusBucket, number> = { expiring: 0, low: 0, ok: 0 };
    for (const item of state.items) counts[statusBucketOfItem(item, today, settings.expiryWarnDays)]++;
    counts.low = readiness.lowCount;
    return counts;
  }, [state.items, today, settings.expiryWarnDays, readiness.lowCount]);

  const supplySections = useMemo<SupplySection[]>(() => {
    const loc = locale();
    if (filterMode === 'type') {
      const filtered = typeFilter === 'all' ? state.items : state.items.filter((i) => typeGroupOfCategory(i.category) === typeFilter);
      return groupPrepItemsByTypeGroup(filtered, loc).map((g) => {
        const iconCat = PREP_TYPE_GROUP_ICON[g.group];
        return {
          key: `type:${g.group}`,
          title: t(`prepping.typeGroups.${g.group}`),
          icon: <PrepIcon category={iconCat} color={PREP_CATEGORY_COLORS[iconCat]} size={20} />,
          items: g.items,
        };
      });
    }
    if (filterMode === 'location') {
      const filtered = locationFilter === 'all' ? state.items : state.items.filter((i) => i.location === locationFilter);
      return groupPrepItemsByLocation(filtered, loc).map((g) => ({
        key: `loc:${g.location}`,
        title: t(`prepping.locations.${g.location}`),
        icon: <span aria-hidden>📍</span>,
        items: g.items,
      }));
    }
    if (statusFilter === 'low') {
      const items = state.items.filter((i) => i.quantity < i.target);
      return items.length ? [{ key: 'st:low', title: t('prepping.statusBuckets.low'), icon: STATUS_ICONS.low, items }] : [];
    }
    const filtered =
      statusFilter === 'all'
        ? state.items
        : state.items.filter((i) => statusBucketOfItem(i, today, settings.expiryWarnDays) === statusFilter);
    return groupPrepItemsByStatus(filtered, today, settings.expiryWarnDays, loc).map((g) => ({
      key: `st:${g.status}`,
      title: t(`prepping.statusBuckets.${g.status}`),
      icon: <span aria-hidden>{STATUS_ICONS[g.status]}</span>,
      items: g.items,
    }));
  }, [state.items, filterMode, typeFilter, locationFilter, statusFilter, today, settings.expiryWarnDays]);

  const showToast = (msg: string, undo?: () => void) => {
    const entry = { msg, undo };
    setToast(entry);
    window.setTimeout(() => setToast((cur) => (cur === entry ? null : cur)), undo ? 5200 : 3200);
  };

  const restockCandidates = useMemo(
    () => itemsNeedingRestock(state.items, today, settings.expiryWarnDays, locale()),
    [state.items, today, settings.expiryWarnDays],
  );

  const boughtEntries = useMemo(() => {
    if (!state.shoppingLinks) return [];
    const byId = new Map(state.items.map((i) => [i.id, i]));
    return Object.entries(state.shoppingLinks)
      .filter(([, link]) => link.boughtAt !== undefined)
      .map(([prepId, link]) => {
        const item = byId.get(prepId);
        return item ? { item, qty: link.boughtQty ?? link.qty } : null;
      })
      .filter((x): x is { item: PrepItem; qty: number } => Boolean(x));
  }, [state.items, state.shoppingLinks]);

  const onListIds = useMemo(() => {
    void shoppingVersion;
    const set = new Set<string>();
    if (!hasShopping) return set;
    for (const item of state.items) {
      if (isPrepItemOnShoppingList(item, state)) set.add(item.id);
    }
    return set;
  }, [hasShopping, shoppingVersion, state]);

  const toggleItemShopping = (item: PrepItem) => {
    if (!hasShopping) return;
    if (onListIds.has(item.id)) {
      const qty = suggestedRestockQty(item);
      if (!removePrepItemFromShopping(item, state)) return;
      playSound('shopPop');
      haptic('tap');
      showToast(t('prepping.removedFromShopping', { name: item.name }), () => {
        addPrepItemToShopping(item, qty);
      });
      return;
    }
    const added = addPrepItemToShopping(item);
    if (!added) return;
    playSound('eventSaved');
    haptic('tap');
    showToast(t('prepping.addedToShopping', { name: item.name }), () => {
      removePrepItemFromShopping(item);
    });
  };

  const handleApplyBought = (item: PrepItem, qty: number) => {
    if (!applyBoughtRestock(item.id, qty)) return;
    playSound('todoDone');
    haptic('tap');
    showToast(t('prepping.restockApplied', { name: item.name, n: qty, unit: item.unit }));
  };

  const handleApplyAllBought = () => {
    let count = 0;
    for (const { item, qty } of boughtEntries) {
      if (applyBoughtRestock(item.id, qty)) count++;
    }
    if (count > 0) {
      playSound('todoDone');
      haptic('tap');
      showToast(t('prepping.restockAppliedAll', { n: count }));
    }
  };

  const boughtBanner =
    boughtEntries.length > 0 ? (
      <section className="prep-bought-banner" aria-label={t('prepping.boughtBannerTitle')}>
        <div className="prep-bought-head">
          <div>
            <strong>🛒 {t('prepping.boughtBannerTitle')}</strong>
            <p className="muted small">{t('prepping.boughtBannerHint')}</p>
          </div>
          {boughtEntries.length > 1 && (
            <button type="button" className="btn primary small" onClick={handleApplyAllBought}>
              {t('prepping.restockAllBtn')}
            </button>
          )}
        </div>
        <div className="prep-bought-list">
          {boughtEntries.map(({ item, qty }) => (
            <div key={item.id} className="prep-bought-row">
              <div className="prep-bought-info">
                <strong>{item.name}</strong>
                <span className="muted small">
                  {item.quantity} → {Math.round((item.quantity + qty) * 10) / 10} / {item.target} {item.unit}
                </span>
              </div>
              <div className="prep-bought-actions">
                <button type="button" className="btn primary small" onClick={() => handleApplyBought(item, qty)}>
                  {t('prepping.applyRestockBtn', { n: qty })}
                </button>
                <button
                  type="button"
                  className="icon-btn small"
                  aria-label={t('common.close')}
                  onClick={() => dismissBoughtRestock(item.id)}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    ) : null;

  const jumpToInventoryStatus = (status: 'all' | PrepStatusBucket) => {
    if (!enabledFeatures.includes('inventory')) return;
    haptic('tap');
    setSelectedTab('inventory');
    if (status === 'all') {
      setFilterMode('type');
      setTypeFilter('all');
    } else {
      setFilterMode('status');
      setStatusFilter(status);
    }
  };

  const due = expiringItems(state.items, today, settings.expiryWarnDays);
  const needsReview = state.items.some((i) => waterNeedsReview(i, today));
  const planButton = (
    <button type="button" className="btn" onClick={() => setPlanOpen(true)}>
      {t('prepping.plan')}
    </button>
  );
  const houseItems = [
    { icon: '💧', label: t('prepping.waterShutoffLabel'), value: state.plan.waterShutoff },
    { icon: '⚡', label: t('prepping.fuseBoxLabel'), value: state.plan.fuseBox },
    { icon: '🔥', label: t('prepping.gasShutoffLabel'), value: state.plan.gasShutoff },
    { icon: '🧯', label: t('prepping.fireExtLabel'), value: state.plan.fireExtinguisher },
    { icon: '🩹', label: t('prepping.firstAidLocLabel'), value: state.plan.firstAidLocation },
    { icon: '🗂️', label: t('prepping.docsLocLabel'), value: state.plan.documentsLocation },
  ];

  const meetingItems = [
    { icon: '📍', label: t('prepping.meetingNearLabel'), value: state.plan.meetingPointNear },
    { icon: '🧭', label: t('prepping.meetingFarLabel'), value: state.plan.meetingPointFar },
    { icon: '📻', label: t('prepping.radioStationLabel'), value: state.plan.radioStation },
  ];

  return (
    <>
      <ModuleHeader title={phone ? t('nav.prepping') : t('titles.prepping')} onSettings={onSettings} actions={planButton} />
      <div className="prep-mod">
        <WappToolbar
          tabs={enabledFeatures.map((id) => ({ id, label: t(`prepping.tabs.${id}`) }))}
          value={tab}
          ariaLabel={t('titles.prepping')}
          onChange={setSelectedTab}
          secondary={
            tab === 'inventory' ? (
              <>
                {hasShopping && restockCandidates.length > 0 && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      haptic('tap');
                      setRestockOpen(true);
                    }}
                  >
                    🛒 {t('prepping.shopGapsBtn')} ({restockCandidates.length})
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    haptic('tap');
                    setScanErr(null);
                    setScanOpen(true);
                  }}
                >
                  {t('prepping.scanBarcodeBtn')}
                </button>
              </>
            ) : undefined
          }
          primary={
            tab === 'inventory'
              ? {
                  label: t('prepping.addItemBtn'),
                  icon: 'wappPlus',
                  onClick: () => {
                    haptic('tap');
                    setEditing({ item: newPrepItem(), isNew: true });
                  },
                }
              : null
          }
        />

        {toast && (
          <OverlayToast
            tone="ok"
            onClose={() => setToast(null)}
            action={
              toast.undo ? (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    const fn = toast.undo;
                    setToast(null);
                    fn?.();
                  }}
                >
                  {t('common.undo')}
                </button>
              ) : undefined
            }
          >
            {toast.msg}
          </OverlayToast>
        )}

        <div key={tab} className="prep-scroll">
          {/* ===================== TAB 1: EMERGENCY DASHBOARD ===================== */}
          {tab === 'dashboard' && (
            <>
              {boughtBanner}
              <div className="prep-dash-stack">
                <section className="prep-numbers">
                  <h3>{t('prepping.germany')}</h3>
                  <div className="prep-num-grid">
                    <div className="prep-num-tile danger">
                      <strong>112</strong>
                      <span>{t('prepping.numFireRescue')}</span>
                    </div>
                    <div className="prep-num-tile">
                      <strong>110</strong>
                      <span>{t('prepping.numPolice')}</span>
                    </div>
                    <div className="prep-num-tile">
                      <strong>116 117</strong>
                      <span>{t('prepping.numDoctor')}</span>
                    </div>
                  </div>
                </section>
                {settings.ninaEnabled && (
                  <section className="prep-band prep-alerts" role="status">
                    <strong>
                      {t('prepping.ninaSectionTitle')} · {settings.ninaRegionName || settings.ninaArs}
                    </strong>
                    {ninaLoading ? (
                      t('prepping.loading')
                    ) : ninaFailed ? (
                      <strong>{ninaAt ? t('prepping.stale') : t('prepping.ninaOffline')}</strong>
                    ) : !ninaAlerts.length ? (
                      t('prepping.ninaNoAlerts')
                    ) : null}
                    {ninaAt && (
                      <small>
                        {t('prepping.asOf')} {fmt(new Date(ninaAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </small>
                    )}
                    {ninaAlerts.map((a) => (
                      <strong key={a.id}>
                        {a.title} · {a.provider}
                      </strong>
                    ))}
                  </section>
                )}
                <section className="prep-band prep-guides">
                  <h3>{t('prepping.scenariosSectionTitle')}</h3>
                  <div className="prep-sc-grid">
                    {scenarios.map((sc) => {
                      const count = sc.immediateSteps.filter((_, i) => state.scenarioChecked.includes(`${sc.id}:${i}`)).length;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          className="prep-sc-card"
                          style={{ '--sc-c': sc.color } as CSSProperties}
                          onClick={() => setOpenScenarioId(sc.id)}
                        >
                          <ScenarioIcon scenario={sc.id} color={sc.color} size={26} />
                          <strong>
                            {sc.title}
                            {count > 0 && (
                              <small>
                                {' '}
                                · {count}/{sc.immediateSteps.length} ✓
                              </small>
                            )}
                          </strong>
                        </button>
                      );
                    })}
                  </div>
                  <button className="btn" type="button" onClick={() => setPlanOpen(true)}>
                    {t('prepping.phonesSectionTitle')} ›
                  </button>
                </section>
                <div className="prep-next">
                  {settings.features.inventory && (
                    <section className="prep-band">
                      <h3>{t('prepping.next')}</h3>
                      <button type="button" className="prep-action" onClick={() => jumpToInventoryStatus('all')}>
                        <strong>
                          {t('prepping.waterReserve')} · {readiness.waterLitres} / {readiness.waterTargetLitres} L ›
                        </strong>
                        <span>
                          {readiness.waterDays.toLocaleString(locale())} {t('prepping.daysShort')} · {t('prepping.waterRule')}
                        </span>
                        {needsReview && <strong>{t('prepping.reviewWater')}</strong>}
                      </button>
                      {due.slice(0, 2).map((item) => (
                        <button type="button" key={item.id} className="prep-action" onClick={() => setEditing({ item, isNew: false })}>
                          <strong>{item.name} ›</strong>
                          <span>
                            {item.quantity} / {item.target} {item.unit} ·{' '}
                            {item.expiresAt && expiryText(daysUntilExpiry(item.expiresAt, today))}
                          </span>
                        </button>
                      ))}
                      {due.length > 0 && (
                        <button type="button" className="btn" onClick={() => jumpToInventoryStatus('expiring')}>
                          {t('prepping.reviewDates', { n: due.length })} ›
                        </button>
                      )}
                      {readiness.lowCount > 0 && (
                        <button type="button" className="btn" onClick={() => jumpToInventoryStatus('low')}>
                          {t('prepping.stockLowBadge', { n: readiness.lowCount })} ›
                        </button>
                      )}
                      {hasShopping && restockCandidates.length > 0 && (
                        <button
                          type="button"
                          className="btn primary"
                          onClick={() => {
                            haptic('tap');
                            setRestockOpen(true);
                          }}
                        >
                          🛒 {t('prepping.shopGapsBtn')} ({restockCandidates.length})
                        </button>
                      )}
                      {!state.items.length && (
                        <button type="button" className="btn" onClick={() => jumpToInventoryStatus('all')}>
                          {t('prepping.tabs.inventory')} ›
                        </button>
                      )}
                      <small className="muted">{t('prepping.verify')}</small>
                    </section>
                  )}
                  {settings.features.checklist && (
                    <button className="btn" type="button" onClick={() => setSelectedTab('checklist')}>
                      {t('prepping.tabs.checklist')} · {readiness.checklistDone}/{readiness.checklistTotal} ›
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
          {/* ===================== TAB 2: SUPPLIES INVENTORY ===================== */}
          {tab === 'inventory' &&
            (state.items.length === 0 ? (
              <div className="prep-empty">
                <div className="prep-empty-icons" aria-hidden>
                  <PrepIcon category="water" size={50} />
                  <PrepIcon category="radio" size={50} />
                  <PrepIcon category="firstAid" size={50} />
                </div>
                <h3>{t('prepping.emptyTitle')}</h3>
                <p className="muted">{t('prepping.emptyHint')}</p>
                <div className="prep-empty-actions">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => {
                      addStarterSupplyKit(effectivePersons, settings.targetDays, lang);
                      playSound('eventSaved');
                      haptic('tap');
                    }}
                  >
                    ✨ {t('prepping.seedStarterBtn')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {boughtBanner}
                <div className="prep-filter-bar">
                  <ViewTabs<'type' | 'location' | 'status'>
                    ariaLabel={t('prepping.filterLabel')}
                    value={filterMode}
                    onChange={(mode) => {
                      haptic('tap');
                      setFilterMode(mode);
                    }}
                    options={(['type', 'location', 'status'] as const).map((mode) => ({
                      id: mode,
                      label: t(`prepping.filterModes.${mode}`),
                    }))}
                  />

                  {filterMode === 'type' && (
                    <div className="chip-row" role="group" aria-label={t('prepping.filterModes.type')}>
                      <button
                        type="button"
                        className={`chip small ${typeFilter === 'all' ? 'on' : ''}`}
                        onClick={() => setTypeFilter('all')}
                      >
                        {t('common.all')} ({state.items.length})
                      </button>
                      {PREP_TYPE_GROUP_IDS.map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          className={`chip small ${typeFilter === grp ? 'on' : ''}`}
                          onClick={() => setTypeFilter(grp)}
                        >
                          {t(`prepping.typeGroupChips.${grp}`)}
                        </button>
                      ))}
                    </div>
                  )}

                  {filterMode === 'location' && (
                    <div className="chip-row" role="group" aria-label={t('prepping.filterModes.location')}>
                      <button
                        type="button"
                        className={`chip small ${locationFilter === 'all' ? 'on' : ''}`}
                        onClick={() => setLocationFilter('all')}
                      >
                        {t('common.all')} ({state.items.length})
                      </button>
                      {PREP_LOCATIONS.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          className={`chip small ${locationFilter === loc ? 'on' : ''}`}
                          onClick={() => setLocationFilter(loc)}
                        >
                          {t(`prepping.locations.${loc}`)}
                        </button>
                      ))}
                    </div>
                  )}

                  {filterMode === 'status' && (
                    <div className="chip-row" role="group" aria-label={t('prepping.filterModes.status')}>
                      <button
                        type="button"
                        className={`chip small ${statusFilter === 'all' ? 'on' : ''}`}
                        onClick={() => setStatusFilter('all')}
                      >
                        {t('common.all')} ({state.items.length})
                      </button>
                      {PREP_STATUS_BUCKETS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`chip small ${statusFilter === st ? 'on' : ''}`}
                          onClick={() => setStatusFilter(st)}
                        >
                          {STATUS_ICONS[st]} {t(`prepping.statusBuckets.${st}`)} ({statusCounts[st]})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {supplySections.length === 0 ? (
                  <p className="muted prep-none">{t('prepping.noMatchingItems')}</p>
                ) : (
                  <div className="prep-inv-sections">
                    {supplySections.map((section) => (
                      <section key={section.key} className="prep-cat-sec">
                        <h3 className="prep-cat-head">
                          {section.icon}
                          <span>{section.title}</span>
                          <span className="prep-cat-count">{section.items.length}</span>
                        </h3>
                        <div className="prep-inv-grid">
                          {section.items.map((item) => {
                            const color = item.color ?? PREP_CATEGORY_COLORS[item.category];
                            const ratio = Math.min(1, item.quantity / Math.max(0.1, item.target));
                            const expStatus = expiryStatusOf(item, today, settings.expiryWarnDays);
                            const expDays = item.expiresAt ? daysUntilExpiry(item.expiresAt, today) : null;
                            const step = item.unit === 'L' && item.target >= 20 ? 6 : 1;
                            return (
                              <article
                                key={item.id}
                                className={`prep-item-card exp-${expStatus}`}
                                style={{ '--pc': color } as CSSProperties}
                              >
                                <div
                                  className="prep-item-main"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => setEditing({ item, isNew: false })}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setEditing({ item, isNew: false });
                                    }
                                  }}
                                >
                                  <span className="prep-item-orb" aria-hidden>
                                    <PrepIcon category={item.category} color={color} size={32} />
                                  </span>
                                  <div className="prep-item-info">
                                    <strong>{item.name}</strong>
                                    <div className="prep-item-tags">
                                      <span className="prep-loc-tag">{t(`prepping.locations.${item.location}`)}</span>
                                      {item.expiresAt && expDays !== null && (
                                        <span className={`prep-exp-tag ${expStatus}`}>
                                          {expStatus === 'expired' || expStatus === 'soon'
                                            ? expiryText(expDays)
                                            : fmt(parseYmd(item.expiresAt), { month: 'short', year: 'numeric' })}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="prep-qty-row">
                                  <div className="prep-qty-bar-wrap">
                                    <span className="prep-qty-num">
                                      <strong>{item.quantity}</strong> / {item.target} {item.unit}
                                    </span>
                                    <div className="prep-meter thin" aria-hidden>
                                      <i style={{ width: `${Math.round(ratio * 100)}%`, background: ratio >= 1 ? 'var(--ok)' : color }} />
                                    </div>
                                  </div>
                                  <div className="prep-stepper">
                                    <button
                                      type="button"
                                      className="icon-btn small"
                                      aria-label={t('prepping.decrease')}
                                      onClick={() => {
                                        adjustQty(item.id, -step);
                                        playSound('shopPop');
                                        haptic('tap');
                                      }}
                                    >
                                      −
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn small"
                                      aria-label={t('prepping.increase')}
                                      onClick={() => {
                                        adjustQty(item.id, step);
                                        playSound('todoDone');
                                        haptic('tap');
                                      }}
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>

                                {item.notes && <p className="prep-item-note muted small">{item.notes}</p>}

                                <div className="prep-item-foot">
                                  {hasShopping &&
                                    (onListIds.has(item.id) ||
                                      item.quantity < item.target ||
                                      expStatus === 'expired' ||
                                      expStatus === 'soon') && (
                                      <button
                                        type="button"
                                        className={`btn small prep-shop-btn ${onListIds.has(item.id) ? 'on' : ''}`}
                                        aria-pressed={onListIds.has(item.id)}
                                        onClick={() => toggleItemShopping(item)}
                                      >
                                        {onListIds.has(item.id)
                                          ? `✓ ${t('prepping.onShoppingList')}`
                                          : `🛒 ${t('prepping.shopBtnQty', { n: suggestedRestockQty(item) })}`}
                                      </button>
                                    )}
                                  <button type="button" className="btn small" onClick={() => setEditing({ item, isNew: false })}>
                                    {expStatus === 'expired' || expStatus === 'soon' ? t('prepping.rotateBtn') : t('common.edit')}
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </>
            ))}

          {/* ===================== TAB 3: CHECKLIST ===================== */}
          {tab === 'checklist' && (
            <div className="prep-check-wrap">
              <form
                className="prep-check-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customTitle.trim()) return;
                  addCustom(customTitle, customCat, customMemberId || undefined);
                  setCustomTitle('');
                  playSound('eventSaved');
                  haptic('tap');
                }}
              >
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={t('prepping.addCheckPlaceholder')}
                />
                <button type="submit" className="btn primary" disabled={!customTitle.trim()}>
                  {t('common.add')}
                </button>
                <div className="prep-check-add-meta">
                  <div className="chip-row">
                    {(['water', 'food', 'light', 'radio', 'power', 'firstAid', 'documents', 'grabBag'] as const).map((c) => (
                      <button key={c} type="button" className={`chip small ${customCat === c ? 'on' : ''}`} onClick={() => setCustomCat(c)}>
                        {t(`prepping.categories.${c}`)}
                      </button>
                    ))}
                  </div>
                  {members.length > 0 && (
                    <PersonPicker
                      mode="single"
                      label={t('prepping.cycleAssigneeHint')}
                      members={members}
                      value={customMemberId || null}
                      onChange={(id) => setCustomMemberId(id ?? '')}
                      allOption={{ label: t('common.all') }}
                    />
                  )}
                </div>
              </form>

              {state.customChecklist.length > 0 && (
                <section className="prep-check-sec">
                  <h3>✨ {t('prepping.customChecklistTitle')}</h3>
                  <div className="prep-check-list">
                    {state.customChecklist.map((c) => {
                      const member = c.memberId ? memberById.get(c.memberId) : undefined;
                      return (
                        <div key={c.id} className={`prep-check-card ${c.done ? 'done' : ''}`}>
                          <button
                            type="button"
                            className="prep-check-toggle"
                            aria-pressed={c.done}
                            onClick={() => {
                              const done = toggleCustom(c.id);
                              playSound(done ? 'todoDone' : 'shopPop');
                              haptic('tap');
                            }}
                          >
                            <span className={`prep-check-box ${c.done ? 'on' : ''}`}>{c.done ? '✓' : ''}</span>
                            <PrepIcon category={c.category} size={24} />
                            <span className="prep-check-copy">
                              <strong>{c.title}</strong>
                            </span>
                          </button>
                          {member && <Avatar member={member} size={24} ring={false} />}
                          <button
                            type="button"
                            className="icon-btn small"
                            aria-label={t('common.delete')}
                            onClick={() => removeCustom(c.id)}
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="prep-check-sec">
                <div className="prep-check-sec-head">
                  <h3>📋 {t('prepping.bbkChecklistTitle')}</h3>
                  <span className="muted small">
                    {state.checkedIds.length}/{guideChecks.length}
                  </span>
                </div>
                <div className="prep-check-list">
                  {guideChecks.map((item) => {
                    const done = state.checkedIds.includes(item.id);
                    const assignedId = state.checklistAssignees[item.id];
                    const assignee = assignedId ? memberById.get(assignedId) : undefined;
                    return (
                      <div key={item.id} className={`prep-check-card ${done ? 'done' : ''}`}>
                        <button
                          type="button"
                          className="prep-check-toggle"
                          aria-pressed={done}
                          onClick={() => {
                            const next = toggleCheck(item.id);
                            playSound(next ? 'todoDone' : 'shopPop');
                            haptic('tap');
                          }}
                        >
                          <span className={`prep-check-box ${done ? 'on' : ''}`}>{done ? '✓' : ''}</span>
                          <PrepIcon category={item.category} size={26} />
                          <span className="prep-check-copy">
                            <strong>{item.title}</strong>
                            <small className="muted">{item.tip}</small>
                          </span>
                        </button>
                        {members.length > 0 && (
                          <button
                            type="button"
                            className="prep-assign-btn"
                            title={t('prepping.cycleAssigneeHint')}
                            onClick={() => {
                              setAssigning(item.id);
                              haptic('tap');
                            }}
                          >
                            {assignee ? <Avatar member={assignee} size={26} ring={false} /> : <span className="muted small">+👤</span>}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* ===================== MODALS ===================== */}
        {assigning && (
          <Modal label={t('prepping.cycleAssigneeHint')} onClose={() => setAssigning(undefined)}>
            <div className="modal prep-band">
              <h3>{t('prepping.cycleAssigneeHint')}</h3>
              <PersonPicker
                mode="single"
                label={t('prepping.cycleAssigneeHint')}
                members={members}
                value={state.checklistAssignees[assigning] ?? null}
                allOption={{ label: t('common.all') }}
                onChange={(id) => {
                  assignCheck(assigning, id ?? undefined);
                  setAssigning(undefined);
                }}
              />
              <button type="button" className="btn" onClick={() => setAssigning(undefined)}>
                {t('common.cancel')}
              </button>
            </div>
          </Modal>
        )}
        {planOpen && !addingContact && !removing && !editingHouse && (
          <Modal label={t('prepping.plan')} onClose={() => setPlanOpen(false)}>
            <div className="modal event-editor prep-modal-sheet prep-plan">
              <div className="event-editor-head">
                <h2>{t('prepping.plan')}</h2>
                <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setPlanOpen(false)}>
                  ✕
                </button>
              </div>
              <div className="event-editor-body">
                {' '}
                {/* Segment 3: Important Phone Numbers (Emergency Numbers + Personal Emergency Contacts) */}
                <section className="prep-band" aria-label={t('prepping.phonesSectionTitle')}>
                  <header className="prep-band-head">
                    <div>
                      <h3>☎️ {t('prepping.phonesSectionTitle')}</h3>
                      <p className="muted small">{t('prepping.offlinePlanHint')}</p>
                    </div>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        haptic('tap');
                        setContact(undefined);
                        setAddingContact(true);
                      }}
                    >
                      {t('prepping.addContactBtn')}
                    </button>
                  </header>

                  {state.plan.contacts.length > 0 ? (
                    <div className="prep-contacts-grid">
                      {state.plan.contacts.map((c) => (
                        <div key={c.id} className="prep-contact-card">
                          <button
                            type="button"
                            className="prep-contact-body"
                            onClick={() => {
                              setContact(c);
                              setAddingContact(true);
                            }}
                          >
                            <div className="prep-contact-top">
                              <strong>{c.name}</strong>
                              {c.role && <span className="prep-loc-tag">{c.role}</span>}
                            </div>
                            {c.phone && <div className="prep-contact-phone">{c.phone}</div>}
                          </button>
                          <button
                            type="button"
                            className="icon-btn small"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              setRemoving(c);
                              haptic('tap');
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted small prep-band-empty">{t('prepping.contactsEmptyHint')}</p>
                  )}
                </section>
                {/* Segment 4: Important Places at Home & Meeting Points / Warning Radio */}
                <section className="prep-band" aria-label={t('prepping.houseSectionTitle')}>
                  <header className="prep-band-head">
                    <div>
                      <h3>🏠 {t('prepping.houseSectionTitle')}</h3>
                    </div>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        haptic('tap');
                        setEditingHouse(true);
                      }}
                    >
                      {t('common.edit')}
                    </button>
                  </header>

                  <div className="prep-house-grid">
                    {houseItems.map((entry) => (
                      <button
                        key={entry.label}
                        type="button"
                        className={`prep-house-tile ${entry.value ? 'set' : 'empty'}`}
                        onClick={() => {
                          haptic('tap');
                          setEditingHouse(true);
                        }}
                      >
                        <span className="prep-house-ico" aria-hidden>
                          {entry.icon}
                        </span>
                        <div className="prep-house-copy">
                          <span className="prep-house-lbl">{entry.label}</span>
                          <strong className={entry.value ? '' : 'muted'}>{entry.value || t('prepping.notSetYet')}</strong>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="prep-house-sub">
                    {meetingItems.map((entry) => (
                      <button
                        key={entry.label}
                        type="button"
                        className={`prep-house-tile compact ${entry.value ? 'set' : 'empty'}`}
                        onClick={() => {
                          haptic('tap');
                          setEditingHouse(true);
                        }}
                      >
                        <span className="prep-house-ico" aria-hidden>
                          {entry.icon}
                        </span>
                        <div className="prep-house-copy">
                          <span className="prep-house-lbl">{entry.label}</span>
                          <strong className={entry.value ? '' : 'muted'}>{entry.value || t('prepping.notSetYet')}</strong>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </Modal>
        )}
        {removing && (
          <ConfirmDialog
            title={removing.name}
            confirmLabel={t('common.delete')}
            onClose={() => setRemoving(undefined)}
            onConfirm={() => {
              updatePlan({ contacts: state.plan.contacts.filter((c) => c.id !== removing.id) });
              setRemoving(undefined);
            }}
          >
            {t('prepping.deleteContact')}
          </ConfirmDialog>
        )}
        {resetting && openScenario && (
          <ConfirmDialog
            title={openScenario.title}
            confirmLabel={t('common.reset')}
            onClose={() => setResetting(false)}
            onConfirm={() => {
              resetScenario(openScenario.id);
              setResetting(false);
            }}
          >
            {t('prepping.resetSteps')}
          </ConfirmDialog>
        )}
        {openScenario && !resetting && (
          <ScenarioDialog
            scenario={openScenario}
            checkedKeys={state.scenarioChecked}
            onToggle={(key) => {
              const next = toggleScenario(key);
              playSound(next ? 'todoDone' : 'shopPop');
              haptic('tap');
            }}
            onReset={() => {
              setResetting(true);
              haptic('tap');
            }}
            onClose={() => setOpenScenarioId(null)}
          />
        )}

        {addingContact && (
          <ContactDialog
            initial={contact}
            onAdd={(contact) => {
              updatePlan({
                contacts: state.plan.contacts.some((c) => c.id === contact.id)
                  ? state.plan.contacts.map((c) => (c.id === contact.id ? contact : c))
                  : [...state.plan.contacts, contact],
              });
              playSound('eventSaved');
              haptic('tap');
              setAddingContact(false);
            }}
            onClose={() => setAddingContact(false)}
          />
        )}

        {editingHouse && (
          <HouseLocationsDialog
            plan={state.plan}
            onSave={(patch) => {
              updatePlan(patch);
              playSound('eventSaved');
              haptic('tap');
              setEditingHouse(false);
            }}
            onClose={() => setEditingHouse(false)}
          />
        )}

        {scanOpen && (
          <BarcodeScanModal
            mode="barcode"
            title={t('prepping.scanBarcodeTitle')}
            hint={t('prepping.scanBarcodeHint')}
            manualLabel={t('prepping.barcodeInputLabel')}
            manualPlaceholder="4001724819806"
            confirmLabel={t('prepping.barcodeLookupBtn')}
            busy={scanBusy}
            error={scanErr}
            onDetected={(code) => void handleBarcode(code)}
            onClose={() => {
              setScanOpen(false);
              setScanErr(null);
            }}
          />
        )}

        {restockOpen && hasShopping && (
          <RestockShoppingModal
            items={restockCandidates}
            onListIds={onListIds}
            today={today}
            warnDays={settings.expiryWarnDays}
            onConfirm={(entries) => {
              const addedItems: PrepItem[] = [];
              for (const { item, qty } of entries) {
                if (addPrepItemToShopping(item, qty)) addedItems.push(item);
              }
              setRestockOpen(false);
              if (addedItems.length > 0) {
                playSound('eventSaved');
                haptic('tap');
                showToast(t('prepping.addedBatchToShopping', { n: addedItems.length }), () => {
                  for (const item of addedItems) removePrepItemFromShopping(item);
                });
              }
            }}
            onClose={() => setRestockOpen(false)}
          />
        )}

        {editing && (
          <PrepItemEditor
            initial={editing.item}
            isNew={editing.isNew}
            onSave={(item) => {
              upsertItem(item);
              playSound('eventSaved');
              haptic('tap');
              setEditing(null);
            }}
            onDelete={
              editing.isNew
                ? undefined
                : () => {
                    removeItem(editing.item.id);
                    playSound('shopPop');
                    setEditing(null);
                  }
            }
            onClose={() => setEditing(null)}
          />
        )}
      </div>
    </>
  );
}

function expiryText(days: number) {
  return days < 0 ? t('prepping.expiredAgo', { n: -days }) : t('prepping.expiresIn', { n: days });
}

function ScenarioDialog({
  scenario,
  checkedKeys,
  onToggle,
  onReset,
  onClose,
}: {
  scenario: PrepScenario;
  checkedKeys: readonly string[];
  onToggle: (key: string) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const hasChecked = scenario.immediateSteps.some((_, i) => checkedKeys.includes(`${scenario.id}:${i}`));
  return (
    <Modal onClose={onClose} label={scenario.title}>
      <div className="modal event-editor prep-modal-sheet prep-sc-modal" style={{ '--sc-c': scenario.color } as CSSProperties}>
        <div className="event-editor-head">
          <div className="prep-sc-head">
            <ScenarioIcon scenario={scenario.id} color={scenario.color} size={40} />
            <div className="prep-sc-head-copy">
              <h2>{scenario.title}</h2>
              <p className="muted">{scenario.subtitle}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body prep-sc-modal-body">
          <section className="prep-sc-block">
            <div className="prep-sc-block-head">
              <h3>⚡ {t('prepping.immediateTitle')}</h3>
              {hasChecked && (
                <button type="button" className="btn small" onClick={onReset}>
                  ↻ {t('common.reset')}
                </button>
              )}
            </div>
            {hasChecked && <p>{t('prepping.savedSteps')}</p>}
            <ol className="prep-sc-steps">
              {scenario.immediateSteps.map((step, idx) => {
                const key = `${scenario.id}:${idx}`;
                const done = checkedKeys.includes(key);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={`prep-sc-step ${done ? 'done' : ''}`}
                      aria-pressed={done}
                      onClick={() => onToggle(key)}
                    >
                      <span className="prep-step-badge" aria-hidden>
                        {done ? '✓' : idx + 1}
                      </span>
                      <span>{step}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="prep-sc-cols">
            <section className="prep-sc-box tricks">
              <h3>💡 {t('prepping.tricksTitle')}</h3>
              <ul>
                {scenario.tricks.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </section>

            <section className="prep-sc-box warnings">
              <h3>⚠️ {t('prepping.warningsTitle')}</h3>
              <ul>
                {scenario.warnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ContactDialog({ initial, onAdd, onClose }: { initial?: PrepContact; onAdd: (c: PrepContact) => void; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const canSave = name.trim().length > 0 || phone.trim().length > 0;
  const submit = () => {
    if (!canSave) return;
    onAdd({
      id: initial?.id ?? uid(),
      name: name.trim() || phone.trim(),
      role: role.trim(),
      phone: phone.trim(),
    });
  };
  return (
    <Modal onClose={onClose} label={initial ? t('common.edit') : t('prepping.addContactTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-contact-modal">
        <div className="event-editor-head">
          <h2>☎️ {initial ? t('common.edit') : t('prepping.addContactTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <small>{t('prepping.offlinePlanHint')}</small>
          <label className="event-field">
            <span>{t('prepping.contactNamePlaceholder')}</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label className="event-field">
            <span>{t('prepping.contactRolePlaceholder')}</span>
            <input type="text" value={role} onChange={(e) => setRole(e.target.value)} />
          </label>
          <label className="event-field">
            <span>{t('prepping.contactPhonePlaceholder')}</span>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
        </div>
        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={submit}>
            {initial ? t('common.save') : t('common.add')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function HouseLocationsDialog({
  plan,
  onSave,
  onClose,
}: {
  plan: PrepEmergencyPlan;
  onSave: (patch: Partial<PrepEmergencyPlan>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({
    waterShutoff: plan.waterShutoff,
    fuseBox: plan.fuseBox,
    gasShutoff: plan.gasShutoff,
    fireExtinguisher: plan.fireExtinguisher,
    firstAidLocation: plan.firstAidLocation,
    documentsLocation: plan.documentsLocation,
    meetingPointNear: plan.meetingPointNear,
    meetingPointFar: plan.meetingPointFar,
    radioStation: plan.radioStation,
  });

  const setField = (key: keyof typeof draft, value: string) => setDraft((cur) => ({ ...cur, [key]: value }));

  return (
    <Modal onClose={onClose} label={t('prepping.editHouseTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-house-modal">
        <div className="event-editor-head">
          <h2>🏠 {t('prepping.editHouseTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <small>{t('prepping.offlinePlanHint')}</small>
          <div className="prep-plan-fields two-col">
            <label className="event-field">
              <span>💧 {t('prepping.waterShutoffLabel')}</span>
              <input
                type="text"
                value={draft.waterShutoff}
                onChange={(e) => setField('waterShutoff', e.target.value)}
                placeholder={t('prepping.waterShutoffPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>⚡ {t('prepping.fuseBoxLabel')}</span>
              <input
                type="text"
                value={draft.fuseBox}
                onChange={(e) => setField('fuseBox', e.target.value)}
                placeholder={t('prepping.fuseBoxPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🔥 {t('prepping.gasShutoffLabel')}</span>
              <input
                type="text"
                value={draft.gasShutoff}
                onChange={(e) => setField('gasShutoff', e.target.value)}
                placeholder={t('prepping.gasShutoffPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🧯 {t('prepping.fireExtLabel')}</span>
              <input
                type="text"
                value={draft.fireExtinguisher}
                onChange={(e) => setField('fireExtinguisher', e.target.value)}
                placeholder={t('prepping.fireExtPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🩹 {t('prepping.firstAidLocLabel')}</span>
              <input
                type="text"
                value={draft.firstAidLocation}
                onChange={(e) => setField('firstAidLocation', e.target.value)}
                placeholder={t('prepping.firstAidLocPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🗂️ {t('prepping.docsLocLabel')}</span>
              <input
                type="text"
                value={draft.documentsLocation}
                onChange={(e) => setField('documentsLocation', e.target.value)}
                placeholder={t('prepping.docsLocPlaceholder')}
              />
            </label>
          </div>

          <h4 className="prep-modal-subhead">📍 {t('prepping.meetingAndRadioTitle')}</h4>
          <div className="prep-plan-fields">
            <label className="event-field">
              <span>{t('prepping.meetingNearLabel')}</span>
              <input
                type="text"
                value={draft.meetingPointNear}
                onChange={(e) => setField('meetingPointNear', e.target.value)}
                placeholder={t('prepping.meetingNearPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>{t('prepping.meetingFarLabel')}</span>
              <input
                type="text"
                value={draft.meetingPointFar}
                onChange={(e) => setField('meetingPointFar', e.target.value)}
                placeholder={t('prepping.meetingFarPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>📻 {t('prepping.radioStationLabel')}</span>
              <input
                type="text"
                value={draft.radioStation}
                onChange={(e) => setField('radioStation', e.target.value)}
                placeholder={t('prepping.radioStationPlaceholder')}
              />
            </label>
          </div>
        </div>
        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={() => onSave(draft)}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function RestockShoppingModal({
  items,
  onListIds,
  today,
  warnDays,
  onConfirm,
  onClose,
}: {
  items: PrepItem[];
  onListIds: ReadonlySet<string>;
  today: Date;
  warnDays: number;
  onConfirm: (entries: { item: PrepItem; qty: number }[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const item of items) init[item.id] = !onListIds.has(item.id);
    return init;
  });
  const [qtys, setQtys] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const item of items) init[item.id] = suggestedRestockQty(item);
    return init;
  });

  const chosen = items.filter((item) => selected[item.id]);

  return (
    <Modal onClose={onClose} label={t('prepping.shopGapsTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-restock-modal">
        <div className="event-editor-head">
          <div>
            <h2>🛒 {t('prepping.shopGapsTitle')}</h2>
            <p className="muted small" style={{ margin: '3px 0 0' }}>
              {t('prepping.shopGapsHint')}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          {items.length === 0 ? (
            <p className="muted">{t('prepping.stockAllFull')}</p>
          ) : (
            <div className="prep-restock-list">
              {items.map((item) => {
                const isSelected = Boolean(selected[item.id]);
                const onList = onListIds.has(item.id);
                const qty = qtys[item.id] ?? suggestedRestockQty(item);
                const exp = expiryStatusOf(item, today, warnDays);
                const color = item.color ?? PREP_CATEGORY_COLORS[item.category];
                return (
                  <div key={item.id} className={`prep-restock-row ${isSelected ? 'selected' : ''}`}>
                    <label className="prep-restock-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => setSelected((cur) => ({ ...cur, [item.id]: e.target.checked }))}
                      />
                      <span className="prep-restock-info">
                        <span className="prep-restock-name">
                          <PrepIcon category={item.category} color={color} size={20} />
                          <strong>{item.name}</strong>
                        </span>
                        <span className="prep-restock-meta muted small">
                          {item.quantity} / {item.target} {item.unit}
                          {(exp === 'expired' || exp === 'soon') &&
                            item.expiresAt &&
                            ` · ${expiryText(daysUntilExpiry(item.expiresAt, today))}`}
                          {onList && <span className="prep-onlist-tag">✓ {t('prepping.onShoppingList')}</span>}
                        </span>
                      </span>
                    </label>
                    <div className="prep-restock-qty">
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={t('prepping.decrease')}
                        disabled={qty <= 1}
                        onClick={() => setQtys((cur) => ({ ...cur, [item.id]: Math.max(1, (cur[item.id] ?? qty) - 1) }))}
                      >
                        −
                      </button>
                      <span className="prep-restock-val">{qty}</span>
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={t('prepping.increase')}
                        disabled={qty >= 99}
                        onClick={() => setQtys((cur) => ({ ...cur, [item.id]: Math.min(99, (cur[item.id] ?? qty) + 1) }))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="event-editor-foot">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={chosen.length === 0}
            onClick={() => onConfirm(chosen.map((item) => ({ item, qty: qtys[item.id] ?? suggestedRestockQty(item) })))}
          >
            {t('prepping.addSelectedToShopping', { n: chosen.length })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
