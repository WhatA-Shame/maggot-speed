import * as THREE from 'three';
import { clamp, mulberry32 } from './util.js';

// ---------- 密地寺瀑布专属过程纹理（纯视觉图案，零文字标牌） ----------
const _texCache = new Map();
function cachedTex(key, fn) {
  let t = _texCache.get(key);
  if (!t) {
    t = fn();
    _texCache.set(key, t);
  }
  return t;
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finishTex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function stainedGlassTex() {
  return cachedTex('midi-stained-glass', () => {
    const S = 512;
    const [c, g] = mkCanvas(S, S);
    const cx = S / 2, cy = S / 2, R = S * 0.47;
    g.fillStyle = '#181422';
    g.fillRect(0, 0, S, S);
    const colors = ['#e63946', '#ffb703', '#219ebc', '#2ec4b6', '#9b5de5', '#fb8500'];
    const petals = 12;
    for (let ring = 3; ring >= 1; ring--) {
      const rr = R * (ring / 3);
      for (let i = 0; i < petals; i++) {
        const a0 = (i / petals) * Math.PI * 2;
        const a1 = ((i + 1) / petals) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, rr, a0, a1);
        g.closePath();
        g.fillStyle = colors[(i + ring * 2) % colors.length];
        g.fill();
        g.strokeStyle = '#14111c';
        g.lineWidth = 6;
        g.stroke();
      }
    }
    const grd = g.createRadialGradient(cx, cy, 8, cx, cy, R * 0.28);
    grd.addColorStop(0, '#fff7cc');
    grd.addColorStop(0.6, '#ffbe0b');
    grd.addColorStop(1, '#d62828');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(cx, cy, R * 0.25, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#181422';
    g.lineWidth = 8;
    g.stroke();
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - R, cy); g.lineTo(cx + R, cy);
    g.moveTo(cx, cy - R); g.lineTo(cx, cy + R);
    g.stroke();
    g.strokeStyle = '#d9ccb4';
    g.lineWidth = 16;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.stroke();
    return finishTex(c);
  });
}

function islamicTileTex() {
  return cachedTex('midi-islamic-tile', () => {
    const S = 512;
    const [c, g] = mkCanvas(S, S);
    g.fillStyle = '#0f6c7a';
    g.fillRect(0, 0, S, S);
    const step = 128;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const cx = x + step / 2, cy = y + step / 2;
        g.fillStyle = '#199aa8';
        g.beginPath();
        g.moveTo(cx, y + 8);
        g.lineTo(x + step - 8, cy);
        g.lineTo(cx, y + step - 8);
        g.lineTo(x + 8, cy);
        g.closePath();
        g.fill();
        g.strokeStyle = '#f2d06b';
        g.lineWidth = 4;
        g.stroke();
        g.fillStyle = '#f5f2e6';
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const r = k % 2 === 0 ? 34 : 16;
          const a = (k / 16) * Math.PI * 2;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.fill();
        g.fillStyle = '#154b8a';
        g.beginPath();
        g.arc(cx, cy, 11, 0, Math.PI * 2);
        g.fill();
      }
    }
    return finishTex(c, { repeat: true });
  });
}

