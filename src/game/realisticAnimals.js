import * as THREE from 'three';

let _animalTexCache = null;

function makeFurTex(baseHex, streakA, streakB, bellyHex = null, spots = null) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);

  // 自然背腹渐层毛色
  if (bellyHex) {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0.0, baseHex);
    gr.addColorStop(0.58, baseHex);
    gr.addColorStop(0.84, bellyHex);
    gr.addColorStop(1.0, bellyHex);
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }

  // 可选自然斑块（如荷兰兔、斑点狗）
  if (spots) {
    g.fillStyle = spots;
    for (let i = 0; i < 6; i++) {
      const sx = (i * 53 + 22) % 230;
      const sy = (i * 41 + 18) % 160;
      g.beginPath();
      g.ellipse(sx, sy, 26 + (i % 3) * 14, 18 + (i % 2) * 12, i * 0.6, 0, Math.PI * 2);
      g.fill();
    }
  }

  // 细腻顺毛笔触纹理
  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % 256;
    const y = (i * 149) % 256;
    const len = 5 + (i % 9);
    g.strokeStyle = i % 2 === 0 ? streakA : streakB;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + ((i % 5) - 2) * 0.7, y + len);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeFeatherTex(baseHex, rimHex, barHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);

  // 层叠鱼鳞状覆羽纹理
  for (let row = 0; row < 18; row++) {
    const y = row * 15;
    const off = (row % 2) * 12;
    for (let col = -1; col < 12; col++) {
      const x = col * 24 + off;
      g.fillStyle = row % 3 === 0 ? barHex : baseHex;
      g.beginPath();
      g.ellipse(x + 12, y + 8, 12, 9, 0, 0, Math.PI);
      g.fill();
      g.strokeStyle = rimHex;
      g.lineWidth = 1.25;
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function getAnimalAssets() {
  if (_animalTexCache) return _animalTexCache;

  // 兔子：自然野兔棕灰、奶油黄褐、黑白花三套真实毛皮材质
  const rabbitFurs = [
    new THREE.MeshStandardMaterial({
      map: makeFurTex('#9d856a', 'rgba(65,48,34,0.34)', 'rgba(232,216,194,0.36)', '#e7decb'),
      roughness: 0.88,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: makeFurTex('#d8c7b0', 'rgba(155,128,96,0.30)', 'rgba(255,250,242,0.45)', '#f6f0e4'),
      roughness: 0.88,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: makeFurTex('#edeae2', 'rgba(190,185,175,0.30)', 'rgba(255,255,255,0.42)', '#f7f5ef', '#4c4640'),
      roughness: 0.86,
      metalness: 0.02,
    }),
  ];

  // 鸭子：绿头野鸭公鸭、斑纹农家麻鸭、乳白北京鸭三套真实羽毛
  const mallardBody = new THREE.MeshStandardMaterial({
    map: makeFeatherTex('#9b958b', 'rgba(58,52,44,0.48)', '#7c7468'),
    roughness: 0.78,
  });
  const mallardHead = new THREE.MeshStandardMaterial({
    color: 0x165e44,
    roughness: 0.34,
    metalness: 0.28,
  });
  const mallardBreast = new THREE.MeshStandardMaterial({
    map: makeFeatherTex('#7c3b22', 'rgba(52,22,12,0.45)', '#652d18'),
    roughness: 0.76,
  });
  const farmDuckBody = new THREE.MeshStandardMaterial({
    map: makeFeatherTex('#b28a5c', 'rgba(68,46,24,0.52)', '#7e5a34'),
    roughness: 0.80,
  });
  const whiteDuckBody = new THREE.MeshStandardMaterial({
    map: makeFeatherTex('#f5f1e6', 'rgba(205,198,184,0.55)', '#e9e3d4'),
    roughness: 0.76,
  });
  const duckSpeculum = new THREE.MeshStandardMaterial({
    color: 0x1e4d9b,
    roughness: 0.32,
    metalness: 0.25,
  });

  // 狗子：赤柴犬、哈士奇/边牧黑灰白、暖金毛三套真实毛皮
  const dogCoats = [
    {
      main: new THREE.MeshStandardMaterial({
        map: makeFurTex('#c47c3c', 'rgba(135,70,24,0.35)', 'rgba(240,200,145,0.34)', '#f3e5cf'),
        roughness: 0.86,
      }),
      belly: new THREE.MeshStandardMaterial({ color: 0xf4e8d2, roughness: 0.88 }),
      ear: new THREE.MeshStandardMaterial({ color: 0x8f4e22, roughness: 0.86 }),
      collar: new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.45, metalness: 0.08 }),
    },
    {
      main: new THREE.MeshStandardMaterial({
        map: makeFurTex('#424852', 'rgba(25,28,34,0.42)', 'rgba(165,172,184,0.32)', '#eef0f4'),
        roughness: 0.86,
      }),
      belly: new THREE.MeshStandardMaterial({ color: 0xf0f2f6, roughness: 0.88 }),
      ear: new THREE.MeshStandardMaterial({ color: 0x262a32, roughness: 0.86 }),
      collar: new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.45, metalness: 0.08 }),
    },
    {
      main: new THREE.MeshStandardMaterial({
        map: makeFurTex('#d4a157', 'rgba(155,105,40,0.32)', 'rgba(248,225,178,0.38)', '#f5e8cc'),
        roughness: 0.84,
      }),
      belly: new THREE.MeshStandardMaterial({ color: 0xf6ebd4, roughness: 0.88 }),
      ear: new THREE.MeshStandardMaterial({ color: 0xb27b34, roughness: 0.86 }),
      collar: new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.45, metalness: 0.08 }),
    },
  ];

  // 共用写实局部材质
  const eyeDark = new THREE.MeshPhysicalMaterial({ color: 0x120f0d, roughness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const eyeAmber = new THREE.MeshStandardMaterial({ color: 0x6e431a, roughness: 0.16 });
  const glintWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const noseWet = new THREE.MeshStandardMaterial({ color: 0x1b1716, roughness: 0.28, metalness: 0.08 });
  const rabbitNose = new THREE.MeshStandardMaterial({ color: 0xd98e96, roughness: 0.55 });
  const innerEarPink = new THREE.MeshStandardMaterial({ color: 0xdf9ea6, roughness: 0.72, side: THREE.DoubleSide });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xe66a78, roughness: 0.42 });
  const cottonWhite = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.92 });
  const duckBillMat = new THREE.MeshStandardMaterial({ color: 0xe2a224, roughness: 0.34, metalness: 0.04 });
  const duckFootMat = new THREE.MeshStandardMaterial({ color: 0xd96b1c, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b83a, roughness: 0.22, metalness: 0.88 });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xeae5dc });
  const pawPadMat = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.72 });

  // 真实三趾鸭蹼形状几何（ExtrudeGeometry）
  const webShape = new THREE.Shape();
  webShape.moveTo(0, 0);
  webShape.lineTo(-0.14, 0.26);
  webShape.quadraticCurveTo(-0.07, 0.21, 0, 0.30);
  webShape.quadraticCurveTo(0.07, 0.21, 0.14, 0.26);
  webShape.lineTo(0, 0);
  const webbedFootGeo = new THREE.ExtrudeGeometry(webShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
  webbedFootGeo.rotateX(Math.PI / 2);

  _animalTexCache = {
    rabbitFurs,
    mallardBody,
    mallardHead,
    mallardBreast,
    farmDuckBody,
    whiteDuckBody,
    duckSpeculum,
    dogCoats,
    eyeDark,
    eyeAmber,
    glintWhite,
    noseWet,
    rabbitNose,
    innerEarPink,
    tongueMat,
    cottonWhite,
    duckBillMat,
    duckFootMat,
    brassMat,
    whiskerMat,
    pawPadMat,
    webbedFootGeo,
  };
  return _animalTexCache;
}

