import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  _人头向量1,
  _人头向量2,
  _人头四元数,
  获取大脑袋秀发纹理,
  获取大脑袋眩晕眼纹理,
  获取柔软红晕纹理,
  创建贴合虹膜罩几何,
  创建立体眼白几何,
  创建弧形眼皮几何,
  创建渐变弯管曲线几何,
  创建前缘睫毛弧几何,
  创建固定眼眶影线几何,
  创建弯月笑眼线几何,
  创建雕塑渐变唇几何,
  创建弧形扁牙排几何,
  创建雕塑嘟嘴垫几何,
  创建雕塑耳朵组,
  创建光滑水滴几何,
  创建平滑青筋组,
  创建贴脸曲面红晕片几何,
  大脑袋残影单元,
  表情目标态,
  皮肤hex或值,
} from './headShared.ts';

// ------------------------------------------
// 15. 漂浮女脑袋高精度实现 (娇俏小脸 + 双马尾蝴蝶结 + 羽翼翘睫毛 + 樱桃粉唇 + 飞吻爱心)
// ------------------------------------------
let 缓存女孩肤质纹理: THREE.CanvasTexture | null = null;
function 获取女孩肤质纹理(): THREE.CanvasTexture {
  if (缓存女孩肤质纹理) return 缓存女孩肤质纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // 近白通透肤底避免和 material.color 叠乘发暗，叠加柔嫩苹果肌与眼睑桃花晕
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.32, '#fffbfa');
  grad.addColorStop(0.68, '#fef2ef');
  grad.addColorStop(0.90, '#f3d8d2');
  grad.addColorStop(1.0, '#d6a298');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (const ex of [96, 160]) {
    const 粉眼影 = ctx.createRadialGradient(ex, 222, 4, ex, 222, 34);
    粉眼影.addColorStop(0, 'rgba(244, 130, 162, 0.24)');
    粉眼影.addColorStop(1, 'rgba(244, 130, 162, 0)');
    ctx.fillStyle = 粉眼影;
    ctx.fillRect(ex - 36, 186, 72, 72);

    const 苹果肌 = ctx.createRadialGradient(ex, 274, 4, ex, 274, 44);
    苹果肌.addColorStop(0, 'rgba(255, 138, 156, 0.30)');
    苹果肌.addColorStop(1, 'rgba(255, 138, 156, 0)');
    ctx.fillStyle = 苹果肌;
    ctx.fillRect(ex - 46, 228, 92, 92);
  }

  const 额亮 = ctx.createRadialGradient(128, 178, 6, 128, 178, 52);
  额亮.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
  额亮.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = 额亮;
  ctx.fillRect(74, 124, 108, 108);

  const 鼻桃 = ctx.createRadialGradient(128, 266, 2, 128, 266, 22);
  鼻桃.addColorStop(0, 'rgba(255, 145, 168, 0.20)');
  鼻桃.addColorStop(1, 'rgba(255, 145, 168, 0)');
  ctx.fillStyle = 鼻桃;
  ctx.fillRect(104, 242, 48, 48);

  const 颈底影 = ctx.createLinearGradient(0, 442, 0, 512);
  颈底影.addColorStop(0, 'rgba(130, 58, 48, 0)');
  颈底影.addColorStop(1, 'rgba(98, 42, 36, 0.36)');
  ctx.fillStyle = 颈底影;
  ctx.fillRect(0, 442, 512, 70);

  缓存女孩肤质纹理 = new THREE.CanvasTexture(canvas);
  缓存女孩肤质纹理.wrapS = THREE.RepeatWrapping;
  缓存女孩肤质纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存女孩肤质纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存女孩肤质纹理;
}

let 缓存女孩虹膜纹理: THREE.CanvasTexture | null = null;
function 获取女孩虹膜纹理(): THREE.CanvasTexture {
  if (缓存女孩虹膜纹理) return 缓存女孩虹膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b0b24';
  ctx.fillRect(0, 0, 256, 256);

  // 紫罗兰星云到樱花粉宝石瞳渐层 + 清晰深靛角膜外圈
  const irisGrad = ctx.createRadialGradient(128, 134, 20, 128, 128, 122);
  irisGrad.addColorStop(0.0, '#2a0f3b');
  irisGrad.addColorStop(0.34, '#6d28d9');
  irisGrad.addColorStop(0.58, '#db2777');
  irisGrad.addColorStop(0.80, '#831843');
  irisGrad.addColorStop(0.93, '#3b0724');
  irisGrad.addColorStop(1.0, '#1c0514');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 207, 232, 0.44)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rIn = 46 + (i % 3) * 6;
    const rOut = 108 + (i % 2) * 8;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * rIn, 128 + Math.sin(a) * rIn);
    ctx.lineTo(128 + Math.cos(a) * rOut, 128 + Math.sin(a) * rOut);
    ctx.stroke();
  }

  // 下缘浅樱花粉晶莹反光月牙
  const 下月牙 = ctx.createRadialGradient(128, 184, 8, 128, 184, 68);
  下月牙.addColorStop(0, 'rgba(253, 186, 210, 0.80)');
  下月牙.addColorStop(0.6, 'rgba(251, 146, 182, 0.36)');
  下月牙.addColorStop(1, 'rgba(251, 146, 182, 0)');
  ctx.fillStyle = 下月牙;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  // 顶部上眼睑自然遮影，让宝石大眼深邃有神不呆滞
  const 顶睑影 = ctx.createLinearGradient(0, 10, 0, 124);
  顶睑影.addColorStop(0.0, 'rgba(20, 8, 34, 0.64)');
  顶睑影.addColorStop(0.55, 'rgba(20, 8, 34, 0.25)');
  顶睑影.addColorStop(1.0, 'rgba(20, 8, 34, 0)');
  ctx.fillStyle = 顶睑影;
  ctx.fillRect(0, 0, 256, 130);

  ctx.fillStyle = '#0d0614';
  ctx.beginPath();
  ctx.arc(128, 128, 34, 0, Math.PI * 2);
  ctx.fill();

  缓存女孩虹膜纹理 = new THREE.CanvasTexture(canvas);
  缓存女孩虹膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存女孩虹膜纹理;
}

// 女孩头颅轮廓：甜美瓜子下颌 + 柔润饱满苹果肌 + 深嵌眼眶 + 一体化娇俏鼻梁 + 口腔内窝
function 求女孩头轮廓点(
  nx: number,
  ny: number,
  nz: number,
  k: number,
  出向量: [number, number, number],
  带口窝 = true
) {
  let sx = 0.75;
  const sy = 0.95;
  let sz = 0.84;

  if (ny < 0) {
    const low = Math.min(1, -ny);
    sx = 0.75 - 0.38 * Math.pow(low, 1.44);
    sz = 0.84 - 0.25 * Math.pow(low, 1.56);
    if (low > 0.74) {
      const neckT = (low - 0.74) / 0.26;
      sx = sx * (1 - neckT * 0.30);
      sz = sz * (1 - neckT * 0.26);
    }
  } else {
    sx += Math.sin(Math.min(1, ny / 0.78) * Math.PI) * 0.024;
  }

  const x = nx * sx;
  let y = ny * sy;
  let z = nz * sz;

  if (nz > 0.16) {
    const brow =
      Math.exp(-Math.pow((ny - 0.32) / 0.11, 2)) *
      Math.exp(-Math.pow((Math.abs(nx) - 0.26) / 0.25, 2)) *
      nz;
    z += brow * 0.024;

    // 明显内收的眼眶窝，让水灵大眼安稳嵌套其中
    const eyeL = Math.exp(-(Math.pow((nx - 0.34) / 0.20, 2) + Math.pow((ny - 0.12) / 0.17, 2))) * nz;
    const eyeR = Math.exp(-(Math.pow((nx + 0.34) / 0.20, 2) + Math.pow((ny - 0.12) / 0.17, 2))) * nz;
    z -= (eyeL + eyeR) * 0.072;

    // 纤秀鼻梁顺滑融入眉心
    const bridge =
      Math.exp(-Math.pow(nx / 0.09, 2)) *
      Math.exp(-Math.pow((ny - 0.04) / 0.14, 2)) *
      nz;
    z += bridge * 0.028;

    // 软萌饱满苹果肌
    const cheekL = Math.exp(-(Math.pow((nx - 0.38) / 0.23, 2) + Math.pow((ny + 0.06) / 0.16, 2))) * nz;
    const cheekR = Math.exp(-(Math.pow((nx + 0.38) / 0.23, 2) + Math.pow((ny + 0.06) / 0.16, 2))) * nz;
    z += (cheekL + cheekR) * 0.046;

    // 唇周微鼓软肉（保证嘴巴处于自然外凸弧面之上），内圈仅在大张嘴区域挖出暗口腔槽
    const lipRing = Math.exp(-(Math.pow(nx / 0.24, 2) + Math.pow((ny + 0.335) / 0.12, 2))) * nz;
    z += lipRing * 0.018;
    if (带口窝) {
      const mouthPit = Math.exp(-(Math.pow(nx / 0.13, 2) + Math.pow((ny + 0.345) / 0.068, 2))) * nz;
      z -= mouthPit * 0.036;
    }

    const chin = Math.exp(-(Math.pow(nx / 0.18, 2) + Math.pow((ny + 0.63) / 0.14, 2))) * Math.max(0, nz);
    z += chin * 0.044;
  }

  if (nz < -0.15) {
    const backOcc = Math.exp(-Math.pow((ny - 0.14) / 0.36, 2)) * (-nz);
    z -= backOcc * 0.042;
    if (ny < -0.45) {
      const nape = Math.min(1, (-ny - 0.45) / 0.45) * (-nz);
      z += nape * 0.13;
    }
  }

  if (y < -0.83) {
    y = -0.83 + (y + 0.83) * 0.46;
  }

  出向量[0] = x * k;
  出向量[1] = y * k;
  出向量[2] = z * k;
}

function 求女孩前脸表面点(目标X: number, 目标Y: number, k: number, 带口窝 = true): [number, number, number] {
  const tx = 目标X / k;
  const ty = 目标Y / k;
  let nx = Math.max(-0.92, Math.min(0.92, tx / 0.75));
  let ny = Math.max(-0.92, Math.min(0.92, ty / 0.95));
  const out: [number, number, number] = [0, 0, 0];
  for (let iter = 0; iter < 5; iter++) {
    const r2 = nx * nx + ny * ny;
    const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
    求女孩头轮廓点(nx, ny, nz, 1.0, out, 带口窝);
    nx = Math.max(-0.95, Math.min(0.95, nx + (tx - out[0]) * 1.15));
    ny = Math.max(-0.95, Math.min(0.95, ny + (ty - out[1]) * 0.95));
  }
  const r2 = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
  求女孩头轮廓点(nx, ny, nz, k, out, 带口窝);
  return out;
}

