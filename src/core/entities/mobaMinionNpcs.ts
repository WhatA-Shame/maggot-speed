import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  平滑阶跃,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  创建放样截面几何,
  创建圆角方体几何,
  创建弯管几何,
  创建伪随机,
  设画布纹理,
  平滑阻尼,
  平滑体积缩放,
} from './jungleSculptHelpers.ts';

type 小兵阵营 = 'blue' | 'red';

interface 散架部件项 {
  对象: THREE.Object3D;
  初位: THREE.Vector3;
  初旋: THREE.Quaternion;
  初缩: THREE.Vector3;
  落点室位: THREE.Vector3;
  落点室旋: THREE.Quaternion;
  弹跳高: number;
  延迟: number;
  落时: number;
  弹长: number;
  缩至零?: boolean;
}

const _散架逆模型矩阵 = new THREE.Matrix4();
const _散架父相对矩阵 = new THREE.Matrix4();
const _散架逆父矩阵 = new THREE.Matrix4();
const _散架父位 = new THREE.Vector3();
const _散架父旋 = new THREE.Quaternion();
const _散架父缩 = new THREE.Vector3();
const _散架父旋逆 = new THREE.Quaternion();
const _散架起室位 = new THREE.Vector3();
const _散架起室旋 = new THREE.Quaternion();
const _散架落室位 = new THREE.Vector3();
const _散架当室位 = new THREE.Vector3();
const _散架当室旋 = new THREE.Quaternion();
const _散架欧拉 = new THREE.Euler(0, 0, 0, 'YXZ');
const _小兵锚点向量 = new THREE.Vector3();

let 缓存侏儒木纹: THREE.CanvasTexture | null = null;
function 获取侏儒木纹(): THREE.CanvasTexture {
  if (缓存侏儒木纹) return 缓存侏儒木纹;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#f6dec0');
  grad.addColorStop(0.55, '#e2b681');
  grad.addColorStop(1.0, '#c79256');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(136, 82, 34, 0.18)';
  for (let y = 0; y < 256; y += 5) {
    if (Math.sin(y * 0.14) > 0.05) ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  缓存侏儒木纹 = tex;
  return tex;
}

let 缓存光粒子贴图: THREE.CanvasTexture | null = null;
function 获取蓝光粒子贴图(): THREE.CanvasTexture {
  if (缓存光粒子贴图) return 缓存光粒子贴图;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.24, 'rgba(186, 230, 253, 0.92)');
  grad.addColorStop(0.58, 'rgba(56, 189, 248, 0.36)');
  grad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 10);
  ctx.lineTo(32, 54);
  ctx.moveTo(10, 32);
  ctx.lineTo(54, 32);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  缓存光粒子贴图 = tex;
  return tex;
}

let 缓存红兵冠毛材质: THREE.MeshPhysicalMaterial | null = null;
function 获取红兵冠毛材质(): THREE.MeshPhysicalMaterial {
  if (缓存红兵冠毛材质) return 缓存红兵冠毛材质;
  const rng = 创建伪随机(20261206);
  const w = 256;
  const h = 256;

  const 色板 = document.createElement('canvas');
  色板.width = w;
  色板.height = h;
  const sCtx = 色板.getContext('2d')!;

  // 自下(冠座根部 y=256, v=0)向上(冠毛梢端 y=0, v=1)渐亮的猩红马鬃底色
  const 基渐 = sCtx.createLinearGradient(0, h, 0, 0);
  基渐.addColorStop(0.0, '#4f0808');
  基渐.addColorStop(0.22, '#8b1111');
  基渐.addColorStop(0.62, '#c81e1e');
  基渐.addColorStop(0.88, '#e12d2d');
  基渐.addColorStop(1.0, '#f05252');
  sCtx.fillStyle = 基渐;
  sCtx.fillRect(0, 0, w, h);

  const 凸板 = document.createElement('canvas');
  凸板.width = w;
  凸板.height = h;
  const bCtx = 凸板.getContext('2d')!;
  bCtx.fillStyle = '#5a5a5a';
  bCtx.fillRect(0, 0, w, h);

  const 糙板 = document.createElement('canvas');
  糙板.width = w;
  糙板.height = h;
  const rCtx = 糙板.getContext('2d')!;
  const 糙渐 = rCtx.createLinearGradient(0, h, 0, 0);
  糙渐.addColorStop(0.0, '#eeeeee');
  糙渐.addColorStop(0.65, '#cccccc');
  糙渐.addColorStop(1.0, '#b8b8b8');
  rCtx.fillStyle = 糙渐;
  rCtx.fillRect(0, 0, w, h);

  // 密织纵向冠毛纤维束与毛丝沟壑
  const 毛色表 = ['#450606', '#7f1d1d', '#b91c1c', '#dc2626', '#ef4444', '#f87171'];
  for (let i = 0; i < 420; i++) {
    const x0 = rng() * w;
    const x1 = x0 + (rng() - 0.5) * 7;
    const xm = (x0 + x1) * 0.5 + (rng() - 0.5) * 5;
    const lw = 0.8 + rng() * 1.9;
    const yStart = h * (0.86 + rng() * 0.14);
    const yEnd = rng() * h * 0.12;
    const 选色 = 毛色表[Math.floor(rng() * 毛色表.length)];

    sCtx.strokeStyle = 选色;
    sCtx.globalAlpha = 0.42 + rng() * 0.48;
    sCtx.lineWidth = lw;
    sCtx.beginPath();
    sCtx.moveTo(x0, yStart);
    sCtx.quadraticCurveTo(xm, h * 0.5, x1, yEnd);
    sCtx.stroke();

    const 凹凸明度 = Math.floor(35 + rng() * 210);
    bCtx.strokeStyle = `rgb(${凹凸明度},${凹凸明度},${凹凸明度})`;
    bCtx.globalAlpha = 0.55 + rng() * 0.35;
    bCtx.lineWidth = lw * 0.95;
    bCtx.beginPath();
    bCtx.moveTo(x0, yStart);
    bCtx.quadraticCurveTo(xm, h * 0.5, x1, yEnd);
    bCtx.stroke();

    const 糙度灰 = Math.floor(170 + rng() * 72);
    rCtx.strokeStyle = `rgb(${糙度灰},${糙度灰},${糙度灰})`;
    rCtx.globalAlpha = 0.45;
    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.moveTo(x0, yStart);
    rCtx.quadraticCurveTo(xm, h * 0.5, x1, yEnd);
    rCtx.stroke();
  }
  sCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  // 根部深色扎束阴影带，强化冠座嵌入层次
  const 根影 = sCtx.createLinearGradient(0, h, 0, h * 0.78);
  根影.addColorStop(0.0, 'rgba(35, 4, 4, 0.72)');
  根影.addColorStop(1.0, 'rgba(35, 4, 4, 0.0)');
  sCtx.fillStyle = 根影;
  sCtx.fillRect(0, h * 0.78, w, h * 0.22);

  const 颜色贴图 = 设画布纹理(色板, true, 1, 1);
  const 凹凸贴图 = 设画布纹理(凸板, false, 1, 1);
  const 粗糙贴图 = 设画布纹理(糙板, false, 1, 1);

  缓存红兵冠毛材质 = new THREE.MeshPhysicalMaterial({
    map: 颜色贴图,
    bumpMap: 凹凸贴图,
    bumpScale: 0.024,
    roughnessMap: 粗糙贴图,
    roughness: 0.94,
    metalness: 0.02,
    sheen: 0.92,
    sheenRoughness: 0.46,
    sheenColor: new THREE.Color(0xff8a8a),
  });
  return 缓存红兵冠毛材质;
}

