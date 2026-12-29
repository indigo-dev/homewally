import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { GlyphIcon } from '../../components/Icon';
import {
  MED_SLOTS,
  dueDosesForDay,
  lowStockMeds,
  medColorOf,
  medIconOf,
  useMeds,
  visibleMedications,
  type MedLog,
  type MedSlot,
  type Medication,
} from '../../lib/meds';
import { MedIcon } from '../../meds/MedIcon';
import { effectiveMiniAppMemberIds, useMiniApps } from '../../modules/miniAppsStore';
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
  const { medications, logs } = useMeds();
  const { deviceMemberId, selectedIds, selectMembers } = useStore();
  const miniApps = useMiniApps();
  const now = useToday();
  const selected = deviceMemberId ? new Set([deviceMemberId]) : effectiveMiniAppMemberIds(miniApps, 'meds', selectedIds);
  const scopedMeds = visibleMedications(medications, miniApps.builtInMembers?.meds, selected);
  return (
    <MedsView
      size={size}
      medications={scopedMeds}
      logs={logs}
      now={now}
      onOpen={() => openModule('meds')}
      onDose={(slot) => {
        if (deviceMemberId) selectMembers([deviceMemberId]);
        openModule('meds', slot);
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
  onDose,
}: {
  size: WidgetProps['size'];
  medications: Medication[];
  logs: MedLog[];
  now: Date;
  onOpen: () => void;
  onDose?: (slot: MedSlot) => void;
}) {
  const { memberById, settings } = useStore();
  const discreet = settings.wallDiscreet;
  const doses = dueDosesForDay(medications, logs, now);
  const low = lowStockMeds(medications);
  const takenCount = doses.filter((d) => Boolean(d.log)).length;
  const pending = doses.filter((d) => !d.log);
  const doseLabel = (dose: (typeof doses)[number]) =>
    t('meds.openDose', {
      name: discreet ? t('meds.discreetDose') : dose.med.name,
      person: (dose.med.memberId && memberById.get(dose.med.memberId)?.name) || t('meds.personNone'),
      time: dose.time,
    });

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

  const tray = size === 'm' || size === 'l';
  const limit = size === 'l' ? 3 : size === 't' ? 2 : 1;
  const next = pending[0];
  return (
    <div className={`dw-meds ${size}`}>
      <Head
        icon="💊"
        iconName="meds"
        title={t('nav.meds')}
        meta={
          tray && doses.length ? (
            <span className="dw-meds-sum">
              {takenCount}/{doses.length}
            </span>
          ) : undefined
        }
      />
      <div className="dw-body dw-med-content">
        {tray && doses.length > 0 && (
          <div className="dw-med-tray">
            {MED_SLOTS.map((slot) => {
              const items = doses.filter((d) => d.slot === slot);
              const first = items.find((d) => !d.log);
              const completed = items.length > 0 && !first;
              const label = t(`meds.slots.${slot}`);
              return (
                <button
                  key={slot}
                  type="button"
                  className={`dw-med-slot${completed ? ' complete' : ''}${slot === next?.slot ? ' next' : ''}`}
                  aria-label={
                    label + ' · ' + (first ? doseLabel(first) : completed ? t('meds.pillboxConfirmed') : t('meds.pillboxEmptySlot'))
                  }
                  disabled={!items.length}
                  onClick={(e) => {
                    stop(e);
                    onDose?.(slot);
                  }}
                >
                  {first && discreet ? (
                    <GlyphIcon name="meds" glyph="💊" />
                  ) : first ? (
                    <MedIcon icon={medIconOf(first.med)} color={medColorOf(first.med)} design={first.med.pillDesign} size={24} />
                  ) : completed ? (
                    <GlyphIcon name="wappCheck" glyph="✓" />
                  ) : (
                    '–'
                  )}
                  {size === 'l' && <small>{label}</small>}
                </button>
              );
            })}
          </div>
        )}
        {!next && <div className="dw-med-status">{doses.length ? t('meds.allTakenToday') : t('meds.noneToday')}</div>}
        {pending.slice(0, limit).map((d) => {
          const member = d.med.memberId ? memberById.get(d.med.memberId) : undefined;
          return (
            <button
              className="dw-med-row"
              key={d.med.id + ':' + d.slot}
              type="button"
              aria-label={doseLabel(d)}
              onClick={(e) => {
                stop(e);
                onDose?.(d.slot);
              }}
            >
              <span className="dw-med-who">
                {member && <Avatar member={member} size={22} ring={false} />}
                {!discreet && <span>{member?.name}</span>}
              </span>
              <span className="dw-med-info">
                <strong>{discreet ? t('meds.discreetDose') : d.med.name}</strong>
                {!discreet && (size === 'l' || size === 't') && d.med.dosage && <small>{d.med.dosage}</small>}
              </span>
              <span className="dw-med-time">{d.time}</span>
            </button>
          );
        })}
        {size !== 's' && (
          <div className="dw-med-foot muted">
            {pending.length > limit && <span>{t('dashboard.moreDoses', { n: pending.length - limit })}</span>}
            {low.length > 0 && <span title={t('meds.lowStockBanner', { n: low.length })}>⚠ {low.length}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
