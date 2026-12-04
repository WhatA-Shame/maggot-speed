import * as THREE from 'three';

export const _人头向量1 = new THREE.Vector3();
export const _人头向量2 = new THREE.Vector3();
export const _人头四元数 = new THREE.Quaternion();

export let 缓存大脑袋秀发纹理: THREE.CanvasTexture | null = null;
export function 获取大脑袋秀发纹理(): THREE.CanvasTexture {
  if (缓存大脑袋秀发纹理) return 缓存大脑袋秀发纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfcac6';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 5) {
    const shade = 178 + Math.floor(Math.sin(x * 0.22) * 34 + Math.cos(x * 0.53) * 20);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, 0, 3, 512);
  }
  const 发高光 = ctx.createLinearGradient(0, 50, 0, 260);
  发高光.addColorStop(0, 'rgba(255,255,255,0)');
  发高光.addColorStop(0.48, 'rgba(255,255,255,0.40)');
  发高光.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = 发高光;
  ctx.fillRect(0, 50, 512, 210);

  缓存大脑袋秀发纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋秀发纹理.wrapS = THREE.RepeatWrapping;
  缓存大脑袋秀发纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存大脑袋秀发纹理.repeat.set(3, 1);
  缓存大脑袋秀发纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋秀发纹理;
}

export let 缓存大脑袋眩晕眼纹理: THREE.CanvasTexture | null = null;
export function 获取大脑袋眩晕眼纹理(): THREE.CanvasTexture {
  if (缓存大脑袋眩晕眼纹理) return 缓存大脑袋眩晕眼纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#141418';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let t = 0; t < Math.PI * 6.4; t += 0.14) {
    const r = t * 5.6;
    const x = 128 + Math.cos(t) * r;
    const y = 128 + Math.sin(t) * r;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  缓存大脑袋眩晕眼纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋眩晕眼纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋眩晕眼纹理;
}

let 缓存男红晕纹理: THREE.CanvasTexture | null = null;
let 缓存女红晕纹理: THREE.CanvasTexture | null = null;
export function 获取柔软红晕纹理(带高光 = false): THREE.CanvasTexture {
  if (!带高光 && 缓存男红晕纹理) return 缓存男红晕纹理;
  if (带高光 && 缓存女红晕纹理) return 缓存女红晕纹理;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  grad.addColorStop(0.0, 'rgba(255, 110, 130, 0.95)');
  grad.addColorStop(0.38, 'rgba(255, 120, 140, 0.62)');
  grad.addColorStop(0.72, 'rgba(255, 140, 158, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 150, 168, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  if (带高光) {
    ctx.strokeStyle = 'rgba(255, 245, 248, 0.62)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    for (const [cx, cy] of [
      [48, 58],
      [74, 62],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 7);
      ctx.lineTo(cx + 7, cy - 7);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (带高光) 缓存女红晕纹理 = tex;
  else 缓存男红晕纹理 = tex;
  return tex;
}

export function 创建贴合虹膜罩几何(半径: number, 角半张: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 26, 14, 0, Math.PI * 2, 0, 角半张);
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const maxR = 半径 * Math.sin(角半张);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, 0.5 + x / (2 * maxR), 0.5 + y / (2 * maxR));
  }
  uv.needsUpdate = true;
  return geo;
}

