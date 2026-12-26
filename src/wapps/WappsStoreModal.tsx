import { Modal } from '../components/Modal';
import type { ModuleId } from '../lib/moduleIds';
import { t } from '../i18n';
import { AppWappsStore, type StoreControls, type WappStoreTarget } from './WappsStore';

export type { StoreControls } from './WappsStore';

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
