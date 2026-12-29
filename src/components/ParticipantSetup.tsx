import { t } from '../i18n';
export function ParticipantSetup({ onSettings }: { onSettings: () => void }) {
  return (
    <section className="participant-setup">
      <p>{t('settings.miniApps.noParticipants')}</p>
      <button className="btn primary" onClick={onSettings}>
        {t('settings.miniApps.chooseParticipants')}
      </button>
    </section>
  );
}
