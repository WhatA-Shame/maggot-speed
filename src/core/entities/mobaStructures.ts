import * as THREE from 'three';
import {
  动作类型,
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  角色惯性器,
} from '../entityShared.ts';
import {
  居中挤出,
  创建圆角方体几何,
  创建放样截面几何,
  创建弯管几何,
  创建伪随机,
  平滑阻尼,
  设画布纹理,
} from './jungleSculptHelpers.ts';
import { 红长矛手模型 } from './mobaMinionNpcs.ts';
import {
  建筑攻爆特效器,
  角度平滑追随,
  规范弧度,
  计算默认巡回靶点,
} from './structureVfx.ts';

const _目标本地 = new THREE.Vector3();
const _起点本地 = new THREE.Vector3();
const _发射向 = new THREE.Vector3();
const _发射四元数 = new THREE.Quaternion();

function 解析结构目标点(
  模型: 基类模型,
  动作: 动作类型,
  计时: number,
  k: number,
  外设目标: THREE.Vector3 | null,
  环境: 受力补偿环境 | undefined,
  输出: THREE.Vector3
): boolean {
  const 世标 = 环境?.攻击目标世界坐标 ?? 外设目标;
  if (世标) {
    模型.模型组.updateMatrixWorld(true);
    输出.copy(世标);
    模型.模型组.worldToLocal(输出);
    return false;
  }
  if (环境?.攻击方向角 !== undefined) {
    const 角 = 环境.攻击方向角;
    输出.set(Math.sin(角) * 2.8 * k, 1.15 * k, Math.cos(角) * 2.8 * k);
    return false;
  }
  计算默认巡回靶点(动作, 计时, k, 输出);
  return true;
}

function 创建画布(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

let 缓存蓝方科技纹: THREE.CanvasTexture | null = null;
function 获取蓝方科技纹(): THREE.CanvasTexture | null {
  if (缓存蓝方科技纹) return 缓存蓝方科技纹;
  const pair = 创建画布(256, 256);
  if (!pair) return null;
  const [c, ctx] = pair;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.5, '#1d4ed8');
  grad.addColorStop(1, '#172554');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 装甲板缝与六角电路线
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    ctx.strokeRect(4, y + 4, 248, 56);
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    const cy = row * 64 + 32;
    ctx.beginPath();
    ctx.moveTo(12, cy);
    ctx.lineTo(74, cy);
    ctx.lineTo(96, cy - 14);
    ctx.lineTo(160, cy - 14);
    ctx.lineTo(182, cy);
    ctx.lineTo(244, cy);
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    for (const x of [74, 182]) {
      ctx.beginPath();
      ctx.arc(x, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  缓存蓝方科技纹 = 设画布纹理(c, true, 1, 1);
  return 缓存蓝方科技纹;
}

let 缓存电磁球纹: THREE.CanvasTexture | null = null;
function 获取电磁球纹(): THREE.CanvasTexture | null {
  if (缓存电磁球纹) return 缓存电磁球纹;
  const pair = 创建画布(512, 256);
  if (!pair) return null;
  const [c, ctx] = pair;

  const bg = ctx.createRadialGradient(256, 128, 18, 256, 128, 260);
  bg.addColorStop(0, '#bae6fd');
  bg.addColorStop(0.42, '#0ea5e9');
  bg.addColorStop(0.82, '#1d4ed8');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // 高密六角电磁能量网
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
  ctx.lineWidth = 1.6;
  const r = 20;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let gx = -1; gx < 24; gx++) {
    for (let gy = -1; gy < 12; gy++) {
      const cx = gx * dx;
      const cy = gy * dy + (gx % 2 === 0 ? 0 : dy * 0.5);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // 电弧亮纹
  const rng = 创建伪随机(8024);
  for (let i = 0; i < 16; i++) {
    let px = rng() * 512;
    let py = 24 + rng() * 208;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(224, 242, 254, 0.92)' : 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = i % 2 === 0 ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 9; s++) {
      px += (rng() - 0.15) * 44;
      py += (rng() - 0.5) * 32;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  缓存电磁球纹 = 设画布纹理(c, true, 1, 1);
  return 缓存电磁球纹;
}

let 缓存玄武岩纹: THREE.CanvasTexture | null = null;
function 获取玄武岩纹(): THREE.CanvasTexture | null {
  if (缓存玄武岩纹) return 缓存玄武岩纹;
  const pair = 创建画布(256, 256);
  if (!pair) return null;
  const [c, ctx] = pair;

  ctx.fillStyle = '#292524';
  ctx.fillRect(0, 0, 256, 256);
  const rng = 创建伪随机(4417);
  for (let i = 0; i < 220; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const w = 10 + rng() * 26;
    const h = 8 + rng() * 22;
    const v = 28 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgb(${v + 8}, ${v + 3}, ${v})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(12, 10, 9, 0.72)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    let px = rng() * 256;
    let py = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 4; s++) {
      px += (rng() - 0.5) * 48;
      py += (rng() - 0.5) * 48;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  缓存玄武岩纹 = 设画布纹理(c, true, 1, 1);
  return 缓存玄武岩纹;
}

let 缓存龙蛋双图: { 漫: THREE.CanvasTexture; 发光: THREE.CanvasTexture } | null = null;
function 获取龙蛋纹理(): { 漫: THREE.CanvasTexture; 发光: THREE.CanvasTexture } | null {
  if (缓存龙蛋双图) return 缓存龙蛋双图;
  const pairDiffuse = 创建画布(512, 512);
  const pairEmissive = 创建画布(512, 512);
  if (!pairDiffuse || !pairEmissive) return null;

  const [cD, ctxD] = pairDiffuse;
  const [cE, ctxE] = pairEmissive;

  const baseGrad = ctxD.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#7f1d1d');
  baseGrad.addColorStop(0.5, '#991b1b');
  baseGrad.addColorStop(1, '#450a0a');
  ctxD.fillStyle = baseGrad;
  ctxD.fillRect(0, 0, 512, 512);

  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, 512, 512);

  // 重叠龙鳞浮雕纹理
  const rng = 创建伪随机(9102);
  const rows = 14;
  const cols = 12;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  for (let r = -1; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const cx = (c + (r % 2 === 0 ? 0 : 0.5)) * colW;
      const cy = r * rowH;
      const g = ctxD.createRadialGradient(cx, cy - rowH * 0.15, 2, cx, cy, colW * 0.65);
      const warm = rng();
      g.addColorStop(0, warm > 0.5 ? '#ef4444' : '#dc2626');
      g.addColorStop(0.65, '#7f1d1d');
      g.addColorStop(1, '#290707');
      ctxD.fillStyle = g;
      ctxD.beginPath();
      ctxD.ellipse(cx, cy, colW * 0.54, rowH * 0.72, 0, 0, Math.PI * 2);
      ctxD.fill();
      ctxD.strokeStyle = 'rgba(24, 6, 6, 0.65)';
      ctxD.lineWidth = 2;
      ctxD.stroke();
    }
  }

  // 炽热熔岩裂纹（同时绘制到漫反射与自发光贴图）
  for (let k = 0; k < 18; k++) {
    let px = rng() * 512;
    let py = 48 + rng() * 416;
    const pts: [number, number][] = [[px, py]];
    for (let s = 0; s < 7; s++) {
      px += (rng() - 0.5) * 68;
      py += (rng() - 0.45) * 64;
      pts.push([px, py]);
    }

    for (const targetCtx of [ctxD, ctxE]) {
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.strokeStyle = targetCtx === ctxE ? '#f97316' : '#ea580c';
      targetCtx.lineWidth = 9;
      targetCtx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? targetCtx.moveTo(x, y) : targetCtx.lineTo(x, y)));
      targetCtx.stroke();

      targetCtx.strokeStyle = '#fde047';
      targetCtx.lineWidth = 3.5;
      targetCtx.stroke();
    }
  }

  缓存龙蛋双图 = {
    漫: 设画布纹理(cD, true, 1, 1),
    发光: 设画布纹理(cE, true, 1, 1),
  };
  return 缓存龙蛋双图;
}

let 缓存哨塔木纹: THREE.CanvasTexture | null = null;
function 获取哨塔木纹(): THREE.CanvasTexture | null {
  if (缓存哨塔木纹) return 缓存哨塔木纹;
  const pair = 创建画布(256, 256);
  if (!pair) return null;
  const [c, ctx] = pair;

  ctx.fillStyle = '#5c3317';
  ctx.fillRect(0, 0, 256, 256);
  const rng = 创建伪随机(3381);
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#6b3e22' : '#532d14';
    ctx.fillRect(x, 0, 30, 256);
    ctx.fillStyle = '#2a1508';
    ctx.fillRect(x + 30, 0, 2, 256);
    ctx.strokeStyle = 'rgba(32, 16, 6, 0.35)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const gx = x + 4 + rng() * 22;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 4, 80, gx - 4, 170, gx, 256);
      ctx.stroke();
    }
  }

  缓存哨塔木纹 = 设画布纹理(c, true, 1, 1);
  return 缓存哨塔木纹;
}

function 构造阶梯盘几何(轮廓线: [number, number][], 边数: number): THREE.BufferGeometry {
  const pts = 轮廓线.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 边数);
  geo.computeVertexNormals();
  return geo;
}

function 构造龙蛋几何(赤道半: number, 总高: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    // 上尖下浑圆的真龙蛋廓形（y=0 为蛋底）
    const u = (ny + 1) * 0.5;
    const 蛋廓 = 1.0 - 0.30 * Math.pow(u, 1.55) + 0.14 * Math.sin(u * Math.PI);
    const 脊纹 = 1.0 + 0.018 * Math.sin(u * Math.PI * 8);
    pos.setXYZ(i, nx * 赤道半 * 蛋廓 * 脊纹, u * 总高, nz * 赤道半 * 蛋廓 * 脊纹);
  }
  geo.computeVertexNormals();
  return geo;
}

function 构造八角渐缩塔柱几何(底半: number, 顶半: number, 高: number, 边数 = 8): THREE.BufferGeometry {
  const 环列: THREE.Vector3[][] = [];
  const 段数 = 8;
  // 创建放样截面几何要求环列由顶到底（y 递增会反转法线）
  for (let i = 0; i < 段数; i++) {
    const u = i / (段数 - 1); // 0=顶, 1=底
    const y = (1 - u) * 高;
    const 收腰 = 1 - Math.sin(u * Math.PI) * 0.08;
    const r = (顶半 + (底半 - 顶半) * Math.pow(u, 0.92)) * 收腰;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边数; j++) {
      const a = (j / 边数) * Math.PI * 2 + Math.PI / 边数;
      const 凹槽 = j % 2 === 0 ? 1.03 : 0.97;
      环.push(new THREE.Vector3(Math.cos(a) * r * 凹槽, y, Math.sin(a) * r * 凹槽));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

function 创建部落战旗几何(宽: number, 高: number, 厚: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-宽 * 0.5, 0);
  shape.lineTo(宽 * 0.5, 0);
  shape.lineTo(宽 * 0.44, -高 * 0.72);
  shape.lineTo(宽 * 0.22, -高);
  shape.lineTo(0, -高 * 0.78);
  shape.lineTo(-宽 * 0.24, -高);
  shape.lineTo(-宽 * 0.44, -高 * 0.72);
  shape.closePath();
  return 居中挤出(shape, 厚, 厚 * 0.22, 宽 * 0.02, 2, 8);
}

interface 建筑碎块项 {
  网格: THREE.Object3D;
  起位: THREE.Vector3;
  初旋: THREE.Euler;
  初速: THREE.Vector3;
  角速: THREE.Vector3;
  落地Y: number;
  落旋X: number;
  落旋Z: number;
  弹跳: number;
  重力: number;
  材质?: THREE.MeshStandardMaterial;
  初亮?: number;
}

function 构造不规则碎石几何(半径: number, 种子: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(半径, 0);
  const pos = geo.attributes.position;
  const rng = 创建伪随机(种子);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const s = 0.72 + rng() * 0.56;
    pos.setXYZ(i, x * s * (0.9 + rng() * 0.3), y * s * 0.75, z * s * (0.9 + rng() * 0.3));
  }
  geo.computeVertexNormals();
  return geo;
}

function 构造弯曲蛋壳片几何(宽: number, 高: number, 厚: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-宽 * 0.42, -高 * 0.46);
  shape.lineTo(宽 * 0.18, -高 * 0.50);
  shape.lineTo(宽 * 0.48, -高 * 0.12);
  shape.lineTo(宽 * 0.26, 高 * 0.46);
  shape.lineTo(-宽 * 0.16, 高 * 0.50);
  shape.lineTo(-宽 * 0.48, 高 * 0.10);
  shape.closePath();
  const geo = 居中挤出(shape, 厚, 厚 * 0.18, 宽 * 0.03, 1, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const 弧 = (x * x + y * y * 0.45) * 0.55;
    pos.setZ(i, z - 弧);
  }
  geo.computeVertexNormals();
  return geo;
}

function 构造断桩锯齿冠几何(内半: number, 外半: number, 基高: number, 齿高: number, 边数: number, 种子: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(外半, 外半 * 1.06, 基高, 边数, 2, false);
  geo.translate(0, 基高 * 0.5, 0);
  const pos = geo.attributes.position;
  const rng = 创建伪随机(种子);
  const 齿偏 = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (y > 基高 * 0.85 && r > 0.01) {
      const ang = Math.round(Math.atan2(z, x) * 10);
      const key = `${ang}`;
      if (!齿偏.has(key)) 齿偏.set(key, (rng() * 0.9 + 0.15) * 齿高);
      pos.setY(i, y + (齿偏.get(key) ?? 0));
      const 缩 = 0.82 + rng() * 0.24;
      pos.setX(i, x * 缩);
      pos.setZ(i, z * 缩);
    } else if (y > 基高 * 0.85 && r <= 0.01) {
      pos.setY(i, 基高 * 0.55);
    } else if (y > 基高 * 0.35 && r > 0.01 && 内半 > 0) {
      const 微斜 = 0.94 + rng() * 0.12;
      pos.setX(i, x * 微斜);
      pos.setZ(i, z * 微斜);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function 重置碎块表(碎块表: 建筑碎块项[]) {
  for (const 项 of 碎块表) {
    项.网格.visible = false;
    项.网格.position.copy(项.起位);
    项.网格.rotation.copy(项.初旋);
    if (项.材质 && 项.初亮 !== undefined) {
      项.材质.emissiveIntensity = 项.初亮;
    }
  }
}

function 校准并重置碎块表(碎块表: 建筑碎块项[], k: number) {
  const box = new THREE.Box3();
  for (const 项 of 碎块表) {
    项.初旋.order = 'YXZ';
    项.网格.rotation.order = 'YXZ';
    项.网格.position.set(0, 0, 0);
    项.网格.rotation.set(项.落旋X, 0, 项.落旋Z);
    项.网格.updateMatrixWorld(true);
    box.setFromObject(项.网格);
    if (!box.isEmpty() && Number.isFinite(box.min.y)) {
      项.落地Y = Math.max(项.落地Y, -box.min.y + 0.015 * k);
    }
  }
  重置碎块表(碎块表);
}

function 步进碎块物理(碎块表: 建筑碎块项[], 爆后秒: number, k: number) {
  if (爆后秒 <= 0) {
    重置碎块表(碎块表);
    return;
  }
  const τ = 爆后秒;
  for (const 项 of 碎块表) {
    项.网格.visible = true;
    const g = 项.重力 * k;
    const y0 = 项.起位.y;
    const yg = Math.max(0.02 * k, 项.落地Y);
    const vx = 项.初速.x;
    const vy = 项.初速.y;
    const vz = 项.初速.z;
    const 落差 = Math.max(0, y0 - yg);
    const t1 = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * 落差))) / g;

    let x = 项.起位.x;
    let y = y0;
    let z = 项.起位.z;
    let rx = 项.初旋.x;
    let ry = 项.初旋.y;
    let rz = 项.初旋.z;

    if (τ < t1) {
      x += vx * τ;
      y = Math.max(yg, y0 + vy * τ - 0.5 * g * τ * τ);
      z += vz * τ;
      rx += 项.角速.x * τ;
      ry += 项.角速.y * τ;
      rz += 项.角速.z * τ;
    } else {
      const vImpact = Math.max(0, g * t1 - vy);
      const vy1 = 项.弹跳 * vImpact;
      const dt1 = (2 * vy1) / g;
      const fx1 = 0.52;
      const xAt1 = 项.起位.x + vx * t1;
      const zAt1 = 项.起位.z + vz * t1;
      const u1 = τ - t1;

      if (dt1 > 0.02 && u1 < dt1) {
        x = xAt1 + vx * fx1 * u1;
        y = Math.max(yg, yg + vy1 * u1 - 0.5 * g * u1 * u1);
        z = zAt1 + vz * fx1 * u1;
        const 旋τ = t1 + u1 * 0.55;
        rx += 项.角速.x * 旋τ;
        ry += 项.角速.y * 旋τ;
        rz += 项.角速.z * 旋τ;
      } else {
        const vy2 = 项.弹跳 * 0.42 * vy1;
        const dt2 = (2 * vy2) / g;
        const fx2 = 0.22;
        const xAt2 = xAt1 + vx * fx1 * dt1;
        const zAt2 = zAt1 + vz * fx1 * dt1;
        const u2 = u1 - dt1;

        if (dt2 > 0.015 && u2 < dt2) {
          const 贴率 = u2 / dt2;
          x = xAt2 + vx * fx2 * u2;
          y = Math.max(yg, yg + vy2 * u2 - 0.5 * g * u2 * u2);
          z = zAt2 + vz * fx2 * u2;
          const 旋τ = t1 + dt1 * 0.55 + u2 * 0.2;
          rx = THREE.MathUtils.lerp(项.初旋.x + 项.角速.x * 旋τ, 项.落旋X, 贴率);
          ry = 项.初旋.y + 项.角速.y * 旋τ;
          rz = THREE.MathUtils.lerp(项.初旋.z + 项.角速.z * 旋τ, 项.落旋Z, 贴率);
        } else {
          x = xAt2 + vx * fx2 * dt2;
          y = yg;
          z = zAt2 + vz * fx2 * dt2;
          const 终旋τ = t1 + dt1 * 0.55 + dt2 * 0.2;
          rx = 项.落旋X;
          ry = 项.初旋.y + 项.角速.y * 终旋τ;
          rz = 项.落旋Z;
        }
      }
    }

    项.网格.position.set(x, y, z);
    项.网格.rotation.set(rx, ry, rz);

    if (项.材质 && 项.初亮 !== undefined) {
      项.材质.emissiveIntensity = Math.max(0.05, 项.初亮 * Math.exp(-τ * 1.35));
    }
  }
}

