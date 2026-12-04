import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  动作类型,
  角色惯性器,
  二阶惯性弹簧,
  获取局部地面高度,
  平滑阶跃,
  计算倒地曲线,
  _临时向量,
  _临时向量2,
  _临时向量3,
  _临时四元数,
  _临时逆四元数,
  _临时模型四元数,
  _临时矩阵A,
  _临时矩阵B,
  _临时矩阵C,
  _临时欧拉,
  _负Y轴,
} from '../entityShared.ts';

function 平滑追随(当前: number, 目标: number, 速率: number, dt: number): number {
  return 当前 + (目标 - 当前) * (1 - Math.exp(-速率 * dt));
}

let 缓存屎壳郎甲纹: THREE.CanvasTexture | null = null;
let 缓存粪球纹理: THREE.CanvasTexture | null = null;
let 缓存粪球膜翅纹理: THREE.CanvasTexture | null = null;

function 创建屎壳郎甲纹(): THREE.CanvasTexture | null {
  if (缓存屎壳郎甲纹) return 缓存屎壳郎甲纹;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 油亮墨绿紫铜金属硬甲渐变
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#0f1712');
  g.addColorStop(0.28, '#1e3522');
  g.addColorStop(0.55, '#2b1d3d');
  g.addColorStop(0.82, '#1c3324');
  g.addColorStop(1, '#0c120e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // 纵向细条纹刻沟（典型蜣螂鞘翅纵纹）
  for (let x = 14; x < 512; x += 22) {
    ctx.strokeStyle = x % 44 === 14 ? 'rgba(6, 10, 8, 0.58)' : 'rgba(134, 239, 172, 0.16)';
    ctx.lineWidth = x % 44 === 14 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // 细小点刻与蹭土磨痕
  for (let i = 0; i < 620; i++) {
    const px = (i * 137 + 29) % 512;
    const py = (i * 211 + 41) % 512;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(180, 120, 40, 0.18)' : 'rgba(200, 255, 220, 0.14)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  缓存屎壳郎甲纹 = tex;
  return tex;
}

function 创建粪球纹理(): THREE.CanvasTexture | null {
  if (缓存粪球纹理) return 缓存粪球纹理;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 暖褐屎团子泥土杂草基底
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#5a3818');
  g.addColorStop(0.35, '#7c4e22');
  g.addColorStop(0.68, '#663e18');
  g.addColorStop(1, '#4a2c10');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // 粗泥块斑点与搓揉压纹
  for (let i = 0; i < 240; i++) {
    const x = (i * 173 + 31) % 512;
    const y = (i * 251 + 17) % 512;
    const r = 6 + (i % 18);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 23, 6, 0.42)' : i % 3 === 1 ? 'rgba(146, 98, 42, 0.36)' : 'rgba(104, 68, 22, 0.38)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 干稻草碎屑纤维线条
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 110; i++) {
    const sx = (i * 199 + 13) % 490;
    const sy = (i * 149 + 53) % 490;
    const ang = ((i * 47) % 314) / 100;
    const len = 14 + (i % 20);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(202, 168, 72, 0.62)' : 'rgba(161, 130, 46, 0.50)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 零星点缀几粒亮黄玉米粒斑点
  for (let i = 0; i < 28; i++) {
    const kx = (i * 223 + 71) % 496 + 8;
    const ky = (i * 307 + 29) % 496 + 8;
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(kx, ky, 5, 3.6, (i % 5) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  缓存粪球纹理 = tex;
  return tex;
}

function 创建粪球膜翅纹理(): THREE.CanvasTexture | null {
  if (缓存粪球膜翅纹理) return 缓存粪球膜翅纹理;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(180, 210, 120, 0.85)');
  g.addColorStop(0.5, 'rgba(220, 240, 165, 0.62)');
  g.addColorStop(1, 'rgba(245, 250, 210, 0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(42, 48, 22, 0.90)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.quadraticCurveTo(126, 14, 248, 34);
  ctx.stroke();

  ctx.lineWidth = 2.6;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(4, 20 + i * 26);
    ctx.quadraticCurveTo(116, 30 + i * 32, 242, 52 + i * 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  缓存粪球膜翅纹理 = tex;
  return tex;
}

function 创建眩晕眼白纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 偏暖奶白眼底带外圈微晕红影
  const cx = 128;
  const cy = 128;
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 126);
  bg.addColorStop(0, '#fffef5');
  bg.addColorStop(0.68, '#fef8dc');
  bg.addColorStop(0.88, '#fde2d2');
  bg.addColorStop(1, '#e8c4ad');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // 外圈淡淡发晕红丝环
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.26)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0.15, Math.PI * 1.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 90, Math.PI * 1.25, Math.PI * 2.05);
  ctx.stroke();

  // 粗实鲜明的眩晕蚊香螺旋纹（从瞳心一路绕到眼白外缘）
  ctx.strokeStyle = '#1c120b';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const 总圈 = 3.25;
  const 步数 = 180;
  for (let i = 0; i < 步数; i++) {
    const u0 = i / 步数;
    const u1 = (i + 1) / 步数;
    const a0 = u0 * 总圈 * Math.PI * 2;
    const a1 = u1 * 总圈 * Math.PI * 2;
    const r0 = 6 + u0 * 102;
    const r1 = 6 + u1 * 102;
    ctx.lineWidth = 4.8 + u0 * 5.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
    ctx.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.center.set(0.5, 0.5);
  return tex;
}

function 创建眩晕眼白球几何(半径: number, sx: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 18, 14);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const 镜像 = sx >= 0 ? 1 : -1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.max(0.02, Math.min(0.98, 0.5 + (x / 半径) * 0.46 * 镜像));
    const v = Math.max(0.02, Math.min(0.98, 0.5 + (y / 半径) * 0.46));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

// 手工搓圆的疙瘩粪球几何（保留底面贴地基准半径 R0）
function 创建凹凸粪球几何(半径: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    // 有机揉捏起伏（底面稍微压实，周身带搓球疙瘩）
    const 起伏 =
      Math.sin(nx * 6.5 + ny * 4.2) * 0.036 +
      Math.cos(nz * 7.8 - nx * 5.1) * 0.030 +
      Math.sin((nx + nz) * 11.0 + ny * 9.0) * 0.016;
    const 缩放 = Math.min(1.03, 1 + 起伏);
    pos.setXYZ(i, x * 缩放, y * 缩放, z * 缩放);
  }
  geo.computeVertexNormals();
  return geo;
}

// 屎壳郎精雕弧面扇形头楯（3D弯拱壳体+6枚圆润扇瓣+中央小缺口+微翘铲沿，告别生硬锯齿平板）
function 创建铲牙头楯几何(k: number): THREE.BufferGeometry {
  const 径段 = 10;
  const 弧段 = 42;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  const 采面 = (u: number, v: number, 内侧: boolean): [number, number, number] => {
    const 角度 = (v - 0.5) * 2 * 0.45 * Math.PI;
    const sinA = Math.sin(角度);
    const cosA = Math.cos(角度);
    const 扇瓣波 = Math.abs(Math.cos(角度 * 6.4));
    const 前缘瓣 = Math.pow(扇瓣波, 0.55) * 0.016 * k * Math.pow(Math.max(0, cosA), 0.7);
    const 中微凹 = Math.exp(-Math.pow(角度 / 0.11, 2)) * 0.012 * k;
    const 外半径 = (0.205 + 0.036 * Math.pow(Math.max(0, cosA), 0.8)) * k + 前缘瓣 - 中微凹;
    const 内半径 = 0.088 * k;
    const r = 内半径 + (外半径 - 内半径) * u;

    const px = sinA * r * 1.12;
    const pz = cosA * r * 0.96 + 0.018 * k;

    const 中嵴 = Math.exp(-Math.pow(角度 / 0.16, 2)) * Math.sin(u * Math.PI) * 0.014 * k;
    const 瓣脊 = Math.pow(扇瓣波, 1.4) * Math.sin(u * Math.PI) * 0.005 * k * Math.max(0, cosA);
    const 边卷翘 = Math.pow(u, 2.2) * (0.026 * Math.max(0, cosA) - 0.018 * (1 - cosA)) * k;
    const 拱穹 = Math.cos(u * Math.PI * 0.45) * 0.020 * k * cosA - sinA * sinA * 0.024 * k;
    const 厚 = (0.028 * (1 - u * 0.64) + 0.004 * Math.sin(u * Math.PI)) * k;
    const py = 拱穹 + 边卷翘 + 中嵴 + 瓣脊 - (内侧 ? 厚 : 0);

    return [px, py, pz];
  };

  const 步 = 弧段 + 1;
  const 单面 = (径段 + 1) * 步;
  for (let pass = 0; pass < 2; pass++) {
    const 内侧 = pass === 1;
    for (let i = 0; i <= 径段; i++) {
      const u = i / 径段;
      for (let j = 0; j <= 弧段; j++) {
        const v = j / 弧段;
        const [px, py, pz] = 采面(u, v, 内侧);
        位置.push(px, py, pz);
        uv坐标.push(v, u);
      }
    }
  }

  const 写角 = (a: number, b: number, c: number, d: number, 翻: boolean) => {
    if (翻) 索引.push(a, c, b, c, d, b);
    else 索引.push(a, b, c, c, b, d);
  };
  for (let i = 0; i < 径段; i++) {
    for (let j = 0; j < 弧段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      写角(a, b, c, d, false);
      写角(单面 + a, 单面 + b, 单面 + c, 单面 + d, true);
    }
  }
  for (let i = 0; i < 径段; i++) {
    写角(i * 步, 单面 + i * 步, (i + 1) * 步, 单面 + (i + 1) * 步, true);
    const r0 = i * 步 + 弧段;
    const r1 = (i + 1) * 步 + 弧段;
    写角(r0, 单面 + r0, r1, 单面 + r1, false);
  }
  for (let j = 0; j < 弧段; j++) {
    写角(j, 单面 + j, j + 1, 单面 + j + 1, false);
    const t0 = 径段 * 步 + j;
    写角(t0, 单面 + t0, t0 + 1, 单面 + t0 + 1, true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 精巧弯月形甲虫小颚（藏在头楯下方左右合抱）
function 创建精巧小颚几何(k: number, sx: number): THREE.BufferGeometry {
  const 颚形 = new THREE.Shape();
  颚形.moveTo(0, 0);
  颚形.quadraticCurveTo(sx * 0.036 * k, 0.038 * k, -sx * 0.016 * k, 0.072 * k);
  颚形.quadraticCurveTo(sx * 0.006 * k, 0.044 * k, -sx * 0.012 * k, 0.012 * k);
  颚形.closePath();

  const geo = new THREE.ExtrudeGeometry(颚形, {
    depth: 0.014 * k,
    bevelEnabled: true,
    bevelThickness: 0.004 * k,
    bevelSize: 0.003 * k,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.007 * k, 0);
  geo.computeVertexNormals();
  return geo;
}

// 厚圆带纵向棱线的屎壳郎单侧鞘翅
function 创建圆背鞘翅几何(k: number, sx: number): THREE.BufferGeometry {
  const 纵段 = 16;
  const 横段 = 10;
  const 厚 = 0.032 * k;
  const 枢X = sx * 0.08 * k;
  const 枢Y = 0.20 * k;
  const 枢Z = 0.06 * k;

  const 采样 = (u: number, v: number, 内偏: number): [number, number, number] => {
    const zAb = 0.07 * k - u * 0.72 * k;
    const 尾收 = Math.pow(Math.max(0.01, 1 - Math.pow(u, 2.35)), 0.48);
    const 半宽 = (0.34 + 0.10 * Math.sin(u * Math.PI)) * k * 尾收;
    const sinV = Math.sin(v * Math.PI * 0.5);
    const cosV = Math.cos(v * Math.PI * 0.5);
    const 纵沟 =
      内偏 === 0
        ? (Math.exp(-Math.pow((v - 0.30) / 0.06, 2)) + Math.exp(-Math.pow((v - 0.62) / 0.06, 2))) *
          0.014 *
          k *
          Math.sin(u * Math.PI)
        : 0;
    const 顶高 = (0.24 + 0.08 * Math.sin(u * Math.PI) - Math.pow(u, 2.0) * 0.28) * k;
    const 侧底 = (-0.08 + Math.pow(u, 2.0) * 0.06) * k;
    const yBase = 侧底 + (顶高 - 侧底) * Math.pow(cosV, 0.80) + 纵沟;
    const xAb = sx * (0.005 * k + sinV * 半宽);

    return [
      xAb - sx * sinV * 0.85 * 内偏 - 枢X,
      yBase - cosV * 0.90 * 内偏 - 枢Y,
      zAb - 枢Z,
    ];
  };

  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];
  const 步 = 横段 + 1;
  const 单面 = (纵段 + 1) * 步;

  for (let pass = 0; pass < 2; pass++) {
    const 内偏 = pass === 0 ? 0 : 厚;
    for (let i = 0; i <= 纵段; i++) {
      const u = i / 纵段;
      for (let j = 0; j <= 横段; j++) {
        const v = j / 横段;
        const [px, py, pz] = 采样(u, v, 内偏);
        位置.push(px, py, pz);
        uv坐标.push(v, u);
      }
    }
  }

  const 写角 = (a: number, b: number, c: number, d: number, 翻: boolean) => {
    if (翻) 索引.push(a, c, b, c, d, b);
    else 索引.push(a, b, c, c, b, d);
  };
  const 翻外 = sx < 0;
  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 横段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      写角(a, b, c, d, 翻外);
      写角(单面 + a, 单面 + b, 单面 + c, 单面 + d, !翻外);
    }
  }
  for (let i = 0; i < 纵段; i++) {
    写角(i * 步, 单面 + i * 步, (i + 1) * 步, 单面 + (i + 1) * 步, !翻外);
    const r0 = i * 步 + 横段;
    const r1 = (i + 1) * 步 + 横段;
    写角(r0, 单面 + r0, r1, 单面 + r1, 翻外);
  }
  for (let j = 0; j < 横段; j++) {
    写角(j, 单面 + j, j + 1, 单面 + j + 1, 翻外);
    const t0 = 纵段 * 步 + j;
    写角(t0, 单面 + t0, t0 + 1, 单面 + t0 + 1, !翻外);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function 创建小型膜翅几何(k: number, sx: number): THREE.BufferGeometry {
  const 展段 = 12;
  const 弦段 = 6;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];
  for (let i = 0; i <= 展段; i++) {
    const u = i / 展段;
    const 翼展 = Math.pow(u, 0.90) * 0.92 * k;
    const 前Z = (0.02 - Math.pow(u, 1.3) * 0.16) * k;
    const 弦宽 = (0.10 + 0.36 * Math.sin(Math.pow(u, 0.65) * Math.PI)) * k * (1 - 0.3 * Math.pow(u, 3));
    const 后Z = 前Z - 弦宽;
    const 弧 = Math.sin(u * Math.PI) * 0.04 * k;
    for (let j = 0; j <= 弦段; j++) {
      const v = j / 弦段;
      位置.push(sx * 翼展, 弧 * (1 - v * 0.5) - v * 0.02 * k, 前Z + (后Z - 前Z) * v);
      uv坐标.push(u, 1 - v);
    }
  }
  const 步 = 弦段 + 1;
  for (let i = 0; i < 展段; i++) {
    for (let j = 0; j < 弦段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      if (sx > 0) 索引.push(a, b, c, c, b, d);
      else 索引.push(a, c, b, c, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function 创建肌肉虫腿几何(长: number, 上粗: number, 肚粗: number, 下粗: number, 扁宽比 = 1.2): THREE.BufferGeometry {
  const 柱 = new THREE.CylinderGeometry(1, 1, 长, 14, 10);
  const pos = 柱.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const u = Math.max(0, Math.min(1, 0.5 - y / 长));
    const 肌腹 = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const r = 上粗 + (下粗 - 上粗) * u + 肚粗 * 肌腹;
    pos.setX(i, pos.getX(i) * r * 扁宽比);
    pos.setZ(i, pos.getZ(i) * r);
  }
  柱.computeVertexNormals();
  return 柱;
}

function 创建弯钩爪几何(k: number, 倍: number): THREE.BufferGeometry {
  const s = k * 倍;
  const 爪形 = new THREE.Shape();
  爪形.moveTo(0, 0.012 * s);
  爪形.quadraticCurveTo(0.044 * s, 0.025 * s, 0.072 * s, 0.002 * s);
  爪形.quadraticCurveTo(0.090 * s, -0.018 * s, 0.068 * s, -0.040 * s);
  爪形.quadraticCurveTo(0.066 * s, -0.018 * s, 0.052 * s, -0.010 * s);
  爪形.quadraticCurveTo(0.032 * s, -0.002 * s, 0, -0.009 * s);
  爪形.closePath();

  const geo = new THREE.ExtrudeGeometry(爪形, {
    depth: 0.014 * s,
    bevelEnabled: true,
    bevelThickness: 0.004 * s,
    bevelSize: 0.003 * s,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.007 * s);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface 蜣螂腿组件 {
  键: string;
  挂在胸: boolean;
  是左: boolean;
  位置组: 0 | 1 | 2;
  基准偏角: number;
  根枢: THREE.Group;
  大腿枢: THREE.Group;
  膝枢: THREE.Group;
  小腿组: THREE.Group;
  掌垫: THREE.Group;
  大腿长: number;
  基准小腿长: number;
  腿粗倍: number;
}

interface 飞散泥块槽 {
  网格: THREE.Mesh;
  位置: THREE.Vector3;
  速度: THREE.Vector3;
  角速: THREE.Vector3;
  存活: number;
  寿命: number;
}

const _暂向1 = new THREE.Vector3();
const _暂向2 = new THREE.Vector3();
const _暂向3 = new THREE.Vector3();
const _暂四1 = new THREE.Quaternion();
const _暂四2 = new THREE.Quaternion();
const _爬四元 = new THREE.Quaternion();
const _站球四元 = new THREE.Quaternion();
const _推球四元 = new THREE.Quaternion();
const _飞四元 = new THREE.Quaternion();
const _飞推四元 = new THREE.Quaternion();
const _父世界阵 = new THREE.Matrix4();

export class 史太郎模型 extends 基类模型 {
  private 总枢!: THREE.Group;

  // 特殊搭档角色：活体大粪球
  private 粪球总枢!: THREE.Group;
  private 粪球压扁枢!: THREE.Group;
  private 粪球缩放枢!: THREE.Group;
  private 粪球滚枢!: THREE.Group;
  private 粪球壳!: THREE.Mesh;
  private 粪球脸枢!: THREE.Group;
  private 球左瞳!: THREE.Mesh;
  private 球右瞳!: THREE.Mesh;
  private 球大嘴!: THREE.Group;
  private 球左眉!: THREE.Mesh;
  private 球右眉!: THREE.Mesh;
  private 球眼白纹: THREE.CanvasTexture | null = null;
  private 球触地挂点!: THREE.Object3D;
  private 小苍蝇环!: THREE.Group;
  private 苍蝇列表: THREE.Group[] = [];

  // 屎壳郎本体
  private 虫总枢!: THREE.Group;
  private 体枢!: THREE.Group;
  private 腹甲枢!: THREE.Group;
  private 前胸枢!: THREE.Group;
  private 虫头枢!: THREE.Group;
  private 左触角枢!: THREE.Group;
  private 右触角枢!: THREE.Group;
  private 左小颚枢!: THREE.Group;
  private 右小颚枢!: THREE.Group;
  private 左外须枢!: THREE.Group;
  private 右外须枢!: THREE.Group;
  private 左内须枢!: THREE.Group;
  private 右内须枢!: THREE.Group;
  private 左鞘翅枢!: THREE.Group;
  private 右鞘翅枢!: THREE.Group;
  private 左膜翅枢!: THREE.Group;
  private 右膜翅枢!: THREE.Group;
  private 左膜翅片!: THREE.Mesh;
  private 右膜翅片!: THREE.Mesh;
  private 膜翅材!: THREE.MeshStandardMaterial;

  private 节肢群: 蜣螂腿组件[] = [];
  private 眩晕星环!: THREE.Group;
  private 泥块池: 飞散泥块槽[] = [];
  private 球壳材质组: THREE.MeshStandardMaterial[] = [];
  private 球脸材质组: THREE.MeshStandardMaterial[] = [];
  private 球当前透明态 = false;

  private 惯性 = new 角色惯性器();
  private 球压扁弹簧 = new 二阶惯性弹簧();
  private 虫跳弹簧 = new 二阶惯性弹簧();

  // 粪球随距离长大 & 撞障碍变小状态
  private 基准球半径 = 0.36;
  private 当前球倍率 = 1.0; // 1.0 = 开局小粪球 (R=0.36*k), 最大可滚到 5.2 倍半径 (约 140 倍体积的巨型大粪山！)
  private 平滑球倍率 = 1.0;
  private 球滚转角 = 0;
  private 站球进度 = 1.0; // 1.0 = 站在粪球顶上, 0.0 = 跳到球后推滚粪球
  private 小喷飞推混度 = 0;
  private 撞球冷却 = 0;
  private 球晕惊恐计时 = 0;

  private 步态相位 = 0;
  private 展翅混度 = 0;
  private 球眼白角 = 0;
  private 苍蝇环角 = 0;
  private 状态已首帧 = false;

  private 平滑球X = 0;
  private 平滑球Z = 0;
  private 平滑球Y = 0;
  private 平滑球歪 = 0;
  private 平滑体X = 0;
  private 平滑体Y = 1.0;
  private 平滑体Z = 0;
  private 平滑仰X = -0.06;
  private 平滑偏Y = 0;
  private 平滑歪Z = 0;
  private 平滑胸X = 0;
  private 平滑胸Y = 0;
  private 平滑胸Z = 0;
  private 平滑头X = 0;
  private 平滑头Y = 0;
  private 平滑头Z = 0;

  constructor() {
    super(
      'dungbeetle',
      '史太郎',
      '油亮墨绿的屎壳郎带着一颗会耍宝的活体大粪球，开局站在小粪球上面，往前推球会越滚越大，撞到障碍物就会拍瘪缩水'
    );
    this.参数 = {
      体格大小: 1.0,
      球滚多大: 1.0,
      甲壳光泽: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '虫有多大', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
      { 键: '球滚多大', 名称: '球能滚多大', 类型: '数字', 最小值: 0.65, 最大值: 1.80, 步长: 0.05, 默认值: 1.0 },
      { 键: '甲壳光泽', 名称: '壳有多亮', 类型: '数字', 最小值: 0.5, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  private 喷出臭泥块(数量: number, 中心X: number, 中心Y: number, 中心Z: number, 强度: number) {
    let 喷了 = 0;
    for (const 块 of this.泥块池) {
      if (块.存活 < 块.寿命) continue;
      const ang = (喷了 / Math.max(1, 数量)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const spd = (2.4 + Math.random() * 2.8) * Math.max(0.7, 强度);
      块.位置.set(中心X, 中心Y, 中心Z);
      块.速度.set(Math.cos(ang) * spd, (3.2 + Math.random() * 2.6) * Math.max(0.8, 强度), Math.sin(ang) * spd);
      块.角速.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      块.存活 = 0;
      块.寿命 = 0.45 + Math.random() * 0.25;
      块.网格.visible = true;
      喷了++;
      if (喷了 >= 数量) break;
    }
  }

  override 获取碰撞扩展半径(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    const R = this.基准球半径 * k * this.平滑球倍率;
    return Math.max(0, R - 0.95);
  }

  override 获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    const R = this.基准球半径 * k * this.平滑球倍率;
    const 球顶 = this.平滑球Y + R * 2.07;
    return Math.max(球顶 + 0.35 * k, this.平滑体Y + 0.65 * k);
  }

  override 获取尾气喷口(序号: number, 出位置: THREE.Vector3, 出方向: THREE.Vector3): boolean {
    if (序号 < 0 || 序号 >= this.尾气挂点组.length) return false;
    const k = Number(this.参数.体格大小) || 1.0;
    const sx = 序号 === 0 ? -1 : 1;
    this.模型组.updateWorldMatrix(true, false);
    _暂向1.set(
      this.平滑体X + sx * 0.16 * k,
      Math.max(0.28 * k, this.平滑体Y + 0.04 * k),
      this.平滑体Z - 0.48 * k
    );
    出位置.copy(_暂向1).applyMatrix4(this.模型组.matrixWorld);
    this.模型组.getWorldQuaternion(_暂四1);
    出方向.set(0, 0, -1).applyQuaternion(_暂四1).normalize();
    return true;
  }

  override 触发重创受击(推向侧 = 1, 时长 = 0.72) {
    super.触发重创受击(推向侧, 时长);
    this.通知碰撞阻碍(1.15);
  }

  override 通知碰撞阻碍(强度 = 1.0) {
    if (this.撞球冷却 > 0) return;
    const 有效强 = Math.max(0.35, Math.min(2.0, 强度));
    this.撞球冷却 = 0.28;
    // 撞到任意阻碍后，粪球明显缩小一些（最低缩回到 0.85 倍起始小粪球）
    const 缩水比率 = 0.18 + 0.10 * 有效强;
    const 扣减固定 = 0.16 * 有效强;
    const 新倍率 = Math.max(0.85, this.当前球倍率 * (1 - 缩水比率) - 扣减固定);
    this.当前球倍率 = 新倍率;
    this.球压扁弹簧.加冲击(-7.6 * 有效强);
    this.虫跳弹簧.加冲击(4.0 * 有效强);
    this.球晕惊恐计时 = Math.max(this.球晕惊恐计时, 0.85);
    const k = Number(this.参数.体格大小) || 1.0;
    const R = this.基准球半径 * k * this.平滑球倍率;
    this.喷出臭泥块(8, this.平滑球X, this.平滑球Y + R, this.平滑球Z, 有效强);
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 亮倍 = Number(this.参数.甲壳光泽) || 1.0;

    this.状态已首帧 = false;
    this.节肢群 = [];
    this.苍蝇列表 = [];
    this.泥块池 = [];
    this.球壳材质组 = [];
    this.球脸材质组 = [];
    this.球当前透明态 = false;
    this.当前球倍率 = 1.0;
    this.平滑球倍率 = 1.0;
    this.球滚转角 = 0;
    this.站球进度 = 1.0;
    this.小喷飞推混度 = 0;
    this.展翅混度 = 0;
    this.撞球冷却 = 0;
    this.球晕惊恐计时 = 0;
    this.基准球半径 = 0.36;

    const 甲纹 = 创建屎壳郎甲纹();
    const 粪纹 = 创建粪球纹理();
    const 膜纹 = 创建粪球膜翅纹理();
    this.球眼白纹 = 创建眩晕眼白纹理();

    const 虫背甲材 = new THREE.MeshPhysicalMaterial({
      color: 甲纹 ? 0xffffff : 0x1d3b26,
      ...(甲纹 ? { map: 甲纹 } : {}),
      roughness: Math.max(0.12, 0.22 / 亮倍),
      metalness: 0.56,
      clearcoat: 0.94,
      clearcoatRoughness: 0.10,
      iridescence: 0.55,
      iridescenceIOR: 1.45,
    });
    const 虫胸边材 = new THREE.MeshPhysicalMaterial({
      color: 0x3b2d14,
      roughness: 0.34,
      metalness: 0.62,
      clearcoat: 0.72,
    });
    const 腿节甲材 = new THREE.MeshStandardMaterial({
      color: 0x17201a,
      roughness: 0.42,
      metalness: 0.48,
    });
    const 铜刺爪材 = new THREE.MeshStandardMaterial({
      color: 0x925f1e,
      roughness: 0.34,
      metalness: 0.72,
    });
    const 虫眼材 = new THREE.MeshStandardMaterial({
      color: 0xff6b1a,
      emissive: 0xd9480f,
      emissiveIntensity: 1.05,
      roughness: 0.16,
    });
    const 膜翅材 = new THREE.MeshStandardMaterial({
      color: 膜纹 ? 0xffffff : 0xd9f99d,
      ...(膜纹 ? { map: 膜纹 } : {}),
      transparent: true,
      opacity: 0,
      roughness: 0.20,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.膜翅材 = 膜翅材;

    const 粪球主材 = new THREE.MeshStandardMaterial({
      color: 粪纹 ? 0xffffff : 0x6b421c,
      ...(粪纹 ? { map: 粪纹 } : {}),
      roughness: 0.86,
      metalness: 0.04,
    });
    const 粪球疙瘩材 = new THREE.MeshStandardMaterial({
      color: 0x4b2c10,
      roughness: 0.92,
      metalness: 0.02,
    });
    const 稻草材 = new THREE.MeshStandardMaterial({
      color: 0xd9b648,
      roughness: 0.76,
    });
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: this.球眼白纹 ? 0xffffff : 0xfefce8,
      ...(this.球眼白纹 ? { map: this.球眼白纹 } : {}),
      roughness: 0.24,
    });
    const 黑瞳材 = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.18 });
    const 嘴舌材 = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.42 });
    const 亮黄缀材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32 });

    this.总枢 = new THREE.Group();
    this.总枢.name = '史太郎总枢';
    this.模型组.add(this.总枢);

    // ====================================================
    // 一、特殊活体伙伴角色：搞怪大粪球（随滚距长大，撞障缩水）
    // ====================================================
    const R0 = this.基准球半径 * k;
    this.粪球总枢 = new THREE.Group();
    this.粪球总枢.name = '粪球大伴枢';
    this.总枢.add(this.粪球总枢);

    this.粪球压扁枢 = new THREE.Group();
    this.粪球压扁枢.name = '粪球压扁枢';
    this.粪球总枢.add(this.粪球压扁枢);

    this.粪球缩放枢 = new THREE.Group();
    this.粪球缩放枢.name = '粪球缩放枢';
    this.粪球压扁枢.add(this.粪球缩放枢);

    this.粪球滚枢 = new THREE.Group();
    this.粪球滚枢.name = '粪球滚枢';
    this.粪球滚枢.position.set(0, R0 * 1.07, 0);
    this.粪球缩放枢.add(this.粪球滚枢);

    const 粪球壳 = new THREE.Mesh(创建凹凸粪球几何(R0), 粪球主材);
    粪球壳.name = '粪球主体壳';
    粪球壳.castShadow = true;
    粪球壳.receiveShadow = true;
    粪球壳.renderOrder = 1;
    this.粪球壳 = 粪球壳;
    this.粪球滚枢.add(粪球壳);

    // 嵌在球身上的有机泥疙瘩、亮黄玉米粒、插着的稻草梗（让滚动圈数肉眼超级清楚）
    const 疙瘩方向: [number, number, number, number][] = [
      [0.65, 0.55, 0.48, 0.072],
      [-0.72, 0.42, 0.52, 0.068],
      [0.48, -0.62, -0.58, 0.075],
      [-0.55, -0.45, 0.68, 0.065],
      [0.78, -0.35, -0.45, 0.065],
      [-0.30, 0.72, -0.60, 0.072],
    ];
    const 泥疙瘩几 = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 疙瘩方向.length; i++) {
      const [dx, dy, dz, sz] = 疙瘩方向[i];
      const v = new THREE.Vector3(dx, dy, dz).normalize();
      const 块 = new THREE.Mesh(泥疙瘩几, i % 3 === 0 ? 亮黄缀材 : 粪球疙瘩材);
      const rScale = i % 3 === 0 ? sz * 0.55 : sz;
      块.scale.setScalar(rScale * k);
      块.position.copy(v).multiplyScalar(R0 * 0.90);
      块.renderOrder = 2;
      this.粪球滚枢.add(块);
    }

    // 几根从粪球里戳出来的小稻草梗
    const 稻草位: [number, number, number][] = [
      [0.82, 0.46, -0.25],
      [-0.78, -0.32, -0.50],
      [0.25, -0.80, 0.52],
    ];
    const 草几 = new THREE.CylinderGeometry(0.011 * k, 0.015 * k, 0.11 * k, 6);
    for (const [cx, cy, cz] of 稻草位) {
      const dir = new THREE.Vector3(cx, cy, cz).normalize();
      const 草 = new THREE.Mesh(草几, 稻草材);
      草.position.copy(dir).multiplyScalar(R0 * 0.91);
      草.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      草.renderOrder = 2;
      this.粪球滚枢.add(草);
    }

    // 活体粪球的表情脸（随球滚动一起颠簸转圈，挨撞会瞪大眼撇嘴！）
    this.粪球脸枢 = new THREE.Group();
    this.粪球脸枢.name = '粪球脸枢';
    this.粪球滚枢.add(this.粪球脸枢);

    const 造球眼 = (sx: number, 前缀: string) => {
      const 眼底 = new THREE.Mesh(创建眩晕眼白球几何(0.095 * k, sx), 眼白材);
      眼底.name = `${前缀}球眼白`;
      眼底.scale.set(1.0, 1.12, 0.72);
      眼底.position.set(sx * 0.145 * k, 0.06 * k, R0 * 0.90);
      眼底.renderOrder = 3;
      this.粪球脸枢.add(眼底);

      const 瞳孔 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 10, 10), 黑瞳材);
      瞳孔.name = `${前缀}球瞳`;
      瞳孔.scale.set(1.0, 1.0, 0.65);
      瞳孔.position.set(sx * 0.145 * k, 0.06 * k, R0 * 0.955);
      瞳孔.renderOrder = 3;
      this.粪球脸枢.add(瞳孔);

      const 粗眉 = new THREE.Mesh(new THREE.BoxGeometry(0.14 * k, 0.032 * k, 0.04 * k), 粪球疙瘩材);
      粗眉.position.set(sx * 0.145 * k, 0.155 * k, R0 * 0.92);
      粗眉.rotation.z = -sx * 0.22;
      粗眉.renderOrder = 3;
      this.粪球脸枢.add(粗眉);
      return { 瞳孔, 粗眉 };
    };
    const 左球眼 = 造球眼(1, '左');
    const 右球眼 = 造球眼(-1, '右');
    this.球左瞳 = 左球眼.瞳孔;
    this.球右瞳 = 右球眼.瞳孔;
    this.球左眉 = 左球眼.粗眉;
    this.球右眉 = 右球眼.粗眉;

    this.球大嘴 = new THREE.Group();
    this.球大嘴.name = '粪球大嘴';
    this.球大嘴.position.set(0, -0.09 * k, R0 * 0.915);
    const 嘴腔材 = new THREE.MeshStandardMaterial({ color: 0x3b0714, roughness: 0.58 });
    const 牙白材 = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.28 });
    const 舌粉材 = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.36 });
    const 嘴底 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 12, 10), 嘴腔材);
    嘴底.scale.set(1.25, 0.72, 0.42);
    嘴底.renderOrder = 3;
    const 嘴唇 = new THREE.Mesh(new THREE.TorusGeometry(0.068 * k, 0.017 * k, 8, 18), 嘴舌材);
    嘴唇.scale.set(1.22, 0.72, 0.56);
    嘴唇.position.z = 0.012 * k;
    嘴唇.renderOrder = 3;
    const 舌头 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 10, 8), 舌粉材);
    舌头.scale.set(1.15, 0.55, 0.65);
    舌头.position.set(0, -0.022 * k, 0.020 * k);
    舌头.renderOrder = 3;
    for (const tx of [-1, 1]) {
      const 门牙 = new THREE.Mesh(new THREE.BoxGeometry(0.022 * k, 0.024 * k, 0.014 * k), 牙白材);
      门牙.position.set(tx * 0.016 * k, 0.024 * k, 0.024 * k);
      门牙.renderOrder = 3;
      this.球大嘴.add(门牙);
    }
    this.球大嘴.add(嘴底, 嘴唇, 舌头);
    this.粪球脸枢.add(this.球大嘴);

    // 登记粪球专属材质列表（球变大时平滑半透明，绝不挡赛道视野）
    this.球壳材质组 = [粪球主材, 粪球疙瘩材, 稻草材, 亮黄缀材];
    this.球脸材质组 = [眼白材, 黑瞳材, 嘴舌材, 嘴腔材, 牙白材, 舌粉材];

    // 粪球底部地面触点（用于滚动拖出泥痕与烟尘）
    this.球触地挂点 = new THREE.Object3D();
    this.球触地挂点.position.set(0, 0, 0);
    this.粪球总枢.add(this.球触地挂点);

    // 绕着粪球嗡嗡飞的 3 只非导出小苍蝇（挂在总枢上随球大小绕上空盘旋，不随球滚入地底）
    this.小苍蝇环 = new THREE.Group();
    this.小苍蝇环.name = '小苍蝇环';
    this.粪球总枢.add(this.小苍蝇环);
    const 蝇身几 = new THREE.SphereGeometry(0.022 * k, 6, 6);
    const 蝇身材 = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.22 });
    const 蝇翅几 = new THREE.PlaneGeometry(0.046 * k, 0.020 * k);
    const 蝇翅材 = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const 蝇 = new THREE.Group();
      const 身 = new THREE.Mesh(蝇身几, 蝇身材);
      const 翅1 = new THREE.Mesh(蝇翅几, 蝇翅材);
      翅1.position.set(0.018 * k, 0.016 * k, 0);
      翅1.rotation.x = Math.PI / 2 - 0.3;
      const 翅2 = new THREE.Mesh(蝇翅几, 蝇翅材);
      翅2.position.set(-0.018 * k, 0.016 * k, 0);
      翅2.rotation.x = Math.PI / 2 - 0.3;
      蝇.add(身, 翅1, 翅2);
      const a = (i * Math.PI * 2) / 3;
      蝇.position.set(Math.cos(a) * (R0 + 0.16 * k), R0 * 1.35 + 0.12 * k, Math.sin(a) * (R0 + 0.16 * k));
      this.小苍蝇环.add(蝇);
      this.苍蝇列表.push(蝇);
    }
    this.标记非导出特效(this.小苍蝇环);

    // ====================================================
    // 二、屎壳郎本体（史太郎）
    // ====================================================
    this.虫总枢 = new THREE.Group();
    this.虫总枢.name = '史太郎虫总枢';
    this.总枢.add(this.虫总枢);

    this.体枢 = new THREE.Group();
    this.体枢.name = '史太郎身枢';
    this.体枢.rotation.order = 'YXZ';
    this.虫总枢.add(this.体枢);

    this.腹甲枢 = new THREE.Group();
    this.腹甲枢.name = '史太郎腹甲';
    this.腹甲枢.position.set(0, 0, -0.04 * k);
    this.体枢.add(this.腹甲枢);

    // 厚实黑铜腹部底盘
    const 腹底盘 = new THREE.Mesh(new THREE.SphereGeometry(0.28 * k, 18, 14), 腿节甲材);
    腹底盘.scale.set(1.18, 0.56, 1.24);
    腹底盘.position.set(0, -0.02 * k, -0.24 * k);
    腹底盘.castShadow = true;
    this.腹甲枢.add(腹底盘);

    const 小盾片 = new THREE.Mesh(new THREE.ConeGeometry(0.10 * k, 0.16 * k, 4), 虫胸边材);
    小盾片.rotation.x = -Math.PI / 2;
    小盾片.scale.set(1.1, 1.0, 0.4);
    小盾片.position.set(0, 0.21 * k, 0.04 * k);
    this.体枢.add(小盾片);

    // 左右圆厚油亮蜣螂鞘翅 + 内藏薄翼
    const 造单侧翼 = (sx: number, 前缀: string) => {
      const 鞘枢 = new THREE.Group();
      鞘枢.name = `${前缀}鞘翅枢`;
      鞘枢.rotation.order = 'YXZ';
      鞘枢.position.set(sx * 0.08 * k, 0.20 * k, 0.06 * k);
      this.腹甲枢.add(鞘枢);

      const 鞘壳 = new THREE.Mesh(创建圆背鞘翅几何(k, sx), 虫背甲材);
      鞘壳.castShadow = true;
      鞘枢.add(鞘壳);

      const 膜枢 = new THREE.Group();
      膜枢.name = `${前缀}膜翅枢`;
      膜枢.rotation.order = 'YXZ';
      膜枢.position.set(sx * 0.10 * k, 0.17 * k, 0.02 * k);
      this.腹甲枢.add(膜枢);

      const 膜片 = new THREE.Mesh(创建小型膜翅几何(k, sx), 膜翅材);
      膜片.name = `${前缀}膜翅片`;
      膜片.visible = true;
      膜枢.scale.setScalar(0.0001);
      膜枢.add(膜片);

      return { 鞘枢, 膜枢, 膜片 };
    };
    const 左翼 = 造单侧翼(1, '左');
    const 右翼 = 造单侧翼(-1, '右');
    this.左鞘翅枢 = 左翼.鞘枢;
    this.左膜翅枢 = 左翼.膜枢;
    this.左膜翅片 = 左翼.膜片;
    this.右鞘翅枢 = 右翼.鞘枢;
    this.右膜翅枢 = 右翼.膜枢;
    this.右膜翅片 = 右翼.膜片;

    // 阔实前胸盾甲
    this.前胸枢 = new THREE.Group();
    this.前胸枢.name = '屎壳郎前胸';
    this.前胸枢.position.set(0, 0.03 * k, 0.10 * k);
    this.体枢.add(this.前胸枢);

    const 前胸甲 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 22, 16), 虫背甲材);
    前胸甲.scale.set(1.24, 0.72, 0.92);
    前胸甲.position.set(0, 0.04 * k, 0.16 * k);
    前胸甲.castShadow = true;
    this.前胸枢.add(前胸甲);

    const 前胸腹 = new THREE.Mesh(new THREE.SphereGeometry(0.28 * k, 16, 12), 腿节甲材);
    前胸腹.scale.set(1.14, 0.44, 0.84);
    前胸腹.position.set(0, -0.04 * k, 0.16 * k);
    this.前胸枢.add(前胸腹);

    // 屎壳郎头部 + 精雕扇瓣头楯 + 眼眶护嵴 + 精致口器（上唇/双小颚/四根节状口须）+ 短角触角
    this.虫头枢 = new THREE.Group();
    this.虫头枢.name = '屎壳郎头';
    this.虫头枢.position.set(0, 0.02 * k, 0.36 * k);
    this.前胸枢.add(this.虫头枢);

    const 头颅 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 18, 14), 虫背甲材);
    头颅.scale.set(1.26, 0.62, 0.86);
    头颅.position.set(0, 0.02 * k, 0.08 * k);
    头颅.castShadow = true;
    this.虫头枢.add(头颅);

    // 精雕弯拱扇瓣头楯（使用高光墨绿甲壳贴合头部弧面，外缘带柔和扇瓣与微翘铲缘）
    const 头楯 = new THREE.Mesh(创建铲牙头楯几何(k), 虫背甲材);
    头楯.name = '精雕头楯';
    头楯.position.set(0, 0.012 * k, 0.115 * k);
    头楯.castShadow = true;
    this.虫头枢.add(头楯);

    // 头楯前沿嵌一道细铜金镶边棱线，勾勒轮廓更有质感
    const 镶边几 = new THREE.TorusGeometry(0.228 * k, 0.007 * k, 6, 26, Math.PI * 0.84);
    镶边几.rotateX(Math.PI / 2);
    镶边几.rotateY(-Math.PI * 0.08);
    const 头楯镶边 = new THREE.Mesh(镶边几, 铜刺爪材);
    头楯镶边.scale.set(1.10, 1.0, 0.96);
    头楯镶边.position.set(0, 0.022 * k, 0.132 * k);
    头楯镶边.rotation.x = -0.09;
    this.虫头枢.add(头楯镶边);

    // 屎壳郎头顶翘起短角
    const 头角 = new THREE.Mesh(new THREE.ConeGeometry(0.042 * k, 0.15 * k, 8), 虫背甲材);
    头角.rotation.x = 0.25;
    头角.position.set(0, 0.14 * k, 0.14 * k);
    this.虫头枢.add(头角);

    // 眼眶护嵴与橙红复眼
    for (const sx of [-1, 1]) {
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.054 * k, 12, 10), 虫眼材);
      眼.scale.set(0.88, 0.78, 1.15);
      眼.position.set(sx * 0.22 * k, 0.03 * k, 0.15 * k);
      this.虫头枢.add(眼);

      const 眼嵴 = new THREE.Mesh(new THREE.CapsuleGeometry(0.014 * k, 0.078 * k, 4, 8), 虫胸边材);
      眼嵴.rotation.x = Math.PI / 2 - 0.18;
      眼嵴.rotation.z = sx * 0.42;
      眼嵴.position.set(sx * 0.20 * k, 0.068 * k, 0.145 * k);
      this.虫头枢.add(眼嵴);
    }

    // 藏在头楯下方的精巧甲虫口器（上唇 + 左右合抱小颚 + 四根节状口须 + 下巴唇片）
    const 口器枢 = new THREE.Group();
    口器枢.name = '虫口器枢';
    口器枢.position.set(0, -0.036 * k, 0.215 * k);
    this.虫头枢.add(口器枢);

    const 上唇 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * k, 12, 8), 虫胸边材);
    上唇.scale.set(1.42, 0.34, 0.68);
    上唇.position.set(0, 0.012 * k, 0.045 * k);
    口器枢.add(上唇);

    const 下唇板 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 10, 8), 腿节甲材);
    下唇板.scale.set(1.18, 0.36, 0.76);
    下唇板.position.set(0, -0.018 * k, 0.028 * k);
    口器枢.add(下唇板);

    const 造精巧小颚 = (sx: number, 前缀: string) => {
      const 颚枢 = new THREE.Group();
      颚枢.name = `${前缀}小颚`;
      颚枢.position.set(sx * 0.062 * k, -0.002 * k, 0.020 * k);
      const 颚片 = new THREE.Mesh(创建精巧小颚几何(k, sx), 铜刺爪材);
      颚枢.add(颚片);
      口器枢.add(颚枢);
      return 颚枢;
    };
    this.左小颚枢 = 造精巧小颚(1, '左');
    this.右小颚枢 = 造精巧小颚(-1, '右');

    const 造口须 = (sx: number, 是外须: boolean, 前缀: string) => {
      const 须枢 = new THREE.Group();
      须枢.name = `${前缀}口须`;
      须枢.position.set(sx * (是外须 ? 0.088 : 0.042) * k, 是外须 ? -0.010 * k : -0.022 * k, 是外须 ? 0.034 * k : 0.048 * k);
      const 段数 = 是外须 ? 3 : 2;
      const 基长 = (是外须 ? 0.026 : 0.018) * k;
      let curX = 0;
      let curY = 0;
      let curZ = 0;
      for (let i = 0; i < 段数; i++) {
        const 粗 = (0.009 - i * 0.0018) * k;
        const 段长 = 基长 * (1 - i * 0.14);
        const 节珠 = new THREE.Mesh(new THREE.SphereGeometry(粗 * 1.15, 6, 6), 铜刺爪材);
        节珠.position.set(curX, curY, curZ);
        const 节杆 = new THREE.Mesh(new THREE.CapsuleGeometry(粗 * 0.85, 段长, 4, 6), i === 段数 - 1 ? 铜刺爪材 : 腿节甲材);
        const dx = sx * (i === 0 ? 0.014 : i === 1 ? -0.006 : -0.012) * k;
        const dy = (i === 0 ? -0.008 : -0.004) * k;
        const dz = 段长 * 0.88;
        节杆.position.set(curX + dx * 0.5, curY + dy * 0.5, curZ + dz * 0.5);
        节杆.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        须枢.add(节珠, 节杆);
        curX += dx;
        curY += dy;
        curZ += dz;
      }
      口器枢.add(须枢);
      return 须枢;
    };
    this.左外须枢 = 造口须(1, true, '左外');
    this.右外须枢 = 造口须(-1, true, '右外');
    this.左内须枢 = 造口须(1, false, '左内');
    this.右内须枢 = 造口须(-1, false, '右内');

    const 造短触角 = (sx: number, 前缀: string) => {
      const 触枢 = new THREE.Group();
      触枢.name = `${前缀}触角`;
      触枢.position.set(sx * 0.18 * k, -0.005 * k, 0.185 * k);
      const 杆 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011 * k, 0.10 * k, 4, 6), 铜刺爪材);
      杆.rotation.z = -sx * 1.15;
      杆.position.set(sx * 0.055 * k, 0, 0.036 * k);
      const 鳃端 = new THREE.Mesh(new THREE.SphereGeometry(0.025 * k, 8, 6), 铜刺爪材);
      鳃端.scale.set(1.4, 0.48, 0.78);
      鳃端.position.set(sx * 0.11 * k, 0.01 * k, 0.082 * k);
      触枢.add(杆, 鳃端);
      this.虫头枢.add(触枢);
      return 触枢;
    };
    this.左触角枢 = 造短触角(1, '左');
    this.右触角枢 = 造短触角(-1, '右');

    // ====================================================
    // 三、六条腿（粗铲掘土前胫 + 修长带刺倒钩中后推球腿）
    // ====================================================
    const 造腿 = (
      父: THREE.Group,
      挂位: [number, number, number],
      挂在胸: boolean,
      位置组: 0 | 1 | 2,
      sx: number,
      前缀: string,
      大腿长: number,
      基准小腿长: number,
      腿粗倍: number,
      基准偏角: number
    ): 蜣螂腿组件 => {
      const 根枢 = new THREE.Group();
      根枢.name = `${前缀}根枢`;
      根枢.position.set(挂位[0], 挂位[1], 挂位[2]);
      父.add(根枢);

      const 髋甲 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * k * 腿粗倍, 10, 8), 虫胸边材);
      根枢.add(髋甲);

      const 大腿枢 = new THREE.Group();
      大腿枢.name = `${前缀}大腿枢`;
      根枢.add(大腿枢);

      const 大腿格 = new THREE.Mesh(
        创建肌肉虫腿几何(大腿长, 0.046 * k * 腿粗倍, 0.024 * k * 腿粗倍, 0.028 * k * 腿粗倍, 位置组 === 0 ? 1.32 : 1.12),
        虫背甲材
      );
      大腿格.position.y = -大腿长 * 0.5;
      大腿格.castShadow = true;
      大腿枢.add(大腿格);

      const 膝枢 = new THREE.Group();
      膝枢.name = `${前缀}膝枢`;
      膝枢.position.y = -大腿长;
      大腿枢.add(膝枢);

      const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k * 腿粗倍, 10, 8), 铜刺爪材);
      膝枢.add(膝球);

      const 小腿组 = new THREE.Group();
      小腿组.name = `${前缀}小腿组`;
      膝枢.add(小腿组);

      const 小腿柱 = new THREE.Mesh(
        创建肌肉虫腿几何(基准小腿长, 0.028 * k * 腿粗倍, 0.008 * k * 腿粗倍, 0.020 * k * 腿粗倍, 位置组 === 0 ? 1.48 : 1.05),
        腿节甲材
      );
      小腿柱.castShadow = true;
      小腿组.add(小腿柱);

      // 前胫带大挖土外齿，中后胫带细倒刺
      for (let si = 0; si < 3; si++) {
        const 刺宽 = 位置组 === 0 ? 0.018 : 0.012;
        const 刺长 = 位置组 === 0 ? 0.084 : 0.064;
        const 刺 = new THREE.Mesh(new THREE.ConeGeometry(刺宽 * k * 腿粗倍, 刺长 * k * 腿粗倍, 6), 铜刺爪材);
        刺.rotation.z = -sx * 2.05;
        刺.position.set(sx * 0.030 * k * 腿粗倍, (0.24 - si * 0.28) * 基准小腿长, 0);
        小腿组.add(刺);
      }

      const 掌垫 = new THREE.Group();
      掌垫.name = `${前缀}掌垫`;
      膝枢.add(掌垫);

      const 脚底 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k * 腿粗倍, 10, 8), 腿节甲材);
      脚底.scale.set(1.04, 0.45, 1.42);
      脚底.position.set(0, 0.002 * k, 0.024 * k);
      掌垫.add(脚底);

      const 弯钩几 = 创建弯钩爪几何(k, Math.max(0.85, 腿粗倍));
      for (const tx of [-1, 1]) {
        const 爪 = new THREE.Mesh(弯钩几, 铜刺爪材);
        爪.position.set(tx * 0.018 * k * 腿粗倍, 0.002 * k, 0.052 * k * 腿粗倍);
        爪.rotation.y = tx * 0.28;
        掌垫.add(爪);
      }

      const 腿项: 蜣螂腿组件 = {
        键: 前缀,
        挂在胸,
        是左: sx > 0,
        位置组,
        基准偏角,
        根枢,
        大腿枢,
        膝枢,
        小腿组,
        掌垫,
        大腿长,
        基准小腿长,
        腿粗倍,
      };
      this.节肢群.push(腿项);
      return 腿项;
    };

    造腿(this.前胸枢, [0.28 * k, -0.04 * k, 0.22 * k], true, 0, 1, '左前', 0.26 * k, 0.30 * k, 0.92, 0.46);
    造腿(this.前胸枢, [-0.28 * k, -0.04 * k, 0.22 * k], true, 0, -1, '右前', 0.26 * k, 0.30 * k, 0.92, -0.46);

    造腿(this.体枢, [0.28 * k, -0.04 * k, 0.0 * k], false, 1, 1, '左中', 0.28 * k, 0.32 * k, 0.84, 0.0);
    造腿(this.体枢, [-0.28 * k, -0.04 * k, 0.0 * k], false, 1, -1, '右中', 0.28 * k, 0.32 * k, 0.84, 0.0);

    造腿(this.体枢, [0.22 * k, -0.03 * k, -0.18 * k], false, 2, 1, '左后', 0.36 * k, 0.40 * k, 0.96, -0.34);
    造腿(this.体枢, [-0.22 * k, -0.03 * k, -0.18 * k], false, 2, -1, '右后', 0.36 * k, 0.40 * k, 0.96, 0.34);

    // ====================================================
    // 四、非导出特效（眩晕金星、撞击碎飞泥块）
    // ====================================================
    this.眩晕星环 = new THREE.Group();
    this.眩晕星环.position.set(0, 0.32 * k, 0.14 * k);
    this.眩晕星环.visible = false;
    const 星几 = new THREE.OctahedronGeometry(0.055 * k, 0);
    const 星环材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, emissive: 0xca8a04, emissiveIntensity: 0.35 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(星几, 星环材);
      星.position.set(Math.cos(a) * 0.30 * k, 0, Math.sin(a) * 0.30 * k);
      this.眩晕星环.add(星);
    }
    this.标记非导出特效(this.眩晕星环);
    this.虫头枢.add(this.眩晕星环);

    const 泥块几 = new THREE.DodecahedronGeometry(0.065 * k, 0);
    const 泥块主材 = new THREE.MeshStandardMaterial({ color: 0x6b421c, roughness: 0.88 });
    const 泥块暗材 = new THREE.MeshStandardMaterial({ color: 0x4b2c10, roughness: 0.92 });
    for (let i = 0; i < 8; i++) {
      const 网格 = new THREE.Mesh(泥块几, i % 3 === 0 ? 泥块主材 : 泥块暗材);
      网格.name = `飞散泥块${i}`;
      网格.visible = true;
      网格.scale.setScalar(0.0001);
      网格.position.set(0, 0.12 * k, 0);
      this.标记非导出特效(网格);
      this.总枢.add(网格);
      this.泥块池.push({
        网格,
        位置: new THREE.Vector3(0, 0.12 * k, 0),
        速度: new THREE.Vector3(),
        角速: new THREE.Vector3(),
        存活: 99,
        寿命: 0.5,
      });
    }

    // ====================================================
    // 五、尾气与漂移泥尘触点
    // ====================================================
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 喷点 = new THREE.Object3D();
      喷点.position.set(sx * 0.14 * k, 0.02 * k, -0.52 * k);
      this.腹甲枢.add(喷点);
      this.尾气挂点组.push(喷点);
    }

    this.漂移触点组 = [
      {
        键后缀: 'dungball-bottom',
        挂点: this.球触地挂点,
        贴地: true,
        宽: 0.42 * k,
        轨色: [0.34, 0.21, 0.08],
        烟色: [0.56, 0.38, 0.16],
        烟起大: 0.28,
        烟终大: 0.62,
        烟频: 18,
        烟浓: 0.54,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      },
      ...this.节肢群.slice(0, 4).map((腿) => ({
        键后缀: `dung-${腿.键}`,
        挂点: 腿.掌垫,
        贴地: true,
        宽: 0.16 * k,
        轨色: [0.24, 0.15, 0.06] as [number, number, number],
        烟色: [0.64, 0.48, 0.24] as [number, number, number],
        烟起大: 0.16,
        烟终大: 0.36,
        烟频: 12,
        烟浓: 0.38,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      })),
    ];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 球成长上限倍 = Number(this.参数.球滚多大) || 1.0;

    if (this.撞球冷却 > 0) this.撞球冷却 = Math.max(0, this.撞球冷却 - dt);
    if (this.球晕惊恐计时 > 0) this.球晕惊恐计时 = Math.max(0, this.球晕惊恐计时 - dt);

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是倒车动作 = this.当前动作 === '倒车';
    const 是小喷 = this.当前动作 === '小加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是大喷 = this.当前动作 === '大加速';
    const 是急停 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是滞空 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复活 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷;
    const 是纯滞空 = (是滞空 || !!环境?.是否腾空) && !是复活 && !是失控 && !是死亡;
    const 是大喷杂技 = (是大喷 || 有氨气) && !是纯滞空 && !是失控 && !是复活 && !是死亡 && !是打晕 && !是急停 && !是攻击 && !是倒车动作;
    const 是小喷飞推 = (是小喷 || (是双喷 && !有氨气)) && !是大喷杂技 && !是纯滞空 && !是失控 && !是复活 && !是死亡 && !是打晕 && !是急停 && !是攻击 && !是倒车动作;
    const 是飞天 = 是纯滞空;
    const 是否腾空 = !!环境?.是否腾空 || (是复活 && 复相 < 0.68) || 是失控 || 是滞空;
    const 是倒车 =
      !是待机 &&
      (是倒车动作 || !!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急停 &&
      !是起步 &&
      !是打晕 &&
      !是失控 &&
      !是庆祝 &&
      !是飞天 &&
      !是大喷杂技 &&
      !是小喷飞推 &&
      !是攻击 &&
      !是复活 &&
      !是死亡 &&
      !是吟唱;

    const 展示台动 = !环境 && (是行走 || 是倒车动作 || 是小喷 || 是双喷 || 是大喷 || 是转弯);
    const 推滚速率 = 是待机 ? 0 : 展示台动 ? Math.max(24, Math.abs(有效速度)) : Math.abs(有效速度);
    const 正在推滚 =
      !是待机 &&
      !是起步 &&
      !是打晕 &&
      !是庆祝 &&
      !是吟唱 &&
      !是死亡 &&
      (是倒车 || 推滚速率 > 0.5 || 是行走 || 是小喷 || 是双喷 || 是大喷 || 是转弯);

    // ----------------------------------------------------
    // 核心机制：粪球随滚动距离越滚越大；切回预览待机/开局动作归回小粪球
    // ----------------------------------------------------
    const 最大球倍 = 5.2 * 球成长上限倍;
    if (!环境 && (是待机 || 是起步)) {
      // 编辑器预览切回待机/开局嘲讽时回到“开局站在小粪球上”的初态
      this.当前球倍率 = 平滑追随(this.当前球倍率, 1.0, 5.5, dt);
      if (Math.abs(this.当前球倍率 - 1.0) < 0.005) this.当前球倍率 = 1.0;
    } else if (正在推滚 && !是倒车 && !是急停 && !是失控 && !是复活) {
      // 赛场/预览推球：越推滚越远，粪球越粘越大，最高滚成巨无霸大粪球
      const 生长系数 = 环境 ? 0.0085 : 0.036;
      const 倍增量 = 推滚速率 * dt * 生长系数 * 球成长上限倍;
      this.当前球倍率 = Math.min(最大球倍, this.当前球倍率 + 倍增量);
    }

    // 预览急停 / 失控 / 眩晕动作时若没有碰撞触发，也模拟一次轻轻撞顿缩水
    if (!环境 && (是失控 || 是打晕) && this.动作计时 < 0.04 && this.当前球倍率 > 1.05) {
      this.通知碰撞阻碍(0.8);
    }

    const 重创 = this.步进重创状态(dt);
    this.平滑球倍率 = 平滑追随(this.平滑球倍率, this.当前球倍率, 9.5, dt);
    const R = this.基准球半径 * k * this.平滑球倍率;

    // 弹性压扁形变（撞到障碍或落地时啪叽一扁再弹回圆滚）
    const 球弹压目标 = 重创.激活
      ? -重创.扁压 * 0.34
      : 是急停
        ? -0.14
        : 是庆祝 || 是大喷杂技
          ? Math.sin(t * 10.4) * 0.06
          : 0;
    const 球压值 = this.球压扁弹簧.更新(球弹压目标, dt, 165, 10.5, 0.42);
    const 虫弹跳 = this.虫跳弹簧.更新(0, dt, 150, 10.0, 0.8);
    const 球Y压 = Math.max(0.68, Math.min(1.28, 1 + 球压值));
    const 球XZ压 = 1 / Math.sqrt(球Y压);

    // 站球 vs 推球模式混成：
    // 开局/待机/起步嘲讽笑话跳舞/庆祝/吟唱/眩晕/大加速杂技 -> 站在粪球上面
    // 推球行走/拐弯/小加速飞推/急停/攻击 -> 在粪球后方推滚粪球
    const 要站球上 = (是待机 || 是起步 || 是庆祝 || 是吟唱 || 是打晕 || 是大喷杂技) && !是飞天 && !是失控 && !是死亡;
    const 目标站球 = 要站球上 ? 1.0 : 0.0;
    if (!this.状态已首帧) {
      this.站球进度 = 目标站球;
    } else {
      this.站球进度 = 平滑追随(this.站球进度, 目标站球, 11.5, dt);
    }
    if (Math.abs(目标站球 - this.站球进度) < 0.002) this.站球进度 = 目标站球;
    const sB = this.站球进度 * this.站球进度 * (3 - 2 * this.站球进度);

    const 目标飞推 = 是小喷飞推 ? 1.0 : 0.0;
    if (!this.状态已首帧) {
      this.小喷飞推混度 = 目标飞推;
    } else {
      this.小喷飞推混度 = 平滑追随(this.小喷飞推混度, 目标飞推, 14.0, dt);
    }
    if (Math.abs(目标飞推 - this.小喷飞推混度) < 0.002) this.小喷飞推混度 = 目标飞推;
    const fB = this.小喷飞推混度 * this.小喷飞推混度 * (3 - 2 * this.小喷飞推混度);

    // 更新步态相位与球体滚转角
    if (正在推滚) {
      const 步频 = Math.min(36, 15 + Math.min(48, 推滚速率) * 0.45);
      this.步态相位 += dt * 步频 * (是倒车 ? -1 : 1);
      const 滚速 = (推滚速率 * 0.24 * (是倒车 ? -1 : 1)) / Math.max(0.28, R);
      this.球滚转角 += 滚速 * dt;
    } else if (是起步 || 是庆祝) {
      // 站在球上踩球杂技轻微来回滚动
      this.步态相位 += dt * (是跳舞 ? 8.2 : 6.0);
      this.球滚转角 = 平滑追随(this.球滚转角, Math.sin(t * 3.8) * 0.26, 6.0, dt);
    } else if (是待机) {
      // 回到最近整数圈，让粪球搞怪脸正面朝前看着镜头
      const 整圈 = Math.round(this.球滚转角 / (Math.PI * 2)) * Math.PI * 2;
      this.球滚转角 = 平滑追随(this.球滚转角, 整圈, 5.0, dt);
    }

    // ----------------------------------------------------
    // 计算粪球与史太郎目标位姿（粪球优先作为主体，始终稳坐 (0,0,0) 中心！）
    // ----------------------------------------------------
    let 球X = 0;
    let 球Z = 0;
    let 球浮Y = 0;
    let 球歪 = -侧偏 * 0.16 * (1 - sB * 0.55);

    let 体X = 0;
    let 体Y = 0;
    let 体Z = 0;
    let 体仰X = 0;
    let 体偏Y = 0;
    let 体歪Z = 0;

    let 胸X = 0;
    let 胸Y = 0;
    let 胸Z = 0;
    let 头X = 0;
    let 头Y = 0;
    let 头Z = 0;
    let 翅张度 = 0;
    let 翅振度 = 0;
    let 攻轨迹进 = 0;

    // 推球基础体高与倒立Z偏：粪球居中，小屎壳郎自动绕到球后方推滚，跳上跳下时自带跨球弧线
    const 推触点高 = Math.min(R * 1.18, 0.72 * k + R * 0.14);
    const 球心偏高 = (R - 推触点高) / Math.max(0.01, R);
    const 后切水平距 = R * Math.sqrt(Math.max(0.22, 1 - 球心偏高 * 球心偏高));
    const 推球体Z = 球Z - 后切水平距 - 0.46 * k;
    const 站球顶Y = R * 2.07 * 球Y压;
    const 跃球弧抬 = Math.sin(sB * Math.PI) * (0.42 * k + R * 0.48);

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.84) : null;
    if (重创.激活) {
      球X += 重创.推向 * 0.16 * k * 重创.包络;
      球浮Y = Math.abs(重创.震波) * 0.14 * k;
      体X = 重创.推向 * 0.24 * k * 重创.包络;
      体Y = Math.max(0.56 * k, (站球顶Y + 0.34 * k) * sB + 0.58 * k * (1 - sB)) + 0.16 * k * 重创.包络 + 跃球弧抬;
      体Z = (1 - sB) * (-后切水平距 - 0.40 * k);
      体仰X = -0.36 * 重创.包络;
      体歪Z = 重创.推向 * 0.42 * 重创.包络;
      翅张度 = 0.55 * 重创.包络;
      翅振度 = Math.sin(t * 28) * 0.32;
    } else if (亡态) {
      // 从站在粪球顶端的待机姿出发：惊起扑翅后仰翻摔落到球后地面，四脚朝天微弹静止
      const d = 亡态.终倒;
      const f = 1 - d;
      const 翻弧 = Math.sin(Math.min(1, 亡态.倒 * 1.15) * Math.PI);
      球Z = 0;
      球X = 0;
      球歪 = 0.22 * d;
      体X = -0.22 * k * d;
      体Y = (站球顶Y + 0.28 * k) * f + 0.48 * k * d + (0.28 * 翻弧 + 0.08 * 亡态.弹) * k;
      体Z = (-R - 0.44 * k) * d;
      体歪Z = -0.22 * 亡态.蓄 + Math.PI * d;
      体仰X = -0.06 * f - 0.28 * 亡态.蓄 - 0.02 * d;
      翅张度 = 0.65 * Math.sin(Math.min(1, 亡态.倒 * 1.35) * Math.PI);
      翅振度 = Math.sin(t * 26) * 0.34 * (1 - 亡态.倒);
    } else if (是失控) {
      球浮Y = 0.72 * k + Math.abs(Math.sin(t * 14)) * 0.22 * k;
      球Z = 0;
      体Y = 球浮Y + R * 2.05 + 0.28 * k;
      体Z = 0;
      体仰X = Math.sin(t * 13) * 0.48;
      体歪Z = Math.cos(t * 12) * 0.52;
      体偏Y = t * 6.5;
      翅张度 = 0.86;
      翅振度 = Math.sin(t * 26) * 0.40;
    } else if (是复活) {
      球Z = 0;
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        球浮Y = Math.sin(p * Math.PI) * 1.45 * k;
        体Y = 球浮Y + R * 2.07 + 0.28 * k;
        体Z = 0;
        体仰X = (1 - p) * 0.30;
        翅张度 = 1.0 - 平滑阶跃(0.55, 0.68, 复相);
        翅振度 = Math.sin(复相 * Math.PI * 10) * 0.38;
      } else {
        const b = Math.sin(((复相 - 0.68) / 0.32) * Math.PI);
        体Y = 站球顶Y + (0.28 - b * 0.08) * k;
        体Z = 0;
        体仰X = -0.06;
      }
    } else if (是飞天) {
      const 浮 = (环境?.飞行高度 ? Math.max(0.86, 环境.飞行高度) : 0.94) * k + Math.sin(t * 8.2) * 0.06 * k;
      球浮Y = 浮;
      球Z = 0;
      体Y = 浮 + Math.max(0.76 * k, 推触点高 + 0.24 * k);
      体Z = -后切水平距 - 0.52 * k;
      体仰X = 0.26 + Math.sin(t * 5) * 0.04;
      体歪Z = -侧偏 * 0.36;
      头Y = 侧偏 * 0.22;
      翅张度 = 1.0;
      翅振度 = Math.sin(t * 32) * 0.44;
    } else if (是大喷杂技) {
      // 大加速：直接跑到粪球顶上站立起来耍杂技前进！（高举前爪摇摆平衡，中后足在球顶飞快踩球搓滚）
      const 相 = this.步态相位;
      const 杂技摆 = Math.sin(t * 7.4);
      const 杂技点 = Math.sin(t * 10.2);
      const 顶舞Y = 站球顶Y + 0.36 * k + Math.abs(Math.sin(相 * 0.5)) * 0.09 * k + Math.max(0, 虫弹跳) * 0.14 * k;
      体Y = (1 - sB) * 0.52 * k + sB * 顶舞Y + 跃球弧抬;
      体Z = (1 - sB) * 推球体Z + sB * (Math.sin(相) * 0.04 * k);
      体X = sB * (杂技摆 * 0.06 * k + 侧偏 * 0.05 * k);
      体偏Y = (1 - sB) * Math.PI * 0.2 + sB * (Math.sin(t * 5.0) * 0.24);
      体仰X = (1 - sB) * 0.32 + sB * (-0.78 + 杂技点 * 0.14);
      体歪Z = sB * (杂技摆 * 0.24 - 侧偏 * 0.28);
      胸X = sB * (-0.22 + Math.cos(t * 9.8) * 0.10);
      头X = sB * (-0.16 + Math.sin(t * 11.5) * 0.14);
      头Y = sB * Math.sin(t * 6.4) * 0.28;
      翅张度 = 0;
      翅振度 = 0;
    } else if (是小喷飞推) {
      // 小加速：保持背身推球朝向不掉头卡顿，掀开鞘翅振翅悬空猛蹬粪球往前飞推！
      const 相 = this.步态相位;
      const 悬高 = Math.max(0.68 * k, 推触点高 + 0.16 * k) + Math.sin(t * 15) * 0.045 * k;
      体Y = (1 - sB) * 悬高 + sB * (站球顶Y + 0.30 * k) + 跃球弧抬;
      体Z = (1 - sB) * 推球体Z;
      体X = 侧偏 * 0.06 * k * (1 - sB);
      体偏Y = Math.PI + Math.sin(相) * 0.05 + 侧偏 * 0.18;
      体仰X = 0.56 + Math.sin(t * 12) * 0.05;
      体歪Z = 侧偏 * 0.28 + Math.cos(相) * 0.05;
      胸X = -0.16;
      头X = -0.20;
      头Y = -侧偏 * 0.20;
      翅张度 = 1.0;
      翅振度 = Math.sin(t * 36) * 0.48;
    } else if (是攻击) {
      const 攻相01 = 环境 ? Math.min(1, this.动作计时 / 0.50) : (this.动作计时 % 0.76) / 0.76;
      攻轨迹进 = 攻相01;
      const 蓄 = 攻相01 < 0.24 ? 平滑阶跃(0, 0.24, 攻相01) : 0;
      const 斩 = 攻相01 >= 0.24 && 攻相01 < 0.70 ? 平滑阶跃(0.24, 0.42, 攻相01) : 0;
      const 收 = 攻相01 >= 0.70 ? 1 - 平滑阶跃(0.70, 1.0, 攻相01) : 1;
      if (是普攻) {
        球Z = (0.18 * 斩 * 收 - 0.08 * 蓄) * k;
        体Y = 0.50 * k + 跃球弧抬;
        体Z = 推球体Z + 0.22 * 斩 * 收 * k;
        体偏Y = Math.PI;
        体仰X = 0.44 - 0.18 * 蓄 + 0.16 * 斩 * 收;
      } else {
        球X = 攻向 * (-0.12 * 蓄 + 0.22 * 斩 * 收) * k;
        体Y = 0.52 * k + 跃球弧抬;
        体Z = 推球体Z;
        体偏Y = 攻向 * (-0.36 * 蓄 + 0.68 * 斩 * 收);
        体歪Z = -攻向 * 0.24 * 斩 * 收;
        体仰X = 0.14;
        头Y = 攻向 * 0.32 * 斩 * 收;
      }
    } else if (是急停) {
      球Z = 0;
      体Y = 0.48 * k + 跃球弧抬;
      体Z = 推球体Z + 0.10 * k;
      体偏Y = Math.PI;
      体仰X = -0.22;
      胸X = -0.14;
    } else if (sB > 0.5) {
      // 站在粪球顶部（待机 / 嘲讽 / 笑话 / 跳舞 / 庆祝 / 吟唱 / 眩晕）
      const 跳高 = 是庆祝
        ? Math.abs(Math.sin(t * 5.2)) * 0.38 * k
        : 是跳舞
          ? Math.abs(Math.sin(t * 7.8)) * 0.10 * k
          : 是笑话
            ? Math.abs(Math.sin(t * 15)) * 0.05 * k
            : 0;
      体Y = (1 - sB) * 0.52 * k + sB * (站球顶Y + 0.28 * k + 跳高 + Math.max(0, 虫弹跳) * 0.16 * k) + 跃球弧抬;
      体Z = (1 - sB) * 推球体Z + sB * (是待机 ? 0 : Math.sin(t * 4) * 0.03 * k);
      体仰X = 是嘲讽 ? -0.30 : 是庆祝 ? -0.38 : 是吟唱 ? -0.44 : -0.06 + Math.sin(t * 2.4) * 0.03;
      体偏Y = 是跳舞 ? Math.sin(t * 3.9) * 0.34 : 是庆祝 ? Math.sin(t * 3.6) * 0.36 : 0;
      体歪Z = 是打晕 ? Math.sin(t * 5.2) * 0.22 : 是跳舞 ? Math.sin(t * 7.8) * 0.18 : 0;
      头Y = 是待机 ? Math.sin(t * 1.3) * 0.24 : 是打晕 ? Math.sin(t * 6.8) * 0.42 : 0;
      头Z = 是打晕 ? Math.cos(t * 7.4) * 0.32 : 0;
      if (是吟唱 || 是庆祝) {
        翅张度 = 0.42;
        翅振度 = Math.sin(t * 16) * 0.22;
      }
    } else if (是倒车) {
      // 倒车：屎壳郎转过身面朝粪球，两只大前铲脚抱扒住球背往回拽滚，中后四腿飞快倒踩地面撤步，歪头扭胸往身后瞄路况！
      const 倒相 = -this.步态相位;
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.abs(侧偏) > 0.08 ? Math.sign(侧偏) : 0;
      const 弯度 = 是左拐 || 是右拐 ? 0.88 : Math.min(1, Math.abs(侧偏));
      const 回头向 = 弯向 !== 0 ? 弯向 : 1;

      体Y = (0.48 + Math.abs(Math.sin(倒相)) * 0.045) * k + Math.max(0, 虫弹跳) * 0.12 * k + 跃球弧抬;
      体Z = 球Z - 后切水平距 - 0.72 * k - Math.sin(倒相 * 2) * 0.02 * k;
      体偏Y = Math.sin(倒相) * 0.06 - 回头向 * (0.14 + 0.14 * 弯度);
      体仰X = -0.22 + Math.cos(倒相 * 2) * 0.04;
      体歪Z = Math.cos(倒相) * 0.05 + 侧偏 * 0.22;
      胸X = -0.06;
      胸Y = 回头向 * (0.28 + 0.14 * 弯度);
      头X = 0.08;
      头Y = 回头向 * (0.52 + 0.20 * 弯度) + Math.sin(t * 2.6) * 0.12;
      头Z = -回头向 * 0.14;
    } else {
      // 普通推球奔跑姿态（行走 / 拐弯）：经典真屎壳郎背身倒立后蹬推球！
      const 相 = this.步态相位;
      const 正在压弯 = 是转弯 || Math.abs(侧偏) > 0.12;
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.sign(侧偏);
      const 弯度 = 是左拐 || 是右拐 ? 0.88 : Math.min(1, Math.abs(侧偏));

      体Y = (0.50 + Math.abs(Math.sin(相)) * 0.04) * k + Math.max(0, 虫弹跳) * 0.14 * k + 跃球弧抬;
      体Z = 推球体Z - Math.sin(相 * 2) * 0.025 * k;
      // 掉转180度背身倒立：头低在后方看着地面、屁股和长后腿翘高蹬住前方粪球背面
      体偏Y = Math.PI + Math.sin(相) * 0.05;
      体仰X = 0.48 + Math.sin(相) * 0.05;
      体歪Z = Math.cos(相) * 0.05;
      胸X = -0.18;
      头X = -0.22;
      if (正在压弯) {
        体偏Y = Math.PI + 弯向 * 0.20 * 弯度;
        体歪Z = 弯向 * 0.26 * 弯度;
        胸Y = -弯向 * 0.16 * 弯度;
        头Y = -弯向 * 0.22 * 弯度;
      }
    }

    // 所有位姿通道平滑插值过渡
    const 速率 = 是复活 || 重创.激活 ? 22 : 12.5;
    const 展翅速 = 翅张度 > this.展翅混度 ? 12 : 9;
    if (!this.状态已首帧) {
      this.状态已首帧 = true;
      this.展翅混度 = 翅张度;
      this.平滑球X = 球X;
      this.平滑球Z = 球Z;
      this.平滑球Y = 球浮Y;
      this.平滑球歪 = 球歪;
      this.平滑体X = 体X;
      this.平滑体Y = 体Y;
      this.平滑体Z = 体Z;
      this.平滑仰X = 体仰X;
      this.平滑偏Y = 体偏Y;
      this.平滑歪Z = 体歪Z;
      this.平滑胸X = 胸X;
      this.平滑胸Y = 胸Y;
      this.平滑胸Z = 胸Z;
      this.平滑头X = 头X;
      this.平滑头Y = 头Y;
      this.平滑头Z = 头Z;
    } else {
      this.展翅混度 = 平滑追随(this.展翅混度, 翅张度, 展翅速, dt);
      this.平滑球X = 平滑追随(this.平滑球X, 球X, 速率, dt);
      this.平滑球Z = 平滑追随(this.平滑球Z, 球Z, 速率, dt);
      this.平滑球Y = 平滑追随(this.平滑球Y, 球浮Y, 速率, dt);
      this.平滑球歪 = 平滑追随(this.平滑球歪, 球歪, 速率, dt);
      this.平滑体X = 平滑追随(this.平滑体X, 体X, 速率, dt);
      this.平滑体Y = 平滑追随(this.平滑体Y, 体Y, 速率, dt);
      this.平滑体Z = 平滑追随(this.平滑体Z, 体Z, 速率, dt);
      this.平滑仰X = 平滑追随(this.平滑仰X, 体仰X, 速率, dt);
      this.平滑偏Y = 平滑追随(this.平滑偏Y, 体偏Y, 速率, dt);
      this.平滑歪Z = 平滑追随(this.平滑歪Z, 体歪Z, 速率, dt);
      this.平滑胸X = 平滑追随(this.平滑胸X, 胸X, 速率, dt);
      this.平滑胸Y = 平滑追随(this.平滑胸Y, 胸Y, 速率, dt);
      this.平滑胸Z = 平滑追随(this.平滑胸Z, 胸Z, 速率, dt);
      this.平滑头X = 平滑追随(this.平滑头X, 头X, 速率, dt);
      this.平滑头Y = 平滑追随(this.平滑头Y, 头Y, 速率, dt);
      this.平滑头Z = 平滑追随(this.平滑头Z, 头Z, 速率, dt);
    }

    // ----------------------------------------------------
    // 写入粪球大伴位姿与活体表情动作
    // ----------------------------------------------------
    const 球地高 = 获取局部地面高度(this.平滑球X, this.平滑球Z, 环境);
    const 球倾抬 = R * (1 - Math.cos(this.平滑球歪));
    const 球底Y = 球地高 + this.平滑球Y + 球倾抬;
    this.粪球总枢.position.set(this.平滑球X, 球底Y, this.平滑球Z);
    this.粪球总枢.rotation.set(0, 0, this.平滑球歪);
    this.粪球压扁枢.scale.set(球XZ压, 球Y压, 球XZ压);
    this.粪球缩放枢.scale.setScalar(this.平滑球倍率);
    this.粪球滚枢.rotation.set(this.球滚转角, 0, 0);

    // 粪球表情戏：眼白自带眩晕蚊香圈贴图，滚起来跟着转晕，死亡后停住
    const 亡静 = 亡态 ? 1 - 亡态.倒 : 1;
    const 晕中非亡 = this.球晕惊恐计时 > 0 || 重创.激活 || 是打晕 || 是失控;
    const 晕度 = 晕中非亡 ? 1 : 亡态 ? 亡态.倒 : 0;
    const 发晕中 = 晕中非亡 || 是死亡;
    if (this.球眼白纹) {
      const 晕转速 = (发晕中 ? 7.2 : 正在推滚 ? 3.4 : 1.2) * 亡静;
      this.球眼白角 += 晕转速 * dt;
      this.球眼白纹.rotation = this.球眼白角;
    }
    const 瞳偏X = (发晕中 ? Math.cos(t * 9.5) * 0.022 * k : Math.sin(t * 2.4) * 0.020 * k) * 亡静;
    const 瞳偏Y = (发晕中 ? Math.sin(t * 9.5) * 0.018 * k : sB > 0.5 ? 0.016 * k : Math.cos(t * 3.1) * 0.012 * k) * 亡静;
    const 瞳缩 = 0.82 + (0.42 - 0.82) * 晕度;
    this.球左瞳.position.set(0.145 * k + 瞳偏X, 0.06 * k + 瞳偏Y, this.基准球半径 * k * 0.955);
    this.球右瞳.position.set(-0.145 * k - 瞳偏X, 0.06 * k + 瞳偏Y, this.基准球半径 * k * 0.955);
    this.球左瞳.scale.set(瞳缩, 瞳缩, 0.65);
    this.球右瞳.scale.set(瞳缩, 瞳缩, 0.65);
    this.球左眉.rotation.z = -0.22 + (0.34 - -0.22) * 晕度;
    this.球右眉.rotation.z = 0.22 + (-0.34 - 0.22) * 晕度;
    const 正常嘴开 = 正在推滚 ? 0.72 + Math.abs(Math.sin(t * 10)) * 0.35 : 0.55 + Math.sin(t * 2.4) * 0.12 * 亡静;
    const 嘴开 = 正常嘴开 + (1.25 - 正常嘴开) * 晕度;
    const 嘴宽 = 1.38 + (1.05 - 1.38) * 晕度;
    this.球大嘴.scale.set(嘴宽, 嘴开, 0.58);

    // 巨球防遮挡视野半透明机制：粪球滚到比较大（超过 1.60 倍）时平滑变半透明（最低约 38% 不透），既清晰保留大粪球与搞怪五官，又能看清前方路况与障碍
    const 球成长比 = Math.max(this.平滑球倍率, (R / Math.max(0.01, this.基准球半径)) * 0.92);
    const 透进 = 平滑阶跃(1.60, 3.40, 球成长比);
    const 球不透 = 1.0 - 0.62 * 透进;
    const 要透明 = 球不透 < 0.995;
    const 状态切换 = 要透明 !== this.球当前透明态;
    this.球当前透明态 = 要透明;
    this.粪球壳.castShadow = true;
    for (const 材 of this.球壳材质组) {
      材.opacity = 球不透;
      if (状态切换) {
        材.transparent = 要透明;
        材.depthWrite = !要透明;
        材.needsUpdate = true;
      }
    }
    const 脸不透 = 要透明 ? Math.max(0.52, 球不透 + 0.16) : 1.0;
    for (const 材 of this.球脸材质组) {
      材.opacity = 脸不透;
      if (状态切换) {
        材.transparent = 要透明;
        材.depthWrite = !要透明;
        材.needsUpdate = true;
      }
    }

    // 苍蝇绕球嗡嗡飞（自动跟随当前粪球半径在球周上空盘旋，死亡后停稳）
    this.苍蝇环角 += (正在推滚 ? 6.5 : 3.2) * 亡静 * dt;
    this.小苍蝇环.rotation.y = this.苍蝇环角;
    const 蝇绕距 = R + 0.20 * k;
    for (let i = 0; i < this.苍蝇列表.length; i++) {
      const a = (i * Math.PI * 2) / 3;
      this.苍蝇列表[i].position.set(
        Math.cos(a) * 蝇绕距,
        R * 1.38 + (0.12 + Math.sin(t * 14 + i * 2.1) * 0.09 * 亡静) * k,
        Math.sin(a) * 蝇绕距
      );
    }

    // ----------------------------------------------------
    // 写入史太郎虫躯位姿 + 地形防穿地护栏
    // ----------------------------------------------------
    const 地面中心高 = 获取局部地面高度(this.平滑体X, this.平滑体Z, 环境);
    let 最终体Y = this.平滑体Y + 地面中心高;
    if (!是飞天 && !是否腾空 && !是死亡 && !是大喷杂技 && !是小喷飞推 && sB < 0.3) {
      const 头前采样地 = 获取局部地面高度(this.平滑体X, this.平滑体Z - 0.45 * k, 环境);
      const 体地高 = Math.max(地面中心高, 头前采样地);
      const 俯倾下沉 = 0.56 * k * Math.max(0, Math.sin(this.平滑仰X)) + 0.42 * k * Math.max(0, -Math.sin(this.平滑仰X));
      const 侧歪下沉 = 0.38 * k * Math.abs(Math.sin(this.平滑歪Z));
      const 安全体底 = 体地高 + 0.18 * k + 俯倾下沉 + 侧歪下沉;
      if (最终体Y < 安全体底) 最终体Y = 安全体底;
    }

    this.体枢.position.set(
      this.平滑体X + 惯性态.离心甩 * 0.05 * k,
      最终体Y,
      this.平滑体Z - Math.max(-0.018 * k, Math.min(0.012 * k, 惯性态.纵拉 * 0.012 * k))
    );
    this.体枢.rotation.set(
      this.平滑仰X - 惯性态.纵拉 * 0.05,
      this.平滑偏Y,
      this.平滑歪Z + 惯性态.离心甩 * 0.06
    );
    this.腹甲枢.rotation.set(-0.04, 0, 0);
    this.前胸枢.rotation.set(this.平滑胸X, this.平滑胸Y, this.平滑胸Z + 惯性态.横震 * 0.05);
    this.虫头枢.rotation.set(this.平滑头X, this.平滑头Y, this.平滑头Z);

    const 须晃 = Math.sin(t * (正在推滚 ? 14 : 5)) * 0.10 * 亡静;
    this.左触角枢.rotation.set(须晃, 0.12, 0);
    this.右触角枢.rotation.set(-须晃, -0.12, 0);

    // 精巧口器微动：推动/待机/倒车使劲时小颚轻轻咬合，四根口须灵敏微颤
    const 咬合相 = Math.sin(t * (正在推滚 ? 12 : 4.2)) * 亡静;
    const 颚张 = (是攻击 ? 0.34 : 正在推滚 ? 0.16 : 0.08) + Math.max(0, 咬合相) * 0.14;
    this.左小颚枢.rotation.set(0.06, 颚张, 0);
    this.右小颚枢.rotation.set(0.06, -颚张, 0);
    this.左外须枢.rotation.set(须晃 * 1.4, 0.14 + 咬合相 * 0.08, 0);
    this.右外须枢.rotation.set(-须晃 * 1.4, -0.14 - 咬合相 * 0.08, 0);
    this.左内须枢.rotation.set(-须晃 * 1.1, 0.08 - 咬合相 * 0.06, 0);
    this.右内须枢.rotation.set(须晃 * 1.1, -0.08 + 咬合相 * 0.06, 0);

    // 鞘翅掀开与透明内翅（大加速飞冲或受击时张开；常驻可见+透明度/缩收防止首次显隐触发着色器卡顿）
    const 翅开 = Math.max(0, Math.min(1.0, this.展翅混度));
    this.左鞘翅枢.rotation.set(翅开 * 0.72, -翅开 * 0.85, 翅开 * 0.28);
    this.右鞘翅枢.rotation.set(翅开 * 0.72, 翅开 * 0.85, -翅开 * 0.28);
    const 膜显 = 翅开 > 0.02;
    this.左膜翅枢.visible = true;
    this.右膜翅枢.visible = true;
    this.左膜翅片.visible = true;
    this.右膜翅片.visible = true;
    this.膜翅材.opacity = 膜显 ? 0.80 * 平滑阶跃(0.02, 0.22, 翅开) : 0;
    if (膜显) {
      const 膜展 = Math.min(1.0, Math.max(0.08, 平滑阶跃(0.02, 0.42, 翅开)));
      this.左膜翅枢.scale.set(膜展, 1, 膜展);
      this.右膜翅枢.scale.set(膜展, 1, 膜展);
      this.左膜翅枢.rotation.set(0.18, 0.10, 翅振度);
      this.右膜翅枢.rotation.set(0.18, -0.10, -翅振度);
    } else {
      this.左膜翅枢.scale.setScalar(0.0001);
      this.右膜翅枢.scale.setScalar(0.0001);
    }

    // ----------------------------------------------------
    // 六条腿真三维反向运动学（站球上踩球表面 / 推球时前足扒地、后足蹬球背！）
    // ----------------------------------------------------
    this.总枢.updateMatrix();
    this.虫总枢.updateMatrix();
    this.体枢.updateMatrix();
    this.前胸枢.updateMatrix();

    _临时矩阵B.copy(this.体枢.matrix);
    _临时矩阵C.multiplyMatrices(_临时矩阵B, this.前胸枢.matrix);

    const 真实球心X = this.平滑球X;
    const 真实球心Y = 球底Y + R * 球Y压;
    const 真实球心Z = this.平滑球Z;
    const 相 = this.步态相位;

    for (let idx = 0; idx < this.节肢群.length; idx++) {
      const 腿 = this.节肢群[idx];
      const sx = 腿.是左 ? 1 : -1;
      const 父阵 = 腿.挂在胸 ? _临时矩阵C : _临时矩阵B;

      // 三角步态交错
      const 是A组 =
        (腿.位置组 === 0 && 腿.是左) ||
        (腿.位置组 === 1 && !腿.是左) ||
        (腿.位置组 === 2 && 腿.是左);
      const 步相 = 是A组 ? 相 : 相 + Math.PI;
      const 摆s = 正在推滚 || 是跳舞 ? Math.sin(步相) : 0;
      const 抬c = 正在推滚 || 是跳舞 ? Math.max(0, Math.cos(步相)) : 0;

      // 1. 站球姿态髋角
      _临时欧拉.set(
        腿.位置组 === 0 ? -0.35 - (是嘲讽 ? 0.55 : 0) : 腿.位置组 === 1 ? -0.05 : 0.25,
        腿.基准偏角 + 摆s * 0.22,
        sx * (是嘲讽 && 腿.位置组 === 0 ? 0.55 : 0.92),
        'XYZ'
      );
      _站球四元.setFromEuler(_临时欧拉);

      // 2. 推球姿态髋角（正常背身倒立推球 vs 倒车面朝球背扒拉往后拽）
      const 推髋X = 是倒车
        ? 腿.位置组 === 0
          ? -0.82 - 抬c * 0.16
          : 腿.位置组 === 1
            ? -0.18 - 抬c * 0.18
            : 0.24 - 抬c * 0.18
        : 腿.位置组 === 0
          ? -0.68 - 抬c * 0.20
          : 腿.位置组 === 1
            ? -0.45 - 抬c * 0.20
            : 0.72 + 抬c * 0.18;
      const 推髋Z = 是倒车
        ? sx * (腿.位置组 === 0 ? 0.72 : 1.04) + sx * 抬c * 0.14
        : sx * (腿.位置组 === 2 ? 0.56 : 0.94) + sx * 抬c * 0.16;
      const 推髋Y = 是倒车 ? 腿.基准偏角 * (腿.位置组 === 0 ? 0.55 : 1) - 摆s * 0.24 : 腿.基准偏角 + 摆s * 0.26;
      _临时欧拉.set(推髋X, 推髋Y, 推髋Z, 'XYZ');
      _推球四元.setFromEuler(_临时欧拉);

      // 3. 飞行/抱球姿态髋角
      _临时欧拉.set(-0.62, sx * 0.25, sx * 0.68, 'XYZ');
      _飞四元.setFromEuler(_临时欧拉);

      // 4. 死亡翻躺：倒下途中腿微微抽搐，砸地后停住不动
      const 亡腿 = 亡态 ? 亡态.终倒 : 1;
      const 亡抽 = 亡态 ? Math.sin(t * 16 + idx) * 0.08 * (1 - 亡态.倒) : 0;
      _临时欧拉.set(0.28 + 亡抽, 腿.基准偏角 * 0.4, sx * 0.58, 'XYZ');
      _爬四元.setFromEuler(_临时欧拉);

      腿.根枢.quaternion.identity();
      if (是死亡) {
        腿.大腿枢.quaternion.copy(_站球四元).slerp(_爬四元, 亡腿);
      } else {
        腿.大腿枢.quaternion.copy(_推球四元).slerp(_站球四元, sB);
        if (fB > 0.001 && 腿.位置组 !== 2) {
          _临时欧拉.set(-0.42 + 抬c * 0.22, 腿.基准偏角 + 摆s * 0.18, sx * 0.82, 'XYZ');
          _飞推四元.setFromEuler(_临时欧拉);
          腿.大腿枢.quaternion.slerp(_飞推四元, fB * (1 - sB));
        }
        if (是飞天 || 是否腾空) {
          腿.大腿枢.quaternion.slerp(_飞四元, 0.85);
        }
      }

      腿.根枢.updateMatrix();
      腿.大腿枢.updateMatrix();

      // 计算膝盖在总枢局部空间坐标 (kx, ky, kz)
      _临时矩阵A.multiplyMatrices(父阵, 腿.根枢.matrix);
      _临时矩阵A.multiply(腿.大腿枢.matrix);
      _临时向量2.set(0, -腿.大腿长, 0).applyMatrix4(_临时矩阵A);
      const kx = _临时向量2.x;
      const ky = _临时向量2.y;
      const kz = _临时向量2.z;

      let 脚踝X = kx;
      let 脚踝Y = ky - 腿.基准小腿长;
      let 脚踝Z = kz;
      let 脚掌朝向 = sx * (腿.位置组 === 0 ? 0.30 : 腿.位置组 === 1 ? 0.12 : -0.15);
      let 脚仰弯曲 = 0;

      if (是死亡) {
        const 弧缩 = 1 / Math.max(1, this.平滑球倍率 * 0.52);
        const 站X角 = sx * (腿.位置组 === 0 ? 0.34 : 腿.位置组 === 1 ? 0.44 : 0.30) * 弧缩;
        const 站Z角 = (腿.位置组 === 0 ? 0.42 : 腿.位置组 === 1 ? 0.0 : -0.44) * 弧缩;
        _暂向1.set(站X角, 1.0, 站Z角).normalize();
        const 站球触半径 = R + 0.025 * k;
        const 起踝X = 真实球心X + _暂向1.x * 站球触半径 * 球XZ压;
        const 起踝Y = 真实球心Y + _暂向1.y * 站球触半径 * 球Y压;
        const 起踝Z = 真实球心Z + _暂向1.z * 站球触半径 * 球XZ压;
        const 仰躺踝X = kx + sx * 0.14 * k;
        const 仰躺踝Y = Math.max(0.06 * k, ky + 0.22 * k);
        const 仰躺踝Z = kz + (腿.位置组 === 2 ? -0.10 : 0.10) * k;
        脚踝X = 起踝X * (1 - 亡腿) + 仰躺踝X * 亡腿;
        脚踝Y = 起踝Y * (1 - 亡腿) + 仰躺踝Y * 亡腿;
        脚踝Z = 起踝Z * (1 - 亡腿) + 仰躺踝Z * 亡腿;
      } else if (是失控) {
        脚踝X = kx + sx * 0.16 * k + Math.sin(t * 20 + idx) * 0.14 * k;
        脚踝Y = ky - 0.18 * k + Math.cos(t * 18 + idx) * 0.14 * k;
        脚踝Z = kz + 0.12 * k;
      } else if (是飞天) {
        // 纯滞空飞扑：前中足贴腹后收，后足紧抓飞升的大粪球背面
        if (腿.位置组 === 2) {
          const 飞抓高 = Math.min(真实球心Y + 0.1 * R, 体Y + 0.1 * k);
          const 飞dy = (飞抓高 - 真实球心Y) / Math.max(0.01, R);
          const 飞水平 = Math.sqrt(Math.max(0.18, 1 - 飞dy * 飞dy));
          脚踝X = 真实球心X - sx * 0.18 * k;
          脚踝Y = 飞抓高;
          脚踝Z = 真实球心Z - 飞水平 * (R * 球XZ压 + 0.03 * k);
        } else {
          脚踝X = kx - sx * 0.06 * k;
          脚踝Y = ky + 0.04 * k;
          脚踝Z = kz - 0.24 * k;
        }
      } else {
        // --- 计算站球模式目标脚踝（普通站球 / 大加速球顶立起耍杂技）---
        const 弧缩 = 1 / Math.max(1, this.平滑球倍率 * 0.52);
        const 站X角 = sx * (腿.位置组 === 0 ? 0.34 : 腿.位置组 === 1 ? 0.44 : 0.30) * 弧缩;
        const 站Z角 = ((腿.位置组 === 0 ? 0.42 : 腿.位置组 === 1 ? 0.0 : -0.44) + 摆s * 0.14) * 弧缩;
        _暂向1.set(站X角, 1.0, 站Z角).normalize();
        const 站球触半径 = R + 0.025 * k;
        let 站踝X = 真实球心X + _暂向1.x * 站球触半径 * 球XZ压;
        let 站踝Y = 真实球心Y + _暂向1.y * 站球触半径 * 球Y压 + 抬c * 0.08 * k + (是嘲讽 && 腿.位置组 === 0 ? 0.16 * k : 0);
        let 站踝Z = 真实球心Z + _暂向1.z * 站球触半径 * 球XZ压;

        if (是大喷杂技) {
          if (腿.位置组 === 0) {
            // 两条前腿高高举起在空中左右摇摆保持杂技平衡！
            const 挥手相 = t * 11.5 + (腿.是左 ? 0 : Math.PI);
            站踝X = 真实球心X + sx * (0.44 + Math.cos(挥手相) * 0.12) * k;
            站踝Y = 最终体Y + (0.34 + Math.sin(挥手相) * 0.18) * k;
            站踝Z = 真实球心Z + (0.20 + Math.sin(挥手相 * 0.5) * 0.10) * k;
          } else {
            // 中后四足在巨球顶部飞快交叉倒腾踩球杂技！
            站踝Y += 抬c * 0.06 * k;
          }
        }

        // --- 计算推球 / 倒车拽球模式目标脚踝 ---
        let 推踝X = kx;
        let 推踝Y = ky;
        let 推踝Z = kz;
        if (是倒车) {
          const 倒相 = -相;
          const 倒步相 = 是A组 ? 倒相 : 倒相 + Math.PI;
          const 倒摆s = Math.sin(倒步相);
          const 倒抬c = Math.max(0, Math.cos(倒步相));
          if (腿.位置组 === 0) {
            // 倒车时两条前铲腿扒住粪球背面交替往后搓拉
            const 拉相 = 倒相 + (腿.是左 ? 0 : Math.PI);
            const 拉抬 = Math.max(0, Math.cos(拉相));
            const 抓高 = Math.max(0.26 * k, Math.min(真实球心Y + 0.34 * R, 0.66 * k + R * 0.14) + Math.sin(拉相) * 0.11 * k);
            const dy球 = Math.max(-0.78, Math.min(0.62, (抓高 - 真实球心Y) / Math.max(0.01, R)));
            const 水平总距 = Math.sqrt(Math.max(0.18, 1 - dy球 * dy球)) * (R * 球XZ压 + 0.025 * k);
            const 横偏 = sx * Math.min(0.24 * k, 水平总距 * 0.38);
            const 后距 = Math.sqrt(Math.max(0.02 * k * k, 水平总距 * 水平总距 - 横偏 * 横偏));
            推踝X = 真实球心X + 横偏;
            推踝Y = 真实球心Y + dy球 * (R * 球Y压 + 0.025 * k);
            推踝Z = 真实球心Z - 后距 - 拉抬 * 0.05 * k;
            脚仰弯曲 = 0.24 + 拉抬 * 0.22;
          } else {
            // 中后四足踏地向后倒退小碎步（抬腿时向-Z迈回，落地后向+Z蹬地拉车往后走）
            const 距心Z = 腿.位置组 === 1 ? -0.02 * k : -0.40 * k;
            const 基X = this.平滑体X + sx * (腿.位置组 === 1 ? 0.50 : 0.44) * k;
            const 基Z = this.平滑体Z + 距心Z - 倒摆s * 0.16 * k;
            const 地高 = 获取局部地面高度(基X, 基Z, 环境);
            推踝X = 基X;
            推踝Y = 地高 + 0.036 * k + 倒抬c * 0.14 * k;
            推踝Z = 基Z;
            脚仰弯曲 = 倒抬c * 0.24;
          }
        } else if (腿.位置组 === 2) {
          // 两条长后腿精准踩贴在前方滚转粪球后下方弧面（就算球滚成巨山也稳稳贴在球背蹬推！）
          const 蹬相 = 腿.是左 ? 相 : 相 + Math.PI;
          const 蹬抬 = Math.max(0, Math.sin(蹬相));
          const 蹬上下 = Math.cos(蹬相) * 0.16 * k;
          const 踢退 = 蹬抬 * 0.06 * k;
          const 目标高 = Math.max(0.28 * k, Math.min(真实球心Y + 0.20 * R, 0.72 * k + R * 0.14) + 蹬上下);
          const dy球 = Math.max(-0.82, Math.min(0.65, (目标高 - 真实球心Y) / Math.max(0.01, R)));
          const 水平总距 = Math.sqrt(Math.max(0.18, 1 - dy球 * dy球)) * (R * 球XZ压 + 0.025 * k);
          const 横偏 = -sx * Math.min(0.24 * k, 水平总距 * 0.36);
          const 后距 = Math.sqrt(Math.max(0.02 * k * k, 水平总距 * 水平总距 - 横偏 * 横偏));
          推踝X = 真实球心X + 横偏;
          推踝Y = 真实球心Y + dy球 * (R * 球Y压 + 0.025 * k);
          推踝Z = 真实球心Z - 后距 - 踢退;
        } else {
          // 背身倒立时，前腿在更后方(-0.34*k)，中腿在中间(-0.02*k)，贴地快速扒推；小加速飞推时前中足平滑离地蹬动
          const 距心Z = 腿.位置组 === 0 ? -0.34 * k : -0.02 * k;
          const 基X = this.平滑体X - sx * (腿.位置组 === 0 ? 0.42 : 0.48) * k;
          const 基Z = this.平滑体Z + 距心Z - 摆s * 0.16 * k;
          const 地高 = 获取局部地面高度(基X, 基Z, 环境);
          const 最低补 = 0.036 * k;
          推踝X = 基X;
          推踝Y = 地高 + 最低补 + 抬c * 0.14 * k;
          推踝Z = 基Z;
          脚仰弯曲 = 抬c * 0.24;

          if (fB > 0.001) {
            const 蹬相 = 相 + idx * 1.3;
            const 基脚地高 = 获取局部地面高度(kx, kz, 环境);
            const 飞推踝X = kx - sx * 0.08 * k;
            const 飞推踝Y = Math.max(基脚地高 + 0.08 * k, ky - 0.16 * k + Math.sin(蹬相) * 0.09 * k);
            const 飞推踝Z = kz - (腿.位置组 === 0 ? 0.20 : 0.12) * k + Math.cos(蹬相) * 0.08 * k;
            推踝X = (1 - fB) * 推踝X + fB * 飞推踝X;
            推踝Y = (1 - fB) * 推踝Y + fB * 飞推踝Y;
            推踝Z = (1 - fB) * 推踝Z + fB * 飞推踝Z;
            脚仰弯曲 = (1 - fB) * 脚仰弯曲 + fB * 0.28;
          }
        }

        脚踝X = (1 - sB) * 推踝X + sB * 站踝X;
        脚踝Y = (1 - sB) * 推踝Y + sB * 站踝Y;
        脚踝Z = (1 - sB) * 推踝Z + sB * 站踝Z;

        // 地面最低保护：任何地面腿脚踝不能插进地面以下
        const 脚地高 = 获取局部地面高度(脚踝X, 脚踝Z, 环境);
        if (脚踝Y < 脚地高 + 0.032 * k) 脚踝Y = 脚地高 + 0.032 * k;
      }

      // 转换到膝枢局部空间并定向缩放小腿
      _临时四元数.setFromRotationMatrix(_临时矩阵A);
      _临时逆四元数.copy(_临时四元数).invert();
      _临时向量2.set(脚踝X - kx, 脚踝Y - ky, 脚踝Z - kz).applyQuaternion(_临时逆四元数);
      const 节长 = Math.max(0.10 * k, _临时向量2.length());

      腿.掌垫.position.copy(_临时向量2);
      腿.小腿组.position.copy(_临时向量2).multiplyScalar(0.5);
      _临时向量3.copy(_临时向量2).normalize();
      腿.小腿组.quaternion.setFromUnitVectors(_负Y轴, _临时向量3);
      腿.小腿组.scale.set(1, Math.max(0.42, Math.min(1.85, 节长 / 腿.基准小腿长)), 1);

      _临时欧拉.set(脚仰弯曲, 脚掌朝向, 0, 'YXZ');
      _临时模型四元数.setFromEuler(_临时欧拉);
      腿.掌垫.quaternion.copy(_临时逆四元数).multiply(_临时模型四元数);

      // 更新前中足漂移触点贴地标志（倒车时前腿在球上拉球，不计为地面拖痕）
      if (idx < 4 && this.漂移触点组[idx + 1]) {
        const 倒车前爪离地 = 是倒车 && 腿.位置组 === 0;
        this.漂移触点组[idx + 1].贴地 = !是飞天 && !是否腾空 && fB < 0.35 && !是死亡 && !倒车前爪离地 && sB < 0.35 && 抬c <= 0.25;
      }
    }

    // 粪球底部触点贴地标志
    if (this.漂移触点组[0]) {
      this.漂移触点组[0].贴地 = !是飞天 && !是否腾空 && this.平滑球Y < 0.12 * k;
      this.漂移触点组[0].宽 = Math.max(0.32 * k, R * 0.95);
    }

    // 更新非导出特效：攻击月牙光弧、眩晕金星、撞击碎飞泥块
    this.更新攻击轨迹(
      是侧攻,
      攻向,
      攻轨迹进,
      0x92400e,
      0xfacc15,
      1.35 * k,
      0.56 * k,
      0.12
    );

    this.眩晕星环.visible = 是打晕;
    if (是打晕) {
      this.眩晕星环.rotation.y = t * 5.2;
      this.眩晕星环.position.y = (0.30 + Math.sin(t * 7.5) * 0.04) * k;
    }

    for (const 块 of this.泥块池) {
      if (块.存活 < 块.寿命) {
        块.存活 += dt;
        块.速度.y -= 14.5 * dt;
        块.位置.addScaledVector(块.速度, dt);
        if (块.位置.y < 0.04 * k) {
          块.位置.y = 0.04 * k;
          块.速度.y *= -0.32;
          块.速度.x *= 0.6;
          块.速度.z *= 0.6;
        }
        块.网格.position.copy(块.位置);
        块.网格.rotation.x += 块.角速.x * dt;
        块.网格.rotation.y += 块.角速.y * dt;
        const 淡 = Math.max(0.05, 1 - 块.存活 / 块.寿命);
        块.网格.scale.setScalar(淡);
        块.网格.visible = 块.存活 < 块.寿命;
      } else {
        块.网格.position.set(0, 0.12 * k, 0);
        块.网格.scale.setScalar(0.0001);
        块.网格.visible = true;
      }
    }

    void _父世界阵;
    void _暂四1;
    void _暂四2;
  }
}
