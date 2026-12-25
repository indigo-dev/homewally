import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon, type IconName } from '../../src/components/Icon';
import { Modal, useModalClose } from '../../src/components/Modal';
import { OverlayToast } from '../../src/components/OverlayToast';
import { setLanguage, t, useLanguage } from '../../src/i18n';
import mark from '../../src/assets/homewally-logo.svg';
import './layout.css';
import {
  allowed,
  effective,
  ids,
  initialId,
  matches,
  newRow,
  specs,
  time,
  title,
  type Id,
  type Selection,
  type Row,
  phrase as p,
} from './model';
import { Face, ModeIcon } from './art';
import { groups, lists, tabs } from './examples';
import { Empty, Focus, Gallery, Lines, List, RecordView, Week } from './patterns';

type Jump = (id: Id) => void;
type Panel = { label: string; body: ReactNode };
const featured: Id[] = ['pinboard', 'shopping', 'meals', 'timetable', 'health', 'birthdays', 'weather', 'timer'];
const order = [...featured, ...ids.filter((id) => !featured.includes(id) && id !== 'apps')];

function Tool({
  icon,
  label,
  action,
  active,
  children,
}: {
  icon?: IconName;
  label: string;
  action: () => void;
  active?: boolean;
  children?: ReactNode;
}) {
  return (
    <button className="tool" title={label} aria-label={label} aria-current={active ? 'page' : undefined} onClick={action}>
      {icon ? <Icon name={icon} /> : children}
    </button>
  );
}
function Sheet({ label, body, close }: { close: () => void } & Panel) {
  return (
    <Modal onClose={close} label={label}>
      <div className="sheet">
        <SheetHeader label={label} />
        {body}
      </div>
    </Modal>
  );
}
function SheetHeader({ label }: { label: string }) {
  const close = useModalClose(() => {});
  return (
    <div className="heading">
      <h2>{label}</h2>
      <Tool icon="wappClose" label={t('common.close')} action={close} />
    </div>
  );
}
function Picker({ id, jump }: { id: Id; jump: Jump }) {
  return (
    <div className="catalog">
      {groups().map(([category, entries]) => (
        <section key={category}>
          <h3>{category}</h3>
          <div className="choices">
            {entries.map((key) => (
              <button key={key} aria-current={key === id ? 'page' : undefined} onClick={() => jump(key)}>
                <Icon name={key} />
                {title(key)}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function PersonChoice({
  selected,
  select,
  id,
  editor = false,
}: {
  selected: Selection;
  select: (s: Selection) => void;
  id: Id;
  editor?: boolean;
}) {
  const list = allowed(id);
  const label = p('Person auswählen', 'Choose a person');
  return (
    <div className={'people' + (editor ? ' editor' : '')} role="group" aria-label={label}>
      <button aria-pressed={selected === 'all'} onClick={() => select('all')}>
        <Icon name="family" />
        {t('common.all')}
      </button>
      {list.map((person) => (
        <button key={person} aria-pressed={selected === person} aria-label={person} onClick={() => select(person)}>
          <Face who={person} label size={32} />
        </button>
      ))}
    </div>
  );
}
function Editor({ id, label, selected, save }: { id: Id; label: string; selected: Selection; save: (r: Row) => void }) {
  const [who, assign] = useState(selected);
  const [value, setValue] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const row = newRow(value, who);
        if (row) save(row);
      }}
    >
      <label>
        {label}
        <input required maxLength={120} value={value} onChange={(event) => setValue(event.currentTarget.value)} />
      </label>
      {!!allowed(id).length && <PersonChoice selected={who} select={assign} id={id} editor />}
      <button className="primary" disabled={!value.trim()}>
        {t('common.save')}
      </button>
    </form>
  );
}

function Dashboard({ jump }: { jump: Jump }) {
  return (
    <div className="widgets">
      {(['weather', 'meals', 'timetable', 'waste'] as const).map((id, i) => (
        <button className="card" key={id} onClick={() => jump(id)}>
          <span className="caption">
            <Icon name={id} />
            {title(id)}
          </span>
          <h2>{['22°', 'Pizza', p('Musik', 'Music'), p('Papiertonne', 'Paper bin')][i]}</h2>
          <span>{['Hamburg', time(18), time(8), t('common.tomorrow')][i]}</span>
        </button>
      ))}
    </div>
  );
}

function Studio() {
  const language = useLanguage();
  const [id, setId] = useState(initialId(location.hash));
  const [dark, setDark] = useState(window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [global, choose] = useState<Selection>('all');
  const [profile, openProfile] = useState<Selection>('all');
  const [tab, setTab] = useState(0);
  const [panel, setPanel] = useState<Panel>();
  const [empty, setEmpty] = useState(false);
  const [toast, notify] = useState<{ message: string; undo?: () => void }>();
  const [changes, change] = useState<Record<string, Row[]>>({});
  const scroll = useRef<HTMLElement>(null);
  const examples = useMemo(() => tabs().map((_, i) => lists(i)), [language]);
  const [done, setDone] = useState<Set<Row>>();
  const allDone = done ?? new Set(examples[0].pinboard.rows.slice(5));
  const spec = specs[id];
  const selected = spec.scope === 'private' ? profile : effective(id, global);
  const select = spec.scope === 'private' ? openProfile : choose;
  const scenario = id === 'pinboard' ? tab : 0;
  const key = id + scenario;
  const example = matches(id, 'list') ? examples[scenario][id] : null;
  const available = allowed(id);
  const chooseLabel = p('Alle Wapps', 'All Wapps');
  function jump(next: Id) {
    setPanel(undefined);
    notify(undefined);
    setEmpty(false);
    openProfile('all');
    setTab(0);
    setId(next);
    if (location.hash !== '#' + next) location.hash = next;
  }
  useEffect(() => {
    function navigate() {
      const next = initialId(location.hash);
      if (next !== id) jump(next);
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  });
  useEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [id, tab, selected, empty]);
  useEffect(() => {
    document.querySelector<HTMLElement>('.rail [aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [id]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => notify(undefined), 4500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const inspect = (label: string, body: ReactNode) => setPanel({ label, body });
  const pick = () => inspect(chooseLabel, <Picker id={id} jump={jump} />);
  const shared = () =>
    inspect(
      p('Haushalt', 'Household'),
      <>
        <p>
          {p(
            'Diese Inhalte sind für alle gleich. Die Auswahl gilt für Wapps mit persönlichen Einträgen.',
            'These entries are shared. Your choice applies to Wapps with personal entries.',
          )}
        </p>
        <PersonChoice
          id="pinboard"
          editor
          selected={global}
          select={(s) => {
            choose(s);
            setPanel(undefined);
          }}
        />
      </>,
    );
  const dashboard = () => inspect(t('nav.dashboard'), <Dashboard jump={jump} />);
  const calendar = () =>
    inspect(
      t('nav.calendar'),
      <Lines
        icon="calendar"
        illustrated
        rows={[
          { label: p('Fußballtraining', 'Football practice'), meta: time(16, 30), owner: 'Lina' },
          { label: p('Elternabend', 'Parents’ evening'), meta: time(19), owner: 'Mia' },
        ]}
      />,
    );
  const modeButton = (
    <Tool label={dark ? p('Hellmodus', 'Light mode') : p('Dunkelmodus', 'Dark mode')} action={() => setDark(!dark)}>
      <ModeIcon dark={dark} />
    </Tool>
  );
  const settings = () =>
    inspect(
      t('common.settings') + ' · ' + title(id),
      <>
        <h3>{p('Layoutvorschau', 'Layout preview')}</h3>
        <p>{p('Fiktive Beispiele. Änderungen gelten bis zum Neuladen.', 'Sample data. Changes last until you reload.')}</p>
        <div className="switches">
          <button
            onClick={() => {
              setDark(!dark);
              setPanel(undefined);
            }}
          >
            <ModeIcon dark={dark} />
            {dark ? p('Hellmodus', 'Light mode') : p('Dunkelmodus', 'Dark mode')}
          </button>
          <button
            onClick={() => {
              setLanguage(language === 'de' ? 'en' : 'de');
              setDone(undefined);
              notify(undefined);
              setPanel(undefined);
            }}
          >
            <Icon name="voice" />
            {language === 'de' ? 'English' : 'Deutsch'}
          </button>
          <button
            onClick={() => {
              setEmpty(!empty);
              setPanel(undefined);
            }}
          >
            <Icon name="view" />
            {empty ? p('Beispiele einblenden', 'Show examples') : p('Leerzustand zeigen', 'Show empty state')}
          </button>
        </div>
        <h3>{p('Personen', 'People')}</h3>
        {available.length ? (
          <div className="faces">
            {available.map((person) => (
              <Face key={person} who={person} label />
            ))}
          </div>
        ) : (
          <p>{p('Gilt für den gesamten Haushalt.', 'Shared by the whole household.')}</p>
        )}
        <h3>{p('Aufbau', 'Layout')}</h3>
        <p>
          {
            {
              list: p('Liste mit Fortschritt und Ausblick', 'List with progress and outlook'),
              week: p('Wochenplan mit Tagesdetails', 'Week with daily details'),
              focus: p('Ein Hauptwert mit Verlauf oder Ausblick', 'One key value with history or forecast'),
              record: p('Akte mit getrennten Bereichen', 'Record with sections'),
              gallery: p('Galerie mit gleichwertigen Einträgen', 'Gallery of equal items'),
            }[spec.layout]
          }
        </p>
      </>,
    );
  const add = () =>
    example &&
    inspect(
      example.action,
      <Editor
        id={id}
        label={example.action}
        selected={selected}
        save={(row) => {
          change({ ...changes, [key]: [row, ...(changes[key] ?? [])] });
          if (row.owner && selected !== 'all') select(row.owner);
          setPanel(undefined);
          setEmpty(false);
          notify({ message: p('Gespeichert', 'Saved') });
        }}
      />,
    );
  function toggle(r: Row) {
    const wasDone = allDone.has(r);
    const next = new Set(allDone);
    if (wasDone) next.delete(r);
    else next.add(r);
    setDone(next);
    notify({
      message: wasDone ? p('Wieder offen', 'Reopened') : p('Erledigt', 'Completed'),
      undo: () => {
        setDone(done);
        notify(undefined);
      },
    });
  }
  const props = { selected, inspect };
  const primary = example && (
    <button className="primary" aria-label={example.action} onClick={add}>
      <Icon name="wappPlus" />
      <span>{example.action}</span>
    </button>
  );
  function content() {
    if (empty)
      return (
        <article>
          <Empty
            icon={id}
            hint={
              example
                ? p('Über das Plus kannst du etwas ergänzen.', 'Use the plus button to add an item.')
                : p('Beispiele sind in den Einstellungen ausgeblendet.', 'Examples are hidden in settings.')
            }
          />
        </article>
      );
    if (example && matches(id, 'list'))
      return (
        <List
          key={key}
          id={id}
          example={{ ...example, rows: [...(changes[key] ?? []), ...example.rows] }}
          selected={selected}
          done={allDone}
          toggle={toggle}
        />
      );
    if (matches(id, 'record')) return <RecordView id={id} {...props} />;
    if (matches(id, 'week')) return <Week id={id} {...props} />;
    if (matches(id, 'gallery')) return <Gallery id={id} {...props} />;
    if (matches(id, 'focus')) return <Focus id={id} selected={selected} />;
  }
  return (
    <div className="studio">
      <nav aria-label="HomeWally">
        <button className="mark" onClick={pick} title={chooseLabel}>
          <img src={mark} alt="HomeWally" />
        </button>
        <div className="core">
          <Tool label={t('nav.dashboard')} icon="dashboard" action={dashboard} />
          <Tool label={t('nav.calendar')} icon="calendar" action={calendar} />
          <Tool label={title('apps')} icon="apps" action={() => jump('apps')} active={id === 'apps'} />
        </div>
        <div className="rail">
          {order.map((entry) => (
            <Tool key={entry} icon={entry} label={title(entry)} action={() => jump(entry)} active={id === entry} />
          ))}
        </div>
        <Tool label={chooseLabel} icon="miniApps" action={pick} />
        {modeButton}
      </nav>
      <main>
        <header>
          <div className="top">
            <h1>
              <button onClick={pick} aria-label={title(id) + ' · ' + chooseLabel}>
                {title(id)} <Icon name="wappDown" />
              </button>
            </h1>
            {available.length ? (
              <PersonChoice id={id} selected={selected} select={select} />
            ) : (
              <button className="shared" aria-label={p('Haushalt', 'Household')} onClick={shared}>
                <Icon name="family" />
                <span>{p('Haushalt', 'Household')}</span>
              </button>
            )}
            {id !== 'pinboard' && primary}
            <Tool icon="gear" label={t('common.settings')} action={settings} />
          </div>
          {(id === 'pinboard' || id === 'apps') && (
            <div className="bar">
              {id === 'pinboard' ? (
                <div className="segment" role="group" aria-label={p('Ansichten', 'Views')}>
                  {tabs().map((name, i) => (
                    <button key={i} aria-pressed={i === tab} onClick={() => setTab(i)}>
                      {name}
                    </button>
                  ))}
                </div>
              ) : (
                <span>{id === 'apps' ? p('Launcher · Android-Vorschau', 'Launcher · Android preview') : null}</span>
              )}
              {primary}
            </div>
          )}
        </header>
        <section ref={scroll} className="canvas" aria-label={title(id)}>
          <div className="page" key={key + selected + empty}>
            {content()}
          </div>
        </section>
      </main>
      {panel && <Sheet {...panel} close={() => setPanel(undefined)} />}
      {toast && (
        <OverlayToast action={toast.undo && <button onClick={toast.undo}>{t('common.undo')}</button>}>{toast.message}</OverlayToast>
      )}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Studio />);
