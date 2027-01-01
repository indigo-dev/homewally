import { describe, expect, it } from 'vitest';
import { clampDays, DEFAULT_SETTINGS, idleResetApplies, initials, parseConfig } from './config';

const base = {
  schemaVersion: 3,
  members: [{ id: 'm1', name: 'Papa', color: '#3b82f6', avatar: { type: 'initials' } }],
  calendars: [],
  settings: {},
};

describe('parseConfig', () => {
  it('rejects unknown input', () => {
    expect(() => parseConfig(null)).toThrow();
    expect(() => parseConfig({ ...base, schemaVersion: 99 })).toThrow('Unbekannte Konfigurationsversion.');
    expect(() => parseConfig({ ...base, members: 'x' })).toThrow('Familienmitglieder fehlen.');
  });

  it('defaults calendar day hours to full 24h while keeping user overrides', () => {
    expect(DEFAULT_SETTINGS.dayStartHour).toBe(0);
    expect(DEFAULT_SETTINGS.dayEndHour).toBe(24);
    const fresh = parseConfig(base);
    expect(fresh.settings.dayStartHour).toBe(0);
    expect(fresh.settings.dayEndHour).toBe(24);
    const custom = parseConfig({ ...base, settings: { dayStartHour: 7, dayEndHour: 21 } });
    expect(custom.settings.dayStartHour).toBe(7);
    expect(custom.settings.dayEndHour).toBe(21);
  });

  it('fills missing settings with defaults and drops values of the wrong type', () => {
    const cfg = parseConfig({ ...base, settings: { refreshMinutes: '5', dayStartHour: 7, style: 'nope', multiDays: 99 } });
    expect(cfg.settings.refreshMinutes).toBe(DEFAULT_SETTINGS.refreshMinutes);
    expect(cfg.settings.dayStartHour).toBe(7);
    expect(cfg.settings.style).toBe(DEFAULT_SETTINGS.style);
    expect(cfg.settings.multiDays).toBe(7);
  });

  it('defaults installedStyles to wally only, keeps installed styles, and falls back to wally for uninstalled or unknown styles', () => {
    expect(DEFAULT_SETTINGS.installedStyles).toEqual(['wally']);
    expect(parseConfig(base).settings.installedStyles).toEqual(['wally']);
    expect(parseConfig({ ...base, settings: { style: 'aurora' } }).settings.style).toBe('wally');
    const withInstalled = (s: string) =>
      parseConfig({ ...base, settings: { style: s, installedStyles: ['wally', 'aurora', 'robot', 'minimum'] } }).settings.style;
    expect(withInstalled('aurora')).toBe('aurora');
    expect(withInstalled('robot')).toBe('robot');
    expect(withInstalled('minimum')).toBe('minimum');
    expect(withInstalled('clear')).toBe('wally');
    expect(withInstalled('sonoma')).toBe(DEFAULT_SETTINGS.style);
    expect(withInstalled('nodes')).toBe(DEFAULT_SETTINGS.style);
  });

  it('normalizes robotAccent, conceptAccent and minimumAccent and falls back to defaults when missing or invalid', () => {
    expect(parseConfig(base).settings.robotAccent).toBe(DEFAULT_SETTINGS.robotAccent);
    expect(parseConfig(base).settings.conceptAccent).toBe(DEFAULT_SETTINGS.conceptAccent);
    expect(parseConfig(base).settings.minimumAccent).toBe(DEFAULT_SETTINGS.minimumAccent);
    expect(parseConfig({ ...base, settings: { robotAccent: '#0FF' } }).settings.robotAccent).toBe('#00ffff');
    expect(parseConfig({ ...base, settings: { robotAccent: '#22D3EE' } }).settings.robotAccent).toBe('#22d3ee');
    expect(parseConfig({ ...base, settings: { conceptAccent: '#F5C400' } }).settings.conceptAccent).toBe('#f5c400');
    expect(parseConfig({ ...base, settings: { minimumAccent: '#D71921' } }).settings.minimumAccent).toBe('#d71921');
    expect(parseConfig({ ...base, settings: { minimumAccent: '#0F0' } }).settings.minimumAccent).toBe('#00ff00');
    expect(parseConfig({ ...base, settings: { robotAccent: 'invalid' } }).settings.robotAccent).toBe(DEFAULT_SETTINGS.robotAccent);
    expect(parseConfig({ ...base, settings: { conceptAccent: 'invalid' } }).settings.conceptAccent).toBe(DEFAULT_SETTINGS.conceptAccent);
    expect(parseConfig({ ...base, settings: { minimumAccent: 'invalid' } }).settings.minimumAccent).toBe(DEFAULT_SETTINGS.minimumAccent);
  });

  it('keeps the own pantry order and drops broken entries', () => {
    const order = (pantryOrder: unknown) => parseConfig({ ...base, settings: { pantryOrder } }).settings.pantryOrder;
    expect(order(undefined)).toEqual([]);
    expect(order(['drinks', 3, 'drinks', 'ext:school'])).toEqual(['drinks', 'ext:school']);
  });

  it('keeps a colour symbol set and replaces the former one-colour sets', () => {
    const sym = (s: string) => parseConfig({ ...base, settings: { symbols: s } }).settings.symbols;
    expect(sym('fluent-3d')).toBe('fluent-3d');
    for (const old of ['phosphor', 'phosphor-duotone', 'tabler', 'lucide', 'openmoji-line', 'fluent-mono', 'unknown-set'])
      expect(sym(old)).toBe('openmoji');
  });

  it('has the school area on unless it was switched off', () => {
    expect(parseConfig(base).settings.schoolEnabled).toBe(true);
    expect(parseConfig({ ...base, settings: { schoolEnabled: false } }).settings.schoolEnabled).toBe(false);
    expect(parseConfig({ ...base, settings: { schoolEnabled: 'no' } }).settings.schoolEnabled).toBe(true);
  });

  it('accepts backups without a language and keeps a valid one', () => {
    expect(parseConfig(base).settings.language).toBe('auto');
    expect(parseConfig({ ...base, settings: { language: 'en' } }).settings.language).toBe('en');
    expect(parseConfig({ ...base, settings: { language: 'es' } }).settings.language).toBe('auto');
  });

  it('defaults hideStatusBar to false and keeps a boolean override', () => {
    expect(parseConfig(base).settings.hideStatusBar).toBe(false);
    expect(parseConfig({ ...base, settings: { hideStatusBar: true } }).settings.hideStatusBar).toBe(true);
    expect(parseConfig({ ...base, settings: { hideStatusBar: 'yes' } }).settings.hideStatusBar).toBe(false);
  });

  it('drops calendar assignments to people that do not exist', () => {
    const cfg = parseConfig({
      ...base,
      calendars: [{ id: 'c1', name: 'Arbeit', url: 'https://x/y.ics', memberIds: ['m1', 'gone'] }],
    });
    expect(cfg.calendars[0].memberIds).toEqual(['m1']);
    expect(cfg.calendars[0].enabled).toBe(true);
  });

  it('migrates version 1 demo members', () => {
    const cfg = parseConfig({ ...base, schemaVersion: 1, members: [{ id: 'd', name: 'Demo', source: 'demo' }] });
    expect(cfg.schemaVersion).toBe(3);
    expect(cfg.members[0].demo).toBe(true);
  });

  it('has little surprises on for older backups and keeps them off once switched off', () => {
    expect(parseConfig(base).settings.surprises).toBe(true);
    const off = parseConfig({ ...base, settings: { ...DEFAULT_SETTINGS, surprises: false } });
    expect(off.settings.surprises).toBe(false);
  });
});

describe('helpers', () => {
  it('clampDays keeps the multi-day view between 2 and 7', () => {
    expect(clampDays(1)).toBe(2);
    expect(clampDays(4.4)).toBe(4);
    expect(clampDays(Number.NaN)).toBe(3);
  });

  it('initials', () => {
    expect(initials('Lena')).toBe('LE');
    expect(initials('Anna Maria Schmidt')).toBe('AS');
    expect(initials('  ')).toBe('?');
  });
});

describe('idleResetApplies', () => {
  it('returns to the overview on the wall by default and on phones only when switched on', () => {
    expect(idleResetApplies({ idleResetMinutes: 3, idleResetPhone: false }, false)).toBe(true);
    expect(idleResetApplies({ idleResetMinutes: 3, idleResetPhone: false }, true)).toBe(false);
    expect(idleResetApplies({ idleResetMinutes: 3, idleResetPhone: true }, true)).toBe(true);
    expect(idleResetApplies({ idleResetMinutes: 0, idleResetPhone: true }, true)).toBe(false);
  });
});