function 创建红兵冠毛几何(p: number): THREE.BufferGeometry {
  const 羽形 = new THREE.Shape();
  羽形.absarc(0, 0.26 * p, 0.375 * p, -0.62, Math.PI + 0.38, false);
  羽形.absarc(0, 0.26 * p, 0.228 * p, Math.PI + 0.38, -0.62, true);
  羽形.closePath();

  const geo = new THREE.ExtrudeGeometry(羽形, {
    depth: 0.056 * p,
    bevelEnabled: true,
    bevelThickness: 0.011 * p,
    bevelSize: 0.008 * p,
    bevelSegments: 3,
    curveSegments: 28,
  });
  geo.translate(0, 0, -0.028 * p);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const cy = 0.26 * p;
  const rInner = 0.228 * p;
  const rSpan = 0.147 * p;
  const aMin = -0.62;
  const aSpan = Math.PI + 1.0;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const dy = y - cy;
    const r = Math.hypot(x, dy);
    let ang = Math.atan2(dy, x);
    if (ang < -1.0) ang += Math.PI * 2;
    const rNorm = Math.max(0, Math.min(1, (r - rInner) / rSpan));
    const uArc = Math.max(0, Math.min(1, (ang - aMin) / aSpan));

    // 中腹微微蓬松外鼓，毛梢略收并带细腻鬃毛锯齿起伏，告别死板光滑金属片轮廓
    const 毛蓬宽 = 0.84 + 0.46 * Math.sin(rNorm * Math.PI * 0.88);
    z *= 毛蓬宽;
    if (rNorm > 0.68 && r > 1e-5) {
      const 梢权 = (rNorm - 0.68) / 0.32;
      const 鬃齿 = (Math.sin(ang * 24) * 0.0065 + Math.cos(ang * 43) * 0.0035) * p * 梢权;
      const r新 = r + 鬃齿;
      x = (x / r) * r新;
      y = cy + (dy / r) * r新;
    }

    pos.setXYZ(i, x, y, z);
    if (uv) {
      uv.setXY(i, uArc * 3.0, 0.03 + rNorm * 0.94);
    }
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// 保留轴心锚定的Z轴居中挤出（兼容沿局部原点的不对称盔饰/武器轮廓）

function 居中挤出(
  形状: THREE.Shape,
  深: number,
  斜角厚 = 0.015,
  斜角宽 = 0.012,
  斜角段 = 2
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(形状, {
    depth: 深,
    bevelEnabled: 斜角厚 > 0 && 斜角宽 > 0,
    bevelThickness: 斜角厚,
    bevelSize: 斜角宽,
    bevelSegments: 斜角段,
    curveSegments: 14,
  });
  geo.translate(0, 0, -深 * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function 创建雕琢木头几何(p: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.255 * p, 24, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = y / (0.255 * p);
    const nx = x / (0.255 * p);
    const nz = z / (0.255 * p);

    // 微微收紧下颌、突出颧颊与刚毅眉骨，去掉球感
    if (ny < 0) {
      const t = -ny;
      x *= 1 - 0.16 * t * t;
      z *= 1 - 0.10 * t * t;
    }
    if (nz > 0.35 && ny > 0.12 && ny < 0.42) {
      z += 0.016 * p * Math.cos(nx * Math.PI * 0.5);
    }
    if (nz > 0.4 && ny > -0.25 && ny < 0.18) {
      // 眼眶区微内收，衬托护目镜与面甲纵深
      const eyeW = Math.exp(-Math.pow((Math.abs(nx) - 0.42) / 0.28, 2));
      const eyeH = Math.exp(-Math.pow((ny - 0.02) / 0.22, 2));
      z -= 0.018 * p * eyeW * eyeH;
    }
    pos.setXYZ(i, x, y * 0.96, z * 0.98);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建弧面盾牌几何(宽: number, 高: number, 厚: number, 弧深: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 高 * 0.50);
  shape.lineTo(宽 * 0.46, 高 * 0.36);
  shape.quadraticCurveTo(宽 * 0.52, -高 * 0.08, 宽 * 0.34, -高 * 0.36);
  shape.lineTo(0, -高 * 0.52);
  shape.lineTo(-宽 * 0.34, -高 * 0.36);
  shape.quadraticCurveTo(-宽 * 0.52, -高 * 0.08, -宽 * 0.46, 高 * 0.36);
  shape.closePath();

  const geo = 居中挤出(shape, 厚, 厚 * 0.32, 厚 * 0.28, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const xn = x / Math.max(0.001, 宽 * 0.5);
    const yn = y / Math.max(0.001, 高 * 0.5);
    // 沿中心竖脊向外折曲并做微曲面凸起
    const 折 = (1 - Math.abs(xn) * 0.85) * 弧深 - xn * xn * 弧深 * 0.7;
    const 穹 = (1 - Math.min(1, xn * xn * 0.5 + yn * yn * 0.4)) * 弧深 * 0.35;
    pos.setZ(i, z + 折 + 穹);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建高达流线肩甲几何(m: number, sx: number): THREE.BufferGeometry {
  const 轮廓 = new THREE.Shape();
  轮廓.moveTo(-0.04 * m, -0.02 * m);
  轮廓.lineTo(0.24 * m, 0.01 * m);
  轮廓.quadraticCurveTo(0.32 * m, 0.14 * m, 0.20 * m, 0.24 * m);
  轮廓.lineTo(-0.04 * m, 0.18 * m);
  轮廓.closePath();

  const geo = 居中挤出(轮廓, 0.28 * m, 0.018 * m, 0.015 * m, 2);
  if (sx < 0) {
    geo.scale(-1, 1, 1);
    const idx = geo.index;
    if (idx) {
      const arr = idx.array as Uint16Array | Uint32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    } else {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i += 3) {
        const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, x1, y1, z1);
        if (uv) {
          const u1 = uv.getX(i + 1), v1 = uv.getY(i + 1);
          uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
          uv.setXY(i + 2, u1, v1);
        }
      }
      pos.needsUpdate = true;
      if (uv) uv.needsUpdate = true;
    }
    geo.computeVertexNormals();
  }
  return geo;
}

function 创建高达机甲腿甲几何(长: number, 上半宽: number, 下半宽: number, 边 = 12): THREE.BufferGeometry {
  const 环列: THREE.Vector3[][] = [];
  const 段 = 9;
  for (let i = 0; i < 段; i++) {
    const u = i / (段 - 1);
    const y = -u * 长;
    // 膝下微微外扩、脚踝收束的机甲喇叭小腿轮廓
    const 喇叭 = Math.sin(u * Math.PI) * 0.18 + (u > 0.55 ? (u - 0.55) * 0.55 : 0);
    const rx = (上半宽 + (下半宽 - 上半宽) * u) * (1 + 喇叭);
    const rz = rx * (1.16 + (u > 0.45 ? 0.14 : 0));
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边; j++) {
      const a = (j / 边) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      // 略带机械八角棱角的曲面截面
      const 棱 = 1 + 0.06 * Math.cos(a * 4);
      const 前移 = sin > 0 ? 0.015 * 长 * Math.sin(u * Math.PI) : 0;
      环.push(new THREE.Vector3(cos * rx * 棱, y, sin * rz * 棱 + 前移));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

function 创建暴龙颅骨几何(m: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const z = nz < 0 ? nz * 0.18 * m : nz * 0.44 * m;
    const 吻进 = Math.max(0, (nz + 0.15) / 1.15);
    const 颧宽 = Math.exp(-Math.pow((nz + 0.22) / 0.32, 2)) * 0.028 * m;
    let halfW = (0.132 - 0.064 * Math.pow(吻进, 1.25) + 颧宽) * m;

    // 深邃眼窝凹陷与窄瘦吻部
    const eyeZ = (nz - 0.08) / 0.20;
    const eyeY = (ny - 0.16) / 0.26;
    const 眼窝 = Math.exp(-(eyeZ * eyeZ + eyeY * eyeY)) * Math.max(0, Math.abs(nx) - 0.36);
    halfW -= 眼窝 * 0.042 * m;

    let y = ny > 0 ? ny * (0.148 - 0.052 * Math.pow(吻进, 1.35)) * m : ny * 0.046 * m;
    // 凶猛上扬眉脊与高耸窄鼻梁
    const 眉棱 = Math.exp(-Math.pow((nz - 0.06) / 0.22, 2)) * Math.max(0, Math.abs(nx) - 0.28) * Math.max(0, ny);
    y += 眉棱 * 0.058 * m;
    if (ny > 0.22 && Math.abs(nx) < 0.34 && nz > -0.1) {
      y += 0.024 * m * (1 - Math.abs(nx) / 0.34);
    }

    pos.setXYZ(i, nx * halfW, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建暴龙肌肉躯干几何(m: number): THREE.BufferGeometry {
  const 截面数 = 34;
  const 边 = 18;
  const 尾骨Z = [-0.15 * m, -0.40 * m, -0.72 * m, -1.04 * m, -1.34 * m];
  const pos: number[] = [];
  const uvs: number[] = [];
  const sIdx: number[] = [];
  const sWgt: number[] = [];
  const idx: number[] = [];

  const 计算蒙皮权重 = (z: number): [number, number, number, number] => {
    if (z >= 尾骨Z[0]) return [0, 0, 1, 0];
    if (z <= 尾骨Z[4]) return [4, 0, 1, 0];
    for (let b = 0; b < 4; b++) {
      if (z <= 尾骨Z[b] && z >= 尾骨Z[b + 1]) {
        const wNext = 平滑阶跃(尾骨Z[b], 尾骨Z[b + 1], z);
        return [b, b + 1, 1 - wNext, wNext];
      }
    }
    return [0, 0, 1, 0];
  };

  for (let i = 0; i < 截面数; i++) {
    const u = i / (截面数 - 1); // 0 鞭状尾尖(-1.48m) -> 1 昂起颈根(+0.50m)
    const z = (-1.48 + u * 1.98) * m;

    // 更高大矫健的掠食脊柱曲线：修长平衡长尾 -> 强壮胯部 -> 窄腰 -> 深胸 -> 昂首S颈
    const 尾波 = u < 0.44 ? Math.sin((u / 0.44) * Math.PI) * 0.045 * m : 0;
    const 腰提 = u > 0.44 && u < 0.74 ? Math.sin(((u - 0.44) / 0.30) * Math.PI) * 0.05 * m : 0;
    const 颈抬 = u > 0.76 ? Math.pow((u - 0.76) / 0.24, 1.35) * 0.33 * m : 0;
    const y心 = 0.65 * m + 尾波 + 腰提 + 颈抬;

    let rx: number;
    let ry: number;
    if (u < 0.42) {
      const k = u / 0.42;
      rx = (0.020 + Math.pow(k, 1.32) * 0.148) * m;
      ry = (0.022 + Math.pow(k, 1.24) * 0.170) * m;
    } else if (u < 0.58) {
      const k = (u - 0.42) / 0.16;
      rx = (0.168 - Math.sin(k * Math.PI * 0.85) * 0.036) * m;
      ry = (0.192 - Math.sin(k * Math.PI * 0.85) * 0.044) * m;
    } else if (u < 0.80) {
      const k = (u - 0.58) / 0.22;
      rx = (0.142 + Math.sin(k * Math.PI) * 0.044) * m;
      ry = (0.158 + Math.sin(k * Math.PI) * 0.072) * m;
    } else {
      const k = (u - 0.80) / 0.20;
      rx = (0.144 - k * 0.046) * m;
      ry = (0.172 - k * 0.050) * m;
    }

    const [b0, b1, w0, w1] = 计算蒙皮权重(z);
    for (let j = 0; j <= 边; j++) {
      const a = ((j % 边) / 边) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const 背棱 = sin > 0.55 ? 1 + (sin - 0.55) * 0.26 : 1;
      const 腹收 = sin < 0 ? 0.78 : 1;
      pos.push(cos * rx, y心 + sin * ry * 背棱 * 腹收, z);
      uvs.push(j / 边, u);
      sIdx.push(b0, b1, 0, 0);
      sWgt.push(w0, w1, 0, 0);
    }
  }

  for (let i = 0; i < 截面数 - 1; i++) {
    for (let j = 0; j < 边; j++) {
      const a = i * (边 + 1) + j;
      const b = a + 1;
      const c = a + (边 + 1);
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  // 封底（尾尖，绑定尾梢骨4）
  {
    const ci = pos.length / 3;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < 边; j++) {
      cx += pos[j * 3];
      cy += pos[j * 3 + 1];
      cz += pos[j * 3 + 2];
    }
    pos.push(cx / 边, cy / 边, cz / 边);
    uvs.push(0.5, 0);
    sIdx.push(4, 0, 0, 0);
    sWgt.push(1, 0, 0, 0);
    for (let j = 0; j < 边; j++) idx.push(ci, j + 1, j);
  }

  // 封顶（颈根，绑定躯根骨0）
  {
    const 末 = 截面数 - 1;
    const base = 末 * (边 + 1);
    const ci = pos.length / 3;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < 边; j++) {
      const k = (base + j) * 3;
      cx += pos[k];
      cy += pos[k + 1];
      cz += pos[k + 2];
    }
    pos.push(cx / 边, cy / 边, cz / 边);
    uvs.push(0.5, 1);
    sIdx.push(0, 0, 0, 0);
    sWgt.push(1, 0, 0, 0);
    for (let j = 0; j < 边; j++) idx.push(ci, base + j, base + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 飞船流线U型双体浮空机身（正面尖锐流线船首 + 两侧圆弧引擎舱 + 中部真实凹陷开放驾驶舱，绝不穿模！）
function 创建飞船流线船体几何(k: number): THREE.BufferGeometry {
  const 环列: THREE.Vector3[][] = [];
  const 截面数 = 16;
  const 边 = 22;
  for (let i = 0; i < 截面数; i++) {
    const u = i / (截面数 - 1); // 0 船尾(-0.56) -> 1 船首(+0.86)
    const z = (-0.56 + u * 1.42) * k;
    const 宽展 = Math.sin(Math.pow(1 - u, 0.78) * Math.PI * 0.85) * 0.54 + 0.12;
    const 厚展 = (u < 0.22 ? 0.18 : 0.22 * (1 - Math.pow(Math.max(0, u - 0.55) / 0.45, 1.35))) * k;
    const 舱凹度 = Math.exp(-Math.pow((z - 0.02 * k) / (0.28 * k), 2)); // 中段驾驶井位置向下凹陷

    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边; j++) {
      const a = (j / 边) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      let x = cos * 宽展 * k;
      let y = 0.42 * k + sin * 厚展;
      // 在中央驾驶座区域（|cos|<0.6 且上表面 sin>0）向下深挖出真实座舱凹井，两侧自然形成流畅舷壁！
      if (sin > 0 && Math.abs(cos) < 0.65) {
        const 井形 = (1 - Math.abs(cos) / 0.65) * 舱凹度;
        y -= 井形 * 0.19 * k;
      }
      // 前缘微微上翘攻击感
      if (u > 0.72) y -= (u - 0.72) * 0.16 * k;
      环.push(new THREE.Vector3(x, y, z));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// ==========================================
// 蓝兵动态光能粒子系统
// ==========================================
interface 粒子轨道项 {
  锚点: THREE.Object3D;
  半径X: number;
  半径Z: number;
  高程: number;
  底偏Y: number;
  相位: number;
  速度: number;
  模式: '螺旋上升' | '环绕脉冲' | '向下喷射';
}

class 蓝光粒子发射器 {
  readonly 点云: THREE.Points;
  private readonly 位置数组: Float32Array;
  private readonly 轨道列表: 粒子轨道项[];
  private readonly 浮晶组: { 网格: THREE.Mesh; 基Y: number; 相位: number; 半径: number; 锚点: THREE.Object3D }[] = [];
  readonly 晶组 = new THREE.Group();

  constructor(数量: number, 粒子大小: number, k: number) {
    this.位置数组 = new Float32Array(数量 * 3);
    const 颜色数组 = new Float32Array(数量 * 3);
    this.轨道列表 = [];

    for (let i = 0; i < 数量; i++) {
      const c = i % 3 === 0 ? new THREE.Color(0xe0f2fe) : i % 3 === 1 ? new THREE.Color(0x38bdf8) : new THREE.Color(0x60a5fa);
      颜色数组[i * 3] = c.r;
      颜色数组[i * 3 + 1] = c.g;
      颜色数组[i * 3 + 2] = c.b;
    }

    const 几何 = new THREE.BufferGeometry();
    几何.setAttribute('position', new THREE.BufferAttribute(this.位置数组, 3));
    几何.setAttribute('color', new THREE.BufferAttribute(颜色数组, 3));

    const 材质 = new THREE.PointsMaterial({
      size: 粒子大小 * k,
      map: 获取蓝光粒子贴图(),
      vertexColors: true,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.点云 = new THREE.Points(几何, 材质);
    this.点云.frustumCulled = false;
  }

  绑定轨道(序号: number, 锚点: THREE.Object3D, 参数: Omit<粒子轨道项, '锚点'>) {
    this.轨道列表[序号] = { 锚点, ...参数 };
  }

  添加微光晶粒(锚点: THREE.Object3D, 数量: number, 半径: number, 基Y: number, k: number, 材质: THREE.Material) {
    const 晶几 = new THREE.OctahedronGeometry(0.022 * k, 0);
    for (let i = 0; i < 数量; i++) {
      const 晶 = new THREE.Mesh(晶几, 材质);
      this.晶组.add(晶);
      this.浮晶组.push({
        网格: 晶,
        基Y,
        相位: (i / Math.max(1, 数量)) * Math.PI * 2,
        半径,
        锚点,
      });
    }
  }

  更新(t: number, 活跃倍率 = 1.0) {
    const 数量 = this.轨道列表.length;
    for (let i = 0; i < 数量; i++) {
      const 项 = this.轨道列表[i];
      if (!项) continue;
      const ax = 项.锚点.position.x;
      const ay = 项.锚点.position.y;
      const az = 项.锚点.position.z;

      const u = (t * 项.速度 * 活跃倍率 + 项.相位) % 1;
      const ang = t * 项.速度 * 2.2 + 项.相位 * 6.283;

      let lx = 0;
      let ly = 0;
      let lz = 0;
      if (项.模式 === '螺旋上升') {
        const 缩 = 1.0 - u * 0.45;
        lx = Math.cos(ang) * 项.半径X * 缩;
        lz = Math.sin(ang) * 项.半径Z * 缩;
        ly = 项.底偏Y + u * 项.高程;
      } else if (项.模式 === '环绕脉冲') {
        const r = 1.0 + Math.sin(t * 4.5 + 项.相位 * 6.28) * 0.16;
        lx = Math.cos(ang) * 项.半径X * r;
        lz = Math.sin(ang) * 项.半径Z * r;
        ly = 项.底偏Y + Math.sin(ang * 1.5 + 项.相位 * 4) * 项.高程;
      } else {
        lx = Math.cos(ang) * 项.半径X * (0.4 + u * 0.8);
        lz = Math.sin(ang) * 项.半径Z * (0.4 + u * 0.8) - u * 项.高程 * 0.35;
        ly = 项.底偏Y - u * 项.高程;
      }

      this.位置数组[i * 3] = ax + lx;
      this.位置数组[i * 3 + 1] = ay + ly;
      this.位置数组[i * 3 + 2] = az + lz;
    }
    (this.点云.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    for (const 晶 of this.浮晶组) {
      if (活跃倍率 <= 0.02) {
        晶.网格.scale.setScalar(0.05);
        continue;
      }
      const a = t * 2.4 * 活跃倍率 + 晶.相位;
      晶.网格.position.set(
        晶.锚点.position.x + Math.cos(a) * 晶.半径,
        晶.锚点.position.y + 晶.基Y + Math.sin(a * 1.6) * 0.08,
        晶.锚点.position.z + Math.sin(a) * 晶.半径
      );
      晶.网格.rotation.y = a * 2.0;
      晶.网格.rotation.x = a * 1.3;
      const s = 0.78 + Math.sin(t * 5.2 + 晶.相位) * 0.28;
      晶.网格.scale.setScalar(s);
    }
  }
}

interface 小兵阵营材质 {
  主甲材: THREE.MeshStandardMaterial;
  副甲材: THREE.MeshStandardMaterial;
  深衬材: THREE.MeshStandardMaterial;
  金属件: THREE.MeshStandardMaterial;
  饰边材: THREE.MeshStandardMaterial;
  光效材: THREE.MeshStandardMaterial;
  白热光芯: THREE.MeshBasicMaterial;
  青光晕材: THREE.MeshBasicMaterial;
  蓝玻璃材: THREE.MeshPhysicalMaterial;
}

// 蓝兵专属：V形窄腰宽肩流线机甲胸腹（彻底告别圆柱桶状身材）
function 创建蓝兵V形胸腹几何(p: number): THREE.BufferGeometry {
  const 截面列: [number, number, number, number][] = [
    // [y比率, 半宽rx, 半深rz, 前胸脊偏]
    [0.0, 0.145, 0.100, 0.0],
    [0.18, 0.122, 0.090, 0.0],
    [0.36, 0.148, 0.106, 0.012],
    [0.56, 0.212, 0.138, 0.026],
    [0.74, 0.254, 0.152, 0.032],
    [0.88, 0.218, 0.132, 0.018],
    [1.0, 0.118, 0.098, 0.0],
  ];
  const 环列: THREE.Vector3[][] = [];
  const 边 = 16;
  const 总高 = 0.405 * p;
  for (const [u, rx, rz, 前凸] of 截面列) {
    const y = u * 总高;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边; j++) {
      const a = (j / 边) * Math.PI * 2;
      const cos = Math.cos(a);
      // 由下向上放样时使用顺时针角(-a)，确保侧面与上下封盖法线全部朝外
      const sin = -Math.sin(a);
      // 四角切棱+前胸折脊+收背轮廓
      const 棱 = 1 + 0.065 * Math.cos(a * 4);
      const 胸锋 = sin > 0.15 ? 前凸 * p * Math.pow(sin, 1.3) : 0;
      const 背收 = sin < 0 ? 0.86 : 1.0;
      环.push(new THREE.Vector3(cos * rx * p * 棱, y, sin * rz * p * 棱 * 背收 + 胸锋));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// 蓝兵专属：流线棱角机甲肢段（上宽中收/外扩的肌肉护甲剖面，替代圆柱水管肢）
function 创建蓝兵流线甲肢几何(
  上rx: number,
  上rz: number,
  中rx: number,
  中rz: number,
  下rx: number,
  下rz: number,
  长: number
): THREE.BufferGeometry {
  const 段列: [number, number, number, number][] = [
    [0.0, 上rx, 上rz, 0.0],
    [0.24, 上rx * 0.96, 上rz * 0.98, 0.012],
    [0.52, 中rx, 中rz, 0.018],
    [0.78, 下rx * 1.08, 下rz * 1.10, 0.010],
    [1.0, 下rx, 下rz, 0.0],
  ];
  const 环列: THREE.Vector3[][] = [];
  const 边 = 12;
  for (const [u, rx, rz, 前脊] of 段列) {
    const y = -u * 长;
    const 环: THREE.Vector3[] = [];
    for (let j = 0; j < 边; j++) {
      const a = (j / 边) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const 棱 = 1 + 0.075 * Math.cos(a * 4);
      const 脊突 = sin > 0.25 ? 前脊 * 长 * sin : 0;
      环.push(new THREE.Vector3(cos * rx * 棱, y, sin * rz * 棱 + 脊突));
    }
    环列.push(环);
  }
  return 创建放样截面几何(环列, true, true);
}

// 蓝兵全员统一专属：全封闭棱角机甲战术头甲（无木头人脸/无眼珠/无眉毛，V形光镜面甲+护颌呼吸甲+后掠翼鳍）
function 构建蓝兵机甲战术头(p: number, 配色: 小兵阵营材质): THREE.Group {
  const 盔组 = new THREE.Group();

  // 1. 棱角前倾后掠白色主头壳（Sculpted Helmet Dome）
  const 壳几 = new THREE.SphereGeometry(0.185 * p, 20, 14);
  const pos = 壳几.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (0.185 * p);
    const ny = y / (0.185 * p);
    const nz = z / (0.185 * p);
    // 削平两侧颞部、拉长后脑尾翼、前额微压低形成锐利战盔比例
    if (Math.abs(nx) > 0.52) x *= 0.86;
    if (ny < -0.15) {
      x *= 1 - Math.abs(ny) * 0.24;
      z *= 1 - Math.abs(ny) * 0.14;
    }
    if (nz < 0) z *= 1.24;
    if (nz > 0.25 && ny > 0.05) z += 0.018 * p * Math.cos(nx * Math.PI * 0.5);
    pos.setXYZ(i, x, y * 0.88, z);
  }
  壳几.computeVertexNormals();
  const 主盔壳 = new THREE.Mesh(壳几, 配色.副甲材);
  主盔壳.position.set(0, 0.172 * p, -0.015 * p);
  主盔壳.rotation.x = -0.10;
  主盔壳.castShadow = true;
  盔组.add(主盔壳);

  // 2. 深蓝内衬目镜腔 + 锐利V形发光战术光镜（无眼珠人脸）
  const 眼槽底 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.168 * p, 0.156 * p, 0.072 * p, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
    配色.深衬材
  );
  眼槽底.position.set(0, 0.165 * p, 0.012 * p);
  盔组.add(眼槽底);

  const 光镜形 = new THREE.Shape();
  光镜形.moveTo(-0.125 * p, 0.046 * p);
  光镜形.lineTo(-0.022 * p, 0.008 * p);
  光镜形.lineTo(0, -0.014 * p);
  光镜形.lineTo(0.022 * p, 0.008 * p);
  光镜形.lineTo(0.125 * p, 0.046 * p);
  光镜形.lineTo(0.102 * p, -0.012 * p);
  光镜形.lineTo(0, -0.042 * p);
  光镜形.lineTo(-0.102 * p, -0.012 * p);
  光镜形.closePath();
  const 战术光镜 = new THREE.Mesh(居中挤出(光镜形, 0.045 * p, 0.004 * p, 0.004 * p, 1), 配色.光效材);
  战术光镜.position.set(0, 0.168 * p, 0.160 * p);
  战术光镜.rotation.x = 0.08;
  盔组.add(战术光镜);

  // 3. 钴蓝前额折棱眉檐 + 额心钻石传感棱
  const 眉檐形 = new THREE.Shape();
  眉檐形.moveTo(-0.165 * p, 0.0);
  眉檐形.lineTo(0, 0.045 * p);
  眉檐形.lineTo(0.165 * p, 0.0);
  眉檐形.lineTo(0.125 * p, -0.036 * p);
  眉檐形.lineTo(0, -0.012 * p);
  眉檐形.lineTo(-0.125 * p, -0.036 * p);
  眉檐形.closePath();
  const 蓝眉檐 = new THREE.Mesh(居中挤出(眉檐形, 0.11 * p, 0.006 * p, 0.006 * p, 1), 配色.主甲材);
  蓝眉檐.rotation.x = Math.PI / 2 - 0.18;
  蓝眉檐.position.set(0, 0.226 * p, 0.128 * p);

  const 额心脊 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * p, 0.16 * p, 4), 配色.主甲材);
  额心脊.rotation.x = Math.PI * 0.42;
  额心脊.position.set(0, 0.278 * p, 0.055 * p);

  const 额晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.025 * p, 0), 配色.光效材);
  额晶.scale.set(0.9, 1.35, 0.65);
  额晶.position.set(0, 0.252 * p, 0.172 * p);
  盔组.add(蓝眉檐, 额心脊, 额晶);

  // 4. 全封闭折面护颌面甲（彻底封闭下脸，带银色散热棱）
  const 面甲形 = new THREE.Shape();
  面甲形.moveTo(-0.125 * p, 0.052 * p);
  面甲形.lineTo(0, 0.028 * p);
  面甲形.lineTo(0.125 * p, 0.052 * p);
  面甲形.lineTo(0.088 * p, -0.058 * p);
  面甲形.lineTo(0, -0.082 * p);
  面甲形.lineTo(-0.088 * p, -0.058 * p);
  面甲形.closePath();
  const 护颌甲 = new THREE.Mesh(居中挤出(面甲形, 0.075 * p, 0.008 * p, 0.007 * p, 1), 配色.副甲材);
  护颌甲.position.set(0, 0.095 * p, 0.145 * p);
  护颌甲.rotation.x = 0.20;

  const 下颌尖 = new THREE.Mesh(new THREE.OctahedronGeometry(0.042 * p, 0), 配色.主甲材);
  下颌尖.scale.set(1.15, 0.95, 0.95);
  下颌尖.position.set(0, 0.068 * p, 0.175 * p);

  const 呼吸栅 = new THREE.Mesh(创建圆角方体几何(0.066 * p, 0.036 * p, 0.025 * p, 0.006 * p, 2, 1), 配色.金属件);
  呼吸栅.position.set(0, 0.086 * p, 0.184 * p);
  呼吸栅.rotation.x = 0.16;
  盔组.add(护颌甲, 下颌尖, 呼吸栅);

  // 5. 两侧斜掠护颊翼片 + 菱形耳麦天线鳍
  const 颊翼形 = new THREE.Shape();
  颊翼形.moveTo(-0.06 * p, 0.05 * p);
  颊翼形.lineTo(0.09 * p, 0.03 * p);
  颊翼形.lineTo(0.07 * p, -0.07 * p);
  颊翼形.lineTo(-0.04 * p, -0.05 * p);
  颊翼形.closePath();
  const 颊翼几 = 居中挤出(颊翼形, 0.026 * p, 0.005 * p, 0.005 * p, 1);

  const 导流形 = new THREE.Shape();
  导流形.moveTo(-0.09 * p, 0.0);
  导流形.lineTo(0.14 * p, 0.075 * p);
  导流形.lineTo(0.17 * p, 0.035 * p);
  导流形.lineTo(-0.07 * p, -0.02 * p);
  导流形.closePath();
  const 导流棱几 = 居中挤出(导流形, 0.020 * p, 0.004 * p, 0.004 * p, 1);

  for (const sx of [-1, 1]) {
    const 颊甲 = new THREE.Mesh(颊翼几, 配色.主甲材);
    颊甲.position.set(sx * 0.145 * p, 0.118 * p, 0.072 * p);
    颊甲.rotation.y = sx * (Math.PI / 2 - 0.34);
    颊甲.rotation.x = 0.12;

    const 耳棱 = new THREE.Mesh(导流棱几, 配色.主甲材);
    耳棱.rotation.y = Math.PI / 2 + sx * -0.14;
    耳棱.rotation.z = 0.18;
    耳棱.position.set(sx * 0.175 * p, 0.228 * p, -0.055 * p);

    const 耳灯 = new THREE.Mesh(new THREE.OctahedronGeometry(0.022 * p, 0), 配色.光效材);
    耳灯.scale.set(0.6, 1.3, 1.1);
    耳灯.position.set(sx * 0.172 * p, 0.158 * p, -0.005 * p);
    盔组.add(颊甲, 耳棱, 耳灯);
  }

  // 后脑流线冷却尾翼
  const 后尾翼 = new THREE.Mesh(new THREE.ConeGeometry(0.078 * p, 0.15 * p, 4), 配色.主甲材);
  后尾翼.rotation.x = -Math.PI * 0.56;
  后尾翼.position.set(0, 0.165 * p, -0.20 * p);
  const 后光条 = new THREE.Mesh(创建圆角方体几何(0.095 * p, 0.022 * p, 0.024 * p, 0.005 * p, 2, 1), 配色.光效材);
  后光条.position.set(0, 0.142 * p, -0.205 * p);
  盔组.add(后尾翼, 后光条);

  return 盔组;
}

// 红兵专属：流线雕琢红黑斯巴达头盔（曲面护颊+斜角眉骨+分节弧形羽冠）
function 构建红黑斯巴达头盔(p: number, 配色: 小兵阵营材质): THREE.Group {
  const 盔组 = new THREE.Group();

  const 盔壳 = new THREE.Mesh(
    new THREE.SphereGeometry(0.282 * p, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    配色.深衬材
  );
  盔壳.position.y = 0.235 * p;
  盔壳.castShadow = true;
  盔组.add(盔壳);

  // 盔顶双条流线红棱脊
  for (const sx of [-1, 1]) {
    const 顶红脊 = new THREE.Mesh(
      new THREE.TorusGeometry(0.280 * p, 0.014 * p, 6, 18, Math.PI * 0.72),
      配色.主甲材
    );
    顶红脊.rotation.y = Math.PI / 2;
    顶红脊.rotation.x = 0.22;
    顶红脊.position.set(sx * 0.072 * p, 0.24 * p, 0);
    盔组.add(顶红脊);
  }

  // 后颈展翼黑甲护裙
  const 后护颈 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275 * p, 0.308 * p, 0.15 * p, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76),
    配色.深衬材
  );
  后护颈.position.y = 0.165 * p;
  const 护颈红环 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305 * p, 0.314 * p, 0.026 * p, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76),
    配色.主甲材
  );
  护颈红环.position.y = 0.095 * p;
  盔组.add(后护颈, 护颈红环);

  // 额沿红眉 + 雕琢剑脊式鼻眉护条
  const 额沿 = new THREE.Mesh(new THREE.TorusGeometry(0.276 * p, 0.024 * p, 8, 22), 配色.主甲材);
  额沿.rotation.x = Math.PI / 2 + 0.08;
  额沿.position.set(0, 0.275 * p, 0.01 * p);
  const 护条形 = new THREE.Shape();
  护条形.moveTo(-0.025 * p, 0.06 * p);
  护条形.lineTo(0.025 * p, 0.06 * p);
  护条形.lineTo(0.012 * p, -0.055 * p);
  护条形.lineTo(-0.012 * p, -0.055 * p);
  护条形.closePath();
  const 眉心条 = new THREE.Mesh(居中挤出(护条形, 0.042 * p, 0.006 * p, 0.006 * p), 配色.深衬材);
  眉心条.position.set(0, 0.236 * p, 0.268 * p);
  const 眉心红棱 = new THREE.Mesh(居中挤出(护条形, 0.052 * p, 0.004 * p, 0.004 * p), 配色.主甲材);
  眉心红棱.scale.set(0.45, 0.9, 1);
  眉心红棱.position.set(0, 0.238 * p, 0.272 * p);
  盔组.add(额沿, 眉心条, 眉心红棱);

  // 雕琢弯曲面颊护片（Shape弧形护颊，告别方块）
  const 颊形 = new THREE.Shape();
  颊形.moveTo(-0.05 * p, 0.08 * p);
  颊形.lineTo(0.08 * p, 0.09 * p);
  颊形.quadraticCurveTo(0.10 * p, -0.04 * p, 0.04 * p, -0.10 * p);
  颊形.lineTo(-0.04 * p, -0.05 * p);
  颊形.closePath();
  const 颊几何 = 居中挤出(颊形, 0.036 * p, 0.008 * p, 0.008 * p, 2);

  for (const sx of [-1, 1]) {
    const 颊甲 = new THREE.Mesh(颊几何, 配色.深衬材);
    颊甲.position.set(sx * 0.228 * p, 0.145 * p, 0.138 * p);
    颊甲.rotation.y = sx * (Math.PI / 2 - 0.42);
    const 耳护 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * p, 0.052 * p, 0.028 * p, 12), 配色.金属件);
    耳护.rotation.z = Math.PI / 2;
    耳护.position.set(sx * 0.278 * p, 0.21 * p, 0.02 * p);
    盔组.add(颊甲, 耳护);
  }

  // 流线冠座 + 猩红毛绒冠毛（马鬃纤维纹理+柔光绒毛质地）
  const 冠座形 = new THREE.Shape();
  冠座形.absarc(0, 0.24 * p, 0.26 * p, 0.25, Math.PI - 0.25, false);
  冠座形.absarc(0, 0.24 * p, 0.21 * p, Math.PI - 0.25, 0.25, true);
  冠座形.closePath();
  const 冠座 = new THREE.Mesh(居中挤出(冠座形, 0.052 * p, 0.006 * p, 0.006 * p), 配色.副甲材);
  冠座.rotation.y = Math.PI / 2;
  冠座.position.set(0, 0.24 * p, -0.01 * p);
  盔组.add(冠座);

  const 羽冠 = new THREE.Mesh(创建红兵冠毛几何(p), 获取红兵冠毛材质());
  羽冠.rotation.y = Math.PI / 2;
  羽冠.position.set(0, 0.23 * p, -0.02 * p);
  羽冠.castShadow = true;
  盔组.add(羽冠);

  return 盔组;
}

// 通用：精细车削高能光剑（LatheGeometry剑柄+翼护+白热芯+半透光鞘）
function 构建光剑组件(
  p: number,
  配色: 小兵阵营材质,
  长倍 = 1.0
): { 组: THREE.Group; 光鞘: THREE.Mesh } {
  const 组 = new THREE.Group();

  const 柄线 = [
    new THREE.Vector2(0.018 * p, -0.12 * p),
    new THREE.Vector2(0.034 * p, -0.10 * p),
    new THREE.Vector2(0.026 * p, -0.06 * p),
    new THREE.Vector2(0.029 * p, 0.03 * p),
    new THREE.Vector2(0.038 * p, 0.09 * p),
    new THREE.Vector2(0.048 * p, 0.13 * p),
    new THREE.Vector2(0.028 * p, 0.15 * p),
  ];
  const 柄几 = new THREE.LatheGeometry(柄线, 14);
  柄几.rotateX(Math.PI / 2);
  const 剑柄 = new THREE.Mesh(柄几, 配色.副甲材);

  // 飞翼式光剑护手
  const 护形 = new THREE.Shape();
  护形.moveTo(-0.075 * p, 0.01 * p);
  护形.lineTo(0, 0.04 * p);
  护形.lineTo(0.075 * p, 0.01 * p);
  护形.lineTo(0.045 * p, -0.028 * p);
  护形.lineTo(-0.045 * p, -0.028 * p);
  护形.closePath();
  const 剑锷 = new THREE.Mesh(居中挤出(护形, 0.036 * p, 0.006 * p, 0.006 * p), 配色.主甲材);
  剑锷.position.set(0, 0, 0.125 * p);

  const 导流环 = new THREE.Mesh(new THREE.TorusGeometry(0.045 * p, 0.010 * p, 8, 16), 配色.光效材);
  导流环.position.set(0, 0, 0.150 * p);

  const 刃长 = 0.64 * Math.max(0.4, 长倍) * p;
  const 剑芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * p, 0.020 * p, 刃长, 10), 配色.白热光芯);
  剑芯.rotation.x = Math.PI / 2;
  剑芯.position.set(0, 0, 0.158 * p + 刃长 * 0.5);

  const 剑端尖 = new THREE.Mesh(new THREE.ConeGeometry(0.015 * p, 0.07 * p, 10), 配色.白热光芯);
  剑端尖.rotation.x = Math.PI / 2;
  剑端尖.position.set(0, 0, 0.158 * p + 刃长 + 0.035 * p);

  const 光鞘 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036 * p, 0.044 * p, 刃长 + 0.05 * p, 12),
    配色.青光晕材
  );
  光鞘.rotation.x = Math.PI / 2;
  光鞘.position.set(0, 0, 0.168 * p + 刃长 * 0.5);

  组.add(剑柄, 剑锷, 导流环, 剑芯, 剑端尖, 光鞘);
  return { 组, 光鞘 };
}

interface 小兵关节目标态 {
  身Y: number;
  身Z: number;
  身旋X: number;
  身旋Y: number;
  身旋Z: number;
  上身X: number;
  上身Y: number;
  上身Z: number;
  头X: number;
  头Y: number;
  头Z: number;
  左肩X: number;
  左肩Y: number;
  左肩Z: number;
  左肘X: number;
  左肘Y: number;
  左肘Z: number;
  左腕X: number;
  左腕Y: number;
  左腕Z: number;
  右肩X: number;
  右肩Y: number;
  右肩Z: number;
  右肘X: number;
  右肘Y: number;
  右肘Z: number;
  右腕X: number;
  右腕Y: number;
  右腕Z: number;
  左腿X: number;
  左腿Y: number;
  左腿Z: number;
  左膝X: number;
  左踝X: number;
  右腿X: number;
  右腿Y: number;
  右腿Z: number;
  右膝X: number;
  右踝X: number;
}

abstract class 木娃娃侏儒小兵基类 extends 基类模型 {
  readonly 阵营: 小兵阵营;
  protected 躯干 = new THREE.Group();
  protected 骑乘枢 = new THREE.Group();
  protected 上身枢 = new THREE.Group();
  protected 头枢 = new THREE.Group();
  protected 眼睑组: THREE.Mesh[] = [];
  protected 发条枢 = new THREE.Group();
  protected 肩左 = new THREE.Group();
  protected 肩右 = new THREE.Group();
  protected 肘左 = new THREE.Group();
  protected 肘右 = new THREE.Group();
  protected 腕左 = new THREE.Group();
  protected 腕右 = new THREE.Group();
  protected 腿左 = new THREE.Group();
  protected 腿右 = new THREE.Group();
  protected 膝左 = new THREE.Group();
  protected 膝右 = new THREE.Group();
  protected 踝左 = new THREE.Group();
  protected 踝右 = new THREE.Group();
  protected 粒子器: 蓝光粒子发射器 | null = null;
  protected 光鞘集: THREE.Mesh[] = [];
  protected 散架件列表: 散架部件项[] = [];
  protected 步态相 = 0;
  protected 步频平滑 = 0;
  protected 坐姿高度偏 = 0;
  protected 基准高 = 1.32;
  protected 小兵体格比 = 1.0;
  protected 覆写攻击身姿 = false;
  protected 惯性 = new 角色惯性器();
  protected 缩平 = new 平滑体积缩放();
  private 眨眼计时 = 2.2;
  protected 基础态已初始化 = false;
  protected 基础姿态: 小兵关节目标态 = {
    身Y: 0,
    身Z: 0,
    身旋X: 0,
    身旋Y: 0,
    身旋Z: 0,
    上身X: 0,
    上身Y: 0,
    上身Z: 0,
    头X: 0,
    头Y: 0,
    头Z: 0,
    左肩X: 0,
    左肩Y: 0,
    左肩Z: 0,
    左肘X: -0.26,
    左肘Y: 0,
    左肘Z: 0,
    左腕X: 0,
    左腕Y: 0,
    左腕Z: 0,
    右肩X: 0,
    右肩Y: 0,
    右肩Z: 0,
    右肘X: -0.26,
    右肘Y: 0,
    右肘Z: 0,
    右腕X: 0,
    右腕Y: 0,
    右腕Z: 0,
    左腿X: 0,
    左腿Y: 0,
    左腿Z: 0,
    左膝X: 0.08,
    左踝X: -0.08,
    右腿X: 0,
    右腿Y: 0,
    右腿Z: 0,
    右膝X: 0.08,
    右踝X: -0.08,
  };

  protected 获取攻击周期(): number {
    return 0.68;
  }

  constructor(id: string, 名称: string, 阵营: 小兵阵营, 基准高 = 1.32, 小兵体格比 = 1.0) {
    super(id, 名称, '');
    this.阵营 = 阵营;
    this.基准高 = 基准高;
    this.小兵体格比 = 小兵体格比;
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.7, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '步幅活力', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return this.基准高 * k;
  }

  protected 阵营配色(): 小兵阵营材质 {
    if (this.阵营 === 'blue') {
      return {
        主甲材: 光滑着色(0x2563eb),
        副甲材: 光滑着色(0xf8fafc),
        深衬材: 粗糙着色(0x1e3a8a),
        金属件: 金属着色(0xe2e8f0),
        饰边材: 光滑着色(0x60a5fa),
        光效材: new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.25,
          roughness: 0.15,
        }),
        白热光芯: new THREE.MeshBasicMaterial({ color: 0xf0f9ff }),
        青光晕材: new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
        蓝玻璃材: new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.36,
          transparent: true,
          opacity: 0.64,
          roughness: 0.06,
          metalness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
        }),
      };
    }
    return {
      主甲材: 光滑着色(0xdc2626),
      副甲材: 光滑着色(0x1f242c),
      深衬材: 粗糙着色(0x111318),
      金属件: 金属着色(0x525866),
      饰边材: 粗糙着色(0x991b1b),
      光效材: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.98,
        roughness: 0.22,
      }),
      白热光芯: new THREE.MeshBasicMaterial({ color: 0xfecaca }),
      青光晕材: new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.35 }),
      蓝玻璃材: new THREE.MeshPhysicalMaterial({ color: 0x111318 }),
    };
  }

  构建() {
    this.模型组.clear();
    this.躯干 = new THREE.Group();
    this.躯干.name = `${this.名称}躯干`;
    this.骑乘枢 = new THREE.Group();
    this.上身枢 = new THREE.Group();
    this.头枢 = new THREE.Group();
    this.眼睑组 = [];
    this.发条枢 = new THREE.Group();
    this.肩左 = new THREE.Group();
    this.肩右 = new THREE.Group();
    this.肘左 = new THREE.Group();
    this.肘右 = new THREE.Group();
    this.腕左 = new THREE.Group();
    this.腕右 = new THREE.Group();
    this.腿左 = new THREE.Group();
    this.腿右 = new THREE.Group();
    this.膝左 = new THREE.Group();
    this.膝右 = new THREE.Group();
    this.踝左 = new THREE.Group();
    this.踝右 = new THREE.Group();
    this.粒子器 = null;
    this.光鞘集 = [];
    this.散架件列表 = [];
    this.坐姿高度偏 = 0;
    this.基础态已初始化 = false;
    this.步频平滑 = 0;
    this.眨眼计时 = 2.1;
    this.缩平.重置();

    this.模型组.add(this.躯干);
    this.躯干.add(this.骑乘枢, this.上身枢);

    const k = Number(this.参数.体格大小) || 1.0;
    const p = k * this.小兵体格比;

    const 浅木材 = new THREE.MeshStandardMaterial({
      map: 获取侏儒木纹(),
      roughness: 0.44,
      metalness: 0.04,
    });
    const 眼白材 = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const 黑瞳材 = 光滑着色(0x111827);
    const 高光白 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 配色 = this.阵营配色();

    if (this.阵营 === 'blue') {
      const 胯高 = (0.405 + this.坐姿高度偏) * p;
      this.上身枢.position.set(0, 胯高, 0);

      // 1. V形宽肩窄腰机甲胸腹（无圆柱桶躯干、无橡皮圈、无木偶发条）
      const 胸腹甲 = new THREE.Mesh(创建蓝兵V形胸腹几何(p), 配色.主甲材);
      胸腹甲.castShadow = true;
      this.上身枢.add(胸腹甲);

      const 胸甲片形 = new THREE.Shape();
      胸甲片形.moveTo(-0.165 * p, 0.085 * p);
      胸甲片形.lineTo(0, 0.105 * p);
      胸甲片形.lineTo(0.165 * p, 0.085 * p);
      胸甲片形.lineTo(0.112 * p, -0.075 * p);
      胸甲片形.lineTo(0, -0.105 * p);
      胸甲片形.lineTo(-0.112 * p, -0.075 * p);
      胸甲片形.closePath();
      const 胸盾板 = new THREE.Mesh(居中挤出(胸甲片形, 0.048 * p, 0.012 * p, 0.010 * p, 1), 配色.副甲材);
      胸盾板.position.set(0, 0.285 * p, 0.155 * p);
      胸盾板.rotation.x = -0.14;

      const 胸能量核 = new THREE.Mesh(new THREE.OctahedronGeometry(0.044 * p, 0), 配色.光效材);
      胸能量核.scale.set(1.05, 1.30, 0.55);
      胸能量核.position.set(0, 0.295 * p, 0.188 * p);

      const 腹甲分节 = new THREE.Mesh(创建圆角方体几何(0.16 * p, 0.12 * p, 0.045 * p, 0.010 * p, 2, 1), 配色.深衬材);
      腹甲分节.position.set(0, 0.135 * p, 0.095 * p);
      this.上身枢.add(胸盾板, 胸能量核, 腹甲分节);

      // 折角战术护领 + 倒梯形前腰裆甲与双侧斜髋甲裙
      const 护领形 = new THREE.Shape();
      护领形.moveTo(-0.13 * p, 0.035 * p);
      护领形.lineTo(0.13 * p, 0.035 * p);
      护领形.lineTo(0.09 * p, -0.03 * p);
      护领形.lineTo(-0.09 * p, -0.03 * p);
      护领形.closePath();
      const 后护领 = new THREE.Mesh(居中挤出(护领形, 0.036 * p, 0.008 * p, 0.008 * p, 1), 配色.副甲材);
      后护领.position.set(0, 0.405 * p, -0.092 * p);
      后护领.rotation.x = -0.25;

      const 髋裙形 = new THREE.Shape();
      髋裙形.moveTo(-0.055 * p, 0.045 * p);
      髋裙形.lineTo(0.055 * p, 0.045 * p);
      髋裙形.lineTo(0.035 * p, -0.085 * p);
      髋裙形.lineTo(0, -0.105 * p);
      髋裙形.lineTo(-0.035 * p, -0.085 * p);
      髋裙形.closePath();
      const 前腰盾 = new THREE.Mesh(居中挤出(髋裙形, 0.042 * p, 0.008 * p, 0.008 * p, 1), 配色.副甲材);
      前腰盾.position.set(0, 0.025 * p, 0.105 * p);
      前腰盾.rotation.x = -0.12;
      this.上身枢.add(后护领, 前腰盾);

      for (const sx of [-1, 1]) {
        const 侧腰甲 = new THREE.Mesh(居中挤出(髋裙形, 0.032 * p, 0.007 * p, 0.007 * p, 1), 配色.副甲材);
        侧腰甲.rotation.y = Math.PI / 2;
        侧腰甲.rotation.x = sx * 0.22;
        侧腰甲.position.set(sx * 0.148 * p, 0.028 * p, 0);
        this.上身枢.add(侧腰甲);
      }

      this.发条枢.visible = false;

      // 2. 全封闭蓝白机甲战术头（无人脸、无木头色、无呆滞眼珠）
      this.头枢.position.set(0, 0.405 * p, 0);
      this.头枢.add(构建蓝兵机甲战术头(p, 配色));
      this.上身枢.add(this.头枢);

      // 3. 三段棱角机甲武装手臂（无木质圆柱臂）
      const 上臂几 = 创建蓝兵流线甲肢几何(0.058 * p, 0.062 * p, 0.050 * p, 0.054 * p, 0.040 * p, 0.042 * p, 0.118 * p);
      const 前臂几 = 创建蓝兵流线甲肢几何(0.044 * p, 0.046 * p, 0.056 * p, 0.058 * p, 0.036 * p, 0.038 * p, 0.096 * p);
      const 臂甲片几 = 创建圆角方体几何(0.034 * p, 0.072 * p, 0.054 * p, 0.008 * p, 2, 1);
      const 拳甲几 = 创建圆角方体几何(0.074 * p, 0.064 * p, 0.078 * p, 0.016 * p, 3, 2);

      for (const [sx, 肩, 肘, 腕] of [
        [-1, this.肩左, this.肘左, this.腕左],
        [1, this.肩右, this.肘右, this.腕右],
      ] as const) {
        肩.position.set(sx * 0.258 * p, 0.315 * p, 0);
        const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * p, 10, 8), 配色.深衬材);
        const 上臂 = new THREE.Mesh(上臂几, 配色.深衬材);
        上臂.castShadow = true;
        const 臂护板 = new THREE.Mesh(臂甲片几, 配色.副甲材);
        臂护板.position.set(sx * 0.038 * p, -0.058 * p, 0);
        const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * p, 10, 8), 配色.金属件);
        肘球.position.y = -0.118 * p;
        肩.add(肩球, 上臂, 臂护板, 肘球);

        肘.position.set(0, -0.118 * p, 0);
        const 前臂 = new THREE.Mesh(前臂几, 配色.副甲材);
        前臂.castShadow = true;
        const 腕甲棱 = new THREE.Mesh(臂甲片几, 配色.主甲材);
        腕甲棱.scale.set(0.85, 0.95, 0.85);
        腕甲棱.position.set(sx * 0.034 * p, -0.052 * p, 0.008 * p);
        肘.add(前臂, 腕甲棱);

        腕.position.set(0, -0.098 * p, 0);
        const 腕球 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * p, 8, 8), 配色.金属件);
        const 拳甲 = new THREE.Mesh(拳甲几, 配色.深衬材);
        拳甲.position.set(0, -0.028 * p, 0.008 * p);
        const 指节甲 = new THREE.Mesh(创建圆角方体几何(0.068 * p, 0.026 * p, 0.046 * p, 0.007 * p, 2, 1), 配色.副甲材);
        指节甲.position.set(0, -0.026 * p, 0.032 * p);
        腕.add(腕球, 拳甲, 指节甲);

        肘.add(腕);
        肩.add(肘);
        this.上身枢.add(肩);
      }

      // 4. 三段棱角机甲战腿：健壮腿甲 + 菱形护膝 + 外扩胫甲 + 流线战靴（总长 0.405*p 精准接地）
      const 大腿几 = 创建蓝兵流线甲肢几何(0.076 * p, 0.082 * p, 0.066 * p, 0.072 * p, 0.048 * p, 0.050 * p, 0.170 * p);
      const 小腿几 = 创建蓝兵流线甲肢几何(0.054 * p, 0.058 * p, 0.068 * p, 0.076 * p, 0.042 * p, 0.048 * p, 0.145 * p);
      const 腿侧板几 = 创建圆角方体几何(0.028 * p, 0.115 * p, 0.072 * p, 0.008 * p, 2, 1);

      const 护膝形 = new THREE.Shape();
      护膝形.moveTo(0, 0.055 * p);
      护膝形.lineTo(0.042 * p, 0.01 * p);
      护膝形.lineTo(0.028 * p, -0.050 * p);
      护膝形.lineTo(0, -0.062 * p);
      护膝形.lineTo(-0.028 * p, -0.050 * p);
      护膝形.lineTo(-0.042 * p, 0.01 * p);
      护膝形.closePath();
      const 护膝几 = 居中挤出(护膝形, 0.034 * p, 0.007 * p, 0.007 * p, 1);

      const 靴形 = new THREE.Shape();
      靴形.moveTo(-0.072 * p, -0.045 * p);
      靴形.lineTo(0.125 * p, -0.045 * p);
      靴形.lineTo(0.105 * p, 0.012 * p);
      靴形.lineTo(0.045 * p, 0.042 * p);
      靴形.lineTo(-0.062 * p, 0.048 * p);
      靴形.closePath();
      const 靴几何 = 居中挤出(靴形, 0.092 * p, 0.014 * p, 0.012 * p, 2);
      靴几何.rotateY(-Math.PI / 2);

      for (const [sx, 腿, 膝, 踝] of [
        [-1, this.腿左, this.膝左, this.踝左],
        [1, this.腿右, this.膝右, this.踝右],
      ] as const) {
        腿.position.set(sx * 0.112 * p, 胯高, 0);
        const 大腿 = new THREE.Mesh(大腿几, 配色.深衬材);
        大腿.castShadow = true;
        const 腿外甲 = new THREE.Mesh(腿侧板几, 配色.副甲材);
        腿外甲.position.set(sx * 0.058 * p, -0.078 * p, 0);
        const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * p, 10, 8), 配色.金属件);
        膝球.position.y = -0.170 * p;
        腿.add(大腿, 腿外甲, 膝球);

        膝.position.set(0, -0.170 * p, 0);
        const 护膝 = new THREE.Mesh(护膝几, 配色.主甲材);
        护膝.position.set(0, 0.006 * p, 0.054 * p);
        const 膝灯 = new THREE.Mesh(new THREE.OctahedronGeometry(0.016 * p, 0), 配色.光效材);
        膝灯.position.set(0, 0.006 * p, 0.076 * p);
        const 小腿 = new THREE.Mesh(小腿几, 配色.副甲材);
        小腿.castShadow = true;
        const 小腿蓝脊 = new THREE.Mesh(腿侧板几, 配色.主甲材);
        小腿蓝脊.scale.set(0.8, 0.85, 0.72);
        小腿蓝脊.position.set(sx * 0.048 * p, -0.075 * p, -0.005 * p);
        膝.add(护膝, 膝灯, 小腿, 小腿蓝脊);

        踝.position.set(0, -0.145 * p, 0);
        const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.040 * p, 8, 8), 配色.金属件);
        const 战靴 = new THREE.Mesh(靴几何, 配色.主甲材);
        战靴.position.set(0, -0.031 * p, 0.016 * p);
        战靴.castShadow = true;
        const 靴尖白甲 = new THREE.Mesh(靴几何, 配色.副甲材);
        靴尖白甲.scale.set(0.84, 0.65, 0.56);
        靴尖白甲.position.set(0, -0.040 * p, 0.068 * p);
        踝.add(踝球, 战靴, 靴尖白甲);

        膝.add(踝);
        腿.add(膝);
        this.躯干.add(腿);
      }
    } else {
      const 胯高 = (0.38 + this.坐姿高度偏) * p;
      this.上身枢.position.set(0, 胯高, 0);

      // 车削曲面胸甲轮廓（收腰宽肩弧面）
      const 胸线 = [
        new THREE.Vector2(0.18 * p, 0.0),
        new THREE.Vector2(0.245 * p, 0.06 * p),
        new THREE.Vector2(0.215 * p, 0.18 * p),
        new THREE.Vector2(0.238 * p, 0.31 * p),
        new THREE.Vector2(0.195 * p, 0.37 * p),
        new THREE.Vector2(0.14 * p, 0.39 * p),
      ];
      const 胸肚 = new THREE.Mesh(new THREE.LatheGeometry(胸线, 18), 配色.主甲材);
      胸肚.castShadow = true;
      this.上身枢.add(胸肚);

      // 雕琢倒梯形护胸甲片
      const 胸片形 = new THREE.Shape();
      胸片形.moveTo(-0.14 * p, 0.10 * p);
      胸片形.lineTo(0.14 * p, 0.10 * p);
      胸片形.lineTo(0.095 * p, -0.10 * p);
      胸片形.lineTo(-0.095 * p, -0.10 * p);
      胸片形.closePath();
      const 胸甲块 = new THREE.Mesh(居中挤出(胸片形, 0.04 * p, 0.012 * p, 0.01 * p), 配色.副甲材);
      胸甲块.position.set(0, 0.25 * p, 0.21 * p);
      胸甲块.rotation.x = -0.08;
      const 胸徽核 = new THREE.Mesh(new THREE.OctahedronGeometry(0.045 * p, 0), 配色.主甲材);
      胸徽核.scale.set(1, 1.25, 0.55);
      胸徽核.position.set(0, 0.26 * p, 0.24 * p);
      this.上身枢.add(胸甲块, 胸徽核);

      const 领圈 = new THREE.Mesh(new THREE.TorusGeometry(0.175 * p, 0.036 * p, 8, 18), 配色.副甲材);
      领圈.rotation.x = Math.PI / 2;
      领圈.position.y = 0.37 * p;
      this.上身枢.add(领圈);

      const 腰带 = new THREE.Mesh(new THREE.TorusGeometry(0.228 * p, 0.036 * p, 8, 18), 配色.深衬材);
      腰带.rotation.x = Math.PI / 2;
      腰带.position.y = 0.08 * p;
      this.上身枢.add(腰带);

      // 背后机械齿轮基座 + 旋转小发条
      const 发条材 = 配色.副甲材;
      this.发条枢.position.set(0, 0.22 * p, -0.22 * p);
      const 轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * p, 0.026 * p, 0.12 * p, 8), 发条材);
      轴.rotation.x = Math.PI / 2;
      this.发条枢.add(轴);
      for (const sy of [-1, 1]) {
        const 环 = new THREE.Mesh(new THREE.TorusGeometry(0.060 * p, 0.017 * p, 8, 14), 发条材);
        环.position.set(0, sy * 0.062 * p, -0.06 * p);
        this.发条枢.add(环);
      }
      this.上身枢.add(this.发条枢);

      // 雕琢战士木头 + 可眨眼上眼睑（保持冷峻专注战士眉眼）
      this.头枢.position.set(0, 0.40 * p, 0);
      const 木头 = new THREE.Mesh(创建雕琢木头几何(p), 浅木材);
      木头.position.y = 0.21 * p;
      木头.castShadow = true;
      this.头枢.add(木头);

      for (const sx of [-1, 1]) {
        const 耳 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * p, 8, 8), 浅木材);
        耳.scale.set(0.60, 0.96, 0.82);
        耳.position.set(sx * 0.255 * p, 0.20 * p, 0);
        this.头枢.add(耳);

        const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * p, 10, 8), 眼白材);
        眼白.scale.set(1.05, 0.88, 0.60);
        眼白.position.set(sx * 0.102 * p, 0.224 * p, 0.218 * p);
        const 眼珠 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * p, 10, 8), 黑瞳材);
        眼珠.position.set(sx * 0.100 * p, 0.224 * p, 0.234 * p);
        const 闪 = new THREE.Mesh(new THREE.SphereGeometry(0.012 * p, 6, 6), 高光白);
        闪.position.set(sx * 0.090 * p, 0.238 * p, 0.260 * p);
        const 眼睑 = new THREE.Mesh(
          new THREE.SphereGeometry(0.050 * p, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
          浅木材
        );
        眼睑.scale.set(1.08, 0.92, 0.64);
        眼睑.position.set(sx * 0.102 * p, 0.224 * p, 0.219 * p);
        眼睑.rotation.x = -0.92;
        this.眼睑组.push(眼睑);

        const 剑眉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.012 * p, 0.065 * p, 4, 6), 配色.深衬材);
        剑眉.rotation.z = Math.PI / 2 + sx * 0.22;
        剑眉.position.set(sx * 0.105 * p, 0.268 * p, 0.236 * p);
        this.头枢.add(眼白, 眼珠, 闪, 眼睑, 剑眉);
      }

      this.头枢.add(构建红黑斯巴达头盔(p, 配色));
      this.上身枢.add(this.头枢);

      // 三段可弯折手臂：肩枢 -> 上臂+金属肘球 -> 肘枢 -> 前臂+护腕 -> 腕枢 -> 手掌指握块
      const 护腕线 = [
        new THREE.Vector2(0.046 * p, -0.048 * p),
        new THREE.Vector2(0.064 * p, 0.0),
        new THREE.Vector2(0.054 * p, 0.048 * p),
      ];
      const 护腕几何 = new THREE.LatheGeometry(护腕线, 12);
      const 握拳几 = 创建圆角方体几何(0.088 * p, 0.072 * p, 0.086 * p, 0.022 * p, 4, 2);

      for (const [sx, 肩, 肘, 腕] of [
        [-1, this.肩左, this.肘左, this.腕左],
        [1, this.肩右, this.肘右, this.腕右],
      ] as const) {
        肩.position.set(sx * 0.255 * p, 0.30 * p, 0);
        const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * p, 10, 8), 配色.副甲材);
        const 上臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.050 * p, 0.046 * p, 0.115 * p, 10), 浅木材);
        上臂.position.y = -0.062 * p;
        上臂.castShadow = true;
        const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.049 * p, 10, 8), 配色.金属件);
        肘球.position.y = -0.120 * p;
        肩.add(肩球, 上臂, 肘球);

        肘.position.set(0, -0.120 * p, 0);
        const 前臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * p, 0.043 * p, 0.085 * p, 10), 浅木材);
        前臂.position.y = -0.044 * p;
        前臂.castShadow = true;
        const 护腕 = new THREE.Mesh(护腕几何, 配色.副甲材);
        护腕.position.y = -0.058 * p;
        肘.add(前臂, 护腕);

        腕.position.set(0, -0.095 * p, 0);
        const 腕球 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * p, 8, 8), 配色.金属件);
        const 手掌 = new THREE.Mesh(握拳几, 浅木材);
        手掌.position.set(0, -0.032 * p, 0.008 * p);
        const 拇指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.017 * p, 0.032 * p, 4, 6), 浅木材);
        拇指.position.set(-sx * 0.038 * p, -0.025 * p, 0.032 * p);
        拇指.rotation.set(0.45, 0, sx * 0.35);
        腕.add(腕球, 手掌, 拇指);

        肘.add(腕);
        肩.add(肘);
        this.上身枢.add(肩);
      }

      // 三段可弯折双腿：髋枢 -> 大腿+膝球 -> 膝枢 -> 护膝+小腿 -> 踝枢 -> 战靴（总长 0.38*p 精准踩平地面）
      const 靴形 = new THREE.Shape();
      靴形.moveTo(-0.075 * p, -0.045 * p);
      靴形.lineTo(0.118 * p, -0.045 * p);
      靴形.quadraticCurveTo(0.136 * p, -0.008 * p, 0.082 * p, 0.038 * p);
      靴形.lineTo(-0.064 * p, 0.052 * p);
      靴形.closePath();
      const 靴几何 = 居中挤出(靴形, 0.102 * p, 0.015 * p, 0.014 * p, 2);
      靴几何.rotateY(-Math.PI / 2);

      const 护膝几 = 创建圆角方体几何(0.095 * p, 0.086 * p, 0.048 * p, 0.020 * p, 4, 2);

      for (const [sx, 腿, 膝, 踝] of [
        [-1, this.腿左, this.膝左, this.踝左],
        [1, this.腿右, this.膝右, this.踝右],
      ] as const) {
        腿.position.set(sx * 0.115 * p, 胯高, 0);
        const 大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.064 * p, 0.055 * p, 0.145 * p, 10), 配色.副甲材);
        大腿.position.y = -0.076 * p;
        大腿.castShadow = true;
        const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.054 * p, 10, 8), 配色.金属件);
        膝球.position.y = -0.155 * p;
        腿.add(大腿, 膝球);

        膝.position.set(0, -0.155 * p, 0);
        const 护膝 = new THREE.Mesh(护膝几, 配色.主甲材);
        护膝.position.set(0, 0.004 * p, 0.042 * p);
        const 小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * p, 0.046 * p, 0.125 * p, 10), 配色.副甲材);
        小腿.position.y = -0.066 * p;
        小腿.castShadow = true;
        const 靴边 = new THREE.Mesh(new THREE.TorusGeometry(0.060 * p, 0.013 * p, 6, 12), 配色.主甲材);
        靴边.rotation.x = Math.PI / 2;
        靴边.position.set(0, -0.112 * p, 0.008 * p);
        膝.add(护膝, 小腿, 靴边);

        踝.position.set(0, -0.135 * p, 0);
        const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.045 * p, 8, 8), 配色.金属件);
        const 战靴 = new THREE.Mesh(靴几何, 配色.深衬材);
        战靴.position.set(0, -0.032 * p, 0.016 * p);
        战靴.castShadow = true;
        踝.add(踝球, 战靴);

        膝.add(踝);
        腿.add(膝);
        this.躯干.add(腿);
      }
    }

    this.搭建兵种装备(k, p, 配色);

    const 尾点 = new THREE.Object3D();
    尾点.position.set(0, 0.35 * k, -0.35 * k);
    this.躯干.add(尾点);
    this.尾气挂点组 = [尾点];
  }

  protected abstract 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质): void;

  protected 注册散架件(
    对象: THREE.Object3D,
    落X: number,
    落Y: number,
    落Z: number,
    旋X: number,
    旋Y: number,
    旋Z: number,
    弹跳高 = 0.55,
    延迟 = 0.03,
    落时 = 0.64,
    弹长 = 0.18,
    缩至零 = false
  ) {
    _散架欧拉.set(旋X, 旋Y, 旋Z, 'YXZ');
    this.散架件列表.push({
      对象,
      初位: 对象.position.clone(),
      初旋: 对象.quaternion.clone(),
      初缩: 对象.scale.clone(),
      落点室位: new THREE.Vector3(落X, 落Y, 落Z),
      落点室旋: new THREE.Quaternion().setFromEuler(_散架欧拉),
      弹跳高,
      延迟,
      落时,
      弹长,
      缩至零,
    });
  }

  protected 归位散架件() {
    for (let i = 0; i < this.散架件列表.length; i++) {
      const 件 = this.散架件列表[i];
      件.对象.position.copy(件.初位);
      件.对象.quaternion.copy(件.初旋);
      件.对象.scale.copy(件.初缩);
      件.对象.visible = true;
    }
  }

  protected 更新散架动画(t: number, k: number) {
    if (this.散架件列表.length === 0) return;
    this.模型组.updateMatrixWorld(true);
    _散架逆模型矩阵.copy(this.模型组.matrixWorld).invert();

    for (let i = 0; i < this.散架件列表.length; i++) {
      const 件 = this.散架件列表[i];
      const 父 = 件.对象.parent;
      if (!父) continue;

      if (t <= 件.延迟) {
        件.对象.position.copy(件.初位);
        件.对象.quaternion.copy(件.初旋);
        件.对象.scale.copy(件.初缩);
        件.对象.visible = true;
        件.对象.updateMatrixWorld(true);
        continue;
      }

      const 飞长 = Math.max(0.14, 件.落时 - 件.延迟);
      const 总长 = 飞长 + Math.max(0.05, 件.弹长);
      const p飞 = Math.min(1, (t - 件.延迟) / 飞长);
      const p总 = Math.min(1, (t - 件.延迟) / 总长);
      const e = 1 - Math.pow(1 - p总, 2.15);

      let 弧高 = 0;
      if (t < 件.落时) {
        弧高 = Math.sin(p飞 * Math.PI) * 件.弹跳高 * k;
      } else if (t < 件.落时 + 件.弹长) {
        const b = (t - 件.落时) / 件.弹长;
        弧高 = Math.sin(b * Math.PI) * 件.弹跳高 * 0.24 * k;
      }

      _散架父相对矩阵.multiplyMatrices(_散架逆模型矩阵, 父.matrixWorld);
      _散架父相对矩阵.decompose(_散架父位, _散架父旋, _散架父缩);
      _散架父旋.normalize();
      _散架逆父矩阵.copy(_散架父相对矩阵).invert();

      _散架起室位.copy(件.初位).applyMatrix4(_散架父相对矩阵);
      _散架起室旋.copy(_散架父旋).multiply(件.初旋).normalize();

      _散架落室位.set(件.落点室位.x, 件.落点室位.y, 件.落点室位.z);
      _散架当室位.lerpVectors(_散架起室位, _散架落室位, e);
      _散架当室位.y += 弧高;
      _散架当室旋.slerpQuaternions(_散架起室旋, 件.落点室旋, e);

      件.对象.position.copy(_散架当室位).applyMatrix4(_散架逆父矩阵);
      _散架父旋逆.copy(_散架父旋).invert();
      件.对象.quaternion.copy(_散架父旋逆).multiply(_散架当室旋).normalize();

      if (件.缩至零) {
        const 余 = Math.max(0.001, 1 - p飞 * 1.45);
        件.对象.scale.copy(件.初缩).multiplyScalar(余);
        件.对象.visible = p飞 < 0.72;
      } else {
        件.对象.scale.copy(件.初缩);
        件.对象.visible = true;
      }
      件.对象.updateMatrixWorld(true);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是待机 = this.当前动作 === '待机';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是攻 =
      this.当前动作 === '普通攻击' ||
      this.当前动作 === '左攻击' ||
      this.当前动作 === '右攻击' ||
      this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走跑 =
      !是待机 &&
      !是攻 &&
      !是亡 &&
      !是舞 &&
      this.当前动作 !== '急停' &&
      this.当前动作 !== '眩晕' &&
      this.当前动作 !== '失控' &&
      this.当前动作 !== '吟唱' &&
      this.当前动作 !== '复活' &&
      (this.当前动作 === '行走' ||
        this.当前动作 === '左拐' ||
        this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' ||
        this.当前动作 === '中加速' ||
        this.当前动作 === '大加速' ||
        是倒车 ||
        Math.abs(惯.有效速度) > 1.0);

    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.78) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };

    const 目标频 = 是走跑 && !是亡 ? (this.当前动作 === '大加速' ? 13.0 : 是倒车 ? 9.5 : 10.6) * 活 : 0;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 10, dt);
    if (是走跑 && !是亡) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    if (!是亡) {
      this.发条枢.rotation.z = t * (是走跑 ? 9.0 : 3.2);
    } else {
      this.发条枢.rotation.z += dt * 3.2 * Math.max(0, 1 - 亡态.倒 * 1.15);
    }

    // 自然眨眼（死亡/受击闭眼）
    this.眨眼计时 -= dt;
    if (this.眨眼计时 < -0.14) {
      this.眨眼计时 = 2.0 + Math.sin(时间 * 1.9) * 0.8;
    }
    const 闭眼度 = 是亡 ? Math.min(1, 0.25 + 亡态.倒 * 0.8) : 重创.激活 ? 0.9 : this.眨眼计时 < 0 ? 1.0 : 0;
    const 睑角 = -0.92 + 闭眼度 * 1.08;
    for (let i = 0; i < this.眼睑组.length; i++) {
      this.眼睑组[i].rotation.x = 睑角;
    }

    const 相 = this.步态相;
    const 步 = Math.sin(相);
    const 余步 = Math.cos(相);
    const 迈左 = -余步;
    const 抬左 = Math.max(0, 步);
    const 迈右 = 余步;
    const 抬右 = Math.max(0, -步);
    const 双踏 = Math.pow(Math.abs(步), 0.85);

    let 攻抬 = 0;
    let 攻摆 = 0;
    let 攻冲 = 0;
    let 攻相 = 0;
    const 侧向 = this.当前动作 === '左攻击' ? 1 : this.当前动作 === '右攻击' ? -1 : 0;

    if (!是亡) {
      this.归位散架件();
    }
    this.骑乘枢.position.set(0, 0, 0);
    this.骑乘枢.rotation.set(0, 0, 0);

    if (是攻) {
      const 攻周期 = Math.max(0.2, this.获取攻击周期());
      攻相 = (t % 攻周期) / 攻周期;
      if (攻相 < 0.30) {
        const q = 攻相 / 0.30;
        攻摆 = -Math.sin(q * Math.PI * 0.5);
      } else if (攻相 < 0.52) {
        const q = (攻相 - 0.30) / 0.22;
        攻摆 = -1 + 2 * (1 - Math.pow(1 - q, 2.2));
      } else {
        const q = (攻相 - 0.52) / 0.48;
        攻摆 = Math.cos(q * Math.PI * 0.5);
      }
      攻冲 = 攻相 >= 0.28 && 攻相 <= 0.68 ? Math.sin(((攻相 - 0.28) / 0.40) * Math.PI) : 0;
      攻抬 = Math.max(0, Math.sin(攻相 * Math.PI));
    }

    const 目标: 小兵关节目标态 = {
      身Y: (是走跑 ? 双踏 * 0.055 : Math.sin(t * 2.8) * 0.014) * k,
      身Z: 0,
      身旋X: 是走跑 ? 0.08 : 0,
      身旋Y: 0,
      身旋Z: -惯.有效侧偏 * 0.22 + (是舞 ? Math.sin(t * 7.2) * 0.15 : 0),
      上身X: 是走跑 ? 0.06 : Math.sin(t * 2.8) * 0.02,
      上身Y: 是走跑 ? 余步 * 0.13 : Math.sin(t * 2.2) * 0.05,
      上身Z: 0,
      头X: Math.sin(t * 2.8) * 0.04,
      头Y: 是走跑 ? -余步 * 0.09 : Math.sin(t * 1.4) * 0.05,
      头Z: Math.cos(t * 2.0) * 0.03,
      左肩X: 0.04,
      左肩Y: 0,
      左肩Z: -0.06,
      左肘X: -0.30,
      左肘Y: 0,
      左肘Z: 0,
      左腕X: 0,
      左腕Y: 0,
      左腕Z: 0,
      右肩X: 0.04,
      右肩Y: 0,
      右肩Z: 0.06,
      右肘X: -0.30,
      右肘Y: 0,
      右肘Z: 0,
      右腕X: 0,
      右腕Y: 0,
      右腕Z: 0,
      左腿X: -0.05,
      左腿Y: 0,
      左腿Z: 0,
      左膝X: 0.12,
      左踝X: -0.07,
      右腿X: -0.05,
      右腿Y: 0,
      右腿Z: 0,
      右膝X: 0.12,
      右踝X: -0.07,
    };

    if (this.坐姿高度偏 !== 0) {
      目标.左腿X = -0.92;
      目标.左膝X = 1.05;
      目标.左踝X = -0.15;
      目标.右腿X = -0.92;
      目标.右膝X = 1.05;
      目标.右踝X = -0.15;
    } else if (是走跑) {
      // 标准三关节异步迈步：迈左腿(+迈左)时左膝抬屈，右臂同前摆(+右肩前swing)，绝不顺拐
      const 步幅 = 0.72;
      目标.左腿X = -迈左 * 步幅 - 抬左 * 0.18;
      目标.左膝X = 0.16 + 抬左 * 0.96 + Math.max(0, 余步) * 0.14;
      const 左地态 = 平滑阶跃(0.16, -0.05, 步);
      目标.左踝X = (0.24 * 抬左) * (1 - 左地态) + (-(目标.身旋X + 目标.左腿X + 目标.左膝X)) * 左地态;

      目标.右腿X = -迈右 * 步幅 - 抬右 * 0.18;
      目标.右膝X = 0.16 + 抬右 * 0.96 + Math.max(0, -余步) * 0.14;
      const 右地态 = 平滑阶跃(0.16, -0.05, -步);
      目标.右踝X = (0.24 * 抬右) * (1 - 右地态) + (-(目标.身旋X + 目标.右腿X + 目标.右膝X)) * 右地态;

      目标.左肩X = -余步 * 0.64;
      目标.左肘X = -0.28 - Math.max(0, 余步) * 0.44;
      目标.左腕X = -Math.max(0, 余步) * 0.14;

      目标.右肩X = 余步 * 0.64;
      目标.右肘X = -0.28 - Math.max(0, -余步) * 0.44;
      目标.右腕X = -Math.max(0, -余步) * 0.14;
    }

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      目标.身Y += (环境?.飞行高度 ?? 0.6) * k;
      if (this.坐姿高度偏 === 0) {
        目标.左膝X = 0.56;
        目标.左踝X = 0.24;
        目标.右膝X = 0.56;
        目标.右踝X = 0.24;
      }
      目标.左肘X = -0.62;
      目标.右肘X = -0.62;
    } else if (this.当前动作 === '庆祝') {
      const 跃 = Math.max(0, Math.sin(t * 7.4));
      目标.身Y += 跃 * 0.28 * k;
      目标.左肩X = -2.1 + Math.sin(t * 9) * 0.3;
      目标.右肩X = -2.1 - Math.sin(t * 9) * 0.3;
      目标.左肘X = -0.35;
      目标.右肘X = -0.35;
      if (this.坐姿高度偏 === 0) {
        目标.左膝X = 0.20 + 跃 * 0.52;
        目标.右膝X = 0.20 + 跃 * 0.52;
      }
    } else if (是舞) {
      const 舞 = Math.sin(t * 7.2);
      目标.左肩X = -1.6 + 舞 * 0.45;
      目标.右肩X = -1.6 - 舞 * 0.45;
      目标.左肘X = -0.75 + 舞 * 0.35;
      目标.右肘X = -0.75 - 舞 * 0.35;
      if (this.坐姿高度偏 === 0) {
        目标.左膝X = 0.24 + Math.max(0, 舞) * 0.48;
        目标.右膝X = 0.24 + Math.max(0, -舞) * 0.48;
      }
    } else if (this.当前动作 === '急停') {
      目标.身Y = -0.06 * k;
      目标.身旋X = -0.14;
      if (this.坐姿高度偏 === 0) {
        目标.左腿X = -0.36;
        目标.左膝X = 0.72;
        目标.左踝X = -(目标.身旋X + 目标.左腿X + 目标.左膝X);
        目标.右腿X = -0.36;
        目标.右膝X = 0.72;
        目标.右踝X = -(目标.身旋X + 目标.右腿X + 目标.右膝X);
      }
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      目标.身旋Z = Math.sin(t * 9.0) * 0.28;
      目标.头Z = -Math.sin(t * 9.0) * 0.24;
      目标.左肩Z = -0.42;
      目标.右肩Z = 0.42;
      目标.左肘X = -0.58;
      目标.右肘X = -0.58;
    } else if (是亡) {
      if (this.id === 'npc_blue_gunship') {
        目标.身旋X = -0.10 * 亡态.蓄 + 0.16 * 亡态.终倒 + Math.sin(t * 26) * 0.05 * 亡态.蓄;
        目标.身旋Z = -0.12 * 亡态.蓄 + 0.44 * 亡态.终倒 + Math.cos(t * 22) * 0.06 * 亡态.蓄;
        目标.身Y = (0.03 * 亡态.蓄 - 0.14 * 亡态.终倒 + 0.03 * 亡态.弹) * k;
      } else if (this.id === 'npc_red_ballista') {
        目标.身旋X = -0.09 * 亡态.蓄 + 0.22 * 亡态.终倒;
        目标.身旋Z = -0.07 * 亡态.蓄 + 0.26 * 亡态.终倒;
        目标.身Y = (0.02 * 亡态.蓄 - 0.06 * 亡态.终倒 + 0.03 * 亡态.弹) * k;
      } else if (this.id === 'npc_blue_gundam') {
        目标.身旋X = 0.06 * 亡态.蓄 - 1.36 * 亡态.终倒;
        目标.身旋Z = 0.12 * 亡态.终倒;
        目标.身Y = (-0.02 * 亡态.蓄 + 0.20 * 亡态.终倒 + 0.04 * 亡态.弹) * k;
        目标.身Z = -0.04 * 亡态.蓄 * k;
      } else {
        目标.身旋X = 0.14 * 亡态.蓄 - 1.45 * 亡态.终倒;
        目标.身旋Z = 0.16 * 亡态.终倒;
        目标.身Y = (-0.04 * 亡态.蓄 + 0.18 * 亡态.终倒 + 0.05 * 亡态.弹) * k;
        目标.身Z = -0.08 * 亡态.蓄 * k;
      }
      目标.上身X = 0.14 * 亡态.蓄 + 0.12 * 亡态.终倒;
      目标.上身Y = 0.18 * 亡态.终倒;
      目标.头X = 0.24 * 亡态.蓄 + 0.18 * 亡态.终倒;
      目标.头Y = 0.22 * 亡态.终倒;
      目标.头Z = 0.12 * 亡态.终倒;
      目标.左肩X = -0.62 * 亡态.蓄 + 0.22 * 亡态.终倒;
      目标.左肩Z = -0.78 * 亡态.终倒;
      目标.左肘X = -0.82 * 亡态.蓄 - 0.24 * 亡态.终倒;
      目标.右肩X = -0.62 * 亡态.蓄 + 0.22 * 亡态.终倒;
      目标.右肩Z = 0.78 * 亡态.终倒;
      目标.右肘X = -0.82 * 亡态.蓄 - 0.24 * 亡态.终倒;
      if (this.坐姿高度偏 === 0) {
        const un = 1 - 亡态.倒;
        目标.左腿X = -0.44 * 亡态.蓄 * un + 0.16 * 亡态.终倒;
        目标.左膝X = 0.88 * 亡态.蓄 * un + 0.22 * 亡态.终倒;
        目标.右腿X = -0.32 * 亡态.蓄 * un - 0.12 * 亡态.终倒;
        目标.右膝X = 0.68 * 亡态.蓄 * un + 0.18 * 亡态.终倒;
      }
    }

    if (是攻 && !this.覆写攻击身姿) {
      const 蓄 = Math.max(0, -攻摆);
      const 击 = Math.max(0, 攻摆);
      目标.身Y += (攻摆 < 0 ? -0.04 * 蓄 : 0.04 * 攻冲) * k;
      目标.身Z = (攻摆 < 0 ? -0.05 * 蓄 : 0.12 * 攻冲) * k;
      目标.上身X = -0.16 * 蓄 + 0.26 * 击;
      目标.上身Y = 0.38 * 蓄 - 0.42 * 击 + 侧向 * 0.32 * 击;
      目标.左肩X = -0.75 * 蓄 + 0.42 * 击;
      目标.左肘X = -0.85 * 蓄 - 0.35 * 击;
      目标.右肩X = -0.55 - 1.55 * 蓄 + 1.35 * 击;
      目标.右肩Z = 0.28 * 蓄 - 0.32 * 击;
      目标.右肘X = -1.15 * 蓄 - 0.16 * 击;
      目标.右腕X = -0.36 * 蓄 + 0.48 * 击;
      if (this.坐姿高度偏 === 0) {
        目标.左腿X = -0.38 * 攻冲 + 0.18 * 蓄;
        目标.左膝X = 0.16 + 0.56 * 攻冲 + 0.30 * 蓄;
        目标.左踝X = -(目标.身旋X + 目标.左腿X + 目标.左膝X);
        目标.右腿X = 0.36 * 攻冲 - 0.16 * 蓄;
        目标.右膝X = 0.16 + 0.26 * 攻冲 + 0.32 * 蓄;
        目标.右踝X = -(目标.身旋X + 目标.右腿X + 目标.右膝X);
      }
    }

    // 允许子类写入特定兵种目标姿态（所有标准关节均享受统一阻尼平滑）
    this.调整兵种目标姿态(目标, t, dt, k, 是走跑, 步, 余步, 攻抬, 是攻, 攻摆, 攻冲, 攻相);

    if (重创.激活) {
      目标.身旋Z += -重创.推向 * 0.36 * 重创.包络;
    }

    const 率 = 是亡 ? 26 : 是攻 ? 18 : 是走跑 ? 15 : 9;
    const f = this.基础态已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.基础态已初始化 = true;
    const s = this.基础姿态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    s.身Y = 混(s.身Y, 目标.身Y);
    s.身Z = 混(s.身Z, 目标.身Z);
    s.身旋X = 混(s.身旋X, 目标.身旋X);
    s.身旋Y = 混(s.身旋Y, 目标.身旋Y);
    s.身旋Z = 混(s.身旋Z, 目标.身旋Z);
    s.上身X = 混(s.上身X, 目标.上身X);
    s.上身Y = 混(s.上身Y, 目标.上身Y);
    s.上身Z = 混(s.上身Z, 目标.上身Z);
    s.头X = 混(s.头X, 目标.头X);
    s.头Y = 混(s.头Y, 目标.头Y);
    s.头Z = 混(s.头Z, 目标.头Z);

    s.左肩X = 混(s.左肩X, 目标.左肩X);
    s.左肩Y = 混(s.左肩Y, 目标.左肩Y);
    s.左肩Z = 混(s.左肩Z, 目标.左肩Z);
    s.左肘X = 混(s.左肘X, 目标.左肘X);
    s.左肘Y = 混(s.左肘Y, 目标.左肘Y);
    s.左肘Z = 混(s.左肘Z, 目标.左肘Z);
    s.左腕X = 混(s.左腕X, 目标.左腕X);
    s.左腕Y = 混(s.左腕Y, 目标.左腕Y);
    s.左腕Z = 混(s.左腕Z, 目标.左腕Z);

    s.右肩X = 混(s.右肩X, 目标.右肩X);
    s.右肩Y = 混(s.右肩Y, 目标.右肩Y);
    s.右肩Z = 混(s.右肩Z, 目标.右肩Z);
    s.右肘X = 混(s.右肘X, 目标.右肘X);
    s.右肘Y = 混(s.右肘Y, 目标.右肘Y);
    s.右肘Z = 混(s.右肘Z, 目标.右肘Z);
    s.右腕X = 混(s.右腕X, 目标.右腕X);
    s.右腕Y = 混(s.右腕Y, 目标.右腕Y);
    s.右腕Z = 混(s.右腕Z, 目标.右腕Z);

    s.左腿X = 混(s.左腿X, 目标.左腿X);
    s.左腿Y = 混(s.左腿Y, 目标.左腿Y);
    s.左腿Z = 混(s.左腿Z, 目标.左腿Z);
    s.左膝X = 混(s.左膝X, 目标.左膝X);
    s.左踝X = 混(s.左踝X, 目标.左踝X);

    s.右腿X = 混(s.右腿X, 目标.右腿X);
    s.右腿Y = 混(s.右腿Y, 目标.右腿Y);
    s.右腿Z = 混(s.右腿Z, 目标.右腿Z);
    s.右膝X = 混(s.右膝X, 目标.右膝X);
    s.右踝X = 混(s.右踝X, 目标.右踝X);

    this.躯干.position.set(0, s.身Y, s.身Z);
    this.躯干.rotation.set(s.身旋X, s.身旋Y, s.身旋Z);
    if (重创.激活) {
      this.缩平.步进应用(this.躯干, 1 + 0.18 * 重创.扁压, 1 - 0.24 * 重创.扁压, 1 + 0.18 * 重创.扁压, 22, dt);
    } else {
      this.缩平.步进应用(this.躯干, 1, 1, 1, 14, dt);
    }

    this.上身枢.rotation.set(s.上身X, s.上身Y, s.上身Z);
    this.头枢.rotation.set(s.头X, s.头Y, s.头Z);

    this.肩左.rotation.set(s.左肩X, s.左肩Y, s.左肩Z);
    this.肘左.rotation.set(s.左肘X, s.左肘Y, s.左肘Z);
    this.腕左.rotation.set(s.左腕X, s.左腕Y, s.左腕Z);

    this.肩右.rotation.set(s.右肩X, s.右肩Y, s.右肩Z);
    this.肘右.rotation.set(s.右肘X, s.右肘Y, s.右肘Z);
    this.腕右.rotation.set(s.右腕X, s.右腕Y, s.右腕Z);

    this.腿左.rotation.set(s.左腿X, s.左腿Y, s.左腿Z);
    this.膝左.rotation.x = s.左膝X;
    this.踝左.rotation.x = s.左踝X;

    this.腿右.rotation.set(s.右腿X, s.右腿Y, s.右腿Z);
    this.膝右.rotation.x = s.右膝X;
    this.踝右.rotation.x = s.右踝X;

    for (let i = 0; i < this.光鞘集.length; i++) {
      const pulse = 是亡
        ? Math.max(0.05, 0.92 * (1 - 亡态.倒))
        : 0.92 + Math.sin(t * 14 + i) * 0.12;
      this.光鞘集[i].scale.set(pulse, 是亡 ? Math.max(0.02, 1 - 亡态.倒) : 1, pulse);
      this.光鞘集[i].visible = !是亡 || 亡态.倒 < 0.92;
    }
    this.更新兵种动效(t, k, 是走跑, 步, 攻抬, 是攻, 攻摆, 攻冲, 攻相, dt, 余步);
    if (this.粒子器) {
      const 活跃 = 是亡 ? Math.max(0, 1 - 亡态.倒) : 是走跑 ? 1.45 : 1.0;
      this.粒子器.更新(t, 活跃);
      this.粒子器.点云.visible = !是亡 || 亡态.倒 < 0.95;
      this.粒子器.晶组.visible = !是亡 || 亡态.倒 < 0.95;
    }
    if (是亡) {
      this.更新散架动画(t, k);
    }
  }

  protected 调整兵种目标姿态(
    _目标: 小兵关节目标态,
    _t: number,
    _dt: number,
    _k: number,
    _走: boolean,
    _步: number,
    _余步: number,
    _攻抬: number,
    _是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    _攻相 = 0
  ) {}

  protected 更新兵种动效(
    _t: number,
    _k: number,
    _走: boolean,
    _步: number,
    _攻抬: number,
    _是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    _攻相 = 0,
    _dt = 0.016,
    _余步 = 0
  ) {}
}

