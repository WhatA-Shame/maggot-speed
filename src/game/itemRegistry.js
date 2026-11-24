import * as THREE from 'three';
import { itemBoxQuestionTexture } from './textures.js';

// ---------- 共享材质与复合造型构建器（高效复用，零每帧分配） ----------
let _shared = null;
export function getSharedItemAssets() {
  if (_shared) return _shared;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xeaf0fa, metalness: 0.82, roughness: 0.18 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1c2536, metalness: 0.72, roughness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0x805300, emissiveIntensity: 0.45, metalness: 0.75, roughness: 0.22 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97432, metalness: 0.78, roughness: 0.26 });

  const nitroBodyMat = new THREE.MeshStandardMaterial({
    color: 0x18baff,
    emissive: 0x0b5ed8,
    emissiveIntensity: 0.65,
    metalness: 0.48,
    roughness: 0.22,
  });
  const nitroGlowMat = new THREE.MeshBasicMaterial({ color: 0x9cf0ff, toneMapped: false });
  const gaugeFaceMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const missileBodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, metalness: 0.58, roughness: 0.24 });
  const missileRedMat = new THREE.MeshStandardMaterial({ color: 0xff2c38, emissive: 0x960010, emissiveIntensity: 0.65, metalness: 0.35, roughness: 0.28 });
  const missileFlameMat = new THREE.MeshBasicMaterial({ color: 0xffb838, toneMapped: false });

  const bananaSkinMat = new THREE.MeshStandardMaterial({ color: 0xffd819, emissive: 0x423100, emissiveIntensity: 0.3, roughness: 0.32, metalness: 0.06 });
  const bananaInnerMat = new THREE.MeshStandardMaterial({ color: 0xfff3b8, roughness: 0.55 });
  const bananaStemMat = new THREE.MeshStandardMaterial({ color: 0x5d3b14, roughness: 0.78 });

  const angelWingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe49e,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.15,
  });
  const angelCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ae6ff,
    emissive: 0x26a4ff,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.15,
    transmission: 0.35,
    transparent: true,
    opacity: 0.92,
  });

  const magnetRedMat = new THREE.MeshStandardMaterial({ color: 0xf0385c, emissive: 0x7a0826, emissiveIntensity: 0.45, metalness: 0.48, roughness: 0.26 });
  const magnetBlueMat = new THREE.MeshStandardMaterial({ color: 0x6b4eff, emissive: 0x3514a6, emissiveIntensity: 0.5, metalness: 0.48, roughness: 0.26 });
  const magnetArcMat = new THREE.MeshBasicMaterial({ color: 0xe6a8ff, transparent: true, opacity: 0.85, toneMapped: false });

  const qTex = itemBoxQuestionTexture();
  const boxShellGeo = new THREE.BoxGeometry(1.94, 1.94, 1.94);
  const boxCoreGeo = new THREE.OctahedronGeometry(0.54, 0);
  const boxEdgeGeo = new THREE.BoxGeometry(0.11, 1.98, 0.11);
  const boxCornerGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const boxFaceGeo = new THREE.PlaneGeometry(1.48, 1.48);
  const boxOrbitGeo = new THREE.TorusGeometry(1.48, 0.055, 8, 32);
  const boxShadowRingGeo = new THREE.RingGeometry(1.05, 1.48, 28);

  const boxShellMat = new THREE.MeshPhysicalMaterial({
    color: 0x45c8ff,
    emissive: 0x1668eb,
    emissiveIntensity: 0.52,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.52,
  });
  const boxFrameMat = new THREE.MeshStandardMaterial({
    color: 0x8ef5ff,
    emissive: 0x1cbfff,
    emissiveIntensity: 1.5,
    metalness: 0.65,
    roughness: 0.2,
    toneMapped: false,
  });
  const boxCornerMat = goldMat;
  const boxCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffdf6b,
    emissive: 0xff7be8,
    emissiveIntensity: 1.15,
    metalness: 0.4,
    roughness: 0.18,
    toneMapped: false,
  });
  const boxQMat = new THREE.MeshBasicMaterial({
    map: qTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const boxOrbitMat = new THREE.MeshBasicMaterial({
    color: 0x90f3ff,
    transparent: true,
    opacity: 0.72,
    toneMapped: false,
  });

  const pickupRingGeo = new THREE.RingGeometry(1.18, 1.62, 28);
  const bananaPetalGeo = (() => {
    const g = new THREE.CylinderGeometry(0.06, 0.22, 0.96, 8, 5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (0.48 - y) / 0.96;
      const zBend = t * t * 0.56;
      const xScale = t < 0.7 ? 1 : Math.max(0.28, 1 - (t - 0.7) * 2.2);
      pos.setX(i, pos.getX(i) * xScale * 1.15);
      pos.setZ(i, pos.getZ(i) * 0.48 + zBend);
    }
    g.computeVertexNormals();
    return g;
  })();

  const missileHullGeo = (() => {
    const pts = [
      new THREE.Vector2(0.001, 1.32),
      new THREE.Vector2(0.14, 1.08),
      new THREE.Vector2(0.28, 0.72),
      new THREE.Vector2(0.30, -0.68),
      new THREE.Vector2(0.24, -0.82),
      new THREE.Vector2(0.32, -1.04),
      new THREE.Vector2(0.18, -1.04),
      new THREE.Vector2(0.001, -0.92),
    ];
    const g = new THREE.LatheGeometry(pts, 16);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  const missileNoseGeo = (() => {
    const g = new THREE.ConeGeometry(0.285, 0.66, 16);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  const missileFinGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.46, 0);
    s.lineTo(0.18, 0.46);
    s.lineTo(-0.1, 0.42);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
    g.translate(0, 0, -0.025);
    g.rotateY(Math.PI / 2);
    return g;
  })();

  const bananaCoreGeo = new THREE.CylinderGeometry(0.12, 0.24, 0.52, 10);
  const bananaStemGeo = new THREE.CylinderGeometry(0.09, 0.14, 0.28, 8);
  const bananaTipGeo = new THREE.SphereGeometry(0.095, 8, 6);
  const missileMidRingGeo = (() => { const g = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16); g.rotateX(Math.PI / 2); return g; })();
  const missileNozzleGeo = (() => { const g = new THREE.CylinderGeometry(0.22, 0.32, 0.26, 14); g.rotateX(Math.PI / 2); return g; })();
  const missileFlameGeo = (() => { const g = new THREE.ConeGeometry(0.19, 0.56, 10); g.rotateX(-Math.PI / 2); return g; })();

  _shared = {
    chromeMat, darkMetalMat, goldMat, copperMat,
    nitroBodyMat, nitroGlowMat, gaugeFaceMat,
    missileBodyMat, missileRedMat, missileFlameMat,
    bananaSkinMat, bananaInnerMat, bananaStemMat,
    angelWingMat, angelCoreMat,
    magnetRedMat, magnetBlueMat, magnetArcMat,
    boxShellGeo, boxCoreGeo, boxEdgeGeo, boxCornerGeo, boxFaceGeo, boxOrbitGeo, boxShadowRingGeo,
    boxShellMat, boxFrameMat, boxCornerMat, boxCoreMat, boxQMat, boxOrbitMat,
    pickupRingGeo, bananaPetalGeo, bananaCoreGeo, bananaStemGeo, bananaTipGeo,
    missileHullGeo, missileNoseGeo, missileFinGeo, missileMidRingGeo, missileNozzleGeo, missileFlameGeo,
  };
  return _shared;
}

export function buildBananaMesh(scale = 1) {
  const A = getSharedItemAssets();
  const g = new THREE.Group();

  const core = new THREE.Mesh(A.bananaCoreGeo, A.bananaInnerMat);
  core.position.y = 0.28;
  const stem = new THREE.Mesh(A.bananaStemGeo, A.bananaStemMat);
  stem.position.set(0.02, 0.62, -0.02);
  stem.rotation.z = -0.18;
  g.add(core, stem);

  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.y = k * (Math.PI / 2) + (k % 2 ? 0.12 : -0.08);
    const petal = new THREE.Mesh(A.bananaPetalGeo, A.bananaSkinMat);
    petal.position.set(0, 0.08, 0.18);
    petal.rotation.x = 0.72 + (k % 2) * 0.12;
    const tip = new THREE.Mesh(A.bananaTipGeo, A.bananaStemMat);
    tip.position.set(0, -0.30, 0.88);
    tip.scale.set(1.1, 0.65, 1.3);
    arm.add(petal, tip);
    g.add(arm);
  }

  g.scale.setScalar(scale);
  return g;
}

