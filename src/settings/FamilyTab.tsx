import { pilotEnabled } from '../lib/familyPilot';
import { FamilyConnection } from './FamilyConnection';
import { publicDemo } from '../lib/publicDemo';
import { useRef, useState } from 'react';
import type { Member } from '../types';
import { useStore } from '../store';
import { EMOJIS, imageFileToAvatar, newMember } from '../lib/config';
import {
  AVATAR_PACK_ORDER,
  AvatarSvg,
  EMOJI_AVATAR_PACKS,
  GEOMETRIC_AVATARS,
  ILLUSTRATED_AVATARS,
  SKIN_TONES,
  applySkinTone,
  extractSkinTone,
  stripSkinTone,
  type AvatarPackId,
} from '../lib/avatarPacks';
import { loadDemo } from '../lib/demoData';
import { Avatar } from '../components/Avatar';
import { PALETTE, paletteColors, stylePalette } from '../lib/colors';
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
        {pilotEnabled && <FamilyConnection />}
        {members.map((m) => (
          <button key={m.id} className={`member-row ${m.id === selected ? 'active' : ''}`} onClick={() => setSelected(m.id)}>
            <Avatar member={m} size={36} ring={false} />
            <span className="member-row-text">
              {m.name}
              <small className="muted">{subtitle(m)}</small>
            </span>
          </button>
        ))}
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
        {current ? (
          <MemberEditor key={current.id} member={current} onGoCalendars={onGoCalendars} onDeleted={() => setSelected(null)} />
        ) : (
          <p className="muted">{t('settings.family.empty')}</p>
        )}
      </section>
    </div>
  );
}

