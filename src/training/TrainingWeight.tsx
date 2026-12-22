import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { dayKey, fmt } from '../lib/dates';
import { computeTrainingStats, useTraining, type WeightEntry } from '../lib/training';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import type { Member } from '../types';
import { BodyFatTrendSvg, measurement, WeightTrendSvg } from './TrainingCharts';

function fmtYmd(date: string) {
  return fmt(new Date(`${date}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function TrainingWeight({
  members,
  memberId,
  today,
  allowLegacy,
}: {
  members: Member[];
  memberId?: string;
  today: Date;
  allowLegacy: boolean;
}) {
  const { state, settings, upsertWeight, removeWeight } = useTraining();
  const [chosen, setChosen] = useState<string | null>('');
  const id = memberId ?? chosen;
  const person = members.find((m) => m.id === id);
  const legacy = allowLegacy && state.weights.some((w) => !w.memberId);
  const weights = state.weights.filter((w) => w.memberId === (id || undefined));
  const stats = computeTrainingStats({ plan: [], logs: [], weights }, today);
  const goal = id ? (settings.goals?.[id] ?? {}) : settings;
  const [weightDate, setWeightDate] = useState(dayKey(today));
  const existing = weights.find((w) => w.date === weightDate);
  const [confirm, setConfirm] = useState<{ type: 'delete' | 'replace'; value: WeightEntry; original?: WeightEntry }>();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 3000);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const submitWeight = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!person) return;
    const form = new FormData(event.currentTarget);
    const fat = form.get('fat');
    const value = { date: weightDate, memberId: person.id, kg: Number(form.get('kg')), ...(fat ? { bodyFatPct: Number(fat) } : {}) };
    if (existing) setConfirm({ type: 'replace', value, original: existing });
    else save(value);
  };
  function save(entry: WeightEntry) {
    upsertWeight(entry);
    playSound('eventSaved');
    haptic('tap');
    setSaved(true);
  }
  const original = confirm?.original ?? confirm?.value;
  return (
    <>
      {!memberId && (
        <section className="trn-card">
          <h3>{t('training.choosePerson')}</h3>
          <PersonPicker
            mode="single"
            label={t('training.personLabel')}
            members={members}
            value={chosen}
            onChange={(value) => {
              setChosen(value);
              setWeightDate(dayKey(today));
              setSaved(false);
            }}
            allOption={legacy ? { label: t('training.legacy') } : undefined}
          />
        </section>
      )}
      {(person || (legacy && id === null)) && (
        <>
          <div className="trn-cockpit">
            <div className="trn-kpi-card">
              <span className="trn-kicker">{t('training.currentWeight')}</span>
              <div className="trn-big-row">
                <strong>{stats.latestWeight ? `${measurement(stats.latestWeight.kg)} kg` : '–'}</strong>
                {stats.weightDelta30d !== null && (
                  <span className="trn-delta">{stats.weightDelta30d > 0 ? `+${stats.weightDelta30d}` : stats.weightDelta30d} kg</span>
                )}
              </div>
              <span className="muted small">
                {goal.goalWeightKg
                  ? `🎯 ${t('training.goalLabel', { kg: goal.goalWeightKg })}`
                  : stats.latestWeight
                    ? fmtYmd(stats.latestWeight.date)
                    : t('training.noWeightYet')}
              </span>
            </div>

            {settings.trackBodyFat && (
              <div className="trn-kpi-card">
                <span className="trn-kicker">{t('training.currentBodyFat')}</span>
                <div className="trn-big-row">
                  <strong>{stats.latestBodyFat ? `${measurement(stats.latestBodyFat.pct)} %` : '–'}</strong>
                  {stats.bodyFatDelta30d !== null && (
                    <span className="trn-delta">{stats.bodyFatDelta30d > 0 ? `+${stats.bodyFatDelta30d}` : stats.bodyFatDelta30d} %</span>
                  )}
                </div>
                <span className="muted small">
                  {goal.goalBodyFatPct
                    ? `🎯 ${t('training.goalBodyFatLabel', { pct: goal.goalBodyFatPct })}`
                    : stats.latestBodyFat
                      ? fmtYmd(stats.latestBodyFat.date)
                      : t('training.noBodyFatYet')}
                </span>
              </div>
            )}
          </div>

          <div className="trn-weight-layout">
            <div className="trn-weight-charts">
              <section className="trn-card">
                <h3>📈 {t('training.weightChartTitle')}</h3>
                <WeightTrendSvg weights={weights} goalKg={goal.goalWeightKg} />
              </section>

              {settings.trackBodyFat && (
                <section className="trn-card">
                  <h3>🔥 {t('training.bodyFatChartTitle')}</h3>
                  <BodyFatTrendSvg weights={weights} goalPct={goal.goalBodyFatPct} />
                </section>
              )}
            </div>

            <section className="trn-card">
              <h3>
                ⚖️ {person ? t(settings.trackBodyFat ? 'training.addWeightAndFatTitle' : 'training.addWeightTitle') : t('training.legacy')}
              </h3>
              {person && (
                <form className="trn-weight-form" onSubmit={submitWeight}>
                  <input
                    type="date"
                    aria-label={t('training.date')}
                    required
                    max={dayKey(today)}
                    value={weightDate}
                    onChange={(e) => setWeightDate(e.target.value)}
                  />
                  <div className="trn-weight-inputs" key={JSON.stringify([id, weightDate, existing])}>
                    <label>
                      {t('training.currentWeight')} (kg)
                      <input
                        type="number"
                        step="0.1"
                        min="20"
                        max="300"
                        name="kg"
                        required
                        aria-label={t('training.currentWeight')}
                        defaultValue={existing?.kg}
                        placeholder={measurement(75.5)}
                      />
                    </label>
                    {settings.trackBodyFat && (
                      <label>
                        {t('training.currentBodyFat')} (%)
                        <input
                          type="number"
                          step="0.1"
                          min="3"
                          max="65"
                          name="fat"
                          aria-label={t('training.currentBodyFat')}
                          defaultValue={existing?.bodyFatPct}
                          placeholder={measurement(18.5)}
                        />
                      </label>
                    )}
                    <button type="submit" className="btn primary">
                      {t('common.save')}
                    </button>
                  </div>
                </form>
              )}

              {weights.length > 0 && (
                <div className="trn-weight-list">
                  {[...weights].reverse().map((w) => {
                    return (
                      <div key={`${w.date}:${w.memberId ?? ''}`} className="trn-weight-row">
                        <span>{fmtYmd(w.date)}</span>

                        <div className="trn-weight-vals">
                          <strong>{measurement(w.kg)} kg</strong>
                          {settings.trackBodyFat && typeof w.bodyFatPct === 'number' && (
                            <span className="trn-bf-tag">{measurement(w.bodyFatPct)} %</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('common.delete')}
                          onClick={() => setConfirm({ type: 'delete', value: w })}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
          {confirm && original && weights.includes(original) && (
            <ConfirmDialog
              title={t(confirm.type === 'delete' ? 'training.deleteMeasurement' : 'training.replaceMeasurement')}
              confirmLabel={t(confirm.type === 'delete' ? 'common.delete' : 'common.save')}
              onClose={() => setConfirm(undefined)}
              onConfirm={() => {
                if (confirm.type === 'delete') removeWeight(original.date, original.memberId);
                else save(confirm.value);
                setConfirm(undefined);
              }}
            >
              {person?.name ?? t('training.legacy')} · {fmtYmd(original.date)} · {original.kg} kg
              {confirm.type === 'replace' && <> → {confirm.value.kg} kg</>}
              {settings.trackBodyFat && original.bodyFatPct != null && (
                <p>
                  {original.bodyFatPct} % {confirm.type === 'replace' && <>→ {confirm.value.bodyFatPct ?? original.bodyFatPct} %</>}
                </p>
              )}
            </ConfirmDialog>
          )}
          {saved && <OverlayToast onClose={() => setSaved(false)}>{t('training.saved')}</OverlayToast>}
        </>
      )}
    </>
  );
}