// ---------- 蓝色套装（蓝白配色 + V形玻璃眼镜 + 雕琢流线结构 + 蓝光粒子） ----------

// 1. 蓝高达战士（流线曲面机甲，全分段肘膝腰腕关节，彻底摆脱纸箱方盒堆砌与僵直挥砍）
export class 蓝高达战士模型 extends 木娃娃侏儒小兵基类 {
  private 机甲腰胸枢!: THREE.Group;
  private 高达冠枢!: THREE.Group;
  private 左翼枢!: THREE.Group;
  private 右翼枢!: THREE.Group;
  private 机甲腿左!: THREE.Group;
  private 机甲腿右!: THREE.Group;
  private 机甲膝左!: THREE.Group;
  private 机甲膝右!: THREE.Group;
  private 机甲踝左!: THREE.Group;
  private 机甲踝右!: THREE.Group;
  private 机甲臂左!: THREE.Group;
  private 机甲臂右!: THREE.Group;
  private 机甲肘左!: THREE.Group;
  private 机甲肘右!: THREE.Group;
  private 光剑腕枢!: THREE.Group;
  private 左操纵杆!: THREE.Group;
  private 右操纵杆!: THREE.Group;
  private 机甲态初始化 = false;
  private 机甲态 = {
    机Y: 0,
    机Z: 0,
    胯RX: 0,
    胯RY: 0,
    腰RX: 0,
    腰RY: 0,
    腰RZ: 0,
    冠RX: 0,
    冠RY: 0,
    冠RZ: 0,
    翼展: 0.06,
    腿LX: -0.06,
    腿LZ: 0,
    膝LX: 0.14,
    踝LX: -0.08,
    腿RX: -0.06,
    腿RZ: 0,
    膝RX: 0.14,
    踝RX: -0.08,
    左臂X: -0.26,
    左臂Z: -0.12,
    左肘X: -0.46,
    右臂X: -0.32,
    右臂Y: 0,
    右臂Z: 0.16,
    右肘X: -0.52,
    剑腕X: 0,
    剑腕Z: 0,
    扭杆: 0,
  };

