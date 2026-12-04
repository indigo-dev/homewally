import { useState, type CSSProperties } from 'react';
import type { Settings } from '../types';
import { t } from '../i18n';
import { useStore } from '../store';
import { CONCEPT_ACCENTS, DEFAULT_CONCEPT_ACCENT, DEFAULT_ROBOT_ACCENT, ROBOT_ACCENTS } from '../lib/colors';
import { UI_STYLES } from '../lib/config';
import { haptic } from '../lib/haptics';
import { applyPersona, type PersonaTemplate } from '../lib/personas';
import { playSound } from '../lib/sounds';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PersonaPicker } from '../components/PersonaPicker';
import { Group } from './controls';

/** Core app design settings: Persona templates, light/dark appearance, overall UI style and style-specific accent colour. */
export function DesignTab() {
  const { settings, updateSettings } = useStore();
  const [pendingPersona, setPendingPersona] = useState<PersonaTemplate | null>(null);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);
  const accentStyle = settings.style === 'flow' ? 'flow' : settings.style === 'robot' ? 'robot' : null;
  const presets = accentStyle === 'flow' ? CONCEPT_ACCENTS : ROBOT_ACCENTS;
  const fallbackAccent = accentStyle === 'flow' ? DEFAULT_CONCEPT_ACCENT : DEFAULT_ROBOT_ACCENT;
  const activeAccent = (accentStyle === 'flow' ? settings.conceptAccent : settings.robotAccent).toLowerCase();
  const isPreset = presets.some((c) => c === activeAccent);
  const setStyleAccent = (color: string) => updateSettings(accentStyle === 'flow' ? { conceptAccent: color } : { robotAccent: color });
  const defaultLabel = accentStyle === 'flow' ? t('settings.design.accentDefaultRed') : t('settings.design.accentDefaultLime');
  const accentNote = accentStyle === 'flow' ? t('settings.design.accentNoteConcept') : t('settings.design.accentNoteRobot');

  return (
    <div className="form design-tab">
      <Group title={t('personas.sectionTitle')} note={t('personas.sectionNote')}>
        {appliedLabel && <div className="persona-toast">✓ {t('personas.appliedToast', { name: appliedLabel })}</div>}
        <PersonaPicker
          onSelect={(p) => {
            haptic('tap');
            setPendingPersona(p);
          }}
        />
      </Group>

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
                style={
                  s.id === 'robot'
                    ? ({ '--robot-preview-accent': settings.robotAccent.toLowerCase() } as CSSProperties)
                    : s.id === 'flow'
                      ? ({ '--flow-preview-accent': settings.conceptAccent.toLowerCase() } as CSSProperties)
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
      {pendingPersona && (
        <ConfirmDialog
          title={t('personas.confirmTitle', { name: t(`personas.${pendingPersona.id}.title`) })}
          confirmLabel={t('personas.applyBtn')}
          onConfirm={() => {
            applyPersona(pendingPersona.id, updateSettings);
            playSound('eventSaved');
            haptic('tap');
            setAppliedLabel(t(`personas.${pendingPersona.id}.title`));
            setPendingPersona(null);
          }}
          onClose={() => setPendingPersona(null)}
        >
          <p>{t('personas.confirmBody')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
