import { useState, type FormEvent, type Ref } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import { dayKey } from '../lib/dates';
import { uid } from '../lib/id';
import {
  formatPetCountdown,
  joinPetNames,
  petMates,
  petTaskKind,
  setPetHistory,
  validPetDate,
  type PetCareLog,
  type PetHealthEntry,
  type PetProfile,
  isForPet,
} from '../lib/pets';
import { OptionGroup } from '../components/OptionGroup';
import type { Member } from '../types';
import { dateLabel, petAge, telHref } from './format';
import { homeCoats, PetFace } from './PetArt';
import { PetDocs } from './PetDocs';
import type { PetRow } from './PetPlace';

const HISTORY_SHOWN = 4;

export function Phone({ label, phone }: { label: string; phone: string }) {
  const href = telHref(phone);
  return href ? (
    <a className="btn" href={href}>
      {label} · {phone}
    </a>
  ) : (
    <strong>
      {label} · {phone}
    </strong>
  );
}

function Health({ pet, logs, today }: { pet: PetProfile; logs: readonly PetCareLog[]; today: Date }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => dayKey(today));
  const [remove, setRemove] = useState<PetHealthEntry>();
  const [all, setAll] = useState(false);
  const [who, setWho] = useState('');
  const mates = petMates(pet);
  const nameOf = (id?: string) => mates.find((m) => m.id === id)?.name;
  const list = [
    ...(pet.history ?? []).map((x) => ({ ...x, own: x as PetHealthEntry | undefined })),
    ...logs
      .filter((l) => isForPet(l, pet.id) && ['med', 'vet'].includes(petTaskKind(l)))
      .map((l) => ({ id: l.id, date: l.date, title: l.title, who: l.mateIds?.length === 1 ? l.mateIds[0] : undefined, own: undefined })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !validPetDate(date)) return;
    setPetHistory(pet.id, (cur) => [...cur, { id: uid(), date, title: title.trim().slice(0, 160), ...(nameOf(who) ? { who } : {}) }]);
    setTitle('');
    setAdding(false);
  }
  return (
    <section className="pet-history">
      <h4>{t('pets.health.title')}</h4>
      {list.length > 0 && (
        <ul>
          {(all ? list : list.slice(0, HISTORY_SHOWN)).map((x) => (
            <li key={x.id}>
              <span className="muted">{dateLabel(x.date)}</span>
              <strong>
                {nameOf(x.who) && <span className="pet-who-name">{nameOf(x.who)}</span>} {x.title}
              </strong>
              {x.own && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${t('common.delete')}: ${x.title}`}
                  onClick={() => setRemove(x.own)}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!all && list.length > HISTORY_SHOWN && (
        <button type="button" className="pet-more" onClick={() => setAll(true)}>
          {t('pets.place.more', { n: list.length - HISTORY_SHOWN })}
        </button>
      )}
      {adding ? (
        <form onSubmit={add} className="pet-history-form">
          {mates.length > 1 && (
            <OptionGroup
              label={t('pets.mates.about')}
              value={who}
              options={[{ value: '', label: t('pets.mates.all') }, ...mates.map((m) => ({ value: m.id, label: m.name }))]}
              onChange={setWho}
            />
          )}
          <input
            autoFocus
            aria-label={t('pets.health.what')}
            placeholder={t('pets.health.placeholder')}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            type="date"
            aria-label={t('pets.health.when')}
            max={dayKey(today)}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <button type="button" className="btn" onClick={() => setAdding(false)}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" disabled={!title.trim() || !validPetDate(date)}>
            {t('common.save')}
          </button>
        </form>
      ) : (
        <button type="button" className="pet-more" onClick={() => setAdding(true)}>
          {t('pets.health.add')}
        </button>
      )}
      {remove && (
        <ConfirmDialog
          title={t('pets.health.delete')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemove(undefined)}
          onConfirm={() => {
            setPetHistory(pet.id, (cur) => cur.filter((x) => x.id !== remove.id));
            setRemove(undefined);
          }}
        >
          <p>
            {dateLabel(remove.date)} · {remove.title}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function Facts({ pet: p }: { pet: PetProfile }) {
  const rows: [string, string | false | undefined][] = [
    [t('pets.sitterNotes'), p.sitterNotes],
    [t('pets.livingLabel'), p.livingMode && t(`pets.livingModes.${p.livingMode}`)],
    [t('pets.weights'), p.weightHistory?.map((x) => (x.date ? dateLabel(x.date) : t('pets.undated')) + ' · ' + x.weight).join(' / ')],
    ...petMates(p).map((m): [string, string | false] => [
      `${t('pets.weights')} · ${m.name}`,
      (m.weightHistory?.length ?? 0) > 1 &&
        m.weightHistory!.map((x) => (x.date ? dateLabel(x.date) : t('pets.undated')) + ' · ' + x.weight).join(' / '),
    ]),
    [t('pets.birthDateLabel'), p.birthDate && dateLabel(p.birthDate)],
    [t('pets.tankLitersLabel'), p.tankLiters],
    [t('pets.climateLabel'), p.habitatClimate],
    [t('pets.uvLampLabel'), p.uvLampType],
    [t('pets.foodNotesLabel'), p.foodNotes],
    [t('calendar.local.notesLabel'), p.notes],
  ];
  const facts = rows.filter(([, value]) => value);
  return facts.length ? (
    <details>
      <summary>{t('pets.moreDetails')}</summary>
      <dl className="pet-facts">
        {facts.map(([key, value]) => (
          <div key={key} className="pet-fact">
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  ) : null;
}

interface PetRecordProps {
  pet: PetProfile;
  rows: readonly PetRow[];
  logs: readonly PetCareLog[];
  today: Date;
  memberById: ReadonlyMap<string, Member>;
  focusRef?: Ref<HTMLElement>;
  onEdit: () => void;
  onTask: (id: string) => void;
  onAddTask: () => void;
}

/** The papers of a pet: what the vet asks for comes first and can be read out. */
export function PetRecord({ pet: p, rows, logs, today, memberById, focusRef, onEdit, onTask, onAddTask }: PetRecordProps) {
  const weighed = p.weightHistory?.at(-1)?.date;
  const vaccine = logs.filter((l) => isForPet(l, p.id) && /impfung|vaccin/i.test(l.title)).sort((a, b) => b.date.localeCompare(a.date))[0];
  const key = [
    [t('pets.chipLabel'), p.chipNumber],
    [p.species === 'horse' ? t('pets.equineIdLabel') : t('pets.ringLabel'), p.ringNumber],
    [t('pets.weightLabel'), p.weight && p.weight + (weighed ? ` · ${dateLabel(weighed)}` : '')],
    [
      t('pets.lastVaccine'),
      p.lastVaccine
        ? dateLabel(p.lastVaccine)
        : vaccine && `${t('pets.loggedTask', { title: vaccine.title })} · ${dateLabel(vaccine.date)}`,
    ],
    [t('pets.insuranceLabel'), [p.insuranceProvider, p.insurancePolicy].filter(Boolean).join(' · ')],
  ].filter(([, value]) => value);
  const age = p.birthDate ? petAge(p.birthDate, today) : '';
  const mates = petMates(p);
  const coats = homeCoats(p);
  const names = joinPetNames(mates.map((m) => m.name));
  return (
    <section className="pet-dossier" tabIndex={-1} ref={focusRef} aria-label={p.name}>
      <div className="pet-dossier-head">
        {mates.length === 0 && (
          <span className="pet-face">
            <PetFace species={p.species} coat={p.coat} size={76} />
          </span>
        )}
        <div className="pet-dossier-title">
          <h3>{p.name}</h3>
          <span className="muted">
            {[names !== p.name && names, p.breed || t(`pets.species.${p.species}`), age].filter(Boolean).join(' · ')}
          </span>
        </div>
        <button type="button" className="icon-btn" aria-label={`${t('common.edit')}: ${p.name}`} onClick={onEdit}>
          ✎
        </button>
      </div>
      {p.allergies && (
        <p className="pet-allergy">
          <strong>{t('pets.allergies')}</strong> {p.allergies}
        </p>
      )}
      {mates.length > 0 && (
        <ul className="pet-mates">
          {mates.map((m, i) => {
            const last = m.weightHistory?.at(-1)?.date;
            return (
              <li key={m.id}>
                <span className="pet-face small">
                  <PetFace species={p.species} coat={coats[i]} size={44} />
                </span>
                <span>
                  <strong>{m.name}</strong>
                  {m.birthDate && <span className="muted">{petAge(m.birthDate, today)}</span>}
                  {m.ringNumber && (
                    <span>
                      {t('pets.mates.ring')}: <b>{m.ringNumber}</b>
                    </span>
                  )}
                  {m.weight && (
                    <span>
                      {m.weight}
                      {last && <span className="muted"> · {dateLabel(last)}</span>}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {key.length > 0 && (
        <dl className="pet-key">
          {key.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(p.vetName || p.vetPhone || p.emergencyPhone) && (
        <div className="pet-vet">
          {p.vetPhone ? (
            <Phone label={p.vetName || t('pets.vetPhoneLabel')} phone={p.vetPhone} />
          ) : (
            p.vetName && <strong>{p.vetName}</strong>
          )}
          {p.emergencyPhone && <Phone label={t('pets.emergencyPhone')} phone={p.emergencyPhone} />}
        </div>
      )}
      <PetDocs pet={p} />
      <Health pet={p} logs={logs} today={today} />
      <section>
        <h4>{t('pets.health.tasks')}</h4>
        {rows.map(({ task, days, ownerId }) => (
          <button type="button" key={task.id} className="pet-profile-task" onClick={() => onTask(task.id)}>
            <strong>{task.title}</strong>
            <span className="small muted">
              {ownerId && `${memberById.get(ownerId)?.name ?? t('pets.household')} · `}
              {t(`pets.intervals.${task.interval}`)} · {formatPetCountdown(days)}
              {task.time && `, ${task.time}`} ›
            </span>
          </button>
        ))}
        <button type="button" className="pet-more" onClick={onAddTask}>
          {t('pets.addTaskBtn')}
        </button>
      </section>
      <Facts pet={p} />
    </section>
  );
}
