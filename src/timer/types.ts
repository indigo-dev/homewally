export const TIMER_CATEGORY_IDS = ['kitchen', 'focus', 'family'] as const;
export type TimerCategoryId = (typeof TIMER_CATEGORY_IDS)[number];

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
  started: boolean;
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

export interface TimerState {
  activeTimers: ActiveTimer[];
  sessions: TimerSession[];
}

export interface TimerSettings {
  defaultCategory: TimerCategoryId;
  autoStart: boolean;
  announceOnFinish: boolean;
}

export const DEFAULT_TIMER_STATE: TimerState = {
  activeTimers: [],
  sessions: [],
};

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  defaultCategory: 'kitchen',
  autoStart: false,
  announceOnFinish: true,
};
