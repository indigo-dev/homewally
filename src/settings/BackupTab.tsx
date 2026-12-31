import { useCallback, useEffect, useRef, useState } from 'react';
import { OverlayToast } from '../components/OverlayToast';
import { useStore } from '../store';
import { applyBackup, exportBackup, protectedEntries, protectedKey, readBackupFile, type BackupPayload } from '../lib/backup';
import { fmt } from '../lib/dates';
import { storage } from '../lib/persisted';
import { hasDemoData, loadDemo, removeDemo, resetApp, useDemoSummary, type DemoSummary } from '../lib/demoData';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { BackupPins } from './BackupPins';
import { Group } from './controls';
import { t } from '../i18n';
import { capabilities } from '../native/platform';

/** what "remove demo data" deletes, one line per area */
function demoParts(s: DemoSummary): string[] {
  const parts = (['members', 'pinboard', 'shopping', 'places', 'photos', 'other'] as const)
    .filter((k) => s[k] > 0)
    .map((k) => t(`settings.backup.demoParts.${k}`, { n: s[k] }));
  if (s.settings) parts.push(t('settings.backup.demoParts.settings'));
  return parts;
}

export function BackupTab() {
  const { config, replaceConfig } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => setDialog(node?.closest('dialog') ?? null), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<'demo' | 'reset' | null>(null);
  const [pendingImport, setPendingImport] = useState<{ backup: BackupPayload; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [askPins, setAskPins] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => {
    const raw = storage.read('fc.backup.lastExportAt');
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  });
  const demo = useDemoSummary();
  const parts = demoParts(demo);
  useEffect(() => {
    if (!msg?.ok) return;
    const timer = window.setTimeout(() => setMsg(null), 3500);
    return () => window.clearTimeout(timer);
  }, [msg]);

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null);
    setPendingImport(null);
    try {
      const backup = await readBackupFile(f);
      const calendars = t('settings.backup.calendars', { n: backup.config.calendars.length });
      setPendingImport({
        backup,
        message: t('settings.backup.confirmImport', { n: backup.config.members.length, calendars }),
      });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async (opened: ReadonlySet<string>) => {
    setAskPins(false);
    setMsg(null);
    setExporting(true);
    const missing = protectedEntries(config).filter((e) => !opened.has(protectedKey(e.area, e.member.id)));
    try {
      const saved = await exportBackup(config, opened);
      if (saved) {
        const ts = Date.now();
        storage.write('fc.backup.lastExportAt', ts);
        setLastBackupAt(ts);
        setMsg({
          ok: true,
          text: missing.length
            ? t('pin.backup.savedWithout', { names: missing.map((e) => `${e.member.name} (${t(`titles.${e.area}`)})`).join(', ') })
            : t('settings.backup.exported'),
        });
      }
    } catch {
      setMsg({ ok: false, text: t('settings.backup.exportFailed') });
    } finally {
      setExporting(false);
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    try {
      applyBackup(pendingImport.backup, replaceConfig);
      setMsg({ ok: true, text: t('settings.backup.imported') });
    } catch {
      setMsg({ ok: false, text: t('settings.backup.importFailed') });
    }
    setPendingImport(null);
  };

  const onRemoveDemo = async () => {
    setBusy(true);
    try {
      await removeDemo();
      setMsg({ ok: true, text: t('settings.backup.demoRemoved') });
    } catch {
      setMsg({ ok: false, text: t('settings.demoFailed') });
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };

  const onReset = async () => {
    setBusy(true);
    try {
      await resetApp();
      window.location.reload();
    } catch {
      setBusy(false);
      setAsk(null);
      setMsg({ ok: false, text: t('settings.resetFailed') });
    }
  };

  return (
    <div className="form narrow" ref={attach}>
      <p>{t('settings.backup.intro')}</p>
      <p className="warn">{t('settings.backup.warn')}</p>
      <p className="muted">
        {t(capabilities.nativeFilePicker ? 'settings.backup.exportTargetAndroid' : 'settings.backup.exportTargetWeb')}
      </p>
      <div className="row-actions">
        <button
          className="btn primary"
          disabled={exporting}
          onClick={() => (protectedEntries(config).length ? setAskPins(true) : void save(new Set()))}
        >
          {t('settings.backup.export')}
        </button>
        <button className="btn" disabled={exporting} onClick={() => fileRef.current?.click()}>
          {t('settings.backup.import')}
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
      </div>
      <p className="muted small">
        {lastBackupAt
          ? t('settings.backup.lastBackupAt', {
              date: fmt(new Date(lastBackupAt), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
            })
          : t('settings.backup.lastBackupNever')}
      </p>
      {msg && (
        <OverlayToast portalTarget={dialog} tone={msg.ok ? 'ok' : 'danger'} onClose={() => setMsg(null)}>
          {msg.text}
        </OverlayToast>
      )}

      <details className="settings-data">
        <summary>{t('settings.backup.demoTitle')}</summary>
        <Group note={t('settings.backup.demoNote')}>
          {hasDemoData(demo) ? (
            <ul className="demo-parts">
              {parts.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t('settings.backup.demoNone')}</p>
          )}
          <div className="row-actions">
            <button
              className="btn danger"
              disabled={busy || !hasDemoData(demo)}
              onClick={() => {
                setMsg(null);
                setAsk('demo');
              }}
            >
              {t('settings.backup.demoRemove')}
            </button>
            {demo.members === 0 && (
              <button
                className="btn ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await loadDemo().photos;
                    setMsg({ ok: true, text: t('settings.backup.demoLoaded') });
                  } catch {
                    setMsg({ ok: false, text: t('settings.demoFailed') });
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('settings.backup.demoLoad')}
              </button>
            )}
          </div>
        </Group>
      </details>

      <details className="settings-data">
        <summary>{t('settings.backup.resetTitle')}</summary>
        <Group note={t('settings.backup.resetNote')}>
          <div className="row-actions">
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => {
                setMsg(null);
                setAsk('reset');
              }}
            >
              {t('settings.backup.resetAll')}
            </button>
          </div>
        </Group>
      </details>

      {askPins && (
        <BackupPins entries={protectedEntries(config)} onSave={(opened) => void save(opened)} onClose={() => setAskPins(false)} />
      )}
      {pendingImport && (
        <ConfirmDialog
          title={t('settings.backup.import')}
          confirmLabel={t('settings.backup.import')}
          onConfirm={confirmImport}
          onClose={() => setPendingImport(null)}
        >
          <p>{pendingImport.message}</p>
        </ConfirmDialog>
      )}
      {ask === 'demo' && (
        <ConfirmDialog
          title={t('settings.backup.demoRemoveTitle')}
          confirmLabel={t('settings.backup.demoRemoveConfirm')}
          busy={busy}
          onConfirm={onRemoveDemo}
          onClose={() => setAsk(null)}
        >
          <ul className="demo-parts">
            {parts.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="muted">{t('settings.backup.demoNote')}</p>
        </ConfirmDialog>
      )}
      {ask === 'reset' && (
        <ConfirmDialog
          title={t('settings.backup.resetConfirmTitle')}
          confirmLabel={t('settings.backup.resetConfirm')}
          busy={busy}
          onConfirm={onReset}
          onClose={() => setAsk(null)}
        >
          <p>{t('settings.backup.confirmReset')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
