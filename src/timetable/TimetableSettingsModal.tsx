import { useSettingsDraft } from '../settings/drafts';
import { useState, type CSSProperties } from 'react';
import type { Member, Period, Subject } from '../types';
import { useStore } from '../store';
import {
  catalogColor,
  catalogGroups,
  DEFAULT_PERIODS,
  minutes,
  newSubject,
  newTimetable,
  SCHOOL_TYPES,
  SUBJECT_COLORS,
  subjectsFor,
} from '../lib/school';
import { mapWebUntisToTimetable, syncWebUntisChild, useWebUntis, WebUntisError, type WebUntisChildConfig } from '../lib/webuntis';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PersonPicker } from '../components/PersonPicker';
import { personSegmentColors } from '../lib/colors';
import { useIsDarkMode } from '../lib/hooks';
import {
  isBasicSchoolFeature,
  isSchoolFeatureEnabled,
  setSchoolSubjectsEnabled,
  schoolTabOrder,
  useSchoolExtras,
  useSchoolSettings,
  type SchoolFeatureId,
  type SubjectDisplayMode,
} from '../lib/schoolExtras';
import { Group, OptionGroup, Row, Switch } from '../settings/controls';
import { FeatureOrderList, type FeatureOrderItem } from '../settings/FeatureOrderList';
import { t } from '../i18n';

const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const FEATURE_ICONS: Record<SchoolFeatureId, string> = {
  timetable: '📅',
  teachers: '👩‍🏫',
  tasks: '📝',
  grades: '📊',
  supplies: '✏️',
  pack: '🎒',
};

