import { updateGamesSettings } from '../games/store';
import { miniAppsStore, type ToggleableBuiltInId } from '../modules/miniAppsStore';
import type { Settings, UiStyle } from '../types';
import { DEFAULT_ROBOT_ACCENT } from './colors';
import { dashboardLayout, type WidgetSize, type WidgetType } from './dashboard';
import { uid } from './id';

export type PersonaId = 'family' | 'focus' | 'wellness' | 'study' | 'sport' | 'comfort';

export interface PersonaTemplate {
  id: PersonaId;
  icon: string;
  accent: string;
  style: UiStyle;
  schoolEnabled: boolean;
  gamesEnabled: boolean;
  builtInEnabled: Partial<Record<ToggleableBuiltInId, boolean>>;
  /** Highlight badges shown on the visual Persona card */
  highlights: readonly string[];
  /** Curated 6×3 (18-cell) wall-tablet dashboard layout */
  layout: readonly (readonly [WidgetType, WidgetSize])[];
}

export const PERSONAS: readonly PersonaTemplate[] = [
  {
    id: 'family',
    icon: '👨‍👩‍👧‍👦',
    accent: '#8b5cf6',
    style: 'wally',
    schoolEnabled: true,
    gamesEnabled: true,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: false,
      waste: true,
      cycle: false,
      meals: true,
      training: false,
      study: false,
      departures: true,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['🎒', '🍽️', '🗑️', '🚆', '🎮'],
    layout: [
      ['clock', 'm'],
      ['weather', 'm'],
      ['departures', 'm'],
      ['events', 'l'],
      ['meals', 'l'],
      ['timetable', 't'],
      ['waste', 's'],
      ['todos', 's'],
    ],
  },
  {
    id: 'focus',
    icon: '🎯',
    accent: '#9ca3af',
    style: 'minimal',
    schoolEnabled: false,
    gamesEnabled: false,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: false,
      waste: true,
      cycle: false,
      meals: true,
      training: false,
      study: false,
      departures: true,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['📅', '📌', '🚆', '🍽️', '🛒'],
    layout: [
      ['clock', 'm'],
      ['weather', 'm'],
      ['departures', 'm'],
      ['events', 'l'],
      ['todos', 'l'],
      ['meals', 'm'],
      ['shopping', 'm'],
    ],
  },
  {
    id: 'wellness',
    icon: '🌸',
    accent: '#6d4cff',
    style: 'aurora',
    schoolEnabled: false,
    gamesEnabled: false,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: true,
      waste: false,
      cycle: true,
      meals: true,
      training: false,
      study: false,
      departures: false,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['🌸', '💊', '🍽️', '🖼️', '⛅'],
    layout: [
      ['clock', 'm'],
      ['weather', 'm'],
      ['cycle', 'm'],
      ['meds', 'l'],
      ['events', 'l'],
      ['meals', 'm'],
      ['photos', 'm'],
    ],
  },
  {
    id: 'study',
    icon: '🎓',
    accent: '#0a7cff',
    style: 'clear',
    schoolEnabled: false,
    gamesEnabled: false,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: false,
      waste: false,
      cycle: false,
      meals: true,
      training: false,
      study: true,
      departures: true,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['🎓', '🚆', '📌', '🍽️', '📅'],
    layout: [
      ['clock', 'm'],
      ['departures', 'm'],
      ['weather', 'm'],
      ['study', 'l'],
      ['events', 'l'],
      ['todos', 't'],
      ['shopping', 't'],
    ],
  },
  {
    id: 'sport',
    icon: '🏋️',
    accent: DEFAULT_ROBOT_ACCENT,
    style: 'robot',
    schoolEnabled: false,
    gamesEnabled: false,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: false,
      waste: false,
      cycle: false,
      meals: true,
      training: true,
      study: false,
      departures: false,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['🏋️', '🍽️', '🌿', '☀️', '📌'],
    layout: [
      ['clock', 'm'],
      ['weather', 'm'],
      ['wxQuality', 's'],
      ['wxUv', 's'],
      ['training', 'l'],
      ['meals', 'l'],
      ['events', 't'],
      ['todos', 't'],
    ],
  },
  {
    id: 'comfort',
    icon: '🏡',
    accent: '#ae3e65',
    style: 'classic',
    schoolEnabled: false,
    gamesEnabled: true,
    builtInEnabled: {
      todos: true,
      shopping: true,
      birthdays: true,
      meds: true,
      waste: true,
      cycle: false,
      meals: false,
      training: false,
      study: false,
      departures: true,
      weather: true,
      frame: true,
      apps: true,
    },
    highlights: ['💊', '🎂', '🚆', '🖼️', '🎮'],
    layout: [
      ['clock', 'm'],
      ['weather', 'm'],
      ['departures', 'm'],
      ['meds', 'l'],
      ['events', 'l'],
      ['birthdays', 't'],
      ['photos', 't'],
    ],
  },
];

export function getPersona(id: PersonaId): PersonaTemplate {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
}

/** Resolves the card accent color for a persona (Robot templates inherit the active Robot accent color). */
export function personaAccent(persona: PersonaTemplate, settings?: Pick<Settings, 'robotAccent'>): string {
  if (persona.style === 'robot') return settings?.robotAccent || DEFAULT_ROBOT_ACCENT;
  return persona.accent;
}

/**
 * Applies a Persona Template: updates visual style, enables matching built-in Mini-Apps,
 * and replaces the dashboard widget grid — keeping light/dark mode and all personal family data intact.
 */
export function applyPersona(id: PersonaId, updateSettings: (patch: Partial<Settings>) => void): PersonaTemplate {
  const persona = getPersona(id);
  updateSettings({
    style: persona.style,
    schoolEnabled: persona.schoolEnabled,
  });
  miniAppsStore.set((cur) => ({
    ...cur,
    builtInEnabled: { ...cur.builtInEnabled, ...persona.builtInEnabled },
  }));
  updateGamesSettings({ enabled: persona.gamesEnabled });
  dashboardLayout.set(persona.layout.map(([type, size]) => ({ id: uid(), type, size })));
  return persona;
}
