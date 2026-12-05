import { useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal, useModalClose } from '../components/Modal';
import { locale, t } from '../i18n';
import { fmt } from '../lib/dates';
import type { Expense, FinancePerson } from '../lib/finance';
import { parseYmd } from '../lib/localEvents';
import type { Member } from '../types';

export function ExpenseImport({ members, onImport }: { members: Member[]; onImport: (items: Expense[]) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<{ expenses: Expense[]; skipped: number } | null>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setFailed(false);
    setLoading(true);
    try {
      const { readExpenseWorkbook } = await import('./readExpenseWorkbook');
      const result = await readExpenseWorkbook(file, members);
      if (result.expenses.length) setPreview(result);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
      setLoading(false);
    }
  };
  return (
    <>
      <button className="btn" type="button" disabled={loading} onClick={() => fileInput.current?.click()}>
        {t(loading ? 'common.loading' : 'finance.importSplid')}
      </button>
      <input
        hidden
        ref={fileInput}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(event) => void read(event.target.files?.[0])}
      />
      {failed && (
        <small className="error" role="status">
          {t('finance.importError')}
        </small>
      )}
      {preview && (
        <Modal onClose={() => setPreview(null)} label={t('finance.importTitle')}>
          <Preview
            preview={preview}
            members={members}
            onClose={() => setPreview(null)}
            onConfirm={() => {
              onImport(preview.expenses);
              setPreview(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}

function Preview({
  preview,
  members,
  onClose,
  onConfirm,
}: {
  preview: { expenses: Expense[]; skipped: number };
  members: Member[];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const close = useModalClose(onClose);
  const currency = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' });
  const person = (ref: FinancePerson) =>
    members.find((member) => member.id === ref.memberId) ?? {
      id: ref.id,
      name: ref.name,
      avatar: { type: 'initials' as const },
      color: 'var(--accent)',
    };
  return (
    <div className="modal finance-editor">
      <h2>{t('finance.importTitle')}</h2>
      <p className="muted">{t('finance.importHint')}</p>
      {preview.skipped > 0 && <p className="warn">{t('finance.importSkipped', { n: preview.skipped })}</p>}
      <ul className="finance-import-preview">
        {preview.expenses.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.title}</strong>
            <span>{currency.format(entry.cents / 100)}</span>
            <div className="finance-person">
              <span className="muted">{t('finance.paidBy')}</span>
              <Avatar size={24} ring={false} member={person(entry.payer)} />
              {entry.payer.name}
            </div>
            <small>{fmt(parseYmd(entry.date), { dateStyle: 'medium' })}</small>
            <div className="finance-import-split finance-person">
              <span className="muted">{t('finance.split')}</span>
              {entry.participants.map((ref) => (
                <span className="finance-person" key={ref.id}>
                  <Avatar size={24} ring={false} member={person(ref)} />
                  {ref.name}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="modal-actions finance-form-actions">
        <button className="btn" onClick={close}>
          {t('common.cancel')}
        </button>
        <button className="btn primary" onClick={onConfirm}>
          {t('finance.importConfirm')}
        </button>
      </div>
    </div>
  );
}