function addRealisticEye(parent, x, y, z, radius, irisMat, A, sideSign = 1) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), irisMat || A.eyeDark);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.76, 8, 6), A.eyeDark);
  pupil.position.set(sideSign * radius * 0.22, 0, radius * 0.36);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.26, 6, 5), A.glintWhite);
  glint.position.set(sideSign * radius * 0.42, radius * 0.34, radius * 0.68);
  grp.add(ball, pupil, glint);
  parent.add(grp);
  return grp;
}

// 1. 真实解剖比例野兔/棉尾兔（拱背强壮后腿 + 楔形兔脸胡须 + 凹面脉络长耳 + 蓬松白绒尾）
function buildRealisticRabbit(body, variant, A) {
  const fur = A.rabbitFurs[variant % A.rabbitFurs.length];

  // 塑形拱背兔躯干（前胸略收、后腰饱满隆起）
  const torsoPts = [
    new THREE.Vector2(0.0, -0.62),
    new THREE.Vector2(0.28, -0.56),
    new THREE.Vector2(0.45, -0.34),
    new THREE.Vector2(0.49, -0.05),
    new THREE.Vector2(0.42, 0.28),
    new THREE.Vector2(0.32, 0.50),
    new THREE.Vector2(0.16, 0.60),
    new THREE.Vector2(0.0, 0.62),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(0.92, 0.96, 1.0);
  const torso = new THREE.Mesh(torsoGeo, fur);
  torso.position.set(0, 0.58, -0.04);
  torso.rotation.x = -0.14; // 自然微弓起跑姿势
  torso.castShadow = true;
  body.add(torso);

  // 蓬松胸毛与白腹毛
  const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), A.cottonWhite);
  chestRuff.scale.set(0.95, 0.88, 0.92);
  chestRuff.position.set(0, 0.56, 0.38);
  body.add(chestRuff);

  // 三瓣蓬松棉尾
  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, 0.58, -0.66);
  const tMain = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), A.cottonWhite);
  tMain.scale.set(0.92, 1.05, 1.15);
  const tUp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), A.cottonWhite);
  tUp.position.set(0, 0.11, -0.06);
  const tLow = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), A.cottonWhite);
  tLow.position.set(0, -0.07, -0.08);
  tailGrp.add(tMain, tUp, tLow);
  body.add(tailGrp);

  // 颈部 + 楔形兔头
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.24, 10), fur);
  neck.position.set(0, 0.80, 0.42);
  neck.rotation.x = 0.42;
  body.add(neck);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.94, 0.56);
  body.add(headGrp);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), fur);
  cranium.scale.set(0.92, 0.86, 1.15);
  cranium.castShadow = true;
  headGrp.add(cranium);

  // 颊部与锥形兔吻（上唇微裂三瓣嘴轮廓）
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), fur);
  snout.scale.set(0.95, 0.78, 1.18);
  snout.position.set(0, -0.05, 0.26);
  headGrp.add(snout);

  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), A.cottonWhite);
    cheek.position.set(sx * 0.10, -0.10, 0.34);
    headGrp.add(cheek);

    // 侧位大亮黑兔眼 + 细眼眶
    addRealisticEye(headGrp, sx * 0.22, 0.05, 0.18, 0.068, A.eyeDark, A, sx);

    // 每侧三根细长兔须
    for (let wi = -1; wi <= 1; wi++) {
      const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.28, 4), A.whiskerMat);
      wMesh.position.set(sx * 0.24, -0.08 + wi * 0.028, 0.37);
      wMesh.rotation.z = sx * (Math.PI * 0.46 + wi * 0.12);
      wMesh.rotation.y = sx * -0.22;
      headGrp.add(wMesh);
    }
  }
  // Y形粉嫩鼻头
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), A.rabbitNose);
  nose.scale.set(1.2, 0.82, 0.9);
  nose.position.set(0, -0.04, 0.48);
  headGrp.add(nose);

  // 关节化长兔耳（叶瓣弧形外耳壳 + 粉红凹面内耳耳廓，跳跃时向后倒伏）
  const ears = [];
  const earPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.08),
    new THREE.Vector2(0.105, 0.28),
    new THREE.Vector2(0.095, 0.50),
    new THREE.Vector2(0.056, 0.64),
    new THREE.Vector2(0.0, 0.70),
  ];
  const earOuterGeo = new THREE.LatheGeometry(earPts, 10);
  earOuterGeo.scale(1.0, 1.0, 0.46);
  const earInnerGeo = new THREE.LatheGeometry(earPts, 8);
  earInnerGeo.scale(0.66, 0.84, 0.22);
  for (const sx of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(sx * 0.12, 0.22, -0.02);
    earPivot.rotation.set(-0.28, sx * 0.16, sx * -0.18);
    const outer = new THREE.Mesh(earOuterGeo, fur);
    outer.castShadow = true;
    const inner = new THREE.Mesh(earInnerGeo, A.innerEarPink);
    inner.position.set(0, 0.05, 0.036);
    earPivot.add(outer, inner);
    headGrp.add(earPivot);
    ears.push(earPivot);
  }

  // 四肢关节：强壮折叠后大腿 + 细长蹬地兔后脚掌，以及灵巧前爪
  const hindLegs = [];
  const frontLegs = [];
  for (const sx of [-1, 1]) {
    const hPivot = new THREE.Group();
    hPivot.position.set(sx * 0.34, 0.46, -0.30);
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), fur);
    thigh.scale.set(0.68, 1.05, 1.18);
    thigh.position.set(0, -0.06, -0.04);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 4, 8), fur);
    shin.position.set(0, -0.28, -0.10);
    shin.rotation.x = 0.55;
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.30, 4, 8), fur);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.0, 0.65, 1.0);
    foot.position.set(0, -0.39, 0.08);
    hPivot.add(thigh, shin, foot);
    body.add(hPivot);
    hindLegs.push(hPivot);

    const fPivot = new THREE.Group();
    fPivot.position.set(sx * 0.21, 0.42, 0.32);
    const fUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 4, 8), fur);
    fUpper.position.set(0, -0.14, 0.02);
    fUpper.rotation.x = -0.16;
    const fPaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), A.cottonWhite);
    fPaw.scale.set(0.95, 0.62, 1.35);
    fPaw.position.set(0, -0.34, 0.09);
    fPivot.add(fUpper, fPaw);
    body.add(fPivot);
    frontLegs.push(fPivot);
  }

  return { kind: 'rabbit', headGrp, ears, tailGrp, hindLegs, frontLegs };
}

