import type { RefObject } from 'react';
import { Modal } from '../components/Modal';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { AppWappsStore, type WappStoreTarget } from './WappsStore';

export interface StoreControls {
  backRef: RefObject<(() => boolean) | null>;
  onClose: () => void;
  onManage: () => void;
  onManageDesigns: () => void;
}

export function WappsStoreModal(
  props: StoreControls & {
    onOpenModule: (id: ModuleId) => void;
    target?: WappStoreTarget;
  },
) {
  return (
    <Modal
      onClose={props.onClose}
      onBack={() => props.backRef.current?.() ?? false}
      layerClass="modal-backdrop wapp-store-layer"
      label={t('wappsStore.title')}
    >
      <div className="modal wapp-store-modal">
        <AppWappsStore {...props} />
      </div>
    </Modal>
  );
}
