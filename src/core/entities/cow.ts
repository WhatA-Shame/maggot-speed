import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  _临时向量,
  _临时向量2,
  _临时逆四元数,
  _临时模型四元数,
  _临时矩阵A,
  计算三段侧踹阶段,
  计算三段侧踹髋四元数,
  获取局部地面高度,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

let _大汉皮肤纹理: THREE.CanvasTexture | null = null;
function 获取大汉皮肤纹理(): THREE.CanvasTexture {
  if (_大汉皮肤纹理) return _大汉皮肤纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ce8e62');
  grad.addColorStop(0.5, '#dca074');
  grad.addColorStop(1, '#c48155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 粗糙古铜肌理、细密毛孔与自然肌肉阴影
  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 41.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 73.7) * 0.5 + 0.5) * 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 72, 38, 0.16)' : 'rgba(246, 198, 160, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, 0.9 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 自然短细底毛纹理（顺着皮纹微微倾斜，绝不画成缠绕藤蔓）
  ctx.strokeStyle = 'rgba(28, 20, 14, 0.34)';
  ctx.lineWidth = 1.0;
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 97.1 + 1.2) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 53.9 + 0.7) * 0.5 + 0.5) * 256;
    const lean = ((i % 5) - 2) * 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y + 4.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _大汉皮肤纹理 = tex;
  return tex;
}

