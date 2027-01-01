import type { CSSProperties } from 'react';
import { GlyphIcon } from '../components/Icon';
import type { Settings } from '../types';
import { t } from '../i18n';
import { useStore } from '../store';
import {
  CONCEPT_ACCENTS,
  DEFAULT_CONCEPT_ACCENT,
  DEFAULT_MINIMUM_ACCENT,
  DEFAULT_ROBOT_ACCENT,
  MINIMUM_ACCENTS,
  ROBOT_ACCENTS,
} from '../lib/colors';
import { normalizeInstalledStyles, UI_STYLES } from '../lib/config';
import { Group, Row, Switch } from './controls';
import { SymbolPicker } from './SymbolPicker';

/** Core app design settings: light/dark appearance, installed UI styles and style-specific accent colour. */
export function DesignTab({ onOpenDesignStore }: { onOpenDesignStore?: () => void }) {
  const { settings, updateSettings } = useStore();
  const installedSet = new Set(normalizeInstalledStyles(settings.installedStyles));
  const installedStyles = UI_STYLES.filter((s) => installedSet.has(s.id));
  const hasMoreInStore = installedStyles.length < UI_STYLES.length;
  const accentStyle =
    settings.style === 'flow' ? 'flow' : settings.style === 'robot' ? 'robot' : settings.style === 'minimum' ? 'minimum' : null;
  const presets = accentStyle === 'flow' ? CONCEPT_ACCENTS : accentStyle === 'minimum' ? MINIMUM_ACCENTS : ROBOT_ACCENTS;
  const fallbackAccent =
    accentStyle === 'flow' ? DEFAULT_CONCEPT_ACCENT : accentStyle === 'minimum' ? DEFAULT_MINIMUM_ACCENT : DEFAULT_ROBOT_ACCENT;
  const activeAccent = (
    accentStyle === 'flow' ? settings.conceptAccent : accentStyle === 'minimum' ? settings.minimumAccent : settings.robotAccent
  ).toLowerCase();
  const isPreset = presets.some((c) => c === activeAccent);
  const setStyleAccent = (color: string) =>
    updateSettings(
      accentStyle === 'flow' ? { conceptAccent: color } : accentStyle === 'minimum' ? { minimumAccent: color } : { robotAccent: color },
    );
  const defaultLabel = accentStyle === 'robot' ? t('settings.design.accentDefaultLime') : t('settings.design.accentDefaultRed');
  const accentNote =
    accentStyle === 'flow'
      ? t('settings.design.accentNoteConcept')
      : accentStyle === 'minimum'
        ? t('settings.design.accentNoteMinimum')
        : t('settings.design.accentNoteRobot');

  return (
    <div className="form design-tab">
      <Group title={t('settings.design.lightDark')}>
        <div className="pick-grid three" role="radiogroup" aria-label={t('settings.design.lightDark')}>
          {(
            [
              ['auto', t('settings.design.themes.auto'), t('settings.design.themes.autoNote')],
              ['light', t('settings.design.themes.light'), t('settings.design.themes.lightNote')],
              ['dark', t('settings.design.themes.dark'), t('settings.design.themes.darkNote')],
            ] as [Settings['theme'], string, string][]
          ).map(([id, label, note]) => (
            <button
              key={id}
              role="radio"
              aria-checked={settings.theme === id}
              className={`pick-card ${settings.theme === id ? 'on' : ''}`}
              onClick={() => updateSettings({ theme: id })}
            >
              <span className={`mode-thumb mode-${id}`} aria-hidden>
                <i />
                <i />
              </span>
              <span className="pick-label">{label}</span>
              <span className="pick-note">{note}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group title={t('settings.design.style')} note={t('settings.design.storeNote')}>
        <div className="pick-grid" role="radiogroup" aria-label={t('settings.design.style')}>
          {installedStyles.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={settings.style === s.id}
              className={`pick-card ${settings.style === s.id ? 'on' : ''}`}
              onClick={() => updateSettings({ style: s.id })}
            >
              <span
                className={`style-thumb st-${s.id}`}
                style={
                  s.id === 'robot'
                    ? ({ '--robot-preview-accent': settings.robotAccent.toLowerCase() } as CSSProperties)
                    : s.id === 'flow'
                      ? ({ '--flow-preview-accent': settings.conceptAccent.toLowerCase() } as CSSProperties)
                      : s.id === 'minimum'
                        ? ({ '--minimum-preview-accent': settings.minimumAccent.toLowerCase() } as CSSProperties)
                        : undefined
                }
                aria-hidden
              >
                <i className="st-bar" />
                <i className="st-a" />
                <i className="st-b" />
                <i className="st-c" />
              </span>
              <span className="pick-label">{s.label}</span>
              <span className="pick-note">{s.note}</span>
            </button>
          ))}
          {onOpenDesignStore && (
            <button type="button" className="pick-card pick-card-store" onClick={onOpenDesignStore}>
              <span className="pick-store-orb" aria-hidden>
                <GlyphIcon glyph="+" name="wappStore" />
              </span>
              <span className="pick-label">{t(hasMoreInStore ? 'settings.design.moreInStore' : 'settings.design.manageInStore')}</span>
              <span className="pick-note">{t('wappsStore.title')}</span>
            </button>
          )}
        </div>
      </Group>

      {accentStyle && (
        <Group title={t('settings.design.accent')} note={accentNote}>
          <div className="design-accent-row">
            <div className="swatches" role="radiogroup" aria-label={t('settings.design.accent')}>
              {presets.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={activeAccent === c}
                  className={`swatch ${activeAccent === c ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => setStyleAccent(c)}
                  aria-label={i === 0 ? defaultLabel : t('settings.design.accentN', { n: i + 1 })}
                  title={i === 0 ? defaultLabel : undefined}
                />
              ))}
              <label
                className={`swatch custom ${isPreset ? '' : 'on'}`}
                style={{ background: isPreset ? undefined : activeAccent }}
                title={t('common.ownColor')}
                aria-label={t('common.ownColor')}
              >
                <input type="color" value={activeAccent} onChange={(e) => setStyleAccent(e.target.value)} />+
              </label>
            </div>
            {activeAccent !== fallbackAccent && (
              <button type="button" className="btn ghost" onClick={() => setStyleAccent(fallbackAccent)}>
                {defaultLabel}
              </button>
            )}
          </div>
        </Group>
      )}

      <Group title={t('settings.design.symbols')} note={t('settings.design.symbolsNote')}>
        <SymbolPicker value={settings.symbols} onChange={(symbols) => updateSettings({ symbols })} />
      </Group>

      <Group>
        <div className="set-card">
          <Row label={t('settings.device.surprises')} hint={t('settings.device.surprisesHint')}>
            <Switch
              checked={settings.surprises}
              onChange={(surprises) => updateSettings({ surprises })}
              label={t('settings.device.surprises')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}