// 带有上眼睑阴影与边缘自然立体暗角的眼白球体
export function 创建立体眼白几何(半径: number, sx: number, sy: number, sz: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 26, 20);
  geo.scale(sx, sy, sz);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const ry = Math.max(1e-4, 半径 * sy);
  const rx = Math.max(1e-4, 半径 * sx);
  const rz = Math.max(1e-4, 半径 * sz);
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / ry;
    const nx = pos.getX(i) / rx;
    const nz = pos.getZ(i) / rz;
    const 顶阴影 = Math.max(0, (ny - 0.16) / 0.84);
    const 边阴影 = Math.max(0, 1 - Math.max(0, nz));
    const 侧暗 = Math.min(1, Math.abs(nx) * 0.55 + 边阴影 * 0.45);
    const shade = Math.max(0.68, 1.0 - 顶阴影 * 0.24 - 侧暗 * 0.16);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * (1.0 - 顶阴影 * 0.03);
    colors[i * 3 + 2] = Math.min(1, shade * (1.0 + 顶阴影 * 0.04));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function 创建弧形眼皮几何(半径: number, 是下眼皮: boolean): THREE.BufferGeometry {
  // 只保留正前脸(phi 0.14PI..0.86PI)的弧形眼睑片，绝不从太阳穴或脸颊外侧穿出头壳
  const geo = new THREE.SphereGeometry(半径, 22, 12, Math.PI * 0.14, Math.PI * 0.72, 0, Math.PI * 0.44);
  if (是下眼皮) {
    geo.rotateZ(Math.PI);
  }
  return geo;
}

