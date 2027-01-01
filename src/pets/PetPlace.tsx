import { useEffect, useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { dayKey, fmtTime } from '../lib/dates';
import { lastOf, petBowl, petDirt, petFoodDays, petSupplyLow, type PetBowl } from '../lib/petPlace';
import {
  formatPetCountdown,
  petCareRows,
  petFoodSupply,
  petTaskKind,
  type PetCareLog,
  type PetProfile,
  type PetSlot,
  type PetsState,
  type PetSupply,
  joinPetNames,
  petMates,
  isForPet,
} from '../lib/pets';
import type { Member } from '../types';
import { grams, whenDone } from './format';
import { homeCoats } from './PetArt';
import { PetScene, type PetLife } from './PetScene';

export type PetRow = ReturnType<typeof petCareRows>[number];
const FIRST_ROWS = 4;

interface PetPlaceProps {
  pet: PetProfile;
  state: PetsState;
  rows: readonly PetRow[];
  people: readonly Member[];
  memberById: ReadonlyMap<string, Member>;
  actorName: (log: PetCareLog) => string | undefined;
  life: PetLife | null;
  /** waiting for the answer who it was */
  asking?: string;
  isCompleting: (id: string) => boolean;
  shopping: boolean;
  onList: (supply: PetSupply) => boolean;
  /** one tap for the daily things */
  onQuick: (row: PetRow, slot?: PetSlot) => void;
  onWalk: () => void;
  onWho: (id: string) => void;
  onSitter: () => void;
  onCancel: () => void;
  onDone: (row: PetRow) => void;
  onTask: (id: string) => void;
  onAddTask: (kind: 'feed') => void;
  onRecord: () => void;
  onSupply: (supply?: PetSupply) => void;
  onUse: (supply: PetSupply) => boolean;
  onBuy: (supply: PetSupply) => void;
}

const Paw = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
    <path d="M12 11c-4 0-6.5 4-6.5 6.6 0 3.2 3.3 3 6.5 3s6.5.2 6.5-3C18.5 15 16 11 12 11Z" />
    <ellipse cx="4.5" cy="11" rx="2" ry="2.7" />
    <ellipse cx="9" cy="6" rx="2.1" ry="3" />
    <ellipse cx="15" cy="6" rx="2.1" ry="3" />
    <ellipse cx="19.5" cy="11" rx="2" ry="2.7" />
  </svg>
);

