import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../../src/components/Icon';
import { t } from '../../src/i18n';
import { Face, Landscape, Picture, TileArt } from './art';
import { day, time, type Id, type Row, type Selection, phrase as p, progress, rowsFor } from './model';
import { highlights, lists, tiles, week } from './examples';

type Inspect = (label: string, body: ReactNode) => void;
type Props = { selected: Selection; inspect: Inspect };

export function Empty({ icon, heading, hint }: { icon: IconName; heading?: string; hint?: string }) {
  return (
    <div className="empty">
      <span className="emblem">
        <Icon name={icon} />
      </span>
      <h2>{heading ?? p('Noch keine Einträge', 'No entries yet')}</h2>
      {hint && <p>{hint}</p>}
    </div>
  );
}
export function Lines({ rows, icon, illustrated = false }: { rows: Row[]; icon: IconName; illustrated?: boolean }) {
  if (!rows.length) return <Empty icon={icon} />;
  return (
    <ul>
      {rows.map((r, i) => (
        <li className="line" key={i}>
          {(r.picture || illustrated) && <Picture code={r.picture} icon={icon} />}
          <div className="description">
            <strong>{r.label}</strong>
            {r.meta && <small>{r.meta}</small>}
          </div>
          {r.owner && <Face who={r.owner} />}
        </li>
      ))}
    </ul>
  );
}