// ==========================================
// 1. 蓝方主水晶（未来科技风：悬浮电磁圆魔法球 + 四向磁力拘束塔臂）
// ==========================================
export class 蓝方主水晶模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 底座枢 = new THREE.Group();
  private 上护甲盘 = new THREE.Mesh();
  private 投影井光芯 = new THREE.Mesh();
  private 上行磁柱 = new THREE.Mesh();
  private 残座组 = new THREE.Group();
  private 磁球枢 = new THREE.Group();
  private 磁球核 = new THREE.Mesh();
  private 磁球电壳 = new THREE.Mesh();
  private 外磁环 = new THREE.Mesh();
  private 中磁环 = new THREE.Mesh();
  private 内磁环 = new THREE.Mesh();
  private 无人机轨道枢 = new THREE.Group();
  private 导能瞄准枢 = new THREE.Group();
  private 导能俯仰枢 = new THREE.Group();
  private 发射口锚点 = new THREE.Object3D();
  private 特效器!: 建筑攻爆特效器;
  private 外部攻击目标: THREE.Vector3 | null = null;
  private 瞄准偏航 = 0;
  private 瞄准俯仰 = 0;
  private 上次攻击轮 = -1;
  private 上次特攻槽 = -1;
  private 死亡爆阶 = 0;
  private 能量节点组: THREE.Mesh[] = [];
  private 护臂组: THREE.Group[] = [];
  private 碎块表: 建筑碎块项[] = [];
  private 充能灯材!: THREE.MeshStandardMaterial;
  private 磁球核材!: THREE.MeshStandardMaterial;
  private 残井火花材!: THREE.MeshStandardMaterial;
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_blue_nexus', '蓝方主水晶', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  设置攻击目标(世界坐标: THREE.Vector3 | null) {
    this.外部攻击目标 = 世界坐标 ? 世界坐标.clone() : null;
  }

  触发爆炸(世界坐标?: THREE.Vector3) {
    const k = Number(this.参数.体格大小) || 1.0;
    if (世界坐标) {
      this.模型组.updateMatrixWorld(true);
      _起点本地.copy(世界坐标);
      this.模型组.worldToLocal(_起点本地);
      this.特效器?.触发命中爆炸(_起点本地);
    } else {
      _起点本地.set(0, 2.0 * k, 0);
      this.特效器?.触发摧毁爆炸(_起点本地);
    }
  }

  设置动作(动作: 动作类型, 强制重置 = false) {
    const 旧动作 = this.当前动作;
    super.设置动作(动作, 强制重置);
    if (强制重置 || 旧动作 !== 动作) {
      this.上次攻击轮 = -1;
      this.上次特攻槽 = -1;
      this.死亡爆阶 = 0;
      if (动作 !== '死亡') {
        this.特效器?.清理爆炸(true);
        this.恢复完整态();
      }
      if (动作 !== '普通攻击' && 动作 !== '左攻击' && 动作 !== '右攻击' && 动作 !== '特殊攻击') {
        this.特效器?.清理攻击弹();
      }
    }
  }

  private 恢复完整态() {
    this.磁球枢.visible = true;
    this.导能瞄准枢.visible = true;
    this.上行磁柱.visible = true;
    this.上护甲盘.visible = true;
    this.投影井光芯.visible = true;
    for (const 臂 of this.护臂组) 臂.visible = true;
    this.残座组.visible = false;
    重置碎块表(this.碎块表);
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '运转速度', 类型: '数字', 最小值: 0.5, 最大值: 2.0, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 4.10 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.底座枢 = new THREE.Group();
    this.残座组 = new THREE.Group();
    this.残座组.visible = false;
    this.磁球枢 = new THREE.Group();
    this.无人机轨道枢 = new THREE.Group();
    this.导能瞄准枢 = new THREE.Group();
    this.导能俯仰枢 = new THREE.Group();
    this.能量节点组 = [];
    this.护臂组 = [];
    this.碎块表 = [];
    this.上次攻击轮 = -1;
    this.上次特攻槽 = -1;
    this.死亡爆阶 = 0;

    this.模型组.add(this.根枢);
    this.根枢.add(this.底座枢, this.残座组, this.磁球枢, this.导能瞄准枢);

    this.特效器 = new 建筑攻爆特效器('blue_nexus', k);
    this.标记非导出特效(this.特效器.特效根组);
    this.模型组.add(this.特效器.特效根组);

    const 科技纹 = 获取蓝方科技纹();
    const 钛白甲 = 光滑着色(0xf1f5f9);
    const 钴蓝甲 = 科技纹
      ? new THREE.MeshStandardMaterial({ map: 科技纹, metalness: 0.42, roughness: 0.34 })
      : 光滑着色(0x2563eb);
    const 深合金 = 金属着色(0x1e293b);
    const 亮钢材 = 金属着色(0x94a3b8);
    const 焦黑甲 = 粗糙着色(0x0f172a);
    this.充能灯材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.2,
    });
    this.残井火花材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.2,
    });

    const 球纹 = 获取电磁球纹();
    this.磁球核材 = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.1,
    });
    const 磁球电壳材 = 球纹
      ? new THREE.MeshStandardMaterial({
          map: 球纹,
          emissiveMap: 球纹,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.85,
          roughness: 0.16,
          metalness: 0.25,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        })
      : this.充能灯材;

    // 1. 贴地八角多层反应堆基座（y=0 严格齐平）+ 8组散热百叶口 + 4道拱形能量导管
    const 主台基 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 0],
          [1.82 * k, 0],
          [1.82 * k, 0.12 * k],
          [1.56 * k, 0.24 * k],
          [1.46 * k, 0.34 * k],
          [1.10 * k, 0.44 * k],
          [0.72 * k, 0.56 * k],
          [0, 0.56 * k],
        ],
        8
      ),
      深合金
    );
    主台基.rotation.y = Math.PI / 8;
    主台基.castShadow = true;
    主台基.receiveShadow = true;
    this.底座枢.add(主台基);

    this.上护甲盘 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 0.28 * k],
          [1.40 * k, 0.28 * k],
          [1.28 * k, 0.44 * k],
          [0.92 * k, 0.52 * k],
          [0, 0.52 * k],
        ],
        8
      ),
      钴蓝甲
    );
    this.上护甲盘.rotation.y = Math.PI / 8;
    this.底座枢.add(this.上护甲盘);

    // 8向底座散热百叶窗模块与锚固栓
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const 扇枢 = new THREE.Group();
      扇枢.rotation.y = a;
      const 散热盒 = new THREE.Mesh(创建圆角方体几何(0.32 * k, 0.18 * k, 0.26 * k, 0.02 * k), 亮钢材);
      散热盒.position.set(0, 0.16 * k, 1.62 * k);
      扇枢.add(散热盒);
      for (let s = -1; s <= 1; s++) {
        const 栅 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.024 * k, 0.28 * k, 0.005 * k), this.充能灯材);
        栅.position.set(0, (0.16 + s * 0.05) * k, 1.63 * k);
        扇枢.add(栅);
      }
      this.底座枢.add(扇枢);
    }

    // 核心磁力投影井底座（发射向上磁束）
    const 投影井环 = new THREE.Mesh(new THREE.TorusGeometry(0.64 * k, 0.065 * k, 10, 24), 亮钢材);
    投影井环.rotation.x = Math.PI / 2;
    投影井环.position.y = 0.56 * k;
    this.底座枢.add(投影井环);

    this.投影井光芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.54 * k, 0.58 * k, 0.08 * k, 20), this.充能灯材);
    this.投影井光芯.position.y = 0.55 * k;
    this.底座枢.add(this.投影井光芯);

    this.上行磁柱 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * k, 0.42 * k, 1.38 * k, 16),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.1,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    this.上行磁柱.position.y = 1.24 * k;
    this.底座枢.add(this.上行磁柱);

    // 2. 四向悬臂电磁约束塔（沿 45° 对角线扎根于底座，带拱形能量导管与双叉电爪）
    const 护臂形 = new THREE.Shape();
    护臂形.moveTo(0, 0);
    护臂形.lineTo(0.46 * k, 0);
    护臂形.lineTo(0.64 * k, 0.85 * k);
    护臂形.lineTo(0.44 * k, 1.98 * k);
    护臂形.lineTo(0.14 * k, 2.28 * k);
    护臂形.lineTo(0.02 * k, 2.02 * k);
    护臂形.lineTo(0.24 * k, 1.48 * k);
    护臂形.lineTo(0.20 * k, 0.65 * k);
    护臂形.closePath();
    const 护臂几何 = 居中挤出(护臂形, 0.28 * k, 0.022 * k, 0.018 * k, 2, 10);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const 槽枢 = new THREE.Group();
      槽枢.rotation.y = ang;
      this.底座枢.add(槽枢);

      // 接地导能槽条（无缝嵌入底座边缘）
      const 导能条 = new THREE.Mesh(创建圆角方体几何(0.26 * k, 0.14 * k, 0.72 * k, 0.02 * k), 钛白甲);
      导能条.position.set(0, 0.20 * k, 1.36 * k);
      槽枢.add(导能条);

      const 导能光缝 = new THREE.Mesh(创建圆角方体几何(0.08 * k, 0.06 * k, 0.66 * k, 0.01 * k), this.充能灯材);
      导能光缝.position.set(0, 0.26 * k, 1.36 * k);
      槽枢.add(导能光缝);

      // 内联拱形能量导管
      const 导管点 = [
        new THREE.Vector3(0, 0.44 * k, 1.18 * k),
        new THREE.Vector3(0, 0.74 * k, 0.96 * k),
        new THREE.Vector3(0, 0.56 * k, 0.64 * k),
      ];
      const 能量导管 = new THREE.Mesh(创建弯管几何(导管点, 0.048 * k, 0.042 * k, 12, 8, undefined, true, true), 亮钢材);
      槽枢.add(能量导管);

      // 可微动开合的磁力塔臂
      const 臂枢 = new THREE.Group();
      臂枢.position.set(0, 0.30 * k, 1.24 * k);
      const 臂体 = new THREE.Mesh(护臂几何, 钴蓝甲);
      臂体.position.y = 1.14 * k;
      臂体.rotation.y = -Math.PI / 2;
      臂体.castShadow = true;
      臂枢.add(臂体);

      const 外甲片 = new THREE.Mesh(创建圆角方体几何(0.22 * k, 1.18 * k, 0.14 * k, 0.024 * k), 钛白甲);
      外甲片.position.set(0, 1.02 * k, 0.22 * k);
      外甲片.rotation.x = 0.14;
      臂枢.add(外甲片);

      // 外脊散热鳍片叠组
      for (let hf = 0; hf < 4; hf++) {
        const 臂鳍 = new THREE.Mesh(创建圆角方体几何(0.32 * k, 0.055 * k, 0.14 * k, 0.01 * k), 深合金);
        臂鳍.position.set(0, (0.76 + hf * 0.20) * k, 0.28 * k);
        臂枢.add(臂鳍);
      }

      // 内侧电磁感应线圈爪
      for (const cy of [1.56, 1.78, 1.98]) {
        const 感应圈 = new THREE.Mesh(new THREE.TorusGeometry(0.13 * k, 0.026 * k, 8, 14), 深合金);
        感应圈.position.set(0, cy * k, -0.02 * k);
        感应圈.rotation.x = 0.55;
        臂枢.add(感应圈);
      }

      // 尖端双叉电磁放电爪
      for (const sx of [-1, 1]) {
        const 电爪 = new THREE.Mesh(创建圆角方体几何(0.055 * k, 0.26 * k, 0.09 * k, 0.01 * k), 亮钢材);
        电爪.position.set(sx * 0.09 * k, 2.18 * k, -0.14 * k);
        电爪.rotation.x = -0.58;
        电爪.rotation.z = sx * -0.18;
        臂枢.add(电爪);
      }

      const 尖端发光源 = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * k, 0), this.充能灯材);
      尖端发光源.position.set(0, 2.08 * k, -0.18 * k);
      臂枢.add(尖端发光源);
      this.护臂组.push(臂枢);
      槽枢.add(臂枢);
    }

    // 3. 悬浮电磁圆魔法球 + 多层陀螺磁环 + 赤道磁翼组 + 伴飞卫星阵列
    this.磁球枢.position.set(0, 2.22 * k, 0);

    this.磁球核 = new THREE.Mesh(new THREE.SphereGeometry(0.56 * k, 28, 22), this.磁球核材);
    this.磁球核.castShadow = true;
    this.磁球枢.add(this.磁球核);

    this.磁球电壳 = new THREE.Mesh(new THREE.SphereGeometry(0.66 * k, 28, 22), 磁球电壳材);
    this.磁球电壳.renderOrder = 2;
    this.磁球枢.add(this.磁球电壳);

    this.外磁环 = new THREE.Mesh(new THREE.TorusGeometry(1.06 * k, 0.048 * k, 10, 36), 钛白甲);
    this.中磁环 = new THREE.Mesh(new THREE.TorusGeometry(0.88 * k, 0.036 * k, 10, 32), 钴蓝甲);
    this.内磁环 = new THREE.Mesh(new THREE.TorusGeometry(0.75 * k, 0.024 * k, 8, 30), this.充能灯材);
    this.磁球枢.add(this.外磁环, this.中磁环, this.内磁环);

    // 外磁环附着4枚菱形电磁节点 + 4片流线稳态翼
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 节点 = new THREE.Mesh(new THREE.OctahedronGeometry(0.088 * k, 0), this.充能灯材);
      节点.position.set(Math.cos(a) * 1.06 * k, Math.sin(a) * 1.06 * k, 0);
      this.外磁环.add(节点);
      this.能量节点组.push(节点);

      const 翼片 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 0.06 * k, 0.14 * k, 0.01 * k), 钴蓝甲);
      翼片.position.set(Math.cos(a + Math.PI / 4) * 1.12 * k, Math.sin(a + Math.PI / 4) * 1.12 * k, 0);
      翼片.rotation.z = a + Math.PI / 4;
      this.外磁环.add(翼片);
    }

    // 伴飞电磁微卫星组（3枚独立绕行）
    this.无人机轨道枢.rotation.x = 0.24;
    this.磁球枢.add(this.无人机轨道枢);
    for (let d = 0; d < 3; d++) {
      const a = (d * Math.PI * 2) / 3;
      const 星枢 = new THREE.Group();
      星枢.position.set(Math.cos(a) * 1.32 * k, 0.18 * k, Math.sin(a) * 1.32 * k);
      const 机身 = new THREE.Mesh(new THREE.OctahedronGeometry(0.085 * k, 0), 钛白甲);
      机身.scale.set(1.2, 0.75, 1.5);
      const 翼环 = new THREE.Mesh(new THREE.TorusGeometry(0.105 * k, 0.016 * k, 6, 16), this.充能灯材);
      翼环.rotation.x = Math.PI / 2;
      星枢.add(机身, 翼环);
      this.无人机轨道枢.add(星枢);
    }

    // 顶部悬浮磁力信标菱晶 + 光环领
    const 顶环 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.022 * k, 8, 20), 钛白甲);
    顶环.rotation.x = Math.PI / 2;
    顶环.position.y = 1.36 * k;
    this.磁球枢.add(顶环);

    const 顶信标 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * k, 0), this.充能灯材);
    顶信标.scale.set(0.85, 1.55, 0.85);
    顶信标.position.y = 1.48 * k;
    this.磁球枢.add(顶信标);

    // 360度自由转向电磁导能发射环（外置双叉导能翼+发光棱晶射口）
    this.导能瞄准枢.position.set(0, 2.22 * k, 0);
    this.导能瞄准枢.add(this.导能俯仰枢);
    const 导能前座 = new THREE.Mesh(创建圆角方体几何(0.30 * k, 0.14 * k, 0.18 * k, 0.02 * k), 深合金);
    导能前座.position.set(0, 0, 1.14 * k);
    this.导能俯仰枢.add(导能前座);
    for (const sx of [-1, 1]) {
      const 导能棱 = new THREE.Mesh(创建圆角方体几何(0.06 * k, 0.08 * k, 0.28 * k, 0.01 * k), 钛白甲);
      导能棱.position.set(sx * 0.15 * k, 0, 1.20 * k);
      this.导能俯仰枢.add(导能棱);
    }
    const 发射棱晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.10 * k, 0), this.充能灯材);
    发射棱晶.scale.set(0.8, 0.8, 1.45);
    发射棱晶.position.set(0, 0, 1.24 * k);
    this.导能俯仰枢.add(发射棱晶);
    this.发射口锚点 = new THREE.Object3D();
    this.发射口锚点.position.set(0, 0, 1.32 * k);
    this.导能俯仰枢.add(this.发射口锚点);

    // 4. 死亡炸裂残座与散落全模型碎块（平时隐藏，引爆瞬间显现替换）
    const 残井坑 = new THREE.Mesh(
      构造断桩锯齿冠几何(0.45 * k, 0.92 * k, 0.34 * k, 0.28 * k, 8, 1021),
      焦黑甲
    );
    残井坑.position.y = 0.26 * k;
    this.残座组.add(残井坑);

    const 焦井芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.50 * k, 0.54 * k, 0.10 * k, 16), 焦黑甲);
    焦井芯.position.y = 0.50 * k;
    this.残座组.add(焦井芯);

    const 裂井电弧 = new THREE.Mesh(new THREE.TorusGeometry(0.38 * k, 0.032 * k, 6, 16, Math.PI * 1.15), this.残井火花材);
    裂井电弧.rotation.x = Math.PI / 2;
    裂井电弧.position.y = 0.56 * k;
    this.残座组.add(裂井电弧);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const 断臂根枢 = new THREE.Group();
      断臂根枢.rotation.y = ang;
      const 断根块 = new THREE.Mesh(构造断桩锯齿冠几何(0.08 * k, 0.22 * k, 0.42 * k, 0.24 * k, 6, 200 + i * 31), 钴蓝甲);
      断根块.position.set(0, 0.26 * k, 1.18 * k);
      断根块.rotation.x = 0.42 + (i % 2) * 0.18;
      断根块.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
      断臂根枢.add(断根块);

      const 断线 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.022 * k, 0.32 * k, 6), 亮钢材);
      断线.position.set(0.05 * k, 0.62 * k, 1.24 * k);
      断线.rotation.x = 0.72;
      断线.rotation.z = -0.35;
      断臂根枢.add(断线);
      this.残座组.add(断臂根枢);
    }

    const 碎块Rng = 创建伪随机(6109);
    const 蓝晶碎几 = new THREE.OctahedronGeometry(0.16 * k, 0);
    const 断环弧几 = new THREE.TorusGeometry(0.92 * k, 0.045 * k, 8, 12, Math.PI * 0.42);
    const 断甲片几 = 创建圆角方体几何(0.32 * k, 0.14 * k, 0.42 * k, 0.02 * k);
    const 焦岩碎几 = 构造不规则碎石几何(0.18 * k, 7101);

    // 10块核心发光晶核碎片 + 6段断裂磁环弧 + 4截飞断磁臂端 + 14块装甲与碎石
    for (let i = 0; i < 34; i++) {
      const a = (i * Math.PI * 2) / 34 + (碎块Rng() - 0.5) * 0.25;
      let mesh: THREE.Object3D;
      let 起Y = (1.9 + 碎块Rng() * 0.65) * k;
      let 起R = (0.15 + 碎块Rng() * 0.55) * k;
      let 落地Y = 0.08 * k;
      let 初亮: number | undefined;
      let 材质: THREE.MeshStandardMaterial | undefined;
      let 初速水 = (2.8 + 碎块Rng() * 3.1) * k;
      let 初速高 = (2.4 + 碎块Rng() * 3.2) * k;

      if (i < 10) {
        材质 = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 2.2,
          roughness: 0.22,
          metalness: 0.25,
        });
        初亮 = 2.2;
        const m = new THREE.Mesh(蓝晶碎几, 材质);
        m.scale.set(0.65 + 碎块Rng() * 0.65, 1.05 + 碎块Rng() * 0.9, 0.65 + 碎块Rng() * 0.55);
        mesh = m;
        落地Y = 0.09 * k;
      } else if (i < 16) {
        const m = new THREE.Mesh(断环弧几, i % 2 === 0 ? 钛白甲 : 钴蓝甲);
        m.scale.setScalar(0.55 + 碎块Rng() * 0.35);
        mesh = m;
        起Y = (2.1 + 碎块Rng() * 0.5) * k;
        起R = 0.75 * k;
        初速水 = (2.3 + 碎块Rng() * 2.2) * k;
        落地Y = 0.05 * k;
      } else if (i < 20) {
        const idx = i - 16;
        const ang = (idx * Math.PI) / 2 + Math.PI / 4;
        const 断臂组 = new THREE.Group();
        const 段身 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.86 * k, 0.24 * k, 0.022 * k), 钴蓝甲);
        const 白板 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.64 * k, 0.08 * k, 0.015 * k), 钛白甲);
        白板.position.z = 0.12 * k;
        const 爪 = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * k, 0), 亮钢材);
        爪.position.y = 0.48 * k;
        断臂组.add(段身, 白板, 爪);
        mesh = 断臂组;
        起Y = 1.65 * k;
        起R = 1.15 * k;
        初速水 = (1.8 + 碎块Rng() * 1.6) * k;
        初速高 = (1.6 + 碎块Rng() * 1.4) * k;
        落地Y = 0.13 * k;
        this.根枢.add(mesh);
        this.碎块表.push({
          网格: mesh,
          起位: new THREE.Vector3(Math.cos(ang) * 起R, 起Y, Math.sin(ang) * 起R),
          初旋: new THREE.Euler(0.2, ang, 0.15),
          初速: new THREE.Vector3(Math.cos(ang) * 初速水, 初速高, Math.sin(ang) * 初速水),
          角速: new THREE.Vector3((碎块Rng() - 0.5) * 9, (碎块Rng() - 0.5) * 8, (碎块Rng() - 0.5) * 9),
          落地Y,
          落旋X: Math.PI / 2 + (碎块Rng() - 0.5) * 0.22,
          落旋Z: (碎块Rng() - 0.5) * 0.35,
          弹跳: 0.32,
          重力: 12.8,
        });
        continue;
      } else {
        const useRock = i % 3 === 0;
        const m = new THREE.Mesh(useRock ? 焦岩碎几 : 断甲片几, useRock ? 焦黑甲 : i % 2 === 0 ? 钛白甲 : 钴蓝甲);
        m.scale.setScalar(0.75 + 碎块Rng() * 0.65);
        mesh = m;
        起Y = (0.75 + 碎块Rng() * 1.4) * k;
        起R = (0.45 + 碎块Rng() * 0.85) * k;
        落地Y = 0.08 * k;
      }

      mesh.castShadow = true;
      this.根枢.add(mesh);
      this.碎块表.push({
        网格: mesh,
        起位: new THREE.Vector3(Math.cos(a) * 起R, 起Y, Math.sin(a) * 起R),
        初旋: new THREE.Euler(碎块Rng() * 3, 碎块Rng() * 3, 碎块Rng() * 3),
        初速: new THREE.Vector3(Math.cos(a) * 初速水, 初速高, Math.sin(a) * 初速水),
        角速: new THREE.Vector3((碎块Rng() - 0.5) * 14, (碎块Rng() - 0.5) * 12, (碎块Rng() - 0.5) * 14),
        落地Y,
        落旋X: i >= 10 && i < 16 ? Math.PI / 2 : (碎块Rng() - 0.5) * 0.5,
        落旋Z: (碎块Rng() - 0.5) * 0.5,
        弹跳: 0.35 + 碎块Rng() * 0.12,
        重力: 12.2,
        材质,
        初亮,
      });
    }
    校准并重置碎块表(this.碎块表, k);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.50 * k, -1.65 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽';
    const 是走 = !是亡 && !是复活 && Math.abs(惯.有效速度) > 1.0;
    if (是走) this.步相 += dt * 7.0 * 活;

    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻周期 = 0.68;
    const 攻轮 = Math.floor(t / 攻周期);
    const 攻相 = 是攻 ? (t % 攻周期) / 攻周期 : 0;
    const 特周期 = 1.05;
    const 特轮 = Math.floor(t / 特周期);
    const 特相 = 是特攻 ? (t % 特周期) / 特周期 : 0;

    const 转倍 = (是特攻 ? 3.4 : 是攻 ? 2.4 : 是舞 ? 1.8 : 1.0) * 活;
    const 息 = Math.sin(t * 2.6 * 活);
    const 含预标 = 解析结构目标点(this, this.当前动作, t, k, this.外部攻击目标, 环境, _目标本地);

    if (是亡) {
      const 爆点 = 0.18;
      if (t < 爆点) {
        const u = t / 爆点;
        const 抖 = Math.sin(t * 85) * 0.055 * u;
        this.恢复完整态();
        this.磁球枢.position.set(抖 * k, (2.22 + Math.cos(t * 72) * 0.04 * u) * k, -抖 * 0.7 * k);
        this.磁球枢.scale.setScalar(1 + 0.34 * u * u);
        this.磁球核.rotation.y = t * 14;
        this.外磁环.rotation.set(0.52 + t * 11, t * 14, 0.35);
        this.中磁环.rotation.set(-0.48, -t * 16, t * 9);
        this.导能瞄准枢.position.y = this.磁球枢.position.y;
        this.导能瞄准枢.scale.setScalar(1 + 0.2 * u);
        this.磁球核材.emissiveIntensity = 1.6 + 2.8 * u;
        this.充能灯材.emissiveIntensity = 1.3 + 2.4 * u;
        for (let i = 0; i < this.护臂组.length; i++) {
          this.护臂组[i].rotation.x = -0.18 * u + Math.sin(t * 75 + i) * 0.06;
        }
        this.根枢.position.set(抖 * 0.6 * k, 0, Math.cos(t * 68) * 0.03 * u * k);
        this.根枢.rotation.set(0, 0, 抖 * 0.6);
        this.根枢.scale.set(1, 1, 1);

        if (this.死亡爆阶 < 1 && t >= 0.05) {
          this.死亡爆阶 = 1;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 2.2 * k, 0);
          this.特效器.触发命中爆炸(_起点本地);
        }
      } else {
        const 爆后 = t - 爆点;
        this.磁球枢.visible = false;
        this.导能瞄准枢.visible = false;
        this.上行磁柱.visible = false;
        this.上护甲盘.visible = false;
        this.投影井光芯.visible = false;
        for (const 臂 of this.护臂组) 臂.visible = false;
        this.残座组.visible = true;

        const 震衰 = Math.exp(-爆后 * 7.5);
        this.根枢.position.set(Math.sin(t * 58) * 0.035 * 震衰 * k, 0, 0);
        this.根枢.rotation.set(0, 0, Math.sin(t * 46) * 0.025 * 震衰);
        this.根枢.scale.set(1, 1, 1);

        const 闪灭 = 爆后 < 1.8 ? (Math.sin(t * 28) > 0.62 ? 0.85 * Math.exp(-爆后 * 0.9) : 0.08) : 0.05;
        this.充能灯材.emissiveIntensity = 0.06;
        this.残井火花材.emissiveIntensity = 闪灭;

        步进碎块物理(this.碎块表, 爆后, k);

        if (this.死亡爆阶 < 2) {
          this.死亡爆阶 = 2;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 2.05 * k, 0);
          this.特效器.触发摧毁爆炸(_起点本地);
        } else if (this.死亡爆阶 < 3 && 爆后 >= 0.11) {
          this.死亡爆阶 = 3;
          _起点本地.set(0.68 * k, 1.35 * k, 0.52 * k);
          this.特效器.触发命中爆炸(_起点本地);
        } else if (this.死亡爆阶 < 4 && 爆后 >= 0.24) {
          this.死亡爆阶 = 4;
          _起点本地.set(-0.62 * k, 0.95 * k, -0.58 * k);
          this.特效器.触发命中爆炸(_起点本地);
        }
      }
      this.特效器.更新(dt, 时间, _目标本地, false);
      return;
    }

    this.恢复完整态();

    // 电磁圆魔法球自转与多轴陀螺环及伴飞微卫星运转
    this.磁球核.rotation.y = t * 1.4 * 转倍;
    this.磁球电壳.rotation.y = -t * 2.1 * 转倍;
    this.磁球电壳.rotation.z = t * 0.9 * 转倍;

    this.外磁环.rotation.set(0.52 + Math.sin(t * 0.9 * 转倍) * 0.28, t * 1.15 * 转倍, 0.35);
    this.中磁环.rotation.set(-0.48, -t * 1.85 * 转倍, Math.cos(t * 1.1 * 转倍) * 0.4);
    this.内磁环.rotation.set(t * 2.6 * 转倍, 0.65, t * 1.7 * 转倍);
    this.无人机轨道枢.rotation.y = -t * 1.5 * 转倍;
    this.无人机轨道枢.rotation.z = Math.sin(t * 0.8) * 0.14;

    let 球Y = (2.22 + 息 * 0.08) * k;
    let 球缩 = 1.0 + Math.sin(t * 5.2 * 活) * 0.035;
    let 臂张 = Math.sin(t * 2.0 * 活) * 0.03;
    let 核光 = 1.55 + Math.sin(t * 6.0 * 活) * 0.25;
    let 根Y = 0;
    let 根缩X = 1;
    let 根缩Y = 1;
    let 根缩Z = 1;

    if (是攻) {
      const 涌 = Math.sin(攻相 * Math.PI);
      球Y += 0.16 * 涌 * k;
      球缩 += 0.18 * 涌;
      臂张 = -0.14 * 涌;
      核光 = 2.6;
    } else if (是特攻) {
      const 蓄 = 特相 < 0.4 ? 特相 / 0.4 : 1 - (特相 - 0.4) / 0.6;
      球Y += 0.32 * 蓄 * k;
      球缩 += 0.28 * 蓄;
      臂张 = 特相 < 0.4 ? -0.18 * 蓄 : 0.16 * (1 - 蓄);
      核光 = 3.2;
    } else if (是舞) {
      球Y += Math.abs(Math.sin(t * 5.2)) * 0.22 * k;
      臂张 = Math.sin(t * 5.2) * 0.12;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.78 ? Math.sin(((复相 - 0.45) / 0.33) * Math.PI) : 0;
      根Y = 2.0 * 落 * k;
      根缩Y = 1 - 0.18 * 压;
      根缩X = 1 + 0.14 * 压;
      根缩Z = 1 + 0.14 * 压;
    }

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      根Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      根缩X *= 1 + 0.12 * 重创.扁压;
      根缩Y *= 1 - 0.14 * 重创.扁压;
      根缩Z *= 1 + 0.12 * 重创.扁压;
    }

    this.磁球枢.position.set(0, 球Y, 0);
    this.磁球枢.scale.setScalar(球缩);
    this.磁球核材.emissiveIntensity = 核光;
    this.充能灯材.emissiveIntensity = 1.15 + (核光 - 1.5) * 0.55;
    for (const 臂 of this.护臂组) {
      臂.rotation.x = 臂张;
    }

    // 360度自由瞄准导能发射棱晶
    if (是攻 || 是特攻) {
      const 目标偏航 = Math.atan2(_目标本地.x, _目标本地.z);
      const 水平 = Math.max(0.25 * k, Math.hypot(_目标本地.x, _目标本地.z));
      const 目标俯仰 = Math.max(-0.75, Math.min(0.85, -Math.atan2(_目标本地.y - 球Y, 水平)));
      this.瞄准偏航 = 角度平滑追随(this.瞄准偏航, 目标偏航, 15, dt);
      this.瞄准俯仰 = 平滑阻尼(this.瞄准俯仰, 目标俯仰, 14, dt);
    } else {
      this.瞄准偏航 = 规范弧度(t * 0.75 * 活);
      this.瞄准俯仰 = 平滑阻尼(this.瞄准俯仰, 0, 8, dt);
    }
    this.导能瞄准枢.position.y = 球Y;
    this.导能瞄准枢.scale.setScalar(1);
    this.导能瞄准枢.rotation.y = this.瞄准偏航;
    this.导能俯仰枢.rotation.x = this.瞄准俯仰;

    this.根枢.position.set(0, 根Y, 0);
    this.根枢.rotation.set(0, 0, -惯.有效侧偏 * 0.12);
    this.根枢.scale.set(根缩X, 根缩Y, 根缩Z);

    // 触发专属电磁追踪球发射
    this.模型组.updateMatrixWorld(true);
    if (是攻 && 攻相 >= 0.22 && this.上次攻击轮 !== 攻轮) {
      this.上次攻击轮 = 攻轮;
      this.发射口锚点.getWorldPosition(_起点本地);
      this.模型组.worldToLocal(_起点本地);
      _发射向.subVectors(_目标本地, _起点本地);
      if (_发射向.lengthSq() < 1e-4) _发射向.set(Math.sin(this.瞄准偏航), 0, Math.cos(this.瞄准偏航));
      this.特效器.发射追踪弹(_起点本地, _发射向.normalize());
    } else if (是特攻) {
      const 特槽 = 特相 >= 0.72 ? 特轮 * 3 + 2 : 特相 >= 0.44 ? 特轮 * 3 + 1 : 特相 >= 0.16 ? 特轮 * 3 : -1;
      if (特槽 >= 0 && 特槽 !== this.上次特攻槽) {
        this.上次特攻槽 = 特槽;
        this.发射口锚点.getWorldPosition(_起点本地);
        this.模型组.worldToLocal(_起点本地);
        const 散 = ((特槽 % 3) - 1) * 0.35;
        this.导能俯仰枢.getWorldQuaternion(_发射四元数);
        _发射向.set(Math.sin(散), 0.25, Math.cos(散)).applyQuaternion(_发射四元数);
        this.模型组.getWorldQuaternion(_发射四元数).invert();
        _发射向.applyQuaternion(_发射四元数).normalize();
        this.特效器.发射追踪弹(_起点本地, _发射向);
      }
    }
    this.特效器.更新(dt, 时间, _目标本地, (是攻 || 是特攻) && 含预标);
  }
}

