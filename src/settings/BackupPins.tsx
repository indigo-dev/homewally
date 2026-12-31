import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { PinCheck } from '../components/PinAccess';
import { t } from '../i18n';
import { protectedKey, type ProtectedEntry } from '../lib/backup';
import { cyclePins } from '../lib/cyclePin';
import { healthPins } from '../lib/healthPin';

const PINS = { cycle: cyclePins, health: healthPins };

/** Before saving: which protected records go into the file? Without a PIN they stay out, and that is said. */
export function BackupPins({
  entries,
  onSave,
  onClose,
}: {
  entries: ProtectedEntry[];
  onSave: (opened: ReadonlySet<string>) => void;
  onClose: () => void;
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<ProtectedEntry | null>(null);
  return (
    <Modal onClose={onClose} label={t('pin.backup.title')}>
      <div className="modal pin-dialog">
        <h2>{t('pin.backup.title')}</h2>
        {asking ? (
          <PinCheck
            key={protectedKey(asking.area, asking.member.id)}
            pins={PINS[asking.area]}
            member={asking.member}
            onOpen={() => {
              setOpened(new Set(opened).add(protectedKey(asking.area, asking.member.id)));
              setAsking(null);
            }}
          />
        ) : (
          <>
            <p>{t('pin.backup.text')}</p>
            {entries.map((entry) => (
              <div key={protectedKey(entry.area, entry.member.id)} className="pin-person">
                <Avatar member={entry.member} size={36} ring={false} />
                <strong>
                  {entry.member.name} · {t(`titles.${entry.area}`)}
                </strong>
                {opened.has(protectedKey(entry.area, entry.member.id)) ? (
                  <span>✓ {t('pin.backup.included')}</span>
                ) : (
                  <button type="button" className="btn" onClick={() => setAsking(entry)}>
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
              {opened.size === entries.length ? t('pin.backup.save') : t('pin.backup.saveWithout')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