let _人字拖鞋底纹理: THREE.CanvasTexture | null = null;
function 获取人字拖鞋底纹理(): THREE.CanvasTexture {
  if (_人字拖鞋底纹理) return _人字拖鞋底纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  for (let y = -64; y < 320; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(0, y + 64);
    ctx.stroke();
  }

  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(10, 206, 108, 8);
  ctx.fillRect(14, 220, 100, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _人字拖鞋底纹理 = tex;
  return tex;
}

interface 牛腿骨骼组 {
  骨_髋: THREE.Bone;
  骨_大腿肌: THREE.Bone;
  骨_膝: THREE.Bone;
  骨_膝弹: THREE.Bone;
  骨_小腿肌: THREE.Bone;
  骨_踝: THREE.Bone;
  拖鞋枢: THREE.Group;
}

export class 大脚牛模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 胯骨组!: THREE.Group;
  private 骨_胯!: THREE.Bone;
  private 连体下身!: THREE.SkinnedMesh;
  private 左腿!: 牛腿骨骼组;
  private 右腿!: 牛腿骨骼组;

  private 牛身枢!: THREE.Group;
  private 左胸肌!: THREE.Mesh;
  private 右胸肌!: THREE.Mesh;
  private 牛头枢!: THREE.Group;
  private 牛下巴!: THREE.Mesh;
  private 鼻环枢!: THREE.Group;
  private 左牛耳!: THREE.Mesh;
  private 右牛耳!: THREE.Mesh;
  private 左牛瞳!: THREE.Mesh;
  private 右牛瞳!: THREE.Mesh;
  private 左大臂枢!: THREE.Group;
  private 左小臂枢!: THREE.Group;
  private 右大臂枢!: THREE.Group;
  private 右小臂枢!: THREE.Group;
  private 牛尾枢!: THREE.Group;

  private 步态相位 = 0;
  private 热身计时 = 0;
  private 上帧左着地 = true;
  private 上帧右着地 = true;
  private 火花计时 = 0;
  private 惯性 = new 角色惯性器();

  // 二阶弹簧阻尼状态：消除腰腹/髋部连接抖动 + 膝关节弹性形变 + 拖鞋物理碰撞角速度
  private 平滑支撑Y = 0;
  private 稳重心横移X = 0;
  private 稳胯骨侧倾Z = 0;
  private 上身升Y = 0;
  private 上身升Y速 = 0;
  private 上身退Z = 0;
  private 上身退Z速 = 0;
  private 上身偏X = 0;
  private 上身偏X速 = 0;
  private 上身仰X = 0;
  private 上身仰X速 = 0;
  private 上身歪Z = 0;
  private 上身歪Z速 = 0;

  private 左膝弹 = 0;
  private 左膝弹速 = 0;
  private 右膝弹 = 0;
  private 右膝弹速 = 0;

  private 左鞋角 = 0;
  private 左鞋角速 = 0;
  private 右鞋角 = 0;
  private 右鞋角速 = 0;
  private 上帧左脚X = 0;
  private 上帧右脚X = 0;
  private 上帧左腿X = 0;
  private 上帧右腿X = 0;
  private 漂移权重 = 0;
  private 平滑漂移向 = 1;

  private 火花池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
  }[] = [];

  private 尘灰池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始大小: number;
    初始透明度: number;
  }[] = [];

  private 残影队列: {
    mesh: THREE.Group;
    材质组: THREE.MeshBasicMaterial[];
    左大腿角X: number;
    左大腿角Z: number;
    左小腿角X: number;
    右大腿角X: number;
    右大腿角Z: number;
    右小腿角X: number;
    左大腿: THREE.Group;
    左小腿: THREE.Group;
    右大腿: THREE.Group;
    右小腿: THREE.Group;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始透明度: number;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('cow', '大脚牛', '');
    this.参数 = { 腿长倍率: 1.0, 腿粗倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '腿长倍率', 名称: '大长腿高', 类型: '数字', 最小值: 0.85, 最大值: 1.22, 步长: 0.05, 默认值: 1.0 },
      { 键: '腿粗倍率', 名称: '抠脚粗壮', 类型: '数字', 最小值: 0.80, 最大值: 1.30, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const lg = this.参数.腿长倍率 || 1.0;
    const tk = this.参数.腿粗倍率 || 1.0;

    const 大腿长 = 0.77 * lg;
    const 小腿长 = 0.77 * lg;
    const 脚踝高 = 0.14;
    const 胯基高 = 大腿长 + 小腿长 + 脚踝高; // 约 1.68m

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    const 皮肤材 = new THREE.MeshStandardMaterial({
      map: 获取大汉皮肤纹理(),
      roughness: 0.72,
      metalness: 0.03,
    });
    const 肌肉深影材 = 粗糙着色(0xa9663e);
    const 黑腿毛材 = 粗糙着色(0x1b1511);
    const 脚趾甲材 = 光滑着色(0xe7dec8);
    const 拖鞋底材 = new THREE.MeshStandardMaterial({
      map: 获取人字拖鞋底纹理(),
      roughness: 0.48,
      metalness: 0.04,
    });
    const 拖鞋边材 = 光滑着色(0x0369a1);
    const 拖鞋带材 = 光滑着色(0x38bdf8);

    const 深棕腰带材 = 粗糙着色(0x3c2415);
    const 运动短裤材 = 粗糙着色(0x272320);
    const 铜腰带扣材 = 金属着色(0xf59e0b);
    const 鼻子深肉材 = 粗糙着色(0x9a5533);
    const 深鼻孔材 = 粗糙着色(0x2b140d);
    const 金鼻环材 = 金属着色(0xfbbf24);
    const 牛角材 = 光滑着色(0xfef3c7);
    const 眼白材 = 光滑着色(0xffffff);
    const 黑瞳材 = 粗糙着色(0x111111);
    const 金属灰 = 金属着色(0x475569);

    // 自然短细汗毛几何（短锥针微向前下倾斜，彻底告别藤蔓一样缠绕的毛）
    const 单根短毛几何 = new THREE.ConeGeometry(0.0028, 0.028, 4);
    单根短毛几何.translate(0, 0.014, 0);

    const 撒自然短毛 = (
      父骨: THREE.Object3D,
      数量: number,
      局部Y起: number,
      局部Y终: number,
      半径函数: (u: number, ang: number) => { rx: number; rz: number },
      种子基: number,
      长度倍 = 1.0
    ) => {
      const inst = new THREE.InstancedMesh(单根短毛几何, 黑腿毛材, 数量);
      const dummy = new THREE.Object3D();
      const 朝向 = new THREE.Vector3();
      const 上轴 = new THREE.Vector3(0, 1, 0);
      const 四元 = new THREE.Quaternion();
      for (let i = 0; i < 数量; i++) {
        const u = (i * 0.6180339 + 种子基 * 0.13) % 1;
        const ang = (i * 2.39996 + 种子基 * 1.7) % (Math.PI * 2);
        const yPos = 局部Y起 + u * (局部Y终 - 局部Y起);
        const { rx, rz } = 半径函数(u, ang);
        dummy.position.set(Math.cos(ang) * rx * 0.96, yPos, Math.sin(ang) * rz * 0.96);
        // 贴皮微朝下斜生出，像真实腿毛一样服帖自然
        朝向.set(Math.cos(ang) * 0.72, -0.65, Math.sin(ang) * 0.72).normalize();
        四元.setFromUnitVectors(上轴, 朝向);
        dummy.quaternion.copy(四元);
        const s = (0.75 + ((i * 19) % 8) * 0.06) * 长度倍;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      父骨.add(inst);
    };

    // -----------------------------------------
    // 一+二、整块无缝连体腰胯臀部与双巨腿骨骼蒙皮（彻底告别积木球胯与裤腿缝！）
    // -----------------------------------------
    this.胯骨组 = new THREE.Group();
    this.胯骨组.position.set(0, 胯基高, 0);
    this.总枢.add(this.胯骨组);

    const 皮腰带 = new THREE.Mesh(new THREE.CylinderGeometry(0.355 * tk, 0.355 * tk, 0.095, 22), 深棕腰带材);
    皮腰带.scale.set(1.13, 1.0, 0.88);
    皮腰带.position.set(0, 0.21, 0);
    this.胯骨组.add(皮腰带);

    const 铜腰带扣 = new THREE.Mesh(new THREE.BoxGeometry(0.15 * tk, 0.105, 0.055), 铜腰带扣材);
    铜腰带扣.position.set(0, 0.21, 0.315 * tk);
    this.胯骨组.add(铜腰带扣);

    const 鞋厚 = 0.072;
    const 鞋面高 = -脚踝高 + 鞋厚;
    const xHip = 0.265 * tk;
    const yHip = -0.04;

    const 大腿剖面半径 = (u: number) => {
      const base =
        u < 0.16
          ? 0.238 + (u / 0.16) * 0.042
          : u < 0.62
            ? 0.280 - ((u - 0.16) / 0.46) * 0.042
            : 0.238 - ((u - 0.62) / 0.38) * 0.058;
      const 股四头肌前凸 = Math.exp(-Math.pow((u - 0.50) / 0.28, 2)) * 0.038;
      return {
        rx: tk * base * 0.96,
        rz: tk * (base * 1.06 + 股四头肌前凸),
        前移z: 股四头肌前凸 * 0.45 * tk,
      };
    };

    const 小腿剖面半径 = (u: number) => {
      const 腓肠肌鼓 = Math.exp(-Math.pow((u - 0.34) / 0.22, 2)) * 0.088;
      const 膝下收腰 = -Math.exp(-Math.pow((u - 0.10) / 0.09, 2)) * 0.012;
      const base = 0.184 - u * 0.070 + 腓肠肌鼓 + 膝下收腰;
      const 后移z = -Math.exp(-Math.pow((u - 0.34) / 0.24, 2)) * 0.058 * tk;
      return {
        rx: tk * base * 0.98,
        rz: tk * (base * 1.08),
        前移z: 后移z,
      };
    };

    // 统一流形拓扑：24周向顶点，腰胯(7环) -> 裆部鞍桥(11点) -> 左右双腿各46环，零断层零积木！
    const N周 = 24;
    const M半 = 12;
    const 胯环数 = 7;
    const 裆桥数 = M半 - 1; // 11
    const 大腿段 = 19;
    const 小腿段 = 18;
    const 足部段 = 8;
    const 腿总环 = 大腿段 + 小腿段 + 足部段 + 1; // 46 (第0环复用胯底+裆桥)

    const posArr: number[] = [];
    const colArr: number[] = [];
    const uvArr: number[] = [];
    const sIdxArr: number[] = [];
    const sWgtArr: number[] = [];
    const triArr: number[] = [];

    const 写顶点 = (
      x: number,
      y: number,
      z: number,
      u: number,
      v: number,
      r: number,
      g: number,
      b: number,
      bw: [number, number][]
    ): number => {
      const idx = posArr.length / 3;
      posArr.push(x, y, z);
      uvArr.push(u, v);
      colArr.push(r, g, b);
      const sorted = [...bw].sort((a, b) => b[1] - a[1]);
      let sum = 0;
      const top: [number, number][] = [];
      for (let k = 0; k < 4; k++) {
        const pair = sorted[k] || [0, 0];
        top.push(pair);
        sum += pair[1];
      }
      const norm = sum || 1;
      for (let k = 0; k < 4; k++) {
        sIdxArr.push(top[k][0]);
        sWgtArr.push(top[k][1] / norm);
      }
      return idx;
    };

    const 短裤颜色 = (u短裤: number, 后侧: number): [number, number, number] => {
      if (u短裤 < 0.78) {
        const shade = 1.0 - 后侧 * 0.14;
        return [0.16 * shade, 0.18 * shade, 0.23 * shade];
      }
      if (u短裤 < 0.90) {
        return [0.22, 0.72, 0.94]; // 运动短裤天蓝包边条
      }
      const kBlend = 平滑阶跃(0.90, 1.0, u短裤);
      return [0.22 + (1 - 0.22) * kBlend, 0.72 + (1 - 0.72) * kBlend, 0.94 + (1 - 0.94) * kBlend];
    };

    // 骨骼编号：0:骨_胯, 1..6:左(髋,大腿肌,膝,膝弹,小腿肌,踝), 7..12:右(髋,大腿肌,膝,膝弹,小腿肌,踝)
    const 胯环起始: number[] = [];
    const 胯底环坐标: [number, number, number][] = [];
    for (let r = 0; r < 胯环数; r++) {
      const uP = r / (胯环数 - 1); // 0=+0.21(腰带内) .. 1=-0.04(分叉平面)
      胯环起始.push(posArr.length / 3);
      for (let p = 0; p < N周; p++) {
        const ang = (p / N周) * Math.PI * 2;
        const sA = Math.sin(ang); // +1 左, -1 右
        const cA = Math.cos(ang); // +1 前, -1 后
        const xBase = sA * tk * (0.375 + Math.sin(uP * Math.PI * 0.72) * 0.132);
        const zBaseLen = 0.285 + uP * 0.032;
        // 屁股蛋隆起（后侧左右两瓣丰满臀肌 + 中线臀沟微收）
        const 臀瓣包 =
          cA < 0
            ? Math.pow(-cA, 1.2) *
              Math.pow(Math.sin(Math.min(1, Math.abs(sA)) * Math.PI), 0.75) *
              Math.exp(-Math.pow((uP - 0.68) / 0.34, 2)) *
              0.095
            : 0;
        const 臀沟收 = cA < -0.5 ? Math.exp(-Math.pow(sA / 0.22, 2)) * uP * 0.032 : 0;
        const 裆收窄 = Math.pow(uP, 1.5) * Math.exp(-Math.pow(sA / 0.30, 2)) * 0.095;
        const zCoord = cA * tk * (zBaseLen - 裆收窄) - 臀瓣包 * tk + 臀沟收 * tk;
        const yCoord = 0.21 * (1 - uP) + yHip * uP - Math.exp(-Math.pow(sA / 0.26, 2)) * uP * 0.014;
        if (r === 胯环数 - 1) 胯底环坐标.push([xBase, yCoord, zCoord]);

        const uTex = 1 - Math.abs((p / N周) * 2 - 1);
        const [cr, cg, cb] = 短裤颜色(uP * 0.35, Math.max(0, -cA));
        const 髋随 = 平滑阶跃(0.32, 1.0, uP) * 0.56 * Math.min(1, Math.abs(sA) * 1.45 + 0.12);
        const 选髋 = sA >= 0 ? 1 : 7;
        写顶点(xBase, yCoord, zCoord, uTex, uP * 0.14, cr, cg, cb, [
          [0, 1 - 髋随],
          [选髋, 髋随],
        ]);
      }
    }

    // 裆部鞍桥（从后中心 p=12 到前中心 p=0）
    const 裆桥起始 = posArr.length / 3;
    const 裆桥坐标: [number, number, number][] = [];
    const 后中 = 胯底环坐标[M半];
    const 前中 = 胯底环坐标[0];
    for (let c = 1; c <= 裆桥数; c++) {
      const t = c / (裆桥数 + 1);
      const cx = 0;
      const cz = 后中[2] * (1 - t) + 前中[2] * t;
      const cy = -0.056 - Math.sin(t * Math.PI) * 0.022;
      裆桥坐标.push([cx, cy, cz]);
      const [cr, cg, cb] = 短裤颜色(0.45, 0.5);
      写顶点(cx, cy, cz, 0.5, 0.15, cr, cg, cb, [
        [0, 0.76],
        [1, 0.12],
        [7, 0.12],
      ]);
    }

    // 缝合胯部环面三角形（绕法朝外）
    for (let r = 0; r < 胯环数 - 1; r++) {
      const rA = 胯环起始[r];
      const rB = 胯环起始[r + 1];
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        const a = rA + p;
        const b = rB + p;
        const c = rA + pN;
        const d = rB + pN;
        triArr.push(a, b, c, c, b, d);
      }
    }

    // 构建左右分叉首环索引
    const 胯底基 = 胯环起始[胯环数 - 1];
    const 左首环: number[] = [];
    const 右首环: number[] = [];
    for (let j = 0; j < N周; j++) {
      if (j <= M半) 左首环.push(胯底基 + j);
      else 左首环.push(裆桥起始 + (j - M半 - 1));

      if (j === 0) 右首环.push(胯底基 + M半);
      else if (j < M半) 右首环.push(胯底基 + M半 + j);
      else if (j === M半) 右首环.push(胯底基);
      else 右首环.push(裆桥起始 + (裆桥数 - 1 - (j - M半 - 1)));
    }

    const 建腿拓扑 = (符号: number, 首环: number[], 骨偏移: number) => {
      let 上环 = 首环;
      const 首环坐标 = 首环.map((idx) => [posArr[idx * 3], posArr[idx * 3 + 1], posArr[idx * 3 + 2]] as [number, number, number]);
      const 心X = 符号 * xHip;

      for (let i = 1; i < 腿总环; i++) {
        const 本环: number[] = [];
        let cy = 0;
        let cz = 0;
        let rx = 0.15;
        let rz = 0.15;
        let tilt = 0;
        let isFootSole = false;
        let heelExtra = 0;
        let vTex = 0.15;
        let uShortRatio = 1.0;

        let wPelvis = 0;
        let wHip = 0;
        let wThighM = 0;
        let wKnee = 0;
        let wKneeEl = 0;
        let wCalfM = 0;
        let wAnkle = 0;

        if (i <= 大腿段) {
          const u = i / 大腿段;
          cy = yHip - u * 大腿长;
          const p = 大腿剖面半径(u);
          rx = p.rx;
          rz = p.rz;
          cz = p.前移z;
          vTex = 0.15 + u * 0.34;
          uShortRatio = u < 0.24 ? 0.35 + (u / 0.24) * 0.65 : 1.0;

          const 胯接 = 1.0 - 平滑阶跃(0.0, 0.24, u);
          const 膝过渡 = 平滑阶跃(0.74, 1.0, u);
          wPelvis = 胯接 * 0.36;
          wKnee = 膝过渡 * 0.50;
          wKneeEl = Math.exp(-Math.pow((u - 1.0) / 0.15, 2)) * 0.42;
          wThighM = Math.exp(-Math.pow((u - 0.46) / 0.24, 2)) * 0.70 * (1 - 膝过渡);
          wHip = Math.max(0.05, 1.0 - wPelvis - wKnee - wKneeEl - wThighM);
        } else if (i <= 大腿段 + 小腿段) {
          const u = (i - 大腿段) / 小腿段;
          cy = yHip - 大腿长 - u * 小腿长;
          const p = 小腿剖面半径(u);
          rx = p.rx;
          rz = p.rz;
          cz = p.前移z;
          vTex = 0.49 + u * 0.39;

          const 髋残余 = (1.0 - 平滑阶跃(0.0, 0.26, u)) * 0.50;
          const 踝过渡 = 平滑阶跃(0.78, 1.0, u);
          wHip = 髋残余;
          wKneeEl = Math.exp(-Math.pow(u / 0.16, 2)) * 0.42;
          wCalfM = Math.exp(-Math.pow((u - 0.36) / 0.20, 2)) * 0.70 * (1 - 踝过渡);
          wAnkle = 踝过渡;
          wKnee = Math.max(0.05, 1.0 - wHip - wKneeEl - wCalfM - wAnkle);
        } else {
          const f = (i - (大腿段 + 小腿段)) / 足部段;
          const 踝Y = yHip - 大腿长 - 小腿长;
          tilt = f * 1.42;
          cy = 踝Y - Math.sin(f * Math.PI * 0.5) * 0.028 - (f > 0.5 ? (f - 0.5) * 0.032 : 0);
          cz = f * 0.285 * tk;
          rx = tk * (f < 0.85 ? 0.116 + Math.sin(f * Math.PI * 0.85) * 0.052 : 0.162 * Math.max(0.03, (1 - f) / 0.15));
          rz = tk * (f < 0.38 ? 0.125 + f * 0.075 : f < 0.88 ? 0.145 - (f - 0.38) * 0.165 : 0.062 * Math.max(0.03, (1 - f) / 0.12));
          heelExtra = f < 0.45 ? Math.sin((f / 0.45) * Math.PI) * 0.058 * tk : 0;
          isFootSole = true;
          vTex = 0.88 + f * 0.12;
          wAnkle = 1.0;
        }

        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const 脚底绝对Y = yHip - (大腿长 + 小腿长) + 鞋面高 + 0.002;
        const 分叉平滑 = i <= 4 ? 平滑阶跃(0, 4, i) : 1.0;

        for (let j = 0; j < N周; j++) {
          const ang = (符号 > 0 ? 0 : Math.PI) + (j / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +1 左, -1 右
          const cA = Math.cos(ang); // +1 前, -1 后
          const rZ = cA < 0 ? rz + heelExtra : rz;

          let lx = sA * rx;
          if (lx * (-符号) > 0 && i < 大腿段) lx *= 0.92;
          let vx = 心X + lx;
          let vy = cy - cA * rZ * sinT;
          let vz = cz + cA * rZ * cosT;

          if (i <= 4) {
            const sp = 首环坐标[j];
            vx = sp[0] * (1 - 分叉平滑) + vx * 分叉平滑;
            vz = sp[2] * (1 - 分叉平滑) + vz * 分叉平滑;
            if (i <= 2) vy = sp[1] * (1 - 分叉平滑) + vy * 分叉平滑;
          }
          if (i <= 大腿段 && cA > 0) {
            vz += Math.exp(-Math.pow((i / 大腿段 - 0.96) / 0.10, 2)) * cA * 0.022 * tk;
          }
          if (isFootSole && vy < 脚底绝对Y) vy = 脚底绝对Y;

          const uTex = 1 - Math.abs((j / N周) * 2 - 1);
          const [cr, cg, cb] = uShortRatio < 1.0 ? 短裤颜色(uShortRatio, Math.max(0, -cA)) : [1, 1, 1];
          const vIdx = 写顶点(vx, vy, vz, uTex, vTex, cr, cg, cb, [
            [0, wPelvis],
            [骨偏移, wHip],
            [骨偏移 + 1, wThighM],
            [骨偏移 + 2, wKnee],
            [骨偏移 + 3, wKneeEl],
            [骨偏移 + 4, wCalfM],
            [骨偏移 + 5, wAnkle],
          ]);
          本环.push(vIdx);
        }

        for (let j = 0; j < N周; j++) {
          const jN = (j + 1) % N周;
          const a = 上环[j];
          const b = 本环[j];
          const c = 上环[jN];
          const d = 本环[jN];
          triArr.push(a, b, c, c, b, d);
        }
        上环 = 本环;
      }
    };

    建腿拓扑(1, 左首环, 1);
    建腿拓扑(-1, 右首环, 7);

    const 连体几何 = new THREE.BufferGeometry();
    连体几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    连体几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    连体几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    连体几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
    连体几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
    连体几何.setIndex(triArr);
    连体几何.computeVertexNormals();

    const 骨_胯 = new THREE.Bone();
    骨_胯.position.set(0, 0, 0);
    this.骨_胯 = 骨_胯;

    const 建腿骨链 = (符号: number): 牛腿骨骼组 => {
      const 骨_髋 = new THREE.Bone();
      骨_髋.position.set(符号 * xHip, yHip, 0);
      骨_胯.add(骨_髋);

      const 骨_大腿肌 = new THREE.Bone();
      骨_大腿肌.position.set(0, -大腿长 * 0.44, 0);
      骨_髋.add(骨_大腿肌);

      const 骨_膝 = new THREE.Bone();
      骨_膝.position.set(0, -大腿长, 0);
      骨_髋.add(骨_膝);

      const 骨_膝弹 = new THREE.Bone();
      骨_膝弹.position.set(0, 0, 0);
      骨_膝.add(骨_膝弹);

      const 骨_小腿肌 = new THREE.Bone();
      骨_小腿肌.position.set(0, -小腿长 * 0.36, 0);
      骨_膝.add(骨_小腿肌);

      const 骨_踝 = new THREE.Bone();
      骨_踝.position.set(0, -小腿长, 0);
      骨_膝.add(骨_踝);

      // 短细自然黑腿毛（从短裤下缘以下自然贴皮生长）
      撒自然短毛(
        骨_大腿肌,
        75,
        大腿长 * 0.14,
        -大腿长 * 0.46,
        (u) => {
          const p = 大腿剖面半径(0.28 + u * 0.62);
          return { rx: p.rx, rz: p.rz };
        },
        符号 > 0 ? 11 : 12,
        1.0
      );
      撒自然短毛(
        骨_小腿肌,
        110,
        小腿长 * 0.26,
        -小腿长 * 0.56,
        (u) => {
          const p = 小腿剖面半径(0.10 + u * 0.82);
          return { rx: p.rx, rz: p.rz };
        },
        符号 > 0 ? 13 : 14,
        1.05
      );

      // 五根圆润脚趾挂在 骨_踝
      const 内侧符号 = -符号;
      for (let ti = 0; ti < 5; ti++) {
        const 是大趾 = ti === 0;
        const 趾X = 内侧符号 * (0.118 - ti * 0.060) * tk;
        const 趾半径 = (是大趾 ? 0.052 : 0.036 - ti * 0.003) * tk;
        const 趾长 = (是大趾 ? 0.155 : 0.138 - ti * 0.013) * tk;
        const 趾Z = (0.275 + (是大趾 ? 0.018 : 0.012 - ti * 0.012)) * tk;

        const 脚趾组 = new THREE.Group();
        脚趾组.position.set(趾X, 鞋面高 + 趾半径 * 0.90, 趾Z);
        脚趾组.rotation.y = 内侧符号 * (是大趾 ? 0.10 : -0.035 * ti);

        const 近节 = new THREE.Mesh(new THREE.CapsuleGeometry(趾半径, 趾长 * 0.34, 5, 8), 皮肤材);
        近节.rotation.x = Math.PI / 2 + 0.08;
        近节.position.set(0, 0, 趾长 * 0.18);
        脚趾组.add(近节);

        const 远节 = new THREE.Mesh(new THREE.SphereGeometry(趾半径 * 0.96, 8, 8), 皮肤材);
        远节.scale.set(1.0, 0.85, 1.32);
        远节.position.set(0, -0.006, 趾长 * 0.48);
        脚趾组.add(远节);

        const 趾甲 = new THREE.Mesh(new THREE.SphereGeometry(趾半径 * 0.62, 6, 6), 脚趾甲材);
        趾甲.scale.set(1.1, 0.25, 0.95);
        趾甲.position.set(0, 趾半径 * 0.72, 趾长 * 0.48);
        脚趾组.add(趾甲);

        if (是大趾) {
          for (const hm of [-0.010, 0.010]) {
            const 趾毛 = new THREE.Mesh(单根短毛几何, 黑腿毛材);
            趾毛.position.set(hm, 趾半径 * 0.88, 趾长 * 0.18);
            趾毛.rotation.x = 0.65;
            趾毛.scale.set(0.65, 0.65, 0.65);
            脚趾组.add(趾毛);
          }
        }
        骨_踝.add(脚趾组);
      }

      // 天蓝塑料人字拖鞋
      const 拖鞋枢 = new THREE.Group();
      拖鞋枢.position.set(0, -脚踝高, 0.24 * tk);
      骨_踝.add(拖鞋枢);

      const 鞋底形 = new THREE.Shape();
      const sw = 0.220 * tk;
      const sl前 = 0.29 * tk;
      const sl后 = 0.50 * tk;
      鞋底形.moveTo(0, sl前);
      鞋底形.quadraticCurveTo(sw * 1.05, sl前 * 0.9, sw, 0);
      鞋底形.quadraticCurveTo(sw * 0.88, -sl后 * 0.85, 0, -sl后);
      鞋底形.quadraticCurveTo(-sw * 0.88, -sl后 * 0.85, -sw, 0);
      鞋底形.quadraticCurveTo(-sw * 1.05, sl前 * 0.9, 0, sl前);
      const 鞋底几何 = new THREE.ExtrudeGeometry(鞋底形, {
        depth: 鞋厚 - 0.016,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      鞋底几何.rotateX(-Math.PI / 2);
      鞋底几何.translate(0, 0.008, 0);
      const 拖鞋底 = new THREE.Mesh(鞋底几何, 拖鞋底材);
      拖鞋底.castShadow = true;
      拖鞋底.receiveShadow = true;
      拖鞋枢.add(拖鞋底);

      const 拖鞋边环 = new THREE.Mesh(new THREE.BoxGeometry(sw * 1.84, 0.036, (sl前 + sl后) * 0.84), 拖鞋边材);
      拖鞋边环.position.set(0, 0.032, (sl前 - sl后) * 0.5);
      拖鞋枢.add(拖鞋边环);

      const 夹趾缝X = -符号 * 0.074 * tk;
      const 夹趾缝Z = 0.13 * tk;
      const 左侧耳线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-sw * 0.90, 鞋厚 - 0.01, -0.18 * tk),
        new THREE.Vector3(-sw * 0.60, 鞋厚 + 0.14, -0.02 * tk),
        new THREE.Vector3(夹趾缝X, 鞋厚 + 0.112, 夹趾缝Z),
      ]);
      const 右侧耳线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sw * 0.90, 鞋厚 - 0.01, -0.18 * tk),
        new THREE.Vector3(sw * 0.60, 鞋厚 + 0.14, -0.02 * tk),
        new THREE.Vector3(夹趾缝X, 鞋厚 + 0.112, 夹趾缝Z),
      ]);
      const 夹趾柱线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(夹趾缝X, 鞋厚 + 0.112, 夹趾缝Z),
        new THREE.Vector3(夹趾缝X, 鞋厚 - 0.01, 夹趾缝Z + 0.02 * tk),
      ]);
      拖鞋枢.add(
        new THREE.Mesh(new THREE.TubeGeometry(左侧耳线, 10, 0.024 * tk, 6, false), 拖鞋带材),
        new THREE.Mesh(new THREE.TubeGeometry(右侧耳线, 10, 0.024 * tk, 6, false), 拖鞋带材),
        new THREE.Mesh(new THREE.TubeGeometry(夹趾柱线, 4, 0.022 * tk, 6, false), 拖鞋带材)
      );

      return { 骨_髋, 骨_大腿肌, 骨_膝, 骨_膝弹, 骨_小腿肌, 骨_踝, 拖鞋枢 };
    };

    this.左腿 = 建腿骨链(1);
    this.右腿 = 建腿骨链(-1);

    const 连体下身材 = 皮肤材.clone();
    连体下身材.vertexColors = true;
    this.连体下身 = new THREE.SkinnedMesh(连体几何, 连体下身材);
    this.连体下身.castShadow = true;
    this.连体下身.receiveShadow = true;
    this.连体下身.frustumCulled = false;
    this.连体下身.add(骨_胯);
    骨_胯.updateMatrixWorld(true);
    this.连体下身.bind(
      new THREE.Skeleton([
        骨_胯,
        this.左腿.骨_髋,
        this.左腿.骨_大腿肌,
        this.左腿.骨_膝,
        this.左腿.骨_膝弹,
        this.左腿.骨_小腿肌,
        this.左腿.骨_踝,
        this.右腿.骨_髋,
        this.右腿.骨_大腿肌,
        this.右腿.骨_膝,
        this.右腿.骨_膝弹,
        this.右腿.骨_小腿肌,
        this.右腿.骨_踝,
      ])
    );
    this.胯骨组.add(this.连体下身);

    // -----------------------------------------
    // 三、放大 50% 并自然收腰接住下半身的肌肉牛上半身与方脸肌肉牛头
    // -----------------------------------------
    this.牛身枢 = new THREE.Group();
    this.牛身枢.position.set(0, 0.21, 0.01);
    this.胯骨组.add(this.牛身枢);

    // 1. 强壮腰腹核心 + 腹外斜肌衔接裙，直接严实扣进皮腰带与大胯肌！
    const 腰腹衔接 = new THREE.Mesh(new THREE.CylinderGeometry(0.275 * tk, 0.315 * tk, 0.22, 18), 皮肤材);
    腰腹衔接.scale.set(1.18, 1.0, 0.86);
    腰腹衔接.position.set(0, 0.07, 0);
    腰腹衔接.castShadow = true;
    this.牛身枢.add(腰腹衔接);

    // 腹外斜肌两侧鼓肉（消除腰与胯之间的生硬台阶）
    for (const sx of [-1, 1]) {
      const 腹斜肌 = new THREE.Mesh(new THREE.SphereGeometry(0.145 * tk, 12, 10), 皮肤材);
      腹斜肌.scale.set(0.95, 1.25, 0.90);
      腹斜肌.position.set(sx * 0.23 * tk, 0.09, 0.03);
      腹斜肌.rotation.z = -sx * 0.18;
      this.牛身枢.add(腹斜肌);
    }

    // 2. 整体放大 50% 的上半身子枢（V字阔背+胸肌+斜方肌+粗臂+方脸牛头）
    const 上半身放大枢 = new THREE.Group();
    上半身放大枢.scale.set(1.50, 1.50, 1.50);
    上半身放大枢.position.set(0, 0.10, 0);
    this.牛身枢.add(上半身放大枢);

    const 细腰腹 = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.185, 0.16, 14), 皮肤材);
    细腰腹.scale.set(1.18, 1.0, 0.86);
    细腰腹.position.set(0, 0.06, 0);
    细腰腹.castShadow = true;
    上半身放大枢.add(细腰腹);

    const 阔背胸廓 = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.195, 0.22, 16), 皮肤材);
    阔背胸廓.scale.set(1.26, 1.0, 0.80);
    阔背胸廓.position.set(0, 0.23, 0.01);
    阔背胸廓.castShadow = true;
    上半身放大枢.add(阔背胸廓);

    const 斜方肌 = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 10), 皮肤材);
    斜方肌.scale.set(1.38, 0.64, 0.88);
    斜方肌.position.set(0, 0.34, -0.01);
    斜方肌.castShadow = true;
    上半身放大枢.add(斜方肌);

    const 粗牛脖 = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.155, 0.12, 12), 皮肤材);
    粗牛脖.position.set(0, 0.39, 0.03);
    粗牛脖.rotation.x = 0.20;
    上半身放大枢.add(粗牛脖);

    // 硕大饱满胸肌
    const 建胸肌 = (符号: number) => {
      const 胸 = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 10), 皮肤材);
      胸.scale.set(1.18, 0.90, 0.74);
      胸.position.set(符号 * 0.118, 0.26, 0.145);
      胸.rotation.y = 符号 * 0.18;
      胸.castShadow = true;
      上半身放大枢.add(胸);
      return 胸;
    };
    this.左胸肌 = 建胸肌(1);
    this.右胸肌 = 建胸肌(-1);

    // 自然短胸毛（同样用短细自然毛，不搞卷蔓）
    for (let ci = 0; ci < 18; ci++) {
      const 胸毛 = new THREE.Mesh(单根短毛几何, 黑腿毛材);
      const ax = Math.sin(ci * 13.7) * 0.075;
      const ay = 0.19 + (ci % 5) * 0.024;
      胸毛.position.set(ax, ay, 0.192);
      胸毛.rotation.set(1.15 + Math.sin(ci * 3.1) * 0.25, 0, Math.sin(ci * 2.3) * 0.35);
      胸毛.scale.set(0.65, 0.65, 0.65);
      上半身放大枢.add(胸毛);
    }

    // 六块肌肉腹块
    for (let row = 0; row < 3; row++) {
      for (const sx of [-0.052, 0.052]) {
        const 腹块 = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), 肌肉深影材);
        腹块.scale.set(1.08, 0.74, 0.58);
        腹块.position.set(sx, 0.14 - row * 0.052, 0.145 - row * 0.004);
        上半身放大枢.add(腹块);
      }
    }

    for (const sx of [-0.125, 0.125]) {
      const 背肌 = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), 皮肤材);
      背肌.scale.set(1.08, 1.25, 0.72);
      背肌.position.set(sx, 0.24, -0.105);
      上半身放大枢.add(背肌);
    }

    this.尾气挂点组 = [];
    for (const sx of [-0.095, 0.095]) {
      const 管 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.14, 8), 金属灰);
      管.rotation.x = Math.PI / 2 + 0.16;
      管.position.set(sx, 0.08, -0.19);
      上半身放大枢.add(管);

      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.09, -0.27);
      上半身放大枢.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    this.牛尾枢 = new THREE.Group();
    this.牛尾枢.position.set(0, 0.09, -0.16);
    上半身放大枢.add(this.牛尾枢);
    const 尾绳 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.010, 0.21, 6), 皮肤材);
    尾绳.position.set(0, -0.09, -0.05);
    尾绳.rotation.x = 0.55;
    const 尾毛撮 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), 黑腿毛材);
    尾毛撮.scale.set(0.8, 1.35, 0.8);
    尾毛撮.position.set(0, -0.19, -0.10);
    this.牛尾枢.add(尾绳, 尾毛撮);

    // 健美肌肉短臂 + 紧握拳头
    const 建肌肉牛臂 = (符号: number) => {
      const 大臂枢 = new THREE.Group();
      大臂枢.position.set(符号 * 0.305, 0.30, 0.01);
      上半身放大枢.add(大臂枢);

      const 三角肌 = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), 皮肤材);
      三角肌.scale.set(1.14, 1.0, 1.0);
      三角肌.castShadow = true;
      大臂枢.add(三角肌);

      const 二头肌 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), 皮肤材);
      二头肌.scale.set(0.90, 1.32, 0.96);
      二头肌.position.set(符号 * 0.016, -0.085, 0.01);
      二头肌.castShadow = true;
      大臂枢.add(二头肌);

      const 小臂枢 = new THREE.Group();
      小臂枢.position.set(符号 * 0.012, -0.165, 0.01);
      大臂枢.add(小臂枢);

      const 肘头 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), 肌肉深影材);
      小臂枢.add(肘头);

      const 前臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.14, 8), 皮肤材);
      前臂.position.set(0, -0.07, 0.02);
      前臂.rotation.x = -0.35;
      前臂.castShadow = true;
      小臂枢.add(前臂);

      const 拳头 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), 皮肤材);
      拳头.scale.set(1.0, 0.95, 1.08);
      拳头.position.set(0, -0.145, 0.055);
      拳头.castShadow = true;
      小臂枢.add(拳头);

      const 拇指 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), 肌肉深影材);
      拇指.scale.set(1.1, 0.8, 1.2);
      拇指.position.set(-符号 * 0.034, -0.135, 0.088);
      小臂枢.add(拇指);

      return { 大臂枢, 小臂枢 };
    };
    const 左臂 = 建肌肉牛臂(1);
    const 右臂 = 建肌肉牛臂(-1);
    this.左大臂枢 = 左臂.大臂枢;
    this.左小臂枢 = 左臂.小臂枢;
    this.右大臂枢 = 右臂.大臂枢;
    this.右小臂枢 = 右臂.小臂枢;

    // 肌肉方脸牛头（跟上身一起放大50%，但依旧保持霸气小头的喜感反差）
    this.牛头枢 = new THREE.Group();
    this.牛头枢.position.set(0, 0.44, 0.06);
    上半身放大枢.add(this.牛头枢);

    const 小牛颅 = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 12), 皮肤材);
    小牛颅.scale.set(1.06, 0.94, 1.12);
    小牛颅.position.set(0, 0.07, 0.03);
    小牛颅.castShadow = true;
    this.牛头枢.add(小牛颅);

    for (const sx of [-1, 1]) {
      const 眉骨 = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.026, 0.048), 肌肉深影材);
      眉骨.position.set(sx * 0.062, 0.132, 0.132);
      眉骨.rotation.z = -sx * 0.28;
      眉骨.rotation.y = sx * 0.18;
      this.牛头枢.add(眉骨);
    }

    const 大牛鼻 = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), 鼻子深肉材);
    大牛鼻.scale.set(1.15, 0.68, 0.85);
    大牛鼻.position.set(0, 0.028, 0.152);
    大牛鼻.castShadow = true;
    this.牛头枢.add(大牛鼻);

    for (const sx of [-1, 1]) {
      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.020, 6, 6), 深鼻孔材);
      鼻孔.scale.set(0.8, 1.15, 0.5);
      鼻孔.position.set(sx * 0.046, 0.036, 0.222);
      this.牛头枢.add(鼻孔);
    }

    this.鼻环枢 = new THREE.Group();
    this.鼻环枢.position.set(0, -0.005, 0.215);
    const 金鼻环 = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 16), 金鼻环材);
    金鼻环.position.y = -0.038;
    this.鼻环枢.add(金鼻环);
    this.牛头枢.add(this.鼻环枢);

    this.牛下巴 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), 皮肤材);
    this.牛下巴.scale.set(1.15, 0.55, 1.0);
    this.牛下巴.position.set(0, -0.040, 0.132);
    this.牛头枢.add(this.牛下巴);

    for (const sx of [-1, 1]) {
      const 角线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.086, 0.145, 0.01),
        new THREE.Vector3(sx * 0.155, 0.205, 0.04),
        new THREE.Vector3(sx * 0.132, 0.275, 0.08),
      ]);
      const 角 = new THREE.Mesh(new THREE.TubeGeometry(角线, 8, 0.022, 6, false), 牛角材);
      this.牛头枢.add(角);
      const 角尖 = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.042, 6), 粗糙着色(0x57534e));
      角尖.position.set(sx * 0.126, 0.29, 0.086);
      角尖.rotation.z = sx * 0.35;
      角尖.rotation.x = 0.25;
      this.牛头枢.add(角尖);
    }

    const 耳几何 = new THREE.SphereGeometry(0.060, 8, 6);
    耳几何.scale(1.45, 0.42, 0.72);
    this.左牛耳 = new THREE.Mesh(耳几何, 皮肤材);
    this.左牛耳.position.set(0.158, 0.10, 0.005);
    this.左牛耳.rotation.z = -0.25;
    this.右牛耳 = new THREE.Mesh(耳几何, 皮肤材);
    this.右牛耳.position.set(-0.158, 0.10, 0.005);
    this.右牛耳.rotation.z = 0.25;
    this.牛头枢.add(this.左牛耳, this.右牛耳);

    for (const sx of [-1, 1]) {
      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), 眼白材);
      眼白.position.set(sx * 0.076, 0.100, 0.126);
      const 瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), 黑瞳材);
      瞳.position.set(sx * 0.073, 0.100, 0.160);
      this.牛头枢.add(眼白, 瞳);
      if (sx > 0) this.左牛瞳 = 瞳;
      else this.右牛瞳 = 瞳;
    }

    // -----------------------------------------
    // 四、拖鞋摩擦路面飞溅火花池与灰尘池
    // -----------------------------------------
    const 火花几何 = new THREE.DodecahedronGeometry(0.055, 0);
    for (let i = 0; i < 36; i++) {
      const 材质 = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x38bdf8 : i % 2 === 0 ? 0xd6c7b2 : 0xb8a38a,
        roughness: 0.86,
        metalness: 0.04,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(火花几何, 材质);
      mesh.visible = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.火花池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.3,
      });
    }

    const 尘灰几何 = new THREE.DodecahedronGeometry(0.11, 0);
    for (let i = 0; i < 28; i++) {
      const 材质 = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xd6c7b2 : 0xb8a38a,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(尘灰几何, 材质);
      mesh.visible = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.尘灰池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.42,
        初始大小: 1,
        初始透明度: 0.55,
      });
    }

    // -----------------------------------------
    // 五、狂奔残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 影肤材 = new THREE.MeshBasicMaterial({ color: 0xff9e00, transparent: true, opacity: 0, depthWrite: false });
      const 影鞋材 = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0, depthWrite: false });
      const 材质组 = [影肤材, 影鞋材];

      const 建影腿 = (符号: number) => {
        const 大 = new THREE.Group();
        大.position.set(符号 * 0.265 * tk, 胯基高 - 0.04, 0);
        const 大柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * tk, 0.18 * tk, 大腿长, 8), 影肤材);
        大柱.position.y = -大腿长 / 2;
        大.add(大柱);

        const 小 = new THREE.Group();
        小.position.y = -大腿长;
        const 小柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * tk, 0.12 * tk, 小腿长, 8), 影肤材);
        小柱.position.y = -小腿长 / 2;
        小.add(小柱);

        const 鞋 = new THREE.Mesh(new THREE.BoxGeometry(0.40 * tk, 0.09, 0.78 * tk), 影鞋材);
        鞋.position.set(0, -小腿长 - 脚踝高 + 0.045, 0.12 * tk);
        小.add(鞋);
        大.add(小);
        影组.add(大);
        return { 大, 小 };
      };

      const 影左 = 建影腿(1);
      const 影右 = 建影腿(-1);
      const 影牛 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), 影肤材);
      影牛.scale.set(1.12, 1.35, 0.92);
      影牛.position.set(0, 胯基高 + 0.62, 0.05);
      影组.add(影牛);

      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质组,
        左大腿角X: 0,
        左大腿角Z: 0,
        左小腿角X: 0,
        右大腿角X: 0,
        右大腿角Z: 0,
        右小腿角X: 0,
        左大腿: 影左.大,
        左小腿: 影左.小,
        右大腿: 影右.大,
        右小腿: 影右.小,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 999,
        寿命: 0.24,
        初始透明度: 0.34,
      });
    }

    // -----------------------------------------
    // 六、左右巨型人字拖底面专属漂移触点
    // -----------------------------------------
    this.漂移触点组 = [];
    for (const [后缀, 拖鞋枢] of [
      ['cow-foot-l', this.左腿.拖鞋枢],
      ['cow-foot-r', this.右腿.拖鞋枢],
    ] as const) {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.015, -0.10 * tk);
      拖鞋枢.add(触点);
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点: 触点,
        贴地: true,
        宽: 0.34 * tk,
        轨色: [0.16, 0.56, 0.80],
        烟色: [0.86, 0.78, 0.65],
        烟起大: 1.2,
        烟终大: 3.4,
        烟频: 44,
        烟浓: 0.44,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 步进弹簧(当前: number, 速度: number, 目标: number, 刚度: number, 阻尼: number, dt: number): [number, number] {
    const 加速度 = (目标 - 当前) * 刚度 - 速度 * 阻尼;
    const 新速 = 速度 + 加速度 * dt;
    const 新值 = 当前 + 新速 * dt;
    return [新值, 新速];
  }

  private 喷发鞋底火花与灰尘(本地原点: THREE.Vector3, 火花数: number, 灰尘数: number, 强度: number) {
    for (let k = 0; k < 火花数; k++) {
      const 颗 =
        this.火花池.find((p) => p.存活时间 >= p.寿命) ||
        this.火花池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      颗.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.28,
        Math.max(0.03, 本地原点.y + 0.03 + Math.random() * 0.06),
        本地原点.z + (Math.random() - 0.5) * 0.34
      );
      颗.速度.set(
        (Math.random() - 0.5) * (2.6 + 强度 * 2.2),
        1.6 + Math.random() * (2.8 + 强度 * 2.4),
        -(3.4 + Math.random() * (4.5 + 强度 * 4.0))
      );
      颗.存活时间 = 0;
      颗.寿命 = 0.20 + Math.random() * 0.16;
      颗.mesh.visible = true;
    }

    for (let k = 0; k < 灰尘数; k++) {
      const 团 =
        this.尘灰池.find((p) => p.存活时间 >= p.寿命) ||
        this.尘灰池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      团.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.32,
        Math.max(0.08, 本地原点.y + 0.09),
        本地原点.z + (Math.random() - 0.5) * 0.36
      );
      团.速度.set(
        (Math.random() - 0.5) * (1.5 + 强度 * 1.1),
        0.7 + Math.random() * (1.2 + 强度 * 0.9),
        -(1.8 + Math.random() * (2.4 + 强度 * 1.8))
      );
      团.初始大小 = 0.72 + Math.random() * (0.45 + 强度 * 0.35);
      团.初始透明度 = 0.42 + 强度 * 0.18;
      团.存活时间 = 0;
      团.寿命 = 0.28 + Math.random() * 0.18;
      团.mesh.visible = true;
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const tk = this.参数.腿粗倍率 || 1.0;

    this.总枢.position.set(0, 0, 0);
    this.总枢.rotation.set(0, 0, 0);
    this.总枢.scale.set(1, 1, 1);
    this.胯骨组.rotation.set(0, 0, 0);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 是否腾空 = !!环境?.是否腾空;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是急刹 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是冲线 = this.当前动作 === '庆祝';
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
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 || 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(攻相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 攻蓄力 = 是攻击
      ? Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度))
      : 是普攻 && 攻相01 < 0.28
        ? Math.sin((攻相01 / 0.28) * Math.PI)
        : 0;
    const 攻出击 = 是攻击
      ? 踹相.蹬腿度
      : 是普攻 && 攻相01 >= 0.28 && 攻相01 < 0.76
        ? Math.sin(((攻相01 - 0.28) / 0.48) * Math.PI)
        : 0;
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xff6b00, 0x38bdf8, 2.08, 1.58, -0.02);

    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在跑动 = !是死亡 && !是吟唱 && (有效速 > 0.5 || 加速中 || 是转弯);

    const 步频倍率 = 是大喷 ? 1.85 : 是双喷 ? 1.58 : 是小喷 ? 1.30 : 1.0;
    const 步频 = (4.8 + (有效速 / 36) * 9.8) * 步频倍率;
    if (正在跑动) {
      this.步态相位 += dt * 步频;
    }

    // -----------------------------------------
    // 1. 自然高抬腿步态 + 强烈重心偏移感
    // -----------------------------------------
    let 总高Y = 0;
    let 总倾X = 0;
    let 总倾Z = 0;
    let 总转Y = 0;
    let 目标重心横移X = 0;
    let 目标胯骨侧倾Z = 0;

    let 左腿X = 0;
    let 左腿Z = 0.075 * tk;
    let 左膝X = 0.08;
    let 左脚X = -0.08;
    let 左支撑权 = 0.5;

    let 右腿X = 0;
    let 右腿Z = -0.075 * tk;
    let 右膝X = 0.08;
    let 右脚X = -0.08;
    let 右支撑权 = 0.5;

    let 目标身仰X = 0;
    let 目标身歪Z = 0;
    let 左大臂X = 0.12;
    let 左大臂Z = 0.22;
    let 左小臂X = -0.38;
    let 右大臂X = 0.12;
    let 右大臂Z = -0.22;
    let 右小臂X = -0.38;

    let 左大腿震颤 = 0;
    let 右大腿震颤 = 0;
    let 左腿暴涨 = 0;
    let 右腿暴涨 = 0;
    let 左脚偏Y = 0;
    let 右脚偏Y = 0;

    const 漂移角 = 环境?.漂移侧滑角 || 0;
    const 实况漂移 = Math.abs(漂移角) > 0.08 && !是否腾空 && !是冲线 && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;
    const 演示漂移 = !环境 && 是转弯 && Math.abs(侧偏) > 0.22;
    const 目标漂权 = 实况漂移
      ? Math.min(1, (Math.abs(漂移角) - 0.08) / 0.24)
      : 演示漂移
        ? Math.min(1, (Math.abs(侧偏) - 0.22) / 0.40)
        : 0;
    this.漂移权重 += (目标漂权 - this.漂移权重) * (1 - Math.exp(-12 * dt));
    if (目标漂权 > 0.05) {
      const 目标向 = Math.sign(实况漂移 ? 漂移角 : 侧偏);
      if (目标向 !== 0) this.平滑漂移向 = 目标向;
    }
    const 漂权 = this.漂移权重;
    const 漂向 = this.平滑漂移向;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.85) : null;
    if (亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.终倒;
      const w = 1 - d;
      const 弹 = 亡态.弹;
      // 巨汉牛从待机站姿平滑衔接：先曲膝晃肩踉跄，再向后仰面轰然拍倒在地微弹归于平静
      总高Y = -0.14 * 蓄 + 0.46 * d + 0.06 * 弹;
      总倾X = 0.03 * w + 0.16 * 蓄 - 1.48 * d;
      总倾Z = -0.06 * 蓄 + 0.12 * d;
      左腿X = -0.04 * w - 0.34 * 蓄 - 0.22 * d;
      左腿Z = (0.075 + 0.165 * d) * tk;
      左膝X = 0.08 * w + 0.68 * 蓄 + 0.48 * d;
      左脚X = -0.04 * w - 0.34 * 蓄 + 0.25 * d;
      右腿X = -0.10 * w - 0.28 * 蓄 - 0.14 * d;
      右腿Z = (-0.075 - 0.185 * d) * tk;
      右膝X = 0.22 * w + 0.56 * 蓄 + 0.36 * d;
      右脚X = -0.12 * w - 0.28 * 蓄 + 0.30 * d;
      目标身仰X = 0.10 * w + 0.24 * 蓄 + 0.04 * d;
      左大臂X = 0.10 * w - 0.42 * 蓄 - 0.25 * d;
      左大臂Z = 0.22 + 0.32 * 蓄 + 1.02 * d;
      左小臂X = -0.38 * w - 0.58 * 蓄 - 0.12 * d;
      右大臂X = 0.10 * w - 0.42 * 蓄 - 0.18 * d;
      右大臂Z = -0.22 - 0.32 * 蓄 - 1.02 * d;
      右小臂X = -0.38 * w - 0.58 * 蓄 - 0.12 * d;
    } else if (是吟唱) {
      // 吟唱：扎稳牛步，仰头挺胸，双臂高高托举朝天召唤
      总高Y = -0.06;
      总倾X = -0.06;
      左腿X = -0.16;
      左腿Z = 0.16 * tk;
      左膝X = 0.30;
      左脚X = -0.14;
      右腿X = -0.16;
      右腿Z = -0.16 * tk;
      右膝X = 0.30;
      右脚X = -0.14;
      目标身仰X = -0.24 + Math.sin(t * 2.8) * 0.05;
      目标身歪Z = Math.sin(t * 1.9) * 0.06;
      左大臂X = -2.42 + Math.sin(t * 3.0) * 0.10;
      左大臂Z = 0.44 + Math.cos(t * 2.6) * 0.08;
      左小臂X = -0.24;
      右大臂X = -2.42 - Math.sin(t * 3.0) * 0.10;
      右大臂Z = -0.44 - Math.cos(t * 2.6) * 0.08;
      右小臂X = -0.24;
    } else if (是嘲讽) {
      const 搓 = Math.sin(t * 17) * 0.14;
      目标重心横移X = 0.18;
      目标胯骨侧倾Z = -0.09;
      总倾Z = -0.06;
      左腿X = -0.06;
      左腿Z = 0.07 * tk;
      左膝X = 0.12;
      左脚X = -0.06;

      右腿X = -0.74 + 搓 * 0.42;
      右腿Z = 0.23;
      右膝X = 1.42 + 搓 * 0.78;
      右脚X = -0.22 + Math.sin(t * 24) * 0.15;
      目标身仰X = 0.16;
      左大臂X = -0.35;
      左大臂Z = 0.65;
      右大臂X = -1.15 + Math.sin(t * 10) * 0.22;
      右大臂Z = -0.35;
      右大腿震颤 = Math.sin(t * 32) * 0.05;
    } else if (是笑话) {
      const 抖 = Math.sin(t * 18) * 0.10;
      总高Y = -0.08 + Math.abs(Math.sin(t * 16)) * 0.08;
      目标重心横移X = -0.08 + Math.sin(t * 8) * 0.06;
      左腿X = -0.24 + 抖;
      左腿Z = 0.12 * tk;
      左膝X = 0.48 + 抖;
      左脚X = -0.18 + Math.sin(t * 18) * 0.15;
      右腿X = -0.24 - 抖;
      右腿Z = -0.12 * tk;
      右膝X = 0.48 - 抖;
      右脚X = -0.18 - Math.sin(t * 18) * 0.15;
      目标身仰X = -0.18 + Math.abs(Math.sin(t * 16)) * 0.26;
      左大臂X = -0.68 + Math.sin(t * 16) * 0.24;
      左大臂Z = 0.32;
      右大臂X = -0.68 - Math.sin(t * 16) * 0.24;
      右大臂Z = -0.32;
      左大腿震颤 = Math.sin(t * 34) * 0.08;
      右大腿震颤 = Math.cos(t * 34) * 0.08;
    } else if (是跳舞) {
      const 颤 = Math.abs(Math.sin(t * 9)) * 0.16;
      const 摇 = Math.sin(t * 4.5);
      总高Y = -0.16 + 颤;
      总倾X = 0.12;
      总倾Z = 摇 * 0.12;
      目标重心横移X = 摇 * 0.14;
      左腿X = -0.42 + 摇 * 0.14;
      左腿Z = 0.14 * tk;
      左膝X = 0.78;
      左脚X = -0.36;
      右腿X = -0.42 - 摇 * 0.14;
      右腿Z = -0.14 * tk;
      右膝X = 0.78;
      右脚X = -0.36;
      目标身歪Z = -摇 * 0.18;
      左大臂X = -1.45 + Math.sin(t * 9) * 0.45;
      左大臂Z = 0.72 + Math.cos(t * 9) * 0.25;
      左小臂X = -1.1;
      右大臂X = -1.45 - Math.sin(t * 9) * 0.45;
      右大臂Z = -0.72 - Math.cos(t * 9) * 0.25;
      右小臂X = -1.1;
      左大腿震颤 = Math.sin(t * 36) * 0.06;
      右大腿震颤 = -Math.sin(t * 36) * 0.06;
    } else if (是普攻) {
      // 普通攻击：牛角低头向前猛撞顶刺！
      总高Y = -0.18 * 攻蓄力 + 0.16 * 攻出击;
      总倾X = -0.14 * 攻蓄力 + 0.34 * 攻出击;
      目标身仰X = -0.26 * 攻蓄力 + 0.48 * 攻出击;
      左腿X = -0.28 * 攻蓄力 + 0.32 * 攻出击;
      左腿Z = 0.12 * tk;
      左膝X = 0.56 * 攻蓄力 + 0.24 * 攻出击;
      左脚X = -0.28 * (攻蓄力 + 攻出击 * 0.5);
      右腿X = -0.16 * 攻蓄力 - 0.52 * 攻出击;
      右腿Z = -0.12 * tk;
      右膝X = 0.32 * 攻蓄力 + 0.78 * 攻出击;
      右脚X = -0.16 * 攻蓄力 - 0.26 * 攻出击;
      左大臂X = -0.32 * 攻蓄力 + 0.65 * 攻出击;
      左大臂Z = 0.42 + 0.45 * 攻出击;
      右大臂X = -0.32 * 攻蓄力 + 0.65 * 攻出击;
      右大臂Z = -0.42 - 0.45 * 攻出击;
      左腿暴涨 = 0.25 * 攻出击;
      右腿暴涨 = 0.25 * 攻出击;
    } else if (是冲线) {
      const 跳拍 = Math.abs(Math.sin(t * 5.5));
      const 抬脚丫 = 0.72 + 0.28 * Math.sin(t * 5.5);
      总高Y = 0.20 + 跳拍 * 0.56;
      总转Y = Math.sin(t * 3.8) * 0.34;
      总倾Z = -0.11 + Math.sin(t * 5.5) * 0.08;
      目标重心横移X = 0.15;

      右腿X = -1.16 * 抬脚丫;
      右腿Z = -0.40;
      右膝X = 0.92 + Math.sin(t * 14) * 0.18;
      右脚X = 0.24 + Math.sin(t * 20) * 0.20;

      左腿X = 0.26 + Math.sin(t * 11) * 0.24;
      左腿Z = 0.18;
      左膝X = 0.44 + Math.abs(Math.cos(t * 11)) * 0.40;
      左脚X = 0.20;

      目标身仰X = 0.26 + Math.sin(t * 12) * 0.07;
      目标身歪Z = 0.14;
      右大臂X = -0.92 + Math.sin(t * 18) * 0.26;
      右大臂Z = -0.28;
      右小臂X = -0.52;
      左大臂X = -1.52;
      左大臂Z = 0.64;
      左小臂X = -0.35;
      右腿暴涨 = 0.14;
      左大腿震颤 = Math.sin(t * 28) * 0.06;
    } else if (是急刹) {
      总高Y = -0.15;
      总倾X = -0.18;
      左腿X = -0.56;
      左腿Z = 0.13 * tk;
      左膝X = 0.34;
      左脚X = 0.12;
      右腿X = -0.56;
      右腿Z = -0.13 * tk;
      右膝X = 0.34;
      右脚X = 0.12;
      目标身仰X = -0.34;
      左大臂X = -0.35;
      左大臂Z = 0.50;
      右大臂X = -0.35;
      右大臂Z = -0.50;
      左大腿震颤 = Math.sin(t * 48) * 0.09;
      右大腿震颤 = Math.cos(t * 48) * 0.09;
      左腿暴涨 = 0.18;
      右腿暴涨 = 0.18;
    } else if (是飞天) {
      // 飞天悬空：大脚牛整个人悬在半空，双腿疯了一样在空中乱踢乱蹬！
      const 悬高 = Math.max(0.82, 环境?.飞行高度 ?? 1.08) + Math.sin(t * 5.2) * 0.14;
      const 踢相 = t * 19.5;
      总高Y = 悬高;
      总倾X = -0.10 + Math.sin(t * 7.5) * 0.10;
      总倾Z = Math.sin(t * 4.8) * 0.14;
      目标身仰X = -0.12 + Math.sin(t * 9) * 0.12;
      目标身歪Z = Math.cos(t * 6.5) * 0.14;

      const lK = Math.sin(踢相);
      const rK = Math.sin(踢相 + Math.PI);
      左腿X = -0.58 + lK * 0.74;
      左腿Z = 0.14 * tk + Math.max(0, lK) * 0.18;
      左膝X = 0.72 - lK * 0.52;
      左脚X = -0.25 + Math.cos(踢相) * 0.36;

      右腿X = -0.58 + rK * 0.74;
      右腿Z = -0.14 * tk - Math.max(0, rK) * 0.18;
      右膝X = 0.72 - rK * 0.52;
      右脚X = -0.25 + Math.cos(踢相 + Math.PI) * 0.36;

      左大臂X = -0.95 + Math.sin(t * 14) * 0.45;
      左大臂Z = 0.92 + Math.cos(t * 14) * 0.25;
      左小臂X = -0.55;
      右大臂X = -0.95 - Math.sin(t * 14) * 0.45;
      右大臂Z = -0.92 - Math.cos(t * 14) * 0.25;
      右小臂X = -0.55;
    } else if (是攻击) {
      // 标准三步侧踹：第一步抬腿弯膝90度 -> 第二步扭90度大腿把脚掌对准左侧或右侧 -> 第三步伸直膝盖狠狠踹出去
      总高Y = -0.06 * 踹相.抬腿度 + 0.18 * 攻出击;
      总倾Z = 攻向 * (0.14 * 踹相.扭胯度 + 0.28 * 攻出击);
      总转Y = 攻向 * (-0.22 * 踹相.扭胯度 + 0.18 * 攻出击);
      目标重心横移X = -攻向 * 0.14 * 踹相.扭胯度 - 攻向 * 0.16 * 攻出击;
      目标胯骨侧倾Z = 攻向 * (0.10 * 踹相.扭胯度 + 0.16 * 攻出击);
      目标身仰X = 0.10 * 踹相.抬腿度 + 0.08 * 攻出击;
      目标身歪Z = 攻向 * 0.18 * 攻出击;

      if (是左攻) {
        左脚偏Y = 0;
        左支撑权 = 0;
        左腿暴涨 = 0.78 * 攻出击;
        右腿X = -0.16 * (攻蓄力 + 攻出击);
        右腿Z = -0.14 * tk - 0.20 * 攻出击;
        右膝X = 0.28 * (攻蓄力 + 攻出击);
        右脚X = -0.12 * (攻蓄力 + 攻出击);
        右支撑权 = 1;
        左大臂Z = 0.95 * 攻出击 + 0.28;
        右大臂Z = -0.82 * 攻出击 - 0.32;
      } else {
        右脚偏Y = 0;
        右支撑权 = 0;
        右腿暴涨 = 0.78 * 攻出击;
        左腿X = -0.16 * (攻蓄力 + 攻出击);
        左腿Z = 0.14 * tk + 0.20 * 攻出击;
        左膝X = 0.28 * (攻蓄力 + 攻出击);
        左脚X = -0.12 * (攻蓄力 + 攻出击);
        左支撑权 = 1;
        左大臂Z = 0.82 * 攻出击 + 0.32;
        右大臂Z = -0.95 * 攻出击 - 0.28;
      }
    } else if (是复位) {
      // 抛物线飞回跑道中间 + 落地三点式猛男蹲地震碎路面再挺胸起身
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          目标重心横移X = -1.75 * (1 - e);
          总高Y = Math.sin(p * Math.PI) * 1.75;
        }
        总倾X = 0.26 * (1 - p);
        左腿X = -0.68;
        左腿Z = 0.18 * tk;
        左膝X = 1.24;
        左脚X = -0.24;
        右腿X = 0.18;
        右腿Z = -0.18 * tk;
        右膝X = 0.42;
        右脚X = -0.20;
        目标身仰X = 0.28;
        左大臂X = -1.15;
        左大臂Z = 0.56;
        右大臂X = -0.82;
        右大臂Z = -0.62;
      } else if (复相 < 0.85) {
        const u = (复相 - 0.68) / 0.17;
        const 蹲 = Math.sin(u * Math.PI);
        总高Y = -0.34 * 蹲;
        总倾X = 0.22 * 蹲;
        总转Y = -0.26 * 蹲;
        左腿X = -0.86 * 蹲;
        左腿Z = (0.14 + 0.20 * 蹲) * tk;
        左膝X = 1.46 * 蹲;
        左脚X = -0.32 * 蹲;
        右腿X = -0.44 * 蹲;
        右腿Z = (-0.14 - 0.16 * 蹲) * tk;
        右膝X = 0.92 * 蹲;
        右脚X = -0.18 * 蹲;
        目标身仰X = 0.44 * 蹲;
        左大臂X = -1.18 * 蹲;
        左大臂Z = 0.32;
        右大臂X = -0.58 * 蹲;
        右大臂Z = -0.68;
        左腿暴涨 = 0.24 * 蹲;
        右腿暴涨 = 0.22 * 蹲;
      } else {
        const 挺 = Math.sin(((复相 - 0.85) / 0.15) * Math.PI);
        总高Y = 0.10 * 挺;
        总转Y = Math.sin(复相 * Math.PI * 4) * 0.12 * 挺;
        左腿X = -0.32 * 挺;
        左膝X = 0.52 * 挺;
        右腿X = -0.18 * 挺;
        右膝X = 0.28 * 挺;
        目标身仰X = -0.24 * 挺;
        左大臂X = -0.42 * 挺;
        左大臂Z = 0.58 * 挺 + 0.22;
        右大臂X = -0.42 * 挺;
        右大臂Z = -0.58 * 挺 - 0.22;
        this.左鞋角 = Math.max(this.左鞋角, 0.48 * 挺);
      }
    } else if (是打晕 || 是撞车) {
      总高Y = 是撞车 ? 0.18 + Math.abs(Math.sin(t * 16)) * 0.35 : 0;
      总倾Z = Math.sin(t * 14) * 0.24;
      目标重心横移X = Math.sin(t * 14) * 0.16;
      左腿X = Math.sin(t * 18) * 0.55;
      左腿Z = 0.12 * tk + Math.max(0, Math.sin(t * 12) * 0.10);
      左膝X = 0.38 + Math.abs(Math.sin(t * 15)) * 0.45;
      右腿X = -Math.sin(t * 18) * 0.55;
      右腿Z = -0.12 * tk - Math.max(0, Math.sin(t * 12) * 0.10);
      右膝X = 0.38 + Math.abs(Math.cos(t * 15)) * 0.45;
      左大臂Z = 0.72 + Math.sin(t * 16) * 0.25;
      右大臂Z = -0.72 - Math.cos(t * 16) * 0.25;
      左大腿震颤 = Math.sin(t * 40) * 0.08;
      右大腿震颤 = Math.cos(t * 40) * 0.08;
    } else if (正在跑动) {
      // 身体前倾 + 80度高抬腿 + 小腿向前甩出 + 后腿约40度屈膝与勾脚/放平脚掌
      const 前摆高 = 是大喷 ? 1.56 : 是双喷 ? 1.52 : 是小喷 ? 1.48 : Math.min(1.46, 1.36 + (有效速 / 45) * 0.10);
      const 后蹬幅 = 是大喷 ? 0.46 : 是双喷 ? 0.42 : 是小喷 ? 0.39 : Math.min(0.37, 0.28 + (有效速 / 45) * 0.09);
      const 折膝幅 = 是大喷 ? 1.00 : 加速中 ? 0.95 : 0.90;
      const 震颤幅 = (加速中 ? 0.115 : 0.055) + Math.min(0.065, (有效速 / 45) * 0.06);

      总倾X = 是大喷 ? 0.16 : 是双喷 ? 0.14 : 是小喷 ? 0.11 : 0.08;

      const 计算自然腿 = (相: number, 符号: number) => {
        const s = Math.sin(相);
        const c = Math.cos(相);
        const 摆 = (s * 0.96 - c * 0.22) / 0.985;
        const 大X = 摆 >= 0 ? -(摆 * (1.22 - 0.22 * 摆)) * 前摆高 - 0.04 : (-摆) * 后蹬幅 - 0.04;
        const 折膝期 = Math.pow(Math.max(0, Math.sin(相 + 0.50)), 0.85) * 折膝幅;
        const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.28;
        const 蹬期微曲 = 摆 < -0.15 ? Math.pow((-摆 - 0.15) / 0.85, 1.05) * 0.56 : 0;
        const 膝X = 0.14 + 折膝期 + 落地缓膝 + 蹬期微曲;
        const 前迈勾权 = 平滑阶跃(-0.15, 0.42, 摆);
        const 后伸顺权 = 平滑阶跃(-0.30, -0.90, 摆);
        const 撑地贴权 = Math.max(0, -c) * (1 - 前迈勾权) * (1 - 后伸顺权);
        const 脚X_前勾 = -0.24 - 0.14 * Math.max(0, 摆);
        const 脚X_后顺 = 0.82;
        const 脚X_撑平 = Math.max(-0.42, Math.min(-0.06, -(总倾X + 大X + 膝X) + 0.08));
        const 脚X_基础 = 脚X_前勾 * 前迈勾权 + 脚X_后顺 * 后伸顺权 + (-0.12) * Math.max(0, 1 - 前迈勾权 - 后伸顺权);
        const 脚X = 脚X_基础 * (1 - 撑地贴权) + 脚X_撑平 * 撑地贴权;

        const 支撑权 = Math.max(0, Math.min(1, (-摆 + 0.28) * 1.45));
        const 砸地脉冲 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.38, 2));
        const 高频颤 = (Math.sin(相 * 5.0) * 0.65 + Math.sin(相 * 9.0) * 0.35) * 震颤幅 * (0.45 + 支撑权 * 0.75 + 砸地脉冲 * 0.9);
        const 暴涨 = 砸地脉冲 * (加速中 ? 0.22 : 0.14) + 支撑权 * 0.06;
        const 外展 = 符号 * (0.09 * tk + Math.max(0, -大X - 0.30) * 0.18 + Math.max(0, Math.abs(侧偏) * 0.08));
        return { 大X, 膝X, 脚X, 腿Z: 外展, 支撑权, 暴涨, 高频颤 };
      };
      const L = 计算自然腿(this.步态相位, 1);
      const R = 计算自然腿(this.步态相位 + Math.PI, -1);

      左腿X = L.大X;
      左腿Z = L.腿Z;
      左膝X = L.膝X;
      左脚X = L.脚X;
      左支撑权 = L.支撑权;
      左腿暴涨 = L.暴涨;
      左大腿震颤 = L.高频颤;

      右腿X = R.大X;
      右腿Z = R.腿Z;
      右膝X = R.膝X;
      右脚X = R.脚X;
      右支撑权 = R.支撑权;
      右腿暴涨 = R.暴涨;
      右大腿震颤 = R.高频颤;

      const 左右撑差 = 左支撑权 - 右支撑权;
      目标重心横移X = 左右撑差 * (0.19 + Math.min(0.12, 有效速 * 0.0025));
      目标胯骨侧倾Z = -左右撑差 * 0.13;

      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.12)), 0.78);
      const 滞空高 = 是大喷 ? 0.30 : 是双喷 ? 0.26 : 是小喷 ? 0.23 : Math.min(0.22, 0.16 + (有效速 / 45) * 0.06);
      总高Y = -0.04 + 腾空波 * 滞空高;

      目标身仰X = 是大喷 ? 0.48 : 是双喷 ? 0.42 : 是小喷 ? 0.36 : 0.30;
      目标身歪Z = -目标胯骨侧倾Z * 1.15;
      左大臂X = -0.18 + Math.sin(this.步态相位) * (加速中 ? 1.05 : 0.72);
      右大臂X = -0.18 - Math.sin(this.步态相位) * (加速中 ? 1.05 : 0.72);
      左小臂X = -0.82 - Math.abs(Math.sin(this.步态相位)) * 0.34;
      右小臂X = -0.82 - Math.abs(Math.cos(this.步态相位)) * 0.34;
    } else {
      const 闲 = Math.sin(t * 2.2);
      目标重心横移X = 闲 * 0.045;
      总倾X = 0.03;
      总倾Z = 闲 * 0.025;
      目标身仰X = 0.10;
      左腿X = -0.04;
      左腿Z = 0.075 * tk;
      左膝X = 0.08;
      左脚X = -0.04;
      右腿X = -0.10;
      右腿Z = -0.075 * tk;
      右膝X = 0.22;
      右脚X = -0.12 + Math.max(0, Math.sin(t * 5.2)) * 0.14;
      左大臂X = 0.10 + 闲 * 0.06;
      右大臂X = 0.10 - 闲 * 0.06;
    }

    // -----------------------------------------
    // 1.5 专属低重心侧滑压弯漂移动作（外腿横蹬狂搓火花、内腿后拖、反身拉平衡）
    // -----------------------------------------
    if (漂权 > 0.01 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱) {
      const w = 漂权;
      const d = 漂向; // +1 左漂（右腿为外侧支撑腿），-1 右漂（左腿为外侧支撑腿）
      const 稳蹲Y = -0.25;
      const 稳转Y = d * 0.36;
      const 稳倾Z = -d * 0.20;

      总高Y = 总高Y * (1 - w) + 稳蹲Y * w;
      总转Y = 总转Y * (1 - w) + 稳转Y * w;
      总倾Z = 总倾Z * (1 - w) + 稳倾Z * w;
      总倾X = 总倾X * (1 - w) + 0.10 * w;
      目标重心横移X = 目标重心横移X * (1 - w) + (-d * 0.24) * w;
      目标胯骨侧倾Z = 目标胯骨侧倾Z * (1 - w) + (d * 0.14) * w;

      // 外侧撑地狂搓腿 vs 内侧后拖平衡腿
      const 外大X = -0.56;
      const 外腿Z = -d * 0.34 * tk;
      const 外膝X = 0.68;
      const 外脚X = -0.12;
      const 外脚Y = d * 0.44;

      const 内大X = 0.44;
      const 内腿Z = d * 0.26 * tk;
      const 内膝X = 0.86;
      const 内脚X = 0.28;
      const 内脚Y = -d * 0.20;

      if (d > 0) {
        右腿X = 右腿X * (1 - w) + 外大X * w;
        右腿Z = 右腿Z * (1 - w) + 外腿Z * w;
        右膝X = 右膝X * (1 - w) + 外膝X * w;
        右脚X = 右脚X * (1 - w) + 外脚X * w;
        右脚偏Y = 外脚Y * w;
        右支撑权 = 右支撑权 * (1 - w) + 1.0 * w;
        右腿暴涨 = Math.max(右腿暴涨, 0.20 * w);
        右大腿震颤 += Math.sin(t * 48) * 0.09 * w;

        左腿X = 左腿X * (1 - w) + 内大X * w;
        左腿Z = 左腿Z * (1 - w) + 内腿Z * w;
        左膝X = 左膝X * (1 - w) + 内膝X * w;
        左脚X = 左脚X * (1 - w) + 内脚X * w;
        左脚偏Y = 内脚Y * w;
        左支撑权 = 左支撑权 * (1 - w) + 0.15 * w;
      } else {
        左腿X = 左腿X * (1 - w) + 外大X * w;
        左腿Z = 左腿Z * (1 - w) + 外腿Z * w;
        左膝X = 左膝X * (1 - w) + 外膝X * w;
        左脚X = 左脚X * (1 - w) + 外脚X * w;
        左脚偏Y = 外脚Y * w;
        左支撑权 = 左支撑权 * (1 - w) + 1.0 * w;
        左腿暴涨 = Math.max(左腿暴涨, 0.20 * w);
        左大腿震颤 += Math.sin(t * 48) * 0.09 * w;

        右腿X = 右腿X * (1 - w) + 内大X * w;
        右腿Z = 右腿Z * (1 - w) + 内腿Z * w;
        右膝X = 右膝X * (1 - w) + 内膝X * w;
        右脚X = 右脚X * (1 - w) + 内脚X * w;
        右脚偏Y = 内脚Y * w;
        右支撑权 = 右支撑权 * (1 - w) + 0.15 * w;
      }

      目标身仰X = 目标身仰X * (1 - w) + 0.26 * w;
      目标身歪Z = 目标身歪Z * (1 - w) + (d * 0.26) * w;
      左大臂X = 左大臂X * (1 - w) + (-0.28 + d * 0.22) * w;
      右大臂X = 右大臂X * (1 - w) + (-0.28 - d * 0.22) * w;
      左大臂Z = 左大臂Z * (1 - w) + 0.88 * w;
      右大臂Z = 右大臂Z * (1 - w) + (-0.88) * w;
      左小臂X = 左小臂X * (1 - w) + (-0.42) * w;
      右小臂X = 右小臂X * (1 - w) + (-0.42) * w;
    }

    // -----------------------------------------
    // 2. 平滑二阶弹簧阻尼衔接（彻底消除腰腹与髋部连接处的不自然抖动 + 防穿模）
    // -----------------------------------------
    const 平滑系数 = 1 - Math.exp(-16 * dt);
    this.稳重心横移X += (目标重心横移X - this.稳重心横移X) * 平滑系数;
    this.稳胯骨侧倾Z += (目标胯骨侧倾Z - this.稳胯骨侧倾Z) * 平滑系数;

    const 最大抬腿角 = Math.max(0, -左腿X, -右腿X);
    const 让路量 = Math.max(0, 最大抬腿角 - 0.34);
    const 目标上身升Y = 让路量 * 0.04;
    const 目标上身退Z = 0;
    if (!是冲线 && 让路量 > 0) {
      左大臂Z += 让路量 * 0.18;
      右大臂Z -= 让路量 * 0.18;
    }

    if (!是起步 && !是死亡 && !是吟唱) {
      const 原始侧倾 = 总倾Z + 离心 * 0.17 - 侧偏 * 0.11 + 震 * 0.07;
      const 侧倾上限 = 是撞车 || 是打晕 ? 0.34 : 0.26;
      总倾Z = Math.max(-侧倾上限, Math.min(侧倾上限, 原始侧倾));
      总转Y += Math.max(-0.30, Math.min(0.30, 侧偏 * 0.19 - 离心 * 0.11));
      总倾X = Math.max(-0.26, Math.min(0.32, 总倾X + 惯性态.纵拉 * 0.07));
    }

    const 目标上身偏X = -this.稳重心横移X * 0.26 + Math.max(-0.09, Math.min(0.09, 离心 * 0.07));
    目标身歪Z = Math.max(-0.38, Math.min(0.38, 目标身歪Z - 总倾Z * 0.32 + 离心 * 0.24 + 震 * 0.12));

    // 二阶弹簧平滑上身：既保有惯性鞭甩感，又100%滤除高频僵硬抖动！
    [this.上身升Y, this.上身升Y速] = this.步进弹簧(this.上身升Y, this.上身升Y速, 目标上身升Y, 160, 22, dt);
    [this.上身退Z, this.上身退Z速] = this.步进弹簧(this.上身退Z, this.上身退Z速, 目标上身退Z, 160, 22, dt);
    [this.上身偏X, this.上身偏X速] = this.步进弹簧(this.上身偏X, this.上身偏X速, 目标上身偏X, 150, 21, dt);
    [this.上身仰X, this.上身仰X速] = this.步进弹簧(this.上身仰X, this.上身仰X速, 目标身仰X, 145, 20, dt);
    [this.上身歪Z, this.上身歪Z速] = this.步进弹簧(this.上身歪Z, this.上身歪Z速, 目标身歪Z, 145, 20, dt);

    if (重创.激活 && !是死亡) {
      总倾Z += -重创.推向 * 0.42 * 重创.包络 + 重创.震波 * 0.18;
      总转Y += 重创.推向 * 0.45 * 重创.包络;
      目标重心横移X += 重创.推向 * 0.28 * 重创.包络;
      总高Y += 重创.扁压 * 0.24;
      目标身歪Z += -重创.推向 * 0.48 * 重创.包络;
      左腿Z += 0.35 * 重创.包络;
      右腿Z -= 0.35 * 重创.包络;
      左大臂Z = Math.max(左大臂Z, 1.25 * 重创.包络);
      右大臂Z = Math.min(右大臂Z, -1.25 * 重创.包络);
      左大腿震颤 += 重创.震波 * 0.18;
      右大腿震颤 -= 重创.震波 * 0.18;
    }

    const 总偏移X = (是起步 || 是死亡 || 是吟唱 ? 0 : Math.max(-0.24, Math.min(0.24, 离心 * 0.11 + 震 * 0.04))) + this.稳重心横移X + (重创.激活 && !是死亡 ? 重创.推向 * 0.28 * 重创.包络 : 0);
    this.总枢.position.set(总偏移X, 总高Y, 0);
    this.总枢.rotation.set(总倾X, 总转Y, 总倾Z);
    this.胯骨组.rotation.z = this.稳胯骨侧倾Z;

    // -----------------------------------------
    // 3. 膝关节弹性形变 + 拖鞋物理铰链碰撞反馈
    // -----------------------------------------
    const 左摆落地 = Math.sin(this.步态相位) * 0.96 - Math.cos(this.步态相位) * 0.22;
    const 右摆落地 = Math.sin(this.步态相位 + Math.PI) * 0.96 - Math.cos(this.步态相位 + Math.PI) * 0.22;
    const 强漂中 = 漂权 > 0.42 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱;
    const 左着地 = 是飞天 || 是死亡 || (是复位 && 复相 < 0.34)
      ? false
      : 是左攻
        ? false
        : 强漂中
          ? 漂向 < 0
          : !正在跑动 || 是急刹 || 是嘲讽 || (Math.cos(this.步态相位) < 0.15 && 左摆落地 <= 0.24);
    const 右着地 = 是飞天 || 是死亡 || (是复位 && 复相 < 0.34)
      ? false
      : 是右攻
        ? false
        : 强漂中
          ? 漂向 > 0
          : !正在跑动 || 是急刹 || (!是嘲讽 && Math.cos(this.步态相位 + Math.PI) < 0.15 && 右摆落地 <= 0.24);
    const 左踩瞬 = 左着地 && !this.上帧左着地 && 正在跑动;
    const 右踩瞬 = 右着地 && !this.上帧右着地 && 正在跑动;

    if (左踩瞬) this.左膝弹速 += 3.8 + Math.min(3.5, 有效速 * 0.08);
    if (右踩瞬) this.右膝弹速 += 3.8 + Math.min(3.5, 有效速 * 0.08);

    const 左膝目标弹 = Math.max(0, 左膝X - 0.14) * 0.18 + 左支撑权 * 0.08;
    const 右膝目标弹 = Math.max(0, 右膝X - 0.14) * 0.18 + 右支撑权 * 0.08;
    [this.左膝弹, this.左膝弹速] = this.步进弹簧(this.左膝弹, this.左膝弹速, 左膝目标弹, 195, 18, dt);
    [this.右膝弹, this.右膝弹速] = this.步进弹簧(this.右膝弹, this.右膝弹速, 右膝目标弹, 195, 18, dt);

    // 拖鞋真实物理铰链：重力下垂 + 摆腿惯性甩开 + 塑料带回弹 + 拍打脚底板/撞地碰撞回弹
    const 更新拖鞋物理 = (
      当前角: number,
      当前角速: number,
      腿角X: number,
      上腿角X: number,
      膝角X: number,
      脚角X: number,
      上脚角X: number,
      刚刚踩地: boolean
    ): [number, number] => {
      const 脚角速度 = (脚角X - 上脚角X) / dt;
      const 腿摆速度 = (腿角X - 上腿角X) / dt;
      // 重力下坠力矩 + 抬腿惯性扯开鞋跟
      const 重力矩 = 13.5 * Math.cos(腿角X + 膝角X + 脚角X);
      const 惯性矩 = -脚角速度 * 1.35 + Math.max(0, -腿摆速度) * 1.15;
      // 人字拖橡皮带弹性回拉
      const 带回拉矩 = -115 * 当前角 - 11.5 * 当前角速;
      let 新角速 = 当前角速 + (重力矩 + 惯性矩 + 带回拉矩) * dt;
      if (刚刚踩地) {
        // 拖鞋底撞击路面反作用力：猛地拍回脚底板！
        新角速 -= 5.8 + Math.min(5.0, 有效速 * 0.12);
      }
      let 新角 = 当前角 + 新角速 * dt;
      // 物理碰撞一：拖鞋后跟撞回光脚丫脚底板，产生真实啪嗒回弹！
      if (新角 < 0) {
        新角 = 0;
        if (新角速 < -0.8) {
          新角速 = -新角速 * 0.36;
        } else {
          新角速 = 0;
        }
      } else if (新角 > 0.62) {
        新角 = 0.62;
        if (新角速 > 0) 新角速 = -新角速 * 0.25;
      }
      return [新角, 新角速];
    };

    [this.左鞋角, this.左鞋角速] = 更新拖鞋物理(
      this.左鞋角,
      this.左鞋角速,
      左腿X,
      this.上帧左腿X,
      左膝X,
      左脚X,
      this.上帧左脚X,
      左踩瞬
    );
    [this.右鞋角, this.右鞋角速] = 更新拖鞋物理(
      this.右鞋角,
      this.右鞋角速,
      右腿X,
      this.上帧右腿X,
      右膝X,
      右脚X,
      this.上帧右脚X,
      右踩瞬
    );
    if (重创.激活 && 重创.包络 > 0.6) {
      this.左鞋角 = 0.60;
      this.右鞋角 = 0.60;
    }
    this.上帧左脚X = 左脚X;
    this.上帧右脚X = 右脚X;
    this.上帧左腿X = 左腿X;
    this.上帧右腿X = 右腿X;

    // 写入一体化蒙皮骨骼姿势（骨_大腿肌/骨_膝弹/骨_小腿肌 各自独立形变，绝不连带子关节漂移！）
    this.左腿.骨_髋.scale.set(1 + (是左攻 ? 0.20 * 攻出击 : 0), 1 + (是左攻 ? 0.78 * 攻出击 : 0), 1 + (是左攻 ? 0.20 * 攻出击 : 0));
    this.左腿.骨_踝.scale.setScalar(1 + (是左攻 ? 0.38 * 攻出击 : 0));
    if (是左攻) {
      计算三段侧踹髋四元数(this.左腿.骨_髋.quaternion, 1, 踹相);
      this.左腿.骨_膝.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
      this.左腿.骨_踝.rotation.set(0.24 * 攻出击 - 0.22 * 踹相.屈膝度, 0, 0.24 * 攻出击);
    } else {
      this.左腿.骨_髋.rotation.set(左腿X, 0, 左腿Z);
      this.左腿.骨_膝.rotation.set(左膝X, 0, 0);
      this.左腿.骨_踝.rotation.set(左脚X, 左脚偏Y, -总倾Z * 0.65 - this.稳胯骨侧倾Z * 0.65);
    }
    this.左腿.拖鞋枢.rotation.set(-this.左鞋角, 0, 0);

    this.右腿.骨_髋.scale.set(1 + (是右攻 ? 0.20 * 攻出击 : 0), 1 + (是右攻 ? 0.78 * 攻出击 : 0), 1 + (是右攻 ? 0.20 * 攻出击 : 0));
    this.右腿.骨_踝.scale.setScalar(1 + (是右攻 ? 0.38 * 攻出击 : 0));
    if (是右攻) {
      计算三段侧踹髋四元数(this.右腿.骨_髋.quaternion, -1, 踹相);
      this.右腿.骨_膝.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
      this.右腿.骨_踝.rotation.set(0.24 * 攻出击 - 0.22 * 踹相.屈膝度, 0, -0.24 * 攻出击);
    } else {
      this.右腿.骨_髋.rotation.set(右腿X, 0, 右腿Z);
      this.右腿.骨_膝.rotation.set(右膝X, 0, 0);
      this.右腿.骨_踝.rotation.set(右脚X, 右脚偏Y, -总倾Z * 0.65 - this.稳胯骨侧倾Z * 0.65);
    }
    this.右腿.拖鞋枢.rotation.set(-this.右鞋角, 0, 0);

    // 膝关节弹性形变 + 肌肉颤动波
    const 左膝鼓 = Math.max(-0.08, Math.min(0.42, this.左膝弹));
    const 右膝鼓 = Math.max(-0.08, Math.min(0.42, this.右膝弹));
    this.左腿.骨_膝弹.position.set(0, 0, 左膝X * 0.020 + 左膝鼓 * 0.040);
    this.左腿.骨_膝弹.scale.set(1 + 左膝鼓 * 0.26, 1 - 左膝鼓 * 0.12, 1 + 左膝鼓 * 0.30);
    this.右腿.骨_膝弹.position.set(0, 0, 右膝X * 0.020 + 右膝鼓 * 0.040);
    this.右腿.骨_膝弹.scale.set(1 + 右膝鼓 * 0.26, 1 - 右膝鼓 * 0.12, 1 + 右膝鼓 * 0.30);

    this.左腿.骨_大腿肌.scale.set(
      1.0 + 左腿暴涨 * 0.22 + 左膝鼓 * 0.12 + 左大腿震颤 * 1.15,
      1.0 - 左腿暴涨 * 0.06,
      1.0 + 左腿暴涨 * 0.26 + 左膝鼓 * 0.14 - 左大腿震颤 * 0.95
    );
    this.右腿.骨_大腿肌.scale.set(
      1.0 + 右腿暴涨 * 0.22 + 右膝鼓 * 0.12 + 右大腿震颤 * 1.15,
      1.0 - 右腿暴涨 * 0.06,
      1.0 + 右腿暴涨 * 0.26 + 右膝鼓 * 0.14 - 右大腿震颤 * 0.95
    );
    this.左腿.骨_小腿肌.scale.set(
      1.0 + 左大腿震颤 * 0.65 + 左膝鼓 * 0.10,
      1.0,
      1.0 - 左大腿震颤 * 0.55 + 左腿暴涨 * 0.14 + 左膝鼓 * 0.12
    );
    this.右腿.骨_小腿肌.scale.set(
      1.0 + 右大腿震颤 * 0.65 + 右膝鼓 * 0.10,
      1.0,
      1.0 - 右大腿震颤 * 0.55 + 右腿暴涨 * 0.14 + 右膝鼓 * 0.12
    );

    // -----------------------------------------
    // 4. 放大 50% 肌肉牛上身与牛头平滑惯性动作
    // -----------------------------------------
    this.牛身枢.position.set(this.上身偏X, 0.21 + this.上身升Y, 0.01 + this.上身退Z);
    this.牛身枢.rotation.set(this.上身仰X, 侧偏 * 0.20 - 离心 * 0.14, this.上身歪Z);
    this.牛身枢.scale.set(
      1.0 + Math.abs(离心) * 0.06,
      1.0 - (加速中 ? 0.05 : 0),
      1.0 + (加速中 ? 0.12 : 0) + Math.max(0, 惯性态.纵拉 * 0.10)
    );

    const 胸泵 = 加速中 ? 1.10 + Math.abs(Math.sin(t * 16)) * 0.08 : 1.0 + Math.sin(t * 3.5) * 0.04 * (亡态 ? 1 - 亡态.倒 : 1);
    this.左胸肌.scale.set(1.18 * 胸泵, 0.90 * 胸泵, 0.74 * 胸泵);
    this.右胸肌.scale.set(1.18 * 胸泵, 0.90 * 胸泵, 0.74 * 胸泵);

    this.左大臂枢.rotation.set(左大臂X, 0, 左大臂Z);
    this.左小臂枢.rotation.set(左小臂X, 0, 0);
    this.右大臂枢.rotation.set(右大臂X, 0, 右大臂Z);
    this.右小臂枢.rotation.set(右小臂X, 0, 0);

    if (this.牛尾枢) {
      const 尾活 = 亡态 ? 1 - 亡态.倒 : 1;
      this.牛尾枢.rotation.x = (加速中 ? 0.85 + Math.sin(t * 28) * 0.28 : 0.25 + Math.sin(t * 6) * 0.16) * 尾活;
      this.牛尾枢.rotation.z = (离心 * 0.45 + Math.sin(t * 7) * 0.32) * 尾活;
    }

    if (this.牛头枢) {
      if (亡态) {
        this.牛头枢.rotation.set(-0.20 * 亡态.蓄 + 0.25 * 亡态.终倒, 0.28 * 亡态.终倒, 0.32 * 亡态.终倒);
      } else if (是吟唱) {
        this.牛头枢.rotation.set(-0.46 + Math.sin(t * 2.8) * 0.08, Math.sin(t * 1.8) * 0.16, 0);
      } else if (是普攻) {
        this.牛头枢.rotation.set(-0.22 * 攻蓄力 + 0.56 * 攻出击, 0, 0);
      } else if (重创.激活) {
        this.牛头枢.rotation.set(
          -0.25 * 重创.包络 + 重创.震波 * 0.32,
          -重创.推向 * 0.62 * 重创.包络,
          重创.推向 * 0.44 * 重创.包络
        );
      } else if (是打晕) {
        this.牛头枢.rotation.set(Math.sin(t * 14) * 0.35, Math.sin(t * 8) * 0.55, Math.cos(t * 14) * 0.45);
      } else if (是冲线 || 是笑话) {
        this.牛头枢.rotation.set(-0.20 + Math.sin(t * 12) * 0.16, Math.sin(t * 7) * 0.32, Math.cos(t * 10) * 0.16);
      } else {
        this.牛头枢.rotation.set(
          -(this.上身仰X * 0.62) + (正在跑动 ? Math.sin(this.步态相位 * 2) * 0.07 : Math.sin(t * 3.5) * 0.04),
          侧偏 * 0.30,
          -离心 * 0.20 - this.上身歪Z * 0.30
        );
      }
      if (this.牛下巴) {
        this.牛下巴.position.y =
          重创.激活
            ? -0.095
            : 亡态
              ? -0.040 - 0.055 * 亡态.终倒
              : 是吟唱 || 是笑话
                ? -0.068 - Math.abs(Math.sin(t * (是笑话 ? 16 : 3.5))) * 0.02
                : 加速中 || 是冲线
                  ? -0.058
                  : -0.040 - Math.abs(Math.sin(t * 4.5)) * 0.010;
      }
      if (this.鼻环枢) {
        this.鼻环枢.rotation.x = 亡态
          ? -0.25 * 亡态.终倒
          : 重创.激活
            ? -0.82 * 重创.包络 + 重创.震波 * 0.45
            : 加速中
              ? -0.55 + Math.sin(t * 24) * 0.25
              : Math.sin(t * 5) * 0.12;
        this.鼻环枢.rotation.z = 亡态
          ? 0.2 * 亡态.终倒
          : 重创.激活
            ? 重创.震波 * 0.72
            : Math.max(-0.55, Math.min(0.55, 离心 * 0.32 + 震 * 0.22));
      }
      if (this.左牛耳 && this.右牛耳) {
        const 耳扇 = 亡态
          ? (1 - 亡态.倒) * Math.sin(t * 6) * 0.12
          : 重创.激活
            ? 重创.震波 * 0.65
            : 加速中
              ? Math.sin(t * 26) * 0.32
              : Math.sin(t * 6) * 0.12;
        this.左牛耳.rotation.z = -0.25 + 耳扇 - (加速中 ? 0.35 : 0);
        this.右牛耳.rotation.z = 0.25 - 耳扇 + (加速中 ? 0.35 : 0);
      }
      if (this.左牛瞳 && this.右牛瞳) {
        const 眼偏X = 重创.激活 ? 0.014 : Math.max(-0.014, Math.min(0.014, 侧偏 * 0.014));
        this.左牛瞳.position.x = 0.073 + (重创.激活 ? -眼偏X : 眼偏X);
        this.右牛瞳.position.x = -0.073 + 眼偏X;
      }
    }

    // -----------------------------------------
    // 5. 平滑双向贴地校高（不突跳、绝不穿地）
    // -----------------------------------------
    this.总枢.updateMatrix();
    this.胯骨组.updateMatrix();
    this.骨_胯.updateMatrix();
    this.左腿.骨_髋.updateMatrix();
    this.左腿.骨_膝.updateMatrix();
    this.左腿.骨_踝.updateMatrix();
    this.左腿.拖鞋枢.updateMatrix();
    this.右腿.骨_髋.updateMatrix();
    this.右腿.骨_膝.updateMatrix();
    this.右腿.骨_踝.updateMatrix();
    this.右腿.拖鞋枢.updateMatrix();

    const 测拖鞋底位置与差值 = (腿: 牛腿骨骼组) => {
      _临时矩阵A
        .multiplyMatrices(this.总枢.matrix, this.胯骨组.matrix)
        .multiply(this.骨_胯.matrix)
        .multiply(腿.骨_髋.matrix)
        .multiply(腿.骨_膝.matrix)
        .multiply(腿.骨_踝.matrix)
        .multiply(腿.拖鞋枢.matrix);
      _临时向量.set(0, 0, -0.46 * tk).applyMatrix4(_临时矩阵A);
      const 跟x = _临时向量.x;
      const 跟y = _临时向量.y;
      const 跟z = _临时向量.z;
      _临时向量2.set(0, 0, 0.26 * tk).applyMatrix4(_临时矩阵A);
      const 尖x = _临时向量2.x;
      const 尖y = _临时向量2.y;
      const 尖z = _临时向量2.z;

      const 地高 = Math.max(
        获取局部地面高度(跟x, 跟z, 环境),
        获取局部地面高度(尖x, 尖z, 环境)
      );
      const 最低Y = Math.min(跟y, 尖y);
      return {
        地高,
        最低Y,
        差值: 地高 + 0.008 - 最低Y,
        鞋底中心: new THREE.Vector3((跟x + 尖x) * 0.5, 最低Y, (跟z + 尖z) * 0.5),
      };
    };

    const 左测 = 测拖鞋底位置与差值(this.左腿);
    const 右测 = 测拖鞋底位置与差值(this.右腿);

    if (!是否腾空最终 && !是死亡) {
      const 最小防穿差 =
        是复位 && 复相 < 0.34
          ? Math.max(0, 左测.差值, 右测.差值)
          : Math.max(左测.差值, 右测.差值);
      const 腾空兜底 =
        是冲线 || (正在跑动 && !是急刹 && !是起步 && 漂权 < 0.35 && !是攻击 && !是普攻 && !是复位)
          ? Math.max(左测.地高, 右测.地高)
          : -999;
      const 目标撑差 = Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = Math.max(this.平滑支撑Y, 最小防穿差 - 0.004);
      this.总枢.position.y += 终抬;
      左测.鞋底中心.y += 终抬;
      右测.鞋底中心.y += 终抬;
      this.总枢.updateMatrix();
    }

    if (this.漂移触点组.length >= 2) {
      if (是否腾空最终 || 是冲线 || 是死亡 || 是吟唱 || (是复位 && 复相 < 0.34)) {
        this.漂移触点组[0].贴地 = false;
        this.漂移触点组[1].贴地 = false;
      } else {
        this.漂移触点组[0].贴地 = 左着地;
        this.漂移触点组[1].贴地 = 右着地;
      }
    }

    // -----------------------------------------
    // 6. 拖鞋摩擦路面与物理碰撞火花、灰尘粒子
    // -----------------------------------------
    if (!是否腾空最终 && !是冲线 && !是死亡 && !是吟唱) {
      const 摩擦强 = 是大喷 ? 1.5 : 强漂中 ? 1.45 : 是双喷 ? 1.25 : 是小喷 ? 1.0 : 是急刹 ? 1.35 : Math.abs(离心) > 0.20 ? 1.1 : 0.72;
      if (左踩瞬) {
        this.喷发鞋底火花与灰尘(左测.鞋底中心, 加速中 ? 8 : 5, 加速中 ? 5 : 3, 摩擦强);
      }
      if (右踩瞬) {
        this.喷发鞋底火花与灰尘(右测.鞋底中心, 加速中 ? 8 : 5, 加速中 ? 5 : 3, 摩擦强);
      }

      const 持续磨鞋 = 加速中 || 是急刹 || 强漂中 || (正在跑动 && (有效速 > 10 || Math.abs(离心) > 0.20));
      if (持续磨鞋) {
        this.火花计时 += dt;
        const 间隔 = 是大喷 || 强漂中 ? 0.026 : 加速中 || 是急刹 ? 0.042 : 0.075;
        if (this.火花计时 >= 间隔) {
          this.火花计时 = 0;
          if (左着地) this.喷发鞋底火花与灰尘(左测.鞋底中心, 加速中 || 是急刹 || 强漂中 ? 3 : 1, 2, 摩擦强);
          if (右着地) this.喷发鞋底火花与灰尘(右测.鞋底中心, 加速中 || 是急刹 || 强漂中 ? 3 : 1, 2, 摩擦强);
        }
      }
    }
    this.上帧左着地 = 左着地;
    this.上帧右着地 = 右着地;

    for (let i = 0; i < this.火花池.length; i++) {
      const p = this.火花池[i];
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        const 进度 = p.存活时间 / p.寿命;
        p.速度.y -= 18 * dt;
        p.位置.addScaledVector(p.速度, dt);
        if (p.位置.y < 0.02) {
          p.位置.y = 0.02;
          p.速度.y = Math.abs(p.速度.y) * 0.45;
        }
        p.mesh.visible = true;
        p.mesh.position.copy(p.位置);
        _临时向量.copy(p.位置).add(p.速度);
        p.mesh.lookAt(_临时向量);
        const 细 = 1.0 - 进度 * 0.6;
        p.mesh.scale.set(细, 细, 0.8 + (1.0 - 进度) * 1.1);
        p.材质.opacity = Math.pow(1.0 - 进度, 0.8);
      } else {
        p.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.尘灰池.length; i++) {
      const q = this.尘灰池[i];
      q.存活时间 += dt;
      if (q.存活时间 < q.寿命) {
        const 进度 = q.存活时间 / q.寿命;
        q.速度.multiplyScalar(Math.max(0.75, 1.0 - 2.0 * dt));
        q.位置.addScaledVector(q.速度, dt);
        q.mesh.visible = true;
        q.mesh.position.copy(q.位置);
        q.mesh.rotation.x += dt * 4.0;
        q.mesh.rotation.y += dt * 3.0;
        const 胀 = q.初始大小 * (0.65 + 进度 * 1.85);
        q.mesh.scale.set(胀, 胀 * 0.72, 胀);
        q.材质.opacity = Math.pow(1.0 - 进度, 1.25) * q.初始透明度;
      } else {
        q.mesh.visible = false;
      }
    }

    // -----------------------------------------
    // 7. 高速狂奔残影拖尾
    // -----------------------------------------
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
        const 后移速 = 有效速 < 8 ? 11 : 3.2;
        g.世界坐标.addScaledVector(g.后移方向, 后移速 * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.左大腿.rotation.set(g.左大腿角X, 0, g.左大腿角Z);
        g.左小腿.rotation.set(g.左小腿角X, 0, 0);
        g.右大腿.rotation.set(g.右大腿角X, 0, g.右大腿角Z);
        g.右小腿.rotation.set(g.右小腿角X, 0, 0);
        g.mesh.visible = true;
        for (const m of g.材质组) m.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = 加速中 || 是冲线;
    const 采样间隔 = 是大喷 ? 0.022 : 0.036;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.25);
        this.总枢.getWorldQuaternion(可用.世界四元数);
        可用.后移方向.copy(_临时向量2);
        可用.左大腿角X = this.左腿.骨_髋.rotation.x;
        可用.左大腿角Z = this.左腿.骨_髋.rotation.z;
        可用.左小腿角X = this.左腿.骨_膝.rotation.x;
        可用.右大腿角X = this.右腿.骨_髋.rotation.x;
        可用.右大腿角Z = this.右腿.骨_髋.rotation.z;
        可用.右小腿角X = this.右腿.骨_膝.rotation.x;
        可用.材质组[0].color.setHex(是大喷 ? 0xff9e00 : 0xc88a5b);
        可用.材质组[1].color.setHex(0x0284c7);
        可用.初始透明度 = 是大喷 ? 0.40 : 0.28;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.24 : 0.18;
      }
    }
  }
}

// ==========================================
// 10. 小肥石模型 (大脚牛健身房同门：粗糙石头怪 + 金色漂移长发 + 烈焰红唇 + 萎缩竹竿腿 + 超施瓦辛格巨臂纯手臂狂奔)
// ==========================================