// ==========================================
// 2. 蓝方防御塔（未来科技风：装甲高塔配枪式摄像头炮台）
// ==========================================
export class 蓝方防御塔模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 塔身枢 = new THREE.Group();
  private 中柱体枢 = new THREE.Group();
  private 残桩组 = new THREE.Group();
  private 云台偏航枢 = new THREE.Group();
  private 摄像头俯仰枢 = new THREE.Group();
  private 枪管后坐枢 = new THREE.Group();
  private 领口雷达枢 = new THREE.Group();
  private 炮口左锚 = new THREE.Object3D();
  private 炮口右锚 = new THREE.Object3D();
  private 特效器!: 建筑攻爆特效器;
  private 外部攻击目标: THREE.Vector3 | null = null;
  private 上次攻击轮 = -1;
  private 上次特攻槽 = -1;
  private 死亡爆阶 = 0;
  private 碎块表: 建筑碎块项[] = [];
  private 炮口火球 = new THREE.Mesh();
  private 镜头灯材!: THREE.MeshStandardMaterial;
  private 枪灯材!: THREE.MeshStandardMaterial;
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 平滑偏航 = 0;
  private 平滑俯仰 = 0;

  constructor() {
    super('npc_blue_tower', '蓝方防御塔', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  设置攻击目标(世界坐标: THREE.Vector3 | null) {
    this.外部攻击目标 = 世界坐标 ? 世界坐标.clone() : null;
  }

  触发爆炸(世界坐标?: THREE.Vector3) {
    const k = Number(this.参数.体格大小) || 1.0;
    if (世界坐标) {
      this.模型组.updateMatrixWorld(true);
      _起点本地.copy(世界坐标);
      this.模型组.worldToLocal(_起点本地);
      this.特效器?.触发命中爆炸(_起点本地);
    } else {
      _起点本地.set(0, 2.85 * k, 0);
      this.特效器?.触发摧毁爆炸(_起点本地);
    }
  }

  设置动作(动作: 动作类型, 强制重置 = false) {
    const 旧动作 = this.当前动作;
    super.设置动作(动作, 强制重置);
    if (强制重置 || 旧动作 !== 动作) {
      this.上次攻击轮 = -1;
      this.上次特攻槽 = -1;
      this.死亡爆阶 = 0;
      if (动作 !== '死亡') {
        this.特效器?.清理爆炸(true);
        this.恢复完整态();
      }
      if (动作 !== '普通攻击' && 动作 !== '左攻击' && 动作 !== '右攻击' && 动作 !== '特殊攻击') {
        this.特效器?.清理攻击弹();
      }
    }
  }

  private 恢复完整态() {
    const k = Number(this.参数.体格大小) || 1.0;
    this.中柱体枢.visible = true;
    this.残桩组.visible = false;
    this.云台偏航枢.visible = true;
    this.云台偏航枢.position.set(0, 2.84 * k, 0);
    this.云台偏航枢.rotation.set(0, this.平滑偏航, 0);
    this.摄像头俯仰枢.rotation.set(this.平滑俯仰, 0, 0);
    重置碎块表(this.碎块表);
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '巡检频率', 类型: '数字', 最小值: 0.5, 最大值: 2.0, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 4.35 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.塔身枢 = new THREE.Group();
    this.中柱体枢 = new THREE.Group();
    this.残桩组 = new THREE.Group();
    this.残桩组.visible = false;
    this.云台偏航枢 = new THREE.Group();
    this.摄像头俯仰枢 = new THREE.Group();
    this.枪管后坐枢 = new THREE.Group();
    this.领口雷达枢 = new THREE.Group();
    this.碎块表 = [];
    this.上次攻击轮 = -1;
    this.上次特攻槽 = -1;
    this.死亡爆阶 = 0;

    this.模型组.add(this.根枢);
    this.根枢.add(this.塔身枢);
    this.塔身枢.add(this.中柱体枢, this.残桩组, this.云台偏航枢);
    this.中柱体枢.add(this.领口雷达枢);
    this.云台偏航枢.add(this.摄像头俯仰枢);

    this.特效器 = new 建筑攻爆特效器('blue_tower', k);
    this.标记非导出特效(this.特效器.特效根组);
    this.模型组.add(this.特效器.特效根组);

    const 科技纹 = 获取蓝方科技纹();
    const 钛白甲 = 光滑着色(0xf1f5f9);
    const 钴蓝甲 = 科技纹
      ? new THREE.MeshStandardMaterial({ map: 科技纹, metalness: 0.45, roughness: 0.34 })
      : 光滑着色(0x2563eb);
    const 深合金 = 金属着色(0x1e293b);
    const 枪钢材 = 金属着色(0x475569);
    const 亮钢材 = 金属着色(0x94a3b8);
    const 焦黑甲 = 粗糙着色(0x0f172a);
    const 光学玻璃 = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.55,
    });
    this.镜头灯材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });
    this.枪灯材 = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });

    // 1. 接地八角重装底座 + 地脚锚栓（保留于残墟基座）
    const 塔基 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 0],
          [1.36 * k, 0],
          [1.36 * k, 0.14 * k],
          [1.14 * k, 0.30 * k],
          [0.90 * k, 0.46 * k],
          [0, 0.46 * k],
        ],
        8
      ),
      深合金
    );
    塔基.rotation.y = Math.PI / 8;
    塔基.castShadow = true;
    塔基.receiveShadow = true;
    this.塔身枢.add(塔基);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const 锚枢 = new THREE.Group();
      锚枢.rotation.y = a;
      const 地锚 = new THREE.Mesh(创建圆角方体几何(0.28 * k, 0.12 * k, 0.24 * k, 0.015 * k), 枪钢材);
      地锚.position.set(0, 0.06 * k, 1.32 * k);
      锚枢.add(地锚);
      this.塔身枢.add(锚枢);
    }

    // 渐缩流线科技塔柱（由 y=0.38 起至 y=2.66，放入中柱体枢，死亡时整段炸碎）
    const 塔柱 = new THREE.Mesh(构造八角渐缩塔柱几何(0.84 * k, 0.56 * k, 2.34 * k, 8), 钴蓝甲);
    塔柱.position.y = 0.34 * k;
    塔柱.castShadow = true;
    this.中柱体枢.add(塔柱);

    // 塔腰中段装甲箍环 + 4个发光散热格栅
    const 塔腰环 = new THREE.Mesh(new THREE.CylinderGeometry(0.76 * k, 0.80 * k, 0.18 * k, 8), 亮钢材);
    塔腰环.position.y = 1.44 * k;
    塔腰环.rotation.y = Math.PI / 8;
    this.中柱体枢.add(塔腰环);

    // 4道垂直钛白装甲肋板与发光能流槽
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const 支枢 = new THREE.Group();
      支枢.rotation.y = a;

      const 稳翼 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.56 * k, 0.54 * k, 0.025 * k), 钛白甲);
      稳翼.position.set(0, 0.37 * k, 0.94 * k);
      稳翼.rotation.x = 0.34;
      支枢.add(稳翼);

      const 护肋 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 1.92 * k, 0.18 * k, 0.022 * k), 钛白甲);
      护肋.position.set(0, 1.42 * k, 0.68 * k);
      护肋.rotation.x = 0.11;
      支枢.add(护肋);

      const 导光条 = new THREE.Mesh(创建圆角方体几何(0.06 * k, 1.52 * k, 0.06 * k, 0.01 * k), this.镜头灯材);
      导光条.position.set(0, 1.44 * k, 0.76 * k);
      导光条.rotation.x = 0.11;
      支枢.add(导光条);

      const 散热窗 = new THREE.Mesh(创建圆角方体几何(0.22 * k, 0.22 * k, 0.10 * k, 0.01 * k), 深合金);
      散热窗.position.set(0, 1.44 * k, 0.78 * k);
      散热窗.rotation.y = Math.PI / 4;
      支枢.add(散热窗);

      this.中柱体枢.add(支枢);
    }

    // 颈部旋转轴承项圈 + 护领 + 旋转扫描雷达环
    const 塔领盘 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 2.60 * k],
          [0.72 * k, 2.60 * k],
          [0.78 * k, 2.74 * k],
          [0.64 * k, 2.86 * k],
          [0, 2.86 * k],
        ],
        12
      ),
      深合金
    );
    this.中柱体枢.add(塔领盘);

    const 领光环 = new THREE.Mesh(new THREE.TorusGeometry(0.75 * k, 0.028 * k, 8, 24), this.镜头灯材);
    领光环.rotation.x = Math.PI / 2;
    领光环.position.y = 2.74 * k;
    this.中柱体枢.add(领光环);

    this.领口雷达枢.position.set(0, 2.74 * k, 0);
    const 扫描翼 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.10 * k, 0.14 * k, 0.01 * k), 钛白甲);
    扫描翼.position.set(0, 0, 0.80 * k);
    const 扫描灯 = new THREE.Mesh(创建圆角方体几何(0.10 * k, 0.04 * k, 0.04 * k, 0.005 * k), this.镜头灯材);
    扫描灯.position.set(0, 0, 0.88 * k);
    this.领口雷达枢.add(扫描翼, 扫描灯);

    // 2. 云台偏航枢 (y=2.84) + U型双臂支架 + 双液压俯仰推杆 + 摄像头俯仰枢
    this.云台偏航枢.position.set(0, 2.84 * k, 0);

    const 云台转盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * k, 0.54 * k, 0.22 * k, 16), 枪钢材);
    云台转盘.position.y = 0.08 * k;
    this.云台偏航枢.add(云台转盘);

    for (const sx of [-1, 1]) {
      const 支架臂 = new THREE.Mesh(创建圆角方体几何(0.11 * k, 0.54 * k, 0.22 * k, 0.02 * k), 钛白甲);
      支架臂.position.set(sx * 0.44 * k, 0.30 * k, -0.04 * k);
      this.云台偏航枢.add(支架臂);

      const 轴帽 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.11 * k, 0.08 * k, 12), 深合金);
      轴帽.rotation.z = Math.PI / 2;
      轴帽.position.set(sx * 0.49 * k, 0.50 * k, -0.04 * k);
      this.云台偏航枢.add(轴帽);

      // 液压俯仰推杆
      const 液压筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.042 * k, 0.36 * k, 8), 亮钢材);
      液压筒.position.set(sx * 0.28 * k, 0.26 * k, -0.22 * k);
      液压筒.rotation.x = 0.42;
      this.云台偏航枢.add(液压筒);
    }

    this.摄像头俯仰枢.position.set(0, 0.50 * k, -0.04 * k);

    // 3. 枪式高清智能摄像头炮首（遮光帽檐内环肋 + 双通讯天线 + 侧装甲腮板 + 并联重型轨道步枪）
    const 机壳形 = new THREE.Shape();
    机壳形.moveTo(-0.56 * k, -0.24 * k);
    机壳形.lineTo(0.44 * k, -0.24 * k);
    机壳形.lineTo(0.68 * k, 0.24 * k);
    机壳形.lineTo(-0.46 * k, 0.26 * k);
    机壳形.lineTo(-0.62 * k, 0.08 * k);
    机壳形.closePath();
    const 机壳体 = new THREE.Mesh(居中挤出(机壳形, 0.68 * k, 0.025 * k, 0.02 * k, 2, 10), 钛白甲);
    机壳体.rotation.y = -Math.PI / 2;
    机壳体.castShadow = true;
    this.摄像头俯仰枢.add(机壳体);

    // 左右侧装甲颊板 + 状态灯条
    for (const sx of [-1, 1]) {
      const 颊板 = new THREE.Mesh(创建圆角方体几何(0.06 * k, 0.26 * k, 0.62 * k, 0.015 * k), 钴蓝甲);
      颊板.position.set(sx * 0.36 * k, 0.06 * k, -0.04 * k);
      this.摄像头俯仰枢.add(颊板);
    }

    // 顶部钴蓝护脊 + 双通讯天线 + 顶微型雷达球 + 监控指示红灯
    const 顶护盖 = new THREE.Mesh(创建圆角方体几何(0.46 * k, 0.12 * k, 0.88 * k, 0.022 * k), 钴蓝甲);
    顶护盖.position.set(0, 0.27 * k, 0.02 * k);
    this.摄像头俯仰枢.add(顶护盖);

    const 刀片天线 = new THREE.Mesh(创建圆角方体几何(0.05 * k, 0.34 * k, 0.14 * k, 0.01 * k), 深合金);
    刀片天线.position.set(-0.14 * k, 0.45 * k, -0.28 * k);
    刀片天线.rotation.x = -0.24;
    this.摄像头俯仰枢.add(刀片天线);

    const 细鞭天线 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.020 * k, 0.44 * k, 8), 亮钢材);
    细鞭天线.position.set(0.16 * k, 0.50 * k, -0.32 * k);
    细鞭天线.rotation.x = -0.18;
    this.摄像头俯仰枢.add(细鞭天线);

    const 录制红灯 = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 10, 8), this.枪灯材);
    录制红灯.position.set(0.16 * k, 0.34 * k, 0.36 * k);
    this.摄像头俯仰枢.add(录制红灯);

    // 后端散热鳍片 + 尾插线口
    for (let f = -1; f <= 1; f++) {
      const 鳍片 = new THREE.Mesh(创建圆角方体几何(0.56 * k, 0.06 * k, 0.18 * k, 0.01 * k), 深合金);
      鳍片.position.set(0, f * 0.10 * k, -0.56 * k);
      this.摄像头俯仰枢.add(鳍片);
    }

    // 正面大光学镜头组（深嵌黑罩环 + 蓝宝石凸透镜 + 6颗红外补光灯 + 4枚锁环螺丝）
    const 镜头外圈 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.26 * k, 0.22 * k, 20), 深合金);
    镜头外圈.rotation.x = Math.PI / 2;
    镜头外圈.position.set(0, -0.01 * k, 0.46 * k);
    this.摄像头俯仰枢.add(镜头外圈);

    const 镜头护环 = new THREE.Mesh(new THREE.TorusGeometry(0.225 * k, 0.025 * k, 8, 22), 钴蓝甲);
    镜头护环.position.set(0, -0.01 * k, 0.56 * k);
    this.摄像头俯仰枢.add(镜头护环);

    const 主镜片 = new THREE.Mesh(new THREE.SphereGeometry(0.185 * k, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), 光学玻璃);
    主镜片.rotation.x = Math.PI / 2;
    主镜片.scale.set(1, 0.45, 1);
    主镜片.position.set(0, -0.01 * k, 0.51 * k);
    this.摄像头俯仰枢.add(主镜片);

    const 瞳芯光圈 = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * k, 0.072 * k, 0.04 * k, 16), this.镜头灯材);
    瞳芯光圈.rotation.x = Math.PI / 2;
    瞳芯光圈.position.set(0, -0.01 * k, 0.54 * k);
    this.摄像头俯仰枢.add(瞳芯光圈);

    for (let d = 0; d < 6; d++) {
      const a = (d * Math.PI) / 3;
      const 红外灯 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * k, 8, 6), this.枪灯材);
      红外灯.position.set(Math.cos(a) * 0.195 * k, -0.01 * k + Math.sin(a) * 0.195 * k, 0.555 * k);
      this.摄像头俯仰枢.add(红外灯);
    }

    // 4. 一体式下挂双联电磁步枪（紧锁枪匣 + 左侧供弹盒 + 平齐测距窗 + 散热枪衣双管）
    const 枪匣架 = new THREE.Mesh(创建圆角方体几何(0.68 * k, 0.20 * k, 0.58 * k, 0.024 * k), 枪钢材);
    枪匣架.position.set(0, -0.25 * k, 0.08 * k);
    this.摄像头俯仰枢.add(枪匣架);

    const 弹匣箱 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 0.24 * k, 0.36 * k, 0.02 * k), 钴蓝甲);
    弹匣箱.position.set(-0.38 * k, -0.22 * k, 0.02 * k);
    this.摄像头俯仰枢.add(弹匣箱);

    const 测距窗 = new THREE.Mesh(创建圆角方体几何(0.14 * k, 0.18 * k, 0.34 * k, 0.02 * k), 深合金);
    测距窗.position.set(0.36 * k, -0.10 * k, 0.14 * k);
    this.摄像头俯仰枢.add(测距窗);
    const 测距光瞳 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.03 * k, 12), this.镜头灯材);
    测距光瞳.rotation.x = Math.PI / 2;
    测距光瞳.position.set(0.36 * k, -0.10 * k, 0.31 * k);
    this.摄像头俯仰枢.add(测距光瞳);

    // 枪管后坐枢（双联主步枪管 + 散热护箍 + 制退器 + 开火闪光球）
    this.枪管后坐枢.position.set(0, -0.26 * k, 0.36 * k);
    this.摄像头俯仰枢.add(this.枪管后坐枢);

    const 枪管线 = [
      new THREE.Vector2(0, -0.06 * k),
      new THREE.Vector2(0.062 * k, -0.06 * k),
      new THREE.Vector2(0.062 * k, 0.20 * k),
      new THREE.Vector2(0.048 * k, 0.22 * k),
      new THREE.Vector2(0.048 * k, 0.50 * k),
      new THREE.Vector2(0.064 * k, 0.54 * k),
      new THREE.Vector2(0.064 * k, 0.64 * k),
      new THREE.Vector2(0.040 * k, 0.64 * k),
      new THREE.Vector2(0, 0.64 * k),
    ];
    const 枪管几 = new THREE.LatheGeometry(枪管线, 14);
    枪管几.rotateX(Math.PI / 2);

    for (const bx of [-0.13, 0.13]) {
      const 枪管 = new THREE.Mesh(枪管几, 深合金);
      枪管.position.x = bx * k;
      枪管.castShadow = true;
      this.枪管后坐枢.add(枪管);

      const 枪管蓝槽 = new THREE.Mesh(创建圆角方体几何(0.028 * k, 0.034 * k, 0.36 * k, 0.008 * k), this.镜头灯材);
      枪管蓝槽.position.set(bx * k, 0.052 * k, 0.34 * k);
      this.枪管后坐枢.add(枪管蓝槽);

      for (const rz of [0.16, 0.28, 0.40]) {
        const 散热箍 = new THREE.Mesh(new THREE.TorusGeometry(0.058 * k, 0.012 * k, 6, 12), 亮钢材);
        散热箍.position.set(bx * k, 0, rz * k);
        this.枪管后坐枢.add(散热箍);
      }
    }

    const 双管桥夹 = new THREE.Mesh(创建圆角方体几何(0.32 * k, 0.08 * k, 0.12 * k, 0.012 * k), 钛白甲);
    双管桥夹.position.set(0, 0, 0.22 * k);
    this.枪管后坐枢.add(双管桥夹);

    this.炮口火球 = new THREE.Mesh(
      new THREE.SphereGeometry(0.11 * k, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.炮口火球.position.set(0, 0, 0.72 * k);
    this.炮口火球.visible = false;
    this.标记非导出特效(this.炮口火球);
    this.枪管后坐枢.add(this.炮口火球);

    this.炮口左锚 = new THREE.Object3D();
    this.炮口左锚.position.set(-0.13 * k, 0, 0.72 * k);
    this.炮口右锚 = new THREE.Object3D();
    this.炮口右锚.position.set(0.13 * k, 0, 0.72 * k);
    this.枪管后坐枢.add(this.炮口左锚, this.炮口右锚);

    // 5. 死亡爆碎残桩组 + 32块塔柱/装甲/电容碎块
    const 断塔桩 = new THREE.Mesh(
      构造断桩锯齿冠几何(0.32 * k, 0.76 * k, 0.44 * k, 0.36 * k, 8, 3042),
      钴蓝甲
    );
    断塔桩.position.y = 0.34 * k;
    断塔桩.castShadow = true;
    this.残桩组.add(断塔桩);

    const 焦芯井 = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * k, 0.56 * k, 0.22 * k, 10), 焦黑甲);
    焦芯井.position.y = 0.54 * k;
    this.残桩组.add(焦芯井);

    for (let r = 0; r < 5; r++) {
      const a = (r * Math.PI * 2) / 5 + 0.3;
      const 断筋 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.028 * k, 0.46 * k, 6), 亮钢材);
      断筋.position.set(Math.cos(a) * 0.44 * k, 0.76 * k, Math.sin(a) * 0.44 * k);
      断筋.rotation.set(Math.sin(a) * 0.45, a, -Math.cos(a) * 0.52);
      this.残桩组.add(断筋);
    }
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI + Math.PI / 4;
      const 断翼根 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.32 * k, 0.42 * k, 0.02 * k), 钛白甲);
      断翼根.position.set(Math.cos(a) * 0.90 * k, 0.26 * k, Math.sin(a) * 0.90 * k);
      断翼根.rotation.y = a + Math.PI / 2;
      断翼根.rotation.x = 0.55;
      this.残桩组.add(断翼根);
    }

    const 碎Rng = 创建伪随机(8821);
    const 柱碎几 = 构造不规则碎石几何(0.24 * k, 8825);
    const 肋甲碎几 = 创建圆角方体几何(0.20 * k, 0.62 * k, 0.16 * k, 0.02 * k);
    const 环段碎几 = new THREE.TorusGeometry(0.68 * k, 0.06 * k, 6, 10, Math.PI * 0.46);
    const 电晶碎几 = new THREE.OctahedronGeometry(0.13 * k, 0);

    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32 + (碎Rng() - 0.5) * 0.22;
      let mesh: THREE.Object3D;
      let 材质: THREE.MeshStandardMaterial | undefined;
      let 初亮: number | undefined;
      let 起Y = (0.85 + 碎Rng() * 1.85) * k;
      let 起R = (0.35 + 碎Rng() * 0.48) * k;
      let 落地Y = 0.09 * k;

      if (i < 8) {
        mesh = new THREE.Mesh(柱碎几, i % 2 === 0 ? 钴蓝甲 : 焦黑甲);
        mesh.scale.setScalar(0.8 + 碎Rng() * 0.55);
        落地Y = 0.11 * k;
      } else if (i < 14) {
        mesh = new THREE.Mesh(肋甲碎几, i % 2 === 0 ? 钛白甲 : 枪钢材);
        mesh.scale.setScalar(0.75 + 碎Rng() * 0.45);
        起Y = (1.2 + 碎Rng() * 1.4) * k;
        落地Y = 0.08 * k;
      } else if (i < 18) {
        mesh = new THREE.Mesh(环段碎几, i % 2 === 0 ? 亮钢材 : 钴蓝甲);
        mesh.scale.setScalar(0.58 + 碎Rng() * 0.35);
        起Y = (1.45 + 碎Rng() * 1.25) * k;
        落地Y = 0.06 * k;
      } else if (i < 24) {
        材质 = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 2.1,
          roughness: 0.2,
          metalness: 0.2,
        });
        初亮 = 2.1;
        mesh = new THREE.Mesh(电晶碎几, 材质);
        mesh.scale.set(0.8, 1.35, 0.8);
        起Y = (1.6 + 碎Rng() * 1.3) * k;
        落地Y = 0.07 * k;
      } else {
        mesh = new THREE.Mesh(构造不规则碎石几何(0.15 * k, 8900 + i), i % 2 === 0 ? 深合金 : 钛白甲);
        起Y = (0.65 + 碎Rng() * 1.6) * k;
        落地Y = 0.07 * k;
      }
      mesh.castShadow = true;
      this.塔身枢.add(mesh);
      const 初速水 = (2.1 + 碎Rng() * 3.1) * k;
      const 初速高 = (2.2 + 碎Rng() * 3.4) * k;
      this.碎块表.push({
        网格: mesh,
        起位: new THREE.Vector3(Math.cos(a) * 起R, 起Y, Math.sin(a) * 起R),
        初旋: new THREE.Euler(碎Rng() * 3, 碎Rng() * 3, 碎Rng() * 3),
        初速: new THREE.Vector3(Math.cos(a) * 初速水, 初速高, Math.sin(a) * 初速水),
        角速: new THREE.Vector3((碎Rng() - 0.5) * 12, (碎Rng() - 0.5) * 10, (碎Rng() - 0.5) * 12),
        落地Y,
        落旋X: i >= 8 && i < 18 ? Math.PI / 2 : (碎Rng() - 0.5) * 0.5,
        落旋Z: (碎Rng() - 0.5) * 0.45,
        弹跳: 0.34,
        重力: 12.6,
        材质,
        初亮,
      });
    }
    校准并重置碎块表(this.碎块表, k);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.46 * k, -1.25 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽';

    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻周期 = 0.64;
    const 攻轮 = Math.floor(t / 攻周期);
    const 攻相 = 是攻 ? (t % 攻周期) / 攻周期 : 0;
    const 特周期 = 1.05;
    const 特轮 = Math.floor(t / 特周期);
    const 特相 = 是特攻 ? (t % 特周期) / 特周期 : 0;

    const 含预标 = 解析结构目标点(this, this.当前动作, t, k, this.外部攻击目标, 环境, _目标本地);

    let 目标偏航 = Math.sin(t * 1.15 * 活) * 0.56;
    let 目标俯仰 = 0.06 + Math.sin(t * 2.3 * 活) * 0.05;
    let 枪后坐 = 0;
    let 开火亮 = false;
    let 根Y = 0;
    let 根旋X = 0;
    let 根旋Z = -惯.有效侧偏 * 0.14;
    let 根缩X = 1;
    let 根缩Y = 1;
    let 根缩Z = 1;

    if (是亡) {
      const 爆点 = 0.18;
      this.炮口火球.visible = false;
      if (t < 爆点) {
        const u = t / 爆点;
        const 抖 = Math.sin(t * 92) * 0.055 * u;
        this.恢复完整态();
        this.云台偏航枢.rotation.y = this.平滑偏航 + Math.sin(t * 48) * 0.35 * u;
        this.摄像头俯仰枢.rotation.x = this.平滑俯仰 - 0.25 * u;
        this.镜头灯材.emissiveIntensity = 1.5 + 2.6 * u;
        this.枪灯材.emissiveIntensity = 1.4 + 2.4 * u;
        this.根枢.position.set(抖 * k, 0, Math.cos(t * 78) * 0.03 * u * k);
        this.根枢.rotation.set(0, 0, 抖 * 0.7);
        this.根枢.scale.set(1, 1, 1);

        if (this.死亡爆阶 < 1 && t >= 0.05) {
          this.死亡爆阶 = 1;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 2.0 * k, 0);
          this.特效器.触发命中爆炸(_起点本地);
        }
      } else {
        const 爆后 = t - 爆点;
        this.中柱体枢.visible = false;
        this.残桩组.visible = true;
        this.云台偏航枢.visible = true;

        // 重型机枪云台沿抛物线脱离坠毁砸落地面 (y=2.84k -> 0.50k)
        const g = 14.5 * k;
        const vy0 = 2.6 * k;
        const yStart = 2.84 * k;
        const yLand = 0.50 * k;
        const tHit = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (yStart - yLand))) / g;
        const vyBounce = 0.28 * (g * tHit - vy0);
        const dtBounce = (2 * vyBounce) / g;

        let headX = 1.24 * k;
        let headZ = 0.72 * k;
        let headY = yLand;
        let headRotX = 0.28;
        let headRotZ = 1.24;

        if (爆后 < tHit) {
          const r = 爆后 / tHit;
          headX = 1.05 * k * r;
          headZ = 0.62 * k * r;
          headY = Math.max(yLand, yStart + vy0 * 爆后 - 0.5 * g * 爆后 * 爆后);
          headRotX = 0.28 * r;
          headRotZ = 1.24 * r;
        } else if (爆后 < tHit + dtBounce) {
          const u1 = 爆后 - tHit;
          const b = u1 / dtBounce;
          headX = (1.05 + 0.19 * b) * k;
          headZ = (0.62 + 0.10 * b) * k;
          headY = Math.max(yLand, yLand + vyBounce * u1 - 0.5 * g * u1 * u1);
        }

        this.云台偏航枢.position.set(headX, headY, headZ);
        this.云台偏航枢.rotation.set(headRotX, this.平滑偏航 + 0.45, headRotZ);
        this.摄像头俯仰枢.rotation.set(0.32, 0, 0);

        const 震衰 = Math.exp(-爆后 * 7.5);
        this.根枢.position.set(Math.sin(t * 54) * 0.03 * 震衰 * k, 0, 0);
        this.根枢.rotation.set(0, 0, Math.sin(t * 42) * 0.02 * 震衰);
        this.根枢.scale.set(1, 1, 1);

        const 短路闪 = 爆后 < 1.9 && Math.sin(t * 32) > 0.68 ? 0.8 * Math.exp(-爆后 * 0.9) : 0.04;
        this.镜头灯材.emissiveIntensity = 短路闪;
        this.枪灯材.emissiveIntensity = 0.03;

        步进碎块物理(this.碎块表, 爆后, k);

        if (this.死亡爆阶 < 2) {
          this.死亡爆阶 = 2;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 1.95 * k, 0);
          this.特效器.触发摧毁爆炸(_起点本地);
        } else if (this.死亡爆阶 < 3 && 爆后 >= 0.11) {
          this.死亡爆阶 = 3;
          _起点本地.set(0.25 * k, 2.75 * k, 0.20 * k);
          this.特效器.触发命中爆炸(_起点本地);
        } else if (this.死亡爆阶 < 4 && 爆后 >= tHit) {
          this.死亡爆阶 = 4;
          _起点本地.set(1.05 * k, 0.55 * k, 0.62 * k);
          this.特效器.触发命中爆炸(_起点本地);
        }
      }
      this.特效器.更新(dt, 时间, _目标本地, false);
      return;
    }

    this.恢复完整态();
    this.镜头灯材.emissiveIntensity = 1.35 + Math.sin(t * 4.5) * 0.2;
    this.枪灯材.emissiveIntensity = 1.2 + Math.sin(t * 8.0) * 0.45;

    if (是攻) {
      const 水平 = Math.max(0.25 * k, Math.hypot(_目标本地.x, _目标本地.z));
      目标偏航 = Math.atan2(_目标本地.x, _目标本地.z);
      目标俯仰 = Math.max(-0.85, Math.min(0.95, -Math.atan2(_目标本地.y - 3.08 * k, 水平)));
      const 脉冲 = 攻相 < 0.28 ? 1 - 攻相 / 0.28 : 0;
      枪后坐 = -0.16 * 脉冲 * k;
      目标俯仰 -= 0.05 * 脉冲;
      开火亮 = 攻相 < 0.24;
    } else if (是特攻) {
      const 水平 = Math.max(0.25 * k, Math.hypot(_目标本地.x, _目标本地.z));
      目标偏航 = Math.atan2(_目标本地.x, _目标本地.z);
      目标俯仰 = Math.max(-0.85, Math.min(0.95, -Math.atan2(_目标本地.y - 3.08 * k, 水平)));
      const 连射波 = (特相 * 3) % 1;
      枪后坐 = -(连射波 < 0.35 ? 1 - 连射波 / 0.35 : 0) * 0.20 * k;
      开火亮 = 连射波 < 0.28;
    } else if (是舞) {
      目标偏航 = Math.sin(t * 4.8) * 0.45;
      目标俯仰 = -0.18 + Math.abs(Math.sin(t * 5.6)) * 0.28;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.78 ? Math.sin(((复相 - 0.45) / 0.33) * Math.PI) : 0;
      根Y = 2.1 * 落 * k;
      根缩Y = 1 - 0.20 * 压;
      根缩X = 1 + 0.14 * 压;
      根缩Z = 1 + 0.14 * 压;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      目标偏航 = Math.sin(t * 9.0) * 0.72;
      根旋Z = Math.sin(t * 7.0) * 0.12;
    }

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      根Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      根旋Z += -重创.推向 * 0.18 * 重创.包络;
      根缩X *= 1 + 0.10 * 重创.扁压;
      根缩Y *= 1 - 0.13 * 重创.扁压;
      根缩Z *= 1 + 0.10 * 重创.扁压;
    }

    this.平滑偏航 = 角度平滑追随(this.平滑偏航, 目标偏航, 14, dt);
    this.平滑俯仰 = 平滑阻尼(this.平滑俯仰, 目标俯仰, 14, dt);

    this.云台偏航枢.rotation.y = this.平滑偏航;
    this.摄像头俯仰枢.rotation.x = this.平滑俯仰;
    this.领口雷达枢.rotation.y = -t * 2.2 * 活;
    this.枪管后坐枢.position.z = 0.36 * k + 枪后坐;
    this.炮口火球.visible = 开火亮;
    this.炮口火球.scale.setScalar(0.85 + Math.sin(t * 45) * 0.25);

    this.根枢.position.set(0, 根Y, 0);
    this.根枢.rotation.set(根旋X, 0, 根旋Z);
    this.根枢.scale.set(根缩X, 根缩Y, 根缩Z);

    this.模型组.updateMatrixWorld(true);
    if (是攻 && 攻相 >= 0.06 && this.上次攻击轮 !== 攻轮) {
      this.上次攻击轮 = 攻轮;
      const 选口 = 攻轮 % 2 === 0 ? this.炮口左锚 : this.炮口右锚;
      选口.getWorldPosition(_起点本地);
      this.模型组.worldToLocal(_起点本地);
      this.摄像头俯仰枢.getWorldQuaternion(_发射四元数);
      _发射向.set(0, 0, 1).applyQuaternion(_发射四元数);
      this.模型组.getWorldQuaternion(_发射四元数).invert();
      _发射向.applyQuaternion(_发射四元数).normalize();
      this.特效器.发射追踪弹(_起点本地, _发射向);
    } else if (是特攻) {
      const 特槽 = 特相 >= 0.68 ? 特轮 * 3 + 2 : 特相 >= 0.42 ? 特轮 * 3 + 1 : 特相 >= 0.16 ? 特轮 * 3 : -1;
      if (特槽 >= 0 && 特槽 !== this.上次特攻槽) {
        this.上次特攻槽 = 特槽;
        const 选口 = 特槽 % 2 === 0 ? this.炮口左锚 : this.炮口右锚;
        选口.getWorldPosition(_起点本地);
        this.模型组.worldToLocal(_起点本地);
        this.摄像头俯仰枢.getWorldQuaternion(_发射四元数);
        _发射向.set(0, 0, 1).applyQuaternion(_发射四元数);
        this.模型组.getWorldQuaternion(_发射四元数).invert();
        _发射向.applyQuaternion(_发射四元数).normalize();
        this.特效器.发射追踪弹(_起点本地, _发射向);
      }
    }
    this.特效器.更新(dt, 时间, _目标本地, (是攻 || 是特攻) && 含预标);
  }
}

