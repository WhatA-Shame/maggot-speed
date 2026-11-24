import * as THREE from 'three';
import { MAX_ANISO } from './textures.js';
import { clamp, mulberry32 } from './util.js';

export const OBSTACLE_BREAK_SPEED = 36; // 约 130 公里/时以上可直接撞碎冰柱与陈年便便

const texCache = new Map();
function cachedTex(key, fn) {
  if (!texCache.has(key)) texCache.set(key, fn());
  return texCache.get(key);
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finishTex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 程序贴图 ----------
function speedBumpTex() {
  return cachedTex('ob_speedBumpTex', () => {
    const W = 512, H = 128;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#181a1f';
    g.fillRect(0, 0, W, H);
    // 黑黄斜向警示条纹
    const stripeW = 42;
    g.fillStyle = '#facc15';
    for (let x = -H; x < W + H; x += stripeW * 2) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + stripeW, 0);
      g.lineTo(x + stripeW + H * 0.55, H);
      g.lineTo(x + H * 0.55, H);
      g.closePath();
      g.fill();
    }
    // 顶部防滑菱形纹路与磨损微粒
    const rnd = mulberry32(41);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      g.fillRect(rnd() * W, rnd() * H, 3, 2);
    }
    // 上下收边黑胶条
    g.fillStyle = '#111317';
    g.fillRect(0, 0, W, 10);
    g.fillRect(0, H - 10, W, 10);
    return finishTex(c, { repeat: true });
  });
}

