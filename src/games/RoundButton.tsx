import { useContext } from 'react';
import { t } from '../i18n';
import { RoundContext } from './round';

export function RoundButton() {
  const round = useContext(RoundContext);
  if (!round) return null;
  const finished = round.phase === 'result';
  return (
    <button type="button" className="btn game-pause" onClick={finished ? round.leave : round.pause}>
      {t(finished ? 'games.back' : 'games.pause')}
    </button>
  );
}