export function buildMissileMesh(scale = 1) {
  const A = getSharedItemAssets();
  const g = new THREE.Group();

  const hull = new THREE.Mesh(A.missileHullGeo, A.missileBodyMat);
  const nose = new THREE.Mesh(A.missileNoseGeo, A.missileRedMat);
  nose.position.z = 0.98;
  const midRing = new THREE.Mesh(A.missileMidRingGeo, A.missileRedMat);
  midRing.position.z = 0.22;
  const nozzle = new THREE.Mesh(A.missileNozzleGeo, A.darkMetalMat);
  nozzle.position.z = -0.96;
  const flame = new THREE.Mesh(A.missileFlameGeo, A.missileFlameMat);
  flame.position.z = -1.32;
  g.add(hull, nose, midRing, nozzle, flame);

  for (let k = 0; k < 4; k++) {
    const finWrap = new THREE.Group();
    finWrap.rotation.z = k * (Math.PI / 2) + Math.PI / 4;
    const fin = new THREE.Mesh(A.missileFinGeo, A.missileRedMat);
    fin.position.set(0, 0.24, -0.78);
    finWrap.add(fin);
    g.add(finWrap);
  }

  g.scale.setScalar(scale);
  return g;
}

// 道具自举注册表：新增道具时仅需在本表加一条声明（含网格、使用效果与 AI 策略）
export const ITEM_DEFS = {
  nitro: {
    id: 'nitro',
    icon: '🔥',
    name: '氨气',
    ringColor: 0x27c7ff,
    fixedPickup: true,
    weights: { lead: 20, mid: 25, back: 30 },
    buildPickupMesh: (A) => {
      const tankGrp = new THREE.Group();
      tankGrp.rotation.z = 0.24;
      for (const sx of [-0.34, 0.34]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.38, 16), A.nitroBodyMat);
        tank.position.x = sx;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), A.chromeMat);
        dome.position.set(sx, 0.69, 0);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.14, 14), A.darkMetalMat);
        foot.position.set(sx, -0.66, 0);
        const energyBand = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.18, 16), A.nitroGlowMat);
        energyBand.position.set(sx, 0.18, 0);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 10), A.goldMat);
        valve.position.set(sx, 1.04, 0);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), A.goldMat);
        wheel.position.set(sx, 1.18, 0);
        tankGrp.add(tank, dome, foot, energyBand, valve, wheel);
      }
      for (const sy of [-0.28, 0.42]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.7), A.darkMetalMat);
        strap.position.y = sy;
        tankGrp.add(strap);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.16), A.chromeMat);
      bridge.position.y = 1.02;
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 14), A.gaugeFaceMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 1.12, 0.12);
      tankGrp.add(bridge, dial);
      return tankGrp;
    },
    use: (ctx, r) => {
      if (r.isPlayer) r.triggerNitro(true);
      else r.nitroTime = 2.6;
    },
    aiCheck: () => 'use',
  },

  missile: {
    id: 'missile',
    icon: '🚀',
    name: '导弹',
    ringColor: 0xff4b4b,
    fixedPickup: true,
    weights: { lead: 10, mid: 25, back: 32 },
    buildPickupMesh: () => {
      const rocket = buildMissileMesh(1.08);
      rocket.rotation.x = -0.18;
      return rocket;
    },
    use: (ctx, r) => {
      const { game, group, missiles } = ctx;
      const target = r.isPlayer ? game.missileTargetFor(r) : game.racerAhead(r);
      const mesh = buildMissileMesh(1.15);
      mesh.position.set(r.x, r.y + 1.8, r.z);
      group.add(mesh);
      const dir = new THREE.Vector3(Math.sin(r.h), 0, Math.cos(r.h));
      if (target && target.isPolice) {
        const to = new THREE.Vector3(target.x - r.x, 0, target.z - r.z);
        if (to.lengthSq() > 0.01) dir.copy(to.normalize());
      }
      missiles.push({ mesh, target, owner: r, dir, life: target?.isPolice ? 8 : 6, v: Math.max(85, Math.abs(r.s) + 34) });
      game.sfx('missile', r);
      if (target && target.isPlayer) game.onMissileLock();
    },
    aiCheck: (ctx, r, ahead, gap, prof) => {
      const missileRange = prof?.snipeLead ? 480 : 350;
      if (!ahead || gap > missileRange) return r.items.length > 1 ? 'swap' : 'hold';
      return 'use';
    },
  },

  banana: {
    id: 'banana',
    icon: '🍌',
    name: '香蕉皮',
    ringColor: 0xffd400,
    fixedPickup: true,
    weights: { lead: 35, mid: 20, back: 3 },
    buildPickupMesh: () => {
      const peel = buildBananaMesh(1.42);
      peel.position.y = -0.15;
      return peel;
    },
    use: (ctx, r) => {
      const { track, group, bananas, game } = ctx;
      const m = buildBananaMesh(1.45);
      const bx = r.x - Math.sin(r.h) * 3.2;
      const bz = r.z - Math.cos(r.h) * 3.2;
      const p = track.project(bx, r.y, bz, r.hint, {});
      const lift = 0.34;
      m.position.set(
        bx - p.rx * Math.sin(p.theta || 0) * lift,
        p.surfY + Math.cos(p.theta || 0) * lift,
        bz - p.rz * Math.sin(p.theta || 0) * lift,
      );
      if (track.isTube) m.rotation.set(0, p.hd, -(p.theta || 0), 'YXZ');
      group.add(m);
      bananas.push({ mesh: m, owner: r, age: 0 });
      game.sfx('banana', r);
    },
    aiCheck: () => 'use',
  },

  shield: {
    id: 'shield',
    icon: '😇',
    name: '天使',
    ringColor: 0xffe28a,
    fixedPickup: true,
    weights: { lead: 30, mid: 15, back: 10 },
    buildPickupMesh: (A) => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 1), A.angelCoreMat);
      const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.085, 10, 28), A.goldMat);
      crownHalo.rotation.x = Math.PI / 2;
      crownHalo.position.y = 0.84;
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.065, 10, 28), A.goldMat);
      outerHalo.rotation.x = 0.45;
      outerHalo.rotation.y = 0.35;
      g.add(core, crownHalo, outerHalo);

      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(side * 0.42, 0.06, 0);
        wing.rotation.z = side * -0.18;
        for (let f = 0; f < 3; f++) {
          const feather = new THREE.Mesh(new THREE.BoxGeometry(0.88 - f * 0.16, 0.24 - f * 0.03, 0.12), A.angelWingMat);
          feather.position.set(side * (0.45 - f * 0.08), 0.28 - f * 0.26, 0);
          feather.rotation.z = side * (0.34 - f * 0.16);
          wing.add(feather);
        }
        g.add(wing);
      }
      return g;
    },
    use: (ctx, r) => {
      r.shield = 7;
      ctx.game.sfx('shield', r);
    },
    aiCheck: () => 'use',
  },

  magnet: {
    id: 'magnet',
    icon: '🧲',
    name: '磁铁',
    ringColor: 0xc066ff,
    fixedPickup: true,
    weights: { lead: 5, mid: 15, back: 25 },
    buildPickupMesh: (A) => {
      const g = new THREE.Group();
      const leftArc = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.21, 12, 16, Math.PI * 0.5), A.magnetRedMat);
      leftArc.rotation.z = Math.PI * 0.5;
      const rightArc = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.21, 12, 16, Math.PI * 0.5), A.magnetBlueMat);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 12), A.darkMetalMat);
      band.position.y = 0.68;
      g.add(leftArc, rightArc, band);

      for (const [sx, legMat] of [[-0.68, A.magnetRedMat], [0.68, A.magnetBlueMat]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.58, 12), legMat);
        leg.position.set(sx, -0.28, 0);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.34, 12), A.chromeMat);
        tip.position.set(sx, -0.72, 0);
        for (const cy of [-0.14, -0.3, -0.46]) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.038, 6, 14), A.copperMat);
          coil.rotation.x = Math.PI / 2;
          coil.position.set(sx, cy, 0);
          g.add(coil);
        }
        g.add(leg, tip);
      }
      const spark = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 22), A.magnetArcMat);
      spark.rotation.x = Math.PI / 2;
      spark.position.y = -0.78;
      g.add(spark);
      return g;
    },
    use: (ctx, r) => {
      r.magnet = 3;
      r.magnetTarget = ctx.game.racerAhead(r);
      ctx.game.sfx('item', r);
    },
    aiCheck: (ctx, r, ahead, gap) => (!ahead || gap > 150 ? 'hold' : 'use'),
  },
};

