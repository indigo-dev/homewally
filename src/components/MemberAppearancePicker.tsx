import { useRef, useState } from 'react';
import { t } from '../i18n';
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
import { PALETTE, paletteColors, stylePalette } from '../lib/colors';
import { EMOJIS, imageFileToAvatar } from '../lib/config';
import { useStore } from '../store';
import type { Avatar as AvatarValue } from '../types';

export function MemberColorPicker({
  value,
  resolvedColor,
  onChange,
}: {
  /** Stored raw colour (may be from PALETTE or custom hex). */
  value: string;
  /** Colour painted in the active UI style palette. */
  resolvedColor: string;
  onChange: (color: string) => void;
}) {
  const { settings } = useStore();
  const shown = paletteColors(stylePalette(settings.style));

  return (
    <div className="field">
      <span>{t('common.color')}</span>
      <div className="swatches">
        {PALETTE.map((c, i) => (
          <button
            key={c}
            type="button"
            className={`swatch ${value === c ? 'on' : ''}`}
            style={{ background: shown[i] }}
            onClick={() => onChange(c)}
            aria-label={t('settings.family.colorN', { n: i + 1 })}
          />
        ))}
        <label
          className={`swatch custom ${PALETTE.includes(value) ? '' : 'on'}`}
          style={{ background: PALETTE.includes(value) ? undefined : resolvedColor }}
          title={t('common.ownColor')}
        >
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />+
        </label>
      </div>
      {stylePalette(settings.style) !== 'vivid' && !PALETTE.includes(value) && (
        <p className="hint muted">{t('settings.family.paletteHint')}</p>
      )}
    </div>
  );
}

function initialPackOf(avatar: AvatarValue): AvatarPackId {
  if (avatar.type === 'svg') return avatar.pack;
  if (avatar.type === 'emoji') {
    const base = stripSkinTone(avatar.value);
    if (EMOJI_AVATAR_PACKS.animals.includes(base)) return 'animals';
    if (EMOJI_AVATAR_PACKS.hobbies.includes(base)) return 'hobbies';
    return 'people';
  }
  return 'illustrated';
}

export function AvatarPicker({
  value,
  color,
  onChange,
}: {
  value: AvatarValue;
  /** Painted member colour for SVG avatar previews. */
  color: string;
  onChange: (avatar: AvatarValue) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [skinTone, setSkinTone] = useState<string>(() => (value.type === 'emoji' ? extractSkinTone(value.value) : ''));
  const [pack, setPack] = useState<AvatarPackId>(() => initialPackOf(value));

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const dataUrl = await imageFileToAvatar(f);
      onChange({ type: 'image', dataUrl });
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="field">
      <span>{t('settings.family.avatar')}</span>
      <div className="segmented small">
        <button type="button" className={value.type === 'initials' ? 'active' : ''} onClick={() => onChange({ type: 'initials' })}>
          {t('settings.family.initials')}
        </button>
        <button
          type="button"
          className={value.type === 'emoji' || value.type === 'svg' ? 'active' : ''}
          onClick={() => {
            if (value.type === 'emoji' || value.type === 'svg') return;
            onChange({ type: 'svg', pack: 'illustrated', id: ILLUSTRATED_AVATARS[0].id });
            setPack('illustrated');
          }}
        >
          {t('settings.family.symbolsAndPacks')}
        </button>
        <button type="button" className={value.type === 'image' ? 'active' : ''} onClick={() => fileRef.current?.click()}>
          {t('settings.family.photo')}
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
      {(value.type === 'emoji' || value.type === 'svg') && (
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
                const active = value.type === 'svg' && value.pack === pack && value.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`avatar-svg-btn ${active ? 'on' : ''}`}
                    onClick={() => onChange({ type: 'svg', pack, id: item.id })}
                  >
                    <span className="avatar-svg-preview" style={{ background: color }}>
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
                        if (value.type === 'emoji' && EMOJI_AVATAR_PACKS.people.includes(stripSkinTone(value.value))) {
                          onChange({ type: 'emoji', value: applySkinTone(value.value, st.mod) });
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
                      className={value.type === 'emoji' && value.value === em ? 'on' : ''}
                      onClick={() => onChange({ type: 'emoji', value: em })}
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
  );
}
