import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { MatchRegistry } from '../server/matches.js';
import { parseClientMessage } from '../server/protocol.js';
import { GAME_MODES, PLAYER, TICK_MS, ABILITIES } from '../shared/constants.js';

let clock;
function scenario() {
  clock=100000;
  const layout={platforms:[{x:0,y:700,w:1600,h:200,ground:true}],spawns:{cleo:[{x:200,y:656}],viking:[{x:600,y:656}]}};
  const g=new Game({clock:()=>clock,rng:()=>.5,layout,gameMode:GAME_MODES.freeForAll});
  const k=g.addPlayer('Kaida','kaida'), enemy=g.addPlayer('Enemy','viking');
  for(const p of [k,enemy]) { p.invulnUntil=0; p.onGround=true; }
  k.x=200;k.facing=1;enemy.x=300;enemy.facing=-1;
  return {g,k,enemy};
}
function advance(g,ms) { const end=clock+ms;while(clock<end){clock+=TICK_MS;g.update();} }
{
  const {g,k,enemy}=scenario();g.action(k,'a1');assert.equal(k.cd.a1,clock+6000);
  advance(g,150);assert.ok(enemy.hp<300);assert.equal(g.projectiles.length,0);
  assert.ok(g.events.some(e=>e.k==='hit' && e.abilityId==='crescentCut'));
}
{
  const {g,k,enemy}=scenario();enemy.x=240;g.action(k,'a2');
  g.action(enemy,'m1');advance(g,100);
  assert.equal(k.hp,300);assert.ok(enemy.hp<300);assert.equal(k.kaida.frame,2);
  assert.equal(enemy.comboSeq.length,0);
  g.damage(k,enemy,10,0,0,clock,{cause:'melee'});assert.ok(k.hp<300,'parry only blocks one hit');
}
{
  const {g,k,enemy}=scenario();g.action(k,'a2');
  g.damage(k,enemy,10,0,0,clock,{cause:'sandBlast',abilityId:'sandBlast'});
  assert.equal(k.hp,290,'area attacks bypass parry');
  advance(g,450);g.damage(k,enemy,10,0,0,clock,{cause:'axeThrow'});assert.equal(k.hp,280);
}
{
  const {g,k,enemy}=scenario();g.action(k,'a3');advance(g,450);
  assert.ok(Math.abs(k.x-390)<1,'dash travels 190');assert.ok(enemy.hp<300);
  assert.equal(k.invulnUntil,0);assert.equal(k.kaida,null);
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
  const {g,k,enemy}=scenario();g.gameMode=GAME_MODES.teamBattle;enemy.team='kaida';g.action(k,'a1');advance(g,150);assert.equal(enemy.hp,300);
}
{
  const registry=new MatchRegistry();const host={sessionId:'host',name:'Host'};
  const match=registry.create(host);assert.ok(registry.setCharacter(match.id,'host','kaida').error);
  registry.setGameMode(match.id,'host',GAME_MODES.freeForAll);
  assert.ok(!registry.setCharacter(match.id,'host','kaida').error);
  registry.setGameMode(match.id,'host',GAME_MODES.teamBattle);assert.equal(match.players.get('host').character,null);
  const training=registry.create({sessionId:'practice',name:'Practice'},{training:true});
  assert.ok(!registry.setCharacter(training.id,'practice','kaida').error);
  assert.ok(parseClientMessage(JSON.stringify({t:'setCharacter',character:'kaida'})));
  assert.equal(parseClientMessage(JSON.stringify({t:'join',name:'Kaida',team:'kaida'})),null);
}
assert.equal(Object.keys(ABILITIES.kaida).length,5);
console.log('KAIDA TESTS OK: five abilities, parry, interruptions, FFA, ledges, character gates and protocol');
