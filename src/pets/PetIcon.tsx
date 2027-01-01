import { SymPair } from '../components/Sym';
import { PET_EMOJI, type PetSpecies } from '../lib/pets';

/** The picture of a species in the symbol set of the app. */
export function PetIcon({ species, size = 22 }: { species: PetSpecies; size?: number }) {
  return <SymPair main={PET_EMOJI[species]} size={size} />;
}
