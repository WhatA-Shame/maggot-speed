import * as THREE from 'three';
import { AICar } from './ai.js';
import { buildCar, CAR_SKINS } from './carModel.js';
import { triggerBalloonCowHit } from './trackExtras.js';
import { clamp, lerp, wrapAngle, mulberry32 } from './util.js';

const _combatBasis = {};
const _cowBurstPos = new THREE.Vector3();

export function getRacerCharType(r) {
  return r?.model?.userData?.skin?.wackyType || 'car';
}

export function racerVel(game, r) {
  if (r.isRemote) {
    return [Math.sin(r.h) * r.s, Math.cos(r.h) * r.s];
  }
  if (r.isPlayer) {
    if (r.tubeMode && game.track?.isTube) {
      const curTube = r.activeBranch || game.track;
      const curD = r.activeBranch ? r.branchD : r.d;
      const b = curTube.tubeBasis(curD, r.theta || 0, _combatBasis);
      const mv = r.s >= 0 ? r.relM : r.relH;
      const vS = Math.cos(mv) * r.s;
      const vTh = -Math.sin(mv) * r.s;
      return [vS * b.Tx + vTh * b.tThetaX, vS * b.Tz + vTh * b.tThetaZ];
    }
    return [Math.sin(r.m) * r.s, Math.cos(r.m) * r.s];
  }
  const seg = r.activeBranch || game.track;
  const segD = r.activeBranch ? r.branchD : r.dist;
  const s = seg.sample(segD, {});
  return [s.tx * r.s + s.rx * r.latV, s.tz * r.s + s.rz * r.latV];
}

export function pushRacer(game, r, px, pz) {
  if (r.isRemote) return;
  if (r.isPlayer) {
    r.x += px;
    r.z += pz;
    if (r.tubeMode && game.track?.isTube) {
      const curTube = r.activeBranch || game.track;
      const p = curTube.project(r.x, r.y, r.z, r.activeBranch ? r.branchHint : r.hint, r.proj);
      if (r.activeBranch) {
        r.branchHint = p.i;
        r.branchD = p.d;
        r.d = r.activeBranch.mainDAtBranchD(p.d);
      } else {
        r.hint = p.i;
        r.d = p.d;
      }
      r.theta = p.theta;
      r.lat = p.lat;
      if (!r.airborne) {
        const b = curTube.tubeBasis(p, p.theta, _combatBasis);
        r.x = b.surfX;
        r.y = b.surfY;
        r.z = b.surfZ;
      }
    }
    return;
  }
  const seg = r.activeBranch || game.track;
  const segD = r.activeBranch ? r.branchD : r.dist;
  const s = seg.sample(segD, {});
  r.lat += px * s.rx + pz * s.rz;
  r.pushD += px * s.tx + pz * s.tz;
}

export function kickRacer(game, r, vx, vz) {
  if (r.isRemote) return;
  if (r.isPlayer) {
    if (r.tubeMode && game.track?.isTube) {
      if (r.airborne) {
        r.vx3 += vx;
        r.vz3 += vz;
        return;
      }
      const curTube = r.activeBranch || game.track;
      const curD = r.activeBranch ? r.branchD : r.d;
      const b = curTube.tubeBasis(curD, r.theta || 0, _combatBasis);
      const dirSign = r.s >= 0 ? 1 : -1;
      const mv = r.s >= 0 ? r.relM : r.relH;
      const curS = Math.cos(mv) * Math.abs(r.s) * dirSign + (vx * b.Tx + vz * b.Tz);
      const curTh = -Math.sin(mv) * Math.abs(r.s) * dirSign + (vx * b.tThetaX + vz * b.tThetaZ);
      const ns = Math.hypot(curS, curTh);
      if (r.s >= 0 && ns > 0.5) {
        r.s = ns;
        r.relM = Math.atan2(-curTh, curS);
        r.m = wrapAngle(b.hd + r.relM);
      }
      return;
    }
    const cx = Math.sin(r.m) * r.s + vx;
    const cz = Math.cos(r.m) * r.s + vz;
    const ns = Math.hypot(cx, cz);
    if (r.s >= 0 && ns > 0.5) {
      r.s = ns;
      r.m = Math.atan2(cx, cz);
    }
    return;
  }
  const seg = r.activeBranch || game.track;
  const segD = r.activeBranch ? r.branchD : r.dist;
  const s = seg.sample(segD, {});
  r.s = Math.max(0, r.s + vx * s.tx + vz * s.tz);
  r.latV += vx * s.rx + vz * s.rz;
}

