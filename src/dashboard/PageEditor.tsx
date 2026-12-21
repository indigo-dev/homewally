import { useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import {
  addDashboardPage,
  dashboardPageNameTaken,
  moveDashboardPage,
  pageTitle,
  removeDashboardPage,
  renameDashboardPage,
  resetLayout,
  type DashboardPage,
} from '../lib/dashboard';

interface Props {
  pages: DashboardPage[];
  page: DashboardPage;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function PageEditor(props: Props) {
  return (
    <Modal label={t('dashboard.pages')} onClose={props.onClose}>
      <PageForm {...props} />
    </Modal>
  );
}

function PageForm({ pages, page, onSelect, onClose }: Props) {
  const close = useModalClose(onClose);
  const [mode, setMode] = useState<'menu' | 'add' | 'rename' | 'remove' | 'reset'>('menu');
  const [name, setName] = useState('');
  const index = pages.indexOf(page);
  const duplicate = dashboardPageNameTaken(pages, name, mode === 'add' ? undefined : page.id);
  const valid = !!name.trim() && !duplicate;
  const title = pageTitle(page);
  const submit = () => {
    if (mode === 'remove') {
      const next = pages[index + 1] ?? pages[index - 1];
      if (!next) return;
      removeDashboardPage(page.id);
      onSelect(next.id);
    } else if (mode === 'reset') resetLayout(page.id);
    else if (mode === 'add' && valid) {
      const id = addDashboardPage(name);
      if (id) onSelect(id);
    } else if (mode === 'rename' && valid) renameDashboardPage(page.id, name);
    else return;
    close();
  };
  return (
    <div className="modal dash-page-dialog">
      <header>
        <h2>{t('dashboard.pages')}</h2>
        <button className="icon-btn" type="button" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </header>
      {mode === 'menu' ? (
        <>
          <button
            type="button"
            className="btn primary dash-add-page"
            onClick={() => {
              setName('');
              setMode('add');
            }}
          >
            <GlyphIcon name="wappPlus" glyph="+" />
            {t('dashboard.newPage')}
          </button>
          {pages.length > 1 && (
            <div className="dash-page-list">
              {pages.map((p, i) => (
                <div className={p === page ? 'current' : ''} key={p.id}>
                  <button
                    type="button"
                    className="dash-page-name"
                    aria-current={p === page ? 'page' : undefined}
                    onClick={() => onSelect(p.id)}
                  >
                    {pageTitle(p)}
                  </button>
                  {([-1, 1] as const).map((delta) => (
                    <button
                      type="button"
                      key={delta}
                      className="icon-btn"
                      disabled={!pages[i + delta]}
                      aria-label={t(delta < 0 ? 'dashboard.pageEarlier' : 'dashboard.pageLater', { name: pageTitle(p) })}
                      onClick={() => {
                        onSelect(page.id);
                        moveDashboardPage(p.id, delta);
                      }}
                    >
                      <GlyphIcon name={delta < 0 ? 'wappUp' : 'wappDown'} glyph={delta < 0 ? '↑' : '↓'} />
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
          <strong>{title}</strong>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setName(title);
              setMode('rename');
            }}
          >
            {t('dashboard.renamePage')}
          </button>
          <button className="btn ghost" type="button" onClick={() => setMode('reset')}>
            {t('dashboard.resetPage')}
          </button>
          {pages.length > 1 && (
            <button className="btn ghost dash-delete-page" type="button" onClick={() => setMode('remove')}>
              {t('dashboard.removePage')}
            </button>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {mode === 'add' || mode === 'rename' ? (
            <label>
              {t(mode === 'add' ? 'dashboard.newPage' : 'dashboard.renamePage')}
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={48}
                placeholder={t('dashboard.pageName')}
              />
              {duplicate && <span className="muted small">{t('dashboard.duplicatePage')}</span>}
            </label>
          ) : (
            <p>{t(mode === 'remove' ? 'dashboard.confirmDeletePage' : 'dashboard.confirmResetPage', { name: title })}</p>
          )}
          <footer>
            <button type="button" className="btn" onClick={() => setMode('menu')}>
              {t('common.cancel')}
            </button>
            <button className="btn primary" disabled={(mode === 'add' || mode === 'rename') && !valid} type="submit">
              {mode === 'remove' ? t('dashboard.removePage') : mode === 'reset' ? t('common.reset') : t('common.save')}
            </button>
          </footer>
        </form>
      )}
    </div>
  );
}
