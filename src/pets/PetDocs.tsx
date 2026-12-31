import { useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { addPetDoc, removePetDocs, renamePetDoc, usePetDocImage, usePetDocs, type PetDocEntry } from '../lib/petDocs';
import type { PetProfile } from '../lib/pets';

function Thumb({ doc, onOpen }: { doc: PetDocEntry; onOpen: () => void }) {
  const url = usePetDocImage(doc.id, 'thumb');
  return (
    <button type="button" className="pet-doc" onClick={onOpen}>
      {url ? <img src={url} alt="" /> : <span className="pet-doc-blank" />}
      <strong>{doc.title || t('pets.docs.untitled')}</strong>
    </button>
  );
}

function Viewer({ doc, onClose }: { doc: PetDocEntry; onClose: () => void }) {
  const url = usePetDocImage(doc.id, 'full');
  const [title, setTitle] = useState(doc.title);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  if (confirm)
    return (
      <ConfirmDialog
        title={t('pets.docs.delete', { name: doc.title || t('pets.docs.untitled') })}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirm(false)}
        onConfirm={() =>
          void removePetDocs((x) => x.id === doc.id)
            .then(onClose)
            .catch(() => {
              setFailed(true);
              setConfirm(false);
            })
        }
      >
        <p>{t('pets.docs.deleteHint')}</p>
      </ConfirmDialog>
    );
  const save = () => {
    if (title.trim() === doc.title) onClose();
    else
      void renamePetDoc(doc.id, title)
        .then(onClose)
        .catch(() => setFailed(true));
  };
  return (
    <Modal label={doc.title || t('pets.docs.untitled')} onClose={save}>
      <div className="modal pet-dialog-wide pet-doc-view">
        <div className="pet-dialog-head">
          <input
            aria-label={t('pets.docs.name')}
            value={title}
            maxLength={80}
            placeholder={t('pets.docs.namePlaceholder')}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="button" className="icon-btn" onClick={save} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="pet-dialog-body">
          {failed && <p role="alert">{t('pets.docs.failed')}</p>}
          {url ? <img src={url} alt={doc.title} /> : url === null && <p role="alert">{t('pets.docs.missing')}</p>}
          <button type="button" className="btn danger" onClick={() => setConfirm(true)}>
            {t('common.delete')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Photos of the vaccination record and other papers. They never leave this device. */
export function PetDocs({ pet }: { pet: PetProfile }) {
  const docs = usePetDocs(pet.id);
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string>();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const shown = docs.find((d) => d.id === open);
  async function add(picked?: File) {
    if (!picked || state === 'busy') return;
    setState('busy');
    try {
      const id = await addPetDoc(pet.id, docs.length ? '' : t('pets.docs.first'), picked);
      setState('idle');
      setOpen(id);
    } catch {
      setState('failed');
    }
    if (file.current) file.current.value = '';
  }
  return (
    <section className="pet-docs">
      <h4>{t('pets.docs.title')}</h4>
      <div className="pet-doc-row">
        {docs.map((d) => (
          <Thumb key={d.id} doc={d} onOpen={() => setOpen(d.id)} />
        ))}
        <button type="button" className="pet-doc add" disabled={state === 'busy'} onClick={() => file.current?.click()}>
          <span className="pet-doc-blank" aria-hidden>
            +
          </span>
          <strong>{t('pets.docs.add')}</strong>
        </button>
      </div>
      <p className="muted small">{t('pets.docs.hint')}</p>
      {state === 'failed' && <p role="alert">{t('pets.docs.failed')}</p>}
      <input hidden ref={file} type="file" accept="image/*" onChange={(e) => void add(e.target.files?.[0])} />
      {shown && <Viewer key={shown.id} doc={shown} onClose={() => setOpen(undefined)} />}
    </section>
  );
}
