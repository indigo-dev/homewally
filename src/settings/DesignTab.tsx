import type { CSSProperties } from 'react';
import type { Settings } from '../types';
import { t } from '../i18n';
import { useStore } from '../store';
import { DEFAULT_ROBOT_ACCENT, ROBOT_ACCENTS } from '../lib/colors';
import { UI_STYLES } from '../lib/config';
import { Group } from './controls';

/** Core app design settings: light/dark appearance, overall UI style and style-specific accent colour. */
export function DesignTab() {
  const { settings, updateSettings } = useStore();
  const accent = settings.robotAccent.toLowerCase();
  const isPreset = ROBOT_ACCENTS.some((c) => c === accent);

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

      <Group title={t('settings.design.style')}>
        <div className="pick-grid" role="radiogroup" aria-label={t('settings.design.style')}>
          {UI_STYLES.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={settings.style === s.id}
              className={`pick-card ${settings.style === s.id ? 'on' : ''}`}
              onClick={() => updateSettings({ style: s.id })}
            >
              <span
                className={`style-thumb st-${s.id}`}
                style={s.id === 'robot' ? ({ '--robot-preview-accent': accent } as CSSProperties) : undefined}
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
        </div>
      </Group>

      {settings.style === 'robot' && (
        <Group title={t('settings.design.accent')} note={t('settings.design.accentNote')}>
          <div className="design-accent-row">
            <div className="swatches" role="radiogroup" aria-label={t('settings.design.accent')}>
              {ROBOT_ACCENTS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={accent === c}
                  className={`swatch ${accent === c ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => updateSettings({ robotAccent: c })}
                  aria-label={i === 0 ? t('settings.design.accentDefault') : t('settings.design.accentN', { n: i + 1 })}
                  title={i === 0 ? t('settings.design.accentDefault') : undefined}
                />
              ))}
              <label
                className={`swatch custom ${isPreset ? '' : 'on'}`}
                style={{ background: isPreset ? undefined : accent }}
                title={t('common.ownColor')}
                aria-label={t('common.ownColor')}
              >
                <input type="color" value={accent} onChange={(e) => updateSettings({ robotAccent: e.target.value })} />+
              </label>
            </div>
            {accent !== DEFAULT_ROBOT_ACCENT && (
              <button type="button" className="btn ghost" onClick={() => updateSettings({ robotAccent: DEFAULT_ROBOT_ACCENT })}>
                {t('settings.design.accentDefault')}
              </button>
            )}
          </div>
        </Group>
      )}
    </div>
  );
}
