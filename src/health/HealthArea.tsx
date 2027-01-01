import { useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import {
  CHECKUP_PRESETS,
  startsShared,
  vaccineStartsShared,
  type HealthAllergy,
  type HealthCondition,
  type HealthProfile,
  type HealthState,
} from '../lib/health';
import { undecidedIds, type CareItem, type CarePlace } from '../lib/healthCare';
import { Row, Switch } from '../settings/controls';
import type { Member } from '../types';
import { CareActions, type CareHandlers } from './CareActions';
import { Contact, type HealthAdd } from './HealthDialogs';
import { HealthFigure, figureDots, type FigureDot } from './HealthFigure';
import { careIcon, careLine, careState } from './wording';

const SHOWN = 7;
/** Places to start from when nothing has been entered yet. */
const OFFERS: readonly { place: CarePlace; preset: string }[] = [
  { place: 'mouth', preset: 'dentist' },
  { place: 'eye', preset: 'eye' },
  { place: 'arm', preset: 'vaccine' },
  { place: 'chest', preset: 'checkup35' },
];

function Fact({
  icon,
  title,
  sub,
  onClick,
  tone = '',
}: {
  icon: string;
  title: ReactNode;
  sub: string;
  onClick: () => void;
  tone?: string;
}) {
  return (
    <button type="button" className={`hlth-fact ${tone}`} onClick={onClick}>
      <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
        {icon}
      </span>
      <span className="hlth-row-text">
        <strong>{title}</strong>
        <span className="muted small">{sub}</span>
      </span>
    </button>
  );
}

/** One person on one screen: what nobody knows by heart, the figure, and what comes up next. */
export function HealthArea({
  member,
  state,
  items,
  today,
  lang,
  handlers,
  onAdd,
  onEditItem,
  onAllergy,
  onCondition,
  onProfile,
  onShare,
  onAll,
  footer,
}: {
  member: Member;
  /** only the records of this person */
  state: HealthState;
  items: readonly CareItem[];
  today: Date;
  lang: 'de' | 'en';
  handlers: CareHandlers;
  onAdd: (kind: HealthAdd, preset?: string) => void;
  onEditItem: (item: CareItem) => void;
  onAllergy: (a: HealthAllergy) => void;
  onCondition: (c: HealthCondition) => void;
  onProfile: (patch?: Partial<HealthProfile>) => void;
  onShare: (ids: ReadonlySet<string>, shared: boolean) => void;
  onAll?: () => void;
  footer: ReactNode;
}) {
  const [picked, setPicked] = useState<string>();
  const [all, setAll] = useState(false);
  const selected = items.find((i) => i.id === picked) ?? items[0];
  const profile = state.profiles[member.id];
  const severity = { severe: 0, moderate: 1, mild: 2 };
  const allergies = [...state.allergies].sort((a, b) => severity[a.severity] - severity[b.severity] || a.name.localeCompare(b.name));
  const undecided = undecidedIds(items, (i) => (i.icon === 'vaccine' ? vaccineStartsShared(i.title) : startsShared(i.icon)));
  const shown = all ? items : items.slice(0, SHOWN);

  const offers: FigureDot[] = OFFERS.map((o) => ({
    place: o.place,
    step: 'offer',
    icon: o.preset === 'vaccine' ? 'vaccine' : CHECKUP_PRESETS.find((p) => p.id === o.preset)!.specialty,
    label: o.preset === 'vaccine' ? t('health.add.vaccine') : CHECKUP_PRESETS.find((p) => p.id === o.preset)![lang],
  }));

  /** The list sorts itself anew after an action; the figure stays with what was just done. */
  const stay = (act: (item: CareItem) => void) => (item: CareItem) => {
    setPicked(item.id);
    act(item);
  };

  /** Several things can sit at one place; tapping again shows the next one. */
  function pickPlace(place: CarePlace) {
    haptic('tap');
    if (!items.length) {
      const offer = OFFERS.find((o) => o.place === place)!;
      onAdd(offer.preset === 'vaccine' ? 'vaccine' : 'checkup', offer.preset);
      return;
    }
    const here = items.filter((i) => i.place === place);
    const at = here.findIndex((i) => i.id === selected?.id);
    setPicked(here[(at + 1) % here.length]?.id);
  }

  return (
    <div className="hlth-area">
      <section className="hlth-card hlth-facts" aria-label={t('health.profilesTitle')}>
        <button type="button" className="hlth-blood-btn" onClick={() => onProfile()}>
          <span className="muted small">{t('health.bloodTypeLabel')}</span>
          {profile?.bloodType ? (
            <strong className="hlth-blood">{profile.bloodType}</strong>
          ) : (
            <strong className="hlth-blood-add">{t('health.bloodAdd')}</strong>
          )}
        </button>
        {allergies.map((a) => (
          <Fact
            key={a.id}
            icon="🌼"
            tone={a.severity === 'severe' ? 'is-severe' : ''}
            title={a.name}
            sub={[
              a.severity === 'severe' && t('health.severities.severe'),
              a.kind === 'allergy' ? t('health.kindAllergy') : t('health.kindIntolerance'),
              a.reaction,
            ]
              .filter(Boolean)
              .join(' · ')}
            onClick={() => onAllergy(a)}
          />
        ))}
        {allergies.length === 0 && (
          <Fact icon="🌼" title={t('health.allergiesNone')} sub={t('health.tapToAdd')} onClick={() => onAdd('allergy')} />
        )}
        <Contact icon="🩺" label={t('health.gpNameLabel')} name={profile?.gpName} phone={profile?.gpPhone} />
        <Contact icon="📞" label={t('health.emergencyContactLabel')} name={profile?.emergencyContact} phone={profile?.emergencyContact} />
        {state.conditions.map((c) => (
          <Fact
            key={c.id}
            icon="📋"
            title={c.name}
            sub={
              [c.sinceYear && `${t('health.sinceShort')} ${c.sinceYear}`, c.doctor].filter(Boolean).join(' · ') || t('health.conditionTag')
            }
            onClick={() => onCondition(c)}
          />
        ))}
        {(profile?.insurance || profile?.insuranceNumber) && (
          <Fact
            icon="💳"
            title={profile.insurance ?? t('health.insuranceLabel')}
            sub={profile.insuranceNumber ?? t('health.insuranceLabel')}
            onClick={() => onProfile()}
          />
        )}
        {profile?.organDonor === 'yes' && (
          <Fact icon="❤️" title={t('health.organDonorLabel')} sub={t('health.donorThere')} onClick={() => onProfile()} />
        )}
        {profile?.notes && <p className="hlth-notes">{profile.notes}</p>}
        <button type="button" className="hlth-more" onClick={() => onProfile()}>
          {t('health.editFacts')}
        </button>
      </section>

      <section className="hlth-card hlth-stage" aria-label={t('health.figure', { name: member.name })}>
        <HealthFigure
          color={member.color}
          dots={items.length ? figureDots(items, selected?.id, handlers.isCompleting) : offers}
          onPick={pickPlace}
        />
        <div className="hlth-say" aria-live="polite">
          {selected ? (
            <>
              <div className="hlth-row-text">
                <strong>
                  <span aria-hidden>{careIcon(selected)}</span> {selected.title}
                </strong>
                <span className="muted small">
                  {[careLine(selected), selected.appointment?.doctor ?? selected.checkup?.doctor, selected.appointment?.location]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {selected.appointment?.notes && <span className="hlth-notes">{selected.appointment.notes}</span>}
              </div>
              <CareActions
                item={selected}
                today={today}
                handlers={{
                  ...handlers,
                  onBook: stay(handlers.onBook),
                  onDone: stay(handlers.onDone),
                  onVisited: stay(handlers.onVisited),
                }}
              />
              <button type="button" className="hlth-more" onClick={() => onEditItem(selected)}>
                {t('health.details')}
              </button>
            </>
          ) : (
            <div className="hlth-row-text">
              <strong>{t('health.startTitle')}</strong>
              <span className="muted small">{t('health.startHint')}</span>
            </div>
          )}
        </div>
      </section>

      <section className="hlth-card hlth-list">
        <div className="hlth-card-head">
          <h2>{t('health.careTitle')}</h2>
          {onAll && items.length > 0 && (
            <button type="button" className="btn" onClick={onAll}>
              {t('health.history')}
            </button>
          )}
        </div>
        {undecided.size > 0 && (
          <div className="hlth-ask">
            <p>
              {t('health.undecided')}{' '}
              <strong>
                {items
                  .filter((i) => undecided.has(i.id))
                  .map((i) => i.title)
                  .join(', ')}
              </strong>
            </p>
            <div className="hlth-actions">
              <button type="button" className="btn" onClick={() => onShare(undecided, true)}>
                {t('health.shareAll')}
              </button>
              <button type="button" className="btn" onClick={() => onShare(undecided, false)}>
                {t('health.keepPrivate')}
              </button>
            </div>
          </div>
        )}
        {shown.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`hlth-row ${item.id === selected?.id ? 'on' : ''}`}
            aria-pressed={item.id === selected?.id}
            onClick={() => {
              haptic('tap');
              setPicked(item.id);
            }}
          >
            <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
              {careIcon(item)}
            </span>
            <span className="hlth-row-text">
              <strong>{item.title}</strong>
              <span className="muted small">
                {careLine(item)}
                {!item.shared && ` · ${t('health.privateTag')}`}
              </span>
            </span>
            <span className={`hlth-pill is-${item.step}`}>{careState(item, today)}</span>
          </button>
        ))}
        {items.length > shown.length && (
          <button type="button" className="hlth-more" onClick={() => setAll(true)}>
            {t('health.showMore', { n: items.length - shown.length })}
          </button>
        )}
        {items.length === 0 && <p className="muted">{t('health.careEmpty')}</p>}
      </section>
      <div className="hlth-foot">
        <Row label={t('health.emergency.card')} hint={t('health.emergency.switchHint')}>
          <Switch
            checked={profile?.emergencyOpen === true}
            label={t('health.emergency.card')}
            onChange={(on) => onProfile({ emergencyOpen: on || undefined })}
          />
        </Row>
        {footer}
      </div>
    </div>
  );
}
