import { Sym } from '../components/Sym';
import { t } from '../i18n';
import { SYMBOL_SETS, type SymbolSet } from '../lib/symbols';

const PREVIEW = ['🚗', '🪪', '🍝', '🧹', '🐶'];

/** One choice for every thing the app shows, each with a small preview. */
export function SymbolPicker({ value, onChange }: { value: SymbolSet; onChange: (v: SymbolSet) => void }) {
  return (
    <>
      <div className="sym-picker" role="radiogroup" aria-label={t('settings.design.symbols')}>
        {SYMBOL_SETS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={value === s.id}
            className={`sym-card ${value === s.id ? 'on' : ''}`}
            onClick={() => onChange(s.id)}
          >
            <span className="sym-card-row">
              {PREVIEW.map((e) => (
                <Sym key={e} emoji={e} set={s.id} />
              ))}
            </span>
            <span className="sym-card-label">{s.label}</span>
            <span className="sym-card-note">{s.note}</span>
          </button>
        ))}
      </div>
      <span className="sym-credits">
        OpenMoji (CC BY-SA 4.0) · Noto Emoji © Google (Apache 2.0) · Fluent Emoji © Microsoft (MIT) · Twemoji © Twitter, Inc.{' '}
        {t('settings.design.andOthers')} (CC BY 4.0)
      </span>
    </>
  );
}