export function collideRacers(game) {
  const rs = game.racers;
  const R = 3.1;
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (a.resetT > 0 || b.resetT > 0 || a.dungBallT > 0 || b.dungBallT > 0 || a.policeStunned || b.policeStunned || a.guardKnocked || b.guardKnocked) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R * R || Math.abs(a.y - b.y) > (game.track?.isTube ? 3.4 : 2.5)) continue;
      const d = Math.sqrt(d2) || 0.01;
      const nx = dx / d, nz = dz / d;

      // 冲刺/护盾撞上肾结石守卫可以直接把它撞倒
      if (a.isKidneyGuard !== b.isKidneyGuard) {
        const guard = a.isKidneyGuard ? a : b;
        const racer = a.isKidneyGuard ? b : a;
        if (!racer.isPolice && !guard.guardKnocked) {
          const ramming = racer.nitroTime > 0 || racer.smallBoost > 0 || racer.padTime > 0 || racer.shield > 0;
          if (ramming) {
            const gDirX = guard === b ? nx : -nx;
            const gDirZ = guard === b ? nz : -nz;
            knockDownKidneyGuard(game, guard, gDirX, gDirZ, racer);
            racer.s *= 0.94;
            continue;
          }
        }
      }

      const over = R - d;
      const resA = (a.isPolice || a.isKidneyGuard) ? 1 : (a.charStats?.knockResistMult ?? 1);
      const resB = (b.isPolice || b.isKidneyGuard) ? 1 : (b.charStats?.knockResistMult ?? 1);
      const wSum = resA + resB || 2;
      pushRacer(game, a, -nx * over * (resA / wSum), -nz * over * (resA / wSum));
      pushRacer(game, b, nx * over * (resB / wSum), nz * over * (resB / wSum));
      const va = racerVel(game, a);
      const vb = racerVel(game, b);
      const rel = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * nz;
      if (rel < 0) {
        const imp = -rel * 0.5;
        kickRacer(game, a, -nx * imp * resA, -nz * imp * resA);
        kickRacer(game, b, nx * imp * resB, nz * imp * resB);
        if ((a.isPlayer || b.isPlayer) && imp > 3) {
          game.audio.play('crash', imp);
          game.addShake(0.3);
          game.fx.sparks((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.6, (a.z + b.z) / 2, 10);
        }
      }
    }
  }
}

export function spawnPolicePursuers(game, target = game.player) {
  if (!target || !game.track) return;
  const disposeMat = (m) => { if (m && typeof m.dispose === 'function') m.dispose(); };
  const removeCopAt = (idx) => {
    const old = game.racers[idx];
    if (!old) return;
    game.scene?.remove(old.model);
    old.model?.traverse((o) => {
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      if (o.material && !o.isSprite) {
        if (Array.isArray(o.material)) o.material.forEach(disposeMat);
        else disposeMat(o.material);
      }
    });
    game.racers.splice(idx, 1);
  };
  const activeForTarget = game.racers.filter((r) => r.isPolice && r.policeTarget === target && !r.policeStunned && !r.policeGone).length;
  if (activeForTarget >= 2) return;

  const baseSlot = target.isPlayer ? 100 : 120 + (target.slot || 0) * 4;
  const defs = [
    { skinId: 'panda', name: '熊猫警察', side: 1, slot: baseSlot + 1 },
    { skinId: 'bear', name: '狗熊警官', side: -1, slot: baseSlot + 2 },
  ];
  for (const def of defs) {
    const existingIdx = game.racers.findIndex((r) => r.isPolice && r.policeTarget === target && r.policeSkinId === def.skinId);
    if (existingIdx >= 0) {
      const old = game.racers[existingIdx];
      if (!old.policeStunned && !old.policeGone) continue;
      removeCopAt(existingIdx);
    }
    while (game.racers.filter((r) => r.isPolice).length >= 4) {
      let dropIdx = game.racers.findIndex((r) => r.isPolice && (r.policeStunned || r.policeGone));
      if (dropIdx < 0) dropIdx = game.racers.findIndex((r) => r.isPolice && r.policeTarget !== game.player);
      if (dropIdx < 0) dropIdx = game.racers.findIndex((r) => r.isPolice);
      if (dropIdx < 0) break;
      removeCopAt(dropIdx);
    }
    const skin = CAR_SKINS.find((s) => s.id === def.skinId);
    if (!skin) continue;
    const prof = {
      name: def.name,
      style: 'kicker',
      chaseAggro: 1.0,
      kickFreq: 1.0,
      kickCdScale: 0.42,
      driftEager: 0.5,
      smallBoostProb: 0.5,
      nitroEager: 1.0,
      resetReaction: 0.4,
      resetDur: 0.6,
    };
    const model = buildCar(skin, { name: def.name });
    const rnd = mulberry32(((Date.now() & 0xffff) + def.slot) >>> 0);
    const cop = new AICar(game.track, model, prof, 1.25, rnd);
    cop.isPolice = true;
    cop.policeSkinId = def.skinId;
    cop.policeSide = def.side;
    cop.policeTarget = target;
    cop.policeHits = 0;
    cop.policeTargetHits = 0;
    cop.policeChaseTime = 0;
    cop.policeStunned = false;
    cop.slot = def.slot;
    cop.lapTimes = [];
    cop.items = [];
    cop.itemTimer = 999;
    cop.finished = false;
    cop.finishTime = 0;
    cop.stats = { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };
    const spawnDist = (target.progress ?? target.dist ?? 0) - 200;
    cop.reset(spawnDist, def.side * 3.5);
    cop.s = Math.max(48, (target.s || 0) + 24);
    cop.nitroTime = 2.5;
    game.updateProgress(cop, true);
    game.scene?.add(cop.model);
    game.racers.push(cop);
  }
}

