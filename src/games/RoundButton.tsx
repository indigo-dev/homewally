import { useContext } from 'react';
import { t } from '../i18n';
import { RoundContext } from './round';

export function RoundButton() {
  const round = useContext(RoundContext);
  if (!round) return null;
  const finished = round.phase === 'result';
  // the way back is always top left, as on the setup page – only "pause" is on the right
  return (
    <button type="button" className={`btn ${finished ? 'game-leave' : 'game-pause'}`} onClick={finished ? round.leave : round.pause}>
      {finished ? `‹ ${t(round.fromRecords ? 'games.records' : 'games.back')}` : t('games.pause')}
    </button>
  );
}