function coneTex(variant) {
  return cachedTex('ob_coneTex_' + variant, () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    const isBlue = variant === 'blue';
    const grd = g.createLinearGradient(0, 0, 0, H);
    if (isBlue) {
      grd.addColorStop(0, '#0284c7');
      grd.addColorStop(0.6, '#0ea5e9');
      grd.addColorStop(1, '#0369a1');
    } else {
      grd.addColorStop(0, '#ff6d00');
      grd.addColorStop(0.55, '#ff9100');
      grd.addColorStop(1, '#d84315');
    }
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    // 亮白/银白反光环带
    g.fillStyle = isBlue ? '#f8fafc' : '#fff8e1';
    g.fillRect(0, 62, W, 44);
    g.fillRect(0, 146, W, 38);

    // 橙黄重型路障加上黑黄警示暗边识别度拉满
    if (!isBlue) {
      g.fillStyle = '#261408';
      g.fillRect(0, 104, W, 7);
      g.fillRect(0, 184, W, 7);
    } else {
      g.fillStyle = 'rgba(2, 60, 110, 0.25)';
      g.fillRect(0, 106, W, 5);
    }
    const rnd = mulberry32(isBlue ? 19 : 73);
    for (let i = 0; i < 650; i++) {
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`;
      g.fillRect(rnd() * W, rnd() * H, 3, 2);
    }
    return finishTex(c);
  });
}

function iceTex() {
  return cachedTex('ob_iceTex', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#f0f9ff');
    grd.addColorStop(0.45, '#7dd3fc');
    grd.addColorStop(1, '#0284c7');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const rnd = mulberry32(97);
    // 晶面冰裂纹
    for (let i = 0; i < 28; i++) {
      g.strokeStyle = rnd() > 0.45 ? 'rgba(255,255,255,0.68)' : 'rgba(12,74,110,0.28)';
      g.lineWidth = 1.2 + rnd() * 2;
      g.beginPath();
      let x = rnd() * W, y = rnd() * H;
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rnd() - 0.5) * 70;
        y += (rnd() - 0.5) * 70;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return finishTex(c);
  });
}

function oldPoopTex() {
  return cachedTex('ob_oldPoopTex', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#5c4b37';
    g.fillRect(0, 0, W, H);
    const rnd = mulberry32(131);
    for (let i = 0; i < 2600; i++) {
      const shade = rnd();
      g.fillStyle = shade > 0.65 ? '#7a6a53' : shade > 0.3 ? '#473927' : '#8b816d';
      g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 4, 2 + rnd() * 4);
    }
    // 干裂硬壳纹
    g.strokeStyle = 'rgba(32,24,15,0.72)';
    g.lineWidth = 2.2;
    for (let i = 0; i < 22; i++) {
      g.beginPath();
      let x = rnd() * W, y = rnd() * H;
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rnd() - 0.5) * 52;
        y += (rnd() - 0.5) * 44;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return finishTex(c);
  });
}

function freshPoopTex() {
  return cachedTex('ob_freshPoopTex', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#9c621c');
    grd.addColorStop(0.5, '#b97723');
    grd.addColorStop(1, '#7c4810');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const rnd = mulberry32(211);
    // 湿润旋纹与光泽斑点
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(232,174,78,0.28)' : 'rgba(92,48,10,0.22)';
      g.beginPath();
      g.ellipse(rnd() * W, rnd() * H, 6 + rnd() * 14, 2 + rnd() * 4, 0.25, 0, Math.PI * 2);
      g.fill();
    }
    return finishTex(c);
  });
}

// ---------- 复合模型建造 ----------
function createSpeedBumpMesh(width) {
  const grp = new THREE.Group();
  const shape = new THREE.Shape();
  const halfD = 0.72;
  const h = 0.22;
  shape.moveTo(-halfD, 0);
  shape.lineTo(-halfD * 0.62, h * 0.88);
  shape.quadraticCurveTo(0, h * 1.18, halfD * 0.62, h * 0.88);
  shape.lineTo(halfD, 0);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    steps: 1,
  });
  bodyGeo.center();
  // Extrude 沿 Z 伸展；转 90 度让长度沿赛道 X 方向铺开
  bodyGeo.rotateY(Math.PI / 2);

  const stripeTex = speedBumpTex().clone();
  stripeTex.repeat.set(Math.max(2, Math.round(width / 2.2)), 1);
  stripeTex.needsUpdate = true;

  const bumpMat = new THREE.MeshStandardMaterial({
    map: stripeTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, bumpMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  // 两端黑色圆头橡胶端盖
  const capMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.88, metalness: 0.05 });
  const capGeo = new THREE.CylinderGeometry(h * 0.56, halfD * 0.95, 0.36, 12);
  capGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(sx * (width * 0.5 + 0.14), h * 0.45, 0);
    cap.scale.set(1, 0.5, 1);
    cap.castShadow = true;
    grp.add(cap);
  }

  // 金属地脚螺栓与琥珀色反光猫眼粒
  const boltMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const studMat = new THREE.MeshStandardMaterial({ color: 0xffc400, emissive: 0xffa000, emissiveIntensity: 0.9, roughness: 0.2 });
  const boltGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.06, 6);
  const studGeo = new THREE.BoxGeometry(0.16, 0.05, 0.12);
  const nMarks = Math.max(3, Math.floor(width / 1.8));
  for (let i = 0; i < nMarks; i++) {
    const x = -width * 0.42 + (width * 0.84 * i) / Math.max(1, nMarks - 1);
    for (const sz of [-0.46, 0.46]) {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(x, h * 0.48, sz);
      grp.add(bolt);
    }
    const stud = new THREE.Mesh(studGeo, studMat);
    stud.position.set(x, h + 0.02, 0);
    grp.add(stud);
  }

  return grp;
}

function createConeMesh(variant) {
  const isBlue = variant === 'blue';
  const grp = new THREE.Group();

  // 1. 底座（蓝白轻质塑料盘 vs 橙黄加厚钢钉固定座）
  if (isBlue) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.84, metalness: 0.08 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.18, 8), baseMat);
    base.position.y = 0.09;
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }));
    collar.position.y = 0.22;
    grp.add(collar);
  } else {
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.42, metalness: 0.72 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.20, 1.95), plateMat);
    plate.position.y = 0.10;
    plate.castShadow = true;
    plate.receiveShadow = true;
    grp.add(plate);

    const boltMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.22, metalness: 0.88 });
    const boltGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.12, 6);
    for (const bx of [-0.74, 0.74]) {
      for (const bz of [-0.74, 0.74]) {
        const b = new THREE.Mesh(boltGeo, boltMat);
        b.position.set(bx, 0.24, bz);
        grp.add(b);
      }
    }

    const ironRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.90, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0x3f434e, roughness: 0.48, metalness: 0.62 })
    );
    ironRing.position.y = 0.26;
    grp.add(ironRing);
  }

  // 2. 锥体主体（LatheGeometry 带顶部收边唇口）
  const conePts = [
    new THREE.Vector2(0.74, 0.22),
    new THREE.Vector2(0.46, 1.25),
    new THREE.Vector2(0.24, 2.25),
    new THREE.Vector2(0.27, 2.34),
    new THREE.Vector2(0.18, 2.34),
  ];
  const bodyGeo = new THREE.LatheGeometry(conePts, 20);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: coneTex(variant),
    roughness: isBlue ? 0.34 : 0.42,
    metalness: isBlue ? 0.05 : 0.18,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  // 3. 顶部内孔/配重盖
  const topCapMat = new THREE.MeshStandardMaterial({
    color: isBlue ? 0x0c192c : 0x3b4048,
    roughness: isBlue ? 0.85 : 0.4,
    metalness: isBlue ? 0.05 : 0.68,
  });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 12), topCapMat);
  topCap.position.y = 2.31;
  grp.add(topCap);

  return grp;
}

function createIcePillarMesh() {
  const grp = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef8ff, roughness: 0.92, metalness: 0.02 });
  const iceMat = new THREE.MeshPhysicalMaterial({
    map: iceTex(),
    color: 0xb8eeff,
    emissive: 0x0d4f8b,
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    flatShading: true,
  });

  // 底部霜雪隆起底座
  const snowBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.48, 0.30, 10), snowMat);
  snowBase.position.y = 0.15;
  snowBase.receiveShadow = true;
  grp.add(snowBase);

  // 中心主冰柱尖刺
  const mainGeo = new THREE.CylinderGeometry(0.16, 0.92, 3.25, 6);
  const main = new THREE.Mesh(mainGeo, iceMat);
  main.position.y = 1.72;
  main.rotation.y = 0.25;
  main.castShadow = true;
  main.receiveShadow = true;
  grp.add(main);

  // 5根围绕主柱斜立的小冰晶
  const shards = [
    { x: 0.62, z: 0.25, h: 2.05, rTop: 0.08, rBot: 0.44, rx: 0.22, rz: -0.34 },
    { x: -0.58, z: 0.34, h: 1.82, rTop: 0.06, rBot: 0.40, rx: 0.18, rz: 0.36 },
    { x: 0.15, z: -0.64, h: 2.24, rTop: 0.09, rBot: 0.46, rx: -0.28, rz: -0.08 },
    { x: -0.36, z: -0.52, h: 1.48, rTop: 0.05, rBot: 0.34, rx: -0.25, rz: 0.26 },
    { x: 0.42, z: -0.36, h: 1.38, rTop: 0.05, rBot: 0.32, rx: -0.18, rz: -0.32 },
  ];
  for (const s of shards) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(s.rTop, s.rBot, s.h, 5), iceMat);
    sh.position.set(s.x, s.h * 0.45 + 0.14, s.z);
    sh.rotation.set(s.rx, s.x * 2, s.rz);
    sh.castShadow = true;
    grp.add(sh);
  }
  return grp;
}

function createOldPoopMesh() {
  const grp = new THREE.Group();
  const tex = oldPoopTex();
  const crustMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x8b7e6a,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x564636,
    roughness: 0.95,
    metalness: 0.0,
  });

  // 干硬地面裂壳底托
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.38, 0.20, 10), crustMat);
  basePlate.position.y = 0.10;
  basePlate.receiveShadow = true;
  grp.add(basePlate);

  // 三层干硬盘旋坨环
  const tiers = [
    { r: 0.72, tube: 0.34, y: 0.42, sx: 1.08, sz: 0.94 },
    { r: 0.48, tube: 0.28, y: 0.86, sx: 0.96, sz: 1.06 },
    { r: 0.26, tube: 0.21, y: 1.24, sx: 1.0, sz: 1.0 },
  ];
  for (const t of tiers) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, t.tube, 8, 12), darkMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(t.sx, t.sz, 0.82);
    ring.position.y = t.y;
    ring.castShadow = true;
    ring.receiveShadow = true;
    grp.add(ring);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.56, 7), crustMat);
  tip.position.set(0.05, 1.56, -0.03);
  tip.rotation.z = -0.14;
  tip.castShadow = true;
  grp.add(tip);

  // 周边零散干硬碎块
  const clodGeo = new THREE.DodecahedronGeometry(0.18, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const clod = new THREE.Mesh(clodGeo, crustMat);
    clod.position.set(Math.cos(a) * 1.18, 0.12, Math.sin(a) * 1.18);
    clod.scale.set(1.2, 0.65, 0.9);
    grp.add(clod);
  }
  return grp;
}

function createFreshPoopMesh() {
  const grp = new THREE.Group();
  const wetMat = new THREE.MeshPhysicalMaterial({
    map: freshPoopTex(),
    color: 0xc27d28,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
  });
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x8d5214,
    roughness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.05,
  });

  // 底部湿滑亮油边圈
  const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.44, 0.12, 18), puddleMat);
  puddle.position.y = 0.06;
  puddle.receiveShadow = true;
  grp.add(puddle);

  // 饱满油亮三圈盘旋软便
  const tiers = [
    { r: 0.72, tube: 0.38, y: 0.40 },
    { r: 0.46, tube: 0.30, y: 0.86 },
    { r: 0.24, tube: 0.22, y: 1.24 },
  ];
  for (const t of tiers) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, t.tube, 12, 20), wetMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.04, 1.04, 0.88);
    ring.position.y = t.y;
    ring.castShadow = true;
    grp.add(ring);
  }
  // 顶端软弯尖尖
  const curl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 14), wetMat);
  curl.position.set(0.07, 1.56, 0.04);
  curl.rotation.set(0.18, 0, -0.25);
  curl.castShadow = true;
  grp.add(curl);

  // 上方漂浮的小臭气团（一眼能分清新鲜还是陈年）
  const stinkMat = new THREE.MeshBasicMaterial({
    color: 0xa3e635,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const stinkPts = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.22 - i * 0.03, 8, 6), stinkMat);
    sp.position.set((i - 1) * 0.28, 2.0 + i * 0.32, (i % 2 ? -1 : 1) * 0.14);
    grp.add(sp);
    stinkPts.push(sp);
  }
  grp.userData.stinkPts = stinkPts;
  return grp;
}

// ---------- 飞散碎片池（冰柱/陈年便便撞碎块） ----------
function makeShardPool(parent) {
  const pool = [];
  const iceGeo = new THREE.OctahedronGeometry(0.32, 0);
  const poopGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xa5f3fc, emissive: 0x0e7490, emissiveIntensity: 0.25, roughness: 0.14, clearcoat: 0.9, flatShading: true });
  const poopMat = new THREE.MeshStandardMaterial({ color: 0x6b563c, roughness: 0.92, flatShading: true });

  for (let i = 0; i < 42; i++) {
    const isIce = i < 22;
    const mesh = new THREE.Mesh(isIce ? iceGeo : poopGeo, isIce ? iceMat : poopMat);
    mesh.visible = false;
    mesh.castShadow = true;
    parent.add(mesh);
    pool.push({
      kind: isIce ? 'ice' : 'poop',
      mesh,
      active: false,
      age: 0,
      life: 1.5,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
    });
  }
  return pool;
}

function spawnShards(pool, kind, x, y, z, racer) {
  let spawned = 0;
  const maxN = kind === 'ice' ? 12 : 10;
  const rFwdX = Math.sin(racer.h), rFwdZ = Math.cos(racer.h);
  const rSpd = Math.max(12, Math.abs(racer.s));
  for (const sh of pool) {
    if (sh.active || sh.kind !== kind) continue;
    sh.active = true;
    sh.age = 0;
    sh.life = 1.25 + Math.random() * 0.65;
    sh.pos.set(x + (Math.random() - 0.5) * 0.9, y + 0.5 + Math.random() * 1.1, z + (Math.random() - 0.5) * 0.9);
    const spread = (Math.random() - 0.5) * 18;
    const lx = Math.cos(racer.h), lz = -Math.sin(racer.h);
    const fwdPush = rSpd * (0.45 + Math.random() * 0.55);
    sh.vel.set(
      rFwdX * fwdPush + lx * spread,
      6 + Math.random() * 11,
      rFwdZ * fwdPush + lz * spread,
    );
    sh.spin.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
    sh.mesh.position.copy(sh.pos);
    sh.mesh.scale.setScalar(0.65 + Math.random() * 0.85);
    sh.mesh.visible = true;
    spawned++;
    if (spawned >= maxN) break;
  }
}

// ---------- 构建与刷新 ----------
export function buildObstacles(track, theme, groundAt, parent) {
  track.obstacles = [];
  const cfgs = theme.obstacles;
  if (!cfgs || !cfgs.length) return;

  const s = {};
  for (let idx = 0; idx < cfgs.length; idx++) {
    const cfg = cfgs[idx];
    const kind = cfg.kind; // 'speedBump' | 'coneBlue' | 'coneOrange' | 'icePillar' | 'oldPoop' | 'freshPoop'
    const branchObj = (cfg.branch && track.branchById?.(cfg.branch)) || null;
    const targetTrack = branchObj || track;
    const d = cfg.at ? targetTrack.dAt(cfg.at[0], cfg.at[1]) : (cfg.f || 0) * targetTrack.length;
    const tubeR = targetTrack.isTube ? targetTrack.tubeRadiusAt(d) : targetTrack.halfW;
    const rawLat = typeof cfg.theta === 'number' && targetTrack.isTube ? cfg.theta * tubeR : (cfg.lat ?? 0);
    const lat = targetTrack.isTube ? clamp(rawLat, -tubeR * 0.85, tubeR * 0.85) : rawLat;
    const width = kind === 'speedBump' ? (cfg.full ? targetTrack.halfW * 2 - 1.4 : (cfg.width ?? 8.5)) : 2.2;
    const off = targetTrack.surfaceOffset(d, lat, s);
    const py = off.surfY;
    const px = off.x;
    const pz = off.z;

    const grp = new THREE.Group();
    grp.position.set(
      px - off.rx * Math.sin(off.theta) * 0.02,
      py + Math.cos(off.theta) * 0.02,
      pz - off.rz * Math.sin(off.theta) * 0.02,
    );
    grp.rotation.set(off.rotX, off.rotY, off.rotZ, 'YXZ');

    let visGrp;
    if (kind === 'speedBump') visGrp = createSpeedBumpMesh(width);
    else if (kind === 'coneBlue') visGrp = createConeMesh('blue');
    else if (kind === 'coneOrange') visGrp = createConeMesh('orange');
    else if (kind === 'icePillar') visGrp = createIcePillarMesh();
    else if (kind === 'oldPoop') visGrp = createOldPoopMesh();
    else visGrp = createFreshPoopMesh();

    grp.add(visGrp);
    parent.add(grp);

    const hitR = kind === 'icePillar' ? 1.38 : kind === 'coneOrange' ? 1.28 : kind === 'coneBlue' ? 1.20 : 1.32;
    track.obstacles.push({
      idx,
      kind,
      branchObj,
      d,
      lat,
      width,
      hitR,
      x: px,
      y: py,
      z: pz,
      basePos: new THREE.Vector3(px, py + 0.02, pz),
      baseQuat: grp.quaternion.clone(),
      grp,
      visGrp,
      state: 'active', // 'active' | 'flying' | 'broken' | 'squashed'
      respawnT: 0,
      popInT: 0,
      wobbleT: 0,
      flyT: 0,
      flyPos: new THREE.Vector3(),
      flyVel: new THREE.Vector3(),
      flySpin: new THREE.Vector3(),
      cooldowns: new WeakMap(),
    });
  }

  track.obstacleShards = makeShardPool(parent);
}

export function resetObstacles(track) {
  const obs = track?.obstacles;
  if (obs) {
    for (const ob of obs) {
      ob.state = 'active';
      ob.respawnT = 0;
      ob.popInT = 0;
      ob.wobbleT = 0;
      ob.flyT = 0;
      ob.grp.position.copy(ob.basePos);
      ob.grp.quaternion.copy(ob.baseQuat);
      ob.visGrp.visible = true;
      ob.visGrp.scale.set(1, 1, 1);
      ob.visGrp.rotation.set(0, 0, 0);
      ob.cooldowns = new WeakMap();
    }
  }
  const shards = track?.obstacleShards;
  if (shards) {
    for (const sh of shards) {
      sh.active = false;
      sh.mesh.visible = false;
    }
  }
}

export function updateObstacles(track, dt, time, groundAt) {
  const obs = track?.obstacles;
  if (obs && obs.length) {
    for (const ob of obs) {
      if (ob.wobbleT > 0) {
        ob.wobbleT = Math.max(0, ob.wobbleT - dt);
        const p = ob.wobbleT / 0.26;
        ob.visGrp.rotation.z = Math.sin(p * Math.PI * 5) * p * 0.22;
        ob.visGrp.rotation.x = Math.cos(p * Math.PI * 4) * p * 0.14;
      } else if (ob.state === 'active') {
        ob.visGrp.rotation.set(0, 0, 0);
      }

      if (ob.kind === 'freshPoop' && ob.state === 'active' && ob.visGrp.userData.stinkPts) {
        const pts = ob.visGrp.userData.stinkPts;
        for (let i = 0; i < pts.length; i++) {
          const sp = pts[i];
          const ph = time * 2.8 + i * 2.1 + ob.idx;
          sp.position.y = 1.95 + ((ph % 2.4) / 2.4) * 0.9;
          sp.position.x = (i - 1) * 0.25 + Math.sin(ph * 1.7) * 0.14;
          const sc = 0.8 + Math.sin(ph) * 0.22;
          sp.scale.setScalar(sc);
        }
      }

      if (ob.state === 'flying') {
        ob.flyT += dt;
        ob.flyVel.y -= 32 * dt;
        ob.flyPos.addScaledVector(ob.flyVel, dt);
        const gy = groundAt ? groundAt(ob.flyPos.x, ob.flyPos.z, ob.flyPos.y) : ob.basePos.y;
        if (ob.flyPos.y < gy + 0.18) {
          ob.flyPos.y = gy + 0.18;
          ob.flyVel.y = Math.abs(ob.flyVel.y) * 0.45;
          ob.flyVel.x *= 0.72;
          ob.flyVel.z *= 0.72;
          ob.flySpin.multiplyScalar(0.75);
        }
        ob.grp.position.copy(ob.flyPos);
        ob.grp.rotation.x += ob.flySpin.x * dt;
        ob.grp.rotation.y += ob.flySpin.y * dt;
        ob.grp.rotation.z += ob.flySpin.z * dt;
        if (ob.flyT > 2.2) {
          const fade = clamp(1 - (ob.flyT - 2.2) / 0.45, 0, 1);
          ob.visGrp.scale.setScalar(Math.max(0.01, fade));
          if (fade <= 0.01) {
            ob.state = 'broken';
            ob.visGrp.visible = false;
            ob.grp.position.copy(ob.basePos);
            ob.grp.quaternion.copy(ob.baseQuat);
          }
        }
      }

      if (ob.state === 'squashed') {
        ob.flyT += dt;
        if (ob.flyT > 1.2) {
          ob.state = 'broken';
          ob.visGrp.visible = false;
        }
      }

      if (ob.respawnT > 0) {
        ob.respawnT -= dt;
        if (ob.respawnT <= 0) {
          ob.respawnT = 0;
          ob.state = 'active';
          ob.popInT = 0.45;
          ob.grp.position.copy(ob.basePos);
          ob.grp.quaternion.copy(ob.baseQuat);
          ob.visGrp.visible = true;
          ob.visGrp.rotation.set(0, 0, 0);
        }
      }

      if (ob.popInT > 0) {
        ob.popInT = Math.max(0, ob.popInT - dt);
        const u = 1 - ob.popInT / 0.45;
        const sc = Math.min(1.0, u * 1.15 - Math.sin(u * Math.PI) * 0.15);
        ob.visGrp.scale.setScalar(Math.max(0.05, sc));
      } else if (ob.state === 'active') {
        ob.visGrp.scale.set(1, 1, 1);
      }
    }
  }

  const shards = track?.obstacleShards;
  if (shards) {
    for (const sh of shards) {
      if (!sh.active) continue;
      sh.age += dt;
      if (sh.age >= sh.life) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }
      sh.vel.y -= 34 * dt;
      sh.pos.addScaledVector(sh.vel, dt);
      const gy = groundAt ? groundAt(sh.pos.x, sh.pos.z, sh.pos.y) : 0;
      if (sh.pos.y < gy + 0.14) {
        sh.pos.y = gy + 0.14;
        sh.vel.y = Math.abs(sh.vel.y) * 0.4;
        sh.vel.x *= 0.72;
        sh.vel.z *= 0.72;
      }
      sh.mesh.position.copy(sh.pos);
      sh.mesh.rotation.x += sh.spin.x * dt;
      sh.mesh.rotation.y += sh.spin.y * dt;
      sh.mesh.rotation.z += sh.spin.z * dt;
      if (sh.age > sh.life * 0.65) {
        const f = clamp(1 - (sh.age - sh.life * 0.65) / (sh.life * 0.35), 0, 1);
        sh.mesh.scale.setScalar(Math.max(0.01, f));
      }
    }
  }
}

export function resolveObstacleHits(track, racers, nowTime, { pushRacer, fx, onHit }) {
  const obs = track?.obstacles;
  if (!obs || !obs.length) return;
  const shards = track.obstacleShards;
  const L = track.length;

  for (const ob of obs) {
    if (ob.state !== 'active') continue;
    for (const r of racers) {
      if (r.resetT > 0 || r.trainAirT > 0 || r.policeGone) continue;
      if (((r.isPolice && !r.policeStunned) || (r.isKidneyGuard && !r.guardKnocked)) && ob.kind !== 'coneBlue') continue;
      if ((r.activeBranch || null) !== (ob.branchObj || null)) continue;

      if (ob.kind === 'speedBump') {
        if (r.airborne && r.y - ob.y > 0.45) continue;
        const curL = ob.branchObj ? ob.branchObj.length : L;
        const rD = ob.branchObj ? r.branchD : r.d;
        let dd = rD - ob.d;
        if (!ob.branchObj) {
          if (dd > curL * 0.5) dd -= curL;
          if (dd < -curL * 0.5) dd += curL;
        }
        if (Math.abs(dd) > 0.95) continue;
        if (Math.abs(r.lat - ob.lat) > ob.width * 0.5 + 0.55) continue;
        if (Math.abs(r.y - ob.y) > 2.2) continue;

        const nextOk = ob.cooldowns.get(r) || 0;
        if (nowTime < nextOk) continue;
        ob.cooldowns.set(r, nowTime + 0.48);

        r.s = r.s >= 0 ? Math.max(4, r.s * 0.87 - 1.2) : -Math.max(4, Math.abs(r.s) * 0.87);
        r.bumpJoltT = 0.40;
        ob.wobbleT = 0.22;
        if (fx) fx.dust(r.x, r.y, r.z);
        onHit?.(r, ob, 'bump');
        continue;
      }

      const dy = r.y - ob.y;
      const maxH = ob.kind === 'icePillar' ? 3.1 : (ob.kind === 'coneOrange' || ob.kind === 'coneBlue') ? 2.4 : 1.7;
      if (dy < -2.0 || dy > maxH) continue;
      const dx = r.x - ob.x;
      const dz = r.z - ob.z;
      const lim = ob.hitR + 0.95;
      const d2 = dx * dx + dz * dz;
      if (d2 >= lim * lim) continue;

      if (ob.kind === 'coneBlue') {
        // 蓝白色角筒路障：撞飞且完全不减速
        ob.state = 'flying';
        ob.flyT = 0;
        ob.respawnT = 7.5;
        ob.flyPos.set(ob.x, ob.y + 0.08, ob.z);
        const dist = Math.sqrt(d2) || 1;
        const rFwdX = Math.sin(r.h), rFwdZ = Math.cos(r.h);
        const awayX = -dx / dist, awayZ = -dz / dist;
        const launch = Math.max(20, Math.abs(r.s) * 1.18 + 10);
        const dirX = awayX * 0.45 + rFwdX * 0.75;
        const dirZ = awayZ * 0.45 + rFwdZ * 0.75;
        const dl = Math.hypot(dirX, dirZ) || 1;
        ob.flyVel.set(
          (dirX / dl) * launch + (Math.random() - 0.5) * 6,
          11.0 + Math.min(8, Math.abs(r.s) * 0.18),
          (dirZ / dl) * launch + (Math.random() - 0.5) * 6,
        );
        ob.flySpin.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18);
        if (fx) fx.sparks(ob.x, ob.y + 0.8, ob.z, 10);
        onHit?.(r, ob, 'coneFly');
        break;
      }

      if (ob.kind === 'freshPoop') {
        // 新鲜便便：压扁，小幅减速 + 玩家大量污秽阻隔
        ob.state = 'squashed';
        ob.flyT = 0;
        ob.respawnT = 8.5;
        ob.visGrp.scale.set(1.55, 0.15, 1.55);
        r.s = r.s >= 0 ? Math.max(5, r.s * 0.86 - 1.2) : -Math.max(4, Math.abs(r.s) * 0.86);
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.16);
        if (fx) fx.poopBurst(r, 14, 1.05);
        onHit?.(r, ob, 'freshPoop');
        break;
      }

      const fastEnough = Math.abs(r.s) >= OBSTACLE_BREAK_SPEED || r.nitroTime > 0 || r.smallBoost > 0;

      if (ob.kind === 'icePillar' && fastEnough) {
        // 速度够快撞碎冰柱：小额减速
        ob.state = 'broken';
        ob.respawnT = 9.0;
        ob.visGrp.visible = false;
        if (shards) spawnShards(shards, 'ice', ob.x, ob.y, ob.z, r);
        if (fx) fx.burst(ob.x, ob.y + 1.0, ob.z, 0x7dd3fc);
        r.s = r.s >= 0 ? Math.max(6, r.s * 0.87 - 1.0) : -Math.max(4, Math.abs(r.s) * 0.87);
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.20);
        onHit?.(r, ob, 'iceBreak');
        break;
      }

      if (ob.kind === 'oldPoop' && fastEnough) {
        // 速度够快撞碎陈年便便：小额减速 + 小幅污秽阻隔
        ob.state = 'broken';
        ob.respawnT = 9.0;
        ob.visGrp.visible = false;
        if (shards) spawnShards(shards, 'poop', ob.x, ob.y, ob.z, r);
        if (fx) fx.poopBurst(r, 8, 0.75);
        r.s = r.s >= 0 ? Math.max(6, r.s * 0.87 - 1.0) : -Math.max(4, Math.abs(r.s) * 0.87);
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.18);
        onHit?.(r, ob, 'oldPoopBreak');
        break;
      }

      // 固定原地的坚硬障碍物（橙黄路障 / 未撞碎的冰柱与陈年便便）：
      // 每一帧只要重叠就死死顶出去并按撞墙弹性反弹，绝对穿不过去
      const dist = Math.sqrt(d2);
      const nx = dist > 0.02 ? dx / dist : -Math.sin(r.h);
      const nz = dist > 0.02 ? dz / dist : -Math.cos(r.h);
      const overlap = lim - dist;
      if (pushRacer) {
        pushRacer(r, nx * (overlap + 0.05), nz * (overlap + 0.05));
        if (r.isPlayer && track.project) {
          const p = track.project(r.x, r.y, r.z, r.hint, r.proj);
          r.hint = p.i;
          r.d = p.d;
          r.lat = p.lat;
        }
      }

      if (r.isPlayer) {
        const dirSign = r.s >= 0 ? 1 : -1;
        const mv = r.s >= 0 ? r.m : r.h;
        const spd = Math.abs(r.s);
        const vx = Math.sin(mv) * spd * dirSign;
        const vz = Math.cos(mv) * spd * dirSign;
        const vn = vx * nx + vz * nz;
        if (vn < 0) {
          const impact = Math.min(1, -vn / Math.max(8, spd));
          const bounceCoef = 1.65;
          let rvx = vx - nx * vn * bounceCoef;
          let rvz = vz - nz * vn * bounceCoef;
          const keep = clamp(1 - 0.42 * impact, 0.46, 0.78);
          rvx *= keep;
          rvz *= keep;
          const outV = rvx * nx + rvz * nz;
          if (outV < 7.5) {
            const extra = 7.5 - outV;
            rvx += nx * extra;
            rvz += nz * extra;
          }
          const fwdX = Math.sin(r.h), fwdZ = Math.cos(r.h);
          const dotFwd = rvx * fwdX + rvz * fwdZ;
          const newSpd = Math.hypot(rvx, rvz);
          if (dotFwd < -1.5) {
            r.s = -clamp(newSpd, 7.5, 22);
            r.m = r.h;
          } else {
            r.s = clamp(newSpd, 5.5, 42);
            if (newSpd > 0.5) {
              const targetM = Math.atan2(rvx, rvz);
              r.m = targetM;
              const diffH = Math.atan2(Math.sin(targetM - r.h), Math.cos(targetM - r.h));
              r.h += clamp(diffH, -0.45, 0.45) * 0.42;
            }
          }
        } else if (r.s > 0 && (Math.sin(r.h) * nx + Math.cos(r.h) * nz) < -0.2) {
          r.s = -7.5;
          r.m = r.h;
        }
        if (r.tubeMode && track.isTube) {
          const pNow = track.project(r.x, r.y, r.z, r.hint, r.proj);
          r.hint = pNow.i;
          r.d = pNow.d;
          r.theta = pNow.theta;
          r.lat = pNow.lat;
          r.relM = Math.atan2(Math.sin(r.m - pNow.hd), Math.cos(r.m - pNow.hd));
          r.relH = Math.atan2(Math.sin(r.h - pNow.hd), Math.cos(r.h - pNow.hd));
        }
      } else {
        const sCur = track.sample(r.dist, r._obSample || (r._obSample = {}));
        const vx = sCur.tx * r.s + sCur.rx * (r.latV || 0);
        const vz = sCur.tz * r.s + sCur.rz * (r.latV || 0);
        const vn = vx * nx + vz * nz;
        if (vn < 0) {
          const impact = Math.min(1, -vn / Math.max(8, Math.hypot(vx, vz)));
          const bounceCoef = 1.65;
          let rvx = vx - nx * vn * bounceCoef;
          let rvz = vz - nz * vn * bounceCoef;
          const keep = clamp(1 - 0.42 * impact, 0.46, 0.78);
          rvx *= keep;
          rvz *= keep;
          const outV = rvx * nx + rvz * nz;
          if (outV < 7.5) {
            const extra = 7.5 - outV;
            rvx += nx * extra;
            rvz += nz * extra;
          }
          const alongV = rvx * sCur.tx + rvz * sCur.tz;
          const latVNew = rvx * sCur.rx + rvz * sCur.rz;
          if (alongV < 0) {
            r.pushD = (r.pushD || 0) - clamp(-alongV * 0.14, 0.8, 2.2);
            const sideEsc = Math.abs(latVNew) > 3 ? Math.sign(latVNew) : (r.lat >= ob.lat ? 1 : -1);
            r.latV = sideEsc * Math.max(9.5, Math.abs(latVNew));
            r.s = 3.5;
          } else {
            r.s = clamp(alongV, 5, 40);
            r.latV = latVNew + (r.lat >= ob.lat ? 4.5 : -4.5);
          }
        }
      }

      if (r.drifting) r.endDrift ? r.endDrift(false) : (r.drifting = false);
      if (r.smallBoost > 0) r.smallBoost = 0;

      const nextOk = ob.cooldowns.get(r) || 0;
      if (nowTime >= nextOk) {
        ob.cooldowns.set(r, nowTime + 0.55);
        ob.wobbleT = 0.28;
        r.slowTime = Math.max(r.slowTime || 0, 0.55);
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.30);
        if (fx) {
          if (ob.kind === 'icePillar') fx.burst(ob.x, ob.y + 0.9, ob.z, 0x38bdf8);
          else fx.sparks(ob.x, ob.y + 0.7, ob.z, 16);
        }
        const outcome = ob.kind === 'icePillar' ? 'iceHard' : ob.kind === 'oldPoop' ? 'oldPoopHard' : 'coneHard';
        onHit?.(r, ob, outcome);
      }
    }
  }
}
