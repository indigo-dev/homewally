import { useMemo } from 'react';
import { t, useLanguage } from '../../i18n';
import { useToday } from '../../lib/clock';
import { useNinaAlerts } from '../../lib/nina';
import { usePersisted } from '../../lib/persisted';
import {
  PREP_CATEGORY_COLORS,
  computeReadiness,
  daysUntilExpiry,
  expiryStatusOf,
  preppingSettingsStore,
  preppingStore,
  type PreppingSettings,
  type PreppingState,
} from '../../lib/prepping';
import { BUILTIN_PREP_CHECKLIST_COUNT } from '../../lib/preppingCatalog';
import { PrepIcon } from '../../prepping/PrepIcon';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function PreppingWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const { members } = useStore();
  if (preview) {
    return (
      <PreppingView
        size={size}
        state={preview.prepping.state}
        settings={preview.prepping.settings}
        memberCount={preview.finance.members.length}
        today={preview.now}
        onOpen={() => openModule('prepping')}
      />
    );
  }
  return <PreppingLive size={size} memberCount={members.length} />;
}

function PreppingLive({ size, memberCount }: { size: WidgetProps['size']; memberCount: number }) {
  const { openModule } = useDash();
  const lang = useLanguage();
  const state = usePersisted(preppingStore);
  const settings = usePersisted(preppingSettingsStore);
  const today = useToday();
  const { alerts: ninaAlerts } = useNinaAlerts(Boolean(settings.ninaEnabled), settings.ninaArs, lang);
  return (
    <PreppingView
      size={size}
      state={state}
      settings={settings}
      memberCount={memberCount}
      today={today}
      ninaAlertCount={ninaAlerts.length}
      onOpen={() => openModule('prepping')}
    />
  );
}

function PreppingView({
  size,
  state,
  settings,
  memberCount,
  today,
  ninaAlertCount = 0,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: PreppingState;
  settings: PreppingSettings;
  memberCount: number;
  today: Date;
  ninaAlertCount?: number;
  onOpen: () => void;
}) {
  const readiness = useMemo(
    () => computeReadiness(state, settings, memberCount, BUILTIN_PREP_CHECKLIST_COUNT, today),
    [state, settings, memberCount, today],
  );

  const attentionItems = useMemo(() => {
    const scored = state.items
      .map((item) => {
        const st = expiryStatusOf(item, today, settings.expiryWarnDays);
        const days = item.expiresAt ? daysUntilExpiry(item.expiresAt, today) : null;
        const low = item.quantity < item.target;
        const prio = st === 'expired' ? 0 : st === 'soon' ? 1 : low ? 2 : 3;
        return { item, st, days, low, prio };
      })
      .filter((x) => x.prio < 3)
      .sort((a, b) => a.prio - b.prio || (a.days ?? 9999) - (b.days ?? 9999));
    return scored.slice(0, size === 't' ? 3 : 4);
  }, [state.items, today, settings.expiryWarnDays, size]);

  const hasData = state.items.length > 0 || state.checkedIds.length > 0 || state.customChecklist.length > 0;
  if (!hasData) {
    return (
      <div className="w-prep">
        <Head icon="🛡️" iconName="prepping" title={t('nav.prepping')} />
        <Empty action={t('prepping.loadStarterBtn')} onAction={onOpen}>
          {t('prepping.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const alertCount = readiness.expiredCount + readiness.soonCount + ninaAlertCount;
  const scoreTone = readiness.scorePct >= 75 ? 'ok' : readiness.scorePct >= 40 ? 'warn' : 'danger';

  if (size === 's') {
    return (
      <div className="w-prep w-prep-s">
        <Head icon="🛡️" iconName="prepping" title={t('nav.prepping')} />
        <div className="w-prep-body">
          <div className="w-prep-hero">
            <span className={`w-prep-big ${scoreTone}`}>{readiness.scorePct}%</span>
            <span className="w-prep-sub">{t('prepping.readinessShort')}</span>
          </div>
          <div className="w-prep-bar" aria-hidden>
            <i className={scoreTone} style={{ width: `${readiness.scorePct}%` }} />
          </div>
          <div className="w-prep-foot">
            <span>💧 {readiness.waterDays.toFixed(1)}d</span>
            {alertCount > 0 && <span className="w-prep-alert">⚠ {alertCount}</span>}
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    return (
      <div className="w-prep w-prep-m">
        <Head
          icon="🛡️"
          iconName="prepping"
          title={t('nav.prepping')}
          meta={alertCount > 0 ? <span className="w-prep-alert-pill">⚠ {alertCount}</span> : undefined}
        />
        <div className="w-prep-m-row">
          <div className="w-prep-stat-box">
            <span className={`w-prep-big ${scoreTone}`}>{readiness.scorePct}%</span>
            <div className="w-prep-bar" aria-hidden>
              <i className={scoreTone} style={{ width: `${readiness.scorePct}%` }} />
            </div>
            <span className="w-prep-sub">{t('prepping.readinessShort')}</span>
          </div>
          <div className="w-prep-metrics">
            <div className="w-prep-metric">
              <span>💧 {t('prepping.waterReserve')}</span>
              <strong>
                {readiness.waterDays.toFixed(1)} / {settings.targetDays} d
              </strong>
            </div>
            <div className="w-prep-metric">
              <span>✓ {t('prepping.tabs.checklist')}</span>
              <strong>
                {readiness.checklistDone}/{readiness.checklistTotal}
              </strong>
            </div>
            <div className="w-prep-metric">
              <span>📦 {t('prepping.tabs.inventory')}</span>
              <strong>{state.items.length}</strong>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-prep w-prep-${size}`}>
      <Head
        icon="🛡️"
        iconName="prepping"
        title={t('nav.prepping')}
        meta={
          <span className={`w-prep-score-pill ${scoreTone}`}>
            {readiness.scorePct}% · 💧 {readiness.waterDays.toFixed(1)}d
          </span>
        }
      />
      <div className="w-prep-bar-wrap">
        <div className="w-prep-bar" aria-hidden>
          <i className={scoreTone} style={{ width: `${readiness.scorePct}%` }} />
        </div>
      </div>
      {attentionItems.length === 0 ? (
        <div className="w-prep-allgood">
          <span>✓</span>
          <span>{t('prepping.widgetAllGood')}</span>
        </div>
      ) : (
        <ul className="w-prep-list">
          {attentionItems.map(({ item, st, days }) => {
            const color = item.color ?? PREP_CATEGORY_COLORS[item.category];
            const badge =
              st === 'expired'
                ? t('prepping.expiredShort')
                : st === 'soon' && days != null
                  ? t('dashboard.inDays', { n: days })
                  : `${item.quantity}/${item.target} ${item.unit}`;
            return (
              <li key={item.id} className="w-prep-row">
                <span className="w-prep-row-ico" style={{ color }}>
                  <PrepIcon category={item.category} />
                </span>
                <span className="w-prep-row-name">{item.name}</span>
                <span className={`w-prep-row-badge ${st === 'expired' ? 'danger' : st === 'soon' ? 'warn' : ''}`}>{badge}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
