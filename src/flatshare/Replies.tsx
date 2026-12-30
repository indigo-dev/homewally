import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { FLATSHARE_REPLIES, toggleFlatshareReply, type FlatshareReply } from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { AskWho, useKnownPerson } from './AskWho';

/** Short answers to something on the board, with the faces of those who gave them. */
export function Replies({
  noteId,
  options,
  answers,
  residents,
  authorId,
}: {
  noteId: string;
  options: readonly FlatshareReply[];
  answers: Record<string, FlatshareReply> | undefined;
  residents: readonly Member[];
  /** has already said something by announcing it, and does not answer */
  authorId?: string;
}) {
  const others = residents.filter((m) => m.id !== authorId);
  const known = useKnownPerson(residents);
  const own = !!known && known === authorId;
  const [asking, setAsking] = useState<FlatshareReply | null>(null);
  const answer = (memberId: string, reply: FlatshareReply) => {
    const back = answers?.[memberId] === reply;
    haptic('tap');
    playSound(back ? 'shopPop' : 'todoDone');
    toggleFlatshareReply(noteId, memberId, reply);
    setAsking(null);
  };
  if (!others.length) return null;
  if (asking) return <AskWho residents={others} onPick={(id) => answer(id, asking)} onCancel={() => setAsking(null)} />;
  if (own && !others.some((m) => answers?.[m.id])) return <span className="muted">{t('flatshare.noReplies')}</span>;
  // an answer given before the kind of announcement changed stays visible
  const shown = FLATSHARE_REPLIES.filter((r) => (options.includes(r) && !own) || others.some((m) => answers?.[m.id] === r));
  return (
    <div className="wg-replies">
      {shown.map((reply) => {
        const who = others.filter((m) => answers?.[m.id] === reply);
        const label = t(`flatshare.reply.${reply}`);
        return (
          <button
            key={reply}
            type="button"
            className={`wg-reply${who.length ? ' has' : ''}`}
            aria-pressed={known ? answers?.[known] === reply : undefined}
            aria-label={who.length ? `${label}: ${who.map((m) => m.name).join(', ')}` : label}
            disabled={own}
            onClick={() => (known ? answer(known, reply) : setAsking(reply))}
          >
            {label}
            {who.length > 0 && (
              <span className="wg-faces">
                {who.map((m) => (
                  <Avatar key={m.id} member={m} size={24} ring={false} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
