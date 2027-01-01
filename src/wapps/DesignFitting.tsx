import { useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { OptionGroup } from '../components/OptionGroup';
import { useVisibleChoice } from '../components/useVisibleChoice';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { setTryLook, type TryLook } from '../lib/tryLook';
import { wappStoreUrl } from './catalog';
import { readDesignEntries } from './designs';
import './wapps-store.css';

/** The own overview wears a design until somebody keeps it. Nothing is saved before. */
export function DesignFitting({ look, onKeep, onBack }: { look: TryLook; onKeep: () => void; onBack: () => void }) {
  useLanguage();
  const [resolved] = useState<'light' | 'dark'>(() => (document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'));
  const mode = look.theme === 'dark' || look.theme === 'light' ? look.theme : resolved;
  const entries = readDesignEntries();
  const list = useVisibleChoice(look.style, entries.length);
  return (
    <section className="ds-fit" aria-label={t('wappsStore.fitting.title')}>
      <button type="button" className="wapp-action ds-fit-back" aria-label={t('common.back')} onClick={onBack}>
        <GlyphIcon glyph="‹" name="back" />
        <span>{t('common.back')}</span>
      </button>
      <div className="ds-fit-list" ref={list} role="group" aria-label={t('wappsStore.sections.designs')}>
        {entries.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`ds-fit-item ${entry.id === look.style ? 'active' : ''}`}
            aria-pressed={entry.id === look.style}
            onClick={() => {
              if (entry.id === look.style) return;
              haptic('tap');
              setTryLook({ ...look, style: entry.id }, true);
            }}
          >
            <img alt="" decoding="async" src={wappStoreUrl(`previews/designs/${entry.id}.jpg`).href} />
            <span>{entry.name}</span>
          </button>
        ))}
      </div>
      <OptionGroup<'light' | 'dark'>
        size="small"
        label={t('wappsStore.fitting.mode')}
        value={mode}
        onChange={(theme) => setTryLook({ ...look, theme }, true)}
        options={[
          { value: 'light', label: t('settings.design.themes.light') },
          { value: 'dark', label: t('settings.design.themes.dark') },
        ]}
      />
      <button type="button" className="wapp-action wapp-action--accent ds-fit-keep" onClick={onKeep}>
        <GlyphIcon glyph="✓" name="wappCheck" />
        {t('wappsStore.keep')}
      </button>
    </section>
  );
}
