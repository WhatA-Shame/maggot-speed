import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  _临时模型四元数,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存史莱姆纹理: THREE.CanvasTexture | null = null;
function 获取史莱姆表皮纹理(): THREE.CanvasTexture {
  if (缓存史莱姆纹理) return 缓存史莱姆纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // 亮黄果冻软泥纵向渐变：顶透亮金黄，底浓稠蛋黄
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#fef08a');
  grad.addColorStop(0.28, '#fde047');
  grad.addColorStop(0.68, '#facc15');
  grad.addColorStop(1.0, '#eab308');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  // 纵横流动粘液波纹
  for (let i = 0; i < 28; i++) {
    const y = (i / 28) * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 251, 214, 0.34)' : 'rgba(202, 138, 4, 0.16)';
    ctx.lineWidth = 3 + (i % 3) * 1.5;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = y + Math.sin((x / 512) * Math.PI * 4 + i * 0.9) * 8;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // 湿润流光高光液斑（确定性伪随机分布）
  for (let i = 0; i < 72; i++) {
    const rx = (i * 173 + 29) % 512;
    const ry = (i * 257 + 61) % 512;
    const rw = 5 + (i % 6) * 2.2;
    const rh = 2.5 + (i % 4) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.52)' : 'rgba(254, 249, 195, 0.38)';
    ctx.beginPath();
    ctx.ellipse(rx, ry, rw, rh, (i % 5) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  缓存史莱姆纹理 = new THREE.CanvasTexture(canvas);
  缓存史莱姆纹理.wrapS = THREE.RepeatWrapping;
  缓存史莱姆纹理.wrapT = THREE.RepeatWrapping;
  缓存史莱姆纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存史莱姆纹理;
}

function 缝合环形法线(几何: THREE.BufferGeometry, 径向分段: number, 高度层数: number, 闭合顶极 = true) {
  几何.computeVertexNormals();
  const norm = 几何.getAttribute('normal') as THREE.BufferAttribute;
  const 每层 = 径向分段 + 1;
  for (let layer = 0; layer <= 高度层数; layer++) {
    const base = layer * 每层;
    if (闭合顶极 && layer === 0) {
      for (let j = 0; j <= 径向分段; j++) {
        norm.setXYZ(base + j, 0, 1, 0);
      }
      continue;
    }
    const i0 = base;
    const i1 = base + 径向分段;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      const inv = 1 / len;
      norm.setXYZ(i0, nx * inv, ny * inv, nz * inv);
      norm.setXYZ(i1, nx * inv, ny * inv, nz * inv);
    }
  }
  norm.needsUpdate = true;
}

export class 黄色史莱姆模型 extends 基类模型 {
  private 史莱姆组: THREE.Group = new THREE.Group();
  private 史莱姆体网格: THREE.Mesh | null = null;
  private readonly 外径分段 = 44;
  private readonly 外高度层 = 26;
  private 原始顶点: Float32Array = new Float32Array(0);
  private 原始法向: Float32Array = new Float32Array(0);
  private 原始UV: Float32Array = new Float32Array(0);
  private 顶点层比: Float32Array = new Float32Array(0);
  private 顶点圆角: Float32Array = new Float32Array(0);
  private 顶点接权: Float32Array = new Float32Array(0);

  private 内流液网格: THREE.Mesh | null = null;
  private readonly 内径分段 = 28;
  private readonly 内高度层 = 14;
  private 内流原顶: Float32Array = new Float32Array(0);
  private 内流层比: Float32Array = new Float32Array(0);
  private 内流圆角: Float32Array = new Float32Array(0);

  private 内脏核: THREE.Mesh | null = null;
  private 气泡列表: {
    mesh: THREE.Mesh;
    基准X: number;
    基准Y: number;
    基准Z: number;
    相位: number;
    飘速: number;
    半径: number;
    环流径: number;
  }[] = [];

  private 尾滴列表: {
    mesh: THREE.Mesh;
    延迟距: number;
    偏X: number;
    基半径: number;
    相位: number;
  }[] = [];

  private 垂胶丝列表: {
    组: THREE.Group;
    胶丝: THREE.Mesh;
    垂珠: THREE.Mesh;
    腰珠: THREE.Mesh | null;
    锚X: number;
    锚Z: number;
    径比: number;
    基础长: number;
    基础粗: number;
    相位: number;
  }[] = [];

  private 前脸组: THREE.Group = new THREE.Group();
  private 左眼组: THREE.Group = new THREE.Group();
  private 右眼组: THREE.Group = new THREE.Group();
  private 左瞳: THREE.Mesh | null = null;
  private 右瞳: THREE.Mesh | null = null;
  private 大嘴: THREE.Mesh | null = null;
  private 嘴唇圈: THREE.Mesh | null = null;
  private 口水丝列表: {
    组: THREE.Group;
    柱: THREE.Mesh;
    滴: THREE.Mesh;
    侧X: number;
    长倍率: number;
    相位: number;
  }[] = [];

  private 后裙挂架: THREE.Group = new THREE.Group();
  private 左裙挂点: THREE.Object3D = new THREE.Object3D();
  private 右裙挂点: THREE.Object3D = new THREE.Object3D();

