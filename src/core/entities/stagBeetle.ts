import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  动作类型,
  角色惯性器,
  获取局部地面高度,
  平滑阶跃,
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
  计算倒地曲线,
} from '../entityShared.ts';

function 平滑追随(当前: number, 目标: number, 速率: number, dt: number): number {
  return 当前 + (目标 - 当前) * (1 - Math.exp(-速率 * dt));
}

interface 甲壳纹理套装 {
  甲图: THREE.CanvasTexture;
  钳图: THREE.CanvasTexture;
  凹凸图: THREE.CanvasTexture;
  粗糙图: THREE.CanvasTexture;
  复眼图: THREE.CanvasTexture;
}

let 缓存甲壳纹理套装: 甲壳纹理套装 | null = null;

function 创建甲壳纹理套装(): 甲壳纹理套装 | null {
  if (缓存甲壳纹理套装) return 缓存甲壳纹理套装;
  if (typeof document === 'undefined') return null;
  const W = 512;

  // 1. 重甲金铜甲壳漫反射贴图（深琥珀金底 + 边缘铜化包浆 + 细密刻点与纵纹）
  const cMap = document.createElement('canvas');
  cMap.width = W;
  cMap.height = W;
  const ctx = cMap.getContext('2d');
  if (!ctx) return null;

  const g = ctx.createLinearGradient(0, 0, W, W);
  g.addColorStop(0, '#854d0e');
  g.addColorStop(0.28, '#b47808');
  g.addColorStop(0.54, '#d99b16');
  g.addColorStop(0.80, '#a16207');
  g.addColorStop(1, '#713f12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, W);

  // 纵向铠甲压筋与深铜槽线
  for (let x = 12; x < W; x += 24) {
    ctx.strokeStyle = x % 48 === 12 ? 'rgba(66, 32, 6, 0.44)' : 'rgba(253, 224, 71, 0.22)';
    ctx.lineWidth = x % 48 === 12 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, W);
    ctx.stroke();
  }

  // 甲壳刻点与细微磨痕
  for (let i = 0; i < 1400; i++) {
    const px = (i * 131 + 37) % W;
    const py = (i * 197 + 19) % W;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 20, 4, 0.30)' : i % 3 === 1 ? 'rgba(254, 243, 199, 0.16)' : 'rgba(92, 48, 10, 0.22)';
    ctx.fillRect(px, py, 2 + (i % 2), 2);
  }
  ctx.strokeStyle = 'rgba(48, 22, 4, 0.24)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    const sx = (i * 89) % (W - 32);
    const sy = (i * 149) % (W - 32);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 14 + (i % 16), sy + 5 - (i % 10));
    ctx.stroke();
  }

  // 2. 大锹钳专属厚甲几丁质纹理（纵顺丝理 + 边缘深熏角质感）
  const cJaw = document.createElement('canvas');
  cJaw.width = W;
  cJaw.height = W;
  const jCtx = cJaw.getContext('2d')!;
  const jg = jCtx.createLinearGradient(0, 0, W, W);
  jg.addColorStop(0, '#c2781a');
  jg.addColorStop(0.45, '#9a5210');
  jg.addColorStop(0.85, '#6b340a');
  jg.addColorStop(1, '#3b1b05');
  jCtx.fillStyle = jg;
  jCtx.fillRect(0, 0, W, W);

  for (let i = 0; i < 180; i++) {
    const y = (i * 29) % W;
    jCtx.strokeStyle = i % 2 === 0 ? 'rgba(34, 16, 4, 0.34)' : 'rgba(245, 180, 72, 0.14)';
    jCtx.lineWidth = 1.2 + (i % 3) * 0.7;
    jCtx.beginPath();
    jCtx.moveTo(0, y);
    jCtx.quadraticCurveTo(W * 0.5, y + ((i % 7) - 3) * 4, W, y + ((i % 5) - 2) * 3);
    jCtx.stroke();
  }
  for (let i = 0; i < 1600; i++) {
    const px = (i * 173 + 11) % W;
    const py = (i * 223 + 43) % W;
    jCtx.fillStyle = i % 4 === 0 ? 'rgba(28, 12, 2, 0.38)' : 'rgba(251, 191, 36, 0.12)';
    jCtx.beginPath();
    jCtx.arc(px, py, 1.0 + (i % 3) * 0.6, 0, Math.PI * 2);
    jCtx.fill();
  }

  // 3. 共享凹凸贴图（微刻点凹坑 + 纵沟，彻底消除平滑塑料感）
  const cBump = document.createElement('canvas');
  cBump.width = W;
  cBump.height = W;
  const bCtx = cBump.getContext('2d')!;
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, W, W);

  for (let x = 12; x < W; x += 24) {
    bCtx.strokeStyle = x % 48 === 12 ? '#454545' : '#b8b8b8';
    bCtx.lineWidth = x % 48 === 12 ? 3 : 2;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, W);
    bCtx.stroke();
  }
  for (let i = 0; i < 2400; i++) {
    const px = (i * 137 + 29) % W;
    const py = (i * 251 + 17) % W;
    const r = 1.2 + (i % 3) * 0.85;
    bCtx.fillStyle = i % 5 === 0 ? '#323232' : i % 5 === 1 ? '#585858' : '#adadad';
    bCtx.beginPath();
    bCtx.arc(px, py, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 4. 粗糙度贴图（亮棱低粗糙度、凹坑与纹路高粗糙度，破除玩具塑料均质反光）
  const cRough = document.createElement('canvas');
  cRough.width = W;
  cRough.height = W;
  const rCtx = cRough.getContext('2d')!;
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, W, W);
  for (let x = 12; x < W; x += 24) {
    rCtx.strokeStyle = x % 48 === 12 ? '#a8a8a8' : '#3a3a3a';
    rCtx.lineWidth = x % 48 === 12 ? 3.5 : 2;
    rCtx.beginPath();
    rCtx.moveTo(x, 0);
    rCtx.lineTo(x, W);
    rCtx.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    const px = (i * 163 + 23) % W;
    const py = (i * 239 + 31) % W;
    rCtx.fillStyle = i % 3 === 0 ? '#b6b6b6' : '#767676';
    rCtx.beginPath();
    rCtx.arc(px, py, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 5. 昆虫六角小眼晶格复眼纹理
  const cEye = document.createElement('canvas');
  cEye.width = 128;
  cEye.height = 128;
  const eCtx = cEye.getContext('2d')!;
  const eg = eCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
  eg.addColorStop(0, '#ea580c');
  eg.addColorStop(0.55, '#9a3412');
  eg.addColorStop(1, '#2a0e05');
  eCtx.fillStyle = eg;
  eCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 7) {
    const shift = ((y / 7) | 0) % 2 ? 4 : 0;
    for (let x = 0; x < 128; x += 8) {
      eCtx.fillStyle = 'rgba(255, 215, 130, 0.24)';
      eCtx.beginPath();
      eCtx.arc(x + shift, y, 2.2, 0, Math.PI * 2);
      eCtx.fill();
      eCtx.strokeStyle = 'rgba(20, 6, 2, 0.65)';
      eCtx.lineWidth = 0.9;
      eCtx.stroke();
    }
  }

  const 设贴图 = (canvas: HTMLCanvasElement, 彩色: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = 彩色 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  };

  缓存甲壳纹理套装 = {
    甲图: 设贴图(cMap, true),
    钳图: 设贴图(cJaw, true),
    凹凸图: 设贴图(cBump, false),
    粗糙图: 设贴图(cRough, false),
    复眼图: 设贴图(cEye, true),
  };
  return 缓存甲壳纹理套装;
}

function 创建膜翅脉纹纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 256);
  // 半透明暖琥珀渐变翅膜（u=0翅根 -> u=1翅尖, v=0前缘 -> v=1后缘）
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(217, 119, 6, 0.88)');
  g.addColorStop(0.45, 'rgba(250, 204, 21, 0.66)');
  g.addColorStop(1, 'rgba(254, 240, 138, 0.48)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // 高对比深铜色主翅脉骨架（无论亮暗背景都能一眼看清透明翅膀轮廓）
  ctx.strokeStyle = 'rgba(46, 22, 5, 0.94)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.quadraticCurveTo(130, 12, 252, 34);
  ctx.stroke();

  ctx.lineWidth = 3.2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(4, 18 + i * 24);
    ctx.quadraticCurveTo(118, 28 + i * 32, 246, 52 + i * 36);
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  for (let i = 1; i <= 8; i++) {
    const x = i * 28;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x - 16, 246);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// 健美锻炼痕迹甲虫腿段几何：双头肌腹裂沟 + 起伏筋脉条纹 + 关节腱束收腰，肌肉线条极其分明
function 创建肌肉甲腿几何(
  长: number,
  上粗: number,
  肚粗: number,
  下粗: number,
  扁宽比 = 1.38,
  腹峰位 = 0.40,
  有筋脉 = true
): THREE.BufferGeometry {
  const 柱 = new THREE.CylinderGeometry(1, 1, 长, 24, 18);
  const pos = 柱.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i);
    const py = pos.getY(i); // +长/2 上端, -长/2 下端
    const oz = pos.getZ(i);
    const u = Math.max(0, Math.min(1, 0.5 - py / 长)); // 0=上关节, 1=下关节
    const ang = Math.atan2(oz, ox);

    // 高肌峰偏向腹峰位，并在上下关节前微收出肌腱束腰
    const 偏u = Math.pow(u, Math.log(0.5) / Math.log(Math.max(0.18, Math.min(0.82, 腹峰位))));
    const 肌腹 = Math.sin(偏u * Math.PI);
    const 腱束收腰 =
      1 -
      0.16 * Math.exp(-Math.pow((u - 0.10) / 0.08, 2)) -
      0.22 * Math.exp(-Math.pow((u - 0.86) / 0.09, 2));

    // 双头肌/腓肠肌中央分离沟 + 前后外侧不对称高肌峰
    const 前峰增 = (0.24 * Math.max(0, Math.sin(ang)) + 0.16 * Math.abs(Math.cos(ang))) * 肌腹;
    const 双头沟 = Math.exp(-Math.pow(Math.cos(ang) / 0.24, 2)) * 0.28 * 肌腹;

    // 锻炼青筋/斜向拉丝肌束隆起
    let 筋脉 = 0;
    if (有筋脉 && 肌腹 > 0.12) {
      const 主筋A = Math.exp(-Math.pow(Math.sin(ang * 2 + u * 2.6), 2) / 0.09);
      const 拉丝 = Math.max(0, Math.sin((u * 9.0 + Math.cos(ang) * 0.6) * Math.PI)) * 0.25;
      筋脉 = (主筋A * 0.14 + 拉丝 * 0.10) * 肚粗 * 肌腹;
    }

    const 基础径 = (上粗 + (下粗 - 上粗) * u) * 腱束收腰;
    const 肌鼓径 = 肚粗 * 肌腹 * (1 + 前峰增 - 双头沟);
    const 半径 = Math.max(下粗 * 0.55, 基础径 + 肌鼓径 + 筋脉);

    pos.setX(i, ox * 半径 * 扁宽比);
    pos.setZ(i, oz * 半径);
  }
  柱.computeVertexNormals();
  return 柱;
}

