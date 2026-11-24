import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';

function mergePlaced(parts) {
  const list = parts.map(({ geo, pos, rot }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rot) {
      if (rot[0]) g.rotateX(rot[0]);
      if (rot[1]) g.rotateY(rot[1]);
      if (rot[2]) g.rotateZ(rot[2]);
    }
    if (pos) g.translate(pos[0], pos[1], pos[2]);
    return g;
  });
  return mergeGeometries(list, false);
}

let _gsCache = null;

function makeConcreteTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#aeb5c0';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 152 + ((i * 29) % 44);
    g.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    g.fillRect(x, y, 2, 2);
  }
  g.strokeStyle = 'rgba(70,76,88,0.34)';
  g.lineWidth = 2;
  for (let y = 32; y < 256; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  for (let x = 64; x < 256; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  // 建筑拉杆孔细节
  g.fillStyle = 'rgba(55,60,70,0.42)';
  for (let y = 16; y < 256; y += 64) {
    for (let x = 32; x < 256; x += 64) {
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function makeJumbotronTex(accentHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0c111b';
  g.fillRect(0, 0, 512, 256);

  // 顶部彩色赛况横幅
  g.fillStyle = accentHex;
  g.fillRect(0, 0, 512, 54);
  g.fillStyle = '#ffffff';
  g.font = '900 32px "PingFang SC","Microsoft YaHei",sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('现场赛况大屏', 24, 28);

  // 右上黑白格子装饰
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 6; k++) {
      g.fillStyle = (r + k) % 2 === 0 ? '#ffffff' : '#111622';
      g.fillRect(410 + k * 15, 6 + r * 14, 15, 14);
    }
  }

  // 三条实时名次条
  const rows = [
    { rank: '第一名', name: '冲锋领跑', col: '#ffca28', bar: 0.92 },
    { rank: '第二名', name: '死咬尾流', col: '#cfd8dc', bar: 0.78 },
    { rank: '第三名', name: '弯道超车', col: '#ff8a65', bar: 0.64 },
  ];
  for (let i = 0; i < rows.length; i++) {
    const ry = 74 + i * 54;
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.fillRect(20, ry, 472, 42);
    g.fillStyle = rows[i].col;
    g.fillRect(20, ry, 8, 42);
    g.font = '900 22px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(rows[i].rank, 40, ry + 22);
    g.fillStyle = '#e8edf7';
    g.font = '700 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(rows[i].name, 132, ry + 22);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(256, ry + 13, 218, 16);
    g.fillStyle = rows[i].col;
    g.fillRect(256, ry + 13, Math.round(218 * rows[i].bar), 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlagTex(cA, cB, checker = false) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d');
  if (checker) {
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#161820';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  } else {
    g.fillStyle = cA;
    g.fillRect(0, 0, 128, 80);
    g.fillStyle = cB;
    g.fillRect(0, 26, 128, 28);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 22, 128, 4);
    g.fillRect(0, 54, 128, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getCache() {
  if (_gsCache) return _gsCache;

  const concreteTex = makeConcreteTex();

  // 桶形运动看台座椅几何（座面 + 弧形靠背 + 支架）
  const seatPanGeo = new THREE.BoxGeometry(0.56, 0.09, 0.48);
  const seatBackGeo = new THREE.CylinderGeometry(0.32, 0.30, 0.56, 8, 1, true, -Math.PI * 0.44, Math.PI * 0.88);
  const seatLegGeo = new THREE.BoxGeometry(0.10, 0.40, 0.14);

  // 细腻观众人物共用解剖部件几何（绝不用粗糙单球/方块凑合）
  // 头部：略带下巴轮廓的拉长卵形头颅
  const headPts = [
    new THREE.Vector2(0.0, -0.17),
    new THREE.Vector2(0.075, -0.155),
    new THREE.Vector2(0.125, -0.09),
    new THREE.Vector2(0.148, 0.0),
    new THREE.Vector2(0.146, 0.09),
    new THREE.Vector2(0.115, 0.155),
    new THREE.Vector2(0.055, 0.185),
    new THREE.Vector2(0.0, 0.19),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 14);

  // 上躯干：自然肩宽收腰夹克/T恤体态
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.175, 0.0),
    new THREE.Vector2(0.165, 0.14),
    new THREE.Vector2(0.195, 0.34),
    new THREE.Vector2(0.225, 0.49),
    new THREE.Vector2(0.185, 0.55),
    new THREE.Vector2(0.085, 0.57),
    new THREE.Vector2(0.0, 0.57),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 12);
  torsoGeo.scale(1.12, 1.0, 0.72);

  // 下身骨盆与坐姿/站姿腿部
  const pelvisGeo = new THREE.CylinderGeometry(0.185, 0.17, 0.15, 10);
  pelvisGeo.scale(1.12, 1.0, 0.76);
  const thighGeo = new THREE.CapsuleGeometry(0.086, 0.28, 4, 8);
  const calfGeo = new THREE.CapsuleGeometry(0.068, 0.30, 4, 8);
  const shoeGeo = new THREE.BoxGeometry(0.11, 0.085, 0.24);
  const soleGeo = new THREE.BoxGeometry(0.118, 0.032, 0.252);

  const neckGeo = new THREE.CylinderGeometry(0.056, 0.068, 0.11, 8);
  const collarGeo = new THREE.TorusGeometry(0.095, 0.024, 6, 12);
  collarGeo.rotateX(Math.PI / 2);

  const earGeo = new THREE.SphereGeometry(0.036, 6, 6);
  earGeo.scale(0.55, 1.05, 0.85);
  const noseGeo = new THREE.ConeGeometry(0.024, 0.056, 5);
  noseGeo.rotateX(Math.PI * 0.42);
  const scleraGeo = new THREE.SphereGeometry(0.024, 8, 6);
  const irisGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const browGeo = new THREE.BoxGeometry(0.048, 0.012, 0.014);
  const mouthGeo = new THREE.TorusGeometry(0.030, 0.0085, 5, 10, Math.PI);

  // 手臂（肩关节 + 上臂 + 前臂 + 手掌）
  const shoulderGeo = new THREE.SphereGeometry(0.072, 8, 6);
  const upperArmGeo = new THREE.CapsuleGeometry(0.058, 0.20, 4, 8);
  const foreArmGeo = new THREE.CapsuleGeometry(0.048, 0.19, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.048, 7, 6);
  handGeo.scale(0.95, 1.1, 0.72);

  // 多种真实发型与帽子
  const hairCapGeo = new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const hairBackGeo = new THREE.CylinderGeometry(0.155, 0.145, 0.19, 10, 1, false, Math.PI * 0.18, Math.PI * 1.64);
  const hairLongGeo = new THREE.CylinderGeometry(0.156, 0.18, 0.34, 10, 1, false, Math.PI * 0.22, Math.PI * 1.56);
  const ponytailGeo = new THREE.ConeGeometry(0.068, 0.26, 8);
  const capCrownGeo = new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const capBrimGeo = new THREE.CylinderGeometry(0.175, 0.185, 0.018, 10, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
  const bucketBrimGeo = new THREE.CylinderGeometry(0.16, 0.225, 0.06, 14, 1, true);
  const headphoneBandGeo = new THREE.TorusGeometry(0.165, 0.018, 6, 16, Math.PI);
  const headphoneCupGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.042, 10);
  headphoneCupGeo.rotateZ(Math.PI / 2);

  // 预合并同材质静态人体子部件，画质一模一样但把绘制开销砍掉六成
  const standingPantsGeo = mergePlaced([
    { geo: pelvisGeo, pos: [0, 0.82, 0] },
    { geo: thighGeo, pos: [-0.105, 0.62, 0.01] },
    { geo: thighGeo, pos: [0.105, 0.62, 0.01] },
    { geo: calfGeo, pos: [-0.105, 0.28, 0.0] },
    { geo: calfGeo, pos: [0.105, 0.28, 0.0] },
  ]);
  const seatedPantsGeo = mergePlaced([
    { geo: pelvisGeo, pos: [0, 0.48, 0] },
    { geo: thighGeo, pos: [-0.105, 0.44, 0.19], rot: [Math.PI * 0.48, 0, 0] },
    { geo: thighGeo, pos: [0.105, 0.44, 0.19], rot: [Math.PI * 0.48, 0, 0] },
    { geo: calfGeo, pos: [-0.105, 0.25, 0.34], rot: [-0.08, 0, 0] },
    { geo: calfGeo, pos: [0.105, 0.25, 0.34], rot: [-0.08, 0, 0] },
  ]);
  const standingShoesGeo = mergePlaced([
    { geo: shoeGeo, pos: [-0.105, 0.055, 0.055] },
    { geo: shoeGeo, pos: [0.105, 0.055, 0.055] },
  ]);
  const seatedShoesGeo = mergePlaced([
    { geo: shoeGeo, pos: [-0.105, 0.055, 0.40] },
    { geo: shoeGeo, pos: [0.105, 0.055, 0.40] },
  ]);
  const standingSolesGeo = mergePlaced([
    { geo: soleGeo, pos: [-0.105, 0.016, 0.055] },
    { geo: soleGeo, pos: [0.105, 0.016, 0.055] },
  ]);
  const seatedSolesGeo = mergePlaced([
    { geo: soleGeo, pos: [-0.105, 0.016, 0.40] },
    { geo: soleGeo, pos: [0.105, 0.016, 0.40] },
  ]);
  const headSkinGeo = mergePlaced([
    { geo: headGeo },
    { geo: earGeo, pos: [-0.145, 0, -0.01] },
    { geo: earGeo, pos: [0.145, 0, -0.01] },
    { geo: noseGeo, pos: [0, -0.01, 0.148] },
  ]);
  const eyesWhiteGeo = mergePlaced([
    { geo: scleraGeo, pos: [-0.052, 0.025, 0.125] },
    { geo: scleraGeo, pos: [0.052, 0.025, 0.125] },
  ]);
  const eyesDarkGeo = mergePlaced([
    { geo: irisGeo, pos: [-0.053, 0.025, 0.142] },
    { geo: irisGeo, pos: [0.053, 0.025, 0.142] },
  ]);
  const browsGeo = mergePlaced([
    { geo: browGeo, pos: [-0.054, 0.062, 0.132], rot: [0, 0, 0.10] },
    { geo: browGeo, pos: [0.054, 0.062, 0.132], rot: [0, 0, -0.10] },
  ]);
  const hairShortGeo = mergePlaced([
    { geo: hairCapGeo, pos: [0, 0.035, 0] },
    { geo: hairBackGeo, pos: [0, 0.01, -0.02] },
  ]);
  const hairLongStyleGeo = mergePlaced([
    { geo: hairCapGeo, pos: [0, 0.035, 0] },
    { geo: hairLongGeo, pos: [0, -0.05, -0.025] },
    { geo: ponytailGeo, pos: [0, -0.02, -0.185], rot: [0.45, 0, 0] },
  ]);
  const baseballCapGeo = mergePlaced([
    { geo: capCrownGeo, pos: [0, 0.045, 0] },
    { geo: capBrimGeo, pos: [0, 0.052, 0.075], rot: [0.14, 0, 0] },
  ]);
  const bucketHatGeo = mergePlaced([
    { geo: capCrownGeo, pos: [0, 0.045, 0] },
    { geo: bucketBrimGeo, pos: [0, 0.045, 0] },
  ]);
  const headphoneCupsGeo = mergePlaced([
    { geo: headphoneCupGeo, pos: [-0.165, 0.01, 0] },
    { geo: headphoneCupGeo, pos: [0.165, 0.01, 0] },
  ]);
  const armLongSleeveGeo = mergePlaced([
    { geo: shoulderGeo },
    { geo: upperArmGeo, pos: [0, -0.14, 0.02] },
    { geo: foreArmGeo, pos: [0, -0.34, 0.09], rot: [-0.45, 0, 0] },
  ]);
  const armShortUpperGeo = mergePlaced([
    { geo: shoulderGeo },
    { geo: upperArmGeo, pos: [0, -0.14, 0.02] },
  ]);
  const armShortSkinGeo = mergePlaced([
    { geo: foreArmGeo, pos: [0, -0.34, 0.09], rot: [-0.45, 0, 0] },
    { geo: handGeo, pos: [0, -0.46, 0.16] },
  ]);
  const chestStripeGeo = new THREE.BoxGeometry(0.36, 0.075, 0.29);

  // 观众手里道具：旗杆、旗面、单反相机、饮料杯、应援围巾
  const poleGeo = new THREE.CylinderGeometry(0.016, 0.018, 1.25, 6);
  const flagGeo = new THREE.PlaneGeometry(0.72, 0.46, 5, 2);
  const camBodyGeo = new THREE.BoxGeometry(0.17, 0.11, 0.09);
  const camLensGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.10, 10);
  camLensGeo.rotateX(Math.PI / 2);
  const cupGeo = new THREE.CylinderGeometry(0.052, 0.038, 0.16, 8);
  const strawGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5);
  const scarfGeo = new THREE.BoxGeometry(0.86, 0.15, 0.025);
  const foamHandGeo = new THREE.BoxGeometry(0.16, 0.28, 0.045);

  const skinColors = [0xf5d2b3, 0xe8bc96, 0xd8a178, 0xb87b52, 0x8d5738, 0xf2c6a6];
  const skinMats = skinColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0.02 }));

  const hairColors = [0x1c1816, 0x3b2618, 0x6b4426, 0xc7954a, 0x8e331f, 0x525760];
  const hairMats = hairColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));

  const jacketColors = [
    0xd32f2f, 0x1976d2, 0x2e7d32, 0xf57c00, 0xfbc02d,
    0x283593, 0x00838f, 0x6a1b9a, 0xe0e4ec, 0x2c323d,
    0xc2185b, 0x455a64, 0xef6c00, 0x0277bd,
  ];
  const jacketMats = jacketColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0.04 }));

  const pantsColors = [0x222c3c, 0x37474f, 0x4e4237, 0x1e222a, 0x5c6bc0, 0x6d5d4b];
  const pantsMats = pantsColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));

  const shoeColors = [0xe8ecf2, 0x22252b, 0xc62828, 0x1565c0, 0xf9a825];
  const shoeMats = shoeColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));

  const capMats = [0xd32f2f, 0x1565c0, 0x1b5e20, 0x22252a, 0xf57c00, 0xf9a825].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, side: THREE.DoubleSide })
  );

  const flagMats = [
    new THREE.MeshStandardMaterial({ map: makeFlagTex('#ffffff', '#111111', true), roughness: 0.55, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: makeFlagTex('#d32f2f', '#ffca28', false), roughness: 0.55, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: makeFlagTex('#1565c0', '#29b6f6', false), roughness: 0.55, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: makeFlagTex('#2e7d32', '#ffeb3b', false), roughness: 0.55, side: THREE.DoubleSide }),
  ];

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.25, metalness: 0.35 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x9e3a3a, roughness: 0.5 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e2, roughness: 0.32, metalness: 0.78 });
  const glassLensMat = new THREE.MeshStandardMaterial({ color: 0x1b3450, roughness: 0.08, metalness: 0.85 });
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.38 });

  _gsCache = {
    concreteTex,
    seatPanGeo,
    seatBackGeo,
    seatLegGeo,
    torsoGeo,
    neckGeo,
    collarGeo,
    mouthGeo,
    handGeo,
    hairCapGeo,
    hairBackGeo,
    headphoneBandGeo,
    standingPantsGeo,
    seatedPantsGeo,
    standingShoesGeo,
    seatedShoesGeo,
    standingSolesGeo,
    seatedSolesGeo,
    headSkinGeo,
    eyesWhiteGeo,
    eyesDarkGeo,
    browsGeo,
    hairShortGeo,
    hairLongStyleGeo,
    baseballCapGeo,
    bucketHatGeo,
    headphoneCupsGeo,
    armLongSleeveGeo,
    armShortUpperGeo,
    armShortSkinGeo,
    chestStripeGeo,
    poleGeo,
    flagGeo,
    camBodyGeo,
    camLensGeo,
    cupGeo,
    strawGeo,
    scarfGeo,
    foamHandGeo,
    skinMats,
    hairMats,
    jacketMats,
    pantsMats,
    shoeMats,
    capMats,
    flagMats,
    whiteMat,
    darkMat,
    mouthMat,
    silverMat,
    glassLensMat,
    cupMat,
  };
  return _gsCache;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 细腻真人比例观众角色（默认朝向本地 +Z，放上看台后旋转到面向赛道 -Z）
