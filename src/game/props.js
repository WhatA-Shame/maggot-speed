import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, M } from './world.js';
import * as TX from './textures.js';
import { clamp } from './util.js';
import { isRailwayBlocked, isBalloonCowBlocked } from './trackExtras.js';
import { buildRealisticGrandstand } from './grandstand.js';
import { buildMidiFallsProps } from './midiFalls.js';

// ---------- 缓存 ----------
const MATS = new Map();
function mat(key, fn) {
  if (!MATS.has(key)) MATS.set(key, fn());
  return MATS.get(key);
}
const std = (color, o = {}) => mat('std' + color + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }));
const flat = (color, o = {}) => mat('flat' + color + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...o }));
const glow = (color, i = 2) => mat('glow' + color + i, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i }));
const texMat = (key, tex, o = {}) => mat('tex' + key, () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, ...o }));

const GEOS = new Map();
function geo(key, fn) {
  if (!GEOS.has(key)) GEOS.set(key, fn());
  return GEOS.get(key);
}

// 距赛道中心线、支路/匝道、高铁轨道与大肚皮牛牛是否足够远
export function isFree(track, x, z, r) {
  if (track.nearest(x, z, track.halfW + r) || isRailwayBlocked(track, x, z, r) || isBalloonCowBlocked(track, x, z, r)) {
    return false;
  }
  if (Array.isArray(track.decorPaths) && track.decorPaths.length) {
    for (const dp of track.decorPaths) {
      const minR = (dp.r || 11) + r;
      const minR2 = minR * minR;
      const pts = dp.pts;
      if (!pts) continue;
      for (let k = 0; k < pts.length; k++) {
        const dx = pts[k][0] - x, dz = pts[k][1] - z;
        if (dx * dx + dz * dz < minR2) return false;
      }
    }
  }
  return true;
}

function findFree(track, rnd, x, z, r, tries = 10) {
  for (let k = 0; k < tries; k++) {
    const px = x + (rnd() - 0.5) * 40, pz = z + (rnd() - 0.5) * 40;
    if (isFree(track, px, pz, r)) return [px, pz];
  }
  return null;
}

// ---------- 常用几何：多树种（松树/樱花/银杏/柏树/阔叶） ----------
function mergeParts(list) {
  return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function pineGeos() {
  return geo('treePine', () => {
    const trunk = new THREE.CylinderGeometry(0.20, 0.36, 3.4, 6);
    trunk.translate(0, 1.7, 0);
    const c1 = new THREE.ConeGeometry(2.5, 2.9, 7);
    c1.translate(0, 3.5, 0);
    const c2 = new THREE.ConeGeometry(2.0, 2.6, 7);
    c2.translate(0, 5.1, 0);
    const c3 = new THREE.ConeGeometry(1.35, 2.3, 7);
    c3.translate(0, 6.5, 0);
    return { trunk, crown: mergeParts([c1, c2, c3]) };
  });
}

function sakuraGeos() {
  return geo('treeSakura', () => {
    const t0 = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 6);
    t0.translate(0, 1.5, 0);
    const t1 = new THREE.CylinderGeometry(0.11, 0.18, 2.1, 5);
    t1.rotateZ(0.48);
    t1.translate(-0.55, 3.1, 0.15);
    const t2 = new THREE.CylinderGeometry(0.11, 0.18, 2.0, 5);
    t2.rotateZ(-0.44);
    t2.translate(0.5, 3.0, -0.15);
    const b1 = new THREE.IcosahedronGeometry(2.15, 1);
    b1.scale(1.25, 0.72, 1.2);
    b1.translate(0, 4.3, 0);
    const b2 = new THREE.IcosahedronGeometry(1.65, 1);
    b2.scale(1.2, 0.72, 1.1);
    b2.translate(-1.35, 4.7, 0.55);
    const b3 = new THREE.IcosahedronGeometry(1.55, 1);
    b3.scale(1.15, 0.72, 1.15);
    b3.translate(1.35, 4.5, -0.5);
    const b4 = new THREE.IcosahedronGeometry(1.25, 1);
    b4.scale(1.1, 0.68, 1.1);
    b4.translate(0.2, 5.4, 0.75);
    return { trunk: mergeParts([t0, t1, t2]), crown: mergeParts([b1, b2, b3, b4]) };
  });
}

function ginkgoGeos() {
  return geo('treeGinkgo', () => {
    const trunk = new THREE.CylinderGeometry(0.20, 0.34, 3.6, 6);
    trunk.translate(0, 1.8, 0);
    const l1 = new THREE.IcosahedronGeometry(2.0, 1);
    l1.scale(1.22, 0.65, 1.22);
    l1.translate(0, 4.0, 0);
    const l2 = new THREE.IcosahedronGeometry(1.75, 1);
    l2.scale(1.15, 0.68, 1.15);
    l2.translate(0.35, 5.05, -0.2);
    const l3 = new THREE.IcosahedronGeometry(1.25, 1);
    l3.scale(1.05, 0.72, 1.05);
    l3.translate(-0.2, 5.95, 0.25);
    return { trunk, crown: mergeParts([l1, l2, l3]) };
  });
}

function cypressGeos() {
  return geo('treeCypress', () => {
    const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6);
    trunk.translate(0, 1.2, 0);
    const c1 = new THREE.ConeGeometry(1.35, 6.4, 7);
    c1.translate(0, 4.7, 0);
    const c2 = new THREE.IcosahedronGeometry(1.22, 0);
    c2.scale(0.95, 1.35, 0.95);
    c2.translate(0, 3.2, 0);
    return { trunk, crown: mergeParts([c1, c2]) };
  });
}

function broadleafGeos() {
  return geo('treeBroadleaf', () => {
    const trunk = new THREE.CylinderGeometry(0.22, 0.36, 3.2, 6);
    trunk.translate(0, 1.6, 0);
    const c1 = new THREE.IcosahedronGeometry(2.25, 1);
    c1.translate(0, 4.5, 0);
    const c2 = new THREE.IcosahedronGeometry(1.65, 1);
    c2.translate(0.95, 5.4, 0.45);
    const c3 = new THREE.IcosahedronGeometry(1.45, 1);
    c3.translate(-0.9, 5.1, -0.35);
    return { trunk, crown: mergeParts([c1, c2, c3]) };
  });
}

const TREE_SPECIES = {
  pine: { geos: pineGeos, trunk: 0x6b4528, leaves: [0x1b4d2a, 0x225c32, 0x296e3b] },
  sakura: { geos: sakuraGeos, trunk: 0x593a32, leaves: [0xffadc2, 0xff92b0, 0xffc7d8] },
  ginkgo: { geos: ginkgoGeos, trunk: 0x745032, leaves: [0xf0b828, 0xe69f1a, 0xd95428] },
  cypress: { geos: cypressGeos, trunk: 0x664328, leaves: [0x2a6636, 0x367d42] },
  broadleaf: { geos: broadleafGeos, trunk: 0x7a5230, leaves: [0x4caf50, 0x62b444, 0x3b8f42] },
};

function pickTreeKind(x, z, isMountain, rnd) {
  const grove = Math.sin(x * 0.0048) + Math.cos(z * 0.0044);
  if (isMountain) {
    const r = rnd();
    if (r < 0.56) return 'pine';
    if (r < 0.80) return 'cypress';
    if (r < 0.92) return 'ginkgo';
    return 'sakura';
  }
  if (grove > 0.75 && rnd() < 0.68) return 'sakura';
  if (grove < -0.70 && rnd() < 0.65) return 'pine';
  const r = rnd();
  if (r < 0.24) return 'pine';
  if (r < 0.45) return 'sakura';
  if (r < 0.63) return 'ginkgo';
  if (r < 0.78) return 'cypress';
  return 'broadleaf';
}

function addTree(b, x, y, z, s, rot, kind = 'broadleaf', rnd = Math.random) {
  const spec = TREE_SPECIES[kind] || TREE_SPECIES.broadleaf;
  const g = spec.geos();
  const leafColor = spec.leaves[(rnd() * spec.leaves.length) | 0];
  b.add(g.trunk, std(spec.trunk), M(x, y, z, rot, s));
  b.add(g.crown, flat(leafColor), M(x, y, z, rot, s));
}

function addLamp(b, x, y, z, faceRot) {
  const pole = geo('lampPole', () => { const g = new THREE.CylinderGeometry(0.12, 0.18, 8, 6); g.translate(0, 4, 0); return g; });
  const arm = geo('lampArm', () => { const g = new THREE.BoxGeometry(0.14, 0.14, 2.4); g.translate(0, 7.9, 1.1); return g; });
  const head = geo('lampHead', () => { const g = new THREE.BoxGeometry(0.5, 0.18, 1.0); g.translate(0, 7.8, 2.1); return g; });
  b.add(pole, std(0x5d6470, { metalness: 0.6, roughness: 0.4 }), M(x, y, z, faceRot));
  b.add(arm, std(0x5d6470, { metalness: 0.6, roughness: 0.4 }), M(x, y, z, faceRot));
  b.add(head, glow(0xfff3c4, 3), M(x, y, z, faceRot), false);
}

// 广告牌（面向赛道）
function addBillboard(parent, b, x, y, z, rot, tex, w = 12, h = 6, lift = 6) {
  const post = geo('bbPost', () => { const g = new THREE.BoxGeometry(0.5, 1, 0.5); g.translate(0, 0.5, 0); return g; });
  for (const sx of [-w * 0.32, w * 0.32]) {
    const ox = Math.cos(rot) * sx, oz = -Math.sin(rot) * sx;
    b.add(post, std(0x444a55, { metalness: 0.5 }), M(x + ox, y, z + oz, rot, 1, lift, 1));
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.5, side: THREE.DoubleSide }));
  m.position.set(x, y + lift + h / 2, z);
  m.rotation.y = rot;
  m.castShadow = true;
  parent.add(m);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, h + 0.4, 0.3), std(0x2b2f38));
  back.position.copy(m.position);
  back.position.x -= Math.sin(rot) * 0.2;
  back.position.z -= Math.cos(rot) * 0.2;
  back.rotation.y = rot;
  parent.add(back);
}

// 真实多层建筑看台与精细三维动态观众
function addGrandstand(parent, b, s, side, len, hw, groundAt, color = 0x2e6fd6, track = null, updaters = null) {
  return buildRealisticGrandstand({ parent, s, side, len, hw, groundAt, color, track, updaters });
}

// 起点门楼（含倒计时灯）
function buildStartGate(parent, track, style) {
  const s = track.sample(0, {});
  const hw = track.halfW + 1.4;
  const grp = new THREE.Group();
  const H = style.h || 11;
  const pillarMat = std(style.pillar, { roughness: 0.5, metalness: style.metal || 0 });
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.8, H, 1.8), pillarMat);
    p.position.set(side * hw, H / 2, 0);
    grp.add(p);
    if (style.band) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.8, 2.3), std(style.band, { metalness: 0.4, roughness: 0.4 }));
      band.position.set(side * hw, H * 0.7, 0);
      grp.add(band);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 2.4, 2.8, 1.6), std(style.beam, { roughness: 0.5, metalness: style.metal || 0 }));
  beam.position.y = H + 0.6;
  grp.add(beam);
  const bannerTex = TX.textTexture(style.text || '出发', { w: 1024, h: 128, bg: style.bannerBg || '#1d4fb0', fg: '#ffffff', font: '900 76px "PingFang SC","Microsoft YaHei",sans-serif' });
  for (const zz of [0.81, -0.81]) {
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 - 1, 2.2), new THREE.MeshStandardMaterial({ map: bannerTex, emissiveMap: bannerTex, emissive: 0xffffff, emissiveIntensity: 0.35 }));
    bn.position.set(0, H + 0.6, zz);
    if (zz < 0) bn.rotation.y = Math.PI;
    grp.add(bn);
  }
  // 倒计时灯
  const lights = [];
  for (let k = 0; k < 4; k++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0x000000, emissiveIntensity: 3 }));
    l.position.set((k - 1.5) * 2.2, H - 1.4, 0.9);
    grp.add(l);
    const l2 = l.clone();
    l2.material = l.material;
    l2.position.z = -0.9;
    grp.add(l2);
    lights.push(l);
  }
  grp.position.set(s.x, s.y, s.z);
  grp.rotation.y = s.hd;
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  parent.add(grp);
  return {
    set(n) {
      lights.forEach((l, k) => {
        const on = n === 4 || k < n;
        l.material.color.setHex(n === 4 ? 0x22ff66 : on ? 0xff2222 : 0x331111);
        l.material.emissive.setHex(n === 4 ? 0x11ff55 : on ? 0xff1111 : 0x000000);
      });
    },
  };
}

// 漂浮吉祥物气球
function buildMascotBalloon(color = 0xff9a1f) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 18), std(color, { roughness: 0.35 }));
  head.scale.set(1.15, 1, 1);
  g.add(head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1.2, 14, 10), std(color, { roughness: 0.35 }));
    ear.position.set(sx * 2.6, 2.4, 0);
    g.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), std(0x1b1b1b, { roughness: 0.2 }));
    eye.position.set(sx * 1.1, 0.4, 2.8);
    g.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), std(0xff5f7a));
    cheek.scale.set(1, 0.6, 0.4);
    cheek.position.set(sx * 2.0, -0.5, 2.5);
    g.add(cheek);
  }
  const face = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 14), std(0xfff3e0));
  face.scale.set(1.1, 0.8, 0.5);
  face.position.set(0, -0.6, 1.9);
  g.add(face);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 6, 12, Math.PI), std(0x7a2a1a));
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.6, 3.0);
  g.add(mouth);
  const ribTex = geo('ribbonTex', () => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 512;
    const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#ff6a6a'; x.fillRect(0, i * 32, 64, 32); }
    x.fillStyle = '#ffd54a';
    x.fillRect(0, 0, 64, 40);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const rib = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 12), new THREE.MeshStandardMaterial({ map: ribTex, side: THREE.DoubleSide }));
  rib.position.y = -9;
  g.add(rib);
  return g;
}

function buildHotAirBalloon(c1, c2) {
  const g = new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? c1 : c2; x.fillRect(i * 32, 0, 32, 64); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const env = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 18), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  env.scale.set(1, 1.15, 1);
  g.add(env);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.2, 4, 16, 1, true), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
  neck.position.y = -7.5;
  g.add(neck);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2), std(0x8b5a2b));
  basket.position.y = -12;
  g.add(basket);
  return g;
}

function buildBlimp(label = '一路狂飙') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 20), std(0x1f6b3a, { roughness: 0.4, metalness: 0.2 }));
  body.scale.set(1, 1, 3.2);
  g.add(body);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(6.05, 32, 20, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.16), std(0xffffff));
  stripe.scale.set(1, 1, 3.2);
  g.add(stripe);
  const tex = TX.textTexture(label, { w: 512, h: 128, fg: '#ffffff', font: '900 84px "PingFang SC","Microsoft YaHei",sans-serif', stroke: '#124020' });
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    t.position.set(sx * 6.1, 0.8, 0);
    t.rotation.y = sx * Math.PI / 2;
    g.add(t);
  }
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 6), std(0xe8e8f0));
  gondola.position.set(0, -6.4, 1);
  g.add(gondola);
  for (let k = 0; k < 4; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 3.4), std(0xff8a1f));
    fin.position.set(0, 0, -17);
    fin.rotation.z = (k * Math.PI) / 2;
    fin.translateY(4);
    g.add(fin);
  }
  return g;
}

// ---------- 各地图 ----------
export function buildProps(mapId, ctx) {
  const fn = { highway: highwayProps, volcano: volcanoProps, intestine: intestineProps, playground: playgroundProps, midi_falls: buildMidiFallsProps }[mapId];
  return fn(ctx);
}

function alongTrack(track, step, fn, offset = 0) {
  const s = {};
  for (let d = offset; d < track.length; d += step) fn(track.sample(d, s), d);
}

function commonTrackside(ctx, opts) {
  const { track, batch, groundAt, parent } = ctx;
  const hw = track.halfW;
  if (opts.lamps)
    alongTrack(track, opts.lampStep || 48, (s) => {
      if (track.bridge[s.i] || track.inTunnel(s.d, 14)) return;
      for (const side of [-1, 1]) {
        if (track.isMainWallOpenAt?.(s.i, side)) continue;
        const lat = side * (hw + 2.2);
        const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
        if (!isFree(track, x, z, 1.5)) continue;
        addLamp(batch, x, Math.min(groundAt(x, z), s.y), z, s.hd + (side > 0 ? Math.PI / 2 : -Math.PI / 2));
      }
    }, 10);
  if (opts.billboards) {
    let k = 0;
    alongTrack(track, opts.bbStep || 180, (s) => {
      const side = k++ % 2 ? 1 : -1;
      if (track.isMainWallOpenAt?.(s.i, side)) return;
      const lat = side * (hw + 12);
      const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
      if (!isFree(track, x, z, 8) || track.inTunnel(s.d, 16)) return;
      const t = opts.billboards[k % opts.billboards.length];
      addBillboard(parent, batch, x, groundAt(x, z), z, s.hd + (side > 0 ? Math.PI / 2 + 0.35 : -Math.PI / 2 - 0.35), t);
    }, 60);
  }
  if (opts.chevrons) {
    const tex = TX.chevronTexture(opts.chevronBg, opts.chevronFg);
    const mL = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.25, side: THREE.DoubleSide });
    let last = -100;
    for (let i = 0; i < track.N; i += 3) {
      const c = track.curv[i];
      if (Math.abs(c) < 0.02 || i - last < 9) continue;
      last = i;
      const side = c > 0 ? 1 : -1;
      if (track.isMainWallOpenAt?.(i, side) || track.jumpGap?.[i] || track.isCliffDropAt?.(i, side)) continue;
      const s = track.sample(i * track.ds, {});
      const lat = side * (hw + 0.9);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), mL);
      sign.position.set(s.x + s.rx * lat, s.y + side * hw * Math.sin(s.bank) + 2.3, s.z + s.rz * lat);
      sign.rotation.y = s.hd + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (c > 0) sign.scale.x = -1;
      parent.add(sign);
      const post = geo('chevPost', () => { const g = new THREE.BoxGeometry(0.15, 2.4, 0.15); g.translate(0, 1.2, 0); return g; });
      batch.add(post, std(0x666666), M(sign.position.x, sign.position.y - 2.3 - 0.9, sign.position.z));
    }
  }
}

