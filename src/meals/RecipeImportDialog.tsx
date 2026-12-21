import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import type { Recipe } from '../lib/mealsCatalog';
import { RecipeImportError, fetchRecipeFromUrl, normalizeRecipeUrl, parseRecipeFromText } from '../lib/recipeImport';
import { capabilities } from '../native/platform';

function errorMessageOf(err: unknown): string {
  if (err instanceof RecipeImportError) {
    switch (err.code) {
      case 'invalid_url':
        return t('meals.importErrInvalidUrl');
      case 'cors_blocked':
        return t('meals.importErrCors');
      case 'http_error':
        return t('meals.importErrHttp', { status: err.status ?? '' });
      case 'no_recipe':
        return t('meals.importErrNoRecipe');
      default:
        return t('meals.importErrUnreachable');
    }
  }
  return t('meals.importErrUnreachable');
}

export function RecipeImportDialog({
  initialUrl = '',
  autoLoad = false,
  onImported,
  onClose,
}: {
  initialUrl?: string;
  autoLoad?: boolean;
  onImported: (recipe: Recipe) => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [pasted, setPasted] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoLoadedRef = useRef(false);

  const loadFromUrl = useCallback(
    async (raw: string) => {
      const normalized = normalizeRecipeUrl(raw);
      if (!normalized) {
        setError(t('meals.importErrInvalidUrl'));
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const recipe = await fetchRecipeFromUrl(normalized);
        onImported(recipe);
      } catch (err) {
        if (err instanceof RecipeImportError && err.code === 'cors_blocked') {
          setShowPaste(true);
        }
        setError(errorMessageOf(err));
      } finally {
        setLoading(false);
      }
    },
    [onImported],
  );

  useEffect(() => {
    if (!autoLoad || !initialUrl || autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    void loadFromUrl(initialUrl);
  }, [autoLoad, initialUrl, loadFromUrl]);

  const importFromPasted = () => {
    const normalized = normalizeRecipeUrl(url);
    const recipe = parseRecipeFromText(pasted, normalized);
    if (!recipe) {
      setError(t('meals.importErrNoRecipe'));
      return;
    }
    onImported(recipe);
  };

  return (
    <Modal onClose={onClose} label={t('meals.importTitle')}>
      <div className="modal event-editor meal-import-dialog">
        <div className="event-editor-head">
          <h2>{t('meals.importTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <p className="muted small">{t(capabilities.nativeHttp ? 'meals.importHintNative' : 'meals.importHintWeb')}</p>

          <label className="event-field">
            <span>{t('meals.importUrlLabel')}</span>
            <input
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t('meals.importUrlPlaceholder')}
              autoFocus={!autoLoad}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void loadFromUrl(url);
                }
              }}
            />
          </label>

          {error && (
            <p className="meal-import-err" role="alert">
              {error}
            </p>
          )}

          {!showPaste ? (
            <button type="button" className="btn small meal-import-toggle" onClick={() => setShowPaste(true)}>
              {t('meals.importPasteToggle')}
            </button>
          ) : (
            <div className="meal-import-paste">
              <label className="event-field">
                <span>{t('meals.importPasteLabel')}</span>
                <textarea
                  rows={5}
                  value={pasted}
                  onChange={(e) => {
                    setPasted(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={t('meals.importPastePlaceholder')}
                />
              </label>
              <button type="button" className="btn" disabled={!pasted.trim()} onClick={importFromPasted}>
                {t('meals.importPasteBtn')}
              </button>
            </div>
          )}
        </div>

        <div className="event-editor-foot">
          <button type="button" className="btn" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!url.trim() || loading} onClick={() => void loadFromUrl(url)}>
            {loading ? t('meals.importLoading') : t('meals.importLoadBtn')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