function buildDetailedSpectator(rng, standing) {
  const C = getCache();
  const root = new THREE.Group();
  const upper = new THREE.Group();

  const skinM = C.skinMats[Math.floor(rng() * C.skinMats.length)];
  const hairM = C.hairMats[Math.floor(rng() * C.hairMats.length)];
  const jacketM = C.jacketMats[Math.floor(rng() * C.jacketMats.length)];
  const pantsM = C.pantsMats[Math.floor(rng() * C.pantsMats.length)];
  const shoeM = C.shoeMats[Math.floor(rng() * C.shoeMats.length)];
  const accentM = C.jacketMats[Math.floor(rng() * C.jacketMats.length)];

  // 高度微调，体现真实人群高矮胖瘦
  const hScale = 0.90 + rng() * 0.20;
  const wScale = 0.88 + rng() * 0.24;
  root.scale.set(wScale, hScale, wScale);

  const hipY = standing ? 0.82 : 0.48;

  // 双腿与运动鞋（合并同材质网格：站姿直立 / 坐姿曲膝踏在台阶面上）
  root.add(
    new THREE.Mesh(standing ? C.standingPantsGeo : C.seatedPantsGeo, pantsM),
    new THREE.Mesh(standing ? C.standingShoesGeo : C.seatedShoesGeo, shoeM),
    new THREE.Mesh(standing ? C.standingSolesGeo : C.seatedSolesGeo, C.whiteMat)
  );

  upper.position.set(0, hipY + 0.05, 0);
  root.add(upper);

  // 塑形上衣躯干 + 衣领 + 胸口撞色赛车条纹
  const torso = new THREE.Mesh(C.torsoGeo, jacketM);
  upper.add(torso);

  const collar = new THREE.Mesh(C.collarGeo, accentM);
  collar.position.set(0, 0.56, 0.01);
  upper.add(collar);

  if (rng() < 0.65) {
    const chestStripe = new THREE.Mesh(C.chestStripeGeo, accentM);
    chestStripe.position.set(0, 0.37, 0.01);
    upper.add(chestStripe);
  }

  // 脖颈与五官齐全的头部
  const neck = new THREE.Mesh(C.neckGeo, skinM);
  neck.position.set(0, 0.61, 0.01);
  upper.add(neck);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.78, 0.02);
  upper.add(headGrp);

  const mouth = new THREE.Mesh(C.mouthGeo, C.mouthMat);
  mouth.position.set(0, -0.062, 0.126);
  mouth.rotation.z = Math.PI;
  headGrp.add(
    new THREE.Mesh(C.headSkinGeo, skinM),
    new THREE.Mesh(C.eyesWhiteGeo, C.whiteMat),
    new THREE.Mesh(C.eyesDarkGeo, C.darkMat),
    new THREE.Mesh(C.browsGeo, hairM),
    mouth
  );

  // 5种真实发型/帽饰/赛车防噪耳机
  const hairStyle = Math.floor(rng() * 5);
  if (hairStyle === 0) {
    headGrp.add(new THREE.Mesh(C.hairShortGeo, hairM));
  } else if (hairStyle === 1) {
    headGrp.add(new THREE.Mesh(C.hairLongStyleGeo, hairM));
  } else if (hairStyle === 2) {
    const capM = C.capMats[Math.floor(rng() * C.capMats.length)];
    const back = new THREE.Mesh(C.hairBackGeo, hairM);
    back.position.set(0, -0.01, -0.02);
    headGrp.add(back, new THREE.Mesh(C.baseballCapGeo, capM));
  } else if (hairStyle === 3) {
    const capM = C.capMats[Math.floor(rng() * C.capMats.length)];
    headGrp.add(new THREE.Mesh(C.bucketHatGeo, capM));
  } else {
    const cap = new THREE.Mesh(C.hairCapGeo, hairM);
    cap.position.y = 0.035;
    const band = new THREE.Mesh(C.headphoneBandGeo, C.darkMat);
    band.position.y = 0.03;
    const cupM = C.capMats[Math.floor(rng() * C.capMats.length)];
    headGrp.add(cap, band, new THREE.Mesh(C.headphoneCupsGeo, cupM));
  }

  // 左右双臂关节（肩关节转动用于挥手、挥旗、拍照、举围巾）
  const arms = [];
  const shortSleeve = rng() < 0.45;
  for (const sx of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sx * 0.255, 0.49, 0.0);
    if (shortSleeve) {
      armPivot.add(new THREE.Mesh(C.armShortUpperGeo, jacketM), new THREE.Mesh(C.armShortSkinGeo, skinM));
    } else {
      const hand = new THREE.Mesh(C.handGeo, skinM);
      hand.position.set(0, -0.46, 0.16);
      armPivot.add(new THREE.Mesh(C.armLongSleeveGeo, jacketM), hand);
    }
    upper.add(armPivot);
    arms.push(armPivot);
  }

  // 分配写实观众动作与手部应援道具
  const propRoll = rng();
  let style = 'cheer';
  let flagMesh = null;
  if (propRoll < 0.22) {
    // 挥舞车队格子旗/应援旗
    style = 'flag';
    const pole = new THREE.Mesh(C.poleGeo, C.silverMat);
    pole.position.set(0, -0.44, 0.62);
    pole.rotation.x = Math.PI * 0.42;
    const fm = C.flagMats[Math.floor(rng() * C.flagMats.length)];
    flagMesh = new THREE.Mesh(C.flagGeo, fm);
    flagMesh.position.set(0, -0.12, 0.96);
    flagMesh.rotation.y = Math.PI * 0.5;
    arms[1].add(pole, flagMesh);
  } else if (propRoll < 0.36) {
    // 双手举单反相机拍赛车
    style = 'camera';
    const camGrp = new THREE.Group();
    camGrp.position.set(0, 0.66, 0.30);
    camGrp.add(new THREE.Mesh(C.camBodyGeo, C.darkMat));
    const lens = new THREE.Mesh(C.camLensGeo, C.glassLensMat);
    lens.position.z = 0.08;
    camGrp.add(lens);
    upper.add(camGrp);
    arms[0].rotation.set(-1.35, 0, -0.35);
    arms[1].rotation.set(-1.35, 0, 0.35);
  } else if (propRoll < 0.50) {
    // 高举应援围巾
    style = 'scarf';
    const scarf = new THREE.Mesh(C.scarfGeo, accentM);
    scarf.position.set(0, 1.06, 0.14);
    upper.add(scarf);
    arms[0].rotation.set(-2.65, 0, -0.25);
    arms[1].rotation.set(-2.65, 0, 0.25);
  } else if (propRoll < 0.66) {
    // 举起大号加油手套 + 另一手拿饮料杯
    style = 'foam';
    const foam = new THREE.Mesh(C.foamHandGeo, accentM);
    foam.position.set(0, -0.52, 0.20);
    arms[1].add(foam);
    const cup = new THREE.Mesh(C.cupGeo, C.cupMat);
    cup.position.set(0, -0.46, 0.18);
    const straw = new THREE.Mesh(C.strawGeo, C.whiteMat);
    straw.position.set(0.01, -0.35, 0.18);
    arms[0].add(cup, straw);
  }

  return {
    root,
    upper,
    headGrp,
    arms,
    flagMesh,
    style,
    standing,
    baseY: 0,
    phase: rng() * Math.PI * 2,
    waveX: 0,
  };
}

