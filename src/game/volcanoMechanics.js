import * as THREE from 'three';
import { TUNE } from './vehicle.js';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _samp = {};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function wrapD(track, d) {
  const L = track.length || 1;
  let r = d % L;
  if (r < 0) r += L;
  return r;
}

function resolveD(track, cfg) {
  if (Array.isArray(cfg.at)) return wrapD(track, track.dAt(cfg.at[0], cfg.at[1]));
  return wrapD(track, (cfg.sFrac ?? 0) * (track.length || 1));
}

function evalCubicBezier(out, p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.set(
    uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
  );
  return out;
}

function isRacerInactive(r) {
  return !r || r.resetT > 0 || r.trainAirT > 0 || r.policeGone || r.isKidneyGuard;
}

function playVolcanoSfx(ctx, name, racer, worldX, worldZ) {
  if (!ctx?.audio) return;
  if (racer?.isPlayer) {
    ctx.audio.play(name);
    return;
  }
  const pl = ctx.player;
  if (!pl) return;
  const px = worldX ?? racer?.x ?? pl.x;
  const pz = worldZ ?? racer?.z ?? pl.z;
  if (Math.hypot(px - pl.x, pz - pl.z) < 175) {
    if (racer && ctx.sfx) ctx.sfx(name, racer);
    else ctx.audio.play(name);
  }
}

function triggerAiBlastTumble(r, dur, strength = 1.0) {
  if (!r || r.isPlayer) return;
  r.blastTumbleT = Math.max(r.blastTumbleT || 0, dur);
  r.blastTumbleMax = Math.max(r.blastTumbleMax || dur, dur);
  const s1 = (Math.random() < 0.5 ? 1 : -1);
  const s2 = (Math.random() < 0.5 ? 1 : -1);
  r.blastTumbleVel = {
    x: s1 * (7.5 + Math.random() * 5.0) * strength,
    y: (Math.random() - 0.5) * 9.0 * strength,
    z: s2 * (6.8 + Math.random() * 5.2) * strength,
  };
  if (!r.blastTumbleAng) r.blastTumbleAng = { x: 0, y: 0, z: 0 };
}

function createLavaSlimeModel(scale = 1.0) {
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  // Translucent glossy molten-orange jelly dome
  const jellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5a12,
    emissive: 0xff3b00,
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.86,
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x180a08 });
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xffaa2b });

  const body = new THREE.Group();
  grp.add(body);

  // Chubby flat-bottomed slime blob
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), jellyMat);
  dome.scale.set(1.16, 0.86, 1.12);
  dome.position.y = 0.40;
  body.add(dome);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, 0.16, 16), jellyMat);
  skirt.position.y = 0.09;
  body.add(skirt);

  // Glowing golden inner magma heart
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), coreMat);
  core.position.set(0, 0.36, 0);
  body.add(core);

  // Cute lava-drop crest tuft on top
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.30, 8), jellyMat);
  tuft.position.set(0, 0.92, -0.04);
  tuft.rotation.x = -0.18;
  body.add(tuft);
  const tuftTip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), coreMat);
  tuftTip.position.set(0, 1.05, -0.07);
  body.add(tuftTip);

  // Cute shiny eyes + white highlights + rosy glowing cheeks
  const eyeGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const hiGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const cheekGeo = new THREE.SphereGeometry(0.085, 8, 6);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(sx * 0.20, 0.45, 0.52);
    eye.scale.set(0.95, 1.15, 0.65);
    body.add(eye);

    const hi = new THREE.Mesh(hiGeo, sparkMat);
    hi.position.set(sx * 0.17, 0.49, 0.575);
    body.add(hi);

    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.position.set(sx * 0.34, 0.35, 0.45);
    cheek.scale.set(1.1, 0.62, 0.55);
    body.add(cheek);
  }

  // Happy tiny U-smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 6, 10, Math.PI), eyeMat);
  smile.position.set(0, 0.34, 0.56);
  smile.rotation.z = Math.PI;
  body.add(smile);

  grp.userData = { body, core, jellyMat };
  return grp;
}

// 每种角色的专属头顶绑定骨骼与实测贴合偏移（直接挂在实际动画骨骼上，彻底消除悬空与错位）
const HEAD_SLIME_RIGS = {
  frog: { bone: '躯干肉体组', pos: [0, 1.13, -0.06], scale: 0.68 },
  mannequin: { bone: '头部', pos: [0, 0.69, 0.01], scale: 0.60 },
  box: { bone: '箱体组', pos: [0, 1.73, 0.02], scale: 0.74 },
  scallion: { bone: '叶发根', pos: [0, 0.24, 0.09], scale: 0.60 },
  maggot: { maggotBoneIdx: 5, bone: '蛆体组', pos: [0, 0.69, 0.0], fallbackPos: [0, 0.78, 0.32], scale: 0.64 },
  slime: { bone: '史莱姆组', pos: [0, 1.09, 0.30], scale: 0.68, trackFaceZ: true },
  monkey: { bone: '头部组', pos: [0, 0.49, 0.03], scale: 0.58 },
  mushroom: { bone: '骨_帽', pos: [0, 0.88, 0.0], scale: 0.76 },
  cow: { bone: '牛头枢', pos: [0, 0.22, 0.03], scale: 0.48 },
  stone: { bone: '石脑枢', pos: [0, 0.53, 0.0], scale: 0.66 },
  kangaroo: { bone: '头部枢', pos: [0, 0.39, 0.02], scale: 0.56 },
  panda: { bone: '头部枢', pos: [0, 0.51, 0.02], scale: 0.56 },
  bear: { bone: '头部枢', pos: [0, 0.51, 0.02], scale: 0.56 },
};

function resolveHeadSlimeHost(r) {
  const root = r.model.userData?.root || r.model;
  const wacky = r.model.userData?.wacky;
  const wType = r.model.userData?.skin?.wackyType;
  if (wacky && wType && HEAD_SLIME_RIGS[wType]) {
    const rig = HEAD_SLIME_RIGS[wType];
    if (rig.maggotBoneIdx != null) {
      const skBones = wacky.蛆体网格?.skeleton?.bones;
      if (skBones && skBones[rig.maggotBoneIdx]) {
        return { host: skBones[rig.maggotBoneIdx], pos: rig.pos, scale: rig.scale, rig };
      }
      const fallbackHost = wacky[rig.bone] || root;
      return { host: fallbackHost, pos: rig.fallbackPos || rig.pos, scale: rig.scale, rig };
    }
    const targetBone = wacky[rig.bone];
    if (targetBone && targetBone.isObject3D) {
      return { host: targetBone, pos: rig.pos, scale: rig.scale, rig };
    }
  }
  return { host: root, pos: [0, 1.18, 0.05], scale: 0.72, rig: null };
}

function ensureHeadLavaSlime(r) {
  if (!r || !r.model) return null;
  if (r._headLavaSlime) return r._headLavaSlime;
  const { host, pos, scale, rig } = resolveHeadSlimeHost(r);
  const pet = createLavaSlimeModel(scale);
  pet.position.set(pos[0], pos[1], pos[2]);
  pet.userData.basePos = pos;
  pet.userData.rig = rig;
  pet.visible = false;
  host.add(pet);
  r._headLavaSlime = pet;
  return pet;
}

export function tryConsumeLavaSlimeShield(r, ctx) {
  if (!r || !r.lavaSlimeShield) return false;
  r.lavaSlimeShield = false;
  r.explodeGraceT = Math.max(r.explodeGraceT || 0, 1.65);
  if (r._headLavaSlime) r._headLavaSlime.visible = false;
  ctx?.fx?.boostBurst?.(r, 0xff9a22);
  ctx?.fx?.sparks?.(r.x, r.y + 1.8, r.z, 28);
  if (ctx?.fx?.smoke) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fx.smoke.emit(
        r.x, r.y + 1.6, r.z,
        Math.cos(a) * 9, 5 + Math.random() * 6, Math.sin(a) * 9,
        0.7, 1.2, 3.8,
        1.0, 0.56, 0.14, 0.9, -1.2, 0.92
      );
    }
  }
  playVolcanoSfx(ctx, 'shield', r, r.x, r.z);
  if (r.isPlayer) {
    ctx?.addShake?.(0.28);
    ctx?.hud?.message?.('熔岩宝宝挡住了大爆炸', '#ffaa28', true);
  }
  return true;
}

function applySpinOrKnockback(r, ex, ez, radius, ctx, strong = false) {
  if (isRacerInactive(r)) return;
  if ((r.explodeGraceT || 0) > 0) return;
  const dx = r.x - ex;
  const dz = r.z - ez;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;

  if (tryConsumeLavaSlimeShield(r, ctx)) return;

  if ((r.shield || 0) > 0) {
    r.shield = 0;
    r.explodeGraceT = 1.25;
    ctx?.fx?.sparks?.(r.x, r.y + 1, r.z, 14);
    playVolcanoSfx(ctx, 'shield', r, r.x, r.z);
    return;
  }

  const f = 1 - d / radius;
  const nx = d > 0.05 ? dx / d : Math.sin(r.h || 0);
  const nz = d > 0.05 ? dz / d : Math.cos(r.h || 0);
  const knockRes = r.charStats?.knockResistMult ?? 1;
  const stunRes = r.charStats?.stunResistMult ?? 1;
  const cliffBoost = (r.y > 24 && f > 0.25) ? 1.55 : 1.0;

  if (ctx?.pushRacer) {
    ctx.pushRacer(r, nx * (strong ? 4.4 : 2.9) * f * knockRes * cliffBoost, nz * (strong ? 4.4 : 2.9) * f * knockRes * cliffBoost);
  } else {
    r.x += nx * f * (strong ? 4.2 : 2.8) * cliffBoost;
    r.z += nz * f * (strong ? 4.2 : 2.8) * cliffBoost;
  }

  if (r.isPlayer) {
    if (f > 0.32) {
      r.spin = Math.max(r.spin || 0, (strong ? 0.92 : 0.72) * stunRes);
      r.s *= strong ? 0.50 : 0.64;
      r.vy = Math.max(r.vy || 0, (strong ? 10.5 : 7.2) * f + 3.2);
      r.airborne = true;
      r.blastAirLockT = Math.max(r.blastAirLockT || 0, strong ? 3.5 : 2.5);
      r.endDrift?.(false);
      r.explodeGraceT = 1.45;
      ctx?.addShake?.(strong ? 0.68 : 0.45);
      ctx?.hud?.flash?.();
    } else {
      r.s *= 0.85;
      r.vy = Math.max(r.vy || 0, 4.2 * f + 1.4);
      r.airborne = true;
      r.blastAirLockT = Math.max(r.blastAirLockT || 0, 1.8);
      r.explodeGraceT = 0.85;
      ctx?.addShake?.(0.28);
    }
  } else {
    r.vy = Math.max(r.vy || 0, (strong ? 14.5 : 10.2) * f + 3.8);
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, strong ? 3.5 : 2.5);
    r.aiRefuelStation = null;
    if (f > 0.26) {
      r.spin = Math.max(r.spin || 0, (strong ? 1.15 : 0.88) * stunRes);
      r.s *= strong ? 0.38 : 0.55;
      r.explodeGraceT = 1.45;
      triggerAiBlastTumble(r, strong ? 1.25 : 0.90, strong ? 1.1 : 0.85);
    } else {
      r.s *= 0.78;
      r.explodeGraceT = 0.85;
    }
  }
}

function applyTankerBlast(track, r, ex, ez, ctx) {
  if (isRacerInactive(r)) return;
  if ((r.explodeGraceT || 0) > 0) return;
  const radius = 22.0;
  const dx = r.x - ex;
  const dz = r.z - ez;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;

  if (tryConsumeLavaSlimeShield(r, ctx)) return;

  if ((r.shield || 0) > 0) {
    r.shield = 0;
    r.explodeGraceT = 1.35;
    ctx?.fx?.sparks?.(r.x, r.y + 1.2, r.z, 20);
    playVolcanoSfx(ctx, 'shield', r, r.x, r.z);
    return;
  }

  const f = clamp(1 - d / radius, 0.22, 1.0);
  const nx = d > 0.05 ? dx / d : Math.sin(r.h || 0);
  const nz = d > 0.05 ? dz / d : Math.cos(r.h || 0);
  const knockRes = r.charStats?.knockResistMult ?? 1;
  const stunRes = r.charStats?.stunResistMult ?? 1;
  const cliffBoost = (r.y > 24 && f > 0.25) ? 1.35 : 1.0;

  const upVy = (19.5 + 10.0 * f) * clamp(knockRes, 0.85, 1.25);
  const horizSpd = (22.0 + 16.0 * f) * knockRes * cliffBoost;

  if (r.isPlayer) {
    if (ctx?.pushRacer) {
      ctx.pushRacer(r, nx * 1.8 * f, nz * 1.8 * f);
    } else {
      r.x += nx * 1.8 * f;
      r.z += nz * 1.8 * f;
    }
    r.vy = Math.max(r.vy || 0, upVy);
    r.blastVx = (r.blastVx || 0) + nx * horizSpd;
    r.blastVz = (r.blastVz || 0) + nz * horizSpd;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 4.8);
    r.spin = Math.max(r.spin || 0, (1.1 + 0.3 * f) * stunRes);
    r.s *= 0.42;
    r.endDrift?.(false);
    r.explodeGraceT = 1.65;
    ctx?.addShake?.(1.15);
    ctx?.hud?.flash?.();
  } else {
    const pt = track?.sample ? track.sample(r.d || 0, _samp) : null;
    const alongDot = pt ? (nx * pt.tx + nz * pt.tz) : 0;
    const latDot = pt ? (nx * pt.rx + nz * pt.rz) : (Math.random() < 0.5 ? 1 : -1);
    r.vy = Math.max(r.vy || 0, upVy * 1.02);
    r.blastPushV = alongDot * horizSpd * 0.96;
    r.blastLatV = latDot * horizSpd * 0.94;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 4.8);
    r.aiRefuelStation = null;
    r.spin = Math.max(r.spin || 0, (1.28 + 0.34 * f) * stunRes);
    r.s *= 0.32;
    r.explodeGraceT = 1.65;
    triggerAiBlastTumble(r, 1.45, 1.25);
  }
}

// 陨石红圈警示半径与实际爆炸判定半径严格 1 比 1 对齐（缩小到 10.2 米，28 米宽跑道留足躲避空间）
const VOLCANO_FIREBALL_RADIUS = 10.2;

function applyVolcanoFireballBlast(track, r, ex, ey, ez, ctx) {
  if (isRacerInactive(r)) return;
  if ((r.explodeGraceT || 0) > 0) return;
  if (Math.abs((r.y || 0) - ey) > 12.0) return;
  const radius = VOLCANO_FIREBALL_RADIUS;
  const dx = r.x - ex;
  const dz = r.z - ez;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;

  // 熔岩宝宝完全免疫一次大爆炸（含火山爆发双倍油车威力大火球）
  if (tryConsumeLavaSlimeShield(r, ctx)) return;

  if ((r.shield || 0) > 0) {
    r.shield = 0;
    r.explodeGraceT = 1.45;
    ctx?.fx?.sparks?.(r.x, r.y + 1.4, r.z, 26);
    playVolcanoSfx(ctx, 'shield', r, r.x, r.z);
    return;
  }

  // 中心爆炸威力相当于两倍油车爆炸
  const f = clamp(1 - d / radius, 0.25, 1.0);
  const centerBoost = d < radius * 0.45 ? 1.18 : 1.0;
  const nx = d > 0.05 ? dx / d : Math.sin(r.h || 0);
  const nz = d > 0.05 ? dz / d : Math.cos(r.h || 0);
  const knockRes = r.charStats?.knockResistMult ?? 1;
  const stunRes = r.charStats?.stunResistMult ?? 1;
  const cliffBoost = (r.y > 24 && f > 0.22) ? 1.35 : 1.0;

  const upVy = (34.0 + 20.0 * f) * centerBoost * clamp(knockRes, 0.85, 1.25);
  const horizSpd = (38.0 + 30.0 * f) * centerBoost * knockRes * cliffBoost;

  if (r.isPlayer) {
    if (ctx?.pushRacer) {
      ctx.pushRacer(r, nx * 3.0 * f, nz * 3.0 * f);
    } else {
      r.x += nx * 3.0 * f;
      r.z += nz * 3.0 * f;
    }
    r.vy = Math.max(r.vy || 0, upVy);
    r.blastVx = (r.blastVx || 0) + nx * horizSpd;
    r.blastVz = (r.blastVz || 0) + nz * horizSpd;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 6.5);
    r.spin = Math.max(r.spin || 0, (1.65 + 0.55 * f) * stunRes);
    r.s *= 0.24;
    r.endDrift?.(false);
    r.explodeGraceT = 1.85;
    ctx?.addShake?.(1.55);
    ctx?.hud?.flash?.();
  } else {
    const pt = track?.sample ? track.sample(r.d || 0, _samp) : null;
    const alongDot = pt ? (nx * pt.tx + nz * pt.tz) : 0;
    const latDot = pt ? (nx * pt.rx + nz * pt.rz) : (Math.random() < 0.5 ? 1 : -1);
    r.vy = Math.max(r.vy || 0, upVy * 0.96);
    r.blastPushV = alongDot * horizSpd * 0.95;
    r.blastLatV = latDot * horizSpd * 0.95;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 6.5);
    r.aiRefuelStation = null;
    r.spin = Math.max(r.spin || 0, (1.75 + 0.50 * f) * stunRes);
    r.s *= 0.22;
    r.explodeGraceT = 1.85;
    triggerAiBlastTumble(r, 1.85, 1.55);
  }
}

function applyPuffballBlast(track, r, ex, ez, ctx) {
  if (isRacerInactive(r)) return;
  if ((r.explodeGraceT || 0) > 0) return;
  const radius = 15.8;
  const dx = r.x - ex;
  const dz = r.z - ez;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;

  if (tryConsumeLavaSlimeShield(r, ctx)) return;

  if ((r.shield || 0) > 0) {
    r.shield = 0;
    r.explodeGraceT = 1.25;
    ctx?.fx?.sparks?.(r.x, r.y + 1.1, r.z, 18);
    playVolcanoSfx(ctx, 'shield', r, r.x, r.z);
    return;
  }

  const f = clamp(1 - d / radius, 0.24, 1.0);
  const nx = d > 0.05 ? dx / d : Math.sin(r.h || 0);
  const nz = d > 0.05 ? dz / d : Math.cos(r.h || 0);
  const knockRes = r.charStats?.knockResistMult ?? 1;
  const stunRes = r.charStats?.stunResistMult ?? 1;
  const cliffBoost = (r.y > 24 && f > 0.25) ? 1.35 : 1.0;

  const upVy = (14.5 + 7.5 * f) * clamp(knockRes, 0.85, 1.25);
  const horizSpd = (14.5 + 13.5 * f) * knockRes * cliffBoost;

  if (r.isPlayer) {
    if (ctx?.pushRacer) {
      ctx.pushRacer(r, nx * 2.1 * f, nz * 2.1 * f);
    } else {
      r.x += nx * 2.1 * f;
      r.z += nz * 2.1 * f;
    }
    r.vy = Math.max(r.vy || 0, upVy);
    r.blastVx = (r.blastVx || 0) + nx * horizSpd;
    r.blastVz = (r.blastVz || 0) + nz * horizSpd;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 3.8);
    r.spin = Math.max(r.spin || 0, (1.02 + 0.24 * f) * stunRes);
    r.s *= 0.46;
    r.endDrift?.(false);
    r.explodeGraceT = 1.5;
    ctx?.addShake?.(0.88);
    ctx?.hud?.flash?.();
  } else {
    const pt = track?.sample ? track.sample(r.d || 0, _samp) : null;
    const alongDot = pt ? (nx * pt.tx + nz * pt.tz) : 0;
    const latDot = pt ? (nx * pt.rx + nz * pt.rz) : (Math.random() < 0.5 ? 1 : -1);
    r.vy = Math.max(r.vy || 0, upVy * 0.98);
    r.blastPushV = alongDot * horizSpd * 0.92;
    r.blastLatV = latDot * horizSpd * 0.90;
    r.airborne = true;
    r.airTime = 0;
    r.blastAirLockT = Math.max(r.blastAirLockT || 0, 3.8);
    r.aiRefuelStation = null;
    r.aiRefuelWant = false;
    r.aiRefuelCd = Math.max(r.aiRefuelCd || 0, 10.0);
    r.spin = Math.max(r.spin || 0, (1.18 + 0.28 * f) * stunRes);
    r.s *= 0.36;
    r.explodeGraceT = 1.5;
    triggerAiBlastTumble(r, 1.25, 1.1);
  }
}