// 通用渐变弯管曲线几何（法线严格朝外，两端平滑封口，零积木感、零开口缝）
export function 创建渐变弯管曲线几何(
  点列: THREE.Vector3[],
  半径或表: number | number[],
  长段 = 18,
  环段 = 10,
  闭合端 = true
): THREE.BufferGeometry {
  const 曲线 = new THREE.CatmullRomCurve3(点列);
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 取半径 = (t: number) => {
    if (typeof 半径或表 === 'number') return 半径或表;
    const f = t * (半径或表.length - 1);
    const i0 = Math.min(半径或表.length - 1, Math.floor(f));
    const i1 = Math.min(半径或表.length - 1, i0 + 1);
    return 半径或表[i0] + (半径或表[i1] - 半径或表[i0]) * (f - i0);
  };

  const frames = 曲线.computeFrenetFrames(长段, false);

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const pt = 曲线.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.0001, 取半径(t));

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      位置.push(
        pt.x + N.x * ca + B.x * sa,
        pt.y + N.y * ca + B.y * sa,
        pt.z + N.z * ca + B.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      // 经 Bishop/Frenet 框 (N, B, T=N×B) 验证：(a, a+1, b) 朝管外
      索引.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  if (闭合端) {
    const startPt = 曲线.getPointAt(0);
    const startIdx = 位置.length / 3;
    位置.push(startPt.x, startPt.y, startPt.z);
    uv.push(0.5, 0);
    for (let j = 0; j < 环段; j++) {
      索引.push(startIdx, j + 1, j);
    }

    const endPt = 曲线.getPointAt(1);
    const endIdx = 位置.length / 3;
    const baseEnd = 长段 * (环段 + 1);
    位置.push(endPt.x, endPt.y, endPt.z);
    uv.push(0.5, 1);
    for (let j = 0; j < 环段; j++) {
      索引.push(endIdx, baseEnd + j, baseEnd + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 只沿眼球前脸边缘分布的渐变弧形上睫毛线（绝不像全圆 Torus 那样横向插进太阳穴与鼻梁）
export function 创建前缘睫毛弧几何(
  半径: number,
  ex: number,
  ey: number,
  ez: number,
  sx: number,
  是女孩: boolean,
  粗度: number
): THREE.BufferGeometry {
  const 角度 = Math.PI * 0.452;
  const Rrim = Math.sin(角度) * 半径;
  const Yrim = Math.cos(角度) * 半径;
  const 点数 = 是女孩 ? 13 : 11;
  const 点列: THREE.Vector3[] = [];
  const 半径表: number[] = [];

  for (let i = 0; i < 点数; i++) {
    const u = i / (点数 - 1); // 0 = 内眼角, 1 = 外眼角(带俏皮上翘眼尾)
    // phi = PI*0.5 为正前中心(+Z), sx=+1(左眼)时内眼角偏-X(phi约PI*0.86), 外眼角偏+X(phi约PI*0.14)
    const 内角 = sx > 0 ? Math.PI * 0.88 : Math.PI * 0.12;
    const 外角 = sx > 0 ? Math.PI * 0.08 : Math.PI * 0.92;
    const phi = 内角 + (外角 - 内角) * Math.min(1, u * 1.02);
    let x = Math.cos(phi) * Rrim * ex;
    let y = (Yrim + Math.sin(u * Math.PI) * 0.010 * 半径) * ey;
    let z = Math.sin(phi) * Rrim * ez + 0.004 * 半径;

    if (是女孩 && u > 0.78) {
      const wing = (u - 0.78) / 0.22;
      x += sx * wing * 0.19 * 半径;
      y += wing * wing * 0.15 * 半径;
      z -= wing * 0.05 * 半径;
    } else if (!是女孩 && u > 0.85) {
      const wing = (u - 0.85) / 0.15;
      x += sx * wing * 0.07 * 半径;
      y += wing * 0.03 * 半径;
    }

    点列.push(new THREE.Vector3(x, y, z));
    const 粗变化 = Math.sin(Math.pow(u, 0.88) * Math.PI);
    const 尾加粗 = 是女孩 && u > 0.65 && u < 0.92 ? 0.35 : 0;
    半径表.push(Math.max(粗度 * 0.16, 粗度 * (0.30 + 0.85 * 粗变化 + 尾加粗)));
  }

  return 创建渐变弯管曲线几何(点列, 半径表, 22, 8, true);
}

// 紧贴眼眶上缘与外角的柔顺描边框（让睁大眼时也有清晰立体的上下眼睑边界）
export function 创建固定眼眶影线几何(
  半径: number,
  ex: number,
  ey: number,
  ez: number,
  sx: number,
  是女孩: boolean,
  粗度: number
): THREE.BufferGeometry {
  const 点列: THREE.Vector3[] = [];
  const 半径表: number[] = [];
  const N = 11;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const s = -1 + u * 2; // -1..1
    const ang = s * (是女孩 ? 1.18 : 1.05);
    let x = sx * Math.sin(ang) * 半径 * ex * 0.96;
    let y = (0.34 + 0.36 * Math.cos(ang * 0.88)) * 半径 * ey;
    let z = Math.cos(ang * 0.72) * 半径 * ez * 0.94;
    if (u > 0.80) {
      const w = (u - 0.80) / 0.20;
      x += sx * w * (是女孩 ? 0.16 : 0.06) * 半径;
      y += w * (是女孩 ? 0.12 : 0.03) * 半径;
    }
    点列.push(new THREE.Vector3(x, y, z));
    半径表.push(Math.max(粗度 * 0.15, 粗度 * (0.28 + 0.82 * Math.sin(u * Math.PI))));
  }
  return 创建渐变弯管曲线几何(点列, 半径表, 20, 8, true);
}

// 俏皮眨眼弯月笑眼弧（严格贴浮于闭眼眼皮正前方表面，绝不埋进眼皮也不外插太阳穴）
export function 创建弯月笑眼线几何(半径: number, sx: number, 粗度: number): THREE.BufferGeometry {
  const 点列: THREE.Vector3[] = [];
  const 半径表: number[] = [];
  const N = 13;
  const rArc = 半径 * 1.076;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1); // 0=内眼角, 1=外翘睫尾
    const s = -0.82 + u * 1.78;
    let x = sx * s * 0.68;
    const 拱 = Math.max(-0.15, 1 - s * s * 1.15);
    let y = 0.02 + 拱 * 0.24;
    if (u > 0.78) {
      const w = (u - 0.78) / 0.22;
      y += w * w * 0.18;
    }
    const zBase = Math.sqrt(Math.max(0.18, 1 - x * x * 0.88 - y * y * 0.72));
    const len = Math.hypot(x, y, zBase) || 1;
    点列.push(new THREE.Vector3((x / len) * rArc, (y / len) * rArc, (zBase / len) * rArc));
    const 粗度系数 = 0.24 + 0.92 * Math.sin(Math.pow(u, 0.85) * Math.PI);
    半径表.push(Math.max(粗度 * 0.18, 粗度 * 粗度系数));
  }
  return 创建渐变弯管曲线几何(点列, 半径表, 22, 8, true);
}

// 立体雕塑解剖级嘴唇几何（顺滑外凸前脸弓线，告别口窝反向凹陷；柔和唇峰+上扬甜美嘴角）
export function 创建雕塑渐变唇几何(
  半宽: number,
  中厚: number,
  是上唇: boolean,
  嘴心Y: number,
  嘴心Z: number,
  k: number,
  求平滑表面点: (x: number, y: number, k: number) => [number, number, number],
  唇峰挑 = 1.0,
  嘴角扬 = 0.0
): THREE.BufferGeometry {
  const 点列: THREE.Vector3[] = [];
  const 半径表: number[] = [];
  const N = 17;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const s = u * 2 - 1; // -1..1
    const x = s * 半宽;
    const abss = Math.abs(s);
    const 笑弧 = Math.pow(abss, 1.8) * 嘴角扬 * k;
    const dy = 是上唇
      ? (0.0055 * 唇峰挑 * Math.exp(-Math.pow((abss - 0.26) / 0.19, 2)) -
          0.0038 * 唇峰挑 * Math.exp(-Math.pow(s / 0.13, 2)) +
          (1 - 0.95 * s * s) * 0.0045) *
          k +
        笑弧
      : -(1 - 1.05 * s * s) * (0.0105 * k) + 笑弧 * 0.85;
    const p = 求平滑表面点(x, 嘴心Y + dy, k);
    const 端退 = Math.pow(abss, 2.4) * 0.012 * k;
    const 前鼓 = Math.cos(s * Math.PI * 0.5) * (是上唇 ? 0.006 : 0.007) * k;
    点列.push(new THREE.Vector3(x, dy, p[2] - 嘴心Z - 0.001 * k + 前鼓 - 端退));

    const 端收 = Math.pow(Math.max(0, 1 - Math.pow(abss, 2.0)), 0.78);
    const 唇肉 = 是上唇
      ? 0.56 + 0.44 * Math.exp(-Math.pow((abss - 0.20) / 0.30, 2))
      : 0.46 + 0.62 * Math.exp(-Math.pow(s / 0.40, 2));
    半径表.push(Math.max(中厚 * 0.10, 中厚 * 端收 * 唇肉));
  }
  const geo = 创建渐变弯管曲线几何(点列, 半径表, 26, 10, true);
  // 仅微压贴脸侧的Z厚度偏移而不缩放整条嘴角Z基准
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const p = 求平滑表面点(px, 嘴心Y, k);
    const centerZ = p[2] - 嘴心Z - 0.001 * k;
    pos.setZ(i, centerZ + (pos.getZ(i) - centerZ) * 0.68);
  }
  geo.computeVertexNormals();
  return geo;
}

