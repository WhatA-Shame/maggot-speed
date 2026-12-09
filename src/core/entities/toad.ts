import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  发光着色,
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
  计算三段侧踹阶段,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  创建伪随机,
  居中挤出,
  创建弯管几何,
} from './jungleSculptHelpers.ts';

const _特攻髋位 = new THREE.Vector3();
const _特攻髋矩阵 = new THREE.Matrix4();

let 缓存蛙皮纹理: THREE.CanvasTexture | null = null;
function 获取蛙皮纹理(): THREE.CanvasTexture | undefined {
  if (缓存蛙皮纹理) return 缓存蛙皮纹理;
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  const rand = 创建伪随机(30527);
  // 丑黄色底色
  ctx.fillStyle = '#bfa529';
  ctx.fillRect(0, 0, 512, 512);
  // 深绿褐色斑点与疣斑
  for (let i = 0; i < 90; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 24;
    ctx.fillStyle = rand() > 0.5 ? '#534710' : '#383008';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e6d35e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  缓存蛙皮纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙皮纹理.wrapS = THREE.RepeatWrapping;
  缓存蛙皮纹理.wrapT = THREE.RepeatWrapping;
  缓存蛙皮纹理.repeat.set(2, 2);
  缓存蛙皮纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙皮纹理;
}

let 缓存蛙眼纹理: THREE.CanvasTexture | null = null;
function 获取蛙眼纹理(): THREE.CanvasTexture | undefined {
  if (缓存蛙眼纹理) return 缓存蛙眼纹理;
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // 外圈暗褐巩膜边缘到亮琥珀金虹膜渐变
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, '#fff26b');
  grad.addColorStop(0.32, '#f0be22');
  grad.addColorStop(0.62, '#b87612');
  grad.addColorStop(0.84, '#593b0a');
  grad.addColorStop(1, '#261a05');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 放射状虹膜细纹与金斑点，增强真实蛤蟆眼质感
  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    const len1 = 36 + (i % 3) * 6;
    const len2 = 88 + ((i * 7) % 16);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 240, 150, 0.32)' : 'rgba(65, 36, 4, 0.34)';
    ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * len1, Math.sin(ang) * len1);
    ctx.lineTo(Math.cos(ang) * len2, Math.sin(ang) * len2);
    ctx.stroke();
  }
  ctx.restore();

  // 深色虹膜外轮缘（Limbal ring）与上眼影
  ctx.strokeStyle = 'rgba(24, 15, 3, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  const 顶影 = ctx.createLinearGradient(0, 48, 0, 145);
  顶影.addColorStop(0, 'rgba(18, 14, 4, 0.48)');
  顶影.addColorStop(1, 'rgba(18, 14, 4, 0)');
  ctx.fillStyle = 顶影;
  ctx.fillRect(0, 0, 256, 150);

  // 横向一字哑铃/葫芦形蛤蟆瞳孔（两端略宽，中间微收，贴近真蟾蜍瞳形）
  ctx.fillStyle = '#070709';
  ctx.beginPath();
  ctx.moveTo(68, 128);
  ctx.bezierCurveTo(68, 102, 98, 106, 128, 108);
  ctx.bezierCurveTo(158, 106, 188, 102, 188, 128);
  ctx.bezierCurveTo(188, 154, 158, 150, 128, 148);
  ctx.bezierCurveTo(98, 150, 68, 154, 68, 128);
  ctx.closePath();
  ctx.fill();

  // 瞳孔边缘一圈细金边（瞳孔高光环）
  ctx.strokeStyle = 'rgba(255, 232, 110, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 眼底水润反光点
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(96, 98, 11, 7, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(162, 150, 5, 0, Math.PI * 2);
  ctx.fill();

  缓存蛙眼纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙眼纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙眼纹理;
}

// ------------------------------------------
// 1. 丑黄蛤蟆高精度实现（稍瘦匀称体型 + 贴皮嘴唇 + 重画脚掌 + 后收手肘/前指膝盖）
// ------------------------------------------
function 计算蛤蟆躯干表皮点(
  s: number,
  a: number,
  k: number,
  是肚皮: boolean
): { x: number; y: number; z: number } {
  const z = (1.56 - s * 3.12) * k;
  const 端收 = s <= 0 || s >= 1 ? 0 : Math.pow(Math.max(0, Math.sin(s * Math.PI)), 0.54);

  // 整体比原版收瘦一圈，保留宽嘴头与圆润蛙腹比例
  const 头宽 = Math.exp(-Math.pow((s - 0.16) / 0.13, 2)) * 0.76;
  const 颈收 = -Math.exp(-Math.pow((s - 0.30) / 0.07, 2)) * 0.13;
  const 腹宽 = Math.exp(-Math.pow((s - 0.56) / 0.23, 2)) * 0.88;
  const 胯肩外扩 =
    Math.exp(-Math.pow((s - 0.75) / 0.11, 2)) * 0.12 +
    Math.exp(-Math.pow((s - 0.27) / 0.09, 2)) * 0.09;
  const 屁尖 = Math.max(0.18, 1.0 - Math.max(0, s - 0.72) * 1.85);
  const 半宽 = (0.21 + 头宽 + 颈收 + 腹宽 + (是肚皮 ? 0 : 胯肩外扩)) * 端收 * 屁尖 * k;

  const 头顶高 = Math.exp(-Math.pow((s - 0.22) / 0.14, 2)) * 0.39;
  const 背弓高 = Math.exp(-Math.pow((s - 0.55) / 0.22, 2)) * 0.58;
  const 上高 = (0.13 + 头顶高 + 背弓高) * 端收 * k;
  const 下深 = (0.15 + Math.exp(-Math.pow((s - 0.54) / 0.28, 2)) * 0.24) * 端收 * k;
  const 中心Y =
    (0.34 + 0.15 * Math.exp(-Math.pow((s - 0.52) / 0.32, 2)) - Math.max(0, s - 0.72) * 0.24) * k;

  const cosA = Math.cos(a);
  const sinA = Math.sin(a);

  let rx = cosA * 半宽;
  let ry = sinA >= 0 ? Math.pow(sinA, 0.85) * 上高 : -Math.pow(-sinA, 0.72) * 下深;

  if (sinA > 0) {
    const 眼棱区 =
      Math.exp(-Math.pow((s - 0.20) / 0.08, 2)) *
      Math.exp(-Math.pow((Math.abs(cosA) - 0.55) / 0.26, 2));
    const 背棱区 =
      Math.exp(-Math.pow((s - 0.46) / 0.20, 2)) *
      Math.exp(-Math.pow((Math.abs(cosA) - 0.42) / 0.28, 2));
    const 皱皮 = Math.sin(s * 26 + cosA * 4) * 0.018 * k * sinA;
    ry += (眼棱区 * 0.14 + 背棱区 * 0.08) * k + 皱皮;
  }

  if (是肚皮) {
    if (sinA > 0.05) {
      rx *= 0.76;
      ry *= 0.54;
    } else {
      rx *= 0.87;
      ry = ry * 1.015 - 0.007 * k;
    }
  }

  return { x: rx, y: 中心Y + ry, z };
}

function 创建蛤蟆塑形躯干几何(k: number, 是肚皮: boolean): THREE.BufferGeometry {
  const 纵段 = 32;
  const 环段 = 32;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  for (let i = 0; i <= 纵段; i++) {
    const s = i / 纵段;
    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const pt = 计算蛤蟆躯干表皮点(s, a, k, 是肚皮);
      位置.push(pt.x, pt.y, pt.z);
      uv坐标.push(j / 环段, s * 1.5);
    }
  }

  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 贴合面部皮肤轮廓的弯管嘴唇与嘴缝
 * 按躯干表皮方程精确采样沿嘴角的贴肤路径，确保任何角度都不悬空穿出
 */
function 创建贴肤嘴唇线(
  k: number,
  角偏移: number,
  法向内嵌: number,
  起径: number,
  中径: number
): THREE.BufferGeometry {
  const 点数 = 21;
  const 点列: THREE.Vector3[] = [];
  for (let i = 0; i < 点数; i++) {
    const u = i / (点数 - 1);
    const t = u * 2 - 1; // -1(左嘴角) -> 0(吻端正中) -> +1(右嘴角)
    const s = Math.max(0.004, Math.abs(t) * 0.232);
    const 嘴角弯 = 0.14 * Math.sin(Math.abs(t) * Math.PI * 0.62);
    const 基础角 = t < 0 ? Math.PI + 嘴角弯 - 角偏移 : -嘴角弯 + 角偏移;
    const pt = 计算蛤蟆躯干表皮点(s, 基础角, k, false);
    // 沿水平径向微内嵌使管体紧紧咬合表皮
    const radLen = Math.hypot(pt.x, pt.z - 0.92 * k) || 1;
    const ix = pt.x - (pt.x / radLen) * 法向内嵌;
    const iz = pt.z - ((pt.z - 0.92 * k) / radLen) * 法向内嵌;
    点列.push(new THREE.Vector3(ix, pt.y, iz));
  }
  return 创建弯管几何(
    点列,
    起径,
    起径,
    24,
    8,
    (u) => {
      const belly = Math.pow(Math.sin(u * Math.PI), 0.52);
      return (起径 + (中径 - 起径) * belly) / Math.max(0.0005, 起径);
    },
    true,
    true
  );
}

/**
 * 完整重画的青蛙脚掌 / 手掌：
 * - 贝塞尔内凹扇形脚蹼（挤出倒角实体，绝非圆柱扇片）
 * - 掌心与脚跟肉垫（顶面皮色 + 底面浅黄软掌垫）
 * - 4根自然非对称长短弯曲指趾 + 扁圆贴地吸盘垫
 */
interface 趾规格 {
  角: number;
  长: number;
  粗: number;
}

function 获取脚掌轮廓Shape(
  k: number,
  趾组: 趾规格[],
  掌宽: number,
  跟后: number,
  蹼占比: number
): THREE.Shape {
  const s = new THREE.Shape();
  // 在 XZ 平面绘图（挤出后 rotateX(-Math.PI/2) 使 +Z 朝前，Shape Y 对应 -Z，因此直接传入 (x, -z)）
  const 趾末点 = 趾组.map((t) => {
    const r = t.长 * 蹼占比 * k;
    return { x: Math.sin(t.角) * r, y: -Math.cos(t.角) * r };
  });

  const 左跟X = -掌宽 * 0.56 * k;
  const 右跟X = 掌宽 * 0.56 * k;
  const 跟Y = 跟后 * k;

  s.moveTo(0, 跟Y * 1.15);
  s.quadraticCurveTo(左跟X * 0.85, 跟Y, 左跟X, 跟Y * 0.25);
  s.quadraticCurveTo(左跟X * 1.05, -0.06 * k, 趾末点[0].x, 趾末点[0].y);

  for (let i = 0; i < 趾末点.length - 1; i++) {
    const p0 = 趾末点[i];
    const p1 = 趾末点[i + 1];
    // 蹼缘在相邻指趾之间向掌心内凹形成真实月牙形蹼膜
    const mx = (p0.x + p1.x) * 0.5 * 0.68;
    const my = (p0.y + p1.y) * 0.5 * 0.68;
    s.quadraticCurveTo(mx, my, p1.x, p1.y);
  }

  s.quadraticCurveTo(右跟X * 1.05, -0.06 * k, 右跟X, 跟Y * 0.25);
  s.quadraticCurveTo(右跟X * 0.85, 跟Y, 0, 跟Y * 1.15);
  s.closePath();
  return s;
}

