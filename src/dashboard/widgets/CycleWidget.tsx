import { t } from '../../i18n';
import { cycleSettingsStore } from '../../lib/cycle';
import { usePersisted } from '../../lib/persisted';
import { Head, useDash, type WidgetProps } from './shared';

export function CycleWidget({ size }: WidgetProps) {
  const { openModule, preview } = useDash();
  const { discreetMode } = usePersisted(cycleSettingsStore);
  return (
    <div className={`w-cyc ${size}`}>
      <Head title={discreetMode || preview ? t('cycle.privateLabel') : t('nav.cycle')} />
      <div className="w-cyc-body">
        {size !== 'm' && <span aria-hidden>🔒</span>}
        {size !== 's' && <strong>{t('cycle.privateArea')}</strong>}
        <button
          type="button"
          className="btn"
          onClick={(e) => {
            e.stopPropagation();
            openModule('cycle');
          }}
        >
          {t('cycle.chooseProfile')}
        </button>
      </div>
    </div>
  );
}