  constructor() {
    super('npc_blue_gundam', '蓝高达战士', 'blue', 2.12, 0.84);
    this.覆写攻击身姿 = true;
  }

  protected 获取攻击周期(): number {
    return 0.80;
  }

  protected 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质) {
    this.机甲腰胸枢 = new THREE.Group();
    this.高达冠枢 = new THREE.Group();
    this.左翼枢 = new THREE.Group();
    this.右翼枢 = new THREE.Group();
    this.机甲腿左 = new THREE.Group();
    this.机甲腿右 = new THREE.Group();
    this.机甲膝左 = new THREE.Group();
    this.机甲膝右 = new THREE.Group();
    this.机甲踝左 = new THREE.Group();
    this.机甲踝右 = new THREE.Group();
    this.机甲臂左 = new THREE.Group();
    this.机甲臂右 = new THREE.Group();
    this.机甲肘左 = new THREE.Group();
    this.机甲肘右 = new THREE.Group();
    this.光剑腕枢 = new THREE.Group();
    this.左操纵杆 = new THREE.Group();
    this.右操纵杆 = new THREE.Group();
    this.机甲态初始化 = false;

    this.坐姿高度偏 = 0.74;
    this.上身枢.position.set(0, 0.99 * k, 0.04 * k);
    this.腿左.visible = false;
    this.腿右.visible = false;
    this.发条枢.visible = false;

    const m = 1.46 * k;

    // 腰胯旋转枢（上半身以腰线为中心扭转前倾，不连带双腿一起硬转）
    this.机甲腰胸枢.position.set(0, 0.62 * m, 0);
    const 胸坐标归位 = new THREE.Group();
    胸坐标归位.position.set(0, -0.62 * m, 0);
    this.机甲腰胸枢.add(胸坐标归位);
    this.骑乘枢.add(this.机甲腰胸枢);
    胸坐标归位.add(this.上身枢);

    // 驾驶舱双操纵杆（挂在座舱内，驾驶员曲肘握拳同步推拉）
    for (const [sx, 杆枢] of [
      [-1, this.左操纵杆],
      [1, this.右操纵杆],
    ] as const) {
      杆枢.position.set(sx * 0.245 * p, 0.99 * k + 0.08 * p, 0.04 * k + 0.145 * p);
      const 摇杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * p, 0.018 * p, 0.13 * p, 8), 配色.金属件);
      摇杆.position.set(0, 0.055 * p, 0);
      const 杆球 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * p, 8, 8), 配色.光效材);
      杆球.position.set(0, 0.115 * p, 0);
      杆枢.add(摇杆, 杆球);
      胸坐标归位.add(杆枢);
    }

    // 1. 流线腰胯 + 斜角前裆盾 + 展翼裙甲（全曲边斜角挤出）
    const 胯腰线 = [
      new THREE.Vector2(0.18 * m, 0.44 * m),
      new THREE.Vector2(0.26 * m, 0.54 * m),
      new THREE.Vector2(0.22 * m, 0.64 * m),
    ];
    const 腰胯 = new THREE.Mesh(new THREE.LatheGeometry(胯腰线, 12), 配色.深衬材);
    const 裆盾形 = new THREE.Shape();
    裆盾形.moveTo(-0.08 * m, 0.11 * m);
    裆盾形.lineTo(0.08 * m, 0.11 * m);
    裆盾形.lineTo(0.055 * m, -0.12 * m);
    裆盾形.lineTo(0, -0.16 * m);
    裆盾形.lineTo(-0.055 * m, -0.12 * m);
    裆盾形.closePath();
    const 前裆甲 = new THREE.Mesh(居中挤出(裆盾形, 0.10 * m, 0.015 * m, 0.014 * m), 配色.副甲材);
    前裆甲.position.set(0, -0.01 * m, -0.02 * m);
    const 裆光徽 = new THREE.Mesh(new THREE.OctahedronGeometry(0.042 * m, 0), 配色.光效材);
    裆光徽.scale.set(0.9, 1.3, 0.5);
    裆光徽.position.set(0, 0.01 * m, 0.04 * m);
    const 前裆甲组 = new THREE.Group();
    前裆甲组.position.set(0, 0.55 * m, 0.19 * m);
    前裆甲组.add(前裆甲, 裆光徽);
    this.骑乘枢.add(腰胯, 前裆甲组);
    this.注册散架件(前裆甲组, 0.06 * m, 0.15 * m, 0.92 * m, -1.48, 0.25, 0.12, 0.58 * m, 0.05, 0.66, 0.18);

    const 裙形 = new THREE.Shape();
    裙形.moveTo(-0.11 * m, 0.10 * m);
    裙形.lineTo(0.11 * m, 0.10 * m);
    裙形.lineTo(0.15 * m, -0.12 * m);
    裙形.lineTo(-0.14 * m, -0.10 * m);
    裙形.closePath();
    const 裙几何 = 居中挤出(裙形, 0.048 * m, 0.012 * m, 0.012 * m);
    for (const sx of [-1, 1]) {
      const 侧裙组 = new THREE.Group();
      侧裙组.position.set(sx * 0.245 * m, 0.48 * m, 0);
      const 侧裙 = new THREE.Mesh(裙几何, 配色.副甲材);
      侧裙.rotation.y = Math.PI / 2;
      侧裙.rotation.x = sx * 0.18;
      侧裙.position.set(-sx * 0.005 * m, 0.03 * m, 0);
      const 蓝饰缘 = new THREE.Mesh(裙几何, 配色.主甲材);
      蓝饰缘.scale.set(0.75, 0.35, 1.15);
      蓝饰缘.rotation.y = Math.PI / 2;
      蓝饰缘.rotation.x = sx * 0.18;
      蓝饰缘.position.set(sx * 0.005 * m, -0.04 * m, 0);
      侧裙组.add(侧裙, 蓝饰缘);
      this.骑乘枢.add(侧裙组);
      this.注册散架件(
        侧裙组,
        sx * 0.72 * m,
        0.06 * m,
        0.16 * m,
        0.22,
        sx * 0.55,
        sx * 1.48,
        0.48 * m,
        0.04,
        0.60,
        0.16
      );
    }

    // 2. 流线装甲机甲双腿（大腿 -> 可弯曲膝关节枢 -> 膝盾与小腿战靴）
    const 大腿几 = 创建高达机甲腿甲几何(0.24 * m, 0.095 * m, 0.082 * m, 12);
    const 小腿几 = 创建高达机甲腿甲几何(0.27 * m, 0.088 * m, 0.125 * m, 12);

    const 膝盾形 = new THREE.Shape();
    膝盾形.moveTo(0, 0.11 * m);
    膝盾形.lineTo(0.075 * m, 0.02 * m);
    膝盾形.lineTo(0.055 * m, -0.09 * m);
    膝盾形.lineTo(0, -0.12 * m);
    膝盾形.lineTo(-0.055 * m, -0.09 * m);
    膝盾形.lineTo(-0.075 * m, 0.02 * m);
    膝盾形.closePath();
    const 膝盾几 = 居中挤出(膝盾形, 0.06 * m, 0.014 * m, 0.012 * m);

    const 战靴形 = new THREE.Shape();
    战靴形.moveTo(-0.14 * m, -0.05 * m);
    战靴形.lineTo(0.20 * m, -0.05 * m);
    战靴形.quadraticCurveTo(0.23 * m, 0.0, 0.12 * m, 0.048 * m);
    战靴形.lineTo(-0.11 * m, 0.075 * m);
    战靴形.closePath();
    const 战靴几 = 居中挤出(战靴形, 0.16 * m, 0.018 * m, 0.016 * m, 2);
    战靴几.rotateY(-Math.PI / 2);

    for (const [sx, 腿枢, 膝枢, 踝枢] of [
      [-1, this.机甲腿左, this.机甲膝左, this.机甲踝左],
      [1, this.机甲腿右, this.机甲膝右, this.机甲踝右],
    ] as const) {
      腿枢.position.set(sx * 0.21 * m, 0.54 * m, 0);
      const 大腿 = new THREE.Mesh(大腿几, 配色.副甲材);
      const 关节球 = new THREE.Mesh(new THREE.SphereGeometry(0.078 * m, 12, 10), 配色.金属件);
      关节球.position.y = -0.23 * m;
      腿枢.add(大腿, 关节球);

      膝枢.position.set(0, -0.23 * m, 0);
      膝枢.rotation.x = 0.16;
      const 膝盾组 = new THREE.Group();
      膝盾组.position.set(0, 0, 0.11 * m);
      const 膝盾 = new THREE.Mesh(膝盾几, 配色.主甲材);
      膝盾.position.set(0, 0, -0.015 * m);
      const 膝光条 = new THREE.Mesh(new THREE.OctahedronGeometry(0.032 * m, 0), 配色.光效材);
      膝光条.scale.set(0.8, 1.4, 0.5);
      膝光条.position.set(0, 0, 0.025 * m);
      膝盾组.add(膝盾, 膝光条);

      const 小腿甲 = new THREE.Mesh(小腿几, 配色.副甲材);
      小腿甲.castShadow = true;
      const 护踝 = new THREE.Mesh(new THREE.TorusGeometry(0.105 * m, 0.028 * m, 8, 14), 配色.主甲材);
      护踝.rotation.x = Math.PI / 2;
      护踝.position.set(0, -0.22 * m, 0.01 * m);
      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * m, 10, 8), 配色.金属件);
      踝球.position.set(0, -0.24 * m, 0);
      膝枢.add(膝盾组, 小腿甲, 护踝, 踝球);

      踝枢.position.set(0, -0.24 * m, 0);
      const 机甲靴 = new THREE.Mesh(战靴几, 配色.主甲材);
      机甲靴.position.set(0, -0.02 * m, 0.02 * m);
      机甲靴.castShadow = true;
      const 靴白尖 = new THREE.Mesh(战靴几, 配色.副甲材);
      靴白尖.scale.set(0.76, 0.68, 0.55);
      靴白尖.position.set(0, -0.035 * m, 0.11 * m);
      踝枢.add(机甲靴, 靴白尖);
      膝枢.add(踝枢);
      腿枢.add(膝枢);
      this.骑乘枢.add(腿枢);
      this.注册散架件(
        膝枢,
        sx * 0.48 * m,
        0.24 * m,
        0.72 * m,
        -Math.PI * 0.48,
        sx * 0.42,
        sx * 0.22,
        0.44 * m,
        0.04,
        0.64,
        0.18
      );
      this.注册散架件(
        膝盾组,
        sx * 0.66 * m,
        0.09 * m,
        1.04 * m,
        -1.52,
        sx * 0.55,
        sx * 0.15,
        0.64 * m,
        0.05,
        0.72,
        0.18
      );
    }

    // 3. 雕琢斜面高达胸舱（挂在机甲腰胸枢下随腰扭转）
    const 胸剖形 = new THREE.Shape();
    胸剖形.moveTo(-0.22 * m, -0.10 * m);
    胸剖形.lineTo(0.24 * m, -0.10 * m);
    胸剖形.lineTo(0.30 * m, 0.06 * m);
    胸剖形.lineTo(0.18 * m, 0.14 * m);
    胸剖形.lineTo(-0.20 * m, 0.16 * m);
    胸剖形.closePath();
    const 胸主壳 = new THREE.Mesh(居中挤出(胸剖形, 0.44 * m, 0.026 * m, 0.022 * m, 2), 配色.主甲材);
    胸主壳.rotation.y = -Math.PI / 2;
    胸主壳.position.set(0, 0.69 * m, 0);
    胸主壳.castShadow = true;
    胸坐标归位.add(胸主壳);

    // 环绕胸舱前方与两侧的流线洁白护胸围栏
    const 护栏曲 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24 * m, 0.01 * m, -0.14 * m),
      new THREE.Vector3(-0.20 * m, 0.0, 0.06 * m),
      new THREE.Vector3(0, -0.03 * m, 0.12 * m),
      new THREE.Vector3(0.20 * m, 0.0, 0.06 * m),
      new THREE.Vector3(0.24 * m, 0.01 * m, -0.14 * m),
    ]);
    const 护栏 = new THREE.Mesh(new THREE.TubeGeometry(护栏曲, 20, 0.042 * m, 8, false), 配色.副甲材);
    护栏.position.set(0, 0.80 * m, 0.18 * m);
    const 胸能源核 = new THREE.Mesh(new THREE.OctahedronGeometry(0.072 * m, 0), 配色.光效材);
    胸能源核.scale.set(1.15, 1.15, 0.55);
    胸能源核.position.set(0, 0.77 * m, 0.31 * m);
    const 仪表屏 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * m, 0.18 * m, 0.08 * m, 14, 1, true, -Math.PI * 0.35, Math.PI * 0.70),
      配色.蓝玻璃材
    );
    仪表屏.position.set(0, 0.86 * m, 0.08 * m);
    胸坐标归位.add(护栏, 胸能源核, 仪表屏);
    this.注册散架件(护栏, -0.34 * m, 0.14 * m, 0.64 * m, 0.08, -0.64, 0.08, 0.74 * m, 0.03, 0.66, 0.18);
    this.注册散架件(胸能源核, 0.24 * m, 0.11 * m, 0.96 * m, 0.8, 0.5, 0.4, 0.72 * m, 0.04, 0.68, 0.16);

    // 两侧斜向胸甲推进气口
    const 气口形 = new THREE.Shape();
    气口形.moveTo(-0.06 * m, 0.05 * m);
    气口形.lineTo(0.07 * m, 0.07 * m);
    气口形.lineTo(0.05 * m, -0.06 * m);
    气口形.lineTo(-0.06 * m, -0.04 * m);
    气口形.closePath();
    const 气口几 = 居中挤出(气口形, 0.045 * m, 0.010 * m, 0.008 * m);
    for (const sx of [-1, 1]) {
      const 气口 = new THREE.Mesh(气口几, 配色.副甲材);
      气口.position.set(sx * 0.17 * m, 0.76 * m, 0.27 * m);
      气口.rotation.y = sx * 0.26;
      const 气光 = new THREE.Mesh(new THREE.OctahedronGeometry(0.032 * m, 0), 配色.光效材);
      气光.scale.set(1.2, 0.7, 0.5);
      气光.position.set(sx * 0.18 * m, 0.76 * m, 0.30 * m);
      胸坐标归位.add(气口, 气光);
    }

    // 4. 雕琢驾驶舱后护盾冠 + 可转动高达顶盔 + 锋利飞翼V字天线 + 可扇动飞翼背包
    const 背甲形 = new THREE.Shape();
    背甲形.moveTo(-0.10 * m, -0.22 * m);
    背甲形.lineTo(0.12 * m, -0.18 * m);
    背甲形.lineTo(0.06 * m, 0.26 * m);
    背甲形.lineTo(-0.14 * m, 0.22 * m);
    背甲形.closePath();
    const 后舱壁 = new THREE.Mesh(居中挤出(背甲形, 0.44 * m, 0.022 * m, 0.02 * m), 配色.主甲材);
    后舱壁.rotation.y = -Math.PI / 2;
    后舱壁.position.set(0, 0.96 * m, -0.23 * m);
    后舱壁.castShadow = true;
    胸坐标归位.add(后舱壁);

    this.高达冠枢.position.set(0, 1.29 * m, -0.06 * m);
    const 顶盔形 = new THREE.Shape();
    顶盔形.moveTo(-0.26 * m, -0.02 * m);
    顶盔形.quadraticCurveTo(-0.22 * m, 0.14 * m, 0, 0.18 * m);
    顶盔形.quadraticCurveTo(0.22 * m, 0.14 * m, 0.26 * m, -0.02 * m);
    顶盔形.lineTo(0.18 * m, -0.06 * m);
    顶盔形.lineTo(-0.18 * m, -0.06 * m);
    顶盔形.closePath();
    const 顶篷护盔 = new THREE.Mesh(居中挤出(顶盔形, 0.28 * m, 0.018 * m, 0.016 * m), 配色.副甲材);
    顶篷护盔.position.set(0, 0, -0.02 * m);

    const 额冠几 = new THREE.ConeGeometry(0.10 * m, 0.32 * m, 6);
    额冠几.rotateX(Math.PI / 2);
    const 蓝顶冠 = new THREE.Mesh(额冠几, 配色.主甲材);
    蓝顶冠.position.set(0, 0.12 * m, 0.02 * m);
    const 额光 = new THREE.Mesh(new THREE.OctahedronGeometry(0.052 * m, 0), 配色.光效材);
    额光.scale.set(0.9, 1.3, 0.7);
    额光.position.set(0, 0.09 * m, 0.19 * m);
    this.高达冠枢.add(顶篷护盔, 蓝顶冠, 额光);

    // 锋利羽翼形 V-fin 与大型流线推进翼
    const 天线形 = new THREE.Shape();
    天线形.moveTo(0, -0.02 * m);
    天线形.lineTo(0.36 * m, 0.16 * m);
    天线形.lineTo(0.32 * m, 0.19 * m);
    天线形.lineTo(0, 0.03 * m);
    天线形.closePath();
    const 天线几 = 居中挤出(天线形, 0.024 * m, 0.004 * m, 0.004 * m);

    const 飞翼形 = new THREE.Shape();
    飞翼形.moveTo(0, -0.04 * m);
    飞翼形.lineTo(0.46 * m, 0.22 * m);
    飞翼形.quadraticCurveTo(0.56 * m, 0.12 * m, 0.38 * m, -0.10 * m);
    飞翼形.lineTo(0, -0.14 * m);
    飞翼形.closePath();
    const 飞翼几 = 居中挤出(飞翼形, 0.035 * m, 0.01 * m, 0.01 * m);

    const 喷口线 = [
      new THREE.Vector2(0.092 * m, -0.08 * m),
      new THREE.Vector2(0.068 * m, 0.02 * m),
      new THREE.Vector2(0.05 * m, 0.08 * m),
    ];
    const 喷口几 = new THREE.LatheGeometry(喷口线, 14);

    const 背包锚点列表: THREE.Object3D[] = [];
    for (const [sx, 翼枢] of [
      [-1, this.左翼枢],
      [1, this.右翼枢],
    ] as const) {
      const 天线 = new THREE.Mesh(天线几, 配色.副甲材);
      if (sx < 0) 天线.scale.x = -1;
      天线.position.set(sx * 0.01 * m, 0.08 * m, 0.17 * m);
      this.高达冠枢.add(天线);

      翼枢.position.set(sx * 0.16 * m, 1.00 * m, -0.32 * m);
      翼枢.rotation.y = sx * -0.06;
      const 翼架 = new THREE.Group();
      翼架.rotation.y = sx * -0.28;
      const 翼板 = new THREE.Mesh(飞翼几, 配色.副甲材);
      if (sx < 0) 翼板.scale.x = -1;
      const 翼蓝饰 = new THREE.Mesh(飞翼几, 配色.主甲材);
      if (sx < 0) 翼蓝饰.scale.x = -0.68;
      else 翼蓝饰.scale.x = 0.68;
      翼蓝饰.scale.y = 0.62;
      翼蓝饰.scale.z = 1.18;
      翼蓝饰.position.set(sx * 0.01 * m, -0.01 * m, 0);
      翼架.add(翼板, 翼蓝饰);
      翼枢.add(翼架);
      胸坐标归位.add(翼枢);
      this.注册散架件(
        翼枢,
        sx * 1.12 * m,
        0.15 * m,
        -0.46 * m,
        -Math.PI * 0.5,
        sx * 0.65,
        sx * 0.08,
        0.72 * m,
        0.03,
        0.68,
        0.20
      );

      const 喷口 = new THREE.Mesh(喷口几, 配色.金属件);
      喷口.rotation.x = Math.PI / 4;
      喷口.position.set(sx * 0.15 * m, 0.80 * m, -0.32 * m);
      const 喷焰 = new THREE.Mesh(new THREE.ConeGeometry(0.055 * m, 0.18 * m, 10), 配色.光效材);
      喷焰.rotation.x = -Math.PI * 0.75;
      喷焰.position.set(sx * 0.15 * m, 0.71 * m, -0.40 * m);

      const 喷锚 = new THREE.Object3D();
      喷锚.position.set(sx * 0.15 * m, 0.72 * m, -0.41 * m);
      胸坐标归位.add(喷口, 喷焰, 喷锚);
      this.注册散架件(
        喷口,
        sx * 0.56 * m,
        0.11 * m,
        -0.96 * m,
        1.15,
        sx * 0.4,
        0.5,
        0.56 * m,
        0.04,
        0.64,
        0.16
      );
      this.注册散架件(喷焰, sx * 0.4 * m, 0.08 * m, -1.1 * m, 0, 0, 0, 0.2 * m, 0.02, 0.40, 0.08, true);
      背包锚点列表.push(喷锚);
    }
    胸坐标归位.add(this.高达冠枢);
    this.注册散架件(this.高达冠枢, -0.38 * m, 0.24 * m, 0.82 * m, 1.48, -0.48, 0.32, 0.96 * m, 0.03, 0.74, 0.20);

    // 5. 流线飞翼肩甲 + 多段肘关节机甲手臂
    const 上臂几 = 创建高达机甲腿甲几何(0.20 * m, 0.068 * m, 0.058 * m, 10);
    const 前臂几 = 创建高达机甲腿甲几何(0.22 * m, 0.072 * m, 0.064 * m, 10);
    for (const [sx, 臂枢, 肘枢] of [
      [-1, this.机甲臂左, this.机甲肘左],
      [1, this.机甲臂右, this.机甲肘右],
    ] as const) {
      臂枢.position.set(sx * 0.37 * m, 0.88 * m, 0);
      臂枢.rotation.set(sx < 0 ? -0.30 : -0.36, 0, sx < 0 ? -0.12 : 0.16);
      const 肩甲组 = new THREE.Group();
      const 肩甲 = new THREE.Mesh(创建高达流线肩甲几何(m, sx), 配色.主甲材);
      肩甲.position.set(sx * 0.01 * m, -0.02 * m, 0);
      肩甲.castShadow = true;
      const 肩光晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.042 * m, 0), 配色.光效材);
      肩光晶.position.set(sx * 0.16 * m, 0.12 * m, 0.11 * m);
      肩甲组.add(肩甲, 肩光晶);
      const 上臂 = new THREE.Mesh(上臂几, 配色.副甲材);
      上臂.position.set(sx * 0.05 * m, -0.02 * m, 0);
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.064 * m, 10, 8), 配色.金属件);
      肘球.position.set(sx * 0.05 * m, -0.22 * m, 0);
      臂枢.add(肩甲组, 上臂, 肘球);

      肘枢.position.set(sx * 0.05 * m, -0.22 * m, 0);
      肘枢.rotation.set(sx < 0 ? -0.42 : -0.48, 0, 0);
      const 前臂 = new THREE.Mesh(前臂几, 配色.主甲材);
      前臂.position.set(0, 0, 0.02 * m);
      前臂.castShadow = true;
      肘枢.add(前臂);
      臂枢.add(肘枢);
      胸坐标归位.add(臂枢);

      this.注册散架件(
        臂枢,
        sx * 0.82 * m,
        0.22 * m,
        0.12 * m,
        -Math.PI * 0.48,
        sx * 0.35,
        sx * 1.52,
        0.54 * m,
        0.04,
        0.66,
        0.18
      );
      this.注册散架件(
        肩甲组,
        sx * 1.06 * m,
        0.16 * m,
        -0.28 * m,
        0.25,
        sx * 0.72,
        sx * 1.38,
        0.78 * m,
        0.05,
        0.72,
        0.18
      );
    }

    // 右肘下腕关节 + 高能光束军刀（可手腕旋甩与肘部屈伸）
    this.光剑腕枢.position.set(0, -0.18 * m, 0.08 * m);
    const { 组: 光束剑, 光鞘: 剑光鞘 } = 构建光剑组件(m, 配色, 1.15);
    光束剑.position.set(0, 0, 0.06 * m);
    光束剑.rotation.x = 1.05;
    this.光剑腕枢.add(光束剑);
    this.机甲肘右.add(this.光剑腕枢);
    this.光鞘集.push(剑光鞘);
    this.注册散架件(this.光剑腕枢, 1.18 * m, 0.12 * m, 0.68 * m, 0.04, -0.82, Math.PI * 0.48, 0.82 * m, 0.04, 0.74, 0.20);

    // 左肘曲面飞翼盾牌（随左前臂自然格挡展开）
    const 左盾组 = new THREE.Group();
    左盾组.position.set(-0.11 * m, -0.10 * m, 0.10 * m);
    const 盾外 = new THREE.Mesh(创建弧面盾牌几何(0.38 * m, 0.60 * m, 0.05 * m, 0.05 * m), 配色.副甲材);
    盾外.rotation.y = -Math.PI / 2;
    盾外.position.set(0.01 * m, 0, 0);
    const 盾内 = new THREE.Mesh(创建弧面盾牌几何(0.28 * m, 0.45 * m, 0.058 * m, 0.055 * m), 配色.主甲材);
    盾内.rotation.y = -Math.PI / 2;
    const 盾能壁 = new THREE.Mesh(创建弧面盾牌几何(0.46 * m, 0.70 * m, 0.018 * m, 0.06 * m), 配色.蓝玻璃材);
    盾能壁.rotation.y = -Math.PI / 2;
    盾能壁.position.set(-0.015 * m, 0, 0);
    const 盾光芯 = new THREE.Mesh(new THREE.OctahedronGeometry(0.058 * m, 0), 配色.光效材);
    盾光芯.position.set(-0.04 * m, 0, 0);
    左盾组.add(盾外, 盾内, 盾能壁, 盾光芯);
    this.机甲肘左.add(左盾组);
    this.注册散架件(左盾组, -1.24 * m, 0.15 * m, 0.42 * m, 0.04, 0.55, Math.PI * 0.48, 0.76 * m, 0.04, 0.72, 0.20);

    // 蓝光能粒子场
    const 粒子数 = 42;
    this.粒子器 = new 蓝光粒子发射器(粒子数, 0.082, k);
    const 胸核锚点 = new THREE.Object3D();
    胸核锚点.position.set(0, 0.78 * m, 0.28 * m);
    const 周身锚点 = new THREE.Object3D();
    周身锚点.position.set(0, 0.75 * m, 0.05 * m);
    胸坐标归位.add(胸核锚点, 周身锚点);

    for (let i = 0; i < 粒子数; i++) {
      if (i < 16) {
        const 喷 = 背包锚点列表[i % 2];
        this.粒子器.绑定轨道(i, 喷, {
          半径X: 0.11 * m,
          半径Z: 0.11 * m,
          高程: 0.42 * m,
          底偏Y: 0,
          相位: i / 16,
          速度: 1.4 + (i % 4) * 0.25,
          模式: '向下喷射',
        });
      } else if (i < 30) {
        this.粒子器.绑定轨道(i, 胸核锚点, {
          半径X: 0.34 * m,
          半径Z: 0.24 * m,
          高程: 0.68 * m,
          底偏Y: -0.15 * m,
          相位: (i - 16) / 14,
          速度: 0.7 + (i % 3) * 0.2,
          模式: '螺旋上升',
        });
      } else {
        this.粒子器.绑定轨道(i, 周身锚点, {
          半径X: 0.56 * m,
          半径Z: 0.52 * m,
          高程: 0.22 * m,
          底偏Y: 0.10 * m,
          相位: (i - 30) / 12,
          速度: 0.6 + (i % 3) * 0.15,
          模式: '环绕脉冲',
        });
      }
    }
    this.粒子器.添加微光晶粒(周身锚点, 6, 0.52 * m, 0.12 * m, k, 配色.光效材);
    this.标记非导出特效(this.粒子器.点云, this.粒子器.晶组);
    胸坐标归位.add(this.粒子器.点云, this.粒子器.晶组);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    t: number,
    _dt: number,
    _k: number,
    走: boolean,
    步: number,
    _余步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    攻相 = 0
  ) {
    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.84);
      const d = 亡.终倒;
      目标.上身X = 0.28 * d;
      目标.上身Y = 0.12 * d;
      目标.左肩X = -0.48 + 0.32 * d;
      目标.左肩Z = -0.25 * d;
      目标.左肘X = -0.86 + 0.36 * d;
      目标.右肩X = -0.48 + 0.32 * d;
      目标.右肩Z = 0.25 * d;
      目标.右肘X = -0.86 + 0.36 * d;
      return;
    }

    let 扭杆 = 走 ? 步 * 0.35 : Math.sin(t * 2.2) * 0.08;
    let 前倾 = 0;
    if (是攻) {
      const 相 = 攻相 || (t % 0.80) / 0.80;
      if (相 < 0.22) {
        const u = 平滑阶跃(0, 0.22, 相);
        扭杆 = -u;
        前倾 = -0.06 * u;
      } else if (相 < 0.48) {
        const u = 平滑阶跃(0.22, 0.48, 相);
        扭杆 = -1 + 2 * u;
        前倾 = -0.06 + 0.18 * u;
      } else if (相 < 0.72) {
        const u = 平滑阶跃(0.48, 0.72, 相);
        扭杆 = 1 - 0.25 * u;
        前倾 = 0.12 - 0.04 * u;
      } else {
        const u = 平滑阶跃(0.72, 1.0, 相);
        扭杆 = 0.75 * (1 - u);
        前倾 = 0.08 * (1 - u);
      }
    }

    目标.上身X = 前倾;
    目标.上身Y = 0.16 * 扭杆;
    目标.左肩X = -0.48 - 0.22 * 扭杆;
    目标.左肩Z = -0.04;
    目标.左肘X = -0.88 + 0.16 * 扭杆;
    目标.左腕X = 0.14;
    目标.右肩X = -0.48 + 0.22 * 扭杆;
    目标.右肩Z = 0.04;
    目标.右肘X = -0.88 - 0.16 * 扭杆;
    目标.右腕X = 0.14;
  }

  protected 更新兵种动效(
    t: number,
    k: number,
    走: boolean,
    步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    攻相 = 0,
    dt = 0.016,
    余步 = 0
  ) {
    let 机Y = 0;
    let 机Z = 0;
    let 胯RX = 0;
    let 胯RY = 0;
    let 腰RX = 0.03;
    let 腰RY = 0;
    let 腰RZ = 0;
    let 冠RX = 0;
    let 冠RY = 0;
    let 冠RZ = 0;
    let 翼展 = 0.06;
    let 腿LX = -0.06;
    let 腿LZ = 0;
    let 膝LX = 0.14;
    let 踝LX = -0.08;
    let 腿RX = -0.06;
    let 腿RZ = 0;
    let 膝RX = 0.14;
    let 踝RX = -0.08;
    let 左臂X = -0.26;
    let 左臂Z = -0.12;
    let 左肘X = -0.46;
    let 右臂X = -0.32;
    let 右臂Y = 0;
    let 右臂Z = 0.16;
    let 右肘X = -0.52;
    let 剑腕X = 0;
    let 剑腕Z = 0;
    let 扭杆 = 0;

    if (this.当前动作 === '死亡') {
      this.更新攻击轨迹(false, 1, 0, 0x38bdf8, 0xe0f2fe);
      const 亡 = 计算倒地曲线(t, 0.84);
      const d = 亡.终倒;
      const w = 1 - 亡.倒;
      机Y = (-0.06 * 亡.蓄 - 0.08 * d + 0.04 * 亡.弹) * k;
      胯RX = 0.08 * 亡.蓄;
      腰RX = 0.03 * w + 0.08 * 亡.蓄 - 0.18 * d;
      腰RY = 0.22 * d;
      腰RZ = 0.10 * d;
      腿LX = -0.08 * w - 0.36 * 亡.蓄 * w - 0.32 * d;
      腿LZ = -0.24 * d;
      膝LX = 0.16 + 0.42 * 亡.蓄 * w;
      踝LX = -0.08;
      腿RX = -0.08 * w - 0.40 * 亡.蓄 * w + 0.22 * d;
      腿RZ = 0.28 * d;
      膝RX = 0.16 + 0.34 * 亡.蓄 * w;
      踝RX = -0.08;
    } else if (是攻) {
      // 四段重装机甲分节斜斩（沉膝屈肘蓄力 -> 踏步扭腰展肘挥剑 -> 腕剑惯性顺延 -> 缓冲回防）
      const 相 = 攻相 || (t % 0.80) / 0.80;
      let 轨进 = 0;

      if (相 < 0.22) {
        const u = 平滑阶跃(0, 0.22, 相);
        机Y = -0.09 * u;
        机Z = -0.10 * u;
        胯RX = 0.06 * u;
        胯RY = 0.12 * u;
        腰RX = -0.12 * u;
        腰RY = 0.46 * u;
        腰RZ = -0.08 * u;
        右臂X = -0.36 - 1.28 * u;
        右臂Y = 0.32 * u;
        右臂Z = 0.18 + 0.84 * u;
        右肘X = -0.52 - 0.72 * u;
        剑腕X = -0.48 * u;
        剑腕Z = 0.26 * u;
        左臂X = -0.30 - 0.62 * u;
        左臂Z = -0.12 + 0.36 * u;
        左肘X = -0.45 - 0.44 * u;
        腿LX = -0.24 * u;
        膝LX = 0.14 + 0.48 * u;
        腿RX = 0.18 * u;
        膝RX = 0.14 + 0.32 * u;
        翼展 = 0.08 - 0.24 * u;
        扭杆 = -u;
        轨进 = u * 0.18;
      } else if (相 < 0.48) {
        const u = 平滑阶跃(0.22, 0.48, 相);
        机Y = -0.09 + 0.12 * Math.sin(u * Math.PI) + 0.03 * u;
        机Z = -0.10 + 0.34 * u;
        胯RX = 0.06 - 0.04 * u;
        胯RY = 0.12 - 0.26 * u;
        腰RX = -0.12 + 0.36 * u;
        腰RY = 0.46 - 1.02 * u;
        腰RZ = -0.08 + 0.22 * u;
        右臂X = -1.64 + 1.08 * u;
        右臂Y = 0.32 - 0.68 * u;
        右臂Z = 1.02 - 1.66 * u;
        右肘X = -1.24 + 1.04 * u;
        剑腕X = -0.48 + 0.86 * u;
        剑腕Z = 0.26 - 0.64 * u;
        左臂X = -0.92 + 1.05 * u;
        左臂Z = 0.24 - 0.58 * u;
        左肘X = -0.89 + 0.42 * u;
        腿LX = -0.24 - 0.34 * u;
        膝LX = 0.62 - 0.08 * u;
        腿RX = 0.18 + 0.34 * u;
        膝RX = 0.46 - 0.22 * u;
        翼展 = -0.16 + 0.56 * u;
        扭杆 = -1 + 2 * u;
        轨进 = 0.22 + u * 0.54;
      } else if (相 < 0.72) {
        const u = 平滑阶跃(0.48, 0.72, 相);
        const 余 = Math.sin(u * Math.PI);
        机Y = -0.06 * (1 - u * 0.5) - 0.02 * 余;
        机Z = 0.24 - 0.04 * u;
        胯RY = -0.14 * (1 - u * 0.3);
        腰RX = 0.24 - 0.08 * u;
        腰RY = -0.56 + 0.16 * u;
        腰RZ = 0.14 - 0.04 * u;
        右臂X = -0.56 + 0.22 * 余;
        右臂Y = -0.36 * (1 - u * 0.25);
        右臂Z = -0.64 - 0.12 * 余;
        右肘X = -0.20 - 0.18 * u;
        剑腕X = 0.38 - 0.18 * u;
        剑腕Z = -0.38 + 0.14 * u;
        左臂X = 0.13 - 0.16 * u;
        左臂Z = -0.34 + 0.08 * u;
        左肘X = -0.47;
        腿LX = -0.58 + 0.18 * u;
        膝LX = 0.54 - 0.14 * u;
        腿RX = 0.52 - 0.14 * u;
        膝RX = 0.24 + 0.08 * u;
        翼展 = 0.40 - 0.16 * u;
        扭杆 = 1 - 0.25 * u;
        轨进 = 0.76 + u * 0.24;
      } else {
        const u = 平滑阶跃(0.72, 1.0, 相);
        const arc = Math.sin(u * Math.PI);
        机Y = -0.03 * (1 - u);
        机Z = 0.20 * (1 - u);
        胯RY = -0.10 * (1 - u);
        腰RX = 0.16 * (1 - u);
        腰RY = -0.40 * (1 - u);
        腰RZ = 0.10 * (1 - u);
        右臂X = -0.56 * (1 - u) + -0.36 * u + 0.10 * arc;
        右臂Y = -0.27 * (1 - u);
        右臂Z = -0.64 * (1 - u) + 0.18 * u;
        右肘X = -0.38 * (1 - u) + -0.52 * u;
        剑腕X = 0.20 * (1 - u);
        剑腕Z = -0.24 * (1 - u);
        左臂X = -0.03 * (1 - u) + -0.30 * u;
        左臂Z = -0.26 * (1 - u) + -0.12 * u;
        左肘X = -0.47 * (1 - u) + -0.45 * u;
        腿LX = -0.40 * (1 - u);
        膝LX = 0.40 * (1 - u) + 0.14 * u;
        腿RX = 0.38 * (1 - u);
        膝RX = 0.32 * (1 - u) + 0.14 * u;
        翼展 = 0.24 * (1 - u) + 0.08 * u;
        扭杆 = 0.75 * (1 - u);
        轨进 = 0;
      }
      机Y *= k;
      机Z *= k;
      冠RX = -腰RX * 0.45;
      冠RY = -腰RY * 0.65;
      冠RZ = -腰RZ * 0.5;
      踝LX = -(胯RX + 腿LX + 膝LX);
      踝RX = -(胯RX + 腿RX + 膝RX);
      this.更新攻击轨迹(相 >= 0.16 && 相 <= 0.88, 1, 轨进, 0x38bdf8, 0xe0f2fe, 1.38 * k, 0.92 * k, 0.28);
    } else {
      this.更新攻击轨迹(false, 1, 0, 0x38bdf8, 0xe0f2fe);
      if (走) {
        const 抬左 = Math.max(0, 步);
        const 抬右 = Math.max(0, -步);
        const 左地态 = 平滑阶跃(0.16, -0.05, 步);
        const 右地态 = 平滑阶跃(0.16, -0.05, -步);
        腰RX = 0.09;
        腰RY = 余步 * 0.12;
        冠RX = -0.04;
        冠RY = -余步 * 0.08;
        机Y = Math.pow(Math.abs(步), 0.85) * 0.04 * k;

        腿LX = 余步 * 0.62 - 抬左 * 0.16;
        膝LX = 0.16 + 抬左 * 0.78 + Math.max(0, 余步) * 0.12;
        踝LX = 0.20 * 抬左 * (1 - 左地态) + -(腿LX + 膝LX) * 左地态;

        腿RX = -余步 * 0.62 - 抬右 * 0.16;
        膝RX = 0.16 + 抬右 * 0.78 + Math.max(0, -余步) * 0.12;
        踝RX = 0.20 * 抬右 * (1 - 右地态) + -(腿RX + 膝RX) * 右地态;

        // 异侧摆臂（左腿在后时左臂向前，与脚踝同步自然屈肘）
        左臂X = -0.24 - 余步 * 0.46;
        左肘X = -0.42 - Math.max(0, 余步) * 0.28;
        右臂X = -0.28 + 余步 * 0.46;
        右肘X = -0.46 - Math.max(0, -余步) * 0.28;
        扭杆 = 步 * 0.35;
      } else {
        const 息 = Math.sin(t * 2.4);
        腰RX = 0.03 + 息 * 0.02;
        冠RY = Math.sin(t * 1.1) * 0.07;
        翼展 = 0.06 + 息 * 0.04;
        扭杆 = Math.sin(t * 2.2) * 0.08;
      }
    }

    const 率 = this.当前动作 === '死亡' ? 24 : 是攻 ? 22 : 走 ? 15 : 9;
    const ms = this.机甲态;
    if (!this.机甲态初始化) {
      this.机甲态初始化 = true;
      ms.机Y = 机Y;
      ms.机Z = 机Z;
      ms.胯RX = 胯RX;
      ms.胯RY = 胯RY;
      ms.腰RX = 腰RX;
      ms.腰RY = 腰RY;
      ms.腰RZ = 腰RZ;
      ms.冠RX = 冠RX;
      ms.冠RY = 冠RY;
      ms.冠RZ = 冠RZ;
      ms.翼展 = 翼展;
      ms.腿LX = 腿LX;
      ms.腿LZ = 腿LZ;
      ms.膝LX = 膝LX;
      ms.踝LX = 踝LX;
      ms.腿RX = 腿RX;
      ms.腿RZ = 腿RZ;
      ms.膝RX = 膝RX;
      ms.踝RX = 踝RX;
      ms.左臂X = 左臂X;
      ms.左臂Z = 左臂Z;
      ms.左肘X = 左肘X;
      ms.右臂X = 右臂X;
      ms.右臂Y = 右臂Y;
      ms.右臂Z = 右臂Z;
      ms.右肘X = 右肘X;
      ms.剑腕X = 剑腕X;
      ms.剑腕Z = 剑腕Z;
      ms.扭杆 = 扭杆;
    } else {
      ms.机Y = 平滑阻尼(ms.机Y, 机Y, 率, dt);
      ms.机Z = 平滑阻尼(ms.机Z, 机Z, 率, dt);
      ms.胯RX = 平滑阻尼(ms.胯RX, 胯RX, 率, dt);
      ms.胯RY = 平滑阻尼(ms.胯RY, 胯RY, 率, dt);
      ms.腰RX = 平滑阻尼(ms.腰RX, 腰RX, 率, dt);
      ms.腰RY = 平滑阻尼(ms.腰RY, 腰RY, 率, dt);
      ms.腰RZ = 平滑阻尼(ms.腰RZ, 腰RZ, 率, dt);
      ms.冠RX = 平滑阻尼(ms.冠RX, 冠RX, 率, dt);
      ms.冠RY = 平滑阻尼(ms.冠RY, 冠RY, 率, dt);
      ms.冠RZ = 平滑阻尼(ms.冠RZ, 冠RZ, 率, dt);
      ms.翼展 = 平滑阻尼(ms.翼展, 翼展, 率, dt);
      ms.腿LX = 平滑阻尼(ms.腿LX, 腿LX, 率, dt);
      ms.腿LZ = 平滑阻尼(ms.腿LZ, 腿LZ, 率, dt);
      ms.膝LX = 平滑阻尼(ms.膝LX, 膝LX, 率, dt);
      ms.踝LX = 平滑阻尼(ms.踝LX, 踝LX, 率, dt);
      ms.腿RX = 平滑阻尼(ms.腿RX, 腿RX, 率, dt);
      ms.腿RZ = 平滑阻尼(ms.腿RZ, 腿RZ, 率, dt);
      ms.膝RX = 平滑阻尼(ms.膝RX, 膝RX, 率, dt);
      ms.踝RX = 平滑阻尼(ms.踝RX, 踝RX, 率, dt);
      ms.左臂X = 平滑阻尼(ms.左臂X, 左臂X, 率, dt);
      ms.左臂Z = 平滑阻尼(ms.左臂Z, 左臂Z, 率, dt);
      ms.左肘X = 平滑阻尼(ms.左肘X, 左肘X, 率, dt);
      ms.右臂X = 平滑阻尼(ms.右臂X, 右臂X, 率, dt);
      ms.右臂Y = 平滑阻尼(ms.右臂Y, 右臂Y, 率, dt);
      ms.右臂Z = 平滑阻尼(ms.右臂Z, 右臂Z, 率, dt);
      ms.右肘X = 平滑阻尼(ms.右肘X, 右肘X, 率, dt);
      ms.剑腕X = 平滑阻尼(ms.剑腕X, 剑腕X, 率, dt);
      ms.剑腕Z = 平滑阻尼(ms.剑腕Z, 剑腕Z, 率, dt);
      ms.扭杆 = 平滑阻尼(ms.扭杆, 扭杆, 率, dt);
    }

    this.骑乘枢.position.set(0, ms.机Y, ms.机Z);
    this.骑乘枢.rotation.set(ms.胯RX, ms.胯RY, 0);
    this.机甲腰胸枢.rotation.set(ms.腰RX, ms.腰RY, ms.腰RZ);
    this.高达冠枢.rotation.set(ms.冠RX, ms.冠RY, ms.冠RZ);
    this.左翼枢.rotation.y = ms.翼展;
    this.右翼枢.rotation.y = -ms.翼展;

    this.机甲腿左.rotation.set(ms.腿LX, 0, ms.腿LZ);
    this.机甲膝左.rotation.x = ms.膝LX;
    this.机甲踝左.rotation.x = ms.踝LX;
    this.机甲腿右.rotation.set(ms.腿RX, 0, ms.腿RZ);
    this.机甲膝右.rotation.x = ms.膝RX;
    this.机甲踝右.rotation.x = ms.踝RX;

    this.机甲臂右.rotation.set(ms.右臂X, ms.右臂Y, ms.右臂Z);
    this.机甲肘右.rotation.set(ms.右肘X, 0, 0);
    this.光剑腕枢.rotation.set(ms.剑腕X, 0, ms.剑腕Z);
    this.机甲臂左.rotation.set(ms.左臂X, 0, ms.左臂Z);
    this.机甲肘左.rotation.set(ms.左肘X, 0, 0);

    this.左操纵杆.rotation.x = -0.25 * ms.扭杆;
    this.右操纵杆.rotation.x = 0.25 * ms.扭杆;
  }
}