type ListId = keyof ReturnType<typeof lists>;
export function List({
  id,
  example,
  selected,
  done,
  toggle,
}: {
  id: ListId;
  example: ReturnType<typeof lists>[ListId];
  selected: Selection;
  done: Set<Row>;
  toggle: (r: Row) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = rowsFor(example.rows, selected);
  const next = rowsFor(example.next, selected);
  const { count, total, percent } = progress(rows, done);
  const finished = p('Erledigt', 'Completed');
  const group = (checked: boolean) => (
    <ul>
      {rows.map(
        (r, i) =>
          done.has(r) === checked && (
            <li key={i}>
              <button className="task line" role="checkbox" aria-checked={checked} onClick={() => toggle(r)}>
                <span className="check">{checked && <Icon name="wappCheck" />}</span>
                <Picture code={r.picture} icon={id} />
                <div className="description">
                  <strong>{r.label}</strong>
                  {r.meta && <small>{r.meta}</small>}
                </div>
                {r.owner && <Face who={r.owner} label />}
              </button>
            </li>
          ),
      )}
    </ul>
  );
  return (
    <div className="split">
      <article>
        <div className="heading">
          <h2>{example.heading}</h2>
          {example.heading === t('common.today') && <span>{day(0)}</span>}
        </div>
        {total === 0 ? (
          <Empty icon={id} hint={p('Über das Plus kannst du etwas ergänzen.', 'Use the plus button to add an item.')} />
        ) : (
          <>
            {total === count ? <Empty icon="wappCheck" heading={p('Alles erledigt', 'All done')} /> : group(false)}
            {count > 0 && (
              <>
                <button className="disclose" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                  <Icon name={expanded ? 'wappUp' : 'wappDown'} />
                  {finished} ({count})
                </button>
                {expanded && group(true)}
              </>
            )}
          </>
        )}
      </article>
      <aside>
        {!!total && (
          <article className="scene">
            <Landscape />
            <div className="caption">{id === 'pinboard' ? p('Tagesfortschritt', 'Daily progress') : p('Fortschritt', 'Progress')}</div>
            <div className="metric">
              {count} <span>{p('von', 'of')}</span> {total}
            </div>
            <progress value={percent} max={100} aria-label={finished} />
          </article>
        )}
        <article>
          <h2>{example.side}</h2>
          <Lines rows={next} icon={id} illustrated={id === 'reminders' || id === 'prepping'} />
        </article>
      </aside>
    </div>
  );
}

export function Week({ id, selected, inspect }: { id: Id } & Props) {
  const [active, setActive] = useState(2);
  const plan = week(id);
  const days = plan.map((rows) => rowsFor(rows, selected));
  const school = id === 'timetable';
  const subtitle = school ? p('Stundenplan', 'Timetable') : id === 'meals' ? p('Abendessen', 'Dinner') : p('Wochenplan', 'Weekly plan');
  const extra: { label: string; icon: IconName; rows: Row[] } =
    id === 'meals'
      ? {
          label: p('Zutaten für heute', 'Ingredients for today'),
          icon: 'shopping',
          rows: [
            { label: p('Tomaten', 'Tomatoes'), meta: '300 g', picture: '1f345' },
            { label: 'Mozzarella', meta: '200 g', picture: '1f9c0' },
          ],
        }
      : id === 'cleaning'
        ? {
            label: p('Nächste Rotation', 'Next rotation'),
            icon: 'cleaning',
            rows: rowsFor(
              plan.map((rows, i) => ({ ...rows[0], owner: plan[(i + 1) % 7][0].owner, meta: day(i + 5) })),
              selected,
            ).slice(0, 2),
          }
        : id === 'study'
          ? {
              label: p('Abgaben', 'Deadlines'),
              icon: 'study',
              rows: [{ label: p('Entwurfsmappe', 'Design portfolio'), meta: day(9), owner: 'Ben' }],
            }
          : {
              label: p('Nächste Arbeiten', 'Upcoming tests'),
              icon: 'timetable',
              rows: [
                { label: p('Englisch', 'English'), meta: day(2), owner: 'Lina' },
                { label: p('Mathe', 'Maths'), meta: day(5), owner: 'Finn' },
              ],
            };
  return (
    <div className="week">
      <article>
        <div className="heading">
          <h2>{subtitle}</h2>
          <span>
            {day(-2, { day: 'numeric' })} – {day(4, { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
        <div className="days">
          {days.map((rows, i) => (
            <button
              key={i}
              className="day"
              aria-current={i === 2 ? 'date' : undefined}
              aria-pressed={i === active}
              onClick={() => {
                setActive(i);
                if (window.matchMedia('(min-width:1180px)').matches) inspect(day(i - 2), <Lines rows={rows} icon={id} illustrated />);
              }}
            >
              <strong>
                {day(i - 2, { weekday: 'short' })} <b>{day(i - 2, { day: 'numeric' })}</b>
              </strong>
              <div className="slots">
                {rows.length ? (
                  rows.map((r, j) => (
                    <div className="slot" key={j}>
                      {r.picture && <Picture code={r.picture} icon={id} />}
                      <span>{r.meta}</span>
                      <strong>{r.label}</strong>
                      {r.owner && <Face who={r.owner} size={26} />}
                    </div>
                  ))
                ) : (
                  <span className="free">{p('Frei', 'Free')}</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </article>
      <div className="split">
        <article aria-live="polite">
          <h2>{active === 2 ? p('Heute im Blick', 'Today at a glance') : day(active - 2)}</h2>
          <Lines icon={id} rows={days[active]} illustrated />
        </article>
        <article>
          <h2>{extra.label}</h2>
          <Lines icon={extra.icon} rows={rowsFor(extra.rows, selected)} illustrated />
        </article>
      </div>
    </div>
  );
}

export function RecordView({ id, selected, inspect }: { id: Id } & Props) {
  const pet = id === 'pets';
  if (!pet && selected === 'all')
    return (
      <article className="profiles">
        <Empty
          icon={id}
          heading={p('Profil öffnen', 'Open profile')}
          hint={p('Wähle oben eine Person aus, um die persönlichen Angaben zu sehen.', 'Choose a person above to see personal details.')}
        />
      </article>
    );
  const records: [IconName, string, string, string][] = pet
    ? [
        [
          'pets',
          p('Steckbrief', 'Profile'),
          p('Hund · 5 Jahre', 'Dog · 5 years'),
          p('Labrador · Chip hinterlegt', 'Labrador · Chip on file'),
        ],
        [
          'health',
          p('Tierarzt', 'Vet'),
          p('Praxis am Stadtpark', 'Park Veterinary Clinic'),
          p('Impfpass im Ordner', 'Vaccination record on file'),
        ],
        ['prepping', p('Versicherung', 'Insurance'), p('Haftpflicht', 'Liability'), p('Vertragsbeginn 2022', 'Since 2022')],
      ]
    : id === 'cycle'
      ? [
          ['calendar', p('Kalender', 'Calendar'), p('Letzter Eintrag', 'Last entry'), day(-1)],
          [
            'cycle',
            p('Prognose', 'Forecast'),
            p('Noch keine Prognose', 'No forecast yet'),
            p('Weitere Einträge erforderlich', 'More entries needed'),
          ],
        ]
      : [
          [
            'health',
            p('Stammdaten', 'Basic details'),
            p('Blutgruppe & Allergien', 'Blood group & allergies'),
            p('Blutgruppe nicht erfasst', 'Blood group not recorded'),
          ],
          [
            'prepping',
            p('Impfpass', 'Vaccinations'),
            p('Dokumente & Gültigkeit', 'Documents & validity'),
            p('Impfpass hinterlegt', 'Record on file'),
          ],
          ['meds', p('Erkrankungen', 'Conditions'), p('Chronische Erkrankungen', 'Chronic conditions'), p('Keine Einträge', 'No entries')],
          ['calendar', p('Vorsorge', 'Check-ups'), p('Untersuchungen', 'Examinations'), p('Zahnarzt', 'Dentist') + ' · ' + day(5)],
        ];
  return (
    <div className="split">
      <article>
        <h2>
          {pet ? (
            <>
              <Picture code="1f436" icon={id} />
              Bruno
            </>
          ) : (
            selected !== 'all' && <Face who={selected} size={50} label />
          )}
        </h2>
        {records.map(([icon, name, meta, value]) => (
          <button
            className="line"
            key={icon}
            onClick={() =>
              inspect(
                name,
                <Lines icon={icon} rows={[{ label: value, meta, owner: selected !== 'all' ? selected : undefined }]} illustrated />,
              )
            }
          >
            <Picture icon={icon} />
            <div className="description">
              <strong>{name}</strong>
              <small>{meta}</small>
            </div>
            <Icon name="forward" />
          </button>
        ))}
      </article>
      <article>
        <h2>{pet ? p('Pflege', 'Care') : id === 'cycle' ? p('Diskretion', 'Privacy') : p('Arzttermine', 'Appointments')}</h2>
        {id === 'cycle' ? (
          <p>{p('Beim Verlassen wird das Profil wieder geschlossen.', 'Leaving this page closes the profile.')}</p>
        ) : (
          <Lines
            icon="calendar"
            illustrated
            rows={
              pet
                ? [
                    { label: p('Fell bürsten', 'Brush coat'), meta: time(17), owner: 'Lina' },
                    { label: p('Krallen prüfen', 'Check nails'), meta: day(4), owner: 'Ben' },
                  ]
                : [
                    { label: p('Zahnarzt', 'Dentist'), meta: day(5) + ' · ' + time(10, 30) },
                    { label: p('Augenarzt', 'Eye clinic'), meta: day(20) + ' · ' + time(15) },
                  ]
            }
          />
        )}
      </article>
    </div>
  );
}

type FocusId = keyof ReturnType<typeof highlights>;
export function Focus({ id, selected }: { id: FocusId; selected: Selection }) {
  const example = highlights()[id];
  const [current, ...rest] = rowsFor(example.rows, selected);
  return (
    <div className="split">
      <aside>
        {current ? (
          <article className={'feature ' + (id === 'frame' ? 'scene' : '')}>
            {id === 'frame' ? <Landscape /> : <Picture code={current.picture} icon={id} />}
            <div className="caption">{example.label}</div>
            {current.owner && <Face who={current.owner} size={44} label />}
            <div className="metric">{current.label}</div>
            <strong>{current.meta}</strong>
          </article>
        ) : (
          <article>
            <Empty icon={id} />
          </article>
        )}
        {rest.length > 0 && (
          <article>
            <h2>{id === 'finance' || id === 'timer' ? p('Weitere Einträge', 'Other entries') : p('Danach', 'Up next')}</h2>
            <Lines rows={rest} icon={id} illustrated />
          </article>
        )}
      </aside>
      <article>
        <h2>{example.side}</h2>
        <Lines rows={rowsFor(example.next, selected)} icon={id} illustrated />
      </article>
    </div>
  );
}

type GalleryId = keyof ReturnType<typeof tiles>;
export function Gallery({ id, selected, inspect }: { id: GalleryId } & Props) {
  return (
    <div className="gallery">
      {rowsFor(tiles()[id], selected).map((r, i) => (
        <button
          className="card tile"
          key={i}
          onClick={() =>
            inspect(
              r.label,
              <>
                <Lines rows={[r]} icon={id} illustrated />
                {id === 'games' && (
                  <Lines
                    rows={[
                      { label: p('Eigener Rekord', 'Personal best'), meta: '—', owner: selected === 'all' ? undefined : selected },
                      { label: p('Familienrekord', 'Family record'), meta: '—' },
                    ]}
                    icon="games"
                  />
                )}
                {id === 'apps' && (
                  <p>
                    {p(
                      'Layoutvorschau ohne App-Start. Nur auf Android verfügbar.',
                      'Layout preview only. Launching apps requires Android.',
                    )}
                  </p>
                )}
              </>,
            )
          }
        >
          {id === 'flatshare' ? r.owner && <Face who={r.owner} size={56} label /> : <TileArt kind={id} index={i} />}
          <h2>{r.label}</h2>
          <span>{r.meta}</span>
          {id === 'games' && selected !== 'all' && <Face who={selected} />}
        </button>
      ))}
    </div>
  );
}
