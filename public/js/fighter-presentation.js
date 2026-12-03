import { FIGHTERS, FIGHTER_IDS } from '/shared/constants.js';

export function fighterPresentationAsset(character) {
  if (character === 'kaida') return '/assets/kaida/ui-v2/showcase.png';
  if (character === 'diora') return '/assets/diora/showcase.png';
  return `/assets/${character}/idle.png`;
}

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
