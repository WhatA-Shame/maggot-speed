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

let 缓存大脑袋肤质纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋肤质纹理(): THREE.CanvasTexture {
  if (缓存大脑袋肤质纹理) return 缓存大脑袋肤质纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // 贴图以近白透亮肤底为主（避免与 material.color 叠乘后皮肤发暗发黄），叠加柔和立体面部明暗
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#fffdfb');
  grad.addColorStop(0.32, '#fff9f5');
  grad.addColorStop(0.68, '#fbeee6');
  grad.addColorStop(0.88, '#ecd3c5');
  grad.addColorStop(1.0, '#c89b86');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // UV 正前脸在 x=128, y=256；左右眼窝略压暗显深邃，额鼻下巴微提亮
  for (const ex of [96, 160]) {
    const 眼窝影 = ctx.createRadialGradient(ex, 224, 4, ex, 224, 34);
    眼窝影.addColorStop(0, 'rgba(180, 110, 88, 0.22)');
    眼窝影.addColorStop(1, 'rgba(180, 110, 88, 0)');
    ctx.fillStyle = 眼窝影;
    ctx.fillRect(ex - 36, 188, 72, 72);

    const 颊暖晕 = ctx.createRadialGradient(ex, 278, 4, ex, 278, 42);
    颊暖晕.addColorStop(0, 'rgba(255, 132, 118, 0.22)');
    颊暖晕.addColorStop(1, 'rgba(255, 132, 118, 0)');
    ctx.fillStyle = 颊暖晕;
    ctx.fillRect(ex - 44, 234, 88, 88);
  }

  // 鼻梁清亮高光 + 鼻头微暖桃晕 + 额头/下巴立体光感
  const 额亮 = ctx.createRadialGradient(128, 178, 6, 128, 178, 52);
  额亮.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  额亮.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = 额亮;
  ctx.fillRect(74, 124, 108, 108);

  const 鼻暖 = ctx.createRadialGradient(128, 268, 2, 128, 268, 26);
  鼻暖.addColorStop(0, 'rgba(255, 145, 125, 0.16)');
  鼻暖.addColorStop(1, 'rgba(255, 145, 125, 0)');
  ctx.fillStyle = 鼻暖;
  ctx.fillRect(100, 240, 56, 56);

  const 颏影 = ctx.createRadialGradient(128, 344, 2, 128, 344, 24);
  颏影.addColorStop(0, 'rgba(165, 95, 76, 0.16)');
  颏影.addColorStop(1, 'rgba(165, 95, 76, 0)');
  ctx.fillStyle = 颏影;
  ctx.fillRect(102, 318, 52, 52);

  const 颈底影 = ctx.createLinearGradient(0, 435, 0, 512);
  颈底影.addColorStop(0, 'rgba(120, 62, 46, 0)');
  颈底影.addColorStop(1, 'rgba(84, 38, 26, 0.42)');
  ctx.fillStyle = 颈底影;
  ctx.fillRect(0, 435, 512, 77);

  缓存大脑袋肤质纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋肤质纹理.wrapS = THREE.RepeatWrapping;
  缓存大脑袋肤质纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存大脑袋肤质纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋肤质纹理;
}

let 缓存大脑袋虹膜纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋虹膜纹理(): THREE.CanvasTexture {
  if (缓存大脑袋虹膜纹理) return 缓存大脑袋虹膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#150c07';
  ctx.fillRect(0, 0, 256, 256);

  // 清晰深邃外角膜缘 + 暖栗琥珀渐变虹膜
  const irisGrad = ctx.createRadialGradient(128, 134, 20, 128, 128, 122);
  irisGrad.addColorStop(0.0, '#180c06');
  irisGrad.addColorStop(0.32, '#6b3412');
  irisGrad.addColorStop(0.58, '#b4692c');
  irisGrad.addColorStop(0.80, '#5a2b0f');
  irisGrad.addColorStop(0.93, '#1e0e06');
  irisGrad.addColorStop(1.0, '#0e0703');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // 细腻放射状虹膜纹理与下缘琥珀亮弧
  ctx.strokeStyle = 'rgba(251, 191, 114, 0.34)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rIn = 46 + (i % 3) * 6;
    const rOut = 104 + (i % 2) * 8;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * rIn, 128 + Math.sin(a) * rIn);
    ctx.lineTo(128 + Math.cos(a) * rOut, 128 + Math.sin(a) * rOut);
    ctx.stroke();
  }

  const 下琥珀 = ctx.createRadialGradient(128, 178, 8, 128, 178, 66);
  下琥珀.addColorStop(0, 'rgba(253, 214, 138, 0.42)');
  下琥珀.addColorStop(1, 'rgba(253, 214, 138, 0)');
  ctx.fillStyle = 下琥珀;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.fill();

  // 顶部上眼睑自然投下的弧形暗影，让眼睛瞬间立体有神
  const 顶睑影 = ctx.createLinearGradient(0, 12, 0, 122);
  顶睑影.addColorStop(0.0, 'rgba(14, 8, 5, 0.62)');
  顶睑影.addColorStop(0.55, 'rgba(14, 8, 5, 0.24)');
  顶睑影.addColorStop(1.0, 'rgba(14, 8, 5, 0)');
  ctx.fillStyle = 顶睑影;
  ctx.fillRect(0, 0, 256, 130);

  // 中央底瞳环（动态黑瞳孔由独立瞳孔片缩放，这里只铺深邃底瞳晕）
  ctx.fillStyle = '#070609';
  ctx.beginPath();
  ctx.arc(128, 128, 34, 0, Math.PI * 2);
  ctx.fill();

  缓存大脑袋虹膜纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋虹膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋虹膜纹理;
}

// 全头唯一基准轮廓函数：内嵌眼眶、一体化鼻梁根、苹果肌、立体下颌角与口腔内窝全在同一高精度头壳上顺滑成形
function 求人头轮廓点(
  nx: number,
  ny: number,
  nz: number,
  k: number,
  出向量: [number, number, number],
  带口窝 = true
) {
  let sx = 0.78;
  const sy = 0.96;
  let sz = 0.86;

  if (ny < 0) {
    const low = Math.min(1, -ny);
    // 保留清秀阳刚的下颌拐角线条，不再像一颗光滑鸡蛋
    const jawHold = Math.exp(-Math.pow((low - 0.42) / 0.22, 2)) * 0.032;
    sx = 0.78 - 0.32 * Math.pow(low, 1.58) + jawHold;
    sz = 0.86 - 0.23 * Math.pow(low, 1.66);
    if (low > 0.78) {
      const neckT = (low - 0.78) / 0.22;
      sx = sx * (1 - neckT * 0.28);
      sz = sz * (1 - neckT * 0.24);
    }
  } else {
    sx += Math.sin(Math.min(1, ny / 0.75) * Math.PI) * 0.028;
  }

  const x = nx * sx;
  let y = ny * sy;
  let z = nz * sz;

  if (nz > 0.16) {
    // 太阳穴略收平，前脸结构更立体
    const temple = Math.exp(-Math.pow((Math.abs(nx) - 0.66) / 0.16, 2) - Math.pow((ny - 0.24) / 0.24, 2)) * nz;
    z -= temple * 0.020;

    // 立体眉弓承托眼眶上缘
    const brow =
      Math.exp(-Math.pow((ny - 0.30) / 0.10, 2)) *
      Math.exp(-Math.pow((Math.abs(nx) - 0.28) / 0.25, 2)) *
      nz;
    z += brow * 0.044;

    // 明显内收的眼眶窝（眼球稳稳嵌进眶内，不再像金鱼泡外凸）
    const eyeL = Math.exp(-(Math.pow((nx - 0.33) / 0.18, 2) + Math.pow((ny - 0.14) / 0.15, 2))) * nz;
    const eyeR = Math.exp(-(Math.pow((nx + 0.33) / 0.18, 2) + Math.pow((ny - 0.14) / 0.15, 2))) * nz;
    z -= (eyeL + eyeR) * 0.072;

    // 一体化鼻梁根与山根平滑隆起，消除贴片鼻子的生硬边界
    const bridge =
      Math.exp(-Math.pow(nx / 0.11, 2)) *
      Math.exp(-Math.pow((ny - 0.06) / 0.16, 2)) *
      nz;
    z += bridge * 0.042;

    // 颧骨与苹果肌柔和托起眼底
    const cheekL = Math.exp(-(Math.pow((nx - 0.39) / 0.22, 2) + Math.pow((ny + 0.07) / 0.15, 2))) * nz;
    const cheekR = Math.exp(-(Math.pow((nx + 0.39) / 0.22, 2) + Math.pow((ny + 0.07) / 0.15, 2))) * nz;
    z += (cheekL + cheekR) * 0.040;

    // 口周柔和隆起承托唇形，口腔内凹槽仅收在大张嘴内部
    const lipRing = Math.exp(-(Math.pow(nx / 0.28, 2) + Math.pow((ny + 0.345) / 0.13, 2))) * nz;
    z += lipRing * 0.020;
    if (带口窝) {
      const mouthPit = Math.exp(-(Math.pow(nx / 0.15, 2) + Math.pow((ny + 0.36) / 0.075, 2))) * nz;
      z -= mouthPit * 0.042;
    }

    const chin = Math.exp(-(Math.pow(nx / 0.22, 2) + Math.pow((ny + 0.62) / 0.14, 2))) * Math.max(0, nz);
    z += chin * 0.058;
  }

  if (nz < -0.15) {
    const backOcc = Math.exp(-Math.pow((ny - 0.14) / 0.34, 2)) * (-nz);
    z -= backOcc * 0.045;
    if (ny < -0.45) {
      const nape = Math.min(1, (-ny - 0.45) / 0.45) * (-nz);
      z += nape * 0.14;
    }
  }

  if (y < -0.84) {
    y = -0.84 + (y + 0.84) * 0.48;
  }

  出向量[0] = x * k;
  出向量[1] = y * k;
  出向量[2] = z * k;
}

