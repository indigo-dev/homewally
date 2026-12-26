import { useMemo } from 'react';
import { t } from '../i18n';
import {
  CONCEPT_ACCENTS,
  DEFAULT_CONCEPT_ACCENT,
  DEFAULT_MINIMUM_ACCENT,
  DEFAULT_ROBOT_ACCENT,
  MINIMUM_ACCENTS,
  ROBOT_ACCENTS,
} from '../lib/colors';
import { configStore, DEFAULT_STYLE, normalizeInstalledStyles, STYLE_IDS } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import type { UiStyle } from '../types';

export interface DesignEntry {
  id: UiStyle;
  name: string;
  note: string;
  description: string;
  core: boolean;
  customAccent: boolean;
  accentPresets?: readonly string[];
  defaultAccent?: string;
}

export interface DesignPreviewPalette {
  bg: string;
  surface: string;
  surface2: string;
  rail: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  radius: string;
  pillRadius: string;
  font?: string;
  accentGrad?: string;
  glass?: boolean;
}

export const DESIGN_PREVIEW_PALETTES: Record<UiStyle, { light: DesignPreviewPalette; dark: DesignPreviewPalette }> = {
  wally: {
    light: {
      bg: 'linear-gradient(155deg, #f3f5fc, #e9eef9)',
      surface: '#ffffff',
      surface2: '#eef2fb',
      rail: '#ffffff',
      line: 'rgba(15, 23, 42, 0.09)',
      text: '#101828',
      muted: '#667085',
      accent: '#2563eb',
      accentText: '#ffffff',
      radius: '12px',
      pillRadius: '999px',
    },
    dark: {
      bg: 'linear-gradient(155deg, #0b1224, #101935)',
      surface: '#16213d',
      surface2: '#1e2c4f',
      rail: '#121c36',
      line: 'rgba(255, 255, 255, 0.1)',
      text: '#f5f7ff',
      muted: '#94a3c4',
      accent: '#60a5fa',
      accentText: '#081226',
      radius: '12px',
      pillRadius: '999px',
    },
  },
  classic: {
    light: {
      bg: '#f6f5f2',
      surface: '#ffffff',
      surface2: '#f0eee9',
      rail: '#ffffff',
      line: '#e4e1da',
      text: '#22252b',
      muted: '#7a7f88',
      accent: '#e8613c',
      accentText: '#ffffff',
      radius: '10px',
      pillRadius: '999px',
    },
    dark: {
      bg: '#15171b',
      surface: '#1e2126',
      surface2: '#262a30',
      rail: '#1b1e23',
      line: '#2f343b',
      text: '#eceef1',
      muted: '#9198a3',
      accent: '#f07450',
      accentText: '#1a0a06',
      radius: '10px',
      pillRadius: '999px',
    },
  },
  clear: {
    light: {
      bg: 'radial-gradient(60% 60% at 15% 15%, #9fd0ff 0, transparent 70%), radial-gradient(50% 50% at 88% 12%, #ffcfe4 0, transparent 70%), linear-gradient(160deg, #e6efff, #f7f0ff)',
      surface: 'rgba(255, 255, 255, 0.78)',
      surface2: 'rgba(255, 255, 255, 0.62)',
      rail: 'rgba(255, 255, 255, 0.72)',
      line: 'rgba(50, 60, 100, 0.12)',
      text: '#111827',
      muted: '#5d6475',
      accent: '#0a7cff',
      accentText: '#ffffff',
      radius: '16px',
      pillRadius: '999px',
      glass: true,
    },
    dark: {
      bg: 'radial-gradient(55% 55% at 14% 18%, rgba(37, 99, 235, 0.52) 0, transparent 70%), radial-gradient(50% 50% at 88% 12%, rgba(190, 24, 93, 0.36) 0, transparent 70%), linear-gradient(160deg, #0a1124, #120c24)',
      surface: 'rgba(40, 44, 62, 0.72)',
      surface2: 'rgba(255, 255, 255, 0.08)',
      rail: 'rgba(30, 34, 52, 0.72)',
      line: 'rgba(255, 255, 255, 0.14)',
      text: '#f4f6fb',
      muted: '#9ba3b8',
      accent: '#409cff',
      accentText: '#081426',
      radius: '16px',
      pillRadius: '999px',
      glass: true,
    },
  },
  flow: {
    light: {
      bg: '#f2f3f5',
      surface: '#ffffff',
      surface2: '#ebeef2',
      rail: '#ffffff',
      line: 'rgba(20, 24, 32, 0.12)',
      text: '#14171c',
      muted: '#626975',
      accent: DEFAULT_CONCEPT_ACCENT,
      accentText: '#ffffff',
      radius: '6px',
      pillRadius: '6px',
    },
    dark: {
      bg: '#111317',
      surface: '#191c22',
      surface2: '#22262e',
      rail: '#16191f',
      line: 'rgba(255, 255, 255, 0.1)',
      text: '#f1f3f6',
      muted: '#8f98a6',
      accent: DEFAULT_CONCEPT_ACCENT,
      accentText: '#ffffff',
      radius: '6px',
      pillRadius: '6px',
    },
  },
  aurora: {
    light: {
      bg: 'radial-gradient(60% 60% at 12% 14%, rgba(124, 92, 255, 0.25) 0, transparent 70%), radial-gradient(50% 50% at 90% 82%, rgba(34, 184, 216, 0.25) 0, transparent 70%), #eef0fb',
      surface: 'rgba(255, 255, 255, 0.82)',
      surface2: 'rgba(124, 92, 255, 0.08)',
      rail: 'rgba(255, 255, 255, 0.76)',
      line: 'rgba(109, 76, 255, 0.16)',
      text: '#16132b',
      muted: '#615d7c',
      accent: '#6d4cff',
      accentText: '#ffffff',
      accentGrad: 'linear-gradient(135deg, #7c5cff, #22b8d8)',
      radius: '14px',
      pillRadius: '999px',
      glass: true,
    },
    dark: {
      bg: 'radial-gradient(60% 60% at 15% 18%, rgba(124, 92, 255, 0.42) 0, transparent 70%), radial-gradient(55% 55% at 88% 85%, rgba(34, 184, 216, 0.34) 0, transparent 70%), #09071a',
      surface: 'rgba(24, 20, 48, 0.78)',
      surface2: 'rgba(255, 255, 255, 0.07)',
      rail: 'rgba(19, 15, 40, 0.76)',
      line: 'rgba(255, 255, 255, 0.12)',
      text: '#f5f4ff',
      muted: '#9b96c2',
      accent: '#8b73ff',
      accentText: '#ffffff',
      accentGrad: 'linear-gradient(135deg, #7c5cff, #22b8d8)',
      radius: '14px',
      pillRadius: '999px',
      glass: true,
    },
  },
  minimal: {
    light: {
      bg: '#f2f0eb',
      surface: '#faf8f4',
      surface2: '#ebe7df',
      rail: '#f6f4ef',
      line: '#ddd8ce',
      text: '#1c1b19',
      muted: '#736f68',
      accent: '#c2410c',
      accentText: '#ffffff',
      radius: '8px',
      pillRadius: '8px',
    },
    dark: {
      bg: '#161513',
      surface: '#1f1e1b',
      surface2: '#292724',
      rail: '#1b1a18',
      line: '#33302b',
      text: '#f2efe9',
      muted: '#999388',
      accent: '#f97316',
      accentText: '#1a0a02',
      radius: '8px',
      pillRadius: '8px',
    },
  },
  robot: {
    light: {
      bg: '#f5f6f7',
      surface: '#ffffff',
      surface2: '#ecedf0',
      rail: '#ffffff',
      line: 'rgba(0, 0, 0, 0.09)',
      text: '#0e1012',
      muted: '#656c75',
      accent: DEFAULT_ROBOT_ACCENT,
      accentText: '#0e1012',
      radius: '10px',
      pillRadius: '8px',
    },
    dark: {
      bg: '#0c0d0f',
      surface: '#15171a',
      surface2: '#1f2227',
      rail: '#121417',
      line: 'rgba(255, 255, 255, 0.1)',
      text: '#f3f4f6',
      muted: '#8f96a0',
      accent: DEFAULT_ROBOT_ACCENT,
      accentText: '#0e1012',
      radius: '10px',
      pillRadius: '8px',
    },
  },
  minimum: {
    light: {
      bg: '#f4f4f2',
      surface: '#ffffff',
      surface2: '#ebebea',
      rail: '#ffffff',
      line: 'rgba(0, 0, 0, 0.14)',
      text: '#0b0b0c',
      muted: '#626266',
      accent: DEFAULT_MINIMUM_ACCENT,
      accentText: '#ffffff',
      radius: '12px',
      pillRadius: '999px',
      font: 'monospace',
    },
    dark: {
      bg: '#050506',
      surface: '#111113',
      surface2: '#1b1b1e',
      rail: '#0d0d0f',
      line: 'rgba(255, 255, 255, 0.14)',
      text: '#f5f5f7',
      muted: '#8d8d94',
      accent: DEFAULT_MINIMUM_ACCENT,
      accentText: '#ffffff',
      radius: '12px',
      pillRadius: '999px',
      font: 'monospace',
    },
  },
};