function createStripeCanvas(c1, c2, count = 5) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = c1;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = c2;
    const step = 128 / count;
    for (let i = -count; i < count * 2; i++) {
      g.beginPath();
      g.moveTo(i * step, 0);
      g.lineTo(i * step + step * 0.48, 0);
      g.lineTo(i * step + step * 0.48 - 64, 128);
      g.lineTo(i * step - 64, 128);
      g.closePath();
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLavaPoolTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = '#c92e08';
    g.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 24; i++) {
      const x = ((i * 73) % 256);
      const y = ((i * 139) % 256);
      const r = 24 + (i % 5) * 11;
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, '#fff27a');
      gr.addColorStop(0.45, '#ff7a14');
      gr.addColorStop(1, 'rgba(201,46,8,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (x + r > 256) {
        g.beginPath();
        g.arc(x - 256, y, r, 0, Math.PI * 2);
        g.fill();
      }
      if (y + r > 256) {
        g.beginPath();
        g.arc(x, y - 256, r, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.fillStyle = 'rgba(42, 16, 10, 0.55)';
    for (let i = 0; i < 18; i++) {
      const x = ((i * 97 + 31) % 256);
      const y = ((i * 53 + 19) % 256);
      const rx = 10 + (i % 4) * 6;
      const ry = 7 + (i % 3) * 5;
      g.beginPath();
      g.ellipse(x, y, rx, ry, (i % 6) * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 2.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(text, bgColor = '#e62e1c', trimColor = '#ffd22b') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 160;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = bgColor;
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = trimColor;
    g.lineWidth = 12;
    g.strokeRect(10, 10, 492, 140);
    g.fillStyle = '#fff9d6';
    g.font = 'bold 84px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || '冲啊', 256, 84);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFanFaceTexture(style, skinHex, eyeHex) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = skinHex;
    g.fillRect(0, 0, 256, 128);
    // Face center sits at u = 0.5 (x = 128), mapped to local +Z via sphere rotation.y = -PI/2
    const cx = 128;
    const ey = 62;
    const dx = 22;

    // Rosy anime blush ovals
    g.fillStyle = 'rgba(255, 112, 138, 0.58)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(cx + s * (dx + 8), ey + 15, 12, 6.5, 0, 0, Math.PI * 2);
      g.fill();
    }

    if (style === 2) {
      // Joyful laughing ^ ^ eyes
      g.strokeStyle = '#25171a';
      g.lineWidth = 5;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * dx, ey + 5, 11, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      }
    } else {
      // Big expressive anime eyes
      for (const s of [-1, 1]) {
        const ex = cx + s * dx;
        if (style === 1 && s === 1) {
          // Cute winking eye on right
          g.strokeStyle = '#25171a';
          g.lineWidth = 4.5;
          g.lineCap = 'round';
          g.beginPath();
          g.arc(ex, ey + 4, 10, Math.PI * 1.12, Math.PI * 1.88);
          g.stroke();
          continue;
        }
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.ellipse(ex, ey, 11.5, 13.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = eyeHex;
        g.beginPath();
        g.ellipse(ex, ey + 1, 8.2, 10.2, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#18131a';
        g.beginPath();
        g.ellipse(ex, ey + 1.5, 4.8, 6.2, 0, 0, Math.PI * 2);
        g.fill();
        // Sparkling catchlights
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(ex - 3.5, ey - 3.5, 3.3, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(ex + 3.2, ey + 4.2, 1.8, 0, Math.PI * 2);
        g.fill();
        // Upper lash line
        g.strokeStyle = '#221518';
        g.lineWidth = 3.8;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(ex, ey + 1, 12.2, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
    }

    // Eyebrows
    g.strokeStyle = '#3d2720';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ex = cx + s * dx;
      g.beginPath();
      g.moveTo(ex - 9, ey - 16);
      g.lineTo(ex + 9, ey - (style === 3 ? 13 : 18));
      g.stroke();
    }

    // Wide open cheering mouth with tongue
    g.fillStyle = '#992238';
    g.beginPath();
    g.arc(cx, ey + 21, 10.5, 0, Math.PI);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff7288';
    g.beginPath();
    g.ellipse(cx, ey + 27, 6.2, 3.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 8, ey + 21, 16, 3.2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheerTopTexture(primaryHex, stripeHex, accentHex) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = primaryHex;
    g.fillRect(0, 0, 256, 128);
    // Crisp athletic V-chevron & horizontal stripes across chest
    g.fillStyle = stripeHex;
    g.fillRect(0, 100, 256, 16);
    g.fillStyle = accentHex;
    g.fillRect(0, 92, 256, 8);
    g.beginPath();
    g.moveTo(76, 14);
    g.lineTo(128, 66);
    g.lineTo(180, 14);
    g.lineTo(180, 34);
    g.lineTo(128, 86);
    g.lineTo(76, 34);
    g.closePath();
    g.fill();
    g.strokeStyle = stripeHex;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(76, 34);
    g.lineTo(128, 86);
    g.lineTo(180, 34);
    g.stroke();
    // Center bright star emblem
    g.fillStyle = '#fff59c';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 14 : 6;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = 128 + Math.cos(a) * r;
      const py = 42 + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJerseyTexture(primaryHex, stripeHex, numText) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = primaryHex;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = stripeHex;
    g.fillRect(0, 0, 256, 16);
    g.fillRect(0, 110, 256, 18);
    g.fillStyle = '#ffffff';
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(numText || '66', 128, 66);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignboardTexture(text, bgHex, trimHex) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 144;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = bgHex;
    g.fillRect(0, 0, 256, 144);
    g.strokeStyle = trimHex;
    g.lineWidth = 14;
    g.strokeRect(8, 8, 240, 128);
    g.fillStyle = '#fffce0';
    g.font = 'bold 64px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || '冲啊', 128, 76);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredFlagTexture(c1, c2) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 96;
  const g = cv.getContext('2d');
  if (g) {
    const cols = 4;
    const rows = 3;
    const cw = 128 / cols;
    const ch = 96 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? c1 : c2;
        g.fillRect(c * cw, r * ch, cw, ch);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBloodSplatTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (g) {
    g.clearRect(0, 0, 128, 128);
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 48);
    gr.addColorStop(0, 'rgba(130, 6, 12, 0.96)');
    gr.addColorStop(0.55, 'rgba(175, 10, 18, 0.88)');
    gr.addColorStop(1, 'rgba(110, 4, 8, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(64, 64, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(150, 8, 14, 0.92)';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.25;
      const dist = 24 + (i % 4) * 10;
      const rx = 5 + (i % 3) * 4.5;
      const ry = 3.5 + (i % 2) * 3;
      g.beginPath();
      g.ellipse(64 + Math.cos(a) * dist, 64 + Math.sin(a) * dist, rx, ry, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSharedAssets() {
  const hazardTex = createStripeCanvas('#f5b800', '#1e1b18', 4);
  const redYellowTex = createStripeCanvas('#d92b1e', '#f5c224', 5);
  const lavaPoolTex = createLavaPoolTexture();
  const bloodSplatTex = createBloodSplatTexture();

  const skinHexes = ['#ffe2c8', '#fad2ad', '#ffedd9', '#f4c69c'];
  const eyeHexes = ['#3c7cff', '#e6427a', '#35b864', '#9a4dff'];
  const fanSkinMats = skinHexes.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 })
  );
  const fanFaceMats = [0, 1, 2, 3].map((i) => {
    const tex = createFanFaceTexture(i, skinHexes[i], eyeHexes[i]);
    return new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? 0xffffff : skinHexes[i],
      roughness: 0.68,
    });
  });

  const cheerPalettes = [
    { top: '#ff3b6b', stripe: '#ffffff', accent: '#ffe142', skirt: 0xff2c5d, pomA: 0xff4b8b, pomB: 0xffe44d },
    { top: '#2498ff', stripe: '#ffffff', accent: '#ffdf3b', skirt: 0x1b7fe6, pomA: 0x3ae0ff, pomB: 0xffffff },
    { top: '#ff7a1f', stripe: '#fff8d6', accent: '#ffe442', skirt: 0xe85a12, pomA: 0xffaa22, pomB: 0xff4433 },
    { top: '#9c4dff', stripe: '#ffffff', accent: '#ff77cc', skirt: 0x7c34e6, pomA: 0xff66cc, pomB: 0x99f6ff },
    { top: '#27c777', stripe: '#ffffff', accent: '#ffe548', skirt: 0x1ca35f, pomA: 0x7eff5c, pomB: 0xffe63b },
  ];
  const cheerTopMats = cheerPalettes.map((p) => {
    const tex = createCheerTopTexture(p.top, p.stripe, p.accent);
    return new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : p.top, roughness: 0.62 });
  });
  const cheerSkirtMats = cheerPalettes.map(
    (p) => new THREE.MeshStandardMaterial({ color: p.skirt, roughness: 0.64, side: THREE.DoubleSide })
  );
  const cheerPomMatsA = cheerPalettes.map(
    (p) => new THREE.MeshStandardMaterial({ color: p.pomA, roughness: 0.48, emissive: p.pomA, emissiveIntensity: 0.25 })
  );
  const cheerPomMatsB = cheerPalettes.map(
    (p) => new THREE.MeshStandardMaterial({ color: p.pomB, roughness: 0.45, emissive: p.pomB, emissiveIntensity: 0.22 })
  );

  const jerseyConfigs = [
    ['#e63228', '#ffd22b', '01'],
    ['#2288ee', '#ffffff', '66'],
    ['#27b85e', '#ffe438', '88'],
    ['#ff7f1c', '#222222', '99'],
    ['#a648ff', '#ffe24d', '07'],
    ['#ff4d94', '#ffffff', '55'],
  ];
  const fanJerseyMats = jerseyConfigs.map(([bg, st, num]) => {
    const tex = createJerseyTexture(bg, st, num);
    return new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : bg, roughness: 0.68 });
  });

  const fanShirtColors = [
    0xff4c72, 0x2ea8ff, 0x45cf64, 0xffbe22,
    0xa55cff, 0xff7b28, 0xe83333, 0x2ad4b8,
  ];
  const fanShirtMats = fanShirtColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })
  );
  const hairColors = [0x261a18, 0x5c341d, 0xf2b84b, 0xff6b9d, 0x3b66cc, 0xd43b2a, 0x8a48c7, 0x382822];
  const hairMats = hairColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.56 })
  );
  const pantsMats = [0x293b5c, 0x24262b, 0x4b3d35, 0x2f5448].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })
  );
  const shoeMats = [0xffffff, 0xff3b52, 0x2299ff, 0xffc422, 0x24262b].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 })
  );
  const whiteCloth = new THREE.MeshStandardMaterial({ color: 0xf9f9fb, roughness: 0.65 });
  const glowStickMats = [0x38ffea, 0xff48c4, 0x9cff2e, 0xffe033, 0xff6b2b].map(
    (c) => new THREE.MeshBasicMaterial({ color: c })
  );
  const flagMats = [
    ['#ff2e22', '#ffffff'],
    ['#ffbe19', '#1e1b18'],
    ['#1ebeff', '#ffffff'],
    ['#3ad452', '#ffe94d'],
    ['#cc44ff', '#ffffff'],
  ].map(([c1, c2]) => {
    const tex = createCheckeredFlagTexture(c1, c2);
    return new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : c1, roughness: 0.6, side: THREE.DoubleSide });
  });
  const signConfigs = [
    ['冲啊', '#e62e1c', '#ffd22b'],
    ['炸翻天', '#ff6e14', '#fff266'],
    ['加满油', '#1888e8', '#ffe44d'],
    ['别怂', '#d92678', '#fff066'],
    ['开喷', '#23ad56', '#ffe438'],
    ['顶住', '#8e38e6', '#ffd93b'],
  ];
  const signMats = signConfigs.map(([txt, bg, trim]) => {
    const tex = createSignboardTexture(txt, bg, trim);
    return new THREE.MeshBasicMaterial({ map: tex, color: tex ? 0xffffff : bg, side: THREE.DoubleSide });
  });
  const fireworkStarMats = [0xff5533, 0xffee44, 0x44eeff, 0xff55cc, 0x66ff66, 0xffaa22].map(
    (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1.0 })
  );

  return {
    hazardMat: new THREE.MeshStandardMaterial({ map: hazardTex, color: hazardTex ? 0xffffff : 0xf5b800, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    tankerBandMat: new THREE.MeshStandardMaterial({ map: redYellowTex, color: redYellowTex ? 0xffffff : 0xd92b1e, roughness: 0.35, metalness: 0.35 }),
    lavaPoolTex,
    lavaPoolMat: new THREE.MeshBasicMaterial({
      map: lavaPoolTex,
      color: lavaPoolTex ? 0xffffff : 0xff5e14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    lavaRimMat: new THREE.MeshStandardMaterial({ color: 0x2a1a16, roughness: 0.92 }),
    lavaBubbleMat: new THREE.MeshBasicMaterial({ color: 0xffc63a }),
    lavaGlowEdgeMat: new THREE.MeshBasicMaterial({
      color: 0xff6414,
      transparent: true,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.55, metalness: 0.65 }),
    steelLight: new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: 0.38, metalness: 0.72 }),
    tankSilver: new THREE.MeshStandardMaterial({ color: 0xd4dae2, roughness: 0.28, metalness: 0.78 }),
    canopyRed: new THREE.MeshStandardMaterial({ color: 0xd62b1c, roughness: 0.42, metalness: 0.2 }),
    canopyTrim: new THREE.MeshStandardMaterial({ color: 0xffc41f, roughness: 0.35, emissive: 0x442200, emissiveIntensity: 0.35 }),
    pumpRed: new THREE.MeshStandardMaterial({ color: 0xe62d1c, roughness: 0.34, metalness: 0.2 }),
    pumpDial: new THREE.MeshStandardMaterial({ color: 0xf4f1de, roughness: 0.25, emissive: 0xffe4a0, emissiveIntensity: 0.4 }),
    kioskWall: new THREE.MeshStandardMaterial({ color: 0xe9e0cf, roughness: 0.78 }),
    kioskGlass: new THREE.MeshStandardMaterial({ color: 0x8cd8ff, roughness: 0.12, metalness: 0.25, emissive: 0x226688, emissiveIntensity: 0.35 }),
    armJoint: new THREE.MeshStandardMaterial({ color: 0xf0ad1a, roughness: 0.38, metalness: 0.5 }),
    armHose: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.62, metalness: 0.35 }),
    armNozzle: new THREE.MeshStandardMaterial({ color: 0xff6b14, roughness: 0.25, metalness: 0.5, emissive: 0xff5500, emissiveIntensity: 0.85 }),
    flameOuter: new THREE.MeshBasicMaterial({ color: 0xff5a12, transparent: true, opacity: 0.84, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    flameInner: new THREE.MeshBasicMaterial({ color: 0xffe266, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe0e6ee, roughness: 0.2, metalness: 0.88 }),
    windshield: new THREE.MeshStandardMaterial({ color: 0x1c2c38, roughness: 0.15, metalness: 0.5 }),
    cabRed: new THREE.MeshStandardMaterial({ color: 0xd9261c, roughness: 0.38, metalness: 0.25 }),
    puffBody: new THREE.MeshStandardMaterial({ color: 0xf6f0e1, roughness: 0.88, metalness: 0.02 }),
    puffFreckle: new THREE.MeshStandardMaterial({ color: 0xd2be9a, roughness: 0.92 }),
    puffBandana: new THREE.MeshStandardMaterial({ color: 0xd61e1e, roughness: 0.72 }),
    puffEyeWhite: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    puffBlack: new THREE.MeshBasicMaterial({ color: 0x141212 }),
    puffMouth: new THREE.MeshBasicMaterial({ color: 0x4b0d0d }),
    dynRed: new THREE.MeshStandardMaterial({ color: 0xe32417, roughness: 0.45 }),
    sparkTip: new THREE.MeshBasicMaterial({ color: 0xffb830 }),
    bloodBright: new THREE.MeshStandardMaterial({ color: 0xc80d14, roughness: 0.18, metalness: 0.08, emissive: 0x3b0204, emissiveIntensity: 0.35 }),
    bloodDark: new THREE.MeshStandardMaterial({ color: 0x7a060b, roughness: 0.22, metalness: 0.06, emissive: 0x220102, emissiveIntensity: 0.25 }),
    bloodFlesh: new THREE.MeshStandardMaterial({ color: 0xd98e8a, roughness: 0.55 }),
    bloodSplatTex,
    launcherBase: new THREE.MeshStandardMaterial({ color: 0x261a18, roughness: 0.72, metalness: 0.35 }),
    launcherGlow: new THREE.MeshBasicMaterial({ color: 0xff6218, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    launcherChevron: new THREE.MeshBasicMaterial({ color: 0xffdd55, transparent: true, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    laneGlow: new THREE.MeshBasicMaterial({ color: 0xffb822, transparent: true, opacity: 0.34, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    fenceWhite: new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.55 }),
    fenceRed: new THREE.MeshStandardMaterial({ color: 0xe02c1e, roughness: 0.5 }),
    deckMat: new THREE.MeshStandardMaterial({ color: 0x4a433d, roughness: 0.88 }),
    deckTrimMat: new THREE.MeshStandardMaterial({ color: 0x2d2825, roughness: 0.85 }),
    whiteCloth,
    fanShirtMats,
    fanJerseyMats,
    fanSkinMats,
    fanFaceMats,
    cheerTopMats,
    cheerSkirtMats,
    cheerPomMatsA,
    cheerPomMatsB,
    hairMats,
    pantsMats,
    shoeMats,
    glowStickMats,
    flagMats,
    signMats,
    fireworkStarMats,
    fanGeo: {
      cheerTorso: new THREE.CylinderGeometry(0.24, 0.19, 0.52, 12),
      fanTorso: new THREE.CylinderGeometry(0.27, 0.25, 0.58, 12),
      pelvis: new THREE.CylinderGeometry(0.22, 0.24, 0.18, 10),
      skirt: new THREE.CylinderGeometry(0.19, 0.45, 0.38, 14, 1, false),
      skirtHem: new THREE.TorusGeometry(0.43, 0.032, 6, 16),
      belt: new THREE.TorusGeometry(0.20, 0.032, 6, 14),
      thigh: new THREE.CylinderGeometry(0.085, 0.075, 0.30, 8),
      sock: new THREE.CylinderGeometry(0.074, 0.068, 0.26, 8),
      sockStripe: new THREE.TorusGeometry(0.075, 0.014, 5, 10),
      shoe: new THREE.BoxGeometry(0.16, 0.11, 0.27),
      shoeSole: new THREE.BoxGeometry(0.17, 0.045, 0.29),
      upperArm: new THREE.CylinderGeometry(0.068, 0.06, 0.26, 8),
      foreArm: new THREE.CylinderGeometry(0.058, 0.052, 0.25, 8),
      wristband: new THREE.TorusGeometry(0.062, 0.022, 5, 10),
      hand: new THREE.SphereGeometry(0.072, 8, 6),
      neck: new THREE.CylinderGeometry(0.075, 0.085, 0.11, 8),
      head: new THREE.SphereGeometry(0.295, 14, 12),
      hairCap: new THREE.SphereGeometry(0.312, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairBack: new THREE.SphereGeometry(0.305, 10, 8, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.65),
      bangs: new THREE.BoxGeometry(0.44, 0.14, 0.14),
      sideLock: new THREE.CapsuleGeometry(0.058, 0.22, 4, 6),
      ponytail: new THREE.ConeGeometry(0.125, 0.48, 8),
      scrunchie: new THREE.TorusGeometry(0.078, 0.032, 5, 10),
      bowWing: new THREE.ConeGeometry(0.11, 0.20, 5),
      capCrown: new THREE.SphereGeometry(0.32, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capBrim: new THREE.BoxGeometry(0.38, 0.045, 0.26),
      earRound: new THREE.SphereGeometry(0.115, 8, 6),
      headband: new THREE.TorusGeometry(0.305, 0.04, 6, 14),
      bandTail: new THREE.BoxGeometry(0.09, 0.035, 0.34),
      pomCore: new THREE.DodecahedronGeometry(0.15, 0),
      pomTuft: new THREE.ConeGeometry(0.075, 0.24, 5),
      megaCone: new THREE.ConeGeometry(0.19, 0.44, 10, 1, true),
      megaHandle: new THREE.BoxGeometry(0.055, 0.16, 0.065),
      glowHandle: new THREE.CylinderGeometry(0.036, 0.04, 0.16, 6),
      glowStick: new THREE.CylinderGeometry(0.032, 0.032, 0.46, 7),
      pole: new THREE.CylinderGeometry(0.03, 0.03, 2.25, 6),
      poleTip: new THREE.SphereGeometry(0.075, 7, 5),
      flag: new THREE.PlaneGeometry(1.12, 0.72),
      signPole: new THREE.CylinderGeometry(0.032, 0.032, 0.75, 6),
      signBoard: new THREE.BoxGeometry(1.08, 0.62, 0.06),
      foamHand: new THREE.BoxGeometry(0.28, 0.36, 0.10),
      foamFinger: new THREE.CylinderGeometry(0.052, 0.058, 0.34, 7),
      fwRocket: new THREE.SphereGeometry(0.26, 6, 5),
      fwStar: new THREE.OctahedronGeometry(0.32, 0),
    },
  };
}

function buildInteractiveGasStation(track, cfg, assets, root, idx) {
  const d = resolveD(track, cfg);
  const side = (cfg.side ?? 1) >= 0 ? 1 : -1;
  const pt = track.sample(d, {});
  const rightX = pt.rx;
  const rightZ = pt.rz;
  const fwdX = pt.tx;
  const fwdZ = pt.tz;
  const yaw = pt.hd;
  const halfW = track.halfW || 14;

  const g = new THREE.Group();
  g.position.set(pt.x, pt.y, pt.z);
  g.rotation.y = yaw;

  const localXWorldX = Math.cos(yaw);
  const localXWorldZ = -Math.sin(yaw);
  const rightSign = (localXWorldX * rightX + localXWorldZ * rightZ) >= 0 ? 1 : -1;
  const lx = (lat) => lat * rightSign;

  // Full-road refueling stretch! Spans entire road width (-halfW .. +halfW) and 46m length
  const refuelLat = side * 3.0; // comfortable inner lane for AI stops away from pumps
  const islandLat = side * (halfW + 0.45);
  const rearLat = side * (halfW + 6.4);
  const fullRoadW = halfW * 2;
  const stationLen = 44.0;

  // 1. Full-road glowing refueling bay floor markings across ALL lanes
  const refuelPad = new THREE.Mesh(new THREE.PlaneGeometry(fullRoadW - 1.2, stationLen), assets.laneGlow);
  refuelPad.rotation.x = -Math.PI / 2;
  refuelPad.position.set(0, 0.08, 0);
  g.add(refuelPad);

  for (const edgeSign of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.85, stationLen + 0.6), assets.hazardMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(lx(edgeSign * (halfW - 0.6)), 0.1, 0);
    g.add(stripe);
  }
  for (const zEnd of [-stationLen * 0.5, stationLen * 0.5]) {
    const endStrip = new THREE.Mesh(new THREE.PlaneGeometry(fullRoadW - 0.8, 1.05), assets.hazardMat);
    endStrip.rotation.x = -Math.PI / 2;
    endStrip.position.set(0, 0.11, zEnd);
    g.add(endStrip);
  }

  for (const laneLat of [-8.0, 0.0, 8.0]) {
    for (let c = -3; c <= 3; c++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.72), assets.launcherChevron);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(lx(laneLat), 0.12, c * 5.4);
      g.add(bar);
    }
  }

  // 2. Curb island + 2 destructible Red Fuel Pumps tucked on outer shoulder (safe for normal refueling!)
  const curb = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 16.5), assets.steelLight);
  curb.position.set(lx(islandLat + side * 0.55), 0.21, 0);
  g.add(curb);

  const pumpsGroup = new THREE.Group();
  const pumpOffsets = [-4.8, 4.8];
  const pumpWorldPositions = [];
  for (let pi = 0; pi < pumpOffsets.length; pi++) {
    const pz = pumpOffsets[pi];
    const pg = new THREE.Group();
    pg.position.set(lx(islandLat + side * 0.4), 0.42, pz);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.35, 1.35), assets.pumpRed);
    body.position.y = 1.18;
    pg.add(body);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.32, 1.48), assets.canopyTrim);
    cap.position.y = 2.48;
    pg.add(cap);

    const dial = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.68, 0.88), assets.pumpDial);
    dial.position.y = 1.72;
    pg.add(dial);

    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.075, 6, 12, Math.PI * 1.2), assets.rubber);
    hose.position.set(lx(-side * 0.62), 1.35, 0);
    hose.rotation.z = side * rightSign * 0.4;
    pg.add(hose);

    pumpsGroup.add(pg);
    pumpWorldPositions.push({
      x: pt.x + rightX * (islandLat + side * 0.4) + fwdX * pz,
      y: pt.y + 1.4,
      z: pt.z + rightZ * (islandLat + side * 0.4) + fwdZ * pz,
    });
  }
  g.add(pumpsGroup);

  // 3. Full-Road Portal Canopy Pillars (BOTH sides of road) + Giant Overhead Roof
  const canopyH = 7.6;
  const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, canopyH, 8);
  const pillarLatL = -(halfW + 1.45);
  const pillarLatR = halfW + 1.45;
  for (const pz of [-11.5, 0, 11.5]) {
    const pL = new THREE.Mesh(pillarGeo, assets.steelDark);
    pL.position.set(lx(pillarLatL), canopyH * 0.5, pz);
    g.add(pL);
    const pR = new THREE.Mesh(pillarGeo, assets.steelDark);
    pR.position.set(lx(pillarLatR), canopyH * 0.5, pz);
    g.add(pR);
  }

  const roofPivot = new THREE.Group();
  roofPivot.position.set(0, canopyH, 0);
  const roofW = fullRoadW + 5.6;
  const roofLen = 30.0;
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.95, roofLen), assets.canopyRed);
  roofDeck.position.set(0, 0.48, 0);
  roofPivot.add(roofDeck);
  const roofBand = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.3, 0.34, roofLen + 0.3), assets.canopyTrim);
  roofBand.position.set(0, 0.16, 0);
  roofPivot.add(roofBand);

  // Overhead rail beam for sliding smart refueling tentacle trolley
  const railBeam = new THREE.Mesh(new THREE.BoxGeometry(fullRoadW + 1.2, 0.32, 0.48), assets.steelLight);
  railBeam.position.set(0, -0.45, 0);
  roofPivot.add(railBeam);
  g.add(roofPivot);

  const armTrolley = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.56, 1.35), assets.armJoint);
  armTrolley.position.set(0, canopyH - 0.65, 0);
  g.add(armTrolley);

  // 4. Rear Convenience Kiosk + Giant Horizontal Silver Storage Tank (Stage 3 blast)
  const kiosk = new THREE.Group();
  kiosk.position.set(lx(rearLat), 0, -6.5);
  const kBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.0, 7.6), assets.kioskWall);
  kBody.position.y = 2.0;
  kiosk.add(kBody);
  const kRoof = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.55, 8.1), assets.canopyRed);
  kRoof.position.y = 4.25;
  kiosk.add(kRoof);
  const kWin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 5.4), assets.kioskGlass);
  kWin.position.set(lx(-side * 2.62), 2.1, 0);
  kiosk.add(kWin);
  g.add(kiosk);

  const storageTank = new THREE.Group();
  storageTank.position.set(lx(rearLat + side * 0.8), 0, 6.2);
  const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 9.2, 14), assets.tankSilver);
  tankCyl.rotation.x = Math.PI / 2;
  tankCyl.position.y = 2.95;
  storageTank.add(tankCyl);
  const tankCapF = new THREE.Mesh(new THREE.SphereGeometry(2.35, 12, 8), assets.tankSilver);
  tankCapF.scale.set(1, 1, 0.48);
  tankCapF.position.set(0, 2.95, 4.6);
  storageTank.add(tankCapF);
  const tankCapB = tankCapF.clone();
  tankCapB.position.z = -4.6;
  storageTank.add(tankCapB);
  for (const bz of [-2.5, 0, 2.5]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.65, 14), assets.canopyRed);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 2.95, bz);
    storageTank.add(band);
  }
  for (const sz of [-2.8, 2.8]) {
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 0.9), assets.steelDark);
    saddle.position.set(0, 0.7, sz);
    storageTank.add(saddle);
  }
  g.add(storageTank);

  const tankWorldPos = {
    x: pt.x + rightX * (rearLat + side * 0.8) + fwdX * 6.2,
    y: pt.y + 3.0,
    z: pt.z + rightZ * (rearLat + side * 0.8) + fwdZ * 6.2,
  };

  root.add(g);

  // 5. Articulated Overhead Smart Refueling Tentacle Arm (8 flexible segments)
  const armGroup = new THREE.Group();
  const SEG_COUNT = 8;
  const joints = [];
  const links = [];
  const jointGeo = new THREE.SphereGeometry(0.28, 8, 6);
  const linkGeo = new THREE.CylinderGeometry(0.17, 0.2, 1.0, 7);
  for (let i = 0; i <= SEG_COUNT; i++) {
    const isTip = i === SEG_COUNT;
    const jMesh = new THREE.Mesh(
      isTip ? new THREE.ConeGeometry(0.34, 1.0, 8) : jointGeo,
      isTip ? assets.armNozzle : (i % 2 === 0 ? assets.armJoint : assets.steelDark)
    );
    armGroup.add(jMesh);
    joints.push(jMesh);
    if (i < SEG_COUNT) {
      const lMesh = new THREE.Mesh(linkGeo, assets.armHose);
      armGroup.add(lMesh);
      links.push(lMesh);
    }
  }
  const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.085, 6, 12), assets.canopyTrim);
  armGroup.add(nozzleRing);
  root.add(armGroup);

  const armBaseWorld = new THREE.Vector3(pt.x, pt.y + canopyH - 0.75, pt.z);

  return {
    id: `vstation_${idx}`,
    idx,
    d,
    side,
    rightSign,
    canopyH,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    fwdX,
    fwdZ,
    rightX,
    rightZ,
    refuelLat,
    islandLat,
    centerX: pt.x,
    centerZ: pt.z,
    pumpWorldPositions,
    tankWorldPos,
    armBaseWorld,
    armTrolley,
    armRailLat: 0,
    armRailFwd: 0,
    group: g,
    pumpsGroup,
    roofPivot,
    storageTank,
    armGroup,
    joints,
    links,
    nozzleRing,
    state: 'intact',
    explodeT: 0,
    stage: 0,
    respawnT: 0,
    armExtend: 0,
    armTargetPos: new THREE.Vector3(pt.x, pt.y + 3.4, pt.z),
    pluggedRacer: null,
    plugLocked: false,
    pumpSfxT: 0,
  };
}

