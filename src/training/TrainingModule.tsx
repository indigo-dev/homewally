import { useCallback, useEffect, useMemo, useState } from 'react';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  CATEGORY_META,
  STARTERS,
  STARTER_IDS,
  buildStarter,
  completePlannedWorkout,
  filterTrainingState,
  isTrainingPlanPaused,
  newPlanItem,
  planDays,
  plannedLog,
  removeWorkoutLog,
  trainingParticipants,
  useTraining,
  type WorkoutLog,
  type WorkoutPlanItem,
} from '../lib/training';
import { isMilestone, ofMember, trainingSuccess } from '../lib/trainingBounce';
import { refreshHealthConnectTraining } from '../native/healthConnect';
import { onTrainingRequest } from '../lib/trainingNav';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Launch } from './BounceTrack';
import { HistoryDialog, LogDialog, PlansDialog, type LogDraft } from './TrainingDialogs';
import { TrainingLane } from './TrainingLane';
import { WorkoutEditor } from './WorkoutEditor';
import { rhythm } from './wording';
import './training.css';

type Dialog =
  | { kind: 'log'; log?: WorkoutLog; back?: 'history' }
  | { kind: 'history' }
  | { kind: 'plans' }
  | { kind: 'plan'; item: WorkoutPlanItem; isNew: boolean; back?: 'plans' };

