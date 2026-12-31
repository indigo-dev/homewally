import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import { placeOfSlot } from '../lib/prepAreas';
import type { PreppingState } from '../lib/prepping';
import { PREP_STEP_PLACES, type PrepScenario, type PrepScenarioId, type PrepSpotId } from '../lib/preppingCatalog';
import { ScenarioIcon } from './PrepIcon';
import { placeText } from './wording';

/** What cannot wait comes first. */
const EVENTS: readonly PrepScenarioId[] = ['fireEvac', 'blackout', 'waterOutage', 'flood', 'storm', 'coldWave'];
const NUMBERS = [
  { number: '112', key: 'numFireRescue' },
  { number: '110', key: 'numPolice' },
  { number: '116 117', key: 'numDoctor' },
] as const;
export const SPOTS: readonly PrepSpotId[] = [
  'fuseBox',
  'waterShutoff',
  'gasShutoff',
  'fireExtinguisher',
  'firstAidLocation',
  'documentsLocation',
  'meetingPointNear',
  'meetingPointFar',
  'radioStation',
];

/** What to do and where it is. Everything here comes from the device, nothing waits for a connection. */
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
  selected: PrepScenarioId;
  state: PreppingState;
  phone: boolean;
  onSelect: (id: PrepScenarioId) => void;
  onStep: (key: string) => void;
  onReset: (id: PrepScenarioId) => void;
  onEditSpots: () => void;
}) {
  const [resetting, setResetting] = useState(false);
  const scenario = scenarios.find((s) => s.id === selected) ?? scenarios[0];
  const places = PREP_STEP_PLACES[scenario.id];
  const started = state.scenarioChecked.some((key) => key.startsWith(`${scenario.id}:`));
  const placesFor = (index: number) =>
    (places[index] ?? [])
      .map((place) =>
        'spot' in place
          ? { id: place.spot, spot: true, name: t(`prepping.spots.${place.spot}`), text: state.plan[place.spot] }
          : {
              id: place.slot,
              spot: false,
              name: t(`prepping.drill.things.${place.slot}`),
              text: placeText(placeOfSlot(state, place.slot)),
            },
      )
      .filter((place) => place.text || place.spot);
  return (
    <div className="prep-emergency">
      <div className="prep-events" role="group" aria-label={t('prepping.scenariosSectionTitle')}>
        {EVENTS.map((id) => {
          const event = scenarios.find((s) => s.id === id)!;
          return (
            <button key={id} type="button" aria-pressed={id === scenario.id} data-event={id} onClick={() => onSelect(id)}>
              <ScenarioIcon scenario={id} color={event.color} size={36} />
              <span>{t(`prepping.events.${id}`)}</span>
            </button>
          );
        })}
      </div>
      <div className="prep-emergency-cols">
        <section className="prep-card prep-guide" aria-live="polite">
          <div className="prep-guide-head">
            <h2>{scenario.title}</h2>
            {started && (
              <button type="button" className="btn small" onClick={() => setResetting(true)}>
                {t('common.reset')}
              </button>
            )}
          </div>
          <ol className="prep-steps">
            {scenario.immediateSteps.map((step, i) => {
              const key = `${scenario.id}:${i}`;
              const done = state.scenarioChecked.includes(key);
              return (
                <li key={key} className={done ? 'done' : ''}>
                  <button type="button" aria-pressed={done} onClick={() => onStep(key)}>
                    <b aria-hidden>{done ? '✓' : i + 1}</b>
                    <span>
                      {step}
                      {placesFor(i).map((place) => (
                        <em key={place.id} className={place.text ? '' : 'unknown'}>
                          {place.name}: {place.text || t('prepping.notSetYet')}
                        </em>
                      ))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {started && <p className="muted small">{t('prepping.savedSteps')}</p>}
          <h3>{t('prepping.warningsTitle')}</h3>
          <ul className="prep-warnings">
            {scenario.warnings.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <h3>{t('prepping.tricksTitle')}</h3>
          <ul>
            {scenario.tricks.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
        <div className="prep-emergency-side">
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
          <section className="prep-card prep-spots">
            <div className="prep-guide-head">
              <h2>{t('prepping.houseSectionTitle')}</h2>
              <button type="button" className="btn small" onClick={onEditSpots}>
                {t('common.edit')}
              </button>
            </div>
            <dl>
              {SPOTS.map((id) => (
                <div key={id}>
                  <dt>{t(`prepping.spots.${id}`)}</dt>
                  <dd className={state.plan[id] ? '' : 'unknown'}>{state.plan[id] || t('prepping.notSetYet')}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
      {resetting && (
        <ConfirmDialog
          title={scenario.title}
          confirmLabel={t('common.reset')}
          onClose={() => setResetting(false)}
          onConfirm={() => {
            onReset(scenario.id);
            setResetting(false);
          }}
        >
          {t('prepping.resetSteps')}
        </ConfirmDialog>
      )}
    </div>
  );
}