// 巨型分叶胸大肌几何：内侧胸沟陡峭深邃、下胸缘厚实兜起、斜向拉丝肌束明显
function 创建胸大肌几何(k: number, sx: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.285 * k, 26, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (0.285 * k);
    const ny = y / (0.285 * k);
    const nz = z / (0.285 * k);

    x *= 1.06;
    y *= 0.88;
    z *= 1.16;

    // 内侧（朝向正中胸沟一侧）削挺出饱满厚壁，形成深邃胸肌中缝
    const 内侧比 = -sx * nx;
    if (内侧比 > 0.15) {
      x -= sx * Math.pow(内侧比 - 0.15, 1.3) * 0.075 * k;
    }

    // 底部与前下部兜出厚实下胸肌托感，上缘向锁骨外肩拉升
    if (ny < 0) {
      y *= 1.08 + 0.18 * Math.exp(-Math.pow((nz - 0.15) / 0.55, 2));
    }
    if (nz < -0.15 && ny < 0.2) {
      z += 0.038 * k * Math.exp(-Math.pow((nz + 0.35) / 0.35, 2));
    }

    // 胸大肌斜向拉丝锻炼肌纹（从正中胸骨斜向外侧肩峰放射）
    const 纹相 = (nz * 1.45 - sx * nx * 0.75) * Math.PI * 3.4;
    const 肌丝沟 = Math.sin(纹相) * 0.011 * k * Math.max(0, -ny * 0.8 + 0.55);
    y -= 肌丝沟;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 前中后三束分离三角肌肩铠几何
function 创建三角肌肩铠几何(k: number, sx: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.275 * k, 24, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (0.275 * k);
    const ny = y / (0.275 * k);
    const nz = z / (0.275 * k);

    x *= 1.16;
    y *= 0.84;
    z *= 1.28;

    // 前束/中束/后束三角肌分界浅槽
    const 束沟 = Math.cos(nz * Math.PI * 2.4) * 0.015 * k * Math.max(0, sx * nx + 0.35);
    x += sx * 束沟;
    if (ny < 0) {
      y *= 1.06;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 阔肩强壮前胸盾甲几何（有中央背脊棱与加宽棱角护肩，彻底摆脱圆球玩具感）
function 创建重甲前胸几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.50 * k, 28, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (0.50 * k);
    const ny = y / (0.50 * k);
    const nz = z / (0.50 * k);

    // 阔肩加宽、背脊拱起、下腹微平贴胸甲
    x *= 1.34 + 0.14 * Math.exp(-Math.pow((nz - 0.15) / 0.45, 2));
    z *= 0.92;
    if (ny >= 0) {
      y *= 0.72;
      // 中央背脊凸棱与两侧肩甲棱块
      const 中脊 = Math.exp(-Math.pow(nx / 0.24, 2)) * 0.08 * k;
      const 侧棱 = Math.exp(-Math.pow((Math.abs(nx) - 0.68) / 0.24, 2)) * 0.07 * k;
      y += 中脊 + 侧棱;
    } else {
      y *= 0.48;
    }
    // 两侧后缘向后收成锋利盾角
    if (Math.abs(nx) > 0.55 && nz < 0) {
      z -= Math.abs(nx) * 0.08 * k;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 完整厚甲鞘翅几何：覆盖整个中后胸与尾部，带三维厚度壁与三条硬甲纵棱（左右对称闭合无缝）
function 创建厚甲鞘翅几何(k: number, sx: number): THREE.BufferGeometry {
  const 纵段 = 20;
  const 横段 = 12;
  const 厚 = 0.044 * k;
  const 枢X = sx * 0.14 * k;
  const 枢Y = 0.28 * k;
  const 枢Z = 0.04 * k;

  const 采样表面 = (u: number, v: number, 内偏: number): [number, number, number] => {
    const zAb = 0.05 * k - u * 1.22 * k; // +0.05*k(小盾片处) -> -1.17*k(包严尾部)
    const 尾收 = Math.pow(Math.max(0.008, 1 - Math.pow(u, 2.7)), 0.44);
    const 半宽 = (0.48 + 0.13 * Math.sin(Math.pow(u, 0.65) * Math.PI)) * k * 尾收;
    const 中缝隙 = 0.006 * k;

    // v=0 在正中背脊缝，v=1 包到腹侧裙边
    const sinV = Math.sin(v * Math.PI * 0.5);
    const cosV = Math.cos(v * Math.PI * 0.5);
    const 纵棱 =
      内偏 === 0
        ? (Math.exp(-Math.pow((v - 0.26) / 0.06, 2)) +
            Math.exp(-Math.pow((v - 0.52) / 0.06, 2)) +
            Math.exp(-Math.pow((v - 0.78) / 0.06, 2))) *
          0.022 *
          k *
          Math.sin(u * Math.PI)
        : 0;

    const 顶高 = (0.31 + 0.09 * Math.sin(u * Math.PI) - Math.pow(u, 2.15) * 0.34) * k;
    const 侧底 = (-0.11 + Math.pow(u, 2.0) * 0.07) * k;
    const yBase = 侧底 + (顶高 - 侧底) * Math.pow(cosV, 0.78) + 纵棱;

    const xAb = sx * (中缝隙 + sinV * 半宽);
    // 沿外凸方向缩进生成厚重内壁
    const nx = sx * sinV * 0.85;
    const ny = cosV * 0.92;
    const xFinal = xAb - nx * 内偏;
    const yFinal = yBase - ny * 内偏;
    const zFinal = zAb - (u > 0.85 ? -0.3 * 内偏 : u < 0.08 ? 0.3 * 内偏 : 0);

    return [xFinal - 枢X, yFinal - 枢Y, zFinal - 枢Z];
  };

  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];
  const 步 = 横段 + 1;
  const 单面点数 = (纵段 + 1) * 步;

  // 0: 外表面
  for (let i = 0; i <= 纵段; i++) {
    const u = i / 纵段;
    for (let j = 0; j <= 横段; j++) {
      const v = j / 横段;
      const [px, py, pz] = 采样表面(u, v, 0);
      位置.push(px, py, pz);
      uv坐标.push(v, u * 1.4);
    }
  }
  // 1: 内表面
  for (let i = 0; i <= 纵段; i++) {
    const u = i / 纵段;
    for (let j = 0; j <= 横段; j++) {
      const v = j / 横段;
      const [px, py, pz] = 采样表面(u, v, 厚);
      位置.push(px, py, pz);
      uv坐标.push(v, u * 1.4);
    }
  }

  const 写四角 = (a: number, b: number, c: number, d: number, 翻面: boolean) => {
    if (翻面) 索引.push(a, c, b, c, d, b);
    else 索引.push(a, b, c, c, b, d);
  };

  // 外壳面片与内壳面片（按左右手定则保证法线朝外）
  const 翻外 = sx < 0;
  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 横段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      写四角(a, b, c, d, 翻外);
      写四角(单面点数 + a, 单面点数 + b, 单面点数 + c, 单面点数 + d, !翻外);
    }
  }

  // 四周厚甲封边（中缝、外缘、前肩、后尾）
  for (let i = 0; i < 纵段; i++) {
    // 中缝 v=0
    写四角(i * 步, 单面点数 + i * 步, (i + 1) * 步, 单面点数 + (i + 1) * 步, !翻外);
    // 外侧边 v=横段
    const r0 = i * 步 + 横段;
    const r1 = (i + 1) * 步 + 横段;
    写四角(r0, 单面点数 + r0, r1, 单面点数 + r1, 翻外);
  }
  for (let j = 0; j < 横段; j++) {
    // 前沿 u=0
    写四角(j, 单面点数 + j, j + 1, 单面点数 + j + 1, 翻外);
    // 尾沿 u=纵段
    const t0 = 纵段 * 步 + j;
    const t1 = t0 + 1;
    写四角(t0, 单面点数 + t0, t1, 单面点数 + t1, !翻外);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 标准化UV的大跨度昆虫扇形透明膜翅几何（左右对称，前缘略弓后缘向后展开，绝不插进胸甲）
function 创建脉纹膜翅几何(k: number, sx: number): THREE.BufferGeometry {
  const 展段 = 16;
  const 弦段 = 8;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  for (let i = 0; i <= 展段; i++) {
    const u = i / 展段; // 0=翅根 -> 1=翅尖
    const 翼展 = Math.pow(u, 0.92) * 1.48 * k;
    // 前缘轻微向后扫，弧度饱满
    const 前Z = (0.04 - Math.pow(u, 1.35) * 0.28) * k;
    // 翅宽包络：中段宽大扇形，根尖自然收束
    const 弦宽 = (0.14 + 0.56 * Math.sin(Math.pow(u, 0.62) * Math.PI)) * k * (1 - 0.35 * Math.pow(u, 3));
    const 后Z = 前Z - 弦宽;
    const 弧拱 = Math.sin(u * Math.PI) * 0.06 * k;

    for (let j = 0; j <= 弦段; j++) {
      const v = j / 弦段; // 0=前缘 -> 1=后缘
      const z = 前Z + (后Z - 前Z) * v;
      const y = 弧拱 * (1 - v * 0.5) - v * 0.03 * k;
      位置.push(sx * 翼展, y, z);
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

// 弯镰利爪倒钩几何：从足端往前拱起再急弯向下向后收出倒钩尖
function 创建弯钩利爪几何(k: number, 腿粗倍: number): THREE.BufferGeometry {
  const s = k * 腿粗倍;
  const 爪形 = new THREE.Shape();
  爪形.moveTo(0, 0.016 * s);
  爪形.quadraticCurveTo(0.055 * s, 0.032 * s, 0.092 * s, 0.002 * s);
  爪形.quadraticCurveTo(0.114 * s, -0.022 * s, 0.086 * s, -0.052 * s); // 尖端下弯并向后勾出倒钩
  爪形.quadraticCurveTo(0.084 * s, -0.024 * s, 0.068 * s, -0.014 * s);
  爪形.quadraticCurveTo(0.042 * s, -0.004 * s, 0, -0.012 * s);
  爪形.closePath();

  const geo = new THREE.ExtrudeGeometry(爪形, {
    depth: 0.018 * s,
    bevelEnabled: true,
    bevelThickness: 0.005 * s,
    bevelSize: 0.004 * s,
    bevelSegments: 2,
  });
  // 让挤出厚度居中于 X=0，使 +X_shape 对应 +Z 前伸、+Y_shape 对应 +Y 上下弯曲
  geo.translate(0, 0, -0.009 * s);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// 雕琢三维有机大锹钳几何：纵弯上翘弧线 + 菱脊背棱血槽 + 锐利内刃锯齿 + 根浅端深渐色顶点色（彻底摆脱塑料饼干坯感）
function 创建雕琢大锹钳几何(k: number, sx: number, 钳倍: number): THREE.BufferGeometry {
  const 纵段 = 34;
  const 环段 = 14;
  const 脊线 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx * 0.00, 0.00, 0.00),
    new THREE.Vector3(sx * 0.13 * k, -0.018 * k, 0.20 * k * 钳倍),
    new THREE.Vector3(sx * 0.22 * k, -0.010 * k, 0.44 * k * 钳倍),
    new THREE.Vector3(sx * 0.20 * k, 0.028 * k, 0.68 * k * 钳倍),
    new THREE.Vector3(sx * 0.08 * k, 0.085 * k, 0.87 * k * 钳倍),
    new THREE.Vector3(-sx * 0.045 * k, 0.125 * k, 0.96 * k * 钳倍),
  ]);

  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 颜色: number[] = [];
  const 索引: number[] = [];
  const 世界Y = new THREE.Vector3(0, 1, 0);
  const 切 = new THREE.Vector3();
  const 横轴 = new THREE.Vector3();
  const 竖轴 = new THREE.Vector3();
  const 脊点 = new THREE.Vector3();

  for (let i = 0; i <= 纵段; i++) {
    const u = i / 纵段;
    脊线.getPointAt(u, 脊点);
    脊线.getTangentAt(u, 切).normalize();

    横轴.crossVectors(世界Y, 切).normalize(); // +X 大致朝左(+1)
    if (横轴.lengthSq() < 0.001) 横轴.set(1, 0, 0);
    竖轴.crossVectors(切, 横轴).normalize();

    // 粗壮三角甲根 -> 饱满中段刀身 -> 尖锐收束钩尖
    const 根厚 = 1 + 0.48 * Math.exp(-Math.pow(u / 0.14, 2));
    const 尾收 = Math.pow(Math.max(0.002, 1 - Math.pow(u, 2.35)), 0.56);
    const 外半宽 = 0.072 * k * 根厚 * 尾收;
    const 内刃半宽 = 0.084 * k * 根厚 * 尾收;
    const 半高 = 0.056 * k * (1 + 0.36 * Math.exp(-Math.pow(u / 0.16, 2))) * Math.pow(Math.max(0.003, 1 - Math.pow(u, 2.1)), 0.52);

    // 沿内刃自带微锯齿起伏脊，衔接粗大内獠牙更自然
    const 微齿波 = u > 0.16 && u < 0.86 ? Math.max(0, Math.sin((u - 0.16) * Math.PI * 10)) * 0.014 * k * (1 - u * 0.4) : 0;

    for (let j = 0; j <= 环段; j++) {
      const th = (j / 环段) * Math.PI * 2;
      const c = Math.cos(th); // +1=朝左, -1=朝右
      const s = Math.sin(th); // +1=朝上, -1=朝下

      const 朝外 = c * sx >= 0; // true = 外侧厚甲脊, false = 内侧锋刃
      const 侧向 = 朝外 ? c * 外半宽 : c * (内刃半宽 + 微齿波);
      let 竖向 = s * 半高;

      // 外背侧削出凹弧血槽与棱线，内刃压扁成锐利楔形刃口
      if (朝外 && s > 0.25) {
        const 槽 = Math.exp(-Math.pow((Math.abs(c) - 0.45) / 0.25, 2));
        竖向 -= 槽 * 0.014 * k * (1 - u * 0.6);
      }
      if (!朝外) {
        const 刃锐 = Math.pow(Math.max(0.18, 1 - Math.abs(c) * 0.72), 1.35);
        竖向 *= 刃锐;
      }

      const px = 脊点.x + 横轴.x * 侧向 + 竖轴.x * 竖向;
      const py = 脊点.y + 横轴.y * 侧向 + 竖轴.y * 竖向;
      const pz = 脊点.z + 横轴.z * 侧向 + 竖轴.z * 竖向;
      位置.push(px, py, pz);
      uv坐标.push(j / 环段, u * 2.2);

      // 顶点染色：外背脊为温润古铜琥珀，根基与内刃、钳尖自然熏黑成暗黑甲壳角质
      const 尖暗 = smoothRange(0.52, 0.96, u);
      const 根暗 = 1 - smoothRange(0.0, 0.15, u);
      const 刃暗 = 朝外 ? 0 : Math.min(1, Math.abs(c) * 0.92);
      const 暗度 = Math.min(0.86, Math.max(尖暗 * 0.78, 根暗 * 0.45, 刃暗 * 0.72));
      const r = 1.0 - 0.72 * 暗度;
      const g = 0.84 - 0.66 * 暗度;
      const b = 0.62 - 0.52 * 暗度;
      颜色.push(r, g, b);
    }
  }

  const 步 = 环段 + 1;
  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(颜色, 3));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function smoothRange(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(0.0001, e1 - e0)));
  return t * t * (3 - 2 * t);
}

// 弯刀状有机内獠牙几何（根部粗壮嵌合、中段扁平带刃棱、尖端略往前弯勾，彻底取代生硬几何圆锥）
function 创建弯牙内齿几何(k: number, sx: number, 齿长: number, 粗倍: number): THREE.BufferGeometry {
  const 纵段 = 12;
  const 环段 = 10;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  for (let i = 0; i <= 纵段; i++) {
    const u = i / 纵段; // 0=牙根嵌合 -> 1=尖端
    const 横移 = -sx * u * 齿长;
    const 前弯 = Math.pow(u, 1.55) * 齿长 * 0.34;
    const 上翘 = Math.pow(u, 1.4) * 齿长 * 0.16;

    const 根扩 = 1 + 0.55 * Math.exp(-Math.pow(u / 0.20, 2));
    const 尖收 = Math.pow(Math.max(0.002, 1 - u), 0.72);
    const 宽Z = 0.036 * k * 粗倍 * 根扩 * 尖收;
    const 厚Y = 0.024 * k * 粗倍 * 根扩 * 尖收;

    for (let j = 0; j <= 环段; j++) {
      const th = (j / 环段) * Math.PI * 2;
      const cz = Math.cos(th);
      const sy = Math.sin(th);
      // 牙截面呈略微扁平的刀锋棱形
      const pz = 前弯 + cz * 宽Z;
      const py = 上翘 + sy * 厚Y * (1 - Math.abs(cz) * 0.25);
      const px = 横移;
      位置.push(px, py, pz);
      uv坐标.push(j / 环段, u);
    }
  }

  const 步 = 环段 + 1;
  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * 步 + j;
      const b = a + 步;
      const c = a + 1;
      const d = b + 1;
      if (sx > 0) 索引.push(a, c, b, c, d, b);
      else 索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 贴合颅壳的弧形倒角眉棱甲（取代塑料长方盒块）
function 创建额眉护甲几何(k: number): THREE.BufferGeometry {
  const 眉型 = new THREE.Shape();
  眉型.moveTo(-0.40 * k, 0.03 * k);
  眉型.quadraticCurveTo(-0.22 * k, 0.08 * k, 0, 0.095 * k);
  眉型.quadraticCurveTo(0.22 * k, 0.08 * k, 0.40 * k, 0.03 * k);
  眉型.lineTo(0.37 * k, -0.045 * k);
  眉型.quadraticCurveTo(0.18 * k, 0.005 * k, 0, -0.02 * k);
  眉型.quadraticCurveTo(-0.18 * k, 0.005 * k, -0.37 * k, -0.045 * k);
  眉型.closePath();

  const geo = new THREE.ExtrudeGeometry(眉型, {
    depth: 0.08 * k,
    bevelEnabled: true,
    bevelThickness: 0.022 * k,
    bevelSize: 0.018 * k,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.04 * k);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // 随额头宽度向后弯弧包覆眼眶
    pos.setZ(i, z - Math.pow(x / (0.40 * k), 2) * 0.11 * k);
  }
  geo.computeVertexNormals();
  return geo;
}

interface 虫腿组件 {
  键: string;
  挂在胸: boolean;
  是左: boolean;
  位置组: 0 | 1 | 2; // 0=前腿 1=中腿 2=后腿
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

interface 甲虫残影槽 {
  组: THREE.Group;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  存活时间: number;
  寿命: number;
}

const _虫临时位 = new THREE.Vector3();
const _虫临时旋 = new THREE.Quaternion();
const _虫临时后 = new THREE.Vector3();
const _大腿朝向四元 = new THREE.Quaternion();
const _父世界四元 = new THREE.Quaternion();
const _爬行四元 = new THREE.Quaternion();
const _直立四元 = new THREE.Quaternion();

export class 巨锹神模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 根体枢!: THREE.Group;
  private 体枢!: THREE.Group;
  private 腹甲枢!: THREE.Group;
  private 前胸枢!: THREE.Group;
  private 胸肌组!: THREE.Group;
  private 虫头枢!: THREE.Group;

  private 左大颚枢!: THREE.Group;
  private 右大颚枢!: THREE.Group;
  private 左触角枢!: THREE.Group;
  private 右触角枢!: THREE.Group;

  private 左鞘翅枢!: THREE.Group;
  private 右鞘翅枢!: THREE.Group;
  private 左膜翅枢!: THREE.Group;
  private 右膜翅枢!: THREE.Group;
  private 左膜翅片!: THREE.Mesh;
  private 右膜翅片!: THREE.Mesh;
  private 左翅前梗!: THREE.Mesh;
  private 右翅前梗!: THREE.Mesh;

  private 节肢群: 虫腿组件[] = [];

  private 眩晕星环!: THREE.Group;
  private 残影队列: 甲虫残影槽[] = [];
  private 残影计时 = 0;

  private 惯性 = new 角色惯性器();
  private 爬行相位 = 0;
  private 奔跑相位 = 0;
  private 直立进度 = 0;
  private 飞行进度 = 0;
  private 展翅混度 = 0;

  // 全通道动作平滑态（切动作丝滑无跳变；首帧直接对齐，保证导出动画第0帧干净到位）
  private 状态已首帧 = false;
  private 平滑体高 = 0.56;
  private 平滑体X = 0;
  private 平滑体Z = -0.08;
  private 平滑仰X = 0.02;
  private 平滑偏Y = 0;
  private 平滑歪Z = 0;
  private 平滑腹俯X = -0.04;
  private 平滑胸昂X = -0.02;
  private 平滑胸偏Y = 0;
  private 平滑胸歪Z = 0;
  private 平滑头昂X = -0.04;
  private 平滑头偏Y = 0;
  private 平滑头歪Z = 0;
  private 平滑钳开 = 0.24;
  private 平滑钳偏 = 0;

  constructor() {
    super(
      'stagbeetle',
      '巨锹神',
      '浑身金黄重甲带着一对锯齿大钳子的壮实锹甲虫，平时六条腿贴地爬，小加速立起来两只脚狂奔，大加速掀开硬壳展开翅膀贴地飞'
    );
    this.参数 = {
      体格大小: 1.0,
      大钳长度: 1.0,
      甲壳光泽: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '虫有多大', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
      { 键: '大钳长度', 名称: '钳有多长', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '甲壳光泽', 名称: '壳有多亮', 类型: '数字', 最小值: 0.5, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 钳倍 = Number(this.参数.大钳长度) || 1.0;
    const 亮倍 = Number(this.参数.甲壳光泽) || 1.0;

    this.状态已首帧 = false;
    this.节肢群 = [];

    const 纹理集 = 创建甲壳纹理套装();
    const 膜翅纹 = 创建膜翅脉纹纹理();
    const 凹凸图 = 纹理集?.凹凸图;
    const 粗糙图 = 纹理集?.粗糙图;

    const 黄硬甲材 = new THREE.MeshPhysicalMaterial({
      color: 纹理集 ? 0xffffff : 0xca8a04,
      ...(纹理集 ? { map: 纹理集.甲图, bumpMap: 凹凸图, bumpScale: 0.022 * k, roughnessMap: 粗糙图 } : {}),
      roughness: Math.max(0.22, 0.42 / 亮倍),
      metalness: 0.46,
      clearcoat: 0.56,
      clearcoatRoughness: 0.24,
      iridescence: 0.36,
      iridescenceIOR: 1.38,
    });
    const 亮金甲材 = new THREE.MeshPhysicalMaterial({
      color: 0xd99b18,
      ...(凹凸图 ? { bumpMap: 凹凸图, bumpScale: 0.016 * k, roughnessMap: 粗糙图 } : {}),
      roughness: Math.max(0.22, 0.38 / 亮倍),
      metalness: 0.54,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
      iridescence: 0.28,
      iridescenceIOR: 1.35,
    });
    const 深铜甲材 = new THREE.MeshStandardMaterial({
      color: 0x22150a,
      ...(凹凸图 ? { bumpMap: 凹凸图, bumpScale: 0.020 * k, roughnessMap: 粗糙图 } : {}),
      roughness: 0.48,
      metalness: 0.52,
    });
    const 铜金边材 = new THREE.MeshStandardMaterial({
      color: 0xa1580a,
      ...(凹凸图 ? { bumpMap: 凹凸图, bumpScale: 0.014 * k, roughnessMap: 粗糙图 } : {}),
      roughness: 0.36,
      metalness: 0.68,
    });
    const 巨钳主材 = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      ...(纹理集 ? { map: 纹理集.钳图, bumpMap: 凹凸图, bumpScale: 0.026 * k, roughnessMap: 粗糙图 } : {}),
      roughness: 0.44,
      metalness: 0.42,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
      iridescence: 0.26,
      iridescenceIOR: 1.36,
    });
    const 巨钳刃材 = new THREE.MeshPhysicalMaterial({
      color: 0x1c1108,
      ...(凹凸图 ? { bumpMap: 凹凸图, bumpScale: 0.018 * k, roughnessMap: 粗糙图 } : {}),
      roughness: 0.38,
      metalness: 0.48,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
    });
    const 复眼材 = new THREE.MeshPhysicalMaterial({
      color: 纹理集 ? 0xffffff : 0xd9480f,
      ...(纹理集 ? { map: 纹理集.复眼图 } : {}),
      emissive: 0xc2410c,
      emissiveIntensity: 0.38,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    const 白光材 = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const 爪尖材 = new THREE.MeshStandardMaterial({
      color: 0x1c1208,
      ...(凹凸图 ? { bumpMap: 凹凸图, bumpScale: 0.014 * k } : {}),
      roughness: 0.36,
      metalness: 0.60,
    });
    const 膜翅材 = new THREE.MeshPhysicalMaterial({
      color: 膜翅纹 ? 0xffffff : 0xfacc15,
      ...(膜翅纹 ? { map: 膜翅纹 } : {}),
      emissive: 0x92400e,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.88,
      roughness: 0.18,
      metalness: 0.10,
      clearcoat: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '巨锹神总枢';
    this.模型组.add(this.总枢);

    this.根体枢 = new THREE.Group();
    this.根体枢.name = '巨锹神根体枢';
    this.总枢.add(this.根体枢);

    // 体枢设在后胸重心处，所有贴地算法都在模型局部坐标系完成
    this.体枢 = new THREE.Group();
    this.体枢.name = '巨锹神体枢';
    this.体枢.position.set(0, 0.56 * k, -0.08 * k);
    this.根体枢.add(this.体枢);

    // ====================================================
    // 一、浑厚重甲腹部与壮实中胸基盘
    // ====================================================
    this.腹甲枢 = new THREE.Group();
    this.腹甲枢.name = '腹甲枢';
    this.腹甲枢.position.set(0, 0.02 * k, -0.06 * k);
    this.体枢.add(this.腹甲枢);

    // 厚重分节暗铜腹壳（闭合时完全藏在巨大黄甲鞘翅下，大加速展翅起飞时显露分段腹甲！）
    const 腹底甲 = new THREE.Mesh(new THREE.SphereGeometry(0.42 * k, 22, 16), 深铜甲材);
    腹底甲.scale.set(1.06, 0.50, 1.38);
    腹底甲.position.set(0, -0.05 * k, -0.46 * k);
    腹底甲.castShadow = true;
    this.腹甲枢.add(腹底甲);

    const 腹底黄板 = new THREE.Mesh(new THREE.SphereGeometry(0.33 * k, 18, 14), 深铜甲材);
    腹底黄板.scale.set(0.96, 0.30, 1.30);
    腹底黄板.position.set(0, -0.12 * k, -0.44 * k);
    this.腹甲枢.add(腹底黄板);

    // 立体六块雕刻金甲腹直肌（直立狂奔/翻身时腹肌块块分明）
    for (let row = 0; row < 3; row++) {
      const rz = (-0.12 - row * 0.19) * k;
      const ry = (-0.165 - Math.sin((row / 2) * Math.PI) * 0.028) * k;
      const 宽缩放 = 1.0 - row * 0.10;
      for (const sx of [-1, 1]) {
        const 腹肌块 = new THREE.Mesh(new THREE.SphereGeometry(0.115 * k, 14, 10), 亮金甲材);
        腹肌块.scale.set(1.08 * 宽缩放, 0.56, 0.86);
        腹肌块.position.set(sx * 0.112 * k * 宽缩放, ry, rz);
        腹肌块.rotation.y = sx * 0.08;
        腹肌块.castShadow = true;
        this.腹甲枢.add(腹肌块);
      }
    }

    for (let i = 0; i < 4; i++) {
      const 腹环 = new THREE.Mesh(new THREE.TorusGeometry((0.35 - i * 0.036) * k, 0.034 * k, 10, 22), 铜金边材);
      腹环.rotation.x = Math.PI / 2;
      腹环.scale.set(1.05, 0.85, 0.56);
      腹环.position.set(0, 0.0 * k, (-0.16 - i * 0.16) * k);
      this.腹甲枢.add(腹环);
    }

    // 中胸重甲底座（严丝合缝连接前胸与后腹）
    const 中胸甲 = new THREE.Mesh(new THREE.SphereGeometry(0.42 * k, 22, 16), 黄硬甲材);
    中胸甲.scale.set(1.20, 0.68, 0.82);
    中胸甲.position.set(0, 0.02 * k, 0.06 * k);
    中胸甲.castShadow = true;
    this.体枢.add(中胸甲);

    // 中央三角小盾片（正好卡在左右大鞘翅前方交界处）
    const 小盾片 = new THREE.Mesh(new THREE.ConeGeometry(0.14 * k, 0.24 * k, 5), 深铜甲材);
    小盾片.rotation.x = -Math.PI / 2;
    小盾片.scale.set(1.18, 1.0, 0.42);
    小盾片.position.set(0, 0.30 * k, 0.0 * k);
    this.体枢.add(小盾片);

    // ====================================================
    // 二、大块完整黄甲重型鞘翅 + 强壮脉纹内膜翅
    // ====================================================
    const 造单侧翅 = (sx: number, 前缀: string) => {
      const 鞘枢 = new THREE.Group();
      鞘枢.name = `${前缀}鞘翅枢`;
      鞘枢.rotation.order = 'YXZ';
      鞘枢.position.set(sx * 0.14 * k, 0.28 * k, 0.04 * k);
      this.腹甲枢.add(鞘枢);

      // 厚实完整大黄甲鞘翅（从肩部一直完整罩到尾部）
      const 翅壳几 = 创建厚甲鞘翅几何(k, sx);
      const 翅壳 = new THREE.Mesh(翅壳几, 黄硬甲材);
      翅壳.castShadow = true;
      鞘枢.add(翅壳);

      // 鞘翅肩角铜边重铠包角
      const 翅肩重铠 = new THREE.Mesh(new THREE.SphereGeometry(0.16 * k, 12, 10), 铜金边材);
      翅肩重铠.scale.set(1.05, 0.62, 1.35);
      翅肩重铠.position.set(sx * 0.28 * k, -0.06 * k, -0.06 * k);
      鞘枢.add(翅肩重铠);

      // 内层大跨度金色脉纹透明膜翅（折叠藏在鞘翅下面，鞘翅一掀开立刻往两侧亮出）
      const 膜枢 = new THREE.Group();
      膜枢.name = `${前缀}膜翅枢`;
      膜枢.rotation.order = 'YXZ';
      膜枢.position.set(sx * 0.16 * k, 0.22 * k, 0.0 * k);
      this.腹甲枢.add(膜枢);

      const 膜翅几 = 创建脉纹膜翅几何(k, sx);
      const 膜翅片 = new THREE.Mesh(膜翅几, 膜翅材);
      膜翅片.name = `${前缀}膜翅片`;
      膜枢.add(膜翅片);

      // 翅前缘硬质细脉梗（贴合扇形前缘，让透明翅膀在任何亮暗背景下都有利落轮廓）
      const 前缘梗 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * k, 1.32 * k, 4, 8), 深铜甲材);
      前缘梗.rotation.z = sx * (Math.PI / 2);
      前缘梗.rotation.y = sx * 0.18;
      前缘梗.position.set(sx * 0.70 * k, 0.04 * k, -0.06 * k);
      膜枢.add(前缘梗);

      return { 鞘枢, 膜枢, 膜翅片, 前缘梗 };
    };

    const 左翅对 = 造单侧翅(1, '左');
    const 右翅对 = 造单侧翅(-1, '右');
    this.左鞘翅枢 = 左翅对.鞘枢;
    this.左膜翅枢 = 左翅对.膜枢;
    this.左膜翅片 = 左翅对.膜翅片;
    this.左翅前梗 = 左翅对.前缘梗;
    this.右鞘翅枢 = 右翅对.鞘枢;
    this.右膜翅枢 = 右翅对.膜枢;
    this.右膜翅片 = 右翅对.膜翅片;
    this.右翅前梗 = 右翅对.前缘梗;

    // ====================================================
    // 三、超壮实阔肩前胸背板 + 凶悍重甲虫头 + 霸王锯齿大锹钳
    // ====================================================
    this.前胸枢 = new THREE.Group();
    this.前胸枢.name = '前胸枢';
    this.前胸枢.position.set(0, 0.04 * k, 0.16 * k);
    this.体枢.add(this.前胸枢);

    const 前胸背甲 = new THREE.Mesh(创建重甲前胸几何(k), 黄硬甲材);
    前胸背甲.position.set(0, 0.05 * k, 0.24 * k);
    前胸背甲.castShadow = true;
    this.前胸枢.add(前胸背甲);

    // 前胸深铜内衬胸骨槽 + 硕大厚实左右胸大肌 + 前锯肌肋条 + 三束分离大三角肌肩铠
    const 前胸腹甲 = new THREE.Mesh(new THREE.SphereGeometry(0.41 * k, 18, 14), 深铜甲材);
    前胸腹甲.scale.set(1.18, 0.44, 0.86);
    前胸腹甲.position.set(0, -0.05 * k, 0.24 * k);
    this.前胸枢.add(前胸腹甲);

    this.胸肌组 = new THREE.Group();
    this.胸肌组.name = '硕大胸肌组';
    this.胸肌组.position.set(0, -0.115 * k, 0.295 * k);
    this.前胸枢.add(this.胸肌组);

    for (const sx of [-1, 1]) {
      // 超大饱满胸大肌瓣（正中深胸沟 + 下缘兜起 + 拉丝斜纹）
      const 胸大肌 = new THREE.Mesh(创建胸大肌几何(k, sx), 黄硬甲材);
      胸大肌.position.set(sx * 0.215 * k, -0.005 * k, 0.02 * k);
      胸大肌.rotation.set(0.22, sx * 0.14, -sx * 0.14);
      胸大肌.castShadow = true;
      this.胸肌组.add(胸大肌);

      // 上胸锁骨肌斜带（承接颈甲圈直抵胸大肌顶峰）
      const 上胸肌束 = new THREE.Mesh(new THREE.SphereGeometry(0.165 * k, 14, 12), 亮金甲材);
      上胸肌束.scale.set(1.32, 0.58, 0.92);
      上胸肌束.position.set(sx * 0.19 * k, 0.065 * k, 0.16 * k);
      上胸肌束.rotation.set(0.32, sx * 0.20, -sx * 0.16);
      this.胸肌组.add(上胸肌束);

      // 下胸外缘肋侧前锯肌三条斜束（极富力量感）
      for (let si = 0; si < 3; si++) {
        const 锯肌条 = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.032 * k, 0.135 * k, 6, 10),
          铜金边材
        );
        锯肌条.rotation.set(0.55, sx * 0.35, -sx * 0.86);
        锯肌条.position.set(sx * (0.43 - si * 0.03) * k, (-0.01 - si * 0.02) * k, (-0.11 - si * 0.08) * k);
        this.胸肌组.add(锯肌条);
      }

      const 肩铠 = new THREE.Mesh(创建三角肌肩铠几何(k, sx), 亮金甲材);
      肩铠.position.set(sx * 0.50 * k, 0.03 * k, 0.26 * k);
      肩铠.rotation.z = -sx * 0.16;
      肩铠.castShadow = true;
      this.前胸枢.add(肩铠);

      const 肩黑棱 = new THREE.Mesh(new THREE.ConeGeometry(0.068 * k, 0.18 * k, 6), 深铜甲材);
      肩黑棱.rotation.z = -sx * 1.18;
      肩黑棱.rotation.y = sx * 0.25;
      肩黑棱.position.set(sx * 0.70 * k, 0.05 * k, 0.34 * k);
      this.前胸枢.add(肩黑棱);
    }

    const 颈装甲圈 = new THREE.Mesh(new THREE.TorusGeometry(0.32 * k, 0.062 * k, 10, 22), 深铜甲材);
    颈装甲圈.scale.set(1.20, 0.68, 1.0);
    颈装甲圈.position.set(0, 0.03 * k, 0.50 * k);
    this.前胸枢.add(颈装甲圈);

    this.虫头枢 = new THREE.Group();
    this.虫头枢.name = '虫头枢';
    this.虫头枢.position.set(0, 0.03 * k, 0.56 * k);
    this.前胸枢.add(this.虫头枢);

    // 宽扁硬朗重甲颅壳
    const 颅盾 = new THREE.Mesh(new THREE.SphereGeometry(0.36 * k, 20, 16), 黄硬甲材);
    颅盾.scale.set(1.32, 0.64, 0.92);
    颅盾.position.set(0, 0.02 * k, 0.16 * k);
    颅盾.castShadow = true;
    this.虫头枢.add(颅盾);

    // 重装甲弧形压眉护棱（贴合颅甲曲度）
    const 压眉护脊 = new THREE.Mesh(创建额眉护甲几何(k), 深铜甲材);
    压眉护脊.position.set(0, 0.10 * k, 0.33 * k);
    压眉护脊.rotation.x = 0.26;
    压眉护脊.castShadow = true;
    this.虫头枢.add(压眉护脊);

    const 额头金冠 = new THREE.Mesh(new THREE.ConeGeometry(0.095 * k, 0.20 * k, 6), 铜金边材);
    额头金冠.rotation.x = Math.PI / 2 - 0.32;
    额头金冠.scale.set(1.15, 1.0, 0.65);
    额头金冠.position.set(0, 0.135 * k, 0.37 * k);
    this.虫头枢.add(额头金冠);

    // 深嵌六角晶格琥珀复眼
    for (const sx of [-1, 1]) {
      const 眼窝 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 14, 12), 深铜甲材);
      眼窝.scale.set(0.88, 0.78, 1.18);
      眼窝.position.set(sx * 0.36 * k, 0.02 * k, 0.24 * k);
      this.虫头枢.add(眼窝);

      const 复眼 = new THREE.Mesh(new THREE.SphereGeometry(0.084 * k, 16, 12), 复眼材);
      复眼.scale.set(0.86, 0.72, 1.16);
      复眼.rotation.z = -sx * 0.25;
      复眼.position.set(sx * 0.38 * k, 0.02 * k, 0.26 * k);
      this.虫头枢.add(复眼);

      const 眼锋光 = new THREE.Mesh(new THREE.SphereGeometry(0.015 * k, 8, 8), 白光材);
      眼锋光.position.set(sx * 0.415 * k, 0.044 * k, 0.325 * k);
      this.虫头枢.add(眼锋光);
    }

    // 几丁质弧形上唇板 + 一对小唇须（替代积木方块）
    const 口器重唇 = new THREE.Mesh(new THREE.SphereGeometry(0.13 * k, 12, 10), 深铜甲材);
    口器重唇.scale.set(1.10, 0.44, 0.75);
    口器重唇.position.set(0, -0.055 * k, 0.40 * k);
    this.虫头枢.add(口器重唇);
    for (const px of [-1, 1]) {
      const 唇须 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * k, 0.075 * k, 4, 6), 铜金边材);
      唇须.rotation.set(Math.PI / 2 - 0.32, px * 0.28, 0);
      唇须.position.set(px * 0.075 * k, -0.075 * k, 0.47 * k);
      this.虫头枢.add(唇须);
    }

    // 鳃叶状触角
    const 造触角 = (sx: number, 前缀: string) => {
      const 触枢 = new THREE.Group();
      触枢.name = `${前缀}触角枢`;
      触枢.position.set(sx * 0.28 * k, -0.02 * k, 0.36 * k);
      const 基节 = new THREE.Mesh(new THREE.CapsuleGeometry(0.018 * k, 0.18 * k, 6, 8), 深铜甲材);
      基节.rotation.set(0.38, 0, -sx * 1.15);
      基节.position.set(sx * 0.09 * k, 0.01 * k, 0.06 * k);
      const 末节 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * k, 0.18 * k, 6, 8), 铜金边材);
      末节.rotation.set(Math.PI / 2 - 0.12, sx * 0.26, 0);
      末节.position.set(sx * 0.19 * k, 0.02 * k, 0.18 * k);
      触枢.add(基节, 末节);
      for (let ti = 0; ti < 3; ti++) {
        const 鳃片 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 8, 6), 亮金甲材);
        鳃片.scale.set(1.6, 0.35, 0.65);
        鳃片.position.set(sx * (0.16 - ti * 0.008) * k, 0.02 * k, (0.24 + ti * 0.024) * k);
        触枢.add(鳃片);
      }
      this.虫头枢.add(触枢);
      return 触枢;
    };
    this.左触角枢 = 造触角(1, '左');
    this.右触角枢 = 造触角(-1, '右');

    // ====================================================
    // 四、雕琢重甲大锹钳（三维上翘弯刃+背脊血槽+黑角质弯牙+分叉叉尖）
    // ====================================================
    const 造大锹钳 = (sx: number, 前缀: string) => {
      const 颚枢 = new THREE.Group();
      颚枢.name = `${前缀}大颚枢`;
      颚枢.position.set(sx * 0.21 * k, -0.01 * k, 0.38 * k);
      this.虫头枢.add(颚枢);

      // 粗壮钳根装甲关节座与铜边护环
      const 钳根座 = new THREE.Mesh(new THREE.SphereGeometry(0.118 * k, 14, 12), 深铜甲材);
      钳根座.scale.set(1.06, 0.84, 1.18);
      颚枢.add(钳根座);

      const 钳根箍 = new THREE.Mesh(new THREE.TorusGeometry(0.098 * k, 0.018 * k, 8, 16), 铜金边材);
      钳根箍.rotation.y = sx * 0.18;
      钳根箍.position.set(sx * 0.02 * k, 0, 0.055 * k);
      颚枢.add(钳根箍);

      // 雕琢三维渐变角质主钳
      const 主钳 = new THREE.Mesh(创建雕琢大锹钳几何(k, sx, 钳倍), 巨钳主材);
      主钳.castShadow = true;
      主钳.receiveShadow = true;
      颚枢.add(主钳);

      // 钳尖分叉副叉尖（真实锹甲标志性双叉尖端）
      const 副叉 = new THREE.Mesh(创建弯牙内齿几何(k, sx, 0.17 * k * 钳倍, 0.92), 巨钳刃材);
      副叉.position.set(sx * 0.11 * k, 0.068 * k, 0.80 * k * 钳倍);
      副叉.rotation.set(-0.22, -sx * 0.24, sx * 0.28);
      副叉.castShadow = true;
      颚枢.add(副叉);

      // 三颗弯刀状深暗角质内獠牙（根部嵌入刃脊、前弯上翘，绝非呆板塑料圆锥）
      const 弯齿列表 = [
        { x: sx * 0.115 * k, y: -0.012 * k, z: 0.24 * k * 钳倍, len: 0.125 * k, fat: 0.92, rotY: 0.08 },
        { x: sx * 0.155 * k, y: 0.002 * k, z: 0.44 * k * 钳倍, len: 0.195 * k, fat: 1.24, rotY: 0.02 },
        { x: sx * 0.145 * k, y: 0.024 * k, z: 0.62 * k * 钳倍, len: 0.135 * k, fat: 0.94, rotY: -0.10 },
      ];
      for (const 齿 of 弯齿列表) {
        const 牙 = new THREE.Mesh(创建弯牙内齿几何(k, sx, 齿.len, 齿.fat), 巨钳刃材);
        牙.position.set(齿.x, 齿.y, 齿.z);
        牙.rotation.y = sx * 齿.rotY;
        牙.castShadow = true;
        颚枢.add(牙);
      }

      return 颚枢;
    };
    this.左大颚枢 = 造大锹钳(1, '左');
    this.右大颚枢 = 造大锹钳(-1, '右');

    // ====================================================
    // 五、六条超粗壮肌肉带刺甲虫腿（全向关节无缝罩 + 真贴地IK伸缩胫节）
    // ====================================================
    const 造虫腿 = (
      父节点: THREE.Group,
      挂位: [number, number, number],
      挂在胸: boolean,
      位置组: 0 | 1 | 2,
      sx: number,
      前缀: string,
      大腿长: number,
      基准小腿长: number,
      腿粗倍: number,
      基准偏角: number
    ): 虫腿组件 => {
      const 根枢 = new THREE.Group();
      根枢.name = `${前缀}根枢`;
      根枢.position.set(挂位[0], 挂位[1], 挂位[2]);
      父节点.add(根枢);

      // 髋肩关节罩（包严根部衔接，外覆健硕三角肌腱箍）
      const 髋护甲 = new THREE.Mesh(new THREE.SphereGeometry(0.098 * k * 腿粗倍, 14, 12), 深铜甲材);
      髋护甲.scale.set(1.14, 0.90, 1.14);
      根枢.add(髋护甲);

      const 大腿枢 = new THREE.Group();
      大腿枢.name = `${前缀}大腿枢`;
      根枢.add(大腿枢);

      // 高分离度健美大臂/大腿（双头峰隆起 + 中央肌沟 + 青筋纹路）
      const 大腿肌几 = 创建肌肉甲腿几何(
        大腿长,
        0.064 * k * 腿粗倍,
        0.058 * k * 腿粗倍,
        0.040 * k * 腿粗倍,
        1.26,
        0.42,
        true
      );
      const 大腿网格 = new THREE.Mesh(大腿肌几, 黄硬甲材);
      大腿网格.position.y = -大腿长 * 0.5;
      大腿网格.castShadow = true;
      大腿枢.add(大腿网格);

      // 肌腹外侧增压腱环与亮金肌峰护棱（让上肢轮廓更有刀削健身感）
      const 肌峰背棱 = new THREE.Mesh(
        new THREE.SphereGeometry(0.062 * k * 腿粗倍, 12, 10),
        亮金甲材
      );
      肌峰背棱.scale.set(1.10, 1.85, 0.92);
      肌峰背棱.position.set(sx * 0.020 * k * 腿粗倍, -大腿长 * 0.42, 0.022 * k * 腿粗倍);
      大腿枢.add(肌峰背棱);

      const 膝上腱箍 = new THREE.Mesh(
        new THREE.TorusGeometry(0.044 * k * 腿粗倍, 0.011 * k * 腿粗倍, 8, 16),
        深铜甲材
      );
      膝上腱箍.rotation.x = Math.PI / 2;
      膝上腱箍.position.y = -大腿长 * 0.84;
      大腿枢.add(膝上腱箍);

      const 膝枢 = new THREE.Group();
      膝枢.name = `${前缀}膝枢`;
      膝枢.position.y = -大腿长;
      大腿枢.add(膝枢);

      // 护膝关节球
      const 膝铠 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k * 腿粗倍, 12, 10), 铜金边材);
      膝枢.add(膝铠);

      // 动态真IK强壮小腿/前臂（上段钻石小腿肚高耸、下段紧实收出跟腱）
      const 小腿组 = new THREE.Group();
      小腿组.name = `${前缀}小腿组`;
      膝枢.add(小腿组);

      const 小腿肌几 = 创建肌肉甲腿几何(
        基准小腿长,
        0.042 * k * 腿粗倍,
        0.036 * k * 腿粗倍,
        0.025 * k * 腿粗倍,
        1.16,
        0.30,
        true
      );
      const 小腿主柱 = new THREE.Mesh(小腿肌几, 深铜甲材);
      小腿主柱.castShadow = true;
      小腿组.add(小腿主柱);

      // 三排斜向后下方倒钩胫节刺随小腿同步缩放
      for (let si = 0; si < 3; si++) {
        const 刺 = new THREE.Mesh(new THREE.ConeGeometry(0.016 * k * 腿粗倍, 0.088 * k * 腿粗倍, 6), 铜金边材);
        刺.rotation.z = -sx * 2.08;
        刺.position.set(sx * 0.046 * k * 腿粗倍, (0.26 - si * 0.28) * 基准小腿长, 0);
        小腿组.add(刺);
      }

      // 脚掌组：带跗节垫 + 双弯镰利爪倒钩 + 后跟倒刺
      const 掌垫 = new THREE.Group();
      掌垫.name = `${前缀}掌垫`;
      膝枢.add(掌垫);

      const 踝护甲 = new THREE.Mesh(new THREE.SphereGeometry(0.034 * k * 腿粗倍, 10, 8), 铜金边材);
      踝护甲.position.set(0, 0.016 * k, 0);
      掌垫.add(踝护甲);

      const 脚掌 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k * 腿粗倍, 12, 10), 深铜甲材);
      脚掌.scale.set(1.06, 0.46, 1.48);
      脚掌.position.set(0, 0.002 * k, 0.032 * k);
      脚掌.castShadow = true;
      掌垫.add(脚掌);

      // 双弯镰利爪倒钩（前伸下弯再向后回勾出锐利倒刺尖）
      const 弯钩爪几 = 创建弯钩利爪几何(k, Math.max(0.92, 腿粗倍));
      for (const tx of [-1, 1]) {
        const 利爪 = new THREE.Mesh(弯钩爪几, 爪尖材);
        利爪.position.set(tx * 0.024 * k * 腿粗倍, 0.003 * k, 0.068 * k * 腿粗倍);
        利爪.rotation.y = tx * 0.28;
        利爪.castShadow = true;
        掌垫.add(利爪);
      }

      // 脚跟后方小倒钩距刺（抓地防滑）
      const 后跟距 = new THREE.Mesh(new THREE.ConeGeometry(0.012 * k * 腿粗倍, 0.056 * k * 腿粗倍, 6), 铜金边材);
      后跟距.rotation.x = -(Math.PI / 2 + 0.55);
      后跟距.position.set(0, -0.004 * k, -0.036 * k * 腿粗倍);
      掌垫.add(后跟距);

      const 腿对象: 虫腿组件 = {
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
      this.节肢群.push(腿对象);
      return 腿对象;
    };

    造虫腿(this.前胸枢, [0.43 * k, -0.05 * k, 0.30 * k], true, 0, 1, '左前', 0.38 * k, 0.44 * k, 1.08, 0.48);
    造虫腿(this.前胸枢, [-0.43 * k, -0.05 * k, 0.30 * k], true, 0, -1, '右前', 0.38 * k, 0.44 * k, 1.08, -0.48);

    造虫腿(this.体枢, [0.45 * k, -0.04 * k, 0.02 * k], false, 1, 1, '左中', 0.40 * k, 0.46 * k, 1.04, 0.02);
    造虫腿(this.体枢, [-0.45 * k, -0.04 * k, 0.02 * k], false, 1, -1, '右中', 0.40 * k, 0.46 * k, 1.04, -0.02);

    造虫腿(this.体枢, [0.35 * k, -0.04 * k, -0.22 * k], false, 2, 1, '左后', 0.52 * k, 0.54 * k, 1.24, -0.34);
    造虫腿(this.体枢, [-0.35 * k, -0.04 * k, -0.22 * k], false, 2, -1, '右后', 0.52 * k, 0.54 * k, 1.24, 0.34);

    // ====================================================
    // 六、非导出特效（眩晕金星环、大加速金焰残影）
    // ====================================================
    this.眩晕星环 = new THREE.Group();
    this.眩晕星环.position.set(0, 0.42 * k, 0.24 * k);
    this.眩晕星环.visible = false;
    const 星几 = new THREE.OctahedronGeometry(0.08 * k, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(星几, 亮金甲材);
      星.position.set(Math.cos(a) * 0.46 * k, 0, Math.sin(a) * 0.46 * k);
      this.眩晕星环.add(星);
    }
    this.标记非导出特效(this.眩晕星环);
    this.虫头枢.add(this.眩晕星环);

    this.残影队列 = [];
    const 影甲几 = new THREE.SphereGeometry(0.42 * k, 10, 8);
    for (let i = 0; i < 7; i++) {
      const 组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfacc15 : 0xd97706,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影身 = new THREE.Mesh(影甲几, 材);
      影身.scale.set(1.30, 0.72, 1.65);
      影身.position.set(0, 0.60 * k, 0);
      组.add(影身);
      组.visible = false;
      this.标记非导出特效(组);
      this.模型组.add(组);
      this.残影队列.push({
        组,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        存活时间: 99,
        寿命: 0.22,
      });
    }

    // ====================================================
    // 七、尾气与六足漂移接地触点
    // ====================================================
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 喷点 = new THREE.Object3D();
      喷点.position.set(sx * 0.20 * k, 0.04 * k, -0.90 * k);
      this.腹甲枢.add(喷点);
      this.尾气挂点组.push(喷点);
    }

    this.漂移触点组 = this.节肢群.map((腿) => ({
      键后缀: `stag-${腿.键}`,
      挂点: 腿.掌垫,
      贴地: true,
      宽: 腿.位置组 === 2 ? 0.30 * k : 0.22 * k,
      轨色: [0.24, 0.16, 0.06],
      烟色: [0.82, 0.68, 0.24],
      烟起大: 0.22,
      烟终大: 0.48,
      烟频: 14,
      烟浓: 0.46,
      有火花: 腿.位置组 === 2,
      世界坐标: new THREE.Vector3(),
    }));
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是小喷 = this.当前动作 === '小加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是大喷 = this.当前动作 === '大加速';
    const 是双脚跑 = 是小喷 || 是双喷;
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
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.74) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷;
    const 是腾空飞行 = !!环境?.是否腾空 && !是死亡 && !是复活 && !是待机;
    const 是飞天 = 是大喷 || 有氨气 || 是滞空 || 是腾空飞行;
    const 是否腾空 = !!环境?.是否腾空 || (是复活 && 复相 < 0.68) || 是失控;

    const 是倒车 =
      !是待机 &&
      (!!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急停 &&
      !是起步 &&
      !是打晕 &&
      !是失控 &&
      !是庆祝 &&
      !是飞天 &&
      !是攻击 &&
      !是复活 &&
      !是死亡 &&
      !是吟唱 &&
      !是双脚跑;

    const 展示台动 = !环境 && (是行走 || 是双脚跑 || 是大喷 || 是转弯);
    const 跑动速度 = 是待机 ? 0 : 展示台动 ? Math.max(24, Math.abs(有效速度)) : Math.abs(有效速度);
    const 正在爬 =
      !是待机 &&
      !是起步 &&
      !是急停 &&
      !是打晕 &&
      !是失控 &&
      !是庆祝 &&
      !是飞天 &&
      !是复活 &&
      !是死亡 &&
      !是吟唱 &&
      !是双脚跑 &&
      (是倒车 || 跑动速度 > 0.5 || 是转弯 || 是行走 || (是攻击 && 跑动速度 > 0.8));

    if (正在爬) {
      const 爬频 = Math.min(34, 15 + Math.min(40, 跑动速度) * 0.42);
      this.爬行相位 += dt * 爬频 * (是倒车 ? -1 : 1);
    }
    if (是双脚跑) {
      const 双脚频 = 是双喷 ? 31 : 23;
      this.奔跑相位 += dt * 双脚频;
    }

    const 重创 = this.步进重创状态(dt);

    // 核心形态混成进度：直立双腿姿态 <-> 贴地六足爬虫 <-> 展翅近地飞行
    const 目标直立 = 是双脚跑 || 是庆祝 || 是吟唱 || 是起步 ? 1.0 : 0.0;
    const 目标飞行 = 是飞天 ? 1.0 : 0.0;
    if (!this.状态已首帧) {
      this.直立进度 = 目标直立;
      this.飞行进度 = 目标飞行;
    } else {
      const 直立速 = 目标直立 > this.直立进度 ? 9.5 : 8.0;
      const 飞行速 = 目标飞行 > this.飞行进度 ? 10.5 : 8.5;
      this.直立进度 = 平滑追随(this.直立进度, 目标直立, 直立速, dt);
      this.飞行进度 = 平滑追随(this.飞行进度, 目标飞行, 飞行速, dt);
    }
    if (Math.abs(目标直立 - this.直立进度) < 0.002) this.直立进度 = 目标直立;
    if (Math.abs(目标飞行 - this.飞行进度) < 0.002) this.飞行进度 = 目标飞行;
    const u = Math.max(0, Math.min(1, this.直立进度));
    const uS = u * u * (3 - 2 * u);
    const f = Math.max(0, Math.min(1, this.飞行进度));
    const fS = f * f * (3 - 2 * f);

    // 目标躯干、头部、大钳与翅膀参数
    let 体高 = 0.56 * k;
    let 体X = 0;
    let 体Z = -0.08 * k;
    let 体仰X = 0.02;
    let 体偏Y = 0;
    let 持续自旋Y = 0;
    let 体歪Z = 0;

    let 腹俯X = -0.04;
    let 胸昂X = -0.02;
    let 胸偏Y = 0;
    let 胸歪Z = 0;
    let 头昂X = -0.04;
    let 头偏Y = 0;
    let 头歪Z = 0;

    let 大钳开合 = 0.24;
    let 钳齐偏Y = 0;
    let 翅张度 = 0;
    let 翅振度 = 0;
    let 攻轨迹进 = 0;

    if (重创.激活) {
      体高 = 0.72 * k + Math.abs(重创.震波) * 0.16 * k;
      体歪Z = 重创.推向 * 0.38 * 重创.包络;
      体仰X = -0.32 * 重创.包络;
      头偏Y = -重创.推向 * 0.36 * 重创.包络;
      大钳开合 = 0.80 * 重创.包络;
      翅张度 = 0.48 * 重创.包络;
      翅振度 = Math.sin(t * 28) * 0.35;
    } else if (是死亡 && 亡态) {
      // 受创挺身开钳蓄势 -> 侧翻滚体高弧落 -> 脊背贴齐地面并带甲壳反弹，肚皮朝天
      const 蓄 = 亡态.蓄;
      const d = 亡态.倒;
      const b = 亡态.弹;
      体高 = (0.56 + 0.24 * 蓄 + 0.30 * Math.sin(d * Math.PI) + 0.08 * b) * k;
      体歪Z = -0.18 * 蓄 + Math.PI * d - 0.16 * b;
      体仰X = -0.22 * 蓄 + 0.02 * (1 - d) - 0.03 * d;
      大钳开合 = 0.24 + 0.56 * 蓄 + 0.20 * d;
      钳齐偏Y = 0.12 * d;
      翅张度 = 0.34 * Math.sin(d * Math.PI) + 0.14 * d;
      翅振度 = Math.sin(t * 20) * 0.22 * (1 - d);
    } else if (是吟唱) {
      体高 = 1.12 * k;
      体仰X = -0.98;
      腹俯X = -0.14;
      胸昂X = -0.16 + Math.sin(t * 3.0) * 0.06;
      头昂X = -0.20;
      头歪Z = Math.sin(t * 2.2) * 0.16;
      大钳开合 = 0.42 + Math.sin(t * 3.5) * 0.18;
      翅张度 = 0.28 + Math.abs(Math.sin(t * 2.8)) * 0.18;
      翅振度 = Math.sin(t * 8) * 0.12;
    } else if (是复活) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        体高 = (0.60 + Math.sin(p * Math.PI) * 1.65) * k;
        体仰X = (1 - e) * 0.40;
        翅张度 = 1.0 - 平滑阶跃(0.55, 0.68, 复相);
        翅振度 = Math.sin(复相 * Math.PI * 12) * 0.42;
        大钳开合 = 0.14;
      } else {
        const s = Math.sin(((复相 - 0.68) / 0.32) * Math.PI);
        体高 = (0.56 - s * 0.06) * k;
        大钳开合 = 0.28 + s * 0.24;
      }
    } else if (是攻击) {
      const 攻相01 = 环境 ? Math.min(1, this.动作计时 / 0.50) : (this.动作计时 % 0.76) / 0.76;
      攻轨迹进 = 攻相01;
      const 蓄 = 攻相01 < 0.24 ? 平滑阶跃(0, 0.24, 攻相01) : 0;
      const 斩 = 攻相01 >= 0.24 && 攻相01 < 0.70 ? 平滑阶跃(0.24, 0.42, 攻相01) : 0;
      const 收 = 攻相01 >= 0.70 ? 1 - 平滑阶跃(0.70, 1.0, 攻相01) : 1;
      if (是普攻) {
        体高 = (0.58 + 0.08 * 蓄 + 0.04 * 斩 * 收) * k;
        体Z = (-0.28 * 蓄 + 0.44 * 斩 * 收) * k;
        体仰X = -0.22 * 蓄 + 0.10 * 斩 * 收;
        胸昂X = -0.16 * 蓄 + 0.12 * 斩 * 收;
        大钳开合 = 0.80 * 蓄 + 0.22 * (1 - 斩 * 收) * (1 - 蓄);
      } else {
        体高 = (0.58 + 0.06 * 斩 * 收) * k;
        体偏Y = 攻向 * (-0.36 * 蓄 + 0.66 * 斩 * 收);
        体歪Z = -攻向 * 0.22 * 斩 * 收;
        胸偏Y = 攻向 * (-0.28 * 蓄 + 0.48 * 斩 * 收);
        头偏Y = 攻向 * 0.36 * 斩 * 收;
        大钳开合 = 0.66 * 蓄 + 0.16 * 斩 * 收;
        钳齐偏Y = 攻向 * 0.26 * 斩 * 收;
      }
    } else if (是打晕) {
      体高 = 0.58 * k;
      体歪Z = Math.sin(t * 5.2) * 0.22;
      头偏Y = Math.sin(t * 6.8) * 0.42;
      头歪Z = Math.cos(t * 7.4) * 0.34;
      大钳开合 = 0.36 + Math.sin(t * 9.0) * 0.14;
      翅张度 = 0.14;
    } else if (是失控) {
      体高 = 1.34 * k + Math.abs(Math.sin(t * 14)) * 0.26 * k;
      体仰X = Math.sin(t * 14) * 0.56;
      体歪Z = Math.cos(t * 13) * 0.64;
      持续自旋Y = t * 7.5;
      大钳开合 = 0.64;
      翅张度 = 0.80;
      翅振度 = Math.sin(t * 28) * 0.42;
    } else if (是庆祝) {
      const 跃 = Math.abs(Math.sin(t * 5.2));
      体高 = (1.10 + Math.pow(跃, 0.75) * 0.52) * k;
      体仰X = -1.00;
      体偏Y = Math.sin(t * 3.6) * 0.46;
      大钳开合 = 0.22 + Math.abs(Math.sin(t * 7.5)) * 0.54;
      翅张度 = 0.94;
      翅振度 = Math.sin(t * 22) * 0.34;
    } else if (是滞空) {
      体高 = (环境?.飞行高度 || 1.18) * k + Math.sin(t * 5.0) * 0.14 * k;
      体仰X = 0.16;
      体歪Z = -侧偏 * 0.36;
      大钳开合 = 0.16;
      翅张度 = 1.0;
      翅振度 = Math.sin(t * 24) * 0.36;
    } else if (是急停) {
      体高 = 0.52 * k;
      体仰X = -0.24;
      胸昂X = -0.18;
      大钳开合 = 0.72;
      翅张度 = 0.20;
    } else if (是嘲讽) {
      const 夹 = Math.max(0, Math.sin(t * 7.2));
      体高 = 1.06 * k;
      体仰X = -0.84;
      胸偏Y = Math.sin(t * 2.6) * 0.24;
      头偏Y = Math.sin(t * 2.6) * 0.22;
      大钳开合 = 0.12 + 夹 * 0.64;
    } else if (是笑话) {
      const 抖 = Math.sin(t * 16);
      体高 = (1.04 + Math.abs(抖) * 0.06) * k;
      体仰X = -0.80 + 抖 * 0.10;
      大钳开合 = 0.36 + Math.abs(抖) * 0.26;
      翅张度 = 0.16 + Math.abs(抖) * 0.10;
    } else if (是跳舞) {
      const 拍 = Math.sin(t * 7.8);
      体高 = (1.10 + Math.abs(拍) * 0.12) * k;
      体仰X = -0.94;
      体偏Y = Math.sin(t * 3.9) * 0.36;
      体歪Z = 拍 * 0.16;
      胸歪Z = -拍 * 0.20;
      大钳开合 = 0.24 + Math.abs(拍) * 0.42;
      翅张度 = 0.22 + Math.abs(拍) * 0.24;
    } else if (是待机) {
      // 原地六足贴地稳稳站立：重甲呼吸微微起伏，脑袋左右戒备环顾
      const 呼吸 = Math.sin(t * 2.4);
      const 试咬 = Math.pow(Math.max(0, Math.sin(t * 1.65)), 6);
      体高 = (0.56 + 呼吸 * 0.018) * k;
      头偏Y = Math.sin(t * 1.1) * 0.24;
      头昂X = -0.04 + Math.sin(t * 1.8) * 0.04;
      大钳开合 = 0.24 + 试咬 * 0.40;
    } else if (是大喷 || 有氨气 || 是腾空飞行) {
      const 浮 = Math.sin(t * 8.2) * 0.06 * k;
      体高 = (环境?.飞行高度 ? Math.max(0.95, 环境.飞行高度) : 1.10) * k + 浮;
      体仰X = 0.08 + Math.sin(t * 5.0) * 0.03;
      体歪Z = -侧偏 * 0.36;
      胸昂X = -0.10;
      头昂X = -0.06;
      头偏Y = 侧偏 * 0.24;
      大钳开合 = 0.08;
      翅张度 = 1.0;
      翅振度 = Math.sin(t * 32) * 0.44;
    } else if (是双脚跑) {
      // 小加速 / 中加速：挺直壮实虫躯，纯靠两条粗壮后脚狂奔大迈步
      const 步s = Math.sin(this.奔跑相位);
      const 步c = Math.cos(this.奔跑相位);
      const 步跃 = Math.abs(步s);
      const 冲劲 = 是双喷 ? 1.18 : 1.0;

      体高 = (1.10 + 步跃 * 0.10 * 冲劲) * k;
      体仰X = (是双喷 ? -0.90 : -1.00) + 步c * 0.05;
      体偏Y = 步s * 0.10;
      体歪Z = -步s * 0.06 - 侧偏 * 0.28;
      腹俯X = -0.14;
      胸昂X = -0.12;
      胸偏Y = -步s * 0.14;
      头昂X = -0.16;
      头偏Y = 侧偏 * 0.24;
      大钳开合 = 0.28 + (是双喷 ? 0.12 : 0) + 步跃 * 0.10;
      翅张度 = 是双喷 ? 0.34 : 0;
      翅振度 = 是双喷 ? Math.sin(t * 28) * 0.18 : 0;
    } else {
      // 行走 & 压弯：六条腿贴地爬行
      const 相 = this.爬行相位;
      const A摆 = Math.sin(相);
      const 正在压弯 = 是转弯 || Math.abs(侧偏) > 0.12;
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.sign(侧偏);
      const 弯度 = 是左拐 || 是右拐 ? 0.88 : Math.min(1, Math.abs(侧偏));

      体高 = (0.56 + (正在压弯 ? 0.04 * 弯度 : 0) + Math.abs(Math.sin(相)) * 0.025) * k;
      体仰X = 0.03;
      体偏Y = A摆 * 0.04;
      体歪Z = Math.sin(相) * 0.035;
      头偏Y = -A摆 * 0.05;
      大钳开合 = 0.26 + Math.abs(A摆) * 0.06;

      if (正在压弯) {
        体偏Y = 弯向 * 0.22 * 弯度;
        体歪Z = -弯向 * 0.32 * 弯度;
        胸偏Y = 弯向 * 0.20 * 弯度;
        头偏Y = 弯向 * 0.30 * 弯度;
        头歪Z = 弯向 * 0.22 * 弯度;
        大钳开合 = 0.34;
        钳齐偏Y = 弯向 * 0.16 * 弯度;
      }
    }

    // 所有身体姿态通道丝滑插值过渡（避免任何切换硬跳）
    const 非倒 = 亡态 ? 1 - 亡态.倒 : 1.0;
    const 展翅速率 = 是死亡 ? 24 : 翅张度 > this.展翅混度 ? 12 : 9;
    const 态速率 = 是死亡 || 是复活 || 重创.激活 ? 24 : 12.5;
    if (!this.状态已首帧) {
      this.状态已首帧 = true;
      this.展翅混度 = 翅张度;
      this.平滑体高 = 体高;
      this.平滑体X = 体X;
      this.平滑体Z = 体Z;
      this.平滑仰X = 体仰X;
      this.平滑偏Y = 体偏Y;
      this.平滑歪Z = 体歪Z;
      this.平滑腹俯X = 腹俯X;
      this.平滑胸昂X = 胸昂X;
      this.平滑胸偏Y = 胸偏Y;
      this.平滑胸歪Z = 胸歪Z;
      this.平滑头昂X = 头昂X;
      this.平滑头偏Y = 头偏Y;
      this.平滑头歪Z = 头歪Z;
      this.平滑钳开 = 大钳开合;
      this.平滑钳偏 = 钳齐偏Y;
    } else {
      this.展翅混度 = 平滑追随(this.展翅混度, 翅张度, 展翅速率, dt);
      this.平滑体高 = 平滑追随(this.平滑体高, 体高, 态速率, dt);
      this.平滑体X = 平滑追随(this.平滑体X, 体X, 态速率, dt);
      this.平滑体Z = 平滑追随(this.平滑体Z, 体Z, 态速率, dt);
      this.平滑仰X = 平滑追随(this.平滑仰X, 体仰X, 态速率, dt);
      this.平滑偏Y = 平滑追随(this.平滑偏Y, 体偏Y, 态速率, dt);
      this.平滑歪Z = 平滑追随(this.平滑歪Z, 体歪Z, 态速率, dt);
      this.平滑腹俯X = 平滑追随(this.平滑腹俯X, 腹俯X, 态速率, dt);
      this.平滑胸昂X = 平滑追随(this.平滑胸昂X, 胸昂X, 态速率, dt);
      this.平滑胸偏Y = 平滑追随(this.平滑胸偏Y, 胸偏Y, 态速率, dt);
      this.平滑胸歪Z = 平滑追随(this.平滑胸歪Z, 胸歪Z, 态速率, dt);
      this.平滑头昂X = 平滑追随(this.平滑头昂X, 头昂X, 态速率, dt);
      this.平滑头偏Y = 平滑追随(this.平滑头偏Y, 头偏Y, 态速率, dt);
      this.平滑头歪Z = 平滑追随(this.平滑头歪Z, 头歪Z, 态速率, dt);
      this.平滑钳开 = 平滑追随(this.平滑钳开, 大钳开合, 15, dt);
      this.平滑钳偏 = 平滑追随(this.平滑钳偏, 钳齐偏Y, 15, dt);
    }

    const 翅开 = Math.max(0, Math.min(1.05, this.展翅混度));

    // 写入体枢位姿并叠合防穿地安全护栏（参照蛤蟆：斜坡、侧倾歪身时躯干绝不插进路面）
    const 地面中心高 = 获取局部地面高度(0, 0, 环境);
    let 最终体高 = Math.max(0.24 * k, this.平滑体高 + 地面中心高 + 惯性态.垂压 * 0.07 * k * 非倒);
    const 总侧倾角 = this.平滑歪Z + 惯性态.离心甩 * 0.08 * k * 非倒;
    const 总俯仰角 = this.平滑仰X - 惯性态.纵拉 * 0.06 * 非倒;

    if (!是飞天 && !是否腾空 && !是死亡 && uS < 0.85) {
      const 倾低X = 总侧倾角 >= 0 ? -0.68 * k : 0.68 * k;
      const 地中 = 地面中心高;
      const 地侧 = 获取局部地面高度(倾低X, 0, 环境);
      const 地前 = 获取局部地面高度(0, 0.72 * k, 环境);
      const 地后 = 获取局部地面高度(0, -0.72 * k, 环境);
      const 局部最高地 = Math.max(地中, 地侧, 地前, 地后);
      const 侧倾下沉 = 0.64 * k * Math.sin(Math.min(0.6, Math.abs(总侧倾角)));
      const 俯仰下沉 = 0.70 * k * Math.sin(Math.min(0.5, Math.abs(总俯仰角)));
      const 躯干安全底高 = 局部最高地 + (0.36 * k + 侧倾下沉 + 俯仰下沉) * (1 - uS * 0.55);
      if (最终体高 < 躯干安全底高) 最终体高 = 躯干安全底高;
    }

    this.根体枢.position.set(0, 0, 0);
    this.体枢.position.set(
      this.平滑体X + 惯性态.离心甩 * 0.08 * k * 非倒,
      最终体高,
      this.平滑体Z - 惯性态.纵拉 * 0.05 * k * 非倒
    );
    this.体枢.rotation.set(
      总俯仰角,
      this.平滑偏Y + 持续自旋Y,
      总侧倾角
    );

    this.腹甲枢.rotation.set(this.平滑腹俯X, 0, 0);
    this.前胸枢.rotation.set(this.平滑胸昂X, this.平滑胸偏Y, this.平滑胸歪Z + 惯性态.横震 * 0.07 * 非倒);
    this.虫头枢.rotation.set(this.平滑头昂X, this.平滑头偏Y, this.平滑头歪Z - 惯性态.离心甩 * 0.05 * 非倒);

    // 硕大胸肌随发力/炫耀/呼吸轻微鼓胀抖动
    const 胸鼓脉 =
      是嘲讽 || 是庆祝
        ? 0.08 + Math.max(0, Math.sin(t * 7.2)) * 0.12
        : 是双脚跑 || 是攻击
          ? 0.07 + Math.abs(Math.sin(t * 9.0)) * 0.05
          : Math.sin(t * 2.4) * 0.03;
    this.胸肌组.scale.set(1 + 胸鼓脉 * 0.45, 1 + 胸鼓脉 * 0.85, 1 + 胸鼓脉 * 0.55);

    // 巨钳咬合与触角抖动
    this.左大颚枢.rotation.set(0, this.平滑钳开 + this.平滑钳偏, 0);
    this.右大颚枢.rotation.set(0, -this.平滑钳开 + this.平滑钳偏, 0);
    const 须颤 = Math.sin(t * (正在爬 || 是双脚跑 ? 14 : 5)) * 0.08 * (亡态 ? 1 - 亡态.倒 : 1);
    this.左触角枢.rotation.set(须颤, 0.12 + 须颤 * 0.5, 0);
    this.右触角枢.rotation.set(-须颤, -0.12 - 须颤 * 0.5, 0);

    // 鞘翅左右外翻大掀开（注意左翼 sx=+1 绕Y负旋才能向外甩出、绕X正旋将后尾掀高！）
    this.左鞘翅枢.rotation.set(翅开 * 0.84, -翅开 * 0.96, 翅开 * 0.34);
    this.右鞘翅枢.rotation.set(翅开 * 0.84, 翅开 * 0.96, -翅开 * 0.34);

    const 膜显 = 翅开 > 0.04;
    this.左膜翅枢.visible = 膜显;
    this.右膜翅枢.visible = 膜显;
    this.左膜翅片.visible = 膜显;
    this.右膜翅片.visible = 膜显;
    this.左翅前梗.visible = 膜显;
    this.右翅前梗.visible = 膜显;
    if (膜显) {
      const 膜展 = Math.min(1.06, Math.max(0.15, 平滑阶跃(0.04, 0.45, 翅开) * 1.06));
      this.左膜翅枢.scale.set(膜展, 1, 膜展);
      this.右膜翅枢.scale.set(膜展, 1, 膜展);
      this.左膜翅枢.rotation.set(0.18, 0.14 - 翅开 * 0.10, 翅振度);
      this.右膜翅枢.rotation.set(0.18, -0.14 + 翅开 * 0.10, -翅振度);
    } else {
      this.左膜翅枢.scale.setScalar(0.0001);
      this.右膜翅枢.scale.setScalar(0.0001);
    }

    // 刷新父骨骼矩阵，为六条腿做真三维矩阵贴地反向运动学求解
    this.总枢.updateMatrix();
    this.根体枢.updateMatrix();
    this.体枢.updateMatrix();
    this.前胸枢.updateMatrix();

    _临时矩阵B.copy(this.体枢.matrix); // 体枢在模型局部坐标系中的矩阵
    _临时矩阵C.multiplyMatrices(_临时矩阵B, this.前胸枢.matrix); // 前胸在模型局部坐标系中的矩阵

    const 相 = this.爬行相位;
    const 奔相 = this.奔跑相位;
    const 弯度 = 是左拐 || 是右拐 ? 0.88 : Math.min(1, Math.abs(侧偏));
    const 正在压弯 = 是转弯 || Math.abs(侧偏) > 0.12;
    const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.sign(侧偏);

    for (let idx = 0; idx < this.节肢群.length; idx++) {
      const 腿 = this.节肢群[idx];
      const sx = 腿.是左 ? 1 : -1;
      const 父模型矩阵 = 腿.挂在胸 ? _临时矩阵C : _临时矩阵B;

      // 经典昆虫三角步态分组：A组(左前、右中、左后) vs B组(右前、左中、右后)
      const 是A组 =
        (腿.位置组 === 0 && 腿.是左) ||
        (腿.位置组 === 1 && !腿.是左) ||
        (腿.位置组 === 2 && 腿.是左);
      const 步相 = 是A组 ? 相 : 相 + Math.PI;
      const 摆s = 正在爬 ? Math.sin(步相) : 0; // +1前伸, -1后蹬
      const 抬c = 正在爬 ? Math.max(0, Math.cos(步相)) : 0; // cos>0离地前摆

      // 1. 先求爬行状态下的髋骨与大腿朝向四元数（注意右腿 sx=-1 抬腿是负Z旋转）
      const 压弯加抬 = 正在压弯 ? sx * ((弯向 * sx > 0 ? 0.22 : -0.14) * 弯度 * (1 - uS)) : 0;
      let 爬髋X =
        腿.位置组 === 0
          ? -0.28 - 抬c * 0.22
          : 腿.位置组 === 1
            ? -0.06 - 抬c * 0.20
            : 0.26 - 抬c * 0.24;
      let 爬髋Y = 腿.基准偏角 + 摆s * 0.34;
      let 爬髋Z =
        sx *
          (腿.位置组 === 0 ? 1.12 : 腿.位置组 === 1 ? 1.18 : 1.24) +
        sx * 抬c * 0.18 +
        压弯加抬;

      if (是死亡 && 亡态) {
        const d = 亡态.倒;
        爬髋X = 爬髋X * (1 - d) + 0.25 * d;
        爬髋Y = 腿.基准偏角 * (1 - 0.5 * d);
        爬髋Z = 爬髋Z * (1 - d) + sx * 0.62 * d;
      } else if (重创.激活) {
        爬髋X = -0.35;
        爬髋Z = sx * 0.75;
      } else if (是急停) {
        爬髋X = 腿.位置组 === 0 ? -0.45 : 腿.位置组 === 1 ? -0.20 : 0.05;
        爬髋Z = sx * 1.15;
      }

      _临时欧拉.set(爬髋X, 爬髋Y, 爬髋Z, 'XYZ');
      _爬行四元.setFromEuler(_临时欧拉);

      // 2. 求直立态（小加速/中加速双脚跑，或庆祝/吟唱/起步）下的大腿四元数
      const 奔跑腿相 = 奔相 + (腿.是左 ? 0 : Math.PI);
      const 奔s = Math.sin(奔跑腿相);
      const 奔c = Math.cos(奔跑腿相);
      const 奔抬 = 奔s > 0 ? Math.pow(奔s, 0.72) : 0;

      if (腿.位置组 === 2) {
        // 粗壮后腿在模型空间里指向正下方大步迈开（不随体仰X歪斜）
        const 直跑摆X =
          是吟唱 || 是嘲讽 || 是笑话
            ? -0.24
            : 是庆祝
              ? -0.35 - Math.abs(Math.sin(t * 5.2)) * 0.32
              : 是跳舞
                ? -0.30 - Math.max(0, Math.sin(t * 7.8) * sx) * 0.45
                : -0.28 - 0.62 * 奔抬 + 0.34 * 奔c;
        const 直跑外Z = sx * (是双脚跑 ? 0.16 : 0.14);
        _临时欧拉.set(直跑摆X, sx * 0.14 + 侧偏 * 0.15, 直跑外Z, 'YXZ');
        _大腿朝向四元.setFromEuler(_临时欧拉);
        _父世界四元.setFromRotationMatrix(父模型矩阵);
        _临时逆四元数.copy(_父世界四元).invert();
        _直立四元.copy(_临时逆四元数).multiply(_大腿朝向四元);
      } else {
        // 前中四臂立起来时高抬在胸前摆臂蓄势
        const 摆臂值 = 是双脚跑
          ? 奔s * (是双喷 ? 0.56 : 0.46)
          : 是吟唱
            ? Math.sin(t * 3.4) * 0.20 * sx
            : 是跳舞
              ? Math.sin(t * 7.8) * 0.42 * sx
              : 0;
        const 臂仰X =
          是吟唱 || 是庆祝
            ? -1.20 + 摆臂值
            : -0.78 + (腿.位置组 === 0 ? 摆臂值 : -摆臂值 * 0.7);
        _临时欧拉.set(臂仰X, sx * 0.28, sx * (腿.位置组 === 0 ? 0.46 : 0.56), 'XYZ');
        _直立四元.setFromEuler(_临时欧拉);
      }

      // 3. 飞行态（大加速/滞空/半空复活）大腿向后贴腹收拢
      const 飞行翼摆 = Math.sin(t * 14 + idx) * (是否腾空 ? 0.25 : 0.04);
      const 飞仰X =
        腿.位置组 === 0 ? -0.95 : 腿.位置组 === 1 ? -1.05 : -1.18;
      _临时欧拉.set(飞仰X + 飞行翼摆, sx * 0.16, sx * (腿.位置组 === 2 ? 0.24 : 0.40), 'XYZ');
      _大腿朝向四元.setFromEuler(_临时欧拉);

      // 三态连续混成写入大腿四元数
      腿.根枢.quaternion.identity();
      腿.大腿枢.quaternion.copy(_爬行四元);
      if (uS > 0.001) {
        腿.大腿枢.quaternion.slerp(_直立四元, uS);
      }
      if (fS > 0.001 || 是否腾空) {
        const 飞混 = 是否腾空 ? Math.max(fS, 0.85) : fS;
        腿.大腿枢.quaternion.slerp(_大腿朝向四元, 飞混);
      }

      腿.根枢.updateMatrix();
      腿.大腿枢.updateMatrix();

      // 4. 计算模型局部空间中的真实膝关节坐标 (kx, ky, kz)
      _临时矩阵A.multiplyMatrices(父模型矩阵, 腿.根枢.matrix);
      _临时矩阵A.multiply(腿.大腿枢.matrix);
      _临时向量2.set(0, -腿.大腿长, 0).applyMatrix4(_临时矩阵A);
      const kx = _临时向量2.x;
      const ky = _临时向量2.y;
      const kz = _临时向量2.z;

      // 5. 计算真三维 IK 目标脚踝坐标 (目标脚踝X, 目标脚踝Y, 目标脚踝Z) 并采样局部地形高度贴地！
      const 脚掌朝向 =
        腿.位置组 === 2 && uS > 0.3
          ? (sx * 0.10 + 侧偏 * 0.18)
          : sx * (腿.位置组 === 0 ? 0.34 : 腿.位置组 === 1 ? 0.16 : -0.18) + 侧偏 * 0.16;
      const 脚仰弯曲 =
        是飞天 || 是否腾空
          ? 0.45
          : 腿.位置组 === 2 && uS > 0.3
            ? 奔抬 * 0.42 - 0.06
            : 抬c * 0.32;
      const 爪前伸长 = 0.145 * k * Math.max(0.92, 腿.腿粗倍);
      const 最低点补偿 =
        (0.052 + 腿.腿粗倍 * 0.024) * k +
        Math.max(0, 爪前伸长 * Math.sin(Math.max(0, 脚仰弯曲)), 0.052 * k * Math.sin(Math.max(0, -脚仰弯曲)));

      let 目标脚踝X = kx;
      let 目标脚踝Y = ky - 腿.基准小腿长;
      let 目标脚踝Z = kz;
      let 脚底最高地面 = 地面中心高;

      if (是飞天 || 是否腾空) {
        // 大加速/滞空/失控/空降复位：六条腿贴腹优雅收拢
        if (是失控) {
          目标脚踝X = kx + sx * 0.24 * k + Math.sin(t * 22 + idx) * 0.22 * k;
          目标脚踝Y = ky - 0.32 * k + Math.cos(t * 20 + idx) * 0.20 * k;
          目标脚踝Z = kz - 0.16 * k;
        } else {
          目标脚踝X = kx - sx * 0.08 * k;
          目标脚踝Y = ky + 0.06 * k;
          目标脚踝Z = kz - (腿.位置组 === 2 ? 0.42 : 0.34) * k;
        }
      } else if (是死亡 && 亡态) {
        const d = 亡态.倒;
        const 基脚X = this.平滑体X + sx * (腿.位置组 === 0 ? 0.84 : 腿.位置组 === 1 ? 0.94 : 0.82) * k;
        const 基脚Z = (腿.位置组 === 0 ? 0.56 : 腿.位置组 === 1 ? 0.02 : -0.62) * k;
        const 站跟地 = 获取局部地面高度(基脚X, 基脚Z, 环境);
        目标脚踝X = 基脚X * (1 - d) + (kx + sx * 0.18 * k) * d;
        目标脚踝Y = (站跟地 + 最低点补偿) * (1 - d) + (ky + 0.34 * k) * d;
        目标脚踝Z = 基脚Z * (1 - d) + (kz + (腿.位置组 === 2 ? -0.14 : 0.14) * k) * d;
      } else {
        // --- 六足贴地目标脚踝（待机 / 行走 / 压弯 / 急停 / 攻击 / 眩晕 / 复活落地）---
        const 基脚X =
          this.平滑体X +
          sx * (腿.位置组 === 0 ? 0.84 : 腿.位置组 === 1 ? 0.94 : 0.82) * k;
        const 急停前楔 = 是急停 ? 0.24 * k : 0;
        const 普攻前窜 = 是普攻 ? this.平滑体Z + 0.08 * k : 0;
        const 基脚Z =
          (腿.位置组 === 0 ? 0.56 : 腿.位置组 === 1 ? 0.02 : -0.62) * k +
          急停前楔 +
          普攻前窜;
        const 步长 = 正在爬 ? (腿.位置组 === 2 ? 0.26 : 0.24) * k : 0;
        const 爬脚X =
          基脚X +
          (正在压弯 ? (弯向 * sx > 0 ? -0.12 : 0.10) * 弯度 * k : 0);
        const 爬脚Z = 基脚Z + 摆s * 步长;

        const 爬跟地 = 获取局部地面高度(爬脚X, 爬脚Z, 环境);
        const 爬爪地 = 获取局部地面高度(
          爬脚X + Math.sin(脚掌朝向) * 爪前伸长,
          爬脚Z + Math.cos(脚掌朝向) * 爪前伸长,
          环境
        );
        const 爬地面高 = Math.max(爬跟地, 爬爪地);
        const 爬抬高 = 抬c * (是倒车 ? 0.16 : 0.20) * k;
        const 爬脚Y = 爬地面高 + 最低点补偿 + 爬抬高;

        // --- 直立态目标脚踝（小加速/中加速两只大后脚迈步狂奔，前中四爪抱拳收在胸侧）---
        let 立脚X = 爬脚X;
        let 立脚Y = 爬脚Y;
        let 立脚Z = 爬脚Z;
        let 立地面高 = 爬地面高;

        if (腿.位置组 === 2) {
          const 冲幅 = 是双喷 ? 1.15 : 1.0;
          立脚X = this.平滑体X + sx * (是双脚跑 ? 0.34 - 奔抬 * 0.06 : 0.34) * k;
          立脚Z =
            是吟唱 || 是嘲讽 || 是笑话 || 是庆祝
              ? -0.02 * k
              : 是跳舞
                ? (Math.sin(t * 7.8) * sx > 0 ? 0.22 : -0.08) * k
                : (0.08 + 0.44 * 奔c * 冲幅) * k;

          const 立跟地 = 获取局部地面高度(立脚X, 立脚Z, 环境);
          const 立爪地 = 获取局部地面高度(
            立脚X + Math.sin(脚掌朝向) * 爪前伸长,
            立脚Z + Math.cos(脚掌朝向) * 爪前伸长,
            环境
          );
          立地面高 = Math.max(立跟地, 立爪地);

          const 跃踢高 = 是庆祝
            ? Math.abs(Math.sin(t * 5.2)) * 0.48 * k
            : 是跳舞
              ? Math.max(0, Math.sin(t * 7.8) * sx) * 0.26 * k
              : 是双脚跑
                ? 奔抬 * 0.38 * k * 冲幅
                : 0;
          立脚Y = 立地面高 + 最低点补偿 + 跃踢高;
        } else {
          // 前中四臂：护在胸前/头侧摆臂
          立脚X = kx + sx * (腿.位置组 === 0 ? -0.10 : 0.06) * k;
          立脚Y = ky + (是庆祝 || 是吟唱 ? 0.32 : 0.14 + Math.max(0, 奔s * sx) * 0.14) * k;
          立脚Z = kz + (腿.位置组 === 0 ? 0.32 : 0.28) * k;
          立地面高 = 获取局部地面高度(立脚X, 立脚Z, 环境);
        }

        // 平滑插值混成六足贴地 <-> 直立奔跑
        目标脚踝X = (1 - uS) * 爬脚X + uS * 立脚X;
        目标脚踝Y = (1 - uS) * 爬脚Y + uS * 立脚Y;
        目标脚踝Z = (1 - uS) * 爬脚Z + uS * 立脚Z;
        脚底最高地面 = (1 - uS) * 爬地面高 + uS * 立地面高;

        // 若有飞行态混合，平滑过渡到收腿
        if (fS > 0.001) {
          const 飞脚X = kx - sx * 0.08 * k;
          const 飞脚Y = ky + 0.06 * k;
          const 飞脚Z = kz - (腿.位置组 === 2 ? 0.42 : 0.34) * k;
          目标脚踝X = (1 - fS) * 目标脚踝X + fS * 飞脚X;
          目标脚踝Y = (1 - fS) * 目标脚踝Y + fS * 飞脚Y;
          目标脚踝Z = (1 - fS) * 目标脚踝Z + fS * 飞脚Z;
        }

        // 绝对贴地防穿地保护线（参考蛤蟆）：只要不是飞行或腾空状态，脚底最低点绝不插进路面下
        if (fS < 0.4) {
          目标脚踝Y = Math.max(脚底最高地面 + 最低点补偿, 目标脚踝Y);
        }
      }

      // 6. 把目标脚踝转换到膝枢局部坐标系，实时定向并缩放小腿胫节与脚掌
      _临时四元数.setFromRotationMatrix(_临时矩阵A);
      _临时逆四元数.copy(_临时四元数).invert();

      _临时向量2.set(目标脚踝X - kx, 目标脚踝Y - ky, 目标脚踝Z - kz).applyQuaternion(_临时逆四元数);
      const 落差长 = Math.max(0.14 * k, _临时向量2.length());

      腿.掌垫.position.copy(_临时向量2);
      腿.小腿组.position.copy(_临时向量2).multiplyScalar(0.5);
      _临时向量3.copy(_临时向量2).normalize();
      腿.小腿组.quaternion.setFromUnitVectors(_负Y轴, _临时向量3);
      // 保留粗壮度同时伸长/压缩胫节衔接膝盖和脚踝
      const 拉长比 = Math.max(0.45, Math.min(1.65, 落差长 / 腿.基准小腿长));
      腿.小腿组.scale.set(1, 拉长比, 1);

      // 让脚掌贴合路面或跟随抬脚轻弯
      _临时欧拉.set(脚仰弯曲, 脚掌朝向, 0, 'YXZ');
      _临时模型四元数.setFromEuler(_临时欧拉);
      腿.掌垫.quaternion.copy(_临时逆四元数).multiply(_临时模型四元数);

      if (this.漂移触点组[idx]) {
        const 腿贴地 =
          !是飞天 &&
          !是否腾空 &&
          !是死亡 &&
          !是庆祝 &&
          !是吟唱 &&
          (uS > 0.35 ? 腿.位置组 === 2 && 奔s <= 0.15 : 抬c <= 0.22);
        this.漂移触点组[idx].贴地 = 腿贴地;
      }
    }

    // 攻击月牙轨迹（左/右巨钳重劈金色刀光）
    this.更新攻击轨迹(
      是侧攻,
      攻向,
      攻轨迹进,
      0xeab308,
      0xfef08a,
      1.62 * k,
      0.62 * k,
      0.10
    );

    this.眩晕星环.visible = 是打晕;
    if (是打晕) {
      this.眩晕星环.rotation.y = t * 5.2;
      this.眩晕星环.position.y = (0.42 + Math.sin(t * 7.5) * 0.04) * k;
    }

    const 触发残影 = (是双脚跑 || 是大喷 || 有氨气) && !是死亡 && !是待机 && !重创.激活;
    if (触发残影) {
      this.残影计时 -= dt;
      if (this.残影计时 <= 0) {
        this.残影计时 = 是大喷 || 有氨气 ? 0.045 : 0.078;
        for (const 槽 of this.残影队列) {
          if (槽.存活时间 >= 槽.寿命) {
            this.体枢.updateWorldMatrix(true, false);
            this.体枢.getWorldPosition(_虫临时位);
            this.体枢.getWorldQuaternion(_虫临时旋);
            _虫临时后.set(0, 0, -1).applyQuaternion(_虫临时旋).normalize();
            槽.世界坐标.copy(_虫临时位);
            槽.世界四元数.copy(_虫临时旋);
            槽.存活时间 = 0;
            槽.寿命 = 是大喷 || 有氨气 ? 0.24 : 0.16;
            break;
          }
        }
      }
    }

    for (const 槽 of this.残影队列) {
      if (槽.存活时间 < 槽.寿命) {
        槽.存活时间 += dt;
        const 进 = Math.min(1, 槽.存活时间 / 槽.寿命);
        const 透 = (1 - 进) * 0.30;
        槽.组.visible = 透 > 0.02;
        if (槽.组.visible) {
          _虫临时位.copy(槽.世界坐标).addScaledVector(_虫临时后, 进 * (是大喷 ? 1.8 : 0.8));
          this.模型组.worldToLocal(_虫临时位);
          this.模型组.getWorldQuaternion(_虫临时旋);
          槽.组.position.copy(_虫临时位);
          槽.组.quaternion.copy(_虫临时旋).invert().multiply(槽.世界四元数);
          槽.组.scale.setScalar(1 - 进 * 0.14);
          槽.材质.opacity = 透;
        }
      } else {
        槽.组.visible = false;
      }
    }
  }
}