// ======================= 高速平原中心建筑：中央监狱 & 路口地标 =======================
function makeLandmarkSign(label, w, h, bg, fg = '#ffffff') {
  const tex = TX.textTexture(label, {
    w: 512,
    h: 128,
    bg,
    fg,
    font: '900 76px "PingFang SC","Microsoft YaHei",sans-serif',
  });
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
  );
}

function buildCentralPrison(parent, groundAt, updaters, cx = 75, cz = 85) {
  const baseY = groundAt(cx, cz);
  const grp = new THREE.Group();
  grp.position.set(cx, baseY, cz);

  const concrete = std(0x7d838e, { roughness: 0.92 });
  const wallMat = std(0x9ca3af, { roughness: 0.85 });
  const darkConcrete = std(0x4b515c, { roughness: 0.88 });
  const steelMat = std(0x282d36, { roughness: 0.45, metalness: 0.72 });
  const guardHouseMat = std(0xd8dde6, { roughness: 0.65 });
  const guardRoofMat = std(0xb71c1c, { roughness: 0.55 });
  const courtMat = std(0xc86432, { roughness: 0.85 });
  const lineMat = std(0xfafafa, { roughness: 0.6 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c0,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // 压入起伏地面的巨型水泥台基与院坪（四周延伸深入地底防悬空）
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(108, 9.0, 92), concrete);
  plinth.position.y = -3.9;
  plinth.receiveShadow = true;
  grp.add(plinth);

  const W = 100;
  const D = 84;
  const hw = W / 2;
  const hd = D / 2;
  const wallH = 8.4;

  // 外围高墙（南、东、西三面整墙，北侧留大门）
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(W, wallH, 2.2), wallMat);
  southWall.position.set(0, 0.6 + wallH / 2, hd);
  grp.add(southWall);

  for (const sx of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(2.2, wallH, D), wallMat);
    sideWall.position.set(sx * hw, 0.6 + wallH / 2, 0);
    grp.add(sideWall);
    const northHalf = new THREE.Mesh(new THREE.BoxGeometry((W - 18) / 2, wallH, 2.2), wallMat);
    northHalf.position.set(sx * (hw - (W - 18) / 4), 0.6 + wallH / 2, -hd);
    grp.add(northHalf);
  }

  // 墙头一圈铁丝网护柱与横栏
  for (const sx of [-1, 1]) {
    const wireBarS = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, D), steelMat);
    wireBarS.position.set(sx * hw, 0.6 + wallH + 1.4, 0);
    grp.add(wireBarS);
  }
  for (const sz of [-hd, hd]) {
    const wireBarFB = new THREE.Mesh(new THREE.BoxGeometry(W, 0.25, 2.6), steelMat);
    wireBarFB.position.set(0, 0.6 + wallH + 1.4, sz);
    grp.add(wireBarFB);
  }

  // 北向铁门门楼与大牌子
  for (const sx of [-1, 1]) {
    const gatePillar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 12.2, 3.6), darkConcrete);
    gatePillar.position.set(sx * 9.5, 0.6 + 6.1, -hd);
    grp.add(gatePillar);
  }
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(22.5, 3.6, 3.8), darkConcrete);
  gateLintel.position.set(0, 0.6 + 10.6, -hd);
  grp.add(gateLintel);

  for (let bx = -7.2; bx <= 7.2; bx += 1.6) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8.6, 6), steelMat);
    bar.position.set(bx, 0.6 + 4.3, -hd);
    grp.add(bar);
  }

  const frontSign = makeLandmarkSign('中央监狱', 18, 3.2, '#1f2937', '#fbbf24');
  frontSign.position.set(0, 0.6 + 11.2, -hd - 2.0);
  frontSign.rotation.y = Math.PI;
  grp.add(frontSign);

  const backRoofSign = makeLandmarkSign('中央监狱', 24, 4.6, '#1f2937', '#fbbf24');
  backRoofSign.position.set(0, 0.6 + 21.5, 16);
  grp.add(backRoofSign);

  // 两栋带竖条铁窗的多层监舍楼
  for (const bx of [-25, 25]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(28, 15.5, 18), wallMat);
    block.position.set(bx, 0.6 + 7.75, 14);
    grp.add(block);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(29.2, 1.4, 19.2), darkConcrete);
    roofTrim.position.set(bx, 0.6 + 16.0, 14);
    grp.add(roofTrim);
    // 铁窗凹框 + 铁栅栏
    for (const wz of [4.85, 23.15]) {
      for (let fl = 0; fl < 3; fl++) {
        for (let wx = -10; wx <= 10; wx += 5) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.25), steelMat);
          win.position.set(bx + wx, 0.6 + 3.4 + fl * 4.4, wz);
          grp.add(win);
        }
      }
    }
  }

  // 主办公控制楼与警告牌
  const adminBlock = new THREE.Mesh(new THREE.BoxGeometry(24, 18.5, 16), darkConcrete);
  adminBlock.position.set(0, 0.6 + 9.25, 18);
  grp.add(adminBlock);
  const warnSign = makeLandmarkSign('老实待着', 16, 3.6, '#991b1b', '#ffffff');
  warnSign.position.set(0, 0.6 + 14.5, 9.85);
  warnSign.rotation.y = Math.PI;
  grp.add(warnSign);

  // 放风篮球场与中心信号红灯高塔
  const court = new THREE.Mesh(new THREE.BoxGeometry(34, 0.2, 22), courtMat);
  court.position.set(0, 0.7, -14);
  grp.add(court);
  const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 21), lineMat);
  midLine.position.set(0, 0.71, -14);
  grp.add(midLine);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.85, 24, 8), steelMat);
  antennaMast.position.set(0, 0.6 + 18.5 + 12, 18);
  grp.add(antennaMast);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.5 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), beaconMat);
  beacon.position.set(0, 0.6 + 42.8, 18);
  grp.add(beacon);

  // 四角高耸瞭望塔 + 旋转探照灯
  const searchlights = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = sx * hw;
      const tz = sz * hd;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 20.5, 5.6), darkConcrete);
      shaft.position.set(tx, 0.6 + 10.25, tz);
      grp.add(shaft);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.6, 8.2), guardHouseMat);
      cabin.position.set(tx, 0.6 + 22.8, tz);
      grp.add(cabin);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.6, 4), guardRoofMat);
      roof.position.set(tx, 0.6 + 26.8, tz);
      roof.rotation.y = Math.PI / 4;
      grp.add(roof);

      const swivel = new THREE.Group();
      swivel.position.set(tx, 0.6 + 21.8, tz);
      const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), glow(0xfff5b0, 3));
      lampLens.position.set(0, 0, 4.2);
      swivel.add(lampLens);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(8.5, 42, 12, 1, true), beamMat);
      cone.position.set(0, -10.5, 22);
      cone.rotation.x = Math.PI * 0.34;
      swivel.add(cone);
      swivel.userData.phase = (sx + 2) * 1.3 + (sz + 2) * 0.9;
      grp.add(swivel);
      searchlights.push(swivel);
    }
  }

  // 门前巡逻警亭岗台
  const booth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 4.2), guardHouseMat);
  booth.position.set(16, 0.6 + 1.8, -hd - 4.5);
  grp.add(booth);

  grp.traverse((o) => {
    if (o.isMesh && o.material !== beamMat) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  parent.add(grp);

  updaters.push((dt, t) => {
    beaconMat.emissiveIntensity = Math.sin(t * 4.5) > 0 ? 3.2 : 0.25;
    for (const sw of searchlights) {
      sw.rotation.y = Math.sin(t * 0.65 + sw.userData.phase) * 1.45 + sw.userData.phase;
    }
  });
}

// 路口关键地标建筑（含卡车雕像）
function buildTruckStatue() {
  const grp = new THREE.Group();
  const plinth = std(0x6b7280, { roughness: 0.85 });
  const trimStone = std(0x9ca3af, { roughness: 0.78 });
  const bronze = std(0xd99b26, { roughness: 0.26, metalness: 0.78 });
  const truckBlue = std(0x1e4e8c, { roughness: 0.32, metalness: 0.55 });
  const chrome = std(0xe5e7eb, { roughness: 0.18, metalness: 0.9 });
  const rubber = std(0x1f242c, { roughness: 0.88 });
  const glass = std(0x7dd3fc, { roughness: 0.12, metalness: 0.7 });

  // 深埋底座 + 三层纪念台基
  const sub = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 34), plinth);
  sub.position.y = -2.25;
  grp.add(sub);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(14.5, 2.2, 31), trimStone);
  step1.position.y = 2.1;
  grp.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.0, 27), plinth);
  step2.position.y = 4.2;
  grp.add(step2);

  // 雕像主体（微仰角冲锋姿态，车头朝 +Z 路口）
  const rig = new THREE.Group();
  rig.position.set(0, 5.2, 0);
  rig.rotation.x = -0.06;

  // 底盘大梁 + 6只巨型雕像轮胎
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 21), chrome);
  chassis.position.set(0, 2.2, -0.5);
  rig.add(chassis);
  for (const tz of [6.5, -3.5, -7.8]) {
    for (const sx of [-1, 1]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.4, 16), rubber);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(sx * 3.1, 2.1, tz);
      rig.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.5, 12), chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(sx * 3.1, 2.1, tz);
      rig.add(hub);
    }
  }

  // 平头霸气大车头 + 大鼻翼发动机舱 + 前格栅
  const hood = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.0, 4.8), bronze);
  hood.position.set(0, 4.8, 7.6);
  rig.add(hood);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.0, 0.5), chrome);
  grille.position.set(0, 4.6, 10.1);
  rig.add(grille);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.2, 1.1), chrome);
  bumper.position.set(0, 2.4, 10.2);
  rig.add(bumper);
  for (const sx of [-2.4, 2.4]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.4), glow(0xffe082, 2.6));
    hl.position.set(sx, 3.9, 10.1);
    rig.add(hl);
  }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(6.5, 6.2, 4.6), bronze);
  cab.position.set(0, 6.2, 3.4);
  rig.add(cab);
  const wind = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.4), glass);
  wind.position.set(0, 7.3, 5.75);
  rig.add(wind);

  // 双侧直立大排气管 + 车顶警闪黄灯
  for (const sx of [-3.4, 3.4]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 6.8, 10), chrome);
    pipe.position.set(sx, 7.4, 1.4);
    rig.add(pipe);
  }
  const cabBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.6, 0.9), glow(0xff9800, 2.2));
  cabBar.position.set(0, 9.6, 3.8);
  rig.add(cabBar);

  // 厚实长货箱
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.8, 13.0), truckBlue);
  cargo.position.set(0, 6.6, -5.8);
  rig.add(cargo);
  const cargoRib = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, 13.4), bronze);
  cargoRib.position.set(0, 10.1, -5.8);
  rig.add(cargoRib);
  grp.add(rig);

  // 台基前后左右大牌匾
  const frontPlaque = makeLandmarkSign('大卡车雕像', 11.5, 2.6, '#1f2937', '#fbbf24');
  frontPlaque.position.set(0, 3.3, 13.7);
  grp.add(frontPlaque);
  for (const sx of [-1, 1]) {
    const sideSign = makeLandmarkSign('超级近道口', 13, 2.8, '#0f5132', '#ffffff');
    sideSign.position.set(sx * 6.25, 3.4, 0);
    sideSign.rotation.y = sx * Math.PI / 2;
    grp.add(sideSign);
  }
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildTireMonument() {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9.0, 6.0, 8), std(0x6c757d));
  base.position.y = -0.5;
  grp.add(base);
  const tire = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.75, 14, 24), std(0x1e222a, { roughness: 0.88 }));
  tire.position.set(0, 7.6, 0);
  tire.rotation.z = 0.22;
  grp.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.6, 14), std(0xf59e0b, { metalness: 0.75, roughness: 0.25 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 7.6, 0);
  grp.add(rim);
  const sign = makeLandmarkSign('甩尾窄近道', 10.5, 2.5, '#7c2d12', '#fde047');
  sign.position.set(0, 2.4, 7.2);
  grp.add(sign);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildControlTower(updaters) {
  const grp = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(14, 6.0, 14), std(0x7c8490));
  plinth.position.y = -1.8;
  grp.add(plinth);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 22, 8), std(0xe5e7eb, { roughness: 0.55 }));
  shaft.position.y = 11.5;
  grp.add(shaft);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 4.2, 3.5, 8), std(0xea580c));
  collar.position.y = 22.8;
  grp.add(collar);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.2, 4.4, 8), std(0x38bdf8, { roughness: 0.12, metalness: 0.72 }));
  cab.position.y = 26.4;
  grp.add(cab);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(7.6, 2.8, 8), std(0x334155));
  cap.position.y = 30.0;
  grp.add(cap);
  const radar = new THREE.Group();
  radar.position.set(0, 32.2, 0);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.0, 0.5), std(0xf8fafc));
  radar.add(dish);
  grp.add(radar);
  const sign = makeLandmarkSign('东岔口高塔', 11, 2.6, '#1e3a8a', '#ffffff');
  sign.position.set(0, 23.0, 6.5);
  grp.add(sign);
  updaters.push((dt, t) => { radar.rotation.y = t * 1.8; });
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildServiceArea() {
  const grp = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(34, 6.0, 22), std(0x6b7280));
  pad.position.y = -2.2;
  grp.add(pad);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(24, 7.6, 12), std(0xf1f5f9));
  hall.position.set(0, 4.6, -2.5);
  grp.add(hall);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(28, 1.4, 9), std(0x0f766e, { metalness: 0.3 }));
  awning.position.set(0, 8.6, 5.0);
  grp.add(awning);
  for (const sx of [-11, -3.6, 3.6, 11]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.8, 8), std(0xe2e8f0));
    p.position.set(sx, 4.6, 8.2);
    grp.add(p);
  }
  const sign = makeLandmarkSign('高速服务区', 18, 3.4, '#0f766e', '#fde047');
  sign.position.set(0, 10.6, 9.2);
  grp.add(sign);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildCargoDepot() {
  const grp = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(30, 6.0, 22), std(0x525866));
  pad.position.y = -2.2;
  grp.add(pad);
  const shed = new THREE.Mesh(new THREE.BoxGeometry(20, 8.5, 11), std(0x334155));
  shed.position.set(-2, 5.0, -3.5);
  grp.add(shed);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 1.2, 12.6), std(0xb91c1c));
  roof.position.set(-2, 9.8, -3.5);
  grp.add(roof);
  const cols = [0xdc2626, 0x2563eb, 0xeab308];
  for (let i = 0; i < 3; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.0, 3.0), std(cols[i]));
    box.position.set(-7 + i * 7.2, 2.3, 5.5);
    grp.add(box);
  }
  const sign = makeLandmarkSign('西口大货站', 16, 3.2, '#7f1d1d', '#ffffff');
  sign.position.set(-2, 11.4, 3.0);
  grp.add(sign);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildPoliceHQ(updaters) {
  const grp = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 6.0, 20), std(0x64748b));
  pad.position.y = -2.2;
  grp.add(pad);
  const body = new THREE.Mesh(new THREE.BoxGeometry(22, 9.0, 12), std(0xf8fafc));
  body.position.set(0, 5.2, -1);
  grp.add(body);
  const band = new THREE.Mesh(new THREE.BoxGeometry(22.4, 2.0, 12.4), std(0x1e3a8a));
  band.position.set(0, 8.8, -1);
  grp.add(band);
  const redDome = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.0 });
  const blueDome = new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 2.0 });
  const lR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 1.8), redDome);
  lR.position.set(-2.0, 10.6, 2.8);
  const lB = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 1.8), blueDome);
  lB.position.set(2.0, 10.6, 2.8);
  grp.add(lR, lB);
  const sign = makeLandmarkSign('交警大院', 15, 3.0, '#1e3a8a', '#ffffff');
  sign.position.set(0, 12.4, 5.3);
  grp.add(sign);
  updaters.push((dt, t) => {
    const fl = Math.sin(t * 7.0) > 0;
    redDome.emissiveIntensity = fl ? 3.2 : 0.2;
    blueDome.emissiveIntensity = fl ? 0.2 : 3.2;
  });
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