// 2. 蓝射炮飞船（放样流线U型开放式座舱+绝不穿模+前掠弧翼+丰富光粒子）
export class 蓝射炮飞船模型 extends 木娃娃侏儒小兵基类 {
  private 扇叶列表!: THREE.Group[];
  private 磁浮环!: THREE.Mesh | null;
  private 主炮枢!: THREE.Group;
  private 翼炮枢列表!: THREE.Group[];
  private 扇叶转角 = 0;
  private 上次扇时 = 0;
  private 飞船态初始化 = false;
  private 飞船态 = {
    悬Y: 0,
    倾X: 0,
    倾Z: 0,
    前Z: 0,
    主炮Z: 0,
    左炮Z: 0,
    右炮Z: 0,
  };

  constructor() {
    super('npc_blue_gunship', '蓝射炮飞船', 'blue', 1.42, 0.88);
    this.覆写攻击身姿 = true;
  }

  protected 搭建兵种装备(k: number, _p: number, 配色: 小兵阵营材质) {
    this.扇叶列表 = [];
    this.翼炮枢列表 = [];
    this.主炮枢 = new THREE.Group();
    this.扇叶转角 = 0;
    this.上次扇时 = 0;
    this.飞船态初始化 = false;

    // 驾驶员置于骑乘枢内同步起伏，坐在凹陷开放式座舱中心
    this.骑乘枢.add(this.上身枢);
    this.坐姿高度偏 = 0.20;
    this.上身枢.position.set(0, 0.58 * k, -0.02 * k);
    this.腿左.visible = false;
    this.腿右.visible = false;
    this.发条枢.visible = false;

    // 1. 流线放样U型凹陷双体船壳（一次成型曲面船身，彻底告别盒装墙板）
    const 船壳 = new THREE.Mesh(创建飞船流线船体几何(k), 配色.主甲材);
    船壳.castShadow = true;
    // 流线前鼻罩仅覆盖驾驶舱前方，绝不侵入座舱
    const 鼻罩形 = new THREE.Shape();
    鼻罩形.moveTo(-0.22 * k, 0.0);
    鼻罩形.quadraticCurveTo(0, 0.10 * k, 0.34 * k, -0.02 * k);
    鼻罩形.lineTo(-0.22 * k, -0.06 * k);
    鼻罩形.closePath();
    const 前鼻白罩 = new THREE.Mesh(居中挤出(鼻罩形, 0.34 * k, 0.015 * k, 0.012 * k, 2), 配色.副甲材);
    前鼻白罩.rotation.y = -Math.PI / 2;
    前鼻白罩.position.set(0, 0.49 * k, 0.52 * k);
    const 舱口护圈 = new THREE.Mesh(new THREE.TorusGeometry(0.28 * k, 0.026 * k, 8, 22), 配色.副甲材);
    舱口护圈.rotation.x = Math.PI / 2;
    舱口护圈.scale.set(1.05, 1.25, 1);
    舱口护圈.position.set(0, 0.58 * k, -0.01 * k);
    this.骑乘枢.add(船壳, 前鼻白罩, 舱口护圈);
    this.注册散架件(前鼻白罩, -0.34 * k, 0.24 * k, 1.08 * k, 0.22, -Math.PI * 0.4, Math.PI * 0.42, 0.68 * k, 0.04, 0.68, 0.18);
    this.注册散架件(舱口护圈, -0.58 * k, 0.05 * k, 0.46 * k, Math.PI * 0.48, 0.32, 0.25, 0.58 * k, 0.04, 0.64, 0.16);

    // 弧形半透前挡风玻 + 前仪表双握把（恰好位于双手前端）
    const 挡风玻 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26 * k, 0.28 * k, 0.16 * k, 16, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
      配色.蓝玻璃材
    );
    挡风玻.position.set(0, 0.72 * k, 0.28 * k);
    挡风玻.rotation.x = -0.35;
    const 操纵双握把 = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.017 * k, 8, 14, Math.PI), 配色.金属件);
    操纵双握把.position.set(0, 0.70 * k, 0.15 * k);
    操纵双握把.rotation.x = Math.PI * 0.35;
    this.骑乘枢.add(挡风玻, 操纵双握把);
    this.注册散架件(挡风玻, 0.52 * k, 0.24 * k, 1.02 * k, 0.24, 0.62, -0.25, 0.82 * k, 0.03, 0.70, 0.18);
    this.注册散架件(操纵双握把, 0.28 * k, 0.07 * k, 0.62 * k, 1.48, 0.35, -0.2, 0.52 * k, 0.05, 0.62, 0.16);

    // 2. 车削磁轨主炮管（独立挂在主炮枢内做开火后坐滑移）
    const 炮线 = [
      new THREE.Vector2(0.095 * k, -0.26 * k),
      new THREE.Vector2(0.088 * k, -0.05 * k),
      new THREE.Vector2(0.068 * k, 0.18 * k),
      new THREE.Vector2(0.082 * k, 0.24 * k),
      new THREE.Vector2(0.055 * k, 0.28 * k),
    ];
    const 炮几 = new THREE.LatheGeometry(炮线, 16);
    炮几.rotateX(Math.PI / 2);
    this.主炮枢.position.set(0, 0.34 * k, 0.90 * k);
    const 主炮 = new THREE.Mesh(炮几, 配色.金属件);
    const 炮口白箍 = new THREE.Mesh(new THREE.TorusGeometry(0.075 * k, 0.016 * k, 8, 16), 配色.副甲材);
    炮口白箍.position.set(0, 0, 0.24 * k);
    const 炮口光 = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 10, 8), 配色.光效材);
    炮口光.position.set(0, 0, 0.28 * k);
    this.主炮枢.add(主炮, 炮口白箍, 炮口光);
    this.骑乘枢.add(this.主炮枢);
    this.注册散架件(this.主炮枢, 0.14 * k, 0.14 * k, 1.28 * k, 0.06, -0.45, 0.15, 0.56 * k, 0.04, 0.68, 0.18);

    // 3. 两侧流线前掠飞翼（斜角翼型）+ 涡扇 + 推进尾喷
    const 翼形 = new THREE.Shape();
    翼形.moveTo(0, 0.14 * k);
    翼形.quadraticCurveTo(0.24 * k, 0.18 * k, 0.42 * k, 0.26 * k);
    翼形.lineTo(0.45 * k, 0.06 * k);
    翼形.quadraticCurveTo(0.26 * k, -0.10 * k, 0, -0.14 * k);
    翼形.closePath();
    const 翼几 = 居中挤出(翼形, 0.036 * k, 0.009 * k, 0.008 * k);
    翼几.rotateX(-Math.PI / 2);

    const 尾喷线 = [
      new THREE.Vector2(0.135 * k, -0.16 * k),
      new THREE.Vector2(0.11 * k, 0),
      new THREE.Vector2(0.08 * k, 0.16 * k),
    ];
    const 尾喷几 = new THREE.LatheGeometry(尾喷线, 14);
    尾喷几.rotateX(Math.PI / 2);

    const 尾喷锚列: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const 飞翼散组 = new THREE.Group();
      飞翼散组.position.set(sx * 0.52 * k, 0.46 * k, -0.02 * k);
      const 侧翼 = new THREE.Mesh(翼几, 配色.副甲材);
      if (sx < 0) 侧翼.scale.x = -1;
      侧翼.position.set(-sx * 0.16 * k, 0.01 * k, 0);
      侧翼.rotation.z = sx * -0.12;

      const 涡扇环 = new THREE.Mesh(new THREE.TorusGeometry(0.135 * k, 0.024 * k, 8, 16), 配色.主甲材);
      涡扇环.rotation.x = Math.PI / 2;
      涡扇环.position.set(sx * 0.04 * k, 0, 0);
      const 扇叶枢 = new THREE.Group();
      扇叶枢.position.set(sx * 0.04 * k, 0, 0);
      for (let b = 0; b < 3; b++) {
        const 叶 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * k, 0.18 * k, 3, 6), 配色.光效材);
        叶.rotation.z = Math.PI / 2;
        叶.rotation.y = (b * Math.PI) / 3;
        扇叶枢.add(叶);
      }
      this.扇叶列表.push(扇叶枢);
      飞翼散组.add(侧翼, 涡扇环, 扇叶枢);

      const 翼炮枢 = new THREE.Group();
      翼炮枢.position.set(sx * 0.72 * k, 0.47 * k, 0.16 * k);
      const 翼副炮 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.034 * k, 0.34 * k, 6), 配色.主甲材);
      翼副炮.rotation.x = Math.PI / 2;
      const 炮匣罩 = new THREE.Mesh(创建圆角方体几何(0.066 * k, 0.056 * k, 0.18 * k, 0.010 * k, 2, 1), 配色.副甲材);
      炮匣罩.position.set(0, 0.004 * k, -0.02 * k);
      const 副炮光 = new THREE.Mesh(new THREE.OctahedronGeometry(0.030 * k, 0), 配色.光效材);
      副炮光.position.set(0, 0, 0.18 * k);
      翼炮枢.add(翼副炮, 炮匣罩, 副炮光);
      this.翼炮枢列表.push(翼炮枢);

      const 尾喷组 = new THREE.Group();
      尾喷组.position.set(sx * 0.34 * k, 0.50 * k, -0.52 * k);
      const 尾喷 = new THREE.Mesh(尾喷几, 配色.深衬材);
      尾喷.position.set(0, 0, 0.06 * k);
      const 喷白箍 = new THREE.Mesh(new THREE.TorusGeometry(0.132 * k, 0.018 * k, 8, 14), 配色.副甲材);
      喷白箍.position.set(0, 0, -0.08 * k);
      尾喷组.add(尾喷, 喷白箍);
      const 喷焰 = new THREE.Mesh(new THREE.ConeGeometry(0.092 * k, 0.24 * k, 10), 配色.光效材);
      喷焰.rotation.x = -Math.PI / 2;
      喷焰.position.set(sx * 0.34 * k, 0.50 * k, -0.71 * k);

      const 喷锚 = new THREE.Object3D();
      喷锚.position.set(sx * 0.34 * k, 0.50 * k, -0.72 * k);
      this.骑乘枢.add(飞翼散组, 翼炮枢, 尾喷组, 喷焰, 喷锚);
      尾喷锚列.push(喷锚);

      this.注册散架件(
        飞翼散组,
        sx * 1.18 * k,
        0.15 * k,
        -0.08 * k,
        0.08,
        sx * 0.48,
        sx * -0.14,
        0.62 * k,
        0.03,
        0.68,
        0.20
      );
      this.注册散架件(
        翼炮枢,
        sx * 1.02 * k,
        0.06 * k,
        0.82 * k,
        0.08,
        sx * 0.65,
        sx * 0.15,
        0.66 * k,
        0.05,
        0.70,
        0.18
      );
      this.注册散架件(
        尾喷组,
        sx * 0.62 * k,
        0.18 * k,
        -1.08 * k,
        -0.12,
        sx * 0.55,
        sx * 0.18,
        0.54 * k,
        0.04,
        0.66,
        0.16
      );
      this.注册散架件(喷焰, sx * 0.5 * k, 0.1 * k, -1.0 * k, 0, 0, 0, 0.1 * k, 0.02, 0.42, 0.08, true);
    }

    this.磁浮环 = new THREE.Mesh(new THREE.TorusGeometry(0.36 * k, 0.022 * k, 8, 22), 配色.光效材);
    this.磁浮环.rotation.x = Math.PI / 2;
    this.磁浮环.position.set(0, 0.18 * k, 0.02 * k);
    this.骑乘枢.add(this.磁浮环);
    this.注册散架件(this.磁浮环, -0.06 * k, 0.04 * k, 0.08 * k, Math.PI * 0.5, 0.1, 0.08, 0.14 * k, 0.03, 0.56, 0.14);

    const 粒子数 = 38;
    this.粒子器 = new 蓝光粒子发射器(粒子数, 0.075, k);
    const 炮口锚 = new THREE.Object3D();
    炮口锚.position.set(0, 0.34 * k, 1.16 * k);
    const 船底锚 = new THREE.Object3D();
    船底锚.position.set(0, 0.16 * k, 0.02 * k);
    this.骑乘枢.add(炮口锚, 船底锚);

    for (let i = 0; i < 粒子数; i++) {
      if (i < 16) {
        this.粒子器.绑定轨道(i, 船底锚, {
          半径X: 0.44 * k,
          半径Z: 0.50 * k,
          高程: 0.26 * k,
          底偏Y: -0.02 * k,
          相位: i / 16,
          速度: 1.15 + (i % 4) * 0.2,
          模式: '螺旋上升',
        });
      } else if (i < 28) {
        this.粒子器.绑定轨道(i, 尾喷锚列[i % 2], {
          半径X: 0.10 * k,
          半径Z: 0.10 * k,
          高程: 0.45 * k,
          底偏Y: 0,
          相位: (i - 16) / 12,
          速度: 1.5,
          模式: '向下喷射',
        });
      } else {
        this.粒子器.绑定轨道(i, 炮口锚, {
          半径X: 0.12 * k,
          半径Z: 0.12 * k,
          高程: 0.08 * k,
          底偏Y: 0,
          相位: (i - 28) / 10,
          速度: 1.3,
          模式: '环绕脉冲',
        });
      }
    }
    this.粒子器.添加微光晶粒(船底锚, 5, 0.48 * k, 0.08 * k, k, 配色.光效材);
    this.标记非导出特效(this.粒子器.点云, this.粒子器.晶组);
    this.骑乘枢.add(this.粒子器.点云, this.粒子器.晶组);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    t: number,
    _dt: number,
    _k: number,
    走: boolean,
    步: number,
    _余步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0
  ) {
    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.78);
      const d = 亡.终倒;
      目标.上身X = 0.32 * d;
      目标.上身Y = 0.16 * d;
      目标.上身Z = 0.42 * d;
      目标.左肩X = -0.44 + 0.36 * d;
      目标.左肩Z = -0.14 - 0.34 * d;
      目标.左肘X = -0.84 + 0.38 * d;
      目标.右肩X = -0.44 + 0.36 * d;
      目标.右肩Z = 0.14 + 0.34 * d;
      目标.右肘X = -0.84 + 0.38 * d;
      return;
    }

    const 压 = 是攻 ? Math.max(0, -攻摆) : 0;
    const 拉杆 = 是攻 ? 0.18 * 攻摆 : 走 ? 步 * 0.12 : Math.sin(t * 2.4) * 0.04;
    目标.上身X = 是攻 ? 0.12 * 压 - 0.18 * 攻冲 : 走 ? 0.08 : 0.02;
    目标.上身Y = 0;
    目标.上身Z = 0;
    目标.左肩X = -0.46 + 拉杆;
    目标.左肩Z = -0.06;
    目标.左肘X = -0.86 - 拉杆 * 0.45;
    目标.左腕X = -0.10;
    目标.右肩X = -0.46 + 拉杆;
    目标.右肩Z = 0.06;
    目标.右肘X = -0.86 - 拉杆 * 0.45;
    目标.右腕X = -0.10;
  }

  protected 更新兵种动效(
    t: number,
    k: number,
    走: boolean,
    _步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0,
    攻相 = 0,
    dt = 0.016,
    余步 = 0
  ) {
    let 悬Y = Math.sin(t * 5.2) * 0.042 * k;
    let 倾X = 走 ? 0.06 : Math.sin(t * 2.6) * 0.02;
    let 倾Z = 走 ? 余步 * 0.05 : Math.cos(t * 2.1) * 0.025;
    let 前Z = 0;
    let 主炮Z = 0.90 * k;
    let 左炮Z = 0.16 * k;
    let 右炮Z = 0.16 * k;

    const dt扇 = t < this.上次扇时 ? t : Math.max(0, Math.min(0.05, t - this.上次扇时));
    this.上次扇时 = t;

    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.78);
      悬Y = (-0.22 * 亡.终倒 + Math.sin(t * 24) * 0.04 * 亡.蓄) * k;
      倾X = 0.14 * 亡.终倒;
      倾Z = 0.28 * 亡.终倒;
      this.扇叶转角 += dt扇 * 18.0 * Math.max(0, 1 - 亡.倒 * 1.15);
    } else {
      if (是攻) {
        const 压 = Math.max(0, -攻摆);
        const 射 = Math.max(0, 攻摆);
        倾X = 0.14 * 压 - 0.19 * 攻冲;
        倾Z = Math.sin(攻相 * Math.PI * 2) * 0.04;
        前Z = (0.06 * 压 - 0.14 * 攻冲) * k;
        悬Y += (-0.03 * 压 + 0.06 * 攻冲) * k;
        主炮Z = (0.90 - 0.18 * 攻冲) * k;
        const 连射脉冲 = Math.max(0, Math.sin(攻相 * Math.PI * 4));
        左炮Z = (0.16 - 0.12 * 连射脉冲 * 射) * k;
        右炮Z = (0.16 - 0.12 * (1 - 连射脉冲) * 射) * k;
      }
      this.扇叶转角 += dt扇 * (是攻 ? 28.0 : 走 ? 24.0 : 18.0);
    }

    const 率 = this.当前动作 === '死亡' ? 20 : 是攻 ? 24 : 12;
    const fs = this.飞船态;
    if (!this.飞船态初始化) {
      this.飞船态初始化 = true;
      fs.悬Y = 悬Y;
      fs.倾X = 倾X;
      fs.倾Z = 倾Z;
      fs.前Z = 前Z;
      fs.主炮Z = 主炮Z;
      fs.左炮Z = 左炮Z;
      fs.右炮Z = 右炮Z;
    } else {
      fs.悬Y = 平滑阻尼(fs.悬Y, 悬Y, 率, dt);
      fs.倾X = 平滑阻尼(fs.倾X, 倾X, 率, dt);
      fs.倾Z = 平滑阻尼(fs.倾Z, 倾Z, 率, dt);
      fs.前Z = 平滑阻尼(fs.前Z, 前Z, 率, dt);
      fs.主炮Z = 平滑阻尼(fs.主炮Z, 主炮Z, 26, dt);
      fs.左炮Z = 平滑阻尼(fs.左炮Z, 左炮Z, 28, dt);
      fs.右炮Z = 平滑阻尼(fs.右炮Z, 右炮Z, 28, dt);
    }

    this.骑乘枢.position.set(0, fs.悬Y, fs.前Z);
    this.骑乘枢.rotation.set(fs.倾X, 0, fs.倾Z);
    this.主炮枢.position.z = fs.主炮Z;
    if (this.翼炮枢列表[0]) this.翼炮枢列表[0].position.z = fs.左炮Z;
    if (this.翼炮枢列表[1]) this.翼炮枢列表[1].position.z = fs.右炮Z;
    for (const 扇 of this.扇叶列表) 扇.rotation.y = this.扇叶转角;
    if (this.磁浮环) {
      const s = this.当前动作 === '死亡' ? 0.85 : 0.96 + Math.sin(t * 7.0) * 0.06;
      this.磁浮环.scale.set(s, s, 1);
    }
  }
}

// 3. 蓝磁暴兵（车削瓷环线圈塔+弧形铜电极角+密布蓝光粒子）
export class 蓝磁暴兵模型 extends 木娃娃侏儒小兵基类 {
  private 线圈球!: THREE.Mesh | null;
  private 杖头球!: THREE.Mesh | null;
  private 电容弧环!: THREE.Mesh | null;
  private 杖锚!: THREE.Object3D | null;

  constructor() {
    super('npc_blue_tesla', '蓝磁暴兵', 'blue', 1.36);
    this.覆写攻击身姿 = true;
  }

