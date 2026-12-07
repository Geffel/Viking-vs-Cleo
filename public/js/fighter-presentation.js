import { FIGHTERS, FIGHTER_IDS } from '/shared/constants.js';

export function fighterPresentationAsset(character) {
  if (character === 'kaida') return '/assets/kaida/ui-v2/showcase.png';
  if (character === 'diora' || character === 'corvin') return `/assets/${character}/showcase.png`;
  return `/assets/${character}/idle.png`;
}

export const CORVIN_PLAYSTYLE = 'Fire five reusable rune bolts with Q, 1 or 2. At close range, Q and E form combos. Reposition, then call your bolts home through enemies.';

function fighterForFavorite(favorite) {
  return FIGHTER_IDS.find((id) => FIGHTERS[id].name === favorite);
}

export function fighterAccent(favorite) {
  return FIGHTERS[fighterForFavorite(favorite)]?.color ?? '#ffd166';
}

export function fighterAsset(favorite) {
  const fighter = fighterForFavorite(favorite);
  return fighter ? fighterPresentationAsset(fighter) : null;
}
