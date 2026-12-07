import { useCleo } from './cleo.js';
import { useViking } from './viking.js';
import { useKaida } from './kaida.js';
import { useDiora } from './diora.js';
import { useCorvin } from './corvin.js';

// One authoritative ability dispatcher. Fighter identity is separate from
// battleTeam; adding a fighter does not add another switch branch to Game.
export const FIGHTER_IMPLEMENTATIONS = Object.freeze({
  cleo: useCleo,
  viking: useViking,
  kaida: useKaida,
  diora: useDiora,
  corvin: useCorvin,
});