  protected 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质) {
    // 棱角磁暴发生塔背包 + 护肩棱甲 + 流线磁暴矛
    for (const [sx, 肩] of [
      [-1, this.肩左],
      [1, this.肩右],
    ] as const) {
      const 电肩翼 = new THREE.Mesh(创建圆角方体几何(0.11 * p, 0.055 * p, 0.12 * p, 0.012 * p, 2, 1), 配色.副甲材);
      电肩翼.position.set(sx * 0.035 * p, 0.025 * p, 0);
      电肩翼.rotation.z = sx * -0.35;
      肩.add(电肩翼);
    }

    const 塔线: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const r = (0.125 - u * 0.028 + Math.sin(u * Math.PI * 6) * 0.024) * p;
      塔线.push(new THREE.Vector2(Math.max(0.02 * p, r), (0.12 + u * 0.36) * p));
    }
    const 背包塔 = new THREE.Mesh(new THREE.LatheGeometry(塔线, 8), 配色.副甲材);
    背包塔.position.set(0, 0, -0.22 * p);
    const 背包甲壳 = new THREE.Mesh(创建圆角方体几何(0.24 * p, 0.32 * p, 0.12 * p, 0.016 * p, 2, 1), 配色.主甲材);
    背包甲壳.position.set(0, 0.27 * p, -0.18 * p);
    this.上身枢.add(背包甲壳, 背包塔);

    for (const sx of [-1, 1]) {
      const 角曲 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.08 * p, 0.42 * p, -0.22 * p),
        new THREE.Vector3(sx * 0.19 * p, 0.48 * p, -0.22 * p),
        new THREE.Vector3(sx * 0.22 * p, 0.56 * p, -0.22 * p),
      ]);
      const 放电极 = new THREE.Mesh(new THREE.TubeGeometry(角曲, 10, 0.016 * p, 6, false), 配色.金属件);
      const 极尖球 = new THREE.Mesh(new THREE.OctahedronGeometry(0.030 * p, 0), 配色.光效材);
      极尖球.position.set(sx * 0.22 * p, 0.56 * p, -0.22 * p);
      this.上身枢.add(放电极, 极尖球);
    }

    const 电球 = new THREE.Mesh(new THREE.OctahedronGeometry(0.105 * p, 1), 配色.光效材);
    电球.position.set(0, 0.55 * p, -0.22 * p);
    this.电容弧环 = new THREE.Mesh(new THREE.TorusGeometry(0.165 * p, 0.013 * p, 6, 18), 配色.青光晕材);
    this.电容弧环.position.set(0, 0.55 * p, -0.22 * p);
    this.上身枢.add(电球, this.电容弧环);
    this.线圈球 = 电球;

    // 左前臂角面电容护板 + 腕部蓄能晶
    const 电容臂甲 = new THREE.Mesh(创建圆角方体几何(0.068 * p, 0.092 * p, 0.064 * p, 0.012 * p, 2, 1), 配色.主甲材);
    电容臂甲.position.set(-0.02 * p, -0.052 * p, 0);
    const 腕放晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.028 * p, 0), 配色.光效材);
    腕放晶.position.set(-0.045 * p, -0.02 * p, 0.02 * p);
    this.肘左.add(电容臂甲);
    this.腕左.add(腕放晶);

    // 磁暴电弧手枪挂载在右腕枢（握把穿过拳心，枪管沿+Z直指前方目标）
    const 枪枢 = new THREE.Group();
    枪枢.position.set(0, -0.030 * p, 0.036 * p);
    枪枢.rotation.x = Math.PI / 2;

    const 握把 = new THREE.Mesh(创建圆角方体几何(0.032 * p, 0.096 * p, 0.044 * p, 0.008 * p, 2, 1), 配色.深衬材);
    握把.position.set(0, -0.032 * p, -0.020 * p);
    握把.rotation.x = -0.22;

    const 护弓 = new THREE.Mesh(创建圆角方体几何(0.016 * p, 0.034 * p, 0.048 * p, 0.004 * p, 2, 1), 配色.金属件);
    护弓.position.set(0, -0.012 * p, 0.024 * p);

    const 枪底架 = new THREE.Mesh(创建圆角方体几何(0.048 * p, 0.038 * p, 0.195 * p, 0.008 * p, 2, 1), 配色.主甲材);
    枪底架.position.set(0, 0.012 * p, 0.062 * p);

    const 枪套筒 = new THREE.Mesh(创建圆角方体几何(0.044 * p, 0.044 * p, 0.225 * p, 0.009 * p, 2, 1), 配色.副甲材);
    枪套筒.position.set(0, 0.042 * p, 0.072 * p);
    枪套筒.castShadow = true;

    const 枪尾瞄 = new THREE.Mesh(创建圆角方体几何(0.022 * p, 0.026 * p, 0.042 * p, 0.005 * p, 2, 1), 配色.主甲材);
    枪尾瞄.position.set(0, 0.068 * p, -0.022 * p);

    const 电芯窗 = new THREE.Mesh(创建圆角方体几何(0.050 * p, 0.020 * p, 0.105 * p, 0.004 * p, 2, 1), 配色.光效材);
    电芯窗.position.set(0, 0.042 * p, 0.088 * p);

    for (const sx of [-1, 1]) {
      const 导轨棱 = new THREE.Mesh(创建圆角方体几何(0.012 * p, 0.026 * p, 0.115 * p, 0.004 * p, 2, 1), 配色.金属件);
      导轨棱.position.set(sx * 0.022 * p, 0.034 * p, 0.215 * p);
      枪枢.add(导轨棱);
    }

    const 枪口箍 = new THREE.Mesh(new THREE.TorusGeometry(0.024 * p, 0.006 * p, 6, 12), 配色.光效材);
    枪口箍.position.set(0, 0.034 * p, 0.235 * p);

    this.杖头球 = new THREE.Mesh(new THREE.OctahedronGeometry(0.034 * p, 0), 配色.光效材);
    this.杖头球.position.set(0, 0.034 * p, 0.275 * p);

    枪枢.add(握把, 护弓, 枪底架, 枪套筒, 枪尾瞄, 电芯窗, 枪口箍, this.杖头球);
    this.腕右.add(枪枢);

    const 粒子数 = 40;
    this.粒子器 = new 蓝光粒子发射器(粒子数, 0.078, k);
    const 背电锚 = new THREE.Object3D();
    背电锚.position.set(0, 0.55 * p, -0.26 * p);
    const 身环锚 = new THREE.Object3D();
    身环锚.position.set(0, 0.24 * p, 0);
    this.杖锚 = new THREE.Object3D();
    this.杖锚.position.set(0.26 * p, 0.24 * p, 0.42 * p);
    this.上身枢.add(背电锚, 身环锚, this.杖锚);

    for (let i = 0; i < 粒子数; i++) {
      if (i < 16) {
        this.粒子器.绑定轨道(i, 背电锚, {
          半径X: 0.26 * p,
          半径Z: 0.26 * p,
          高程: 0.24 * p,
          底偏Y: -0.06 * p,
          相位: i / 16,
          速度: 1.7 + (i % 4) * 0.3,
          模式: '环绕脉冲',
        });
      } else if (i < 28) {
        this.粒子器.绑定轨道(i, this.杖锚, {
          半径X: 0.12 * p,
          半径Z: 0.12 * p,
          高程: 0.12 * p,
          底偏Y: 0,
          相位: (i - 16) / 12,
          速度: 2.1,
          模式: '环绕脉冲',
        });
      } else {
        this.粒子器.绑定轨道(i, 身环锚, {
          半径X: 0.42 * p,
          半径Z: 0.42 * p,
          高程: 0.55 * p,
          底偏Y: -0.18 * p,
          相位: (i - 28) / 12,
          速度: 0.95,
          模式: '螺旋上升',
        });
      }
    }
    this.粒子器.添加微光晶粒(背电锚, 5, 0.25 * p, 0, k, 配色.光效材);
    this.标记非导出特效(this.粒子器.点云, this.粒子器.晶组);
    this.上身枢.add(this.粒子器.点云, this.粒子器.晶组);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    _t: number,
    _dt: number,
    k: number,
    走: boolean,
    _步: number,
    余步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0
  ) {
    if (this.当前动作 === '死亡') return;
    if (是攻) {
      // 磁暴兵抬枪精准点射：前踏稳身举枪平瞄 -> 电弧击发上跳后坐 -> 顺滑回位
      const 蓄 = Math.max(0, -攻摆);
      const 击 = Math.max(0, 攻摆);
      目标.身Y += (-0.04 * 蓄 + 0.02 * 攻冲) * k;
      目标.身Z = (-0.03 * 蓄 - 0.05 * 攻冲) * k;
      目标.上身X = 0.06 * 蓄 - 0.12 * 击;
      目标.上身Y = -0.18 - 0.12 * 蓄 + 0.06 * 击;
      目标.右肩X = -1.26 - 0.18 * 蓄 + 0.16 * 击;
      目标.右肩Y = 0.14;
      目标.右肩Z = 0.06;
      目标.右肘X = -0.26 + 0.10 * 蓄 - 0.14 * 击;
      目标.右腕X = -0.05 - 0.28 * 击;
      目标.左肩X = -0.58 - 0.20 * 蓄 + 0.12 * 击;
      目标.左肩Z = -0.18;
      目标.左肘X = -0.82 - 0.18 * 蓄;
      目标.左腿X = -0.34 * 攻冲 - 0.18 * 蓄;
      目标.左膝X = 0.20 + 0.42 * 攻冲 + 0.22 * 蓄;
      目标.左踝X = -(目标.身旋X + 目标.左腿X + 目标.左膝X);
      目标.右腿X = 0.28 * 攻冲 + 0.12 * 蓄;
      目标.右膝X = 0.18 + 0.22 * 攻冲 + 0.22 * 蓄;
      目标.右踝X = -(目标.身旋X + 目标.右腿X + 目标.右膝X);
    } else if (走) {
      // 跑动戒备持枪：右手端枪前指微晃，左臂摆动平衡
      目标.上身Y = -0.12;
      目标.右肩X = -0.62 + 余步 * 0.22;
      目标.右肩Y = 0.10;
      目标.右肘X = -0.78 - Math.max(0, -余步) * 0.14;
      目标.右腕X = -0.08;
    } else {
      // 待机戒备持枪
      目标.上身Y = -0.10;
      目标.右肩X = -0.46;
      目标.右肩Y = 0.08;
      目标.右肘X = -0.76;
      目标.右腕X = -0.06;
      目标.左肘X = -0.48;
      目标.左膝X = 0.14;
      目标.左踝X = -0.14;
      目标.右膝X = 0.14;
      目标.右踝X = -0.14;
    }
  }

  protected 更新兵种动效(
    t: number,
    _k: number,
    _走: boolean,
    _步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    攻冲 = 0
  ) {
    const 是亡 = this.当前动作 === '死亡';
    const 亡 = 是亡 ? 计算倒地曲线(t, 0.78) : null;
    if (this.线圈球) {
      const s = 亡
        ? 0.88 - 0.24 * 亡.倒
        : 0.88 + Math.abs(Math.sin(t * 9.0)) * 0.28 + (是攻 ? 0.22 * 攻冲 : 0);
      this.线圈球.scale.setScalar(s);
    }
    if (this.杖头球) {
      const s = 亡
        ? 0.80 - 0.35 * 亡.倒
        : 0.90 + Math.abs(Math.cos(t * 12.0)) * 0.26 + (是攻 ? 0.65 * 攻冲 : 0);
      this.杖头球.scale.setScalar(s);
      if (this.杖锚) {
        this.上身枢.updateMatrixWorld(true);
        this.杖头球.getWorldPosition(_小兵锚点向量);
        this.上身枢.worldToLocal(_小兵锚点向量);
        this.杖锚.position.copy(_小兵锚点向量);
      }
    }
    if (this.电容弧环 && !亡) {
      this.电容弧环.rotation.x = t * 5.2;
      this.电容弧环.rotation.y = t * 4.0;
    }
  }
}

// 4. 蓝光剑卫士（分节肘膝腕关节 + 左臂护环 + 右手高能光剑 + 蓝白科技盔 + 蓝光粒子）
export class 蓝光剑卫士模型 extends 木娃娃侏儒小兵基类 {
  private 剑尖锚对象!: THREE.Object3D | null;
  private 剑光锚!: THREE.Object3D | null;

  constructor() {
    super('npc_blue_shield', '蓝光剑卫士', 'blue', 1.35);
    this.覆写攻击身姿 = true;
  }

  protected 获取攻击周期(): number {
    return 0.80;
  }

  protected 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质) {
    // 锋利翼展肩甲 + 双翼推进背鳍 + 左臂流线光刃臂盾
    const 剑肩形 = new THREE.Shape();
    剑肩形.moveTo(-0.04 * p, -0.02 * p);
    剑肩形.lineTo(0.14 * p, 0.02 * p);
    剑肩形.lineTo(0.18 * p, 0.11 * p);
    剑肩形.lineTo(0.06 * p, 0.13 * p);
    剑肩形.lineTo(-0.03 * p, 0.08 * p);
    剑肩形.closePath();
    const 剑肩几 = 居中挤出(剑肩形, 0.14 * p, 0.012 * p, 0.010 * p, 1);

    for (const [sx, 肩] of [
      [-1, this.肩左],
      [1, this.肩右],
    ] as const) {
      const 护肩 = new THREE.Mesh(剑肩几, 配色.副甲材);
      if (sx < 0) 护肩.scale.x = -1;
      护肩.position.set(sx * 0.01 * p, -0.01 * p, 0);
      const 肩蓝刃 = new THREE.Mesh(剑肩几, 配色.主甲材);
      肩蓝刃.scale.set(sx * 0.72, 0.45, 1.12);
      肩蓝刃.position.set(sx * 0.02 * p, 0.055 * p, 0);
      肩.add(护肩, 肩蓝刃);

      const 背鳍 = new THREE.Mesh(剑肩几, 配色.主甲材);
      背鳍.scale.set(sx * 0.95, 1.15, 0.30);
      背鳍.rotation.y = sx * -0.45;
      背鳍.position.set(sx * 0.10 * p, 0.30 * p, -0.14 * p);
      this.上身枢.add(背鳍);
    }

    // 轻装流线光刃臂盾（替代圆柱肘套）
    const 臂盾 = new THREE.Mesh(创建弧面盾牌几何(0.13 * p, 0.24 * p, 0.024 * p, 0.022 * p), 配色.副甲材);
    臂盾.rotation.y = -Math.PI / 2;
    臂盾.position.set(-0.058 * p, -0.052 * p, 0.01 * p);
    const 臂盾刃边 = new THREE.Mesh(创建弧面盾牌几何(0.16 * p, 0.28 * p, 0.010 * p, 0.025 * p), 配色.光效材);
    臂盾刃边.rotation.y = -Math.PI / 2;
    臂盾刃边.position.set(-0.068 * p, -0.052 * p, 0.01 * p);
    this.肘左.add(臂盾, 臂盾刃边);

    const 右臂护棱 = new THREE.Mesh(创建圆角方体几何(0.055 * p, 0.088 * p, 0.055 * p, 0.010 * p, 2, 1), 配色.主甲材);
    右臂护棱.position.set(0.015 * p, -0.052 * p, 0);
    this.肘右.add(右臂护棱);

    // 右手腕枢直接挂载高能光剑（充分享受三段手臂屈伸与甩腕刀光）
    const { 组: 光剑, 光鞘 } = 构建光剑组件(p, 配色, 1.0);
    光剑.position.set(0, -0.02 * p, 0.04 * p);
    光剑.rotation.x = 0.85;
    this.腕右.add(光剑);
    this.光鞘集.push(光鞘);

    this.剑尖锚对象 = new THREE.Object3D();
    this.剑尖锚对象.position.set(0, 0, 0.46 * p);
    光剑.add(this.剑尖锚对象);

    const 粒子数 = 34;
    this.粒子器 = new 蓝光粒子发射器(粒子数, 0.072, k);
    this.剑光锚 = new THREE.Object3D();
    this.剑光锚.position.set(0.26 * p, 0.10 * p, 0.42 * p);
    const 身锚 = new THREE.Object3D();
    身锚.position.set(0, 0.18 * p, 0);
    this.上身枢.add(this.剑光锚, 身锚);

    for (let i = 0; i < 粒子数; i++) {
      if (i < 20) {
        this.粒子器.绑定轨道(i, this.剑光锚, {
          半径X: 0.14 * p,
          半径Z: 0.26 * p,
          高程: 0.34 * p,
          底偏Y: -0.14 * p,
          相位: i / 20,
          速度: 1.35 + (i % 3) * 0.18,
          模式: i % 2 === 0 ? '环绕脉冲' : '螺旋上升',
        });
      } else {
        this.粒子器.绑定轨道(i, 身锚, {
          半径X: 0.42 * p,
          半径Z: 0.42 * p,
          高程: 0.50 * p,
          底偏Y: -0.16 * p,
          相位: (i - 20) / 14,
          速度: 0.85,
          模式: '螺旋上升',
        });
      }
    }
    this.粒子器.添加微光晶粒(身锚, 5, 0.44 * p, 0.10 * p, k, 配色.光效材);
    this.标记非导出特效(this.粒子器.点云, this.粒子器.晶组);
    this.上身枢.add(this.粒子器.点云, this.粒子器.晶组);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    t: number,
    _dt: number,
    k: number,
    走: boolean,
    步: number,
    余步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    攻相 = 0
  ) {
    if (this.当前动作 === '死亡') return;

    if (是攻) {
      // 四段轻灵剑步连击（侧身引剑蓄力 -> 上步左臂平衡斜架 -> 扭腰甩腕光剑斜斩 -> 缓冲回位）
      const 相 = 攻相 || (t % 0.80) / 0.80;
      let 身Y = 0;
      let 前踏 = 0;
      let 身RX = 0;
      let 身RY = 0;
      let 身RZ = 0;
      let 左肩X = -0.18;
      let 左肩Z = -0.14;
      let 左肘X = -0.44;
      let 左肘Y = 0.08;
      let 右肩X = -0.28;
      let 右肩Y = 0;
      let 右肩Z = 0.14;
      let 右肘X = -0.64;
      let 剑腕X = 0;
      let 剑腕Z = 0;
      let 腿LX = 0;
      let 膝LX = 0.14;
      let 腿RX = 0;
      let 膝RX = 0.14;

      if (相 < 0.20) {
        const u = 平滑阶跃(0, 0.20, 相);
        身Y = -0.06 * u;
        前踏 = -0.06 * u;
        身RX = -0.10 * u;
        身RY = 0.36 * u;
        身RZ = -0.06 * u;
        左肩X = -0.18 - 0.28 * u;
        左肩Z = -0.14 - 0.18 * u;
        左肘X = -0.44 - 0.34 * u;
        左肘Y = 0.08 + 0.16 * u;
        右肩X = -0.28 - 0.72 * u;
        右肩Y = 0.24 * u;
        右肩Z = 0.14 + 0.56 * u;
        右肘X = -0.64 - 0.62 * u;
        剑腕X = -0.38 * u;
        腿LX = -0.18 * u;
        膝LX = 0.14 + 0.40 * u;
        腿RX = 0.16 * u;
        膝RX = 0.14 + 0.28 * u;
      } else if (相 < 0.44) {
        const u = 平滑阶跃(0.20, 0.44, 相);
        身Y = -0.06 + 0.08 * Math.sin(u * Math.PI);
        前踏 = -0.06 + 0.18 * u;
        身RX = -0.10 + 0.28 * u;
        身RY = 0.36 + 0.24 * u;
        身RZ = -0.06 + 0.14 * u;
        左肩X = -0.46 + 0.24 * u;
        左肩Z = -0.32 - 0.12 * u;
        左肘X = -0.78 + 0.32 * u;
        左肘Y = 0.24 - 0.18 * u;
        右肩X = -1.00 - 0.36 * u;
        右肩Y = 0.24 + 0.12 * u;
        右肩Z = 0.70 + 0.22 * u;
        右肘X = -1.26 - 0.12 * u;
        剑腕X = -0.38 - 0.10 * u;
        腿LX = -0.18 - 0.30 * u;
        膝LX = 0.54 - 0.06 * u;
        腿RX = 0.16 + 0.28 * u;
        膝RX = 0.42 - 0.16 * u;
      } else if (相 < 0.72) {
        const u = 平滑阶跃(0.44, 0.72, 相);
        const arc = Math.sin(u * Math.PI);
        身Y = 0.04 * arc - 0.04 * u;
        前踏 = 0.12 + 0.10 * u;
        身RX = 0.18 + 0.12 * arc;
        身RY = 0.60 - 1.14 * u;
        身RZ = 0.08 - 0.18 * u;
        左肩X = -0.22 + 0.52 * u;
        左肩Z = -0.44 + 0.10 * u;
        左肘X = -0.46 - 0.22 * u;
        左肘Y = 0.06 - 0.14 * u;
        右肩X = -1.36 + 0.68 * u;
        右肩Y = 0.36 - 0.68 * u;
        右肩Z = 0.92 - 1.56 * u;
        右肘X = -1.38 + 1.12 * u;
        剑腕X = -0.48 + 0.86 * u;
        剑腕Z = -0.48 * u;
        腿LX = -0.48 - 0.08 * u;
        膝LX = 0.48 + 0.08 * u;
        腿RX = 0.44 + 0.08 * u;
        膝RX = 0.26;
      } else {
        const u = 平滑阶跃(0.72, 1.0, 相);
        const arc = Math.sin(u * Math.PI);
        身Y = -0.04 * (1 - u);
        前踏 = 0.22 * (1 - u);
        身RX = 0.18 * (1 - u);
        身RY = -0.54 * (1 - u);
        身RZ = -0.10 * (1 - u);
        左肩X = 0.30 * (1 - u) + -0.18 * u;
        左肩Z = -0.34 * (1 - u) + -0.14 * u;
        左肘X = -0.68 * (1 - u) + -0.44 * u;
        左肘Y = -0.08 * (1 - u) + 0.08 * u;
        右肩X = -0.68 * (1 - u) + -0.28 * u + 0.16 * arc;
        右肩Y = -0.32 * (1 - u);
        右肩Z = -0.64 * (1 - u) + 0.14 * u;
        右肘X = -0.26 * (1 - u) + -0.64 * u;
        剑腕X = 0.38 * (1 - u);
        剑腕Z = -0.48 * (1 - u);
        腿LX = -0.56 * (1 - u);
        膝LX = 0.56 * (1 - u) + 0.14 * u;
        腿RX = 0.52 * (1 - u);
        膝RX = 0.26 * (1 - u) + 0.14 * u;
      }

      目标.身Y = 身Y * k;
      目标.身Z = 前踏 * k;
      目标.上身X = 身RX;
      目标.上身Y = 身RY;
      目标.上身Z = 身RZ;
      目标.头X = -身RX * 0.4;
      目标.头Y = -身RY * 0.65;
      目标.头Z = -身RZ * 0.5;
      目标.左肩X = 左肩X;
      目标.左肩Z = 左肩Z;
      目标.左肘X = 左肘X;
      目标.左肘Y = 左肘Y;
      目标.右肩X = 右肩X;
      目标.右肩Y = 右肩Y;
      目标.右肩Z = 右肩Z;
      目标.右肘X = 右肘X;
      目标.右腕X = 剑腕X;
      目标.右腕Z = 剑腕Z;
      目标.左腿X = 腿LX;
      目标.左膝X = 膝LX;
      目标.左踝X = -(目标.身旋X + 腿LX + 膝LX);
      目标.右腿X = 腿RX;
      目标.右膝X = 膝RX;
      目标.右踝X = -(目标.身旋X + 腿RX + 膝RX);
    } else if (走) {
      // 保持基础三关节异侧步态与脚踝贴地，左手自然摆臂平衡、右手持剑警戒
      目标.左肩X = -0.14 - 余步 * 0.52;
      目标.左肩Z = -0.12;
      目标.左肘X = -0.34 - Math.max(0, 余步) * 0.26;
      目标.左肘Y = 0.08;
      目标.右肩X = -0.28 + 余步 * 0.44;
      目标.右肩Z = 0.12;
      目标.右肘X = -0.56 - Math.max(0, -余步) * 0.22;
      目标.右腕X = 0.12 * 步;
    } else {
      const 息 = Math.sin(t * 2.5);
      目标.左肩X = -0.16 + 息 * 0.04;
      目标.左肩Z = -0.14;
      目标.左肘X = -0.42;
      目标.左肘Y = 0.08;
      目标.右肩X = -0.28 - 息 * 0.03;
      目标.右肩Z = 0.14;
      目标.右肘X = -0.62;
      目标.左腿X = -0.06;
      目标.左膝X = 0.14;
      目标.左踝X = -0.08;
      目标.右腿X = -0.06;
      目标.右膝X = 0.14;
      目标.右踝X = -0.08;
    }
  }

  protected 更新兵种动效(
    t: number,
    k: number,
    _走: boolean,
    _步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    攻相 = 0
  ) {
    if (this.当前动作 !== '死亡' && 是攻) {
      const 相 = 攻相 || (t % 0.80) / 0.80;
      const 轨进 = 相 >= 0.44 && 相 < 0.72 ? 平滑阶跃(0.44, 0.72, 相) : 0;
      this.更新攻击轨迹(相 >= 0.42 && 相 <= 0.88, 1, 轨进, 0x38bdf8, 0xe0f2fe, 1.05 * k, 0.72 * k, 0.20);
    } else {
      this.更新攻击轨迹(false, 1, 0, 0x38bdf8, 0xe0f2fe);
    }

    if (this.剑尖锚对象 && this.剑光锚) {
      this.上身枢.updateMatrixWorld(true);
      this.剑尖锚对象.getWorldPosition(_小兵锚点向量);
      this.上身枢.worldToLocal(_小兵锚点向量);
      this.剑光锚.position.copy(_小兵锚点向量);
    }
  }
}

// ---------- 红色套装（红黑配色 + 红黑斯巴达头盔 + 雕琢流线结构 + 无笑脸无鼻子） ----------

// 5. 红暴龙骑士（矫健窄腰猛龙坐骑+流线S颈长尾+雕琢窄吻颅骨+小圈斯巴达骑士）
export class 红暴龙骑士模型 extends 木娃娃侏儒小兵基类 {
  private 龙颅枢!: THREE.Group;
  private 龙下颌!: THREE.Group | null;
  private 龙臂左!: THREE.Group;
  private 龙臂右!: THREE.Group;
  private 龙肘左!: THREE.Group;
  private 龙肘右!: THREE.Group;
  private 龙腿左!: THREE.Group;
  private 龙腿右!: THREE.Group;
  private 龙膝左!: THREE.Group;
  private 龙膝右!: THREE.Group;
  private 龙踝左!: THREE.Group;
  private 龙踝右!: THREE.Group;
  private 龙躯根骨!: THREE.Bone;
  private 龙尾骨组!: THREE.Bone[];
  private 尾链态!: { x: number; vx: number; y: number; vy: number }[];
  private 龙态初始化 = false;
  private 龙态 = {
    骑Y: 0,
    骑Z: 0,
    骑RX: 0,
    骑RY: 0,
    骑RZ: 0,
    颅RX: 0,
    颅RY: 0,
    下颌X: 0.08,
    龙腿LX: -0.32,
    龙腿LY: 0,
    龙腿LZ: 0,
    龙膝LX: 0.62,
    龙踝LX: -0.30,
    龙腿RX: -0.32,
    龙腿RY: 0,
    龙腿RZ: 0,
    龙膝RX: 0.62,
    龙踝RX: -0.30,
    龙臂LX: -0.52,
    龙肘LX: -0.62,
    龙臂RX: -0.52,
    龙肘RX: -0.62,
  };

  constructor() {
    super('npc_red_rex', '红暴龙骑士', 'red', 2.25, 0.85);
    this.覆写攻击身姿 = true;
  }

