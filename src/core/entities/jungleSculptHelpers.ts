import * as THREE from 'three';

export function 创建伪随机(种子: number): () => number {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function 设画布纹理(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  repeatS = 1,
  repeatT = 1
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatS, repeatT);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function 居中挤出(
  形状: THREE.Shape,
  深度: number,
  斜角厚 = 0.012,
  斜角宽 = 0.010,
  斜角段 = 3,
  曲线段 = 14
): THREE.BufferGeometry {
  const 启用斜角 = 斜角厚 > 0.0005 && 斜角宽 > 0.0005 && 斜角段 > 0;
  const geo = new THREE.ExtrudeGeometry(形状, {
    depth: Math.max(0.002, 深度),
    bevelEnabled: 启用斜角,
    bevelThickness: 启用斜角 ? 斜角厚 : 0,
    bevelSize: 启用斜角 ? 斜角宽 : 0,
    bevelSegments: 启用斜角 ? 斜角段 : 1,
    curveSegments: 曲线段,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function 创建圆角方体几何(
  宽: number,
  高: number,
  深: number,
  圆角 = 0.04,
  曲线段 = 5,
  斜角段 = 3
): THREE.BufferGeometry {
  const 最大角 = Math.min(宽, 高, 深) * 0.42;
  const r = Math.max(0.002, Math.min(圆角, 最大角));
  const 斜 = Math.min(r * 0.48, 深 * 0.28);
  const w = Math.max(0.004, 宽 - 斜 * 2);
  const h = Math.max(0.004, 高 - 斜 * 2);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.max(0.001, Math.min(r * 0.65, hw * 0.85, hh * 0.85));

  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const 内深 = Math.max(0.002, 深 - 斜 * 2);
  return 居中挤出(s, 内深, 斜, 斜, 斜角段, 曲线段);
}

export function 创建放样截面几何(
  环列: THREE.Vector3[][],
  封底 = true,
  封顶 = true
): THREE.BufferGeometry {
  const 环数 = 环列.length;
  const 边数 = 环列[0].length;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < 环数; i++) {
    const v = 环数 > 1 ? i / (环数 - 1) : 0;
    for (let j = 0; j <= 边数; j++) {
      const p = 环列[i][j % 边数];
      pos.push(p.x, p.y, p.z);
      uvs.push(j / 边数, v);
    }
  }

  for (let i = 0; i < 环数 - 1; i++) {
    for (let j = 0; j < 边数; j++) {
      const a = i * (边数 + 1) + j;
      const b = a + 1;
      const c = a + (边数 + 1);
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  if (封底 && 环数 > 0) {
    const 环 = 环列[0];
    const 心 = new THREE.Vector3();
    for (const p of 环) 心.add(p);
    心.divideScalar(边数);
    const ci = pos.length / 3;
    pos.push(心.x, 心.y, 心.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < 边数; j++) {
      idx.push(ci, j + 1, j);
    }
  }

  if (封顶 && 环数 > 0) {
    const 末 = 环数 - 1;
    const 环 = 环列[末];
    const 心 = new THREE.Vector3();
    for (const p of 环) 心.add(p);
    心.divideScalar(边数);
    const ci = pos.length / 3;
    pos.push(心.x, 心.y, 心.z);
    uvs.push(0.5, 1);
    const base = 末 * (边数 + 1);
    for (let j = 0; j < 边数; j++) {
      idx.push(ci, base + j, base + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function 创建弯管几何(
  点列: THREE.Vector3[],
  起半: number,
  终半: number,
  管段 = 18,
  径段 = 10,
  半径轮廓?: (u: number, ang: number) => number,
  封底 = true,
  封顶 = true
): THREE.BufferGeometry {
  const 曲线 = new THREE.CatmullRomCurve3(点列);
  const frames = 曲线.computeFrenetFrames(管段, false);
  const 环列: THREE.Vector3[][] = [];

  for (let i = 0; i <= 管段; i++) {
    const u = i / 管段;
    const 心 = 曲线.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = 起半 + (终半 - 起半) * u;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 径段; j++) {
      const ang = (j / 径段) * Math.PI * 2;
      const r = Math.max(0.0008, baseR * (半径轮廓 ? 半径轮廓(u, ang) : 1));
      const c = Math.cos(ang) * r;
      const s = Math.sin(ang) * r;
      环.push(
        new THREE.Vector3(
          心.x + N.x * c + B.x * s,
          心.y + N.y * c + B.y * s,
          心.z + N.z * c + B.z * s
        )
      );
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, 封底, 封顶);
}

/**
 * 扇贝半壳双层几何：带真实放射状起伏肋骨与波浪贝缘
 * 铰链后端位于 z = 0，扇形向前延伸至 z = +深，拱高向上 (+Y)
 */
export function 创建波浪扇贝半壳(
  宽: number,
  深: number,
  拱高: number,
  肋数 = 11,
  径段 = 16,
  环段 = 30,
  壳厚 = 0.032
): { 外壳: THREE.BufferGeometry; 内壳: THREE.BufferGeometry } {
  const 构造面 = (侧偏移: number, 反转法线: boolean): THREE.BufferGeometry => {
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    for (let r = 0; r <= 径段; r++) {
      const vr = r / 径段; // 0=铰链根, 1=前扇缘
      const 扩宽 = 0.24 + 0.76 * Math.pow(vr, 0.72);
      const 扇张 = Math.PI * (0.44 + 0.42 * vr);
      for (let a = 0; a <= 环段; a++) {
        const ua = a / 环段;
        const theta = (ua - 0.5) * 扇张;
        // 波浪缘切口 + 放射肋槽
        const 肋波 = Math.cos((ua - 0.5) * 肋数 * Math.PI * 2);
        const 径包络 = Math.sin(Math.min(1, vr * 1.05) * Math.PI * 0.5);
        const 缘浪 = 1 + 0.045 * Math.pow(vr, 1.4) * 肋波;
        const x = Math.sin(theta) * (宽 * 0.5) * 扩宽 * 缘浪;
        const z = Math.cos(theta) * 深 * vr * 缘浪;
        const 圆顶拱 = Math.sin(vr * Math.PI) * Math.cos(theta * 0.85) * 拱高;
        const 肋凸 = 肋波 * (0.022 * 宽) * 径包络 * (0.4 + 0.6 * vr);
        const y = 圆顶拱 + 肋凸 * (侧偏移 >= 0 ? 1.0 : 0.65) + 侧偏移 * (0.55 + 0.45 * vr);
        pos.push(x, y, z);
        uvs.push(ua, vr);
      }
    }

    const 步 = 环段 + 1;
    for (let r = 0; r < 径段; r++) {
      for (let a = 0; a < 环段; a++) {
        const p0 = r * 步 + a;
        const p1 = p0 + 1;
        const p2 = p0 + 步;
        const p3 = p2 + 1;
        if (!反转法线) {
          idx.push(p0, p2, p1, p1, p2, p3);
        } else {
          idx.push(p0, p1, p2, p1, p3, p2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  return {
    外壳: 构造面(壳厚 * 0.5, false),
    内壳: 构造面(-壳厚 * 0.5, true),
  };
}

/**
 * 苍蝇拱弧双曲面翼翅：从铰链 (0,0,0) 沿 +Z 向后斜展，带弦向拱弧与前缘加厚筋骨
 */
export function 创建弧面蝇翅几何(长: number, 宽: number, 拱高 = 0.055): THREE.BufferGeometry {
  const u段 = 14;
  const v段 = 8;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= u段; i++) {
    const u = i / u段; // 0=翅根 -> 1=翅梢
    const 翼弦 = 宽 * Math.pow(Math.sin(Math.pow(u, 0.58) * Math.PI * 0.94), 0.72) + 0.015 * 宽;
    const zPos = u * 长;
    const 纵拱 = Math.sin(u * Math.PI) * 拱高;
    for (let j = 0; j <= v段; j++) {
      const v = j / v段; // 0=前缘 -> 1=后缘
      const xPos = (v - 0.34) * 翼弦;
      const 弦拱 = Math.sin(v * Math.PI) * 拱高 * 0.72 * Math.sin(u * Math.PI);
      const 下折 = -Math.pow(Math.max(0, v - 0.55), 1.5) * 拱高 * 0.8;
      pos.push(xPos, 纵拱 + 弦拱 + 下折, zPos);
      uvs.push(u, v);
    }
  }

  const 步 = v段 + 1;
  for (let i = 0; i < u段; i++) {
    for (let j = 0; j < v段; j++) {
      const a = i * 步 + j;
      const b = a + 1;
      const c = a + 步;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 雪花六瓣浮雕冰晶冠：6条带斜枝菱形轮廓
 */
export function 创建六角冰晶几何(半径: number, 厚: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const 臂数 = 6;
  for (let i = 0; i < 臂数; i++) {
    const a0 = (i / 臂数) * Math.PI * 2;
    const aL = a0 - Math.PI / 臂数;
    const aR = a0 + Math.PI / 臂数;
    const 根r = 半径 * 0.28;
    const 叉r = 半径 * 0.60;
    const 尖r = 半径;
    const 宽角 = 0.14;
    const pts: [number, number][] = [
      [Math.cos(aL) * 根r, Math.sin(aL) * 根r],
      [Math.cos(a0 - 宽角) * 叉r, Math.sin(a0 - 宽角) * 叉r],
      [Math.cos(a0 - 宽角 * 2.1) * (叉r + 半径 * 0.14), Math.sin(a0 - 宽角 * 2.1) * (叉r + 半径 * 0.14)],
      [Math.cos(a0 - 宽角 * 0.85) * (叉r + 半径 * 0.16), Math.sin(a0 - 宽角 * 0.85) * (叉r + 半径 * 0.16)],
      [Math.cos(a0) * 尖r, Math.sin(a0) * 尖r],
      [Math.cos(a0 + 宽角 * 0.85) * (叉r + 半径 * 0.16), Math.sin(a0 + 宽角 * 0.85) * (叉r + 半径 * 0.16)],
      [Math.cos(a0 + 宽角 * 2.1) * (叉r + 半径 * 0.14), Math.sin(a0 + 宽角 * 2.1) * (叉r + 半径 * 0.14)],
      [Math.cos(a0 + 宽角) * 叉r, Math.sin(a0 + 宽角) * 叉r],
      [Math.cos(aR) * 根r, Math.sin(aR) * 根r],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    for (let p = 1; p < pts.length; p++) shape.lineTo(pts[p][0], pts[p][1]);
  }
  shape.closePath();
  return 居中挤出(shape, 厚, 厚 * 0.25, 半径 * 0.03, 2, 8);
}

/**
 * 方孔古钱币浮雕环：真中空方孔圆饼
 */
export function 创建方孔古钱几何(外半: number, 方孔半: number, 厚: number): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  outer.absarc(0, 0, 外半, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.moveTo(-方孔半, -方孔半);
  hole.lineTo(-方孔半, 方孔半);
  hole.lineTo(方孔半, 方孔半);
  hole.lineTo(方孔半, -方孔半);
  hole.closePath();
  outer.holes.push(hole);
  return 居中挤出(outer, 厚, 厚 * 0.28, 外半 * 0.04, 2, 24);
}

export function 平滑阻尼(当前: number, 目标: number, 速率: number, dt: number): number {
  return 当前 + (目标 - 当前) * (1 - Math.exp(-速率 * dt));
}

export function 归一化角(角: number): number {
  const twoPi = Math.PI * 2;
  let r = 角 % twoPi;
  if (r > Math.PI) r -= twoPi;
  if (r < -Math.PI) r += twoPi;
  return r;
}

export class 平滑相位积分器 {
  相位 = 0;
  当前频: number;

  constructor(初始频 = 4) {
    this.当前频 = 初始频;
  }

  步进(目标频: number, 平滑速率: number, dt: number): number {
    this.当前频 = 平滑阻尼(this.当前频, 目标频, 平滑速率, dt);
    this.相位 += dt * this.当前频;
    return this.相位;
  }

  重置(初始频 = 4) {
    this.相位 = 0;
    this.当前频 = 初始频;
  }
}

export class 平滑体积缩放 {
  x = 1;
  y = 1;
  z = 1;

  重置() {
    this.x = 1;
    this.y = 1;
    this.z = 1;
  }

  步进应用(
    对象: THREE.Object3D,
    目标X: number,
    目标Y: number,
    目标Z: number,
    速率: number,
    dt: number
  ) {
    this.x = 平滑阻尼(this.x, 目标X, 速率, dt);
    this.y = 平滑阻尼(this.y, 目标Y, 速率, dt);
    this.z = 平滑阻尼(this.z, 目标Z, 速率, dt);
    对象.scale.set(this.x, this.y, this.z);
  }
}