/** Where a pet lives: the scene, what happened last, what comes next and what is left. */
export function PetPlace(p: PetPlaceProps) {
  const { pet, state, rows, asking } = p;
  const now = useMinute();
  const today = dayKey(now);
  const tank = pet.species === 'fish';
  const feedHint = t(tank ? 'pets.place.tankHint' : 'pets.place.feedHint');
  const food = petBowl(state, pet.id, 'feed', now);
  const water = petBowl(state, pet.id, 'water', now);
  const dirt = petDirt(state, pet.id, now);
  const pack = petFoodSupply(state.supplies, pet.id);
  const supplies = state.supplies.filter((x) => x.petId === pet.id);
  const [say, setSay] = useState<{ text: string; again?: boolean } | null>(null);
  const [beg, setBeg] = useState(0);
  const [treat, setTreat] = useState(0);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!say) return;
    const timer = window.setTimeout(() => setSay(null), 7000);
    return () => window.clearTimeout(timer);
  }, [say]);

  const by = (log: PetCareLog) => [whenDone(log, now), p.actorName(log)].filter(Boolean).join(' · ');
  const busy = (id?: string) => !!id && (asking === id || p.isCompleting(id));
  const foodFull = food.full || busy(food.task?.id);
  const waterFull = water.full || busy(water.task?.id);
  const rowOf = (bowl: PetBowl, kind: 'feed' | 'water') => {
    const mine = rows.filter((r) => petTaskKind(r.task) === kind);
    return mine.find((r) => r.task === bowl.task) ?? mine[0];
  };
  const foodRow = rowOf(food, 'feed');
  const waterRow = rowOf(water, 'water');
  const care = rows.filter((r) => r !== foodRow && r !== waterRow);
  const shown = all || care.length <= FIRST_ROWS + 1 ? care : care.slice(0, FIRST_ROWS);
  const walks = state.logs.filter((l) => l.walk && isForPet(l, pet.id));
  const walksToday = walks.filter((l) => l.date === today).sort((a, b) => a.completedAt - b.completedAt);
  const lastWalk = lastOf(walks, () => true);
  const left = pack && Math.max(0, pack.amount - (busy(food.task?.id) ? pack.portion! : 0));

  function feed() {
    setSay(null);
    if (food.task && foodRow) p.onQuick(foodRow, food.slot);
    else if (foodRow) p.onTask(foodRow.task.id);
  }
  function askBowl() {
    if (busy(food.task?.id)) return;
    if (food.conflict && foodRow) return p.onTask(foodRow.task.id);
    if (!food.full || !food.last) return setSay({ text: feedHint });
    const who = p.actorName(food.last);
    setBeg((n) => n + 1);
    setSay({
      again: true,
      text:
        who && food.last.date === today
          ? t((['pets.beg.a', 'pets.beg.b', 'pets.beg.c'] as const)[beg % 3], {
              pet: pet.name,
              who,
              time: fmtTime(new Date(food.last.completedAt)),
            })
          : t('pets.beg.plain', { pet: pet.name, when: whenDone(food.last, now) }),
    });
  }
  function pourWater() {
    if (busy(water.task?.id)) return;
    if (!water.full && water.task && waterRow) p.onQuick(waterRow, water.slot);
    else if (waterRow) p.onTask(waterRow.task.id);
  }
  function clean() {
    const row = dirt && rows.find((r) => r.task === dirt.task);
    if (!row || busy(row.task.id)) return;
    const last = lastOf(state.logs, (l) => l.taskId === row.task.id);
    if (last?.date === today) setSay({ text: t('pets.place.spotless', { when: whenDone(last, now) }) });
    else p.onQuick(row);
  }

  function status(kind: 'feed' | 'water', bowl: PetBowl, full: boolean, row?: PetRow) {
    if (!row) return null;
    return (
      <button type="button" className={`pet-status ${full ? 'on' : ''}`} onClick={() => p.onTask(row.task.id)}>
        <strong>
          {bowl.conflict
            ? t('pets.checkHistory')
            : t(kind === 'feed' && !full && tank ? 'pets.place.tankEmpty' : `pets.place.${kind}${full ? 'Full' : 'Empty'}`)}
        </strong>
        <span>{bowl.last ? by(bowl.last) : t('pets.place.never')}</span>
      </button>
    );
  }

  const together = joinPetNames(petMates(pet).map((m) => m.name));
  const names = together !== pet.name && together;
  return (
    <section className="pet-place" aria-label={pet.name}>
      <div className="pet-stage">
        <button type="button" className="pet-name" onClick={p.onRecord}>
          <h3>{pet.name}</h3>
          {names && <small>{names}</small>}
          <span>{t('pets.record')} ›</span>
        </button>
        <PetScene
          petId={pet.id}
          species={pet.species}
          coats={homeCoats(pet)}
          food={food.tracked ? { full: foodFull } : undefined}
          water={water.tracked ? { full: waterFull } : undefined}
          dirt={dirt && (busy(dirt.task.id) ? 0 : dirt.level)}
          level={pack && left !== undefined ? left / pack.pack : undefined}
          sackText={left === undefined ? undefined : grams(left)}
          beg={beg}
          treat={treat}
          life={p.life}
          labels={{
            sack: t('pets.place.feedAria', { pet: pet.name }),
            bowl: t('pets.place.bowlAria', { pet: pet.name }),
            water: t('pets.place.waterAria', { pet: pet.name }),
            clean: dirt?.task.title ?? '',
          }}
          onFeed={feed}
          onBowl={askBowl}
          onWater={pourWater}
          onClean={clean}
        />
        {asking ? (
          <div className="pet-who" role="group" aria-label={t('pets.place.who')}>
            <strong>{t('pets.place.who')}</strong>
            <PersonPicker mode="single" members={p.people} label={t('pets.place.who')} value={null} onChange={(id) => id && p.onWho(id)} />
            <div className="pet-who-more">
              <button type="button" className="btn" onClick={p.onSitter}>
                {t('pets.sitter')}
              </button>
              <button type="button" className="btn" onClick={p.onCancel}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {food.tracked || water.tracked ? (
              <div className="pet-states">
                {status('feed', food, foodFull, foodRow)}
                {status('water', water, waterFull, waterRow)}
              </div>
            ) : (
              <button type="button" className="btn" onClick={() => p.onAddTask('feed')}>
                {t('pets.place.setupFeed')}
              </button>
            )}
            <p className="pet-say" aria-live="polite">
              {say?.text ?? (food.tracked && !foodFull && food.task ? feedHint : '')}
              {say?.again && foodRow && (
                <button type="button" onClick={() => p.onTask(foodRow.task.id)}>
                  {t('pets.place.again')}
                </button>
              )}
            </p>
          </>
        )}
      </div>

      <div className="pet-side">
        {pet.walks && (
          <div className="pet-walk">
            <button type="button" className="btn" disabled={busy(`walk:${pet.id}`)} onClick={p.onWalk}>
              <Paw /> {t('pets.walk')}
            </button>
            {walksToday.length ? (
              <ol aria-label={t('pets.place.walksToday', { n: walksToday.length })}>
                {walksToday.slice(-5).map((l) => (
                  <li key={l.id} title={p.actorName(l)}>
                    <Paw />
                    {fmtTime(new Date(l.completedAt))}
                  </li>
                ))}
              </ol>
            ) : (
              <span className="muted">{lastWalk ? t('pets.place.last', { when: by(lastWalk) }) : t('pets.place.walkNone')}</span>
            )}
          </div>
        )}

        {shown.length > 0 && (
          <ul className="pet-care">
            {shown.map((row) => {
              const last = lastOf(state.logs, (l) => l.taskId === row.task.id);
              const doneToday = last?.date === today && row.days > 0;
              const owner = row.ownerId ? p.memberById.get(row.ownerId) : undefined;
              return (
                <li key={row.task.id} className={p.isCompleting(row.task.id) ? 'hw-completing' : ''}>
                  <button type="button" className="pet-care-main" onClick={() => p.onTask(row.task.id)}>
                    <strong>{row.task.title}</strong>
                    {row.names !== pet.name && <span className="pet-who-name">{row.names}</span>}
                    {last && <span className="muted">{t('pets.place.last', { when: by(last) })}</span>}
                  </button>
                  {owner && <Avatar member={owner} size={24} ring={false} />}
                  <span className={`pet-due ${row.days < 0 ? 'late' : row.days === 0 ? 'now' : ''}`}>
                    {formatPetCountdown(row.days)}
                    {row.task.time && row.days >= 0 && `, ${row.task.time}`}
                  </span>
                  {(row.days <= 0 || petTaskKind(row.task) === 'clean') && !doneToday && (
                    <button
                      type="button"
                      className="pet-check"
                      aria-label={`${t('pets.doneBtn')}: ${row.task.title}`}
                      disabled={busy(row.task.id)}
                      onClick={() => p.onDone(row)}
                    >
                      ✓
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {care.length > shown.length && (
          <button type="button" className="pet-more" onClick={() => setAll(true)}>
            {t('pets.place.more', { n: care.length - shown.length })}
          </button>
        )}

        <div className="pet-shelf">
          {supplies.map((x) => {
            const low = petSupplyLow(state, x);
            const days = petFoodDays(state, pet.id, x);
            return (
              <div key={x.id} className={`pet-supply ${low ? 'low' : ''}`}>
                {x.kind === 'count' ? (
                  <>
                    <button
                      type="button"
                      className="pet-supply-main"
                      aria-label={`${t('pets.supply.use', { name: x.name })} · ${t('pets.supply.left', { amount: x.amount })}`}
                      onClick={() => p.onUse(x) && setTreat((n) => n + 1)}
                    >
                      <strong>{x.name}</strong>
                      <span className="pet-pips" aria-hidden>
                        {x.amount > 8
                          ? t('pets.supply.left', { amount: x.amount })
                          : Array.from({ length: x.amount }, (_, i) => <i key={i} />)}
                        {!x.amount && t('pets.supply.empty')}
                      </span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`${t('common.edit')}: ${x.name}`} onClick={() => p.onSupply(x)}>
                      ✎
                    </button>
                  </>
                ) : (
                  <button type="button" className="pet-supply-main" onClick={() => p.onSupply(x)}>
                    <strong>{x.name}</strong>
                    <span>
                      {!x.amount
                        ? t('pets.supply.empty')
                        : days === undefined
                          ? t('pets.supply.left', { amount: grams(x.amount) })
                          : t('pets.supply.lasts', { n: days })}
                    </span>
                  </button>
                )}
                {low &&
                  (p.onList(x) ? (
                    <span className="pet-supply-note">{t('pets.supply.onList')}</span>
                  ) : p.shopping ? (
                    <button type="button" className="pet-supply-buy" onClick={() => p.onBuy(x)}>
                      {t('pets.supply.toList')}
                    </button>
                  ) : null)}
              </div>
            );
          })}
          <button type="button" className="pet-more" onClick={() => p.onSupply()}>
            {t('pets.supply.add')}
          </button>
        </div>
      </div>
    </section>
  );
}