// 给定正脸期望的 (x, y)，精确反算出头颅前表面的 Z 坐标，让眉毛/鼻翼/嘴唇/红晕零误差贴在脸上
function 求前脸表面点(目标X: number, 目标Y: number, k: number, 带口窝 = true): [number, number, number] {
  const tx = 目标X / k;
  const ty = 目标Y / k;
  let nx = Math.max(-0.92, Math.min(0.92, tx / 0.78));
  let ny = Math.max(-0.92, Math.min(0.92, ty / 0.96));
  const out: [number, number, number] = [0, 0, 0];
  for (let iter = 0; iter < 5; iter++) {
    const r2 = nx * nx + ny * ny;
    const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
    求人头轮廓点(nx, ny, nz, 1.0, out, 带口窝);
    nx = Math.max(-0.95, Math.min(0.95, nx + (tx - out[0]) * 1.15));
    ny = Math.max(-0.95, Math.min(0.95, ny + (ty - out[1]) * 0.95));
  }
  const r2 = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
  求人头轮廓点(nx, ny, nz, k, out, 带口窝);
  return out;
}

function 创建精致人头几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 64, 52);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    求人头轮廓点(pos.getX(i), pos.getY(i), pos.getZ(i), k, p, true);
    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// 厚实立体外包发冠壳：严格包裹头顶、两侧及后脑勺外侧，边缘平滑收进刘海和鬓角之下，绝不出现锯齿破面
function 创建发冠壳几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 52, 40);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    求人头轮廓点(nx, ny, nz, k, p);

    const 额发际线Y = 0.44 - 0.07 * Math.exp(-Math.pow(nx / 0.22, 2)) - 0.26 * Math.pow(Math.min(1, Math.abs(nx) / 0.74), 2);
    const 侧后发缘Y = nz > 0.08 ? 额发际线Y : nz > -0.22 ? -0.14 : -0.60;
    const 混合缘Y =
      nz > 0.22
        ? 额发际线Y
        : nz > -0.22
          ? 侧后发缘Y + ((nz + 0.22) / 0.44) * (额发际线Y - 侧后发缘Y)
          : -0.60;

    const rawT = Math.max(0, Math.min(1, (ny - 混合缘Y) / 0.20));
    let 头发权重 = rawT * rawT * (3 - 2 * rawT);

    // 给左右耳朵留出避让凹口
    const 耳距 = Math.hypot((Math.abs(nx) - 0.90) / 0.24, (ny - 0.02) / 0.25, (nz + 0.02) / 0.28);
    if (耳距 < 1.0) {
      头发权重 *= Math.max(0, Math.pow(耳距, 2.2));
    }

    // 头发权重=0时轻微退到皮肤内 0.015*k，头发区则实打实外鼓 0.075..0.145*k
    const 蓬松 = 0.078 + 0.062 * Math.max(0, ny) + 0.036 * Math.max(0, -nz);
    const 发波 = Math.sin(Math.atan2(nx, nz) * 12 + ny * 5.5) * 0.015;
    const 外移 = (-0.016 + (蓬松 + 发波 + 0.016) * 头发权重) * k;
    p[0] += nx * 外移;
    p[1] += ny * 外移 * 1.04;
    p[2] += nz * 外移;

    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// 沿着人头球面轨迹放样的立体蓬松发束（扁椭圆横截面 + 法线严格朝外 + 绝不倒刺穿模）