  protected 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质) {
    this.龙颅枢 = new THREE.Group();
    this.龙臂左 = new THREE.Group();
    this.龙臂右 = new THREE.Group();
    this.龙肘左 = new THREE.Group();
    this.龙肘右 = new THREE.Group();
    this.龙腿左 = new THREE.Group();
    this.龙腿右 = new THREE.Group();
    this.龙膝左 = new THREE.Group();
    this.龙膝右 = new THREE.Group();
    this.龙踝左 = new THREE.Group();
    this.龙踝右 = new THREE.Group();
    this.龙态初始化 = false;
    this.尾链态 = [
      { x: 0.04, vx: 0, y: 0, vy: 0 },
      { x: 0.03, vx: 0, y: 0, vy: 0 },
      { x: 0.02, vx: 0, y: 0, vy: 0 },
      { x: 0.02, vx: 0, y: 0, vy: 0 },
    ];

    // 更高大威猛的暴龙坐骑比例（骑士腿部收拢贴合胯部，双肩微收贴胸，消除分离感）
    const m = 1.82 * k;
    this.坐姿高度偏 = 0.92;
    this.上身枢.position.set(0, 0.85 * m, 0.01 * m);
    this.腿左.position.set(-0.132 * m, 0.85 * m, 0.02 * m);
    this.腿右.position.set(0.132 * m, 0.85 * m, 0.02 * m);
    this.肩左.position.x = -0.228 * p;
    this.肩右.position.x = 0.228 * p;

    // 骑士腰胯至大腿衔接甲裙（消除骑士腰与跨坐大腿间的悬空缝隙）
    const 胯裙形 = new THREE.Shape();
    胯裙形.moveTo(-0.075 * p, 0.02 * p);
    胯裙形.lineTo(0.075 * p, 0.02 * p);
    胯裙形.quadraticCurveTo(0.095 * p, -0.08 * p, 0.060 * p, -0.16 * p);
    胯裙形.lineTo(-0.060 * p, -0.16 * p);
    胯裙形.quadraticCurveTo(-0.095 * p, -0.08 * p, -0.075 * p, 0.02 * p);
    胯裙形.closePath();
    const 胯裙几 = 居中挤出(胯裙形, 0.036 * p, 0.010 * p, 0.010 * p, 3);
    for (const sx of [-1, 1]) {
      const 髋桥球 = new THREE.Mesh(new THREE.SphereGeometry(0.074 * p, 12, 10), 配色.深衬材);
      髋桥球.position.set(sx * 0.195 * p, 0.01 * p, 0.01 * p);
      const 侧胯裙 = new THREE.Mesh(胯裙几, 配色.副甲材);
      侧胯裙.position.set(sx * 0.245 * p, -0.02 * p, 0.015 * p);
      侧胯裙.rotation.y = sx * Math.PI * 0.5;
      侧胯裙.rotation.x = sx * 0.26;
      this.上身枢.add(髋桥球, 侧胯裙);
    }
    for (const 腿枢 of [this.腿左, this.腿右]) {
      const 髋关节球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * p, 10, 8), 配色.副甲材);
      髋关节球.scale.set(1.0, 0.9, 1.08);
      腿枢.add(髋关节球);
    }

    const 龙赤甲 = 配色.主甲材;
    const 龙玄黑 = 配色.深衬材;
    const 龙黑甲 = 配色.副甲材;
    const 龙牙白 = 光滑着色(0xfef2f2);

    // 五段骨骼蒙皮暴龙躯干+长鞭尾（无缝弯曲丝滑IK摆尾）
    this.龙躯根骨 = new THREE.Bone();
    this.龙躯根骨.position.set(0, 0.66 * m, -0.08 * m);
    const 龙尾一骨 = new THREE.Bone();
    龙尾一骨.position.set(0, 0, -0.32 * m);
    const 龙尾二骨 = new THREE.Bone();
    龙尾二骨.position.set(0, 0.02 * m, -0.32 * m);
    const 龙尾三骨 = new THREE.Bone();
    龙尾三骨.position.set(0, 0.01 * m, -0.32 * m);
    const 龙尾梢骨 = new THREE.Bone();
    龙尾梢骨.position.set(0, -0.02 * m, -0.30 * m);
    this.龙躯根骨.add(龙尾一骨);
    龙尾一骨.add(龙尾二骨);
    龙尾二骨.add(龙尾三骨);
    龙尾三骨.add(龙尾梢骨);
    this.龙尾骨组 = [龙尾一骨, 龙尾二骨, 龙尾三骨, 龙尾梢骨];

    const 龙躯尾 = new THREE.SkinnedMesh(创建暴龙肌肉躯干几何(m), 龙赤甲);
    龙躯尾.castShadow = true;
    龙躯尾.frustumCulled = false;
    龙躯尾.add(this.龙躯根骨);
    this.骑乘枢.add(龙躯尾);
    龙躯尾.updateMatrixWorld(true);
    const 龙骨架 = new THREE.Skeleton([this.龙躯根骨, 龙尾一骨, 龙尾二骨, 龙尾三骨, 龙尾梢骨]);
    龙躯尾.bind(龙骨架);

    // 紧贴胸喉腹脊曲线的分节玄黑胸甲龙鳞（顺胸弧嵌合，绝不悬空）
    const 胸鳞坐标: [number, number, number, number][] = [
      [0.625, 0.14, 0.115, 0.42],
      [0.680, 0.25, 0.105, 0.62],
      [0.748, 0.34, 0.094, 0.85],
      [0.822, 0.42, 0.082, 1.05],
    ];
    for (const [py, pz, pr, rx] of 胸鳞坐标) {
      const 鳞 = new THREE.Mesh(new THREE.SphereGeometry(pr * m, 14, 10), 龙黑甲);
      鳞.scale.set(0.96, 0.45, 0.86);
      鳞.rotation.x = rx;
      鳞.position.set(0, py * m, pz * m);
      this.骑乘枢.add(鳞);
    }

    // 紧扣窄背的弧形战鞍 + 弯管缰绳
    const 鞍形 = new THREE.Shape();
    鞍形.moveTo(-0.14 * m, 0.05 * m);
    鞍形.quadraticCurveTo(0, -0.04 * m, 0.14 * m, 0.06 * m);
    鞍形.lineTo(0.12 * m, 0.01 * m);
    鞍形.quadraticCurveTo(0, -0.07 * m, -0.12 * m, 0.01 * m);
    鞍形.closePath();
    const 战鞍 = new THREE.Mesh(居中挤出(鞍形, 0.25 * m, 0.012 * m, 0.010 * m), 龙玄黑);
    战鞍.rotation.y = Math.PI / 2;
    战鞍.position.set(0, 0.855 * m, 0.01 * m);
    const 缰绳几 = 创建弯管几何(
      [
        new THREE.Vector3(-0.12 * m, 0.94 * m, 0.16 * m),
        new THREE.Vector3(-0.14 * m, 0.95 * m, 0.31 * m),
        new THREE.Vector3(0, 0.96 * m, 0.45 * m),
        new THREE.Vector3(0.14 * m, 0.95 * m, 0.31 * m),
        new THREE.Vector3(0.12 * m, 0.94 * m, 0.16 * m),
      ],
      0.012 * m,
      0.012 * m,
      18,
      6
    );
    const 缰绳 = new THREE.Mesh(缰绳几, 配色.饰边材);
    this.骑乘枢.add(战鞍, 缰绳);

    // 顺着矫健背脊到长尾排列的弯刀棘刺（分别挂在对应尾骨上，随摆尾柔顺弯曲）
    const 背刺形 = new THREE.Shape();
    背刺形.moveTo(-0.048 * m, 0);
    背刺形.quadraticCurveTo(-0.015 * m, 0.12 * m, -0.068 * m, 0.16 * m);
    背刺形.quadraticCurveTo(0.04 * m, 0.085 * m, 0.055 * m, 0);
    背刺形.closePath();
    const 背刺几 = 居中挤出(背刺形, 0.022 * m, 0.005 * m, 0.005 * m);
    const 棘刺布局: { 骨: THREE.Bone; y: number; z: number; 缩: number }[] = [
      { 骨: this.龙躯根骨, y: 0.18 * m, z: -0.10 * m, 缩: 1.0 },
      { 骨: 龙尾一骨, y: 0.175 * m, z: 0.03 * m, 缩: 0.90 },
      { 骨: 龙尾一骨, y: 0.165 * m, z: -0.15 * m, 缩: 0.80 },
      { 骨: 龙尾二骨, y: 0.135 * m, z: -0.02 * m, 缩: 0.68 },
      { 骨: 龙尾二骨, y: 0.115 * m, z: -0.20 * m, 缩: 0.56 },
      { 骨: 龙尾三骨, y: 0.095 * m, z: -0.06 * m, 缩: 0.45 },
    ];
    for (let i = 0; i < 棘刺布局.length; i++) {
      const 项 = 棘刺布局[i];
      const 刺 = new THREE.Mesh(背刺几, 龙玄黑);
      刺.scale.set(项.缩, 项.缩, 项.缩);
      刺.rotation.y = Math.PI / 2;
      刺.position.set(0, 项.y, 项.z);
      项.骨.add(刺);
    }

    // 窄吻猛禽型暴龙颅骨 + 颈枕过渡肌球（转动俯仰不漏接缝）
    this.龙颅枢.position.set(0, 0.97 * m, 0.46 * m);
    const 头颈过渡 = new THREE.Mesh(new THREE.SphereGeometry(0.115 * m, 14, 12), 龙赤甲);
    头颈过渡.scale.set(0.92, 1.04, 1.15);
    头颈过渡.position.set(0, -0.005 * m, -0.04 * m);
    this.龙颅枢.add(头颈过渡);

    const 上颅 = new THREE.Mesh(创建暴龙颅骨几何(m), 龙赤甲);
    上颅.position.set(0, 0.04 * m, 0.06 * m);
    上颅.castShadow = true;
    this.龙颅枢.add(上颅);

    this.龙下颌 = new THREE.Group();
    this.龙下颌.position.set(0, -0.03 * m, -0.01 * m);
    const 下颌几 = 创建暴龙颅骨几何(m * 0.86);
    下颌几.scale(0.86, -0.52, 0.92);
    const 下颌 = new THREE.Mesh(下颌几, 龙玄黑);
    下颌.position.set(0, -0.02 * m, 0.12 * m);
    this.龙下颌.add(下颌);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const 牙偏 = (0.062 - i * 0.009) * m;
        const 下牙 = new THREE.Mesh(new THREE.ConeGeometry(0.014 * m, 0.046 * m, 6), 龙牙白);
        下牙.position.set(sx * 牙偏, 0.015 * m, (0.07 + i * 0.060) * m);
        const 上牙 = new THREE.Mesh(new THREE.ConeGeometry(0.016 * m, 0.052 * m, 6), 龙牙白);
        上牙.rotation.x = Math.PI;
        上牙.position.set(sx * (牙偏 + 0.008 * m), -0.004 * m, (0.04 + i * 0.062) * m);
        this.龙下颌.add(下牙);
        this.龙颅枢.add(上牙);
      }
    }
    for (const sx of [-1, 1]) {
      const 龙眼 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * m, 8, 8), 配色.光效材);
      龙眼.position.set(sx * 0.094 * m, 0.075 * m, 0.10 * m);
      this.龙颅枢.add(龙眼);
    }
    this.龙颅枢.add(this.龙下颌);
    this.骑乘枢.add(this.龙颅枢);

    // 深嵌胸肌的有机曲线双节暴龙前爪（肩肌球 -> 弯曲上臂 -> 同色肘球 -> 弯曲前臂+弯爪，告别悬空机械方块）
    for (const [sx, 臂枢, 肘枢] of [
      [-1, this.龙臂左, this.龙肘左],
      [1, this.龙臂右, this.龙肘右],
    ] as const) {
      臂枢.position.set(sx * 0.122 * m, 0.66 * m, 0.16 * m);
      const 肩肌 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * m, 12, 10), 龙赤甲);
      const 肘位 = new THREE.Vector3(sx * 0.024 * m, -0.112 * m, 0.012 * m);
      const 上臂 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.018 * m, -0.055 * m, 0.015 * m),
            肘位,
          ],
          0.044 * m,
          0.031 * m,
          10,
          8
        ),
        龙赤甲
      );
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * m, 10, 8), 龙赤甲);
      肘球.position.copy(肘位);
      臂枢.add(肩肌, 上臂, 肘球);

      肘枢.position.copy(肘位);
      const 小臂 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, -0.052 * m, 0.014 * m),
            new THREE.Vector3(0, -0.098 * m, 0.022 * m),
          ],
          0.030 * m,
          0.020 * m,
          10,
          8
        ),
        龙赤甲
      );
      const 前掌 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * m, 8, 8), 龙玄黑);
      前掌.position.set(0, -0.100 * m, 0.024 * m);
      肘枢.add(小臂, 前掌);
      for (const cx of [-0.012, 0.012]) {
        const 弯爪 = new THREE.Mesh(
          创建弯管几何(
            [
              new THREE.Vector3(cx * m, -0.100 * m, 0.024 * m),
              new THREE.Vector3(cx * m, -0.118 * m, 0.046 * m),
              new THREE.Vector3(cx * m, -0.140 * m, 0.050 * m),
            ],
            0.010 * m,
            0.002 * m,
            8,
            6
          ),
          配色.金属件
        );
        肘枢.add(弯爪);
      }
      臂枢.add(肘枢);
      this.骑乘枢.add(臂枢);
    }

    // 肌肉流线强壮三段趾行恐龙后腿（深嵌髋股肌球 -> 弯曲大腿 -> 同色膝肌 -> 弯曲小腿 -> 同色踝肌 -> 三趾爪，精准踩地 y = 0）
    for (const [sx, 腿枢, 膝枢, 踝枢] of [
      [-1, this.龙腿左, this.龙膝左, this.龙踝左],
      [1, this.龙腿右, this.龙膝右, this.龙踝右],
    ] as const) {
      腿枢.position.set(sx * 0.138 * m, 0.63 * m, -0.11 * m);
      const 股臀肌 = new THREE.Mesh(new THREE.SphereGeometry(0.132 * m, 14, 12), 龙赤甲);
      股臀肌.scale.set(0.84, 1.18, 1.30);
      股臀肌.position.set(sx * 0.012 * m, -0.04 * m, 0.0);
      股臀肌.castShadow = true;

      const 膝位 = new THREE.Vector3(sx * 0.028 * m, -0.31 * m, 0.01 * m);
      const 大腿 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.024 * m, -0.155 * m, 0.036 * m),
            膝位,
          ],
          0.110 * m,
          0.062 * m,
          12,
          10
        ),
        龙赤甲
      );
      大腿.castShadow = true;
      const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.064 * m, 12, 10), 龙赤甲);
      膝球.position.copy(膝位);
      腿枢.add(股臀肌, 大腿, 膝球);

      膝枢.position.copy(膝位);
      const 踝位 = new THREE.Vector3(0, -0.29 * m, -0.01 * m);
      const 小腿 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, -0.13 * m, -0.026 * m),
            踝位,
          ],
          0.062 * m,
          0.042 * m,
          12,
          10,
          (u) => 1 + Math.sin(u * Math.PI) * 0.16
        ),
        龙赤甲
      );
      小腿.castShadow = true;
      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * m, 10, 8), 龙赤甲);
      踝球.position.copy(踝位);
      膝枢.add(小腿, 踝球);

      踝枢.position.copy(踝位);
      const 龙掌 = new THREE.Mesh(new THREE.SphereGeometry(0.080 * m, 12, 10), 龙玄黑);
      龙掌.scale.set(0.95, 0.41, 1.40);
      龙掌.position.set(0, -0.020 * m, 0.025 * m);
      踝枢.add(龙掌);
      for (const tx of [-0.048, 0, 0.048]) {
        const 趾爪几 = 创建弯管几何(
          [
            new THREE.Vector3(tx * m, -0.018 * m, 0.075 * m),
            new THREE.Vector3(tx * 1.12 * m, -0.018 * m, 0.145 * m),
            new THREE.Vector3(tx * 1.18 * m, -0.048 * m, 0.188 * m),
          ],
          0.018 * m,
          0.003 * m,
          8,
          6
        );
        const 趾爪 = new THREE.Mesh(趾爪几, 配色.金属件);
        踝枢.add(趾爪);
      }
      膝枢.add(踝枢);
      腿枢.add(膝枢);
      this.骑乘枢.add(腿枢);
    }

    for (const sx of [-1, 1]) {
      const 骑肩 = new THREE.Mesh(
        new THREE.SphereGeometry(0.112 * p, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        配色.深衬材
      );
      骑肩.position.set(sx * 0.015 * p, 0.008 * p, 0);
      const 肩角几 = 创建弯管几何(
        [
          new THREE.Vector3(sx * 0.02 * p, 0.08 * p, 0),
          new THREE.Vector3(sx * 0.06 * p, 0.13 * p, -0.01 * p),
          new THREE.Vector3(sx * 0.08 * p, 0.18 * p, -0.02 * p),
        ],
        0.032 * p,
        0.006 * p,
        8,
        8
      );
      const 肩刺 = new THREE.Mesh(肩角几, 配色.主甲材);
      (sx < 0 ? this.肩左 : this.肩右).add(骑肩, 肩刺);
    }

    // 车削骑兵长矛挂载在右腕枢（可随骑士手肘与手腕灵活举枪蓄势与直刺）
    const 枪线 = [
      new THREE.Vector2(0.022 * p, -0.22 * p),
      new THREE.Vector2(0.024 * p, 0.25 * p),
      new THREE.Vector2(0.115 * p, 0.34 * p),
      new THREE.Vector2(0.038 * p, 0.50 * p),
      new THREE.Vector2(0.052 * p, 0.54 * p),
      new THREE.Vector2(0.004 * p, 0.96 * p),
    ];
    const 骑枪几 = new THREE.LatheGeometry(枪线, 14);
    骑枪几.rotateX(Math.PI / 2);
    const 骑枪枢 = new THREE.Group();
    骑枪枢.position.set(0, -0.025 * p, 0.02 * p);
    const 骑枪 = new THREE.Mesh(骑枪几, 配色.金属件);
    const 护盘红环 = new THREE.Mesh(new THREE.TorusGeometry(0.105 * p, 0.018 * p, 8, 14), 配色.主甲材);
    护盘红环.position.set(0, 0, 0.34 * p);
    骑枪枢.add(骑枪, 护盘红环);
    this.腕右.add(骑枪枢);
    this.骑乘枢.add(this.上身枢, this.腿左, this.腿右);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    t: number,
    _dt: number,
    _k: number,
    走: boolean,
    步: number,
    _余步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0
  ) {
    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.80);
      const d = 亡.终倒;
      目标.上身X = 0.34 * d;
      目标.左肩X = -0.45 + 0.35 * d;
      目标.左肩Z = -0.45 * d;
      目标.左肘X = -0.78 + 0.40 * d;
      目标.右肩X = -0.24 + 0.56 * d;
      目标.右肩Z = 0.45 * d;
      目标.右肘X = -0.78 + 0.40 * d;
      目标.左腿X = -0.68;
      目标.左腿Z = -0.34;
      目标.左膝X = 1.05;
      目标.左踝X = -0.32;
      目标.右腿X = -0.68;
      目标.右腿Z = 0.34;
      目标.右膝X = 1.05;
      目标.右踝X = -0.32;
      return;
    }

    const 颠 = 走 ? 步 * 0.08 : 0;
    目标.身Y = 0;
    目标.身Z = 0;
    目标.身旋X = 0;
    目标.身旋Y = 0;
    目标.左腿X = -0.68 + 颠;
    目标.左腿Z = -0.34;
    目标.左膝X = 1.05 - 颠 * 0.8;
    目标.左踝X = -0.32;
    目标.右腿X = -0.68 + 颠;
    目标.右腿Z = 0.34;
    目标.右膝X = 1.05 - 颠 * 0.8;
    目标.右踝X = -0.32;

    if (是攻) {
      const 蓄 = Math.max(0, -攻摆);
      const 咬 = Math.max(0, 攻摆);
      目标.上身X = -0.14 * 蓄 + 0.28 * 咬;
      目标.上身Y = 0.28 * 蓄 - 0.30 * 咬;
      目标.左肩X = -0.46 - 0.14 * 蓄;
      目标.左肩Z = 0;
      目标.左肘X = -0.84 + 0.16 * 咬;
      目标.左腕X = 0.16;
      目标.右肩X = -0.32 - 1.05 * 蓄 + 0.24 * 咬;
      目标.右肩Z = 0.20 * 蓄;
      目标.右肘X = -0.82 - 0.42 * 蓄 + 0.64 * 咬;
      目标.右腕X = 0.42 - 0.62 * 蓄 + 0.38 * 咬;
    } else {
      const 息 = Math.sin(t * 2.6) * 0.04;
      目标.上身X = 走 ? 0.08 : 0.02 + 息;
      目标.上身Y = 0;
      目标.左肩X = -0.44 + 颠 * 0.6;
      目标.左肩Z = 0;
      目标.左肘X = -0.82;
      目标.左腕X = 0.16;
      目标.右肩X = -0.24 - 颠 * 0.5;
      目标.右肩Z = 0;
      目标.右肘X = -0.78;
      目标.右腕X = 0.52;
    }
  }

  protected 更新兵种动效(
    t: number,
    k: number,
    走: boolean,
    步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0,
    _攻相 = 0,
    dt = 0.016,
    余步 = 0
  ) {
    let 骑Y = 0;
    let 骑Z = 0;
    let 骑RX = 0;
    let 骑RY = 0;
    let 骑RZ = 0;
    let 颅RX = Math.sin(t * 2.5) * 0.04;
    let 颅RY = 0;
    let 下颌X = 0.08 + Math.max(0, Math.sin(t * 3.6)) * 0.14;
    let 龙腿LX = -0.32;
    let 龙腿LY = 0;
    let 龙腿LZ = 0;
    let 龙膝LX = 0.62;
    let 龙踝LX = -0.30;
    let 龙腿RX = -0.32;
    let 龙腿RY = 0;
    let 龙腿RZ = 0;
    let 龙膝RX = 0.62;
    let 龙踝RX = -0.30;
    let 龙臂LX = -0.52;
    let 龙肘LX = -0.62;
    let 龙臂RX = -0.52;
    let 龙肘RX = -0.62;

    const 尾目标X = [0.03, 0.03, 0.02, 0.02];
    const 尾目标Y = [0, 0, 0, 0];

    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.80);
      const d = 亡.终倒;
      颅RX = -0.34 * 亡.蓄 + 0.28 * d;
      下颌X = 0.54 * 亡.蓄 + 0.36 * d;
      龙腿LX = -0.32 - 0.36 * 亡.蓄 * (1 - 亡.倒) + 0.24 * d;
      龙膝LX = 0.62 + 0.38 * 亡.蓄 * (1 - 亡.倒);
      龙腿RX = -0.32 - 0.24 * 亡.蓄 * (1 - 亡.倒) - 0.18 * d;
      龙膝RX = 0.62 + 0.28 * 亡.蓄 * (1 - 亡.倒);
      龙臂LX = -0.28;
      龙肘LX = -0.38;
      龙臂RX = -0.28;
      龙肘RX = -0.38;
      尾目标X[0] = -0.22 * d;
      尾目标X[1] = -0.16 * d;
      尾目标X[2] = 0.08 * d;
      尾目标X[3] = 0.12 * d;
      尾目标Y[0] = 0.12 * d;
      尾目标Y[1] = 0.16 * d;
      尾目标Y[2] = 0.18 * d;
      尾目标Y[3] = 0.16 * d;
    } else if (是攻) {
      const 蓄 = Math.max(0, -攻摆);
      const 咬 = Math.max(0, 攻摆);
      骑RX = -0.16 * 蓄 + 0.18 * 咬;
      骑Z = (-0.06 * 蓄 + 0.22 * 攻冲) * k;
      颅RX = -0.24 * 蓄 + 0.22 * 咬;
      下颌X = 0.48 * 蓄 + 0.04 * (1 - 咬);
      龙腿LX = -0.32 - 0.38 * 咬 + 0.22 * 蓄;
      龙膝LX = 0.62 + 0.44 * 咬;
      龙踝LX = -(骑RX + 龙腿LX + 龙膝LX);
      龙腿RX = -0.32 + 0.34 * 咬 - 0.20 * 蓄;
      龙膝RX = 0.62 + 0.24 * 蓄;
      龙踝RX = -(骑RX + 龙腿RX + 龙膝RX);
      龙臂LX = -0.42 - 0.38 * 蓄 + 0.48 * 咬;
      龙肘LX = -0.78 + 0.36 * 咬;
      龙臂RX = -0.42 - 0.38 * 蓄 + 0.48 * 咬;
      龙肘RX = -0.78 + 0.36 * 咬;
      for (let i = 0; i < 4; i++) {
        尾目标X[i] = -0.14 * 蓄 + (0.12 + i * 0.04) * 咬;
        尾目标Y[i] = (0.14 + i * 0.05) * 蓄 - (0.16 + i * 0.06) * 咬;
      }
    } else if (走) {
      const 抬左 = Math.max(0, 步);
      const 抬右 = Math.max(0, -步);
      const 左地态 = 平滑阶跃(0.16, -0.05, 步);
      const 右地态 = 平滑阶跃(0.16, -0.05, -步);
      const 相 = this.步态相;
      const 双步 = Math.cos(相 * 2);

      // 倒立摆重心起伏：单腿支撑过顶最高，双腿跨步最宽处柔和下沉踩实
      骑Y = (Math.pow(Math.abs(步), 0.85) * 0.062 - Math.abs(余步) * 0.042) * k;
      骑RX = 0.055 + 双步 * 0.028;
      骑RY = -余步 * 0.065;
      骑RZ = -步 * 0.045;
      // 头颅稳定追踪前方视平线（反向微抵消躯干俯仰与扭转，呈现掠食兽锁定视感）
      颅RX = -骑RX * 0.55 + Math.sin(相 * 2 - 0.4) * 0.025;
      颅RY = -骑RY * 0.72;

      龙腿LX = -0.32 + 余步 * 0.54 - 抬左 * 0.20;
      龙腿LY = -骑RY * 0.65;
      龙腿LZ = -骑RZ * 0.75;
      龙膝LX = 0.62 + 抬左 * 0.68;
      龙踝LX = 0.24 * 抬左 * (1 - 左地态) + -(骑RX + 龙腿LX + 龙膝LX) * 左地态;

      龙腿RX = -0.32 - 余步 * 0.54 - 抬右 * 0.20;
      龙腿RY = -骑RY * 0.65;
      龙腿RZ = -骑RZ * 0.75;
      龙膝RX = 0.62 + 抬右 * 0.68;
      龙踝RX = 0.24 * 抬右 * (1 - 右地态) + -(骑RX + 龙腿RX + 龙膝RX) * 右地态;

      龙臂LX = -0.52 - 余步 * 0.28;
      龙肘LX = -0.62 - Math.max(0, 余步) * 0.22;
      龙臂RX = -0.52 + 余步 * 0.28;
      龙肘RX = -0.62 - Math.max(0, -余步) * 0.22;

      // 符合IK力学的行进平衡摆尾：尾根反向配平支撑腿重心与骨盆扭转，沿4节尾骨耦合行波延迟
      const 摆幅 = 0.16;
      尾目标Y[0] = -步 * 摆幅 + 余步 * 0.06;
      尾目标Y[1] = -Math.sin(相 - 0.58) * (摆幅 * 0.95);
      尾目标Y[2] = -Math.sin(相 - 1.18) * (摆幅 * 1.10);
      尾目标Y[3] = -Math.sin(相 - 1.82) * (摆幅 * 1.25);

      尾目标X[0] = 0.05 - 双步 * 0.065;
      尾目标X[1] = 0.04 - Math.cos(相 * 2 - 0.55) * 0.060;
      尾目标X[2] = 0.03 - Math.cos(相 * 2 - 1.15) * 0.068;
      尾目标X[3] = 0.03 - Math.cos(相 * 2 - 1.75) * 0.075;
    } else {
      for (let i = 0; i < 4; i++) {
        尾目标Y[i] = Math.sin(t * 1.45 - i * 0.65) * (0.038 + i * 0.016);
        尾目标X[i] = 0.035 + Math.sin(t * 2.1 - i * 0.55) * 0.032;
      }
    }

    const 率 = this.当前动作 === '死亡' ? 22 : 是攻 ? 22 : 走 ? 16 : 9;
    const rs = this.龙态;
    if (!this.龙态初始化) {
      this.龙态初始化 = true;
      rs.骑Y = 骑Y;
      rs.骑Z = 骑Z;
      rs.骑RX = 骑RX;
      rs.骑RY = 骑RY;
      rs.骑RZ = 骑RZ;
      rs.颅RX = 颅RX;
      rs.颅RY = 颅RY;
      rs.下颌X = 下颌X;
      rs.龙腿LX = 龙腿LX;
      rs.龙腿LY = 龙腿LY;
      rs.龙腿LZ = 龙腿LZ;
      rs.龙膝LX = 龙膝LX;
      rs.龙踝LX = 龙踝LX;
      rs.龙腿RX = 龙腿RX;
      rs.龙腿RY = 龙腿RY;
      rs.龙腿RZ = 龙腿RZ;
      rs.龙膝RX = 龙膝RX;
      rs.龙踝RX = 龙踝RX;
      rs.龙臂LX = 龙臂LX;
      rs.龙肘LX = 龙肘LX;
      rs.龙臂RX = 龙臂RX;
      rs.龙肘RX = 龙肘RX;
      for (let i = 0; i < 4; i++) {
        this.尾链态[i].x = 尾目标X[i];
        this.尾链态[i].vx = 0;
        this.尾链态[i].y = 尾目标Y[i];
        this.尾链态[i].vy = 0;
      }
    } else {
      rs.骑Y = 平滑阻尼(rs.骑Y, 骑Y, 率, dt);
      rs.骑Z = 平滑阻尼(rs.骑Z, 骑Z, 率, dt);
      rs.骑RX = 平滑阻尼(rs.骑RX, 骑RX, 率, dt);
      rs.骑RY = 平滑阻尼(rs.骑RY, 骑RY, 率, dt);
      rs.骑RZ = 平滑阻尼(rs.骑RZ, 骑RZ, 率, dt);
      rs.颅RX = 平滑阻尼(rs.颅RX, 颅RX, 率, dt);
      rs.颅RY = 平滑阻尼(rs.颅RY, 颅RY, 率, dt);
      rs.下颌X = 平滑阻尼(rs.下颌X, 下颌X, 率, dt);
      rs.龙腿LX = 平滑阻尼(rs.龙腿LX, 龙腿LX, 率, dt);
      rs.龙腿LY = 平滑阻尼(rs.龙腿LY, 龙腿LY, 率, dt);
      rs.龙腿LZ = 平滑阻尼(rs.龙腿LZ, 龙腿LZ, 率, dt);
      rs.龙膝LX = 平滑阻尼(rs.龙膝LX, 龙膝LX, 率, dt);
      rs.龙踝LX = 平滑阻尼(rs.龙踝LX, 龙踝LX, 率, dt);
      rs.龙腿RX = 平滑阻尼(rs.龙腿RX, 龙腿RX, 率, dt);
      rs.龙腿RY = 平滑阻尼(rs.龙腿RY, 龙腿RY, 率, dt);
      rs.龙腿RZ = 平滑阻尼(rs.龙腿RZ, 龙腿RZ, 率, dt);
      rs.龙膝RX = 平滑阻尼(rs.龙膝RX, 龙膝RX, 率, dt);
      rs.龙踝RX = 平滑阻尼(rs.龙踝RX, 龙踝RX, 率, dt);
      rs.龙臂LX = 平滑阻尼(rs.龙臂LX, 龙臂LX, 率, dt);
      rs.龙肘LX = 平滑阻尼(rs.龙肘LX, 龙肘LX, 率, dt);
      rs.龙臂RX = 平滑阻尼(rs.龙臂RX, 龙臂RX, 率, dt);
      rs.龙肘RX = 平滑阻尼(rs.龙肘RX, 龙肘RX, 率, dt);

      // 二阶弹簧阻尼链更新4节尾骨（子步积分保证任何帧率丝滑稳定且带随动惯性）
      const subDt = dt * 0.5;
      for (let step = 0; step < 2; step++) {
        for (let i = 0; i < 4; i++) {
          const st = this.尾链态[i];
          const 刚度 = 96 - i * 16;
          const 阻尼 = 12.2 - i * 1.4;
          const 驱Y = 尾目标Y[i] + (i > 0 ? this.尾链态[i - 1].y * 0.24 : 0);
          const 驱X = 尾目标X[i] + (i > 0 ? this.尾链态[i - 1].x * 0.20 : 0);
          const ay = 刚度 * (驱Y - st.y) - 阻尼 * st.vy;
          const ax = 刚度 * (驱X - st.x) - 阻尼 * st.vx;
          st.vy += ay * subDt;
          st.y += st.vy * subDt;
          st.vx += ax * subDt;
          st.x += st.vx * subDt;
        }
      }
    }

    this.骑乘枢.position.set(0, rs.骑Y, rs.骑Z);
    this.骑乘枢.rotation.set(rs.骑RX, rs.骑RY, rs.骑RZ);
    this.龙颅枢.rotation.set(rs.颅RX, rs.颅RY, 0);
    if (this.龙下颌) this.龙下颌.rotation.x = rs.下颌X;
    this.龙腿左.rotation.set(rs.龙腿LX, rs.龙腿LY, rs.龙腿LZ);
    this.龙膝左.rotation.x = rs.龙膝LX;
    this.龙踝左.rotation.x = rs.龙踝LX;
    this.龙腿右.rotation.set(rs.龙腿RX, rs.龙腿RY, rs.龙腿RZ);
    this.龙膝右.rotation.x = rs.龙膝RX;
    this.龙踝右.rotation.x = rs.龙踝RX;
    this.龙臂左.rotation.x = rs.龙臂LX;
    this.龙肘左.rotation.x = rs.龙肘LX;
    this.龙臂右.rotation.x = rs.龙臂RX;
    this.龙肘右.rotation.x = rs.龙肘RX;
    for (let i = 0; i < this.龙尾骨组.length; i++) {
      this.龙尾骨组[i].rotation.x = this.尾链态[i].x;
      this.龙尾骨组[i].rotation.y = this.尾链态[i].y;
    }
  }
}

// 6. 红狙击弩车（大型攻城战车底盘+双扭力绞盘桶+大型复合弯弩臂+可动拉弦巨箭）
export class 红狙击弩车模型 extends 木娃娃侏儒小兵基类 {
  private 轮组!: THREE.Group[];
  private 弯弩臂!: THREE.Mesh | null;
  private 巨箭组!: THREE.Group;
  private 左弦杆!: THREE.Mesh | null;
  private 右弦杆!: THREE.Mesh | null;
  private 弦扣块!: THREE.Mesh | null;
  private 绞盘轮!: THREE.Mesh | null;
  private 弩车倍!: number;
  private 弩车态初始化 = false;
  private 弩车态 = {
    拉度: 0.76,
    车Y: 0,
    车Z: 0,
    车RX: 0,
    身偏X: 0,
    身偏Y: 0.45,
    身偏Z: -0.46,
  };

  constructor() {
    super('npc_red_ballista', '红狙击弩车', 'red', 1.62, 0.84);
    this.覆写攻击身姿 = true;
  }