// 弧形薄齿牙排（弧面贴合口腔内壁，有上下咬合弧线而非一根白香肠管）
export function 创建弧形扁牙排几何(
  半宽: number,
  高: number,
  嘴心Y: number,
  嘴心Z: number,
  k: number,
  求平滑表面点: (x: number, y: number, k: number) => [number, number, number]
): THREE.BufferGeometry {
  const NU = 14;
  const NV = 6;
  const pos: number[] = [];
  const idx: number[] = [];
  const 门牙弧 = (s: number) => 1 - 0.16 * s * s;

  for (let j = 0; j <= NV; j++) {
    const v = j / NV; // 0=牙龈内缘, 1=牙尖外缘
    const y = (v - 0.5) * 高;
    const z厚 = Math.sin(v * Math.PI) * 0.012 * k;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const s = u * 2 - 1;
      const x = s * 半宽 * (0.94 + 0.06 * Math.sin(v * Math.PI));
      const p = 求平滑表面点(x, 嘴心Y, k);
      const z = p[2] - 嘴心Z - 0.016 * k + z厚 * 门牙弧(s);
      pos.push(x, y, z);
    }
  }
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      const b = a + NU + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 柔和娇俏嘟嘴小唇花蕾（告别僵硬救生圈红轮胎）
export function 创建雕塑嘟嘴垫几何(半径: number, 管厚: number): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(半径, 管厚, 12, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(y, x);
    const 上翘 = y > 0 ? Math.exp(-Math.pow((Math.abs(x) / 半径 - 0.34) / 0.32, 2)) * 0.14 : 0;
    y *= 0.94 + 上翘 - (y > 0 && Math.abs(x) < 0.22 * 半径 ? 0.10 : 0);
    x *= 1.04;
    z = z * 0.72 + Math.cos(ang * 2) * 管厚 * 0.12 - Math.abs(x) * 0.18;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 立体精致人耳（平滑耳轮弧 + 嵌耳耳甲壳 + 耳垂 + 耳屏过渡，绝非 Torus 甜甜圈）
export function 创建雕塑耳朵组(
  比例: number,
  sx: number,
  肤材: THREE.Material,
  耳窝材: THREE.Material
): THREE.Group {
  const 耳枢 = new THREE.Group();

  // 1. 嵌进耳甲窝的饱满耳壳底面
  const 耳底 = new THREE.Mesh(new THREE.SphereGeometry(0.118 * 比例, 14, 12), 肤材);
  耳底.scale.set(0.36, 1.24, 0.84);
  耳底.position.set(-sx * 0.015 * 比例, 0, -0.01 * 比例);
  耳底.castShadow = true;
  耳枢.add(耳底);

  // 2. 略深的软嫩耳甲腔
  const 耳腔 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * 比例, 12, 10), 耳窝材);
  耳腔.scale.set(0.28, 0.94, 0.64);
  耳腔.position.set(sx * 0.008 * 比例, -0.005 * 比例, 0.004 * 比例);
  耳枢.add(耳腔);

  // 3. 沿耳廓C字外缘走线的渐变耳轮（上细后卷下润成耳垂）
  const 轮点: THREE.Vector3[] = [
    new THREE.Vector3(-sx * 0.015 * 比例, 0.042 * 比例, 0.068 * 比例),
    new THREE.Vector3(sx * 0.016 * 比例, 0.128 * 比例, 0.025 * 比例),
    new THREE.Vector3(sx * 0.032 * 比例, 0.115 * 比例, -0.055 * 比例),
    new THREE.Vector3(sx * 0.030 * 比例, 0.015 * 比例, -0.092 * 比例),
    new THREE.Vector3(sx * 0.018 * 比例, -0.105 * 比例, -0.052 * 比例),
    new THREE.Vector3(sx * 0.004 * 比例, -0.145 * 比例, 0.012 * 比例),
    new THREE.Vector3(-sx * 0.015 * 比例, -0.105 * 比例, 0.056 * 比例),
  ];
  const 轮径 = [0.020, 0.028, 0.032, 0.030, 0.034, 0.044, 0.024].map((v) => v * 比例);
  const 外耳轮 = new THREE.Mesh(创建渐变弯管曲线几何(轮点, 轮径, 20, 9, true), 肤材);
  外耳轮.castShadow = true;
  耳枢.add(外耳轮);

  // 4. 耳屏软珠衔接颊侧
  const 耳屏 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * 比例, 10, 8), 肤材);
  耳屏.scale.set(0.68, 1.15, 0.85);
  耳屏.position.set(sx * 0.010 * 比例, -0.022 * 比例, 0.052 * 比例);
  耳枢.add(耳屏);

  return 耳枢;
}

