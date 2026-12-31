import { useCallback, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import {
  saveFlatshareSupply,
  toggleFlatshareSupply,
  upsertFlatshareRule,
  type FlatshareSupply,
  type FlatshareRule,
  type FlatshareState,
} from '../lib/flatshare';
import type { BoardView } from '../lib/flatshareNav';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { useStore } from '../store';

type Shop = (item: FlatshareSupply) => void;
interface Props {
  kind: BoardView;
  state: FlatshareState;
  onShop?: Shop;
  onClose: () => void;
  onDelete: (kind: BoardView, id: string) => void;
  onDialog: (dialog: HTMLDialogElement | null) => void;
}
const ruleIcons = ['📌', '🌙', '🍳', '📶', '🚿', '🪴', '🍽️', '🔑'];
const supplyIcons = ['🧴', '🧻', '🧼', '🗑️', '🫧', '🧽', '🧂', '🛒'];

export function ShoppingButton({ item, onShop }: { item: FlatshareSupply; onShop: Shop }) {
  return (
    <button
      type="button"
      className="wg-shop"
      aria-label={t('flatshare.toShoppingBtn') + ' · ' + item.name}
      title={t('flatshare.toShoppingBtn')}
      onClick={() => onShop(item)}
    >
      <GlyphIcon name="shopping" glyph="🛒" />
    </button>
  );
}

type Edit = { kind: 'supplies'; item?: FlatshareSupply } | { kind: 'rules'; item?: FlatshareRule };

export function BoardManager(props: Props) {
  const { kind, state, onClose, onShop, onDelete, onDialog } = props;
  const { deviceMemberId, memberById } = useStore();
  const [edit, setEdit] = useState<Edit | null>(null);
  const title = edit
    ? t(
        edit.kind === 'supplies'
          ? edit.item
            ? 'flatshare.editSupply'
            : 'flatshare.addSupply'
          : edit.item
            ? 'flatshare.editRule'
            : 'flatshare.addRule',
      )
    : t(kind === 'supplies' ? 'flatshare.allSupplies' : 'flatshare.allRules');
  const portal = useCallback((el: HTMLDivElement | null) => onDialog(el?.closest('dialog') ?? null), [onDialog]);
  return (
    <Modal
      label={title}
      onClose={onClose}
      onBack={() => {
        if (!edit) return false;
        setEdit(null);
        return true;
      }}
    >
      <div ref={portal} className="modal wg-dialog wg-manager">
        <ManagerHeader title={title} back={edit ? () => setEdit(null) : undefined} onClose={onClose} />
        {edit ? (
          <ItemEditor edit={edit} onCancel={() => setEdit(null)} onDelete={onDelete} />
        ) : (
          <>
            <div className="wg-dialog-body" key="list">
              {!state[kind].length && (
                <p className="muted">{t(kind === 'supplies' ? 'flatshare.emptySupplies' : 'flatshare.emptyRules')}</p>
              )}
              {kind === 'supplies'
                ? state.supplies.map((s) => {
                    const buyerName = s.lastBuyerId ? memberById.get(s.lastBuyerId)?.name : undefined;
                    return (
                      <div className="wg-manager-row" key={s.id}>
                        <button
                          type="button"
                          className="wg-supply-main"
                          aria-pressed={s.status === 'low'}
                          onClick={() => {
                            toggleFlatshareSupply(s.id, deviceMemberId ?? undefined);
                            playSound('shopPop');
                            haptic('tap');
                          }}
                        >
                          <span aria-hidden>{s.emoji}</span>
                          <span>
                            {s.name}
                            <small>
                              {s.status === 'low'
                                ? t('flatshare.supplyLow')
                                : buyerName
                                  ? t('flatshare.supplyOkBy', { name: buyerName })
                                  : t('flatshare.supplyOk')}
                            </small>
                          </span>
                        </button>
                        {s.status === 'low' && onShop && <ShoppingButton item={s} onShop={onShop} />}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('common.edit') + ' · ' + s.name}
                          onClick={() => setEdit({ kind, item: s })}
                        >
                          <GlyphIcon name="edit" glyph="✎" />
                        </button>
                      </div>
                    );
                  })
                : state.rules.map((r) => (
                    <button type="button" className="wg-manager-row wg-rule-main" key={r.id} onClick={() => setEdit({ kind, item: r })}>
                      <span aria-hidden>{r.emoji}</span>
                      <span>
                        {r.title}
                        {r.body && <small>{r.body}</small>}
                      </span>
                      <GlyphIcon name="edit" glyph="✎" />
                    </button>
                  ))}
            </div>
            <footer>
              <button type="button" className="btn primary" onClick={() => setEdit({ kind })}>
                {t(kind === 'supplies' ? 'flatshare.addSupply' : 'flatshare.addRule')}
              </button>
            </footer>
          </>
        )}
      </div>
    </Modal>
  );
}

