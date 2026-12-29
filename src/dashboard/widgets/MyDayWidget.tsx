import '../../modules/registerDayProviders';
import { requestPetTask } from '../../lib/petNav';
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

function MiniRing({ done, total, color = 'var(--accent)', size = 56 }: { done: number; total: number; color?: string; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const allDone = total > 0 && done >= total;
  return (
    <div
      className={`dw-myday-ring ${allDone ? 'is-complete' : ''}`}
      style={{ width: size, height: size, ['--ring-color' as string]: color }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="dw-myday-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="dw-myday-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="dw-myday-num">{allDone ? '✓' : `${done}/${total}`}</span>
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

  const { open, doneCount, totalCount } = useMemo(() => {
    if (preview?.myday) {
      return {
        open: preview.myday.open,
        doneCount: preview.myday.doneCount,
        totalCount: preview.myday.doneCount + preview.myday.open.length,
      };
    }
    const visible = liveItems.filter((item) => item.done || !snoozedSet.has(item.id));
    const openList = visible
      .filter((x) => !x.done)
      .map((item) =>
        deviceSettings.wallDiscreet && item.source === 'meds' ? { ...item, title: t('meds.discreetDose'), subtitle: undefined } : item,
      );
    const done = visible.length - openList.length;
    return { open: openList, doneCount: done, totalCount: visible.length };
  }, [preview, liveItems, snoozedSet, deviceSettings.wallDiscreet]);

  const ringColor = useMemo(() => {
    if (deviceMemberId) {
      const m = memberById.get(deviceMemberId);
      if (m) return paint(m.color);
    }
    return 'var(--accent)';
  }, [deviceMemberId, memberById, paint]);

  const checkItem = (item: DayTaskItem) => {
    if (preview) return;
    if (item.reviewPetTaskId) {
      requestPetTask(item.reviewPetTaskId);
      openModule('pets');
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
          <MiniRing done={doneCount} total={totalCount} color={ringColor} size={66} />
          <div className="dw-myday-s-label">
            {totalCount === 0
              ? t('myday.ringEmpty')
              : open.length === 0
                ? t('myday.ringAllDone')
                : t('myday.widgetOpen', { n: open.length })}
          </div>
        </div>
        {undoNode}
      </div>
    );
  }

  const maxRows = size === 'm' ? 3 : size === 't' ? 5 : 6;
  const shown = open.slice(0, maxRows);

  return (
    <div className={`dw-myday dw-myday-${size}`}>
      <Head title={t('dashboard.widgets.myday.title')} meta={totalCount > 0 ? `${doneCount}/${totalCount}` : undefined} />
      <div className="dw-body dw-myday-body">
        <div className="dw-myday-summary">
          <MiniRing done={doneCount} total={totalCount} color={ringColor} size={size === 'm' ? 52 : 60} />
          <div className="dw-myday-summary-text">
            <strong>
              {totalCount === 0
                ? t('myday.ringEmpty')
                : open.length === 0
                  ? t('myday.ringAllDone')
                  : t('myday.widgetOpen', { n: open.length })}
            </strong>
            {open.some((x) => x.overdue) && <span className="dw-myday-late">{t('myday.overdue')}</span>}
          </div>
        </div>

        <div className="dw-myday-list dw-scroll">
          {shown.length === 0 ? (
            <div className="dw-none">{totalCount > 0 ? t('dashboard.allDone') : t('myday.emptyTitle')}</div>
          ) : (
            shown.map((item) => (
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
            ))
          )}
        </div>
      </div>
      {undoNode}
    </div>
  );
}