export function TrainingModule({ onSettings }: { onSettings: () => void }) {
  const { state, settings, upsertPlanItem, removePlanItem, addQuickLog, updateLog, setPlanPaused } = useTraining();
  const { members: allMembers, memberById, selectedIds, selectMembers } = useStore();
  const miniApps = useMiniApps();
  const allowed = miniApps.builtInMembers?.training;
  const today = useToday();
  const scrollRef = useSessionScroll<HTMLDivElement>('training:scroll');

  const [dialog, setDialog] = useState<Dialog>();
  const [undo, setUndo] = useState<WorkoutLog>();
  const [error, setError] = useState(false);
  const [launch, setLaunch] = useState<Launch & { member?: string }>();
  const [lit, setLit] = useState<string>();
  const [starterFor, setStarterFor] = useState<string | null>('');

  const activeIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'training', selectedIds), [miniApps, selectedIds]);
  const members = useMemo(
    () => trainingParticipants(allMembers, allowed).filter((m) => !activeIds.size || activeIds.has(m.id)),
    [allMembers, allowed, activeIds],
  );
  const scoped = useMemo(() => filterTrainingState(state, activeIds), [state, activeIds]);
  const onlyId = activeIds.size === 1 ? [...activeIds][0] : undefined;
  const allowGeneral = !allowed?.length;

  // One lane for everyone who set out to do something or did something. People without entries are not shown as empty.
  const lanes = useMemo(() => {
    const out = members.map((member) => ({ member, state: ofMember(scoped, member.id) }));
    const general = { member: undefined, state: ofMember(scoped) };
    return (activeIds.size ? out : [...out, general]).filter((l) => l.state.plan.length || l.state.logs.length);
  }, [members, scoped, activeIds]);
  const single = lanes.length === 1 ? lanes[0] : undefined;
  const highlight = single?.state.plan.find((p) => p.id === lit);

  const celebrate = useCallback(
    (log: WorkoutLog, power: number) => {
      const total = trainingSuccess(ofMember(state, log.memberId).logs, today).total + 1;
      if (log.date === dayKey(today))
        setLaunch((cur) => ({ key: (cur?.key ?? 0) + 1, power, big: isMilestone(total), member: log.memberId }));
      setUndo(log);
      setLit(undefined);
      haptic('match');
      playSound('todoDone');
    },
    [state, today],
  );
  const done = (item: WorkoutPlanItem, power: number) => {
    const log = completePlannedWorkout(item, dayKey(today));
    if (log) celebrate(log, power);
    else setError(true);
  };
  const takeBack = (id: string) => {
    removeWorkoutLog(id);
    setUndo(undefined);
    haptic('tap');
    playSound('shopPop');
  };
  const saveLog = (draft: LogDraft, log?: WorkoutLog) => {
    setDialog(undefined);
    if (log) {
      updateLog({ ...draft, id: log.id, loggedAt: log.loggedAt });
      haptic('tap');
      return;
    }
    const saved = addQuickLog(draft);
    if (saved) celebrate(saved, 0.45);
  };

  useEffect(refreshHealthConnectTraining, []);
  useEffect(() => onTrainingRequest(() => setDialog(undefined)), []);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(undefined), 7000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const starterMember = onlyId ?? (members.length ? starterFor : null);
  const starterReady = starterMember === null ? allowGeneral : members.some((m) => m.id === starterMember);
  const pauseTarget = single?.member?.id;
  const canPause = !!single?.state.plan.some((p) => p.active) && !isTrainingPlanPaused(settings, pauseTarget);
  const editPlan = (item: WorkoutPlanItem, isNew: boolean, back?: 'plans') => setDialog({ kind: 'plan', item, isNew, back });
  const addPlan = (back?: 'plans') =>
    editPlan({ ...newPlanItem(today.getDay(), onlyId), category: 'mobility', durationMin: 10 }, true, back);

  return (
    <>
      <ModuleHeader
        title={t('titles.training')}
        onSettings={onSettings}
        memberScope={{ mode: 'participants', allowedIds: allowed }}
        actions={
          <WappToolbar
            inHeader
            secondary={
              <>
                <button type="button" className="btn" onClick={() => setDialog({ kind: 'plans' })}>
                  {t('training.plansBtn')}
                </button>
                <button type="button" className="btn" onClick={() => setDialog({ kind: 'history' })}>
                  {t('training.historyBtn')}
                </button>
                {canPause && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPlanPaused(pauseTarget, true);
                      haptic('tap');
                    }}
                  >
                    {t('training.pausePlanBtn')}
                  </button>
                )}
              </>
            }
            primary={{ label: t('training.logAdHocBtn'), icon: 'wappPlus', onClick: () => setDialog({ kind: 'log' }) }}
          />
        }
      />
      <div className="trn-mod">
        <div className="trn-scroll" ref={scrollRef}>
          {lanes.map((lane, i) => (
            <TrainingLane
              key={lane.member?.id ?? 'all'}
              member={lane.member}
              state={lane.state}
              settings={settings}
              today={today}
              compact={!single}
              alive={i === 0}
              launch={launch && launch.member === lane.member?.id ? launch : undefined}
              highlight={highlight}
              onDone={done}
              onOpenLog={(log) => setDialog({ kind: 'log', log })}
              onResume={() => {
                setPlanPaused(lane.member?.id, false);
                haptic('tap');
              }}
              onSelect={!single && lane.member ? () => selectMembers([lane.member!.id]) : undefined}
            />
          ))}

          {single && single.state.plan.length > 0 && (
            <div className="trn-plans" style={single.member && ({ '--lane': single.member.color } as React.CSSProperties)}>
              {single.state.plan.map((item) => (
                <PlanCard
                  key={item.id}
                  item={item}
                  logs={single.state.logs}
                  today={today}
                  lit={lit === item.id}
                  onLight={() => setLit(lit === item.id ? undefined : item.id)}
                  onEdit={() => editPlan(item, false)}
                />
              ))}
            </div>
          )}

          {!lanes.some((l) => l.state.plan.length) && (
            <section className="trn-card trn-starter">
              <h2>{t('training.starterTitle')}</h2>
              <p className="muted">{t('training.starterHint')}</p>
              {!onlyId && members.length > 0 && (
                <PersonPicker
                  mode="single"
                  label={t('training.personLabel')}
                  members={members}
                  value={starterFor}
                  onChange={setStarterFor}
                  allOption={allowGeneral ? { label: t('training.personNone') } : undefined}
                />
              )}
              <div className="trn-starter-grid">
                {STARTER_IDS.map((id) => {
                  const item = STARTERS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className="trn-starter-card"
                      disabled={!starterReady}
                      onClick={() => {
                        upsertPlanItem(buildStarter(id, starterMember ?? undefined));
                        playSound('eventSaved');
                        haptic('tap');
                      }}
                    >
                      <span className="hw-tile hw-tile--obj" aria-hidden>
                        {CATEGORY_META[item.category].icon}
                      </span>
                      <span className="trn-row-copy">
                        <strong>{t(`training.starters.${id}`)}</strong>
                        <small>
                          {t('training.timesPerWeek', { n: item.perWeek })} · {t('training.minutes', { n: item.durationMin })}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="btn" onClick={() => addPlan()}>
                {t('training.ownIdea')}
              </button>
            </section>
          )}
        </div>
      </div>

      {dialog?.kind === 'log' && (
        <LogDialog
          log={dialog.log}
          plan={scoped.plan}
          logs={state.logs}
          members={members}
          memberId={onlyId}
          allowGeneral={allowGeneral}
          today={today}
          onSave={(draft) => saveLog(draft, dialog.log)}
          onDelete={
            dialog.log &&
            (() => {
              removeWorkoutLog(dialog.log!.id);
              setUndo(undefined);
              setDialog(dialog.back && { kind: dialog.back });
            })
          }
          onClose={() => setDialog(dialog.back && { kind: dialog.back })}
        />
      )}
      {dialog?.kind === 'history' && (
        <HistoryDialog
          logs={scoped.logs}
          memberById={memberById}
          showPerson={!onlyId}
          today={today}
          onOpen={(log) => setDialog({ kind: 'log', log, back: 'history' })}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'plans' && (
        <PlansDialog
          plan={scoped.plan}
          memberById={memberById}
          onOpen={(item) => editPlan(item, false, 'plans')}
          onAdd={() => addPlan('plans')}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'plan' && (
        <WorkoutEditor
          initial={dialog.item}
          isNew={dialog.isNew}
          onSave={(item) => {
            upsertPlanItem(item);
            playSound('eventSaved');
            haptic('tap');
            setDialog(undefined);
          }}
          onDelete={
            dialog.isNew
              ? undefined
              : () => {
                  removePlanItem(dialog.item.id);
                  setDialog(dialog.back && { kind: dialog.back });
                }
          }
          onClose={() => setDialog(dialog.back && { kind: dialog.back })}
        />
      )}
      {undo && state.logs.some((l) => l.id === undo.id) && (
        <OverlayToast
          onClose={() => setUndo(undefined)}
          action={
            <>
              <button
                className="btn"
                onClick={() => {
                  setDialog({ kind: 'log', log: undo });
                  setUndo(undefined);
                }}
              >
                {t('training.addDetails')}
              </button>
              <button className="btn" onClick={() => takeBack(undo.id)}>
                {t('common.undo')}
              </button>
            </>
          }
        >
          {t('training.savedToast', { title: undo.title })}
        </OverlayToast>
      )}
      {error && (
        <OverlayToast tone="warn" onClose={() => setError(false)}>
          {t('training.changed')}
        </OverlayToast>
      )}
    </>
  );
}

/** Touching an item lights up its workouts on the track. The dots are this week. */
function PlanCard({
  item,
  logs,
  today,
  lit,
  onLight,
  onEdit,
}: {
  item: WorkoutPlanItem;
  logs: WorkoutLog[];
  today: Date;
  lit: boolean;
  onLight: () => void;
  onEdit: () => void;
}) {
  const monday = startOfWeek(today, 1);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const doneDays = week.filter((d) => plannedLog(logs, item, dayKey(d)));
  const pips = item.perWeek
    ? Array.from({ length: Math.max(item.perWeek, doneDays.length) }, (_, i) => ({ key: i, on: i < doneDays.length, text: '' }))
    : week
        .filter((d) => planDays(item).includes(d.getDay()) || doneDays.includes(d))
        .map((d) => ({
          key: d.getDay(),
          on: doneDays.includes(d),
          text: t(`meds.weekdays.d${d.getDay()}` as 'meds.weekdays.d0'),
        }));
  return (
    <article className={`trn-card trn-plan ${lit ? 'is-lit' : ''} ${item.active ? '' : 'is-off'}`}>
      <button type="button" className="trn-plan-main" aria-pressed={lit} onClick={onLight}>
        <span className="hw-tile hw-tile--obj trn-day-orb" aria-hidden>
          {CATEGORY_META[item.category].icon}
        </span>
        <span className="trn-row-copy">
          <strong>{item.title}</strong>
          <small>
            {!item.active
              ? t('training.itemPaused')
              : [item.perWeek && rhythm(item), t('training.minutes', { n: item.durationMin })].filter(Boolean).join(' · ')}
          </small>
          {item.active && (
            <span className="trn-pips" role="img" aria-label={t('training.thisWeek', { done: doneDays.length, total: pips.length })}>
              {pips.map((p) => (
                <i key={p.key} className={p.on ? 'on' : ''}>
                  {p.text}
                </i>
              ))}
            </span>
          )}
        </span>
      </button>
      <button type="button" className="icon-btn" aria-label={t('training.editAria', { title: item.title })} onClick={onEdit}>
        <GlyphIcon name="edit" glyph="✎" />
      </button>
    </article>
  );
}