export function knockOutPolice(game, cop, hitDirX, hitDirZ) {
  if (cop.policeStunned) return;
  cop.policeHits = 3;
  cop.policeStunned = true;
  cop.policeStunTimer = 0;
  cop.policeFleeDir = cop.lat >= 0 ? 1 : -1;
  cop.policeGone = false;
  cop.nitroTime = 0;
  cop.smallBoost = 0;
  cop.padTime = 0;
  cop.startBoost = 0;
  cop.attackT = 0;
  cop.attackDir = 0;
  cop.spin = 0;
  cop.spinAng = 0;
  cop.s = 0;
  cop.latV = 0;
  const tlx = Math.cos(cop.h), tlz = -Math.sin(cop.h);
  const localPushX = (hitDirX * tlx + hitDirZ * tlz) >= 0 ? 1 : -1;
  cop.model?.userData?.wacky?.触发重创受击(localPushX, 0.9);
  game.fx.heavyHit(cop, hitDirX, hitDirZ);
  game.audio.play('atkPerfect');
  game.addShake(0.72);
  if (cop.policeTarget === game.player) {
    const remaining = game.racers.filter((x) => x.isPolice && x.policeTarget === game.player && !x.policeStunned && !x.policeGone).length;
    game.hud.message('一个警察倒地了', '#ffd23a', true);
    if (remaining === 0) {
      setTimeout(() => {
        if (game.state === 'race') game.hud.message('通缉结束', '#6dff9e', true);
      }, 280);
    }
  }
}

export function registerPoliceHit(game, cop, hitDirX, hitDirZ) {
  cop.policeHits = (cop.policeHits || 0) + 1;
  if (cop.policeHits >= 3) {
    knockOutPolice(game, cop, hitDirX, hitDirZ);
  } else {
    game.audio.play('atkHit');
    game.addShake(0.32);
  }
}

function tintKidneyStoneModel(model) {
  const seen = new Set();
  const tintMat = (m) => {
    if (!m || seen.has(m)) return;
    seen.add(m);
    if (m.bumpMap) {
      // 小肥石的花岗岩肌躯与石块改染成黄褐色肾结石质感，保留金发与红唇
      m.color.setHex(0xdcb056);
      if (m.emissive) {
        m.emissive.setHex(0x3a2508);
        m.emissiveIntensity = 0.28;
      }
      return;
    }
    if (!m.color || m.map) return;
    const hex = m.color.getHex();
    if (hex === 0x5c626c) m.color.setHex(0xa87c32);
    else if (hex === 0x464a52) m.color.setHex(0x75521d);
    else if (hex === 0x9498a0) m.color.setHex(0xc99f54);
    else if (hex === 0x3a3e46) m.color.setHex(0x6b4c1e);
  };
  model.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(tintMat);
      else tintMat(o.material);
    }
  });
}