function buildLavaSpeedPool(track, cfg, assets, root, idx) {
  const d = resolveD(track, cfg);
  const pt = track.sample(d, {});
  const lat = cfg.lat ?? 0;
  const w = cfg.width ?? 11.5;
  const len = cfg.length ?? 22.0;
  const yaw = pt.hd;

  const g = new THREE.Group();
  const wx = pt.x + pt.rx * lat;
  const wz = pt.z + pt.rz * lat;
  g.position.set(wx, pt.y, wz);
  g.rotation.y = yaw;

  // Basalt rocky rim around the lava pool (squashed oval torus flush on the road)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.11, 7, 24), assets.lavaRimMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(w * 0.5, len * 0.5, 0.36);
  rim.position.y = 0.08;
  g.add(rim);

  // Outer glowing heat ring
  const glowRing = new THREE.Mesh(new THREE.CircleGeometry(1.0, 22), assets.lavaGlowEdgeMat);
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.scale.set(w * 0.52, len * 0.52, 1);
  glowRing.position.y = 0.07;
  g.add(glowRing);

  // Molten lava surface disc (uses shared animated lavaPoolMat)
  const surf = new THREE.Mesh(new THREE.CircleGeometry(1.0, 22), assets.lavaPoolMat);
  surf.rotation.x = -Math.PI / 2;
  surf.scale.set(w * 0.46, len * 0.46, 1);
  surf.position.y = 0.11;
  g.add(surf);

  // Bubbling glowing magma blisters
  const bubbleGeo = new THREE.SphereGeometry(0.62, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const bubbles = [];
  for (let bi = 0; bi < 6; bi++) {
    const ang = (bi / 6) * Math.PI * 2 + idx * 0.7;
    const radFrac = 0.2 + (bi % 3) * 0.18;
    const bx = Math.cos(ang) * w * 0.32 * radFrac * 1.4;
    const bz = Math.sin(ang) * len * 0.34 * radFrac * 1.4;
    const b = new THREE.Mesh(bubbleGeo, assets.lavaBubbleMat);
    b.position.set(bx, 0.09, bz);
    g.add(b);
    bubbles.push({ mesh: b, phase: bi * 1.07 + idx * 1.9, speed: 2.1 + (bi % 3) * 0.55 });
  }

  root.add(g);

  return {
    idx,
    d,
    lat,
    x: wx,
    y: pt.y,
    z: wz,
    fwdX: pt.tx,
    fwdZ: pt.tz,
    rightX: pt.rx,
    rightZ: pt.rz,
    halfW: w * 0.52,
    halfLen: len * 0.52,
    group: g,
    bubbles,
    cd: new WeakMap(),
  };
}

function buildFluffyPomPom(geo, matA, matB) {
  const pg = new THREE.Group();
  pg.add(new THREE.Mesh(geo.pomCore, matA));
  const dirs = [
    [0, 1, 0], [0, -1, 0],
    [1, 0.25, 0], [-1, 0.25, 0],
    [0, 0.25, 1], [0, 0.25, -1],
    [0.7, 0.7, 0.7], [-0.7, 0.7, -0.7],
  ];
  for (let i = 0; i < dirs.length; i++) {
    const [dx, dy, dz] = dirs[i];
    const tuft = new THREE.Mesh(geo.pomTuft, i % 2 === 0 ? matA : matB);
    const len = Math.hypot(dx, dy, dz) || 1;
    tuft.position.set((dx / len) * 0.14, (dy / len) * 0.14, (dz / len) * 0.14);
    _vDir.set(dx / len, dy / len, dz / len);
    tuft.quaternion.setFromUnitVectors(_vUp, _vDir);
    pg.add(tuft);
  }
  return pg;
}

function buildDetailedCheerleader(assets, variantIdx, propType) {
  const fg = new THREE.Group();
  const geo = assets.fanGeo;
  const palIdx = variantIdx % assets.cheerTopMats.length;
  const skinMat = assets.fanSkinMats[variantIdx % assets.fanSkinMats.length];
  const faceMat = assets.fanFaceMats[variantIdx % assets.fanFaceMats.length];
  const topMat = assets.cheerTopMats[palIdx];
  const skirtMat = assets.cheerSkirtMats[palIdx];
  const pomMatA = assets.cheerPomMatsA[palIdx];
  const pomMatB = assets.cheerPomMatsB[palIdx];
  const hairMat = assets.hairMats[variantIdx % assets.hairMats.length];
  const shoeMat = assets.shoeMats[(variantIdx + 1) % assets.shoeMats.length];

  // 1. Articulated two-part legs + striped knee socks + sculpted sneakers
  const buildLeg = (sx) => {
    const lg = new THREE.Group();
    lg.position.set(sx * 0.125, 0.62, 0);
    const thigh = new THREE.Mesh(geo.thigh, skinMat);
    thigh.position.y = -0.15;
    lg.add(thigh);
    const sock = new THREE.Mesh(geo.sock, assets.whiteCloth);
    sock.position.y = -0.41;
    lg.add(sock);
    const sBand = new THREE.Mesh(geo.sockStripe, skirtMat);
    sBand.rotation.x = Math.PI / 2;
    sBand.position.y = -0.31;
    lg.add(sBand);
    const shoe = new THREE.Mesh(geo.shoe, shoeMat);
    shoe.position.set(0, -0.56, 0.045);
    lg.add(shoe);
    const sole = new THREE.Mesh(geo.shoeSole, assets.whiteCloth);
    sole.position.set(0, -0.60, 0.045);
    lg.add(sole);
    return lg;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  fg.add(legL);
  fg.add(legR);

  // 2. Flared pleated cheer skirt + crisp white hem + waist belt
  const skirt = new THREE.Mesh(geo.skirt, skirtMat);
  skirt.position.y = 0.72;
  fg.add(skirt);
  const skirtHem = new THREE.Mesh(geo.skirtHem, assets.whiteCloth);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.position.y = 0.55;
  fg.add(skirtHem);
  const belt = new THREE.Mesh(geo.belt, assets.whiteCloth);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.90;
  fg.add(belt);

  // 3. Fitted patterned cheerleader uniform torso (CanvasTexture chevron + star)
  const torso = new THREE.Mesh(geo.cheerTorso, topMat);
  torso.position.y = 1.14;
  torso.rotation.y = Math.PI; // align chevron/star front to +Z
  fg.add(torso);

  // 4. Neck + expressive anime CanvasTexture head + sculpted hairdo
  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.y = 1.43;
  fg.add(neck);

  const headY = 1.68;
  const head = new THREE.Mesh(geo.head, faceMat);
  head.position.y = headY;
  head.rotation.y = -Math.PI / 2; // u=0.5 anime face directly facing +Z
  fg.add(head);

  const hairCap = new THREE.Mesh(geo.hairCap, hairMat);
  hairCap.position.set(0, headY + 0.02, -0.01);
  fg.add(hairCap);
  const hairBack = new THREE.Mesh(geo.hairBack, hairMat);
  hairBack.position.set(0, headY - 0.02, -0.05);
  fg.add(hairBack);
  const bangs = new THREE.Mesh(geo.bangs, hairMat);
  bangs.position.set(0, headY + 0.16, 0.24);
  fg.add(bangs);

  let hairL = null;
  let hairR = null;
  const hairStyle = variantIdx % 3;
  if (hairStyle === 0) {
    // High bouncing twin ponytails with colorful scrunchies
    for (const s of [-1, 1]) {
      const hg = new THREE.Group();
      hg.position.set(s * 0.26, headY + 0.18, -0.05);
      const scr = new THREE.Mesh(geo.scrunchie, skirtMat);
      scr.rotation.y = Math.PI / 2;
      hg.add(scr);
      const tail = new THREE.Mesh(geo.ponytail, hairMat);
      tail.position.set(s * 0.12, -0.18, -0.04);
      tail.rotation.z = s * 0.48;
      tail.rotation.x = 0.2;
      hg.add(tail);
      fg.add(hg);
      if (s < 0) hairL = hg;
      else hairR = hg;
    }
  } else if (hairStyle === 1) {
    // High energetic ponytail + oversized cheerleader bow on top!
    const bowG = new THREE.Group();
    bowG.position.set(0, headY + 0.30, -0.02);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(geo.bowWing, skirtMat);
      wing.position.x = s * 0.12;
      wing.rotation.z = s * Math.PI * 0.46;
      bowG.add(wing);
    }
    fg.add(bowG);
    const hg = new THREE.Group();
    hg.position.set(0, headY + 0.22, -0.22);
    const tail = new THREE.Mesh(geo.ponytail, hairMat);
    tail.position.set(0, -0.16, -0.14);
    tail.rotation.x = 0.62;
    hg.add(tail);
    fg.add(hg);
    hairL = hg;
  } else {
    // Wavy cheek-framing bob + ribbon headband
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(geo.sideLock, hairMat);
      lock.position.set(s * 0.26, headY - 0.06, 0.08);
      fg.add(lock);
    }
    const band = new THREE.Mesh(geo.headband, skirtMat);
    band.rotation.x = Math.PI / 2 - 0.32;
    band.position.set(0, headY + 0.14, 0.02);
    fg.add(band);
  }

  // 5. Articulated arms with wristbands & hands
  const buildArm = (sx) => {
    const ag = new THREE.Group();
    ag.position.set(sx * 0.29, 1.32, 0);
    const upper = new THREE.Mesh(geo.upperArm, skinMat);
    upper.position.y = 0.11;
    ag.add(upper);
    const fore = new THREE.Mesh(geo.foreArm, skinMat);
    fore.position.y = 0.34;
    ag.add(fore);
    const wb = new THREE.Mesh(geo.wristband, skirtMat);
    wb.rotation.x = Math.PI / 2;
    wb.position.y = 0.43;
    ag.add(wb);
    const hand = new THREE.Mesh(geo.hand, skinMat);
    hand.position.y = 0.50;
    ag.add(hand);
    return ag;
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);
  fg.add(armL);
  fg.add(armR);

  // 6. Cheerleader props: 7-tuft fluffy pom-poms or cheer megaphone
  if (propType === 'pompom') {
    const pL = buildFluffyPomPom(geo, pomMatA, pomMatB);
    pL.position.set(0, 0.60, 0.04);
    armL.add(pL);
    const pR = buildFluffyPomPom(geo, pomMatA, pomMatB);
    pR.position.set(0, 0.60, 0.04);
    armR.add(pR);
  } else if (propType === 'megaphone') {
    const pL = buildFluffyPomPom(geo, pomMatA, pomMatB);
    pL.position.set(0, 0.60, 0.04);
    armL.add(pL);
    const mg = new THREE.Group();
    mg.position.set(0, 0.56, 0.12);
    const cone = new THREE.Mesh(geo.megaCone, skirtMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.16;
    mg.add(cone);
    const hnd = new THREE.Mesh(geo.megaHandle, assets.whiteCloth);
    hnd.position.set(0, -0.06, 0);
    mg.add(hnd);
    armR.add(mg);
  }

  const sc = 0.94 + (variantIdx % 3) * 0.06;
  fg.scale.setScalar(sc);
  return { group: fg, armL, armR, legL, legR, hairL, hairR, flagMesh: null, isCheerleader: true };
}

function buildDetailedSuperFan(assets, variantIdx, propType) {
  const fg = new THREE.Group();
  const geo = assets.fanGeo;
  const skinMat = assets.fanSkinMats[(variantIdx + 1) % assets.fanSkinMats.length];
  const faceMat = assets.fanFaceMats[(variantIdx + 2) % assets.fanFaceMats.length];
  const jerseyMat = assets.fanJerseyMats[variantIdx % assets.fanJerseyMats.length];
  const shirtMat = assets.fanShirtMats[variantIdx % assets.fanShirtMats.length];
  const pantsMat = assets.pantsMats[variantIdx % assets.pantsMats.length];
  const shoeMat = assets.shoeMats[variantIdx % assets.shoeMats.length];
  const hairMat = assets.hairMats[(variantIdx + 3) % assets.hairMats.length];

  // 1. Articulated legs in pants/shorts + sneakers
  const buildLeg = (sx) => {
    const lg = new THREE.Group();
    lg.position.set(sx * 0.14, 0.62, 0);
    const upper = new THREE.Mesh(geo.thigh, pantsMat);
    upper.scale.set(1.15, 1.05, 1.15);
    upper.position.y = -0.15;
    lg.add(upper);
    const lower = new THREE.Mesh(geo.sock, variantIdx % 2 === 0 ? pantsMat : skinMat);
    lower.position.y = -0.41;
    lg.add(lower);
    const shoe = new THREE.Mesh(geo.shoe, shoeMat);
    shoe.position.set(0, -0.56, 0.045);
    lg.add(shoe);
    const sole = new THREE.Mesh(geo.shoeSole, assets.whiteCloth);
    sole.position.set(0, -0.60, 0.045);
    lg.add(sole);
    return lg;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  fg.add(legL);
  fg.add(legR);

  // 2. Pelvis + patterned fan jersey torso
  const pelvis = new THREE.Mesh(geo.pelvis, pantsMat);
  pelvis.position.y = 0.68;
  fg.add(pelvis);
  const torso = new THREE.Mesh(geo.fanTorso, jerseyMat);
  torso.position.y = 1.05;
  torso.rotation.y = Math.PI;
  fg.add(torso);

  // 3. Neck + expressive anime CanvasTexture face head + hair
  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.y = 1.38;
  fg.add(neck);
  const headY = 1.64;
  const head = new THREE.Mesh(geo.head, faceMat);
  head.position.y = headY;
  head.rotation.y = -Math.PI / 2;
  fg.add(head);

  const hairBack = new THREE.Mesh(geo.hairBack, hairMat);
  hairBack.position.set(0, headY - 0.02, -0.05);
  fg.add(hairBack);

  // 4. Rich varied fan headgear (cap / headband with tails / frog hood / bear beanie)
  let hairL = null;
  let hairR = null;
  const hatType = variantIdx % 4;
  if (hatType === 0) {
    const capMat = assets.fanShirtMats[(variantIdx + 2) % assets.fanShirtMats.length];
    const crown = new THREE.Mesh(geo.capCrown, capMat);
    crown.position.y = headY + 0.03;
    fg.add(crown);
    const brim = new THREE.Mesh(geo.capBrim, capMat);
    brim.position.set(0, headY + 0.08, 0.26);
    fg.add(brim);
  } else if (hatType === 1) {
    const hairCap = new THREE.Mesh(geo.hairCap, hairMat);
    hairCap.position.set(0, headY + 0.02, -0.01);
    fg.add(hairCap);
    const band = new THREE.Mesh(geo.headband, assets.fenceRed);
    band.rotation.x = Math.PI / 2;
    band.position.y = headY + 0.13;
    fg.add(band);
    for (const s of [-1, 1]) {
      const tg = new THREE.Group();
      tg.position.set(s * 0.08, headY + 0.12, -0.30);
      const tail = new THREE.Mesh(geo.bandTail, assets.fenceRed);
      tail.position.z = -0.15;
      tail.rotation.y = s * 0.35;
      tg.add(tail);
      fg.add(tg);
      if (s < 0) hairL = tg;
      else hairR = tg;
    }
  } else if (hatType === 2) {
    // Frog hoodie hat with big cartoon eyes
    const frogMat = assets.fanShirtMats[2];
    const hood = new THREE.Mesh(geo.capCrown, frogMat);
    hood.position.y = headY + 0.03;
    fg.add(hood);
    for (const sx of [-0.14, 0.14]) {
      const fe = new THREE.Mesh(geo.earRound, assets.puffEyeWhite);
      fe.position.set(sx, headY + 0.32, 0.08);
      fg.add(fe);
      const fp = new THREE.Mesh(geo.hand, assets.puffBlack);
      fp.scale.setScalar(0.75);
      fp.position.set(sx, headY + 0.33, 0.16);
      fg.add(fp);
    }
  } else {
    // Cute bear-ear knit beanie
    const beanieMat = assets.fanShirtMats[(variantIdx + 4) % assets.fanShirtMats.length];
    const crown = new THREE.Mesh(geo.capCrown, beanieMat);
    crown.position.y = headY + 0.03;
    fg.add(crown);
    for (const sx of [-0.20, 0.20]) {
      const ear = new THREE.Mesh(geo.earRound, beanieMat);
      ear.position.set(sx, headY + 0.28, 0);
      fg.add(ear);
    }
  }

  // 5. Articulated arms
  const buildArm = (sx) => {
    const ag = new THREE.Group();
    ag.position.set(sx * 0.33, 1.24, 0);
    const sleeve = new THREE.Mesh(geo.upperArm, shirtMat);
    sleeve.scale.set(1.18, 1.0, 1.18);
    sleeve.position.y = 0.11;
    ag.add(sleeve);
    const fore = new THREE.Mesh(geo.foreArm, skinMat);
    fore.position.y = 0.34;
    ag.add(fore);
    const hand = new THREE.Mesh(geo.hand, skinMat);
    hand.position.y = 0.49;
    ag.add(hand);
    return ag;
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);
  fg.add(armL);
  fg.add(armR);

  // 6. Super-fan props: dual glowsticks, checkered flag, painted signboard, or foam finger
  let flagMesh = null;
  if (propType === 'glowstick') {
    const gMat = assets.glowStickMats[variantIdx % assets.glowStickMats.length];
    for (const arm of [armL, armR]) {
      const hnd = new THREE.Mesh(geo.glowHandle, assets.steelDark);
      hnd.position.set(0, 0.52, 0.04);
      arm.add(hnd);
      const blade = new THREE.Mesh(geo.glowStick, gMat);
      blade.position.set(0, 0.80, 0.04);
      arm.add(blade);
    }
  } else if (propType === 'flag') {
    const pole = new THREE.Mesh(geo.pole, assets.steelLight);
    pole.position.set(0, 1.12, 0.06);
    armR.add(pole);
    const tip = new THREE.Mesh(geo.poleTip, assets.canopyTrim);
    tip.position.set(0, 2.26, 0.06);
    armR.add(tip);
    const fMat = assets.flagMats[variantIdx % assets.flagMats.length];
    flagMesh = new THREE.Mesh(geo.flag, fMat);
    flagMesh.position.set(0.56, 1.86, 0.06);
    armR.add(flagMesh);
  } else if (propType === 'signboard') {
    const sp = new THREE.Mesh(geo.signPole, assets.steelLight);
    sp.position.set(0, 0.72, 0.06);
    armR.add(sp);
    const sMat = assets.signMats[variantIdx % assets.signMats.length];
    const sb = new THREE.Mesh(geo.signBoard, sMat);
    sb.position.set(0, 1.14, 0.06);
    armR.add(sb);
  } else if (propType === 'foamfinger') {
    const fMat = assets.fanShirtMats[(variantIdx + 1) % assets.fanShirtMats.length];
    const fh = new THREE.Mesh(geo.foamHand, fMat);
    fh.position.set(0, 0.66, 0.05);
    armR.add(fh);
    const ff = new THREE.Mesh(geo.foamFinger, fMat);
    ff.position.set(0.06, 0.96, 0.05);
    armR.add(ff);
    const gMat = assets.glowStickMats[variantIdx % assets.glowStickMats.length];
    const blade = new THREE.Mesh(geo.glowStick, gMat);
    blade.position.set(0, 0.78, 0.04);
    armL.add(blade);
  }

  const sc = 0.92 + (variantIdx % 4) * 0.07;
  fg.scale.setScalar(sc);
  return { group: fg, armL, armR, legL, legR, hairL, hairR, flagMesh, isCheerleader: false };
}

function buildFanZone(track, cfg, assets, root, idx) {
  const baseD = resolveD(track, cfg);
  const d = wrapD(track, baseD + (cfg.fwdOff ?? 0));
  const side = (cfg.side ?? -1) >= 0 ? 1 : -1;
  const pt = track.sample(d, {});
  const rightX = pt.rx;
  const rightZ = pt.rz;
  const fwdX = pt.tx;
  const fwdZ = pt.tz;
  const yaw = pt.hd;
  const halfW = track.halfW || 14;

  const g = new THREE.Group();
  g.position.set(pt.x, pt.y, pt.z);
  g.rotation.y = yaw;

  const localXWorldX = Math.cos(yaw);
  const localXWorldZ = -Math.sin(yaw);
  const rightSign = (localXWorldX * rightX + localXWorldZ * rightZ) >= 0 ? 1 : -1;
  const lx = (lat) => lat * rightSign;

  const zoneLen = 30.0;
  const fenceLat = side * (halfW + 1.55);
  const fenceH = 1.28;
  const faceTrackYaw = side * rightSign > 0 ? -Math.PI / 2 : Math.PI / 2;

  // 1. Trackside Fence (围栏) that 马勃胡阿巴 will vault over!
  const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, zoneLen), assets.steelLight);
  curb.position.set(lx(fenceLat), 0.12, 0);
  g.add(curb);

  const postGeo = new THREE.CylinderGeometry(0.08, 0.09, fenceH, 6);
  for (let pz = -zoneLen * 0.5; pz <= zoneLen * 0.5 + 0.01; pz += 3.75) {
    const post = new THREE.Mesh(postGeo, assets.steelDark);
    post.position.set(lx(fenceLat), fenceH * 0.5, pz);
    g.add(post);
  }
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, zoneLen), assets.fenceRed);
  railTop.position.set(lx(fenceLat), fenceH - 0.08, 0);
  g.add(railTop);
  const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, zoneLen), assets.fenceWhite);
  railMid.position.set(lx(fenceLat), fenceH * 0.52, 0);
  g.add(railMid);

  // 2. Three-tier Grandstand Bleachers behind the fence
  const deck1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, zoneLen + 1.2), assets.deckMat);
  deck1.position.set(lx(side * (halfW + 4.0)), 0.18, 0);
  g.add(deck1);
  const deck2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.18, zoneLen + 1.2), assets.deckTrimMat);
  deck2.position.set(lx(side * (halfW + 7.4)), 0.59, 0);
  g.add(deck2);
  const deck3 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.02, zoneLen + 1.2), assets.deckMat);
  deck3.position.set(lx(side * (halfW + 10.6)), 1.01, 0);
  g.add(deck3);

  // 3. Packed 26-character Articulated Cheerleaders & Super-Fans!
  const fans = [];
  const pushFan = (fObj, restX, restY, restZ, restYaw, isBannerHolder, phase, speed, amp) => {
    fObj.group.position.set(restX, restY, restZ);
    fObj.group.rotation.set(0, restYaw, 0);
    g.add(fObj.group);
    fans.push({
      ...fObj,
      restX,
      restY,
      restZ,
      restYaw,
      baseY: restY,
      px: restX,
      py: restY,
      pz: restZ,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      bounces: 0,
      floorY: 0.25,
      state: 'cheering', // 'cheering' | 'flying' | 'dead' (never respawns mid-race!)
      phase,
      speed,
      amp,
      isBannerHolder,
    });
  };

  // Front Row (12 Articulated Cheerleaders with pom-poms, megaphones & center banner!)
  const frontSlots = [-13.2, -10.9, -8.6, -6.3, -4.0, -1.75, 1.75, 4.0, 6.3, 8.6, 10.9, 13.2];
  for (let i = 0; i < frontSlots.length; i++) {
    const fz = frontSlots[i];
    const isBannerHolder = (i === 5 || i === 6);
    const prop = isBannerHolder ? 'banner' : (i % 4 === 2 ? 'megaphone' : 'pompom');
    const fObj = buildDetailedCheerleader(assets, idx * 19 + i, prop);
    const jitterLat = (i % 2 === 0 ? 0.32 : -0.22);
    const fLat = side * (halfW + 3.15 + jitterLat);
    pushFan(
      fObj,
      lx(fLat), 0.36, fz,
      faceTrackYaw + ((i % 3) - 1) * 0.14,
      isBannerHolder,
      idx * 3.1 + i * 0.73,
      5.8 + (i % 4) * 0.85,
      0.18 + (i % 3) * 0.06
    );
  }

  // Wide Handheld Cheering Banner held by the two center cheerleaders
  const bannerColors = [
    ['#e62e1c', '#ffd22b'],
    ['#ff7a14', '#fff266'],
    ['#1b8be6', '#ffe44d'],
    ['#d92678', '#ffe95c'],
  ];
  const [bBg, bTrim] = bannerColors[idx % bannerColors.length];
  const bannerTex = createBannerTexture(cfg.banner || '冲啊别怂', bBg, bTrim);
  const bannerGroup = new THREE.Group();
  const bannerRestX = lx(side * (halfW + 2.65));
  const bannerRestY = 2.28;
  bannerGroup.position.set(bannerRestX, bannerRestY, 0);
  bannerGroup.rotation.set(0, faceTrackYaw, 0);
  const bannerPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 1.38),
    new THREE.MeshBasicMaterial({ map: bannerTex, color: bannerTex ? 0xffffff : 0xe62e1c, side: THREE.DoubleSide })
  );
  bannerGroup.add(bannerPlane);
  for (const bx of [-2.26, 2.26]) {
    const bp = new THREE.Mesh(assets.fanGeo.pole, assets.steelLight);
    bp.position.set(bx, -0.42, 0);
    bannerGroup.add(bp);
  }
  g.add(bannerGroup);

  // Middle Row (8 Articulated Super-Fans on Deck 2)
  const midSlots = [-12.2, -8.8, -5.4, -1.9, 1.9, 5.4, 8.8, 12.2];
  const midProps = ['flag', 'signboard', 'glowstick', 'foamfinger', 'signboard', 'glowstick', 'flag', 'foamfinger'];
  for (let i = 0; i < midSlots.length; i++) {
    const fz = midSlots[i];
    const fObj = buildDetailedSuperFan(assets, idx * 23 + 12 + i, midProps[(i + idx) % midProps.length]);
    const fLat = side * (halfW + 7.1 + (i % 2) * 0.65);
    pushFan(
      fObj,
      lx(fLat), 1.18, fz,
      faceTrackYaw + ((i % 3) - 1) * 0.16,
      false,
      idx * 4.3 + i * 0.95,
      5.2 + (i % 3) * 0.95,
      0.16 + (i % 2) * 0.08
    );
  }

  // Top Back Row (6 Articulated Super-Fans on Deck 3)
  const topSlots = [-11.4, -6.8, -2.3, 2.3, 6.8, 11.4];
  const topProps = ['signboard', 'flag', 'foamfinger', 'glowstick', 'flag', 'signboard'];
  for (let i = 0; i < topSlots.length; i++) {
    const fz = topSlots[i];
    const fObj = buildDetailedSuperFan(assets, idx * 29 + 20 + i, topProps[(i + idx) % topProps.length]);
    const fLat = side * (halfW + 10.3 + (i % 2) * 0.65);
    pushFan(
      fObj,
      lx(fLat), 2.02, fz,
      faceTrackYaw + ((i % 3) - 1) * 0.15,
      false,
      idx * 5.1 + i * 1.12,
      5.0 + (i % 3) * 1.05,
      0.17 + (i % 2) * 0.07
    );
  }

  // 4. Decorative Stage Flame Jets flanking the stands (purely visual!)
  const flameJets = [];
  const jetOuterGeo = new THREE.ConeGeometry(0.95, 5.8, 8, 1, true);
  jetOuterGeo.translate(0, 2.9, 0);
  const jetInnerGeo = new THREE.ConeGeometry(0.48, 4.2, 7, 1, true);
  jetInnerGeo.translate(0, 2.1, 0);
  const nozzleGeo = new THREE.CylinderGeometry(0.48, 0.65, 1.05, 8);
  const jetPositions = [
    { lat: side * (halfW + 3.2), z: -15.8 },
    { lat: side * (halfW + 3.2), z: 15.8 },
    { lat: side * (halfW + 10.4), z: -15.8 },
    { lat: side * (halfW + 10.4), z: 15.8 },
  ];
  for (let ji = 0; ji < jetPositions.length; ji++) {
    const jp = jetPositions[ji];
    const jg = new THREE.Group();
    jg.position.set(lx(jp.lat), 0.52, jp.z);
    const base = new THREE.Mesh(nozzleGeo, assets.steelDark);
    jg.add(base);
    const outer = new THREE.Mesh(jetOuterGeo, assets.flameOuter);
    outer.position.y = 0.45;
    jg.add(outer);
    const inner = new THREE.Mesh(jetInnerGeo, assets.flameInner);
    inner.position.y = 0.45;
    jg.add(inner);
    g.add(jg);
    flameJets.push({ outer, inner, phase: idx * 1.7 + ji * 1.35 });
  }

  // 5. Decorative Fireworks bursting high behind the stands
  const fireworks = [];
  for (let fi = 0; fi < 2; fi++) {
    const fwGroup = new THREE.Group();
    const launchLat = side * (halfW + 13.5);
    const launchZ = fi === 0 ? -8.0 : 8.0;
    fwGroup.position.set(lx(launchLat), 1.0, launchZ);

    const rocket = new THREE.Mesh(assets.fanGeo.fwRocket, assets.fireworkStarMats[(idx * 2 + fi) % assets.fireworkStarMats.length]);
    fwGroup.add(rocket);

    const starMat = assets.fireworkStarMats[(idx * 2 + fi + 1) % assets.fireworkStarMats.length].clone();
    const stars = [];
    const STAR_COUNT = 12;
    for (let si = 0; si < STAR_COUNT; si++) {
      const phi = Math.acos(1 - 2 * ((si + 0.5) / STAR_COUNT));
      const theta = Math.PI * (1 + Math.sqrt(5)) * si;
      const sm = new THREE.Mesh(assets.fanGeo.fwStar, starMat);
      sm.visible = false;
      fwGroup.add(sm);
      stars.push({
        mesh: sm,
        dx: Math.sin(phi) * Math.cos(theta),
        dy: Math.cos(phi),
        dz: Math.sin(phi) * Math.sin(theta),
      });
    }
    g.add(fwGroup);
    fireworks.push({
      group: fwGroup,
      rocket,
      starMat,
      stars,
      period: 4.4 + fi * 1.3 + (idx % 2) * 0.6,
      offset: idx * 1.9 + fi * 2.2,
      burstH: 19.0 + fi * 6.0 + (idx % 3) * 2.5,
    });
  }

  root.add(g);

  return {
    idx,
    d,
    side,
    rightSign,
    yaw,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    fwdX,
    fwdZ,
    rightX,
    rightZ,
    fenceLat,
    fenceH,
    landLat: side * (halfW - 1.4),
    crowdLat: side * (halfW + 4.35),
    group: g,
    fans,
    bannerGroup,
    bannerRestX,
    bannerRestY,
    bannerRestYaw: faceTrackYaw,
    bannerState: 'held',
    bpx: bannerRestX,
    bpy: bannerRestY,
    bpz: 0,
    bvx: 0,
    bvy: 0,
    bvz: 0,
    brx: 0,
    bry: 0,
    brz: 0,
    flameJets,
    fireworks,
    excite: 0,
  };
}

function buildTankerTruck(track, cfg, assets, root, idx) {
  const g = new THREE.Group();

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 9.6), assets.steelDark);
  chassis.position.y = 0.95;
  g.add(chassis);

  const cabMat = assets.cabRed.clone();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.25, 2.85), cabMat);
  cab.position.set(0, 2.25, 3.25);
  g.add(cab);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.35, 1.45), cabMat);
  hood.position.set(0, 1.75, 4.95);
  g.add(hood);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.92, 0.14), assets.windshield);
  wind.position.set(0, 2.68, 4.66);
  g.add(wind);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.52, 0.42), assets.chrome);
  bumper.position.set(0, 0.95, 5.75);
  g.add(bumper);

  const hlGeo = new THREE.BoxGeometry(0.42, 0.28, 0.14);
  const hlL = new THREE.Mesh(hlGeo, assets.launcherChevron);
  hlL.position.set(-0.92, 1.48, 5.68);
  g.add(hlL);
  const hlR = hlL.clone();
  hlR.position.x = 0.92;
  g.add(hlR);

  const stackGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.8, 7);
  const stL = new THREE.Mesh(stackGeo, assets.chrome);
  stL.position.set(-1.38, 2.55, 1.9);
  g.add(stL);
  const stR = stL.clone();
  stR.position.x = 1.38;
  g.add(stR);

  const tankMat = assets.tankerBandMat.clone();
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 6.2, 14), tankMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 2.58, -1.65);
  g.add(tank);

  const capF = new THREE.Mesh(new THREE.SphereGeometry(1.48, 12, 8), assets.tankSilver);
  capF.scale.set(1, 1, 0.45);
  capF.position.set(0, 2.58, 1.45);
  g.add(capF);
  const capB = capF.clone();
  capB.position.z = -4.75;
  g.add(capB);

  for (const hz of [-3.3, -1.65, 0.0]) {
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.34, 8), assets.steelDark);
    hatch.position.set(0, 4.15, hz);
    g.add(hatch);
  }

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.44, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.48, 8);
  rimGeo.rotateZ(Math.PI / 2);
  for (const wz of [4.0, -0.6, -3.5]) {
    for (const wx of [-1.45, 1.45]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.68, wz);
      wg.add(new THREE.Mesh(wheelGeo, assets.rubber));
      wg.add(new THREE.Mesh(rimGeo, assets.chrome));
      g.add(wg);
      wheels.push(wg);
    }
  }

  root.add(g);

  const startD = resolveD(track, cfg);
  const pt = track.sample(startD, {});
  return {
    idx,
    startD,
    d: startD,
    speed: cfg.speed ?? 19,
    baseLat: cfg.lat ?? 0,
    lat: cfg.lat ?? 0,
    swayAmp: cfg.swayAmp ?? 5.5,
    swayFreq: cfg.swayFreq ?? 0.55,
    phase: cfg.phase ?? idx * 1.4,
    x: pt.x + pt.rx * (cfg.lat ?? 0),
    y: pt.y,
    z: pt.z + pt.rz * (cfg.lat ?? 0),
    yaw: pt.hd,
    state: 'driving',
    igniteT: 0,
    respawnT: 0,
    skidYaw: 0,
    group: g,
    wheels,
    cabMat,
    tankMat,
  };
}

