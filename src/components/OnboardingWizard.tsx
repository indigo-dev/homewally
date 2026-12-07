import { useState } from 'react';
import { t, useLanguage, type LanguageSetting } from '../i18n';
import { PALETTE, configStore, newMember } from '../lib/config';
import { haptic } from '../lib/haptics';
import { isDemoId } from '../lib/id';
import { applyPersona, type PersonaId } from '../lib/personas';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Settings } from '../types';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { PersonaPicker } from './PersonaPicker';
import './onboardingWizard.css';

interface Props {
  onClose: () => void;
}

const QUICK_EMOJIS = ['👩', '👨', '👧', '👦', '👵', '👴', '🧑', '🦊', '🐱', '🚀'];
const STEP_KEYS = ['onboarding.steps.s0', 'onboarding.steps.s1', 'onboarding.steps.s2', 'onboarding.steps.s3'] as const;
const TOTAL_STEPS = STEP_KEYS.length;

export function OnboardingWizard({ onClose }: Props) {
  const { config, settings, updateSettings, removeMember } = useStore();
  useLanguage();
  const [step, setStep] = useState(0);
  const [selectedPersona, setSelectedPersona] = useState<PersonaId | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('🧑');

  const realMembers = config.members.filter((m) => !isDemoId(m.id));
  const shownMembers = realMembers.length > 0 ? realMembers : config.members;

  const addQuickPerson = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    haptic('tap');
    playSound('eventSaved');
    configStore.set((cur) => {
      // Replace demo members on first real person added
      const base = cur.members.every((m) => isDemoId(m.id)) ? [] : cur.members;
      const m = newMember(base);
      const color = PALETTE[base.length % PALETTE.length];
      return {
        ...cur,
        members: [...base, { ...m, name, color, avatar: { type: 'emoji', value: newEmoji } }],
      };
    });
    setNewName('');
    setNewEmoji(QUICK_EMOJIS[(shownMembers.length + 1) % QUICK_EMOJIS.length]);
  };

  const removeQuickPerson = (id: string) => {
    haptic('tap');
    removeMember(id);
  };

  const finish = () => {
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('onboarding.title')}>
      <div className="modal ob-modal">
        <header className="ob-head">
          <div className="ob-stepper" role="tablist" aria-label={t('onboarding.title')}>
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={step === idx}
                className={`ob-step-pill ${step === idx ? 'active' : step > idx ? 'done' : ''}`}
                onClick={() => {
                  haptic('tap');
                  setStep(idx);
                }}
              >
                <span className="ob-step-num">{step > idx ? '✓' : idx + 1}</span>
                <span className="ob-step-label">{t(STEP_KEYS[idx])}</span>
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>

        <div className="ob-body">
          {step === 0 && (
            <div className="ob-slide">
              <div className="ob-hero">
                <img src="./icon.svg" alt="" width={68} height={68} className="ob-logo" draggable={false} />
                <div>
                  <h2>{t('onboarding.welcomeTitle')}</h2>
                  <p className="muted">{t('onboarding.welcomeSub')}</p>
                </div>
              </div>

              <div className="ob-pillars">
                <div className="ob-pillar">
                  <span>🖥️</span>
                  <div>
                    <strong>{t('onboarding.p1Title')}</strong>
                    <small className="muted">{t('onboarding.p1Body')}</small>
                  </div>
                </div>
                <div className="ob-pillar">
                  <span>🔒</span>
                  <div>
                    <strong>{t('onboarding.p2Title')}</strong>
                    <small className="muted">{t('onboarding.p2Body')}</small>
                  </div>
                </div>
                <div className="ob-pillar">
                  <span>🧩</span>
                  <div>
                    <strong>{t('onboarding.p3Title')}</strong>
                    <small className="muted">{t('onboarding.p3Body')}</small>
                  </div>
                </div>
              </div>

              <div className="ob-quick-prefs">
                <div className="ob-pref-group">
                  <span className="muted small">{t('onboarding.languageLabel')}</span>
                  <div className="ob-seg">
                    {(['auto', 'de', 'en'] as LanguageSetting[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        className={`ob-seg-btn ${settings.language === lang ? 'on' : ''}`}
                        onClick={() => updateSettings({ language: lang })}
                      >
                        {lang === 'auto' ? 'Auto' : lang === 'de' ? 'Deutsch' : 'English'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="ob-slide">
              <div className="ob-persona-head">
                <div className="ob-slide-head">
                  <h2>{t('onboarding.personaTitle')}</h2>
                  <p className="muted">{t('onboarding.personaSub')}</p>
                </div>
                <div className="ob-pref-group ob-theme-pick">
                  <span className="muted small">{t('settings.design.lightDark')}</span>
                  <div className="ob-seg">
                    {(['auto', 'light', 'dark'] as Settings['theme'][]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`ob-seg-btn ${settings.theme === mode ? 'on' : ''}`}
                        onClick={() => updateSettings({ theme: mode })}
                      >
                        {t(`settings.design.themes.${mode}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <PersonaPicker
                compact
                selectedId={selectedPersona}
                onSelect={(p) => {
                  haptic('tap');
                  playSound('eventSaved');
                  setSelectedPersona(p.id);
                  applyPersona(p.id, updateSettings);
                }}
              />
            </div>
          )}

          {step === 2 && (
            <div className="ob-slide">
              <div className="ob-slide-head">
                <h2>{t('onboarding.peopleTitle')}</h2>
                <p className="muted">{t('onboarding.peopleSub')}</p>
              </div>

              <form className="ob-add-person" onSubmit={addQuickPerson}>
                <div className="ob-emoji-row">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className={`ob-emoji-btn ${newEmoji === em ? 'on' : ''}`}
                      onClick={() => setNewEmoji(em)}
                      aria-pressed={newEmoji === em}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="ob-add-row">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t('onboarding.personPlaceholder')}
                  />
                  <button type="submit" className="btn primary" disabled={!newName.trim()}>
                    {t('common.add')}
                  </button>
                </div>
              </form>

              <div className="ob-members-list">
                {shownMembers.map((m) => (
                  <div
                    key={m.id}
                    className="ob-member-chip"
                    style={{ borderColor: m.color, background: `color-mix(in srgb, ${m.color} 12%, var(--surface-2))` }}
                  >
                    <Avatar member={m} size={28} />
                    <strong>{m.name}</strong>
                    {isDemoId(m.id) && <span className="ob-demo-tag">Demo</span>}
                    {!isDemoId(m.id) && (
                      <button
                        type="button"
                        className="ob-member-del"
                        aria-label={t('common.delete')}
                        onClick={() => removeQuickPerson(m.id)}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <small className="muted">{t('onboarding.peopleHint')}</small>
            </div>
          )}

          {step === 3 && (
            <div className="ob-slide">
              <div className="ob-slide-head">
                <h2>{t('onboarding.tourTitle')}</h2>
                <p className="muted">{t('onboarding.tourSub')}</p>
              </div>
              <div className="ob-tour-grid">
                <div className="ob-tour-card">
                  <span className="ob-tour-icon">✏️</span>
                  <strong>{t('onboarding.tour1Title')}</strong>
                  <p className="muted small">{t('onboarding.tour1Body')}</p>
                </div>
                <div className="ob-tour-card">
                  <span className="ob-tour-icon">👥</span>
                  <strong>{t('onboarding.tour2Title')}</strong>
                  <p className="muted small">{t('onboarding.tour2Body')}</p>
                </div>
                <div className="ob-tour-card">
                  <span className="ob-tour-icon">🧩</span>
                  <strong>{t('onboarding.tour3Title')}</strong>
                  <p className="muted small">{t('onboarding.tour3Body')}</p>
                </div>
                <div className="ob-tour-card">
                  <span className="ob-tour-icon">🎙️</span>
                  <strong>{t('onboarding.tour4Title')}</strong>
                  <p className="muted small">{t('onboarding.tour4Body')}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="ob-foot">
          {step > 0 ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setStep((s) => Math.max(0, s - 1));
              }}
            >
              ← {t('onboarding.back')}
            </button>
          ) : (
            <button type="button" className="btn ghost" onClick={onClose}>
              {t('onboarding.skip')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                haptic('tap');
                setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
              }}
            >
              {t('onboarding.next')} →
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={finish}>
              🚀 {t('onboarding.finish')}
            </button>
          )}
        </footer>
      </div>
    </Modal>
  );
}