export function spawnKidneyGuards(game) {
  const specs = game.map?.track?.kidneyGuards;
  const track = game.track;
  if (!track || !track.isTube || !Array.isArray(specs) || !specs.length) return;
  const stoneSkin = CAR_SKINS.find((s) => s.id === 'stone');
  if (!stoneSkin) return;

  for (let i = 0; i < specs.length; i++) {
    const cfg = specs[i];
    const homeD = typeof cfg.d === 'number'
      ? ((cfg.d % track.length) + track.length) % track.length
      : (((cfg.f ?? 0.2) % 1) + 1) % 1 * track.length;
    const localR = track.tubeRadiusAt(homeD);
    const homeTheta = cfg.theta ?? (i % 2 === 0 ? 0.24 : -0.24);
    const homeLat = clamp(homeTheta * localR, -(localR * 0.72), localR * 0.72);

    const model = buildCar(stoneSkin, { name: null });
    tintKidneyStoneModel(model);
    if (model.userData?.root) model.userData.root.scale.setScalar(1.06);

    const prof = {
      name: '',
      style: 'kicker',
      chaseAggro: 1.0,
      kickFreq: 1.0,
      kickCdScale: 0.55,
      driftEager: 0.35,
      smallBoostProb: 0,
      nitroEager: 0,
      resetReaction: 0.6,
      resetDur: 0.6,
    };
    const rnd = mulberry32(4100 + i * 97);
    const guard = new AICar(track, model, prof, 0.92, rnd);
    guard.isKidneyGuard = true;
    guard.guardIdx = i;
    guard.guardHomeD = homeD;
    guard.guardHomeLat = homeLat;
    guard.guardState = 'idle';
    guard.guardTarget = null;
    guard.guardSide = i % 2 === 0 ? 1 : -1;
    guard.guardChaseT = 0;
    guard.guardHitsOnTarget = 0;
    guard.guardPostHitT = 0;
    guard.guardCooldown = 0;
    guard.guardKnocked = false;
    guard.guardKnockT = 0;
    guard.guardKnockVelD = 0;
    guard.guardFallDir = i % 2 === 0 ? 1 : -1;
    guard.guardGetupT = 0;
    guard.slot = 200 + i;
    guard.lapTimes = [];
    guard.items = [];
    guard.itemTimer = 999;
    guard.finished = false;
    guard.finishTime = 0;
    guard.stats = { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };
    guard.reset(homeD, homeLat);
    guard.s = 0;
    game.updateProgress(guard, true);
    game.scene?.add(guard.model);
    game.racers.push(guard);
  }
}

export function knockDownKidneyGuard(game, guard, hitDirX, hitDirZ, attacker = null) {
  if (!guard || guard.guardKnocked) return;
  guard.guardKnocked = true;
  guard.guardState = 'knocked';
  guard.guardKnockT = 0;
  guard.guardGetupT = 0;
  guard.guardTarget = null;
  guard.guardPostHitT = 0;
  guard.nitroTime = 0;
  guard.smallBoost = 0;
  guard.padTime = 0;
  guard.startBoost = 0;
  guard.attackT = 0;
  guard.attackDir = 0;
  guard.spin = 0;
  guard.spinAng = 0;
  guard.s = 0;
  guard.latV = 0;
  const tlx = Math.cos(guard.h), tlz = -Math.sin(guard.h);
  const localPushX = (hitDirX * tlx + hitDirZ * tlz) >= 0 ? 1 : -1;
  guard.guardFallDir = localPushX;
  guard.guardKnockVelD = ((attacker?.s ?? 20) >= 0 ? 1 : -1) * 14;
  guard.model?.userData?.wacky?.触发重创受击(localPushX, 0.9);
  game.fx.heavyHit(guard, hitDirX, hitDirZ);
  game.fx.sparks(guard.x, guard.y + 1.0, guard.z, 22);
  if (attacker?.isPlayer) {
    game.audio.play('atkPerfect');
    game.addShake(0.58);
  } else {
    game.sfx('atkPerfect', guard);
  }
}