function ManagerHeader({ title, back, onClose }: { title: string; back?: () => void; onClose: () => void }) {
  const close = useModalClose(onClose);
  return (
    <header>
      {back && (
        <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={back}>
          <GlyphIcon name="wappLeft" glyph="‹" />
        </button>
      )}
      <h2>{title}</h2>
      <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}>
        <GlyphIcon name="wappClose" glyph="×" />
      </button>
    </header>
  );
}

function ItemEditor({ edit, onCancel, onDelete }: { edit: Edit; onCancel: () => void; onDelete: Props['onDelete'] }) {
  const stock = edit.kind === 'supplies';
  const [name, setName] = useState((stock ? edit.item?.name : edit.item?.title) ?? '');
  const [body, setBody] = useState(!stock ? (edit.item?.body ?? '') : '');
  const [quiet, setQuiet] = useState(!stock ? edit.item?.quiet : undefined);
  const quietValid = !quiet || (quiet.from && quiet.to && quiet.from !== quiet.to);
  const icons = stock ? supplyIcons : ruleIcons;
  const [emoji, setEmoji] = useState(edit.item?.emoji ?? icons[0]);
  const [low, setLow] = useState(!stock || edit.item?.status !== 'ok');
  return (
    <form
      className="wg-item-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !quietValid) return;
        if (stock) saveFlatshareSupply({ ...edit.item, name, emoji, status: low ? 'low' : 'ok' });
        else upsertFlatshareRule({ id: edit.item?.id, title: name, emoji, body, quiet });
        playSound('eventSaved');
        haptic('tap');
        onCancel();
      }}
    >
      <div className="wg-dialog-body">
        <label className="event-field">
          <span>{t(stock ? 'flatshare.itemName' : 'flatshare.ruleName')}</span>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(stock ? 'flatshare.addSupplyPlaceholder' : 'flatshare.ruleTitlePlaceholder')}
          />
        </label>
        {stock ? (
          <label className="wg-pin-check">
            <input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />
            {t('flatshare.supplyLow')}
          </label>
        ) : (
          <>
            <label className="event-field">
              <span>{t('flatshare.ruleBody')}</span>
              <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('flatshare.ruleBodyPlaceholder')} />
            </label>
            <label className="wg-pin-check">
              <input
                type="checkbox"
                checked={!!quiet}
                onChange={(e) => setQuiet(e.target.checked ? { from: '22:00', to: '07:00' } : undefined)}
              />
              {t('flatshare.quietHours')}
            </label>
            {quiet && (
              <>
                <div className="wg-times">
                  <label className="event-field">
                    <span>{t('flatshare.fromTime')}</span>
                    <input type="time" required value={quiet.from} onChange={(e) => setQuiet({ ...quiet, from: e.target.value })} />
                  </label>
                  <label className="event-field">
                    <span>{t('flatshare.toTime')}</span>
                    <input type="time" required value={quiet.to} onChange={(e) => setQuiet({ ...quiet, to: e.target.value })} />
                  </label>
                </div>
                <label className="wg-pin-check">
                  <input
                    type="checkbox"
                    checked={!!quiet.weekdays}
                    onChange={(e) => setQuiet({ ...quiet, weekdays: e.target.checked || undefined })}
                  />
                  {t('flatshare.quietWeekdays')}
                </label>
              </>
            )}
          </>
        )}
        <div className="wg-emoji-row" role="group" aria-label={t('flatshare.symbol')}>
          {(icons.includes(emoji) ? icons : [emoji, ...icons]).map((icon) => (
            <button type="button" key={icon} aria-pressed={emoji === icon} onClick={() => setEmoji(icon)}>
              {icon}
            </button>
          ))}
        </div>
      </div>
      <footer>
        {edit.item && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              if (edit.item) onDelete(edit.kind, edit.item.id);
              onCancel();
            }}
          >
            {t('common.delete')}
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn primary" disabled={!name.trim() || !quietValid}>
          {t('common.save')}
        </button>
      </footer>
    </form>
  );
}
