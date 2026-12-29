import { useEffect, useMemo, useRef, useState } from 'react';
import { BarcodeScanModal } from '../components/BarcodeScanModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs, WappToolbar } from '../components/ViewTabs';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useIsPhone, useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { useNinaAlerts } from '../lib/nina';
import { lookupOpenFoodFacts } from '../lib/openFoodFacts';
import { onPrepRequest, pendingPrepTarget } from '../lib/prepNav';
import {
  PREP_CATEGORY_COLORS,
  PREP_GROUP_ICON,
  PREP_GROUP_IDS,
  PREP_LOCATIONS,
  addPrepItemToShopping,
  applyBoughtRestock,
  computeReadiness,
  defaultPreppingFeature,
  defaultSlotIdForCategory,
  dismissBoughtRestock,
  enabledPreppingFeatures,
  evaluatePrepSlot,
  expiringItems,
  groupOfCategory,
  groupPrepItemsByLocation,
  isPrepItemOnShoppingList,
  itemsNeedingRestock,
  newPrepItem,
  removePrepItemFromShopping,
  suggestedRestockQty,
  usePrepping,
  waterNeedsReview,
  type PrepCategory,
  type PrepGroupId,
  type PrepItem,
  type PrepLocation,
  type PrepSlotEvaluation,
  type PrepSlotKind,
  type PreppingFeatureId,
} from '../lib/prepping';
import { getPrepGuideChecklist, getPrepScenarios, type PrepScenarioId } from '../lib/preppingCatalog';
import { playSound } from '../lib/sounds';
import { useHasShoppingSink, useShoppingSinkVersion } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { PrepSlotGrid, PrepSupplyCard, type PrepSlotDescriptor } from './PrepChecklistPanel';
import { PrepIcon, ScenarioIcon } from './PrepIcon';
import { PrepItemEditor, type PrepSlotOption } from './PrepItemEditor';
import { HouseLocationsDialog, RestockShoppingModal, ScenarioDialog } from './PreppingDialogs';
import './prepping.css';

type ChecklistViewMode = 'topics' | 'location' | 'attention';

const CUSTOM_SLOT_CATEGORIES: readonly PrepCategory[] = [
  'water',
  'food',
  'light',
  'radio',
  'power',
  'cooking',
  'tools',
  'firstAid',
  'hygiene',
  'documents',
  'grabBag',
];

const SLOT_KINDS: readonly PrepSlotKind[] = ['supply', 'gear', 'check'];

