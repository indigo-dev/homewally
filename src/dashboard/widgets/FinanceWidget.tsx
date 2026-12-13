import { useMemo, type CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { locale, t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { firstOpenSettlement, financeStore, nextAllowanceForPlan, openChoreBonusByMember, type FinanceData } from '../../lib/finance';
import { usePersisted } from '../../lib/persisted';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

const money = (cents: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);

function countdownShort(days: number): string {
  if (days < 0) return '!';
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  return t('dashboard.inDays', { n: days });
}

export function FinanceWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const { members } = useStore();
  if (preview) {
    return (
      <FinanceView
        size={size}
        data={preview.finance.data}
        members={preview.finance.members}
        now={preview.now}
        onOpen={() => openModule('finance')}
      />
    );
  }
  return <FinanceLive size={size} members={members} />;
}

function FinanceLive({ size, members }: { size: WidgetProps['size']; members: readonly Member[] }) {
  const { openModule } = useDash();
  const data = usePersisted(financeStore);
  const now = useToday();
  return <FinanceView size={size} data={data} members={members} now={now} onOpen={() => openModule('finance')} />;
}

function FinanceView({
  size,
  data,
  members,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  data: FinanceData;
  members: readonly Member[];
  now: Date;
  onOpen: () => void;
}) {
  const memberById = new Map(members.map((m) => [m.id, m]));
  const bonusMap = openChoreBonusByMember(data.choreLogs);

  const planRows = data.plans
    .flatMap((plan) => {
      const member = memberById.get(plan.memberId);
      if (!member) return [];
      const info = nextAllowanceForPlan(plan, now, data.paid);
      const bonus = bonusMap.get(plan.memberId)?.cents ?? 0;
      return [{ plan, member, ...info, bonus }];
    })
    .sort((a, b) => a.daysUntilNext - b.daysUntilNext);

  const totalExpenses = data.expenses.reduce((sum, e) => sum + (e.settlement ? 0 : e.cents), 0);
  const firstTransfer = useMemo(() => firstOpenSettlement(data.expenses, data.splidGroups), [data.expenses, data.splidGroups]);
  const totalOpenBonus = [...bonusMap.values()].reduce((sum, b) => sum + b.cents, 0);

  if (planRows.length === 0 && data.expenses.length === 0 && totalOpenBonus === 0) {
    return (
      <div className="w-std">
        <Head icon="💶" iconName="finance" title={t('nav.finance')} />
        <Empty action={t('finance.addPlan')} onAction={onOpen}>
          {t('finance.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const soonest = planRows[0];

  if (size === 's') {
    if (soonest) {
      return (
        <div className="w-std">
          <Head icon="💶" iconName="finance" title={t('nav.finance')} />
          <div className="w-std-s">
            <span className="w-std-num">{soonest.daysUntilNext <= 0 ? '!' : `${soonest.daysUntilNext}d`}</span>
            <strong>
              {soonest.member.name} · {money(soonest.next.cents + soonest.bonus)}
            </strong>
          </div>
        </div>
      );
    }
    return (
      <div className="w-std">
        <Head icon="💶" iconName="finance" title={t('nav.finance')} />
        <div className="w-std-s">
          <span className="w-std-num">{money(totalExpenses)}</span>
          <strong>{t('finance.expenseTotal')}</strong>
        </div>
      </div>
    );
  }

  const maxRows = size === 'm' ? 2 : 4;
  const rows: { key: string; member?: Member; icon?: string; title: string; sub: string; right: string; color: string }[] = [];

  for (const item of planRows.slice(0, size === 'm' ? 2 : 3)) {
    const subParts = [countdownShort(item.daysUntilNext)];
    if (item.bonus > 0) subParts.push(`+${money(item.bonus)} ${t('finance.choresShort')}`);
    rows.push({
      key: `p:${item.plan.memberId}`,
      member: item.member,
      title: item.member.name,
      sub: subParts.join(' · '),
      right: money(item.next.cents),
      color: item.daysUntilNext < 0 ? 'var(--danger)' : item.member.color,
    });
  }

  if (rows.length < maxRows && firstTransfer) {
    rows.push({
      key: `t:${firstTransfer.from.id}:${firstTransfer.to.id}`,
      icon: '⇄',
      title: `${firstTransfer.from.name} → ${firstTransfer.to.name}`,
      sub: firstTransfer.group || t('finance.suggestedSettlements'),
      right: money(firstTransfer.cents),
      color: 'var(--accent)',
    });
  } else if (rows.length < maxRows && totalExpenses > 0) {
    rows.push({
      key: 'exp:total',
      icon: '🧾',
      title: t('finance.expenseTotal'),
      sub: t('finance.expenseCount', { n: data.expenses.filter((e) => !e.settlement).length }),
      right: money(totalExpenses),
      color: 'var(--accent)',
    });
  }

  return (
    <div className="w-std">
      <Head
        icon="💶"
        iconName="finance"
        title={t('nav.finance')}
        meta={totalOpenBonus > 0 ? `+${money(totalOpenBonus)}` : totalExpenses > 0 ? money(totalExpenses) : undefined}
      />
      <div className="w-std-list">
        {rows.slice(0, maxRows).map((r) => (
          <div key={r.key} className="w-std-row" style={{ '--c-col': r.color } as CSSProperties}>
            {r.member ? <Avatar member={r.member} size={24} ring={false} /> : <span aria-hidden>{r.icon}</span>}
            <div className="w-std-row-main">
              <strong>{r.title}</strong>
              <span>{r.sub}</span>
            </div>
            <strong style={{ marginInlineStart: 'auto', fontVariantNumeric: 'tabular-nums', fontSize: '0.86rem' }}>{r.right}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
