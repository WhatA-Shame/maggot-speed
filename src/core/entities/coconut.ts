import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  获取局部地面高度,
  角色惯性器,
  二阶惯性弹簧,
  平滑阶跃,
  _临时向量,
  _临时向量2,
  _临时四元数,
  _临时逆四元数,
  计算倒地曲线,
} from '../entityShared.ts';

const _m总 = new THREE.Matrix4();
const _m形 = new THREE.Matrix4();
const _m倾 = new THREE.Matrix4();
const _m滚 = new THREE.Matrix4();
const _m球转模 = new THREE.Matrix4();
const _m叶局部 = new THREE.Matrix4();
const _欧拉暂 = new THREE.Euler(0, 0, 0, 'YXZ');
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _骨球阵 = Array.from({ length: 6 }, () => new THREE.Matrix4());
const _骨模阵 = Array.from({ length: 6 }, () => new THREE.Matrix4());
const _骨球位 = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨模位 = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨球X = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨球Z = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨模X = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨模Y = Array.from({ length: 6 }, () => new THREE.Vector3());
const _骨模Z = Array.from({ length: 6 }, () => new THREE.Vector3());
const _rx = new Float64Array(6);
const _ry = new Float64Array(6);
const _rz = new Float64Array(6);
const _p暂1 = new THREE.Vector3();
const _p暂2 = new THREE.Vector3();
const _q暂1 = new THREE.Quaternion();
const _q暂2 = new THREE.Quaternion();
const _s暂1 = new THREE.Vector3();
const _s暂2 = new THREE.Vector3();

let _椰子壳纹理缓存: {
  色图: THREE.CanvasTexture;
  凹凸图: THREE.CanvasTexture;
  粗糙图: THREE.CanvasTexture;
} | null = null;

function 获取椰子壳纹理() {
  if (_椰子壳纹理缓存) return _椰子壳纹理缓存;
  if (typeof document === 'undefined') return null;

  const W = 512;
  const H = 512;
  const 创建画布 = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };

  const 色画布 = 创建画布();
  const 凸画布 = 创建画布();
  const 粗画布 = 创建画布();
  const cc = 色画布.getContext('2d')!;
  const bc = 凸画布.getContext('2d')!;
  const rc = 粗画布.getContext('2d')!;

  const 色像素 = cc.createImageData(W, H);
  const 凸像素 = bc.createImageData(W, H);
  const 粗像素 = rc.createImageData(W, H);

  // 确定性周期纤维噪波，确保首尾经线无缝衔接
  for (let py = 0; py < H; py++) {
    const v = 1 - py / (H - 1);
    const lat = v * Math.PI;
    const sinLat = Math.max(0.18, Math.sin(lat));
    for (let px = 0; px < W; px++) {
      const u = px / W;
      const tau = u * Math.PI * 2;
      const idx = (py * W + px) * 4;

      const 粗棱 = 0.5 + 0.5 * Math.cos(tau * 3 + Math.sin(v * 6) * 0.35);
      const 纵纤维 =
        0.5 +
        0.26 * Math.sin(tau * 28 + Math.sin(v * 18) * 1.6) +
        0.16 * Math.cos(tau * 63 - v * 26) +
        0.08 * Math.sin(tau * 119 + v * 47);
      const 斑驳 = 0.5 + 0.3 * Math.sin(tau * 7 + v * 9) + 0.2 * Math.cos(tau * 13 - v * 15);

      // 烘焙深浅交错的烤棕椰壳底色（亮处带保龄球蜡感暖棕，暗处深褐）
      const 明暗 = (纵纤维 - 0.5) * 0.55 + (斑驳 - 0.5) * 0.32 + (粗棱 - 0.5) * 0.16;
      const r = Math.max(28, Math.min(168, Math.round(92 + 明暗 * 58)));
      const g = Math.max(14, Math.min(112, Math.round(50 + 明暗 * 36)));
      const b = Math.max(6, Math.min(68, Math.round(24 + 明暗 * 20)));

      色像素.data[idx] = r;
      色像素.data[idx + 1] = g;
      色像素.data[idx + 2] = b;
      色像素.data[idx + 3] = 255;

      const bv = Math.max(
        0,
        Math.min(255, Math.round(128 + (纵纤维 - 0.5) * 118 * sinLat + (斑驳 - 0.5) * 44))
      );
      凸像素.data[idx] = bv;
      凸像素.data[idx + 1] = bv;
      凸像素.data[idx + 2] = bv;
      凸像素.data[idx + 3] = 255;

      // 粗糙度图：纤维凹槽粗糙哑光，球面磨亮处呈保龄球光泽感
      const rv = Math.max(85, Math.min(248, Math.round(182 - (斑驳 - 0.5) * 72 + (0.5 - 纵纤维) * 56)));
      粗像素.data[idx] = rv;
      粗像素.data[idx + 1] = rv;
      粗像素.data[idx + 2] = rv;
      粗像素.data[idx + 3] = 255;
    }
  }

  cc.putImageData(色像素, 0, 0);
  bc.putImageData(凸像素, 0, 0);
  rc.putImageData(粗像素, 0, 0);

  let seed = 409;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 环绕绘制粗糙椰丝线条与褐色孔斑
  for (let i = 0; i < 2400; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const len = 14 + rnd() * 54;
    const dx = (rnd() - 0.5) * 12;
    const lw = 0.6 + rnd() * 1.8;
    const 亮丝 = rnd() > 0.56;
    cc.strokeStyle = 亮丝 ? 'rgba(166, 108, 56, 0.26)' : 'rgba(34, 15, 6, 0.34)';
    cc.lineWidth = lw;
    const bv = Math.floor(亮丝 ? 176 + rnd() * 70 : 38 + rnd() * 58);
    bc.strokeStyle = `rgba(${bv},${bv},${bv},0.46)`;
    bc.lineWidth = lw * 1.1;

    for (const ox of [-W, 0, W]) {
      cc.beginPath();
      cc.moveTo(x + ox, y);
      cc.quadraticCurveTo(x + ox + dx * 0.6, y + len * 0.5, x + ox + dx, y + len);
      cc.stroke();

      bc.beginPath();
      bc.moveTo(x + ox, y);
      bc.quadraticCurveTo(x + ox + dx * 0.6, y + len * 0.5, x + ox + dx, y + len);
      bc.stroke();
    }
  }

  const 打包纹理 = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  _椰子壳纹理缓存 = {
    色图: 打包纹理(色画布, true),
    凹凸图: 打包纹理(凸画布, false),
    粗糙图: 打包纹理(粗画布, false),
  };
  return _椰子壳纹理缓存;
}

interface 孔位定义 {
  轴: THREE.Vector3;
  角径: number;
  深比: number;
}

function 构造椰子打孔球体几何(半径: number, 孔列表: 孔位定义[]): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 92, 68);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const 顶点数 = posAttr.count;
  const 颜色数组 = new Float32Array(顶点数 * 3);
  const 法向 = new THREE.Vector3();

  for (let i = 0; i < 顶点数; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    法向.set(x, y, z).normalize();

    const 经角 = Math.atan2(法向.x, 法向.z);
    const 纬SIN = Math.sqrt(Math.max(0, 1 - 法向.y * 法向.y));
    // 三瓣微棱让椰子壳轮廓比纯塑料球更天然
    let 目标半径 = 半径 * (1 + 0.015 * Math.cos(经角 * 3) * 纬SIN * 纬SIN);

    let cr = 1.0;
    let cg = 1.0;
    let cb = 1.0;

    for (let h = 0; h < 孔列表.length; h++) {
      const 孔 = 孔列表[h];
      const 点积 = Math.max(-1, Math.min(1, 法向.dot(孔.轴)));
      const 夹角 = Math.acos(点积);
      const 外沿 = 孔.角径 * 1.24;
      const 内沿 = 孔.角径 * 0.72;
      if (夹角 < 外沿) {
        const 挖深权 = 1 - 平滑阶跃(内沿, 外沿, 夹角);
        目标半径 -= 半径 * 孔.深比 * 挖深权;

        // 从椰棕外皮过渡到白椰肉切口再到洞底黑腔
        const 白边权 = Math.sin(平滑阶跃(内沿, 外沿, 夹角) * Math.PI);
        const 黑腔权 = 1 - 平滑阶跃(内沿 * 0.88, 孔.角径 * 1.04, 夹角);
        cr = cr * (1 - 白边权) + 2.2 * 白边权;
        cg = cg * (1 - 白边权) + 2.1 * 白边权;
        cb = cb * (1 - 白边权) + 1.85 * 白边权;
        cr *= 1 - 黑腔权 * 0.94;
        cg *= 1 - 黑腔权 * 0.95;
        cb *= 1 - 黑腔权 * 0.96;
      }
    }

    posAttr.setXYZ(i, 法向.x * 目标半径, 法向.y * 目标半径, 法向.z * 目标半径);
    颜色数组[i * 3] = Math.min(2.4, cr);
    颜色数组[i * 3 + 1] = Math.min(2.4, cg);
    颜色数组[i * 3 + 2] = Math.min(2.4, cb);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(颜色数组, 3));
  geo.computeVertexNormals();

  // 缝合球面背面经线接缝法线，避免背影出现竖直光影棱线
  const 经分段 = 92;
  const 纬分段 = 68;
  const 列数 = 经分段 + 1;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  for (let row = 1; row < 纬分段; row++) {
    const i0 = row * 列数;
    const i1 = row * 列数 + 经分段;
    const nx = normAttr.getX(i0) + normAttr.getX(i1);
    const ny = normAttr.getY(i0) + normAttr.getY(i1);
    const nz = normAttr.getZ(i0) + normAttr.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    normAttr.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;
  return geo;
}

