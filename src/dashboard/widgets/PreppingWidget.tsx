import { t, useLanguage } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { useNinaAlerts } from '../../lib/nina';
import { usePersisted } from '../../lib/persisted';
import { requestPrepTarget, type PrepTarget } from '../../lib/prepNav';
import { computeReadiness, expiringItems, preppingSettingsStore, preppingStore } from '../../lib/prepping';
import { useStore } from '../../store';
import { Head, useDash, type WidgetProps } from './shared';

export function PreppingWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const { members } = useStore();
  const live = usePersisted(preppingStore);
  const prefs = usePersisted(preppingSettingsStore);
  const now = useToday();
  const { state, settings } = preview?.prepping ?? { state: live, settings: prefs };
  const lang = useLanguage();
  const { alerts, loading, failed, at } = useNinaAlerts(!preview && Boolean(settings.ninaEnabled), settings.ninaArs, lang);
  const refDate = preview?.now ?? now;
  const checklistEnabled = settings.features.checklist;
  const items = checklistEnabled ? state.items : [];
  const due = expiringItems(items, refDate, settings.expiryWarnDays);
  const low = items.filter((i) => i.quantity < i.target);
  const readiness = computeReadiness(state, settings, Math.max(1, members.length), refDate);
  const alertText = loading
    ? t('prepping.loading')
    : failed
      ? at
        ? t('prepping.stale')
        : t('prepping.ninaOffline')
      : alerts.length
        ? t('prepping.alerts', { n: alerts.length })
        : t('prepping.ninaAllClear');
  const tall = size === 'l' || size === 't';
  const action = (target: PrepTarget, title: string, detail?: string, warning = false) => (
    <button
      type="button"
      className={warning ? 'w-prep-warning' : ''}
      onClick={(e) => {
        e.stopPropagation();
        if (preview) return;
        requestPrepTarget(target);
        openModule('prepping');
      }}
    >
      <strong>{title} ›</strong>
      {detail && <small>{detail}</small>}
    </button>
  );
  return (
    <div className="w-prep">
      <Head title={t('nav.prepping')} />
      <div className="w-prep-body">
        {settings.ninaEnabled &&
          action(
            'dashboard',
            alertText,
            [settings.ninaRegionName || settings.ninaArs, at && fmt(new Date(at), { hour: '2-digit', minute: '2-digit' })]
              .filter(Boolean)
              .join(' · '),
            failed || alerts.length > 0,
          )}
        {due.length > 0 &&
          action(
            'expiring',
            t('prepping.reviewDates', { n: due.length }),
            size === 's'
              ? undefined
              : due
                  .slice(0, tall ? 2 : 1)
                  .map((i) => i.name)
                  .join(' · '),
          )}
        {low.length > 0 &&
          (!due.length || tall) &&
          action('low', t('prepping.stockLowBadge', { n: low.length }), tall ? low[0].name : undefined)}
        {!low.length &&
          !due.length &&
          (checklistEnabled
            ? action(
                'checklist',
                t('prepping.tabs.checklist'),
                readiness.checklistDone > 0 || items.length > 0
                  ? t('prepping.checklistProgress', { done: readiness.checklistDone, total: readiness.checklistTotal })
                  : t('prepping.widgetEmpty'),
              )
            : action('dashboard', t('prepping.tabs.dashboard')))}
      </div>
    </div>
  );
}
