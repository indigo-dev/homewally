import { publicDemo } from '../lib/publicDemo';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Member } from '../types';
import { useStore } from '../store';
import { newMember } from '../lib/config';
import { loadDemo } from '../lib/demoData';
import { Avatar } from '../components/Avatar';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AvatarPicker, MemberColorPicker } from '../components/MemberAppearancePicker';
import { t } from '../i18n';

export function FamilyTab({ onGoCalendars }: { onGoCalendars: () => void }) {
  const { members, calendars, upsertMember } = useStore();
  const [selected, setSelected] = useState<string | null>(members[0]?.id ?? null);
  const current = members.find((m) => m.id === selected) ?? null;

  const add = () => {
    const m = newMember(members);
    upsertMember(m);
    setSelected(m.id);
  };

  const subtitle = (m: Member) => {
    const n = calendars.filter((c) => c.memberIds.includes(m.id)).length;
    const parts = [n === 0 ? t('settings.family.noCalendars') : t('settings.family.calendars', { n })];
    if (m.demo) parts.push(t('settings.family.demo'));
    return parts.join(' · ');
  };

  return (
    <div className="family">
      <aside className="member-list">
        {members.length > 0 && (
          <PersonPicker
            mode="single"
            label={t('settings.tabs.family')}
            members={members}
            value={selected}
            onChange={setSelected}
            titleFor={subtitle}
          />
        )}
        <button className="btn" onClick={add}>
          {t('settings.family.addPerson')}
        </button>
        {members.length === 0 && (
          <button
            className="btn ghost"
            onClick={() => {
              const { members: demo } = loadDemo();
              setSelected(demo[0].id);
            }}
          >
            {t('settings.family.loadDemo')}
          </button>
        )}
      </aside>
      <section className="member-edit">
        {current && <p className="muted">{subtitle(current)}</p>}
        {current ? (
          <MemberEditor key={current.id} member={current} onGoCalendars={onGoCalendars} onDeleted={() => setSelected(null)} />
        ) : (
          <p className="muted">{t('settings.family.empty')}</p>
        )}
      </section>
    </div>
  );
}

function MemberNameInput({ member }: { member: Member }) {
  const { patchMember } = useStore();
  const [draft, setDraft] = useState<string | null>(null);
  // Keep the focused field independent of sync echoes, including during IME composition.
  // Only edits, not focus alone, may overwrite an incoming name.
  const pending = useRef<string | null>(null);
  const save = useCallback(() => {
    const name = pending.current?.trim();
    pending.current = null;
    if (name) patchMember(member.id, { name });
  }, [member.id, patchMember]);

  useEffect(() => {
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      // The keyed editor can unmount without a blur, e.g. via Android Back.
      save();
    };
  }, [save]);

  return (
    <input
      value={draft ?? member.name}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      onFocus={(e) => setDraft(e.currentTarget.value)}
      onChange={(e) => {
        pending.current = e.currentTarget.value;
        setDraft(e.currentTarget.value);
      }}
      onBlur={() => {
        save();
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
      }}
    />
  );
}

function MemberEditor({ member, onGoCalendars, onDeleted }: { member: Member; onGoCalendars: () => void; onDeleted: () => void }) {
  const { patchMember, removeMember, moveMember, calendars, config } = useStore();
  const [askRemove, setAskRemove] = useState(false);
  const [pickAvatar, setPickAvatar] = useState(false);
  // `member` is drawn in the palette of the style; the swatches edit the stored colour
  const rawColor = config.members.find((m) => m.id === member.id)?.color ?? member.color;
  const set = (patch: Partial<Member>) => patchMember(member.id, patch);
  const mine = calendars.filter((c) => c.memberIds.includes(member.id));

  return (
    <div className="form">
      <div className="member-preview">
        <button type="button" className="btn ghost member-avatar-btn" aria-expanded={pickAvatar} onClick={() => setPickAvatar((v) => !v)}>
          <Avatar member={member} size={72} />
          <span>{t('settings.family.changeAvatar')}</span>
        </button>
        <div className="row-actions">
          <button className="icon-btn" onClick={() => moveMember(member.id, -1)} aria-label={t('settings.family.up')}>
            ↑
          </button>
          <button className="icon-btn" onClick={() => moveMember(member.id, 1)} aria-label={t('settings.family.down')}>
            ↓
          </button>
        </div>
      </div>

      {pickAvatar && <AvatarPicker value={member.avatar} color={member.color} onChange={(avatar) => set({ avatar })} />}

      <label className="field">
        <span>{t('common.name')}</span>
        <MemberNameInput member={member} />
      </label>

      <MemberColorPicker value={rawColor} resolvedColor={member.color} onChange={(color) => set({ color })} />

      {!publicDemo && (
        <div className="field">
          <span>{t('settings.family.calendarsField')}</span>
          {mine.length === 0 ? (
            <p className="hint muted">{t('settings.family.noCalendar')}</p>
          ) : (
            <div className="chip-list">
              {mine.map((c) => (
                <span key={c.id} className="chip static">
                  {c.name}
                </span>
              ))}
            </div>
          )}
          <div>
            <button className="btn" onClick={onGoCalendars}>
              {t('settings.family.assignCalendars')}
            </button>
          </div>
        </div>
      )}
      <div className="row-actions">
        <button type="button" className="btn danger" onClick={() => setAskRemove(true)}>
          {t('settings.family.removePerson', { name: member.name })}
        </button>
      </div>
      {askRemove && (
        <ConfirmDialog
          title={t('common.remove')}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            removeMember(member.id);
            setAskRemove(false);
            onDeleted();
          }}
          onClose={() => setAskRemove(false)}
        >
          <p>{t('settings.family.confirmRemove', { name: member.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