function 创建女孩头颅几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 64, 52);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    求女孩头轮廓点(pos.getX(i), pos.getY(i), pos.getZ(i), k, p, true);
    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建女孩发冠壳几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 52, 40);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    求女孩头轮廓点(nx, ny, nz, k, p);

    const 额发际线Y = 0.45 - 0.08 * Math.exp(-Math.pow(nx / 0.20, 2)) - 0.24 * Math.pow(Math.min(1, Math.abs(nx) / 0.72), 2);
    const 侧后发缘Y = nz > 0.08 ? 额发际线Y : nz > -0.20 ? -0.18 : -0.72;
    const 混合缘Y =
      nz > 0.22
        ? 额发际线Y
        : nz > -0.20
          ? 侧后发缘Y + ((nz + 0.20) / 0.42) * (额发际线Y - 侧后发缘Y)
          : -0.72;

    const rawT = Math.max(0, Math.min(1, (ny - 混合缘Y) / 0.18));
    let 头发权重 = rawT * rawT * (3 - 2 * rawT);

    const 耳距 = Math.hypot((Math.abs(nx) - 0.90) / 0.22, (ny - 0.0) / 0.24, (nz + 0.02) / 0.26);
    if (耳距 < 1.0) {
      头发权重 *= Math.max(0, Math.pow(耳距, 2.2));
    }

    const 蓬松 = 0.084 + 0.068 * Math.max(0, ny) + 0.044 * Math.max(0, -nz);
    const 发波 = Math.sin(Math.atan2(nx, nz) * 14 + ny * 6.0) * 0.012;
    const 外移 = (-0.014 + (蓬松 + 发波 + 0.014) * 头发权重) * k;
    p[0] += nx * 外移;
    p[1] += ny * 外移 * 1.05;
    p[2] += nz * 外移;

    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建女孩贴头弧形发束几何(
  方向点组: [number, number, number][],
  外浮组: number[],
  半宽: number,
  半厚: number,
  k: number,
  收尖幂 = 1.65
): THREE.BufferGeometry {
  const 弧点 = 方向点组.map(([dx, dy, dz], idx) => {
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    const p: [number, number, number] = [0, 0, 0];
    求女孩头轮廓点(nx, ny, nz, k, p);
    const lift = 外浮组[idx] * k;
    return new THREE.Vector3(p[0] + nx * lift, p[1] + ny * lift, p[2] + nz * lift);
  });

  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 14;
  const 环段 = 10;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(中心).normalize();
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const 轮廓缩放 = (0.76 + 0.30 * Math.sin(t * Math.PI * 0.62)) * (1 - Math.pow(t, 收尖幂));
    const rw = Math.max(0.002 * k, 半宽 * 轮廓缩放);
    const rh = Math.max(0.0015 * k, 半厚 * 轮廓缩放);

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * rw;
      const sa = Math.sin(a) * rh;
      位置.push(
        中心.x + 侧向.x * ca + 法向.x * sa,
        中心.y + 侧向.y * ca + 法向.y * sa,
        中心.z + 侧向.z * ca + 法向.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      索引.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 女孩飘逸双马尾辫束（从绑发点向外下方甩垂，尾端自然翘卷，法线严格朝外）
function 创建女孩马尾辫几何(
  曲线点组: [number, number, number][],
  半径表: number[],
  k: number
): THREE.BufferGeometry {
  const 弧点 = 曲线点组.map((pt) => new THREE.Vector3(pt[0] * k, pt[1] * k, pt[2] * k));
  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 20;
  const 环段 = 12;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();
  const 上参照 = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(上参照);
    if (Math.abs(切向.dot(法向)) > 0.92) 法向.set(1, 0, 0);
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const idxF = t * (半径表.length - 1);
    const i0 = Math.min(半径表.length - 1, Math.floor(idxF));
    const i1 = Math.min(半径表.length - 1, i0 + 1);
    const r = (半径表[i0] + (半径表[i1] - 半径表[i0]) * (idxF - i0)) * k;

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * 0.86;
      位置.push(
        中心.x + 侧向.x * ca + 法向.x * sa,
        中心.y + 侧向.y * ca + 法向.y * sa,
        中心.z + 侧向.z * ca + 法向.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      索引.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 无缝融合小巧微翘小鼻（边界平滑嵌进主头颅鼻梁，娇俏秀气零接缝）
function 创建女孩秀气小鼻几何(k: number): THREE.BufferGeometry {
  const NU = 14;
  const NS = 16;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    const y = (0.10 - u * 0.205) * k;
    let 突Z = 0;
    let 半宽 = 0.032 * k;
    if (u < 0.72) {
      const a = u / 0.72;
      突Z = (0.005 + Math.pow(a, 1.15) * 0.068) * k;
      半宽 = (0.025 + Math.pow(a, 1.65) * 0.034) * k;
    } else {
      const a = (u - 0.72) / 0.28;
      突Z = 0.073 * Math.cos(a * Math.PI * 0.5) * k;
      半宽 = (0.059 - a * 0.028) * k;
    }
    const 纵羽化 = Math.sin(u * Math.PI);
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1;
      const x = s * 半宽;
      const baseP = 求女孩前脸表面点(x, y, k);
      const c = Math.max(0, Math.cos(s * Math.PI * 0.5));
      const 边埋深 = (-0.018 + 0.018 * Math.pow(c, 0.75) * 纵羽化) * k;
      const z = baseP[2] + 边埋深 + 突Z * Math.pow(c, 1.05) * Math.pow(纵羽化, 0.35);
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j;
      const b = a + NS + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 女孩纤细渐尖柳叶弯眉
function 创建女孩柳叶眉几何(k: number, sx: number, 锚点: [number, number, number]): THREE.BufferGeometry {
  const 采样: [number, number, number][] = [
    [-sx * 0.105, -0.012, 0.009],
    [-sx * 0.042, 0.014, 0.014],
    [sx * 0.025, 0.024, 0.013],
    [sx * 0.084, 0.012, 0.010],
    [sx * 0.138, -0.024, 0.004],
  ];
  const 点表: THREE.Vector3[] = [];
  const 半径表: number[] = [];
  for (const [dx, dy, r] of 采样) {
    const p = 求女孩前脸表面点(锚点[0] + dx * k, 锚点[1] + dy * k, k);
    点表.push(new THREE.Vector3(p[0] - 锚点[0], p[1] - 锚点[1], p[2] - 锚点[2] + 0.008 * k));
    半径表.push(r * k);
  }
  return 创建渐变弯管曲线几何(点表, 半径表, 16, 8, true);
}

function 创建飞吻爱心几何(半径: number): THREE.BufferGeometry {
  const s = 半径;
  const 心形 = new THREE.Shape();
  心形.moveTo(0, -0.92 * s);
  心形.bezierCurveTo(1.10 * s, -0.20 * s, 1.32 * s, 0.85 * s, 0.56 * s, 1.05 * s);
  心形.bezierCurveTo(0.20 * s, 1.14 * s, 0, 0.78 * s, 0, 0.46 * s);
  心形.bezierCurveTo(0, 0.78 * s, -0.20 * s, 1.14 * s, -0.56 * s, 1.05 * s);
  心形.bezierCurveTo(-1.32 * s, 0.85 * s, -1.10 * s, -0.20 * s, 0, -0.92 * s);
  const geo = new THREE.ExtrudeGeometry(心形, {
    depth: 0.36 * s,
    bevelEnabled: true,
    bevelThickness: 0.14 * s,
    bevelSize: 0.12 * s,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  return geo;
}

export class 漂浮女脑袋模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 头飘枢!: THREE.Group;
  private 头本体枢!: THREE.Group;
  private 头颅网!: THREE.Mesh;
  private 左辫枢!: THREE.Group;
  private 右辫枢!: THREE.Group;
  private 顶呆毛枢!: THREE.Group;
  private 左眉枢!: THREE.Group;
  private 右眉枢!: THREE.Group;
  private 左眼枢!: THREE.Group;
  private 右眼枢!: THREE.Group;
  private 左瞳枢!: THREE.Group;
  private 右瞳枢!: THREE.Group;
  private 左瞳孔片!: THREE.Mesh;
  private 右瞳孔片!: THREE.Mesh;
  private 左上眼皮!: THREE.Mesh;
  private 右上眼皮!: THREE.Mesh;
  private 左下眼皮!: THREE.Mesh;
  private 右下眼皮!: THREE.Mesh;
  private 左眼眶框!: THREE.Group;
  private 右眼眶框!: THREE.Group;
  private 左笑眼弧!: THREE.Group;
  private 右笑眼弧!: THREE.Group;
  private 左闪亮星!: THREE.Group;
  private 右闪亮星!: THREE.Group;
  private 左眩晕眼!: THREE.Mesh;
  private 右眩晕眼!: THREE.Mesh;
  private 鼻子网!: THREE.Mesh;
  private 鼻材!: THREE.MeshStandardMaterial;
  private 左腮帮!: THREE.Mesh;
  private 右腮帮!: THREE.Mesh;
  private 左红晕!: THREE.Mesh;
  private 右红晕!: THREE.Mesh;
  private 红晕材!: THREE.MeshBasicMaterial;
  private 嘴巴总枢!: THREE.Group;
  private 嘴腔片!: THREE.Mesh;
  private 上牙排!: THREE.Mesh;
  private 下牙排!: THREE.Mesh;
  private 上唇枢!: THREE.Group;
  private 下唇枢!: THREE.Group;
  private 嘟嘴环!: THREE.Mesh;
  private 舌头枢!: THREE.Group;
  private 飞吻喷射组!: THREE.Group;
  private 主爱心弹!: THREE.Mesh;
  private 飞吻唇波环!: THREE.Mesh;
  private 飞吻波材!: THREE.MeshBasicMaterial;
  private 爱心飞沫组: THREE.Mesh[] = [];
  private 爱心飞沫偏置: { vx: number; vy: number; vz: number; s0: number; delay: number }[] = [];
  private 爱心材!: THREE.MeshStandardMaterial;
  private 金心材!: THREE.MeshStandardMaterial;
  private 闪星材!: THREE.MeshBasicMaterial;
  private 倒车心动组: { mesh: THREE.Mesh; side: number; baseY: number; phase: number }[] = [];
  private 倒车心材!: THREE.MeshStandardMaterial;
  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 左耳坠枢!: THREE.Group;
  private 右耳坠枢!: THREE.Group;
  private 左青筋!: THREE.Group;
  private 右青筋!: THREE.Group;
  private 汗滴!: THREE.Mesh;
  private 喷气风环!: THREE.Mesh;
  private 喷气风材!: THREE.MeshBasicMaterial;
  private 眉锚L: [number, number, number] = [0, 0, 0];
  private 眉锚R: [number, number, number] = [0, 0, 0];
  private 嘴基准Z = 0;
  private 肤色RGB = new THREE.Color(0xffe1d2);
  private 鼻红RGB = new THREE.Color(0xfb7185);

  private 残影队列: 大脑袋残影单元[] = [];
  private 残影采样计时 = 0;
  private 眨眼计时 = 0.24;
  private 眨眼时长 = 0;
  private 眨眼总长 = 0.19;
  private 连眨余次 = 1;
  private 眨眼计数 = 0;
  private 上帧静止等候 = false;
  private 冲线旋转角 = 0;
  private 表情态: 表情目标态 = {
    眉高: 0,
    眉倾: 0,
    眉前探: 0,
    上睑闭: -0.74,
    下睑抬: -0.44,
    眼皮倾: 0,
    瞳缩: 1,
    瞳看X: 0,
    瞳看Y: 0,
    斗鸡: 0,
    下巴张: 0.03,
    下巴歪Z: 0,
    嘴撅: 0,
    嘴笑宽: 1.04,
    腮鼓: 1,
    红晕度: 0.52,
    鼻孔张: 1,
    鼻红度: 0.16,
    舌伸: 0,
    舌甩: 0,
    舌歪: 0,
    青筋显: 0,
    汗滴显: 0,
    眩晕显: 0,
    头看偏Y: 0,
    头仰X: 0,
    头歪Z: 0,
    左眨闭: 0,
    右眨闭: 0,
  };
  private 惯性 = new 角色惯性器();

  constructor() {
    super('girlhead', '漂浮女脑袋', '一颗扎着大双马尾的漂浮女孩头，长翘睫毛樱桃粉唇，捣乱朝旁边飞吻甩辫子');
    this.参数 = {
      体格大小: 1.0,
      悬浮高度: 1.0,
      表情夸张: 1.15,
      肤色: '#ffe1d2',
      发色: '#462217',
      蝴蝶结色: '#f43f5e',
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '大脑袋尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '悬浮高度', 名称: '飘着离地高', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '表情夸张', 名称: '表情夸张度', 类型: '数字', 最小值: 0.6, 最大值: 1.6, 步长: 0.05, 默认值: 1.15 },
      { 键: '肤色', 名称: '皮肤颜色', 类型: '颜色', 默认值: '#ffe1d2' },
      { 键: '发色', 名称: '头发眉毛色', 类型: '颜色', 默认值: '#462217' },
      { 键: '蝴蝶结色', 名称: '发圈唇彩红', 类型: '颜色', 默认值: '#f43f5e' },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    this.肤色RGB.set(皮肤hex或值(this.参数.肤色 || '#ffe1d2'));
    const 蝶结色 = this.参数.蝴蝶结色 || '#f43f5e';

    const 肤材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB,
      map: 获取女孩肤质纹理(),
      roughness: 0.48,
      metalness: 0.02,
    });
    const 眼影眼皮材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(new THREE.Color(0xfba4b8), 0.34),
      roughness: 0.46,
      metalness: 0.03,
    });
    this.鼻材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(this.鼻红RGB, 0.16),
      roughness: 0.42,
      metalness: 0.02,
    });
    const 鼻孔材 = new THREE.MeshStandardMaterial({
      color: 0x6b272a,
      roughness: 0.85,
    });
    const 唇材 = new THREE.MeshStandardMaterial({
      color: 0xf46b89,
      emissive: 0xbe185d,
      emissiveIntensity: 0.08,
      roughness: 0.24,
      metalness: 0.04,
    });
    const 发材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#462217',
      map: 获取大脑袋秀发纹理(),
      roughness: 0.40,
      metalness: 0.16,
    });
    const 眉材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#462217',
      roughness: 0.65,
      metalness: 0.05,
    });
    const 睫毛材 = new THREE.MeshStandardMaterial({
      color: 0x1a0e18,
      roughness: 0.48,
    });
    const 蝶结材 = new THREE.MeshStandardMaterial({
      color: 蝶结色,
      roughness: 0.32,
      metalness: 0.12,
    });
    const 耳坠金材 = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.68,
    });
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.02,
    });
    const 虹膜材 = new THREE.MeshStandardMaterial({
      map: 获取女孩虹膜纹理(),
      roughness: 0.22,
      metalness: 0.06,
    });
    const 瞳孔材 = new THREE.MeshBasicMaterial({
      color: 0x12071c,
    });
    const 角膜光泽材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0.16,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const 高光白材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    const 眩晕材 = new THREE.MeshBasicMaterial({
      map: 获取大脑袋眩晕眼纹理(),
    });
    const 口腔材 = new THREE.MeshStandardMaterial({
      color: 0x5c1124,
      roughness: 0.80,
    });
    const 牙齿材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.04,
    });
    const 舌头材 = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.38,
      metalness: 0.02,
    });
    this.爱心材 = new THREE.MeshStandardMaterial({
      color: 0xff2d6f,
      emissive: 0xff1e56,
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.96,
    });
    this.金心材 = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.56,
      roughness: 0.18,
      metalness: 0.16,
      transparent: true,
      opacity: 0.94,
    });
    this.倒车心材 = new THREE.MeshStandardMaterial({
      color: 0xff4d88,
      emissive: 0xff2d6f,
      emissiveIntensity: 0.68,
      roughness: 0.18,
      metalness: 0.10,
      transparent: true,
      opacity: 0,
    });
    this.闪星材 = new THREE.MeshBasicMaterial({
      color: 0xfff59d,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.飞吻波材 = new THREE.MeshBasicMaterial({
      color: 0xff5c97,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const 脖底暗材 = new THREE.MeshStandardMaterial({
      color: 0x7f3d36,
      roughness: 0.82,
    });
    const 青筋材 = new THREE.MeshBasicMaterial({
      color: 0xef4444,
    });
    const 汗滴材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.红晕材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: 获取柔软红晕纹理(true),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    // 1. 悬空漂浮骨架：和男孩一致，干干净净飘在半空，绝无地面圈
    this.头飘枢 = new THREE.Group();
    this.头飘枢.position.set(0, 1.44 * 浮高 * k, 0);
    this.总枢.add(this.头飘枢);

    this.头本体枢 = new THREE.Group();
    this.头飘枢.add(this.头本体枢);

    // 2. 娇俏鹅蛋脸头颅主网格
    this.头颅网 = new THREE.Mesh(创建女孩头颅几何(k), 肤材);
    this.头颅网.castShadow = true;
    this.头颅网.receiveShadow = true;
    this.头本体枢.add(this.头颅网);

    const 颈底托 = new THREE.Mesh(new THREE.SphereGeometry(0.255 * k, 20, 12), 脖底暗材);
    颈底托.scale.set(1.0, 0.22, 0.95);
    颈底托.position.set(0, -0.825 * k, 0.01 * k);
    this.头本体枢.add(颈底托);

    // 3. 女孩整套立体发型：顺滑发冠壳 + 八字空气刘海 + 姬发长鬓角 + 后颈长披发 + 呆毛 + 两条活蹦乱跳的蝴蝶结大双马尾
    const 发壳 = new THREE.Mesh(创建女孩发冠壳几何(k), 发材);
    发壳.castShadow = true;
    发壳.receiveShadow = true;
    this.头本体枢.add(发壳);

    // 前额中分八字空气刘海（五缕温柔弧形，清清爽爽露出高挑柳叶眉和大眼睛）
    const 空气刘海配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.02, 0.72, 0.62], [0.16, 0.58, 0.76], [0.34, 0.40, 0.76]], 外浮: [0.095, 0.085, 0.042], 宽: 0.135, 厚: 0.056 },
      { 路径: [[-0.02, 0.72, 0.62], [-0.16, 0.58, 0.76], [-0.34, 0.40, 0.76]], 外浮: [0.095, 0.085, 0.042], 宽: 0.135, 厚: 0.056 },
      { 路径: [[0.00, 0.73, 0.64], [0.03, 0.60, 0.78], [0.09, 0.46, 0.85]], 外浮: [0.095, 0.08, 0.042], 宽: 0.095, 厚: 0.045 },
      { 路径: [[0.24, 0.66, 0.58], [0.42, 0.50, 0.66], [0.56, 0.30, 0.62]], 外浮: [0.095, 0.08, 0.042], 宽: 0.125, 厚: 0.052 },
      { 路径: [[-0.24, 0.66, 0.58], [-0.42, 0.50, 0.66], [-0.56, 0.30, 0.62]], 外浮: [0.095, 0.08, 0.042], 宽: 0.125, 厚: 0.052 },
    ];
    for (const cfg of 空气刘海配置) {
      const 束 = new THREE.Mesh(创建女孩贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      束.castShadow = true;
      this.头本体枢.add(束);
    }

    // 两侧姬发式长鬓角垂发 + 耳后长披发（一直顺垂到下巴斜下方，轮廓一眼就是女孩）
    for (const sx of [-1, 1]) {
      const 姬发鬓 = new THREE.Mesh(
        创建女孩贴头弧形发束几何(
          [
            [sx * 0.62, 0.36, 0.42],
            [sx * 0.72, 0.08, 0.34],
            [sx * 0.68, -0.26, 0.28],
            [sx * 0.58, -0.58, 0.24],
          ],
          [0.082, 0.072, 0.058, 0.036],
          0.115,
          0.052,
          k,
          1.95
        ),
        发材
      );
      姬发鬓.castShadow = true;
      this.头本体枢.add(姬发鬓);

      const 侧披发 = new THREE.Mesh(
        创建女孩贴头弧形发束几何(
          [
            [sx * 0.70, 0.30, -0.14],
            [sx * 0.70, -0.02, -0.24],
            [sx * 0.60, -0.40, -0.30],
            [sx * 0.46, -0.74, -0.30],
          ],
          [0.095, 0.088, 0.072, 0.045],
          0.145,
          0.068,
          k,
          1.95
        ),
        发材
      );
      侧披发.castShadow = true;
      this.头本体枢.add(侧披发);
    }

    // 后脑勺分层长发帘（从追尾视角看过去柔顺厚实）
    const 后脑长发配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.0, 0.68, -0.66], [0.0, 0.32, -0.88], [0.0, -0.06, -0.92], [0.0, -0.54, -0.72]], 外浮: [0.13, 0.14, 0.12, 0.08], 宽: 0.24, 厚: 0.090 },
      { 路径: [[0.28, 0.62, -0.64], [0.34, 0.26, -0.82], [0.32, -0.12, -0.82], [0.24, -0.56, -0.66]], 外浮: [0.125, 0.13, 0.11, 0.075], 宽: 0.21, 厚: 0.084 },
      { 路径: [[-0.28, 0.62, -0.64], [-0.34, 0.26, -0.82], [-0.32, -0.12, -0.82], [-0.24, -0.56, -0.66]], 外浮: [0.125, 0.13, 0.11, 0.075], 宽: 0.21, 厚: 0.084 },
    ];
    for (const cfg of 后脑长发配置) {
      const 后束 = new THREE.Mesh(创建女孩贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k, 2.0), 发材);
      后束.castShadow = true;
      this.头本体枢.add(后束);
    }

    // 头顶翘起的可爱呆毛（会跟着蹦跳、刹车、冲线欢呼甩动）
    this.顶呆毛枢 = new THREE.Group();
    this.顶呆毛枢.position.set(0, 0.96 * k, 0.02 * k);
    const 呆毛弓 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05 * k, 0.16 * k, -0.02 * k),
      new THREE.Vector3(0.18 * k, 0.22 * k, -0.12 * k),
      new THREE.Vector3(0.26 * k, 0.13 * k, -0.22 * k),
    ]);
    const 呆毛网 = new THREE.Mesh(new THREE.TubeGeometry(呆毛弓, 14, 0.032 * k, 8, false), 发材);
    呆毛网.castShadow = true;
    this.顶呆毛枢.add(呆毛网);
    this.头本体枢.add(this.顶呆毛枢);

    // 左右高位大双马尾 + 粉色蝴蝶结发圈（随速度和甩头物理大幅摆荡）
    const 造马尾与蝴蝶结 = (sx: number) => {
      const 辫枢 = new THREE.Group();
      辫枢.position.set(sx * 0.68 * k, 0.56 * k, -0.20 * k);
      this.头本体枢.add(辫枢);

      // 蓬松圆润丝带折叠蝴蝶结（用褶皱缎环与弯曲缎带替代生硬圆锥与方块）
      const 结枢 = new THREE.Group();
      结枢.rotation.set(0.15, sx * 0.42, -sx * 0.28);
      结枢.position.set(sx * 0.06 * k, 0.03 * k, -0.02 * k);
      const 中心结 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 12, 10), 蝶结材);
      中心结.scale.set(1.0, 0.88, 0.88);
      结枢.add(中心结);
      for (const bx of [-1, 1]) {
        const 结翅 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 14, 10), 蝶结材);
        结翅.scale.set(1.32, 0.86, 0.48);
        结翅.position.set(bx * 0.095 * k, 0.018 * k, 0);
        结翅.rotation.z = bx * 0.16;
        结枢.add(结翅);

        const 垂带 = new THREE.Mesh(
          创建渐变弯管曲线几何(
            [
              new THREE.Vector3(bx * 0.016 * k, -0.018 * k, 0),
              new THREE.Vector3(bx * 0.056 * k, -0.088 * k, -0.008 * k),
              new THREE.Vector3(bx * 0.088 * k, -0.175 * k, -0.018 * k),
            ],
            [0.014 * k, 0.022 * k, 0.018 * k],
            10,
            8,
            true
          ),
          蝶结材
        );
        垂带.scale.set(1, 1, 0.46);
        结枢.add(垂带);
      }
      辫枢.add(结枢);

      // 主马尾长束 + 蓬松副发束（外甩、微卷收尖）
      const 主辫 = new THREE.Mesh(
        创建女孩马尾辫几何(
          [
            [0, 0, 0],
            [sx * 0.24, 0.06, -0.12],
            [sx * 0.42, -0.22, -0.26],
            [sx * 0.48, -0.62, -0.32],
            [sx * 0.44, -1.00, -0.26],
            [sx * 0.58, -1.16, -0.18],
          ],
          [0.095, 0.145, 0.165, 0.135, 0.082, 0.018],
          k
        ),
        发材
      );
      主辫.castShadow = true;
      辫枢.add(主辫);

      const 副辫 = new THREE.Mesh(
        创建女孩马尾辫几何(
          [
            [0, 0, 0],
            [sx * 0.16, -0.02, -0.16],
            [sx * 0.28, -0.30, -0.34],
            [sx * 0.30, -0.68, -0.40],
            [sx * 0.24, -0.94, -0.34],
          ],
          [0.070, 0.105, 0.115, 0.088, 0.016],
          k
        ),
        发材
      );
      副辫.castShadow = true;
      辫枢.add(副辫);

      return 辫枢;
    };
    this.左辫枢 = 造马尾与蝴蝶结(1);
    this.右辫枢 = 造马尾与蝴蝶结(-1);

    // 4. 深嵌眼眶的灵动宝石大眼（以同心圆球体放入外层形变枢内，视线任意转动永不穿白；眼皮裁边不刺出眼眶）
    const 造大眼 = (sx: number) => {
      const eyeSurf = 求女孩前脸表面点(sx * 0.29 * k, 0.12 * k, k);
      const R = 0.164 * k;
      const ex = 1.04;
      const ey = 1.10;
      const ez = 0.72;
      const 眼枢 = new THREE.Group();
      眼枢.position.set(eyeSurf[0], eyeSurf[1], eyeSurf[2] - 0.068 * k);
      眼枢.rotation.y = sx * 0.15;
      this.头本体枢.add(眼枢);

      const 眼球形变枢 = new THREE.Group();
      眼球形变枢.scale.set(ex, ey, ez);
      眼枢.add(眼球形变枢);

      const 眼白 = new THREE.Mesh(创建立体眼白几何(R, 1, 1, 1), 眼白材);
      眼球形变枢.add(眼白);

      const 瞳枢 = new THREE.Group();
      眼球形变枢.add(瞳枢);

      const 虹膜壳 = new THREE.Mesh(创建贴合虹膜罩几何(R * 1.018, 0.54), 虹膜材);
      瞳枢.add(虹膜壳);

      const 瞳孔片 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 14, 10), 瞳孔材);
      瞳孔片.scale.set(1.0, 1.02, 0.12);
      瞳孔片.position.set(0, 0, R * 1.024);
      瞳枢.add(瞳孔片);

      // 少女水灵星芒高光（贴附在同心球面上，随瞳枢转动永不沉入眼白）
      const 主高光 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * k, 10, 8), 高光白材);
      主高光.scale.set(1.18, 0.90, 0.14);
      const p1 = new THREE.Vector3(-0.032 * k, 0.034 * k, R * 1.030).normalize().multiplyScalar(R * 1.030);
      主高光.position.copy(p1);
      主高光.rotation.z = -0.35;
      瞳枢.add(主高光);

      const 次高光 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 8, 6), 高光白材);
      次高光.scale.set(1, 1, 0.14);
      const p2 = new THREE.Vector3(0.026 * k, -0.026 * k, R * 1.029).normalize().multiplyScalar(R * 1.029);
      次高光.position.copy(p2);
      瞳枢.add(次高光);

      const 微高光 = new THREE.Mesh(new THREE.SphereGeometry(0.0068 * k, 8, 6), 高光白材);
      微高光.scale.set(1, 1, 0.14);
      const p3 = new THREE.Vector3(0.024 * k, 0.028 * k, R * 1.028).normalize().multiplyScalar(R * 1.028);
      微高光.position.copy(p3);
      瞳枢.add(微高光);

      const 角膜罩 = new THREE.Mesh(创建贴合虹膜罩几何(R * 1.046, 0.64), 角膜光泽材);
      眼球形变枢.add(角膜罩);

      // 固定上眼眶影线与外眼角羽翼翘睫（睁大眼时清晰勾勒少女俏丽眼尾，眨眼或单眼 wink 时自动让位）
      const 眼眶框 = new THREE.Group();
      const 眼眶影线 = new THREE.Mesh(创建固定眼眶影线几何(R * 1.050, ex, ey, ez, sx, true, 0.012 * k), 睫毛材);
      眼眶框.add(眼眶影线);

      for (const wi of [0, 1]) {
        const bx = sx * (0.146 - wi * 0.014) * k;
        const by = (0.086 - wi * 0.024) * k;
        const bz = (0.082 + wi * 0.010) * k;
        const 睫羽 = new THREE.Mesh(
          创建渐变弯管曲线几何(
            [
              new THREE.Vector3(bx, by, bz),
              new THREE.Vector3(bx + sx * 0.032 * k, by + (0.026 - wi * 0.008) * k, bz - 0.006 * k),
              new THREE.Vector3(bx + sx * 0.058 * k, by + (0.052 - wi * 0.012) * k, bz - 0.016 * k),
            ],
            [0.0095 * k, 0.0068 * k, 0.002 * k],
            8,
            6,
            true
          ),
          睫毛材
        );
        眼眶框.add(睫羽);
      }
      眼枢.add(眼眶框);

      // 淡粉眼影上眼皮 + 只绕前缘生长的闭合睫毛线（完全放入眼球形变枢，贴合椭圆弧度绝不刺出）
      const 上皮 = new THREE.Mesh(创建弧形眼皮几何(R * 1.054, false), 眼影眼皮材);
      const 睫毛线 = new THREE.Mesh(
        创建前缘睫毛弧几何(R * 1.058, 1, 1, 1, sx, true, 0.013 * k),
        睫毛材
      );
      上皮.add(睫毛线);
      眼球形变枢.add(上皮);

      const 下皮 = new THREE.Mesh(创建弧形眼皮几何(R * 1.050, true), 肤材);
      眼球形变枢.add(下皮);

      // 手绘弯月甜美笑眼弧（严格置于闭眼眼皮前表面 1.076*R 处，清晰优雅零穿模）
      const 笑眼弧 = new THREE.Group();
      const 弯月弧 = new THREE.Mesh(创建弯月笑眼线几何(R, sx, 0.015 * k), 睫毛材);
      笑眼弧.add(弯月弧);
      笑眼弧.visible = false;
      眼球形变枢.add(笑眼弧);

      // 外眼角四角闪烁星芒（倒车闪亮 wink 与飞吻放电瞬间弹出金白亮星）
      const 闪亮星 = new THREE.Group();
      闪亮星.position.set(sx * 0.225 * k, 0.085 * k, R * ez * 1.15);
      const 竖芒 = new THREE.Mesh(new THREE.OctahedronGeometry(0.034 * k, 0), this.闪星材);
      竖芒.scale.set(0.55, 3.8, 0.35);
      const 横芒 = new THREE.Mesh(new THREE.OctahedronGeometry(0.034 * k, 0), this.闪星材);
      横芒.scale.set(3.4, 0.55, 0.35);
      const 星心 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 10, 8), 高光白材);
      const 小芒组 = new THREE.Group();
      小芒组.position.set(sx * 0.105 * k, 0.105 * k, 0.02 * k);
      const 小竖 = new THREE.Mesh(new THREE.OctahedronGeometry(0.019 * k, 0), this.闪星材);
      小竖.scale.set(0.55, 2.9, 0.35);
      const 小横 = new THREE.Mesh(new THREE.OctahedronGeometry(0.019 * k, 0), this.闪星材);
      小横.scale.set(2.9, 0.55, 0.35);
      小芒组.add(小竖, 小横);
      闪亮星.add(竖芒, 横芒, 星心, 小芒组);
      闪亮星.visible = false;
      眼枢.add(闪亮星);

      const 眩晕片 = new THREE.Mesh(new THREE.CircleGeometry(0.148 * k, 20), 眩晕材);
      眩晕片.position.set(0, 0, R * ez * 1.07 + 0.018 * k);
      眩晕片.visible = false;
      眼枢.add(眩晕片);

      return { 眼枢, 瞳枢, 瞳孔片, 眼眶框, 上皮, 下皮, 笑眼弧, 闪亮星, 眩晕片 };
    };
    const 左眼组 = 造大眼(1);
    const 右眼组 = 造大眼(-1);
    this.左眼枢 = 左眼组.眼枢;
    this.右眼枢 = 右眼组.眼枢;
    this.左瞳枢 = 左眼组.瞳枢;
    this.右瞳枢 = 右眼组.瞳枢;
    this.左瞳孔片 = 左眼组.瞳孔片;
    this.右瞳孔片 = 右眼组.瞳孔片;
    this.左眼眶框 = 左眼组.眼眶框;
    this.右眼眶框 = 右眼组.眼眶框;
    this.左上眼皮 = 左眼组.上皮;
    this.右上眼皮 = 右眼组.上皮;
    this.左下眼皮 = 左眼组.下皮;
    this.右下眼皮 = 右眼组.下皮;
    this.左笑眼弧 = 左眼组.笑眼弧;
    this.右笑眼弧 = 右眼组.笑眼弧;
    this.左闪亮星 = 左眼组.闪亮星;
    this.右闪亮星 = 右眼组.闪亮星;
    this.左眩晕眼 = 左眼组.眩晕片;
    this.右眩晕眼 = 右眼组.眩晕片;

    // 5. 纤细高挑渐尖柳叶弯眉
    this.眉锚L = 求女孩前脸表面点(0.28 * k, 0.36 * k, k);
    this.眉锚R = 求女孩前脸表面点(-0.28 * k, 0.36 * k, k);
    const 造眉毛 = (sx: number, 锚点: [number, number, number]) => {
      const 眉枢 = new THREE.Group();
      眉枢.position.set(锚点[0], 锚点[1], 锚点[2]);
      眉枢.add(new THREE.Mesh(创建女孩柳叶眉几何(k, sx, 锚点), 眉材));
      this.头本体枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, this.眉锚L);
    this.右眉枢 = 造眉毛(-1, this.眉锚R);

    // 6. 无缝娇俏微翘小鼻 + 藏于鼻翼下的微量鼻孔影点
    this.鼻子网 = new THREE.Mesh(创建女孩秀气小鼻几何(k), this.鼻材);
    this.鼻子网.castShadow = true;
    const 鼻尖表 = 求女孩前脸表面点(0, -0.065 * k, k);
    for (const sx of [-1, 1]) {
      const 鼻孔槽 = new THREE.Mesh(new THREE.SphereGeometry(0.0085 * k, 8, 6), 鼻孔材);
      鼻孔槽.scale.set(1.1, 0.42, 0.65);
      鼻孔槽.position.set(sx * 0.018 * k, -0.082 * k, 鼻尖表[2] + 0.012 * k);
      this.鼻子网.add(鼻孔槽);
    }
    this.头本体枢.add(this.鼻子网);

    // 7. 顺滑前脸弧线上的柔美樱桃粉唇 + 弧形薄齿牙排 + 柔和嘟嘴小唇蕾
    const 嘴心Y = -0.32 * k;
    const 求平滑唇面 = (x: number, y: number, kk: number) => 求女孩前脸表面点(x, y, kk, false);
    const 嘴心表 = 求平滑唇面(0, 嘴心Y, k);
    this.嘴基准Z = 嘴心表[2];
    this.嘴巴总枢 = new THREE.Group();
    this.嘴巴总枢.position.set(0, 嘴心Y, this.嘴基准Z);
    this.头本体枢.add(this.嘴巴总枢);

    this.嘴腔片 = new THREE.Mesh(new THREE.SphereGeometry(0.118 * k, 18, 14), 口腔材);
    this.嘴腔片.scale.set(0.92, 0.14, 0.18);
    this.嘴腔片.position.set(0, 0, -0.022 * k);
    this.嘴腔片.visible = false;
    this.嘴巴总枢.add(this.嘴腔片);

    this.上牙排 = new THREE.Mesh(
      创建弧形扁牙排几何(0.092 * k, 0.034 * k, 嘴心Y, this.嘴基准Z, k, 求平滑唇面),
      牙齿材
    );
    this.上牙排.position.set(0, 0.044 * k, 0.002 * k);
    this.上牙排.visible = false;
    this.嘴巴总枢.add(this.上牙排);

    this.下牙排 = new THREE.Mesh(
      创建弧形扁牙排几何(0.082 * k, 0.030 * k, 嘴心Y, this.嘴基准Z, k, 求平滑唇面),
      牙齿材
    );
    this.下牙排.position.set(0, -0.046 * k, -0.002 * k);
    this.下牙排.visible = false;
    this.嘴巴总枢.add(this.下牙排);

    this.舌头枢 = new THREE.Group();
    this.舌头枢.position.set(0, -0.036 * k, 0.006 * k);
    const 舌片 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 12, 10), 舌头材);
    舌片.scale.set(0.95, 0.34, 1.2);
    舌片.position.set(0, 0, 0.046 * k);
    this.舌头枢.add(舌片);
    this.舌头枢.visible = false;
    this.嘴巴总枢.add(this.舌头枢);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.add(
      new THREE.Mesh(
        创建雕塑渐变唇几何(0.114 * k, 0.0145 * k, true, 嘴心Y, this.嘴基准Z, k, 求平滑唇面, 0.85, 0.011),
        唇材
      )
    );
    this.嘴巴总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.add(
      new THREE.Mesh(
        创建雕塑渐变唇几何(0.098 * k, 0.0165 * k, false, 嘴心Y, this.嘴基准Z, k, 求平滑唇面, 0.85, 0.008),
        唇材
      )
    );
    this.嘴巴总枢.add(this.下唇枢);

    this.嘟嘴环 = new THREE.Mesh(创建雕塑嘟嘴垫几何(0.036 * k, 0.014 * k), 唇材);
    this.嘟嘴环.position.set(0, 0, 0.012 * k);
    this.嘟嘴环.visible = false;
    this.嘴巴总枢.add(this.嘟嘴环);

    // 朝左侧或右侧飞吻喷出的立体粉红大爱心弹 + 冲击唇波环 + 漫天粉金碎心
    this.飞吻喷射组 = new THREE.Group();
    this.飞吻喷射组.position.set(0, 0.02 * k, 0.06 * k);
    this.飞吻喷射组.visible = false;
    this.标记非导出特效(this.飞吻喷射组);
    this.嘴巴总枢.add(this.飞吻喷射组);

    this.主爱心弹 = new THREE.Mesh(创建飞吻爱心几何(0.36 * k), this.爱心材);
    this.飞吻喷射组.add(this.主爱心弹);

    this.飞吻唇波环 = new THREE.Mesh(new THREE.TorusGeometry(0.20 * k, 0.026 * k, 10, 26), this.飞吻波材);
    this.飞吻唇波环.visible = false;
    this.飞吻喷射组.add(this.飞吻唇波环);

    this.爱心飞沫组 = [];
    this.爱心飞沫偏置 = [
      { vx: 0.36, vy: 0.28, vz: 1.05, s0: 0.135, delay: 0.00 },
      { vx: -0.34, vy: 0.24, vz: 1.00, s0: 0.125, delay: 0.03 },
      { vx: 0.22, vy: -0.14, vz: 1.12, s0: 0.115, delay: 0.04 },
      { vx: -0.24, vy: -0.10, vz: 1.08, s0: 0.118, delay: 0.02 },
      { vx: 0.46, vy: 0.06, vz: 0.96, s0: 0.102, delay: 0.05 },
      { vx: -0.44, vy: 0.10, vz: 0.98, s0: 0.105, delay: 0.03 },
      { vx: 0.12, vy: 0.38, vz: 1.00, s0: 0.096, delay: 0.06 },
      { vx: -0.10, vy: -0.22, vz: 0.94, s0: 0.106, delay: 0.07 },
      { vx: 0.28, vy: 0.34, vz: 0.88, s0: 0.092, delay: 0.08 },
      { vx: -0.28, vy: -0.24, vz: 0.90, s0: 0.094, delay: 0.09 },
    ];
    for (let i = 0; i < this.爱心飞沫偏置.length; i++) {
      const cfg = this.爱心飞沫偏置[i];
      const 小心 = new THREE.Mesh(创建飞吻爱心几何(cfg.s0 * k), i % 3 === 1 ? this.金心材 : this.爱心材);
      this.飞吻喷射组.add(小心);
      this.爱心飞沫组.push(小心);
    }

    // 倒车回头闪亮 wink 时脸颊边轻轻冒起的粉色小心动爱心
    this.倒车心动组 = [];
    for (let i = 0; i < 2; i++) {
      const 心 = new THREE.Mesh(创建飞吻爱心几何((0.095 - i * 0.02) * k), this.倒车心材);
      心.visible = false;
      this.标记非导出特效(心);
      this.头本体枢.add(心);
      this.倒车心动组.push({
        mesh: 心,
        side: i === 0 ? 1 : -1,
        baseY: (0.06 + i * 0.16) * k,
        phase: i * 0.48,
      });
    }

    // 8. 鼓腮帮 + 常驻软萌粉红脸颊腮红
    const 腮锚L = 求女孩前脸表面点(0.36 * k, -0.20 * k, k);
    const 腮锚R = 求女孩前脸表面点(-0.36 * k, -0.20 * k, k);
    const 腮几 = new THREE.SphereGeometry(0.165 * k, 14, 12);
    this.左腮帮 = new THREE.Mesh(腮几, 肤材);
    this.左腮帮.position.set(腮锚L[0] - 0.04 * k, 腮锚L[1], 腮锚L[2] - 0.06 * k);
    this.左腮帮.visible = false;
    this.右腮帮 = new THREE.Mesh(腮几, 肤材);
    this.右腮帮.position.set(腮锚R[0] + 0.04 * k, 腮锚R[1], 腮锚R[2] - 0.06 * k);
    this.右腮帮.visible = false;
    this.头本体枢.add(this.左腮帮, this.右腮帮);

    this.左红晕 = new THREE.Mesh(
      创建贴脸曲面红晕片几何(0.155 * k, 0.105 * k, 0.38 * k, -0.07 * k, k, 求女孩前脸表面点),
      this.红晕材
    );
    this.右红晕 = new THREE.Mesh(
      创建贴脸曲面红晕片几何(0.155 * k, 0.105 * k, -0.38 * k, -0.07 * k, k, 求女孩前脸表面点),
      this.红晕材
    );
    this.头本体枢.add(this.左红晕, this.右红晕);

    // 9. 雕塑级小巧圆润耳朵 + 晃晃悠悠的金圈爱心耳坠
    const 造耳朵 = (sx: number) => {
      const 耳枢 = 创建雕塑耳朵组(0.96 * k, sx, 肤材, this.鼻材);
      耳枢.position.set(sx * 0.740 * k, 0.0 * k, -0.02 * k);
      耳枢.rotation.y = -sx * 0.22;

      // 挂在耳垂下面的摇晃小耳坠
      const 耳坠枢 = new THREE.Group();
      耳坠枢.position.set(sx * 0.014 * k, -0.158 * k, 0.015 * k);
      const 金扣环 = new THREE.Mesh(new THREE.TorusGeometry(0.024 * k, 0.0065 * k, 6, 12), 耳坠金材);
      金扣环.rotation.y = Math.PI * 0.5;
      耳坠枢.add(金扣环);
      const 坠心 = new THREE.Mesh(创建飞吻爱心几何(0.050 * k), 蝶结材);
      坠心.position.set(0, -0.064 * k, 0);
      坠心.rotation.y = sx * Math.PI * 0.25;
      耳坠枢.add(坠心);
      耳枢.add(耳坠枢);

      this.头本体枢.add(耳枢);
      return { 耳枢, 耳坠枢 };
    };
    const 左耳 = 造耳朵(1);
    const 右耳 = 造耳朵(-1);
    this.左耳枢 = 左耳.耳枢;
    this.右耳枢 = 右耳.耳枢;
    this.左耳坠枢 = 左耳.耳坠枢;
    this.右耳坠枢 = 右耳.耳坠枢;

    // 10. 弯管弧形青筋 + 水滴形大汗滴 + 吹气风环
    const 造青筋 = (sx: number) => {
      const p = 求女孩前脸表面点(sx * 0.42 * k, 0.42 * k, k);
      const 筋组 = 创建平滑青筋组(k * 0.94, 青筋材);
      筋组.position.set(p[0], p[1], p[2] + 0.032 * k);
      筋组.rotation.set(-0.22, sx * 0.52, 0);
      筋组.visible = false;
      this.头本体枢.add(筋组);
      return 筋组;
    };
    this.左青筋 = 造青筋(1);
    this.右青筋 = 造青筋(-1);

    const 汗锚 = 求女孩前脸表面点(-0.56 * k, 0.26 * k, k);
    this.汗滴 = new THREE.Mesh(创建光滑水滴几何(0.054 * k, 0.17 * k), 汗滴材);
    this.汗滴.position.set(汗锚[0] - 0.02 * k, 汗锚[1], 汗锚[2] + 0.04 * k);
    this.汗滴.rotation.set(0, 0, -0.16);
    this.汗滴.visible = false;
    this.头本体枢.add(this.汗滴);

    this.喷气风材 = new THREE.MeshBasicMaterial({
      color: 0xfce7f3,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.喷气风环 = new THREE.Mesh(new THREE.TorusGeometry(0.13 * k, 0.020 * k, 8, 20), this.喷气风材);
    this.喷气风环.position.set(0, 嘴心Y, this.嘴基准Z + 0.14 * k);
    this.喷气风环.visible = false;
    this.标记非导出特效(this.喷气风环);
    this.头本体枢.add(this.喷气风环);

    // 11. 尾气挂点 + 禁轨迹占位点（不留车辙也不画地面圈）
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 尾点 = new THREE.Object3D();
      尾点.position.set(sx * 0.28 * k, -0.66 * k, -0.58 * k);
      this.头飘枢.add(尾点);
      this.尾气挂点组.push(尾点);
    }

    const 空挂点 = new THREE.Object3D();
    this.总枢.add(空挂点);
    this.漂移触点组 = [
      {
        键后缀: 'girlhead-none',
        挂点: 空挂点,
        贴地: false,
        宽: 0,
        轨色: [0, 0, 0],
        烟色: [0, 0, 0],
        烟起大: 0,
        烟终大: 0,
        烟频: 0,
        烟浓: 0,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      },
    ];

    // 12. 加速与冲线粉金残影池
    this.残影队列 = [];
    const 影头几 = 创建女孩头颅几何(k);
    const 影发几 = 创建女孩发冠壳几何(k);
    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 头材 = new THREE.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0, depthWrite: false });
      const 发材 = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0, depthWrite: false });
      影组.add(new THREE.Mesh(影头几, 头材));
      影组.add(new THREE.Mesh(影发几, 发材));
      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        头材,
        发材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        总缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.38,
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    const 夸张 = Number(this.参数.表情夸张) || 1.15;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是冲线 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.72) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是拐弯 = 是左拐 || 是右拐;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || 是吟唱 || (是复位 && 复相 < 0.68);
    const 是空中滞空 = !!环境?.是否腾空 && !是飞天 && !是复位 && !是打晕 && !是撞车 && !是冲线 && !是攻击 && !是死亡 && !是吟唱;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷 || 是双喷;

    const 是倒车 =
      this.当前动作 !== '待机' &&
      (!!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱 &&
      !是起步 &&
      !加速中;
    const 漂移角量 = Math.abs(环境?.漂移侧滑角 ?? 0);
    const 漂移度 =
      !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是死亡 && !是吟唱 && !是起步 && !是倒车
        ? 环境?.是否漂移
          ? 1.0
          : Math.min(1.0, Math.max(0, (漂移角量 - 0.12) / 0.28))
        : 0;

    const 速度比 = Math.min(2.0, Math.abs(有效速度) / 36);
    const 重创 = this.步进重创状态(dt);

    // 飞吻攻击波形：迅速扭头对准旁边（或正前）蓄势鼓腮眨单眼 wink -> 吹出一串硕大粉金爱心飞吻
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.96) / 0.96) : 0;
    let 攻横移 = 0;
    let 攻前移Z = 0;
    let 攻甩头 = 0;
    let 攻鼓腮 = 1.0;
    let 攻撅嘴 = 0;
    let 攻笑宽 = 1.06;
    let 攻仰角 = 0;
    if (是普攻) {
      if (攻相01 < 0.16) {
        const a = 攻相01 / 0.16;
        攻前移Z = -0.18 * a;
        攻鼓腮 = 1.0 + 0.38 * a;
        攻撅嘴 = 1.0;
        攻仰角 = -0.14 * a;
      } else if (攻相01 < 0.78) {
        const a = (攻相01 - 0.16) / 0.62;
        const snap = Math.min(1, a / 0.18);
        攻前移Z = -0.18 + snap * 0.74;
        攻鼓腮 = Math.max(0.92, 1.38 - snap * 0.44);
        攻撅嘴 = a < 0.78 ? 1.0 : 0.45;
        攻笑宽 = 1.24;
        攻仰角 = 0.08;
      } else {
        const a = (攻相01 - 0.78) / 0.22;
        const 退 = 1 - a * a;
        攻前移Z = 0.56 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.32;
      }
    } else if (是侧攻) {
      if (攻相01 < 0.16) {
        const a = 攻相01 / 0.16;
        攻横移 = -攻向 * 0.10 * a;
        攻甩头 = 攻向 * (0.45 + 0.78 * a);
        攻鼓腮 = 1.0 + 0.38 * a;
        攻撅嘴 = 1.0;
        攻仰角 = -0.04 * a;
      } else if (攻相01 < 0.78) {
        const a = (攻相01 - 0.16) / 0.62;
        const snap = Math.min(1, a / 0.18);
        攻横移 = 攻向 * (-0.10 + snap * 0.54);
        攻甩头 = 攻向 * (1.23 + snap * 0.22);
        攻鼓腮 = Math.max(0.92, 1.38 - snap * 0.44);
        攻撅嘴 = a < 0.78 ? 1.0 : 0.45;
        攻笑宽 = 1.24;
        攻仰角 = 0.06;
      } else {
        const a = (攻相01 - 0.78) / 0.22;
        const 退 = 1 - a * a;
        攻横移 = 攻向 * 0.44 * 退;
        攻甩头 = 攻向 * 1.45 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.32;
      }
    }

    // 等候眨眼机制：静止等候或起步倒计时，马上且频繁自然双眨
    const 是静止等候 = (this.当前动作 === '待机' && Math.abs(有效速度) <= 2.5) || 是起步;
    if (是静止等候 && !this.上帧静止等候) {
      this.眨眼计时 = Math.min(this.眨眼计时, 0.22);
      this.连眨余次 = 1;
    }
    this.上帧静止等候 = 是静止等候;

    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼总长 = 是静止等候 ? 0.20 : 0.17;
      this.眨眼时长 = this.眨眼总长;
      if (是静止等候) {
        if (this.连眨余次 > 0) {
          this.连眨余次 -= 1;
          this.眨眼计时 = this.眨眼总长 + 0.11;
        } else {
          this.眨眼计数 += 1;
          this.连眨余次 = this.眨眼计数 % 2 === 0 ? 1 : 0;
          this.眨眼计时 = 1.0 + (Math.cos(t * 5.3) + 1) * 0.22;
        }
      } else {
        this.连眨余次 = 0;
        this.眨眼计时 = 1.65 + (Math.cos(t * 6.9) + 1) * 0.85;
      }
    }
    let 眨眼量 = 0;
    if (this.眨眼时长 > 0) {
      this.眨眼时长 = Math.max(0, this.眨眼时长 - dt);
      const p = Math.sin((this.眨眼时长 / Math.max(0.05, this.眨眼总长)) * Math.PI);
      眨眼量 = Math.min(1, Math.pow(Math.max(0, p), 0.68) * 1.12);
    }

    // 冲线旋转欢呼连续 360 度累计旋转
    if (是冲线) {
      this.冲线旋转角 += dt * (8.2 + Math.sin(t * 6.2) * 1.4);
    } else if (this.冲线旋转角 !== 0) {
      const twopi = Math.PI * 2;
      let 余角 = this.冲线旋转角 % twopi;
      if (余角 > Math.PI) 余角 -= twopi;
      else if (余角 < -Math.PI) 余角 += twopi;
      this.表情态.头看偏Y += 余角;
      this.冲线旋转角 = 0;
    }

    let 眉高 = 0.01;
    let 眉倾 = 0.04;
    let 眉前探 = 0;
    let 上睑闭 = -0.74;
    let 下睑抬 = -0.44;
    let 眼皮倾 = 0.06;
    let 瞳缩 = 1.04;
    let 瞳看X = 侧偏 * 0.32;
    let 瞳看Y = 0;
    let 斗鸡 = 0;
    let 下巴张 = 0.03;
    let 下巴歪Z = 0;
    let 嘴撅 = 0;
    let 嘴笑宽 = 1.06;
    let 腮鼓 = 1.0;
    let 红晕度 = 0.52;
    let 鼻孔张 = 1.0;
    let 鼻红度 = 0.16;
    let 舌伸 = 0;
    let 舌甩 = 0;
    let 舌歪 = 0;
    let 青筋显 = 0;
    let 汗滴显 = 0;
    let 眩晕显 = 0;
    let 头看偏Y = 侧偏 * 0.36;
    let 头仰X = 0;
    let 头歪Z = -侧偏 * 0.16;
    let 左眨闭 = 眨眼量;
    let 右眨闭 = 眨眼量;

    // 各个动作都设计了完全区别于男孩的灵动女孩表情
    if (重创.激活) {
      上睑闭 = 0.23;
      下睑抬 = 0.19;
      眼皮倾 = -0.42;
      眉高 = 0.02;
      眉倾 = 0.36;
      下巴张 = 0.24 + Math.abs(重创.震波) * 0.16;
      嘴撅 = 0.55;
      腮鼓 = 1.24;
      红晕度 = 0.96;
      鼻红度 = 0.72;
      头仰X = -0.22 * 重创.包络;
      头歪Z = 重创.推向 * 0.42 * 重创.包络;
    } else if (是死亡 && 亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.倒;
      const b = 亡态.弹;
      上睑闭 = -0.76 + 0.51 * 蓄 + 1.04 * d;
      下睑抬 = -0.44 + 0.66 * d;
      眼皮倾 = 0.06 * (1 - d) - 0.30 * d;
      眉高 = 0.01 * (1 - d) + 0.04 * 蓄 + 0.02 * d;
      眉倾 = 0.04 * (1 - d) + 0.36 * d;
      下巴张 = 0.05 + 0.31 * 蓄 + 0.09 * d;
      嘴撅 = 0.32 * d;
      红晕度 = 0.64 * (1 - d) + 0.15 * d;
      鼻红度 = 0.16 * (1 - d) + 0.08 * d;
      头看偏Y = -0.18 * 蓄 + 0.28 * d;
      头仰X = -0.16 * 蓄 + 0.26 * d;
      头歪Z = 0.068 * (1 - d) - 0.14 * 蓄 + 1.28 * d - 0.14 * b;
      左眨闭 = Math.min(1, d * 1.18);
      右眨闭 = Math.min(1, d * 1.18);
    } else if (是吟唱) {
      上睑闭 = -0.14;
      下睑抬 = 0.04;
      眉高 = 0.07;
      眉倾 = 0.20;
      瞳看Y = 0.22;
      下巴张 = 0.24 + Math.sin(t * 7.2) * 0.10;
      嘴撅 = 0.42 + Math.sin(t * 7.2) * 0.18;
      红晕度 = 0.72;
      头看偏Y = Math.sin(t * 1.9) * 0.22;
      头仰X = -0.30 + Math.sin(t * 2.6) * 0.08;
      头歪Z = Math.cos(t * 1.9) * 0.12;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是打晕) {
      眩晕显 = 1;
      上睑闭 = -0.84;
      下睑抬 = -0.50;
      眉高 = 0.06;
      眉倾 = 0.38;
      下巴张 = 0.14;
      嘴撅 = 0.82;
      红晕度 = 0.85;
      头看偏Y = Math.sin(t * 5.0) * 0.48;
      头歪Z = Math.cos(t * 6.2) * 0.32;
      头仰X = Math.sin(t * 4.2) * 0.18;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是撞车) {
      // 委屈紧闭哭哭眼（跟男孩狠瞪龇牙完全不同）
      上睑闭 = 0.24;
      下睑抬 = 0.20;
      眼皮倾 = -0.44;
      眉高 = 0.03;
      眉倾 = 0.44;
      下巴张 = 0.22;
      嘴撅 = 0.72;
      腮鼓 = 1.18;
      红晕度 = 1.0;
      鼻红度 = 0.78;
      汗滴显 = 1;
      头看偏Y = Math.sin(t * 14) * 0.32;
      头歪Z = Math.sin(t * 17) * 0.28;
    } else if (是急刹) {
      上睑闭 = -0.96;
      下睑抬 = -0.60;
      眉高 = 0.09;
      眉倾 = 0.36;
      瞳缩 = 0.46;
      瞳看Y = 0.08;
      下巴张 = 0.52;
      嘴撅 = 0.90;
      嘴笑宽 = 0.68;
      红晕度 = 0.74;
      汗滴显 = 1;
      头仰X = -0.28;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是攻击) {
      // 抛媚眼吐飞吻攻击：紧闭一侧眼做俏皮 wink 放电、撅起樱桃小嘴朝目标方向吹出飞吻大爱心
      上睑闭 = -0.74;
      下睑抬 = -0.22;
      眼皮倾 = 0.14;
      眉高 = 0.07;
      眉倾 = 0.22;
      瞳缩 = 1.14;
      瞳看X = 攻向 * 0.44;
      下巴张 = 0.04;
      嘴撅 = 攻撅嘴;
      嘴笑宽 = 攻笑宽;
      腮鼓 = 攻鼓腮;
      红晕度 = 0.98;
      鼻红度 = 0.42;
      左眨闭 = 攻相01 >= 0.12 && 攻相01 < 0.86 && (攻向 > 0 || 是普攻) ? 1.0 : 0;
      右眨闭 = 攻相01 >= 0.12 && 攻相01 < 0.86 && 攻向 < 0 ? 1.0 : 0;
      头看偏Y = 攻甩头;
      头仰X = 攻仰角;
      头歪Z = 是普攻 ? Math.sin(攻相01 * Math.PI) * 0.14 : -攻向 * 0.22;
    } else if (是大喷 || (有氨气 && !是双喷)) {
      // 大加速：女战神飙车高喊，柳眉倒竖，星眸暴睁，嘴张欢呼大叫（不吐舌头）
      上睑闭 = -0.94;
      下睑抬 = -0.56;
      眉高 = 0.03;
      眉倾 = -0.44;
      眉前探 = 0.025;
      瞳缩 = 0.72;
      下巴张 = 0.70 + Math.sin(t * 26) * 0.06;
      嘴笑宽 = 1.24;
      红晕度 = 0.88;
      鼻红度 = 0.48;
      青筋显 = 0.8;
      头仰X = 0.16;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是双喷) {
      // 中加速：甜酷咯咯笑颜 + 俏皮眉眼节奏眨
      const 律 = Math.sin(t * 7.2);
      const 鼓相 = Math.max(0, 律);
      上睑闭 = -0.68;
      下睑抬 = -0.22;
      眼皮倾 = 0.14;
      眉高 = 0.05;
      眉倾 = 0.16;
      瞳缩 = 1.12;
      瞳看X = Math.sin(t * 3.0) * 0.20 + 侧偏 * 0.24;
      下巴张 = 0.22 + (1 - 鼓相) * 0.28;
      嘴笑宽 = 1.26;
      腮鼓 = 1.0 + 鼓相 * 0.14;
      红晕度 = 0.82;
      头看偏Y = Math.sin(t * 2.4) * 0.26 + 侧偏 * 0.36;
      头歪Z = Math.sin(t * 4.8) * 0.14;
      头仰X = 0.08;
    } else if (是小喷) {
      // 小加速：鼓起樱桃气鼓鼓嘟嘟嘴 + 单眼俏皮眨
      上睑闭 = -0.64;
      下睑抬 = -0.24;
      眉高 = 0.02;
      眉倾 = -0.24;
      下巴张 = 0.03;
      嘴撅 = 0.94;
      嘴笑宽 = 0.74;
      腮鼓 = 1.32;
      红晕度 = 0.84;
      鼻红度 = 0.38;
      右眨闭 = 0.94;
      头歪Z = 0.15;
      头仰X = 0.08;
    } else if (是冲线) {
      // 庆祝：三百六十度狂转飞辫子，闭单眼抛开心媚眼，张嘴甜笑欢呼（不吐舌头）
      const 媚眼 = Math.sin(t * 4.8);
      上睑闭 = -0.78;
      下睑抬 = -0.14;
      眉高 = 0.09;
      眉倾 = 0.30;
      瞳缩 = 1.20;
      下巴张 = 0.58 + Math.sin(t * 15) * 0.08;
      嘴笑宽 = 1.36;
      腮鼓 = 1.06;
      红晕度 = 0.98;
      鼻红度 = 0.44;
      左眨闭 = 媚眼 > 0.52 ? Math.min(1, ((媚眼 - 0.52) / 0.48) * 1.15) : 0;
      右眨闭 = 媚眼 < -0.52 ? Math.min(1, ((-媚眼 - 0.52) / 0.48) * 1.15) : 0;
      头看偏Y = 0;
      头仰X = -0.16 + Math.sin(t * 10.5) * 0.14;
      头歪Z = Math.sin(t * 6.8) * 0.26;
    } else if (是倒车) {
      // 倒车闪亮 wink：跟男孩慌张擦汗完全不同！回头歪头甜笑看镜头，离镜头近那只眼闭成弯弯笑眼并弹出闪亮星芒
      const 倒向 = 侧偏 >= 0 ? 1 : -1;
      上睑闭 = -0.76;
      下睑抬 = -0.24;
      眼皮倾 = 0.14;
      眉高 = 0.07;
      眉倾 = 0.24;
      瞳缩 = 1.18;
      瞳看X = -倒向 * 0.16;
      下巴张 = 0.16;
      嘴撅 = 0;
      嘴笑宽 = 1.32;
      红晕度 = 0.92;
      鼻红度 = 0.36;
      汗滴显 = 0;
      左眨闭 = 倒向 > 0 ? 1.0 : 0;
      右眨闭 = 倒向 < 0 ? 1.0 : 0;
      头看偏Y = 倒向 * 2.86;
      头仰X = 0.08;
      头歪Z = -倒向 * 0.30;
    } else if (是飞天 || 是空中滞空) {
      上睑闭 = -0.88;
      下睑抬 = -0.52;
      眉高 = 0.08;
      眉倾 = 0.26;
      瞳看Y = -0.20;
      下巴张 = 0.38;
      嘴笑宽 = 1.24;
      红晕度 = 0.74;
      头仰X = -0.18;
      头歪Z = Math.sin(t * 3.4) * 0.16;
    } else if (是嘲讽) {
      // 嘲讽：歪头撇嘴鼓腮坏笑 + 单眼轻眨挑衅
      上睑闭 = -0.64;
      下睑抬 = -0.24;
      眼皮倾 = 0.18;
      眉高 = 0.03;
      眉倾 = -0.26;
      下巴张 = 0.04;
      嘴撅 = 0.68;
      嘴笑宽 = 0.86;
      腮鼓 = 1.24;
      红晕度 = 0.88;
      左眨闭 = 0.94;
      头看偏Y = Math.sin(t * 3.8) * 0.36;
      头歪Z = 0.28 + Math.cos(t * 3.8) * 0.10;
      头仰X = 0.08;
    } else if (是笑话) {
      // 笑话：乐得前仰后合，弯眼大笑甩双马尾
      上睑闭 = -0.20;
      下睑抬 = 0.12;
      眉高 = 0.08;
      眉倾 = 0.32;
      下巴张 = 0.52 + Math.sin(t * 17) * 0.14;
      嘴笑宽 = 1.38;
      红晕度 = 0.96;
      头仰X = -0.22 + Math.sin(t * 17) * 0.11;
      头歪Z = Math.sin(t * 6.2) * 0.24;
      头看偏Y = Math.cos(t * 4.5) * 0.20;
      左眨闭 = 0.84;
      右眨闭 = 0.84;
    } else if (是跳舞) {
      // 跳舞：甜美偶像节拍左右扭摆甩双马尾 + 交替眨眼
      const 舞拍 = t * 5.6;
      const 媚 = Math.sin(舞拍);
      上睑闭 = -0.74;
      下睑抬 = -0.22;
      眉高 = 0.07;
      眉倾 = 0.22;
      下巴张 = 0.22 + Math.abs(Math.sin(舞拍 * 2)) * 0.22;
      嘴笑宽 = 1.28;
      红晕度 = 0.86;
      头看偏Y = 媚 * 0.44;
      头歪Z = Math.cos(舞拍) * 0.28;
      头仰X = Math.sin(舞拍 * 2) * 0.14;
      左眨闭 = 媚 > 0.55 ? 0.94 : 0;
      右眨闭 = 媚 < -0.55 ? 0.94 : 0;
    } else if (是拐弯 || 漂移度 > 0.2 || Math.abs(侧偏) > 0.18) {
      // 拐弯歪头杀：外侧眼轻眨媚眼，歪着小脑袋嘴角甜笑
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : 1;
      上睑闭 = -0.72;
      下睑抬 = -0.32;
      眼皮倾 = 0.14;
      眉高 = 0.03;
      眉倾 = 0.12;
      瞳看X = 弯向 * 0.44;
      下巴张 = 0.18 + 漂移度 * 0.14;
      嘴笑宽 = 1.24;
      红晕度 = 0.74;
      if (弯向 > 0) 左眨闭 = 0.88;
      else 右眨闭 = 0.88;
      头看偏Y = 弯向 * (0.44 + 漂移度 * 0.24);
      头歪Z = -弯向 * (0.28 + 漂移度 * 0.16);
    } else if (有效速度 > 2.5) {
      上睑闭 = -0.78;
      下睑抬 = -0.44;
      眉高 = 0.02;
      眉倾 = 0.08;
      下巴张 = 0.10 + Math.sin(t * 6.5) * 0.03;
      嘴笑宽 = 1.16;
      红晕度 = 0.62;
      头看偏Y = 侧偏 * 0.32;
      头仰X = Math.min(0.12, 速度比 * 0.06);
    } else {
      // 等候闲停：温柔歪头卖萌，四处顾盼，甜甜微笑，伴随高频明显眨眼
      const 环顾 = Math.sin(t * 1.1);
      上睑闭 = -0.76;
      下睑抬 = -0.44;
      眉高 = 0.02 + Math.sin(t * 1.8) * 0.015;
      眉倾 = 0.10 + Math.sin(t * 1.3) * 0.08;
      瞳看X = 环顾 * 0.36;
      瞳看Y = Math.sin(t * 2.0) * 0.10;
      下巴张 = 0.05 + Math.max(0, Math.sin(t * 1.7)) * 0.05;
      嘴笑宽 = 1.16;
      红晕度 = 0.64;
      头看偏Y = 环顾 * 0.42;
      头歪Z = 0.12 * Math.sin(t * 1.45 + 0.6);
    }

    眉高 *= 夸张;
    眉倾 *= 夸张;
    下巴张 = Math.min(0.88, 下巴张 * (0.68 + 夸张 * 0.32));
    红晕度 = Math.min(1.0, 红晕度 * Math.max(0.95, 夸张));

    const 态 = this.表情态;
    const rate = 1 - Math.exp(-(是攻击 || 是倒车 || 是大喷 || 重创.激活 ? 32 : 是死亡 ? 18 : 14) * dt);
    const lerpV = (cur: number, tgt: number) => cur + (tgt - cur) * rate;
    态.眉高 = lerpV(态.眉高, 眉高);
    态.眉倾 = lerpV(态.眉倾, 眉倾);
    态.眉前探 = lerpV(态.眉前探, 眉前探);
    态.上睑闭 = lerpV(态.上睑闭, 上睑闭);
    态.下睑抬 = lerpV(态.下睑抬, 下睑抬);
    态.眼皮倾 = lerpV(态.眼皮倾, 眼皮倾);
    态.瞳缩 = lerpV(态.瞳缩, 瞳缩);
    态.瞳看X = lerpV(态.瞳看X, 瞳看X);
    态.瞳看Y = lerpV(态.瞳看Y, 瞳看Y);
    态.斗鸡 = lerpV(态.斗鸡, 斗鸡);
    态.下巴张 = lerpV(态.下巴张, 下巴张);
    态.下巴歪Z = lerpV(态.下巴歪Z, 下巴歪Z);
    态.嘴撅 = lerpV(态.嘴撅, 嘴撅);
    态.嘴笑宽 = lerpV(态.嘴笑宽, 嘴笑宽);
    态.腮鼓 = lerpV(态.腮鼓, 腮鼓);
    态.红晕度 = lerpV(态.红晕度, 红晕度);
    态.鼻孔张 = lerpV(态.鼻孔张, 鼻孔张);
    态.鼻红度 = lerpV(态.鼻红度, 鼻红度);
    态.舌伸 = lerpV(态.舌伸, 舌伸);
    态.舌甩 = lerpV(态.舌甩, 舌甩);
    态.舌歪 = lerpV(态.舌歪, 舌歪);
    态.青筋显 = lerpV(态.青筋显, 青筋显);
    态.汗滴显 = lerpV(态.汗滴显, 汗滴显);
    态.眩晕显 = lerpV(态.眩晕显, 眩晕显);
    态.头看偏Y = lerpV(态.头看偏Y, 头看偏Y);
    态.头仰X = lerpV(态.头仰X, 头仰X);
    态.头歪Z = lerpV(态.头歪Z, 头歪Z);
    态.左眨闭 = 左眨闭;
    态.右眨闭 = 右眨闭;

    const 地面Y = 获取局部地面高度(0, 0, 环境);
    const 飘波 = 是死亡
      ? Math.sin(t * 3.3) * 0.11 * (1 - (亡态?.倒 ?? 1)) * k
      : 是冲线
        ? Math.abs(Math.sin(t * 8.4)) * 0.64 * k
        : 是跳舞
          ? Math.abs(Math.sin(t * 5.6)) * 0.24 * k
          : 是笑话
            ? Math.abs(Math.sin(t * 8.5)) * 0.14 * k
            : 是吟唱
              ? Math.sin(t * 2.6) * 0.16 * k
              : Math.sin(t * (加速中 ? 7.0 : 3.3)) * (加速中 ? 0.08 : 0.11) * k;
    const 撞震偏移X = 是撞车 ? Math.sin(t * 28) * 0.13 * k : 0;
    const 撞震偏移Y = 是撞车 ? Math.abs(Math.sin(t * 22)) * 0.22 * k : 0;
    const 复高低 = 是复位 ? Math.sin(Math.min(1, 复相 / 0.72) * Math.PI) * 1.15 * k : 0;
    const 基础离地 = 是死亡 && 亡态
      ? (1.44 * 浮高 * (1 - 亡态.倒) + 0.92 * 亡态.倒 + 0.08 * 亡态.弹 + 0.06 * 亡态.蓄) * k
      : (1.44 * 浮高 + (是飞天 ? 0.42 : 是吟唱 ? 0.34 : 0)) * k;

    this.头飘枢.position.set(
      (是死亡 ? 0 : 惯性态.离心甩 * 0.10 + 攻横移) * k + 撞震偏移X,
      地面Y + 基础离地 + 飘波 + 撞震偏移Y + 复高低 + (是死亡 ? 0 : 惯性态.垂压 * 0.16 * k),
      (是死亡 ? 0 : 惯性态.纵拉 * 0.10 + 攻前移Z) * k
    );

    const 冲线弹缩 = 是冲线 ? Math.sin(t * 16.8 - 0.65) * 0.08 : 0;
    const 弹压Y = 是死亡 && 亡态
      ? 1.0 - 0.12 * 亡态.弹 - 0.06 * 亡态.终倒
      : Math.max(0.84, Math.min(1.20, 1 + 惯性态.垂压 * 0.12 - 重创.扁压 * 0.22 + 冲线弹缩));
    const 弹胀XZ = 1 / Math.sqrt(弹压Y);
    this.头飘枢.scale.set(
      弹胀XZ * (1 + 重创.扁压 * 0.16),
      弹压Y,
      弹胀XZ * (1 + Math.max(0, 惯性态.纵拉) * 0.08)
    );

    const 起步抖 = 是嘲讽 ? Math.sin(t * 26) * 0.035 : 0;
    this.头本体枢.rotation.set(
      态.头仰X + (是死亡 ? 0 : 惯性态.纵拉 * 0.14) + 起步抖,
      态.头看偏Y + this.冲线旋转角 + (是复位 ? 复相 * Math.PI * 2 : 0),
      态.头歪Z - (是死亡 ? 0 : 惯性态.离心甩 * 0.14)
    );

    this.左眉枢.position.y = this.眉锚L[1] + 态.眉高 * k;
    this.右眉枢.position.y = this.眉锚R[1] + (态.眉高 + (是倒车 ? 0.04 : 0)) * k;
    this.左眉枢.position.z = this.眉锚L[2] + 态.眉前探 * k;
    this.右眉枢.position.z = this.眉锚R[2] + 态.眉前探 * k;
    this.左眉枢.rotation.z = 态.眉倾;
    this.右眉枢.rotation.z = -态.眉倾 + (是倒车 ? 0.16 : 0);

    const 眨L = Math.max(0, Math.min(1, 态.左眨闭));
    const 眨R = Math.max(0, Math.min(1, 态.右眨闭));
    const 左单眼wink = 眨L > 0.72 && 眨R < 0.35;
    const 右单眼wink = 眨R > 0.72 && 眨L < 0.35;
    const 左上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨L));
    const 右上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨R));
    const 左下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨L));
    const 右下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨R));
    this.左上眼皮.rotation.set(左上闭, 0, -态.眼皮倾);
    this.右上眼皮.rotation.set(右上闭, 0, 态.眼皮倾);
    this.左下眼皮.rotation.set(-左下抬, 0, 态.眼皮倾 * 0.65);
    this.右下眼皮.rotation.set(-右下抬, 0, -态.眼皮倾 * 0.65);
    // 睁大眼皮退回眼眶之后时及时隐藏，防止边缘穿出颞额/苹果肌；眨眼或闭眼时才覆盖出来
    this.左上眼皮.visible = 左上闭 > -0.58;
    this.右上眼皮.visible = 右上闭 > -0.58;
    this.左下眼皮.visible = 左下抬 > -0.34;
    this.右下眼皮.visible = 右下抬 > -0.34;

    this.左笑眼弧.visible = 左单眼wink && !是打晕;
    this.右笑眼弧.visible = 右单眼wink && !是打晕;
    this.左眼眶框.visible = !this.左笑眼弧.visible && !是打晕 && 眨L < 0.68;
    this.右眼眶框.visible = !this.右笑眼弧.visible && !是打晕 && 眨R < 0.68;

    const 要闪星L = 左单眼wink && (是倒车 || (是攻击 && 攻相01 >= 0.15 && 攻相01 < 0.75));
    const 要闪星R = 右单眼wink && (是倒车 || (是攻击 && 攻相01 >= 0.15 && 攻相01 < 0.75));
    this.左闪亮星.visible = 要闪星L;
    this.右闪亮星.visible = 要闪星R;
    if (要闪星L || 要闪星R) {
      const 星组 = 要闪星L ? this.左闪亮星 : this.右闪亮星;
      const 闪脉 = 0.86 + Math.sin(t * 14.0) * 0.28 + (是倒车 ? 0.22 : 0);
      星组.scale.setScalar(闪脉);
      星组.rotation.z = Math.sin(t * 7.5) * 0.24;
    }

    // 倒车回头 wink 脸颊小心动爱心飘起
    if (是倒车) {
      const 倒向 = 侧偏 >= 0 ? 1 : -1;
      this.倒车心材.opacity = 0.90;
      for (const h of this.倒车心动组) {
        const u = (t * 1.45 + h.phase) % 1;
        h.mesh.visible = true;
        h.mesh.position.set(
          倒向 * (0.58 + u * 0.26 * h.side) * k,
          h.baseY + u * 0.36 * k,
          (0.46 + 0.10 * Math.sin(u * Math.PI)) * k
        );
        const pop = Math.sin(u * Math.PI);
        h.mesh.scale.setScalar(0.65 + pop * 0.65);
        h.mesh.rotation.set(0, Math.sin(t * 5 + h.phase) * 0.2, Math.sin(u * 8) * 0.22);
      }
    } else {
      for (const h of this.倒车心动组) h.mesh.visible = false;
    }

    // 驱动飞吻立体大爱心弹道 + 冲击唇波环
    const 飞吻进度 = 是攻击 && 攻相01 >= 0.14 && 攻相01 < 0.94 ? (攻相01 - 0.14) / 0.80 : -1;
    if (飞吻进度 >= 0) {
      this.飞吻喷射组.visible = true;
      const u = 飞吻进度;
      const dist = (0.18 + Math.pow(u, 0.72) * 4.45) * k;
      const floatY = (0.48 * Math.sin(u * Math.PI) + 0.22 * u) * k;
      this.主爱心弹.position.set(0, floatY, dist);
      const pop = 0.78 + Math.sin(Math.min(1, u * 1.9) * Math.PI) * 0.66;
      this.主爱心弹.scale.setScalar(pop);
      this.主爱心弹.rotation.set(0, Math.sin(u * 9) * 0.32, Math.sin(u * 12) * 0.22);
      const alpha = u < 0.76 ? 0.96 : Math.max(0, 0.96 * (1 - (u - 0.76) / 0.24));
      this.爱心材.opacity = alpha;
      this.金心材.opacity = alpha;

      if (u < 0.42) {
        const ru = u / 0.42;
        this.飞吻唇波环.visible = true;
        this.飞吻唇波环.position.set(0, 0.04 * k, (0.14 + ru * 1.15) * k);
        const rs = 0.55 + ru * 1.65;
        this.飞吻唇波环.scale.set(rs, rs, 1);
        this.飞吻波材.opacity = (1 - ru) * 0.88;
      } else {
        this.飞吻唇波环.visible = false;
      }

      for (let i = 0; i < this.爱心飞沫组.length; i++) {
        const 小心 = this.爱心飞沫组[i];
        const cfg = this.爱心飞沫偏置[i];
        const du = (u - cfg.delay) / (1 - cfg.delay);
        if (du <= 0 || du >= 1) {
          小心.visible = false;
        } else {
          小心.visible = true;
          const p = Math.pow(du, 0.74);
          小心.position.set(
            cfg.vx * p * 1.75 * k,
            (cfg.vy * p * 1.45 + 0.28 * Math.sin(du * Math.PI)) * k,
            (0.14 + cfg.vz * p * 4.10) * k
          );
          小心.rotation.z = Math.sin(t * 14 + i) * 0.46;
          小心.scale.setScalar(0.88 + 0.48 * Math.sin(du * Math.PI));
        }
      }
    } else {
      this.飞吻喷射组.visible = false;
    }

    this.左瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X - 态.斗鸡, 0);
    this.右瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X + 态.斗鸡, 0);
    this.左瞳孔片.scale.set(态.瞳缩, 态.瞳缩 * 1.02, 0.12);
    this.右瞳孔片.scale.set(态.瞳缩, 态.瞳缩 * 1.02, 0.12);

    const 显示眩晕 = 态.眩晕显 > 0.35;
    this.左眩晕眼.visible = 显示眩晕;
    this.右眩晕眼.visible = 显示眩晕;
    if (显示眩晕) {
      this.左眩晕眼.rotation.z = t * 14;
      this.右眩晕眼.rotation.z = -t * 14;
    }

    this.鼻子网.scale.set(态.鼻孔张, 1, 1);
    this.鼻材.color.copy(this.肤色RGB).lerp(this.鼻红RGB, 态.鼻红度);

    const 鼓差 = Math.max(0, 态.腮鼓 - 1.04);
    if (鼓差 > 0.01) {
      this.左腮帮.visible = true;
      this.右腮帮.visible = true;
      const sc = 0.56 + 鼓差 * 1.45;
      this.左腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
      this.右腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
    } else {
      this.左腮帮.visible = false;
      this.右腮帮.visible = false;
    }
    this.红晕材.opacity = 态.红晕度 * 0.68;

    const 张口度 = Math.max(0.03, 态.下巴张);
    const 显嘟嘴 = 态.嘴撅 > 0.36;
    this.嘟嘴环.visible = 显嘟嘴;
    this.上唇枢.visible = !显嘟嘴;
    this.下唇枢.visible = !显嘟嘴;

    if (显嘟嘴) {
      const p = 0.66 + 态.嘴撅 * 0.44;
      this.嘟嘴环.scale.set(p, p * (0.95 + Math.sin(t * 18) * 0.08 * (亡态 ? 1 - 亡态.倒 : 1)), 1.05);
      this.嘴腔片.visible = true;
      this.嘴腔片.scale.set(0.28 * p, 0.24 * p, 0.16);
      this.上牙排.visible = false;
      this.下牙排.visible = false;
    } else {
      const 嘴宽 = 态.嘴笑宽;
      const 开口量 = Math.max(0, 张口度 - 0.11);
      this.嘴腔片.visible = 开口量 > 0.01;
      this.嘴腔片.scale.set(0.84 * 嘴宽, 0.08 + 开口量 * 0.85, 0.18);
      this.上唇枢.position.set(0, (0.002 + 开口量 * 0.056) * k, 0);
      this.上唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.position.set(0, (-0.002 - 开口量 * 0.155) * k, -开口量 * 0.018 * k);
      this.下唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.rotation.z = 态.下巴歪Z * 0.6;
      this.上牙排.visible = 张口度 > 0.24;
      this.上牙排.position.set(0, (0.018 + 开口量 * 0.038) * k, 0.002 * k);
      this.下牙排.visible = 张口度 > 0.38;
      this.下牙排.position.set(0, (-0.020 - 开口量 * 0.105) * k, -0.002 * k);
    }

    // 女孩不吐舌头，张嘴时保持干干净净的洁白牙齿与粉嫩唇瓣
    this.舌头枢.visible = false;

    const 吹气感 = Math.max(0, 态.嘴撅 * (加速中 ? 1.0 : 0.0));
    this.喷气风环.visible = 吹气感 > 0.25;
    if (this.喷气风环.visible) {
      const f = (t * 4.5) % 1;
      this.喷气风环.position.set(0, -0.32 * k, this.嘴基准Z + (0.12 + f * 0.56) * k);
      const rs = 0.55 + f * 1.1;
      this.喷气风环.scale.set(rs, rs, 1);
      this.喷气风材.opacity = (1 - f) * 吹气感 * 0.68;
    }

    // 活蹦乱跳的双马尾 + 呆毛 + 摇晃耳坠物理摆动
    const 耳扇 = 是冲线 ? Math.sin(t * 18) * 0.32 : 是死亡 ? 0 : Math.sin(t * 5.2) * 0.05;
    const 耳贴 = 是死亡 ? 0 : Math.min(0.32, 速度比 * 0.16);
    this.左耳枢.rotation.y = -0.26 - 耳贴 + 耳扇;
    this.右耳枢.rotation.y = 0.26 + 耳贴 - 耳扇;

    const 耳坠摆Z = 是死亡 ? 0 : -惯性态.离心甩 * 0.36 + Math.sin(t * 6.5) * 0.12 + (是冲线 ? 0.55 : 0);
    const 耳坠摆X = 是死亡 ? 0 : Math.min(0.45, 速度比 * 0.22 + 惯性态.纵拉 * 0.24);
    this.左耳坠枢.rotation.set(耳坠摆X, 0, 耳坠摆Z);
    this.右耳坠枢.rotation.set(耳坠摆X, 0, 耳坠摆Z);

    if (是死亡 && 亡态) {
      // 倒地时双马尾随跌落逐渐向头后方铺开贴地，绝不向下穿入地面
      const d = 亡态.倒;
      const b = 亡态.弹;
      const f = 1 - d;
      this.左辫枢.rotation.set(1.32 * d + 0.14 * b, -0.22 * d, 0.08 * f + 0.55 * d);
      this.右辫枢.rotation.set(1.42 * d + 0.14 * b, 0.22 * d, -0.08 * f - 0.22 * d);
      this.顶呆毛枢.rotation.set(-0.15 * 亡态.蓄 + 0.25 * d, 0, 0.08 * f + 0.35 * d);
    } else if (是吟唱) {
      const 飘 = Math.sin(t * 3.5) * 0.14;
      this.左辫枢.rotation.set(0.18 + Math.sin(t * 2.8) * 0.08, 0, 0.72 + 飘);
      this.右辫枢.rotation.set(0.18 + Math.cos(t * 2.8) * 0.08, 0, -0.72 - 飘);
      this.顶呆毛枢.rotation.set(-0.22 + Math.sin(t * 4.5) * 0.14, 0, Math.cos(t * 3.2) * 0.12);
    } else {
      const 辫后飘 = 是急刹 ? -0.58 : Math.min(0.68, 速度比 * 0.38 + (是大喷 ? 0.24 : 0));
      const 辫外甩 = 是冲线
        ? 0.92 + Math.sin(t * 16.8) * 0.16
        : 0.08 + Math.min(0.36, 速度比 * 0.14) + Math.sin(t * (是冲线 ? 16.8 : 4.2 + 速度比 * 4.5)) * (0.06 + 速度比 * 0.04) - 惯性态.垂压 * 0.45;
      const 辫攻击摆L = 是普攻 ? Math.sin(攻相01 * Math.PI) * 0.55 : 是侧攻 ? -攻向 * 0.48 : 0;
      const 辫攻击摆R = 是普攻 ? -Math.sin(攻相01 * Math.PI) * 0.55 : 是侧攻 ? 攻向 * 0.48 : 0;
      const 舞辫摆 = 是跳舞 ? Math.sin(t * 5.6) * 0.28 : 是笑话 ? Math.sin(t * 17) * 0.16 : 0;
      this.左辫枢.rotation.set(辫后飘 + Math.sin(t * 7.2) * 0.06, -Math.min(0.42, 速度比 * 0.22), 辫外甩 - 惯性态.离心甩 * 0.28 + 辫攻击摆L + 舞辫摆);
      this.右辫枢.rotation.set(辫后飘 + Math.cos(t * 7.2) * 0.06, Math.min(0.42, 速度比 * 0.22), -辫外甩 - 惯性态.离心甩 * 0.28 + 辫攻击摆R + 舞辫摆);

      const 风压 = Math.min(0.62, 速度比 * 0.28 + (是大喷 ? 0.26 : 0));
      this.顶呆毛枢.rotation.set(
        -风压 * 0.8 + Math.sin(t * (是冲线 ? 16.8 : 8.5 + 速度比 * 9)) * (是冲线 ? 0.34 : 0.12),
        是冲线 ? Math.sin(t * 14) * 0.3 : 0,
        -侧偏 * 0.30 + Math.cos(t * 7.5) * 0.08
      );
    }

    const 显青筋 = 态.青筋显 > 0.35;
    this.左青筋.visible = 显青筋;
    this.右青筋.visible = 显青筋;
    if (显青筋) {
      const pulse = 0.92 + Math.abs(Math.sin(t * 18)) * 0.30;
      this.左青筋.scale.set(pulse, pulse, pulse);
      this.右青筋.scale.set(pulse, pulse, pulse);
    }

    const 显汗 = 态.汗滴显 > 0.35;
    this.汗滴.visible = 显汗;
    if (显汗) {
      const drop = (t * 2.4) % 1;
      this.汗滴.position.y = (0.30 - drop * 0.24) * k;
      this.汗滴.scale.setScalar(0.8 + (1 - drop) * 0.35);
    }

    this.模型组.updateWorldMatrix(true, false);
    this.头飘枢.getWorldQuaternion(_人头四元数);
    _人头向量2.set(0, 0, -1).applyQuaternion(_人头四元数).normalize();

    for (let i = 0; i < this.残影队列.length; i++) {
      const g = this.残影队列[i];
      if (g.存活时间 < g.寿命) {
        g.存活时间 += dt;
        const 进度 = g.存活时间 / g.寿命;
        if (进度 >= 1) {
          g.mesh.visible = false;
        } else {
          g.mesh.visible = true;
          this.模型组.worldToLocal(_人头向量1.copy(g.世界坐标).addScaledVector(g.后移方向, 进度 * 1.45));
          g.mesh.position.copy(_人头向量1);
          g.mesh.quaternion.copy(g.世界四元数);
          const sc = 1 - 进度 * 0.20;
          g.mesh.scale.copy(g.总缩放).multiplyScalar(sc);
          const alpha = g.初始透明度 * Math.pow(1 - 进度, 1.5);
          g.头材.opacity = alpha;
          g.发材.opacity = alpha * 0.9;
        }
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线) {
      this.残影采样计时 += dt;
      const 间隔 = 是大喷 ? 0.028 : 是冲线 ? 0.036 : 0.042;
      if (this.残影采样计时 >= 间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.头飘枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_人头向量2, 0.22);
        this.头本体枢.getWorldQuaternion(可用.世界四元数);
        可用.总缩放.copy(this.头飘枢.scale);
        可用.后移方向.copy(_人头向量2);
        可用.头材.color.setHex(是冲线 ? 0xfacc15 : 是大喷 ? 0xf43f5e : 0xfda4af);
        可用.发材.color.setHex(是冲线 ? 0xf472b6 : 是大喷 ? 0xfbbf24 : 0xc084fc);
        可用.初始透明度 = 是大喷 ? 0.42 : 是冲线 ? 0.34 : 0.30;
        可用.存活时间 = 0;
        可用.寿命 = 0.22;
      }
    }
  }
}
