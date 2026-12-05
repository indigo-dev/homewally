import type { ReactNode } from 'react';

export type AvatarSvgPackId = 'illustrated' | 'geometric';
export type AvatarPackId = AvatarSvgPackId | 'people' | 'animals' | 'hobbies';

export interface SvgAvatarItem {
  id: string;
  render: () => ReactNode;
}

/** 16 crisp, modern flat-illustrated SVG avatars rendered in crisp white over the person's colour. */
export const ILLUSTRATED_AVATARS: readonly SvgAvatarItem[] = [
  {
    id: 'fox',
    render: () => (
      <>
        <path d="M5 6l5 4h4l5-4-1 9-6 5-6-5z" fill="currentColor" fillOpacity="0.92" />
        <circle cx="9.5" cy="12" r="1.1" fill="#111" fillOpacity="0.65" />
        <circle cx="14.5" cy="12" r="1.1" fill="#111" fillOpacity="0.65" />
        <path d="M11 15h2l-1 1.4z" fill="#111" fillOpacity="0.7" />
      </>
    ),
  },
  {
    id: 'cat',
    render: () => (
      <>
        <path d="M6 10L7 5l3.5 3h3L17 5l1 5a6 6 0 11-12 0z" fill="currentColor" fillOpacity="0.92" />
        <circle cx="9.5" cy="12.5" r="1.1" fill="#111" fillOpacity="0.65" />
        <circle cx="14.5" cy="12.5" r="1.1" fill="#111" fillOpacity="0.65" />
        <path d="M10.5 15.2q1.5 1.2 3 0" stroke="#111" strokeOpacity="0.65" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'bear',
    render: () => (
      <>
        <circle cx="7.5" cy="7.5" r="2.6" fill="currentColor" fillOpacity="0.9" />
        <circle cx="16.5" cy="7.5" r="2.6" fill="currentColor" fillOpacity="0.9" />
        <circle cx="12" cy="13" r="6.2" fill="currentColor" fillOpacity="0.95" />
        <circle cx="9.7" cy="12" r="1" fill="#111" fillOpacity="0.65" />
        <circle cx="14.3" cy="12" r="1" fill="#111" fillOpacity="0.65" />
        <ellipse cx="12" cy="14.7" rx="1.6" ry="1.1" fill="#111" fillOpacity="0.65" />
      </>
    ),
  },
  {
    id: 'owl',
    render: () => (
      <>
        <path d="M6 12a6 6 0 0112 0v5a3 3 0 01-3 3H9a3 3 0 01-3-3z" fill="currentColor" fillOpacity="0.9" />
        <circle cx="9.5" cy="11.5" r="2.2" fill="#111" fillOpacity="0.22" />
        <circle cx="14.5" cy="11.5" r="2.2" fill="#111" fillOpacity="0.22" />
        <circle cx="9.5" cy="11.5" r="1" fill="#111" fillOpacity="0.7" />
        <circle cx="14.5" cy="11.5" r="1" fill="#111" fillOpacity="0.7" />
        <path d="M11 14l1 1.8 1-1.8z" fill="#111" fillOpacity="0.65" />
      </>
    ),
  },
  {
    id: 'robot',
    render: () => (
      <>
        <line x1="12" y1="4" x2="12" y2="7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="12" cy="3.8" r="1.3" fill="currentColor" />
        <rect x="5.5" y="7" width="13" height="11" rx="3.2" fill="currentColor" fillOpacity="0.94" />
        <circle cx="9.5" cy="11.8" r="1.4" fill="#111" fillOpacity="0.65" />
        <circle cx="14.5" cy="11.8" r="1.4" fill="#111" fillOpacity="0.65" />
        <rect x="9" y="14.8" width="6" height="1.4" rx="0.7" fill="#111" fillOpacity="0.6" />
      </>
    ),
  },
  {
    id: 'astro',
    render: () => (
      <>
        <circle cx="12" cy="12" r="7" fill="currentColor" fillOpacity="0.92" />
        <rect x="7.5" y="8.5" width="9" height="6" rx="3" fill="#111" fillOpacity="0.55" />
        <circle cx="10.2" cy="10.6" r="1" fill="currentColor" fillOpacity="0.85" />
      </>
    ),
  },
  {
    id: 'rocket',
    render: () => (
      <>
        <path d="M12 4c3 2.5 4.2 6 4.2 9.5L12 16l-4.2-2.5C7.8 10 9 6.5 12 4z" fill="currentColor" fillOpacity="0.95" />
        <path d="M7.8 13.5L5.5 16.5l3.2-.5M16.2 13.5l2.3 3-3.2-.5" fill="currentColor" fillOpacity="0.8" />
        <circle cx="12" cy="10.2" r="1.6" fill="#111" fillOpacity="0.45" />
        <path d="M10.5 17.2l1.5 2.8 1.5-2.8z" fill="currentColor" fillOpacity="0.85" />
      </>
    ),
  },
  {
    id: 'crown',
    render: () => <path d="M4.5 16.5L6 8.5l4 3.5 2-5 2 5 4-3.5 1.5 8z" fill="currentColor" fillOpacity="0.95" />,
  },
  {
    id: 'star',
    render: () => (
      <path d="M12 4.2l2.3 4.8 5.3.7-3.9 3.7 1 5.3L12 16.1l-4.7 2.6 1-5.3-3.9-3.7 5.3-.7z" fill="currentColor" fillOpacity="0.95" />
    ),
  },
  {
    id: 'heart',
    render: () => (
      <path
        d="M12 19.2s-6.8-4.3-6.8-9.2A3.8 3.8 0 0112 7.6 3.8 3.8 0 0118.8 10c0 4.9-6.8 9.2-6.8 9.2z"
        fill="currentColor"
        fillOpacity="0.95"
      />
    ),
  },
  {
    id: 'flower',
    render: () => (
      <>
        <circle cx="12" cy="7.5" r="2.7" fill="currentColor" fillOpacity="0.88" />
        <circle cx="16.2" cy="10.5" r="2.7" fill="currentColor" fillOpacity="0.88" />
        <circle cx="14.6" cy="15.5" r="2.7" fill="currentColor" fillOpacity="0.88" />
        <circle cx="9.4" cy="15.5" r="2.7" fill="currentColor" fillOpacity="0.88" />
        <circle cx="7.8" cy="10.5" r="2.7" fill="currentColor" fillOpacity="0.88" />
        <circle cx="12" cy="12" r="2.2" fill="#111" fillOpacity="0.4" />
      </>
    ),
  },
  {
    id: 'sun',
    render: () => (
      <>
        <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <line x1="12" y1="4" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="20" />
          <line x1="4" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="20" y2="12" />
          <line x1="6.3" y1="6.3" x2="7.7" y2="7.7" />
          <line x1="16.3" y1="16.3" x2="17.7" y2="17.7" />
          <line x1="17.7" y1="6.3" x2="16.3" y2="7.7" />
          <line x1="7.7" y1="16.3" x2="6.3" y2="17.7" />
        </g>
      </>
    ),
  },
  {
    id: 'moon',
    render: () => <path d="M15.5 5.2A7 7 0 1018.8 15a5.6 5.6 0 01-3.3-9.8z" fill="currentColor" fillOpacity="0.95" />,
  },
  {
    id: 'bolt',
    render: () => <path d="M13.2 4L6.8 13h4.5l-.8 7 6.7-9.2h-4.5z" fill="currentColor" fillOpacity="0.95" />,
  },
  {
    id: 'mountain',
    render: () => (
      <>
        <path d="M3.5 18l5.5-9.5 4.2 6.5 2.5-3.8L20.5 18z" fill="currentColor" fillOpacity="0.94" />
        <circle cx="16.5" cy="7.2" r="1.8" fill="currentColor" fillOpacity="0.85" />
      </>
    ),
  },
  {
    id: 'music',
    render: () => (
      <path d="M9.5 17.5a2.3 2.3 0 11-1.5-2.15V8l9-2v8.8a2.3 2.3 0 11-1.5-2.15V8.4l-6 1.3z" fill="currentColor" fillOpacity="0.95" />
    ),
  },
];

/** 12 minimalist geometric emblems suited for Minimal / Clear / Aurora styles. */
export const GEOMETRIC_AVATARS: readonly SvgAvatarItem[] = [
  { id: 'diamond', render: () => <path d="M12 4.5L19.5 12 12 19.5 4.5 12z" fill="none" stroke="currentColor" strokeWidth="2.2" /> },
  {
    id: 'hexagon',
    render: () => <path d="M12 4.5l6.5 3.75v7.5L12 19.5l-6.5-3.75v-7.5z" fill="none" stroke="currentColor" strokeWidth="2.2" />,
  },
  {
    id: 'rings',
    render: () => (
      <>
        <circle cx="12" cy="12" r="6.8" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      </>
    ),
  },
  {
    id: 'waves',
    render: () => (
      <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <path d="M5 9.5q3.5-3 7 0t7 0" />
        <path d="M5 14.5q3.5-3 7 0t7 0" />
      </g>
    ),
  },
  {
    id: 'prism',
    render: () => (
      <>
        <path d="M12 5l7.5 13h-15z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
        <circle cx="12" cy="13.5" r="1.8" fill="currentColor" />
      </>
    ),
  },
  {
    id: 'compass',
    render: () => (
      <>
        <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <path d="M12 7l2 5-2 5-2-5z" fill="currentColor" />
      </>
    ),
  },
  {
    id: 'clover',
    render: () => (
      <>
        <circle cx="9.2" cy="9.2" r="3.1" fill="currentColor" fillOpacity="0.9" />
        <circle cx="14.8" cy="9.2" r="3.1" fill="currentColor" fillOpacity="0.9" />
        <circle cx="9.2" cy="14.8" r="3.1" fill="currentColor" fillOpacity="0.9" />
        <circle cx="14.8" cy="14.8" r="3.1" fill="currentColor" fillOpacity="0.9" />
      </>
    ),
  },
  {
    id: 'orbit',
    render: () => (
      <>
        <ellipse cx="12" cy="12" rx="7.5" ry="3.6" transform="rotate(-30 12 12)" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <ellipse cx="12" cy="12" rx="7.5" ry="3.6" transform="rotate(30 12 12)" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
      </>
    ),
  },
  {
    id: 'arch',
    render: () => (
      <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <path d="M6 17v-5a6 6 0 0112 0v5" />
        <path d="M9.5 17v-5a2.5 2.5 0 015 0v5" />
      </g>
    ),
  },
  {
    id: 'horizon',
    render: () => (
      <>
        <path d="M6.5 14a5.5 5.5 0 0111 0z" fill="currentColor" />
        <line x1="4.5" y1="16.8" x2="19.5" y2="16.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'spark',
    render: () => <path d="M12 4c.8 4.8 3.2 7.2 8 8-4.8.8-7.2 3.2-8 8-.8-4.8-3.2-7.2-8-8 4.8-.8 7.2-3.2 8-8z" fill="currentColor" />,
  },
  {
    id: 'grid',
    render: () => (
      <g fill="currentColor">
        <rect x="6" y="6" width="5" height="5" rx="1.4" />
        <rect x="13" y="6" width="5" height="5" rx="1.4" fillOpacity="0.65" />
        <rect x="6" y="13" width="5" height="5" rx="1.4" fillOpacity="0.65" />
        <rect x="13" y="13" width="5" height="5" rx="1.4" />
      </g>
    ),
  },
];

export type SkinToneId = 'default' | 'light' | 'medLight' | 'medium' | 'medDark' | 'dark';

export const SKIN_TONES: readonly { id: SkinToneId; mod: string; swatch: string }[] = [
  { id: 'default', mod: '', swatch: '#facc15' },
  { id: 'light', mod: '\u{1F3FB}', swatch: '#fde2c4' },
  { id: 'medLight', mod: '\u{1F3FC}', swatch: '#e8be94' },
  { id: 'medium', mod: '\u{1F3FD}', swatch: '#c68e5e' },
  { id: 'medDark', mod: '\u{1F3FE}', swatch: '#8d5b36' },
  { id: 'dark', mod: '\u{1F3FF}', swatch: '#4f311c' },
];

const SKIN_MOD_RE = /[\u{1F3FB}-\u{1F3FF}]/gu;

/** Strips any existing skin-tone modifier from an emoji to detect its base character. */
export function stripSkinTone(emoji: string): string {
  return emoji.replace(SKIN_MOD_RE, '');
}

/** Detects the skin-tone modifier currently present in an emoji (empty string = default). */
export function extractSkinTone(emoji: string): string {
  const m = emoji.match(SKIN_MOD_RE);
  return m ? m[0] : '';
}

/** Applies a Unicode Fitzpatrick skin-tone modifier cleanly to simple and ZWJ people emojis. */
export function applySkinTone(baseEmoji: string, toneMod: string): string {
  const clean = stripSkinTone(baseEmoji);
  if (!toneMod) return clean;
  const zwjIdx = clean.indexOf('\u200D');
  if (zwjIdx > 0) {
    const head = clean.slice(0, zwjIdx).replace(/\uFE0F$/, '');
    return `${head}${toneMod}${clean.slice(zwjIdx)}`;
  }
  return `${clean.replace(/\uFE0F$/, '')}${toneMod}`;
}

export const EMOJI_AVATAR_PACKS: Record<'people' | 'animals' | 'hobbies', readonly string[]> = {
  people: [
    // Classic family & ages
    '👩',
    '👨',
    '🧑',
    '👧',
    '👦',
    '🧒',
    '👶',
    '👵',
    '👴',
    '🧓',
    // Hair colours & styles (blonde, red, curly, white/grey, bald, beard, headscarf)
    '👱‍♀️',
    '👱‍♂️',
    '👱',
    '👩‍🦰',
    '👨‍🦰',
    '🧑‍🦰',
    '👩‍🦱',
    '👨‍🦱',
    '🧑‍🦱',
    '👩‍🦳',
    '👨‍🦳',
    '🧑‍🦳',
    '👩‍🦲',
    '👨‍🦲',
    '🧑‍🦲',
    '🧔',
    '🧔‍♀️',
    '🧕',
    // Roles, professions & fantasy
    '👩‍🎓',
    '👨‍🎓',
    '👩‍💻',
    '👨‍💻',
    '👩‍🍳',
    '👨‍🍳',
    '👩‍🎨',
    '👨‍🎨',
    '👩‍⚕️',
    '👨‍⚕️',
    '👩‍🎤',
    '👨‍🎤',
    '🧑‍🚀',
    '🦸‍♀️',
    '🦸‍♂️',
    '🧙‍♀️',
    '🧙‍♂️',
    '👸',
    '🤴',
    '🥷',
  ],
  animals: [
    '🦊',
    '🐻',
    '🐼',
    '🐨',
    '🐯',
    '🦁',
    '🐸',
    '🐵',
    '🐶',
    '🐱',
    '🦄',
    '🐝',
    '🐢',
    '🐬',
    '🦖',
    '🐙',
    '🦉',
    '🦋',
    '🐧',
    '🐰',
    '🦔',
    '🦩',
    '🐳',
    '🦝',
    '🐺',
    '🦌',
    '🐴',
    '🐥',
    '🦜',
    '🦥',
  ],
  hobbies: [
    '⚽',
    '🏀',
    '🎾',
    '🏐',
    '🚴',
    '🏊',
    '🎿',
    '🎸',
    '🎹',
    '🎧',
    '🎨',
    '📷',
    '📚',
    '🎮',
    '♟️',
    '🚀',
    '✈️',
    '⛵',
    '🏕️',
    '🌻',
    '🌸',
    '🌵',
    '🌈',
    '🔥',
    '⚡',
    '⭐',
    '🌙',
    '💎',
    '👑',
    '❤️',
    '🍀',
    '🎯',
  ],
};

export const AVATAR_PACK_ORDER: readonly { id: AvatarPackId; icon: string }[] = [
  { id: 'illustrated', icon: '✨' },
  { id: 'geometric', icon: '🔷' },
  { id: 'people', icon: '👨‍👩‍👧' },
  { id: 'animals', icon: '🦊' },
  { id: 'hobbies', icon: '⚽' },
];

const SVG_MAP: Record<AvatarSvgPackId, Map<string, SvgAvatarItem>> = {
  illustrated: new Map(ILLUSTRATED_AVATARS.map((x) => [x.id, x])),
  geometric: new Map(GEOMETRIC_AVATARS.map((x) => [x.id, x])),
};

export function AvatarSvg({ pack, id, size }: { pack: AvatarSvgPackId; id: string; size?: number }) {
  const item = SVG_MAP[pack]?.get(id) ?? ILLUSTRATED_AVATARS[0];
  const px = size ? Math.round(size * 0.72) : 24;
  return (
    <svg viewBox="0 0 24 24" width={px} height={px} className="avatar-svg" aria-hidden>
      {item.render()}
    </svg>
  );
}