export function resolveAttacks(game, dt) {
  const rs = game.racers;
  const isTube = !!game.track?.isTube;
  if (game.state === 'race') {
    for (const r of rs) {
      if (r.isPlayer || r.isRemote || (game.isNetRace && !game.netIsHost)) continue;
      if (r.isKidneyGuard && (r.guardState !== 'chasing' || r.guardKnocked || (r.guardHitsOnTarget || 0) >= 1)) continue;
      const prof = r.profile;
      const isEnforcer = r.isPolice || r.isKidneyGuard;
      const speedMin = isEnforcer ? 0 : prof?.style === 'kicker' ? 7 : 12;
      if (r.finished || r.policeStunned || r.guardKnocked || r.dungBallT > 0 || r.attackCd > 0 || r.attackT > 0 || r.spin > 0 || r.resetT > 0 || (!isEnforcer && Math.abs(r.s) < speedMin)) continue;
      const fx = Math.sin(r.h), fz = Math.cos(r.h);
      const lx = Math.cos(r.h), lz = -Math.sin(r.h);
      const isKicker = isEnforcer || prof?.style === 'kicker';
      const reachMult = isEnforcer ? 1 : (r.charStats?.reachMult ?? 1);
      const fwdLim = isEnforcer ? 4.3 : (isKicker ? 3.1 : 2.8) * reachMult;
      const latMin = isEnforcer ? 0.5 : isKicker ? 1.2 : 1.6;
      const latMax = isEnforcer ? 5.4 : (isKicker ? 4.6 : 4.3) * reachMult;
      const kickFreq = prof?.kickFreq ?? 0.5;
      const atkProb = (r.isPolice ? 20.0 : r.isKidneyGuard ? 16.0 : isKicker ? (4.6 + r.skill * 3.4) : (0.55 + r.skill * 0.45) * (0.4 + kickFreq * 1.2)) * dt;
      const yLim = (isTube || isEnforcer) ? 3.6 : 2.4;
      for (const t of rs) {
        if (t === r || t.finished || t.resetT > 0 || t.dungBallT > 0 || t.policeStunned || t.guardKnocked || Math.abs(t.y - r.y) > yLim) continue;
        if (r.isPolice && t !== r.policeTarget) continue;
        if (r.isKidneyGuard && (t.isKidneyGuard || t.isPolice || (r.guardTarget && t !== r.guardTarget))) continue;
        if (!r.isPolice && t.isPolice) continue;
        if (!isEnforcer && t.isKidneyGuard && t.guardTarget !== r) continue;
        const dx = t.x - r.x, dz = t.z - r.z;
        const fwd = dx * fx + dz * fz;
        const lat = dx * lx + dz * lz;
        if (Math.abs(fwd) < fwdLim && Math.abs(lat) >= latMin && Math.abs(lat) <= latMax) {
          if (Math.random() < atkProb) {
            if (r.startAttack(lat >= 0 ? 1 : -1)) game.sfx('atkSwing', r);
            break;
          }
        }
      }
    }
  }

  for (const r of rs) {
    if (r.isRemote || (game.isNetRace && !game.netIsHost && !r.isPlayer)) continue;
    if (r.attackT < 0.16 || r.attackT > 0.34 || r.spin > 0 || r.resetT > 0 || r.dungBallT > 0 || r.policeStunned || r.guardKnocked) continue;
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    const lx = Math.cos(r.h), lz = -Math.sin(r.h);
    const hitDirX = lx * r.attackDir;
    const hitDirZ = lz * r.attackDir;
    const isEnforcer = r.isPolice || r.isKidneyGuard;
    const reachMult = isEnforcer ? 1 : (r.charStats?.reachMult ?? 1);
    const atkMult = r.isPolice ? 1 : r.isKidneyGuard ? 0.85 : (r.charStats?.atkPowerMult ?? 1);
    const sideMax = 5.0 * reachMult;
    const fwdMax = (isEnforcer ? 3.2 : 2.8) * reachMult;
    const yLimHit = isTube ? 3.8 : 2.6;

    for (const t of rs) {
      if (t === r || r.attackHit.has(t) || t.resetT > 0 || t.dungBallT > 0 || t.policeStunned || t.guardKnocked || Math.abs(t.y - r.y) > yLimHit) continue;
      if (r.isPolice && t !== r.policeTarget) continue;
      if (r.isKidneyGuard && (t.isKidneyGuard || t.isPolice)) continue;
      const dx = t.x - r.x, dz = t.z - r.z;
      const fwd = dx * fx + dz * fz;
      const side = (dx * lx + dz * lz) * r.attackDir;
      if (side < 0.5 || side > sideMax || Math.abs(fwd) > fwdMax) continue;

      r.attackHit.add(t);
      const defResist = (t.isPolice || t.isKidneyGuard) ? 1 : (t.charStats?.knockResistMult ?? 1);

      if (t.attackT > 0.01 && t.attackT < 0.40 && !t.attackHit.has(r)) {
        t.attackHit.add(r);
        const dist = Math.hypot(dx, dz) || 1;
        const nx = dx / dist, nz = dz / dist;
        const tAtk = t.isPolice ? 1 : t.isKidneyGuard ? 0.85 : (t.charStats?.atkPowerMult ?? 1);
        const rRes = (r.isPolice || r.isKidneyGuard) ? 1 : (r.charStats?.knockResistMult ?? 1);
        if (!r.isPolice && !r.isKidneyGuard) {
          const rScale = tAtk * rRes;
          pushRacer(game, r, -nx * 1.05 * rScale, -nz * 1.05 * rScale);
          kickRacer(game, r, -nx * 15 * rScale, -nz * 15 * rScale);
          r.attackedT = 0.85; r.attackedKind = 'normal'; r.attackedBy = t;
        }
        if (!t.isPolice && !t.isKidneyGuard) {
          const tScale = atkMult * defResist;
          pushRacer(game, t, nx * 1.05 * tScale, nz * 1.05 * tScale);
          kickRacer(game, t, nx * 15 * tScale, nz * 15 * tScale);
          t.attackedT = 0.85; t.attackedKind = 'normal'; t.attackedBy = r;
          if (game.isNetRace && t.isRemoteHuman && (r.isPlayer || game.netIsHost) && game.net) {
            game.net.sendHit(t.netId, 'kick', false, nx * 0.7, nz * 0.7);
          }
        }
        if (r.isKidneyGuard) { r.guardHitsOnTarget = (r.guardHitsOnTarget || 0) + 1; r.guardPostHitT = 0.42; }
        if (t.isKidneyGuard) { t.guardHitsOnTarget = (t.guardHitsOnTarget || 0) + 1; t.guardPostHitT = 0.42; }
        game.fx.sparks((r.x + t.x) * 0.5, (r.y + t.y) * 0.5 + 1.0, (r.z + t.z) * 0.5, 22);
        if (r.isPlayer || t.isPlayer) {
          if (!r.isKidneyGuard && !t.isKidneyGuard) game.hud.message('互相攻击！', '#ffd23a');
          game.audio.play('atkClash');
          game.addShake(0.55);
        } else {
          game.sfx('atkClash', r);
        }
        continue;
      }

      // 车手挥拳/脚直接打中肾结石守卫：一击放倒它（不弹多余小字）
      if (t.isKidneyGuard && !t.guardKnocked) {
        if (r.isPlayer) r.stats.attack = (r.stats.attack || 0) + 1;
        knockDownKidneyGuard(game, t, hitDirX, hitDirZ, r);
        continue;
      }

      const perfMin = 2.3 * (0.55 + 0.45 * reachMult);
      const perfMax = 3.8 * reachMult;
      const perfFwd = 1.7 * Math.max(0.75, reachMult);
      const perfect = r.isPolice ? true : (side >= perfMin && side <= perfMax && Math.abs(fwd) <= perfFwd);
      const knockScale = r.isPolice ? defResist : (atkMult * defResist);
      const pushDist = (perfect ? 1.65 : 0.85) * knockScale;
      const knockImp = (perfect ? 28 : 15) * knockScale;
      pushRacer(game, t, hitDirX * pushDist, hitDirZ * pushDist);
      kickRacer(game, t, hitDirX * knockImp, hitDirZ * knockImp);
      if (game.isNetRace && t.isRemoteHuman && (r.isPlayer || game.netIsHost) && game.net) {
        game.net.sendHit(t.netId, 'kick', perfect, hitDirX, hitDirZ);
      }
      t.attackedT = (perfect ? 1.2 : 0.95) * clamp(0.72 + 0.28 * knockScale, 0.65, 1.4);
      t.attackedKind = perfect ? 'perfect' : 'normal';
      t.attackedBy = r;
      if (r.isPolice && t === r.policeTarget) r.policeTargetHits = (r.policeTargetHits || 0) + 1;
      if (r.isKidneyGuard) {
        r.guardHitsOnTarget = (r.guardHitsOnTarget || 0) + 1;
        r.guardPostHitT = 0.45;
      }
      if (!t.isPlayer && !t.isPolice && !t.isKidneyGuard && !r.isKidneyGuard) t.grudgeTarget = r;
      game.fx.sparks(t.x, t.y + 1.0, t.z, perfect ? 32 : 14);

      if (perfect) {
        const tlx = Math.cos(t.h), tlz = -Math.sin(t.h);
        const localPushX = (hitDirX * tlx + hitDirZ * tlz) >= 0 ? 1 : -1;
        t.model?.userData?.wacky?.触发重创受击(localPushX, 0.72);
        game.fx.heavyHit(t, hitDirX, hitDirZ);
      }

      if (r.isPlayer) {
        r.stats.attack = (r.stats.attack || 0) + 1;
        if (t.isPolice && !t.policeStunned) {
          if (perfect) r.stats.perfectAtk = (r.stats.perfectAtk || 0) + 1;
          registerPoliceHit(game, t, hitDirX, hitDirZ);
        } else if (perfect) {
          r.stats.perfectAtk = (r.stats.perfectAtk || 0) + 1;
          game.hud.message('重创！', '#ff5fa8');
          game.audio.play('atkPerfect');
          game.addShake(0.72);
        } else {
          game.hud.message('捣乱！', '#ffd23a');
          game.audio.play('atkHit');
          game.addShake(0.25);
        }
      }
      if (t.isPlayer) {
        if (t.drifting) t.endDrift(false);
        if (!r.isKidneyGuard) game.hud.message(perfect ? '惨遭重创！' : '对方动手了！', '#ff4b4b');
        game.hud.flash();
        game.addShake(perfect ? 0.78 : 0.42);
        game.audio.play(perfect ? 'atkPerfect' : 'atkHit');
      } else if (!r.isPlayer) {
        game.sfx(perfect ? 'atkPerfect' : 'atkHit', t);
      }
    }
  }

  const cows = game.track?.balloonCows;
  if (game.state === 'race' && cows && cows.length) {
    for (const r of rs) {
      if (r.isPlayer || r.isRemote || (game.isNetRace && !game.netIsHost) || r.isPolice || r.finished || r.policeStunned || r.attackCd > 0 || r.attackT > 0 || r.spin > 0 || r.resetT > 0 || Math.abs(r.s) < 6) continue;
      const rfx = Math.sin(r.h), rfz = Math.cos(r.h);
      const rlx = Math.cos(r.h), rlz = -Math.sin(r.h);
      for (const cow of cows) {
        if (cow.hitCd > 0) continue;
        const dx = cow.bellyX - r.x, dz = cow.bellyZ - r.z;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ > 10.2 || Math.abs((r.y + 1.2) - cow.bellyY) > 7.2) continue;
        const fwdDot = dx * rfx + dz * rfz;
        if (fwdDot < -2.2 || fwdDot > 6.5) continue;
        const latDot = dx * rlx + dz * rlz;
        if (Math.abs(latDot) < 2.0) continue;
        const eager = r.cowDecisionWant && r.cowDecisionIdx === cow.idx;
        const swingProb = (eager ? 14.0 : (1.5 + (r.cowKickRate ?? 0.3) * 3.8)) * dt;
        if (Math.random() < swingProb) {
          if (r.startAttack(latDot >= 0 ? 1 : -1)) game.sfx('atkSwing', r);
          break;
        }
      }
    }

    for (const r of rs) {
      if (!r || r.isRemote || (game.isNetRace && !game.netIsHost && !r.isPlayer) || r.isPolice || r.finished || r.policeStunned || r.attackT <= 0.08 || r.attackT >= 0.44 || r.spin > 0 || r.resetT > 0) continue;
      const rlx = Math.cos(r.h), rlz = -Math.sin(r.h);
      for (const cow of cows) {
        if (cow.hitCd > 0 || r.attackHit.has(cow)) continue;
        const dx = cow.bellyX - r.x, dz = cow.bellyZ - r.z;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ > 10.5 || Math.abs((r.y + 1.2) - cow.bellyY) > 7.5) continue;
        const sideDot = (dx * rlx + dz * rlz) * r.attackDir;
        if (sideDot < -1.5 && distXZ >= 6.0) continue;

        r.attackHit.add(cow);
        triggerBalloonCowHit(cow);
        if (r.isPlayer) {
          game.audio.play('cowBellyHit');
          setTimeout(() => { if (game.state === 'race') game.audio.play('cowCry'); }, 140);
          game.addShake(0.45);
        } else {
          game.sfx('cowBellyHit', r);
          setTimeout(() => { if (game.state === 'race') game.sfx('cowCry', r); }, 140);
        }
        game.fx.sparks(cow.bellyX, cow.bellyY, cow.bellyZ, 28);
        game.fx.burst(cow.bellyX, cow.bellyY, cow.bellyZ, 0xff9ad5);
        if (game.items && (game.itemMode || game.map?.freeRoam)) {
          const rank = Math.max(1, (game.standings?.indexOf(r) ?? 0) + 1);
          const total = game.standings?.length || 1;
          game.items.spawnBellyBurstDrops(r, _cowBurstPos.set(cow.bellyX, cow.bellyY, cow.bellyZ), rank, total);
        }
      }
    }
  }

  for (const r of rs) {
    if (!r.wallHit) continue;
    r.wallHit = false;
    if (r.attackedT <= 0) continue;
    const kind = r.attackedKind;
    const by = r.attackedBy;
    r.attackedT = 0;
    r.attackedBy = null;
    if (r.isPolice || r.isKidneyGuard) {
      if (!r.policeStunned && !r.guardKnocked) r.slowTime = Math.max(r.slowTime, 0.45);
      continue;
    }
    const stunRes = r.charStats?.stunResistMult ?? 1;
    if (kind === 'perfect') {
      r.spin = 1.0 * stunRes;
      r.s *= lerp(0.35, 0.55, clamp(1 - stunRes, 0, 1));
      if (r.isPlayer) {
        r.endDrift(false);
        if (!by?.isKidneyGuard) game.hud.message('撞墙打晕了！', '#ff4b4b');
        game.hud.flash();
        game.addShake(0.8);
      } else if (by && by.isPlayer) {
        game.hud.message('把人踹晕墙上了！', '#ff5fa8', true);
      }
      game.sfx('banana', r);
    } else {
      r.slowTime = Math.max(r.slowTime, 1.8 * stunRes);
      r.s *= lerp(0.65, 0.78, clamp(1 - stunRes, 0, 1));
      if (r.isPlayer) {
        if (!by?.isKidneyGuard) game.hud.message('撞墙减速了！', '#ff9a1f');
        game.addShake(0.42);
      } else if (by && by.isPlayer) {
        game.hud.message('把人踹墙上了！', '#ffd23a', true);
      }
      game.sfx('crash', r);
    }
  }
}

