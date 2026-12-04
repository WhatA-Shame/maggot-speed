import * as THREE from 'three';
import {
  合并静态几何组,
  参数定义,
  受力补偿环境,
  基类模型,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
  获取车牌贴花纹理,
} from '../entityShared.ts';

let 缓存雪松老师纹理套件: {
  树皮纹: THREE.CanvasTexture;
  松针纹: THREE.CanvasTexture;
  陶盆纹: THREE.CanvasTexture;
} | null = null;

function 获取雪松老师纹理套件() {
  if (缓存雪松老师纹理套件) return 缓存雪松老师纹理套件;

  // 1. 粗砺纵向雪松树皮贴图
  const 树皮布 = document.createElement('canvas');
  树皮布.width = 256;
  树皮布.height = 256;
  const bc = 树皮布.getContext('2d')!;
  bc.fillStyle = '#c89b6e';
  bc.fillRect(0, 0, 256, 256);
  let seed = 4219;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const h = 14 + rnd() * 44;
    bc.fillStyle = rnd() > 0.44 ? 'rgba(68, 38, 16, 0.22)' : 'rgba(246, 214, 174, 0.22)';
    bc.fillRect(x, y, 1.5 + rnd() * 2.8, h);
  }
  const 树皮纹 = new THREE.CanvasTexture(树皮布);
  树皮纹.wrapS = THREE.RepeatWrapping;
  树皮纹.wrapT = THREE.RepeatWrapping;
  树皮纹.colorSpace = THREE.SRGBColorSpace;

  // 2. 层叠细密松针叶簇贴图（深松绿底+密密麻麻放射松针+枝梢淡霜亮点）
  const 松针布 = document.createElement('canvas');
  松针布.width = 256;
  松针布.height = 256;
  const nc = 松针布.getContext('2d')!;
  nc.fillStyle = '#17592c';
  nc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 720; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const ang = (rnd() - 0.5) * 1.4;
    const len = 8 + rnd() * 14;
    nc.strokeStyle = rnd() > 0.86 ? 'rgba(219, 244, 232, 0.36)' : rnd() > 0.45 ? 'rgba(42, 148, 72, 0.48)' : 'rgba(10, 44, 20, 0.45)';
    nc.lineWidth = 1.4;
    nc.beginPath();
    nc.moveTo(x, y);
    nc.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len);
    nc.stroke();
  }
  const 松针纹 = new THREE.CanvasTexture(松针布);
  松针纹.wrapS = THREE.RepeatWrapping;
  松针纹.wrapT = THREE.RepeatWrapping;
  松针纹.colorSpace = THREE.SRGBColorSpace;

  // 3. 哑光红陶花盆贴图（温润陶土渐变 + 细磕碰裂纹）
  const 盆布 = document.createElement('canvas');
  盆布.width = 512;
  盆布.height = 256;
  const pc = 盆布.getContext('2d')!;
  const grad = pc.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#d26840');
  grad.addColorStop(0.55, '#b84c29');
  grad.addColorStop(1, '#852f16');
  pc.fillStyle = grad;
  pc.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 1200; i++) {
    pc.fillStyle = rnd() > 0.5 ? 'rgba(255,224,196,0.09)' : 'rgba(56,18,7,0.13)';
    pc.fillRect(rnd() * 512, rnd() * 256, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  pc.strokeStyle = '#3f1709';
  pc.lineWidth = 2.6;
  for (const cx of [142, 376]) {
    pc.beginPath();
    pc.moveTo(cx, 26);
    pc.lineTo(cx - 10, 72);
    pc.lineTo(cx + 8, 122);
    pc.lineTo(cx - 5, 174);
    pc.stroke();
  }
  const 陶盆纹 = new THREE.CanvasTexture(盆布);
  陶盆纹.wrapS = THREE.RepeatWrapping;
  陶盆纹.wrapT = THREE.ClampToEdgeWrapping;
  陶盆纹.colorSpace = THREE.SRGBColorSpace;

  缓存雪松老师纹理套件 = { 树皮纹, 松针纹, 陶盆纹 };
  return 缓存雪松老师纹理套件;
}

interface 树枝肌臂组 {
  大臂枢: THREE.Group;
  上臂骨: THREE.Bone;
  肘枢: THREE.Bone;
  腕枢: THREE.Bone;
  掌枢: THREE.Group;
  肩点: THREE.Vector3;
}

interface 雪松老师残影槽 {
  mesh: THREE.Group;
  影盆枢: THREE.Group;
  影躯干枢: THREE.Group;
  影锤枢: THREE.Group;
  盆材: THREE.MeshBasicMaterial;
  干材: THREE.MeshBasicMaterial;
  冠材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  总缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  盆倾X: number;
  盆歪Z: number;
  腰倾X: number;
  腰转Y: number;
  锤位置: THREE.Vector3;
  锤四元数: THREE.Quaternion;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

const _树向量1 = new THREE.Vector3();
const _树向量2 = new THREE.Vector3();
const _树向量3 = new THREE.Vector3();
const _树X轴 = new THREE.Vector3();
const _树Y轴 = new THREE.Vector3();
const _树Z轴 = new THREE.Vector3();
const _树矩阵 = new THREE.Matrix4();
const _树四元数1 = new THREE.Quaternion();
const _树四元数2 = new THREE.Quaternion();
const _树四元数3 = new THREE.Quaternion();
const _树欧拉 = new THREE.Euler();
const _树逆四元数 = new THREE.Quaternion();
const _树模型四元数 = new THREE.Quaternion();
const _树盆逆四元数 = new THREE.Quaternion();
const _树胸逆四元数 = new THREE.Quaternion();
const _树左握点 = new THREE.Vector3();
const _树右握点 = new THREE.Vector3();
const _树目标锤头_盆 = new THREE.Vector3();
const _树目标握点_盆 = new THREE.Vector3();
const _树目标锤头_胸 = new THREE.Vector3();
const _树目标握点_胸 = new THREE.Vector3();
const _树锤方向 = new THREE.Vector3();

export class 雪松老师模型 extends 基类模型 {
  private 花盆总枢: THREE.Group = new THREE.Group();
  private 花盆摇枢: THREE.Group = new THREE.Group();
  private 树干腰枢: THREE.Group = new THREE.Group();
  private 树干胸枢: THREE.Group = new THREE.Group();
  private 雪松冠总枢: THREE.Group = new THREE.Group();
  private 冠下层枢: THREE.Group = new THREE.Group();
  private 冠中层枢: THREE.Group = new THREE.Group();
  private 冠顶层枢: THREE.Group = new THREE.Group();
  private 左眼: THREE.Mesh | null = null;
  private 右眼: THREE.Mesh | null = null;
  private 左眉: THREE.Mesh | null = null;
  private 右眉: THREE.Mesh | null = null;
  private 左肌臂!: 树枝肌臂组;
  private 右肌臂!: 树枝肌臂组;

  private 大锤总枢: THREE.Group = new THREE.Group();
  private 大锤花棍枢: THREE.Group = new THREE.Group();
  private 大锤偏移枢: THREE.Group = new THREE.Group();
  private 大锤柄伸缩枢: THREE.Group = new THREE.Group();
  private 大锤头枢: THREE.Group = new THREE.Group();
  private 锤头触地探针: THREE.Object3D = new THREE.Object3D();

  private 惯性 = new 角色惯性器();
  private 盆歪弹簧 = new 二阶惯性弹簧();
  private 盆倾弹簧 = new 二阶惯性弹簧();
  private 腰倾弹簧 = new 二阶惯性弹簧();
  private 腰歪弹簧 = new 二阶惯性弹簧();
  private 腰转弹簧 = new 二阶惯性弹簧();
  private 锤位置平滑 = new THREE.Vector3();
  private 握位置平滑 = new THREE.Vector3();
  private 平滑初始化 = false;

  private 上次转弯侧 = -1; // +1 左侧(+X)，-1 右侧(-X)
  private 当前挥锤侧平滑 = -1;
  private 掘地相位 = 0;
  private 上一特写模式 = false;
  private 残影采样计时 = 0;
  private 残影队列: 雪松老师残影槽[] = [];

  constructor() {
    super('boxtree', '雪松老师', '');
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '花盆大小', 名称: '花盆宽窄', 类型: '数字', 最小值: 0.80, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '大锤长度', 名称: '铁锹柄长', 类型: '数字', 最小值: 0.85, 最大值: 1.30, 步长: 0.05, 默认值: 1.0 },
      { 键: '锤头大小', 名称: '铁锹大小', 类型: '数字', 最小值: 0.80, 最大值: 1.45, 步长: 0.05, 默认值: 1.05 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 盆倍 = Number(this.参数.花盆大小) || 1.0;
    const 锤倍 = Number(this.参数.大锤长度) || 1.0;
    const 锤大 = Number(this.参数.锤头大小) || 1.05;
    this.平滑初始化 = false;
    this.腰倾弹簧.位置 = 0.05;
    this.腰倾弹簧.速度 = 0;
    this.腰转弹簧.位置 = this.上次转弯侧 * 0.36;
    this.腰转弹簧.速度 = 0;

    const { 树皮纹, 松针纹, 陶盆纹 } = 获取雪松老师纹理套件();
    const 红陶材 = new THREE.MeshStandardMaterial({ map: 陶盆纹, roughness: 0.84, metalness: 0.04 });
    const 黑土材 = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.96, metalness: 0.02 });
    const 碎石材 = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.90, metalness: 0.06 });
    const 松果鳞材 = new THREE.MeshStandardMaterial({ color: 0x6b3a1b, roughness: 0.86, metalness: 0.04 });
    const 松果亮鳞材 = new THREE.MeshStandardMaterial({ color: 0x9c5a2c, roughness: 0.82, metalness: 0.04 });
    const 盆牌材 = new THREE.MeshStandardMaterial({
      map: 获取车牌贴花纹理('#f8fafc', '#1c1917', '雪松老师'),
      roughness: 0.42,
    });
    const 树皮木肌材 = new THREE.MeshStandardMaterial({
      map: 树皮纹,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
    });
    const 树皮纯 = new THREE.MeshStandardMaterial({ map: 树皮纹, color: 0x8b5a2b, roughness: 0.88, metalness: 0.02 });
    const 浅木腮材 = new THREE.MeshStandardMaterial({ color: 0xe6c397, roughness: 0.82, metalness: 0.02 });
    const 深松针材 = new THREE.MeshStandardMaterial({ map: 松针纹, color: 0x155429, roughness: 0.78, metalness: 0.02 });
    const 翠松针材 = new THREE.MeshStandardMaterial({ map: 松针纹, color: 0x228b44, roughness: 0.76, metalness: 0.02 });
    const 雪松霜叶材 = new THREE.MeshStandardMaterial({ map: 松针纹, color: 0x7fd89b, roughness: 0.72, metalness: 0.04 });
    const 豆豆眼材 = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.08, metalness: 0.12 });
    const 眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 松针眉材 = new THREE.MeshStandardMaterial({ color: 0x134e25, roughness: 0.72 });
    const 镜框材 = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.24, metalness: 0.76 });
    const 锤木柄材 = new THREE.MeshStandardMaterial({ color: 0xc99a5e, roughness: 0.66, metalness: 0.05 });
    const 缠布材 = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.90, metalness: 0.05 });
    const 铸铁锤材 = new THREE.MeshStandardMaterial({ color: 0x2b313b, roughness: 0.38, metalness: 0.88 });
    const 亮钢击面材 = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.95 });
    const 铲斗钢材 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.91 });

    const 造松果 = (比例: number) => {
      const 果组 = new THREE.Group();
      const s = k * 比例;
      const 果芯 = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, 0.115 * s, 8), 松果鳞材);
      果芯.rotation.x = Math.PI;
      果组.add(果芯);
      for (let tier = 0; tier < 3; tier++) {
        const 层半径 = (0.044 - tier * 0.008) * s;
        const 层高 = (0.040 - tier * 0.006) * s;
        const 鳞环 = new THREE.Mesh(new THREE.ConeGeometry(层半径, 层高, 7), tier % 2 === 0 ? 松果亮鳞材 : 松果鳞材);
        鳞环.position.y = (0.022 - tier * 0.026) * s;
        鳞环.rotation.x = Math.PI;
        鳞环.rotation.y = tier * 0.45;
        果组.add(鳞环);
      }
      return 果组;
    };

    this.花盆总枢 = new THREE.Group();
    this.花盆摇枢 = new THREE.Group();
    this.花盆总枢.add(this.花盆摇枢);
    this.模型组.add(this.花盆总枢);

    // 1. 厚实圆口红陶大花盆（泥土、石块、粗壮盘曲松树根与落地松果，隐形双尾气挂点藏在盆底后沿）
    const 盆剖面: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.33 * 盆倍 * k, 0.0),
      new THREE.Vector2(0.35 * 盆倍 * k, 0.04 * k),
      new THREE.Vector2(0.45 * 盆倍 * k, 0.54 * k),
      new THREE.Vector2(0.51 * 盆倍 * k, 0.58 * k),
      new THREE.Vector2(0.53 * 盆倍 * k, 0.72 * k),
      new THREE.Vector2(0.46 * 盆倍 * k, 0.74 * k),
      new THREE.Vector2(0.42 * 盆倍 * k, 0.60 * k),
      new THREE.Vector2(0.0, 0.58 * k),
    ];
    const 盆几何 = new THREE.LatheGeometry(盆剖面, 28);
    const 盆身 = new THREE.Mesh(盆几何, 红陶材);
    盆身.castShadow = true;
    盆身.receiveShadow = true;
    this.花盆摇枢.add(盆身);

    const 泥土堆 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42 * 盆倍 * k, 0.36 * 盆倍 * k, 0.14 * k, 20),
      黑土材
    );
    泥土堆.position.set(0, 0.58 * k, 0);
    this.花盆摇枢.add(泥土堆);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const dist = (0.26 + (i % 2) * 0.08) * 盆倍 * k;
      const 石块 = new THREE.Mesh(new THREE.DodecahedronGeometry((0.036 + (i % 3) * 0.012) * k, 0), 碎石材);
      石块.position.set(Math.cos(ang) * dist, 0.65 * k, Math.sin(ang) * dist);
      石块.rotation.set(i * 0.7, i * 1.1, 0.4);
      this.花盆摇枢.add(石块);
    }

    // 四条粗壮盘曲雪松树根从树干基部扎进花盆泥土里
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.52;
      const 根枢 = new THREE.Group();
      根枢.position.set(Math.cos(ang) * 0.15 * k, 0.63 * k, Math.sin(ang) * 0.15 * k);
      根枢.rotation.y = -ang;
      const 根节 = new THREE.Mesh(new THREE.CylinderGeometry(0.050 * k, 0.026 * k, 0.24 * 盆倍 * k, 8), 树皮纯);
      根节.rotation.z = -Math.PI * 0.42;
      根节.position.set(0.10 * 盆倍 * k, -0.01 * k, 0);
      根节.castShadow = true;
      根枢.add(根节);
      this.花盆摇枢.add(根枢);
    }

    // 泥土上落着两颗饱满雪松果
    const 盆果摆位 = [
      [0.24 * 盆倍, 0.67, 0.19 * 盆倍, 0.85, 0.35],
      [-0.25 * 盆倍, 0.68, 0.15 * 盆倍, -0.75, -0.45],
    ];
    for (const [ax, ay, az, rx, rz] of 盆果摆位) {
      const 落果 = 造松果(1.05);
      落果.position.set(ax * k, ay * k, az * k);
      落果.rotation.set(rx, 0.4, rz);
      this.花盆摇枢.add(落果);
    }

    const 花盆名牌 = new THREE.Mesh(new THREE.BoxGeometry(0.44 * k, 0.16 * k, 0.028 * k), 盆牌材);
    花盆名牌.position.set(0, 0.58 * k, 0.52 * 盆倍 * k);
    花盆名牌.rotation.x = -0.10;
    this.花盆摇枢.add(花盆名牌);

    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(sx * 0.18 * 盆倍 * k, 0.16 * k, -0.38 * 盆倍 * k);
      挂点.rotation.x = 0.18;
      this.花盆摇枢.add(挂点);
      this.尾气挂点组.push(挂点);
    }

    // 2. 英雄感倒三角壮硕雪松树干（直接往上收进大松冠，绝不画多余的人头或脖子，粗砺树皮背肌配暖浅木正面胸腹）
    this.树干腰枢 = new THREE.Group();
    this.树干腰枢.position.set(0, 0.60 * k, 0);
    this.花盆摇枢.add(this.树干腰枢);

    this.树干胸枢 = new THREE.Group();
    this.树干胸枢.position.set(0, 0.22 * k, 0); // 胸原点Y = 0.82 * k
    this.树干腰枢.add(this.树干胸枢);

    const 建壮硕松木躯干 = () => {
      const N周 = 32;
      const N环 = 28;
      const pos: number[] = [];
      const uv: number[] = [];
      const col: number[] = [];
      const tri: number[] = [];
      const 躯底 = -0.26 * k;
      const 躯高 = 1.08 * k; // 躯顶 = +0.82 * k，直插进松冠底下，绝不鼓出人头球

      for (let r = 0; r < N环; r++) {
        const v = r / (N环 - 1);
        const y = 躯底 + v * 躯高;
        let rx = (0.188 + Math.sin(Math.min(1, v * 1.18) * Math.PI * 0.68) * 0.148) * k;
        let rz = (0.156 + Math.sin(Math.min(1, v * 1.18) * Math.PI * 0.68) * 0.072) * k;
        if (v < 0.18) {
          const rootT = (0.18 - v) / 0.18;
          rx += rootT * 0.056 * k;
          rz += rootT * 0.048 * k;
        } else if (v >= 0.76) {
          const topT = (v - 0.76) / 0.24;
          rx *= 1 - topT * 0.20;
          rz *= 1 - topT * 0.15;
        }

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang);
          const cA = Math.cos(ang);
          let dr = 0;
          let shade = 1.0;

          const barkRib = Math.sin(ang * 10 + v * 3.5) * 0.007 * k;
          dr += barkRib;
          shade += barkRib * 10.0;

          if (cA > 0.10) {
            const pecEnv = Math.exp(-Math.pow((v - 0.50) / 0.10, 2));
            const pecSide = Math.exp(-Math.pow((Math.abs(sA) - 0.44) / 0.30, 2));
            const midCleft = Math.exp(-Math.pow(sA / 0.13, 2));
            dr += pecEnv * (pecSide * 0.054 * cA - midCleft * 0.022) * k;
            shade += pecEnv * (pecSide * 0.18 - midCleft * 0.26);
          }

          if (cA > 0.20) {
            const abEnv = Math.exp(-Math.pow((v - 0.26) / 0.105, 2));
            const abRow = Math.pow(Math.abs(Math.sin(((v - 0.13) / 0.23) * Math.PI * 3)), 0.62);
            const abCol = Math.exp(-Math.pow((Math.abs(sA) - 0.27) / 0.16, 2));
            const midLine = Math.exp(-Math.pow(sA / 0.085, 2));
            dr += abEnv * (abRow * abCol * 0.030 - midLine * 0.015) * k;
            shade += abEnv * (abRow * abCol * 0.14 - midLine * 0.22);
          }

          if (cA < -0.16) {
            const backEnv = Math.exp(-Math.pow((v - 0.50) / 0.16, 2));
            const spine = Math.exp(-Math.pow(sA / 0.13, 2));
            dr += backEnv * (0.048 - spine * 0.032) * k;
            shade += backEnv * (0.12 - spine * 0.26);
          }

          const chestWood =
            Math.max(0, Math.min(1, (cA - 0.26) / 0.42)) *
            Math.max(0, Math.min(1, (0.94 - v) / 0.12)) *
            (v > 0.68 ? 0.92 : 0.78);
          const backDark = cA < -0.46 ? 0.78 : 1.0;

          const baseR = (0.66 * (1 - chestWood) + 1.00 * chestWood) * backDark;
          const baseG = (0.43 * (1 - chestWood) + 0.82 * chestWood) * backDark;
          const baseB = (0.23 * (1 - chestWood) + 0.58 * chestWood) * backDark;

          pos.push(sA * (rx + dr), y, cA * (rz + dr));
          uv.push((p / N周) * 2, v * 2.2);
          const cl = Math.max(0.56, Math.min(1.16, shade));
          col.push(Math.min(1.10, baseR * cl), Math.min(1.02, baseG * cl), Math.min(0.95, baseB * cl));
        }
      }

      const 顶心 = pos.length / 3;
      pos.push(0, 躯底 + 躯高 + 0.02 * k, 0);
      uv.push(0.5, 1);
      col.push(0.58, 0.38, 0.20);
      const 底心 = pos.length / 3;
      pos.push(0, 躯底, 0);
      uv.push(0.5, 0);
      col.push(0.54, 0.34, 0.18);

      for (let r = 0; r < N环 - 1; r++) {
        const a0 = r * N周;
        const b0 = (r + 1) * N周;
        for (let p = 0; p < N周; p++) {
          const pN = (p + 1) % N周;
          tri.push(a0 + p, a0 + pN, b0 + p, b0 + p, a0 + pN, b0 + pN);
        }
      }
      const 顶环 = (N环 - 1) * N周;
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        tri.push(顶心, 顶环 + p, 顶环 + pN);
        tri.push(底心, pN, p);
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(tri);
      g.computeVertexNormals();
      return g;
    };

    const 松木躯干 = new THREE.Mesh(建壮硕松木躯干(), 树皮木肌材);
    松木躯干.castShadow = true;
    松木躯干.receiveShadow = true;
    this.树干胸枢.add(松木躯干);

    // 五官直接长在上半截树干正面（亮斑黑豆豆眼 + 细黑铁圆框老师眼镜 + 粗松针浓眉，没有脑袋球也不画假嘴）
    const 脸枢 = new THREE.Group();
    脸枢.position.set(0, 0.56 * k, 0.210 * k);
    this.树干胸枢.add(脸枢);

    const 造眼 = (sx: number) => {
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 12, 10), 豆豆眼材);
      眼.scale.set(1.0, 1.12, 0.58);
      眼.position.set(sx * 0.092 * k, 0.018 * k, 0);
      眼.rotation.y = sx * 0.18;
      const 光 = new THREE.Mesh(new THREE.SphereGeometry(0.016 * k, 8, 8), 眼高光材);
      光.position.set(0.014 * k, 0.015 * k, 0.034 * k);
      眼.add(光);
      脸枢.add(眼);
      return 眼;
    };
    this.左眼 = 造眼(1);
    this.右眼 = 造眼(-1);

    // 老师标志细黑圆框眼镜 + 镜腿（直接卡在树干两边，绝不遮眼）
    for (const sx of [-1, 1]) {
      const 镜圈 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * k, 0.0085 * k, 8, 22), 镜框材);
      镜圈.position.set(sx * 0.092 * k, 0.018 * k, 0.024 * k);
      镜圈.rotation.y = sx * 0.18;
      脸枢.add(镜圈);

      const 镜腿 = new THREE.Mesh(new THREE.BoxGeometry(0.008 * k, 0.008 * k, 0.16 * k), 镜框材);
      镜腿.position.set(sx * 0.156 * k, 0.020 * k, -0.052 * k);
      镜腿.rotation.y = -sx * 0.10;
      脸枢.add(镜腿);
    }
    const 鼻梁架 = new THREE.Mesh(new THREE.BoxGeometry(0.056 * k, 0.010 * k, 0.010 * k), 镜框材);
    鼻梁架.position.set(0, 0.024 * k, 0.030 * k);
    脸枢.add(鼻梁架);

    const 造眉 = (sx: number) => {
      const 眉 = new THREE.Mesh(new THREE.BoxGeometry(0.114 * k, 0.032 * k, 0.028 * k), 松针眉材);
      眉.position.set(sx * 0.096 * k, 0.094 * k, 0.012 * k);
      眉.rotation.y = sx * 0.18;
      眉.rotation.z = sx * 0.24;
      脸枢.add(眉);
      return 眉;
    };
    this.左眉 = 造眉(1);
    this.右眉 = 造眉(-1);

    // 3. 巨型茂密层叠三层宝塔松针大树冠（厚实松叶伞裙配十大簇阔松枝与白霜梢头、垂挂松果，正脸上方微微抬枝绝不挡眼镜）
    this.雪松冠总枢 = new THREE.Group();
    this.雪松冠总枢.position.set(0, 0.73 * k, -0.04 * k);
    this.树干胸枢.add(this.雪松冠总枢);

    const 树冠芯柱 = new THREE.Mesh(new THREE.ConeGeometry(0.24 * k, 1.36 * k, 10), 树皮纯);
    树冠芯柱.position.y = 0.66 * k;
    树冠芯柱.castShadow = true;
    this.雪松冠总枢.add(树冠芯柱);

    const 装树冠层 = (
      层枢: THREE.Group,
      伞底半径: number,
      伞高: number,
      瓣数: number,
      外径: number,
      枝长: number,
      枝厚: number,
      下垂角: number,
      主叶材: THREE.Material,
      副叶材: THREE.Material,
      含挂果: boolean
    ) => {
      const 内伞裙 = new THREE.Mesh(new THREE.ConeGeometry(伞底半径 * k, 伞高 * k, 12), 主叶材);
      内伞裙.position.set(0, 伞高 * 0.50 * k, -0.03 * k);
      内伞裙.castShadow = true;
      内伞裙.receiveShadow = true;
      层枢.add(内伞裙);

      for (let i = 0; i < 瓣数; i++) {
        const ang = (i / 瓣数) * Math.PI * 2;
        const 正面让脸 = Math.max(0, Math.cos(ang)); // 正对+Z上方松枝微微上扬让出老师眼镜与浓眉
        const 枝枢 = new THREE.Group();
        枝枢.rotation.y = ang;

        const 主松枝 = new THREE.Mesh(new THREE.ConeGeometry(枝厚 * k, 枝长 * k, 8), 主叶材);
        主松枝.rotation.x = Math.PI * 0.5 + 下垂角 - 正面让脸 * 0.30;
        主松枝.position.set(0, (0.08 + 正面让脸 * 0.12) * k, 外径 * 0.48 * k);
        主松枝.scale.set(1.42, 1.0, 0.72);
        主松枝.castShadow = true;
        主松枝.receiveShadow = true;
        枝枢.add(主松枝);

        const 梢霜簇 = new THREE.Mesh(new THREE.ConeGeometry(枝厚 * 0.68 * k, 枝长 * 0.50 * k, 7), 副叶材);
        梢霜簇.rotation.x = Math.PI * 0.5 + 下垂角 + 0.04 - 正面让脸 * 0.30;
        梢霜簇.position.set(0, (0.04 + 正面让脸 * 0.11) * k, 外径 * 0.86 * k);
        梢霜簇.scale.set(1.24, 1.0, 0.70);
        梢霜簇.castShadow = true;
        枝枢.add(梢霜簇);

        if (含挂果 && Math.abs(Math.sin(ang)) > 0.60 && i % 2 === 1) {
          const 挂果 = 造松果(0.95);
          挂果.position.set(0, -0.06 * k, 外径 * 0.78 * k);
          枝枢.add(挂果);
        }

        层枢.add(枝枢);
      }
    };

    this.冠下层枢 = new THREE.Group();
    this.冠下层枢.position.set(0, 0.00 * k, 0);
    装树冠层(this.冠下层枢, 0.74, 0.58, 10, 0.86, 0.78, 0.31, 0.20, 深松针材, 翠松针材, true);
    this.雪松冠总枢.add(this.冠下层枢);

    this.冠中层枢 = new THREE.Group();
    this.冠中层枢.position.set(0, 0.42 * k, 0);
    装树冠层(this.冠中层枢, 0.58, 0.54, 8, 0.66, 0.62, 0.26, 0.17, 翠松针材, 雪松霜叶材, true);
    this.雪松冠总枢.add(this.冠中层枢);

    this.冠顶层枢 = new THREE.Group();
    this.冠顶层枢.position.set(0, 0.80 * k, 0);
    装树冠层(this.冠顶层枢, 0.42, 0.48, 6, 0.44, 0.44, 0.20, 0.14, 翠松针材, 雪松霜叶材, false);

    const 塔尖 = new THREE.Mesh(new THREE.ConeGeometry(0.32 * k, 0.66 * k, 10), 翠松针材);
    塔尖.position.y = 0.40 * k;
    塔尖.castShadow = true;
    this.冠顶层枢.add(塔尖);

    const 塔顶霜 = new THREE.Mesh(new THREE.ConeGeometry(0.18 * k, 0.34 * k, 9), 雪松霜叶材);
    塔顶霜.position.y = 0.66 * k;
    this.冠顶层枢.add(塔顶霜);
    this.雪松冠总枢.add(this.冠顶层枢);

    // 4. 瘦而筋骨暴突的连续4骨蒙皮雪松木肌肉臂（肩点在 y=0.56*k，总长1.16*k够长以绕过盆沿并直臂大跨步后推）
    const L1 = 0.60 * k;
    const L2 = 0.56 * k;
    const 建瘦肌树枝臂 = (sx: number): 树枝肌臂组 => {
      const N周 = 22;
      const N环 = 30;
      const pos: number[] = [];
      const uv: number[] = [];
      const col: number[] = [];
      const sIdx: number[] = [];
      const sWgt: number[] = [];
      const tri: number[] = [];
      const 臂总长 = L1 + L2;

      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1);
        const y = 0.05 * k - u * (臂总长 + 0.05 * k);
        let baseR = 0.068 * k;
        if (u < 0.20) {
          baseR = (0.068 + Math.sin((u / 0.20) * Math.PI * 0.85) * 0.038) * k;
        } else if (u < 0.50) {
          baseR = (0.066 + Math.sin(((u - 0.20) / 0.30) * Math.PI) * 0.015) * k;
        } else if (u < 0.58) {
          baseR = (0.060 - Math.sin(((u - 0.50) / 0.08) * Math.PI) * 0.011) * k;
        } else {
          const fk = (u - 0.58) / 0.42;
          const flare = Math.exp(-Math.pow((fk - 0.24) / 0.20, 2)) * 0.030;
          baseR = (0.060 - fk * 0.018 + flare) * k;
        }

        const wElbow = 平滑阶跃(0.42, 0.58, u);
        const wWrist = 平滑阶跃(0.84, 1.0, u);
        const wShoulder = (1 - 平滑阶跃(0.06, 0.20, u)) * 0.65;
        const wUpper = Math.max(0, 1 - wShoulder - wElbow);
        const wFore = Math.max(0, wElbow * (1 - wWrist));

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang);
          const cA = Math.cos(ang);
          let rMod = baseR;
          let shade = 1.0;

          const barkGrain = Math.sin(ang * 8 + u * 4.5) * 0.005 * k;
          rMod += barkGrain;
          shade += barkGrain * 15;

          const deltCut = Math.exp(-Math.pow((u - 0.19) / 0.035, 2));
          rMod -= deltCut * 0.013 * k;
          shade -= deltCut * 0.26;

          const upperEnv = Math.exp(-Math.pow((u - 0.35) / 0.11, 2));
          if (upperEnv > 0.05) {
            const bicep = cA > 0 ? Math.pow(cA, 1.40) * 0.044 * k : 0;
            const tricep = cA < 0 ? Math.pow(-cA, 1.25) * 0.028 * k : 0;
            const septum = Math.exp(-Math.pow(cA / 0.22, 2)) * 0.015 * k;
            rMod += upperEnv * (bicep + tricep - septum);
            shade += upperEnv * ((bicep + tricep) * 5.8 - septum * 17.0);
          }

          const foreEnv = Math.exp(-Math.pow((u - 0.68) / 0.11, 2));
          if (foreEnv > 0.05) {
            const ridge = Math.pow(Math.abs(sA), 1.4) * 0.022 * k;
            const tend = Math.exp(-Math.pow(cA / 0.22, 2)) * 0.009 * k;
            rMod += foreEnv * (ridge - tend);
            shade += foreEnv * (ridge * 4.8 - tend * 15.0);
          }

          pos.push(sA * rMod, y, cA * rMod);
          uv.push(p / N周, u * 1.8);
          const cl = Math.max(0.54, Math.min(1.18, shade));
          col.push(0.68 * cl, 0.44 * cl, 0.24 * cl);

          const weights: [number, number][] = [
            [0, wShoulder],
            [1, wUpper],
            [2, wFore],
            [3, wWrist],
          ].sort((a, b) => b[1] - a[1]) as [number, number][];
          const sum = weights.reduce((acc, item) => acc + item[1], 0) || 1;
          for (let j = 0; j < 4; j++) {
            sIdx.push(weights[j][0]);
            sWgt.push(weights[j][1] / sum);
          }
        }
      }

      const 顶心 = pos.length / 3;
      pos.push(0, 0.06 * k, 0);
      uv.push(0.5, 0);
      col.push(0.9, 0.9, 0.9);
      sIdx.push(0, 0, 0, 0);
      sWgt.push(1, 0, 0, 0);

      const 底心 = pos.length / 3;
      pos.push(0, -臂总长, 0);
      uv.push(0.5, 1);
      col.push(0.85, 0.85, 0.85);
      sIdx.push(3, 0, 0, 0);
      sWgt.push(1, 0, 0, 0);

      for (let r = 0; r < N环 - 1; r++) {
        const a0 = r * N周;
        const b0 = (r + 1) * N周;
        for (let p = 0; p < N周; p++) {
          const pN = (p + 1) % N周;
          tri.push(a0 + p, b0 + p, a0 + pN, a0 + pN, b0 + p, b0 + pN);
        }
      }
      const 末环 = (N环 - 1) * N周;
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        tri.push(顶心, p, pN);
        tri.push(底心, 末环 + pN, 末环 + p);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
      geo.setIndex(tri);
      geo.computeVertexNormals();

      const 肩点 = new THREE.Vector3(sx * 0.32 * k, 0.56 * k, 0.04 * k);
      const 大臂枢 = new THREE.Group();
      大臂枢.position.copy(肩点);
      this.树干胸枢.add(大臂枢);

      const 肩骨 = new THREE.Bone();
      const 上臂骨 = new THREE.Bone();
      肩骨.add(上臂骨);
      const 肘枢 = new THREE.Bone();
      肘枢.position.set(0, -L1, 0);
      上臂骨.add(肘枢);
      const 腕枢 = new THREE.Bone();
      腕枢.position.set(0, -L2, 0);
      肘枢.add(腕枢);

      const 骨架 = new THREE.Skeleton([肩骨, 上臂骨, 肘枢, 腕枢]);
      const 臂网 = new THREE.SkinnedMesh(geo, 树皮木肌材);
      臂网.castShadow = true;
      臂网.receiveShadow = true;
      臂网.frustumCulled = false;
      臂网.add(肩骨);
      臂网.bind(骨架);
      大臂枢.add(臂网);

      // 结实五指木纹重拳：绕扣锤柄死死握紧
      const 掌枢 = new THREE.Group();
      const 拳心 = new THREE.Mesh(new THREE.BoxGeometry(0.094 * k, 0.090 * k, 0.108 * k), 浅木腮材);
      拳心.castShadow = true;
      掌枢.add(拳心);
      for (let fi = 0; fi < 4; fi++) {
        const 指节 = new THREE.Mesh(new THREE.BoxGeometry(0.056 * k, 0.070 * k, 0.022 * k), 树皮纯);
        指节.position.set(-sx * 0.045 * k, -0.012 * k, (-0.036 + fi * 0.024) * k);
        掌枢.add(指节);
      }
      const 拇指 = new THREE.Mesh(new THREE.BoxGeometry(0.042 * k, 0.040 * k, 0.044 * k), 浅木腮材);
      拇指.position.set(sx * 0.044 * k, 0.018 * k, 0.028 * k);
      掌枢.add(拇指);
      腕枢.add(掌枢);

      return { 大臂枢, 上臂骨, 肘枢, 腕枢, 掌枢, 肩点 };
    };

    this.左肌臂 = 建瘦肌树枝臂(1);
    this.右肌臂 = 建瘦肌树枝臂(-1);

    // 5. 长柄锻钢大铁锹（顶部带横木D形握把 + 黑防滑缠带 + 锻铁套筒银铆钉 + 踩脚翻边 + 弧面尖头磨亮刃口大钢铲）
    this.大锤总枢 = new THREE.Group();
    this.树干胸枢.add(this.大锤总枢);

    this.大锤花棍枢 = new THREE.Group();
    this.大锤总枢.add(this.大锤花棍枢);

    this.大锤偏移枢 = new THREE.Group();
    this.大锤花棍枢.add(this.大锤偏移枢);

    this.大锤柄伸缩枢 = new THREE.Group();
    this.大锤偏移枢.add(this.大锤柄伸缩枢);

    const 木柄长 = 1.72 * 锤倍 * k;
    const 锹木柄 = new THREE.Mesh(new THREE.CylinderGeometry(0.040 * k, 0.046 * k, 木柄长, 10), 锤木柄材);
    锹木柄.rotation.x = Math.PI / 2;
    锹木柄.position.set(0, 0, 木柄长 * 0.5 - 0.36 * 锤倍 * k);
    锹木柄.castShadow = true;
    this.大锤柄伸缩枢.add(锹木柄);

    for (const gz of [-0.12 * 锤倍 * k, 0.14 * 锤倍 * k]) {
      const 缠带 = new THREE.Mesh(new THREE.CylinderGeometry(0.051 * k, 0.051 * k, 0.14 * k, 10), 缠布材);
      缠带.rotation.x = Math.PI / 2;
      缠带.position.set(0, 0, gz);
      this.大锤柄伸缩枢.add(缠带);
    }

    // 顶端铁锹 D 形横把
    const 尾箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.044 * k, 0.08 * k, 10), 铸铁锤材);
    尾箍.rotation.x = Math.PI / 2;
    尾箍.position.set(0, 0, -0.35 * 锤倍 * k);
    this.大锤柄伸缩枢.add(尾箍);

    for (const sx of [-1, 1]) {
      const 叉臂 = new THREE.Mesh(new THREE.BoxGeometry(0.026 * k, 0.032 * k, 0.125 * k), 铸铁锤材);
      叉臂.position.set(sx * 0.068 * k, 0, -0.415 * 锤倍 * k);
      叉臂.rotation.y = -sx * 0.42;
      this.大锤柄伸缩枢.add(叉臂);
    }
    const 横木把 = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * k, 0.028 * k, 0.22 * k, 10), 锤木柄材);
    横木把.rotation.z = Math.PI / 2;
    横木把.position.set(0, 0, -0.468 * 锤倍 * k);
    横木把.castShadow = true;
    this.大锤柄伸缩枢.add(横木把);

    this.大锤头枢 = new THREE.Group();
    this.大锤头枢.position.set(0, 0, 1.70 * 锤倍 * k);
    this.大锤偏移枢.add(this.大锤头枢);

    const S = 锤大 * k;
    const 铁套筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.049 * k, 0.066 * S, 0.26 * S, 12), 铸铁锤材);
    铁套筒.rotation.x = Math.PI / 2;
    铁套筒.position.set(0, 0, -0.49 * S);
    铁套筒.castShadow = true;
    this.大锤头枢.add(铁套筒);

    const 脊筋 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * S, 0.014 * S, 0.24 * S, 8), 铸铁锤材);
    脊筋.rotation.x = Math.PI / 2;
    脊筋.position.set(0, -0.008 * S, -0.32 * S);
    this.大锤头枢.add(脊筋);

    for (const rz of [-0.54 * S, -0.44 * S]) {
      const 铆钉 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * S, 0.012 * S, 0.125 * S, 8), 亮钢击面材);
      铆钉.position.set(0, 0, rz);
      this.大锤头枢.add(铆钉);
    }

    for (const sx of [-1, 1]) {
      const 踩脚边 = new THREE.Mesh(new THREE.BoxGeometry(0.25 * S, 0.038 * S, 0.048 * S), 铸铁锤材);
      踩脚边.position.set(sx * 0.20 * S, 0.010 * S, -0.428 * S);
      踩脚边.castShadow = true;
      this.大锤头枢.add(踩脚边);
    }

    // 弧面收尖磨亮刃口宽体钢铲斗（闭合实体三角网格）
    const NU = 10;
    const NS = 8;
    const 铲Pos: number[] = [];
    const 铲Col: number[] = [];
    const 铲Idx: number[] = [];
    const 半宽 = (u: number) => {
      if (u < 0.34) return 0.348 * S * (1 - 0.07 * (u / 0.34));
      const tt = (u - 0.34) / 0.66;
      return 0.324 * S * Math.pow(Math.max(0.08, 1 - tt * 0.90), 0.72);
    };
    const 中面Y = (u: number, s: number) =>
      (s * s - 0.36) * 0.052 * S * (1 - 0.42 * u * u) -
      Math.sin(u * Math.PI) * 0.028 * S -
      0.015 * S * Math.exp(-(s * s) / 0.045) * Math.max(0, 1 - u / 0.55);
    const 半厚 = (u: number, s: number) => Math.max(0.004 * S, (0.014 - 0.006 * u - 0.004 * s * s) * S);

    const 顶标 = (i: number, j: number) => i * (NS + 1) + j;
    const 底Off = (NU + 1) * (NS + 1);
    const 底标 = (i: number, j: number) => 底Off + i * (NS + 1) + j;

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      for (let i = 0; i <= NU; i++) {
        const u = i / NU;
        const z = (-0.44 + u * 0.57) * S;
        const hw = 半宽(u);
        for (let j = 0; j <= NS; j++) {
          const s = (j / NS) * 2 - 1;
          const x = s * hw;
          const y = 中面Y(u, s) + sign * 半厚(u, s);
          铲Pos.push(x, y, z);

          const edge = Math.max(Math.max(0, (u - 0.70) / 0.30), Math.max(0, (Math.abs(s) - 0.72) / 0.28));
          const cMix = Math.min(1, Math.pow(edge, 0.85));
          const r = 0.24 * (1 - cMix) + 0.88 * cMix;
          const g = 0.27 * (1 - cMix) + 0.92 * cMix;
          const b = 0.32 * (1 - cMix) + 0.97 * cMix;
          铲Col.push(r, g, b);
        }
      }
    }

    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NS; j++) {
        铲Idx.push(顶标(i, j), 顶标(i + 1, j), 顶标(i, j + 1));
        铲Idx.push(顶标(i + 1, j), 顶标(i + 1, j + 1), 顶标(i, j + 1));
        铲Idx.push(底标(i, j), 底标(i, j + 1), 底标(i + 1, j));
        铲Idx.push(底标(i + 1, j), 底标(i, j + 1), 底标(i + 1, j + 1));
      }
    }
    for (let i = 0; i < NU; i++) {
      铲Idx.push(顶标(i, 0), 底标(i, 0), 顶标(i + 1, 0), 顶标(i + 1, 0), 底标(i, 0), 底标(i + 1, 0));
      铲Idx.push(顶标(i, NS), 顶标(i + 1, NS), 底标(i, NS), 顶标(i + 1, NS), 底标(i + 1, NS), 底标(i, NS));
    }
    for (let j = 0; j < NS; j++) {
      铲Idx.push(顶标(0, j), 顶标(0, j + 1), 底标(0, j), 顶标(0, j + 1), 底标(0, j + 1), 底标(0, j));
      铲Idx.push(顶标(NU, j), 底标(NU, j), 顶标(NU, j + 1), 顶标(NU, j + 1), 底标(NU, j), 底标(NU, j + 1));
    }

    const 铲斗几何 = new THREE.BufferGeometry();
    铲斗几何.setAttribute('position', new THREE.Float32BufferAttribute(铲Pos, 3));
    铲斗几何.setAttribute('color', new THREE.Float32BufferAttribute(铲Col, 3));
    铲斗几何.setIndex(铲Idx);
    铲斗几何.computeVertexNormals();
    const 钢铲斗 = new THREE.Mesh(铲斗几何, 铲斗钢材);
    钢铲斗.castShadow = true;
    钢铲斗.receiveShadow = true;
    this.大锤头枢.add(钢铲斗);

    this.锤头触地探针 = new THREE.Object3D();
    this.锤头触地探针.position.set(0, 0, 0.13 * 锤大 * k);
    this.大锤头枢.add(this.锤头触地探针);

    // 6. 花盆底沿 + 铁锹刃尖双漂移擦地火花探针（铁锹端关闭白烟，仅留清脆擦痕与锐利迸裂火花）
    this.漂移触点组 = [];
    const 盆挂点 = new THREE.Object3D();
    盆挂点.position.set(0, 0.015 * k, 0);
    this.花盆摇枢.add(盆挂点);
    this.漂移触点组.push({
      键后缀: 'boxtree-pot',
      挂点: 盆挂点,
      贴地: true,
      宽: 0.40 * 盆倍 * k,
      轨色: [0.56, 0.30, 0.18],
      烟色: [0.74, 0.44, 0.28],
      烟起大: 0.28,
      烟终大: 1.05,
      烟频: 8,
      烟浓: 0.18,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });
    this.漂移触点组.push({
      键后缀: 'boxtree-shovel',
      挂点: this.锤头触地探针,
      贴地: false,
      宽: 0.28 * 锤大 * k,
      轨色: [1.0, 0.55, 0.12],
      烟色: [0.80, 0.62, 0.42],
      烟起大: 0.1,
      烟终大: 0.2,
      烟频: 0,
      烟浓: 0,
      有火花: true,
      世界坐标: new THREE.Vector3(),
    });

    this.构建雪松残影队列(k, 盆倍, 锤倍, 锤大);
  }

  private 构建雪松残影队列(k: number, 盆倍: number, 锤倍: number, 锤大: number) {
    this.残影队列 = [];
    const 盆影几 = new THREE.CylinderGeometry(0.46 * 盆倍 * k, 0.33 * 盆倍 * k, 0.70 * k, 14);
    盆影几.translate(0, 0.35 * k, 0);
    const 身影几 = new THREE.CylinderGeometry(0.20 * k, 0.22 * k, 0.92 * k, 10);
    身影几.translate(0, 0.24 * k, 0);
    const 冠影部分: THREE.BufferGeometry[] = [];
    const 下层影 = new THREE.ConeGeometry(0.88 * k, 0.62 * k, 10);
    下层影.translate(0, 1.04 * k, -0.04 * k);
    冠影部分.push(下层影);
    const 中层影 = new THREE.ConeGeometry(0.68 * k, 0.58 * k, 10);
    中层影.translate(0, 1.44 * k, -0.04 * k);
    冠影部分.push(中层影);
    const 顶层影 = new THREE.ConeGeometry(0.46 * k, 0.68 * k, 10);
    顶层影.translate(0, 1.88 * k, -0.04 * k);
    冠影部分.push(顶层影);
    const 冠影几 = 合并静态几何组(冠影部分);

    const 锤影部分: THREE.BufferGeometry[] = [];
    const 影柄 = new THREE.CylinderGeometry(0.040 * k, 0.040 * k, 1.76 * 锤倍 * k, 8);
    影柄.rotateX(Math.PI / 2);
    影柄.translate(0, 0, 0.52 * 锤倍 * k);
    锤影部分.push(影柄);
    const 影把 = new THREE.CylinderGeometry(0.028 * k, 0.028 * k, 0.22 * k, 6);
    影把.rotateZ(Math.PI / 2);
    影把.translate(0, 0, -0.46 * 锤倍 * k);
    锤影部分.push(影把);
    const 影铲 = new THREE.CylinderGeometry(0.05 * 锤大 * k, 0.34 * 锤大 * k, 0.56 * 锤大 * k, 4);
    影铲.rotateX(Math.PI / 2);
    影铲.scale(1.0, 0.14, 1.0);
    影铲.translate(0, 0, 1.70 * 锤倍 * k - 0.16 * 锤大 * k);
    锤影部分.push(影铲);
    const 锤影几 = 合并静态几何组(锤影部分);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 盆材 = new THREE.MeshBasicMaterial({ color: 0xc25937, transparent: true, opacity: 0, depthWrite: false });
      const 干材 = new THREE.MeshBasicMaterial({ color: 0x8b5a2b, transparent: true, opacity: 0, depthWrite: false });
      const 冠材 = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0, depthWrite: false });

      const 影盆枢 = new THREE.Group();
      影盆枢.add(new THREE.Mesh(盆影几, 盆材));
      影组.add(影盆枢);

      const 影躯干枢 = new THREE.Group();
      影躯干枢.position.set(0, 0.82 * k, 0);
      影躯干枢.add(new THREE.Mesh(身影几, 干材));
      影躯干枢.add(new THREE.Mesh(冠影几, 冠材));
      影盆枢.add(影躯干枢);

      const 影锤枢 = new THREE.Group();
      影锤枢.add(new THREE.Mesh(锤影几, 盆材));
      影躯干枢.add(影锤枢);

      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        影盆枢,
        影躯干枢,
        影锤枢,
        盆材,
        干材,
        冠材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        总缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        盆倾X: 0,
        盆歪Z: 0,
        腰倾X: 0,
        腰转Y: 0,
        锤位置: new THREE.Vector3(),
        锤四元数: new THREE.Quaternion(),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.42,
      });
    }
  }

  private 求解树臂双骨IK(
    臂: 树枝肌臂组,
    目标腕点: THREE.Vector3,
    sx: number,
    L1: number,
    L2: number,
    锤四元数: THREE.Quaternion
  ) {
    _树向量1.subVectors(目标腕点, 臂.肩点);
    const 原始距 = _树向量1.length();
    const 最大伸 = (L1 + L2) * 0.997;
    const 最小伸 = Math.abs(L1 - L2) + 0.14;
    const d = Math.max(最小伸, Math.min(最大伸, 原始距 || 0.4));
    if (原始距 > 1e-4) _树向量1.multiplyScalar(1 / 原始距);
    else _树向量1.set(0, -1, 0);

    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const alpha = Math.acos(cosA);
    const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)));
    const 内角 = Math.acos(cosB);

    // 肘部往身体左右外侧(±X)并微向下后展开，绝不横挡正脸也绝不往后背折穿模！
    _树Y轴.copy(_树向量1).negate();
    _树向量2.set(sx * 0.78, -0.52, -0.35).normalize();
    const dot = _树向量2.dot(_树向量1);
    _树Z轴.copy(_树向量2).addScaledVector(_树向量1, -dot).negate();
    if (_树Z轴.lengthSq() < 1e-4) _树Z轴.set(-sx * 0.85, 0, 0.35).normalize();
    else _树Z轴.normalize();
    _树X轴.crossVectors(_树Y轴, _树Z轴).normalize();
    _树Z轴.crossVectors(_树X轴, _树Y轴).normalize();

    _树矩阵.makeBasis(_树X轴, _树Y轴, _树Z轴);
    臂.大臂枢.quaternion.setFromRotationMatrix(_树矩阵);
    臂.上臂骨.rotation.set(alpha, 0, 0);
    臂.肘枢.rotation.set(-(Math.PI - 内角), 0, 0);

    _树四元数1.setFromEuler(臂.上臂骨.rotation);
    _树四元数2.setFromEuler(臂.肘枢.rotation);
    _树逆四元数.copy(臂.大臂枢.quaternion).multiply(_树四元数1).multiply(_树四元数2).invert();
    臂.腕枢.quaternion.copy(_树逆四元数).multiply(锤四元数);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 盆倍 = Number(this.参数.花盆大小) || 1.0;
    const 锤倍 = Number(this.参数.大锤长度) || 1.0;
    const 锤大 = Number(this.参数.锤头大小) || 1.05;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    if (Math.abs(转向角) > 0.04) {
      this.上次转弯侧 = 转向角 > 0 ? 1 : -1;
    } else if (Math.abs(侧偏) > 0.06) {
      this.上次转弯侧 = 侧偏 > 0 ? 1 : -1;
    }
    this.当前挥锤侧平滑 += (this.上次转弯侧 - this.当前挥锤侧平滑) * (1 - Math.exp(-8.5 * dt));
    const sideS = this.当前挥锤侧平滑;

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
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是拐弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 是空中滞空 = !!环境?.是否腾空 && !是飞天 && !是复位 && !是打晕 && !是撞车 && !是冲线 && !是攻击 && !是死亡 && !是吟唱;
    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    const 是倒车 =
      this.当前动作 !== '待机' &&
      (!!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱 &&
      !加速中;
    const 漂移角量 = Math.abs(环境?.漂移侧滑角 ?? 0);
    const 漂移权 =
      !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是倒车 && !是死亡 && !是吟唱
        ? 环境?.是否漂移
          ? 1.0
          : 漂移角量 > 0.14
            ? Math.min(1.0, (漂移角量 - 0.10) / 0.28)
            : !环境 && 是拐弯
              ? Math.min(1.0, Math.max(0, (Math.abs(侧偏) - 0.14) / 0.34))
              : 0
        : 0;
    const 是漂移态 = 漂移权 > 0.25;
    const 漂移向 = Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : sideS;
    const 冲刺前倾 =
      !是急刹 && !是倒车 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是死亡 && !是吟唱
        ? 是大喷 || 有氨气加速
          ? 1.0
          : 是双喷
            ? 0.85
            : 是小喷
              ? 0.58
              : 0
        : 0;

    const 展示台跑 = !环境 && (加速中 || 是拐弯 || 是冲线);
    const 倒车速 = 是倒车 ? Math.max(8, Math.abs(速度)) : 0;
    const 跑动速度 = 是倒车 ? 倒车速 : 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = !是死亡 && !是吟唱 && (是倒车 || 跑动速度 > 0.6 || 加速中 || 是拐弯);
    const 是等候 =
      this.当前动作 === '待机' &&
      !正在跑 &&
      !是空中滞空 &&
      !是倒车 &&
      !加速中 &&
      !是起步 &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    let 攻跃高 = 0;
    let 攻回旋Y = 0;
    let 攻落地压 = 0;
    if (是攻击) {
      if (攻相01 < 0.18) {
        const a = 攻相01 / 0.18;
        攻蓄力 = Math.sin(a * Math.PI * 0.5);
        攻回旋Y = 是侧攻 ? -攻向 * 0.24 * 攻蓄力 : 0;
      } else if (攻相01 < 0.78) {
        const a = (攻相01 - 0.18) / 0.60;
        const sm = a * a * (3 - 2 * a);
        攻跃高 = Math.sin(a * Math.PI);
        攻出击 = Math.sin(Math.pow(a, 0.82) * Math.PI);
        攻回旋Y = 是侧攻 ? 攻向 * (-0.24 + sm * (Math.PI * 2 + 0.24)) : 0;
      } else {
        const a = (攻相01 - 0.78) / 0.22;
        攻落地压 = Math.sin(a * Math.PI);
        攻跃高 = Math.abs(Math.sin(a * Math.PI)) * 0.08;
        攻出击 = Math.max(0, 1 - a) * 0.12;
        攻回旋Y = 0;
      }
    }

    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(
      是侧攻 && 攻相01 >= 0.14,
      攻向,
      攻相01,
      0x22c55e,
      0xfacc15,
      2.48 * k,
      (1.16 + 攻跃高 * 0.68) * k,
      0.02
    );

    // 1. 清晰有力的铁锹撑杆跃进节拍（前植铁锹撑跃腾空 -> 花盆底稳落地 -> 高高抬起铁锹大步伸向身前一大截 -> 狠砸前方路面继续撑）
    const 速度比 = Math.min(2.0, 跑动速度 / 36);
    const 加速倍 = 是大喷 ? 1.28 : 是双喷 ? 1.20 : 是小喷 ? 1.12 : 有氨气加速 ? 1.24 : 是倒车 ? 0.90 : 1.0;
    const 掘地频 = (10.2 + 速度比 * 6.9) * 加速倍;
    if (正在跑 && !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位) {
      this.掘地相位 += dt * 掘地频;
    }
    const digU = (((this.掘地相位 % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);

    const 盆宽补 = Math.max(1.0, 盆倍);
    const 锤底贴地高 = 0.15 * 锤大 * k;
    const 有效撑长 = Math.min(1.66 * k, 1.40 * 锤倍 * k);
    const 站姿握长 = Math.min(1.36 * k, 有效撑长 * 0.96);
    const 起手竖高 = 锤底贴地高 + Math.sqrt(Math.max(0.2 * k * k, 有效撑长 * 有效撑长 - 0.08 * k * k));
    const 最高可行撑高 = Math.max(0.76 * k, 起手竖高 - 0.52 * k);
    const 撑起峰高 = Math.min(最高可行撑高, (0.86 + 速度比 * 0.04 + (加速倍 - 1) * 0.03) * k);
    const 盆跨幅 = Math.min(1.62, 1.36 + 速度比 * 0.12 + (加速倍 - 1) * 0.08) * k;
    const 倒跨幅 = Math.min(0.96, 0.68 + 速度比 * 0.16) * k;
    const 倒峰高 = Math.min(最高可行撑高 * 0.66, (0.46 + 速度比 * 0.14) * k);
    const 初锚Z = 0.26 * k;

    let 窜跃Y = 0;
    let 盆移Z = 0;
    let 落地压 = 0;
    let 目标盆倾X = 0;
    let 目标腰倾X = 0;
    let 目标腰转Y = sideS * 0.48;
    let 锤撑着地 = false;

    if (正在跑 && !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位) {
      if (是倒车) {
        if (digU < 0.22) {
          // 倒车第1拍：花盆从后归位并抬锤往前探砸前方路面
          const a = digU / 0.22;
          const sm = a * a * (3 - 2 * a);
          const recT = (0.18 + digU) / 0.40;
          const recSm = recT * recT * (3 - 2 * recT);
          窜跃Y = 0;
          盆移Z = (-0.5 + recSm) * 倒跨幅;
          目标盆倾X = -0.06 * sm;
          目标腰倾X = -0.10 - 0.08 * sm;
          目标腰转Y = sideS * (0.78 - 0.10 * sm);
          锤撑着地 = a > 0.85;
        } else if (digU < 0.68) {
          // 倒车第2拍：铁锤死钉花盆前方地面，双手往前撑推把花盆往后(-Z)顶走！
          const a = (digU - 0.22) / 0.46;
          const 升弧 = Math.sin(Math.pow(a, 0.84) * Math.PI);
          窜跃Y = 升弧 * 倒峰高;
          盆移Z = (0.5 - a) * 倒跨幅;
          目标盆倾X = -0.14 * 升弧;
          目标腰倾X = -0.18 - 0.10 * 升弧;
          目标腰转Y = sideS * (0.68 + 0.18 * a);
          锤撑着地 = true;
        } else if (digU < 0.82) {
          // 倒车第3拍：花盆退到后方砸地坐稳，大锤仍斜楔在前方
          const a = (digU - 0.68) / 0.14;
          窜跃Y = 0;
          盆移Z = -0.5 * 倒跨幅;
          落地压 = Math.sin(a * Math.PI);
          目标盆倾X = -0.06 * (1 - a);
          目标腰倾X = -0.16;
          目标腰转Y = sideS * 0.86;
          锤撑着地 = true;
        } else {
          // 倒车第4拍：坐稳后高抬铁锹回拉准备下一推
          const a = (digU - 0.82) / 0.18;
          const sm = a * a * (3 - 2 * a);
          const recT = (digU - 0.82) / 0.40;
          const recSm = recT * recT * (3 - 2 * recT);
          窜跃Y = 0;
          盆移Z = (-0.5 + recSm) * 倒跨幅;
          目标盆倾X = 0.03 * sm;
          目标腰倾X = -0.14 + 0.04 * sm;
          目标腰转Y = sideS * (0.86 - 0.08 * sm);
        }
      } else {
        if (digU < 0.42) {
          // 第1拍：铁锹死钉前方路面，双手狠往下往后猛撑把花盆高高撑跃越过铁锹！
          const a = digU / 0.42;
          const 升弧 = Math.sin(Math.pow(a, 0.96) * Math.PI);
          窜跃Y = 升弧 * 撑起峰高;
          盆移Z = (-0.5 + Math.pow(a, 0.85)) * 盆跨幅;
          目标盆倾X = 0.14 * 升弧 - 0.04 * a;
          目标腰倾X = 0.16 + 0.06 * 升弧;
          目标腰转Y = sideS * (0.34 + 0.34 * a);
          锤撑着地 = true;
        } else if (digU < 0.52) {
          // 第2拍：花盆底稳稳砸地坐实（窜跃Y=0），缓冲后立刻收锹！
          const a = (digU - 0.42) / 0.10;
          窜跃Y = 0;
          盆移Z = 0.5 * 盆跨幅;
          落地压 = Math.sin(a * Math.PI);
          目标盆倾X = 0.05 * (1 - a);
          目标腰倾X = 0.14 - 0.06 * a;
          目标腰转Y = sideS * 0.68;
          锤撑着地 = a < 0.55;
        } else {
          // 第3-4拍：花盆底着地稳步滑归同时，把大铁锹高高抬离地面、顺体侧大力伸向身前一大截，再前劈砸地！
          const a = (digU - 0.52) / 0.48;
          const sm = a * a * (3 - 2 * a);
          const swing = Math.sin(Math.min(1, a / 0.84) * Math.PI * 0.5);
          窜跃Y = 0;
          盆移Z = (0.5 - sm) * 盆跨幅;
          目标盆倾X = -0.05 * Math.sin(a * Math.PI);
          目标腰倾X = 0.08 + 0.12 * swing;
          目标腰转Y = sideS * (0.68 - 0.34 * swing);
          锤撑着地 = a > 0.95;
        }

        // 漂移：压低窜跃狠狠贴地滑铲擦火花，顺势朝弯内侧扭腰探身
        if (漂移权 > 0.02) {
          窜跃Y *= 1 - 漂移权 * 0.86;
          盆移Z *= 1 - 漂移权 * 0.78;
          目标腰倾X += 漂移权 * 0.16;
          目标腰转Y = 目标腰转Y * (1 - 漂移权 * 0.5) + 漂移向 * 0.42 * 漂移权;
        }

        // 氨气/大小喷冲刺：整根树身与花盆强烈往前压冲，大步蓄势破风前倾
        if (冲刺前倾 > 0.01) {
          目标盆倾X += 冲刺前倾 * 0.24;
          目标腰倾X += 冲刺前倾 * 0.20;
        }
      }
    }

    const 起步相 = (t % 2.2) / 2.2;
    const 起步抬锤权 = 是嘲讽 ? 平滑阶跃(0.06, 0.22, 起步相) * (1 - 平滑阶跃(0.46, 0.62, 起步相)) : 0;

    let 目标盆歪Z = -侧偏 * (0.18 + 0.12 * 漂移权) + 惯性态.离心甩 * 0.05 - sideS * 0.03;
    let 目标腰歪Z = -侧偏 * (0.10 + 0.10 * 漂移权) + 惯性态.离心甩 * 0.04;
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.78) : null;
    const 亡蓄 = 亡态 ? 亡态.蓄 * Math.min(1, this.动作计时 / 0.10) : 0;
    if (亡态) {
      const d = 亡态.终倒;
      const f = 1 - d;
      目标盆倾X = -0.18 * 亡蓄 + 1.24 * d;
      目标盆歪Z = -0.12 * 亡蓄 + 0.28 * d;
      目标腰倾X = 0.05 * f - 0.20 * 亡蓄 + 0.22 * d + 0.14 * 亡态.弹;
      目标腰歪Z = 0.10 * d;
      目标腰转Y = sideS * 0.36 * f + 0.22 * 亡蓄 - 0.25 * d;
    } else if (是吟唱) {
      目标盆倾X = -0.06 + Math.sin(t * 2.6) * 0.04;
      目标盆歪Z = Math.sin(t * 2.4) * 0.05;
      目标腰倾X = -0.20 + Math.sin(t * 3.0) * 0.05;
      目标腰歪Z = 0;
      目标腰转Y = Math.sin(t * 2.0) * 0.12;
    } else if (是空中滞空) {
      窜跃Y = Math.sin(t * 7.5) * 0.045 * k;
      目标盆倾X = -0.22 + 冲刺前倾 * 0.16 + Math.sin(t * 8.2) * 0.06;
      目标盆歪Z = -侧偏 * 0.24 + Math.cos(t * 7.0) * 0.06;
      目标腰倾X = -0.14 + Math.sin(t * 9.0) * 0.10;
      目标腰歪Z = -侧偏 * 0.14;
      目标腰转Y = sideS * 0.44 + 侧偏 * 0.34;
    } else if (是等候) {
      目标盆歪Z = Math.sin(t * 1.5) * 0.045;
      目标腰歪Z = Math.sin(t * 1.5 + 0.4) * 0.03;
      目标盆倾X = Math.sin(t * 2.1) * 0.03;
      目标腰倾X = 0.05 + Math.sin(t * 2.1) * 0.04;
      目标腰转Y = sideS * 0.36 + Math.sin(t * 1.15) * 0.28;
      锤撑着地 = true;
    } else if (是嘲讽) {
      const 热身转 = Math.sin(t * 7.2) * 0.50;
      const 蓄力颤 = Math.sin(t * 34) * 0.05;
      目标盆倾X = (-0.10 + Math.cos(t * 14) * 0.06) * 起步抬锤权 + (0.12 + 蓄力颤) * (1 - 起步抬锤权);
      目标盆歪Z = Math.sin(t * 7.2) * 0.12 * 起步抬锤权 + Math.cos(t * 28) * 0.04 * (1 - 起步抬锤权);
      目标腰倾X = (-0.08 * 起步抬锤权) + (0.16 + Math.sin(t * 28) * 0.05) * (1 - 起步抬锤权);
      目标腰歪Z = Math.sin(t * 7.2) * 0.08 * 起步抬锤权;
      目标腰转Y = sideS * 0.38 + 热身转 * 起步抬锤权;
      锤撑着地 = 起步抬锤权 < 0.25;
    } else if (是笑话) {
      目标盆歪Z = Math.sin(t * 7.0) * 0.09;
      目标盆倾X = -0.12 + Math.abs(Math.sin(t * 14)) * 0.09;
      目标腰倾X = -0.22 + Math.sin(t * 14) * 0.12;
      目标腰转Y = sideS * 0.28 + Math.sin(t * 7.0) * 0.24;
    } else if (是跳舞) {
      目标盆歪Z = Math.sin(t * 8.4) * 0.18;
      目标腰歪Z = Math.sin(t * 8.4) * 0.14;
      目标盆倾X = Math.sin(t * 16.8) * 0.08;
      目标腰倾X = 0.06 + Math.cos(t * 16.8) * 0.08;
      目标腰转Y = Math.sin(t * 8.4) * 0.52;
    } else if (是急刹) {
      盆移Z = -0.10 * k;
      目标盆倾X = -0.20 + Math.sin(t * 28) * 0.02;
      目标盆歪Z = -侧偏 * 0.16 - sideS * 0.06;
      目标腰歪Z = -侧偏 * 0.10;
      目标腰倾X = -0.34;
      目标腰转Y = sideS * 0.44;
      锤撑着地 = true;
    } else if (是打晕) {
      目标盆歪Z = Math.sin(t * 13) * 0.24;
      目标腰歪Z = Math.cos(t * 11) * 0.18;
      目标盆倾X = Math.cos(t * 11) * 0.18;
      目标腰倾X = 0.24 + Math.sin(t * 15) * 0.20;
      目标腰转Y = Math.sin(t * 9) * 0.45;
    } else if (是撞车) {
      目标盆歪Z = Math.cos(t * 18) * 0.32;
      目标腰歪Z = Math.sin(t * 16) * 0.22;
      目标盆倾X = Math.sin(t * 17) * 0.26;
      目标腰转Y = Math.sin(t * 15) * 0.50;
    } else if (是冲线) {
      目标盆歪Z = Math.sin(t * 9.5) * 0.14;
      目标腰歪Z = Math.sin(t * 9.5) * 0.08;
      目标盆倾X = -0.05 + Math.cos(t * 9.5) * 0.05;
      目标腰倾X = -0.18;
      目标腰转Y = Math.sin(t * 6.2) * 0.14;
    } else if (是飞天) {
      目标盆歪Z = -侧偏 * 0.18 + Math.sin(t * 5.0) * 0.08;
      目标腰歪Z = -侧偏 * 0.10;
      目标盆倾X = -0.14 + Math.cos(t * 5.0) * 0.08;
      目标腰倾X = -0.14;
      目标腰转Y = Math.sin(t * 15) * 0.24;
    } else if (是普攻) {
      盆移Z = (-0.12 * 攻蓄力 + 0.36 * 攻出击) * k;
      目标盆倾X = -0.14 * 攻蓄力 + 0.18 * 攻出击;
      目标腰倾X = -0.16 * 攻蓄力 + 0.34 * 攻出击;
      目标腰转Y = 0.18 * 攻蓄力 - 0.22 * 攻出击;
    } else if (是侧攻) {
      目标盆倾X = -0.14 * 攻蓄力 + 0.14 * 攻跃高;
      目标腰倾X = 0.22 * 攻蓄力 + 0.26 * 攻出击 + 0.12 * 攻落地压;
      目标腰转Y = -攻向 * 0.56 * 攻蓄力 + 攻向 * 0.68 * 攻出击;
      目标盆歪Z = 攻向 * 0.12 * 攻蓄力 - 攻向 * 0.14 * 攻出击;
      目标腰歪Z = -攻向 * 0.10 * 攻出击;
    }
    if (重创.激活) {
      目标盆歪Z += -重创.推向 * 0.42 * 重创.包络 + 重创.震波 * 0.16;
      目标腰歪Z += -重创.推向 * 0.20 * 重创.包络;
      目标盆倾X += 0.26 * 重创.包络;
      目标腰转Y += -重创.推向 * 0.55 * 重创.包络;
    }

    const 盆倾限 = 是死亡 ? 1.45 : 0.55;
    const 盆倾弹簧限 = 是死亡 ? 1.45 : 0.65;
    const 盆歪Z = this.盆歪弹簧.更新(Math.max(-0.55, Math.min(0.55, 目标盆歪Z)), dt, 620, 32, 0.65);
    const 盆倾X = this.盆倾弹簧.更新(Math.max(-盆倾限, Math.min(盆倾限, 目标盆倾X)), dt, 1500, 48, 盆倾弹簧限);
    const 腰倾X = this.腰倾弹簧.更新(Math.max(-0.70, Math.min(0.76, 目标腰倾X)), dt, 1500, 48, 0.85);
    const 腰歪Z = this.腰歪弹簧.更新(Math.max(-0.45, Math.min(0.45, 目标腰歪Z)), dt, 720, 34, 0.70);
    const 腰转Y = this.腰转弹簧.更新(Math.max(-1.45, Math.min(1.45, 目标腰转Y)), dt, 1600, 50, 1.45);

    this.花盆摇枢.rotation.set(盆倾X, 0, 盆歪Z);
    this.树干腰枢.position.y = (是打晕 ? 0.46 : 0.60) * k;
    this.树干胸枢.rotation.set(腰倾X, 腰转Y, 腰歪Z);

    // 2. 在花盆总枢水平地面坐标系里定死锤头与握点
    let 锤伸长 = 1.0;
    let 锤头放大 = 1.0;
    const 换边避障 = Math.max(0, 1 - Math.abs(sideS) / 0.85);
    const 由握算锤_斜撑 = (gx: number, gz: number, dx: number, dz: number, hy: number, 用长 = 有效撑长) => {
      const horizSq = dx * dx + dz * dz;
      const dy = Math.sqrt(Math.max(0.25 * k * k, 用长 * 用长 - horizSq));
      _树目标握点_盆.set(gx, hy + dy, gz);
      _树目标锤头_盆.set(gx + dx, hy, gz + dz);
    };

    const 特写动作中 = 是空中滞空 || 是打晕 || 是撞车 || 是冲线 || 是飞天 || 是攻击 || 是死亡 || 是吟唱 || 是笑话 || 是跳舞 || (是嘲讽 && 起步抬锤权 > 0.05);

    if (亡态) {
      由握算锤_斜撑(
        sideS * 0.48 * 盆宽补 * k,
        0.48 * 盆宽补 * k,
        sideS * 0.06 * k,
        0.08 * k,
        锤底贴地高,
        站姿握长
      );
      const 站握X = _树目标握点_盆.x;
      const 站握Y = _树目标握点_盆.y + 0.16 * 亡蓄 * k;
      const 站握Z = _树目标握点_盆.z - 0.10 * 亡蓄 * k;
      const 站头X = _树目标锤头_盆.x;
      const 站头Y = _树目标锤头_盆.y + 0.34 * 亡蓄 * k;
      const 站头Z = _树目标锤头_盆.z - 0.08 * 亡蓄 * k;
      _树目标握点_盆.set(
        站握X + (0.45 * k - 站握X) * 亡态.终倒,
        站握Y + (0.44 * k - 站握Y) * 亡态.终倒 + 0.08 * 亡态.弹 * k,
        站握Z + (1.05 * k - 站握Z) * 亡态.终倒
      );
      _树目标锤头_盆.set(
        站头X + (0.68 * k - 站头X) * 亡态.终倒,
        站头Y + (0.24 * k - 站头Y) * 亡态.终倒 + 0.05 * 亡态.弹 * k,
        站头Z + (2.35 * k - 站头Z) * 亡态.终倒
      );
    } else if (是吟唱) {
      _树目标握点_盆.set(0, (1.62 + Math.sin(t * 3.0) * 0.06) * k, 0.44 * k);
      _树目标锤头_盆.set(Math.sin(t * 2.2) * 0.08 * k, (3.16 + Math.sin(t * 3.0) * 0.08) * k, 0.48 * k);
    } else if (是空中滞空) {
      _树目标握点_盆.set(sideS * 0.28 * 盆宽补 * k, (1.24 + Math.sin(t * 9.5) * 0.05) * k, 0.56 * k);
      _树目标锤头_盆.set(
        (sideS * 0.58 + Math.sin(t * 11.0) * 0.24 + 侧偏 * 0.32) * k,
        (2.26 + Math.cos(t * 9.0) * 0.14) * k,
        1.18 * k
      );
    } else if (是等候) {
      const 闲晃X = Math.sin(t * 1.15) * 0.05 * k;
      const 闲晃Z = Math.sin(t * 2.1) * 0.04 * k;
      由握算锤_斜撑(
        sideS * 0.48 * 盆宽补 * k + 闲晃X,
        0.48 * 盆宽补 * k + 闲晃Z,
        sideS * 0.06 * k - 闲晃X * 0.5,
        0.08 * k - 闲晃Z * 0.5,
        锤底贴地高,
        站姿握长
      );
    } else if (是嘲讽) {
      const 试挥握X = sideS * 0.26 * 盆宽补 * k;
      const 试挥握Y = 1.24 * k;
      const 试挥握Z = 0.60 * k;
      const 试挥头X = Math.sin(t * 7.2) * 0.88 * k;
      const 试挥头Y = (2.30 + Math.cos(t * 7.2) * 0.16) * k;
      const 试挥头Z = 1.26 * k;

      const vib = Math.abs(Math.sin(t * 28)) * 0.05 * k;
      由握算锤_斜撑(
        sideS * 0.44 * 盆宽补 * k,
        0.44 * 盆宽补 * k,
        sideS * 0.06 * k,
        0.34 * k,
        锤底贴地高 + vib,
        Math.min(有效撑长, 1.36 * k)
      );
      if (起步抬锤权 > 0.01) {
        _树目标握点_盆.set(
          _树目标握点_盆.x + (试挥握X - _树目标握点_盆.x) * 起步抬锤权,
          _树目标握点_盆.y + (试挥握Y - _树目标握点_盆.y) * 起步抬锤权,
          _树目标握点_盆.z + (试挥握Z - _树目标握点_盆.z) * 起步抬锤权
        );
        _树目标锤头_盆.set(
          _树目标锤头_盆.x + (试挥头X - _树目标锤头_盆.x) * 起步抬锤权,
          Math.max(锤底贴地高, _树目标锤头_盆.y + (试挥头Y - _树目标锤头_盆.y) * 起步抬锤权),
          _树目标锤头_盆.z + (试挥头Z - _树目标锤头_盆.z) * 起步抬锤权
        );
      }
    } else if (是笑话) {
      _树目标握点_盆.set(sideS * 0.26 * k, (1.16 + Math.abs(Math.sin(t * 14)) * 0.14) * k, 0.62 * k);
      _树目标锤头_盆.set(sideS * 0.46 * k, (2.24 + Math.abs(Math.sin(t * 14)) * 0.22) * k, 0.96 * k);
    } else if (是跳舞) {
      const 舞S = Math.sin(t * 8.4);
      _树目标握点_盆.set(舞S * 0.42 * k, (1.28 + Math.abs(Math.cos(t * 8.4)) * 0.12) * k, 0.68 * k);
      _树目标锤头_盆.set(舞S * 1.15 * k, (2.28 + Math.cos(t * 16.8) * 0.16) * k, 0.92 * k);
    } else if (是急刹) {
      由握算锤_斜撑(
        sideS * 0.40 * 盆宽补 * k,
        0.38 * k,
        sideS * 0.04 * k,
        0.62 * k,
        锤底贴地高,
        Math.min(有效撑长, 1.32 * k)
      );
    } else if (是打晕) {
      _树目标握点_盆.set(Math.sin(t * 14) * 0.20 * k, 1.00 * k, 0.50 * k);
      _树目标锤头_盆.set(Math.cos(t * 16) * 0.82 * k + 0.40 * k, 1.88 * k + Math.sin(t * 16) * 0.22 * k, 1.02 * k);
    } else if (是撞车) {
      _树目标握点_盆.set(Math.cos(t * 16) * 0.22 * k, 1.06 * k, 0.52 * k);
      _树目标锤头_盆.set(Math.sin(t * 15) * 0.96 * k, 1.86 * k + Math.cos(t * 19) * 0.32 * k, 1.24 * k);
    } else if (是冲线) {
      _树目标握点_盆.set((-0.22 + Math.sin(t * 6.8) * 0.08) * k, (1.32 + Math.sin(t * 13.6) * 0.06) * k, 0.86 * k);
      _树目标锤头_盆.set(
        (-0.22 + Math.sin(t * 6.8) * 0.08 + Math.cos(t * 24.0) * 0.96) * k,
        (1.32 + Math.sin(t * 13.6) * 0.06 + Math.sin(t * 24.0) * 0.96) * k,
        0.92 * k
      );
      锤伸长 = 1.0;
    } else if (是飞天) {
      _树目标握点_盆.set(0, 1.48 * k, 0.62 * k);
      _树目标锤头_盆.set(Math.cos(t * 15) * 1.05 * k, 3.34 * k, 0.62 * k + Math.sin(t * 15) * 1.05 * k);
      锤伸长 = 1.56;
    } else if (是普攻) {
      // 正前方铁锹猛捅：收腰抽锹 -> 双臂前推直刺正前方(+Z)
      _树目标握点_盆.set(0.08 * k, (1.16 + 0.08 * 攻蓄力 - 0.10 * 攻出击) * k, (0.34 * 攻蓄力 + 0.84 * 攻出击) * k);
      _树目标锤头_盆.set(0.08 * k, (1.58 * 攻蓄力 + 1.04 * 攻出击) * k, (0.58 + 1.98 * 攻出击) * k);
      锤伸长 = 1.0 + 攻出击 * 0.56;
      锤头放大 = 1.0 + 攻出击 * 0.38;
    } else if (是侧攻) {
      const 蓄X = -攻向 * 0.24 * 攻蓄力;
      const 击X = 攻向 * 0.36 * 攻出击;
      _树目标握点_盆.set((蓄X + 击X) * k, (1.12 + 0.10 * 攻蓄力 + 0.10 * 攻出击) * k, 0.48 * k);
      _树目标锤头_盆.set(
        (-攻向 * 0.95 * 攻蓄力 + 攻向 * 1.65 * 攻出击 + sideS * (1 - Math.max(攻蓄力, 攻出击)) * 0.42) * k,
        (1.24 + 0.52 * 攻蓄力 + 0.26 * 攻出击) * k,
        (0.48 + 0.42 * 攻出击) * k
      );
      锤伸长 = 1.0 + 攻出击 * 0.82;
      锤头放大 = 1.0 + 攻出击 * 0.58;
    } else if (是复位) {
      if (复相 < 0.68) {
        _树目标握点_盆.set(0, 1.24 * k, 0.58 * k);
        _树目标锤头_盆.set(Math.sin(t * 8) * 0.24 * k, 2.42 * k, 1.26 * k);
      } else {
        const drop = (复相 - 0.68) / 0.32;
        由握算锤_斜撑(
          sideS * 0.46 * 盆宽补 * k,
          0.46 * 盆宽补 * k,
          sideS * 0.06 * k,
          0.08 * k,
          锤底贴地高 + (1 - drop) * 0.28 * k,
          站姿握长
        );
      }
    } else if (是倒车) {
      // 倒车放锤方式：长锤一直撑在花盆前方地面，双手往前撑推把花盆往后(-Z)顶走！
      const 前锚世界Z = 0.5 * 倒跨幅 + 0.50 * k;
      const 初锚局部Z = 0.50 * k;
      const 末锚局部Z = 倒跨幅 + 0.50 * k;
      const 中转局部Z = 0.42 * k;
      const gx = sideS * 0.52 * 盆宽补 * k;
      let gz = 0.34 * k;
      const dx = sideS * 0.04 * k;
      let dz = 0.16 * k;
      let hy = 锤底贴地高;
      let 用长 = 有效撑长;

      if (digU < 0.22) {
        const a = digU / 0.22;
        const sm = a * a * (3 - 2 * a);
        const 当前头Z = 中转局部Z + (初锚局部Z - 中转局部Z) * sm;
        dz = (-0.06 + 0.22 * sm) * k;
        gz = 当前头Z - dz;
        const 抬高 = (0.34 * (1 - a) + Math.sin(a * Math.PI) * 0.18) * k;
        hy = 锤底贴地高 + 抬高;
        用长 = 有效撑长 - 抬高 * 0.45;
      } else if (digU < 0.68) {
        const a = (digU - 0.22) / 0.46;
        dz = (0.16 + a * 0.72) * k;
        gz = 前锚世界Z - 盆移Z - dz;
        hy = 锤底贴地高 - 窜跃Y;
      } else if (digU < 0.82) {
        dz = 0.88 * k;
        gz = 末锚局部Z - dz;
        hy = 锤底贴地高;
      } else {
        const a = (digU - 0.82) / 0.18;
        const sm = a * a * (3 - 2 * a);
        const 当前头Z = 末锚局部Z + (中转局部Z - 末锚局部Z) * sm;
        dz = (0.88 - 0.94 * sm) * k;
        gz = 当前头Z - dz;
        const 抬高 = sm * 0.34 * k;
        hy = 锤底贴地高 + 抬高;
        用长 = 有效撑长 - 抬高 * 0.45;
      }

      由握算锤_斜撑(gx, Math.max(0.24 * k, gz), dx, dz, hy, 用长);
    } else {
      const 半跨 = 0.5 * 盆跨幅;
      const 再植Z = 初锚Z + 半跨;
      const 末锚Z = 初锚Z - 半跨;
      const gxBase = sideS * 0.46 * 盆宽补 * k;
      let gx = gxBase;
      let gz = 初锚Z + 半跨 - 0.46 * k;
      let dx = sideS * 0.04 * k;
      let dz = 0.46 * k;
      let hy = 锤底贴地高;
      let 用长 = 有效撑长;

      if (digU < 0.42) {
        // 第1拍：铁锹咬死前方路面，从前倾斜角一路猛撑甩到后方，双手死压绷直把花盆向前高高腾起越过铁锹！
        const a = digU / 0.42;
        const 伸臂压 = Math.sin(Math.pow(a, 0.88) * Math.PI);
        const 后摆相 = Math.pow(a, 0.48);
        gx = sideS * (0.46 + 伸臂压 * 0.02) * 盆宽补 * k;
        dx = sideS * 0.04 * k;
        dz = (0.46 - 1.66 * 后摆相) * k;
        const tipZ = 初锚Z - 盆移Z;
        gz = tipZ - dz;
        hy = 锤底贴地高 - 窜跃Y;
      } else if (digU < 0.52) {
        // 第2拍：花盆底稳稳落回路面站实，铁锹尾撑在后方准备抽起
        gx = gxBase;
        dx = sideS * 0.04 * k;
        dz = -1.20 * k;
        gz = 末锚Z - dz;
        hy = 锤底贴地高;
      } else {
        // 第3-4拍：花盆底踏实着地，把铁锹明显高抬离地（+0.56*k）顺体侧大力甩向身前一大截再稳砸入路面！
        const a = (digU - 0.52) / 0.48;
        const swing = Math.sin(Math.min(1, a / 0.84) * Math.PI * 0.5);
        const liftArch = Math.sin(Math.pow(a, 0.80) * Math.PI);
        const 当前头Z = 末锚Z + (再植Z - 末锚Z) * swing;
        gx = sideS * (0.46 + liftArch * 0.14) * 盆宽补 * k;
        dx = sideS * (0.04 + liftArch * 0.14) * k;
        dz = (-1.20 + 1.66 * swing) * k;
        gz = 当前头Z - dz;
        const 抬高 = liftArch * 0.56 * k;
        hy = 锤底贴地高 + 抬高;
        用长 = 有效撑长 - liftArch * 0.25 * k;
      }

      if (换边避障 > 0.01) {
        gx = gx * (1 - 换边避障);
        gz = Math.max(gz, gz + (0.60 * 盆宽补 * k - gz) * 换边避障);
        dx = dx * (1 - 换边避障);
        dz = dz + (0.14 * k - dz) * 换边避障;
        hy = hy + 换边避障 * 0.18 * k;
      }

      // 漂移滑行：大锹斜外撇死死抵住弯心侧地面拖擦起火花，像滑冰刀支点般把花盆稳住横甩过弯
      if (漂移权 > 0.02) {
        const 漂gx = 漂移向 * 0.62 * 盆宽补 * k;
        const 漂gz = 0.34 * k;
        const 漂dx = 漂移向 * 0.42 * k;
        const 漂dz = -0.26 * k;
        const 漂hy = 锤底贴地高;
        const 漂用长 = Math.min(有效撑长, 1.30 * k);
        gx += (漂gx - gx) * 漂移权;
        gz += (漂gz - gz) * 漂移权;
        dx += (漂dx - dx) * 漂移权;
        dz += (漂dz - dz) * 漂移权;
        hy += (漂hy - hy) * 漂移权;
        用长 += (漂用长 - 用长) * 漂移权;
      }

      由握算锤_斜撑(gx, gz, dx, dz, hy, 用长);
    }

    // 经由 花盆摇枢 逆旋与 树干胸枢 逆旋把水平地面空间精准变换到 树干胸枢 本地空间，确保花盆前倾后仰与侧倾时锤头绝对死贴地面！
    _树盆逆四元数.copy(this.花盆摇枢.quaternion).invert();
    _树胸逆四元数.copy(this.树干胸枢.quaternion).invert();
    const 胸原点Y = this.树干腰枢.position.y + this.树干胸枢.position.y;

    _树目标握点_胸.copy(_树目标握点_盆).applyQuaternion(_树盆逆四元数);
    _树目标握点_胸.y -= 胸原点Y;
    _树目标握点_胸.applyQuaternion(_树胸逆四元数);
    if (!是打晕 && !是撞车 && Math.abs(_树目标握点_胸.x) < 0.24 * k && _树目标握点_胸.z < 0.20 * k) {
      _树目标握点_胸.z = 0.20 * k;
    }

    _树目标锤头_胸.copy(_树目标锤头_盆).applyQuaternion(_树盆逆四元数);
    _树目标锤头_胸.y -= 胸原点Y;
    _树目标锤头_胸.applyQuaternion(_树胸逆四元数);

    if (!this.平滑初始化 || (!特写动作中 && !this.上一特写模式 && 正在跑) || (是攻击 && !this.上一特写模式)) {
      // 跑动撑跃或刚起跳回旋挥锤时直接实时同步锤头与握点，绝不产生相位滞后导致的锤头飘浮或砸穿地面！
      this.锤位置平滑.copy(_树目标锤头_胸);
      this.握位置平滑.copy(_树目标握点_胸);
      this.平滑初始化 = true;
    } else {
      const 平滑率 = 1 - Math.exp(-36 * dt);
      this.锤位置平滑.lerp(_树目标锤头_胸, 平滑率);
      this.握位置平滑.lerp(_树目标握点_胸, 平滑率);
      if (是攻击 && this.锤位置平滑.y < this.握位置平滑.y - 0.10 * k) {
        this.锤位置平滑.y = this.握位置平滑.y - 0.10 * k;
      }
    }
    this.上一特写模式 = 特写动作中;

    const 左沿轴 = sideS * 0.155 * 锤倍 * k;
    const 右沿轴 = -sideS * 0.155 * 锤倍 * k;
    if (是冲线) {
      const 冲线安全伸 = 1.148 * k;
      _树向量2.copy(this.握位置平滑).sub(this.右肌臂.肩点);
      const dR = _树向量2.length();
      if (dR > 冲线安全伸) {
        this.握位置平滑.addScaledVector(_树向量2, (冲线安全伸 - dR) / dR);
      }
    } else if ((!特写动作中 || 是攻击 || 是起步) && !是打晕 && !是撞车) {
      const 安全最大伸 = 1.155 * k;
      const 安全最小伸 = 0.22 * k;
      for (let iter = 0; iter < 4; iter++) {
        _树锤方向.subVectors(this.锤位置平滑, this.握位置平滑);
        const len = _树锤方向.length();
        if (len > 1e-4) _树锤方向.multiplyScalar(1 / len);
        else _树锤方向.set(0, -0.99, 0.14);

        _树向量1.copy(this.握位置平滑).addScaledVector(_树锤方向, 左沿轴).sub(this.左肌臂.肩点);
        const dL = _树向量1.length();
        if (dL > 安全最大伸) {
          this.握位置平滑.addScaledVector(_树向量1, (安全最大伸 - dL) / dL);
        } else if (dL < 安全最小伸 && dL > 1e-4) {
          this.握位置平滑.addScaledVector(_树向量1, (安全最小伸 - dL) / dL);
        }

        _树向量2.copy(this.握位置平滑).addScaledVector(_树锤方向, 右沿轴).sub(this.右肌臂.肩点);
        const dR = _树向量2.length();
        if (dR > 安全最大伸) {
          this.握位置平滑.addScaledVector(_树向量2, (安全最大伸 - dR) / dR);
        } else if (dR < 安全最小伸 && dR > 1e-4) {
          this.握位置平滑.addScaledVector(_树向量2, (安全最小伸 - dR) / dR);
        }
      }
    }

    _树锤方向.subVectors(this.锤位置平滑, this.握位置平滑);
    let 握锤实距 = _树锤方向.length();
    if (握锤实距 < 1e-4) {
      _树锤方向.set(0, -0.99, 0.14);
      握锤实距 = 1;
    } else {
      _树锤方向.multiplyScalar(1 / 握锤实距);
    }

    const 锤头轴距 = 1.70 * 锤倍 * k * 锤伸长;
    if (亡态) {
      const 锚退距 = Math.min(锤头轴距 - 0.06 * 锤倍 * k, Math.max(锤头轴距 - 0.56 * 锤倍 * k, 握锤实距));
      const 滑位 = 握锤实距 < 锤头轴距 - 0.56 * 锤倍 * k ? -(锤头轴距 - 锚退距) : 0;
      if (握锤实距 < 锤头轴距 - 0.56 * 锤倍 * k) {
        this.大锤总枢.position.copy(this.握位置平滑).addScaledVector(_树锤方向, 滑位 * (1 - 亡态.终倒));
      } else {
        _树向量1.copy(this.锤位置平滑).addScaledVector(_树锤方向, -锤头轴距);
        this.大锤总枢.position.copy(_树向量1).lerp(this.握位置平滑, 亡态.终倒);
      }
    } else if (!特写动作中 || 是起步) {
      const 锚退距 = Math.min(锤头轴距 - 0.06 * 锤倍 * k, Math.max(锤头轴距 - 0.56 * 锤倍 * k, 握锤实距));
      this.大锤总枢.position.copy(this.锤位置平滑).addScaledVector(_树锤方向, -锤头轴距);
      if (握锤实距 < 锤头轴距 - 0.56 * 锤倍 * k) {
        this.大锤总枢.position.copy(this.握位置平滑).addScaledVector(_树锤方向, -(锤头轴距 - 锚退距));
      }
    } else {
      this.大锤总枢.position.copy(this.握位置平滑);
    }
    if (是冲线) {
      _树X轴.set(Math.cos(t * 6.8) * 0.10, -0.22, 1.0).normalize();
      _树Z轴.set(1, 0, 0);
      _树Y轴.crossVectors(_树Z轴, _树X轴).normalize();
      _树Z轴.crossVectors(_树X轴, _树Y轴).normalize();
      _树矩阵.makeBasis(_树X轴, _树Y轴, _树Z轴);
      this.大锤总枢.quaternion.setFromRotationMatrix(_树矩阵);
      this.大锤偏移枢.position.set(0, 0, -0.68 * 锤倍 * k);
      this.大锤花棍枢.rotation.set(t * 24.0, 0, 0);
    } else {
      this.大锤偏移枢.position.set(0, 0, 0);
      this.大锤花棍枢.rotation.set(0, 0, 0);
      if (是攻击) {
        _树向量3.set(0, 1, 0);
        _树矩阵.lookAt(this.锤位置平滑, this.握位置平滑, _树向量3);
        this.大锤总枢.quaternion.setFromRotationMatrix(_树矩阵);
      } else {
        _树向量3.set(1, 0, 0);
        _树Y轴.crossVectors(_树锤方向, _树向量3);
        if (_树Y轴.lengthSq() < 1e-4) {
          _树向量3.set(0, 1, 0);
          _树矩阵.lookAt(this.锤位置平滑, this.握位置平滑, _树向量3);
        } else {
          _树Y轴.normalize();
          _树X轴.crossVectors(_树Y轴, _树锤方向).normalize();
          _树矩阵.makeBasis(_树X轴, _树Y轴, _树锤方向);
        }
        this.大锤总枢.quaternion.setFromRotationMatrix(_树矩阵);
      }
    }
    this.大锤柄伸缩枢.scale.set(1, 1, 锤伸长);
    this.大锤头枢.position.z = 锤头轴距;
    this.大锤头枢.scale.setScalar(锤头放大);

    if (是冲线) {
      _树右握点.copy(this.握位置平滑);
      _树左握点.set(0.76 * k, (0.78 + Math.sin(t * 11.0) * 0.14) * k, 0.58 * k);
      _树四元数3.setFromEuler(_树欧拉.set(-0.32, 0.20, -0.35 + Math.sin(t * 11.0) * 0.24));
      this.求解树臂双骨IK(this.右肌臂, _树右握点, -1, 0.60 * k, 0.56 * k, this.大锤总枢.quaternion);
      this.求解树臂双骨IK(this.左肌臂, _树左握点, 1, 0.60 * k, 0.56 * k, _树四元数3);
    } else {
      // 双手错开紧贴黑缠带木柄（近侧手往下多伸出半掌），彻底贴合木柄不脱离！
      const 近握距 = 0.31 * 锤倍 * k;
      _树左握点.copy(this.握位置平滑).addScaledVector(_树锤方向, Math.max(-近握距 * 0.5, Math.min(近握距 * 0.5, 左沿轴)));
      _树右握点.copy(this.握位置平滑).addScaledVector(_树锤方向, Math.max(-近握距 * 0.5, Math.min(近握距 * 0.5, 右沿轴)));
      this.求解树臂双骨IK(this.右肌臂, _树右握点, -1, 0.60 * k, 0.56 * k, this.大锤总枢.quaternion);
      this.求解树臂双骨IK(this.左肌臂, _树左握点, 1, 0.60 * k, 0.56 * k, this.大锤总枢.quaternion);
    }

    // 3. 雪松塔状三层树冠随风摆动（冲线时跟着欢跳上下弹挤+轻摇，绝不原地旋转瞎转圈！）
    const 风压 = 是死亡 ? 0 : (是空中滞空 ? 0.62 : Math.min(0.56, 跑动速度 / 55)) + (加速中 || 有氨气加速 || 是飞天 ? 0.34 : 0);
    const 冠动权 = 亡态 ? 1 - 亡态.倒 : 1;
    const 冠呼吸 = Math.sin(t * 2.8) * 0.028 * 冠动权;
    if (是冲线) {
      const 弹波 = Math.abs(Math.sin(t * 9.5));
      this.雪松冠总枢.rotation.set(0.06 - 弹波 * 0.14, Math.sin(t * 4.2) * 0.14, Math.sin(t * 9.5) * 0.12);
      this.雪松冠总枢.scale.set(1 + 弹波 * 0.06, 1 - 弹波 * 0.05, 1 + 弹波 * 0.06);
      this.冠下层枢.rotation.set(0, 0, Math.sin(t * 9.5 + 0.4) * 0.06);
      this.冠中层枢.rotation.set(0, 0, Math.sin(t * 9.5 + 0.8) * 0.09);
      this.冠顶层枢.rotation.set(-弹波 * 0.10, 0, Math.sin(t * 9.5 + 1.2) * 0.13);
    } else {
      const 冠后倾 = -风压 * 0.28 - 冲刺前倾 * 0.20 + (是急刹 ? 0.20 : 0) + (是打晕 ? Math.sin(t * 14) * 0.22 : 冠呼吸);
      const 冠侧甩 = -侧偏 * 0.24 + (是打晕 ? Math.cos(t * 12) * 0.22 : 0);
      this.雪松冠总枢.rotation.set(冠后倾, 0, 冠侧甩);
      this.雪松冠总枢.scale.set(1, 1, 1);
      this.冠下层枢.rotation.set(Math.sin(t * 5.2) * (0.02 + 风压 * 0.04) * 冠动权, 0, -侧偏 * 0.06);
      this.冠中层枢.rotation.set(-风压 * 0.10 + Math.sin(t * 6.0 + 0.7) * (0.03 + 风压 * 0.05) * 冠动权, 0, -侧偏 * 0.09);
      this.冠顶层枢.rotation.set(-风压 * 0.15 + Math.cos(t * 6.8) * (0.04 + 风压 * 0.07) * 冠动权, 0, -侧偏 * 0.13);
    }

    const 眨期 = t % 3.4;
    const 眨眼缩 = 是死亡 ? 0.14 : 眨期 > 3.22 && !是打晕 && !是冲线 ? Math.max(0.12, 1 - Math.sin(((眨期 - 3.22) / 0.18) * Math.PI) * 0.88) : 1.0;
    if (this.左眼 && this.右眼) {
      const 眼宽 = 是打晕 || 是空中滞空 ? 1.18 : 1.0;
      const 眼高 = 1.12 * 眨眼缩 * (是冲线 ? 0.62 : (digU < 0.42 && 正在跑 && !是空中滞空) ? 0.78 : 1.0);
      this.左眼.scale.set(眼宽, 眼高, 0.58);
      this.右眼.scale.set(眼宽, 眼高, 0.58);
    }
    if (this.左眉 && this.右眉) {
      const 怒角 = (加速中 || 有氨气加速 || 是攻击 || 正在跑 || 是起步) ? 0.40 : 是打晕 || 是空中滞空 ? -0.30 : 是冲线 ? -0.22 : 0.18;
      this.左眉.rotation.z = 怒角;
      this.右眉.rotation.z = -怒角;
    }

    // 4. 盆底世界高度、跳跃/撞车/复位落地动作
    const 盆底地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 0, 环境);
    let 总高Y = 盆底地高 + 窜跃Y;
    let 复横X = 0;
    let 复转Y = 0;

    if (亡态) {
      总高Y = 盆底地高 + Math.sin(Math.min(Math.PI * 0.5, Math.abs(盆倾X))) * 0.46 * k + 0.05 * 亡态.弹 * k;
    } else if (是吟唱) {
      总高Y += (0.28 + Math.sin(t * 3.0) * 0.06) * k;
    } else if (是飞天) {
      总高Y += (Math.max(0.62, 环境?.飞行高度 ?? 0.85) + Math.sin(t * 5.2) * 0.12) * k;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          总高Y += Math.sin(p * Math.PI) * 1.68 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        总高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.34 * k;
      }
    } else if (是撞车) {
      总高Y += Math.abs(Math.sin(t * 17)) * 0.36 * k;
    } else if (是冲线) {
      总高Y += Math.abs(Math.sin(t * 9.5)) * 0.26 * k;
    } else if (是嘲讽) {
      总高Y += Math.abs(Math.sin(t * 14)) * 0.08 * k * 起步抬锤权 + Math.abs(Math.sin(t * 34)) * 0.03 * k * (1 - 起步抬锤权);
    } else if (是笑话) {
      总高Y += Math.abs(Math.sin(t * 14)) * 0.09 * k;
    } else if (是跳舞) {
      总高Y += Math.abs(Math.sin(t * 8.4)) * 0.11 * k;
    } else if (是侧攻) {
      总高Y += 攻跃高 * 0.78 * k;
    } else if (是普攻) {
      总高Y += 攻跃高 * 0.14 * k;
    }
    if (重创.激活) 总高Y += 重创.扁压 * 0.20 * k;

    const 攻横X = 是侧攻 ? 攻向 * 0.22 * 攻出击 * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.24 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.38 * 重创.包络 : 0;
    const 冲Z = (是大喷 || 有氨气加速) ? 0.24 * k : 是双喷 ? 0.14 * k : 是小喷 ? 0.08 * k : 0;

    this.花盆总枢.position.set(复横X + 攻横X + 创横X, 总高Y, 冲Z + 盆移Z);
    this.花盆总枢.rotation.set(0, 复转Y + 创转Y + 攻回旋Y, 0);
    if (重创.激活) {
      this.花盆总枢.scale.set(1 + 重创.扁压 * 0.24, 1 - 重创.扁压 * 0.24, 1 + 重创.扁压 * 0.14);
    } else if (是侧攻) {
      const 蹲压 = 攻蓄力 * 0.14 + 攻落地压 * 0.14;
      const 跃拉 = 攻跃高 * 0.09;
      this.花盆总枢.scale.set(1 + 蹲压 - 跃拉 * 0.45, 1 - 蹲压 + 跃拉, 1 + 蹲压 - 跃拉 * 0.45);
    } else if (落地压 > 0.01) {
      this.花盆总枢.scale.set(1 + 落地压 * 0.06, 1 - 落地压 * 0.09, 1 + 落地压 * 0.06);
    } else if (加速中 || 有氨气加速) {
      const 拉Z = 是大喷 || 有氨气加速 ? 1.07 : 1.03;
      this.花盆总枢.scale.set(0.98, 1.0, 拉Z);
    } else {
      this.花盆总枢.scale.set(1, 1, 1);
    }

    // 5. 盆底与铁锹刃尖双触地擦火花控制
    if (this.漂移触点组.length >= 2) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是复位 && !是攻击 && !是死亡 && !是吟唱 && 窜跃Y < 0.08 * k;
      this.漂移触点组[1].贴地 =
        !是否腾空 && !是复位 && !是攻击 && !是死亡 && !是吟唱 && (锤撑着地 || 是急刹 || 是漂移态);
    }

    // 6. 世界空间加速渐隐残影队列更新
    this.模型组.updateWorldMatrix(true, false);
    this.花盆总枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_树模型四元数);
    _树逆四元数.copy(_树模型四元数).invert();
    _树向量2.set(0, 0, -1).applyQuaternion(_树模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速 = !环境 || 有效速度 < 8 ? 10.5 : 3.6;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速 * dt);

        _树向量1.copy(g.世界坐标);
        this.模型组.worldToLocal(_树向量1);
        g.mesh.position.copy(_树向量1);
        g.mesh.quaternion.copy(_树逆四元数).multiply(g.世界四元数);
        g.mesh.scale.copy(g.总缩放);
        g.影盆枢.rotation.set(g.盆倾X, 0, g.盆歪Z);
        g.影躯干枢.rotation.set(g.腰倾X, g.腰转Y, 0);
        g.影锤枢.position.copy(g.锤位置);
        g.影锤枢.quaternion.copy(g.锤四元数);
        g.mesh.visible = true;
        const 显透 = 渐隐 * g.初始透明度;
        g.盆材.opacity = 显透;
        g.干材.opacity = 显透 * 0.90;
        g.冠材.opacity = 显透 * 1.08;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (有氨气加速 || 加速中 || 是飞天) && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;
    const 采样间隔 = (是大喷 || 是双喷) ? 0.026 : 0.038;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.花盆总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_树向量2, 0.18);
        this.花盆总枢.getWorldQuaternion(可用.世界四元数);
        可用.总缩放.copy(this.花盆总枢.scale);
        可用.后移方向.copy(_树向量2);
        可用.盆倾X = 盆倾X;
        可用.盆歪Z = 盆歪Z;
        可用.腰倾X = 腰倾X;
        可用.腰转Y = 腰转Y;
        可用.锤位置.copy(this.大锤总枢.position);
        可用.锤四元数.copy(this.大锤总枢.quaternion);
        可用.盆材.color.setHex(是大喷 ? 0xf97316 : 0xc25937);
        可用.干材.color.setHex(0x8b5a2b);
        可用.冠材.color.setHex(是大喷 ? 0x4ade80 : 0x16a34a);
        可用.初始透明度 = 是大喷 ? 0.44 : 0.34;
        可用.存活时间 = 0;
        可用.寿命 = 0.24;
      }
    }
  }
}
