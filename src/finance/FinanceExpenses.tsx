import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { OptionGroup } from '../components/OptionGroup';
import { PersonPicker } from '../components/PersonPicker';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { proxyOf } from '../lib/icsFetch';
import {
  GROUP_ICONS,
  centsFromInput,
  expenseGroupKey,
  financeStore,
  paymentPreview,
  splitCents,
  type Expense,
  type ExpenseGroup,
  type FinanceData,
  type FinancePerson,
  type ResolvedExpenseGroup,
  type Transfer,
} from '../lib/finance';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import { storage } from '../lib/persisted';
import { publicDemo } from '../lib/publicDemo';
import { playSound } from '../lib/sounds';
import { mergeSplid, SplidSyncError, syncSplidGroup, type SplidErrorCode } from '../lib/splid';
import { capabilities } from '../native/platform';
import { useStore } from '../store';
import type { Member } from '../types';
import { compactDate, Empty, FormButtons, memberOf, money, saved, todayDate } from './financeShared';
import type { ExpenseCard } from './useExpenseCards';
import { ZeroLine } from './ZeroLine';

export type ExpenseEditorTarget = {
  group: ResolvedExpenseGroup;
  entry?: Expense;
  settlement: boolean;
  proposal?: Transfer;
} | null;

export function Expenses({
  cards,
  card,
  onSelect,
  filterMemberIds,
  groupModal,
  setGroupModal,
  editor,
  setEditor,
}: {
  /** the groups to choose from and the one that is open */
  cards: readonly ExpenseCard[];
  card?: ExpenseCard;
  onSelect: (key: string) => void;
  filterMemberIds: readonly string[];
  groupModal: ResolvedExpenseGroup | 'new' | null;
  setGroupModal: (val: ResolvedExpenseGroup | 'new' | null) => void;
  editor: ExpenseEditorTarget;
  setEditor: (val: ExpenseEditorTarget) => void;
}) {
  const { members, memberById, config } = useStore();
  // On the phone the groups lie side by side: the open one must not hide behind the edge.
  const rail = useRef<HTMLDivElement>(null);
  const openKey = card?.group.key;
  useEffect(() => {
    const el = rail.current;
    const item = el?.querySelector<HTMLElement>('.on');
    if (el && item) el.scrollLeft = item.offsetLeft - el.offsetLeft - 24;
  }, [openKey]);
  const [changed, setChanged] = useState(false);
  const [undo, setUndo] = useState<{ ids: string[] } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [historyGroupKey, setHistoryGroupKey] = useState<string | null>(null);
  const historyCard = cards.find((c) => c.group.key === historyGroupKey);
  const [syncingGroupId, setSyncingGroupId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  useEffect(() => {
    if (!syncMessage) return;
    const timer = setTimeout(() => setSyncMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [syncMessage]);
  const filterSet = useMemo(() => (filterMemberIds.length > 0 ? new Set(filterMemberIds) : null), [filterMemberIds]);

  const person = (ref: FinancePerson) => memberOf(ref, memberById);

  const splidErrorText = (code: SplidErrorCode): string => t(`finance.splidErrors.${code}`);

  const runSplidSync = async (inviteCode: string, icon?: string, customMemberIds?: string[], existingGroupId?: string) => {
    setSyncMessage(null);
    setSyncingGroupId(existingGroupId ?? '__new__');
    try {
      const result = await syncSplidGroup(inviteCode, proxy, members, t('finance.settlement'));
      const id = 'splid:' + result.link.groupId;
      if (existingGroupId && existingGroupId !== id) throw new SplidSyncError('invalid_code');
      financeStore.set((cur) => mergeSplid(cur, result, icon ?? '💶', customMemberIds ?? []));
      storage.write('fc.splid.code.' + id, result.link.inviteCode);
      saved();
      setSyncMessage({
        kind: 'ok',
        text:
          result.skipped > 0
            ? t('finance.splidSyncedSkipped', {
                n: result.expenses.length,
                group: result.link.groupName,
                skipped: result.skipped,
              })
            : t('finance.splidSynced', { n: result.expenses.length, group: result.link.groupName }),
      });
      return true;
    } catch (err) {
      const code: SplidErrorCode = err instanceof SplidSyncError ? err.code : 'unknown';
      setSyncMessage({ kind: 'err', text: splidErrorText(code) });
      return false;
    } finally {
      setSyncingGroupId(null);
    }
  };

  const settle = (payments: Transfer[], snapshot: FinanceData) => {
    if (!card || financeStore.get() !== snapshot) {
      setChanged(true);
      return;
    }
    const entries = payments.map(({ from, to, cents }): Expense => ({
      id: uid(),
      group: card.group.name,
      groupId: card.group.groupId,
      title: t('finance.paymentShort'),
      date: todayDate(),
      cents,
      payer: from,
      participants: [to],
      settlement: true,
    }));
    financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses, ...entries] }));
    haptic('match');
    playSound('todoDone');
    setUndo({ ids: entries.map((entry) => entry.id) });
  };

  const statusOf = ({ group, entries, transfers }: ExpenseCard) => {
    if (group.stored?.splid?.skipped) return t('finance.partial');
    if (!entries.length) return t('finance.groupEmptyShort');
    if (!transfers.length) return t('finance.settled');
    if (transfers.length > 1) return t('finance.openTransfers', { n: transfers.length });
    const [{ from, to, cents }] = transfers;
    return t('finance.gives', { name: person(from).name, list: `${person(to).name} ${money(cents)}` });
  };

  const isSplid = Boolean(card?.group.stored?.splid);
  const incomplete = Boolean(card?.group.stored?.splid?.skipped);
  const code = isSplid ? storage.read('fc.splid.code.' + card!.group.groupId) : undefined;
  const isSyncing = isSplid && syncingGroupId === card!.group.groupId;
  const lastSync = card?.group.stored?.splid?.lastSync;

  return (
    <>
      {syncMessage && !groupModal && (
        <OverlayToast tone={syncMessage.kind === 'err' ? 'danger' : 'ok'} onClose={() => setSyncMessage(null)}>
          {syncMessage.text}
        </OverlayToast>
      )}
      {changed && (
        <OverlayToast tone="danger" onClose={() => setChanged(false)}>
          {t('finance.changed')}
        </OverlayToast>
      )}
      {undo && !changed && (
        <OverlayToast
          tone="ok"
          onClose={() => setUndo(null)}
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                financeStore.set((cur) => ({ ...cur, expenses: cur.expenses.filter((entry) => !undo.ids.includes(entry.id)) }));
                playSound('shopPop');
                setUndo(null);
              }}
            >
              {t('finance.undo')}
            </button>
          }
        >
          {t('finance.settledToast')}
        </OverlayToast>
      )}
      {card ? (
        <div className="fin-ledger">
          <div ref={rail} className="fin-rail" role="group" aria-label={t('finance.group')}>
            {cards.map((item) => {
              const on = item.group.key === card.group.key;
              return (
                <button
                  key={item.group.key}
                  type="button"
                  className={`fin-rail-item${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={() => {
                    haptic('tap');
                    onSelect(item.group.key);
                  }}
                >
                  <span className="fin-group-orb sm" aria-hidden>
                    {item.group.icon}
                  </span>
                  <span className="fin-rail-text">
                    <strong>{item.label || t('finance.household')}</strong>
                    <span className="muted">{statusOf(item)}</span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              className="fin-rail-item is-new"
              aria-label={t('finance.createGroupBtn')}
              onClick={() => {
                haptic('tap');
                setGroupModal('new');
              }}
            >
              <span aria-hidden>+</span>
              <span>{t('finance.group')}</span>
            </button>
          </div>

          <section key={card.group.key} className="fin-board" tabIndex={-1} id={'finance-expenses-' + card.group.key}>
            <header className="fin-board-head">
              <div className="fin-group-title-wrap">
                <div className="fin-group-title-row">
                  <h3>{card.label || t('finance.household')}</h3>
                  {isSplid && <span className="fin-pill accent">Splid</span>}
                </div>
                {!incomplete && card.expenseCount > 0 && (
                  <span className="muted">
                    {money(card.total)} · {t('finance.expenseCount', { n: card.expenseCount })}
                  </span>
                )}
              </div>
              <div className="fin-board-tools">
                <button type="button" className="btn fin-btn-sm" onClick={() => setHistoryGroupKey(card.group.key)}>
                  {t('finance.historyBtn')}
                </button>
                {typeof code === 'string' && !!code && (
                  <button
                    type="button"
                    className={`btn fin-icon-btn ${isSyncing ? 'is-spinning' : ''}`}
                    disabled={syncingGroupId !== null}
                    title={
                      lastSync
                        ? t('finance.splidLastSync', {
                            time: fmt(new Date(lastSync), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                          })
                        : t('finance.splidRefreshNow')
                    }
                    aria-label={t('finance.splidRefreshNow')}
                    onClick={() => void runSplidSync(code, card.group.icon, card.group.memberIds, card.group.groupId!)}
                  >
                    <GlyphIcon name="refresh" glyph="↻" />
                  </button>
                )}
                <button
                  type="button"
                  className="btn fin-icon-btn"
                  aria-label={t('finance.editGroupTitle')}
                  title={t('finance.editGroupTitle')}
                  disabled={isSyncing}
                  onClick={() => setGroupModal(card.group)}
                >
                  <GlyphIcon name="edit" glyph="✎" />
                </button>
              </div>
            </header>
            {incomplete ? (
              <p className="muted">{t('finance.splidIncomplete')}</p>
            ) : (
              <ZeroLine
                card={card}
                filter={filterSet}
                readOnly={isSplid}
                onSettle={settle}
                onEditPayment={(proposal) => setEditor({ group: card.group, settlement: true, proposal })}
                onOpenEntry={(entry) => setEditor({ group: card.group, entry, settlement: Boolean(entry.settlement) })}
              />
            )}
          </section>
        </div>
      ) : (
        <Empty
          title={filterSet ? t('finance.noGroupsForFilter') : t('finance.emptyExpenses')}
          hint={filterSet ? t('finance.noGroupsForFilterHint') : t('finance.emptyGroupsHint')}
        />
      )}

      {groupModal && (
        <GroupEditorModal
          initial={groupModal === 'new' ? undefined : groupModal}
          members={members}
          busy={syncingGroupId !== null}
          message={syncMessage}
          hasProxy={!!proxy.url.trim()}
          onSyncSplid={async (code, icon, ids) => {
            if (await runSplidSync(code, icon, ids)) setGroupModal(null);
          }}
          onSaveLocal={(draft, previousName) => {
            financeStore.set((cur) => {
              const curGroups = cur.groups ?? [];
              const nextGroups = [...curGroups.filter((g) => g.id !== draft.id), draft];
              // If renaming an existing local group, keep its expenses attached to the new name
              const nextExpenses =
                previousName !== undefined && previousName !== draft.name
                  ? cur.expenses.map((e) =>
                      expenseGroupKey(e) === (draft.groupId ? 'group:' + draft.groupId : 'local:' + previousName)
                        ? { ...e, group: draft.name }
                        : e,
                    )
                  : cur.expenses;
              return { ...cur, groups: nextGroups, expenses: nextExpenses };
            });
            saved();
            onSelect(draft.groupId ? 'group:' + draft.groupId : 'local:' + draft.name);
            setGroupModal(null);
          }}
          onDelete={(grp) => {
            if (grp.stored?.splid) storage.remove('fc.splid.code.' + grp.groupId);
            financeStore.set((cur) => ({
              ...cur,
              groups: (cur.groups ?? []).filter((g) => g.id !== grp.id),
              expenses: cur.expenses.filter((e) => expenseGroupKey(e) !== grp.key),
            }));
            saved();
            setGroupModal(null);
          }}
          onClose={() => {
            setGroupModal(null);
          }}
        />
      )}

      {/* Group Transaction History Dialog */}
      {historyCard && !editor && (
        <GroupHistoryModal
          group={historyCard.group}
          entries={historyCard.entries}
          person={person}
          onEditEntry={(entry) => {
            setEditor({ group: historyCard.group, entry, settlement: Boolean(entry.settlement) });
          }}
          onClose={() => setHistoryGroupKey(null)}
        />
      )}

      {/* Add / Edit Expense or Settlement Dialog (scoped to the chosen group) */}
      {editor && (
        <ExpenseEditor
          entry={editor.entry}
          proposal={editor.proposal}
          settlement={editor.settlement}
          group={editor.group}
          members={members}
          groupEntries={cards.find((c) => c.group.key === editor.group.key)?.entries ?? []}
          onSave={(draft) => {
            const entry: Expense = {
              ...draft,
              group: editor.group.name,
              groupId: editor.group.groupId,
            };
            financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses.filter((item) => item.id !== entry.id), entry] }));
            saved();
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}

function GroupEditorModal({
  initial,
  members,
  busy,
  message,
  hasProxy,
  onSyncSplid,
  onSaveLocal,
  onDelete,
  onClose,
}: {
  initial?: ResolvedExpenseGroup;
  members: readonly Member[];
  busy: boolean;
  message: { kind: 'ok' | 'err'; text: string } | null;
  hasProxy: boolean;
  onSyncSplid: (inviteCode: string, icon: string, memberIds: string[]) => Promise<void>;
  onSaveLocal: (group: ExpenseGroup, previousName?: string) => void;
  onDelete: (group: ResolvedExpenseGroup) => void;
  onClose: () => void;
}) {
  const isNew = !initial;
  const isExistingSplid = Boolean(initial?.stored?.splid);
  const [kind, setKind] = useState<'local' | 'splid'>(isExistingSplid ? 'splid' : 'local');
  const [icon, setIcon] = useState(initial?.icon ?? '🏠');
  const [name, setName] = useState(initial?.name ?? '');
  const [inviteCode, setInviteCode] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>(() => (initial ? [...initial.memberIds] : members.map((m) => m.id)));
  const [askDelete, setAskDelete] = useState(false);

  const toggleMember = (id: string) => setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const title = t(isNew ? 'finance.createGroupTitle' : 'finance.editGroupTitle');
  const canSave = kind === 'splid' ? (isExistingSplid ? true : inviteCode.trim().length >= 6) : name.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || busy) return;
    if (kind === 'splid' && !isExistingSplid) {
      await onSyncSplid(inviteCode, icon, memberIds);
      return;
    }
    const id = initial?.stored?.id ?? uid();
    const groupObj: ExpenseGroup = {
      ...initial?.stored,
      id,
      groupId: initial ? (initial.groupId ?? undefined) : id,
      name: name.trim() || initial?.name || '',
      icon,
      memberIds,
    };
    onSaveLocal(groupObj, initial?.name);
  };

  if (askDelete && initial)
    return (
      <ConfirmDialog
        title={t('finance.deleteGroupTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          onDelete(initial);
        }}
      >
        <p>{t('finance.deleteGroupConfirm', { name: initial.name || t('finance.household') })}</p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal finance-editor" onSubmit={(e) => void submit(e)}>
        <h2>{title}</h2>

        {isNew && !publicDemo && (
          <ViewTabs<'local' | 'splid'>
            ariaLabel={t('finance.groupTypeLabel')}
            value={kind}
            onChange={setKind}
            options={[
              { id: 'local', label: t('finance.groupTypeLocal') },
              { id: 'splid', label: t('finance.groupTypeSplid') },
            ]}
          />
        )}

        <fieldset>
          <legend>{t('finance.groupIconLabel')}</legend>
          <div className="fin-icon-picker">
            {GROUP_ICONS.map((glyph) => (
              <button
                type="button"
                key={glyph}
                className={`fin-icon-choice ${icon === glyph ? 'on' : ''}`}
                aria-pressed={icon === glyph}
                onClick={() => setIcon(glyph)}
              >
                {glyph}
              </button>
            ))}
          </div>
        </fieldset>

        {kind === 'local' || isExistingSplid ? (
          <div className="finance-fields">
            <label>
              {t('finance.groupNameLabel')}
              <input
                type="text"
                value={name}
                placeholder={t('finance.groupNamePlaceholder')}
                onChange={(e) => setName(e.target.value)}
                required={!isExistingSplid}
              />
            </label>
          </div>
        ) : (
          <div className="fin-splid-connect-box">
            <div className="fin-tl-title-row">
              <span className="muted small">{t('finance.splidModalHint')}</span>
              <span className={`fin-pill ${capabilities.nativeHttp || hasProxy ? 'ok' : 'danger'}`}>
                {t(capabilities.nativeHttp ? 'finance.splidModeNative' : hasProxy ? 'finance.splidModeProxy' : 'finance.splidModeNoProxy')}
              </span>
            </div>
            <input
              type="text"
              value={inviteCode}
              placeholder={t('finance.splidCodePlaceholder')}
              aria-label={t('finance.splidCodeLabel')}
              autoComplete="off"
              spellCheck={false}
              className="fin-splid-code-input"
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
            {message && (
              <div className={`fin-splid-banner ${message.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
                <span>{message.text}</span>
              </div>
            )}
          </div>
        )}

        {members.length > 0 && (
          <fieldset>
            <legend>{t('finance.groupMembersLabel')}</legend>
            <PersonPicker
              mode="multi"
              className="finance-pills"
              label={t('finance.groupMembersLabel')}
              members={members}
              selectedIds={memberIds}
              onToggle={(m) => toggleMember(m.id)}
              allOption={{ label: t('common.all'), onSelectAll: () => setMemberIds([]) }}
            />
          </fieldset>
        )}

        <FormButtons
          onClose={onClose}
          disabled={!canSave || busy}
          extra={
            initial && (
              <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

function GroupHistoryModal({
  group,
  entries,
  person,
  onEditEntry,
  onClose,
}: {
  group: ResolvedExpenseGroup;
  entries: readonly Expense[];
  person: (ref: FinancePerson) => Member;
  onEditEntry: (entry: Expense) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  return (
    <Modal onClose={onClose} label={`${group.name || t('finance.household')} · ${t('finance.historyBtn')}`}>
      <div className="modal finance-history-modal">
        <div className="fin-modal-head">
          <div className="fin-group-ident">
            <span className="fin-group-orb sm" aria-hidden>
              {group.icon}
            </span>
            <div>
              <h2>{group.name || t('finance.household')}</h2>
              <p className="muted fin-section-sub">{t('finance.transactions')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            ✕
          </button>
        </div>

        <div className="fin-modal-scroll">
          {entries.length === 0 ? (
            <p className="muted">{t('finance.groupNoEntries')}</p>
          ) : (
            <ul className="fin-tx-list">
              {entries.map((entry) => (
                <li key={entry.id} className={`fin-tx-row ${entry.settlement ? 'is-settlement' : ''}`}>
                  <div className="fin-tx-date">{compactDate(entry.date)}</div>
                  <div className="fin-tx-main">
                    <div className="fin-tl-title-row">
                      <strong>{entry.title}</strong>
                      {entry.settlement && <span className="fin-pill subtle">{t('finance.paymentShort')}</span>}
                    </div>
                    <div className="fin-tl-meta muted">
                      <span className="finance-person">
                        <Avatar member={person(entry.payer)} size={20} ring={false} /> {person(entry.payer).name}
                      </span>
                      <span>→</span>
                      <AvatarStack members={entry.participants.map(person)} size={20} />
                    </div>
                  </div>
                  <strong className="finance-amount">{money(entry.cents)}</strong>
                  {!group.stored?.splid && (
                    <button type="button" className="btn fin-btn-sm" onClick={() => onEditEntry(entry)}>
                      {t('common.edit')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

function ExpenseEditor({
  entry,
  settlement,
  group,
  members,
  groupEntries,
  proposal,
  onSave,
  onClose,
}: {
  entry?: Expense;
  settlement: boolean;
  group: ResolvedExpenseGroup;
  members: Member[];
  groupEntries: readonly Expense[];
  proposal?: Transfer;
  onSave: (entry: Expense) => void;
  onClose: () => void;
}) {
  const knownRefs = useMemo(() => {
    const map = new Map<string, FinancePerson>();
    for (const row of entry ? [entry, ...groupEntries] : groupEntries) {
      map.set(row.payer.id, row.payer);
      for (const p of row.participants) map.set(p.id, p);
    }
    return map;
  }, [entry, groupEntries]);

  // Keep historical participants available even after a member was removed.
  const people = useMemo(() => {
    const all = new Map<string, Member>();
    const groupMemberList = group.memberIds.length > 0 ? members.filter((m) => group.memberIds.includes(m.id)) : members;
    for (const member of groupMemberList) all.set(member.id, member);
    if (!entry && !settlement) return [...all.values()];
    for (const p of knownRefs.values()) {
      const matched = p.memberId ? members.find((m) => m.id === p.memberId) : undefined;
      if (matched) all.set(matched.id, matched);
      else if (!all.has(p.id)) all.set(p.id, { id: p.id, name: p.name, avatar: { type: 'initials' }, color: 'var(--accent)' });
    }
    if (all.size === 0) {
      for (const m of members) all.set(m.id, m);
    }
    return [...all.values()];
  }, [group.memberIds, knownRefs, members, entry, settlement]);

  const { deviceMemberId } = useStore();
  const currentPeople = members.filter((m) => !group.memberIds.length || group.memberIds.includes(m.id));
  const defaultPayerId = currentPeople.find((m) => m.id === deviceMemberId)?.id ?? currentPeople[0]?.id ?? '';
  const [snapshot] = useState(() => financeStore.get());
  const [warning, setWarning] = useState(false);
  const [changed, setChanged] = useState(false);
  const [amount, setAmount] = useState(entry ? String(entry.cents / 100) : proposal ? String(proposal.cents / 100) : '');
  const [label, setLabel] = useState(entry?.title ?? (settlement ? t('finance.paymentShort') : ''));
  const [date, setDate] = useState(entry?.date ?? todayDate);
  const [payer, setPayer] = useState(
    entry?.payer.memberId ?? entry?.payer.id ?? proposal?.from.memberId ?? proposal?.from.id ?? defaultPayerId,
  );
  const [splits, setSplits] = useState(
    entry?.participants.map((p) => p.memberId ?? p.id) ??
      (proposal ? [proposal.to.memberId ?? proposal.to.id] : settlement ? [] : currentPeople.map((m) => m.id)),
  );
  const [customSplit, setCustomSplit] = useState(Boolean(!settlement && entry?.shares));
  const [customShares, setCustomShares] = useState<Record<string, string>>(() => {
    if (!entry?.shares) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(entry.shares)) out[k] = (v / 100).toFixed(2).replace('.', ',');
    return out;
  });
  const [remove, setRemove] = useState(false);
  /** what this group usually pays for, so that the purpose is one tap */
  const suggestions = useMemo(() => {
    if (entry || settlement) return [];
    const uses = new Map<string, number>();
    for (const row of groupEntries) if (!row.settlement) uses.set(row.title, (uses.get(row.title) ?? 0) + 1);
    return [...uses]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([title]) => title);
  }, [entry, groupEntries, settlement]);

  const ref = (id: string): FinancePerson | undefined => {
    const member = members.find((item) => item.id === id);
    return member ? { id, memberId: id, name: member.name } : knownRefs.get(id);
  };
  const cents = centsFromInput(amount);
  const resolvedCustomShares = useMemo(() => {
    if (!customSplit || settlement || splits.length < 2 || !cents) return null;
    const map: Record<string, number> = {};
    let sum = 0;
    for (const id of splits) {
      const raw = (customShares[id] ?? '').trim();
      const val = raw === '' || raw === '0' || raw === '0,00' || raw === '0.00' ? 0 : centsFromInput(raw);
      if (val === undefined || val < 0) return { map, sum, valid: false };
      map[id] = val;
      sum += val;
    }
    return { map, sum, valid: sum === cents };
  }, [customSplit, settlement, splits, customShares, cents]);
  const title = `${group.icon} ${group.name || t('finance.household')} · ${t(
    entry ? 'common.edit' : settlement ? 'finance.paymentShort' : 'finance.addExpense',
  )}`;
  const valid =
    !!cents &&
    !!date &&
    !!label.trim() &&
    !!payer &&
    splits.length > 0 &&
    (!settlement || (splits.length === 1 && !splits.includes(payer))) &&
    (!customSplit || settlement || splits.length < 2 || Boolean(resolvedCustomShares?.valid));

  const preview =
    settlement && valid && cents
      ? paymentPreview(
          groupEntries.filter((e) => e.id !== entry?.id),
          payer,
          splits[0],
          cents,
        )
      : null;
  const balanceText = (n: number) =>
    n === 0 ? t('finance.settled') : t(n < 0 ? 'finance.owes' : 'finance.gets', { amount: money(Math.abs(n)) });
  const save = () => {
    if (snapshot !== financeStore.get()) {
      setChanged(true);
      setWarning(false);
      return;
    }
    if (!valid || !cents) return;
    const source = ref(payer);
    const participants = splits.map(ref).filter((p): p is FinancePerson => !!p);
    if (!source || participants.length !== splits.length) {
      setWarning(false);
      setChanged(true);
      return;
    }
    const shares = customSplit && !settlement && splits.length >= 2 && resolvedCustomShares?.valid ? resolvedCustomShares.map : undefined;
    onSave({
      id: entry?.id ?? uid(),
      group: group.name,
      title: label.trim(),
      date,
      cents,
      payer: source,
      participants,
      ...(shares ? { shares } : {}),
      settlement,
    });
  };

  if (remove && entry)
    return (
      <ConfirmDialog
        title={t('finance.removeExpense')}
        confirmLabel={t('common.delete')}
        onClose={() => setRemove(false)}
        onConfirm={() => {
          if (snapshot !== financeStore.get()) {
            setChanged(true);
            setRemove(false);
            return;
          }
          financeStore.set((cur) => ({ ...cur, expenses: cur.expenses.filter((item) => item.id !== entry.id) }));
          saved();
          onClose();
        }}
      >
        {entry.title}
      </ConfirmDialog>
    );
  if (warning && cents)
    return (
      <ConfirmDialog
        title={t('finance.checkPayment')}
        confirmLabel={t('finance.record', { amount: money(cents) })}
        onClose={() => setWarning(false)}
        onConfirm={save}
      >
        <strong>
          {ref(payer)?.name} → {ref(splits[0])?.name} · {money(cents)}
        </strong>
        <p>{t('finance.checkHint')}</p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (preview?.warn) setWarning(true);
          else save();
        }}
        className="modal finance-editor"
      >
        {changed && (
          <OverlayToast tone="danger" onClose={onClose}>
            {t('finance.changed')}
          </OverlayToast>
        )}
        <h2>{title}</h2>
        <div className="finance-fields">
          <label>
            {t('finance.amount')}
            <input
              className="fin-amount-input fin-amount-lg"
              inputMode="decimal"
              autoComplete="off"
              autoFocus={!entry}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </label>
          <label>
            {t('finance.description')}
            <input value={label} onChange={(event) => setLabel(event.target.value)} required />
          </label>
        </div>
        {suggestions.length > 0 && (
          <div className="fin-quick-presets" role="group" aria-label={t('finance.usualTitles')}>
            {suggestions.map((title) => (
              <button
                key={title}
                type="button"
                className={`chip small${label === title ? ' on' : ''}`}
                aria-pressed={label === title}
                onClick={() => setLabel(title)}
              >
                {title}
              </button>
            ))}
          </div>
        )}
        <div className="finance-fields">
          <label>
            {t('finance.date')}
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
        </div>
        <fieldset>
          <legend>{t('finance.paidBy')}</legend>
          <PersonPicker
            mode="single"
            className="finance-pills"
            label={t('finance.paidBy')}
            members={people}
            value={payer}
            onChange={(id) => id && setPayer(id)}
          />
        </fieldset>
        <fieldset>
          <legend>{t(settlement ? 'finance.recipient' : 'finance.split')}</legend>
          {settlement ? (
            <PersonPicker
              className="finance-pills"
              label={t('finance.recipient')}
              mode="single"
              members={people}
              value={splits[0] ?? null}
              onChange={(id) => id && setSplits([id])}
            />
          ) : (
            <>
              <PersonPicker
                className="finance-pills"
                mode="multi"
                label={t('finance.split')}
                members={people}
                selectedIds={splits}
                onToggle={({ id }) => setSplits((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
              />
              {splits.length > 1 && (
                <div style={{ marginTop: 10 }}>
                  <OptionGroup<'equal' | 'custom'>
                    size="small"
                    label={t('finance.splitModeLabel')}
                    value={customSplit ? 'custom' : 'equal'}
                    onChange={(next) => {
                      const on = next === 'custom';
                      setCustomSplit(on);
                      if (on && cents) {
                        const init: Record<string, string> = {};
                        splits.forEach((id, i) => {
                          init[id] = (splitCents(cents, splits.length, i) / 100).toFixed(2).replace('.', ',');
                        });
                        setCustomShares(init);
                      }
                    }}
                    options={[
                      { value: 'equal', label: t('finance.splitEqual') },
                      { value: 'custom', label: t('finance.splitCustom') },
                    ]}
                  />
                  {customSplit && (
                    <div className="finance-fields" style={{ marginTop: 8 }}>
                      {splits.map((id) => (
                        <label key={id}>
                          {ref(id)?.name ?? id}
                          <input
                            inputMode="decimal"
                            value={customShares[id] ?? ''}
                            placeholder="0,00"
                            onChange={(e) => setCustomShares((cur) => ({ ...cur, [id]: e.target.value }))}
                          />
                        </label>
                      ))}
                      {cents && resolvedCustomShares && !resolvedCustomShares.valid && (
                        <small className="muted" role="status">
                          {t('finance.splitDiff', { amount: money(Math.abs(cents - resolvedCustomShares.sum)) })}
                        </small>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </fieldset>
        {valid && cents && (
          <div className="fin-preview" aria-live="polite">
            {preview ? (
              <>
                <strong>
                  {ref(payer)?.name} → {ref(splits[0])?.name} · {money(cents)}
                </strong>
                <span>
                  {ref(payer)?.name} · {balanceText(preview.from)}
                </span>
                <strong>{t('finance.remaining')}</strong>
                <span>
                  {ref(payer)?.name} · {balanceText(preview.afterFrom)}
                </span>
                <span>
                  {ref(splits[0])?.name} · {balanceText(preview.afterTo)}
                </span>
                <small>{t('finance.recordOnly')}</small>
              </>
            ) : (
              splits.map((id, i) => (
                <span key={id}>
                  {ref(id)?.name} ·{' '}
                  {money(
                    customSplit && resolvedCustomShares?.valid ? (resolvedCustomShares.map[id] ?? 0) : splitCents(cents, splits.length, i),
                  )}
                </span>
              ))
            )}
          </div>
        )}
        <FormButtons
          onClose={onClose}
          disabled={!valid || changed}
          submitLabel={preview && cents ? t('finance.record', { amount: money(cents) }) : undefined}
          extra={
            entry && (
              <button type="button" className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}