export function buildRealisticGrandstand({
  parent,
  s,
  side,
  len,
  hw,
  groundAt,
  color = 0x1b5e20,
  track = null,
  updaters = null,
}) {
  if (track) {
    const tmp = {};
    let blocked = false;
    for (let k = -len / 2; k <= len / 2 && !blocked; k += 8) {
      const q = track.sample(s.d + k, tmp);
      for (const lat of [hw + 5, hw + 15]) {
        const x = q.x + q.rx * side * lat;
        const z = q.z + q.rz * side * lat;
        track.forEachNear(x, z, hw + 4, (j) => {
          const di = Math.abs(j - q.i);
          if (Math.min(di, track.N - di) > 40) blocked = true;
        });
      }
    }
    if (blocked) return false;
  }

  const C = getCache();
  const rng = makeRng(Math.floor((s.d || 1) * 13 + len * 37 + side * 99));
  const grp = new THREE.Group();

  const steps = 7;
  const stepRise = 0.82;
  const stepDepth = 1.52;
  const baseH = 2.0; // 首排抬高，形成真实赛场看台下层混凝土基座墙与出入口拱道
  const totalDepth = steps * stepDepth + 1.8;
  const topDeckY = baseH + steps * stepRise;
  const roofY = topDeckY + 5.6;

  // PBR 建筑材质体系
  const concreteMat = new THREE.MeshStandardMaterial({ map: C.concreteTex, color: 0xd0d6e0, roughness: 0.88, metalness: 0.04 });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ map: C.concreteTex, color: 0x6c7482, roughness: 0.92, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.42, metalness: 0.78 });
  const lightSteelMat = new THREE.MeshStandardMaterial({ color: 0xbec7d4, roughness: 0.30, metalness: 0.82 });
  const roofAccentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.32 });
  const roofDeckMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ee, roughness: 0.46, metalness: 0.25 });
  const yellowStepMat = new THREE.MeshStandardMaterial({ color: 0xfbc02d, roughness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8cc8ec,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
    clearcoat: 0.9,
  });
  const pressGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b3654,
    roughness: 0.10,
    metalness: 0.55,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const ledGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff8de });
  const boothGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });

  // 1. 深入地面的厚实混凝土基础底座 + 前墙 + 三个黑洞通道入口（绝不悬空）
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(len + 1.6, baseH + 4.5, totalDepth + 1.4), darkConcreteMat);
  plinth.position.set(0, baseH / 2 - 2.25, totalDepth / 2 - 0.8);
  grp.add(plinth);

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(len + 1.8, baseH + 0.3, 0.65), concreteMat);
  frontWall.position.set(0, baseH / 2 + 0.15, -1.05);
  grp.add(frontWall);

  // 前墙赛场横幅广告板（纯中文大白话）
  const accentHex = '#' + new THREE.Color(color).getHexString();
  const fasciaTex = TX.textTexture('高速平原观众席 油门踩死别松脚', {
    w: 1024,
    h: 128,
    bg: accentHex,
    fg: '#ffffff',
    font: '900 58px "PingFang SC","Microsoft YaHei",sans-serif',
  });
  const fasciaBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(len - 3.5, 1.35),
    new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.45, side: THREE.DoubleSide })
  );
  fasciaBoard.position.set(0, baseH - 0.62, -1.40);
  fasciaBoard.rotation.y = Math.PI;
  grp.add(fasciaBoard);

  // 下层观众检票入口凹洞门框
  const aisleXs = [-len * 0.30, 0, len * 0.30];
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x12161e });
  for (const ax of aisleXs) {
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.85, 0.85), steelMat);
    portalFrame.position.set(ax, 0.92, -1.05);
    const portalVoid = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.55, 0.92), voidMat);
    portalVoid.position.set(ax, 0.78, -1.08);
    grp.add(portalFrame, portalVoid);
  }

  // 2. 阶梯混凝土看台台面 + 两侧斜切挡风侧墙
  for (let k = 0; k < steps; k++) {
    const yTop = baseH + k * stepRise;
    const zCenter = k * stepDepth + 0.25;
    const riser = new THREE.Mesh(new THREE.BoxGeometry(len, stepRise + 0.45, stepDepth + 0.06), k % 2 ? concreteMat : darkConcreteMat);
    riser.position.set(0, yTop - stepRise * 0.22, zCenter);
    grp.add(riser);

    // 阶梯过道防滑黄条
    for (const ax of aisleXs) {
      const nosing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.16), yellowStepMat);
      nosing.position.set(ax, yTop + 0.24, zCenter - stepDepth * 0.46);
      grp.add(nosing);
    }
  }

  // 两侧实心斜墙 + 侧边玻璃挡风板
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.1, 0);
  sideShape.lineTo(totalDepth - 0.4, 0);
  sideShape.lineTo(totalDepth - 0.4, topDeckY + 2.4);
  sideShape.lineTo(-1.1, baseH + 1.4);
  sideShape.closePath();
  const sideWallGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.65, bevelEnabled: false });
  sideWallGeo.rotateY(-Math.PI / 2);
  sideWallGeo.translate(0.325, 0, 0);
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(sideWallGeo, concreteMat);
    sw.position.set(sx * (len / 2 + 0.32), 0, 0);
    grp.add(sw);
    // 侧墙顶部透明玻璃挡风
    const windGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, totalDepth - 0.8), glassMat);
    windGlass.position.set(sx * (len / 2 + 0.05), (baseH + topDeckY) * 0.5 + 1.8, totalDepth * 0.46);
    windGlass.rotation.x = -Math.atan2(steps * stepRise, steps * stepDepth);
    grp.add(windGlass);
  }

  // 3. 前排不锈钢立柱 + 安全玻璃护栏 + 过道斜扶手
  const frontRailY = baseH + 0.72;
  const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len + 0.4, 8), lightSteelMat);
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(0, frontRailY + 0.56, -0.82);
  grp.add(railBar);

  const glassPanels = Math.max(6, Math.round(len / 5.5));
  const panelW = (len - 0.8) / glassPanels;
  for (let pi = 0; pi < glassPanels; pi++) {
    const px = -len / 2 + 0.4 + (pi + 0.5) * panelW;
    const gp = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.14, 1.05, 0.08), glassMat);
    gp.position.set(px, frontRailY, -0.82);
    grp.add(gp);
  }
  for (let pi = 0; pi <= glassPanels; pi++) {
    const px = -len / 2 + 0.4 + pi * panelW;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.25, 0.11), steelMat);
    post.position.set(px, frontRailY, -0.82);
    grp.add(post);
  }

  // 三条楼梯过道中央不锈钢斜扶手
  const stairLen = Math.hypot(steps * stepDepth, steps * stepRise);
  const stairPitch = Math.atan2(steps * stepRise, steps * stepDepth);
  for (const ax of aisleXs) {
    const hr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, stairLen, 8), lightSteelMat);
    hr.rotation.x = Math.PI / 2 - stairPitch;
    hr.position.set(ax, baseH + steps * stepRise * 0.5 + 0.92, steps * stepDepth * 0.5 - 0.3);
    grp.add(hr);
    for (let k = 0; k < steps; k += 2) {
      const hp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.95, 6), steelMat);
      hp.position.set(ax, baseH + k * stepRise + 0.55, k * stepDepth);
      grp.add(hp);
    }
  }

  // 4. 真实三维桶形座椅（InstancedMesh 高性能满铺全7排，自动避开三条楼梯过道）
  const seatPositions = [];
  const seatPitchX = 1.08;
  for (let k = 0; k < steps; k++) {
    const yDeck = baseH + k * stepRise + 0.22;
    const zRow = k * stepDepth + 0.36;
    for (let sx = -len / 2 + 1.3; sx <= len / 2 - 1.3; sx += seatPitchX) {
      if (aisleXs.some((ax) => Math.abs(sx - ax) < 1.55)) continue;
      seatPositions.push({ x: sx, y: yDeck, z: zRow, row: k });
    }
  }

  const nSeats = seatPositions.length;
  const seatPanMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.08 });
  const seatBackMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0.08, side: THREE.DoubleSide });
  const panIM = new THREE.InstancedMesh(C.seatPanGeo, seatPanMat, nSeats);
  const backIM = new THREE.InstancedMesh(C.seatBackGeo, seatBackMat, nSeats);
  const legIM = new THREE.InstancedMesh(C.seatLegGeo, steelMat, nSeats);

  const primaryCol = new THREE.Color(color);
  const altCol = primaryCol.clone().lerp(new THREE.Color(0xf4f6fa), 0.72);
  const accentSeatCol = new THREE.Color(0xffb300);
  const m4 = new THREE.Matrix4();
  const qRot = new THREE.Quaternion();
  const qBack = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
  const vPos = new THREE.Vector3();
  const vScl = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < nSeats; i++) {
    const sp = seatPositions[i];
    const col = sp.row === 3 ? accentSeatCol : ((sp.row + Math.floor((sp.x + len) * 0.22)) % 2 === 0 ? primaryCol : altCol);
    vPos.set(sp.x, sp.y + 0.40, sp.z);
    m4.compose(vPos, qRot, vScl);
    panIM.setMatrixAt(i, m4);
    panIM.setColorAt(i, col);

    vPos.set(sp.x, sp.y + 0.68, sp.z + 0.14);
    m4.compose(vPos, qBack, vScl);
    backIM.setMatrixAt(i, m4);
    backIM.setColorAt(i, col);

    vPos.set(sp.x, sp.y + 0.20, sp.z + 0.05);
    m4.compose(vPos, qRot, vScl);
    legIM.setMatrixAt(i, m4);
  }
  panIM.instanceMatrix.needsUpdate = true;
  if (panIM.instanceColor) panIM.instanceColor.needsUpdate = true;
  backIM.instanceMatrix.needsUpdate = true;
  if (backIM.instanceColor) backIM.instanceColor.needsUpdate = true;
  legIM.instanceMatrix.needsUpdate = true;
  grp.add(panIM, backIM, legIM);

  // 5. 后排钢结构工字柱 + 大跨度悬臂桁架顶棚 + 顶层玻璃解说转播室 + 赛场投光灯排
  const rearZ = steps * stepDepth + 0.9;
  const colCount = Math.max(6, Math.round(len / 9.5));
  for (let ci = 0; ci <= colCount; ci++) {
    const cx = -len / 2 + 1.2 + (ci / colCount) * (len - 2.4);
    // 后排粗壮工字钢立柱
    const mainCol = new THREE.Mesh(new THREE.BoxGeometry(0.62, roofY + 1.4, 0.72), steelMat);
    mainCol.position.set(cx, (roofY + 1.4) / 2 - 0.6, rearZ);
    grp.add(mainCol);

    // 悬臂钢桁架主梁（向前大幅挑出遮住整个观众席）
    const trussLen = totalDepth + 3.2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, trussLen), steelMat);
    beam.position.set(cx, roofY + 0.15, rearZ - trussLen * 0.48 + 0.6);
    beam.rotation.x = 0.10;
    grp.add(beam);

    // 斜向受力钢拉杆与下方三角形支撑臂
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 6.2), lightSteelMat);
    brace.position.set(cx, roofY - 1.55, rearZ - 2.3);
    brace.rotation.x = 0.56;
    grp.add(brace);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.6, 8), lightSteelMat);
    mast.position.set(cx, roofY + 2.0, rearZ);
    grp.add(mast);

    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 11.2, 6), lightSteelMat);
    tie.position.set(cx, roofY + 2.25, rearZ - 5.1);
    tie.rotation.x = Math.PI / 2 - 0.25;
    grp.add(tie);
  }

  // 纵向檩条 + 弧度屋顶金属顶板 + 彩色前檐挑板
  for (let zi = 0; zi < 4; zi++) {
    const pz = -1.2 + zi * 4.2;
    const py = roofY + 0.45 - (zi - 1.5) * 0.42;
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(len + 2.2, 0.22, 0.24), lightSteelMat);
    purlin.position.set(0, py, pz);
    grp.add(purlin);
  }
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(len + 3.2, 0.28, totalDepth + 3.8), roofDeckMat);
  roofSlab.position.set(0, roofY + 0.52, rearZ - (totalDepth + 3.8) * 0.46);
  roofSlab.rotation.x = 0.10;
  grp.add(roofSlab);

  // 前檐团队主题色包边 + 赛场投光灯排
  const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(len + 3.4, 0.95, 0.55), roofAccentMat);
  frontFascia.position.set(0, roofY + 1.15, -2.05);
  grp.add(frontFascia);

  const roofSignTex = TX.textTexture('高速平原主看台', {
    w: 1024,
    h: 128,
    bg: accentHex,
    fg: '#ffffff',
    font: '900 72px "PingFang SC","Microsoft YaHei",sans-serif',
  });
  const roofSign = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(len * 0.55, 28), 2.1),
    new THREE.MeshStandardMaterial({ map: roofSignTex, roughness: 0.4, side: THREE.DoubleSide })
  );
  roofSign.position.set(0, roofY + 2.55, -2.05);
  roofSign.rotation.y = Math.PI;
  grp.add(roofSign);

  const lightBanks = Math.max(4, Math.floor(len / 14));
  for (let li = 0; li < lightBanks; li++) {
    const lx = -len * 0.40 + (li / Math.max(1, lightBanks - 1)) * len * 0.80;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.3), steelMat);
    arm.position.set(lx, roofY + 0.62, -2.4);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 0.48), steelMat);
    housing.position.set(lx, roofY + 0.48, -2.92);
    housing.rotation.x = 0.42;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.40), ledGlowMat);
    face.position.set(lx, roofY + 0.37, -3.14);
    face.rotation.set(0.42, Math.PI, 0, 'YXZ');
    grp.add(arm, housing, face);
  }

  // 后排高架玻璃解说转播室（带内部暖光与屋顶信号锅）
  const pressW = Math.min(len * 0.46, 26);
  const pressH = 3.1;
  const pressBox = new THREE.Mesh(new THREE.BoxGeometry(pressW, pressH, 3.0), darkConcreteMat);
  pressBox.position.set(0, topDeckY + pressH * 0.5 + 0.25, rearZ - 0.5);
  grp.add(pressBox);

  const pressWin = new THREE.Mesh(new THREE.BoxGeometry(pressW - 1.2, pressH - 0.9, 0.16), pressGlassMat);
  pressWin.position.set(0, topDeckY + pressH * 0.55 + 0.25, rearZ - 2.02);
  pressWin.rotation.x = 0.12;
  grp.add(pressWin);

  const boothStrip = new THREE.Mesh(new THREE.PlaneGeometry(pressW - 2.4, 0.24), boothGlowMat);
  boothStrip.position.set(0, topDeckY + pressH - 0.25, rearZ - 1.85);
  boothStrip.rotation.y = Math.PI;
  grp.add(boothStrip);

  // 看台侧翼大屏幕赛况牌（斜对赛道迎面方向）
  const screenGrp = new THREE.Group();
  screenGrp.position.set(len / 2 + 5.6, topDeckY + 1.4, 1.8);
  screenGrp.rotation.y = -0.28;
  const screenPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, topDeckY + 4.5, 10), steelMat);
  screenPillar.position.set(0, -(topDeckY + 4.5) * 0.5 + 1.0, 0);
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.2, 0.65), steelMat);
  const jTex = makeJumbotronTex(accentHex);
  const screenFace = new THREE.Mesh(
    new THREE.PlaneGeometry(8.9, 4.55),
    new THREE.MeshStandardMaterial({ map: jTex, emissiveMap: jTex, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.35 })
  );
  screenFace.position.z = -0.36;
  screenFace.rotation.y = Math.PI;
  screenGrp.add(screenPillar, screenFrame, screenFace);
  grp.add(screenGrp);

  // 6. 布置 48~56 位精细三维动态观众（高矮服饰发型各不相同，坐站交错、挥旗、拍照、拉围巾、人浪欢呼）
  const spectators = [];
  const targetCount = Math.min(56, Math.max(36, Math.floor(len * 0.78)));
  // 洗牌式均匀铺满 7 排，前排稍密，每排都有欢呼人群
  const shuffled = seatPositions.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = t;
  }
  const chosen = shuffled.slice(0, targetCount);

  for (let i = 0; i < chosen.length; i++) {
    const sp = chosen[i];
    const standing = sp.row === 0 ? rng() < 0.55 : rng() < 0.38;
    const spec = buildDetailedSpectator(rng, standing);
    const baseY = sp.y + 0.02;
    spec.baseY = baseY;
    spec.waveX = (sp.x / Math.max(1, len)) * Math.PI * 3.0;
    spec.root.position.set(sp.x + (rng() - 0.5) * 0.14, baseY, sp.z - (standing ? 0.24 : 0.06));
    // 朝向赛道（本地 -Z），带一点自然偏头角度
    spec.root.rotation.y = Math.PI + (rng() - 0.5) * 0.24;
    grp.add(spec.root);
    spectators.push(spec);
  }

  // 注册观众动态人浪与挥旗欢呼动画
  if (Array.isArray(updaters)) {
    updaters.push((dt, t) => {
      for (let i = 0; i < spectators.length; i++) {
        const sp = spectators[i];
        const ph = sp.phase;
        // 赛场人浪（顺着看台长度一浪一浪站起/跃起欢呼）
        const wave = Math.max(0, Math.sin(t * 2.15 - sp.waveX));
        const waveLift = wave * wave * (sp.standing ? 0.24 : 0.14);
        const hop = Math.abs(Math.sin(t * 5.2 + ph)) * (sp.standing ? 0.09 : 0.035);
        sp.root.position.y = sp.baseY + hop + waveLift;

        // 头部微微随赛况左右看车
        sp.headGrp.rotation.y = Math.sin(t * 1.6 + ph) * 0.22;
        sp.headGrp.rotation.x = -0.05 + Math.sin(t * 3.4 + ph) * 0.06;

        if (sp.style === 'flag') {
          const swing = Math.sin(t * 6.2 + ph);
          sp.arms[1].rotation.set(-2.35 + swing * 0.45, 0, 0.22 + swing * 0.28);
          sp.arms[0].rotation.set(-0.65 + Math.sin(t * 4.5 + ph) * 0.25, 0, -0.15);
          if (sp.flagMesh) {
            sp.flagMesh.rotation.z = Math.sin(t * 11.5 + ph) * 0.22;
          }
        } else if (sp.style === 'camera') {
          sp.upper.rotation.y = Math.sin(t * 1.4 + ph) * 0.26;
        } else if (sp.style === 'scarf') {
          const sway = Math.sin(t * 4.8 + ph) * 0.16;
          sp.upper.rotation.z = sway;
          sp.arms[0].rotation.x = -2.65 - wave * 0.25;
          sp.arms[1].rotation.x = -2.65 - wave * 0.25;
        } else if (sp.style === 'foam') {
          const pump = Math.sin(t * 6.8 + ph);
          sp.arms[1].rotation.set(-2.45 + pump * 0.42, 0, 0.18);
          sp.arms[0].rotation.set(-0.85 + Math.sin(t * 3.0 + ph) * 0.12, 0, -0.12);
        } else {
          // 挥手欢呼 + 人浪高举双臂
          const pumpL = Math.sin(t * 6.4 + ph);
          const pumpR = Math.sin(t * 6.4 + ph + 0.55);
          const raise = -1.65 - wave * 1.05;
          sp.arms[0].rotation.set(raise + pumpL * 0.42, 0, -0.18 - wave * 0.16);
          sp.arms[1].rotation.set(raise + pumpR * 0.42, 0, 0.18 + wave * 0.16);
        }
      }
    });
  }

  const lat = side * (hw + 4.8);
  const x = s.x + s.rx * lat;
  const z = s.z + s.rz * lat;
  grp.position.set(x, groundAt(x, z), z);
  grp.rotation.y = s.hd + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

  grp.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = true;
      // 主建筑体投射阴影，避免大量细小人体部件增加不必要阴影开销
      if (o === roofSlab || o === frontWall || o === plinth || o === pressBox || o === screenFrame) {
        o.castShadow = true;
      }
    }
  });
  parent.add(grp);
  return true;
}
