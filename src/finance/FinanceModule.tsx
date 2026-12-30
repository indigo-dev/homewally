import { ParticipantSetup } from '../components/ParticipantSetup';
import { useEffect, useMemo, useState } from 'react';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import {
  allowanceMembers,
  defaultFinanceFeature,
  financeStore,
  nextAllowanceForPlan,
  useFinanceSettings,
  visibleFinanceFeatures,
  type FinanceFeatureId,
  type ResolvedExpenseGroup,
} from '../lib/finance';
import { onFinanceTabRequest } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { usePersisted } from '../lib/persisted';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { Allowances, type AllowancePlanTarget } from './FinanceAllowanceLanes';
import { Expenses, type ExpenseEditorTarget } from './FinanceExpenses';
import { useExpenseCards } from './useExpenseCards';
import './finance.css';

const NO_FILTER: readonly string[] = [];

export function FinanceModule({ onSettings }: { onSettings: () => void }) {
  const { settings } = useFinanceSettings();
  const visibleTabs = useMemo(() => visibleFinanceFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<FinanceFeatureId>('finance', defaultFinanceFeature(settings), visibleTabs);

  const { plans, paid } = usePersisted(financeStore);
  const { members, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();

  // Multi-select person filter (defaults to this device's assigned person, or empty = "Alle")
  const [filterMemberIds, setFilterMemberIds] = useSessionState<string[]>('finance:filterMembers', () =>
    deviceMemberId ? [deviceMemberId] : [],
  );
  const scrollRef = useSessionScroll<HTMLDivElement>(`finance:scroll:${activeTab}`);
  const [seenDeviceOwner, setSeenDeviceOwner] = useState<string | null>(deviceMemberId);
  if (seenDeviceOwner !== deviceMemberId) {
    setSeenDeviceOwner(deviceMemberId);
    setFilterMemberIds(deviceMemberId ? [deviceMemberId] : []);
  }

  // Toolbar-triggered modal states controlled cleanly without effect ticks
  const [groupModal, setGroupModal] = useState<ResolvedExpenseGroup | 'new' | null>(null);
  const [expenseEditor, setExpenseEditor] = useState<ExpenseEditorTarget>(null);
  const [groupKey, setGroupKey] = useSessionState<string>('finance:group', '');
  const [allowanceHistoryOpen, setAllowanceHistoryOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AllowancePlanTarget>(null);
  const [bookChoreFor, setBookChoreFor] = useState<string | '' | null>(null);

  const scopedIds = miniApps.builtInMembers?.finance;
  const scopedMembers = useMemo(() => allowanceMembers(members, scopedIds), [members, scopedIds]);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    let rafId = 0;
    const off = onFinanceTabRequest(({ tab, target }) => {
      const mapped = tab === 'chores' ? 'allowance' : tab;
      if (!visibleTabs.includes(mapped)) {
        setNotice(true);
        return;
      }
      setTab(mapped);
      if (target) setFilterMemberIds(mapped === 'allowance' ? [target] : []);
      if (target && mapped === 'expenses') setGroupKey(target);
      if (target || tab === 'chores') {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const el = target
            ? document.getElementById('finance-' + mapped + '-' + target)
            : document.querySelector<HTMLElement>('.fin-kids');
          if (!el) {
            if (target) setNotice(true);
            return;
          }
          el.focus({ preventScroll: true });
          el.scrollIntoView({ block: 'center' });
        });
      }
    });
    return () => {
      cancelAnimationFrame(rafId);
      off();
    };
  }, [setFilterMemberIds, setGroupKey, setTab, visibleTabs]);

  const canAddPlan = useMemo(
    () => scopedMembers.some((member) => !plans.some((plan) => plan.memberId === member.id)),
    [scopedMembers, plans],
  );

  // Person filter list: all family members on Expenses, scoped allowance members on Allowance
  const filterPool = activeTab === 'allowance' ? scopedMembers : members;
  const filterPoolIds = useMemo(() => filterPool.map((m) => m.id), [filterPool]);
  const effectiveFilterIds = useMemo(() => {
    const validIds = new Set(filterPool.map((m) => m.id));
    return filterMemberIds.filter((id) => validIds.has(id));
  }, [filterMemberIds, filterPool]);
  const effectiveFilterSet = useMemo(() => new Set(effectiveFilterIds), [effectiveFilterIds]);
  const { visible: cards } = useExpenseCards(activeTab === 'expenses' ? effectiveFilterIds : NO_FILTER);
  const card = cards.find((item) => item.group.key === groupKey) ?? cards[0];
  const openAllowanceCount = plans.filter((plan) => {
    if (!scopedMembers.some((m) => m.id === plan.memberId)) return false;
    if (activeTab === 'allowance' && effectiveFilterSet.size && !effectiveFilterSet.has(plan.memberId)) return false;
    const { current, daysUntilNext } = nextAllowanceForPlan(plan, today, paid);
    return !current.paidOn && daysUntilNext <= 0;
  }).length;

  const toggleFilterMember = (id: string) => {
    haptic('tap');
    setFilterMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const tabOptions: ViewTabOption<FinanceFeatureId>[] = visibleTabs.map((id) => ({
    id,
    label: t(`finance.${id}`),
    content: (
      <span className="fin-tab-content">
        <span>{t(`finance.${id}`)}</span>
        {id === 'allowance' && openAllowanceCount > 0 && <span className="fin-tab-pill">{openAllowanceCount}</span>}
      </span>
    ),
  }));

  const primaryAction =
    activeTab === 'expenses'
      ? card
        ? card.group.stored?.splid || !members.length
          ? null
          : {
              label: t('finance.addExpenseShort'),
              ariaLabel: t('finance.addExpense'),
              icon: 'wappPlus' as const,
              onClick: () => {
                haptic('tap');
                setExpenseEditor({ group: card.group, settlement: false });
              },
            }
        : {
            label: t('finance.createGroupBtn'),
            icon: 'family' as const,
            onClick: () => {
              haptic('tap');
              setGroupModal('new');
            },
          }
      : canAddPlan
        ? {
            label: t('finance.addPlanShort'),
            icon: 'wappPlus' as const,
            onClick: () => {
              haptic('tap');
              setEditingPlan('new');
            },
          }
        : null;

  const choresEnabled = Boolean(settings.choresEnabled);
  const secondaryActions =
    activeTab === 'allowance' ? (
      <>
        <button
          type="button"
          className="btn"
          onClick={() => {
            haptic('tap');
            setAllowanceHistoryOpen(true);
          }}
        >
          {t('finance.historyBtn')}
        </button>
        {choresEnabled && (
          <button
            type="button"
            className="btn"
            disabled={!scopedMembers.length}
            onClick={() => {
              haptic('tap');
              setBookChoreFor(effectiveFilterIds.length === 1 ? effectiveFilterIds[0] : '');
            }}
          >
            {t('finance.addBonusBtn')}
          </button>
        )}
      </>
    ) : undefined;

  return (
    <>
      <ModuleHeader
        title={t('titles.finance')}
        onSettings={onSettings}
        memberScope={
          filterPool.length > 1
            ? {
                mode: 'participants',
                allowedIds: filterPoolIds,
                strictParticipants: true,
                selectedIds: effectiveFilterSet,
                onSelectOnly: (id) => setFilterMemberIds((cur) => (cur.length === 1 && cur[0] === id ? [] : [id])),
                onToggle: toggleFilterMember,
                onShowAll: () => setFilterMemberIds([]),
                multiSelect: true,
              }
            : undefined
        }
      />
      {notice && (
        <OverlayToast tone="danger" onClose={() => setNotice(false)}>
          {t('finance.unavailable')}
        </OverlayToast>
      )}
      <div className="finance-module">
        <WappToolbar<FinanceFeatureId>
          tabs={tabOptions}
          value={activeTab}
          ariaLabel={t('titles.finance')}
          onChange={(id) => softly(() => setTab(id))}
          secondary={secondaryActions}
          primary={primaryAction}
        />

        <div className="finance-scroll" ref={scrollRef}>
          {activeTab === 'expenses' && (
            <Expenses
              cards={cards}
              card={card}
              onSelect={setGroupKey}
              filterMemberIds={effectiveFilterIds}
              groupModal={groupModal}
              setGroupModal={setGroupModal}
              editor={expenseEditor}
              setEditor={setExpenseEditor}
            />
          )}
          {activeTab === 'allowance' &&
            (scopedIds && !scopedMembers.length ? (
              <ParticipantSetup onSettings={onSettings} />
            ) : (
              <Allowances
                scopedMembers={scopedMembers}
                filterMemberIds={effectiveFilterIds}
                choresEnabled={choresEnabled}
                historyOpen={allowanceHistoryOpen}
                setHistoryOpen={setAllowanceHistoryOpen}
                editingPlan={editingPlan}
                setEditingPlan={setEditingPlan}
                bookChoreFor={bookChoreFor}
                setBookChoreFor={setBookChoreFor}
              />
            ))}
        </div>
      </div>
    </>
  );
}