function 创建蛤蟆脚掌(
  k: number,
  是左: boolean,
  是后腿: boolean,
  蛙皮材: THREE.Material,
  掌底肉材: THREE.Material,
  蹼膜肉材: THREE.Material
): THREE.Group {
  const 脚组 = new THREE.Group();
  const 侧 = 是左 ? 1 : -1; // 左脚内侧在 +X、外侧在 -X；右脚镜像
  const 倍 = 是后腿 ? 1.0 : 0.64;

  // 自然非对称4趾（内侧最短拇趾 -> 中内 -> 最长主趾 -> 外趾）
  const 趾组: 趾规格[] = 是后腿
    ? [
        { 角: 侧 * 0.60, 长: 0.48 * 倍, 粗: 0.044 * 倍 },
        { 角: 侧 * 0.19, 长: 0.64 * 倍, 粗: 0.048 * 倍 },
        { 角: -侧 * 0.16, 长: 0.74 * 倍, 粗: 0.052 * 倍 },
        { 角: -侧 * 0.55, 长: 0.58 * 倍, 粗: 0.045 * 倍 },
      ]
    : [
        { 角: 侧 * 0.66, 长: 0.42 * 倍, 粗: 0.046 * 倍 },
        { 角: 侧 * 0.22, 长: 0.56 * 倍, 粗: 0.050 * 倍 },
        { 角: -侧 * 0.16, 长: 0.62 * 倍, 粗: 0.052 * 倍 },
        { 角: -侧 * 0.56, 长: 0.48 * 倍, 粗: 0.046 * 倍 },
      ];
  // 按从左(-X)到右(+X)排序以便连续勾勒蹼缘
  const 排序趾 = [...趾组].sort((a, b) => Math.sin(a.角) - Math.sin(b.角));

  // 1. 脚踝/手腕与肉感掌丘（锚点在脚踝 y=0，脚底肉垫贴近 y=-0.056k）
  const 踵宽 = (是后腿 ? 0.28 : 0.22) * k;
  const 跟后 = 是后腿 ? 0.16 : 0.12;
  const 掌外形 = 获取脚掌轮廓Shape(k, 排序趾, 踵宽 / k, 跟后, 是后腿 ? 0.44 : 0.36);
  const 掌丘几何 = 居中挤出(掌外形, 0.050 * k, 0.012 * k, 0.010 * k, 2, 10);
  掌丘几何.rotateX(-Math.PI / 2);
  const 掌丘 = new THREE.Mesh(掌丘几何, 蛙皮材);
  掌丘.position.set(0, -0.022 * k, 0.05 * k);
  掌丘.castShadow = true;
  脚组.add(掌丘);

  const 底垫外形 = 获取脚掌轮廓Shape(k, 排序趾, (踵宽 * 0.92) / k, 跟后 * 0.85, 是后腿 ? 0.40 : 0.32);
  const 底垫几何 = 居中挤出(底垫外形, 0.024 * k, 0.005 * k, 0.005 * k, 2, 8);
  底垫几何.rotateX(-Math.PI / 2);
  const 底垫 = new THREE.Mesh(底垫几何, 掌底肉材);
  底垫.position.set(0, -0.044 * k, 0.05 * k);
  脚组.add(底垫);

  // 2. 月牙弧边蹼膜（后脚大蹼膜，前爪仅基部微蹼）
  const 蹼占比 = 是后腿 ? 0.78 : 0.44;
  const 蹼外形 = 获取脚掌轮廓Shape(k, 排序趾, (踵宽 * 0.86) / k, 跟后 * 0.5, 蹼占比);
  const 蹼几何 = 居中挤出(蹼外形, 0.018 * k, 0.004 * k, 0.004 * k, 2, 10);
  蹼几何.rotateX(-Math.PI / 2);
  const 蹼膜 = new THREE.Mesh(蹼几何, 蹼膜肉材);
  蹼膜.position.set(0, -0.043 * k, 0.03 * k);
  蹼膜.castShadow = true;
  脚组.add(蹼膜);

  // 3. 4根弯曲指趾 + 指节拱起 + 扁平贴地吸盘垫
  for (const t of 排序趾) {
    const dx = Math.sin(t.角);
    const dz = Math.cos(t.角);
    const 起R = (是后腿 ? 0.065 : 0.052) * k;
    const 趾长 = t.长 * k;
    const 趾点 = [
      new THREE.Vector3(dx * 起R, -0.016 * k, dz * 起R + 0.02 * k),
      new THREE.Vector3(dx * (趾长 * 0.48), -0.006 * k, dz * (趾长 * 0.48) + 0.02 * k),
      new THREE.Vector3(dx * (趾长 * 0.94), -0.036 * k, dz * (趾长 * 0.94) + 0.02 * k),
    ];
    const 趾几何 = 创建弯管几何(
      趾点,
      t.粗 * k,
      t.粗 * 0.56 * k,
      8,
      8,
      (u) => 1 + 0.14 * Math.sin(u * Math.PI),
      true,
      true
    );
    const 趾 = new THREE.Mesh(趾几何, 蛙皮材);
    趾.castShadow = true;
    脚组.add(趾);

    const 垫 = new THREE.Mesh(new THREE.SphereGeometry(t.粗 * 1.15 * k, 10, 8), 掌底肉材);
    垫.scale.set(1.18, 0.44, 1.32);
    垫.rotation.y = t.角;
    垫.position.set(dx * 趾长, -0.043 * k, dz * 趾长 + 0.02 * k);
    脚组.add(垫);
  }

  // 踝骨/腕骨圆顺过渡
  const 踝垫 = new THREE.Mesh(new THREE.SphereGeometry((是后腿 ? 0.074 : 0.054) * k, 10, 8), 蛙皮材);
  踝垫.scale.set(1.05, 0.85, 1.15);
  踝垫.position.set(0, 0.0, 0);
  脚组.add(踝垫);

  return 脚组;
}

function 创建脚印残影形状几何(k: number): THREE.BufferGeometry {
  const 趾组: 趾规格[] = [
    { 角: -0.55, 长: 0.60, 粗: 0.05 },
    { 角: -0.17, 长: 0.74, 粗: 0.05 },
    { 角: 0.19, 长: 0.65, 粗: 0.05 },
    { 角: 0.60, 长: 0.48, 粗: 0.05 },
  ];
  const sh = 获取脚掌轮廓Shape(k, 趾组, 0.28, 0.16, 0.88);
  const g = 居中挤出(sh, 0.024 * k, 0.004 * k, 0.004 * k, 1, 8);
  g.rotateX(-Math.PI / 2);
  return g;
}

function 创建肌肉腿段几何(长: number, 上粗: number, 肚粗: number, 下粗: number, 扁宽比 = 1.12): THREE.BufferGeometry {
  const 圆柱 = new THREE.CylinderGeometry(1, 1, 长, 16, 14);
  const pos = 圆柱.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, 0.5 - y / 长));
    const 肌肚 = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const 半径 = 上粗 + (下粗 - 上粗) * t + 肚粗 * 肌肚;
    pos.setX(i, pos.getX(i) * 半径 * 扁宽比);
    pos.setZ(i, pos.getZ(i) * 半径);
  }
  圆柱.computeVertexNormals();
  return 圆柱;
}

const 融合段数 = 10;
const 融合环数 = 16;
const _融合P0 = new THREE.Vector3();
const _融合H = new THREE.Vector3();
const _融合K = new THREE.Vector3();
const _融合C1 = new THREE.Vector3();
const _融合C2 = new THREE.Vector3();
const _融合切线0 = new THREE.Vector3();
const _融合切线1 = new THREE.Vector3();
const _融合法线 = new THREE.Vector3();
const _融合副法 = new THREE.Vector3();
const _融合中心 = new THREE.Vector3();
const _融合旋转 = new THREE.Quaternion();
const _融合上参考 = new THREE.Vector3(0, 1, 0);
const _融合前参考 = new THREE.Vector3(0, 0, 1);

