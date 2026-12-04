import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  漂移触点,
  基类模型,
  _临时向量,
  _临时向量2,
  _临时逆四元数,
  _临时模型四元数,
  计算三段侧踹阶段,
  计算三段侧踹髋四元数,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let _蘑菇纤维纹理缓存: {
  一体色图: THREE.CanvasTexture;
  一体凹凸图: THREE.CanvasTexture;
  一体粗糙图: THREE.CanvasTexture;
  柄凹凸图: THREE.CanvasTexture;
  帽凹凸图: THREE.CanvasTexture;
} | null = null;

function 获取蘑菇纤维纹理() {
  if (_蘑菇纤维纹理缓存) return _蘑菇纤维纹理缓存;
  if (typeof document === 'undefined') return null;

  const 创建画布 = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  // -----------------------------------------
  // 一、无缝一体蘑菇贴图（v: 0底端菌柄 -> 0.44菌颈 -> 0.44~0.62放射菌褶过渡 -> 0.62~1.0紫红丝绒伞帽）
  // -----------------------------------------
  const W = 512;
  const H = 512;
  const 一体色画布 = 创建画布(W, H);
  const 一体凸画布 = 创建画布(W, H);
  const 一体粗画布 = 创建画布(W, H);
  const uc = 一体色画布.getContext('2d')!;
  const ub = 一体凸画布.getContext('2d')!;
  const ur = 一体粗画布.getContext('2d')!;

  const 色像素 = uc.createImageData(W, H);
  const 凸像素 = ub.createImageData(W, H);
  const 粗像素 = ur.createImageData(W, H);

  for (let py = 0; py < H; py++) {
    // Three.js flipY=true：py=0 对应 v=1(帽顶)，py=H-1 对应 v=0(菌柄底)
    const v = 1 - py / (H - 1);
    const 菌褶权 = smoothstep(0.43, 0.49, v) * (1 - smoothstep(0.57, 0.63, v));
    const 紫帽权 = smoothstep(0.585, 0.655, v);
    const 颈淡紫 = smoothstep(0.39, 0.53, v) * (1 - 紫帽权);
    const 底微焦 = 1 - smoothstep(0.0, 0.14, v);
    const 顶渐变 = smoothstep(0.65, 1.0, v);

    for (let px = 0; px < W; px++) {
      const u = px / W;
      const tau = u * Math.PI * 2;
      const idx = (py * W + px) * 4;

      // 无缝环绕纵向菌丝波 + 微粗糙噪声
      const 纵波 =
        0.5 +
        0.28 * Math.sin(tau * 18 + Math.sin(v * 14) * 1.4) +
        0.22 * Math.cos(tau * 43 - v * 9.0);
      const 环菌褶 = 0.5 + 0.5 * Math.cos(tau * 28);

      // 菌柄奶白带自然淡紫菌颈过渡
      let r = lerp(244, 214, 颈淡紫) - 底微焦 * 16 + (纵波 - 0.5) * 12;
      let g = lerp(231, 192, 颈淡紫) - 底微焦 * 20 + (纵波 - 0.5) * 11;
      let b = lerp(206, 232, 颈淡紫) - 底微焦 * 24 + (纵波 - 0.5) * 9;

      // 伞底放射状菌褶明暗
      if (菌褶权 > 0.001) {
        const 褶深 = (环菌褶 - 0.5) * 菌褶权;
        r += 褶深 * 34 - 菌褶权 * 10;
        g += 褶深 * 30 - 菌褶权 * 14;
        b += 褶深 * 36 + 菌褶权 * 6;
      }

      // 紫红丝绒大伞帽颜色平滑接管（边缘略深紫，帽肩亮紫，帽顶略沉）
      const 帽R = lerp(88, 126, Math.sin(顶渐变 * Math.PI * 0.85)) - 顶渐变 * 16 + (纵波 - 0.5) * 18;
      const 帽G = lerp(24, 46, Math.sin(顶渐变 * Math.PI * 0.85)) - 顶渐变 * 8 + (纵波 - 0.5) * 10;
      const 帽B = lerp(146, 206, Math.sin(顶渐变 * Math.PI * 0.85)) - 顶渐变 * 18 + (纵波 - 0.5) * 22;

      r = Math.max(0, Math.min(255, Math.round(lerp(r, 帽R, 紫帽权))));
      g = Math.max(0, Math.min(255, Math.round(lerp(g, 帽G, 紫帽权))));
      b = Math.max(0, Math.min(255, Math.round(lerp(b, 帽B, 紫帽权))));

      色像素.data[idx] = r;
      色像素.data[idx + 1] = g;
      色像素.data[idx + 2] = b;
      色像素.data[idx + 3] = 255;

      // 凹凸高度图：纵向纤维起伏 + 伞底28片菌褶深沟
      const 凹基 = 128 + (纵波 - 0.5) * 44 + (环菌褶 - 0.5) * 96 * 菌褶权;
      const bv = Math.max(0, Math.min(255, Math.round(凹基)));
      凸像素.data[idx] = bv;
      凸像素.data[idx + 1] = bv;
      凸像素.data[idx + 2] = bv;
      凸像素.data[idx + 3] = 255;

      // 粗糙度图：菌柄极哑光(238)，紫伞帽丝绒粗感(212)
      const 粗基 = lerp(238, 212, 紫帽权) + (纵波 - 0.5) * 18;
      const rv = Math.max(175, Math.min(255, Math.round(粗基)));
      粗像素.data[idx] = rv;
      粗像素.data[idx + 1] = rv;
      粗像素.data[idx + 2] = rv;
      粗像素.data[idx + 3] = 255;
    }
  }

  uc.putImageData(色像素, 0, 0);
  ub.putImageData(凸像素, 0, 0);
  ur.putImageData(粗像素, 0, 0);

  // 叠加确定性纤维笔触（左右跨边缘周期绘制，确保背部零接缝）
  let seed = 137;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const 画环绕竖纹 = (ctx: CanvasRenderingContext2D, x: number, y: number, len: number, dx: number, w: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    for (const ox of [-W, 0, W]) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.bezierCurveTo(x + ox + dx * 0.4, y + len * 0.35, x + ox - dx * 0.3, y + len * 0.7, x + ox + dx, y + len);
      ctx.stroke();
    }
  };

  for (let i = 0; i < 1900; i++) {
    const x = rnd() * W;
    const py = rnd() * H;
    const v = 1 - py / (H - 1);
    const len = 18 + rnd() * 68;
    const dx = (rnd() - 0.5) * 5;
    const lw = 0.7 + rnd() * 2.1;
    const 是帽 = v > 0.62;
    const light = rnd() > 0.48;
    const color = 是帽
      ? light
        ? 'rgba(202, 152, 250, 0.20)'
        : 'rgba(54, 14, 92, 0.28)'
      : light
      ? 'rgba(255, 250, 240, 0.26)'
      : 'rgba(176, 150, 118, 0.22)';
    画环绕竖纹(uc, x, py, len, dx, lw, color);

    const bv = Math.floor(light ? 164 + rnd() * 76 : 54 + rnd() * 62);
    画环绕竖纹(ub, x, py, len, dx * 0.7, lw * 1.1, `rgba(${bv},${bv},${bv},0.42)`);
  }

  for (let i = 0; i < 650; i++) {
    const x = rnd() * W;
    const py = rnd() * H;
    const v = 1 - py / (H - 1);
    const rad = 0.8 + rnd() * 2.4;
    const color =
      v > 0.62
        ? rnd() > 0.6
          ? 'rgba(233, 213, 255, 0.14)'
          : 'rgba(42, 10, 72, 0.18)'
        : rnd() > 0.5
        ? 'rgba(176, 146, 108, 0.18)'
        : 'rgba(255, 252, 245, 0.22)';
    for (const ox of [-W, 0, W]) {
      uc.fillStyle = color;
      uc.beginPath();
      uc.ellipse(x + ox, py, rad * 0.75, rad * 1.6, 0, 0, Math.PI * 2);
      uc.fill();
    }
  }

  // 辅助短肢与伞斑共用的小块凹凸画布
  const 柄凸画布 = 创建画布(256, 256);
  const 帽凸画布 = 创建画布(256, 256);
  const sb = 柄凸画布.getContext('2d')!;
  const cb = 帽凸画布.getContext('2d')!;
  sb.fillStyle = '#808080';
  sb.fillRect(0, 0, 256, 256);
  cb.fillStyle = '#808080';
  cb.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const len = 14 + rnd() * 52;
    const bv = Math.floor(rnd() > 0.45 ? 160 + rnd() * 80 : 55 + rnd() * 65);
    sb.strokeStyle = `rgba(${bv},${bv},${bv},0.5)`;
    sb.lineWidth = 1.2;
    sb.beginPath();
    sb.moveTo(x, y);
    sb.lineTo(x + (rnd() - 0.5) * 3, y + len);
    sb.stroke();
    cb.strokeStyle = `rgba(${bv},${bv},${bv},0.5)`;
    cb.lineWidth = 1.2;
    cb.beginPath();
    cb.moveTo(x, y);
    cb.lineTo(x + (rnd() - 0.5) * 3, y + len);
    cb.stroke();
  }

  const 配置纹理 = (canvas: HTMLCanvasElement, isColor: boolean, rx: number, ry: number, clampV = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.needsUpdate = true;
    return tex;
  };

  _蘑菇纤维纹理缓存 = {
    一体色图: 配置纹理(一体色画布, true, 1, 1, true),
    一体凹凸图: 配置纹理(一体凸画布, false, 1, 1, true),
    一体粗糙图: 配置纹理(一体粗画布, false, 1, 1, true),
    柄凹凸图: 配置纹理(柄凸画布, false, 2, 2),
    帽凹凸图: 配置纹理(帽凸画布, false, 3, 2),
  };
  return _蘑菇纤维纹理缓存;
}

