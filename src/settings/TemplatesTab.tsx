import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { PersonaPicker } from '../components/PersonaPicker';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { applyPersona, type PersonaTemplate } from '../lib/personas';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';

/** Settings -> Templates (Personas): one-tap household presets for style, Mini-Apps, and dashboard layout. */
export function TemplatesTab() {
  const { updateSettings } = useStore();
  const [pendingPersona, setPendingPersona] = useState<PersonaTemplate | null>(null);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!appliedLabel) return;
    const id = window.setTimeout(() => setAppliedLabel(null), 3400);
    return () => window.clearTimeout(id);
  }, [appliedLabel]);

  return (
    <div className="form templates-tab">
      <section className="tpl-intro-card">
        <div className="tpl-intro-head">
          <span className="tpl-intro-orb" aria-hidden>
            ✨
          </span>
          <div>
            <h4>{t('personas.introTitle')}</h4>
            <p className="muted">{t('personas.introBody')}</p>
          </div>
        </div>
        <div className="tpl-intro-pills">
          <span className="tpl-intro-pill">🎨 {t('personas.scopeDesign')}</span>
          <span className="tpl-intro-pill">🧩 {t('personas.scopeMiniApps')}</span>
          <span className="tpl-intro-pill">🏠 {t('personas.scopeDashboard')}</span>
          <span className="tpl-intro-pill ok">🔒 {t('personas.scopeSafe')}</span>
        </div>
      </section>

      {appliedLabel && (
        <OverlayToast tone="ok" onClose={() => setAppliedLabel(null)}>
          {t('personas.appliedToast', { name: appliedLabel })}
        </OverlayToast>
      )}

      <PersonaPicker
        onSelect={(p) => {
          haptic('tap');
          setPendingPersona(p);
        }}
      />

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
