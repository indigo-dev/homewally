export const TIMER_CATEGORY_IDS = ['kitchen', 'focus', 'family'] as const;
export type TimerCategoryId = (typeof TIMER_CATEGORY_IDS)[number];

/** Tabs of the quick starts: the household's own times and the built-in categories. */
export const TIMER_TAB_IDS = [...TIMER_CATEGORY_IDS, 'own'] as const;
export type TimerTabId = (typeof TIMER_TAB_IDS)[number];

export type TimerPresetId =
  | 'tea'
  | 'egg'
  | 'pasta'
  | 'pizza'
  | 'casserole'
  | 'cake'
  | 'sprint'
  | 'pomodoro'
  | 'maths'
  | 'homework'
  | 'deepWork'
  | 'shortBreak'
  | 'brushTeeth'
  | 'tidyUp'
  | 'reading'
  | 'music'
  | 'screenTime'
  | 'laundry';

export interface TimerPreset {
  id: TimerPresetId;
  icon: string;
  min: number;
  pomodoro?: boolean;
}

export interface TimerCategoryDef {
  id: TimerCategoryId;
  icon: string;
  presets: readonly TimerPreset[];
}

export const TIMER_CATEGORIES: readonly TimerCategoryDef[] = [
  {
    id: 'kitchen',
    icon: '🍳',
    presets: [
      { id: 'tea', icon: '🫖', min: 3 },
      { id: 'egg', icon: '🥚', min: 6 },
      { id: 'pasta', icon: '🍝', min: 10 },
      { id: 'pizza', icon: '🍕', min: 15 },
      { id: 'casserole', icon: '🥘', min: 30 },
      { id: 'cake', icon: '🍰', min: 45 },
    ],
  },
  {
    id: 'focus',
    icon: '🎯',
    presets: [
      { id: 'sprint', icon: '⚡', min: 15, pomodoro: true },
      { id: 'pomodoro', icon: '🍅', min: 25, pomodoro: true },
      { id: 'maths', icon: '📐', min: 25, pomodoro: true },
      { id: 'homework', icon: '📖', min: 30, pomodoro: true },
      { id: 'deepWork', icon: '🧠', min: 45, pomodoro: true },
      { id: 'shortBreak', icon: '☕', min: 5 },
    ],
  },
  {
    id: 'family',
    icon: '🏠',
    presets: [
      { id: 'brushTeeth', icon: '🪥', min: 3 },
      { id: 'tidyUp', icon: '🧹', min: 10 },
      { id: 'reading', icon: '📚', min: 15 },
      { id: 'music', icon: '🎹', min: 20 },
      { id: 'screenTime', icon: '🎮', min: 30 },
      { id: 'laundry', icon: '🧺', min: 60 },
    ],
  },
];

export interface ActiveTimer {
  id: string;
  label: string;
  icon: string;
  category?: TimerCategoryId;
  memberId: string;
  totalSec: number;
  remainingSec: number;
  endsAt: number | null;
  paused: boolean;
  done: boolean;
  pomodoro?: boolean;
}

export interface TimerSession {
  id: string;
  subject: string;
  icon: string;
  category?: TimerCategoryId;
  memberId: string;
  who?: string;
  minutes: number;
  at: number;
}

/** A quick start the household made itself. */
export interface TimerFavorite {
  id: string;
  label: string;
  icon: string;
  minutes: number;
}

export interface TimerState {
  /** at most one: HomeWally deliberately runs a single timer (specs/personas/timer.md) */
  activeTimers: ActiveTimer[];
  sessions: TimerSession[];
  favorites: TimerFavorite[];
}

export interface TimerSettings {
  defaultCategory: TimerTabId;
  announceOnFinish: boolean;
}

export const DEFAULT_TIMER_STATE: TimerState = {
  activeTimers: [],
  sessions: [],
  favorites: [],
};

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  defaultCategory: 'kitchen',
  announceOnFinish: true,
};