function 创建融合肉套网格(材质: THREE.Material): THREE.Mesh {
  const 顶点数 = (融合段数 + 1) * (融合环数 + 1);
  const 位置 = new Float32Array(顶点数 * 3);
  const uv = new Float32Array(顶点数 * 2);
  const 索引: number[] = [];

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    for (let j = 0; j <= 融合环数; j++) {
      const v = j / 融合环数;
      const idx = i * (融合环数 + 1) + j;
      uv[idx * 2] = v * 1.2;
      uv[idx * 2 + 1] = u * 1.4;
    }
  }
  for (let i = 0; i < 融合段数; i++) {
    for (let j = 0; j < 融合环数; j++) {
      const a = i * (融合环数 + 1) + j;
      const b = a + 融合环数 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(索引);
  const mesh = new THREE.Mesh(geo, 材质);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function 更新融合肉套网格(
  网格: THREE.Mesh,
  p0: THREE.Vector3,
  h: THREE.Vector3,
  k点: THREE.Vector3,
  k: number,
  是后腿: boolean
) {
  _融合C1.copy(h);
  _融合C2.copy(k点).sub(h).multiplyScalar(0.45).add(h);

  const posAttr = 网格.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    const inv = 1 - u;
    const b0 = inv * inv * inv;
    const b1 = 3 * inv * inv * u;
    const b2 = 3 * inv * u * u;
    const b3 = u * u * u;

    _融合中心.set(
      b0 * p0.x + b1 * _融合C1.x + b2 * _融合C2.x + b3 * k点.x,
      b0 * p0.y + b1 * _融合C1.y + b2 * _融合C2.y + b3 * k点.y,
      b0 * p0.z + b1 * _融合C1.z + b2 * _融合C2.z + b3 * k点.z
    );

    const d0 = 3 * inv * inv;
    const d1 = 6 * inv * u;
    const d2 = 3 * u * u;
    _融合切线1.set(
      d0 * (_融合C1.x - p0.x) + d1 * (_融合C2.x - _融合C1.x) + d2 * (k点.x - _融合C2.x),
      d0 * (_融合C1.y - p0.y) + d1 * (_融合C2.y - _融合C1.y) + d2 * (k点.y - _融合C2.y),
      d0 * (_融合C1.z - p0.z) + d1 * (_融合C2.z - _融合C1.z) + d2 * (k点.z - _融合C2.z)
    );
    if (_融合切线1.lengthSq() < 1e-8) {
      _融合切线1.copy(k点).sub(p0);
    }
    _融合切线1.normalize();

    if (i === 0) {
      _融合切线0.copy(_融合切线1);
      _融合法线.copy(_融合上参考).addScaledVector(_融合切线1, -_融合上参考.dot(_融合切线1));
      if (_融合法线.lengthSq() < 1e-4) {
        _融合法线.copy(_融合前参考).addScaledVector(_融合切线1, -_融合前参考.dot(_融合切线1));
      }
      _融合法线.normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
    } else {
      _融合旋转.setFromUnitVectors(_融合切线0, _融合切线1);
      _融合法线.applyQuaternion(_融合旋转);
      _融合法线.addScaledVector(_融合切线1, -_融合法线.dot(_融合切线1)).normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
      _融合切线0.copy(_融合切线1);
    }

    const 肌肚 = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const rN = 是后腿
      ? (0.25 * inv + 0.16 * u + 0.12 * 肌肚) * k
      : (0.16 * inv + 0.088 * u + 0.03 * 肌肚) * k;
    const rB = 是后腿
      ? (0.30 * inv + 0.16 * u + 0.15 * 肌肚) * k
      : (0.19 * inv + 0.088 * u + 0.04 * 肌肚) * k;

    for (let j = 0; j <= 融合环数; j++) {
      const a = (j / 融合环数) * Math.PI * 2;
      const cosA = Math.cos(a) * rN;
      const sinA = Math.sin(a) * rB;
      const off = (i * (融合环数 + 1) + j) * 3;
      arr[off] = _融合中心.x + _融合法线.x * cosA + _融合副法.x * sinA;
      arr[off + 1] = _融合中心.y + _融合法线.y * cosA + _融合副法.y * sinA;
      arr[off + 2] = _融合中心.z + _融合法线.z * cosA + _融合副法.z * sinA;
    }
  }

  posAttr.needsUpdate = true;
  网格.geometry.computeVertexNormals();
}

export class 丑黄蛤蟆模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 躯干肉体组: THREE.Group = new THREE.Group();
  private 喉囊: THREE.Mesh | null = null;
  private 舌头: THREE.Mesh | null = null;
  private 眼球左: THREE.Group | null = null;
  private 眼球右: THREE.Group | null = null;
  private 节肢群: {
    根: THREE.Group;
    大腿骨节: THREE.Group;
    大腿: THREE.Group;
    融合肉套: THREE.Mesh;
    膝盖: THREE.Group;
    小腿: THREE.Mesh;
    蹼脚: THREE.Group;
    基准偏角: number;
    是左: boolean;
    是后腿: boolean;
    基准X: number;
    基准Z: number;
    锚点X: number;
    跨度X: number;
    抬升Y: number;
    基准小腿长: number;
  }[] = [];
  private 残影队列: {
    mesh: THREE.Group;
    存活时间: number;
    寿命: number;
    材质: THREE.MeshBasicMaterial;
  }[] = [];
  private 残影采样计时: number = 0;
  private 仪表针: THREE.Mesh | null = null;
  private 惯性 = new 角色惯性器();
  private 直立进度: number = 0;
  private 爬行相位: number = 0;
  private 奔跑相位: number = 0;
  private 倒退相位: number = 0;

  constructor() {
    super('frog', '丑黄蛤蟆', '');
    this.参数 = {
      身体缩放: 1.0,
      基础步频: 12,
      关节粗细: 0.13,
      脓包密度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '身体缩放', 名称: '体型大小', 类型: '数字', 最小值: 0.6, 最大值: 1.8, 步长: 0.1, 默认值: 1.0 },
      { 键: '基础步频', 名称: '爬行步频', 类型: '数字', 最小值: 4, 最大值: 30, 步长: 1, 默认值: 12 },
      { 键: '关节粗细', 名称: '节肢粗细', 类型: '数字', 最小值: 0.06, 最大值: 0.24, 步长: 0.01, 默认值: 0.13 },
    ];
  }

  构建() {
    this.躯干 = new THREE.Group();
    this.躯干肉体组 = new THREE.Group();
    this.躯干.add(this.躯干肉体组);
    this.模型组.add(this.躯干);

    const k = (this.参数.身体缩放 || 1.0) * 0.76;

    // 1. 稍瘦匀称的赖蛤蟆塑形躯干与浅黄腹肚
    const 蛙皮纹 = 获取蛙皮纹理();
    const 身体材质 = new THREE.MeshStandardMaterial({
      map: 蛙皮纹,
      color: 0xd4be36,
      roughness: 0.68,
      metalness: 0.08,
    });
    const 身体 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, false), 身体材质);
    身体.castShadow = true;
    this.躯干肉体组.add(身体);

    const 肚皮 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, true), 粗糙着色(0xf5e888));
    this.躯干肉体组.add(肚皮);

    // 2. 紧贴表皮的上下嘴唇 + 深色嘴缝 + 鼻孔 + 伸吐粉舌
    const 嘴缝 = new THREE.Mesh(
      创建贴肤嘴唇线(k, 0, 0.008 * k, 0.014 * k, 0.025 * k),
      粗糙着色(0x3a3008)
    );
    const 上嘴唇 = new THREE.Mesh(
      创建贴肤嘴唇线(k, -0.08, 0.010 * k, 0.016 * k, 0.030 * k),
      粗糙着色(0xb5a028)
    );
    const 下嘴唇 = new THREE.Mesh(
      创建贴肤嘴唇线(k, 0.08, 0.010 * k, 0.014 * k, 0.026 * k),
      粗糙着色(0xded16a)
    );
    this.躯干肉体组.add(嘴缝, 上嘴唇, 下嘴唇);

    const 舌头几何 = new THREE.BoxGeometry(0.26 * k, 0.045 * k, 0.78 * k);
    this.舌头 = new THREE.Mesh(舌头几何, 光滑着色(0xff5588));
    this.舌头.position.set(0, 0.34 * k, 1.44 * k);
    this.舌头.rotation.x = 0.14;
    this.舌头.visible = false;
    this.躯干肉体组.add(this.舌头);

    for (const sx of [-1, 1]) {
      const 鼻点 = 计算蛤蟆躯干表皮点(0.055, sx < 0 ? Math.PI - 0.72 : 0.72, k, false);
      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 6, 6), 粗糙着色(0x1a1604));
      鼻孔.position.set(鼻点.x, 鼻点.y + 0.004 * k, 鼻点.z);
      this.躯干肉体组.add(鼻孔);
    }

    // 3. 嵌在立体眉骨眼窝里的分层大蛙眼（虹膜修正朝前 + 透明角膜罩 + 上下弧形眼睑）
    const 眼纹 = 获取蛙眼纹理();
    const 眼球材 = new THREE.MeshStandardMaterial({
      map: 眼纹,
      color: 眼纹 ? 0xffffff : 0xffe838,
      roughness: 0.16,
      metalness: 0.08,
    });
    const 角膜罩材 = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.04,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    });
    const 瞳孔深核材 = new THREE.MeshBasicMaterial({ color: 0x050507 });
    const 眼睑线材 = 粗糙着色(0x3a3208);
    const 上眼睑皮材 = 粗糙着色(0x7a6a14);
    const 下眼睑皮材 = 粗糙着色(0x9a8924);

    for (const sx of [-0.43, 0.43]) {
      const 侧符 = sx > 0 ? 1 : -1;

      // 固定在头骨上的微凹眼窝与弧形眉骨脊（避免眼球弹跳时眼窝脱离头骨）
      const 眼眶座 = new THREE.Group();
      眼眶座.position.set(sx * k, 0.70 * k, 0.86 * k);
      const 眼窝垫 = new THREE.Mesh(new THREE.SphereGeometry(0.285 * k, 14, 10), 粗糙着色(0x6e5f12));
      眼窝垫.scale.set(1.04, 0.72, 0.96);
      眼眶座.add(眼窝垫);

      const 眉骨脊 = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.056 * k, 0.24 * k, 6, 10),
        上眼睑皮材
      );
      眉骨脊.rotation.z = Math.PI * 0.5 - 侧符 * 0.22;
      眉骨脊.rotation.y = 侧符 * 0.34;
      眉骨脊.position.set(侧符 * 0.02 * k, 0.215 * k, 0.02 * k);
      眼眶座.add(眉骨脊);
      this.躯干肉体组.add(眼眶座);

      const 眼组 = new THREE.Group();
      眼组.position.set(sx * k, 0.73 * k, 0.88 * k);

      // 使用 phiStart = -Math.PI * 0.5，使纹理中心 (u=0.5, v=0.5) 严格朝向局部 +Z 正前方
      const 眼球半径 = 0.238 * k;
      const 眼球 = new THREE.Mesh(
        new THREE.SphereGeometry(眼球半径, 22, 18, -Math.PI * 0.5, Math.PI * 2),
        眼球材
      );
      眼球.rotation.y = 侧符 * 0.26;
      眼球.rotation.x = -0.04;
      眼球.position.set(0, 0.028 * k, 0.065 * k);
      眼组.add(眼球);

      // 眼球正前方的微凸横瞳核（作为眼球子级，严格贴合虹膜中心）
      const 横瞳核 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 12, 10), 瞳孔深核材);
      横瞳核.scale.set(1.58, 0.54, 0.26);
      横瞳核.position.set(0, 0, 眼球半径 * 0.945);
      眼球.add(横瞳核);

      // 轻微凸起的角膜光泽外罩（与眼球同心，提供湿润镜面高光）
      const 角膜罩 = new THREE.Mesh(
        new THREE.SphereGeometry(0.248 * k, 20, 16),
        角膜罩材
      );
      角膜罩.position.copy(眼球.position);
      眼组.add(角膜罩);

      // 贴合眼球曲面的完整弧形上眼睑帽（微向后倾，前端露出饱满琥珀虹膜，后端严密收入眼窝）
      const 上睑半径 = 0.256 * k;
      const 上睑弧角 = Math.PI * 0.47;
      const 上眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(上睑半径, 20, 12, 0, Math.PI * 2, 0, 上睑弧角),
        上眼睑皮材
      );
      上眼睑.material.side = THREE.DoubleSide;
      上眼睑.position.copy(眼球.position);
      上眼睑.rotation.set(-0.22, 侧符 * 0.22, -侧符 * 0.08);
      眼组.add(上眼睑);

      // 严格贴合上眼睑前缘的细暗眼睑折线（位于上眼睑局部前缘圆周）
      const 上睑缘线 = new THREE.Mesh(
        new THREE.TorusGeometry(上睑半径 * Math.sin(上睑弧角), 0.015 * k, 8, 20, Math.PI),
        眼睑线材
      );
      上睑缘线.position.y = 上睑半径 * Math.cos(上睑弧角);
      上睑缘线.rotation.x = Math.PI * 0.5;
      上眼睑.add(上睑缘线);

      // 贴合眼球下缘的弧形下眼睑（托住眼球底部，形成真实眼眶包裹感）
      const 下睑半径 = 0.252 * k;
      const 下眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(下睑半径, 20, 10, 0, Math.PI * 2, Math.PI * 0.70, Math.PI * 0.30),
        下眼睑皮材
      );
      下眼睑.material.side = THREE.DoubleSide;
      下眼睑.position.copy(眼球.position);
      下眼睑.rotation.set(-0.14, 侧符 * 0.22, 0);
      眼组.add(下眼睑);

      this.躯干肉体组.add(眼组);
      if (sx < 0) this.眼球左 = 眼组;
      else this.眼球右 = 眼组;
    }

    // 4. 贴合下巴底部的软喉囊
    const 喉囊几何 = new THREE.SphereGeometry(0.25 * k, 16, 12);
    喉囊几何.scale(1.12, 0.38, 0.88);
    this.喉囊 = new THREE.Mesh(
      喉囊几何,
      new THREE.MeshStandardMaterial({
        color: 0xf7eb8c,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.喉囊.position.set(0, 0.21 * k, 0.96 * k);
    this.躯干肉体组.add(this.喉囊);

    // 5. 收窄适配的鞍座与气压表
    const 鞍座 = new THREE.Mesh(new THREE.BoxGeometry(0.62 * k, 0.10 * k, 0.64 * k), 金属着色(0x333333));
    鞍座.position.set(0, 0.90 * k, -0.14 * k);
    const 靠背 = new THREE.Mesh(new THREE.BoxGeometry(0.62 * k, 0.38 * k, 0.09 * k), 金属着色(0x333333));
    靠背.position.set(0, 1.11 * k, -0.42 * k);
    靠背.rotation.x = -0.25;
    const 绑带 = new THREE.Mesh(new THREE.BoxGeometry(0.69 * k, 0.045 * k, 0.78 * k), 粗糙着色(0x6b3f17));
    绑带.position.set(0, 0.87 * k, -0.14 * k);
    const 表盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * k, 0.09 * k, 0.07 * k, 12), 金属着色(0xd4af37));
    表盘.rotation.x = Math.PI / 3;
    表盘.position.set(0.35 * k, 0.94 * k, 0.28 * k);
    this.仪表针 = new THREE.Mesh(new THREE.BoxGeometry(0.018 * k, 0.07 * k, 0.01 * k), 发光着色(0xff2200, 1.5));
    this.仪表针.position.set(0.35 * k, 0.97 * k, 0.29 * k);
    this.躯干肉体组.add(鞍座, 靠背, 绑带, 表盘, this.仪表针);

    // 6. 四条青蛙腿：趴下时前肢手肘明显向后收(-Z)，后腿膝盖明显向前顶(+Z)
    this.节肢群 = [];
    const 足位 = [
      { x: -0.50, z: 0.66, 锚x: -0.26, 角: -0.46, 左: true, 序号: 0, 后: false },
      { x: 0.50, z: 0.66, 锚x: 0.26, 角: 0.46, 左: false, 序号: 1, 后: false },
      { x: -0.56, z: -0.76, 锚x: -0.28, 角: 0.72, 左: true, 序号: 2, 后: true },
      { x: 0.56, z: -0.76, 锚x: 0.28, 角: -0.72, 左: false, 序号: 3, 后: true },
    ];
    const 蛙皮材 = 身体材质;
    const 蛙腹肉色 = 粗糙着色(0xf3e896);
    const 蹼膜肉材 = 粗糙着色(0xb5a024);

    for (const c of 足位) {
      const 是后腿 = c.后;
      const 根 = new THREE.Group();
      根.position.set(c.x * k, (是后腿 ? 0.44 : 0.42) * k, c.z * k);
      根.rotation.y = c.角;

      const 大腿骨节 = new THREE.Group();
      根.add(大腿骨节);

      const 大腿组 = new THREE.Group();
      大腿骨节.add(大腿组);

      const 跨度X = (c.左 ? -1 : 1) * (是后腿 ? 1.24 : 0.74) * k;
      const 抬升Y = (是后腿 ? 0.48 : 0.24) * k;

      const 融合肉套 = 创建融合肉套网格(蛙皮材);
      this.躯干.add(融合肉套);

      const 膝盖 = new THREE.Group();
      膝盖.position.set(跨度X, 抬升Y, 0);
      const 膝接缝 = new THREE.Mesh(
        new THREE.SphereGeometry((是后腿 ? 0.165 : 0.092) * k, 10, 10),
        蛙皮材
      );
      膝盖.add(膝接缝);
      大腿组.add(膝盖);

      const 基准小腿长 = (是后腿 ? 1.54 : 1.02) * k;
      const 小腿几何 = 是后腿
        ? 创建肌肉腿段几何(基准小腿长, 0.15 * k, 0.055 * k, 0.066 * k, 1.0)
        : 创建肌肉腿段几何(基准小腿长, 0.088 * k, 0.025 * k, 0.048 * k, 1.0);
      const 肌肉小腿 = new THREE.Mesh(小腿几何, 蛙皮材);
      肌肉小腿.position.set(0, -基准小腿长 / 2, 0);
      膝盖.add(肌肉小腿);

      // 重画后的立体扇蹼脚掌/肉垫手掌
      const 蹼脚组 = 创建蛤蟆脚掌(k, c.左, 是后腿, 蛙皮材, 蛙腹肉色, 蹼膜肉材);
      蹼脚组.position.set(0, -基准小腿长, 0);

      膝盖.add(蹼脚组);
      this.躯干.add(根);

      this.节肢群.push({
        根,
        大腿骨节,
        大腿: 大腿组,
        融合肉套,
        膝盖,
        小腿: 肌肉小腿,
        蹼脚: 蹼脚组,
        基准偏角: c.角,
        是左: c.左,
        是后腿,
        基准X: c.x,
        基准Z: c.z,
        锚点X: c.锚x,
        跨度X,
        抬升Y,
        基准小腿长,
      });
    }

    // 7. 匹配新脚掌轮廓的三维空间动态残影队列
    this.残影队列 = [];
    const 影几何 = 创建脚印残影形状几何(k);
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xffd23a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 影膜 = new THREE.Mesh(影几何, 材);
      影膜.position.set(0, 0.02 * k, 0.04 * k);
      残影组.add(影膜);
      残影组.visible = false;
      this.模型组.add(残影组);
      this.标记非导出特效(残影组);
      this.残影队列.push({ mesh: 残影组, 存活时间: 999, 寿命: 0.32, 材质: 材 });
    }

    // 8. 尾气挂点绑在屁股末端躯干上
    this.尾气挂点组 = [];
    for (const sx of [-0.30, 0.30]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx * k, 0.38 * k, -1.40 * k);
      this.躯干肉体组.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 9. 四只脚掌漂移触点
    this.漂移触点组 = [];
    this.节肢群.forEach((腿, idx) => {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.012 * k, 0.18 * k);
      腿.蹼脚.add(触点);
      this.漂移触点组.push({
        键后缀: 'frog-' + idx,
        挂点: 触点,
        贴地: true,
        宽: 腿.是后腿 ? 0.32 : 0.18,
        轨色: [0.36, 0.42, 0.12],
        烟色: [0.64, 0.68, 0.28],
        烟起大: 腿.是后腿 ? 1.2 : 0.85,
        烟终大: 腿.是后腿 ? 3.3 : 2.3,
        烟频: 腿.是后腿 ? 34 : 20,
        烟浓: 0.42,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    });
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    this.动作计时 += 增量;
    const t = this.动作计时;
    const k = (this.参数.身体缩放 || 1.0) * 0.76;
    const 惯性态 = this.惯性.更新(时间, 增量, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 惯性态.有效速度;
    this.模型组.scale.set(1, 1, 1);
    this.躯干.rotation.set(0, 0, 0);
    this.躯干.position.set(0, 0, 0);
    this.躯干肉体组.scale.set(1, 1, 1);

    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是冲线 = this.当前动作 === '庆祝';
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是倒车 = this.当前动作 === '倒车' || (!!环境?.是否倒车 && this.当前动作 !== '大加速' && this.当前动作 !== '中加速' && this.当前动作 !== '小加速' && !是特攻 && !是捣乱 && !是死亡);
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;

    if (this.仪表针) {
      const 针静 = 亡态 ? 1 - 亡态.倒 : 1;
      const 针颤幅 = Math.min(0.45, 0.06 + (有效速 / 60) * 0.39);
      this.仪表针.rotation.z = Math.sin(时间 * 12) * 针颤幅 * 针静 + (有效速 / 60) * 2.2;
    }
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候动作 = 是嘲讽 || 是笑话 || 是跳舞;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 0.72) / 0.72;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 击浪 = 踹相.蹬腿度;
    const 普攻蓄 = 是普攻 && 捣相 < 0.28 ? Math.sin((捣相 / 0.28) * Math.PI) : 0;
    const 普攻突 = 是普攻 && 捣相 >= 0.24 && 捣相 <= 0.78 ? Math.sin(((捣相 - 0.24) / 0.54) * Math.PI) : 0;
    const 特周期 = 1.68;
    const 特相 = 是特攻 ? (环境 ? Math.min(1, t / 特周期) : (t % 特周期) / 特周期) : 0;
    const 滑01 = (v: number) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };
    const 特蓄 = 是特攻
      ? (特相 < 0.13 ? 滑01(特相 / 0.13) : 特相 < 0.19 ? 1 - 滑01((特相 - 0.13) / 0.06) : 0)
      : 0;
    const 特空原 = 是特攻 && 特相 > 0.16 && 特相 < 0.78 ? (特相 - 0.16) / 0.62 : 0;
    const 特空弦 = 特空原 > 0 ? Math.sin(特空原 * Math.PI) : 0;
    const 特滞阶1 = 特空弦 * (1.5 - 0.5 * 特空弦 * 特空弦);
    const 跳空度 = 特滞阶1 * (1.5 - 0.5 * 特滞阶1 * 特滞阶1);
    const 蹬直度 = 是特攻
      ? (特相 >= 0.16 && 特相 < 0.26
          ? 滑01((特相 - 0.16) / 0.10)
          : 特相 >= 0.26 && 特相 < 0.68
            ? 1.0
            : 特相 >= 0.68 && 特相 < 0.78
              ? 1 - 滑01((特相 - 0.68) / 0.10)
              : 0)
      : 0;
    const 特落地压 = 是特攻 && 特相 >= 0.78 && 特相 <= 0.95 ? Math.sin(((特相 - 0.78) / 0.17) * Math.PI) : 0;
    const 重创 = this.步进重创状态(增量);

    this.更新攻击轨迹(是捣乱, 攻向, 捣相, 0x84cc16, 0xf43f5e, 1.48 * k, 0.72 * k, 0.20);

    if (this.喉囊) {
      if (重创.激活) {
        const 气 = 1.0 + 重创.扁压 * 0.92 + Math.abs(重创.震波) * 0.22;
        this.喉囊.scale.set(气 * 1.15, 气 * 0.82, 气);
      } else if (亡态) {
        const 气 = 1.0 + 0.20 * 亡态.蓄 + 0.18 * 亡态.终倒;
        this.喉囊.scale.set(气, Math.max(0.46, 1.0 + 0.12 * 亡态.蓄 - 0.54 * 亡态.终倒), 1.0 + 0.12 * 亡态.终倒);
      } else if (是吟唱) {
        const 咒鼓 = 1.38 + Math.sin(t * 7.5) * 0.22;
        this.喉囊.scale.set(咒鼓, 咒鼓 * 1.24, 咒鼓);
      } else if (是普攻) {
        const 吸鼓 = 1.0 + 普攻蓄 * 0.52 + 普攻突 * 0.65;
        this.喉囊.scale.set(吸鼓, 吸鼓 * 1.16, 吸鼓);
      } else if (是特攻) {
        const 特气 = 1.0 + 特蓄 * 0.45 + 跳空度 * 0.50 + 特落地压 * 0.36;
        this.喉囊.scale.set(特气, 特气 * (1.12 - 0.16 * 特蓄 - 0.18 * 特落地压), 特气);
      } else if (是倒车) {
        const 慌气 = 1.12 + Math.abs(Math.sin(t * 15)) * 0.24;
        this.喉囊.scale.set(慌气, 慌气 * 1.14, 慌气);
      } else if (this.当前动作 === '大加速' || this.当前动作 === '中加速') {
        const 爆气 = 1.25 + Math.sin(时间 * 30) * 0.10;
        this.喉囊.scale.set(爆气, 爆气 * 1.15, 爆气);
      } else if (是飞天) {
        const 气球 = 1.46 + Math.sin(t * 14) * 0.12;
        this.喉囊.scale.set(气球, 气球 * 1.18, 气球);
      } else if (是冲线) {
        const 欢气 = 1.32 + Math.sin(t * 10) * 0.12;
        this.喉囊.scale.set(欢气, 欢气 * 1.15, 欢气);
      } else if (this.当前动作 === '急停') {
        this.喉囊.scale.set(1.15, 0.65, 1.15);
      } else {
        const 呼吸 = 1.0 + Math.sin(时间 * 4.8) * 0.15;
        this.喉囊.scale.set(呼吸, 呼吸 * 1.10, 呼吸);
      }
    }

    if (this.眼球左 && this.眼球右) {
      if (重创.激活) {
        const 暴凸 = 1.0 + 重创.扁压 * 0.85;
        this.眼球左.scale.set(暴凸 * (重创.推向 > 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球右.scale.set(暴凸 * (重创.推向 < 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球左.position.y = (0.73 + 重创.包络 * 0.26 + Math.sin(t * 42) * 0.08) * k;
        this.眼球右.position.y = (0.73 + 重创.包络 * 0.18 - Math.sin(t * 42) * 0.08) * k;
      } else if (亡态) {
        const d = 亡态.终倒;
        const 蓄 = 亡态.蓄;
        this.眼球左.scale.set(1 + 0.18 * d + 0.12 * 蓄, 1 - 0.58 * d + 0.18 * 蓄, 1);
        this.眼球右.scale.set(1 - 0.25 * d + 0.12 * 蓄, 1 - 0.65 * d + 0.18 * 蓄, 1);
        this.眼球左.position.y = (0.73 + 0.04 * 蓄 - 0.10 * d) * k;
        this.眼球右.position.y = (0.73 + 0.04 * 蓄 - 0.14 * d) * k;
      } else if (是倒车) {
        const 惊突 = 1.10 + Math.sin(t * 16) * 0.06;
        this.眼球左.scale.set(惊突, 惊突 * 1.08, 惊突);
        this.眼球右.scale.set(惊突, 惊突 * 1.08, 惊突);
        const 眼颤 = Math.sin(t * 22) * 0.045 * k;
        this.眼球左.position.y = 0.74 * k + 眼颤;
        this.眼球右.position.y = 0.74 * k - 眼颤;
      } else {
        this.眼球左.scale.set(1, 1, 1);
        this.眼球右.scale.set(1, 1, 1);
        const 眼晃 = Math.sin(时间 * 18) * 0.035 * k;
        this.眼球左.position.y = 0.73 * k + 眼晃;
        this.眼球右.position.y = 0.73 * k - 眼晃;
      }
      const 眼震权 = 亡态 ? 1 - 亡态.倒 : 1;
      this.眼球左.rotation.z = Math.sin(时间 * 12) * 0.12 * 眼震权 + (重创.激活 ? 重创.震波 * 0.45 : 0);
      this.眼球右.rotation.z = -Math.sin(时间 * 12) * 0.12 * 眼震权 + (重创.激活 ? -重创.震波 * 0.45 : 0);
    }

    if (this.舌头) {
      const 吐舌 = 重创.激活 || 是复位 || 是普攻 || 是倒车 || (亡态 !== null && 亡态.终倒 > 0.05) || 是笑话 || 有效速 > 18 || this.当前动作 === '大加速' || this.当前动作 === '中加速' || this.当前动作 === '失控' || 是捣乱 || 是飞天 || 是冲线;
      this.舌头.visible = 吐舌;
      if (吐舌) {
        if (重创.激活) {
          this.舌头.rotation.x = 0.48 + 重创.震波 * 0.35;
          this.舌头.rotation.y = 重创.推向 * 0.85 * 重创.包络;
          this.舌头.scale.set(1.3, 1.3, 1.45 + 重创.包络 * 0.9);
        } else if (亡态) {
          const d = 亡态.终倒;
          this.舌头.rotation.x = 0.35 * d;
          this.舌头.rotation.y = 0.58 * d;
          this.舌头.scale.set(1 + 0.15 * d, 1 - 0.20 * d, 0.35 + 1.10 * d);
        } else if (是普攻) {
          this.舌头.rotation.x = -0.05;
          this.舌头.rotation.y = 0;
          this.舌头.scale.set(1.32, 1.32, 0.8 + 普攻突 * 2.15);
        } else if (是捣乱) {
          this.舌头.rotation.x = 0.06;
          this.舌头.rotation.y = 攻向 * (0.48 + 击浪 * 0.58);
          this.舌头.scale.set(1.25, 1.25, 1.2 + 击浪 * 1.25);
        } else if (是倒车) {
          this.舌头.rotation.x = 0.14 + Math.sin(t * 20) * 0.18;
          this.舌头.rotation.y = 0.42 + Math.cos(t * 14) * 0.28;
          this.舌头.scale.set(1.05, 1.0, 0.82 + Math.abs(Math.sin(t * 18)) * 0.36);
        } else if (是飞天) {
          this.舌头.rotation.x = -0.22 + Math.sin(t * 24) * 0.42;
          this.舌头.rotation.y = Math.cos(t * 18) * 0.55;
          this.舌头.scale.set(1.0, 1.0, 1.15 + Math.sin(t * 22) * 0.3);
        } else {
          this.舌头.rotation.x = 0.2 + Math.sin(时间 * 36) * 0.35;
          this.舌头.rotation.y = Math.cos(时间 * 26) * 0.28;
          this.舌头.scale.set(1.0, 1.0, 1.0 + Math.sin(时间 * 30) * 0.4);
        }
      }
    }

    const 静止动作 = this.当前动作 === '待机' || 是死亡 || 是吟唱 || 是等候动作 || this.当前动作 === '眩晕';
    const 正在运动 = this.当前动作 !== '待机' && (有效速 > 0.5 || !静止动作) && !是飞天 && !是捣乱 && !是普攻 && !是特攻 && !是冲线 && !是复位 && !是死亡 && !是吟唱;
    const 侧偏 = 惯性态.有效侧偏 * 0.85;
    let 摆幅 = 正在运动 ? Math.max(0.45, Math.min(1.05, 0.52 + 有效速 / 48)) : 0.08;

    const 安全增量 = Math.max(0.001, Math.min(0.08, 增量));
    const 是大喷 = this.当前动作 === '大加速';
    const 是连喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 是喷火加速 = 是小喷 || 是连喷 || 是大喷;
    const 目标直立 = 是喷火加速 || 是冲线 || 是吟唱 ? 1.0 : 0.0;
    const 过渡速度 = 目标直立 > this.直立进度 ? 7.2 : 5.8;
    this.直立进度 += (目标直立 - this.直立进度) * (1 - Math.exp(-过渡速度 * 安全增量));
    if (Math.abs(目标直立 - this.直立进度) < 0.002) this.直立进度 = 目标直立;
    const u = Math.max(0, Math.min(1, this.直立进度));
    const uS = u * u * (3 - 2 * u);

    const 步频倍率 = Math.max(0.4, (this.参数.基础步频 || 12) / 12);
    const 跳跃频率 = 正在运动
      ? Math.min(40.0, (14.5 + 有效速 * 0.72) * 步频倍率)
      : 3.2;
    this.爬行相位 += 安全增量 * 跳跃频率;

    const 倒退频率 = Math.min(34.0, (14.0 + Math.abs(有效速) * 0.55) * 步频倍率);
    this.倒退相位 += 安全增量 * 倒退频率;

    const 档位加频 = 是大喷 ? 9.5 : 是连喷 ? 5.5 : 是小喷 ? 2.5 : 0;
    const 奔跑频率 = Math.min(38.0, (15.5 + 有效速 * 0.32 + 档位加频) * 步频倍率);
    this.奔跑相位 += 安全增量 * 奔跑频率;

    switch (this.当前动作) {
      case '待机':
        if (!正在运动) {
          this.躯干.position.y = Math.sin(时间 * 3.0) * 0.025;
          this.躯干.rotation.y = Math.sin(时间 * 1.15) * 0.14;
          this.躯干.rotation.z = Math.cos(时间 * 0.85) * 0.03;
          摆幅 = 0;
        }
        break;
      case '嘲讽': {
        this.躯干.position.y = 0.03 + Math.sin(t * 6.2) * 0.04;
        this.躯干.rotation.x = -0.10;
        this.躯干.rotation.y = Math.sin(t * 3.1) * 0.24;
        if (this.喉囊) {
          const 鼓 = 1.15 + Math.sin(t * 6.2) * 0.30;
          this.喉囊.scale.set(鼓, 鼓 * 1.15, 鼓);
        }
        if (this.眼球左 && this.眼球右) {
          this.眼球左.position.y = (0.73 + Math.sin(t * 12) * 0.07) * k;
          this.眼球右.position.y = (0.73 - Math.sin(t * 12) * 0.07) * k;
        }
        摆幅 = 0.22;
        break;
      }
      case '笑话': {
        this.躯干.position.y = 0.04 + Math.abs(Math.sin(t * 9.5)) * 0.08;
        this.躯干.rotation.z = Math.sin(t * 9.5) * 0.14;
        if (this.舌头) {
          this.舌头.visible = true;
          this.舌头.scale.set(1.15, 1.0, 0.7 + Math.abs(Math.sin(t * 12)) * 0.8);
          this.舌头.rotation.y = Math.cos(t * 10) * 0.42;
        }
        摆幅 = 0.38;
        break;
      }
      case '跳舞': {
        const 跳 = Math.abs(Math.sin(t * 7.2));
        this.躯干.position.y = 跳 * 0.22 * k;
        this.躯干.rotation.y = Math.sin(t * 3.6) * 0.48;
        this.躯干.rotation.z = Math.sin(t * 7.2) * 0.18;
        this.躯干.rotation.x = -0.08 - 跳 * 0.12;
        摆幅 = 0.30;
        break;
      }
      case '左拐':
      case '右拐':
        if (是转弯) 摆幅 = 0.88;
        break;
      case '倒车':
        摆幅 = 0.92;
        break;
      case '急停':
        this.躯干.rotation.x = -Math.exp(-t * 5) * Math.sin(t * 14) * 0.40;
        this.躯干肉体组.scale.z = 0.84;
        this.躯干肉体组.scale.y = 0.78;
        this.躯干.position.y = 0.02;
        摆幅 = 0.05;
        break;
      case '眩晕':
        this.躯干.rotation.z = Math.sin(t * 7) * 0.52;
        this.躯干.rotation.x = Math.cos(t * 5) * 0.32;
        摆幅 = 0.22;
        break;
      case '小加速':
        if (this.喉囊) this.喉囊.scale.set(1.18, 1.24, 1.18);
        this.躯干肉体组.scale.z = 1.10;
        摆幅 = 1.05;
        break;
      case '中加速':
        if (this.喉囊) this.喉囊.scale.set(1.25, 1.32, 1.25);
        this.躯干肉体组.scale.z = 1.18;
        this.躯干肉体组.scale.y = 0.95;
        摆幅 = 1.15;
        break;
      case '大加速':
        if (this.喉囊) this.喉囊.scale.set(1.34, 1.40, 1.34);
        this.躯干肉体组.scale.z = 1.24;
        this.躯干肉体组.scale.y = 0.92;
        摆幅 = 1.25;
        break;
      case '失控': {
        const 震 = Math.exp(-t * 5);
        this.躯干肉体组.scale.y = 0.65 + (1 - 震) * 0.35;
        this.躯干肉体组.scale.x = 1.28 - (1 - 震) * 0.28;
        this.躯干.rotation.z = Math.sin(t * 32) * 震 * 0.62;
        this.躯干.position.y = 0.16 + Math.abs(Math.sin(t * 22)) * 0.34;
        break;
      }
      case '庆祝': {
        const 欢跳 = Math.abs(Math.sin(t * 6.2));
        this.躯干.rotation.x = 0.08 * uS - 0.36 * (1 - uS) - 欢跳 * 0.08;
        this.躯干.rotation.y = Math.sin(t * 5.2) * 0.36;
        this.躯干.rotation.z = Math.sin(t * 9.5) * 0.14;
        this.躯干.position.y = (0.12 + 欢跳 * 0.72) * k;
        摆幅 = 0;
        break;
      }
      case '滞空': {
        this.躯干.position.y = (环境?.飞行高度 || 1.05) * k + Math.sin(t * 4.5) * 0.16 * k;
        this.躯干.rotation.x = -0.18 + Math.sin(t * 5.2) * 0.10;
        this.躯干.rotation.z = Math.cos(t * 4.2) * 0.14;
        this.躯干肉体组.scale.set(1.06, 1.12, 1.04);
        摆幅 = 0;
        break;
      }
      case '左攻击':
      case '右攻击': {
        this.躯干.position.y = 0.08 * k + (0.14 * 踹相.抬腿度 + 0.22 * 击浪) * k;
        this.躯干.position.x = (-攻向 * 0.14 * 踹相.扭胯度 + 攻向 * 0.26 * 击浪) * k;
        this.躯干.rotation.z = 攻向 * (0.16 * 踹相.扭胯度 + 0.34 * 击浪);
        this.躯干.rotation.y = 攻向 * (-0.18 * 踹相.扭胯度 + 0.46 * 击浪);
        this.躯干.rotation.x = -0.10 * 击浪;
        摆幅 = 0;
        break;
      }
      case '普通攻击': {
        this.躯干.position.z = (-0.24 * 普攻蓄 + 0.72 * 普攻突) * k;
        this.躯干.position.y = (0.04 + 0.22 * 普攻突) * k;
        this.躯干.rotation.x = -0.20 * 普攻蓄 + 0.26 * 普攻突;
        this.躯干肉体组.scale.set(1 + 0.14 * 普攻蓄 - 0.10 * 普攻突, 1 - 0.12 * 普攻蓄 + 0.10 * 普攻突, 1 - 0.14 * 普攻蓄 + 0.32 * 普攻突);
        摆幅 = 0;
        break;
      }
      case '死亡': {
        const 蓄 = 亡态!.蓄;
        const d = 亡态!.终倒;
        const 弹 = 亡态!.弹;
        this.躯干.position.y = (0.09 * 蓄 + 0.02 * d + 0.06 * 弹) * k;
        this.躯干.rotation.z = -0.10 * 蓄 + 0.28 * d;
        this.躯干.rotation.x = -0.14 * 蓄 + 0.12 * d;
        this.躯干肉体组.scale.set(
          1 - 0.08 * 蓄 + 0.32 * d + 0.08 * 弹,
          1 + 0.12 * 蓄 - 0.44 * d - 0.08 * 弹,
          1 - 0.06 * 蓄 + 0.18 * d
        );
        摆幅 = 0;
        break;
      }
      case '吟唱': {
        const 晃 = Math.sin(t * 2.6);
        this.躯干.position.y = (0.10 + Math.sin(t * 3.8) * 0.06) * k;
        this.躯干.rotation.x = -0.12;
        this.躯干.rotation.z = 晃 * 0.10;
        this.躯干.rotation.y = Math.sin(t * 1.9) * 0.16;
        摆幅 = 0;
        break;
      }
      case '复活': {
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          if (!环境) {
            this.躯干.position.x = -1.75 * k * (1 - e);
            this.躯干.position.y = Math.sin(p * Math.PI) * 1.75 * k;
          }
          this.躯干.rotation.x = 0.28 + Math.sin(p * Math.PI) * 0.24;
          this.躯干.rotation.z = Math.sin(p * Math.PI * 2) * 0.24;
          this.躯干.rotation.y = (1 - e) * 0.42;
          this.躯干肉体组.scale.set(0.88, 1.18, 0.94);
        } else if (位 < 0.84) {
          const s = Math.sin(((位 - 0.68) / 0.16) * Math.PI);
          this.躯干.position.y = -0.05 * k * s;
          this.躯干肉体组.scale.set(1 + s * 0.52, Math.max(0.48, 1 - s * 0.48), 1 + s * 0.42);
          if (this.喉囊) this.喉囊.scale.set(1 + s * 0.65, 1 + s * 0.35, 1 + s * 0.65);
        } else {
          const b = Math.sin(((位 - 0.84) / 0.16) * Math.PI);
          this.躯干.position.y = b * 0.44 * k;
          this.躯干.rotation.x = -b * 0.26;
          this.躯干肉体组.scale.set(1 - b * 0.14, 1 + b * 0.22, 1 - b * 0.10);
          if (this.喉囊) this.喉囊.scale.set(1 + b * 0.55, 1 + b * 0.65, 1 + b * 0.55);
        }
        摆幅 = 0;
        break;
      }
      case '特殊攻击': {
        const 空中仰俯 = 特空原 > 0 ? -0.46 * Math.sin(特空原 * Math.PI) * Math.sin(特空原 * Math.PI * 2) : 0;
        this.躯干.position.y = (跳空度 * 2.45 - 特蓄 * 0.05 - 特落地压 * 0.04) * k;
        this.躯干.rotation.x = 0.05 * 特蓄 + 空中仰俯 + 0.04 * 特落地压;
        this.躯干肉体组.scale.set(
          1 + 0.16 * 特蓄 - 0.08 * 跳空度 + 0.24 * 特落地压,
          Math.max(0.70, 1 - 0.22 * 特蓄 + 0.08 * 跳空度 - 0.26 * 特落地压),
          1 - 0.08 * 特蓄 + 0.14 * 跳空度 + 0.18 * 特落地压
        );
        摆幅 = 0;
        break;
      }
    }

    const 跳动强度 = 正在运动 ? 摆幅 : 0;
    const 跳正弦 = Math.sin(this.爬行相位);
    const 跳余弦 = Math.cos(this.爬行相位);
    // 起跳干脆、滞空圆润、落地前蓄力下蹲（0..1 腾空度）
    const 腾空跃度 = 跳正弦 > 0 ? Math.pow(跳正弦, 0.78) : 0;
    const 蹲蓄度 = 跳正弦 < 0 ? Math.pow(-跳正弦, 0.85) : 0;
    const 前爪正弦 = Math.sin(this.爬行相位 + 0.55);
    const 前爪余弦 = Math.cos(this.爬行相位 + 0.55);
    const 前爪腾空 = 前爪正弦 > 0 ? Math.pow(前爪正弦, 0.78) : 0;
    const 前爪伸展 = Math.max(0, Math.sin(this.爬行相位 + 0.15));

    if (是倒车 && !是飞天 && !是特攻 && !是捣乱 && !是普攻 && !是死亡 && !是冲线 && !是吟唱) {
      // 倒车重设计：伏低身体翘臀、左右回头张望防撞、四肢对角乱划急退的颠簸感
      this.躯干.position.y += (0.07 + Math.abs(Math.sin(this.倒退相位)) * 0.16) * k * (1 - uS);
      this.躯干.rotation.x += 0.12 * (1 - uS);
      this.躯干.rotation.y += Math.sin(t * 4.6) * 0.44 * (1 - uS);
      this.躯干.rotation.z += Math.sin(this.倒退相位) * 0.14 * (1 - uS);
    } else if (this.当前动作 !== '急停' && 正在运动) {
      const 跳跃起伏 = (腾空跃度 * 0.92 - 蹲蓄度 * 0.08) * k * 跳动强度 * (1 - uS);
      // 保留老版魔性双足大颠步弹跳感，蹬离轻腾、踩实压弹
      const 双足弹跃 = Math.abs(Math.sin(this.奔跑相位)) * 0.36 * k * uS;
      this.躯干.position.y += 跳跃起伏 + 双足弹跃;
      // 负X为抬头：爆发蹬跳仰首扑出(-X)，落地前微微压头缓冲(+X)
      const 跳俯仰 = (-0.32 * 腾空跃度 + 0.11 * Math.max(0, -跳余弦) * 腾空跃度 + 0.06 * 蹲蓄度) * 跳动强度 * (1 - uS);
      this.躯干.rotation.x += 跳俯仰;
      this.躯干.rotation.z += Math.sin(this.爬行相位 * 0.5) * 0.075 * 跳动强度 * (1 - uS);
    }

    // 保留老版标志性直立朝天姿势（脑袋正对着天），狂奔时夸张左右甩身扭胯
    const 直立仰角 = -Math.PI * 0.47 + Math.sin(this.奔跑相位 * 2) * 0.06 * uS;
    this.躯干.position.y += 2.98 * k * uS;
    this.躯干.position.z += 0.24 * k * uS;
    this.躯干.rotation.x += 直立仰角 * uS;
    this.躯干.rotation.z += Math.sin(this.奔跑相位) * 0.18 * uS;
    this.躯干.rotation.y += Math.sin(this.奔跑相位) * 0.17 * uS;

    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;
    const 仰角护栏 = 1 - 0.80 * uS;
    const 惯性侧倾 = Math.max(-0.34, Math.min(0.34, 离心 * 0.22 - 侧偏 * 0.16 + 震 * 0.09)) * (1 - 0.45 * uS);
    this.躯干.rotation.z += 惯性侧倾;
    this.躯干.rotation.y += Math.max(-0.38, Math.min(0.38, 侧偏 * 0.30 - 离心 * 0.10)) * (1 - 0.45 * uS);
    this.躯干.rotation.x += Math.max(-0.22, Math.min(0.22, -纵拉 * 0.14 + Math.abs(离心) * 0.06)) * 仰角护栏;
    this.躯干.position.x += Math.max(-0.36 * k, Math.min(0.36 * k, 离心 * 0.16 + 震 * 0.06));
    this.躯干.position.y += Math.max(0, 垂压 * 0.14) * (1 - 0.55 * uS);

    const 跳压高 = 跳动强度 > 0 ? (1 - uS) * (腾空跃度 * 0.06 - (1 - 腾空跃度) * 0.06) : 0;
    const 肉压宽 = Math.max(0.76, Math.min(1.42, 1.0 + Math.abs(离心) * 0.18 - 垂压 * 0.22 - 纵拉 * 0.14 - 跳压高 * 0.5));
    const 肉压高 = Math.max(0.68, Math.min(1.32, 1.0 - Math.abs(离心) * 0.14 + 垂压 * 0.26 - Math.max(0, 纵拉) * 0.10 + 跳压高));
    const 肉拉长 = Math.max(0.74, Math.min(1.44, 1.0 + 纵拉 * 0.20 + 跳压高 * 0.6));
    this.躯干肉体组.scale.set(
      this.躯干肉体组.scale.x * 肉压宽,
      this.躯干肉体组.scale.y * 肉压高,
      this.躯干肉体组.scale.z * 肉拉长
    );
    this.躯干肉体组.position.set(
      Math.max(-0.18 * k, Math.min(0.18 * k, (离心 + 震 * 0.55) * 0.07)),
      Math.max(0, 垂压 * 0.04),
      纵拉 * 0.05
    );
    const 肉体侧滚 = Math.max(-0.16, Math.min(0.16, -(离心 * 0.14 + 震 * 0.08))) * (1 - 0.5 * uS);
    this.躯干肉体组.rotation.set(0, 0, 肉体侧滚);

    if (重创.激活) {
      this.躯干肉体组.scale.x *= 1 + 重创.扁压 * 0.58;
      this.躯干肉体组.scale.y *= Math.max(0.46, 1 - 重创.扁压 * 0.46);
      this.躯干肉体组.scale.z *= 1 + 重创.扁压 * 0.42;
      this.躯干.rotation.z += -重创.推向 * 0.58 * 重创.包络 + 重创.震波 * 0.24;
      this.躯干.rotation.y += 重创.推向 * 0.46 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.28 * k * 重创.包络;
      this.躯干.position.y += 重创.包络 * 0.24 * k;
    }

    const 是特攻腾空 = 是特攻 && 跳空度 > 0.02;
    const 是否腾空 = !!环境?.是否腾空 || (是复位 && 复相 < 0.68) || 是特攻腾空;
    const 总侧倾角 = this.躯干.rotation.z + this.躯干肉体组.rotation.z;
    const 侧倾弧度 = Math.abs(总侧倾角);
    if (uS < 0.85 && !是飞天 && !是否腾空) {
      const 倾斜低侧X = 总侧倾角 >= 0 ? -0.92 * k : 0.92 * k;
      const 中心地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 低侧地高 = 获取局部地面高度(this.躯干.position.x + 倾斜低侧X, this.躯干.position.z, 环境);
      const 鼻尖地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z + 1.25 * k, 环境);
      const 尾端地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z - 1.25 * k, 环境);
      const 躯干地面顶 = Math.max(中心地高, 低侧地高, 鼻尖地高, 尾端地高);
      const 侧倾下沉 = 1.02 * k * 肉压宽 * Math.sin(侧倾弧度);
      const 俯仰下沉 = 1.32 * k * Math.sin(Math.min(0.45, Math.abs(this.躯干.rotation.x)));
      const 躯干安全底高 = 躯干地面顶 + (0.16 * k + 侧倾下沉 + 俯仰下沉) * (1 - uS * 0.7);
      if (this.躯干.position.y < 躯干安全底高) {
        this.躯干.position.y = 躯干安全底高;
      }
    }

    for (const 喷口 of this.尾气挂点组) {
      喷口.rotation.x = 1.35 * uS;
    }

    if (this.眼球左 && this.眼球右) {
      this.眼球左.position.x = -0.43 * k + 离心 * 0.06 * k + 震 * 0.035 * k - (重创.激活 ? 重创.扁压 * 0.18 * k : 0);
      this.眼球右.position.x = 0.43 * k + 离心 * 0.06 * k + 震 * 0.035 * k + (重创.激活 ? 重创.扁压 * 0.18 * k : 0);
    }
    if (this.喉囊) {
      this.喉囊.position.x = 离心 * 0.07 * k + (重创.激活 ? 重创.推向 * 重创.震波 * 0.12 * k : 0);
    }

    const 纵向加速度 = 环境?.纵向加速度 || 0;
    const 横向过载 = 环境?.横向过载 || 0;

    this.躯干.updateMatrix();
    this.躯干肉体组.updateMatrix();

    this.节肢群.forEach((腿, i) => {
      const 奔跑腿相 = this.奔跑相位 + (腿.是左 ? 0 : Math.PI);
      const 奔跑正弦 = Math.sin(奔跑腿相);
      const 奔跑余弦 = Math.cos(奔跑腿相);
      const 奔跑抬起 = 奔跑正弦 > 0 ? Math.pow(奔跑正弦, 0.65) : 0;
      const 奔跑蹬地 = 奔跑正弦 <= 0 ? (-奔跑正弦) : 0;
      const 前迈高踢 = Math.max(0, -奔跑余弦);

      const 腿侧向 = 腿.是左 ? 1 : -1;
      const 是倾斜低侧 = (总侧倾角 > 0.03 && 腿.是左) || (总侧倾角 < -0.03 && !腿.是左);
      const 抗压上抬Z = 是倾斜低侧
        ? (腿.是左 ? -1 : 1) * Math.min(0.32, 侧倾弧度 * 0.72) * (1 - uS)
        : 0;
      const 跳跃摆角 = 腿.是后腿
        ? (0.18 * 腾空跃度 - 0.34 * 跳余弦) * Math.min(0.45, 跳动强度 * 0.42)
        : (-0.32 * 前爪余弦) * Math.min(0.42, 跳动强度 * 0.38);
      const 根Y = 腿.基准偏角 + 腿侧向 * 跳跃摆角 - 侧偏 * 0.16;

      腿.根.position.set(腿.基准X * k, (腿.是后腿 ? 0.44 : 0.42) * k, 腿.基准Z * k);

      const 倒退腿相 = this.倒退相位 + (腿.是左 !== 腿.是后腿 ? 0 : Math.PI);
      const 倒退正弦 = Math.sin(倒退腿相);
      const 倒退余弦 = Math.cos(倒退腿相);
      const 倒退抬起 = 倒退正弦 > 0 ? Math.pow(倒退正弦, 0.72) : 0;

      const 腿攻侧 = 腿.基准X * 攻向 > 0;
      if (是飞天) {
        const 划动 = Math.sin(t * 17 + i * 1.65);
        _临时欧拉.set(划动 * 0.35, 根Y, (腿.是左 ? -0.35 : 0.35) + Math.cos(t * 14 + i) * 0.25, 'XYZ');
        腿.根.quaternion.setFromEuler(_临时欧拉);
        腿.大腿骨节.quaternion.identity();
        腿.大腿.rotation.set(划动 * 0.42, 0, (腿.是左 ? -0.25 : 0.25) + Math.cos(t * 15 + i) * 0.32);
      } else if (是特攻) {
        腿.大腿骨节.quaternion.identity();
        if (腿.是后腿) {
          _临时欧拉.set(0, 腿.基准偏角 + (腿.是左 ? -2.02 : 2.02) * 蹬直度, 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿.rotation.set(0, 0, (腿.是左 ? 0.52 : -0.52) * 蹬直度);
        } else {
          const 前臂伸展 = Math.min(1, 跳空度 * 1.35);
          _临时欧拉.set(
            -0.26 * 前臂伸展,
            腿.基准偏角 * (1 - 0.62 * 前臂伸展),
            (腿.是左 ? -0.18 : 0.18) * 前臂伸展,
            'XYZ'
          );
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿.rotation.set(-0.18 * 前臂伸展, 0, (腿.是左 ? 0.16 : -0.16) * 前臂伸展);
        }
      } else if (是捣乱) {
        if (腿攻侧) {
          const 前折 = 踹相.抬腿度 * (1 - 踹相.扭胯度 * 0.25);
          const 攻基角 = 腿.是后腿 ? (腿.是左 ? 0.32 : -0.32) : (腿.是左 ? -0.22 : 0.22);
          _临时欧拉.set(-0.62 * 前折, 攻基角 + 攻向 * (0.28 * 踹相.抬腿度 - 0.72 * 踹相.扭胯度 + 0.52 * 踹相.蹬腿度), 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(
            -0.55 * 踹相.抬腿度 + 0.42 * 踹相.蹬腿度,
            0,
            (腿.是左 ? 1 : -1) * (-0.52 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.18 * 踹相.扭胯度 + 0.58 * 踹相.蹬腿度)
          );
        } else {
          _临时欧拉.set(0, 根Y, 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(0, 0, 0);
        }
      } else if (是倒车 && uS < 0.2) {
        // 倒车：四肢对角交替大跨步往后划蹬（前推躯干倒退、后抬悬空回收）
        const 倒根Y = 腿.基准偏角 + 腿侧向 * (0.30 * 倒退余弦) - 侧偏 * 0.14;
        _临时欧拉.set(0, 倒根Y, 抗压上抬Z, 'XYZ');
        腿.根.quaternion.setFromEuler(_临时欧拉);
        腿.大腿骨节.quaternion.identity();
        const 抬膝Z = (腿.是左 ? 1 : -1) * (-0.16 + 0.34 * 倒退抬起);
        腿.大腿.rotation.set(倒退余弦 * 0.18, 0, 抬膝Z);
      } else if (腿.是后腿) {
        _临时欧拉.set(0, 根Y, 抗压上抬Z, 'XYZ');
        const 爬行根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 摆Leg = 是冲线 || 是吟唱;
        const 庆跳 = 是冲线 ? Math.abs(Math.sin(t * 6.2)) : 0;
        const 吟摆 = 是吟唱 ? Math.sin(t * 2.8 + (腿.是左 ? 0 : Math.PI)) * 0.10 : 0;
        // 直立狂奔：大腿外张撒开、高抬膝大步迈腿(膝盖向外上方狠顶，与脚掌完全同相)
        const 摆腿角X = 是吟唱
          ? -0.18 + 吟摆
          : 是冲线
            ? -0.32 - 庆跳 * 0.36
            : -0.52 + 0.46 * 奔跑余弦 - 0.50 * 奔跑抬起;
        const 膝外展Y = (腿.是左 ? -0.28 : 0.28) + 侧偏 * 0.18;
        _临时欧拉.set(摆腿角X, 膝外展Y, -侧偏 * 0.14, 'YXZ');
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立根四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行根四元).slerp(直立根四元, uS * 0.25);
        _临时四元数.copy(爬行根四元).slerp(直立根四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        // 腿丫子撒开：减缓垂直夹角，让膝盖和大腿向左右明显外展
        const 直立外张Z = (腿.是左 ? 1 : -1) * (摆Leg ? 0.96 - 庆跳 * 0.16 : 0.96 - 0.22 * 奔跑抬起);
        const 跳跃大腿Z = (腿.是左 ? -0.26 : 0.26) + (腿.是左 ? 0.42 : -0.42) * 腾空跃度 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (跳余弦 * 跳动强度 * 0.22),
          0,
          (1 - uS) * 跳跃大腿Z + uS * 直立外张Z
        );
      } else {
        _临时欧拉.set(0, 根Y, 抗压上抬Z, 'XYZ');
        const 爬行前根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 摆臂 = 是吟唱
          ? Math.sin(t * 2.8 + (腿.是左 ? 0 : Math.PI * 0.5)) * 0.45 + 0.65
          : 是冲线
            ? Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35)) * 1.05
            : Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
        // 保留魔性夸张前爪抬空狂挥（大风车乱抡），张牙舞爪感拉满
        _临时欧拉.set(
          是吟唱 ? -0.82 - Math.sin(t * 3.5) * 0.16 : 是冲线 ? -0.58 - Math.abs(摆臂) * 0.28 : -0.28 - 摆臂 * 0.72,
          侧偏 * 0.18,
          (腿.是左 ? -0.42 : 0.42) + 摆臂 * (腿.是左 ? -0.38 : 0.38),
          'YXZ'
        );
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立臂四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行前根四元).slerp(直立臂四元, uS * 0.25);
        _临时四元数.copy(爬行前根四元).slerp(直立臂四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        const 跳跃前臂Z = (腿.是左 ? -0.14 : 0.14) + (腿.是左 ? 0.34 : -0.34) * 前爪腾空 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (前爪余弦 * 跳动强度 * 0.22),
          0,
          (1 - uS) * 跳跃前臂Z + uS * (腿.是左 ? (是冲线 || 是吟唱 ? 0.26 : 0.44) : (是冲线 || 是吟唱 ? -0.26 : -0.44))
        );
      }

      腿.根.updateMatrix();
      腿.大腿骨节.updateMatrix();
      腿.大腿.updateMatrix();

      _融合P0.set(腿.锚点X * k, 0.41 * k, 腿.基准Z * k).applyMatrix4(this.躯干肉体组.matrix);
      _临时矩阵B.multiplyMatrices(腿.根.matrix, 腿.大腿骨节.matrix);
      _融合H.set(0, 0, 0).applyMatrix4(_临时矩阵B);
      _临时矩阵C.multiplyMatrices(_临时矩阵B, 腿.大腿.matrix);
      _融合K.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵C);
      更新融合肉套网格(腿.融合肉套, _融合P0, _融合H, _融合K, k, 腿.是后腿);

      _临时矩阵A.multiplyMatrices(this.躯干.matrix, _临时矩阵C);
      _临时向量2.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵A);
      const kx = _临时向量2.x;
      const ky = _临时向量2.y;
      const kz = _临时向量2.z;

      const 是前肢 = !腿.是后腿;
      const 纵向受力比 = 1.0 + (是前肢 ? -1 : 1) * Math.max(-0.5, Math.min(0.5, 纵向加速度 / 20));
      const 横向过载比 = 1.0 + (腿.是左 ? -1 : 1) * Math.max(-0.6, Math.min(0.6, 横向过载 / 15));
      const 肢体总荷载 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0.1, 纵向受力比 * 横向过载比);
      const 关节缓冲抬升 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0, Math.min(0.05 * k, (1.0 - 肢体总荷载) * 0.04 * k));

      const 实际趾长 = (腿.是后腿 ? 0.74 : 0.42) * k;
      const 有效脚朝向 = 是捣乱 && 腿攻侧
        ? 攻向 * (-0.42 * 踹相.扭胯度 + 0.72 * 踹相.蹬腿度)
        : 是特攻
          ? (腿.是后腿
              ? (腿.是左 ? 0.34 - 0.60 * 蹬直度 : -0.34 + 0.60 * 蹬直度)
              : (腿.是左 ? -0.18 * (1 - 0.5 * 跳空度) : 0.18 * (1 - 0.5 * 跳空度)))
          : 是倒车 && uS < 0.2
            ? (腿.是左 ? -0.48 : 0.48) - 腿侧向 * 0.22 * 倒退抬起
            : 腿.是后腿
              ? ((1 - uS) * (腿.是左 ? -0.46 : 0.46) + uS * ((腿.是左 ? -0.48 : 0.48) + (腿.是左 ? -0.34 : 0.34) * 奔跑抬起 + 侧偏 * 0.25))
              : ((1 - uS) * (腿.是左 ? -0.24 : 0.24) + uS * (腿.是左 ? -0.52 : 0.52));

      const 跳跃蹼弯 = 腿.是后腿
        ? (腾空跃度 * 0.34 * Math.min(1.0, 跳动强度) - (1 - 腾空跃度) * 0.14 * Math.min(1.0, 跳动强度))
        : (前爪腾空 * 0.26 * Math.min(1.0, 跳动强度));
      const 直立蹼弯 = 奔跑正弦 > 0 ? (0.38 * 奔跑抬起) : (-0.18 * 奔跑蹬地);
      const 摆臂值 = Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
      const 直立手弯 = 0.12 - 摆臂值 * 0.32;
      const 蹼弯曲 = 是飞天
        ? Math.sin(t * 18 + i) * 0.48
        : 是特攻
          ? (腿.是后腿 ? 2.72 * 蹬直度 : 0.32 * Math.min(1, 跳空度 * 1.35))
          : 是捣乱 && 腿攻侧
            ? 0.26 * 踹相.屈膝度 - 0.35 * 踹相.蹬腿度
            : 是倒车 && uS < 0.2
              ? (倒退抬起 * 0.42 - (1 - 倒退抬起) * 0.12)
              : 腿.是后腿
                ? ((1 - uS) * 跳跃蹼弯 + uS * 直立蹼弯)
                : ((1 - uS) * 跳跃蹼弯 + uS * 直立手弯);

      if (this.漂移触点组[i]) {
        this.漂移触点组[i].贴地 = !是飞天 && !是死亡 && !(是复位 && 复相 < 0.68) && !(是捣乱 && 腿攻侧) && (是倒车 && uS < 0.2
          ? (!是否腾空 && 倒退抬起 <= 0.18)
          : 腿.是后腿
            ? (!是否腾空 && !是冲线 && !是吟唱 && (uS > 0.35 ? (奔跑正弦 <= -0.20) : (腾空跃度 <= 0.18)))
            : (!是否腾空 && !是冲线 && !是吟唱 && uS < 0.25 && 前爪腾空 <= 0.18));
      }

      const 脚掌张开侧倾 = 是捣乱 && 腿攻侧
        ? 攻向 * (0.92 * 踹相.扭胯度 + 0.36 * 踹相.蹬腿度)
        : 是倒车 && uS < 0.2
          ? (腿.是左 ? 0.32 : -0.32) * 倒退抬起
          : 腿.是后腿
            ? ((腿.是左 ? 0.56 : -0.56) * 奔跑抬起 * uS)
            : 0;
      const 最低点补偿 = 0.072 * k + Math.max(
        0,
        实际趾长 * Math.sin(Math.max(0, 蹼弯曲)),
        0.18 * k * Math.sin(Math.max(0, -蹼弯曲)),
        0.46 * k * Math.abs(Math.sin(脚掌张开侧倾))
      );

      let 目标脚踝X = kx;
      let 目标脚踝Y: number;
      let 目标脚踝Z = kz;
      let 脚底最高地面 = 0;
      if (是特攻) {
        if (腿.是后腿) {
          const 爬行脚X = kx + (腿.是左 ? 0.16 : -0.16) * k;
          const 爬行脚Z = kz - 0.74 * k;
          const 地面跟高 = 获取局部地面高度(爬行脚X, 爬行脚Z, 环境);
          const 地面中趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
          const 地面侧趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
          const 爬行地面高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
          const 爬行脚Y = 爬行地面高 + 最低点补偿;

          _特攻髋矩阵.multiplyMatrices(this.躯干.matrix, 腿.根.matrix);
          _特攻髋位.set(0, 0, 0).applyMatrix4(_特攻髋矩阵);
          let dx = kx - _特攻髋位.x;
          let dy = ky - _特攻髋位.y;
          let dz = kz - _特攻髋位.z;
          const dLen = Math.hypot(dx, dy, dz) || 1;
          dx /= dLen;
          dy /= dLen;
          dz /= dLen;
          const 蹬直长 = 1.56 * k;
          const 直蹬脚X = kx + dx * 蹬直长;
          const 直蹬脚Y = ky + dy * 蹬直长;
          const 直蹬脚Z = kz + dz * 蹬直长;

          目标脚踝X = (1 - 蹬直度) * 爬行脚X + 蹬直度 * 直蹬脚X;
          目标脚踝Z = (1 - 蹬直度) * 爬行脚Z + 蹬直度 * 直蹬脚Z;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          const 混合Y = (1 - 蹬直度) * 爬行脚Y + 蹬直度 * 直蹬脚Y;
          目标脚踝Y = 跳空度 > 0.14 ? 混合Y : Math.max(脚底最高地面 + 最低点补偿, 混合Y);
        } else {
          const 爬行手X = kx + (腿.是左 ? 0.14 : -0.14) * k;
          const 爬行脚Z = kz + 0.42 * k;
          const 地面跟高 = 获取局部地面高度(爬行手X, 爬行脚Z, 环境);
          const 地面中趾 = 获取局部地面高度(爬行手X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
          const 地面侧趾 = 获取局部地面高度(爬行手X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
          const 爬行地面高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
          const 爬行手Y = 爬行地面高 + 最低点补偿;

          const 前爪伸展 = Math.min(1, 跳空度 * 1.35);
          const 空中手X = kx + (腿.是左 ? -0.08 : 0.08) * k;
          const 空中手Z = kz + 0.56 * k;
          const 空中手Y = ky - 0.62 * k;

          目标脚踝X = (1 - 前爪伸展) * 爬行手X + 前爪伸展 * 空中手X;
          目标脚踝Z = (1 - 前爪伸展) * 爬行脚Z + 前爪伸展 * 空中手Z;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          const 混合手Y = (1 - 前爪伸展) * 爬行手Y + 前爪伸展 * 空中手Y;
          目标脚踝Y = 跳空度 > 0.14 ? 混合手Y : Math.max(脚底最高地面 + 最低点补偿, 混合手Y);
        }
      } else if (是飞天 || 是否腾空) {
        const 踢频 = 是复位 ? 18 : 17;
        目标脚踝X = kx + (腿.基准X > 0 ? 0.34 : -0.34) * k + Math.cos(t * 15 + i * 1.4) * 0.22 * k;
        目标脚踝Z = kz + Math.cos(t * 16 + i * 1.6) * 0.44 * k;
        目标脚踝Y = ky - (腿.是后腿 ? 0.48 : 0.36) * k + Math.sin(t * 踢频 + i * 1.5) * 0.28 * k;
      } else if (亡态) {
        const 蓄 = 亡态.蓄;
        const d = 亡态.终倒;
        const 站偏X = 腿.是后腿 ? (腿.是左 ? 0.16 : -0.16) * (1 - d) : (腿.是左 ? 0.14 : -0.14) * (1 - d);
        const 站偏Z = 腿.是后腿 ? -0.72 * (1 - d) : 0.42 * (1 - d);
        目标脚踝X = kx + (站偏X + (腿.是左 ? 0.55 : -0.55) * d) * k;
        目标脚踝Z = kz + (站偏Z + (腿.是后腿 ? -0.42 : 0.38) * d) * k;
        脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
        目标脚踝Y = 脚底最高地面 + 最低点补偿 + (腿.是后腿 ? 0.04 : 0.10) * 蓄 * k;
      } else if (是普攻) {
        目标脚踝X = kx + (腿.是后腿 ? (腿.是左 ? 0.14 : -0.14) : (腿.是左 ? 0.12 : -0.12)) * k;
        目标脚踝Z = kz + (腿.是后腿 ? -0.58 : 0.42 + 0.52 * 普攻突) * k;
        脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
        目标脚踝Y = 脚底最高地面 + 最低点补偿 + (腿.是后腿 ? 0 : 0.36 * 普攻突 * k);
      } else if (是捣乱) {
        if (腿攻侧) {
          const 踏步X = 攻向 * (-0.08 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.42 * 踹相.扭胯度 + 1.88 * 踹相.蹬腿度) * k;
          目标脚踝X = kx + 踏步X;
          目标脚踝Z = kz + (0.28 * 踹相.抬腿度 * (1 - 踹相.蹬腿度) + (腿.是后腿 ? 0.06 : 0.16)) * k;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = Math.max(
            脚底最高地面 + 最低点补偿,
            ky + (-0.36 * 踹相.屈膝度 * (1 - 踹相.扭胯度 * 0.85) + 0.14 * 踹相.扭胯度 + 0.42 * 踹相.蹬腿度) * k
          );
        } else {
          目标脚踝X = kx + (腿.是后腿 ? (腿.是左 ? 0.14 : -0.14) : (腿.是左 ? 0.12 : -0.12)) * k;
          目标脚踝Z = kz + (腿.是后腿 ? -0.68 : 0.40) * k;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = 脚底最高地面 + 最低点补偿;
        }
      } else if (是倒车 && uS < 0.2) {
        // 倒车脚步：脚丫子外撒，贴地时向前蹬推车身后退，抬起时向后摆动准备下一轮落脚
        const 侧外撤 = 腿.是后腿
          ? (腿.是左 ? -0.28 - 0.16 * 倒退抬起 : 0.28 + 0.16 * 倒退抬起) * k
          : (腿.是左 ? -0.20 - 0.14 * 倒退抬起 : 0.20 + 0.14 * 倒退抬起) * k;
        目标脚踝X = kx + 侧外撤;
        目标脚踝Z = 腿.是后腿
          ? kz - (0.48 - 0.44 * 倒退余弦) * k
          : kz + (0.20 + 0.30 * 倒退余弦) * k;
        const 地面跟高 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
        const 地面中趾 = 获取局部地面高度(目标脚踝X + Math.sin(有效脚朝向) * 实际趾长, 目标脚踝Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        脚底最高地面 = Math.max(地面跟高, 地面中趾);
        const 抬高量 = (腿.是后腿 ? 0.44 : 0.36) * 倒退抬起 * k;
        目标脚踝Y = 脚底最高地面 + 最低点补偿 + 抬高量;
      } else if (腿.是后腿) {
        const 庆跳 = 是冲线 ? Math.abs(Math.sin(t * 6.2)) : 0;
        // 爬行跳跑：蹬地向后大步舒展同时腿丫外撒，腾空外掠，落地前迅速收腿蓄势
        const 爬行脚X = kx + (腿.是左 ? -0.22 - 0.18 * 腾空跃度 : 0.22 + 0.18 * 腾空跃度) * k;
        const 后蹬伸展 = Math.max(0, 跳余弦) * 腾空跃度 * 0.58 + 蹲蓄度 * 0.14;
        const 爬行脚Z = kz - (0.68 + 后蹬伸展 * Math.min(1.0, 跳动强度)) * k;
        const 地面跟高 = 获取局部地面高度(爬行脚X, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 爬行地面高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 爬行地面高 + 最低点补偿;
        const 爬行脚Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 庆跳 * 0.65 * k : (腾空跃度 > 0 ? 腾空跃度 * 0.72 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );

        // 直立狂奔：脚丫子明显外撒八字步踩地，抬脚外踢大步前跨
        const 直立脚X = 是冲线 || 是吟唱
          ? kx * 0.92 + (腿.是左 ? 0.04 : -0.04) * k
          : kx + (腿.是左 ? -0.24 - 0.22 * 奔跑抬起 : 0.24 + 0.22 * 奔跑抬起) * k;
        const 直立脚Z = 是冲线 || 是吟唱 ? 0.08 * k : (kz - 0.18 * k - 0.64 * k * 奔跑余弦 - 0.28 * k * 奔跑抬起);
        const 直立地面高 = Math.max(
          获取局部地面高度(直立脚X, 直立脚Z, 环境),
          获取局部地面高度(直立脚X + Math.sin(有效脚朝向) * 实际趾长, 直立脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境)
        );
        const 悬空摆高 = 奔跑抬起 * 1.15 * k + 前迈高踢 * 0.20 * k;
        const 直立脚Y = 是吟唱
          ? 直立地面高 + 最低点补偿
          : 是冲线
            ? 直立地面高 + 最低点补偿 + 庆跳 * 0.70 * k
            : Math.min(ky - 0.12 * k, 直立地面高 + 最低点补偿 + 悬空摆高);

        目标脚踝X = (1 - uS) * 爬行脚X + uS * 直立脚X;
        目标脚踝Y = (1 - uS) * 爬行脚Y + uS * 直立脚Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * 直立脚Z;
        脚底最高地面 = (1 - uS) * 爬行地面高 + uS * 直立地面高;
      } else {
        // 爬行跳跑前爪：外撒扑地支撑
        const 爬行手X = kx + (腿.是左 ? -0.18 - 0.12 * 前爪腾空 : 0.18 + 0.12 * 前爪腾空) * k;
        const 爬行脚Z = kz + (0.40 + 0.46 * 前爪伸展 * Math.min(1.0, 跳动强度)) * k;
        const 地面跟高 = 获取局部地面高度(爬行手X, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(爬行手X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(爬行手X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 地面局部高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 地面局部高 + 最低点补偿;
        const 爬行脚踝Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 0.55 * k + Math.sin(t * 14 + i * 2) * 0.25 * k : (前爪腾空 > 0 ? 前爪腾空 * 0.78 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );
        const 冲线举爪摆 = 是吟唱 ? Math.sin(t * 3.5 + (腿.是左 ? 0 : Math.PI * 0.4)) : Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35));
        // 直立奔跑前爪：前爪抬空疯狂挥舞
        const 空中前爪Y = 是吟唱
          ? Math.max(爬行安全高, ky + (0.86 + Math.sin(t * 3.2) * 0.16) * k)
          : 是冲线
            ? Math.max(爬行安全高, ky + (0.68 + Math.abs(冲线举爪摆) * 0.32) * k)
            : Math.max(爬行安全高, ky + (0.28 + 摆臂值 * 0.54) * k);
        目标脚踝Y = (1 - uS) * 爬行脚踝Y + uS * 空中前爪Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * (kz + (是吟唱 ? 0.18 : 是冲线 ? 0.26 : 0.36 + 摆臂值 * 0.36) * k);
        目标脚踝X = (1 - uS) * 爬行手X + uS * (kx + (腿.是左 ? -0.62 : 0.62) * k * (是冲线 || 是吟唱 ? 0.78 + 冲线举爪摆 * 0.22 : 1));
        脚底最高地面 = 地面局部高;
      }

      if (!是否腾空 && !是飞天) {
        目标脚踝Y = Math.max(脚底最高地面 + 最低点补偿, 目标脚踝Y);
      }

      _临时四元数.setFromRotationMatrix(_临时矩阵A);
      _临时逆四元数.copy(_临时四元数).invert();

      _临时向量2.set(目标脚踝X - kx, 目标脚踝Y - ky, 目标脚踝Z - kz).applyQuaternion(_临时逆四元数);
      const 原始长 = _临时向量2.length();
      const 最小限长 = 腿.基准小腿长 * 0.65;
      const 最大限长 = 腿.基准小腿长 * 1.18;
      const 落差长 = (是特攻 || 是飞天)
        ? Math.max(0.14 * k, 原始长)
        : Math.max(最小限长, Math.min(最大限长, 原始长));
      if (!是特攻 && !是飞天 && 原始长 > 1e-4 && Math.abs(落差长 - 原始长) > 1e-4) {
        _临时向量2.multiplyScalar(落差长 / 原始长);
        if (!是否腾空) {
          const 世界踝 = _临时向量2.clone().applyQuaternion(_临时四元数);
          const 超入深 = (脚底最高地面 + 最低点补偿) - (ky + 世界踝.y);
          if (超入深 > 0.002) {
            _临时向量2.set(目标脚踝X - kx, Math.max(脚底最高地面 + 最低点补偿, ky + 世界踝.y + 超入深) - ky, 目标脚踝Z - kz).applyQuaternion(_临时逆四元数);
          }
        }
      }

      腿.蹼脚.position.copy(_临时向量2);
      腿.小腿.position.copy(_临时向量2).multiplyScalar(0.5);
      _临时向量3.copy(_临时向量2).normalize();
      腿.小腿.quaternion.setFromUnitVectors(_负Y轴, _临时向量3);
      腿.小腿.scale.set(1, Math.max(0.14 * k, _临时向量2.length()) / 腿.基准小腿长, 1);

      _临时欧拉.set(蹼弯曲, 有效脚朝向, 脚掌张开侧倾);
      _临时模型四元数.setFromEuler(_临时欧拉);
      腿.蹼脚.quaternion.copy(_临时逆四元数).multiply(_临时模型四元数);

      if (是捣乱 && 腿攻侧) {
        腿.蹼脚.scale.setScalar(1 + 0.62 * 击浪);
      } else if (腿.是后腿) {
        const 张蹼倍率 = 1.0 + 0.28 * 奔跑抬起 * uS + 0.18 * 蹬直度;
        腿.蹼脚.scale.set(张蹼倍率, 1.0, 1.0 + 0.16 * 奔跑抬起 * uS + 0.12 * 蹬直度);
      } else {
        腿.蹼脚.scale.set(1, 1, 1);
      }
    });

    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 渐隐 = 1.0 - g.存活时间 / g.寿命;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * 0.48;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 有效速 > 12 || 是喷火加速;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 0.045) {
        this.残影采样计时 = 0;
        const 腿索引 = uS > 0.35 ? (2 + (Math.floor(时间 * 20) % 2)) : (Math.floor(时间 * 20) % 4);
        const 选腿 = this.节肢群[腿索引];
        if (选腿 && 选腿.蹼脚) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          选腿.蹼脚.getWorldPosition(_临时向量);
          this.模型组.worldToLocal(_临时向量);
          _临时向量.y = Math.max(0.015, _临时向量.y);

          选腿.蹼脚.getWorldQuaternion(_临时四元数);
          this.模型组.getWorldQuaternion(_临时模型四元数);
          _临时模型四元数.invert();
          _临时四元数.premultiply(_临时模型四元数);

          可用.mesh.position.copy(_临时向量);
          可用.mesh.quaternion.copy(_临时四元数);
          可用.存活时间 = 0;
          可用.寿命 = 0.28 + (有效速 / 50) * 0.12;
          可用.mesh.visible = true;
        }
      }
    }
  }
}
