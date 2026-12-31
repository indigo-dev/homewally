import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarcodeScanModal } from '../components/BarcodeScanModal';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useIsPhone, useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { useNinaAlerts } from '../lib/nina';
import { lookupOpenFoodFacts } from '../lib/openFoodFacts';
import { nextPrepStep, prepOutlook, type PrepAreaSlot } from '../lib/prepAreas';
import { onPrepRequest, pendingPrepTarget, type PrepTarget } from '../lib/prepNav';
import {
  addPrepItemToShopping,
  applyBoughtRestock,
  defaultPreppingFeature,
  defaultSlotIdForCategory,
  dismissBoughtRestock,
  enabledPreppingFeatures,
  expiringItems,
  isPrepItemOnShoppingList,
  itemsNeedingRestock,
  markPrepDrill,
  newPrepItem,
  removePrepItemFromShopping,
  suggestedRestockQty,
  usePrepping,
  type PrepItem,
  type PreppingFeatureId,
} from '../lib/prepping';
import {
  getPrepGuideChecklist,
  getPrepScenarios,
  PREP_AREA_CATEGORIES,
  type PrepAreaId,
  type PrepScenarioId,
} from '../lib/preppingCatalog';
import { playSound } from '../lib/sounds';
import { useHasShoppingSink, useShoppingSinkVersion } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { DrillQuestion } from './drill';
import { DrillDialog } from './DrillDialog';
import { EmergencyView } from './EmergencyView';
import { PrepItemEditor, type PrepSlotOption } from './PrepItemEditor';
import { HouseLocationsDialog, RestockShoppingModal } from './PreppingDialogs';
import { AreaDialog, PlacesDialog, type ItemActions } from './StockDialogs';
import { StockView } from './StockView';
import './prepping.css';

type Panel = { kind: 'area'; area: PrepAreaId } | { kind: 'places' | 'drill' | 'house' | 'restock' };
interface Toast {
  msg: string;
  action?: { label: string; run: () => void };
}

const tabOf = (target: PrepTarget | undefined): PreppingFeatureId | undefined =>
  target && (target === 'emergency' || target === 'blackout' ? 'emergency' : target === 'drill' ? undefined : 'stock');
