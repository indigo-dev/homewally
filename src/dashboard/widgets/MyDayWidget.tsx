import '../../modules/registerDayProviders';
import { useMemo } from 'react';
import { useStore } from '../../store';
import { useToday } from '../../lib/clock';
import { dayKey } from '../../lib/dates';
import { reportCheckFailure, useCheckOff } from '../../lib/useCheckOff';
import { softly } from '../../lib/transition';
import { isSourceEnabledForSelection, myDayScopeKey, shouldGroupMedsForSelection, useMyDay } from '../../lib/myday';
import { useDayTaskItems, type DaySourceId, type DayTaskItem } from '../../modules/dayProviders';
import { Head, stop, useDash, useUndo, type WidgetProps } from './shared';
import { t } from '../../i18n';

/** The stack in small: as many cards as there are left, never a quota. */
function MiniPile({ left, color, big = false }: { left: number; color: string; big?: boolean }) {
  return (
    <div
      className={`dw-myday-pile ${big ? 'is-big' : ''} ${left === 0 ? 'is-free' : ''}`}
      style={{ ['--ev' as string]: color }}
      aria-hidden="true"
    >
      {left > 2 && <i />}
      {left > 1 && <i />}
      <span className="dw-myday-num">{left || '✓'}</span>
    </div>
  );
}

export function MyDayWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const today = useToday();
  const { members, memberById, deviceMemberId, paint, settings: deviceSettings } = useStore();
  const { state, settings } = useMyDay();
  const [setUndo, undoNode] = useUndo();
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();

  const todayYmd = dayKey(today);
  const memberScope = useMemo(
    () => (deviceMemberId && memberById.has(deviceMemberId) ? new Set([deviceMemberId]) : new Set<string>()),
    [deviceMemberId, memberById],
  );
  const allMemberIds = useMemo(() => members.map((m) => m.id), [members]);

  const liveItems = useDayTaskItems({
    date: today,
    today,
    allMemberIds,
    selectedMemberIds: memberScope,
    isSourceEnabled: (src: DaySourceId) => isSourceEnabledForSelection(settings, memberScope, src),
    groupMeds: shouldGroupMedsForSelection(settings, memberScope),
  });

  const scopeKey = useMemo(() => myDayScopeKey(memberScope, todayYmd), [memberScope, todayYmd]);
  const snoozedSet = useMemo(() => new Set(state.snoozed[scopeKey] ?? []), [state.snoozed, scopeKey]);

  const { open, doneCount } = useMemo(() => {
    if (preview?.myday) return { open: preview.myday.open, doneCount: preview.myday.doneCount };
    const visible = liveItems.filter((item) => item.done || !snoozedSet.has(item.id));
    const openList = visible
      .filter((x) => !x.done)
      .map((item) =>
        deviceSettings.wallDiscreet && item.source === 'meds' ? { ...item, title: t('meds.discreetDose'), subtitle: undefined } : item,
      );
    return { open: openList, doneCount: visible.length - openList.length };
  }, [preview, liveItems, snoozedSet, deviceSettings.wallDiscreet]);

  const personal = Boolean(deviceMemberId && memberById.has(deviceMemberId)) || members.length === 1;
  const headline =
    open.length > 0
      ? t('myday.left', { n: open.length })
      : doneCount === 0
        ? t('myday.nothing')
        : t(personal ? 'myday.restYours' : 'myday.restOurs');

  const pileColor = useMemo(() => {
    if (deviceMemberId) {
      const m = memberById.get(deviceMemberId);
      if (m) return paint(m.color);
    }
    return 'var(--accent)';
  }, [deviceMemberId, memberById, paint]);

  const checkItem = (item: DayTaskItem) => {
    if (preview) return;
    if (item.review) {
      item.review();
      openModule(item.moduleId);
      return;
    }
    triggerCheckOff(item.id, () => {
      softly(
        () => {
          const undo = item.complete(deviceMemberId ?? members[0]?.id);
          if (undo === false) reportCheckFailure();
          else {
            setUndo({ label: t('myday.doneToast', { title: item.title }), fn: undo });
          }
        },
        { items: true },
      );
    });
  };

  if (size === 's') {
    return (
      <div className="dw-myday dw-myday-s">
        <Head title={t('dashboard.widgets.myday.title')} />
        <div className="dw-body dw-myday-s-body">
          <MiniPile left={open.length} color={pileColor} big />
          <div className="dw-myday-s-label">{headline}</div>
        </div>
        {undoNode}
      </div>
    );
  }

  const maxRows = size === 'm' ? 3 : size === 't' ? 5 : 6;
  const shown = open.slice(0, maxRows);

  return (
    <div className={`dw-myday dw-myday-${size}`}>
      <Head title={t('dashboard.widgets.myday.title')} />
      <div className="dw-body dw-myday-body">
        <div className="dw-myday-summary">
          <MiniPile left={open.length} color={pileColor} />
          <strong className="dw-myday-summary-text">{headline}</strong>
        </div>

        <div className="dw-myday-list dw-scroll">
          {shown.map((item) => (
            <div key={item.id} className={`dw-myday-item ${isCompleting(item.id) ? 'leaving' : ''}`}>
              <button
                type="button"
                className="dw-check"
                aria-disabled={isCompleting(item.id)}
                aria-label={t('myday.completeAria', { title: item.title })}
                onClick={(e) => {
                  stop(e);
                  if ('complete' in item) checkItem(item as DayTaskItem);
                }}
              >
                <span className="dw-check-mark">✓</span>
              </button>
              <span className="dw-myday-item-text">{item.title}</span>
              <span className="dw-myday-item-src">{t(`myday.sources.${item.source}`)}</span>
            </div>
          ))}
        </div>
      </div>
      {undoNode}
    </div>
  );
}
