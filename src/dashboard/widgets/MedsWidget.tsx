import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey, fmtTime } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { dueDosesForDay, lowStockMeds, medColorOf, medIconOf, useMeds, type MedLog, type MedSlot, type Medication } from '../../lib/meds';
import { MedIcon } from '../../meds/MedIcon';
import { playSound } from '../../lib/sounds';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function MedsWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <MedsView
        size={size}
        medications={preview.meds.medications}
        logs={preview.meds.logs}
        now={preview.now}
        onOpen={() => openModule('meds')}
      />
    );
  }
  return <MedsLive size={size} />;
}

function MedsLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { medications, logs, toggleDose } = useMeds();
  const { deviceMemberId } = useStore();
  const now = useToday();
  const scopedMeds = deviceMemberId ? medications.filter((m) => m.memberId === deviceMemberId) : medications;
  return (
    <MedsView
      size={size}
      medications={scopedMeds}
      logs={logs}
      now={now}
      onOpen={() => openModule('meds')}
      onToggle={(medId, slot) => {
        const taken = toggleDose(medId, dayKey(now), slot);
        playSound(taken ? 'todoDone' : 'shopPop');
        haptic('tap');
      }}
    />
  );
}

function MedsView({
  size,
  medications,
  logs,
  now,
  onOpen,
  onToggle,
}: {
  size: WidgetProps['size'];
  medications: Medication[];
  logs: MedLog[];
  now: Date;
  onOpen: () => void;
  onToggle?: (medId: string, slot: MedSlot) => void;
}) {
  const { memberById } = useStore();
  const doses = dueDosesForDay(medications, logs, now);
  const low = lowStockMeds(medications);
  const takenCount = doses.filter((d) => Boolean(d.log)).length;
  const pending = doses.filter((d) => !d.log);

  if (medications.filter((m) => m.active).length === 0) {
    return (
      <div className={`dw-meds ${size}`}>
        <Head icon="💊" iconName="meds" title={t('nav.meds')} />
        <Empty action={t('meds.addBtn')} onAction={onOpen}>
          {t('meds.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    const next = pending[0];
    return (
      <div className="dw-count dw-meds s">
        <Head icon="💊" iconName="meds" title={t('nav.meds')} meta={low.length > 0 ? `⚠️ ${low.length}` : undefined} />
        <div className="dw-count-num">
          {takenCount}/{doses.length}
        </div>
        <div className="dw-count-label">{next ? `${next.time} · ${next.med.name}` : t('meds.allTakenToday')}</div>
      </div>
    );
  }

  if (size === 'm') {
    const list = (pending.length ? pending : doses).slice(0, 3);
    return (
      <div className="dw-meds m">
        <Head
          icon="💊"
          iconName="meds"
          title={t('nav.meds')}
          meta={low.length > 0 ? `⚠️ ${low.length}` : `${takenCount}/${doses.length}`}
        />
        <div className="dw-meds-split">
          <div className="dw-meds-sum">
            <div className="dw-cd-num">
              {takenCount}/{doses.length}
            </div>
            <div className="dw-cd-label">
              {pending.length === 0 ? t('meds.allTakenToday') : t('meds.pendingCount', { n: pending.length })}
            </div>
          </div>
          <div className="dw-meds-side">
            {list.map((d) => (
              <button
                key={`${d.med.id}:${d.slot}`}
                type="button"
                className={`dw-med-row ${d.log ? 'taken' : ''}`}
                onClick={(e) => {
                  stop(e);
                  onToggle?.(d.med.id, d.slot);
                }}
              >
                <span className={`dw-med-dot ${d.log ? 'on' : ''}`} aria-hidden>
                  {d.log ? '✓' : ''}
                </span>
                <MedIcon icon={medIconOf(d.med)} color={medColorOf(d.med)} design={d.med.pillDesign} size={20} className="dw-med-ico" />
                {d.med.memberId && memberById.get(d.med.memberId) && (
                  <Avatar member={memberById.get(d.med.memberId)!} size={20} ring={false} />
                )}
                <span className="dw-med-name">{d.med.name}</span>
                <span className="dw-med-time muted">{d.log ? fmtTime(new Date(d.log.takenAt)) : d.time}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const limit = size === 't' ? 5 : 6;
  return (
    <div className={`dw-meds ${size}`}>
      <Head
        icon="💊"
        iconName="meds"
        title={t('nav.meds')}
        meta={low.length > 0 ? `⚠️ ${low.length} · ${takenCount}/${doses.length}` : `${takenCount}/${doses.length}`}
      />
      <div className="dw-body dw-scroll dw-meds-list">
        {doses.slice(0, limit).map((d) => (
          <button
            key={`${d.med.id}:${d.slot}`}
            type="button"
            className={`dw-med-row ${d.log ? 'taken' : ''}`}
            onClick={(e) => {
              stop(e);
              onToggle?.(d.med.id, d.slot);
            }}
          >
            <span className={`dw-med-dot ${d.log ? 'on' : ''}`} aria-hidden>
              {d.log ? '✓' : ''}
            </span>
            <MedIcon icon={medIconOf(d.med)} color={medColorOf(d.med)} design={d.med.pillDesign} size={22} className="dw-med-ico" />
            {d.med.memberId && memberById.get(d.med.memberId) && <Avatar member={memberById.get(d.med.memberId)!} size={22} ring={false} />}
            <span className="dw-med-info">
              <span className="dw-med-name">{d.med.name}</span>
              <small className="muted">
                {t(`meds.slots.${d.slot}`)}
                {d.med.dosage ? ` · ${d.med.dosage}` : ''}
              </small>
            </span>
            <span className="dw-med-time muted">{d.log ? fmtTime(new Date(d.log.takenAt)) : d.time}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