/** Embeddable settings body for the School Wapp: member selection, general modular settings, and per-person tabs. */
export function TimetableSettingsContent() {
  const { members, settings, updateSettings, patchMember, school, updateSchool, paint: paintColor } = useStore();
  const dark = useIsDarkMode();
  const { syncSuppliesToShopping, setSyncSuppliesToShopping } = useSchoolExtras();
  const { state: webuntis, setEnabled: setWebuntisEnabled, upsertAccount: upsertWebuntis, removeAccount: removeWebuntis } = useWebUntis();
  const {
    settings: schoolSettings,
    update: updateSchoolSettings,
    setFeatureEnabled,
    moveFeatureInOrder,
    moveFeatureToIndex,
  } = useSchoolSettings();
  const kids = members.filter((m) => m.timetable);
  const [kidId, setKidId] = useState<string | undefined>(kids[0]?.id);
  const [confirmRemoveKid, setConfirmRemoveKid] = useState<Member | null>(null);
  const kid = kids.find((k) => k.id === kidId) ?? kids[0];

  const toggleStudent = (m: Member) => {
    if (m.timetable) {
      setConfirmRemoveKid(m);
    } else {
      patchMember(m.id, { timetable: newTimetable('grundschule') });
      setKidId(m.id);
    }
  };

  const featureMeta = (id: SchoolFeatureId): { label: string; hint: string } => {
    switch (id) {
      case 'timetable':
        return { label: t('schoolExtras.tabTimetable'), hint: t('settings.school.featureHints.timetable') };
      case 'teachers':
        return { label: t('schoolExtras.tabTeachers'), hint: t('settings.school.featureHints.teachers') };
      case 'tasks':
        return { label: t('schoolExtras.tabTasks'), hint: t('settings.school.featureHints.tasks') };
      case 'grades':
        return { label: t('schoolExtras.tabGrades'), hint: t('settings.school.featureHints.grades') };
      case 'supplies':
        return { label: t('schoolExtras.tabSupplies'), hint: t('settings.school.featureHints.supplies') };
      case 'pack':
        return { label: t('schoolExtras.tabPack'), hint: t('settings.school.featureHints.pack') };
    }
  };

  const order = schoolTabOrder(schoolSettings);
  const combined = (id: SchoolFeatureId) => id === 'teachers' || id === 'grades';
  const features = schoolSettings.enabledFeatures;
  const featureItems: FeatureOrderItem<SchoolFeatureId>[] = order.map((id) => {
    const meta = featureMeta(id);
    return {
      id,
      label: combined(id) ? t('schoolExtras.tabGrades') : meta.label,
      hint: combined(id) ? t('schoolExtras.combinedHint') : meta.hint,
      icon: FEATURE_ICONS[id],
      basic: isBasicSchoolFeature(id),
      enabled: isSchoolFeatureEnabled(schoolSettings, id),
    };
  });

  const suppliesEnabled = isSchoolFeatureEnabled(schoolSettings, 'supplies');

  return (
    <div className="form">
      {members.length > 0 && (
        <Group title={t('settings.school.studentsTitle')} note={t('settings.school.studentsNote')}>
          <PersonPicker
            mode="multi"
            members={members}
            selectedIds={kids.map((k) => k.id)}
            avatarSize={24}
            label={t('settings.school.studentsTitle')}
            onToggle={(m) => toggleStudent(m)}
          />
        </Group>
      )}

      {/* General settings for all school members */}
      <section className="set-section-split" aria-label={t('settings.school.generalSectionTitle')}>
        <div className="set-section-banner">
          <h3>{t('settings.school.generalSectionTitle')}</h3>
          <p>{t('settings.school.generalSectionNote')}</p>
        </div>

        <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
          <FeatureOrderList
            items={featureItems}
            ariaLabel={t('settings.features.sectionTitle')}
            onToggle={(id, on) => {
              if (combined(id)) setSchoolSubjectsEnabled(on);
              else setFeatureEnabled(id, on);
            }}
            onMoveBy={moveFeatureInOrder}
            onMoveTo={moveFeatureToIndex}
          />
        </Group>
        {(features.teachers || features.grades) && (
          <Group title={t('schoolExtras.tabGrades')}>
            <div className="set-card">
              {(['teachers', 'grades'] as const).map((id) => {
                const label = id === 'teachers' ? t('schoolExtras.allTeachersTitle') : t('schoolExtras.marksToggle');
                return (
                  <Row key={id} label={label} hint={featureMeta(id).hint}>
                    <Switch checked={features[id]} onChange={(on) => setFeatureEnabled(id, on)} label={label} />
                  </Row>
                );
              })}
            </div>
          </Group>
        )}

        {/* Modular feature settings: Timetable (Basic – always active) */}
        <Group title={t('schoolExtras.tabTimetable')}>
          <div className="set-card">
            <Row label={t('settings.school.subjectDisplayTitle')} hint={t('settings.school.subjectDisplayHint')}>
              <OptionGroup<SubjectDisplayMode>
                label={t('settings.school.subjectDisplayTitle')}
                value={schoolSettings.subjectDisplay}
                onChange={(subjectDisplay) => updateSchoolSettings({ subjectDisplay })}
                options={[
                  { value: 'name', label: t('settings.school.subjectDisplayName') },
                  { value: 'short', label: t('settings.school.subjectDisplayShort') },
                ]}
              />
            </Row>
            <Row label={t('settings.view.showSchool')} hint={t('settings.view.showSchoolHint')}>
              <Switch
                checked={settings.showSchoolInCalendar}
                onChange={(v) => updateSettings({ showSchoolInCalendar: v })}
                label={t('settings.view.showSchool')}
              />
            </Row>
          </div>
          <SubjectEditor />
        </Group>

        {/* Modular feature settings: Supplies (shown only when enabled) */}
        {suppliesEnabled && (
          <Group title={t('schoolExtras.tabSupplies')}>
            <div className="set-card">
              <Row label={t('settings.school.syncSuppliesTitle')} hint={t('settings.school.syncSuppliesHint')}>
                <Switch
                  checked={Boolean(syncSuppliesToShopping)}
                  onChange={(v) => setSyncSuppliesToShopping(v)}
                  label={t('settings.school.syncSuppliesTitle')}
                />
              </Row>
            </div>
          </Group>
        )}

        {/* Optional WebUntis (Beta) integration */}
        <Group title={t('timetable.webuntisTitle')} note={t('timetable.webuntisBetaNote')}>
          <div className="set-card">
            <Row label={t('timetable.webuntisEnable')} hint={t('timetable.webuntisEnableHint')}>
              <Switch checked={webuntis.enabled} onChange={setWebuntisEnabled} label={t('timetable.webuntisEnable')} />
            </Row>
          </div>
          {webuntis.enabled && <p className="hint muted">{t('timetable.webuntisEnablePerChildHint')}</p>}
        </Group>
      </section>

      {/* Per-person settings grouped in person tabs */}
      <section className="set-section-split" aria-label={t('settings.school.perPersonSectionTitle')}>
        <div className="set-section-banner">
          <h3>{t('settings.school.perPersonSectionTitle')}</h3>
          <p>{t('settings.school.perPersonSectionNote')}</p>
        </div>

        {kids.length === 0 ? (
          <p className="hint muted">{t('settings.school.noKid')}</p>
        ) : (
          <>
            <div className="set-person-tabs" role="tablist" aria-label={t('settings.school.perPersonSectionTitle')}>
              {kids.map((k) => {
                const active = k.id === kid?.id;
                const seg = personSegmentColors(k.color, dark);
                return (
                  <button
                    key={k.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`set-person-tab${active ? ' active' : ''}`}
                    style={{ '--person-c': seg.bg } as CSSProperties}
                    onClick={() => setKidId(k.id)}
                  >
                    <Avatar member={k} size={22} ring={false} />
                    <span>{k.name}</span>
                  </button>
                );
              })}
            </div>

            {kid?.timetable && (
              <div className="set-person-panel" role="tabpanel" aria-label={kid.name}>
                <div className="set-card">
                  <Row label={t('settings.school.schoolTypeFor', { name: kid.name })}>
                    <OptionGroup<keyof typeof SCHOOL_TYPES>
                      label={t('settings.school.schoolTypeFor', { name: kid.name })}
                      value={kid.timetable.schoolType}
                      onChange={(type) => patchMember(kid.id, { timetable: { ...kid.timetable!, schoolType: type } })}
                      options={(Object.keys(SCHOOL_TYPES) as (keyof typeof SCHOOL_TYPES)[]).map((type) => ({
                        value: type,
                        label: SCHOOL_TYPES[type],
                      }))}
                    />
                  </Row>
                </div>
                <div className="field">
                  <span>{t('settings.school.bellTimes')}</span>
                  <PeriodEditor key={kid.id} kid={kid} others={kids.filter((k) => k.id !== kid.id)} />
                </div>
                {webuntis.enabled && (
                  <WebUntisChildEditor
                    key={kid.id}
                    kid={kid}
                    account={webuntis.accounts.find((a) => a.memberId === kid.id)}
                    onSave={upsertWebuntis}
                    onClear={() => removeWebuntis(kid.id)}
                    onApplyTimetable={(cells, newSubjects) => {
                      if (newSubjects.length) updateSchool({ custom: [...school.custom, ...newSubjects] });
                      patchMember(kid.id, { timetable: { ...kid.timetable!, cells } });
                    }}
                    knownSubjects={subjectsFor(kid.timetable.schoolType, school, paintColor)}
                  />
                )}
              </div>
            )}
          </>
        )}
      </section>
      {confirmRemoveKid && (
        <ConfirmDialog
          title={t('common.remove')}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            patchMember(confirmRemoveKid.id, { timetable: undefined });
            setConfirmRemoveKid(null);
          }}
          onClose={() => setConfirmRemoveKid(null)}
        >
          <p>{t('settings.family.confirmDeleteTimetable', { name: confirmRemoveKid.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function PeriodEditor({ kid, others }: { kid: Member; others: Member[] }) {
  const { patchMember } = useStore();
  const [ask, setAsk] = useState<'removeLast' | 'defaults' | null>(null);
  const tt = kid.timetable!;
  const setPeriods = (periods: Period[]) => {
    const n = periods.length;
    const cells = tt.cells.map((row) => Array.from({ length: n }, (_, p) => row[p] ?? null));
    patchMember(kid.id, { timetable: { ...tt, periods, cells } });
  };
  const change = (i: number, key: keyof Period, value: string) => {
    if (!value) return;
    setPeriods(tt.periods.map((p, j) => (j === i ? { ...p, [key]: value } : p)));
  };
  const add = () => {
    const last = tt.periods[tt.periods.length - 1];
    const start = last ? minutes(last.end) + 5 : 8 * 60;
    setPeriods([...tt.periods, { start: hhmm(start), end: hhmm(start + 45) }]);
  };
  const removeLast = () => {
    const i = tt.periods.length - 1;
    const used = tt.cells.some((row) => row[i]);
    if (used) {
      setAsk('removeLast');
      return;
    }
    setPeriods(tt.periods.slice(0, -1));
  };

  return (
    <div className="periods">
      <div className="period-list">
        {tt.periods.map((p, i) => {
          const gap = i > 0 ? minutes(p.start) - minutes(tt.periods[i - 1].end) : 0;
          return (
            <div key={i} className="period-row">
              {gap >= 10 && <span className="period-gap muted">{t('settings.school.breakMin', { n: gap })}</span>}
              <strong>{i + 1}.</strong>
              <input
                type="time"
                value={p.start}
                onChange={(e) => change(i, 'start', e.target.value)}
                aria-label={t('settings.school.periodStart', { n: i + 1 })}
              />
              <span className="muted">–</span>
              <input
                type="time"
                value={p.end}
                onChange={(e) => change(i, 'end', e.target.value)}
                aria-label={t('settings.school.periodEnd', { n: i + 1 })}
              />
            </div>
          );
        })}
      </div>
      <div className="row-actions">
        <button className="btn" onClick={add} disabled={tt.periods.length >= 12}>
          {t('settings.school.addPeriod')}
        </button>
        <button className="btn" onClick={removeLast} disabled={tt.periods.length <= 1}>
          {t('settings.school.removePeriod')}
        </button>
        <button type="button" className="btn ghost" onClick={() => setAsk('defaults')}>
          {t('settings.school.defaults')}
        </button>
      </div>
      {others.length > 0 && (
        <div role="group" aria-label={t('settings.school.sameAsGroup')}>
          <h4 className="set-group-title">{t('settings.school.sameAsGroup')}</h4>
          <div className="row-actions school-copy-times">
            {others.map((o) => (
              <button
                key={o.id}
                type="button"
                className="btn ghost"
                onClick={() => setPeriods(o.timetable!.periods.map((p) => ({ ...p })))}
              >
                <Avatar member={o} size={22} ring={false} /> <span>{o.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {ask === 'removeLast' && (
        <ConfirmDialog
          title={t('settings.school.removePeriod')}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            setPeriods(tt.periods.slice(0, -1));
            setAsk(null);
          }}
          onClose={() => setAsk(null)}
        >
          <p>{t('settings.school.confirmRemovePeriod', { n: tt.periods.length })}</p>
        </ConfirmDialog>
      )}
      {ask === 'defaults' && (
        <ConfirmDialog
          title={t('settings.school.defaults')}
          confirmLabel={t('settings.school.defaults')}
          onConfirm={() => {
            setPeriods(DEFAULT_PERIODS.map((p) => ({ ...p })));
            setAsk(null);
          }}
          onClose={() => setAsk(null)}
        >
          <p>{t('settings.school.confirmDefaults')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function SubjectEditor() {
  const { school, updateSchool, members } = useStore();
  const { grades, reportCards, teachers, exams, homework, supplies, packHints } = useSchoolExtras();
  const [name, setName] = useSettingsDraft('school.newSubject');
  const [color, setColor] = useState(SUBJECT_COLORS[0]);
  const [confirmSubject, setConfirmSubject] = useState<Subject | null>(null);

  const setColorOf = (s: Subject, c: string) => {
    if (school.custom.some((x) => x.id === s.id)) {
      updateSchool({ custom: school.custom.map((x) => (x.id === s.id ? { ...x, color: c } : x)) });
    } else {
      const colors = { ...school.colors };
      if (c === catalogColor(s.id)) delete colors[s.id];
      else colors[s.id] = c;
      updateSchool({ colors });
    }
  };

  const inUse =
    confirmSubject &&
    (members.some(
      (m) =>
        m.timetable?.cells.some((row) => row.includes(confirmSubject.id)) ||
        Object.hasOwn(m.timetable?.subjectRooms ?? {}, confirmSubject.id),
    ) ||
      [...grades, ...exams, ...homework, ...supplies].some((e) => e.subjectId === confirmSubject.id) ||
      reportCards.some((r) => Object.hasOwn(r.grades, confirmSubject.id)) ||
      teachers.some((t) => t.subjectIds.includes(confirmSubject.id)) ||
      !!packHints[confirmSubject.id]);

  return (
    <div className="field">
      <span>{t('settings.school.subjects')}</span>
      <p className="hint muted">{t('settings.school.subjectsHint')}</p>
      {catalogGroups(school).map((g) => (
        <div key={g.label} className="subject-group">
          <small className="muted">{g.label}</small>
          <div className="subject-list">
            {g.subjects.map((s) => (
              <SubjectRow key={s.id} subject={s} onColor={(c) => setColorOf(s, c)} changed={!!school.colors[s.id]} />
            ))}
          </div>
        </div>
      ))}
      <div className="subject-group">
        <small className="muted">{t('settings.school.ownSubjects')}</small>
        {school.custom.length > 0 && (
          <div className="subject-list">
            {school.custom.map((s) => (
              <SubjectRow
                key={s.id}
                subject={s}
                onColor={(c) => setColorOf(s, c)}
                onRename={(n) =>
                  updateSchool({ custom: school.custom.map((x) => (x.id === s.id ? { ...x, name: n, short: n.slice(0, 3) } : x)) })
                }
                onRemove={() => setConfirmSubject(s)}
              />
            ))}
          </div>
        )}
        <div className="subject-add">
          <label className="swatch custom" style={{ background: color }}>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={t('common.color')} />
          </label>
          <input value={name} placeholder={t('settings.school.newSubject')} onChange={(e) => setName(e.target.value)} />
          <button
            className="btn"
            disabled={!name.trim()}
            onClick={() => {
              updateSchool({ custom: [...school.custom, newSubject(name, color)] });
              setName('');
              setColor(SUBJECT_COLORS[(school.custom.length + 3) % SUBJECT_COLORS.length]);
            }}
          >
            {t('common.add')}
          </button>
        </div>
      </div>
      {confirmSubject && (
        <ConfirmDialog
          title={t('common.remove')}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            if (inUse) return;
            updateSchool({ custom: school.custom.filter((x) => x.id !== confirmSubject.id) });
            setConfirmSubject(null);
          }}
          onClose={() => setConfirmSubject(null)}
          confirmDisabled={!!inUse}
        >
          <p>{inUse ? t('schoolExtras.subjectInUse') : t('schoolExtras.removeNamed', { name: confirmSubject.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function SubjectRow({
  subject,
  changed,
  onColor,
  onRename,
  onRemove,
}: {
  subject: Subject;
  changed?: boolean;
  onColor: (c: string) => void;
  onRename?: (name: string) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="subject-row" style={{ ['--c' as string]: subject.color }}>
      <label className="swatch custom" style={{ background: subject.color }} title={t('settings.school.changeColor')}>
        <input
          type="color"
          value={subject.color}
          onChange={(e) => onColor(e.target.value)}
          aria-label={t('settings.school.colorFor', { name: subject.name })}
        />
      </label>
      {onRename ? (
        <input className="subject-name" value={subject.name} onChange={(e) => onRename(e.target.value)} aria-label={t('common.name')} />
      ) : (
        <span className="subject-name">{subject.name}</span>
      )}
      {changed && (
        <button className="link" onClick={() => onColor(catalogColor(subject.id)!)} title={t('settings.school.defaultColor')}>
          ↺
        </button>
      )}
      {onRemove && (
        <button className="icon-btn" onClick={onRemove} aria-label={t('settings.school.deleteSubject', { name: subject.name })}>
          ✕
        </button>
      )}
    </div>
  );
}

function webUntisErrorMessage(err: unknown): string {
  if (err instanceof WebUntisError) {
    if (err.code === 'invalid_config') return t('timetable.webuntisErrorConfig');
    if (err.code === 'cors_blocked') return t('timetable.webuntisErrorCors');
    if (err.code === 'auth_failed') return t('timetable.webuntisErrorAuth');
  }
  return t('timetable.webuntisErrorGeneric');
}

function WebUntisChildEditor({
  kid,
  account,
  knownSubjects,
  onSave,
  onClear,
  onApplyTimetable,
}: {
  kid: Member;
  account: WebUntisChildConfig | undefined;
  knownSubjects: Subject[];
  onSave: (cfg: WebUntisChildConfig) => void;
  onClear: () => void;
  onApplyTimetable: (cells: (string | null)[][], newSubjects: Subject[]) => void;
}) {
  const [server, setServer] = useState(account?.server ?? '');
  const [schoolName, setSchoolName] = useState(account?.school ?? '');
  const [username, setUsername] = useState(account?.username ?? '');
  const [password, setPassword] = useState(account?.password ?? '');
  const [updateTimetable, setUpdateTimetable] = useState(account?.updateTimetable ?? true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const buildCfg = (): WebUntisChildConfig => ({
    memberId: kid.id,
    server: server.trim(),
    school: schoolName.trim(),
    username: username.trim(),
    password,
    updateTimetable,
    ...(account?.lastSyncedAt ? { lastSyncedAt: account.lastSyncedAt } : {}),
  });

  const handleSync = async () => {
    const cfg = buildCfg();
    onSave(cfg);
    setBusy(true);
    setStatus(null);
    try {
      const res = await syncWebUntisChild(cfg);
      if (cfg.updateTimetable && kid.timetable) {
        const plan = mapWebUntisToTimetable(res.rawLessons, res.subjectMap, kid.timetable, knownSubjects);
        if (plan.matchedLessons > 0) {
          onApplyTimetable(plan.cells, plan.newSubjects);
          setStatus({
            tone: 'ok',
            text: t('timetable.webuntisSyncedWithGrid', { subs: res.substitutions.length, lessons: plan.matchedLessons }),
          });
          return;
        }
      }
      setStatus({ tone: 'ok', text: t('timetable.webuntisSyncedOk', { n: res.substitutions.length }) });
    } catch (err) {
      setStatus({ tone: 'err', text: webUntisErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setServer('');
    setSchoolName('');
    setUsername('');
    setPassword('');
    setStatus(null);
    onClear();
  };

  return (
    <Group title={t('timetable.webuntisChildTitle', { name: kid.name })}>
      <div className="set-card">
        <div className="set-card-fields">
          <label className="field">
            <span>{t('timetable.webuntisServer')}</span>
            <input
              type="text"
              value={server}
              placeholder={t('timetable.webuntisServerPlaceholder')}
              autoComplete="off"
              onChange={(e) => setServer(e.target.value)}
              onBlur={() => onSave(buildCfg())}
            />
          </label>
          <label className="field">
            <span>{t('timetable.webuntisSchool')}</span>
            <input
              type="text"
              value={schoolName}
              placeholder={t('timetable.webuntisSchoolPlaceholder')}
              autoComplete="off"
              onChange={(e) => setSchoolName(e.target.value)}
              onBlur={() => onSave(buildCfg())}
            />
          </label>
          <label className="field">
            <span>{t('timetable.webuntisUsername')}</span>
            <input
              type="text"
              value={username}
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
              onBlur={() => onSave(buildCfg())}
            />
          </label>
          <label className="field">
            <span>{t('timetable.webuntisPassword')}</span>
            <input
              type="password"
              value={password}
              autoComplete="off"
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => onSave(buildCfg())}
            />
          </label>
        </div>
        <Row label={t('timetable.webuntisUpdateGrid')} hint={t('timetable.webuntisUpdateGridHint')}>
          <Switch
            checked={updateTimetable}
            onChange={(v) => {
              setUpdateTimetable(v);
              onSave({ ...buildCfg(), updateTimetable: v });
            }}
            label={t('timetable.webuntisUpdateGrid')}
          />
        </Row>
      </div>
      <div className="row-actions">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void handleSync()}>
          {busy ? t('timetable.webuntisSyncing') : t('timetable.webuntisSyncBtn')}
        </button>
        {(account || server || schoolName || username || password) && (
          <button type="button" className="btn ghost" disabled={busy} onClick={handleClear}>
            {t('timetable.webuntisDisconnectBtn')}
          </button>
        )}
      </div>
      {status && <p className={`hint ${status.tone === 'err' ? 'error' : 'muted'}`}>{status.text}</p>}
    </Group>
  );
}
