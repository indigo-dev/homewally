import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { AppWappsStore, type WappStoreTarget } from './WappsStore';

export function WappsStoreModal({
  onClose,
  onOpenModule,
  target,
}: {
  onClose: () => void;
  onOpenModule: (id: ModuleId) => void;
  target?: WappStoreTarget;
}) {
  return (
    <Modal onClose={onClose} label={t('wappsStore.title')}>
      <div className="modal wapp-store-modal">
        <header className="wapp-store-modal-head">
          <div className="wapp-store-modal-title">
            <span className="wapp-store-modal-icon" aria-hidden>
              <GlyphIcon glyph="🛍️" name="wappStore" />
            </span>
            <h2>{t('wappsStore.title')}</h2>
          </div>
          <WappsStoreDoneButton onClose={onClose} />
        </header>
        <div className="wapp-store-modal-body">
          <AppWappsStore onOpenModule={onOpenModule} target={target} />
        </div>
      </div>
    </Modal>
  );
}

function WappsStoreDoneButton({ onClose }: { onClose: () => void }) {
  const smoothClose = useModalClose(onClose);
  return (
    <button type="button" className="btn primary" onClick={smoothClose}>
      {t('common.done')}
    </button>
  );
}