function buildPuffballBomberInCrowd(track, fanZone, fwdOff, assets, root, idx) {
  // 马勃胡阿巴：混在观赛粉丝堆里，见到车手就翻越围栏冲上赛道自爆
  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  const mainBody = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), assets.puffBody);
  mainBody.scale.set(1.06, 0.92, 1.02);
  mainBody.position.y = 0.86;
  bodyRoot.add(mainBody);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.34, 0.42, 10), assets.puffBody);
  stem.position.y = 0.38;
  bodyRoot.add(stem);

  const freckleGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const frecklePos = [
    [0.18, 1.42, 0.16], [-0.24, 1.38, 0.1], [0.02, 1.46, -0.22],
    [0.42, 1.22, -0.18], [-0.4, 1.24, -0.24], [0.28, 1.18, 0.42],
    [-0.3, 1.2, 0.38], [0.0, 1.44, 0.28],
  ];
  for (const fp of frecklePos) {
    const f = new THREE.Mesh(freckleGeo, assets.puffFreckle);
    f.scale.set(1.2, 0.55, 1.2);
    f.position.set(fp[0], fp[1], fp[2]);
    bodyRoot.add(f);
  }

  const bandana = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.095, 7, 14), assets.puffBandana);
  bandana.rotation.x = Math.PI / 2;
  bandana.position.y = 1.22;
  bodyRoot.add(bandana);

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.52), assets.puffBandana);
  tailL.position.set(-0.14, 1.18, -0.74);
  tailL.rotation.y = 0.32;
  tailL.rotation.x = -0.22;
  bodyRoot.add(tailL);
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.46), assets.puffBandana);
  tailR.position.set(0.14, 1.16, -0.72);
  tailR.rotation.y = -0.35;
  tailR.rotation.x = -0.18;
  bodyRoot.add(tailR);

  const eyeGeo = new THREE.SphereGeometry(0.16, 9, 7);
  const pupilGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const browGeo = new THREE.BoxGeometry(0.28, 0.065, 0.08);
  for (const ex of [-0.23, 0.23]) {
    const eye = new THREE.Mesh(eyeGeo, assets.puffEyeWhite);
    eye.position.set(ex, 0.98, 0.58);
    bodyRoot.add(eye);
    const pupil = new THREE.Mesh(pupilGeo, assets.puffBlack);
    pupil.position.set(ex * 0.92, 0.98, 0.72);
    bodyRoot.add(pupil);
    const brow = new THREE.Mesh(browGeo, assets.puffBlack);
    brow.position.set(ex, 1.14, 0.62);
    brow.rotation.z = ex < 0 ? -0.38 : 0.38;
    bodyRoot.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 7), assets.puffMouth);
  mouth.scale.set(1.12, 1.28, 0.5);
  mouth.position.set(0, 0.68, 0.61);
  bodyRoot.add(mouth);

  const armGeo = new THREE.CapsuleGeometry(0.12, 0.28, 4, 6);
  const armL = new THREE.Mesh(armGeo, assets.puffBody);
  armL.position.set(-0.74, 0.96, 0.1);
  armL.rotation.z = 0.85;
  bodyRoot.add(armL);
  const armR = new THREE.Mesh(armGeo, assets.puffBody);
  armR.position.set(0.74, 0.96, 0.1);
  armR.rotation.z = -0.85;
  bodyRoot.add(armR);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 6, 14), assets.steelDark);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.62;
  bodyRoot.add(belt);

  const dynMat = assets.dynRed.clone();
  const stickGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.42, 7);
  for (let di = -2; di <= 2; di++) {
    const ang = di * 0.34;
    const stick = new THREE.Mesh(stickGeo, dynMat);
    stick.position.set(Math.sin(ang) * 0.68, 0.62, Math.cos(ang) * 0.68);
    bodyRoot.add(stick);
  }
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 5), assets.puffFreckle);
  fuse.position.set(0.18, 0.94, 0.68);
  fuse.rotation.z = -0.4;
  bodyRoot.add(fuse);
  const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), assets.sparkTip);
  spark.position.set(0.26, 1.12, 0.72);
  bodyRoot.add(spark);

  const footGeo = new THREE.SphereGeometry(0.16, 7, 5);
  const footL = new THREE.Mesh(footGeo, assets.puffBody);
  footL.scale.set(0.85, 0.65, 1.35);
  footL.position.set(-0.24, 0.12, 0.08);
  g.add(footL);
  const footR = footL.clone();
  footR.position.x = 0.24;
  g.add(footR);

  const homeX = fanZone.x + fanZone.rightX * fanZone.crowdLat + fanZone.fwdX * fwdOff;
  const homeZ = fanZone.z + fanZone.rightZ * fanZone.crowdLat + fanZone.fwdZ * fwdOff;
  const homeY = fanZone.y + 0.34;

  const fenceX = fanZone.x + fanZone.rightX * fanZone.fenceLat + fanZone.fwdX * fwdOff;
  const fenceZ = fanZone.z + fanZone.rightZ * fanZone.fenceLat + fanZone.fwdZ * fwdOff;

  const landX = fanZone.x + fanZone.rightX * fanZone.landLat + fanZone.fwdX * fwdOff;
  const landZ = fanZone.z + fanZone.rightZ * fanZone.landLat + fanZone.fwdZ * fwdOff;

  const homeYaw = Math.atan2(-fanZone.rightX * fanZone.side, -fanZone.rightZ * fanZone.side);

  g.position.set(homeX, homeY, homeZ);
  g.rotation.set(0, homeYaw, 0);
  root.add(g);

  return {
    idx,
    fanZoneIdx: fanZone.idx,
    d: wrapD(track, fanZone.d + fwdOff),
    homeX,
    homeY,
    homeZ,
    fenceX,
    fenceZ,
    fenceH: fanZone.fenceH,
    landX,
    landY: fanZone.y,
    landZ,
    homeYaw,
    x: homeX,
    y: homeY,
    z: homeZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: homeYaw,
    state: 'inCrowd',
    vaultT: 0,
    vaultDur: 0.88,
    target: null,
    fuseT: 0,
    respawnT: 0,
    puntSpinX: 0,
    puntSpinZ: 0,
    group: g,
    bodyRoot,
    footL,
    footR,
    armL,
    armR,
    spark,
    dynMat,
  };
}

function buildThermalLauncher(track, cfg, assets, root, idx) {
  const d = resolveD(track, cfg);
  const pt = track.sample(d, {});
  const w = cfg.width ?? 20;
  const len = cfg.length ?? 16;
  const yaw = pt.hd;

  const g = new THREE.Group();
  g.position.set(pt.x, pt.y, pt.z);
  g.rotation.y = yaw;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, len), assets.launcherBase);
  deck.position.set(0, 0.14, 0);
  deck.rotation.x = -0.06;
  g.add(deck);

  const glowPlate = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.6, len - 1.4), assets.launcherGlow);
  glowPlate.rotation.x = -Math.PI / 2 - 0.06;
  glowPlate.position.set(0, 0.4, 0);
  g.add(glowPlate);

  const chevrons = [];
  for (let i = 0; i < 3; i++) {
    const cg = new THREE.Group();
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.36, 1.25), assets.launcherChevron);
    wingL.rotation.x = -Math.PI / 2;
    wingL.rotation.z = -0.35;
    wingL.position.set(-w * 0.16, 0, 0);
    cg.add(wingL);
    const wingR = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.36, 1.25), assets.launcherChevron);
    wingR.rotation.x = -Math.PI / 2;
    wingR.rotation.z = 0.35;
    wingR.position.set(w * 0.16, 0, 0);
    cg.add(wingR);
    cg.position.set(0, 0.48 + (i - 1) * 0.25, (i - 1) * (len * 0.28));
    g.add(cg);
    chevrons.push(cg);
  }

  const pylonGeo = new THREE.BoxGeometry(1.1, 2.4, 2.2);
  for (const sx of [-w * 0.5 - 0.4, w * 0.5 + 0.4]) {
    const p = new THREE.Mesh(pylonGeo, assets.steelDark);
    p.position.set(sx, 1.2, len * 0.3);
    g.add(p);
    const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.1, 6, 1, true), assets.flameOuter);
    topCap.position.set(sx, 3.2, len * 0.3);
    g.add(topCap);
  }

  root.add(g);

  return {
    idx,
    d,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    halfW: w * 0.55,
    halfLen: len * 0.62,
    vy: cfg.vy ?? 32,
    minSpeed: cfg.minSpeed ?? 62,
    speedDependent: !!cfg.speedDependent,
    reqSpeed: cfg.reqSpeed ?? 40,
    group: g,
    chevrons,
    glowPlate,
    cd: new WeakMap(),
  };
}

function updateTentaclePose(st, targetPos, extend, time) {
  const base = st.armBaseWorld;
  // Fold neatly right under the overhead canopy when idle; plunge dramatically down onto the car when extend -> 1
  const idleX = base.x + Math.sin(time * 2.0 + st.idx) * 0.38;
  const idleY = base.y - 0.55 + Math.cos(time * 2.4 + st.idx) * 0.10;
  const idleZ = base.z + Math.cos(time * 1.8 + st.idx) * 0.38;

  const tx = idleX + (targetPos.x - idleX) * extend;
  const ty = idleY + (targetPos.y - idleY) * extend;
  const tz = idleZ + (targetPos.z - idleZ) * extend;

  _p0.copy(base);
  _p3.set(tx, ty, tz);

  const wiggle = (1 - extend * 0.78) * 0.24 + extend * 0.14;
  _p1.set(
    base.x + (tx - base.x) * 0.25 + Math.sin(time * 4.2 + st.idx) * wiggle,
    base.y - 0.38 - extend * 1.55,
    base.z + (tz - base.z) * 0.25 + Math.cos(time * 3.9 + st.idx) * wiggle
  );
  _p2.set(
    tx - (tx - base.x) * 0.18 + Math.cos(time * 4.8 + st.idx) * wiggle * 0.6,
    ty + 0.32 + extend * 1.65,
    tz - (tz - base.z) * 0.18 + Math.sin(time * 4.5 + st.idx) * wiggle * 0.6
  );

  const N = st.links.length;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    evalCubicBezier(_vA, _p0, _p1, _p2, _p3, t);
    st.joints[i].position.copy(_vA);
    if (i > 0) {
      const prev = st.joints[i - 1].position;
      const link = st.links[i - 1];
      _vB.addVectors(prev, _vA).multiplyScalar(0.5);
      link.position.copy(_vB);
      _vDir.subVectors(_vA, prev);
      const len = Math.max(0.05, _vDir.length());
      link.scale.set(1, len, 1);
      _vDir.divideScalar(len);
      _quat.setFromUnitVectors(_vUp, _vDir);
      link.quaternion.copy(_quat);
      if (i === N) {
        st.joints[i].quaternion.copy(_quat);
        st.nozzleRing.position.copy(_vA);
        st.nozzleRing.quaternion.copy(_quat);
        st.nozzleRing.rotateX(Math.PI / 2);
      }
    }
  }
}