function taijiTex() {
  return cachedTex('midi-taiji', () => {
    const S = 512;
    const [c, g] = mkCanvas(S, S);
    const cx = S / 2, cy = S / 2, R = S * 0.44;
    g.fillStyle = '#c89b3c';
    g.fillRect(0, 0, S, S);
    g.fillStyle = '#7c1d1a';
    g.beginPath();
    g.arc(cx, cy, R + 18, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffd55a';
    g.lineWidth = 10;
    g.stroke();
    const trigrams = [
      [1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1],
      [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0],
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      g.save();
      g.translate(cx + Math.cos(a) * (R * 0.80), cy + Math.sin(a) * (R * 0.80));
      g.rotate(a + Math.PI / 2);
      g.fillStyle = '#ffe07a';
      for (let b = 0; b < 3; b++) {
        const yy = (b - 1) * 11;
        if (trigrams[i][b]) {
          g.fillRect(-26, yy - 3, 52, 6);
        } else {
          g.fillRect(-26, yy - 3, 21, 6);
          g.fillRect(5, yy - 3, 21, 6);
        }
      }
      g.restore();
    }
    const rT = R * 0.54;
    g.fillStyle = '#f8f5ec';
    g.beginPath(); g.arc(cx, cy, rT, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#181a22';
    g.beginPath(); g.arc(cx, cy, rT, -Math.PI / 2, Math.PI / 2); g.fill();
    g.beginPath(); g.arc(cx, cy - rT / 2, rT / 2, 0, Math.PI * 2); g.fillStyle = '#f8f5ec'; g.fill();
    g.beginPath(); g.arc(cx, cy + rT / 2, rT / 2, 0, Math.PI * 2); g.fillStyle = '#181a22'; g.fill();
    g.beginPath(); g.arc(cx, cy - rT / 2, rT * 0.14, 0, Math.PI * 2); g.fillStyle = '#181a22'; g.fill();
    g.beginPath(); g.arc(cx, cy + rT / 2, rT * 0.14, 0, Math.PI * 2); g.fillStyle = '#f8f5ec'; g.fill();
    g.strokeStyle = '#ffd55a';
    g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, rT, 0, Math.PI * 2); g.stroke();
    return finishTex(c);
  });
}

function hinduCarvingTex() {
  return cachedTex('midi-hindu-carve', () => {
    const W = 512, H = 512;
    const [c, g] = mkCanvas(W, H);
    const rnd = mulberry32(808);
    g.fillStyle = '#c86b38';
    g.fillRect(0, 0, W, H);
    const bandColors = ['#d97b3e', '#e5a242', '#b34b2a', '#d88b3a'];
    const bh = 64;
    for (let row = 0; row < H / bh; row++) {
      const y = row * bh;
      g.fillStyle = bandColors[row % bandColors.length];
      g.fillRect(0, y, W, bh - 4);
      g.fillStyle = '#6f2912';
      g.fillRect(0, y + bh - 6, W, 6);
      const nw = 64;
      for (let x = 0; x < W; x += nw) {
        const cx = x + nw * 0.5;
        g.fillStyle = '#f5cb66';
        g.beginPath();
        g.arc(cx, y + 26, 16, Math.PI, 0);
        g.lineTo(cx + 16, y + 52);
        g.lineTo(cx - 16, y + 52);
        g.closePath();
        g.fill();
        g.fillStyle = row % 2 ? '#8f2818' : '#256c78';
        g.beginPath();
        g.arc(cx, y + 28, 10, Math.PI, 0);
        g.lineTo(cx + 10, y + 50);
        g.lineTo(cx - 10, y + 50);
        g.closePath();
        g.fill();
        g.fillStyle = '#fff0a8';
        g.beginPath();
        g.arc(cx, y + 10, 3.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(60,25,10,${rnd() * 0.14})`;
      g.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
    return finishTex(c, { repeat: true });
  });
}

function lotusLeafTex() {
  return cachedTex('midi-lotus-leaf', () => {
    const S = 512;
    const [c, g] = mkCanvas(S, S);
    const cx = S / 2, cy = S / 2, R = S * 0.48;
    const grd = g.createRadialGradient(cx, cy, 12, cx, cy, R);
    grd.addColorStop(0, '#9be858');
    grd.addColorStop(0.22, '#43b84f');
    grd.addColorStop(0.75, '#1e8a3e');
    grd.addColorStop(1, '#125c2c');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    // 放射状巨荷叶筋脉
    const ribs = 22;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      g.strokeStyle = 'rgba(182, 245, 118, 0.55)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      g.stroke();
      // 分叉叶脉
      const mx = cx + Math.cos(a) * R * 0.58;
      const my = cy + Math.sin(a) * R * 0.58;
      g.lineWidth = 2;
      for (const sgn of [-1, 1]) {
        const a2 = a + sgn * 0.24;
        g.beginPath();
        g.moveTo(mx, my);
        g.lineTo(cx + Math.cos(a2) * R * 0.94, cy + Math.sin(a2) * R * 0.94);
        g.stroke();
      }
    }
    // 叶心浅金嫩芯
    g.fillStyle = '#e5f58a';
    g.beginPath();
    g.arc(cx, cy, 18, 0, Math.PI * 2);
    g.fill();
    return finishTex(c);
  });
}

function waterfallTex() {
  return cachedTex('midi-waterfall', () => {
    const W = 256, H = 512;
    const [c, g] = mkCanvas(W, H);
    const rnd = mulberry32(419);
    const grd = g.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, 'rgba(190,248,255,0.58)');
    grd.addColorStop(0.18, 'rgba(84,224,248,0.92)');
    grd.addColorStop(0.5, 'rgba(235,254,255,0.98)');
    grd.addColorStop(0.82, 'rgba(78,218,242,0.92)');
    grd.addColorStop(1, 'rgba(190,248,255,0.58)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 190; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const w = 1.5 + rnd() * 6.5;
      const h = 65 + rnd() * 155;
      g.fillStyle = rnd() > 0.34
        ? `rgba(255,255,255,${0.28 + rnd() * 0.52})`
        : `rgba(22,172,208,${0.22 + rnd() * 0.36})`;
      g.fillRect(x, y, w, h);
      if (y + h > H) g.fillRect(x, y - H, w, h);
    }
    for (let i = 0; i < 85; i++) {
      const x = rnd() * W, y = rnd() * H, r = 7 + rnd() * 16;
      const fg = g.createRadialGradient(x, y, 1, x, y, r);
      fg.addColorStop(0, 'rgba(255,255,255,0.58)');
      fg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fg;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    return finishTex(c, { repeat: true });
  });
}

function rainbowTex() {
  return cachedTex('midi-rainbow', () => {
    const W = 256, H = 64;
    const [c, g] = mkCanvas(W, H);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0.0, 'rgba(255,60,60,0)');
    grd.addColorStop(0.14, 'rgba(255,80,72,0.62)');
    grd.addColorStop(0.28, 'rgba(255,175,45,0.66)');
    grd.addColorStop(0.42, 'rgba(255,240,80,0.64)');
    grd.addColorStop(0.56, 'rgba(72,235,140,0.62)');
    grd.addColorStop(0.70, 'rgba(70,185,255,0.62)');
    grd.addColorStop(0.84, 'rgba(165,110,255,0.56)');
    grd.addColorStop(1.0, 'rgba(165,110,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    return finishTex(c);
  });
}

// ---------- 材质池 ----------
const _mats = new Map();
function M(key, opts) {
  let m = _mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial(opts);
    _mats.set(key, m);
  }
  return m;
}

const MAT = () => ({
  limestone: M('lime', { color: 0xefe5d2, roughness: 0.78 }),
  stonePier: M('spier', { color: 0x7c7669, roughness: 0.92 }),
  marble: M('marb', { color: 0xf7f4ec, roughness: 0.42, metalness: 0.06 }),
  gold: M('gold', { color: 0xf6c23e, roughness: 0.28, metalness: 0.82, emissive: 0x452800, emissiveIntensity: 0.22 }),
  redWood: M('rwood', { color: 0xb9221d, roughness: 0.56 }),
  jadeRoof: M('jroof', { color: 0x168d7a, roughness: 0.44, metalness: 0.12 }),
  turquoise: M('turq', { color: 0x16a8b8, roughness: 0.35, metalness: 0.2, map: islamicTileTex() }),
  turquoiseDome: M('tdome', { color: 0x19b5c4, roughness: 0.3, metalness: 0.25 }),
  hinduStone: M('hstone', { color: 0xde8b4a, roughness: 0.72, map: hinduCarvingTex() }),
  terracotta: M('terra', { color: 0xc95a32, roughness: 0.78 }),
  bronze: M('bronze', { color: 0x6f5534, roughness: 0.45, metalness: 0.72 }),
  slate: M('slate', { color: 0x455365, roughness: 0.76 }),
  lotusPink: M('lpink', { color: 0xff85b8, roughness: 0.45, emissive: 0x55122b, emissiveIntensity: 0.18 }),
  lotusLeaf: M('lleaf', { map: lotusLeafTex(), roughness: 0.62 }),
  lotusStem: M('lstem', { color: 0x1e6632, roughness: 0.85 }),
  stainedGlass: M('sglass', {
    map: stainedGlassTex(),
    emissive: 0xffd28a,
    emissiveMap: stainedGlassTex(),
    emissiveIntensity: 0.55,
    roughness: 0.25,
    side: THREE.DoubleSide,
  }),
  taiji: M('taiji', { map: taijiTex(), roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide }),
  cliffRock: M('crock', { color: 0x5e645e, roughness: 0.94 }),
  cliffMoss: M('cmoss', { color: 0x3b8c42, roughness: 0.88 }),
  darkWood: M('dwood', { color: 0x6e4728, roughness: 0.88 }),
});

// ---------- 宗教构件 ----------
function makeCross(mat, h = 6, armW = 3.6, thick = 0.55) {
  const g = new THREE.Group();
  const v = new THREE.Mesh(new THREE.BoxGeometry(thick, h, thick), mat);
  v.position.y = h * 0.5;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(armW, thick, thick), mat);
  bar.position.y = h * 0.68;
  g.add(v, bar);
  return g;
}

function makeCrescentFinial(mat, r = 1.6) {
  const g = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, r * 2.1, 8), mat);
  rod.position.y = r * 1.05;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.22, 8, 20, Math.PI * 1.38), mat);
  arc.position.y = r * 2.4;
  arc.rotation.z = Math.PI * 0.82;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.34, 0), mat);
  star.position.set(r * 0.35, r * 2.55, 0);
  g.add(rod, arc, star);
  return g;
}

function makeOnionDome(domeMat, goldMat, r = 6.5, h = 9.5) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(r * 0.72, 0),
    new THREE.Vector2(r * 0.96, h * 0.22),
    new THREE.Vector2(r * 1.02, h * 0.45),
    new THREE.Vector2(r * 0.76, h * 0.72),
    new THREE.Vector2(r * 0.28, h * 0.92),
    new THREE.Vector2(0.05, h),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), domeMat);
  dome.castShadow = true;
  g.add(dome);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.76, r * 0.8, 1.3, 18), goldMat);
  collar.position.y = -0.35;
  g.add(collar);
  const fin = makeCrescentFinial(goldMat, r * 0.24);
  fin.position.y = h - 0.1;
  g.add(fin);
  return g;
}

function makeMinaret(m, h = 30, r = 2.0) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.3, 4.5, 10), m.marble);
  base.position.y = 2.25;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 1.05, h - 6, 12), m.marble);
  shaft.position.y = 4.5 + (h - 6) * 0.5;
  shaft.castShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 2.6, 12), m.turquoise);
  band.position.y = h * 0.48;
  const balc = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.35, r * 1.05, 1.4, 12), m.gold);
  balc.position.y = h - 4.2;
  const topDome = makeOnionDome(m.turquoiseDome, m.gold, r * 0.95, 4.4);
  topDome.position.y = h - 1.5;
  g.add(base, shaft, band, balc, topDome);
  return g;
}

function makePagodaTier(m, w = 10, h = 3.8, roofMat = null) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.46, h, 8), m.redWood);
  core.position.y = h * 0.5;
  core.castShadow = true;
  const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.76, h * 0.52, 8), roofMat || m.gold);
  eave.position.y = h + h * 0.16;
  eave.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.72, 0.24, 6, 8), m.gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = h - 0.05;
  g.add(core, eave, rim);
  return g;
}

function makeLotusPedestal(m, r = 9.5, h = 2.4) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.05, h, 16), m.limestone);
  base.position.y = h * 0.5;
  g.add(base);
  const petals = 14;
  const pGeo = new THREE.ConeGeometry(r * 0.24, h * 1.25, 5);
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const p = new THREE.Mesh(pGeo, i % 2 === 0 ? m.lotusPink : m.gold);
    p.position.set(Math.cos(a) * r * 0.92, h * 0.85, Math.sin(a) * r * 0.92);
    p.rotation.z = -Math.cos(a) * 0.52;
    p.rotation.x = Math.sin(a) * 0.52;
    g.add(p);
  }
  return g;
}

function makeTaoistRoof(m, w = 18, d = 12, h = 5.5) {
  const g = new THREE.Group();
  const main = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, h, 4), m.jadeRoof);
  main.rotation.y = Math.PI / 4;
  main.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  main.position.y = h * 0.5;
  main.castShadow = true;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.85, 0.9), m.gold);
  ridge.position.y = h - 0.15;
  g.add(main, ridge);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.6, 5), m.gold);
      horn.position.set(sx * w * 0.52, 0.8, sz * d * 0.52);
      horn.rotation.z = -sx * 0.62;
      horn.rotation.x = sz * 0.62;
      g.add(horn);
    }
  }
  return g;
}

function makeIncenseCauldron(m) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 2.2, 8), m.bronze);
    leg.position.set(Math.cos(a) * 1.25, 1.1, Math.sin(a) * 1.25);
    g.add(leg);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), m.bronze);
  bowl.position.y = 3.0;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.28, 8, 16), m.gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 3.45;
  g.add(bowl, rim);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.45, depthWrite: false });
  const puffs = [];
  for (let k = 0; k < 4; k++) {
    const pf = new THREE.Mesh(new THREE.SphereGeometry(0.9 + k * 0.35, 8, 6), smokeMat);
    pf.position.set(0, 4.2 + k * 2.1, 0);
    g.add(pf);
    puffs.push(pf);
  }
  g.userData.smokePuffs = puffs;
  return g;
}

// ---------- 五大宗教割裂杂交地标建筑（全部自带深石崖底座、零文字标牌） ----------

function buildCathedralPagoda(m, updaters) {
  const g = new THREE.Group();
  // 深插山崖的厚实人工巨石台基，杜绝陡坡悬空
  const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(30, 165, 24), m.stonePier);
  cliffBase.position.y = -79.5;
  g.add(cliffBase);
  const lotus = makeLotusPedestal(m, 14.5, 3.0);
  lotus.position.y = 2.6;
  g.add(lotus);
  const nave = new THREE.Mesh(new THREE.BoxGeometry(22, 16, 16), m.limestone);
  nave.position.y = 13.0;
  nave.castShadow = true;
  g.add(nave);
  const gable = new THREE.Mesh(new THREE.ConeGeometry(13.5, 9.5, 4), m.slate);
  gable.rotation.y = Math.PI / 4;
  gable.scale.set(1.2, 1, 0.92);
  gable.position.y = 25.5;
  g.add(gable);
  for (const sx of [-1, 1]) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(4.6, 24, 4.6), m.limestone);
    tw.position.set(sx * 11.2, 16.5, 6.2);
    tw.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.3, 12, 4), m.slate);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(sx * 11.2, 34.5, 6.2);
    const cr = makeCross(m.gold, 5.6, 3.3, 0.5);
    cr.position.set(sx * 11.2, 40.0, 6.2);
    g.add(tw, spire, cr);
  }
  const rose = new THREE.Mesh(new THREE.CircleGeometry(5.5, 28), m.stainedGlass);
  rose.position.set(0, 15.2, 8.18);
  g.add(rose);
  let py = 27.5;
  for (let tier = 0; tier < 3; tier++) {
    const tW = 11.5 - tier * 2.5;
    const tH = 4.4 - tier * 0.5;
    const pg = makePagodaTier(m, tW, tH, m.gold);
    pg.position.y = py;
    g.add(pg);
    py += tH + 1.1;
  }
  const stupaTip = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.5, 10), m.gold);
  stupaTip.position.y = py + 3.0;
  g.add(stupaTip);
  const wheel = new THREE.Group();
  wheel.position.set(0, 32.5, 6.6);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.34, 8, 24), m.gold));
  for (let k = 0; k < 8; k++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 0.28), m.gold);
    sp.rotation.z = (k / 8) * Math.PI;
    wheel.add(sp);
  }
  g.add(wheel);
  updaters.push((dt) => { wheel.rotation.z += dt * 0.7; });
  return g;
}

function buildMosqueTaoist(m, updaters) {
  const g = new THREE.Group();
  const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(32, 165, 24), m.stonePier);
  cliffBase.position.y = -79.5;
  g.add(cliffBase);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(22, 11.5, 16), m.marble);
  hall.position.y = 9.0;
  hall.castShadow = true;
  g.add(hall);
  for (const sx of [-9.5, -4.5, 4.5, 9.5]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 11.5, 10), m.redWood);
    col.position.set(sx, 9.0, 8.2);
    g.add(col);
  }
  const archWall = new THREE.Mesh(new THREE.BoxGeometry(9.2, 9.5, 0.8), m.turquoise);
  archWall.position.set(0, 8.0, 8.1);
  g.add(archWall);
  const taoRoof = makeTaoistRoof(m, 27, 20, 6.4);
  taoRoof.position.y = 14.5;
  g.add(taoRoof);
  const bigDome = makeOnionDome(m.turquoiseDome, m.gold, 8.5, 13.5);
  bigDome.position.y = 20.5;
  g.add(bigDome);
  for (const sx of [-1, 1]) {
    const min = makeMinaret(m, 36, 2.0);
    min.position.set(sx * 14.2, 3.0, 5.5);
    g.add(min);
  }
  const taiji = new THREE.Mesh(new THREE.CircleGeometry(4.6, 28), m.taiji);
  taiji.position.set(0, 17.8, 10.6);
  g.add(taiji);
  const cauldron = makeIncenseCauldron(m);
  cauldron.position.set(0, 3.2, 12.2);
  g.add(cauldron);
  let tAcc = 0;
  updaters.push((dt) => {
    tAcc += dt;
    taiji.rotation.z -= dt * 0.55;
    const puffs = cauldron.userData.smokePuffs;
    for (let i = 0; i < puffs.length; i++) {
      const cy = ((tAcc * 1.4 + i * 0.25) % 1);
      puffs[i].position.y = 4.0 + cy * 9.5;
      puffs[i].position.x = Math.sin(tAcc * 1.6 + i * 2) * (0.4 + cy * 1.4);
      puffs[i].scale.setScalar(0.7 + cy * 1.5);
    }
  });
  return g;
}

function buildHinduBelfry(m, updaters) {
  const g = new THREE.Group();
  const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(28, 165, 24), m.stonePier);
  cliffBase.position.y = -79.5;
  g.add(cliffBase);
  let ty = 3.2;
  for (let lv = 0; lv < 5; lv++) {
    const w = 22 - lv * 3.1;
    const d = 18 - lv * 2.4;
    const h = 4.6 - lv * 0.35;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.hinduStone);
    tier.position.y = ty + h * 0.5;
    tier.castShadow = true;
    g.add(tier);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.7, d + 1.2), m.gold);
    cornice.position.y = ty + h;
    g.add(cornice);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pot = new THREE.Mesh(new THREE.SphereGeometry(0.95 - lv * 0.1, 8, 8), m.gold);
        pot.position.set(sx * (w * 0.45), ty + h + 0.85, sz * (d * 0.45));
        g.add(pot);
      }
    }
    ty += h + 0.55;
  }
  const belfry = new THREE.Group();
  belfry.position.y = ty;
  for (const sx of [-3.4, 3.4]) {
    for (const sz of [-3.4, 3.4]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11, 1.5), m.limestone);
      pier.position.set(sx, 5.5, sz);
      belfry.add(pier);
    }
  }
  const belfryRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 8.5, 4), m.slate);
  belfryRoof.rotation.y = Math.PI / 4;
  belfryRoof.position.y = 15.0;
  belfry.add(belfryRoof);
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 9.6, 0);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.8, 12), m.bronze);
  bell.position.y = -2.2;
  bellPivot.add(bell);
  belfry.add(bellPivot);
  const topCross = makeCross(m.gold, 8.8, 5.4, 0.74);
  topCross.position.y = 18.8;
  belfry.add(topCross);
  g.add(belfry);
  for (const sx of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 7.2), m.stainedGlass);
    win.position.set(sx * 11.2, 10.2, 0);
    win.rotation.y = sx * Math.PI / 2;
    g.add(win);
  }
  let bt = 0;
  updaters.push((dt) => {
    bt += dt;
    bellPivot.rotation.z = Math.sin(bt * 2.4) * 0.36;
  });
  return g;
}

function buildLotusMosqueBagua(m, updaters) {
  const g = new THREE.Group();
  const cliffBase = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 22, 165, 8), m.stonePier);
  cliffBase.position.y = -79.5;
  g.add(cliffBase);
  const lotus = makeLotusPedestal(m, 13.8, 2.8);
  lotus.position.y = 2.8;
  g.add(lotus);
  const colR = 10.6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 12.5, 10), m.turquoise);
    col.position.set(Math.cos(a) * colR, 11.5, Math.sin(a) * colR);
    col.castShadow = true;
    g.add(col);
  }
  const ringRoof = new THREE.Mesh(new THREE.CylinderGeometry(12.8, 13.4, 2.2, 8), m.marble);
  ringRoof.position.y = 18.4;
  const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(12.6, 0.45, 8, 8), m.gold);
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = 19.6;
  g.add(ringRoof, goldTrim);
  const stupaBell = new THREE.Mesh(new THREE.SphereGeometry(8.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), m.gold);
  stupaBell.position.y = 19.2;
  stupaBell.castShadow = true;
  g.add(stupaBell);
  for (let k = 0; k < 5; k++) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.4 - k * 0.55, 3.6 - k * 0.55, 0.85, 14), m.gold);
    disc.position.y = 27.6 + k * 1.45;
    g.add(disc);
  }
  const finial = makeCrescentFinial(m.gold, 2.0);
  finial.position.y = 34.4;
  g.add(finial);
  const spinBagua = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.7, 24), m.taiji);
  spinBagua.position.y = 10.8;
  spinBagua.rotation.x = Math.PI / 2;
  g.add(spinBagua);
  updaters.push((dt) => { spinBagua.rotation.y += dt * 0.9; });
  return g;
}

function buildFiveFaithArch(m, updaters) {
  const g = new THREE.Group();
  const halfSpan = 15.8;
  const wheels = [];
  for (const sx of [-1, 1]) {
    const deepFoot = new THREE.Mesh(new THREE.BoxGeometry(6.2, 180, 6.8), m.stonePier);
    deepFoot.position.set(sx * halfSpan, -87.5, 0);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 14.5, 4.4), m.hinduStone);
    pier.position.set(sx * halfSpan, 10.5, 0);
    pier.castShadow = true;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.2, 12), m.gold);
    drum.position.set(sx * (halfSpan + 3.2), 6.5, 0);
    wheels.push(drum);
    const sideDome = makeOnionDome(m.turquoiseDome, m.gold, 3.2, 5.4);
    sideDome.position.set(sx * halfSpan, 18.0, 0);
    g.add(deepFoot, pier, drum, sideDome);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 5, 2.8, 4.2), m.redWood);
  beam.position.y = 15.2;
  beam.castShadow = true;
  const taoTop = makeTaoistRoof(m, halfSpan * 2 + 10, 8.6, 5.4);
  taoTop.position.y = 16.5;
  g.add(beam, taoTop);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), m.stainedGlass);
  rose.position.set(0, 22.8, 1.4);
  const roseBack = rose.clone();
  roseBack.position.z = -1.4;
  roseBack.rotation.y = Math.PI;
  const centerCross = makeCross(m.gold, 8.2, 4.8, 0.68);
  centerCross.position.y = 25.4;
  g.add(rose, roseBack, centerCross);
  updaters.push((dt) => {
    for (const w of wheels) w.rotation.y += dt * 1.8;
  });
  return g;
}

function buildMiniSyncreticShrine(m, variant) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, 120, 8), m.stonePier);
  base.position.y = -58.4;
  g.add(base);
  if (variant % 3 === 0) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.2, 4.4), m.limestone);
    body.position.y = 4.2;
    const roof = makeTaoistRoof(m, 6.4, 6.4, 2.4);
    roof.position.y = 6.8;
    const cres = makeCrescentFinial(m.gold, 1.1);
    cres.position.y = 9.0;
    g.add(body, roof, cres);
  } else if (variant % 3 === 1) {
    const lotus = makeLotusPedestal(m, 3.6, 1.4);
    lotus.position.y = 1.6;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), m.gold);
    bell.position.y = 3.0;
    const cr = makeCross(m.gold, 4.2, 2.4, 0.36);
    cr.position.y = 5.4;
    g.add(lotus, bell, cr);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.6, 4.2), m.hinduStone);
    body.position.y = 4.2;
    const dome = makeOnionDome(m.turquoiseDome, m.gold, 2.5, 4.2);
    dome.position.y = 7.0;
    const tj = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), m.taiji);
    tj.position.set(0, 4.4, 2.2);
    g.add(body, dome, tj);
  }
  return g;
}

// ---------- 超大型大峡谷百米巨瀑 + 翻涌无底云海 + 360米跨谷彩虹 ----------
// ---------- 柔和羽化水雾与飞溅水花贴图（纯图形，零文字） ----------
function makeSoftSprayTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.96)');
  grd.addColorStop(0.28, 'rgba(236,252,255,0.78)');
  grd.addColorStop(0.62, 'rgba(195,242,255,0.28)');
  grd.addColorStop(1, 'rgba(180,235,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFoamRingTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 18, 128, 128, 124);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.38, 'rgba(220,252,255,0.75)');
  grd.addColorStop(0.68, 'rgba(255,255,255,0.45)');
  grd.addColorStop(0.86, 'rgba(185,244,255,0.18)');
  grd.addColorStop(1, 'rgba(180,240,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 超宏伟 440 米大峡谷巨瀑（可穿心冲瀑洞拱）+ 避让路面的清晰云海 + 漫天水花 + 跨谷双彩虹 ----------
function buildColossalWaterfallAndClouds(parent, track, m, updaters, roadClear) {
  const wfGroup = new THREE.Group();
  // 全尺寸大峡谷腹地中央马蹄形巨崖（距北崖 360m、距穿心密道 250m，气势磅礴且绝不遮挡任何路面）
  const cx = 32;
  const cz = -355;

  // 1) 660 米宽、总高 445 米的雄伟马蹄形大峡谷实心巨崖群（全部写入实心碰撞，绝不穿模！）
  const cliffParts = [
    [0, 96, -52, 162, 430, 74, 82],
    [-162, 70, -16, 108, 360, 68, 62],
    [164, 74, -18, 112, 368, 68, 64],
    [-235, 36, 36, 78, 286, 58, 46],
    [238, 40, 32, 80, 294, 58, 48],
    [0, 142, -92, 198, 445, 76, 88],
  ];
  for (const [ox, oy, oz, rx, ry, rz, solidR] of cliffParts) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), m.cliffRock);
    rock.position.set(cx + ox, oy, cz + oz);
    rock.scale.set(rx, ry * 0.56, rz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    wfGroup.add(rock);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.46), m.cliffMoss);
    cap.position.set(cx + ox, oy + ry * 0.36, cz + oz);
    cap.scale.set(rx * 0.88, ry * 0.14, rz * 0.86);
    wfGroup.add(cap);
    track.solidObstacles.push({
      x: cx + ox,
      z: cz + oz,
      r: solidR,
      yMin: -135,
      yMax: oy + ry * 0.52,
    });
  }

  // 瀑布崖巅奔涌而出的天河源头（y = 324m，连 166m 云端北崖都能仰望天河飞泻！）
  const crestRiverMat = new THREE.MeshBasicMaterial({
    color: 0x35e2f2,
    transparent: true,
    opacity: 0.92,
  });
  const crestRiver = new THREE.Mesh(new THREE.BoxGeometry(246, 12, 74), crestRiverMat);
  crestRiver.position.set(cx, 324, cz - 14);
  wfGroup.add(crestRiver);

  // 半崖突出黑湿撞水岩台（让百米巨瀑在半空二次炸裂飞溅水花！）
  for (const [lx, ly, lz, sw, sh, sd] of [
    [cx - 10, 192, cz + 44, 146, 22, 36],
    [cx + 12, 96, cz + 62, 182, 24, 40],
    [cx - 152, 128, cz + 56, 82, 18, 34],
    [cx + 156, 134, cz + 56, 84, 18, 34],
  ]) {
    const ledge = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), m.cliffRock);
    ledge.position.set(lx, ly, lz);
    ledge.scale.set(sw * 0.5, sh * 0.55, sd * 0.5);
    wfGroup.add(ledge);
  }

  // 中央巨瀑穿心洞拱（紧贴 branch_waterfall_core 穿瀑路段左右拔地而起，高耸宽敞，绝对不遮挡前方路况！）
  const wfBranch = track.branches?.find((b) => b.id === 'branch_waterfall_core');
  let gsMid = null;
  if (wfBranch) {
    gsMid = wfBranch.sample(wfBranch.length * 0.52, {});
    const grottoHalfSpan = wfBranch.halfW + 20.5; // 9.75 + 20.5 = 30.25m，单侧净空 8.7m 宽敞无比
    for (const sx of [-1, 1]) {
      const px = gsMid.x + gsMid.rx * sx * grottoHalfSpan;
      const pz = gsMid.z + gsMid.rz * sx * grottoHalfSpan;
      const col = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), m.cliffRock);
      col.position.set(px, gsMid.y + 22, pz);
      col.scale.set(13.2, 68, 13.2);
      col.castShadow = true;
      col.receiveShadow = true;
      wfGroup.add(col);
      const moss = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.48), m.cliffMoss);
      moss.position.set(px, gsMid.y + 80, pz);
      moss.scale.set(11.6, 6.2, 11.6);
      wfGroup.add(moss);
      track.solidObstacles.push({
        x: px,
        z: pz,
        r: 11.8,
        yMin: gsMid.y - 82,
        yMax: gsMid.y + 86,
      });
    }
    const archSpan = new THREE.Mesh(new THREE.TorusGeometry(grottoHalfSpan, 6.8, 8, 22, Math.PI), m.cliffRock);
    archSpan.position.set(gsMid.x, gsMid.y + 30, gsMid.z);
    archSpan.rotation.y = gsMid.hd;
    wfGroup.add(archSpan);
  }

  // 2) 三层不同流速与深度的奔腾白浪水幕材质
  const wfTexDeep = waterfallTex().clone();
  wfTexDeep.needsUpdate = true;
  wfTexDeep.repeat.set(3.6, 5.8);
  const wfTexFoam = waterfallTex().clone();
  wfTexFoam.needsUpdate = true;
  wfTexFoam.repeat.set(5.8, 8.4);
  const wfTexSpark = waterfallTex().clone();
  wfTexSpark.needsUpdate = true;
  wfTexSpark.repeat.set(7.4, 9.8);

  const deepCurtainMat = new THREE.MeshBasicMaterial({
    map: wfTexDeep,
    color: 0xdffbff,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const foamCurtainMat = new THREE.MeshBasicMaterial({
    map: wfTexFoam,
    color: 0xffffff,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sparkCurtainMat = new THREE.MeshBasicMaterial({
    map: wfTexSpark,
    color: 0xe8fdff,
    transparent: true,
    opacity: 0.30,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // 头顶悬垂水帘只挂在路面上方 21 米以上高空，既震撼又能把前方道路看得一清二楚！
  const veilCurtainMat = new THREE.MeshBasicMaterial({
    map: wfTexFoam,
    color: 0xc8f9ff,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // 9 道磅礴叠瀑水幕（中央 236 米宽 × 430 米超级主瀑 + 两侧四道伴瀑 + 穿心洞拱左右护瀑 + 东潭冲谷叠瀑）
  const megaFalls = [
    { x: cx, z: cz + 38, w: 236, h: 430, yBot: -106, rotY: 0, arch: 42 },
    { x: cx - 154, z: cz + 50, w: 118, h: 358, yBot: -102, rotY: 0.24, arch: 34 },
    { x: cx + 158, z: cz + 48, w: 124, h: 366, yBot: -102, rotY: -0.24, arch: 34 },
    { x: cx - 232, z: cz + 88, w: 82, h: 280, yBot: -98, rotY: 0.48, arch: 22 },
    { x: cx + 236, z: cz + 84, w: 86, h: 288, yBot: -98, rotY: -0.46, arch: 22 },
    // 穿心洞拱左右外侧深渊飞瀑（距路面中心 >= 36m，左右水浪轰鸣但前方路况 100% 透亮）
    { x: -34, z: -136, w: 46, h: 196, yBot: -96, rotY: 0.56, arch: 22 },
    { x: 108, z: -130, w: 48, h: 202, yBot: -96, rotY: -0.52, arch: 22 },
    // 东岸巨莲翡翠潭西缘冲入深谷云海的宽阔叠瀑
    { x: 245, z: 120, w: 116, h: 126, yBot: -102, rotY: -0.82, arch: 20 },
    { x: 276, z: 225, w: 86, h: 122, yBot: -100, rotY: -0.46, arch: 16 },
  ];

  for (const f of megaFalls) {
    const curGeo = new THREE.PlaneGeometry(f.w, f.h, 14, 22);
    const pos = curGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const xx = pos.getX(i);
      const yy = pos.getY(i);
      const t = (f.h * 0.5 - yy) / f.h;
      const wave = Math.sin((xx / Math.max(1, f.w)) * Math.PI * 5) * 4.5 * Math.sin(t * Math.PI);
      const outZ = Math.sin(t * Math.PI * 0.72) * f.arch + Math.pow(t, 1.35) * 22.0 + wave;
      pos.setZ(i, outZ);
    }
    curGeo.computeVertexNormals();
    const grp = new THREE.Group();
    grp.position.set(f.x, f.yBot + f.h * 0.5, f.z);
    grp.rotation.y = f.rotY || 0;
    const s1 = new THREE.Mesh(curGeo, deepCurtainMat);
    const s2 = new THREE.Mesh(curGeo, foamCurtainMat);
    s2.position.z = 3.8;
    const s3 = new THREE.Mesh(curGeo, sparkCurtainMat);
    s3.position.z = 8.4;
    grp.add(s1, s2, s3);
    wfGroup.add(grp);
  }

  // 穿心洞拱高空飞瀑水帘：严格悬在路面上方 +21m 以上，绝不挡住开车视线！
  if (gsMid) {
    const veilGeo = new THREE.PlaneGeometry(54, 62, 10, 12);
    const vpos = veilGeo.attributes.position;
    for (let i = 0; i < vpos.count; i++) {
      const yy = vpos.getY(i);
      const t = (31 - yy) / 62;
      vpos.setZ(i, Math.sin(t * Math.PI * 0.85) * 14);
    }
    veilGeo.computeVertexNormals();
    const veil = new THREE.Mesh(veilGeo, veilCurtainMat);
    veil.position.set(gsMid.x, gsMid.y + 52, gsMid.z);
    veil.rotation.y = gsMid.hd;
    wfGroup.add(veil);
  }

  // 3) 翻腾炸裂的白浪沸腾冲击圈（全部位于巨瀑岩台与谷底深潭，不压路）
  const foamRingTex = makeFoamRingTex();
  const boilMat = new THREE.MeshBasicMaterial({
    map: foamRingTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const boilRings = [];
  const boilCenters = [
    [cx, 196, cz + 68, 76],
    [cx + 10, 100, cz + 92, 98],
    [cx, -66, cz + 118, 148],
    [cx - 154, -66, cz + 116, 86],
    [cx + 158, -66, cz + 116, 88],
    [238, -66, 125, 86],
  ];
  for (let i = 0; i < boilCenters.length; i++) {
    const [bx, by, bz, br] = boilCenters[i];
    for (let k = 0; k < 2; k++) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(br, 24), boilMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(bx, by + k * 2.5, bz);
      wfGroup.add(disc);
      boilRings.push({ mesh: disc, ph: i * 1.1 + k * 1.6 });
    }
  }

  // 4) 56 团轻柔透明水雾团（仅在巨瀑底部与岩台升腾，彻底避开所有行车路面与弯道视线！）
  const sprayTex = makeSoftSprayTex();
  const mistPlumes = [];
  const mistRnd = mulberry32(4419);
  const mistSources = [
    { x: cx, y: -60, z: cz + 116, spreadX: 140, climb: 145, size: 96 },
    { x: cx, y: 98, z: cz + 96, spreadX: 118, climb: 88, size: 78 },
    { x: cx, y: 194, z: cz + 72, spreadX: 96, climb: 62, size: 64 },
    { x: cx - 154, y: -56, z: cz + 112, spreadX: 72, climb: 116, size: 72 },
    { x: cx + 158, y: -56, z: cz + 112, spreadX: 76, climb: 120, size: 74 },
    { x: 238, y: -62, z: 126, spreadX: 74, climb: 86, size: 66 },
  ];
  for (let i = 0; i < 56; i++) {
    const src = mistSources[i % mistSources.length];
    const spMat = new THREE.SpriteMaterial({
      map: sprayTex,
      color: 0xf0fcff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spMat);
    const ox = (mistRnd() - 0.5) * src.spreadX * 2;
    const oz = (mistRnd() - 0.5) * 44;
    const baseScale = src.size * (0.72 + mistRnd() * 0.58);
    sp.position.set(src.x + ox, src.y, src.z + oz);
    sp.scale.set(baseScale * 1.35, baseScale * 0.9, 1);
    wfGroup.add(sp);
    mistPlumes.push({
      sprite: sp,
      mat: spMat,
      sx: src.x + ox,
      sy: src.y,
      sz: src.z + oz,
      climb: src.climb * (0.75 + mistRnd() * 0.42),
      driftX: (mistRnd() - 0.5) * 26,
      driftZ: 10 + mistRnd() * 24,
      baseScale,
      spd: 0.12 + mistRnd() * 0.12,
      t: mistRnd(),
    });
  }

  // 5) 900 颗瀑布撞石飞溅阳光水花粒子（集中于巨瀑岩台与谷底冲击区，壮观而不糊屏！）
  const SPRAY_N = 900;
  const sprayPos = new Float32Array(SPRAY_N * 3);
  const sprayVel = new Float32Array(SPRAY_N * 3);
  const sprayLife = new Float32Array(SPRAY_N);
  const sprayOrigin = new Uint8Array(SPRAY_N);
  const sprayOrigins = [
    [cx, 196, cz + 68, 102, 34, 42],
    [cx, 100, cz + 92, 128, 42, 52],
    [cx, -58, cz + 114, 168, 56, 62],
    [cx - 154, 128, cz + 68, 58, 30, 38],
    [cx + 158, 134, cz + 68, 60, 30, 38],
    [238, -58, 125, 76, 36, 44],
  ];
  const spRnd = mulberry32(8831);
  const resetSpray = (i, randAge) => {
    const oi = i % sprayOrigins.length;
    sprayOrigin[i] = oi;
    const o = sprayOrigins[oi];
    const px = o[0] + (spRnd() - 0.5) * o[3] * 2;
    const py = o[1] + (spRnd() - 0.5) * 12;
    const pz = o[2] + (spRnd() - 0.5) * 24;
    const vx = (spRnd() - 0.5) * 42;
    const vy = o[4] * (0.55 + spRnd() * 0.95);
    const vz = o[5] * (0.45 + spRnd() * 0.85);
    const life = randAge ? spRnd() : 0;
    const dtSim = life * 2.2;
    sprayPos[i * 3] = px + vx * dtSim;
    sprayPos[i * 3 + 1] = py + vy * dtSim - 0.5 * 22 * dtSim * dtSim;
    sprayPos[i * 3 + 2] = pz + vz * dtSim;
    sprayVel[i * 3] = vx;
    sprayVel[i * 3 + 1] = vy - 22 * dtSim;
    sprayVel[i * 3 + 2] = vz;
    sprayLife[i] = life;
  };
  for (let i = 0; i < SPRAY_N; i++) resetSpray(i, true);

  const sprayGeo = new THREE.BufferGeometry();
  const sprayPosAttr = new THREE.BufferAttribute(sprayPos, 3);
  sprayGeo.setAttribute('position', sprayPosAttr);
  const sprayPointsMat = new THREE.PointsMaterial({
    map: sprayTex,
    color: 0xffffff,
    size: 6.4,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayPointsMat);
  wfGroup.add(sprayPoints);

  // 6) 332 米瀑布崖巅矗立超巨大“五教顶天大密地寺”（全图仰望云端地标）
  const summitSanctuary = buildCathedralPagoda(m, updaters);
  summitSanctuary.scale.setScalar(3.2);
  summitSanctuary.position.set(cx, 332, cz - 58);
  wfGroup.add(summitSanctuary);

  // 7) 横跨整座大峡谷水雾的 640 米巨型双层阳光彩虹拱
  const rbGeo = new THREE.TorusGeometry(315, 16.5, 8, 64, Math.PI);
  const rbMat = new THREE.MeshBasicMaterial({
    map: rainbowTex(),
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rainbow = new THREE.Mesh(rbGeo, rbMat);
  rainbow.position.set(cx - 18, 28, cz + 255);
  rainbow.rotation.y = 0.22;
  wfGroup.add(rainbow);

  const rbOuterGeo = new THREE.TorusGeometry(355, 11.5, 8, 64, Math.PI);
  const rbOuterMat = new THREE.MeshBasicMaterial({
    map: rainbowTex(),
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rainbowOuter = new THREE.Mesh(rbOuterGeo, rbOuterMat);
  rainbowOuter.position.set(cx - 18, 28, cz + 270);
  rainbowOuter.rotation.y = 0.22;
  wfGroup.add(rainbowOuter);

  // 8) 严格避让全部路面的双层清晰阳光云海！
  //    每一团云都会通过 roadClear 严格校验：绝不贴在路面或弯道视线里，只在深谷下方与远山腹地翻涌！
  const midCloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe6f7ff,
    emissiveIntensity: 0.38,
    roughness: 0.92,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
  });
  const deepCloudMat = new THREE.MeshStandardMaterial({
    color: 0xf6fcff,
    emissive: 0xd4f0ff,
    emissiveIntensity: 0.34,
    roughness: 0.95,
    transparent: true,
    opacity: 0.84,
  });
  const cloudRnd = mulberry32(9912);
  const cloudBanks = [];
  const cloudDebugMeta = [];

  // 第一层：峡谷中腰翻涌白云（y = 66m .. 94m），严格要求距任何道路水平 >= 92m 或低于路面 >= 30m！
  let placedMid = 0;
  for (let tries = 0; tries < 280 && placedMid < 52; tries++) {
    const ang = cloudRnd() * Math.PI * 2;
    const dist = 110 + cloudRnd() * 440;
    const bx = -10 + Math.cos(ang) * dist * 1.12;
    const bz = -220 + Math.sin(ang) * dist * 1.05;
    const by = 66 + cloudRnd() * 28;
    // 校验中心与左右漂移包络都远离路面视线
    if (!roadClear(bx, by, bz, 92, 30)) continue;
    if (!roadClear(bx - 42, by, bz, 78, 28) || !roadClear(bx + 42, by, bz, 78, 28)) continue;
    const bank = new THREE.Group();
    bank.position.set(bx, by, bz);
    const puffs = 2 + (placedMid % 3);
    for (let p = 0; p < puffs; p++) {
      const rx = 34 + cloudRnd() * 42;
      const ry = 9 + cloudRnd() * 8;
      const rz = 30 + cloudRnd() * 38;
      const pf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), midCloudMat);
      pf.position.set((p - 1) * 28, (cloudRnd() - 0.5) * 4.5, (cloudRnd() - 0.5) * 24);
      pf.scale.set(rx, ry, rz);
      bank.add(pf);
    }
    wfGroup.add(bank);
    cloudBanks.push({ grp: bank, baseX: bx, baseY: by, spd: 0.10 + cloudRnd() * 0.12, ph: cloudRnd() * Math.PI * 2 });
    cloudDebugMeta.push({ x: bx, y: by, z: bz, layer: 'mid' });
    placedMid++;
  }

  // 第二层：谷底深渊翻涌云海（y = -52m .. -16m，远低于全图最低路面 +24m，衬托无底悬崖绝不遮路！）
  for (let i = 0; i < 64; i++) {
    const ang = cloudRnd() * Math.PI * 2;
    const dist = cloudRnd() * 410;
    const bx = -12 + Math.cos(ang) * dist * 1.05;
    const bz = -195 + Math.sin(ang) * dist * 1.12;
    const by = -52 + cloudRnd() * 36;
    const bank = new THREE.Group();
    bank.position.set(bx, by, bz);
    const puffs = 2 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const rx = 48 + cloudRnd() * 58;
      const ry = 12 + cloudRnd() * 10;
      const rz = 44 + cloudRnd() * 52;
      const pf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), deepCloudMat);
      pf.position.set((p - 1) * 38, (cloudRnd() - 0.5) * 5.5, (cloudRnd() - 0.5) * 30);
      pf.scale.set(rx, ry, rz);
      bank.add(pf);
    }
    wfGroup.add(bank);
    cloudBanks.push({ grp: bank, baseX: bx, baseY: by, spd: 0.12 + cloudRnd() * 0.14, ph: cloudRnd() * Math.PI * 2 });
    cloudDebugMeta.push({ x: bx, y: by, z: bz, layer: 'deep' });
  }
  track.cloudDebugMeta = cloudDebugMeta;

  let wt = 0;
  updaters.push((dt) => {
    const cdt = Math.min(dt, 0.05);
    wt += cdt;
    wfTexDeep.offset.y += cdt * 1.65;
    wfTexFoam.offset.y += cdt * 2.55;
    wfTexSpark.offset.y += cdt * 3.45;
    rbMat.opacity = 0.50 + Math.sin(wt * 0.85) * 0.10;
    rbOuterMat.opacity = 0.22 + Math.sin(wt * 0.85 + 1.0) * 0.06;

    for (const br of boilRings) {
      const p = (wt * 0.9 + br.ph) % 1;
      const sc = 0.65 + p * 0.72;
      br.mesh.scale.set(sc, sc, 1);
      br.mesh.rotation.z = wt * 0.4 + br.ph;
    }

    for (const mp of mistPlumes) {
      mp.t = (mp.t + cdt * mp.spd) % 1;
      const p = mp.t;
      mp.sprite.position.set(
        mp.sx + mp.driftX * p + Math.sin(wt * 0.9 + mp.sy) * 5,
        mp.sy + mp.climb * p,
        mp.sz + mp.driftZ * p,
      );
      const sc = mp.baseScale * (0.68 + p * 0.95);
      mp.sprite.scale.set(sc * 1.38, sc * 0.92, 1);
      const alpha = p < 0.18 ? (p / 0.18) : Math.pow(1 - (p - 0.18) / 0.82, 1.2);
      mp.mat.opacity = Math.max(0, Math.min(0.24, alpha * 0.24));
    }

    for (let i = 0; i < SPRAY_N; i++) {
      sprayLife[i] += cdt * 0.48;
      if (sprayLife[i] >= 1) {
        resetSpray(i, false);
      } else {
        sprayVel[i * 3 + 1] -= 22 * cdt;
        sprayPos[i * 3] += sprayVel[i * 3] * cdt;
        sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * cdt;
        sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * cdt;
      }
    }
    sprayPosAttr.needsUpdate = true;

    for (const cb of cloudBanks) {
      cb.grp.position.x = cb.baseX + Math.sin(wt * cb.spd + cb.ph) * 16;
      cb.grp.position.y = cb.baseY + Math.cos(wt * cb.spd * 0.8 + cb.ph) * 2.2;
    }
  });

  parent.add(wfGroup);
}

// ---------- 东岸翡翠巨莲浅潭 + 可直接开车驰骋的大荷花 + 宽阔跨瀑大石拱桥 ----------
function buildLotusCausewayAndGrandBridge(parent, track, m, updaters) {
  if (!Array.isArray(track.lotusPads)) track.lotusPads = [];

  // 1) 东岸阳光翡翠巨莲浅潭（水面在 y = 22.2m，潭底 y = 15.0m，开阔清澈）
  const poolMat = new THREE.MeshPhysicalMaterial({
    color: 0x16cbd8,
    emissive: 0x074d62,
    emissiveIntensity: 0.24,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
  });
  const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(248, 232, 3.2, 40), poolMat);
  poolWater.position.set(455, 22.2, 45);
  parent.add(poolWater);
  const poolBasin = new THREE.Mesh(new THREE.CylinderGeometry(242, 165, 110, 28), m.cliffRock);
  poolBasin.position.set(455, -34.0, 45);
  parent.add(poolBasin);

  // 2) 巨型可通行大荷花（沿东岸翡翠潭主路 + 中央巨瀑穿心密道前半段铺满超大荷叶与盛开粉金巨莲）
  const padGeo = new THREE.CylinderGeometry(1, 0.94, 0.72, 24);
  const rimGeo = new THREE.TorusGeometry(0.96, 0.08, 6, 24);
  const stemGeo = new THREE.CylinderGeometry(0.18, 0.26, 1, 8);
  const lotusSpecs = [];

  const s = {};
  for (let d = 0; d < track.length; d += 38) {
    track.sample(d, s);
    if (s.x > 460 && s.x < 605 && s.z > -150 && s.z < 265) {
      lotusSpecs.push({ x: s.x, y: s.y - 0.18, z: s.z, r: 22.5, hasBlossom: true });
    }
  }
  const wfBranch = track.branches?.find((b) => b.id === 'branch_waterfall_core');
  if (wfBranch) {
    for (let d = 32; d < wfBranch.length * 0.44; d += 36) {
      const sp = wfBranch.sample(d, s);
      lotusSpecs.push({ x: sp.x, y: sp.y - 0.18, z: sp.z, r: 20.5, hasBlossom: true });
    }
  }
  const extraPads = [
    [472, 23.2, 168, 26], [428, 23.2, 82, 28], [356, 23.2, 24, 24],
    [438, 23.2, -32, 25], [372, 23.2, -88, 24], [505, 23.2, 42, 24],
    [396, 23.2, 184, 22], [326, 23.2, 118, 22], [488, 23.2, -98, 23],
  ];
  for (const [x, y, z, r] of extraPads) {
    lotusSpecs.push({ x, y, z, r, hasBlossom: true });
  }

  const blossomMeshes = [];
  for (let i = 0; i < lotusSpecs.length; i++) {
    const ls = lotusSpecs[i];
    const g = new THREE.Group();
    g.position.set(ls.x, ls.y, ls.z);
    const leaf = new THREE.Mesh(padGeo, m.lotusLeaf);
    leaf.scale.set(ls.r, 1, ls.r);
    leaf.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeo, m.lotusLeaf);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(ls.r, ls.r, 1.8);
    rim.position.y = 0.25;
    const stemH = 82;
    const stem = new THREE.Mesh(stemGeo, m.lotusStem);
    stem.scale.set(ls.r * 0.45, stemH, ls.r * 0.45);
    stem.position.y = -stemH * 0.5;
    g.add(leaf, rim, stem);

    if (ls.hasBlossom) {
      const flw = new THREE.Group();
      const ang = i * 1.45;
      const off = ls.r * 0.76;
      flw.position.set(Math.cos(ang) * off, 0.55, Math.sin(ang) * off);
      const petals = 10;
      const pGeo = new THREE.ConeGeometry(1.45, 4.2, 5);
      for (let p = 0; p < petals; p++) {
        const pa = (p / petals) * Math.PI * 2;
        const pm = new THREE.Mesh(pGeo, m.lotusPink);
        pm.position.set(Math.cos(pa) * 1.8, 1.4, Math.sin(pa) * 1.8);
        pm.rotation.z = -Math.cos(pa) * 0.65;
        pm.rotation.x = Math.sin(pa) * 0.65;
        flw.add(pm);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), m.gold);
      core.position.y = 1.6;
      flw.add(core);
      g.add(flw);
      blossomMeshes.push({ mesh: flw, ph: i * 0.9 });
    }

    parent.add(g);
    track.lotusPads.push({ x: ls.x, z: ls.z, y: ls.y + 0.38, r: ls.r * 0.98 });
  }

  // 3) 宽阔宏伟的跨大峡谷巨瀑石拱桥高耸桥墩与双侧拱券（桥宽 22.5 米，正对超级大瀑布与双彩虹）
  const bridgeStep = 42;
  const pierGeo = new THREE.BoxGeometry(5.8, 195, track.halfW * 2 + 2.8);
  const archGeo = new THREE.TorusGeometry(20.5, 2.6, 8, 18, Math.PI);
  for (let d = 0; d < track.length; d += bridgeStep) {
    track.sample(d, s);
    if (!(s.x > -465 && s.x < -290 && s.z > 10 && s.z < 285)) continue;
    const bg = new THREE.Group();
    bg.position.set(s.x, s.y, s.z);
    bg.rotation.y = s.hd;
    const pier = new THREE.Mesh(pierGeo, m.stonePier);
    pier.position.set(0, -100.0, 0);
    pier.castShadow = true;
    bg.add(pier);
    for (const sx of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, m.limestone);
      arch.position.set(sx * (track.halfW * 0.74), -22.5, bridgeStep * 0.5);
      arch.rotation.y = Math.PI / 2;
      bg.add(arch);
      const lanternP = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 3.8, 6), m.limestone);
      lanternP.position.set(sx * (track.halfW + 0.65), 1.9, 0);
      const lanternTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), m.gold);
      lanternTop.position.set(sx * (track.halfW + 0.65), 4.1, 0);
      bg.add(lanternP, lanternTop);
    }
    parent.add(bg);
  }

  let lt = 0;
  updaters.push((dt) => {
    lt += dt;
    for (const b of blossomMeshes) {
      b.mesh.rotation.y = Math.sin(lt * 0.9 + b.ph) * 0.14;
      b.mesh.scale.setScalar(0.96 + Math.sin(lt * 1.8 + b.ph) * 0.05);
    }
  });
}

// ---------- 纯视觉清晰导视（地面箭标 + 路边发光灯笼 + 北巅与东西盘山 100% 实心靠山岩壁，零文字、零穿模） ----------
function buildRoadWayfindingAndMountainWall(parent, track, m, updaters) {
  const chevMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  const shortChevMat = new THREE.MeshBasicMaterial({
    color: 0x38f2c2,
    transparent: true,
    opacity: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  const finalWfChevMat = new THREE.MeshBasicMaterial({
    color: 0x32f4ff,
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  const makeChevronMesh = (mat, scale = 1) => {
    const grp = new THREE.Group();
    const armGeo = new THREE.PlaneGeometry(3.6 * scale, 1.12 * scale);
    const lArm = new THREE.Mesh(armGeo, mat);
    lArm.rotation.x = -Math.PI / 2;
    lArm.rotation.z = -0.62;
    lArm.position.set(-1.2 * scale, 0.16, -0.3 * scale);
    const rArm = new THREE.Mesh(armGeo, mat);
    rArm.rotation.x = -Math.PI / 2;
    rArm.rotation.z = 0.62;
    rArm.position.set(1.2 * scale, 0.16, -0.3 * scale);
    grp.add(lArm, rArm);
    return grp;
  };

  const s = {};
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const canyonCx = 0, canyonCz = -210;

  // 1) 主路全程每隔 72 米镶嵌高对比暖金石箭标 + 安全路沿立高亮灯笼
  for (let d = 36; d < track.length - 18; d += 72) {
    track.sample(d, s);
    const ch = makeChevronMesh(chevMat, 1.42);
    ch.position.set(s.x, s.y, s.z);
    ch.rotation.y = s.hd;
    parent.add(ch);
  }
  for (let d = 24; d < track.length - 16; d += 56) {
    track.sample(d, s);
    const onBridge = !!(track.bridge?.[s.i]);
    if (onBridge) continue;
    const dPos = Math.hypot(s.x + s.rx * 25 - canyonCx, s.z + s.rz * 25 - canyonCz);
    const dNeg = Math.hypot(s.x - s.rx * 25 - canyonCx, s.z - s.rz * 25 - canyonCz);
    const outSign = dPos > dNeg ? 1 : -1;
    const sides = s.y > 120 ? [outSign] : [-1, 1];
    for (const sx of sides) {
      const off = track.halfW + 1.85;
      const lx = s.x + s.rx * sx * off;
      const lz = s.z + s.rz * sx * off;
      const lg = new THREE.Group();
      lg.position.set(lx, s.y, lz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 4.0, 6), m.limestone);
      post.position.y = 2.0;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.8, 6), m.redWood);
      cap.position.y = 4.5;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.56, 8, 6), glowMat);
      orb.position.y = 3.8;
      lg.add(post, cap, orb);
      parent.add(lg);
    }
  }

  // 2) 分支地面发光石箭标：两条点间抄近道用翡翠绿，最后一圈中央巨瀑穿心路用耀眼青蓝
  for (const br of track.branches || []) {
    const isWfCore = br.id === 'branch_waterfall_core';
    const matUse = isWfCore ? finalWfChevMat : shortChevMat;
    const scUse = isWfCore ? 1.48 : 1.12;
    const step = isWfCore ? 44 : 48;
    for (let bd = 16; bd < br.length - 14; bd += step) {
      const sp = br.sample(bd, s);
      const ch = makeChevronMesh(matUse, scUse);
      ch.position.set(sp.x, sp.y, sp.z);
      ch.rotation.y = sp.hd;
      parent.add(ch);
    }
  }

  // 3) 北巅 166 米单边悬崖石路 + 东西盘山爬升外侧：堆叠高耸【100% 实心】山体峭壁巨石壁（绝不压任何支路！）
  const tmpBr = {};
  for (let f = 0.28; f <= 0.76; f += 0.009) {
    track.sample(f * track.length, s);
    if (s.y < 62) continue;
    const dPos = Math.hypot(s.x + s.rx * 25 - canyonCx, s.z + s.rz * 25 - canyonCz);
    const dNeg = Math.hypot(s.x - s.rx * 25 - canyonCx, s.z - s.rz * 25 - canyonCz);
    const outSign = dPos > dNeg ? 1 : -1;
    const isSummit = s.y > 125;
    const offsetOut = track.halfW + (isSummit ? 19.5 : 22.0);
    const wx = s.x + s.rx * outSign * offsetOut;
    const wz = s.z + s.rz * outSign * offsetOut;
    let tooClose = false;
    for (const kp of track.keyPoints || []) {
      if (Math.hypot(wx - kp.x, wz - kp.z) < 36) { tooClose = true; break; }
    }
    if (!tooClose) {
      for (const br of track.branches || []) {
        for (let bd = 0; bd < br.length; bd += 14) {
          const bs = br.sample(bd, tmpBr);
          if (Math.hypot(wx - bs.x, wz - bs.z) < br.halfW + 20) { tooClose = true; break; }
        }
        if (tooClose) break;
      }
    }
    if (tooClose) continue;

    const wallRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), m.cliffRock);
    const hScale = (isSummit ? 38 : 30) + Math.sin(f * 52) * 8;
    wallRock.position.set(wx, s.y + hScale * 0.38 - 6, wz);
    wallRock.scale.set(18.5, hScale, 20.0);
    wallRock.rotation.y = s.hd + f * 3.1;
    wallRock.castShadow = true;
    wallRock.receiveShadow = true;
    parent.add(wallRock);
    const mossCap = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.48), m.cliffMoss);
    mossCap.position.set(wx, s.y + hScale * 0.92 - 4, wz);
    mossCap.scale.set(15.6, 5.8, 16.8);
    parent.add(mossCap);

    track.solidObstacles.push({
      x: wx,
      z: wz,
      r: isSummit ? 16.2 : 16.5,
      yMin: s.y - 28,
      yMax: s.y + hScale + 14,
    });
  }

  let wt = 0;
  updaters.push((dt) => {
    wt += dt;
    const isFinal = !!track.isFinalWaterfallLap;
    chevMat.opacity = (isFinal ? 0.36 : 0.78) + Math.sin(wt * 3.2) * 0.12;
    shortChevMat.opacity = (isFinal ? 0.34 : 0.78) + Math.sin(wt * 4.0 + 1.2) * 0.12;
    finalWfChevMat.opacity = (isFinal ? 0.90 : 0.28) + Math.sin(wt * 6.2) * (isFinal ? 0.10 : 0.08);
  });
}

// ---------- 路过并会被吓跑躲闪的诸多僧人（五教服饰 + 精致多部件关节动作） ----------
function buildMonkModel(variant, m) {
  const root = new THREE.Group();
  const skinMat = M('mskin', { color: 0xedb98a, roughness: 0.72 });
  const robePalettes = [
    { main: 0xe66f14, trim: 0xffc83d, type: 'buddhist' }, // 佛教橘黄袈裟光头僧人
    { main: 0x26598f, trim: 0xf4f0e4, type: 'taoist' },   // 道教青蓝道袍拂尘道士
    { main: 0x8f2222, trim: 0xf6eedb, type: 'friar' },    // 基督教暗红白袍十字修士
    { main: 0xf08c24, trim: 0xd93622, type: 'sadhu' },    // 印度教橙红头巾苦行僧
    { main: 0xf4f2eb, trim: 0x169aa8, type: 'elder' },    // 伊斯兰白袍青纹长老
  ];
  const pal = robePalettes[variant % robePalettes.length];
  const robeMat = M(`mrobe-${variant % 5}`, { color: pal.main, roughness: 0.78 });
  const trimMat = M(`mtrim-${variant % 5}`, { color: pal.trim, roughness: 0.65 });
  const darkHair = M('mhair', { color: 0x1f1a17, roughness: 0.85 });
  const shoeMat = M('mshoe', { color: 0x2a211c, roughness: 0.9 });

  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);

  // 下摆长袍与上半身躯干
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.96, 10), robeMat);
  skirt.position.y = -0.32;
  skirt.castShadow = true;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.28, 0.62, 10), robeMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  // 斜披袈裟带 / 腰带装饰
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.065, 6, 14), trimMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.08;
  const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.075, 6, 12), trimMat);
  shawl.position.y = 0.44;
  shawl.rotation.set(0.62, 0.2, 0.48);
  body.add(skirt, torso, sash, shawl);

  // 头部（按教派区分光头、发髻、兜帽、头巾、礼拜帽）
  const head = new THREE.Group();
  head.position.y = 0.86;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
  skull.castShadow = true;
  head.add(skull);
  // 眉眼
  const eyeMat = M('meye', { color: 0x161414, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
    eye.position.set(sx * 0.075, 0.03, 0.195);
    head.add(eye);
  }
  if (pal.type === 'buddhist') {
    // 佛珠挂脖
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), m.gold);
      bead.position.set(Math.cos(a) * 0.20, -0.22, Math.sin(a) * 0.18 + 0.04);
      head.add(bead);
    }
  } else if (pal.type === 'taoist') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.228, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), darkHair);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), darkHair);
    bun.position.y = 0.25;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.30, 5), m.gold);
    pin.rotation.z = Math.PI / 2;
    pin.position.y = 0.25;
    head.add(hair, bun, pin);
  } else if (pal.type === 'friar') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.38, 10), robeMat);
    hood.position.set(0, 0.14, -0.05);
    hood.rotation.x = -0.22;
    head.add(hood);
  } else if (pal.type === 'sadhu') {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.10, 8, 12), trimMat);
    turban.rotation.x = Math.PI / 2;
    turban.position.y = 0.14;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 7), darkHair);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.16, 0.12);
    head.add(turban, beard);
  } else {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 12), trimMat);
    cap.position.y = 0.18;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.20, 7), m.marble);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.15, 0.12);
    head.add(cap, beard);
  }
  body.add(head);

  // 左右摆动腿脚
  const makeLeg = (sx) => {
    const lg = new THREE.Group();
    lg.position.set(sx * 0.13, -0.68, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 7), robeMat);
    calf.position.y = -0.18;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), shoeMat);
    foot.position.set(0, -0.38, 0.05);
    lg.add(calf, foot);
    return lg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  // 左右摆动双臂 + 特色法器（锡杖 / 拂尘 / 十字架 / 经卷）
  const makeArm = (sx) => {
    const ag = new THREE.Group();
    ag.position.set(sx * 0.34, 0.56, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.52, 8), robeMat);
    sleeve.position.y = -0.24;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), skinMat);
    hand.position.y = -0.52;
    ag.add(sleeve, hand);
    return ag;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  if (pal.type === 'buddhist' || pal.type === 'sadhu') {
    // 禅杖 / 锡杖
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.05, 6), m.gold);
    staff.position.set(0, -0.2, 0.12);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 12), m.gold);
    ring.position.set(0, 0.90, 0.12);
    rightArm.add(staff, ring);
  } else if (pal.type === 'taoist') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.65, 6), m.darkWood);
    handle.position.set(0, -0.52, 0.24);
    handle.rotation.x = Math.PI * 0.35;
    const whisk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 8), m.marble);
    whisk.position.set(0, -0.44, 0.58);
    whisk.rotation.x = Math.PI * 0.45;
    rightArm.add(handle, whisk);
  } else if (pal.type === 'friar') {
    const cr = makeCross(m.gold, 0.62, 0.36, 0.06);
    cr.position.set(0, -0.50, 0.22);
    rightArm.add(cr);
  }
  body.add(leftArm, rightArm);

  // 惊慌时头顶冒出的红色感叹条/惊吓光刺
  const shockGrp = new THREE.Group();
  shockGrp.position.y = 1.42;
  shockGrp.visible = false;
  const spkMat = M('mshock', { color: 0xffd23a, emissive: 0xff8800, emissiveIntensity: 0.7 });
  for (let k = -1; k <= 1; k++) {
    const spk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 5), spkMat);
    spk.position.set(k * 0.22, 0.12, 0);
    spk.rotation.z = -k * 0.45;
    shockGrp.add(spk);
  }
  body.add(shockGrp);

  root.scale.setScalar(1.38);
  return { root, body, head, leftLeg, rightLeg, leftArm, rightArm, shockGrp };
}

function buildWanderingMonks(parent, track, m, rnd, updaters) {
  const monks = [];
  const totalMonks = 48;
  const s = {};
  for (let i = 0; i < totalMonks; i++) {
    const onBranch = i >= 38 && track.branches?.length;
    const seg = onBranch ? track.branches[i % track.branches.length] : track;
    const d = ((i * 0.023 + rnd() * 0.015) % 0.96 + 0.02) * seg.length;
    const sideSign = i % 2 === 0 ? 1 : -1;
    const baseLat = sideSign * (seg.halfW * (0.48 + rnd() * 0.34));
    const dir = rnd() > 0.4 ? 1 : -1;
    const rig = buildMonkModel(i, m);
    seg.sample(d, s);
    const wx = s.x + s.rx * baseLat;
    const wz = s.z + s.rz * baseLat;
    const wy = s.y + baseLat * Math.sin(s.bank);
    rig.root.position.set(wx, wy, wz);
    parent.add(rig.root);
    monks.push({
      seg,
      rig,
      d,
      lat: baseLat,
      homeLat: baseLat,
      dir,
      walkSpeed: 2.2 + rnd() * 1.4,
      panicT: 0,
      dodgeSign: sideSign,
      jumpVel: 0,
      jumpY: 0,
      phase: rnd() * Math.PI * 2,
      wx,
      wy,
      wz,
    });
  }

  let mt = 0;
  updaters.push((dt, _time, _camPos, racers) => {
    mt += dt;
    const hasRacers = Array.isArray(racers) && racers.length > 0;
    for (let i = 0; i < monks.length; i++) {
      const mk = monks[i];
      // 检测有没有高速冲过来的赛车
      let threatDist2 = 1e9;
      let threatX = 0, threatZ = 0;
      if (hasRacers) {
        for (let r = 0; r < racers.length; r++) {
          const rc = racers[r];
          if (!rc) continue;
          const dx = rc.x - mk.wx;
          const dz = rc.z - mk.wz;
          const d2 = dx * dx + dz * dz;
          if (d2 < threatDist2) {
            threatDist2 = d2;
            threatX = rc.x;
            threatZ = rc.z;
          }
        }
      }
      if (threatDist2 < 34 * 34) {
        if (mk.panicT <= 0.1) {
          mk.jumpVel = 5.2; // 吓得原地跳起来
        }
        mk.panicT = 1.6;
        // 往远离来车的路外沿狂躲（但不跑出石板桥边掉下去）
        const spNow = mk.seg.sample(mk.d, s);
        const carLat = (threatX - spNow.x) * spNow.rx + (threatZ - spNow.z) * spNow.rz;
        mk.dodgeSign = mk.lat >= carLat ? 1 : -1;
      } else if (mk.panicT > 0) {
        mk.panicT = Math.max(0, mk.panicT - dt);
      }

      const isPanic = mk.panicT > 0;
      const spd = isPanic ? mk.walkSpeed * 2.8 : mk.walkSpeed;
      mk.d += mk.dir * spd * dt;
      if (mk.seg === track) {
        mk.d = ((mk.d % mk.seg.length) + mk.seg.length) % mk.seg.length;
      } else if (mk.d < 8 || mk.d > mk.seg.length - 8) {
        mk.dir = -mk.dir;
        mk.d = clamp(mk.d, 8, mk.seg.length - 8);
      }

      const maxLat = mk.seg.halfW - 1.1;
      const targetLat = isPanic ? clamp(mk.dodgeSign * maxLat, -maxLat, maxLat) : mk.homeLat;
      mk.lat += (targetLat - mk.lat) * Math.min(1, dt * (isPanic ? 5.5 : 1.4));

      if (mk.jumpY > 0 || mk.jumpVel > 0) {
        mk.jumpVel -= 18 * dt;
        mk.jumpY += mk.jumpVel * dt;
        if (mk.jumpY <= 0) { mk.jumpY = 0; mk.jumpVel = 0; }
      }

      const sp = mk.seg.sample(mk.d, s);
      mk.wx = sp.x + sp.rx * mk.lat;
      mk.wz = sp.z + sp.rz * mk.lat;
      mk.wy = sp.y + mk.lat * Math.sin(sp.bank);
      mk.rig.root.position.set(mk.wx, mk.wy + mk.jumpY, mk.wz);

      const walkHd = mk.dir > 0 ? sp.hd : sp.hd + Math.PI;
      mk.rig.root.rotation.y = isPanic
        ? Math.atan2(mk.wx - threatX, mk.wz - threatZ)
        : walkHd;

      // 步态与惊慌挥臂动作
      const cadence = isPanic ? 16.5 : 6.2;
      const sw = Math.sin(mt * cadence + mk.phase);
      mk.rig.leftLeg.rotation.x = sw * (isPanic ? 0.78 : 0.45);
      mk.rig.rightLeg.rotation.x = -sw * (isPanic ? 0.78 : 0.45);
      if (isPanic) {
        // 惊慌高举双臂乱挥 + 猛回头看车
        mk.rig.leftArm.rotation.x = -2.4 + sw * 0.55;
        mk.rig.rightArm.rotation.x = -2.4 - sw * 0.55;
        mk.rig.leftArm.rotation.z = 0.45;
        mk.rig.rightArm.rotation.z = -0.45;
        mk.rig.head.rotation.y = Math.sin(mt * 14 + mk.phase) * 0.65;
        mk.rig.body.rotation.x = 0.22;
        mk.rig.shockGrp.visible = true;
      } else {
        mk.rig.leftArm.rotation.x = -sw * 0.38;
        mk.rig.rightArm.rotation.x = sw * 0.34;
        mk.rig.leftArm.rotation.z = 0;
        mk.rig.rightArm.rotation.z = 0;
        mk.rig.head.rotation.y = Math.sin(mt * 1.4 + mk.phase) * 0.16;
        mk.rig.body.rotation.x = 0;
        mk.rig.shockGrp.visible = false;
      }
      mk.rig.body.position.y = 1.05 + Math.abs(sw) * (isPanic ? 0.14 : 0.05);
    }
  });
}

// ---------- 六个双路线动态打卡点位（前几圈 4 个外环山路金光点，最后一圈切换 2 个瀑布穿心青蓝点，零文字浮牌） ----------
function buildKeyPoints(parent, track, mapCfg, groundAt, m, updaters) {
  const defs = mapCfg?.keyPoints || [];
  const keyPoints = [];
  const GOLD = new THREE.Color(0xffc420);
  const CYAN = new THREE.Color(0x2ef2ff);
  const JADE = new THREE.Color(0x28ff8c);

  const sTmp = {};
  for (let idx = 0; idx < defs.length; idx++) {
    const def = defs[idx];
    const seg = def.branch
      ? (track.branches?.find((b) => b.id === def.branch) || track)
      : track;
    const d = ((def.f || 0) % 1) * seg.length;
    const sp = seg.sample(d, sTmp);
    const lat = def.lat || 0;
    const x = sp.x + sp.rx * lat;
    const z = sp.z + sp.rz * lat;
    const y = sp.y;
    const isFinalPhase = def.phase === 'final';
    const baseCol = isFinalPhase ? CYAN : GOLD;

    let shrine = null;
    if (def.kind === 'cathedral_pagoda') shrine = buildCathedralPagoda(m, updaters);
    else if (def.kind === 'mosque_taoist') shrine = buildMosqueTaoist(m, updaters);
    else if (def.kind === 'hindu_belfry') shrine = buildHinduBelfry(m, updaters);
    else if (def.kind === 'lotus_mosque_bagua') shrine = buildLotusMosqueBagua(m, updaters);
    else if (def.kind === 'five_faith_arch') shrine = buildFiveFaithArch(m, updaters);

    if (def.kind === 'waterfall_grotto_beacon') {
      // 巨瀑穿心台：路两侧立双座金色莲花圣柱，绝不挡道且实心防穿模
      const grottoGate = new THREE.Group();
      grottoGate.position.set(x, y, z);
      grottoGate.rotation.y = sp.hd;
      const span = seg.halfW + 5.2;
      for (const sx of [-1, 1]) {
        const colBase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 18, 10), m.stonePier);
        colBase.position.set(sx * span, -6.5, 0);
        const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 14, 10), m.gold);
        colShaft.position.set(sx * span, 7.5, 0);
        const dome = makeOnionDome(m.turquoiseDome, m.gold, 2.1, 3.6);
        dome.position.set(sx * span, 14.5, 0);
        grottoGate.add(colBase, colShaft, dome);
        track.solidObstacles.push({
          x: x + sp.rx * (sx * span),
          z: z + sp.rz * (sx * span),
          r: 2.3,
          yMin: y - 16,
          yMax: y + 26,
        });
      }
      parent.add(grottoGate);
    } else if (shrine) {
      if (def.kind === 'five_faith_arch') {
        shrine.position.set(x, y - 0.5, z);
        shrine.rotation.y = sp.hd;
        parent.add(shrine);
        for (const sx of [-1, 1]) {
          track.solidObstacles.push({
            x: x + sp.rx * (sx * 15.8),
            z: z + sp.rz * (sx * 15.8),
            r: 2.6,
            yMin: y - 14,
            yMax: y + 32,
          });
        }
      } else {
        let side = def.side || 1;
        const off = def.offset || 32;
        const solidR = def.solidR || 14.5;
        const hitsAnyRoad = (cx0, cz0) => {
          for (const br of track.branches || []) {
            for (let bd = 0; bd < br.length; bd += 12) {
              const bs = br.sample(bd, sTmp);
              if (Math.hypot(cx0 - bs.x, cz0 - bs.z) < solidR + br.halfW + 2.5) return true;
            }
          }
          return false;
        };
        let bx = x + sp.rx * side * off;
        let bz = z + sp.rz * side * off;
        let gY = groundAt ? groundAt(bx, bz) : y;
        // 如果预设一侧刚好是深渊峭壁或者会挡住支路，自动翻到另一侧实心山体上！
        if ((groundAt && gY < y - 22) || hitsAnyRoad(bx, bz)) {
          const altX = x - sp.rx * side * off;
          const altZ = z - sp.rz * side * off;
          const altY = groundAt ? groundAt(altX, altZ) : y;
          if (!hitsAnyRoad(altX, altZ) && (hitsAnyRoad(bx, bz) || altY > gY + 12)) {
            side = -side;
            bx = altX;
            bz = altZ;
            gY = altY;
          }
        }
        const by = Math.max(y - 3.5, Math.min(y + 10, gY));
        shrine.position.set(bx, by - 1.0, bz);
        shrine.rotation.y = Math.atan2(x - bx, z - bz);
        parent.add(shrine);
        track.solidObstacles.push({
          x: bx,
          z: bz,
          r: solidR,
          yMin: by - 16,
          yMax: by + 48,
        });
      }
    }

    // 耀眼无字打卡光柱信标（前圈=金光，末圈瀑布=青蓝光，已踩=翡翠绿光）
    const gate = new THREE.Group();
    gate.position.set(x, y, z);

    const beamMat = new THREE.MeshBasicMaterial({
      color: baseCol.clone(),
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 7.2, 138, 20, 1, true), beamMat);
    beam.position.y = 69.0;
    gate.add(beam);

    const groundRingMat = new THREE.MeshBasicMaterial({
      color: baseCol.clone(),
      transparent: true,
      opacity: 0.90,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(new THREE.RingGeometry(8.0, 11.4, 36), groundRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.22;
    gate.add(groundRing);

    const haloMat = new THREE.MeshBasicMaterial({
      color: baseCol.clone(),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(9.8, 0.48, 8, 32), haloMat);
    halo.position.y = 12.0;
    halo.rotation.x = Math.PI * 0.38;
    gate.add(halo);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: baseCol.clone(),
      emissive: baseCol.clone(),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.5,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.8, 0), crystalMat);
    crystal.position.y = 15.5;
    gate.add(crystal);

    parent.add(gate);

    const kp = {
      index: idx,
      id: def.id || `kp_${idx}`,
      phase: def.phase || 'early',
      branch: def.branch || null,
      title: def.title || `关键点`,
      x,
      y,
      z,
      d,
      radius: def.radius || 30,
      active: !isFinalPhase,
      hit: false,
      setActive(isActive) {
        this.active = !!isActive;
        gate.visible = this.active;
      },
      setHit(isHit) {
        this.hit = !!isHit;
        const col = this.hit ? JADE : baseCol;
        beamMat.color.copy(col);
        beamMat.opacity = this.hit ? 0.13 : (isFinalPhase ? 0.34 : 0.26);
        groundRingMat.color.copy(col);
        haloMat.color.copy(col);
        crystalMat.color.copy(col);
        crystalMat.emissive.copy(col);
      },
    };
    gate.visible = kp.active;
    keyPoints.push(kp);

    const phase = idx * 1.3;
    let kt = 0;
    updaters.push((dt) => {
      if (!kp.active) return;
      kt += dt;
      halo.rotation.z += dt * (kp.hit ? 0.6 : 1.6);
      halo.position.y = 12.0 + Math.sin(kt * 2.2 + phase) * 1.2;
      crystal.rotation.y += dt * 1.9;
      crystal.position.y = 15.5 + Math.sin(kt * 2.8 + phase) * 1.0;
      const pulse = kp.hit ? 1.0 : (0.94 + Math.sin(kt * 4.2 + phase) * 0.09);
      groundRing.scale.setScalar(pulse);
    });
  }
  track.keyPoints = keyPoints;
}

// ---------- 起终点五教混搭牌楼（纯建筑+发车五色灯，零文字横幅） ----------
function buildMidiStartGate(parent, track, m) {
  const s = track.sample(0, {});
  const g = new THREE.Group();
  g.position.set(s.x, s.y, s.z);
  g.rotation.y = s.hd;
  const hw = track.halfW + 3.2;

  for (const sx of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 96, 3.6), m.stonePier);
    base.position.set(sx * hw, -46.5, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 12.2, 12), m.redWood);
    pillar.position.set(sx * hw, 7.6, 0);
    pillar.castShadow = true;
    const dome = makeOnionDome(m.turquoiseDome, m.gold, 2.1, 3.6);
    dome.position.set(sx * hw, 13.8, 0);
    g.add(base, pillar, dome);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 3.6, 2.2, 2.4), m.redWood);
  beam.position.y = 11.4;
  const roof = makeTaoistRoof(m, hw * 2 + 7.5, 5.8, 3.8);
  roof.position.y = 12.4;
  const rose = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), m.stainedGlass);
  rose.position.set(0, 14.5, 1.35);
  const topCross = makeCross(m.gold, 4.8, 3.0, 0.44);
  topCross.position.y = 16.2;
  g.add(beam, roof, rose, topCross);

  const lightMats = [];
  for (let i = 0; i < 5; i++) {
    const lm = new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0x110000, roughness: 0.3 });
    lightMats.push(lm);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), lm);
    bulb.position.set((i - 2) * 1.85, 9.7, 1.2);
    g.add(bulb);
  }
  parent.add(g);
  return { lightMats };
}

// ---------- 跨山路五彩风马经幡 ----------
function buildPrayerFlags(parent, track, updaters) {
  const flagCols = [0x1b75d0, 0xf7f5eb, 0xd62828, 0x2a9d5c, 0xf6b922];
  const flags = [];
  const poleMat = M('fpole', { color: 0x6f4a28, roughness: 0.9 });
  const ropeMat = M('frope', { color: 0x3a2d22, roughness: 0.95 });
  const fMats = flagCols.map((col, idx) => M(`fflag-${idx}`, { color: col, roughness: 0.72, side: THREE.DoubleSide }));

  const fracs = [0.04, 0.17, 0.30, 0.44, 0.56, 0.69, 0.82, 0.95];
  const s = {};
  for (let fi = 0; fi < fracs.length; fi++) {
    track.sample(fracs[fi] * track.length, s);
    const span = track.halfW + 3.6;
    const grp = new THREE.Group();
    grp.position.set(s.x, s.y, s.z);
    grp.rotation.y = s.hd;
    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 12.5, 6), poleMat);
      pole.position.set(sx * span, 5.2, 0);
      grp.add(pole);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, span * 2, 5), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.y = 10.2;
    grp.add(rope);
    const count = 13;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const fx = (t - 0.5) * (span * 1.88);
      const sag = Math.sin(t * Math.PI) * 1.35;
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.45), fMats[(k + fi) % fMats.length]);
      fl.position.set(fx, 9.5 - sag, 0);
      grp.add(fl);
      flags.push({ mesh: fl, phase: fi * 1.7 + k * 0.55 });
    }
    parent.add(grp);
  }
  let ft = 0;
  updaters.push((dt) => {
    ft += dt;
    for (const f of flags) {
      f.mesh.rotation.x = 0.22 + Math.sin(ft * 4.5 + f.phase) * 0.32;
    }
  });
}

// ---------- 山崖青松柏树、荒诞崖边小神龛、高空盘旋飞鸟（零文字木牌） ----------
function buildCanyonScenery(parent, track, groundAt, m, rnd, updaters, farFromRoad) {
  const trunkMat = M('mttrunk', { color: 0x6c4829, roughness: 0.92 });
  const cypressMat = M('mcypress', { color: 0x1e6b3c, roughness: 0.82 });
  const pineMat = M('mpine', { color: 0x2f8c44, roughness: 0.84 });
  const sakuraMat = M('msakura', { color: 0xffa6c4, roughness: 0.78 });
  const goldLeafMat = M('mgoldleaf', { color: 0xeeb83b, roughness: 0.8 });
  const boulderMat = M('mbould', { color: 0x6f746a, roughness: 0.95 });

  const trunkGeo = new THREE.CylinderGeometry(0.36, 0.58, 5.2, 6);
  const cypGeo = new THREE.ConeGeometry(2.2, 15.2, 7);
  const canopyGeo = new THREE.DodecahedronGeometry(4.0, 1);
  const rockGeo = new THREE.DodecahedronGeometry(3.6, 0);

  const trunks = [], cypList = [], pineList = [], sakList = [], goldList = [], rockList = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const e = new THREE.Euler();

  const farFromKeyPoints = (x, z, minR) => {
    for (const kp of track.keyPoints || []) {
      const dx = x - kp.x, dz = z - kp.z;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  };

  const cx = track.bounds.cx, cz = track.bounds.cz;
  for (let i = 0; i < 720; i++) {
    const x = cx + (rnd() - 0.5) * 2650;
    const z = cz + (rnd() - 0.5) * 2650;
    const y = groundAt(x, z);
    if (y < 6 || y > 195) continue;
    if (Math.hypot(x - 32, z + 355) < 260) continue;
    if (!farFromRoad(x, z, 8.5)) continue;
    if (!farFromKeyPoints(x, z, 42)) continue;

    const sc = 0.9 + rnd() * 1.35;
    e.set(0, rnd() * Math.PI * 2, 0);
    q.setFromEuler(e);

    const pick = rnd();
    if (pick < 0.36) {
      pos.set(x, y + 2.0 * sc, z);
      scl.set(sc * 0.72, sc * 0.88, sc * 0.72);
      m4.compose(pos, q, scl);
      trunks.push(m4.clone());
      pos.set(x, y + 7.6 * sc, z);
      scl.set(sc, sc * (1.1 + rnd() * 0.3), sc);
      m4.compose(pos, q, scl);
      cypList.push(m4.clone());
    } else if (pick < 0.84) {
      pos.set(x, y + 2.4 * sc, z);
      scl.set(sc, sc, sc);
      m4.compose(pos, q, scl);
      trunks.push(m4.clone());
      pos.set(x, y + 6.6 * sc, z);
      scl.set(sc * 1.18, sc * 0.94, sc * 1.18);
      m4.compose(pos, q, scl);
      if (pick < 0.60) pineList.push(m4.clone());
      else if (pick < 0.74) sakList.push(m4.clone());
      else goldList.push(m4.clone());
    } else {
      pos.set(x, y + 1.0 * sc, z);
      scl.set(sc * 1.45, sc * 0.85, sc * 1.2);
      m4.compose(pos, q, scl);
      rockList.push(m4.clone());
      if (Math.hypot(x - cx, z - cz) < 1150) {
        track.solidObstacles.push({
          x,
          z,
          r: 3.4 * sc,
          yMin: y - 4,
          yMax: y + 10 * sc,
        });
      }
    }
  }

  const addInst = (geo, mat, mats) => {
    if (!mats.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  };
  addInst(trunkGeo, trunkMat, trunks);
  addInst(cypGeo, cypressMat, cypList);
  addInst(canopyGeo, pineMat, pineList);
  addInst(canopyGeo, sakuraMat, sakList);
  addInst(canopyGeo, goldLeafMat, goldList);
  addInst(rockGeo, boulderMat, rockList);

  // 山脊与崖边散布 22 座荒诞宗教混搭小神龛（零文字）
  let placed = 0;
  for (let tries = 0; tries < 360 && placed < 22; tries++) {
    const x = cx + (rnd() - 0.5) * 1900;
    const z = cz + (rnd() - 0.5) * 1900;
    const y = groundAt(x, z);
    if (y < 24 || y > 175) continue;
    if (Math.hypot(x - 32, z + 355) < 275) continue;
    if (!farFromRoad(x, z, 22)) continue;
    if (!farFromKeyPoints(x, z, 54)) continue;
    const mini = buildMiniSyncreticShrine(m, placed);
    mini.position.set(x, y - 0.5, z);
    mini.rotation.y = rnd() * Math.PI * 2;
    parent.add(mini);
    track.solidObstacles.push({ x, z, r: 4.4 });
    placed++;
  }

  // 峡谷高空盘旋的阳光白鸽群
  const doveMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(2.5, 1.05);
  const doves = [];
  for (let i = 0; i < 28; i++) {
    const dGrp = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, doveMat);
    lw.position.x = -1.1;
    const rw = new THREE.Mesh(wingGeo, doveMat);
    rw.position.x = 1.1;
    dGrp.add(lw, rw);
    parent.add(dGrp);
    doves.push({
      grp: dGrp,
      lw,
      rw,
      cx: 15 + (rnd() - 0.5) * 460,
      cz: -120 + (rnd() - 0.5) * 460,
      rad: 135 + rnd() * 210,
      h: 118 + rnd() * 98,
      spd: 0.18 + rnd() * 0.14,
      ang: rnd() * Math.PI * 2,
      flap: 6.0 + rnd() * 3.0,
    });
  }
  let bt = 0;
  updaters.push((dt) => {
    bt += dt;
    for (const d of doves) {
      d.ang += dt * d.spd;
      const nx = d.cx + Math.cos(d.ang) * d.rad;
      const nz = d.cz + Math.sin(d.ang) * d.rad;
      d.grp.position.set(nx, d.h + Math.sin(bt * 1.3 + d.ang) * 5.0, nz);
      d.grp.rotation.y = -d.ang;
      const w = Math.sin(bt * d.flap + d.ang) * 0.62;
      d.lw.rotation.z = w;
      d.rw.rotation.z = -w;
    }
  });
}

// ---------- 主入口：构建整座山地大峡谷密地寺瀑布 ----------
export function buildMidiFallsProps(ctx) {
  const { track, parent, groundAt, mapCfg, rnd } = ctx;
  const m = MAT();
  const updaters = [];
  if (!Array.isArray(track.solidObstacles)) track.solidObstacles = [];
  if (!Array.isArray(track.lotusPads)) track.lotusPads = [];

  // 预采样主路与全部支路的 3D 中心点，同时用于云雾避让与树石净空，确保全程行车视野清亮无雾挡路！
  const roadSamples = [];
  const rsTmp = {};
  for (let d = 0; d < track.length; d += 12) {
    track.sample(d, rsTmp);
    roadSamples.push({ x: rsTmp.x, y: rsTmp.y, z: rsTmp.z, hw: track.halfW });
  }
  for (const br of track.branches || []) {
    for (let d = 0; d < br.length; d += 12) {
      br.sample(d, rsTmp);
      roadSamples.push({ x: rsTmp.x, y: rsTmp.y, z: rsTmp.z, hw: br.halfW });
    }
  }
  const roadClear = (x, y, z, horizPad, minBelowRoad = 28) => {
    for (let i = 0; i < roadSamples.length; i++) {
      const rs = roadSamples[i];
      const dx = x - rs.x, dz = z - rs.z;
      const lim = rs.hw + horizPad;
      if (dx * dx + dz * dz < lim * lim) {
        if (y > rs.y - minBelowRoad) return false;
      }
    }
    return true;
  };
  const farFromRoad = (x, z, minR) => {
    for (let i = 0; i < roadSamples.length; i++) {
      const rs = roadSamples[i];
      const dx = x - rs.x, dz = z - rs.z;
      const lim = rs.hw + minR;
      if (dx * dx + dz * dz < lim * lim) return false;
    }
    return true;
  };

  const { lightMats } = buildMidiStartGate(parent, track, m);
  buildColossalWaterfallAndClouds(parent, track, m, updaters, roadClear);
  buildLotusCausewayAndGrandBridge(parent, track, m, updaters);
  buildKeyPoints(parent, track, mapCfg, groundAt, m, updaters);
  buildRoadWayfindingAndMountainWall(parent, track, m, updaters);
  buildPrayerFlags(parent, track, updaters);
  buildWanderingMonks(parent, track, m, rnd, updaters);
  buildCanyonScenery(parent, track, groundAt, m, rnd, updaters, farFromRoad);

  const update = (dt, time, camPos, racers) => {
    for (let i = 0; i < updaters.length; i++) updaters[i](dt, time, camPos, racers);
  };
  if (Array.isArray(ctx.updaters)) ctx.updaters.push(update);

  return {
    lightMats,
    update,
  };
}