function buildHighwayLandmarks(parent, track, groundAt, updaters) {
  const sites = [
    { x: 145, z: 345, build: () => buildTruckStatue() },
    { x: -6, z: 561, build: () => buildTireMonument() },
    { x: 429, z: -151, build: () => buildControlTower(updaters) },
    { x: 595, z: 290, build: () => buildServiceArea() },
    { x: -674, z: 286, build: () => buildCargoDepot() },
    { x: -65, z: -455, build: () => buildPoliceHQ(updaters) },
  ];
  for (const s of sites) {
    const near = track.nearest(s.x, s.z, 220);
    const src = near ? (near.branch || track) : null;
    const rotY = near && src ? Math.atan2(src.px[near.i] - s.x, src.pz[near.i] - s.z) : 0;
    const mesh = s.build();
    mesh.position.set(s.x, groundAt(s.x, s.z), s.z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
  }
}

// ======================= 高速平原 =======================
function highwayProps(ctx) {
  const { track, batch, rnd, groundAt, parent, updaters } = ctx;
  const hw = track.halfW;
  const B = track.bounds;

  // 中心大型监狱与各个主要岔路口/转折点地标建筑
  buildCentralPrison(parent, groundAt, updaters, 75, 85);
  buildHighwayLandmarks(parent, track, groundAt, updaters);

  const reserved = [
    [75, 85, 74],
    [145, 345, 28],
    [-6, 561, 20],
    [429, -151, 22],
    [595, 290, 26],
    [-674, 286, 26],
    [-65, -455, 24],
  ];
  const inReserved = (x, z, pad = 6) => {
    for (const [rx, rz, rr] of reserved) {
      if (Math.hypot(x - rx, z - rz) < rr + pad) return true;
    }
    return false;
  };

  // 平原与山体缓坡成片多树种防风林（松树/樱花/银杏/柏树/阔叶）
  for (let i = 0; i < 1850; i++) {
    const x = B.minX - 440 + rnd() * (B.maxX - B.minX + 880);
    const z = B.minZ - 440 + rnd() * (B.maxZ - B.minZ + 880);
    if (inReserved(x, z, 6) || !isFree(track, x, z, 11)) continue;
    const ms = track.mountainSurfaceAt ? track.mountainSurfaceAt(x, z) : null;
    if (ms && Math.hypot(ms.gx, ms.gz) > 0.65) continue;
    const y = ms ? ms.y : groundAt(x, z);
    const kind = pickTreeKind(x, z, !!(ms && ms.isMountain), rnd);
    addTree(batch, x, y, z, 0.85 + rnd() * 0.95, rnd() * 6, kind, rnd);
  }
  alongTrack(track, 22, (s) => {
    if (track.bridge[s.i] || track.inTunnel(s.d)) return;
    for (const side of [-1, 1]) {
      if (track.isMainWallOpenAt?.(s.i, side)) continue;
      const lat = side * (hw + 9 + rnd() * 6);
      const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
      if (inReserved(x, z, 4) || !isFree(track, x, z, 6) || rnd() >= 0.78) continue;
      const ms = track.mountainSurfaceAt ? track.mountainSurfaceAt(x, z) : null;
      if (ms && ms.isMountain) continue;
      const kind = pickTreeKind(x, z, false, rnd);
      addTree(batch, x, groundAt(x, z), z, 0.92 + rnd() * 0.45, rnd() * 6, kind, rnd);
    }
  }, 12);

  // 高速跨路龙门架指示牌
  const gantryLabels = ['高速平原', '小心隧道', '当心高铁', '别撞动物'];
  const pillarG = geo('hwGantryP', () => { const g = new THREE.BoxGeometry(0.9, 11, 0.9); g.translate(0, 5.5, 0); return g; });
  const beamG = geo('hwGantryB', () => new THREE.BoxGeometry(hw * 2 + 4, 0.9, 0.9));
  let gi = 0;
  alongTrack(track, 560, (s) => {
    if (track.inTunnel(s.d, 20) || track.bridge[s.i]) return;
    if (track.isMainWallOpenAt?.(s.i, -1) || track.isMainWallOpenAt?.(s.i, 1)) return;
    const xL = s.x - s.rx * (hw + 1.5), zL = s.z - s.rz * (hw + 1.5);
    const xR = s.x + s.rx * (hw + 1.5), zR = s.z + s.rz * (hw + 1.5);
    batch.add(pillarG, std(0xb8c0cc, { metalness: 0.45 }), M(xL, s.y, zL, s.hd));
    batch.add(pillarG, std(0xb8c0cc, { metalness: 0.45 }), M(xR, s.y, zR, s.hd));
    batch.add(beamG, std(0xb8c0cc, { metalness: 0.45 }), M(s.x, s.y + 10.6, s.z, s.hd));
    const lbl = gantryLabels[gi++ % gantryLabels.length];
    const signTex = TX.textTexture(lbl, { w: 512, h: 128, bg: '#155e29', fg: '#ffffff', font: 'bold 74px "PingFang SC","Microsoft YaHei",sans-serif' });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3.2),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    );
    sign.position.set(s.x, s.y + 10.4, s.z);
    sign.rotation.y = s.hd;
    parent.add(sign);
  }, 240);

  commonTrackside(ctx, {
    lamps: true,
    lampStep: 58,
    chevrons: true,
    chevronBg: '#ff8a00',
    chevronFg: '#ffffff',
    billboards: [
      TX.billboardTexture('高速平原', '连续急弯手别抖', '#1b5e20', '#43a047'),
      TX.billboardTexture('小心动物', '按捣乱能踢上天', '#e65100', '#ffa726'),
      TX.billboardTexture('三条高铁', '听见响铃快让行', '#1565c0', '#29b6f6'),
    ],
    bbStep: 250,
  });

  addGrandstand(parent, batch, track.sample(track.length - 50, {}), 1, 70, hw, groundAt, 0x1b5e20, track, updaters);
  addGrandstand(parent, batch, track.sample(55, {}), 1, 65, hw, groundAt, 0xe65100, track, updaters);

  const blimp = buildBlimp('高速狂飙');
  parent.add(blimp);
  const balloons = [];
  const pal = [['#ff7043', '#fff176'], ['#29b6f6', '#ffffff'], ['#66bb6a', '#ffd54f']];
  for (let k = 0; k < 6; k++) {
    const b = buildHotAirBalloon(...pal[k % pal.length]);
    const s = track.sample((k / 6) * track.length + 50, {});
    const side = k % 2 ? 1 : -1;
    b.position.set(s.x + s.rx * side * (hw + 55 + rnd() * 45), s.y + 52 + rnd() * 32, s.z + s.rz * side * (hw + 55 + rnd() * 45));
    b.userData.by = b.position.y;
    b.userData.p = rnd() * 6;
    parent.add(b);
    balloons.push(b);
  }
  updaters.push((dt, t) => {
    const a = t * 0.08;
    blimp.position.set(B.cx + Math.cos(a) * 320, 125 + Math.sin(t * 0.5) * 4, B.cz + Math.sin(a) * 260);
    blimp.rotation.y = -a + Math.PI / 2;
    for (const b of balloons) b.position.y = b.userData.by + Math.sin(t * 0.55 + b.userData.p) * 3;
  });

  return buildStartGate(parent, track, { pillar: 0xf0f4f8, beam: 0x1b5e20, text: '出发 · 高速平原', bannerBg: '#1b5e20', band: 0xff8a00, h: 12.5, metal: 0.35 });
}

