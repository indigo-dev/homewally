import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { PinCheck } from '../cycle/CyclePin';
import '../cycle/cycle.css';
import { t } from '../i18n';
import type { Member } from '../types';

/** Before saving: whose protected cycle data go into the file? Without a PIN they stay out, and that is said. */
export function BackupPins({
  members,
  onSave,
  onClose,
}: {
  members: Member[];
  onSave: (opened: ReadonlySet<string>) => void;
  onClose: () => void;
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<Member | null>(null);
  return (
    <Modal onClose={onClose} label={t('pin.backup.title')}>
      <div className="modal cyc-pin-dialog">
        <h2>{t('pin.backup.title')}</h2>
        {asking ? (
          <PinCheck
            key={asking.id}
            member={asking}
            onOpen={() => {
              setOpened(new Set(opened).add(asking.id));
              setAsking(null);
            }}
          />
        ) : (
          <>
            <p>{t('pin.backup.text')}</p>
            {members.map((m) => (
              <div key={m.id} className="cyc-pin-person">
                <Avatar member={m} size={36} ring={false} />
                <strong>{m.name}</strong>
                {opened.has(m.id) ? (
                  <span>✓ {t('pin.backup.included')}</span>
                ) : (
                  <button type="button" className="btn" onClick={() => setAsking(m)}>
                    {t('pin.enter')}
                  </button>
                )}
              </div>
            ))}
            {opened.size > 0 && <p className="muted small">{t('pin.backup.plain')}</p>}
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => (asking ? setAsking(null) : onClose())}>
            {asking ? t('common.back') : t('common.cancel')}
          </button>
          {!asking && (
            <button type="button" className="btn primary" onClick={() => onSave(opened)}>
              {opened.size === members.length ? t('pin.backup.save') : t('pin.backup.saveWithout')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