export const ITEM_INFO = Object.fromEntries(
  Object.values(ITEM_DEFS).map((def) => [def.id, { icon: def.icon, name: def.name }])
);

export const FIXED_TYPES = Object.values(ITEM_DEFS)
  .filter((def) => def.fixedPickup !== false)
  .map((def) => def.id);

export function pickWeightedItem(tier, rnd) {
  const defs = Object.values(ITEM_DEFS);
  let tot = 0;
  for (const d of defs) tot += d.weights?.[tier] ?? 0;
  let r = rnd() * tot;
  for (const d of defs) {
    r -= d.weights?.[tier] ?? 0;
    if (r <= 0) return d.id;
  }
  return defs[0]?.id || 'nitro';
}

export function makeFixedPickupMesh(type, withRing = true) {
  const A = getSharedItemAssets();
  const def = ITEM_DEFS[type];
  const g = new THREE.Group();
  const ringCol = def?.ringColor ?? 0x27c7ff;
  if (withRing) {
    const ring = new THREE.Mesh(
      A.pickupRingGeo,
      new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.86, side: THREE.DoubleSide, toneMapped: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.25;
    g.add(ring);
  }
  if (def?.buildPickupMesh) {
    g.add(def.buildPickupMesh(A));
  }
  return g;
}

export function spawnRemoteItemEffect(ctx, fromRacer, msg) {
  if (!fromRacer || !msg) return;
  const kind = msg.kind;
  const x = Number.isFinite(Number(msg.x)) ? Number(msg.x) : fromRacer.x;
  const y = Number.isFinite(Number(msg.y)) ? Number(msg.y) : fromRacer.y;
  const z = Number.isFinite(Number(msg.z)) ? Number(msg.z) : fromRacer.z;
  const h = Number.isFinite(Number(msg.h)) ? Number(msg.h) : fromRacer.h;
  const s = Number.isFinite(Number(msg.s)) ? Number(msg.s) : fromRacer.s;
  const { track, group, bananas, missiles, game } = ctx;

  if (kind === 'nitro') {
    fromRacer.nitroTime = 2.6;
    return;
  }
  if (kind === 'shield') {
    fromRacer.shield = 7;
    game.sfx('shield', fromRacer);
    return;
  }
  if (kind === 'magnet') {
    fromRacer.magnet = 3;
    fromRacer.magnetTarget = game.racers.find((r) => r.slot === msg.targetSlot) || game.racerAhead(fromRacer);
    game.sfx('item', fromRacer);
    return;
  }
  if (kind === 'banana') {
    const m = buildBananaMesh(1.45);
    const bx = x - Math.sin(h) * 3.2;
    const bz = z - Math.cos(h) * 3.2;
    const p = track.project(bx, y, bz, fromRacer.hint ?? -1, {});
    const lift = 0.34;
    m.position.set(
      bx - p.rx * Math.sin(p.theta || 0) * lift,
      p.surfY + Math.cos(p.theta || 0) * lift,
      bz - p.rz * Math.sin(p.theta || 0) * lift,
    );
    if (track.isTube) m.rotation.set(0, p.hd, -(p.theta || 0), 'YXZ');
    group.add(m);
    bananas.push({ mesh: m, owner: fromRacer, age: 0 });
    game.sfx('banana', fromRacer);
    return;
  }
  if (kind === 'missile') {
    const target = Number.isFinite(Number(msg.targetSlot)) && Number(msg.targetSlot) >= 0
      ? game.racers.find((r) => r.slot === Number(msg.targetSlot) && !r.policeGone) || null
      : game.racerAhead(fromRacer);
    const mesh = buildMissileMesh(1.15);
    mesh.position.set(x, y + 1.8, z);
    group.add(mesh);
    const dir = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    if (target && target.isPolice) {
      const to = new THREE.Vector3(target.x - x, 0, target.z - z);
      if (to.lengthSq() > 0.01) dir.copy(to.normalize());
    }
    missiles.push({ mesh, target, owner: fromRacer, dir, life: target?.isPolice ? 8 : 6, v: Math.max(85, Math.abs(s) + 34) });
    game.sfx('missile', fromRacer);
    if (target && target.isPlayer) game.onMissileLock();
  }
}