const panelOf = (target: PrepTarget | undefined): Panel | null =>
  target === 'water' ? { kind: 'area', area: 'water' } : target === 'places' || target === 'drill' ? { kind: target } : null;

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

  const features = useMemo(() => enabledPreppingFeatures(settings), [settings]);
  const stockOn = features.includes('stock');
  const [target] = useState(pendingPrepTarget);
  const [tab, setTab] = useSessionTab<PreppingFeatureId>('prepping', defaultPreppingFeature(settings), features, tabOf(target));
  const [event, setEvent] = useSessionState<PrepScenarioId>('prepping:event', 'blackout', target === 'blackout' ? 'blackout' : undefined);
  const scrollRef = useSessionScroll<HTMLDivElement>(`prepping:scroll:${tab}`);
  // One dialog at a time: the editor and the scanner take the place of the panel and give it back.
  const [panel, setPanel] = useState<Panel | null>(() => (target === 'drill' || stockOn ? panelOf(target) : null));
  const [editing, setEditing] = useState<{ item: PrepItem; isNew: boolean } | null>(null);
  const [scan, setScan] = useState<{ slot: PrepAreaSlot; busy?: boolean; error?: string } | null>(null);
  const [sheet, setSheet] = useState<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const open = useCallback(
    (next: PrepTarget) => {
      const nextTab = tabOf(next);
      if (nextTab === 'stock' && !stockOn) return;
      if (nextTab) setTab(nextTab);
      if (next === 'blackout') setEvent('blackout');
      setEditing(null);
      setScan(null);
      setPanel(panelOf(next));
    },
    [setEvent, setTab, stockOn],
  );
  useEffect(() => onPrepRequest(open), [open]);

  const nina = useNinaAlerts(Boolean(settings.ninaEnabled), settings.ninaArs, lang);
  const scenarios = useMemo(() => getPrepScenarios(lang), [lang]);
  const titles = useMemo(() => new Map(getPrepGuideChecklist(lang).map((g) => [g.id, { title: g.title, tip: g.tip }])), [lang]);
  const outlook = useMemo(() => prepOutlook(state, settings, members.length, today), [state, settings, members.length, today]);
  const slots = useMemo(() => outlook.areas.flatMap((a) => a.slots), [outlook]);
  const slotOptions = useMemo<PrepSlotOption[]>(
    () => slots.map((s) => ({ id: s.id, title: s.title ?? titles.get(s.id)?.title ?? '', category: s.category })),
    [slots, titles],
  );
  const expiring = useMemo(() => expiringItems(state.items, today, settings.expiryWarnDays), [state.items, today, settings.expiryWarnDays]);
  const gaps = useMemo(
    () => itemsNeedingRestock(state.items, today, settings.expiryWarnDays, locale()),
    [state.items, today, settings.expiryWarnDays],
  );
  const bought = useMemo(
    () =>
      state.items.flatMap((item) => {
        const link = state.shoppingLinks?.[item.id];
        return link?.boughtAt === undefined ? [] : [{ item, qty: link.boughtQty ?? link.qty }];
      }),
    [state.items, state.shoppingLinks],
  );
  const onListIds = useMemo(() => {
    void shoppingVersion;
    return hasShopping ? new Set(state.items.filter((i) => isPrepItemOnShoppingList(i, state)).map((i) => i.id)) : null;
  }, [hasShopping, shoppingVersion, state]);

  const showToast = (msg: string, action?: Toast['action']) => {
    const entry = { msg, action };
    setToast(entry);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast((cur) => (cur === entry ? null : cur)), action ? 6000 : 3200);
  };
  const undo = (run: () => void) => ({ label: t('common.undo'), run });

  const shop = (item: PrepItem, qty = suggestedRestockQty(item)) => {
    haptic('tap');
    if (onListIds?.has(item.id)) {
      const before = state.shoppingLinks?.[item.id]?.qty ?? qty;
      if (!removePrepItemFromShopping(item, state)) return;
      playSound('shopPop');
      showToast(
        t('prepping.removedFromShopping', { name: item.name }),
        undo(() => addPrepItemToShopping(item, before)),
      );
    } else if (addPrepItemToShopping(item, qty)) {
      playSound('eventSaved');
      showToast(
        t('prepping.addedToShopping', { name: item.name }),
        undo(() => removePrepItemFromShopping(item)),
      );
    }
  };
  const takeOver = (entries: typeof bought) => {
    const done = entries.filter(({ item, qty }) => applyBoughtRestock(item.id, qty));
    if (!done.length) return;
    playSound('todoDone');
    haptic('match');
    const [{ item, qty }] = done;
    if (done.length > 1) return showToast(t('prepping.restockAppliedAll', { n: done.length }));
    // The new packs have a new date. Asking right here is the only moment somebody has them in their hands.
    showToast(
      t('prepping.restockApplied', { name: item.name, n: qty, unit: item.unit }),
      item.expiresAt
        ? {
            label: t('prepping.newDate'),
            run: () => setEditing({ item: { ...item, quantity: Math.round((item.quantity + qty) * 10) / 10 }, isNew: false }),
          }
        : undefined,
    );
  };

  const draftFor = (slot: Pick<PrepAreaSlot, 'id' | 'category'>): PrepItem => {
    const draft = newPrepItem(slot.category, slot.id);
    return slot.id === 'chk-water-store' ? { ...draft, unit: 'L', target: outlook.persons * 2 * outlook.targetDays } : draft;
  };
  const add = (slot: Pick<PrepAreaSlot, 'id' | 'category'>) => {
    haptic('tap');
    setEditing({ item: draftFor(slot), isNew: true });
  };

  const step = nextPrepStep(outlook);
  const waterItem = step?.litres
    ? state.items.find((i) => i.slotId === 'chk-water-store' && i.category === 'water' && i.unit.trim().toLowerCase() === 'l')
    : undefined;
  const takeStep = () => {
    if (!step) return;
    if (waterItem && hasShopping) shop(waterItem, step.litres);
    else setPanel({ kind: 'area', area: step.area });
  };

  const lookup = async (code: string) => {
    if (!scan || scan.busy) return;
    const { slot } = scan;
    setScan({ slot, busy: true });
    try {
      const product = await lookupOpenFoodFacts(code, lang);
      if (!product) return setScan((cur) => cur && { slot, error: t('prepping.barcodeNotFound') });
      haptic('tap');
      setScan(null);
      setEditing({
        item: {
          ...draftFor(slot),
          name: product.brand ? `${product.brand} ${product.name}` : product.name,
          unit: product.prepUnit,
          notes: [product.quantityText, `EAN ${product.barcode}`].filter(Boolean).join(' · '),
        },
        isNew: true,
      });
    } catch {
      setScan((cur) => cur && { slot, error: t('prepping.barcodeError') });
    }
  };

  const fix = (q: DrillQuestion) => {
    if (q.kind === 'spot') return setPanel({ kind: 'house' });
    if (q.kind !== 'place') return;
    const slot = slots.find((s) => s.id === q.slot);
    const area = outlook.areas.find((a) => a.slots.some((s) => s.id === q.slot));
    if (slot?.items.length) {
      setPanel(null);
      setEditing({ item: slot.items[0], isNew: false });
    } else if (area) setPanel({ kind: 'area', area: area.id });
  };

  const actions: ItemActions = {
    today,
    warnDays: settings.expiryWarnDays,
    onListIds,
    onAdjust: (item, delta) => {
      adjustQty(item.id, delta);
      haptic('tap');
    },
    onShop: (item) => shop(item),
    onEdit: (item) => setEditing({ item, isNew: false }),
  };
  const openArea = panel?.kind === 'area' ? outlook.areas.find((a) => a.id === panel.area) : undefined;
  const free = !editing && !scan;
  const close = () => setPanel(null);

  return (
    <>
      <ModuleHeader title={phone ? t('nav.prepping') : t('titles.prepping')} onSettings={onSettings} />
      <div className="prep-mod">
        <WappToolbar
          tabs={features.map((id) => ({ id, label: t(`prepping.tabs.${id}`) }))}
          value={tab}
          ariaLabel={t('titles.prepping')}
          onChange={setTab}
          secondary={
            <>
              {tab === 'stock' && (
                <button type="button" className="btn" onClick={() => setPanel({ kind: 'places' })}>
                  {t('prepping.placesTitle')}
                </button>
              )}
              <button type="button" className="btn" onClick={() => setPanel({ kind: 'drill' })}>
                {t('prepping.drill.title')}
              </button>
              {tab === 'stock' && hasShopping && gaps.length > 0 && (
                <button type="button" className="btn" onClick={() => setPanel({ kind: 'restock' })}>
                  {t('prepping.shopGapsBtn')} ({gaps.length})
                </button>
              )}
            </>
          }
          primary={
            tab === 'stock'
              ? {
                  label: t('prepping.addStock'),
                  icon: 'wappPlus',
                  onClick: () => add({ id: defaultSlotIdForCategory('food'), category: 'food' }),
                }
              : null
          }
        />

        {toast && (
          <OverlayToast
            portalTarget={sheet}
            onClose={() => setToast(null)}
            action={
              toast.action && (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setToast(null);
                    toast.action?.run();
                  }}
                >
                  {toast.action.label}
                </button>
              )
            }
          >
            {toast.msg}
          </OverlayToast>
        )}

        <div key={tab} ref={scrollRef} className="prep-scroll">
          {settings.ninaEnabled && (tab === 'emergency' || nina.alerts.length > 0) && (
            <section className={`prep-nina ${nina.alerts.length ? 'warn' : ''}`} role="status">
              <strong>
                {t('prepping.ninaSectionTitle')} · {settings.ninaRegionName || settings.ninaArs}
              </strong>
              {nina.alerts.map((a) => (
                <strong key={a.id}>
                  {a.title} · {a.provider}
                </strong>
              ))}
              {nina.loading ? (
                <span>{t('prepping.loading')}</span>
              ) : nina.failed ? (
                <span>{nina.at ? t('prepping.stale') : t('prepping.ninaOffline')}</span>
              ) : (
                !nina.alerts.length && <span>{t('prepping.ninaNoAlerts')}</span>
              )}
              {nina.at && (
                <small>
                  {t('prepping.asOf')} {fmt(new Date(nina.at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </small>
              )}
            </section>
          )}

          {tab === 'stock' && bought.length > 0 && (
            <section className="prep-bought-banner" aria-label={t('prepping.boughtBannerTitle')}>
              <div className="prep-bought-head">
                <strong>{t('prepping.boughtBannerTitle')}</strong>
                {bought.length > 1 && (
                  <button type="button" className="btn primary small" onClick={() => takeOver(bought)}>
                    {t('prepping.restockAllBtn')}
                  </button>
                )}
              </div>
              <div className="prep-bought-list">
                {bought.map((entry) => (
                  <div key={entry.item.id} className="prep-bought-row">
                    <div className="prep-bought-info">
                      <strong>{entry.item.name}</strong>
                      <span className="muted small">
                        {entry.item.quantity} → {Math.round((entry.item.quantity + entry.qty) * 10) / 10} / {entry.item.target}{' '}
                        {entry.item.unit}
                      </span>
                    </div>
                    <div className="prep-bought-actions">
                      <button type="button" className="btn primary small" onClick={() => takeOver([entry])}>
                        {t('prepping.applyRestockBtn', { n: entry.qty })}
                      </button>
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={`${entry.item.name}: ${t('prepping.boughtDismiss')}`}
                        onClick={() => dismissBoughtRestock(entry.item.id)}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'stock' ? (
            <StockView
              outlook={outlook}
              expiring={expiring}
              today={today}
              stepDone={Boolean(waterItem && onListIds?.has(waterItem.id))}
              onArea={(area) => {
                haptic('tap');
                setPanel({ kind: 'area', area });
              }}
              onStep={takeStep}
              onItem={(item) => setEditing({ item, isNew: false })}
              onAllExpiring={() => setPanel({ kind: 'places' })}
            />
          ) : (
            <EmergencyView
              scenarios={scenarios}
              selected={event}
              state={state}
              phone={phone}
              onSelect={(id) => {
                haptic('tap');
                setEvent(id);
              }}
              onStep={(key) => {
                playSound(toggleScenario(key) ? 'todoDone' : 'shopPop');
                haptic('tap');
              }}
              onReset={resetScenario}
              onEditSpots={() => setPanel({ kind: 'house' })}
            />
          )}
        </div>

        {free && openArea && (
          <AreaDialog
            sheetRef={setSheet}
            area={openArea}
            outlook={outlook}
            titles={titles}
            notes={state.slotNotes ?? {}}
            actions={actions}
            onTick={(slot) => {
              const done = slot.custom ? toggleCustom(slot.id) : toggleCheck(slot.id);
              playSound(done ? 'todoDone' : 'shopPop');
              haptic(done ? 'match' : 'tap');
            }}
            onAdd={add}
            onScan={(slot) => setScan({ slot })}
            onNote={setSlotNote}
            onAddCustom={(title) => {
              addCustom(title, PREP_AREA_CATEGORIES[openArea.id][0]);
              haptic('tap');
            }}
            onRemoveCustom={(id) => {
              removeCustom(id);
              playSound('shopPop');
            }}
            onClose={close}
          />
        )}
        {free && panel?.kind === 'places' && (
          <PlacesDialog
            sheetRef={setSheet}
            state={state}
            outlook={outlook}
            titles={titles}
            expiring={expiring}
            actions={actions}
            onClose={close}
          />
        )}
        {panel?.kind === 'drill' && <DrillDialog state={state} onFinish={() => markPrepDrill(today)} onFix={fix} onClose={close} />}
        {panel?.kind === 'house' && (
          <HouseLocationsDialog
            plan={state.plan}
            onSave={(patch) => {
              updatePlan(patch);
              playSound('eventSaved');
              haptic('tap');
              close();
            }}
            onClose={close}
          />
        )}
        {panel?.kind === 'restock' && hasShopping && (
          <RestockShoppingModal
            items={gaps}
            onListIds={onListIds ?? new Set()}
            today={today}
            warnDays={settings.expiryWarnDays}
            onConfirm={(entries) => {
              const added = entries.filter(({ item, qty }) => addPrepItemToShopping(item, qty)).map(({ item }) => item);
              close();
              if (!added.length) return;
              playSound('eventSaved');
              haptic('tap');
              showToast(
                t('prepping.addedBatchToShopping', { n: added.length }),
                undo(() => added.forEach((item) => removePrepItemFromShopping(item))),
              );
            }}
            onClose={close}
          />
        )}
        {scan && (
          <BarcodeScanModal
            mode="barcode"
            title={t('prepping.scanBarcodeTitle')}
            hint={t('prepping.scanBarcodeHint')}
            manualLabel={t('prepping.barcodeInputLabel')}
            manualPlaceholder="4001724819806"
            confirmLabel={t('prepping.barcodeLookupBtn')}
            busy={Boolean(scan.busy)}
            error={scan.error ?? null}
            onDetected={(code) => void lookup(code)}
            onClose={() => setScan(null)}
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
