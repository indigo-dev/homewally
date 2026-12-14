import pkg from '../../package.json';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { requestOnboardingOpen } from '../lib/onboarding';
import { platform } from '../native/platform';
import { Group } from './controls';

export const ABOUT_LINKS = {
  support: 'mailto:dj.lenz@gmail.com',
  privacy: './privacy.html',
} as const;

export const APP_VERSION = pkg.version;

/** Settings -> About HomeWally: app vision, developer story, support & privacy. */
export function AboutTab() {
  const platformLabel = t(
    (
      {
        android: 'settings.about.platformAndroid',
        ios: 'settings.about.platformIOS',
        windows: 'settings.about.platformWindows',
        web: 'settings.about.platformWeb',
      } as const
    )[platform],
  );

  return (
    <div className="about-tab">
      <section className="about-hero">
        <img className="about-logo" src="./icon.svg" alt="" width={64} height={64} draggable={false} />
        <div className="about-hero-text">
          <div className="about-hero-title">
            <h4>{t('app.title')}</h4>
            <div className="about-badges">
              <span className="about-badge">v{APP_VERSION}</span>
              <span className="about-badge">{platformLabel}</span>
            </div>
          </div>
          <p className="about-tagline">{t('app.tagline')}</p>
          <p className="about-slogan muted">{t('app.slogan')}</p>
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                haptic('tap');
                requestOnboardingOpen();
              }}
            >
              ✨ {t('onboarding.reopenBtn')}
            </button>
          </div>
        </div>
      </section>

      <div className="about-pillars">
        <article className="about-pillar">
          <span className="about-pillar-icon" aria-hidden>
            🔒
          </span>
          <div>
            <strong>{t('settings.about.pillars.privacyTitle')}</strong>
            <p>{t('settings.about.pillars.privacyBody')}</p>
          </div>
        </article>
        <article className="about-pillar">
          <span className="about-pillar-icon" aria-hidden>
            🧩
          </span>
          <div>
            <strong>{t('settings.about.pillars.platformTitle')}</strong>
            <p>{t('settings.about.pillars.platformBody')}</p>
          </div>
        </article>
        <article className="about-pillar">
          <span className="about-pillar-icon" aria-hidden>
            💚
          </span>
          <div>
            <strong>{t('settings.about.pillars.openTitle')}</strong>
            <p>{t('settings.about.pillars.openBody')}</p>
          </div>
        </article>
      </div>

      <Group title={t('settings.about.visionTitle')}>
        <div className="about-prose">
          <p>{t('settings.about.visionBody1')}</p>
          <p>{t('settings.about.visionBody2')}</p>
        </div>
      </Group>

      <Group title={t('settings.about.developerTitle')}>
        <div className="about-prose">
          <p>{t('settings.about.developerBody1')}</p>
          <p>{t('settings.about.developerBody2')}</p>
          <p className="about-signoff">{t('settings.about.developerSignoff')}</p>
        </div>
      </Group>

      <Group title={t('settings.about.contributeTitle')} note={t('settings.about.contributeNote')}>
        <div className="about-links">
          <a className="about-link-card" href={ABOUT_LINKS.support} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              💡
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.issuesTitle')}</strong>
              <small>{t('settings.about.links.issuesHint')}</small>
            </span>
            <span className="about-link-arrow" aria-hidden>
              ↗
            </span>
          </a>

          <a className="about-link-card" href={ABOUT_LINKS.privacy} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              🛡️
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.privacyTitle')}</strong>
              <small>{t('settings.about.links.privacyHint')}</small>
            </span>
            <span className="about-link-arrow" aria-hidden>
              ↗
            </span>
          </a>
        </div>
      </Group>
    </div>
  );
}