export function isDesignCore(id: UiStyle): boolean {
  return id === DEFAULT_STYLE;
}

export function isDesignStyleId(id: string): id is UiStyle {
  return (STYLE_IDS as readonly string[]).includes(id);
}

export function readDesignEntries(_lang?: string): DesignEntry[] {
  return STYLE_IDS.map((id) => ({
    id,
    name: t(`styles.${id}.label`),
    note: t(`styles.${id}.note`),
    description: t(`wappsStore.designDescriptions.${id}`),
    core: isDesignCore(id),
    customAccent: id === 'flow' || id === 'robot' || id === 'minimum',
    accentPresets: id === 'flow' ? CONCEPT_ACCENTS : id === 'robot' ? ROBOT_ACCENTS : id === 'minimum' ? MINIMUM_ACCENTS : undefined,
    defaultAccent:
      id === 'flow'
        ? DEFAULT_CONCEPT_ACCENT
        : id === 'robot'
          ? DEFAULT_ROBOT_ACCENT
          : id === 'minimum'
            ? DEFAULT_MINIMUM_ACCENT
            : undefined,
  }));
}

export function filterDesignEntries(
  entries: readonly DesignEntry[],
  query: string,
  installed?: ReadonlySet<UiStyle>,
  status: 'all' | 'installed' | 'notInstalled' = 'all',
): DesignEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (installed && status === 'installed' && !installed.has(entry.id)) return false;
    if (installed && status === 'notInstalled' && installed.has(entry.id)) return false;
    if (!q) return true;
    return [entry.id, entry.name, entry.note, entry.description].some((part) => part.toLowerCase().includes(q));
  });
}