export function applyRacerHit(game, r, kind, hitDir = null) {
  if (r.isRemote) return;
  if (r.isPolice) {
    if (kind === 'missile' && !r.policeStunned) {
      const dx = hitDir?.x ?? Math.cos(r.h);
      const dz = hitDir?.z ?? -Math.sin(r.h);
      knockOutPolice(game, r, dx, dz);
      game.sfx('boom', r);
    }
    return;
  }
  if (r.isKidneyGuard) {
    if (!r.guardKnocked) {
      const dx = hitDir?.x ?? Math.cos(r.h);
      const dz = hitDir?.z ?? -Math.sin(r.h);
      knockDownKidneyGuard(game, r, dx, dz);
      game.sfx(kind === 'missile' ? 'boom' : 'banana', r);
    }
    return;
  }
  if (r.shield > 0) {
    r.shield = 0;
    game.sfx('shield', r);
    if (r.isPlayer) game.hud.message('天使护体!', '#ffe28a', true);
    return;
  }
  const stunRes = r.charStats?.stunResistMult ?? 1;
  const knockRes = r.charStats?.knockResistMult ?? 1;
  r.spin = (kind === 'missile' ? 1.3 : 1.0) * stunRes;
  r.s *= lerp(0.35, 0.55, clamp(1 - stunRes, 0, 1));
  if (kind === 'missile') {
    r.airborne = true;
    r.vy = 8 * clamp(0.6 + 0.4 * knockRes, 0.5, 1.2);
  }
  if (r.isPlayer) {
    r.endDrift(false);
    game.hud.message(kind === 'missile' ? '被导弹击中!' : '踩到香蕉皮!', '#ff4b4b');
    game.hud.flash();
    game.setShake(0.8);
  }
  game.sfx(kind === 'missile' ? 'boom' : 'banana', r);
}

