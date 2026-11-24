import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from './util.js';
import { triggerVolcanoChainAt, tryConsumeLavaSlimeShield } from './volcanoMechanics.js';
import { buildRealisticAnimalMesh, animateRealisticAnimal, resetAnimalPanicVisuals } from './realisticAnimals.js';

const _hTmp = new THREE.Vector3();
const _hzB = {};
const _hzUp = new THREE.Vector3();
const _hzLeft = new THREE.Vector3();
const _hzFwd = new THREE.Vector3();
const _hzM4 = new THREE.Matrix4();
const _hzV1 = new THREE.Vector3();
const _hzV2 = new THREE.Vector3();
const _hzDir = new THREE.Vector3();
const _hzMid = new THREE.Vector3();
const _hzQ = new THREE.Quaternion();
const _hzDefaultUp = new THREE.Vector3(0, 1, 0);

function orientToTubeSurface(obj, b) {
  _hzUp.set(b.Nx, b.Ny, b.Nz);
  _hzLeft.set(b.Lx, b.Ly, b.Lz);
  _hzFwd.set(b.Tx, b.Ty, b.Tz);
  _hzM4.makeBasis(_hzLeft, _hzUp, _hzFwd);
  obj.quaternion.setFromRotationMatrix(_hzM4);
  obj.position.set(b.surfX, b.surfY, b.surfZ);
}

function buildExplosiveBarrel() {
  const grp = new THREE.Group();
  const drumMat = new THREE.MeshStandardMaterial({ color: 0xe62417, roughness: 0.38, metalness: 0.25 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xffd518, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x221b1a, roughness: 0.65, metalness: 0.4 });
  const emberMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff4500, emissiveIntensity: 3.0, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.74, 1.85, 14), drumMat);
  body.position.y = 0.95;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.44, 14), bandMat);
  band.position.y = 0.96;
  grp.add(band);

  for (const ry of [0.12, 0.6, 1.32, 1.82]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.05, 6, 16), darkMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = ry;
    grp.add(rim);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.18, 10), darkMat);
  cap.position.y = 1.94;
  grp.add(cap);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), emberMat);
  beacon.position.y = 2.16;
  grp.add(beacon);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff5a18,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  const hazardRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.38, 24), ringMat);
  hazardRing.rotation.x = -Math.PI / 2;
  hazardRing.position.y = 0.04;
  grp.add(hazardRing);

  grp.scale.setScalar(1.28);
  return { grp, beacon, emberMat, ringMat };
}

function makeConformalDisk(radius, rings, segs, tubeR, waveSeed = 0, waveAmp = 0) {
  const pos = [0, 0, 0];
  const idx = [];
  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      const wave = waveAmp > 0 ? (0.84 + 0.18 * Math.sin(ang * 3.0 + waveSeed) + 0.1 * Math.cos(ang * 5.0)) : 1;
      const rad = radius * frac * (1 + (wave - 1) * frac);
      let lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      let ly = 0;
      if (tubeR > 0) {
        const dTheta = lx / tubeR;
        lx = tubeR * Math.sin(dTheta);
        ly = tubeR * (1 - Math.cos(dTheta));
      }
      pos.push(lx, ly, lz);
    }
  }
  for (let s = 0; s < segs; s++) {
    idx.push(0, 1 + ((s + 1) % segs), 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const r0 = 1 + (r - 1) * segs;
    const r1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const ns = (s + 1) % segs;
      idx.push(r0 + s, r0 + ns, r1 + s, r0 + ns, r1 + ns, r1 + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let _acidShared = null;
function getAcidShared() {
  if (_acidShared) return _acidShared;
  _acidShared = {
    outerMat: new THREE.MeshPhongMaterial({
      color: 0x3ec412,
      emissive: 0x268a0a,
      emissiveIntensity: 0.78,
      specular: 0x88ee44,
      shininess: 52,
      transparent: true,
      opacity: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    innerMat: new THREE.MeshBasicMaterial({
      color: 0x8cff3a,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      side: THREE.DoubleSide,
    }),
    bMat: new THREE.MeshPhongMaterial({
      color: 0xa6ff52,
      emissive: 0x5be818,
      emissiveIntensity: 1.15,
      specular: 0xccff88,
      shininess: 64,
      transparent: true,
      opacity: 0.88,
    }),
    bGeo: new THREE.SphereGeometry(0.18, 7, 5),
  };
  return _acidShared;
}

function buildAcidPoolMesh(radius, tubeR = 0) {
  const sh = getAcidShared();
  const grp = new THREE.Group();
  const baseGeo = makeConformalDisk(radius, tubeR > 0 ? 5 : 1, 18, tubeR, radius, 1);

  const outerMat = sh.outerMat;
  const poolMesh = new THREE.Mesh(baseGeo, outerMat);
  grp.add(poolMesh);

  const innerGeo = makeConformalDisk(radius * 0.58, tubeR > 0 ? 4 : 1, 14, tubeR, 0, 0);
  const innerMesh = new THREE.Mesh(innerGeo, sh.innerMat);
  innerMesh.position.y = 0.015;
  grp.add(innerMesh);

  const bubbles = [];
  const bMat = sh.bMat;
  const bGeo = sh.bGeo;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.4;
    const d = radius * (0.2 + (i % 3) * 0.2);
    let bx = Math.cos(a) * d;
    const bz = Math.sin(a) * d;
    let baseY = 0.08;
    if (tubeR > 0) {
      const dtA = bx / tubeR;
      bx = tubeR * Math.sin(dtA);
      baseY += tubeR * (1 - Math.cos(dtA));
    }
    const b = new THREE.Mesh(bGeo, bMat);
    b.position.set(bx, baseY + 0.05, bz);
    b.userData.phase = i * 1.1;
    b.userData.baseY = baseY;
    b.userData.baseScale = 0.7 + (i % 3) * 0.35;
    grp.add(b);
    bubbles.push(b);
  }

  return { grp, bubbles, outerMat };
}

let _pustuleShared = null;
function getPustuleShared() {
  if (_pustuleShared) return _pustuleShared;
  _pustuleShared = {
    baseMat: new THREE.MeshPhongMaterial({ color: 0x7d1925, specular: 0x4a161c, shininess: 24 }),
    skinMat: new THREE.MeshPhongMaterial({
      color: 0xeab308,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
      specular: 0xffee99,
      shininess: 60,
      transparent: true,
      opacity: 0.86,
    }),
    veinMatA: new THREE.MeshPhongMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.65, specular: 0x662222, shininess: 26 }),
    veinMatB: new THREE.MeshPhongMaterial({ color: 0x991b1b, emissive: 0x450a0a, emissiveIntensity: 0.5, specular: 0x441515, shininess: 24 }),
    tipMat: new THREE.MeshPhongMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.35, specular: 0xffffff, shininess: 72 }),
    pusPoolMat: new THREE.MeshBasicMaterial({
      color: 0xeab308,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    }),
    bloodPoolMat: new THREE.MeshBasicMaterial({
      color: 0xb91c1c,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    collarGeo: new THREE.TorusGeometry(0.82, 0.22, 6, 14),
    coreGeo: new THREE.SphereGeometry(0.64, 10, 8),
    domeGeo: new THREE.SphereGeometry(0.88, 12, 9),
    veinGeo: new THREE.TorusGeometry(0.89, 0.06, 5, 10, Math.PI * 0.52),
    tipGeo: new THREE.SphereGeometry(0.26, 8, 6),
    splatMainGeo: new THREE.CircleGeometry(1.45, 12).rotateX(-Math.PI / 2),
    splatDotGeo: new THREE.CircleGeometry(0.45, 8).rotateX(-Math.PI / 2),
  };
  return _pustuleShared;
}

// 脓疱（软障碍物）：共享几何与材质，外层透出金黄粘稠脓液 + 表面红血丝血管 + 爆破残渍
function buildPustuleMesh(radius) {
  const sh = getPustuleShared();
  const grp = new THREE.Group();
  const sac = new THREE.Group();
  sac.scale.setScalar(radius);
  grp.add(sac);

  const collar = new THREE.Mesh(sh.collarGeo, sh.baseMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.08;
  sac.add(collar);

  // 内部高饱和金黄脓液核心（独立克隆核心材质以便脉冲自发光各不同步）
  const coreMat = new THREE.MeshPhongMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.05,
    specular: 0xfff8cc,
    shininess: 56,
  });
  const core = new THREE.Mesh(sh.coreGeo, coreMat);
  core.scale.set(1.05, 0.74, 1.05);
  core.position.y = 0.36;
  sac.add(core);

  const dome = new THREE.Mesh(sh.domeGeo, sh.skinMat);
  dome.scale.set(1.06, 0.72, 1.06);
  dome.position.y = 0.32;
  sac.add(dome);

  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + (k % 2) * 0.32;
    const vein = new THREE.Mesh(sh.veinGeo, k % 2 === 0 ? sh.veinMatA : sh.veinMatB);
    vein.position.y = 0.32;
    vein.rotation.y = a;
    vein.rotation.x = 0.28 + (k % 2) * 0.18;
    vein.scale.set(1.03, 0.72, 1.03);
    sac.add(vein);
  }

  const tip = new THREE.Mesh(sh.tipGeo, sh.tipMat);
  tip.scale.set(1.1, 0.55, 1.1);
  tip.position.y = 0.90;
  sac.add(tip);

  const splat = new THREE.Group();
  splat.scale.setScalar(radius);
  splat.add(new THREE.Mesh(sh.splatMainGeo, sh.pusPoolMat));
  for (let k = 0; k < 3; k++) {
    const a = k * 2.09 + 0.3;
    const dot = new THREE.Mesh(sh.splatDotGeo, sh.bloodPoolMat);
    dot.position.set(Math.cos(a) * 0.78, 0.01, Math.sin(a) * 0.78);
    splat.add(dot);
  }
  splat.position.y = 0.04;
  splat.visible = false;
  grp.add(splat);

  return { grp, sac, splat, coreMat, skinMat: sh.skinMat };
}

let _dungShared = null;
function getDungShared() {
  if (_dungShared) return _dungShared;
  const outerGeo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = outerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const lump = 1.0 + 0.12 * Math.sin(vx * 5.2 + vy * 3.7) + 0.08 * Math.cos(vz * 6.4 - vx * 2.9);
    pos.setXYZ(i, vx * lump, vy * lump, vz * lump);
  }
  outerGeo.computeVertexNormals();

  const innerGeo = new THREE.IcosahedronGeometry(0.95, 2);
  const iPos = innerGeo.attributes.position;
  for (let i = 0; i < iPos.count; i++) {
    const vx = iPos.getX(i), vy = iPos.getY(i), vz = iPos.getZ(i);
    const lump = 1.0 - 0.09 * Math.abs(Math.sin(vx * 6.1 + vz * 4.3)) - 0.06 * Math.cos(vy * 5.5 - vx * 3.2);
    iPos.setXYZ(i, vx * lump, vy * lump, vz * lump);
  }
  innerGeo.computeVertexNormals();

  _dungShared = {
    outerGeo,
    innerGeo,
    chunkGeo: new THREE.DodecahedronGeometry(1.0, 0),
    maggotGeo: new THREE.CapsuleGeometry(0.065, 0.22, 4, 6),
    cornGeo: new THREE.SphereGeometry(0.095, 6, 5),
    boneGeo: new THREE.CylinderGeometry(0.04, 0.055, 0.34, 6),
    globGeo: new THREE.SphereGeometry(0.14, 6, 5),
    outerMat: new THREE.MeshPhongMaterial({
      color: 0x573714,
      emissive: 0x1c0f04,
      emissiveIntensity: 0.38,
      specular: 0x3b2610,
      shininess: 14,
      side: THREE.FrontSide,
    }),
    innerWallMat: new THREE.MeshPhongMaterial({
      color: 0x5c3610,
      emissive: 0x4a2909,
      emissiveIntensity: 1.45,
      specular: 0x442a10,
      shininess: 18,
      side: THREE.BackSide,
    }),
    clodMat: new THREE.MeshLambertMaterial({ color: 0x3b220a }),
    cornMat: new THREE.MeshPhongMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.55, specular: 0x997722, shininess: 32 }),
    bileMat: new THREE.MeshPhongMaterial({ color: 0x65a30d, emissive: 0x365314, emissiveIntensity: 0.72, specular: 0x88bb33, shininess: 48 }),
    boneMat: new THREE.MeshLambertMaterial({ color: 0xe7dec8, emissive: 0x3d3629, emissiveIntensity: 0.42 }),
    maggotMat: new THREE.MeshPhongMaterial({ color: 0xfaf2c8, emissive: 0x8a7d3a, emissiveIntensity: 0.65, specular: 0x999266, shininess: 34 }),
    meatMat: new THREE.MeshPhongMaterial({ color: 0x7f1d1d, emissive: 0x450a0a, emissiveIntensity: 0.52, specular: 0x551818, shininess: 24 }),
  };
  return _dungShared;
}