export class 杯杯菇模型 extends 基类模型 {
  private 总枢: THREE.Group = new THREE.Group();
  private 翻滚轮枢: THREE.Group = new THREE.Group();
  private 侧倒枢: THREE.Group = new THREE.Group();
  private 胖身组: THREE.Group = new THREE.Group();
  private 菇体网: THREE.SkinnedMesh | null = null;
  private 骨_身: THREE.Bone = new THREE.Bone();
  private 骨_颈: THREE.Bone = new THREE.Bone();
  private 骨_帽: THREE.Bone = new THREE.Bone();
  private 脸部组: THREE.Group = new THREE.Group();
  private 嘴网格: THREE.Mesh | null = null;

  private 左臂枢: THREE.Group = new THREE.Group();
  private 右臂枢: THREE.Group = new THREE.Group();
  private 左腿枢: THREE.Group = new THREE.Group();
  private 右腿枢: THREE.Group = new THREE.Group();
  private 左膝枢: THREE.Group = new THREE.Group();
  private 右膝枢: THREE.Group = new THREE.Group();
  private 左小脚: THREE.Mesh | null = null;
  private 右小脚: THREE.Mesh | null = null;

  private 滚筒风环左: THREE.Mesh | null = null;
  private 滚筒风环右: THREE.Mesh | null = null;
  private 风环材: THREE.MeshBasicMaterial | null = null;

