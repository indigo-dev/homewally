import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import { playSound } from '../lib/sounds';
import type { StoreEntry } from './entries';
import { uninstallWapp } from './lifecycle';

export function WappUninstallDialog({
  entry,
  onClose,
  onUninstalled,
}: {
  entry: StoreEntry;
  onClose: () => void;
  onUninstalled: () => void;
}) {
  return (
    <ConfirmDialog
      title={t('wappsStore.uninstallTitle', { name: entry.name })}
      confirmLabel={t('wappsStore.uninstall')}
      onClose={onClose}
      onConfirm={() => {
        uninstallWapp(entry.module);
        playSound('shopPop');
        onUninstalled();
      }}
    >
      <p>{t(entry.pack ? 'wappsStore.removePackageNote' : 'wappsStore.uninstallNote')}</p>
    </ConfirmDialog>
  );
}