export function PreppingModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const phone = useIsPhone();
  const today = useToday();
  const { members } = useStore();
  const hasShopping = useHasShoppingSink(false);
  const shoppingVersion = useShoppingSinkVersion();
  const {
    state,
    settings,
    upsertItem,
    adjustQty,
    removeItem,
    toggleCheck,
    setSlotNote,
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
  const isAttentionTarget = target === 'low' || target === 'expiring';
  const initialTab: PreppingFeatureId | undefined = target
    ? isAttentionTarget || target === 'inventory' || target === 'checklist' || target === 'water'
      ? 'checklist'
      : 'dashboard'
    : undefined;

  const [tab, setSelectedTab] = useSessionTab<PreppingFeatureId>('prepping', defaultTab, enabledFeatures, initialTab);
  const initialViewMode: ChecklistViewMode | undefined = isAttentionTarget
    ? 'attention'
    : target === 'water' || target === 'inventory' || target === 'checklist'
      ? 'topics'
      : undefined;
  const [viewMode, setViewMode] = useSessionState<ChecklistViewMode>('prepping:viewMode', 'topics', initialViewMode);
  const [groupFilter, setGroupFilter] = useSessionState<'all' | PrepGroupId>(
    'prepping:groupFilter',
    'all',
    target === 'water' ? 'all' : undefined,
  );
  const [locationFilter, setLocationFilter] = useSessionState<'all' | PrepLocation>('prepping:locationFilter', 'all');
  const [activeSlotId, setActiveSlotId] = useSessionState<string | null>(
    'prepping:activeSlotId',
    null,
    target === 'water' ? 'chk-water-store' : undefined,
  );
  const scrollRef = useSessionScroll<HTMLDivElement>(`prepping:scroll:${tab}`);

  const [resetting, setResetting] = useState(false);
  const [openScenarioId, setOpenScenarioId] = useState<PrepScenarioId | null>(target === 'blackout' ? 'blackout' : null);

  useEffect(
    () =>
      onPrepRequest((next) => {
        if (next === 'blackout') {
          setSelectedTab('dashboard');
          setOpenScenarioId('blackout');
        } else if (next === 'dashboard') {
          setSelectedTab('dashboard');
        } else if (settings.features.checklist) {
          setSelectedTab('checklist');
          if (next === 'expiring' || next === 'low') {
            setViewMode('attention');
          } else if (next === 'water') {
            setViewMode('topics');
            setGroupFilter('all');
            setActiveSlotId('chk-water-store');
          } else {
            setViewMode('topics');
          }
        }
      }),
    [setActiveSlotId, setGroupFilter, setSelectedTab, setViewMode, settings.features.checklist],
  );

  const [editing, setEditing] = useState<{ item: PrepItem; isNew: boolean } | null>(null);
  const [editingHouse, setEditingHouse] = useState(false);

  const [addingSlot, setAddingSlot] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customCat, setCustomCat] = useState<PrepCategory>('tools');
  const [customKind, setCustomKind] = useState<PrepSlotKind>('supply');
  const [customTip, setCustomTip] = useState('');
  const [deletingCustom, setDeletingCustom] = useState<PrepSlotDescriptor | null>(null);

  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [restockOpen, setRestockOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanSlotId, setScanSlotId] = useState<string | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const {
    alerts: ninaAlerts,
    loading: ninaLoading,
    failed: ninaFailed,
    at: ninaAt,
  } = useNinaAlerts(Boolean(settings.ninaEnabled), settings.ninaArs, lang);

  const scenarios = useMemo(() => getPrepScenarios(lang), [lang]);
  const guideChecks = useMemo(() => getPrepGuideChecklist(lang), [lang]);
  const effectivePersons = settings.householdOverride > 0 ? settings.householdOverride : Math.max(1, members.length);

  const readiness = useMemo(() => computeReadiness(state, settings, members.length, today), [state, settings, members.length, today]);

  const allSlots = useMemo<PrepSlotDescriptor[]>(() => {
    const builtins: PrepSlotDescriptor[] = guideChecks.map((g) => ({
      id: g.id,
      title: g.title,
      tip: g.tip,
      category: g.category,
      kind: g.kind,
      isCustom: false,
    }));
    const customs: PrepSlotDescriptor[] = state.customChecklist.map((c) => ({
      id: c.id,
      title: c.title,
      tip: c.tip,
      category: c.category,
      kind: c.kind,
      isCustom: true,
    }));
    return [...builtins, ...customs];
  }, [guideChecks, state.customChecklist]);

  const slotById = useMemo(() => new Map(allSlots.map((s) => [s.id, s])), [allSlots]);

  const slotOptions = useMemo<PrepSlotOption[]>(
    () => allSlots.map((s) => ({ id: s.id, title: s.title, category: s.category })),
    [allSlots],
  );

  const itemsBySlot = useMemo(() => {
    const map = new Map<string, PrepItem[]>();
    const loc = locale();
    for (const item of state.items) {
      const targetSlotId = slotById.has(item.slotId) ? item.slotId : defaultSlotIdForCategory(item.category);
      const list = map.get(targetSlotId);
      if (list) list.push(item);
      else map.set(targetSlotId, [item]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, loc, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
    }
    return map;
  }, [state.items, slotById]);

  const checkedSet = useMemo(() => new Set(state.checkedIds), [state.checkedIds]);
  const customDoneSet = useMemo(() => new Set(state.customChecklist.filter((c) => c.done).map((c) => c.id)), [state.customChecklist]);

  const evalBySlot = useMemo(() => {
    const map = new Map<string, PrepSlotEvaluation>();
    for (const slot of allSlots) {
      const items = itemsBySlot.get(slot.id) ?? [];
      const manual = slot.isCustom ? customDoneSet.has(slot.id) : checkedSet.has(slot.id);
      map.set(slot.id, evaluatePrepSlot(slot, items, manual, readiness.waterTargetLitres, today, settings.expiryWarnDays));
    }
    return map;
  }, [allSlots, itemsBySlot, customDoneSet, checkedSet, readiness.waterTargetLitres, today, settings.expiryWarnDays]);

  const slotsByGroup = useMemo(() => {
    const map = new Map<PrepGroupId, PrepSlotDescriptor[]>();
    for (const gid of PREP_GROUP_IDS) map.set(gid, []);
    for (const slot of allSlots) {
      const gid = groupOfCategory(slot.category);
      map.get(gid)?.push(slot);
    }
    return map;
  }, [allSlots]);

  const locationGroups = useMemo(() => {
    const filtered = locationFilter === 'all' ? state.items : state.items.filter((i) => i.location === locationFilter);
    return groupPrepItemsByLocation(filtered, locale());
  }, [state.items, locationFilter]);

  const attentionItems = useMemo(() => {
    const exp = expiringItems(state.items, today, settings.expiryWarnDays);
    const expIds = new Set(exp.map((i) => i.id));
    const lowOnly = state.items
      .filter((i) => i.quantity < i.target && !expIds.has(i.id))
      .sort((a, b) => a.name.localeCompare(b.name, locale(), { sensitivity: 'base' }));
    return [...exp, ...lowOnly];
  }, [state.items, today, settings.expiryWarnDays]);

  const openSlots = useMemo(() => allSlots.filter((s) => !evalBySlot.get(s.id)?.ok), [allSlots, evalBySlot]);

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
      const targetSlot = scanSlotId ? slotById.get(scanSlotId) : undefined;
      const category = targetSlot?.category ?? product.prepCategory;
      const slotId = targetSlot?.id ?? defaultSlotIdForCategory(product.prepCategory);
      const draft = newPrepItem(category, slotId);
      setScanSlotId(null);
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

  const openScenario = useMemo(
    () => (openScenarioId ? (scenarios.find((s) => s.id === openScenarioId) ?? null) : null),
    [openScenarioId, scenarios],
  );

  const toastTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const showToast = (msg: string, undo?: () => void) => {
    const entry = { msg, undo };
    setToast(entry);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast((cur) => (cur === entry ? null : cur)), undo ? 5200 : 3200);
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

  const jumpToChecklist = (mode: ChecklistViewMode, slotId: string | null = null) => {
    if (!enabledFeatures.includes('checklist')) return;
    haptic('tap');
    setSelectedTab('checklist');
    setViewMode(mode);
    if (mode === 'topics') setGroupFilter('all');
    if (slotId !== null) setActiveSlotId(slotId);
  };

  const handleToggleSlot = (id: string) => {
    setActiveSlotId((cur) => (cur === id ? null : id));
  };

  const handleToggleManual = (slot: PrepSlotDescriptor) => {
    const nextDone = slot.isCustom ? toggleCustom(slot.id) : toggleCheck(slot.id);
    playSound(nextDone ? 'todoDone' : 'shopPop');
    haptic(nextDone ? 'match' : 'tap');
  };

  const handleAddItemForSlot = (slot: PrepSlotDescriptor) => {
    haptic('tap');
    const draft = newPrepItem(slot.category, slot.id);
    if (slot.id === 'chk-water-store') {
      draft.target = Math.max(12, readiness.waterTargetLitres);
      draft.unit = 'L';
    }
    setEditing({ item: draft, isNew: true });
  };

  const handleScanForSlot = (slot: PrepSlotDescriptor) => {
    haptic('tap');
    setScanSlotId(slot.id);
    setScanErr(null);
    setScanOpen(true);
  };

  const needsReview = state.items.some((i) => waterNeedsReview(i, today));
  const waterRatio = Math.min(1, readiness.waterLitres / Math.max(1, readiness.waterTargetLitres));
  const checklistRatio = readiness.checklistTotal > 0 ? Math.min(1, readiness.checklistDone / readiness.checklistTotal) : 0;
  const expiringCount = readiness.expiredCount + readiness.soonCount;
  const attentionItemCount = attentionItems.length;
  const emptyStock = state.items.length === 0;
  const incomplete = openSlots.length > 0 || waterRatio < 1;
  const attentionColor = attentionItemCount ? 'var(--danger)' : incomplete ? 'var(--accent)' : 'var(--ok)';
  const attentionRatio = emptyStock ? 0 : Math.max(0, 1 - attentionItemCount / state.items.length);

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

  const visibleGroups = groupFilter === 'all' ? PREP_GROUP_IDS : [groupFilter];

  const slotGridProps = {
    activeSlotId,
    itemsBySlot,
    evalBySlot,
    checkedSet,
    customDoneSet,
    slotNotes: state.slotNotes ?? {},
    effectivePersons,
    targetDays: settings.targetDays,
    waterTargetLitres: readiness.waterTargetLitres,
    today,
    warnDays: settings.expiryWarnDays,
    hasShopping,
    onListIds,
    onToggleSlot: handleToggleSlot,
    onToggleManual: handleToggleManual,
    onSetSlotNote: setSlotNote,
    onAddItem: handleAddItemForSlot,
    onScanForSlot: handleScanForSlot,
    onEditItem: (item: PrepItem) => setEditing({ item, isNew: false }),
    onAdjustQty: adjustQty,
    onToggleShopping: toggleItemShopping,
    onDeleteCustom: (slot: PrepSlotDescriptor) => setDeletingCustom(slot),
  };

  return (
    <>
      <ModuleHeader title={phone ? t('nav.prepping') : t('titles.prepping')} onSettings={onSettings} />
      <div className="prep-mod">
        <WappToolbar
          tabs={enabledFeatures.map((id) => ({ id, label: t(`prepping.tabs.${id}`) }))}
          value={tab}
          ariaLabel={t('titles.prepping')}
          onChange={setSelectedTab}
          secondary={
            tab === 'checklist' ? (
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
                    setScanSlotId(null);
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
            tab === 'checklist'
              ? {
                  label: t('prepping.addCustomSlotBtn'),
                  icon: 'wappPlus',
                  onClick: () => {
                    haptic('tap');
                    setCustomTitle('');
                    setCustomCat('tools');
                    setCustomKind('supply');
                    setCustomTip('');
                    setAddingSlot(true);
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

        <div key={tab} ref={scrollRef} className="prep-scroll">
          {/* ===================== TAB 1: EMERGENCY DASHBOARD ===================== */}
          {tab === 'dashboard' && (
            <>
              {boughtBanner}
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

              <section className="prep-kpi-row" aria-label={t('prepping.cockpitLabel')}>
                <button
                  type="button"
                  className="prep-band prep-kpi-card"
                  disabled={!enabledFeatures.includes('checklist')}
                  onClick={() => jumpToChecklist('topics', 'chk-water-store')}
                >
                  <div className="prep-kpi-main">
                    <span className="prep-kpi-orb" aria-hidden>
                      <PrepIcon category="water" size={30} />
                    </span>
                    <div className="prep-kpi-body">
                      <div className="prep-kpi-head">
                        <span className="prep-kpi-title">{t('prepping.waterReserve')}</span>
                        {enabledFeatures.includes('checklist') && (
                          <span className="prep-kpi-chev" aria-hidden>
                            ›
                          </span>
                        )}
                      </div>
                      <strong className="prep-kpi-val">
                        {readiness.waterLitres} / {readiness.waterTargetLitres} L
                      </strong>
                      <span className="prep-kpi-sub">
                        {t('prepping.waterDaysHint', { days: readiness.waterDays.toLocaleString(locale()) })}
                      </span>
                      {needsReview && <span className="prep-kpi-warn">{t('prepping.reviewWater')}</span>}
                    </div>
                  </div>
                  <div className="prep-meter thin" aria-hidden>
                    <i style={{ width: `${Math.round(waterRatio * 100)}%`, background: 'var(--accent)' }} />
                  </div>
                </button>

                <button
                  type="button"
                  className="prep-band prep-kpi-card"
                  disabled={!enabledFeatures.includes('checklist')}
                  onClick={() => jumpToChecklist('topics')}
                >
                  <div className="prep-kpi-main">
                    <span className="prep-kpi-orb" aria-hidden>
                      <PrepIcon category="documents" size={30} />
                    </span>
                    <div className="prep-kpi-body">
                      <div className="prep-kpi-head">
                        <span className="prep-kpi-title">{t('prepping.checklistKpi')}</span>
                        {enabledFeatures.includes('checklist') && (
                          <span className="prep-kpi-chev" aria-hidden>
                            ›
                          </span>
                        )}
                      </div>
                      <strong className="prep-kpi-val">
                        {readiness.checklistDone} / {readiness.checklistTotal}
                      </strong>
                      <span className="prep-kpi-sub">
                        {t('prepping.checklistDoneHint', { done: readiness.checklistDone, total: readiness.checklistTotal })}
                      </span>
                    </div>
                  </div>
                  <div className="prep-meter thin" aria-hidden>
                    <i style={{ width: `${Math.round(checklistRatio * 100)}%`, background: 'var(--accent)' }} />
                  </div>
                </button>

                <button
                  type="button"
                  className="prep-band prep-kpi-card"
                  disabled={!emptyStock && !enabledFeatures.includes('checklist')}
                  onClick={() =>
                    emptyStock
                      ? setEditing({ item: newPrepItem('food', defaultSlotIdForCategory('food')), isNew: true })
                      : jumpToChecklist('attention')
                  }
                >
                  <div className="prep-kpi-main">
                    <span className="prep-kpi-orb" aria-hidden>
                      <PrepIcon category="food" size={30} />
                    </span>
                    <div className="prep-kpi-body">
                      <div className="prep-kpi-head">
                        <span className="prep-kpi-title">{t('prepping.attentionKpi')}</span>
                        {enabledFeatures.includes('checklist') && (
                          <span className="prep-kpi-chev" aria-hidden>
                            ›
                          </span>
                        )}
                      </div>
                      <strong className={emptyStock ? 'prep-start-stock' : 'prep-kpi-val'}>
                        {emptyStock ? t('prepping.startStock') : attentionItemCount}
                      </strong>
                      <span className="prep-kpi-sub">
                        {attentionItemCount > 0
                          ? t('prepping.attentionKpiDetail', { expiring: expiringCount, low: readiness.lowCount })
                          : emptyStock
                            ? t('prepping.emptyStock')
                            : incomplete
                              ? t('prepping.incompleteStock')
                              : t('prepping.attentionKpiTracked', { n: state.items.length })}
                      </span>
                    </div>
                  </div>
                  {!emptyStock && (
                    <div className="prep-meter thin" aria-hidden>
                      <i style={{ width: `${Math.round(attentionRatio * 100)}%`, background: attentionColor }} />
                    </div>
                  )}
                </button>
              </section>

              <div className="prep-overview-cols">
                <section className="prep-band prep-incident-col" aria-label={t('prepping.scenariosSectionTitle')}>
                  <header className="prep-band-head">
                    <h3>{t('prepping.scenariosSectionTitle')}</h3>
                  </header>

                  <div className="prep-subsec">
                    <h4 className="prep-subhead">{t('prepping.emergencyNumbersTitle')}</h4>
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
                  </div>

                  <div className="prep-subsec prep-subsec-grow">
                    <h4 className="prep-subhead">{t('prepping.incidentsSectionTitle')}</h4>
                    <div className="prep-sc-grid">
                      {scenarios.map((sc) => {
                        const count = sc.immediateSteps.filter((_, i) => state.scenarioChecked.includes(`${sc.id}:${i}`)).length;
                        return (
                          <button key={sc.id} type="button" className="prep-sc-card" onClick={() => setOpenScenarioId(sc.id)}>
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
                  </div>
                </section>

                <section className="prep-band prep-house-section" aria-label={t('prepping.houseSectionTitle')}>
                  <header className="prep-band-head">
                    <h3>🏠 {t('prepping.houseSectionTitle')}</h3>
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
            </>
          )}

          {/* ===================== TAB 2: UNIFIED CHECKLIST ===================== */}
          {tab === 'checklist' && (
            <div className="prep-check-wrap">
              {boughtBanner}

              <div className="prep-check-topbar">
                <div className="prep-check-summary">
                  <div className="prep-check-summary-head">
                    <strong>
                      {t('prepping.checklistProgress', {
                        done: readiness.checklistDone,
                        total: readiness.checklistTotal,
                      })}
                    </strong>
                    <span className="muted small">{Math.round(checklistRatio * 100)}%</span>
                  </div>
                  <div className="prep-meter thin" aria-hidden>
                    <i style={{ width: `${Math.round(checklistRatio * 100)}%`, background: 'var(--accent)' }} />
                  </div>
                </div>

                <ViewTabs<ChecklistViewMode>
                  ariaLabel={t('prepping.tabs.checklist')}
                  value={viewMode}
                  onChange={(mode) => {
                    haptic('tap');
                    setViewMode(mode);
                  }}
                  options={[
                    { id: 'topics', label: t('prepping.checklistViews.topics') },
                    { id: 'location', label: t('prepping.checklistViews.location') },
                    {
                      id: 'attention',
                      label:
                        attentionItemCount > 0
                          ? `${t('prepping.checklistViews.attention')} (${attentionItemCount})`
                          : t('prepping.checklistViews.attention'),
                    },
                  ]}
                />
              </div>

              {/* --- Mode 1: BBK Topics (G5) --- */}
              {viewMode === 'topics' && (
                <>
                  <div className="chip-row prep-filter-bar" role="group" aria-label={t('prepping.checklistViews.topics')}>
                    <button
                      type="button"
                      className={`chip small ${groupFilter === 'all' ? 'on' : ''}`}
                      onClick={() => setGroupFilter('all')}
                    >
                      {t('common.all')} ({allSlots.length})
                    </button>
                    {PREP_GROUP_IDS.map((gid) => {
                      const list = slotsByGroup.get(gid) ?? [];
                      const done = list.filter((s) => evalBySlot.get(s.id)?.ok).length;
                      return (
                        <button
                          key={gid}
                          type="button"
                          className={`chip small ${groupFilter === gid ? 'on' : ''}`}
                          onClick={() => setGroupFilter(gid)}
                        >
                          {t(`prepping.groups.${gid}`)} ({done}/{list.length})
                        </button>
                      );
                    })}
                  </div>

                  <div className="prep-inv-sections">
                    {visibleGroups.map((gid) => {
                      const groupSlots = slotsByGroup.get(gid) ?? [];
                      if (groupSlots.length === 0) return null;
                      const doneCount = groupSlots.filter((s) => evalBySlot.get(s.id)?.ok).length;
                      const iconCat = PREP_GROUP_ICON[gid];
                      return (
                        <section key={gid} className="prep-cat-sec">
                          <h3 className="prep-cat-head">
                            <PrepIcon category={iconCat} color={PREP_CATEGORY_COLORS[iconCat]} size={20} />
                            <span>{t(`prepping.groups.${gid}`)}</span>
                            <span className={`prep-cat-count ${doneCount === groupSlots.length ? 'ok' : ''}`}>
                              {doneCount}/{groupSlots.length}
                            </span>
                          </h3>
                          <PrepSlotGrid slots={groupSlots} {...slotGridProps} />
                        </section>
                      );
                    })}
                  </div>
                </>
              )}

              {/* --- Mode 2: By Storage Room --- */}
              {viewMode === 'location' && (
                <>
                  <div className="chip-row prep-filter-bar" role="group" aria-label={t('prepping.checklistViews.location')}>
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

                  {state.items.length === 0 ? (
                    <div className="prep-empty">
                      <div className="prep-empty-icons" aria-hidden>
                        <PrepIcon category="water" size={44} />
                        <PrepIcon category="food" size={44} />
                        <PrepIcon category="firstAid" size={44} />
                      </div>
                      <h3>{t('prepping.locationEmptyTitle')}</h3>
                      <p className="muted">{t('prepping.locationEmptyHint')}</p>
                      <div className="prep-empty-actions">
                        <button type="button" className="btn primary" onClick={() => setViewMode('topics')}>
                          {t('prepping.openChecklistBtn')}
                        </button>
                      </div>
                    </div>
                  ) : locationGroups.length === 0 ? (
                    <p className="muted prep-none">{t('prepping.noMatchingItems')}</p>
                  ) : (
                    <div className="prep-inv-sections">
                      {locationGroups.map((group) => (
                        <section key={group.location} className="prep-cat-sec">
                          <h3 className="prep-cat-head">
                            <span aria-hidden>📍</span>
                            <span>{t(`prepping.locations.${group.location}`)}</span>
                            <span className="prep-cat-count">{group.items.length}</span>
                          </h3>
                          <div className="prep-inv-grid">
                            {group.items.map((item) => (
                              <PrepSupplyCard
                                key={item.id}
                                item={item}
                                today={today}
                                warnDays={settings.expiryWarnDays}
                                hasShopping={hasShopping}
                                onList={onListIds.has(item.id)}
                                slotLabel={slotById.get(item.slotId)?.title}
                                hideLocation
                                onAdjustQty={adjustQty}
                                onToggleShopping={toggleItemShopping}
                                onEdit={(it) => setEditing({ item: it, isNew: false })}
                              />
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* --- Mode 3: Needs Attention --- */}
              {viewMode === 'attention' && (
                <>
                  {attentionItems.length === 0 && openSlots.length === 0 ? (
                    <div className="prep-empty">
                      <span className="prep-allgood-badge" aria-hidden>
                        ✓
                      </span>
                      <h3>
                        {emptyStock
                          ? t('prepping.emptyStock')
                          : incomplete
                            ? t('prepping.incompleteStock')
                            : t('prepping.attentionAllGoodTitle')}
                      </h3>
                      {!emptyStock && !incomplete && <p className="muted">{t('prepping.attentionAllGoodHint')}</p>}
                    </div>
                  ) : (
                    <div className="prep-inv-sections">
                      {attentionItems.length > 0 && (
                        <section className="prep-cat-sec">
                          <h3 className="prep-cat-head">
                            <span aria-hidden>⏳</span>
                            <span>{t('prepping.attentionItemsTitle')}</span>
                            <span className="prep-cat-count">{attentionItems.length}</span>
                          </h3>
                          <div className="prep-inv-grid">
                            {attentionItems.map((item) => (
                              <PrepSupplyCard
                                key={item.id}
                                item={item}
                                today={today}
                                warnDays={settings.expiryWarnDays}
                                hasShopping={hasShopping}
                                onList={onListIds.has(item.id)}
                                slotLabel={slotById.get(item.slotId)?.title}
                                onAdjustQty={adjustQty}
                                onToggleShopping={toggleItemShopping}
                                onEdit={(it) => setEditing({ item: it, isNew: false })}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                      {openSlots.length > 0 && (
                        <section className="prep-cat-sec">
                          <h3 className="prep-cat-head">
                            <span aria-hidden>☑️</span>
                            <span>{t('prepping.attentionSlotsTitle')}</span>
                            <span className="prep-cat-count">{openSlots.length}</span>
                          </h3>
                          <PrepSlotGrid slots={openSlots} {...slotGridProps} />
                        </section>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* ===================== MODALS ===================== */}
        {addingSlot && (
          <Modal label={t('prepping.addCheckTitle')} onClose={() => setAddingSlot(false)}>
            <form
              className="modal event-editor prep-modal-sheet prep-check-modal"
              onSubmit={(e) => {
                e.preventDefault();
                if (!customTitle.trim()) return;
                const createdId = addCustom(customTitle, customCat, customKind, customTip);
                setCustomTitle('');
                setCustomTip('');
                setAddingSlot(false);
                if (createdId) {
                  setViewMode('topics');
                  setGroupFilter('all');
                  setActiveSlotId(createdId);
                }
                playSound('eventSaved');
                haptic('tap');
              }}
            >
              <div className="event-editor-head">
                <h2>{t('prepping.addCheckTitle')}</h2>
                <button type="button" className="icon-btn" onClick={() => setAddingSlot(false)} aria-label={t('common.close')}>
                  ✕
                </button>
              </div>
              <div className="event-editor-body prep-check-modal-body">
                <label className="field">
                  <span>{t('prepping.addCheckTitleLabel')}</span>
                  <input
                    type="text"
                    autoFocus
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder={t('prepping.addCheckPlaceholder')}
                  />
                </label>

                <div className="field">
                  <span>{t('prepping.categoryLabel')}</span>
                  <div className="chip-row" role="radiogroup" aria-label={t('prepping.categoryLabel')}>
                    {CUSTOM_SLOT_CATEGORIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={customCat === c}
                        className={`chip small ${customCat === c ? 'on' : ''}`}
                        onClick={() => setCustomCat(c)}
                      >
                        {t(`prepping.categories.${c}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span>{t('prepping.addCustomSlotKindLabel')}</span>
                  <div className="chip-row" role="radiogroup" aria-label={t('prepping.addCustomSlotKindLabel')}>
                    {SLOT_KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={customKind === k}
                        className={`chip small ${customKind === k ? 'on' : ''}`}
                        onClick={() => setCustomKind(k)}
                      >
                        {t(`prepping.slotKinds.${k}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field">
                  <span>{t('prepping.addCustomSlotTipLabel')}</span>
                  <input
                    type="text"
                    value={customTip}
                    onChange={(e) => setCustomTip(e.target.value)}
                    placeholder={t('prepping.addCustomSlotTipPlaceholder')}
                  />
                </label>
              </div>
              <div className="event-editor-foot">
                <button type="button" className="btn" onClick={() => setAddingSlot(false)}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn primary" disabled={!customTitle.trim()}>
                  {t('common.add')}
                </button>
              </div>
            </form>
          </Modal>
        )}

        {deletingCustom && (
          <ConfirmDialog
            title={t('prepping.deleteCustomSlotTitle')}
            confirmLabel={t('common.delete')}
            onClose={() => setDeletingCustom(null)}
            onConfirm={() => {
              const id = deletingCustom.id;
              removeCustom(id);
              if (activeSlotId === id) setActiveSlotId(null);
              setDeletingCustom(null);
              playSound('shopPop');
              haptic('tap');
            }}
          >
            <p>
              {(itemsBySlot.get(deletingCustom.id)?.length ?? 0) > 0
                ? t('prepping.deleteCustomSlotConfirm', {
                    title: deletingCustom.title,
                    n: itemsBySlot.get(deletingCustom.id)?.length ?? 0,
                  })
                : t('prepping.deleteCustomSlotConfirmSimple', { title: deletingCustom.title })}
            </p>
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
              setScanSlotId(null);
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
            slotOptions={slotOptions}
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
