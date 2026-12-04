import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  平滑阶跃,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
  _临时模型四元数,
} from '../entityShared.ts';

// ------------------------------------------
// 模块级缓存纹理（SRGBColorSpace）与零分配临时数学对象
// ------------------------------------------
let 缓存蓝石纹理: THREE.CanvasTexture | null = null;
function 获取蓝石纹(): THREE.CanvasTexture | null {
  if (缓存蓝石纹理) return 缓存蓝石纹理;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0.0, '#162d59');
  grad.addColorStop(0.35, '#25529e');
  grad.addColorStop(0.65, '#336fd1');
  grad.addColorStop(1.0, '#12264a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1100; i++) {
    const px = (i * 137 + 29) % 512;
    const py = (i * 211 + 53) % 512;
    const sz = 2 + (i % 4);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(10, 22, 48, 0.32)'
        : i % 3 === 1
          ? 'rgba(125, 211, 252, 0.14)'
          : 'rgba(147, 197, 253, 0.18)';
    ctx.fillRect(px, py, sz, sz);
  }

  ctx.strokeStyle = 'rgba(11, 23, 52, 0.55)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 28; i++) {
    const x0 = (i * 97 + 15) % 480;
    const y0 = (i * 151 + 23) % 480;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + 24 + (i % 20), y0 + ((i % 2 === 0 ? 1 : -1) * (12 + (i % 18))));
    ctx.lineTo(x0 + 48 + (i % 26), y0 + ((i % 3 === 0 ? -1 : 1) * (8 + (i % 14))));
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const x0 = (i * 131 + 40) % 460;
    const y0 = (i * 179 + 30) % 460;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + 18, y0 + (i % 2 === 0 ? 14 : -14));
    ctx.lineTo(x0 + 36, y0 + (i % 2 === 0 ? 6 : -6));
    ctx.stroke();
  }

  缓存蓝石纹理 = new THREE.CanvasTexture(canvas);
  缓存蓝石纹理.wrapS = THREE.RepeatWrapping;
  缓存蓝石纹理.wrapT = THREE.RepeatWrapping;
  缓存蓝石纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蓝石纹理;
}

let 缓存土堆纹理: THREE.CanvasTexture | null = null;
function 获取土堆纹(): THREE.CanvasTexture | null {
  if (缓存土堆纹理) return 缓存土堆纹理;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 140);
  grad.addColorStop(0.0, '#62462a');
  grad.addColorStop(0.55, '#4c351f');
  grad.addColorStop(1.0, '#2c1e12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 520; i++) {
    const px = (i * 89 + 17) % 256;
    const py = (i * 149 + 31) % 256;
    const r = 2 + (i % 5);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(30, 20, 12, 0.45)'
        : i % 3 === 1
          ? 'rgba(136, 102, 64, 0.38)'
          : 'rgba(92, 108, 128, 0.25)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  缓存土堆纹理 = new THREE.CanvasTexture(canvas);
  缓存土堆纹理.wrapS = THREE.RepeatWrapping;
  缓存土堆纹理.wrapT = THREE.RepeatWrapping;
  缓存土堆纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存土堆纹理;
}