// ==========================================
// 3. 红方主水晶（部落风：骨角岩坛巢穴拱卫巨大熔岩龙蛋）
// ==========================================
export class 红方主水晶模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 岩坛枢 = new THREE.Group();
  private 破巢残壳组 = new THREE.Group();
  private 龙蛋枢 = new THREE.Group();
  private 烬火环枢 = new THREE.Group();
  private 龙炎射口枢 = new THREE.Group();
  private 龙炎俯仰枢 = new THREE.Group();
  private 龙炎发射锚 = new THREE.Object3D();
  private 特效器!: 建筑攻爆特效器;
  private 外部攻击目标: THREE.Vector3 | null = null;
  private 龙炎偏航 = 0;
  private 龙炎俯仰 = 0;
  private 上次攻击轮 = -1;
  private 上次特攻槽 = -1;
  private 死亡爆阶 = 0;
  private 火盆焰组: THREE.Mesh[] = [];
  private 羽旗组: THREE.Mesh[] = [];
  private 龙角组: THREE.Group[] = [];
  private 火盆枢组: THREE.Group[] = [];
  private 碎块表: 建筑碎块项[] = [];
  private 龙蛋材!: THREE.MeshStandardMaterial;
  private 焰材!: THREE.MeshStandardMaterial;
  private 残浆材!: THREE.MeshStandardMaterial;
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();

  constructor() {
    super('npc_red_nexus', '红方主水晶', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  设置攻击目标(世界坐标: THREE.Vector3 | null) {
    this.外部攻击目标 = 世界坐标 ? 世界坐标.clone() : null;
  }

  触发爆炸(世界坐标?: THREE.Vector3) {
    const k = Number(this.参数.体格大小) || 1.0;
    if (世界坐标) {
      this.模型组.updateMatrixWorld(true);
      _起点本地.copy(世界坐标);
      this.模型组.worldToLocal(_起点本地);
      this.特效器?.触发命中爆炸(_起点本地);
    } else {
      _起点本地.set(0, 1.95 * k, 0);
      this.特效器?.触发摧毁爆炸(_起点本地);
    }
  }

  设置动作(动作: 动作类型, 强制重置 = false) {
    const 旧动作 = this.当前动作;
    super.设置动作(动作, 强制重置);
    if (强制重置 || 旧动作 !== 动作) {
      this.上次攻击轮 = -1;
      this.上次特攻槽 = -1;
      this.死亡爆阶 = 0;
      if (动作 !== '死亡') {
        this.特效器?.清理爆炸(true);
        this.恢复完整态();
      }
      if (动作 !== '普通攻击' && 动作 !== '左攻击' && 动作 !== '右攻击' && 动作 !== '特殊攻击') {
        this.特效器?.清理攻击弹();
      }
    }
  }

  private 恢复完整态() {
    this.龙蛋枢.visible = true;
    this.烬火环枢.visible = true;
    this.龙炎射口枢.visible = true;
    this.破巢残壳组.visible = false;
    for (let i = 0; i < this.龙角组.length; i++) {
      this.龙角组[i].visible = true;
      this.龙角组[i].rotation.x = 0;
    }
    for (let i = 0; i < this.火盆枢组.length; i++) {
      this.火盆枢组[i].visible = true;
      this.火盆枢组[i].rotation.x = 0;
    }
    for (const 焰 of this.火盆焰组) 焰.visible = true;
    重置碎块表(this.碎块表);
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '孵化脉动', 类型: '数字', 最小值: 0.5, 最大值: 2.0, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 3.85 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.岩坛枢 = new THREE.Group();
    this.破巢残壳组 = new THREE.Group();
    this.破巢残壳组.visible = false;
    this.龙蛋枢 = new THREE.Group();
    this.烬火环枢 = new THREE.Group();
    this.龙炎射口枢 = new THREE.Group();
    this.龙炎俯仰枢 = new THREE.Group();
    this.火盆焰组 = [];
    this.羽旗组 = [];
    this.龙角组 = [];
    this.火盆枢组 = [];
    this.碎块表 = [];
    this.上次攻击轮 = -1;
    this.上次特攻槽 = -1;
    this.死亡爆阶 = 0;

    this.模型组.add(this.根枢);
    this.根枢.add(this.岩坛枢, this.破巢残壳组, this.龙蛋枢, this.烬火环枢, this.龙炎射口枢);

    this.特效器 = new 建筑攻爆特效器('red_nexus', k);
    this.标记非导出特效(this.特效器.特效根组);
    this.模型组.add(this.特效器.特效根组);

    const 岩纹 = 获取玄武岩纹();
    const 黑岩材 = 岩纹
      ? new THREE.MeshStandardMaterial({ map: 岩纹, roughness: 0.88 })
      : 粗糙着色(0x292524);
    const 焦木纹 = 获取哨塔木纹();
    const 部落木材 = 焦木纹
      ? new THREE.MeshStandardMaterial({ map: 焦木纹, roughness: 0.82 })
      : 粗糙着色(0x5c3317);
    const 骨角材 = 光滑着色(0xe7d5b8);
    const 战红材 = 粗糙着色(0xdc2626);
    const 深皮材 = 粗糙着色(0x271a14);
    const 焦炭材 = 粗糙着色(0x1c1917);
    const 铜箍材 = 金属着色(0xb45309);
    const 晶岩材 = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0xea580c,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    });
    this.焰材 = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 1.55,
      roughness: 0.25,
    });
    this.残浆材 = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      emissive: 0xea580c,
      emissiveIntensity: 0.85,
      roughness: 0.42,
    });

    const 蛋双图 = 获取龙蛋纹理();
    this.龙蛋材 = 蛋双图
      ? new THREE.MeshStandardMaterial({
          map: 蛋双图.漫,
          emissiveMap: 蛋双图.发光,
          emissive: 0xff6a00,
          emissiveIntensity: 1.25,
          roughness: 0.44,
          metalness: 0.08,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0xf97316,
          emissiveIntensity: 0.75,
          roughness: 0.46,
        });

    // 1. 黑曜岩部落祭坛基座 + 火山晶簇 + 编织木柴巨巢（y=0 接地）
    const 岩台 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 0],
          [1.86 * k, 0],
          [1.76 * k, 0.18 * k],
          [1.50 * k, 0.38 * k],
          [1.26 * k, 0.56 * k],
          [0.88 * k, 0.62 * k],
          [0, 0.52 * k],
        ],
        10
      ),
      黑岩材
    );
    岩台.castShadow = true;
    岩台.receiveShadow = true;
    this.岩坛枢.add(岩台);

    // 4簇外围斜插火山黑曜石柱簇
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const 晶枢 = new THREE.Group();
      晶枢.rotation.y = a;
      for (const [dx, dy, h, rad, rotX] of [
        [0, 0.39, 0.68, 0.14, 0.38],
        [0.18, 0.31, 0.46, 0.09, 0.52],
        [-0.16, 0.31, 0.42, 0.08, 0.44],
      ]) {
        const 晶柱 = new THREE.Mesh(new THREE.ConeGeometry(rad * k, h * k, 6), 晶岩材);
        晶柱.position.set(dx * k, dy * k, 1.54 * k);
        晶柱.rotation.x = rotX;
        晶枢.add(晶柱);
      }
      this.岩坛枢.add(晶枢);
    }

    const 巢边草木圈 = new THREE.Mesh(new THREE.TorusGeometry(1.12 * k, 0.16 * k, 10, 22), 部落木材);
    巢边草木圈.rotation.x = Math.PI / 2;
    巢边草木圈.position.y = 0.62 * k;
    this.岩坛枢.add(巢边草木圈);

    // 环绕基座的部落木刺桩
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const 桩枢 = new THREE.Group();
      桩枢.rotation.y = a;

      const 削桩 = new THREE.Mesh(new THREE.ConeGeometry(0.11 * k, 0.66 * k, 7), 部落木材);
      削桩.position.set(0, 0.36 * k, 1.56 * k);
      削桩.rotation.x = 0.62;
      桩枢.add(削桩);
      this.岩坛枢.add(桩枢);
    }

    // 2. 6根巨型弧弯巨龙肋角（缠绑红布与皮带 + 兽骨图腾面 + 骨坠饰）
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + Math.PI / 6;
      const 角枢 = new THREE.Group();
      角枢.rotation.y = a;

      const 骨角点 = [
        new THREE.Vector3(0, 0.36 * k, 1.38 * k),
        new THREE.Vector3(0, 1.15 * k, 1.46 * k),
        new THREE.Vector3(0, 1.98 * k, 1.24 * k),
        new THREE.Vector3(0, 2.58 * k, 0.86 * k),
      ];
      const 巨龙角 = new THREE.Mesh(
        创建弯管几何(骨角点, 0.18 * k, 0.03 * k, 16, 10, undefined, true, true),
        骨角材
      );
      巨龙角.castShadow = true;
      角枢.add(巨龙角);

      const 角箍 = new THREE.Mesh(new THREE.TorusGeometry(0.18 * k, 0.036 * k, 8, 14), 战红材);
      角箍.position.set(0, 0.74 * k, 1.42 * k);
      角箍.rotation.x = Math.PI / 2;
      角枢.add(角箍);

      const 二箍 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.028 * k, 7, 12), 深皮材);
      二箍.position.set(0, 1.54 * k, 1.37 * k);
      二箍.rotation.x = Math.PI / 2 - 0.28;
      角枢.add(二箍);

      // 每两根龙角加挂骨雕小颅面与尖牙饰
      if (i % 2 === 0) {
        const 骨盾面 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 * k, 0), 骨角材);
        骨盾面.scale.set(0.95, 1.18, 0.65);
        骨盾面.position.set(0, 0.92 * k, 1.54 * k);
        角枢.add(骨盾面);
        for (const sx of [-1, 1]) {
          const 眼凹 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 6, 6), 战红材);
          眼凹.position.set(sx * 0.055 * k, 0.95 * k, 1.61 * k);
          角枢.add(眼凹);
        }
      }

      this.龙角组.push(角枢);
      this.岩坛枢.add(角枢);
    }

    // 3. 3座部落火焰图腾火盆 + 铁托爪 + 余烬炭床 + 飘垂赤红战羽旗
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const 盆枢 = new THREE.Group();
      盆枢.rotation.y = a;

      const 图腾柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.15 * k, 1.38 * k, 8), 部落木材);
      图腾柱.position.set(0, 0.72 * k, 1.44 * k);
      盆枢.add(图腾柱);

      const 柱底箍 = new THREE.Mesh(new THREE.TorusGeometry(0.15 * k, 0.025 * k, 7, 12), 铜箍材);
      柱底箍.rotation.x = Math.PI / 2;
      柱底箍.position.set(0, 0.56 * k, 1.44 * k);
      盆枢.add(柱底箍);

      const 铁火盆 = new THREE.Mesh(
        构造阶梯盘几何(
          [
            [0, 1.32 * k],
            [0.24 * k, 1.36 * k],
            [0.32 * k, 1.54 * k],
            [0.26 * k, 1.56 * k],
            [0, 1.42 * k],
          ],
          10
        ),
        铜箍材
      );
      铁火盆.position.z = 1.44 * k;
      盆枢.add(铁火盆);

      const 炭芯 = new THREE.Mesh(new THREE.SphereGeometry(0.19 * k, 10, 8), this.焰材);
      炭芯.scale.set(1, 0.42, 1);
      炭芯.position.set(0, 1.46 * k, 1.44 * k);
      盆枢.add(炭芯);

      const 火舌 = new THREE.Mesh(new THREE.ConeGeometry(0.18 * k, 0.42 * k, 8), this.焰材);
      火舌.position.set(0, 1.66 * k, 1.44 * k);
      this.火盆焰组.push(火舌);
      盆枢.add(火舌);

      const 旗 = new THREE.Mesh(创建部落战旗几何(0.32 * k, 0.62 * k, 0.024 * k), 战红材);
      旗.position.set(0, 1.30 * k, 1.56 * k);
      this.羽旗组.push(旗);
      盆枢.add(旗);

      this.火盆枢组.push(盆枢);
      this.岩坛枢.add(盆枢);
    }

    // 4. 中央巨型熔岩鳞甲大龙蛋（坐落于 y=0.52 巢心，蛋身高 2.98*k）
    this.龙蛋枢.position.set(0, 0.52 * k, 0);
    const 主龙蛋 = new THREE.Mesh(构造龙蛋几何(1.06 * k, 2.98 * k), this.龙蛋材);
    主龙蛋.castShadow = true;
    主龙蛋.receiveShadow = true;
    this.龙蛋枢.add(主龙蛋);

    // 蛋体3圈立体龙鳞护脊瓣 + 蛋顶熔岩余烬浮冠
    const 鳞瓣形 = new THREE.Shape();
    鳞瓣形.moveTo(-0.18 * k, 0);
    鳞瓣形.quadraticCurveTo(-0.20 * k, 0.24 * k, 0, 0.42 * k);
    鳞瓣形.quadraticCurveTo(0.20 * k, 0.24 * k, 0.18 * k, 0);
    鳞瓣形.closePath();
    const 鳞瓣几 = 居中挤出(鳞瓣形, 0.09 * k, 0.02 * k, 0.015 * k, 2, 10);

    for (let ring = 0; ring < 3; ring++) {
      const count = 6;
      const y = (0.76 + ring * 0.58) * k;
      const r = (1.02 - ring * 0.12) * k;
      for (let j = 0; j < count; j++) {
        const ang = (j * Math.PI * 2) / count + ring * 0.52;
        const 鳞瓣 = new THREE.Mesh(鳞瓣几, 战红材);
        鳞瓣.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r);
        鳞瓣.rotation.y = ang;
        鳞瓣.rotation.x = -0.22 - ring * 0.08;
        this.龙蛋枢.add(鳞瓣);
      }
    }

    this.烬火环枢.position.set(0, 3.32 * k, 0);
    for (let e = 0; e < 6; e++) {
      const a = (e * Math.PI) / 3;
      const 烬晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.068 * k, 0), this.焰材);
      烬晶.position.set(Math.cos(a) * 0.72 * k, (e % 2 === 0 ? 0.10 : -0.06) * k, Math.sin(a) * 0.72 * k);
      烬晶.scale.set(0.8, 1.35, 0.8);
      this.烬火环枢.add(烬晶);
    }

    // 360度自由转向龙炎图腾发射冠（双骨牙钳护+熔火龙眼射口）
    this.龙炎射口枢.position.set(0, 2.56 * k, 0);
    this.龙炎射口枢.add(this.龙炎俯仰枢);
    const 印座 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 * k, 0), 黑岩材);
    印座.scale.set(1.15, 0.9, 1.0);
    印座.position.set(0, 0, 1.02 * k);
    this.龙炎俯仰枢.add(印座);
    const 火眼 = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * k, 0), this.焰材);
    火眼.scale.set(0.85, 0.85, 1.35);
    火眼.position.set(0, 0, 1.12 * k);
    this.龙炎俯仰枢.add(火眼);
    for (const sx of [-1, 1]) {
      const 骨爪 = new THREE.Mesh(new THREE.ConeGeometry(0.052 * k, 0.24 * k, 6), 骨角材);
      骨爪.rotation.x = Math.PI / 2;
      骨爪.rotation.z = sx * -0.22;
      骨爪.position.set(sx * 0.14 * k, 0.02 * k, 1.10 * k);
      this.龙炎俯仰枢.add(骨爪);
    }
    this.龙炎发射锚 = new THREE.Object3D();
    this.龙炎发射锚.position.set(0, 0, 1.24 * k);
    this.龙炎俯仰枢.add(this.龙炎发射锚);

    // 5. 死亡爆开破蛋巢穴残壳 + 断龙角桩 + 34块弯曲蛋壳与熔岩心碎片
    const 破蛋底碗 = new THREE.Mesh(
      构造断桩锯齿冠几何(0.58 * k, 0.96 * k, 0.44 * k, 0.38 * k, 10, 5201),
      this.龙蛋材
    );
    破蛋底碗.position.y = 0.44 * k;
    this.破巢残壳组.add(破蛋底碗);

    const 焦熔池 = new THREE.Mesh(new THREE.CylinderGeometry(0.68 * k, 0.74 * k, 0.12 * k, 16), 焦炭材);
    焦熔池.position.y = 0.56 * k;
    this.破巢残壳组.add(焦熔池);

    const 余烬核 = new THREE.Mesh(new THREE.SphereGeometry(0.42 * k, 12, 8), this.残浆材);
    余烬核.scale.set(1.1, 0.34, 1.1);
    余烬核.position.y = 0.62 * k;
    this.破巢残壳组.add(余烬核);

    const 裂齿壳片几 = 构造弯曲蛋壳片几何(0.46 * k, 0.64 * k, 0.08 * k);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + 0.18;
      const 残壳齿 = new THREE.Mesh(裂齿壳片几, this.龙蛋材);
      残壳齿.position.set(Math.cos(a) * 0.88 * k, 0.82 * k, Math.sin(a) * 0.88 * k);
      残壳齿.rotation.y = -a + Math.PI / 2;
      残壳齿.rotation.x = 0.38 + (i % 2) * 0.18;
      this.破巢残壳组.add(残壳齿);
    }

    // 6根全部炸断的巨龙角参差残桩 + 3座倒塌火盆断桩与倾覆铁盆
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + Math.PI / 6;
      const 角桩枢 = new THREE.Group();
      角桩枢.rotation.y = a;
      const 断高 = (0.36 + (i % 3) * 0.14) * k;
      const 断角桩 = new THREE.Mesh(构造断桩锯齿冠几何(0.06 * k, 0.17 * k, 断高, 0.22 * k, 7, 5300 + i), 骨角材);
      断角桩.position.set(0, 0.34 * k, 1.38 * k);
      断角桩.rotation.x = 0.28 + (i % 2) * 0.16;
      断角桩.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      角桩枢.add(断角桩);
      this.破巢残壳组.add(角桩枢);
    }

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const 残盆枢 = new THREE.Group();
      残盆枢.rotation.y = a;
      const 断柱 = new THREE.Mesh(构造断桩锯齿冠几何(0.05 * k, 0.14 * k, 0.44 * k, 0.18 * k, 7, 5400 + i), 焦炭材);
      断柱.position.set(0, 0.30 * k, 1.44 * k);
      断柱.rotation.x = 0.25;
      残盆枢.add(断柱);
      const 翻盆 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.18 * k, 0.18 * k, 10), 铜箍材);
      翻盆.position.set(0.22 * k, 0.25 * k, 1.88 * k);
      翻盆.rotation.set(1.18, 0.4 * i, 0.35);
      残盆枢.add(翻盆);
      this.破巢残壳组.add(残盆枢);
    }

    const 蛋碎Rng = 创建伪随机(9412);
    const 飞蛋壳几 = 构造弯曲蛋壳片几何(0.52 * k, 0.68 * k, 0.075 * k);
    const 断角尖几 = new THREE.ConeGeometry(0.12 * k, 0.88 * k, 8);
    const 焦木碎几 = new THREE.CylinderGeometry(0.065 * k, 0.085 * k, 0.64 * k, 7);

    // 12块飞散蛋壳 + 6截飞断巨龙角尖 + 8块渐熄熔岩心 + 8块焦木玄武岩碎石
    for (let i = 0; i < 34; i++) {
      const a = (i * Math.PI * 2) / 34 + (蛋碎Rng() - 0.5) * 0.25;
      let mesh: THREE.Object3D;
      let 材质: THREE.MeshStandardMaterial | undefined;
      let 初亮: number | undefined;
      let 起Y = (1.1 + 蛋碎Rng() * 1.85) * k;
      let 起R = (0.35 + 蛋碎Rng() * 0.65) * k;
      let 落地Y = 0.07 * k;
      let 初速水 = (2.6 + 蛋碎Rng() * 3.1) * k;
      let 初速高 = (2.6 + 蛋碎Rng() * 3.3) * k;

      if (i < 12) {
        mesh = new THREE.Mesh(飞蛋壳几, i % 3 === 0 ? 战红材 : this.龙蛋材);
        mesh.scale.setScalar(0.72 + 蛋碎Rng() * 0.55);
        落地Y = 0.06 * k;
      } else if (i < 18) {
        const idx = i - 12;
        const hornAng = (idx * Math.PI * 2) / 6 + Math.PI / 6;
        mesh = new THREE.Mesh(断角尖几, 骨角材);
        起Y = 1.65 * k;
        起R = 1.25 * k;
        初速水 = (2.1 + 蛋碎Rng() * 1.8) * k;
        初速高 = (2.0 + 蛋碎Rng() * 1.8) * k;
        落地Y = 0.12 * k;
        mesh.castShadow = true;
        this.根枢.add(mesh);
        this.碎块表.push({
          网格: mesh,
          起位: new THREE.Vector3(Math.cos(hornAng) * 起R, 起Y, Math.sin(hornAng) * 起R),
          初旋: new THREE.Euler(0.3, hornAng, 0.2),
          初速: new THREE.Vector3(Math.cos(hornAng) * 初速水, 初速高, Math.sin(hornAng) * 初速水),
          角速: new THREE.Vector3((蛋碎Rng() - 0.5) * 8, (蛋碎Rng() - 0.5) * 7, (蛋碎Rng() - 0.5) * 8),
          落地Y,
          落旋X: Math.PI / 2,
          落旋Z: (蛋碎Rng() - 0.5) * 0.35,
          弹跳: 0.30,
          重力: 12.4,
        });
        continue;
      } else if (i < 26) {
        材质 = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xff6a00,
          emissiveIntensity: 2.3,
          roughness: 0.45,
        });
        初亮 = 2.3;
        mesh = new THREE.Mesh(构造不规则碎石几何(0.18 * k, 9500 + i), 材质);
        起Y = (1.35 + 蛋碎Rng() * 1.15) * k;
        落地Y = 0.10 * k;
      } else {
        const useWood = i % 2 === 0;
        mesh = new THREE.Mesh(useWood ? 焦木碎几 : 构造不规则碎石几何(0.16 * k, 9600 + i), useWood ? 焦炭材 : 黑岩材);
        起Y = (0.75 + 蛋碎Rng() * 0.95) * k;
        起R = (0.95 + 蛋碎Rng() * 0.45) * k;
        落地Y = useWood ? 0.07 * k : 0.09 * k;
      }
      mesh.castShadow = true;
      this.根枢.add(mesh);
      this.碎块表.push({
        网格: mesh,
        起位: new THREE.Vector3(Math.cos(a) * 起R, 起Y, Math.sin(a) * 起R),
        初旋: new THREE.Euler(蛋碎Rng() * 3, 蛋碎Rng() * 3, 蛋碎Rng() * 3),
        初速: new THREE.Vector3(Math.cos(a) * 初速水, 初速高, Math.sin(a) * 初速水),
        角速: new THREE.Vector3((蛋碎Rng() - 0.5) * 14, (蛋碎Rng() - 0.5) * 12, (蛋碎Rng() - 0.5) * 14),
        落地Y,
        落旋X: i < 12 || i >= 26 ? Math.PI / 2 - 0.15 : (蛋碎Rng() - 0.5) * 0.5,
        落旋Z: (蛋碎Rng() - 0.5) * 0.45,
        弹跳: 0.34,
        重力: 12.2,
        材质,
        初亮,
      });
    }
    校准并重置碎块表(this.碎块表, k);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.50 * k, -1.65 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽';

    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻周期 = 0.68;
    const 攻轮 = Math.floor(t / 攻周期);
    const 攻相 = 是攻 ? (t % 攻周期) / 攻周期 : 0;
    const 特周期 = 1.05;
    const 特轮 = Math.floor(t / 特周期);
    const 特相 = 是特攻 ? (t % 特周期) / 特周期 : 0;
    const 含预标 = 解析结构目标点(this, this.当前动作, t, k, this.外部攻击目标, 环境, _目标本地);

    // 模拟心脏双节拍脉冲（咚-咚...）
    const 心拍相 = (t * 1.15 * 活) % 1;
    const 脉搏 =
      Math.exp(-Math.pow((心拍相 - 0.14) / 0.06, 2)) * 1.0 +
      Math.exp(-Math.pow((心拍相 - 0.30) / 0.07, 2)) * 0.72;

    if (是亡) {
      const 爆点 = 0.18;
      if (t < 爆点) {
        const u = t / 爆点;
        const 抖 = Math.sin(t * 88) * 0.065 * u;
        this.恢复完整态();
        this.龙蛋枢.position.set(抖 * k, 0.52 * k, Math.cos(t * 74) * 0.04 * u * k);
        this.龙蛋枢.rotation.set(抖 * 0.9, 0, -抖 * 1.1);
        this.龙蛋枢.scale.set(1 + 0.26 * u * u, 1 + 0.14 * u * u, 1 + 0.26 * u * u);
        this.龙蛋材.emissiveIntensity = 1.25 + 2.8 * u;
        this.焰材.emissiveIntensity = 1.6 + 2.8 * u;
        this.根枢.position.set(抖 * 0.5 * k, 0, 0);
        this.根枢.rotation.set(0, 0, 0);
        this.根枢.scale.set(1, 1, 1);

        if (this.死亡爆阶 < 1 && t >= 0.05) {
          this.死亡爆阶 = 1;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 1.95 * k, 0);
          this.特效器.触发命中爆炸(_起点本地);
        }
      } else {
        const 爆后 = t - 爆点;
        this.龙蛋枢.visible = false;
        this.烬火环枢.visible = false;
        this.龙炎射口枢.visible = false;
        this.破巢残壳组.visible = true;

        for (const 角 of this.龙角组) 角.visible = false;
        for (const 盆 of this.火盆枢组) 盆.visible = false;
        for (const 焰 of this.火盆焰组) 焰.visible = false;

        const 震衰 = Math.exp(-爆后 * 7.2);
        this.根枢.position.set(Math.sin(t * 54) * 0.04 * 震衰 * k, 0, 0);
        this.根枢.rotation.set(0, 0, Math.sin(t * 44) * 0.025 * 震衰);
        this.根枢.scale.set(1, 1, 1);

        this.龙蛋材.emissiveIntensity = Math.max(0.06, 0.9 * Math.exp(-爆后 * 1.1));
        this.残浆材.emissiveIntensity = Math.max(0.12, 1.45 * Math.exp(-爆后 * 0.85));
        this.焰材.emissiveIntensity = 0.05;

        步进碎块物理(this.碎块表, 爆后, k);

        if (this.死亡爆阶 < 2) {
          this.死亡爆阶 = 2;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 1.95 * k, 0);
          this.特效器.触发摧毁爆炸(_起点本地);
        } else if (this.死亡爆阶 < 3 && 爆后 >= 0.11) {
          this.死亡爆阶 = 3;
          _起点本地.set(-0.65 * k, 1.55 * k, 0.65 * k);
          this.特效器.触发命中爆炸(_起点本地);
        } else if (this.死亡爆阶 < 4 && 爆后 >= 0.24) {
          this.死亡爆阶 = 4;
          _起点本地.set(0.75 * k, 1.05 * k, -0.60 * k);
          this.特效器.触发命中爆炸(_起点本地);
        }
      }
      this.特效器.更新(dt, 时间, _目标本地, false);
      return;
    }

    this.恢复完整态();

    let 蛋X旋 = Math.sin(t * 2.2) * 0.02;
    let 蛋Z旋 = Math.cos(t * 1.8) * 0.025;
    let 蛋胖缩 = 1 + 脉搏 * 0.055;
    let 蛋高缩 = 1 + 脉搏 * 0.042;
    let 炎倍 = 1.0 + 脉搏 * 0.85;
    let 根Y = 0;
    let 根缩X = 1;
    let 根缩Y = 1;
    let 根缩Z = 1;

    if (是攻) {
      const 撞 = Math.sin(攻相 * Math.PI);
      蛋X旋 = 0.16 * 撞;
      蛋胖缩 += 0.12 * 撞;
      蛋高缩 += 0.08 * 撞;
      炎倍 = 2.6;
    } else if (是特攻) {
      const 抖 = Math.sin(t * 28) * 0.08 * Math.sin(特相 * Math.PI);
      蛋X旋 = 抖;
      蛋Z旋 = -抖 * 0.8;
      蛋胖缩 += 0.18 * Math.sin(特相 * Math.PI);
      炎倍 = 3.4;
    } else if (是舞) {
      const 摇 = Math.sin(t * 5.2);
      蛋Z旋 = 摇 * 0.14;
      蛋胖缩 = 1 + Math.abs(摇) * 0.08;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.78 ? Math.sin(((复相 - 0.45) / 0.33) * Math.PI) : 0;
      根Y = 2.0 * 落 * k;
      根缩Y = 1 - 0.18 * 压;
      根缩X = 1 + 0.14 * 压;
      根缩Z = 1 + 0.14 * 压;
    }

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      根Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      蛋Z旋 += -重创.推向 * 0.22 * 重创.包络;
      根缩X *= 1 + 0.10 * 重创.扁压;
      根缩Y *= 1 - 0.13 * 重创.扁压;
      根缩Z *= 1 + 0.10 * 重创.扁压;
    }

    this.龙蛋枢.position.set(0, 0.52 * k, 0);
    this.龙蛋枢.rotation.set(蛋X旋, 0, 蛋Z旋);
    this.龙蛋枢.scale.set(蛋胖缩, 蛋高缩, 蛋胖缩);
    this.龙蛋材.emissiveIntensity = 0.95 + 炎倍 * 0.45;
    this.焰材.emissiveIntensity = 1.35 + 炎倍 * 0.45;
    this.烬火环枢.rotation.y = t * 0.95 * 活;
    this.烬火环枢.position.y = (3.32 + Math.sin(t * 2.4) * 0.08) * k;

    // 360度自由转向龙炎发射冠
    if (是攻 || 是特攻) {
      const 目标偏航 = Math.atan2(_目标本地.x, _目标本地.z);
      const 水平 = Math.max(0.25 * k, Math.hypot(_目标本地.x, _目标本地.z));
      const 目标俯仰 = Math.max(-0.75, Math.min(0.85, -Math.atan2(_目标本地.y - 2.56 * k, 水平)));
      this.龙炎偏航 = 角度平滑追随(this.龙炎偏航, 目标偏航, 15, dt);
      this.龙炎俯仰 = 平滑阻尼(this.龙炎俯仰, 目标俯仰, 14, dt);
    } else {
      this.龙炎偏航 = 规范弧度(-t * 0.65 * 活);
      this.龙炎俯仰 = 平滑阻尼(this.龙炎俯仰, 0, 8, dt);
    }
    this.龙炎射口枢.scale.setScalar(1);
    this.龙炎射口枢.rotation.y = this.龙炎偏航;
    this.龙炎俯仰枢.rotation.x = this.龙炎俯仰;

    for (let i = 0; i < this.火盆焰组.length; i++) {
      const f = 0.85 + Math.sin(t * 11 + i * 2.1) * 0.25 + (炎倍 - 1) * 0.35;
      this.火盆焰组[i].scale.set(1, f, 1);
    }
    for (let i = 0; i < this.羽旗组.length; i++) {
      this.羽旗组[i].rotation.x = 0.12 + Math.sin(t * 3.8 + i) * 0.14;
    }

    this.根枢.position.set(0, 根Y, 0);
    this.根枢.rotation.set(0, 0, -惯.有效侧偏 * 0.12);
    this.根枢.scale.set(根缩X, 根缩Y, 根缩Z);

    this.模型组.updateMatrixWorld(true);
    if (是攻 && 攻相 >= 0.24 && this.上次攻击轮 !== 攻轮) {
      this.上次攻击轮 = 攻轮;
      this.龙炎发射锚.getWorldPosition(_起点本地);
      this.模型组.worldToLocal(_起点本地);
      _发射向.subVectors(_目标本地, _起点本地);
      if (_发射向.lengthSq() < 1e-4) _发射向.set(Math.sin(this.龙炎偏航), 0, Math.cos(this.龙炎偏航));
      this.特效器.发射追踪弹(_起点本地, _发射向.normalize());
    } else if (是特攻) {
      const 特槽 = 特相 >= 0.72 ? 特轮 * 3 + 2 : 特相 >= 0.44 ? 特轮 * 3 + 1 : 特相 >= 0.18 ? 特轮 * 3 : -1;
      if (特槽 >= 0 && 特槽 !== this.上次特攻槽) {
        this.上次特攻槽 = 特槽;
        this.龙炎发射锚.getWorldPosition(_起点本地);
        this.模型组.worldToLocal(_起点本地);
        const 散 = ((特槽 % 3) - 1) * 0.36;
        this.龙炎俯仰枢.getWorldQuaternion(_发射四元数);
        _发射向.set(Math.sin(散), 0.28, Math.cos(散)).applyQuaternion(_发射四元数);
        this.模型组.getWorldQuaternion(_发射四元数).invert();
        _发射向.applyQuaternion(_发射四元数).normalize();
        this.特效器.发射追踪弹(_起点本地, _发射向);
      }
    }
    this.特效器.更新(dt, 时间, _目标本地, (是攻 || 是特攻) && 含预标);
  }
}

