import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { MatchRegistry } from '../server/matches.js';
import { parseClientMessage } from '../server/protocol.js';
import { GAME_MODES, PLAYER, TICK_MS, ABILITIES, ABILITY_TUNING, COMBO, FIGHTER_IDS } from '../shared/constants.js';

let clock;
function scenario(enemyFighter='viking',actorFighter='kaida') {
  clock=100000;
  const layout={platforms:[{x:0,y:700,w:1600,h:200,ground:true}],spawns:{cleo:[{x:200,y:656}],viking:[{x:600,y:656}]}};
  const g=new Game({clock:()=>clock,rng:()=>.5,layout,gameMode:GAME_MODES.freeForAll});
  const k=g.addPlayer('Kaida',actorFighter), enemy=g.addPlayer('Enemy',enemyFighter);
  for(const p of [k,enemy]) { p.invulnUntil=0; p.onGround=true; }
  k.x=200;k.facing=1;enemy.x=300;enemy.facing=-1;
  return {g,k,enemy};
}
function advance(g,ms) { const end=clock+ms;while(clock<end){clock+=TICK_MS;g.update();} }

// Compare real hit paths with the pre-buff scales under identical damage rolls.
// Scaling the final base roll includes combo finishers and the full fall bonus.
{
  const cfg=ABILITY_TUNING.kaida;
  assert.equal(cfg.meleeDamageMul,1.15);
  assert.equal(cfg.abilityDamageMul,1.2);
  const previousRandom=Math.random;
  Math.random=()=>.5;
  try {
    const cases=[
      ['katana','m1',240,656,12],
      ['scabbard','m2',240,656,12],
      ['crescent','a1',300,656,16],
      ['counter','a2',240,656,13],
      ['dash','a3',300,656,10],
      ['dive','a4',250,656,23],
      ['landing','a4',300,656,8],
      ['high dive','a4',330,350,45],
      ['high landing','a4',390,350,33],
      ['horizon','a5',300,656,53],
    ];
    for(const [label,slot,x,y,baseDamage] of cases) {
      const measure=boosted=>{
        const {g,k,enemy}=scenario();enemy.x=x;k.y=y;k.onGround=y===656;
        cfg.meleeDamageMul=boosted?1.15:1;
        cfg.abilityDamageMul=boosted?1.2:1;
        g.action(k,slot);
        if(slot==='a2') g.action(enemy,'m1');
        advance(g,1600);
        const hit=g.events.find(e=>e.k==='hit' && e.player.playerId===k.id);
        assert.ok(hit,`${label}: authoritative hit event`);
        assert.equal(hit.amount,enemy.stats.damageTaken,`${label}: damage statistics match`);
        return {damage:PLAYER.maxHp-enemy.hp,cooldown:k.cd[slot]};
      };
      const before=measure(false),after=measure(true);
      assert.equal(before.damage,baseDamage,`${label}: pre-buff damage`);
      assert.equal(after.damage,Math.round(baseDamage*(slot.startsWith('m')?1.15:1.2)),`${label}: buff applied once to the whole roll`);
      assert.equal(after.cooldown,before.cooldown,`${label}: cooldown unchanged`);
    }
    for(const fighter of FIGHTER_IDS.filter(id=>id!=='kaida')) {
      const {g,k,enemy}=scenario('viking',fighter);enemy.x=240;
      g.action(k,'m2');advance(g,100);
      assert.equal(PLAYER.maxHp-enemy.hp,12,`${fighter}: melee is unchanged`);
    }
    for(const fighter of ['viking','kaida']) {
      const {g,k,enemy}=scenario(fighter);enemy.x=450;
      g.action(enemy,'a1');
      const projectile=g.projectiles[0];
      const scale=projectile.damageMul??1;
      g.action(k,'a2');
      for(let ticks=0;!projectile.deflected && ticks<20;ticks++) advance(g,TICK_MS);
      assert.equal(projectile.deflected,true);
      assert.equal(projectile.damageMul??1,scale,'reflection preserves the original damage scale');
      advance(g,650);
      assert.equal(PLAYER.maxHp-enemy.hp,fighter==='kaida'?19:30,`${fighter}: reflected damage gains no extra scale`);
    }
    for(const combo of COMBO.list) {
      const measure=boosted=>{
        const {g,k,enemy}=scenario();cfg.meleeDamageMul=boosted?1.15:1;
        let lastDamage;
        for(const slot of combo.seq) {
          Object.assign(k,{x:200,y:656,vx:0,vy:0,onGround:true});
          Object.assign(enemy,{x:240,y:656,vx:0,vy:0,onGround:true,hp:PLAYER.maxHp,stunnedUntil:0,uppercutLaunchUntil:0});
          enemy.history=[{t:clock-300,x:240,y:656},{t:clock,x:240,y:656}];
          g.action(k,slot);advance(g,100);
          lastDamage=PLAYER.maxHp-enemy.hp;
          advance(g,250);
        }
        assert.ok(g.events.some(e=>e.k==='combo' && e.comboId===combo.id),`${combo.id}: finisher exercised`);
        return lastDamage;
      };
      assert.equal(measure(true),Math.round(measure(false)*1.15),`${combo.id}: full finisher damage gains 15%`);
    }
    cfg.meleeDamageMul=1.15;
    const {g,k,enemy}=scenario();enemy.x=240;enemy.facing=1;k.dmgBuffUntil=clock+5000;
    let rolls=0;g.rng=()=>rolls++%2===0?.5:0;
    g.action(k,'m1');advance(g,100);
    assert.equal(PLAYER.maxHp-enemy.hp,36,'buffed melee still stacks with kebab, backstab and crit');
  } finally {
    cfg.meleeDamageMul=1.15;cfg.abilityDamageMul=1.2;
    Math.random=previousRandom;
  }
}
// Exercise the real casts and collision path in both directions and modes.
for (const mode of [GAME_MODES.teamBattle, GAME_MODES.freeForAll]) {
  for (const facing of [-1, 1]) {
    for (const [fighter,slot,kind] of [['viking','a1',undefined],['viking','a4','harpoon'],['cleo','a4','sun_fire'],['kaida','a1','crescent']]) {
      const {g,k,enemy}=scenario(fighter);
      g.gameMode=mode;
      k.battleTeam='cleo';enemy.battleTeam='viking';
      k.x=facing===1?200:600;k.facing=facing;
      enemy.x=k.x+facing*250;enemy.facing=-facing;
      const ally=g.addPlayer('Ally','diora',{battleTeam:'cleo'});
      Object.assign(ally,{x:1100,y:k.y,onGround:true,invulnUntil:0});
      g.action(enemy,slot);
      if(kind==='sun_fire') { advance(g,2200);g.releaseAction(enemy,slot); }
      const projectile=g.projectiles[0];
      assert.equal(projectile.kind,kind);
      const speed=Math.hypot(projectile.vx,projectile.vy);
      const strength=projectile.strength;
      const damage=projectile.damageMax;
      g.action(k,'a2');
      for(let ticks=0;!projectile.deflected && ticks<20;ticks++) advance(g,TICK_MS);
      assert.equal(projectile.deflected,true,`${fighter}/${slot}/${mode}/${facing}: projectile reflects`);
      assert.equal(g.projectiles[0],projectile,'the original projectile stays in flight');
      assert.equal(projectile.ownerId,k.id);
      assert.equal(projectile.team,'kaida');
      assert.equal(Math.sign(projectile.vx),facing);
      assert.ok(Math.abs(Math.hypot(projectile.vx,projectile.vy)-speed)<1e-8,'speed is preserved');
      assert.equal(projectile.strength,strength);
      assert.equal(projectile.damageMax,damage,'charge damage is preserved');
      const snapshot=g.snapshot().pr.find(pr=>pr.i===projectile.id);
      assert.equal(snapshot.o,k.id);assert.equal(snapshot.f,facing);
      if(mode===GAME_MODES.teamBattle) ally.x=k.x+facing*120;
      advance(g,650);
      assert.equal(k.hp,300);
      assert.equal(ally.hp,300,'reflection ignores allies in Team Battle');
      assert.ok(enemy.hp<300,`${kind ?? 'axe'} returns and damages its attacker`);
      assert.equal(g.projectiles.length,0);
      const hit=g.events.find(e=>e.k==='hit' && e.abilityId==='deflect' && e.target.playerId===enemy.id);
      assert.equal(hit?.player.playerId,k.id,'reflected damage is credited to Kaida and Deflect');
      if(kind==='harpoon') assert.equal(enemy.pulledBy,k.id,'reflected harpoon pulls the attacker toward Kaida');
    }
  }
}
{
  const {g,k,enemy}=scenario();
  k.facing=-1;enemy.x=450;enemy.facing=-1;
  g.action(k,'a2');g.action(enemy,'a1');advance(g,350);
  assert.ok(k.hp<300,'projectiles from behind bypass Deflect');
  assert.equal(enemy.hp,300);
}
{
  const {g,k,enemy}=scenario('kaida');enemy.x=450;enemy.facing=-1;
  g.action(enemy,'a1');g.action(k,'a2');
  for(let ticks=0;!g.projectiles[0]?.deflected && ticks<20;ticks++) advance(g,TICK_MS);
  assert.equal(g.projectiles[0]?.deflected,true);
  // The original attacker can parry the returned projectile after her cast.
  advance(g,100);enemy.kaida=null;g.action(enemy,'a2');advance(g,600);
  assert.equal(enemy.hp,300,'a reflected projectile can be deflected again');
  assert.ok(k.hp<300);
  assert.ok(g.events.some(e=>e.k==='hit' && e.player.playerId===enemy.id && e.abilityId==='deflect'));
}
{
  const {g,k,enemy}=scenario('cleo');enemy.x=450;enemy.facing=-1;
  g.action(enemy,'a4');g.releaseAction(enemy,'a4');g.action(k,'a2');
  for(let ticks=0;!g.projectiles[0]?.deflected && ticks<20;ticks++) advance(g,TICK_MS);
  assert.equal(g.projectiles[0]?.deflected,true);
  g.action(enemy,'a3');advance(g,650);
  assert.equal(enemy.hp,300,'Power Shield blocks a reflected projectile');
  assert.equal(enemy.shieldCharges,2);
}
{
  const {g,k,enemy}=scenario();enemy.x=450;enemy.facing=-1;enemy.hp=1;
  g.action(enemy,'a1');g.action(k,'a2');advance(g,650);
  assert.equal(k.kills,1);
  assert.ok(g.events.some(e=>e.k==='kill' && e.player.playerId===k.id && e.abilityId==='deflect'));
}
{
  const {g,k,enemy}=scenario();g.action(k,'a1');assert.equal(k.cd.a1,clock+6000);
  advance(g,150);assert.ok(enemy.hp<300);assert.equal(g.projectiles.length,0);
  assert.ok(g.events.some(e=>e.k==='hit' && e.abilityId==='crescentCut'));
}
{
  const {g,k,enemy}=scenario();enemy.x=240;g.action(k,'a2');
  assert.ok(g.fx.some(e=>e.k==='kaida_cast' && e.slot==='a2' && e.id===k.id),'deflect activation emits its visual cue');
  g.action(enemy,'m1');advance(g,100);
  assert.equal(k.hp,300);assert.ok(enemy.hp<300);assert.equal(k.kaida.frame,2);
  assert.ok(g.fx.some(e=>e.k==='kaida_deflect' && e.id===k.id),'successful parry emits its own visual cue');
  assert.ok(g.events.some(e=>e.k==='hit' && e.abilityId==='deflect'),'successful parry counterstrike emits an achievement statistic event');
  assert.equal(enemy.comboSeq.length,0);
  g.damage(k,enemy,10,0,0,clock,{cause:'melee'});assert.ok(k.hp<300,'parry only blocks one hit');
}
{
  const {g,k,enemy}=scenario();g.action(k,'a2');
  assert.ok(g.fx.some(e=>e.k==='kaida_cast' && e.slot==='a2'),'deflect cue appears without a successful parry');
  g.damage(k,enemy,10,0,0,clock,{cause:'sandBlast',abilityId:'sandBlast'});
  assert.ok(!g.fx.some(e=>e.k==='kaida_deflect'),'failed parry does not emit the success flash');
  assert.equal(k.hp,290,'area attacks bypass parry');
  advance(g,450);g.damage(k,enemy,10,0,0,clock,{cause:'axeThrow'});assert.equal(k.hp,280);
}
{
  const {g,k,enemy}=scenario();g.action(k,'a3');advance(g,450);
  assert.ok(Math.abs(k.x-390)<1,'dash travels 190');assert.ok(enemy.hp<300);
  assert.equal(k.invulnUntil,0);assert.equal(k.kaida,null);
}
{
  const {g,k}=scenario();
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).wc,3);
  const uses=()=>k.stats.abilityUses.windStep ?? 0;
  for(let available=2;available>=0;available--) {
    g.action(k,'a3');
    assert.equal(g.snapshot().players.find(p=>p.i===k.id).wc,available);
    advance(g,500);
  }
  g.action(k,'a3');assert.equal(uses(),3,'a fourth charge cannot be used');
  assert.ok(g.snapshot().players.find(p=>p.i===k.id).cd.a3>0);
  advance(g,30000-1500);
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).wc,1,'first charge returns after its own cooldown');
  g.action(k,'a3');assert.equal(uses(),4);
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).wc,0);
}
{
  const {g,k}=scenario();g.abilityCooldownCap=5000;
  g.action(k,'a3');
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).cd.a3,5000,'each wind step charge uses the training cooldown');
  advance(g,5000);
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).wc,3,'wind step charge returns after the training cooldown');
}
{
  const {g,k}=scenario();g.layout.platforms=[{x:0,y:700,w:300,h:20}];k.x=260;
  g.action(k,'a3');advance(g,400);assert.ok(k.x<=270,'wind step stops at ledge');
}
{
  const {g,k,enemy}=scenario();enemy.x=250;g.action(k,'a4');advance(g,800);
  assert.ok(enemy.hp<300,'falling star hits');assert.equal(k.kaida,null);
  assert.ok(g.events.some(e=>e.k==='hit' && e.abilityId==='fallingStar'));
}
{
  const fallDamage=(height)=>{
    const {g,k,enemy}=scenario();enemy.x=250;
    k.y=height;k.onGround=height===656;
    g.action(k,'a4');advance(g,900);
    return 300-enemy.hp;
  };
  assert.ok(fallDamage(500)>fallDamage(656),'starting higher increases falling star damage');
  const {g,k,enemy}=scenario();enemy.x=250;
  g.action(k,'jump');advance(g,350);
  assert.ok(k.y<656,'jump raises Kaida before falling star');
  g.action(k,'a4');advance(g,900);
  assert.ok(300-enemy.hp>fallDamage(656),'jumping before falling star increases damage');
}
{
  const {g,k,enemy}=scenario();const second=g.addPlayer('Another Kaida','kaida');second.x=500;second.y=656;second.invulnUntil=0;second.facing=-1;
  g.action(k,'a5');advance(g,700);assert.equal(enemy.hp,300);assert.equal(k.x,200);
  assert.equal(g.snapshot().players.find(p=>p.i===k.id).ka.preparing,true);
  advance(g,700);assert.ok(enemy.hp<300);assert.ok(second.hp<300,'FFA damages identical fighter');
  assert.equal(k.kaida,null);assert.ok(Math.abs(k.x-660)<1);
}
{
  const {g,k,enemy}=scenario();g.action(k,'a5');advance(g,100);
  g.stun(k,500,clock,{source:enemy,cause:'test'});advance(g,30);
  assert.equal(k.kaida,null);assert.ok(k.cd.a5<=clock+15000);
  advance(g,1000);assert.equal(enemy.hp,300);
  g.resetPlayerAt(k,{x:200,y:656});assert.equal(k.kaida,null);
}
{
  const {g,k,enemy}=scenario();g.gameMode=GAME_MODES.teamBattle;enemy.team='kaida';enemy.battleTeam=k.battleTeam;g.action(k,'a1');advance(g,150);assert.equal(enemy.hp,300,'same battle team blocks damage even with different fighters');
}
{
  const {g,k,enemy}=scenario();g.gameMode=GAME_MODES.teamBattle;enemy.team='kaida';enemy.battleTeam=k.battleTeam==='cleo'?'viking':'cleo';g.action(k,'a1');advance(g,150);assert.ok(enemy.hp<300,'opposite battle teams can use the same fighter and still damage each other');
}
{
  const registry=new MatchRegistry();const host={sessionId:'host',name:'Host'};
  const match=registry.create(host);assert.ok(!registry.setCharacter(match.id,'host','kaida').error);
  assert.ok(!registry.setBattleTeam(match.id,'host','cleo').error);
  registry.setGameMode(match.id,'host',GAME_MODES.freeForAll);
  assert.equal(match.players.get('host').character,'kaida');
  registry.setGameMode(match.id,'host',GAME_MODES.teamBattle);assert.equal(match.players.get('host').character,'kaida');
  const training=registry.create({sessionId:'practice',name:'Practice'},{training:true});
  assert.ok(!registry.setCharacter(training.id,'practice','kaida').error);
  assert.ok(parseClientMessage(JSON.stringify({t:'setCharacter',character:'kaida'})));
  assert.equal(parseClientMessage(JSON.stringify({t:'join',name:'Kaida',team:'kaida'})),null);
}
assert.equal(Object.keys(ABILITIES.kaida).length,5);
console.log('KAIDA TESTS OK: five abilities, parry, interruptions, FFA, ledges, independent battle teams and protocol');