function 创建贴头弧形发束几何(
  方向点组: [number, number, number][],
  外浮组: number[],
  半宽: number,
  半厚: number,
  k: number,
  局部偏移?: [number, number, number]
): THREE.BufferGeometry {
  const 弧点 = 方向点组.map(([dx, dy, dz], idx) => {
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    const p: [number, number, number] = [0, 0, 0];
    求人头轮廓点(nx, ny, nz, k, p);
    const lift = 外浮组[idx] * k;
    return new THREE.Vector3(
      p[0] + nx * lift - (局部偏移 ? 局部偏移[0] * k : 0),
      p[1] + ny * lift - (局部偏移 ? 局部偏移[1] * k : 0),
      p[2] + nz * lift - (局部偏移 ? 局部偏移[2] * k : 0)
    );
  });

  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 14;
  const 环段 = 10;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 头心偏移 = 局部偏移 ? new THREE.Vector3(-局部偏移[0] * k, -局部偏移[1] * k, -局部偏移[2] * k) : new THREE.Vector3();
  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(中心).sub(头心偏移).normalize();
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const 轮廓缩放 = (0.72 + 0.34 * Math.sin(t * Math.PI * 0.65)) * (1 - Math.pow(t, 1.8));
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
      // 经 T x N = B 验证：(a, b, a+1) 严格保证法线朝发束外侧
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

// 无缝融合雕塑人鼻（边界平滑埋入主头颅鼻梁与面颊之中，立体秀挺但绝不变成匹诺曹大长鼻）
function 创建雕塑人鼻几何(k: number): THREE.BufferGeometry {
  const NU = 16;
  const NS = 18;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU; // 0 = 鼻梁中段, 0.72 = 圆润鼻尖, 1.0 = 鼻小柱收进人中
    const y = (0.14 - u * 0.275) * k;
    let 突Z = 0;
    let 半宽 = 0.042 * k;
    if (u < 0.72) {
      const a = u / 0.72;
      突Z = (0.008 + Math.pow(a, 0.92) * 0.092) * k;
      半宽 = (0.036 + Math.pow(a, 1.65) * 0.048) * k;
    } else {
      const a = (u - 0.72) / 0.28;
      突Z = 0.100 * Math.cos(a * Math.PI * 0.5) * k;
      半宽 = (0.084 - a * 0.040) * k;
    }
    const 纵羽化 = Math.sin(u * Math.PI);
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1;
      const x = s * 半宽;
      const baseP = 求前脸表面点(x, y, k);
      const 鼻翼微鼓 =
        u > 0.52 && u < 0.88
          ? Math.sin(((u - 0.52) / 0.36) * Math.PI) *
            Math.exp(-Math.pow((Math.abs(s) - 0.62) / 0.24, 2)) *
            0.015 *
            k
          : 0;
      const c = Math.max(0, Math.cos(s * Math.PI * 0.5));
      const 边埋深 = (-0.022 + 0.022 * Math.pow(c, 0.75) * 纵羽化) * k;
      const z = baseP[2] + 边埋深 + 突Z * Math.pow(c, 1.05) * Math.pow(纵羽化, 0.35) + 鼻翼微鼓;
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

// 严格贴合前脸曲面的渐变有锋眉毛（眉头饱满、眉腰微扬、眉尾收尖，绝非两头切平的圆柱棒）
function 创建贴脸眉毛几何(k: number, sx: number, 锚点: [number, number, number]): THREE.BufferGeometry {
  const 采样: [number, number, number][] = [
    [-sx * 0.118, -0.010, 0.018],
    [-sx * 0.048, 0.014, 0.025],
    [sx * 0.028, 0.023, 0.026],
    [sx * 0.092, 0.010, 0.020],
    [sx * 0.145, -0.022, 0.008],
  ];
  const 点表: THREE.Vector3[] = [];
  const 半径表: number[] = [];
  for (const [dx, dy, r] of 采样) {
    const p = 求前脸表面点(锚点[0] + dx * k, 锚点[1] + dy * k, k);
    点表.push(new THREE.Vector3(p[0] - 锚点[0], p[1] - 锚点[1], p[2] - 锚点[2] + 0.010 * k));
    半径表.push(r * k);
  }
  return 创建渐变弯管曲线几何(点表, 半径表, 16, 8, true);
}

export class 漂浮大脑袋模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 头飘枢!: THREE.Group;
  private 头本体枢!: THREE.Group;
  private 头颅网!: THREE.Mesh;
  private 顶风发枢!: THREE.Group;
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
  private 口水喷射组!: THREE.Group;
  private 主口水弹!: THREE.Mesh;
  private 口水丝!: THREE.Mesh;
  private 口水飞沫组: THREE.Mesh[] = [];
  private 口水飞沫偏置: { vx: number; vy: number; vz: number; s0: number; delay: number }[] = [];
  private 口水材!: THREE.MeshStandardMaterial;
  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 左青筋!: THREE.Group;
  private 右青筋!: THREE.Group;
  private 汗滴!: THREE.Mesh;
  private 喷气风环!: THREE.Mesh;
  private 喷气风材!: THREE.MeshBasicMaterial;
  private 眉锚L: [number, number, number] = [0, 0, 0];
  private 眉锚R: [number, number, number] = [0, 0, 0];
  private 嘴基准Z = 0;
  private 肤色RGB = new THREE.Color(0xf4c39c);
  private 鼻红RGB = new THREE.Color(0xef5b5b);

  private 残影队列: 大脑袋残影单元[] = [];
  private 残影采样计时 = 0;
  private 眨眼计时 = 0.28;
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
    上睑闭: -0.70,
    下睑抬: -0.45,
    眼皮倾: 0,
    瞳缩: 1,
    瞳看X: 0,
    瞳看Y: 0,
    斗鸡: 0,
    下巴张: 0.04,
    下巴歪Z: 0,
    嘴撅: 0,
    嘴笑宽: 1,
    腮鼓: 1,
    红晕度: 0.22,
    鼻孔张: 1,
    鼻红度: 0,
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
    super('bighead', '漂浮大脑袋', '一颗飘在半空的巨大人头，顶着一头浓密碎发，五官表情跟着跑跳碰撞乱变');
    this.参数 = {
      体格大小: 1.0,
      悬浮高度: 1.0,
      表情夸张: 1.15,
      肤色: '#f4c39c',
      发色: '#261a14',
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '大脑袋尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '悬浮高度', 名称: '飘着离地高', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '表情夸张', 名称: '表情夸张度', 类型: '数字', 最小值: 0.6, 最大值: 1.6, 步长: 0.05, 默认值: 1.15 },
      { 键: '肤色', 名称: '皮肤颜色', 类型: '颜色', 默认值: '#f4c39c' },
      { 键: '发色', 名称: '头发眉毛色', 类型: '颜色', 默认值: '#261a14' },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    const 皮肤色值 = this.参数.肤色 || '#f4c39c';
    this.肤色RGB.set(皮肤hex或值(皮肤色值));

    const 肤材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB,
      map: 获取大脑袋肤质纹理(),
      roughness: 0.56,
      metalness: 0.02,
    });
    this.鼻材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(this.鼻红RGB, 0.12),
      roughness: 0.48,
      metalness: 0.02,
    });
    const 鼻孔材 = new THREE.MeshStandardMaterial({
      color: 0x3b1812,
      roughness: 0.9,
    });
    const 唇材 = new THREE.MeshStandardMaterial({
      color: 0xc86d63,
      roughness: 0.40,
      metalness: 0.02,
    });
    const 发材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#261a14',
      map: 获取大脑袋秀发纹理(),
      roughness: 0.48,
      metalness: 0.12,
    });
    const 眉材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#261a14',
      roughness: 0.68,
      metalness: 0.05,
    });
    const 眼眶影材 = new THREE.MeshStandardMaterial({
      color: 0x261712,
      roughness: 0.56,
    });
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.02,
    });
    const 虹膜材 = new THREE.MeshStandardMaterial({
      map: 获取大脑袋虹膜纹理(),
      roughness: 0.24,
      metalness: 0.05,
    });
    const 瞳孔材 = new THREE.MeshBasicMaterial({
      color: 0x060609,
    });
    const 角膜光泽材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.14,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const 高光白材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    const 眩晕材 = new THREE.MeshBasicMaterial({
      map: 获取大脑袋眩晕眼纹理(),
    });
    const 口腔材 = new THREE.MeshStandardMaterial({
      color: 0x3b0d14,
      roughness: 0.85,
    });
    const 牙齿材 = new THREE.MeshStandardMaterial({
      color: 0xfffdf6,
      roughness: 0.18,
      metalness: 0.04,
    });
    const 舌头材 = new THREE.MeshStandardMaterial({
      color: 0xf47284,
      roughness: 0.42,
      metalness: 0.02,
    });
    this.口水材 = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.14,
      transparent: true,
      opacity: 0.90,
    });
    const 脖底暗材 = new THREE.MeshStandardMaterial({
      color: 0x5c2b22,
      roughness: 0.85,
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
      map: 获取柔软红晕纹理(false),
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    // 1. 头飘枢 & 头本体枢（直接干干净净飘在半空，绝不放任何底座或地面圈）
    this.头飘枢 = new THREE.Group();
    this.头飘枢.position.set(0, 1.44 * 浮高 * k, 0);
    this.总枢.add(this.头飘枢);

    this.头本体枢 = new THREE.Group();
    this.头飘枢.add(this.头本体枢);

    // 3. 统一平滑人头主轮廓（无缝下颌与下巴，不拼多余球块）
    this.头颅网 = new THREE.Mesh(创建精致人头几何(k), 肤材);
    this.头颅网.castShadow = true;
    this.头颅网.receiveShadow = true;
    this.头本体枢.add(this.头颅网);

    const 颈底托 = new THREE.Mesh(new THREE.SphereGeometry(0.285 * k, 20, 12), 脖底暗材);
    颈底托.scale.set(1.0, 0.22, 0.95);
    颈底托.position.set(0, -0.84 * k, 0.01 * k);
    this.头本体枢.add(颈底托);

    // 4. 整套浓密立体三维发型（外包发冠壳 + 贴头弧形斜分刘海 + 两鬓 + 后脑两层蓬松发束 + 顶风飘发）
    const 发壳 = new THREE.Mesh(创建发冠壳几何(k), 发材);
    发壳.castShadow = true;
    发壳.receiveShadow = true;
    this.头本体枢.add(发壳);

    // 前额斜分碎刘海（六股贴着头壳表面弧度垂落额前，盖住发际线边缘又清晰露出眉毛和眼睛）
    const 前刘海配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.18, 0.72, 0.62], [0.06, 0.60, 0.76], [-0.04, 0.46, 0.85]], 外浮: [0.10, 0.09, 0.045], 宽: 0.145, 厚: 0.065 },
      { 路径: [[0.24, 0.68, 0.58], [0.18, 0.56, 0.72], [0.10, 0.43, 0.82]], 外浮: [0.10, 0.085, 0.045], 宽: 0.140, 厚: 0.062 },
      { 路径: [[0.04, 0.74, 0.62], [-0.10, 0.61, 0.75], [-0.22, 0.45, 0.80]], 外浮: [0.105, 0.09, 0.045], 宽: 0.150, 厚: 0.065 },
      { 路径: [[-0.14, 0.70, 0.60], [-0.29, 0.54, 0.70], [-0.42, 0.36, 0.72]], 外浮: [0.095, 0.085, 0.045], 宽: 0.145, 厚: 0.062 },
      { 路径: [[0.34, 0.62, 0.56], [0.46, 0.48, 0.64], [0.56, 0.31, 0.62]], 外浮: [0.095, 0.085, 0.045], 宽: 0.135, 厚: 0.060 },
      { 路径: [[-0.36, 0.58, 0.54], [-0.52, 0.40, 0.56], [-0.62, 0.22, 0.48]], 外浮: [0.095, 0.08, 0.045], 宽: 0.135, 厚: 0.058 },
    ];
    for (const cfg of 前刘海配置) {
      const 束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      束.castShadow = true;
      this.头本体枢.add(束);
    }

    // 两侧鬓角与耳后垂发（贴合脸颊与太阳穴下缘，左右脸轮廓干净利落）
    for (const sx of [-1, 1]) {
      const 鬓前 = new THREE.Mesh(
        创建贴头弧形发束几何(
          [
            [sx * 0.66, 0.34, 0.36],
            [sx * 0.74, 0.16, 0.28],
            [sx * 0.72, -0.06, 0.24],
          ],
          [0.08, 0.065, 0.032],
          0.115,
          0.052,
          k
        ),
        发材
      );
      鬓前.castShadow = true;
      this.头本体枢.add(鬓前);

      const 耳后 = new THREE.Mesh(
        创建贴头弧形发束几何(
          [
            [sx * 0.72, 0.28, -0.18],
            [sx * 0.70, 0.02, -0.28],
            [sx * 0.60, -0.28, -0.34],
          ],
          [0.09, 0.085, 0.05],
          0.155,
          0.072,
          k
        ),
        发材
      );
      耳后.castShadow = true;
      this.头本体枢.add(耳后);
    }

    // 后脑勺与后颈双层厚实立体发梢（追尾视角看过去是一整颗蓬松饱满、发丝分明的帅气人头后脑）
    const 后脑配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      // 上层后脑波浪发束
      { 路径: [[0.0, 0.66, -0.68], [0.0, 0.34, -0.88], [0.0, 0.02, -0.94]], 外浮: [0.13, 0.14, 0.11], 宽: 0.24, 厚: 0.095 },
      { 路径: [[0.30, 0.62, -0.64], [0.36, 0.30, -0.82], [0.34, -0.02, -0.84]], 外浮: [0.125, 0.135, 0.105], 宽: 0.22, 厚: 0.090 },
      { 路径: [[-0.30, 0.62, -0.64], [-0.36, 0.30, -0.82], [-0.34, -0.02, -0.84]], 外浮: [0.125, 0.135, 0.105], 宽: 0.22, 厚: 0.090 },
      // 下层后颈收束发尾
      { 路径: [[0.0, 0.08, -0.92], [0.0, -0.24, -0.86], [0.0, -0.58, -0.68]], 外浮: [0.12, 0.11, 0.07], 宽: 0.22, 厚: 0.088 },
      { 路径: [[0.26, 0.06, -0.86], [0.28, -0.24, -0.78], [0.22, -0.54, -0.62]], 外浮: [0.115, 0.105, 0.068], 宽: 0.19, 厚: 0.082 },
      { 路径: [[-0.26, 0.06, -0.86], [-0.28, -0.24, -0.78], [-0.22, -0.54, -0.62]], 外浮: [0.115, 0.105, 0.068], 宽: 0.19, 厚: 0.082 },
      { 路径: [[0.52, 0.04, -0.72], [0.50, -0.22, -0.64], [0.40, -0.48, -0.52]], 外浮: [0.105, 0.095, 0.062], 宽: 0.17, 厚: 0.076 },
      { 路径: [[-0.52, 0.04, -0.72], [-0.50, -0.22, -0.64], [-0.40, -0.48, -0.52]], 外浮: [0.105, 0.095, 0.062], 宽: 0.17, 厚: 0.076 },
    ];
    for (const cfg of 后脑配置) {
      const 后束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      后束.castShadow = true;
      this.头本体枢.add(后束);
    }

    // 头顶随风翻涌的蓬松发冠簇（跑跳大喷时会跟着迎风向后摆浪）
    const 顶枢锚: [number, number, number] = [0, 0.88, 0.06];
    this.顶风发枢 = new THREE.Group();
    this.顶风发枢.position.set(顶枢锚[0] * k, 顶枢锚[1] * k, 顶枢锚[2] * k);
    this.头本体枢.add(this.顶风发枢);
    const 顶发配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.0, 0.90, 0.20], [0.02, 0.94, -0.14], [0.02, 0.80, -0.52]], 外浮: [0.12, 0.22, 0.16], 宽: 0.18, 厚: 0.085 },
      { 路径: [[0.20, 0.86, 0.18], [0.24, 0.88, -0.16], [0.22, 0.74, -0.50]], 外浮: [0.11, 0.19, 0.14], 宽: 0.16, 厚: 0.078 },
      { 路径: [[-0.20, 0.86, 0.18], [-0.24, 0.88, -0.16], [-0.22, 0.74, -0.50]], 外浮: [0.11, 0.19, 0.14], 宽: 0.16, 厚: 0.078 },
      { 路径: [[0.05, 0.94, 0.05], [0.08, 0.98, -0.22], [0.10, 0.90, -0.46]], 外浮: [0.15, 0.28, 0.22], 宽: 0.13, 厚: 0.070 },
    ];
    for (const cfg of 顶发配置) {
      const 顶束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k, 顶枢锚), 发材);
      顶束.castShadow = true;
      this.顶风发枢.add(顶束);
    }

    // 5. 深嵌眼眶的立体大眼睛（同心圆球放入外层形变枢内，任意转动永不穿白；眼皮裁边不刺出眼眶）
    const 造眼球 = (sx: number) => {
      const eyeSurf = 求前脸表面点(sx * 0.275 * k, 0.14 * k, k);
      const R = 0.152 * k;
      const ex = 1.00;
      const ey = 1.04;
      const ez = 0.72;
      const 眼枢 = new THREE.Group();
      眼枢.position.set(eyeSurf[0], eyeSurf[1], eyeSurf[2] - 0.064 * k);
      眼枢.rotation.y = sx * 0.14;
      this.头本体枢.add(眼枢);

      const 眼球形变枢 = new THREE.Group();
      眼球形变枢.scale.set(ex, ey, ez);
      眼枢.add(眼球形变枢);

      const 眼白 = new THREE.Mesh(创建立体眼白几何(R, 1, 1, 1), 眼白材);
      眼球形变枢.add(眼白);

      const 瞳枢 = new THREE.Group();
      眼球形变枢.add(瞳枢);

      const 虹膜壳 = new THREE.Mesh(创建贴合虹膜罩几何(R * 1.018, 0.50), 虹膜材);
      瞳枢.add(虹膜壳);

      const 瞳孔片 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 14, 10), 瞳孔材);
      瞳孔片.scale.set(1.0, 1.02, 0.12);
      瞳孔片.position.set(0, 0, R * 1.024);
      瞳枢.add(瞳孔片);

      // 双点湿润角膜亮眸高光（贴于同心球面，跟着眼球视线灵动反光永不穿白）
      const 主高光 = new THREE.Mesh(new THREE.SphereGeometry(0.018 * k, 10, 8), 高光白材);
      主高光.scale.set(1.15, 0.92, 0.14);
      const p1 = new THREE.Vector3(-0.028 * k, 0.030 * k, R * 1.030).normalize().multiplyScalar(R * 1.030);
      主高光.position.copy(p1);
      主高光.rotation.z = -0.35;
      瞳枢.add(主高光);

      const 次高光 = new THREE.Mesh(new THREE.SphereGeometry(0.0085 * k, 8, 6), 高光白材);
      次高光.scale.set(1, 1, 0.14);
      const p2 = new THREE.Vector3(0.024 * k, -0.022 * k, R * 1.028).normalize().multiplyScalar(R * 1.028);
      次高光.position.copy(p2);
      瞳枢.add(次高光);

      const 角膜罩 = new THREE.Mesh(创建贴合虹膜罩几何(R * 1.046, 0.62), 角膜光泽材);
      眼球形变枢.add(角膜罩);

      // 固定眼眶上线（让睁眼状态下眼眶也有干净利落的立体眉睫折线）
      const 眼眶影线 = new THREE.Mesh(创建固定眼眶影线几何(R * 1.045, ex, ey, ez, sx, false, 0.010 * k), 眼眶影材);
      眼枢.add(眼眶影线);

      const 上皮 = new THREE.Mesh(创建弧形眼皮几何(R * 1.054, false), 肤材);
      const 睫毛线 = new THREE.Mesh(
        创建前缘睫毛弧几何(R * 1.058, 1, 1, 1, sx, false, 0.012 * k),
        眼眶影材
      );
      上皮.add(睫毛线);
      眼球形变枢.add(上皮);

      const 下皮 = new THREE.Mesh(创建弧形眼皮几何(R * 1.050, true), 肤材);
      眼球形变枢.add(下皮);

      const 眩晕片 = new THREE.Mesh(new THREE.CircleGeometry(0.136 * k, 20), 眩晕材);
      眩晕片.position.set(0, 0, R * ez * 1.07 + 0.018 * k);
      眩晕片.visible = false;
      眼枢.add(眩晕片);

      return { 眼枢, 瞳枢, 瞳孔片, 上皮, 下皮, 眩晕片 };
    };
    const 左眼组 = 造眼球(1);
    const 右眼组 = 造眼球(-1);
    this.左眼枢 = 左眼组.眼枢;
    this.右眼枢 = 右眼组.眼枢;
    this.左瞳枢 = 左眼组.瞳枢;
    this.右瞳枢 = 右眼组.瞳枢;
    this.左瞳孔片 = 左眼组.瞳孔片;
    this.右瞳孔片 = 右眼组.瞳孔片;
    this.左上眼皮 = 左眼组.上皮;
    this.右上眼皮 = 右眼组.上皮;
    this.左下眼皮 = 左眼组.下皮;
    this.右下眼皮 = 右眼组.下皮;
    this.左眩晕眼 = 左眼组.眩晕片;
    this.右眩晕眼 = 右眼组.眩晕片;

    // 6. 紧贴眉骨曲面的弧形渐尖浓眉
    this.眉锚L = 求前脸表面点(0.28 * k, 0.335 * k, k);
    this.眉锚R = 求前脸表面点(-0.28 * k, 0.335 * k, k);
    const 造眉毛 = (sx: number, 锚点: [number, number, number]) => {
      const 眉枢 = new THREE.Group();
      眉枢.position.set(锚点[0], 锚点[1], 锚点[2]);
      眉枢.add(new THREE.Mesh(创建贴脸眉毛几何(k, sx, 锚点), 眉材));
      this.头本体枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, this.眉锚L);
    this.右眉枢 = 造眉毛(-1, this.眉锚R);

    // 7. 无缝贴脸秀挺雕塑人鼻 + 藏在鼻翼底下的柔和鼻孔暗影槽（绝不再把两颗黑球贴在鼻尖前面）
    this.鼻子网 = new THREE.Mesh(创建雕塑人鼻几何(k), this.鼻材);
    this.鼻子网.castShadow = true;
    const 鼻尖表 = 求前脸表面点(0, -0.095 * k, k);
    for (const sx of [-1, 1]) {
      const 鼻孔槽 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * k, 8, 6), 鼻孔材);
      鼻孔槽.scale.set(1.2, 0.45, 0.72);
      鼻孔槽.position.set(sx * 0.028 * k, -0.106 * k, 鼻尖表[2] + 0.020 * k);
      this.鼻子网.add(鼻孔槽);
    }
    this.头本体枢.add(this.鼻子网);

    // 8. 顺滑前脸弧线上的嘴巴总枢 + 解剖渐变唇 + 弧形薄齿牙排 + 雕塑嘟嘴垫
    const 嘴心Y = -0.34 * k;
    const 求平滑唇面 = (x: number, y: number, kk: number) => 求前脸表面点(x, y, kk, false);
    const 嘴心表 = 求平滑唇面(0, 嘴心Y, k);
    this.嘴基准Z = 嘴心表[2];
    this.嘴巴总枢 = new THREE.Group();
    this.嘴巴总枢.position.set(0, 嘴心Y, this.嘴基准Z);
    this.头本体枢.add(this.嘴巴总枢);

    this.嘴腔片 = new THREE.Mesh(new THREE.SphereGeometry(0.142 * k, 18, 14), 口腔材);
    this.嘴腔片.scale.set(0.96, 0.14, 0.18);
    this.嘴腔片.position.set(0, 0, -0.022 * k);
    this.嘴腔片.visible = false;
    this.嘴巴总枢.add(this.嘴腔片);

    this.上牙排 = new THREE.Mesh(
      创建弧形扁牙排几何(0.118 * k, 0.042 * k, 嘴心Y, this.嘴基准Z, k, 求平滑唇面),
      牙齿材
    );
    this.上牙排.position.set(0, 0.052 * k, 0.002 * k);
    this.上牙排.visible = false;
    this.嘴巴总枢.add(this.上牙排);

    this.下牙排 = new THREE.Mesh(
      创建弧形扁牙排几何(0.106 * k, 0.038 * k, 嘴心Y, this.嘴基准Z, k, 求平滑唇面),
      牙齿材
    );
    this.下牙排.position.set(0, -0.054 * k, -0.002 * k);
    this.下牙排.visible = false;
    this.嘴巴总枢.add(this.下牙排);

    this.舌头枢 = new THREE.Group();
    this.舌头枢.position.set(0, -0.04 * k, 0.008 * k);
    const 舌片 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 12, 10), 舌头材);
    舌片.scale.set(1.00, 0.34, 1.25);
    舌片.position.set(0, 0, 0.056 * k);
    this.舌头枢.add(舌片);
    this.舌头枢.visible = false;
    this.嘴巴总枢.add(this.舌头枢);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.add(
      new THREE.Mesh(
        创建雕塑渐变唇几何(0.158 * k, 0.0175 * k, true, 嘴心Y, this.嘴基准Z, k, 求平滑唇面, 0.78, 0.006),
        唇材
      )
    );
    this.嘴巴总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.add(
      new THREE.Mesh(
        创建雕塑渐变唇几何(0.146 * k, 0.0195 * k, false, 嘴心Y, this.嘴基准Z, k, 求平滑唇面, 0.78, 0.005),
        唇材
      )
    );
    this.嘴巴总枢.add(this.下唇枢);

    this.嘟嘴环 = new THREE.Mesh(创建雕塑嘟嘴垫几何(0.052 * k, 0.019 * k), 唇材);
    this.嘟嘴环.position.set(0, 0, 0.014 * k);
    this.嘟嘴环.visible = false;
    this.嘴巴总枢.add(this.嘟嘴环);

    // 吐口水立体弹道与飞沫水珠（随嘴巴朝左或朝右狠狠喷出去）
    this.口水喷射组 = new THREE.Group();
    this.口水喷射组.position.set(0, 0, 0.04 * k);
    this.口水喷射组.visible = false;
    this.标记非导出特效(this.口水喷射组);
    this.嘴巴总枢.add(this.口水喷射组);

    this.主口水弹 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 12, 10), this.口水材);
    this.口水喷射组.add(this.主口水弹);

    const 口水丝几 = new THREE.CylinderGeometry(0.014 * k, 0.036 * k, 1.0 * k, 8);
    口水丝几.rotateX(Math.PI * 0.5);
    this.口水丝 = new THREE.Mesh(口水丝几, this.口水材);
    this.口水喷射组.add(this.口水丝);

    this.口水飞沫组 = [];
    this.口水飞沫偏置 = [
      { vx: 0.22, vy: 0.16, vz: 0.96, s0: 0.056, delay: 0.00 },
      { vx: -0.20, vy: 0.14, vz: 0.94, s0: 0.050, delay: 0.03 },
      { vx: 0.12, vy: -0.10, vz: 1.04, s0: 0.044, delay: 0.05 },
      { vx: -0.14, vy: -0.06, vz: 1.00, s0: 0.048, delay: 0.02 },
      { vx: 0.30, vy: 0.02, vz: 0.88, s0: 0.038, delay: 0.06 },
      { vx: -0.28, vy: 0.05, vz: 0.90, s0: 0.040, delay: 0.04 },
      { vx: 0.06, vy: 0.24, vz: 0.92, s0: 0.036, delay: 0.07 },
      { vx: -0.05, vy: -0.18, vz: 0.86, s0: 0.042, delay: 0.08 },
      { vx: 0.18, vy: 0.10, vz: 0.78, s0: 0.032, delay: 0.10 },
      { vx: -0.16, vy: 0.12, vz: 0.80, s0: 0.034, delay: 0.09 },
    ];
    for (const cfg of this.口水飞沫偏置) {
      const 滴 = new THREE.Mesh(new THREE.SphereGeometry(cfg.s0 * k, 8, 6), this.口水材);
      this.口水喷射组.add(滴);
      this.口水飞沫组.push(滴);
    }

    // 9. 仅吹气或蓄力吐口水时才鼓出双腮 + 边缘羽化柔和脸颊红晕
    const 腮锚L = 求前脸表面点(0.39 * k, -0.22 * k, k);
    const 腮锚R = 求前脸表面点(-0.39 * k, -0.22 * k, k);
    const 腮几 = new THREE.SphereGeometry(0.18 * k, 14, 12);
    this.左腮帮 = new THREE.Mesh(腮几, 肤材);
    this.左腮帮.position.set(腮锚L[0] - 0.04 * k, 腮锚L[1], 腮锚L[2] - 0.06 * k);
    this.左腮帮.visible = false;
    this.右腮帮 = new THREE.Mesh(腮几, 肤材);
    this.右腮帮.position.set(腮锚R[0] + 0.04 * k, 腮锚R[1], 腮锚R[2] - 0.06 * k);
    this.右腮帮.visible = false;
    this.头本体枢.add(this.左腮帮, this.右腮帮);

    this.左红晕 = new THREE.Mesh(
      创建贴脸曲面红晕片几何(0.145 * k, 0.095 * k, 0.40 * k, -0.08 * k, k, 求前脸表面点),
      this.红晕材
    );
    this.右红晕 = new THREE.Mesh(
      创建贴脸曲面红晕片几何(0.145 * k, 0.095 * k, -0.40 * k, -0.08 * k, k, 求前脸表面点),
      this.红晕材
    );
    this.头本体枢.add(this.左红晕, this.右红晕);

    // 10. 雕塑级侧颅立体人耳（渐变耳轮 + 嵌壳耳窝 + 耳垂，绝非救生圈圆环）
    const 造耳朵 = (sx: number) => {
      const 耳枢 = 创建雕塑耳朵组(1.12 * k, sx, 肤材, this.鼻材);
      耳枢.position.set(sx * 0.775 * k, 0.01 * k, -0.02 * k);
      耳枢.rotation.y = -sx * 0.24;
      this.头本体枢.add(耳枢);
      return 耳枢;
    };
    this.左耳枢 = 造耳朵(1);
    this.右耳枢 = 造耳朵(-1);

    // 11. 漫画弧形立体青筋 + 水滴形大汗滴 + 吹气冲击风环
    const 造青筋 = (sx: number) => {
      const p = 求前脸表面点(sx * 0.44 * k, 0.44 * k, k);
      const 筋组 = 创建平滑青筋组(k, 青筋材);
      筋组.position.set(p[0], p[1], p[2] + 0.036 * k);
      筋组.rotation.set(-0.22, sx * 0.52, 0);
      筋组.visible = false;
      this.头本体枢.add(筋组);
      return 筋组;
    };
    this.左青筋 = 造青筋(1);
    this.右青筋 = 造青筋(-1);

    const 汗锚 = 求前脸表面点(-0.60 * k, 0.28 * k, k);
    this.汗滴 = new THREE.Mesh(创建光滑水滴几何(0.056 * k, 0.175 * k), 汗滴材);
    this.汗滴.position.set(汗锚[0] - 0.02 * k, 汗锚[1], 汗锚[2] + 0.04 * k);
    this.汗滴.rotation.set(0, 0, -0.16);
    this.汗滴.visible = false;
    this.头本体枢.add(this.汗滴);

    this.喷气风材 = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.喷气风环 = new THREE.Mesh(new THREE.TorusGeometry(0.15 * k, 0.022 * k, 8, 20), this.喷气风材);
    this.喷气风环.position.set(0, 嘴心Y, this.嘴基准Z + 0.14 * k);
    this.喷气风环.visible = false;
    this.标记非导出特效(this.喷气风环);
    this.头本体枢.add(this.喷气风环);

    // 12. 尾气挂点组
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 尾点 = new THREE.Object3D();
      尾点.position.set(sx * 0.28 * k, -0.66 * k, -0.58 * k);
      this.头飘枢.add(尾点);
      this.尾气挂点组.push(尾点);
    }

    // 13. 占位禁轨迹触点（保持贴地为 false 且无火花无烟，彻底屏蔽默认双轮车辙与烟尘）
    const 空挂点 = new THREE.Object3D();
    this.总枢.add(空挂点);
    this.漂移触点组 = [
      {
        键后缀: 'bighead-none',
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

    // 14. 加速残影池
    this.构建大脑袋残影队列(k);
  }

  private 构建大脑袋残影队列(k: number) {
    this.残影队列 = [];
    const 影头几 = 创建精致人头几何(k);
    const 影发几 = 创建发冠壳几何(k);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 头材 = new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0, depthWrite: false });
      const 发材 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false });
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

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻横移 = 0;
    let 攻前移Z = 0;
    let 攻甩头 = 0;
    let 攻鼓腮 = 1.0;
    let 攻撅嘴 = 0;
    let 攻笑宽 = 1.0;
    let 攻仰角 = 0;
    if (是普攻) {
      if (攻相01 < 0.22) {
        const a = 攻相01 / 0.22;
        攻前移Z = -0.22 * a;
        攻鼓腮 = 1.0 + 0.46 * a;
        攻撅嘴 = 0.82 * a;
        攻仰角 = -0.24 * a;
      } else if (攻相01 < 0.72) {
        const a = (攻相01 - 0.22) / 0.50;
        const snap = Math.min(1, a / 0.22);
        攻前移Z = -0.22 + snap * 0.78;
        攻鼓腮 = Math.max(0.88, 1.46 - snap * 0.58);
        攻撅嘴 = 1.0;
        攻笑宽 = 1.14;
        攻仰角 = 0.12;
      } else {
        const a = (攻相01 - 0.72) / 0.28;
        const 退 = 1 - a * a;
        攻前移Z = 0.56 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.24;
      }
    } else if (是侧攻) {
      if (攻相01 < 0.22) {
        // 蓄力嘬腮含口水：略微蓄势歪头，双腮猛鼓
        const a = 攻相01 / 0.22;
        攻横移 = -攻向 * 0.14 * a;
        攻甩头 = 攻向 * 0.45 * a;
        攻鼓腮 = 1.0 + 0.42 * a;
        攻撅嘴 = 0.72 * a;
        攻仰角 = 0.08 * a;
      } else if (攻相01 < 0.72) {
        // 狠狠拧头朝左或朝右把大口水喷出去
        const a = (攻相01 - 0.22) / 0.50;
        const snap = Math.min(1, a / 0.22);
        攻横移 = 攻向 * (-0.14 + snap * 0.58);
        攻甩头 = 攻向 * (0.45 + snap * 1.05);
        攻鼓腮 = Math.max(0.88, 1.42 - snap * 0.54);
        攻撅嘴 = 1.0;
        攻仰角 = -0.10;
      } else {
        // 吐完贼笑回正
        const a = (攻相01 - 0.72) / 0.28;
        const 退 = 1 - a * a;
        攻横移 = 攻向 * 0.44 * 退;
        攻甩头 = 攻向 * 1.50 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.24;
      }
    }

    const 是静止等候 = (this.当前动作 === '待机' && Math.abs(有效速度) <= 2.5) || 是起步;
    if (是静止等候 && !this.上帧静止等候) {
      this.眨眼计时 = Math.min(this.眨眼计时, 0.24);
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
          this.眨眼计时 = 1.05 + (Math.sin(t * 5.7) + 1) * 0.22;
        }
      } else {
        this.连眨余次 = 0;
        this.眨眼计时 = 1.7 + (Math.sin(t * 7.3) + 1) * 0.85;
      }
    }
    let 眨眼量 = 0;
    if (this.眨眼时长 > 0) {
      this.眨眼时长 = Math.max(0, this.眨眼时长 - dt);
      const p = Math.sin((this.眨眼时长 / Math.max(0.05, this.眨眼总长)) * Math.PI);
      眨眼量 = Math.min(1, Math.pow(Math.max(0, p), 0.68) * 1.12);
    }

    if (是冲线) {
      this.冲线旋转角 += dt * (7.8 + Math.sin(t * 6.0) * 1.4);
    } else if (this.冲线旋转角 !== 0) {
      const twopi = Math.PI * 2;
      let 余角 = this.冲线旋转角 % twopi;
      if (余角 > Math.PI) 余角 -= twopi;
      else if (余角 < -Math.PI) 余角 += twopi;
      this.表情态.头看偏Y += 余角;
      this.冲线旋转角 = 0;
    }

    let 眉高 = 0;
    let 眉倾 = 0;
    let 眉前探 = 0;
    let 上睑闭 = -0.70;
    let 下睑抬 = -0.45;
    let 眼皮倾 = 0;
    let 瞳缩 = 1.0;
    let 瞳看X = 侧偏 * 0.34;
    let 瞳看Y = 0;
    let 斗鸡 = 0;
    let 下巴张 = 0.04;
    let 下巴歪Z = 0;
    let 嘴撅 = 0;
    let 嘴笑宽 = 1.0;
    let 腮鼓 = 1.0;
    let 红晕度 = 0.18;
    let 鼻孔张 = 1.0;
    let 鼻红度 = 0.12;
    let 舌伸 = 0;
    let 舌甩 = 0;
    let 舌歪 = 0;
    let 青筋显 = 0;
    let 汗滴显 = 0;
    let 眩晕显 = 0;
    let 头看偏Y = 侧偏 * 0.42;
    let 头仰X = 0;
    let 头歪Z = -侧偏 * 0.20;
    let 左眨闭 = 眨眼量;
    let 右眨闭 = 眨眼量;

    if (重创.激活) {
      上睑闭 = 0.22;
      下睑抬 = 0.18;
      眼皮倾 = -0.32;
      眉高 = -0.04;
      眉倾 = -0.44;
      下巴张 = 0.28 + Math.abs(重创.震波) * 0.20;
      下巴歪Z = 重创.推向 * 0.15;
      腮鼓 = 1.18;
      青筋显 = 1;
      鼻红度 = 0.72;
      头仰X = -0.24 * 重创.包络;
      头歪Z = 重创.推向 * 0.38 * 重创.包络;
    } else if (是死亡 && 亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.倒;
      const b = 亡态.弹;
      上睑闭 = -0.72 + 0.44 * 蓄 + 1.0 * d;
      下睑抬 = -0.46 + 0.68 * d;
      眼皮倾 = -0.26 * d;
      眉高 = 0.04 * 蓄 - 0.04 * d;
      眉倾 = 0.32 * d;
      下巴张 = 0.04 + 0.34 * 蓄 + 0.28 * d;
      下巴歪Z = 0.22 * d;
      嘴笑宽 = 1.0 - 0.18 * d;
      舌伸 = 0.65 * d;
      舌歪 = 0.56 * d;
      红晕度 = 0.22 * (1 - d) + 0.05 * d;
      鼻红度 = 0.18 * (1 - d) + 0.06 * d;
      头看偏Y = -0.18 * 蓄 + 0.32 * d;
      头仰X = -0.18 * 蓄 + 0.28 * d;
      头歪Z = -0.14 * 蓄 + 1.38 * d - 0.15 * b;
      左眨闭 = Math.min(1, d * 1.18);
      右眨闭 = Math.min(1, d * 1.18);
    } else if (是吟唱) {
      上睑闭 = -0.18;
      下睑抬 = 0.02;
      眉高 = 0.06;
      眉倾 = 0.18;
      瞳看Y = 0.24;
      下巴张 = 0.28 + Math.sin(t * 7.2) * 0.12;
      嘴撅 = 0.46 + Math.sin(t * 7.2) * 0.20;
      红晕度 = 0.42;
      头看偏Y = Math.sin(t * 1.9) * 0.24;
      头仰X = -0.34 + Math.sin(t * 2.6) * 0.08;
      头歪Z = Math.cos(t * 1.9) * 0.12;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是打晕) {
      眩晕显 = 1;
      上睑闭 = -0.82;
      下睑抬 = -0.52;
      眉高 = 0.04;
      眉倾 = 0.28;
      下巴张 = 0.62 + Math.sin(t * 9) * 0.08;
      下巴歪Z = Math.sin(t * 7) * 0.16;
      嘴笑宽 = 0.82;
      舌伸 = 0.85;
      舌歪 = 0.42;
      舌甩 = Math.sin(t * 11) * 0.18;
      头看偏Y = Math.sin(t * 5.2) * 0.55;
      头歪Z = Math.cos(t * 6.4) * 0.34;
      头仰X = Math.sin(t * 4.4) * 0.22;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是撞车) {
      上睑闭 = 0.24;
      下睑抬 = 0.20;
      眼皮倾 = -0.34;
      眉高 = -0.04;
      眉倾 = -0.46;
      下巴张 = 0.22 + Math.abs(Math.sin(t * 22)) * 0.14;
      下巴歪Z = Math.sin(t * 18) * 0.14;
      腮鼓 = 1.16;
      红晕度 = 0.48;
      青筋显 = 1;
      鼻红度 = 0.78;
      头看偏Y = Math.sin(t * 14) * 0.35;
      头歪Z = Math.sin(t * 17) * 0.30;
    } else if (是急刹) {
      上睑闭 = -0.94;
      下睑抬 = -0.60;
      眉高 = 0.08;
      眉倾 = 0.32;
      瞳缩 = 0.48;
      瞳看Y = 0.10;
      下巴张 = 0.56;
      嘴撅 = 0.86;
      嘴笑宽 = 0.72;
      汗滴显 = 1;
      鼻孔张 = 1.18;
      头仰X = -0.32;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是攻击) {
      上睑闭 = 攻相01 < 0.22 ? -0.36 : -0.58;
      下睑抬 = -0.14;
      眼皮倾 = 0.22;
      眉高 = -0.03;
      眉倾 = -0.46;
      眉前探 = 0.025;
      瞳缩 = 0.74;
      瞳看X = 攻向 * 0.48;
      下巴张 = 0.05;
      嘴撅 = 攻撅嘴;
      嘴笑宽 = 攻笑宽;
      腮鼓 = 攻鼓腮;
      红晕度 = 0.42;
      鼻孔张 = 1.18;
      青筋显 = 攻相01 >= 0.22 && 攻相01 < 0.72 ? 1 : 0;
      头看偏Y = 攻甩头;
      头仰X = 攻仰角;
      头歪Z = -攻向 * 0.12;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是大喷 || (有氨气 && !是双喷)) {
      上睑闭 = -0.92;
      下睑抬 = -0.56;
      眉高 = 0.03;
      眉倾 = -0.52;
      眉前探 = 0.03;
      瞳缩 = 0.54;
      下巴张 = 0.80 + Math.sin(t * 28) * 0.06;
      嘴笑宽 = 1.22;
      腮鼓 = 0.92;
      鼻孔张 = 1.24;
      鼻红度 = 0.72;
      红晕度 = 0.50;
      舌伸 = 1.0;
      舌甩 = Math.sin(t * 36) * 0.45;
      青筋显 = 1;
      头仰X = 0.20;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是双喷) {
      const 律 = Math.sin(t * 7.5);
      const 鼓相 = Math.max(0, 律);
      上睑闭 = -0.56;
      下睑抬 = -0.26;
      眼皮倾 = 0.20;
      眉高 = -0.03;
      眉倾 = -0.38;
      瞳缩 = 0.82;
      瞳看X = Math.sin(t * 3.2) * 0.22 + 侧偏 * 0.26;
      下巴张 = 0.12 + (1 - 鼓相) * 0.34;
      嘴撅 = 鼓相 * 0.78;
      嘴笑宽 = 1.16 - 鼓相 * 0.22;
      腮鼓 = 1.0 + 鼓相 * 0.24;
      鼻孔张 = 1.12;
      鼻红度 = 0.42;
      红晕度 = 0.44;
      头看偏Y = Math.sin(t * 2.2) * 0.32 + 侧偏 * 0.45;
      头仰X = 0.14;
    } else if (是小喷) {
      上睑闭 = -0.48;
      下睑抬 = -0.20;
      眉高 = -0.02;
      眉倾 = -0.34;
      瞳缩 = 0.84;
      下巴张 = 0.04;
      嘴撅 = 1.0;
      嘴笑宽 = 0.70;
      腮鼓 = 1.28;
      红晕度 = 0.52;
      鼻孔张 = 1.15;
      鼻红度 = 0.42;
      头仰X = 0.12;
    } else if (是冲线) {
      const 媚眼 = Math.sin(t * 4.5);
      上睑闭 = -0.72;
      下睑抬 = -0.14;
      眉高 = 0.09;
      眉倾 = 0.26;
      瞳缩 = 1.18;
      下巴张 = 0.68 + Math.sin(t * 15) * 0.12;
      嘴笑宽 = 1.34;
      腮鼓 = 1.08;
      红晕度 = 0.96;
      鼻红度 = 0.46;
      舌伸 = 0.42;
      舌甩 = Math.sin(t * 16) * 0.18;
      左眨闭 = 媚眼 > 0.56 ? Math.min(1, ((媚眼 - 0.56) / 0.44) * 1.15) : 0;
      右眨闭 = 媚眼 < -0.56 ? Math.min(1, ((-媚眼 - 0.56) / 0.44) * 1.15) : 0;
      头看偏Y = 0;
      头仰X = -0.16 + Math.sin(t * 10.5) * 0.14;
      头歪Z = Math.sin(t * 6.8) * 0.25;
    } else if (是倒车) {
      上睑闭 = -0.56;
      下睑抬 = -0.24;
      眉高 = 0.04;
      眉倾 = 0.16;
      瞳缩 = 0.92;
      瞳看X = -侧偏 * 0.32;
      下巴张 = 0.04;
      嘴撅 = 0.46;
      汗滴显 = 0.7;
      头看偏Y = (侧偏 >= 0 ? 1 : -1) * 2.48;
      头仰X = -0.10;
      头歪Z = 0.14;
    } else if (是飞天 || 是空中滞空) {
      上睑闭 = -0.84;
      下睑抬 = -0.54;
      眉高 = 0.07;
      眉倾 = 0.20;
      瞳看Y = -0.24;
      下巴张 = 0.16;
      嘴撅 = 0.72;
      腮鼓 = 1.04;
      红晕度 = 0.32;
      头仰X = -0.18;
      头歪Z = Math.sin(t * 3.4) * 0.14;
    } else if (是嘲讽) {
      上睑闭 = -0.44;
      下睑抬 = -0.12;
      眼皮倾 = 0.22;
      眉高 = -0.02;
      眉倾 = -0.44;
      眉前探 = 0.02;
      斗鸡 = 0.10;
      下巴张 = 0.46 + Math.abs(Math.sin(t * 11)) * 0.14;
      下巴歪Z = Math.sin(t * 6.5) * 0.12;
      嘴笑宽 = 1.24;
      腮鼓 = 1.08;
      红晕度 = 0.56;
      鼻红度 = 0.34;
      舌伸 = 0.85;
      舌甩 = Math.sin(t * 14) * 0.45;
      头看偏Y = Math.sin(t * 3.8) * 0.38;
      头仰X = 0.16 + Math.sin(t * 7.6) * 0.08;
      头歪Z = Math.cos(t * 3.8) * 0.24;
    } else if (是笑话) {
      上睑闭 = -0.22;
      下睑抬 = 0.12;
      眉高 = 0.08;
      眉倾 = 0.32;
      下巴张 = 0.74 + Math.sin(t * 17) * 0.14;
      嘴笑宽 = 1.38;
      红晕度 = 0.88;
      鼻红度 = 0.48;
      头仰X = -0.26 + Math.sin(t * 17) * 0.13;
      头歪Z = Math.sin(t * 6.2) * 0.24;
      头看偏Y = Math.cos(t * 4.5) * 0.22;
      左眨闭 = 0.78;
      右眨闭 = 0.78;
    } else if (是跳舞) {
      const 舞拍 = t * 5.6;
      const 媚 = Math.sin(舞拍);
      上睑闭 = -0.70;
      下睑抬 = -0.22;
      眉高 = 0.06;
      眉倾 = 0.20;
      下巴张 = 0.26 + Math.abs(Math.sin(舞拍 * 2)) * 0.24;
      嘴笑宽 = 1.26;
      红晕度 = 0.68;
      头看偏Y = 媚 * 0.50;
      头歪Z = Math.cos(舞拍) * 0.28;
      头仰X = Math.sin(舞拍 * 2) * 0.16;
      左眨闭 = 媚 > 0.6 ? 0.9 : 0;
      右眨闭 = 媚 < -0.6 ? 0.9 : 0;
    } else if (是拐弯 || 漂移度 > 0.2 || Math.abs(侧偏) > 0.18) {
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : 1;
      上睑闭 = -0.64;
      下睑抬 = -0.34;
      眼皮倾 = 0.18;
      眉高 = -0.02;
      眉倾 = -0.30;
      瞳看X = 弯向 * 0.44;
      下巴张 = 0.16 + 漂移度 * 0.16;
      下巴歪Z = -弯向 * 0.08;
      嘴笑宽 = 1.16;
      腮鼓 = 1.06;
      红晕度 = 0.38;
      头看偏Y = 弯向 * (0.48 + 漂移度 * 0.28);
      头歪Z = -弯向 * (0.24 + 漂移度 * 0.18);
    } else if (有效速度 > 2.5) {
      上睑闭 = -0.72;
      下睑抬 = -0.46;
      眉倾 = -0.14;
      下巴张 = 0.08 + Math.sin(t * 6.5) * 0.03;
      头看偏Y = 侧偏 * 0.36;
      头仰X = Math.min(0.16, 速度比 * 0.08);
    } else {
      const 环顾 = Math.sin(t * 1.15);
      上睑闭 = -0.72;
      下睑抬 = -0.46;
      眉高 = Math.sin(t * 1.7) * 0.018;
      眉倾 = Math.sin(t * 1.3) * 0.12;
      瞳看X = 环顾 * 0.40;
      瞳看Y = Math.sin(t * 2.1) * 0.12;
      下巴张 = 0.04 + Math.max(0, Math.sin(t * 1.8)) * 0.05;
      嘴撅 = Math.max(0, Math.sin(t * 0.9)) * 0.26;
      头看偏Y = 环顾 * 0.52;
      头歪Z = Math.sin(t * 1.15) * 0.09;
    }

    眉高 *= 夸张;
    眉倾 *= 夸张;
    下巴张 = Math.min(0.92, 下巴张 * (0.68 + 夸张 * 0.32));
    红晕度 = Math.min(1.0, 红晕度 * 夸张);

    const 态 = this.表情态;
    const rate = 1 - Math.exp(-(是攻击 || 是大喷 || 重创.激活 ? 26 : 是死亡 ? 18 : 14) * dt);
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
      ? Math.sin(t * 3.1) * 0.11 * (1 - (亡态?.倒 ?? 1)) * k
      : 是冲线
        ? Math.abs(Math.sin(t * 8.4)) * 0.62 * k
        : 是跳舞
          ? Math.abs(Math.sin(t * 5.6)) * 0.26 * k
          : 是笑话
            ? Math.abs(Math.sin(t * 8.5)) * 0.16 * k
            : 是吟唱
              ? Math.sin(t * 2.6) * 0.16 * k
              : Math.sin(t * (加速中 ? 6.8 : 3.1)) * (加速中 ? 0.08 : 0.11) * k;
    const 撞震偏移X = 是撞车 ? Math.sin(t * 28) * 0.14 * k : 0;
    const 撞震偏移Y = 是撞车 ? Math.abs(Math.sin(t * 22)) * 0.24 * k : 0;
    const 复高低 = 是复位 ? Math.sin(Math.min(1, 复相 / 0.72) * Math.PI) * 1.15 * k : 0;
    const 基础离地 = 是死亡 && 亡态
      ? (1.44 * 浮高 * (1 - 亡态.倒) + 0.88 * 亡态.倒 + 0.08 * 亡态.弹 + 0.06 * 亡态.蓄) * k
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

    const 起步抖 = 是嘲讽 ? Math.sin(t * 26) * 0.04 : 0;
    this.头本体枢.rotation.set(
      态.头仰X + (是死亡 ? 0 : 惯性态.纵拉 * 0.14) + 起步抖,
      态.头看偏Y + this.冲线旋转角 + (是复位 ? 复相 * Math.PI * 2 : 0),
      态.头歪Z - (是死亡 ? 0 : 惯性态.离心甩 * 0.14)
    );

    // 眉毛贴脸移动倾角
    this.左眉枢.position.y = this.眉锚L[1] + 态.眉高 * k;
    this.右眉枢.position.y = this.眉锚R[1] + (态.眉高 + (是倒车 ? 0.04 : 0)) * k;
    this.左眉枢.position.z = this.眉锚L[2] + 态.眉前探 * k;
    this.右眉枢.position.z = this.眉锚R[2] + 态.眉前探 * k;
    this.左眉枢.rotation.z = 态.眉倾;
    this.右眉枢.rotation.z = -态.眉倾 + (是倒车 ? 0.16 : 0);

    const 眨L = Math.max(0, Math.min(1, 态.左眨闭));
    const 眨R = Math.max(0, Math.min(1, 态.右眨闭));
    const 左上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨L));
    const 右上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨R));
    const 左下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨L));
    const 右下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨R));
    this.左上眼皮.rotation.set(左上闭, 0, -态.眼皮倾);
    this.右上眼皮.rotation.set(右上闭, 0, 态.眼皮倾);
    this.左下眼皮.rotation.set(-左下抬, 0, 态.眼皮倾 * 0.65);
    this.右下眼皮.rotation.set(-右下抬, 0, -态.眼皮倾 * 0.65);
    this.左上眼皮.visible = 左上闭 > -0.58;
    this.右上眼皮.visible = 右上闭 > -0.58;
    this.左下眼皮.visible = 左下抬 > -0.34;
    this.右下眼皮.visible = 右下抬 > -0.34;

    // 驱动吐口水弹道与口水飞沫
    const 吐口水进度 = 是攻击 && 攻相01 >= 0.22 && 攻相01 < 0.72 ? (攻相01 - 0.22) / 0.50 : -1;
    if (吐口水进度 >= 0) {
      this.口水喷射组.visible = true;
      const u = 吐口水进度;
      const dist = (0.14 + Math.pow(u, 0.75) * 3.15) * k;
      const dropY = (0.16 * u - 0.85 * u * u) * k;
      this.主口水弹.position.set(0, dropY, dist);
      const splash = u > 0.78 ? 1 + (u - 0.78) * 3.2 : 1;
      this.主口水弹.scale.set(0.76 * splash, 0.76 * splash, (1.9 - u * 0.7) / splash);
      this.口水材.opacity = u < 0.72 ? 0.92 : Math.max(0, 0.92 * (1 - (u - 0.72) / 0.28));

      if (u < 0.45) {
        this.口水丝.visible = true;
        const 丝长 = Math.max(0.15, dist * 0.95);
        this.口水丝.position.set(0, dropY * 0.45, 丝长 * 0.5);
        this.口水丝.scale.set(1 - u * 1.4, 1 - u * 1.4, 丝长 / k);
      } else {
        this.口水丝.visible = false;
      }

      for (let i = 0; i < this.口水飞沫组.length; i++) {
        const 滴 = this.口水飞沫组[i];
        const cfg = this.口水飞沫偏置[i];
        const du = (u - cfg.delay) / (1 - cfg.delay);
        if (du <= 0 || du >= 1) {
          滴.visible = false;
        } else {
          滴.visible = true;
          const p = Math.pow(du, 0.8);
          滴.position.set(
            cfg.vx * p * 1.35 * k,
            (cfg.vy * p * 1.15 - 0.95 * du * du) * k,
            (0.08 + cfg.vz * p * 3.0) * k
          );
          滴.scale.set(1, 1, 1.45 - du * 0.4);
        }
      }
    } else {
      this.口水喷射组.visible = false;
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
    this.红晕材.opacity = 态.红晕度 * 0.58;

    const 张口度 = Math.max(0.03, 态.下巴张);
    const 显嘟嘴 = 态.嘴撅 > 0.34;
    this.嘟嘴环.visible = 显嘟嘴;
    this.上唇枢.visible = !显嘟嘴;
    this.下唇枢.visible = !显嘟嘴;

    if (显嘟嘴) {
      const p = 0.64 + 态.嘴撅 * 0.44;
      this.嘟嘴环.scale.set(p, p * (0.95 + Math.sin(t * 18) * 0.08), 1.05);
      this.嘴腔片.visible = true;
      this.嘴腔片.scale.set(0.32 * p, 0.28 * p, 0.16);
      this.上牙排.visible = false;
      this.下牙排.visible = false;
    } else {
      const 嘴宽 = 态.嘴笑宽;
      const 开口量 = Math.max(0, 张口度 - 0.11);
      this.嘴腔片.visible = 开口量 > 0.01;
      this.嘴腔片.scale.set(0.88 * 嘴宽, 0.08 + 开口量 * 0.90, 0.18);
      this.上唇枢.position.set(0, (0.003 + 开口量 * 0.058) * k, 0);
      this.上唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.position.set(0, (-0.003 - 开口量 * 0.165) * k, -开口量 * 0.020 * k);
      this.下唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.rotation.z = 态.下巴歪Z * 0.6;
      this.上牙排.visible = 张口度 > 0.24;
      this.上牙排.position.set(0, (0.020 + 开口量 * 0.040) * k, 0.002 * k);
      this.下牙排.visible = 张口度 > 0.38;
      this.下牙排.position.set(0, (-0.022 - 开口量 * 0.110) * k, -0.002 * k);
    }

    const 显舌头 = (态.舌伸 > 0.10 || 张口度 > 0.40) && !显嘟嘴;
    this.舌头枢.visible = 显舌头;
    if (显舌头) {
      this.舌头枢.position.set(0, (-0.038 - 张口度 * 0.055) * k, (0.012 + 态.舌伸 * 0.055) * k);
      this.舌头枢.rotation.set(0.18 + 态.舌甩 * 0.32, 态.舌甩 * 0.38, 态.舌歪);
    }

    const 吹气感 = Math.max(0, 态.嘴撅 * (加速中 ? 1.0 : 0.0));
    this.喷气风环.visible = 吹气感 > 0.25;
    if (this.喷气风环.visible) {
      const f = (t * 4.5) % 1;
      this.喷气风环.position.set(0, -0.34 * k, this.嘴基准Z + (0.12 + f * 0.58) * k);
      const rs = 0.55 + f * 1.1;
      this.喷气风环.scale.set(rs, rs, 1);
      this.喷气风材.opacity = (1 - f) * 吹气感 * 0.68;
    }

    const 亡静 = 亡态 ? 1 - 亡态.倒 : 1;
    const 耳扇 = 是冲线 ? Math.sin(t * 18) * 0.34 : Math.sin(t * 5.2) * 0.06 * 亡静;
    const 耳贴 = Math.min(0.35, 速度比 * 0.18);
    this.左耳枢.rotation.y = -0.28 - 耳贴 + 耳扇;
    this.右耳枢.rotation.y = 0.28 + 耳贴 - 耳扇;

    const 风压 = Math.min(0.62, 速度比 * 0.28 + (是大喷 ? 0.26 : 0));
    this.顶风发枢.rotation.x =
      -风压 +
      Math.sin(t * (是冲线 ? 16.8 : 9 + 速度比 * 11)) * (是冲线 ? 0.24 : 0.08 + 风压 * 0.16) * 亡静;
    this.顶风发枢.rotation.z = -侧偏 * 0.22 + Math.cos(t * 8.5) * 0.05 * 亡静;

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
      this.汗滴.position.y = (0.32 - drop * 0.26) * k;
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
        可用.头材.color.setHex(是冲线 ? 0xfacc15 : 是大喷 ? 0xf97316 : 0xfdba74);
        可用.发材.color.setHex(是冲线 ? 0xf472b6 : 是大喷 ? 0xfacc15 : 0x38bdf8);
        可用.初始透明度 = 是大喷 ? 0.42 : 是冲线 ? 0.34 : 0.30;
        可用.存活时间 = 0;
        可用.寿命 = 0.22;
      }
    }
  }
}
