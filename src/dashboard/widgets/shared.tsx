import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { GlyphIcon, type IconName } from '../../components/Icon';
import type { CalEvent, DayMarks, Member, Timetable } from '../../types';
import type { WidgetInstance, WidgetSize } from '../../lib/dashboard';
import type { ModuleId } from '../../components/ModuleNav';
import type { SettingsTab } from '../../settings/SettingsPanel';
import type { Place, WeatherData } from '../../lib/weather';
import type { Holiday } from '../../lib/holidays';
import type { Birthday } from '../../lib/birthdays';
import type { MedLog, Medication } from '../../lib/meds';
import type { WasteState } from '../../lib/waste';
import type { CycleDayLog, CycleSettings } from '../../lib/cycle';
import type { MealsSettings, MealsState } from '../../lib/meals';
import type { TrainingState } from '../../lib/training';
import type { StudyState } from '../../lib/study';
import type { TimerState } from '../../timer/types';
import type { DepartureStop, LiveDeparture } from '../../lib/departures';
import type { FinanceData } from '../../lib/finance';
import type { PreppingSettings, PreppingState } from '../../lib/prepping';
import type { CleaningSettings, CleaningState } from '../../lib/cleaning';
import type { RemindersState } from '../../lib/reminders';
import type { PetsState } from '../../lib/pets';
import type { HealthState } from '../../lib/health';
import type { FlatshareState } from '../../lib/flatshare';
import type { BatterySample, BatteryStatus } from '../../lib/battery';
import { fmtTime } from '../../lib/dates';
import { useTodos } from '../../lib/todos';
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
  cycle: { logs: CycleDayLog[]; settings: CycleSettings };
  meals: { state: MealsState; settings: MealsSettings };
  training: TrainingState;
  study: StudyState;
  timer: { state: TimerState; members: Member[] };
  departures: { stop: DepartureStop; list: LiveDeparture[] };
  finance: { data: FinanceData; members: Member[] };
  prepping: { state: PreppingState; settings: PreppingSettings };
  cleaning: { state: CleaningState; settings: CleaningSettings; members: Member[] };
  reminders: { state: RemindersState; members: Member[] };
  pets: { state: PetsState; members: Member[] };
  health: { state: HealthState; members: Member[] };
  flatshare: { state: FlatshareState; members: Member[] };
  games: { records: Record<string, Record<string, number>>; members: Member[] };
  battery: { status: BatteryStatus; history: BatterySample[] };
}

export interface DashData {
  /** today and tomorrow, all family members */
  events: CalEvent[];
  todos: ReturnType<typeof useTodos>;
  shopping: ReturnType<typeof useShopping>;
  /** holiday marks for the next weeks */
  marks: Map<string, DayMarks>;
  openModule: (id: ModuleId) => void;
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
}

/** Stops the tap from reaching the widget (which would open the module). */
export const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

export function Head({ icon, iconName, title, meta }: { icon?: string; iconName?: IconName; title: string; meta?: ReactNode }) {
  return (
    <div className="dw-head">
      {(icon || iconName) && (
        <span className="dw-head-icon" aria-hidden>
          {iconName ? <GlyphIcon glyph={icon ?? ''} name={iconName} /> : icon}
        </span>
      )}
      <span className="dw-head-title">{title}</span>
      {meta != null && <span className="dw-head-meta">{meta}</span>}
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
