import type { MouseEvent } from 'react';
import { t, useLanguage } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { useNinaAlerts } from '../../lib/nina';
import { usePersisted } from '../../lib/persisted';
import { prepOutlook } from '../../lib/prepAreas';
import { requestPrepTarget, type PrepTarget } from '../../lib/prepNav';
import { expiringItems, preppingSettingsStore, preppingStore } from '../../lib/prepping';
import { PrepHouse } from '../../prepping/PrepHouse';
import { areaStatus, outlookText } from '../../prepping/wording';
import { useStore } from '../../store';
import { Figure, Head, useDash, type WidgetProps } from './shared';

/** How long the household gets by. An official warning always comes first. */
export function PreppingWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const { members } = useStore();
  const live = usePersisted(preppingStore);
  const prefs = usePersisted(preppingSettingsStore);
  const now = useToday();
  const { state, settings } = preview?.prepping ?? { state: live, settings: prefs };
  const { alerts, failed, at } = useNinaAlerts(!preview && Boolean(settings.ninaEnabled), settings.ninaArs, useLanguage());
  const today = preview?.now ?? now;
  const open = (target: PrepTarget) => (e: MouseEvent) => {
    e.stopPropagation();
    if (preview) return;
    requestPrepTarget(target);
    openModule('prepping');
  };
  const warning = settings.ninaEnabled && (alerts.length > 0 || failed);
  const outlook = prepOutlook(state, settings, members.length, today);
  const { title, hint } = outlookText(outlook);
  const due = settings.features.stock ? expiringItems(state.items, today, settings.expiryWarnDays) : [];
  const big = size === 'l' || size === 't';
  const note = outlook.days >= outlook.targetDays ? t('prepping.goalReached') : t(`prepping.outlook.first.${outlook.first}`);
  const days = t('prepping.dayMark', { n: outlook.days });
  const figure = size === 's' && settings.features.stock && !warning && !outlook.empty;
  return (
    <div className={`w-prep w-prep-${size}`}>
      <Head title={t('nav.prepping')} />
      <div className={`w-prep-body ${figure ? 'figure' : ''}`}>
        {warning && (
          <button type="button" className={`w-prep-warning ${alerts.length ? 'alert' : ''}`} onClick={open('emergency')}>
            <strong>
              {alerts.length ? t('prepping.alerts', { n: alerts.length }) : t(at ? 'prepping.stale' : 'prepping.ninaOffline')}
            </strong>
            <small>
              {[settings.ninaRegionName || settings.ninaArs, at && fmt(new Date(at), { hour: '2-digit', minute: '2-digit' })]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </button>
        )}
        {!settings.features.stock ? (
          <button type="button" className="w-prep-main" onClick={open('emergency')}>
            <strong>{t('prepping.tabs.emergency')}</strong>
          </button>
        ) : figure ? (
          <button type="button" className="w-prep-main" onClick={open('days')}>
            <Figure
              value={
                <>
                  {outlook.days} <small>{days.replace(String(outlook.days), '').trim()}</small>
                </>
              }
              label={note}
            />
          </button>
        ) : size === 's' ? (
          !(warning && alerts.length) && (
            <button type="button" className="w-prep-main" onClick={open('days')}>
              {outlook.empty ? (
                <strong>{t('prepping.startStock')}</strong>
              ) : (
                <>
                  <strong className="w-prep-big">{days}</strong>
                  <small>{note}</small>
                </>
              )}
            </button>
          )
        ) : (
          <>
            <button type="button" className="w-prep-main" onClick={open('days')}>
              <span>
                <strong>{title}</strong>
                {!warning && <small>{hint}</small>}
              </span>
              {!(warning && size === 'm') && <PrepHouse outlook={outlook} />}
            </button>
            {size === 'l' && !outlook.empty && (
              <ul className="w-prep-areas">
                {outlook.areas.map((area) => (
                  <li key={area.id}>
                    <span>{t(`prepping.areas.${area.id}.room`)}</span>
                    <strong>{areaStatus(area)}</strong>
                  </li>
                ))}
              </ul>
            )}
            {big && due.length > 0 && (
              <button type="button" className="w-prep-due" onClick={open('places')}>
                <strong>{t('prepping.useSoon')}</strong>
                <small>
                  {due
                    .slice(0, 2)
                    .map((i) => i.name)
                    .join(' · ')}
                </small>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
