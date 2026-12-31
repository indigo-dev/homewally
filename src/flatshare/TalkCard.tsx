import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import type { FlatshareAnnouncement, FlatshareRule, FlatshareState } from '../lib/flatshare';
import { HOUR, clashOf, restOf } from '../lib/flatshareLevel';
import type { Member } from '../types';
import { AskWho, useKnownPerson } from './AskWho';
import type { Draft } from './LevelLine';
import { Replies } from './Replies';
import { clock, spanText } from './when';

const REASONS = { quiet: ['guests', 'study', 'sleep', 'call'], loud: ['party', 'friends', 'music', 'works'] } as const;

/** What the others should know about a time: somebody wants the opposite, or it runs into quiet hours. */
function Hint({
  span,
  all,
  rules,
  memberById,
}: {
  span: Draft & { id?: string };
  all: readonly FlatshareAnnouncement[];
  rules: readonly FlatshareRule[];
  memberById: ReadonlyMap<string, Member>;
}) {
  const other = clashOf(span, all);
  const rest = restOf(span, rules);
  if (!other && !rest) return null;
  const name = memberById.get(other?.authorId ?? '')?.name;
  return (
    <p className="wg-hint">
      {other
        ? t('flatshare.clash', { what: name ? `${other.text} (${name})` : other.text })
        : t('flatshare.intoRest', { title: rest!.title, time: clock(rest!.from) })}
    </p>
  );
}

/** The question after a pull: why? One tap is enough, everything else can stay as it is. */
export function DraftCard({
  draft,
  now,
  all,
  rules,
  residents,
  memberById,
  onChange,
  onSave,
  onOwnText,
  onCancel,
}: {
  draft: Draft;
  now: number;
  all: readonly FlatshareAnnouncement[];
  rules: readonly FlatshareRule[];
  residents: readonly Member[];
  memberById: ReadonlyMap<string, Member>;
  onChange: (draft: Draft) => void;
  onSave: (text: string, authorId?: string) => void;
  onOwnText: () => void;
  onCancel: () => void;
}) {
  const known = useKnownPerson(residents);
  const [text, setText] = useState<string | null>(null);
  const move = (hours: number) => onChange({ ...draft, from: draft.from + hours * HOUR, to: draft.to + hours * HOUR });
  return (
    <section className="wg-card wg-talk is-draft" aria-label={t('flatshare.newNoteTitle')}>
      <div className="wg-talk-head">
        <strong className="wg-talk-title">{text ?? t('flatshare.whyAsk')}</strong>
        <button type="button" className="icon-btn" aria-label={t('common.cancel')} onClick={onCancel}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </div>
      {text ? (
        <AskWho residents={residents} onPick={(id) => onSave(text, id)} onCancel={() => setText(null)} />
      ) : (
        <>
          <OptionGroup
            label={t('flatshare.kindLabel')}
            value={draft.level}
            options={(['quiet', 'loud'] as const).map((value) => ({ value, label: t(`flatshare.level.${value}`) }))}
            onChange={(level) => onChange({ ...draft, level })}
          />
          <div className="wg-when">
            <button
              type="button"
              className="icon-btn"
              aria-label={t('flatshare.earlier')}
              disabled={draft.from - HOUR < now - HOUR}
              onClick={() => move(-1)}
            >
              <GlyphIcon name="wappLeft" glyph="‹" />
            </button>
            <span aria-live="polite">{spanText(draft, now)}</span>
            <button type="button" className="icon-btn" aria-label={t('flatshare.later')} onClick={() => move(1)}>
              <GlyphIcon name="wappRight" glyph="›" />
            </button>
          </div>
          <Hint span={draft} all={all} rules={rules} memberById={memberById} />
          <div className="wg-reasons">
            {REASONS[draft.level].map((reason) => {
              const label = t(`flatshare.reason.${reason}`);
              return (
                <button
                  key={reason}
                  type="button"
                  className="wg-reply"
                  onClick={() => (known || !residents.length ? onSave(label, known) : setText(label))}
                >
                  {label}
                </button>
              );
            })}
            <button type="button" className="wg-reply wg-reply-own" onClick={onOwnText}>
              {t('flatshare.ownText')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** The chosen announcement with its answers, below it the others that are still to come. */
export function TalkCard({
  all,
  selected,
  state,
  now,
  residents,
  memberById,
  onSelect,
  onEdit,
}: {
  all: readonly FlatshareAnnouncement[];
  selected?: FlatshareAnnouncement;
  state: FlatshareState;
  now: number;
  residents: readonly Member[];
  memberById: ReadonlyMap<string, Member>;
  onSelect: (id: string) => void;
  onEdit: (note: FlatshareAnnouncement) => void;
}) {
  if (!selected) {
    return (
      <section className="wg-card wg-talk is-empty">
        <strong className="wg-talk-title">{t('flatshare.noTalk')}</strong>
        <span className="muted">{t('flatshare.levelHint')}</span>
      </section>
    );
  }
  const author = memberById.get(selected.authorId ?? '');
  return (
    <section className="wg-card wg-talk" aria-label={t('flatshare.talkTitle')}>
      <div className="wg-talk-head" key={selected.id}>
        {author && <Avatar member={author} size={44} ring={false} />}
        <span className="wg-talk-main">
          <strong className="wg-talk-title">{selected.text}</strong>
          <span className="muted">
            {[author?.name, t(`flatshare.level.${selected.level}`)].filter(Boolean).join(' · ')}
            <br />
            {spanText(selected, now)}
          </span>
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-haspopup="dialog"
          aria-label={`${t('common.edit')} · ${selected.text}`}
          onClick={() => onEdit(selected)}
        >
          <GlyphIcon name="edit" glyph="✎" />
        </button>
      </div>
      <Hint span={selected} all={all} rules={state.rules} memberById={memberById} />
      <Replies
        key={`r${selected.id}`}
        noteId={selected.id}
        options={selected.level === 'loud' ? ['ok', 'join', 'talk'] : ['ok', 'talk']}
        answers={state.replies[selected.id]}
        residents={residents}
        authorId={selected.authorId}
      />
      {all.length > 1 && (
        <div className="wg-coming">
          {all
            .filter((note) => note.id !== selected.id)
            .map((note) => {
              const by = memberById.get(note.authorId ?? '');
              return (
                <button key={note.id} type="button" className="wg-coming-row" onClick={() => onSelect(note.id)}>
                  {by && <Avatar member={by} size={28} ring={false} />}
                  <strong>{note.text}</strong>
                  <span className="muted">{spanText(note, now).split(' – ')[0]}</span>
                </button>
              );
            })}
        </div>
      )}
    </section>
  );
}