// ======================= 火山加油站 =======================
function volcanoProps(ctx) {
  const { track, batch, rnd, groundAt, parent, updaters } = ctx;
  const B = track.bounds;

  // 左下角高耸巨型火山山体（中心 (-380, 240)，底座半径 520m，火山口沿高 216m，西南绝壁山尖 268m，东北飞跃缺口 144m）
  {
    const vx = -380, vz = 240;
    const calderaGrp = new THREE.Group();
    calderaGrp.position.set(vx, 0, vz);

    // 1. 实心高耸三维火山锥体网格（高密度极坐标雕塑 + 仅紧贴洞口净空开孔 + 双面实心岩壁，绝不出现断层空洞）
    const R_SEG = 72;
    const A_SEG = 128;
    const R_MIN = 30;
    const R_MAX = 435;
    const posArr = new Float32Array((R_SEG + 1) * (A_SEG + 1) * 3);
    const colArr = new Float32Array((R_SEG + 1) * (A_SEG + 1) * 3);
    const idxArr = [];

    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    // 玻璃钢隧道区间（与 maps.js 严格一致）
    const tunP0 = { x: -192, z: 521.6 };
    const tunP1 = { x: -570.4, z: 49.6 };
    const L_TR = track.length || 1;
    const dTun0 = track.dAt(tunP0.x, tunP0.z);
    const dTun1 = track.dAt(tunP1.x, tunP1.z);
    const tunSpan = ((dTun1 - dTun0) % L_TR + L_TR) % L_TR;
    const tunCorePts = [];
    {
      const coreSteps = Math.max(36, Math.ceil(tunSpan / 10));
      for (let k = 0; k <= coreSteps; k++) {
        const s = track.sample((dTun0 + (k / coreSteps) * tunSpan) % L_TR, {});
        tunCorePts.push({ x: s.x, y: s.y, z: s.z });
      }
    }
    const distToTunnelCore2D = (wx, wz) => {
      let best2 = 1e9;
      for (let k = 0; k < tunCorePts.length; k++) {
        const dx = wx - tunCorePts[k].x;
        const dz = wz - tunCorePts[k].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best2) best2 = d2;
      }
      return Math.sqrt(best2);
    };
    const isInsideTunnelIdx = (ti, pad = 6) => {
      const d = (ti * track.ds) % L_TR;
      const rel = ((d - dTun0) % L_TR + L_TR) % L_TR;
      return rel >= pad && rel <= tunSpan - pad;
    };

    const evalConeY = (wx, wz, r, ang) => {
      // 东北飞跃缺口方向（从山顶悬崖 (-460,320) 经 (-380,240) 飞向 (-200,60) -> ang ≈ -Math.PI/4）
      let dNotch = ang - (-Math.PI * 0.25);
      while (dNotch > Math.PI) dNotch -= Math.PI * 2;
      while (dNotch < -Math.PI) dNotch += Math.PI * 2;
      const notchW = Math.exp(-(dNotch * dNotch) / (2 * 0.26 * 0.26));

      // 西南高耸山顶岩峰（支撑 y=260 山顶悬崖起跳台，ang ≈ 2.35 rad）
      let dPeak = ang - 2.35;
      while (dPeak > Math.PI) dPeak -= Math.PI * 2;
      while (dPeak < -Math.PI) dPeak += Math.PI * 2;
      const peakW = Math.exp(-(dPeak * dPeak) / (2 * 0.38 * 0.38));

      // 锯齿岩脊起伏
      const ridge =
        Math.sin(ang * 7 + r * 0.012) * 11.5 +
        Math.cos(ang * 13 - r * 0.018) * 6.8 +
        Math.sin(ang * 21 + r * 0.008) * 3.5;

      const rimR = 92 + Math.sin(ang * 5) * 7.5;
      const rimH = 202 + peakW * 42 - notchW * 68 + Math.sin(ang * 9) * 7;

      let y;
      if (r < rimR) {
        const tIn = smooth01(56, rimR, r);
        y = 148 + (rimH - 148) * Math.pow(tIn, 1.35) + ridge * 0.32 * tIn;
      } else {
        const u = Math.max(0, Math.min(1, (r - rimR) / (R_MAX - rimR)));
        const profile = Math.pow(1 - u, 1.38);
        y = -8 + (rimH + 8) * profile + ridge * Math.sin(u * Math.PI) * 1.05;
      }

      if (notchW > 0.15 && r > rimR * 0.9 && r < 370) {
        const chute = notchW * smooth01(rimR * 0.9, 138, r) * (1 - smooth01(275, 370, r));
        y -= chute * 62;
      }

      // 仅对洞外明路、盘山坡道与所有岔路平滑放坡让路；埋在山体内部的玻璃钢隧道段保留上方完整山坡，绝不把山壁削出悬空大洞！
      let minCapY = 1e9;
      const mainHalfW = track.halfW || 14;
      track.forEachNear(wx, wz, 42, (ti) => {
        if (track.jumpGap?.[ti]) return;
        if (isInsideTunnelIdx(ti, 4)) return;
        const ry = track.py[ti];
        const dx = wx - track.px[ti];
        const dz = wz - track.pz[ti];
        const d2 = dx * dx + dz * dz;
        if (d2 < 42 * 42) {
          const distR = Math.sqrt(d2);
          const capY = ry - 2.4 + Math.max(0, distR - (mainHalfW + 3.2)) * 0.85;
          if (capY < minCapY) minCapY = capY;
        }
      });
      if (Array.isArray(track.branches)) {
        for (const br of track.branches) {
          const brHalfW = br.halfW || 9;
          br.forEachNear(wx, wz, 38, (bi) => {
            const ry = br.py[bi];
            const dx = wx - br.px[bi];
            const dz = wz - br.pz[bi];
            const d2 = dx * dx + dz * dz;
            if (d2 < 38 * 38) {
              const distR = Math.sqrt(d2);
              const capY = ry - 2.4 + Math.max(0, distR - (brHalfW + 3.2)) * 0.85;
              if (capY < minCapY) minCapY = capY;
            }
          });
        }
      }
      if (y > minCapY) y = minCapY;

      return y;
    };

    const gridW = A_SEG + 1;
    const coneHeights = new Float32Array((R_SEG + 1) * gridW);
    const quadCulled = new Uint8Array(R_SEG * A_SEG);
    const tmpCol = new THREE.Color();
    for (let ri = 0; ri <= R_SEG; ri++) {
      const tR = ri / R_SEG;
      const r = R_MIN + (R_MAX - R_MIN) * Math.pow(tR, 1.08);
      for (let ai = 0; ai <= A_SEG; ai++) {
        const ang = (ai / A_SEG) * Math.PI * 2;
        const lx = Math.cos(ang) * r;
        const lz = Math.sin(ang) * r;
        const wx = vx + lx;
        const wz = vz + lz;
        const y = evalConeY(wx, wz, r, ang);

        const vi = ri * gridW + ai;
        coneHeights[vi] = y;
        posArr[vi * 3] = lx;
        posArr[vi * 3 + 1] = y;
        posArr[vi * 3 + 2] = lz;

        const vein = Math.pow(Math.max(0, Math.sin(ang * 5 + 0.6) * Math.cos(r * 0.015)), 6);
        if (r < 86) {
          const hot = 1 - smooth01(50, 86, r);
          tmpCol.setRGB(0.24 + hot * 0.72, 0.10 + hot * 0.24, 0.08 + hot * 0.04);
        } else if (vein > 0.42 && r < 340 && y > 20) {
          tmpCol.setRGB(0.95, 0.36, 0.09);
        } else {
          const h01 = Math.max(0, Math.min(1, y / 230));
          const texVar = 0.88 + 0.24 * Math.sin(wx * 0.045 + wz * 0.038);
          tmpCol.setRGB(
            (0.22 + h01 * 0.14) * texVar,
            (0.15 + h01 * 0.06) * texVar,
            (0.14 + h01 * 0.04) * texVar
          );
        }
        colArr[vi * 3] = tmpCol.r;
        colArr[vi * 3 + 1] = tmpCol.g;
        colArr[vi * 3 + 2] = tmpCol.b;
      }
    }

    // 紧贴实际通车洞口净空剔除山体三角面（绝不再乱砍上方高空山面！只删真正戳进路面的面片）
    const roadClearR = (track.halfW || 14) + 1.8;
    const roadClearR2 = roadClearR * roadClearR;

    const closestOnTriXZ = (px, pz, x0, y0, z0, x1, y1, z1, x2, y2, z2) => {
      const v0x = x1 - x0, v0z = z1 - z0;
      const v1x = x2 - x0, v1z = z2 - z0;
      const v2x = px - x0, v2z = pz - z0;
      const d00 = v0x * v0x + v0z * v0z;
      const d01 = v0x * v1x + v0z * v1z;
      const d11 = v1x * v1x + v1z * v1z;
      const d20 = v2x * v0x + v2z * v0z;
      const d21 = v2x * v1x + v2z * v1z;
      const denom = d00 * d11 - d01 * d01;
      if (Math.abs(denom) > 1e-6) {
        const v = (d11 * d20 - d01 * d21) / denom;
        const w = (d00 * d21 - d01 * d20) / denom;
        const u = 1 - v - w;
        if (u >= 0 && v >= 0 && w >= 0) {
          return { d2: 0, y: u * y0 + v * y1 + w * y2 };
        }
      }
      let bestD2 = 1e18;
      let bestY = y0;
      const edges = [
        [x0, y0, z0, x1, y1, z1],
        [x1, y1, z1, x2, y2, z2],
        [x2, y2, z2, x0, y0, z0],
      ];
      for (let e = 0; e < 3; e++) {
        const ax = edges[e][0], ay = edges[e][1], az = edges[e][2];
        const bx = edges[e][3], by = edges[e][4], bz = edges[e][5];
        const ex = bx - ax, ez = bz - az;
        const len2 = ex * ex + ez * ez;
        let t = len2 > 1e-6 ? ((px - ax) * ex + (pz - az) * ez) / len2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = (ax + ex * t) - px;
        const dz = (az + ez * t) - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestY = ay + (by - ay) * t;
        }
      }
      return { d2: bestD2, y: bestY };
    };

    const blocksTunnel = (i0, i1, i2) => {
      const y0 = posArr[i0 * 3 + 1], y1 = posArr[i1 * 3 + 1], y2 = posArr[i2 * 3 + 1];
      const minY = Math.min(y0, y1, y2);
      const maxY = Math.max(y0, y1, y2);
      const x0 = vx + posArr[i0 * 3], z0 = vz + posArr[i0 * 3 + 2];
      const x1 = vx + posArr[i1 * 3], z1 = vz + posArr[i1 * 3 + 2];
      const x2 = vx + posArr[i2 * 3], z2 = vz + posArr[i2 * 3 + 2];
      const cx = (x0 + x1 + x2) / 3, cz = (z0 + z1 + z2) / 3;

      const triR = Math.max(
        Math.hypot(x0 - cx, z0 - cz),
        Math.hypot(x1 - cx, z1 - cz),
        Math.hypot(x2 - cx, z2 - cz)
      );
      let blocked = false;
      track.forEachNear(cx, cz, triR + roadClearR + 2, (ti) => {
        if (blocked || track.jumpGap?.[ti]) return;
        const ry = track.py[ti];
        const inTun = isInsideTunnelIdx(ti, 0);
        const topClear = inTun ? 14.5 : 16.5;
        if (maxY < ry - 0.6 || minY > ry + topClear) return;
        const rx = track.px[ti];
        const rz = track.pz[ti];
        const res = closestOnTriXZ(rx, rz, x0, y0, z0, x1, y1, z1, x2, y2, z2);
        if (res.d2 <= roadClearR2) {
          if ((res.y >= ry - 0.6 && res.y <= ry + topClear) || (minY <= ry + topClear - 1.0 && maxY >= ry + 0.4 && res.d2 <= (roadClearR - 1.2) * (roadClearR - 1.2))) {
            blocked = true;
          }
        }
      });
      if (!blocked && Array.isArray(track.branches)) {
        for (const br of track.branches) {
          if (blocked) break;
          const brClearR = (br.halfW || 9) + 2.2;
          const brClearR2 = brClearR * brClearR;
          br.forEachNear(cx, cz, triR + brClearR + 2, (bi) => {
            if (blocked) return;
            const ry = br.py[bi];
            const topClear = 16.5;
            if (maxY < ry - 0.6 || minY > ry + topClear) return;
            const res = closestOnTriXZ(br.px[bi], br.pz[bi], x0, y0, z0, x1, y1, z1, x2, y2, z2);
            if (res.d2 <= brClearR2) {
              if ((res.y >= ry - 0.6 && res.y <= ry + topClear) || (minY <= ry + topClear - 1.0 && maxY >= ry + 0.4 && res.d2 <= (brClearR - 1.2) * (brClearR - 1.2))) {
                blocked = true;
              }
            }
          });
        }
      }
      return blocked;
    };

    for (let ri = 0; ri < R_SEG; ri++) {
      for (let ai = 0; ai < A_SEG; ai++) {
        const a = ri * gridW + ai;
        const b = a + gridW;
        const c = a + 1;
        const d = b + 1;
        const b1 = blocksTunnel(a, c, b);
        const b2 = blocksTunnel(c, d, b);
        if (b1 && b2) {
          quadCulled[ri * A_SEG + ai] = 1;
          continue;
        }
        if (!b1) idxArr.push(a, c, b);
        if (!b2) idxArr.push(c, d, b);
      }
    }

    // 挂载实体山体表面查询函数（车辆掉崖时真实碰撞山坡弹跳滚落，绝不穿模钻进山肚子里）
    const sampleConeHeight = (wx, wz) => {
      const dx = wx - vx;
      const dz = wz - vz;
      const r = Math.hypot(dx, dz);
      if (r < R_MIN || r > R_MAX) return null;
      const tR = Math.pow(Math.max(0, Math.min(1, (r - R_MIN) / (R_MAX - R_MIN))), 1 / 1.08);
      const fR = tR * R_SEG;
      const r0 = Math.min(R_SEG - 1, Math.floor(fR));
      const fr = fR - r0;
      let ang = Math.atan2(dz, dx);
      if (ang < 0) ang += Math.PI * 2;
      const fA = (ang / (Math.PI * 2)) * A_SEG;
      const a0 = Math.min(A_SEG - 1, Math.floor(fA));
      const fa = fA - a0;
      if (quadCulled[r0 * A_SEG + a0]) return null;
      const h00 = coneHeights[r0 * gridW + a0];
      const h10 = coneHeights[(r0 + 1) * gridW + a0];
      const h01 = coneHeights[r0 * gridW + (a0 + 1)];
      const h11 = coneHeights[(r0 + 1) * gridW + (a0 + 1)];
      const h0 = h00 + (h10 - h00) * fr;
      const h1 = h01 + (h11 - h01) * fr;
      return h0 + (h1 - h0) * fa;
    };

    track.volcanoSurfaceAt = (wx, wz, carY = 999) => {
      const dx = wx - vx;
      const dz = wz - vz;
      const r = Math.hypot(dx, dz);
      if (r < 92) return null;
      if (r > R_MAX) return null;
      if (carY < 26 && distToTunnelCore2D(wx, wz) < 22) return null;
      const h = sampleConeHeight(wx, wz);
      if (h === null) return null;
      const eps = 3.5;
      const hx = sampleConeHeight(wx + eps, wz) ?? h;
      const hz = sampleConeHeight(wx, wz + eps) ?? h;
      let nx = -(hx - h) / eps;
      let ny = 1.0;
      let nz = -(hz - h) / eps;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
      return { y: h, nx, ny, nz };
    };

    const coneGeo = new THREE.BufferGeometry();
    coneGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    coneGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    coneGeo.setIndex(idxArr);
    coneGeo.computeVertexNormals();
    const coneMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.receiveShadow = true;
    calderaGrp.add(coneMesh);

    // 1b. 山顶内部底盖（封死火山口底部背面，绝不从任何角度看到悬空空壳）
    const innerSeal = new THREE.Mesh(
      new THREE.CylinderGeometry(102, 138, 22, 16),
      flat(0x211614)
    );
    innerSeal.position.set(0, 140, 0);
    calderaGrp.add(innerSeal);

    // 1c. 隧道入口与出口自然火山岩山洞门套 + 护坡翼墙（严丝合缝包裹玻璃钢拱门并顺坡融入山体）
    const portalRockMat = new THREE.MeshStandardMaterial({
      color: 0x3a2824,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const portalDarkMat = new THREE.MeshStandardMaterial({
      color: 0x261b18,
      roughness: 0.96,
      metalness: 0.03,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const buildNaturalPortal = (dPortal, intoSign) => {
      const sp = track.sample(dPortal, {});
      const pg = new THREE.Group();
      pg.position.set(sp.x, sp.y, sp.z);
      pg.rotation.y = sp.hd;

      const innerW = (track.halfW || 14) + 1.05; // 15.05m，紧贴钢拱门框外侧绝不挡路
      const innerH = 12.25;                      // 12.25m，紧贴玻璃穹顶外侧绝不挡路
      const wallH = track.wallH || 1.1;

      // 连续马蹄拱形火山岩山洞门套（从洞口外 -6m 一直顺坡爬升嵌入山体内部 +36m）
      const zRings = [-5, 0, 8, 18, 28, 38];
      const A_PTS = 18;
      const pVerts = [];
      const pIdx = [];
      for (let zi = 0; zi < zRings.length; zi++) {
        const zLocal = zRings[zi] * intoSign;
        const depthT = zi / (zRings.length - 1); // 0=洞口外沿 -> 1=山体深处
        // 外廓随深入山体逐步拔高变宽，自然咬合进火山斜坡
        const outW = 28.5 + depthT * 18.0;
        const outH = 22.5 + depthT * 26.0;
        for (let ai = 0; ai <= A_PTS; ai++) {
          const a = Math.PI * (ai / A_PTS);
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const jag = Math.sin(ai * 2.3 + zi * 1.7) * 1.45 + Math.cos(ai * 3.7 - zi * 1.1) * 0.95;

          // 内环紧贴拱门
          const ix = -ca * innerW;
          const iy = ai === 0 || ai === A_PTS ? -5.0 : (wallH + sa * (innerH - wallH));
          // 外环雕塑成粗犷火山岩壁并深埋地下
          const ox = -ca * (outW + jag * 1.2);
          const oy = ai === 0 || ai === A_PTS ? -8.5 : (wallH + sa * (outH + jag * 1.6));
          pVerts.push(ix, iy, zLocal, ox, oy, zLocal);
        }
      }
      const stride = (A_PTS + 1) * 2;
      // 1) 正面洞脸端面（封住入口正前方厚重岩壁）
      for (let ai = 0; ai < A_PTS; ai++) {
        const a0 = ai * 2;
        const a1 = (ai + 1) * 2;
        pIdx.push(a0, a0 + 1, a1, a1, a0 + 1, a1 + 1);
      }
      // 2) 外坡岩壳 & 内拱衬套沿纵深连成实心岩洞
      for (let zi = 0; zi < zRings.length - 1; zi++) {
        const r0 = zi * stride;
        const r1 = (zi + 1) * stride;
        for (let ai = 0; ai < A_PTS; ai++) {
          const i0 = r0 + ai * 2;
          const i1 = r0 + (ai + 1) * 2;
          const j0 = r1 + ai * 2;
          const j1 = r1 + (ai + 1) * 2;
          // 外岩坡表面
          pIdx.push(i0 + 1, j0 + 1, i1 + 1, i1 + 1, j0 + 1, j1 + 1);
          // 内拱洞口石壁
          pIdx.push(i0, i1, j0, i1, j1, j0);
        }
      }
      // 3) 洞深后端封口
      const lastOff = (zRings.length - 1) * stride;
      for (let ai = 0; ai < A_PTS; ai++) {
        const a0 = lastOff + ai * 2;
        const a1 = lastOff + (ai + 1) * 2;
        pIdx.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1);
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pVerts, 3));
      pGeo.setIndex(pIdx);
      pGeo.computeVertexNormals();
      pg.add(new THREE.Mesh(pGeo, portalRockMat));

      // 两侧护坡岩石堆与洞额巨岩块（把洞口与左右山脚衔接得乱石嶙峋自然）
      const boulderGeo = new THREE.DodecahedronGeometry(1.0, 0);
      for (const sideS of [-1, 1]) {
        for (let bi = 0; bi < 6; bi++) {
          const tB = bi / 5;
          const bx = sideS * (innerW + 5.5 + tB * 14.5 + (bi % 2) * 2.2);
          const bz = (-7 + bi * 5.2) * intoSign;
          const bh = 7.5 + (1 - tB * 0.45) * 9.5 + (bi % 3) * 2.4;
          const rock = new THREE.Mesh(boulderGeo, bi % 2 === 0 ? portalRockMat : portalDarkMat);
          rock.position.set(bx, bh * 0.36 - 1.2, bz);
          rock.scale.set(5.8 + (bi % 3) * 2.1, bh * 0.58, 6.2 + (bi % 2) * 2.5);
          rock.rotation.set(bi * 0.7, bi * 1.2, sideS * 0.25);
          pg.add(rock);
        }
      }
      // 洞额上方压顶巨岩（均高于 y=15m，绝不挡视线和车辆）
      for (let ti = -3; ti <= 3; ti++) {
        const frac = ti / 3;
        const bx = frac * 17.5;
        const by = innerH + 4.8 + (1 - frac * frac) * 4.5 + Math.abs(ti % 2) * 1.4;
        const bz = (2.5 + Math.abs(ti) * 2.8) * intoSign;
        const brow = new THREE.Mesh(boulderGeo, Math.abs(ti) % 2 === 0 ? portalDarkMat : portalRockMat);
        brow.position.set(bx, by, bz);
        brow.scale.set(6.8, 4.4, 7.2);
        brow.rotation.set(0.3 * ti, 0.8 * ti, 0.2);
        pg.add(brow);
      }

      parent.add(pg);
    };
    buildNaturalPortal(dTun0, 1);
    buildNaturalPortal(dTun1, -1);

    // 2. 山顶悬崖 170 米长直冲刺跑道与起跳台巨岩基座（托住起跳端与直道入口端，避开下方盘山二环绝不穿模）
    const cliffButtressMat = flat(0x281c1a);
    const cliffButtress = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 42, 118, 8),
      cliffButtressMat
    );
    cliffButtress.position.set(-444 - vx, 174, 304 - vz);
    calderaGrp.add(cliffButtress);
    const entryPier = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 26, 134, 8),
      cliffButtressMat
    );
    entryPier.position.set(-576 - vx, 160, 430 - vz);
    calderaGrp.add(entryPier);

    // 3. 火山口沸腾熔岩大锅（y = 162m，高悬在山腹中央，从山顶悬崖飞跃时正从它上方 78 米凌空掠过！）
    const magmaMat = new THREE.MeshBasicMaterial({ color: 0xff540c });
    const magmaPool = new THREE.Mesh(new THREE.CircleGeometry(80, 32), magmaMat);
    magmaPool.rotation.x = -Math.PI / 2;
    magmaPool.position.y = 162;
    calderaGrp.add(magmaPool);

    const magmaRing1 = new THREE.Mesh(
      new THREE.RingGeometry(20, 52, 28),
      new THREE.MeshBasicMaterial({ color: 0xffaa1f, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    magmaRing1.rotation.x = -Math.PI / 2;
    magmaRing1.position.y = 162.8;
    calderaGrp.add(magmaRing1);

    const magmaCore = new THREE.Mesh(
      new THREE.CircleGeometry(23, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe45e, transparent: true, opacity: 0.85 })
    );
    magmaCore.rotation.x = -Math.PI / 2;
    magmaCore.position.y = 163.2;
    calderaGrp.add(magmaCore);

    // 4. 火山口锯齿巨岩牙环（主动避开东北飞跃缺口 -45°，并收在火山口内缘绝不擦碰顶层弯道）
    const toothGeo = new THREE.ConeGeometry(15, 46, 6);
    const toothMat = flat(0x241816);
    for (let ti = 0; ti < 18; ti++) {
      const ang = (ti / 18) * Math.PI * 2;
      let dNotch = ang - (-Math.PI * 0.25);
      while (dNotch > Math.PI) dNotch -= Math.PI * 2;
      while (dNotch < -Math.PI) dNotch += Math.PI * 2;
      if (Math.abs(dNotch) < 0.55) continue;
      const tooth = new THREE.Mesh(toothGeo, toothMat);
      const rad = 80 + (ti % 3) * 5;
      tooth.position.set(Math.cos(ang) * rad, 194 + (ti % 3) * 9, Math.sin(ang) * rad);
      tooth.rotation.y = ang;
      tooth.scale.set(0.88 + (ti % 3) * 0.18, 0.82 + (ti % 4) * 0.2, 0.88);
      calderaGrp.add(tooth);
    }

    // 5. 冲天火山黑烟滚滚浓烟柱（直冲 y = 175 -> 430m，喷发时更加猛烈滚烫）
    const smokeMat = new THREE.MeshLambertMaterial({ color: 0x261d1b, transparent: true, opacity: 0.58 });
    const smokeGeo = new THREE.DodecahedronGeometry(24, 1);
    const puffs = [];
    for (let si = 0; si < 11; si++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      calderaGrp.add(puff);
      puffs.push({ mesh: puff, phase: si / 11, ox: (rnd() - 0.5) * 32, oz: (rnd() - 0.5) * 32 });
    }

    // 6. 顺着高耸火山坡奔流而下的发光岩浆河（避开山底隧道洞口角度，全部贴坡高于 y=40m）
    const lavaFallMat = new THREE.MeshBasicMaterial({ color: 0xff6214, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
    const fallAngles = [-1.95, 0.15, 1.85, 2.95];
    for (let fi = 0; fi < fallAngles.length; fi++) {
      const ang = fallAngles[fi];
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(15, 185, 1, 5), lavaFallMat);
      const rMid = 174;
      fg.position.set(Math.cos(ang) * rMid, 126, Math.sin(ang) * rMid);
      fg.rotation.y = -ang + Math.PI / 2;
      fg.rotation.x = -0.92;
      calderaGrp.add(fg);
    }

    parent.add(calderaGrp);

    updaters.push((dt, t) => {
      const erupting = !!track.volcanoEruption?.active;
      const pulse = 0.5 + 0.5 * Math.sin(t * (erupting ? 6.5 : 2.6));
      magmaRing1.scale.setScalar((erupting ? 1.05 : 0.9) + pulse * (erupting ? 0.24 : 0.16));
      magmaRing1.rotation.z = t * (erupting ? 0.52 : 0.16);
      magmaCore.scale.setScalar((erupting ? 1.05 : 0.88) + (1 - pulse) * 0.25);
      smokeMat.color.setHex(erupting ? 0x5c180c : 0x261d1b);
      for (const p of puffs) {
        const u = (t * (erupting ? 0.22 : 0.10) + p.phase) % 1;
        p.mesh.position.set(
          p.ox + Math.sin(t * 0.45 + p.phase * 6) * (erupting ? 26 : 18),
          174 + u * (erupting ? 310 : 250),
          p.oz + Math.cos(t * 0.38 + p.phase * 6) * (erupting ? 26 : 18)
        );
        p.mesh.scale.setScalar((erupting ? 1.1 : 0.85) + u * (erupting ? 3.2 : 2.4));
      }
      lavaFallMat.opacity = (erupting ? 0.88 : 0.76) + 0.18 * Math.sin(t * (erupting ? 9.0 : 4.5));
    });
  }

  // --- 外围平地大型工业建筑群、路边房舍、储油罐区、磕头机与管廊（彻底告别空旷平地） ---
  {
    const concreteMat = std(0x6e6a65, { roughness: 0.92, metalness: 0.04 });
    const darkConcreteMat = std(0x45413e, { roughness: 0.9, metalness: 0.06 });
    const steelMat = std(0x525a64, { roughness: 0.42, metalness: 0.72 });
    const darkSteelMat = std(0x2a2d33, { roughness: 0.48, metalness: 0.76 });
    const rustMat = std(0x8c3f24, { roughness: 0.78, metalness: 0.32 });
    const tankWhiteMat = std(0xd8d3ca, { roughness: 0.54, metalness: 0.25 });
    const orangeMat = std(0xd9561a, { roughness: 0.56, metalness: 0.22 });
    const yellowWarnMat = std(0xe8a81c, { roughness: 0.5, metalness: 0.18 });
    const redMetalMat = std(0xb52b1d, { roughness: 0.52, metalness: 0.28 });
    const wallBeigeMat = std(0xb99d7c, { roughness: 0.88 });
    const wallGreyMat = std(0x85898f, { roughness: 0.86 });
    const blueMetalMat = std(0x2d5e82, { roughness: 0.56, metalness: 0.35 });
    const greenMetalMat = std(0x3a6b48, { roughness: 0.58, metalness: 0.3 });
    const warmWinMat = glow(0xffb84d, 1.45);
    const redBeaconMat = glow(0xff2a14, 2.2);
    const flareOuterMat = new THREE.MeshBasicMaterial({ color: 0xff6b14, transparent: true, opacity: 0.88 });
    const flareInnerMat = new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.95 });
    const steamMat = new THREE.MeshLambertMaterial({ color: 0xd9d2cc, transparent: true, opacity: 0.52 });

    // 避让禁区：3个加油站、4个粉丝看台区
    const avoidZones = [
      [80, -208, 52],
      [272, 516, 52],
      [-612, 24, 52],
      [-52, -96, 46],
    ];
    const placedSites = [];
    const canPlaceSite = (x, z, r) => {
      if (Math.hypot(x + 380, z - 240) < 430 + r * 0.55) return false;
      const gy = groundAt(x, z);
      if (gy < -2.2 || gy > 18) return false;
      if (!isFree(track, x, z, r + 4)) return false;
      for (const az of avoidZones) {
        if (Math.hypot(x - az[0], z - az[1]) < az[2] + r) return false;
      }
      for (const ps of placedSites) {
        if (Math.hypot(x - ps[0], z - ps[1]) < ps[2] + r + 5) return false;
      }
      return true;
    };
    const claimSite = (x, z, r) => {
      placedSites.push([x, z, r]);
    };
    const findSiteNear = (cx, cz, r, spread = 55, tries = 18) => {
      if (canPlaceSite(cx, cz, r)) return [cx, cz];
      for (let k = 0; k < tries; k++) {
        const ang = (k / tries) * Math.PI * 2 + rnd() * 0.5;
        const rad = 14 + (k / tries) * spread;
        const px = cx + Math.cos(ang) * rad;
        const pz = cz + Math.sin(ang) * rad;
        if (canPlaceSite(px, pz, r)) return [px, pz];
      }
      return null;
    };

    const flareTips = [];
    const coolingSteams = [];
    const pumpjackBeams = [];

    // 1) 核心巨型地标：火山炼油厂与裂解塔区（居中坐落在外围平地腹地，四周跑道都能望见）
    const refPos = findSiteNear(178, 128, 46, 70, 24);
    if (refPos) {
      const [rx, rz] = refPos;
      claimSite(rx, rz, 48);
      const gy = groundAt(rx, rz);
      const grp = new THREE.Group();
      grp.position.set(rx, gy, rz);
      grp.rotation.y = 0.28;

      // 混凝土大平台基座（深埋地下防止悬空）
      const pad = new THREE.Mesh(new THREE.BoxGeometry(82, 7.5, 62), concreteMat);
      pad.position.y = -3.1;
      grp.add(pad);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(83.2, 0.9, 63.2), yellowWarnMat);
      trim.position.y = 0.45;
      grp.add(trim);

      // 主控制厂房（带发光暖黄观察窗与大门）
      const hall = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 18), wallGreyMat);
      hall.position.set(-16, 7.6, 12);
      grp.add(hall);
      const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(31.5, 1.4, 19.5), darkSteelMat);
      hallRoof.position.set(-16, 15.1, 12);
      grp.add(hallRoof);
      for (let wi = -2; wi <= 2; wi++) {
        for (const wz of [2.9, 21.1]) {
          const wMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.25), warmWinMat);
          wMesh.position.set(-16 + wi * 5.2, 10.2, wz);
          grp.add(wMesh);
        }
      }
      const refSign1 = makeLandmarkSign('火山炼油厂', 24, 4.6, '#8f1d14', '#ffe082');
      refSign1.position.set(-16, 18.6, 12);
      grp.add(refSign1);
      const refSign2 = makeLandmarkSign('小心火烛', 16, 3.2, '#222222', '#ffab00');
      refSign2.position.set(-16, 5.2, 2.8);
      refSign2.rotation.y = Math.PI;
      grp.add(refSign2);

      // 3座高低错落的钢结构催化裂解塔 + 环形检修走道 + 连通管道
      const towerSpecs = [
        { x: 14, z: -8, r: 4.2, h: 36, col: steelMat },
        { x: 26, z: 2, r: 3.3, h: 29, col: rustMat },
        { x: 6, z: -18, r: 3.6, h: 25, col: steelMat },
      ];
      for (const ts of towerSpecs) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(ts.r * 0.92, ts.r, ts.h, 12), ts.col);
        body.position.set(ts.x, 0.6 + ts.h * 0.5, ts.z);
        grp.add(body);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(ts.r * 0.92, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), darkSteelMat);
        cap.position.set(ts.x, 0.6 + ts.h, ts.z);
        grp.add(cap);
        for (let lv = 1; lv <= 3; lv++) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(ts.r + 1.5, ts.r + 1.5, 0.55, 12), darkSteelMat);
          ring.position.set(ts.x, 0.6 + ts.h * (lv * 0.27), ts.z);
          grp.add(ring);
        }
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), redBeaconMat);
        beacon.position.set(ts.x, 0.6 + ts.h + ts.r * 0.95, ts.z);
        grp.add(beacon);
      }
      // 塔间架空横管
      const pipeBridge1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 16, 8), orangeMat);
      pipeBridge1.rotation.z = Math.PI * 0.5;
      pipeBridge1.rotation.y = -0.68;
      pipeBridge1.position.set(20, 18.5, -3);
      grp.add(pipeBridge1);
      const pipeBridge2 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 14, 8), steelMat);
      pipeBridge2.rotation.z = Math.PI * 0.5;
      pipeBridge2.rotation.y = 0.82;
      pipeBridge2.position.set(10, 14.5, -13);
      grp.add(pipeBridge2);

      // 2座球形液化气大罐（带红腰带与6根斜腿）
      for (let si = 0; si < 2; si++) {
        const sx = -24 + si * 16;
        const sz = -16;
        const sph = new THREE.Mesh(new THREE.SphereGeometry(6.4, 14, 10), tankWhiteMat);
        sph.position.set(sx, 8.2, sz);
        grp.add(sph);
        const belt = new THREE.Mesh(new THREE.TorusGeometry(6.45, 0.42, 6, 18), redMetalMat);
        belt.rotation.x = Math.PI * 0.5;
        belt.position.set(sx, 8.2, sz);
        grp.add(belt);
        for (let li = 0; li < 6; li++) {
          const la = (li / 6) * Math.PI * 2;
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 8.2, 6), darkSteelMat);
          leg.position.set(sx + Math.cos(la) * 4.8, 4.1, sz + Math.sin(la) * 4.8);
          grp.add(leg);
        }
      }

      // 2根红白相间高烟囱 + 顶部猛烧的废气火炬塔
      for (let fi = 0; fi < 2; fi++) {
        const fx = 24 - fi * 8;
        const fz = 16 + fi * 4;
        const fh = fi === 0 ? 44 : 36;
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.3, fh, 10), tankWhiteMat);
        stack.position.set(fx, 0.6 + fh * 0.5, fz);
        grp.add(stack);
        for (let b = 0; b < 3; b++) {
          const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.45 + (2 - b) * 0.25, 1.55 + (2 - b) * 0.25, 4.2, 10), redMetalMat);
          stripe.position.set(fx, 0.6 + fh * (0.34 + b * 0.24), fz);
          grp.add(stripe);
        }
        const fGrp = new THREE.Group();
        fGrp.position.set(fx, 0.6 + fh + 0.6, fz);
        const fOut = new THREE.Mesh(new THREE.ConeGeometry(2.4, 8.2, 8), flareOuterMat);
        fOut.position.y = 3.8;
        const fIn = new THREE.Mesh(new THREE.ConeGeometry(1.3, 5.2, 7), flareInnerMat);
        fIn.position.y = 2.6;
        fGrp.add(fOut, fIn);
        grp.add(fGrp);
        flareTips.push({ grp: fGrp, phase: fi * 2.1 + 0.4 });
      }
      parent.add(grp);
    }

    // 2) 核心巨型地标：地热发电站 + 双曲线大冷却塔群（位于平地中南部）
    const geoPos = findSiteNear(142, 366, 44, 65, 24);
    if (geoPos) {
      const [gx, gz] = geoPos;
      claimSite(gx, gz, 46);
      const gy = groundAt(gx, gz);
      const grp = new THREE.Group();
      grp.position.set(gx, gy, gz);
      grp.rotation.y = -0.35;

      const pad = new THREE.Mesh(new THREE.BoxGeometry(76, 7.2, 54), concreteMat);
      pad.position.y = -3.0;
      grp.add(pad);

      // 双曲线冷却塔几何体（LatheGeometry 经典收腰轮廓）
      const coolGeo = geo('volcCoolingTower', () => {
        const pts = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const r = 7.4 + 4.4 * Math.pow((u - 0.68) * 1.45, 2);
          pts.push(new THREE.Vector2(r, u * 31));
        }
        return new THREE.LatheGeometry(pts, 18);
      });
      for (const cxOff of [-19, 4]) {
        const tower = new THREE.Mesh(coolGeo, wallGreyMat);
        tower.position.set(cxOff, 0.6, -6);
        grp.add(tower);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(8.1, 0.55, 6, 18), redMetalMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.set(cxOff, 31.4, -6);
        grp.add(rim);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 2.2, 18), orangeMat);
        band.position.set(cxOff, 14.0, -6);
        grp.add(band);
        // 塔顶冒出的滚滚白蒸汽团
        for (let si = 0; si < 4; si++) {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(4.6, 1), steamMat);
          puff.position.set(cxOff, 33 + si * 7, -6);
          grp.add(puff);
          coolingSteams.push({ mesh: puff, bx: cxOff, bz: -6, phase: si * 0.25 + (cxOff > 0 ? 0.13 : 0) });
        }
      }

      // 锯齿顶透平发电机厂房 + 变电架
      const tHall = new THREE.Mesh(new THREE.BoxGeometry(24, 13, 30), darkConcreteMat);
      tHall.position.set(23, 7.1, 2);
      grp.add(tHall);
      for (let ti = -1; ti <= 1; ti++) {
        const saw = new THREE.Mesh(new THREE.ConeGeometry(7.2, 4.8, 4), steelMat);
        saw.rotation.y = Math.PI * 0.25;
        saw.position.set(23, 15.8, 2 + ti * 9);
        grp.add(saw);
      }
      for (let wi = -2; wi <= 2; wi++) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 3.6), warmWinMat);
        w.position.set(35.1, 9.2, 2 + wi * 5.2);
        grp.add(w);
      }
      // 粗大地热导汽管把厂房和冷却塔连起来
      const duct = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 22, 10), yellowWarnMat);
      duct.rotation.z = Math.PI * 0.5;
      duct.position.set(12, 8.8, -6);
      grp.add(duct);

      const gSign = makeLandmarkSign('地热发电站', 24, 4.6, '#1e3a5f', '#ffd54f');
      gSign.position.set(23, 20.5, 2);
      grp.add(gSign);
      parent.add(grp);
    }

    // 3) 两座大油库储油罐集群（北平地腹地 + 东侧公路外围）
    const buildOilTankFarm = (cx, cz, rotY, label) => {
      const pos = findSiteNear(cx, cz, 32, 60, 20);
      if (!pos) return;
      const [fx, fz] = pos;
      claimSite(fx, fz, 34);
      const gy = groundAt(fx, fz);
      const grp = new THREE.Group();
      grp.position.set(fx, gy, fz);
      grp.rotation.y = rotY;

      const pad = new THREE.Mesh(new THREE.BoxGeometry(58, 6.5, 42), concreteMat);
      pad.position.y = -2.7;
      grp.add(pad);
      // 围堰矮墙
      for (const sz of [-20.2, 20.2]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 1.2), darkConcreteMat);
        w.position.set(0, 1.6, sz);
        grp.add(w);
      }
      for (const sx of [-28.4, 28.4]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 42), darkConcreteMat);
        w.position.set(sx, 1.6, 0);
        grp.add(w);
      }

      // 6只巨型储油圆罐（3x2排列，带彩色警示腰带、圆拱顶和连通管道）
      const tankColors = [tankWhiteMat, orangeMat, tankWhiteMat, rustMat, tankWhiteMat, tankWhiteMat];
      let ti = 0;
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col <= 1; col++) {
          const tx = col * 16.5;
          const tz = (row - 0.5) * 17.5;
          const th = 11.5 + ((ti * 7) % 3) * 1.8;
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.8, th, 14), tankColors[ti % tankColors.length]);
          tank.position.set(tx, 0.5 + th * 0.5, tz);
          grp.add(tank);
          const dome = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.7, 1.4, 14), steelMat);
          dome.position.set(tx, 0.5 + th + 0.6, tz);
          grp.add(dome);
          const stripe = new THREE.Mesh(new THREE.CylinderGeometry(6.72, 6.72, 1.35, 14), ti % 2 === 0 ? redMetalMat : yellowWarnMat);
          stripe.position.set(tx, 0.5 + th * 0.66, tz);
          grp.add(stripe);
          ti++;
        }
      }
      // 罐顶输油主管道
      const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 42, 8), orangeMat);
      mainPipe.rotation.z = Math.PI * 0.5;
      mainPipe.position.set(0, 7.2, 0);
      grp.add(mainPipe);

      // 值班小泵房 + 大牌子
      const shack = new THREE.Mesh(new THREE.BoxGeometry(10, 6.2, 7.5), wallBeigeMat);
      shack.position.set(-20, 3.6, 16);
      grp.add(shack);
      const sign = makeLandmarkSign(label, 18, 3.6, '#b71c1c', '#ffffff');
      sign.position.set(0, 16.8, 0);
      grp.add(sign);

      parent.add(grp);
    };
    buildOilTankFarm(162, -76, 0.14, '大油库');
    buildOilTankFarm(538, 124, -1.25, '别乱点烟');
    buildOilTankFarm(190, 655, 0.12, '储备油罐');

    // 4) 荒漠公路汽修厂、货仓与歇脚大院（沿外围公路两侧分布5座，各有不同招牌与涂装）
    const garageConfigs = [
      { x: -115, z: -260, rot: 0.48, label: '老王修车', roof: redMetalMat, wall: wallBeigeMat, boxCol: blueMetalMat },
      { x: 492, z: -242, rot: -0.75, label: '大车歇脚', roof: orangeMat, wall: wallGreyMat, boxCol: greenMetalMat },
      { x: 525, z: 332, rot: -1.42, label: '补胎打气', roof: blueMetalMat, wall: wallBeigeMat, boxCol: orangeMat },
      { x: -168, z: 650, rot: 2.85, label: '冰水小吃', roof: rustMat, wall: wallBeigeMat, boxCol: redMetalMat },
      { x: 295, z: -135, rot: 0.22, label: '前面加油', roof: yellowWarnMat, wall: wallGreyMat, boxCol: blueMetalMat },
    ];
    const tireGeo = geo('volcTireProp', () => new THREE.TorusGeometry(1.1, 0.42, 7, 12));
    for (const gc of garageConfigs) {
      const pos = findSiteNear(gc.x, gc.z, 25, 55, 18);
      if (!pos) continue;
      const [gx, gz] = pos;
      claimSite(gx, gz, 26);
      const gy = groundAt(gx, gz);
      const grp = new THREE.Group();
      grp.position.set(gx, gy, gz);
      grp.rotation.y = gc.rot;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(40, 5.5, 30), concreteMat);
      slab.position.y = -2.3;
      grp.add(slab);

      // 主修车大棚厂房 + 坡顶铁皮屋面 + 敞开暖光卷帘门
      const body = new THREE.Mesh(new THREE.BoxGeometry(22, 10.5, 14), gc.wall);
      body.position.set(-4, 5.6, -2);
      grp.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(24.2, 1.3, 16.4), gc.roof);
      roof.position.set(-4, 11.4, -2);
      roof.rotation.x = 0.08;
      grp.add(roof);
      for (const dx of [-8.8, 0.8]) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.2, 0.4), warmWinMat);
        bay.position.set(dx, 3.6, 5.1);
        grp.add(bay);
      }
      // 侧面附房 + 屋顶铁水箱
      const sideRoom = new THREE.Mesh(new THREE.BoxGeometry(9.5, 6.8, 9.0), darkConcreteMat);
      sideRoom.position.set(11.5, 3.8, -3);
      grp.add(sideRoom);
      const roofTank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.8, 10), steelMat);
      roofTank.position.set(11.5, 9.2, -3);
      grp.add(roofTank);

      // 堆放的彩色集装箱与废旧轮胎堆
      const cont = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.4, 4.2), gc.boxCol);
      cont.position.set(10, 2.6, 8.2);
      cont.rotation.y = 0.25;
      grp.add(cont);
      for (let ti = 0; ti < 4; ti++) {
        const tire = new THREE.Mesh(tireGeo, darkSteelMat);
        tire.rotation.x = Math.PI * 0.5;
        tire.position.set(-14 + (ti % 2) * 2.5, 0.85 + Math.floor(ti / 2) * 0.9, 8.5);
        grp.add(tire);
      }
      // 路边高柱招牌
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 16, 7), darkSteelMat);
      pole.position.set(-15.5, 8.4, 10.5);
      grp.add(pole);
      const sign = makeLandmarkSign(gc.label, 14.5, 3.2, '#212121', '#ffcc00');
      sign.position.set(-15.5, 16.5, 10.5);
      grp.add(sign);

      parent.add(grp);
    }

    // 5) 动态磕头机抽油机群（12台在油田平地里上下点头的抽油机）
    const pumpSeeds = [
      [56, -86], [268, 22], [244, 245], [82, 232], [28, 396], [265, 428],
      [485, -75], [472, 225], [380, -345], [55, -345], [35, 650], [360, 610],
    ];
    for (let pi = 0; pi < pumpSeeds.length; pi++) {
      const pos = findSiteNear(pumpSeeds[pi][0], pumpSeeds[pi][1], 14, 42, 16);
      if (!pos) continue;
      const [px, pz] = pos;
      claimSite(px, pz, 14);
      const gy = groundAt(px, pz);
      const grp = new THREE.Group();
      grp.position.set(px, gy, pz);
      grp.rotation.y = rnd() * Math.PI * 2;

      const base = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.8, 5.2), darkConcreteMat);
      base.position.y = -0.7;
      grp.add(base);
      // A字型钢架立柱
      for (const sz of [-1.2, 1.2]) {
        const legA = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.2, 0.6), darkSteelMat);
        legA.position.set(-1.3, 6.1, sz);
        legA.rotation.z = -0.18;
        const legB = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.2, 0.6), darkSteelMat);
        legB.position.set(1.3, 6.1, sz);
        legB.rotation.z = 0.18;
        grp.add(legA, legB);
      }
      // 尾部配重箱与电机
      const motor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 3.2), orangeMat);
      motor.position.set(-3.6, 2.0, 0);
      grp.add(motor);
      // 井口套管
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 4.4, 8), yellowWarnMat);
      well.position.set(5.2, 2.4, 0);
      grp.add(well);

      // 会上下摆动的游梁 + 驴头
      const beamPiv = new THREE.Group();
      beamPiv.position.set(0, 11.6, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.0, 1.15), yellowWarnMat);
      beamPiv.add(beam);
      const horseHead = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.4, 10, 1, false, -0.75, 1.5), redMetalMat);
      horseHead.rotation.x = Math.PI * 0.5;
      horseHead.position.set(5.4, -0.4, 0);
      beamPiv.add(horseHead);
      const tailWeight = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.2), darkSteelMat);
      tailWeight.position.set(-5.6, -0.6, 0);
      beamPiv.add(tailWeight);
      grp.add(beamPiv);

      pumpjackBeams.push({ piv: beamPiv, phase: pi * 0.85, speed: 1.55 + (pi % 3) * 0.32 });
      parent.add(grp);
    }

    // 6) 高压输电铁塔 + 高架铁水塔 + 瞭望铁岗亭（成排立在荒原与公路沿线，拉满纵深空间感）
    const pylonGeo = geo('volcPylonBody', () => {
      const parts = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.CylinderGeometry(0.28, 0.55, 34, 5);
          leg.rotateZ(sx * 0.08);
          leg.rotateX(-sz * 0.08);
          leg.translate(sx * 2.2, 16.5, sz * 2.2);
          parts.push(leg);
        }
      }
      for (const hy of [19, 27]) {
        const arm = new THREE.BoxGeometry(14.5, 0.75, 1.1);
        arm.translate(0, hy, 0);
        parts.push(arm);
      }
      const cap = new THREE.ConeGeometry(1.6, 4.5, 4);
      cap.translate(0, 35.5, 0);
      parts.push(cap);
      return mergeParts(parts);
    });
    const waterTowerGeo = geo('volcWaterTower', () => {
      const parts = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.CylinderGeometry(0.24, 0.36, 15.5, 6);
          leg.rotateZ(sx * 0.09);
          leg.rotateX(-sz * 0.09);
          leg.translate(sx * 2.1, 7.6, sz * 2.1);
          parts.push(leg);
        }
      }
      const tank = new THREE.CylinderGeometry(3.8, 3.8, 5.4, 12);
      tank.translate(0, 17.5, 0);
      parts.push(tank);
      const roof = new THREE.ConeGeometry(4.2, 2.6, 12);
      roof.translate(0, 21.5, 0);
      parts.push(roof);
      return mergeParts(parts);
    });

    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const rad = 260 + (i % 3) * 145;
      const tx = 210 + Math.cos(ang) * rad;
      const tz = 160 + Math.sin(ang) * rad;
      const pos = findSiteNear(tx, tz, 11, 36, 10);
      if (!pos) continue;
      const [px, pz] = pos;
      claimSite(px, pz, 11);
      const gy = groundAt(px, pz);
      if (i % 3 === 0) {
        batch.add(waterTowerGeo, i % 2 === 0 ? rustMat : steelMat, M(px, gy - 0.6, pz, rnd() * 6, 1.0 + rnd() * 0.22));
      } else {
        batch.add(pylonGeo, steelMat, M(px, gy - 0.8, pz, ang, 0.95 + rnd() * 0.25));
      }
    }

    // 7) 沿外围平地赛道两侧密集布置工业小仓库、集装箱堆、旧砖棚与罐车棚（批量合批渲染，流畅零卡顿）
    const shedWallG = geo('volcShedWall', () => { const g = new THREE.BoxGeometry(14, 7.2, 9.5); g.translate(0, 3.4, 0); return g; });
    const shedRoofG = geo('volcShedRoof', () => { const g = new THREE.BoxGeometry(15.2, 1.1, 10.6); g.translate(0, 7.5, 0); return g; });
    const contG = geo('volcContainer', () => { const g = new THREE.BoxGeometry(10.5, 4.2, 4.0); g.translate(0, 2.0, 0); return g; });
    const miniTankG = geo('volcMiniTank', () => { const g = new THREE.CylinderGeometry(3.4, 3.6, 8.2, 10); g.translate(0, 3.9, 0); return g; });
    const watchG = geo('volcWatchTower', () => {
      const parts = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = new THREE.BoxGeometry(0.4, 11.5, 0.4);
          p.translate(sx * 1.9, 5.6, sz * 1.9);
          parts.push(p);
        }
      }
      const cab = new THREE.BoxGeometry(4.8, 3.8, 4.8);
      cab.translate(0, 12.8, 0);
      parts.push(cab);
      const roof = new THREE.ConeGeometry(3.8, 2.2, 4);
      roof.rotateY(Math.PI * 0.25);
      roof.translate(0, 15.8, 0);
      parts.push(roof);
      return mergeParts(parts);
    });
    const contMats = [orangeMat, blueMetalMat, redMetalMat, greenMetalMat, rustMat, yellowWarnMat];
    const shedWallMats = [wallBeigeMat, wallGreyMat, concreteMat];
    const shedRoofMats = [rustMat, darkSteelMat, redMetalMat, blueMetalMat];

    alongTrack(track, 62, (s) => {
      if (s.y > 12 || track.inTunnel(s.d, 22)) return;
      for (const side of [-1, 1]) {
        const lat = side * (track.halfW + 24 + rnd() * 44);
        const bx = s.x + s.rx * lat;
        const bz = s.z + s.rz * lat;
        if (!canPlaceSite(bx, bz, 13)) continue;
        claimSite(bx, bz, 12);
        const gy = groundAt(bx, bz);
        const rot = s.hd + (rnd() - 0.5) * 0.45 + (side > 0 ? 0 : Math.PI);
        const pick = rnd();
        if (pick < 0.36) {
          // 铁皮小厂房/修车棚
          const sc = 0.85 + rnd() * 0.55;
          batch.add(shedWallG, shedWallMats[(rnd() * shedWallMats.length) | 0], M(bx, gy - 0.8, bz, rot, sc));
          batch.add(shedRoofG, shedRoofMats[(rnd() * shedRoofMats.length) | 0], M(bx, gy - 0.8, bz, rot, sc));
        } else if (pick < 0.68) {
          // 双层错落彩色集装箱堆场
          const m1 = contMats[(rnd() * contMats.length) | 0];
          const m2 = contMats[(rnd() * contMats.length) | 0];
          const m3 = contMats[(rnd() * contMats.length) | 0];
          batch.add(contG, m1, M(bx, gy - 0.5, bz, rot, 1.0));
          batch.add(contG, m2, M(bx + Math.cos(rot) * 4.8, gy - 0.5, bz - Math.sin(rot) * 4.8, rot + 0.08, 1.0));
          if (rnd() < 0.72) {
            batch.add(contG, m3, M(bx + Math.cos(rot) * 2.0, gy + 3.6, bz - Math.sin(rot) * 2.0, rot - 0.12, 0.96));
          }
        } else if (pick < 0.86) {
          // 路边小储油罐双联组
          batch.add(miniTankG, tankWhiteMat, M(bx, gy - 0.6, bz, rot, 1.0 + rnd() * 0.35));
          batch.add(miniTankG, orangeMat, M(bx + s.tx * 8.5, gy - 0.6, bz + s.tz * 8.5, rot, 0.9 + rnd() * 0.3));
        } else {
          // 铁皮瞭望岗亭
          batch.add(watchG, darkSteelMat, M(bx, gy - 0.8, bz, rot, 1.0 + rnd() * 0.2));
        }
      }
    }, 35);

    // 补一批中远景平地散落仓库与油罐，把整片平地天际线填满
    for (let i = 0; i < 42; i++) {
      const x = -220 + rnd() * 880;
      const z = -390 + rnd() * 1120;
      if (!canPlaceSite(x, z, 15)) continue;
      claimSite(x, z, 15);
      const gy = groundAt(x, z);
      const rot = rnd() * Math.PI * 2;
      const rPick = rnd();
      if (rPick < 0.45) {
        const sc = 1.0 + rnd() * 0.7;
        batch.add(shedWallG, shedWallMats[i % shedWallMats.length], M(x, gy - 0.9, z, rot, sc));
        batch.add(shedRoofG, shedRoofMats[i % shedRoofMats.length], M(x, gy - 0.9, z, rot, sc));
      } else if (rPick < 0.78) {
        batch.add(miniTankG, i % 2 === 0 ? tankWhiteMat : rustMat, M(x, gy - 0.7, z, rot, 1.2 + rnd() * 0.5));
      } else {
        batch.add(contG, contMats[i % contMats.length], M(x, gy - 0.5, z, rot, 1.15));
        batch.add(contG, contMats[(i + 2) % contMats.length], M(x, gy + 4.2, z, rot + 0.14, 1.1));
      }
    }

    // 8) 跨路高架工业输油管廊龙门架（挑平地直道，离地高达 18.5 米，立柱稳在护栏外侧，绝对不挡车）
    const gantryFracs = [0.068, 0.145, 0.215, 0.285];
    for (const gf of gantryFracs) {
      const s = track.sample(gf * track.length, {});
      if (s.y > 11 || track.inTunnel(s.d, 25)) continue;
      let blocked = false;
      for (const az of avoidZones) {
        if (Math.hypot(s.x - az[0], s.z - az[1]) < az[2] + 18) { blocked = true; break; }
      }
      if (blocked) continue;
      if (track.isMainWallOpenAt?.(s.i, 1) || track.isMainWallOpenAt?.(s.i, -1)) continue;

      const spanW = track.halfW * 2 + 12;
      const gGrp = new THREE.Group();
      gGrp.position.set(s.x, s.y, s.z);
      gGrp.rotation.y = s.hd;

      for (const side of [-1, 1]) {
        const px = side * (track.halfW + 6.0);
        const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 22, 1.6), darkSteelMat);
        leg1.position.set(px, 8.5, -1.8);
        const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 22, 1.6), darkSteelMat);
        leg2.position.set(px, 8.5, 1.8);
        const footing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 5.4), darkConcreteMat);
        footing.position.set(px, -0.8, 0);
        gGrp.add(leg1, leg2, footing);
      }
      // 高空钢桁架横梁 + 3根粗输油管
      const truss = new THREE.Mesh(new THREE.BoxGeometry(spanW + 2, 1.8, 4.4), steelMat);
      truss.position.set(0, 18.6, 0);
      gGrp.add(truss);
      const warnBar = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.55, 4.6), yellowWarnMat);
      warnBar.position.set(0, 17.5, 0);
      gGrp.add(warnBar);
      for (let pi = -1; pi <= 1; pi++) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, spanW + 4, 8), pi === 0 ? orangeMat : tankWhiteMat);
        pipe.rotation.z = Math.PI * 0.5;
        pipe.position.set(0, 20.2, pi * 1.45);
        gGrp.add(pipe);
      }
      parent.add(gGrp);
    }

    // 动画更新：火炬塔火焰跃动、冷却塔白蒸汽升腾、磕头机抽油机上下点头
    updaters.push((dt, t) => {
      for (const fl of flareTips) {
        const sy = 0.86 + Math.sin(t * 14 + fl.phase) * 0.22 + Math.cos(t * 23 + fl.phase) * 0.1;
        const sxz = 0.92 + Math.sin(t * 17 + fl.phase) * 0.14;
        fl.grp.scale.set(sxz, sy, sxz);
        fl.grp.rotation.y = t * 2.4 + fl.phase;
      }
      for (const cs of coolingSteams) {
        const u = (t * 0.14 + cs.phase) % 1;
        cs.mesh.position.set(
          cs.bx + Math.sin(t * 0.6 + cs.phase * 6) * 3.8 * u,
          31.5 + u * 28,
          cs.bz + Math.cos(t * 0.5 + cs.phase * 6) * 3.8 * u
        );
        cs.mesh.scale.setScalar(0.75 + u * 1.45);
      }
      for (const pj of pumpjackBeams) {
        pj.piv.rotation.z = Math.sin(t * pj.speed + pj.phase) * 0.32;
      }
    });
  }

  // 外围平地玄武岩尖峰、岩石群（避开建筑群与赛道）
  const spireG = geo('volcSpire', () => { const g = new THREE.ConeGeometry(3.2, 14, 6); g.translate(0, 6.5, 0); return g; });
  const rockG = geo('volcRock', () => new THREE.IcosahedronGeometry(3.0, 0));
  for (let i = 0; i < 320; i++) {
    const x = B.minX - 380 + rnd() * (B.maxX - B.minX + 760);
    const z = B.minZ - 380 + rnd() * (B.maxZ - B.minZ + 760);
    if (Math.hypot(x + 380, z - 240) < 425) continue;
    const gy = groundAt(x, z);
    if (gy < -2.8 || !isFree(track, x, z, 11)) continue;
    if (rnd() < 0.38) {
      batch.add(spireG, flat(0x281f1e), M(x, gy - 0.5, z, rnd() * 6, 0.8 + rnd() * 1.8, 0.9 + rnd() * 2.2, 0.8 + rnd() * 1.8));
    } else {
      batch.add(rockG, flat(0x3a2c29), M(x, gy, z, rnd() * 6, 0.9 + rnd() * 2.1, 0.5 + rnd() * 1.1, 0.9 + rnd() * 1.8));
    }
  }

  // 上升火山余烬火星
  if (ctx.quality !== 'low') {
    const count = ctx.quality === 'high' ? 620 : 380;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { pos[i * 3] = (rnd() - 0.5) * 190; pos[i * 3 + 1] = rnd() * 60; pos[i * 3 + 2] = (rnd() - 0.5) * 190; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff7a28, size: 0.44, map: TX.softDotTexture(), transparent: true, depthWrite: false, opacity: 0.85 }));
    pts.frustumCulled = false;
    parent.add(pts);
    updaters.push((dt, t, cam) => {
      const p = g.attributes.position.array;
      for (let i = 0; i < count; i++) {
        p[i * 3 + 1] += dt * (2.6 + (i % 5));
        p[i * 3] += Math.sin(t + i) * dt * 1.1;
        if (p[i * 3 + 1] > 60) p[i * 3 + 1] -= 60;
      }
      g.attributes.position.needsUpdate = true;
      pts.position.set(cam.x, cam.y - 18, cam.z);
    });
  }

  commonTrackside(ctx, {
    chevrons: true,
    chevronBg: '#ff6a18',
    chevronFg: '#1c120d',
    billboards: [
      TX.billboardTexture('火山加油站', '停进加油道猛灌氨气', '#b71c1c', '#ff7043'),
      TX.billboardTexture('山顶跳火山口', '开快才能飞回起点', '#e65100', '#ffb300'),
    ],
    bbStep: 300,
  });

  return buildStartGate(parent, track, { pillar: 0x3a2c29, beam: 0xd84315, text: '出发 火山加油站', bannerBg: '#b71c1c', band: 0xffab00, h: 12.5, metal: 0.35 });
}

