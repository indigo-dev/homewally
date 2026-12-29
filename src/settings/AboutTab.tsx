import pkg from '../../package.json';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { requestOnboardingOpen } from '../lib/onboarding';
import { platform } from '../native/platform';
import { Group } from './controls';

export const ABOUT_LINKS = {
  repo: 'https://github.com/indigo-dev/homewally',
  issues: 'https://github.com/indigo-dev/homewally/issues',
  miniApps: 'https://github.com/indigo-dev/homewally/blob/main/docs/WAPPS.md',
  privacy: './privacy.html',
  license: 'https://github.com/indigo-dev/homewally/blob/main/LICENSE',
  thirdParty: 'https://github.com/indigo-dev/homewally/blob/main/THIRD_PARTY_NOTICES.md',
} as const;

export const APP_VERSION = pkg.version;

/** Settings -> About HomeWally: app vision, developer story, open platform & community links. */
export function AboutTab() {
  const platformLabel = t(
    (
      {
        android: 'settings.about.platformAndroid',
        web: 'settings.about.platformWeb',
        ios: 'settings.about.platformIOS',
        windows: 'settings.about.platformWindows',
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
              <span className="about-badge accent">{t('settings.about.openSource')}</span>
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
          <a className="about-link-card" href={ABOUT_LINKS.repo} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              💻
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.repoTitle')}</strong>
              <small>{t('settings.about.links.repoHint')}</small>
            </span>
            <span className="about-link-arrow" aria-hidden>
              ↗
            </span>
          </a>

          <a className="about-link-card" href={ABOUT_LINKS.issues} target="_blank" rel="noreferrer">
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

          <a className="about-link-card" href={ABOUT_LINKS.miniApps} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              🧩
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.miniAppsTitle')}</strong>
              <small>{t('settings.about.links.miniAppsHint')}</small>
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

          <a className="about-link-card" href={ABOUT_LINKS.license} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              📄
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.licenseTitle')}</strong>
              <small>{t('settings.about.links.licenseHint')}</small>
            </span>
            <span className="about-link-arrow" aria-hidden>
              ↗
            </span>
          </a>

          <a className="about-link-card" href={ABOUT_LINKS.thirdParty} target="_blank" rel="noreferrer">
            <span className="about-link-icon" aria-hidden>
              📚
            </span>
            <span className="about-link-body">
              <strong>{t('settings.about.links.thirdPartyTitle')}</strong>
              <small>{t('settings.about.links.thirdPartyHint')}</small>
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
