import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  平滑阶跃,
  二阶惯性弹簧,
  角色惯性器,
} from '../entityShared.ts';

function 平滑阻尼(当前: number, 目标: number, 速率: number, dt: number): number {
  return 当前 + (目标 - 当前) * (1 - Math.exp(-速率 * dt));
}

function 构造随机(种子: number) {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface 金针菇纹理集 {
  粑粑图?: THREE.CanvasTexture;
  粑粑凹凸?: THREE.CanvasTexture;
  菌柄图?: THREE.CanvasTexture;
  菌盖图?: THREE.CanvasTexture;
  菌褶图?: THREE.CanvasTexture;
}

const 纹理缓存: 金针菇纹理集 = {};

function 建画布纹理(
  宽: number,
  高: number,
  绘制: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  是否色彩贴图 = true,
  重复X = 1,
  重复Y = 1
): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 宽;
  c.height = 高;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  绘制(ctx, 宽, 高);
  const tex = new THREE.CanvasTexture(c);
  if (是否色彩贴图) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (重复X !== 1 || 重复Y !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(重复X, 重复Y);
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

function 获取粑粑颜色纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.粑粑图) return 纹理缓存.粑粑图;
  const rand = 构造随机(40911);
  纹理缓存.粑粑图 = 建画布纹理(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#5b3716');
    grad.addColorStop(0.38, '#73481f');
    grad.addColorStop(0.72, '#5a3615');
    grad.addColorStop(1, '#47290e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 软泥块与褶皱斑纹
    for (let i = 0; i < 240; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 8 + rand() * 24;
      const ry = 6 + rand() * 16;
      const tone = i % 3;
      ctx.fillStyle =
        tone === 0
          ? 'rgba(38, 20, 6, 0.40)'
          : tone === 1
            ? 'rgba(138, 92, 40, 0.32)'
            : 'rgba(98, 62, 22, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 粗纤维与稻草碎丝
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 120; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const ang = rand() * Math.PI * 2;
      const len = 10 + rand() * 22;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(196, 158, 72, 0.56)' : 'rgba(148, 114, 46, 0.48)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctx.stroke();
    }

    // 零星点缀玉米粒斑
    for (let i = 0; i < 26; i++) {
      const kx = 10 + rand() * (w - 20);
      const ky = 10 + rand() * (h - 20);
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 5.2, 3.6, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true, 2, 2);
  return 纹理缓存.粑粑图;
}

function 获取粑粑凹凸纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.粑粑凹凸) return 纹理缓存.粑粑凹凸;
  const rand = 构造随机(40922);
  纹理缓存.粑粑凹凸 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 4 + rand() * 14;
      const v = Math.floor(65 + rand() * 135);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgb(${v},${v},${v})`);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, false, 2, 2);
  return 纹理缓存.粑粑凹凸;
}

function 获取金针菇柄纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.菌柄图) return 纹理缓存.菌柄图;
  const rand = 构造随机(55108);
  纹理缓存.菌柄图 = 建画布纹理(256, 512, (ctx, w, h) => {
    // Three.js CanvasTexture 默认 flipY = true：v=0 在画布底边(h)，v=1 在画布顶边(0)
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0.0, '#6a3e17'); // 根部深棕绒感
    grad.addColorStop(0.11, '#9c662e'); // 琥珀褐过渡
    grad.addColorStop(0.22, '#dfc287'); // 奶黄渐变
    grad.addColorStop(0.36, '#faf1d4'); // 象牙白菌柄
    grad.addColorStop(1.0, '#fffdf3'); // 顶部透亮乳白
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 纵向细密菌丝纹理
    for (let x = 3; x < w; x += 6) {
      ctx.strokeStyle = x % 12 === 3 ? 'rgba(255,255,255,0.22)' : 'rgba(176,142,84,0.14)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rand() - 0.5) * 4, h);
      ctx.stroke();
    }

    // 根部绒毛细点
    for (let i = 0; i < 360; i++) {
      const px = rand() * w;
      const py = h - rand() * (h * 0.24);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 40, 12, 0.34)' : 'rgba(218, 178, 108, 0.25)';
      ctx.fillRect(px, py, 2, 3);
    }
  }, true);
  return 纹理缓存.菌柄图;
}

function 获取金针菇菌盖纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.菌盖图) return 纹理缓存.菌盖图;
  const rand = 构造随机(55199);
  纹理缓存.菌盖图 = 建画布纹理(256, 256, (ctx, w, h) => {
    // LatheGeometry UV: v=1 为菌盖顶心，v=0 为伞沿
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#e8bc66'); // 顶心暖金黄
    grad.addColorStop(0.42, '#f7df9c'); // 过渡奶油黄
    grad.addColorStop(1.0, '#fffbeb'); // 边缘奶白
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 90; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 2 + rand() * 5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 252, 235, 0.28)' : 'rgba(202, 146, 56, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true);
  return 纹理缓存.菌盖图;
}

function 获取金针菇菌褶纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.菌褶图) return 纹理缓存.菌褶图;
  纹理缓存.菌褶图 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f5e8c2';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(182, 148, 86, 0.42)' : 'rgba(255, 250, 234, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
      ctx.lineTo(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124);
      ctx.stroke();
    }
  }, true);
  return 纹理缓存.菌褶图;
}

function 创建有机粑粑圈几何(
  大半径: number,
  管半径: number,
  径分段: number,
  管分段: number,
  波幅: number,
  压扁比: number,
  种子: number
): THREE.BufferGeometry {
  const geom = new THREE.TorusGeometry(大半径, 管半径, 管分段, 径分段);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(y, x);
    const wave =
      1 +
      波幅 * Math.sin(ang * 3 + 种子) +
      波幅 * 0.55 * Math.cos(ang * 5 - 种子 * 1.7) +
      波幅 * 0.35 * Math.sin(ang * 7 + 种子 * 0.6);
    pos.setXYZ(i, x * wave, y * wave, z * 压扁比 * (1 + 0.12 * Math.sin(ang * 4 + 种子)));
  }
  geom.rotateX(Math.PI * 0.5);
  geom.computeVertexNormals();
  return geom;
}

interface 矮菇节点 {
  根枢: THREE.Group;
  中枢: THREE.Group;
  盖枢: THREE.Group;
  原X: number;
  原Y: number;
  原Z: number;
  原倾X: number;
  原倾Z: number;
  朝向角: number;
  身高: number;
  长出起相: number;
  相位偏移: number;
  枯萎倒角: number;
}

const 骨节点Y = [0.24, 0.92, 1.64, 2.36, 3.08, 3.76];

export class 金针菇模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 粑粑枢 = new THREE.Group();
  private 主菌座枢 = new THREE.Group();

  private 主骨组: THREE.Bone[] = [];
  private 主柄网: THREE.SkinnedMesh | null = null;
  private 主菌盖枢 = new THREE.Group();
  private 矮菇组: 矮菇节点[] = [];

  private 粑粑材: THREE.MeshStandardMaterial | null = null;
  private 主柄材: THREE.MeshStandardMaterial | null = null;
  private 主盖材: THREE.MeshPhysicalMaterial | null = null;
  private 菌褶材: THREE.MeshStandardMaterial | null = null;

  private readonly 鲜柄色 = new THREE.Color(0xffffff);
  private readonly 枯柄色 = new THREE.Color(0x8c734e);
  private readonly 鲜盖色 = new THREE.Color(0xffffff);
  private readonly 枯盖色 = new THREE.Color(0x7c5f36);
  private readonly 鲜褶色 = new THREE.Color(0xf6ecd0);
  private readonly 枯褶色 = new THREE.Color(0x705838);

  private 枯萎度 = 0;
  private 步态相 = 0;
  private 惯性 = new 角色惯性器();
  private 头甩弹簧 = new 二阶惯性弹簧(0, 88, 7.5);
  private 头侧弹簧 = new 二阶惯性弹簧(0, 88, 7.5);

  constructor() {
    super('npc_enoki', '金针菇', '');
    this.参数 = { 体格大小: 1.0, 摇摆幅度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '摇摆幅度', 名称: '摇摆幅度', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 3.9 * k;
  }

  private 构建主柄蒙皮几何(k: number): THREE.BufferGeometry {
    const 轴分段 = 56;
    const 径分段 = 18;
    const 列数 = 径分段 + 1;
    const 总顶点 = (轴分段 + 1) * 列数;

    const pos = new Float32Array(总顶点 * 3);
    const uv = new Float32Array(总顶点 * 2);
    const skinIndices = new Uint16Array(总顶点 * 4);
    const skinWeights = new Float32Array(总顶点 * 4);
    const indices: number[] = [];

    const y起 = 骨节点Y[0] * k;
    const y终 = 骨节点Y[骨节点Y.length - 1] * k;
    const 总长 = y终 - y起;

    for (let i = 0; i <= 轴分段; i++) {
      const u = i / 轴分段;
      const y = y起 + u * 总长;

      // 经典金针菇轮廓：根部微膨绒感 -> 超级修长纤细的细长柄 -> 近菌盖处微收再微扩
      const 根膨 = 0.092 * Math.exp(-u * 13);
      const 主细柄 = 0.062 * (1 - 0.44 * Math.pow(u, 0.72));
      const 颈托 = 0.011 * Math.exp(-Math.pow((1 - u) * 14, 2));
      const 半径 = (根膨 + 主细柄 + 颈托) * k;

      // 静止状态下自带一丝自然细微的S型生物曲度，避免像一根机械直棍
      const 曲X = Math.sin(u * Math.PI * 1.45) * 0.042 * k;
      const 曲Z = (Math.sin(u * Math.PI * 2.1 - 0.3) * 0.028 + 0.016 * Math.sin(u * Math.PI)) * k;

      // 精确双骨线性插值蒙皮权重：确保骨骼纵向伸缩时零错位零剪切
      let b0 = 0;
      let b1 = 1;
      let w1 = 0;
      for (let seg = 0; seg < 骨节点Y.length - 1; seg++) {
        const ya = 骨节点Y[seg] * k;
        const yb = 骨节点Y[seg + 1] * k;
        if (y <= yb || seg === 骨节点Y.length - 2) {
          b0 = seg;
          b1 = seg + 1;
          w1 = Math.max(0, Math.min(1, (y - ya) / Math.max(1e-5, yb - ya)));
          break;
        }
      }
      const w0 = 1 - w1;

      for (let j = 0; j <= 径分段; j++) {
        const vIdx = i * 列数 + j;
        const ang = (j / 径分段) * Math.PI * 2;
        const 细沟纹 = 1 + 0.035 * Math.sin(ang * 6 + u * 5);
        const r = 半径 * 细沟纹;

        pos[vIdx * 3] = 曲X + Math.cos(ang) * r;
        pos[vIdx * 3 + 1] = y;
        pos[vIdx * 3 + 2] = 曲Z + Math.sin(ang) * r;

        uv[vIdx * 2] = j / 径分段;
        uv[vIdx * 2 + 1] = u;

        skinIndices[vIdx * 4] = b0;
        skinIndices[vIdx * 4 + 1] = b1;
        skinIndices[vIdx * 4 + 2] = 0;
        skinIndices[vIdx * 4 + 3] = 0;

        skinWeights[vIdx * 4] = w0;
        skinWeights[vIdx * 4 + 1] = w1;
        skinWeights[vIdx * 4 + 2] = 0;
        skinWeights[vIdx * 4 + 3] = 0;
      }
    }

    for (let i = 0; i < 轴分段; i++) {
      for (let j = 0; j < 径分段; j++) {
        const a = i * 列数 + j;
        const b = a + 列数;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c);
        indices.push(c, b, d);
      }
    }

    const 几何 = new THREE.BufferGeometry();
    几何.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    几何.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    几何.setIndex(indices);
    几何.computeVertexNormals();

    // 缝合首尾经线法线，保持细长菌柄圆润无接缝
    const norm = 几何.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= 轴分段; i++) {
      const i0 = i * 列数;
      const i1 = i * 列数 + 径分段;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const nl = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / nl, ny / nl, nz / nl);
      norm.setXYZ(i1, nx / nl, ny / nl, nz / nl);
    }
    norm.needsUpdate = true;
    return 几何;
  }

  private 创建伞盖几何(外径: number, 高: number): THREE.BufferGeometry {
    const 点列: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 高),
      new THREE.Vector2(外径 * 0.36, 高 * 0.96),
      new THREE.Vector2(外径 * 0.72, 高 * 0.78),
      new THREE.Vector2(外径 * 0.95, 高 * 0.42),
      new THREE.Vector2(外径 * 1.0, 高 * 0.10),
      new THREE.Vector2(外径 * 0.92, 0.0),
      new THREE.Vector2(外径 * 0.72, 高 * 0.08),
    ];
    return new THREE.LatheGeometry(点列, 24);
  }

  构建() {
    this.模型组.clear();
    this.主骨组 = [];
    this.矮菇组 = [];
    this.主柄网 = null;
    this.枯萎度 = 0;
    this.步态相 = 0;
    this.头甩弹簧.重置(0);
    this.头侧弹簧.重置(0);

    const k = Number(this.参数.体格大小) || 1.0;

    const 粑粑纹 = 获取粑粑颜色纹理();
    const 粑粑凹纹 = 获取粑粑凹凸纹理();
    const 菌柄纹 = 获取金针菇柄纹理();
    const 菌盖纹 = 获取金针菇菌盖纹理();
    const 菌褶纹 = 获取金针菇菌褶纹理();

    this.粑粑材 = new THREE.MeshStandardMaterial({
      color: 粑粑纹 ? 0xffffff : 0x6b421c,
      ...(粑粑纹 ? { map: 粑粑纹 } : {}),
      ...(粑粑凹纹 ? { bumpMap: 粑粑凹纹, bumpScale: 0.045 * k } : {}),
      roughness: 0.84,
      metalness: 0.02,
    });
    this.主柄材 = new THREE.MeshStandardMaterial({
      color: 菌柄纹 ? 0xffffff : 0xfbf5df,
      ...(菌柄纹 ? { map: 菌柄纹 } : {}),
      roughness: 0.46,
      metalness: 0.02,
    });
    this.主盖材 = new THREE.MeshPhysicalMaterial({
      color: 菌盖纹 ? 0xffffff : 0xf7df9c,
      ...(菌盖纹 ? { map: 菌盖纹 } : {}),
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.48,
      side: THREE.DoubleSide,
    });
    this.菌褶材 = new THREE.MeshStandardMaterial({
      color: 0xf6ecd0,
      ...(菌褶纹 ? { map: 菌褶纹 } : {}),
      roughness: 0.68,
      side: THREE.DoubleSide,
    });
    const 玉米粒材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      metalness: 0.04,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '金针菇总枢';
    this.模型组.add(this.总枢);

    // 1. 盘旋堆叠的立体大粑粑底座（紧贴 y = 0 地面）
    this.粑粑枢 = new THREE.Group();
    this.粑粑枢.name = '粑粑底座枢';
    this.总枢.add(this.粑粑枢);

    // 底部主实心土堆托底，保证从底面或缝隙都不透底
    const 底实心 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48 * k, 0.76 * k, 0.28 * k, 20),
      this.粑粑材
    );
    底实心.position.set(0, 0.14 * k, 0);
    底实心.castShadow = true;
    底实心.receiveShadow = true;
    this.粑粑枢.add(底实心);

    // 下中上三圈不规则软盘粪圈
    const 下粪圈 = new THREE.Mesh(
      创建有机粑粑圈几何(0.56 * k, 0.21 * k, 26, 12, 0.11, 0.72, 1.3),
      this.粑粑材
    );
    下粪圈.position.set(0.02 * k, 0.15 * k, -0.01 * k);
    下粪圈.castShadow = true;
    下粪圈.receiveShadow = true;
    this.粑粑枢.add(下粪圈);

    const 中粪圈 = new THREE.Mesh(
      创建有机粑粑圈几何(0.39 * k, 0.17 * k, 24, 12, 0.12, 0.78, 2.9),
      this.粑粑材
    );
    中粪圈.position.set(-0.02 * k, 0.29 * k, 0.02 * k);
    中粪圈.rotation.set(0.05, 0.4, -0.04);
    中粪圈.castShadow = true;
    中粪圈.receiveShadow = true;
    this.粑粑枢.add(中粪圈);

    // 顶部围抱主金针菇根部的粪顶堆环
    const 顶粪环 = new THREE.Mesh(
      创建有机粑粑圈几何(0.21 * k, 0.12 * k, 20, 10, 0.14, 0.85, 4.7),
      this.粑粑材
    );
    顶粪环.position.set(0, 0.40 * k, 0);
    顶粪环.rotation.set(-0.06, 1.1, 0.04);
    顶粪环.castShadow = true;
    顶粪环.receiveShadow = true;
    this.粑粑枢.add(顶粪环);

    // 点缀数块起伏粪团与嵌入其中的半露玉米粒
    const 粪团组: [number, number, number, number, number][] = [
      [0.44, 0.16, 0.36, 0.16, 0.7],
      [-0.48, 0.15, 0.24, 0.17, 1.8],
      [-0.32, 0.18, -0.46, 0.15, 2.5],
      [0.36, 0.17, -0.42, 0.16, 0.2],
      [0.14, 0.35, 0.28, 0.12, 1.1],
    ];
    for (const [px, py, pz, r, rot] of 粪团组) {
      const 团 = new THREE.Mesh(new THREE.SphereGeometry(r * k, 12, 10), this.粑粑材);
      团.scale.set(1.22, 0.74, 1.08);
      团.position.set(px * k, py * k, pz * k);
      团.rotation.y = rot;
      团.castShadow = true;
      团.receiveShadow = true;
      this.粑粑枢.add(团);
    }

    const 玉米点: [number, number, number, number][] = [
      [0.34, 0.26, 0.48, 0.5],
      [-0.42, 0.22, -0.18, 1.9],
      [0.24, 0.38, -0.26, -0.8],
    ];
    for (const [cx, cy, cz, ry] of 玉米点) {
      const 粒 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 10, 8), 玉米粒材);
      粒.scale.set(1.15, 0.78, 0.92);
      粒.position.set(cx * k, cy * k, cz * k);
      粒.rotation.set(0.3, ry, 0.2);
      粒.castShadow = true;
      this.粑粑枢.add(粒);
    }

    // 2. 从粑粑中心长出来的超级高的瘦瘦主金针菇（6节骨骼无缝蒙皮）
    this.主菌座枢 = new THREE.Group();
    this.主菌座枢.name = '主金针菇座枢';
    this.总枢.add(this.主菌座枢);

    this.主骨组 = [];
    for (let i = 0; i < 骨节点Y.length; i++) {
      const 骨 = new THREE.Bone();
      骨.name = `主金针菇骨_${i}`;
      const dy = i === 0 ? 骨节点Y[0] * k : (骨节点Y[i] - 骨节点Y[i - 1]) * k;
      骨.position.set(0, dy, 0);
      if (i > 0) {
        this.主骨组[i - 1].add(骨);
      }
      this.主骨组.push(骨);
    }

    const 主柄几何 = this.构建主柄蒙皮几何(k);
    this.主柄网 = new THREE.SkinnedMesh(主柄几何, this.主柄材);
    this.主柄网.name = '主金针菇菌柄';
    this.主柄网.castShadow = true;
    this.主柄网.receiveShadow = true;
    this.主柄网.frustumCulled = false;
    this.主柄网.add(this.主骨组[0]);
    this.主菌座枢.add(this.主柄网);
    this.主柄网.updateMatrixWorld(true);
    this.主柄网.bind(new THREE.Skeleton(this.主骨组));

    // 主金针菇小圆伞盖与底褶挂在顶骨上，随菌柄任意甩动枯萎同步贴合
    this.主菌盖枢 = new THREE.Group();
    this.主菌盖枢.name = '主金针菇菌盖枢';
    // 与几何顶部固有弯曲保持对齐
    this.主菌盖枢.position.set(0.01 * k, -0.01 * k, 0.012 * k);
    this.主骨组[this.主骨组.length - 1].add(this.主菌盖枢);

    const 主菌盖 = new THREE.Mesh(this.创建伞盖几何(0.168 * k, 0.145 * k), this.主盖材);
    主菌盖.name = '主金针菇菌盖';
    主菌盖.castShadow = true;
    this.主菌盖枢.add(主菌盖);

    const 主菌褶 = new THREE.Mesh(new THREE.CircleGeometry(0.152 * k, 20), this.菌褶材);
    主菌褶.rotation.x = Math.PI * 0.5;
    主菌褶.position.y = 0.015 * k;
    this.主菌盖枢.add(主菌褶);

    // 3. 粑粑其他地方分布的矮小金针菇簇（9株不同高矮倾角的小金针菇）
    const 矮菇配置: {
      x: number;
      y: number;
      z: number;
      身高: number;
      粗细: number;
      倾X: number;
      倾Z: number;
      起相: number;
      偏: number;
    }[] = [
      { x: 0.34, y: 0.28, z: 0.22, 身高: 0.62, 粗细: 0.022, 倾X: 0.16, 倾Z: -0.26, 起相: 0.24, 偏: 0.2 },
      { x: -0.36, y: 0.26, z: 0.20, 身高: 0.54, 粗细: 0.020, 倾X: 0.14, 倾Z: 0.30, 起相: 0.30, 偏: 1.1 },
      { x: 0.20, y: 0.30, z: -0.32, 身高: 0.58, 粗细: 0.021, 倾X: -0.22, 倾Z: -0.18, 起相: 0.36, 偏: 2.0 },
      { x: -0.28, y: 0.29, z: -0.30, 身高: 0.46, 粗细: 0.018, 倾X: -0.18, 倾Z: 0.24, 起相: 0.42, 偏: 2.8 },
      { x: 0.56, y: 0.15, z: -0.08, 身高: 0.38, 粗细: 0.017, 倾X: -0.05, 倾Z: -0.38, 起相: 0.48, 偏: 3.6 },
      { x: -0.58, y: 0.14, z: -0.04, 身高: 0.34, 粗细: 0.016, 倾X: 0.04, 倾Z: 0.36, 起相: 0.54, 偏: 4.3 },
      { x: 0.04, y: 0.22, z: 0.52, 身高: 0.42, 粗细: 0.018, 倾X: 0.32, 倾Z: 0.06, 起相: 0.60, 偏: 5.1 },
      { x: -0.12, y: 0.17, z: -0.54, 身高: 0.31, 粗细: 0.016, 倾X: -0.34, 倾Z: 0.10, 起相: 0.65, 偏: 5.9 },
      { x: 0.44, y: 0.16, z: 0.34, 身高: 0.28, 粗细: 0.015, 倾X: 0.24, 倾Z: -0.30, 起相: 0.70, 偏: 6.4 },
    ];

    矮菇配置.forEach((cfg, idx) => {
      const 根枢 = new THREE.Group();
      根枢.name = `矮金针菇_${idx}`;
      根枢.position.set(cfg.x * k, cfg.y * k, cfg.z * k);
      根枢.rotation.set(cfg.倾X, 0, cfg.倾Z);
      this.总枢.add(根枢);

      const 下长 = cfg.身高 * 0.52 * k;
      const 上长 = cfg.身高 * 0.48 * k;
      const 下段几 = new THREE.CylinderGeometry(cfg.粗细 * 0.85 * k, cfg.粗细 * 1.25 * k, 下长, 10);
      下段几.translate(0, 下长 * 0.5, 0);
      const 下段 = new THREE.Mesh(下段几, this.主柄材!);
      下段.castShadow = true;
      根枢.add(下段);

      const 中枢 = new THREE.Group();
      中枢.position.set(0, 下长, 0);
      根枢.add(中枢);

      const 上曲线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.015 * k * Math.sin(cfg.偏), 上长 * 0.52, 0.015 * k * Math.cos(cfg.偏)),
        new THREE.Vector3(0.008 * k * Math.sin(cfg.偏), 上长, 0.008 * k * Math.cos(cfg.偏)),
      ]);
      const 上段几 = new THREE.TubeGeometry(上曲线, 8, cfg.粗细 * 0.72 * k, 8, false);
      const 上段 = new THREE.Mesh(上段几, this.主柄材!);
      上段.castShadow = true;
      中枢.add(上段);

      const 盖枢 = new THREE.Group();
      盖枢.position.set(0.008 * k * Math.sin(cfg.偏), 上长, 0.008 * k * Math.cos(cfg.偏));
      中枢.add(盖枢);

      const 小盖径 = (0.044 + cfg.身高 * 0.068) * k;
      const 小盖高 = 小盖径 * 0.86;
      const 小盖 = new THREE.Mesh(this.创建伞盖几何(小盖径, 小盖高), this.主盖材!);
      小盖.castShadow = true;
      盖枢.add(小盖);

      const 小褶 = new THREE.Mesh(new THREE.CircleGeometry(小盖径 * 0.88, 12), this.菌褶材!);
      小褶.rotation.x = Math.PI * 0.5;
      小褶.position.y = 小盖高 * 0.08;
      盖枢.add(小褶);

      this.矮菇组.push({
        根枢,
        中枢,
        盖枢,
        原X: cfg.x * k,
        原Y: cfg.y * k,
        原Z: cfg.z * k,
        原倾X: cfg.倾X,
        原倾Z: cfg.倾Z,
        朝向角: Math.atan2(cfg.x, cfg.z),
        身高: cfg.身高 * k,
        长出起相: cfg.起相,
        相位偏移: cfg.偏,
        枯萎倒角: 1.05 + (idx % 3) * 0.14,
      });
    });
  }

  private 应用鲜枯材质混合(枯度: number) {
    if (this.主柄材) {
      this.主柄材.color.copy(this.鲜柄色).lerp(this.枯柄色, 枯度);
      this.主柄材.roughness = 0.46 + 0.44 * 枯度;
    }
    if (this.主盖材) {
      this.主盖材.color.copy(this.鲜盖色).lerp(this.枯盖色, 枯度);
      this.主盖材.roughness = 0.36 + 0.54 * 枯度;
      this.主盖材.clearcoat = 0.22 * (1 - 枯度);
    }
    if (this.菌褶材) {
      this.菌褶材.color.copy(this.鲜褶色).lerp(this.枯褶色, 枯度);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 摆幅 = Number(this.参数.摇摆幅度) || 1.0;

    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是复活 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是眩晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是急停 = this.当前动作 === '急停';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击' || this.当前动作 === '特殊攻击';
    const 是攻 = 是左攻 || 是右攻 || 是普攻;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是滞空 = this.当前动作 === '滞空' || !!环境?.是否腾空;

    const 走跑中 =
      !是复活 &&
      !是死亡 &&
      !是眩晕 &&
      !是失控 &&
      !是攻 &&
      !是嘲讽 &&
      !是笑话 &&
      !是跳舞 &&
      !是庆祝 &&
      !是吟唱 &&
      (Math.abs(惯.有效速度) > 0.6 ||
        this.当前动作 === '行走' ||
        this.当前动作 === '倒车' ||
        this.当前动作 === '左拐' ||
        this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' ||
        this.当前动作 === '中加速' ||
        this.当前动作 === '大加速');

    if (走跑中) {
      this.步态相 += dt * (4.5 + Math.abs(惯.有效速度) * 0.14);
    }

    // 头部弹性惯性反馈（细长菌柄顶端对移动、转弯、受击的二次滞后甩动）
    const 甩X目标 = (重创.激活 ? 0.14 * 重创.震波 : 0) - 惯.纵拉 * 0.42;
    const 甩Z目标 = (重创.激活 ? -重创.推向 * 0.36 * 重创.包络 : 0) + 惯.离心甩 * 0.35;
    const 惯甩X = this.头甩弹簧.步进(甩X目标, dt);
    const 惯甩Z = this.头侧弹簧.步进(甩Z目标, dt);

    // 默认复位状态
    let 粑粑ScaleX = 1;
    let 粑粑ScaleY = 1;
    let 粑粑ScaleZ = 1;
    let 总Y = 是滞空 ? (环境?.飞行高度 ?? 0.9) * 0.45 * k + Math.sin(t * 4.5) * 0.08 * k : 0;
    let 总旋Y = 0;

    // 骨骼长度因子与弯折角（6节）
    const 骨长比 = [1, 1, 1, 1, 1, 1];
    const 骨粗比 = [1, 1, 1, 1, 1, 1];
    const 骨旋X = [0, 0, 0, 0, 0, 0];
    const 骨旋Y = [0, 0, 0, 0, 0, 0];
    const 骨旋Z = [0, 0, 0, 0, 0, 0];
    let 主根Y = 骨节点Y[0] * k;
    let 主盖RX = 0;
    let 主盖RZ = 0;
    let 主盖ScaleX = 1;
    let 主盖ScaleY = 1;
    let 主盖ScaleZ = 1;
    let 目标枯萎 = 0;

    // ------------------------------------------------------
    // 1. 长出来的动画（映射：复活；导出传入 复位进度，预览自动循环演示）
    // ------------------------------------------------------
    if (是复活) {
      let p: number;
      if (环境?.复位进度 !== undefined) {
        p = Math.max(0, Math.min(1, 环境.复位进度));
      } else {
        const 周期 = 2.4;
        const u = (t % 周期) / 周期;
        if (u < 0.68) {
          p = u / 0.68;
        } else if (u < 0.88) {
          p = 1.0;
        } else {
          p = Math.max(0, 1 - (u - 0.88) / 0.12);
        }
      }

      // 粑粑堆隆起鼓包蓄力（0..0.28最明显），然后回落
      const 鼓 = p < 0.34 ? Math.sin((p / 0.34) * Math.PI) : 0;
      const 颤 = p < 0.35 ? Math.sin(p * 42) * 0.04 * (1 - p / 0.35) : 0;
      粑粑ScaleX = 1 + 0.10 * 鼓 + 颤;
      粑粑ScaleY = 1 + 0.16 * 鼓;
      粑粑ScaleZ = 1 + 0.10 * 鼓 - 颤;

      // 主金针菇从粑粑里面顶破土壳逐节拔高，伴随自然螺旋扭升和顶端弹性过冲
      const 冒头 = 平滑阶跃(0.05, 0.24, p);
      主根Y = (0.04 + 0.20 * 冒头) * k;

      for (let i = 1; i < 6; i++) {
        const 起 = 0.08 + (i - 1) * 0.11;
        const 止 = 起 + 0.32;
        const seg = 平滑阶跃(起, 止, p);
        // 带一点点过冲回弹
        const 弹 = p > 止 ? Math.sin((p - 止) * 14) * Math.exp(-(p - 止) * 5.2) * 0.06 : 0;
        骨长比[i] = Math.max(0.02, seg + 弹);
        const 螺旋 = (1 - seg) * Math.sin(p * 14 + i * 0.9) * 0.22;
        骨旋X[i] = 螺旋 * 0.8 + (1 - seg) * 0.08;
        骨旋Z[i] = Math.cos(p * 12 + i * 1.1) * 0.18 * (1 - seg) + 弹 * 1.8;
        骨粗比[i] = 0.68 + 0.32 * seg;
      }

      // 菌盖从小幼芽逐渐舒展成饱满圆盖
      const 舒展 = 平滑阶跃(0.38, 0.88, p);
      主盖ScaleX = 0.28 + 0.72 * 舒展;
      主盖ScaleY = 0.45 + 0.55 * 舒展;
      主盖ScaleZ = 0.28 + 0.72 * 舒展;
      主盖RX = (1 - 舒展) * 0.22;

      // 矮小金针菇异步错峰从粑粑四周钻出
      for (const 矮 of this.矮菇组) {
        const sp = 平滑阶跃(矮.长出起相, Math.min(0.98, 矮.长出起相 + 0.26), p);
        const 弹 = sp > 0 && sp < 1 ? Math.sin(sp * Math.PI) * 0.14 : 0;
        const 长 = Math.max(0.02, sp + 弹);
        矮.根枢.position.set(矮.原X, (矮.原Y - 0.14 * (1 - sp) * k), 矮.原Z);
        矮.根枢.scale.set(0.45 + 0.55 * 长, 长, 0.45 + 0.55 * 长);
        矮.根枢.rotation.set(矮.原倾X * sp, 0, 矮.原倾Z * sp);
        矮.中枢.rotation.set(Math.sin(t * 10 + 矮.相位偏移) * 0.16 * (1 - sp), 0, 0);
        矮.盖枢.scale.setScalar(0.35 + 0.65 * sp);
      }
    }
    // ------------------------------------------------------
    // 2. 枯萎的动画（映射：死亡）
    // ------------------------------------------------------
    else if (是死亡) {
      目标枯萎 = 1;
      const w = 平滑阶跃(0.0, 0.85, t);
      const 终垂 = 平滑阶跃(0.25, 1.05, t);
      // 下垂微颤
      const 颤 = Math.sin(t * 13) * Math.exp(-t * 2.4) * 0.08;

      // 粑粑被萎靡倒伏压扁少许
      粑粑ScaleX = 1 + 0.06 * w;
      粑粑ScaleY = 1 - 0.08 * w;
      粑粑ScaleZ = 1 + 0.06 * w;

      // 6节菌柄失水干瘪，沿大弧形向右前方垂落，菌盖悬停在粑粑旁侧半空绝不穿地
      const 节弯X = [0.22, 0.46, 0.56, 0.52, 0.36, 0.22];
      const 节弯Z = [-0.14, -0.26, -0.20, -0.08, 0.12, 0.14];
      for (let i = 0; i < 6; i++) {
        骨旋X[i] = 节弯X[i] * w + 颤 * (i * 0.15);
        骨旋Z[i] = 节弯Z[i] * w;
        骨粗比[i] = 1 - 0.34 * 终垂;
        if (i > 0) {
          骨长比[i] = 1 - 0.16 * 终垂;
        }
      }
      主根Y = 骨节点Y[0] * k - 0.03 * k * w;

      // 菌盖萎缩收拢下垂
      主盖ScaleX = 1 - 0.38 * 终垂;
      主盖ScaleY = 1 - 0.22 * 终垂;
      主盖ScaleZ = 1 - 0.38 * 终垂;
      主盖RX = 0.32 * 终垂;

      // 四周矮小金针菇也跟着失水向外垂倒干瘪
      for (const 矮 of this.矮菇组) {
        const dw = 平滑阶跃(0.05, 0.95, t);
        矮.根枢.position.set(矮.原X, 矮.原Y, 矮.原Z);
        矮.根枢.scale.set(1 - 0.26 * dw, 1 - 0.14 * dw, 1 - 0.26 * dw);
        const 外偏X = Math.cos(矮.朝向角) * 矮.枯萎倒角 * 0.45 * dw;
        const 外偏Z = -Math.sin(矮.朝向角) * 矮.枯萎倒角 * 0.45 * dw;
        矮.根枢.rotation.set(矮.原倾X + 外偏X, 0, 矮.原倾Z + 外偏Z);
        矮.中枢.rotation.set(
          Math.cos(矮.朝向角) * 0.85 * dw,
          0,
          -Math.sin(矮.朝向角) * 0.85 * dw
        );
        矮.盖枢.scale.setScalar(1 - 0.32 * dw);
      }
    }
    // ------------------------------------------------------
    // 3. 常规待机 / 移动 / 攻击 / 眩晕失控 / 情绪动作
    // ------------------------------------------------------
    else {
      if (是眩晕 || 是失控) {
        // 持续被撞懵后的高幅细长菌柄波浪甩头与晃动
        const 晃 = Math.sin(t * 7.5);
        const 波 = Math.cos(t * 11.2);
        for (let i = 0; i < 6; i++) {
          const 相 = i * 0.55;
          骨旋X[i] = (0.14 + i * 0.06) * Math.sin(t * 6.8 - 相) * 摆幅;
          骨旋Z[i] = (0.16 + i * 0.08) * Math.cos(t * 5.9 - 相) * 摆幅;
          骨旋Y[i] = 0.08 * 晃;
        }
        主盖RX = 0.22 * 波;
        主盖RZ = -0.22 * 晃;
      } else if (是攻) {
        // 鞭笞头槌抽击：高挑菌柄先向后大弧蓄力，再向前鞭甩抽击
        const 周期 = 0.72;
        const u = (t % 周期) / 周期;
        const 蓄 = u < 0.30 ? Math.sin((u / 0.30) * Math.PI * 0.5) : 0;
        const 抽 = u >= 0.30 && u < 0.65 ? Math.sin(((u - 0.30) / 0.35) * Math.PI) : 0;
        const 余震 = u >= 0.65 ? Math.sin(((u - 0.65) / 0.35) * Math.PI * 2.5) * (1 - u) * 0.45 : 0;
        const 侧向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
        for (let i = 0; i < 6; i++) {
          const 滞 = i * 0.09;
          骨旋X[i] = (-0.24 * 蓄 + (0.38 - 滞 * 0.4) * 抽 + 余震) * 摆幅;
          骨旋Z[i] = 侧向 * (-0.18 * 蓄 + 0.34 * 抽);
        }
        粑粑ScaleX = 1 + 0.08 * 蓄 - 0.04 * 抽;
        粑粑ScaleY = 1 - 0.10 * 蓄 + 0.06 * 抽;
        粑粑ScaleZ = 1 + 0.08 * 蓄 - 0.04 * 抽;
      } else if (是跳舞 || 是庆祝 || 是嘲讽 || 是笑话 || 是吟唱) {
        const 频 = 是笑话 ? 13 : 是跳舞 ? 7.2 : 是吟唱 ? 4.4 : 6.0;
        const 律 = Math.sin(t * 频);
        for (let i = 0; i < 6; i++) {
          const 相 = i * 0.65;
          骨旋Z[i] = Math.sin(t * 频 - 相) * (0.10 + i * 0.03) * 摆幅;
          骨旋X[i] = Math.cos(t * 频 * 0.5 - 相) * (0.06 + i * 0.02) * 摆幅;
        }
        总旋Y = 是庆祝 ? 律 * 0.25 : 是跳舞 ? Math.sin(t * 3.6) * 0.32 : 0;
        粑粑ScaleY = 1 + Math.abs(律) * 0.08;
      } else if (走跑中) {
        // 移动奔跑时细长菌柄顺风前倾 + 顶部滞后Q弹摆动
        const 步震 = Math.sin(this.步态相 * 2);
        const 侧摆 = Math.sin(this.步态相);
        const 倾强 = Math.min(1, Math.abs(惯.有效速度) / 28);
        for (let i = 0; i < 6; i++) {
          const 柔 = 0.06 + i * 0.025;
          骨旋X[i] = (-0.08 * 倾强 + 步震 * 柔 * 0.7 + 惯甩X * 0.28) * 摆幅;
          骨旋Z[i] = (侧摆 * 柔 + 惯甩Z * 0.32) * 摆幅;
        }
        粑粑ScaleY = 1 + Math.abs(步震) * 0.06;
        粑粑ScaleX = 1 - Math.abs(步震) * 0.03;
        粑粑ScaleZ = 1 - Math.abs(步震) * 0.03;
      } else if (是急停) {
        for (let i = 0; i < 6; i++) {
          骨旋X[i] = (0.16 + i * 0.04) * Math.exp(-t * 2.5) * 摆幅;
        }
      } else {
        // 待机：修长金针菇在微风中的柔顺分段S型摆动
        const 风X = Math.sin(t * 1.65);
        const 风Z = Math.cos(t * 1.25);
        for (let i = 0; i < 6; i++) {
          const 相 = i * 0.52;
          骨旋X[i] = (0.022 + i * 0.011) * Math.sin(t * 1.85 - 相) * 摆幅 + 风X * 0.012;
          骨旋Z[i] = (0.028 + i * 0.013) * Math.cos(t * 1.45 - 相) * 摆幅 + 风Z * 0.014;
        }
        粑粑ScaleY = 1 + Math.sin(t * 2.1) * 0.018;
      }

      // 矮小金针菇随微风或移动轻摆
      for (const 矮 of this.矮菇组) {
        const 摇X = Math.sin(t * 2.4 + 矮.相位偏移) * (是眩晕 || 是失控 ? 0.24 : 0.065) * 摆幅;
        const 摇Z = Math.cos(t * 2.0 + 矮.相位偏移) * (是眩晕 || 是失控 ? 0.24 : 0.065) * 摆幅;
        矮.根枢.position.set(矮.原X, 矮.原Y, 矮.原Z);
        矮.根枢.scale.set(1, 1, 1);
        矮.根枢.rotation.set(矮.原倾X + 摇X * 0.45, 0, 矮.原倾Z + 摇Z * 0.45);
        矮.中枢.rotation.set(摇X, 0, 摇Z);
        矮.盖枢.scale.set(1, 1, 1);
      }
    }

    // ------------------------------------------------------
    // 4. 受到攻击的重创形变叠加（可与任意非死亡状态即时叠加抽打波）
    // ------------------------------------------------------
    if (重创.激活) {
      const 推 = 重创.推向; // 1 向+X被推（绕Z负向甩倒）
      const p = 重创.进度;
      // 鞭波沿底部逐节向上传递：下节先猛甩，上节滞后抽鞭反抽
      for (let i = 0; i < 6; i++) {
        const 延迟 = i * 0.055;
        const 节相 = Math.max(0, p - 延迟);
        const 鞭冲 = 节相 < 0.18 ? 节相 / 0.18 : Math.exp(-(节相 - 0.18) * 3.4);
        const 鞭波 = Math.sin(节相 * Math.PI * 8.5) * Math.exp(-节相 * 2.8);
        const 段权 = 0.09 + i * 0.075;
        骨旋Z[i] += -推 * (鞭冲 * 段权 * 2.4 + 鞭波 * 段权 * 1.45) * 摆幅;
        骨旋X[i] += (Math.sin(节相 * Math.PI * 7.2) * Math.exp(-节相 * 3.1) * 段权 * 1.1) * 摆幅;
      }

      // 菌盖受到甩尾冲击后的剧烈点头晃动
      主盖RZ += -推 * (0.45 * 重创.包络 + 0.55 * 重创.震波);
      主盖RX += 0.35 * 重创.震波;

      // 粑粑底座瞬间被拍扁挤压
      粑粑ScaleX += 0.16 * 重创.扁压;
      粑粑ScaleY -= 0.18 * 重创.扁压;
      粑粑ScaleZ += 0.16 * 重创.扁压;

      // 四周矮小金针菇跟着齐刷刷震颤歪头
      for (const 矮 of this.矮菇组) {
        const 小颤 = Math.sin(p * Math.PI * 14 + 矮.相位偏移) * Math.exp(-p * 3.0);
        矮.中枢.rotation.z += -推 * (0.48 * 重创.包络 + 0.36 * 小颤);
        矮.中枢.rotation.x += 0.25 * 小颤;
      }
    }

    // 应用最终变换并平滑材质鲜枯色差
    this.枯萎度 = 平滑阻尼(this.枯萎度, 目标枯萎, 是死亡 ? 3.5 : 8.0, dt);
    this.应用鲜枯材质混合(this.枯萎度);

    this.总枢.position.set(0, 总Y, 0);
    this.总枢.rotation.set(0, 总旋Y, 0);
    this.粑粑枢.scale.set(
      Math.max(0.5, 粑粑ScaleX),
      Math.max(0.45, 粑粑ScaleY),
      Math.max(0.5, 粑粑ScaleZ)
    );

    if (this.主骨组.length === 6) {
      this.主骨组[0].position.set(0, 主根Y, 0);
      this.主骨组[0].rotation.set(骨旋X[0], 骨旋Y[0], 骨旋Z[0]);
      this.主骨组[0].scale.set(骨粗比[0], 1, 骨粗比[0]);

      for (let i = 1; i < 6; i++) {
        const 休息节长 = (骨节点Y[i] - 骨节点Y[i - 1]) * k;
        this.主骨组[i].position.set(0, 休息节长 * 骨长比[i], 0);
        this.主骨组[i].rotation.set(骨旋X[i], 骨旋Y[i], 骨旋Z[i]);
        this.主骨组[i].scale.set(骨粗比[i], 1, 骨粗比[i]);
      }
    }

    this.主菌盖枢.rotation.set(主盖RX, 0, 主盖RZ);
    this.主菌盖枢.scale.set(主盖ScaleX, 主盖ScaleY, 主盖ScaleZ);
  }
}