// 2. 真实绿头野鸭 / 农家鸭（流线船形羽躯 + S形弯颈 + 扁阔带指甲鸭嘴 + 层叠翅膀 + 真实三趾鸭蹼）
function buildRealisticDuck(body, variant, A) {
  const isMallard = variant % 3 === 0;
  const isWhite = variant % 3 === 1;
  const bodyM = isMallard ? A.mallardBody : isWhite ? A.whiteDuckBody : A.farmDuckBody;
  const headM = isMallard ? A.mallardHead : bodyM;
  const breastM = isMallard ? A.mallardBreast : bodyM;

  // 船形鸭身（丰满龙骨胸 + 逐渐收尖上翘的尾羽）
  const hullPts = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(0.11, -0.66),
    new THREE.Vector2(0.28, -0.44),
    new THREE.Vector2(0.42, -0.10),
    new THREE.Vector2(0.43, 0.22),
    new THREE.Vector2(0.34, 0.46),
    new THREE.Vector2(0.16, 0.58),
    new THREE.Vector2(0.0, 0.60),
  ];
  const hullGeo = new THREE.LatheGeometry(hullPts, 16);
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(0.94, 0.86, 1.0);
  const torso = new THREE.Mesh(hullGeo, bodyM);
  torso.position.set(0, 0.58, -0.02);
  torso.rotation.x = 0.08;
  torso.castShadow = true;
  body.add(torso);

  // 绿头鸭标志性的栗棕色饱满胸脯
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), breastM);
  breast.scale.set(0.98, 0.88, 0.92);
  breast.position.set(0, 0.58, 0.34);
  body.add(breast);

  // 上翘尾羽扇（带多片尾羽尖 + 公鸭卷尾毛）
  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, 0.64, -0.68);
  for (let ti = -1; ti <= 1; ti++) {
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.34, 6), isMallard ? A.noseWet : bodyM);
    feather.rotation.set(-Math.PI * 0.42, ti * 0.22, 0);
    feather.scale.set(1.0, 1.0, 0.45);
    feather.position.set(ti * 0.08, 0.04, -0.10);
    tailGrp.add(feather);
  }
  if (isMallard) {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 6, 10, Math.PI * 1.2), A.noseWet);
    curl.rotation.y = Math.PI / 2;
    curl.position.set(0, 0.14, -0.08);
    tailGrp.add(curl);
  }
  body.add(tailGrp);

  // 优雅 S 形弯曲羽颈（TubeGeometry 沿 CatmullRomCurve3 生成）
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.66, 0.40),
    new THREE.Vector3(0, 0.86, 0.54),
    new THREE.Vector3(0, 1.08, 0.46),
    new THREE.Vector3(0, 1.24, 0.50),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 12, 0.145, 10, false);
  const neck = new THREE.Mesh(neckGeo, headM);
  neck.castShadow = true;
  body.add(neck);

  // 绿头鸭标志性的雪白颈环
  if (isMallard) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 6, 14), A.cottonWhite);
    ring.rotation.x = Math.PI * 0.45;
    ring.position.set(0, 0.88, 0.53);
    body.add(ring);
  }

  // 鸭头 + 写实宽扁鸭喙（上喙弧面 + 喙尖甲 + 鼻孔 + 下喙）
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 1.28, 0.52);
  body.add(headGrp);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), headM);
  skull.scale.set(0.90, 0.86, 1.15);
  skull.castShadow = true;
  headGrp.add(skull);

  const upperBill = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 10), A.duckBillMat);
  upperBill.rotation.x = Math.PI / 2;
  upperBill.scale.set(1.22, 0.46, 1.0);
  upperBill.position.set(0, -0.03, 0.34);
  const lowerBill = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 4, 8), A.duckFootMat);
  lowerBill.rotation.x = Math.PI / 2;
  lowerBill.scale.set(1.08, 0.35, 1.0);
  lowerBill.position.set(0, -0.085, 0.31);
  const billNail = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), A.noseWet);
  billNail.scale.set(1.1, 0.55, 1.2);
  billNail.position.set(0, -0.028, 0.54);
  headGrp.add(upperBill, lowerBill, billNail);

  for (const sx of [-1, 1]) {
    addRealisticEye(headGrp, sx * 0.19, 0.05, 0.10, 0.054, A.eyeDark, A, sx);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.016, 5, 4), A.noseWet);
    nostril.position.set(sx * 0.048, 0.012, 0.30);
    headGrp.add(nostril);
  }

  // 左右折叠层叠翅膀（带绿头鸭蓝镜斑羽毛 + 飞羽层）
  const wings = [];
  for (const sx of [-1, 1]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(sx * 0.39, 0.66, 0.12);
    const wMain = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyM);
    wMain.scale.set(0.34, 0.72, 1.48);
    wMain.position.set(sx * 0.04, -0.04, -0.18);
    wMain.castShadow = true;
    const wTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7), isMallard ? A.noseWet : bodyM);
    wTip.rotation.x = -Math.PI * 0.48;
    wTip.scale.set(0.42, 1.0, 0.95);
    wTip.position.set(sx * 0.05, -0.05, -0.60);
    wPivot.add(wMain, wTip);
    if (isMallard) {
      const spec = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.24), A.duckSpeculum);
      spec.position.set(sx * 0.12, -0.05, -0.24);
      wPivot.add(spec);
    }
    body.add(wPivot);
    wings.push(wPivot);
  }

  // 左右橙色鸭腿 + 真实三趾鸭蹼
  const feet = [];
  for (const sx of [-1, 1]) {
    const lPivot = new THREE.Group();
    lPivot.position.set(sx * 0.19, 0.34, -0.04);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.30, 8), A.duckFootMat);
    shin.position.set(0, -0.15, 0);
    const web = new THREE.Mesh(A.webbedFootGeo, A.duckFootMat);
    web.position.set(0, -0.30, -0.03);
    lPivot.add(shin, web);
    body.add(lPivot);
    feet.push(lPivot);
  }

  return { kind: 'duck', headGrp, lowerBill, tailGrp, wings, feet };
}