function 构造弯曲椰毛几何(根宽: number, 长: number, 弯度: number): THREE.BufferGeometry {
  const 扇区 = 5;
  const 段数 = 4;
  const 位置: number[] = [];
  const 索引: number[] = [];

  for (let s = 0; s <= 段数; s++) {
    const t = s / 段数;
    const 半径 = Math.max(0.0005, 根宽 * (1 - t * 0.92));
    const py = t * 长;
    const pz = t * t * 弯度;
    for (let j = 0; j < 扇区; j++) {
      const a = (j / 扇区) * Math.PI * 2;
      位置.push(Math.cos(a) * 半径, py, Math.sin(a) * 半径 + pz);
    }
  }
  for (let s = 0; s < 段数; s++) {
    for (let j = 0; j < 扇区; j++) {
      const nj = (j + 1) % 扇区;
      const a = s * 扇区 + j;
      const b = s * 扇区 + nj;
      const c = (s + 1) * 扇区 + j;
      const d = (s + 1) * 扇区 + nj;
      索引.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function 构造羽状棕榈叶几何(长: number, 半宽: number): THREE.BufferGeometry {
  const 位置: number[] = [];
  const 颜色: number[] = [];
  const 模糊数据: number[] = [];
  const 蒙皮索引: number[] = [];
  const 蒙皮权重: number[] = [];
  const 索引: number[] = [];

  // 6 节连续柔骨节点位置：[0, 0.16, 0.34, 0.52, 0.70, 0.86]
  const 骨点 = [0.0, 0.16, 0.34, 0.52, 0.70, 0.86];

  const 加顶点 = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    z比: number,
    进展 = 0,
    羽展s = 0,
    跨羽 = 0,
    是羽片 = 0
  ) => {
    const idx = 位置.length / 3;
    位置.push(x, y, z);
    颜色.push(r, g, b);
    模糊数据.push(进展, 羽展s, 跨羽, 是羽片);

    const u = Math.max(0, Math.min(1, z比));
    let b0 = 5;
    let b1 = 5;
    let w0 = 1;
    let w1 = 0;
    for (let s = 0; s < 骨点.length - 1; s++) {
      if (u <= 骨点[s + 1]) {
        const f = 平滑阶跃(骨点[s], 骨点[s + 1], u);
        b0 = s;
        b1 = s + 1;
        w0 = 1 - f;
        w1 = f;
        break;
      }
    }
    蒙皮索引.push(b0, b1, 0, 0);
    蒙皮权重.push(w0, w1, 0, 0);
    return idx;
  };

  // 1. 细长坚韧的椰棕榈叶柄与主脉（前段留出光洁叶柄基部，再一路延展至叶梢）
  const 轴段 = 28;
  const 轴环: number[][] = [];
  for (let i = 0; i <= 轴段; i++) {
    const t = i / 轴段;
    const z = t * 长;
    const w = Math.max(0.004, 半宽 * 0.082 * (1 - t * 0.86));
    const h = Math.max(0.003, 半宽 * 0.068 * (1 - t * 0.86));
    const cr = 0.25 + t * 0.20;
    const cg = 0.52 + t * 0.24;
    const cb = 0.09 + t * 0.05;
    轴环.push([
      加顶点(0, h, z, cr * 1.15, cg * 1.08, cb, t, t, 0, 0, 0),
      加顶点(w, 0, z, cr, cg, cb, t, t, 0, 0, 0),
      加顶点(0, -h * 0.65, z, cr * 0.68, cg * 0.74, cb, t, t, 0, 0, 0),
      加顶点(-w, 0, z, cr, cg, cb, t, t, 0, 0, 0),
    ]);
  }
  for (let i = 0; i < 轴段; i++) {
    const r0 = 轴环[i];
    const r1 = 轴环[i + 1];
    for (let j = 0; j < 4; j++) {
      const nj = (j + 1) % 4;
      索引.push(r0[j], r1[j], r0[nj], r0[nj], r1[j], r1[nj]);
    }
  }

  // 2. 26 对条状分明的真棕榈细长羽片（条条分开有缝隙，带斜前冲弧度与飘逸垂尖）
  const 裂对数 = 26;
  const 节距 = (长 * 0.80) / Math.max(1, 裂对数 - 1);
  for (let p = 0; p < 裂对数; p++) {
    const 进展 = p / (裂对数 - 1);
    // 0..0.14 为光杆叶柄，0.14..0.94 长出 26 对分离的椰叶条
    const 根t = 0.14 + 进展 * 0.80;
    const 宽包络 = Math.sin(Math.pow(进展, 0.72) * Math.PI);
    const 裂长 = 半宽 * (0.28 + 0.84 * 宽包络);
    // 条宽仅为间距的 0.36~0.42 倍，保证片片清晰分明、透风不粘成一整块大芭蕉扇
    const 裂半宽 = 节距 * (0.34 + 0.09 * 宽包络) * (1 - 进展 * 0.28);
    const 根z = 根t * 长;
    const 根轴宽 = 半宽 * 0.042 * (1 - 根t * 0.82);
    const 层偏角 = (p % 2 === 0 ? 0.08 : -0.02) + 进展 * 0.03;

    for (const 侧 of [-1, 1]) {
      const 截面段 = 6;
      const 条环: number[][] = [];
      for (let k = 0; k <= 截面段; k++) {
        const s = k / 截面段;
        // 细长矛状羽片：基部略收、中段挺拔、末端拉成修长尖尾
        const 轮廓 = Math.sin(Math.pow(1 - s * 0.96, 0.68) * (Math.PI * 0.5));
        const 叶形宽 = 裂半宽 * (k === 截面段 ? 0.02 : 0.32 + 0.88 * 轮廓) * (1 - Math.pow(s, 2.2) * 0.82);
        // 中后段羽片逐渐更往前顺指（真实棕榈叶越到叶梢越斜向前收拢）
        const 前倾比 = 0.44 + 0.42 * 进展;
        const 侧展度 = 1.0 - 0.36 * Math.pow(进展, 1.5);
        const cx = 侧 * (根轴宽 + s * 裂长 * 侧展度);
        const cz = 根z + s * 裂长 * 前倾比;
        const 垂度 = 0.18 + 0.18 * Math.min(1, 进展 * 1.35);
        const cy =
          s * 层偏角 * 裂长 +
          Math.sin(s * Math.PI * 0.65) * 裂长 * 0.11 -
          Math.pow(s, 1.85) * 裂长 * 垂度;
        const z投影比 = Math.min(1, 根t + (s * 裂长 * 前倾比 * 0.72) / Math.max(0.01, 长));

        const cr = 0.10 + s * 0.28 + 进展 * 0.07;
        const cg = 0.46 + s * 0.34 + 进展 * 0.05;
        const cb = 0.07 + s * 0.06;

        // 清晰折脊，让每根细长棕榈叶条都有立体折面
        const 折深 = 叶形宽 * 0.48;
        const vA = 加顶点(cx, cy - 折深, cz - 叶形宽, cr * 0.82, cg * 0.86, cb, z投影比, 根t, s, -1, 1);
        const vMid = 加顶点(cx, cy + 折深 * 0.65, cz, cr * 1.12, cg * 1.08, cb, z投影比, 根t, s, 0, 1);
        const vB = 加顶点(cx, cy - 折深, cz + 叶形宽, cr * 0.86, cg * 0.90, cb, z投影比, 根t, s, 1, 1);
        条环.push([vA, vMid, vB]);
      }
      for (let k = 0; k < 截面段; k++) {
        const a = 条环[k];
        const b = 条环[k + 1];
        if (侧 > 0) {
          索引.push(a[0], b[0], a[1], a[1], b[0], b[1]);
          索引.push(a[1], b[1], a[2], a[2], b[1], b[2]);
        } else {
          索引.push(a[0], a[1], b[0], a[1], b[1], b[0]);
          索引.push(a[1], a[2], b[1], a[2], b[2], b[1]);
        }
      }
    }
  }

  // 3. 顶端收拢的三叉细尖梢羽簇（绝不留钝三角块）
  const 尖根t = 0.93;
  const 尖根z = 尖根t * 长;
  const 尖余 = 长 * 0.13;
  for (const 叉偏 of [-0.075, 0, 0.075]) {
    const 叉长 = 叉偏 === 0 ? 尖余 * 1.15 : 尖余 * 0.88;
    const 根偏X = 叉偏 * 半宽 * 0.22;
    const 尖偏X = 叉偏 * 半宽 * 1.35;
    const w0 = 半宽 * 0.032;
    const vL = 加顶点(根偏X - w0, -w0 * 0.3, 尖根z, 0.22, 0.62, 0.10, 尖根t, 尖根t, 0, -1, 0.85);
    const vM = 加顶点(根偏X, w0 * 0.6, 尖根z, 0.28, 0.70, 0.12, 尖根t, 尖根t, 0, 0, 0.85);
    const vR = 加顶点(根偏X + w0, -w0 * 0.3, 尖根z, 0.22, 0.62, 0.10, 尖根t, 尖根t, 0, 1, 0.85);
    const vTip = 加顶点(尖偏X, -叉长 * 0.36, 尖根z + 叉长, 0.44, 0.84, 0.15, 1.0, 1.0, 1, 0, 1.0);
    索引.push(vL, vTip, vM, vM, vTip, vR);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(颜色, 3));
  geo.setAttribute('aBlurData', new THREE.Float32BufferAttribute(模糊数据, 4));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(蒙皮索引, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(蒙皮权重, 4));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

interface 棕榈叶单元 {
  方位角: number;
  基础仰角: number;
  长度: number;
  半宽: number;
  相位偏: number;
  叶枢: THREE.Group;
  骨骼组: THREE.Bone[];
  下垂弹簧: 二阶惯性弹簧;
  梢摆弹簧: 二阶惯性弹簧;
  侧甩弹簧: 二阶惯性弹簧;
}

interface 叶残影层单元 {
  叶残影枢: THREE.Group;
  骨骼组: THREE.Bone[];
  基准长: number;
}

interface 叶历史帧 {
  时间: number;
  球转阵: THREE.Matrix4;
  骨角: Float64Array; // 3片叶 * 6节骨 * 3欧拉角 = 54
  叶长拉长: number;
}

export class 椰子保龄球模型 extends 基类模型 {
  private 总枢: THREE.Group = new THREE.Group();
  private 形变枢: THREE.Group = new THREE.Group();
  private 倾斜枢: THREE.Group = new THREE.Group();
  private 滚动枢: THREE.Group = new THREE.Group();
  private 球体组: THREE.Group = new THREE.Group();
  private 呆毛枢: THREE.Group = new THREE.Group();
  private 叶冠枢: THREE.Group = new THREE.Group();
  private 棕榈叶组: 棕榈叶单元[] = [];
  private 棕榈叶主材: THREE.MeshStandardMaterial | null = null;
  private 叶模糊残影组: THREE.Group = new THREE.Group();
  private 叶残影层组: 叶残影层单元[][] = []; // [echo 0..2][leaf 0..2]
  private 叶模糊统一值 = { value: 0 };
  private 残影透明统一组 = [{ value: 0 }, { value: 0 }, { value: 0 }];
  private 叶模糊度 = 0;
  private 叶历史帧池: 叶历史帧[] = [];
  private 叶历史写游标 = 0;
  private 已记录叶历史 = false;
  private 上次叶记录时间 = 0;
  private 上一滚速 = 0;
  private 上一跃速 = 0;
  private 上一跳跃高 = 0;
  private 静止展开权 = 1;

  private 左瞳枢: THREE.Group = new THREE.Group();
  private 右瞳枢: THREE.Group = new THREE.Group();
  private 左瞳珠: THREE.Mesh | null = null;
  private 右瞳珠: THREE.Mesh | null = null;
  private 左瞳仁: THREE.Mesh | null = null;
  private 右瞳仁: THREE.Mesh | null = null;
  private 左星眼: THREE.Group | null = null;
  private 右星眼: THREE.Group | null = null;
  private 左晕眼: THREE.Group | null = null;
  private 右晕眼: THREE.Group | null = null;
  private 左上眼睑: THREE.Mesh | null = null;
  private 右上眼睑: THREE.Mesh | null = null;
  private 左下笑睑: THREE.Group | null = null;
  private 右下笑睑: THREE.Group | null = null;
  private 左眉丛枢: THREE.Group = new THREE.Group();
  private 右眉丛枢: THREE.Group = new THREE.Group();
  private 嘴内芯枢: THREE.Group = new THREE.Group();
  private 嘴内舌: THREE.Mesh | null = null;
  private 上牙弧: THREE.Mesh | null = null;
  private 下牙弧: THREE.Mesh | null = null;

  private 瞳材: THREE.MeshStandardMaterial | null = null;
  private 星眼材: THREE.MeshBasicMaterial | null = null;
  private 晕眼材: THREE.MeshBasicMaterial | null = null;
  private 舌材: THREE.MeshStandardMaterial | null = null;
  private 牙材: THREE.MeshStandardMaterial | null = null;

  private 表情态 = {
    瞳X: 0,
    瞳Y: 0,
    左瞳缩: 1,
    右瞳缩: 1,
    瞳仁缩: 1,
    左闭: 0,
    右闭: 0,
    左笑眯: 0,
    右笑眯: 0,
    左眉高: 0,
    右眉高: 0,
    左眉斜: 0,
    右眉斜: 0,
    嘴Y: -0.055,
    嘴宽: 1.12,
    嘴高: 0.62,
    舌偏X: 0,
    舌伸Z: 0,
    露齿度: 0,
    星眼权: 0,
    晕眼权: 0,
    发光强: 0.18,
  };

  private 椰渣尘池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始大小: number;
    初始透明度: number;
  }[] = [];
  private 尘粒采样计时 = 0;

  private 残影队列: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始透明度: number;
  }[] = [];
  private 残影采样计时 = 0;

  private 滚转角 = 0;
  private 偏滚角 = 0;
  private 当前滚速 = 0;
  private 撞击跳相位 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super(
      'coconut',
      '椰子保龄球',
      '圆滚滚的毛椰子做成保龄球，正面那三个洞就是它的两只眼睛和一张大嘴，跑起来贴地咕噜噜乱滚'
    );
    this.参数 = { 整体大小: 1.0, 椰毛多少: 1.0, 滚转劲头: 1.1 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '整体大小', 名称: '整体大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '椰毛多少', 名称: '椰毛多少', 类型: '数字', 最小值: 0.3, 最大值: 1.6, 步长: 0.1, 默认值: 1.0 },
      { 键: '滚转劲头', 名称: '滚转劲头', 类型: '数字', 最小值: 0.6, 最大值: 2.0, 步长: 0.1, 默认值: 1.1 },
    ];
  }

  构建() {
    const k = (Number(this.参数.整体大小) || 1.0) * 0.8;
    const 毛倍 = Number(this.参数.椰毛多少) || 1.0;
    const R = 1.04 * k;
    const 纹理 = 获取椰子壳纹理();

    this.总枢 = new THREE.Group();
    this.总枢.position.set(0, R * 1.055, 0);
    this.模型组.add(this.总枢);

    this.形变枢 = new THREE.Group();
    this.总枢.add(this.形变枢);

    this.倾斜枢 = new THREE.Group();
    this.倾斜枢.rotation.order = 'YXZ';
    this.形变枢.add(this.倾斜枢);

    this.滚动枢 = new THREE.Group();
    this.滚动枢.rotation.order = 'YXZ';
    this.倾斜枢.add(this.滚动枢);

    this.球体组 = new THREE.Group();
    this.滚动枢.add(this.球体组);

    // 三个真正的保龄球凹洞：上方两个眼睛小指洞 + 下方居中一张大拇指嘴洞
    const 左眼轴 = new THREE.Vector3(0.255, 0.245, 0.935).normalize();
    const 右眼轴 = new THREE.Vector3(-0.255, 0.245, 0.935).normalize();
    const 嘴孔轴 = new THREE.Vector3(0, -0.185, 0.983).normalize();

    const 孔列表: 孔位定义[] = [
      { 轴: 左眼轴, 角径: 0.145, 深比: 0.44 },
      { 轴: 右眼轴, 角径: 0.145, 深比: 0.44 },
      { 轴: 嘴孔轴, 角径: 0.215, 深比: 0.48 },
    ];

    // 1. 雕刻出真凹洞的椰子保龄球壳体
    const 椰壳材 = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: 纹理?.色图 ?? null,
      bumpMap: 纹理?.凹凸图 ?? null,
      bumpScale: 0.055 * k,
      roughnessMap: 纹理?.粗糙图 ?? null,
      roughness: 0.78,
      metalness: 0.04,
      clearcoat: 0.34,
      clearcoatRoughness: 0.44,
      vertexColors: true,
    });
    const 球几何 = 构造椰子打孔球体几何(R, 孔列表);
    const 椰球网 = new THREE.Mesh(球几何, 椰壳材);
    椰球网.castShadow = true;
    椰球网.receiveShadow = true;
    this.球体组.add(椰球网);

    // 2. 三个保龄球凹洞内壁：白椰肉斜切边缘 + 漆黑内腔 + 洞底眼神与嘴芯
    const 白椰肉材 = new THREE.MeshStandardMaterial({
      color: 0xf7eed8,
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const 深洞黑腔材 = new THREE.MeshStandardMaterial({
      color: 0x0f0603,
      roughness: 0.32,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.瞳材 = new THREE.MeshStandardMaterial({
      color: 0xfff7e2,
      emissive: new THREE.Color(0xff9a2e),
      emissiveIntensity: 0.18,
      roughness: 0.20,
      metalness: 0.06,
    });
    const 瞳仁材 = new THREE.MeshBasicMaterial({ color: 0x1a0b04 });
    const 瞳高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.星眼材 = new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.95 });
    this.晕眼材 = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    const 眼睑黑材 = new THREE.MeshStandardMaterial({
      color: 0x160a05,
      roughness: 0.65,
      metalness: 0.0,
    });
    const 眉丛棕材 = new THREE.MeshStandardMaterial({
      color: 0x2c1408,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.舌材 = new THREE.MeshStandardMaterial({
      color: 0xe13b4b,
      emissive: new THREE.Color(0x7f1d1d),
      emissiveIntensity: 0.16,
      roughness: 0.36,
      metalness: 0.02,
    });
    this.牙材 = new THREE.MeshStandardMaterial({
      color: 0xfcf6e8,
      emissive: new THREE.Color(0x524632),
      emissiveIntensity: 0.08,
      roughness: 0.32,
      metalness: 0.04,
    });

    const 建孔缘与深腔 = (
      轴: THREE.Vector3,
      外半径: number,
      内半径: number,
      外沿Z: number,
      白止Z: number,
      洞底Z: number
    ) => {
      const 孔组 = new THREE.Group();
      孔组.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), 轴);
      this.球体组.add(孔组);

      // 白椰肉切口倒角（Lathe 绕 Y 轴，绕 X 旋转 90° 让 +Y 对齐 +Z 朝外）
      const 肉剖面 = [
        new THREE.Vector2(外半径, 外沿Z - 0.004 * R),
        new THREE.Vector2(外半径 * 0.92, 外沿Z + 0.008 * R),
        new THREE.Vector2(内半径 * 1.04, (外沿Z + 白止Z) * 0.52),
        new THREE.Vector2(内半径, 白止Z),
      ];
      const 肉环几 = new THREE.LatheGeometry(肉剖面, 28);
      肉环几.rotateX(Math.PI / 2);
      const 肉环网 = new THREE.Mesh(肉环几, 白椰肉材);
      孔组.add(肉环网);

      // 漆黑保龄球指洞内壁与洞底
      const 洞壁几 = new THREE.CylinderGeometry(内半径 * 1.01, 内半径 * 0.88, 白止Z - 洞底Z + 0.02 * R, 28, 1, true);
      洞壁几.rotateX(Math.PI / 2);
      const 洞壁网 = new THREE.Mesh(洞壁几, 深洞黑腔材);
      洞壁网.position.z = (白止Z + 洞底Z) * 0.5;
      孔组.add(洞壁网);

      const 洞底网 = new THREE.Mesh(new THREE.CircleGeometry(内半径 * 0.92, 24), 深洞黑腔材);
      洞底网.position.z = 洞底Z;
      孔组.add(洞底网);

      return 孔组;
    };

    // 左右两个眼睛指洞
    const 左眼孔组 = 建孔缘与深腔(左眼轴, 0.165 * R, 0.122 * R, 0.985 * R, 0.885 * R, 0.57 * R);
    const 右眼孔组 = 建孔缘与深腔(右眼轴, 0.165 * R, 0.122 * R, 0.985 * R, 0.885 * R, 0.57 * R);

    const 装眼洞内珠 = (孔组: THREE.Group, 瞳枢: THREE.Group, 眉枢: THREE.Group, sx: 1 | -1) => {
      瞳枢.position.set(0, 0, 0.67 * R);
      孔组.add(瞳枢);

      const 瞳珠 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * R, 16, 12), this.瞳材!);
      瞳珠.scale.set(1.0, 1.08, 0.52);
      瞳枢.add(瞳珠);

      const 瞳仁 = new THREE.Mesh(new THREE.SphereGeometry(0.029 * R, 12, 10), 瞳仁材);
      瞳仁.position.set(0, 0, 0.044 * R);
      瞳仁.scale.set(1.0, 1.06, 0.40);
      瞳珠.add(瞳仁);

      const 大白点 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * R, 10, 8), 瞳高光材);
      大白点.position.set(-0.018 * R, 0.022 * R, 0.056 * R);
      瞳珠.add(大白点);

      const 小白点 = new THREE.Mesh(new THREE.SphereGeometry(0.009 * R, 8, 6), 瞳高光材);
      小白点.position.set(0.017 * R, -0.015 * R, 0.055 * R);
      瞳珠.add(小白点);

      // 星星闪耀瞳（庆祝/跳舞/吟唱/开心）
      const 星眼 = new THREE.Group();
      星眼.position.set(0, 0, 0.072 * R);
      const 横星 = new THREE.Mesh(new THREE.BoxGeometry(0.115 * R, 0.022 * R, 0.014 * R), this.星眼材!);
      const 竖星 = new THREE.Mesh(new THREE.BoxGeometry(0.022 * R, 0.115 * R, 0.014 * R), this.星眼材!);
      const 菱星 = new THREE.Mesh(new THREE.OctahedronGeometry(0.036 * R, 0), this.星眼材!);
      菱星.scale.set(1, 1, 0.35);
      星眼.add(横星, 竖星, 菱星);
      星眼.visible = false;
      瞳枢.add(星眼);

      // 眩晕/挂彩叉叉眼
      const 晕眼 = new THREE.Group();
      晕眼.position.set(0, 0, 0.074 * R);
      const 叉一 = new THREE.Mesh(new THREE.BoxGeometry(0.125 * R, 0.022 * R, 0.014 * R), this.晕眼材!);
      叉一.rotation.z = Math.PI * 0.25;
      const 叉二 = new THREE.Mesh(new THREE.BoxGeometry(0.125 * R, 0.022 * R, 0.014 * R), this.晕眼材!);
      叉二.rotation.z = -Math.PI * 0.25;
      晕眼.add(叉一, 叉二);
      晕眼.visible = false;
      瞳枢.add(晕眼);

      const 上睑 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * R, 0.17 * R, 0.03 * R), 眼睑黑材);
      上睑.position.set(0, 0.12 * R, 0.78 * R);
      上睑.scale.set(1, 0.01, 1);
      上睑.visible = false;
      孔组.add(上睑);

      // 下笑眼弧遮罩：黑色内腔遮片从下方顶起，配合月牙亮弧把瞳孔挤成清晰的“^^”笑眼弯月
      const 下笑睑 = new THREE.Group();
      const 笑遮下片 = new THREE.Mesh(
        new THREE.CircleGeometry(0.112 * R, 18, Math.PI, Math.PI),
        眼睑黑材
      );
      const 笑遮上弧 = new THREE.Mesh(
        new THREE.CircleGeometry(0.082 * R, 18, 0, Math.PI),
        眼睑黑材
      );
      笑遮上弧.scale.set(1.06, 0.56, 1);
      笑遮上弧.position.z = 0.002 * R;
      const 笑亮弯弧 = new THREE.Mesh(
        new THREE.TorusGeometry(0.072 * R, 0.016 * R, 8, 16, Math.PI),
        this.瞳材!
      );
      笑亮弯弧.scale.set(1.04, 0.56, 0.50);
      笑亮弯弧.position.z = 0.005 * R;
      下笑睑.add(笑遮下片, 笑遮上弧, 笑亮弯弧);
      下笑睑.position.set(0, -0.125 * R, 0.785 * R);
      下笑睑.visible = false;
      孔组.add(下笑睑);

      // 眼洞上方紧贴球壳的粗纤维椰毛浓眉丛
      眉枢.position.set(0, 0.175 * R, 0.972 * R);
      const 主眉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.020 * R, 0.145 * R, 4, 8), 眉丛棕材);
      主眉.rotation.z = Math.PI * 0.5 - sx * 0.08;
      主眉.scale.set(0.95, 1.0, 0.65);
      const 眉梢毛 = new THREE.Mesh(new THREE.ConeGeometry(0.020 * R, 0.068 * R, 5), 眉丛棕材);
      眉梢毛.position.set(sx * 0.088 * R, 0.014 * R, -0.005 * R);
      眉梢毛.rotation.z = -sx * 1.15;
      眉枢.add(主眉, 眉梢毛);
      孔组.add(眉枢);

      return { 瞳珠, 瞳仁, 星眼, 晕眼, 上睑, 下笑睑 };
    };
    this.左瞳枢 = new THREE.Group();
    this.右瞳枢 = new THREE.Group();
    this.左眉丛枢 = new THREE.Group();
    this.右眉丛枢 = new THREE.Group();
    const 左眼建 = 装眼洞内珠(左眼孔组, this.左瞳枢, this.左眉丛枢, 1);
    const 右眼建 = 装眼洞内珠(右眼孔组, this.右瞳枢, this.右眉丛枢, -1);
    this.左瞳珠 = 左眼建.瞳珠;
    this.右瞳珠 = 右眼建.瞳珠;
    this.左瞳仁 = 左眼建.瞳仁;
    this.右瞳仁 = 右眼建.瞳仁;
    this.左星眼 = 左眼建.星眼;
    this.右星眼 = 右眼建.星眼;
    this.左晕眼 = 左眼建.晕眼;
    this.右晕眼 = 右眼建.晕眼;
    this.左上眼睑 = 左眼建.上睑;
    this.右上眼睑 = 右眼建.上睑;
    this.左下笑睑 = 左眼建.下笑睑;
    this.右下笑睑 = 右眼建.下笑睑;

    // 下方大拇指嘴洞
    const 嘴孔组 = 建孔缘与深腔(嘴孔轴, 0.242 * R, 0.178 * R, 0.974 * R, 0.855 * R, 0.52 * R);
    this.嘴内芯枢 = new THREE.Group();
    this.嘴内芯枢.position.set(0, 0, 0.64 * R);
    嘴孔组.add(this.嘴内芯枢);

    this.嘴内舌 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * R, 14, 10), this.舌材);
    this.嘴内舌.scale.set(1.12, 0.62, 0.58);
    this.嘴内舌.position.set(0, -0.055 * R, 0);
    this.嘴内芯枢.add(this.嘴内舌);

    // 咧嘴大笑/呲牙蓄力时的俏皮白椰牙弧
    this.上牙弧 = new THREE.Mesh(new THREE.BoxGeometry(0.185 * R, 0.044 * R, 0.036 * R), this.牙材);
    this.上牙弧.position.set(0, 0.095 * R, 0.12 * R);
    this.上牙弧.visible = false;
    this.嘴内芯枢.add(this.上牙弧);

    this.下牙弧 = new THREE.Mesh(new THREE.BoxGeometry(0.160 * R, 0.036 * R, 0.032 * R), this.牙材);
    this.下牙弧.position.set(0, -0.102 * R, 0.115 * R);
    this.下牙弧.visible = false;
    this.嘴内芯枢.add(this.下牙弧);

    // 3. 头顶三片硕大茂密、极其柔软的羽状棕榈叶（焊死在头顶椰蒂上，绝对随球 360° 转动）
    this.叶冠枢 = new THREE.Group();
    this.叶冠枢.position.set(0, R * 0.96, -0.02 * R);
    this.球体组.add(this.叶冠枢);

    const 椰蒂材 = new THREE.MeshStandardMaterial({
      color: 0x4b3818,
      roughness: 0.92,
      metalness: 0.02,
    });
    const 椰蒂托 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085 * R, 0.165 * R, 0.11 * R, 12),
      椰蒂材
    );
    椰蒂托.position.set(0, 0.015 * R, 0);
    椰蒂托.castShadow = true;
    this.叶冠枢.add(椰蒂托);

    const 注入叶动态模糊着色器 = (
      材质: THREE.MeshStandardMaterial,
      是残影: boolean,
      残影透?: { value: number }
    ) => {
      材质.customProgramCacheKey = () => (是残影 ? 'coconut-palm-trail' : 'coconut-palm-main');
      材质.onBeforeCompile = (shader) => {
        shader.uniforms.uLeafBlur = this.叶模糊统一值;
        shader.uniforms.uLeafLen = { value: 2.66 * k };
        shader.uniforms.uLeafSpread = { value: 是残影 ? 1.55 : 1.0 };
        shader.uniforms.uIsTrail = { value: 是残影 ? 1.0 : 0.0 };
        shader.uniforms.uTrailAlpha = 残影透 ?? { value: 1.0 };

        shader.vertexShader =
          `
          uniform float uLeafBlur;
          uniform float uLeafLen;
          uniform float uLeafSpread;
          attribute vec4 aBlurData;
          varying vec4 vBlurData;
          ` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            vBlurData = aBlurData;
            if (uLeafBlur > 0.001 && aBlurData.w > 0.01) {
              float fMask = aBlurData.w;
              float spreadWave = 0.38 + 0.62 * sin(min(1.0, aBlurData.y) * 2.65);
              transformed.z += aBlurData.z * fMask * uLeafBlur * (0.0145 * uLeafLen * uLeafSpread) * spreadWave;
              transformed.y += (abs(aBlurData.z) - 0.42) * 0.012 * uLeafBlur * fMask;
              float tipRound = smoothstep(0.50, 1.0, aBlurData.y) * 0.22 * uLeafBlur * fMask;
              transformed.x *= (1.0 - tipRound);
            }
            `
          );

        shader.fragmentShader =
          `
          uniform float uLeafBlur;
          uniform float uIsTrail;
          uniform float uTrailAlpha;
          varying vec4 vBlurData;
          ` +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
            #include <color_fragment>
            if (uLeafBlur > 0.001) {
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.58, 0.12), uLeafBlur * 0.48 * vBlurData.w);
              if (uIsTrail > 0.5) {
                float edgeSoft = 1.0 - smoothstep(0.08, 1.0, abs(vBlurData.z));
                float tipSoft = 1.0 - smoothstep(0.20, 1.0, vBlurData.y);
                float rootSoft = smoothstep(0.02, 0.16, vBlurData.x);
                float blurMask = mix(0.55, edgeSoft * tipSoft, vBlurData.w) * rootSoft;
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.66, 0.16), 0.35);
                diffuseColor.a *= uTrailAlpha * blurMask;
              }
            }
            `
          );
      };
    };

    const 棕榈叶材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    注入叶动态模糊着色器(棕榈叶材, false);
    this.棕榈叶主材 = 棕榈叶材;

    this.叶模糊残影组 = new THREE.Group();
    this.叶模糊残影组.visible = false;
    this.标记非导出特效(this.叶模糊残影组);
    this.模型组.add(this.叶模糊残影组);

    const 残影材组: THREE.MeshStandardMaterial[] = [];
    for (let e = 0; e < 3; e++) {
      const 残影材 = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.90,
        metalness: 0.0,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      注入叶动态模糊着色器(残影材, true, this.残影透明统一组[e]);
      残影材组.push(残影材);
    }

    this.棕榈叶组 = [];
    this.叶残影层组 = [[], [], []];
    // 椰子恢复原本大小，但保留大叶宽幅并把三片棕榈叶拉长成飘逸修长的热带大椰叶（2.52m~2.78m）
    const 三叶配置: [number, number, number, number][] = [
      [Math.PI * 0.42, -0.36, 2.64, 0.0],
      [-Math.PI * 0.44, -0.34, 2.52, 2.1],
      [Math.PI * 0.98, -0.30, 2.78, 4.2],
    ];
    for (let i = 0; i < 三叶配置.length; i++) {
      const [方位角, 基础仰角, 基础长, 相位偏] = 三叶配置[i];
      const 叶长 = 基础长 * k;
      const 叶半宽 = 0.68 * k;
      const 叶几何 = 构造羽状棕榈叶几何(叶长, 叶半宽);

      const 叶枢 = new THREE.Group();
      叶枢.position.set(0, 0.08 * R, 0);
      叶枢.rotation.y = 方位角;
      this.叶冠枢.add(叶枢);

      // 6 节连续骨骼：[0, 0.16, 0.34, 0.52, 0.70, 0.86]，采用 YXZ 欧拉顺序使偏航/抬仰/滚平完全解耦
      const 骨0 = new THREE.Bone();
      骨0.rotation.order = 'YXZ';
      骨0.position.set(0, 0, 0);
      const 骨1 = new THREE.Bone();
      骨1.rotation.order = 'YXZ';
      骨1.position.set(0, 0, 叶长 * 0.16);
      const 骨2 = new THREE.Bone();
      骨2.rotation.order = 'YXZ';
      骨2.position.set(0, 0, 叶长 * 0.18);
      const 骨3 = new THREE.Bone();
      骨3.rotation.order = 'YXZ';
      骨3.position.set(0, 0, 叶长 * 0.18);
      const 骨4 = new THREE.Bone();
      骨4.rotation.order = 'YXZ';
      骨4.position.set(0, 0, 叶长 * 0.18);
      const 骨5 = new THREE.Bone();
      骨5.rotation.order = 'YXZ';
      骨5.position.set(0, 0, 叶长 * 0.16);
      骨0.add(骨1);
      骨1.add(骨2);
      骨2.add(骨3);
      骨3.add(骨4);
      骨4.add(骨5);

      const 叶网 = new THREE.SkinnedMesh(叶几何, 棕榈叶材);
      叶网.castShadow = true;
      叶网.receiveShadow = true;
      叶网.frustumCulled = false;
      叶网.add(骨0);
      叶网.bind(new THREE.Skeleton([骨0, 骨1, 骨2, 骨3, 骨4, 骨5]));
      叶枢.add(叶网);

      this.棕榈叶组.push({
        方位角,
        基础仰角,
        长度: 叶长,
        半宽: 叶半宽,
        相位偏,
        叶枢,
        骨骼组: [骨0, 骨1, 骨2, 骨3, 骨4, 骨5],
        下垂弹簧: new 二阶惯性弹簧(),
        梢摆弹簧: new 二阶惯性弹簧(),
        侧甩弹簧: new 二阶惯性弹簧(),
      });

      // 3 层柔羽残影拖尾叶（共用同一几何体，只复制轻骨骼链）
      for (let e = 0; e < 3; e++) {
        const 叶残影枢 = new THREE.Group();
        叶残影枢.matrixAutoUpdate = false;
        this.叶模糊残影组.add(叶残影枢);

        const 残影叶枢 = new THREE.Group();
        残影叶枢.position.set(0, 1.04 * R, -0.02 * R);
        残影叶枢.rotation.y = 方位角;
        叶残影枢.add(残影叶枢);

        const 残骨节比 = [0, 0.16, 0.18, 0.18, 0.18, 0.16];
        const 残骨组: THREE.Bone[] = [];
        for (let b = 0; b < 6; b++) {
          const 骨 = new THREE.Bone();
          骨.rotation.order = 'YXZ';
          骨.position.set(0, 0, 叶长 * 残骨节比[b]);
          if (b > 0) 残骨组[b - 1].add(骨);
          残骨组.push(骨);
        }

        const 残影网 = new THREE.SkinnedMesh(叶几何, 残影材组[e]);
        残影网.castShadow = false;
        残影网.receiveShadow = false;
        残影网.frustumCulled = false;
        残影网.renderOrder = 4 - e;
        残影网.add(残骨组[0]);
        残影叶枢.add(残影网);
        this.模型组.updateMatrixWorld(true);
        残影网.bind(new THREE.Skeleton(残骨组));

        this.叶残影层组[e].push({
          叶残影枢,
          骨骼组: 残骨组,
          基准长: 叶长,
        });
      }
    }

    this.叶历史帧池 = Array.from({ length: 8 }, () => ({
      时间: 0,
      球转阵: new THREE.Matrix4(),
      骨角: new Float64Array(54),
      叶长拉长: 1,
    }));
    this.叶历史写游标 = 0;
    this.已记录叶历史 = false;
    this.叶模糊度 = 0;
    this.叶模糊统一值.value = 0;

    // 3b. 散落在壳表的弯曲椰子糙毛（绝不挡住正面三个洞）
    const 椰毛暗材 = new THREE.MeshStandardMaterial({
      color: 0x3b1d0b,
      roughness: 0.96,
      metalness: 0.0,
    });
    const 椰毛棕材 = new THREE.MeshStandardMaterial({
      color: 0x6b3a1b,
      roughness: 0.94,
      metalness: 0.0,
    });

    this.呆毛枢 = new THREE.Group();
    this.呆毛枢.position.set(0, R * 0.96, -0.04 * R);
    this.球体组.add(this.呆毛枢);

    // 椰蒂周围几撮翘起的短糙椰丝
    const 呆毛配置: [number, number, number, number, number][] = [
      [0.06, 0.05, 0.11, 0.72, 0.18],
      [0.08, -0.06, 0.10, -0.68, 0.55],
      [-0.08, -0.04, 0.10, 0.66, -0.52],
      [-0.05, 0.06, 0.09, 0.58, 0.62],
    ];
    for (let i = 0; i < 呆毛配置.length; i++) {
      const [ox, oz, len, rx, rz] = 呆毛配置[i];
      const 几 = 构造弯曲椰毛几何(0.018 * R, len * R * (0.78 + 0.22 * 毛倍), 0.040 * R);
      const 毛 = new THREE.Mesh(几, i % 2 === 0 ? 椰毛棕材 : 椰毛暗材);
      毛.position.set(ox * R, -0.03 * R, oz * R);
      毛.rotation.set(rx, i * 1.3, rz);
      毛.castShadow = true;
      this.呆毛枢.add(毛);
    }

    // 壳表贴身短毛刺（严格避开正面三个孔洞）
    const 毛数量 = Math.max(8, Math.round(28 * 毛倍));
    const 上轴 = new THREE.Vector3(0, 1, 0);
    const 贴面四元 = new THREE.Quaternion();
    const 法向 = new THREE.Vector3();
    const 切向偏 = new THREE.Vector3();
    for (let i = 0; i < 毛数量; i++) {
      // 用黄金螺旋在球面均匀分布
      const t = (i + 0.5) / 毛数量;
      const y = 1 - 2 * t;
      // 下半球极点少放几根，防止底部毛刺戳出接触面太多
      if (y < -0.78) continue;
      const r环 = Math.sqrt(Math.max(0, 1 - y * y));
      const 方位 = i * 2.3999632;
      法向.set(Math.cos(方位) * r环, y, Math.sin(方位) * r环).normalize();

      // 避开正面三个保龄球洞周围安全区
      let 太近孔 = false;
      for (let h = 0; h < 孔列表.length; h++) {
        if (Math.acos(Math.max(-1, Math.min(1, 法向.dot(孔列表[h].轴)))) < 孔列表[h].角径 * 1.75) {
          太近孔 = true;
          break;
        }
      }
      if (太近孔) continue;

      const 毛长 = (0.095 + ((i * 19) % 7) * 0.012) * R;
      const 弯 = (0.032 + ((i * 11) % 5) * 0.008) * R;
      const 几 = 构造弯曲椰毛几何(0.018 * R, 毛长, 弯);
      const 毛 = new THREE.Mesh(几, i % 3 === 0 ? 椰毛暗材 : 椰毛棕材);

      // 沿着表面斜贴着长出去，既毛茸茸又不戳穿路面
      切向偏.set(-法向.z, 0.35, 法向.x).normalize().lerp(法向, 0.42).normalize();
      贴面四元.setFromUnitVectors(上轴, 切向偏);
      毛.position.copy(法向).multiplyScalar(R * 0.985);
      毛.quaternion.copy(贴面四元);
      this.球体组.add(毛);
    }

    // 4. 残影与椰渣粉尘池（零运行时内存分配）
    const 渣几 = new THREE.DodecahedronGeometry(0.115 * k, 0);
    const 渣色 = [0x6b3a1b, 0xf7eed8, 0x8b4c24, 0xd6b588];
    this.椰渣尘池 = [];
    for (let i = 0; i < 28; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 渣色[i % 渣色.length],
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(渣几, 材质);
      mesh.position.set(0, R, 0);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.椰渣尘池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 99,
        寿命: 0.42,
        初始大小: 1,
        初始透明度: 0.72,
      });
    }

    const 残影几 = new THREE.SphereGeometry(R * 0.98, 18, 14);
    this.残影队列 = [];
    for (let i = 0; i < 6; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(残影几, 材质);
      mesh.position.set(0, R, 0);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.残影队列.push({
        mesh,
        材质,
        世界坐标: new THREE.Vector3(),
        后移方向: new THREE.Vector3(),
        存活时间: 99,
        寿命: 0.22,
        初始透明度: 0.34,
      });
    }

    // 5. 尾气挂点组（绑在总枢后下方，绝对不会随椰子球滚动翻到天上去）
    this.尾气挂点组 = [];
    for (const sx of [-0.32, 0.32]) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(sx * R, -0.45 * R, -0.96 * R);
      this.总枢.add(挂点);
      this.尾气挂点组.push(挂点);
    }

    // 6. 漂移触点组（贴紧球底面滚动接触点）
    this.漂移触点组 = [];
    const 底挂点 = new THREE.Object3D();
    底挂点.position.set(0, 0.02 * k, 0);
    this.模型组.add(底挂点);
    this.漂移触点组.push({
      键后缀: 'coconut-ball',
      挂点: 底挂点,
      贴地: true,
      宽: 0.78,
      轨色: [0.36, 0.19, 0.09],
      烟色: [0.92, 0.84, 0.70],
      烟起大: 0.62,
      烟终大: 2.05,
      烟频: 38,
      烟浓: 0.42,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });
  }

  private 抛撒椰渣尘(中心X: number, 地面Y: number, 中心Z: number, 个数: number, 强度: number) {
    const k = (Number(this.参数.整体大小) || 1.0) * 0.8;
    for (let i = 0; i < 个数; i++) {
      const p =
        this.椰渣尘池.find((q) => q.存活时间 >= q.寿命) ||
        this.椰渣尘池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      const 侧 = (Math.random() - 0.5) * 2.2;
      p.位置.set(
        中心X + (Math.random() - 0.5) * 0.75 * k,
        地面Y + (0.06 + Math.random() * 0.14) * k,
        中心Z - (0.1 + Math.random() * 0.35) * k
      );
      p.速度.set(
        侧 * (1.8 + Math.random() * 3.2) * 强度,
        (1.4 + Math.random() * 2.8) * 强度,
        -(3.8 + Math.random() * 5.2) * 强度
      );
      p.存活时间 = 0;
      p.寿命 = 0.28 + Math.random() * 0.26;
      p.初始大小 = (0.55 + Math.random() * 0.55) * 强度;
      p.初始透明度 = Math.min(0.85, 0.45 + 强度 * 0.24);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = (Number(this.参数.整体大小) || 1.0) * 0.8;
    const R = 1.04 * k;
    const 滚劲 = Number(this.参数.滚转劲头) || 1.1;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大加速';
    const 是连喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是连喷 || 是小喷;
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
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
    const 是攻击 = 是左攻 || 是右攻;
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是死亡 = this.当前动作 === '死亡';
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.70) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是复位 = this.当前动作 === '复活';
    const 是倒车 =
      this.当前动作 !== '待机' &&
      (!!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急刹 &&
      !是起步 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱 &&
      !加速中;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复位
      ? 环境?.复位进度 !== undefined
        ? 环境.复位进度
        : (this.动作计时 % 1.15) / 1.15
      : 0;
    const 攻相 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.56) : (this.动作计时 % 0.86) / 0.86) : 0;
    const 普攻相 = 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.45) : (this.动作计时 % 0.72) / 0.72) : 0;
    const 普攻蓄 = 是普攻 ? Math.sin(平滑阶跃(0.0, 0.28, 普攻相) * Math.PI) : 0;
    const 普攻突 = 是普攻 ? Math.sin(平滑阶跃(0.24, 0.78, 普攻相) * Math.PI) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 重创 = this.步进重创状态(dt);

    // 攻击轨迹配合甩出去的长椰叶扫出宽阔绿金弧光
    const 轨进 = Math.max(0, Math.min(1, (攻相 - 0.18) / 0.54));
    this.更新攻击轨迹(是攻击, 攻向, 是攻击 ? 0.14 + 轨进 * 0.86 : 0, 0x22c55e, 0xfef08a, 2.25 * k, R * 1.28, 0.14);

    const 展示跑 = !环境 && (加速中 || 是转弯);
    const 实速 = 展示跑 ? Math.max(24, 有效速度) : 有效速度;
    // 攻击时如果车子本身还在跑动，必须继续保持往前滚转，绝对不能原地定住像块木头
    const 正滚 = !是起步 && !是急刹 && !是打晕 && !是撞车 && !是复位 && !是冲线 && !是飞天 && !是死亡 && !是吟唱 && (!是普攻 || 实速 > 0.6);

    const 处于静止 =
      !重创.激活 &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是攻击 &&
      !是普攻 &&
      !是复位 &&
      !是飞天 &&
      !是死亡 &&
      (是起步 || 是吟唱 || (this.当前动作 === '待机' && 实速 <= 0.6 && !是倒车));
    const 展随速 = 处于静止 ? 4.8 : 11.0;
    this.静止展开权 += ((处于静止 ? 1 : 0) - this.静止展开权) * (1 - Math.exp(-展随速 * dt));

    // -----------------------------------------
    // 1. 滚转角速度解算：平时贴地真滚转，曲线/加速钩球斜滚，跑动中捣乱继续滚动不卡顿
    // -----------------------------------------
    let 目标滚速 = 0;
    if (正滚 && (实速 > 0.45 || 是倒车)) {
      const 挡倍 = 是大喷 ? 2.25 : 是连喷 ? 1.80 : 是小喷 ? 1.42 : 1.0;
      const 方向 = 是倒车 ? -1 : 1;
      目标滚速 = 方向 * (Math.max(5.5, 实速) / R) * 0.62 * 挡倍 * 滚劲;
    } else if (是连喷 || 是大喷 || 是小喷) {
      目标滚速 = (Math.max(24, 实速) / R) * 0.62 * (是大喷 ? 2.25 : 是连喷 ? 1.80 : 1.42) * 滚劲;
    } else if (是飞天) {
      目标滚速 = 2.6 * 滚劲;
    }

    const 滚跟随 = 是急刹 || 是死亡 ? 14.0 : 8.5;
    this.当前滚速 += (目标滚速 - this.当前滚速) * (1 - Math.exp(-滚跟随 * dt));

    if (Math.abs(this.当前滚速) > 0.08 && !是死亡) {
      this.滚转角 += dt * this.当前滚速;
    } else if (是起步 || 是吟唱 || ((this.当前动作 === '待机' || 是攻击 || 是普攻) && 实速 <= 0.45 && !是倒车)) {
      // 静止待机、吟唱或原地展示攻击时把三个保龄球洞拧回正前方看人
      const 归位差 = Math.atan2(Math.sin(this.滚转角), Math.cos(this.滚转角));
      this.滚转角 -= 归位差 * (1 - Math.exp(-9.0 * dt));
    } else if (是急刹) {
      // 急刹车时把脸猛拧到朝前大张嘴惊恐刹车
      const 归位差 = Math.atan2(Math.sin(this.滚转角), Math.cos(this.滚转角));
      this.滚转角 -= 归位差 * (1 - Math.exp(-12.0 * dt));
    }

    // 偏滚角度（拐弯/连喷弧线钩球侧旋）
    const 目标偏滚 =
      是转弯
        ? 侧偏 * 0.42
        : 加速中
        ? Math.sin(t * 2.4) * (是连喷 ? 0.36 : 0.22)
        : 0;
    this.偏滚角 += (目标偏滚 - this.偏滚角) * (1 - Math.exp(-7.5 * dt));

    const 是等候 =
      !是起步 &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是攻击 &&
      !是普攻 &&
      !是复位 &&
      !是冲线 &&
      !是飞天 &&
      !是死亡 &&
      !是吟唱 &&
      this.当前动作 === '待机' &&
      实速 <= 0.45 &&
      !是倒车;

    // -----------------------------------------
    // 2. Q弹挤压、贴地中心高度与各大动作身体编排
    // -----------------------------------------
    let 压扁Y = 1.0;
    let 摊宽XZ = 1.0;
    let 横偏X = Math.max(-0.34 * k, Math.min(0.34 * k, 惯性态.离心甩 * 0.045 * k));
    let 横偏Z = 0;
    let 跃高 = 0;
    let 总偏航Y = 0;
    let 倾X = 0;
    let 倾Z = 0;
    let 滚X = this.滚转角;
    let 滚Y = 0;
    let 滚Z = -this.偏滚角;

    // 逆时针带弧度甩头甩叶节拍（从车后与俯视看：screenX = -世界X，screenY = +世界Z/+世界Y）：
    // 向左捣乱(攻向=+1)：-0.12π(右侧蓄力) -> +0.5π(往前高甩) -> +1.0π(猛砸左侧+X) -> +1.35π(后左弧回正)
    // 向右捣乱(攻向=-1)：+0.88π(左侧蓄力) -> +1.5π(逆时针绕后蓄势抬起) -> +2.0π(猛砸右侧-X) -> +2.35π(前右弧回正)
    const 攻在跑 = 实速 > 0.6 || 是倒车;
    const 蓄力期 = 是攻击 ? 平滑阶跃(0.0, 0.22, 攻相) * (1 - 平滑阶跃(0.22, 0.36, 攻相)) : 0;
    const 猛甩进 = 是攻击 ? 平滑阶跃(0.20, 0.62, 攻相) : 0;
    const 甩峰 = 是攻击 ? Math.sin(猛甩进 * Math.PI) : 0;
    const 甩停住 = 是攻击 ? 猛甩进 * (1 - 平滑阶跃(0.76, 1.0, 攻相)) : 0;
    const 叶拉长 = 是攻击 ? Math.sin(平滑阶跃(0.24, 0.78, 攻相) * Math.PI) : 0;
    const 击冲 = 是攻击 ? 甩停住 : 0;
    const 弧包络 = 是攻击 ? Math.sin(Math.pow(攻相, 0.80) * Math.PI) : 0;
    const 弧角起 = 攻向 > 0 ? -Math.PI * 0.12 : Math.PI * 0.88;
    const 弧角 = 弧角起 + 平滑阶跃(0.0, 0.92, 攻相) * Math.PI * 1.46; // 视角内严格逆时针绕弧
    const 弧X = -Math.cos(弧角); // +X 为角色左侧（屏幕左），-X 为右侧（屏幕右）
    const 弧Z = Math.sin(弧角);  // +Z 为前方，-Z 为后方

    // 等候待机节拍（6.4s喜剧循环）：探头张望摇叶扇风 -> 颠步蓄蹲两连跳转一圈 -> 不倒翁画圈打哈欠舒展
    const 待时 = t % 6.4;
    const 待望权 = (1 - 平滑阶跃(2.05, 2.35, 待时)) + 平滑阶跃(6.05, 6.40, 待时);
    const 待望净 = Math.min(1, 待望权);
    const 跳蹲1 = 平滑阶跃(2.22, 2.45, 待时) * (1 - 平滑阶跃(2.45, 2.62, 待时));
    const 跳一进 = 平滑阶跃(2.54, 3.04, 待时);
    const 跳一峰 = 待时 > 2.54 && 待时 < 3.04 ? Math.sin(跳一进 * Math.PI) : 0;
    const 跳蹲2 = 平滑阶跃(3.00, 3.16, 待时) * (1 - 平滑阶跃(3.16, 3.30, 待时));
    const 跳二进 = 平滑阶跃(3.26, 3.92, 待时);
    const 跳二峰 = 待时 > 3.26 && 待时 < 3.92 ? Math.sin(跳二进 * Math.PI) : 0;
    const 落地砸 = 平滑阶跃(3.88, 4.02, 待时) * (1 - 平滑阶跃(4.02, 4.26, 待时));
    const 晃圈权 = 平滑阶跃(4.20, 4.50, 待时) * (1 - 平滑阶跃(5.22, 5.48, 待时));
    const 哈欠进 = 平滑阶跃(5.32, 6.18, 待时);
    const 哈欠峰 = 待时 > 5.32 && 待时 < 6.18 ? Math.sin(哈欠进 * Math.PI) : 0;
    const 叹落 = 平滑阶跃(6.08, 6.22, 待时) * (1 - 平滑阶跃(6.22, 6.38, 待时));

    if (是嘲讽) {
      // 嘲讽：蓄力深蹲猛震挑衅 -> 低头瞪眼狂抖椰球威慑
      const 挑振 = Math.sin(t * 26);
      const 压 = 0.5 + 0.5 * Math.sin(t * 3.8);
      横偏X += Math.sin(t * 5.2) * 0.12 * k + Math.cos(t * 34) * 0.028 * k;
      横偏Z = -0.09 * k * 压 + 挑振 * 0.02 * k;
      跃高 = Math.max(0, Math.sin(t * 7.6)) * 0.09 * k;
      压扁Y = 0.82 - 0.08 * 压 + Math.abs(挑振) * 0.03;
      摊宽XZ = 1.0 + (1 - 压扁Y) * 0.85;
      倾Z = Math.sin(t * 5.2) * 0.20 + Math.cos(t * 32) * 0.05;
      倾X = 0.24 * 压 + 挑振 * 0.04;
      总偏航Y = Math.sin(t * 5.2) * 0.34;
      滚X = this.滚转角 + 0.18 * 压;
      滚Y = Math.sin(t * 5.2) * 0.22;
    } else if (是笑话) {
      // 笑话：捧腹狂笑滚球打滚，前后仰合大笑颠跳
      const 笑震 = Math.sin(t * 16);
      const 摇 = Math.sin(t * 6.4);
      横偏X += 摇 * 0.24 * k;
      横偏Z = Math.cos(t * 6.4) * 0.08 * k;
      跃高 = Math.abs(Math.sin(t * 8.2)) * 0.22 * k;
      压扁Y = 0.90 + 笑震 * 0.09;
      摊宽XZ = 1.0 + (1 - 压扁Y) * 0.82;
      倾Z = 摇 * 0.42;
      倾X = -0.18 + Math.abs(笑震) * 0.16;
      总偏航Y = 摇 * 0.38;
      滚X = this.滚转角 - 0.22 + 笑震 * 0.16;
      滚Y = 摇 * 0.34;
    } else if (是跳舞) {
      // 跳舞：热带草裙舞节拍，垫步弹跳扭球摆叶转圈
      const 拍 = Math.sin(t * 7.8);
      const 弹 = Math.abs(拍);
      const 轮 = Math.sin(t * 3.9);
      横偏X += 轮 * 0.26 * k;
      横偏Z = Math.cos(t * 7.8) * 0.08 * k;
      跃高 = 弹 * 0.26 * k;
      压扁Y = 1.0 - 0.14 * (1 - 弹) + 0.08 * 弹;
      摊宽XZ = 1.0 + (1 - 压扁Y) * 0.80;
      倾Z = 拍 * 0.32;
      倾X = Math.cos(t * 7.8) * 0.14;
      总偏航Y = Math.sin(t * 3.9) * 0.56;
      滚X = this.滚转角 + Math.cos(t * 7.8) * 0.18;
      滚Y = 拍 * 0.28;
    } else if (是急刹) {
      // 急刹车死死抠地刹停，前趴压扁
      const 刹震 = Math.sin(this.动作计时 * 24) * Math.exp(-this.动作计时 * 3.0);
      压扁Y = 0.78 + Math.abs(刹震) * 0.06;
      摊宽XZ = 1.14 - Math.abs(刹震) * 0.04;
      倾X = 0.26 + 刹震 * 0.18;
      倾Z = -侧偏 * 0.28 + 刹震 * 0.12;
      跃高 = Math.max(0, 刹震 * 0.06 * k);
    } else if (是打晕) {
      // 歪着重心画圈晃荡的保龄球，边晃边晕
      const 圈 = t * 7.5;
      横偏X += Math.sin(圈) * 0.22 * k;
      倾Z = Math.sin(圈) * 0.34;
      倾X = Math.cos(圈) * 0.24;
      压扁Y = 0.92 + Math.sin(t * 14) * 0.06;
      摊宽XZ = 1.06 - Math.sin(t * 14) * 0.04;
      滚X = Math.sin(t * 4.5) * 0.28;
      滚Y = Math.sin(t * 3.8) * 0.38;
    } else if (是撞车) {
      // 高高弹飞、三轴乱翻、落地狠压回弹
      this.撞击跳相位 += dt * 11.5;
      const 跳弧 = Math.abs(Math.sin(t * 6.8));
      跃高 = 跳弧 * 1.15 * k;
      const 落地压 = 跳弧 < 0.18 ? (1 - 跳弧 / 0.18) * 0.28 : 0;
      压扁Y = 1.0 - 落地压 + (跳弧 > 0.45 ? 0.10 : 0);
      摊宽XZ = 1.0 + 落地压 * 0.8 - (跳弧 > 0.45 ? 0.06 : 0);
      滚X = t * 11.0;
      滚Y = t * 7.5;
      滚Z = Math.sin(t * 9.0) * 1.4;
    } else if (是冲线) {
      // 冲线全中狂欢：一蹦一米多高，在半空直立转圈甩眉眼欢呼
      const 跳周 = (t * 2.2) % 1;
      const 腾 = Math.sin(跳周 * Math.PI);
      跃高 = 腾 * 1.18 * k;
      const 落地扁 = 跳周 < 0.14 || 跳周 > 0.88 ? Math.sin(Math.min(1, Math.min(跳周, 1 - 跳周) / 0.14) * Math.PI) * 0.22 : 0;
      压扁Y = 1.0 - 落地扁 + 腾 * 0.10;
      摊宽XZ = 1.0 + 落地扁 * 0.78 - 腾 * 0.06;
      总偏航Y = t * 5.2;
      滚X = -0.18 + Math.sin(t * 10) * 0.12;
      倾Z = Math.sin(t * 6.5) * 0.20;
    } else if (是飞天) {
      const 浮高 = Math.max(0.72, 环境?.飞行高度 ?? 0.92);
      跃高 = (浮高 + Math.sin(t * 4.4) * 0.16) * k;
      压扁Y = 0.98 + Math.sin(t * 6.0) * 0.04;
      摊宽XZ = 1.02 - Math.sin(t * 6.0) * 0.03;
      倾X = -0.22 + Math.sin(t * 3.8) * 0.06;
      倾Z = -侧偏 * 0.35 + Math.sin(t * 3.1) * 0.12;
    } else if (是攻击) {
      // 逆时针带弧度甩头重击：沿立体弧线绕转晃动、跳起压扁拉长；跑动时继续贴地滚动不卡死
      const 弧跃 = Math.sin(平滑阶跃(0.16, 0.84, 攻相) * Math.PI);
      横偏X += 弧X * 0.82 * 弧包络 * R;
      横偏Z += 弧Z * 0.46 * 弧包络 * R;
      跃高 = (0.28 * 弧跃 + 0.16 * 甩峰) * k;
      压扁Y = 1.0 - 0.15 * 蓄力期 - 0.12 * 叶拉长 + 0.08 * 弧跃;
      摊宽XZ = 1.0 + 0.13 * 蓄力期 + 0.20 * 叶拉长;
      if (攻在跑) {
        // 跑动中保持前滚转角持续推进，叠加逆时针绕弧倾斜与偏航甩击
        滚X = this.滚转角 + 0.14 * 弧Z * 弧包络;
        总偏航Y = 弧X * 0.72 * 弧包络;
        倾X = 0.24 * 弧Z * 弧包络 + 0.08 * 甩峰;
        倾Z = -弧X * 0.48 * 弧包络 - 侧偏 * 0.22;
        滚Z = -this.偏滚角 - 弧X * 0.22 * 弧包络;
      } else {
        滚X = this.滚转角 + 0.20 * 蓄力期 - 0.24 * 甩停住 + 0.18 * 弧Z * 弧包络;
        总偏航Y = 弧X * 0.34 * 弧包络;
        滚Y = 弧X * 0.88 * 弧包络;
        倾X = 0.24 * 蓄力期 - 0.26 * 甩停住 + 0.20 * 弧Z * 弧包络;
        倾Z = -弧X * 0.48 * 弧包络;
        滚Z = -弧X * 0.20 * 弧包络;
      }
    } else if (是普攻) {
      // 普通攻击：后撤蓄势压扁 -> 向前猛蹿保龄球头槌撞击，三片椰叶前甩鞭打
      横偏Z += -0.34 * 普攻蓄 * R + 0.86 * 普攻突 * R;
      跃高 = 0.22 * 普攻突 * k;
      压扁Y = 1.0 - 0.18 * 普攻蓄 + 0.10 * 普攻突;
      摊宽XZ = 1.0 + 0.16 * 普攻蓄 - 0.08 * 普攻突;
      倾X = -0.22 * 普攻蓄 + 0.42 * 普攻突;
      滚X = this.滚转角 - 0.18 * 普攻蓄 + 0.36 * 普攻突;
    } else if (是死亡 && 亡态) {
      // 死亡：先受惊微跃晃动，再彻底泄气歪倒贴地并带一次软弹，球体渐扁、眼神渐暗闭合
      const 蓄 = 亡态.蓄 * Math.min(1, this.动作计时 / 0.10);
      const d = 亡态.倒;
      const b = 亡态.弹;
      跃高 = (0.10 * 蓄 + 0.08 * b) * k;
      倾Z = -0.14 * 蓄 + 0.92 * d - 0.14 * b;
      倾X = 0.08 * (1 - d) - 0.12 * 蓄 + 0.26 * d;
      滚X = this.滚转角 * (1 - d) + 0.42 * d;
      滚Z = 0.35 * d;
      压扁Y = 1.0 - 0.12 * d - 0.10 * b;
      摊宽XZ = 1.0 + 0.07 * d + 0.08 * b;
    } else if (是吟唱) {
      // 吟唱：神秘悬浮图腾椰球，缓慢起伏悬空，椰叶朝天高举律动蓄法
      跃高 = (0.34 + Math.sin(t * 2.8) * 0.08) * k;
      压扁Y = 1.03 + Math.sin(t * 3.6) * 0.04;
      摊宽XZ = 0.98 - Math.sin(t * 3.6) * 0.03;
      总偏航Y = Math.sin(t * 1.4) * 0.16;
      倾X = -0.18 + Math.sin(t * 2.4) * 0.06;
      倾Z = Math.sin(t * 2.0) * 0.08;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          横偏X = -1.75 * k * (1 - e);
          跃高 = Math.sin(p * Math.PI) * 1.85 * k;
        } else {
          跃高 = Math.sin(p * Math.PI) * 1.15 * k;
        }
        滚X = -p * Math.PI * 3.0;
        滚Z = Math.sin(p * Math.PI) * 0.85;
        压扁Y = 1.04;
        摊宽XZ = 0.96;
      } else {
        const 落段 = (复相 - 0.68) / 0.32;
        const 砸扁 = Math.sin(Math.min(1, 落段 * 1.6) * Math.PI) * Math.exp(-落段 * 2.2);
        压扁Y = 1.0 - 0.34 * 砸扁;
        摊宽XZ = 1.0 + 0.28 * 砸扁;
        滚X = 0;
        滚Z = 0;
      }
    } else if (加速中) {
      const 拉劲 = 是大喷 ? 0.12 : 是连喷 ? 0.09 : 0.06;
      压扁Y = 1.0 - 拉劲 * 0.45 + Math.abs(Math.sin(this.滚转角 * 2)) * 0.03;
      摊宽XZ = 1.0 + 拉劲 * 0.35;
      倾Z = -侧偏 * 0.38 - 惯性态.离心甩 * 0.14;
      倾X = 0.08 + (是大喷 ? 0.10 : 0.04);
      跃高 = Math.abs(Math.sin(this.滚转角)) * 0.03 * k;
    } else if (是转弯) {
      const 甩度 = Math.min(1, Math.abs(侧偏) + Math.abs(惯性态.离心甩) * 0.3);
      压扁Y = 1.0 - 0.08 * 甩度;
      摊宽XZ = 1.0 + 0.06 * 甩度;
      倾Z = Math.max(-0.56, Math.min(0.56, -侧偏 * 0.44 + 惯性态.离心甩 * 0.16));
      倾X = 0.04;
    } else if (是等候) {
      // 休闲等候待机：探头左右看场子摇叶扇风 -> 蹲地两连跳半空甩头转满一圈 -> 不倒翁画圈蹭地打大哈欠舒展
      const 探摆 = Math.sin(待时 * 2.5);
      const 呼吸 = Math.sin(t * 3.0);
      const 绕圈 = (待时 - 4.2) * 5.2;

      横偏X +=
        探摆 * 0.08 * k * 待望净 +
        Math.sin(绕圈) * 0.15 * k * 晃圈权;
      横偏Z = Math.cos(绕圈) * 0.08 * k * 晃圈权;

      跃高 = (跳一峰 * 0.34 + 跳二峰 * 0.56) * k;

      压扁Y =
        1.0 +
        呼吸 * 0.03 * 待望净 -
        0.20 * 跳蹲1 -
        0.19 * 跳蹲2 +
        0.11 * (跳一峰 + 跳二峰) -
        0.21 * 落地砸 +
        0.09 * 哈欠峰 -
        0.08 * 叹落;
      摊宽XZ = 1.0 + (1 - 压扁Y) * 0.78;

      总偏航Y =
        探摆 * 0.36 * 待望净 +
        (待时 > 3.26 && 待时 < 3.92 ? 跳二进 * Math.PI * 2 : 0) +
        Math.sin(绕圈) * 0.22 * 晃圈权;

      倾Z =
        探摆 * 0.22 * 待望净 +
        0.26 * 跳一峰 -
        0.20 * 跳二峰 +
        Math.sin(绕圈) * 0.28 * 晃圈权;
      倾X =
        (0.08 + Math.sin(待时 * 5.0) * 0.08) * 待望净 +
        0.16 * (跳蹲1 + 跳蹲2) -
        0.12 * 跳二峰 +
        Math.cos(绕圈) * 0.20 * 晃圈权 -
        0.18 * 哈欠峰;

      滚X =
        this.滚转角 +
        Math.sin(待时 * 5.0) * 0.16 * 待望净 -
        0.18 * 跳一峰 +
        0.14 * 跳蹲2 +
        Math.cos(绕圈) * 0.18 * 晃圈权 -
        0.16 * 哈欠峰;
      滚Y = 探摆 * 0.24 * 待望净 + 0.26 * 跳一峰;
    } else {
      // 直跑或倒车：大步流星球感微颠簸
      const 颠 = Math.abs(Math.sin(this.滚转角));
      压扁Y = 1.0 - 颠 * 0.035;
      摊宽XZ = 1.0 + 颠 * 0.028;
      倾Z = Math.max(-0.35, Math.min(0.35, 惯性态.离心甩 * 0.12));
      倾X = 是倒车 ? -0.10 : 0.03;
      跃高 = 颠 * 0.025 * k;
    }

    if (重创.激活) {
      压扁Y *= 1.0 - 重创.扁压 * 0.32;
      摊宽XZ *= 1.0 + 重创.扁压 * 0.24;
      横偏X += 重创.推向 * 0.36 * 重创.包络 * k;
      倾Z -= 重创.推向 * 0.34 * 重创.包络;
      跃高 += 重创.扁压 * 0.28 * k;
    }

    this.倾斜枢.rotation.set(倾X, 总偏航Y, 倾Z);
    this.滚动枢.rotation.set(滚X, 滚Y, 滚Z);
    this.倾斜枢.updateMatrix();
    this.滚动枢.updateMatrix();

    _临时四元数.copy(this.倾斜枢.quaternion).multiply(this.滚动枢.quaternion);
    _临时逆四元数.copy(_临时四元数).invert();
    _临时向量2.set(0, 1, 0).applyQuaternion(_临时四元数);
    const 顶朝上度 = _临时向量2.y;
    // 头顶叶蒂滚到球底时像真实椰果压着粗叶梗滚过去一样微微垫高一点，给三片大叶留出贴地舒展空间
    const 顶垫高 = 是否腾空 ? 0 : 平滑阶跃(0.38, -0.75, 顶朝上度) * 0.18 * R;

    const 地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 0, 环境);
    const 中心高 = 地高 + 跃高 + 顶垫高 + R * 1.048 * 压扁Y;

    this.总枢.position.set(横偏X, 中心高, 横偏Z);
    this.总枢.rotation.set(0, 0, 0);
    this.形变枢.scale.set(摊宽XZ, 压扁Y, 摊宽XZ);

    // -----------------------------------------
    // 3. 三个保龄球凹洞内灵活多变表情（眉丛挑皱、瞳仁缩扩、笑眼弧、星星眼、眩晕叉、咧嘴呲牙/吐舌/惊呼）
    // -----------------------------------------
    let 标瞳X = 0;
    let 标瞳Y = 0;
    let 标左瞳缩 = 1.0;
    let 标右瞳缩 = 1.0;
    let 标瞳仁缩 = 1.0;
    let 标左闭 = 0;
    let 标右闭 = 0;
    let 标左笑眯 = 0;
    let 标右笑眯 = 0;
    let 标左眉高 = 0;
    let 标右眉高 = 0;
    let 标左眉斜 = 0; // 正=外扬内压怒眉(左眉+Z, 右眉-Z单独处理)，这里统一语义: 正=怒眉斜率，负=八字委屈眉
    let 标右眉斜 = 0;
    let 标嘴Y = -0.055;
    let 标嘴宽 = 1.12;
    let 标嘴高 = 0.62;
    let 标舌偏X = 0;
    let 标舌伸Z = 0;
    let 标露齿度 = 0;
    let 标星眼权 = 0;
    let 标晕眼权 = 0;
    let 标发光强 = 0.18;

    if (是死亡 && 亡态) {
      const d = 亡态.倒;
      标晕眼权 = Math.min(1, d * 1.4);
      标左闭 = Math.max(0, d - 0.55) * 1.8;
      标右闭 = 标左闭;
      标左眉高 = -0.025 * d;
      标右眉高 = -0.025 * d;
      标左眉斜 = -0.36 * d;
      标右眉斜 = -0.36 * d;
      标嘴Y = -0.068 - 0.015 * d;
      标嘴宽 = 0.82;
      标嘴高 = 0.34;
      标舌偏X = 0.045 * d;
      标舌伸Z = 0.08 * d;
      标发光强 = 0.18 * (1 - d);
    } else if (是吟唱) {
      标瞳Y = 0.016;
      标左瞳缩 = 1.15;
      标右瞳缩 = 1.15;
      标瞳仁缩 = 1.24;
      标左笑眯 = 0.55 + Math.sin(t * 3.8) * 0.18;
      标右笑眯 = 标左笑眯;
      标星眼权 = 0.65;
      标左眉高 = 0.026 + Math.sin(t * 2.8) * 0.008;
      标右眉高 = 标左眉高;
      标左眉斜 = -0.14;
      标右眉斜 = -0.14;
      标嘴Y = -0.036;
      标嘴宽 = 0.72;
      标嘴高 = 0.92 + Math.sin(t * 4.6) * 0.18;
      标发光强 = 0.96 + Math.sin(t * 8.0) * 0.22;
    } else if (是普攻) {
      标瞳仁缩 = 0.78 - 普攻蓄 * 0.16;
      标左瞳缩 = 0.92 + 普攻突 * 0.26;
      标右瞳缩 = 标左瞳缩;
      标左闭 = 普攻蓄 * 0.42;
      标右闭 = 标左闭;
      标左眉斜 = 0.48 + 普攻突 * 0.22;
      标右眉斜 = 0.48 + 普攻突 * 0.22;
      标左眉高 = -0.024;
      标右眉高 = -0.024;
      标嘴宽 = 1.26;
      标嘴高 = 0.42 + 普攻突 * 0.46;
      标露齿度 = 0.75 + 普攻蓄 * 0.25;
      标发光强 = 0.28 + 普攻突 * 0.58;
    } else if (是打晕) {
      const 旋 = t * 14.0;
      标瞳X = Math.cos(旋) * 0.030;
      标瞳Y = Math.sin(旋) * 0.030;
      标晕眼权 = 1.0;
      标左眉高 = Math.sin(t * 9.0) * 0.018;
      标右眉高 = -Math.sin(t * 9.0) * 0.018;
      标左眉斜 = -0.34;
      标右眉斜 = -0.34;
      标嘴Y = -0.028 + Math.sin(t * 16) * 0.018;
      标嘴宽 = 0.76 + Math.sin(t * 14) * 0.18;
      标嘴高 = 1.06;
      标舌偏X = Math.sin(t * 8.0) * 0.048;
      标舌伸Z = 0.11;
    } else if (是急刹 || 是撞车 || (重创.激活 && 重创.包络 > 0.3)) {
      标瞳仁缩 = 0.46;
      标左瞳缩 = 1.18;
      标右瞳缩 = 1.18;
      标瞳X = 侧偏 * 0.022;
      标瞳Y = 0.014;
      标左笑眯 = 重创.激活 ? 0.85 : 0;
      标右笑眯 = 重创.激活 ? 0.85 : 0;
      标晕眼权 = 重创.激活 && 重创.包络 > 0.55 ? 0.9 : 0;
      标左眉高 = 0.042;
      标右眉高 = 0.042;
      标左眉斜 = -0.32;
      标右眉斜 = -0.32;
      标嘴Y = -0.045;
      标嘴宽 = 0.72;
      标嘴高 = 1.18;
      标露齿度 = 0.45;
      标发光强 = 0.36;
    } else if (是冲线) {
      标瞳Y = 0.010;
      标左瞳缩 = 1.22;
      标右瞳缩 = 1.22;
      标瞳仁缩 = 1.22;
      标星眼权 = 1.0;
      标左笑眯 = Math.sin(t * 6.5) > 0.15 ? 0.95 : 0.28;
      标右笑眯 = 标左笑眯;
      标左眉高 = 0.036;
      标右眉高 = 0.036;
      标左眉斜 = -0.15;
      标右眉斜 = -0.15;
      标嘴Y = -0.036;
      标嘴宽 = 1.32;
      标嘴高 = 0.96;
      标露齿度 = 0.95;
      标发光强 = 0.54;
    } else if (是攻击) {
      标瞳X = -攻向 * 0.026 * 蓄力期 + 攻向 * 0.034 * 击冲;
      标瞳仁缩 = 0.72 + 击冲 * 0.18;
      标左瞳缩 = 0.92 + 击冲 * 0.24;
      标右瞳缩 = 标左瞳缩;
      标左闭 = 蓄力期 * 0.42;
      标右闭 = 蓄力期 * 0.42;
      标左眉斜 = 0.52;
      标右眉斜 = 0.52;
      标左眉高 = -0.026;
      标右眉高 = -0.026;
      标嘴宽 = 1.28;
      标嘴高 = 0.44 + 击冲 * 0.48;
      标露齿度 = 0.90;
      标发光强 = 0.30 + 击冲 * 0.58;
    } else if (加速中) {
      标瞳X = 侧偏 * 0.028;
      标左瞳缩 = 1.14;
      标右瞳缩 = 1.14;
      标瞳仁缩 = 是大喷 ? 0.78 : 0.92;
      标星眼权 = 是大喷 ? 0.85 : 是连喷 ? 0.45 : 0;
      标左闭 = 是大喷 ? 0.28 : 0.14;
      标右闭 = 标左闭;
      标左眉斜 = 是大喷 ? 0.44 : 0.28;
      标右眉斜 = 标左眉斜;
      标左眉高 = -0.012;
      标右眉高 = -0.012;
      标嘴宽 = 1.22;
      标嘴高 = 0.86;
      标露齿度 = 是大喷 ? 0.85 : 0.55;
      标发光强 = 是大喷 ? 0.68 : 是连喷 ? 0.50 : 0.34;
    } else if (是嘲讽) {
      // 贱兮兮挑单眉、一只眼挤眉弄眼、吐舌头左右摇摆做鬼脸
      标瞳X = Math.sin(t * 5.2) * 0.028;
      标瞳Y = 0.012;
      标瞳仁缩 = 0.80;
      标左闭 = 0.18;
      标右闭 = 0.68;
      标右笑眯 = 0.82;
      标左眉高 = 0.040;
      标右眉高 = -0.018;
      标左眉斜 = -0.22;
      标右眉斜 = 0.38;
      标嘴Y = -0.056;
      标嘴宽 = 1.32;
      标嘴高 = 0.68 + Math.abs(Math.sin(t * 14)) * 0.26;
      标舌偏X = Math.sin(t * 12) * 0.055;
      标舌伸Z = 0.125;
      标露齿度 = 0.45;
      标发光强 = 0.46;
    } else if (是笑话) {
      // 弯成“^^”的爆笑眯眯眼 + 呲大白牙 + 抖舌狂笑
      标瞳X = Math.sin(t * 6.4) * 0.020;
      标瞳Y = 0.012;
      标左笑眯 = 0.96;
      标右笑眯 = 0.96;
      标星眼权 = 0.5;
      标左眉高 = 0.032 + Math.sin(t * 16) * 0.010;
      标右眉高 = 标左眉高;
      标左眉斜 = -0.18;
      标右眉斜 = -0.18;
      标嘴Y = -0.038;
      标嘴宽 = 1.36;
      标嘴高 = 0.96 + Math.abs(Math.sin(t * 16)) * 0.24;
      标舌伸Z = 0.06;
      标露齿度 = 1.0;
      标发光强 = 0.34;
    } else if (是跳舞) {
      const 眨单边 = Math.sin(t * 3.9);
      标瞳X = 眨单边 * 0.026;
      标瞳Y = Math.abs(Math.sin(t * 7.8)) * 0.014;
      标瞳仁缩 = 1.16;
      标星眼权 = 0.72;
      标左笑眯 = 眨单边 > 0.35 ? 0.86 : 0.20;
      标右笑眯 = 眨单边 < -0.35 ? 0.86 : 0.20;
      标左眉高 = 0.022 + Math.sin(t * 7.8) * 0.014;
      标右眉高 = 0.022 - Math.sin(t * 7.8) * 0.014;
      标嘴Y = -0.044;
      标嘴宽 = 1.24;
      标嘴高 = 0.76 + Math.abs(Math.sin(t * 7.8)) * 0.24;
      标露齿度 = 0.72;
      标发光强 = 0.40;
    } else if (是等候) {
      // 休闲待机百变小表情：四处机灵张望挑眉 -> 双连跳惊喜星星眼 -> 嘟嘴/大哈欠泪眼朦胧
      const 眨周 = (t * 0.58) % 1;
      let 自眨 = 0;
      if (眨周 > 0.91) {
        自眨 = Math.sin(((眨周 - 0.91) / 0.09) * Math.PI);
      }
      const 溜看 = Math.sin(待时 * 2.5);
      标瞳X = 溜看 * 0.032 * 待望净 + Math.sin(t * 4.5) * 0.016 * 晃圈权;
      标瞳Y = Math.cos(待时 * 3.8) * 0.014 * 待望净 + 0.018 * (跳一峰 + 跳二峰) - 0.016 * 哈欠峰;
      标左瞳缩 = 1.0 + 0.22 * 跳二峰 - 0.12 * 哈欠峰;
      标右瞳缩 = 标左瞳缩;
      标瞳仁缩 = 1.04 + 0.22 * 跳二峰 - 0.18 * 哈欠峰;
      标星眼权 = 0.95 * 跳二峰 + 0.45 * 跳一峰;
      标左闭 = Math.max(自眨, 0.78 * 哈欠峰, 0.25 * (跳蹲1 + 跳蹲2));
      标右闭 = 标左闭;
      标左笑眯 = 0.65 * 哈欠峰 + 0.45 * 跳一峰;
      标右笑眯 = 标左笑眯;
      标左眉高 = 0.018 * Math.max(0, 溜看) * 待望净 + 0.034 * 跳二峰 - 0.014 * 哈欠峰;
      标右眉高 = 0.018 * Math.max(0, -溜看) * 待望净 + 0.034 * 跳二峰 - 0.014 * 哈欠峰;
      标左眉斜 = -0.24 * 哈欠峰 + 0.14 * 溜看 * 待望净;
      标右眉斜 = -0.24 * 哈欠峰 - 0.14 * 溜看 * 待望净;
      标嘴Y = -0.055 + 0.018 * (跳二峰 - 哈欠峰);
      标嘴宽 = 1.06 + 0.16 * 跳二峰 - 0.28 * 哈欠峰;
      标嘴高 = 0.58 + Math.sin(t * 3.6) * 0.08 * 待望净 + 0.52 * 跳二峰 + 0.78 * 哈欠峰;
      标露齿度 = 0.72 * 跳二峰;
      标舌伸Z = 0.04 * 哈欠峰;
      标发光强 = 0.18 + 0.28 * 跳二峰;
    } else if (是转弯) {
      const 弯度 = Math.min(1, Math.abs(侧偏) + 0.35);
      标瞳X = Math.max(-0.034, Math.min(0.034, 侧偏 * 0.034));
      标瞳仁缩 = 0.92;
      标左眉高 = 侧偏 > 0 ? 0.020 * 弯度 : -0.008 * 弯度;
      标右眉高 = 侧偏 < 0 ? 0.020 * 弯度 : -0.008 * 弯度;
      标左眉斜 = 0.24 * 弯度;
      标右眉斜 = 0.24 * 弯度;
      标嘴宽 = 1.18;
      标嘴高 = 0.72;
      标露齿度 = 0.40;
    } else {
      // 平常跑/倒车眨眼、转眼珠与轻松微表情
      const 眨周 = (t * 0.55) % 1;
      if (眨周 > 0.93) {
        标左闭 = Math.sin(((眨周 - 0.93) / 0.07) * Math.PI);
        标右闭 = 标左闭;
      }
      标瞳X = Math.max(-0.032, Math.min(0.032, 侧偏 * 0.032 + Math.sin(t * 1.9) * 0.012));
      标瞳Y = 是倒车 ? 0.016 : Math.cos(t * 2.2) * 0.008;
      标左眉斜 = 是倒车 ? -0.26 : 0.10;
      标右眉斜 = 标左眉斜;
      标嘴宽 = 是倒车 ? 0.84 : 1.08;
      标嘴高 = 是倒车 ? 0.92 : 0.60 + Math.sin(t * 3.0) * 0.06;
      标露齿度 = 是倒车 ? 0 : 0.25;
    }

    const 表情跟 = 1 - Math.exp(-16 * dt);
    const 眨跟 = 1 - Math.exp(-26 * dt);
    const 态 = this.表情态;
    态.瞳X += (标瞳X - 态.瞳X) * 表情跟;
    态.瞳Y += (标瞳Y - 态.瞳Y) * 表情跟;
    态.左瞳缩 += (标左瞳缩 - 态.左瞳缩) * 表情跟;
    态.右瞳缩 += (标右瞳缩 - 态.右瞳缩) * 表情跟;
    态.瞳仁缩 += (标瞳仁缩 - 态.瞳仁缩) * 表情跟;
    态.左闭 += (标左闭 - 态.左闭) * 眨跟;
    态.右闭 += (标右闭 - 态.右闭) * 眨跟;
    态.左笑眯 += (标左笑眯 - 态.左笑眯) * 表情跟;
    态.右笑眯 += (标右笑眯 - 态.右笑眯) * 表情跟;
    态.左眉高 += (标左眉高 - 态.左眉高) * 表情跟;
    态.右眉高 += (标右眉高 - 态.右眉高) * 表情跟;
    态.左眉斜 += (标左眉斜 - 态.左眉斜) * 表情跟;
    态.右眉斜 += (标右眉斜 - 态.右眉斜) * 表情跟;
    态.嘴Y += (标嘴Y - 态.嘴Y) * 表情跟;
    态.嘴宽 += (标嘴宽 - 态.嘴宽) * 表情跟;
    态.嘴高 += (标嘴高 - 态.嘴高) * 表情跟;
    态.舌偏X += (标舌偏X - 态.舌偏X) * 表情跟;
    态.舌伸Z += (标舌伸Z - 态.舌伸Z) * 表情跟;
    态.露齿度 += (标露齿度 - 态.露齿度) * 表情跟;
    态.星眼权 += (标星眼权 - 态.星眼权) * 表情跟;
    态.晕眼权 += (标晕眼权 - 态.晕眼权) * 表情跟;
    态.发光强 += (标发光强 - 态.发光强) * 表情跟;

    const 晕亮 = 态.晕眼权 > 0.45;
    const 星亮 = !晕亮 && 态.星眼权 > 0.35;

    if (this.左瞳珠 && this.右瞳珠) {
      if (是打晕) {
        this.左瞳珠.position.set(态.瞳X * R, 态.瞳Y * R, 0);
        this.右瞳珠.position.set(-态.瞳X * R, -态.瞳Y * R, 0);
      } else {
        this.左瞳珠.position.set(态.瞳X * R, 态.瞳Y * R, 0);
        this.右瞳珠.position.set(态.瞳X * R, 态.瞳Y * R, 0);
      }
      this.左瞳珠.scale.set(态.左瞳缩, 态.左瞳缩 * 1.08, 0.52);
      this.右瞳珠.scale.set(态.右瞳缩, 态.右瞳缩 * 1.08, 0.52);
    }
    if (this.左瞳仁 && this.右瞳仁) {
      const 显示正常瞳 = !晕亮 && !星亮;
      this.左瞳仁.visible = 显示正常瞳;
      this.右瞳仁.visible = 显示正常瞳;
      this.左瞳仁.scale.set(态.瞳仁缩, 态.瞳仁缩 * 1.06, 0.40);
      this.右瞳仁.scale.set(态.瞳仁缩, 态.瞳仁缩 * 1.06, 0.40);
    }
    if (this.左星眼 && this.右星眼) {
      this.左星眼.visible = 星亮;
      this.右星眼.visible = 星亮;
      if (星亮) {
        const s = (0.72 + Math.sin(t * 14) * 0.14) * 态.星眼权;
        this.左星眼.scale.setScalar(s);
        this.右星眼.scale.setScalar(s);
        this.左星眼.rotation.z = t * 2.8;
        this.右星眼.rotation.z = -t * 2.8;
      }
    }
    if (this.左晕眼 && this.右晕眼) {
      this.左晕眼.visible = 晕亮;
      this.右晕眼.visible = 晕亮;
      if (晕亮) {
        this.左晕眼.scale.setScalar(0.82 + 0.18 * 态.晕眼权);
        this.右晕眼.scale.setScalar(0.82 + 0.18 * 态.晕眼权);
        const 晕旋 = 是死亡 ? 0 : t * 5.2;
        this.左晕眼.rotation.z = 晕旋;
        this.右晕眼.rotation.z = -晕旋;
      }
    }
    if (this.左上眼睑 && this.右上眼睑) {
      this.左上眼睑.visible = 态.左闭 > 0.06;
      this.右上眼睑.visible = 态.右闭 > 0.06;
      this.左上眼睑.scale.set(1, Math.max(0.01, 态.左闭), 1);
      this.左上眼睑.position.y = (0.11 - 0.11 * 态.左闭) * R;
      this.右上眼睑.scale.set(1, Math.max(0.01, 态.右闭), 1);
      this.右上眼睑.position.y = (0.11 - 0.11 * 态.右闭) * R;
    }
    if (this.左下笑睑 && this.右下笑睑) {
      this.左下笑睑.visible = 态.左笑眯 > 0.10;
      this.右下笑睑.visible = 态.右笑眯 > 0.10;
      this.左下笑睑.position.y = (-0.125 + 态.左笑眯 * 0.105) * R;
      this.右下笑睑.position.y = (-0.125 + 态.右笑眯 * 0.105) * R;
    }
    this.左眉丛枢.position.set(0, (0.172 + 态.左眉高) * R, 0.972 * R);
    this.右眉丛枢.position.set(0, (0.172 + 态.右眉高) * R, 0.972 * R);
    this.左眉丛枢.rotation.z = 态.左眉斜;
    this.右眉丛枢.rotation.z = -态.右眉斜;

    if (this.嘴内舌) {
      this.嘴内舌.position.set(态.舌偏X * R, 态.嘴Y * R, 态.舌伸Z * R);
      this.嘴内舌.scale.set(态.嘴宽, 态.嘴高, 0.58 + 态.舌伸Z * 1.4);
    }
    if (this.上牙弧 && this.下牙弧) {
      const 显牙 = 态.露齿度 > 0.16 && !是打晕 && !是死亡;
      this.上牙弧.visible = 显牙;
      this.下牙弧.visible = 显牙 && 态.嘴高 > 0.65;
      if (显牙) {
        this.上牙弧.scale.set(0.80 + 态.露齿度 * 0.30, 0.55 + 态.露齿度 * 0.55, 1);
        this.上牙弧.position.y = (0.105 - 态.露齿度 * 0.025) * R;
        this.下牙弧.scale.set(0.78 + 态.露齿度 * 0.25, 0.50 + 态.露齿度 * 0.45, 1);
      }
    }
    if (this.瞳材) {
      this.瞳材.emissiveIntensity = 态.发光强;
    }
    if (this.舌材) {
      this.舌材.emissiveIntensity = 态.发光强 * 0.65;
    }

    // 头顶呆毛随速度与冲击弹性后甩
    const 亡倒角 = 亡态 ? 亡态.倒 : 0;
    this.呆毛枢.rotation.set(
      是死亡
        ? 0.25 * 亡倒角
        : -Math.min(0.65, 实速 / 55) - (是急刹 ? -0.45 : 0) + (是起步 ? 0.25 : 0) + Math.sin(t * (是起步 ? 22 : 14)) * (是起步 ? 0.18 : 0.08),
      0,
      是死亡 ? 0.32 * 亡倒角 : -倾Z * 0.8 + Math.sin(t * 11) * (是等候 ? 0.16 : 0.10)
    );

    // -----------------------------------------
    // 3b. 头顶三片超大棕榈叶：静止自动挺直展开，跑滚极其柔软随甩，并用闭环 FK 严防穿壳穿地
    // -----------------------------------------
    const 跃速 = (跃高 - this.上一跳跃高) / dt;
    const 跃冲击 = Math.max(-22, Math.min(22, (跃速 - this.上一跃速) / dt));
    const 滚角加速 = Math.max(-32, Math.min(32, (this.当前滚速 - this.上一滚速) / dt));
    this.上一跳跃高 = 跃高;
    this.上一跃速 = 跃速;
    this.上一滚速 = this.当前滚速;

    _临时四元数.copy(this.倾斜枢.quaternion).multiply(this.滚动枢.quaternion);
    _临时逆四元数.copy(_临时四元数).invert();

    _临时向量.set(0, -1, 0).applyQuaternion(_临时逆四元数);
    const 地面压弯权 = 是否腾空 ? 0 : 平滑阶跃(0.45, -0.35, 顶朝上度);

    const 风强 = 是大喷 ? 1.45 : 是连喷 ? 1.15 : 是小喷 ? 0.88 : Math.min(1.0, 实速 / 34);
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时逆四元数);

    // 预构建球空间->模型空间转换矩阵，供后续精准防穿模求解复用
    _m总.makeTranslation(横偏X, 中心高, 横偏Z);
    _m形.makeScale(摊宽XZ, 压扁Y, 摊宽XZ);
    _m倾.makeRotationFromEuler(this.倾斜枢.rotation);
    _m滚.makeRotationFromEuler(this.滚动枢.rotation);
    _m球转模.multiplyMatrices(_m总, _m形).multiply(_m倾).multiply(_m滚);

    const 亡倒 = 亡态 ? 亡态.倒 : 0;
    const 展 = 是死亡 ? Math.max(0, 1 - 亡倒) : this.静止展开权;
    // 跑动时收拢包裹自己权（非静止且非攻击/非普通攻击/非死亡/非吟唱时把三片长叶往后收拢抱紧椰球）
    const 收拢权 = (1 - 展) * (是攻击 || 是普攻 || 是死亡 || 是吟唱 ? 0 : 1);
    const 根刚度 = 是死亡 ? 260 : 34 + 62 * 展 + 18 * 收拢权;
    const 根阻尼 = 是死亡 ? 32 : 2.7 + 4.8 * 展 + 1.6 * 收拢权;
    const 梢刚度 = 是死亡 ? 260 : 22 + 56 * 展 + 14 * 收拢权;
    const 梢阻尼 = 是死亡 ? 32 : 2.0 + 4.4 * 展 + 1.4 * 收拢权;

    // 沿叶各站对应的羽片外展半宽与垂幅比例（精确匹配实测网格包络，前 14% 光杆基部极窄）
    const 侧翼比 = [0.10, 0.58, 0.93, 1.07, 1.07, 0.90, 0.45];
    const 垂翼比 = [0.05, 0.08, 0.12, 0.18, 0.23, 0.23, 0.23];
    const 节长比 = [0.16, 0.18, 0.18, 0.18, 0.16, 0.14];
    const 底高限 = 地高 + 0.095 * R;
    const 壳安径 = 1.038 * R;

    // 攻击时把模型空间的逆时针大弧鞭打方向转换到球体局部空间（这样无论球正滚到哪一圈，三片大叶都稳稳沿逆时针甩出）
    let 攻叶球X = 0;
    let 攻叶球Y = 0;
    let 攻叶球Z = 0;
    if (是攻击 && 弧包络 > 0.01) {
      _v1.set(弧X, 0.26 * 甩峰 + 0.14 * 弧Z * 弧包络, 弧Z).normalize().applyQuaternion(_临时逆四元数);
      攻叶球X = _v1.x;
      攻叶球Y = _v1.y;
      攻叶球Z = _v1.z;
    } else if (是普攻 && (普攻蓄 > 0.01 || 普攻突 > 0.01)) {
      _v1.set(0, 0.26 * 普攻蓄 - 0.12 * 普攻突, 1).normalize().applyQuaternion(_临时逆四元数);
      攻叶球X = _v1.x;
      攻叶球Y = _v1.y;
      攻叶球Z = _v1.z;
    }
    const 叶长拉长 = 是攻击 ? 1.0 + 0.34 * 叶拉长 : 是普攻 ? 1.0 + 0.30 * 普攻突 : 1.0;

    // 三片叶跑动收拢偏航：左右两片向后收拢并与后叶合抱（+1.58 rad / -1.58 rad），绝不往左右两边摊开
    const 收拢偏航表 = [1.58, -1.58, 0.0];

    for (let i = 0; i < this.棕榈叶组.length; i++) {
      const 叶 = this.棕榈叶组[i];
      const 叶长 = 叶.长度 * 叶长拉长;
      const 叶半宽 = 叶.半宽;
      叶.叶枢.scale.set(1, 1, 1);

      const cA = Math.cos(叶.方位角);
      const sA = Math.sin(叶.方位角);

      const 重力沿叶 = _临时向量.x * sA + _临时向量.z * cA;
      const 重力侧 = _临时向量.x * cA - _临时向量.z * sA;
      const 重力压叶 = -_临时向量.y;

      const 风沿叶 = _临时向量2.x * sA + _临时向量2.z * cA;
      const 风侧 = _临时向量2.x * cA - _临时向量2.z * sA;
      const 风下压 = -_临时向量2.y;

      const 惯性下甩 = Math.max(
        -0.75,
        Math.min(0.85, -跃冲击 * 0.045 + (是急刹 ? 0.55 : 0) + (重创.激活 ? 0.65 * 重创.扁压 : 0))
      );
      const 滚摆弯 = Math.max(
        -0.75,
        Math.min(0.75, (-滚角加速 * 0.024) * cA + (惯性态.转向变化率 * 0.055) * sA)
      );

      // 静止挺直展开（0.34），跑动时紧顺球壳弧度往后收卷包裹椰球（2.20），攻击时伸直鞭打（-0.55）
      // 起步热身与等候待机时给棕榈叶加上鲜活节奏（扇风摇摆、跳起展开、打哈欠上扬、蓄力后压震颤）
      let 静待叶弯 = 0;
      let 静待叶侧 = 0;
      let 静待根抬 = 0;
      let 静待根偏 = 0;
      if (是嘲讽) {
        const 蓄抖 = Math.sin(t * 26 + 叶.相位偏);
        静待叶弯 = 0.24 * Math.max(0, -cA) - 0.18 * Math.max(0, cA) + 蓄抖 * 0.10;
        静待叶侧 = -sA * 0.65 + Math.cos(t * 22 + 叶.相位偏) * 0.10;
        静待根抬 = 0.12 + 蓄抖 * 0.08;
        静待根偏 = -sA * 0.24;
      } else if (是笑话) {
        静待叶弯 = Math.sin(t * 8.4 + 叶.相位偏) * 0.36;
        静待叶侧 = Math.cos(t * 7.8 + 叶.相位偏) * 0.42;
        静待根抬 = Math.sin(t * 8.4 + 叶.相位偏) * 0.14;
        静待根偏 = Math.sin(t * 6.4 + 叶.相位偏) * 0.18;
      } else if (是跳舞) {
        const 律动 = Math.sin(t * 7.8 + 叶.相位偏);
        静待叶弯 = 律动 * 0.30 - 0.14;
        静待叶侧 = Math.cos(t * 7.8 + 叶.相位偏) * 0.48;
        静待根抬 = -0.14 + 律动 * 0.16;
        静待根偏 = Math.sin(t * 3.9 + 叶.相位偏) * 0.26;
      } else if (是吟唱) {
        静待叶弯 = -0.68 + Math.sin(t * 3.8 + 叶.相位偏) * 0.14;
        静待叶侧 = Math.cos(t * 2.8 + 叶.相位偏) * 0.18;
        静待根抬 = -0.42 + Math.sin(t * 3.8 + 叶.相位偏) * 0.10;
        静待根偏 = Math.sin(t * 1.9 + 叶.相位偏) * 0.12;
      } else if (是死亡) {
        const 退 = 1 - 亡倒;
        静待叶弯 = Math.sin(叶.相位偏) * 0.22 * 退;
        静待叶侧 = Math.cos(叶.相位偏) * 0.28 * 退;
        静待根抬 = Math.sin(叶.相位偏) * 0.08 * 退;
        静待根偏 = Math.cos(叶.相位偏) * 0.14 * 退;
      } else if (是等候) {
        const 扇风 = Math.sin(t * 2.8 + 叶.相位偏);
        const 错摆 = Math.cos(t * 2.1 + 叶.相位偏);
        静待叶弯 =
          扇风 * 0.22 * 待望净 +
          0.24 * (跳蹲1 + 跳蹲2) -
          0.32 * (跳一峰 + 跳二峰) +
          0.26 * 落地砸 +
          Math.sin(t * 5.2 + 叶.相位偏) * 0.16 * 晃圈权 -
          0.36 * 哈欠峰;
        静待叶侧 = 错摆 * 0.28 * 待望净 + Math.cos(t * 5.0 + 叶.相位偏) * 0.22 * 晃圈权;
        静待根抬 = -0.18 * 哈欠峰 - 0.14 * 跳二峰 + 0.12 * 落地砸 + 扇风 * 0.08 * 待望净;
        静待根偏 = 错摆 * 0.14 * 待望净;
      }

      const 基础软弯 = (是死亡 ? (0.34 + 1.14 * 亡倒) : 0.34 * 展 + 2.20 * 收拢权 + (是攻击 ? 0.62 : 0)) + 静待叶弯;
      const 压地净弯 = 地面压弯权 * 0.14;
      const 甩叶拉直 = 是攻击 ? -0.58 * 叶拉长 : 是普攻 ? 0.42 * 普攻蓄 - 0.56 * 普攻突 : 0;
      const 目标弯 =
        基础软弯 +
        (是死亡
          ? 0
          : (重力压叶 * 0.34 + 重力沿叶 * 0.14) * (1 - 展 * 0.55) * (1 - 收拢权 * 0.82) +
            (风下压 * 风强 * 0.30 + Math.max(-0.30, 风沿叶 * 风强 * 0.28)) * (1 - 展 * 0.7) * (1 - 收拢权 * 0.85) +
            惯性下甩 * (1 - 收拢权 * 0.65) +
            压地净弯 +
            甩叶拉直);

      const 目标侧 = 是死亡
        ? 静待叶侧
        : (重力侧 * 0.34 * (1 - 展 * 0.65) +
            风侧 * 风强 * 0.54 +
            滚摆弯 +
            (-侧偏 * 0.42 + 惯性态.离心甩 * 0.22) * cA) *
            (1 - 收拢权 * 0.88) +
          (是打晕 ? Math.sin(t * 9.5 + 叶.相位偏) * 0.65 : 0) +
          静待叶侧;

      const 根中弹簧 = 叶.下垂弹簧.更新(目标弯, dt, 根刚度, 根阻尼, 2.4);
      const 梢甩弹簧 = 叶.梢摆弹簧.更新(根中弹簧 * (1.14 - 0.18 * 展) + 惯性下甩 * 0.55, dt, 梢刚度, 梢阻尼, 2.6);
      const 侧刚度 = 是死亡 ? 260 : 30 + 30 * 展;
      const 侧阻尼 = 是死亡 ? 32 : 2.5 + 2.6 * 展;
      const 软侧 = 叶.侧甩弹簧.更新(目标侧, dt, 侧刚度, 侧阻尼, 2.2) * (1 - 地面压弯权 * 0.78);

      const 软根弯 = 根中弹簧 * (1 - 地面压弯权 * 0.72 * (1 - 收拢权 * 0.6));
      const 软梢弯 = 梢甩弹簧 * (1 - 地面压弯权 * 0.72 * (1 - 收拢权 * 0.6));

      const 抖频 = 是起步 ? 16.0 : 4.6 + 风强 * 14.0;
      const 抖幅 = 是死亡
        ? 0.038 * (1 - 亡倒)
        : ((0.055 + 风强 * 0.13 + (是急刹 || 是打晕 || 是撞车 ? 0.11 : 0)) *
            (1 - 地面压弯权 * 0.80) *
            (1 - 展 * 0.76) *
            (1 - 收拢权 * 0.68)) +
          (是起步 ? 0.055 : 是等候 ? 0.038 : 0);

      const 骨组 = 叶.骨骼组;
      for (let s = 1; s < 骨组.length; s++) {
        骨组[s].position.z = 叶.长度 * 节长比[s - 1] * 叶长拉长;
      }
      骨组[5].scale.set(1, 1, 叶长拉长);

      const 节权 = [0.21, 0.27, 0.33, 0.39, 0.45, 0.50];
      const 静止抬仰 = -0.34 * 展;
      const 收拢根压 = 0.28 * 收拢权;

      // 攻击时将已转换到球体空间的逆时针鞭打方向转进当前叶片局部分位
      let 攻根偏航 = 0;
      let 攻叶抬平 = 0;
      if (是攻击 && 弧包络 > 0.01) {
        const wFwd = 攻叶球X * sA + 攻叶球Z * cA;
        const wSide = 攻叶球X * cA - 攻叶球Z * sA;
        攻根偏航 = Math.atan2(wSide, wFwd) * Math.min(1, 弧包络 * 1.35);
        攻叶抬平 = (-0.28 * 甩峰 - 0.14 * 甩停住 - 0.24 * 攻叶球Y) * 弧包络;
      } else if (是普攻 && (普攻蓄 > 0.01 || 普攻突 > 0.01)) {
        const wFwd = 攻叶球X * sA + 攻叶球Z * cA;
        const wSide = 攻叶球X * cA - 攻叶球Z * sA;
        攻根偏航 = Math.atan2(wSide, wFwd) * Math.min(1, 普攻突 * 1.4);
        攻叶抬平 = 0.18 * 普攻蓄 - 0.36 * 普攻突;
      }

      const 骨节弯上限 = 0.30 + 0.12 * 收拢权; // 跑动包裹曲率：5节共可抱弯2.1弧度≈120°贴包椰壳，半径始终大于球半径
      const 骨节避让上限 = 0.40;
      const 根骨偏航基础 = 收拢偏航表[i] * 收拢权 + 静待根偏;
      // 跑动时左右两片叶的羽翼向内侧折扣抱住椰子两肋，收窄横向轮廓
      const 收拢包肋滚 = (i === 0 ? 0.54 : i === 1 ? -0.54 : 0) * 收拢权;

      const 叶抖时 = 是死亡 ? 0 : t;
      for (let s = 0; s < 骨组.length; s++) {
        const 梢比 = s / (骨组.length - 1);
        const 弯值 = 软根弯 * (1 - 梢比) + 软梢弯 * 梢比;
        const 滞波 = Math.sin(叶抖时 * 抖频 - s * 0.68 + 叶.相位偏) * 抖幅 * (0.45 + 梢比 * 1.85);
        const 侧波 = Math.cos(叶抖时 * (抖频 * 0.85) - s * 0.55 + 叶.相位偏) * 抖幅 * 0.65 * 梢比;
        const 甩发鞭波 = 是攻击 && 攻相 > 0.16 ? 甩峰 * 0.40 * Math.sin((攻相 - 0.18) * 9.5 - s * 0.68) : 0;
        const 根抬压 = s === 0 ? 叶.基础仰角 * (1 - 地面压弯权 * 0.88 - 收拢权 * 0.90) + 静止抬仰 + 收拢根压 + 攻叶抬平 + 静待根抬 : 0;

        _rx[s] = Math.max(-1.12, Math.min(s === 0 ? 0.08 : 骨节弯上限, 根抬压 + 弯值 * 节权[s] + 滞波 + 甩发鞭波 * 0.45));
        _ry[s] =
          s === 0
            ? Math.max(-2.75, Math.min(2.75, 根骨偏航基础 + 软侧 * 0.35 + 攻根偏航))
            : Math.max(-0.34, Math.min(0.34, 软侧 * (0.08 + 0.08 * 梢比) + 侧波 * 0.6 + 甩发鞭波 * 攻向 * 0.48));
        _rz[s] = s === 0 ? Math.max(-0.68, Math.min(0.68, -软侧 * 0.18 + 收拢包肋滚)) : 0;
      }

      // 物理曲率上限：骨0 不扎入壳，骨1..5 允许在跑动时紧卷包裹椰球
      _rx[0] = Math.max(-1.22, Math.min(0.08, _rx[0]));
      for (let s = 1; s < 6; s++) {
        _rx[s] = Math.max(-1.12, Math.min(骨节弯上限, _rx[s]));
      }

      const 刷新链矩阵 = () => {
        for (let s = 0; s < 6; s++) {
          _欧拉暂.set(_rx[s], _ry[s], _rz[s], 'YXZ');
          _m叶局部.makeRotationFromEuler(_欧拉暂);
          if (s === 0) {
            _m叶局部.setPosition(0, 0, 0);
            _骨球阵[0].makeRotationY(叶.方位角);
            _骨球阵[0].setPosition(0, 1.04 * R, -0.02 * R);
            _骨球阵[0].multiply(_m叶局部);
          } else {
            _m叶局部.setPosition(0, 0, 节长比[s - 1] * 叶长);
            _骨球阵[s].multiplyMatrices(_骨球阵[s - 1], _m叶局部);
          }
          _骨模阵[s].multiplyMatrices(_m球转模, _骨球阵[s]);

          _骨球位[s].setFromMatrixPosition(_骨球阵[s]);
          _骨模位[s].setFromMatrixPosition(_骨模阵[s]);
          _骨球X[s].setFromMatrixColumn(_骨球阵[s], 0).normalize();
          _骨球Z[s].setFromMatrixColumn(_骨球阵[s], 2).normalize();
          _骨模X[s].setFromMatrixColumn(_骨模阵[s], 0).normalize();
          if (s === 0) {
            _骨模Y[0].setFromMatrixColumn(_m球转模, 1).normalize();
          } else {
            _骨模Y[s].setFromMatrixColumn(_骨模阵[s], 1).normalize();
          }
          _骨模Z[s].setFromMatrixColumn(_骨模阵[s], 2).normalize();
        }
      };

      const 执行抬地避让 = (高限: number, 允许弯骨: boolean) => {
        for (let s = 1; s <= 6; s++) {
          刷新链矩阵();
          const 帧idx = Math.min(s, 5);
          const 含尖偏 = s === 6 ? 0.22 * 叶长 : 0;
          const 侧距 = 侧翼比[s] * 叶半宽;
          const 垂距 = 垂翼比[s] * 叶半宽;

          let 最大地缺 = 0;
          let 地点x = 0;
          let 地点y = 0;
          let 地点z = 含尖偏;
          let 地止骨 = Math.min(s - 1, 5);

          for (let w = 0; w < 5; w++) {
            const lx =
              w === 0 ? 0 : w === 1 ? -侧距 : w === 2 ? 侧距 : w === 3 ? -侧距 * 0.58 : 侧距 * 0.58;
            const ly =
              w === 0 ? (s === 6 ? -垂距 : 0) : w <= 2 ? -垂距 : 0.04 * R;
            const lz = 含尖偏;

            _v1.set(lx, ly, lz).applyMatrix4(_骨模阵[帧idx]);
            const 地缺 = 高限 - _v1.y;
            if (地缺 > 最大地缺) {
              最大地缺 = 地缺;
              地点x = lx;
              地点y = ly;
              地点z = lz;
              地止骨 = w === 0 ? Math.min(s - 1, 5) : 帧idx;
            }
          }

          if (最大地缺 > 0.002 * R) {
            _v1.set(地点x, 地点y, 地点z).applyMatrix4(_骨模阵[帧idx]);
            let 和平方 = 0.008 * R * R;
            if (允许弯骨) {
              for (let p = 0; p <= 地止骨; p++) {
                _v2.subVectors(_v1, _骨模位[p]);
                const 骨权 = p === 0 ? 0.72 : 1.18;
                const Jx = (_骨模X[p].z * _v2.x - _骨模X[p].x * _v2.z) * 骨权;
                和平方 += Jx * Jx;
              }
            }
            _v2.subVectors(_v1, _骨模位[0]);
            const Jy0 = _骨模Y[0].z * _v2.x - _骨模Y[0].x * _v2.z;
            const Jz0 = 允许弯骨 ? _骨模Z[0].z * _v2.x - _骨模Z[0].x * _v2.z : 0;
            和平方 += 0.85 * Jy0 * Jy0 + (允许弯骨 ? 1.1 * Jz0 * Jz0 : 0);

            const 系数 = Math.min(允许弯骨 ? 5.5 : 8.5, (最大地缺 / 和平方) * 1.0);
            if (允许弯骨) {
              for (let p = 0; p <= 地止骨; p++) {
                _v2.subVectors(_v1, _骨模位[p]);
                const 骨权 = p === 0 ? 0.72 : 1.18;
                const Jx = (_骨模X[p].z * _v2.x - _骨模X[p].x * _v2.z) * 骨权;
                const maxRx = p === 0 ? 0.10 : 骨节避让上限;
                const minRx = p === 0 ? -1.24 : -1.14;
                _rx[p] = Math.max(minRx, Math.min(maxRx, _rx[p] + Math.max(-0.58, Math.min(0.58, 系数 * Jx))));
              }
            }
            // 根骨水平侧摆 + 滚平叶面：把压向地面的那一侧叶翼自动拧平翘起（跑动与攻击都必须避让地面）
            let 侧步 = 系数 * Jy0 * (允许弯骨 ? 0.9 : 1.05);
            if (Math.abs(Jy0) < 0.22 * R) {
              const 拨向 = Math.abs(_ry[0]) > 0.05 ? Math.sign(_ry[0]) : 侧拨偏好;
              侧步 += 拨向 * Math.min(0.65, (最大地缺 / R) * 1.6);
            }
            const 最大侧步 = 允许弯骨 ? 0.58 : 0.92;
            _ry[0] = Math.max(-3.14, Math.min(3.14, _ry[0] + Math.max(-最大侧步, Math.min(最大侧步, 侧步))));
            if (允许弯骨) {
              _rz[0] = Math.max(-1.65, Math.min(1.65, _rz[0] + Math.max(-0.58, Math.min(0.58, 系数 * Jz0 * 1.05))));
            }
          }
        }
      };

      const 执行外推椰壳 = () => {
        for (let s = 1; s <= 6; s++) {
          刷新链矩阵();
          const 帧idx = Math.min(s, 5);
          const 含尖偏 = s === 6 ? 0.22 * 叶长 : 0;
          const 侧距 = 侧翼比[s] * 叶半宽;
          const 垂距 = 垂翼比[s] * 叶半宽;

          let 最深壳缺 = 0;
          let 壳点x = 0;
          let 壳点y = 0;
          let 壳点z = 含尖偏;
          let 壳止骨 = Math.min(s - 1, 5);

          for (let w = 0; w < 5; w++) {
            const lx =
              w === 0 ? 0 : w === 1 ? -侧距 : w === 2 ? 侧距 : w === 3 ? -侧距 * 0.58 : 侧距 * 0.58;
            const ly =
              w === 0 ? (s === 6 ? -垂距 : 0) : w <= 2 ? -垂距 : 0.04 * R;
            const lz = 含尖偏;

            _v1.set(lx, ly, lz).applyMatrix4(_骨球阵[帧idx]);
            const 球缺 = 壳安径 - _v1.length();
            if (球缺 > 最深壳缺) {
              最深壳缺 = 球缺;
              壳点x = lx;
              壳点y = ly;
              壳点z = lz;
              壳止骨 = w === 0 ? Math.min(s - 1, 5) : 帧idx;
            }
          }

          // 额外加测 骨1 与 骨2 之间羽片宽翼中点，防紧包弧度下中段叶翼切进椰壳
          if (s === 2) {
            const 中侧 = 0.80 * 叶半宽;
            const 中z = -0.5 * 节长比[1] * 叶长;
            for (const lx of [-中侧, 中侧]) {
              _v1.set(lx, -0.10 * 叶半宽, 中z).applyMatrix4(_骨球阵[2]);
              const 球缺 = 壳安径 - _v1.length();
              if (球缺 > 最深壳缺) {
                最深壳缺 = 球缺;
                壳点x = lx;
                壳点y = -0.10 * 叶半宽;
                壳点z = 中z;
                壳止骨 = 2;
              }
            }
          }

          if (最深壳缺 > 0.001 * R) {
            _v1.set(壳点x, 壳点y, 壳点z).applyMatrix4(_骨球阵[帧idx]);
            const 球距 = _v1.length();
            if (球距 > 1e-4 && 球距 < 壳安径) {
              const 缺深 = 壳安径 - 球距;
              _dir.copy(_v1).multiplyScalar(1 / 球距);
              const 起骨 = Math.max(0, s - 3);
              let 和平方 = 0.008 * R * R;
              for (let p = 起骨; p <= 壳止骨; p++) {
                _v2.subVectors(_v1, _骨球位[p]);
                _v3.crossVectors(_骨球X[p], _v2);
                const Jx = _v3.dot(_dir);
                和平方 += Jx * Jx;
              }
              _v2.subVectors(_v1, _骨球位[0]);
              _v3.crossVectors(_骨球Z[0], _v2);
              const Jz0 = _v3.dot(_dir);
              和平方 += 0.85 * Jz0 * Jz0;

              const 系数 = Math.min(4.2, (缺深 / 和平方) * 1.0);
              for (let p = 起骨; p <= 壳止骨; p++) {
                _v2.subVectors(_v1, _骨球位[p]);
                _v3.crossVectors(_骨球X[p], _v2);
                const Jx = _v3.dot(_dir);
                const maxRx = p === 0 ? 0.10 : 骨节避让上限;
                const minRx = p === 0 ? -1.24 : -1.14;
                _rx[p] = Math.max(minRx, Math.min(maxRx, _rx[p] + Math.max(-0.56, Math.min(0.56, 系数 * Jx))));
              }
              _rz[0] = Math.max(-1.65, Math.min(1.65, _rz[0] + Math.max(-0.48, Math.min(0.48, 系数 * Jz0 * 0.9))));
            }
          }
        }
      };

      // 8 轮交替求解：先抬离路面与滚平叶翼，再顺壳面外推离椰壳，最后再补一轮抬地收梢+外推椰壳+球冠侧旋避地，确保双零穿模
      const 启用地面阻挡 = !环境?.是否腾空 || 是飞天;
      const 侧拨偏好 = i === 0 ? 1 : i === 1 ? -1 : 侧偏 >= 0 ? 1 : -1;
      for (let iter = 0; iter < 8; iter++) {
        if (启用地面阻挡) {
          执行抬地避让(底高限, true);
        }
        执行外推椰壳();
      }
      if (启用地面阻挡) {
        执行抬地避让(底高限 + 0.04 * R, true);
        执行外推椰壳();
        for (let k轮 = 0; k轮 < 4; k轮++) {
          执行抬地避让(底高限 + 0.04 * R, false);
        }
      }

      for (let s = 0; s < 骨组.length; s++) {
        骨组[s].rotation.set(_rx[s], _ry[s], _rz[s]);
      }
    }

    // -----------------------------------------
    // 3c. 椰叶动态模糊：滚动、捣乱与非静止高速摆动时平滑融并细碎叶毛，并驱动多帧滞后柔羽残影
    // -----------------------------------------
    const 滚模糊 = Math.min(1, Math.max(0, (Math.abs(this.当前滚速) - 0.8) / 8.5));
    const 攻模糊 = 是攻击 ? Math.sin(平滑阶跃(0.02, 0.96, 攻相) * Math.PI) : 是普攻 ? 普攻突 : 0;
    const 非静模糊 =
      !处于静止 && (实速 > 1.0 || 是急刹 || 是打晕 || 是撞车 || 是冲线 || 是复位 || 是飞天)
        ? Math.min(1, (1 - 展) * 0.72 + Math.min(0.42, 实速 / 45))
        : 0;
    const 目标模糊 = 是死亡 ? 0 : Math.max(滚模糊, 攻模糊, 非静模糊);
    const 模糊跟随 = 目标模糊 > this.叶模糊度 ? 10.5 : 6.5;
    this.叶模糊度 += (目标模糊 - this.叶模糊度) * (1 - Math.exp(-模糊跟随 * dt));
    this.叶模糊统一值.value = this.叶模糊度;
    if (this.棕榈叶主材) {
      this.棕榈叶主材.roughness = 0.64 + 0.28 * this.叶模糊度;
    }

    // 写入 8 帧环形历史快照（零内存分配）
    const 池长 = this.叶历史帧池.length;
    if (池长 > 0) {
      const 重置历史 = !this.已记录叶历史 || t < this.上次叶记录时间 || t - this.上次叶记录时间 > 0.14;
      if (重置历史) {
        for (let h = 0; h < 池长; h++) {
          const 槽 = this.叶历史帧池[h];
          槽.时间 = t;
          槽.球转阵.copy(_m球转模);
          槽.叶长拉长 = 叶长拉长;
          for (let li = 0; li < this.棕榈叶组.length; li++) {
            const bg = this.棕榈叶组[li].骨骼组;
            for (let b = 0; b < 6; b++) {
              const off = li * 18 + b * 3;
              槽.骨角[off] = bg[b].rotation.x;
              槽.骨角[off + 1] = bg[b].rotation.y;
              槽.骨角[off + 2] = bg[b].rotation.z;
            }
          }
        }
        this.叶历史写游标 = 0;
        this.已记录叶历史 = true;
      } else {
        this.叶历史写游标 = (this.叶历史写游标 + 1) % 池长;
        const 槽 = this.叶历史帧池[this.叶历史写游标];
        槽.时间 = t;
        槽.球转阵.copy(_m球转模);
        槽.叶长拉长 = 叶长拉长;
        for (let li = 0; li < this.棕榈叶组.length; li++) {
          const bg = this.棕榈叶组[li].骨骼组;
          for (let b = 0; b < 6; b++) {
            const off = li * 18 + b * 3;
            槽.骨角[off] = bg[b].rotation.x;
            槽.骨角[off + 1] = bg[b].rotation.y;
            槽.骨角[off + 2] = bg[b].rotation.z;
          }
        }
      }
      this.上次叶记录时间 = t;

      const 开残影 = this.叶模糊度 > 0.035;
      this.叶模糊残影组.visible = 开残影;
      if (开残影) {
        const 滞时表 = [0.010, 0.022, 0.036];
        const 透权表 = [0.42, 0.26, 0.14];
        const 纵拖 = Math.min(34, 实速) * 0.022;
        for (let e = 0; e < 3; e++) {
          this.残影透明统一组[e].value = 透权表[e] * this.叶模糊度;
          const 目标时刻 = t - 滞时表[e];

          // 从最新往旧查找夹住目标时刻的相邻两帧做时间插值
          let 新帧 = this.叶历史帧池[this.叶历史写游标];
          let 旧帧 = 新帧;
          for (let step = 1; step < 池长; step++) {
            const idx = (this.叶历史写游标 - step + 池长) % 池长;
            const 候帧 = this.叶历史帧池[idx];
            if (候帧.时间 <= 目标时刻) {
              旧帧 = 候帧;
              break;
            }
            新帧 = 候帧;
          }
          const 时跨 = 新帧.时间 - 旧帧.时间;
          const 比例 = 时跨 > 1e-5 ? Math.max(0, Math.min(1, (目标时刻 - 旧帧.时间) / 时跨)) : 1;

          旧帧.球转阵.decompose(_p暂1, _q暂1, _s暂1);
          新帧.球转阵.decompose(_p暂2, _q暂2, _s暂2);
          _p暂1.lerp(_p暂2, 比例);
          _p暂1.z -= 滞时表[e] * 纵拖;
          _q暂1.slerp(_q暂2, 比例);
          _s暂1.lerp(_s暂2, 比例);
          const 插拉长 = 旧帧.叶长拉长 + (新帧.叶长拉长 - 旧帧.叶长拉长) * 比例;

          const 层叶组 = this.叶残影层组[e];
          for (let li = 0; li < 层叶组.length; li++) {
            const 层叶 = 层叶组[li];
            层叶.叶残影枢.matrix.compose(_p暂1, _q暂1, _s暂1);
            层叶.叶残影枢.matrixWorldNeedsUpdate = true;
            for (let b = 0; b < 6; b++) {
              const 骨 = 层叶.骨骼组[b];
              if (b > 0) {
                骨.position.z = 层叶.基准长 * 节长比[b - 1] * 插拉长;
              } else {
                骨.position.z = 0;
              }
              const off = li * 18 + b * 3;
              骨.rotation.set(
                旧帧.骨角[off] + (新帧.骨角[off] - 旧帧.骨角[off]) * 比例,
                旧帧.骨角[off + 1] + (新帧.骨角[off + 1] - 旧帧.骨角[off + 1]) * 比例,
                旧帧.骨角[off + 2] + (新帧.骨角[off + 2] - 旧帧.骨角[off + 2]) * 比例
              );
            }
            层叶.骨骼组[5].scale.set(1, 1, 插拉长);
          }
        }
      }
    }

    // -----------------------------------------
    // 4. 漂移触点贴地判断 + 残影 + 椰渣尘埃池更新
    // -----------------------------------------
    if (this.漂移触点组.length > 0) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是冲线 && !是撞车 && !是死亡 && !是吟唱;
    }

    // 滚动/刹车/砸地/起步轰油门抛洒椰子渣粉尘
    this.尘粒采样计时 += dt;
    const 该撒尘 =
      !是否腾空 &&
      !是死亡 &&
      !是吟唱 &&
      ((加速中 && this.尘粒采样计时 >= 0.03) ||
        (是急刹 && this.尘粒采样计时 >= 0.04) ||
        (是嘲讽 && this.尘粒采样计时 >= 0.095) ||
        (正滚 && 实速 > 18 && this.尘粒采样计时 >= 0.065));
    if (该撒尘) {
      this.尘粒采样计时 = 0;
      this.抛撒椰渣尘(横偏X, 地高, -0.22 * R, 加速中 ? 2 : 1, 是大喷 ? 1.2 : 是嘲讽 ? 0.72 : 0.85);
    }
    if (是复位 && 复相 >= 0.68 && 复相 < 0.74) {
      this.抛撒椰渣尘(横偏X, 地高, 0, 3, 1.15);
    }
    if (是等候 && 落地砸 > 0.55 && this.尘粒采样计时 >= 0.18) {
      this.尘粒采样计时 = 0;
      this.抛撒椰渣尘(横偏X, 地高, 0, 2, 0.55);
    }

    for (let i = 0; i < this.椰渣尘池.length; i++) {
      const p = this.椰渣尘池[i];
      if (p.存活时间 >= p.寿命) {
        p.mesh.visible = false;
        continue;
      }
      p.存活时间 += dt;
      if (p.存活时间 >= p.寿命) {
        p.mesh.visible = false;
        continue;
      }
      const 进度 = p.存活时间 / p.寿命;
      p.速度.y -= 13.5 * dt;
      p.位置.addScaledVector(p.速度, dt);
      if (p.位置.y < 地高 + 0.04 * k) {
        p.位置.y = 地高 + 0.04 * k;
        p.速度.y = Math.abs(p.速度.y) * 0.25;
      }
      p.mesh.visible = true;
      p.mesh.position.copy(p.位置);
      p.mesh.rotation.x += dt * 9;
      p.mesh.rotation.z += dt * 7;
      const sc = p.初始大小 * (1.0 - 进度 * 0.45);
      p.mesh.scale.set(sc, sc, sc);
      p.材质.opacity = p.初始透明度 * (1 - 进度);
    }

    // 氮气大喷/连喷橙金残影队列
    this.残影采样计时 += dt;
    const 产残影 = 是大喷 || 是连喷;
    const 间隔 = 是大喷 ? 0.038 : 0.055;
    if (产残影 && this.残影采样计时 >= 间隔) {
      this.残影采样计时 = 0;
      const 槽 = this.残影队列.reduce((a, b) => (a.存活时间 > b.存活时间 ? a : b));
      this.总枢.updateWorldMatrix(true, false);
      槽.存活时间 = 0;
      槽.寿命 = 是大喷 ? 0.24 : 0.18;
      槽.初始透明度 = 是大喷 ? 0.36 : 0.24;
      槽.材质.color.setHex(是大喷 ? 0xff7a18 : 0xfbbf24);
      槽.世界坐标.copy(this.总枢.position);
      槽.后移方向.set(0, 0, -1);
      槽.mesh.position.copy(槽.世界坐标);
    }

    for (let i = 0; i < this.残影队列.length; i++) {
      const 影 = this.残影队列[i];
      if (影.存活时间 >= 影.寿命) {
        影.mesh.visible = false;
        continue;
      }
      影.存活时间 += dt;
      const u = 影.存活时间 / 影.寿命;
      if (u >= 1) {
        影.mesh.visible = false;
        continue;
      }
      影.mesh.visible = true;
      影.世界坐标.addScaledVector(影.后移方向, (是大喷 ? 16 : 11) * dt);
      影.mesh.position.copy(影.世界坐标);
      const s = 1 - u * 0.18;
      影.mesh.scale.set(s, s, s);
      影.材质.opacity = 影.初始透明度 * (1 - u) * (1 - u);
    }
  }
}