// ======================= 十二指大道（十二指肠解剖C形圆管 + 直线铁管通道口） =======================
function intestineProps(ctx) {
  const { track, batch, rnd, parent, updaters } = ctx;

  const polypMat = mat('polypMat', () => new THREE.MeshPhongMaterial({ color: 0x8a3441, specular: 0x55222a, shininess: 26 }));
  const mucusMat = mat('mucusBlobMat', () => new THREE.MeshPhongMaterial({ color: 0x76a828, emissive: 0x385e0e, emissiveIntensity: 0.58, specular: 0x88aa44, shininess: 48 }));

  // 贴壁扁平肉粒与微亮胆汁粘液疱（铁管通道段自动避让不生成，随当地管径自适应贴壁）
  const noduleG = geo('gutTubeNodule', () => new THREE.SphereGeometry(0.55, 8, 6));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const scaleV = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const inDir = new THREE.Vector3();
  for (let d = 14; d < track.length - 12; d += 10) {
    if (track.tubeIronWeightAt?.(d / track.length) > 0.35) continue;
    const s = track.sample(d, {});
    const R = track.tubeRadiusAt(s);
    const itemsInRing = rnd() < 0.7 ? 2 : 1;
    for (let k = 0; k < itemsInRing; k++) {
      const sign = rnd() < 0.5 ? -1 : 1;
      const a = sign * (0.82 + rnd() * 2.15);
      const horiz = (R + 0.04) * Math.sin(a);
      const yOff = R - (R + 0.04) * Math.cos(a);
      posV.set(s.x + s.rx * horiz, s.y + yOff, s.z + s.rz * horiz);
      inDir.set(-s.rx * Math.sin(a), Math.cos(a), -s.rz * Math.sin(a)).normalize();
      q.setFromUnitVectors(upVec, inDir);
      const sc = 0.7 + rnd() * 0.8;
      scaleV.set(sc * (0.9 + rnd() * 0.4), 0.18 + rnd() * 0.12, sc * (0.9 + rnd() * 0.4));
      m4.compose(posV, q, scaleV);
      batch.add(noduleG, rnd() < 0.62 ? polypMat : mucusMat, m4.clone());
    }
  }

  // 0b. 肠壁点缀：成簇金针菇 + 散落发亮玉米粒（全量合批实例化，几乎零额外 Draw Call）
  const enokiStemMat = mat('enokiStemMat', () => new THREE.MeshPhongMaterial({
    color: 0xf9f3d8,
    emissive: 0x3b3520,
    emissiveIntensity: 0.35,
    specular: 0xfffce8,
    shininess: 32,
  }));
  const enokiCapMat = mat('enokiCapMat', () => new THREE.MeshPhongMaterial({
    color: 0xeed998,
    emissive: 0x453818,
    emissiveIntensity: 0.32,
    specular: 0xfff2c2,
    shininess: 54,
  }));
  const enokiRootMat = mat('enokiRootMat', () => new THREE.MeshLambertMaterial({ color: 0xd8c796 }));
  const enokiStemGeo = geo('enokiStemGeo', () => {
    const g = new THREE.CylinderGeometry(0.044, 0.064, 1.0, 6, 3);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i);
      const u = y + 0.5;
      pa.setX(i, pa.getX(i) + Math.sin(u * Math.PI) * 0.085);
    }
    g.translate(0, 0.5, 0);
    g.computeVertexNormals();
    return g;
  });
  const enokiCapGeo = geo('enokiCapGeo', () => {
    const g = new THREE.SphereGeometry(0.145, 7, 5);
    g.scale(1.12, 0.72, 1.12);
    return g;
  });
  const enokiRootGeo = geo('enokiRootGeo', () => {
    const g = new THREE.SphereGeometry(0.32, 7, 5);
    g.scale(1.0, 0.42, 1.0);
    return g;
  });

  const cornKernelDecoMat = mat('cornKernelDecoMat', () => new THREE.MeshPhongMaterial({
    color: 0xffd224,
    emissive: 0x5c4106,
    emissiveIntensity: 0.38,
    specular: 0xfff4b0,
    shininess: 68,
  }));
  const cornTipDecoMat = mat('cornTipDecoMat', () => new THREE.MeshLambertMaterial({ color: 0xf7efd8 }));
  const cornKernelGeo = geo('cornKernelDecoGeo', () => {
    const g = new THREE.SphereGeometry(0.42, 7, 6);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      let x = pa.getX(i);
      let y = pa.getY(i);
      let z = pa.getZ(i);
      // 捏成饱满上宽下窄、略扁的经典玉米粒形状
      const taper = 0.76 + 0.34 * ((y / 0.42) * 0.5 + 0.5);
      x *= taper * 1.06;
      z *= taper * 0.68;
      y *= 1.12;
      pa.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  });
  const cornTipGeo = geo('cornKernelTipGeo', () => {
    const g = new THREE.SphereGeometry(0.18, 6, 4);
    g.scale(1.0, 0.65, 0.75);
    return g;
  });

  const decoBaseM = new THREE.Matrix4();
  const decoSubM = new THREE.Matrix4();
  const decoFinalM = new THREE.Matrix4();
  const decoQ = new THREE.Quaternion();
  const decoE = new THREE.Euler();
  const decoP = new THREE.Vector3();
  const decoS = new THREE.Vector3();

  const placeEnokiCluster = (segTrack, d, theta, sizeMul = 1.0) => {
    const s = segTrack.sample(d, {});
    const R = segTrack.tubeRadiusAt(s);
    const horiz = (R + 0.02) * Math.sin(theta);
    const yOff = R - (R + 0.02) * Math.cos(theta);
    posV.set(s.x + s.rx * horiz, s.y + yOff, s.z + s.rz * horiz);
    inDir.set(-s.rx * Math.sin(theta), Math.cos(theta), -s.rz * Math.sin(theta)).normalize();
    q.setFromUnitVectors(upVec, inDir);
    scaleV.set(sizeMul, sizeMul, sizeMul);
    decoBaseM.compose(posV, q, scaleV);

    // 底部菌根小团
    decoQ.identity();
    decoP.set(0, 0.06, 0);
    decoS.set(1.15, 0.9, 1.15);
    decoSubM.compose(decoP, decoQ, decoS);
    decoFinalM.multiplyMatrices(decoBaseM, decoSubM);
    batch.add(enokiRootGeo, enokiRootMat, decoFinalM.clone());

    // 7 根细长白嫩弯柄 + 顶上小伞帽
    const stems = 7;
    for (let k = 0; k < stems; k++) {
      const ang = (k / stems) * Math.PI * 2 + rnd() * 0.45;
      const spread = (k === 0 ? 0.04 : 0.14 + rnd() * 0.14);
      const tilt = (k === 0 ? 0.08 : 0.18 + rnd() * 0.28);
      const len = (1.35 + rnd() * 1.15);
      const thick = 0.85 + rnd() * 0.35;
      decoE.set(Math.sin(ang) * tilt, ang, -Math.cos(ang) * tilt);
      decoQ.setFromEuler(decoE);
      decoP.set(Math.cos(ang) * spread, 0.04, Math.sin(ang) * spread);
      decoS.set(thick, len, thick);
      decoSubM.compose(decoP, decoQ, decoS);
      decoFinalM.multiplyMatrices(decoBaseM, decoSubM);
      batch.add(enokiStemGeo, enokiStemMat, decoFinalM.clone());

      // 小伞帽稳稳扣在菌柄顶端
      const tipLocal = new THREE.Vector3(0.0, 1.0, 0.0).applyMatrix4(decoSubM);
      decoS.set(thick * 1.12, thick * 1.05, thick * 1.12);
      decoSubM.compose(tipLocal, decoQ, decoS);
      decoFinalM.multiplyMatrices(decoBaseM, decoSubM);
      batch.add(enokiCapGeo, enokiCapMat, decoFinalM.clone());
    }
  };

  const placeCornPatch = (segTrack, d, theta, count = 2) => {
    const s = segTrack.sample(d, {});
    const R = segTrack.tubeRadiusAt(s);
    const horiz = (R - 0.12) * Math.sin(theta);
    const yOff = R - (R - 0.12) * Math.cos(theta);
    posV.set(s.x + s.rx * horiz, s.y + yOff, s.z + s.rz * horiz);
    inDir.set(-s.rx * Math.sin(theta), Math.cos(theta), -s.rz * Math.sin(theta)).normalize();
    q.setFromUnitVectors(upVec, inDir);
    scaleV.set(1, 1, 1);
    decoBaseM.compose(posV, q, scaleV);

    for (let k = 0; k < count; k++) {
      const ang = rnd() * Math.PI * 2;
      const off = k === 0 ? 0 : (0.55 + rnd() * 0.75);
      const sc = 0.82 + rnd() * 0.56;
      decoE.set((rnd() - 0.5) * 1.1, rnd() * 6.28, (rnd() - 0.5) * 1.1);
      decoQ.setFromEuler(decoE);
      decoP.set(Math.cos(ang) * off, 0.24 * sc, Math.sin(ang) * off);
      decoS.set(sc, sc, sc);
      decoSubM.compose(decoP, decoQ, decoS);
      decoFinalM.multiplyMatrices(decoBaseM, decoSubM);
      batch.add(cornKernelGeo, cornKernelDecoMat, decoFinalM.clone());

      const rootLocal = new THREE.Vector3(0, -0.34, 0).applyMatrix4(decoSubM);
      decoS.set(sc, sc, sc);
      decoSubM.compose(rootLocal, decoQ, decoS);
      decoFinalM.multiplyMatrices(decoBaseM, decoSubM);
      batch.add(cornTipGeo, cornTipDecoMat, decoFinalM.clone());
    }
  };

  // 主肠管撒满 30 丛金针菇 + 56 处玉米粒
  for (let i = 0; i < 30; i++) {
    const f = 0.085 + (i / 30) * 0.885;
    if (track.tubeIronWeightAt?.(f) > 0.25) continue;
    const side = i % 2 === 0 ? 1 : -1;
    const th = side * (0.42 + rnd() * 0.92);
    placeEnokiCluster(track, f * track.length, th, 0.92 + rnd() * 0.45);
  }
  for (let i = 0; i < 56; i++) {
    const f = 0.08 + (i / 56) * 0.895;
    if (track.tubeIronWeightAt?.(f) > 0.25) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const th = side * (0.28 + rnd() * 1.05);
    placeCornPatch(track, f * track.length, th, 1 + (i % 3));
  }
  // 三条岔洞里也长点金针菇和玉米粒
  if (Array.isArray(track.branches) && track.branches.length) {
    for (const br of track.branches) {
      if (!br.isTube) continue;
      for (let k = 0; k < 4; k++) {
        const bd = br.length * (0.18 + k * 0.21);
        placeEnokiCluster(br, bd, (k % 2 === 0 ? 1 : -1) * (0.48 + rnd() * 0.65), 0.78 + rnd() * 0.28);
        placeCornPatch(br, bd + 18, (k % 2 === 0 ? -1 : 1) * (0.35 + rnd() * 0.7), 2);
      }
    }
  }

  // 通用管轴截面构建辅助（Z 轴对齐行驶切线 T，XY 为垂直于管轴的正圆截面）
  const bTmp = {};
  const mFrame = new THREE.Matrix4();
  const vX = new THREE.Vector3();
  const vY = new THREE.Vector3();
  const vZ = new THREE.Vector3();
  const makeTubeFrameGrp = (d) => {
    const b = track.tubeBasis(d, 0, bTmp);
    const R = b.tubeR || 13.5;
    const grp = new THREE.Group();
    grp.position.set(b.surfX + b.Ux * R, b.surfY + b.Uy * R, b.surfZ + b.Uz * R);
    vX.set(b.Lx, b.Ly, b.Lz);
    vY.set(b.Ux, b.Uy, b.Uz);
    vZ.set(b.Tx, b.Ty, b.Tz);
    mFrame.makeBasis(vX, vY, vZ);
    grp.quaternion.setFromRotationMatrix(mFrame);
    return { grp, R, b };
  };

  // 1. 直线铁管通道口：铁肉衔接大法兰盘、十六颗螺栓、防爆顶灯廊与进出口标识牌（静态小件全部合批减 Draw Call）
  const steelMat = mat('ironPipeSteelMat', () => new THREE.MeshPhongMaterial({ color: 0x3a4352, specular: 0x7a8ca0, shininess: 42 }));
  const boltMat = mat('ironPipeBoltMat', () => new THREE.MeshPhongMaterial({ color: 0x8896a8, specular: 0xb0c4d8, shininess: 64 }));
  const slimeGasketMat = mat('ironPipeGasketMat', () => new THREE.MeshPhongMaterial({
    color: 0x7acc24,
    emissive: 0x3b6e0d,
    emissiveIntensity: 0.65,
    specular: 0x99cc44,
    shininess: 52,
  }));
  const lampHousingMat = mat('ironPipeLampMat', () => new THREE.MeshPhongMaterial({ color: 0x232933, specular: 0x58687a, shininess: 36 }));
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xbde4ff, toneMapped: false });
  const boltGeo = geo('pipeFlangeBolt', () => new THREE.CylinderGeometry(0.22, 0.22, 0.55, 6));
  const mLocal = new THREE.Matrix4();
  const mWorld = new THREE.Matrix4();
  const qLocal = new THREE.Quaternion();
  const eLocal = new THREE.Euler();

  if (track.ironPipe) {
    const transitions = [
      { f: track.ironPipe.toF, label: '进十二指肠', slimeSign: 1 },
      { f: track.ironPipe.fromF, label: '回铁管冲线', slimeSign: -1 },
    ];
    for (const trSpec of transitions) {
      const { grp, R } = makeTubeFrameGrp(trSpec.f * track.length);
      grp.updateMatrix();
      const flange = new THREE.Mesh(new THREE.TorusGeometry(R + 0.28, 0.42, 8, 28), steelMat);
      grp.add(flange);
      const gasket = new THREE.Mesh(new THREE.TorusGeometry(R + 0.16, 0.20, 7, 24), slimeGasketMat);
      gasket.position.z = trSpec.slimeSign * 0.48;
      grp.add(gasket);

      eLocal.set(Math.PI / 2, 0, 0);
      qLocal.setFromEuler(eLocal);
      scaleV.set(1, 1, 1);
      for (let bi = 0; bi < 16; bi++) {
        const ang = (bi / 16) * Math.PI * 2;
        posV.set(Math.cos(ang) * (R + 0.14), Math.sin(ang) * (R + 0.14), -trSpec.slimeSign * 0.22);
        mLocal.compose(posV, qLocal, scaleV);
        mWorld.multiplyMatrices(grp.matrix, mLocal);
        batch.add(boltGeo, boltMat, mWorld.clone());
      }

      const signTex = TX.textTexture(trSpec.label, {
        w: 512,
        h: 128,
        bg: '#1c2430',
        fg: '#a8f028',
        font: '900 72px "PingFang SC","Microsoft YaHei",sans-serif',
      });
      const signMat = new THREE.MeshBasicMaterial({
        map: signTex,
        side: THREE.DoubleSide,
      });
      const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.2), signMat);
      signBoard.position.set(0, R - 1.85, 0);
      grp.add(signBoard);
      parent.add(grp);
    }

    // 铁管通道内部顶部工业冷光灯廊与侧壁铆钉肋条（全部合批零额外 Draw Call）
    const cageGeo = geo('ironPipeCage', () => new THREE.BoxGeometry(2.8, 0.45, 1.3));
    const tubeGeo = geo('ironPipeBulb', () => new THREE.BoxGeometry(2.3, 0.22, 0.8));
    const ribGeo = geo('ironPipeRib', () => new THREE.BoxGeometry(0.32, 1.4, 0.28));
    qLocal.identity();
    scaleV.set(1, 1, 1);
    for (let d = 12; d < track.length; d += 22) {
      if (track.tubeIronWeightAt(d / track.length) < 0.72) continue;
      const { grp, R } = makeTubeFrameGrp(d);
      grp.updateMatrix();
      posV.set(0, R - 0.18, 0);
      mLocal.compose(posV, qLocal, scaleV);
      mWorld.multiplyMatrices(grp.matrix, mLocal);
      batch.add(cageGeo, lampHousingMat, mWorld.clone());

      posV.set(0, R - 0.36, 0);
      mLocal.compose(posV, qLocal, scaleV);
      mWorld.multiplyMatrices(grp.matrix, mLocal);
      batch.add(tubeGeo, lampGlowMat, mWorld.clone());

      for (const side of [-1, 1]) {
        posV.set(side * (R + 0.04), 0, 0);
        mLocal.compose(posV, qLocal, scaleV);
        mWorld.multiplyMatrices(grp.matrix, mLocal);
        batch.add(ribGeo, steelMat, mWorld.clone());
      }
    }
  }

  // 1b. 三条窄洞岔管内壁黏液苞与暗红息肉粒
  if (Array.isArray(track.branches) && track.branches.length) {
    for (const br of track.branches) {
      if (!br.isTube) continue;
      for (let bd = 18; bd < br.length - 18; bd += 12) {
        const s = br.sample(bd, {});
        const R = br.tubeRadiusAt(s);
        for (let k = 0; k < 2; k++) {
          const sign = rnd() < 0.5 ? -1 : 1;
          const a = sign * (0.75 + rnd() * 2.1);
          const horiz = (R + 0.04) * Math.sin(a);
          const yOff = R - (R + 0.04) * Math.cos(a);
          posV.set(s.x + s.rx * horiz, s.y + yOff, s.z + s.rz * horiz);
          inDir.set(-s.rx * Math.sin(a), Math.cos(a), -s.rz * Math.sin(a)).normalize();
          q.setFromUnitVectors(upVec, inDir);
          const sc = 0.58 + rnd() * 0.65;
          scaleV.set(sc * (0.9 + rnd() * 0.3), 0.16 + rnd() * 0.10, sc * (0.9 + rnd() * 0.3));
          m4.compose(posV, q, scaleV);
          batch.add(noduleG, rnd() < 0.56 ? polypMat : mucusMat, m4.clone());
        }
      }
    }
  }

  // 2. 大血管夹道（f = 0.452..0.508）：八道搏动暗紫动脉血管箍环勒紧最窄处肠壁
  const vesselMat = mat('duodVesselMat', () => new THREE.MeshPhongMaterial({
    color: 0x6b1433,
    emissive: 0x3b0719,
    emissiveIntensity: 0.72,
    specular: 0x8a3a52,
    shininess: 44,
  }));
  const vesselRings = [];
  for (let i = 0; i < 8; i++) {
    const f = 0.452 + i * 0.0080;
    const { grp, R } = makeTubeFrameGrp(f * track.length);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.22, 0.44, 8, 24), vesselMat);
    grp.add(ring);
    parent.add(grp);
    vesselRings.push({ ring, phase: i * 0.8 });
  }

  // 3. 部分失重区指示光环与悬浮食糜残渣（随新版C形钩降部/水平大腔/升部空肠曲分布）
  const zeroGMat = new THREE.MeshBasicMaterial({ color: 0x45f7be, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  for (const fMark of [0.305, 0.435, 0.525, 0.685, 0.745, 0.905]) {
    const { grp, R } = makeTubeFrameGrp(fMark * track.length);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.20, 7, 28), zeroGMat);
    grp.add(ring);
    parent.add(grp);
  }

  const cornMat = mat('zeroGCornMat', () => new THREE.MeshPhongMaterial({ color: 0xe5b822, specular: 0x886622, shininess: 32 }));
  const boneMat = mat('zeroGBoneMat', () => new THREE.MeshLambertMaterial({ color: 0xded6c3 }));
  const bubbleMat = mat('zeroGBubMat', () => new THREE.MeshPhongMaterial({
    color: 0x7efcd6,
    emissive: 0x1c7a5f,
    emissiveIntensity: 0.55,
    specular: 0xb8ffee,
    shininess: 68,
    transparent: true,
    opacity: 0.46,
  }));
  const floaters = [];
  const cornGeo = geo('zeroGCorn', () => new THREE.SphereGeometry(0.45, 8, 6));
  const boneGeo = geo('zeroGBone', () => new THREE.CylinderGeometry(0.18, 0.24, 1.45, 6));
  const bubGeo = geo('zeroGBubble', () => new THREE.SphereGeometry(0.85, 10, 8));
  const floatBands = [
    { f0: 0.312, f1: 0.430, count: 16 },
    { f0: 0.530, f1: 0.680, count: 26 },
    { f0: 0.755, f1: 0.895, count: 14 },
  ];
  for (const band of floatBands) {
    for (let i = 0; i < band.count; i++) {
      const f = band.f0 + ((i + 0.5) / band.count) * (band.f1 - band.f0);
      const { grp, R } = makeTubeFrameGrp(f * track.length);
      const kind = i % 3;
      const mesh = new THREE.Mesh(
        kind === 0 ? cornGeo : kind === 1 ? boneGeo : bubGeo,
        kind === 0 ? cornMat : kind === 1 ? boneMat : bubbleMat,
      );
      if (kind === 0) mesh.scale.set(1.25, 0.85, 0.95);
      if (kind === 2) mesh.scale.setScalar(0.75 + rnd() * 0.95);
      const ang = (i * 2.15 + rnd() * 0.6) % (Math.PI * 2);
      const rad = R * (0.50 + rnd() * 0.26);
      const bx = Math.cos(ang) * rad;
      const by = Math.max(0.18 * R, Math.sin(ang) * rad + 0.22 * R);
      mesh.position.set(bx, by, 0);
      mesh.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      grp.add(mesh);
      parent.add(grp);
      floaters.push({ mesh, bx, by, phase: rnd() * 6.28, spd: 0.7 + rnd() * 0.8 });
    }
  }

  // 4. 升部空肠曲十二指肠悬肌（f = 0.785..0.885）：仿真实解剖图的扇形银青肌腱束向上吊拉内弯顶拱（合批零额外 Draw Call）
  const ligSilvMat = mat('duodSuspSilvMat', () => new THREE.MeshPhongMaterial({
    color: 0xb9d1dc,
    emissive: 0x2a3f4a,
    emissiveIntensity: 0.28,
    specular: 0x7799aa,
    shininess: 32,
  }));
  const ligRootMat = mat('duodSuspRootMat', () => new THREE.MeshLambertMaterial({ color: 0xb35062 }));
  const ligStrandGeo = geo('duodSuspensoryStrand', () => new THREE.CylinderGeometry(0.24, 0.42, 1.0, 7));
  const ligRootGeo = geo('duodSuspensoryRoot', () => new THREE.SphereGeometry(0.95, 7, 5));
  for (let i = 0; i < 10; i++) {
    const f = 0.785 + i * 0.0110;
    const { grp, R } = makeTubeFrameGrp(f * track.length);
    grp.updateMatrix();
    for (let sIdx = -1; sIdx <= 1; sIdx++) {
      const xBase = sIdx * R * 0.22;
      const anchorY = R * 0.96;
      const hLen = R * (0.72 + (1 - Math.abs(sIdx)) * 0.24);
      eLocal.set(0, 0, sIdx * 0.22);
      qLocal.setFromEuler(eLocal);
      posV.set(xBase * 0.65, anchorY + hLen * 0.36, 0);
      scaleV.set(1, hLen, 1);
      mLocal.compose(posV, qLocal, scaleV);
      mWorld.multiplyMatrices(grp.matrix, mLocal);
      batch.add(ligStrandGeo, ligSilvMat, mWorld.clone());

      qLocal.identity();
      posV.set(xBase, anchorY - 0.12, 0);
      scaleV.set(1.15, 0.48, 1.05);
      mLocal.compose(posV, qLocal, scaleV);
      mWorld.multiplyMatrices(grp.matrix, mLocal);
      batch.add(ligRootGeo, ligRootMat, mWorld.clone());
    }
  }

  // 5. 胃穿孔与肠壁大破洞（破损烂肉缘、垂挂粘液丝带合批实例化 + 洞外渗透绿雾光柱）
  const holeRimMat = mat('perfHoleRimMat', () => new THREE.MeshPhongMaterial({
    color: 0x6e1828,
    emissive: 0x3b0711,
    emissiveIntensity: 0.58,
    specular: 0x55222c,
    shininess: 28,
  }));
  const holeLipMat = mat('perfHoleLipMat', () => new THREE.MeshPhongMaterial({
    color: 0xa83244,
    emissive: 0x450d16,
    emissiveIntensity: 0.42,
    specular: 0x6e2a36,
    shininess: 34,
  }));
  const holeDripMat = mat('perfHoleDripMat', () => new THREE.MeshPhongMaterial({
    color: 0x7cb826,
    emissive: 0x3b630c,
    emissiveIntensity: 0.65,
    specular: 0x99cc44,
    shininess: 52,
    transparent: true,
    opacity: 0.82,
  }));
  const holeMistMat = new THREE.MeshBasicMaterial({
    color: 0x76b838,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  if (Array.isArray(track.perforations) && track.perforations.length) {
    const rimB = {};
    const vUpH = new THREE.Vector3();
    const vLeftH = new THREE.Vector3();
    const vFwdH = new THREE.Vector3();
    const mH = new THREE.Matrix4();
    const lobeGeo = geo('perfUlcerLobe', () => new THREE.DodecahedronGeometry(1.15, 0));
    const strandGeo = geo('perfSlimeStrand', () => new THREE.ConeGeometry(0.28, 1.0, 5));
    const mistConeGeo = geo('perfMistShaft', () => new THREE.CylinderGeometry(1.35, 0.92, 26, 12, 1, true));
    for (const pf of track.perforations) {
      const b = track.tubeBasis((pf.f || 0) * track.length, pf.theta || -2.2, rimB);
      const grp = new THREE.Group();
      grp.position.set(b.surfX, b.surfY, b.surfZ);
      vLeftH.set(b.Lx, b.Ly, b.Lz);
      vUpH.set(b.Nx, b.Ny, b.Nz);
      vFwdH.set(b.Tx, b.Ty, b.Tz);
      mH.makeBasis(vLeftH, vUpH, vFwdH);
      grp.quaternion.setFromRotationMatrix(mH);
      grp.updateMatrix();

      const rx = pf.rx || 12;
      const rd = pf.rd || 16;
      const nLobes = 18;
      for (let k = 0; k < nLobes; k++) {
        const ang = (k / nLobes) * Math.PI * 2;
        const jit = 0.92 + Math.sin(k * 2.7 + rx) * 0.10;
        const lx = Math.cos(ang) * rx * jit;
        const lz = Math.sin(ang) * rd * jit;
        eLocal.set(k * 0.7, ang, k * 0.4);
        qLocal.setFromEuler(eLocal);
        posV.set(lx, -0.35 + Math.cos(k * 1.9) * 0.35, lz);
        scaleV.set(1.5 + (k % 3) * 0.35, 0.9 + (k % 2) * 0.3, 1.4 + (k % 3) * 0.3);
        mLocal.compose(posV, qLocal, scaleV);
        mWorld.multiplyMatrices(grp.matrix, mLocal);
        batch.add(lobeGeo, k % 2 === 0 ? holeRimMat : holeLipMat, mWorld.clone());
        if (k % 3 === 0) {
          const dLen = 2.0 + (k % 4) * 0.75;
          eLocal.set(0, 0, Math.sin(k) * 0.16);
          qLocal.setFromEuler(eLocal);
          posV.set(lx * 0.94, dLen * 0.42, lz * 0.94);
          scaleV.set(1, dLen, 1);
          mLocal.compose(posV, qLocal, scaleV);
          mWorld.multiplyMatrices(grp.matrix, mLocal);
          batch.add(strandGeo, holeDripMat, mWorld.clone());
        }
      }
      const shaft = new THREE.Mesh(mistConeGeo, holeMistMat);
      shaft.scale.set(rx * 0.92, 1, rd * 0.92);
      shaft.position.set(0, -10.5, 0);
      grp.add(shaft);
      parent.add(grp);
    }
  }

  // 血管搏动 + 失重碎屑漂浮统一动画（带相机近距视锥裁剪，远离时直接隐藏省去绘制）
  const PROP_CULL_D2 = 260 * 260;
  updaters.push((dt, t, cam) => {
    const hasCam = !!cam;
    for (const vr of vesselRings) {
      const p = vr.ring.parent;
      if (hasCam && p) {
        const dx = p.position.x - cam.x, dy = p.position.y - cam.y, dz = p.position.z - cam.z;
        const vis = dx * dx + dy * dy + dz * dz < PROP_CULL_D2;
        p.visible = vis;
        if (!vis) continue;
      }
      const pulse = 1.0 + Math.sin(t * 4.4 + vr.phase) * 0.025;
      vr.ring.scale.set(pulse, pulse, 1.0);
    }
    for (const fl of floaters) {
      const p = fl.mesh.parent;
      if (hasCam && p) {
        const dx = p.position.x - cam.x, dy = p.position.y - cam.y, dz = p.position.z - cam.z;
        const vis = dx * dx + dy * dy + dz * dz < PROP_CULL_D2;
        p.visible = vis;
        if (!vis) continue;
      }
      fl.mesh.position.x = fl.bx + Math.cos(t * fl.spd * 0.8 + fl.phase) * 0.65;
      fl.mesh.position.y = fl.by + Math.sin(t * fl.spd + fl.phase) * 0.85;
      fl.mesh.rotation.x += dt * 0.55;
      fl.mesh.rotation.y += dt * 0.42;
    }
  });

  // 飘浮恶心黄绿孢子粘液微粒（围绕管道中心高度悬浮）
  if (ctx.quality !== 'low') {
    const count = ctx.quality === 'high' ? 320 : 180;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * 90;
      pos[i * 3 + 1] = 1.5 + rnd() * 18;
      pos[i * 3 + 2] = (rnd() - 0.5) * 90;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9de632, size: 0.34, map: TX.softDotTexture(), transparent: true, depthWrite: false, opacity: 0.65 }));
    pts.frustumCulled = false;
    parent.add(pts);
    updaters.push((_dt, t, cam) => {
      if (!cam) return;
      pts.position.set(
        cam.x + Math.cos(t * 0.45) * 1.2,
        Math.max(0, cam.y - 8) + Math.sin(t * 0.75) * 0.85,
        cam.z + Math.sin(t * 0.40) * 1.2,
      );
      pts.rotation.y = t * 0.04;
    });
  }

  // 直线铁管起点铁架高悬招牌与倒计时灯（悬在顶部弧段，不挡整圈跑壁视线）
  const s0 = track.sample(0, {});
  const R0 = track.tubeRadiusAt(0);
  const gate = new THREE.Group();
  const beamY = R0 * 1.48;
  const beamW = 14.5;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(beamW + 1.4, 2.0, 1.0), std(0x28303c, { roughness: 0.36, metalness: 0.72 }));
  beam.position.set(0, beamY, 0);
  gate.add(beam);
  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.8, 0.8), std(0x3a4352, { roughness: 0.35, metalness: 0.75 }));
    brace.position.set(side * (beamW * 0.52), beamY + 1.6, 0);
    brace.rotation.z = side * -0.45;
    gate.add(brace);
  }
  const bannerTex = TX.textTexture('出发 直线铁管通道口', { w: 1024, h: 128, bg: '#1e2734', fg: '#f4f8ff', font: '900 68px "PingFang SC","Microsoft YaHei",sans-serif' });
  for (const zz of [0.54, -0.54]) {
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(beamW - 0.8, 1.7), new THREE.MeshStandardMaterial({ map: bannerTex, emissiveMap: bannerTex, emissive: 0xffffff, emissiveIntensity: 0.45 }));
    bn.position.set(0, beamY, zz);
    if (zz < 0) bn.rotation.y = Math.PI;
    gate.add(bn);
  }
  const lights = [];
  for (let k = 0; k < 4; k++) {
    const lMat = new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0x000000, emissiveIntensity: 3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), lMat);
    bulb.position.set((k - 1.5) * 2.1, beamY - 1.4, -0.45);
    gate.add(bulb);
    const bulb2 = bulb.clone();
    bulb2.material = lMat;
    bulb2.position.z = 0.45;
    gate.add(bulb2);
    lights.push(lMat);
  }
  gate.position.set(s0.x, s0.y, s0.z);
  gate.rotation.y = s0.hd;
  parent.add(gate);
  return {
    set(n) {
      lights.forEach((m, k) => {
        const on = n === 4 || k < n;
        m.color.setHex(n === 4 ? 0x22ff66 : on ? 0xff2222 : 0x331111);
        m.emissive.setHex(n === 4 ? 0x11ff55 : on ? 0xff1111 : 0x000000);
      });
    },
  };
}