// 圆润光滑水滴几何（严格从底到顶排布轮廓点，法线朝外）
export function 创建光滑水滴几何(半径: number, 高度: number): THREE.BufferGeometry {
  const 轮廓: THREE.Vector2[] = [];
  const seg = 16;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; // 0=圆底, 1=水滴尖顶
    const y = (t - 0.35) * 高度;
    const r = Math.sin(Math.pow(t, 0.65) * Math.PI) * 半径 * (1 - 0.38 * t);
    轮廓.push(new THREE.Vector2(i === 0 || i === seg ? 0 : Math.max(0.0005 * 半径, r), y));
  }
  const geo = new THREE.LatheGeometry(轮廓, 16);
  geo.computeVertexNormals();
  return geo;
}

// 立体十字青筋（平滑圆头弯管替代硬方块）
export function 创建平滑青筋组(比例: number, 材: THREE.Material): THREE.Group {
  const 筋组 = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const baseA = i * Math.PI * 0.5 + 0.38;
    const p0 = new THREE.Vector3(Math.cos(baseA) * 0.014 * 比例, Math.sin(baseA) * 0.014 * 比例, 0);
    const p1 = new THREE.Vector3(Math.cos(baseA + 0.18) * 0.044 * 比例, Math.sin(baseA + 0.18) * 0.044 * 比例, 0.005 * 比例);
    const p2 = new THREE.Vector3(Math.cos(baseA - 0.10) * 0.074 * 比例, Math.sin(baseA - 0.10) * 0.074 * 比例, -0.004 * 比例);
    const 枝 = new THREE.Mesh(
      创建渐变弯管曲线几何([p0, p1, p2], [0.008 * 比例, 0.013 * 比例, 0.005 * 比例], 8, 7, true),
      材
    );
    筋组.add(枝);
  }
  return 筋组;
}

