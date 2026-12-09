import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  金属着色,
  二阶惯性弹簧,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  居中挤出,
  创建圆角方体几何,
  创建弯管几何,
  平滑体积缩放,
} from './jungleSculptHelpers.ts';

interface 巨石纹理套装 {
  岩肤图: THREE.CanvasTexture;
  凹凸图: THREE.CanvasTexture;
  粗糙图: THREE.CanvasTexture;
  圣绳图: THREE.CanvasTexture;
  暗金图: THREE.CanvasTexture;
}

let 缓存巨石纹理: 巨石纹理套装 | null = null;

function 创建伪随机(种子: number) {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function 获取巨石纹理套装(): 巨石纹理套装 {
  if (缓存巨石纹理) return 缓存巨石纹理;
  const rand = 创建伪随机(88421);

  // 1. 神庙风化青灰花岗岩肤色 + 凹凸 + 粗糙度
  const 肤画 = document.createElement('canvas');
  肤画.width = 512;
  肤画.height = 512;
  const fCtx = 肤画.getContext('2d')!;

  const 凹画 = document.createElement('canvas');
  凹画.width = 512;
  凹画.height = 512;
  const bCtx = 凹画.getContext('2d')!;

  const 粗画 = document.createElement('canvas');
  粗画.width = 512;
  粗画.height = 512;
  const rCtx = 粗画.getContext('2d')!;

  fCtx.fillStyle = '#73767a';
  fCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, 512, 512);

  // 矿物斑块与风化温润底色
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 1.0 + rand() * 5.2;
    const v = rand();
    if (v < 0.34) {
      fCtx.fillStyle = 'rgba(54, 56, 62, 0.28)';
      bCtx.fillStyle = 'rgba(72, 72, 72, 0.35)';
      rCtx.fillStyle = 'rgba(235, 235, 235, 0.25)';
    } else if (v < 0.72) {
      fCtx.fillStyle = 'rgba(156, 158, 154, 0.22)';
      bCtx.fillStyle = 'rgba(176, 176, 176, 0.28)';
      rCtx.fillStyle = 'rgba(182, 182, 182, 0.25)';
    } else {
      fCtx.fillStyle = 'rgba(128, 118, 96, 0.20)';
      bCtx.fillStyle = 'rgba(120, 120, 120, 0.20)';
      rCtx.fillStyle = 'rgba(210, 210, 210, 0.20)';
    }
    fCtx.beginPath();
    fCtx.arc(x, y, rad, 0, Math.PI * 2);
    fCtx.fill();
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
    bCtx.fill();
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 古老石刻凿痕与岁月细裂纹
  for (let c = 0; c < 28; c++) {
    let x = rand() * 512;
    let y = rand() * 512;
    fCtx.strokeStyle = 'rgba(38, 40, 44, 0.42)';
    fCtx.lineWidth = 1.1 + rand() * 1.4;
    bCtx.strokeStyle = 'rgba(36, 36, 36, 0.62)';
    bCtx.lineWidth = 1.4 + rand() * 1.6;
    fCtx.beginPath();
    bCtx.beginPath();
    fCtx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 38;
      y += (rand() - 0.5) * 38;
      fCtx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    fCtx.stroke();
    bCtx.stroke();
  }

  // 微弱古铜青苔斑（增强千年神像历史感）
  for (let m = 0; m < 18; m++) {
    const mx = rand() * 512;
    const my = rand() * 512;
    const mr = 14 + rand() * 26;
    const grad = fCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    grad.addColorStop(0, 'rgba(92, 114, 72, 0.16)');
    grad.addColorStop(1, 'rgba(92, 114, 72, 0)');
    fCtx.fillStyle = grad;
    fCtx.beginPath();
    fCtx.arc(mx, my, mr, 0, Math.PI * 2);
    fCtx.fill();
  }

  // 2. 相扑横纲注连绳绞麻纹理
  const 绳画 = document.createElement('canvas');
  绳画.width = 256;
  绳画.height = 256;
  const sCtx = 绳画.getContext('2d')!;
  sCtx.fillStyle = '#c8b68c';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 14) {
    sCtx.strokeStyle = 'rgba(110, 88, 52, 0.36)';
    sCtx.lineWidth = 4;
    sCtx.beginPath();
    sCtx.moveTo(i, 0);
    sCtx.lineTo(i + 256, 256);
    sCtx.stroke();
    sCtx.strokeStyle = 'rgba(248, 238, 212, 0.32)';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.moveTo(i + 5, 0);
    sCtx.lineTo(i + 261, 256);
    sCtx.stroke();
  }

  // 3. 古拙神龛暗金纹理
  const 金画 = document.createElement('canvas');
  金画.width = 256;
  金画.height = 256;
  const gCtx = 金画.getContext('2d')!;
  const gGrad = gCtx.createLinearGradient(0, 0, 256, 256);
  gGrad.addColorStop(0, '#c69738');
  gGrad.addColorStop(0.5, '#e8c468');
  gGrad.addColorStop(1, '#9d7122');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    gCtx.fillStyle = i % 2 === 0 ? 'rgba(92, 60, 14, 0.14)' : 'rgba(255, 245, 200, 0.14)';
    gCtx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 8, 1.5);
  }

  const 设纹 = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  缓存巨石纹理 = {
    岩肤图: 设纹(肤画, true),
    凹凸图: 设纹(凹画, false),
    粗糙图: 设纹(粗画, false),
    圣绳图: 设纹(绳画, true),
    暗金图: 设纹(金画, true),
  };
  return 缓存巨石纹理;
}

