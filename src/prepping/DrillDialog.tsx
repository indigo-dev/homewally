import { useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { parseYmd, type PrepLocation, type PreppingState } from '../lib/prepping';
import { playSound } from '../lib/sounds';
import { buildDrill, DRILL_NUMBERS, type DrillQuestion } from './drill';
import { DrillHouse } from './PrepHouse';
import { placeText } from './wording';

const label = (n: string) => (n === '116117' ? '116 117' : n);

function questionText(q: DrillQuestion): string {
  if (q.kind === 'place') return t(`prepping.drill.slots.${q.slot}`);
  return q.kind === 'spot' ? t(`prepping.drill.spots.${q.spot}`) : t(`prepping.drill.numbers.n${q.number}`);
}

/** Practice without pressure: no points and no time, only finding things and looking whether they still work. */
export function DrillDialog({
  state,
  onFinish,
  onFix,
  onClose,
}: {
  state: PreppingState;
  onFinish: () => void;
  onFix: (question: DrillQuestion) => void;
  onClose: () => void;
}) {
  const [questions] = useState(() => buildDrill(state));
  const [last] = useState(state.drilledOn);
  const [index, setIndex] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wrong, setWrong] = useState<string>();
  const [broken, setBroken] = useState<DrillQuestion[]>([]);
  const q = questions[index] as DrillQuestion | undefined;

  const solve = () => {
    setSolved(true);
    setWrong(undefined);
    playSound('todoDone');
    haptic('match');
  };
  const guess = (value: string, right: boolean) => {
    if (solved) return;
    if (right) return solve();
    setWrong(value);
    haptic('tap');
  };
  const next = (failed = false) => {
    if (q && failed) setBroken((cur) => [...cur, q]);
    if (index + 1 === questions.length) onFinish();
    setIndex(index + 1);
    setSolved(false);
    setWrong(undefined);
  };
  const answer = !q
    ? ''
    : q.kind === 'spot'
      ? q.answer
      : q.kind === 'number'
        ? label(q.number)
        : placeText({ location: q.location, note: q.note });
  const check = q?.kind === 'place' && (q.slot === 'chk-light-led' || q.slot === 'chk-radio-crank') ? q.slot : 'any';

  return (
    <Modal onClose={onClose} label={t('prepping.drill.title')}>
      <div className="modal event-editor prep-modal-sheet prep-drill">
        <div className="event-editor-head">
          <div>
            <h2>{t('prepping.drill.title')}</h2>
            <p className="muted">
              {q
                ? t('prepping.drill.progress', { n: index + 1, total: questions.length })
                : last
                  ? t('prepping.drill.last', { date: fmt(parseYmd(last), { day: 'numeric', month: 'long', year: 'numeric' }) })
                  : t('prepping.drill.first')}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body prep-drill-body">
          <DrillHouse
            key={q ? 'ask' : 'end'}
            found={q?.kind === 'place' && solved ? q.location : undefined}
            wrong={wrong as PrepLocation | undefined}
            onPick={q?.kind === 'place' && !solved ? (id) => guess(id, id === q.location) : undefined}
            allLit={!q}
          />
          {q ? (
            <div className="prep-drill-side" aria-live="polite">
              <h3>{questionText(q)}</h3>
              {solved ? (
                <>
                  <p className="prep-drill-answer">{answer}</p>
                  {q.kind === 'number' ? (
                    <button type="button" className="btn primary" onClick={() => next()}>
                      {t('prepping.drill.next')}
                    </button>
                  ) : (
                    <>
                      <p>{t(`prepping.drill.check.${check}`)}</p>
                      <div className="prep-drill-actions">
                        <button type="button" className="btn primary" onClick={() => next()}>
                          {t('prepping.drill.fine')}
                        </button>
                        <button type="button" className="btn" onClick={() => next(true)}>
                          {t('prepping.drill.broken')}
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <p>{wrong ? t('prepping.drill.wrong') : t(`prepping.drill.how.${q.kind}`)}</p>
                  <div className="prep-drill-actions">
                    {q.kind === 'number' &&
                      DRILL_NUMBERS.map((n) => (
                        <button key={n} type="button" className="btn prep-drill-number" onClick={() => guess(n, n === q.number)}>
                          {label(n)}
                        </button>
                      ))}
                    <button type="button" className={`btn ${q.kind === 'spot' ? 'primary' : ''}`} onClick={solve}>
                      {t('prepping.drill.reveal')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="prep-drill-side" aria-live="polite">
              <h3>{t(broken.length ? 'prepping.drill.doneFix' : 'prepping.drill.done')}</h3>
              <p>{t(broken.length ? 'prepping.drill.doneFixHint' : 'prepping.drill.doneHint')}</p>
              <div className="prep-drill-actions">
                {broken.map((item) => (
                  <button key={questionText(item)} type="button" className="btn" onClick={() => onFix(item)}>
                    {item.kind === 'place'
                      ? t(`prepping.drill.things.${item.slot}`)
                      : item.kind === 'spot'
                        ? t(`prepping.spots.${item.spot}`)
                        : ''}
                  </button>
                ))}
                <button type="button" className="btn primary" onClick={onClose}>
                  {t('common.done')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
