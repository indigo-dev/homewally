import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { locale, t } from '../i18n';
import { removePetSupply, upsertPetSupply, type PetProfile, type PetSupply } from '../lib/pets';
import { playSound } from '../lib/sounds';
import { parseQuantity } from './format';

const plain = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 2, useGrouping: false });

export function PetSupplyEditor({
  pet,
  supply,
  first,
  onClose,
}: {
  pet: PetProfile;
  supply?: PetSupply;
  first: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(supply?.name ?? (first ? t('pets.supply.food') : ''));
  const [kind, setKind] = useState<PetSupply['kind']>(supply?.kind ?? (first ? 'bulk' : 'count'));
  const unit = kind === 'bulk' ? 1000 : 1;
  const start = (n?: number) => (n === undefined ? '' : plain(n / (supply!.kind === 'bulk' ? 1000 : 1)));
  const [amount, setAmount] = useState(start(supply?.amount));
  const [pack, setPack] = useState(start(supply?.pack));
  const [portion, setPortion] = useState(supply?.portion ? plain(supply.portion) : '');
  const [confirm, setConfirm] = useState(false);

  const size = parseQuantity(pack);
  // a new pack is full until someone says otherwise
  const left = amount.trim() || supply ? parseQuantity(amount) : size;
  const each = portion.trim() ? parseQuantity(portion) : 0;
  const whole = (n?: number) => n === undefined || kind === 'bulk' || Number.isInteger(n);
  const valid = !!name.trim() && !!size && left !== undefined && each !== undefined && whole(size) && whole(left);

  function save(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const ok = upsertPetSupply({
      id: supply?.id,
      createdAt: supply?.createdAt,
      petId: pet.id,
      name,
      kind,
      amount: left * unit,
      pack: size * unit,
      ...(kind === 'bulk' && each ? { portion: each } : {}),
      ...(supply?.listId ? { listId: supply.listId } : {}),
    });
    if (ok) playSound('eventSaved');
    onClose();
  }

  if (confirm && supply)
    return (
      <ConfirmDialog
        title={t('pets.supply.delete', { name: supply.name })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          removePetSupply(supply.id);
          playSound('shopPop');
          onClose();
        }}
        onClose={() => setConfirm(false)}
      >
        <p>{t('pets.supply.deleteHint')}</p>
      </ConfirmDialog>
    );
  const label = `${pet.name} · ${t('pets.supply.title')}`;
  return (
    <Modal label={label} onClose={onClose}>
      <form className="modal event-editor pet-editor" onSubmit={save}>
        <div className="event-editor-head">
          <h2>{label}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <OptionGroup<PetSupply['kind']>
            size="default"
            label={t('pets.supply.title')}
            value={kind}
            onChange={setKind}
            options={(['bulk', 'count'] as const).map((value) => ({ value, label: t(`pets.supply.${value}`) }))}
          />
          <label className="event-field">
            <span>{t('pets.supply.name')}</span>
            <input
              value={name}
              maxLength={80}
              required
              placeholder={t('pets.supply.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="field-row">
            <label className="event-field">
              <span>{t(`pets.supply.${kind}Pack`)}</span>
              <input value={pack} inputMode="decimal" required onChange={(e) => setPack(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t(`pets.supply.${kind}Left`)}</span>
              <input value={amount} inputMode="decimal" placeholder={pack} onChange={(e) => setAmount(e.target.value)} />
            </label>
          </div>
          {kind === 'bulk' && (
            <label className="event-field">
              <span>{t('pets.supply.portion')}</span>
              <input value={portion} inputMode="decimal" onChange={(e) => setPortion(e.target.value)} />
              <span className="muted small">{t('pets.supply.portionHint')}</span>
            </label>
          )}
          {supply && !!size && (
            <button type="button" className="btn" onClick={() => setAmount(plain((parseQuantity(amount) ?? 0) + size))}>
              {t('pets.supply.refill')}
            </button>
          )}
        </div>
        <div className="event-editor-foot">
          {supply && (
            <button type="button" className="btn danger" onClick={() => setConfirm(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
