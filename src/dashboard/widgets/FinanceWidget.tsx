import { useMemo } from 'react';
import { locale, t } from '../../i18n';
import { useToday } from '../../lib/clock';
import {
  allowanceMembers,
  financeSettingsStore,
  financeStore,
  groupLedgers,
  isFinanceFeatureEnabled,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  type FinanceData,
  type FinanceFeatureId,
} from '../../lib/finance';
import { requestFinanceTab } from '../../lib/financeNav';
import { useSize } from '../../lib/hooks';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

interface Row {
  tab: FinanceFeatureId;
  target: string;
  title: string;
  sub: string;
  cents?: number;
}

function financeRows(data: FinanceData, members: readonly Member[], allowed: Member[], now: Date, language: string) {
  const due: Row[] = [],
    later: Row[] = [],
    groups: Row[] = [],
    settled: Row[] = [];
  const bonus = openChoreBonusByMember(data.choreLogs);
  const plans = allowed
    .map((member) => {
      const plan = data.plans.find((p) => p.memberId === member.id);
      const info = plan && nextAllowanceForPlan(plan, now, data.paid);
      return { member, info, days: info?.daysUntilNext ?? 0, extra: bonus.get(member.id)?.cents ?? 0 };
    })
    .sort((a, b) => a.days - b.days);
  for (const { member, info, days, extra } of plans) {
    const base = { tab: 'allowance' as const, target: member.id, title: member.name };
    if (extra && (!info || info.current.paidOn)) due.push({ ...base, sub: t('finance.choresShort'), cents: extra });
    if (!info || info.next.paidOn) continue;
    const when =
      days < 0
        ? t('finance.overdueBadge')
        : days === 0
          ? t('common.today')
          : days === 1
            ? t('common.tomorrow')
            : t('dashboard.inDays', { n: days });
    const included = info.current.paidOn ? 0 : extra;
    (days <= 0 ? due : later).push({
      ...base,
      sub: included ? `${when} · ${t('finance.bonusIncluded')}` : when,
      cents: info.next.cents + included,
    });
  }
  const name = (p: { memberId?: string; name: string }) => members.find((m) => m.id === p.memberId)?.name ?? p.name;
  const ledgers = groupLedgers(data, language);
  for (const { group, label, transfers, entries } of ledgers) {
    const base = { tab: 'expenses' as const, target: group.key, sub: label || t('finance.household') };
    if (group.stored?.splid?.skipped) groups.push({ ...base, title: t('finance.partial') });
    else if (!transfers.length) settled.push({ ...base, title: t(entries.length ? 'finance.settled' : 'finance.groupNoEntries') });
    else for (const { from, to, cents } of transfers) groups.push({ ...base, title: `${name(from)} → ${name(to)}`, cents });
  }
  const first = due.shift() ?? groups.shift() ?? later.shift();
  return [...(first ? [first] : []), ...groups.splice(0, 1), ...due, ...groups, ...later, ...settled];
}

export function FinanceWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  const live = usePersisted(financeStore);
  const settings = usePersisted(financeSettingsStore);
  const miniApps = useMiniApps();
  const store = useStore();
  const today = useToday();
  const members = preview?.finance.members ?? store.members;
  const discreet = !preview && store.settings.wallDiscreet;
  const language = locale();
  const rows = useMemo(() => {
    const allowed = preview
      ? preview.finance.members
      : isFinanceFeatureEnabled(settings, 'allowance')
        ? allowanceMembers(members, miniApps.builtInMembers?.finance)
        : [];
    return financeRows(preview?.finance.data ?? live, members, allowed, preview?.now ?? today, language);
  }, [preview, settings, members, miniApps.builtInMembers, live, today, language]);
  const [ref, { height, width }] = useSize<HTMLDivElement>();
  const slim = size === 's' || width < 250;
  const compact = !slim && height < 160;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + 4) / (slim ? 92 : compact ? 52 : 72)));
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const open = (row?: Row) => {
    if (preview) return;
    requestFinanceTab(row?.tab ?? 'expenses', row?.target);
    openModule('finance');
  };
  return (
    <div className={`w-finance w-deadlines ${slim ? 'slim' : compact ? 'compact' : ''}`}>
      <Head title={t('nav.finance')} meta={rows.length > limit ? `+${rows.length - limit}` : undefined} />
      <div className="w-deadline-list" ref={ref}>
        {!rows.length && (
          <Empty action={t('finance.expenses')} onAction={() => open()}>
            {t('finance.emptyExpenses')}
          </Empty>
        )}
        {rows.slice(0, limit).map((row, i) => (
          <button
            key={`${row.tab}:${row.target}:${i}`}
            className="w-deadline"
            disabled={!!preview}
            onClick={(e) => {
              stop(e);
              open(row);
            }}
          >
            <span>{row.sub}</span>
            <strong>{row.title}</strong>
            {row.cents !== undefined && <b>{discreet ? '••• €' : currency.format(row.cents / 100)}</b>}
          </button>
        ))}
      </div>
    </div>
  );
}
