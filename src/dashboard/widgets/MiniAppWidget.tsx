import { externalWappIconName } from '../../components/Icon';
import { useLanguage } from '../../i18n';
import { pickLocalized } from '../../modules/manifest';
import { useMiniApps, useMiniAppWidgets } from '../../modules/miniAppsStore';
import { toMiniAppModuleId } from '../../modules/registry';
import { t } from '../../i18n';
import { Empty, Head, useDash, type WidgetProps } from './shared';

/** Native HomeWally Dashboard widget rendering declarative snapshots pushed by an external `.wma` Mini-App. */
export function MiniAppWidget({ size, widget }: WidgetProps) {
  const { openModule } = useDash();
  const lang = useLanguage();
  const { installed } = useMiniApps();
  const widgets = useMiniAppWidgets();
  const id = widget?.miniAppId ?? '';
  const app = installed.find((m) => m.manifest.id === id);

  if (!app) {
    return <Empty>{t('miniApps.widgetEmpty')}</Empty>;
  }

  const title = pickLocalized(app.manifest.widget?.title, pickLocalized(app.manifest.name, id, lang), lang);
  const snap = widgets[id];

  return (
    <div className="dw-miniapp" onClick={() => openModule(toMiniAppModuleId(id))}>
      <Head icon={app.manifest.icon} iconName={externalWappIconName(app.manifest.id)} title={title} meta={snap?.badge} />
      {!snap ? (
        <Empty>{t('miniApps.widgetEmpty')}</Empty>
      ) : (
        <div className="dw-miniapp-body">
          {snap.metric && (
            <div className="dw-miniapp-metric">
              <strong>{snap.metric}</strong>
              {snap.unit && <span className="muted">{snap.unit}</span>}
            </div>
          )}
          {snap.label && <div className="dw-miniapp-label muted">{snap.label}</div>}
          {size !== 's' && snap.items && snap.items.length > 0 && (
            <ul className="dw-miniapp-items">
              {snap.items.slice(0, size === 'm' ? 2 : 4).map((item, idx) => (
                <li key={idx} className={item.done ? 'done' : ''}>
                  <span className="dw-miniapp-item-text">{item.text}</span>
                  {item.meta && <span className="dw-miniapp-item-meta muted">{item.meta}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
