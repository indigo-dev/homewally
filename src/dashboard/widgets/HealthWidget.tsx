import { useMemo } from 'react';
import { Avatar, AvatarStack } from '../../components/Avatar';
import { t } from '../../i18n';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

/**
 * Health dashboard widget (DESIGN_SYSTEM §2 & §8):
 * Confidential records stay discrete on shared surfaces — no medical findings, diagnoses,
 * blood types or personal appointment details are exposed before conscious profile selection.
 */
export function HealthWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <HealthDiscreteView size={size} members={preview.health.members} onOpen={() => openModule('health')} />;
  }
  return <HealthLive size={size} />;
}

function HealthLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const scopedMembers = useMemo(() => {
    const allowed = miniApps.builtInMembers?.health;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.health]);
  return <HealthDiscreteView size={size} members={scopedMembers} onOpen={() => openModule('health')} />;
}

function HealthDiscreteView({ size, members, onOpen }: { size: WidgetProps['size']; members: Member[]; onOpen: () => void }) {
  if (members.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🩺" iconName="health" title={t('nav.health')} />
        <Empty action={t('health.privateOpenProfile')} onAction={onOpen}>
          {t('health.noMembersHint')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🩺" iconName="health" title={t('nav.health')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <AvatarStack members={members.slice(0, 4)} size={26} />
            <span className="w-wg-sub">{t('health.widgetPrivateHint')}</span>
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    return (
      <div className="w-wg w-wg-m">
        <Head icon="🩺" iconName="health" title={t('nav.health')} />
        <div className="w-wg-body">
          <div className="w-wg-m-row">
            <AvatarStack members={members.slice(0, 5)} size={30} />
            <div className="w-wg-hero">
              <strong>{t('health.widgetPrivateTitle')}</strong>
              <span className="w-wg-sub">{t('health.widgetPrivateHint')}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head icon="🩺" iconName="health" title={t('nav.health')} />
      <div className="w-wg-body">
        <p className="muted small" style={{ margin: '0 0 8px' }}>
          {t('health.widgetPrivateHint')}
        </p>
        <ul className="w-wg-list">
          {members.slice(0, size === 't' ? 3 : 4).map((m) => (
            <li key={m.id} className="w-wg-row">
              <Avatar member={m} size={22} ring={false} />
              <span className="w-wg-row-name">{m.name}</span>
              <span className="w-wg-row-badge">{t('health.privateOpenProfile')}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
