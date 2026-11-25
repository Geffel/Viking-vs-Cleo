import { PLAYER, WORLD } from '../shared/constants.js';

const box = p => ({ x:p.x, y:p.y, w:PLAYER.w, h:PLAYER.h });
const overlaps = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
const slots = { crescentCut:'a1', deflect:'a2', windStep:'a3', fallingStar:'a4', silentHorizon:'a5' };

export function useKaida(g,p,id,t) {
  if (!slots[id]) return false;
  p.swing = null;
  p.kaida = { id, slot:slots[id], started:t, until:t+240, facing:p.facing, frame:0, hits:new Set(), distance:0 };
  const s=p.kaida;
  g.fx.push({k:'kaida_cast',id:p.id,slot:s.slot,x:p.x+PLAYER.w/2,y:p.y+PLAYER.h/2,f:p.facing,team:p.team});
  if(id==='crescentCut') {
    const x=p.x+PLAYER.w/2+p.facing*25,y=p.y+PLAYER.h/2;
    g.projectiles.push({id:g.nextProjectileId++,kind:'crescent',ownerId:p.id,team:p.team,x,y,px:x,py:y,sx:x,sy:y,vx:p.facing*14,vy:0,f:p.facing,angle:0,born:t,lifeMs:900,maxRange:360,w:22,h:28,damageMin:12,damageMax:20,knockbackX:3,knockbackY:-1,rotationSpeed:0});
  } else if(id==='deflect') { s.until=t+770; s.parryUntil=t+420; }
  else if(id==='windStep') { s.until=t+300; s.limit=190; }
  else if(id==='fallingStar') { s.until=t+1800; s.startY=p.y; p.vy=p.onGround?-9:Math.min(p.vy,-3); p.onGround=false; }
  else { s.until=t+1450; s.limit=460; }
  return true;
}

function hit(g,p,target,t,min,max,kx,ky,id) {
  if(target.dead || !g.isEnemy(p,target)) return;
  g.damage(target,p,g.rollDamage(min,max),kx,ky,t,{cause:id,abilityId:id});
}

export function parryKaida(g,target,source,t,meta) {
  const s=target.kaida;
  if(!s || s.id!=='deflect' || t>=s.parryUntil || t<target.stunnedUntil || t<target.pulledUntil || t<target.uppercutLaunchUntil || !g.isEnemy(target,source)) return false;
  const cause=meta.abilityId ?? meta.cause;
  if(!['melee','axeThrow','lasso','harpoon','shieldCharge','sunFire','crescentCut','katanaCut','scabbardStrike'].includes(cause)) return false;
  if((source.x-target.x)*s.facing < -PLAYER.w) return false;
  s.parryUntil=0; s.frame=2; s.until=t+160; s.success=true;
  g.fx.push({k:'kaida_deflect',id:target.id,x:target.x+PLAYER.w/2,y:target.y+PLAYER.h/2,f:s.facing,team:target.team});
  if(Math.hypot(source.x-target.x,source.y-target.y)<90) {
    g.stun(source,180,t,{source:target,cause:'deflect'});
    hit(g,target,source,t,10,16,s.facing*3,-1,'deflect');
  }
  return true;
}

export function updateKaida(g,p,t,after=false) {
  const s=p.kaida;
  if(!s) return;
  if(p.dead || t<p.stunnedUntil || t<p.pulledUntil || t<p.uppercutLaunchUntil) {
    if(s.id==='silentHorizon' && t-s.started<900) p.cd.a5=Math.min(p.cd.a5,t+15000);
    p.kaida=null; p.dashUntil=0; return;
  }
  const age=t-s.started;
  if(t>=s.until) { p.kaida=null; p.dashUntil=0; return; }
  if(!after) {
    s.prev={x:p.x,y:p.y}; p.facing=s.facing;
    if(s.id==='crescentCut') { s.frame=Math.min(2,Math.floor(age/80)); return; }
    if(s.id==='deflect') { s.frame=s.success?2:age<80?0:age<420?1:3; p.vx=0; p.dashUntil=t+20; return; }
    if(s.id==='silentHorizon' && age<900) { s.frame=age<180?0:1; p.vx=0; p.dashUntil=t+20; return; }
    if(s.id==='silentHorizon' && !s.released) {
      s.released=true;
      g.fx.push({k:'kaida_horizon',id:p.id,x:p.x+PLAYER.w/2,y:p.y+PLAYER.h/2,f:s.facing,team:p.team});
    }
    if(s.id==='fallingStar') {
      s.frame=s.landed?3:age<90?0:age<180?1:2;
      if(s.landed) { p.vx=0; return; }
      if(age>=180) { p.vx=s.facing*8; p.vy=16; p.dashUntil=t+20; }
      return;
    }
    if(s.done) { p.vx=0; s.frame=s.id==='windStep'?2:4; return; }
    s.frame=s.id==='windStep'?(age<50?0:1):(age<940?2:3);
    const speed=s.id==='windStep'?14:38;
    p.vx=s.facing*Math.min(speed,s.limit-s.distance);
    if(s.id==='windStep' && p.onGround) {
      const pl=g.platformAtFeet(p);
      if(pl) p.vx=Math.max(pl.x-p.x,Math.min(pl.x+pl.w-PLAYER.w-p.x,p.vx));
    }
    p.dashUntil=t+20;
    return;
  }
  if(['crescentCut','deflect'].includes(s.id) || (s.id==='silentHorizon' && age<900) || s.done) return;
  const sweep={x:Math.min(s.prev.x,p.x)-8,y:Math.min(s.prev.y,p.y),w:Math.abs(p.x-s.prev.x)+PLAYER.w+16,h:Math.abs(p.y-s.prev.y)+PLAYER.h};
  const dive=s.id==='fallingStar';
  if(!dive || (age>=180 && !s.landed)) for(const o of g.players.values()) {
    if(s.hits.has(o.id) || !g.isEnemy(p,o) || o.dead || !overlaps(sweep,box(o))) continue;
    if(s.id==='windStep' && s.hits.size) break;
    s.hits.add(o.id);
    const bonus=dive?Math.floor(Math.max(0,p.y-s.startY)/12):0;
    const damage=dive?[18+bonus,28+bonus]:s.id==='windStep'?[8,12]:[45,60];
    hit(g,p,o,t,...damage,s.facing*(s.id==='silentHorizon'?14:2),dive?7:-2,s.id);
  }
  if(dive) {
    if(p.onGround && age>=180 && !s.landed) {
      s.landed=true; s.frame=3; s.until=t+240; p.vx=0;
      const bonus=Math.floor(Math.max(0,p.y-s.startY)/12);
      for(const o of g.players.values()) if(!s.hits.has(o.id) && Math.hypot(o.x-p.x,o.y-p.y)<70) hit(g,p,o,t,6+bonus,10+bonus,s.facing*2,-1,s.id);
      g.fx.push({k:'kaida_impact',id:p.id,x:p.x+PLAYER.w/2,y:p.y+PLAYER.h,f:s.facing,team:p.team});
    }
  } else {
    s.distance+=Math.abs(p.x-s.prev.x);
    if(s.distance>=s.limit || p.x===s.prev.x || p.x<=0 || p.x>=WORLD.w-PLAYER.w) { s.done=true; s.until=t+140; p.vx=0; p.dashUntil=0; }
  }
}