// 严格贴合面颊曲面的细分红晕贴片（边缘零浮起、中心零陷脸）
export function 创建贴脸曲面红晕片几何(
  半宽: number,
  半高: number,
  中心X: number,
  中心Y: number,
  k: number,
  求表面点: (x: number, y: number, k: number) => [number, number, number]
): THREE.BufferGeometry {
  const NX = 8;
  const NY = 6;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= NY; j++) {
    const v = j / NY;
    const dy = (v * 2 - 1) * 半高;
    for (let i = 0; i <= NX; i++) {
      const u = i / NX;
      const dx = (u * 2 - 1) * 半宽;
      const p = 求表面点(中心X + dx, 中心Y + dy, k);
      const len = Math.hypot(p[0], p[1], p[2]) || 1;
      const lift = 0.005 * k;
      pos.push(p[0] + (p[0] / len) * lift, p[1] + (p[1] / len) * lift, p[2] + (p[2] / len) * lift);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      const b = a + NX + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export interface 大脑袋残影单元 {
  mesh: THREE.Group;
  头材: THREE.MeshBasicMaterial;
  发材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  总缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

export interface 表情目标态 {
  眉高: number;
  眉倾: number;
  眉前探: number;
  上睑闭: number;
  下睑抬: number;
  眼皮倾: number;
  瞳缩: number;
  瞳看X: number;
  瞳看Y: number;
  斗鸡: number;
  下巴张: number;
  下巴歪Z: number;
  嘴撅: number;
  嘴笑宽: number;
  腮鼓: number;
  红晕度: number;
  鼻孔张: number;
  鼻红度: number;
  舌伸: number;
  舌甩: number;
  舌歪: number;
  青筋显: number;
  汗滴显: number;
  眩晕显: number;
  头看偏Y: number;
  头仰X: number;
  头歪Z: number;
  左眨闭: number;
  右眨闭: number;
}

export function 皮肤hex或值(值: string): string {
  return typeof 值 === 'string' && 值.startsWith('#') ? 值 : '#f4c39c';
}