// ======================= 试炼场 =======================
function playgroundProps(ctx) {
  const { track, batch, rnd, groundAt, parent, updaters } = ctx;
  const hw = track.halfW;
  const B = track.bounds;

  for (let i = 0; i < 920; i++) {
    const x = B.minX - 360 + rnd() * (B.maxX - B.minX + 720);
    const z = B.minZ - 360 + rnd() * (B.maxZ - B.minZ + 720);
    if (!isFree(track, x, z, 11)) continue;
    const kind = pickTreeKind(x, z, false, rnd);
    addTree(batch, x, groundAt(x, z), z, 0.9 + rnd() * 0.85, rnd() * 6, kind, rnd);
  }
  alongTrack(track, 28, (s) => {
    if (track.bridge[s.i] || track.inTunnel(s.d)) return;
    for (const side of [-1, 1]) {
      const lat = side * (hw + 11 + rnd() * 4);
      const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
      if (isFree(track, x, z, 8)) {
        const kind = pickTreeKind(x, z, false, rnd);
        addTree(batch, x, groundAt(x, z), z, 0.9 + rnd() * 0.45, rnd() * 6, kind, rnd);
      }
    }
  }, 16);

  const rock = geo('pgRock', () => new THREE.IcosahedronGeometry(2.2, 0));
  for (let i = 0; i < 140; i++) {
    const x = B.minX - 280 + rnd() * (B.maxX - B.minX + 560);
    const z = B.minZ - 280 + rnd() * (B.maxZ - B.minZ + 560);
    if (!isFree(track, x, z, 8)) continue;
    batch.add(rock, flat(0x7c8490), M(x, groundAt(x, z), z, rnd() * 6, 0.8 + rnd() * 1.4, 0.5 + rnd() * 0.7, 0.8 + rnd() * 1.3));
  }

  commonTrackside(ctx, {
    lamps: true,
    lampStep: 56,
    chevrons: true,
    chevronBg: '#ffd000',
    chevronFg: '#1a1a1a',
    billboards: [
      TX.billboardTexture('试炼场', '没终点 随便开', '#e65100', '#ffb300'),
      TX.billboardTexture('挨着揍', '左踹右踹看准了', '#c62828', '#ff7043'),
      TX.billboardTexture('捡东西', '五种掉落物全都有', '#1565c0', '#27c7ff'),
      TX.billboardTexture('踩带子', '加速带和跳台在这', '#2e7d32', '#69f0ae'),
    ],
    bbStep: 190,
  });

  addGrandstand(parent, batch, track.sample(track.length - 36, {}), -1, 64, hw, groundAt, 0xe65100, track, updaters);
  addGrandstand(parent, batch, track.sample(36, {}), 1, 64, hw, groundAt, 0x1565c0, track, updaters);

  const balloons = [];
  const pal = [['#ff7043', '#ffd54f'], ['#29b6f6', '#ffffff'], ['#66bb6a', '#fff176'], ['#ab47bc', '#ffd54f']];
  for (let k = 0; k < 6; k++) {
    const b = buildHotAirBalloon(...pal[k % pal.length]);
    const s = track.sample((k / 6) * track.length + 60, {});
    const side = k % 2 ? 1 : -1;
    b.position.set(s.x + s.rx * side * (hw + 48 + rnd() * 40), s.y + 48 + rnd() * 28, s.z + s.rz * side * (hw + 48 + rnd() * 40));
    b.userData.by = b.position.y;
    b.userData.p = rnd() * 6;
    parent.add(b);
    balloons.push(b);
  }
  const mascots = [];
  const mCols = [0xff9a1f, 0xff7eb6, 0x6ad1ff, 0xffd54a];
  for (let k = 0; k < 4; k++) {
    const m = buildMascotBalloon(mCols[k]);
    const s = track.sample((k / 4) * track.length + 120, {});
    const side = k % 2 ? -1 : 1;
    m.position.set(s.x + s.rx * side * (hw + 32), s.y + 34 + rnd() * 14, s.z + s.rz * side * (hw + 32));
    m.rotation.y = s.hd + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    m.userData.baseY = m.position.y;
    m.userData.ph = rnd() * 6;
    parent.add(m);
    mascots.push(m);
  }
  updaters.push((dt, t) => {
    for (const b of balloons) {
      b.position.y = b.userData.by + Math.sin(t * 0.55 + b.userData.p) * 3;
      b.rotation.y = t * 0.1 + b.userData.p;
    }
    for (const m of mascots) {
      m.position.y = m.userData.baseY + Math.sin(t * 0.8 + m.userData.ph) * 1.5;
      m.rotation.z = Math.sin(t * 0.6 + m.userData.ph) * 0.06;
    }
  });

  return buildStartGate(parent, track, { pillar: 0xf4f6fa, beam: 0xe65100, text: '试炼场 随便跑', bannerBg: '#e65100', band: 0x27c7ff, h: 13, metal: 0.25 });
}

export { clamp, findFree };