export function buildVolcanoMechanics(track, trackCfg, groundFn, root) {
  track.volcanoStations = [];
  track.volcanoLavaPools = [];
  track.volcanoFanZones = [];
  track.tankerTrucks = [];
  track.tankerDebris = [];
  track.tankerShockwaves = [];
  track.puffballBombers = [];
  track.puffBloodChunks = [];
  track.puffBloodPuddles = [];
  track.puffShockwaves = [];
  track._bloodChunkCursor = 0;
  track._bloodPuddleCursor = 0;
  track.volcanoLaunchers = [];
  track.lavaSlimePickup = null;
  track.volcanoEruption = null;
  track._volcanoGroundFn = groundFn;

  if (
    !trackCfg ||
    (!trackCfg.volcanoStations &&
      !trackCfg.volcanoLavaPools &&
      !trackCfg.volcanoFanZones &&
      !trackCfg.tankerTrucks &&
      !trackCfg.volcanoLaunchers &&
      !trackCfg.lavaSlimePickup &&
      !trackCfg.volcanoEruption)
  ) {
    return;
  }

  const assets = createSharedAssets();
  track._volcanoAssets = assets;

  if (Array.isArray(trackCfg.volcanoStations)) {
    for (let i = 0; i < trackCfg.volcanoStations.length; i++) {
      const st = buildInteractiveGasStation(track, trackCfg.volcanoStations[i], assets, root, i);
      track.volcanoStations.push(st);
    }
  }

  if (Array.isArray(trackCfg.volcanoLavaPools)) {
    for (let i = 0; i < trackCfg.volcanoLavaPools.length; i++) {
      track.volcanoLavaPools.push(buildLavaSpeedPool(track, trackCfg.volcanoLavaPools[i], assets, root, i));
    }
  }

  if (Array.isArray(trackCfg.volcanoFanZones)) {
    let puffIdx = 0;
    for (let i = 0; i < trackCfg.volcanoFanZones.length; i++) {
      const fCfg = trackCfg.volcanoFanZones[i];
      const fz = buildFanZone(track, fCfg, assets, root, i);
      track.volcanoFanZones.push(fz);

      // 马勃胡阿巴只混在观赛粉丝堆里，绝不凭空在路面上乱刷，且炸死后本局不再刷新
      const count = fCfg.puffCount ?? 2;
      const fwdSlots = count === 1 ? [0] : [-5.4, 5.4];
      for (let pi = 0; pi < count; pi++) {
        const pb = buildPuffballBomberInCrowd(track, fz, fwdSlots[pi % fwdSlots.length], assets, root, puffIdx++);
        track.puffballBombers.push(pb);
      }
    }

    // Pre-allocated 3D flying crimson blood droplets/clots & shredded chunks pool (64 chunks)
    const bloodGeos = [
      new THREE.SphereGeometry(0.24, 7, 6),       // glossy blood glob
      new THREE.CapsuleGeometry(0.11, 0.34, 4, 6), // flying arterial blood streak
      new THREE.DodecahedronGeometry(0.22, 0),    // dark blood clot
      new THREE.BoxGeometry(0.32, 0.16, 0.28),    // blood-stained mushroom chunk
    ];
    for (let i = 0; i < 64; i++) {
      const kind = i % 4;
      const mat = kind === 0
        ? assets.bloodBright
        : kind === 1
          ? assets.bloodBright
          : kind === 2
            ? assets.bloodDark
            : (i % 8 === 3 ? assets.puffBody : assets.bloodFlesh);
      const mesh = new THREE.Mesh(bloodGeos[kind], mat);
      mesh.visible = false;
      root.add(mesh);
      track.puffBloodChunks.push({
        mesh,
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        baseY: 0,
        life: 0,
        maxLife: 2.2,
        splatted: false,
      });
    }

    // Pre-allocated persistent road/stand splattered blood puddles (44 decals)
    const puddleGeo = new THREE.PlaneGeometry(1, 1);
    puddleGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 44; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: assets.bloodSplatTex,
        color: assets.bloodSplatTex ? 0xffffff : 0x990810,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const mesh = new THREE.Mesh(puddleGeo, mat);
      mesh.visible = false;
      root.add(mesh);
      track.puffBloodPuddles.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 16.0,
      });
    }

    // Pre-allocated crimson shockwaves for puffball detonations (pool of 4)
    const pRingGeo = new THREE.TorusGeometry(1.0, 0.14, 8, 24);
    const pBallGeo = new THREE.SphereGeometry(1.0, 12, 10);
    for (let i = 0; i < 4; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe61822,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ballMat = new THREE.MeshBasicMaterial({
        color: 0xa80b14,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(pRingGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      grp.add(ring);
      const ball = new THREE.Mesh(pBallGeo, ballMat);
      grp.add(ball);
      grp.visible = false;
      root.add(grp);
      track.puffShockwaves.push({
        group: grp,
        ring,
        ringMat,
        ball,
        ballMat,
        active: false,
        t: 0,
        dur: 0.56,
      });
    }
  }

  if (Array.isArray(trackCfg.tankerTrucks)) {
    for (let i = 0; i < trackCfg.tankerTrucks.length; i++) {
      track.tankerTrucks.push(buildTankerTruck(track, trackCfg.tankerTrucks[i], assets, root, i));
    }

    // Pre-allocated 3D flying burning debris pool for mega tanker explosions (28 physical chunks)
    const debGeos = [
      new THREE.BoxGeometry(1.55, 0.24, 1.95),     // cab hood / tank plate
      new THREE.CylinderGeometry(0.68, 0.68, 0.44, 10), // rubber tire
      new THREE.BoxGeometry(1.25, 0.92, 0.22),     // red cab door
      new THREE.CylinderGeometry(0.14, 0.14, 2.2, 6),   // chrome pipe / axle
      new THREE.DodecahedronGeometry(0.58, 0),     // glowing metal scrap chunk
    ];
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6a14 });
    for (let i = 0; i < 28; i++) {
      const kind = i % 5;
      const mat = kind === 0
        ? (i % 2 === 0 ? assets.tankerBandMat : assets.tankSilver)
        : kind === 1
          ? assets.rubber
          : kind === 2
            ? assets.cabRed
            : kind === 3
              ? assets.chrome
              : emberMat;
      const mesh = new THREE.Mesh(debGeos[kind], mat);
      mesh.visible = false;
      root.add(mesh);
      track.tankerDebris.push({
        mesh,
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        baseY: 0,
        life: 0,
        maxLife: 2.6,
        smokeCd: 0,
      });
    }

    // Pre-allocated expanding shockwave rings + fireballs (pool of 3 for chained blasts)
    const ringGeo = new THREE.TorusGeometry(1.0, 0.16, 8, 28);
    const ballGeo = new THREE.SphereGeometry(1.0, 14, 10);
    for (let i = 0; i < 3; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffaa2b,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ballMat = new THREE.MeshBasicMaterial({
        color: 0xff5a12,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff0a8,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      grp.add(ring);
      const ball = new THREE.Mesh(ballGeo, ballMat);
      grp.add(ball);
      const core = new THREE.Mesh(ballGeo, coreMat);
      grp.add(core);
      grp.visible = false;
      root.add(grp);
      track.tankerShockwaves.push({
        group: grp,
        ring, ringMat,
        ball, ballMat,
        core, coreMat,
        active: false,
        t: 0,
        dur: 0.72,
      });
    }
  }

  if (Array.isArray(trackCfg.volcanoLaunchers)) {
    for (let i = 0; i < trackCfg.volcanoLaunchers.length; i++) {
      track.volcanoLaunchers.push(buildThermalLauncher(track, trackCfg.volcanoLaunchers[i], assets, root, i));
    }
  }

  // --- 熔岩隧道中央：可领养的熔岩史莱姆宝宝（每人本局可捡一次，走直通上山近路则碰不到） ---
  if (trackCfg.lavaSlimePickup) {
    const pCfg = trackCfg.lavaSlimePickup;
    const d = resolveD(track, pCfg);
    const s = track.sample(d, {});
    const lat = pCfg.lat ?? 0;
    const px = s.x + s.rx * lat;
    const pz = s.z + s.rz * lat;
    const py = s.y + lat * Math.sin(s.bank || 0);

    const pGrp = new THREE.Group();
    pGrp.position.set(px, py, pz);

    // 地面发光熔岩召唤圈
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.55, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.08;
    pGrp.add(padRing);

    const padCore = new THREE.Mesh(
      new THREE.CircleGeometry(1.65, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff4500,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    padCore.rotation.x = -Math.PI / 2;
    padCore.position.y = 0.06;
    pGrp.add(padCore);

    const slimeMesh = createLavaSlimeModel(1.55);
    slimeMesh.position.y = 0.72;
    pGrp.add(slimeMesh);

    // 围绕小宝宝转圈的发光火星珠子
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
    const orbGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const orbs = [];
    for (let oi = 0; oi < 5; oi++) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      pGrp.add(m);
      orbs.push(m);
    }

    root.add(pGrp);
    track.lavaSlimePickup = {
      x: px,
      y: py,
      z: pz,
      d,
      lat,
      group: pGrp,
      slimeMesh,
      padRing,
      padCore,
      orbs,
      claimedBy: new WeakSet(),
      playerClaimed: false,
    };
  }

  // --- 最后一圈火山喷发事件系统（预分配大火球、红圈预警与双倍油车级冲击波） ---
  if (trackCfg.volcanoEruption) {
    const eCfg = trackCfg.volcanoEruption;
    const fireballs = [];
    const fbCoreGeo = new THREE.SphereGeometry(2.35, 14, 10);
    const fbCrustGeo = new THREE.DodecahedronGeometry(2.85, 1);
    const warnOuterGeo = new THREE.RingGeometry(VOLCANO_FIREBALL_RADIUS - 1.15, VOLCANO_FIREBALL_RADIUS, 40);
    warnOuterGeo.rotateX(-Math.PI / 2);
    const warnFillGeo = new THREE.CircleGeometry(VOLCANO_FIREBALL_RADIUS - 0.35, 36);
    warnFillGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 8; i++) {
      const fbGrp = new THREE.Group();
      const coreM = new THREE.MeshBasicMaterial({ color: 0xffe46b });
      const crustM = new THREE.MeshStandardMaterial({
        color: 0x3b140c,
        emissive: 0xff3c00,
        emissiveIntensity: 1.85,
        roughness: 0.7,
        flatShading: true,
      });
      const haloM = new THREE.MeshBasicMaterial({
        color: 0xff6a14,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      fbGrp.add(new THREE.Mesh(fbCoreGeo, coreM));
      const crust = new THREE.Mesh(fbCrustGeo, crustM);
      fbGrp.add(crust);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(3.8, 10, 8), haloM);
      fbGrp.add(halo);
      fbGrp.visible = false;
      root.add(fbGrp);

      const warnGrp = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff2208,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xff4800,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const outerMesh = new THREE.Mesh(warnOuterGeo, outerMat);
      const fillMesh = new THREE.Mesh(warnFillGeo, fillMat);
      fillMesh.position.y = 0.03;
      warnGrp.add(outerMesh, fillMesh);
      warnGrp.visible = false;
      root.add(warnGrp);

      fireballs.push({
        active: false,
        group: fbGrp,
        crust,
        warnGroup: warnGrp,
        outerMesh,
        outerMat,
        fillMesh,
        fillMat,
        sx: 0, sy: 0, sz: 0,
        tx: 0, ty: 0, tz: 0,
        targetD: 0,
        targetLat: 0,
        targetBranchId: null,
        targetHd: 0,
        targetSlope: 0,
        targetBank: 0,
        peakY: 320,
        t: 0,
        dur: 2.1,
        trailCd: 0,
      });
    }

    // 陨石砸地后留下的滚烫岩浆滩对象池（带焦黑岩边、流动熔岩纹与冒泡岩浆泡，踩上去同样冒火加速）
    const makeOrganicPuddleGeo = (radius, segs, seed) => {
      const g = new THREE.CircleGeometry(radius, segs);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      for (let vi = 1; vi < pos.count; vi++) {
        const vx = pos.getX(vi);
        const vz = pos.getZ(vi);
        const ang = Math.atan2(vz, vx);
        const wob = 1.0 + 0.14 * Math.sin(ang * 3 + seed) + 0.09 * Math.cos(ang * 5 - seed * 1.7) + 0.06 * Math.sin(ang * 7 + seed * 0.8);
        pos.setX(vi, vx * wob);
        pos.setZ(vi, vz * wob);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      return g;
    };
    const puddleRimGeo = makeOrganicPuddleGeo(7.4, 28, 1.3);
    const puddleCoreGeo = makeOrganicPuddleGeo(6.4, 28, 1.3);
    const puddleHotGeo = makeOrganicPuddleGeo(3.8, 20, 2.7);
    const puddleBubbleGeo = new THREE.SphereGeometry(0.62, 8, 6);
    const lavaPuddles = [];
    for (let i = 0; i < 10; i++) {
      const pGrp = new THREE.Group();
      const inner = new THREE.Group();
      pGrp.add(inner);

      const rimMat = new THREE.MeshStandardMaterial({
        color: 0x260c07,
        emissive: 0x5c1404,
        emissiveIntensity: 0.55,
        roughness: 0.92,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const rimMesh = new THREE.Mesh(puddleRimGeo, rimMat);
      inner.add(rimMesh);

      const lavaMat = new THREE.MeshBasicMaterial({
        map: assets.lavaPoolTex || null,
        color: assets.lavaPoolTex ? 0xffffff : 0xff5e14,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
      const lavaMesh = new THREE.Mesh(puddleCoreGeo, lavaMat);
      lavaMesh.position.y = 0.04;
      inner.add(lavaMesh);

      const hotMat = new THREE.MeshBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
      });
      const hotMesh = new THREE.Mesh(puddleHotGeo, hotMat);
      hotMesh.position.y = 0.08;
      inner.add(hotMesh);

      const bubbles = [];
      const bubMat = new THREE.MeshBasicMaterial({
        color: 0xffb830,
        transparent: true,
        opacity: 0.92,
      });
      for (let bi = 0; bi < 5; bi++) {
        const ang = (bi / 5) * Math.PI * 2 + i * 0.7;
        const rad = 1.6 + (bi % 3) * 1.9;
        const bm = new THREE.Mesh(puddleBubbleGeo, bubMat);
        bm.position.set(Math.cos(ang) * rad, 0.14, Math.sin(ang) * rad);
        inner.add(bm);
        bubbles.push({
          mesh: bm,
          phase: bi * 1.25 + i * 0.6,
          speed: 0.85 + (bi % 3) * 0.28,
        });
      }

      pGrp.visible = false;
      root.add(pGrp);
      lavaPuddles.push({
        active: false,
        group: pGrp,
        inner,
        rimMat,
        lavaMat,
        hotMat,
        bubMat,
        bubbles,
        x: 0,
        y: 0,
        z: 0,
        radius: 8.2,
        baseScale: 1.0,
        age: 0,
        maxLife: 18.0,
        smokeCd: 0,
        cd: new WeakMap(),
      });
    }

    // 空地与荒原全图砸击陨石对象池（14颗独立大型火球 + 对应空地落点熔岩弹坑，全图平地与山坡到处狂砸）
    const groundMeteors = [];
    for (let i = 0; i < 14; i++) {
      const fbGrp = new THREE.Group();
      const coreM = new THREE.MeshBasicMaterial({ color: 0xffe46b });
      const crustM = new THREE.MeshStandardMaterial({
        color: 0x38120a,
        emissive: 0xff3c00,
        emissiveIntensity: 1.95,
        roughness: 0.68,
        flatShading: true,
      });
      const haloM = new THREE.MeshBasicMaterial({
        color: 0xff6a14,
        transparent: true,
        opacity: 0.54,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      fbGrp.add(new THREE.Mesh(fbCoreGeo, coreM));
      const crust = new THREE.Mesh(fbCrustGeo, crustM);
      fbGrp.add(crust);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), haloM);
      fbGrp.add(halo);
      fbGrp.visible = false;
      root.add(fbGrp);

      const gWarnGrp = new THREE.Group();
      const gOuterMat = new THREE.MeshBasicMaterial({
        color: 0xff3b0a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const gOuterMesh = new THREE.Mesh(warnOuterGeo, gOuterMat);
      gWarnGrp.add(gOuterMesh);
      gWarnGrp.visible = false;
      root.add(gWarnGrp);

      groundMeteors.push({
        active: false,
        group: fbGrp,
        crust,
        warnGroup: gWarnGrp,
        outerMat: gOuterMat,
        sx: 0, sy: 0, sz: 0,
        tx: 0, ty: 0, tz: 0,
        peakY: 340,
        scale: 1.4,
        t: 0,
        dur: 2.0,
        trailCd: 0,
      });
    }

    const groundPuddles = [];
    for (let i = 0; i < 14; i++) {
      const pGrp = new THREE.Group();
      const inner = new THREE.Group();
      pGrp.add(inner);

      const rimMat = new THREE.MeshStandardMaterial({
        color: 0x220a06,
        emissive: 0x6b1605,
        emissiveIntensity: 0.65,
        roughness: 0.92,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      inner.add(new THREE.Mesh(puddleRimGeo, rimMat));

      const lavaMat = new THREE.MeshBasicMaterial({
        map: assets.lavaPoolTex || null,
        color: assets.lavaPoolTex ? 0xffffff : 0xff5e14,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
      const lavaMesh = new THREE.Mesh(puddleCoreGeo, lavaMat);
      lavaMesh.position.y = 0.05;
      inner.add(lavaMesh);

      const hotMat = new THREE.MeshBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
      });
      const hotMesh = new THREE.Mesh(puddleHotGeo, hotMat);
      hotMesh.position.y = 0.09;
      inner.add(hotMesh);

      pGrp.visible = false;
      root.add(pGrp);
      groundPuddles.push({
        active: false,
        group: pGrp,
        inner,
        rimMat,
        lavaMat,
        hotMat,
        x: 0, y: 0, z: 0,
        baseScale: 1.25,
        age: 0,
        maxLife: 24.0,
        smokeCd: 0,
      });
    }

    // 火山口冲天喷发熔岩柱 + 巨型黑红蘑菇火山灰云冠（喷发触发后全图任何角落抬头就能震撼看到）
    const plumeGrp = new THREE.Group();
    plumeGrp.position.set(eCfg.craterX ?? -380, 162, eCfg.craterZ ?? 240);
    const plumeCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffd452,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const plumeCore = new THREE.Mesh(new THREE.CylinderGeometry(18, 42, 330, 14, 1, true), plumeCoreMat);
    plumeCore.position.y = 165;
    plumeGrp.add(plumeCore);

    const plumeOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff3b08,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const plumeOuter = new THREE.Mesh(new THREE.CylinderGeometry(42, 68, 410, 14, 1, true), plumeOuterMat);
    plumeOuter.position.y = 205;
    plumeGrp.add(plumeOuter);

    const ashCrownMat = new THREE.MeshLambertMaterial({
      color: 0x1f0a09,
      emissive: 0x5c1106,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.88,
    });
    const ashCrown = new THREE.Group();
    ashCrown.position.y = 405;
    const crownGeo = new THREE.DodecahedronGeometry(68, 1);
    for (let ci = 0; ci < 7; ci++) {
      const a = (ci / 7) * Math.PI * 2;
      const m = new THREE.Mesh(crownGeo, ashCrownMat);
      m.position.set(ci === 0 ? 0 : Math.cos(a) * 86, ci === 0 ? 34 : (ci % 2) * 18, ci === 0 ? 0 : Math.sin(a) * 86);
      m.scale.set(ci === 0 ? 1.55 : 1.15, 0.72, ci === 0 ? 1.55 : 1.15);
      ashCrown.add(m);
    }
    plumeGrp.add(ashCrown);
    plumeGrp.visible = false;
    root.add(plumeGrp);

    // 喷发全屏漫天火山灰与灼热火星暴雨（紧随镜头下落飘洒）
    const ashCount = 520;
    const ashPos = new Float32Array(ashCount * 3);
    const ashCol = new Float32Array(ashCount * 3);
    for (let i = 0; i < ashCount; i++) {
      ashPos[i * 3] = (Math.random() - 0.5) * 180;
      ashPos[i * 3 + 1] = Math.random() * 80;
      ashPos[i * 3 + 2] = (Math.random() - 0.5) * 180;
      const isEmber = i % 3 !== 0;
      ashCol[i * 3] = isEmber ? 1.0 : 0.22;
      ashCol[i * 3 + 1] = isEmber ? (0.34 + Math.random() * 0.42) : 0.14;
      ashCol[i * 3 + 2] = isEmber ? 0.06 : 0.12;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
    ashGeo.setAttribute('color', new THREE.BufferAttribute(ashCol, 3));
    const ashPoints = new THREE.Points(
      ashGeo,
      new THREE.PointsMaterial({
        size: 1.05,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    ashPoints.frustumCulled = false;
    ashPoints.visible = false;
    root.add(ashPoints);

    const shockwaves = [];
    const eRingGeo = new THREE.TorusGeometry(1.0, 0.22, 8, 32);
    const eBallGeo = new THREE.SphereGeometry(1.0, 14, 10);
    for (let i = 0; i < 14; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff5a12,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ballMat = new THREE.MeshBasicMaterial({
        color: 0xff2a06,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff2a6,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(eRingGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      grp.add(ring);
      const ball = new THREE.Mesh(eBallGeo, ballMat);
      grp.add(ball);
      const core = new THREE.Mesh(eBallGeo, coreMat);
      grp.add(core);
      grp.visible = false;
      root.add(grp);
      shockwaves.push({
        group: grp,
        ring, ringMat,
        ball, ballMat,
        core, coreMat,
        active: false,
        t: 0,
        dur: 0.95,
      });
    }

    track.volcanoEruption = {
      active: false,
      craterX: eCfg.craterX ?? -380,
      craterY: eCfg.craterY ?? 222,
      craterZ: eCfg.craterZ ?? 240,
      spawnCd: 0.4,
      groundSpawnCd: 0.15,
      intensity: 0,
      lightningCd: 1.8,
      lightningFlash: 0,
      fireballs,
      groundMeteors,
      shockwaves,
      lavaPuddles,
      groundPuddles,
      puddleCursor: 0,
      groundPuddleCursor: 0,
      plumeGrp,
      plumeCore,
      plumeOuter,
      ashCrown,
      ashPoints,
      ashGeo,
      origEnv: null,
    };
  }
}

function snapshotEruptionEnv(er, ctx) {
  if (!er || er.origEnv || !ctx) return;
  const scene = ctx.scene;
  const skyU = ctx.skyMesh?.material?.uniforms;
  const cloudColors = [];
  if (ctx.cloudsGroup) {
    ctx.cloudsGroup.traverse((o) => {
      if (o.isSprite && o.material?.color) cloudColors.push({ mat: o.material, color: o.material.color.clone() });
    });
  }
  er.origEnv = {
    fogColor: scene?.fog ? scene.fog.color.clone() : null,
    fogNear: scene?.fog ? scene.fog.near : null,
    fogFar: scene?.fog ? scene.fog.far : null,
    bgColor: scene?.background?.isColor ? scene.background.clone() : null,
    envIntensity: typeof scene?.environmentIntensity === 'number' ? scene.environmentIntensity : null,
    skyTop: skyU?.top?.value ? skyU.top.value.clone() : null,
    skyHorizon: skyU?.horizon?.value ? skyU.horizon.value.clone() : null,
    skyBottom: skyU?.bottom?.value ? skyU.bottom.value.clone() : null,
    skySunColor: skyU?.sunColor?.value ? skyU.sunColor.value.clone() : null,
    skyHasSun: skyU?.uHasSun ? skyU.uHasSun.value : null,
    sunColor: ctx.sun?.color ? ctx.sun.color.clone() : null,
    sunIntensity: typeof ctx.sun?.intensity === 'number' ? ctx.sun.intensity : null,
    hemiSky: ctx.hemiLight?.color ? ctx.hemiLight.color.clone() : null,
    hemiGround: ctx.hemiLight?.groundColor ? ctx.hemiLight.groundColor.clone() : null,
    hemiIntensity: typeof ctx.hemiLight?.intensity === 'number' ? ctx.hemiLight.intensity : null,
    cloudColors,
  };
}

function restoreEruptionEnv(er, scene, envCtx) {
  const orig = er?.origEnv;
  if (!orig) return;
  if (scene?.fog && orig.fogColor) {
    scene.fog.color.copy(orig.fogColor);
    if (orig.fogNear != null) scene.fog.near = orig.fogNear;
    if (orig.fogFar != null) scene.fog.far = orig.fogFar;
  }
  if (scene?.background?.isColor && orig.bgColor) scene.background.copy(orig.bgColor);
  if (scene && orig.envIntensity != null) scene.environmentIntensity = orig.envIntensity;
  const skyU = envCtx?.skyMesh?.material?.uniforms;
  if (skyU) {
    if (skyU.top?.value && orig.skyTop) skyU.top.value.copy(orig.skyTop);
    if (skyU.horizon?.value && orig.skyHorizon) skyU.horizon.value.copy(orig.skyHorizon);
    if (skyU.bottom?.value && orig.skyBottom) skyU.bottom.value.copy(orig.skyBottom);
    if (skyU.sunColor?.value && orig.skySunColor) skyU.sunColor.value.copy(orig.skySunColor);
    if (skyU.uHasSun && orig.skyHasSun != null) skyU.uHasSun.value = orig.skyHasSun;
  }
  if (envCtx?.sun) {
    if (orig.sunColor) envCtx.sun.color.copy(orig.sunColor);
    if (orig.sunIntensity != null) envCtx.sun.intensity = orig.sunIntensity;
  }
  if (envCtx?.hemiLight) {
    if (orig.hemiSky) envCtx.hemiLight.color.copy(orig.hemiSky);
    if (orig.hemiGround) envCtx.hemiLight.groundColor.copy(orig.hemiGround);
    if (orig.hemiIntensity != null) envCtx.hemiLight.intensity = orig.hemiIntensity;
  }
  for (const cc of (orig.cloudColors || [])) {
    if (cc.mat?.color) cc.mat.color.copy(cc.color);
  }
}

export function triggerVolcanoEruption(track, ctx) {
  const er = track?.volcanoEruption;
  if (!er || er.active) return false;
  snapshotEruptionEnv(er, ctx);
  er.active = true;
  er.spawnCd = 0.25;
  er.groundSpawnCd = 0.08;
  er.intensity = 0;
  er.lightningFlash = 1.0;
  er.lightningCd = 2.1;
  if (er.plumeGrp) er.plumeGrp.visible = true;
  if (er.ashPoints) er.ashPoints.visible = true;
  ctx?.hud?.message?.('火山大爆发了', '#ff4d14');
  ctx?.audio?.play?.('tankerBoom');
  ctx?.audio?.play?.('lavaLaunch');
  ctx?.addShake?.(1.35);
  ctx?.hud?.flash?.();
  return true;
}

export function resetVolcanoMechanics(track, racers = [], scene = null, envCtx = null) {
  if (!track) return;
  for (const r of (racers || [])) {
    if (!r) continue;
    r.lavaSlimeShield = false;
    r.blastTumbleT = 0;
    r.blastAirLockT = 0;
    if (r._headLavaSlime) r._headLavaSlime.visible = false;
  }
  if (track.lavaSlimePickup) {
    const pk = track.lavaSlimePickup;
    pk.claimedBy = new WeakSet();
    pk.playerClaimed = false;
    pk.group.visible = true;
    if (pk.slimeMesh?.userData?.jellyMat) pk.slimeMesh.userData.jellyMat.opacity = 0.86;
    pk.padRing.material.opacity = 0.85;
    pk.padCore.material.opacity = 0.34;
  }
  if (track.volcanoEruption) {
    const er = track.volcanoEruption;
    er.active = false;
    er.spawnCd = 0.4;
    er.groundSpawnCd = 0.15;
    er.intensity = 0;
    er.lightningFlash = 0;
    er.puddleCursor = 0;
    er.groundPuddleCursor = 0;
    for (const fb of er.fireballs) {
      fb.active = false;
      fb.group.visible = false;
      fb.warnGroup.visible = false;
    }
    for (const gm of (er.groundMeteors || [])) {
      gm.active = false;
      gm.group.visible = false;
      gm.warnGroup.visible = false;
    }
    for (const sw of er.shockwaves) {
      sw.active = false;
      sw.group.visible = false;
    }
    for (const lp of (er.lavaPuddles || [])) {
      lp.active = false;
      lp.group.visible = false;
      lp.cd = new WeakMap();
    }
    for (const gp of (er.groundPuddles || [])) {
      gp.active = false;
      gp.group.visible = false;
    }
    if (er.plumeGrp) er.plumeGrp.visible = false;
    if (er.ashPoints) er.ashPoints.visible = false;
    restoreEruptionEnv(er, scene, envCtx);
  }
  for (const st of (track.volcanoStations || [])) {
    st.state = 'intact';
    st.explodeT = 0;
    st.stage = 0;
    st.respawnT = 0;
    st.armExtend = 0;
    st.armRailLat = 0;
    st.armRailFwd = 0;
    st.pluggedRacer = null;
    st.plugLocked = false;
    st.pumpSfxT = 0;
    st.pumpsGroup.visible = true;
    st.storageTank.visible = true;
    st.armGroup.visible = true;
    st.armTrolley.visible = true;
    st.roofPivot.position.set(0, st.canopyH, 0);
    st.roofPivot.rotation.set(0, 0, 0);
    st.armTrolley.position.set(0, st.canopyH - 0.65, 0);
    st.armBaseWorld.set(st.x, st.y + st.canopyH - 0.75, st.z);
  }
  for (const d of (track.tankerDebris || [])) {
    d.active = false;
    d.mesh.visible = false;
  }
  for (const sw of (track.tankerShockwaves || [])) {
    sw.active = false;
    sw.group.visible = false;
  }
  for (const bc of (track.puffBloodChunks || [])) {
    bc.active = false;
    bc.mesh.visible = false;
  }
  for (const bp of (track.puffBloodPuddles || [])) {
    bp.active = false;
    bp.mesh.visible = false;
  }
  for (const psw of (track.puffShockwaves || [])) {
    psw.active = false;
    psw.group.visible = false;
  }
  for (const lp of (track.volcanoLavaPools || [])) {
    lp.cd = new WeakMap();
  }
  for (const fz of (track.volcanoFanZones || [])) {
    fz.excite = 0;
    fz.bannerState = 'held';
    fz.bpx = fz.bannerRestX;
    fz.bpy = fz.bannerRestY;
    fz.bpz = 0;
    fz.bvx = 0;
    fz.bvy = 0;
    fz.bvz = 0;
    fz.brx = 0;
    fz.bry = 0;
    fz.brz = 0;
    fz.bannerGroup.position.set(fz.bannerRestX, fz.bannerRestY, 0);
    fz.bannerGroup.rotation.set(0, fz.bannerRestYaw, 0);
    for (const f of fz.fans) {
      f.state = 'cheering';
      f.px = f.restX;
      f.py = f.restY;
      f.pz = f.restZ;
      f.vx = 0;
      f.vy = 0;
      f.vz = 0;
      f.rx = 0;
      f.ry = 0;
      f.rz = 0;
      f.bounces = 0;
      f.group.position.set(f.restX, f.restY, f.restZ);
      f.group.rotation.set(0, f.restYaw, 0);
      f.legL.rotation.set(0, 0, 0);
      f.legR.rotation.set(0, 0, 0);
    }
  }
  for (const tk of (track.tankerTrucks || [])) {
    tk.d = tk.startD;
    tk.lat = tk.baseLat;
    tk.state = 'driving';
    tk.igniteT = 0;
    tk.respawnT = 0;
    tk.skidYaw = 0;
    tk.group.visible = true;
    tk.cabMat.emissive.setHex(0x000000);
    tk.cabMat.emissiveIntensity = 0;
    tk.tankMat.emissive.setHex(0x000000);
    tk.tankMat.emissiveIntensity = 0;
    const pt = track.sample(tk.d, _samp);
    tk.x = pt.x + pt.rx * tk.baseLat;
    tk.y = pt.y;
    tk.z = pt.z + pt.rz * tk.baseLat;
    tk.yaw = pt.hd;
    tk.group.position.set(tk.x, tk.y, tk.z);
    tk.group.rotation.set(0, tk.yaw, 0);
  }
  for (const pb of (track.puffballBombers || [])) {
    pb.x = pb.homeX;
    pb.y = pb.homeY;
    pb.z = pb.homeZ;
    pb.vx = 0;
    pb.vy = 0;
    pb.vz = 0;
    pb.yaw = pb.homeYaw;
    pb.state = 'inCrowd';
    pb.vaultT = 0;
    pb.target = null;
    pb.fuseT = 0;
    pb.respawnT = 0;
    pb.group.visible = true;
    pb.group.position.set(pb.x, pb.y, pb.z);
    pb.group.rotation.set(0, pb.yaw, 0);
    pb.bodyRoot.rotation.set(0, 0, 0);
    pb.bodyRoot.scale.set(1, 1, 1);
    pb.dynMat.emissive.setHex(0x000000);
    pb.dynMat.emissiveIntensity = 0;
  }
  for (const ln of (track.volcanoLaunchers || [])) {
    ln.cd = new WeakMap();
  }
}

function detonateStationStart(track, st, racers, nowTime, ctx) {
  if (st.state !== 'intact') return;
  st.state = 'exploding';
  st.explodeT = 0;
  st.stage = 1;
  st.respawnT = 8.5;
  if (st.pluggedRacer) {
    st.pluggedRacer.fuelPluggedStation = null;
    st.pluggedRacer = null;
  }
  st.plugLocked = false;
  st.armExtend = 0;
  st.pumpsGroup.visible = false;
  st.armGroup.visible = false;
  st.armTrolley.visible = false;

  for (const pw of st.pumpWorldPositions) {
    ctx?.fx?.explode?.(pw.x, pw.y, pw.z);
    ctx?.fx?.sparks?.(pw.x, pw.y + 0.8, pw.z, 18);
  }
  const pMid = st.pumpWorldPositions[0];
  playVolcanoSfx(ctx, 'explode', null, pMid.x, pMid.z);
  const pl = ctx?.player;
  if (pl && Math.hypot(pMid.x - pl.x, pMid.z - pl.z) < 90) {
    ctx?.addShake?.(0.68);
    ctx?.hud?.flash?.();
  }
  for (const r of racers) {
    applySpinOrKnockback(r, pMid.x, pMid.z, 12.5, ctx, false);
  }
  triggerVolcanoChainAt(track, pMid.x, pMid.y, pMid.z, 13.5, racers, nowTime, ctx, st.id);
}

function spawnTankerDebrisAndWave(track, x, y, z) {
  const debris = track.tankerDebris || [];
  for (let i = 0; i < debris.length; i++) {
    const d = debris[i];
    const ang = (i / debris.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
    const hSpd = 14 + Math.random() * 26;
    const vSpd = 14 + Math.random() * 20;
    d.active = true;
    d.x = x + (Math.random() - 0.5) * 3.8;
    d.y = y + 1.4 + Math.random() * 2.2;
    d.z = z + (Math.random() - 0.5) * 3.8;
    d.baseY = y + 0.32;
    d.vx = Math.cos(ang) * hSpd;
    d.vy = vSpd;
    d.vz = Math.sin(ang) * hSpd;
    d.rx = (Math.random() - 0.5) * 18;
    d.ry = (Math.random() - 0.5) * 16;
    d.rz = (Math.random() - 0.5) * 18;
    d.maxLife = 2.4 + Math.random() * 1.4;
    d.life = d.maxLife;
    d.smokeCd = Math.random() * 0.08;
    d.mesh.position.set(d.x, d.y, d.z);
    d.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    d.mesh.scale.setScalar(0.85 + Math.random() * 0.55);
    d.mesh.visible = true;
  }

  const waves = track.tankerShockwaves || [];
  let sw = waves.find((w) => !w.active) || waves[0];
  if (sw) {
    sw.active = true;
    sw.t = 0;
    sw.dur = 0.72;
    sw.group.position.set(x, y + 1.6, z);
    sw.group.visible = true;
    sw.ring.scale.setScalar(1.2);
    sw.ball.scale.setScalar(1.5);
    sw.core.scale.setScalar(1.0);
    sw.ringMat.opacity = 0.96;
    sw.ballMat.opacity = 0.9;
    sw.coreMat.opacity = 0.98;
  }
}

function detonateTankerNow(track, tk, racers, nowTime, ctx) {
  if (tk.state === 'respawning') return;
  tk.state = 'respawning';
  tk.respawnT = 14.0;
  tk.group.visible = false;

  const fx = Math.sin(tk.yaw);
  const fz = Math.cos(tk.yaw);
  ctx?.fx?.explode?.(tk.x, tk.y + 2.4, tk.z);
  ctx?.fx?.explode?.(tk.x + fx * 3.8, tk.y + 3.4, tk.z + fz * 3.8);
  ctx?.fx?.explode?.(tk.x - fx * 3.6, tk.y + 2.8, tk.z - fz * 3.6);
  ctx?.fx?.explode?.(tk.x, tk.y + 5.8, tk.z);
  ctx?.fx?.sparks?.(tk.x, tk.y + 2.8, tk.z, 48);
  spawnTankerDebrisAndWave(track, tk.x, tk.y, tk.z);

  if (ctx?.fx?.smoke) {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 6 + Math.random() * 18;
      const isFire = i < 10;
      ctx.fx.smoke.emit(
        tk.x + (Math.random() - 0.5) * 4.5, tk.y + 2.2 + Math.random() * 2.0, tk.z + (Math.random() - 0.5) * 4.5,
        Math.cos(a) * spd, (isFire ? 10 : 12) + Math.random() * 15, Math.sin(a) * spd,
        1.4 + Math.random() * 1.1, isFire ? 3.2 : 3.6, isFire ? 9.5 : 12.5,
        isFire ? 0.95 : 0.14, isFire ? 0.36 : 0.12, isFire ? 0.08 : 0.11,
        0.9, -1.8, 0.95
      );
    }
  }
  playVolcanoSfx(ctx, 'tankerBoom', null, tk.x, tk.z);
  const pl = ctx?.player;
  if (pl && Math.hypot(tk.x - pl.x, tk.z - pl.z) < 120) {
    ctx?.addShake?.(1.15);
    ctx?.hud?.flash?.();
  }

  for (const r of racers) {
    applyTankerBlast(track, r, tk.x, tk.z, ctx);
  }
  triggerVolcanoChainAt(track, tk.x, tk.y + 1.8, tk.z, 22.0, racers, nowTime, ctx, `tanker_${tk.idx}`);
}

function spawnBloodPuddle(track, x, y, z, scale = 1.0) {
  const pool = track.puffBloodPuddles;
  if (!pool || pool.length === 0) return;
  const idx = (track._bloodPuddleCursor || 0) % pool.length;
  track._bloodPuddleCursor = idx + 1;
  const p = pool[idx];
  p.active = true;
  p.maxLife = 14.0 + Math.random() * 5.0;
  p.life = p.maxLife;
  p.mesh.position.set(x, y + 0.08 + (idx % 5) * 0.004, z);
  p.mesh.rotation.y = Math.random() * Math.PI * 2;
  const sc = (1.35 + Math.random() * 1.45) * scale;
  p.mesh.scale.set(sc, sc * (0.8 + Math.random() * 0.45), 1);
  p.mat.opacity = 0.92;
  p.mesh.visible = true;
}

function spawnBloodBurst(track, x, y, z, count = 32, spreadScale = 1.0, ctx = null) {
  const pool = track.puffBloodChunks;
  if (pool && pool.length > 0) {
    for (let i = 0; i < count; i++) {
      const idx = (track._bloodChunkCursor || 0) % pool.length;
      track._bloodChunkCursor = idx + 1;
      const c = pool[idx];
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const hSpd = (7.5 + Math.random() * 19.5) * spreadScale;
      const vSpd = (8.5 + Math.random() * 16.5) * spreadScale;
      c.active = true;
      c.splatted = false;
      c.x = x + (Math.random() - 0.5) * 1.2;
      c.y = y + 0.75 + Math.random() * 1.1;
      c.z = z + (Math.random() - 0.5) * 1.2;
      c.baseY = y;
      c.vx = Math.cos(ang) * hSpd;
      c.vy = vSpd;
      c.vz = Math.sin(ang) * hSpd;
      c.rx = (Math.random() - 0.5) * 20;
      c.ry = (Math.random() - 0.5) * 18;
      c.rz = (Math.random() - 0.5) * 20;
      c.maxLife = 1.8 + Math.random() * 1.1;
      c.life = c.maxLife;
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.mesh.scale.setScalar((0.75 + Math.random() * 0.85) * spreadScale);
      c.mesh.visible = true;
    }
  }
  spawnBloodPuddle(track, x, y, z, 1.45 * spreadScale);
  if (ctx?.fx?.smoke) {
    const mistCount = Math.min(28, Math.max(8, Math.round(count * 0.78)));
    for (let i = 0; i < mistCount; i++) {
      const a = (i / mistCount) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (4.5 + Math.random() * 13.5) * spreadScale;
      const bright = i % 3 === 0;
      ctx.fx.smoke.emit(
        x + (Math.random() - 0.5) * 1.6, y + 0.8 + Math.random() * 0.9, z + (Math.random() - 0.5) * 1.6,
        Math.cos(a) * spd, (4.0 + Math.random() * 10.5) * spreadScale, Math.sin(a) * spd,
        0.9 + Math.random() * 0.7, 1.4, 5.4 * spreadScale,
        bright ? 0.90 : 0.72, bright ? 0.08 : 0.03, bright ? 0.09 : 0.05,
        0.92, -1.6, 0.93
      );
    }
  }
}

function blastFanZonesAt(track, wx, wy, wz, radius, ctx) {
  const zones = track.volcanoFanZones || [];
  if (zones.length === 0) return;
  const hitR = radius + 9.0;
  const hitR2 = hitR * hitR;

  for (const fz of zones) {
    // Quick zone bounding sphere rejection
    const zdx = wx - fz.x;
    const zdz = wz - fz.z;
    if (zdx * zdx + zdz * zdz > (hitR + 28.0) * (hitR + 28.0)) continue;
    if (Math.abs(wy - fz.y) > 16.0) continue;

    // Convert world blast point into fan zone local coordinates
    const cosY = Math.cos(fz.yaw);
    const sinY = Math.sin(fz.yaw);
    const lx = zdx * cosY - zdz * sinY;
    const lz = zdx * sinY + zdz * cosY;
    let bannerHit = false;
    let bloodBurstCount = 0;

    for (const f of fz.fans) {
      if (f.state !== 'cheering') continue;
      const dx = f.px - lx;
      const dz = f.pz - lz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= hitR2) continue;

      const d = Math.sqrt(d2);
      const power = clamp(1 - d / hitR, 0.25, 1.0);
      const nx = d > 0.08 ? dx / d : (Math.random() - 0.5);
      const nz = d > 0.08 ? dz / d : (Math.random() - 0.5);
      const nLen = Math.hypot(nx, nz) || 1;
      const hSpd = (11.0 + 23.0 * power) * (0.82 + Math.random() * 0.36);

      f.state = 'flying';
      f.vx = (nx / nLen) * hSpd + (Math.random() - 0.5) * 4.5;
      f.vz = (nz / nLen) * hSpd + (Math.random() - 0.5) * 4.5;
      f.vy = (13.0 + 15.5 * power) * (0.85 + Math.random() * 0.35);
      f.rx = (Math.random() - 0.5) * 18;
      f.ry = (Math.random() - 0.5) * 16;
      f.rz = (Math.random() - 0.5) * 18;
      f.bounces = 0;
      f.floorY = 0.24;
      if (f.isBannerHolder) bannerHit = true;

      if (bloodBurstCount < 5) {
        bloodBurstCount++;
        const fanWx = fz.x + f.px * cosY + f.pz * sinY;
        const fanWz = fz.z - f.px * sinY + f.pz * cosY;
        spawnBloodBurst(track, fanWx, fz.y + f.py, fanWz, 6, 0.68, ctx);
        ctx?.fx?.sparks?.(fanWx, fz.y + f.py + 1.0, fanWz, 6);
      }
    }

    if (fz.bannerState === 'held') {
      const bdx = fz.bpx - lx;
      const bdz = fz.bpz - lz;
      if (bannerHit || bdx * bdx + bdz * bdz < hitR2) {
        const bd = Math.hypot(bdx, bdz) || 1;
        fz.bannerState = 'flying';
        fz.bvx = (bdx / bd) * 14 + (Math.random() - 0.5) * 5;
        fz.bvz = (bdz / bd) * 14 + (Math.random() - 0.5) * 5;
        fz.bvy = 14 + Math.random() * 8;
        fz.brx = (Math.random() - 0.5) * 10;
        fz.bry = (Math.random() - 0.5) * 10;
        fz.brz = (Math.random() - 0.5) * 10;
      }
    }
  }
}

function detonatePuffballNow(track, pb, racers, nowTime, ctx) {
  if (pb.state === 'dead') return;
  pb.state = 'dead';
  pb.respawnT = 0; // 炸过就没了，整局比赛绝不原地再刷出来
  pb.target = null;
  pb.group.visible = false;

  ctx?.fx?.explode?.(pb.x, pb.y + 1.0, pb.z);
  ctx?.fx?.explode?.(pb.x + 1.3, pb.y + 1.8, pb.z - 0.9);
  ctx?.fx?.explode?.(pb.x - 1.1, pb.y + 1.5, pb.z + 1.1);
  ctx?.fx?.sparks?.(pb.x, pb.y + 1.1, pb.z, 36);

  // 强力四溅血块 + 血雾 + 地面持久血渍 + 血红冲击波
  spawnBloodBurst(track, pb.x, pb.y, pb.z, 36, 1.18, ctx);
  const pWaves = track.puffShockwaves || [];
  const psw = pWaves.find((w) => !w.active) || pWaves[0];
  if (psw) {
    psw.active = true;
    psw.t = 0;
    psw.dur = 0.56;
    psw.group.position.set(pb.x, pb.y + 1.1, pb.z);
    psw.group.visible = true;
    psw.ring.scale.setScalar(1.0);
    psw.ball.scale.setScalar(1.1);
    psw.ringMat.opacity = 0.95;
    psw.ballMat.opacity = 0.82;
  }

  if (ctx?.fx?.smoke) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 5.5 + Math.random() * 14;
      ctx.fx.smoke.emit(
        pb.x + (Math.random() - 0.5) * 1.6, pb.y + 1.0 + Math.random() * 0.8, pb.z + (Math.random() - 0.5) * 1.6,
        Math.cos(a) * spd, 4.5 + Math.random() * 11, Math.sin(a) * spd,
        1.0 + Math.random() * 0.75, 1.8, 6.2,
        0.96, 0.86, 0.84, 0.88, -1.0, 0.93
      );
    }
  }
  playVolcanoSfx(ctx, 'puffballBoom', null, pb.x, pb.z);
  const pl = ctx?.player;
  if (pl && Math.hypot(pb.x - pl.x, pb.z - pl.z) < 95) {
    ctx?.addShake?.(0.85);
    ctx?.hud?.flash?.();
  }

  for (const r of racers) {
    applyPuffballBlast(track, r, pb.x, pb.z, ctx);
  }
  triggerVolcanoChainAt(track, pb.x, pb.y + 0.8, pb.z, 15.5, racers, nowTime, ctx, `puff_${pb.idx}`);
}

export function triggerVolcanoChainAt(track, x, y, z, radius, racers, nowTime, ctx, sourceId = '') {
  if (!track) return;
  const r2 = radius * radius;

  // 0. Blast nearby cheerleaders & spectator fans sky-high (permanent death for this race!)
  blastFanZonesAt(track, x, y, z, radius, ctx);

  // 1. Chain into Gas Station pumps & storage tank
  for (const st of (track.volcanoStations || [])) {
    if (st.state !== 'intact' || st.id === sourceId) continue;
    let hit = false;
    for (const pw of st.pumpWorldPositions) {
      const dx = pw.x - x, dz = pw.z - z;
      if (dx * dx + dz * dz < r2) { hit = true; break; }
    }
    if (!hit) {
      const dx = st.tankWorldPos.x - x, dz = st.tankWorldPos.z - z;
      if (dx * dx + dz * dz < (radius + 3.5) * (radius + 3.5)) hit = true;
    }
    if (hit) detonateStationStart(track, st, racers, nowTime, ctx);
  }

  // 2. Chain into Runaway Tanker Trucks
  for (const tk of (track.tankerTrucks || [])) {
    if (tk.state !== 'driving' || `tanker_${tk.idx}` === sourceId) continue;
    const dx = tk.x - x, dz = tk.z - z;
    if (dx * dx + dz * dz < (radius + 3.8) * (radius + 3.8)) {
      tk.state = 'igniting';
      tk.igniteT = 0.24;
      playVolcanoSfx(ctx, 'tankerHiss', null, tk.x, tk.z);
    }
  }

  // 3. Chain into 马勃胡阿巴 (including ones hiding in the stands if the stands get bombed!)
  for (const pb of (track.puffballBombers || [])) {
    if (pb.state === 'dead' || `puff_${pb.idx}` === sourceId) continue;
    const dx = pb.x - x, dz = pb.z - z;
    if (dx * dx + dz * dz < (radius + 3.0) * (radius + 3.0)) {
      detonatePuffballNow(track, pb, racers, nowTime, ctx);
    }
  }

  // 4. Chain into ordinary explosive barrels on track.explosives
  for (const ex of (track.explosives || [])) {
    if (!ex.active) continue;
    const dx = ex.x - x, dz = ex.z - z;
    if (dx * dx + dz * dz < r2 && Math.abs(ex.y - y) < 6.0) {
      ex.chainT = Math.min(ex.chainT > 0 ? ex.chainT : 0.12, 0.12);
    }
  }
}

export function resolveVolcanoMechanicsFixed(track, racers, dt, nowTime, ctx) {
  if (!track) return;
  const halfW = track.halfW || 14;

  // --- 1. Full-Road Interactive Gas Stations ---
  for (const st of (track.volcanoStations || [])) {
    if (st.state === 'exploding') {
      st.explodeT += dt;
      if (st.stage < 2 && st.explodeT >= 0.42) {
        st.stage = 2;
        st.roofPivot.position.y = st.canopyH - 0.85;
        st.roofPivot.rotation.z = 0.14 * st.side;
        st.roofPivot.rotation.x = -0.09;
        playVolcanoSfx(ctx, 'stationBoom', null, st.centerX, st.centerZ);
        const pl = ctx?.player;
        if (pl && Math.hypot(st.centerX - pl.x, st.centerZ - pl.z) < 95) {
          ctx?.addShake?.(0.55);
        }
        ctx?.fx?.explode?.(st.centerX, st.y + st.canopyH - 0.5, st.centerZ);
        if (ctx?.fx?.smoke) {
          for (let i = 0; i < 10; i++) {
            ctx.fx.smoke.emit(
              st.centerX + (Math.random() - 0.5) * 10, st.y + st.canopyH - 0.8, st.centerZ + (Math.random() - 0.5) * 10,
              (Math.random() - 0.5) * 5, 7 + Math.random() * 7, (Math.random() - 0.5) * 5,
              1.3 + Math.random() * 0.7, 2.2, 7.5,
              0.15, 0.14, 0.14, 0.85, -1.2, 0.96
            );
          }
        }
      }
      if (st.stage < 3 && st.explodeT >= 0.88) {
        st.stage = 3;
        st.state = 'destroyed';
        st.storageTank.visible = false;
        const tp = st.tankWorldPos;
        ctx?.fx?.explode?.(tp.x, tp.y + 1.5, tp.z);
        ctx?.fx?.explode?.(tp.x, tp.y + 4.5, tp.z);
        ctx?.fx?.sparks?.(tp.x, tp.y + 2.5, tp.z, 30);
        if (ctx?.fx?.smoke) {
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const spd = 5 + Math.random() * 12;
            ctx.fx.smoke.emit(
              tp.x, tp.y + 2.5, tp.z,
              Math.cos(a) * spd, 10 + Math.random() * 12, Math.sin(a) * spd,
              1.5 + Math.random() * 0.9, 3.0, 10.5,
              0.18, 0.12, 0.1, 0.9, -1.4, 0.96
            );
          }
        }
        playVolcanoSfx(ctx, 'tankerBoom', null, tp.x, tp.z);
        const pl = ctx?.player;
        if (pl && Math.hypot(tp.x - pl.x, tp.z - pl.z) < 110) {
          ctx?.addShake?.(0.95);
          ctx?.hud?.flash?.();
        }
        for (const r of racers) {
          applySpinOrKnockback(r, tp.x, tp.z, 20.5, ctx, true);
        }
        triggerVolcanoChainAt(track, tp.x, tp.y, tp.z, 20.5, racers, nowTime, ctx, st.id);
      }
      st.armExtend = Math.max(0, st.armExtend - dt * 4.0);
      continue;
    }

    if (st.state === 'destroyed') {
      st.respawnT -= dt;
      st.armExtend = 0;
      if (st.respawnT <= 0) {
        st.state = 'intact';
        st.stage = 0;
        st.pumpsGroup.visible = true;
        st.storageTank.visible = true;
        st.armGroup.visible = true;
        st.armTrolley.visible = true;
        st.roofPivot.position.set(0, st.canopyH, 0);
        st.roofPivot.rotation.set(0, 0, 0);
      }
      continue;
    }

    const bayRacers = [];
    let visualTarget = null;
    let visualLat = 0;
    let visualDd = 0;
    let bestDist2 = 1e9;
    const isItemMode = !!ctx?.itemMode;

    for (const r of racers) {
      if (!r || r.trainAirT > 0 || r.policeGone || r.isKidneyGuard) continue;
      if (Math.abs(r.y - st.y) > 8.5) continue;

      const rx = r.x - st.x;
      const rz = r.z - st.z;
      const dd = rx * st.fwdX + rz * st.fwdZ;
      if (Math.abs(dd) > 27.0) continue;
      const lat = rx * st.rightX + rz * st.rightZ;

      // (a) Pump smash -> Whole-station chain explosion (BOTH player AND speeding AIs can blow up pumps; AIs actively slowing to refuel won't accidentally detonate!)
      const meleeHit = (r.attackT || 0) > 0.05;
      const hitRad = meleeHit ? 4.2 : 2.35;
      const canTriggerPump = r.isPlayer
        ? (!(r.resetT > 0) && (meleeHit || Math.abs(r.s || 0) > 9.0))
        : (!r.aiRefuelStation && !(r.resetT > 0) && (meleeHit || Math.abs(r.s || 0) > 16.0 || (r.blastTumbleT || 0) > 0));
      if (canTriggerPump) {
        for (const pw of st.pumpWorldPositions) {
          const pdx = r.x - pw.x, pdz = r.z - pw.z;
          if (pdx * pdx + pdz * pdz < hitRad * hitRad) {
            detonateStationStart(track, st, racers, nowTime, ctx);
            break;
          }
        }
      }
      if (st.state !== 'intact') break;

      // (b) Full-Road Stationary / Slow / Reset Refueling Zone (ENTIRE road width! Slow down < 20 m/s or press Reset anywhere on this stretch!)
      const inFullRoadBay = Math.abs(dd) <= 26.0 && Math.abs(lat) <= halfW + 2.5;
      const speedThresh = r.fuelPluggedStation === st ? 24.0 : 20.0;
      const isResettingHere = (r.resetT || 0) > 0 || (r.resetPoseT || 0) > 0;
      const needsFuel = r.isPlayer
        ? (isItemMode
          ? ((r.fireBoostT || 0) < 2.6 || (r.smallBoost || 0) < 0.8)
          : ((r.nitroCount ?? 0) < 2 || (r.gauge ?? 0) < 0.999))
        : ((r.aiFuelCharge ?? 0) < 1 && (r.nitroTime ?? 0) <= 0.45);

      if (inFullRoadBay && (isResettingHere || Math.abs(r.s || 0) < speedThresh) && !r.spin && needsFuel) {
        bayRacers.push(r);
        r.fuelPluggedStation = st;
        const d2 = rx * rx + rz * rz;
        if (r.isPlayer) {
          visualTarget = r;
          visualLat = clamp(lat, -halfW + 1.0, halfW - 1.0);
          visualDd = clamp(dd, -14.5, 14.5);
          bestDist2 = -1;
        } else if (bestDist2 >= 0 && d2 < bestDist2) {
          bestDist2 = d2;
          visualTarget = r;
          visualLat = clamp(lat, -halfW + 1.0, halfW - 1.0);
          visualDd = clamp(dd, -14.5, 14.5);
        }
      } else if (r.fuelPluggedStation === st) {
        r.fuelPluggedStation = null;
      }
    }

    if (st.state !== 'intact') continue;

    if (st.pluggedRacer && !bayRacers.includes(st.pluggedRacer)) {
      st.pluggedRacer.fuelPluggedStation = null;
      st.pluggedRacer = null;
    }

    if (visualTarget && bayRacers.length > 0) {
      st.pluggedRacer = visualTarget;
      // Overhead trolley glides directly over whichever lane the refueling racer is in!
      const lerpK = Math.min(1, dt * 12.0);
      st.armRailLat += (visualLat - st.armRailLat) * lerpK;
      st.armRailFwd += (visualDd * 0.55 - st.armRailFwd) * lerpK;
      st.armTrolley.position.set(st.armRailLat * st.rightSign, st.canopyH - 0.65, st.armRailFwd);
      st.armBaseWorld.set(
        st.x + st.rightX * st.armRailLat + st.fwdX * st.armRailFwd,
        st.y + st.canopyH - 0.75,
        st.z + st.rightZ * st.armRailLat + st.fwdZ * st.armRailFwd
      );

      st.armTargetPos.set(visualTarget.x, visualTarget.y + 1.15, visualTarget.z);
      st.armExtend = Math.min(1, st.armExtend + dt * 11.0);

      if (st.armExtend >= 0.20) {
        if (!st.plugLocked) {
          st.plugLocked = true;
          st.pumpSfxT = 0;
          playVolcanoSfx(ctx, 'fuelPlug', visualTarget, visualTarget.x, visualTarget.z);
          ctx?.fx?.sparks?.(visualTarget.x, visualTarget.y + 1.2, visualTarget.z, 14);
          if (visualTarget.isPlayer) ctx?.addShake?.(0.18);
        }

        // Ultra-responsive 3x+ refueling rate for ALL qualifying racers stopped/slow/reset on the station stretch
        for (const r of bayRacers) {
          const chargeMult = r.charStats?.chargeMult ?? 1.0;
          const chargeRate = 3 * TUNE.gaugeRate * chargeMult * 2.2;
          if (r.isPlayer) {
            if (isItemMode) {
              r.itemFuelCharge = (r.itemFuelCharge || 0) + chargeRate * dt;
              if (r.itemFuelCharge >= 1) {
                r.itemFuelCharge = 0;
                r.fireBoostT = Math.max(r.fireBoostT || 0, 3.6);
                r.smallBoost = Math.max(r.smallBoost || 0, 1.3);
                r.smallBoostPower = Math.max(r.smallBoostPower || 0, 14);
                ctx?.audio?.play?.('gauge');
                ctx?.fx?.boostBurst?.(r, 0xffaa22);
                ctx?.fx?.sparks?.(r.x, r.y + 1.4, r.z, 18);
              }
            } else if ((r.nitroCount ?? 0) < 2) {
              r.gauge = (r.gauge || 0) + chargeRate * dt;
              while (r.gauge >= 1 && (r.nitroCount || 0) < 2) {
                r.gauge -= 1;
                r.nitroCount = Math.min(2, (r.nitroCount || 0) + 1);
                ctx?.audio?.play?.('gauge');
                ctx?.fx?.sparks?.(r.x, r.y + 1.4, r.z, 16);
              }
            } else if ((r.gauge ?? 0) < 1) {
              r.gauge = Math.min(1, (r.gauge || 0) + chargeRate * dt);
            }
          } else {
            r.aiFuelCharge = Math.min(1, (r.aiFuelCharge || 0) + chargeRate * dt);
            if (r.aiFuelCharge >= 1) {
              r.nitroTime = Math.max(r.nitroTime || 0, 3.4);
              r.s = Math.max(r.s || 0, 38);
              r.aiRefuelStation = null;
              r.aiRefuelWant = false;
              r.aiRefuelCd = 14.0;
              r.aiRefuelWaitT = 0;
              r.fuelPluggedStation = null;
              ctx?.fx?.boostBurst?.(r, 0xffaa22);
            }
          }
        }

        st.pumpSfxT -= dt;
        if (st.pumpSfxT <= 0) {
          st.pumpSfxT = 0.22;
          playVolcanoSfx(ctx, 'fuelPump', visualTarget, visualTarget.x, visualTarget.z);
          ctx?.fx?.sparks?.(visualTarget.x, visualTarget.y + 1.15, visualTarget.z, 5);
        }
      }
    } else {
      st.plugLocked = false;
      st.armExtend = Math.max(0, st.armExtend - dt * 4.5);
      const backK = Math.min(1, dt * 3.8);
      st.armRailLat *= (1 - backK);
      st.armRailFwd *= (1 - backK);
      st.armTrolley.position.set(st.armRailLat * st.rightSign, st.canopyH - 0.65, st.armRailFwd);
      st.armBaseWorld.set(
        st.x + st.rightX * st.armRailLat + st.fwdX * st.armRailFwd,
        st.y + st.canopyH - 0.75,
        st.z + st.rightZ * st.armRailLat + st.fwdZ * st.armRailFwd
      );
    }
  }

  // --- 1b. Bubbling Lava Speed Pools (岩浆池子加速) ---
  for (const lp of (track.volcanoLavaPools || [])) {
    for (const r of racers) {
      if (isRacerInactive(r)) continue;
      if (Math.abs(r.y - lp.y) > 4.8) continue;
      const rx = r.x - lp.x;
      const rz = r.z - lp.z;
      const dd = rx * lp.fwdX + rz * lp.fwdZ;
      if (Math.abs(dd) > lp.halfLen) continue;
      const latOff = rx * lp.rightX + rz * lp.rightZ;
      if (Math.abs(latOff) > lp.halfW) continue;

      const lastT = lp.cd.get(r) ?? -99;
      if (nowTime - lastT < 1.6) continue;
      lp.cd.set(r, nowTime);

      r.fireBoostT = 3.5;
      r.s = Math.max(r.s || 0, 50);
      if (r.isPlayer) {
        ctx?.addShake?.(0.32);
        ctx?.hud?.flash?.();
      }
      playVolcanoSfx(ctx, 'flameWash', r, r.x, r.z);
      ctx?.fx?.boostBurst?.(r, 0xff5a12);
      ctx?.fx?.sparks?.(r.x, r.y + 0.5, r.z, 12);
    }
  }

  // --- 1c. Fan Zone Excitement Detection + Direct Ramming Destruction ---
  for (const fz of (track.volcanoFanZones || [])) {
    let near = false;
    for (const r of racers) {
      if (isRacerInactive(r)) continue;
      const dx = r.x - fz.x, dz = r.z - fz.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 42 * 42 && Math.abs(r.y - fz.y) < 12) {
        near = true;
        // Direct car crash into the stands sends cheerleaders & fans flying!
        if (Math.abs(r.s || 0) > 10 || (r.attackT || 0) > 0.05) {
          const lat = dx * fz.rightX + dz * fz.rightZ;
          const dd = dx * fz.fwdX + dz * fz.fwdZ;
          if (Math.abs(dd) < 17.5 && lat * fz.side > (halfW + 0.8)) {
            blastFanZonesAt(track, r.x, r.y, r.z, 1.5, ctx);
          }
        }
      }
    }
    fz.excite = near ? Math.min(1, fz.excite + dt * 3.5) : Math.max(0, fz.excite - dt * 1.4);
  }

  // --- 2. Runaway Tanker Trucks ---
  for (const tk of (track.tankerTrucks || [])) {
    if (tk.state === 'respawning') {
      tk.respawnT -= dt;
      if (tk.respawnT <= 0) {
        tk.state = 'driving';
        tk.d = wrapD(track, tk.d + 140);
        tk.skidYaw = 0;
        tk.group.visible = true;
        tk.cabMat.emissive.setHex(0x000000);
        tk.cabMat.emissiveIntensity = 0;
        tk.tankMat.emissive.setHex(0x000000);
        tk.tankMat.emissiveIntensity = 0;
      }
      continue;
    }

    if (tk.state === 'igniting') {
      tk.igniteT -= dt;
      tk.d = wrapD(track, tk.d + tk.speed * 0.65 * dt);
      tk.skidYaw += dt * 4.2 * (tk.idx % 2 === 0 ? 1 : -1);
      const flash = Math.sin(nowTime * 52) > 0;
      tk.cabMat.emissive.setHex(flash ? 0xff3300 : 0xffaa00);
      tk.cabMat.emissiveIntensity = flash ? 1.8 : 0.9;
      tk.tankMat.emissive.setHex(flash ? 0xff4400 : 0xffbb22);
      tk.tankMat.emissiveIntensity = flash ? 1.5 : 0.6;
      if (Math.random() < 0.5) {
        ctx?.fx?.sparks?.(tk.x, tk.y + 2.4, tk.z, 3);
      }
      if (tk.igniteT <= 0) {
        detonateTankerNow(track, tk, racers, nowTime, ctx);
        continue;
      }
    } else {
      tk.d = wrapD(track, tk.d + tk.speed * dt);
    }

    let pt = track.sample(tk.d, _samp);
    if (track.jumpGap?.[pt.i] || track.jumpGap?.[(pt.i + 12) % track.N]) {
      tk.d = wrapD(track, track.length * 0.03);
      pt = track.sample(tk.d, _samp);
    }
    const lat = clamp(
      tk.baseLat + Math.sin(nowTime * tk.swayFreq + tk.phase) * tk.swayAmp,
      -(halfW - 3.2),
      halfW - 3.2
    );
    tk.lat = lat;
    tk.x = pt.x + pt.rx * lat;
    tk.y = pt.y;
    tk.z = pt.z + pt.rz * lat;
    tk.yaw = pt.hd + tk.skidYaw;
    tk.group.position.set(tk.x, tk.y, tk.z);
    tk.group.rotation.set(0, tk.yaw, 0);

    for (const w of tk.wheels) w.rotation.x += tk.speed * dt * 1.45;

    if (tk.state === 'driving') {
      for (const r of racers) {
        if (isRacerInactive(r)) continue;
        if (Math.abs(r.y - tk.y) > 4.2) continue;
        const dx = r.x - tk.x;
        const dz = r.z - tk.z;
        const melee = (r.attackT || 0) > 0.05;
        const hitR = melee ? 6.0 : 4.25;
        if (dx * dx + dz * dz < hitR * hitR) {
          tk.state = 'igniting';
          tk.igniteT = 0.36;
          playVolcanoSfx(ctx, 'tankerHiss', r, tk.x, tk.z);
          ctx?.fx?.sparks?.(tk.x, tk.y + 2.2, tk.z, 14);
          if ((r.fireBoostT || 0) > 0) {
            r.explodeGraceT = Math.max(r.explodeGraceT || 0, 0.85);
            if (r.isPlayer) ctx?.addShake?.(0.35);
          } else {
            const d = Math.hypot(dx, dz) || 1;
            if (ctx?.pushRacer) ctx.pushRacer(r, (dx / d) * 2.2, (dz / d) * 2.2);
            else { r.x += (dx / d) * 2.2; r.z += (dz / d) * 2.2; }
            r.s *= 0.78;
            if (r.isPlayer) ctx?.addShake?.(0.35);
          }
          break;
        }
      }
    }
  }

  // --- 3. Crowd-Infiltrating Fence-Vaulting 马勃胡阿巴 (单局炸死后不再复活) ---
  for (const pb of (track.puffballBombers || [])) {
    if (pb.state === 'dead') {
      continue;
    }

    if (pb.state === 'punted') {
      pb.fuseT -= dt;
      pb.vy -= 28 * dt;
      pb.x += pb.vx * dt;
      pb.y += pb.vy * dt;
      pb.z += pb.vz * dt;
      pb.bodyRoot.rotation.x += pb.puntSpinX * dt;
      pb.bodyRoot.rotation.z += pb.puntSpinZ * dt;
      pb.group.position.set(pb.x, pb.y, pb.z);
      if (pb.fuseT <= 0 || pb.y < pb.landY - 12) {
        detonatePuffballNow(track, pb, racers, nowTime, ctx);
      }
      continue;
    }

    if (pb.state === 'inCrowd') {
      // Blends right in with the cheering fans behind the fence!
      pb.x = pb.homeX;
      pb.y = pb.homeY;
      pb.z = pb.homeZ;
      pb.yaw = pb.homeYaw + Math.sin(nowTime * 2.2 + pb.idx) * 0.18;
      const hop = Math.abs(Math.sin(nowTime * 6.0 + pb.idx * 1.4)) * 0.24;
      pb.group.position.set(pb.x, pb.y + hop, pb.z);
      pb.group.rotation.set(0, pb.yaw, 0);
      pb.bodyRoot.rotation.set(0, 0, 0);
      pb.bodyRoot.scale.set(1, 1, 1);
      pb.armL.rotation.x = -2.1 + Math.sin(nowTime * 7.5 + pb.idx) * 0.45;
      pb.armR.rotation.x = -2.1 - Math.sin(nowTime * 7.5 + pb.idx) * 0.45;
      pb.footL.position.z = 0;
      pb.footR.position.z = 0;
      pb.spark.scale.setScalar(0.35);

      let nearest = null;
      let bestD2 = 58 * 58;
      for (const r of racers) {
        if (isRacerInactive(r)) continue;
        if (r.fuelPluggedStation || r.aiRefuelStation) continue;
        if (Math.abs(r.s || 0) < 4.0) continue;
        if (Math.abs(r.y - pb.landY) > 9.0) continue;
        const dx = r.x - pb.fenceX, dz = r.z - pb.fenceZ;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          nearest = r;
        }
      }
      if (nearest) {
        pb.state = 'vaulting';
        pb.vaultT = 0;
        pb.target = nearest;
        playVolcanoSfx(ctx, 'puffballScream', nearest, pb.x, pb.z);
      }
      continue;
    }

    if (pb.state === 'vaulting') {
      pb.vaultT += dt;
      const p = clamp(pb.vaultT / pb.vaultDur, 0, 1);

      if (p < 0.25) {
        // Phase 1: Sprint from crowd to fence & crouch to launch
        const u = p / 0.25;
        pb.x = pb.homeX + (pb.fenceX - pb.homeX) * u * 0.78;
        pb.z = pb.homeZ + (pb.fenceZ - pb.homeZ) * u * 0.78;
        pb.y = pb.homeY;
        const crouch = u > 0.55 ? (u - 0.55) / 0.45 : 0;
        pb.bodyRoot.scale.set(1 + crouch * 0.18, 1 - crouch * 0.28, 1 + crouch * 0.18);
        pb.bodyRoot.rotation.set(crouch * 0.32, 0, 0);
        pb.armL.rotation.x = -1.6 * crouch;
        pb.armR.rotation.x = -1.6 * crouch;
        pb.footL.position.z = Math.sin(nowTime * 28) * 0.22;
        pb.footR.position.z = -Math.sin(nowTime * 28) * 0.22;
      } else if (p < 0.80) {
        // Phase 2: High hurdle arc cleanly vaulting OVER the 1.28m fence!
        const u = (p - 0.25) / 0.55;
        const startX = pb.homeX + (pb.fenceX - pb.homeX) * 0.78;
        const startZ = pb.homeZ + (pb.fenceZ - pb.homeZ) * 0.78;
        pb.x = startX + (pb.landX - startX) * u;
        pb.z = startZ + (pb.landZ - startZ) * u;
        const baseY = pb.homeY + (pb.landY - pb.homeY) * u;
        const arcY = Math.sin(u * Math.PI) * 2.18;
        pb.y = baseY + arcY;
        // Comic forward hurdle pitch & pushing arms off top rail
        pb.bodyRoot.rotation.set(Math.sin(u * Math.PI) * 1.05, 0, Math.sin(u * Math.PI * 2) * 0.18);
        pb.bodyRoot.scale.set(0.92, 1.12, 0.96);
        pb.armL.rotation.x = -2.4 + u * 2.6;
        pb.armR.rotation.x = -2.4 + u * 2.6;
        pb.footL.position.z = -0.32 * Math.sin(u * Math.PI);
        pb.footR.position.z = 0.28 * Math.sin(u * Math.PI);
      } else {
        // Phase 3: Squash landing on road shoulder & ignite fuse!
        const u = (p - 0.80) / 0.20;
        pb.x = pb.landX;
        pb.z = pb.landZ;
        pb.y = pb.landY;
        const sq = Math.sin(u * Math.PI);
        pb.bodyRoot.scale.set(1 + sq * 0.26, 1 - sq * 0.26, 1 + sq * 0.26);
        pb.bodyRoot.rotation.set(0.18 * (1 - u), 0, 0);
        pb.armL.rotation.x = 0.4;
        pb.armR.rotation.x = -0.4;
      }

      pb.yaw = pb.homeYaw;
      pb.group.position.set(pb.x, pb.y, pb.z);
      pb.group.rotation.set(0, pb.yaw, 0);
      pb.spark.scale.setScalar(0.85 + Math.random() * 0.65);

      if (p >= 1) {
        pb.state = 'charging';
        pb.fuseT = 3.2;
        pb.bodyRoot.scale.set(1, 1, 1);
        pb.bodyRoot.rotation.set(0, 0, 0);
        ctx?.fx?.sparks?.(pb.x, pb.y + 0.9, pb.z, 8);
        // Re-acquire nearest active racer if original target zoomed far away during vault
        let best = pb.target;
        if (isRacerInactive(best) || Math.hypot((best?.x ?? 9999) - pb.x, (best?.z ?? 9999) - pb.z) > 72) {
          best = null;
          let bd2 = 68 * 68;
          for (const r of racers) {
            if (isRacerInactive(r) || r.fuelPluggedStation || r.aiRefuelStation) continue;
            const d2 = (r.x - pb.x) ** 2 + (r.z - pb.z) ** 2;
            if (d2 < bd2) { bd2 = d2; best = r; }
          }
        }
        pb.target = best;
      }
      continue;
    }

    if (pb.state === 'charging') {
      pb.fuseT -= dt;
      const t = pb.target;
      if (isRacerInactive(t) || pb.fuseT <= 0) {
        detonatePuffballNow(track, pb, racers, nowTime, ctx);
        continue;
      }

      let swatted = false;
      for (const r of racers) {
        if (isRacerInactive(r)) continue;
        const dx = pb.x - r.x, dz = pb.z - r.z;
        const d2 = dx * dx + dz * dz;
        const isPunching = (r.attackT || 0) > 0.05 && d2 < 5.0 * 5.0;
        const isFireRam = (r.fireBoostT || 0) > 0 && d2 < 4.0 * 4.0;
        if (isPunching || isFireRam) {
          pb.state = 'punted';
          pb.fuseT = 0.72;
          const d = Math.sqrt(d2) || 1;
          pb.vx = (dx / d) * 44 + Math.sin(r.h || 0) * 18;
          pb.vz = (dz / d) * 44 + Math.cos(r.h || 0) * 18;
          pb.vy = 18;
          pb.puntSpinX = 14;
          pb.puntSpinZ = 11;
          playVolcanoSfx(ctx, 'ascarisSmack', r, pb.x, pb.z);
          ctx?.fx?.sparks?.(pb.x, pb.y + 1.0, pb.z, 10);
          swatted = true;
          break;
        }
      }
      if (swatted) continue;

      const dx = t.x - pb.x;
      const dz = t.z - pb.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.25) {
        detonatePuffballNow(track, pb, racers, nowTime, ctx);
        continue;
      }

      const spd = 38.5;
      pb.x += (dx / dist) * spd * dt;
      pb.z += (dz / dist) * spd * dt;
      const targetY = Number.isFinite(t.y) ? t.y : pb.landY;
      pb.y += (targetY - pb.y) * Math.min(1, dt * 8);
      pb.yaw = Math.atan2(dx, dz);

      const bounce = Math.abs(Math.sin(nowTime * 22 + pb.idx)) * 0.36;
      pb.group.position.set(pb.x, pb.y + bounce, pb.z);
      pb.group.rotation.set(0, pb.yaw, 0);
      pb.bodyRoot.rotation.x = 0.24;
      const swell = 1 + Math.max(0, (1.2 - pb.fuseT) * 0.22) + Math.sin(nowTime * 34) * 0.05;
      pb.bodyRoot.scale.set(swell, 1 / Math.sqrt(swell), swell);
      pb.footL.position.z = Math.sin(nowTime * 32) * 0.28;
      pb.footR.position.z = -Math.sin(nowTime * 32) * 0.28;
      pb.armL.rotation.x = Math.sin(nowTime * 28) * 0.9;
      pb.armR.rotation.x = -Math.sin(nowTime * 28) * 0.9;

      const flash = Math.sin(nowTime * (pb.fuseT < 1.2 ? 48 : 22)) > 0;
      pb.dynMat.emissive.setHex(flash ? 0xffaa00 : 0x660000);
      pb.dynMat.emissiveIntensity = flash ? 1.5 : 0.3;
      pb.spark.scale.setScalar(0.8 + Math.random() * 0.8);
      if (Math.random() < 0.35) {
        ctx?.fx?.sparks?.(pb.x, pb.y + 1.25, pb.z, 1);
      }
    }
  }

  // --- 4. Volcano Crater Cliff Thermal Launchers ---
  for (const ln of (track.volcanoLaunchers || [])) {
    for (const r of racers) {
      if (isRacerInactive(r)) continue;
      if (Math.abs(r.y - ln.y) > 5.5) continue;
      const dx = r.x - ln.x;
      const dz = r.z - ln.z;
      if (dx * dx + dz * dz > (ln.halfLen + 5) * (ln.halfLen + 5)) continue;
      const lastT = ln.cd.get(r) ?? -99;
      if (nowTime - lastT < 1.4) continue;

      const curS = r.s || 0;
      if (ln.speedDependent && r.isPlayer && curS < ln.reqSpeed) {
        continue;
      }

      ln.cd.set(r, nowTime);
      const launchVy = ln.maxSpeed && r.isPlayer
        ? clamp(Math.max(r.vy || 0, ln.vy), ln.vy, ln.vy + 4)
        : Math.max(r.vy || 0, ln.vy);
      r.vy = launchVy;
      let launchSpd = Math.max(curS + (ln.speedDependent ? 8 : 0), ln.minSpeed);
      if (ln.maxSpeed && r.isPlayer) launchSpd = Math.min(launchSpd, ln.maxSpeed);
      r.s = launchSpd;
      r.airborne = true;
      if (ln.speedDependent && r.isPlayer) {
        r.volcanoFreefall = true;
        r.volcanoFreefallT = 0;
        r.volcanoFreefallStartY = r.y;
        r.hint = -1;
      }
      if (r.isPlayer) {
        r.smallBoost = Math.max(r.smallBoost || 0, 1.35);
        r.smallBoostPower = Math.max(r.smallBoostPower || 0, 14);
        ctx?.addShake?.(0.45);
        ctx?.hud?.flash?.();
      } else {
        r.nitroTime = Math.max(r.nitroTime || 0, 1.5);
      }
      playVolcanoSfx(ctx, 'lavaLaunch', r, r.x, r.z);
      ctx?.fx?.boostBurst?.(r, 0xff6a14);
      ctx?.fx?.sparks?.(r.x, r.y + 0.6, r.z, 16);
    }
  }

  // --- 5. Tunnel Lava Slime Baby Adoption (熔岩隧道领养熔岩史莱姆宝宝，每人一局一次) ---
  if (track.lavaSlimePickup) {
    const pk = track.lavaSlimePickup;
    for (const r of racers) {
      if (isRacerInactive(r) || r.activeBranch) continue;
      if (pk.claimedBy.has(r)) continue;
      if (Math.abs(r.y - pk.y) > 4.6) continue;
      const dx = r.x - pk.x;
      const dz = r.z - pk.z;
      if (dx * dx + dz * dz < 6.8 * 6.8) {
        pk.claimedBy.add(r);
        r.lavaSlimeShield = true;
        const pet = ensureHeadLavaSlime(r);
        if (pet) pet.visible = true;
        ctx?.fx?.boostBurst?.(r, 0xff8c1a);
        ctx?.fx?.sparks?.(r.x, r.y + 1.4, r.z, 22);
        if (r.isPlayer) {
          pk.playerClaimed = true;
          if (pk.slimeMesh?.userData?.jellyMat) pk.slimeMesh.userData.jellyMat.opacity = 0.22;
          pk.padRing.material.opacity = 0.25;
          pk.padCore.material.opacity = 0.10;
          ctx?.hud?.message?.('捡到一只熔岩宝宝', '#ff9b26', true);
          ctx?.audio?.play?.('gauge');
          ctx?.audio?.play?.('shield');
        }
      }
    }
  }

  // --- 6. Final-Lap Volcano Eruption Random Giant Fireballs (全图随机大火球砸击，双倍油车爆炸威力) ---
  const er = track.volcanoEruption;
  if (er && er.active) {
    er.intensity = Math.min(1, er.intensity + dt * 0.85);
    er.spawnCd -= dt;
    if (er.spawnCd <= 0) {
      const slot = er.fireballs.find((f) => !f.active);
      if (slot) {
        const L = track.length || 1;
        const liveRacers = racers.filter((r) => !isRacerInactive(r) && !r.finished);
        let picked = null;
        // 56% 瞄准随机一名活着的选手前方较远处路面，44% 全图任意路段随机砸击（拉大落点前距与横向分散，留足看圈躲避时间）
        for (let attempt = 0; attempt < 8 && !picked; attempt++) {
          let seg = track;
          let td = 0;
          let tLat = 0;
          if (liveRacers.length > 0 && Math.random() < 0.56) {
            const targetR = liveRacers[Math.floor(Math.random() * liveRacers.length)];
            if (targetR.activeBranch) {
              seg = targetR.activeBranch;
              td = clamp((targetR.branchD || 0) + 56 + Math.random() * 92, 24, Math.max(26, seg.length - 22));
              tLat = clamp((targetR.lat || 0) + (Math.random() - 0.5) * 14, -(seg.halfW - 2.0), seg.halfW - 2.0);
            } else {
              td = wrapD(track, (targetR.d || 0) + 66 + Math.random() * 115);
              tLat = clamp((targetR.lat || 0) + (Math.random() - 0.5) * 20, -(track.halfW - 2.0), track.halfW - 2.0);
            }
          } else {
            td = Math.random() * L;
            tLat = (Math.random() - 0.5) * (track.halfW * 1.75);
          }
          if (seg === track) {
            const sCand = track.sample(td, _samp);
            if (track.jumpGap?.[sCand.i] || track.inTunnel?.(td, 16)) continue;
            const wx = sCand.x + sCand.rx * tLat;
            const wz = sCand.z + sCand.rz * tLat;
            const wy = sCand.y + tLat * Math.sin(sCand.bank || 0);
            picked = {
              x: wx, y: wy, z: wz, d: td, lat: tLat, branchId: null,
              hd: sCand.hd || 0, slope: track.slope?.[sCand.i] || 0, bank: sCand.bank || 0,
            };
          } else {
            const sCand = seg.sample(td, _samp);
            const wx = sCand.x + sCand.rx * tLat;
            const wz = sCand.z + sCand.rz * tLat;
            const wy = sCand.y + tLat * Math.sin(sCand.bank || 0);
            picked = {
              x: wx, y: wy, z: wz, d: td, lat: tLat, branchId: seg.id,
              hd: sCand.hd || 0, slope: seg.slope?.[sCand.i] || 0, bank: sCand.bank || 0,
            };
          }
        }

        if (picked) {
          slot.active = true;
          slot.sx = er.craterX + (Math.random() - 0.5) * 28;
          slot.sy = er.craterY + 12;
          slot.sz = er.craterZ + (Math.random() - 0.5) * 28;
          slot.tx = picked.x;
          slot.ty = picked.y;
          slot.tz = picked.z;
          slot.targetD = picked.d;
          slot.targetLat = picked.lat;
          slot.targetBranchId = picked.branchId;
          slot.targetHd = picked.hd;
          slot.targetSlope = picked.slope;
          slot.targetBank = picked.bank;
          slot.peakY = Math.max(slot.sy, slot.ty) + 125 + Math.random() * 65;
          slot.t = 0;
          slot.dur = 2.25 + Math.random() * 0.45;
          slot.trailCd = 0;
          slot.group.position.set(slot.sx, slot.sy, slot.sz);
          slot.group.visible = true;
          slot.warnGroup.position.set(slot.tx, slot.ty + 0.14, slot.tz);
          slot.warnGroup.rotation.set(-Math.atan(slot.targetSlope), slot.targetHd, -slot.targetBank, 'YXZ');
          slot.warnGroup.visible = true;
          slot.fillMesh.scale.setScalar(0.08);
          playVolcanoSfx(ctx, 'lavaLaunch', null, slot.tx, slot.tz);
        }
      }
      er.spawnCd = 1.05 + Math.random() * 0.65;
    }

    for (const fb of er.fireballs) {
      if (!fb.active) continue;
      fb.t += dt;
      const u = clamp(fb.t / fb.dur, 0, 1);
      // 二次贝塞尔抛物线轨迹从火山口冲天砸向路面红圈
      const inv = 1 - u;
      const mx = (fb.sx + fb.tx) * 0.5;
      const mz = (fb.sz + fb.tz) * 0.5;
      const fx = inv * inv * fb.sx + 2 * inv * u * mx + u * u * fb.tx;
      const fy = inv * inv * fb.sy + 2 * inv * u * fb.peakY + u * u * (fb.ty + 1.4);
      const fz = inv * inv * fb.sz + 2 * inv * u * mz + u * u * fb.tz;
      fb.group.position.set(fx, fy, fz);
      fb.crust.rotation.x += dt * 4.5;
      fb.crust.rotation.y += dt * 3.8;

      // 预警红圈逐渐填满闪烁
      fb.fillMesh.scale.setScalar(0.08 + u * 0.92);
      fb.fillMat.opacity = 0.22 + u * 0.48;
      fb.outerMat.opacity = 0.65 + 0.35 * Math.sin(nowTime * (12 + u * 18));

      fb.trailCd -= dt;
      if (fb.trailCd <= 0 && ctx?.fx?.smoke) {
        fb.trailCd = 0.05;
        ctx.fx.smoke.emit(
          fx + (Math.random() - 0.5) * 1.6, fy + (Math.random() - 0.5) * 1.6, fz + (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4,
          0.65, 2.4, 7.2,
          0.98, 0.38, 0.08, 0.85, -1.5, 0.93
        );
      }

      if (u >= 1) {
        fb.active = false;
        fb.group.visible = false;
        fb.warnGroup.visible = false;

        // 巨大双倍油车爆炸特效 + 碎石飞溅 + 连锁引爆
        const ix = fb.tx, iy = fb.ty, iz = fb.tz;
        ctx?.fx?.explode?.(ix, iy + 2.5, iz);
        ctx?.fx?.explode?.(ix + 4.2, iy + 3.8, iz - 3.4);
        ctx?.fx?.explode?.(ix - 3.8, iy + 3.4, iz + 4.0);
        ctx?.fx?.explode?.(ix, iy + 8.5, iz);
        ctx?.fx?.sparks?.(ix, iy + 3.2, iz, 56);
        spawnTankerDebrisAndWave(track, ix, iy, iz);

        const sw = er.shockwaves.find((w) => !w.active) || er.shockwaves[0];
        if (sw) {
          sw.active = true;
          sw.t = 0;
          sw.dur = 0.95;
          sw.group.position.set(ix, iy + 1.8, iz);
          sw.group.visible = true;
          sw.ring.scale.setScalar(1.8);
          sw.ball.scale.setScalar(2.2);
          sw.core.scale.setScalar(1.4);
          sw.ringMat.opacity = 0.98;
          sw.ballMat.opacity = 0.92;
          sw.coreMat.opacity = 0.98;
        }
        if (ctx?.fx?.smoke) {
          for (let i = 0; i < 30; i++) {
            const a = (i / 30) * Math.PI * 2 + Math.random() * 0.35;
            const spd = 9 + Math.random() * 24;
            const isFire = i < 14;
            ctx.fx.smoke.emit(
              ix + (Math.random() - 0.5) * 5.0, iy + 2.5 + Math.random() * 2.5, iz + (Math.random() - 0.5) * 5.0,
              Math.cos(a) * spd, (isFire ? 14 : 18) + Math.random() * 18, Math.sin(a) * spd,
              1.6 + Math.random() * 1.2, isFire ? 4.2 : 4.6, isFire ? 13.5 : 17.5,
              isFire ? 1.0 : 0.16, isFire ? 0.34 : 0.12, isFire ? 0.06 : 0.10,
              0.92, -2.0, 0.95
            );
          }
        }
        playVolcanoSfx(ctx, 'tankerBoom', null, ix, iz);
        const pl = ctx?.player;
        if (pl && Math.hypot(ix - pl.x, iz - pl.z) < 160) {
          const distP = Math.hypot(ix - pl.x, iz - pl.z);
          ctx?.addShake?.(clamp(1.35 * (1 - distP / 180), 0.25, 1.35));
          if (distP < 55) ctx?.hud?.flash?.();
        }
        for (const r of racers) {
          applyVolcanoFireballBlast(track, r, ix, iy, iz, ctx);
        }
        triggerVolcanoChainAt(track, ix, iy + 1.8, iz, VOLCANO_FIREBALL_RADIUS + 1.5, racers, nowTime, ctx, 'volcano_fireball');

        // 陨石砸地后留下一滩滚烫岩浆（踩上去同样冒火加速）
        if (er.lavaPuddles && er.lavaPuddles.length) {
          const pIdx = (er.puddleCursor || 0) % er.lavaPuddles.length;
          er.puddleCursor = pIdx + 1;
          const lp = er.lavaPuddles[pIdx];
          const sc = 0.85 + Math.random() * 0.22;
          lp.active = true;
          lp.x = ix;
          lp.y = iy;
          lp.z = iz;
          lp.baseScale = sc;
          lp.radius = 6.5 * sc;
          lp.age = 0;
          lp.maxLife = 18.0;
          lp.smokeCd = 0;
          lp.cd = new WeakMap();
          lp.group.position.set(ix, iy + 0.08 + (pIdx % 5) * 0.005, iz);
          lp.group.rotation.set(-Math.atan(fb.targetSlope || 0), fb.targetHd || 0, -(fb.targetBank || 0), 'YXZ');
          lp.inner.rotation.y = Math.random() * Math.PI * 2;
          lp.inner.scale.set(0.18, 1, 0.18);
          lp.rimMat.opacity = 0.92;
          lp.lavaMat.opacity = 0.96;
          lp.hotMat.opacity = 0.42;
          lp.bubMat.opacity = 0.92;
          lp.group.visible = true;
        }
      }
    }

    // 陨石留下的滚烫岩浆滩交互：压上去立刻全身冒火并加速
    for (const lp of (er.lavaPuddles || [])) {
      if (!lp.active) continue;
      lp.age += dt;
      if (lp.age >= lp.maxLife) {
        lp.active = false;
        lp.group.visible = false;
        continue;
      }
      lp.smokeCd -= dt;
      if (lp.smokeCd <= 0 && ctx?.fx?.smoke) {
        lp.smokeCd = 0.28 + Math.random() * 0.22;
        const a = Math.random() * Math.PI * 2;
        const rad = Math.random() * lp.radius * 0.65;
        ctx.fx.smoke.emit(
          lp.x + Math.cos(a) * rad, lp.y + 0.35, lp.z + Math.sin(a) * rad,
          (Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 2.4, (Math.random() - 0.5) * 1.4,
          0.75, 0.9, 2.8,
          1.0, 0.42, 0.10, 0.45, -0.6, 0.94
        );
      }
      const r2 = lp.radius * lp.radius;
      for (const r of racers) {
        if (isRacerInactive(r)) continue;
        if (Math.abs(r.y - lp.y) > 4.6) continue;
        const dx = r.x - lp.x;
        const dz = r.z - lp.z;
        if (dx * dx + dz * dz > r2) continue;
        const lastT = lp.cd.get(r) ?? -99;
        if (nowTime - lastT < 1.6) continue;
        lp.cd.set(r, nowTime);
        r.fireBoostT = 3.5;
        r.s = Math.max(r.s || 0, 50);
        if (r.isPlayer) {
          ctx?.addShake?.(0.30);
          ctx?.hud?.flash?.();
        }
        playVolcanoSfx(ctx, 'flameWash', r, r.x, r.z);
        ctx?.fx?.boostBurst?.(r, 0xff5a12);
        ctx?.fx?.sparks?.(r.x, r.y + 0.5, r.z, 12);
      }
    }

    // --- 空地与荒原全图随机陨石砸击（平地油田空地、建筑周边、火山山坡满天砸落并炸出滚烫弹坑） ---
    er.groundSpawnCd = (er.groundSpawnCd ?? 0.2) - dt;
    if (er.groundSpawnCd <= 0 && er.groundMeteors?.length) {
      const gSlot = er.groundMeteors.find((m) => !m.active);
      if (gSlot) {
        const pl = ctx?.player;
        const gFn = track._volcanoGroundFn;
        let gx = 0, gy = 0, gz = 0, found = false;
        for (let attempt = 0; attempt < 10 && !found; attempt++) {
          if (pl && Math.random() < 0.68) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 42 + Math.random() * 210;
            gx = pl.x + Math.cos(ang) * dist;
            gz = pl.z + Math.sin(ang) * dist;
          } else {
            gx = -660 + Math.random() * 1300;
            gz = -350 + Math.random() * 1050;
          }
          // 避开火山口内洞，避开赛道路面（专门砸在周围空地、荒原和山坡上！）
          if (Math.hypot(gx - er.craterX, gz - er.craterZ) < 92) continue;
          if (track.nearest && track.nearest(gx, gz, (track.halfW || 14) + 12)) continue;
          gy = gFn ? gFn(gx, gz) : 0;
          if (!Number.isFinite(gy) || gy < -10) continue;
          found = true;
        }
        if (found) {
          gSlot.active = true;
          gSlot.sx = er.craterX + (Math.random() - 0.5) * 44;
          gSlot.sy = er.craterY + 18;
          gSlot.sz = er.craterZ + (Math.random() - 0.5) * 44;
          gSlot.tx = gx;
          gSlot.ty = gy;
          gSlot.tz = gz;
          gSlot.peakY = Math.max(gSlot.sy, gy) + 135 + Math.random() * 95;
          gSlot.scale = 1.15 + Math.random() * 0.85;
          gSlot.t = 0;
          gSlot.dur = 1.65 + Math.random() * 0.75;
          gSlot.trailCd = 0;
          gSlot.group.scale.setScalar(gSlot.scale);
          gSlot.group.position.set(gSlot.sx, gSlot.sy, gSlot.sz);
          gSlot.group.visible = true;
          gSlot.warnGroup.position.set(gx, gy + 0.25, gz);
          gSlot.warnGroup.scale.setScalar(0.85 + gSlot.scale * 0.15);
          gSlot.warnGroup.visible = true;
        }
      }
      er.groundSpawnCd = 0.22 + Math.random() * 0.24;
    }

    for (const gm of (er.groundMeteors || [])) {
      if (!gm.active) continue;
      gm.t += dt;
      const u = clamp(gm.t / gm.dur, 0, 1);
      const inv = 1 - u;
      const mx = (gm.sx + gm.tx) * 0.5;
      const mz = (gm.sz + gm.tz) * 0.5;
      const fx = inv * inv * gm.sx + 2 * inv * u * mx + u * u * gm.tx;
      const fy = inv * inv * gm.sy + 2 * inv * u * gm.peakY + u * u * (gm.ty + 1.6);
      const fz = inv * inv * gm.sz + 2 * inv * u * mz + u * u * gm.tz;
      gm.group.position.set(fx, fy, fz);
      gm.crust.rotation.x += dt * 4.2;
      gm.crust.rotation.y += dt * 3.5;
      gm.outerMat.opacity = 0.35 + u * 0.55;

      gm.trailCd -= dt;
      if (gm.trailCd <= 0 && ctx?.fx?.smoke) {
        gm.trailCd = 0.065;
        ctx.fx.smoke.emit(
          fx + (Math.random() - 0.5) * 2.0, fy + (Math.random() - 0.5) * 2.0, fz + (Math.random() - 0.5) * 2.0,
          (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4,
          0.75, 2.8 * gm.scale * 0.7, 8.2 * gm.scale * 0.7,
          0.98, 0.36, 0.08, 0.82, -1.4, 0.93
        );
      }

      if (u >= 1) {
        gm.active = false;
        gm.group.visible = false;
        gm.warnGroup.visible = false;
        const ix = gm.tx, iy = gm.ty, iz = gm.tz;
        ctx?.fx?.explode?.(ix, iy + 2.8, iz);
        ctx?.fx?.explode?.(ix + 3.5, iy + 5.5, iz - 3.5);
        ctx?.fx?.sparks?.(ix, iy + 3.0, iz, 34);
        spawnTankerDebrisAndWave(track, ix, iy, iz);

        const sw = er.shockwaves.find((w) => !w.active);
        if (sw) {
          sw.active = true;
          sw.t = 0;
          sw.dur = 0.92;
          sw.group.position.set(ix, iy + 1.8, iz);
          sw.group.visible = true;
          sw.ring.scale.setScalar(1.8);
          sw.ball.scale.setScalar(2.0);
          sw.core.scale.setScalar(1.4);
          sw.ringMat.opacity = 0.95;
          sw.ballMat.opacity = 0.88;
          sw.coreMat.opacity = 0.96;
        }
        if (ctx?.fx?.smoke) {
          for (let i = 0; i < 20; i++) {
            const a = (i / 20) * Math.PI * 2 + Math.random() * 0.3;
            const spd = 8 + Math.random() * 20;
            const isFire = i < 9;
            ctx.fx.smoke.emit(
              ix + (Math.random() - 0.5) * 4.5, iy + 2.5, iz + (Math.random() - 0.5) * 4.5,
              Math.cos(a) * spd, (isFire ? 15 : 22) + Math.random() * 20, Math.sin(a) * spd,
              1.9 + Math.random() * 1.4, isFire ? 4.8 : 5.4, isFire ? 15.0 : 21.0,
              isFire ? 1.0 : 0.14, isFire ? 0.32 : 0.10, isFire ? 0.05 : 0.09,
              0.92, -1.8, 0.95
            );
          }
        }
        const pl = ctx?.player;
        if (pl) {
          const distP = Math.hypot(ix - pl.x, iz - pl.z);
          if (distP < 180) {
            playVolcanoSfx(ctx, 'tankerBoom', null, ix, iz);
            if (distP < 120) ctx?.addShake?.(clamp(0.75 * (1 - distP / 120), 0.12, 0.75));
          }
        }
        for (const r of racers) {
          applyVolcanoFireballBlast(track, r, ix, iy, iz, ctx);
        }
        // 空地砸出一个持续冒烟发亮的熔岩弹坑
        if (er.groundPuddles?.length) {
          const gpIdx = (er.groundPuddleCursor || 0) % er.groundPuddles.length;
          er.groundPuddleCursor = gpIdx + 1;
          const gp = er.groundPuddles[gpIdx];
          gp.active = true;
          gp.x = ix;
          gp.y = iy;
          gp.z = iz;
          gp.baseScale = 1.0 + Math.random() * 0.55;
          gp.age = 0;
          gp.maxLife = 24.0;
          gp.smokeCd = 0;
          gp.group.position.set(ix, iy + 0.18 + (gpIdx % 5) * 0.006, iz);
          gp.inner.rotation.y = Math.random() * Math.PI * 2;
          gp.inner.scale.set(0.2, 1, 0.2);
          gp.rimMat.opacity = 0.92;
          gp.lavaMat.opacity = 0.95;
          gp.hotMat.opacity = 0.45;
          gp.group.visible = true;
        }
      }
    }

    for (const gp of (er.groundPuddles || [])) {
      if (!gp.active) continue;
      gp.age += dt;
      if (gp.age >= gp.maxLife) {
        gp.active = false;
        gp.group.visible = false;
        continue;
      }
      gp.smokeCd -= dt;
      if (gp.smokeCd <= 0 && ctx?.fx?.smoke) {
        gp.smokeCd = 0.45 + Math.random() * 0.35;
        ctx.fx.smoke.emit(
          gp.x + (Math.random() - 0.5) * 6, gp.y + 0.6, gp.z + (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 2.0, 4.5 + Math.random() * 4.5, (Math.random() - 0.5) * 2.0,
          1.2, 1.8, 5.2,
          0.26, 0.14, 0.10, 0.52, -0.4, 0.95
        );
      }
    }
  }
}

const _eruptFogTarget = new THREE.Color(0x4e0d07);
const _eruptBgTarget = new THREE.Color(0x8c1607);
const _eruptSkyTop = new THREE.Color(0x090204);
const _eruptSkyTopFlash = new THREE.Color(0x6b2214);
const _eruptSkyHorizon = new THREE.Color(0xb81b07);
const _eruptSkyHorizonFlash = new THREE.Color(0xff5b1a);
const _eruptSkyBottom = new THREE.Color(0x220402);
const _eruptSkySun = new THREE.Color(0xff2c08);
const _eruptSunLight = new THREE.Color(0xff4a16);
const _eruptSunFlash = new THREE.Color(0xffcfa0);
const _eruptHemiSky = new THREE.Color(0xd63612);
const _eruptHemiGround = new THREE.Color(0x5c1106);
const _eruptCloudCol = new THREE.Color(0x360c08);
const _eruptTmpCol = new THREE.Color();

export function updateVolcanoMechanicsFrame(track, dt, time, camPos, fx, racers = null, scene = null, envCtx = null) {
  if (!track) return;

  // 1. Gas Station Overhead Tentacle Animation
  for (const st of (track.volcanoStations || [])) {
    if (camPos) {
      const dx = st.x - camPos.x, dz = st.z - camPos.z;
      if (dx * dx + dz * dz > 280 * 280) continue;
    }
    if (st.armGroup.visible) {
      updateTentaclePose(st, st.armTargetPos, st.armExtend, time);
      st.nozzleRing.scale.setScalar(st.plugLocked ? (1.05 + Math.sin(time * 24) * 0.16) : 1.0);
    }
  }

  // 2. Bubbling Lava Speed Pools Animation
  const lavaTex = track._volcanoAssets?.lavaPoolTex;
  if (lavaTex) {
    lavaTex.offset.y = -(time * 0.34) % 1;
    lavaTex.offset.x = Math.sin(time * 0.7) * 0.08;
  }
  for (const lp of (track.volcanoLavaPools || [])) {
    if (camPos) {
      const dx = lp.x - camPos.x, dz = lp.z - camPos.z;
      if (dx * dx + dz * dz > 240 * 240) continue;
    }
    for (const b of lp.bubbles) {
      const cyc = ((time * b.speed + b.phase) % 1.0);
      const sc = cyc < 0.8 ? (0.35 + cyc * 1.15) : Math.max(0.05, (1.0 - cyc) * 6.0);
      b.mesh.scale.set(sc, sc * 0.9, sc);
    }
  }

  // 3. Spectator Fan Zones: Articulated Cheerleaders & Fans (Cheering / Flying Ragdolls / Dead) + Flame Jets + Fireworks
  for (const fz of (track.volcanoFanZones || [])) {
    const farAway = camPos && ((fz.x - camPos.x) ** 2 + (fz.z - camPos.z) ** 2 > 290 * 290);
    const exBoost = 1 + fz.excite * 0.9;
    for (const f of fz.fans) {
      if (f.state === 'flying') {
        f.vy -= 32.0 * dt;
        f.px += f.vx * dt;
        f.py += f.vy * dt;
        f.pz += f.vz * dt;
        f.group.position.set(f.px, f.py, f.pz);
        f.group.rotation.x += f.rx * dt;
        f.group.rotation.y += f.ry * dt;
        f.group.rotation.z += f.rz * dt;
        // Flail arms & legs wildly while airborne
        f.armL.rotation.x = -2.4 + Math.sin(time * 24 + f.phase) * 0.95;
        f.armR.rotation.x = -2.4 - Math.sin(time * 24 + f.phase) * 0.95;
        f.legL.rotation.x = Math.sin(time * 22 + f.phase) * 0.75;
        f.legR.rotation.x = -Math.sin(time * 22 + f.phase) * 0.75;

        if (f.py <= f.floorY) {
          f.py = f.floorY;
          if (f.bounces < 2 && Math.abs(f.vy) > 4.2) {
            f.bounces++;
            f.vy = -f.vy * 0.34;
            f.vx *= 0.62;
            f.vz *= 0.62;
            f.rx *= 0.65;
            f.rz *= 0.65;
          } else {
            f.state = 'dead';
            f.vx = 0;
            f.vy = 0;
            f.vz = 0;
            f.group.position.set(f.px, f.floorY + 0.16, f.pz);
            f.group.rotation.x = Math.PI * 0.5;
            f.group.rotation.z = (f.phase % 2 > 1 ? 0.35 : -0.35);
            f.armL.rotation.x = -1.2;
            f.armR.rotation.x = -0.6;
            f.legL.rotation.x = 0.25;
            f.legR.rotation.x = -0.25;
          }
        }
        continue;
      }

      if (f.state === 'dead' || farAway) continue;

      const w = time * f.speed * exBoost + f.phase;
      const bounce = Math.abs(Math.sin(w));
      f.group.position.y = f.baseY + bounce * f.amp * (1 + fz.excite * 0.65);
      f.legL.rotation.x = Math.sin(w) * 0.26;
      f.legR.rotation.x = -Math.sin(w) * 0.26;
      if (f.hairL) f.hairL.rotation.z = Math.sin(w * 1.1) * 0.22;
      if (f.hairR) f.hairR.rotation.z = -Math.sin(w * 1.1) * 0.22;
      if (f.isBannerHolder) {
        f.armL.rotation.x = -2.65 + Math.sin(w * 0.5) * 0.16;
        f.armR.rotation.x = -2.65 + Math.sin(w * 0.5) * 0.16;
      } else {
        f.armL.rotation.x = -2.25 + Math.sin(w * 1.25) * 0.72;
        f.armR.rotation.x = -2.25 - Math.sin(w * 1.25) * 0.72;
        if (f.isCheerleader) {
          f.armL.rotation.z = 0.28 + Math.sin(w) * 0.22;
          f.armR.rotation.z = -0.28 - Math.sin(w) * 0.22;
        }
        if (f.flagMesh) {
          f.flagMesh.rotation.y = Math.sin(w * 1.65) * 0.48;
        }
      }
    }

    // Cheering banner bobbing OR flying ragdoll if blasted
    if (fz.bannerState === 'flying') {
      fz.bvy -= 28.0 * dt;
      fz.bpx += fz.bvx * dt;
      fz.bpy += fz.bvy * dt;
      fz.bpz += fz.bvz * dt;
      fz.bannerGroup.position.set(fz.bpx, fz.bpy, fz.bpz);
      fz.bannerGroup.rotation.x += fz.brx * dt;
      fz.bannerGroup.rotation.y += fz.bry * dt;
      fz.bannerGroup.rotation.z += fz.brz * dt;
      if (fz.bpy <= 0.35) {
        fz.bpy = 0.35;
        fz.bannerState = 'fallen';
        fz.bannerGroup.position.set(fz.bpx, 0.35, fz.bpz);
        fz.bannerGroup.rotation.x = Math.PI * 0.5;
      }
    } else if (fz.bannerState === 'held' && !farAway) {
      fz.bannerGroup.position.y = fz.bannerRestY + Math.sin(time * 5.2 + fz.idx) * (0.09 + fz.excite * 0.08);
    }

    if (farAway) continue;

    // Decorative Stage Flame Jets (periodic rhythmic bursts)
    for (const fj of fz.flameJets) {
      const wave = Math.sin(time * 1.85 + fj.phase);
      const active = wave > -0.15;
      fj.outer.visible = active;
      fj.inner.visible = active;
      if (active) {
        const power = clamp((wave + 0.15) / 1.15, 0.15, 1.0);
        const flick = 0.88 + Math.sin(time * 28 + fj.phase * 3) * 0.16;
        const sY = power * flick;
        const sXZ = (0.65 + power * 0.45) * (0.92 + Math.cos(time * 22 + fj.phase) * 0.1);
        fj.outer.scale.set(sXZ, sY, sXZ);
        fj.inner.scale.set(sXZ * 0.9, sY * 0.95, sXZ * 0.9);
      }
    }

    // Decorative Fireworks (rise -> burst -> glitter fall)
    for (const fw of fz.fireworks) {
      const phase = ((time + fw.offset) % fw.period) / fw.period;
      if (phase < 0.34) {
        const u = phase / 0.34;
        fw.rocket.visible = true;
        fw.rocket.position.set(Math.sin(u * 6) * 0.4, u * fw.burstH, 0);
        fw.rocket.scale.setScalar(1.0 + Math.sin(time * 30) * 0.2);
        for (const s of fw.stars) s.mesh.visible = false;
      } else if (phase < 0.86) {
        const u = (phase - 0.34) / 0.52;
        fw.rocket.visible = false;
        const radius = (1 - (1 - u) * (1 - u)) * 9.5;
        const droop = u * u * 5.8;
        fw.starMat.opacity = clamp(1.15 - u * 1.2, 0, 1);
        const sc = clamp(1.2 - u * 0.85, 0.18, 1.2);
        for (const s of fw.stars) {
          s.mesh.visible = true;
          s.mesh.position.set(s.dx * radius, fw.burstH + s.dy * radius - droop, s.dz * radius);
          s.mesh.scale.setScalar(sc);
        }
      } else {
        fw.rocket.visible = false;
        for (const s of fw.stars) s.mesh.visible = false;
      }
    }
  }

  // 4. Thermal Launcher Chevrons
  for (const ln of (track.volcanoLaunchers || [])) {
    if (camPos) {
      const dx = ln.x - camPos.x, dz = ln.z - camPos.z;
      if (dx * dx + dz * dz > 320 * 320) continue;
    }
    for (let i = 0; i < ln.chevrons.length; i++) {
      const wave = ((time * 2.6 + i * 0.33) % 1);
      ln.chevrons[i].position.z = (wave - 0.5) * 13.5;
      ln.chevrons[i].position.y = 0.46 + (wave - 0.5) * 0.65;
    }
  }

  // 5. Tanker Explosion 3D Flying Debris Chunks & Shockwaves
  for (const d of (track.tankerDebris || [])) {
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 0) {
      d.active = false;
      d.mesh.visible = false;
      continue;
    }
    d.vy -= 32.0 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    if (d.y <= d.baseY) {
      d.y = d.baseY;
      if (Math.abs(d.vy) > 3.5) {
        d.vy = -d.vy * 0.36;
        d.vx *= 0.68;
        d.vz *= 0.68;
        d.rx *= 0.72;
        d.rz *= 0.72;
      } else {
        d.vy = 0;
        d.vx *= Math.exp(-5.0 * dt);
        d.vz *= Math.exp(-5.0 * dt);
        d.rx *= Math.exp(-5.0 * dt);
        d.ry *= Math.exp(-5.0 * dt);
        d.rz *= Math.exp(-5.0 * dt);
      }
    }
    d.mesh.position.set(d.x, d.y, d.z);
    d.mesh.rotation.x += d.rx * dt;
    d.mesh.rotation.y += d.ry * dt;
    d.mesh.rotation.z += d.rz * dt;
    if (d.life < 0.35) {
      d.mesh.scale.setScalar(Math.max(0.05, d.life / 0.35));
    }
    if (fx?.smoke && d.life > 0.6 && d.y > d.baseY + 0.5) {
      d.smokeCd -= dt;
      if (d.smokeCd <= 0) {
        d.smokeCd = 0.085;
        fx.smoke.emit(
          d.x, d.y, d.z,
          (Math.random() - 0.5) * 1.2, 2.2, (Math.random() - 0.5) * 1.2,
          0.45, 0.9, 2.8,
          0.22, 0.16, 0.13, 0.65, -0.5, 0.95
        );
      }
    }
  }

  for (const sw of (track.tankerShockwaves || [])) {
    if (!sw.active) continue;
    sw.t += dt;
    const u = sw.t / sw.dur;
    if (u >= 1) {
      sw.active = false;
      sw.group.visible = false;
      continue;
    }
    const easeOut = 1 - (1 - u) * (1 - u);
    const ringSc = 1.5 + easeOut * 23.0;
    sw.ring.scale.set(ringSc, ringSc, 1 + easeOut * 2.5);
    sw.ringMat.opacity = clamp((1 - u) * 0.95, 0, 1);

    const ballSc = 1.8 + easeOut * 11.5;
    sw.ball.scale.setScalar(ballSc);
    sw.ballMat.opacity = clamp((1 - u * 1.15) * 0.88, 0, 1);

    const coreSc = 1.2 + easeOut * 6.5;
    sw.core.scale.setScalar(coreSc);
    sw.coreMat.opacity = clamp((1 - u * 1.65) * 0.98, 0, 1);
  }

  // 6. Puffball & Fan Blast 3D Flying Blood Chunks, Persistent Blood Puddles & Crimson Shockwaves
  for (const c of (track.puffBloodChunks || [])) {
    if (!c.active) continue;
    c.life -= dt;
    if (c.life <= 0) {
      c.active = false;
      c.mesh.visible = false;
      continue;
    }
    c.vy -= 30.0 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    if (c.y <= c.baseY + 0.12) {
      c.y = c.baseY + 0.12;
      if (!c.splatted) {
        c.splatted = true;
        spawnBloodPuddle(track, c.x, c.baseY, c.z, 0.65 + Math.random() * 0.55);
      }
      if (Math.abs(c.vy) > 3.2) {
        c.vy = -c.vy * 0.24;
        c.vx *= 0.52;
        c.vz *= 0.52;
      } else {
        c.vy = 0;
        c.vx *= Math.exp(-7.0 * dt);
        c.vz *= Math.exp(-7.0 * dt);
      }
    }
    c.mesh.position.set(c.x, c.y, c.z);
    c.mesh.rotation.x += c.rx * dt;
    c.mesh.rotation.y += c.ry * dt;
    c.mesh.rotation.z += c.rz * dt;
    if (c.life < 0.35) {
      c.mesh.scale.setScalar(Math.max(0.05, c.life / 0.35));
    }
  }

  for (const p of (track.puffBloodPuddles || [])) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    if (p.life < 2.5) {
      p.mat.opacity = clamp((p.life / 2.5) * 0.92, 0, 0.92);
    }
  }

  for (const psw of (track.puffShockwaves || [])) {
    if (!psw.active) continue;
    psw.t += dt;
    const u = psw.t / psw.dur;
    if (u >= 1) {
      psw.active = false;
      psw.group.visible = false;
      continue;
    }
    const easeOut = 1 - (1 - u) * (1 - u);
    const ringSc = 1.2 + easeOut * 14.5;
    psw.ring.scale.set(ringSc, ringSc, 1 + easeOut * 2.0);
    psw.ringMat.opacity = clamp((1 - u) * 0.92, 0, 1);

    const ballSc = 1.2 + easeOut * 6.8;
    psw.ball.scale.setScalar(ballSc);
    psw.ballMat.opacity = clamp((1 - u * 1.25) * 0.80, 0, 1);
  }

  // 7. Tunnel Lava Slime Baby Pickup & Head-Mounted Lava Slime Pets Animation
  if (track.lavaSlimePickup) {
    const pk = track.lavaSlimePickup;
    const hover = Math.sin(time * 3.4) * 0.22;
    pk.slimeMesh.position.y = 0.72 + hover;
    pk.slimeMesh.rotation.y = time * 1.25;
    const sq = 1 + Math.sin(time * 5.2) * 0.11;
    pk.slimeMesh.userData.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    pk.slimeMesh.userData.core.scale.setScalar(0.92 + 0.16 * Math.sin(time * 7.0));
    pk.padRing.rotation.z = time * 0.9;
    for (let oi = 0; oi < pk.orbs.length; oi++) {
      const a = time * 2.4 + (oi / pk.orbs.length) * Math.PI * 2;
      pk.orbs[oi].position.set(
        Math.cos(a) * 1.35,
        1.15 + Math.sin(time * 3.8 + oi * 1.4) * 0.38,
        Math.sin(a) * 1.35
      );
      pk.orbs[oi].visible = !pk.playerClaimed;
    }
  }
  if (Array.isArray(racers)) {
    for (const r of racers) {
      if (!r) continue;
      if (r.lavaSlimeShield) {
        const pet = ensureHeadLavaSlime(r);
        if (pet) {
          pet.visible = true;
          const spdK = clamp(Math.abs(r.s || 0) / 55, 0, 1);
          const sq = 1 + Math.sin(time * (5.5 + spdK * 6.0) + (r.d || 0) * 0.05) * (0.09 + spdK * 0.06);
          pet.userData.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
          pet.userData.core.scale.setScalar(0.9 + 0.18 * Math.sin(time * 8.0));
          pet.rotation.z = Math.sin(time * 4.5) * 0.06;
          // 黄色史莱姆奔跑时会向前拉长果冻身，熔岩宝宝跟着穹顶一起微微前移紧贴不悬空
          if (pet.userData.rig?.trackFaceZ && r.model?.userData?.wacky?.前脸组) {
            const fz = r.model.userData.wacky.前脸组.position.z;
            pet.position.z = clamp(fz - 0.58, 0.24, 0.68);
          }
        }
      } else if (r._headLavaSlime) {
        r._headLavaSlime.visible = false;
      }
    }
  }

  // 8. Volcano Eruption Giant Shockwaves + Fiery Crimson Atmosphere Shift
  const er = track.volcanoEruption;
  if (er) {
    for (const sw of er.shockwaves) {
      if (!sw.active) continue;
      sw.t += dt;
      const u = sw.t / sw.dur;
      if (u >= 1) {
        sw.active = false;
        sw.group.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - u) * (1 - u);
      const ringSc = 1.6 + easeOut * (VOLCANO_FIREBALL_RADIUS - 0.5);
      sw.ring.scale.set(ringSc, ringSc, 1.3 + easeOut * 2.6);
      sw.ringMat.opacity = clamp((1 - u) * 0.98, 0, 1);

      const ballSc = 1.8 + easeOut * 11.5;
      sw.ball.scale.setScalar(ballSc);
      sw.ballMat.opacity = clamp((1 - u * 1.1) * 0.90, 0, 1);

      const coreSc = 1.4 + easeOut * 6.5;
      sw.core.scale.setScalar(coreSc);
      sw.coreMat.opacity = clamp((1 - u * 1.55) * 0.98, 0, 1);
    }

    for (const lp of (er.lavaPuddles || [])) {
      if (!lp.active) continue;
      const splashK = clamp(lp.age / 0.28, 0, 1);
      const splashEase = 1 - (1 - splashK) * (1 - splashK);
      const rem = lp.maxLife - lp.age;
      const fade = rem < 3.0 ? clamp(rem / 3.0, 0, 1) : 1.0;
      const sc = lp.baseScale * (0.18 + 0.82 * splashEase) * (0.72 + 0.28 * fade);
      lp.inner.scale.set(sc, 1, sc);
      lp.rimMat.opacity = 0.92 * fade;
      lp.lavaMat.opacity = 0.96 * fade;
      lp.hotMat.opacity = (0.34 + 0.14 * Math.sin(time * 5.2 + lp.x)) * fade;
      lp.bubMat.opacity = 0.92 * fade;
      for (const b of lp.bubbles) {
        const cyc = ((time * b.speed + b.phase) % 1.0);
        const bsc = (cyc < 0.78 ? (0.32 + cyc * 1.18) : Math.max(0.05, (1.0 - cyc) * 5.5)) * fade;
        b.mesh.scale.set(bsc, bsc * 0.85, bsc);
      }
    }

    for (const gp of (er.groundPuddles || [])) {
      if (!gp.active) continue;
      const splashK = clamp(gp.age / 0.30, 0, 1);
      const splashEase = 1 - (1 - splashK) * (1 - splashK);
      const rem = gp.maxLife - gp.age;
      const fade = rem < 3.5 ? clamp(rem / 3.5, 0, 1) : 1.0;
      const sc = gp.baseScale * (0.20 + 0.80 * splashEase) * (0.75 + 0.25 * fade);
      gp.inner.scale.set(sc, 1, sc);
      gp.rimMat.opacity = 0.92 * fade;
      gp.lavaMat.opacity = 0.95 * fade;
      gp.hotMat.opacity = (0.36 + 0.16 * Math.sin(time * 5.0 + gp.x)) * fade;
    }

    if (er.active) {
      if (envCtx && !er.origEnv) snapshotEruptionEnv(er, envCtx);
      const k = clamp(er.intensity, 0, 1);
      const easeK = 1 - (1 - k) * (1 - k);

      // 火山雷暴与岩浆闪光脉冲（天色暗红黑压压，间歇伴随火山云闪电把整个天空照亮一瞬）
      er.lightningCd = (er.lightningCd ?? 2.2) - dt;
      if (er.lightningCd <= 0) {
        er.lightningFlash = 0.75 + Math.random() * 0.45;
        er.lightningCd = 2.0 + Math.random() * 3.2;
      }
      er.lightningFlash = Math.max(0, (er.lightningFlash || 0) - dt * 3.8);
      const flash = clamp(er.lightningFlash, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(time * 5.6);

      // 1) 翻天覆地的天空球渐变：天顶黑压压火山灰云、地平线血红炼狱火光、太阳被灰云吞没变血红
      const orig = er.origEnv;
      const skyU = envCtx?.skyMesh?.material?.uniforms;
      if (skyU && orig) {
        if (skyU.top?.value && orig.skyTop) {
          _eruptTmpCol.copy(_eruptSkyTop).lerp(_eruptSkyTopFlash, flash * 0.85);
          skyU.top.value.copy(orig.skyTop).lerp(_eruptTmpCol, easeK);
        }
        if (skyU.horizon?.value && orig.skyHorizon) {
          _eruptTmpCol.copy(_eruptSkyHorizon).lerp(_eruptSkyHorizonFlash, clamp(flash * 0.8 + pulse * 0.22, 0, 1));
          skyU.horizon.value.copy(orig.skyHorizon).lerp(_eruptTmpCol, easeK);
        }
        if (skyU.bottom?.value && orig.skyBottom) {
          skyU.bottom.value.copy(orig.skyBottom).lerp(_eruptSkyBottom, easeK);
        }
        if (skyU.sunColor?.value && orig.skySunColor) {
          skyU.sunColor.value.copy(orig.skySunColor).lerp(_eruptSkySun, easeK);
        }
        if (skyU.uHasSun && orig.skyHasSun != null) {
          skyU.uHasSun.value = orig.skyHasSun + (0.28 - orig.skyHasSun) * easeK;
        }
      }

      // 2) 雾效骤然变暗红浓烟并拉近能见度
      if (scene?.fog && orig?.fogColor) {
        _eruptTmpCol.copy(_eruptFogTarget).lerp(_eruptSkyHorizonFlash, flash * 0.28 + pulse * 0.08);
        scene.fog.color.copy(orig.fogColor).lerp(_eruptTmpCol, easeK);
        if (orig.fogNear != null) scene.fog.near = orig.fogNear * (1 - 0.55 * easeK);
        if (orig.fogFar != null) scene.fog.far = orig.fogFar * (1 - 0.48 * easeK);
      }
      if (scene?.background?.isColor && orig?.bgColor) {
        scene.background.copy(orig.bgColor).lerp(_eruptBgTarget, easeK);
      }
      if (scene && orig?.envIntensity != null) {
        scene.environmentIntensity = orig.envIntensity * (1 - 0.45 * easeK) + flash * 0.14;
      }

      // 3) 太阳光与天穹环境光瞬间切换为末日血红火光 + 火山雷电爆闪
      if (envCtx?.sun && orig) {
        if (orig.sunColor) {
          _eruptTmpCol.copy(_eruptSunLight).lerp(_eruptSunFlash, flash * 0.72);
          envCtx.sun.color.copy(orig.sunColor).lerp(_eruptTmpCol, easeK);
        }
        if (orig.sunIntensity != null) {
          envCtx.sun.intensity = orig.sunIntensity * (1 - 0.22 * easeK + pulse * 0.18 * easeK + flash * 0.95);
        }
      }
      if (envCtx?.hemiLight && orig) {
        if (orig.hemiSky) envCtx.hemiLight.color.copy(orig.hemiSky).lerp(_eruptHemiSky, easeK);
        if (orig.hemiGround) envCtx.hemiLight.groundColor.copy(orig.hemiGround).lerp(_eruptHemiGround, easeK);
        if (orig.hemiIntensity != null) {
          envCtx.hemiLight.intensity = orig.hemiIntensity * (1 - 0.22 * easeK + flash * 0.35);
        }
      }

      // 4) 天空云团全部染黑压红，宛如末日火山灰暴云
      if (orig?.cloudColors?.length) {
        for (const cc of orig.cloudColors) {
          if (cc.mat?.color) cc.mat.color.copy(cc.color).lerp(_eruptCloudCol, easeK);
        }
      }

      // 5) 火山口冲天喷发岩浆柱剧烈翻涌
      if (er.plumeGrp) {
        er.plumeGrp.visible = true;
        const plumeH = 0.25 + 0.75 * easeK + Math.sin(time * 9.5) * 0.08;
        er.plumeCore.scale.set(0.92 + Math.sin(time * 13) * 0.14, plumeH, 0.92 + Math.cos(time * 11) * 0.14);
        er.plumeOuter.scale.set(0.95 + Math.cos(time * 8.5) * 0.12, plumeH, 0.95 + Math.sin(time * 7.5) * 0.12);
        er.ashCrown.rotation.y = time * 0.18;
        er.ashCrown.scale.setScalar(0.55 + 0.65 * easeK + pulse * 0.08);
      }

      // 6) 全屏漫天飘落的火山灰与燃烧火星暴雨
      if (er.ashPoints && er.ashGeo && camPos) {
        er.ashPoints.visible = true;
        const p = er.ashGeo.attributes.position.array;
        const count = p.length / 3;
        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          p[i3] += (Math.sin(time * 1.4 + i) * 6.5 + 8.0) * dt;
          p[i3 + 1] -= (7.5 + (i % 6) * 2.2) * dt;
          p[i3 + 2] += (Math.cos(time * 1.1 + i) * 5.5) * dt;
          if (p[i3 + 1] < 0) p[i3 + 1] += 80;
          if (p[i3] > 90) p[i3] -= 180;
          else if (p[i3] < -90) p[i3] += 180;
          if (p[i3 + 2] > 90) p[i3 + 2] -= 180;
          else if (p[i3 + 2] < -90) p[i3 + 2] += 180;
        }
        er.ashGeo.attributes.position.needsUpdate = true;
        er.ashPoints.position.set(camPos.x, camPos.y - 25, camPos.z);
      }
    }
  }
}