// 3. 真实犬类（深胸收腰运动体型 + 皮项圈黄铜铭牌 + 吐舌长吻 + 三角耳 + 蓬松弯尾 + 四肢步态）
function buildRealisticDog(body, variant, A) {
  const coat = A.dogCoats[variant % A.dogCoats.length];

  // 深胸收腰犬类躯干（LatheGeometry 体现胸廓、腰线与后臀）
  const torsoPts = [
    new THREE.Vector2(0.0, -0.68),
    new THREE.Vector2(0.24, -0.60),
    new THREE.Vector2(0.36, -0.36),
    new THREE.Vector2(0.32, -0.08),
    new THREE.Vector2(0.41, 0.24),
    new THREE.Vector2(0.39, 0.48),
    new THREE.Vector2(0.24, 0.62),
    new THREE.Vector2(0.0, 0.66),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(0.88, 1.0, 1.0);
  const torso = new THREE.Mesh(torsoGeo, coat.main);
  torso.position.set(0, 0.68, 0);
  torso.castShadow = true;
  body.add(torso);

  // 蓬松浅色胸毛与腹毛
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), coat.belly);
  chest.scale.set(0.86, 0.96, 0.88);
  chest.position.set(0, 0.66, 0.44);
  body.add(chest);

  // 脖颈 + 皮革项圈 + 金属黄铜铭牌
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.34, 12), coat.main);
  neck.position.set(0, 0.90, 0.50);
  neck.rotation.x = 0.46;
  body.add(neck);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.042, 8, 16), coat.collar);
  collar.position.set(0, 0.89, 0.51);
  collar.rotation.x = Math.PI * 0.5 + 0.42;
  body.add(collar);

  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 10), A.brassMat);
  tag.rotation.x = Math.PI * 0.42;
  tag.position.set(0, 0.72, 0.72);
  body.add(tag);

  // 犬类头部（额头止部 + 长吻 + 湿润黑鼻头 + 下颌 + 喘气粉舌头）
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 1.08, 0.64);
  body.add(headGrp);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), coat.main);
  skull.scale.set(0.96, 0.92, 1.06);
  skull.castShadow = true;
  headGrp.add(skull);

  const muzzleTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.24, 6, 10), coat.belly);
  muzzleTop.rotation.x = Math.PI / 2;
  muzzleTop.scale.set(1.05, 0.85, 1.0);
  muzzleTop.position.set(0, -0.06, 0.30);
  const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.18, 5, 8), coat.belly);
  jaw.rotation.x = Math.PI / 2 + 0.16;
  jaw.scale.set(0.96, 0.65, 1.0);
  jaw.position.set(0, -0.15, 0.25);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), A.noseWet);
  nose.scale.set(1.22, 0.86, 0.92);
  nose.position.set(0, -0.025, 0.48);

  const tonguePivot = new THREE.Group();
  tonguePivot.position.set(0, -0.14, 0.34);
  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.12, 4, 6), A.tongueMat);
  tongue.scale.set(1.15, 1.0, 0.42);
  tongue.rotation.x = 0.55;
  tongue.position.set(0, -0.06, 0.05);
  tonguePivot.add(tongue);

  headGrp.add(muzzleTop, jaw, nose, tonguePivot);

  // 温暖琥珀眼 + 柴犬经典浅色眉豆 + 立体双耳
  const ears = [];
  const isFloppy = variant % 3 === 2;
  for (const sx of [-1, 1]) {
    addRealisticEye(headGrp, sx * 0.145, 0.055, 0.22, 0.054, A.eyeAmber, A, sx * 0.4);
    const browDot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), coat.belly);
    browDot.scale.set(1.1, 0.68, 0.6);
    browDot.position.set(sx * 0.12, 0.14, 0.22);
    headGrp.add(browDot);

    const earPivot = new THREE.Group();
    if (isFloppy) {
      // 金毛自然垂耳
      earPivot.position.set(sx * 0.24, 0.10, -0.02);
      earPivot.rotation.set(0.12, sx * 0.12, sx * 0.16);
      const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.22, 5, 8), coat.ear);
      flap.scale.set(0.48, 1.0, 1.08);
      flap.position.set(sx * 0.04, -0.16, 0.02);
      earPivot.add(flap);
    } else {
      // 柴犬/边牧立体尖耳（外毛耳壳 + 内耳廓）
      earPivot.position.set(sx * 0.16, 0.22, -0.02);
      earPivot.rotation.set(0.18, sx * -0.14, sx * -0.22);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.30, 6), coat.ear);
      outer.scale.set(1.0, 1.0, 0.58);
      outer.position.set(0, 0.14, 0);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.21, 5), A.innerEarPink);
      inner.scale.set(1.0, 1.0, 0.35);
      inner.position.set(0, 0.12, 0.032);
      earPivot.add(outer, inner);
    }
    headGrp.add(earPivot);
    ears.push(earPivot);
  }

  // 上卷蓬松犬尾（TubeGeometry 弯弧尾巴）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.78, -0.62);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.14, -0.22),
    new THREE.Vector3(0, 0.36, -0.28),
    new THREE.Vector3(0, 0.44, -0.14),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.075, 8, false), coat.main);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), coat.belly);
  tailTip.position.set(0, 0.44, -0.14);
  tailPivot.add(tailMesh, tailTip);
  body.add(tailPivot);

  // 四条多段关节犬腿（上臂/大腿 + 弯曲下肢 + 带趾垫脚掌）
  const frontLegs = [];
  const hindLegs = [];
  for (const sx of [-1, 1]) {
    const fPivot = new THREE.Group();
    fPivot.position.set(sx * 0.22, 0.56, 0.38);
    const fUp = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 4, 8), coat.main);
    fUp.position.set(0, -0.14, 0);
    fUp.castShadow = true;
    const fLo = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 4, 8), coat.belly);
    fLo.position.set(0, -0.36, 0.03);
    const fPaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), coat.belly);
    fPaw.scale.set(0.95, 0.62, 1.3);
    fPaw.position.set(0, -0.51, 0.08);
    const fPad = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.02, 7), A.pawPadMat);
    fPad.position.set(0, -0.55, 0.08);
    fPivot.add(fUp, fLo, fPaw, fPad);
    body.add(fPivot);
    frontLegs.push(fPivot);

    const hPivot = new THREE.Group();
    hPivot.position.set(sx * 0.23, 0.58, -0.40);
    const hThigh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), coat.main);
    hThigh.scale.set(0.72, 1.15, 1.05);
    hThigh.position.set(0, -0.08, -0.02);
    hThigh.castShadow = true;
    const hLo = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.26, 4, 8), coat.belly);
    hLo.position.set(0, -0.34, -0.05);
    hLo.rotation.x = 0.24;
    const hPaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), coat.belly);
    hPaw.scale.set(0.95, 0.62, 1.3);
    hPaw.position.set(0, -0.53, 0.04);
    hPivot.add(hThigh, hLo, hPaw);
    body.add(hPivot);
    hindLegs.push(hPivot);
  }

  return { kind: 'dog', headGrp, ears, tailGrp: tailPivot, tonguePivot, frontLegs, hindLegs };
}