// ==========================================
// 4. 红方防御塔（部落风：木石锯齿哨塔 + 直接复用红长矛手模型站在顶台守卫）
// ==========================================
export class 红方防御塔模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 塔身枢 = new THREE.Group();
  private 中柱体枢 = new THREE.Group();
  private 顶台枢 = new THREE.Group();
  private 顶台内容枢 = new THREE.Group();
  private 红塔残桩组 = new THREE.Group();
  private 隐木桩组: THREE.Object3D[] = [];
  private 隐顶件组: THREE.Object3D[] = [];
  private 碎块表: 建筑碎块项[] = [];
  private 战旗左 = new THREE.Mesh();
  private 战旗右 = new THREE.Mesh();
  private 火舌组: THREE.Mesh[] = [];
  private 焰材!: THREE.MeshStandardMaterial;

  private 哨兵根枢 = new THREE.Group();
  private 投矛发射锚 = new THREE.Object3D();
  private 守卫长矛兵: 红长矛手模型 | null = null;
  private 特效器!: 建筑攻爆特效器;
  private 外部攻击目标: THREE.Vector3 | null = null;
  private 当前守卫动作: 动作类型 = '待机';
  private 平滑巡视转 = 0;
  private 上次攻击轮 = -1;
  private 上次特攻槽 = -1;
  private 死亡爆阶 = 0;

  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();

  constructor() {
    super('npc_red_tower', '红方防御塔', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  设置攻击目标(世界坐标: THREE.Vector3 | null) {
    this.外部攻击目标 = 世界坐标 ? 世界坐标.clone() : null;
  }

  触发爆炸(世界坐标?: THREE.Vector3) {
    const k = Number(this.参数.体格大小) || 1.0;
    if (世界坐标) {
      this.模型组.updateMatrixWorld(true);
      _起点本地.copy(世界坐标);
      this.模型组.worldToLocal(_起点本地);
      this.特效器?.触发命中爆炸(_起点本地);
    } else {
      _起点本地.set(0, 2.35 * k, 0);
      this.特效器?.触发摧毁爆炸(_起点本地);
    }
  }

  private 恢复完整态() {
    const k = Number(this.参数.体格大小) || 1.0;
    this.中柱体枢.visible = true;
    this.红塔残桩组.visible = false;
    this.顶台枢.position.set(0, 2.52 * k, 0);
    this.顶台枢.rotation.set(0, 0, 0);
    for (const o of this.隐木桩组) o.visible = true;
    for (const o of this.隐顶件组) o.visible = true;
    for (const 舌 of this.火舌组) 舌.visible = true;
    重置碎块表(this.碎块表);
  }

  设置动作(动作: 动作类型, 强制重置 = false) {
    const 旧动作 = this.当前动作;
    super.设置动作(动作, 强制重置);
    if (强制重置 || 旧动作 !== 动作) {
      this.上次攻击轮 = -1;
      this.上次特攻槽 = -1;
      this.死亡爆阶 = 0;
      if (动作 !== '死亡') {
        this.恢复完整态();
        this.特效器?.清理爆炸(true);
      }
      if (动作 !== '普通攻击' && 动作 !== '左攻击' && 动作 !== '右攻击' && 动作 !== '特殊攻击') {
        this.特效器?.清理攻击弹();
      }
    }
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '戒备频率', 类型: '数字', 最小值: 0.5, 最大值: 2.0, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 4.35 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.塔身枢 = new THREE.Group();
    this.中柱体枢 = new THREE.Group();
    this.顶台枢 = new THREE.Group();
    this.顶台内容枢 = new THREE.Group();
    this.红塔残桩组 = new THREE.Group();
    this.隐木桩组 = [];
    this.隐顶件组 = [];
    this.碎块表 = [];
    this.火舌组 = [];
    this.哨兵根枢 = new THREE.Group();
    this.当前守卫动作 = '待机';
    this.平滑巡视转 = 0;
    this.上次攻击轮 = -1;
    this.上次特攻槽 = -1;
    this.死亡爆阶 = 0;

    this.模型组.add(this.根枢);
    this.根枢.add(this.塔身枢);
    this.塔身枢.add(this.中柱体枢);
    this.顶台枢.position.set(0, 2.52 * k, 0);
    this.顶台内容枢.position.set(0, -2.52 * k, 0);
    this.顶台枢.add(this.顶台内容枢);
    this.塔身枢.add(this.顶台枢);
    this.红塔残桩组.visible = false;
    this.塔身枢.add(this.红塔残桩组);

    this.特效器 = new 建筑攻爆特效器('red_tower', k);
    this.标记非导出特效(this.特效器.特效根组);
    this.模型组.add(this.特效器.特效根组);

    const 岩纹 = 获取玄武岩纹();
    const 黑岩材 = 岩纹
      ? new THREE.MeshStandardMaterial({ map: 岩纹, roughness: 0.90 })
      : 粗糙着色(0x292524);
    const 木纹 = 获取哨塔木纹();
    const 原木材 = 木纹
      ? new THREE.MeshStandardMaterial({ map: 木纹, roughness: 0.80 })
      : 粗糙着色(0x6b3e22);
    const 焦炭材 = 粗糙着色(0x1f1916);
    const 深皮材 = 粗糙着色(0x271a14);
    const 战红材 = 粗糙着色(0xdc2626);
    const 暗红材 = 粗糙着色(0x991b1b);
    const 骨牙材 = 光滑着色(0xe7d5b8);
    const 铜铁材 = 金属着色(0x475569);
    this.焰材 = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });

    // 1. 八角玄武岩土台基 + 环圈拒马尖木桩（y=0 接地）
    const 土台 = new THREE.Mesh(
      构造阶梯盘几何(
        [
          [0, 0],
          [1.38 * k, 0],
          [1.30 * k, 0.18 * k],
          [1.06 * k, 0.38 * k],
          [0.86 * k, 0.46 * k],
          [0, 0.46 * k],
        ],
        8
      ),
      黑岩材
    );
    土台.castShadow = true;
    土台.receiveShadow = true;
    this.塔身枢.add(土台);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const 桩枢 = new THREE.Group();
      桩枢.rotation.y = a;
      const 尖木桩 = new THREE.Mesh(new THREE.ConeGeometry(0.085 * k, 0.62 * k, 7), 原木材);
      尖木桩.position.set(0, 0.30 * k, 1.24 * k);
      尖木桩.rotation.x = 0.66;
      桩枢.add(尖木桩);
      this.塔身枢.add(桩枢);
      if (i === 0 || i === 3 || i === 5) this.隐木桩组.push(桩枢);
    }

    // 2. 渐缩石木塔芯 + 四角粗木立柱与皮革绑箍（放入中柱体枢以便炸碎隐藏）
    const 塔芯 = new THREE.Mesh(构造八角渐缩塔柱几何(0.80 * k, 0.58 * k, 2.06 * k, 8), 黑岩材);
    塔芯.position.y = 0.36 * k;
    塔芯.castShadow = true;
    this.中柱体枢.add(塔芯);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const 角柱 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.115 * k, 0.145 * k, 2.28 * k, 8),
          原木材
        );
        角柱.position.set(sx * 0.68 * k, 1.38 * k, sz * 0.68 * k);
        角柱.rotation.z = sx * 0.095;
        角柱.rotation.x = -sz * 0.095;
        角柱.castShadow = true;
        this.中柱体枢.add(角柱);

        for (const hy of [0.88, 1.68]) {
          const 绑箍 = new THREE.Mesh(new THREE.TorusGeometry(0.135 * k, 0.024 * k, 7, 12), 深皮材);
          绑箍.rotation.x = Math.PI / 2;
          绑箍.position.set(sx * (0.68 - (hy - 0.36) * 0.06) * k, hy * k, sz * (0.68 - (hy - 0.36) * 0.06) * k);
          this.中柱体枢.add(绑箍);
        }
      }
    }

    const 腰框环 = new THREE.Mesh(new THREE.TorusGeometry(0.76 * k, 0.068 * k, 8, 16), 原木材);
    腰框环.rotation.x = Math.PI / 2;
    腰框环.position.y = 1.44 * k;
    this.中柱体枢.add(腰框环);

    // 四面交叉斜撑圆木桁架 + 皮绳绑结（上下两段）
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 架枢 = new THREE.Group();
      架枢.rotation.y = a;
      for (const cy of [0.96, 1.92]) {
        const 距z = (0.66 - (cy - 0.36) * 0.05) * k;
        for (const dir of [-1, 1]) {
          const 斜木 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k, 0.048 * k, 1.32 * k, 7), 原木材);
          斜木.position.set(0, cy * k, 距z);
          斜木.rotation.z = dir * 0.84;
          架枢.add(斜木);
        }
        const 交结 = new THREE.Mesh(new THREE.SphereGeometry(0.08 * k, 8, 6), 深皮材);
        交结.position.set(0, cy * k, 距z);
        架枢.add(交结);
      }
      this.中柱体枢.add(架枢);
    }

    // 后侧攀塔斜木梯
    const 梯枢 = new THREE.Group();
    梯枢.position.set(0, 1.42 * k, -0.78 * k);
    梯枢.rotation.x = -0.14;
    for (const sx of [-1, 1]) {
      const 梯边 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.036 * k, 2.15 * k, 7), 原木材);
      梯边.position.x = sx * 0.19 * k;
      梯枢.add(梯边);
    }
    for (let r = 0; r < 7; r++) {
      const 梯档 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.42 * k, 6), 原木材);
      梯档.rotation.z = Math.PI / 2;
      梯档.position.y = (-0.86 + r * 0.28) * k;
      梯枢.add(梯档);
    }
    this.中柱体枢.add(梯枢);

    // 3. 顶部宽阔木制哨台地板 + 悬挑横梁 + 部落护栏 + 外挂圆盾阵 + 兽角盾徽（挂于顶台内容枢）
    const 哨台托架 = new THREE.Mesh(new THREE.CylinderGeometry(0.98 * k, 0.68 * k, 0.24 * k, 8), 深皮材);
    哨台托架.position.y = 2.34 * k;
    this.顶台内容枢.add(哨台托架);

    const 哨台甲板 = new THREE.Mesh(new THREE.CylinderGeometry(1.06 * k, 1.02 * k, 0.16 * k, 8), 原木材);
    哨台甲板.rotation.y = Math.PI / 8;
    哨台甲板.position.y = 2.52 * k;
    哨台甲板.castShadow = true;
    哨台甲板.receiveShadow = true;
    this.顶台内容枢.add(哨台甲板);

    for (const r of [0, Math.PI / 2]) {
      const 横梁 = new THREE.Mesh(创建圆角方体几何(2.26 * k, 0.11 * k, 0.14 * k, 0.02 * k), 原木材);
      横梁.position.y = 2.42 * k;
      横梁.rotation.y = r;
      this.顶台内容枢.add(横梁);
    }

    for (const sx of [-1, 1]) {
      const 边垛 = new THREE.Mesh(创建圆角方体几何(0.14 * k, 0.42 * k, 1.24 * k, 0.02 * k), 原木材);
      边垛.position.set(sx * 0.92 * k, 2.78 * k, -0.10 * k);
      this.顶台内容枢.add(边垛);

      // 侧垛外挂圆盾
      for (const sz of [-0.34, 0.22]) {
        const 侧圆盾 = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * k, 0.22 * k, 0.045 * k, 12), 暗红材);
        侧圆盾.rotation.z = Math.PI / 2;
        侧圆盾.position.set(sx * 1.01 * k, 2.74 * k, sz * k);
        this.顶台内容枢.add(侧圆盾);
        const 盾铆 = new THREE.Mesh(new THREE.SphereGeometry(0.065 * k, 8, 6), 铜铁材);
        盾铆.position.set(sx * 1.04 * k, 2.74 * k, sz * k);
        this.顶台内容枢.add(盾铆);
        if (sz > 0) {
          this.隐顶件组.push(侧圆盾, 盾铆);
        }
      }

      const 角点 = [
        new THREE.Vector3(sx * 0.90 * k, 2.56 * k, 0.86 * k),
        new THREE.Vector3(sx * 1.14 * k, 2.98 * k, 0.92 * k),
        new THREE.Vector3(sx * 1.04 * k, 3.38 * k, 1.08 * k),
      ];
      const 角饰 = new THREE.Mesh(创建弯管几何(角点, 0.075 * k, 0.018 * k, 12, 8, undefined, true, true), 骨牙材);
      this.顶台内容枢.add(角饰);
      if (sx > 0) this.隐顶件组.push(角饰);

      const 旗 = new THREE.Mesh(创建部落战旗几何(0.36 * k, 0.88 * k, 0.026 * k), 战红材);
      旗.position.set(sx * 0.82 * k, 2.40 * k, 0.92 * k);
      if (sx < 0) this.战旗左 = 旗;
      else {
        this.战旗右 = 旗;
        this.隐顶件组.push(旗);
      }
      this.顶台内容枢.add(旗);
    }

    const 后胸墙 = new THREE.Mesh(创建圆角方体几何(1.86 * k, 0.52 * k, 0.14 * k, 0.02 * k), 原木材);
    后胸墙.position.set(0, 2.84 * k, -0.82 * k);
    this.顶台内容枢.add(后胸墙);

    const 前低挡板 = new THREE.Mesh(创建圆角方体几何(1.48 * k, 0.22 * k, 0.12 * k, 0.02 * k), 暗红材);
    前低挡板.position.set(0, 2.68 * k, 0.86 * k);
    this.顶台内容枢.add(前低挡板);

    // 前挡板正中兽骨双角盾徽
    const 盾徽盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * k, 0.22 * k, 0.05 * k, 12), 深皮材);
    盾徽盘.rotation.x = Math.PI / 2;
    盾徽盘.position.set(0, 2.64 * k, 0.94 * k);
    this.顶台内容枢.add(盾徽盘);
    const 兽颅 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 * k, 0), 骨牙材);
    兽颅.scale.set(0.95, 1.15, 0.65);
    兽颅.position.set(0, 2.64 * k, 0.99 * k);
    this.顶台内容枢.add(兽颅);
    for (const sx of [-1, 1]) {
      const 小骨角 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.07 * k, 2.68 * k, 0.98 * k),
            new THREE.Vector3(sx * 0.20 * k, 2.78 * k, 1.00 * k),
            new THREE.Vector3(sx * 0.26 * k, 2.92 * k, 0.96 * k),
          ],
          0.036 * k,
          0.010 * k,
          8,
          6,
          undefined,
          true,
          true
        ),
        骨牙材
      );
      this.顶台内容枢.add(小骨角);
    }

    // 平台左前方火盆（含三角铁架与余烬）+ 右后方备用投矛筒架
    const 盆座 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.12 * k, 0.22 * k, 8), 铜铁材);
    盆座.position.set(-0.74 * k, 2.70 * k, 0.64 * k);
    this.顶台内容枢.add(盆座);
    const 盆炭 = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 8, 6), this.焰材);
    盆炭.scale.set(1, 0.45, 1);
    盆炭.position.set(-0.74 * k, 2.81 * k, 0.64 * k);
    this.顶台内容枢.add(盆炭);
    const 哨塔火舌 = new THREE.Mesh(new THREE.ConeGeometry(0.12 * k, 0.28 * k, 7), this.焰材);
    哨塔火舌.position.set(-0.74 * k, 2.92 * k, 0.64 * k);
    this.火舌组.push(哨塔火舌);
    this.顶台内容枢.add(哨塔火舌);

    const 矛筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * k, 0.11 * k, 0.42 * k, 8), 深皮材);
    矛筒.position.set(0.68 * k, 2.80 * k, -0.56 * k);
    this.顶台内容枢.add(矛筒);
    for (let s = 0; s < 3; s++) {
      const a = (s * Math.PI * 2) / 3;
      const 备矛杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * k, 0.016 * k, 0.92 * k, 6), 原木材);
      备矛杆.position.set((0.68 + Math.cos(a) * 0.05) * k, 3.06 * k, (-0.56 + Math.sin(a) * 0.05) * k);
      备矛杆.rotation.z = Math.cos(a) * 0.08;
      备矛杆.rotation.x = Math.sin(a) * 0.08;
      this.顶台内容枢.add(备矛杆);
      const 备矛头 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * k, 0.14 * k, 6), 铜铁材);
      备矛头.position.set((0.68 + Math.cos(a) * 0.02) * k, 3.56 * k, (-0.56 + Math.sin(a) * 0.02) * k);
      this.顶台内容枢.add(备矛头);
      if (s > 0) this.隐顶件组.push(备矛杆, 备矛头);
    }

    // 4. 直接调用现成的红长矛手模型站在哨台甲板 (y = 2.60*k) 上执行戒备与投矛攻击
    this.哨兵根枢.position.set(0.06 * k, 2.60 * k, 0.06 * k);
    this.顶台内容枢.add(this.哨兵根枢);

    this.投矛发射锚 = new THREE.Object3D();
    this.投矛发射锚.position.set(0.24 * k, 0.94 * k, 0.42 * k);
    this.哨兵根枢.add(this.投矛发射锚);

    this.守卫长矛兵 = new 红长矛手模型();
    this.守卫长矛兵.模型组.scale.setScalar(k * 0.98);
    this.守卫长矛兵.设置动作('待机');
    this.哨兵根枢.add(this.守卫长矛兵.模型组);

    // 5. 炸毁后的石木断桩废墟（锯齿岩心 + 四角炸裂木桩 + 焦黑残架）
    const 断石心 = new THREE.Mesh(
      构造断桩锯齿冠几何(0.35 * k, 0.80 * k, 0.50 * k, 0.36 * k, 8, 6012),
      黑岩材
    );
    断石心.position.y = 0.34 * k;
    断石心.castShadow = true;
    this.红塔残桩组.add(断石心);

    const 焦芯窝 = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * k, 0.48 * k, 0.26 * k, 8), 焦炭材);
    焦芯窝.position.y = 0.55 * k;
    this.红塔残桩组.add(焦芯窝);

    let cornerIdx = 0;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const 断角桩 = new THREE.Mesh(
          构造断桩锯齿冠几何(0.05 * k, 0.135 * k, 0.54 * k, 0.28 * k, 7, 6100 + cornerIdx),
          cornerIdx % 2 === 0 ? 原木材 : 焦炭材
        );
        断角桩.position.set(sx * 0.64 * k, 0.34 * k, sz * 0.64 * k);
        断角桩.rotation.z = -sx * 0.32;
        断角桩.rotation.x = sz * 0.28;
        this.红塔残桩组.add(断角桩);
        cornerIdx++;
      }
    }

    for (let s = 0; s < 3; s++) {
      const a = 0.6 + s * 2.1;
      const 断横梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.048 * k, 0.68 * k, 7), 焦炭材);
      断横梁.position.set(Math.cos(a) * 0.72 * k, 0.52 * k, Math.sin(a) * 0.72 * k);
      断横梁.rotation.set(0.95, a, 0.45);
      this.红塔残桩组.add(断横梁);
    }

    // 6. 32块真实飞散石木碎块 / 盾牌 / 骨角 / 长矛 / 火炭余烬
    const 碎Rng = 创建伪随机(8421);
    const 炭块几 = 构造不规则碎石几何(0.10 * k, 9800);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2 + (碎Rng() - 0.5) * 0.45;
      const spd = (2.3 + 碎Rng() * 3.8) * k;
      let 高度Y = (0.75 + 碎Rng() * 1.95) * k;
      let mesh: THREE.Object3D;
      let 材质: THREE.MeshStandardMaterial | undefined;
      let 初亮: number | undefined;
      let 落地Y = 0.08 * k;
      let 落旋X = Math.PI * 0.5 + (碎Rng() - 0.5) * 0.35;
      let 落旋Z = (碎Rng() - 0.5) * 0.5;

      if (i < 8) {
        // 炸裂粗木柱与斜撑圆木
        const len = (0.64 + 碎Rng() * 0.42) * k;
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052 * k, 0.078 * k, len, 7),
          i % 3 === 0 ? 焦炭材 : 原木材
        );
        落地Y = 0.08 * k;
      } else if (i < 16) {
        // 玄武岩塔芯碎石块
        mesh = new THREE.Mesh(构造不规则碎石几何(0.18 * k, 9700 + i), i % 3 === 0 ? 焦炭材 : 黑岩材);
        落地Y = 0.13 * k;
        落旋X = (碎Rng() - 0.5) * 0.7;
      } else if (i < 20) {
        // 崩飞圆盾、木护板与大兽角
        if (i === 16) {
          mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * k, 0.22 * k, 0.045 * k, 12), 暗红材);
          落旋X = (碎Rng() - 0.5) * 0.25;
          落地Y = 0.04 * k;
        } else if (i === 17) {
          mesh = new THREE.Mesh(new THREE.ConeGeometry(0.068 * k, 0.46 * k, 8), 骨牙材);
          落旋X = Math.PI * 0.5;
          落地Y = 0.06 * k;
        } else {
          mesh = new THREE.Mesh(创建圆角方体几何(0.44 * k, 0.08 * k, 0.24 * k, 0.015 * k), 原木材);
          落旋X = (碎Rng() - 0.5) * 0.22;
          落地Y = 0.05 * k;
        }
        高度Y = (2.45 + 碎Rng() * 0.45) * k;
      } else if (i < 24) {
        // 撒落长矛与拒马断桩
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022 * k, 0.045 * k, (0.65 + 碎Rng() * 0.25) * k, 6),
          i % 2 === 0 ? 原木材 : 铜铁材
        );
        高度Y = (1.6 + 碎Rng() * 1.4) * k;
        落地Y = 0.045 * k;
      } else {
        // 飞溅火盆炭火余烬（从炽亮渐熄）
        材质 = new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf97316,
          emissiveIntensity: 1.9,
          roughness: 0.35,
        });
        初亮 = 1.9;
        mesh = new THREE.Mesh(炭块几, 材质);
        高度Y = (2.4 + 碎Rng() * 0.4) * k;
        落地Y = 0.08 * k;
      }

      mesh.castShadow = true;
      mesh.visible = false;
      const 起位 = new THREE.Vector3(Math.cos(a) * 0.36 * k, 高度Y, Math.sin(a) * 0.36 * k);
      const 初旋 = new THREE.Euler(碎Rng() * 3, 碎Rng() * 3, 碎Rng() * 3);
      mesh.position.copy(起位);
      mesh.rotation.copy(初旋);
      this.塔身枢.add(mesh);

      this.碎块表.push({
        网格: mesh,
        起位,
        初旋,
        初速: new THREE.Vector3(Math.cos(a) * spd, (2.2 + 碎Rng() * 3.8) * k, Math.sin(a) * spd),
        角速: new THREE.Vector3((碎Rng() - 0.5) * 14, (碎Rng() - 0.5) * 12, (碎Rng() - 0.5) * 14),
        落地Y,
        落旋X,
        落旋Z,
        弹跳: 0.24 + 碎Rng() * 0.22,
        重力: 15.0 + 碎Rng() * 4.5,
        材质,
        初亮,
      });
    }
    校准并重置碎块表(this.碎块表, k);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.48 * k, -1.25 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';

    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 含预标 = 解析结构目标点(this, this.当前动作, t, k, this.外部攻击目标, 环境, _目标本地);

    let 目标巡视 = Math.sin(t * 0.85 * 活) * 0.34;
    let 目标守卫动作: 动作类型 = '待机';
    let 根Y = 0;
    let 根旋X = 0;
    let 根旋Z = -惯.有效侧偏 * 0.14;
    let 根缩X = 1;
    let 根缩Y = 1;
    let 根缩Z = 1;

    if (是亡) {
      const 爆点 = 0.18;
      目标守卫动作 = '死亡';
      if (t < 爆点) {
        const u = t / 爆点;
        const 抖 = Math.sin(t * 92) * 0.06 * u;
        this.恢复完整态();
        this.焰材.emissiveIntensity = 1.45 + 2.2 * u;
        for (const 舌 of this.火舌组) 舌.scale.set(1 + u * 0.4, 1 + u * 0.7, 1 + u * 0.4);
        this.根枢.position.set(抖 * k, 0, Math.cos(t * 76) * 0.03 * u * k);
        this.根枢.rotation.set(0, 0, 抖 * 0.8);
        this.根枢.scale.set(1, 1, 1);

        if (this.死亡爆阶 < 1 && t >= 0.05) {
          this.死亡爆阶 = 1;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 1.85 * k, 0);
          this.特效器.触发命中爆炸(_起点本地);
        }
      } else {
        const 爆后 = t - 爆点;
        this.中柱体枢.visible = false;
        this.红塔残桩组.visible = true;
        for (const o of this.隐木桩组) o.visible = false;
        for (const o of this.隐顶件组) o.visible = false;
        for (const 舌 of this.火舌组) 舌.visible = false;
        this.焰材.emissiveIntensity = Math.max(0.05, 1.3 * Math.exp(-爆后 * 1.4));

        // 哨台顶甲板沿抛物线脱离下坠并伴随二次砸地弹跳，斜靠砸落于石木断桩旁
        const g = 14.5 * k;
        const vy0 = 1.8 * k;
        const yStart = 2.52 * k;
        const yLand = 1.06 * k;
        const tHit = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (yStart - yLand))) / g;
        const vyBounce = 0.25 * (g * tHit - vy0);
        const dtBounce = (2 * vyBounce) / g;

        let deckX = 0.56 * k;
        let deckZ = 0.36 * k;
        let deckY = yLand;
        let deckRotX = -0.34;
        let deckRotY = 0.30;
        let deckRotZ = 0.50;

        if (爆后 < tHit) {
          const r = 爆后 / tHit;
          deckX = 0.46 * k * r;
          deckZ = 0.30 * k * r;
          deckY = Math.max(yLand, yStart + vy0 * 爆后 - 0.5 * g * 爆后 * 爆后);
          deckRotX = -0.34 * r;
          deckRotY = 0.30 * r;
          deckRotZ = 0.50 * r;
        } else if (爆后 < tHit + dtBounce) {
          const u1 = 爆后 - tHit;
          const b = u1 / dtBounce;
          deckX = (0.46 + 0.10 * b) * k;
          deckZ = (0.30 + 0.06 * b) * k;
          deckY = Math.max(yLand, yLand + vyBounce * u1 - 0.5 * g * u1 * u1);
        }

        this.顶台枢.position.set(deckX, deckY, deckZ);
        this.顶台枢.rotation.set(deckRotX, deckRotY, deckRotZ);

        const 震衰 = Math.exp(-爆后 * 7.5);
        this.根枢.position.set(Math.sin(t * 52) * 0.03 * 震衰 * k, 0, 0);
        this.根枢.rotation.set(0, 0, Math.sin(t * 40) * 0.02 * 震衰);
        this.根枢.scale.set(1, 1, 1);

        步进碎块物理(this.碎块表, 爆后, k);

        if (this.死亡爆阶 < 2) {
          this.死亡爆阶 = 2;
          this.特效器.清理攻击弹();
          _起点本地.set(0, 1.95 * k, 0);
          this.特效器.触发摧毁爆炸(_起点本地);
        } else if (this.死亡爆阶 < 3 && 爆后 >= 0.11) {
          this.死亡爆阶 = 3;
          _起点本地.set(-0.25 * k, 2.55 * k, 0.25 * k);
          this.特效器.触发命中爆炸(_起点本地);
        } else if (this.死亡爆阶 < 4 && 爆后 >= tHit) {
          this.死亡爆阶 = 4;
          _起点本地.set(0.48 * k, 0.75 * k, 0.32 * k);
          this.特效器.触发命中爆炸(_起点本地);
        }
      }

      this.战旗左.rotation.x = 0.22;
      this.战旗右.rotation.x = -0.18;
      if (this.守卫长矛兵) {
        if (this.当前守卫动作 !== '死亡') {
          this.守卫长矛兵.设置动作('死亡');
          this.当前守卫动作 = '死亡';
        }
        this.模型组.updateMatrixWorld(true);
        this.守卫长矛兵.更新(时间, dt, 0, 0);
      }
      this.特效器.更新(dt, 时间, _目标本地, false);
      return;
    }

    this.恢复完整态();
    this.焰材.emissiveIntensity = 1.35 + Math.sin(t * 9.0) * 0.35;
    for (let i = 0; i < this.火舌组.length; i++) {
      this.火舌组[i].scale.set(1, 0.85 + Math.sin(t * 12 + i) * 0.25, 1);
    }

    if (是攻 || 是特攻) {
      // 统一由哨兵根枢 360° 转向目标，并用长矛手正投姿势出手
      目标守卫动作 = 是特攻 ? '特殊攻击' : '普通攻击';
      目标巡视 = Math.atan2(_目标本地.x - 0.06 * k, _目标本地.z - 0.06 * k);
    } else if (是舞) {
      目标守卫动作 = this.当前动作;
      目标巡视 = Math.sin(t * 2.2) * 0.28;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.78 ? Math.sin(((复相 - 0.45) / 0.33) * Math.PI) : 0;
      根Y = 2.1 * 落 * k;
      根缩Y = 1 - 0.20 * 压;
      根缩X = 1 + 0.14 * 压;
      根缩Z = 1 + 0.14 * 压;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      目标守卫动作 = this.当前动作;
      根旋Z = Math.sin(t * 6.5) * 0.12;
    }

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      根Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      根旋Z += -重创.推向 * 0.18 * 重创.包络;
      根缩X *= 1 + 0.10 * 重创.扁压;
      根缩Y *= 1 - 0.13 * 重创.扁压;
      根缩Z *= 1 + 0.10 * 重创.扁压;
    }

    this.平滑巡视转 = 角度平滑追随(this.平滑巡视转, 目标巡视, 14, dt);
    this.哨兵根枢.rotation.y = this.平滑巡视转;

    this.战旗左.rotation.x = 0.08 + Math.sin(t * 3.8) * 0.14;
    this.战旗右.rotation.x = 0.08 + Math.cos(t * 3.6) * 0.14;

    this.根枢.position.set(0, 根Y, 0);
    this.根枢.rotation.set(根旋X, 0, 根旋Z);
    this.根枢.scale.set(根缩X, 根缩Y, 根缩Z);

    if (this.守卫长矛兵) {
      if (目标守卫动作 !== this.当前守卫动作) {
        this.守卫长矛兵.设置动作(目标守卫动作);
        this.当前守卫动作 = 目标守卫动作;
      }
      this.模型组.updateMatrixWorld(true);
      this.守卫长矛兵.更新(时间, dt, 0, 0);
    }

    this.模型组.updateMatrixWorld(true);
    const 矛计时 = this.守卫长矛兵 ? this.守卫长矛兵.动作计时 : t;
    if (是攻) {
      const 攻周期 = 0.68;
      const 攻轮 = Math.floor(矛计时 / 攻周期);
      const 攻相 = (矛计时 % 攻周期) / 攻周期;
      if (攻相 >= 0.40 && this.上次攻击轮 !== 攻轮) {
        this.上次攻击轮 = 攻轮;
        this.投矛发射锚.getWorldPosition(_起点本地);
        this.模型组.worldToLocal(_起点本地);
        _发射向.subVectors(_目标本地, _起点本地);
        _发射向.y += 0.25 * _发射向.length();
        if (_发射向.lengthSq() < 1e-4) _发射向.set(Math.sin(this.平滑巡视转), 0, Math.cos(this.平滑巡视转));
        this.特效器.发射追踪弹(_起点本地, _发射向.normalize());
      }
    } else if (是特攻) {
      const 特周期 = 1.05;
      const 特轮 = Math.floor(矛计时 / 特周期);
      const 特相 = (矛计时 % 特周期) / 特周期;
      const 特槽 = 特相 >= 0.72 ? 特轮 * 3 + 2 : 特相 >= 0.44 ? 特轮 * 3 + 1 : 特相 >= 0.18 ? 特轮 * 3 : -1;
      if (特槽 >= 0 && 特槽 !== this.上次特攻槽) {
        this.上次特攻槽 = 特槽;
        this.投矛发射锚.getWorldPosition(_起点本地);
        this.模型组.worldToLocal(_起点本地);
        const 散 = ((特槽 % 3) - 1) * 0.28;
        this.哨兵根枢.getWorldQuaternion(_发射四元数);
        _发射向.set(Math.sin(散), 0.18, Math.cos(散)).applyQuaternion(_发射四元数);
        this.模型组.getWorldQuaternion(_发射四元数).invert();
        _发射向.applyQuaternion(_发射四元数).normalize();
        this.特效器.发射追踪弹(_起点本地, _发射向);
      }
    }
    this.特效器.更新(dt, 时间, _目标本地, (是攻 || 是特攻) && 含预标);
  }
}