  // 滚筒滚动时地面接触尘烟粒子池（零运行时内存分配）
  private 滚筒尘烟池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始大小: number;
    初始透明度: number;
  }[] = [];
  private 尘烟采样计时 = 0;

  private 残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
    侧倒角: number;
    翻滚角: number;
  }[] = [];
  private 残影采样计时 = 0;

  private 步态相位 = 0;
  private 翻滚角 = 0;
  private 滚筒角速 = 0;
  private 侧倒权 = 0;
  private 侧倒角速度 = 0;
  private 曾在加速 = false;
  private 加速蓄力计时 = 0;
  private 刹车回弹计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('mushroom', '杯杯菇', '');
    this.参数 = { 体格大小: 1.0, 胖度倍率: 1.0, 滚速倍率: 1.25 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '胖度倍率', 名称: '肥桶胖度', 类型: '数字', 最小值: 0.85, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '滚速倍率', 名称: '滚筒转速倍率', 类型: '数字', 最小值: 0.6, 最大值: 2.2, 步长: 0.1, 默认值: 1.25 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    // 体格高大厚实（m = 1.28 让杯杯菇显得格外高大圆胖）
    const m = 1.28;
    const km = k * m;
    const 胖度 = Number(this.参数.胖度倍率) || 1.0;
    const 纹理 = 获取蘑菇纤维纹理();

    this.总枢 = new THREE.Group();
    this.总枢.position.set(0, 1.08 * km, 0);
    this.模型组.add(this.总枢);

    this.翻滚轮枢 = new THREE.Group();
    this.总枢.add(this.翻滚轮枢);

    this.侧倒枢 = new THREE.Group();
    this.翻滚轮枢.add(this.侧倒枢);

    this.胖身组 = new THREE.Group();
    this.侧倒枢.add(this.胖身组);

    // 真实蘑菇一体纤维材质（零塑料高光、纵纹->菌褶->紫绒伞帽自然渐变融合）
    const 菇体一体材 = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: 纹理?.一体色图 ?? null,
      bumpMap: 纹理?.一体凹凸图 ?? null,
      bumpScale: 0.046 * km,
      roughnessMap: 纹理?.一体粗糙图 ?? null,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.88,
      sheenColor: new THREE.Color(0xd8b4fe),
    });
    const 胖褶浅材 = new THREE.MeshStandardMaterial({
      color: 0xeedfc4,
      bumpMap: 纹理?.柄凹凸图 ?? null,
      bumpScale: 0.042 * km,
      roughness: 0.94,
      metalness: 0.0,
    });
    const 帽斑奶白材 = new THREE.MeshStandardMaterial({
      color: 0xf5ecdc,
      bumpMap: 纹理?.柄凹凸图 ?? null,
      bumpScale: 0.032 * km,
      roughness: 0.92,
      metalness: 0.0,
    });
    const 短肢肉材 = new THREE.MeshStandardMaterial({
      color: 0xf4e8d2,
      bumpMap: 纹理?.柄凹凸图 ?? null,
      bumpScale: 0.035 * km,
      roughness: 0.92,
      metalness: 0.0,
    });
    const 腮红粉材 = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.88, metalness: 0.0 });
    const 嘴深红材 = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.72, metalness: 0.0 });
    const 肚脐材 = new THREE.MeshStandardMaterial({ color: 0xd3b28e, roughness: 0.94, metalness: 0.0 });
    const 紫眉脚材 = new THREE.MeshStandardMaterial({
      color: 0x5b189a,
      bumpMap: 纹理?.帽凹凸图 ?? null,
      bumpScale: 0.03 * km,
      roughness: 0.86,
      metalness: 0.0,
    });

    // -----------------------------------------
    // 一、无缝一体连续菇体（菌柄 -> 弯曲菌颈 -> 放射菌褶穹顶 -> 紫伞帽）+ 三节柔骨蒙皮
    // -----------------------------------------
    const 帽半 = Math.max(1.16, 0.94 * 胖度 + 0.22) * km;
    const 颈腰 = 0.61 * km * 胖度;
    const 颈展 = Math.max(0.67 * km * 胖度, 0.64 * km);
    const 褶中 = 颈展 + (帽半 - 颈展) * 0.46;
    const 褶缘 = 帽半 - 0.11 * km;

    const 轮廓点: THREE.Vector3[] = [
      new THREE.Vector3(0.0, -0.78 * km, 0),
      new THREE.Vector3(0.45 * km * 胖度, -0.78 * km, 0),
      new THREE.Vector3(0.76 * km * 胖度, -0.66 * km, 0),
      new THREE.Vector3(0.93 * km * 胖度, -0.34 * km, 0),
      new THREE.Vector3(0.88 * km * 胖度, 0.02 * km, 0),
      new THREE.Vector3(0.73 * km * 胖度, 0.24 * km, 0),
      new THREE.Vector3(颈腰, 0.39 * km, 0),
      new THREE.Vector3(颈展, 0.49 * km, 0),
      new THREE.Vector3(褶中, 0.54 * km, 0),
      new THREE.Vector3(褶缘, 0.51 * km, 0),
      new THREE.Vector3(帽半, 0.56 * km, 0),
      new THREE.Vector3(帽半 * 0.97, 0.69 * km, 0),
      new THREE.Vector3(帽半 * 0.80, 0.88 * km, 0),
      new THREE.Vector3(帽半 * 0.46, 1.05 * km, 0),
      new THREE.Vector3(0.0, 1.14 * km, 0),
    ];
    const 轮廓曲线 = new THREE.CatmullRomCurve3(轮廓点, false, 'centripetal', 0.5);

    const 轴分段 = 68;
    const 径分段 = 44;
    const 采样点 = 轮廓曲线.getSpacedPoints(轴分段);

    // 自动定位菌颈最窄处(minRIdx -> v=0.44) 与 伞帽最宽缘(maxRIdx -> v=0.62)
    let minRIdx = 20;
    let minRVal = 1e9;
    for (let i = 10; i < 42; i++) {
      const p = 采样点[i];
      if (p.y > 0.26 * km && p.y < 0.52 * km && p.x < minRVal) {
        minRVal = p.x;
        minRIdx = i;
      }
    }
    let maxRIdx = 44;
    let maxRVal = -1;
    for (let i = minRIdx + 2; i < 轴分段 - 4; i++) {
      const p = 采样点[i];
      if (p.x > maxRVal) {
        maxRVal = p.x;
        maxRIdx = i;
      }
    }

    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const 环数 = 轴分段 + 1;
    const 列数 = 径分段 + 1;
    const 总顶点 = 环数 * 列数;
    const pos = new Float32Array(总顶点 * 3);
    const uv = new Float32Array(总顶点 * 2);
    const skinIndices = new Uint16Array(总顶点 * 4);
    const skinWeights = new Float32Array(总顶点 * 4);
    const indices: number[] = [];

    for (let i = 0; i <= 轴分段; i++) {
      const pt = 采样点[i];
      const baseR = i === 0 || i === 轴分段 ? 0 : Math.max(0.001, pt.x);
      const baseY = pt.y;

      let zoneV = 0;
      if (i <= minRIdx) {
        zoneV = (i / Math.max(1, minRIdx)) * 0.44;
      } else if (i <= maxRIdx) {
        zoneV = 0.44 + ((i - minRIdx) / Math.max(1, maxRIdx - minRIdx)) * 0.18;
      } else {
        zoneV = 0.62 + ((i - maxRIdx) / Math.max(1, 轴分段 - maxRIdx)) * 0.38;
      }

      // 伞底28条微凹凸放射菌褶（零接缝直接雕在连续网面上）
      const 褶Mask = smoothstep(0.455, 0.50, zoneV) * (1 - smoothstep(0.565, 0.605, zoneV));

      // 3骨平滑蒙皮权重（身0 -> 颈1 -> 帽2）
      let w0 = 0;
      let w1 = 0;
      let w2 = 0;
      if (zoneV <= 0.33) {
        w0 = 1;
      } else if (zoneV <= 0.45) {
        const s = smoothstep(0.33, 0.45, zoneV);
        w0 = 1 - s;
        w1 = s;
      } else if (zoneV < 0.56) {
        const s = smoothstep(0.45, 0.56, zoneV);
        w1 = 1 - s;
        w2 = s;
      } else {
        w2 = 1;
      }

      for (let j = 0; j <= 径分段; j++) {
        const u = j / 径分段;
        const phi = u * Math.PI * 2;
        const 褶脊 = 褶Mask > 0 ? Math.cos(phi * 28) * 0.011 * km * 褶Mask : 0;
        const vx = Math.sin(phi) * baseR;
        const vz = Math.cos(phi) * baseR;
        const vy = baseY - 褶脊;

        const vIdx = i * 列数 + j;
        pos[vIdx * 3] = vx;
        pos[vIdx * 3 + 1] = vy;
        pos[vIdx * 3 + 2] = vz;

        uv[vIdx * 2] = u;
        uv[vIdx * 2 + 1] = zoneV;

        skinIndices[vIdx * 4] = 0;
        skinIndices[vIdx * 4 + 1] = 1;
        skinIndices[vIdx * 4 + 2] = 2;
        skinIndices[vIdx * 4 + 3] = 0;

        skinWeights[vIdx * 4] = w0;
        skinWeights[vIdx * 4 + 1] = w1;
        skinWeights[vIdx * 4 + 2] = w2;
        skinWeights[vIdx * 4 + 3] = 0;
      }
    }

    for (let i = 0; i < 轴分段; i++) {
      for (let j = 0; j < 径分段; j++) {
        const a = i * 列数 + j;
        const b = a + 列数;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, c, b);
        indices.push(c, d, b);
      }
    }

    const 菇体几何 = new THREE.BufferGeometry();
    菇体几何.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    菇体几何.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    菇体几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    菇体几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    菇体几何.setIndex(indices);
    菇体几何.computeVertexNormals();

    // 缝合首尾经线(j=0 与 j=径分段)与上下两极法线，保证360度无缝顺滑光影
    const normAttr = 菇体几何.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= 轴分段; i++) {
      if (i === 0) {
        for (let j = 0; j <= 径分段; j++) normAttr.setXYZ(i * 列数 + j, 0, -1, 0);
      } else if (i === 轴分段) {
        for (let j = 0; j <= 径分段; j++) normAttr.setXYZ(i * 列数 + j, 0, 1, 0);
      } else {
        const i0 = i * 列数;
        const i1 = i * 列数 + 径分段;
        const nx = normAttr.getX(i0) + normAttr.getX(i1);
        const ny = normAttr.getY(i0) + normAttr.getY(i1);
        const nz = normAttr.getZ(i0) + normAttr.getZ(i1);
        const nl = Math.hypot(nx, ny, nz) || 1;
        normAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
        normAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
      }
    }
    normAttr.needsUpdate = true;

    this.骨_身 = new THREE.Bone();
    this.骨_身.position.set(0, 0, 0);
    this.骨_颈 = new THREE.Bone();
    this.骨_颈.position.set(0, 0.36 * km, 0);
    this.骨_帽 = new THREE.Bone();
    this.骨_帽.position.set(0, 0.16 * km, 0); // 静止世界高 = 0.52 * km
    this.骨_身.add(this.骨_颈);
    this.骨_颈.add(this.骨_帽);

    this.菇体网 = new THREE.SkinnedMesh(菇体几何, 菇体一体材);
    this.菇体网.castShadow = true;
    this.菇体网.receiveShadow = true;
    this.菇体网.frustumCulled = false;
    this.菇体网.add(this.骨_身);
    this.菇体网.bind(new THREE.Skeleton([this.骨_身, this.骨_颈, this.骨_帽]));
    this.胖身组.add(this.菇体网);

    // 肚子下面坠下来的一圈肥厚纤维肉褶
    const 肥肉圈 = new THREE.Mesh(new THREE.TorusGeometry(0.79 * km * 胖度, 0.125 * km, 12, 30), 胖褶浅材);
    肥肉圈.rotation.x = Math.PI / 2;
    肥肉圈.position.set(0, -0.44 * km, 0.04 * km);
    肥肉圈.castShadow = true;
    this.胖身组.add(肥肉圈);

    // 肥肚皮上的小肚脐眼
    const 肚脐 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * km, 10, 8), 肚脐材);
    肚脐.scale.set(1.1, 0.85, 0.45);
    肚脐.position.set(0, -0.38 * km, 0.90 * km * 胖度);
    this.胖身组.add(肚脐);

    // -----------------------------------------
    // 二、呆萌大脸（挂在肥圆柱胸口正前方）
    // -----------------------------------------
    this.脸部组 = new THREE.Group();
    this.脸部组.position.set(0, 0.02 * km, 0.87 * km * 胖度);
    this.胖身组.add(this.脸部组);

    const 豆眼黑材 = new THREE.MeshPhysicalMaterial({
      color: 0x0c0d10,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const 豆眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });

    for (const sx of [-1, 1]) {
      const 豆豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.084 * km, 12, 10), 豆眼黑材);
      豆豆眼.scale.set(0.86, 1.24, 0.62);
      豆豆眼.position.set(sx * 0.24 * km, 0.06 * km, 0.02 * km);
      const 眼点光 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * km, 8, 6), 豆眼高光材);
      眼点光.position.set(-0.024 * km, 0.032 * km, 0.048 * km);
      豆豆眼.add(眼点光);
      this.脸部组.add(豆豆眼);

      const 眉 = new THREE.Mesh(new THREE.BoxGeometry(0.15 * km, 0.038 * km, 0.04 * km), 紫眉脚材);
      眉.position.set(sx * 0.24 * km, 0.20 * km, 0.02 * km);
      眉.rotation.z = -sx * 0.18;
      this.脸部组.add(眉);

      const 腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * km, 10, 8), 腮红粉材);
      腮红.scale.set(1.25, 0.75, 0.35);
      腮红.position.set(sx * 0.38 * km, -0.06 * km, -0.04 * km);
      this.脸部组.add(腮红);
    }

    this.嘴网格 = new THREE.Mesh(new THREE.SphereGeometry(0.135 * km, 12, 10), 嘴深红材);
    this.嘴网格.scale.set(1.25, 0.78, 0.5);
    this.嘴网格.position.set(0, -0.095 * km, 0.01 * km);
    this.脸部组.add(this.嘴网格);

    const 小舌头 = new THREE.Mesh(new THREE.SphereGeometry(0.078 * km, 10, 8), 腮红粉材);
    小舌头.scale.set(1.0, 0.55, 0.7);
    小舌头.position.set(0.02 * km, -0.05 * km, 0.06 * km);
    this.嘴网格.add(小舌头);

    // -----------------------------------------
    // 三、紫伞帽顶10颗贴面粉质奶白圆斑（随帽骨完美贴合形变）
    // -----------------------------------------
    const 斑配置表: [number, number, number][] = [
      [0.992, 0.0, 0.145],
      [0.895, 0.42, 0.140],
      [0.880, 2.75, 0.145],
      [0.745, 1.35, 0.130],
      [0.735, 4.45, 0.135],
      [0.925, 4.95, 0.115],
      [0.910, 1.65, 0.120],
      [0.810, 5.75, 0.130],
      [0.820, 3.65, 0.120],
      [0.765, 0.25, 0.135],
    ];
    const 上轴 = new THREE.Vector3(0, 1, 0);
    for (const [tCap, 方位, 斑径] of 斑配置表) {
      const pt = 轮廓曲线.getPointAt(tCap);
      const tan = 轮廓曲线.getTangentAt(tCap);
      const nr = tan.y;
      const ny = -tan.x;
      const nl = Math.hypot(nr, ny) || 1;
      const 法线 = new THREE.Vector3((Math.sin(方位) * nr) / nl, ny / nl, (Math.cos(方位) * nr) / nl).normalize();

      const 斑 = new THREE.Mesh(new THREE.SphereGeometry(斑径 * km, 12, 10), 帽斑奶白材);
      斑.scale.set(1.05, 0.42, 1.05);
      斑.position.set(
        Math.sin(方位) * pt.x - 法线.x * 0.008 * km,
        pt.y - 0.52 * km - 法线.y * 0.008 * km,
        Math.cos(方位) * pt.x - 法线.z * 0.008 * km
      );
      斑.quaternion.setFromUnitVectors(上轴, 法线);
      this.骨_帽.add(斑);
    }

    // -----------------------------------------
    // 四、短小胖胳膊和小短腿（衬托高大肥胖躯干）
    // -----------------------------------------
    const 构建短臂 = (符号: number, 臂枢: THREE.Group) => {
      臂枢.position.set(符号 * 0.86 * km * 胖度, 0.02 * km, 0.15 * km);
      this.胖身组.add(臂枢);

      const 短臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * km, 0.15 * km, 6, 10), 短肢肉材);
      短臂柱.rotation.z = -符号 * (Math.PI / 2);
      短臂柱.position.set(符号 * 0.12 * km, 0, 0);
      短臂柱.castShadow = true;
      臂枢.add(短臂柱);

      const 小圆爪 = new THREE.Mesh(new THREE.SphereGeometry(0.115 * km, 10, 8), 胖褶浅材);
      小圆爪.position.set(符号 * 0.24 * km, 0, 0.02 * km);
      小圆爪.castShadow = true;
      臂枢.add(小圆爪);
    };
    this.左臂枢 = new THREE.Group();
    this.右臂枢 = new THREE.Group();
    构建短臂(1, this.左臂枢);
    构建短臂(-1, this.右臂枢);

    const 构建短腿 = (符号: number, 腿枢: THREE.Group) => {
      腿枢.position.set(符号 * 0.36 * km * 胖度, -0.74 * km, 0.04 * km);
      this.胖身组.add(腿枢);

      const 大腿柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.115 * km, 0.06 * km, 6, 10), 短肢肉材);
      大腿柱.position.set(0, -0.07 * km, 0);
      大腿柱.castShadow = true;
      腿枢.add(大腿柱);

      const 膝枢 = new THREE.Group();
      膝枢.position.set(0, -0.14 * km, 0);
      腿枢.add(膝枢);

      const 小腿柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * km, 0.06 * km, 6, 10), 短肢肉材);
      小腿柱.position.set(0, -0.06 * km, 0);
      小腿柱.castShadow = true;
      膝枢.add(小腿柱);

      const 胖小脚 = new THREE.Mesh(new THREE.SphereGeometry(0.145 * km, 12, 10), 紫眉脚材);
      胖小脚.scale.set(1.05, 0.62, 1.38);
      胖小脚.position.set(0, -0.14 * km, 0.05 * km);
      胖小脚.castShadow = true;
      膝枢.add(胖小脚);
      return { 膝枢, 胖小脚 };
    };
    this.左腿枢 = new THREE.Group();
    this.右腿枢 = new THREE.Group();
    const 左腿建 = 构建短腿(1, this.左腿枢);
    const 右腿建 = 构建短腿(-1, this.右腿枢);
    this.左膝枢 = 左腿建.膝枢;
    this.右膝枢 = 右腿建.膝枢;
    this.左小脚 = 左腿建.胖小脚;
    this.右小脚 = 右腿建.胖小脚;

    // -----------------------------------------
    // 五、氨气滚筒旋风环 + 地面接触尘烟特效池 + 尾气/触点
    // -----------------------------------------
    this.风环材 = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const 风环几 = new THREE.TorusGeometry(1.10 * km, 0.042 * km, 8, 32);
    风环几.rotateY(Math.PI / 2);
    this.滚筒风环左 = new THREE.Mesh(风环几, this.风环材);
    this.滚筒风环左.position.set(-0.46 * km, 0, 0);
    this.滚筒风环左.visible = false;
    this.总枢.add(this.滚筒风环左);

    this.滚筒风环右 = new THREE.Mesh(风环几, this.风环材);
    this.滚筒风环右.position.set(0.38 * km, 0, 0);
    this.滚筒风环右.visible = false;
    this.总枢.add(this.滚筒风环右);
    this.标记非导出特效(this.滚筒风环左, this.滚筒风环右);

    // 预分配 36 团地面接触尘烟球（滚筒压地爆尘 + 急停回弹扬尘，零运行时分配）
    const 尘团几 = new THREE.DodecahedronGeometry(0.24 * km, 1);
    const 尘色表 = [0xe7ded0, 0xd8c8dc, 0xf2ebe0, 0xcab3d9];
    this.滚筒尘烟池 = [];
    for (let i = 0; i < 36; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 尘色表[i % 尘色表.length],
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(尘团几, 材质);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.滚筒尘烟池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 99,
        寿命: 0.45,
        初始大小: 1,
        初始透明度: 0.55,
      });
    }

    // 尾气挂点（紧随总枢后下方）
    this.尾气挂点组 = [];
    for (const sx of [-0.40, 0.40]) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(sx * km, -0.45 * km, -0.98 * km);
      this.总枢.add(挂点);
      this.尾气挂点组.push(挂点);
    }

    // 漂移触点（站立双脚 + 滚筒宽接触面）
    this.漂移触点组 = [];
    const 触点配置: [string, number, number][] = [
      ['mushroom-foot-l', 0.36 * km, 0.06 * km],
      ['mushroom-foot-r', -0.36 * km, 0.06 * km],
      ['mushroom-drum', 0, 0],
    ];
    for (const [键后缀, px, pz] of 触点配置) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(px, 0.02 * km, pz);
      this.模型组.add(挂点);
      this.漂移触点组.push({
        键后缀,
        挂点,
        贴地: true,
        宽: 键后缀 === 'mushroom-drum' ? 1.25 : 0.28,
        轨色: [0.46, 0.24, 0.62],
        烟色: [0.80, 0.54, 0.94],
        烟起大: 键后缀 === 'mushroom-drum' ? 0.82 : 0.48,
        烟终大: 2.75,
        烟频: 键后缀 === 'mushroom-drum' ? 42 : 22,
        烟浓: 0.44,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }

    // -----------------------------------------
    // 六、滚筒狂飙紫白残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 7; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影组 = new THREE.Group();
      影组.visible = false;
      const 影身 = new THREE.Mesh(new THREE.CylinderGeometry(0.82 * km * 胖度, 0.68 * km * 胖度, 1.10 * km, 14), 材质);
      影身.position.y = -0.18 * km;
      const 影帽 = new THREE.Mesh(new THREE.SphereGeometry(1.04 * km, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 材质);
      影帽.position.y = 0.36 * km;
      影组.add(影身, 影帽);
      this.标记非导出特效(影组);
      this.模型组.add(影组);

      this.残影队列.push({
        mesh: 影组,
        材质,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(),
        初始透明度: 0.32,
        存活时间: 99,
        寿命: 0.22,
        侧倒角: 0,
        翻滚角: 0,
      });
    }
  }

  private 喷发地面尘烟(中心X: number, 地面Y: number, 中心Z: number, 个数: number, 强度: number) {
    const k = (Number(this.参数.体格大小) || 1.0) * 1.28;
    for (let i = 0; i < 个数; i++) {
      const p =
        this.滚筒尘烟池.find((q) => q.存活时间 >= q.寿命) ||
        this.滚筒尘烟池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      const 侧向 = (Math.random() - 0.5) * 2.0;
      p.位置.set(
        中心X + (Math.random() - 0.5) * 1.35 * k,
        地面Y + (0.08 + Math.random() * 0.14) * k,
        中心Z - (0.05 + Math.random() * 0.35) * k
      );
      p.速度.set(
        侧向 * (1.8 + Math.random() * 3.4) * 强度,
        (1.1 + Math.random() * 2.6) * 强度,
        -(4.8 + Math.random() * 6.5) * 强度
      );
      p.存活时间 = 0;
      p.寿命 = 0.32 + Math.random() * 0.28;
      p.初始大小 = (0.55 + Math.random() * 0.55) * 强度;
      p.初始透明度 = Math.min(0.68, 0.38 + 强度 * 0.22);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const m = 1.28;
    const km = k * m;
    const 胖度 = Number(this.参数.胖度倍率) || 1.0;
    const 滚速倍率 = Number(this.参数.滚速倍率) || 1.25;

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
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 || 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(攻相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 攻蓄力 = 是攻击
      ? Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度))
      : 是普攻 && 攻相01 < 0.28
        ? Math.sin((攻相01 / 0.28) * Math.PI)
        : 0;
    const 攻出击 = 是攻击
      ? 踹相.蹬腿度
      : 是普攻 && 攻相01 >= 0.24 && 攻相01 <= 0.78
        ? Math.sin(((攻相01 - 0.24) / 0.54) * Math.PI)
        : 0;
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xc084fc, 0xf5d0fe, 1.68, 1.05, 0.12);

    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(24, 有效速度) : 有效速度;
    const 正在跑动 = (跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天) && !是死亡 && !是吟唱;

    // -----------------------------------------
    // 1. 完整氨气加速状态机：蓄力侧倾 -> 滚筒狂飙 -> 结束阻力回弹减速
    // -----------------------------------------
    if (加速中 && !this.曾在加速) {
      this.加速蓄力计时 = 0.16;
      this.刹车回弹计时 = 0;
    } else if (!加速中 && this.曾在加速 && !是撞车) {
      // 氨气加速一结束，触发明显的阻力回弹减速阶段！
      this.刹车回弹计时 = 0.78;
    }
    this.曾在加速 = 加速中;

    if (this.加速蓄力计时 > 0) this.加速蓄力计时 = Math.max(0, this.加速蓄力计时 - dt);
    if (this.刹车回弹计时 > 0) this.刹车回弹计时 = Math.max(0, this.刹车回弹计时 - dt);

    const 回弹进 = this.刹车回弹计时 > 0 ? this.刹车回弹计时 / 0.78 : 0; // 1.0 -> 0.0

    // 二阶弹簧平滑侧倾过渡：进入滚筒顺滑倾倒，结束回正时带着明显的过冲甩摆回弹
    const 目标侧倒 = 加速中 && !是急刹 && !是打晕 && !是撞车 && !是复位 && !是死亡 ? 1.0 : 0.0;
    const 弹簧刚度 = 目标侧倒 > 0.5 ? 58.0 : 42.0;
    const 弹簧阻尼 = 目标侧倒 > 0.5 ? 12.2 : 6.6; // 结束时阻尼略小产生真实回弹过冲
    const 侧倒力 = (目标侧倒 - this.侧倒权) * 弹簧刚度 - this.侧倒角速度 * 弹簧阻尼;
    this.侧倒角速度 += 侧倒力 * dt;
    this.侧倒权 = Math.max(-0.28, Math.min(1.08, this.侧倒权 + this.侧倒角速度 * dt));

    // 滚筒旋转角速度：加速中飙升，结束后靠惯性阻力逐步减速回稳
    if (加速中 && this.侧倒权 > 0.06) {
      const 挡倍 = 是大喷 ? 2.1 : 是双喷 ? 1.68 : 1.28;
      const 目标滚速 = (7.2 + (跑动速度 / 36) * 13.5) * 挡倍 * 滚速倍率;
      this.滚筒角速 += (目标滚速 - this.滚筒角速) * (1 - Math.exp(-8.5 * dt));
      this.翻滚角 += dt * this.滚筒角速;
    } else if (回弹进 > 0.25 && this.侧倒权 > 0.15) {
      // 阻力滑行减速阶段：滚速急降并逐渐锁止回正
      this.滚筒角速 *= Math.exp(-5.2 * dt);
      this.翻滚角 += dt * this.滚筒角速;
    } else {
      this.滚筒角速 = 0;
      const 整圈 = Math.PI * 2;
      const 归位差 = Math.atan2(Math.sin(this.翻滚角), Math.cos(this.翻滚角));
      this.翻滚角 -= 归位差 * (1 - Math.exp(-10.5 * dt));
      if (Math.abs(归位差) < 0.01 && Math.abs(this.侧倒权) < 0.05) {
        this.翻滚角 = Math.round(this.翻滚角 / 整圈) * 整圈;
      }
    }

    const 步频 = 是起步 ? 18 : 是冲线 ? 14 : 5.8 + (跑动速度 / 40) * 15.0;
    if (正在跑动 && this.侧倒权 < 0.85) {
      this.步态相位 += dt * 步频;
    }

    // -----------------------------------------
    // 2. 贴地中心高度、侧倾滑倒防穿地、阻力回弹压地计算
    // -----------------------------------------
    const 直立中心高 = 1.08 * km;
    const 滚筒贴地半径 = Math.max(1.14, 0.94 * 胖度 + 0.20) * km;
    const 侧正权 = Math.max(0, Math.min(1, this.侧倒权));
    let 中心高 = 直立中心高 + (滚筒贴地半径 - 直立中心高) * 侧正权;

    const 地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 0, 环境);
    中心高 += 地高;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    let 复倒Z = 0;
    let 复转Y = 0;
    let 复横X = 0;
    if (亡态) {
      中心高 = 地高 + 直立中心高 + (滚筒贴地半径 * 1.04 - 直立中心高) * 亡态.终倒 - 0.08 * km * 亡态.蓄 + 0.06 * km * 亡态.弹;
    } else if (是吟唱) {
      中心高 += Math.sin(t * 2.8) * 0.05 * km;
    } else if (是飞天) {
      中心高 += (Math.max(0.75, 环境?.飞行高度 ?? 0.98) + Math.sin(t * 5.0) * 0.15) * km;
    } else if (是复位) {
      // 杯杯菇带抛物线轨迹飞回跑道中间再伞帽倒扣砸落拧正站稳！
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * km * (1 - e);
          中心高 += Math.sin(p * Math.PI) * 1.75 * km;
        }
        复倒Z = Math.PI * (1 - Math.max(0, (p - 0.55) / 0.45));
        复转Y = (1 - p) * Math.PI * 2.5;
      } else {
        const s = Math.sin(((复相 - 0.68) / 0.32) * Math.PI);
        中心高 += s * 0.24 * km;
        复转Y = (1 - (复相 - 0.68) / 0.32) * Math.PI * 0.5;
      }
    } else if (侧正权 > 0.25 && (加速中 || 回弹进 > 0.2)) {
      中心高 += Math.abs(Math.sin(this.翻滚角 * 2)) * 0.038 * km * 侧正权;
    } else if (是跳舞) {
      中心高 += Math.abs(Math.sin(t * 8.2)) * 0.18 * km;
    } else if (是笑话) {
      中心高 += Math.abs(Math.sin(t * 16.0)) * 0.07 * km;
    } else if (是嘲讽) {
      中心高 += Math.sin(t * 5.5) * 0.04 * km;
    } else if (是普攻) {
      中心高 += 攻出击 * 0.22 * km;
    } else if (是攻击) {
      中心高 += (0.18 * 踹相.抬腿度 + 0.28 * 踹相.蹬腿度) * km;
    } else if (是冲线) {
      中心高 += Math.abs(Math.sin(t * 7.8)) * 0.65 * km;
    } else if (是撞车) {
      中心高 += Math.abs(Math.sin(t * 14)) * 0.50 * km;
    } else if (正在跑动 && !是否腾空) {
      中心高 += Math.abs(Math.sin(this.步态相位)) * 0.078 * km * (1 - 侧正权);
    }
    if (重创.激活) 中心高 += 重创.扁压 * 0.22 * km;

    // 阻力回弹：减速落地一瞬间往下压沉后微微弹起，并带直立漂移防弯到地底下护栏
    const 直立侧倾 = Math.max(-0.46, Math.min(0.46, 惯性态.离心甩 * 0.18 + 惯性态.横震 * 0.10 + (重创.激活 ? -重创.推向 * 0.28 * 重创.包络 : 0)));
    const 刹车压沉 = 回弹进 > 0 ? Math.sin(回弹进 * Math.PI * 2.2) * 0.09 * km * 回弹进 : 0;
    const 侧偏弧 = (1 - 侧正权) * Math.abs(直立侧倾);
    const 最小菇离地 = 地高 + (0.76 + 0.62 * Math.sin(侧偏弧) + 0.36 * 侧正权) * km;
    const 攻横X = 是攻击 ? (-攻向 * 0.16 * 踹相.扭胯度 + 攻向 * 0.52 * 踹相.蹬腿度) * km : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.28 * 重创.包络 * km : 0;
    const 普攻前Z = 是普攻 ? (-0.24 * 攻蓄力 + 0.68 * 攻出击) * km : 0;
    this.总枢.position.set(
      Math.max(-0.35 * km, Math.min(0.35 * km, 惯性态.离心甩 * 0.05 * km)) + 复横X + 攻横X + 创横X,
      是飞天 || 是复位 || 是死亡 ? 中心高 : Math.max(最小菇离地, 中心高 - 刹车压沉),
      普攻前Z
    );
    this.总枢.rotation.set(0, 复转Y + (重创.激活 ? 重创.推向 * 0.42 * 重创.包络 : 0), 0);

    // 外层滚筒前滚轴 + 中层侧倒90度轴（含阻力回弹向另一侧的晃荡过冲！）
    const 滚转权 = Math.max(0, Math.min(1, 侧正权 * 1.15));
    this.翻滚轮枢.rotation.set(this.翻滚角 * 滚转权, 0, 0);
    this.侧倒枢.rotation.set(
      0,
      0,
      亡态 ? -0.14 * 亡态.蓄 + 1.50 * 亡态.终倒 : this.侧倒权 * (Math.PI / 2) + (1 - 侧正权) * 直立侧倾 + 复倒Z
    );

    if (this.漂移触点组.length >= 3) {
      const 滚筒着地 = 侧正权 > 0.5;
      this.漂移触点组[0].贴地 = !是否腾空 && !滚筒着地 && !是冲线 && !是复位 && !是死亡;
      this.漂移触点组[1].贴地 = !是否腾空 && !滚筒着地 && !是冲线 && !是复位 && !是死亡;
      this.漂移触点组[2].贴地 = !是否腾空 && 滚筒着地 && !是复位 && !是死亡;
    }

    // -----------------------------------------
    // 3. 肥胖纤维身Q弹挤压、加速结束阻力前扑回弹、紫帽滞后晃动
    // -----------------------------------------
    let 胖压扁Y = 1.0;
    let 胖摊宽XZ = 1.0;
    let 身前倾X = 0;
    let 身侧歪Z = 0;

    if (this.加速蓄力计时 > 0 && 加速中) {
      const 蓄 = this.加速蓄力计时 / 0.16;
      胖压扁Y = 1.0 - 0.14 * 蓄;
      胖摊宽XZ = 1.0 + 0.10 * 蓄;
    } else if (侧正权 > 0.35) {
      const 滚压 = Math.abs(Math.sin(this.翻滚角 * 2)) * 0.055 * 侧正权;
      胖压扁Y = 1.0 + 0.04 * 侧正权;
      胖摊宽XZ = 1.0 - 滚压;
    } else if (是复位) {
      if (复相 >= 0.68 && 复相 < 0.86) {
        const s = Math.sin(((复相 - 0.68) / 0.18) * Math.PI);
        胖压扁Y = 1.0 - 0.38 * s;
        胖摊宽XZ = 1.0 + 0.40 * s;
      } else if (复相 >= 0.86) {
        const w = (复相 - 0.86) / 0.14;
        胖压扁Y = 1.0 + Math.sin(w * Math.PI * 2) * 0.14;
        胖摊宽XZ = 1.0 - Math.sin(w * Math.PI * 2) * 0.10;
      }
    } else if (回弹进 > 0.02) {
      // 加速结束明显的阻力回弹减速动作：猛然刹车前倾、肥肉压扁再阻尼回弹！
      const 震波 = Math.sin((1 - 回弹进) * Math.PI * 3.2) * Math.exp(-(1 - 回弹进) * 2.4);
      胖压扁Y = 1.0 - 0.22 * 回弹进 * Math.max(0.25, Math.abs(震波)) + 震波 * 0.10;
      胖摊宽XZ = 1.0 + 0.18 * 回弹进 - 震波 * 0.08;
      身前倾X = 0.28 * 回弹进 + 震波 * 0.22; // 惯性猛前冲再后仰刹停
      身侧歪Z = 震波 * 0.16;
    } else if (亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.终倒;
      胖压扁Y = 1.0 - 0.12 * 蓄 - 0.06 * d;
      胖摊宽XZ = 1.0 + 0.10 * 蓄 + 0.06 * d;
      身前倾X = -0.16 * 蓄 + 0.14 * d;
      身侧歪Z = -0.14 * 蓄 + 0.06 * d;
    } else if (是吟唱) {
      胖压扁Y = 1.04 + Math.sin(t * 3.0) * 0.04;
      胖摊宽XZ = 0.98 - Math.sin(t * 3.0) * 0.02;
      身前倾X = -0.14;
      身侧歪Z = Math.sin(t * 2.2) * 0.08;
    } else if (是飞天) {
      胖压扁Y = 0.94 + Math.sin(t * 8) * 0.06;
      胖摊宽XZ = 1.04 - Math.sin(t * 8) * 0.04;
      身前倾X = -0.14;
      身侧歪Z = Math.sin(t * 4.2) * 0.12;
    } else if (是普攻) {
      // 后撤压扁蓄力 -> 挺起大紫伞帽朝正前方(+Z)暴力撞击！
      胖压扁Y = 1.0 - 0.18 * 攻蓄力 + 0.12 * 攻出击;
      胖摊宽XZ = 1.0 + 0.16 * 攻蓄力 - 0.06 * 攻出击;
      身前倾X = -0.35 * 攻蓄力 + 0.88 * 攻出击;
    } else if (是攻击) {
      胖压扁Y = 1.0 - 0.16 * 攻蓄力 + 0.10 * 攻出击;
      胖摊宽XZ = 1.0 + 0.14 * 攻蓄力 - 0.08 * 攻出击;
      身前倾X = 0.08 * 攻蓄力;
      身侧歪Z = 攻向 * 0.32 * 攻蓄力 - 攻向 * 0.46 * 攻出击;
    } else if (是嘲讽) {
      胖压扁Y = 0.90 + Math.sin(t * 10) * 0.06;
      胖摊宽XZ = 1.08 - Math.sin(t * 10) * 0.05;
      身侧歪Z = Math.sin(t * 5.2) * 0.22;
    } else if (是笑话) {
      胖压扁Y = 0.84 + Math.sin(t * 20) * 0.08;
      胖摊宽XZ = 1.14 - Math.sin(t * 20) * 0.06;
      身前倾X = 0.18;
    } else if (是跳舞) {
      const 拍 = Math.sin(t * 8.2);
      胖压扁Y = 0.92 + Math.abs(拍) * 0.10;
      胖摊宽XZ = 1.06 - Math.abs(拍) * 0.07;
      身侧歪Z = 拍 * 0.20;
    } else if (是急刹) {
      胖压扁Y = 0.84;
      胖摊宽XZ = 1.16;
      身前倾X = -0.28;
    } else if (是打晕) {
      胖压扁Y = 0.94 + Math.sin(t * 14) * 0.06;
      胖摊宽XZ = 1.04 - Math.sin(t * 14) * 0.05;
      身前倾X = Math.sin(t * 11) * 0.25;
      身侧歪Z = Math.cos(t * 12) * 0.34;
    } else if (是撞车) {
      胖压扁Y = 0.9 + Math.sin(t * 22) * 0.14;
      胖摊宽XZ = 1.08;
      身前倾X = Math.sin(t * 20) * 0.45;
      身侧歪Z = Math.cos(t * 18) * 0.45;
    } else if (是冲线) {
      const 跳拍 = Math.sin(t * 15.6);
      胖压扁Y = 1.0 + 跳拍 * 0.14;
      胖摊宽XZ = 1.0 - 跳拍 * 0.10;
      身前倾X = -0.10 + Math.sin(t * 7.8) * 0.12;
      身侧歪Z = Math.cos(t * 7.8) * 0.18;
    } else if (正在跑动) {
      const 跑弹 = Math.sin(this.步态相位 * 2);
      胖压扁Y = 0.96 + 跑弹 * 0.05;
      胖摊宽XZ = 1.03 - 跑弹 * 0.03;
      身前倾X = 0.10;
      身侧歪Z = Math.sin(this.步态相位) * 0.11;
    } else {
      const 呼 = Math.sin(t * 2.6);
      胖压扁Y = 0.97 + 呼 * 0.035;
      胖摊宽XZ = 1.02 - 呼 * 0.025;
    }

    // 【重创！受击形变：巨胖菌身猛压成扁肉饼 + 紫伞帽反向滞后狂鞭甩飞】
    if (重创.激活) {
      胖压扁Y = Math.max(0.50, 胖压扁Y - 重创.扁压 * 0.48);
      胖摊宽XZ += 重创.扁压 * 0.52;
      身侧歪Z += -重创.推向 * 0.36 * 重创.包络 + 重创.震波 * 0.22;
      身前倾X += 重创.震波 * 0.18;
    }

    this.胖身组.scale.set(胖摊宽XZ, 胖压扁Y, 胖摊宽XZ);
    this.胖身组.rotation.set(身前倾X, 侧偏 * 0.18 + (是攻击 ? 攻向 * 0.36 * 攻出击 : 0), 身侧歪Z);

    // 紫色大伞帽经由菌颈骨骼顺滑弯摆，绝对无缝不断裂
    let 帽前倾 = 0;
    let 帽偏转 = 0;
    let 帽侧倾 = 0;
    if (亡态) {
      帽前倾 = -0.12 * 亡态.蓄 + 0.12 * 亡态.终倒;
      帽侧倾 = -0.16 * 亡态.蓄 + 0.26 * 亡态.终倒;
    } else if (是吟唱) {
      帽前倾 = -0.16;
      帽侧倾 = Math.sin(t * 2.4) * 0.18;
      帽偏转 = Math.cos(t * 2.4) * 0.18;
    } else if (是打晕) {
      帽前倾 = Math.sin(t * 15) * 0.24;
      帽偏转 = Math.sin(t * 7.5) * 0.35;
      帽侧倾 = Math.cos(t * 15) * 0.28;
    } else if (是复位) {
      const 晃 = Math.sin(复相 * Math.PI * 3.5) * (1 - 复相);
      帽前倾 = 晃 * 0.26;
      帽侧倾 = 晃 * 0.38;
    } else if (是普攻) {
      帽前倾 = -0.18 * 攻蓄力 + 0.42 * 攻出击;
    } else if (是攻击) {
      帽前倾 = -0.08 * 攻出击;
      帽侧倾 = -攻向 * 0.42 * 攻出击 + 攻向 * 0.18 * 攻蓄力;
    } else if (是冲线) {
      帽前倾 = -0.10 + Math.sin(t * 15.6) * 0.12;
      帽偏转 = Math.sin(t * 8) * 0.16;
      帽侧倾 = Math.cos(t * 7.8) * 0.14;
    } else {
      const 帽回甩X = 回弹进 > 0 ? Math.sin((1 - 回弹进) * Math.PI * 3.0) * 0.22 * 回弹进 : 0;
      帽前倾 = -惯性态.纵拉 * 0.08 * (1 - 侧正权) + 帽回甩X;
      帽侧倾 = (惯性态.离心甩 * 0.18 + Math.sin(this.步态相位) * 0.07) * (1 - 侧正权);
    }
    if (重创.激活) {
      帽侧倾 += -重创.推向 * 0.66 * 重创.包络 + 重创.震波 * 0.36;
      帽前倾 += 重创.扁压 * 0.36;
      帽偏转 += 重创.推向 * 0.38 * 重创.包络;
    }
    this.骨_颈.rotation.set(帽前倾 * 0.42, 帽偏转 * 0.35, 帽侧倾 * 0.42);
    this.骨_帽.rotation.set(帽前倾 * 0.58, 帽偏转 * 0.65, 帽侧倾 * 0.58);

    if (this.嘴网格) {
      const 嘴张 = 亡态 ? 1.0 - 0.65 * 亡态.终倒 + 0.25 * 亡态.蓄 : 重创.激活 ? 1.88 : 是冲线 || 加速中 || 是笑话 ? 1.35 : 回弹进 > 0.2 ? 1.4 : 是打晕 ? 0.65 : 1.0 + Math.sin(t * 3.5) * 0.15;
      this.嘴网格.scale.set(1.25 + (重创.激活 ? 0.35 : 0), 0.78 * 嘴张, 0.5);
    }

    // 短小四肢动作
    this.左臂枢.scale.set(1, 1, 1);
    this.右臂枢.scale.set(1, 1, 1);
    this.左腿枢.scale.set(1, 1, 1);
    this.右腿枢.scale.set(1, 1, 1);
    this.左腿枢.rotation.set(0, 0, 0);
    this.右腿枢.rotation.set(0, 0, 0);
    this.左膝枢.rotation.set(0, 0, 0);
    this.右膝枢.rotation.set(0, 0, 0);
    if (this.左小脚) {
      this.左小脚.rotation.set(0, 0, 0);
      this.左小脚.scale.set(1.05, 0.62, 1.38);
    }
    if (this.右小脚) {
      this.右小脚.rotation.set(0, 0, 0);
      this.右小脚.scale.set(1.05, 0.62, 1.38);
    }

    const 贴收 = 侧正权;
    if (贴收 > 0.32) {
      this.左臂枢.rotation.set(0, -0.58 * 贴收, -0.82 * 贴收);
      this.右臂枢.rotation.set(0, 0.58 * 贴收, 0.82 * 贴收);
      this.左腿枢.rotation.set(0, 0, -0.38 * 贴收);
      this.右腿枢.rotation.set(0, 0, 0.38 * 贴收);
      this.左腿枢.position.y = (-0.74 + 0.14 * 贴收) * km;
      this.右腿枢.position.y = (-0.74 + 0.14 * 贴收) * km;
    } else {
      this.左腿枢.position.y = -0.74 * km;
      this.右腿枢.position.y = -0.74 * km;
      if (重创.激活 && !是攻击) {
        this.左臂枢.rotation.set(重创.震波 * 0.5, 0, 1.15 * 重创.包络);
        this.右臂枢.rotation.set(-重创.震波 * 0.5, 0, -1.15 * 重创.包络);
        this.左腿枢.rotation.set(-0.55 * 重创.包络, 0, 0.62 * 重创.包络);
        this.右腿枢.rotation.set(-0.55 * 重创.包络, 0, -0.62 * 重创.包络);
      } else if (亡态) {
        const 蓄 = 亡态.蓄;
        const d = 亡态.终倒;
        const f = 1 - d;
        this.左臂枢.rotation.set(0.35 * d, 0.3 * d, -0.32 * f + 0.45 * 蓄 - 0.55 * d);
        this.右臂枢.rotation.set(0.35 * d, -0.3 * d, 0.32 * f - 0.45 * 蓄 + 0.55 * d);
        this.左腿枢.rotation.set(-0.22 * 蓄 + 0.22 * d, 0, 0.28 * d);
        this.右腿枢.rotation.set(-0.22 * 蓄 + 0.22 * d, 0, -0.28 * d);
      } else if (是吟唱) {
        const 摆 = Math.sin(t * 3.2) * 0.18;
        this.左臂枢.rotation.set(0, 0, 1.25 + 摆);
        this.右臂枢.rotation.set(0, 0, -1.25 - 摆);
        this.左腿枢.rotation.set(0, 0, 0.08);
        this.右腿枢.rotation.set(0, 0, -0.08);
      } else if (是普攻) {
        this.左臂枢.rotation.set(0, -0.85 * 攻出击, 0.42);
        this.右臂枢.rotation.set(0, 0.85 * 攻出击, -0.42);
        this.左腿枢.rotation.set(0.42 * 攻出击, 0, 0.14);
        this.右腿枢.rotation.set(0.42 * 攻出击, 0, -0.14);
      } else if (是复位) {
        this.左臂枢.rotation.set(0, 0, 0.92 * (1 - 复相) - 0.32 * 复相);
        this.右臂枢.rotation.set(0, 0, -0.92 * (1 - 复相) + 0.32 * 复相);
        this.左腿枢.rotation.set(Math.sin(复相 * Math.PI * 3) * 0.45 * (1 - 复相), 0, 0);
        this.右腿枢.rotation.set(-Math.sin(复相 * Math.PI * 3) * 0.45 * (1 - 复相), 0, 0);
      } else if (回弹进 > 0.12) {
        // 加速结束刹车回弹：短脚往前顶死刹车、短手往外甩开找平衡
        this.左臂枢.rotation.set(0, -0.45 * 回弹进, 0.55 * 回弹进);
        this.右臂枢.rotation.set(0, 0.45 * 回弹进, -0.55 * 回弹进);
        this.左腿枢.rotation.set(-0.55 * 回弹进, 0, 0.18 * 回弹进);
        this.右腿枢.rotation.set(-0.55 * 回弹进, 0, -0.18 * 回弹进);
      } else if (是飞天) {
        this.左臂枢.rotation.set(0, Math.sin(t * 16) * 0.45, 0.95 + Math.cos(t * 16) * 0.36);
        this.右臂枢.rotation.set(0, -Math.sin(t * 16) * 0.45, -0.95 - Math.cos(t * 16) * 0.36);
        this.左腿枢.rotation.set(Math.sin(t * 20) * 0.68, 0, 0.22);
        this.右腿枢.rotation.set(-Math.sin(t * 20) * 0.68, 0, -0.22);
      } else if (是攻击) {
        if (是左攻) {
          this.左臂枢.rotation.set(0, 0.25 * 踹相.蹬腿度, -0.28 * 踹相.抬腿度 + 0.16 * 踹相.蹬腿度);
          this.左臂枢.scale.set(1 + 1.85 * 踹相.蹬腿度, 1 + 0.35 * 踹相.蹬腿度, 1 + 0.35 * 踹相.蹬腿度);
          this.右臂枢.rotation.set(0, 0, 0.25);
          计算三段侧踹髋四元数(this.左腿枢.quaternion, 1, 踹相);
          this.左膝枢.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
          this.左腿枢.scale.set(1 + 0.25 * 踹相.蹬腿度, 1 + 1.85 * 踹相.蹬腿度, 1 + 0.25 * 踹相.蹬腿度);
          if (this.左小脚) {
            this.左小脚.rotation.set(0.22 * 踹相.蹬腿度 - 0.20 * 踹相.屈膝度, 0, 0.24 * 踹相.蹬腿度);
            this.左小脚.scale.set(1.05 * (1 + 0.42 * 踹相.蹬腿度), 0.62 * (1 + 0.42 * 踹相.蹬腿度), 1.38 * (1 + 0.42 * 踹相.蹬腿度));
          }
          this.右腿枢.rotation.set(0.12, 0, 0.05);
        } else {
          this.左臂枢.rotation.set(0, 0, -0.25);
          this.右臂枢.rotation.set(0, -0.25 * 踹相.蹬腿度, 0.28 * 踹相.抬腿度 - 0.16 * 踹相.蹬腿度);
          this.右臂枢.scale.set(1 + 1.85 * 踹相.蹬腿度, 1 + 0.35 * 踹相.蹬腿度, 1 + 0.35 * 踹相.蹬腿度);
          this.左腿枢.rotation.set(0.12, 0, -0.05);
          计算三段侧踹髋四元数(this.右腿枢.quaternion, -1, 踹相);
          this.右膝枢.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
          this.右腿枢.scale.set(1 + 0.25 * 踹相.蹬腿度, 1 + 1.85 * 踹相.蹬腿度, 1 + 0.25 * 踹相.蹬腿度);
          if (this.右小脚) {
            this.右小脚.rotation.set(0.22 * 踹相.蹬腿度 - 0.20 * 踹相.屈膝度, 0, -0.24 * 踹相.蹬腿度);
            this.右小脚.scale.set(1.05 * (1 + 0.42 * 踹相.蹬腿度), 0.62 * (1 + 0.42 * 踹相.蹬腿度), 1.38 * (1 + 0.42 * 踹相.蹬腿度));
          }
        }
      } else if (是冲线 || 是跳舞) {
        this.左臂枢.rotation.set(0, Math.sin(t * 16) * 0.35, 1.08 + Math.cos(t * 16) * 0.24);
        this.右臂枢.rotation.set(0, -Math.sin(t * 16) * 0.35, -1.08 - Math.cos(t * 16) * 0.24);
        this.左腿枢.rotation.set(Math.sin(t * 18) * 0.65, 0, 0.15);
        this.右腿枢.rotation.set(-Math.sin(t * 18) * 0.65, 0, -0.15);
      } else if (是急刹) {
        this.左臂枢.rotation.set(0, -0.55, 0.32);
        this.右臂枢.rotation.set(0, 0.55, -0.32);
        this.左腿枢.rotation.set(-0.55, 0, 0.12);
        this.右腿枢.rotation.set(-0.55, 0, -0.12);
      } else if (是打晕 || 是撞车) {
        this.左臂枢.rotation.set(0, Math.sin(t * 18) * 0.75, Math.cos(t * 15) * 0.72);
        this.右臂枢.rotation.set(0, Math.sin(t * 18) * 0.75, -Math.cos(t * 15) * 0.72);
        this.左腿枢.rotation.set(Math.cos(t * 16) * 0.45, 0, 0.2);
        this.右腿枢.rotation.set(-Math.cos(t * 16) * 0.45, 0, -0.2);
      } else if (正在跑动) {
        const 摆 = Math.sin(this.步态相位);
        this.左臂枢.rotation.set(0, -摆 * 0.68, -0.18 + Math.abs(摆) * 0.28);
        this.右臂枢.rotation.set(0, -摆 * 0.68, 0.18 - Math.abs(摆) * 0.28);
        this.左腿枢.rotation.set(-摆 * 0.65, 0, 0);
        this.右腿枢.rotation.set(摆 * 0.65, 0, 0);
      } else {
        const 闲 = Math.sin(t * 2.6) * 0.08;
        this.左臂枢.rotation.set(0, 0, -0.32 + 闲);
        this.右臂枢.rotation.set(0, 0, 0.32 - 闲);
        this.左腿枢.rotation.set(0, 0, 0);
        this.右腿枢.rotation.set(0, 0, 0);
      }
    }

    // -----------------------------------------
    // 4. 滚筒地面接触尘烟特效 + 滚筒旋风环 + 拖尾残影
    // -----------------------------------------
    const 滚筒地面磨擦中 = !是否腾空 && ((侧正权 > 0.35 && (加速中 || Math.abs(this.滚筒角速) > 3.0)) || 回弹进 > 0.35);
    if (滚筒地面磨擦中) {
      const 尘强度 = 是大喷 ? 1.28 : 是双喷 ? 1.08 : 回弹进 > 0.35 ? 1.15 : 0.88;
      const 尘频 = 是大喷 ? 68 : 是双喷 ? 54 : 回弹进 > 0.35 ? 48 : 38;
      this.尘烟采样计时 += dt * 尘频;
      const 发射数 = Math.min(6, Math.floor(this.尘烟采样计时));
      this.尘烟采样计时 -= Math.floor(this.尘烟采样计时);
      if (发射数 > 0) {
        this.喷发地面尘烟(this.总枢.position.x, 地高, -0.05 * km, 发射数, 尘强度);
      }
    } else {
      this.尘烟采样计时 = 0;
    }

    for (let i = 0; i < this.滚筒尘烟池.length; i++) {
      const q = this.滚筒尘烟池[i];
      q.存活时间 += dt;
      if (q.存活时间 < q.寿命) {
        const 进度 = q.存活时间 / q.寿命;
        q.速度.y *= Math.max(0.7, 1.0 - 1.6 * dt);
        q.位置.addScaledVector(q.速度, dt);
        q.mesh.visible = true;
        q.mesh.position.copy(q.位置);
        q.mesh.rotation.x += dt * 4.5;
        q.mesh.rotation.y += dt * 3.2;
        const 胀 = q.初始大小 * (0.65 + 进度 * 1.95);
        q.mesh.scale.set(胀, 胀 * 0.78, 胀);
        q.材质.opacity = Math.pow(1.0 - 进度, 1.3) * q.初始透明度;
      } else {
        q.mesh.visible = false;
      }
    }

    const 显示滚环 = 侧正权 > 0.38 && 加速中;
    if (this.风环材 && this.滚筒风环左 && this.滚筒风环右) {
      this.滚筒风环左.visible = 显示滚环;
      this.滚筒风环右.visible = 显示滚环;
      if (显示滚环) {
        this.风环材.color.setHex(是大喷 ? 0x38bdf8 : 0xc084fc);
        this.风环材.opacity = 侧正权 * (0.42 + Math.abs(Math.sin(t * 36)) * 0.25);
        this.滚筒风环左.rotation.x = this.翻滚角 * 1.3;
        this.滚筒风环右.rotation.x = this.翻滚角 * 1.3;
      }
    }

    this.模型组.updateWorldMatrix(true, false);
    this.总枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速度 = 有效速度 < 8 ? 10 : 3.0;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.mesh.rotateX(g.翻滚角);
        g.mesh.rotateZ(g.侧倒角);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (加速中 && 侧正权 > 0.35) || 是冲线;
    const 采样间隔 = 是大喷 ? 0.022 : 0.032;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.2);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_临时向量2);
        可用.侧倒角 = this.侧倒权 * (Math.PI / 2);
        可用.翻滚角 = this.翻滚角 * Math.min(1, 侧正权 * 1.15);
        可用.材质.color.setHex(是大喷 ? 0x38bdf8 : 0xc084fc);
        可用.初始透明度 = 是大喷 ? 0.42 : 0.30;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 0.17;
      }
    }
  }
}

// ==========================================
// 9. 大脚牛模型 (上下同色肌肉牛：+50%协调爆肌上身 + 整条蒙皮自然巨腿 + 短细自然腿毛 + 膝弹性形变与拖鞋物理碰撞)
// ==========================================