function MemberEditor({ member, onGoCalendars, onDeleted }: { member: Member; onGoCalendars: () => void; onDeleted: () => void }) {
  const { patchMember, removeMember, moveMember, calendars, config, settings } = useStore();
  // `member` is drawn in the palette of the style; the swatches edit the stored colour
  const rawColor = config.members.find((m) => m.id === member.id)?.color ?? member.color;
  const shown = paletteColors(stylePalette(settings.style));
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [skinTone, setSkinTone] = useState<string>(() => (member.avatar.type === 'emoji' ? extractSkinTone(member.avatar.value) : ''));
  const [pack, setPack] = useState<AvatarPackId>(() => {
    if (member.avatar.type === 'svg') return member.avatar.pack;
    if (member.avatar.type === 'emoji') {
      const base = stripSkinTone(member.avatar.value);
      if (EMOJI_AVATAR_PACKS.animals.includes(base)) return 'animals';
      if (EMOJI_AVATAR_PACKS.hobbies.includes(base)) return 'hobbies';
      return 'people';
    }
    return 'illustrated';
  });
  const set = (patch: Partial<Member>) => patchMember(member.id, patch);
  const mine = calendars.filter((c) => c.memberIds.includes(member.id));

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      const dataUrl = await imageFileToAvatar(f);
      set({ avatar: { type: 'image', dataUrl } });
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="form">
      <div className="member-preview">
        <Avatar member={member} size={72} />
        <div className="row-actions">
          <button className="icon-btn" onClick={() => moveMember(member.id, -1)} aria-label={t('settings.family.up')}>
            ↑
          </button>
          <button className="icon-btn" onClick={() => moveMember(member.id, 1)} aria-label={t('settings.family.down')}>
            ↓
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (confirm(t('settings.family.confirmRemove', { name: member.name }))) {
                removeMember(member.id);
                onDeleted();
              }
            }}
          >
            {t('common.remove')}
          </button>
        </div>
      </div>

      <label className="field">
        <span>{t('common.name')}</span>
        <input value={member.name} onChange={(e) => set({ name: e.target.value })} />
      </label>

      <div className="field">
        <span>{t('common.color')}</span>
        <div className="swatches">
          {PALETTE.map((c, i) => (
            <button
              key={c}
              className={`swatch ${rawColor === c ? 'on' : ''}`}
              style={{ background: shown[i] }}
              onClick={() => set({ color: c })}
              aria-label={t('settings.family.colorN', { n: i + 1 })}
            />
          ))}
          <label
            className={`swatch custom ${PALETTE.includes(rawColor) ? '' : 'on'}`}
            style={{ background: PALETTE.includes(rawColor) ? undefined : member.color }}
            title={t('common.ownColor')}
          >
            <input type="color" value={rawColor} onChange={(e) => set({ color: e.target.value })} />+
          </label>
        </div>
        {stylePalette(settings.style) !== 'vivid' && !PALETTE.includes(rawColor) && (
          <p className="hint muted">{t('settings.family.paletteHint')}</p>
        )}
      </div>

      <div className="field">
        <span>{t('settings.family.avatar')}</span>
        <div className="segmented small">
          <button className={member.avatar.type === 'initials' ? 'active' : ''} onClick={() => set({ avatar: { type: 'initials' } })}>
            {t('settings.family.initials')}
          </button>
          <button
            className={member.avatar.type === 'emoji' || member.avatar.type === 'svg' ? 'active' : ''}
            onClick={() => {
              if (member.avatar.type === 'emoji' || member.avatar.type === 'svg') return;
              set({ avatar: { type: 'svg', pack: 'illustrated', id: ILLUSTRATED_AVATARS[0].id } });
              setPack('illustrated');
            }}
          >
            {t('settings.family.symbolsAndPacks')}
          </button>
          <button className={member.avatar.type === 'image' ? 'active' : ''} onClick={() => fileRef.current?.click()}>
            {t('settings.family.photo')}
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        {(member.avatar.type === 'emoji' || member.avatar.type === 'svg') && (
          <div className="avatar-packs-box">
            <div className="avatar-pack-tabs" role="tablist" aria-label={t('settings.family.avatarPackLabel')}>
              {AVATAR_PACK_ORDER.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={pack === p.id}
                  className={`chip small ${pack === p.id ? 'on' : ''}`}
                  onClick={() => setPack(p.id)}
                >
                  <span aria-hidden>{p.icon}</span>
                  <span>{t(`settings.family.avatarPacks.${p.id}`)}</span>
                </button>
              ))}
            </div>
            {pack === 'illustrated' || pack === 'geometric' ? (
              <div className="emoji-grid avatar-svg-grid">
                {(pack === 'illustrated' ? ILLUSTRATED_AVATARS : GEOMETRIC_AVATARS).map((item) => {
                  const active = member.avatar.type === 'svg' && member.avatar.pack === pack && member.avatar.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`avatar-svg-btn ${active ? 'on' : ''}`}
                      onClick={() => set({ avatar: { type: 'svg', pack, id: item.id } })}
                    >
                      <span className="avatar-svg-preview" style={{ background: member.color }}>
                        <AvatarSvg pack={pack} id={item.id} size={34} />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                {pack === 'people' && (
                  <div className="avatar-tone-bar" role="radiogroup" aria-label={t('settings.family.skinToneLabel')}>
                    <span className="muted small">{t('settings.family.skinToneLabel')}:</span>
                    {SKIN_TONES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        role="radio"
                        aria-checked={skinTone === st.mod}
                        className={`avatar-tone-dot ${skinTone === st.mod ? 'on' : ''}`}
                        style={{ background: st.swatch }}
                        title={t(`settings.family.skinTones.${st.id}`)}
                        aria-label={t(`settings.family.skinTones.${st.id}`)}
                        onClick={() => {
                          setSkinTone(st.mod);
                          if (member.avatar.type === 'emoji' && EMOJI_AVATAR_PACKS.people.includes(stripSkinTone(member.avatar.value))) {
                            set({ avatar: { type: 'emoji', value: applySkinTone(member.avatar.value, st.mod) } });
                          }
                        }}
                      />
                    ))}
                  </div>
                )}
                <div className="emoji-grid">
                  {(EMOJI_AVATAR_PACKS[pack] ?? EMOJIS).map((rawEm) => {
                    const em = pack === 'people' ? applySkinTone(rawEm, skinTone) : rawEm;
                    return (
                      <button
                        key={rawEm}
                        type="button"
                        className={member.avatar.type === 'emoji' && member.avatar.value === em ? 'on' : ''}
                        onClick={() => set({ avatar: { type: 'emoji', value: em } })}
                      >
                        {em}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>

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
    </div>
  );
}