// 翻滚粪球（共享材质与实例合批，单位半径=1，动态按当地管径*0.5缩放）
function buildDungBallMesh() {
  const sh = getDungShared();
  const grp = new THREE.Group();
  const spinGrp = new THREE.Group();
  grp.add(spinGrp);

  const outerShell = new THREE.Group();
  spinGrp.add(outerShell);

  const outerMesh = new THREE.Mesh(sh.outerGeo, sh.outerMat);
  outerShell.add(outerMesh);

  // 用 InstancedMesh 合批外表面 16 块粪块/玉米/胆汁结块（16 次绘制降为 3 次）
  const dummy = new THREE.Object3D();
  const buckets = [
    { mat: sh.cornMat, items: [] },
    { mat: sh.bileMat, items: [] },
    { mat: sh.clodMat, items: [] },
  ];
  for (let i = 0; i < 16; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / 16));
    const th = Math.PI * (1 + Math.sqrt(5)) * i;
    const nx = Math.sin(phi) * Math.cos(th);
    const ny = Math.cos(phi);
    const nz = Math.sin(phi) * Math.sin(th);
    const bIdx = i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : 2;
    const sz = bIdx === 0 ? 0.14 : 0.22;
    buckets[bIdx].items.push({ nx, ny, nz, sz, i });
  }
  for (const bk of buckets) {
    if (!bk.items.length) continue;
    const im = new THREE.InstancedMesh(sh.chunkGeo, bk.mat, bk.items.length);
    for (let k = 0; k < bk.items.length; k++) {
      const it = bk.items[k];
      dummy.position.set(it.nx * 0.96, it.ny * 0.96, it.nz * 0.96);
      dummy.rotation.set(it.i, it.i * 0.7, it.i * 1.3);
      dummy.scale.setScalar(it.sz);
      dummy.updateMatrix();
      im.setMatrixAt(k, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    outerShell.add(im);
  }

  // 内部高密度掉SAN物件群（仅在玩家被卷入时可见，平时彻底隐藏零绘制开销）
  const innerGroup = new THREE.Group();
  innerGroup.visible = false;
  innerGroup.add(new THREE.Mesh(sh.innerGeo, sh.innerWallMat));
  spinGrp.add(innerGroup);

  const maggots = [];
  for (let i = 0; i < 12; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.4) / 12));
    const th = i * 2.39996;
    const rad = 0.46 + (i % 3) * 0.14;
    const w = new THREE.Mesh(sh.maggotGeo, sh.maggotMat);
    const bx = Math.sin(phi) * Math.cos(th) * rad;
    const by = Math.cos(phi) * rad;
    const bz = Math.sin(phi) * Math.sin(th) * rad;
    w.position.set(bx, by, bz);
    w.rotation.set(i * 0.9, i * 1.4, i * 0.5);
    w.userData.bx = bx;
    w.userData.by = by;
    w.userData.bz = bz;
    w.userData.phase = i * 0.85;
    innerGroup.add(w);
    maggots.push(w);
  }

  const cornInst = new THREE.InstancedMesh(sh.cornGeo, sh.cornMat, 10);
  for (let i = 0; i < 10; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.6) / 10));
    const th = i * 2.39996 + 0.9;
    const rad = 0.42 + (i % 4) * 0.11;
    dummy.position.set(Math.sin(phi) * Math.cos(th) * rad, Math.cos(phi) * rad, Math.sin(phi) * Math.sin(th) * rad);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.2, 0.85, 0.9);
    dummy.updateMatrix();
    cornInst.setMatrixAt(i, dummy.matrix);
  }
  cornInst.instanceMatrix.needsUpdate = true;
  innerGroup.add(cornInst);

  const boneInst = new THREE.InstancedMesh(sh.boneGeo, sh.boneMat, 6);
  for (let i = 0; i < 6; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / 6));
    const th = i * 2.39996 + 1.8;
    const rad = 0.50 + (i % 2) * 0.16;
    dummy.position.set(Math.sin(phi) * Math.cos(th) * rad, Math.cos(phi) * rad, Math.sin(phi) * Math.sin(th) * rad);
    dummy.rotation.set(i * 1.1, i * 0.6, i * 1.7);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    boneInst.setMatrixAt(i, dummy.matrix);
  }
  boneInst.instanceMatrix.needsUpdate = true;
  innerGroup.add(boneInst);

  const globBuckets = [
    { mat: sh.clodMat, items: [] },
    { mat: sh.bileMat, items: [] },
    { mat: sh.meatMat, items: [] },
  ];
  for (let i = 0; i < 10; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.3) / 10));
    const th = i * 2.39996 + 2.5;
    const rad = 0.52 + (i % 3) * 0.14;
    globBuckets[i % 3].items.push({ x: Math.sin(phi) * Math.cos(th) * rad, y: Math.cos(phi) * rad, z: Math.sin(phi) * Math.sin(th) * rad });
  }
  for (const gb of globBuckets) {
    if (!gb.items.length) continue;
    const gi = new THREE.InstancedMesh(sh.globGeo, gb.mat, gb.items.length);
    for (let k = 0; k < gb.items.length; k++) {
      const it = gb.items[k];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.3, 0.82, 1.15);
      dummy.updateMatrix();
      gi.setMatrixAt(k, dummy.matrix);
    }
    gi.instanceMatrix.needsUpdate = true;
    innerGroup.add(gi);
  }

  return { grp, spinGrp, outerShell, outerMat: sh.outerMat, innerGroup, maggots };
}

let _villiShared = null;
function getVilliShared() {
  if (_villiShared) return _villiShared;
  // 一体化圆头锥形触手（单网格代替柱体+顶球，直接砍半绒毛绘制数）
  const pts = [
    new THREE.Vector2(0.40, 0.0),
    new THREE.Vector2(0.32, 0.35),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.18, 0.92),
    new THREE.Vector2(0.14, 1.00),
    new THREE.Vector2(0.001, 1.06),
  ];
  const stalkGeo = new THREE.LatheGeometry(pts, 7);
  _villiShared = {
    moundGeo: new THREE.SphereGeometry(1.0, 10, 6),
    moundMat: new THREE.MeshPhongMaterial({ color: 0x8a2846, specular: 0x5a2034, shininess: 24 }),
    tentMats: [
      new THREE.MeshPhongMaterial({ color: 0xb83b62, emissive: 0x450f20, emissiveIntensity: 0.36, specular: 0x883850, shininess: 42 }),
      new THREE.MeshPhongMaterial({ color: 0xc9557a, emissive: 0x5c1830, emissiveIntensity: 0.38, specular: 0x994862, shininess: 48 }),
      new THREE.MeshPhongMaterial({ color: 0xa63156, emissive: 0x421022, emissiveIntensity: 0.34, specular: 0x7a2e46, shininess: 38 }),
    ],
    stalkGeo,
  };
  return _villiShared;
}

// 肠道绒毛触手丛：共享材质与一体化几何，10 根饱满粗触手扭摆
function buildVilliClusterMesh(radius) {
  const grp = new THREE.Group();
  const sh = getVilliShared();

  const mound = new THREE.Mesh(sh.moundGeo, sh.moundMat);
  mound.scale.set(radius * 0.96, radius * 0.22, radius * 0.96);
  mound.position.y = 0.1;
  grp.add(mound);

  const tentacles = [];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const ringF = i < 3 ? 0.30 : 0.72;
    const ang = (i / (i < 3 ? 3 : 7)) * Math.PI * 2 + i * 0.55;
    const rad = radius * ringF * 0.82;
    const len = 2.8 + (i % 4) * 0.52;
    const stalk = new THREE.Mesh(sh.stalkGeo, sh.tentMats[i % sh.tentMats.length]);
    stalk.position.set(Math.cos(ang) * rad, 0.12, Math.sin(ang) * rad);
    stalk.scale.set(1, len, 1);
    const baseRx = Math.sin(ang) * 0.22;
    const baseRz = -Math.cos(ang) * 0.22;
    stalk.rotation.set(baseRx, 0, baseRz);
    grp.add(stalk);
    tentacles.push({
      mesh: stalk,
      baseRx,
      baseRz,
      phase: i * 0.72,
      amp: 0.22 + (i % 3) * 0.08,
      spd: 2.8 + (i % 4) * 0.6,
    });
  }

  return { grp, tentacles };
}

// 遍历获取真实角色骨骼/身体子部件节点（供绒毛触手实时拉扯）
function getRacerBodyNodes(r) {
  if (r._villiBodyNodes) return r._villiBodyNodes;
  const nodes = [];
  const root = r.model?.userData?.wacky?.模型组 || r.model?.userData?.root || r.model;
  if (root) {
    const candidates = [];
    root.traverse((o) => {
      if (!o || o === r.model?.userData?.shield || o.isSprite) return;
      if (r.model?.userData?.flames && r.model.userData.flames.includes(o)) return;
      if (o.isMesh && o.visible) candidates.push(o);
    });
    if (candidates.length > 0) {
      const step = Math.max(1, Math.floor(candidates.length / 5));
      for (let i = 0; i < candidates.length && nodes.length < 5; i += step) {
        nodes.push(candidates[i]);
      }
    }
  }
  if (!nodes.length && r.model) nodes.push(r.model);
  r._villiBodyNodes = nodes;
  return nodes;
}

// 十二指肠降部内侧壁胆汁/胰液喷射乳头（大乳头 & 小乳头）：肿胀肉褶腺体 + 间歇高压绿黄胆汁束
function buildBileJetMesh(jetLen, isMajor) {
  const grp = new THREE.Group();
  const moundMat = new THREE.MeshPhongMaterial({
    color: 0xa4384e,
    emissive: 0x3b0f1b,
    emissiveIntensity: 0.35,
    specular: 0x7a2e3e,
    shininess: 38,
  });
  const lipMat = new THREE.MeshPhongMaterial({
    color: 0xd4a226,
    emissive: 0x6b7c12,
    emissiveIntensity: 0.65,
    specular: 0xaa9933,
    shininess: 48,
  });
  const jetMat = new THREE.MeshPhongMaterial({
    color: 0xa8f028,
    emissive: 0x6fd914,
    emissiveIntensity: 1.35,
    specular: 0xccff66,
    shininess: 56,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe6ff70,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const baseR = isMajor ? 2.8 : 2.15;
  const mound = new THREE.Mesh(new THREE.SphereGeometry(baseR, 14, 10), moundMat);
  mound.scale.set(1.1, 0.58, 1.35);
  mound.position.y = 0.35;
  grp.add(mound);

  // 喷射口朝向管腔对侧下通道：local X(-0.62), Y(+0.78)
  const aimPivot = new THREE.Group();
  aimPivot.position.set(0, baseR * 0.42, 0);
  aimPivot.rotation.z = Math.atan2(0.62, 0.78);
  grp.add(aimPivot);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(isMajor ? 0.95 : 0.72, 0.30, 8, 16), lipMat);
  lip.rotation.x = Math.PI / 2;
  aimPivot.add(lip);

  const jetGrp = new THREE.Group();
  const rNear = isMajor ? 0.68 : 0.50;
  const rFar = isMajor ? 1.75 : 1.32;
  const streamGeo = new THREE.CylinderGeometry(rFar, rNear, jetLen, 12, 1, true);
  streamGeo.translate(0, jetLen * 0.5, 0);
  const stream = new THREE.Mesh(streamGeo, jetMat);
  const coreGeo = new THREE.CylinderGeometry(rFar * 0.46, rNear * 0.46, jetLen * 0.96, 8, 1, true);
  coreGeo.translate(0, jetLen * 0.48, 0);
  const core = new THREE.Mesh(coreGeo, coreMat);
  const mistRing = new THREE.Mesh(new THREE.SphereGeometry(rFar * 1.15, 10, 8), jetMat);
  mistRing.position.y = jetLen * 0.96;
  mistRing.scale.set(1.25, 0.45, 1.25);
  jetGrp.add(stream, core, mistRing);
  aimPivot.add(jetGrp);

  return { grp, mound, aimPivot, jetGrp, lipMat, jetMat, coreMat };
}

let _ascarisShared = null;
function getAscarisShared() {
  if (_ascarisShared) return _ascarisShared;
  _ascarisShared = {
    skinMat: new THREE.MeshPhongMaterial({
      color: 0xf7b8c6,
      emissive: 0x5c2030,
      emissiveIntensity: 0.25,
      specular: 0xffd6e0,
      shininess: 54,
    }),
    ringMat: new THREE.MeshPhongMaterial({
      color: 0xd97d93,
      specular: 0xaa6678,
      shininess: 40,
    }),
    lipMat: new THREE.MeshPhongMaterial({
      color: 0xfde2e8,
      emissive: 0x6b2838,
      emissiveIntensity: 0.22,
      specular: 0xffd6e0,
      shininess: 48,
    }),
    eyeMat: new THREE.MeshPhongMaterial({ color: 0x181216, specular: 0x888899, shininess: 64 }),
    slimeMat: new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    }),
    greenSlimeMat: new THREE.MeshBasicMaterial({
      color: 0xbef264,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    unitSphere: new THREE.SphereGeometry(1.0, 9, 7),
    unitBand: new THREE.TorusGeometry(0.88, 0.11, 5, 10),
    lipGeo: new THREE.TorusGeometry(0.28, 0.09, 6, 10),
    eyeGeo: new THREE.SphereGeometry(0.088, 6, 5),
    splatMainGeo: new THREE.CircleGeometry(1.75, 12).rotateX(-Math.PI / 2),
    splatDotGeo: new THREE.CircleGeometry(0.45, 8).rotateX(-Math.PI / 2),
  };
  return _ascarisShared;
}

// 蛔虫宝宝互动体（共享材质与几何，7 节圆润粉白滑溜长躯 + 口唇吸环 + 蠢萌小豆眼 + 被踩爆粘液底摊）
function buildAscarisBabyMesh() {
  const grp = new THREE.Group();
  const body = new THREE.Group();
  grp.add(body);
  const sh = getAscarisShared();

  const segs = [];
  const segCount = 7;
  for (let k = 0; k < segCount; k++) {
    const u = k / (segCount - 1);
    const rad = k === 0 ? 0.60 : 0.66 - u * 0.40;
    const node = new THREE.Group();
    const bulb = new THREE.Mesh(sh.unitSphere, sh.skinMat);
    bulb.scale.set(rad, rad * 0.92, rad * 1.32);
    node.add(bulb);
    if (k === 1 || k === 3 || k === 5) {
      const band = new THREE.Mesh(sh.unitBand, sh.ringMat);
      band.scale.setScalar(rad);
      band.position.z = -rad * 0.62;
      node.add(band);
    }
    if (k === 0) {
      const lip = new THREE.Mesh(sh.lipGeo, sh.lipMat);
      lip.position.set(0, -0.04, 0.62);
      node.add(lip);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(sh.eyeGeo, sh.eyeMat);
        eye.position.set(sx * 0.28, 0.26, 0.45);
        node.add(eye);
      }
    }
    const baseZ = 1.45 - k * 0.66;
    const baseY = Math.max(0.24, rad * 0.86);
    node.position.set(0, baseY, baseZ);
    body.add(node);
    segs.push({ node, baseZ, baseY });
  }

  const splat = new THREE.Group();
  splat.add(new THREE.Mesh(sh.splatMainGeo, sh.slimeMat));
  for (let k = 0; k < 3; k++) {
    const a = k * 2.09 + 0.4;
    const dot = new THREE.Mesh(sh.splatDotGeo, sh.greenSlimeMat);
    dot.position.set(Math.cos(a) * 1.45, 0.01, Math.sin(a) * 1.45);
    splat.add(dot);
  }
  splat.position.y = 0.04;
  splat.visible = false;
  grp.add(splat);

  return { grp, body, segs, splat };
}