function 创建锯齿闪电几何(长度: number, 粗细: number, 折数: number, 摆幅: number, 偏移种子: number): THREE.BufferGeometry {
  const 点表: THREE.Vector3[] = [];
  for (let i = 0; i <= 折数; i++) {
    const u = i / 折数;
    const 衰减 = Math.sin(u * Math.PI);
    const sx = Math.sin(i * 3.7 + 偏移种子) * 摆幅 * 衰减;
    const sz = Math.cos(i * 4.3 + 偏移种子 * 1.7) * 摆幅 * 0.7 * 衰减;
    点表.push(new THREE.Vector3(sx, u * 长度, sz));
  }
  const 曲线 = new THREE.CatmullRomCurve3(点表, false, 'catmullrom', 0.08);
  const 段 = 折数 * 2;
  const 环 = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  const 切 = new THREE.Vector3();
  const 副 = new THREE.Vector3();
  const 侧 = new THREE.Vector3();
  const 参 = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= 段; i++) {
    const u = i / 段;
    const p = 曲线.getPoint(u);
    曲线.getTangent(u, 切).normalize();
    副.copy(参);
    if (Math.abs(切.dot(副)) > 0.9) 副.set(0, 0, 1);
    侧.crossVectors(切, 副).normalize();
    副.crossVectors(侧, 切).normalize();
    const r = 粗细 * (1.0 - u * 0.78);
    for (let j = 0; j <= 环; j++) {
      const a = (j / 环) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      pos.push(p.x + 侧.x * ca + 副.x * sa, p.y + 侧.y * ca + 副.y * sa, p.z + 侧.z * ca + 副.z * sa);
    }
  }
  for (let i = 0; i < 段; i++) {
    for (let j = 0; j < 环; j++) {
      const a = i * (环 + 1) + j;
      const b = a + 环 + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function 创建石龙甲块几何(宽: number, 高: number, 长: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(宽, 高, 长, 2, 2, 2);
  const pos = geo.attributes.position;
  const hw = Math.max(0.01, 宽 * 0.5);
  const hh = Math.max(0.01, 高 * 0.5);
  const hl = Math.max(0.01, 长 * 0.5);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / hw;
    const ny = y / hh;
    const nz = z / hl;
    if (ny > 0.2) x *= 0.84;
    if (Math.abs(nz) > 0.65) {
      x *= 0.88;
      y *= 0.90;
    }
    if (ny > 0.6 && Math.abs(nx) < 0.25) {
      y += 高 * 0.14;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 通用环形放样体生成器（沿骨骼环依次连面并封口，法线朝外）
function 创建放样截面几何(环列: THREE.Vector3[][], 封底 = true, 封顶 = true): THREE.BufferGeometry {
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
      const c = (i + 1) * (边数 + 1) + j;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  if (封底) {
    const 中心 = new THREE.Vector3();
    for (let j = 0; j < 边数; j++) 中心.add(环列[0][j]);
    中心.multiplyScalar(1 / 边数);
    const 心点 = pos.length / 3;
    pos.push(中心.x, 中心.y, 中心.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < 边数; j++) {
      idx.push(心点, (j + 1) % 边数, j);
    }
  }

  if (封顶) {
    const 尾环 = 环列[环数 - 1];
    const 中心 = new THREE.Vector3();
    for (let j = 0; j < 边数; j++) 中心.add(尾环[j]);
    中心.multiplyScalar(1 / 边数);
    const 心点 = pos.length / 3;
    pos.push(中心.x, 中心.y, 中心.z);
    uvs.push(0.5, 1);
    const 尾起 = (环数 - 1) * (边数 + 1);
    for (let j = 0; j < 边数; j++) {
      idx.push(心点, 尾起 + j, 尾起 + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 精雕石龙上颅骨几何：带眼窝凹陷、鼻梁中脊、颧骨外扩、收窄吻部与咬合平底
function 创建龙头颅骨几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 26);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const z = nz < 0 ? nz * 0.36 * k : nz * 0.68 * k;
    const tSnout = Math.max(0, (nz + 0.16) / 1.16);
    const 颧隆 = Math.exp(-Math.pow((nz + 0.24) / 0.36, 2)) * 0.088;
    let halfW = (0.315 - 0.19 * Math.pow(tSnout, 1.32) + 颧隆) * k;

    // 两侧眼窝内收凹陷，让眼眶与眉弓形成真实立体纵深
    const eyeZ = (nz - 0.18) / 0.21;
    const eyeY = (ny - 0.22) / 0.44;
    const eyeDistSq = eyeZ * eyeZ + eyeY * eyeY;
    if (eyeDistSq < 1.0 && Math.abs(nx) > 0.40) {
      const pocket = Math.pow(1.0 - eyeDistSq, 1.25) * ((Math.abs(nx) - 0.40) / 0.60);
      halfW -= pocket * 0.072 * k;
    }

    // 鼻尖略收方硬切面
    if (nz > 0.78) {
      halfW *= 1.0 - ((nz - 0.78) / 0.22) * 0.18;
    }

    let x = nx * halfW;
    if (ny > -0.32 && ny < 0.28 && nz < 0.14) {
      x *= 1.05;
    }

    let y: number;
    if (ny >= 0) {
      const 颅冠 = Math.exp(-Math.pow((nz + 0.16) / 0.48, 2)) * 0.115 * k;
      const 鼻梁基高 = (0.205 - 0.086 * Math.pow(tSnout, 1.15)) * k + 颅冠;
      const 中脊棱 = Math.exp(-Math.pow(nx / 0.26, 2)) * 0.036 * k;
      const 侧阶棱 =
        Math.exp(-Math.pow((Math.abs(nx) - 0.56) / 0.22, 2)) *
        0.022 *
        k *
        (nz > -0.32 && nz < 0.46 ? 1.0 : 0.35);
      y = ny * (鼻梁基高 + 中脊棱 + 侧阶棱);
      if (nz > 0.70) {
        y += Math.pow((nz - 0.70) / 0.30, 1.45) * 0.036 * k;
      }
      // 轻度石雕切面感（压出硬朗棱线，避免像橡皮球）
      if (ny > 0.35 && Math.abs(nx) > 0.32 && Math.abs(nx) < 0.78) {
        y -= 0.010 * k * (1 - Math.abs(Math.abs(nx) - 0.55) / 0.23);
      }
    } else {
      const 腭厚 = (0.066 - 0.022 * tSnout) * k;
      y = ny * 腭厚 - 0.012 * k;
      if (nz > 0.14 && nz < 0.76 && Math.abs(nx) > 0.52) {
        y += Math.sin(((nz - 0.14) / 0.62) * Math.PI) * 0.022 * k;
      }
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 精雕石龙下颌几何（以 下颌枢 为原点，向前延展成 V 形锐棱下巴）
function 创建龙下颌几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 28, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // z 从 -0.06*k（下颌铰链）到 +0.55*k（下巴前尖）
    const z = (0.245 + nz * 0.305) * k;
    const t = Math.max(0, (nz + 1) * 0.5); // 0=后端, 1=下巴尖
    const halfW = (0.265 - 0.165 * Math.pow(t, 1.25)) * k;
    const x = nx * halfW;

    let y: number;
    if (ny >= 0) {
      // 上表面中间微凹作口膛槽，两侧立起作齿龈棱缘
      const 槽凹 = Math.exp(-Math.pow(nx / 0.52, 2)) * 0.026 * k;
      y = ny * (0.036 - 0.012 * t) * k - 槽凹 + 0.012 * k;
    } else {
      // 下方形成厚实石龙下颌龙骨棱，前端略微上勾
      const 尖勾 = Math.pow(t, 2.2) * 0.028 * k;
      const 下棱 = Math.exp(-Math.pow(nx / 0.34, 2)) * 0.022 * k;
      y = ny * (0.095 - 0.026 * t) * k + 尖勾 - 下棱 * 0.45 - 0.010 * k;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 弧形多棱弯曲龙角/獠牙/鬓棘几何（基部在原点沿 +Y 生长并沿 +Z 弧弯）
function 创建弯弧角刺几何(
  底半径: number,
  长: number,
  前弧弯: number,
  侧弧弯: number,
  边数 = 8,
  段数 = 10,
  扁平比 = 1.0
): THREE.BufferGeometry {
  const 环列: THREE.Vector3[][] = [];
  for (let i = 0; i <= 段数; i++) {
    const u = i / 段数;
    const r = Math.max(0.002, 底半径 * Math.pow(1 - u, 1.18) * (1 + 0.12 * Math.sin(u * Math.PI)));
    const cy = u * 长;
    const cz = Math.pow(u, 1.55) * 前弧弯;
    const cx = Math.pow(u, 1.45) * 侧弧弯;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边数; j++) {
      const a = (j / 边数) * Math.PI * 2;
      环.push(new THREE.Vector3(cx + Math.cos(a) * r, cy, cz - Math.sin(a) * r * 扁平比));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// 眉骨棱甲几何（沿着鼻梁->眼眶上沿->眉尾棘脊放样）
function 创建龙眉骨甲几何(k: number, sx: number): THREE.BufferGeometry {
  const 脊线 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx * 0.09 * k, 0.165 * k, 0.42 * k),
    new THREE.Vector3(sx * 0.21 * k, 0.228 * k, 0.28 * k),
    new THREE.Vector3(sx * 0.28 * k, 0.248 * k, 0.10 * k),
    new THREE.Vector3(sx * 0.315 * k, 0.258 * k, -0.08 * k),
    new THREE.Vector3(sx * 0.36 * k, 0.305 * k, -0.27 * k),
  ]);
  const 段 = 14;
  const 边 = 6;
  const 环列: THREE.Vector3[][] = [];
  const 切 = new THREE.Vector3();
  const 侧 = new THREE.Vector3();
  const 上 = new THREE.Vector3();
  const 参上 = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= 段; i++) {
    const u = i / 段;
    const p = 脊线.getPoint(u);
    脊线.getTangent(u, 切).normalize();
    侧.crossVectors(参上, 切).normalize();
    上.crossVectors(切, 侧).normalize();

    const 包络 = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const 尖收 = u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1;
    const rx = (0.022 + 0.044 * 包络) * k * (0.22 + 0.78 * 尖收);
    const ry = (0.018 + 0.034 * 包络) * k * (0.20 + 0.80 * 尖收);

    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边; j++) {
      const a = (j / 边) * Math.PI * 2;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      环.push(new THREE.Vector3(p.x + 侧.x * lx + 上.x * ly, p.y + 侧.y * lx + 上.y * ly, p.z + 侧.z * lx + 上.z * ly));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// 切面斜角颧骨护甲板
function 创建龙颊护板几何(k: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.20 * k, -0.05 * k);
  shape.lineTo(0.18 * k, -0.075 * k);
  shape.lineTo(0.23 * k, 0.02 * k);
  shape.lineTo(0.08 * k, 0.075 * k);
  shape.lineTo(-0.16 * k, 0.085 * k);
  shape.lineTo(-0.25 * k, 0.015 * k);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045 * k,
    bevelEnabled: true,
    bevelThickness: 0.014 * k,
    bevelSize: 0.014 * k,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

// 精雕独角主刃几何（八棱双凹血槽晶体龙角：先略后仰再向前刺出锐利弯弧）
function 创建主独角几何(底半径: number, 长: number): THREE.BufferGeometry {
  const 段数 = 16;
  const 边数 = 8;
  // 8 个截面角度乘子：前后锐脊拉长(+/-Z)，两侧微收扁并雕出凹槽
  const 轮廓系数 = [
    [0.64, 0.0], // +X 侧刃
    [0.52, -0.58], // +X -Z 后凹槽
    [0.0, -1.16], // -Z 后背脊
    [-0.52, -0.58], // -X -Z 后凹槽
    [-0.64, 0.0], // -X 侧刃
    [-0.50, 0.82], // -X +Z 前凹棱
    [0.0, 1.48], // +Z 锋利前刃脊
    [0.50, 0.82], // +X +Z 前凹棱
  ];
  const 环列: THREE.Vector3[][] = [];
  for (let i = 0; i <= 段数; i++) {
    const u = i / 段数;
    const 粗比 = Math.pow(Math.max(0.015, 1 - u), 0.92) * (1 + 0.08 * Math.sin(u * Math.PI));
    const r = 底半径 * 粗比;
    const cy = u * 长;
    const cz = (-0.065 * Math.sin(u * Math.PI * 0.9) + 0.22 * Math.pow(u, 1.8)) * 长 * 0.46;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边数; j++) {
      const [kx, kz] = 轮廓系数[j];
      环.push(new THREE.Vector3(kx * r, cy, cz + kz * r));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// 嵌入独角前刃与侧槽的雷电光脉脊
function 创建独角电脉几何(底半径: number, 长: number): THREE.BufferGeometry {
  const 段数 = 16;
  const 边数 = 4;
  const 环列: THREE.Vector3[][] = [];
  for (let i = 0; i <= 段数; i++) {
    const u = i / 段数;
    const 粗比 = Math.pow(Math.max(0.02, 1 - u), 0.94);
    const r = 底半径 * 粗比;
    const cy = u * 长 * 0.95 + 长 * 0.02;
    const cz = (-0.065 * Math.sin(u * Math.PI * 0.9) + 0.22 * Math.pow(u, 1.8)) * 长 * 0.46 + 1.32 * r;
    const rx = r * 0.20;
    const rz = r * 0.34;
    环列.push([
      new THREE.Vector3(rx, cy, cz),
      new THREE.Vector3(0, cy, cz - rz),
      new THREE.Vector3(-rx, cy, cz),
      new THREE.Vector3(0, cy, cz + rz * 1.15),
    ]);
  }
  return 创建放样截面几何(环列, true, true);
}

// 不规则碎土丘隆起几何（用于环绕半入土龙身的土垄）
function 创建碎土丘几何(宽: number, 高: number, 长: number, 种子: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.5, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * 宽;
    let y = pos.getY(i) * 高;
    let z = pos.getZ(i) * 长;
    if (y < 0) y *= 0.25;
    const 凹凸 = 1.0 + 0.24 * Math.sin(x * 7.1 + z * 5.3 + 种子);
    pos.setXYZ(i, x * 凹凸, y * (0.85 + 0.25 * Math.cos(x * 9 + 种子)), z * 凹凸);
  }
  geo.computeVertexNormals();
  return geo;
}

const 节数 = 10; // 0=龙首, 1..6=石甲躯干, 7..9=石尾
const 护土段数 = 9; // 0..8 节周围环绕半入土的土圈

const _临时A = new THREE.Vector3();
const _临时B = new THREE.Vector3();
const _临时C = new THREE.Vector3();
const _临时前 = new THREE.Vector3();
const _临时右 = new THREE.Vector3();
const _临时上 = new THREE.Vector3();
const _临时局 = new THREE.Vector3();
const _临时后向 = new THREE.Vector3();
const _理想后向 = new THREE.Vector3();
const _垂分 = new THREE.Vector3();
const _头世界位 = new THREE.Vector3();
const _头世界前 = new THREE.Vector3();
const _车后世界 = new THREE.Vector3();
const _临时逆四 = new THREE.Quaternion();
const _车逆四 = new THREE.Quaternion();
const _临时基阵 = new THREE.Matrix4();
const _临时旋四 = new THREE.Quaternion();
const _临时滚四 = new THREE.Quaternion();
const _Z前轴 = new THREE.Vector3(0, 0, 1);
const _Y上轴 = new THREE.Vector3(0, 1, 0);

interface 龙节结构 {
  枢: THREE.Group;
  壳组: THREE.Group;
  电芯环: THREE.Mesh | null;
  半径: number;
  节距: number;
}

interface 龙爪组件 {
  根枢: THREE.Group;
  上腿枢: THREE.Group;
  小腿枢: THREE.Group;
  爪尖组: THREE.Group;
  是左: boolean;
  是前: boolean;
}

interface 环绕土段 {
  左丘: THREE.Mesh;
  右丘: THREE.Mesh;
}

interface 残影槽 {
  组: THREE.Group;
  节列表: THREE.Mesh[];
  角影: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  后移方向: THREE.Vector3;
  初始透明度: number;
  存活时间: number;
  寿命: number;
}

interface 雷电弧槽 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  基角Y: number;
  基角X: number;
  基角Z: number;
  速率: number;
  相位: number;
}

interface 土块粒 {
  网格: THREE.Mesh;
  段索引: number;
  侧向: number;
  高偏: number;
  速: number;
  相位: number;
  尺: number;
}

interface 火花粒 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 电光独龙模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 龙体枢!: THREE.Group;
  private 龙节表: 龙节结构[] = [];

  private 下颌枢!: THREE.Group;
  private 尖角总枢!: THREE.Group;
  private 尖角摆枢!: THREE.Group;
  private 尖角锥!: THREE.Mesh;

  private 龙爪表: 龙爪组件[] = [];

  private 蓝石主材!: THREE.MeshStandardMaterial;
  private 蓝石暗材!: THREE.MeshStandardMaterial;
  private 电光芯材!: THREE.MeshStandardMaterial;
  private 尖角光材!: THREE.MeshStandardMaterial;

  // 非导出特效：半身入土环绕土圈 + 大加速尖角土堆 + 雷光/惊雷 + 电花 + 眩晕环 + 残影
  private 土圈总组!: THREE.Group;
  private 环绕土段表: 环绕土段[] = [];
  private 前破土堆!: THREE.Mesh;
  private 前左破土堆!: THREE.Mesh;
  private 前右破土堆!: THREE.Mesh;
  private 后收土堆!: THREE.Mesh;
  private 土堆组!: THREE.Group;
  private 土堆主包!: THREE.Mesh;
  private 土堆内圈!: THREE.Mesh;
  private 环绕土块群: 土块粒[] = [];

  private 雷电总组!: THREE.Group;
  private 轻雷弧群: 雷电弧槽[] = [];
  private 惊雷柱群: 雷电弧槽[] = [];
  private 惊雷光柱!: THREE.Mesh;
  private 惊雷光柱材!: THREE.MeshBasicMaterial;
  private 惊雷冲击环!: THREE.Mesh;
  private 惊雷环材!: THREE.MeshBasicMaterial;
  private 电花池: 火花粒[] = [];
  private 电花计时 = 0;

  private 眩晕电环!: THREE.Group;
  private 残影队列: 残影槽[] = [];
  private 残影计时 = 0;

  // 真·Follow-the-Leader IK 状态（世界坐标链 & 展示台虚拟世界驾驶状态）
  private readonly 段位: THREE.Vector3[] = Array.from({ length: 节数 }, () => new THREE.Vector3());
  private readonly 世界段位: THREE.Vector3[] = Array.from({ length: 节数 }, () => new THREE.Vector3());
  private readonly 虚段世界: THREE.Vector3[] = Array.from({ length: 节数 }, () => new THREE.Vector3());
  private readonly 段当前四: THREE.Quaternion[] = Array.from({ length: 节数 }, () => new THREE.Quaternion());
  private readonly 段弯角 = new Float32Array(节数);
  private readonly 节距表 = new Float32Array(节数);
  private readonly 段半径表 = new Float32Array(节数);

  private readonly 虚头坐标 = new THREE.Vector3();
  private readonly 虚尾中心 = new THREE.Vector3();
  private readonly 上一车世界坐标 = new THREE.Vector3();
  private 虚头Yaw = 0;
  private 实界IK已初始化 = false;
  private 虚界IK已初始化 = false;
  private 上一虚倒走 = false;

  private 惯性 = new 角色惯性器();
  private 爬行相位 = 0;
  private 钻地进度 = 0;
  private 深钻进度 = 0;
  private 失控旋角 = 0;
  private 尾气挂点!: THREE.Object3D;

  constructor() {
    super('thunderdragon', '电光独龙', '');
    this.参数 = {
      体格大小: 1.0,
      尖角长短: 1.0,
      电光亮度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
      { 键: '尖角长短', 名称: '尖角长短', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '电光亮度', 名称: '电光亮度', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 角倍 = Number(this.参数.尖角长短) || 1.0;
    const 光倍 = Number(this.参数.电光亮度) || 1.0;

    this.龙节表 = [];
    this.龙爪表 = [];
    this.环绕土段表 = [];
    this.环绕土块群 = [];
    this.轻雷弧群 = [];
    this.惊雷柱群 = [];
    this.电花池 = [];
    this.残影队列 = [];
    this.实界IK已初始化 = false;
    this.虚界IK已初始化 = false;
    this.上一虚倒走 = false;
    this.虚头坐标.set(0, 0, 0);
    this.虚尾中心.set(0, 0, 0);
    this.虚头Yaw = 0;
    this.钻地进度 = 0;
    this.深钻进度 = 0;

    const 蓝石纹 = 获取蓝石纹();
    const 土堆纹 = 获取土堆纹();

    this.蓝石主材 = new THREE.MeshStandardMaterial({
      color: 蓝石纹 ? 0xffffff : 0x2563eb,
      ...(蓝石纹 ? { map: 蓝石纹 } : {}),
      roughness: 0.78,
      metalness: 0.14,
    });
    this.蓝石暗材 = new THREE.MeshStandardMaterial({
      color: 0x132240,
      roughness: 0.86,
      metalness: 0.16,
    });
    const 亮蓝石棱材 = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.52,
      metalness: 0.24,
    });
    this.电光芯材 = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35 * 光倍,
      roughness: 0.22,
      metalness: 0.15,
    });
    this.尖角光材 = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15 * 光倍,
      roughness: 0.28,
      metalness: 0.35,
    });
    const 眼白电材 = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const 土堆材 = new THREE.MeshStandardMaterial({
      color: 土堆纹 ? 0xffffff : 0x543c24,
      ...(土堆纹 ? { map: 土堆纹 } : {}),
      roughness: 0.94,
      metalness: 0.04,
    });
    const 碎石块材 = new THREE.MeshStandardMaterial({
      color: 0x3c2e22,
      roughness: 0.92,
      metalness: 0.08,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '电光独龙总枢';
    this.模型组.add(this.总枢);

    this.龙体枢 = new THREE.Group();
    this.龙体枢.name = '电光独龙体枢';
    this.总枢.add(this.龙体枢);

    const 骨距基准 = [0, 0.44, 0.46, 0.45, 0.45, 0.42, 0.39, 0.37, 0.34, 0.32];
    const 半径基准 = [0.36, 0.30, 0.38, 0.36, 0.34, 0.30, 0.26, 0.21, 0.16, 0.11];

    for (let i = 0; i < 节数; i++) {
      this.节距表[i] = 骨距基准[i] * k;
      this.段半径表[i] = 半径基准[i] * k;
    }

    // ====================================================
    // 一、构建 10 节蓝石节肢龙体（0=龙首, 1..6=石甲躯干, 7..9=尾链）
    // ====================================================
    let 累计Z = 1.62 * k;
    for (let i = 0; i < 节数; i++) {
      累计Z -= this.节距表[i];
      const r = this.段半径表[i];

      const 节枢 = new THREE.Group();
      节枢.name = i === 0 ? '龙首节枢' : i >= 7 ? `尾节枢_${i}` : `躯干节枢_${i}`;
      节枢.position.set(0, r * 0.84, 累计Z);

      const 壳组 = new THREE.Group();
      壳组.name = `石甲壳_${i}`;
      节枢.add(壳组);

      let 电芯环: THREE.Mesh | null = null;

      if (i === 0) {
        const 獠牙材 = new THREE.MeshStandardMaterial({
          color: 0xecf8ff,
          emissive: 0x164e63,
          emissiveIntensity: 0.18,
          roughness: 0.26,
          metalness: 0.10,
        });
        const 黑瞳材 = new THREE.MeshStandardMaterial({
          color: 0x050b16,
          roughness: 0.12,
          metalness: 0.45,
        });
        const 眶暗材 = new THREE.MeshStandardMaterial({
          color: 0x0a1326,
          roughness: 0.92,
          metalness: 0.08,
        });

        // 1. 精雕石龙上颅骨（眼窝内收 + 鼻梁中脊 + 颧骨扩宽 + 楔形龙吻）
        const 颅骨 = new THREE.Mesh(创建龙头颅骨几何(k), this.蓝石主材);
        颅骨.position.set(0, 0.02 * k, 0.02 * k);
        颅骨.castShadow = true;
        颅骨.receiveShadow = true;
        壳组.add(颅骨);

        // 2. 鼻梁装甲盾板与后脑三叠冠脊（强化头部层次与粗糙感对比）
        const 鼻梁盾 = new THREE.Mesh(创建弯弧角刺几何(0.082 * k, 0.34 * k, 0.025 * k, 0, 6, 8, 1.35), 亮蓝石棱材);
        鼻梁盾.rotation.x = Math.PI / 2 + 0.22;
        鼻梁盾.scale.set(0.92, 1.0, 0.42);
        鼻梁盾.position.set(0, 0.215 * k, 0.28 * k);
        鼻梁盾.castShadow = true;
        壳组.add(鼻梁盾);

        for (let ci = 0; ci < 3; ci++) {
          const 尺 = 1.0 - ci * 0.16;
          const 冠片 = new THREE.Mesh(创建弯弧角刺几何(0.085 * k * 尺, 0.26 * k * 尺, -0.06 * k, 0, 6, 6, 1.45), ci % 2 === 0 ? this.蓝石暗材 : 亮蓝石棱材);
          冠片.rotation.x = -0.95 - ci * 0.12;
          冠片.scale.set(0.62, 1.0, 1.25);
          冠片.position.set(0, (0.29 - ci * 0.045) * k, (-0.06 - ci * 0.12) * k);
          冠片.castShadow = true;
          壳组.add(冠片);
        }

        // 3. 护颈石甲领环（让头部转动/歪头时与第1节颈部严密衔接）
        const 护颈环 = new THREE.Mesh(new THREE.TorusGeometry(0.28 * k, 0.068 * k, 7, 14, Math.PI * 1.45), this.蓝石暗材);
        护颈环.rotation.z = -Math.PI * 0.225;
        护颈环.position.set(0, 0.02 * k, -0.28 * k);
        壳组.add(护颈环);

        // 4. 上颚内膛与深喉电光核（张嘴咆哮时透出霸气雷喉辉光）
        const 上颚膛 = new THREE.Mesh(new THREE.SphereGeometry(0.18 * k, 14, 10), 眶暗材);
        上颚膛.scale.set(0.95, 0.24, 1.65);
        上颚膛.position.set(0, -0.042 * k, 0.28 * k);
        壳组.add(上颚膛);

        const 喉雷核 = new THREE.Mesh(new THREE.SphereGeometry(0.085 * k, 12, 10), this.电光芯材);
        喉雷核.scale.set(1.05, 0.58, 1.35);
        喉雷核.position.set(0, -0.036 * k, 0.13 * k);
        壳组.add(喉雷核);

        // 5. 左右对称：眉骨战甲、多层次电光龙眼（眶环+虹膜+竖瞳+高光+眼尾电痕）、鼻孔、颧骨盾、鬓棘、上颌利齿
        const 颊板几 = 创建龙颊护板几何(k);
        for (const sx of [-1, 1]) {
          const 眉骨甲 = new THREE.Mesh(创建龙眉骨甲几何(k, sx), this.蓝石暗材);
          眉骨甲.castShadow = true;
          壳组.add(眉骨甲);

          const 眉脊高光 = new THREE.Mesh(创建弯弧角刺几何(0.026 * k, 0.24 * k, -0.04 * k, sx * 0.03 * k, 5, 6, 0.9), 亮蓝石棱材);
          眉脊高光.rotation.x = -1.24;
          眉脊高光.rotation.z = sx * -0.18;
          眉脊高光.position.set(sx * 0.24 * k, 0.245 * k, 0.24 * k);
          壳组.add(眉脊高光);

          // 多层立体龙眼（眼眶深槽 -> 电光虹膜 -> 暗黑竖瞳 -> 晶芒高光）
          const 眼枢 = new THREE.Group();
          眼枢.position.set(sx * 0.235 * k, 0.132 * k, 0.215 * k);
          眼枢.rotation.set(-0.08, sx * 0.92, sx * -0.22);
          壳组.add(眼枢);

          const 眼眶 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * k, 0.017 * k, 8, 16), 眶暗材);
          眼眶.scale.set(1.38, 0.72, 0.85);
          眼枢.add(眼眶);

          const 电虹膜 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 16, 12), this.电光芯材);
          电虹膜.scale.set(1.24, 0.68, 0.70);
          眼枢.add(电虹膜);

          const 竖瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 10, 10), 黑瞳材);
          竖瞳.scale.set(0.24, 0.92, 0.34);
          竖瞳.position.set(0, 0, 0.034 * k);
          眼枢.add(竖瞳);

          const 眸高光 = new THREE.Mesh(new THREE.OctahedronGeometry(0.013 * k, 0), 眼白电材);
          眸高光.position.set(sx * 0.018 * k, 0.014 * k, 0.044 * k);
          眼枢.add(眸高光);

          // 眼尾向后延伸的裂纹电痕
          const 眼尾电纹 = new THREE.Mesh(创建弯弧角刺几何(0.014 * k, 0.22 * k, 0.02 * k, sx * 0.04 * k, 4, 6, 0.7), this.电光芯材);
          眼尾电纹.rotation.x = -Math.PI / 2 - 0.12;
          眼尾电纹.rotation.z = sx * -0.18;
          眼尾电纹.position.set(sx * 0.285 * k, 0.115 * k, 0.10 * k);
          壳组.add(眼尾电纹);

          // 鼻翼喷孔（立体鼻隆 + 鼻孔腔 + 鼻息微电点）
          const 鼻隆 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 10, 8), 亮蓝石棱材);
          鼻隆.scale.set(0.75, 0.68, 1.55);
          鼻隆.position.set(sx * 0.088 * k, 0.098 * k, 0.56 * k);
          鼻隆.rotation.y = sx * 0.22;
          壳组.add(鼻隆);

          const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.020 * k, 8, 8), 眶暗材);
          鼻孔.scale.set(0.62, 0.56, 1.15);
          鼻孔.position.set(sx * 0.104 * k, 0.092 * k, 0.595 * k);
          壳组.add(鼻孔);

          const 鼻息星 = new THREE.Mesh(new THREE.OctahedronGeometry(0.011 * k, 0), this.电光芯材);
          鼻息星.position.set(sx * 0.108 * k, 0.092 * k, 0.605 * k);
          壳组.add(鼻息星);

          // 颧骨护板与双鬓弯刺（取代粗糙圆锥颊刺）
          const 颊护板 = new THREE.Mesh(颊板几, this.蓝石暗材);
          颊护板.position.set(sx * 0.295 * k, 0.015 * k, 0.02 * k);
          颊护板.rotation.y = sx * (Math.PI / 2 - 0.24);
          颊护板.rotation.z = sx * 0.12;
          颊护板.castShadow = true;
          壳组.add(颊护板);

          const 鬓上棘 = new THREE.Mesh(创建弯弧角刺几何(0.068 * k, 0.40 * k, 0.09 * k, sx * 0.06 * k, 7, 10, 1.25), 亮蓝石棱材);
          鬓上棘.rotation.x = -1.18;
          鬓上棘.rotation.z = sx * -0.58;
          鬓上棘.position.set(sx * 0.31 * k, 0.085 * k, -0.06 * k);
          鬓上棘.castShadow = true;
          壳组.add(鬓上棘);

          const 鬓下棘 = new THREE.Mesh(创建弯弧角刺几何(0.050 * k, 0.28 * k, 0.06 * k, sx * 0.04 * k, 6, 8, 1.15), this.蓝石暗材);
          鬓下棘.rotation.x = -1.36;
          鬓下棘.rotation.z = sx * -0.48;
          鬓下棘.position.set(sx * 0.285 * k, -0.025 * k, -0.09 * k);
          壳组.add(鬓下棘);

          // 上颌曲折大犬齿 + 前门牙 + 侧锯齿
          const 上犬齿 = new THREE.Mesh(创建弯弧角刺几何(0.036 * k, 0.145 * k, 0.032 * k, 0, 7, 8, 1.15), 獠牙材);
          上犬齿.rotation.x = Math.PI - 0.12;
          上犬齿.rotation.z = sx * 0.08;
          上犬齿.position.set(sx * 0.128 * k, -0.038 * k, 0.47 * k);
          壳组.add(上犬齿);

          const 上前齿 = new THREE.Mesh(创建弯弧角刺几何(0.021 * k, 0.075 * k, 0.015 * k, 0, 5, 6, 1.0), 獠牙材);
          上前齿.rotation.x = Math.PI - 0.10;
          上前齿.position.set(sx * 0.052 * k, -0.032 * k, 0.61 * k);
          壳组.add(上前齿);

          for (const [tz, ts] of [
            [0.35, 1.0],
            [0.24, 0.85],
          ]) {
            const 侧齿 = new THREE.Mesh(创建弯弧角刺几何(0.022 * k * ts, 0.082 * k * ts, 0.016 * k, 0, 5, 6, 1.0), 獠牙材);
            侧齿.rotation.x = Math.PI - 0.08;
            侧齿.position.set(sx * (0.165 + (0.35 - tz) * 0.28) * k, -0.038 * k, tz * k);
            壳组.add(侧齿);
          }
        }

        // 6. 精雕下颌枢（V 形龙骨下巴 + 电光龙舌 + 弯曲下犬齿 + 下巴双刃棘）
        this.下颌枢 = new THREE.Group();
        this.下颌枢.name = '龙首下颌枢';
        this.下颌枢.position.set(0, -0.08 * k, 0.08 * k);

        const 下巴 = new THREE.Mesh(创建龙下颌几何(k), this.蓝石暗材);
        下巴.castShadow = true;
        this.下颌枢.add(下巴);

        const 下颌前护甲 = new THREE.Mesh(创建弯弧角刺几何(0.075 * k, 0.24 * k, -0.025 * k, 0, 6, 8, 1.4), 亮蓝石棱材);
        下颌前护甲.rotation.x = Math.PI / 2 - 0.14;
        下颌前护甲.scale.set(1.15, 1.0, 0.55);
        下颌前护甲.position.set(0, -0.072 * k, 0.32 * k);
        this.下颌枢.add(下颌前护甲);

        const 电光龙舌 = new THREE.Mesh(new THREE.SphereGeometry(0.11 * k, 12, 8), this.电光芯材);
        电光龙舌.scale.set(0.68, 0.26, 2.05);
        电光龙舌.position.set(0, 0.008 * k, 0.26 * k);
        this.下颌枢.add(电光龙舌);

        for (const sx of [-1, 1]) {
          const 下犬齿 = new THREE.Mesh(创建弯弧角刺几何(0.033 * k, 0.132 * k, -0.028 * k, 0, 7, 8, 1.15), 獠牙材);
          下犬齿.rotation.x = 0.14;
          下犬齿.rotation.z = sx * -0.06;
          下犬齿.position.set(sx * 0.112 * k, 0.015 * k, 0.41 * k);
          this.下颌枢.add(下犬齿);

          const 下门齿 = new THREE.Mesh(创建弯弧角刺几何(0.019 * k, 0.068 * k, -0.012 * k, 0, 5, 6, 1.0), 獠牙材);
          下门齿.rotation.x = 0.22;
          下门齿.position.set(sx * 0.044 * k, 0.014 * k, 0.51 * k);
          this.下颌枢.add(下门齿);

          const 下侧齿 = new THREE.Mesh(创建弯弧角刺几何(0.020 * k, 0.072 * k, -0.012 * k, 0, 5, 6, 1.0), 獠牙材);
          下侧齿.rotation.x = 0.10;
          下侧齿.position.set(sx * 0.155 * k, 0.014 * k, 0.27 * k);
          this.下颌枢.add(下侧齿);

          const 下巴棘 = new THREE.Mesh(创建弯弧角刺几何(0.038 * k, 0.18 * k, 0.035 * k, sx * 0.02 * k, 6, 7, 1.1), this.蓝石主材);
          下巴棘.rotation.x = -Math.PI * 0.66;
          下巴棘.rotation.z = sx * -0.22;
          下巴棘.position.set(sx * 0.08 * k, -0.068 * k, 0.36 * k);
          this.下颌枢.add(下巴棘);
        }
        壳组.add(this.下颌枢);
      } else {
        const 关节球 = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 0), this.蓝石暗材);
        关节球.position.set(0, -0.02 * k, this.节距表[i] * 0.5);
        壳组.add(关节球);

        电芯环 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, r * 0.14, 6, 12), this.电光芯材);
        电芯环.position.set(0, 0, this.节距表[i] * 0.46);
        壳组.add(电芯环);

        const 宽 = r * (i <= 4 ? 2.15 : 1.92);
        const 高 = r * 1.56;
        const 长 = this.节距表[i] * 0.96;
        const 主甲 = new THREE.Mesh(创建石龙甲块几何(宽, 高, 长), i % 2 === 0 ? this.蓝石主材 : 亮蓝石棱材);
        主甲.castShadow = true;
        主甲.receiveShadow = true;
        壳组.add(主甲);

        const 棘高 = (i <= 6 ? 0.34 : 0.26) * (1 - i * 0.03) * k;
        const 背棘 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, 棘高, 4), i % 2 === 1 ? this.尖角光材 : this.蓝石暗材);
        背棘.rotation.x = -0.38;
        背棘.position.set(0, 高 * 0.5 + 棘高 * 0.28, -长 * 0.06);
        背棘.castShadow = true;
        壳组.add(背棘);

        if (i === 2 || i === 4 || i === 6) {
          for (const sx of [-1, 1]) {
            const 侧翼 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.34, r * 1.15, 4), this.蓝石暗材);
            侧翼.rotation.z = sx * -1.25;
            侧翼.rotation.x = -0.45;
            侧翼.position.set(sx * (宽 * 0.48), 0.02 * k, -0.04 * k);
            壳组.add(侧翼);
          }
        }

        if (i === 节数 - 1) {
          const 尾刃 = new THREE.Mesh(new THREE.ConeGeometry(0.13 * k, 0.58 * k, 4), this.尖角光材);
          尾刃.rotation.x = -Math.PI / 2 - 0.14;
          尾刃.scale.set(0.55, 1.0, 1.35);
          尾刃.position.set(0, 0.04 * k, -0.34 * k);
          壳组.add(尾刃);
        }
      }

      this.龙体枢.add(节枢);
      this.段位[i].copy(节枢.position);
      this.龙节表.push({
        枢: 节枢,
        壳组,
        电芯环,
        半径: r,
        节距: this.节距表[i],
      });
    }

    // ====================================================
    // 二、独立挂载的精雕独角尖角（八棱晶体弯刃 + 雷脉芯棱 + 护角爪冠 + 侧翼刃）
    // ====================================================
    this.尖角总枢 = new THREE.Group();
    this.尖角总枢.name = '独龙尖角总枢';
    this.尖角总枢.position.copy(this.龙节表[0].枢.position);
    this.龙体枢.add(this.尖角总枢);

    this.尖角摆枢 = new THREE.Group();
    this.尖角摆枢.name = '独龙尖角摆枢';
    this.尖角摆枢.position.set(0, 0.22 * k, 0.23 * k);
    this.尖角总枢.add(this.尖角摆枢);

    const 角座 = new THREE.Mesh(new THREE.CylinderGeometry(0.135 * k, 0.195 * k, 0.16 * k, 8), this.蓝石暗材);
    角座.position.y = 0.04 * k;
    this.尖角摆枢.add(角座);

    const 角环 = new THREE.Mesh(new THREE.TorusGeometry(0.145 * k, 0.024 * k, 8, 16), this.电光芯材);
    角环.rotation.x = Math.PI / 2;
    角环.position.y = 0.105 * k;
    this.尖角摆枢.add(角环);

    // 4 枚环抱角座的暗石护爪，强化“基座嵌合”立体感
    for (let ci = 0; ci < 4; ci++) {
      const a = (ci * Math.PI) / 2 + Math.PI / 4;
      const 抱爪 = new THREE.Mesh(创建弯弧角刺几何(0.040 * k, 0.22 * k, 0.04 * k, 0, 5, 6, 1.15), this.蓝石暗材);
      抱爪.position.set(Math.sin(a) * 0.145 * k, 0.05 * k, Math.cos(a) * 0.145 * k);
      抱爪.rotation.y = a;
      抱爪.rotation.x = -0.18;
      this.尖角摆枢.add(抱爪);
    }

    const 角长 = 1.12 * k * 角倍;
    this.尖角锥 = new THREE.Mesh(创建主独角几何(0.145 * k, 角长), this.尖角光材);
    this.尖角锥.rotation.x = 0.24;
    this.尖角锥.position.set(0, 0.09 * k, 0.03 * k);
    this.尖角锥.castShadow = true;
    this.尖角摆枢.add(this.尖角锥);

    const 角电脉 = new THREE.Mesh(创建独角电脉几何(0.145 * k, 角长), this.电光芯材);
    角电脉.rotation.x = 0.24;
    角电脉.position.set(0, 0.09 * k, 0.03 * k);
    this.尖角摆枢.add(角电脉);

    for (const sx of [-1, 1]) {
      const 副角 = new THREE.Mesh(创建弯弧角刺几何(0.056 * k, 0.36 * k * 角倍, 0.075 * k, sx * 0.04 * k, 6, 8, 1.35), 亮蓝石棱材);
      副角.rotation.z = sx * -0.48;
      副角.rotation.x = 0.16;
      副角.position.set(sx * 0.135 * k, 0.09 * k, -0.02 * k);
      副角.castShadow = true;
      this.尖角摆枢.add(副角);
    }

    // ====================================================
    // 三、4 条扒地石龙爪（挂在第2、第4节肢躯干两侧）
    // ====================================================
    const 造石龙爪 = (父节: THREE.Group, sx: number, 是前: boolean) => {
      const 根枢 = new THREE.Group();
      根枢.name = `${是前 ? '前' : '后'}${sx > 0 ? '左' : '右'}爪根枢`;
      根枢.position.set(sx * 0.36 * k, -0.06 * k, 0.02 * k);
      父节.add(根枢);

      const 肩石 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13 * k, 0), this.蓝石暗材);
      根枢.add(肩石);

      const 上腿枢 = new THREE.Group();
      上腿枢.name = `${根枢.name}_上腿`;
      根枢.add(上腿枢);

      const 上臂甲 = new THREE.Mesh(new THREE.BoxGeometry(0.14 * k, 0.28 * k, 0.16 * k), this.蓝石主材);
      上臂甲.position.set(sx * 0.06 * k, -0.11 * k, 0);
      上臂甲.rotation.z = sx * 0.38;
      上臂甲.castShadow = true;
      上腿枢.add(上臂甲);

      const 小腿枢 = new THREE.Group();
      小腿枢.name = `${根枢.name}_小腿`;
      小腿枢.position.set(sx * 0.13 * k, -0.22 * k, 0.02 * k);
      上腿枢.add(小腿枢);

      const 腕甲 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * k, 0.20 * k, 0.14 * k), this.蓝石暗材);
      腕甲.position.set(0, -0.08 * k, 0.04 * k);
      腕甲.rotation.x = 0.35;
      小腿枢.add(腕甲);

      const 爪尖组 = new THREE.Group();
      爪尖组.position.set(0, -0.17 * k, 0.10 * k);
      小腿枢.add(爪尖组);
      for (const tx of [-0.055, 0, 0.055]) {
        const 趾 = new THREE.Mesh(new THREE.ConeGeometry(0.032 * k, 0.14 * k, 4), 亮蓝石棱材);
        趾.rotation.x = Math.PI / 2 - 0.15;
        趾.position.set(tx * k, 0, 0.04 * k);
        爪尖组.add(趾);
      }

      this.龙爪表.push({
        根枢,
        上腿枢,
        小腿枢,
        爪尖组,
        是左: sx > 0,
        是前,
      });
    };

    造石龙爪(this.龙节表[2].壳组, 1, true);
    造石龙爪(this.龙节表[2].壳组, -1, true);
    造石龙爪(this.龙节表[4].壳组, 1, false);
    造石龙爪(this.龙节表[4].壳组, -1, false);

    // ====================================================
    // 四、非导出特效：
    //   1) 小加速半入土环绕土圈（前后破土堆 + 沿弯曲龙体两侧贴合的一圈碎土垄 + 翻滚土石块）
    //   2) 大加速全潜入地尖角中央大土堆
    //   3) 雷电弧、惊雷柱、电花、眩晕电星环、残影
    // ====================================================
    this.土圈总组 = new THREE.Group();
    this.土圈总组.name = '半身入土环绕土圈';
    this.土圈总组.visible = false;

    for (let i = 0; i < 护土段数; i++) {
      const r = this.段半径表[i];
      const 段长 = Math.max(0.32 * k, this.节距表[Math.max(1, i)] * 1.72);
      const 土宽 = (0.46 + r * 0.45) * k;
      const 土高 = (0.30 + r * 0.28) * k;
      const 左几 = 创建碎土丘几何(土宽, 土高, 段长, i * 1.7 + 0.5);
      const 右几 = 创建碎土丘几何(土宽, 土高, 段长, i * 2.3 + 3.1);
      const 左丘 = new THREE.Mesh(左几, 土堆材);
      const 右丘 = new THREE.Mesh(右几, i % 2 === 0 ? 土堆材 : 碎石块材);
      左丘.receiveShadow = true;
      右丘.receiveShadow = true;
      左丘.userData.外偏 = r * 1.04 + 0.14 * k;
      右丘.userData.外偏 = r * 1.04 + 0.14 * k;
      this.土圈总组.add(左丘, 右丘);
      this.环绕土段表.push({ 左丘, 右丘 });
    }

    // 前破土堆（三瓣半圆抱住龙头前方）与后收土堆（封闭龙尾入土处，合成严严实实一圈土）
    this.前破土堆 = new THREE.Mesh(创建碎土丘几何(0.84 * k, 0.38 * k, 0.58 * k, 9.2), 土堆材);
    this.前左破土堆 = new THREE.Mesh(创建碎土丘几何(0.56 * k, 0.34 * k, 0.56 * k, 11.4), 碎石块材);
    this.前右破土堆 = new THREE.Mesh(创建碎土丘几何(0.56 * k, 0.34 * k, 0.56 * k, 15.8), 土堆材);
    this.后收土堆 = new THREE.Mesh(创建碎土丘几何(0.74 * k, 0.32 * k, 0.62 * k, 13.7), 碎石块材);
    this.土圈总组.add(this.前破土堆, this.前左破土堆, this.前右破土堆, this.后收土堆);

    const 碎土块几 = new THREE.DodecahedronGeometry(0.13 * k, 0);
    for (let i = 0; i < 20; i++) {
      const 块 = new THREE.Mesh(碎土块几, i % 3 === 0 ? this.蓝石暗材 : i % 2 === 0 ? 土堆材 : 碎石块材);
      this.土圈总组.add(块);
      this.环绕土块群.push({
        网格: 块,
        段索引: i % 护土段数,
        侧向: i % 2 === 0 ? 1 : -1,
        高偏: 0.08 + (i % 4) * 0.04,
        速: 4.5 + (i % 5) * 1.1,
        相位: i * 0.85,
        尺: 0.65 + (i % 4) * 0.24,
      });
    }
    this.标记非导出特效(this.土圈总组);
    this.总枢.add(this.土圈总组);

    // 大加速中央土堆（只露尖角）
    this.土堆组 = new THREE.Group();
    this.土堆组.name = '深钻尖角土堆';
    this.土堆组.visible = false;

    const 土包几 = new THREE.ConeGeometry(1.05 * k, 0.52 * k, 12, 2);
    const tPos = 土包几.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vy = tPos.getY(i);
      const vz = tPos.getZ(i);
      const 凹凸 = 1 + 0.22 * Math.sin(vx * 5.3 + vz * 4.7);
      tPos.setXYZ(i, vx * 凹凸, vy, vz * 1.18 * 凹凸);
    }
    土包几.computeVertexNormals();
    this.土堆主包 = new THREE.Mesh(土包几, 土堆材);
    this.土堆主包.position.y = 0.20 * k;
    this.土堆主包.receiveShadow = true;
    this.土堆组.add(this.土堆主包);

    this.土堆内圈 = new THREE.Mesh(new THREE.TorusGeometry(0.62 * k, 0.18 * k, 7, 14), 碎石块材);
    this.土堆内圈.rotation.x = Math.PI / 2;
    this.土堆内圈.position.y = 0.09 * k;
    this.土堆组.add(this.土堆内圈);

    this.标记非导出特效(this.土堆组);
    this.总枢.add(this.土堆组);

    // 雷电与惊雷总组
    this.雷电总组 = new THREE.Group();
    this.雷电总组.name = '雷电惊雷特效';
    this.雷电总组.visible = false;

    for (let i = 0; i < 6; i++) {
      const 弧几 = 创建锯齿闪电几何(0.95 * k, 0.026 * k, 5, 0.16 * k, i * 1.9);
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 弧 = new THREE.Mesh(弧几, 材);
      const a = (i / 6) * Math.PI * 2;
      弧.rotation.set(0.32 + (i % 2) * 0.25, a, (i % 2 === 0 ? 1 : -1) * 0.36);
      弧.position.set(Math.cos(a) * 0.18 * k, 0.12 * k, Math.sin(a) * 0.18 * k);
      this.雷电总组.add(弧);
      this.轻雷弧群.push({
        网格: 弧,
        材质: 材,
        基角Y: a,
        基角X: 0.35 + (i % 3) * 0.18,
        基角Z: (i % 2 === 0 ? 1 : -1) * 0.32,
        速率: 14 + i * 2.5,
        相位: i * 1.3,
      });
    }

    for (let i = 0; i < 8; i++) {
      const 雷几 = 创建锯齿闪电几何((2.15 + (i % 3) * 0.55) * k, 0.048 * k, 7, 0.34 * k, i * 2.7 + 4.0);
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x7dd3fc : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 雷 = new THREE.Mesh(雷几, 材);
      const a = (i / 8) * Math.PI * 2;
      this.雷电总组.add(雷);
      this.惊雷柱群.push({
        网格: 雷,
        材质: 材,
        基角Y: a,
        基角X: 0.18 + (i % 3) * 0.16,
        基角Z: (i % 2 === 0 ? 1 : -1) * 0.24,
        速率: 22 + i * 3.1,
        相位: i * 0.95,
      });
    }

    this.惊雷光柱材 = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.惊雷光柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * k, 0.24 * k, 2.8 * k, 8, 1, true), this.惊雷光柱材);
    this.惊雷光柱.position.y = 1.35 * k;
    this.雷电总组.add(this.惊雷光柱);

    this.惊雷环材 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.惊雷冲击环 = new THREE.Mesh(new THREE.RingGeometry(0.45 * k, 0.88 * k, 24), this.惊雷环材);
    this.惊雷冲击环.rotation.x = -Math.PI / 2;
    this.惊雷冲击环.position.y = 0.06 * k;
    this.雷电总组.add(this.惊雷冲击环);

    this.标记非导出特效(this.雷电总组);
    this.总枢.add(this.雷电总组);

    const 火花几 = new THREE.OctahedronGeometry(0.065 * k, 0);
    for (let i = 0; i < 16; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(火花几, 材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.电花池.push({
        网格: m,
        材质: 材,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
      });
    }

    this.眩晕电环 = new THREE.Group();
    this.眩晕电环.position.set(0, 0.72 * k, 0.1 * k);
    this.眩晕电环.visible = false;
    const 星几 = new THREE.OctahedronGeometry(0.075 * k, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(星几, this.电光芯材);
      星.position.set(Math.cos(a) * 0.45 * k, 0, Math.sin(a) * 0.45 * k);
      this.眩晕电环.add(星);
    }
    this.标记非导出特效(this.眩晕电环);
    this.龙节表[0].枢.add(this.眩晕电环);

    for (let i = 0; i < 8; i++) {
      const 组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0x60a5fa,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 节列表: THREE.Mesh[] = [];
      for (let s = 0; s < 节数; s++) {
        const 块 =
          s === 0
            ? new THREE.Mesh(创建龙头颅骨几何(k), 材)
            : new THREE.Mesh(new THREE.BoxGeometry(this.段半径表[s] * 1.9, this.段半径表[s] * 1.35, this.段半径表[s] * 1.7), 材);
        组.add(块);
        节列表.push(块);
      }
      const 角影 = new THREE.Mesh(创建主独角几何(0.145 * k, 1.12 * k * 角倍), 材);
      组.add(角影);

      组.visible = false;
      this.标记非导出特效(组);
      this.模型组.add(组);
      this.残影队列.push({
        组,
        节列表,
        角影,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        初始透明度: 0.36,
        存活时间: 99,
        寿命: 0.26,
      });
    }

    // ====================================================
    // 五、尾气挂点与地面漂移触点
    // ====================================================
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.14 * k, -1.9 * k);
    this.龙体枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    this.漂移触点组 = [
      {
        键后缀: 'dragon-front',
        挂点: this.龙节表[2].枢,
        贴地: true,
        宽: 0.42 * k,
        轨色: [0.22, 0.46, 0.78],
        烟色: [0.38, 0.80, 1.0],
        烟起大: 0.32,
        烟终大: 0.85,
        烟频: 22,
        烟浓: 0.48,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      },
      {
        键后缀: 'dragon-tail',
        挂点: this.龙节表[节数 - 1].枢,
        贴地: true,
        宽: 0.30 * k,
        轨色: [0.18, 0.38, 0.68],
        烟色: [0.44, 0.84, 1.0],
        烟起大: 0.26,
        烟终大: 0.72,
        烟频: 18,
        烟浓: 0.44,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      },
    ];
  }

  // 通用零分配关节锥角限位：仅当夹角超过最大弯曲角时贴回锥面，绝不强行把身体扳直
  private 限位后向向量(dir: THREE.Vector3, idealBack: THREE.Vector3, cosMax: number, sinMax: number) {
    const dot = dir.dot(idealBack);
    if (dot < cosMax) {
      _垂分.copy(dir).addScaledVector(idealBack, -dot);
      const lenSq = _垂分.lengthSq();
      if (lenSq < 1e-6) {
        _垂分.set(1, 0, 0);
        if (Math.abs(_垂分.dot(idealBack)) > 0.9) _垂分.set(0, 0, 1);
        _垂分.crossVectors(idealBack, _垂分).normalize();
      } else {
        _垂分.multiplyScalar(1 / Math.sqrt(lenSq));
      }
      dir.copy(idealBack).multiplyScalar(cosMax).addScaledVector(_垂分, sinMax).normalize();
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.max(0.001, Math.min(0.05, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 角倍 = Number(this.参数.尖角长短) || 1.0;
    const 光倍 = Number(this.参数.电光亮度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 纵拉 = 惯性态.纵拉;

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是小喷 = this.当前动作 === '小加速';
    const 是中喷 = this.当前动作 === '中加速';
    const 是大喷 = this.当前动作 === '大加速';
    const 加速中 = 是小喷 || 是中喷 || 是大喷;
    const 是急停 = this.当前动作 === '急停';
    const 是眩晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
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
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = !!环境?.是否腾空 || 是滞空 || (是复活 && 复相 < 0.62);
    const 是赛场驱动 = !!(环境?.车体世界坐标 && 环境?.车体世界四元数);
    const 是倒走状态 = 是倒车 || 有效速度 < -0.5;
    const 动作速度 = 是待机
      ? 0
      : !是赛场驱动 && (是行走 || 是小喷 || 是中喷 || 是大喷 || 是左拐 || 是右拐)
        ? Math.max(24, Math.abs(有效速度))
        : 有效速度;

    if (!是死亡) {
      const 步频 = 是倒走状态
        ? 6.4
        : 是赛场驱动
          ? 动作速度 !== 0
            ? 5.6 + Math.min(45, Math.abs(动作速度)) * 0.24
            : 2.0
          : 加速中
            ? 12.2
            : Math.abs(动作速度) > 0.5 || 是左拐 || 是右拐
              ? 8.2
              : 2.0;
      this.爬行相位 += dt * 步频 * (是倒走状态 ? -1 : 1);
    }

    const 重创 = this.步进重创状态(dt);
    const 攻相01 = 是赛场驱动 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) 攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      else if (攻相01 < 0.72) 攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      else 攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
    }
    const 攻歪包络 = 是侧攻
      ? Math.min(1, 攻蓄力 * 0.25 + Math.sin(Math.min(1, Math.max(0, (攻相01 - 0.14) / 0.66)) * Math.PI) * 1.18)
      : 0;
    this.更新攻击轨迹(是侧攻, 攻向, 攻相01, 0x7dd3fc, 0x38bdf8, 1.48 * k, 0.56 * k, 0.14);

    // ---------------------------------------------------------
    // 1. 钻地深度状态机（地上 -> 小加速全段半身入土 -> 大加速全钻地只露尖角）
    // ---------------------------------------------------------
    const 目标浅钻 = 是否腾空最终 ? 0 : 是大喷 || 是小喷 ? 1.0 : 是中喷 ? 0.68 : 0;
    const 目标深钻 = 是否腾空最终 ? 0 : 是大喷 ? 1.0 : 0;
    const 已首帧 = this.实界IK已初始化 || this.虚界IK已初始化;
    if (!已首帧) {
      this.钻地进度 = 目标浅钻;
      this.深钻进度 = 目标深钻;
    } else {
      const 速率 = 目标浅钻 > this.钻地进度 ? 10.5 : 8.5;
      this.钻地进度 += (目标浅钻 - this.钻地进度) * (1 - Math.exp(-速率 * dt));
      const 深速率 = 目标深钻 > this.深钻进度 ? 9.5 : 8.5;
      this.深钻进度 += (目标深钻 - this.深钻进度) * (1 - Math.exp(-深速率 * dt));
    }
    if (Math.abs(目标浅钻 - this.钻地进度) < 0.002) this.钻地进度 = 目标浅钻;
    if (Math.abs(目标深钻 - this.深钻进度) < 0.002) this.深钻进度 = 目标深钻;

    const 浅钻平滑 = 平滑阶跃(0, 1, this.钻地进度);
    const 深钻平滑 = 平滑阶跃(0, 1, this.深钻进度);
    const 半埋比例 = 浅钻平滑 * (1 - 深钻平滑);

    // ---------------------------------------------------------
    // 2. 龙首领航目标（只有龙头主动转动/摆动，身体被动被扯着跟！）
    // ---------------------------------------------------------
    if (!是失控) this.失控旋角 = 0;
    else this.失控旋角 += dt * 10.5;
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.78) : null;

    let 头局部X = 0;
    let 头局部Z = 1.48 * k + Math.max(-0.22, Math.min(0.28, 纵拉 * 0.18)) * k;
    let 头抬Y = 0;
    let 头主动偏航 = 侧偏 * 0.42;
    let 龙嘴张合 = 0.06;
    let 头仰额外 = 0;

    if (是待机) {
      头抬Y = Math.sin(t * 2.4) * 0.03 * k;
      头局部X = Math.sin(t * 1.4) * 0.04 * k;
      龙嘴张合 = 0.05 + Math.max(0, Math.sin(t * 2.4)) * 0.04;
    } else if (是嘲讽) {
      头抬Y = 0.42 * k + Math.sin(t * 6.5) * 0.06 * k;
      头局部X = Math.sin(t * 5.2) * 0.34 * k;
      头主动偏航 = Math.sin(t * 5.2) * 0.45;
      龙嘴张合 = 0.42 + Math.sin(t * 14) * 0.16;
      头仰额外 = 0.35;
    } else if (是笑话) {
      头抬Y = 0.16 * k + Math.abs(Math.sin(t * 14)) * 0.14 * k;
      头局部X = Math.sin(t * 9) * 0.14 * k;
      龙嘴张合 = 0.52;
    } else if (是跳舞) {
      头抬Y = 0.26 * k + Math.sin(t * 7.2) * 0.12 * k;
      头局部X = Math.sin(t * 3.8) * 0.62 * k;
      头主动偏航 = Math.cos(t * 3.8) * 0.45;
    } else if (是吟唱) {
      头抬Y = 0.72 * k + Math.sin(t * 3.2) * 0.08 * k;
      头局部Z = 1.18 * k;
      头仰额外 = 0.68;
      龙嘴张合 = 0.22;
    } else if (是庆祝) {
      头抬Y = 0.68 * k + Math.sin(t * 9.0) * 0.12 * k;
      头局部X = Math.sin(t * 4.8) * 0.45 * k;
      头主动偏航 = Math.cos(t * 4.8) * 0.38;
      头仰额外 = 0.62;
      龙嘴张合 = 0.58;
    } else if (是滞空) {
      const 浮 = Math.max(0.76, 环境?.飞行高度 ?? 0.96);
      头抬Y = 浮 + Math.sin(t * 5.4) * 0.16 * k;
      头局部X = Math.sin(this.爬行相位) * 0.32 * k;
    } else if (是急停) {
      头抬Y = 0.24 * k;
      头局部Z = 1.24 * k;
      头仰额外 = 0.36;
    } else if (是眩晕) {
      头局部X = Math.sin(t * 7.5) * 0.28 * k;
      头抬Y = 0.18 * k;
      头主动偏航 = Math.cos(t * 7.5) * 0.45;
      龙嘴张合 = 0.28;
    } else if (是失控) {
      头局部X = Math.sin(t * 12) * 0.65 * k;
      头抬Y = 0.28 * k + Math.abs(Math.cos(t * 10)) * 0.22 * k;
      龙嘴张合 = 0.48;
    } else if (是普攻) {
      头局部Z = 1.48 * k - 0.35 * 攻蓄力 * k + 0.72 * 攻出击 * k;
      头抬Y = 0.16 * 攻蓄力 * k + 0.22 * 攻出击 * k;
      龙嘴张合 = 0.65 * 攻出击;
    } else if (是侧攻) {
      // 左右捣乱：先微微蓄力后撤，再把脑袋歪45度、低额俯冲用尖角狠狠顶向目标侧！
      头局部X += 攻向 * (-0.38 * 攻蓄力 + 1.28 * 攻出击) * k;
      头局部Z += (0.14 * 攻出击 - 0.16 * 攻蓄力) * k;
      头主动偏航 += 攻向 * (-0.26 * 攻蓄力 + 0.82 * 攻出击);
      头抬Y = (0.12 * 攻蓄力 - 0.08 * 攻出击) * k;
      头仰额外 = 0.14 * 攻蓄力 - 0.36 * 攻出击;
      龙嘴张合 = 0.48 * 攻出击;
    } else if (是复活) {
      if (复相 < 0.62) {
        const p = 复相 / 0.62;
        头抬Y = !环境 ? Math.sin(p * Math.PI) * 1.45 * k : 0.35 * k * (1 - p);
      } else {
        const p = (复相 - 0.62) / 0.38;
        头抬Y = Math.sin(p * Math.PI) * 0.18 * k;
      }
    } else if (亡态) {
      // 先仰首张嘴嘶吼，再整条龙身砸落翻身侧躺不动
      头抬Y = (0.36 * 亡态.蓄 - 0.16 * 亡态.终倒 + 0.06 * 亡态.弹) * k;
      头局部X = -0.22 * 亡态.蓄 * k;
      头主动偏航 = -0.32 * 亡态.蓄 + 0.28 * 亡态.终倒;
      头仰额外 = 0.44 * 亡态.蓄 - 0.18 * 亡态.终倒;
      龙嘴张合 = 0.56 * 亡态.蓄 + 0.26 * 亡态.终倒;
    } else if (Math.abs(动作速度) > 0.5 || 是左拐 || 是右拐 || 是倒走状态) {
      // 爬行/转弯/倒退/钻行时，龙头主动蛇行探路或倒退反向撑地，身体走出自然S波与起伏
      const 是弯 = 是左拐 || 是右拐 || Math.abs(侧偏) > 0.08;
      const 蛇行幅 = 是大喷 ? 0.08 : 加速中 ? 0.22 : 是倒走状态 ? -0.22 : 是弯 ? 0.22 : 0.42;
      头局部X += Math.sin(this.爬行相位) * 蛇行幅 * k + (是弯 ? 侧偏 * 0.26 * k : 0);
      头局部Z += Math.sin(this.爬行相位 * 2) * (加速中 ? 0.04 : 0.08) * k;
      头主动偏航 = 是倒走状态
        ? -Math.cos(this.爬行相位) * 0.24
        : 侧偏 * (是弯 ? 0.62 : 0.48) + Math.cos(this.爬行相位) * (是弯 ? 0.22 : 0.38);
    }

    if (重创.激活) {
      头局部X += 重创.推向 * 0.78 * 重创.包络 * k;
      头抬Y += 0.26 * 重创.包络 * k;
      龙嘴张合 = 0.62;
    }

    // 蠕动活跃度（待机/急停/腾空/死亡不拱背，爬行/后退/转弯/半钻都有明显上下高低差）
    const 爬行活跃度 =
      是否腾空最终 || 是死亡 || 是待机 || 是急停 || 是眩晕 || 是嘲讽 || 是笑话 || 是跳舞 || 是吟唱 || 是庆祝 || 是复活 || 是攻击
        ? 0
        : Math.min(1, Math.max(是左拐 || 是右拐 || 是倒走状态 ? 0.95 : 0, Math.abs(动作速度) / 10));

    const 计算蠕动抬 = (idx: number) => {
      if (爬行活跃度 <= 0.001 || 深钻平滑 >= 0.99) return 0;
      // 倒退时加大节间相位差与尾部起伏，避免后半段僵直；正向时波从头(0)向尾(9)传
      const 相差 = 是倒走状态 ? 1.12 : 0.88;
      const 拱相位 = this.爬行相位 * 0.95 - idx * 相差;
      const 拱峰 = Math.pow(0.5 + 0.5 * Math.sin(拱相位), 1.5);
      const 地上幅 = 是倒走状态
        ? idx === 0
          ? 0.16
          : idx <= 6
            ? 0.27
            : 0.22
        : idx === 0
          ? 0.13
          : idx <= 6
            ? 0.24
            : 0.17;
      const 半钻幅 = idx === 0 ? 0.04 : 0.075;
      return 爬行活跃度 * (1 - 深钻平滑) * (地上幅 * (1 - 浅钻平滑) + 半钻幅 * 半埋比例) * 拱峰 * k;
    };

    const 计算段基高 = (idx: number) => {
      const 常高 = this.段半径表[idx] * 0.84;
      const 半埋高 = Math.min(常高, 0.026 * k);
      const 深钻高 = -0.22 * k;
      return 常高 * (1 - 浅钻平滑) + 半埋高 * 半埋比例 + 深钻高 * 深钻平滑 + 计算蠕动抬(idx);
    };

    const 头基高 = 计算段基高(0);
    const cosMax = Math.cos(0.62);
    const sinMax = Math.sin(0.62);

    // ---------------------------------------------------------
    // 3. 真·Follow-the-Leader IK 求解
    //    - 赛场内（有车体世界坐标）：限幅拉距保留弯道与蛇行曲线，倒车则由尾领退拉头
    //    - 展示台/工坊（无车体世界坐标）：虚拟世界空间驾驶龙头（倒车由尾领退），逐节拖出曲线与上下起伏
    // ---------------------------------------------------------
    if (环境?.车体世界坐标 && 环境?.车体世界四元数) {
      const carPos = 环境.车体世界坐标;
      const carQuat = 环境.车体世界四元数;
      _车逆四.copy(carQuat).invert();

      const 本地头地高 = 是否腾空最终 ? 0 : 获取局部地面高度(头局部X, 头局部Z, 环境);
      const 本地头Y = 本地头地高 + 头基高 + 头抬Y;
      _头世界位.set(头局部X, 本地头Y, 头局部Z).applyQuaternion(carQuat).add(carPos);

      _头世界前.set(Math.sin(头主动偏航), 0, Math.cos(头主动偏航)).applyQuaternion(carQuat).normalize();
      _车后世界.set(0, 0, -1).applyQuaternion(carQuat).normalize();

      const 需要重置 = !this.实界IK已初始化 || _头世界位.distanceToSquared(this.世界段位[0]) > 42;
      if (需要重置) {
        this.实界IK已初始化 = true;
        this.虚界IK已初始化 = false;
        this.上一车世界坐标.copy(carPos);
        this.世界段位[0].copy(_头世界位);
        for (let i = 1; i < 节数; i++) {
          this.世界段位[i].copy(this.世界段位[i - 1]).addScaledVector(_车后世界, this.节距表[i]);
        }
      } else if (是倒走状态) {
        // 倒车：尾巴领退大幅扫摆，限幅跟随让S波顺着整条龙脊从尾传到颈部与龙头！
        _临时A.subVectors(carPos, this.上一车世界坐标);
        const carMove = _临时A.length();
        const maxPull = Math.min(carMove, 4.6 * dt * k);
        if (carMove > maxPull && carMove > 1e-5) {
          const carryRatio = (carMove - maxPull) / carMove;
          for (let i = 0; i < 节数; i++) {
            this.世界段位[i].addScaledVector(_临时A, carryRatio);
          }
        }
        _临时B.set(1, 0, 0).applyQuaternion(carQuat).normalize();
        const 尾摆 = Math.sin(this.爬行相位) * 0.64 * k;
        _临时C.copy(carPos).addScaledVector(_车后世界, 2.20 * k).addScaledVector(_临时B, 尾摆);
        this.世界段位[节数 - 1].x += (_临时C.x - this.世界段位[节数 - 1].x) * Math.min(1, dt * 16);
        this.世界段位[节数 - 1].z += (_临时C.z - this.世界段位[节数 - 1].z) * Math.min(1, dt * 16);
        const 尾目标高 = 计算段基高(节数 - 1);
        if (环境.获得路面高度 && !是否腾空最终) {
          const 尾地高 = 环境.获得路面高度(this.世界段位[节数 - 1].x, this.世界段位[节数 - 1].z);
          this.世界段位[节数 - 1].y += (尾地高 + 尾目标高 - this.世界段位[节数 - 1].y) * Math.min(1, dt * 18);
        } else {
          _临时局.copy(this.世界段位[节数 - 1]).sub(carPos).applyQuaternion(_车逆四);
          _临时局.y += (尾目标高 - _临时局.y) * Math.min(1, dt * 18);
          this.世界段位[节数 - 1].copy(_临时局).applyQuaternion(carQuat).add(carPos);
        }

        // 尾端摆动朝向（随相位斜向后扫，不强行扳直）
        const 尾导角 = -Math.cos(this.爬行相位) * 0.56;
        const _尾前世界 = _临时C.set(Math.sin(尾导角), 0, Math.cos(尾导角)).applyQuaternion(carQuat).normalize();

        for (let i = 节数 - 2; i >= 0; i--) {
          const 后驱 = this.世界段位[i + 1];
          const 本 = this.世界段位[i];
          const L = this.节距表[i + 1];

          _临时A.subVectors(本, 后驱);
          if (_临时A.lengthSq() < 1e-6) _临时A.copy(_尾前世界);
          else _临时A.normalize();

          if (i === 节数 - 2) {
            _理想后向.copy(_尾前世界);
          } else {
            _理想后向.subVectors(后驱, this.世界段位[i + 2]);
            if (_理想后向.lengthSq() < 1e-6) _理想后向.copy(_尾前世界);
            else _理想后向.normalize();
          }
          this.限位后向向量(_临时A, _理想后向, cosMax, sinMax);
          本.copy(后驱).addScaledVector(_临时A, L);

          const 目标相对高 = 计算段基高(i) + (i === 0 ? 头抬Y : 0);
          if (环境.获得路面高度 && !是否腾空最终) {
            const 世界地高 = 环境.获得路面高度(本.x, 本.z);
            const 目标Y = 世界地高 + 目标相对高;
            本.y += (目标Y - 本.y) * Math.min(1, dt * 18);
          } else {
            _临时局.copy(本).sub(carPos).applyQuaternion(_车逆四);
            _临时局.y += (目标相对高 - _临时局.y) * Math.min(1, dt * 18);
            本.copy(_临时局).applyQuaternion(carQuat).add(carPos);
          }

          _临时A.subVectors(本, 后驱);
          const len = _临时A.length();
          if (len > 1e-5) 本.copy(后驱).addScaledVector(_临时A, L / len);
          else 本.copy(后驱).addScaledVector(_理想后向, L);
        }

        // 只将整条链在纵向贴齐车头前后位置，横向保留尾拉产生的S形扭动（绝不把头硬锁死在车中心线）
        _临时C.subVectors(_头世界位, this.世界段位[0]);
        const 纵向差 = _临时C.dot(_车后世界);
        for (let i = 0; i < 节数; i++) {
          this.世界段位[i].addScaledVector(_车后世界, 纵向差);
          this.世界段位[i].addScaledVector(_临时B, (_临时C.dot(_临时B)) * 0.35);
        }
      } else {
        // 前进/转弯：只沿车体底盘位移做限幅平移（绝不把龙头的左右蛇摆直接加到后节！），让S波和弯道顺着脊柱逐节传下去
        _临时C.subVectors(carPos, this.上一车世界坐标);
        const carMove = _临时C.length();
        const maxPull = Math.min(carMove, 6.4 * dt * k);
        if (carMove > maxPull && carMove > 1e-5) {
          const carryRatio = (carMove - maxPull) / carMove;
          for (let i = 1; i < 节数; i++) {
            this.世界段位[i].addScaledVector(_临时C, carryRatio);
          }
        }
        this.世界段位[0].copy(_头世界位);

        for (let i = 1; i < 节数; i++) {
          const 前 = this.世界段位[i - 1];
          const 本 = this.世界段位[i];
          const L = this.节距表[i];
          const u = i / (节数 - 1);

          _临时A.subVectors(本, 前);
          if (_临时A.lengthSq() < 1e-6) {
            _临时A.copy(_车后世界);
          } else {
            _临时A.normalize();
          }

          if (i === 1) {
            _理想后向.copy(_头世界前).negate();
          } else {
            _理想后向.subVectors(前, this.世界段位[i - 2]);
            if (_理想后向.lengthSq() < 1e-6) _理想后向.copy(_车后世界);
            else _理想后向.normalize();
          }
          this.限位后向向量(_临时A, _理想后向, cosMax, sinMax);
          本.copy(前).addScaledVector(_临时A, L);

          let 动作抬i = 0;
          if (是庆祝) 动作抬i = (1 - u) * 0.56 * k + Math.sin(u * Math.PI * 2 + t * 8) * 0.14 * k;
          else if (是滞空) 动作抬i = Math.max(0.76, 环境.飞行高度 ?? 0.96) + Math.sin(t * 5.4 - u * 3.2) * 0.16 * k;
          else if (是吟唱) 动作抬i = Math.max(0, 1 - u * 1.8) * 0.62 * k;
          else if (是复活 && 复相 < 0.62) 动作抬i = 头抬Y * Math.max(0, 1 - u * 0.35);
          else if (亡态) 动作抬i = (0.18 * 亡态.蓄 * Math.max(0, 1 - u * 1.4) - (0.14 + u * 0.06) * 亡态.终倒) * k;

          const 目标相对高 = 计算段基高(i) + 动作抬i;
          if (环境.获得路面高度 && !是否腾空最终) {
            const 世界地高 = 环境.获得路面高度(本.x, 本.z);
            const 目标Y = 世界地高 + 目标相对高;
            本.y += (目标Y - 本.y) * Math.min(1, dt * 18);
          } else {
            _临时局.copy(本).sub(carPos).applyQuaternion(_车逆四);
            _临时局.y += (目标相对高 - _临时局.y) * Math.min(1, dt * 18);
            本.copy(_临时局).applyQuaternion(carQuat).add(carPos);
          }

          _临时A.subVectors(本, 前);
          const len = _临时A.length();
          if (len > 1e-5) 本.copy(前).addScaledVector(_临时A, L / len);
          else 本.copy(前).addScaledVector(_理想后向, L);
        }
      }

      this.上一车世界坐标.copy(carPos);

      // 将世界段位映射回模型组局部坐标供渲染
      for (let i = 0; i < 节数; i++) {
        this.段位[i].copy(this.世界段位[i]).sub(carPos).applyQuaternion(_车逆四);
      }
    } else {
      // ---------------------------------------------------------
      // 展示台 / 工坊模式：虚拟世界空间 Follow-the-Leader IK
      // - 前进/转弯：以真实爬行速率(4.2~5.4 m/s)推进龙头，1..9 节被扯出清晰S波与弯道滞后
      // - 倒车：尾巴领退摆动，8..0 节被尾巴逐节往后扯并伴随尾->头高低拱波
      // ---------------------------------------------------------
      const 展示台拐弯 = 是左拐 || 是右拐 || Math.abs(转向角) > 0.05;
      let vSim = 0;
      let omegaSim = 0;

      if (是待机 || 是急停 || 是死亡 || 是眩晕 || 是嘲讽 || 是笑话 || 是跳舞 || 是吟唱 || 是庆祝 || 是复活 || 是攻击) {
        vSim = 0;
        omegaSim = 0;
      } else if (展示台拐弯) {
        vSim = 4.2 * k;
        omegaSim = 侧偏 * 2.45;
      } else if (是倒走状态) {
        vSim = 4.6 * k;
        omegaSim = 0;
      } else if (加速中) {
        vSim = (是大喷 ? 7.2 : 是中喷 ? 6.0 : 5.0) * k;
        omegaSim = 0;
      } else {
        vSim = 4.8 * k;
        omegaSim = 0;
      }

      if (!this.虚界IK已初始化) {
        this.虚界IK已初始化 = true;
        this.实界IK已初始化 = false;
        this.上一虚倒走 = 是倒走状态;
        this.虚头坐标.set(0, 0, 0);
        this.虚头Yaw = 0;
        this.虚段世界[0].set(头局部X, 头基高 + 头抬Y, 头局部Z - 1.48 * k);
        for (let i = 1; i < 节数; i++) {
          this.虚段世界[i].set(0, 计算段基高(i), this.虚段世界[i - 1].z - this.节距表[i]);
        }
        this.虚尾中心.copy(this.虚段世界[节数 - 1]);
      } else if (是倒走状态) {
        const sinH = Math.sin(this.虚头Yaw);
        const cosH = Math.cos(this.虚头Yaw);
        if (!this.上一虚倒走) {
          this.上一虚倒走 = true;
          this.虚尾中心.copy(this.虚段世界[节数 - 1]);
        }
        // 尾巴大幅摆动领退，加长波长让整条躯干到颈部都跟着蜿蜒柔顺后退！
        this.虚尾中心.x -= sinH * vSim * dt;
        this.虚尾中心.z -= cosH * vSim * dt;

        const 尾摆 = Math.sin(this.爬行相位) * 0.68 * k;
        const 尾Y = 计算段基高(节数 - 1);
        this.虚段世界[节数 - 1].x = this.虚尾中心.x + cosH * 尾摆;
        this.虚段世界[节数 - 1].z = this.虚尾中心.z - sinH * 尾摆;
        this.虚段世界[节数 - 1].y += (尾Y - this.虚段世界[节数 - 1].y) * Math.min(1, dt * 18);

        _车后世界.set(-sinH, 0, -cosH).normalize();
        const 尾前向 = _临时B.set(
          Math.sin(this.虚头Yaw - Math.cos(this.爬行相位) * 0.58),
          0,
          Math.cos(this.虚头Yaw - Math.cos(this.爬行相位) * 0.58)
        ).normalize();

        for (let i = 节数 - 2; i >= 0; i--) {
          const 后驱 = this.虚段世界[i + 1];
          const 本 = this.虚段世界[i];
          const L = this.节距表[i + 1];

          _临时A.subVectors(本, 后驱);
          if (_临时A.lengthSq() < 1e-6) _临时A.copy(尾前向);
          else _临时A.normalize();

          if (i === 节数 - 2) {
            _理想后向.copy(尾前向);
          } else {
            _理想后向.subVectors(后驱, this.虚段世界[i + 2]);
            if (_理想后向.lengthSq() < 1e-6) _理想后向.copy(尾前向);
            else _理想后向.normalize();
          }
          this.限位后向向量(_临时A, _理想后向, cosMax, sinMax);
          本.copy(后驱).addScaledVector(_临时A, L);

          // 倒退时前段（龙头/前躯）也会微幅反向撑地摆动，避免前半截僵直
          if (i <= 2) {
            const 前撑 = -Math.cos(this.爬行相位) * 0.35 * k * dt * (3 - i);
            本.x += cosH * 前撑;
            本.z -= sinH * 前撑;
          }

          const 目标Yi = 计算段基高(i);
          本.y += (目标Yi - 本.y) * Math.min(1, dt * 18);

          _临时A.subVectors(本, 后驱);
          const len = _临时A.length();
          if (len > 1e-5) 本.copy(后驱).addScaledVector(_临时A, L / len);
          else 本.copy(后驱).addScaledVector(_理想后向, L);
        }

        // 展示台参考中心保持在龙体前后端居中线附近，让龙头和尾巴都能在圆台上自由摆动
        this.虚头坐标.set(
          this.虚尾中心.x + sinH * 3.48 * k,
          0,
          this.虚尾中心.z + cosH * 3.48 * k
        );
      } else {
        if (this.上一虚倒走) {
          this.上一虚倒走 = false;
          this.虚头坐标.x = this.虚段世界[0].x;
          this.虚头坐标.z = this.虚段世界[0].z;
        }
        // 仅推进虚拟龙头！第 1..9 节绝不跟随旋转或平移！
        this.虚头Yaw += omegaSim * dt;
        const sinH = Math.sin(this.虚头Yaw);
        const cosH = Math.cos(this.虚头Yaw);
        this.虚头坐标.x += sinH * vSim * dt;
        this.虚头坐标.z += cosH * vSim * dt;

        const 头前移Z = 头局部Z - 1.48 * k;
        const 龙头Y = 头基高 + 头抬Y;
        this.虚段世界[0].set(
          this.虚头坐标.x + cosH * 头局部X + sinH * 头前移Z,
          龙头Y,
          this.虚头坐标.z - sinH * 头局部X + cosH * 头前移Z
        );

        _头世界前.set(
          Math.sin(this.虚头Yaw + 头主动偏航),
          0,
          Math.cos(this.虚头Yaw + 头主动偏航)
        ).normalize();
        _车后世界.set(-sinH, 0, -cosH).normalize();

        for (let i = 1; i < 节数; i++) {
          const 前 = this.虚段世界[i - 1];
          const 本 = this.虚段世界[i];
          const L = this.节距表[i];
          const u = i / (节数 - 1);

          _临时A.subVectors(本, 前);
          if (_临时A.lengthSq() < 1e-6) {
            _临时A.copy(_车后世界);
          } else {
            _临时A.normalize();
          }

          if (i === 1) {
            _理想后向.copy(_头世界前).negate();
          } else {
            _理想后向.subVectors(前, this.虚段世界[i - 2]);
            if (_理想后向.lengthSq() < 1e-6) _理想后向.copy(_车后世界);
            else _理想后向.normalize();
          }
          this.限位后向向量(_临时A, _理想后向, cosMax, sinMax);
          本.copy(前).addScaledVector(_临时A, L);

          let 动作抬i = 0;
          if (是庆祝) 动作抬i = (1 - u) * 0.56 * k + Math.sin(u * Math.PI * 2 + t * 8) * 0.14 * k;
          else if (是滞空) 动作抬i = Math.max(0.76, 环境?.飞行高度 ?? 0.96) + Math.sin(t * 5.4 - u * 3.2) * 0.16 * k;
          else if (是吟唱) 动作抬i = Math.max(0, 1 - u * 1.8) * 0.62 * k;
          else if (是复活 && 复相 < 0.62) 动作抬i = 头抬Y * Math.max(0, 1 - u * 0.35);
          else if (亡态) 动作抬i = (0.18 * 亡态.蓄 * Math.max(0, 1 - u * 1.4) - (0.14 + u * 0.06) * 亡态.终倒) * k;

          const 目标Yi = 计算段基高(i) + 动作抬i;
          本.y += (目标Yi - 本.y) * Math.min(1, dt * 18);

          _临时A.subVectors(本, 前);
          const len = _临时A.length();
          if (len > 1e-5) 本.copy(前).addScaledVector(_临时A, L / len);
          else 本.copy(前).addScaledVector(_理想后向, L);
        }
      }

      // 每帧（含第 0 帧）将虚拟世界坐标系对齐回展示台中心 (0, 0, +1.48*k) 供预览
      const sinH = Math.sin(this.虚头Yaw);
      const cosH = Math.cos(this.虚头Yaw);
      for (let i = 0; i < 节数; i++) {
        const dx = this.虚段世界[i].x - this.虚头坐标.x;
        const dz = this.虚段世界[i].z - this.虚头坐标.z;
        this.段位[i].set(
          dx * cosH - dz * sinH,
          this.虚段世界[i].y,
          dx * sinH + dz * cosH + 1.48 * k
        );
      }
    }

    // 计算每节自身弯曲度（用于局部真实离心倾角：拐到哪一节，哪一节才侧倾！）
    for (let i = 1; i < 节数 - 1; i++) {
      _临时A.subVectors(this.段位[i - 1], this.段位[i]);
      _临时B.subVectors(this.段位[i], this.段位[i + 1]);
      const lA = _临时A.length();
      const lB = _临时B.length();
      if (lA > 1e-4 && lB > 1e-4) {
        _临时A.multiplyScalar(1 / lA);
        _临时B.multiplyScalar(1 / lB);
        _临时C.crossVectors(_临时B, _临时A);
        this.段弯角[i] = Math.max(-0.55, Math.min(0.55, _临时C.y * 1.45));
      } else {
        this.段弯角[i] = 0;
      }
    }
    this.段弯角[0] = 头主动偏航 * 0.45;
    this.段弯角[节数 - 1] = this.段弯角[节数 - 2] * 0.7;

    // ---------------------------------------------------------
    // 4. 应用龙体 10 节姿态四元数、半入土腹压/深钻隐体缩放、龙爪步态
    // ---------------------------------------------------------
    for (let i = 0; i < 节数; i++) {
      const 节 = this.龙节表[i];
      节.枢.position.copy(this.段位[i]);

      if (i === 0) {
        if (是倒走状态) {
          // 倒车时龙头顺着颈段弯势自然摆动并微微低颌发力，绝不和扭曲的颈部硬顶
          _临时A.subVectors(this.段位[0], this.段位[1]);
          if (_临时A.lengthSq() > 1e-5) _临时A.normalize();
          else _临时A.set(0, 0, 1);
          _临时前.set(
            _临时A.x * 0.65 + Math.sin(头主动偏航) * 0.35,
            _临时A.y * 0.55 - 0.08,
            _临时A.z * 0.65 + Math.cos(头主动偏航) * 0.35
          ).normalize();
        } else {
          const 颈俯仰 = (this.段位[0].y - this.段位[1].y) * 0.45;
          _临时前.set(Math.sin(头主动偏航), 头仰额外 + 颈俯仰 - 浅钻平滑 * 0.24, Math.cos(头主动偏航)).normalize();
        }
      } else {
        _临时前.subVectors(this.段位[i - 1], this.段位[i]);
        if (_临时前.lengthSq() < 1e-5) _临时前.set(0, 0, 1);
        else _临时前.normalize();
      }

      _临时上.copy(_Y上轴);
      _临时右.crossVectors(_临时上, _临时前);
      if (_临时右.lengthSq() < 1e-5) _临时右.set(1, 0, 0);
      else _临时右.normalize();
      _临时上.crossVectors(_临时前, _临时右).normalize();

      _临时基阵.makeBasis(_临时右, _临时上, _临时前);
      _临时旋四.setFromRotationMatrix(_临时基阵);

      // 左右捣乱动作：脑袋歪 45 度(-攻向*PI/4)用尖角狠顶目标侧，颈部第1/2节顺势扭转过渡
      const 节比 = i / (节数 - 1);
      const 歪头滚角 = i === 0 ? -攻向 * (Math.PI / 4) * 攻歪包络 : i === 1 ? -攻向 * (Math.PI / 4) * 攻歪包络 * 0.35 : i === 2 ? -攻向 * (Math.PI / 4) * 攻歪包络 * 0.14 : 0;
      const 亡侧滚角 = 亡态 ? -0.18 * 亡态.蓄 + (Math.PI * 0.44 - 节比 * 0.22) * 亡态.终倒 : 0;
      const 侧滚角 = -this.段弯角[i] * 0.45 + 歪头滚角 + 亡侧滚角 + (是失控 ? this.失控旋角 * 0.6 : 0);
      _临时滚四.setFromAxisAngle(_Z前轴, 侧滚角);
      _临时旋四.multiply(_临时滚四);

      this.段当前四[i].copy(_临时旋四);
      节.枢.quaternion.copy(_临时旋四);

      // 小加速半入土压低腹底不穿出薄底盘；大加速深钻进土中彻底隐藏龙体只留尖角
      const 半埋压扁Y = 1.0 - 半埋比例 * 0.44;
      const 深钻压扁Y = Math.max(0.0001, (1.0 - 深钻平滑) * 半埋压扁Y);
      const 横缩 = 1.0 - 深钻平滑 * 0.38;
      节.壳组.visible = 深钻压扁Y > 0.025;
      节.壳组.scale.set(横缩, 深钻压扁Y, 横缩);

      if (节.电芯环) {
        const 亮脉冲 = (亡态 ? 0.15 + 0.80 * (1 - 亡态.倒) : 加速中 ? 1.85 + Math.sin(t * 24 - i) * 0.5 : 0.95 + Math.sin(t * 4 - i * 0.6) * 0.25) * 光倍;
        节.电芯环.scale.setScalar(0.95 + Math.sin(t * 8 - i) * 0.06 * (亡态 ? 1 - 亡态.倒 : 1));
        if (i === 1) this.电光芯材.emissiveIntensity = 亮脉冲;
      }
    }

    if (this.下颌枢) {
      this.下颌枢.rotation.x = 龙嘴张合;
    }

    // 尖角总枢：紧随龙头方位，永不缩水（左右攻击时前倾用角顶，大加速时从土堆中心刺出！）
    this.尖角总枢.position.copy(this.段位[0]);
    this.尖角总枢.quaternion.copy(this.段当前四[0]);
    this.尖角摆枢.rotation.x = 深钻平滑 * 0.26 + (是侧攻 ? 攻出击 * 0.42 : 0);
    const 角亮 = (亡态 ? 0.15 + 0.85 * (1 - 亡态.倒) : 是大喷 ? 2.4 + Math.sin(t * 30) * 0.6 : 加速中 || 是攻击 ? 1.75 : 1.0) * 光倍;
    this.尖角光材.emissiveIntensity = 角亮;

    // 4 条石龙爪步态（地面爬行摆动；半入土/深钻/腾空时收拢；死亡时蹬空后软摊）
    const 爪收拢 = Math.max(浅钻平滑, 是否腾空最终 ? 0.65 : 0);
    const 爬行摆 = 动作速度 !== 0 && !是待机 && !是死亡 && !是急停 ? (是倒走状态 ? 1.18 : 1.0) : 0.08;
    const 亡爪蓄 = 亡态 ? 亡态.蓄 : 0;
    const 亡爪倒 = 亡态 ? 亡态.终倒 : 0;
    for (const 爪 of this.龙爪表) {
      const sx = 爪.是左 ? 1 : -1;
      const 相 = this.爬行相位 + (爪.是前 ? 0 : Math.PI) + (爪.是左 ? 0 : Math.PI);
      const 步摆 = Math.sin(相) * 0.56 * 爬行摆 * (1 - 爪收拢);
      const 抬脚 = Math.max(0, Math.cos(相)) * 0.42 * 爬行摆 * (1 - 爪收拢);

      爪.上腿枢.rotation.x = 步摆 + 爪收拢 * 0.95 - 0.35 * 亡爪蓄 + 0.45 * 亡爪倒;
      爪.上腿枢.rotation.z = sx * (-0.15 + 抬脚 * 0.55 - 爪收拢 * 0.65 - 0.28 * 亡爪蓄 + 0.72 * 亡爪倒);
      爪.小腿枢.rotation.x = -0.25 - 抬脚 * 0.55 + 爪收拢 * 0.72 + 0.48 * 亡爪蓄 - 0.32 * 亡爪倒;
    }

    // ---------------------------------------------------------
    // 5. 土圈（小加速身体周围一圈土）& 土堆（大加速全钻入地只露尖角土堆）
    // ---------------------------------------------------------
    const 角地高 = 是否腾空最终 ? 0 : 获取局部地面高度(this.段位[0].x, this.段位[0].z, 环境);
    const 处于半钻土圈 = 浅钻平滑 > 0.08 && 深钻平滑 < 0.92 && !是否腾空最终 && !是死亡;

    if (处于半钻土圈) {
      this.土圈总组.visible = true;
      const 土圈显度 = 浅钻平滑 * (1 - 深钻平滑 * 0.85);

      // 沿 0..7 节弯曲脊柱两侧放置贴地碎土垄，形成围绕半身入土石龙的完整一圈土！
      for (let i = 0; i < 护土段数; i++) {
        const 土对 = this.环绕土段表[i];
        const 位 = this.段位[i];
        const 地高i = 获取局部地面高度(位.x, 位.z, 环境);

        if (i === 0) {
          _临时前.subVectors(this.段位[0], this.段位[1]);
        } else {
          _临时前.subVectors(this.段位[i - 1], this.段位[i]);
        }
        _临时前.y = 0;
        if (_临时前.lengthSq() < 1e-5) _临时前.set(0, 0, 1);
        else _临时前.normalize();
        const yaw = Math.atan2(_临时前.x, _临时前.z);
        // 左(+X_local)法线 = (cos, 0, -sin) 实际上是 cross((0,1,0), fwd) = (fwd.z, 0, -fwd.x)
        const lx = _临时前.z;
        const lz = -_临时前.x;
        const 外偏 = (土对.左丘.userData.外偏 as number) || 0.48 * k;
        const 隆起尺 = 土圈显度 * (0.85 + 0.12 * Math.sin(t * 20 + i));

        土对.左丘.position.set(位.x + lx * 外偏, 地高i + 0.04 * k, 位.z + lz * 外偏);
        土对.左丘.rotation.set(0, yaw, 0);
        土对.左丘.scale.set(隆起尺, 隆起尺, 隆起尺);

        土对.右丘.position.set(位.x - lx * 外偏, 地高i + 0.04 * k, 位.z - lz * 外偏);
        土对.右丘.rotation.set(0, yaw, 0);
        土对.右丘.scale.set(隆起尺, 隆起尺, 隆起尺);
      }

      // 前破土堆三瓣半圆抱住龙头前方，后收土堆封住尾端入土口，合成严严实实一圈土
      _临时前.set(0, 0, 1).applyQuaternion(this.段当前四[0]);
      _临时前.y = 0;
      if (_临时前.lengthSq() < 1e-5) _临时前.set(0, 0, 1);
      else _临时前.normalize();
      const 头yaw = Math.atan2(_临时前.x, _临时前.z);
      const 头lx = _临时前.z;
      const 头lz = -_临时前.x;
      const 前堆尺 = 土圈显度 * (0.94 + Math.sin(t * 24) * 0.06);
      this.前破土堆.position.set(this.段位[0].x + _临时前.x * 0.46 * k, 角地高 + 0.05 * k, this.段位[0].z + _临时前.z * 0.46 * k);
      this.前破土堆.rotation.set(0, 头yaw, 0);
      this.前破土堆.scale.setScalar(前堆尺);

      this.前左破土堆.position.set(
        this.段位[0].x + _临时前.x * 0.28 * k + 头lx * 0.38 * k,
        角地高 + 0.04 * k,
        this.段位[0].z + _临时前.z * 0.28 * k + 头lz * 0.38 * k
      );
      this.前左破土堆.rotation.set(0, 头yaw + 0.48, 0);
      this.前左破土堆.scale.setScalar(前堆尺);

      this.前右破土堆.position.set(
        this.段位[0].x + _临时前.x * 0.28 * k - 头lx * 0.38 * k,
        角地高 + 0.04 * k,
        this.段位[0].z + _临时前.z * 0.28 * k - 头lz * 0.38 * k
      );
      this.前右破土堆.rotation.set(0, 头yaw - 0.48, 0);
      this.前右破土堆.scale.setScalar(前堆尺);

      const 尾位 = this.段位[护土段数 - 1];
      const 尾地高 = 获取局部地面高度(尾位.x, 尾位.z, 环境);
      _临时B.subVectors(this.段位[护土段数 - 2], 尾位);
      _临时B.y = 0;
      if (_临时B.lengthSq() < 1e-5) _临时B.set(0, 0, 1);
      else _临时B.normalize();
      this.后收土堆.position.set(尾位.x - _临时B.x * 0.30 * k, 尾地高 + 0.04 * k, 尾位.z - _临时B.z * 0.30 * k);
      this.后收土堆.rotation.set(0, Math.atan2(_临时B.x, _临时B.z), 0);
      this.后收土堆.scale.setScalar(土圈显度);

      // 沿整圈土堆周边翻滚跳动的碎土石块
      for (const 块 of this.环绕土块群) {
        const 位 = this.段位[块.段索引];
        const 地 = 获取局部地面高度(位.x, 位.z, 环境);
        if (块.段索引 === 0) _临时前.subVectors(this.段位[0], this.段位[1]);
        else _临时前.subVectors(this.段位[块.段索引 - 1], 位);
        _临时前.y = 0;
        if (_临时前.lengthSq() < 1e-5) _临时前.set(0, 0, 1);
        else _临时前.normalize();
        const lx = _临时前.z;
        const lz = -_临时前.x;
        const 外 = (this.段半径表[块.段索引] * 1.12 + 0.16 * k) * 块.侧向;
        const 跳 = Math.abs(Math.sin(t * 块.速 + 块.相位));
        块.网格.position.set(
          位.x + lx * 外 + Math.sin(t * 4 + 块.相位) * 0.08 * k,
          地 + (块.高偏 + 跳 * 0.18) * k,
          位.z + lz * 外 + Math.cos(t * 4 + 块.相位) * 0.08 * k
        );
        块.网格.rotation.set(t * 5 + 块.相位, t * 4, 0);
        块.网格.scale.setScalar(块.尺 * 土圈显度);
      }
    } else {
      this.土圈总组.visible = false;
    }

    // 计算尖角底部贴地中心（供大加速土堆与惊雷对齐在尖角脚下）
    _临时局.set(0, 0, 0.34 * k).applyQuaternion(this.段当前四[0]);
    const 角脚X = this.段位[0].x + _临时局.x;
    const 角脚Z = this.段位[0].z + _临时局.z;
    const 角脚地高 = 是否腾空最终 ? 0 : 获取局部地面高度(角脚X, 角脚Z, 环境);

    // 大加速：全钻地时尖角下方的大土堆
    if (深钻平滑 > 0.15 && !是否腾空最终 && !是死亡) {
      this.土堆组.visible = true;
      this.土堆组.position.set(角脚X, 角脚地高, 角脚Z);
      _临时前.set(0, 0, 1).applyQuaternion(this.段当前四[0]);
      _临时前.y = 0;
      if (_临时前.lengthSq() > 1e-5) {
        _临时前.normalize();
        this.土堆组.rotation.y = Math.atan2(_临时前.x, _临时前.z);
      }
      const 堆尺 = 0.72 + 0.56 * 深钻平滑 + Math.sin(t * 22) * 0.04;
      this.土堆组.scale.set(堆尺, 0.88 + 深钻平滑 * 0.42, 堆尺 * 1.15);
      this.土堆内圈.rotation.z = t * 5.2;
    } else {
      this.土堆组.visible = false;
    }

    // ---------------------------------------------------------
    // 6. 雷光（小加速冒出一点点雷光）与 惊雷（大加速爆发）+ 电花 + 残影
    // ---------------------------------------------------------
    const 轻雷激活 = (是小喷 || 是中喷 || 是攻击 || 是嘲讽 || 是庆祝 || 是吟唱) && !是死亡;
    const 惊雷激活 = 是大喷 && !是死亡;
    this.雷电总组.visible = 轻雷激活 || 惊雷激活;

    if (this.雷电总组.visible) {
      this.雷电总组.position.set(
        惊雷激活 ? 角脚X : this.段位[0].x,
        Math.max(惊雷激活 ? 角脚地高 : 角地高, this.段位[0].y + 0.12 * k),
        惊雷激活 ? 角脚Z : this.段位[0].z + 0.12 * k
      );

      for (let i = 0; i < this.轻雷弧群.length; i++) {
        const 弧 = this.轻雷弧群[i];
        const 闪 = Math.sin(t * 弧.速率 + 弧.相位);
        const 显 = 闪 > -0.15;
        弧.网格.visible = 显;
        弧.网格.rotation.set(弧.基角X + Math.sin(t * 19 + i) * 0.28, 弧.基角Y + t * 2.5, 弧.基角Z);
        const s = (惊雷激活 ? 1.35 : 是中喷 ? 0.95 : 0.72) * (0.7 + 0.4 * Math.max(0, 闪));
        弧.网格.scale.set(s, s, s);
        弧.材质.opacity = 显 ? (惊雷激活 ? 0.92 : 是中喷 ? 0.74 : 0.58) : 0;
      }

      if (惊雷激活) {
        for (let i = 0; i < this.惊雷柱群.length; i++) {
          const 雷 = this.惊雷柱群[i];
          const 脉冲 = Math.sin(t * 雷.速率 + 雷.相位);
          const 显 = 脉冲 > -0.35;
          雷.网格.visible = 显;
          雷.网格.rotation.set(
            雷.基角X + Math.sin(t * 27 + i * 2) * 0.34,
            雷.基角Y + t * 3.8,
            雷.基角Z + Math.cos(t * 23 + i) * 0.26
          );
          const sy = 0.75 + Math.abs(Math.cos(t * 18 + i)) * 0.65;
          雷.网格.scale.set(1.0 + Math.abs(脉冲) * 0.35, sy, 1.0 + Math.abs(脉冲) * 0.35);
          雷.材质.opacity = 显 ? 0.65 + 0.35 * Math.max(0, 脉冲) : 0;
        }
        const 柱闪 = 0.55 + 0.45 * Math.abs(Math.sin(t * 32));
        this.惊雷光柱.visible = true;
        this.惊雷光柱.scale.set(0.85 + 柱闪 * 0.55, 1.0 + 柱闪 * 0.35, 0.85 + 柱闪 * 0.55);
        this.惊雷光柱材.opacity = 0.36 * 柱闪;

        const 环进 = (t * 3.4) % 1;
        this.惊雷冲击环.visible = true;
        this.惊雷冲击环.position.y = 角脚地高 - this.雷电总组.position.y + 0.08 * k;
        this.惊雷冲击环.scale.setScalar(0.65 + 环进 * 1.85);
        this.惊雷环材.opacity = (1 - 环进) * 0.72;
      } else {
        for (const 雷 of this.惊雷柱群) 雷.网格.visible = false;
        this.惊雷光柱.visible = false;
        this.惊雷冲击环.visible = false;
      }
    }

    if ((加速中 || 是攻击 || 是庆祝) && !是死亡) {
      this.电花计时 += dt;
      const 发射间隔 = 是大喷 ? 0.024 : 是中喷 ? 0.055 : 0.085;
      if (this.电花计时 >= 发射间隔) {
        this.电花计时 = 0;
        const 粒 = this.电花池.find((p) => p.life <= 0) || this.电花池[0];
        const 源X = 惊雷激活 ? 角脚X : this.段位[0].x;
        const 源Z = 惊雷激活 ? 角脚Z : this.段位[0].z;
        const 源地高 = 惊雷激活 ? 角脚地高 : 角地高;
        粒.x = 源X + (Math.random() - 0.5) * 0.35 * k;
        粒.y = Math.max(源地高 + 0.15 * k, this.段位[0].y + 0.45 * k);
        粒.z = 源Z + (Math.random() - 0.5) * 0.35 * k;
        const 散 = 是大喷 ? 6.5 : 3.2;
        粒.vx = (Math.random() - 0.5) * 散;
        粒.vy = (是大喷 ? 6.8 : 3.2) + Math.random() * 3.5;
        粒.vz = -2.5 + (Math.random() - 0.5) * 散;
        粒.maxLife = 是大喷 ? 0.38 : 0.24;
        粒.life = 粒.maxLife;
      }
    }
    for (const p of this.电花池) {
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const kLife = Math.max(0, p.life / p.maxLife);
        p.网格.visible = p.life > 0;
        p.网格.position.set(p.x, p.y, p.z);
        p.网格.rotation.x += dt * 14;
        p.网格.rotation.y += dt * 11;
        p.网格.scale.setScalar(0.5 + kLife * 0.9);
        p.材质.opacity = kLife * 0.9;
      } else {
        p.life = 0;
        p.网格.visible = false;
      }
    }

    this.眩晕电环.visible = 是眩晕;
    if (是眩晕) {
      this.眩晕电环.rotation.y = t * 6.0;
    }

    // ---------------------------------------------------------
    // 7. 世界空间拖尾蓝色电光残影（忠实采样 IK 弯曲后的龙体姿态与尖角）
    // ---------------------------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四.copy(_临时模型四元数).invert();
    _临时后向.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        const 后移速 = Math.abs(动作速度) < 8 ? 10 : 3.5;
        g.世界坐标.addScaledVector(g.后移方向, 后移速 * dt);

        _临时局.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时局);
        g.组.position.copy(_临时局);
        g.组.quaternion.copy(_临时逆四).multiply(g.世界四元数);
        const 缩 = 1.0 - 进度 * 0.14;
        g.组.scale.setScalar(缩);
        g.组.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.组.visible = false;
      }
    }

    if ((加速中 || Math.abs(动作速度) > 26) && !是死亡) {
      this.残影计时 += dt;
      const 间隔 = 是大喷 ? 0.022 : 是中喷 ? 0.030 : 0.042;
      if (this.残影计时 >= 间隔) {
        this.残影计时 = 0;
        const 槽 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        const 残影半压Y = 1.0 - 半埋比例 * 0.44;
        for (let s = 0; s < 节数; s++) {
          const 节Mesh = 槽.节列表[s];
          节Mesh.visible = 深钻平滑 < 0.72;
          节Mesh.position.copy(this.段位[s]);
          节Mesh.quaternion.copy(this.段当前四[s]);
          节Mesh.scale.set(1, 残影半压Y, 1);
        }
        槽.角影.visible = true;
        槽.角影.position.copy(this.段位[0]);
        _临时局.set(0, 0.31 * k, 0.26 * k).applyQuaternion(this.段当前四[0]);
        槽.角影.position.add(_临时局);
        槽.角影.quaternion.copy(this.段当前四[0]);
        槽.角影.rotateX(0.24 + 深钻平滑 * 0.26);
        槽.角影.scale.set(1.0, 1.0, 1.0);

        this.模型组.getWorldPosition(槽.世界坐标);
        槽.世界坐标.addScaledVector(_临时后向, 0.22);
        槽.世界四元数.copy(_临时模型四元数);
        槽.后移方向.copy(_临时后向);
        槽.材质.color.setHex(是大喷 ? 0xbae6fd : 0x38bdf8);
        槽.初始透明度 = 是大喷 ? 0.48 : 是中喷 ? 0.38 : 0.30;
        槽.存活时间 = 0;
        槽.寿命 = 是大喷 ? 0.24 : 0.21;
      }
    }

    // ---------------------------------------------------------
    // 8. 尾气挂点与地面漂移触点
    // ---------------------------------------------------------
    if (深钻平滑 > 0.6) {
      this.尾气挂点.position.set(角脚X, 角脚地高 + 0.24 * k, 角脚Z - 0.85 * k);
    } else {
      const 尾端 = this.段位[节数 - 1];
      this.尾气挂点.position.set(尾端.x, 尾端.y + 0.06 * k, 尾端.z - 0.28 * k);
    }

    const 接地 = !是否腾空最终 && !是滞空 && !是死亡;
    for (let i = 0; i < this.漂移触点组.length; i++) {
      this.漂移触点组[i].贴地 = 接地 && 深钻平滑 < 0.85;
    }
  }
}
