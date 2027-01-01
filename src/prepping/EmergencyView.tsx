import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import type { PreppingState } from '../lib/prepping';
import type { PrepScenarioId } from '../lib/preppingCatalog';
import { prepStepKey, type PrepScenario, type PrepStep } from '../lib/prepScenarios';
import { ScenarioIcon } from './PrepIcon';
import { homePlace, SpotSign, SpotsHouse } from './SpotsHouse';
import { StepPicture } from './StepPicture';

const NUMBERS = [
  { number: '112', key: 'numFireRescue' },
  { number: '110', key: 'numPolice' },
  { number: '116 117', key: 'numDoctor' },
] as const;

/** The sentence is always there, the reason only for those who want it. */
function Said({ text, more }: { text: ReactNode; more?: string }) {
  return more ? (
    <details>
      <summary>{text}</summary>
      <p>{more}</p>
    </details>
  ) : (
    <p>{text}</p>
  );
}

function Numbers({ phone }: { phone: boolean }) {
  return (
    <section className="prep-card prep-numbers" aria-label={t('prepping.emergencyNumbersTitle')}>
      {NUMBERS.map(({ number, key }) => {
        const content = (
          <>
            <strong>{number}</strong>
            <span>{t(`prepping.${key}`)}</span>
          </>
        );
        return phone ? (
          <a key={number} href={`tel:${number.replace(' ', '')}`}>
            {content}
          </a>
        ) : (
          <div key={number}>{content}</div>
        );
      })}
    </section>
  );
}

/** What is going on, then one thing at a time. Everything here comes from the device, nothing waits for a connection. */
export function EmergencyView({
  scenarios,
  selected,
  state,
  phone,
  onSelect,
  onStep,
  onReset,
  onEditSpots,
}: {
  scenarios: readonly PrepScenario[];
  selected: PrepScenarioId | null;
  state: PreppingState;
  phone: boolean;
  onSelect: (id: PrepScenarioId | null) => void;
  onStep: (key: string) => void;
  onReset: (id: PrepScenarioId) => void;
  onEditSpots: () => void;
}) {
  const [resetting, setResetting] = useState(false);
  /** a step somebody tapped; otherwise the first one that is still open */
  const [jump, setJump] = useState<string>();
  const scenario = scenarios.find((s) => s.id === selected);
  const isDone = (s: PrepScenario, step: PrepStep) => state.scenarioChecked.includes(prepStepKey(s.id, step));

  if (!scenario)
    return (
      <div className="prep-emergency">
        <h2 className="prep-question">{t('prepping.scenariosSectionTitle')}</h2>
        <div className="prep-events">
          {scenarios.map((s) => {
            const done = s.steps.filter((step) => isDone(s, step)).length;
            return (
              <button
                key={s.id}
                type="button"
                data-event={s.id}
                onClick={() => {
                  setJump(undefined);
                  onSelect(s.id);
                }}
              >
                <ScenarioIcon scenario={s.id} color={s.color} size={96} />
                <strong>{t(`prepping.events.${s.id}`)}</strong>
                {done > 0 && <span>{t('prepping.stepsDone', { n: done, total: s.steps.length })}</span>}
              </button>
            );
          })}
        </div>
        <Numbers phone={phone} />
        <SpotsHouse state={state} needed={[]} onEdit={onEditSpots} />
      </div>
    );

  const { steps } = scenario;
  const step = steps.find((s) => s.id === jump) ?? steps.find((s) => !isDone(scenario, s));
  const started = steps.some((s) => isDone(scenario, s));
  const needed = step?.at.map((place) => homePlace(state, place)).filter((p) => p.text || !p.id.startsWith('chk-')) ?? [];
  const current = step && isDone(scenario, step);
  return (
    <div className="prep-emergency">
      <div className="prep-guide-head">
        <button type="button" className="btn" onClick={() => onSelect(null)}>
          ‹ {t('prepping.otherEvent')}
        </button>
        <h2>{scenario.title}</h2>
        {started && (
          <button type="button" className="btn" onClick={() => setResetting(true)}>
            {t('prepping.startOver')}
          </button>
        )}
      </div>
      <div className="prep-emergency-cols">
        <div className="prep-emergency-main">
          <section className="prep-card prep-now" aria-live="polite">
            {step ? (
              <>
                <StepPicture key={step.id} pic={step.pic} className="prep-now-pic" />
                <div className="prep-now-text">
                  <span className="muted">{t('prepping.stepOf', { n: steps.indexOf(step) + 1, total: steps.length })}</span>
                  <h3>{step.text}</h3>
                  {needed.map((place) => (
                    <p key={place.id} className={`prep-now-place ${place.text ? '' : 'unknown'}`}>
                      <SpotSign id={place.id} />
                      <span>
                        {place.name}: <strong>{place.text || t('prepping.notSetYet')}</strong>
                      </span>
                    </p>
                  ))}
                  <Said key={step.id} text={t('prepping.stepMore')} more={step.more} />
                  <div className="prep-now-actions">
                    {phone && step.call && (
                      <a className="btn" href={`tel:${step.call}`}>
                        {t('prepping.callNumber', { number: step.call })}
                      </a>
                    )}
                    <button
                      type="button"
                      className={`btn ${current ? '' : 'primary'}`}
                      aria-pressed={current}
                      onClick={() => {
                        setJump(current ? step.id : undefined);
                        onStep(prepStepKey(scenario.id, step));
                      }}
                    >
                      ✓ {t('prepping.stepDone')}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="prep-now-text">
                <h3>{t('prepping.allStepsDone')}</h3>
                <p className="muted">{t('prepping.allStepsHint')}</p>
              </div>
            )}
          </section>
          <ol className="prep-strip" aria-label={scenario.title}>
            {steps.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={isDone(scenario, s) ? 'done' : ''}
                  aria-current={s === step ? 'step' : undefined}
                  aria-label={`${i + 1}. ${s.text}${isDone(scenario, s) ? `, ${t('prepping.stepDone')}` : ''}`}
                  onClick={() => setJump(s.id)}
                >
                  <StepPicture pic={s.pic} />
                  <b aria-hidden>{isDone(scenario, s) ? '✓' : i + 1}</b>
                </button>
              </li>
            ))}
          </ol>
          <section className="prep-card prep-never">
            <h3>{t('prepping.warningsTitle')}</h3>
            <ul>
              {scenario.warnings.map((w) => (
                <li key={w.text}>
                  <Said {...w} />
                </li>
              ))}
            </ul>
          </section>
          <details className="prep-card prep-tricks">
            <summary>{t('prepping.tricksTitle')}</summary>
            <ul>
              {scenario.tricks.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </details>
        </div>
        <div className="prep-emergency-side">
          <Numbers phone={phone} />
          <SpotsHouse key={step?.id} state={state} needed={needed} onEdit={onEditSpots} />
        </div>
      </div>
      {resetting && (
        <ConfirmDialog
          title={scenario.title}
          confirmLabel={t('prepping.startOver')}
          onClose={() => setResetting(false)}
          onConfirm={() => {
            onReset(scenario.id);
            setJump(undefined);
            setResetting(false);
          }}
        >
          {t('prepping.resetSteps')}
        </ConfirmDialog>
      )}
    </div>
  );
}