// 共享稀烂粑粑湿滑流淌纹理与基础几何体（洪流与瀑布复用，零重复创建开销）
let _poopLiquidShared = null;
function getPoopLiquidShared() {
  if (_poopLiquidShared) return _poopLiquidShared;
  const makeSludgeTex = (repX, repY) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#4e2b0d';
    g.fillRect(0, 0, 256, 256);
    // 纵向稀烂流体拉丝条纹
    for (let i = 0; i < 42; i++) {
      const x = ((i * 61) % 256);
      const w = 10 + ((i * 19) % 26);
      const grd = g.createLinearGradient(x, 0, x + w, 0);
      const tone = i % 3 === 0 ? '#784817' : i % 3 === 1 ? '#3b1e07' : '#966524';
      grd.addColorStop(0, 'rgba(78,43,13,0)');
      grd.addColorStop(0.5, tone);
      grd.addColorStop(1, 'rgba(78,43,13,0)');
      g.fillStyle = grd;
      g.fillRect(x, 0, w, 256);
    }
    // 稀泥泡沫波纹与未消化碎渣高光点
    for (let i = 0; i < 110; i++) {
      const x = (i * 73 + 19) % 256;
      const y = (i * 137 + 41) % 256;
      const rx = 3 + (i % 7);
      const ry = 8 + ((i * 5) % 18);
      g.fillStyle = i % 5 === 0 ? 'rgba(218,175,68,0.45)' : i % 2 === 0 ? 'rgba(138,88,28,0.55)' : 'rgba(42,20,5,0.48)';
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const floodTex = makeSludgeTex(2, 10);
  const fallTex = makeSludgeTex(2, 4);
  _poopLiquidShared = {
    floodTex,
    fallTex,
    floodMat: new THREE.MeshPhongMaterial({
      map: floodTex,
      color: 0xb68242,
      emissive: 0x2b1504,
      emissiveIntensity: 0.32,
      specular: 0xc29a58,
      shininess: 58,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    }),
    fallOuterMat: new THREE.MeshPhongMaterial({
      map: fallTex,
      color: 0xa46c2c,
      emissive: 0x2c1605,
      emissiveIntensity: 0.34,
      specular: 0xba8b48,
      shininess: 62,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    fallCoreMat: new THREE.MeshPhongMaterial({
      map: fallTex,
      color: 0xd19a45,
      emissive: 0x45260a,
      emissiveIntensity: 0.42,
      specular: 0xdcb46a,
      shininess: 68,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    poolMat: new THREE.MeshPhongMaterial({
      map: floodTex,
      color: 0x8d571e,
      emissive: 0x241204,
      emissiveIntensity: 0.28,
      specular: 0xaa7c3e,
      shininess: 60,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    chunkMat: new THREE.MeshPhongMaterial({
      color: 0x5c3410,
      emissive: 0x1e0f03,
      emissiveIntensity: 0.22,
      specular: 0x5e3c1a,
      shininess: 30,
    }),
    foamMat: new THREE.MeshPhongMaterial({
      color: 0xc99c4a,
      emissive: 0x3b2609,
      emissiveIntensity: 0.35,
      specular: 0xbb9955,
      shininess: 40,
      transparent: true,
      opacity: 0.76,
    }),
    rimMat: new THREE.MeshPhongMaterial({
      color: 0x4b1812,
      emissive: 0x1f0704,
      emissiveIntensity: 0.35,
      specular: 0x441c16,
      shininess: 24,
    }),
    chunkGeo: new THREE.DodecahedronGeometry(0.58, 0),
    foamGeo: new THREE.SphereGeometry(0.55, 8, 6),
    poolGeo: new THREE.CircleGeometry(1.0, 18).rotateX(-Math.PI / 2),
    ringGeo: new THREE.TorusGeometry(1.0, 0.16, 6, 18).rotateX(Math.PI / 2),
    fissureGeo: new THREE.TorusGeometry(1.0, 0.28, 7, 16).rotateX(Math.PI / 2),
    curtainOuterGeo: new THREE.CylinderGeometry(0.42, 0.62, 1.0, 12, 1, true),
    curtainInnerGeo: new THREE.CylinderGeometry(0.24, 0.40, 1.0, 10, 1, true),
  };
  return _poopLiquidShared;
}

// 稀烂粑粑洪流（贴合管底曲面的流淌泥浆河 + 随浪翻滚的稀泥块与泡沫）
function buildPoopFloodMesh(track, cfg) {
  const sh = getPoopLiquidShared();
  const grp = new THREE.Group();
  const L = track.length;
  const d0 = (((cfg.f0 || 0) % 1) + 1) % 1 * L;
  const d1 = (((cfg.f1 || 0.05) % 1) + 1) % 1 * L;
  const spanD = d1 >= d0 ? (d1 - d0) : (L - d0 + d1);
  const centerTheta = cfg.theta ?? 0;
  const halfArc = cfg.halfArc ?? 0.44;
  const segD = Math.max(24, Math.round(spanD / 6));
  const segA = 10;

  const vertCount = (segD + 1) * (segA + 1);
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const idx = [];
  const bTmp = {};

  for (let i = 0; i <= segD; i++) {
    const u = i / segD;
    const d = (d0 + u * spanD) % L;
    // 首尾渐变收口，防止生硬直切边缘
    const endFade = Math.sin(clamp(u, 0, 1) * Math.PI);
    const localHalf = halfArc * (0.28 + 0.72 * Math.pow(endFade, 0.45));
    for (let j = 0; j <= segA; j++) {
      const v = j / segA;
      const th = centerTheta + (v * 2 - 1) * localHalf;
      track.tubeBasis(d, th, bTmp);
      const edgeFade = Math.sin(v * Math.PI);
      const lift = 0.04 + 0.24 * edgeFade * endFade;
      const k = i * (segA + 1) + j;
      pos[k * 3] = bTmp.surfX + bTmp.Nx * lift;
      pos[k * 3 + 1] = bTmp.surfY + bTmp.Ny * lift;
      pos[k * 3 + 2] = bTmp.surfZ + bTmp.Nz * lift;
      uv[k * 2] = v;
      uv[k * 2 + 1] = (u * spanD) / 26;
    }
  }
  for (let i = 0; i < segD; i++) {
    for (let j = 0; j < segA; j++) {
      const a = i * (segA + 1) + j;
      const b = a + segA + 1;
      const c = a + 1;
      const dIdx = b + 1;
      idx.push(a, c, b, c, dIdx, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const riverMesh = new THREE.Mesh(geo, sh.floodMat);
  grp.add(riverMesh);

  // 8 颗顺着稀粑粑洪流翻滚冲刷的漂浮泥块/黄沫泡
  const chunks = [];
  for (let k = 0; k < 8; k++) {
    const isFoam = k % 2 === 1;
    const mesh = new THREE.Mesh(isFoam ? sh.foamGeo : sh.chunkGeo, isFoam ? sh.foamMat : sh.chunkMat);
    const sc = isFoam ? (0.65 + (k % 3) * 0.28) : (0.72 + (k % 4) * 0.22);
    mesh.scale.set(sc * 1.15, sc * 0.42, sc * 1.35);
    grp.add(mesh);
    chunks.push({
      mesh,
      u0: (k + 0.5) / 8,
      thOff: (((k * 37) % 100) / 100 - 0.5) * 1.35 * halfArc,
      phase: k * 1.3,
    });
  }

  const midD = (d0 + spanD * 0.5) % L;
  track.tubeBasis(midD, centerTheta, bTmp);
  return {
    grp,
    d0,
    spanD,
    midX: bTmp.surfX,
    midY: bTmp.surfY,
    midZ: bTmp.surfZ,
    cullR: spanD * 0.52 + 250,
    theta: centerTheta,
    halfArc,
    flow: cfg.flow ?? 1.1,
    push: cfg.push ?? 5.5,
    chunks,
    hitCdByRacer: new WeakMap(),
    fxCdByRacer: new WeakMap(),
  };
}

// 粑粑瀑布（从肠腔顶部裂口倾泻而下的浓稠稀烂泥瀑 + 落地沸腾泥潭与飞溅波纹）
function buildPoopFallMesh(track, cfg) {
  const sh = getPoopLiquidShared();
  const grp = new THREE.Group();
  const d = resolveD(track, cfg);
  const theta = cfg.theta ?? 0;
  const width = cfg.w ?? 7.2;

  const bBot = track.tubeBasis(d, theta, {});
  const R = bBot.tubeR || 20;
  const botX = bBot.surfX;
  const botY = bBot.surfY;
  const botZ = bBot.surfZ;

  // 垂直向上投射到管顶内壁，形成真实垂直倾泻瀑布柱
  const sinA = Math.sin(theta);
  const cosA = Math.cos(theta);
  const vertSpan = Math.max(10, R * 1.88 * Math.max(0.55, cosA));
  const topX = botX;
  const topY = botY + vertSpan;
  const topZ = botZ;
  const midX = (botX + topX) * 0.5;
  const midY = (botY + topY) * 0.5;
  const midZ = (botZ + topZ) * 0.5;

  // 1. 顶部肠壁裂口渗漏圈
  const fissure = new THREE.Mesh(sh.fissureGeo, sh.rimMat);
  fissure.position.set(topX, topY - 0.25, topZ);
  fissure.scale.set(width * 0.52, 1.1, width * 0.42);
  grp.add(fissure);

  // 2. 外层宽大稀烂泥幕 + 内层亮褐泥心柱
  const outerCol = new THREE.Mesh(sh.curtainOuterGeo, sh.fallOuterMat);
  outerCol.position.set(midX, midY, midZ);
  outerCol.scale.set(width, vertSpan, width * 0.62);
  grp.add(outerCol);

  const innerCol = new THREE.Mesh(sh.curtainInnerGeo, sh.fallCoreMat);
  innerCol.position.set(midX, midY, midZ);
  innerCol.scale.set(width * 0.85, vertSpan, width * 0.55);
  grp.add(innerCol);

  // 3. 落地溅射稀泥潭（贴合底部斜面）
  const poolGrp = new THREE.Group();
  orientToTubeSurface(poolGrp, bBot);
  const pool = new THREE.Mesh(sh.poolGeo, sh.poolMat);
  pool.position.y = 0.14;
  pool.scale.set(width * 0.95, 1, width * 0.95);
  poolGrp.add(pool);

  const ring = new THREE.Mesh(sh.ringGeo, sh.foamMat);
  ring.position.y = 0.24;
  ring.scale.set(width * 0.52, 0.9, width * 0.52);
  poolGrp.add(ring);

  // 4 颗不断从潭底炸起又落下的溅射稀泥团
  const splashes = [];
  for (let k = 0; k < 4; k++) {
    const spMesh = new THREE.Mesh(k % 2 === 0 ? sh.foamGeo : sh.chunkGeo, k % 2 === 0 ? sh.foamMat : sh.chunkMat);
    const ang = (k / 4) * Math.PI * 2 + 0.4;
    poolGrp.add(spMesh);
    splashes.push({ mesh: spMesh, ang, phase: k * 0.25, rad: width * 0.46 });
  }
  grp.add(poolGrp);

  return {
    grp,
    d,
    theta,
    lat: theta * R,
    width,
    hitR: width * 0.44 + 0.75,
    botX,
    botY,
    botZ,
    topX,
    topY,
    topZ,
    outerCol,
    innerCol,
    ring,
    splashes,
    phase: d * 0.03 + sinA,
    hitCdByRacer: new WeakMap(),
  };
}

function resolveD(track, spec) {
  if (typeof spec.d === 'number') return ((spec.d % track.length) + track.length) % track.length;
  if (typeof spec.f === 'number') return (((spec.f % 1) + 1) % 1) * track.length;
  if (spec.at) return track.dAt(spec.at[0], spec.at[1]);
  return 0;
}

export function buildMapHazards(track, theme, parent) {
  track.animals = [];
  track.explosives = [];
  track.acidPools = [];
  track.pustules = [];
  track.dungBalls = [];
  track.poopFloods = [];
  track.poopFalls = [];
  track.villiPatches = [];
  track.villiTethers = [];
  track.bileJets = [];
  track.ascarisBabies = [];

  const hw = track.halfW;

  // 1. 路过的小动物交互点（高速平原：斜穿、顺道逛、扭着跑、兜圈子）
  if (Array.isArray(theme.animals) && theme.animals.length) {
    const modes = ['crossDiag', 'laneRoam', 'zigzag', 'orbit'];
    for (let i = 0; i < theme.animals.length; i++) {
      const cfg = theme.animals[i];
      const d = resolveD(track, cfg);
      const maxLat = Math.max(2.5, hw - 1.8);
      const kind = cfg.kind || ['rabbit', 'duck', 'dog'][i % 3];
      const mode = cfg.mode || modes[i % modes.length];
      const speed = cfg.speed ?? 5.6;
      const phase = cfg.phase ?? i * 0.9;
      const baseLat = clamp(Math.sin(phase * 1.7) * (maxLat * 0.68), -(maxLat - 2), maxLat - 2);
      const { grp, body, splat, anim } = buildRealisticAnimalMesh(kind, i);
      const lat0 = mode === 'laneRoam' ? baseLat : Math.sin(phase) * maxLat * 0.8;
      const off = track.surfaceOffset(d, lat0, {});
      grp.position.set(off.x, off.surfY, off.z);
      grp.rotation.set(off.rotX, off.rotY, off.rotZ, 'YXZ');
      parent.add(grp);
      track.animals.push({
        kind,
        mode,
        baseD: d,
        d,
        baseLat,
        dirD: i % 2 === 0 ? 1 : -1,
        s: { ...off },
        maxLat,
        lat: lat0,
        heading: off.hd,
        speed,
        phase,
        travelT: 0,
        state: 'roaming',
        respawnT: 0,
        flyT: 0,
        flyVel: new THREE.Vector3(),
        x: off.x,
        y: off.surfY,
        z: off.z,
        grp,
        body,
        splat,
        anim,
        panic: 0,
        startleT: 0,
        fleeT: 0,
        fleeLatDir: i % 2 === 0 ? 1 : -1,
        fleeDDir: 1,
        jukeT: 0,
        lookYaw: 0,
        dodgeTilt: 0,
        animPhase: phase,
      });
    }
  }

  // 2. 爆炸物油桶/炸药（火山加油站）
  if (Array.isArray(theme.explosives) && theme.explosives.length) {
    for (const cfg of theme.explosives) {
      const d = resolveD(track, cfg);
      const lat = clamp(cfg.lat ?? 0, -(hw - 1.6), hw - 1.6);
      const off = track.surfaceOffset(d, lat, {});
      const { grp, beacon, emberMat, ringMat } = buildExplosiveBarrel();
      grp.position.set(off.x, off.surfY, off.z);
      grp.rotation.set(off.rotX, off.rotY, off.rotZ, 'YXZ');
      parent.add(grp);
      track.explosives.push({
        d,
        lat,
        x: off.x,
        y: off.surfY,
        z: off.z,
        radius: 2.35,
        active: true,
        respawnT: 0,
        chainT: 0,
        grp,
        beacon,
        emberMat,
        ringMat,
      });
    }
  }

  // 3. 酸液体积液池（十二指大道：按局部管径弧壁贴合，支持 theta 或 lat）
  if (Array.isArray(theme.acidPools) && theme.acidPools.length) {
    for (const cfg of theme.acidPools) {
      const d = resolveD(track, cfg);
      const tubeR = track.isTube ? track.tubeRadiusAt(d) : 0;
      const r = cfg.r ?? 4.5;
      const latLim = track.isTube ? Math.max(2, tubeR * 0.9 - r) : Math.max(2, hw - r - 0.6);
      const rawLat = typeof cfg.theta === 'number' && track.isTube ? cfg.theta * tubeR : (cfg.lat ?? 0);
      const lat = clamp(rawLat, -latLim, latLim);
      const off = track.surfaceOffset(d, lat, {});
      const { grp, bubbles, outerMat } = buildAcidPoolMesh(r, tubeR);
      const lift = 0.045;
      grp.position.set(
        off.x - off.rx * Math.sin(off.theta) * lift,
        off.surfY + Math.cos(off.theta) * lift,
        off.z - off.rz * Math.sin(off.theta) * lift,
      );
      grp.rotation.set(off.rotX, off.rotY, off.rotZ, 'YXZ');
      parent.add(grp);
      track.acidPools.push({
        d,
        lat,
        x: off.x,
        y: off.surfY,
        z: off.z,
        r,
        grp,
        bubbles,
        outerMat,
        hitCdByRacer: new WeakMap(),
      });
    }
  }

  // 4. 脓疱软障碍物（十二指大道：金黄脓液 + 红血丝血管）
  if (Array.isArray(theme.pustules) && theme.pustules.length) {
    for (let i = 0; i < theme.pustules.length; i++) {
      const cfg = theme.pustules[i];
      const d = resolveD(track, cfg);
      const theta = cfg.theta ?? 0;
      const r = cfg.r ?? 2.3;
      const b = track.tubeBasis(d, theta, _hzB);
      const { grp, sac, splat, coreMat, skinMat } = buildPustuleMesh(r);
      orientToTubeSurface(grp, b);
      parent.add(grp);
      const centerH = r * 0.42;
      track.pustules.push({
        idx: i,
        d,
        theta,
        lat: theta * b.tubeR,
        r,
        x: b.surfX + b.Nx * centerH,
        y: b.surfY + b.Ny * centerH,
        z: b.surfZ + b.Nz * centerH,
        nx: b.Nx,
        ny: b.Ny,
        nz: b.Nz,
        active: true,
        respawnT: 0,
        phase: i * 1.15,
        grp,
        sac,
        splat,
        coreMat,
        skinMat,
      });
    }
  }

  // 5. 翻滚粪球（沿赛道逆时针滚动，内部改为纯自发光内壁，彻底去掉额外点光源避免全场景片元着色器降帧）
  track.dungInnerLight = null;
  if (Array.isArray(theme.dungBalls) && theme.dungBalls.length) {
    for (let i = 0; i < theme.dungBalls.length; i++) {
      const cfg = theme.dungBalls[i];
      const d = resolveD(track, cfg);
      const theta = cfg.theta ?? 0;
      const speed = cfg.speed ?? 11.5;
      const b = track.tubeBasis(d, theta, _hzB);
      const ballR = track.isTube ? 0.5 * b.tubeR : 6.0;
      const { grp, spinGrp, outerShell, outerMat, innerGroup, maggots } = buildDungBallMesh();
      grp.scale.setScalar(ballR);
      orientToTubeSurface(grp, b);
      grp.position.set(b.surfX + b.Nx * ballR, b.surfY + b.Ny * ballR, b.surfZ + b.Nz * ballR);
      parent.add(grp);
      track.dungBalls.push({
        idx: i,
        baseD: d,
        d,
        theta,
        speed,
        radius: ballR,
        cx: grp.position.x,
        cy: grp.position.y,
        cz: grp.position.z,
        spinAng: 0,
        grp,
        spinGrp,
        outerShell,
        outerMat,
        innerGroup,
        maggots,
      });
    }
  }

  // 6. 肠道绒毛密集触手丛 + 共享物理拉扯触手绳池
  if (Array.isArray(theme.villiPatches) && theme.villiPatches.length) {
    for (let i = 0; i < theme.villiPatches.length; i++) {
      const cfg = theme.villiPatches[i];
      const d = resolveD(track, cfg);
      const theta = cfg.theta ?? 0;
      const r = cfg.r ?? 3.1;
      const b = track.tubeBasis(d, theta, _hzB);
      const { grp, tentacles } = buildVilliClusterMesh(r);
      orientToTubeSurface(grp, b);
      parent.add(grp);
      const hitH = 0.85;
      track.villiPatches.push({
        idx: i,
        d,
        theta,
        lat: theta * b.tubeR,
        r,
        x: b.surfX + b.Nx * hitH,
        y: b.surfY + b.Ny * hitH,
        z: b.surfZ + b.Nz * hitH,
        surfX: b.surfX,
        surfY: b.surfY,
        surfZ: b.surfZ,
        nx: b.Nx,
        ny: b.Ny,
        nz: b.Nz,
        lx: b.Lx,
        ly: b.Ly,
        lz: b.Lz,
        tx: b.Tx,
        ty: b.Ty,
        tz: b.Tz,
        grp,
        tentacles,
      });
    }

    const tetherGeo = new THREE.CylinderGeometry(0.10, 0.22, 1.0, 6);
    const tetherMat = new THREE.MeshPhongMaterial({
      color: 0xc2446d,
      emissive: 0x5c142a,
      emissiveIntensity: 0.42,
      specular: 0x994462,
      shininess: 40,
    });
    for (let k = 0; k < 28; k++) {
      const mesh = new THREE.Mesh(tetherGeo, tetherMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      parent.add(mesh);
      track.villiTethers.push(mesh);
    }
  }

  // 7. 十二指肠降部大乳头/小乳头高压胆汁喷射口
  if (Array.isArray(theme.bileJets) && theme.bileJets.length) {
    for (let i = 0; i < theme.bileJets.length; i++) {
      const cfg = theme.bileJets[i];
      const d = resolveD(track, cfg);
      const theta = cfg.theta ?? -0.88;
      const isMajor = i === 0;
      const b = track.tubeBasis(d, theta, _hzB);
      const jetLen = (b.tubeR || 13.5) * 1.48;
      const { grp, mound, jetGrp, lipMat, jetMat, coreMat } = buildBileJetMesh(jetLen, isMajor);
      orientToTubeSurface(grp, b);
      parent.add(grp);

      // 局部瞄准方向：dir = normalize(0.78 * N_in - 0.62 * L_surf)
      const dirLen = Math.hypot(0.78, 0.62);
      const kN = 0.78 / dirLen;
      const kL = -0.62 / dirLen;
      const ax = kN * b.Nx + kL * b.Lx;
      const ay = kN * b.Ny + kL * b.Ly;
      const az = kN * b.Nz + kL * b.Lz;
      const baseOff = (isMajor ? 2.8 : 2.15) * 0.42;
      const p0x = b.surfX + b.Nx * baseOff;
      const p0y = b.surfY + b.Ny * baseOff;
      const p0z = b.surfZ + b.Nz * baseOff;
      track.bileJets.push({
        idx: i,
        d,
        theta,
        avoidLat: 0,
        period: cfg.period ?? 4.4,
        phase: cfg.phase ?? 0,
        jetLen,
        hitR: isMajor ? 2.6 : 2.15,
        spurtActive: false,
        p0x,
        p0y,
        p0z,
        p1x: p0x + ax * jetLen,
        p1y: p0y + ay * jetLen,
        p1z: p0z + az * jetLen,
        grp,
        mound,
        jetGrp,
        lipMat,
        jetMat,
        coreMat,
        hitCdByRacer: new WeakMap(),
      });
    }
  }

  // 8. 十二指大道蛔虫宝宝交互点（沿肠壁或分支细洞蠕动游走，可Q/E拍飞或大喷撞飞）
  if (Array.isArray(theme.ascarisBabies) && theme.ascarisBabies.length) {
    for (let i = 0; i < theme.ascarisBabies.length; i++) {
      const cfg = theme.ascarisBabies[i];
      const segTrack = cfg.branch ? (track.branchById?.(cfg.branch) || track) : track;
      const d = resolveD(segTrack, cfg);
      const theta = cfg.theta ?? 0;
      const dir = cfg.dir ?? (i % 2 === 0 ? 1 : -1);
      const b = segTrack.tubeBasis(d, theta, _hzB);
      const { grp, body, segs, splat } = buildAscarisBabyMesh();
      orientToTubeSurface(grp, b);
      parent.add(grp);
      track.ascarisBabies.push({
        idx: i,
        branch: cfg.branch || null,
        segTrack,
        baseD: d,
        d,
        baseTheta: theta,
        theta,
        lat: theta * b.tubeR,
        dir,
        speed: cfg.speed ?? 6.8,
        phase: i * 1.15,
        travelT: 0,
        state: 'roaming',
        respawnT: 0,
        flyT: 0,
        flyVel: new THREE.Vector3(),
        x: b.surfX,
        y: b.surfY,
        z: b.surfZ,
        grp,
        body,
        segs,
        splat,
      });
    }
  }

  // 9. 十二指大道稀烂粑粑洪流（沿大腔底壁与陡坡奔涌的流淌稀泥河）
  if (track.isTube && Array.isArray(theme.poopFloods) && theme.poopFloods.length) {
    for (let i = 0; i < theme.poopFloods.length; i++) {
      const pf = buildPoopFloodMesh(track, theme.poopFloods[i]);
      parent.add(pf.grp);
      track.poopFloods.push(pf);
    }
  }

  // 10. 十二指大道粑粑瀑布（从管顶裂口垂直倾泻到管底溅起稀泥潭）
  if (track.isTube && Array.isArray(theme.poopFalls) && theme.poopFalls.length) {
    for (let i = 0; i < theme.poopFalls.length; i++) {
      const wf = buildPoopFallMesh(track, theme.poopFalls[i]);
      parent.add(wf.grp);
      track.poopFalls.push(wf);
    }
  }
}

export function resetMapHazards(track) {
  if (!track) return;
  if (track.animals) {
    for (const a of track.animals) {
      a.state = 'roaming';
      a.respawnT = 0;
      a.flyT = 0;
      a.travelT = 0;
      a.d = a.baseD;
      a.grp.visible = true;
      a.body.visible = true;
      a.body.scale.set(1, 1, 1);
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.splat.visible = false;
      a.grp.rotation.set(0, a.heading || 0, 0);
      a.panic = 0;
      a.startleT = 0;
      a.fleeT = 0;
      a.jukeT = 0;
      a.lookYaw = 0;
      a.dodgeTilt = 0;
      resetAnimalPanicVisuals(a);
    }
  }
  if (track.explosives) {
    for (const ex of track.explosives) {
      ex.active = true;
      ex.respawnT = 0;
      ex.chainT = 0;
      ex.grp.visible = true;
    }
  }
  if (track.acidPools) {
    for (const ap of track.acidPools) {
      ap.hitCdByRacer = new WeakMap();
    }
  }
  if (track.pustules) {
    for (const pu of track.pustules) {
      pu.active = true;
      pu.respawnT = 0;
      pu.sac.visible = true;
      pu.splat.visible = false;
    }
  }
  if (track.dungInnerLight) track.dungInnerLight.intensity = 0;
  if (track.dungBalls) {
    for (const db of track.dungBalls) {
      db.d = db.baseD;
      db.spinAng = 0;
      db.outerShell.visible = true;
      if (db.innerGroup) db.innerGroup.visible = false;
      db.grp.visible = true;
    }
  }
  if (track.villiTethers) {
    for (const m of track.villiTethers) m.visible = false;
  }
  if (track.bileJets) {
    for (const bj of track.bileJets) {
      bj.spurtActive = false;
      bj.hitCdByRacer = new WeakMap();
      bj.jetGrp.visible = false;
    }
  }
  if (track.ascarisBabies) {
    for (const wb of track.ascarisBabies) {
      wb.state = 'roaming';
      wb.respawnT = 0;
      wb.flyT = 0;
      wb.travelT = 0;
      wb.d = wb.baseD;
      wb.theta = wb.baseTheta;
      const b = wb.segTrack.tubeBasis(wb.d, wb.theta, _hzB);
      wb.x = b.surfX;
      wb.y = b.surfY;
      wb.z = b.surfZ;
      wb.lat = wb.theta * b.tubeR;
      orientToTubeSurface(wb.grp, b);
      wb.grp.visible = true;
      wb.body.visible = true;
      wb.body.scale.set(1, 1, 1);
      wb.body.position.set(0, 0, 0);
      wb.body.rotation.set(0, 0, 0);
      wb.splat.visible = false;
    }
  }
  if (track.poopFloods) {
    for (const pf of track.poopFloods) {
      pf.hitCdByRacer = new WeakMap();
      pf.fxCdByRacer = new WeakMap();
      pf.grp.visible = true;
    }
  }
  if (track.poopFalls) {
    for (const wf of track.poopFalls) {
      wf.hitCdByRacer = new WeakMap();
      wf.grp.visible = true;
    }
  }
}

export function updateMapHazards(track, dt, time, racers = null, player = null) {
  if (!track) return;

  if (track.animals) {
    const L = track.length;
    for (const a of track.animals) {
      if (a.state === 'roaming') {
        a.travelT += dt;
        const prevX = a.x;
        const prevZ = a.z;
        const prevHeading = a.heading || 0;

        // 感知冲过来的赛车：提前 74 米就警觉，靠近立刻炸毛惊跳、急促变向逃窜
        let bestThreat = 0;
        let threatRacer = null;
        let threatDist = 999;
        if (racers && racers.length) {
          for (let ri = 0; ri < racers.length; ri++) {
            const r = racers[ri];
            if (!r || r.resetT > 0 || r.trainAirT > 0 || r.policeGone) continue;
            if (Math.abs((r.y ?? a.y) - a.y) > 8.5) continue;
            const rdx = a.x - r.x;
            const rdz = a.z - r.z;
            const distSq = rdx * rdx + rdz * rdz;
            if (distSq > 74 * 74) continue;
            const dist = Math.sqrt(distSq);
            const rHd = r.hd ?? 0;
            const invD = dist > 0.001 ? 1 / dist : 0;
            // 赛车朝向是否正冲着小动物而来
            const approachDot = (Math.sin(rHd) * rdx + Math.cos(rHd) * rdz) * invD;
            const speedBoost = clamp((Math.abs(r.s || 0) - 10) / 55, 0, 1);
            let thr = 0;
            if (approachDot > 0.12) {
              thr = clamp((74 - dist) / 52, 0, 1) * (0.62 + 0.38 * approachDot) * (0.75 + 0.35 * speedBoost);
            } else if (dist < 32) {
              thr = clamp((32 - dist) / 26, 0, 1) * 0.85;
            }
            if (dist < 22) thr = Math.max(thr, clamp((26 - dist) / 14, 0, 1));
            if (thr > bestThreat) {
              bestThreat = thr;
              threatRacer = r;
              threatDist = dist;
            }
          }
        }

        // 瞬间炸毛惊跳触发（从悠闲刚发现车冲来，立刻跳空一激灵）
        if (bestThreat >= 0.32 && (a.panic || 0) < 0.28 && (a.fleeT || 0) <= 0.1) {
          a.startleT = 0.30;
          a.fleeT = 2.4;
          a.jukeT = 0.32 + (Math.abs(Math.sin(a.phase * 7.1 + time)) * 0.28);
          if (threatRacer) {
            const rLat = (threatRacer.x - a.s.x) * a.s.rx + (threatRacer.z - a.s.z) * a.s.rz;
            let latDir = a.lat >= rLat ? 1 : -1;
            // 如果已经在路边贴墙了，急眼了直接往反方向横穿保命
            if ((latDir > 0 && a.lat > a.maxLat - 2.2) || (latDir < 0 && a.lat < -a.maxLat + 2.2)) {
              latDir = -latDir;
            }
            a.fleeLatDir = latDir;
            const fwdDot = (a.x - threatRacer.x) * a.s.tx + (a.z - threatRacer.z) * a.s.tz;
            a.fleeDDir = fwdDot >= -2 ? 1 : -1;
          }
        }

        if (bestThreat > 0.22) {
          a.fleeT = Math.max(a.fleeT || 0, 1.15);
        }
        if ((a.startleT || 0) > 0) a.startleT = Math.max(0, a.startleT - dt);
        if ((a.fleeT || 0) > 0) a.fleeT = Math.max(0, a.fleeT - dt);

        // 惊慌度极速飙升、车过之后缓一会儿再冷静
        const targetPanic = Math.max(bestThreat, (a.fleeT || 0) > 0 ? 0.55 : 0);
        const riseRate = targetPanic > (a.panic || 0) ? 9.5 : 1.45;
        a.panic = clamp((a.panic || 0) + (targetPanic - (a.panic || 0)) * Math.min(1, dt * riseRate), 0, 1);

        if (a.panic > 0.25) {
          // 急慌逃窜：前 0.14 秒惊跳顿一下转身，紧接着以 2.6~3.4 倍速度狂奔闪避
          if ((a.startleT || 0) <= 0.14) {
            const panicSpeed = a.speed * (1.35 + a.panic * 2.25);
            a.jukeT = (a.jukeT || 0) - dt;
            // 贴脸极度危险时急眼了来回乱窜急变向
            if (a.jukeT <= 0 && threatDist < 28) {
              a.jukeT = 0.36 + Math.abs(Math.cos(time * 9.3 + a.phase)) * 0.28;
              if (threatRacer) {
                const rLat = (threatRacer.x - a.s.x) * a.s.rx + (threatRacer.z - a.s.z) * a.s.rz;
                const awayLat = a.lat >= rLat ? 1 : -1;
                // 偶尔慌不择路扭一下再折返，像受惊野兔和急眼鸭子
                a.fleeLatDir = Math.abs(a.lat - rLat) < 3.0 ? awayLat : -a.fleeLatDir;
              } else {
                a.fleeLatDir = -a.fleeLatDir;
              }
            }
            const nextLat = a.lat + a.fleeLatDir * panicSpeed * 0.95 * dt;
            if (nextLat >= a.maxLat) {
              a.lat = a.maxLat;
              a.fleeLatDir = -1;
            } else if (nextLat <= -a.maxLat) {
              a.lat = -a.maxLat;
              a.fleeLatDir = 1;
            } else {
              a.lat = nextLat;
            }
            a.d = ((a.d + a.fleeDDir * panicSpeed * 0.72 * dt) % L + L) % L;
            a.baseD = a.d;
            a.baseLat = clamp(a.lat, -(a.maxLat - 2), a.maxLat - 2);
          }
        } else {
          // 平时悠闲溜达（平稳过渡，绝不瞬移回原位）
          let targetLat = a.lat;
          if (a.mode === 'laneRoam') {
            a.d = ((a.d + a.dirD * a.speed * 0.92 * dt) % L + L) % L;
            targetLat = clamp(a.baseLat + Math.sin(a.phase + a.travelT * 1.1) * 2.4, -a.maxLat, a.maxLat);
          } else if (a.mode === 'zigzag') {
            a.d = ((a.d + a.dirD * a.speed * 0.64 * dt) % L + L) % L;
            const zAng = a.phase + a.travelT * (a.speed / 4.8);
            targetLat = clamp((Math.sin(zAng) * 0.78 + Math.sin(zAng * 2.3) * 0.22) * a.maxLat, -a.maxLat, a.maxLat);
          } else if (a.mode === 'orbit') {
            const oAng = a.phase + a.travelT * (a.speed / 7.5);
            a.d = ((a.d + Math.cos(oAng) * a.speed * 0.68 * dt) % L + L) % L;
            targetLat = clamp(a.baseLat + Math.sin(oAng) * 5.2, -a.maxLat, a.maxLat);
          } else {
            const omega = a.speed / Math.max(3, a.maxLat);
            const angle = a.phase + a.travelT * omega * 0.85;
            targetLat = Math.sin(angle) * a.maxLat;
            a.d = ((a.d + a.dirD * a.speed * 0.72 * dt) % L + L) % L;
          }
          const maxStep = a.speed * 1.35 * dt;
          a.lat = clamp(a.lat + clamp(targetLat - a.lat, -maxStep, maxStep), -a.maxLat, a.maxLat);
        }

        const off = track.surfaceOffset(a.d, a.lat, a.s);
        a.x = off.x;
        a.y = off.surfY;
        a.z = off.z;
        const dx = a.x - prevX;
        const dz = a.z - prevZ;
        if (dx * dx + dz * dz > 1e-6) {
          const desiredHd = Math.atan2(dx, dz);
          const turnRate = a.panic > 0.25 ? 16 : 9;
          a.heading = prevHeading + wrapAngle(desiredHd - prevHeading) * Math.min(1, dt * turnRate);
        } else if (threatRacer && (a.startleT || 0) > 0.14) {
          // 惊跳停顿那一下先猛回头面向冲过来的车
          const faceRacer = Math.atan2(threatRacer.x - a.x, threatRacer.z - a.z);
          a.heading = prevHeading + wrapAngle(faceRacer - prevHeading) * Math.min(1, dt * 18);
        }

        // 计算急转弯侧倾与惊慌回头瞄向赛车的颈部偏角
        const turnDelta = wrapAngle((a.heading || 0) - prevHeading) / Math.max(dt, 0.008);
        a.dodgeTilt = lerp(a.dodgeTilt || 0, clamp(turnDelta * 0.12, -0.75, 0.75), Math.min(1, dt * 10));
        let desiredLook = 0;
        if (threatRacer && (a.panic > 0.18 || (a.startleT || 0) > 0)) {
          const angToCar = Math.atan2(threatRacer.x - a.x, threatRacer.z - a.z);
          desiredLook = clamp(wrapAngle(angToCar - (a.heading || 0)), -1.25, 1.25);
        }
        a.lookYaw = lerp(a.lookYaw || 0, desiredLook, Math.min(1, dt * 14));

        a.grp.position.set(a.x, a.y, a.z);
        a.grp.rotation.set(off.rotX, a.heading, off.rotZ, 'YXZ');
        animateRealisticAnimal(a, time, dt);
      } else if (a.state === 'flyingToSun') {
        a.flyT += dt;
        a.grp.position.addScaledVector(a.flyVel, dt);
        a.body.rotation.x += dt * 14;
        a.body.rotation.y += dt * 19;
        a.body.rotation.z += dt * 11;
        const shrink = clamp(1 - (a.flyT - 1.2) / 1.2, 0.04, 1);
        a.body.scale.setScalar(shrink);
        if (a.flyT >= 2.35) {
          a.state = 'waitingRespawn';
          a.respawnT = 8.5;
          a.grp.visible = false;
        }
      } else if (a.state === 'waitingRespawn') {
        a.respawnT -= dt;
        if (a.respawnT <= 0) {
          a.state = 'roaming';
          a.body.scale.set(1, 1, 1);
          a.body.position.set(0, 0, 0);
          a.body.rotation.set(0, 0, 0);
          a.splat.visible = false;
          a.grp.visible = true;
          a.panic = 0;
          a.startleT = 0;
          a.fleeT = 0;
          a.jukeT = 0;
          a.lookYaw = 0;
          a.dodgeTilt = 0;
          resetAnimalPanicVisuals(a);
        }
      }
    }
  }

  if (track.explosives) {
    for (const ex of track.explosives) {
      if (!ex.active) continue;
      const pulse = 1.8 + Math.sin(time * 9 + ex.d) * 1.4;
      ex.emberMat.emissiveIntensity = pulse;
      ex.beacon.scale.setScalar(0.85 + Math.sin(time * 9 + ex.d) * 0.25);
      if (ex.ringMat) ex.ringMat.opacity = 0.42 + Math.sin(time * 8 + ex.d) * 0.28;
    }
  }

  const refActor = player || (racers && racers[0]) || null;
  const doTubeCull = !!(track.isTube && refActor);
  const refX = refActor ? refActor.x : 0;
  const refY = refActor ? refActor.y : 0;
  const refZ = refActor ? refActor.z : 0;
  const CULL_DIST2 = 250 * 250;

  if (track.acidPools) {
    for (const ap of track.acidPools) {
      if (doTubeCull) {
        const dx = ap.x - refX, dy = ap.y - refY, dz = ap.z - refZ;
        const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
        ap.grp.visible = vis;
        if (!vis) continue;
      }
      ap.outerMat.emissiveIntensity = 0.65 + Math.sin(time * 3.2 + ap.d) * 0.22;
      for (const b of ap.bubbles) {
        const cyc = (time * 1.15 + b.userData.phase) % 1;
        b.position.y = (b.userData.baseY ?? 0.08) + cyc * 0.48;
        b.scale.setScalar(b.userData.baseScale * Math.sin(cyc * Math.PI));
      }
    }
  }

  // 脓疱脉冲鼓胀动画与重生
  if (track.pustules) {
    for (const pu of track.pustules) {
      if (!pu.active) {
        pu.respawnT -= dt;
        if (pu.respawnT <= 4.5) pu.splat.visible = false;
        if (pu.respawnT <= 0) {
          pu.active = true;
          pu.sac.visible = true;
          pu.splat.visible = false;
        }
      }
      if (doTubeCull) {
        const dx = pu.x - refX, dy = pu.y - refY, dz = pu.z - refZ;
        const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
        pu.grp.visible = vis;
        if (!vis) continue;
      }
      if (pu.active) {
        const throb = pu.r * (1.0 + Math.sin(time * 4.2 + pu.phase) * 0.085);
        pu.sac.scale.set(throb, pu.r * (1.0 + Math.cos(time * 4.2 + pu.phase) * 0.11), throb);
        pu.coreMat.emissiveIntensity = 0.9 + Math.sin(time * 4.2 + pu.phase) * 0.35;
      }
    }
  }

  // 翻滚粪球逆时针滚动 + 局部管径自适应缩放 + 仅卷入时开启内部景深与共享点光源
  if (track.dungBalls && track.dungBalls.length) {
    const L = track.length;
    let activeDungForLight = null;
    for (const db of track.dungBalls) {
      db.d = ((db.d - db.speed * dt) % L + L) % L;
      const b = track.tubeBasis(db.d, db.theta, _hzB);
      const ballR = track.isTube ? 0.5 * b.tubeR : 6.0;
      db.radius = ballR;
      db.spinAng -= (db.speed / Math.max(1.5, ballR)) * dt;
      db.cx = b.surfX + b.Nx * ballR;
      db.cy = b.surfY + b.Ny * ballR;
      db.cz = b.surfZ + b.Nz * ballR;

      const playerInside = !!(player && player.dungBallT > 0 && player.dungBallRef === db);
      if (playerInside) activeDungForLight = db;
      let vis = true;
      if (doTubeCull && !playerInside) {
        const dx = db.cx - refX, dy = db.cy - refY, dz = db.cz - refZ;
        vis = dx * dx + dy * dy + dz * dz < (CULL_DIST2 + 80 * 80);
      }
      db.grp.visible = vis;
      if (!vis) continue;

      orientToTubeSurface(db.grp, b);
      db.grp.position.set(db.cx, db.cy, db.cz);
      db.grp.scale.setScalar(ballR);
      db.spinGrp.rotation.x = db.spinAng;
      db.spinGrp.rotation.z = Math.sin(time * 1.1 + db.idx) * 0.18;

      db.outerShell.visible = !playerInside;
      if (db.innerGroup) db.innerGroup.visible = playerInside;

      // 仅在玩家钻进粪球内部时才驱动 12 条蛆虫动画，平时彻底跳过
      if (playerInside) {
        for (let i = 0; i < db.maggots.length; i++) {
          const mg = db.maggots[i];
          const ph = time * 6.5 + mg.userData.phase;
          mg.position.set(
            mg.userData.bx + Math.sin(ph) * 0.05,
            mg.userData.by + Math.cos(ph * 1.3) * 0.05,
            mg.userData.bz + Math.sin(ph * 0.9) * 0.05,
          );
          mg.rotation.z += dt * 2.4;
        }
      }
    }
    if (track.dungInnerLight) {
      if (activeDungForLight) {
        track.dungInnerLight.position.set(activeDungForLight.cx, activeDungForLight.cy, activeDungForLight.cz);
        track.dungInnerLight.intensity = 4.5;
      } else {
        track.dungInnerLight.intensity = 0;
      }
    }
  }

  // 肠道绒毛自然扭摆（仅近距视距内激活绘制与摆动）+ 动态拉扯被黏住的赛车身体各个节点
  if (track.villiPatches && track.villiPatches.length) {
    for (const vp of track.villiPatches) {
      if (doTubeCull) {
        const dx = vp.x - refX, dy = vp.y - refY, dz = vp.z - refZ;
        const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
        vp.grp.visible = vis;
        if (!vis) continue;
      }
      for (let i = 0; i < vp.tentacles.length; i++) {
        const tn = vp.tentacles[i];
        const ph = time * tn.spd + tn.phase;
        tn.mesh.rotation.x = tn.baseRx + Math.sin(ph) * tn.amp;
        tn.mesh.rotation.z = tn.baseRz + Math.cos(ph * 0.85) * tn.amp;
      }
    }

    if (track.villiTethers && track.villiTethers.length) {
      let used = 0;
      if (racers && racers.length) {
        for (const r of racers) {
          if (!(r.villiT > 0 && r.villiAnchor)) continue;
          const anc = r.villiAnchor;
          const nodes = getRacerBodyNodes(r);
          const maxForRacer = r.isPlayer ? Math.min(5, nodes.length) : Math.min(3, nodes.length);
          for (let k = 0; k < maxForRacer && used < track.villiTethers.length; k++) {
            const tether = track.villiTethers[used++];
            const ang = (k / Math.max(1, maxForRacer)) * Math.PI * 2 + anc.idx * 0.7;
            const spread = anc.r * 0.45;
            _hzV1.set(
              anc.surfX + (anc.lx * Math.cos(ang) + anc.tx * Math.sin(ang)) * spread,
              anc.surfY + (anc.ly * Math.cos(ang) + anc.ty * Math.sin(ang)) * spread,
              anc.surfZ + (anc.lz * Math.cos(ang) + anc.tz * Math.sin(ang)) * spread,
            );
            nodes[k].getWorldPosition(_hzV2);
            _hzDir.subVectors(_hzV2, _hzV1);
            const dist = _hzDir.length();
            if (dist < 0.05) {
              tether.visible = false;
              continue;
            }
            _hzMid.addVectors(_hzV1, _hzV2).multiplyScalar(0.5);
            tether.position.copy(_hzMid);
            _hzQ.setFromUnitVectors(_hzDefaultUp, _hzDir.divideScalar(dist));
            tether.quaternion.copy(_hzQ);
            tether.scale.set(1, dist, 1);
            tether.visible = true;
          }
        }
      }
      for (let i = used; i < track.villiTethers.length; i++) {
        track.villiTethers[i].visible = false;
      }
    }
  }

  // 7. 胆汁/胰液乳头周期性蓄力鼓胀 + 喷射水柱动画
  if (track.bileJets && track.bileJets.length) {
    for (const bj of track.bileJets) {
      const cyc = ((time + bj.phase) % bj.period) / bj.period;
      if (cyc < 0.30) {
        bj.spurtActive = false;
      } else if (cyc < 0.72) {
        const u = (cyc - 0.30) / 0.42;
        const reach = u < 0.12 ? u / 0.12 : u > 0.86 ? (1 - u) / 0.14 : 1.0;
        bj.spurtActive = reach > 0.35;
      } else {
        bj.spurtActive = false;
      }
      if (doTubeCull) {
        const dx = bj.p0x - refX, dy = bj.p0y - refY, dz = bj.p0z - refZ;
        const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
        bj.grp.visible = vis;
        if (!vis) continue;
      }
      if (cyc < 0.30) {
        const w = cyc / 0.30;
        const swell = 1.0 + Math.sin(w * Math.PI * 3) * 0.14;
        bj.mound.scale.set(1.1 * swell, 0.58 * (1 + w * 0.35), 1.35 * swell);
        bj.lipMat.emissiveIntensity = 0.7 + w * 1.9;
        bj.jetGrp.visible = false;
      } else if (cyc < 0.72) {
        const u = (cyc - 0.30) / 0.42;
        const reach = u < 0.12 ? u / 0.12 : u > 0.86 ? (1 - u) / 0.14 : 1.0;
        bj.mound.scale.set(1.06, 0.62, 1.30);
        bj.lipMat.emissiveIntensity = 2.4;
        bj.jetGrp.visible = true;
        bj.jetGrp.scale.set(1 + Math.sin(time * 28 + bj.idx) * 0.08, Math.max(0.05, reach), 1 + Math.cos(time * 24 + bj.idx) * 0.08);
        bj.jetGrp.rotation.y = time * 5.2 + bj.idx;
        bj.jetMat.opacity = 0.84 * clamp(reach * 1.2, 0.25, 1);
        bj.coreMat.opacity = 0.92 * clamp(reach * 1.2, 0.25, 1);
      } else {
        bj.mound.scale.set(1.1, 0.58, 1.35);
        bj.lipMat.emissiveIntensity = 0.45;
        bj.jetGrp.visible = false;
      }
    }
  }

  // 8. 蛔虫宝宝扭动游走 + 被拍飞旋转 / 被压扁重生（远处仅保坐标，近距才显形与扭节）
  if (track.ascarisBabies && track.ascarisBabies.length) {
    for (const wb of track.ascarisBabies) {
      if (wb.state === 'roaming') {
        wb.travelT += dt;
        const seg = wb.segTrack;
        const prevTheta = wb.theta;
        const prevD = wb.d;
        const patrol = Math.sin(wb.travelT * 0.42 + wb.phase) * 24;
        if (wb.branch) {
          wb.d = clamp(wb.baseD + patrol, 28, seg.length - 28);
        } else {
          const L = seg.length;
          wb.d = ((wb.baseD + patrol) % L + L) % L;
        }
        wb.theta = clamp(wb.baseTheta + Math.sin(wb.travelT * 1.45 + wb.phase) * 0.36 * wb.dir, -1.35, 1.35);
        const b = seg.tubeBasis(wb.d, wb.theta, _hzB);
        wb.x = b.surfX;
        wb.y = b.surfY;
        wb.z = b.surfZ;
        wb.lat = wb.theta * b.tubeR;
        if (doTubeCull) {
          const dx = wb.x - refX, dy = wb.y - refY, dz = wb.z - refZ;
          const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
          wb.grp.visible = vis;
          if (!vis) continue;
        }
        orientToTubeSurface(wb.grp, b);
        const dStep = wb.d - prevD;
        const tStep = (wb.theta - prevTheta) * b.tubeR;
        wb.body.rotation.y = Math.atan2(-tStep, Math.abs(dStep) > 1e-4 ? dStep : 0.01);
        for (let k = 0; k < wb.segs.length; k++) {
          const sg = wb.segs[k];
          const wv = time * 8.5 - k * 0.62 + wb.phase;
          sg.node.position.x = Math.sin(wv) * (0.28 + k * 0.045);
          sg.node.position.y = sg.baseY + Math.abs(Math.cos(wv * 0.85)) * 0.14;
        }
      } else if (wb.state === 'flyingOff') {
        wb.flyT += dt;
        wb.grp.position.addScaledVector(wb.flyVel, dt);
        wb.body.rotation.x += dt * 13;
        wb.body.rotation.y += dt * 17;
        wb.body.rotation.z += dt * 11;
        const shrink = clamp(1 - (wb.flyT - 0.9) / 0.9, 0.05, 1);
        wb.body.scale.setScalar(shrink);
        if (wb.flyT >= 1.85) {
          wb.state = 'waitingRespawn';
          wb.respawnT = 7.5;
          wb.grp.visible = false;
        }
      } else if (wb.state === 'squashed') {
        wb.respawnT -= dt;
        if (wb.respawnT <= 4.8) wb.grp.visible = false;
        if (wb.respawnT <= 0) {
          wb.state = 'roaming';
          wb.body.visible = true;
          wb.body.scale.set(1, 1, 1);
          wb.body.position.set(0, 0, 0);
          wb.body.rotation.set(0, 0, 0);
          wb.splat.visible = false;
          wb.grp.visible = true;
        }
      } else if (wb.state === 'waitingRespawn') {
        wb.respawnT -= dt;
        if (wb.respawnT <= 0) {
          wb.state = 'roaming';
          wb.body.visible = true;
          wb.body.scale.set(1, 1, 1);
          wb.body.position.set(0, 0, 0);
          wb.body.rotation.set(0, 0, 0);
          wb.splat.visible = false;
          wb.grp.visible = true;
        }
      }
    }
  }

  // 稀烂粑粑洪流与粑粑瀑布流动动画（统一滚纹理 + 近距视锥剔除）
  if ((track.poopFloods && track.poopFloods.length) || (track.poopFalls && track.poopFalls.length)) {
    const sh = _poopLiquidShared;
    if (sh) {
      sh.floodTex.offset.y = (sh.floodTex.offset.y - dt * 1.35) % 1;
      sh.fallTex.offset.y = (sh.fallTex.offset.y + dt * 2.45) % 1;
    }
  }
  if (track.poopFloods && track.poopFloods.length) {
    const L = track.length;
    for (const pf of track.poopFloods) {
      if (doTubeCull) {
        const dx = pf.midX - refX, dy = pf.midY - refY, dz = pf.midZ - refZ;
        const vis = dx * dx + dy * dy + dz * dz < pf.cullR * pf.cullR;
        pf.grp.visible = vis;
        if (!vis) continue;
      }
      const speedU = (pf.flow * 16) / Math.max(30, pf.spanD);
      for (const ch of pf.chunks) {
        const u = ((ch.u0 + time * speedU) % 1 + 1) % 1;
        const dCur = (pf.d0 + u * pf.spanD) % L;
        const b = track.tubeBasis(dCur, pf.theta + ch.thOff + Math.sin(time * 2.5 + ch.phase) * 0.04, _hzB);
        const bob = 0.24 + Math.abs(Math.sin(time * 4.2 + ch.phase)) * 0.16;
        ch.mesh.position.set(b.surfX + b.Nx * bob, b.surfY + b.Ny * bob, b.surfZ + b.Nz * bob);
        ch.mesh.rotation.y = time * 1.4 + ch.phase;
      }
    }
  }
  if (track.poopFalls && track.poopFalls.length) {
    for (const wf of track.poopFalls) {
      if (doTubeCull) {
        const dx = wf.botX - refX, dy = wf.botY - refY, dz = wf.botZ - refZ;
        const vis = dx * dx + dy * dy + dz * dz < CULL_DIST2;
        wf.grp.visible = vis;
        if (!vis) continue;
      }
      const throb = 1.0 + Math.sin(time * 7.5 + wf.phase) * 0.08;
      wf.outerCol.scale.x = wf.width * throb;
      wf.outerCol.scale.z = wf.width * 0.62 * (2.0 - throb);
      wf.innerCol.scale.x = wf.width * 0.85 * (1.0 + Math.cos(time * 9.0 + wf.phase) * 0.09);
      const ringCyc = (time * 1.85 + wf.phase) % 1;
      wf.ring.scale.setScalar(wf.width * (0.34 + ringCyc * 0.58));
      wf.ring.position.y = 0.16 + Math.sin(ringCyc * Math.PI) * 0.25;
      for (const sp of wf.splashes) {
        const cyc = (time * 2.1 + sp.phase) % 1;
        const rOut = sp.rad * (0.35 + cyc * 0.95);
        const yArc = Math.sin(cyc * Math.PI) * 2.4;
        sp.mesh.position.set(Math.cos(sp.ang) * rOut, 0.22 + yArc, Math.sin(sp.ang) * rOut);
        sp.mesh.scale.setScalar(0.55 + Math.sin(cyc * Math.PI) * 0.65);
      }
    }
  }
}

function triggerExplosion(track, ex, racers, sunDir, ctx) {
  if (!ex.active) return;
  ex.active = false;
  ex.respawnT = 0;
  ex.chainT = 0;
  ex.grp.visible = false;

  ctx?.fx?.explode?.(ex.x, ex.y + 0.9, ex.z);
  ctx?.fx?.sparks?.(ex.x, ex.y + 0.9, ex.z, 24);
  ctx?.onExplode?.(ex);

  for (const r of racers) {
    if (r.resetT > 0 || r.trainAirT > 0 || r.policeGone) continue;
    if ((r.fireBoostT || 0) > 0 || (r.explodeGraceT || 0) > 0) continue;
    const dx = r.x - ex.x;
    const dz = r.z - ex.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 8.5 || Math.abs(r.y - ex.y) > 4.0) continue;

    if (tryConsumeLavaSlimeShield(r, ctx?.pluginCtx || ctx)) {
      continue;
    }

    if (r.shield > 0 && dist < 4.0) {
      r.shield = 0;
      r.explodeGraceT = 1.2;
      continue;
    }

    const nx = dist > 0.01 ? dx / dist : Math.sin(r.h);
    const nz = dist > 0.01 ? dz / dist : Math.cos(r.h);
    const falloff = clamp(1 - dist / 8.5, 0.35, 1.0);
    const knockRes = r.charStats?.knockResistMult ?? 1;
    const stunRes = r.charStats?.stunResistMult ?? 1;

    ctx?.pushRacer?.(r, nx * 2.8 * falloff * knockRes, nz * 2.8 * falloff * knockRes);
    r.s *= lerp(0.38, 0.62, clamp(1 - stunRes * falloff, 0, 1));
    if (dist < 6.2) {
      r.spin = Math.max(r.spin || 0, 1.05 * stunRes);
      r.airborne = true;
      r.vy = Math.max(r.vy || 0, (10.5 * falloff + 2.2) * clamp(0.65 + 0.35 * knockRes, 0.55, 1.25));
      r.blastAirLockT = Math.max(r.blastAirLockT || 0, 3.0);
      r.explodeGraceT = Math.max(r.explodeGraceT || 0, 1.35);
      if (r.isPlayer) {
        r.endDrift?.(false);
      } else {
        r.blastTumbleT = Math.max(r.blastTumbleT || 0, 1.05);
        r.blastTumbleMax = Math.max(r.blastTumbleMax || 1.05, 1.05);
        const s1 = Math.random() < 0.5 ? 1 : -1;
        const s2 = Math.random() < 0.5 ? 1 : -1;
        r.blastTumbleVel = {
          x: s1 * (6.8 + Math.random() * 4.2),
          y: (Math.random() - 0.5) * 7.5,
          z: s2 * (6.2 + Math.random() * 4.4),
        };
        if (!r.blastTumbleAng) r.blastTumbleAng = { x: 0, y: 0, z: 0 };
      }
    }
    ctx?.onExplodeRacer?.(r, ex, dist);
  }

  for (const other of track.explosives) {
    if (!other.active || other === ex) continue;
    if (Math.hypot(other.x - ex.x, other.z - ex.z) < 8.5 && Math.abs(other.y - ex.y) < 4.0) {
      other.chainT = 0.1;
    }
  }

  if (track.volcanoStations?.length || track.tankerTrucks?.length || track.puffballBombers?.length) {
    triggerVolcanoChainAt(track, ex.x, ex.y, ex.z, 11.5, racers, ctx?.nowTime ?? 0, ctx?.pluginCtx || ctx);
  }
}

export function resolveMapHazardHits(track, racers, nowTime, sunDir, ctx) {
  if (!track) return;

  // 1. 路过的小动物
  if (track.animals && track.animals.length) {
    for (const a of track.animals) {
      if (a.state !== 'roaming') continue;
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.policeGone) continue;
        if (Math.abs(r.y - a.y) > 2.4) continue;
        const distSq = (r.x - a.x) ** 2 + (r.z - a.z) ** 2;
        if (distSq > 2.25 * 2.25) continue;

        const isSwinging = r.attackT > 0.05 && r.attackT < 0.48 && !r.spin;
        if (isSwinging) {
          a.state = 'flyingToSun';
          a.flyT = 0;
          a.panic = 0;
          a.startleT = 0;
          resetAnimalPanicVisuals(a);
          _hTmp.copy(sunDir || new THREE.Vector3(0.4, 0.6, -0.5)).normalize();
          a.flyVel.set(_hTmp.x * 135, Math.max(75, _hTmp.y * 145), _hTmp.z * 135);
          ctx?.fx?.burst?.(a.x, a.y + 0.8, a.z, 0xffd23a);
          ctx?.fx?.sparks?.(a.x, a.y + 0.8, a.z, 14);
          ctx?.onAnimalFly?.(r, a);
        } else {
          a.state = 'squashed';
          a.panic = 0;
          a.startleT = 0;
          resetAnimalPanicVisuals(a);
          a.body.position.set(0, 0.03, 0);
          a.body.rotation.set(0, 0, 0);
          a.body.scale.set(1.85, 0.028, 1.85);
          a.splat.visible = true;
          a.grp.position.set(a.x, a.y + 0.02, a.z);
          a.grp.rotation.set(a.s.rotX || 0, a.heading, a.s.rotZ || 0, 'YXZ');
          r.s *= 0.85;
          r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.28);
          ctx?.fx?.bloodBurst?.(a.x, a.y + 0.35, a.z, r);
          ctx?.onAnimalSquash?.(r, a);
        }
        break;
      }
    }
  }

  // 2. 爆炸物（含连锁引爆）
  if (track.explosives && track.explosives.length) {
    for (const ex of track.explosives) {
      if (!ex.active) continue;
      if (ex.chainT > 0) {
        ex.chainT -= 1 / 60;
        if (ex.chainT <= 0) {
          triggerExplosion(track, ex, racers, sunDir, ctx);
        }
        continue;
      }
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.policeGone) continue;
        if (Math.abs(r.y - ex.y) > 2.4) continue;
        const distSq = (r.x - ex.x) ** 2 + (r.z - ex.z) ** 2;
        if (distSq <= 2.25 * 2.25) {
          triggerExplosion(track, ex, racers, sunDir, ctx);
          break;
        }
      }
    }
  }

  // 3. 酸液体积液池（真三维距离，倒立跑管顶不误触地面的池）
  if (track.acidPools && track.acidPools.length) {
    for (const ap of track.acidPools) {
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.airborne || r.policeGone || r.isKidneyGuard) continue;
        const dx = r.x - ap.x;
        const dy = r.y - ap.y;
        const dz = r.z - ap.z;
        const hr = ap.r + 0.7;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;
        const prev = ap.hitCdByRacer.get(r) ?? -99;
        if (nowTime - prev < 1.3) continue;
        ap.hitCdByRacer.set(r, nowTime);
        r.s *= 0.92;
        ctx?.fx?.burst?.(r.x, r.y + 0.45, r.z, 0x6bff2b);
        ctx?.onAcidHit?.(r, ap);
      }
    }
  }

  // 4. 脓疱软障碍物：爆出大量黄+红屏幕污秽 + 触发附近肠管剧烈蠕动收缩波 + 震动
  if (track.pustules && track.pustules.length) {
    for (const pu of track.pustules) {
      if (!pu.active) continue;
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.policeGone || r.isKidneyGuard) continue;
        const dx = r.x - pu.x;
        const dy = (r.y + 0.55) - pu.y;
        const dz = r.z - pu.z;
        const hr = pu.r + 0.85;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;

        pu.active = false;
        pu.respawnT = 9.0;
        pu.sac.visible = false;
        pu.splat.visible = true;
        r.s *= 0.86;
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.25);

        track.triggerTubeSpasm?.(pu.d, 4.6, 1.45, 46);
        ctx?.fx?.burst?.(pu.x, pu.y + 0.4, pu.z, 0xfacc15);
        ctx?.fx?.bloodBurst?.(pu.x, pu.y + 0.4, pu.z, r);
        ctx?.onPustuleHit?.(r, pu);
        break;
      }
    }
  }

  // 5. 翻滚粪球：直径占当地肠道一半，卷入后硬控 4 秒在里面近距离被折磨
  if (track.dungBalls && track.dungBalls.length) {
    for (const db of track.dungBalls) {
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.dungBallImmuneT > 0 || r.policeGone || r.isKidneyGuard) continue;
        const dx = r.x - db.cx;
        const dy = (r.y + 0.65) - db.cy;
        const dz = r.z - db.cz;
        const hr = db.radius + 0.75;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;

        if (r.shield > 0) {
          r.shield = 0;
          r.dungBallImmuneT = 1.8;
          const dist = Math.hypot(dx, dz) || 1;
          ctx?.pushRacer?.(r, (dx / dist) * 4.5, (dz / dist) * 4.5);
          r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.35);
          ctx?.onShieldBlock?.(r);
          continue;
        }

        r.dungBallT = 4.0;
        r.dungBallRef = db;
        r.dungChurnT = 0.22;
        r.dungTrapAngle = Math.atan2(dx, dz);
        r.s = 0;
        r.drifting = false;
        r.airborne = false;
        r.vy = 0;
        r.villiT = 0;
        r.villiAnchor = null;
        if (r.isPlayer) r.endDrift?.(false);
        ctx?.fx?.burst?.(db.cx, db.cy, db.cz, 0x7c4a16);
        ctx?.onDungTrap?.(r, db);
      }
    }
  }

  // 6. 肠道绒毛触手丛：撞上时黏住各身体节点并大幅减速；正在大喷或开大喷可当场挣脱
  if (track.villiPatches && track.villiPatches.length) {
    for (const vp of track.villiPatches) {
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.villiT > 0 || r.villiImmuneT > 0 || r.policeGone || r.isKidneyGuard) continue;
        const dx = r.x - vp.x;
        const dy = (r.y + 0.5) - vp.y;
        const dz = r.z - vp.z;
        const hr = vp.r + 0.9;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;

        if (r.nitroTime > 0) {
          r.villiImmuneT = 1.4;
          ctx?.fx?.burst?.(r.x, r.y + 0.6, r.z, 0xf472b6);
          ctx?.onVilliBreak?.(r, vp);
          continue;
        }

        r.villiT = 3.2;
        r.villiAnchor = vp;
        r.s *= 0.42;
        r.drifting = false;
        r.wasDrifting = false;
        if (r.isPlayer) r.endDrift?.(false);
        ctx?.fx?.burst?.(r.x, r.y + 0.6, r.z, 0xc9426d);
        ctx?.onVilliGrab?.(r, vp);
      }
    }
  }

  // 7. 十二指肠胆汁喷射柱（三维点到射线线段胶囊碰撞，无护盾则减速震车溅胆汁）
  if (track.bileJets && track.bileJets.length) {
    for (const bj of track.bileJets) {
      if (!bj.spurtActive) continue;
      const sx = bj.p1x - bj.p0x;
      const sy = bj.p1y - bj.p0y;
      const sz = bj.p1z - bj.p0z;
      const sLen2 = Math.max(1e-4, sx * sx + sy * sy + sz * sz);
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.policeGone || r.isKidneyGuard) continue;
        const px = r.x - bj.p0x;
        const py = (r.y + 0.55) - bj.p0y;
        const pz = r.z - bj.p0z;
        const tProj = clamp((px * sx + py * sy + pz * sz) / sLen2, 0, 1);
        const cx = bj.p0x + sx * tProj;
        const cy = bj.p0y + sy * tProj;
        const cz = bj.p0z + sz * tProj;
        const dx = r.x - cx;
        const dy = (r.y + 0.55) - cy;
        const dz = r.z - cz;
        const hr = bj.hitR + 0.7;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;
        const prev = bj.hitCdByRacer.get(r) ?? -99;
        if (nowTime - prev < 1.4) continue;
        bj.hitCdByRacer.set(r, nowTime);
        if (r.shield > 0) {
          r.shield = 0;
          ctx?.onShieldBlock?.(r);
          continue;
        }
        r.s *= 0.86;
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.30);
        ctx?.fx?.burst?.(r.x, r.y + 0.6, r.z, 0x9de632);
        ctx?.onAcidHit?.(r, bj);
      }
    }
  }

  // 8. 蛔虫宝宝互动判定（Q/E挥手或开大喷拍飞到腔顶；普通撞上Q弹减速震车并糊上粉绿粘液）
  if (track.ascarisBabies && track.ascarisBabies.length) {
    for (const wb of track.ascarisBabies) {
      if (wb.state !== 'roaming') continue;
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.policeGone || r.isKidneyGuard) continue;
        const dx = r.x - wb.x;
        const dy = (r.y + 0.5) - wb.y;
        const dz = r.z - wb.z;
        if (dx * dx + dy * dy + dz * dz > 2.65 * 2.65) continue;

        const isSwinging = r.attackT > 0.05 && r.attackT < 0.48 && !r.spin;
        if (isSwinging || r.nitroTime > 0) {
          wb.state = 'flyingOff';
          wb.flyT = 0;
          wb.flyVel.set((Math.random() - 0.5) * 20, 42 + Math.random() * 14, (Math.random() - 0.5) * 20);
          if (isSwinging) r.s += 2.8;
          ctx?.fx?.burst?.(wb.x, wb.y + 0.7, wb.z, 0xf9a8d4);
          ctx?.fx?.sparks?.(wb.x, wb.y + 0.7, wb.z, 12);
          ctx?.onAscarisSmack?.(r, wb);
        } else {
          wb.state = 'squashed';
          wb.respawnT = 6.5;
          wb.body.position.set(0, 0.03, 0);
          wb.body.rotation.set(0, wb.body.rotation.y, 0);
          wb.body.scale.set(1.65, 0.08, 1.65);
          wb.splat.visible = true;
          r.s *= 0.84;
          r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.34);
          r.airborne = true;
          r.vy = Math.max(r.vy || 0, 5.2);
          ctx?.fx?.burst?.(wb.x, wb.y + 0.45, wb.z, 0xf472b6);
          ctx?.onAscarisHit?.(r, wb);
        }
        break;
      }
    }
  }

  // 9. 稀烂粑粑洪流互动（顺流助推/逆流冲阻 + 脚底打滑晃车 + 糊一屏稀泥溅射）
  if (track.poopFloods && track.poopFloods.length) {
    const L = track.length;
    for (const pf of track.poopFloods) {
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.policeGone || r.isKidneyGuard || r.activeBranch || r.airborne) continue;
        const dd = ((r.d - pf.d0) % L + L) % L;
        if (dd > pf.spanD) continue;
        const rTheta = r.isPlayer
          ? (r.theta || 0)
          : (r.tubeWildMode === 'spiral' ? (r.tubeSpiralTheta || 0) : ((r.lat || 0) / Math.max(5, track.tubeRadiusAt(r.d))));
        const dTh = Math.abs(wrapAngle(rTheta - pf.theta));
        if (dTh > pf.halfArc) continue;

        // 顺流轻推/逆流轻拖 + 泥浆打滑微扭
        r.s = clamp(r.s + pf.push * 0.018, 4, 92);
        if (r.isPlayer) {
          r.relH = wrapAngle((r.relH || 0) + Math.sin(nowTime * 9.5 + r.d * 0.12) * 0.012);
        } else {
          r.latV = (r.latV || 0) + Math.sin(nowTime * 8.5 + (r.slot || 0)) * 0.35;
        }
        const prevFx = pf.fxCdByRacer.get(r) ?? -99;
        if (nowTime - prevFx > 0.24) {
          pf.fxCdByRacer.set(r, nowTime);
          ctx?.fx?.burst?.(r.x, r.y + 0.35, r.z, 0x6b3d12);
        }
        const prevHit = pf.hitCdByRacer.get(r) ?? -99;
        if (nowTime - prevHit > 1.35) {
          pf.hitCdByRacer.set(r, nowTime);
          ctx?.onPoopFlood?.(r, pf);
        }
      }
    }
  }

  // 10. 粑粑瀑布冲淋判定（从天而降的浓稠泥柱：冲进瀑布减速震飞泥点并糊屏）
  if (track.poopFalls && track.poopFalls.length) {
    for (const wf of track.poopFalls) {
      const sx = wf.topX - wf.botX;
      const sy = wf.topY - wf.botY;
      const sz = wf.topZ - wf.botZ;
      const sLen2 = Math.max(1e-4, sx * sx + sy * sy + sz * sz);
      for (const r of racers) {
        if (r.resetT > 0 || r.trainAirT > 0 || r.dungBallT > 0 || r.policeGone || r.isKidneyGuard || r.activeBranch) continue;
        const px = r.x - wf.botX;
        const py = (r.y + 0.6) - wf.botY;
        const pz = r.z - wf.botZ;
        const tProj = clamp((px * sx + py * sy + pz * sz) / sLen2, 0, 1);
        const cx = wf.botX + sx * tProj;
        const cy = wf.botY + sy * tProj;
        const cz = wf.botZ + sz * tProj;
        const dx = r.x - cx;
        const dy = (r.y + 0.6) - cy;
        const dz = r.z - cz;
        const hr = wf.hitR;
        if (dx * dx + dy * dy + dz * dz > hr * hr) continue;
        const prev = wf.hitCdByRacer.get(r) ?? -99;
        if (nowTime - prev < 0.95) continue;
        wf.hitCdByRacer.set(r, nowTime);
        if (r.shield > 0) {
          r.shield = 0;
          ctx?.onShieldBlock?.(r);
          continue;
        }
        r.s *= 0.74;
        r.bumpJoltT = Math.max(r.bumpJoltT || 0, 0.42);
        const pushSign = (r.lat ?? 0) >= wf.lat ? 1 : -1;
        if (r.isPlayer) {
          r.relH = wrapAngle((r.relH || 0) + pushSign * 0.22);
        } else {
          r.latV = (r.latV || 0) + pushSign * 7.5;
        }
        ctx?.fx?.burst?.(r.x, r.y + 0.9, r.z, 0x5c330d);
        ctx?.onPoopFall?.(r, wf);
      }
    }
  }
}