  protected 搭建兵种装备(k: number, p: number, 配色: 小兵阵营材质) {
    this.轮组 = [];
    this.巨箭组 = new THREE.Group();
    this.弯弩臂 = null;
    this.左弦杆 = null;
    this.右弦杆 = null;
    this.弦扣块 = null;
    this.绞盘轮 = null;
    this.弩车态初始化 = false;
    const b = 1.44 * k;
    this.弩车倍 = b;

    this.骑乘枢.add(this.上身枢);
    this.坐姿高度偏 = 0.24;
    this.上身枢.position.set(0, 0.45 * b, -0.46 * b);
    this.腿左.visible = false;
    this.腿右.visible = false;

    // 1. 低伏重装战车底盘（上沿不超过 y = 0.48*b，让出上方清晰开阔的架弩与拉弦视野）
    const 车盘形 = new THREE.Shape();
    车盘形.moveTo(-0.58 * b, -0.07 * b);
    车盘形.lineTo(0.54 * b, -0.07 * b);
    车盘形.quadraticCurveTo(0.62 * b, 0.10 * b, 0.48 * b, 0.18 * b);
    车盘形.lineTo(0.30 * b, 0.04 * b);
    车盘形.lineTo(-0.54 * b, 0.04 * b);
    车盘形.closePath();
    const 车盘 = new THREE.Mesh(居中挤出(车盘形, 0.68 * b, 0.020 * b, 0.016 * b), 配色.深衬材);
    车盘.rotation.y = -Math.PI / 2;
    车盘.position.set(0, 0.30 * b, 0.02 * b);
    车盘.castShadow = true;

    const 前盾组 = new THREE.Group();
    前盾组.position.set(0, 0.38 * b, 0.56 * b);
    const 前甲盾 = new THREE.Mesh(创建弧面盾牌几何(0.76 * b, 0.26 * b, 0.050 * b, 0.045 * b), 配色.主甲材);
    const 前盾钢边 = new THREE.Mesh(创建弧面盾牌几何(0.60 * b, 0.16 * b, 0.055 * b, 0.050 * b), 配色.深衬材);
    前盾钢边.position.set(0, 0, 0.01 * b);
    前盾组.add(前甲盾, 前盾钢边);
    this.骑乘枢.add(车盘, 前盾组);
    this.注册散架件(前盾组, 0.18 * b, 0.06 * b, 1.18 * b, -1.38, 0.35, 0.12, 0.52 * b, 0.04, 0.66, 0.18);

    // 架高承弩支座 + 双扭力滚筒（将弩臂与弓弦托起至 y = 0.72*b，彻底高于车盘与前盾）
    const 前支架 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * b, 0.095 * b, 0.30 * b, 8), 配色.深衬材);
    前支架.position.set(0, 0.50 * b, 0.44 * b);
    const 后支架 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * b, 0.078 * b, 0.30 * b, 8), 配色.深衬材);
    后支架.position.set(0, 0.50 * b, -0.22 * b);
    this.骑乘枢.add(前支架, 后支架);

    // 炮手下半身旋转座台（紧贴车盘后端承托小人腰胯，含旋转齿盘、装甲座碗、靠背、侧护甲与踏脚架）
    const 座台组 = new THREE.Group();
    座台组.position.set(0, 0.34 * b, -0.46 * b);

    const 座台底座 = new THREE.Mesh(new THREE.CylinderGeometry(0.185 * b, 0.235 * b, 0.065 * b, 8), 配色.深衬材);
    座台底座.position.y = 0.025 * b;
    座台底座.castShadow = true;

    const 转台钢环 = new THREE.Mesh(new THREE.CylinderGeometry(0.196 * b, 0.196 * b, 0.026 * b, 14), 配色.金属件);
    转台钢环.position.y = 0.064 * b;

    const 转台红箍 = new THREE.Mesh(new THREE.TorusGeometry(0.192 * b, 0.014 * b, 8, 16), 配色.主甲材);
    转台红箍.rotation.x = Math.PI / 2;
    转台红箍.position.y = 0.072 * b;

    const 托碗线 = [
      new THREE.Vector2(0.09 * b, 0.065 * b),
      new THREE.Vector2(0.165 * b, 0.072 * b),
      new THREE.Vector2(0.188 * b, 0.105 * b),
      new THREE.Vector2(0.172 * b, 0.132 * b),
      new THREE.Vector2(0.125 * b, 0.122 * b),
    ];
    const 座台托碗 = new THREE.Mesh(new THREE.LatheGeometry(托碗线, 14), 配色.副甲材);
    座台托碗.castShadow = true;

    const 靠背护板 = new THREE.Mesh(创建弧面盾牌几何(0.27 * b, 0.155 * b, 0.026 * b, 0.032 * b), 配色.深衬材);
    靠背护板.rotation.y = Math.PI;
    靠背护板.rotation.x = 0.16;
    靠背护板.position.set(0, 0.145 * b, -0.178 * b);

    const 靠背红脊 = new THREE.Mesh(创建弧面盾牌几何(0.17 * b, 0.105 * b, 0.028 * b, 0.026 * b), 配色.主甲材);
    靠背红脊.rotation.y = Math.PI;
    靠背红脊.rotation.x = 0.16;
    靠背红脊.position.set(0, 0.148 * b, -0.192 * b);

    座台组.add(座台底座, 转台钢环, 转台红箍, 座台托碗, 靠背护板, 靠背红脊);

    for (const sx of [-1, 1]) {
      const 侧护翼 = new THREE.Mesh(创建弧面盾牌几何(0.18 * b, 0.14 * b, 0.024 * b, 0.022 * b), 配色.主甲材);
      侧护翼.rotation.y = sx * (Math.PI * 0.5 - 0.12);
      侧护翼.position.set(sx * 0.186 * b, 0.135 * b, 0.01 * b);

      const 踏架杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * b, 0.020 * b, 0.15 * b, 8), 配色.金属件);
      踏架杆.rotation.x = Math.PI * 0.42;
      踏架杆.position.set(sx * 0.155 * b, 0.042 * b, 0.155 * b);

      const 脚踏板 = new THREE.Mesh(创建圆角方体几何(0.095 * b, 0.024 * b, 0.085 * b, 0.008 * b, 2, 1), 配色.深衬材);
      脚踏板.rotation.x = -0.22;
      脚踏板.position.set(sx * 0.165 * b, 0.048 * b, 0.215 * b);

      座台组.add(侧护翼, 踏架杆, 脚踏板);
    }
    this.骑乘枢.add(座台组);

    // 炮手自身下身胯座与护腿甲片（随上身俯仰与倒地，严密嵌入座台托碗）
    const 胯座线 = [
      new THREE.Vector2(0.095 * p, -0.105 * p),
      new THREE.Vector2(0.162 * p, -0.072 * p),
      new THREE.Vector2(0.195 * p, -0.025 * p),
      new THREE.Vector2(0.192 * p, 0.025 * p),
    ];
    const 下身胯座 = new THREE.Mesh(new THREE.LatheGeometry(胯座线, 14), 配色.深衬材);
    下身胯座.castShadow = true;
    const 前裆红甲 = new THREE.Mesh(创建弧面盾牌几何(0.13 * p, 0.12 * p, 0.024 * p, 0.018 * p), 配色.主甲材);
    前裆红甲.position.set(0, -0.015 * p, 0.175 * p);
    前裆红甲.rotation.x = -0.18;
    this.上身枢.add(下身胯座, 前裆红甲);
    for (const sx of [-1, 1]) {
      const 坐姿护腿 = new THREE.Mesh(创建圆角方体几何(0.082 * p, 0.072 * p, 0.135 * p, 0.018 * p, 3, 2), 配色.副甲材);
      坐姿护腿.position.set(sx * 0.118 * p, -0.042 * p, 0.092 * p);
      坐姿护腿.rotation.y = sx * 0.24;
      坐姿护腿.rotation.x = 0.22;
      this.上身枢.add(坐姿护腿);
    }

    for (const sx of [-1, 1]) {
      const 扭力散组 = new THREE.Group();
      扭力散组.position.set(sx * 0.28 * b, 0.68 * b, 0.44 * b);
      const 扭力筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.088 * b, 0.095 * b, 0.30 * b, 12), 配色.金属件);
      扭力筒.position.set(0, -0.02 * b, 0);
      const 筒红箍 = new THREE.Mesh(new THREE.TorusGeometry(0.094 * b, 0.018 * b, 8, 14), 配色.主甲材);
      筒红箍.rotation.x = Math.PI / 2;
      筒红箍.position.set(0, 0.10 * b, 0);
      扭力散组.add(扭力筒, 筒红箍);
      this.骑乘枢.add(扭力散组);
      this.注册散架件(
        扭力散组,
        sx * 0.78 * b,
        0.10 * b,
        0.52 * b,
        Math.PI * 0.45,
        sx * 0.55,
        sx * 0.92,
        0.64 * b,
        0.04,
        0.68,
        0.18
      );
    }

    // 2. 宽幅复合反曲弩臂（以 z = 0.52*b 为前心，放大 scale.z 时弩梢严格向后蓄力弯曲）
    const 弯臂曲 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78 * b, 0, -0.32 * b),
      new THREE.Vector3(-0.46 * b, 0.02 * b, -0.07 * b),
      new THREE.Vector3(0, -0.02 * b, 0),
      new THREE.Vector3(0.46 * b, 0.02 * b, -0.07 * b),
      new THREE.Vector3(0.78 * b, 0, -0.32 * b),
    ]);
    this.弯弩臂 = new THREE.Mesh(new THREE.TubeGeometry(弯臂曲, 24, 0.044 * b, 8, false), 配色.主甲材);
    this.弯弩臂.position.set(0, 0.73 * b, 0.52 * b);
    this.弯弩臂.castShadow = true;
    this.骑乘枢.add(this.弯弩臂);

    // 亮银高对比度左右拉弦杆 + 弦扣卡榫（悬于轨面上方 y = 0.73*b，V形拉弦清晰一目了然）
    const 弦几 = new THREE.CylinderGeometry(0.020 * b, 0.020 * b, 1.0, 8);
    弦几.rotateX(Math.PI / 2);
    const 亮弦材 = 光滑着色(0xf1f5f9);
    this.左弦杆 = new THREE.Mesh(弦几, 亮弦材);
    this.右弦杆 = new THREE.Mesh(弦几, 亮弦材);
    this.弦扣块 = new THREE.Mesh(new THREE.OctahedronGeometry(0.052 * b, 0), 配色.主甲材);
    this.弦扣块.scale.set(1.3, 0.75, 1.0);
    this.骑乘枢.add(this.左弦杆, this.右弦杆, this.弦扣块);

    // 重型架空滑轨 + 绞盘双侧手摇把（便于射手曲肘摇绞盘）
    const 弩轨 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * b, 0.055 * b, 1.12 * b, 8), 配色.金属件);
    弩轨.rotation.x = Math.PI / 2;
    弩轨.position.set(0, 0.66 * b, 0.16 * b);
    const 绞盘轮 = new THREE.Mesh(new THREE.TorusGeometry(0.11 * b, 0.016 * b, 8, 12), 配色.主甲材);
    绞盘轮.rotation.y = Math.PI / 2;
    绞盘轮.position.set(0.16 * b, 0.62 * b, -0.28 * b);
    this.绞盘轮 = 绞盘轮;
    const 绞轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.020 * b, 0.020 * b, 0.36 * b, 8), 配色.金属件);
    绞轴.rotation.z = Math.PI / 2;
    绞轴.position.set(0, 0.62 * b, -0.28 * b);
    this.骑乘枢.add(弩轨, 绞盘轮, 绞轴);

    // 重型攻城巨箭（骑行在滑轨顶 y = 0.74*b，箭尾扣死在弦扣点扣Z）
    this.巨箭组.position.set(0, 0.74 * b, 0);
    const 弩箭杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * b, 0.028 * b, 0.74 * b, 8), 配色.深衬材);
    弩箭杆.rotation.x = Math.PI / 2;
    弩箭杆.position.set(0, 0, 0.41 * b);
    const 弩箭头 = new THREE.Mesh(new THREE.ConeGeometry(0.095 * b, 0.28 * b, 6), 配色.主甲材);
    弩箭头.rotation.x = Math.PI / 2;
    弩箭头.position.set(0, 0, 0.82 * b);
    const 箭尾箍 = new THREE.Mesh(new THREE.ConeGeometry(0.055 * b, 0.12 * b, 4), 配色.金属件);
    箭尾箍.rotation.x = Math.PI / 2;
    箭尾箍.position.set(0, 0, 0.04 * b);
    this.巨箭组.add(弩箭杆, 弩箭头, 箭尾箍);
    this.骑乘枢.add(this.巨箭组);
    this.应用拉弦状态(0.76, b, true);

    this.注册散架件(this.弯弩臂, -0.28 * b, 0.14 * b, 1.06 * b, 0.04, 0.42, -0.06, 0.78 * b, 0.03, 0.70, 0.20);
    this.注册散架件(this.左弦杆, -0.68 * b, 0.05 * b, 0.48 * b, 0, 0.78, 0.12, 0.48 * b, 0.03, 0.60, 0.14);
    this.注册散架件(this.右弦杆, 0.72 * b, 0.05 * b, 0.42 * b, 0, -0.92, -0.14, 0.48 * b, 0.03, 0.60, 0.14);
    this.注册散架件(this.弦扣块, 0.12 * b, 0.07 * b, 0.08 * b, 0.9, 0.7, 0.5, 0.66 * b, 0.03, 0.62, 0.14);
    this.注册散架件(绞盘轮, 0.54 * b, 0.15 * b, -0.46 * b, 0.08, 0.4, Math.PI * 0.48, 0.68 * b, 0.04, 0.68, 0.18);
    this.注册散架件(this.巨箭组, 0.48 * b, 0.12 * b, 0.52 * b, 0.04, -0.58, 0.12, 0.74 * b, 0.04, 0.72, 0.18);

    // 3. 加大铁箍辐条战轮（轮底精准贴地 y = 0）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const 轮枢 = new THREE.Group();
        轮枢.position.set(sx * 0.45 * b, 0.22 * b, sz * 0.34 * b);
        const 轮圈 = new THREE.Mesh(new THREE.TorusGeometry(0.185 * b, 0.042 * b, 8, 18), 配色.深衬材);
        轮圈.rotation.y = Math.PI / 2;
        轮圈.castShadow = true;
        const 轮毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * b, 0.082 * b, 0.11 * b, 10), 配色.主甲材);
        轮毂.rotation.z = Math.PI / 2;
        轮枢.add(轮圈, 轮毂);
        for (let r = 0; r < 4; r++) {
          const 辐 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * b, 0.016 * b, 0.34 * b, 6), 配色.金属件);
          辐.rotation.x = (r * Math.PI) / 4;
          轮枢.add(辐);
        }
        this.骑乘枢.add(轮枢);
        this.轮组.push(轮枢);
        this.注册散架件(
          轮枢,
          sx * 0.96 * b,
          0.055 * b,
          sz * 0.66 * b,
          0.12 * sz,
          sx * sz * 0.4,
          sx * Math.PI * 0.48,
          0.42 * b,
          0.03 + (sz > 0 ? 0.02 : 0),
          0.66,
          0.20
        );
      }
    }

    const 瞄准镜组 = new THREE.Group();
    瞄准镜组.position.set(0.11 * p, 0.23 * p, 0.28 * p);
    const 瞄准镜筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * p, 0.052 * p, 0.14 * p, 10), 配色.主甲材);
    瞄准镜筒.rotation.x = Math.PI / 2;
    瞄准镜筒.position.set(0, 0, -0.02 * p);
    const 镜光 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * p, 8, 8), 配色.光效材);
    镜光.position.set(0, 0, 0.05 * p);
    瞄准镜组.add(瞄准镜筒, 镜光);
    this.头枢.add(瞄准镜组);
    this.注册散架件(瞄准镜组, 0.68 * b, 0.05 * b, -0.22 * b, 0.4, 0.85, 0.6, 0.72 * b, 0.05, 0.70, 0.18);
  }

  private 应用拉弦状态(拉度: number, b: number, 箭搭弦: boolean): number {
    const 梢Z = (0.20 - 0.112 * 拉度) * b;
    const 扣Z = (0.18 - 0.56 * 拉度) * b;
    const y = 0.73 * b;
    for (const [sx, 杆] of [[-1, this.左弦杆], [1, this.右弦杆]] as const) {
      if (!杆) continue;
      const sxX = sx * 0.78 * b;
      const dx = -sxX;
      const dz = 扣Z - 梢Z;
      const len = Math.hypot(dx, dz);
      杆.position.set(sxX * 0.5, y, (梢Z + 扣Z) * 0.5);
      杆.scale.set(1, 1, len);
      杆.rotation.set(0, Math.atan2(dx, dz), 0);
    }
    if (this.弦扣块) {
      this.弦扣块.position.set(0, y, 扣Z);
    }
    if (this.弯弩臂) {
      this.弯弩臂.scale.z = 1 + 0.35 * 拉度;
    }
    if (箭搭弦) {
      this.巨箭组.position.z = 扣Z;
    }
    return 扣Z;
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    t: number,
    _dt: number,
    _k: number,
    _走: boolean,
    _步: number,
    _余步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    _攻冲 = 0,
    攻相 = 0
  ) {
    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.78);
      目标.上身X = -0.88 * 亡.终倒;
      目标.上身Y = 0.34 * 亡.终倒;
      目标.上身Z = 0.45 * 亡.终倒;
      目标.左肩X = -0.52 + 0.36 * 亡.终倒;
      目标.左肩Z = -0.45 * 亡.终倒;
      目标.左肘X = -0.92 + 0.44 * 亡.终倒;
      目标.右肩X = -0.52 + 0.36 * 亡.终倒;
      目标.右肩Z = 0.45 * 亡.终倒;
      目标.右肘X = -0.92 + 0.44 * 亡.终倒;
      return;
    }

    目标.上身Y = 0;
    目标.上身Z = 0;
    if (是攻) {
      if (攻相 < 0.32) {
        const 绞进 = 攻相 / 0.32;
        const 摇 = Math.sin(绞进 * Math.PI * 3);
        目标.上身X = -0.18 * 绞进;
        目标.左肩X = -0.58 + 摇 * 0.22;
        目标.左肘X = -0.94 - 摇 * 0.30;
        目标.左腕X = -0.14 + 摇 * 0.16;
        目标.右肩X = -0.58 - 摇 * 0.22;
        目标.右肘X = -0.94 + 摇 * 0.30;
        目标.右腕X = -0.14 - 摇 * 0.16;
      } else if (攻相 < 0.56) {
        const 射进 = (攻相 - 0.32) / 0.24;
        const 弹 = Math.sin(射进 * Math.PI);
        目标.上身X = 0.20 * 弹;
        目标.左肩X = -0.46 + 0.24 * 弹;
        目标.左肘X = -0.88 + 0.24 * 弹;
        目标.左腕X = -0.10;
        目标.右肩X = -0.46 + 0.24 * 弹;
        目标.右肘X = -0.88 + 0.24 * 弹;
        目标.右腕X = -0.10;
      } else {
        const 装进 = (攻相 - 0.56) / 0.44;
        const 摇 = Math.sin(装进 * Math.PI * 4);
        目标.上身X = -0.10 * Math.sin(装进 * Math.PI);
        目标.左肩X = -0.54 + 摇 * 0.20;
        目标.左肘X = -0.92 - 摇 * 0.26;
        目标.左腕X = -0.14 + 摇 * 0.14;
        目标.右肩X = -0.54 - 摇 * 0.20;
        目标.右肘X = -0.92 + 摇 * 0.26;
        目标.右腕X = -0.14 - 摇 * 0.14;
      }
    } else {
      目标.上身X = 0.04;
      目标.左肩X = -0.48;
      目标.左肘X = -0.92;
      目标.左腕X = -0.12;
      目标.右肩X = -0.48;
      目标.右肘X = -0.92;
      目标.右腕X = -0.12;
    }
  }

  protected 更新兵种动效(
    t: number,
    k: number,
    走: boolean,
    _步: number,
    _攻抬: number,
    是攻: boolean,
    _攻摆 = 0,
    攻冲 = 0,
    攻相 = 0,
    dt = 0.016
  ) {
    const b = this.弩车倍 || 1.44 * k;
    let 车Y = 走 ? Math.abs(Math.sin(t * 14)) * 0.016 * k : 0;
    let 车Z = 0;
    let 车RX = 0;
    let 拉度 = 0.76;
    let 箭搭弦 = true;
    let 身偏X = 0;
    let 身偏Y = 0.45 * b;
    let 身偏Z = -0.46 * b;

    if (this.当前动作 === '死亡') {
      const 亡 = 计算倒地曲线(t, 0.78);
      车Y = 0;
      身偏X = 0.32 * b * 亡.终倒;
      身偏Y = (0.45 - 0.18 * 亡.终倒) * b;
      身偏Z = (-0.46 - 0.28 * 亡.终倒) * b;
    } else if (是攻) {
      if (攻相 < 0.32) {
        const 绞进 = 攻相 / 0.32;
        拉度 = 0.76 + 0.24 * 绞进;
        车RX = 0.04 * 绞进;
      } else if (攻相 < 0.56) {
        const 射进 = (攻相 - 0.32) / 0.24;
        const 弹 = Math.sin(射进 * Math.PI);
        拉度 = Math.max(0, 1 - 射进 * 4.5);
        箭搭弦 = false;
        const 发射点Z = (0.18 - 0.56) * b;
        this.巨箭组.position.z = 发射点Z + 0.88 * b * Math.min(1, 射进 * 1.4);
        车Z = -0.15 * b * 弹;
        车RX = -0.09 * 弹;
        车Y += 0.028 * b * 弹;
      } else {
        const 装进 = (攻相 - 0.56) / 0.44;
        拉度 = 0.76 * 装进;
      }
    }

    const ns = this.弩车态;
    if (!this.弩车态初始化) {
      this.弩车态初始化 = true;
      ns.拉度 = 拉度;
      ns.车Y = 车Y;
      ns.车Z = 车Z;
      ns.车RX = 车RX;
      ns.身偏X = 身偏X;
      ns.身偏Y = 身偏Y;
      ns.身偏Z = 身偏Z;
    } else {
      ns.拉度 = 平滑阻尼(ns.拉度, 拉度, 是攻 ? 28 : 14, dt);
      ns.车Y = 平滑阻尼(ns.车Y, 车Y, 18, dt);
      ns.车Z = 平滑阻尼(ns.车Z, 车Z, 22, dt);
      ns.车RX = 平滑阻尼(ns.车RX, 车RX, 20, dt);
      ns.身偏X = 平滑阻尼(ns.身偏X, 身偏X, 18, dt);
      ns.身偏Y = 平滑阻尼(ns.身偏Y, 身偏Y, 18, dt);
      ns.身偏Z = 平滑阻尼(ns.身偏Z, 身偏Z, 18, dt);
    }

    this.上身枢.position.set(ns.身偏X, ns.身偏Y, ns.身偏Z);
    this.骑乘枢.position.set(0, ns.车Y, ns.车Z);
    this.骑乘枢.rotation.x = ns.车RX;

    if (this.当前动作 !== '死亡') {
      this.应用拉弦状态(箭搭弦 ? ns.拉度 : 拉度, b, 箭搭弦);
      if (this.绞盘轮 && 是攻) {
        this.绞盘轮.rotation.x = 攻相 * Math.PI * 4;
      }
      if (走 || 是攻) {
        const 轮角 = 走 ? this.步态相 : -0.28 * 攻冲;
        for (const 轮 of this.轮组) 轮.rotation.x = 轮角;
      }
    }
  }
}

// 7. 红长矛手（投矛远程轻步兵：背囊标枪筒+3支备用标枪+流线投掷标枪，对应蓝磁暴兵）
export class 红长矛手模型 extends 木娃娃侏儒小兵基类 {
  constructor() {
    super('npc_red_spear', '红长矛手', 'red', 1.38);
    this.覆写攻击身姿 = true;
  }

  protected 搭建兵种装备(_k: number, p: number, 配色: 小兵阵营材质) {
    // 轻装投矛肩甲（右侧加宽助投，双前臂均配备肘护环）
    const 投肩 = new THREE.Mesh(
      new THREE.SphereGeometry(0.115 * p, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      配色.主甲材
    );
    投肩.position.set(0.025 * p, 0.015 * p, 0);
    投肩.rotation.z = -0.35;
    this.肩右.add(投肩);

    const 左臂护环 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * p, 0.015 * p, 6, 14), 配色.主甲材);
    左臂护环.rotation.x = Math.PI / 2;
    左臂护环.position.set(0, -0.055 * p, 0);
    this.肘左.add(左臂护环);

    const 右臂护环 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * p, 0.015 * p, 6, 14), 配色.主甲材);
    右臂护环.rotation.x = Math.PI / 2;
    右臂护环.position.set(0, -0.055 * p, 0);
    this.肘右.add(右臂护环);

    // 右手腕枢握持流线投掷标枪（随肘部曲伸与甩腕蓄势掷出）
    const 标枪枢 = new THREE.Group();
    标枪枢.position.set(0, -0.02 * p, 0.02 * p);
    标枪枢.rotation.x = 0.42;

    const 标枪杆线 = [
      new THREE.Vector2(0.014 * p, -0.34 * p),
      new THREE.Vector2(0.022 * p, -0.02 * p),
      new THREE.Vector2(0.022 * p, 0.38 * p),
      new THREE.Vector2(0.034 * p, 0.43 * p),
    ];
    const 标枪杆 = new THREE.Mesh(new THREE.LatheGeometry(标枪杆线, 10), 配色.深衬材);
    标枪杆.rotation.x = Math.PI / 2;

    const 握把红箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * p, 0.026 * p, 0.14 * p, 10), 配色.主甲材);
    握把红箍.rotation.x = Math.PI / 2;
    握把红箍.position.z = 0.02 * p;

    const 枪尖 = new THREE.Mesh(new THREE.ConeGeometry(0.048 * p, 0.22 * p, 6), 配色.金属件);
    枪尖.rotation.x = Math.PI / 2;
    枪尖.scale.set(0.60, 1, 1.15);
    枪尖.position.z = 0.52 * p;

    for (let f = 0; f < 3; f++) {
      const 尾翼 = new THREE.Mesh(new THREE.ConeGeometry(0.028 * p, 0.12 * p, 4), 配色.主甲材);
      尾翼.rotation.x = -Math.PI / 2;
      尾翼.rotation.z = (f * Math.PI * 2) / 3;
      尾翼.scale.set(0.35, 1, 1.3);
      尾翼.position.set(
        Math.cos((f * Math.PI * 2) / 3) * 0.022 * p,
        Math.sin((f * Math.PI * 2) / 3) * 0.022 * p,
        -0.31 * p
      );
      标枪枢.add(尾翼);
    }

    标枪枢.add(标枪杆, 握把红箍, 枪尖);
    this.腕右.add(标枪枢);

    // 背后斜挎标枪筒 + 3支备用短标枪
    const 箭筒枢 = new THREE.Group();
    箭筒枢.position.set(-0.14 * p, 0.26 * p, -0.22 * p);
    箭筒枢.rotation.z = 0.45;
    箭筒枢.rotation.x = -0.14;

    const 筒体 = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * p, 0.054 * p, 0.38 * p, 12), 配色.深衬材);
    筒体.castShadow = true;
    const 筒口红圈 = new THREE.Mesh(new THREE.TorusGeometry(0.074 * p, 0.015 * p, 8, 14), 配色.主甲材);
    筒口红圈.rotation.x = Math.PI / 2;
    筒口红圈.position.y = 0.18 * p;
    箭筒枢.add(筒体, 筒口红圈);

    for (const [bx, bz, tilt] of [
      [-0.024, 0.015, 0.08],
      [0.024, 0.012, -0.07],
      [0.0, -0.022, 0.02],
    ] as const) {
      const 备枪 = new THREE.Group();
      备枪.position.set(bx * p, 0.26 * p, bz * p);
      备枪.rotation.z = tilt;
      const 备杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * p, 0.014 * p, 0.26 * p, 8), 配色.副甲材);
      const 备刃 = new THREE.Mesh(new THREE.ConeGeometry(0.032 * p, 0.11 * p, 6), 配色.金属件);
      备刃.position.y = 0.17 * p;
      const 备羽 = new THREE.Mesh(new THREE.ConeGeometry(0.024 * p, 0.065 * p, 6), 配色.主甲材);
      备羽.position.y = 0.06 * p;
      备枪.add(备杆, 备刃, 备羽);
      箭筒枢.add(备枪);
    }
    this.上身枢.add(箭筒枢);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    _t: number,
    _dt: number,
    k: number,
    走: boolean,
    _步: number,
    余步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0
  ) {
    if (this.当前动作 === '死亡') return;
    if (是攻) {
      // 投枪手三段分节投射：屈膝拉臂过顶蓄弓 -> 跨步压身展肘甩腕抛射
      const 蓄 = Math.max(0, -攻摆);
      const 掷 = Math.max(0, 攻摆);
      目标.身Y += (-0.04 * 蓄 + 0.04 * 攻冲) * k;
      目标.身Z = (-0.05 * 蓄 + 0.12 * 攻冲) * k;
      目标.上身X = -0.18 * 蓄 + 0.30 * 掷;
      目标.上身Y = 0.44 * 蓄 - 0.42 * 掷;
      目标.右肩X = -1.05 - 1.15 * 蓄 + 1.02 * 掷;
      目标.右肩Z = 0.28 * 蓄 - 0.16 * 掷;
      目标.右肘X = -1.12 * 蓄 - 0.16 * 掷;
      目标.右腕X = -0.34 * 蓄 + 0.56 * 掷;
      目标.左肩X = -1.12 * 蓄 + 0.52 * 掷;
      目标.左肩Z = -0.22 * 蓄;
      目标.左肘X = -0.44 * 蓄 - 0.58 * 掷;
      目标.左腿X = -0.42 * 攻冲 + 0.18 * 蓄;
      目标.左膝X = 0.18 + 0.58 * 攻冲 + 0.24 * 蓄;
      目标.左踝X = -(目标.身旋X + 目标.左腿X + 目标.左膝X);
      目标.右腿X = 0.42 * 攻冲 - 0.14 * 蓄;
      目标.右膝X = 0.18 + 0.26 * 攻冲 + 0.34 * 蓄;
      目标.右踝X = -(目标.身旋X + 目标.右腿X + 目标.右膝X);
    } else if (走) {
      目标.右肩X = -0.26 + 余步 * 0.28;
      目标.右肘X = -0.78 - Math.max(0, -余步) * 0.20;
      目标.右腕X = 0.24;
    } else {
      目标.右肩X = -0.26;
      目标.右肘X = -0.82;
      目标.右腕X = 0.24;
      目标.左肩X = -0.14;
      目标.左肘X = -0.52;
      目标.左膝X = 0.16;
      目标.左踝X = -0.16;
      目标.右膝X = 0.16;
      目标.右踝X = -0.16;
    }
  }
}

// 8. 红手斧勇士（带刺曲面战肩+雕琢双刃开刃战斧+猛烈劈斩动作）
export class 红手斧勇士模型 extends 木娃娃侏儒小兵基类 {
  constructor() {
    super('npc_red_axe', '红手斧勇士', 'red', 1.38);
    this.覆写攻击身姿 = true;
  }

  private 创建精雕战斧刃(p: number, 向下 = false): THREE.BufferGeometry {
    // 沿 XY 平面构建月牙斧身轮廓（X 为沿斧柄前后跨度，Y 为垂直斧柄向外劈砍高度，再做真斜刃磨薄处理）
    const 形 = new THREE.Shape();
    const s = 向下 ? -1 : 1;
    形.moveTo(-0.075 * p, 0.025 * p * s);
    形.quadraticCurveTo(-0.045 * p, 0.11 * p * s, -0.135 * p, 0.205 * p * s);
    形.quadraticCurveTo(0.015 * p, 0.285 * p * s, 0.185 * p, 0.235 * p * s);
    形.quadraticCurveTo(0.085 * p, 0.12 * p * s, 0.075 * p, 0.025 * p * s);
    形.closePath();

    const geo = 居中挤出(形, 0.042 * p, 0.008 * p, 0.006 * p, 2);
    // 沿径向 Y 逐渐收薄至锋利斧刃（告别塑料厚饼感）
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.min(1, Math.max(0, (Math.abs(y) - 0.03 * p) / (0.24 * p)));
      const 削薄 = 1.0 - Math.pow(t, 1.35) * 0.90;
      pos.setZ(i, z * 削薄);
    }
    // 将挤出厚度放到 X 轴、沿斧柄方向放到 Z 轴、刃面向 ±Y 垂直挥砍（上刃前掠）
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  protected 搭建兵种装备(_k: number, p: number, 配色: 小兵阵营材质) {
    for (const sx of [-1, 1]) {
      const 战肩 = new THREE.Mesh(
        new THREE.SphereGeometry(0.135 * p, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        配色.深衬材
      );
      战肩.position.set(sx * 0.03 * p, 0.01 * p, 0);
      战肩.rotation.z = sx * -0.42;
      const 肩箍 = new THREE.Mesh(new THREE.TorusGeometry(0.132 * p, 0.018 * p, 6, 14), 配色.主甲材);
      肩箍.rotation.x = Math.PI / 2;
      肩箍.rotation.y = sx * -0.42;
      肩箍.position.set(sx * 0.03 * p, 0.01 * p, 0);
      const 肩刺 = new THREE.Mesh(new THREE.ConeGeometry(0.045 * p, 0.14 * p, 6), 配色.主甲材);
      肩刺.position.set(sx * 0.07 * p, 0.14 * p, 0);
      肩刺.rotation.z = sx * -0.42;
      (sx < 0 ? this.肩左 : this.肩右).add(战肩, 肩箍, 肩刺);
    }

    // 左前臂重铁冲拳护臂 + 腕部破甲指虎（紧贴左肘与左腕弯折）
    const 拳甲 = new THREE.Mesh(new THREE.CylinderGeometry(0.070 * p, 0.064 * p, 0.105 * p, 8), 配色.深衬材);
    拳甲.position.set(0, -0.055 * p, 0.008 * p);
    this.肘左.add(拳甲);
    const 拳刺 = new THREE.Mesh(new THREE.ConeGeometry(0.028 * p, 0.075 * p, 6), 配色.主甲材);
    拳刺.rotation.z = Math.PI / 2;
    拳刺.position.set(-0.075 * p, -0.02 * p, 0.025 * p);
    this.腕左.add(拳刺);

    // 精雕战斧挂载在右腕枢（长柄护箍+柄尾配重锤+柄顶破甲矛尖+真开刃双月牙斧头）
    const 斧枢 = new THREE.Group();
    斧枢.position.set(0, -0.02 * p, 0.02 * p);

    const 斧柄线 = [
      new THREE.Vector2(0.040 * p, -0.17 * p),
      new THREE.Vector2(0.024 * p, -0.12 * p),
      new THREE.Vector2(0.025 * p, 0.08 * p),
      new THREE.Vector2(0.029 * p, 0.34 * p),
      new THREE.Vector2(0.044 * p, 0.44 * p),
      new THREE.Vector2(0.032 * p, 0.56 * p),
    ];
    const 斧柄 = new THREE.Mesh(new THREE.LatheGeometry(斧柄线, 12), 配色.深衬材);
    斧柄.rotation.x = Math.PI / 2;
    斧枢.add(斧柄);

    const 缠柄箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.029 * p, 0.029 * p, 0.14 * p, 10), 配色.主甲材);
    缠柄箍.rotation.x = Math.PI / 2;
    const 顶矛尖 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * p, 0.15 * p, 6), 配色.金属件);
    顶矛尖.rotation.x = Math.PI / 2;
    顶矛尖.position.z = 0.62 * p;
    const 斧套箍 = new THREE.Mesh(new THREE.TorusGeometry(0.048 * p, 0.015 * p, 8, 12), 配色.主甲材);
    斧套箍.position.z = 0.43 * p;
    const 斧核铆钉 = new THREE.Mesh(new THREE.OctahedronGeometry(0.045 * p, 0), 配色.主甲材);
    斧核铆钉.scale.set(1.25, 0.9, 0.9);
    斧核铆钉.position.z = 0.43 * p;
    斧枢.add(缠柄箍, 顶矛尖, 斧套箍, 斧核铆钉);

    const 主刃 = new THREE.Mesh(this.创建精雕战斧刃(p, false), 配色.金属件);
    主刃.position.set(0, 0, 0.43 * p);
    主刃.castShadow = true;
    const 主刃内脊 = new THREE.Mesh(this.创建精雕战斧刃(p, false), 配色.主甲材);
    主刃内脊.scale.set(1.16, 0.66, 0.66);
    主刃内脊.position.set(0, 0, 0.43 * p);

    const 副刃 = new THREE.Mesh(this.创建精雕战斧刃(p, true), 配色.金属件);
    副刃.scale.set(0.92, 0.68, 0.78);
    副刃.position.set(0, 0, 0.43 * p);
    const 副刃红脊 = new THREE.Mesh(this.创建精雕战斧刃(p, true), 配色.主甲材);
    副刃红脊.scale.set(1.10, 0.45, 0.52);
    副刃红脊.position.set(0, 0, 0.43 * p);

    斧枢.add(主刃, 主刃内脊, 副刃, 副刃红脊);
    this.腕右.add(斧枢);
  }

  protected 调整兵种目标姿态(
    目标: 小兵关节目标态,
    _t: number,
    _dt: number,
    k: number,
    走: boolean,
    _步: number,
    余步: number,
    _攻抬: number,
    是攻: boolean,
    攻摆 = 0,
    攻冲 = 0
  ) {
    if (this.当前动作 === '死亡') return;
    if (是攻) {
      // 蛮士双步跳劈斜斩：蹲膝曲肘高举战斧扭腰蓄满 -> 纵身砸下展肘甩腕重劈 + 左拳护胸
      const 蓄 = Math.max(0, -攻摆);
      const 劈 = Math.max(0, 攻摆);
      目标.身Y += (-0.05 * 蓄 + 0.08 * 攻冲) * k;
      目标.身Z = (-0.05 * 蓄 + 0.14 * 攻冲) * k;
      目标.上身X = -0.18 * 蓄 + 0.32 * 劈;
      目标.上身Y = 0.50 * 蓄 - 0.52 * 劈;
      目标.右肩X = -0.55 - 1.48 * 蓄 + 1.08 * 劈;
      目标.右肩Z = 0.36 * 蓄 - 0.44 * 劈;
      目标.右肘X = -1.04 * 蓄 - 0.22 * 劈;
      目标.右腕X = -0.42 * 蓄 + 0.64 * 劈;
      目标.左肩X = -0.88 * 蓄 + 0.45 * 劈;
      目标.左肩Z = -0.30 * 蓄 + 0.20 * 劈;
      目标.左肘X = -0.88 * 蓄 - 0.36 * 劈;
      目标.左腿X = -0.46 * 攻冲 + 0.20 * 蓄;
      目标.左膝X = 0.18 + 0.64 * 攻冲 + 0.36 * 蓄;
      目标.左踝X = -(目标.身旋X + 目标.左腿X + 目标.左膝X);
      目标.右腿X = 0.46 * 攻冲 - 0.18 * 蓄;
      目标.右膝X = 0.18 + 0.30 * 攻冲 + 0.36 * 蓄;
      目标.右踝X = -(目标.身旋X + 目标.右腿X + 目标.右膝X);
    } else if (走) {
      目标.右肩X = -0.20 + 余步 * 0.42;
      目标.右肘X = -0.64 - Math.max(0, -余步) * 0.26;
      目标.右腕X = 0.24;
    } else {
      目标.右肩X = -0.22;
      目标.右肘X = -0.74;
      目标.右腕X = 0.28;
      目标.左肩X = -0.20;
      目标.左肘X = -0.68;
      目标.左膝X = 0.18;
      目标.左踝X = -0.18;
      目标.右膝X = 0.18;
      目标.右踝X = -0.18;
    }
  }
}