export function applyIncomingNetHit(game, msg) {
  const P = game.player;
  if (!P || P.resetT > 0 || P.dungBallT > 0 || P.finished) return;
  if (msg.kind === 'kick') {
    const perfect = !!msg.perfect;
    const defResist = P.charStats?.knockResistMult ?? 1;
    const pushDist = (perfect ? 1.65 : 0.85) * defResist;
    const knockImp = (perfect ? 28 : 15) * defResist;
    const dx = Number(msg.dx) || 0;
    const dz = Number(msg.dz) || 0;
    pushRacer(game, P, dx * pushDist, dz * pushDist);
    kickRacer(game, P, dx * knockImp, dz * knockImp);
    P.attackedT = (perfect ? 1.2 : 0.95) * clamp(0.72 + 0.28 * defResist, 0.65, 1.4);
    P.attackedKind = perfect ? 'perfect' : 'normal';
    P.attackedBy = game.racers.find((x) => x.netId === msg.fromId) || null;
    if (P.drifting) P.endDrift(false);
    game.fx.sparks(P.x, P.y + 1.0, P.z, perfect ? 32 : 14);
    if (perfect) {
      const tlx = Math.cos(P.h), tlz = -Math.sin(P.h);
      const localPushX = (dx * tlx + dz * tlz) >= 0 ? 1 : -1;
      P.model?.userData?.wacky?.触发重创受击?.(localPushX, 0.72);
      game.fx.heavyHit(P, dx, dz);
    }
    game.hud.message(perfect ? '惨遭重创！' : '对方动手了！', '#ff4b4b');
    game.hud.flash();
    game.addShake(perfect ? 0.78 : 0.35);
    game.audio.play(perfect ? 'atkPerfect' : 'atkHit');
    return;
  }
  applyRacerHit(game, P, msg.kind, { x: Number(msg.dx) || 0, z: Number(msg.dz) || 0 });
}
