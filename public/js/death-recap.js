import { ABILITIES, COMBO, FIGHTERS, MELEE_ATTACKS, PLAYER } from '/shared/constants.js';
import { fighterPresentationAsset } from '/js/fighter-presentation.js';

const MELEE_IMAGES = {
  'cleo:m1': '/assets/cleo/punch1.png',
  'cleo:m2': '/assets/cleo/kick1.png',
};

export function recapAttackPresentation(hit) {
  const fighter = hit.attacker?.fighter;
  const melee = MELEE_ATTACKS[fighter] ?? {};
  const id = hit.abilityId || hit.cause;
  const info = (hit.cause === 'melee' ? melee[hit.meleeSlot] : null)
    ?? [...Object.values(melee), ...Object.values(ABILITIES[fighter] ?? {}),
      ...Object.values(ABILITIES).flatMap(Object.values)].find(ability => ability.id === id);
  const combo = COMBO.list.find(entry => entry.id === hit.comboId);
  const special = hit.cause === 'burn' ? { name: 'Chili burn', image: '/assets/chili.png' }
    : hit.cause === 'lightning' ? { name: 'Lightning', symbol: 'ϟ' } : null;
  return {
    name: combo?.name ?? special?.name ?? info?.name ?? readableCause(hit.cause),
    image: special?.image ?? info?.iconImage ?? MELEE_IMAGES[`${fighter}:${hit.meleeSlot}`]
      ?? (FIGHTERS[fighter] ? fighterPresentationAsset(fighter) : null),
    symbol: special?.symbol ?? '×',
  };
}

function readableCause(cause = 'Attack') {
  return String(cause).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
}

export class DeathRecap {
  constructor(root) {
    this.root = root;
    this.name = root.querySelector('.defeat-player-name');
    this.fighter = root.querySelector('.defeat-fighter-name');
    this.portrait = root.querySelector('.defeat-portrait img');
    this.fallback = root.querySelector('.defeat-portrait-fallback');
    this.list = root.querySelector('.defeat-attacks');
    this.timer = root.querySelector('#respawn-timer');
    this.progress = root.querySelector('.defeat-timer-fill');
    this.seat = root.querySelector('.defeat-seat');
    this.key = null;
  }

  hide() {
    this.root.hidden = true;
    this.key = null;
  }

  sync(player, seatLabel = '') {
    if (!player?.d) { this.hide(); return; }
    this.root.hidden = false;
    // Frozen at death on the server: update the contents once, and only the
    // clock on subsequent frames/snapshots. Do not replay the entrance animation.
    const key = `${player.i}:${player.life}:${player.de}:${!!player.recap}`;
    if (key !== this.key) {
      this.render(player.recap);
      this.key = key;
    }
    this.seat.textContent = seatLabel;
    this.seat.hidden = !seatLabel;
    const remaining = Math.max(0, Number(player.rs) || 0);
    this.timer.textContent = (remaining / 1000).toFixed(1);
    this.progress.style.transform = `scaleX(${Math.min(1, remaining / PLAYER.respawnMs)})`;
  }

  render(recap) {
    const killer = recap?.killer;
    const fighter = FIGHTERS[killer?.fighter];
    this.name.textContent = killer?.name ?? (recap?.cause === 'lightning' ? 'Lightning' : recap?.cause === 'fall' ? 'The arena' : 'Unknown attacker');
    this.name.title = this.name.textContent;
    this.fighter.textContent = fighter?.name ?? (killer ? 'Fighter' : 'Environment');
    this.root.style.setProperty('--defeat-accent', fighter?.color ?? '#ffd166');
    this.portrait.hidden = !fighter;
    this.fallback.hidden = !!fighter;
    this.fallback.textContent = recap?.cause === 'lightning' ? 'ϟ' : '×';
    if (fighter) {
      this.portrait.src = fighterPresentationAsset(killer.fighter);
      this.portrait.alt = fighter.name;
    } else this.portrait.removeAttribute('src');

    this.list.replaceChildren();
    const hits = (recap?.attacks ?? []).slice(-5).reverse();
    for (const hit of hits) {
      const attack = recapAttackPresentation(hit);
      const row = document.createElement('li');
      row.className = `defeat-attack${hit.crit ? ' is-crit' : ''}`;
      const icon = document.createElement('span');
      icon.className = 'defeat-attack-icon';
      if (attack.image) {
        const img = document.createElement('img');
        img.src = attack.image;
        img.alt = '';
        icon.append(img);
      } else icon.textContent = attack.symbol;
      const copy = document.createElement('span');
      copy.className = 'defeat-attack-copy';
      const title = document.createElement('b');
      title.textContent = attack.name;
      const source = document.createElement('small');
      source.textContent = hit.attacker?.name ?? 'Environment';
      source.title = source.textContent;
      copy.append(title, source);
      const damage = document.createElement('span');
      damage.className = 'defeat-damage';
      damage.textContent = String(Math.max(0, Math.round(Number(hit.damage) || 0)));
      damage.setAttribute('aria-label', `${damage.textContent} damage`);
      const crit = document.createElement('span');
      crit.className = 'defeat-hit-type';
      crit.textContent = hit.crit ? 'CRIT!' : 'Normal';
      row.append(icon, copy, damage, crit);
      this.list.append(row);
    }
    if (!hits.length) {
      const empty = document.createElement('li');
      empty.className = 'defeat-empty';
      empty.textContent = 'No attacks recorded this life';
      this.list.append(empty);
    }
  }
}
