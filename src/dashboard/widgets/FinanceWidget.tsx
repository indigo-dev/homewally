import { useMemo, type CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { memberOf } from '../../finance/financeShared';
import { locale, t } from '../../i18n';
import { useToday } from '../../lib/clock';
import {
  allowanceMembers,
  allowanceSteps,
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
import { fmt, parseYmd } from '../../lib/dates';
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

/** Which child already got their allowance, for the larger sizes. */
function kidStates(data: FinanceData, allowed: readonly Member[], now: Date) {
  return allowed.flatMap((member) => {
    const plan = data.plans.find((item) => item.memberId === member.id);
    if (!plan) return [];
    const steps = allowanceSteps(plan, now, data.paid);
    const open = steps.filter((step) => step.state === 'open').at(-1);
    const current = steps.at(-1);
    return current ? [{ member, state: open ? ('open' as const) : current.state, date: (open ?? current).date }] : [];
  });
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
  const { rows, kids, groups } = useMemo(() => {
    const allowed = preview
      ? preview.finance.members
      : isFinanceFeatureEnabled(settings, 'allowance')
        ? allowanceMembers(members, miniApps.builtInMembers?.finance)
        : [];
    const data = preview?.finance.data ?? live;
    const now = preview?.now ?? today;
    return {
      rows: financeRows(data, members, allowed, now, language),
      kids: kidStates(data, allowed, now),
      groups: groupLedgers(data, language)
        .filter(({ entries }) => entries.length)
        .sort((a, b) => Number(!a.transfers.length) - Number(!b.transfers.length)),
    };
  }, [preview, settings, members, miniApps.builtInMembers, live, today, language]);
  const [ref, { height, width }] = useSize<HTMLDivElement>();
  const slim = size === 's' || width < 250;
  const compact = !slim && height < 160;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + 4) / (slim ? 92 : compact ? 52 : 72)));
  // the children in one row and at least one group
  const large = !slim && height >= 130 && kids.length + groups.length > 0;
  const kidRows = Math.ceil(kids.length / Math.max(1, Math.floor((width + 6) / 136)));
  const groupLimit = Math.max(kids.length ? 0 : 1, Math.floor((height - kidRows * 58 + 6) / 78));
  const hidden = large ? groups.length - Math.min(groups.length, groupLimit) : rows.length - Math.min(rows.length, limit);
  const byId = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const open = (row?: Pick<Row, 'tab' | 'target'>) => {
    if (preview) return;
    requestFinanceTab(row?.tab ?? 'expenses', row?.target);
    openModule('finance');
  };
  return (
    <div className={`w-finance w-deadlines ${slim ? 'slim' : compact && !large ? 'compact' : ''}`}>
      <Head title={t('nav.finance')} meta={hidden > 0 ? `+${hidden}` : undefined} />
      <div className="w-deadline-list" ref={ref}>
        {!rows.length && (
          <Empty action={t('finance.expenses')} onAction={() => open()}>
            {t('finance.emptyExpenses')}
          </Empty>
        )}
        {large && kids.length > 0 && (
          <div className="w-fin-kids">
            {kids.map(({ member, state, date }) => (
              <button
                key={member.id}
                className={`w-fin-kid is-${state}`}
                disabled={!!preview}
                onClick={(e) => {
                  stop(e);
                  open({ tab: 'allowance', target: member.id });
                }}
              >
                <Avatar member={member} size={30} ring={false} />
                <span>
                  <strong>{member.name}</strong>
                  <span>
                    {state === 'got'
                      ? `✓ ${t('finance.step.got')}`
                      : state === 'open'
                        ? t('finance.kidOpen')
                        : fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'numeric' })}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        {large &&
          groups.slice(0, groupLimit).map(({ group, label, transfers, balances }) => {
            const [first] = transfers;
            const partial = Boolean(group.stored?.splid?.skipped);
            const state = partial
              ? t('finance.partial')
              : !first
                ? t('finance.settled')
                : transfers.length > 1
                  ? t('finance.openTransfers', { n: transfers.length })
                  : t('finance.gives', {
                      name: memberOf(first.from, byId).name,
                      list: `${memberOf(first.to, byId).name} ${discreet ? '••• €' : currency.format(first.cents / 100)}`,
                    });
            return (
              <button
                key={group.key}
                className="w-fin-group"
                disabled={!!preview}
                onClick={(e) => {
                  stop(e);
                  open({ tab: 'expenses', target: group.key });
                }}
              >
                <span>
                  <strong>{label || t('finance.household')}</strong>
                  <span>{state}</span>
                </span>
                {!partial && (
                  <span className="w-fin-line" aria-hidden>
                    {balances.slice(0, 5).map(({ person, cents }) => (
                      <i key={person.id} style={{ '--side': Math.sign(cents) } as CSSProperties}>
                        <Avatar member={memberOf(person, byId)} size={24} ring={false} />
                      </i>
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        {(large ? [] : rows.slice(0, limit)).map((row, i) => (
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