// 根据解剖截面曲线生成高精带顶点色明暗的肌肉体块
function 创建肌肉体块几何(
  长: number,
  半宽端: [number, number],
  半深端: [number, number],
  弧鼓轮廓: (u: number, sA: number, cA: number) => { rxMul: number; rzMul: number; shade: number },
  周段 = 22,
  长段 = 14
): THREE.BufferGeometry {
  const 顶点: number[] = [];
  const UV: number[] = [];
  const 颜色: number[] = [];
  const 索引: number[] = [];

  for (let r = 0; r < 长段; r++) {
    const u = r / (长段 - 1); // 0 顶部 -> 1 底部
    const y = -u * 长;
    const baseRx = 半宽端[0] + (半宽端[1] - 半宽端[0]) * u;
    const baseRz = 半深端[0] + (半深端[1] - 半深端[0]) * u;
    const 端收 = Math.sin(Math.pow(u, 0.85) * Math.PI) * 0.25 + 0.75;

    for (let p = 0; p < 周段; p++) {
      const ang = (p / 周段) * Math.PI * 2;
      const sA = Math.sin(ang);
      const cA = Math.cos(ang);
      const mod = 弧鼓轮廓(u, sA, cA);
      const vx = sA * baseRx * 端收 * mod.rxMul;
      const vz = cA * baseRz * 端收 * mod.rzMul;
      顶点.push(vx, y, vz);
      UV.push(p / 周段, u);
      const cl = Math.max(0.55, Math.min(1.12, mod.shade));
      颜色.push(cl, cl, cl);
    }
  }

  const 顶心 = 顶点.length / 3;
  顶点.push(0, 0.02, 0);
  UV.push(0.5, 0);
  颜色.push(0.92, 0.92, 0.92);

  const 底心 = 顶点.length / 3;
  顶点.push(0, -长 - 0.02, 0);
  UV.push(0.5, 1);
  颜色.push(0.84, 0.84, 0.84);

  for (let r = 0; r < 长段 - 1; r++) {
    const rA = r * 周段;
    const rB = (r + 1) * 周段;
    for (let p = 0; p < 周段; p++) {
      const pN = (p + 1) % 周段;
      const a = rA + p;
      const b = rB + p;
      const c = rA + pN;
      const d = rB + pN;
      索引.push(a, b, c, c, b, d);
    }
  }
  for (let p = 0; p < 周段; p++) {
    const pN = (p + 1) % 周段;
    索引.push(顶心, p, pN);
    const last = (长段 - 1) * 周段;
    索引.push(底心, last + pN, last + p);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(顶点, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(颜色, 3));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

interface 五指石掌 {
  掌枢: THREE.Group;
  四指: { 基枢: THREE.Group; 中枢: THREE.Group }[];
  拇指: { 基枢: THREE.Group; 末枢: THREE.Group };
}

interface 石像臂链 {
  肩枢: THREE.Group;
  三角肌: THREE.Mesh;
  上臂枢: THREE.Group;
  肘枢: THREE.Group;
  腕枢: THREE.Group;
  手掌: 五指石掌;
}

interface 石像腿链 {
  髋枢: THREE.Group;
  膝枢: THREE.Group;
  踝枢: THREE.Group;
}

export class 肥石巨人模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 骨盆根骨!: THREE.Bone;
  private 下腰骨!: THREE.Bone;
  private 胸廓骨!: THREE.Bone;
  private 颈枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 左眼睑 = new THREE.Mesh();
  private 右眼睑 = new THREE.Mesh();

  private 神环外枢 = new THREE.Group();
  private 神环转盘 = new THREE.Group();
  private 纸垂组: THREE.Group[] = [];
  private 兜裆前布 = new THREE.Group();

  private 左臂!: 石像臂链;
  private 右臂!: 石像臂链;
  private 左腿!: 石像腿链;
  private 右腿!: 石像腿链;

  private 尾气挂点 = new THREE.Object3D();
  private 步态相 = 0;
  private 步频平滑 = 2.6;
  private 神环角 = 0;
  private 眨眼计时 = 3.1;
  private 眨眼余时 = 0;
  private 惯性 = new 角色惯性器();
  private 兜裆摆簧 = new 二阶惯性弹簧(0, 120, 11);
  private 纸垂摆簧 = new 二阶惯性弹簧(0, 140, 12);
  private 神环浮簧 = new 二阶惯性弹簧(0, 95, 10);
  private 体缩平 = new 平滑体积缩放();

  private 姿态态 = {
    已初始化: false,
    盆X: 0,
    盆Y: 0,
    盆Z: 0,
    盆旋X: 0,
    盆旋Y: 0,
    盆旋Z: 0,
    腰旋X: 0,
    腰旋Y: 0,
    腰旋Z: 0,
    胸旋X: 0,
    胸旋Y: 0,
    胸旋Z: 0,
    颈旋X: 0,
    头旋X: 0,
    头旋Y: 0,
    头旋Z: 0,
    左肩X: 0.08,
    左肩Y: 0,
    左肩Z: -0.24,
    左肘X: -0.28,
    左腕X: 0,
    左腕Y: 0,
    左腕Z: 0,
    左掌张: 0.35,
    右肩X: 0.08,
    右肩Y: 0,
    右肩Z: 0.24,
    右肘X: -0.28,
    右腕X: 0,
    右腕Y: 0,
    右腕Z: 0,
    右掌张: 0.35,
    左髋X: -0.22,
    左髋Y: 0.34,
    左髋Z: -0.18,
    左膝X: 0.42,
    左踝X: -0.20,
    左踝Z: 0.14,
    右髋X: -0.22,
    右髋Y: -0.34,
    右髋Z: 0.18,
    右膝X: 0.42,
    右踝X: -0.20,
    右踝Z: -0.14,
  };

  constructor() {
    super('npc_stone_golem', '肥石巨人', '');
    this.参数 = { 体格大小: 1.0, 威严步幅: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.72, 最大值: 1.40, 步长: 0.05, 默认值: 1.0 },
      { 键: '威严步幅', 名称: '步态厚重', 类型: '数字', 最小值: 0.6, 最大值: 1.4, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 3.05 * k;
  }

  构建() {
    this.模型组.clear();
    this.姿态态.已初始化 = false;
    this.步态相 = 0;
    this.步频平滑 = 2.6;
    this.纸垂组 = [];
    this.兜裆摆簧.重置(0);
    this.纸垂摆簧.重置(0);
    this.神环浮簧.重置(0);
    this.体缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const 纹 = 获取巨石纹理套装();

    const 岩肌主材 = new THREE.MeshStandardMaterial({
      map: 纹.岩肤图,
      bumpMap: 纹.凹凸图,
      bumpScale: 0.028 * k,
      roughnessMap: 纹.粗糙图,
      roughness: 0.86,
      metalness: 0.06,
      vertexColors: true,
    });
    const 岩体副材 = new THREE.MeshStandardMaterial({
      map: 纹.岩肤图,
      bumpMap: 纹.凹凸图,
      bumpScale: 0.024 * k,
      roughnessMap: 纹.粗糙图,
      roughness: 0.88,
      metalness: 0.05,
    });
    const 深岩骨节材 = new THREE.MeshStandardMaterial({
      color: 0x3b3d42,
      bumpMap: 纹.凹凸图,
      bumpScale: 0.018 * k,
      roughness: 0.82,
      metalness: 0.08,
    });
    const 相扑发髻材 = new THREE.MeshStandardMaterial({
      color: 0x222428,
      bumpMap: 纹.凹凸图,
      bumpScale: 0.012 * k,
      roughness: 0.62,
      metalness: 0.10,
    });
    const 圣绳材 = new THREE.MeshStandardMaterial({
      map: 纹.圣绳图,
      bumpMap: 纹.圣绳图,
      bumpScale: 0.020 * k,
      roughness: 0.84,
      metalness: 0.04,
    });
    const 纸垂白玉材 = new THREE.MeshStandardMaterial({
      color: 0xf4efe2,
      roughness: 0.56,
      metalness: 0.05,
    });
    const 兜裆深赤材 = new THREE.MeshStandardMaterial({
      color: 0x6b2720,
      bumpMap: 纹.粗糙图,
      bumpScale: 0.010 * k,
      roughness: 0.88,
      metalness: 0.04,
    });
    const 圣金材 = new THREE.MeshStandardMaterial({
      map: 纹.暗金图,
      roughness: 0.36,
      metalness: 0.72,
    });
    const 圣瞳金光材 = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 1.05,
      roughness: 0.20,
      metalness: 0.15,
    });
    const 圣轮岩材 = 金属着色(0x9a7b38);

    this.总枢 = new THREE.Group();
    this.总枢.name = '肥石巨人总枢';
    this.模型组.add(this.总枢);

    // ========================================================
    // 一、相扑山岳身躯（真脊柱三节骨骼蒙皮：厚斜方+阔胸+力士厚腹+注连绳腰）
    // ========================================================
    const 髋高 = 1.02 * k;
    const 躯干高度 = 1.46 * k;

    this.骨盆根骨 = new THREE.Bone();
    this.骨盆根骨.name = '骨盆根骨';
    this.骨盆根骨.position.set(0, 髋高, 0);

    this.下腰骨 = new THREE.Bone();
    this.下腰骨.name = '下腰骨';
    this.下腰骨.position.set(0, 0.38 * k, 0);
    this.骨盆根骨.add(this.下腰骨);

    this.胸廓骨 = new THREE.Bone();
    this.胸廓骨.name = '胸廓骨';
    this.胸廓骨.position.set(0, 0.54 * k, 0);
    this.下腰骨.add(this.胸廓骨);

    {
      const N周 = 36;
      const N环 = 28;
      const posArr: number[] = [];
      const uvArr: number[] = [];
      const colArr: number[] = [];
      const sIdxArr: number[] = [];
      const sWgtArr: number[] = [];
      const triArr: number[] = [];

      // 躯干网格在绑定态(世界/总枢坐标系)下，由骨盆底(髋高-0.08*k)向上延伸至颈肩(髋高+1.38*k)
      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1); // 0 = 颈肩斜方峰顶, 1 = 骨盆胯底
        const yCoord = 髋高 + (1 - u) * 躯干高度 - 0.08 * k;

        // 真正相扑山岳体态：厚肩斜方 -> 阔胸廓 -> 浑圆饱满力士腹 -> 宽实下盘
        let baseRx = 0.44 * k;
        let baseRz = 0.36 * k;
        if (u < 0.16) {
          const m = u / 0.16;
          baseRx = (0.28 + Math.sin(m * Math.PI * 0.5) * 0.50) * k;
          baseRz = (0.26 + Math.sin(m * Math.PI * 0.5) * 0.30) * k;
        } else if (u < 0.46) {
          const m = (u - 0.16) / 0.30;
          baseRx = (0.78 + Math.sin(m * Math.PI) * 0.04 - m * 0.06) * k;
          baseRz = (0.56 + m * 0.07) * k;
        } else if (u < 0.78) {
          const m = (u - 0.46) / 0.32;
          baseRx = (0.72 + Math.sin(m * Math.PI) * 0.05) * k;
          baseRz = (0.63 + Math.sin(m * Math.PI) * 0.06) * k;
        } else {
          const m = (u - 0.78) / 0.22;
          baseRx = (0.72 - m * 0.14) * k;
          baseRz = (0.63 - m * 0.14) * k;
        }

        // 三节脊柱柔顺权重分配（0:骨盆, 1:下腰, 2:胸廓）
        const wChest = 平滑阶跃(0.56, 0.20, u);
        const wPelvis = 平滑阶跃(0.56, 0.90, u);
        const wLumbar = Math.max(0, 1 - wChest - wPelvis);

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +左 -右
          const cA = Math.cos(ang); // +前 -后
          const absS = Math.abs(sA);

          let rx = baseRx;
          let rz = baseRz;
          let shade = 1.0;

          // 1. 雄伟斜方肌峰（肩颈斜坡像山一样连接厚实脖子）
          const trapEnv = Math.exp(-Math.pow((u - 0.10) / 0.09, 2));
          if (cA < 0.4) {
            const trapMountain = trapEnv * Math.pow(Math.max(0, 1 - absS * 0.9), 0.8) * 0.15 * k;
            rz += trapMountain;
          }
          shade += trapEnv * 0.06;

          // 2. 浑厚胸大肌 + 浅而庄重的胸骨沟
          const pecU = Math.exp(-Math.pow((u - 0.30) / 0.12, 2));
          if (cA > 0.08 && pecU > 0.04) {
            const pecPair = Math.sin(Math.min(1, absS / 0.78) * Math.PI);
            const sternalCleft = Math.exp(-Math.pow(sA / 0.11, 2));
            const subPec = Math.exp(-Math.pow((u - 0.42) / 0.038, 2));
            rz += pecU * cA * (pecPair * 0.11 * k - sternalCleft * 0.036 * k);
            rz -= subPec * cA * 0.03 * k;
            shade += pecU * cA * (pecPair * 0.06 - sternalCleft * 0.18) - subPec * Math.max(0, cA) * 0.15;
          }

          // 3. 相扑力士饱满厚腹 + 侧腹外斜肌厚垫（脂包肌厚重感）
          const bellyU = Math.exp(-Math.pow((u - 0.62) / 0.19, 2));
          if (cA > 0.05) {
            const dome = Math.pow(Math.max(0, 1 - absS * 0.85), 0.75);
            rz += bellyU * cA * dome * 0.18 * k;
            shade += bellyU * cA * dome * 0.07;
            // 下腹收压沟（呼应横纲腰带压出厚腹悬垂感）
            const beltPinch = Math.exp(-Math.pow((u - 0.79) / 0.035, 2));
            rz -= beltPinch * cA * 0.048 * k;
            shade -= beltPinch * cA * 0.20;
          }

          // 4. 侧肋前锯肌与厚背阔肌
          const latEnv = Math.exp(-Math.pow((u - 0.36) / 0.20, 2));
          if (cA < -0.10) {
            const spineGroove = Math.exp(-Math.pow(sA / 0.13, 2));
            const backMuscle = latEnv * Math.sin(Math.min(1, absS) * Math.PI * 0.9);
            rz += (-cA) * (backMuscle * 0.09 * k - spineGroove * 0.045 * k);
            shade += (-cA) * (backMuscle * 0.05 - spineGroove * 0.22);
          }

          // 5. 厚重宽实石臀与大转子侧跨
          if (u > 0.76 && cA < -0.10) {
            const glute = Math.exp(-Math.pow((u - 0.88) / 0.10, 2)) * Math.sin(Math.min(1, absS) * Math.PI);
            const cleft = Math.exp(-Math.pow(sA / 0.11, 2));
            rz += (-cA) * (glute * 0.07 * k - cleft * 0.04 * k);
            shade -= (-cA) * cleft * 0.18;
          }

          const vx = sA * rx;
          const vz = cA * rz;
          posArr.push(vx, yCoord, vz);
          uvArr.push(p / N周, u);
          const cl = Math.max(0.56, Math.min(1.10, shade));
          colArr.push(cl, cl, cl);
          sIdxArr.push(0, 1, 2, 0);
          sWgtArr.push(wPelvis, wLumbar, wChest, 0);
        }
      }

      const 顶心 = posArr.length / 3;
      posArr.push(0, 髋高 + 躯干高度 - 0.07 * k, 0);
      uvArr.push(0.5, 0);
      colArr.push(0.95, 0.95, 0.95);
      sIdxArr.push(2, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      const 底心 = posArr.length / 3;
      posArr.push(0, 髋高 - 0.10 * k, 0);
      uvArr.push(0.5, 1);
      colArr.push(0.72, 0.72, 0.72);
      sIdxArr.push(0, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      for (let r = 0; r < N环 - 1; r++) {
        const rA = r * N周;
        const rB = (r + 1) * N周;
        for (let p = 0; p < N周; p++) {
          const pN = (p + 1) % N周;
          const a = rA + p;
          const b = rB + p;
          const c = rA + pN;
          const d = rB + pN;
          triArr.push(a, b, c, c, b, d);
        }
      }
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        triArr.push(顶心, p, pN);
        const last = (N环 - 1) * N周;
        triArr.push(底心, last + pN, last + p);
      }

      const 躯干几何 = new THREE.BufferGeometry();
      躯干几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      躯干几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      躯干几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
      躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
      躯干几何.setIndex(triArr);
      躯干几何.computeVertexNormals();

      const 躯干蒙皮 = new THREE.SkinnedMesh(躯干几何, 岩肌主材);
      躯干蒙皮.castShadow = true;
      躯干蒙皮.receiveShadow = true;
      躯干蒙皮.frustumCulled = false;
      躯干蒙皮.add(this.骨盆根骨);
      this.总枢.add(躯干蒙皮);
      // 绑定前先刷新骨骼世界矩阵，确保 boneInverses 与绑定态几何坐标严格一致
      躯干蒙皮.updateMatrixWorld(true);
      const 骨架 = new THREE.Skeleton([this.骨盆根骨, this.下腰骨, this.胸廓骨]);
      躯干蒙皮.bind(骨架);
    }

    // 胸口神龛太阳石轮浮雕徽章
    const 胸徽组 = new THREE.Group();
    胸徽组.position.set(0, 0.06 * k, 0.62 * k);
    const 徽金环 = new THREE.Mesh(new THREE.TorusGeometry(0.18 * k, 0.032 * k, 10, 24), 圣金材);
    const 徽光核 = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * k, 0), 圣瞳金光材);
    徽光核.scale.set(1, 1, 0.45);
    胸徽组.add(徽金环, 徽光核);
    this.胸廓骨.add(胸徽组);

    // 相扑横纲注连绳粗腰带 + 四片纸垂 + 相扑兜裆前垂布
    const 腰绳组 = new THREE.Group();
    腰绳组.position.set(0, 0.22 * k, 0.04 * k);
    const 主注连绳 = new THREE.Mesh(new THREE.TorusGeometry(0.72 * k, 0.115 * k, 12, 28), 圣绳材);
    主注连绳.rotation.x = Math.PI / 2 + 0.08;
    主注连绳.scale.set(1.06, 0.94, 1.0);
    主注连绳.castShadow = true;
    腰绳组.add(主注连绳);

    const 绳结 = new THREE.Mesh(new THREE.SphereGeometry(0.16 * k, 12, 10), 圣绳材);
    绳结.scale.set(1.25, 0.85, 0.85);
    绳结.position.set(0, 0.04 * k, 0.72 * k);
    腰绳组.add(绳结);

    // 经典闪电折纸垂几何（带斜角立体纸折感）
    const 纸垂形 = new THREE.Shape();
    纸垂形.moveTo(-0.024 * k, 0);
    纸垂形.lineTo(0.024 * k, 0);
    纸垂形.lineTo(0.036 * k, -0.08 * k);
    纸垂形.lineTo(0.012 * k, -0.085 * k);
    纸垂形.lineTo(0.048 * k, -0.18 * k);
    纸垂形.lineTo(0.018 * k, -0.19 * k);
    纸垂形.lineTo(0.056 * k, -0.30 * k);
    纸垂形.lineTo(-0.026 * k, -0.30 * k);
    纸垂形.lineTo(-0.008 * k, -0.19 * k);
    纸垂形.lineTo(-0.042 * k, -0.18 * k);
    纸垂形.lineTo(-0.014 * k, -0.085 * k);
    纸垂形.lineTo(-0.036 * k, -0.08 * k);
    纸垂形.closePath();
    const 纸垂几何 = 居中挤出(纸垂形, 0.016 * k, 0.005 * k, 0.004 * k, 2, 4);
    纸垂几何.translate(0, -0.15 * k, 0);

    const 垂角组 = [-0.42, -0.16, 0.16, 0.42];
    for (const a of 垂角组) {
      const 垂枢 = new THREE.Group();
      垂枢.position.set(Math.sin(a) * 0.72 * k, -0.02 * k, Math.cos(a) * 0.69 * k);
      垂枢.rotation.y = a;
      垂枢.rotation.x = -0.14;
      const 纸垂 = new THREE.Mesh(纸垂几何, 纸垂白玉材);
      纸垂.castShadow = true;
      垂枢.add(纸垂);
      腰绳组.add(垂枢);
      this.纸垂组.push(垂枢);
    }

    // 庄重暗赤相扑兜裆前垂（弧形厚织物护裙 + 金纹压边，铰链枢于腰绳处随步伐摆动）
    this.兜裆前布 = new THREE.Group();
    this.兜裆前布.position.set(0, -0.02 * k, 0.66 * k);
    const 兜形 = new THREE.Shape();
    兜形.moveTo(-0.14 * k, 0);
    兜形.lineTo(0.14 * k, 0);
    兜形.quadraticCurveTo(0.18 * k, -0.28 * k, 0.19 * k, -0.49 * k);
    兜形.quadraticCurveTo(0, -0.58 * k, -0.19 * k, -0.49 * k);
    兜形.quadraticCurveTo(-0.18 * k, -0.28 * k, -0.14 * k, 0);
    const 兜布 = new THREE.Mesh(
      居中挤出(兜形, 0.048 * k, 0.012 * k, 0.010 * k, 3, 10),
      兜裆深赤材
    );
    兜布.position.set(0, -0.26 * k, 0);
    兜布.castShadow = true;
    const 兜金徽 = new THREE.Mesh(new THREE.TorusGeometry(0.085 * k, 0.015 * k, 8, 18), 圣金材);
    兜金徽.position.set(0, -0.30 * k, 0.032 * k);
    this.兜裆前布.add(兜布, 兜金徽);
    腰绳组.add(this.兜裆前布);
    this.骨盆根骨.add(腰绳组);

    // ========================================================
    // 二、庄严神圣背光石轮（肩后缓旋的古寺刻纹石轮）
    // ========================================================
    this.神环外枢 = new THREE.Group();
    this.神环外枢.position.set(0, 0.46 * k, -0.62 * k);
    this.胸廓骨.add(this.神环外枢);

    this.神环转盘 = new THREE.Group();
    this.神环外枢.add(this.神环转盘);

    const 外石轮 = new THREE.Mesh(new THREE.TorusGeometry(0.92 * k, 0.075 * k, 12, 36), 深岩骨节材);
    外石轮.castShadow = true;
    const 内金环 = new THREE.Mesh(new THREE.TorusGeometry(0.78 * k, 0.028 * k, 10, 32), 圣轮岩材);
    this.神环转盘.add(外石轮, 内金环);

    const 轮牙形 = new THREE.Shape();
    轮牙形.moveTo(-0.046 * k, -0.10 * k);
    轮牙形.lineTo(0.046 * k, -0.10 * k);
    轮牙形.lineTo(0.062 * k, 0.02 * k);
    轮牙形.lineTo(0, 0.13 * k);
    轮牙形.lineTo(-0.062 * k, 0.02 * k);
    轮牙形.closePath();
    const 轮牙几何 = 居中挤出(轮牙形, 0.056 * k, 0.010 * k, 0.008 * k, 2, 4);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const 轮牙 = new THREE.Mesh(轮牙几何, 圣金材);
      轮牙.position.set(Math.cos(a) * 0.94 * k, Math.sin(a) * 0.94 * k, 0);
      轮牙.rotation.z = a - Math.PI / 2;
      轮牙.castShadow = true;
      this.神环转盘.add(轮牙);
    }

    // ========================================================
    // 三、相扑选手头颅 + 大银杏发髻 + 威严神圣面容
    // ========================================================
    this.颈枢 = new THREE.Group();
    this.颈枢.position.set(0, 0.42 * k, 0.04 * k);
    this.胸廓骨.add(this.颈枢);

    // 粗短壮硕颈柱（与厚斜方肌浑然一体）
    const 粗颈 = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * k, 0.36 * k, 0.24 * k, 14), 岩体副材);
    粗颈.position.y = 0.06 * k;
    this.颈枢.add(粗颈);

    this.头枢 = new THREE.Group();
    this.头枢.name = '相扑石像头枢';
    this.头枢.position.set(0, 0.22 * k, 0.04 * k);
    this.颈枢.add(this.头枢);

    // 圆润厚实的相扑圆方脸轮廓（饱满脸颊 + 厚重下颌双下巴）
    const 颅顶 = new THREE.Mesh(new THREE.SphereGeometry(0.37 * k, 22, 16), 岩体副材);
    颅顶.scale.set(1.06, 1.04, 1.02);
    颅顶.position.y = 0.24 * k;
    颅顶.castShadow = true;
    this.头枢.add(颅顶);

    const 厚颊颌 = new THREE.Mesh(new THREE.SphereGeometry(0.36 * k, 20, 14), 岩体副材);
    厚颊颌.scale.set(1.16, 0.78, 1.06);
    厚颊颌.position.set(0, 0.12 * k, 0.04 * k);
    厚颊颌.castShadow = true;
    this.头枢.add(厚颊颌);

    const 下巴垂肉 = new THREE.Mesh(new THREE.SphereGeometry(0.26 * k, 14, 10), 深岩骨节材);
    下巴垂肉.scale.set(1.22, 0.56, 0.96);
    下巴垂肉.position.set(0, -0.02 * k, 0.14 * k);
    this.头枢.add(下巴垂肉);

    // 相扑横纲雕琢弧眉弓 + 沉稳隆准鼻 + 紧抿肃穆圆雕嘴唇
    const 眉弓 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.24 * k, 0.29 * k, 0.31 * k),
          new THREE.Vector3(-0.11 * k, 0.33 * k, 0.36 * k),
          new THREE.Vector3(0, 0.31 * k, 0.375 * k),
          new THREE.Vector3(0.11 * k, 0.33 * k, 0.36 * k),
          new THREE.Vector3(0.24 * k, 0.29 * k, 0.31 * k),
        ],
        0.036 * k,
        0.036 * k,
        16,
        10,
        (u) => 1 + Math.sin(u * Math.PI) * 0.45
      ),
      深岩骨节材
    );
    this.头枢.add(眉弓);

    for (const sx of [-1, 1]) {
      const 浓眉 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.04 * k, 0.33 * k, 0.39 * k),
            new THREE.Vector3(sx * 0.13 * k, 0.355 * k, 0.385 * k),
            new THREE.Vector3(sx * 0.22 * k, 0.325 * k, 0.35 * k),
          ],
          0.032 * k,
          0.016 * k,
          10,
          8
        ),
        相扑发髻材
      );
      this.头枢.add(浓眉);
    }

    const 隆鼻 = new THREE.Mesh(
      创建圆角方体几何(0.105 * k, 0.16 * k, 0.13 * k, 0.036 * k, 5, 3),
      岩体副材
    );
    隆鼻.position.set(0, 0.21 * k, 0.375 * k);
    隆鼻.rotation.x = -0.14;
    const 鼻头 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 12, 10), 岩体副材);
    鼻头.scale.set(1.25, 0.85, 1.0);
    鼻头.position.set(0, 0.14 * k, 0.405 * k);
    this.头枢.add(隆鼻, 鼻头);
    for (const sx of [-1, 1]) {
      const 鼻翼 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * k, 10, 8), 岩体副材);
      鼻翼.position.set(sx * 0.056 * k, 0.13 * k, 0.385 * k);
      this.头枢.add(鼻翼);
    }

    const 上唇 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.11 * k, 0.052 * k, 0.365 * k),
          new THREE.Vector3(0, 0.068 * k, 0.395 * k),
          new THREE.Vector3(0.11 * k, 0.052 * k, 0.365 * k),
        ],
        0.018 * k,
        0.018 * k,
        12,
        8,
        (u) => 0.75 + Math.sin(u * Math.PI) * 0.55
      ),
      深岩骨节材
    );
    const 下唇 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.088 * k, 0.022 * k, 0.355 * k),
          new THREE.Vector3(0, 0.018 * k, 0.382 * k),
          new THREE.Vector3(0.088 * k, 0.022 * k, 0.355 * k),
        ],
        0.016 * k,
        0.016 * k,
        10,
        8,
        (u) => 0.75 + Math.sin(u * Math.PI) * 0.55
      ),
      深岩骨节材
    );
    this.头枢.add(上唇, 下唇);

    // 佛像/古力士般的长垂耳
    for (const sx of [-1, 1]) {
      const 耳轮 = new THREE.Mesh(new THREE.CapsuleGeometry(0.065 * k, 0.16 * k, 4, 8), 岩体副材);
      耳轮.position.set(sx * 0.40 * k, 0.18 * k, 0.01 * k);
      const 耳垂珠 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 10, 8), 岩体副材);
      耳垂珠.position.set(sx * 0.40 * k, 0.06 * k, 0.02 * k);
      this.头枢.add(耳轮, 耳垂珠);
    }

    // 威严半阖金瞳 + 可眨/微眯弧面眼睑
    for (const sx of [-1, 1]) {
      const 眼窝 = new THREE.Mesh(new THREE.SphereGeometry(0.075 * k, 12, 10), 深岩骨节材);
      眼窝.scale.set(1.2, 0.72, 0.45);
      眼窝.position.set(sx * 0.135 * k, 0.24 * k, 0.35 * k);
      const 金瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 12, 10), 圣瞳金光材);
      金瞳.scale.set(1.15, 0.65, 0.50);
      金瞳.position.set(sx * 0.135 * k, 0.24 * k, 0.372 * k);
      const 眼睑 = new THREE.Mesh(
        创建圆角方体几何(0.136 * k, 0.056 * k, 0.054 * k, 0.022 * k, 4, 2),
        岩体副材
      );
      眼睑.position.set(sx * 0.135 * k, 0.268 * k, 0.376 * k);
      this.头枢.add(眼窝, 金瞳, 眼睑);
      if (sx < 0) this.左眼睑 = 眼睑;
      else this.右眼睑 = 眼睑;
    }

    // 标志性相扑发鬓 + 头顶金绳大银杏髻 (Oicho-mage)
    const 鬓发套 = new THREE.Mesh(
      new THREE.SphereGeometry(0.382 * k, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      相扑发髻材
    );
    鬓发套.scale.set(1.06, 0.96, 1.04);
    鬓发套.position.set(0, 0.27 * k, -0.02 * k);
    this.头枢.add(鬓发套);

    const 后脑发束 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.14 * k, 0.30 * k, 10), 相扑发髻材);
    后脑发束.rotation.x = 0.45;
    后脑发束.position.set(0, 0.48 * k, -0.14 * k);
    this.头枢.add(后脑发束);

    const 发髻金扎 = new THREE.Mesh(new THREE.TorusGeometry(0.115 * k, 0.028 * k, 8, 16), 圣金材);
    发髻金扎.rotation.x = Math.PI / 2;
    发髻金扎.position.set(0, 0.61 * k, -0.04 * k);
    this.头枢.add(发髻金扎);

    // 向前折卧展开的大银杏扇形髻
    const 银杏扇 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.09 * k, 0.08 * k, 12), 相扑发髻材);
    银杏扇.rotation.x = 0.12;
    银杏扇.scale.set(1.25, 1.0, 1.38);
    银杏扇.position.set(0, 0.65 * k, 0.11 * k);
    银杏扇.castShadow = true;
    this.头枢.add(银杏扇);

    // ========================================================
    // 四、真实肌肉手臂骨骼链（三角肌+二头/三头肌+前臂肌+五指巨掌）
    // ========================================================
    const 上臂长 = 0.62 * k;
    const 前臂长 = 0.56 * k;

    const 上臂肌几何 = 创建肌肉体块几何(
      上臂长,
      [0.24 * k, 0.21 * k],
      [0.24 * k, 0.22 * k],
      (u, sA, cA) => {
        const 峰 = Math.sin(u * Math.PI);
        const 二头鼓 = cA > 0 ? Math.exp(-Math.pow((u - 0.50) / 0.26, 2)) * cA * 0.24 : 0;
        const 三头鼓 = cA < 0 ? Math.exp(-Math.pow((u - 0.44) / 0.28, 2)) * (-cA) * 0.20 : 0;
        return {
          rxMul: 0.92 + 峰 * 0.22 + Math.abs(sA) * 0.06,
          rzMul: 0.92 + 二头鼓 + 三头鼓,
          shade: 0.96 + (二头鼓 + 三头鼓) * 0.45 - Math.abs(sA) * 0.08,
        };
      }
    );

    const 前臂肌几何 = 创建肌肉体块几何(
      前臂长,
      [0.23 * k, 0.16 * k],
      [0.22 * k, 0.15 * k],
      (u, sA, cA) => {
        const 上段鼓 = Math.exp(-Math.pow((u - 0.26) / 0.22, 2)) * 0.24;
        return {
          rxMul: 0.94 + 上段鼓 + Math.abs(sA) * 0.05,
          rzMul: 0.94 + 上段鼓 + (cA > 0 ? 0.06 : 0),
          shade: 0.98 + 上段鼓 * 0.35,
        };
      }
    );

    // 手掌局部坐标系以掌心朝 +Z、掌背朝 -Z 构造，大拇指位于身体外侧(sx * 0.145 * k)
    const 建五指石掌 = (符号: number): 五指石掌 => {
      const 掌枢 = new THREE.Group();
      const 掌骨 = new THREE.Mesh(
        创建圆角方体几何(0.285 * k, 0.245 * k, 0.135 * k, 0.045 * k, 5, 3),
        岩肌主材
      );
      掌骨.position.set(0, -0.12 * k, 0);
      掌骨.castShadow = true;
      掌枢.add(掌骨);

      // 掌心大鱼际垫 + 掌背指节骨棱（强化正反面辨识）
      const 鱼际垫 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 12, 10), 岩体副材);
      鱼际垫.scale.set(0.85, 1.25, 0.65);
      鱼际垫.position.set(符号 * 0.08 * k, -0.13 * k, 0.048 * k);
      掌枢.add(鱼际垫);

      const 掌背骨棱 = new THREE.Mesh(
        创建圆角方体几何(0.245 * k, 0.060 * k, 0.050 * k, 0.020 * k, 4, 2),
        深岩骨节材
      );
      掌背骨棱.position.set(0, -0.21 * k, -0.055 * k);
      掌枢.add(掌背骨棱);

      const 指长比 = [0.96, 1.08, 1.0, 0.82];
      const 四指: { 基枢: THREE.Group; 中枢: THREE.Group }[] = [];
      for (let i = 0; i < 4; i++) {
        // i=0 食指(靠近外侧拇指), i=3 小指(靠近内侧)
        const fx = 符号 * (0.095 - i * 0.064) * k;
        const lenScale = 指长比[i];
        const radScale = i === 3 ? 0.86 : 1.0;
        const 基枢 = new THREE.Group();
        基枢.position.set(fx, -0.23 * k, 0.01 * k);
        const 近节 = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.028 * radScale * k, 0.075 * lenScale * k, 4, 8),
          深岩骨节材
        );
        近节.position.y = -0.05 * lenScale * k;
        基枢.add(近节);

        const 中枢 = new THREE.Group();
        中枢.position.y = -0.105 * lenScale * k;
        const 远节 = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.024 * radScale * k, 0.070 * lenScale * k, 4, 8),
          岩体副材
        );
        远节.position.y = -0.045 * lenScale * k;
        中枢.add(远节);

        基枢.add(中枢);
        掌枢.add(基枢);
        四指.push({ 基枢, 中枢 });
      }

      const 拇基 = new THREE.Group();
      拇基.position.set(符号 * 0.145 * k, -0.09 * k, 0.038 * k);
      拇基.rotation.z = 符号 * 0.48;
      拇基.rotation.x = -0.24;
      const 拇近 = new THREE.Mesh(new THREE.CapsuleGeometry(0.033 * k, 0.065 * k, 4, 8), 深岩骨节材);
      拇近.position.y = -0.045 * k;
      拇基.add(拇近);

      const 拇末 = new THREE.Group();
      拇末.position.y = -0.095 * k;
      const 拇远 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * k, 0.055 * k, 4, 8), 岩体副材);
      拇远.position.y = -0.04 * k;
      拇末.add(拇远);
      拇基.add(拇末);
      掌枢.add(拇基);

      return { 掌枢, 四指, 拇指: { 基枢: 拇基, 末枢: 拇末 } };
    };

    const 建石臂 = (sx: number): 石像臂链 => {
      const 肩枢 = new THREE.Group();
      肩枢.position.set(sx * 0.92 * k, 0.30 * k, -0.02 * k);
      this.胸廓骨.add(肩枢);

      // 三角肌护肩（圆厚肩球+前中后三束轮廓）
      const 三角肌 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 16, 12), 岩肌主材);
      三角肌.scale.set(1.06, 1.10, 1.02);
      三角肌.castShadow = true;
      肩枢.add(三角肌);

      // 金色肩甲嵌环
      const 肩金边 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.024 * k, 8, 18), 圣金材);
      肩金边.rotation.y = Math.PI / 2;
      肩金边.position.set(-sx * 0.14 * k, -0.04 * k, 0);
      肩枢.add(肩金边);

      const 上臂枢 = new THREE.Group();
      const 上臂肉 = new THREE.Mesh(上臂肌几何, 岩肌主材);
      上臂肉.castShadow = true;
      上臂枢.add(上臂肉);
      肩枢.add(上臂枢);

      const 肘枢 = new THREE.Group();
      肘枢.position.set(0, -上臂长, 0);
      const 肘节石 = new THREE.Mesh(new THREE.SphereGeometry(0.21 * k, 12, 10), 深岩骨节材);
      肘枢.add(肘节石);
      上臂枢.add(肘枢);

      const 前臂肉 = new THREE.Mesh(前臂肌几何, 岩肌主材);
      前臂肉.castShadow = true;
      肘枢.add(前臂肉);

      // 古代圣金护腕环
      const 护腕环 = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * k, 0.17 * k, 0.12 * k, 14), 圣金材);
      护腕环.position.y = -前臂长 + 0.08 * k;
      肘枢.add(护腕环);

      const 腕枢 = new THREE.Group();
      腕枢.position.set(0, -前臂长, 0);
      肘枢.add(腕枢);

      const 手掌 = 建五指石掌(sx);
      腕枢.add(手掌.掌枢);

      return { 肩枢, 三角肌, 上臂枢, 肘枢, 腕枢, 手掌 };
    };

    this.左臂 = 建石臂(-1);
    this.右臂 = 建石臂(1);

    // ========================================================
    // 五、真实肌肉粗壮下肢骨骼链（股四头肌+膝盖骨+腓肠肌+五趾宽大石足）
    // ========================================================
    const 大腿长 = 0.54 * k;
    const 小腿长 = 0.48 * k;

    const 大腿肌几何 = 创建肌肉体块几何(
      大腿长,
      [0.32 * k, 0.23 * k],
      [0.32 * k, 0.22 * k],
      (u, sA, cA) => {
        const 股四头 = cA > 0 ? Math.exp(-Math.pow((u - 0.45) / 0.30, 2)) * cA * 0.24 : 0;
        const 外展 = Math.abs(sA) * Math.exp(-Math.pow((u - 0.42) / 0.32, 2)) * 0.16;
        return {
          rxMul: 0.96 + 外展,
          rzMul: 0.96 + 股四头,
          shade: 0.96 + 股四头 * 0.45,
        };
      }
    );

    const 小腿肌几何 = 创建肌肉体块几何(
      小腿长,
      [0.22 * k, 0.15 * k],
      [0.22 * k, 0.15 * k],
      (u, _sA, cA) => {
        const 腓肠鼓 = cA < 0 ? Math.exp(-Math.pow((u - 0.34) / 0.22, 2)) * (-cA) * 0.38 : 0;
        return {
          rxMul: 0.96 + Math.exp(-Math.pow((u - 0.35) / 0.24, 2)) * 0.14,
          rzMul: 0.95 + 腓肠鼓,
          shade: 0.96 + 腓肠鼓 * 0.35,
        };
      }
    );

    const 建石腿 = (sx: number): 石像腿链 => {
      const 髋枢 = new THREE.Group();
      髋枢.position.set(sx * 0.44 * k, 髋高 + 0.04 * k, 0);
      this.总枢.add(髋枢);

      const 髋球 = new THREE.Mesh(new THREE.SphereGeometry(0.28 * k, 12, 10), 深岩骨节材);
      髋枢.add(髋球);

      const 大腿肉 = new THREE.Mesh(大腿肌几何, 岩肌主材);
      大腿肉.castShadow = true;
      髋枢.add(大腿肉);

      const 膝枢 = new THREE.Group();
      膝枢.position.set(0, -大腿长, 0);
      const 膝骨 = new THREE.Mesh(new THREE.SphereGeometry(0.21 * k, 12, 10), 深岩骨节材);
      const 髌骨盖 = new THREE.Mesh(
        创建圆角方体几何(0.19 * k, 0.17 * k, 0.11 * k, 0.045 * k, 5, 3),
        岩体副材
      );
      髌骨盖.position.set(0, 0.02 * k, 0.18 * k);
      const 膝钉 = new THREE.Mesh(new THREE.OctahedronGeometry(0.045 * k, 0), 圣金材);
      膝钉.position.set(0, 0.02 * k, 0.23 * k);
      膝枢.add(膝骨, 髌骨盖, 膝钉);
      髋枢.add(膝枢);

      const 小腿肉 = new THREE.Mesh(小腿肌几何, 岩肌主材);
      小腿肉.castShadow = true;
      膝枢.add(小腿肉);

      const 踝金环 = new THREE.Mesh(new THREE.TorusGeometry(0.17 * k, 0.025 * k, 8, 16), 圣金材);
      踝金环.rotation.x = Math.PI / 2;
      踝金环.position.y = -小腿长 + 0.08 * k;
      膝枢.add(踝金环);

      const 踝枢 = new THREE.Group();
      踝枢.position.set(0, -小腿长, 0);
      膝枢.add(踝枢);

      // 宽大五趾圆雕石足掌（圆角梯足 + 足弓护甲 + 五颗圆雕石趾）
      const 足掌 = new THREE.Mesh(
        创建圆角方体几何(0.36 * k, 0.145 * k, 0.50 * k, 0.052 * k, 5, 3),
        深岩骨节材
      );
      足掌.position.set(0, -0.02 * k, 0.10 * k);
      足掌.castShadow = true;
      足掌.receiveShadow = true;
      踝枢.add(足掌);

      const 足背石甲 = new THREE.Mesh(
        创建圆角方体几何(0.25 * k, 0.08 * k, 0.28 * k, 0.032 * k, 4, 2),
        岩体副材
      );
      足背石甲.position.set(0, 0.048 * k, 0.12 * k);
      足背石甲.rotation.x = 0.16;
      踝枢.add(足背石甲);

      for (let tIdx = 0; tIdx < 5; tIdx++) {
        const tx = (-0.13 + tIdx * 0.065) * k;
        const 趾 = new THREE.Mesh(new THREE.SphereGeometry(0.050 * k, 10, 8), 岩体副材);
        趾.scale.set(0.95, 0.85, 1.38);
        趾.position.set(tx, -0.03 * k, 0.36 * k);
        踝枢.add(趾);
      }

      return { 髋枢, 膝枢, 踝枢 };
    };

    this.左腿 = 建石腿(-1);
    this.右腿 = 建石腿(1);

    // 尾气挂点
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.9 * k, -0.8 * k);
    this.总枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];
  }

  private 应用手指姿态(手掌: 五指石掌, 张开度: number, 符号: number) {
    // 0 = 握拳, 0.36 = 威严微曲, 1.0 = 五指大张铁掌推山
    const 弯角 = (1 - 张开度) * 1.15;
    for (let i = 0; i < 手掌.四指.length; i++) {
      const f = 手掌.四指[i];
      f.基枢.rotation.x = -弯角 * 0.95;
      f.基枢.rotation.z = 符号 * (1.5 - i) * (张开度 - 0.25) * 0.13;
      f.中枢.rotation.x = -弯角 * 1.10;
    }
    手掌.拇指.基枢.rotation.x = -0.24 - 弯角 * 0.35;
    手掌.拇指.基枢.rotation.y = 符号 * 弯角 * 0.46;
    手掌.拇指.末枢.rotation.z = -符号 * 弯角 * 0.72;
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 步幅 = Number(this.参数.威严步幅) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是加速 = this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速';
    const 是急停 = this.当前动作 === '急停';
    const 是眩晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是飞天 = this.当前动作 === '滞空' || !!环境?.是否腾空;
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是攻 = 是左攻 || 是右攻 || 是普攻 || 是特攻;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是复活 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';

    const 走跑中 =
      (Math.abs(惯.有效速度) > 0.6 || 是行走 || 是倒车 || 是转弯 || 是加速) &&
      !是待机 && !是急停 && !是眩晕 && !是失控 && !是嘲讽 && !是笑话 && !是跳舞 && !是庆祝 && !是飞天 && !是攻 && !是吟唱 && !是复活 && !是死亡;

    // 缓慢沉凝的巨人步频（绝不仓促）
    const 目标频 = 走跑中 ? (是倒车 ? 2.5 : 是加速 ? 3.9 : 2.95) * 步幅 : 1.15;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-6 * dt));
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    // 缓慢眨眼（庄严沉稳目光）
    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼余时 = 0.22;
      this.眨眼计时 = 3.2 + ((Math.sin(时间 * 1.3) + 1) * 0.5) * 2.5;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 眨 = this.眨眼余时 > 0 ? Math.sin((this.眨眼余时 / 0.22) * Math.PI) : 0;
    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.85) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 睑下压 = 是死亡 ? Math.min(1, 0.18 + 亡态.倒 * 0.82) : 是吟唱 ? 0.85 : 眨 * 0.9;
    this.左眼睑.position.y = (0.268 - 睑下压 * 0.028) * k;
    this.右眼睑.position.y = (0.268 - 睑下压 * 0.028) * k;

    // 1. 目标动作姿态初始化（稳重相扑扎马基础站姿）
    let 目盆X = 0;
    let 目盆Y = 0;
    let 目盆Z = 0;
    let 目盆旋X = 0.04;
    let 目盆旋Y = 0;
    let 目盆旋Z = 0;
    let 目腰旋X = 0.03;
    let 目腰旋Y = 0;
    let 目腰旋Z = 0;
    let 目胸旋X = 0.03;
    let 目胸旋Y = 0;
    let 目胸旋Z = 0;
    let 目颈旋X = -0.02;
    let 目头旋X = 0.04;
    let 目头旋Y = 0;
    let 目头旋Z = 0;

    let 目左肩X = 0.06;
    let 目左肩Y = 0;
    let 目左肩Z = -0.26;
    let 目左肘X = -0.32;
    let 目左腕X = 0;
    let 目左腕Y = 0.82;
    let 目左腕Z = 0;
    let 目左掌张 = 0.36;

    let 目右肩X = 0.06;
    let 目右肩Y = 0;
    let 目右肩Z = 0.26;
    let 目右肘X = -0.32;
    let 目右腕X = 0;
    let 目右腕Y = -0.82;
    let 目右腕Z = 0;
    let 目右掌张 = 0.36;

    let 目左髋X = -0.22;
    let 目左髋Y = 0.34;
    let 目左髋Z = -0.18;
    let 目左膝X = 0.42;
    let 目左踝X = -0.20;
    let 目左踝Z = 0.14;

    let 目右髋X = -0.22;
    let 目右髋Y = -0.34;
    let 目右髋Z = 0.18;
    let 目右膝X = 0.42;
    let 目右踝X = -0.20;
    let 目右踝Z = -0.14;

    if (是死亡) {
      // 巨人非循环倒地：从待机威严微蹲站姿平滑过渡 -> 踉跄屈膝 -> 后仰轰然倒地 -> 砸地沉震止动
      const d = 亡态.终倒;
      目盆Y = (-0.04 * (1 - d) - 0.18 * 亡态.蓄 - 0.58 * d + 0.06 * 亡态.弹) * k;
      目盆旋X = 0.04 + 0.16 * 亡态.蓄 - 1.29 * d;
      目腰旋X = 0.03 * (1 - d) + 0.12 * 亡态.蓄 - 0.15 * d;
      目胸旋X = 0.02 * (1 - d) + 0.10 * 亡态.蓄 - 0.12 * d;
      目头旋X = 0.05 * (1 - d) + 0.15 * d;
      目左肩X = 0.06 + 0.25 * 亡态.蓄;
      目右肩X = 0.06 + 0.25 * 亡态.蓄;
      目左肩Z = -0.28 - 0.67 * d;
      目右肩Z = 0.28 + 0.67 * d;
      目左髋X = -0.22 - 0.36 * 亡态.蓄 - 0.53 * d;
      目左膝X = 0.42 + 0.68 * 亡态.蓄 + 1.03 * d;
      目左踝X = -0.24 + 0.34 * d;
      目右髋X = -0.22 - 0.36 * 亡态.蓄 - 0.53 * d;
      目右膝X = 0.42 + 0.68 * 亡态.蓄 + 1.03 * d;
      目右踝X = -0.24 + 0.34 * d;
    } else if (是复活) {
      // 重磅神山入场：高空重坠 -> 砸地深蹲双拳顿地 -> 震地起身展臂咆哮，稳落待机
      const 复相 = 环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2);
      if (复相 < 0.34) {
        const 落 = Math.pow(1 - 复相 / 0.34, 2);
        目盆Y = (1.65 * 落 - 0.16 * (1 - 落)) * k;
        目盆旋X = 0.04;
        目腰旋X = -0.08 * 落;
        目胸旋X = -0.08 * 落;
        目左肩X = -0.68 * 落;
        目右肩X = -0.68 * 落;
        目左肩Z = -0.34 - 0.65 * 落;
        目右肩Z = 0.34 + 0.65 * 落;
        目左肘X = -0.45;
        目右肘X = -0.45;
        目左髋X = -0.42;
        目左膝X = 0.85;
        目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
        目右髋X = -0.42;
        目右膝X = 0.85;
        目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
      } else if (复相 < 0.56) {
        const 蹲 = Math.sin(((复相 - 0.34) / 0.22) * Math.PI);
        目盆Y = (-0.16 - 0.32 * 蹲) * k;
        目盆旋X = 0.04 + 0.14 * 蹲;
        目腰旋X = 0.28 * 蹲;
        目胸旋X = 0.24 * 蹲;
        目头旋X = 0.32 * 蹲;
        目左肩X = -0.58 * 蹲;
        目右肩X = -0.58 * 蹲;
        目左肩Z = -0.46;
        目右肩Z = 0.46;
        目左肘X = -0.52;
        目右肘X = -0.52;
        目左掌张 = 0.92;
        目右掌张 = 0.92;
        目左髋X = -0.22 - 0.56 * 蹲;
        目左膝X = 0.42 + 0.96 * 蹲;
        目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
        目右髋X = -0.22 - 0.56 * 蹲;
        目右膝X = 0.42 + 0.96 * 蹲;
        目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
      } else {
        const 归 = 平滑阶跃(0.56, 1.0, 复相);
        const 展 = Math.sin(((复相 - 0.56) / 0.44) * Math.PI);
        目盆Y = (-0.16 * (1 - 归) - 0.04 * 归) * k;
        目腰旋X = 0.03 * 归 - 0.14 * 展;
        目胸旋X = 0.02 * 归 - 0.14 * 展;
        目头旋X = 0.05 * 归 - 0.22 * 展;
        目左肩Z = -0.46 * (1 - 归) - 0.28 * 归 - 0.32 * 展;
        目右肩Z = 0.46 * (1 - 归) + 0.28 * 归 + 0.32 * 展;
        目左肘X = -0.52 * (1 - 归) - 0.32 * 归;
        目右肘X = -0.52 * (1 - 归) - 0.32 * 归;
        目左掌张 = 0.36 + 0.54 * 展;
        目右掌张 = 0.36 + 0.54 * 展;
        目左髋X = -0.22;
        目左膝X = 0.42;
        目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
        目右髋X = -0.22;
        目右膝X = 0.42;
        目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
      }
    } else if (是吟唱) {
      // 圣石合掌祈祷：双掌合十胸前，微低首，缓慢神圣浮息
      const 圣息 = Math.sin(t * 1.4);
      目盆Y = (-0.06 + 圣息 * 0.03) * k;
      目腰旋X = 0.06;
      目胸旋X = 0.08;
      目头旋X = 0.20;
      目左肩X = -1.05;
      目左肩Y = 0.42;
      目左肩Z = 0.22;
      目左肘X = -1.18;
      目左腕Y = 1.15;
      目左腕Z = 0.36;
      目左掌张 = 0.92;
      目右肩X = -1.05;
      目右肩Y = -0.42;
      目右肩Z = -0.22;
      目右肘X = -1.18;
      目右腕Y = -1.15;
      目右腕Z = -0.36;
      目右掌张 = 0.92;
    } else if (是攻) {
      // 相扑“突张”：先沉蓄蓄势，随后重沉双掌/单掌推山重击
      const 相 = (t % 0.92) / 0.92;
      const 蓄 = 相 < 0.30 ? 相 / 0.30 : Math.max(0, 1 - (相 - 0.30) / 0.12);
      const 推 = 相 >= 0.30 && 相 < 0.68 ? Math.sin(((相 - 0.30) / 0.38) * Math.PI) : 0;
      if (是特攻) {
        // 特殊攻击：沉蹲举双拳高跃 -> 重拳合砸地面震波
        const 跃相 = (t % 1.05) / 1.05;
        const 蹲蓄 = 跃相 < 0.28 ? Math.sin((跃相 / 0.28) * Math.PI * 0.5) : 0;
        const 高跃 = 跃相 >= 0.28 && 跃相 < 0.62 ? Math.sin(((跃相 - 0.28) / 0.34) * Math.PI) : 0;
        const 砸震 = 跃相 >= 0.58 && 跃相 < 0.84 ? Math.sin(((跃相 - 0.58) / 0.26) * Math.PI) : 0;
        目盆Y = (-0.26 * 蹲蓄 + 0.58 * 高跃 - 0.28 * 砸震 - 0.04) * k;
        目盆Z = (0.28 * 高跃 + 0.16 * 砸震) * k;
        目盆旋X = 0.16 * 蹲蓄 - 0.14 * 高跃 + 0.28 * 砸震;
        目腰旋X = 0.24 * 蹲蓄 - 0.18 * 高跃 + 0.34 * 砸震;
        目胸旋X = 0.22 * 蹲蓄 - 0.16 * 高跃 + 0.30 * 砸震;
        目头旋X = 0.18 * 蹲蓄 - 0.24 * 高跃 + 0.26 * 砸震;
        目左肩X = -0.35 * 蹲蓄 - 2.35 * 高跃 + 0.42 * 砸震;
        目右肩X = -0.35 * 蹲蓄 - 2.35 * 高跃 + 0.42 * 砸震;
        目左肩Z = -0.45 - 0.38 * 高跃;
        目右肩Z = 0.45 + 0.38 * 高跃;
        目左肘X = -0.75 * 蹲蓄 - 0.22 * 高跃 - 0.38 * 砸震;
        目右肘X = -0.75 * 蹲蓄 - 0.22 * 高跃 - 0.38 * 砸震;
        目左掌张 = 0.12;
        目右掌张 = 0.12;
        目左髋X = -0.22 - 0.48 * 蹲蓄 + 0.14 * 高跃 - 0.45 * 砸震;
        目左膝X = 0.42 + 0.84 * 蹲蓄 + 0.18 * 高跃 + 0.80 * 砸震;
        目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
        目右髋X = -0.22 - 0.48 * 蹲蓄 + 0.14 * 高跃 - 0.45 * 砸震;
        目右膝X = 0.42 + 0.84 * 蹲蓄 + 0.18 * 高跃 + 0.80 * 砸震;
        目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
      } else if (是普攻) {
        // 普通攻击：沉肩蓄势高举右拳 -> 爆发单拳向前猛砸地震击
        const 砸相 = (t % 0.82) / 0.82;
        let 蓄 = 0;
        let 砸 = 0;
        if (砸相 < 0.28) {
          蓄 = Math.pow(Math.sin((砸相 / 0.28) * Math.PI * 0.5), 1.3);
        } else if (砸相 < 0.41) {
          const p = (砸相 - 0.28) / 0.13;
          砸 = 1 - Math.pow(1 - p, 3);
          蓄 = Math.max(0, 1 - p * 3.2);
        } else if (砸相 < 0.58) {
          砸 = 1 - ((砸相 - 0.41) / 0.17) * 0.08;
        } else {
          const r = (砸相 - 0.58) / 0.42;
          砸 = 0.92 * Math.pow(1 - r, 2.2);
        }
        const 震 = 砸相 >= 0.39 && 砸相 < 0.58 ? Math.sin(t * 72) * 0.05 : 0;

        目盆Y = (-0.12 * 蓄 - 0.16 * 砸 - 0.02 * Math.abs(震)) * k;
        目盆Z = (-0.12 * 蓄 + 0.38 * 砸) * k;
        目盆旋X = 0.04 + 0.06 * 蓄 + 0.32 * 砸 + 震;
        目盆旋Y = 0.34 * 蓄 - 0.36 * 砸;
        目盆旋Z = 0.10 * 蓄 - 0.18 * 砸;
        目腰旋X = 0.03 - 0.14 * 蓄 + 0.38 * 砸;
        目腰旋Y = 0.24 * 蓄 - 0.26 * 砸;
        目胸旋X = 0.03 - 0.16 * 蓄 + 0.34 * 砸;
        目胸旋Y = 0.28 * 蓄 - 0.30 * 砸;
        目胸旋Z = 0.08 * 蓄 - 0.12 * 砸;
        目头旋X = 0.04 - 0.16 * 蓄 + 0.14 * 砸;
        目头旋Y = -0.26 * 蓄 + 0.32 * 砸;

        目右肩X = 0.06 - 2.45 * 蓄 - 1.38 * 砸;
        目右肩Y = -0.28 * 蓄 + 0.32 * 砸;
        目右肩Z = 0.26 + 0.22 * 蓄 - 0.10 * 砸;
        目右肘X = -0.32 - 0.98 * 蓄 + 0.18 * 砸;
        目右腕X = 0.14 * 砸;
        目右腕Y = -0.82 * (1 - 砸) - 0.12 * 砸;
        目右掌张 = 0.36 * (1 - Math.max(蓄, 砸)) + 0.04 * Math.max(蓄, 砸);

        目左肩X = 0.06 - 0.52 * 蓄 + 0.48 * 砸;
        目左肩Z = -0.26 - 0.26 * 蓄 - 0.36 * 砸;
        目左肘X = -0.32 - 0.58 * 蓄 - 0.42 * 砸;
        目左掌张 = 0.45 + 0.30 * 砸;

        目左髋X = -0.22 - 0.24 * 蓄 - 0.62 * 砸;
        目左膝X = 0.42 + 0.44 * 蓄 + 1.12 * 砸;
        目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
        目右髋X = -0.22 - 0.18 * 蓄 - 0.14 * 砸;
        目右膝X = 0.42 + 0.32 * 蓄 + 0.96 * 砸;
        目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
      } else {
        // 左右攻击：沉腰相扑单掌暴发突张刺击
        const 突相 = (t % 0.72) / 0.72;
        let 蓄势 = 0;
        let 突刺 = 0;
        if (突相 < 0.30) {
          蓄势 = Math.pow(Math.sin((突相 / 0.30) * Math.PI * 0.5), 1.3);
        } else if (突相 < 0.43) {
          const p = (突相 - 0.30) / 0.13;
          突刺 = 1 - Math.pow(1 - p, 3);
          蓄势 = Math.max(0, 1 - p * 3.2);
        } else if (突相 < 0.57) {
          突刺 = 1 - ((突相 - 0.43) / 0.14) * 0.10;
        } else {
          const r = (突相 - 0.57) / 0.43;
          突刺 = 0.90 * Math.pow(1 - r, 2.2);
        }
        const 震 = 突相 >= 0.40 && 突相 < 0.57 ? Math.sin(t * 76) * 0.035 : 0;
        const 符号 = 是左攻 ? 1 : -1;

        目盆Y = (-0.14 * 蓄势 - 0.04 * 突刺) * k;
        目盆Z = (-0.14 * 蓄势 + 0.42 * 突刺) * k;
        目盆旋X = 0.04 - 0.12 * 蓄势 + 0.18 * 突刺;
        目盆旋Y = 符号 * (-0.48 * 蓄势 + 0.62 * 突刺);
        目盆旋Z = 符号 * (0.12 * 蓄势 - 0.16 * 突刺) + 震;
        目腰旋Y = 符号 * (-0.22 * 蓄势 + 0.32 * 突刺);
        目胸旋Y = 符号 * (-0.26 * 蓄势 + 0.36 * 突刺);
        目头旋Y = -符号 * (-0.28 * 蓄势 + 0.42 * 突刺);

        const 掌肩X = 0.46 * 蓄势 - 1.62 * 突刺;
        const 掌肩Z = 符号 * (-0.34 * 蓄势 - 0.16 * 突刺);
        const 掌肘X = -1.92 * 蓄势 - 0.06 * 突刺;
        const 护肩X = -0.82 * 蓄势 - 0.54 * 突刺;
        const 护肘X = -1.35 * 蓄势 - 1.55 * 突刺;

        if (符号 > 0) {
          目左肩X = 掌肩X;
          目左肩Z = -0.26 + 掌肩Z;
          目左肘X = 掌肘X;
          目左腕X = 0.92 * 突刺;
          目左腕Y = 0.82 * (1 - 突刺);
          目左掌张 = 0.95;
          目右肩X = 护肩X;
          目右肩Z = 0.26 - 0.14 * 蓄势;
          目右肘X = 护肘X;
        } else {
          目右肩X = 掌肩X;
          目右肩Z = 0.26 + 掌肩Z;
          目右肘X = 掌肘X;
          目右腕X = 0.92 * 突刺;
          目右腕Y = -0.82 * (1 - 突刺);
          目右掌张 = 0.95;
          目左肩X = 护肩X;
          目左肩Z = -0.26 + 0.14 * 蓄势;
          目左肘X = 护肘X;
        }

        const 顺步 = -0.22 - 0.36 * 蓄势 - 0.32 * 突刺;
        const 蹬步 = -0.22 - 0.38 * 蓄势 + 0.30 * 突刺;
        if (符号 > 0) {
          目右髋X = 顺步;
          目右膝X = 0.42 + 0.66 * 蓄势 + 0.52 * 突刺;
          目左髋X = 蹬步;
          目左膝X = 0.42 + 0.70 * 蓄势 + 0.06 * 突刺;
        } else {
          目左髋X = 顺步;
          目左膝X = 0.42 + 0.66 * 蓄势 + 0.52 * 突刺;
          目右髋X = 蹬步;
          目右膝X = 0.42 + 0.70 * 蓄势 + 0.06 * 突刺;
        }
        目左踝X = -(目盆旋X * 0.3 + 目左髋X + 目左膝X);
        目右踝X = -(目盆旋X * 0.3 + 目右髋X + 目右膝X);
      }
    } else if (是嘲讽 || 是跳舞 || 是庆祝 || 是笑话) {
      // 经典相扑“四股（Shiko）”神圣踏地：一手按膝，一腿沉稳高抬外展，重顿镇地
      const 周期 = (t * 0.55) % 2;
      const 是抬左 = 周期 < 1;
      const 单相 = 周期 % 1;
      const 高抬 = 单相 < 0.72 ? Math.sin((单相 / 0.72) * Math.PI) : 0;
      const 踩震 = 单相 >= 0.72 && 单相 < 0.88 ? Math.sin(((单相 - 0.72) / 0.16) * Math.PI) : 0;
      const 重偏 = 是抬左 ? 1 : -1;

      目盆X = 重偏 * 高抬 * 0.18 * k;
      目盆Y = (-0.10 - 踩震 * 0.10 + 高抬 * 0.04) * k;
      目盆旋Z = -重偏 * 高抬 * 0.14;
      目腰旋Z = 重偏 * 高抬 * 0.08;
      目胸旋Z = 重偏 * 高抬 * 0.06;

      目左肩X = -0.24;
      目左肩Z = -0.36;
      目左肘X = -0.45;
      目右肩X = -0.24;
      目右肩Z = 0.36;
      目右肘X = -0.45;

      if (是抬左) {
        目左髋X = -0.45 - 0.78 * 高抬;
        目左髋Y = 0.42 + 0.35 * 高抬;
        目左髋Z = -0.25 - 0.52 * 高抬;
        目左膝X = 0.72 + 0.55 * 高抬;
        目左踝X = -0.24;
        目右髋X = -0.32;
        目右膝X = 0.62;
        目右踝X = -(目右髋X + 目右膝X);
      } else {
        目右髋X = -0.45 - 0.78 * 高抬;
        目右髋Y = -0.42 - 0.35 * 高抬;
        目右髋Z = 0.25 + 0.52 * 高抬;
        目右膝X = 0.72 + 0.55 * 高抬;
        目右踝X = -0.24;
        目左髋X = -0.32;
        目左膝X = 0.62;
        目左踝X = -(目左髋X + 目左膝X);
      }
    } else if (是急停) {
      // 扎死稳重的相扑“立合”蹲防底盘
      目盆Y = -0.14 * k;
      目盆旋X = -0.14;
      目腰旋X = -0.06;
      目胸旋X = 0.12;
      目左肩X = -0.45;
      目左肩Z = -0.48;
      目右肩X = -0.45;
      目右肩Z = 0.48;
      目左髋X = -0.50;
      目左膝X = 0.90;
      目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
      目右髋X = -0.50;
      目右膝X = 0.90;
      目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
    } else if (是眩晕 || 是失控) {
      目盆旋Z = Math.sin(t * 2.6) * 0.16;
      目腰旋Z = Math.sin(t * 2.6 - 0.6) * 0.14;
      目胸旋Z = Math.sin(t * 2.6 - 1.1) * 0.14;
      目头旋Z = -Math.sin(t * 2.6) * 0.18;
      目左肩Z = -0.52;
      目右肩Z = 0.52;
    } else if (走跑中) {
      // 沉重、缓慢、骨盆重心左右转移的真实相扑步行力学
      const 相 = this.步态相;
      const s = Math.sin(相);
      const c = Math.cos(相);
      const 步幅角 = 是加速 ? 0.56 : 0.46;

      // 迈左腿(s>0)时重心压向右腿(+X)，迈右腿(s<0)时重心压向左腿(-X)
      const 重心横移 = s * 0.14 * k;
      const 双脚落地压 = -Math.pow(Math.abs(c), 1.6) * 0.08 * k;

      目盆X = 重心横移;
      目盆Y = (-0.06 + 双脚落地压) * k;
      目盆旋X = 0.08;
      目盆旋Y = -c * 0.16;
      目盆旋Z = -s * 0.10 - 惯.有效侧偏 * 0.18;

      // 脊柱逐节反向补偿，展现沉稳神山般的稳定头部
      目腰旋Y = c * 0.12;
      目腰旋Z = s * 0.06;
      目胸旋X = 0.06;
      目胸旋Y = c * 0.14;
      目胸旋Z = s * 0.05;
      目头旋Y = -c * 0.08;

      const 算重腿 = (单相: number, 符号: number) => {
        const ls = Math.sin(单相);
        const lc = Math.cos(单相);
        const 抬度 = Math.max(0, ls);
        const 迈度 = -lc;
        const 髋X = -0.22 - 迈度 * 步幅角 - 抬度 * 0.34;
        const 髋Z = 符号 * (0.20 + 抬度 * 0.18);
        const 膝X = 0.40 + 抬度 * 0.72 + Math.max(0, lc) * 0.18;
        const 接地度 = 平滑阶跃(0.18, -0.05, ls);
        const 踝平 = -(目盆旋X + 髋X + 膝X);
        const 踝悬 = 0.18 * 抬度;
        return { 髋X, 髋Z, 膝X, 踝X: 踝悬 * (1 - 接地度) + 踝平 * 接地度 };
      };

      const 左态 = 算重腿(相, -1);
      const 右态 = 算重腿(相 + Math.PI, 1);

      目左髋X = 左态.髋X;
      目左髋Z = 左态.髋Z;
      目左膝X = 左态.膝X;
      目左踝X = 左态.踝X;
      目右髋X = 右态.髋X;
      目右髋Z = 右态.髋Z;
      目右膝X = 右态.膝X;
      目右踝X = 右态.踝X;

      目左肩X = -c * 0.42 + 0.06;
      目左肩Z = -0.28 - 抬度补偿(s) * 0.06;
      目左肘X = -0.38 - Math.max(0, c) * 0.24;
      目右肩X = c * 0.42 + 0.06;
      目右肩Z = 0.28 + 抬度补偿(-s) * 0.06;
      目右肘X = -0.38 - Math.max(0, -c) * 0.24;
    } else {
      // 威严深呼吸待机：缓慢深沉，神山矗立
      const 深息 = Math.sin(t * 1.15);
      const 凝视 = Math.sin(t * 0.45) * 0.08;
      目盆Y = (-0.04 + 深息 * 0.022) * k;
      目腰旋X = 0.03 - 深息 * 0.015;
      目胸旋X = 0.02 - 深息 * 0.025;
      目头旋X = 0.05 + 深息 * 0.02;
      目头旋Y = 凝视;
      目左肩Z = -0.28 - 深息 * 0.03;
      目右肩Z = 0.28 + 深息 * 0.03;
      目左踝X = -(目盆旋X + 目左髋X + 目左膝X);
      目右踝X = -(目盆旋X + 目右髋X + 目右膝X);
    }

    if (是飞天) {
      目盆Y += (环境?.飞行高度 ?? 0.55) * k;
    }

    if (重创.激活) {
      目盆X += 重创.推向 * 0.24 * 重创.包络 * k;
      目盆旋Z += -重创.推向 * 0.24 * 重创.包络;
      目腰旋Z += 重创.推向 * 0.16 * 重创.震波;
      目胸旋Z += 重创.推向 * 0.18 * 重创.震波;
    }

    // 2. 低通重型惯性平滑（呈现沉重厚实的石像质量感）
    const 率 = 是死亡 ? 26 : 是攻 ? 28 : 是复活 ? 16 : 7.5;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    p.盆X = 混(p.盆X, 目盆X);
    p.盆Y = 混(p.盆Y, 目盆Y);
    p.盆Z = 混(p.盆Z, 目盆Z);
    p.盆旋X = 混(p.盆旋X, 目盆旋X);
    p.盆旋Y = 混(p.盆旋Y, 目盆旋Y);
    p.盆旋Z = 混(p.盆旋Z, 目盆旋Z);
    p.腰旋X = 混(p.腰旋X, 目腰旋X);
    p.腰旋Y = 混(p.腰旋Y, 目腰旋Y);
    p.腰旋Z = 混(p.腰旋Z, 目腰旋Z);
    p.胸旋X = 混(p.胸旋X, 目胸旋X);
    p.胸旋Y = 混(p.胸旋Y, 目胸旋Y);
    p.胸旋Z = 混(p.胸旋Z, 目胸旋Z);
    p.颈旋X = 混(p.颈旋X, 目颈旋X);
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.头旋Z = 混(p.头旋Z, 目头旋Z);

    p.左肩X = 混(p.左肩X, 目左肩X);
    p.左肩Y = 混(p.左肩Y, 目左肩Y);
    p.左肩Z = 混(p.左肩Z, 目左肩Z);
    p.左肘X = 混(p.左肘X, 目左肘X);
    p.左腕X = 混(p.左腕X, 目左腕X);
    p.左腕Y = 混(p.左腕Y, 目左腕Y);
    p.左腕Z = 混(p.左腕Z, 目左腕Z);
    p.左掌张 = 混(p.左掌张, 目左掌张);

    p.右肩X = 混(p.右肩X, 目右肩X);
    p.右肩Y = 混(p.右肩Y, 目右肩Y);
    p.右肩Z = 混(p.右肩Z, 目右肩Z);
    p.右肘X = 混(p.右肘X, 目右肘X);
    p.右腕X = 混(p.右腕X, 目右腕X);
    p.右腕Y = 混(p.右腕Y, 目右腕Y);
    p.右腕Z = 混(p.右腕Z, 目右腕Z);
    p.右掌张 = 混(p.右掌张, 目右掌张);

    p.左髋X = 混(p.左髋X, 目左髋X);
    p.左髋Y = 混(p.左髋Y, 目左髋Y);
    p.左髋Z = 混(p.左髋Z, 目左髋Z);
    p.左膝X = 混(p.左膝X, 目左膝X);
    p.左踝X = 混(p.左踝X, 目左踝X);
    p.左踝Z = 混(p.左踝Z, 目左踝Z);

    p.右髋X = 混(p.右髋X, 目右髋X);
    p.右髋Y = 混(p.右髋Y, 目右髋Y);
    p.右髋Z = 混(p.右髋Z, 目右髋Z);
    p.右膝X = 混(p.右膝X, 目右膝X);
    p.右踝X = 混(p.右踝X, 目右踝X);
    p.右踝Z = 混(p.右踝Z, 目右踝Z);

    // 3. 同步至真脊柱与四肢骨骼链
    const 髋高 = 1.02 * k;
    this.骨盆根骨.position.set(p.盆X, 髋高 + p.盆Y, p.盆Z);
    this.骨盆根骨.rotation.set(p.盆旋X, p.盆旋Y, p.盆旋Z);
    this.下腰骨.rotation.set(p.腰旋X, p.腰旋Y, p.腰旋Z);
    this.胸廓骨.rotation.set(p.胸旋X, p.胸旋Y, p.胸旋Z);
    this.颈枢.rotation.x = p.颈旋X;
    this.头枢.rotation.set(p.头旋X, p.头旋Y, p.头旋Z);

    this.左臂.肩枢.rotation.set(p.左肩X, p.左肩Y, p.左肩Z);
    this.左臂.肘枢.rotation.x = p.左肘X;
    this.左臂.腕枢.rotation.set(p.左腕X, p.左腕Y, p.左腕Z);
    this.应用手指姿态(this.左臂.手掌, p.左掌张, -1);

    this.右臂.肩枢.rotation.set(p.右肩X, p.右肩Y, p.右肩Z);
    this.右臂.肘枢.rotation.x = p.右肘X;
    this.右臂.腕枢.rotation.set(p.右腕X, p.右腕Y, p.右腕Z);
    this.应用手指姿态(this.右臂.手掌, p.右掌张, 1);

    // 腿枢跟随骨盆底高微动，使大腿根紧密衔接骨盆不脱臼
    this.左腿.髋枢.position.set(-0.44 * k + p.盆X * 0.55, 髋高 + 0.04 * k + p.盆Y, p.盆Z);
    this.右腿.髋枢.position.set(0.44 * k + p.盆X * 0.55, 髋高 + 0.04 * k + p.盆Y, p.盆Z);
    this.左腿.髋枢.rotation.set(p.左髋X, p.左髋Y, p.左髋Z);
    this.左腿.膝枢.rotation.x = p.左膝X;
    this.左腿.踝枢.rotation.set(p.左踝X, 0, p.左踝Z);

    this.右腿.髋枢.rotation.set(p.右髋X, p.右髋Y, p.右髋Z);
    this.右腿.膝枢.rotation.x = p.右膝X;
    this.右腿.踝枢.rotation.set(p.右踝X, 0, p.右踝Z);

    // 4. 神圣石轮弹簧随动自转 + 纸垂与兜裆惯性弹簧摆动 + 重砸微震体积感
    const 亡静 = 是死亡 ? Math.max(0, 1 - 亡态.倒) : 1;
    if (是死亡) {
      this.神环角 += dt * 0.22 * Math.max(0, 1 - 亡态.倒 * 1.15);
    } else {
      this.神环角 += dt * (是吟唱 ? 0.55 : 0.24);
    }
    const 环浮目 = (Math.sin(t * 1.15) * 0.035 + (走跑中 ? Math.cos(this.步态相 * 2) * 0.025 : 0)) * 亡静;
    const 环浮 = this.神环浮簧.步进(环浮目, dt);
    this.神环转盘.rotation.z = this.神环角;
    this.神环外枢.position.y = (0.46 + 环浮) * k;
    this.神环外枢.rotation.z = -惯.有效侧偏 * 0.18;

    const 垂摆目 = (Math.sin(t * 1.8) * 0.065 - Math.min(0.32, Math.abs(惯.有效速度) * 0.025)) * 亡静;
    const 垂摆 = this.纸垂摆簧.步进(垂摆目, dt);
    for (let i = 0; i < this.纸垂组.length; i++) {
      this.纸垂组[i].rotation.x = -0.14 + 垂摆 + Math.sin(t * 2.1 + i * 0.9) * 0.035 * 亡静;
      this.纸垂组[i].rotation.z = -惯.有效侧偏 * 0.22;
    }

    const 兜目 = Math.min(0, Math.min(p.左髋X, p.右髋X) * 0.52) - (走跑中 ? 0.08 : 0);
    const 兜摆 = this.兜裆摆簧.步进(兜目, dt);
    this.兜裆前布.rotation.x = 兜摆;
    this.兜裆前布.rotation.z = -惯.有效侧偏 * 0.20;

    // 呼吸与落地沉压体积弹感平滑
    let 目缩X = 1;
    let 目缩Y = 1;
    let 目缩Z = 1;
    if (重创.激活) {
      目缩X = 1 + 0.12 * 重创.扁压;
      目缩Y = 1 - 0.16 * 重创.扁压;
      目缩Z = 1 + 0.12 * 重创.扁压;
    } else if (!是死亡) {
      const 呼吸 = Math.sin(t * 1.15) * 0.015;
      目缩X = 1 + 呼吸 * 0.6;
      目缩Y = 1 - 呼吸 * 0.4;
      目缩Z = 1 + 呼吸 * 0.6;
    }
    this.体缩平.步进应用(this.总枢, 目缩X, 目缩Y, 目缩Z, 11, dt);
  }
}

function 抬度补偿(v: number): number {
  return Math.max(0, v);
}
