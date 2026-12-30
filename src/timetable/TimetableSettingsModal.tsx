import { useState, type CSSProperties } from 'react';
import type { Member, Period } from '../types';
import { useStore } from '../store';
import { DEFAULT_PERIODS, minutes, newTimetable, SCHOOL_TYPES } from '../lib/school';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PersonPicker } from '../components/PersonPicker';
import { personSegmentColors } from '../lib/colors';
import { useIsDarkMode } from '../lib/hooks';
import {
  isBasicSchoolFeature,
  isSchoolFeatureEnabled,
  isSchoolSubjectsEnabled,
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
  overview: '🎒',
  timetable: '📅',
  teachers: '👩‍🏫',
  tasks: '📝',
  grades: '📊',
  supplies: '✏️',
  pack: '🎒',
};

/** Embeddable settings body for the School Wapp: member selection, general modular settings, and per-person tabs. */
export function TimetableSettingsContent() {
  const { members, settings, updateSettings, patchMember } = useStore();
  const dark = useIsDarkMode();
  const { syncSuppliesToShopping, setSyncSuppliesToShopping } = useSchoolExtras();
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
      case 'overview':
        return { label: t('schoolOverview.tab'), hint: t('settings.school.featureHints.overview') };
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
        return { label: t('schoolExtras.packToggle'), hint: t('settings.school.featureHints.pack') };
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
      enabled: combined(id) ? isSchoolSubjectsEnabled(schoolSettings) : isSchoolFeatureEnabled(schoolSettings, id),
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
        <Group title={t('schoolOverview.tab')}>
          <div className="set-card">
            {(['tasks', 'pack'] as const).map((id) => {
              const label = id === 'tasks' ? t('schoolOverview.agenda') : t('schoolExtras.packToggle');
              return (
                <Row key={id} label={label} hint={featureMeta(id).hint}>
                  <Switch checked={features[id]} onChange={(on) => setFeatureEnabled(id, on)} label={label} />
                </Row>
              );
            })}
            {features.tasks && (
              <Row label={t('settings.school.homeworkCalendar')} hint={t('settings.school.homeworkCalendarHint')}>
                <Switch
                  checked={schoolSettings.homeworkInCalendar}
                  onChange={(homeworkInCalendar) => updateSchoolSettings({ homeworkInCalendar })}
                  label={t('settings.school.homeworkCalendar')}
                />
              </Row>
            )}
          </div>
        </Group>
        {isSchoolSubjectsEnabled(schoolSettings) && (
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
