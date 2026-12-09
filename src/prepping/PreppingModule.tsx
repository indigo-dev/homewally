import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import {
  PREP_CATEGORIES,
  PREP_CATEGORY_COLORS,
  PREP_LOCATIONS,
  addStarterSupplyKit,
  computeReadiness,
  daysUntilExpiry,
  expiryStatusOf,
  newPrepItem,
  parseYmd,
  prepShoppingItemId,
  usePrepping,
  type PrepCategory,
  type PrepContact,
  type PrepItem,
  type PrepLocation,
} from '../lib/prepping';
import { BUILTIN_PREP_CHECKLIST_COUNT, getPrepGuideChecklist, getPrepScenarios, type PrepScenarioId } from '../lib/preppingCatalog';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { PrepIcon, ScenarioIcon } from './PrepIcon';
import { PrepItemEditor } from './PrepItemEditor';
import './prepping.css';

type PrepTab = 'inventory' | 'scenarios' | 'checklist' | 'plan';
type InventoryFilter = 'all' | 'expiring' | 'low' | PrepLocation;

export function PreppingModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById } = useStore();
  const hasShopping = useHasShoppingSink();
  const {
    state,
    settings,
    upsertItem,
    adjustQty,
    rotateItem,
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

  const [tab, setTab] = useState<PrepTab>('inventory');
  const [invFilter, setInvFilter] = useState<InventoryFilter>('all');
  const [catFilter, setCatFilter] = useState<PrepCategory | 'all'>('all');
  const [editing, setEditing] = useState<{ item: PrepItem; isNew: boolean } | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<PrepScenarioId>('blackout');
  const [customTitle, setCustomTitle] = useState('');
  const [customCat, setCustomCat] = useState<PrepCategory>('tools');
  const [customMemberId, setCustomMemberId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const scenarios = useMemo(() => getPrepScenarios(lang), [lang]);
  const guideChecks = useMemo(() => getPrepGuideChecklist(lang), [lang]);
  const effectivePersons = settings.householdOverride > 0 ? settings.householdOverride : Math.max(1, members.length);

  const readiness = useMemo(
    () => computeReadiness(state, settings, members.length, BUILTIN_PREP_CHECKLIST_COUNT, today),
    [state, settings, members.length, today],
  );

  const filteredItems = useMemo(() => {
    return state.items
      .filter((item) => {
        if (catFilter !== 'all' && item.category !== catFilter) return false;
        if (invFilter === 'expiring') {
          const st = expiryStatusOf(item, today, settings.expiryWarnDays);
          return st === 'expired' || st === 'soon';
        }
        if (invFilter === 'low') return item.quantity < item.target;
        if (invFilter !== 'all') return item.location === invFilter;
        return true;
      })
      .sort((a, b) => {
        // Expired & soon-expiring first, then lowest fill ratio
        const rank = (x: PrepItem) => {
          const st = expiryStatusOf(x, today, settings.expiryWarnDays);
          if (st === 'expired') return 0;
          if (st === 'soon') return 1;
          return 2;
        };
        const dr = rank(a) - rank(b);
        if (dr !== 0) return dr;
        return a.quantity / Math.max(0.1, a.target) - b.quantity / Math.max(0.1, b.target);
      });
  }, [state.items, catFilter, invFilter, today, settings.expiryWarnDays]);

  const activeScenario = scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const sendToShopping = (item: PrepItem) => {
    if (!hasShopping) return;
    const needed = Math.max(1, Math.ceil(item.target - item.quantity));
    addToShoppingSink(prepShoppingItemId(item.id), needed);
    playSound('eventSaved');
    haptic('tap');
    showToast(t('prepping.addedToShopping', { name: item.name }));
  };

  const addContact = () => {
    if (!contactName.trim() && !contactPhone.trim()) return;
    const next: PrepContact = {
      id: uid(),
      name: contactName.trim() || contactPhone.trim(),
      role: contactRole.trim(),
      phone: contactPhone.trim(),
    };
    updatePlan({ contacts: [...state.plan.contacts, next] });
    setContactName('');
    setContactRole('');
    setContactPhone('');
    playSound('eventSaved');
    haptic('tap');
  };

  const waterPct = Math.min(100, Math.round((readiness.waterLitres / Math.max(1, readiness.waterTargetLitres)) * 100));

  return (
    <div className="prep-mod">
      <div className="prep-toolbar">
        <div className="segmented" role="tablist" aria-label={t('titles.prepping')}>
          {(['inventory', 'scenarios', 'checklist', 'plan'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setTab(id);
              }}
            >
              {t(`prepping.tabs.${id}`)}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {tab === 'inventory' && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setEditing({ item: newPrepItem(), isNew: true });
            }}
          >
            {t('prepping.addItemBtn')}
          </button>
        )}
      </div>

      {toast && (
        <div className="prep-toast" role="status">
          ✓ {toast}
        </div>
      )}

      <div className="prep-scroll">
        {/* Readiness Cockpit Banner (always ring-free, wall-tablet glanceable) */}
        <section className="prep-cockpit" aria-label={t('prepping.cockpitLabel')}>
          <div className="prep-kpi-card">
            <div className="prep-kpi-head">
              <span className="prep-kicker">🛡️ {t('prepping.readinessLabel')}</span>
              <strong className="prep-kpi-big">{readiness.scorePct} %</strong>
            </div>
            <div className="prep-meter" aria-hidden>
              <i
                style={{
                  width: `${readiness.scorePct}%`,
                  background: readiness.scorePct >= 75 ? 'var(--ok)' : readiness.scorePct >= 40 ? '#f59e0b' : 'var(--accent)',
                }}
              />
            </div>
            <span className="muted small">
              {t('prepping.readinessHint', {
                persons: effectivePersons,
                days: settings.targetDays,
                done: readiness.checklistDone,
                total: readiness.checklistTotal,
              })}
            </span>
          </div>

          <div className="prep-kpi-card">
            <div className="prep-kpi-head">
              <span className="prep-kicker">💧 {t('prepping.waterReserve')}</span>
              <strong className="prep-kpi-big">
                {readiness.waterDays} <small>{t('prepping.daysShort')}</small>
              </strong>
            </div>
            <div className="prep-meter" aria-hidden>
              <i style={{ width: `${waterPct}%`, background: '#0ea5e9' }} />
            </div>
            <span className="muted small">
              {readiness.waterLitres} / {readiness.waterTargetLitres} L ({t('prepping.waterRule')})
            </span>
          </div>

          <div className={`prep-kpi-card ${readiness.expiredCount > 0 ? 'warn-red' : readiness.soonCount > 0 ? 'warn-amber' : 'ok'}`}>
            <div className="prep-kpi-head">
              <span className="prep-kicker">⏳ {t('prepping.expiryWatch')}</span>
              <strong className="prep-kpi-big">{readiness.expiredCount + readiness.soonCount}</strong>
            </div>
            <div className="prep-kpi-badges">
              {readiness.expiredCount > 0 && (
                <span className="prep-pill danger">{t('prepping.expiredBadge', { n: readiness.expiredCount })}</span>
              )}
              {readiness.soonCount > 0 && <span className="prep-pill warn">{t('prepping.soonBadge', { n: readiness.soonCount })}</span>}
              {readiness.expiredCount === 0 && readiness.soonCount === 0 && (
                <span className="prep-pill ok">✓ {t('prepping.allFresh')}</span>
              )}
            </div>
            <span className="muted small">{t('prepping.itemsTracked', { n: readiness.itemsCount })}</span>
          </div>
        </section>

        {/* ===================== TAB 1: INVENTORY & EXPIRY ===================== */}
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
                    addStarterSupplyKit(effectivePersons, settings.targetDays, lang, today);
                    playSound('eventSaved');
                    haptic('tap');
                  }}
                >
                  ✨ {t('prepping.seedStarterBtn')}
                </button>
                <button type="button" className="btn" onClick={() => setEditing({ item: newPrepItem(), isNew: true })}>
                  {t('prepping.addItemBtn')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="prep-filter-bar">
                <div className="chip-row" role="group" aria-label={t('prepping.filterLabel')}>
                  <button type="button" className={`chip small ${invFilter === 'all' ? 'on' : ''}`} onClick={() => setInvFilter('all')}>
                    {t('common.all')} ({state.items.length})
                  </button>
                  <button
                    type="button"
                    className={`chip small ${invFilter === 'expiring' ? 'on' : ''}`}
                    onClick={() => setInvFilter('expiring')}
                  >
                    ⏳ {t('prepping.filterExpiring')} ({readiness.expiredCount + readiness.soonCount})
                  </button>
                  <button type="button" className={`chip small ${invFilter === 'low' ? 'on' : ''}`} onClick={() => setInvFilter('low')}>
                    📉 {t('prepping.filterLow')}
                  </button>
                  {PREP_LOCATIONS.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className={`chip small ${invFilter === loc ? 'on' : ''}`}
                      onClick={() => setInvFilter(loc)}
                    >
                      {t(`prepping.locations.${loc}`)}
                    </button>
                  ))}
                </div>
                <div className="prep-cat-strip" role="group" aria-label={t('prepping.categoryLabel')}>
                  <button type="button" className={`chip small ${catFilter === 'all' ? 'on' : ''}`} onClick={() => setCatFilter('all')}>
                    {t('common.all')}
                  </button>
                  {PREP_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`chip small ${catFilter === cat ? 'on' : ''}`}
                      onClick={() => setCatFilter(cat)}
                    >
                      {t(`prepping.categories.${cat}`)}
                    </button>
                  ))}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <p className="muted prep-none">{t('prepping.noMatchingItems')}</p>
              ) : (
                <div className="prep-inv-grid">
                  {filteredItems.map((item) => {
                    const color = item.color ?? PREP_CATEGORY_COLORS[item.category];
                    const ratio = Math.min(1, item.quantity / Math.max(0.1, item.target));
                    const expStatus = expiryStatusOf(item, today, settings.expiryWarnDays);
                    const expDays = item.expiresAt ? daysUntilExpiry(item.expiresAt, today) : null;
                    const step = item.unit === 'L' && item.target >= 20 ? 6 : 1;
                    return (
                      <article key={item.id} className={`prep-item-card exp-${expStatus}`} style={{ '--pc': color } as CSSProperties}>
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
                                  {expStatus === 'expired'
                                    ? t('prepping.expiredAgo', { n: Math.abs(expDays) })
                                    : expStatus === 'soon'
                                      ? t('prepping.expiresIn', { n: expDays })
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
                          {(expStatus === 'expired' || expStatus === 'soon') && (
                            <button
                              type="button"
                              className="btn small primary"
                              onClick={() => {
                                rotateItem(item.id, today);
                                playSound('eventSaved');
                                haptic('tap');
                                showToast(t('prepping.rotatedToast', { name: item.name }));
                              }}
                            >
                              ↻ {t('prepping.rotateBtn')}
                            </button>
                          )}
                          {hasShopping && (item.quantity < item.target || expStatus === 'expired' || expStatus === 'soon') && (
                            <button type="button" className="btn small" onClick={() => sendToShopping(item)}>
                              🛒 {t('prepping.shopBtn')}
                            </button>
                          )}
                          <button type="button" className="btn small" onClick={() => setEditing({ item, isNew: false })}>
                            {t('common.edit')}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ))}

        {/* ===================== TAB 2: EMERGENCY SCENARIOS ===================== */}
        {tab === 'scenarios' && (
          <div className="prep-scenarios-layout">
            <div className="prep-scenario-picker" role="tablist" aria-label={t('prepping.tabs.scenarios')}>
              {scenarios.map((sc) => {
                const active = sc.id === activeScenario.id;
                const doneCount = sc.immediateSteps.filter((_, i) => state.scenarioChecked.includes(`${sc.id}:${i}`)).length;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`prep-sc-tab ${active ? 'active' : ''}`}
                    style={{ '--sc-c': sc.color } as CSSProperties}
                    onClick={() => {
                      haptic('tap');
                      setActiveScenarioId(sc.id);
                    }}
                  >
                    <ScenarioIcon scenario={sc.id} color={sc.color} size={34} />
                    <div className="prep-sc-tab-copy">
                      <strong>{sc.title}</strong>
                      <small className="muted">
                        {doneCount > 0 ? `${doneCount}/${sc.immediateSteps.length} ✓` : t(`prepping.severity.${sc.severity}`)}
                      </small>
                    </div>
                  </button>
                );
              })}
            </div>

            <article className="prep-sc-detail" style={{ '--sc-c': activeScenario.color } as CSSProperties}>
              <header className="prep-sc-head">
                <ScenarioIcon scenario={activeScenario.id} color={activeScenario.color} size={46} />
                <div className="prep-sc-head-copy">
                  <h2>{activeScenario.title}</h2>
                  <p className="muted">{activeScenario.subtitle}</p>
                </div>
                {activeScenario.immediateSteps.some((_, i) => state.scenarioChecked.includes(`${activeScenario.id}:${i}`)) && (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      resetScenario(activeScenario.id);
                      haptic('tap');
                    }}
                  >
                    ↻ {t('common.reset')}
                  </button>
                )}
              </header>

              <section className="prep-sc-block">
                <h3>⚡ {t('prepping.immediateTitle')}</h3>
                <ol className="prep-sc-steps">
                  {activeScenario.immediateSteps.map((step, idx) => {
                    const key = `${activeScenario.id}:${idx}`;
                    const done = state.scenarioChecked.includes(key);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          className={`prep-sc-step ${done ? 'done' : ''}`}
                          aria-pressed={done}
                          onClick={() => {
                            const next = toggleScenario(key);
                            playSound(next ? 'todoDone' : 'shopPop');
                            haptic('tap');
                          }}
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
                    {activeScenario.tricks.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </section>

                <section className="prep-sc-box warnings">
                  <h3>⚠️ {t('prepping.warningsTitle')}</h3>
                  <ul>
                    {activeScenario.warnings.map((warn, idx) => (
                      <li key={idx}>{warn}</li>
                    ))}
                  </ul>
                </section>
              </div>
            </article>
          </div>
        )}

        {/* ===================== TAB 3: PREPARATION CHECKLIST ===================== */}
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
                + {t('common.add')}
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
                  <div className="chip-row">
                    <button
                      type="button"
                      className={`chip small ${customMemberId === '' ? 'on' : 'off'}`}
                      onClick={() => setCustomMemberId('')}
                    >
                      {t('common.all')}
                    </button>
                    {members.map((m) => {
                      const on = customMemberId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`chip small ${on ? 'on' : 'off'}`}
                          style={
                            on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 24%, var(--surface))` } : undefined
                          }
                          onClick={() => setCustomMemberId(m.id)}
                        >
                          <Avatar member={m} size={22} ring={false} />
                          {m.name}
                        </button>
                      );
                    })}
                  </div>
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
                        <button type="button" className="icon-btn small" aria-label={t('common.delete')} onClick={() => removeCustom(c.id)}>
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
                            const idx = assignedId ? members.findIndex((m) => m.id === assignedId) : -1;
                            const nextMember = idx + 1 < members.length ? members[idx + 1] : undefined;
                            assignCheck(item.id, nextMember?.id);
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

        {/* ===================== TAB 4: FAMILY EMERGENCY PLAN ===================== */}
        {tab === 'plan' && (
          <div className="prep-plan-grid">
            <section className="prep-plan-card emergency-nums">
              <h3>🚨 {t('prepping.emergencyNumbersTitle')}</h3>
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
              <p className="muted small">{t('prepping.offlinePlanHint')}</p>
            </section>

            <section className="prep-plan-card">
              <h3>📍 {t('prepping.meetingAndRadioTitle')}</h3>
              <div className="prep-plan-fields">
                <label className="event-field">
                  <span>{t('prepping.meetingNearLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.meetingPointNear}
                    onChange={(e) => updatePlan({ meetingPointNear: e.target.value })}
                    placeholder={t('prepping.meetingNearPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>{t('prepping.meetingFarLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.meetingPointFar}
                    onChange={(e) => updatePlan({ meetingPointFar: e.target.value })}
                    placeholder={t('prepping.meetingFarPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>📻 {t('prepping.radioStationLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.radioStation}
                    onChange={(e) => updatePlan({ radioStation: e.target.value })}
                    placeholder={t('prepping.radioStationPlaceholder')}
                  />
                </label>
              </div>
            </section>

            <section className="prep-plan-card">
              <h3>🏠 {t('prepping.houseLocationsTitle')}</h3>
              <div className="prep-plan-fields two-col">
                <label className="event-field">
                  <span>💧 {t('prepping.waterShutoffLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.waterShutoff}
                    onChange={(e) => updatePlan({ waterShutoff: e.target.value })}
                    placeholder={t('prepping.waterShutoffPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>⚡ {t('prepping.fuseBoxLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.fuseBox}
                    onChange={(e) => updatePlan({ fuseBox: e.target.value })}
                    placeholder={t('prepping.fuseBoxPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>🔥 {t('prepping.gasShutoffLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.gasShutoff}
                    onChange={(e) => updatePlan({ gasShutoff: e.target.value })}
                    placeholder={t('prepping.gasShutoffPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>🧯 {t('prepping.fireExtLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.fireExtinguisher}
                    onChange={(e) => updatePlan({ fireExtinguisher: e.target.value })}
                    placeholder={t('prepping.fireExtPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>🩹 {t('prepping.firstAidLocLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.firstAidLocation}
                    onChange={(e) => updatePlan({ firstAidLocation: e.target.value })}
                    placeholder={t('prepping.firstAidLocPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>🗂️ {t('prepping.docsLocLabel')}</span>
                  <input
                    type="text"
                    value={state.plan.documentsLocation}
                    onChange={(e) => updatePlan({ documentsLocation: e.target.value })}
                    placeholder={t('prepping.docsLocPlaceholder')}
                  />
                </label>
              </div>
            </section>

            <section className="prep-plan-card">
              <h3>☎️ {t('prepping.contactsTitle')}</h3>
              {state.plan.contacts.length > 0 && (
                <ul className="prep-contact-list">
                  {state.plan.contacts.map((c) => (
                    <li key={c.id} className="prep-contact-row">
                      <div>
                        <strong>{c.name}</strong>
                        {c.role && <span className="muted small"> · {c.role}</span>}
                        {c.phone && <div className="prep-contact-phone">{c.phone}</div>}
                      </div>
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={t('common.delete')}
                        onClick={() => updatePlan({ contacts: state.plan.contacts.filter((x) => x.id !== c.id) })}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="prep-contact-add">
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={t('prepping.contactNamePlaceholder')}
                />
                <input
                  type="text"
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  placeholder={t('prepping.contactRolePlaceholder')}
                />
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder={t('prepping.contactPhonePlaceholder')}
                />
                <button type="button" className="btn primary" disabled={!contactName.trim() && !contactPhone.trim()} onClick={addContact}>
                  + {t('common.add')}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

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
  );
}
