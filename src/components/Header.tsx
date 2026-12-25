import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useIsDarkMode, useIsPhone, useTapOrLongPress } from '../lib/hooks';
import type { Member, ViewMode } from '../types';
import { fmt, fmtTime } from '../lib/dates';
import { useMinute } from '../lib/clock';
import { personSegmentColors } from '../lib/colors';
import { haptic } from '../lib/haptics';
import { useStore } from '../store';
import { Avatar, AvatarStack } from './Avatar';
import { GlyphIcon, Icon } from './Icon';
import { ViewTabs, type ViewTabOption } from './ViewTabs';
import { t } from '../i18n';
import { menuInset } from './frameLayout';

const preloadSettings = () => {
  void import('../settings/SettingsPanel').catch(() => {});
};

const VIEWS: ViewMode[] = ['days', 'week', 'month', 'year', 'agenda'];

export type MemberScopeMode = 'household' | 'family' | 'participants' | 'private';

export interface MemberScopeConfig {
  mode: MemberScopeMode;
  /** Eligible member IDs for `participants` or `private` mode. */
  allowedIds?: readonly string[];
  /** When true, an empty `allowedIds` yields no members instead of falling back to all family members. */
  strictParticipants?: boolean;
  /** Optional controlled selection (used by `private` mode or custom participant views). */
  selectedIds?: ReadonlySet<string>;
  onSelectOnly?: (id: string) => void;
  onToggle?: (id: string) => void;
  onShowAll?: () => void;
  allLabel?: string;
  /** Optional sync-warning badges per member (Calendar). */
  issues?: Record<string, string>;
  onIssue?: (message: string) => void;
  /** Whether multi-select is allowed (defaults to true for family/participants, false for private). */
  multiSelect?: boolean;
}

interface Props {
  title: string;
  view: ViewMode;
  loading: boolean;
  /** day count of the 'days' view */
  multiDays: number;
  onMultiDays: (n: number) => void;
  onView: (v: ViewMode) => void;
  onToday: () => void;
  onStep: (dir: 1 | -1) => void;
  onRefresh: () => void;
  onSettings: () => void;
  onCreateEvent?: () => void;
  /** calendar sync issues per member id */
  memberIssues?: Record<string, string>;
  onMemberIssue?: (message: string) => void;
  /** today is outside the visible range – when false, "Heute" appears selected like an active tab */
  away?: boolean;
}