export function buildRealisticAnimalMesh(kind, variant = 0) {
  const A = getAnimalAssets();
  const grp = new THREE.Group();
  const body = new THREE.Group();
  const rig = new THREE.Group();
  body.add(rig);
  grp.add(body);

  let anim;
  let baseScale = 1.15;
  let panicY = 1.85;
  let panicZ = 0.48;
  if (kind === 'rabbit') {
    anim = buildRealisticRabbit(rig, variant, A);
    baseScale = 1.12;
    panicY = 1.98;
    panicZ = 0.42;
  } else if (kind === 'duck') {
    anim = buildRealisticDuck(rig, variant, A);
    baseScale = 1.15;
    panicY = 1.82;
    panicZ = 0.56;
  } else {
    anim = buildRealisticDog(rig, variant, A);
    baseScale = 1.16;
    panicY = 1.76;
    panicZ = 0.68;
  }
  rig.scale.setScalar(baseScale);

  // 惊慌视觉反馈：头顶炸开的警戒尖刺 + 狂飙冷汗水滴（纯三维造型，无任何符号文字）
  const panicFx = new THREE.Group();
  panicFx.position.set(0, panicY, panicZ);
  panicFx.visible = false;

  const spikeMat = new THREE.MeshBasicMaterial({ color: 0xffd52b });
  const spikeHotMat = new THREE.MeshBasicMaterial({ color: 0xff4518 });
  const spikeGeo = new THREE.ConeGeometry(0.075, 0.42, 5);
  const spikes = [];
  for (let si = -1; si <= 1; si++) {
    const sp = new THREE.Mesh(spikeGeo, si === 0 ? spikeHotMat : spikeMat);
    sp.position.set(si * 0.24, 0.22 - Math.abs(si) * 0.06, 0);
    sp.rotation.z = -si * 0.52;
    panicFx.add(sp);
    spikes.push(sp);
  }

  const sweatMat = new THREE.MeshStandardMaterial({
    color: 0xdff6ff,
    emissive: 0x6cd8ff,
    emissiveIntensity: 0.75,
    roughness: 0.12,
    transparent: true,
    opacity: 0.92,
  });
  const sweatGeo = new THREE.ConeGeometry(0.052, 0.16, 6);
  const sweats = [];
  for (let di = 0; di < 4; di++) {
    const side = di % 2 === 0 ? -1 : 1;
    const sw = new THREE.Mesh(sweatGeo, sweatMat);
    sw.userData = { side, phase: di * 0.25, zOff: di < 2 ? 0.08 : -0.10 };
    panicFx.add(sw);
    sweats.push(sw);
  }
  body.add(panicFx);

  anim.rig = rig;
  anim.baseScale = baseScale;
  anim.panicFx = panicFx;
  anim.spikes = spikes;
  anim.sweats = sweats;
  anim.panicY = panicY;

  // 压成地毯时的血渍底圈（保留原有互动玩法）
  const splat = new THREE.Group();
  const splatGeo = new THREE.CircleGeometry(1.55, 18);
  const pos = splatGeo.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    const a = i * 1.17;
    const sc = 0.8 + 0.36 * Math.sin(a * 3.1) + 0.22 * Math.cos(a * 5.3);
    pos.setX(i, pos.getX(i) * sc);
    pos.setY(i, pos.getY(i) * sc);
  }
  splatGeo.rotateX(-Math.PI / 2);
  const bloodMat = new THREE.MeshBasicMaterial({
    color: 0xa60914,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  splat.add(new THREE.Mesh(splatGeo, bloodMat));
  for (let k = 0; k < 5; k++) {
    const ang = k * 1.26 + 0.4;
    const dist = 1.45 + (k % 2) * 0.48;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.32 + (k % 3) * 0.14, 10).rotateX(-Math.PI / 2), bloodMat);
    dot.position.set(Math.cos(ang) * dist, 0.005, Math.sin(ang) * dist);
    splat.add(dot);
  }
  splat.visible = false;
  splat.position.y = 0.03;
  grp.add(splat);

  return { grp, body, splat, anim };
}