  private 残影队列: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
    保存宽: number;
    保存长: number;
  }[] = [];
  private 残影采样计时 = 0;

  private 惯性 = new 角色惯性器();
  private 纵涌弹簧 = new 二阶惯性弹簧();
  private 压扁弹簧 = new 二阶惯性弹簧();
  private 前涌弹簧 = new 二阶惯性弹簧();
  private 头靠弹簧 = new 二阶惯性弹簧();
  private 垂坠弹簧 = new 二阶惯性弹簧();
  private 内核滞后X = 0;
  private 内核滞后Z = 0;
  private 滑波相 = 0;
  private 漂波相 = 0;
  private 液纹V = 0;

  private 轨迹环: { pos: THREE.Vector3; arc: number }[] = Array.from({ length: 88 }, () => ({
    pos: new THREE.Vector3(),
    arc: 0,
  }));
  private 轨迹头 = 0;
  private 轨迹总里程 = 0;
  private 轨迹已初始化 = false;
  private 轨迹跟随权 = 0;
  private readonly 轨迹采样距 = [0, 0.5, 1.0, 1.6, 2.3, 3.1, 4.0, 5.1];
  private 局部轨迹X = new Float32Array(8);
  private 局部轨迹Z = new Float32Array(8);

  private _当前世界坐标 = new THREE.Vector3();
  private _临时采样点 = new THREE.Vector3();
  private _临时逆模型四元数 = new THREE.Quaternion();
  private _临时前向向量 = new THREE.Vector3();
  private _临时后向向量 = new THREE.Vector3();

  constructor() {
    super('slime', '黄色史莱姆', '');
    this.参数 = { 粘稠弹跳: 1.0, 果冻体态: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      {键: '粘稠弹跳', 名称: '粘稠弹跳', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.05, 默认值: 1.0},
      {键: '果冻体态', 名称: '果冻体态', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0},
    ];
  }

  构建(): void {
    this.模型组.clear();
    this.尾气挂点组 = [];
    this.漂移触点组 = [];
    this.气泡列表 = [];
    this.尾滴列表 = [];
    this.垂胶丝列表 = [];
    this.口水丝列表 = [];
    this.残影队列 = [];

    this.史莱姆组 = new THREE.Group();
    this.前脸组 = new THREE.Group();
    this.左眼组 = new THREE.Group();
    this.右眼组 = new THREE.Group();
    this.后裙挂架 = new THREE.Group();
    this.左裙挂点 = new THREE.Object3D();
    this.右裙挂点 = new THREE.Object3D();
    this.模型组.add(this.史莱姆组);

    const 胖 = this.参数.果冻体态 || 1.0;

    // 1. 静置液滴 / 表面张力润湿弯月面外膜（44x26 闭合穹顶无破洞 + C1 顺滑接触角裙边 + 无缝法线）
    const 径向分段 = this.外径分段;
    const 高度层数 = this.外高度层;
    const 每层点数 = 径向分段 + 1;
    const 总点数 = (高度层数 + 1) * 每层点数;
    const positions = new Float32Array(总点数 * 3);
    const uvs = new Float32Array(总点数 * 2);
    const 层比数组 = new Float32Array(总点数);
    const 圆角数组 = new Float32Array(总点数);
    const 接权数组 = new Float32Array(总点数);
    const indices: number[] = [];

    let pPtr = 0;
    let uvPtr = 0;
    let idxPtr = 0;

    for (let layer = 0; layer <= 高度层数; layer++) {
      const v = layer / 高度层数; // 0=闭合穹顶极点, 0.86=表面张力贴地弯月面边缘, 1.0=底部封口
      let y = 0.015;
      let r = 0;
      let zShift = 0;
      let 接权 = 0;

      if (v <= 0.86) {
        const t = v / 0.86;
        const 穹角 = t * Math.PI * 0.5;
        // 顶部严格闭合到 r=0（消除老版本顶端开洞），中下段依表面张力外扩形成顺滑毛细弯月面
        const 穹弧 = Math.sin(穹角);
        const 润湿裙 = t > 0.58 ? Math.pow((t - 0.58) / 0.42, 2.15) * 0.36 * 胖 : 0;
        r = 1.08 * 胖 * Math.pow(穹弧, 0.86) + 润湿裙;
        // C1 光滑落地接触曲线：高度从 1.18 平缓切入地面 0.018，绝无生硬折角
        const 垂落比 = Math.pow(Math.max(0, Math.cos(穹角)), 0.88);
        const 弯月抬 = t > 0.78 ? Math.pow((1 - t) / 0.22, 1.4) * 0.015 : 0;
        y = 0.016 + 垂落比 * 1.16 * (0.9 + 0.1 * 胖) + 弯月抬;
        zShift = Math.sin(穹角) * 0.14 - (1 - t) * 0.05;
        接权 = Math.max(0, Math.min(1, (t - 0.38) / 0.48));
      } else {
        const tb = (v - 0.86) / 0.14;
        r = 1.44 * 胖 * (1.0 - tb);
        y = 0.015;
        zShift = 0.09 * (1.0 - tb);
        接权 = 1.0;
      }

      for (let j = 0; j <= 径向分段; j++) {
        const theta = (j / 径向分段) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const 后段 = Math.max(0, -cosT);
        // 流体黏滞拖尾：后端自然变窄变扁并平滑拉长成流线液尾
        const 后尖窄 = 后段 > 0 ? 1.0 - Math.pow(后段, 1.32) * 0.84 : 1.0;
        const 后扁压 = 后段 > 0 ? 1.0 - Math.pow(后段, 1.10) * 0.74 : 1.0;
        const 纵拉比 = cosT >= 0 ? 1.24 : 1.70 + Math.pow(后段, 1.28) * 0.48;
        // 非对称有机表面张力微起伏（取代呆板的齿轮正弦波）
        const 润湿微浪 =
          v > 0.56 && v <= 0.88
            ? 1 +
              (0.026 * Math.sin(theta * 3 + 0.5) + 0.018 * Math.cos(theta * 5 - 0.8)) *
                ((v - 0.56) / 0.32) *
                后尖窄
            : 1.0;

        positions[pPtr] = sinT * r * 0.98 * 后尖窄 * 润湿微浪;
        positions[pPtr + 1] = v > 0.86 ? 0.015 : 0.016 + (y - 0.016) * 后扁压;
        positions[pPtr + 2] = cosT * r * 纵拉比 * 润湿微浪 + zShift;
        pPtr += 3;

        uvs[uvPtr] = j / 径向分段;
        uvs[uvPtr + 1] = v;
        uvPtr += 2;

        层比数组[idxPtr] = v;
        圆角数组[idxPtr] = theta;
        接权数组[idxPtr] = 接权;
        idxPtr++;
      }
    }

    for (let layer = 0; layer < 高度层数; layer++) {
      for (let j = 0; j < 径向分段; j++) {
        const a = layer * 每层点数 + j;
        const b = a + 每层点数;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c);
        indices.push(c, b, d);
      }
    }

    this.原始顶点 = new Float32Array(positions);
    this.原始UV = new Float32Array(uvs);
    this.顶点层比 = 层比数组;
    this.顶点圆角 = 圆角数组;
    this.顶点接权 = 接权数组;

    const 果冻几何 = new THREE.BufferGeometry();
    果冻几何.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    果冻几何.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    果冻几何.setIndex(indices);
    缝合环形法线(果冻几何, 径向分段, 高度层数, true);
    this.原始法向 = new Float32Array((果冻几何.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array);

    const 果冻材质 = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      map: 获取史莱姆表皮纹理(),
      transparent: true,
      opacity: 0.54,
      roughness: 0.03,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      emissive: 0xeab308,
      emissiveIntensity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.史莱姆体网格 = new THREE.Mesh(果冻几何, 果冻材质);
    this.史莱姆体网格.castShadow = true;
    this.史莱姆体网格.renderOrder = 4;
    this.史莱姆组.add(this.史莱姆体网格);

    // 2. 第二层高分辨率内流琥珀液团（28x14，无缝法线 + 相位滞后惯性荡漾）
    const 内径分 = this.内径分段;
    const 内层数 = this.内高度层;
    const 内每层 = 内径分 + 1;
    const 内总数 = (内层数 + 1) * 内每层;
    const 内顶 = new Float32Array(内总数 * 3);
    const 内层比 = new Float32Array(内总数);
    const 内圆角 = new Float32Array(内总数);
    const 内索引: number[] = [];
    let np = 0;
    let ni = 0;
    for (let layer = 0; layer <= 内层数; layer++) {
      const v = layer / 内层数;
      const phi = v * Math.PI;
      const rr = Math.sin(phi) * 0.72 * 胖;
      const yy = 0.42 + Math.cos(phi) * 0.34 * 胖;
      for (let j = 0; j <= 内径分; j++) {
        const th = (j / 内径分) * Math.PI * 2;
        const cs = Math.cos(th);
        const 内后段 = Math.max(0, -cs);
        const 内窄 = 1.0 - Math.pow(内后段, 1.2) * 0.68;
        const 内扁 = 1.0 - Math.pow(内后段, 1.1) * 0.56;
        内顶[np] = Math.sin(th) * rr * 0.92 * 内窄;
        内顶[np + 1] = 0.14 + (yy - 0.14) * 内扁;
        内顶[np + 2] = cs * rr * (cs >= 0 ? 1.08 : 1.28) + 0.16 * 胖;
        np += 3;
        内层比[ni] = v;
        内圆角[ni] = th;
        ni++;
      }
    }
    for (let layer = 0; layer < 内层数; layer++) {
      for (let j = 0; j < 内径分; j++) {
        const a = layer * 内每层 + j;
        const b = a + 内每层;
        内索引.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    this.内流原顶 = new Float32Array(内顶);
    this.内流层比 = 内层比;
    this.内流圆角 = 内圆角;
    const 内液几何 = new THREE.BufferGeometry();
    内液几何.setAttribute('position', new THREE.BufferAttribute(内顶, 3));
    内液几何.setIndex(内索引);
    缝合环形法线(内液几何, 内径分, 内层数, true);
    const 内液材质 = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.44,
      roughness: 0.06,
      clearcoat: 1.0,
      depthWrite: false,
    });
    this.内流液网格 = new THREE.Mesh(内液几何, 内液材质);
    this.内流液网格.renderOrder = 2;
    this.史莱姆组.add(this.内流液网格);

    // 3. 最里面的深橙发光内脏核球 + 14颗热对流环流气泡 + 5颗瑞利夹断尾流小液滴
    const 内脏材 = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0xf97316,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.05,
    });
    this.内脏核 = new THREE.Mesh(new THREE.SphereGeometry(0.30 * 胖, 18, 14), 内脏材);
    this.内脏核.scale.set(1.05, 0.85, 1.22);
    this.内脏核.position.set(0, 0.44, -0.04);
    this.内脏核.renderOrder = 1;
    this.史莱姆组.add(this.内脏核);

    const 气泡材 = new THREE.MeshPhysicalMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.48,
      roughness: 0.04,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1.0,
    });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.35;
      const dist = (0.28 + (i % 3) * 0.18) * 胖;
      const rad = 0.042 + (i % 4) * 0.022;
      const 泡 = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), 气泡材);
      const bx = Math.cos(ang) * dist * 0.88;
      const bz = Math.sin(ang) * dist * 1.12;
      const by = 0.24 + (i % 5) * 0.12;
      泡.position.set(bx, by, bz);
      泡.renderOrder = 3;
      this.史莱姆组.add(泡);
      this.气泡列表.push({
        mesh: 泡,
        基准X: bx,
        基准Y: by,
        基准Z: bz,
        相位: i * 1.13,
        飘速: 2.2 + (i % 3) * 0.65,
        半径: rad,
        环流径: 0.12 + (i % 3) * 0.06,
      });
    }

    const 尾滴材 = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.72,
      roughness: 0.04,
      clearcoat: 1.0,
      depthWrite: false,
    });
    for (let i = 0; i < 5; i++) {
      const rad = (0.095 - i * 0.014) * 胖;
      const 滴 = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), 尾滴材);
      滴.scale.set(1.0, 0.46, 1.45);
      滴.visible = false;
      滴.renderOrder = 3;
      this.史莱姆组.add(滴);
      this.尾滴列表.push({
        mesh: 滴,
        延迟距: (1.55 + i * 0.42) * 胖,
        偏X: (i % 2 === 0 ? 1 : -1) * (0.05 + i * 0.032) * 胖,
        基半径: rad,
        相位: i * 1.4,
      });
    }

    // 3b. 腾空 / 复原状态下从底腹垂落的重力瑞利-泰勒下垂胶状物（9条多尺度粘稠拉丝 + 坠珠 + 滑落腰珠）
    const 垂胶剖点: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const s = i / 14; // 0=贴腹宽根弯月 -> 1=下坠球头闭合尖端
      const y = -s;
      let r: number;
      if (s < 0.28) {
        const u = s / 0.28;
        r = 0.145 * Math.pow(1 - u, 1.55) + 0.044;
      } else if (s < 0.72) {
        const u = (s - 0.28) / 0.44;
        r = 0.044 - Math.sin(u * Math.PI) * 0.014;
      } else {
        const u = (s - 0.72) / 0.28;
        r = 0.044 + Math.sin(u * Math.PI * 0.78) * 0.032 * (1 - u * 0.65);
        if (i === 14) r = 0;
      }
      垂胶剖点.push(new THREE.Vector2(r, y));
    }
    const 垂胶丝几 = new THREE.LatheGeometry(垂胶剖点, 12);
    垂胶丝几.computeVertexNormals();
    const 垂胶珠几 = new THREE.SphereGeometry(0.068, 12, 10);
    垂胶珠几.scale(0.95, 1.38, 0.95);
    const 垂胶腰珠几 = new THREE.SphereGeometry(0.042, 10, 8);
    垂胶腰珠几.scale(0.92, 1.28, 0.92);
    const 垂胶材 = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0.78,
      roughness: 0.03,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const 垂胶配置 = [
      { x: 0.0, z: 0.18, 长: 0.64, 粗: 1.32, 径比: 0.16, 有腰珠: true },
      { x: 0.26, z: -0.08, 长: 0.54, 粗: 1.15, 径比: 0.28, 有腰珠: true },
      { x: -0.24, z: -0.14, 长: 0.52, 粗: 1.12, 径比: 0.28, 有腰珠: true },
      { x: 0.14, z: -0.52, 长: 0.58, 粗: 1.08, 径比: 0.36, 有腰珠: true },
      { x: 0.48, z: 0.34, 长: 0.38, 粗: 0.92, 径比: 0.52, 有腰珠: false },
      { x: -0.46, z: 0.32, 长: 0.36, 粗: 0.88, 径比: 0.52, 有腰珠: false },
      { x: 0.56, z: -0.26, 长: 0.34, 粗: 0.84, 径比: 0.58, 有腰珠: false },
      { x: -0.54, z: -0.32, 长: 0.35, 粗: 0.86, 径比: 0.58, 有腰珠: false },
      { x: -0.04, z: -0.92, 长: 0.46, 粗: 0.82, 径比: 0.62, 有腰珠: false },
    ];
    for (let i = 0; i < 垂胶配置.length; i++) {
      const cfg = 垂胶配置[i];
      const 组 = new THREE.Group();
      组.visible = false;
      const 胶丝 = new THREE.Mesh(垂胶丝几, 垂胶材);
      const 垂珠 = new THREE.Mesh(垂胶珠几, 垂胶材);
      胶丝.renderOrder = 3;
      垂珠.renderOrder = 3;
      组.add(胶丝, 垂珠);
      let 腰珠: THREE.Mesh | null = null;
      if (cfg.有腰珠) {
        腰珠 = new THREE.Mesh(垂胶腰珠几, 垂胶材);
        腰珠.renderOrder = 3;
        组.add(腰珠);
      }
      this.史莱姆组.add(组);
      this.垂胶丝列表.push({
        组,
        胶丝,
        垂珠,
        腰珠,
        锚X: cfg.x * 胖,
        锚Z: cfg.z * 胖,
        径比: cfg.径比,
        基础长: cfg.长 * 胖,
        基础粗: cfg.粗 * 胖,
        相位: i * 1.17 + 0.4,
      });
    }

    // 4. 正面一大一小黑亮圆溜豆豆眼 + 果冻唇圈大嘴 + 毛细弯月拉丝口水滴
    const 豆豆眼材 = new THREE.MeshPhysicalMaterial({
      color: 0x0c0d10,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });
    const 高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 嘴腔材 = new THREE.MeshStandardMaterial({ color: 0x6b1414, roughness: 0.42 });
    const 嘴唇材 = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.06,
      transparent: true,
      opacity: 0.76,
      clearcoat: 1.0,
    });
    const 口水材 = new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.86,
      roughness: 0.04,
      clearcoat: 1.0,
    });

    this.前脸组.position.set(0, 0.52, 0.94 * 胖);
    this.史莱姆组.add(this.前脸组);

    this.左眼组.position.set(0.28 * 胖, 0.18, 0.08);
    this.左瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.165 * 胖, 14, 12), 豆豆眼材);
    this.左瞳.scale.set(0.84, 1.32, 0.64);
    const 左点光 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * 胖, 8, 6), 高光材);
    左点光.position.set(-0.042 * 胖, 0.058 * 胖, 0.105 * 胖);
    const 左辅光 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * 胖, 6, 6), 高光材);
    左辅光.position.set(0.038 * 胖, -0.046 * 胖, 0.105 * 胖);
    this.左瞳.add(左点光, 左辅光);
    this.左眼组.add(this.左瞳);
    this.前脸组.add(this.左眼组);

    this.右眼组.position.set(-0.27 * 胖, 0.11, 0.07);
    this.右瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.122 * 胖, 14, 12), 豆豆眼材);
    this.右瞳.scale.set(0.86, 1.24, 0.64);
    const 右点光 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * 胖, 8, 6), 高光材);
    右点光.position.set(-0.032 * 胖, 0.045 * 胖, 0.080 * 胖);
    const 右辅光 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * 胖, 6, 6), 高光材);
    右辅光.position.set(0.028 * 胖, -0.034 * 胖, 0.080 * 胖);
    this.右瞳.add(右点光, 右辅光);
    this.右眼组.add(this.右瞳);
    this.前脸组.add(this.右眼组);

    this.大嘴 = new THREE.Mesh(new THREE.SphereGeometry(0.25 * 胖, 16, 12), 嘴腔材);
    this.大嘴.scale.set(1.42, 0.54, 0.60);
    this.大嘴.position.set(0.02, -0.14, 0.105);
    this.大嘴.rotation.z = -0.14;
    this.前脸组.add(this.大嘴);

    this.嘴唇圈 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * 胖, 0.036 * 胖, 8, 22), 嘴唇材);
    this.嘴唇圈.scale.set(1.42, 0.56, 0.72);
    this.嘴唇圈.position.set(0.02, -0.14, 0.16);
    this.嘴唇圈.rotation.z = -0.14;
    this.前脸组.add(this.嘴唇圈);

    // 上粗中细下坠液滴型毛细口水桥（符合高粘流体拉伸颈缩物理）
    const 口水桥点: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const s = i / 10; // 0 顶部嘴缘 -> 1 底部坠珠处
      const y = -s * 0.15;
      // 弯月颈缩曲线：两端粗润连接表面张力，中段纤细拉伸
      const r = (0.009 + Math.pow(Math.abs(s - 0.52) * 2, 1.8) * 0.015) * 胖;
      口水桥点.push(new THREE.Vector2(r, y));
    }
    const 口水桥几 = new THREE.LatheGeometry(口水桥点, 10);
    口水桥几.computeVertexNormals();
    const 口水滴几 = new THREE.SphereGeometry(0.024 * 胖, 10, 8);
    口水滴几.scale(0.86, 1.28, 0.86);

    const 口水点X = [-0.18 * 胖, -0.05 * 胖, 0.07 * 胖, 0.19 * 胖];
    for (let i = 0; i < 4; i++) {
      const 组 = new THREE.Group();
      组.position.set(口水点X[i], -0.10, 0.22);
      const 柱 = new THREE.Mesh(口水桥几, 口水材);
      const 滴 = new THREE.Mesh(口水滴几, 口水材);
      滴.position.y = -0.15;
      组.add(柱, 滴);
      this.前脸组.add(组);
      this.口水丝列表.push({
        组,
        柱,
        滴,
        侧X: 口水点X[i],
        长倍率: i === 1 || i === 2 ? 1.22 : 0.90,
        相位: i * 1.45,
      });
    }

    // 5. 无骨无尾流体：后裙挂架死锁在正后方中线上（仅挂尾气喷口与中央粘液拖痕，绝不左右摆动）
    this.后裙挂架.position.set(0, 0.14, -1.24 * 胖);
    this.史莱姆组.add(this.后裙挂架);

    // 两枚尾气喷口对称挂在后裙边缘
    for (const sx of [-0.34 * 胖, 0.34 * 胖]) {
      const 喷口挂点 = new THREE.Object3D();
      喷口挂点.position.set(sx, 0.08, -0.32);
      this.后裙挂架.add(喷口挂点);
      this.尾气挂点组.push(喷口挂点);
    }

    // 6. 专属漂移地面触点：肚皮正中超宽亮黄滑行粘液抹痕 + 左右贴地水痕
    const 肚皮中心挂点 = new THREE.Object3D();
    肚皮中心挂点.position.set(0, -0.12, 0.45);
    this.后裙挂架.add(肚皮中心挂点);
    this.漂移触点组.push({
      键后缀: 'slime-center',
      挂点: 肚皮中心挂点,
      贴地: true,
      宽: 1.12,
      轨色: [0.96, 0.78, 0.12],
      烟色: [0.98, 0.88, 0.34],
      烟起大: 1.55,
      烟终大: 3.9,
      烟频: 48,
      烟浓: 0.5,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    this.左裙挂点.position.set(0.96 * 胖, 0.02, -0.2);
    this.史莱姆组.add(this.左裙挂点);
    this.漂移触点组.push({
      键后缀: 'slime-left',
      挂点: this.左裙挂点,
      贴地: true,
      宽: 0.24,
      轨色: [0.92, 0.72, 0.1],
      烟色: [0.98, 0.88, 0.34],
      烟起大: 0.75,
      烟终大: 1.9,
      烟频: 18,
      烟浓: 0.28,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    this.右裙挂点.position.set(-0.96 * 胖, 0.02, -0.2);
    this.史莱姆组.add(this.右裙挂点);
    this.漂移触点组.push({
      键后缀: 'slime-right',
      挂点: this.右裙挂点,
      贴地: true,
      宽: 0.24,
      轨色: [0.92, 0.72, 0.1],
      烟色: [0.98, 0.88, 0.34],
      烟起大: 0.75,
      烟终大: 1.9,
      烟频: 18,
      烟浓: 0.28,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    // 7. 地面暂留亮黄水滴状粘液滩痕（带润湿圆滑边缘，紧贴身后轨迹融化消失）
    const 残滩轮廓 = [
      new THREE.Vector2(0, 0.028),
      new THREE.Vector2(0.75 * 胖, 0.024),
      new THREE.Vector2(1.08 * 胖, 0.014),
      new THREE.Vector2(1.16 * 胖, 0.004),
      new THREE.Vector2(0, 0.002),
    ];
    const 残滩几何 = new THREE.LatheGeometry(残滩轮廓, 24);
    const 滩pos = 残滩几何.attributes.position;
    for (let i = 0; i < 滩pos.count; i++) {
      const z = 滩pos.getZ(i);
      const x = 滩pos.getX(i);
      const 后窄 = z < 0 ? 1.0 - Math.min(0.65, (-z / (1.16 * 胖)) * 0.55) : 1.0;
      滩pos.setX(i, x * 1.08 * 后窄);
      滩pos.setZ(i, z * (z < 0 ? 1.48 : 1.18));
    }
    滩pos.needsUpdate = true;
    残滩几何.computeVertexNormals();
    for (let i = 0; i < 18; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 滩 = new THREE.Mesh(残滩几何, 材);
      滩.visible = false;
      滩.renderOrder = 2;
      this.标记非导出特效(滩);
      this.模型组.add(滩);
      this.残影队列.push({
        mesh: 滩,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        初始透明度: 0.48,
        存活时间: 999,
        寿命: 0.8,
        保存宽: 1,
        保存长: 1,
      });
    }
  }

  private 查世界轨迹点(目标里程: number, 出坐标: THREE.Vector3) {
    const n = this.轨迹环.length;
    let cur = this.轨迹头;
    let next = cur;
    for (let step = 0; step < n; step++) {
      const pCur = this.轨迹环[cur];
      if (pCur.arc <= 目标里程 || step === n - 1) {
        if (step === 0) {
          出坐标.copy(pCur.pos);
          return;
        }
        const pNext = this.轨迹环[next];
        const span = pNext.arc - pCur.arc;
        if (pCur.arc > 目标里程) {
          // 刚起步里程不足时，从最老轨迹点往正后方顺延
          const 欠距 = pCur.arc - 目标里程;
          出坐标.copy(pCur.pos).addScaledVector(this._临时后向向量, 欠距);
          return;
        }
        const t = span > 1e-5 ? Math.max(0, Math.min(1, (目标里程 - pCur.arc) / span)) : 0;
        出坐标.lerpVectors(pCur.pos, pNext.pos, t);
        return;
      }
      next = cur;
      cur = (cur - 1 + n) % n;
    }
  }

  private 查局部轨迹(后距: number, 出结果: { x: number; z: number; 斜率x: number }) {
    const 距数组 = this.轨迹采样距;
    const 末 = 距数组.length - 1;
    if (后距 >= 距数组[末]) {
      const span = 距数组[末] - 距数组[末 - 1];
      const slopeX = (this.局部轨迹X[末] - this.局部轨迹X[末 - 1]) / Math.max(0.05, span);
      const slopeZ = (this.局部轨迹Z[末] - this.局部轨迹Z[末 - 1]) / Math.max(0.05, span);
      const extra = 后距 - 距数组[末];
      出结果.x = this.局部轨迹X[末] + slopeX * extra;
      出结果.z = this.局部轨迹Z[末] + Math.min(-0.35, slopeZ) * extra;
      出结果.斜率x = slopeX;
      return;
    }
    const d = Math.max(0, 后距);
    for (let k = 0; k < 末; k++) {
      if (d <= 距数组[k + 1] || k === 末 - 1) {
        const span = 距数组[k + 1] - 距数组[k];
        const t = span > 1e-5 ? (d - 距数组[k]) / span : 0;
        出结果.x = this.局部轨迹X[k] + (this.局部轨迹X[k + 1] - this.局部轨迹X[k]) * t;
        出结果.z = this.局部轨迹Z[k] + (this.局部轨迹Z[k + 1] - this.局部轨迹Z[k]) * t;
        出结果.斜率x = (this.局部轨迹X[k + 1] - this.局部轨迹X[k]) / Math.max(0.05, span);
        return;
      }
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    if (!this.史莱姆体网格) return;
    const 安全增量 = Math.max(0.0005, Math.min(0.05, 增量 || 0.016));
    this.动作计时 += 安全增量;
    const 胖 = this.参数.果冻体态 || 1.0;
    const 弹跳度 = this.参数.粘稠弹跳 || 1.0;

    // 先同步真实世界姿态并记录行驶轨迹，供漂移时后半截沿着此前轨迹自然拖行
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldPosition(this._当前世界坐标);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    this._临时逆模型四元数.copy(_临时模型四元数).invert();
    this._临时后向向量.set(0, 0, -1).applyQuaternion(_临时模型四元数);
    this._临时前向向量.set(0, 0, 1).applyQuaternion(_临时模型四元数);

    let 倒车中 = false;
    if (!this.轨迹已初始化) {
      this.轨迹已初始化 = true;
      this.轨迹总里程 = 0;
      const n = this.轨迹环.length;
      for (let k = 0; k < n; k++) {
        const d = (n - 1 - k) * 0.14;
        this.轨迹环[k].pos.copy(this._当前世界坐标).addScaledVector(this._临时后向向量, d);
        this.轨迹环[k].arc = -d;
      }
      this.轨迹头 = n - 1;
    } else {
      const 上一点 = this.轨迹环[this.轨迹头];
      this._临时采样点.subVectors(this._当前世界坐标, 上一点.pos);
      const 步长 = this._临时采样点.length();
      if (步长 > 4.0) {
        // 发生重置或瞬移时重新铺平身后轨迹
        this.轨迹总里程 = 0;
        const n = this.轨迹环.length;
        for (let k = 0; k < n; k++) {
          const d = (n - 1 - k) * 0.14;
          this.轨迹环[k].pos.copy(this._当前世界坐标).addScaledVector(this._临时后向向量, d);
          this.轨迹环[k].arc = -d;
        }
        this.轨迹头 = n - 1;
      } else if (步长 > 0.025) {
        const 前向投影 = this._临时采样点.dot(this._临时前向向量);
        if (前向投影 < -0.04) {
          倒车中 = true;
        } else {
          this.轨迹总里程 += 步长;
          this.轨迹头 = (this.轨迹头 + 1) % this.轨迹环.length;
          this.轨迹环[this.轨迹头].pos.copy(this._当前世界坐标);
          this.轨迹环[this.轨迹头].arc = this.轨迹总里程;
        }
      }
    }

    const 惯性态 = this.惯性.更新(时间, 安全增量, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 横震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;

    const 是否腾空 = !!环境?.是否腾空;
    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急停';
    const 是失控 = this.当前动作 === '失控';
    const 是打晕 = this.当前动作 === '眩晕' || 是失控;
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
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.85) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天;

    const 攻相01 = 是攻击 || 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击 || 是普攻) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.72) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(安全增量);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xfef08a, 0xf97316, 2.05, 1.32, 0.04);

    const 目标跟随权 = 环境 && 有效速度 > 3.5 && !倒车中 && !是否腾空最终 && !是冲线 && !是复位 && !是死亡 ? Math.min(1, (有效速度 - 2.5) / 6.5) : 0;
    this.轨迹跟随权 += (目标跟随权 - this.轨迹跟随权) * Math.min(1, 安全增量 * 12);

    this.局部轨迹X[0] = 0;
    this.局部轨迹Z[0] = 0;
    for (let k = 1; k < this.轨迹采样距.length; k++) {
      const d = this.轨迹采样距[k];
      if (this.轨迹跟随权 > 0.005) {
        this.查世界轨迹点(this.轨迹总里程 - d, this._临时采样点);
        this.模型组.worldToLocal(this._临时采样点);
        const 限偏X = Math.max(-d * 0.92, Math.min(d * 0.92, this._临时采样点.x));
        const 限深Z = Math.min(-d * 0.34, this._临时采样点.z);
        this.局部轨迹X[k] = 限偏X * this.轨迹跟随权;
        this.局部轨迹Z[k] = -d + (限深Z + d) * this.轨迹跟随权;
      } else {
        this.局部轨迹X[k] = 0;
        this.局部轨迹Z[k] = -d;
      }
    }

    const 合成侧滑 = !环境 && 是转弯 ? 侧偏 * 0.65 : 0;
    const 实际侧滑 = 环境?.漂移侧滑角 ?? 合成侧滑;
    const 横向过载 = 环境?.横向过载 ?? 0;
    const 漂移强度 = Math.min(1.25, Math.abs(实际侧滑) * 1.9 + Math.abs(横向过载) * 0.14);

    // 冲刺与漂移核心物理态
    const 目标冲刺 = 是大喷 ? 0.64 : 是双喷 ? 0.46 : 是小喷 ? 0.3 : Math.max(0, Math.min(0.22, (环境?.纵向加速度 ?? 0) * 0.01));
    const 冲刺前涌 = Math.max(-0.2, Math.min(0.76, this.前涌弹簧.更新(目标冲刺, 安全增量, 92, 6.8, 1.5)));
    const 目标头靠 = Math.max(-1.05, Math.min(1.05, 实际侧滑 * 1.15 + 侧偏 * 0.38));
    const 头靠 = this.头靠弹簧.更新(目标头靠, 安全增量, 96, 7.2, 1.6);

    const 纵涌 = this.纵涌弹簧.更新(纵拉 * 1.1, 安全增量, 74, 5.4, 2.0);
    const 压扁态 = this.压扁弹簧.更新(漂移强度 * 0.18, 安全增量, 86, 6.2, 1.8);

    // 表面液浪与表皮流光滚动速率（死亡完全摊平后彻底静止）
    const 亡静 = 亡态 ? Math.max(0, 1 - 亡态.倒) : 1;
    const 软弹跳 = 弹跳度 * 亡静;
    const 滑波速 = (有效速度 > 0.3 ? 7.4 + Math.min(有效速度, 90) * 0.56 : 3.6) * (是大喷 ? 1.48 : 是双喷 ? 1.3 : 是小喷 ? 1.15 : 1.0);
    this.滑波相 += 安全增量 * (是死亡 ? 0.2 * 亡静 : 滑波速);
    this.漂波相 += 安全增量 * (是死亡 ? 6.5 * 亡静 : 6.5 + 漂移强度 * 10.5);
    this.液纹V = (this.液纹V + 安全增量 * (是死亡 ? 0.02 * 亡静 : 0.28 + Math.min(1.85, 有效速度 * 0.028) + (加速中 ? 0.55 : 0) + 漂移强度 * 0.35)) % 1;

    // 速度越快，身体拉得越长；尖扁尾巴同步跟着拉长拉尖贴地
    const 速度拉伸 = Math.min(1.15, Math.pow(Math.max(0, 有效速度) / 50, 1.15) * 0.78);
    let 纵向拉长 = 速度拉伸 * 0.8 + (是大喷 ? 0.42 : 是双喷 ? 0.28 : 是小喷 ? 0.16 : 0) + Math.max(0, 纵涌) * 0.14;
    let 高度压扁 = (加速中 ? 0.04 : Math.min(0.14, 有效速度 * 0.002)) - 垂压 * 0.18 + 压扁态;
    let 额外摊宽 = Math.min(0.32, 漂移强度 * 0.2);
    let 前推堆高 = 0;
    let 抖动横 = 是打晕 ? 横震 * 0.28 * 弹跳度 : 0;
    let 弹跳高 = 0;
    let 扭转绕Y = 0;
    let 翻滚绕Z = 0;
    let 目标垂度 = 是否腾空 ? 1.0 : 0;
    let 复位横移速度 = 0;

    if (是急刹) {
      纵向拉长 = -0.32 - Math.max(0, -纵涌) * 0.15;
      高度压扁 = -0.36;
      额外摊宽 += 0.3;
      前推堆高 = 0.32;
    } else if (是嘲讽) {
      高度压扁 = -0.22 + Math.sin(时间 * 7.5) * 0.10 * 弹跳度;
      抖动横 += Math.sin(时间 * 4.5) * 0.24 * 弹跳度;
      前推堆高 = 0.16;
    } else if (是笑话) {
      高度压扁 = 0.28 + Math.sin(时间 * 22) * 0.14 * 弹跳度;
      额外摊宽 += 0.28;
    } else if (是跳舞) {
      const 拍 = Math.sin(时间 * 7.2);
      弹跳高 = Math.abs(拍) * 0.28;
      扭转绕Y = Math.sin(时间 * 3.6) * 0.48;
      高度压扁 = 0.14 * Math.sin(时间 * 14.4) * 弹跳度;
      抖动横 += 拍 * 0.18;
      目标垂度 = Math.max(目标垂度, Math.max(0, (弹跳高 - 0.1) * 1.6));
    } else if (是死亡 && 亡态) {
      // 先受创拱震紧绷，再彻底泄气熔化成一滩扁平亮黄软泥贴在地面并带一次 Q 弹微震
      const 蓄 = 亡态.蓄;
      const d = 亡态.倒;
      const b = 亡态.弹;
      高度压扁 = -0.18 * 蓄 + 0.70 * d + 0.10 * b;
      额外摊宽 = -0.08 * 蓄 + 0.72 * d + 0.14 * b;
      纵向拉长 = 0.22 * d;
      弹跳高 = 0.08 * 蓄;
      目标垂度 = 0;
    } else if (是吟唱) {
      // 软泥高高拔起成摇曳召唤高塔
      高度压扁 = -0.58 + Math.sin(时间 * 3.4) * 0.08;
      纵向拉长 = -0.18;
      扭转绕Y = Math.sin(时间 * 2.2) * 0.22;
      抖动横 += Math.cos(时间 * 2.4) * 0.10;
    } else if (是飞天) {
      弹跳高 = Math.max(0.75, 环境?.飞行高度 ?? 1.02) + Math.sin(时间 * 4.8) * 0.16;
      翻滚绕Z = Math.sin(时间 * 3.8) * 0.14;
      高度压扁 = -0.24 + Math.sin(时间 * 9.5) * 0.08;
      额外摊宽 = 0.16;
      目标垂度 = 1.08 + Math.sin(时间 * 4.8) * 0.12;
    } else if (是普攻) {
      // 蓄力后仰隆起 -> 化形锤头向正前方(+Z)猛砸
      高度压扁 = 攻蓄力 * 0.24 - 攻出击 * 0.12;
      纵向拉长 = -0.18 * 攻蓄力 + 0.56 * 攻出击;
      前推堆高 = 0.28 * 攻出击;
    } else if (是攻击) {
      抖动横 += -攻向 * 攻蓄力 * 0.18 + 攻向 * 攻出击 * 0.28;
      高度压扁 = 攻蓄力 * 0.18 - 攻出击 * 0.08;
      额外摊宽 = 攻蓄力 * 0.16;
      翻滚绕Z = 0;
    } else if (是复位) {
      // 抛物线飞回跑道中间（悬空时下方挂满下垂胶状拉丝）-> 啪唧砸成一大摊流黄泥饼 -> 哆嗦回弹耸成布丁塔恢复
      const 位 = 环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15;
      const 自算抛物线 = !环境?.车体世界坐标;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (自算抛物线) {
          抖动横 += -1.75 * (1 - e);
          弹跳高 = Math.sin(p * Math.PI) * 1.75;
          复位横移速度 = 1.75 * (6 * p * (1 - p));
        }
        高度压扁 = -0.26 * Math.sin(p * Math.PI);
        纵向拉长 = -0.14;
        扭转绕Y = (1 - e) * 0.8;
        目标垂度 = 0.48 + Math.sin(p * Math.PI) * 0.72;
      } else if (位 < 0.84) {
        const s = Math.sin(((位 - 0.68) / 0.16) * Math.PI);
        高度压扁 = 0.64 * s;
        额外摊宽 += 0.80 * s;
        纵向拉长 = 0.34 * s;
        目标垂度 = 0;
      } else {
        const w = (位 - 0.84) / 0.16;
        const 弹 = Math.sin(w * Math.PI * 2.2) * Math.exp(-w * 2.4);
        弹跳高 = Math.max(0, 弹) * 0.48;
        高度压扁 = -弹 * 0.30;
        扭转绕Y = (1 - w) * Math.PI * 0.4;
        目标垂度 = Math.max(0, 弹) * 0.78;
      }
    } else if (是打晕) {
      const 晕频 = 是失控 ? 20 : 12;
      抖动横 += Math.sin(时间 * 晕频) * 0.4 * 弹跳度;
      翻滚绕Z = Math.cos(时间 * 晕频 * 0.7) * 0.32;
      高度压扁 = Math.sin(时间 * 18) * 0.26 * 弹跳度;
    } else if (是冲线) {
      const 跳相 = (this.动作计时 * 1.45) % 1.0;
      if (跳相 < 0.68) {
        const u = 跳相 / 0.68;
        弹跳高 = Math.sin(u * Math.PI) * 1.65;
        扭转绕Y = u * Math.PI * 2;
        纵向拉长 = 0.18;
        高度压扁 = -0.2 * Math.sin(u * Math.PI);
        目标垂度 = Math.sin(u * Math.PI) * 0.85;
      } else {
        const d = (跳相 - 0.68) / 0.32;
        const 扁度 = Math.sin(d * Math.PI);
        弹跳高 = 0;
        高度压扁 = 0.58 * 扁度;
        额外摊宽 += 0.62 * 扁度;
        纵向拉长 = 0.24 * 扁度;
        目标垂度 = 0;
      }
    } else if (this.当前动作 === '待机') {
      const 呼吸 = Math.sin(时间 * 2.5) * 0.085 * 弹跳度;
      高度压扁 = 呼吸;
      额外摊宽 += Math.max(0, 呼吸) * 0.8;
    }

    const 弹簧垂态 = Math.max(0, Math.min(1.35, this.垂坠弹簧.更新(目标垂度, 安全增量, 110, 7.6, 1.5)));
    const 腾空垂度 = 是死亡 ? 0 : Math.max(弹簧垂态, 目标垂度 * 0.62);
    const 复位在途 = 是复位 && (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) < 0.68;
    const 空中态 = 是否腾空最终 || 复位在途;

    // 【重创！受击形变：软泥整坨挨炸猛压扁飞溅，果冻肉浪往受击侧斜歪】
    if (重创.激活) {
      抖动横 += 重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.22;
      高度压扁 += 重创.扁压 * 0.46;
      额外摊宽 += 重创.扁压 * 0.56;
      翻滚绕Z += -重创.推向 * 0.34 * 重创.包络 + 重创.震波 * 0.16;
    }

    // 不可压缩流体体积守恒 + 气动压低流线 + 刹车前涌波（严格保持 W * H * L ≈ const）
    const 高倍 = Math.max(0.34, 1.0 - 高度压扁);
    const 气动压流缩 = Math.max(0.78, 1.0 - Math.max(0, 冲刺前涌) * 0.22);
    const 实高倍 = 高倍 * 气动压流缩;
    const 长倍 = Math.max(0.62, 1.0 + 纵向拉长);
    const 尾拖长倍 = Math.max(0.7, 长倍 * (1 + 速度拉伸 * 0.34));
    const 平均长比 = (1 + 纵向拉长 * 0.62 + 尾拖长倍) * 0.5;
    const 体保截面积 = 1.0 / Math.max(0.32, 实高倍 * 平均长比);
    const 宽倍 = Math.max(0.68, Math.sqrt(体保截面积) + 额外摊宽 * 0.38);

    // 二阶惯性滞后：内部琥珀液核比外壳晚 ~0.1s 响应侧倾与加减速
    const 滞后系数 = Math.min(1, 安全增量 * 8.5);
    this.内核滞后X += (头靠 - this.内核滞后X) * 滞后系数;
    this.内核滞后Z += (冲刺前涌 - this.内核滞后Z) * 滞后系数;

    const 高前 = 是否腾空最终 ? 0 : 获取局部地面高度(0, 1.45 * 胖, 环境);
    const 高后 = 是否腾空最终 ? 0 : 获取局部地面高度(0, -1.85 * 胖, 环境);
    const 高左 = 是否腾空最终 ? 0 : 获取局部地面高度(1.15 * 胖, 0, 环境);
    const 高右 = 是否腾空最终 ? 0 : 获取局部地面高度(-1.15 * 胖, 0, 环境);
    const 高中 = 是否腾空最终 ? 0 : 获取局部地面高度(0, 0, 环境);

    const 实时坡高 = (nx: number, nz: number) => {
      if (是否腾空最终) return 0;
      const tx = Math.max(-1, Math.min(1, nx / (1.15 * 胖)));
      const tz = nz >= 0 ? Math.min(1, nz / (1.45 * 胖)) : Math.max(-1, nz / (2.0 * 胖));
      const x坡 = tx >= 0 ? (高左 - 高中) * tx : (高右 - 高中) * -tx;
      const z坡 = tz >= 0 ? (高前 - 高中) * tz : (高后 - 高中) * -tz;
      return 高中 + x坡 + z坡;
    };

    // ---------------------------------------------------------
    // 1. 外层半透明凝胶液膜（连续流体力学模型）：
    //    - 无滑移地面边界层剪切（底层摩擦滞后、中上层受惯性/气动剪切变形）；
    //    - 加速迎风呈流线水滴低阻构型；刹车惯性前涌堆高鼻峰；
    //    - 漂移受离心力作用呈现“外侧液面浪峰倾侧、内侧铺薄”的真实自由液面；
    //    - 法向毛细行波 + 贴地润湿边界径向脉动，完全不穿地、顶极零缝隙。
    // ---------------------------------------------------------
    const geom = this.史莱姆体网格.geometry;
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const uvArr = uvAttr.array as Float32Array;
    const 轨点 = { x: 0, z: 0, 斜率x: 0 };

    for (let i = 0; i < this.顶点层比.length; i++) {
      const p3 = i * 3;
      const p2 = i * 2;
      const ox = this.原始顶点[p3];
      const oy = this.原始顶点[p3 + 1];
      const oz = this.原始顶点[p3 + 2];
      const nrmX = this.原始法向[p3];
      const nrmY = this.原始法向[p3 + 1];
      const nrmZ = this.原始法向[p3 + 2];
      const v = this.顶点层比[i];
      const theta = this.顶点圆角[i];
      const 接权 = this.顶点接权[i];

      const nz = Math.max(-1, Math.min(1, oz / (oz >= 0 ? 1.85 * 胖 : 2.65 * 胖)));
      const ntHead = Math.max(0, Math.min(1, (nz + 0.16) / 1.06));
      const 前靠权 = ntHead * ntHead * (3 - 2 * ntHead);
      const ntTail = Math.max(0, Math.min(1, (-nz + 0.04) / 1.04));
      const 后尾权 = ntTail * ntTail * (3 - 2 * ntTail);
      const 顶权 = Math.max(0, Math.min(1, oy / 1.16));
      // 库埃特(Couette)无滑移边界层剖面：贴地速度梯度大、上部自由流动响应强
      const 边界层流 = Math.pow(顶权, 0.72) * (1 - 接权 * 0.45);

      // 沿法向传播的表面张力毛细行波（贴地端抑制垂直跳动、保留微幅径向润湿扩散）
      const 迎风波相 = this.滑波相 - nz * 4.8;
      const 环涌波相 = this.漂波相 - nz * 3.2 + Math.cos(theta * 2) * 1.1;
      const 法向毛细波 =
        (Math.sin(迎风波相) * (0.036 + Math.min(0.052, 有效速度 * 0.00075)) * (1 - 后尾权 * 0.4) +
          Math.sin(环涌波相) * (0.018 + 漂移强度 * 0.058) * (0.28 + 顶权 * 0.72) * (1 - 后尾权 * 0.35)) *
        软弹跳 *
        (1 - 接权 * 0.75);

      const 裙边毛细脉 =
        接权 > 0.08
          ? Math.sin(this.滑波相 * 1.1 - nz * 3.4 + Math.cos(theta * 3) * 1.2) *
            (0.065 + 漂移强度 * 0.11) *
            接权 *
            软弹跳 *
            (1 - 后尾权 * 0.65)
          : 0;

      // 高速时尖扁尾巴更收窄、更贴地压扁（流体尾部雷诺数拉丝尾流）
      const 速度尾尖削 = 1.0 - Math.pow(后尾权, 1.15) * Math.min(0.46, 速度拉伸 * 0.36);
      const 速度尾扁削 = 1.0 - Math.pow(后尾权, 1.05) * Math.min(0.48, 速度拉伸 * 0.38);
      // 腾空或复原飞行时表面张力收拢外缘裙边，底面产生重力下垂胶腹
      const 悬空收裙 = 1.0 - 腾空垂度 * 0.16 * 接权;
      const 截宽 = (宽倍 + 裙边毛细脉 * 0.6) * 速度尾尖削 * 悬空收裙;
      let px = ox * 截宽 + nrmX * 法向毛细波;
      let py = oy * 实高倍 * 速度尾扁削 + Math.max(0, nrmY) * 法向毛细波;
      let pz = (oz >= 0 ? oz * (1 + 纵向拉长 * 0.62) : oz * 尾拖长倍) * 悬空收裙 + nrmZ * 法向毛细波;

      if (腾空垂度 > 0.01 && v > 0.66) {
        const 下缘润弧 = Math.pow((v - 0.66) / 0.34, 1.35);
        const 底心权 = v > 0.86 ? (v - 0.86) / 0.14 : 0;
        const 垂波 = 1.0 + 0.28 * Math.sin(theta * 3 + this.滑波相 * 0.65) + 0.18 * Math.cos(theta * 2 - this.漂波相 * 0.45);
        const 垂腹下沉 = 腾空垂度 * (0.22 * 下缘润弧 + 0.24 * 底心权 * 垂波) * 胖 * (1 - 后尾权 * 0.35);
        py -= 垂腹下沉;
      }

      if (oz < 0 && this.轨迹跟随权 > 0.005) {
        const 后距 = -pz;
        this.查局部轨迹(后距, 轨点);
        const 切斜 = Math.max(-0.38, Math.min(0.38, -轨点.斜率x * 0.45));
        px += 轨点.x;
        pz = 轨点.z + ox * 截宽 * 切斜 * 0.55;
      }

      // 空气动力水滴压流：加速时鼻头微收压低破风，顶部波峰后掠、底部滞后剪切，流体尾流顺滑伸展
      if (冲刺前涌 > 0) {
        const 低阻鼻 = Math.pow(前靠权, 1.35) * (1 - 顶权 * 0.35);
        const 冠浪 = Math.exp(-Math.pow((nz - 0.12) / 0.42, 2)) * 顶权;
        py *= 1.0 + 冲刺前涌 * (冠浪 * 0.28 - 低阻鼻 * 0.18 - 后尾权 * 0.26);
        // 顶部受迎风阻力后掠，中下核心前扑，形成流畅斜背楔形水滴轮廓
        pz += 冲刺前涌 * ((1 - 顶权 * 0.45) * 0.30 * (1 - 后尾权 * 0.6) + 前靠权 * 0.26 - 边界层流 * 0.14);
        px *= 1.0 - 前靠权 * 冲刺前涌 * 0.12;
      }

      // 急刹 / 减速惯性前涌：底层抓地止步，上部液体惯性猛冲前扑成涌浪峰
      const 减速浪 = Math.max(0, -纵涌) * 0.45 + 前推堆高;
      if (减速浪 > 0.01) {
        const 前浪峰 = Math.max(0, 0.25 + nz * 0.75);
        py *= 1.0 + 前浪峰 * 减速浪 * 0.95 * 边界层流;
        pz += 边界层流 * 0.44 * 减速浪;
      }

      // 漂移离心自由液面倾侧：重心向外侧(离心方向)涌升出高波峰，内侧展薄润湿
      const 靠强 = Math.abs(头靠);
      if (靠强 > 0.01) {
        const 倾侧比 = Math.max(-1, Math.min(1, (ox * (头靠 >= 0 ? 1 : -1)) / (1.05 * 胖)));
        const 外侧涌高 = Math.max(0, 倾侧比) * 0.34 - Math.max(0, -倾侧比) * 0.14;
        px += (前靠权 * 0.26 + 边界层流 * 0.48) * 头靠;
        pz += 前靠权 * 靠强 * 0.14;
        py *= 1.0 + 靠强 * (外侧涌高 * 顶权 + 前靠权 * 0.14);
      }

      px += 抖动横 * 边界层流;

      // 攻击：史莱姆脑袋直接向上化形拉长并猛变出一颗巨大平头黄软泥大锤横砸或前砸对手！
      if ((是攻击 || 是普攻) && v < 0.56) {
        const uHead = (0.56 - v) / 0.56; // 0=肩颈过渡, 1=最顶锤头顶盖
        const 化锤权 = Math.min(1, 攻蓄力 * 0.72 + 攻出击 * 1.15);
        const 锤柄缩 = uHead < 0.58 ? Math.sin((uHead / 0.58) * Math.PI) * 0.52 : 0;
        const 锤头涨 = 平滑阶跃(0.50, 0.70, uHead) * Math.sin(Math.min(1, Math.max(0.18, (1.0 - uHead) / 0.36)) * Math.PI * 0.5);
        const 锤头方棱 = 1.0 + 锤头涨 * 0.22 * (Math.pow(Math.abs(Math.sin(theta)), 2.5) + Math.pow(Math.abs(Math.cos(theta)), 2.5));
        const 锤水平移X = 是攻击 ? (-攻向 * 0.68 * 攻蓄力 + 攻向 * 1.88 * 攻出击) * Math.pow(uHead, 1.12) : 0;
        const 锤前移Z = 是普攻 ? (-0.52 * 攻蓄力 + 1.85 * 攻出击) * Math.pow(uHead, 1.12) : 0;
        const 锤高抬 = (0.56 * Math.sin(uHead * Math.PI * 0.55) * 攻蓄力 + 0.44 * Math.sin(uHead * Math.PI * 0.62) * 攻出击) * 胖;
        const 锤桶高度 = uHead > 0.55 ? (uHead - 0.76) * 0.62 * 化锤权 * 胖 : 0;

        px = px * (1 - 锤柄缩 * 化锤权) * (1 + 锤头涨 * 1.12 * 化锤权 * 锤头方棱) + 锤水平移X;
        pz = pz * (1 - 锤柄缩 * 化锤权) * (1 + 锤头涨 * 0.64 * 化锤权 * 锤头方棱) + 锤前移Z;
        py += 锤高抬 + 锤桶高度;
      }

      if (重创.激活) {
        const 向压 = Math.max(0, -ox * 重创.推向) * 0.30;
        const 飞溅 = Math.max(0, ox * 重创.推向) * 0.48 * (0.3 + 顶权 * 0.7);
        const 凹纹 = Math.sin(oz * 5.2 + oy * 6.5) * 0.14 * 重创.震波;
        px += 重创.推向 * (飞溅 + 向压 * 0.35) * 重创.包络 + 凹纹;
        py *= Math.max(0.42, 1.0 - 重创.扁压 * 0.30 + 飞溅 * 0.28);
        pz += Math.sin(theta * 3) * 0.15 * 重创.包络;
      }

      if (扭转绕Y !== 0) {
        const 拧角 = 扭转绕Y * (0.25 + (1 - 接权) * 0.85);
        const cs = Math.cos(拧角);
        const sn = Math.sin(拧角);
        const rx = px * cs + pz * sn;
        const rz = -px * sn + pz * cs;
        px = rx;
        pz = rz;
      }
      if (翻滚绕Z !== 0) {
        const cs = Math.cos(翻滚绕Z * (1 - 接权 * 0.5));
        const sn = Math.sin(翻滚绕Z * (1 - 接权 * 0.5));
        const rx = px * cs - py * sn;
        const ry = px * sn + py * cs;
        px = rx;
        py = ry;
      }

      const 坡高 = 实时坡高(px, pz);
      py += 弹跳高 + 坡高 * 接权 + 坡高 * (1 - 接权) * 0.45;
      if (!空中态 && 弹跳高 <= 0.02 && v > 0.7) {
        py = Math.max(坡高 + 0.014, py);
      } else if (!环境?.车体世界坐标) {
        py = Math.max(坡高 + 0.018, py);
      }

      arr[p3] = px;
      arr[p3 + 1] = py;
      arr[p3 + 2] = pz;

      // 实时滚动表皮液体流光纹
      uvArr[p2] = this.原始UV[p2] + Math.sin(this.滑波相 * 0.45 + nz * 2) * 0.032;
      uvArr[p2 + 1] = this.原始UV[p2 + 1] - this.液纹V;
    }
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    缝合环形法线(geom, this.外径分段, this.外高度层, true);

    // ---------------------------------------------------------
    // 2. 第二层内流琥珀液团 + 深橙内脏核 + 热对流气泡 + 尾流夹断小液滴（含惯性滞后相位）
    // ---------------------------------------------------------
    const 中地高 = 高中;
    const 核前涌Z = Math.max(0, this.内核滞后Z) * 0.54;
    const 核前高Y = Math.max(0, this.内核滞后Z) * 0.14 + Math.abs(this.内核滞后X) * 0.06;

    if (this.内流液网格) {
      const 内几 = this.内流液网格.geometry;
      const 内pos = 内几.getAttribute('position') as THREE.BufferAttribute;
      const 内arr = 内pos.array as Float32Array;
      for (let i = 0; i < this.内流层比.length; i++) {
        const p3 = i * 3;
        const ox = this.内流原顶[p3];
        const oy = this.内流原顶[p3 + 1];
        const oz = this.内流原顶[p3 + 2];
        const th = this.内流圆角[i];
        const 层 = this.内流层比[i];
        const 浪 = Math.sin(this.漂波相 * 1.12 - 0.5 + Math.cos(th * 2) * 2 + 层 * 4) * (0.048 + 漂移强度 * 0.072) * 软弹跳;
        const 前流比 = Math.max(0, Math.min(1, oz / (0.85 * 胖) + 0.35));
        const 内宽收 = Math.min(1.04, 宽倍 * 0.88);
        const 泡浪 = 层 < 0.48 ? Math.max(0, 1 - 层 / 0.48) : 0;
        const 锤涌X = 是攻击 && 泡浪 > 0 ? (-攻向 * 0.56 * 攻蓄力 + 攻向 * 1.56 * 攻出击) * Math.pow(泡浪, 1.15) : 0;
        const 锤涌Y = 是攻击 && 泡浪 > 0 ? (0.48 * 攻蓄力 + 0.36 * 攻出击) * 泡浪 : 0;
        const 锤涌头 = 是攻击 && 层 < 0.24 ? (1 + (攻蓄力 * 0.55 + 攻出击 * 0.95) * Math.sin((1 - 层 / 0.24) * Math.PI * 0.75)) : 1.0;
        const 内垂腹 = 腾空垂度 > 0.01 && 层 > 0.56 ? 腾空垂度 * Math.pow((层 - 0.56) / 0.44, 1.2) * 0.18 * 胖 : 0;
        const ix = ox * (内宽收 + 浪) * 锤涌头 + 前流比 * this.内核滞后X * 0.28 + 抖动横 * 0.65 + 锤涌X;
        const iy = Math.max(0.05, oy * 实高倍 * (1 + Math.max(0, this.内核滞后Z) * 前流比 * 0.28) + 浪 * 0.8 + 弹跳高 + 中地高 + 锤涌Y - 内垂腹);
        const iz = (oz >= 0 ? oz * (1 + 纵向拉长 * 0.54) : oz * Math.min(1.55, 尾拖长倍 * 0.76)) + 核前涌Z * 0.65 + (是急刹 ? 0.24 : -纵涌 * 0.14);
        内arr[p3] = ix;
        内arr[p3 + 1] = iy;
        内arr[p3 + 2] = iz;
      }
      内pos.needsUpdate = true;
      缝合环形法线(内几, this.内径分段, this.内高度层, true);
    }

    if (this.内脏核) {
      const 核X = this.内核滞后X * 0.28 + 抖动横 * 0.65 + (重创.激活 ? 重创.推向 * 0.22 * 重创.包络 : 0);
      const 核Y = Math.max(0.18, 0.44 * 实高倍 + 核前高Y + 弹跳高 + 中地高 + Math.sin(时间 * 8.5) * 0.055 * 软弹跳);
      const 核Z = -0.04 + 核前涌Z + (是急刹 ? 0.30 : -纵涌 * 0.16);
      this.内脏核.position.set(核X, 核Y, 核Z);
      this.内脏核.scale.set(
        Math.max(0.75, 宽倍 * 0.96),
        Math.max(0.52, 0.85 * 实高倍 + Math.max(0, this.内核滞后Z) * 0.16),
        1.22 + Math.max(0, 纵向拉长) * 0.38
      );
      this.内脏核.rotation.set(-Math.max(0, this.内核滞后Z) * 0.16 + 纵涌 * 0.22, this.内核滞后X * 0.22 + 扭转绕Y * 0.6, -this.内核滞后X * 0.14 + 翻滚绕Z * 0.4);
    }

    // 封闭热对流与剪切环流气泡：中心上升 -> 顶部后掠 -> 尾部回沉 -> 底部前涌
    for (const b of this.气泡列表) {
      const 环相 = (时间 * b.飘速 * 0.55 + b.相位) * 亡静;
      const 对流Y = Math.sin(环相) * b.环流径 * 软弹跳;
      const 对流Z = Math.cos(环相) * (b.环流径 * 1.15 + Math.min(0.18, 有效速度 * 0.004)) * 亡静;
      const 涡角 = (Math.sin(时间 * 1.4 + b.相位) * 0.28 + 漂移强度 * 0.32 * Math.sin(时间 * 2.2 + b.相位)) * 亡静;
      const cs = Math.cos(涡角);
      const sn = Math.sin(涡角);
      const 旋X = b.基准X * cs - b.基准Z * sn;
      const 旋Z = b.基准X * sn + b.基准Z * cs;
      const 泡前比 = Math.max(0, Math.min(1, 旋Z / (0.8 * 胖) + 0.3));
      const bx = 旋X * 宽倍 * 0.84 + 泡前比 * this.内核滞后X * 0.24 + Math.cos(时间 * 3.2 + b.相位) * 0.036 * 亡静 + 抖动横 * 0.45;
      const by = Math.max(0.09, (b.基准Y + 对流Y) * 实高倍 + 弹跳高 + 中地高);
      const bz = 旋Z * 长倍 + 对流Z + 核前涌Z * 0.55 + (是急刹 ? 0.18 : 0);
      b.mesh.position.set(bx, by, bz);
      const 泡脉动 = 1 + Math.sin(时间 * 5.2 + b.相位) * 0.14 * 亡静 + (重创.激活 ? Math.abs(重创.震波) * 0.38 : 0);
      const 流速拉 = 1 + Math.min(0.32, 有效速度 * 0.006);
      b.mesh.scale.set(泡脉动 / Math.sqrt(流速拉), 泡脉动 * Math.max(0.7, 实高倍), 泡脉动 * 流速拉);
    }

    // 尾流瑞利夹断微滴（高速滑行、漂移或急停回弹时从尾尖拉出并贴地跟随轨迹）
    const 尾滴显强度 = Math.max(0, Math.min(1, (有效速度 - 6) / 18 + 漂移强度 * 0.55 + (重创.激活 ? 0.8 : 0)));
    for (let i = 0; i < this.尾滴列表.length; i++) {
      const dObj = this.尾滴列表[i];
      const 活跃 = !空中态 && !是死亡 && 尾滴显强度 > 0.08;
      dObj.mesh.visible = 活跃;
      if (活跃) {
        const 周期 = (时间 * 2.8 + dObj.相位) % 1.0;
        const 拖距 = (dObj.延迟距 + 周期 * 0.65 * 尾滴显强度) * 尾拖长倍;
        this.查局部轨迹(拖距, 轨点);
        const 夹断缩 = Math.sin(周期 * Math.PI) * (0.65 + 0.55 * 尾滴显强度);
        const dx = 轨点.x + dObj.偏X * (1 + 漂移强度 * 0.5);
        const dy = 实时坡高(dx, 轨点.z) + dObj.基半径 * 0.45 * 夹断缩;
        dObj.mesh.position.set(dx, dy, 轨点.z);
        dObj.mesh.rotation.y = Math.max(-0.5, Math.min(0.5, -轨点.斜率x));
        dObj.mesh.scale.set(夹断缩, 0.45 * 夹断缩, (1.25 + 速度拉伸 * 0.9) * 夹断缩);
      }
    }

    // 腾空 / 复原下垂胶状物（多尺度粘稠拉丝 + 底部坠珠 + 沿丝滑落腰珠，受风阻后掠并保证不穿地）
    const 是外部托举空中 = !!环境?.车体世界坐标 && (!!环境?.是否腾空 || 复位在途);
    const 胶风掠X = Math.min(0.62, 有效速度 * 0.014 + Math.max(0, 冲刺前涌) * 0.28);
    const 胶风摆Z = -Math.min(0.45, 复位横移速度 * 0.14) - 头靠 * 0.22;
    for (let i = 0; i < this.垂胶丝列表.length; i++) {
      const tObj = this.垂胶丝列表[i];
      const 活跃 = !是死亡 && 腾空垂度 > 0.04;
      if (!活跃) {
        tObj.组.visible = false;
        continue;
      }

      const 悬缩 = 1.0 - 腾空垂度 * 0.15;
      let ax = tObj.锚X * 宽倍 * 悬缩 + 抖动横 * 0.35;
      let az = (tObj.锚Z >= 0 ? tObj.锚Z * (1 + 纵向拉长 * 0.50) : tObj.锚Z * Math.min(1.5, 尾拖长倍 * 0.72)) * 悬缩;
      if (扭转绕Y !== 0) {
        const 拧角 = 扭转绕Y * 0.75;
        const cs = Math.cos(拧角);
        const sn = Math.sin(拧角);
        const rx = ax * cs + az * sn;
        const rz = -ax * sn + az * cs;
        ax = rx;
        az = rz;
      }
      const 底心权 = Math.max(0, 1 - tObj.径比);
      const 底沉 = 腾空垂度 * (0.20 + 0.22 * 底心权) * 胖;
      const 坡高 = 实时坡高(ax, az);
      const 根Y = Math.max(坡高 + 0.045, 0.015 * 实高倍 - 底沉 + 弹跳高 + 坡高 * 0.65 + 0.045);

      const 珠底余量 = 0.095 * tObj.基础粗;
      const 垂高净空 = 是外部托举空中
        ? Math.max(0.48, (环境?.飞行高度 ?? 1.05) * 0.88)
        : 根Y - (坡高 + 0.025 + 珠底余量);
      if (垂高净空 < 0.06) {
        tObj.组.visible = false;
        continue;
      }

      tObj.组.visible = true;
      tObj.组.position.set(ax, 根Y, az);

      const 目标丝长 = tObj.基础长 * (0.48 + 0.78 * 腾空垂度) * (1 + 0.16 * Math.sin(时间 * 5.4 + tObj.相位));
      const 丝长 = Math.min(目标丝长, 垂高净空);
      const 粗度 = tObj.基础粗 * (0.72 + 0.36 * 腾空垂度) * Math.min(1.2, 丝长 / Math.max(0.18, tObj.基础长 * 0.6));
      const 摆X = 胶风掠X + Math.sin(时间 * 4.2 + tObj.相位) * (0.09 + 0.07 * 腾空垂度);
      const 摆Z = 胶风摆Z + Math.cos(时间 * 3.7 + tObj.相位 * 1.3) * (0.11 + 0.08 * 腾空垂度);
      tObj.组.rotation.set(摆X, 0, 摆Z);

      tObj.胶丝.scale.set(粗度, 丝长, 粗度);
      const 珠缩 = Math.max(0.28, 粗度 * (0.95 + 0.14 * Math.sin(时间 * 6.2 + tObj.相位)));
      tObj.垂珠.position.set(0, -Math.max(0.01, 丝长 - 0.04 * 珠缩), 0);
      tObj.垂珠.scale.setScalar(珠缩);

      if (tObj.腰珠) {
        const 滑相 = (时间 * 1.65 + tObj.相位 * 0.5) % 1.0;
        const 珠微缩 = 粗度 * (0.65 + 0.35 * Math.sin(滑相 * Math.PI));
        tObj.腰珠.visible = 丝长 > 0.18;
        tObj.腰珠.position.set(0, -丝长 * (0.22 + 滑相 * 0.62), 0);
        tObj.腰珠.scale.setScalar(Math.max(0.2, 珠微缩));
      }
    }

    // ---------------------------------------------------------
    // 3. 前脸随着凸起的额头和漂移方向往前靠
    // ---------------------------------------------------------
    const 张嘴度 = 是死亡 && 亡态 ? Math.max(0.26, 1.0 + 0.42 * 亡态.蓄 - 0.74 * 亡态.倒) : 是吟唱 ? 1.35 + Math.sin(时间 * 5.2) * 0.22 : (重创.激活 ? 1.78 + Math.abs(重创.震波) * 0.35 : 加速中 ? 1.42 + Math.sin(时间 * 18) * 0.18 : 是急刹 ? 0.65 : 是冲线 ? 1.56 : 1.0 + Math.sin(时间 * 3.8) * 0.16);
    const 前脸俯角 = 是急刹 ? -0.26 : 是吟唱 ? -0.45 : 是死亡 && 亡态 ? -0.14 * 亡态.倒 : 加速中 ? 0.18 : 0;
    const 前脸倾角Z = -头靠 * 0.14 + 翻滚绕Z * 0.5 - 攻向 * 0.24 * 攻出击;
    const 嘴横半宽 = 0.276 * 胖 * (1.42 + 额外摊宽 * 0.18 + (重创.激活 ? 0.32 : 0));
    const 嘴下缘余量 =
      0.14 +
      0.285 * 胖 * 0.56 * 张嘴度 +
      Math.abs(Math.sin(-0.14 + 前脸倾角Z)) * 嘴横半宽 +
      Math.abs(Math.sin(前脸俯角)) * 0.22 +
      0.035 * 胖;
    const 头探X = 头靠 * 0.44 + 抖动横 * 0.55;
    const 头探Z = 0.88 * 胖 * (1 + 纵向拉长 * 0.52) + Math.max(0, 冲刺前涌) * 0.42 + Math.abs(头靠) * 0.14 + (是普攻 ? 0.62 * 攻出击 : 0);
    const 贴地保底头Y = 高前 * 0.85 + 嘴下缘余量 + 0.025;
    const 基础头Y = 0.52 * 实高倍 * (1 + Math.max(0, 冲刺前涌) * 0.18 + Math.abs(头靠) * 0.10) + 弹跳高 + 高前 * 0.85;
    const 头Y = Math.max(贴地保底头Y, 是死亡 && 亡态 ? (0.24 * (1 - 亡态.倒) + 0.18 * 亡态.倒 + 高前 * 0.85) : 基础头Y);
    this.前脸组.position.set(头探X, 头Y, 头探Z);
    this.前脸组.rotation.set(
      前脸俯角,
      头靠 * 0.32 + 扭转绕Y * 0.8 + 攻向 * (攻出击 * 0.42 - 攻蓄力 * 0.28),
      前脸倾角Z
    );

    if (this.左瞳 && this.右瞳) {
      if (是打晕 || 重创.激活) {
        this.左瞳.position.set(Math.cos(时间 * 16) * 0.055, Math.sin(时间 * 16) * 0.055, 0);
        this.右瞳.position.set(Math.cos(-时间 * 18) * 0.045, Math.sin(-时间 * 18) * 0.045, 0);
      } else {
        const 眼盯 = 侧偏 * 0.05;
        this.左瞳.position.set(眼盯, Math.sin(时间 * 4) * 0.015 * 亡静, 0);
        this.右瞳.position.set(眼盯 * 0.85, -Math.sin(时间 * 4) * 0.012 * 亡静, 0);
      }
      const 瞳张 = 是死亡 && 亡态 ? 1.0 - 0.82 * 亡态.倒 : 重创.激活 ? 1.45 : 加速中 ? 1.24 : 是急刹 ? 0.72 : 1.0;
      this.左眼组.scale.set(重创.激活 ? 1.32 : 1, 瞳张, 1);
      this.右眼组.scale.set(重创.激活 ? 0.75 : 1, 瞳张 * (重创.激活 ? 1.22 : 1), 1);
    }

    if (this.大嘴) {
      this.大嘴.scale.set(1.42 + 额外摊宽 * 0.18 + (重创.激活 ? 0.32 : 0), 0.54 * 张嘴度, 0.60);
    }
    if (this.嘴唇圈) {
      this.嘴唇圈.scale.set(1.42 + 额外摊宽 * 0.18 + (重创.激活 ? 0.32 : 0), 0.56 * 张嘴度, 0.72);
    }
    const 嘴挂起Y = -0.09 - Math.max(0, 张嘴度 - 1) * 0.04;
    const 口水离地净高 = Math.max(
      0.02,
      头Y - 高前 * 0.85 + 嘴挂起Y - Math.max(0, Math.sin(前脸俯角)) * 0.22 - Math.abs(Math.sin(前脸倾角Z)) * 0.20 * 胖 - 0.042 * 胖
    );
    const 最大拉丝倍 = Math.max(0.08, 口水离地净高 / 0.165);
    const 死亡收口水 = 是死亡 && 亡态 ? 亡态.倒 > 0.75 : false;
    for (const k of this.口水丝列表) {
      k.组.visible = !死亡收口水;
      const 目标丝长 = (0.85 + 张嘴度 * 0.40 + 漂移强度 * 0.24 + Math.sin(时间 * 8.5 + k.相位) * 0.16 * 亡静) * k.长倍率;
      const 拉丝长 = Math.min(目标丝长, 最大拉丝倍) * (是死亡 && 亡态 ? Math.max(0.15, 1 - 亡态.倒) : 1);
      const 口水摆Z = (-头靠 * 0.26 + Math.sin(时间 * 7.5 + k.相位) * (0.12 + 漂移强度 * 0.14 + (重创.激活 ? 0.42 : 0))) * 亡静;
      const 口水甩X = (是急刹 ? -0.28 : Math.min(0.58, 有效速度 * 0.012 + Math.max(0, 冲刺前涌) * 0.45)) * 亡静;
      k.组.position.set(k.侧X, 嘴挂起Y, 0.215);
      k.组.rotation.set(口水甩X, 0, 口水摆Z);
      const 颈细 = 1 / Math.sqrt(Math.max(0.45, 拉丝长));
      k.柱.scale.set(颈细, 拉丝长, 颈细);
      k.滴.position.y = -0.15 * 拉丝长;
      k.滴.scale.setScalar(Math.min(1.2, 0.78 + 拉丝长 * 0.16));
    }

    // ---------------------------------------------------------
    // 4. 后裙挂架沿着此前世界轨迹尾端顺滑跟随（随尖扁长尾往后延展）
    // ---------------------------------------------------------
    const 后挂距 = 1.68 * 胖 * 尾拖长倍;
    this.查局部轨迹(后挂距, 轨点);
    const 后裙Y = 0.09 * 高倍 * Math.max(0.65, 1 - Math.max(0, 冲刺前涌) * 0.24) + 弹跳高 + 高后;
    this.后裙挂架.position.set(轨点.x, 后裙Y, 轨点.z);
    this.后裙挂架.rotation.set(
      是冲线 ? 0.4 : Math.max(-0.16, 纵向拉长 * 0.1),
      Math.max(-0.45, Math.min(0.45, -轨点.斜率x * 0.8)),
      0
    );

    // ---------------------------------------------------------
    // 5. 漂移地面触点贴地跟随轨迹留痕
    // ---------------------------------------------------------
    const 贴地状态 = !空中态 && !是冲线 && !是复位 && !是死亡 && 弹跳高 < 0.08;
    if (this.漂移触点组.length >= 3) {
      this.漂移触点组[0].贴地 = 贴地状态;
      this.漂移触点组[1].贴地 = 贴地状态;
      this.漂移触点组[2].贴地 = 贴地状态;
    }
    this.查局部轨迹(0.25, 轨点);
    this.左裙挂点.position.set(0.96 * 胖 * 宽倍 + 轨点.x, 0.02 + 高左 + 弹跳高, 轨点.z);
    this.右裙挂点.position.set(-0.96 * 胖 * 宽倍 + 轨点.x, 0.02 + 高右 + 弹跳高, 轨点.z);

    // ---------------------------------------------------------
    // 6. 世界空间地面暂留亮黄粘液摊痕（紧贴身后轨迹铺开并慢慢融化淡掉）
    // ---------------------------------------------------------
    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.3);
        const 后飘速度 = 有效速度 < 3 ? 8.5 : 0;
        if (后飘速度 > 0) {
          g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);
        }

        this._临时前向向量.copy(g.世界坐标);
        this.模型组.worldToLocal(this._临时前向向量);
        g.mesh.position.copy(this._临时前向向量);
        g.mesh.quaternion.copy(this._临时逆模型四元数).multiply(g.世界四元数);
        const 化开 = 1.0 + 进度 * 0.18;
        const 缩薄 = Math.max(0.25, 1.0 - 进度 * 0.65);
        g.mesh.scale.set(化开 * g.保存宽, 缩薄, 化开 * g.保存长);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 留痕条件 = (有效速度 > 6 || 加速中 || 漂移强度 > 0.2) && 贴地状态;
    const 采样间隔 = 是大喷 ? 0.026 : 漂移强度 > 0.25 ? 0.028 : 0.044;
    if (留痕条件) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        可用.世界坐标.copy(this._当前世界坐标).addScaledVector(this._临时后向向量, 0.25);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(this._临时后向向量);
        可用.材质.color.setHex(是大喷 ? 0xfef08a : 0xfacc15);
        可用.初始透明度 = 漂移强度 > 0.25 ? 0.5 : 是大喷 ? 0.44 : 0.34;
        可用.存活时间 = 0;
        可用.寿命 = 漂移强度 > 0.25 ? 0.85 : 0.55;
        可用.保存宽 = 宽倍 * 0.94;
        可用.保存长 = 长倍 * 0.9;
      }
    }
  }
}