export function Header({
  title,
  view,
  loading,
  multiDays,
  onMultiDays,
  onView,
  onToday,
  onStep,
  onRefresh,
  onSettings,
  onCreateEvent,
  memberIssues,
  onMemberIssue,
  away = false,
}: Props) {
  const headerRef = useRef<HTMLElement>(null);
  const [headerWidth, setHeaderWidth] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const sync = () => setHeaderWidth(el.clientWidth);
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const phone = useIsPhone();
  const isDaysActive = view === 'day' || view === 'days';
  const activeDays = view === 'day' ? 1 : multiDays;
  const activeTab: ViewMode = isDaysActive ? 'days' : view;
  const views = phone ? VIEWS.filter((v) => v !== 'week') : VIEWS;
  const viewOptions: ViewTabOption<ViewMode>[] = views.map((v) => ({
    id: v,
    label: v === 'days' ? t('calendar.nDays', { n: isDaysActive ? activeDays : multiDays }) : t(`calendar.views.${v}`),
  }));

  const availableForMemberBar = headerWidth > 0 ? Math.max(1, headerWidth - 340) : 0;
  const addLabel = t('calendar.local.addBtn').replace(/^\+\s*/, '');

  return (
    <>
      <header ref={headerRef} className="topbar cal-topbar">
        <div className="topbar-left">
          <Title full={title} />
        </div>
        <div className="topbar-right">
          <MemberScopeBar scope={{ mode: 'family', issues: memberIssues, onIssue: onMemberIssue }} availableWidth={availableForMemberBar} />
          <button type="button" className={`icon-btn ${loading ? 'spin' : ''}`} onClick={onRefresh} aria-label={t('common.refresh')}>
            <GlyphIcon glyph="⟳" name="refresh" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onPointerEnter={preloadSettings}
            onPointerDown={preloadSettings}
            onClick={onSettings}
            aria-label={t('common.settings')}
          >
            <GlyphIcon glyph="⚙" name="settings" />
          </button>
        </div>
      </header>
      <div className="wapp-toolbar cal-toolbar">
        <div className="cal-views-group">
          <ViewTabs<ViewMode> options={viewOptions} value={activeTab} ariaLabel={t('nav.calendar')} onChange={onView} />
        </div>
        <div className="wapp-toolbar-actions">
          <button className="cal-step-btn" aria-label={t('calendar.previousPeriod')} onClick={() => onStep(-1)}>
            ‹
          </button>
          <button className="cal-step-btn" aria-label={t('calendar.nextPeriod')} onClick={() => onStep(1)}>
            ›
          </button>
          {isDaysActive && (
            <div className="cal-day-stepper" role="group" aria-label={t('calendar.nDays', { n: activeDays })}>
              <button
                type="button"
                className="cal-step-btn"
                onClick={() => onMultiDays(activeDays - 1)}
                disabled={activeDays <= 1}
                aria-label={t('calendar.fewerDays')}
              >
                −
              </button>
              <button
                type="button"
                className="cal-step-btn"
                onClick={() => onMultiDays(activeDays + 1)}
                disabled={activeDays >= 6}
                aria-label={t('calendar.moreDays')}
              >
                +
              </button>
            </div>
          )}
          <button type="button" className={`btn cal-today-btn ${away ? '' : 'today-active'}`} aria-pressed={!away} onClick={onToday}>
            {t('common.today')}
          </button>
          {onCreateEvent && (
            <button
              type="button"
              className="btn primary wapp-primary-btn"
              aria-label={t('calendar.local.newTitle')}
              onClick={onCreateEvent}
            >
              <Icon name="wappPlus" className="wapp-primary-icon" />
              <span className="wapp-primary-label">{addLabel}</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** "November 2026" -> month bold, year as its own span (some styles set it lighter). Stays single-line with a right fade when overflowing. */
function Title({ full }: { full: string }) {
  const phone = useIsPhone();
  const shown = phone ? full.replace(/\s*–\s*/g, '–') : full;
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const next = el.scrollWidth > el.clientWidth + 1 ? 'right' : 'none';
      if (el.dataset.fade !== next) el.dataset.fade = next;
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  const m = /^(.*\S)\s+(\d{4})$/.exec(shown);
  return (
    <h1 ref={ref} className="title" aria-label={full} data-fade="none">
      {m ? (
        <>
          {m[1]} <span className="title-year">{m[2]}</span>
        </>
      ) : (
        shown
      )}
    </h1>
  );
}

/** Time and date; only rendered where explicitly requested (e.g. Calendar legacy header). */
function Clock() {
  const now = useMinute();
  return (
    <div className="clock">
      <span className="clock-time">{fmtTime(now)}</span>
      <span className="clock-date">{fmt(now, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
    </div>
  );
}

/** Single segment inside the integrated tablet person bar (DESIGN_SYSTEM §2). */
function MemberBarSegment({
  member,
  active,
  darkMode,
  allowMulti,
  issue,
  onIssue,
  onTap,
  onLongPress,
}: {
  member: Member;
  active: boolean;
  darkMode: boolean;
  allowMulti: boolean;
  issue?: string;
  onIssue?: (message: string) => void;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const press = useTapOrLongPress(onTap, allowMulti ? onLongPress : onTap);
  const seg = active ? personSegmentColors(member.color, darkMode) : null;
  return (
    <span className="member-seg-wrap">
      <button
        type="button"
        className={`member-seg ${active ? 'on' : ''}`}
        style={seg ? { backgroundColor: seg.bg, color: seg.fg } : undefined}
        aria-pressed={active}
        {...press}
      >
        <Avatar member={member} size={28} ring={false} />
        <span className="member-seg-name">{member.name}</span>
      </button>
      {issue && onIssue && (
        <button
          type="button"
          className="warn-badge error"
          title={issue}
          onClick={() => onIssue(t('calendar.notLoaded', { name: member.name, issue }))}
        >
          !
        </button>
      )}
    </span>
  );
}

/**
 * Shared person selector for the Wapp header (DESIGN_SYSTEM §2):
 * - Tablet: one cohesive integrated bar with solid harmonized person fill & style-accent "Alle".
 * - Phone or tight width: compact dropdown button with avatar/stack + accessible multi-select menu.
 */
export function MemberScopeBar({
  scope,
  availableWidth = 0,
}: {
  scope: MemberScopeConfig;
  /** Measured width budget in px inside the topbar (0 = unmeasured). */
  availableWidth?: number;
}) {
  const { members: allMembers, selectedIds: storeSelectedIds, selectOnly, toggleSelected, showAll } = useStore();
  const isPhone = useIsPhone();
  const darkMode = useIsDarkMode();
  const [open, setOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const [measuredBar, setMeasuredBar] = useState<{ key: string; width: number } | null>(null);

  const eligibleMembers = useMemo(() => {
    if (scope.mode === 'household') return [];
    if (scope.mode === 'family') return allMembers;
    if (scope.allowedIds && scope.allowedIds.length > 0) {
      const allowed = new Set(scope.allowedIds);
      return allMembers.filter((m) => allowed.has(m.id));
    }
    return scope.strictParticipants ? [] : allMembers;
  }, [allMembers, scope.mode, scope.allowedIds, scope.strictParticipants]);

  const eligibleIds = useMemo(() => new Set(eligibleMembers.map((m) => m.id)), [eligibleMembers]);
  const memberKey = useMemo(() => eligibleMembers.map((m) => `${m.id}:${m.name}`).join('|'), [eligibleMembers]);

  // Resolve active selection scoped to eligible members
  const rawSelected = scope.selectedIds ?? storeSelectedIds;
  const activeIds = useMemo(() => {
    const out = new Set<string>();
    for (const id of rawSelected) {
      if (eligibleIds.has(id)) out.add(id);
    }
    if (scope.mode !== 'private' && eligibleMembers.length > 1 && out.size === eligibleMembers.length) {
      return new Set<string>();
    }
    return out;
  }, [rawSelected, eligibleIds, eligibleMembers.length, scope.mode]);

  const all = activeIds.size === 0;
  const allowMulti = scope.multiSelect ?? scope.mode !== 'private';
  const picked = useMemo(() => eligibleMembers.filter((m) => activeIds.has(m.id)), [eligibleMembers, activeIds]);

  const handleShowAll = useCallback(() => {
    haptic('tap');
    if (scope.onShowAll) scope.onShowAll();
    else showAll();
  }, [scope, showAll]);

  const handleSelectOnly = useCallback(
    (id: string) => {
      haptic('tap');
      if (scope.onSelectOnly) scope.onSelectOnly(id);
      else selectOnly(id);
    },
    [scope, selectOnly],
  );

  const handleToggle = useCallback(
    (id: string) => {
      haptic('tap');
      if (scope.onToggle) scope.onToggle(id);
      else toggleSelected(id);
    },
    [scope, toggleSelected],
  );

  // Estimate natural bar width, refined with actual DOM measurement whenever rendered in bar mode
  const estimatedBarWidth = useMemo(() => {
    if (measuredBar && measuredBar.key === memberKey) return measuredBar.width;
    return 12 + 86 + eligibleMembers.reduce((sum, m) => sum + 52 + Math.min(18, Math.max(3, m.name.length)) * 8.5, 0);
  }, [eligibleMembers, memberKey, measuredBar]);

  const useDropdown = isPhone || (availableWidth > 0 && estimatedBarWidth > availableWidth);
  if (open && !useDropdown) setOpen(false);

  useLayoutEffect(() => {
    const anchor = dropRef.current;
    const menu = menuRef.current;
    if (!open || !anchor || !menu) return;
    const position = () => {
      menu.style.right = menuInset(anchor.getBoundingClientRect().right, menu.offsetWidth, window.innerWidth) + 'px';
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    observer?.observe(anchor);
    observer?.observe(menu);
    window.addEventListener('resize', position);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', position);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!useDropdown && barRef.current) {
      const w = Math.ceil(barRef.current.scrollWidth);
      if (w > 0) setMeasuredBar((cur) => (cur && cur.key === memberKey && cur.width === w ? cur : { key: memberKey, width: w }));
    }
  }, [useDropdown, memberKey]);

  // Close dropdown on outside pointerdown or Escape (restoring focus to trigger)
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (scope.mode === 'household' || eligibleMembers.length === 0) return null;

  if (!useDropdown) {
    return (
      <nav ref={barRef} className="member-bar" aria-label={t('calendar.memberFilter')}>
        <button type="button" className={`member-seg member-seg-all ${all ? 'on' : ''}`} aria-pressed={all} onClick={handleShowAll}>
          <Icon name="family" className="member-seg-icon" />
          <span className="member-seg-name">{scope.allLabel ?? t('common.all')}</span>
        </button>
        {eligibleMembers.map((m) => (
          <MemberBarSegment
            key={m.id}
            member={m}
            active={activeIds.has(m.id)}
            darkMode={darkMode}
            allowMulti={allowMulti}
            issue={scope.issues?.[m.id]}
            onIssue={scope.onIssue}
            onTap={() => handleSelectOnly(m.id)}
            onLongPress={() => handleToggle(m.id)}
          />
        ))}
      </nav>
    );
  }

  const singlePicked = picked.length === 1 ? picked[0] : null;
  const singleColors = singlePicked ? personSegmentColors(singlePicked.color, darkMode) : null;
  const triggerAriaLabel = all
    ? `${t('nav.memberSelect')}: ${scope.allLabel ?? t('common.all')}`
    : singlePicked
      ? `${t('nav.memberSelect')}: ${singlePicked.name}`
      : `${t('nav.memberSelect')}: ${picked.map((m) => m.name).join(', ')}`;

  return (
    <div ref={dropRef} className={`member-drop ${open ? 'open' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`member-drop-btn ${singlePicked ? 'single' : picked.length > 1 ? 'multi' : ''}`}
        style={singleColors ? { backgroundColor: singleColors.bg, color: singleColors.fg, borderColor: 'transparent' } : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerAriaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {all ? (
          <>
            <Icon name="family" className="member-seg-icon" />
            <span className="member-drop-label">{scope.allLabel ?? t('common.all')}</span>
          </>
        ) : singlePicked ? (
          <>
            <Avatar member={singlePicked} size={24} ring={false} />
            <span className="member-drop-label">{singlePicked.name}</span>
          </>
        ) : (
          <>
            <AvatarStack members={picked.slice(0, 3)} size={22} />
            <span className="member-drop-label">{picked.length}</span>
          </>
        )}
        <Icon name="wappDown" className="member-drop-caret" />
      </button>

      {open && (
        <div ref={menuRef} className="member-drop-menu" role="menu" aria-label={t('calendar.memberFilter')}>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={all}
            className={`member-drop-item ${all ? 'on' : ''}`}
            onClick={() => {
              handleShowAll();
              setOpen(false);
              triggerRef.current?.focus();
            }}
          >
            <span className="member-drop-all-icon">
              <Icon name="family" />
            </span>
            <span className="member-drop-item-name">{scope.allLabel ?? t('common.all')}</span>
            {all && <Icon name="wappCheck" className="member-drop-check" />}
          </button>
          {eligibleMembers.map((m) => {
            const active = activeIds.has(m.id);
            const issue = scope.issues?.[m.id];
            return (
              <div key={m.id} className={`member-drop-row ${active ? 'on' : ''}`}>
                <button
                  type="button"
                  role={allowMulti ? 'menuitemcheckbox' : 'menuitemradio'}
                  aria-checked={active}
                  className={`member-drop-item ${active ? 'on' : ''}`}
                  onClick={() => {
                    handleSelectOnly(m.id);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                >
                  <Avatar member={m} size={28} ring={false} />
                  <span className="member-drop-item-name">{m.name}</span>
                  {issue && scope.onIssue && <span className="member-drop-warn">!</span>}
                  {active && !allowMulti && <Icon name="wappCheck" className="member-drop-check" />}
                </button>
                {allowMulti && eligibleMembers.length > 1 && (
                  <button
                    type="button"
                    className={`member-drop-multi ${active ? 'on' : ''}`}
                    aria-pressed={active}
                    aria-label={t('nav.memberToggleMulti', { name: m.name })}
                    onClick={() => handleToggle(m.id)}
                  >
                    {active && <Icon name="wappCheck" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Shared header for Wapps and Dashboard (DESIGN_SYSTEM §2):
 * Title left · optional integrated person bar (or compact dropdown) · optional single-feature action · settings gear right.
 * No clock/date repeated in Wapp headers by default.
 */
export function ModuleHeader({
  title,
  onSettings,
  actions,
  memberScope,
  clock = false,
}: {
  title: ReactNode;
  onSettings: () => void;
  actions?: ReactNode;
  memberScope?: MemberScopeConfig;
  clock?: boolean;
}) {
  const headerRef = useRef<HTMLElement>(null);
  const [headerWidth, setHeaderWidth] = useState(0);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || !memberScope || memberScope.mode === 'household') return;
    const sync = () => setHeaderWidth(el.clientWidth);
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [memberScope]);

  // Reserve room for title + settings button + optional single-feature action + gaps
  const reserved = 210 + (actions ? 150 : 0) + (clock ? 110 : 0) + 60;
  const availableForMemberBar = headerWidth > 0 ? Math.max(1, headerWidth - reserved) : 0;

  return (
    <header ref={headerRef} className="topbar">
      <div className="topbar-left">
        <h1 className="title">{title}</h1>
      </div>
      <div className="topbar-right">
        {clock && <Clock />}
        {memberScope && memberScope.mode !== 'household' && <MemberScopeBar scope={memberScope} availableWidth={availableForMemberBar} />}
        {actions}
        <button
          type="button"
          className="icon-btn"
          onPointerEnter={preloadSettings}
          onPointerDown={preloadSettings}
          onClick={onSettings}
          aria-label={t('common.settings')}
        >
          <GlyphIcon glyph="⚙" name="settings" />
        </button>
      </div>
    </header>
  );
}

/** Legacy person chip used by Calendar / unmigrated modules during incremental rollout. */
export function MemberChip({
  member,
  active,
  dimmed,
  disabled,
  onTap,
  onLongPress,
}: {
  member: Member;
  active: boolean;
  dimmed: boolean;
  disabled?: boolean;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const press = useTapOrLongPress(onTap, onLongPress);
  return (
    <button
      className={`chip ${active ? 'on' : ''} ${dimmed ? 'off' : ''}`}
      style={{
        borderColor: dimmed ? undefined : member.color,
        background: active ? `color-mix(in srgb, ${member.color} 22%, var(--surface))` : undefined,
      }}
      aria-pressed={active}
      disabled={disabled}
      {...press}
    >
      <Avatar member={member} size={30} ring={false} />
      {member.name}
    </button>
  );
}

/** Legacy horizontal chip filter bar (kept for Calendar / unmigrated modules until migrated to MemberScopeBar). */
export function MemberFilter({
  issues,
  onIssue,
  allowedIds,
}: {
  issues: Record<string, string>;
  onIssue: (message: string) => void;
  allowedIds?: string[];
}) {
  const { members: allMembers, selectedIds, selectOnly, toggleSelected, showAll } = useStore();
  const members = allowedIds && allowedIds.length > 0 ? allMembers.filter((m) => allowedIds.includes(m.id)) : allMembers;
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      el.dataset.fade = left && right ? 'both' : left ? 'left' : right ? 'right' : 'none';
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [members.length]);

  if (members.length === 0) return null;
  const all = selectedIds.size === 0;
  return (
    <nav ref={ref} className="filterbar" aria-label={t('calendar.memberFilter')}>
      {' '}
      <button className={`chip all ${all ? 'on' : ''}`} aria-pressed={all} onClick={showAll}>
        {t('common.all')}
      </button>
      {members.map((m) => {
        const active = selectedIds.has(m.id);
        const issue = issues[m.id];
        return (
          <span key={m.id} className="chip-wrap">
            <MemberChip
              member={m}
              active={active}
              dimmed={!all && !active}
              onTap={() => selectOnly(m.id)}
              onLongPress={() => toggleSelected(m.id)}
            />
            {issue && (
              <button className="warn-badge error" title={issue} onClick={() => onIssue(t('calendar.notLoaded', { name: m.name, issue }))}>
                !
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}
