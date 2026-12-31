import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { IconName } from '../../components/Icon';
import type { CalEvent, DayMarks, Member, Timetable } from '../../types';
import type { WidgetInstance, WidgetSize } from '../../lib/dashboard';
import type { ModuleId } from '../../lib/moduleIds';
import type { SettingsTab } from '../../settings/settingsTabs';
import type { Place, WeatherData } from '../../lib/weatherTypes';
import type { Holiday } from '../../lib/holidays';
import type { Birthday } from '../../lib/birthdays';
import type { MedLog, MedSlot, Medication } from '../../lib/meds';
import type { WasteState } from '../../lib/waste';
import type { MealsSettings, MealsState } from '../../lib/meals';
import type { TrainingState } from '../../lib/training';
import type { StudyState } from '../../lib/study';
import type { TimerState } from '../../timer/types';
import type { DepartureStop, LiveDeparture, SavedRoute } from '../../lib/departures';
import type { LiveRoadRoute } from '../../lib/roadRouting';
import type { FinanceData } from '../../lib/finance';
import type { PreppingSettings, PreppingState } from '../../lib/prepping';
import type { CleaningSettings, CleaningState } from '../../lib/cleaning';
import type { RemindersState } from '../../lib/reminders';
import type { PetsState } from '../../lib/pets';
import type { HealthState } from '../../lib/health';
import type { FlatshareState } from '../../lib/flatshare';
import type { PresenceEntries } from '../../modules/presence';
import type { BatterySample, BatteryStatus } from '../../lib/battery';
import type { DaySourceId } from '../../modules/dayProviders';
import { fmtTime } from '../../lib/dates';
import { usePinboardNotes } from '../../lib/pinboard';
import { useShopping } from '../../lib/shopping';
import { schoolHours } from '../../lib/school';
import { t } from '../../i18n';

/* What all dashboard widgets share: the data of the dashboard, the head line, empty states, undo. */

export interface DashPreview {
  now: Date;
  weather: { place: Place; data: WeatherData };
  holidays: Holiday[];
  birthdays: Birthday[];
  meds: { medications: Medication[]; logs: MedLog[] };
  waste: WasteState;
  meals: { state: MealsState; settings: MealsSettings };
  training: TrainingState;
  study: StudyState;
  timer: { state: TimerState; members: Member[] };
  departures: { stop: DepartureStop; list: LiveDeparture[]; routes: { route: SavedRoute; road: LiveRoadRoute }[] };
  finance: { data: FinanceData; members: Member[] };
  prepping: { state: PreppingState; settings: PreppingSettings };
  cleaning: { state: CleaningState; settings: CleaningSettings; members: Member[] };
  reminders: { state: RemindersState; members: Member[] };
  pets: { state: PetsState; members: Member[] };
  health: { state: HealthState; members: Member[] };
  flatshare: { state: FlatshareState; members: Member[] };
  presence: { entries: PresenceEntries; members: Member[] };
  games: { records: Record<string, Record<string, number>>; members: Member[] };
  battery: { status: BatteryStatus; history: BatterySample[] };
  myday?: { doneCount: number; open: { id: string; title: string; source: DaySourceId; overdue?: boolean }[] };
}

export interface DashData {
  /** the next seven days, all family members */
  events: CalEvent[];
  /** true when at least one subscribed calendar failed to refresh */
  eventsStale?: boolean;
  pinboard: ReturnType<typeof usePinboardNotes>;
  shopping: ReturnType<typeof useShopping>;
  /** holiday marks for the next weeks */
  marks: Map<string, DayMarks>;
  openModule: (id: ModuleId, slot?: MedSlot) => void;
  startFrame: (startId?: string) => void;
  openSettings: (tab?: SettingsTab) => void;
  /** static preview context used inside the visual Widget Gallery */
  preview?: DashPreview;
}

export const DashCtx = createContext<DashData | null>(null);
export const useDash = () => useContext(DashCtx)!;

export interface WidgetProps {
  size: WidgetSize;
  /** the placed widget (app tiles read their app from it) */
  widget?: WidgetInstance;
  /** types of the widgets on the same screen, separated by spaces: only the clock asks for them */
  neighbours?: string;
}

/** Stops the tap from reaching the widget (which would open the module). */
export const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

/**
 * Shared widget header row (title + optional right-side meta badge).
 * Top-left widget icons are intentionally omitted so tiles stay calm and legible across all sizes.
 */
export function Head({ title, meta }: { icon?: string; iconName?: IconName; title: string; meta?: ReactNode }) {
  return (
    <div className="dw-head">
      <span className="dw-head-title">{title}</span>
      {meta != null && <span className="dw-head-meta">{meta}</span>}
    </div>
  );
}

/**
 * One figure in a 1×1 tile. The four lines always have the same height, so that the figures of neighbouring
 * tiles stand on one line. Without `foot` the label may take its line too.
 */
export function Figure({ over, value, label, foot }: { over?: string; value: ReactNode; label: string; foot?: ReactNode }) {
  return (
    <div className="dw-fig">
      <span className="dw-fig-over">{over}</span>
      <span className="dw-cd-num">{value}</span>
      <span className={`dw-fig-label ${foot ? '' : 'two'}`}>{label}</span>
      {foot && <span className="dw-fig-foot">{foot}</span>}
    </div>
  );
}

export function Empty({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="dw-empty">
      <span>{children}</span>
      {action && (
        <button
          className="dw-link"
          onClick={(e) => {
            stop(e);
            onAction?.();
          }}
        >
          {action}
        </button>
      )}
    </div>
  );
}

/** Small "Rückgängig" pill after checking something off in a widget. */
export function useUndo() {
  const [undo, setUndo] = useState<{ label: string; fn: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);
  const node = undo && (
    <button
      className="dw-undo"
      onClick={(e) => {
        stop(e);
        undo.fn();
        setUndo(null);
      }}
    >
      <span className="dw-undo-text">{undo.label}</span> {t('dashboard.undo')}
    </button>
  );
  return [setUndo, node] as const;
}

export const gradient = (members: Member[]) =>
  members.length <= 1 ? (members[0]?.color ?? 'var(--muted)') : `linear-gradient(135deg, ${members.map((m) => m.color).join(', ')})`;

export const hhmm = (d: Date) => fmtTime(d);

export const lastEnd = (t: Timetable, idx: number): string | null => schoolHours(t, idx)?.end ?? null;