export function installDesign(id: UiStyle): void {
  configStore.set((cfg) => {
    const installedStyles = normalizeInstalledStyles([...cfg.settings.installedStyles, id]);
    return { ...cfg, settings: { ...cfg.settings, installedStyles } };
  });
}

export function activateDesign(id: UiStyle): void {
  configStore.set((cfg) => {
    const installedStyles = normalizeInstalledStyles([...cfg.settings.installedStyles, id]);
    return { ...cfg, settings: { ...cfg.settings, installedStyles, style: id } };
  });
}

export function uninstallDesign(id: UiStyle): void {
  if (isDesignCore(id)) return;
  configStore.set((cfg) => {
    const installedStyles = normalizeInstalledStyles(cfg.settings.installedStyles.filter((s) => s !== id));
    const style = cfg.settings.style === id ? DEFAULT_STYLE : cfg.settings.style;
    return { ...cfg, settings: { ...cfg.settings, installedStyles, style } };
  });
}

export function useInstalledDesigns() {
  const cfg = usePersisted(configStore);
  const installedList = useMemo(() => normalizeInstalledStyles(cfg.settings.installedStyles), [cfg.settings.installedStyles]);
  const installed = useMemo(() => new Set<UiStyle>(installedList), [installedList]);
  return {
    activeStyle: cfg.settings.style,
    installed,
    installedList,
  };
}