export function resetAnimalPanicVisuals(a) {
  const anim = a && a.anim;
  if (!anim) return;
  if (anim.panicFx) anim.panicFx.visible = false;
  if (anim.rig) anim.rig.scale.setScalar(anim.baseScale || 1.15);
  if (anim.headGrp) anim.headGrp.rotation.set(0, 0, 0);
  if (anim.lowerBill) anim.lowerBill.rotation.x = Math.PI / 2;
}

// 真实多关节步态 + 见到赛车逼近的惊跳、炸毛、狂甩冷汗、回头瞄人、急促逃窜动画
export function animateRealisticAnimal(a, time, dt = 1 / 60) {
  const anim = a.anim;
  if (!anim) return;
  const ph = a.phase || 0;
  const panic = Math.max(0, Math.min(1, a.panic || 0));
  const startle = Math.max(0, a.startleT || 0);
  const startleFrac = Math.min(1, startle / 0.30);
  const startlePop = startle > 0 ? Math.sin(startleFrac * Math.PI) : 0;
  const lookYaw = a.lookYaw || 0;
  const dodgeTilt = a.dodgeTilt || 0;

  // 连续积分相位，受惊加速时四肢节奏丝滑提速绝不跳帧
  const baseFreq = anim.kind === 'rabbit' ? 6.8 : anim.kind === 'duck' ? 8.2 : 10.5;
  const panicMult = anim.kind === 'rabbit' ? 2.95 : anim.kind === 'duck' ? 3.05 : 2.35;
  const freq = baseFreq * (1 + panic * (panicMult - 1) + startlePop * 1.4);
  a.animPhase = (a.animPhase ?? ph) + Math.min(dt, 0.05) * freq;
  const cyc = a.animPhase;

  // 惊跳与狂奔时的整体弹性拉伸缩放（施加在 rig 上，完全不影响压扁逻辑）
  if (anim.rig) {
    const bs = anim.baseScale || 1.15;
    const stretchY = 1 + startlePop * 0.24 + panic * Math.sin(cyc * 2) * 0.055;
    const squashXZ = 1 / Math.sqrt(Math.max(0.75, stretchY));
    anim.rig.scale.set(bs * squashXZ, bs * stretchY, bs * squashXZ);
  }

  // 头顶惊恐尖刺 + 飞溅冷汗珠动画
  if (anim.panicFx) {
    const showFx = panic > 0.22 || startle > 0;
    anim.panicFx.visible = showFx;
    if (showFx) {
      const spikeShow = startle > 0 || panic > 0.52;
      const pulse = 0.85 + Math.abs(Math.sin(time * 24 + ph)) * 0.45 + startlePop * 0.55;
      for (let i = 0; i < anim.spikes.length; i++) {
        const sp = anim.spikes[i];
        sp.visible = spikeShow;
        if (spikeShow) {
          sp.scale.set(0.9 + startlePop * 0.35, pulse, 0.9 + startlePop * 0.35);
        }
      }
      for (let i = 0; i < anim.sweats.length; i++) {
        const sw = anim.sweats[i];
        const ud = sw.userData;
        const tDrop = (time * (3.2 + panic * 2.4) + ud.phase + ph * 0.17) % 1;
        sw.position.set(
          ud.side * (0.26 + tDrop * 0.56),
          0.14 + Math.sin(tDrop * Math.PI) * 0.34 - tDrop * tDrop * 0.26,
          ud.zOff
        );
        sw.rotation.z = -ud.side * (0.65 + tDrop * 0.95);
        const sc = Math.sin(tDrop * Math.PI) * (0.75 + panic * 0.65);
        sw.scale.setScalar(Math.max(0.01, sc));
      }
    }
  }

  // 惊慌时的高频微颤
  const shiver = panic > 0.35 ? Math.sin(time * 42 + ph) * 0.055 * panic : 0;

  if (anim.kind === 'rabbit') {
    const lift = Math.max(0, Math.sin(cyc));
    const stretch = Math.cos(cyc);
    const hopH = lift * lift * (0.34 + panic * 0.36) + startlePop * 0.72;
    const pitch = startle > 0
      ? -0.35 * startlePop
      : -stretch * (0.22 + panic * 0.24);
    a.body.position.set(0, hopH, 0);
    a.body.rotation.set(pitch, shiver, dodgeTilt * 0.45 + Math.sin(cyc) * 0.14 * panic);

    // 兔头疯狂回头瞄向逼近车辆，或惊跳时猛地抬头
    if (anim.headGrp) {
      anim.headGrp.rotation.y = lookYaw * (0.55 + panic * 0.45);
      anim.headGrp.rotation.x = startlePop * -0.28 + Math.sin(time * 22 + ph) * 0.08 * panic;
    }
    // 后腿猛蹬、前爪乱刨（惊跳悬空时疯狂乱蹬）
    const kickAmp = 0.95 + panic * 0.62;
    for (let i = 0; i < anim.hindLegs.length; i++) {
      const flail = startle > 0 ? Math.sin(time * 36 + i * 3.1) * 0.85 : 0;
      anim.hindLegs[i].rotation.x = -0.35 + lift * kickAmp + flail;
    }
    for (let i = 0; i < anim.frontLegs.length; i++) {
      const flail = startle > 0 ? Math.cos(time * 38 + i * 3.1) * 0.95 : 0;
      anim.frontLegs[i].rotation.x = 0.25 - lift * (0.85 + panic * 0.55) + flail;
    }
    // 长兔耳：惊跳瞬间刷地竖直炸开，随后狂奔时死死向后压贴抖动
    for (let i = 0; i < anim.ears.length; i++) {
      const sx = i === 0 ? -1 : 1;
      const earX = startle > 0
        ? 0.25 * startlePop - 0.15
        : -0.36 - lift * 0.28 - panic * 0.68 + Math.sin(time * 28 + ph) * (0.06 + panic * 0.16);
      anim.ears[i].rotation.x = earX;
      anim.ears[i].rotation.z = sx * (-0.18 - lift * 0.08 + startlePop * 0.22 - panic * 0.12);
    }
    anim.tailGrp.rotation.x = -0.15 + lift * 0.35 + panic * 0.32;
  } else if (anim.kind === 'duck') {
    const sw = Math.sin(cyc);
    const cw = Math.cos(cyc);
    // 惊恐鸭子：连滚带爬小碎步狂奔 + 扑棱起跳 + 剧烈左右晃身
    const hopY = Math.abs(cw) * (0.06 + panic * 0.24) + startlePop * 0.66;
    a.body.position.set(0, hopY, 0);
    a.body.rotation.set(
      0.04 + cw * (0.05 + panic * 0.12) - panic * 0.22 - startlePop * 0.26,
      sw * (0.08 + panic * 0.16) + shiver,
      sw * (0.16 + panic * 0.24) + dodgeTilt * 0.40
    );
    // 脖子前伸抬头乱转看车，惊慌时狂张嘴嘎嘎尖叫
    anim.headGrp.position.y = 1.28 + panic * 0.12 + startlePop * 0.14;
    anim.headGrp.position.z = 0.52 + Math.sin(cyc * 2) * (0.045 + panic * 0.05) + panic * 0.08;
    anim.headGrp.rotation.set(
      -0.04 + Math.sin(cyc * 2) * 0.10 - panic * 0.24 - startlePop * 0.25,
      lookYaw * (0.5 + panic * 0.5) + Math.sin(time * 18 + ph) * 0.18 * panic,
      -sw * 0.14 * panic
    );
    if (anim.lowerBill) {
      const quack = panic > 0.25 || startle > 0
        ? (0.18 + Math.abs(Math.sin(time * 22 + ph)) * 0.42) * Math.max(panic, startlePop)
        : 0;
      anim.lowerBill.rotation.x = Math.PI / 2 + quack;
    }
    // 左右鸭蹼疯狂倒腾成风火轮
    const footAmp = 0.58 + panic * 0.62 + startlePop * 0.45;
    anim.feet[0].rotation.x = sw * footAmp;
    anim.feet[1].rotation.x = -sw * footAmp;
    // 翅膀彻底炸开狂扇求生！
    const flapSpeed = panic > 0.25 ? time * 28 + ph : time * 5.2 + ph * 1.3;
    const flap = Math.abs(Math.sin(flapSpeed)) * (0.42 + panic * 1.05 + startlePop * 0.55) + panic * 0.22;
    anim.wings[0].rotation.z = -0.10 - flap;
    anim.wings[1].rotation.z = 0.10 + flap;
    anim.wings[0].rotation.x = panic * 0.28 * Math.cos(flapSpeed);
    anim.wings[1].rotation.x = panic * 0.28 * Math.cos(flapSpeed);
    anim.tailGrp.rotation.y = sw * (0.28 + panic * 0.45);
  } else {
    // 狗子：受惊瞬间炸起跳空，接着四蹄刨地疯狂疾驰、夹尾巴、拼命回头看车、耳朵压平、舌头狂甩
    const sg = Math.sin(cyc);
    const cg = Math.cos(cyc);
    const boundY = Math.abs(sg) * (0.12 + panic * 0.22) + startlePop * 0.64;
    a.body.position.set(0, boundY, 0);
    a.body.rotation.set(
      cg * (0.11 + panic * 0.18) - startlePop * 0.22,
      shiver,
      sg * (0.05 + panic * 0.10) + dodgeTilt * 0.52
    );
    const legAmp = 0.68 + panic * 0.58 + startlePop * 0.35;
    anim.frontLegs[0].rotation.x = sg * legAmp;
    anim.frontLegs[1].rotation.x = Math.sin(cyc + (0.65 - panic * 0.32)) * legAmp;
    anim.hindLegs[0].rotation.x = -Math.sin(cyc + 0.35) * (legAmp + 0.06);
    anim.hindLegs[1].rotation.x = -Math.sin(cyc + (1.0 - panic * 0.35)) * (legAmp + 0.06);

    // 惊慌时尾巴紧张压低乱甩
    anim.tailGrp.rotation.x = -panic * 0.85;
    anim.tailGrp.rotation.z = Math.sin(time * (14.5 + panic * 18) + ph) * (0.52 + panic * 0.22);

    anim.headGrp.rotation.set(
      -cg * 0.08 - startlePop * 0.22 + panic * 0.08,
      lookYaw * (0.55 + panic * 0.45),
      -dodgeTilt * 0.22
    );
    for (let i = 0; i < anim.ears.length; i++) {
      const sx = i === 0 ? -1 : 1;
      anim.ears[i].rotation.x = -panic * 0.62 + startlePop * 0.35;
      anim.ears[i].rotation.z = sx * (-0.18 + Math.sin(cyc) * 0.14 - panic * 0.28);
    }
    if (anim.tonguePivot) {
      anim.tonguePivot.rotation.x = Math.sin(time * (14 + panic * 16) + ph) * (0.18 + panic * 0.24);
      anim.tonguePivot.rotation.z = Math.sin(time * 22 + ph) * 0.35 * panic;
    }
  }
}
