import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  _临时四元数,
  _临时矩阵A,
  _临时向量,
  _临时向量2,
  _临时向量3,
  _临时模型四元数,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  计算倒地曲线,
  合并静态几何组,
} from '../entityShared.ts';
import {
  居中挤出,
  创建圆角方体几何,
  创建放样截面几何,
  创建弯管几何,
  创建波浪扇贝半壳,
  创建弧面蝇翅几何,
  创建六角冰晶几何,
  创建方孔古钱几何,
  平滑阻尼,
  归一化角,
  平滑相位积分器,
  平滑体积缩放,
} from './jungleSculptHelpers.ts';

function 建双目组(
  x间距: number,
  y: number,
  z: number,
  半径: number,
  瞳色: number,
  自发光?: number
): THREE.Group {
  const 眼组 = new THREE.Group();
  眼组.position.set(0, y, z);
  const 白材 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const 黑材 = 自发光
    ? new THREE.MeshStandardMaterial({
        color: 瞳色,
        emissive: 自发光,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    : 光滑着色(瞳色);

  for (const sx of [-1, 1]) {
    const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(半径, 12, 10), 白材);
    眼白.position.x = sx * x间距;
    眼白.scale.set(1, 1.08, 0.72);
    眼组.add(眼白);

    const 瞳孔 = new THREE.Mesh(new THREE.SphereGeometry(半径 * 0.56, 10, 8), 黑材);
    瞳孔.position.set(sx * x间距, 0, 半径 * 0.42);
    眼组.add(瞳孔);
  }
  return 眼组;
}

abstract class 野怪占位基类模型 extends 基类模型 {
  protected 躯干 = new THREE.Group();
  protected 主体枢 = new THREE.Group();
  protected 头枢 = new THREE.Group();
  protected 臂左 = new THREE.Group();
  protected 臂右 = new THREE.Group();
  protected 腿左 = new THREE.Group();
  protected 腿右 = new THREE.Group();
  protected 附摆件A: THREE.Object3D | null = null;
  protected 附摆件B: THREE.Object3D | null = null;
  protected 尾气挂点 = new THREE.Object3D();

  protected 步态相 = 0;
  protected 基准高 = 1.6;
  protected 复活总长 = 1.2;
  protected 攻击周期 = 0.72;
  protected 惯性 = new 角色惯性器();

  constructor(id: string, 名称: string, 基准高: number) {
    super(id, 名称, '');
    this.基准高 = 基准高;
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return this.基准高 * k;
  }

  构建() {
    this.模型组.clear();
    this.躯干 = new THREE.Group();
    this.躯干.name = `${this.名称}躯干`;
    this.主体枢 = new THREE.Group();
    this.头枢 = new THREE.Group();
    this.臂左 = new THREE.Group();
    this.臂右 = new THREE.Group();
    this.腿左 = new THREE.Group();
    this.腿右 = new THREE.Group();
    this.附摆件A = null;
    this.附摆件B = null;

    this.躯干.add(this.主体枢);
    this.主体枢.add(this.头枢, this.臂左, this.臂右);
    this.躯干.add(this.腿左, this.腿右);
    this.模型组.add(this.躯干);

    const k = Number(this.参数.体格大小) || 1.0;
    this.搭建外形(k);

    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, this.基准高 * 0.4 * k, -0.5 * k);
    this.躯干.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];
  }

  protected abstract 搭建外形(k: number): void;

  protected 更新入场动画(
    复相: number,
    k: number,
    _t: number,
    姿态: { 身Y: number; 身Z: number; 身旋X: number; 身旋Z: number; 缩X: number; 缩Y: number; 缩Z: number }
  ) {
    // 默认野怪入场：从天砸落 -> 蓄压弹起 -> 振臂立定
    if (复相 < 0.42) {
      const 落 = Math.pow(1 - 复相 / 0.42, 2);
      姿态.身Y = 1.65 * 落 * k;
      this.臂左.rotation.set(-0.85 * 落, 0, -0.55 * 落);
      this.臂右.rotation.set(-0.85 * 落, 0, 0.55 * 落);
      this.腿左.rotation.x = 0.35 * 落;
      this.腿右.rotation.x = -0.25 * 落;
    } else if (复相 < 0.64) {
      const 压 = Math.sin(((复相 - 0.42) / 0.22) * Math.PI);
      姿态.身Y = -0.10 * 压 * k;
      姿态.身旋X = 0.16 * 压;
      姿态.缩X = 1 + 0.18 * 压;
      姿态.缩Y = 1 - 0.22 * 压;
      姿态.缩Z = 1 + 0.18 * 压;
      this.臂左.rotation.set(-0.35 * 压, 0, -0.45 * 压);
      this.臂右.rotation.set(-0.35 * 压, 0, 0.45 * 压);
    } else {
      const q = (复相 - 0.64) / 0.36;
      const 跃 = Math.sin(q * Math.PI);
      姿态.身Y = 0.22 * 跃 * k;
      姿态.身旋X = -0.14 * 跃;
      this.臂左.rotation.set(-1.15 * 跃, 0, -0.35 * 跃);
      this.臂右.rotation.set(-1.15 * 跃, 0, 0.35 * 跃);
    }
  }

  protected 更新普攻动画(
    攻相: number,
    侧向: number,
    k: number,
    _t: number,
    姿态: { 身Y: number; 身Z: number; 身旋X: number; 身旋Z: number; 缩X: number; 缩Y: number; 缩Z: number }
  ) {
    const 蓄 = 攻相 < 0.30 ? Math.sin((攻相 / 0.30) * Math.PI * 0.5) : 0;
    const 击 = 攻相 >= 0.30 && 攻相 < 0.72 ? Math.sin(((攻相 - 0.30) / 0.42) * Math.PI) : 0;
    姿态.身Y += (-0.06 * 蓄 + 0.10 * 击) * k;
    姿态.身Z += (-0.10 * 蓄 + 0.26 * 击) * k;
    姿态.身旋X += -0.18 * 蓄 + 0.28 * 击;
    this.主体枢.rotation.y = 侧向 * 0.45 * 击;
    this.臂左.rotation.x = 0.45 * 蓄 - 1.75 * 击;
    this.臂右.rotation.x = 0.45 * 蓄 - 1.75 * 击;
  }

  protected 更新特攻动画(
    特相: number,
    k: number,
    t: number,
    姿态: { 身Y: number; 身Z: number; 身旋X: number; 身旋Z: number; 缩X: number; 缩Y: number; 缩Z: number }
  ) {
    // 默认野怪特攻：深蹲狂抖蓄能 -> 高跃冲砸爆发
    const 蓄 = 特相 < 0.34 ? Math.sin((特相 / 0.34) * Math.PI * 0.5) : 0;
    const 爆 = 特相 >= 0.34 && 特相 < 0.74 ? Math.sin(((特相 - 0.34) / 0.40) * Math.PI) : 0;
    姿态.身Y += (-0.12 * 蓄 + 0.34 * 爆) * k;
    姿态.身Z += (-0.10 * 蓄 + 0.32 * 爆) * k;
    姿态.身旋X += -0.24 * 蓄 + 0.42 * 爆;
    姿态.身旋Z += Math.sin(t * 42) * 0.12 * 蓄;
    姿态.缩X = 1 + 0.16 * 蓄 - 0.08 * 爆;
    姿态.缩Y = 1 - 0.20 * 蓄 + 0.14 * 爆;
    姿态.缩Z = 1 + 0.16 * 蓄 - 0.08 * 爆;
    this.臂左.rotation.set(-1.95 * 蓄 + 0.65 * 爆, 0, -0.45 * 爆);
    this.臂右.rotation.set(-1.95 * 蓄 + 0.65 * 爆, 0, 0.45 * 爆);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 =
      this.当前动作 === '普通攻击' ||
      this.当前动作 === '左攻击' ||
      this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽';
    const 是走跑 =
      !是亡 &&
      !是复活 &&
      !是攻 &&
      !是特攻 &&
      (this.当前动作 === '行走' ||
        this.当前动作 === '左拐' ||
        this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' ||
        this.当前动作 === '中加速' ||
        this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' ||
        Math.abs(惯.有效速度) > 1.0);

    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? 环境?.复位进度 !== undefined
        ? Math.max(0, Math.min(1, 环境.复位进度))
        : Math.min(1, t / this.复活总长)
      : 0;
    const 攻周期 = Math.max(0.25, this.攻击周期);
    const 攻相 = 是攻 ? (t % 攻周期) / 攻周期 : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    if (是走跑) {
      this.步态相 += dt * (this.当前动作 === '倒车' ? -7.5 : 8.5) * 活;
    }

    const 步 = Math.sin(this.步态相);
    const 步跃 = Math.abs(Math.sin(this.步态相)) * (是走跑 ? 0.09 : 0);
    const 待息 = 是复活 ? Math.sin(t * 2.6) * 0.025 * Math.max(0, (复相 - 0.85) / 0.15) : Math.sin(t * 2.6) * 0.025;

    const 姿态 = {
      身Y: (是走跑 ? 步跃 : 是攻 || 是特攻 ? 0 : 待息) * k,
      身Z: 0,
      身旋X: 是走跑 ? 0.08 : 0,
      身旋Z: -惯.有效侧偏 * 0.22 + (是舞 ? Math.sin(t * 6.5) * 0.14 : 0),
      缩X: 1,
      缩Y: 1,
      缩Z: 1,
    };

    // 每帧清零局部枢，防止跨动作残留姿态
    this.主体枢.position.set(0, 0, 0);
    this.主体枢.rotation.set(0, 0, 0);
    this.主体枢.scale.set(1, 1, 1);
    this.头枢.rotation.set(Math.sin(t * 2.4) * 0.05, Math.sin(t * 1.4) * 0.08, 0);
    this.臂左.rotation.set(是舞 ? -1.4 + Math.sin(t * 7) * 0.45 : 是走跑 ? 步 * 0.65 : 0, 0, 0);
    this.臂右.rotation.set(是舞 ? -1.4 - Math.sin(t * 7) * 0.45 : 是走跑 ? -步 * 0.65 : 0, 0, 0);
    this.腿左.rotation.set(是走跑 ? -步 * 0.62 : 0, 0, 0);
    this.腿右.rotation.set(是走跑 ? 步 * 0.62 : 0, 0, 0);

    let 攻抬 = 0;
    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      姿态.身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (this.当前动作 === '庆祝') {
      姿态.身Y += Math.max(0, Math.sin(t * 7.0)) * 0.32 * k;
    } else if (是亡) {
      姿态.身旋X = 0.14 * 亡态.蓄 - 1.45 * 亡态.终倒;
      姿态.身旋Z = 0.16 * 亡态.终倒;
      姿态.身Y = (-0.04 * 亡态.蓄 + 0.25 * 亡态.终倒 + 0.05 * 亡态.弹) * k;
      姿态.身Z = -0.08 * 亡态.蓄 * k;
      this.头枢.rotation.set(0.24 * 亡态.蓄 + 0.20 * 亡态.终倒, 0.18 * 亡态.终倒, 0.12 * 亡态.终倒);
      this.臂左.rotation.set(-0.62 * 亡态.蓄 + 0.20 * 亡态.终倒, 0, -0.78 * 亡态.终倒);
      this.臂右.rotation.set(-0.62 * 亡态.蓄 + 0.20 * 亡态.终倒, 0, 0.78 * 亡态.终倒);
      this.腿左.rotation.x = -0.35 * 亡态.蓄 * (1 - 亡态.倒) + 0.18 * 亡态.终倒;
      this.腿右.rotation.x = -0.25 * 亡态.蓄 * (1 - 亡态.倒) - 0.14 * 亡态.终倒;
    } else if (是复活) {
      this.更新入场动画(复相, k, t, 姿态);
    } else if (是特攻) {
      攻抬 = Math.sin(特相 * Math.PI);
      this.更新特攻动画(特相, k, t, 姿态);
    } else if (是攻) {
      攻抬 = Math.sin(攻相 * Math.PI);
      const 侧 = this.当前动作 === '左攻击' ? 1 : this.当前动作 === '右攻击' ? -1 : 0;
      this.更新普攻动画(攻相, 侧, k, t, 姿态);
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      姿态.身旋Z = Math.sin(t * 8.0) * 0.26;
      姿态.身Y += Math.abs(Math.sin(t * 6.0)) * 0.08 * k;
    }

    if (重创.激活) {
      姿态.身旋Z += -重创.推向 * 0.34 * 重创.包络;
      this.躯干.scale.set(
        姿态.缩X * (1 + 0.16 * 重创.扁压),
        姿态.缩Y * (1 - 0.22 * 重创.扁压),
        姿态.缩Z * (1 + 0.16 * 重创.扁压)
      );
    } else if (!是亡 && !是复活 && !是攻 && !是特攻) {
      const 弹 = 是走跑 ? (Math.abs(步) - 0.5) * 0.07 : Math.sin(t * 2.6) * 0.025;
      this.躯干.scale.set(1 - 弹 * 0.5, 1 + 弹, 1 - 弹 * 0.5);
    } else {
      this.躯干.scale.set(姿态.缩X, 姿态.缩Y, 姿态.缩Z);
    }

    this.躯干.position.set(0, 姿态.身Y, 姿态.身Z);
    this.躯干.rotation.set(姿态.身旋X, 0, 姿态.身旋Z);

    this.更新特色挂件(t, dt, k, 是走跑, 攻抬, 复相, 攻相, 特相);
  }

  protected 更新特色挂件(
    _t: number,
    _dt: number,
    _k: number,
    _走: boolean,
    _攻: number,
    _复相: number,
    _攻相: number,
    _特相?: number
  ) {}
}

interface 狂蛆纹理套装 {
  皮色图: THREE.CanvasTexture;
  皮凹凸图: THREE.CanvasTexture;
  泥坑图: THREE.CanvasTexture;
}

let 缓存狂蛆纹理: 狂蛆纹理套装 | null = null;

function 狂蛆伪随机(种子: number) {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function 获取狂蛆纹理套装(): 狂蛆纹理套装 {
  if (缓存狂蛆纹理) return 缓存狂蛆纹理;
  const rand = 狂蛆伪随机(54321);

  // 1. 粪海狂蛆表皮颜色图 + 凹凸图（油腻黄褐背配暗黄乳肚皮与二十道深泥褶沟）
  const 皮画 = document.createElement('canvas');
  皮画.width = 512;
  皮画.height = 512;
  const pCtx = 皮画.getContext('2d')!;

  const 凹画 = document.createElement('canvas');
  凹画.width = 512;
  凹画.height = 512;
  const bCtx = 凹画.getContext('2d')!;

  // 环向渐变：两侧与零点为背脊暗褐黄，中间为粘腻浅黄软肚皮
  const 横渐 = pCtx.createLinearGradient(0, 0, 512, 0);
  横渐.addColorStop(0.0, '#726528');
  横渐.addColorStop(0.12, '#9a8639');
  横渐.addColorStop(0.30, '#cbb55e');
  横渐.addColorStop(0.50, '#e8da88');
  横渐.addColorStop(0.70, '#cbb55e');
  横渐.addColorStop(0.88, '#9a8639');
  横渐.addColorStop(1.0, '#726528');
  pCtx.fillStyle = 横渐;
  pCtx.fillRect(0, 0, 512, 512);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, 512, 512);

  // 二十道肉环深褶沟
  const 环高 = 512 / 20;
  for (let s = 0; s < 20; s++) {
    const gy = s * 环高;
    const 沟色 = pCtx.createLinearGradient(0, gy, 0, gy + 环高);
    沟色.addColorStop(0.0, 'rgba(66, 44, 18, 0.56)');
    沟色.addColorStop(0.16, 'rgba(92, 66, 26, 0.20)');
    沟色.addColorStop(0.50, 'rgba(246, 232, 148, 0.22)');
    沟色.addColorStop(0.84, 'rgba(92, 66, 26, 0.20)');
    沟色.addColorStop(1.0, 'rgba(66, 44, 18, 0.56)');
    pCtx.fillStyle = 沟色;
    pCtx.fillRect(0, gy, 512, 环高);

    const 沟凹 = bCtx.createLinearGradient(0, gy, 0, gy + 环高);
    沟凹.addColorStop(0.0, '#2e2e2e');
    沟凹.addColorStop(0.18, '#787878');
    沟凹.addColorStop(0.50, '#dcdcdc');
    沟凹.addColorStop(0.82, '#787878');
    沟凹.addColorStop(1.0, '#2e2e2e');
    bCtx.fillStyle = 沟凹;
    bCtx.fillRect(0, gy, 512, 环高);
  }

  // 背上隐约可见的发绿毒肠线与屎斑
  for (const bx of [0, 512]) {
    const 肠渐 = pCtx.createLinearGradient(bx - 52, 0, bx + 52, 0);
    肠渐.addColorStop(0.0, 'rgba(54, 72, 16, 0)');
    肠渐.addColorStop(0.5, 'rgba(54, 72, 16, 0.45)');
    肠渐.addColorStop(1.0, 'rgba(54, 72, 16, 0)');
    pCtx.fillStyle = 肠渐;
    pCtx.fillRect(Math.max(0, bx - 52), 0, 104, 512);
  }

  // 粘液油斑与烂肉疙瘩印
  for (let i = 0; i < 190; i++) {
    const rx = rand() * 512;
    const ry = rand() * 512;
    const rw = 3 + rand() * 11;
    const rh = 2 + rand() * 5;
    const 斑类 = rand();
    if (斑类 < 0.45) {
      pCtx.fillStyle = 'rgba(78, 52, 22, 0.28)';
      bCtx.fillStyle = 'rgba(195, 195, 195, 0.35)';
    } else if (斑类 < 0.72) {
      pCtx.fillStyle = 'rgba(132, 178, 32, 0.24)';
      bCtx.fillStyle = 'rgba(220, 220, 220, 0.42)';
    } else {
      pCtx.fillStyle = 'rgba(255, 248, 196, 0.34)';
      bCtx.fillStyle = 'rgba(155, 155, 155, 0.20)';
    }
    pCtx.beginPath();
    pCtx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
    pCtx.fill();
    bCtx.beginPath();
    bCtx.ellipse(rx, ry, rw * 0.85, rh * 0.85, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 2. 冒泡臭泥坑漩涡贴图（带边缘半透明泥边）
  const 泥画 = document.createElement('canvas');
  泥画.width = 512;
  泥画.height = 512;
  const nCtx = 泥画.getContext('2d')!;
  nCtx.clearRect(0, 0, 512, 512);

  const 坑底 = nCtx.createRadialGradient(256, 256, 24, 256, 256, 250);
  坑底.addColorStop(0.0, 'rgba(54, 38, 14, 0.98)');
  坑底.addColorStop(0.45, 'rgba(78, 56, 20, 0.96)');
  坑底.addColorStop(0.74, 'rgba(98, 86, 26, 0.92)');
  坑底.addColorStop(0.90, 'rgba(68, 52, 22, 0.74)');
  坑底.addColorStop(1.0, 'rgba(68, 52, 22, 0)');
  nCtx.fillStyle = 坑底;
  nCtx.beginPath();
  nCtx.arc(256, 256, 250, 0, Math.PI * 2);
  nCtx.fill();

  // 一圈圈发绿冒泡浊泥波纹
  for (let r = 48; r <= 216; r += 26) {
    nCtx.strokeStyle = r % 52 === 0 ? 'rgba(148, 196, 36, 0.32)' : 'rgba(44, 28, 10, 0.42)';
    nCtx.lineWidth = 4 + (r % 3) * 2;
    nCtx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.16) {
      const rr = r + Math.sin(a * 5 + r * 0.1) * 7;
      const x = 256 + Math.cos(a) * rr;
      const y = 256 + Math.sin(a) * rr;
      if (a === 0) nCtx.moveTo(x, y);
      else nCtx.lineTo(x, y);
    }
    nCtx.stroke();
  }
  for (let i = 0; i < 95; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * 212;
    const rad = 3 + rand() * 11;
    nCtx.fillStyle = i % 3 === 0 ? 'rgba(163, 230, 53, 0.28)' : 'rgba(52, 34, 12, 0.44)';
    nCtx.beginPath();
    nCtx.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rad, 0, Math.PI * 2);
    nCtx.fill();
  }

  const 设纹 = (c: HTMLCanvasElement, srgb: boolean, 重复: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    t.wrapS = 重复 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  缓存狂蛆纹理 = {
    皮色图: 设纹(皮画, true, true),
    皮凹凸图: 设纹(凹画, false, true),
    泥坑图: 设纹(泥画, true, false),
  };
  return 缓存狂蛆纹理;
}

// 统一高张力“蓄势-暴发-震定-回防”节拍曲线：0..0.30蓄力，0.30..0.43急刺，0.43..0.56震定，0.56..1.0回防
function 计算蓄刺节拍(t: number, 周期 = 0.68): { 相: number; 蓄: number; 刺: number; 震: number } {
  const 相 = (((t % 周期) + 周期) % 周期) / 周期;
  let 蓄 = 0;
  let 刺 = 0;
  if (相 < 0.30) {
    蓄 = Math.pow(Math.sin((相 / 0.30) * Math.PI * 0.5), 1.32);
  } else if (相 < 0.43) {
    const p = (相 - 0.30) / 0.13;
    刺 = 1 - Math.pow(1 - p, 3);
    蓄 = Math.max(0, 1 - p * 3.2);
  } else if (相 < 0.56) {
    刺 = 1 - ((相 - 0.43) / 0.13) * 0.12;
  } else {
    const r = (相 - 0.56) / 0.44;
    刺 = 0.88 * Math.pow(1 - r, 2.2);
  }
  const 震 = 相 >= 0.40 && 相 < 0.56 ? Math.sin(t * 80) : 0;
  return { 相, 蓄, 刺, 震 };
}

// 2. 粪海狂蛆（二阶大野怪）
export class 粪海狂蛆模型 extends 基类模型 {
  private 蛆体组 = new THREE.Group();
  private 骨架根骨 = new THREE.Bone();
  private 蛆体网格: THREE.SkinnedMesh | null = null;
  private 骨架: THREE.Skeleton | null = null;
  private 基准总长 = 3.55;
  private 脊柱骨数 = 24;

  private 脊柱节点: {
    脊柱骨: THREE.Bone;
    肉肌骨: THREE.Bone;
    u: number;
    基准半径: number;
    计算X: number;
    计算Y: number;
    计算Z: number;
    缩放X: number;
    缩放Y: number;
    骨桥高: number;
  }[] = [];

  private 大嘴圈: THREE.Group | null = null;
  private 左黑钳: THREE.Group | null = null;
  private 右黑钳: THREE.Group | null = null;
  private 左大眼: THREE.Group | null = null;
  private 右歪眼: THREE.Group | null = null;
  private 眼睑组: THREE.Mesh[] = [];
  private 眨眼计时 = 1.8;
  private 眼珠材: THREE.MeshStandardMaterial | null = null;
  private 口水串: THREE.Mesh[] = [];
  private 背毒包列表: { 球: THREE.Mesh; 材: THREE.MeshStandardMaterial; 基尺: number; 相位: number }[] = [];

  private 泥坑组: THREE.Group | null = null;
  private 泥波环: THREE.Mesh | null = null;
  private 毒气泡列表: { 球: THREE.Mesh; 基X: number; 基Z: number; 基尺: number; 速: number; 相位: number }[] = [];
  private 苍蝇列表: { 组: THREE.Group; 翅组: THREE.Group; 偏角: number; 高基: number; 半径: number; 速: number }[] = [];
  private 蝇翅相 = new 平滑相位积分器(38);
  private 蝇角相 = new 平滑相位积分器(1.0);

  private 立身度 = 1.0;
  private 泥坑显 = 1.0;
  private 波相 = 0;
  private 转向历史 = new Float32Array(64);
  private 转向时间历史 = new Float32Array(64);
  private 历史头指针 = 0;
  private 累时 = 0;
  private 历史已初始化 = false;

  private readonly _节距Z数组 = new Float32Array(24);
  private readonly _原始X = new Float32Array(24);
  private readonly _原始Z = new Float32Array(24);
  private readonly _盘踞X = new Float32Array(24);
  private readonly _盘踞Y = new Float32Array(24);
  private readonly _盘踞Z = new Float32Array(24);
  private readonly _节点离心倾角 = new Float32Array(24);
  private readonly _节点甩肉偏 = new Float32Array(24);
  private 惯性 = new 角色惯性器();
  private 甩尾弹簧 = new 二阶惯性弹簧();

  private readonly _切线 = new THREE.Vector3();
  private readonly _希望上 = new THREE.Vector3();
  private readonly _右轴 = new THREE.Vector3();
  private readonly _真上 = new THREE.Vector3();

  private 预览屎块池: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    life: number;
    maxLife: number;
  }[] = [];
  private 预览毒液池: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }[] = [];
  private 预览屎发射计时 = 0;
  private 预览喷吐计时 = 0;

  private 残影队列: {
    mesh: THREE.Group;
    节列表: THREE.Mesh[];
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('npc_dung_wyrm', '粪海狂蛆', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0, 肥硕度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '扭动劲头', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
      { 键: '肥硕度', 名称: '肚子肥度', 类型: '数字', 最小值: 0.8, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 2.45 * k;
  }

  private 计算轮廓半径(u: number, 胖: number, k: number): number {
    let r = 0;
    if (u < 0.035) {
      const t = u / 0.035;
      r = 0.23 + Math.sin(t * Math.PI * 0.5) * 0.13;
    } else if (u < 0.22) {
      const t = (u - 0.035) / 0.185;
      r = 0.36 + Math.pow(Math.sin(t * Math.PI * 0.5), 0.85) * 0.14;
    } else if (u < 0.76) {
      const t = (u - 0.22) / 0.54;
      r = 0.50 + Math.sin(t * Math.PI) * 0.16;
    } else if (u < 0.96) {
      const t = (u - 0.76) / 0.20;
      r = 0.50 - Math.pow(t, 1.35) * 0.24;
    } else {
      const t = (u - 0.96) / 0.04;
      r = 0.26 * Math.sqrt(Math.max(0.18, 1.0 - t * t * 0.82));
    }
    return Math.max(0.08 * k, r * 胖 * k);
  }

  构建() {
    this.模型组.clear();
    this.蛆体组 = new THREE.Group();
    this.模型组.add(this.蛆体组);
    this.背毒包列表 = [];
    this.口水串 = [];
    this.眼睑组 = [];
    this.毒气泡列表 = [];
    this.苍蝇列表 = [];
    this.历史已初始化 = false;
    this.累时 = 0;
    this.甩尾弹簧.重置(0);
    this.蝇翅相.重置(38);
    this.蝇角相.重置(1.0);
    this.眨眼计时 = 1.8;

    const k = Number(this.参数.体格大小) || 1.0;
    const 胖 = Number(this.参数.肥硕度) || 1.0;
    const 骨数 = this.脊柱骨数;
    const 总长 = this.基准总长 * k;
    const 纹理 = 获取狂蛆纹理套装();

    const 蛆皮材 = new THREE.MeshPhysicalMaterial({
      map: 纹理.皮色图,
      bumpMap: 纹理.皮凹凸图,
      bumpScale: 0.032 * k,
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      sheen: 0.42,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xbef264),
    });

    const 烂嘴肉材 = new THREE.MeshPhysicalMaterial({
      color: 0x7c2d12,
      roughness: 0.32,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });
    const 喉咙黑红材 = 粗糙着色(0x3b0a0a);
    const 獠牙黄材 = 光滑着色(0xfef08a);
    const 黑甲钳材 = new THREE.MeshPhysicalMaterial({
      color: 0x18181b,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.5,
    });
    const 眼白材 = 光滑着色(0xfef9c3);
    const 眉皮材 = 光滑着色(0x6b6024);
    this.眼珠材 = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0x84cc16,
      emissiveIntensity: 1.05,
      roughness: 0.18,
    });
    const 口水绿材 = new THREE.MeshPhysicalMaterial({
      color: 0xa3e635,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.25,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    });
    const 屎块硬材 = 粗糙着色(0x523618);

    // 预采样平滑无折痕“盘踞”螺旋脊柱曲线（单位体格基准，等弧长分布绝不折腰打结）
    const 盘踞样条 = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.68, 0.44),
        new THREE.Vector3(0.02, 1.85, 0.08),
        new THREE.Vector3(-0.08, 1.24, -0.06),
        new THREE.Vector3(-0.34, 0.64, 0.10),
        new THREE.Vector3(-0.56, 0.46, 0.42),
        new THREE.Vector3(0.04, 0.41, 0.54),
        new THREE.Vector3(0.55, 0.35, 0.18),
        new THREE.Vector3(0.44, 0.25, -0.32),
      ],
      false,
      'centripetal',
      0.5
    );
    for (let i = 0; i < 骨数; i++) {
      const pt = 盘踞样条.getPointAt(i / (骨数 - 1));
      this._盘踞X[i] = pt.x;
      this._盘踞Y[i] = pt.y;
      this._盘踞Z[i] = pt.z;
    }

    // 1. 生成高密度封闭二十节肥肉褶皱软体几何与四骨骼平滑蒙皮权重
    const 轴向分段 = 140;
    const 径向分段 = 28;
    const 环顶点数 = (轴向分段 + 1) * (径向分段 + 1);
    const 总顶点数 = 环顶点数 + 2; // +2: 嘴心凹封盖 + 尾尖封盖
    const positions = new Float32Array(总顶点数 * 3);
    const colors = new Float32Array(总顶点数 * 3);
    const uvs = new Float32Array(总顶点数 * 2);
    const skinIndices = new Uint16Array(总顶点数 * 4);
    const skinWeights = new Float32Array(总顶点数 * 4);
    const indices: number[] = [];

    let vPtr = 0;
    let uvPtr = 0;
    let wPtr = 0;

    for (let r = 0; r <= 轴向分段; r++) {
      const u = r / 轴向分段;
      const baseZ = (0.5 - u) * 总长;
      const baseR = this.计算轮廓半径(u, 胖, k);

      const 环数 = 20;
      const 环相 = (u * 环数) % 1;
      const 肉峰 = Math.pow(Math.sin(环相 * Math.PI), 0.72);
      const 节内权 = Math.min(1, Math.max(0, (u - 0.03) / 0.05)) * Math.min(1, Math.max(0, (0.96 - u) / 0.04));
      const 节内凹凸 = 1.0 + 节内权 * (-0.17 + 0.21 * 肉峰);
      const 实际半径 = baseR * 节内凹凸;

      const posF = u * (骨数 - 1);
      const baseBone = Math.floor(posF);
      const cand = [baseBone - 1, baseBone, baseBone + 1, baseBone + 2];
      const uniqIdx: number[] = [];
      const uniqWt: number[] = [];
      let wSum = 0;
      for (const bRaw of cand) {
        const b = Math.max(0, Math.min(骨数 - 1, bRaw));
        if (!uniqIdx.includes(b)) {
          const dist = posF - b;
          const wt = Math.exp(-(dist * dist) / (2 * 0.68 * 0.68));
          uniqIdx.push(b);
          uniqWt.push(wt);
          wSum += wt;
        }
      }
      while (uniqIdx.length < 4) {
        uniqIdx.push(0);
        uniqWt.push(0);
      }
      if (wSum > 0) {
        for (let m = 0; m < 4; m++) uniqWt[m] /= wSum;
      } else {
        uniqWt[0] = 1;
      }

      for (let j = 0; j <= 径向分段; j++) {
        const theta = (j / 径向分段) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // 背脊略凸鼓包，肚皮偏平贴地
        const 背脊微凸 = cosT > 0.5 ? 1.0 + Math.pow((cosT - 0.5) * 2, 1.4) * 0.08 * 肉峰 * 节内权 : 1.0;
        const vx = -sinT * 实际半径 * 1.08;
        const rawY = cosT * 实际半径 * 背脊微凸;
        const vy = rawY < 0 ? rawY * 0.74 : rawY * 1.04;

        positions[vPtr] = vx;
        positions[vPtr + 1] = vy;
        positions[vPtr + 2] = baseZ;

        // 顶点着色：节沟加深偏褐、肉峰亮黄、背部正中加毒暗线
        const 背影 = cosT > 0.65 ? (cosT - 0.65) * 0.35 : 0;
        const 峰明 = 节内权 * 肉峰 + (1 - 节内权) * 0.72;
        const cr = 0.76 + 0.24 * 峰明 - 背影 * 0.36;
        const cg = 0.72 + 0.26 * 峰明 - 背影 * 0.20;
        const cb = 0.58 + 0.24 * 峰明 - 背影 * 0.44;
        colors[vPtr] = cr;
        colors[vPtr + 1] = cg;
        colors[vPtr + 2] = cb;
        vPtr += 3;

        uvs[uvPtr] = j / 径向分段;
        uvs[uvPtr + 1] = u;
        uvPtr += 2;

        for (let m = 0; m < 4; m++) {
          skinIndices[wPtr + m] = uniqIdx[m];
          skinWeights[wPtr + m] = uniqWt[m];
        }
        wPtr += 4;
      }
    }

    // 前嘴极点封盖 + 尾尖极点封盖，消除空心圆柱开口
    const 前极点Idx = 环顶点数;
    positions[vPtr] = 0;
    positions[vPtr + 1] = 0;
    positions[vPtr + 2] = 0.5 * 总长 - 0.04 * k;
    colors[vPtr] = 0.45;
    colors[vPtr + 1] = 0.20;
    colors[vPtr + 2] = 0.14;
    uvs[uvPtr] = 0.5;
    uvs[uvPtr + 1] = 0;
    skinIndices[wPtr] = 0;
    skinWeights[wPtr] = 1;
    vPtr += 3;
    uvPtr += 2;
    wPtr += 4;

    const 尾极点Idx = 环顶点数 + 1;
    positions[vPtr] = 0;
    positions[vPtr + 1] = 0;
    positions[vPtr + 2] = -0.5 * 总长 - 0.035 * k;
    colors[vPtr] = 0.58;
    colors[vPtr + 1] = 0.52;
    colors[vPtr + 2] = 0.30;
    uvs[uvPtr] = 0.5;
    uvs[uvPtr + 1] = 1;
    skinIndices[wPtr] = 骨数 - 1;
    skinWeights[wPtr] = 1;

    for (let r = 0; r < 轴向分段; r++) {
      for (let j = 0; j < 径向分段; j++) {
        const a = r * (径向分段 + 1) + j;
        const b = a + (径向分段 + 1);
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c, c, b, d);
      }
    }
    for (let j = 0; j < 径向分段; j++) {
      indices.push(前极点Idx, j, j + 1);
    }
    const 末环起 = 轴向分段 * (径向分段 + 1);
    for (let j = 0; j < 径向分段; j++) {
      indices.push(尾极点Idx, 末环起 + j + 1, 末环起 + j);
    }

    const 躯干几何 = new THREE.BufferGeometry();
    躯干几何.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    躯干几何.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    躯干几何.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    躯干几何.setIndex(indices);
    躯干几何.computeVertexNormals();

    // 2. 构建二十四节脊柱骨与肉肌子骨
    this.骨架根骨 = new THREE.Bone();
    this.脊柱节点 = [];
    const 绑定骨数组: THREE.Bone[] = [];
    for (let i = 0; i < 骨数; i++) {
      const u = i / (骨数 - 1);
      const restZ = (0.5 - u) * 总长;
      const r = this.计算轮廓半径(u, 胖, k);

      const 脊柱骨 = new THREE.Bone();
      脊柱骨.position.set(0, 0, restZ);

      const 肉肌骨 = new THREE.Bone();
      脊柱骨.add(肉肌骨);
      this.骨架根骨.add(脊柱骨);

      绑定骨数组.push(肉肌骨);
      this.脊柱节点.push({
        脊柱骨,
        肉肌骨,
        u,
        基准半径: r,
        计算X: 0,
        计算Y: r * 0.74,
        计算Z: restZ,
        缩放X: 1,
        缩放Y: 1,
        骨桥高: 0,
      });
    }

    this.蛆体网格 = new THREE.SkinnedMesh(躯干几何, 蛆皮材);
    this.蛆体网格.castShadow = true;
    this.蛆体网格.receiveShadow = true;
    this.蛆体网格.frustumCulled = false;
    this.蛆体网格.add(this.骨架根骨);
    this.骨架 = new THREE.Skeleton(绑定骨数组);
    this.蛆体网格.bind(this.骨架);
    this.蛆体组.add(this.蛆体网格);

    // 3. 头肉肌骨：贴合吻部的大烂嘴吸盘、参差獠牙、左右黑甲口钳、弯条毒口水
    const 头肉骨 = this.脊柱节点[0].肉肌骨;
    const 颈肉骨 = this.脊柱节点[1].肉肌骨;
    const 腮肉骨 = this.脊柱节点[2].肉肌骨;
    const 尾前肉骨 = this.脊柱节点[骨数 - 2].肉肌骨;
    const 尾端肉骨 = this.脊柱节点[骨数 - 1].肉肌骨;

    const 嘴圈组 = new THREE.Group();
    嘴圈组.name = '大嘴圈';
    嘴圈组.position.set(0, -0.01 * k, 0.02 * k);
    const 唇肉 = new THREE.Mesh(new THREE.TorusGeometry(0.165 * 胖 * k, 0.062 * 胖 * k, 14, 24), 烂嘴肉材);
    唇肉.scale.set(1.12, 0.94, 0.92);
    const 喉洞 = new THREE.Mesh(new THREE.SphereGeometry(0.145 * 胖 * k, 12, 10), 喉咙黑红材);
    喉洞.position.z = -0.025 * k;
    喉洞.scale.set(1.06, 0.90, 0.62);
    嘴圈组.add(唇肉, 喉洞);

    // 唇边贴合肉瘤褶皱
    for (let rIdx = 0; rIdx < 10; rIdx++) {
      const ang = (rIdx / 10) * Math.PI * 2;
      const 肉瘤 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * 胖 * k, 8, 6), 烂嘴肉材);
      肉瘤.position.set(Math.cos(ang) * 0.195 * 胖 * k, Math.sin(ang) * 0.165 * 胖 * k, 0.015 * k);
      肉瘤.scale.set(1.08, 0.82, 0.88);
      嘴圈组.add(肉瘤);
    }

    // 八颗朝内聚拢的参差黄獠牙
    for (let tIdx = 0; tIdx < 8; tIdx++) {
      const ang = (tIdx / 8) * Math.PI * 2 + 0.22;
      const 牙长 = (0.095 + (tIdx % 3) * 0.025) * k;
      const 牙 = new THREE.Mesh(new THREE.ConeGeometry(0.026 * k, 牙长, 7), 獠牙黄材);
      const rx = Math.cos(ang) * 0.14 * 胖 * k;
      const ry = Math.sin(ang) * 0.125 * 胖 * k;
      牙.position.set(rx, ry, 0.022 * k);
      牙.rotation.z = ang + Math.PI * 0.5;
      牙.rotation.x = 0.52;
      嘴圈组.add(牙);
    }

    // 下嘴唇挂落的三条弯曲粘稠绿口水柱
    for (let d = 0; d < 3; d++) {
      const dx = (d - 1) * 0.08 * 胖 * k;
      const 垂长 = (0.14 + (d === 1 ? 0.06 : 0)) * k;
      const 涎弧几 = 创建弯管几何(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(dx * 0.15, -垂长 * 0.45, 0.02 * k),
          new THREE.Vector3(dx * 0.25, -垂长, 0.01 * k),
        ],
        0.026 * k,
        0.008 * k,
        10,
        8
      );
      const 水球 = new THREE.Mesh(涎弧几, 口水绿材);
      水球.position.set(dx, -0.15 * 胖 * k, 0.03 * k);
      嘴圈组.add(水球);
      this.口水串.push(水球);
    }
    头肉骨.add(嘴圈组);
    this.大嘴圈 = 嘴圈组;

    // 嵌于腮嘴角的弯曲带锯齿黑甲钳
    const 建黑钳 = (侧: number) => {
      const 钳组 = new THREE.Group();
      钳组.position.set(侧 * 0.20 * 胖 * k, -0.02 * k, -0.01 * k);
      const 钳基 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * 胖 * k, 10, 8), 烂嘴肉材);
      钳基.scale.set(0.95, 0.90, 1.1);
      钳组.add(钳基);
      const 钳弧几 = 创建弯管几何(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(侧 * 0.095 * k, -0.015 * k, 0.12 * k),
          new THREE.Vector3(侧 * 0.065 * k, -0.03 * k, 0.23 * k),
          new THREE.Vector3(-侧 * 0.045 * k, -0.035 * k, 0.29 * k),
        ],
        0.052 * k,
        0.008 * k,
        16,
        9
      );
      const 钳主体 = new THREE.Mesh(钳弧几, 黑甲钳材);
      钳主体.castShadow = true;
      钳组.add(钳主体);

      for (let t = 0; t < 2; t++) {
        const 锯齿 = new THREE.Mesh(new THREE.ConeGeometry(0.017 * k, 0.05 * k, 5), 黑甲钳材);
        锯齿.position.set(侧 * (0.04 - t * 0.03) * k, -0.025 * k, (0.14 + t * 0.07) * k);
        锯齿.rotation.z = 侧 * Math.PI * 0.5;
        钳组.add(锯齿);
      }
      头肉骨.add(钳组);
      return 钳组;
    };
    this.左黑钳 = 建黑钳(-1);
    this.右黑钳 = 建黑钳(1);

    // 4. 颈肉骨与腮肉骨：嵌在厚实眉骨眼眶里的不对称疯癫大凸眼 + 鼓胀腮囊
    const 建凸眼 = (侧: number, 眼尺: number, x偏: number, y偏: number) => {
      const 眼组 = new THREE.Group();
      眼组.position.set(侧 * x偏 * 胖 * k, y偏 * 胖 * k, 0.06 * k);
      const 眼眶 = new THREE.Mesh(new THREE.TorusGeometry(眼尺 * 1.02 * k, 眼尺 * 0.28 * k, 10, 16), 眉皮材);
      眼眶.position.z = -眼尺 * 0.12 * k;
      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(眼尺 * k, 14, 12), 眼白材);
      眼白.scale.set(1.06, 1.0, 0.88);
      const 眼珠 = new THREE.Mesh(new THREE.SphereGeometry(眼尺 * 0.52 * k, 10, 8), this.眼珠材!);
      眼珠.position.set(-侧 * 眼尺 * 0.12 * k, 0, 眼尺 * 0.58 * k);
      const 黑瞳 = new THREE.Mesh(new THREE.SphereGeometry(眼尺 * 0.24 * k, 8, 6), 黑甲钳材);
      黑瞳.position.set(-侧 * 眼尺 * 0.12 * k, 0, 眼尺 * 0.88 * k);
      const 粗眉 = new THREE.Mesh(new THREE.CapsuleGeometry(眼尺 * 0.26 * k, 眼尺 * 0.85 * k, 5, 10), 眉皮材);
      粗眉.rotation.z = Math.PI * 0.5 + 侧 * 0.34;
      粗眉.position.set(0, 眼尺 * 0.90 * k, 眼尺 * 0.12 * k);

      const 眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(眼尺 * 1.08 * k, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        眉皮材
      );
      眼睑.scale.set(1.06, 1.0, 0.90);
      眼睑.rotation.x = -0.98;
      this.眼睑组.push(眼睑);

      眼组.add(眼眶, 眼白, 眼珠, 黑瞳, 粗眉, 眼睑);
      return 眼组;
    };
    this.左大眼 = 建凸眼(-1, 0.128, 0.20, 0.29);
    this.右歪眼 = 建凸眼(1, 0.094, 0.18, 0.26);
    颈肉骨.add(this.左大眼, this.右歪眼);

    for (const sx of [-1, 1]) {
      const 腮肉瘤 = new THREE.Mesh(new THREE.SphereGeometry(0.115 * 胖 * k, 12, 10), 眉皮材);
      腮肉瘤.scale.set(1.15, 0.86, 1.05);
      腮肉瘤.position.set(sx * 0.34 * 胖 * k, -0.04 * k, 0.02 * k);
      腮肉骨.add(腮肉瘤);
    }

    // 5. 躯干中段骨骼：背脊发亮毒脓包 + 贴合表皮的有机烂泥垢块
    const 毒包分布 = [
      { 节: 4, 角度: 0.28, 半径: 0.11, 相位: 0.0 },
      { 节: 6, 角度: -0.45, 半径: 0.14, 相位: 1.1 },
      { 节: 8, 角度: 0.72, 半径: 0.135, 相位: 1.8 },
      { 节: 10, 角度: -0.68, 半径: 0.15, 相位: 2.6 },
      { 节: 12, 角度: 0.24, 半径: 0.14, 相位: 3.4 },
      { 节: 14, 角度: -0.36, 半径: 0.15, 相位: 4.5 },
      { 节: 17, 角度: 0.34, 半径: 0.12, 相位: 5.4 },
      { 节: 19, 角度: -0.25, 半径: 0.105, 相位: 6.1 },
    ];
    for (const 包 of 毒包分布) {
      const 节 = this.脊柱节点[包.节];
      const 脓材 = new THREE.MeshStandardMaterial({
        color: 0xbef264,
        emissive: 0x65a30d,
        emissiveIntensity: 0.65,
        roughness: 0.22,
      });
      const 球 = new THREE.Mesh(new THREE.SphereGeometry(包.半径 * k, 12, 10), 脓材);
      const r面 = 节.基准半径 * 0.90;
      球.position.set(Math.sin(包.角度) * r面, Math.cos(包.角度) * r面, 0);
      球.scale.set(1.1, 0.78, 1.15);
      节.肉肌骨.add(球);
      this.背毒包列表.push({ 球, 材: 脓材, 基尺: 1.0, 相位: 包.相位 });
    }

    const 屎斑分布 = [
      { 节: 7, 角度: 1.12, 尺: 0.13 },
      { 节: 11, 角度: -1.16, 尺: 0.15 },
      { 节: 13, 角度: 1.22, 尺: 0.14 },
      { 节: 16, 角度: -1.04, 尺: 0.15 },
      { 节: 19, 角度: 0.88, 尺: 0.12 },
    ];
    const 圆泥团几 = new THREE.SphereGeometry(1, 10, 8);
    for (let idx = 0; idx < 屎斑分布.length; idx++) {
      const 斑 = 屎斑分布[idx];
      const 节 = this.脊柱节点[斑.节];
      const 块 = new THREE.Mesh(圆泥团几, 屎块硬材);
      const r面 = 节.基准半径 * 0.88;
      块.position.set(Math.sin(斑.角度) * r面, Math.cos(斑.角度) * r面 * 0.82, 0);
      块.rotation.set(idx * 0.7, idx * 1.1, -斑.角度);
      块.scale.set(斑.尺 * k, 斑.尺 * 0.56 * k, 斑.尺 * 1.28 * k);
      节.肉肌骨.add(块);
    }

    // 6. 尾端肉圈、背侧气门与紧随尾巴甩动的喷屎挂点及地面泥痕触点
    const 屁眼圈 = new THREE.Mesh(new THREE.TorusGeometry(0.068 * 胖 * k, 0.030 * 胖 * k, 10, 16), 烂嘴肉材);
    屁眼圈.position.set(0, 0, -0.015 * k);
    尾端肉骨.add(屁眼圈);
    for (const sx of [-1, 1]) {
      const 气门 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k, 0.052 * k, 0.045 * k, 10), 黑甲钳材);
      气门.rotation.x = Math.PI / 2 - 0.35;
      气门.rotation.z = sx * -0.28;
      气门.position.set(sx * 0.13 * 胖 * k, 0.18 * 胖 * k, -0.02 * k);
      尾前肉骨.add(气门);
    }

    this.尾气挂点组 = [];
    const 喷屎挂点 = new THREE.Object3D();
    喷屎挂点.position.set(0, 0.02 * k, -0.14 * k);
    尾端肉骨.add(喷屎挂点);
    this.尾气挂点组.push(喷屎挂点);

    this.漂移触点组 = [];
    const 后腹泥点 = new THREE.Object3D();
    后腹泥点.position.set(0, -this.脊柱节点[骨数 - 3].基准半径 * 0.64, 0);
    this.脊柱节点[骨数 - 3].肉肌骨.add(后腹泥点);
    this.漂移触点组.push({
      键后缀: 'worm-dung-belly',
      挂点: 后腹泥点,
      贴地: true,
      宽: 0.60 * k,
      轨色: [0.42, 0.34, 0.14],
      烟色: [0.56, 0.68, 0.20],
      烟起大: 1.4,
      烟终大: 3.5,
      烟频: 44,
      烟浓: 0.46,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    const 前口水点 = new THREE.Object3D();
    前口水点.position.set(0, -this.脊柱节点[1].基准半径 * 0.64, 0);
    this.脊柱节点[1].肉肌骨.add(前口水点);
    this.漂移触点组.push({
      键后缀: 'worm-dung-head',
      挂点: 前口水点,
      贴地: true,
      宽: 0.24 * k,
      轨色: [0.52, 0.62, 0.18],
      烟色: [0.64, 0.78, 0.22],
      烟起大: 0.85,
      烟终大: 2.1,
      烟频: 22,
      烟浓: 0.34,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    // 7. 立体泥洼火山坑巢穴（待机、嘲讽、笑话、跳舞、吟唱、死亡时托底，跑动与飞天时自然收起）
    const 泥坑组 = new THREE.Group();
    泥坑组.name = '泥坑组';
    const 泥片材 = new THREE.MeshStandardMaterial({
      map: 纹理.泥坑图,
      transparent: true,
      roughness: 0.14,
      metalness: 0.04,
      depthWrite: false,
    });
    const 泥片 = new THREE.Mesh(new THREE.CircleGeometry(1.18 * k, 32), 泥片材);
    泥片.rotation.x = -Math.PI / 2;
    泥片.position.y = 0.032;
    泥片.receiveShadow = true;
    泥坑组.add(泥片);

    // 立体起伏泥坑围堤（从外缘向内池放样以保证法线朝上，把盘踞肥躯稳稳兜在泥坑里）
    const 堤环数 = 36;
    const 堤面点: THREE.Vector3[][] = [];
    for (let s = 0; s < 堤环数; s++) {
      const ang = (s / 堤环数) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const 径波 = 1.0 + 0.09 * Math.sin(ang * 3 + 0.4) + 0.05 * Math.cos(ang * 5 - 0.7);
      const 高波 = 1.0 + 0.28 * Math.sin(ang * 4 + 1.1) + 0.18 * Math.cos(ang * 2 - 0.3);
      const r内 = 0.74 * k * 径波;
      const r脊 = 0.98 * k * 径波;
      const r外 = 1.30 * k * 径波;
      const 脊高 = 0.18 * k * 高波;
      堤面点.push([
        new THREE.Vector3(ca * r外, 0.0, sa * r外),
        new THREE.Vector3(ca * (r脊 + r外) * 0.5, 脊高 * 0.58, sa * (r脊 + r外) * 0.5),
        new THREE.Vector3(ca * r脊, 脊高, sa * r脊),
        new THREE.Vector3(ca * (r内 + r脊) * 0.5, 脊高 * 0.72, sa * (r内 + r脊) * 0.5),
        new THREE.Vector3(ca * r内, 0.015 * k, sa * r内),
      ]);
    }
    const 泥堤封闭 = 创建放样截面几何([...堤面点, 堤面点[0]], false, false);
    const 泥堤材 = new THREE.MeshPhysicalMaterial({
      color: 0x574018,
      roughness: 0.46,
      clearcoat: 0.48,
      clearcoatRoughness: 0.28,
    });
    const 泥堤网 = new THREE.Mesh(泥堤封闭, 泥堤材);
    泥堤网.castShadow = true;
    泥堤网.receiveShadow = true;
    泥坑组.add(泥堤网);

    const 泥波材 = new THREE.MeshStandardMaterial({
      color: 0x716122,
      roughness: 0.22,
      transparent: true,
      opacity: 0.75,
    });
    const 泥波环 = new THREE.Mesh(new THREE.TorusGeometry(0.76 * k, 0.055 * k, 8, 28), 泥波材);
    泥波环.rotation.x = Math.PI / 2;
    泥波环.position.y = 0.042 * k;
    泥波环.scale.set(1, 1, 0.42);
    泥坑组.add(泥波环);
    this.泥波环 = 泥波环;

    // 坑边错落有机泥土堆（不再是机械正七边形棱块）
    const 泥团定位 = [
      { ang: 0.35, r: 0.98, s: 0.18 },
      { ang: 1.18, r: 1.06, s: 0.14 },
      { ang: 2.05, r: 0.94, s: 0.20 },
      { ang: 2.92, r: 1.10, s: 0.15 },
      { ang: 3.78, r: 0.96, s: 0.19 },
      { ang: 4.85, r: 1.04, s: 0.16 },
      { ang: 5.64, r: 0.93, s: 0.17 },
    ];
    for (let i = 0; i < 泥团定位.length; i++) {
      const cfg = 泥团定位[i];
      const 土坨 = new THREE.Mesh(圆泥团几, 泥堤材);
      土坨.position.set(Math.cos(cfg.ang) * cfg.r * k, 0.09 * k, Math.sin(cfg.ang) * cfg.r * k);
      土坨.rotation.set(0.1 * Math.sin(i), cfg.ang + 0.5, 0.1 * Math.cos(i));
      const s = cfg.s * k;
      土坨.scale.set(s * 1.45, s * 0.62, s * 1.18);
      土坨.receiveShadow = true;
      泥坑组.add(土坨);
    }

    // 五个咕嘟冒泡的毒泥泡
    const 泡材 = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      emissive: 0x65a30d,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.52;
      const rr = (0.56 + (i % 2) * 0.24) * k;
      const bx = Math.cos(a) * rr;
      const bz = Math.sin(a) * rr;
      const 基尺 = (0.085 + (i % 3) * 0.032) * k;
      const 球 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), 泡材);
      球.position.set(bx, 0.06 * k, bz);
      球.scale.setScalar(基尺);
      泥坑组.add(球);
      this.毒气泡列表.push({
        球,
        基X: bx,
        基Z: bz,
        基尺,
        速: 1.15 + (i % 3) * 0.45,
        相位: i * 1.37,
      });
    }

    // 三只围着狂蛆嗡嗡乱飞的小苍蝇（弧面蝇翅）
    const 翅半透材 = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.65,
      roughness: 0.12,
      iridescence: 0.65,
      side: THREE.DoubleSide,
    });
    const 小蝇翅几 = 创建弧面蝇翅几何(0.08 * k, 0.048 * k, 0.008 * k);
    for (let i = 0; i < 3; i++) {
      const 蝇组 = new THREE.Group();
      const 身 = new THREE.Mesh(new THREE.SphereGeometry(0.045 * k, 8, 6), 黑甲钳材);
      身.scale.set(0.85, 0.85, 1.35);
      const 翅组 = new THREE.Group();
      for (const sx of [-1, 1]) {
        const 翅 = new THREE.Mesh(小蝇翅几, 翅半透材);
        翅.rotation.set(0.18, sx * -0.58, 0);
        翅.position.set(sx * 0.022 * k, 0.025 * k, 0);
        翅组.add(翅);
      }
      蝇组.add(身, 翅组);
      泥坑组.add(蝇组);
      this.苍蝇列表.push({
        组: 蝇组,
        翅组,
        偏角: i * 2.1,
        高基: (1.15 + i * 0.38) * k,
        半径: (0.76 + (i % 2) * 0.22) * k,
        速: 2.6 + i * 0.85,
      });
    }

    this.模型组.add(泥坑组);
    this.泥坑组 = 泥坑组;

    // 8. 加速向后拖尾的黄绿残影池
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xbef264,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 节列表: THREE.Mesh[] = [];
      for (let s = 0; s < 10; s++) {
        const idx = Math.min(骨数 - 1, Math.round((s / 9) * (骨数 - 1)));
        const 球 = new THREE.Mesh(new THREE.SphereGeometry(this.脊柱节点[idx].基准半径 * 0.92, 8, 6), 材);
        残影组.add(球);
        节列表.push(球);
      }
      残影组.visible = false;
      this.标记非导出特效(残影组);
      this.模型组.add(残影组);
      this.残影队列.push({
        mesh: 残影组,
        节列表,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        初始透明度: 0.34,
        存活时间: 999,
        寿命: 0.24,
      });
    }

    // 9. 预览用局部喷屎块池与毒液喷吐弹丸池
    this.预览屎块池 = [];
    const 屎块几何 = new THREE.DodecahedronGeometry(0.12 * k, 0);
    屎块几何.scale(1.12, 0.84, 1.35);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(屎块几何, 屎块硬材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览屎块池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: -1.8 * k,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.5,
      });
    }

    this.预览毒液池 = [];
    const 毒液弹材 = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      emissive: 0x65a30d,
      emissiveIntensity: 1.35,
      roughness: 0.16,
    });
    const 毒液球几 = new THREE.SphereGeometry(0.115 * k, 8, 6);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(毒液球几, 毒液弹材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览毒液池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.65,
      });
    }

    this.立身度 = 1.0;
    this.泥坑显 = 1.0;
  }

  private 采样滞后转向(延迟秒: number): number {
    const 目标时刻 = this.累时 - Math.max(0, 延迟秒);
    const n = this.转向历史.length;
    let idx = this.历史头指针;
    let prevIdx = idx;
    for (let step = 0; step < n; step++) {
      const tCur = this.转向时间历史[idx];
      if (tCur <= 目标时刻 || step === n - 1) {
        if (step === 0) return this.转向历史[idx];
        const tNext = this.转向时间历史[prevIdx];
        const span = tNext - tCur;
        const alpha = span > 1e-5 ? Math.max(0, Math.min(1, (目标时刻 - tCur) / span)) : 0;
        return this.转向历史[idx] + (this.转向历史[prevIdx] - this.转向历史[idx]) * alpha;
      }
      prevIdx = idx;
      idx = (idx - 1 + n) % n;
    }
    return this.转向历史[this.历史头指针];
  }

  private 分段平滑插值(p: number, 节点: [number, number][], 幂次 = 1.0): number {
    for (let m = 0; m < 节点.length - 1; m++) {
      const [t0, v0] = 节点[m];
      const [t1, v1] = 节点[m + 1];
      if (p >= t0 && p <= t1) {
        const u = (p - t0) / Math.max(1e-5, t1 - t0);
        const s = u * u * (3 - 2 * u);
        const w = 幂次 === 1.0 ? s : Math.pow(s, 幂次);
        return v0 + (v1 - v0) * w;
      }
    }
    return 节点[节点.length - 1][1];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const 骨数 = this.脊柱节点.length;
    if (骨数 === 0) return;

    const 安全增量 = Math.max(0.0005, Math.min(0.05, 增量 || 0.016));
    this.动作计时 += 安全增量;
    const 动作时间流 = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 胖 = Number(this.参数.肥硕度) || 1.0;

    const 惯性态 = this.惯性.更新(时间, 安全增量, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 离心 = 惯性态.离心甩;
    const 横震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;

    if (Math.abs(惯性态.转向变化率) > 1.2) {
      this.甩尾弹簧.加冲击(-惯性态.转向变化率 * 0.56);
    }
    const 尾部离心目标 = 离心 * 1.15 - 侧偏 * 0.34;
    const 尾部甩滞 = this.甩尾弹簧.更新(尾部离心目标, 安全增量, 92, 6.8, 2.8);

    this.累时 += 安全增量;
    if (!this.历史已初始化) {
      this.历史已初始化 = true;
      for (let m = 0; m < this.转向历史.length; m++) {
        this.转向历史[m] = 侧偏;
        this.转向时间历史[m] = this.累时 - (this.转向历史.length - 1 - m) * 0.016;
      }
      this.历史头指针 = this.转向历史.length - 1;
    } else {
      this.历史头指针 = (this.历史头指针 + 1) % this.转向历史.length;
      this.转向历史[this.历史头指针] = 侧偏;
      this.转向时间历史[this.历史头指针] = this.累时;
    }

    const 是否腾空 = !!环境?.是否腾空;
    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是冲线 = this.当前动作 === '庆祝';
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是喷吐 = this.当前动作 === '特殊攻击';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是待机 = this.当前动作 === '待机';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    // 盘踞立身动作 vs 贴地爬行竞速动作（狂蛆入场从粪坑钻出，同样保持立身与泥坑）
    const 是走跑动 =
      this.当前动作 === '行走' ||
      this.当前动作 === '倒车' ||
      this.当前动作 === '左拐' ||
      this.当前动作 === '右拐' ||
      this.当前动作 === '急停' ||
      加速中 ||
      是失控 ||
      是飞天 ||
      是否腾空 ||
      Math.abs(有效速度) > 1.2;

    const 目标立身度 = 是走跑动 ? 0 : 1;
    const 亡态 = 是死亡 ? 计算倒地曲线(动作时间流, 0.84) : null;
    if (是死亡 || 是复位) {
      // 死亡与入场都在冒泡粪坑立身盘踞坐标系下展开，不混入水平爬行姿态
      this.立身度 = 1.0;
    } else {
      const 混速 = 1 - Math.exp(-安全增量 * 12);
      this.立身度 += (目标立身度 - this.立身度) * 混速;
    }
    const 有效立身 = 亡态 ? this.立身度 * (1 - 亡态.终倒) : this.立身度;

    const 目标泥坑显 = 是走跑动 && !是死亡 ? 0 : 1;
    this.泥坑显 += (目标泥坑显 - this.泥坑显) * (1 - Math.exp(-安全增量 * 12));

    const 复相 = 是复位
      ? 环境?.复位进度 !== undefined
        ? Math.max(0, Math.min(1, 环境.复位进度))
        : Math.min(1, 动作时间流 / 1.25)
      : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天;
    const 捣相01 = 环境 ? Math.min(1, 动作时间流 / 0.52) : (动作时间流 % 0.68) / 0.68;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    let 攻震 = 0;
    if (是攻击) {
      const 拍 = 计算蓄刺节拍(动作时间流, 0.68);
      攻蓄力 = 拍.蓄;
      攻出击 = 拍.刺;
      攻震 = 拍.震;
    }

    const 吐相01 = 是喷吐 ? (动作时间流 % 1.05) / 1.05 : 0;
    let 吐蓄 = 0;
    let 吐喷 = 0;
    let 吐抖 = 0;
    if (是喷吐) {
      if (吐相01 < 0.34) {
        吐蓄 = Math.sin((吐相01 / 0.34) * Math.PI * 0.5);
      } else if (吐相01 < 0.72) {
        吐喷 = Math.sin(((吐相01 - 0.34) / 0.38) * Math.PI);
      } else {
        const rp = (吐相01 - 0.72) / 0.28;
        吐抖 = Math.sin(rp * Math.PI * 3) * (1 - rp);
      }
    }

    const 重创 = this.步进重创状态(安全增量);
    this.更新攻击轨迹(是侧攻, 攻向, 捣相01, 0xd9f99d, 0x84cc16, 1.65 * k, 0.95 * k, 0.14);

    // ---------------------------------------------------------
    // 1. 爬行态两段式蠕动与转向甩尾解算（当有效立身 < 0.999 时混入）
    // ---------------------------------------------------------
    const 基础波速 = 有效速度 > 0.25 ? 4.2 + Math.min(有效速度, 90) * 0.44 : 2.6;
    const 波向 = this.当前动作 === '倒车' ? -1 : 1;
    const 动作波倍 = 是大喷 ? 1.38 : 是双喷 ? 1.24 : 是小喷 ? 1.12 : 亡态 ? (1 - 亡态.倒) * 0.5 : 1.0;
    const 实际波速 = Math.min(48, 基础波速 * 动作波倍 * 活);
    this.波相 += 安全增量 * 实际波速 * 波向;
    const TAU = Math.PI * 2;
    const p = 亡态 && 亡态.倒 >= 1 ? 0 : (((this.波相 % TAU) + TAU) % TAU) / TAU;

    const 爬行强度 = (1 - 有效立身) * ((Math.abs(有效速度) > 0.5 || 加速中 || 是飞天 || 是打晕 || 是失控) ? 1.0 : 0.16);
    const 喷拉 = (是大喷 ? 0.22 : 是双喷 ? 0.14 : 是小喷 ? 0.08 : 0) + Math.max(0, 纵拉) * 0.15;
    const 急刹挤 = Math.max(0, -纵拉) * 0.26;
    const 半长 = this.基准总长 * 0.5 * k;
    const 静止头Z = 半长 * (1 + 喷拉 * 0.42 - 急刹挤 * 0.20);
    const 静止尾Z = -半长 * (1 + 喷拉 * 0.42 - 急刹挤 * 0.14);

    let 头Z = 静止头Z;
    let 尾Z = 静止尾Z;
    let 桥拱高总 = 0;
    let 头压 = 0;
    let 尾压 = 0;
    if (爬行强度 > 0.18) {
      const 原头 = this.分段平滑插值(p, [
        [0.0, 1.78],
        [0.16, 1.70],
        [0.48, 1.32],
        [0.58, 1.18],
        [0.88, 2.02],
        [1.0, 1.78],
      ], p >= 0.58 && p <= 0.88 ? 0.82 : 1.0) * k;
      const 原尾 = this.分段平滑插值(p, [
        [0.0, -1.78],
        [0.16, -1.70],
        [0.48, -0.72],
        [0.58, -0.84],
        [0.88, -1.48],
        [1.0, -1.78],
      ], p >= 0.16 && p <= 0.48 ? 1.48 : 1.0) * k;
      头Z = 静止头Z + (原头 - 静止头Z) * 爬行强度;
      尾Z = 静止尾Z + (原尾 - 静止尾Z) * 爬行强度;
      桥拱高总 = this.分段平滑插值(p, [
        [0.0, 0.03],
        [0.16, 0.62],
        [0.40, 0.92],
        [0.52, 0.78],
        [0.84, 0.02],
        [1.0, 0.03],
      ]) * k;
      尾压 = Math.exp(-Math.pow((p - 0.54) / 0.09, 2)) * 1.1;
      头压 = Math.exp(-Math.pow((p - 0.96) / 0.08, 2)) * 1.1;
    }

    const 头尾延迟 = Math.max(0.16, Math.min(0.28, 0.26 - Math.min(Math.abs(有效速度), 70) * 0.0014));
    const 离心强 = Math.abs(离心) + Math.abs(横震) * 0.65;
    const 悬空基 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 0.95) * k + Math.sin(时间 * 4.8) * 0.14 * k : 0;

    // ---------------------------------------------------------
    // 2. 生成二十四节脊柱姿态（混合“盘踞S型高立头目姿”与“贴地蠕动跑道姿”）
    // ---------------------------------------------------------
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const u = node.u; // 0=嘴尖, 1=肥屁股尾

      // --- A. 爬行姿态分量 ---
      const 局部相 = this.波相 - u * 3.0;
      const 肉浪 = (亡态 ? 1 - 亡态.倒 : 1) * (Math.tanh(2.1 * Math.sin(局部相)) * 0.74 + 0.26 * Math.sin(局部相 * 2 - 0.55));
      const uEff = Math.max(0, Math.min(1, u + (0.052 * 爬行强度 * 活 * 肉浪 - 纵拉 * 0.06 * Math.sin(u * Math.PI)) * Math.sin(u * Math.PI)));
      const 爬Z基础 = 头Z * (1 - uEff) + 尾Z * uEff;

      const 前转向 = this.采样滞后转向(u * 头尾延迟 * 0.35);
      const 尾转向 = this.采样滞后转向(头尾延迟 * (0.42 + 0.58 * u));
      const 爬X =
        前转向 * 0.98 * k * Math.pow(Math.max(0, 1 - u * 1.32), 1.30) -
        尾转向 * 1.06 * k * Math.pow(Math.max(0, (u - 0.14) / 0.86), 1.35) +
        (离心 * 0.38 * Math.pow(Math.sin(u * Math.PI), 0.85) + 尾部甩滞 * (亡态 ? 1 - 亡态.倒 : 1) * 0.34 * Math.pow(Math.max(0, (u - 0.18) / 0.82), 1.25)) * k +
        Math.sin(时间 * 21 - u * 5.2) * 横震 * 0.14 * k * (0.18 + 0.82 * u) +
        (是飞天 ? Math.sin(时间 * 9.5 - u * 3.2) * 0.38 * k : 0) +
        (是失控 ? Math.sin(时间 * 17 + u * 6.0) * 0.42 * k : 0);

      const 桥段u = Math.max(0, Math.min(1, (u - 0.09) / 0.80));
      const 爬桥高 = 桥拱高总 * Math.pow(Math.sin(桥段u * Math.PI), 1.32) * (0.86 + 0.16 * Math.sin(局部相 + 0.6)) * 爬行强度;

      // --- B. 平滑无折痕头目S型立身盘踞姿态分量（待机、嘲讽、笑话、跳舞、吟唱、攻击、死亡起始） ---
      const 立停 = 亡态 ? 1 - 亡态.倒 : 1;
      let 立高 = this._盘踞Y[i] * k;
      let 立X = this._盘踞X[i] * k;
      let 立Z = this._盘踞Z[i] * k;

      // 各类头目立身专属摆动
      const 前段权 = Math.pow(Math.max(0, 1 - u * 1.65), 1.30);
      const 尾尖摆权 = Math.pow(Math.max(0, (u - 0.74) / 0.26), 1.4) * 立停;
      const 呼吸波 = Math.sin(时间 * 2.6 * 活 - u * 2.4) * 立停;
      if (是待机) {
        立X += Math.sin(时间 * 1.9 * 活 - u * 2.5) * 0.085 * 前段权 * k + Math.sin(时间 * 2.8 * 活) * 0.05 * 尾尖摆权 * k;
        立Z += 呼吸波 * 0.045 * 前段权 * k;
        立高 += Math.sin(时间 * 2.6 * 活) * 0.035 * 前段权 * k;
      } else if (是嘲讽) {
        立X += Math.sin(时间 * 7.2 * 活 - u * 2.4) * 0.26 * 前段权 * k;
        立高 += Math.abs(Math.sin(时间 * 7.2 * 活)) * 0.08 * 前段权 * k;
        立Z += Math.cos(时间 * 3.6 * 活) * 0.08 * 前段权 * k;
      } else if (是笑话) {
        // 笑得前仰后合、肥胸抖动
        const 狂笑 = Math.sin(时间 * 15 * 活);
        立Z -= (0.14 + 0.10 * 狂笑) * 前段权 * k;
        立高 += (0.08 + 0.09 * Math.abs(狂笑)) * 前段权 * k;
        立X += Math.sin(时间 * 4.5 - u * 2) * 0.09 * 前段权 * k;
      } else if (是跳舞) {
        // 8字扭胯大蛇舞
        立X += Math.sin(时间 * 5.8 * 活 - u * 3.8) * 0.32 * (0.18 + 0.82 * 前段权) * k;
        立Z += Math.sin(时间 * 11.6 * 活 - u * 3.0) * 0.12 * 前段权 * k;
        立高 += Math.sin(时间 * 11.6 * 活) * 0.08 * 前段权 * k;
      } else if (是吟唱) {
        // 高举蛇颈、对着半空左右摇曳施法
        立高 += 0.24 * 前段权 * k;
        立Z -= 0.18 * 前段权 * k;
        立X += Math.sin(时间 * 3.1 * 活 - u * 3.2) * 0.24 * 前段权 * k;
      } else if (是喷吐) {
        // 鼓肚吸气蓄力 -> 仰甩巨首往前狂喷毒液屎弹 -> 甩嘴抖头
        立Z += (-0.36 * 吐蓄 + 0.72 * 吐喷) * 前段权 * k;
        立高 += (0.15 * 吐蓄 - 0.15 * 吐喷) * 前段权 * k;
        立X += (Math.sin(动作时间流 * 34) * 0.07 * 吐喷 + 0.14 * 吐抖) * 前段权 * k;
      } else if (是打晕) {
        立X += Math.sin(时间 * 9.5 - u * 2.8) * 0.30 * 前段权 * k;
        立Z += Math.cos(时间 * 9.5 - u * 2.8) * 0.20 * 前段权 * k;
      } else if (是冲线) {
        立高 += (0.18 + Math.sin(时间 * 11) * 0.10) * 前段权 * k;
        if (u > 0.62) {
          立高 += Math.pow((u - 0.62) / 0.38, 1.35) * (0.48 + Math.sin(时间 * 13) * 0.12) * k;
        }
      } else if (是普攻) {
        // 先后缩盘紧蓄势，再暴发直刺猛咬并附咬合高频震定
        立Z += (-0.54 * 攻蓄力 + 1.18 * 攻出击) * 前段权 * k;
        立高 += (0.22 * 攻蓄力 - 0.42 * 攻出击) * 前段权 * k;
        立X += 攻震 * 0.045 * 前段权 * k;
      } else if (是侧攻) {
        立X += 攻向 * (-0.42 * 攻蓄力 + 1.05 * 攻出击) * (0.18 + 0.82 * 前段权) * k + 攻震 * 0.04 * 前段权 * k;
        立Z += (-0.28 * 攻蓄力 + 0.56 * 攻出击) * 前段权 * k;
      } else if (是复位) {
        // 狂蛆专属入场：潜藏冒泡粪坑深处 -> 破泥飞窜高立甩头嘶吼 -> 盘踞落地
        if (复相 < 0.38) {
          const p = 复相 / 0.38;
          const 深潜 = 1 - Math.pow(p, 1.35);
          立高 -= 2.18 * 深潜 * (1 - u * 0.25) * k;
          立X += Math.sin(动作时间流 * 24 - u * 5) * 0.16 * 深潜 * k;
          立Z -= 0.18 * 深潜 * 前段权 * k;
        } else if (复相 < 0.76) {
          const q = (复相 - 0.38) / 0.38;
          const 破出 = Math.sin(q * Math.PI);
          立高 += 0.42 * 破出 * 前段权 * k;
          立X += Math.sin(q * Math.PI * 3 - u * 4.2) * 0.28 * 破出 * 前段权 * k;
          立Z -= 0.16 * 破出 * 前段权 * k;
        } else {
          const r = (复相 - 0.76) / 0.24;
          立X += Math.sin(r * Math.PI * 2 - u * 2.5) * 0.06 * (1 - r) * 前段权 * k;
        }
      }

      // 死亡一瞬间蓄力后仰抽搐 + 砸地弹跳
      let 死亡抬高 = 0;
      let 死亡仰Z = 0;
      if (亡态) {
        死亡抬高 = (0.16 * 亡态.蓄 * (1 - u * 0.6) + 0.08 * 亡态.弹 * Math.sin(u * Math.PI)) * k;
        死亡仰Z = -0.22 * 亡态.蓄 * 前段权 * k;
      }

      // 重创受击大S鞭甩
      const 击弯X = 重创.激活
        ? (重创.推向 * (Math.sin(u * Math.PI) * 1.15 - 0.38 * Math.cos(u * Math.PI * 2)) * 重创.包络 +
            Math.sin(u * Math.PI * 3 + 重创.进度 * 24) * 0.22 * 重创.包络) * k
        : 0;
      const 击拱Y = 重创.激活 ? Math.sin(u * Math.PI) * 0.34 * 重创.包络 * k : 0;

      // 混合水平爬行基线与盘踞S型立身姿态
      const 混Z = 爬Z基础 * (1 - 有效立身) + 立Z * 有效立身 + 死亡仰Z;
      const 混X = (爬X * (1 - 有效立身) + 立X * 有效立身) + 击弯X;

      this._原始X[i] = 混X;
      this._节距Z数组[i] = 混Z;
      const 盘底基准 = node.基准半径 * (0.74 - 0.14 * 有效立身);
      const 潜坑下界 = 是复位 && 复相 < 0.42 ? -2.25 * k : -盘底基准;
      const 深坑潜下 = 是复位 && 复相 < 0.42 ? Math.max(潜坑下界, 立高 - 盘底基准) : Math.max(-0.08 * k, 立高 - 盘底基准);
      node.骨桥高 = 爬桥高 + 深坑潜下 * 有效立身 + 死亡抬高 + 击拱Y;

      const 肚肥权 = Math.sin(u * Math.PI) * 0.72 + Math.max(0, u - 0.35) * 0.45;
      this._节点甩肉偏[i] =
        (离心 * 0.11 + 横震 * 0.08 * Math.cos(时间 * 18 - u * 4.5)) * 肚肥权 * k * (1 - 有效立身) +
        (重创.激活 ? 重创.推向 * 0.14 * 重创.包络 * Math.sin(u * Math.PI) * k : 0);
      this._节点离心倾角[i] =
        -(离心 * 0.35 + 横震 * 0.2 * Math.sin(时间 * 18 - u * 4.0)) * (0.3 + 0.7 * 肚肥权) * (1 - 有效立身) +
        (重创.激活 ? -重创.推向 * 0.44 * 重创.包络 : 0);
    }

    // 整理空间坐标与贴地高度
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      node.计算X = this._原始X[i];
      node.计算Z = this._节距Z数组[i];

      const u = node.u;
      const 肉浪 = (亡态 ? 1 - 亡态.倒 : 1) * (Math.tanh(2.1 * Math.sin(this.波相 - u * 3.0)) * 0.74 + 0.26 * Math.sin((this.波相 - u * 3.0) * 2 - 0.55));
      const 脉动 = 1.0 + 0.14 * 活 * (爬行强度 > 0.2 ? 1.0 : 亡态 ? (1 - 亡态.倒) * 0.35 : 0.24) * 肉浪;

      const 死亡滩 = 亡态 ? 0.38 * 亡态.终倒 + 0.07 * 亡态.弹 : 0;
      const 击鼓 = 重创.激活 ? Math.sin(u * Math.PI) * 重创.扁压 * 0.50 : 0;
      const 鼓波 = 是喷吐 ? Math.exp(-Math.pow((u - Math.max(0.06, 0.56 - 吐相01 * 0.92)) / 0.18, 2)) : 0;
      const 吐鼓 = 是喷吐 ? 0.42 * 吐蓄 * 鼓波 + 0.22 * 吐喷 * Math.max(0, 1 - u * 2.2) : 0;
      const 离心宽 = Math.min(0.28, 离心强 * 0.13) * (0.35 + 0.65 * Math.sin(u * Math.PI)) * (1 - 有效立身);
      const 离心扁 = Math.min(0.22, 离心强 * 0.10) * (0.35 + 0.65 * Math.sin(u * Math.PI)) * (1 - 有效立身);
      const 压平底 = Math.max(0, 1.0 - node.骨桥高 / (0.18 * k));

      const 头权 = Math.max(0, 1 - u * 3.8);
      const 尾权 = Math.max(0, (u - 0.7) / 0.3);
      const 压扁 = (头权 * 头压 + 尾权 * 尾压) * (1 - 有效立身);

      const 横系数 = 1.0 + 0.08 * 压平底 + 0.20 * 压扁 + 离心宽 - 纵拉 * 0.14 * (1 - 有效立身) - 垂压 * 0.16 + 击鼓 + 吐鼓 + 死亡滩;
      const 纵系数 = 1.0 - 0.08 * 压平底 - 0.18 * 压扁 - 离心扁 + 垂压 * 0.20 - 击鼓 * 0.48 + 吐鼓 * 0.85 - 死亡滩 * 0.74;

      node.缩放X = Math.max(0.72, Math.min(1.88, 脉动 * 横系数));
      node.缩放Y = Math.max(0.46, Math.min(1.56, 脉动 * 纵系数));

      const 地形高 = 是否腾空最终 ? 0 : 获取局部地面高度(node.计算X, node.计算Z, 环境);
      const 外倾 = Math.abs(this._节点离心倾角[i]);
      const 腹高 = Math.max(
        node.缩放Y * 0.74,
        Math.sin(外倾) * node.缩放X * 0.56 + Math.cos(外倾) * node.缩放Y * 0.74
      ) * node.基准半径 * (1 - 0.12 * 有效立身);
      const 腾空浮 = 是飞天
        ? 悬空基 + Math.sin(时间 * 9 + u * 3.8) * 0.14 * k
        : 是否腾空最终
          ? Math.sin(时间 * 9 + u * 3.6) * 0.08 * k
          : 0;

      node.计算Y = 地形高 + 腹高 + node.骨桥高 + 腾空浮;
    }

    if (this.漂移触点组[0]) {
      this.漂移触点组[0].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[骨数 - 3].骨桥高 < 0.34 * k;
    }
    if (this.漂移触点组[1]) {
      this.漂移触点组[1].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[1].骨桥高 < 0.18 * k;
    }

    // ---------------------------------------------------------
    // 3. 用平行基正交框架驱动二十四节脊柱四元数（立身大盘旋也绝不扭麻花、绝不万向锁翻转）
    // ---------------------------------------------------------
    const 基准节距 = (this.基准总长 * k) / Math.max(1, 骨数 - 1);
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const 前 = this.脊柱节点[Math.max(0, i - 1)];
      const 后 = this.脊柱节点[Math.min(骨数 - 1, i + 1)];

      this._切线.set(前.计算X - 后.计算X, 前.计算Y - 后.计算Y, 前.计算Z - 后.计算Z);
      const 跨距 = this._切线.length();
      if (跨距 < 1e-6) this._切线.set(0, 0, 1);
      else this._切线.divideScalar(跨距);

      const 实际节距 = i === 0 || i === 骨数 - 1 ? 跨距 : 跨距 * 0.5;
      const 缩放Z = Math.max(0.82, Math.min(1.22, 实际节距 / Math.max(1e-4, 基准节距)));

      // 直立脖子段把背部朝向后上方(-Z,+Y)，让大烂嘴、毒牙和凸眼正对着镜头方向(+Z)
      const 颈仰度 = Math.max(0, this._切线.y);
      this._希望上.set(0, Math.max(0.22, 1.0 - 颈仰度 * 0.72), -颈仰度 * 0.78).normalize();
      this._右轴.crossVectors(this._希望上, this._切线);
      if (this._右轴.lengthSq() < 1e-5) {
        this._右轴.set(1, 0, 0);
      } else {
        this._右轴.normalize();
      }
      this._真上.crossVectors(this._切线, this._右轴).normalize();

      _临时矩阵A.makeBasis(this._右轴, this._真上, this._切线);
      node.脊柱骨.position.set(node.计算X, node.计算Y, node.计算Z);
      node.脊柱骨.quaternion.setFromRotationMatrix(_临时矩阵A);

      if (有效立身 < 0.99) {
        const 节倾 = this.采样滞后转向(node.u * 头尾延迟) * (1 - 有效立身);
        _临时四元数.setFromAxisAngle(this._切线, -节倾 * 0.36);
        node.脊柱骨.quaternion.premultiply(_临时四元数);
      }

      node.肉肌骨.position.set(this._节点甩肉偏[i], 0, 0);
      node.肉肌骨.rotation.set(0, 0, this._节点离心倾角[i]);
      node.肉肌骨.scale.set(node.缩放X, node.缩放Y, 缩放Z);
    }

    // ---------------------------------------------------------
    // 4. 头部怪相联动（大嘴张合、黑口钳啃咬、大眼乱转、毒脓包呼吸与死亡瘪塌）
    // ---------------------------------------------------------
    const 活气 = 亡态 ? 1 - 亡态.倒 : 1;
    const 嚼 = Math.sin(时间 * (是嘲讽 ? 13 : 是攻击 ? 18 : 6.2) * 活) * 活气;
    const 入场吼 = 是复位 && 复相 >= 0.36 && 复相 <= 0.78 ? Math.sin(((复相 - 0.36) / 0.42) * Math.PI) : 0;
    if (this.左黑钳 && this.右黑钳) {
      const 咬角 =
        (0.14 + Math.max(0, 嚼) * (是嘲讽 || 是攻击 ? 0.44 : 0.20) + 0.48 * 吐喷 + 0.38 * 入场吼) * 活气 +
        (是死亡 && 亡态 ? 0.35 * 亡态.终倒 : 0);
      this.左黑钳.rotation.set(0.18 * 活气 + (是攻击 ? -0.35 * 攻出击 : 0) - 0.28 * 吐喷, -咬角, 0);
      this.右黑钳.rotation.set(0.18 * 活气 + (是攻击 ? -0.35 * 攻出击 : 0) - 0.28 * 吐喷, 咬角, 0);
    }
    if (this.大嘴圈) {
      const 吼 =
        是喷吐
          ? -0.18 * 吐蓄 + 0.62 * 吐喷
          : 是普攻 || 是侧攻
            ? 0.40 * 攻出击
            : 是复位
              ? 0.44 * 入场吼
              : 是嘲讽
                ? Math.max(0, Math.sin(时间 * 8)) * 0.26
                : Math.max(0, 嚼) * 0.16;
      this.大嘴圈.scale.set(1 + 吼 * 0.46, 1 + 吼 * 0.72 - (亡态 ? 0.35 * 亡态.终倒 : 0), 1);
    }
    for (let i = 0; i < this.口水串.length; i++) {
      const 水 = this.口水串[i];
      const 滴荡 = Math.sin(时间 * 5.2 + i * 1.8) * 0.16 * 活气;
      水.scale.set(0.92 + 0.25 * 吐喷, (1.0 + 滴荡 + 0.65 * 吐喷) * (亡态 ? 1 - 0.5 * 亡态.终倒 : 1), 0.92 + 0.25 * 吐喷);
    }
    if (this.左大眼 && this.右歪眼) {
      const 晕转 = (是打晕 || 是失控) ? Math.sin(时间 * 19) * 0.48 : 0;
      const 眼颤 = (Math.sin(时间 * 7.5) * 0.08 + 晕转) * 活气;
      this.左大眼.rotation.set(眼颤, Math.cos(时间 * 4.2) * 0.12 * 活气, 晕转);
      this.右歪眼.rotation.set(-眼颤, -Math.sin(时间 * 5.1) * 0.14 * 活气, -晕转);
      const 眼缩 = 亡态 ? 1 - 0.35 * 亡态.终倒 : 1 + 0.22 * 吐喷;
      this.左大眼.scale.setScalar(眼缩);
      this.右歪眼.scale.setScalar(眼缩);
    }
    this.眨眼计时 -= 安全增量;
    if (this.眨眼计时 < -0.14) this.眨眼计时 = 1.9 + Math.sin(动作时间流 * 2.1) * 0.7;
    const 闭眼度 = 是死亡 ? 1.0 : 重创.激活 ? 0.9 : this.眨眼计时 < 0 ? 1.0 : 0;
    const 睑角 = -0.98 + 闭眼度 * 1.15;
    for (const 睑 of this.眼睑组) {
      睑.rotation.x = 睑角;
    }

    const 毒亢 = 是喷吐 ? Math.max(吐蓄, 吐喷) : 0;
    if (this.眼珠材) {
      this.眼珠材.emissiveIntensity = (是吟唱 || 是喷吐 ? 1.85 + Math.sin(时间 * 9) * 0.55 + 0.4 * 毒亢 : 1.05) * (亡态 ? 1 - 0.85 * 亡态.终倒 : 1);
    }
    for (const 包 of this.背毒包列表) {
      const 鼓 = 1.0 + Math.sin(时间 * (是吟唱 || 是喷吐 ? 8.5 : 4.2) + 包.相位) * 0.18 * 活气 + 0.22 * 毒亢;
      const 瘪 = 亡态 ? 1 - 0.52 * 亡态.终倒 : 1;
      包.球.scale.set(1.1 * 鼓 * 瘪, 0.78 * 鼓 * 瘪 * (亡态 ? 1 - 0.35 * 亡态.终倒 : 1), 1.15 * 鼓 * 瘪);
      包.材.emissiveIntensity = (是吟唱 || 是喷吐 ? 1.35 + 0.7 * 毒亢 : 0.62) * (亡态 ? 1 - 0.88 * 亡态.终倒 : 1);
    }

    // ---------------------------------------------------------
    // 5. 冒泡粪坑、毒气泡与三只苍蝇联动（死亡后全部定格或拍扁静止）
    // ---------------------------------------------------------
    if (this.泥坑组) {
      const 显 = this.泥坑显;
      this.泥坑组.visible = 显 > 0.03;
      if (this.泥坑组.visible) {
        const 死溅大 = 亡态 ? 1.0 + 0.24 * 亡态.终倒 + 0.06 * 亡态.弹 : 1.0;
        const 钻坑扩 = 是复位 ? 0.42 + 0.58 * Math.min(1, 复相 / 0.55) + 0.22 * 入场吼 : 1.0;
        const 坑尺 = Math.max(0.03, 显 * 死溅大 * 钻坑扩);
        this.泥坑组.scale.set(坑尺, 1.0, 坑尺);

        if (this.泥波环) {
          const 波 = 1.0 + Math.sin(时间 * 3.8) * 0.06 * 活气 + 0.26 * 入场吼 + (亡态 ? 0.22 * 亡态.终倒 : 0);
          this.泥波环.scale.set(波, 波, 0.42);
        }

        for (const 泡 of this.毒气泡列表) {
          if (亡态) {
            // 死亡时从起始冒头位置顺滑瘪进泥里并定格不动，确保起帧不跳且静止判据全稳
            const 留 = 1 - 亡态.倒;
            const 环 = 泡.相位 % 1;
            const 胀 = 环 < 0.75 ? Math.sin((环 / 0.75) * Math.PI * 0.5) : Math.max(0.05, 1 - (环 - 0.75) / 0.25);
            泡.球.position.set(泡.基X, (0.03 + 环 * 0.14 * 留) * k, 泡.基Z);
            泡.球.scale.setScalar(泡.基尺 * (0.45 + 0.95 * 胀 * 留));
          } else {
            const 环 = (时间 * 泡.速 + 泡.相位) % 1;
            const 胀 = 环 < 0.75 ? Math.sin((环 / 0.75) * Math.PI * 0.5) : Math.max(0.05, 1 - (环 - 0.75) / 0.25);
            泡.球.position.set(泡.基X, (0.03 + 环 * 0.14) * k, 泡.基Z);
            泡.球.scale.setScalar(泡.基尺 * (0.45 + 0.95 * 胀));
          }
        }

        const 翅基相 = this.蝇翅相.步进(亡态 ? 0 : 38, 10, 安全增量);
        const 飞倍 = this.蝇角相.步进(亡态 ? 0 : 是吟唱 ? 1.7 : 1.0, 6, 安全增量);
        for (const 蝇 of this.苍蝇列表) {
          if (亡态) {
            const 坠 = 1 - 亡态.倒;
            const 角 = 飞倍 * 蝇.速 + 蝇.偏角;
            const 振高 = Math.sin(时间 * 4.5 + 蝇.偏角) * 0.16 * k * 坠;
            蝇.组.position.set(Math.cos(角) * 蝇.半径, 0.08 * k + (蝇.高基 - 0.08 * k) * 坠 + 振高, Math.sin(角) * 蝇.半径);
            蝇.组.rotation.set(0, -角, Math.PI * (1 - 坠) * 0.9);
            蝇.翅组.rotation.x = Math.sin(翅基相) * 0.45 * 坠;
          } else {
            const 角 = 飞倍 * 蝇.速 + 蝇.偏角;
            const 振高 = Math.sin(时间 * 4.5 + 蝇.偏角) * 0.16 * k;
            蝇.组.position.set(Math.cos(角) * 蝇.半径, 蝇.高基 + 振高, Math.sin(角) * 蝇.半径);
            蝇.组.rotation.set(0, -角, 0);
            蝇.翅组.rotation.x = Math.sin(翅基相 + 蝇.偏角) * 0.45;
          }
        }
      }
    }

    // ---------------------------------------------------------
    // 6. 氨气加速残影拖尾与预览喷屎块特效
    // ---------------------------------------------------------
    for (let i = 0; i < this.残影队列.length; i++) {
      const 影 = this.残影队列[i];
      if (影.存活时间 < 影.寿命) {
        影.存活时间 += 安全增量;
        const 比例 = 影.存活时间 / 影.寿命;
        if (比例 >= 1) {
          影.mesh.visible = false;
        } else {
          影.mesh.visible = true;
          影.世界坐标.addScaledVector(影.后移方向, (是大喷 ? 9.5 : 6.5) * 安全增量);
          this.模型组.worldToLocal(_临时向量.copy(影.世界坐标));
          影.mesh.position.copy(_临时向量);
          this.模型组.getWorldQuaternion(_临时模型四元数);
          影.mesh.quaternion.copy(_临时模型四元数).invert().multiply(影.世界四元数);
          影.材质.opacity = 影.初始透明度 * Math.pow(1 - 比例, 1.4);
        }
      }
    }

    if (加速中 && this.模型组.parent) {
      this.残影采样计时 += 安全增量;
      const 采样间隔 = 是大喷 ? 0.028 : 是双喷 ? 0.042 : 0.062;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 = this.残影队列.find((x) => x.存活时间 >= x.寿命) || this.残影队列[0];
        if (可用) {
          this.模型组.updateWorldMatrix(true, false);
          this.模型组.getWorldQuaternion(_临时模型四元数);
          _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数).normalize();
          for (let s = 0; s < 可用.节列表.length; s++) {
            const idx = Math.min(骨数 - 1, Math.round((s / (可用.节列表.length - 1)) * (骨数 - 1)));
            const src = this.脊柱节点[idx];
            可用.节列表[s].position.set(src.计算X + this._节点甩肉偏[idx], src.计算Y, src.计算Z);
            可用.节列表[s].scale.set(src.缩放X, src.缩放Y * 0.85, 1.0);
          }
          this.模型组.getWorldPosition(可用.世界坐标);
          可用.世界坐标.addScaledVector(_临时向量2, 0.30);
          可用.世界四元数.copy(_临时模型四元数);
          可用.后移方向.copy(_临时向量2);
          可用.材质.color.setHex(是大喷 ? 0xd9f99d : 0xa3e635);
          可用.初始透明度 = 是大喷 ? 0.38 : 是双喷 ? 0.30 : 0.20;
          可用.存活时间 = 0;
          可用.寿命 = 是大喷 ? 0.24 : 0.18;
        }
      }
    }

    const 头节 = this.脊柱节点[0];
    if (!环境 && 是喷吐 && 吐相01 >= 0.34 && 吐相01 <= 0.70 && 头节) {
      this.预览喷吐计时 += 安全增量;
      if (this.预览喷吐计时 >= 0.042) {
        this.预览喷吐计时 = 0;
        _临时向量3.set(0, 0.12, 1).applyQuaternion(头节.脊柱骨.quaternion).normalize();
        const 口X = 头节.计算X + _临时向量3.x * 0.26 * k;
        const 口Y = 头节.计算Y + 0.04 * k;
        const 口Z = 头节.计算Z + _临时向量3.z * 0.26 * k;
        const 射速 = 5.6 + Math.random() * 2.4;

        const 毒弹 = this.预览毒液池.find((d) => d.life <= 0) || this.预览毒液池[0];
        if (毒弹) {
          毒弹.x = 口X + (Math.random() - 0.5) * 0.14 * k;
          毒弹.y = 口Y;
          毒弹.z = 口Z;
          毒弹.vx = _临时向量3.x * 射速 + (Math.random() - 0.5) * 1.4;
          毒弹.vy = 1.6 + Math.random() * 1.8;
          毒弹.vz = Math.max(3.6, _临时向量3.z * 射速) + (Math.random() - 0.5) * 1.2;
          毒弹.maxLife = 0.68;
          毒弹.life = 毒弹.maxLife;
        }

        const 屎弹 = this.预览屎块池.find((s) => s.life <= 0) || this.预览屎块池[0];
        if (屎弹) {
          屎弹.x = 口X;
          屎弹.y = 口Y;
          屎弹.z = 口Z;
          屎弹.vx = _临时向量3.x * (射速 * 0.9) + (Math.random() - 0.5) * 1.8;
          屎弹.vy = 2.2 + Math.random() * 1.6;
          屎弹.vz = Math.max(3.2, _临时向量3.z * (射速 * 0.9));
          屎弹.rx = (Math.random() - 0.5) * 16;
          屎弹.ry = (Math.random() - 0.5) * 16;
          屎弹.maxLife = 0.62;
          屎弹.life = 屎弹.maxLife;
        }
      }
    }

    const 尾节 = this.脊柱节点[骨数 - 1];
    if (!环境 && (加速中 || 是冲线) && 尾节) {
      this.预览屎发射计时 += 安全增量;
      const 间隔 = 是冲线 ? 0.036 : 是大喷 ? 0.045 : 是双喷 ? 0.065 : 0.095;
      if (this.预览屎发射计时 >= 间隔) {
        this.预览屎发射计时 = 0;
        const 闲屎 = this.预览屎块池.find((s) => s.life <= 0) || this.预览屎块池[0];
        _临时向量3.set(0, 0, -1).applyQuaternion(尾节.脊柱骨.quaternion).normalize();
        const 尾后X = _临时向量3.x;
        const 尾后Z = _临时向量3.z;
        if (是冲线) {
          闲屎.x = 尾节.计算X + (Math.random() - 0.5) * 0.16 * k;
          闲屎.y = 尾节.计算Y + 0.14 * k;
          闲屎.z = 尾节.计算Z + (Math.random() - 0.5) * 0.16 * k;
          闲屎.vx = (Math.random() - 0.5) * 2.8 + 尾后X * 1.2;
          闲屎.vy = 8.4 + Math.random() * 4.0;
          闲屎.vz = (Math.random() - 0.5) * 2.8 + 尾后Z * 1.2;
          闲屎.maxLife = 0.92;
        } else {
          const 射速 = (是大喷 ? 9.0 : 是双喷 ? 7.2 : 5.4) + Math.random() * 2.2;
          闲屎.x = 尾节.计算X + 尾后X * 0.15 * k;
          闲屎.y = 尾节.计算Y + 0.05 * k;
          闲屎.z = 尾节.计算Z + 尾后Z * 0.15 * k;
          闲屎.vx = 尾后X * 射速 + (Math.random() - 0.5) * 2.0;
          闲屎.vy = 1.6 + Math.random() * 2.0;
          闲屎.vz = 尾后Z * 射速 + (Math.random() - 0.5) * 2.0;
          闲屎.maxLife = 0.48;
        }
        闲屎.rx = (Math.random() - 0.5) * 14;
        闲屎.ry = (Math.random() - 0.5) * 14;
        闲屎.life = 闲屎.maxLife;
      }
    }

    for (const s of this.预览屎块池) {
      if (s.life > 0 && !环境) {
        s.life -= 安全增量;
        s.vy -= 14 * 安全增量;
        s.x += s.vx * 安全增量;
        s.y += s.vy * 安全增量;
        s.z += s.vz * 安全增量;
        if (s.y < 0.06 * k) {
          s.y = 0.06 * k;
          s.vy = Math.abs(s.vy) * 0.15;
          s.vx *= 0.6;
          s.vz *= 0.6;
        }
        const 比例 = Math.max(0, s.life / s.maxLife);
        s.mesh.visible = s.life > 0;
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.x += s.rx * 安全增量;
        s.mesh.rotation.y += s.ry * 安全增量;
        const 扁 = s.y <= 0.07 * k ? 1.45 : 1.0;
        const 压 = s.y <= 0.07 * k ? 0.55 : 1.0;
        s.mesh.scale.set(比例 * 扁, 比例 * 压, 比例 * 扁);
      } else {
        s.life = 0;
        s.mesh.visible = false;
      }
    }

    for (const d of this.预览毒液池) {
      if (d.life > 0 && !环境) {
        d.life -= 安全增量;
        d.vy -= 13 * 安全增量;
        d.x += d.vx * 安全增量;
        d.y += d.vy * 安全增量;
        d.z += d.vz * 安全增量;
        if (d.y < 0.05 * k) {
          d.y = 0.05 * k;
          d.vy = Math.abs(d.vy) * 0.12;
          d.vx *= 0.5;
          d.vz *= 0.5;
        }
        const 比例 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        const 扁 = d.y <= 0.06 * k ? 1.7 : 1.0;
        const 压 = d.y <= 0.06 * k ? 0.38 : 1.0;
        d.mesh.scale.set(比例 * 扁, 比例 * 压, 比例 * 扁);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 3. 熔岩油桶怪（全面升级：彩绘警示铁桶 + 可掀顶盖 + 胸炉核心 + 双段铁臂火拳 + 开盖火山特殊攻击）
// ==========================================
interface 油桶纹理套装 {
  桶漆图: THREE.CanvasTexture;
  桶凹凸图: THREE.CanvasTexture;
  岩浆图: THREE.CanvasTexture;
}

let 缓存油桶纹理: 油桶纹理套装 | null = null;

function 获取油桶纹理套装(): 油桶纹理套装 {
  if (缓存油桶纹理) return 缓存油桶纹理;
  const rand = 狂蛆伪随机(78901);

  // 1. 铁桶漆面图：暗红工业铁皮 + 黑黄警示斜条 + 焦黑烟渍 + 熔岩裂纹
  const 漆画 = document.createElement('canvas');
  漆画.width = 512;
  漆画.height = 512;
  const ctx = 漆画.getContext('2d')!;

  const 凹凸画 = document.createElement('canvas');
  凹凸画.width = 512;
  凹凸画.height = 512;
  const bCtx = 凹凸画.getContext('2d')!;

  const 底渐 = ctx.createLinearGradient(0, 0, 0, 512);
  底渐.addColorStop(0.0, '#7f1d1d');
  底渐.addColorStop(0.22, '#b91c1c');
  底渐.addColorStop(0.50, '#dc2626');
  底渐.addColorStop(0.80, '#991b1b');
  底渐.addColorStop(1.0, '#450a0a');
  ctx.fillStyle = 底渐;
  ctx.fillRect(0, 0, 512, 512);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // 中腰黑黄警示斜纹带
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 212, 512, 68);
  ctx.clip();
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 212, 512, 68);
  ctx.fillStyle = '#18181b';
  for (let x = -128; x < 640; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 212);
    ctx.lineTo(x + 24, 212);
    ctx.lineTo(x - 14, 280);
    ctx.lineTo(x - 38, 280);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 警示带上下黑框与凹凸压筋
  ctx.fillStyle = '#27272a';
  ctx.fillRect(0, 206, 512, 8);
  ctx.fillRect(0, 278, 512, 8);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 204, 512, 10);
  bCtx.fillRect(0, 278, 512, 10);

  // 垂直焊缝与铆钉
  ctx.fillStyle = 'rgba(24, 24, 27, 0.55)';
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(502, 0, 10, 512);
  for (let y = 24; y < 500; y += 36) {
    for (const rx of [16, 496]) {
      ctx.fillStyle = '#3f3f46';
      ctx.beginPath();
      ctx.arc(rx, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#e5e5e5';
      bCtx.beginPath();
      bCtx.arc(rx, y, 4.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // 烧焦烟熏与掉漆斑驳
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 4 + rand() * 16;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(24, 24, 27, 0.26)' : 'rgba(69, 10, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.3, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 底部爬升的炙热熔岩裂纹
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    let cx = 30 + i * 54;
    let cy = 490;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 28;
      cy -= 18 + rand() * 22;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // 2. 沸腾岩浆与黑曜焦壳纹理
  const 浆画 = document.createElement('canvas');
  浆画.width = 256;
  浆画.height = 256;
  const mCtx = 浆画.getContext('2d')!;
  const 浆底 = mCtx.createRadialGradient(128, 128, 12, 128, 128, 130);
  浆底.addColorStop(0.0, '#fef08a');
  浆底.addColorStop(0.45, '#fb923c');
  浆底.addColorStop(0.82, '#ea580c');
  浆底.addColorStop(1.0, '#7c2d12');
  mCtx.fillStyle = 浆底;
  mCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const pr = 5 + rand() * 14;
    mCtx.fillStyle = i % 2 === 0 ? 'rgba(69, 10, 10, 0.52)' : 'rgba(254, 249, 195, 0.45)';
    mCtx.beginPath();
    mCtx.ellipse(px, py, pr * 1.2, pr * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    mCtx.fill();
  }

  const 设图 = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存油桶纹理 = {
    桶漆图: 设图(漆画, true),
    桶凹凸图: 设图(凹凸画, false),
    岩浆图: 设图(浆画, true),
  };
  return 缓存油桶纹理;
}

export class 熔岩油桶怪模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 躯干枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 铁颚枢 = new THREE.Group();
  private 桶盖枢 = new THREE.Group();
  private 熔岩顶枢 = new THREE.Group();
  private 压力表针 = new THREE.Mesh();
  private 侧面手轮 = new THREE.Group();
  private 岩浆泡列表: { 球: THREE.Mesh; 基Y: number; 相位: number; 基尺: number }[] = [];
  private 排气管口列表: THREE.Mesh[] = [];

  private 左肩枢 = new THREE.Group();
  private 左肘枢 = new THREE.Group();
  private 右肩枢 = new THREE.Group();
  private 右肘枢 = new THREE.Group();
  private 左髋枢 = new THREE.Group();
  private 左膝枢 = new THREE.Group();
  private 左踝枢 = new THREE.Group();
  private 右髋枢 = new THREE.Group();
  private 右膝枢 = new THREE.Group();
  private 右踝枢 = new THREE.Group();

  private 熔岩核材: THREE.MeshStandardMaterial | null = null;
  private 火眼材: THREE.MeshStandardMaterial | null = null;
  private 尾气挂点 = new THREE.Object3D();

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 喷旺平滑 = 0;
  private 盖弹簧 = new 二阶惯性弹簧(-0.14, 165, 11);
  private 颚弹簧 = new 二阶惯性弹簧(0.06, 180, 12);
  private 体缩平 = new 平滑体积缩放();
  private 惯性 = new 角色惯性器();
  private 预览喷射计时 = 0;
  private 预览熔岩弹池: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }[] = [];

  private 姿态态 = {
    已初始化: false,
    躯Y: 0,
    躯Z: 0,
    躯旋X: 0,
    躯旋Y: 0,
    躯旋Z: 0,
    头旋X: 0,
    头旋Y: 0,
    颚旋X: 0,
    盖旋X: -0.18,
    左肩X: 0,
    左肩Z: -0.22,
    左肘X: -0.42,
    右肩X: 0,
    右肩Z: 0.22,
    右肘X: -0.42,
    左髋X: -0.10,
    左髋Z: -0.06,
    左膝X: 0.20,
    左踝X: -0.10,
    右髋X: -0.10,
    右髋Z: 0.06,
    右膝X: 0.20,
    右踝X: -0.10,
  };

  constructor() {
    super('npc_lava_barrel', '熔岩油桶怪', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 2.35 * k;
  }

  构建() {
    this.模型组.clear();
    this.岩浆泡列表 = [];
    this.排气管口列表 = [];
    this.预览熔岩弹池 = [];
    this.姿态态.已初始化 = false;
    this.喷旺平滑 = 0;
    this.盖弹簧.重置(-0.14);
    this.颚弹簧.重置(0.06);
    this.体缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const 纹 = 获取油桶纹理套装();

    const 桶漆材 = new THREE.MeshStandardMaterial({
      map: 纹.桶漆图,
      bumpMap: 纹.桶凹凸图,
      bumpScale: 0.03 * k,
      roughness: 0.42,
      metalness: 0.58,
    });
    const 铸铁材 = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.52,
      metalness: 0.78,
    });
    const 钢边材 = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.34,
      metalness: 0.85,
    });
    const 黄警示材 = 光滑着色(0xeab308);

    this.熔岩核材 = new THREE.MeshStandardMaterial({
      map: 纹.岩浆图,
      color: 0xff7828,
      emissive: 0xf97316,
      emissiveIntensity: 1.15,
      roughness: 0.26,
    });
    this.火眼材 = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfacc15,
      emissiveIntensity: 1.6,
      roughness: 0.14,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '熔岩油桶怪总枢';
    this.模型组.add(this.总枢);

    this.躯干枢 = new THREE.Group();
    this.躯干枢.position.set(0, 1.16 * k, 0);
    this.总枢.add(this.躯干枢);

    // 1. 工业油桶主罐（中间微鼓、双滚边箍、防撞加强筋与铆钉）
    const 桶轮廓 = [
      new THREE.Vector2(0.0, -0.62 * k),
      new THREE.Vector2(0.60 * k, -0.62 * k),
      new THREE.Vector2(0.65 * k, -0.56 * k),
      new THREE.Vector2(0.63 * k, -0.24 * k),
      new THREE.Vector2(0.67 * k, 0.0),
      new THREE.Vector2(0.63 * k, 0.24 * k),
      new THREE.Vector2(0.65 * k, 0.56 * k),
      new THREE.Vector2(0.60 * k, 0.62 * k),
      new THREE.Vector2(0.50 * k, 0.62 * k),
      new THREE.Vector2(0.50 * k, 0.44 * k),
      new THREE.Vector2(0.0, 0.44 * k),
    ];
    const 桶罐 = new THREE.Mesh(new THREE.LatheGeometry(桶轮廓, 24), 桶漆材);
    桶罐.castShadow = true;
    桶罐.receiveShadow = true;
    this.躯干枢.add(桶罐);

    // 桶壁黑铁箍与一圈金属铆钉
    for (const ry of [-0.54, -0.22, 0.22, 0.54]) {
      const 箍 = new THREE.Mesh(new THREE.TorusGeometry(0.645 * k, 0.042 * k, 8, 24), 铸铁材);
      箍.rotation.x = Math.PI / 2;
      箍.position.y = ry * k;
      this.躯干枢.add(箍);
      if (ry === -0.54 || ry === 0.54) {
        for (let r = 0; r < 10; r++) {
          const a = (r / 10) * Math.PI * 2;
          const 铆钉 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 6, 6), 钢边材);
          铆钉.position.set(Math.cos(a) * 0.67 * k, ry * k, Math.sin(a) * 0.67 * k);
          this.躯干枢.add(铆钉);
        }
      }
    }

    // 胸口圆角厚框熔炉核与锻铁格栅 + 侧压力表与阀门手轮
    const 炉框 = new THREE.Mesh(
      创建圆角方体几何(0.56 * k, 0.38 * k, 0.14 * k, 0.048 * k, 5, 3),
      铸铁材
    );
    炉框.position.set(0, -0.16 * k, 0.60 * k);
    炉框.castShadow = true;
    this.躯干枢.add(炉框);
    const 炉火芯 = new THREE.Mesh(
      创建圆角方体几何(0.43 * k, 0.25 * k, 0.08 * k, 0.03 * k, 4, 2),
      this.熔岩核材
    );
    炉火芯.position.set(0, -0.16 * k, 0.64 * k);
    this.躯干枢.add(炉火芯);
    for (const gx of [-0.14, 0, 0.14]) {
      const 铁栅 = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.020 * k, 0.25 * k, 4, 8),
        钢边材
      );
      铁栅.position.set(gx * k, -0.16 * k, 0.68 * k);
      this.躯干枢.add(铁栅);
    }

    // 侧方工业压力表与红色阀门手轮
    const 表座 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.12 * k, 0.06 * k, 14), 钢边材);
    表座.rotation.z = Math.PI / 2;
    表座.position.set(-0.66 * k, -0.04 * k, 0.16 * k);
    const 表盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.088 * k, 0.088 * k, 0.02 * k, 14), 光滑着色(0xfef3c7));
    表盘.rotation.z = Math.PI / 2;
    表盘.position.set(-0.685 * k, -0.04 * k, 0.16 * k);
    this.压力表针 = new THREE.Mesh(
      创建圆角方体几何(0.014 * k, 0.072 * k, 0.016 * k, 0.004 * k, 3, 1),
      光滑着色(0xdc2626)
    );
    this.压力表针.position.set(-0.70 * k, -0.04 * k, 0.16 * k);
    this.躯干枢.add(表座, 表盘, this.压力表针);

    this.侧面手轮 = new THREE.Group();
    this.侧面手轮.position.set(0.68 * k, -0.04 * k, 0.16 * k);
    const 轮轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 0.10 * k, 10), 钢边材);
    轮轴.rotation.z = Math.PI / 2;
    const 轮圈 = new THREE.Mesh(new THREE.TorusGeometry(0.105 * k, 0.022 * k, 8, 18), 黄警示材);
    轮圈.rotation.y = Math.PI / 2;
    轮圈.position.x = 0.04 * k;
    const 轮辐1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.20 * k, 6), 黄警示材);
    轮辐1.position.x = 0.04 * k;
    const 轮辐2 = 轮辐1.clone();
    轮辐2.rotation.x = Math.PI / 2;
    this.侧面手轮.add(轮轴, 轮圈, 轮辐1, 轮辐2);
    this.躯干枢.add(this.侧面手轮);

    // 背后双肩弯肘锻铁排气管
    for (const sx of [-1, 1]) {
      const 烟囱组 = new THREE.Group();
      烟囱组.position.set(sx * 0.42 * k, 0.28 * k, -0.48 * k);
      const 弯烟管 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.08 * k, 0.18 * k, -0.14 * k),
            new THREE.Vector3(sx * 0.14 * k, 0.44 * k, -0.12 * k),
            new THREE.Vector3(sx * 0.18 * k, 0.62 * k, -0.22 * k),
          ],
          0.095 * k,
          0.082 * k,
          14,
          10
        ),
        铸铁材
      );
      弯烟管.castShadow = true;
      const 管帽 = new THREE.Mesh(new THREE.TorusGeometry(0.088 * k, 0.024 * k, 8, 14), 钢边材);
      管帽.rotation.x = Math.PI / 2 - 0.36;
      管帽.position.set(sx * 0.18 * k, 0.62 * k, -0.22 * k);
      const 口火 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 10, 8), this.熔岩核材);
      口火.position.set(sx * 0.18 * k, 0.61 * k, -0.22 * k);
      口火.scale.set(1, 0.68, 1);
      烟囱组.add(弯烟管, 管帽, 口火);
      this.躯干枢.add(烟囱组);
      this.排气管口列表.push(口火);
    }

    // 2. 桶顶沸腾岩浆冠与鼓泡
    this.熔岩顶枢 = new THREE.Group();
    this.熔岩顶枢.position.set(0, 0.52 * k, 0);
    this.躯干枢.add(this.熔岩顶枢);
    const 浆池 = new THREE.Mesh(new THREE.SphereGeometry(0.52 * k, 18, 12), this.熔岩核材);
    浆池.scale.set(1, 0.42, 1);
    this.熔岩顶枢.add(浆池);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const rr = (i === 0 ? 0.06 : 0.28) * k;
      const 基尺 = (0.11 + (i % 3) * 0.035) * k;
      const 泡 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), this.熔岩核材);
      泡.position.set(Math.cos(a) * rr, 0.14 * k, Math.sin(a) * rr);
      泡.scale.setScalar(基尺);
      this.熔岩顶枢.add(泡);
      this.岩浆泡列表.push({ 球: 泡, 基Y: 0.14 * k, 相位: i * 1.15, 基尺 });
    }

    // 3. 可掀开的后铰链圆铁桶盖（圆角警示梁 + 双重铰链锁扣）
    this.桶盖枢 = new THREE.Group();
    this.桶盖枢.name = '桶盖枢';
    this.桶盖枢.position.set(0, 0.64 * k, -0.58 * k);
    const 盖盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * k, 0.63 * k, 0.075 * k, 24), 桶漆材);
    盖盘.position.set(0, 0.04 * k, 0.58 * k);
    盖盘.castShadow = true;
    const 盖环 = new THREE.Mesh(new THREE.TorusGeometry(0.60 * k, 0.042 * k, 10, 24), 铸铁材);
    盖环.rotation.x = Math.PI / 2;
    盖环.position.set(0, 0.05 * k, 0.58 * k);
    const 盖加强条 = new THREE.Mesh(
      创建圆角方体几何(0.96 * k, 0.065 * k, 0.13 * k, 0.025 * k, 4, 2),
      黄警示材
    );
    盖加强条.position.set(0, 0.08 * k, 0.58 * k);
    const 拧口盖 = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * k, 0.10 * k, 0.06 * k, 12), 钢边材);
    拧口盖.position.set(0.24 * k, 0.09 * k, 0.78 * k);
    const 盖铰链 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.045 * k, 0.28 * k, 10), 钢边材);
    盖铰链.rotation.z = Math.PI / 2;
    盖铰链.position.set(0, 0.03 * k, 0.01 * k);
    this.桶盖枢.add(盖盘, 盖环, 盖加强条, 拧口盖, 盖铰链);
    this.躯干枢.add(this.桶盖枢);

    // 4. 怒目铁面与可张合锯齿炉颚
    this.头枢 = new THREE.Group();
    this.头枢.position.set(0, 0.24 * k, 0.58 * k);
    this.躯干枢.add(this.头枢);

    const 面甲框 = new THREE.Mesh(
      创建圆角方体几何(0.66 * k, 0.28 * k, 0.16 * k, 0.05 * k, 5, 3),
      铸铁材
    );
    面甲框.position.set(0, 0.04 * k, 0.02 * k);
    面甲框.castShadow = true;
    this.头枢.add(面甲框);

    for (const sx of [-1, 1]) {
      const 眼窝 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * k, 12, 10), this.火眼材);
      眼窝.scale.set(1.15, 0.78, 0.6);
      眼窝.position.set(sx * 0.17 * k, 0.05 * k, 0.09 * k);
      const 铁眉 = new THREE.Mesh(
        创建圆角方体几何(0.25 * k, 0.072 * k, 0.09 * k, 0.026 * k, 4, 2),
        钢边材
      );
      铁眉.position.set(sx * 0.17 * k, 0.14 * k, 0.11 * k);
      铁眉.rotation.z = sx * -0.26;
      this.头枢.add(眼窝, 铁眉);
    }

    this.铁颚枢 = new THREE.Group();
    this.铁颚枢.position.set(0, -0.09 * k, 0.02 * k);
    const 下颚框 = new THREE.Mesh(
      创建圆角方体几何(0.49 * k, 0.12 * k, 0.18 * k, 0.04 * k, 4, 2),
      铸铁材
    );
    下颚框.position.set(0, -0.04 * k, 0.06 * k);
    this.铁颚枢.add(下颚框);
    for (let t = -2; t <= 2; t++) {
      const 侧 = Math.abs(t) === 2;
      const 铁牙 = new THREE.Mesh(
        new THREE.ConeGeometry((侧 ? 0.042 : 0.032) * k, (侧 ? 0.11 : 0.08) * k, 6),
        钢边材
      );
      铁牙.position.set(t * 0.085 * k, 0.035 * k, 0.11 * k);
      this.铁颚枢.add(铁牙);
    }
    this.头枢.add(this.铁颚枢);

    // 5. 两段式重装熔岩双臂（铆钉护肩 + 活塞上臂 + 重铁护腕 + 四指块状火石巨拳）
    const 建熔岩臂 = (侧: number, 肩枢: THREE.Group, 肘枢: THREE.Group) => {
      肩枢.position.set(侧 * 0.72 * k, 0.26 * k, 0);
      this.躯干枢.add(肩枢);

      const 护肩 = new THREE.Mesh(
        new THREE.SphereGeometry(0.25 * k, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        桶漆材
      );
      护肩.rotation.z = -侧 * 0.45;
      护肩.position.set(侧 * 0.04 * k, 0.04 * k, 0);
      护肩.castShadow = true;
      const 护肩钉 = new THREE.Mesh(new THREE.ConeGeometry(0.055 * k, 0.12 * k, 8), 钢边材);
      护肩钉.rotation.z = -侧 * 0.65;
      护肩钉.position.set(侧 * 0.18 * k, 0.16 * k, 0);
      const 上臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.125 * k, 0.36 * k, 12), 铸铁材);
      上臂.position.set(侧 * 0.04 * k, -0.18 * k, 0);
      肩枢.add(护肩, 护肩钉, 上臂);

      肘枢.position.set(侧 * 0.04 * k, -0.36 * k, 0);
      肩枢.add(肘枢);

      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 12, 10), 钢边材);
      const 护腕 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.14 * k, 0.28 * k, 12), 铸铁材);
      护腕.position.set(0, -0.15 * k, 0);
      const 火石拳 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 * k, 1), this.熔岩核材!);
      火石拳.position.set(0, -0.36 * k, 0.02 * k);
      火石拳.scale.set(1.06, 0.96, 1.14);
      火石拳.castShadow = true;
      肘枢.add(肘球, 护腕, 火石拳);

      for (let f = -1; f <= 1; f++) {
        const 指节 = new THREE.Mesh(
          创建圆角方体几何(0.078 * k, 0.115 * k, 0.098 * k, 0.026 * k, 4, 2),
          this.熔岩核材!
        );
        指节.position.set(f * 0.08 * k, -0.46 * k, 0.08 * k);
        肘枢.add(指节);
      }
      const 拇指 = new THREE.Mesh(
        创建圆角方体几何(0.078 * k, 0.105 * k, 0.088 * k, 0.024 * k, 4, 2),
        铸铁材
      );
      拇指.position.set(-侧 * 0.14 * k, -0.36 * k, 0.14 * k);
      肘枢.add(拇指);
    };

    this.左肩枢 = new THREE.Group();
    this.左肘枢 = new THREE.Group();
    this.右肩枢 = new THREE.Group();
    this.右肘枢 = new THREE.Group();
    建熔岩臂(-1, this.左肩枢, this.左肘枢);
    建熔岩臂(1, this.右肩枢, this.右肘枢);

    // 6. 两段式粗壮短腿与圆角重铁靴（脚底精确踩在 y = 0）
    const 建铁腿 = (侧: number, 髋枢: THREE.Group, 膝枢: THREE.Group, 踝枢: THREE.Group) => {
      髋枢.position.set(侧 * 0.34 * k, 0.56 * k, 0);
      this.总枢.add(髋枢);
      const 髋球 = new THREE.Mesh(new THREE.SphereGeometry(0.15 * k, 12, 10), 钢边材);
      const 大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.155 * k, 0.145 * k, 0.28 * k, 12), 铸铁材);
      大腿.position.y = -0.14 * k;
      髋枢.add(髋球, 大腿);

      膝枢.position.set(0, -0.28 * k, 0);
      髋枢.add(膝枢);
      const 护膝 = new THREE.Mesh(
        创建圆角方体几何(0.24 * k, 0.155 * k, 0.14 * k, 0.045 * k, 4, 2),
        桶漆材
      );
      护膝.position.set(0, 0, 0.11 * k);
      const 小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.175 * k, 0.20 * k, 12), 铸铁材);
      小腿.position.y = -0.10 * k;
      膝枢.add(护膝, 小腿);

      踝枢.position.set(0, -0.20 * k, 0);
      膝枢.add(踝枢);
      const 铁靴 = new THREE.Mesh(
        创建圆角方体几何(0.32 * k, 0.125 * k, 0.42 * k, 0.048 * k, 5, 3),
        铸铁材
      );
      铁靴.position.set(0, -0.02 * k, 0.06 * k);
      铁靴.castShadow = true;
      铁靴.receiveShadow = true;
      const 靴头箍 = new THREE.Mesh(
        创建圆角方体几何(0.34 * k, 0.084 * k, 0.125 * k, 0.032 * k, 4, 2),
        黄警示材
      );
      靴头箍.position.set(0, -0.02 * k, 0.24 * k);
      踝枢.add(铁靴, 靴头箍);
    };

    this.左髋枢 = new THREE.Group();
    this.左膝枢 = new THREE.Group();
    this.左踝枢 = new THREE.Group();
    this.右髋枢 = new THREE.Group();
    this.右膝枢 = new THREE.Group();
    this.右踝枢 = new THREE.Group();
    建铁腿(-1, this.左髋枢, this.左膝枢, this.左踝枢);
    建铁腿(1, this.右髋枢, this.右膝枢, this.右踝枢);

    // 7. 尾气挂点与非导出熔岩炮弹预览池
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.36 * k, -0.62 * k);
    this.躯干枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    const 火球几 = new THREE.DodecahedronGeometry(0.14 * k, 0);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(火球几, this.熔岩核材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览熔岩弹池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.72,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.2 : 是加速 ? 9.6 : 7.6) * 活 : 2.0;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-8 * dt));
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.82) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    let 目躯Y = 0;
    let 目躯Z = 0;
    let 目躯旋X = 0.04;
    let 目躯旋Y = 0;
    let 目躯旋Z = -惯.有效侧偏 * 0.20;
    let 目头旋X = 0;
    let 目头旋Y = 0;
    let 目颚旋X = 0.06;
    let 目盖旋X = -0.14 + Math.sin(t * 5.5) * 0.04;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    let 目左肩X = 0.08;
    let 目左肩Z = -0.24;
    let 目左肘X = -0.45;
    let 目右肩X = 0.08;
    let 目右肩Z = 0.24;
    let 目右肘X = -0.45;

    let 目左髋X = -0.14;
    let 目左髋Z = -0.06;
    let 目左膝X = 0.28;
    let 目左踝X = -0.14;
    let 目右髋X = -0.14;
    let 目右髋Z = 0.06;
    let 目右膝X = 0.28;
    let 目右踝X = -0.14;

    if (是死亡) {
      const d = 亡态.终倒;
      目躯Y = (-0.10 * 亡态.蓄 - 0.62 * d + 0.07 * 亡态.弹) * k;
      目躯Z = -0.18 * d * k;
      目躯旋X = 0.16 * 亡态.蓄 - 1.48 * d;
      目躯旋Z = 0.24 * d;
      目盖旋X = -0.14 - 0.88 * d;
      目颚旋X = 0.42 * d;
      目左肩X = -0.45 * 亡态.蓄 + 0.15 * d;
      目右肩X = -0.45 * 亡态.蓄 + 0.15 * d;
      目左肩Z = -0.24 - 0.85 * d;
      目右肩Z = 0.24 + 0.85 * d;
      目左髋X = -0.14 - 0.52 * 亡态.蓄 - 0.72 * d;
      目右髋X = -0.14 - 0.52 * 亡态.蓄 - 0.55 * d;
      目左膝X = 0.28 + 0.90 * 亡态.蓄 + 0.45 * d;
      目右膝X = 0.28 + 0.90 * 亡态.蓄 + 0.25 * d;
    } else if (是复活) {
      if (复相 < 0.36) {
        const 落 = Math.pow(1 - 复相 / 0.36, 2);
        目躯Y = 1.95 * 落 * k;
        目盖旋X = -0.82 * 落 - 0.18;
        目左肩X = -1.25 * 落;
        目右肩X = -1.25 * 落;
        目左肩Z = -0.68 * 落 - 0.24;
        目右肩Z = 0.68 * 落 + 0.24;
        目左髋X = -0.36 * 落 - 0.14;
        目右髋X = -0.36 * 落 - 0.14;
        目左膝X = 0.72 * 落 + 0.28;
        目右膝X = 0.72 * 落 + 0.28;
      } else if (复相 < 0.58) {
        const 压 = Math.sin(((复相 - 0.36) / 0.22) * Math.PI);
        目躯Y = -0.18 * 压 * k;
        目躯旋X = 0.20 * 压;
        缩X = 1 + 0.24 * 压;
        缩Y = 1 - 0.26 * 压;
        缩Z = 1 + 0.24 * 压;
        目盖旋X = -0.18 - 0.55 * 压;
        目左肩X = -0.45 * 压;
        目右肩X = -0.45 * 压;
        目左髋X = -0.14 - 0.48 * 压;
        目右髋X = -0.14 - 0.48 * 压;
        目左膝X = 0.28 + 0.92 * 压;
        目右膝X = 0.28 + 0.92 * 压;
      } else {
        const q = (复相 - 0.58) / 0.42;
        const 吼 = Math.sin(q * Math.PI);
        目躯Y = 0.24 * 吼 * k;
        目躯旋X = -0.18 * 吼;
        目盖旋X = -0.14 - 1.05 * 吼;
        目颚旋X = 0.55 * 吼;
        目左肩X = -2.05 * 吼;
        目右肩X = -2.05 * 吼;
        目左肩Z = -0.24 - 0.45 * 吼;
        目右肩Z = 0.24 + 0.45 * 吼;
        目左肘X = -0.45 - 0.35 * 吼;
        目右肘X = -0.45 - 0.35 * 吼;
      }
      目左踝X = -(目躯旋X * 0.3 + 目左髋X + 目左膝X);
      目右踝X = -(目躯旋X * 0.3 + 目右髋X + 目右膝X);
    } else if (是特攻) {
      // 特殊攻击：蹲下捂桶憋压颤抖 -> 猛仰掀盖火山大喷发 -> 扣盖抖肩收势
      const 憋 = 特相 < 0.34 ? Math.sin((特相 / 0.34) * Math.PI * 0.5) : 0;
      const 喷 = 特相 >= 0.34 && 特相 < 0.74 ? Math.sin(((特相 - 0.34) / 0.40) * Math.PI) : 0;
      const 收 = 特相 >= 0.74 ? Math.sin(((特相 - 0.74) / 0.26) * Math.PI) : 0;
      目躯Y = (-0.22 * 憋 + 0.16 * 喷 - 0.06 * 收) * k;
      目躯Z = (-0.10 * 憋 + 0.14 * 喷) * k;
      目躯旋X = 0.22 * 憋 - 0.32 * 喷 + 0.12 * 收;
      目躯旋Z += Math.sin(t * 48) * 0.08 * 憋;
      缩X = 1 + 0.16 * 憋 - 0.06 * 喷;
      缩Y = 1 - 0.18 * 憋 + 0.16 * 喷;
      缩Z = 1 + 0.16 * 憋 - 0.06 * 喷;
      目盖旋X = -0.12 - 0.28 * 憋 * Math.abs(Math.sin(t * 28)) - 1.24 * 喷 - 0.22 * 收;
      目颚旋X = 0.08 + 0.62 * 喷;
      目头旋X = 0.18 * 憋 - 0.28 * 喷;
      目左肩X = -0.55 * 憋 - 1.45 * 喷;
      目右肩X = -0.55 * 憋 - 1.45 * 喷;
      目左肩Z = 0.18 * 憋 - 0.78 * 喷 - 0.24;
      目右肩Z = -0.18 * 憋 + 0.78 * 喷 + 0.24;
      目左肘X = -1.25 * 憋 - 0.35 * 喷;
      目右肘X = -1.25 * 憋 - 0.35 * 喷;
      目左髋X = -0.14 - 0.52 * 憋 + 0.10 * 喷;
      目右髋X = -0.14 - 0.52 * 憋 + 0.10 * 喷;
      目左膝X = 0.28 + 0.95 * 憋 - 0.14 * 喷;
      目右膝X = 0.28 + 0.95 * 憋 - 0.14 * 喷;
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是攻) {
      // 高张力单刺拳：拧腰蓄力戒备 -> 暴发蹬腿直刺震定 -> 回防收拳
      const 攻相 = (t % 0.68) / 0.68;
      let 蓄 = 0;
      let 刺 = 0;
      if (攻相 < 0.30) {
        蓄 = Math.pow(Math.sin((攻相 / 0.30) * Math.PI * 0.5), 1.3);
      } else if (攻相 < 0.43) {
        const p = (攻相 - 0.30) / 0.13;
        刺 = 1 - Math.pow(1 - p, 3);
        蓄 = Math.max(0, 1 - p * 3.2);
      } else if (攻相 < 0.56) {
        const h = (攻相 - 0.43) / 0.13;
        刺 = 1 - h * 0.12;
      } else {
        const r = (攻相 - 0.56) / 0.44;
        刺 = 0.88 * Math.pow(1 - r, 2.2);
      }
      const 震 = 攻相 >= 0.40 && 攻相 < 0.56 ? Math.sin(t * 78) * 0.035 : 0;
      // 单刺拳：左攻击出左拳(+1)，普通攻击/右攻击统一出右拳(-1)
      const 侧 = 是左攻 ? 1 : -1;

      目躯Y = (-0.09 * 蓄 - 0.02 * 刺) * k;
      目躯Z = (-0.18 * 蓄 + 0.52 * 刺) * k;
      目躯旋X = -0.18 * 蓄 + 0.26 * 刺;
      目躯旋Y = 侧 * (-0.62 * 蓄 + 0.74 * 刺);
      目躯旋Z += 侧 * (0.14 * 蓄 - 0.18 * 刺) + 震;
      缩X = 1 + 0.10 * 蓄 - 0.06 * 刺;
      缩Y = 1 - 0.08 * 蓄 - 0.02 * 刺;
      缩Z = 1 + 0.08 * 蓄 + 0.12 * 刺;

      目头旋X = 0.10 * 蓄 - 0.14 * 刺;
      目头旋Y = -目躯旋Y * 0.55; // 头部死锁前方目标
      目盖旋X = -0.06 * 蓄 - 0.78 * 刺;
      目颚旋X = 0.04 + 0.54 * 刺;

      const 拳肩X = 0.52 * 蓄 - 1.82 * 刺;
      const 拳肩Z = 侧 * (-0.38 * 蓄 - 0.14 * 刺);
      const 拳肘X = -2.14 * 蓄 - 0.04 * 刺;
      const 护肩X = -0.96 * 蓄 - 0.56 * 刺;
      const 护肩Z = 侧 * (-0.16 * 蓄 - 0.14 * 刺);
      const 护肘X = -1.52 * 蓄 - 1.72 * 刺;

      if (侧 > 0) {
        目左肩X = 拳肩X;
        目左肩Z = -0.22 + 拳肩Z;
        目左肘X = 拳肘X;
        目右肩X = 护肩X;
        目右肩Z = 0.22 + 护肩Z;
        目右肘X = 护肘X;
      } else {
        目右肩X = 拳肩X;
        目右肩Z = 0.22 + 拳肩Z;
        目右肘X = 拳肘X;
        目左肩X = 护肩X;
        目左肩Z = -0.22 + 护肩Z;
        目左肘X = 护肘X;
      }

      // 拳击步法：蓄力沉膝不穿地 -> 出拳前脚钉步、后脚蹬伸送髋
      const 顺步 = -0.14 - 0.42 * 蓄 - 0.34 * 刺;
      const 蹬步 = -0.14 - 0.46 * 蓄 + 0.34 * 刺;
      if (侧 > 0) {
        目右髋X = 顺步;
        目右膝X = 0.28 + 0.72 * 蓄 + 0.56 * 刺;
        目左髋X = 蹬步;
        目左膝X = 0.28 + 0.78 * 蓄 + 0.06 * 刺;
      } else {
        目左髋X = 顺步;
        目左膝X = 0.28 + 0.72 * 蓄 + 0.56 * 刺;
        目右髋X = 蹬步;
        目右膝X = 0.28 + 0.78 * 蓄 + 0.06 * 刺;
      }
      目左踝X = -(目躯旋X * 0.25 + 目左髋X + 目左膝X);
      目右踝X = -(目躯旋X * 0.25 + 目右髋X + 目右膝X);
    } else if (是嘲讽) {
      // 双火拳咣咣锤胸口挑衅 + 桶盖乱拍
      const 砸胸 = Math.abs(Math.sin(t * 7.5));
      目躯旋X = -0.12;
      目盖旋X = -0.18 - 0.65 * 砸胸;
      目颚旋X = 0.42 * 砸胸;
      目左肩X = -1.15;
      目右肩X = -1.15;
      目左肩Z = 0.38 - 0.45 * Math.sin(t * 7.5);
      目右肩Z = -0.38 - 0.45 * Math.sin(t * 7.5);
      目左肘X = -1.35;
      目右肘X = -1.35;
    } else if (是笑话) {
      const 笑 = Math.sin(t * 14);
      目躯旋X = -0.22 - 0.12 * 笑;
      目盖旋X = -0.35 - 0.55 * Math.abs(笑);
      目颚旋X = 0.55 * Math.abs(笑);
      目左肩X = -0.45 + 0.25 * 笑;
      目右肩X = -0.45 - 0.25 * 笑;
    } else if (是跳舞) {
      const 舞 = Math.sin(t * 6.5);
      目躯Y = Math.abs(舞) * 0.12 * k;
      目躯旋Z += 舞 * 0.18;
      目躯旋Y = Math.sin(t * 3.25) * 0.28;
      目盖旋X = -0.16 - Math.abs(舞) * 0.42;
      目左肩X = -1.35 + 舞 * 0.45;
      目右肩X = -1.35 - 舞 * 0.45;
      目左肘X = -0.95;
      目右肘X = -0.95;
    } else if (是庆祝) {
      const 跳 = Math.max(0, Math.sin(t * 7.2));
      目躯Y = 跳 * 0.38 * k;
      目盖旋X = -0.24 - 跳 * 0.72;
      目左肩X = -2.25;
      目右肩X = -2.25;
      目左肩Z = -0.42;
      目右肩Z = 0.42;
    } else if (是吟唱) {
      目躯Y = Math.sin(t * 3.0) * 0.05 * k;
      目躯旋X = -0.10;
      目盖旋X = -0.75 + Math.sin(t * 4.5) * 0.18;
      目左肩X = -1.95;
      目右肩X = -1.95;
      目左肘X = -0.45;
      目右肘X = -0.45;
    } else if (是眩晕 || 是失控) {
      目躯旋Z += Math.sin(t * 9.5) * 0.28;
      目躯旋Y = Math.cos(t * 6.5) * 0.26;
      目盖旋X = -0.35 - Math.abs(Math.sin(t * 11)) * 0.45;
      目左肩Z = -0.58;
      目右肩Z = 0.58;
    } else if (走跑中) {
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.25 : 1.0;
      目躯Y = Math.abs(s) * 0.10 * k;
      目躯旋X = (是倒车 ? -0.10 : 0.16) * 急;
      目躯旋Y = c * 0.14;
      目躯旋Z += s * 0.08;
      目盖旋X = -0.18 - Math.abs(s) * 0.24 * 急;
      目左肩X = c * 0.78 * 急;
      目右肩X = -c * 0.78 * 急;
      目左肘X = -0.62 - Math.max(0, -c) * 0.35;
      目右肘X = -0.62 - Math.max(0, c) * 0.35;
      const 抬左 = Math.max(0, s);
      const 抬右 = Math.max(0, -s);
      目左髋X = -0.14 - c * 0.52 * 急 - 抬左 * 0.25;
      目左膝X = 0.28 + 抬左 * 0.68;
      目左踝X = -(目左髋X + 目左膝X) * 0.85;
      目右髋X = -0.14 + c * 0.52 * 急 - 抬右 * 0.25;
      目右膝X = 0.28 + 抬右 * 0.68;
      目右踝X = -(目右髋X + 目右膝X) * 0.85;
    } else {
      const 息 = Math.sin(t * 2.6);
      目躯Y = 息 * 0.028 * k;
      目头旋Y = Math.sin(t * 1.1) * 0.10;
      目盖旋X = -0.14 - Math.max(0, 息) * 0.12;
      目左肩Z = -0.24 - 息 * 0.03;
      目右肩Z = 0.24 + 息 * 0.03;
    }

    if (是飞天) {
      目躯Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目躯旋Z += -重创.推向 * 0.38 * 重创.包络;
      目盖旋X -= 0.75 * 重创.包络;
      缩X *= 1 + 0.18 * 重创.扁压;
      缩Y *= 1 - 0.22 * 重创.扁压;
      缩Z *= 1 + 0.18 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 34 : 是复活 || 是特攻 ? 18 : 走跑中 ? 12 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    p.躯Y = 混(p.躯Y, 目躯Y);
    p.躯Z = 混(p.躯Z, 目躯Z);
    p.躯旋X = 混(p.躯旋X, 目躯旋X);
    p.躯旋Y = 混(p.躯旋Y, 目躯旋Y);
    p.躯旋Z = 混(p.躯旋Z, 目躯旋Z);
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.颚旋X = 混(p.颚旋X, 目颚旋X);
    p.盖旋X = 混(p.盖旋X, 目盖旋X);
    p.左肩X = 混(p.左肩X, 目左肩X);
    p.左肩Z = 混(p.左肩Z, 目左肩Z);
    p.左肘X = 混(p.左肘X, 目左肘X);
    p.右肩X = 混(p.右肩X, 目右肩X);
    p.右肩Z = 混(p.右肩Z, 目右肩Z);
    p.右肘X = 混(p.右肘X, 目右肘X);
    p.左髋X = 混(p.左髋X, 目左髋X);
    p.左髋Z = 混(p.左髋Z, 目左髋Z);
    p.左膝X = 混(p.左膝X, 目左膝X);
    p.左踝X = 混(p.左踝X, 目左踝X);
    p.右髋X = 混(p.右髋X, 目右髋X);
    p.右髋Z = 混(p.右髋Z, 目右髋Z);
    p.右膝X = 混(p.右膝X, 目右膝X);
    p.右踝X = 混(p.右踝X, 目右踝X);

    this.总枢.position.set(0, p.躯Y, p.躯Z);
    this.总枢.rotation.set(p.躯旋X, p.躯旋Y, p.躯旋Z);
    this.体缩平.步进应用(this.总枢, 缩X, 缩Y, 缩Z, 16, dt);

    const 盖弹 = this.盖弹簧.步进(目盖旋X, dt);
    const 颚弹 = this.颚弹簧.步进(目颚旋X, dt);

    this.头枢.rotation.set(p.头旋X, p.头旋Y, 0);
    this.铁颚枢.rotation.x = 颚弹;
    this.桶盖枢.rotation.x = 盖弹;

    this.左肩枢.rotation.set(p.左肩X, 0, p.左肩Z);
    this.左肘枢.rotation.x = p.左肘X;
    this.右肩枢.rotation.set(p.右肩X, 0, p.右肩Z);
    this.右肘枢.rotation.x = p.右肘X;

    this.左髋枢.rotation.set(p.左髋X, 0, p.左髋Z);
    this.左膝枢.rotation.x = p.左膝X;
    this.左踝枢.rotation.x = p.左踝X;
    this.右髋枢.rotation.set(p.右髋X, 0, p.右髋Z);
    this.右膝枢.rotation.x = p.右膝X;
    this.右踝枢.rotation.x = p.右踝X;

    // 沸腾岩浆、压力指针、阀门手轮与发光材质平滑联动
    const 活气 = 是死亡 ? Math.max(0, 1 - 亡态.倒) : 1;
    const 喷目 = 是特攻 ? Math.sin(特相 * Math.PI) : 是复活 ? Math.sin(复相 * Math.PI) : 0;
    this.喷旺平滑 = 平滑阻尼(this.喷旺平滑, 喷目, 12, dt);
    const 喷旺 = this.喷旺平滑;
    const 顶升 = 是特攻 && 特相 >= 0.34 && 特相 < 0.74 ? Math.sin(((特相 - 0.34) / 0.40) * Math.PI) * 0.42 * k : 0;
    this.熔岩顶枢.position.y = 平滑阻尼(this.熔岩顶枢.position.y, 0.52 * k + 顶升, 14, dt);
    this.熔岩顶枢.scale.set(1 + 喷旺 * 0.16, 1 + 喷旺 * 0.85, 1 + 喷旺 * 0.16);

    this.压力表针.rotation.x = (-0.6 + 喷旺 * 2.1 + Math.sin(t * 14) * (0.12 + 0.35 * 喷旺)) * 活气;
    this.侧面手轮.rotation.x += dt * (0.8 + 4.5 * 喷旺 + (走跑中 ? 2.2 : 0)) * 活气;

    for (const 泡 of this.岩浆泡列表) {
      const 波 = Math.sin(t * 5.5 + 泡.相位) * 活气;
      泡.球.position.y = 泡.基Y + (0.04 * 波 + 喷旺 * 0.12) * k;
      泡.球.scale.setScalar(泡.基尺 * (0.88 + 0.28 * Math.abs(波) + 0.35 * 喷旺));
    }
    for (let i = 0; i < this.排气管口列表.length; i++) {
      this.排气管口列表[i].scale.setScalar(1 + 0.32 * Math.abs(Math.sin(t * 10 + i)) * 活气 + 0.65 * 喷旺);
    }
    if (this.熔岩核材) {
      this.熔岩核材.emissiveIntensity = (0.95 + 1.35 * 喷旺 + (是加速 ? 0.55 : 0)) * (0.12 + 0.88 * 活气);
    }
    if (this.火眼材) {
      this.火眼材.emissiveIntensity = (1.45 + 1.15 * 喷旺) * (0.10 + 0.90 * 活气);
    }

    // 特殊攻击开盖喷发熔岩弹预览
    if (!环境 && 是特攻 && 特相 >= 0.34 && 特相 <= 0.74) {
      this.预览喷射计时 += dt;
      if (this.预览喷射计时 >= 0.045) {
        this.预览喷射计时 = 0;
        const 弹 = this.预览熔岩弹池.find((d) => d.life <= 0) || this.预览熔岩弹池[0];
        if (弹) {
          弹.x = (Math.random() - 0.5) * 0.32 * k;
          弹.y = 1.92 * k;
          弹.z = 0.18 * k;
          弹.vx = (Math.random() - 0.5) * 3.4;
          弹.vy = 4.6 + Math.random() * 3.0;
          弹.vz = 2.8 + Math.random() * 2.8;
          弹.maxLife = 0.76;
          弹.life = 弹.maxLife;
        }
      }
    }

    for (const d of this.预览熔岩弹池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 14 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.06 * k) {
          d.y = 0.06 * k;
          d.vy = Math.abs(d.vy) * 0.22;
          d.vx *= 0.55;
          d.vz *= 0.55;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 6 * dt;
        d.mesh.rotation.y += 5 * dt;
        const 扁 = d.y <= 0.07 * k ? 1.55 : 1.0;
        const 压 = d.y <= 0.07 * k ? 0.42 : 1.0;
        d.mesh.scale.set(比 * 扁, 比 * 压, 比 * 扁);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 4. 雪花冰箱精（全面升级：复古圆润双开门冰箱 + 冰冻内胆食物 + 双段冰晶拳 + 双门齐开极寒风暴）
// ==========================================
interface 冰箱纹理套装 {
  外漆图: THREE.CanvasTexture;
  内胆图: THREE.CanvasTexture;
}

let 缓存冰箱纹理: 冰箱纹理套装 | null = null;

function 获取冰箱纹理套装(): 冰箱纹理套装 {
  if (缓存冰箱纹理) return 缓存冰箱纹理;
  const rand = 狂蛆伪随机(24680);

  const 外画 = document.createElement('canvas');
  外画.width = 512;
  外画.height = 512;
  const ctx = 外画.getContext('2d')!;

  const 底 = ctx.createLinearGradient(0, 0, 0, 512);
  底.addColorStop(0.0, '#0284c7');
  底.addColorStop(0.35, '#0ea5e9');
  底.addColorStop(0.75, '#0369a1');
  底.addColorStop(1.0, '#0c4a6e');
  ctx.fillStyle = 底;
  ctx.fillRect(0, 0, 512, 512);

  // 镀铬腰线与霜雾划痕
  ctx.fillStyle = 'rgba(224, 242, 254, 0.25)';
  ctx.fillRect(0, 224, 512, 16);
  for (let i = 0; i < 120; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 20;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const 内画 = document.createElement('canvas');
  内画.width = 256;
  内画.height = 256;
  const nCtx = 内画.getContext('2d')!;
  const 内底 = nCtx.createLinearGradient(0, 0, 0, 256);
  内底.addColorStop(0.0, '#bae6fd');
  内底.addColorStop(0.5, '#0284c7');
  内底.addColorStop(1.0, '#082f49');
  nCtx.fillStyle = 内底;
  nCtx.fillRect(0, 0, 256, 256);
  nCtx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
  nCtx.lineWidth = 3;
  for (let y = 32; y < 256; y += 36) {
    nCtx.beginPath();
    nCtx.moveTo(0, y);
    nCtx.lineTo(256, y);
    nCtx.stroke();
  }

  const 设图 = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  缓存冰箱纹理 = {
    外漆图: 设图(外画),
    内胆图: 设图(内画),
  };
  return 缓存冰箱纹理;
}

export class 雪花冰箱精模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 躯干枢 = new THREE.Group();
  private 上冻门枢 = new THREE.Group();
  private 下保鲜门枢 = new THREE.Group();
  private 冰冠枢 = new THREE.Group();
  private 冰旋心 = new THREE.Group();
  private 冰瞳列表: THREE.Mesh[] = [];
  private 冰核心: THREE.Mesh | null = null;

  private 左肩枢 = new THREE.Group();
  private 左肘枢 = new THREE.Group();
  private 右肩枢 = new THREE.Group();
  private 右肘枢 = new THREE.Group();
  private 左髋枢 = new THREE.Group();
  private 左膝枢 = new THREE.Group();
  private 左踝枢 = new THREE.Group();
  private 右髋枢 = new THREE.Group();
  private 右膝枢 = new THREE.Group();
  private 右踝枢 = new THREE.Group();

  private 冰晶材: THREE.MeshPhysicalMaterial | null = null;
  private 寒目材: THREE.MeshStandardMaterial | null = null;
  private 尾气挂点 = new THREE.Object3D();

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 冰冠角 = 0;
  private 寒旺平滑 = 0;
  private 上门簧 = new 二阶惯性弹簧(0, 175, 11);
  private 下门簧 = new 二阶惯性弹簧(0, 160, 11);
  private 体缩平 = new 平滑体积缩放();
  private 眨眼计时 = 2.8;
  private 眨眼余时 = 0;
  private 惯性 = new 角色惯性器();
  private 预览冰射计时 = 0;
  private 预览冰锥池: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }[] = [];

  private 姿态态 = {
    已初始化: false,
    躯Y: 0,
    躯Z: 0,
    躯旋X: 0,
    躯旋Y: 0,
    躯旋Z: 0,
    上门Y: 0,
    下门Y: 0,
    左肩X: 0,
    左肩Z: -0.22,
    左肘X: -0.35,
    右肩X: 0,
    右肩Z: 0.22,
    右肘X: -0.35,
    左髋X: -0.10,
    左髋Z: -0.06,
    左膝X: 0.20,
    左踝X: -0.10,
    右髋X: -0.10,
    右髋Z: 0.06,
    右膝X: 0.20,
    右踝X: -0.10,
  };

  constructor() {
    super('npc_frost_fridge', '雪花冰箱精', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 2.40 * k;
  }

  构建() {
    this.模型组.clear();
    this.冰瞳列表 = [];
    this.预览冰锥池 = [];
    this.姿态态.已初始化 = false;
    this.寒旺平滑 = 0;
    this.上门簧.重置(0);
    this.下门簧.重置(0);
    this.体缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const 纹 = 获取冰箱纹理套装();

    const 冰箱蓝材 = new THREE.MeshPhysicalMaterial({
      map: 纹.外漆图,
      roughness: 0.18,
      metalness: 0.16,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    const 门白材 = new THREE.MeshPhysicalMaterial({
      color: 0xf0f9ff,
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const 内胆材 = new THREE.MeshStandardMaterial({
      map: 纹.内胆图,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const 镀铬材 = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.16,
      metalness: 0.90,
    });
    const 黑胶条材 = 粗糙着色(0x1e293b);
    this.冰晶材 = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.12,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    this.寒目材 = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45,
      roughness: 0.12,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '雪花冰箱精总枢';
    this.模型组.add(this.总枢);

    this.躯干枢 = new THREE.Group();
    this.躯干枢.position.set(0, 1.18 * k, 0);
    this.总枢.add(this.躯干枢);

    // 1. 复古圆角双门冰箱箱体（圆角倒边外壳、镀铬腰线、弧顶盖、冰霜内胆与美食！）
    const 后背板 = new THREE.Mesh(
      创建圆角方体几何(1.08 * k, 1.38 * k, 0.24 * k, 0.065 * k, 5, 3),
      冰箱蓝材
    );
    后背板.position.set(0, 0, -0.33 * k);
    后背板.castShadow = true;
    const 左壁 = new THREE.Mesh(
      创建圆角方体几何(0.15 * k, 1.38 * k, 0.74 * k, 0.055 * k, 5, 3),
      冰箱蓝材
    );
    左壁.position.set(-0.465 * k, 0, -0.02 * k);
    左壁.castShadow = true;
    const 右壁 = new THREE.Mesh(
      创建圆角方体几何(0.15 * k, 1.38 * k, 0.74 * k, 0.055 * k, 5, 3),
      冰箱蓝材
    );
    右壁.position.set(0.465 * k, 0, -0.02 * k);
    右壁.castShadow = true;
    const 顶盖 = new THREE.Mesh(
      创建圆角方体几何(1.12 * k, 0.18 * k, 0.90 * k, 0.072 * k, 6, 3),
      冰箱蓝材
    );
    顶盖.position.set(0, 0.68 * k, -0.02 * k);
    顶盖.castShadow = true;
    const 顶拱饰 = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * k, 0.52 * k, 0.10 * k, 20), 门白材);
    顶拱饰.position.set(0, 0.78 * k, -0.02 * k);
    const 底板 = new THREE.Mesh(
      创建圆角方体几何(1.10 * k, 0.15 * k, 0.86 * k, 0.06 * k, 5, 3),
      冰箱蓝材
    );
    底板.position.set(0, -0.64 * k, -0.02 * k);
    const 中隔板 = new THREE.Mesh(
      创建圆角方体几何(0.96 * k, 0.10 * k, 0.76 * k, 0.03 * k, 4, 2),
      镀铬材
    );
    中隔板.position.set(0, 0.04 * k, -0.02 * k);
    this.躯干枢.add(后背板, 左壁, 右壁, 顶盖, 顶拱饰, 底板, 中隔板);

    // 内胆背光板 + 冷藏隔板 + 寒霜核心 + 冰棍牛奶瓶
    const 内胆背 = new THREE.Mesh(
      创建圆角方体几何(0.80 * k, 1.16 * k, 0.06 * k, 0.025 * k, 4, 2),
      内胆材
    );
    内胆背.position.set(0, 0.02 * k, -0.21 * k);
    this.躯干枢.add(内胆背);
    const 寒芯 = new THREE.Mesh(new THREE.OctahedronGeometry(0.20 * k, 0), this.冰晶材);
    寒芯.position.set(0, 0.34 * k, -0.02 * k);
    this.躯干枢.add(寒芯);
    this.冰核心 = 寒芯;

    const 网架 = new THREE.Mesh(
      创建圆角方体几何(0.78 * k, 0.03 * k, 0.44 * k, 0.012 * k, 3, 1),
      镀铬材
    );
    网架.position.set(0, -0.26 * k, -0.02 * k);
    this.躯干枢.add(网架);
    const 冰棍色 = [0xf43f5e, 0xfacc15, 0x38bdf8];
    for (let i = 0; i < 3; i++) {
      const 冰砖 = new THREE.Mesh(
        创建圆角方体几何(0.15 * k, 0.22 * k, 0.14 * k, 0.04 * k, 4, 2),
        光滑着色(冰棍色[i])
      );
      冰砖.position.set((-0.24 + i * 0.24) * k, -0.44 * k, 0.02 * k);
      const 木棒 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * k, 0.016 * k, 0.10 * k, 6), 粗糙着色(0xd97706));
      木棒.position.set((-0.24 + i * 0.24) * k, -0.56 * k, 0.02 * k);
      this.躯干枢.add(冰砖, 木棒);
    }

    // 背后黑色蛇形散热弯管与压缩机罐
    const 散热管 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.34 * k, 0.36 * k, -0.48 * k),
          new THREE.Vector3(0.34 * k, 0.30 * k, -0.48 * k),
          new THREE.Vector3(-0.34 * k, 0.14 * k, -0.48 * k),
          new THREE.Vector3(0.34 * k, -0.02 * k, -0.48 * k),
          new THREE.Vector3(-0.34 * k, -0.18 * k, -0.48 * k),
          new THREE.Vector3(0.34 * k, -0.32 * k, -0.48 * k),
        ],
        0.022 * k,
        0.022 * k,
        36,
        8
      ),
      黑胶条材
    );
    const 压缩机 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.16 * k, 0.26 * k, 14), 黑胶条材);
    压缩机.rotation.z = Math.PI / 2;
    压缩机.position.set(0, -0.52 * k, -0.48 * k);
    this.躯干枢.add(散热管, 压缩机);

    // 2. 左侧铰链圆润复古双开门（弯管镀铬拉手 + 圆角漆面 + 冰眉寒目）
    this.上冻门枢 = new THREE.Group();
    this.上冻门枢.name = '上冻门枢';
    this.上冻门枢.position.set(-0.50 * k, 0.36 * k, 0.39 * k);
    this.躯干枢.add(this.上冻门枢);

    const 上门封 = new THREE.Mesh(
      创建圆角方体几何(1.00 * k, 0.54 * k, 0.045 * k, 0.045 * k, 5, 2),
      黑胶条材
    );
    上门封.position.set(0.50 * k, 0, -0.01 * k);
    const 上门板 = new THREE.Mesh(
      创建圆角方体几何(0.98 * k, 0.52 * k, 0.095 * k, 0.055 * k, 6, 3),
      门白材
    );
    上门板.position.set(0.50 * k, 0, 0.03 * k);
    上门板.castShadow = true;
    const 上把手 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.89 * k, 0.12 * k, 0.07 * k),
          new THREE.Vector3(0.91 * k, 0.12 * k, 0.145 * k),
          new THREE.Vector3(0.91 * k, -0.14 * k, 0.145 * k),
          new THREE.Vector3(0.89 * k, -0.14 * k, 0.07 * k),
        ],
        0.024 * k,
        0.024 * k,
        14,
        8
      ),
      镀铬材
    );
    this.上冻门枢.add(上门封, 上门板, 上把手);

    for (const sx of [-1, 1]) {
      const 眼眶 = new THREE.Mesh(
        创建圆角方体几何(0.21 * k, 0.135 * k, 0.055 * k, 0.04 * k, 4, 2),
        黑胶条材
      );
      眼眶.position.set((0.50 + sx * 0.19) * k, 0.02 * k, 0.068 * k);
      const 眼光 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 12, 10), this.寒目材);
      眼光.scale.set(1.15, 0.85, 0.5);
      眼光.position.set((0.50 + sx * 0.19) * k, 0.02 * k, 0.088 * k);
      const 冰眉 = new THREE.Mesh(
        创建圆角方体几何(0.24 * k, 0.058 * k, 0.065 * k, 0.022 * k, 4, 2),
        this.冰晶材
      );
      冰眉.position.set((0.50 + sx * 0.19) * k, 0.11 * k, 0.095 * k);
      冰眉.rotation.z = sx * -0.24;
      this.上冻门枢.add(眼眶, 眼光, 冰眉);
      this.冰瞳列表.push(眼光);
    }

    this.下保鲜门枢 = new THREE.Group();
    this.下保鲜门枢.name = '下保鲜门枢';
    this.下保鲜门枢.position.set(-0.50 * k, -0.32 * k, 0.39 * k);
    this.躯干枢.add(this.下保鲜门枢);

    const 下门封 = new THREE.Mesh(
      创建圆角方体几何(1.00 * k, 0.62 * k, 0.045 * k, 0.045 * k, 5, 2),
      黑胶条材
    );
    下门封.position.set(0.50 * k, 0, -0.01 * k);
    const 下门板 = new THREE.Mesh(
      创建圆角方体几何(0.98 * k, 0.60 * k, 0.095 * k, 0.055 * k, 6, 3),
      门白材
    );
    下门板.position.set(0.50 * k, 0, 0.03 * k);
    下门板.castShadow = true;
    const 下把手 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.89 * k, 0.21 * k, 0.07 * k),
          new THREE.Vector3(0.91 * k, 0.21 * k, 0.145 * k),
          new THREE.Vector3(0.91 * k, -0.09 * k, 0.145 * k),
          new THREE.Vector3(0.89 * k, -0.09 * k, 0.07 * k),
        ],
        0.024 * k,
        0.024 * k,
        14,
        8
      ),
      镀铬材
    );
    const 寒标 = new THREE.Mesh(创建六角冰晶几何(0.14 * k, 0.028 * k), this.冰晶材);
    寒标.position.set(0.50 * k, 0.04 * k, 0.088 * k);
    this.下保鲜门枢.add(下门封, 下门板, 下把手, 寒标);

    // 3. 顶部真六瓣雪花冰晶皇冠 + 旋转卫星小冰晶
    this.冰冠枢 = new THREE.Group();
    this.冰冠枢.position.set(0, 1.06 * k, 0);
    this.躯干枢.add(this.冰冠枢);

    this.冰旋心 = new THREE.Group();
    this.冰冠枢.add(this.冰旋心);
    const 六角雪花 = new THREE.Mesh(创建六角冰晶几何(0.42 * k, 0.065 * k), this.冰晶材);
    六角雪花.castShadow = true;
    this.冰旋心.add(六角雪花);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const 卫星晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.095 * k, 0), this.冰晶材);
      卫星晶.position.set(Math.cos(a) * 0.56 * k, 0.06 * k, Math.sin(a) * 0.56 * k);
      this.冰旋心.add(卫星晶);
    }

    // 4. 两段式冰晶重臂与棱刺冰拳
    const 建冰臂 = (侧: number, 肩枢: THREE.Group, 肘枢: THREE.Group) => {
      肩枢.position.set(侧 * 0.64 * k, 0.24 * k, 0);
      this.躯干枢.add(肩枢);

      const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 12, 10), 镀铬材);
      const 上冰臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.13 * k, 0.34 * k, 8), this.冰晶材!);
      上冰臂.position.set(侧 * 0.03 * k, -0.17 * k, 0);
      肩枢.add(肩球, 上冰臂);

      肘枢.position.set(侧 * 0.03 * k, -0.34 * k, 0);
      肩枢.add(肘枢);
      const 肘箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.13 * k, 0.08 * k, 10), 门白材);
      const 小冰臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.17 * k, 0.28 * k, 8), this.冰晶材!);
      小冰臂.position.set(0, -0.15 * k, 0);
      const 冰拳 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * k, 0), this.冰晶材!);
      冰拳.position.set(0, -0.34 * k, 0.02 * k);
      冰拳.scale.set(1.05, 1.12, 1.05);
      冰拳.castShadow = true;
      const 拳刺 = new THREE.Mesh(new THREE.ConeGeometry(0.08 * k, 0.22 * k, 6), 门白材);
      拳刺.rotation.x = Math.PI;
      拳刺.position.set(侧 * 0.06 * k, -0.48 * k, 0.02 * k);
      肘枢.add(肘箍, 小冰臂, 冰拳, 拳刺);
    };

    this.左肩枢 = new THREE.Group();
    this.左肘枢 = new THREE.Group();
    this.右肩枢 = new THREE.Group();
    this.右肘枢 = new THREE.Group();
    建冰臂(-1, this.左肩枢, this.左肘枢);
    建冰臂(1, this.右肩枢, this.右肘枢);

    // 5. 两段式短粗圆润企鹅腿与防滑冰靴（踩稳 y = 0）
    const 建冰腿 = (侧: number, 髋枢: THREE.Group, 膝枢: THREE.Group, 踝枢: THREE.Group) => {
      髋枢.position.set(侧 * 0.30 * k, 0.54 * k, 0);
      this.总枢.add(髋枢);
      const 大腿 = new THREE.Mesh(
        创建圆角方体几何(0.24 * k, 0.25 * k, 0.24 * k, 0.065 * k, 5, 3),
        冰箱蓝材
      );
      大腿.position.y = -0.12 * k;
      髋枢.add(大腿);

      膝枢.position.set(0, -0.24 * k, 0);
      髋枢.add(膝枢);
      const 雪箍 = new THREE.Mesh(
        创建圆角方体几何(0.275 * k, 0.085 * k, 0.275 * k, 0.036 * k, 5, 2),
        门白材
      );
      const 小腿 = new THREE.Mesh(
        创建圆角方体几何(0.24 * k, 0.21 * k, 0.26 * k, 0.06 * k, 5, 3),
        冰箱蓝材
      );
      小腿.position.y = -0.10 * k;
      膝枢.add(雪箍, 小腿);

      踝枢.position.set(0, -0.20 * k, 0);
      膝枢.add(踝枢);
      const 冰靴 = new THREE.Mesh(
        创建圆角方体几何(0.28 * k, 0.125 * k, 0.38 * k, 0.052 * k, 5, 3),
        镀铬材
      );
      冰靴.position.set(0, -0.03 * k, 0.05 * k);
      冰靴.castShadow = true;
      冰靴.receiveShadow = true;
      踝枢.add(冰靴);
    };

    this.左髋枢 = new THREE.Group();
    this.左膝枢 = new THREE.Group();
    this.左踝枢 = new THREE.Group();
    this.右髋枢 = new THREE.Group();
    this.右膝枢 = new THREE.Group();
    this.右踝枢 = new THREE.Group();
    建冰腿(-1, this.左髋枢, this.左膝枢, this.左踝枢);
    建冰腿(1, this.右髋枢, this.右膝枢, this.右踝枢);

    // 6. 尾气挂点与非导出冰锥风暴预览池
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.2 * k, -0.58 * k);
    this.躯干枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    const 冰锥几 = new THREE.ConeGeometry(0.095 * k, 0.42 * k, 5);
    冰锥几.rotateX(Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(冰锥几, this.冰晶材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览冰锥池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.65,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 10.5 : 8.2) * 活 : 2.0;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-8 * dt));
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    let 目躯Y = 0;
    let 目躯Z = 0;
    let 目躯旋X = 0.02;
    let 目躯旋Y = 0;
    let 目躯旋Z = -惯.有效侧偏 * 0.20;
    let 目上门Y = 0;
    let 目下门Y = 0;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    let 目左肩X = 0.06;
    let 目左肩Z = -0.22;
    let 目左肘X = -0.35;
    let 目右肩X = 0.06;
    let 目右肩Z = 0.22;
    let 目右肘X = -0.35;

    let 目左髋X = -0.10;
    let 目左髋Z = -0.05;
    let 目左膝X = 0.20;
    let 目左踝X = -0.10;
    let 目右髋X = -0.10;
    let 目右髋Z = 0.05;
    let 目右膝X = 0.20;
    let 目右踝X = -0.10;

    if (是死亡) {
      const d = 亡态.终倒;
      目躯Y = (-0.08 * 亡态.蓄 - 0.54 * d + 0.06 * 亡态.弹) * k;
      目躯Z = -0.16 * d * k;
      目躯旋X = 0.14 * 亡态.蓄 - 1.48 * d;
      目躯旋Z = 0.18 * d;
      目上门Y = -0.68 * d;
      目下门Y = -0.95 * d;
      目左肩Z = -0.22 - 0.78 * d;
      目右肩Z = 0.22 + 0.78 * d;
      目左髋X = -0.10 - 0.48 * 亡态.蓄 - 0.62 * d;
      目右髋X = -0.10 - 0.48 * 亡态.蓄 - 0.45 * d;
      目左膝X = 0.20 + 0.85 * 亡态.蓄 + 0.35 * d;
      目右膝X = 0.20 + 0.85 * 亡态.蓄 + 0.22 * d;
    } else if (是复活) {
      if (复相 < 0.40) {
        const p = 复相 / 0.40;
        const 落 = Math.pow(1 - p, 2);
        const 尺 = 0.30 + 0.70 * p;
        目躯Y = 1.65 * 落 * k;
        缩X = 尺;
        缩Y = 尺;
        缩Z = 尺;
        目左肩Z = -0.62 * 落 - 0.22;
        目右肩Z = 0.62 * 落 + 0.22;
      } else {
        const q = (复相 - 0.40) / 0.60;
        const 弹 = Math.sin(q * Math.PI);
        目躯Y = 0.22 * 弹 * k;
        目躯旋X = -0.12 * 弹;
        目上门Y = -0.78 * 弹;
        目下门Y = -1.25 * 弹;
        目左肩X = -1.25 * 弹;
        目右肩X = -1.25 * 弹;
        目左肩Z = -0.22 - 0.42 * 弹;
        目右肩Z = 0.22 + 0.42 * 弹;
      }
    } else if (是特攻) {
      // 特殊攻击：制冷压缩机疯狂震颤蓄冷 -> 双门齐开大喷极寒冰锥风暴 -> 啪嗒关门
      const 蓄 = 特相 < 0.34 ? Math.sin((特相 / 0.34) * Math.PI * 0.5) : 0;
      const 喷 = 特相 >= 0.34 && 特相 < 0.74 ? Math.sin(((特相 - 0.34) / 0.40) * Math.PI) : 0;
      const 关 = 特相 >= 0.74 ? Math.sin(((特相 - 0.74) / 0.26) * Math.PI) : 0;
      目躯Y = (-0.18 * 蓄 + 0.10 * 喷 - 0.05 * 关) * k;
      目躯Z = (-0.12 * 蓄 + 0.16 * 喷) * k;
      目躯旋X = 0.18 * 蓄 - 0.16 * 喷 + 0.08 * 关;
      目躯旋Z += Math.sin(t * 52) * 0.09 * 蓄;
      缩X = 1 + 0.14 * 蓄;
      缩Y = 1 - 0.16 * 蓄 + 0.08 * 喷;
      缩Z = 1 + 0.14 * 蓄;
      目上门Y = -1.35 * 喷 - 0.18 * 关;
      目下门Y = -1.42 * 喷 - 0.24 * 关;
      目左肩X = -0.45 * 蓄 - 1.35 * 喷;
      目右肩X = -0.45 * 蓄 - 1.35 * 喷;
      目左肩Z = 0.16 * 蓄 - 0.65 * 喷 - 0.22;
      目右肩Z = -0.16 * 蓄 + 0.65 * 喷 + 0.22;
      目左肘X = -1.10 * 蓄 - 0.25 * 喷;
      目右肘X = -1.10 * 蓄 - 0.25 * 喷;
      目左髋X = -0.10 - 0.45 * 蓄;
      目右髋X = -0.10 - 0.45 * 蓄;
      目左膝X = 0.20 + 0.85 * 蓄;
      目右膝X = 0.20 + 0.85 * 蓄;
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是攻) {
      // 高张力单刺拳：压身蓄势 -> 疾猛单臂冷刺震定（冰门炸开） -> 弹性回防
      const 攻相 = (t % 0.68) / 0.68;
      let 蓄 = 0;
      let 刺 = 0;
      if (攻相 < 0.30) {
        蓄 = Math.pow(Math.sin((攻相 / 0.30) * Math.PI * 0.5), 1.3);
      } else if (攻相 < 0.43) {
        const p = (攻相 - 0.30) / 0.13;
        刺 = 1 - Math.pow(1 - p, 3);
        蓄 = Math.max(0, 1 - p * 3.2);
      } else if (攻相 < 0.56) {
        const h = (攻相 - 0.43) / 0.13;
        刺 = 1 - h * 0.12;
      } else {
        const r = (攻相 - 0.56) / 0.44;
        刺 = 0.88 * Math.pow(1 - r, 2.2);
      }
      const 震 = 攻相 >= 0.40 && 攻相 < 0.56 ? Math.sin(t * 82) * 0.032 : 0;
      // 单刺拳：左攻击出左拳(+1)，普通攻击/右攻击统一出右拳(-1)
      const 侧 = 是左攻 ? 1 : -1;

      目躯Y = (-0.08 * 蓄 - 0.02 * 刺) * k;
      目躯Z = (-0.18 * 蓄 + 0.52 * 刺) * k;
      目躯旋X = -0.16 * 蓄 + 0.24 * 刺;
      目躯旋Y = 侧 * (-0.60 * 蓄 + 0.72 * 刺);
      目躯旋Z += 侧 * (0.14 * 蓄 - 0.16 * 刺) + 震;
      缩X = 1 + 0.09 * 蓄 - 0.06 * 刺;
      缩Y = 1 - 0.08 * 蓄 - 0.02 * 刺;
      缩Z = 1 + 0.08 * 蓄 + 0.12 * 刺;

      目上门Y = -0.34 * 刺;
      目下门Y = -1.24 * 刺;

      const 拳肩X = 0.50 * 蓄 - 1.80 * 刺;
      const 拳肩Z = 侧 * (-0.36 * 蓄 - 0.14 * 刺);
      const 拳肘X = -2.10 * 蓄 - 0.04 * 刺;
      const 护肩X = -0.94 * 蓄 - 0.56 * 刺;
      const 护肩Z = 侧 * (-0.16 * 蓄 - 0.14 * 刺);
      const 护肘X = -1.48 * 蓄 - 1.70 * 刺;

      if (侧 > 0) {
        目左肩X = 拳肩X;
        目左肩Z = -0.22 + 拳肩Z;
        目左肘X = 拳肘X;
        目右肩X = 护肩X;
        目右肩Z = 0.22 + 护肩Z;
        目右肘X = 护肘X;
      } else {
        目右肩X = 拳肩X;
        目右肩Z = 0.22 + 拳肩Z;
        目右肘X = 拳肘X;
        目左肩X = 护肩X;
        目左肩Z = -0.22 + 护肩Z;
        目左肘X = 护肘X;
      }

      const 顺步 = -0.10 - 0.40 * 蓄 - 0.34 * 刺;
      const 蹬步 = -0.10 - 0.44 * 蓄 + 0.34 * 刺;
      if (侧 > 0) {
        目右髋X = 顺步;
        目右膝X = 0.20 + 0.70 * 蓄 + 0.54 * 刺;
        目左髋X = 蹬步;
        目左膝X = 0.20 + 0.76 * 蓄 + 0.06 * 刺;
      } else {
        目左髋X = 顺步;
        目左膝X = 0.20 + 0.70 * 蓄 + 0.54 * 刺;
        目右髋X = 蹬步;
        目右膝X = 0.20 + 0.76 * 蓄 + 0.06 * 刺;
      }
      目左踝X = -(目躯旋X * 0.25 + 目左髋X + 目左膝X);
      目右踝X = -(目躯旋X * 0.25 + 目右髋X + 目右膝X);
    } else if (是嘲讽) {
      const 弹门 = Math.abs(Math.sin(t * 7.5));
      目下门Y = -1.15 * 弹门;
      目左肩X = -1.65;
      目右肩X = -1.65;
      目左肩Z = -0.35 - 0.35 * Math.sin(t * 9);
      目右肩Z = 0.35 + 0.35 * Math.sin(t * 9);
    } else if (是笑话) {
      const 笑 = Math.abs(Math.sin(t * 14));
      目躯旋X = -0.18 * 笑;
      目上门Y = -0.45 * 笑;
      目下门Y = -0.85 * 笑;
    } else if (是跳舞) {
      const 舞 = Math.sin(t * 6.5);
      目躯Y = Math.abs(舞) * 0.12 * k;
      目躯旋Z += 舞 * 0.20;
      目下门Y = -0.65 * Math.abs(舞);
      目左肩X = -1.35 + 舞 * 0.45;
      目右肩X = -1.35 - 舞 * 0.45;
    } else if (是庆祝) {
      const 跳 = Math.max(0, Math.sin(t * 7.0));
      目躯Y = 跳 * 0.36 * k;
      目上门Y = -0.75 * 跳;
      目下门Y = -0.95 * 跳;
      目左肩X = -2.15;
      目右肩X = -2.15;
    } else if (是吟唱) {
      目躯Y = Math.sin(t * 3.2) * 0.05 * k;
      目上门Y = -0.42;
      目下门Y = -0.42;
      目左肩X = -1.95;
      目右肩X = -1.95;
    } else if (是眩晕 || 是失控) {
      目躯旋Z += Math.sin(t * 9.5) * 0.28;
      目下门Y = -0.55 - Math.abs(Math.sin(t * 12)) * 0.45;
    } else if (走跑中) {
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.25 : 1.0;
      目躯Y = Math.abs(s) * 0.10 * k;
      目躯旋X = (是倒车 ? -0.08 : 0.12) * 急;
      目躯旋Z += s * 0.14;
      目躯旋Y = c * 0.12;
      目下门Y = -Math.max(0, s) * 0.28;
      目左肩X = c * 0.72 * 急;
      目右肩X = -c * 0.72 * 急;
      const 抬左 = Math.max(0, s);
      const 抬右 = Math.max(0, -s);
      目左髋X = -0.10 - c * 0.48 * 急 - 抬左 * 0.22;
      目左膝X = 0.20 + 抬左 * 0.62;
      目左踝X = -(目左髋X + 目左膝X) * 0.85;
      目右髋X = -0.10 + c * 0.48 * 急 - 抬右 * 0.22;
      目右膝X = 0.20 + 抬右 * 0.62;
      目右踝X = -(目右髋X + 目右膝X) * 0.85;
    } else {
      const 息 = Math.sin(t * 2.8);
      目躯Y = 息 * 0.025 * k;
      目躯旋Z += Math.sin(t * 1.4) * 0.03;
      目下门Y = -Math.max(0, 息) * 0.09;
      目左肩Z = -0.22 - 息 * 0.03;
      目右肩Z = 0.22 + 息 * 0.03;
    }

    if (是飞天) {
      目躯Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目躯旋Z += -重创.推向 * 0.36 * 重创.包络;
      目下门Y -= 0.85 * 重创.包络;
      缩X *= 1 + 0.16 * 重创.扁压;
      缩Y *= 1 - 0.20 * 重创.扁压;
      缩Z *= 1 + 0.16 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 34 : 是复活 || 是特攻 ? 18 : 走跑中 ? 12 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    p.躯Y = 混(p.躯Y, 目躯Y);
    p.躯Z = 混(p.躯Z, 目躯Z);
    p.躯旋X = 混(p.躯旋X, 目躯旋X);
    p.躯旋Y = 混(p.躯旋Y, 目躯旋Y);
    p.躯旋Z = 混(p.躯旋Z, 目躯旋Z);
    p.上门Y = 混(p.上门Y, 目上门Y);
    p.下门Y = 混(p.下门Y, 目下门Y);
    p.左肩X = 混(p.左肩X, 目左肩X);
    p.左肩Z = 混(p.左肩Z, 目左肩Z);
    p.左肘X = 混(p.左肘X, 目左肘X);
    p.右肩X = 混(p.右肩X, 目右肩X);
    p.右肩Z = 混(p.右肩Z, 目右肩Z);
    p.右肘X = 混(p.右肘X, 目右肘X);
    p.左髋X = 混(p.左髋X, 目左髋X);
    p.左髋Z = 混(p.左髋Z, 目左髋Z);
    p.左膝X = 混(p.左膝X, 目左膝X);
    p.左踝X = 混(p.左踝X, 目左踝X);
    p.右髋X = 混(p.右髋X, 目右髋X);
    p.右髋Z = 混(p.右髋Z, 目右髋Z);
    p.右膝X = 混(p.右膝X, 目右膝X);
    p.右踝X = 混(p.右踝X, 目右踝X);

    this.总枢.position.set(0, p.躯Y, p.躯Z);
    this.总枢.rotation.set(p.躯旋X, p.躯旋Y, p.躯旋Z);
    this.体缩平.步进应用(this.总枢, 缩X, 缩Y, 缩Z, 16, dt);

    const 上门弹 = this.上门簧.步进(目上门Y, dt);
    const 下门弹 = this.下门簧.步进(目下门Y, dt);
    this.上冻门枢.rotation.y = 上门弹;
    this.下保鲜门枢.rotation.y = 下门弹;

    // 寒目微眨动
    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼余时 = 0.16;
      this.眨眼计时 = 2.6 + ((Math.sin(时间 * 1.7) + 1) * 0.5) * 2.4;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 眨 = this.眨眼余时 > 0 ? Math.sin((this.眨眼余时 / 0.16) * Math.PI) : 0;
    const 眼压 = 是死亡 ? 0.15 : 0.85 * (1 - 眨 * 0.82);
    for (const 眼 of this.冰瞳列表) {
      眼.scale.y = 眼压;
    }

    this.左肩枢.rotation.set(p.左肩X, 0, p.左肩Z);
    this.左肘枢.rotation.x = p.左肘X;
    this.右肩枢.rotation.set(p.右肩X, 0, p.右肩Z);
    this.右肘枢.rotation.x = p.右肘X;

    this.左髋枢.rotation.set(p.左髋X, 0, p.左髋Z);
    this.左膝枢.rotation.x = p.左膝X;
    this.左踝枢.rotation.x = p.左踝X;
    this.右髋枢.rotation.set(p.右髋X, 0, p.右髋Z);
    this.右膝枢.rotation.x = p.右膝X;
    this.右踝枢.rotation.x = p.右踝X;

    // 雪花冰冠转速、寒芯旋转与材质光效平滑联动
    const 活气 = 是死亡 ? Math.max(0, 1 - 亡态.倒) : 1;
    const 寒目 = 是特攻 ? Math.sin(特相 * Math.PI) : 是复活 ? Math.sin(复相 * Math.PI) : 0;
    this.寒旺平滑 = 平滑阻尼(this.寒旺平滑, 寒目, 11, dt);
    const 寒旺 = this.寒旺平滑;
    const 冠速 = (是特攻 ? 8.5 : 是复活 ? 6.5 * (1 - 复相 * 0.5) : 是加速 ? 4.8 : 1.6) * 活气;
    this.冰冠角 += dt * 冠速;
    this.冰旋心.rotation.z = this.冰冠角;
    this.冰冠枢.position.y = (1.06 + Math.sin(t * 3.5) * 0.04 * 活气 + 寒旺 * 0.14) * k;

    if (this.冰核心) {
      this.冰核心.rotation.y += dt * 1.8 * 活气;
      this.冰核心.rotation.x += dt * 1.1 * 活气;
      this.冰核心.scale.setScalar(1 + 0.32 * 寒旺);
    }
    if (this.冰晶材) {
      this.冰晶材.emissiveIntensity = (0.85 + 1.2 * 寒旺 + (是加速 ? 0.45 : 0)) * (0.12 + 0.88 * 活气);
    }
    if (this.寒目材) {
      this.寒目材.emissiveIntensity = (1.4 + 1.1 * 寒旺) * (0.10 + 0.90 * 活气);
    }

    // 特殊攻击双门大开喷射极寒冰锥预览
    if (!环境 && 是特攻 && 特相 >= 0.34 && 特相 <= 0.74) {
      this.预览冰射计时 += dt;
      if (this.预览冰射计时 >= 0.042) {
        this.预览冰射计时 = 0;
        const 锥 = this.预览冰锥池.find((d) => d.life <= 0) || this.预览冰锥池[0];
        if (锥) {
          锥.x = (Math.random() - 0.5) * 0.44 * k;
          锥.y = (0.88 + Math.random() * 0.56) * k;
          锥.z = 0.52 * k;
          锥.vx = (Math.random() - 0.5) * 2.6;
          锥.vy = 0.8 + Math.random() * 1.6;
          锥.vz = 6.2 + Math.random() * 3.0;
          锥.maxLife = 0.62;
          锥.life = 锥.maxLife;
        }
      }
    }

    for (const d of this.预览冰锥池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 9 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.08 * k) {
          d.y = 0.08 * k;
          d.vy = Math.abs(d.vy) * 0.20;
          d.vx *= 0.65;
          d.vz *= 0.75;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.z += 10 * dt;
        d.mesh.scale.setScalar(0.65 + 0.65 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 5. 穿山甲（全面升级：程序化叠片鳞甲 + 6层背甲 + 3段铁尾 + 三趾挖地大爪 + 缩球陀螺狂撞特殊攻击）
// ==========================================
interface 穿山甲纹理套装 {
  鳞甲色图: THREE.CanvasTexture;
  鳞甲凹凸图: THREE.CanvasTexture;
  腹皮色图: THREE.CanvasTexture;
}

let 缓存穿山甲纹理: 穿山甲纹理套装 | null = null;

function 获取穿山甲纹理套装(): 穿山甲纹理套装 {
  if (缓存穿山甲纹理) return 缓存穿山甲纹理;
  const rand = 狂蛆伪随机(51423);

  // 1. 菱形叠瓦鳞甲色图与对应凹凸图
  const 色画 = document.createElement('canvas');
  色画.width = 512;
  色画.height = 512;
  const ctx = 色画.getContext('2d')!;

  const 凹凸画 = document.createElement('canvas');
  凹凸画.width = 512;
  凹凸画.height = 512;
  const bCtx = 凹凸画.getContext('2d')!;

  ctx.fillStyle = '#5c2d12';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, 512, 512);

  const 列数 = 10;
  const 行数 = 12;
  const 宽 = 512 / 列数;
  const 高 = 512 / 行数;

  for (let row = -1; row <= 行数 + 1; row++) {
    for (let col = -1; col <= 列数 + 1; col++) {
      const cx = (col + (row % 2 === 0 ? 0 : 0.5)) * 宽;
      const cy = row * 高;
      const 偏色 = rand();
      const 浅甲 = 偏色 > 0.66 ? '#d97706' : 偏色 > 0.32 ? '#b45309' : '#92400e';
      const 深甲 = 偏色 > 0.5 ? '#78350f' : '#451a03';

      // 画单枚钝尖菱形鳞片
      const 画鳞路径 = (c: CanvasRenderingContext2D, 缩 = 1.0) => {
        const hw = 宽 * 0.54 * 缩;
        const hh = 高 * 0.74 * 缩;
        c.beginPath();
        c.moveTo(cx, cy - hh * 0.45);
        c.quadraticCurveTo(cx + hw * 0.95, cy - hh * 0.1, cx + hw * 0.86, cy + hh * 0.36);
        c.quadraticCurveTo(cx + hw * 0.32, cy + hh * 0.95, cx, cy + hh * 1.05);
        c.quadraticCurveTo(cx - hw * 0.32, cy + hh * 0.95, cx - hw * 0.86, cy + hh * 0.36);
        c.quadraticCurveTo(cx - hw * 0.95, cy - hh * 0.1, cx, cy - hh * 0.45);
        c.closePath();
      };

      画鳞路径(ctx, 1.0);
      const 渐 = ctx.createLinearGradient(cx, cy - 高 * 0.4, cx, cy + 高 * 0.9);
      渐.addColorStop(0.0, 深甲);
      渐.addColorStop(0.45, 浅甲);
      渐.addColorStop(0.86, '#eab308');
      渐.addColorStop(1.0, '#451a03');
      ctx.fillStyle = 渐;
      ctx.fill();
      ctx.strokeStyle = '#2e1204';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // 鳞片中脊刻线与磨损刮痕
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 高 * 0.18);
      ctx.lineTo(cx, cy + 高 * 0.68);
      ctx.stroke();

      // 凹凸高差：鳞根低、鳞缘翘起
      画鳞路径(bCtx, 0.96);
      const 凸渐 = bCtx.createLinearGradient(cx, cy - 高 * 0.3, cx, cy + 高 * 0.85);
      凸渐.addColorStop(0.0, '#6e6e6e');
      凸渐.addColorStop(0.55, '#c4c4c4');
      凸渐.addColorStop(0.90, '#efefef');
      凸渐.addColorStop(1.0, '#444444');
      bCtx.fillStyle = 凸渐;
      bCtx.fill();
      bCtx.strokeStyle = '#202020';
      bCtx.lineWidth = 2.8;
      bCtx.stroke();
    }
  }

  // 2. 浅黄肚皮横褶皮肤图
  const 腹画 = document.createElement('canvas');
  腹画.width = 256;
  腹画.height = 256;
  const fCtx = 腹画.getContext('2d')!;
  const 腹渐 = fCtx.createLinearGradient(0, 0, 0, 256);
  腹渐.addColorStop(0.0, '#f3dec0');
  腹渐.addColorStop(0.55, '#e2c197');
  腹渐.addColorStop(1.0, '#c69e6e');
  fCtx.fillStyle = 腹渐;
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 16; y < 256; y += 22) {
    fCtx.strokeStyle = 'rgba(120, 72, 32, 0.28)';
    fCtx.lineWidth = 3;
    fCtx.beginPath();
    fCtx.moveTo(10, y);
    fCtx.quadraticCurveTo(128, y + 7, 246, y);
    fCtx.stroke();
  }
  for (let i = 0; i < 40; i++) {
    fCtx.fillStyle = 'rgba(138, 86, 40, 0.14)';
    fCtx.beginPath();
    fCtx.arc(rand() * 256, rand() * 256, 2 + rand() * 5, 0, Math.PI * 2);
    fCtx.fill();
  }

  const 设图 = (c: HTMLCanvasElement, srgb: boolean, 平铺 = 1) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(平铺, 平铺);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存穿山甲纹理 = {
    鳞甲色图: 设图(色画, true, 1.4),
    鳞甲凹凸图: 设图(凹凸画, false, 1.4),
    腹皮色图: 设图(腹画, true, 1),
  };
  return 缓存穿山甲纹理;
}

interface 穿山甲土块 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 穿山甲模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 团身枢 = new THREE.Group();
  private 躯干枢 = new THREE.Group();
  private 颈枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 下颚枢 = new THREE.Group();
  private 粉舌: THREE.Mesh | null = null;

  private 尾骨组: THREE.Bone[] = [];
  private 尾柄网: THREE.SkinnedMesh | null = null;

  private 左肩枢 = new THREE.Group();
  private 左肘枢 = new THREE.Group();
  private 右肩枢 = new THREE.Group();
  private 右肘枢 = new THREE.Group();

  private 左髋枢 = new THREE.Group();
  private 左膝枢 = new THREE.Group();
  private 左踝枢 = new THREE.Group();
  private 右髋枢 = new THREE.Group();
  private 右膝枢 = new THREE.Group();
  private 右踝枢 = new THREE.Group();

  private 眼睑组: THREE.Mesh[] = [];
  private 眨眼计时 = 1.6;
  private 尾气挂点 = new THREE.Object3D();
  private 预览土块池: 穿山甲土块[] = [];
  private 预览喷土计时 = 0;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 上帧直写团旋 = false;
  private 缩平 = new 平滑体积缩放();
  private 尾鞭簧 = new 二阶惯性弹簧(0, 110, 12);
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    躯Y: 0,
    躯Z: 0,
    躯旋X: 0,
    躯旋Y: 0,
    躯旋Z: 0,
    团旋X: 0,
    颈旋X: 0,
    头旋X: 0,
    头旋Y: 0,
    颚旋X: 0,
    尾基X: 0,
    尾基Y: 0,
    尾中X: 0,
    尾中Y: 0,
    尾梢X: 0,
    尾梢Y: 0,
    左肩X: 0,
    左肩Z: 0,
    左肘X: 0,
    右肩X: 0,
    右肩Z: 0,
    右肘X: 0,
    左髋X: 0,
    左髋Z: 0,
    左膝X: 0,
    左踝X: 0,
    右髋X: 0,
    右髋Z: 0,
    右膝X: 0,
    右踝X: 0,
  };

  constructor() {
    super('npc_pangolin', '穿山甲', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.45 * k;
  }

  构建() {
    this.模型组.clear();
    this.预览土块池 = [];
    this.眼睑组 = [];
    this.尾骨组 = [];
    this.尾柄网 = null;
    this.姿态态.已初始化 = false;
    this.上帧直写团旋 = false;
    this.缩平.重置();
    this.尾鞭簧.重置(0);
    this.眨眼计时 = 1.6;

    const k = Number(this.参数.体格大小) || 1.0;
    const { 鳞甲色图, 鳞甲凹凸图, 腹皮色图 } = 获取穿山甲纹理套装();
    鳞甲色图.anisotropy = 4;
    鳞甲凹凸图.anisotropy = 4;
    腹皮色图.anisotropy = 4;

    const 重甲材 = new THREE.MeshPhysicalMaterial({
      map: 鳞甲色图,
      bumpMap: 鳞甲凹凸图,
      bumpScale: 0.075 * k,
      roughness: 0.44,
      metalness: 0.14,
      clearcoat: 0.28,
      clearcoatRoughness: 0.52,
    });
    const 深边甲材 = new THREE.MeshPhysicalMaterial({
      color: 0x6b3413,
      map: 鳞甲色图,
      bumpMap: 鳞甲凹凸图,
      bumpScale: 0.06 * k,
      roughness: 0.52,
      metalness: 0.12,
      clearcoat: 0.20,
      clearcoatRoughness: 0.6,
    });
    const 腹皮材 = new THREE.MeshStandardMaterial({
      map: 腹皮色图,
      roughness: 0.74,
      metalness: 0.02,
    });
    const 骨爪材 = new THREE.MeshPhysicalMaterial({
      color: 0xf5eedc,
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    });
    const 湿鼻材 = 光滑着色(0x1f1410);
    const 琥珀眼材 = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.48,
      roughness: 0.16,
    });
    const 瞳孔光点材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.1,
    });
    const 粉舌材 = 光滑着色(0xfb7185);

    // 精雕菱形角质鳞片几何（带倒角弧边，替换低模方锥）
    const 菱鳞形 = new THREE.Shape();
    菱鳞形.moveTo(0, -0.08 * k);
    菱鳞形.quadraticCurveTo(0.075 * k, -0.02 * k, 0.058 * k, 0.04 * k);
    菱鳞形.quadraticCurveTo(0.025 * k, 0.085 * k, 0, 0.095 * k);
    菱鳞形.quadraticCurveTo(-0.025 * k, 0.085 * k, -0.058 * k, 0.04 * k);
    菱鳞形.quadraticCurveTo(-0.075 * k, -0.02 * k, 0, -0.08 * k);
    const 大菱鳞几 = 居中挤出(菱鳞形, 0.028 * k, 0.008 * k, 0.007 * k, 2, 10);
    const 弯爪几 = 创建弯管几何(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.015 * k, 0.08 * k),
        new THREE.Vector3(0, -0.068 * k, 0.16 * k),
        new THREE.Vector3(0, -0.145 * k, 0.20 * k),
      ],
      0.036 * k,
      0.005 * k,
      14,
      8
    );
    const 短趾爪几 = 创建弯管几何(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.01 * k, 0.045 * k),
        new THREE.Vector3(0, -0.04 * k, 0.088 * k),
      ],
      0.025 * k,
      0.005 * k,
      10,
      7
    );
    const 护腕掌几 = 创建圆角方体几何(0.22 * k, 0.10 * k, 0.22 * k, 0.04 * k);

    this.总枢 = new THREE.Group();
    this.总枢.name = '穿山甲总枢';
    this.模型组.add(this.总枢);

    // 团身球心位于腰腹中央 (y = 0.62*k)，便于特殊攻击团球滚转且脚底贴地
    this.团身枢 = new THREE.Group();
    this.团身枢.name = '穿山甲团身枢';
    this.团身枢.position.set(0, 0.62 * k, 0);
    this.总枢.add(this.团身枢);

    this.躯干枢 = new THREE.Group();
    this.躯干枢.name = '穿山甲躯干枢';
    this.团身枢.add(this.躯干枢);

    // 饱满肚皮核心与弧形弓背底壳
    const 胖肚 = new THREE.Mesh(new THREE.SphereGeometry(0.46 * k, 20, 16), 腹皮材);
    胖肚.scale.set(0.98, 0.84, 1.24);
    胖肚.position.set(0, -0.04 * k, 0.02 * k);
    胖肚.castShadow = true;
    this.躯干枢.add(胖肚);

    const 背甲底 = new THREE.Mesh(
      new THREE.SphereGeometry(0.49 * k, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.60),
      重甲材
    );
    背甲底.scale.set(1.04, 0.88, 1.26);
    背甲底.position.set(0, 0.02 * k, 0);
    背甲底.castShadow = true;
    this.躯干枢.add(背甲底);

    // 6层层叠弓形大背甲片 + 每圈多枚立体倒角菱形鳞片
    for (let i = 0; i < 6; i++) {
      const tPos = i / 5;
      const 半径 = (0.45 - Math.abs(tPos - 0.42) * 0.14) * k;
      const 甲弧 = new THREE.Mesh(
        new THREE.CylinderGeometry(半径 * 0.94, 半径 * 1.06, 0.24 * k, 18, 1, false, -Math.PI * 0.62, Math.PI * 1.24),
        i % 2 === 0 ? 重甲材 : 深边甲材
      );
      甲弧.rotation.x = Math.PI * 0.5 + (tPos - 0.45) * 0.34;
      甲弧.scale.set(1.08, 1.0, 0.86);
      甲弧.position.set(0, (0.06 + Math.sin(tPos * Math.PI) * 0.12) * k, (0.34 - i * 0.14) * k);
      甲弧.castShadow = true;
      this.躯干枢.add(甲弧);

      // 沿弧线分布5片瓦叠角质大鳞片
      const 片角列 = i % 2 === 0 ? [-0.72, -0.36, 0, 0.36, 0.72] : [-0.54, -0.18, 0.18, 0.54];
      for (const ang of 片角列) {
        const 鳞 = new THREE.Mesh(大菱鳞几, i % 2 === 0 ? 深边甲材 : 重甲材);
        const 鳞半 = 半径 * 1.02;
        鳞.position.set(
          Math.sin(ang) * 鳞半 * 1.05,
          (0.06 + Math.sin(tPos * Math.PI) * 0.12) * k + Math.cos(ang) * 鳞半 * 0.86,
          (0.32 - i * 0.14) * k
        );
        鳞.rotation.set(-0.92 + (tPos - 0.45) * 0.22, 0, -ang * 0.88);
        鳞.scale.setScalar(1.15 - Math.abs(ang) * 0.25);
        鳞.castShadow = true;
        this.躯干枢.add(鳞);
      }
    }

    // 颈部与长吻护甲头颅
    this.颈枢 = new THREE.Group();
    this.颈枢.position.set(0, 0.10 * k, 0.46 * k);
    this.躯干枢.add(this.颈枢);

    const 颈环 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.30 * k, 0.24 * k, 14), 重甲材);
    颈环.rotation.x = Math.PI * 0.42;
    颈环.position.set(0, 0.02 * k, 0.06 * k);
    this.颈枢.add(颈环);

    this.头枢 = new THREE.Group();
    this.头枢.position.set(0, 0.04 * k, 0.14 * k);
    this.颈枢.add(this.头枢);

    const 颅顶 = new THREE.Mesh(new THREE.SphereGeometry(0.25 * k, 16, 14), 重甲材);
    颅顶.scale.set(0.95, 0.84, 1.25);
    颅顶.position.set(0, 0.04 * k, 0.08 * k);
    颅顶.castShadow = true;
    this.头枢.add(颅顶);

    // 额头瓦叠头甲片
    for (let i = 0; i < 3; i++) {
      const 额鳞 = new THREE.Mesh(大菱鳞几, i % 2 === 0 ? 深边甲材 : 重甲材);
      额鳞.scale.set(0.95 - i * 0.14, 0.85 - i * 0.12, 0.85);
      额鳞.position.set(0, (0.20 - i * 0.05) * k, (0.11 + i * 0.09) * k);
      额鳞.rotation.x = -1.12;
      this.头枢.add(额鳞);
    }

    // 柔和过渡的多截面长吻 + 鼻孔湿鼻垫
    const 长吻几 = 创建弯管几何(
      [
        new THREE.Vector3(0, 0.02 * k, 0.10 * k),
        new THREE.Vector3(0, -0.01 * k, 0.28 * k),
        new THREE.Vector3(0, -0.035 * k, 0.49 * k),
      ],
      0.18 * k,
      0.062 * k,
      14,
      12,
      (_u, ang) => 1 + 0.10 * Math.cos(ang * 2)
    );
    const 尖吻 = new THREE.Mesh(长吻几, 重甲材);
    尖吻.castShadow = true;
    this.头枢.add(尖吻);

    const 黑鼻头 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 12, 10), 湿鼻材);
    黑鼻头.scale.set(1.12, 0.86, 0.92);
    黑鼻头.position.set(0, -0.035 * k, 0.50 * k);
    this.头枢.add(黑鼻头);

    // 弯弧眉骨甲 + 眼眶 + 琥珀瞳孔 + 可眨眼睑 + 精雕小圆耳
    const 眉骨弧 = 创建弯管几何(
      [
        new THREE.Vector3(0, 0.01 * k, -0.07 * k),
        new THREE.Vector3(0.015 * k, 0.025 * k, 0),
        new THREE.Vector3(0, -0.01 * k, 0.08 * k),
      ],
      0.024 * k,
      0.018 * k,
      10,
      8
    );
    const 耳形 = new THREE.Shape();
    耳形.absarc(0, 0, 0.072 * k, 0, Math.PI * 2, false);
    const 护耳几 = 居中挤出(耳形, 0.024 * k, 0.008 * k, 0.007 * k, 2, 14);

    for (const sx of [-1, 1]) {
      const 眉甲 = new THREE.Mesh(眉骨弧, 深边甲材);
      眉甲.position.set(sx * 0.155 * k, 0.088 * k, 0.17 * k);
      眉甲.rotation.set(0.12, sx * -0.22, sx * -0.20);
      this.头枢.add(眉甲);

      const 眼眶 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 12, 10), 湿鼻材);
      眼眶.position.set(sx * 0.145 * k, 0.04 * k, 0.18 * k);
      this.头枢.add(眼眶);

      const 眼珠 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 10, 10), 琥珀眼材);
      眼珠.position.set(sx * 0.158 * k, 0.042 * k, 0.215 * k);
      this.头枢.add(眼珠);

      const 高光点 = new THREE.Mesh(new THREE.SphereGeometry(0.014 * k, 8, 6), 瞳孔光点材);
      高光点.position.set(sx * 0.165 * k, 0.056 * k, 0.244 * k);
      this.头枢.add(高光点);

      const 上眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.066 * k, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
        深边甲材
      );
      上眼睑.position.set(sx * 0.145 * k, 0.042 * k, 0.182 * k);
      上眼睑.rotation.x = -0.95;
      this.头枢.add(上眼睑);
      this.眼睑组.push(上眼睑);

      const 护耳 = new THREE.Mesh(护耳几, 深边甲材);
      护耳.rotation.set(0.15, sx * 1.15, sx * 0.35);
      护耳.position.set(sx * 0.225 * k, 0.08 * k, 0.02 * k);
      this.头枢.add(护耳);
    }

    // 可动下颚与伸缩粉长舌
    this.下颚枢 = new THREE.Group();
    this.下颚枢.position.set(0, -0.08 * k, 0.14 * k);
    this.头枢.add(this.下颚枢);

    const 下巴 = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * k, 0.18 * k, 8, 12), 腹皮材);
    下巴.rotation.x = Math.PI * 0.5;
    下巴.scale.set(1.0, 1.0, 0.58);
    下巴.position.set(0, -0.01 * k, 0.16 * k);
    this.下颚枢.add(下巴);

    this.粉舌 = new THREE.Mesh(new THREE.CapsuleGeometry(0.022 * k, 0.34 * k, 6, 10), 粉舌材);
    this.粉舌.rotation.x = Math.PI * 0.5;
    this.粉舌.position.set(0, 0.01 * k, 0.22 * k);
    this.粉舌.visible = false;
    this.下颚枢.add(this.粉舌);

    // 4段骨骼无缝蒙皮重甲穿山甲长尾（扁腹拱背流线尾体 + 11排错落瓦叠角质鳞片与侧缘锯齿 + 尾尖鳞）
    const 尾节偏移Z = [-0.30, -0.38, -0.36, -0.34];
    const 尾骨世界Z = [-0.30 * k, -0.68 * k, -1.04 * k, -1.38 * k];
    const 尾总长 = 1.28 * k;
    const 尾起Z = -0.30 * k;

    const 尾半宽 = (u: number) => (0.325 * Math.pow(Math.max(0.001, 1 - u * 0.90), 0.72)) * k;
    const 尾背高 = (u: number) => (0.21 * Math.pow(Math.max(0.001, 1 - u * 0.90), 0.72)) * k;

    const 轴段 = 36;
    const 径段 = 16;
    const 列数 = 径段 + 1;
    const 顶数 = (轴段 + 1) * 列数;
    const pos = new Float32Array(顶数 * 3);
    const uv = new Float32Array(顶数 * 2);
    const sIdx = new Uint16Array(顶数 * 4);
    const sWt = new Float32Array(顶数 * 4);
    const idxList: number[] = [];

    for (let i = 0; i <= 轴段; i++) {
      const u = i / 轴段;
      const z = 尾起Z - u * 尾总长;
      const 收尖 = u > 0.92 ? Math.max(0, 1 - (u - 0.92) / 0.08) : 1;
      const rx = 尾半宽(u) * 收尖;
      const ryTop = 尾背高(u) * 收尖;
      const ryBot = ryTop * 0.56; // 穿山甲尾巴典型上拱下平横截面

      let b0 = 0;
      let b1 = 1;
      let w1 = 0;
      for (let seg = 0; seg < 尾骨世界Z.length - 1; seg++) {
        const za = 尾骨世界Z[seg];
        const zb = 尾骨世界Z[seg + 1];
        if (z >= zb || seg === 尾骨世界Z.length - 2) {
          b0 = seg;
          b1 = seg + 1;
          w1 = Math.max(0, Math.min(1, (za - z) / Math.max(1e-5, za - zb)));
          break;
        }
      }
      const w0 = 1 - w1;

      for (let j = 0; j <= 径段; j++) {
        const vIdx = i * 列数 + j;
        const ang = (j / 径段) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const ry = sa >= 0 ? ryTop : ryBot;

        pos[vIdx * 3] = ca * rx;
        pos[vIdx * 3 + 1] = -0.02 * k + sa * ry;
        pos[vIdx * 3 + 2] = z;

        uv[vIdx * 2] = j / 径段;
        uv[vIdx * 2 + 1] = u * 1.4;

        sIdx[vIdx * 4] = b0;
        sIdx[vIdx * 4 + 1] = b1;
        sIdx[vIdx * 4 + 2] = 0;
        sIdx[vIdx * 4 + 3] = 0;

        sWt[vIdx * 4] = w0;
        sWt[vIdx * 4 + 1] = w1;
        sWt[vIdx * 4 + 2] = 0;
        sWt[vIdx * 4 + 3] = 0;
      }
    }

    for (let i = 0; i < 轴段; i++) {
      for (let j = 0; j < 径段; j++) {
        const a = i * 列数 + j;
        const b = a + 列数;
        const c = a + 1;
        const d = b + 1;
        idxList.push(a, c, b);
        idxList.push(c, d, b);
      }
    }

    const 尾体几何 = new THREE.BufferGeometry();
    尾体几何.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    尾体几何.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    尾体几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
    尾体几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWt, 4));
    尾体几何.setIndex(idxList);
    尾体几何.computeVertexNormals();

    // 缝合首尾经线与尾尖法线，消除接缝阴影
    const 尾法线 = 尾体几何.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= 轴段; i++) {
      if (i === 轴段) {
        for (let j = 0; j <= 径段; j++) 尾法线.setXYZ(i * 列数 + j, 0, 0, -1);
      } else {
        const i0 = i * 列数;
        const i1 = i * 列数 + 径段;
        const nx = 尾法线.getX(i0) + 尾法线.getX(i1);
        const ny = 尾法线.getY(i0) + 尾法线.getY(i1);
        const nz = 尾法线.getZ(i0) + 尾法线.getZ(i1);
        const nl = Math.hypot(nx, ny, nz) || 1;
        尾法线.setXYZ(i0, nx / nl, ny / nl, nz / nl);
        尾法线.setXYZ(i1, nx / nl, ny / nl, nz / nl);
      }
    }
    尾法线.needsUpdate = true;

    this.尾骨组 = [];
    for (let b = 0; b < 尾节偏移Z.length; b++) {
      const 骨 = new THREE.Bone();
      骨.name = `穿山甲尾骨_${b}`;
      骨.position.set(0, b === 0 ? -0.02 * k : 0, 尾节偏移Z[b] * k);
      if (b > 0) this.尾骨组[b - 1].add(骨);
      this.尾骨组.push(骨);
    }

    this.尾柄网 = new THREE.SkinnedMesh(尾体几何, 重甲材);
    this.尾柄网.name = '穿山甲长尾网';
    this.尾柄网.castShadow = true;
    this.尾柄网.receiveShadow = true;
    this.尾柄网.frustumCulled = false;
    this.尾柄网.add(this.尾骨组[0]);
    this.躯干枢.add(this.尾柄网);
    this.尾柄网.updateMatrixWorld(true);
    this.尾柄网.bind(new THREE.Skeleton(this.尾骨组));

    // 尾底浅黄软腹垫（与肚皮统一质感，仰翻或蜷球抬尾时清晰可见）
    for (let b = 0; b < 3; b++) {
      const uMid = (b * 0.36 + 0.18) / 1.28;
      const 腹垫 = new THREE.Mesh(
        new THREE.CapsuleGeometry(尾背高(uMid) * 0.44, 0.24 * k, 6, 10),
        腹皮材
      );
      腹垫.rotation.x = Math.PI * 0.5;
      腹垫.scale.set(1.52, 1.0, 0.58);
      腹垫.position.set(0, -尾背高(uMid) * 0.38, -0.18 * k);
      this.尾骨组[b].add(腹垫);
    }

    // 11排错落瓦叠角质大尾鳞（含侧缘锯齿鳞，俯视与侧视轮廓均饱满硬朗）
    const 鳞排表: { u: number; 角列: number[] }[] = [
      { u: 0.05, 角列: [-1.24, -0.62, 0, 0.62, 1.24] },
      { u: 0.14, 角列: [-0.94, -0.31, 0.31, 0.94] },
      { u: 0.23, 角列: [-1.20, -0.60, 0, 0.60, 1.20] },
      { u: 0.32, 角列: [-0.90, -0.30, 0.30, 0.90] },
      { u: 0.41, 角列: [-1.16, -0.58, 0, 0.58, 1.16] },
      { u: 0.50, 角列: [-0.86, -0.29, 0.29, 0.86] },
      { u: 0.59, 角列: [-1.10, -0.54, 0, 0.54, 1.10] },
      { u: 0.68, 角列: [-0.78, -0.26, 0.26, 0.78] },
      { u: 0.77, 角列: [-0.92, 0, 0.92] },
      { u: 0.85, 角列: [-0.52, 0.52] },
      { u: 0.92, 角列: [0] },
    ];

    鳞排表.forEach((row, rIdx) => {
      const zWorld = 尾起Z - row.u * 尾总长;
      let boneIdx = 0;
      for (let b = 尾骨世界Z.length - 1; b >= 0; b--) {
        if (zWorld <= 尾骨世界Z[b] + 0.04 * k || b === 0) {
          boneIdx = b;
          break;
        }
      }
      const zLocal = zWorld - 尾骨世界Z[boneIdx];
      const rx = 尾半宽(row.u);
      const ry = 尾背高(row.u);
      const 排缩 = 1.14 - row.u * 0.72;
      const 排材 = rIdx % 2 === 0 ? 深边甲材 : 重甲材;

      for (const ang of row.角列) {
        const 鳞架 = new THREE.Group();
        鳞架.position.set(0, 0, zLocal);
        鳞架.rotation.z = -ang;
        this.尾骨组[boneIdx].add(鳞架);

        const 弧径 = 1 / Math.hypot(Math.sin(ang) / Math.max(1e-4, rx), Math.cos(ang) / Math.max(1e-4, ry));
        const 鳞 = new THREE.Mesh(大菱鳞几, 排材);
        鳞.position.set(0, 弧径 * 0.86, 0);
        鳞.rotation.x = -1.22 + row.u * 0.14;
        const 边微缩 = ang === 0 ? 1.06 : 0.92 - Math.abs(ang) * 0.06;
        鳞.scale.set(排缩 * 边微缩 * 1.14, 排缩 * 边微缩 * 1.20, 排缩 * 0.96);
        鳞.castShadow = true;
        鳞架.add(鳞);
      }
    });

    // 尾梢收束尖甲片
    const 尾尖鳞 = new THREE.Mesh(大菱鳞几, 深边甲材);
    尾尖鳞.position.set(0, 0.012 * k, -0.17 * k);
    尾尖鳞.rotation.x = -1.46;
    尾尖鳞.scale.set(0.40, 0.60, 0.44);
    尾尖鳞.castShadow = true;
    this.尾骨组[3].add(尾尖鳞);

    // 双段粗壮前臂 + 圆角护腕 + 三趾弧形镰刀挖地大爪
    for (const [sx, 肩, 肘] of [
      [-1, this.左肩枢, this.左肘枢],
      [1, this.右肩枢, this.右肘枢],
    ] as const) {
      肩.position.set(sx * 0.40 * k, -0.02 * k, 0.26 * k);
      this.躯干枢.add(肩);

      const 肩甲 = new THREE.Mesh(new THREE.SphereGeometry(0.15 * k, 12, 10), 深边甲材);
      肩甲.scale.set(1.05, 1.15, 1.0);
      肩.add(肩甲);

      const 上臂 = new THREE.Mesh(new THREE.CapsuleGeometry(0.095 * k, 0.18 * k, 8, 12), 重甲材);
      上臂.position.set(0, -0.12 * k, 0.02 * k);
      上臂.castShadow = true;
      肩.add(上臂);

      肘.position.set(0, -0.22 * k, 0.04 * k);
      肩.add(肘);

      const 前臂 = new THREE.Mesh(new THREE.CapsuleGeometry(0.092 * k, 0.14 * k, 8, 12), 腹皮材);
      前臂.position.set(0, -0.09 * k, 0.03 * k);
      肘.add(前臂);

      const 护腕 = new THREE.Mesh(护腕掌几, 深边甲材);
      护腕.position.set(0, -0.16 * k, 0.04 * k);
      肘.add(护腕);

      for (let c = -1; c <= 1; c++) {
        const 弯爪 = new THREE.Mesh(弯爪几, 骨爪材);
        弯爪.position.set(c * 0.056 * k, -0.18 * k, 0.09 * k);
        弯爪.scale.setScalar(c === 0 ? 1.06 : 0.86);
        弯爪.rotation.y = c * 0.14;
        弯爪.castShadow = true;
        肘.add(弯爪);
      }
    }

    // 三段粗短后腿（胶囊肌肉+倒角足甲+弯爪）
    for (const [sx, 髋, 膝, 踝] of [
      [-1, this.左髋枢, this.左膝枢, this.左踝枢],
      [1, this.右髋枢, this.右膝枢, this.右踝枢],
    ] as const) {
      髋.position.set(sx * 0.31 * k, -0.06 * k, -0.18 * k);
      this.躯干枢.add(髋);

      const 股肉 = new THREE.Mesh(new THREE.SphereGeometry(0.17 * k, 12, 10), 重甲材);
      股肉.scale.set(0.95, 1.25, 1.1);
      股肉.position.set(0, -0.10 * k, 0);
      股肉.castShadow = true;
      髋.add(股肉);

      膝.position.set(0, -0.24 * k, 0.02 * k);
      髋.add(膝);

      const 小腿 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105 * k, 0.14 * k, 8, 12), 腹皮材);
      小腿.position.set(0, -0.10 * k, 0);
      膝.add(小腿);

      踝.position.set(0, -0.19 * k, 0.02 * k);
      膝.add(踝);

      const 足掌 = new THREE.Mesh(护腕掌几, 深边甲材);
      足掌.scale.set(1.05, 0.82, 1.24);
      足掌.position.set(0, -0.02 * k, 0.04 * k);
      足掌.castShadow = true;
      踝.add(足掌);

      for (let c = -1; c <= 1; c++) {
        const 短爪 = new THREE.Mesh(短趾爪几, 骨爪材);
        短爪.position.set(c * 0.045 * k, -0.035 * k, 0.13 * k);
        踝.add(短爪);
      }
    }

    // 尾气挂点
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, -0.08 * k, -0.68 * k);
    this.躯干枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 预览专用碎石土块池（特殊攻击滚撞时向后扬尘飞溅）
    const 碎土材 = 粗糙着色(0x92400e);
    const 碎石材 = 粗糙着色(0x57534e);
    const 块几 = new THREE.DodecahedronGeometry(0.085 * k, 0);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(块几, i % 2 === 0 ? 碎土材 : 碎石材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览土块池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.55,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 11.2 : 8.4) * 活 : 2.2;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 8, dt);
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.15) / 1.15 : 0;

    let 目躯Y = 0;
    let 目躯Z = 0;
    let 目躯旋X = 0.08;
    let 目躯旋Y = 0;
    let 目躯旋Z = -惯.有效侧偏 * 0.22;
    let 目团旋X = 0;
    let 直写团旋 = false;
    let 目颈旋X = -0.10;
    let 目头旋X = 0.04;
    let 目头旋Y = 0;
    let 目颚旋X = 0.04;
    let 露舌 = false;
    let 舌伸 = 1.0;

    let 目尾基X = -0.14;
    let 目尾基Y = 0;
    let 目尾中X = 0.04;
    let 目尾中Y = 0;
    let 目尾梢X = 0.10;
    let 目尾梢Y = 0;

    let 目左肩X = -0.25;
    let 目左肩Z = -0.14;
    let 目左肘X = -0.68;
    let 目右肩X = -0.25;
    let 目右肩Z = 0.14;
    let 目右肘X = -0.68;

    let 目左髋X = -0.22;
    let 目左髋Z = -0.06;
    let 目左膝X = 0.44;
    let 目左踝X = -0.22;
    let 目右髋X = -0.22;
    let 目右髋Z = 0.06;
    let 目右膝X = 0.44;
    let 目右踝X = -0.22;

    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    if (是死亡) {
      // 非循环死亡：抽搐仰翻 -> 侧倒四脚朝天摊开彻底不动
      const d = 亡态.终倒;
      目躯Y = (-0.06 * 亡态.蓄 - 0.14 * d + 0.08 * 亡态.弹) * k;
      目躯Z = -0.20 * d * k;
      目躯旋X = -0.25 * 亡态.蓄;
      目躯旋Z = 2.15 * d;
      目颈旋X = 0.35 * d;
      目头旋X = 0.25 * d;
      目颚旋X = 0.38 * d;
      露舌 = d > 0.25;
      舌伸 = 0.8 * d;
      目尾基X = -0.45 * d;
      目尾中X = -0.35 * d;
      目左肩X = -0.75 * d;
      目右肩X = -0.45 * d;
      目左肩Z = -0.55 * d;
      目右肩Z = 0.55 * d;
      目左肘X = -0.20 * d;
      目右肘X = -0.20 * d;
      目左髋X = -0.55 * d;
      目右髋X = -0.42 * d;
      目左膝X = 0.25;
      目右膝X = 0.18;
    } else if (是复活) {
      // 复活入场：甲球钻土滚跃出坑 -> 凌空猛然炸甲伸爪落地
      if (复相 < 0.58) {
        const p = 复相 / 0.58;
        const 跃 = Math.sin(p * Math.PI);
        目躯Y = (-0.28 * (1 - p) + 0.72 * 跃) * k;
        目躯Z = (-0.52 * (1 - p)) * k;
        直写团旋 = true;
        目团旋X = p * Math.PI * 2;
        目颈旋X = 0.85 * (1 - p);
        目头旋X = 0.72 * (1 - p);
        目尾基X = -0.82 * (1 - p);
        目尾中X = -0.95 * (1 - p);
        目尾梢X = -0.85 * (1 - p);
        目左肩X = -1.15 * (1 - p);
        目右肩X = -1.15 * (1 - p);
        目左肘X = -1.55 * (1 - p);
        目右肘X = -1.55 * (1 - p);
        目左髋X = -1.05 * (1 - p);
        目右髋X = -1.05 * (1 - p);
        目左膝X = 1.65 * (1 - p) + 0.44 * p;
        目右膝X = 1.65 * (1 - p) + 0.44 * p;
      } else {
        const q = (复相 - 0.58) / 0.42;
        const 展 = Math.sin(q * Math.PI);
        目躯Y = 0.18 * 展 * k;
        目躯旋X = -0.38 * 展;
        目左肩X = -1.65 * 展;
        目右肩X = -1.65 * 展;
        目左肩Z = -0.55 * 展 - 0.14;
        目右肩Z = 0.55 * 展 + 0.14;
        目尾基X = 0.45 * 展;
        目颚旋X = 0.45 * 展;
        露舌 = 展 > 0.3;
      }
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是特攻) {
      // 特殊攻击（缩球陀螺狂撞）：缩甲合拢成球 -> 高速向前滚压弹跳撞击 -> 弹跳展甲收势
      if (特相 < 0.28) {
        const p = 特相 / 0.28;
        目躯Y = (-0.08 * p) * k;
        目颈旋X = 0.78 * p;
        目头旋X = 0.75 * p;
        目尾基X = -0.78 * p;
        目尾中X = -0.92 * p;
        目尾梢X = -0.85 * p;
        目左肩X = -1.15 * p;
        目右肩X = -1.15 * p;
        目左肘X = -1.55 * p;
        目右肘X = -1.55 * p;
        目左髋X = -0.95 * p;
        目右髋X = -0.95 * p;
        目左膝X = 1.55 * p;
        目右膝X = 1.55 * p;
        缩X = 1 + 0.08 * p;
        缩Y = 1 - 0.06 * p;
        缩Z = 1 - 0.12 * p;
      } else if (特相 < 0.78) {
        const r = (特相 - 0.28) / 0.50;
        const 跳 = Math.abs(Math.sin(r * Math.PI * 3));
        const 冲 = Math.sin(r * Math.PI);
        目躯Y = (0.04 + 0.24 * 跳) * k;
        目躯Z = 0.48 * 冲 * k;
        直写团旋 = true;
        目团旋X = r * Math.PI * 6;
        目颈旋X = 0.85;
        目头旋X = 0.80;
        目尾基X = -0.82;
        目尾中X = -0.96;
        目尾梢X = -0.88;
        目左肩X = -1.25;
        目右肩X = -1.25;
        目左肘X = -1.65;
        目右肘X = -1.65;
        目左髋X = -1.05;
        目右髋X = -1.05;
        目左膝X = 1.65;
        目右膝X = 1.65;
        缩X = 1.08;
        缩Y = 0.96;
        缩Z = 0.92;
      } else {
        const s = (特相 - 0.78) / 0.22;
        const 崩 = Math.sin(s * Math.PI);
        目躯Y = 0.22 * 崩 * k;
        目躯旋X = -0.35 * 崩;
        目左肩X = -1.45 * 崩;
        目右肩X = -1.45 * 崩;
        目左肩Z = -0.45 * 崩 - 0.14;
        目右肩Z = 0.45 * 崩 + 0.14;
        目尾基X = 0.38 * 崩;
      }
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是攻) {
      // 高张力单爪疾刺：沉蹲压尾拧腰蓄力 -> 暴发前扑单爪直刺震定 -> 回防
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.68);
      const 侧 = 是左攻 ? 1 : -1;
      目躯Y = (-0.04 * 蓄 - 0.02 * 刺) * k;
      目躯Z = (-0.18 * 蓄 + 0.54 * 刺) * k;
      目躯旋X = -0.32 * 蓄 + 0.36 * 刺;
      目躯旋Y = 侧 * (-0.58 * 蓄 + 0.72 * 刺);
      目躯旋Z += 侧 * (0.14 * 蓄 - 0.16 * 刺) + 震 * 0.035;
      缩X = 1 + 0.10 * 蓄 - 0.06 * 刺;
      缩Y = 1 - 0.10 * 蓄 - 0.04 * 刺;
      缩Z = 1 + 0.08 * 蓄 + 0.12 * 刺;
      目颈旋X = 0.18 * 蓄 - 0.24 * 刺;
      目头旋Y = -目躯旋Y * 0.5;
      目尾基X = 0.30 * 蓄 - 0.26 * 刺;
      目尾中X = 0.20 * 蓄 - 0.18 * 刺;
      目颚旋X = 0.04 + 0.42 * 刺;

      const 爪肩X = 0.48 * 蓄 - 1.78 * 刺;
      const 爪肩Z = 侧 * (-0.34 * 蓄 - 0.12 * 刺);
      const 爪肘X = -1.96 * 蓄 - 0.04 * 刺;
      const 护肩X = -0.82 * 蓄 - 0.52 * 刺;
      const 护肩Z = 侧 * (-0.12 * 蓄 - 0.10 * 刺);
      const 护肘X = -1.42 * 蓄 - 1.55 * 刺;

      if (侧 > 0) {
        目左肩X = 爪肩X;
        目左肩Z = -0.14 + 爪肩Z;
        目左肘X = 爪肘X;
        目右肩X = 护肩X;
        目右肩Z = 0.14 + 护肩Z;
        目右肘X = 护肘X;
      } else {
        目右肩X = 爪肩X;
        目右肩Z = 0.14 + 爪肩Z;
        目右肘X = 爪肘X;
        目左肩X = 护肩X;
        目左肩Z = -0.14 + 护肩Z;
        目左肘X = 护肘X;
      }

      const 顺步 = -0.22 - 0.36 * 蓄 - 0.34 * 刺;
      const 蹬步 = -0.22 - 0.38 * 蓄 + 0.32 * 刺;
      if (侧 > 0) {
        目右髋X = 顺步;
        目右膝X = 0.44 + 0.62 * 蓄 + 0.48 * 刺;
        目左髋X = 蹬步;
        目左膝X = 0.44 + 0.66 * 蓄 + 0.08 * 刺;
      } else {
        目左髋X = 顺步;
        目左膝X = 0.44 + 0.62 * 蓄 + 0.48 * 刺;
        目右髋X = 蹬步;
        目右膝X = 0.44 + 0.66 * 蓄 + 0.08 * 刺;
      }
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是嘲讽) {
      // 撑尾直立挥双大爪，伸出粉长舌乱甩嘲讽
      const 晃 = Math.sin(t * 7.5);
      目躯Y = 0.18 * k;
      目躯旋X = -0.68;
      目躯旋Z += 晃 * 0.14;
      目颈旋X = 0.42;
      目头旋Y = Math.sin(t * 6) * 0.32;
      目颚旋X = 0.36;
      露舌 = true;
      舌伸 = 0.85 + 0.45 * Math.abs(Math.sin(t * 14));
      目尾基X = 0.55;
      目尾中X = 0.28;
      目左肩X = -1.25 + 晃 * 0.48;
      目右肩X = -1.25 - 晃 * 0.48;
      目左肩Z = -0.45;
      目右肩Z = 0.45;
      目左肘X = -0.85;
      目右肘X = -0.85;
      目左髋X = 0.32;
      目右髋X = 0.32;
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (是笑话) {
      // 仰天翻肚打滚四爪朝天乱蹬
      const 踢 = Math.sin(t * 14);
      目躯Y = 0.08 * k;
      目躯旋X = 0.10;
      目躯旋Z = 3.05 + 踢 * 0.18;
      目颚旋X = 0.38;
      露舌 = true;
      舌伸 = 1.1;
      目左肩X = -0.85 + 踢 * 0.55;
      目右肩X = -0.85 - 踢 * 0.55;
      目左髋X = -0.55 - 踢 * 0.50;
      目右髋X = -0.55 + 踢 * 0.50;
    } else if (是跳舞) {
      const 舞 = Math.sin(t * 6.8);
      目躯Y = (0.14 + Math.abs(舞) * 0.12) * k;
      目躯旋X = -0.55;
      目躯旋Z += 舞 * 0.22;
      目尾基Y = -舞 * 0.42;
      目尾中Y = -舞 * 0.45;
      目左肩X = -1.35 + 舞 * 0.55;
      目右肩X = -1.35 - 舞 * 0.55;
      目左肘X = -0.95;
      目右肘X = -0.95;
      目左髋X = 0.28;
      目右髋X = 0.28;
    } else if (是庆祝) {
      const 跃 = Math.max(0, Math.sin(t * 7.2));
      目躯Y = (0.14 + 跃 * 0.36) * k;
      目躯旋X = -0.52;
      目左肩X = -2.05;
      目右肩X = -2.05;
      目左肩Z = -0.45;
      目右肩Z = 0.45;
      目颚旋X = 0.35 * 跃;
    } else if (是吟唱) {
      目躯Y = (0.04 + Math.sin(t * 3.2) * 0.04) * k;
      目躯旋X = -0.35;
      目颈旋X = 0.15;
      目头旋X = -0.25;
      目左肩X = -1.55;
      目右肩X = -1.55;
      目左肘X = -0.45;
      目右肘X = -0.45;
    } else if (是眩晕 || 是失控) {
      目躯旋Z += Math.sin(t * 10) * 0.30;
      目头旋Y = Math.sin(t * 8) * 0.45;
      目尾基Y = Math.sin(t * 9) * 0.42;
      露舌 = true;
      舌伸 = 0.9;
    } else if (是急停) {
      目躯Y = -0.10 * k;
      目躯旋X = -0.22;
      目左肩X = -0.65;
      目右肩X = -0.65;
      目左肘X = -0.25;
      目右肘X = -0.25;
      目左髋X = -0.48;
      目右髋X = -0.48;
      目左膝X = 0.88;
      目右膝X = 0.88;
      目左踝X = -(目左髋X + 目左膝X);
      目右踝X = -(目右髋X + 目右膝X);
    } else if (走跑中) {
      // 低伏敏捷碎步迈爪，长尾S形交错扫地
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.25 : 1.0;
      目躯Y = Math.abs(s) * 0.08 * k;
      目躯旋X = (是倒车 ? -0.06 : 0.16) * 急;
      目躯旋Y = c * 0.14;
      目躯旋Z += s * 0.10;
      目尾基Y = -c * 0.28;
      目尾中Y = -Math.cos(this.步态相 - 0.8) * 0.34;
      目尾梢Y = -Math.cos(this.步态相 - 1.5) * 0.38;
      目左肩X = -0.25 + c * 0.65 * 急;
      目右肩X = -0.25 - c * 0.65 * 急;
      目左肘X = -0.62 - Math.max(0, s) * 0.35;
      目右肘X = -0.62 - Math.max(0, -s) * 0.35;
      目左髋X = -0.22 - c * 0.52 * 急;
      目右髋X = -0.22 + c * 0.52 * 急;
      目左膝X = 0.44 + Math.max(0, -s) * 0.48;
      目右膝X = 0.44 + Math.max(0, s) * 0.48;
      目左踝X = -(目左髋X + 目左膝X) * 0.85;
      目右踝X = -(目右髋X + 目右膝X) * 0.85;
    } else {
      // 待机呼吸：轻微拱背抽鼻，偶尔甩甩尾巴和长舌头
      const 息 = Math.sin(t * 2.5);
      const 嗅 = Math.sin(t * 6.5) * Math.max(0, Math.sin(t * 1.1));
      目躯Y = 息 * 0.02 * k;
      目颈旋X = -0.10 + 嗅 * 0.12;
      目头旋Y = Math.sin(t * 1.1) * 0.18;
      目尾基Y = Math.sin(t * 1.8) * 0.14;
      目尾中Y = Math.sin(t * 1.8 - 0.7) * 0.18;
      目尾梢Y = Math.sin(t * 1.8 - 1.4) * 0.22;
      露舌 = Math.sin(t * 0.9) > 0.72;
      舌伸 = 0.75;
    }

    if (是飞天) {
      目躯Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目躯旋Z += -重创.推向 * 0.35 * 重创.包络;
      缩X *= 1 + 0.16 * 重创.扁压;
      缩Y *= 1 - 0.18 * 重创.扁压;
      缩Z *= 1 + 0.16 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 32 : 是复活 || 是特攻 ? 20 : 走跑中 ? 13 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    if (!直写团旋 && this.上帧直写团旋) {
      p.团旋X = 归一化角(p.团旋X);
    }
    this.上帧直写团旋 = 直写团旋;

    const 尾鞭惯 = this.尾鞭簧.步进(-惯.有效侧偏 * 0.34 - 惯.转向变化率 * 0.03, dt);

    p.躯Y = 混(p.躯Y, 目躯Y);
    p.躯Z = 混(p.躯Z, 目躯Z);
    p.躯旋X = 混(p.躯旋X, 目躯旋X);
    p.躯旋Y = 混(p.躯旋Y, 目躯旋Y);
    p.躯旋Z = 混(p.躯旋Z, 目躯旋Z);
    p.团旋X = 直写团旋 ? 目团旋X : 混(p.团旋X, 目团旋X);
    p.颈旋X = 混(p.颈旋X, 目颈旋X);
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.颚旋X = 混(p.颚旋X, 目颚旋X);
    p.尾基X = 混(p.尾基X, 目尾基X);
    p.尾基Y = 混(p.尾基Y, 目尾基Y + 尾鞭惯 * 0.6);
    p.尾中X = 混(p.尾中X, 目尾中X);
    p.尾中Y = 混(p.尾中Y, 目尾中Y + 尾鞭惯 * 0.9);
    p.尾梢X = 混(p.尾梢X, 目尾梢X);
    p.尾梢Y = 混(p.尾梢Y, 目尾梢Y + 尾鞭惯 * 1.1);
    p.左肩X = 混(p.左肩X, 目左肩X);
    p.左肩Z = 混(p.左肩Z, 目左肩Z);
    p.左肘X = 混(p.左肘X, 目左肘X);
    p.右肩X = 混(p.右肩X, 目右肩X);
    p.右肩Z = 混(p.右肩Z, 目右肩Z);
    p.右肘X = 混(p.右肘X, 目右肘X);
    p.左髋X = 混(p.左髋X, 目左髋X);
    p.左髋Z = 混(p.左髋Z, 目左髋Z);
    p.左膝X = 混(p.左膝X, 目左膝X);
    p.左踝X = 混(p.左踝X, 目左踝X);
    p.右髋X = 混(p.右髋X, 目右髋X);
    p.右髋Z = 混(p.右髋Z, 目右髋Z);
    p.右膝X = 混(p.右膝X, 目右膝X);
    p.右踝X = 混(p.右踝X, 目右踝X);

    this.总枢.position.set(0, p.躯Y, p.躯Z);
    this.总枢.rotation.set(p.躯旋X, p.躯旋Y, p.躯旋Z);
    this.缩平.步进应用(this.总枢, 缩X, 缩Y, 缩Z, 16, dt);

    // 自然眨眼与受击/死亡闭眼
    this.眨眼计时 -= dt;
    if (this.眨眼计时 < -0.14) this.眨眼计时 = 2.0 + Math.sin(t * 2.1) * 0.8;
    const 闭眼度 = 是死亡 ? 1.0 : 重创.激活 ? 0.9 : this.眨眼计时 < 0 ? 1.0 : 0;
    const 睑角 = -0.95 + 闭眼度 * 1.15;
    for (const 睑 of this.眼睑组) {
      睑.rotation.x = 睑角;
    }

    this.团身枢.rotation.x = p.团旋X;
    this.颈枢.rotation.x = p.颈旋X;
    this.头枢.rotation.set(p.头旋X, p.头旋Y, 0);
    this.下颚枢.rotation.x = p.颚旋X;
    if (this.粉舌) {
      this.粉舌.visible = 露舌;
      this.粉舌.scale.set(1, 舌伸, 1);
    }

    if (this.尾骨组.length === 4) {
      this.尾骨组[0].rotation.set(p.尾基X, p.尾基Y, 0);
      this.尾骨组[1].rotation.set(p.尾中X * 0.72, p.尾中Y * 0.72, 0);
      this.尾骨组[2].rotation.set(p.尾中X * 0.36 + p.尾梢X * 0.56, p.尾中Y * 0.36 + p.尾梢Y * 0.56, 0);
      this.尾骨组[3].rotation.set(p.尾梢X * 0.54, p.尾梢Y * 0.54, 0);
    }

    this.左肩枢.rotation.set(p.左肩X, 0, p.左肩Z);
    this.左肘枢.rotation.x = p.左肘X;
    this.右肩枢.rotation.set(p.右肩X, 0, p.右肩Z);
    this.右肘枢.rotation.x = p.右肘X;

    this.左髋枢.rotation.set(p.左髋X, 0, p.左髋Z);
    this.左膝枢.rotation.x = p.左膝X;
    this.左踝枢.rotation.x = p.左踝X;
    this.右髋枢.rotation.set(p.右髋X, 0, p.右髋Z);
    this.右膝枢.rotation.x = p.右膝X;
    this.右踝枢.rotation.x = p.右踝X;

    // 特殊攻击陀螺滚动期间向后喷飞碎土石块（导出模型时不打包）
    if (!环境 && 是特攻 && 特相 >= 0.28 && 特相 <= 0.78) {
      this.预览喷土计时 += dt;
      if (this.预览喷土计时 >= 0.045) {
        this.预览喷土计时 = 0;
        const 块 = this.预览土块池.find((d) => d.life <= 0) || this.预览土块池[0];
        if (块) {
          块.x = (Math.random() - 0.5) * 0.42 * k;
          块.y = 0.10 * k;
          块.z = (p.躯Z - 0.18 * k);
          块.vx = (Math.random() - 0.5) * 2.4;
          块.vy = 2.6 + Math.random() * 2.2;
          块.vz = -(2.4 + Math.random() * 2.2);
          块.maxLife = 0.52;
          块.life = 块.maxLife;
        }
      }
    }

    for (const d of this.预览土块池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 13 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.05 * k) {
          d.y = 0.05 * k;
          d.vy = Math.abs(d.vy) * 0.25;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 12 * dt;
        d.mesh.rotation.z += 9 * dt;
        d.mesh.scale.setScalar(0.55 + 0.65 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 6. 红豆小蘑菇（严格还原设定图：粉樱花大伞帽 + 放射菌褶 + 肉粉胖脸猫嘴大眼腮红 + 梨形菌身 + 身旁红豆樱花奶茶杯）
// ==========================================
interface 小蘑菇纹理套装 {
  樱粉伞帽图: THREE.CanvasTexture;
  菌褶底图: THREE.CanvasTexture;
}

let 缓存小蘑菇纹理: 小蘑菇纹理套装 | null = null;

function 获取小蘑菇纹理套装(): 小蘑菇纹理套装 {
  if (缓存小蘑菇纹理) return 缓存小蘑菇纹理;

  // 1. 樱粉蘑菇大伞帽贴图（UV中线 u=0.5 对准正前方）
  const 帽画 = document.createElement('canvas');
  帽画.width = 1024;
  帽画.height = 512;
  const ctx = 帽画.getContext('2d')!;

  // 竖向渐变：顶部(y=0, v=1)粉白柔光 -> 中部(#f9a8d4)樱粉 -> 外檐(#f48fb1) -> 底部深酒红收边(#581c28)
  const 底渐 = ctx.createLinearGradient(0, 0, 0, 512);
  底渐.addColorStop(0.0, '#fbcfe8');
  底渐.addColorStop(0.45, '#f9a8d4');
  底渐.addColorStop(0.84, '#f48fb1');
  底渐.addColorStop(0.91, '#7f1d38');
  底渐.addColorStop(1.0, '#4c0519');
  ctx.fillStyle = 底渐;
  ctx.fillRect(0, 0, 1024, 512);

  // 伞檐柔和浅色折光带与深酒红轮廓边界
  ctx.fillStyle = 'rgba(255, 240, 247, 0.28)';
  ctx.fillRect(0, 424, 1024, 20);
  ctx.fillStyle = '#4c0519';
  ctx.fillRect(0, 456, 1024, 56);

  // 左上方斜椭圆形软高光白斑（贴合原图左上白光）
  ctx.save();
  ctx.translate(328, 178);
  ctx.rotate(-0.56);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 绘制五瓣白色小樱花辅助函数
  const 画五瓣樱花 = (cx: number, cy: number, 半径: number, 转角 = 0, 花色 = '#ffffff', 边色 = 'rgba(244, 114, 182, 0.45)') => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(转角);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.fillStyle = 花色;
      ctx.strokeStyle = 边色;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-半径 * 0.42, -半径 * 0.45, -半径 * 0.48, -半径 * 0.96, -半径 * 0.14, -半径);
      ctx.lineTo(0, -半径 * 0.82);
      ctx.lineTo(半径 * 0.14, -半径);
      ctx.bezierCurveTo(半径 * 0.48, -半径 * 0.96, 半径 * 0.42, -半径 * 0.45, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // 浅粉花蕊心
    ctx.fillStyle = '#f9a8d4';
    ctx.beginPath();
    ctx.arc(0, 0, 半径 * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#be185d';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 半径 * 0.25, Math.sin(a) * 半径 * 0.25, 半径 * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const 画粉花苞 = (cx: number, cy: number, 半径: number, 转角: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(转角);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(0, 0, 半径 * 0.62, 半径, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.ellipse(-半径 * 0.15, -半径 * 0.2, 半径 * 0.28, 半径 * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // 正面左侧（u=0.26..0.48 -> x=270..490）斜伸褐红樱花枝干
  ctx.strokeStyle = '#6b2c2a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(265, 360);
  ctx.quadraticCurveTo(368, 240, 488, 128);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(322, 298);
  ctx.lineTo(312, 224);
  ctx.moveTo(392, 220);
  ctx.lineTo(446, 238);
  ctx.moveTo(436, 178);
  ctx.lineTo(426, 122);
  ctx.stroke();

  // 左枝成簇白樱花与粉红花苞
  画五瓣樱花(338, 292, 34, 0.2);
  画五瓣樱花(380, 266, 30, 0.8);
  画五瓣樱花(442, 198, 28, -0.3);
  画五瓣樱花(314, 244, 24, 0.5);
  画五瓣樱花(418, 242, 20, 1.1);
  画粉花苞(494, 124, 14, 0.6);
  画粉花苞(424, 118, 12, -0.2);
  画粉花苞(308, 206, 13, -0.4);
  画粉花苞(356, 336, 11, 0.9);

  // 正面右侧（u=0.56..0.76 -> x=575..780）成簇白樱花与浅粉花瓣
  画五瓣樱花(632, 292, 42, 0.15);
  画五瓣樱花(696, 232, 38, 0.65);
  画五瓣樱花(726, 314, 40, -0.25);
  画五瓣樱花(668, 352, 24, 0.95);
  画粉花苞(652, 162, 16, -0.7);
  画粉花苞(734, 178, 14, 0.4);
  画粉花苞(602, 212, 12, 0.2);

  // 背面两侧也点缀连贯樱枝与樱花，360度看都有花朵
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(48, 330);
  ctx.quadraticCurveTo(132, 226, 198, 160);
  ctx.moveTo(860, 340);
  ctx.quadraticCurveTo(920, 248, 992, 178);
  ctx.stroke();
  画五瓣樱花(116, 262, 34, 0.4);
  画五瓣樱花(172, 204, 28, -0.3);
  画粉花苞(206, 152, 12, 0.5);
  画五瓣樱花(918, 268, 36, 0.2);
  画五瓣樱花(872, 312, 26, 0.9);
  画粉花苞(996, 172, 13, -0.4);

  // 2. 伞底放射菌褶贴图（外圈深酒红，里圈乳粉放射纹）
  const 褶画 = document.createElement('canvas');
  褶画.width = 512;
  褶画.height = 512;
  const gCtx = 褶画.getContext('2d')!;
  const 褶渐 = gCtx.createRadialGradient(256, 256, 62, 256, 256, 256);
  褶渐.addColorStop(0.0, '#fce7f3');
  褶渐.addColorStop(0.68, '#fbcfe8');
  褶渐.addColorStop(0.84, '#f472b6');
  褶渐.addColorStop(0.92, '#7f1d38');
  褶渐.addColorStop(1.0, '#4c0519');
  gCtx.fillStyle = 褶渐;
  gCtx.fillRect(0, 0, 512, 512);

  gCtx.strokeStyle = 'rgba(131, 24, 67, 0.36)';
  gCtx.lineWidth = 3;
  for (let i = 0; i < 42; i++) {
    const a = (i * Math.PI * 2) / 42;
    gCtx.beginPath();
    gCtx.moveTo(256 + Math.cos(a) * 68, 256 + Math.sin(a) * 68);
    gCtx.lineTo(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218);
    gCtx.stroke();
  }

  const 转纹理 = (c: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存小蘑菇纹理 = {
    樱粉伞帽图: 转纹理(帽画),
    菌褶底图: 转纹理(褶画),
  };
  return 缓存小蘑菇纹理;
}

interface 珍珠弹粒 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 红豆小蘑菇模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 菌身枢 = new THREE.Group();
  private 头脸枢 = new THREE.Group();
  private 头帽枢 = new THREE.Group();
  private 眼睑组: THREE.Mesh[] = [];
  private 眨眼计时 = 1.9;
  private 左小手枢 = new THREE.Group();
  private 右小手枢 = new THREE.Group();
  private 左小脚枢 = new THREE.Group();
  private 右小脚枢 = new THREE.Group();

  private 奶茶杯枢 = new THREE.Group();
  private 杯盖枢 = new THREE.Group();
  private 珍珠群: THREE.Mesh[] = [];
  private 珍珠基Y: number[] = [];

  private 尾气挂点 = new THREE.Object3D();
  private 预览珍珠池: 珍珠弹粒[] = [];
  private 预览射弹计时 = 0;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 缩平 = new 平滑体积缩放();
  private 帽旋相 = new 平滑相位积分器(0);
  private 盖弹簧 = new 二阶惯性弹簧(0, 130, 11);
  private 奶液簧 = new 二阶惯性弹簧(0, 95, 9);
  private 上帧直写帽旋 = false;
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    身Y: 0,
    身Z: 0,
    身旋X: 0,
    身旋Y: 0,
    身旋Z: 0,
    头旋X: 0,
    头旋Y: 0,
    帽旋X: 0,
    帽旋Z: 0,
    帽旋Y: 0,
    左手X: 0,
    左手Z: 0,
    右手X: 0,
    右手Z: 0,
    左脚X: 0,
    右脚X: 0,
    杯X: 0,
    杯Y: 0,
    杯Z: 0,
    杯旋X: 0,
    杯旋Y: 0,
    杯旋Z: 0,
    盖旋Z: 0,
  };

  constructor() {
    super('npc_red_mushroom', '红豆小蘑菇', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.38 * k;
  }

  构建() {
    this.模型组.clear();
    this.珍珠群 = [];
    this.珍珠基Y = [];
    this.眼睑组 = [];
    this.预览珍珠池 = [];
    this.姿态态.已初始化 = false;
    this.上帧直写帽旋 = false;
    this.缩平.重置();
    this.帽旋相.重置(0);
    this.盖弹簧.重置(0);
    this.奶液簧.重置(0);
    this.眨眼计时 = 1.9;

    const k = Number(this.参数.体格大小) || 1.0;
    const { 樱粉伞帽图, 菌褶底图 } = 获取小蘑菇纹理套装();

    const 伞帽材 = new THREE.MeshPhysicalMaterial({
      map: 樱粉伞帽图,
      roughness: 0.36,
      metalness: 0.03,
      clearcoat: 0.25,
      clearcoatRoughness: 0.45,
    });
    const 菌褶材 = new THREE.MeshStandardMaterial({
      map: 菌褶底图,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const 肉粉脸材 = 光滑着色(0xfce0e4);
    const 乳粉柄材 = 光滑着色(0xfff1f5);
    const 粉底影材 = 粗糙着色(0xf9b8cf);
    const 深棕线材 = 粗糙着色(0x451218);
    const 大眼黑材 = new THREE.MeshStandardMaterial({ color: 0x3b1316, roughness: 0.12 });
    const 眼白高光材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.1,
    });
    const 腮红材 = 粗糙着色(0xf48fb1);
    const 立体白瓣材 = 光滑着色(0xffffff);
    const 立体粉花材 = 光滑着色(0xf9a8d4);

    // 精雕樱花花瓣（带缺口弧度）
    const 花瓣形 = new THREE.Shape();
    花瓣形.moveTo(0, 0);
    花瓣形.quadraticCurveTo(-0.36, 0.38, -0.14, 0.82);
    花瓣形.lineTo(0, 0.68);
    花瓣形.lineTo(0.14, 0.82);
    花瓣形.quadraticCurveTo(0.36, 0.38, 0, 0);
    const 精雕花瓣几 = 居中挤出(花瓣形, 0.08, 0.025, 0.02, 2, 10);

    this.总枢 = new THREE.Group();
    this.总枢.name = '红豆小蘑菇总枢';
    this.模型组.add(this.总枢);

    this.菌身枢 = new THREE.Group();
    this.菌身枢.name = '菌身枢';
    this.总枢.add(this.菌身枢);

    // 1. 梨形圆润小菌柄身体（底部微收圆弧，坐稳地面 y=0.06..0.56）
    const 菌柄点列: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.06 * k),
      new THREE.Vector2(0.20 * k, 0.065 * k),
      new THREE.Vector2(0.29 * k, 0.12 * k),
      new THREE.Vector2(0.30 * k, 0.23 * k),
      new THREE.Vector2(0.25 * k, 0.36 * k),
      new THREE.Vector2(0.22 * k, 0.50 * k),
      new THREE.Vector2(0.24 * k, 0.56 * k),
      new THREE.Vector2(0.0, 0.56 * k),
    ];
    const 菌柄几 = new THREE.LatheGeometry(菌柄点列, 26);
    const 菌柄 = new THREE.Mesh(菌柄几, 乳粉柄材);
    菌柄.castShadow = true;
    this.菌身枢.add(菌柄);

    // 下巴阴影粉环 & 屁股圆粉底边（贴合手绘涂色层次）
    const 颈粉环 = new THREE.Mesh(new THREE.CylinderGeometry(0.225 * k, 0.238 * k, 0.07 * k, 20), 粉底影材);
    颈粉环.position.y = 0.51 * k;
    this.菌身枢.add(颈粉环);

    const 底粉环 = new THREE.Mesh(new THREE.TorusGeometry(0.255 * k, 0.036 * k, 8, 22), 粉底影材);
    底粉环.rotation.x = Math.PI * 0.5;
    底粉环.position.y = 0.11 * k;
    this.菌身枢.add(底粉环);

    // 两个隐藏式Q弹圆小脚（贴近地面 y=0..0.12*k）
    for (const [sx, 脚] of [
      [-1, this.左小脚枢],
      [1, this.右小脚枢],
    ] as const) {
      脚.position.set(sx * 0.14 * k, 0.115 * k, 0.02 * k);
      const 脚团 = new THREE.Mesh(new THREE.SphereGeometry(0.095 * k, 12, 10), 粉底影材);
      脚团.scale.set(1.0, 0.65, 1.25);
      脚团.position.set(0, -0.03 * k, 0.04 * k);
      脚团.castShadow = true;
      脚.add(脚团);
      this.菌身枢.add(脚);
    }

    // 两个小短圆手
    for (const [sx, 手] of [
      [-1, this.左小手枢],
      [1, this.右小手枢],
    ] as const) {
      手.position.set(sx * 0.25 * k, 0.42 * k, 0.04 * k);
      const 小手 = new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * k, 0.09 * k, 6, 10), 肉粉脸材);
      小手.position.set(0, -0.06 * k, 0.02 * k);
      小手.castShadow = true;
      手.add(小手);
      this.菌身枢.add(手);
    }

    // 2. 肉粉圆胖脸 + 深褐圆大眼 + 眨眼上眼睑 + 大粉腮红 + 弯管精雕猫嘴 (:3)
    this.头脸枢 = new THREE.Group();
    this.头脸枢.position.set(0, 0.68 * k, 0);
    this.菌身枢.add(this.头脸枢);

    const 胖脸 = new THREE.Mesh(new THREE.SphereGeometry(0.365 * k, 26, 20), 肉粉脸材);
    胖脸.scale.set(1.08, 0.84, 0.94);
    胖脸.castShadow = true;
    this.头脸枢.add(胖脸);

    for (const sx of [-1, 1]) {
      const 眼组 = new THREE.Group();
      眼组.position.set(sx * 0.148 * k, 0.015 * k, 0.295 * k);
      眼组.rotation.y = sx * 0.24;

      const 黑瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 16, 12), 大眼黑材);
      黑瞳.scale.set(1.0, 1.04, 0.46);
      眼组.add(黑瞳);

      const 主光 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 10, 8), 眼白高光材);
      主光.scale.set(1.0, 1.0, 0.45);
      主光.position.set(-0.022 * k, 0.026 * k, 0.034 * k);
      眼组.add(主光);

      const 次光 = new THREE.Mesh(new THREE.SphereGeometry(0.014 * k, 8, 6), 眼白高光材);
      次光.scale.set(1.0, 1.0, 0.45);
      次光.position.set(0.028 * k, -0.022 * k, 0.035 * k);
      眼组.add(次光);

      const 上眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.094 * k, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        粉底影材
      );
      上眼睑.scale.set(1.02, 1.06, 0.52);
      上眼睑.rotation.x = -0.98;
      眼组.add(上眼睑);
      this.眼睑组.push(上眼睑);

      this.头脸枢.add(眼组);

      const 腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 12, 10), 腮红材);
      腮红.scale.set(1.18, 0.84, 0.36);
      腮红.position.set(sx * 0.232 * k, -0.078 * k, 0.275 * k);
      腮红.rotation.y = sx * 0.40;
      this.头脸枢.add(腮红);
    }

    // 立体弯管连续小猫嘴 (:3)
    const 猫嘴几 = 创建弯管几何(
      [
        new THREE.Vector3(-0.052 * k, 0.008 * k, -0.006 * k),
        new THREE.Vector3(-0.026 * k, -0.016 * k, 0.004 * k),
        new THREE.Vector3(0, 0.006 * k, 0.006 * k),
        new THREE.Vector3(0.026 * k, -0.016 * k, 0.004 * k),
        new THREE.Vector3(0.052 * k, 0.008 * k, -0.006 * k),
      ],
      0.0085 * k,
      0.0085 * k,
      16,
      7
    );
    const 猫嘴 = new THREE.Mesh(猫嘴几, 深棕线材);
    猫嘴.position.set(0, -0.042 * k, 0.340 * k);
    this.头脸枢.add(猫嘴);

    // 3. 樱粉大蘑菇伞帽 + 放射状浅粉菌褶底面 + 立体雕花樱花
    this.头帽枢 = new THREE.Group();
    this.头帽枢.position.set(0, 0.04 * k, 0);
    this.头脸枢.add(this.头帽枢);

    const 伞帽轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.38 * k, 0.04 * k),
      new THREE.Vector2(0.56 * k, -0.01 * k),
      new THREE.Vector2(0.67 * k, 0.05 * k),
      new THREE.Vector2(0.68 * k, 0.16 * k),
      new THREE.Vector2(0.62 * k, 0.30 * k),
      new THREE.Vector2(0.49 * k, 0.44 * k),
      new THREE.Vector2(0.32 * k, 0.55 * k),
      new THREE.Vector2(0.14 * k, 0.61 * k),
      new THREE.Vector2(0.0, 0.63 * k),
    ];
    const 伞帽 = new THREE.Mesh(new THREE.LatheGeometry(伞帽轮廓, 36), 伞帽材);
    伞帽.rotation.y = Math.PI;
    伞帽.castShadow = true;
    this.头帽枢.add(伞帽);

    const 菌褶盘 = new THREE.Mesh(new THREE.RingGeometry(0.24 * k, 0.63 * k, 34, 2), 菌褶材);
    菌褶盘.rotation.x = Math.PI * 0.5;
    菌褶盘.position.y = 0.045 * k;
    this.头帽枢.add(菌褶盘);

    const 檐边环 = new THREE.Mesh(new THREE.TorusGeometry(0.65 * k, 0.022 * k, 8, 36), 深棕线材);
    檐边环.rotation.x = Math.PI * 0.5;
    檐边环.position.y = 0.03 * k;
    this.头帽枢.add(檐边环);

    const 建浮雕樱花 = (px: number, py: number, pz: number, 尺: number, 朝向Y: number, 仰角X: number) => {
      const 花 = new THREE.Group();
      花.position.set(px, py, pz);
      花.rotation.set(仰角X, 朝向Y, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const 瓣 = new THREE.Mesh(精雕花瓣几, 立体白瓣材);
        瓣.scale.setScalar(尺 * 0.92);
        瓣.position.set(Math.sin(a) * 尺 * 0.36, Math.cos(a) * 尺 * 0.36, 0);
        瓣.rotation.z = -a;
        花.add(瓣);
      }
      const 芯 = new THREE.Mesh(new THREE.SphereGeometry(尺 * 0.18, 8, 6), 立体粉花材);
      芯.position.z = 尺 * 0.06;
      花.add(芯);
      this.头帽枢.add(花);
    };

    建浮雕樱花(-0.34 * k, 0.30 * k, 0.50 * k, 0.095 * k, -0.58, -0.45);
    建浮雕樱花(-0.18 * k, 0.39 * k, 0.51 * k, 0.075 * k, -0.32, -0.62);
    建浮雕樱花(0.36 * k, 0.28 * k, 0.49 * k, 0.11 * k, 0.62, -0.42);
    建浮雕樱花(0.45 * k, 0.18 * k, 0.44 * k, 0.095 * k, 0.78, -0.25);

    // 4. 身旁标志道具：精雕红豆樱花珍珠奶茶杯（清漆透杯 + 纸杯套 + 穹顶盖 + 弯管吸管）
    this.奶茶杯枢 = new THREE.Group();
    this.奶茶杯枢.name = '红豆奶茶杯枢';
    this.奶茶杯枢.position.set(0.70 * k, 0, 0.14 * k);
    this.总枢.add(this.奶茶杯枢);

    const 透明杯壁材 = new THREE.MeshPhysicalMaterial({
      color: 0xfff8f0,
      transparent: true,
      opacity: 0.46,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const 奶茶液材 = 光滑着色(0xdab087);
    const 红豆珠材 = new THREE.MeshPhysicalMaterial({
      color: 0x3b1510,
      roughness: 0.18,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });
    const 吸管白材 = 光滑着色(0xffffff);
    const 杯套粉材 = 粗糙着色(0xfbcfe8);
    const 杯盖粉白材 = new THREE.MeshPhysicalMaterial({
      color: 0xfff1f5,
      roughness: 0.22,
      clearcoat: 0.5,
    });

    const 外杯身 = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * k, 0.142 * k, 0.42 * k, 22), 透明杯壁材);
    外杯身.position.y = 0.215 * k;
    外杯身.castShadow = true;
    this.奶茶杯枢.add(外杯身);

    // 樱粉隔热纸杯套
    const 杯套 = new THREE.Mesh(new THREE.CylinderGeometry(0.183 * k, 0.165 * k, 0.14 * k, 22), 杯套粉材);
    杯套.position.y = 0.225 * k;
    this.奶茶杯枢.add(杯套);

    const 杯底边 = new THREE.Mesh(new THREE.TorusGeometry(0.142 * k, 0.014 * k, 8, 22), 深棕线材);
    杯底边.rotation.x = Math.PI * 0.5;
    杯底边.position.y = 0.015 * k;
    this.奶茶杯枢.add(杯底边);

    const 奶茶液 = new THREE.Mesh(new THREE.CylinderGeometry(0.175 * k, 0.130 * k, 0.31 * k, 20), 奶茶液材);
    奶茶液.position.y = 0.17 * k;
    this.奶茶杯枢.add(奶茶液);

    const 珠几 = new THREE.SphereGeometry(0.032 * k, 10, 8);
    const 珠坐标: [number, number, number][] = [
      [0, 0.055, 0], [-0.055, 0.055, 0.04], [0.055, 0.055, 0.04], [-0.045, 0.055, -0.05],
      [0.045, 0.055, -0.05], [0, 0.055, 0.078], [0, 0.055, -0.072],
      [-0.08, 0.088, 0.05], [0.08, 0.088, 0.05], [-0.025, 0.105, 0.092], [0.038, 0.102, 0.088],
      [-0.072, 0.118, -0.02], [0.075, 0.115, -0.02], [0.005, 0.126, 0.045],
    ];
    for (const [bx, by, bz] of 珠坐标) {
      const 珠 = new THREE.Mesh(珠几, 红豆珠材);
      珠.position.set(bx * k, by * k, bz * k);
      this.奶茶杯枢.add(珠);
      this.珍珠群.push(珠);
      this.珍珠基Y.push(by * k);
    }

    for (const [fx, fy, fz, f尺] of [
      [-0.055, 0.175, 0.138, 0.038],
      [0.085, 0.155, 0.125, 0.028],
      [0.015, 0.235, 0.148, 0.024],
    ] as const) {
      const 飘花 = new THREE.Mesh(new THREE.SphereGeometry(f尺 * k, 8, 6), 立体粉花材);
      飘花.scale.set(1.0, 1.0, 0.45);
      飘花.position.set(fx * k, fy * k, fz * k);
      this.奶茶杯枢.add(飘花);
    }

    // 可掀开的穹顶奶茶杯盖（枢轴放在杯口左边缘）
    this.杯盖枢 = new THREE.Group();
    this.杯盖枢.position.set(-0.195 * k, 0.425 * k, 0);
    this.奶茶杯枢.add(this.杯盖枢);

    const 穹顶轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.215 * k, 0.0),
      new THREE.Vector2(0.215 * k, 0.022 * k),
      new THREE.Vector2(0.185 * k, 0.042 * k),
      new THREE.Vector2(0.125 * k, 0.095 * k),
      new THREE.Vector2(0.055 * k, 0.125 * k),
      new THREE.Vector2(0.0, 0.132 * k),
    ];
    const 盖盘 = new THREE.Mesh(new THREE.LatheGeometry(穹顶轮廓, 24), 杯盖粉白材);
    盖盘.position.set(0.195 * k, 0, 0);
    盖盘.castShadow = true;
    this.杯盖枢.add(盖盘);

    const 盖沿环 = new THREE.Mesh(new THREE.TorusGeometry(0.214 * k, 0.014 * k, 8, 22), 深棕线材);
    盖沿环.rotation.x = Math.PI * 0.5;
    盖沿环.position.set(0.195 * k, 0.008 * k, 0);
    this.杯盖枢.add(盖沿环);

    // 微弯俏皮波霸吸管
    const 吸管几 = 创建弯管几何(
      [
        new THREE.Vector3(0.210 * k, -0.08 * k, 0),
        new THREE.Vector3(0.245 * k, 0.14 * k, 0),
        new THREE.Vector3(0.295 * k, 0.28 * k, 0.02 * k),
        new THREE.Vector3(0.355 * k, 0.34 * k, 0.04 * k),
      ],
      0.019 * k,
      0.019 * k,
      14,
      10
    );
    const 吸管 = new THREE.Mesh(吸管几, 吸管白材);
    吸管.castShadow = true;
    this.杯盖枢.add(吸管);

    const 管边圈 = new THREE.Mesh(new THREE.TorusGeometry(0.020 * k, 0.005 * k, 6, 12), 立体粉花材);
    管边圈.rotation.x = Math.PI * 0.4;
    管边圈.rotation.y = 0.6;
    管边圈.position.set(0.355 * k, 0.34 * k, 0.04 * k);
    this.杯盖枢.add(管边圈);

    // 尾气挂点
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.28 * k, -0.35 * k);
    this.菌身枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 预览专用红豆珍珠+樱瓣弹幕池（特殊攻击摇杯喷珍珠时发射，导出模型时不打包）
    const 弹珠几 = new THREE.SphereGeometry(0.052 * k, 10, 8);
    const 樱瓣几 = new THREE.SphereGeometry(0.048 * k, 8, 6);
    for (let i = 0; i < 16; i++) {
      const 是珠 = i % 3 !== 0;
      const m = new THREE.Mesh(是珠 ? 弹珠几 : 樱瓣几, 是珠 ? 红豆珠材 : 立体粉花材);
      if (!是珠) m.scale.set(1.2, 0.35, 0.9);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览珍珠池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.72,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 10.6 : 8.2) * 活 : 2.2;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 8, dt);
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.78) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.10) / 1.10 : 0;

    let 目身Y = 0;
    let 目身Z = 0;
    let 目身旋X = 0;
    let 目身旋Y = 0;
    let 目身旋Z = -惯.有效侧偏 * 0.24;
    let 目头旋X = 0;
    let 目头旋Y = 0;
    let 目帽旋X = 0;
    let 目帽旋Z = 0;
    let 目帽旋Y = 0;
    let 直写帽旋 = false;

    let 目左手X = 0;
    let 目左手Z = -0.18;
    let 目右手X = 0;
    let 目右手Z = 0.18;
    let 目左脚X = 0;
    let 目右脚X = 0;

    let 目杯X = 0.70 * k;
    let 目杯Y = 0;
    let 目杯Z = 0.14 * k;
    let 目杯旋X = 0;
    let 目杯旋Y = 0;
    let 目杯旋Z = 0;
    let 目盖旋Z = 0;

    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    if (是死亡) {
      // 非循环死亡：一屁股扑倒摊平，身旁的红豆奶茶杯也咣当歪倒在地上
      const d = 亡态.终倒;
      目身Y = (-0.08 * 亡态.蓄 + 0.08 * 亡态.弹 + 0.16 * d) * k;
      目身Z = 0.20 * d * k;
      目身旋X = -0.18 * 亡态.蓄 + 1.48 * d;
      目身旋Z = 0.22 * d;
      目帽旋X = 0.18 * d;
      目左手Z = -0.18 - 0.85 * d;
      目右手Z = 0.18 + 0.85 * d;
      目杯X = (0.70 + 0.18 * d) * k;
      目杯Y = (0.15 * d) * k;
      目杯旋Z = -1.48 * d;
      目盖旋Z = 0.72 * d;
    } else if (是复活) {
      // 复活入场：菌帽钻土扭动 -> 啵一声拔地跳起转帽，奶茶杯跟着从天上啪嗒落稳
      if (复相 < 0.45) {
        const p = 复相 / 0.45;
        目身Y = (-0.68 * (1 - p * 0.78)) * k;
        缩X = 1.16 - 0.10 * p;
        缩Y = 0.62 + 0.28 * p;
        缩Z = 1.16 - 0.10 * p;
        目身旋Z = Math.sin(t * 24) * 0.14 * (1 - p);
        目杯Y = (1.5 * Math.pow(1 - p, 2)) * k;
        目杯旋Z = 0.45 * (1 - p);
      } else if (复相 < 0.76) {
        const q = (复相 - 0.45) / 0.31;
        const 跳 = Math.sin(q * Math.PI);
        目身Y = 0.62 * 跳 * k;
        直写帽旋 = true;
        目帽旋Y = q * Math.PI * 2;
        缩X = 1 - 0.14 * 跳;
        缩Y = 1 + 0.22 * 跳;
        缩Z = 1 - 0.14 * 跳;
        目左手Z = -0.18 - 0.85 * 跳;
        目右手Z = 0.18 + 0.85 * 跳;
        目杯Y = 0.32 * 跳 * k;
      } else {
        const r = (复相 - 0.76) / 0.24;
        const 压 = Math.sin(r * Math.PI) * (1 - r);
        缩X = 1 + 0.18 * 压;
        缩Y = 1 - 0.20 * 压;
        缩Z = 1 + 0.18 * 压;
        目帽旋Z = Math.sin(r * Math.PI * 3) * 0.18 * (1 - r);
        目盖旋Z = 0.32 * 压;
      }
    } else if (是特攻) {
      // 特殊攻击（红豆奶茶波霸连发）：蹲身狂摇奶茶杯 -> 掀开杯盖前倾爆射红豆珍珠与樱瓣 -> 扣盖扭腰
      const 摇 = 特相 < 0.32 ? Math.sin((特相 / 0.32) * Math.PI * 0.5) : 0;
      const 射 = 特相 >= 0.32 && 特相 < 0.76 ? Math.sin(((特相 - 0.32) / 0.44) * Math.PI) : 0;
      const 收 = 特相 >= 0.76 ? Math.sin(((特相 - 0.76) / 0.24) * Math.PI) : 0;

      目身Y = (-0.12 * 摇 + 0.10 * 射) * k;
      目身旋X = 0.18 * 摇 - 0.22 * 射;
      目身旋Y = -0.35 * 摇 - 0.15 * 射;
      缩X = 1 + 0.16 * 摇 - 0.06 * 射 + 0.10 * 收;
      缩Y = 1 - 0.18 * 摇 + 0.10 * 射 - 0.10 * 收;
      缩Z = 1 + 0.16 * 摇 - 0.06 * 射 + 0.10 * 收;

      目右手X = -0.95 * 摇 - 1.25 * 射;
      目右手Z = -0.22 * 摇 + 0.35 * 射;
      目左手X = -0.75 * 摇 - 0.55 * 射;
      目左手Z = -0.45 * 射 - 0.18;

      if (特相 < 0.32) {
        const 晃频 = Math.sin(t * 44);
        目杯X = (0.56 + 晃频 * 0.06) * k;
        目杯Y = (0.28 + Math.abs(Math.cos(t * 36)) * 0.10) * k;
        目杯Z = 0.26 * k;
        目杯旋Z = 晃频 * 0.38;
        目盖旋Z = Math.abs(晃频) * 0.14;
      } else if (特相 < 0.76) {
        目杯X = 0.52 * k;
        目杯Y = (0.44 + Math.sin(t * 34) * 0.04) * k;
        目杯Z = 0.38 * k;
        目杯旋X = 0.92;
        目杯旋Y = -0.32;
        目杯旋Z = 0.28;
        目盖旋Z = 1.25;
      } else {
        目杯X = (0.52 + 0.18 * (1 - 收)) * k;
        目杯Y = 0.18 * 收 * k;
        目杯Z = (0.38 - 0.24 * (1 - 收)) * k;
        目盖旋Z = 0.24 * 收;
      }
    } else if (是攻) {
      // 高张力单刺拳：压菇蓄力拧身 -> 暴发前冲单手直刺兼茶杯颠盖震击 -> 弹性回防
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.66);
      const 侧 = 是左攻 ? 1 : -1;
      目身Y = (0.08 * 刺) * k;
      目身Z = (-0.16 * 蓄 + 0.54 * 刺) * k;
      目身旋X = -0.20 * 蓄 + 0.36 * 刺;
      目身旋Y = 侧 * (-0.56 * 蓄 + 0.70 * 刺);
      目身旋Z += 侧 * (0.14 * 蓄 - 0.18 * 刺) + 震 * 0.036;
      目帽旋X = -0.26 * 蓄 + 0.42 * 刺;
      缩X = 1 + 0.22 * 蓄 - 0.10 * 刺;
      缩Y = 1 - 0.22 * 蓄 - 0.04 * 刺;
      缩Z = 1 + 0.18 * 蓄 + 0.16 * 刺;
      if (侧 > 0) {
        目左手X = 0.62 * 蓄 - 1.68 * 刺;
        目左手Z = -0.24 * 蓄;
        目右手X = -0.78 * 蓄 - 0.48 * 刺;
        目右手Z = -0.18 * 刺;
      } else {
        目右手X = 0.62 * 蓄 - 1.68 * 刺;
        目右手Z = 0.24 * 蓄;
        目左手X = -0.78 * 蓄 - 0.48 * 刺;
        目左手Z = 0.18 * 刺;
      }
      目杯Y = (-0.04 * 蓄 + 0.28 * 刺) * k;
      目杯Z = 0.24 * 刺 * k;
      目杯旋Z = -0.24 * 刺;
      目盖旋Z = 0.58 * 刺;
    } else if (是嘲讽) {
      const 拍 = Math.abs(Math.sin(t * 7.5));
      目身旋Z += Math.sin(t * 6.5) * 0.16;
      目帽旋Z = -Math.sin(t * 6.5) * 0.22;
      目左手Z = -0.78;
      目右手X = -0.65;
      目右手Z = -0.35 + 拍 * 0.35;
      目杯Y = 0.08 * 拍 * k;
      目盖旋Z = 0.25 * 拍;
    } else if (是笑话) {
      const 笑 = Math.abs(Math.sin(t * 14));
      目身旋X = -0.22 * 笑;
      缩X = 1 + 0.20 * 笑;
      缩Y = 1 - 0.20 * 笑;
      缩Z = 1 + 0.20 * 笑;
      目帽旋Z = Math.sin(t * 14) * 0.18;
      目杯Y = 0.10 * 笑 * k;
    } else if (是跳舞) {
      const 舞 = Math.sin(t * 7.2);
      目身Y = Math.abs(舞) * 0.16 * k;
      目身旋Z += 舞 * 0.20;
      目帽旋Z = -舞 * 0.24;
      目左手Z = -0.45 - Math.max(0, 舞) * 0.75;
      目右手Z = 0.45 + Math.max(0, -舞) * 0.75;
      目杯Y = Math.abs(Math.cos(t * 7.2)) * 0.18 * k;
      目杯旋Z = -舞 * 0.18;
    } else if (是庆祝) {
      const 跳 = Math.max(0, Math.sin(t * 7.5));
      目身Y = 跳 * 0.38 * k;
      缩X = 1 - 0.12 * 跳;
      缩Y = 1 + 0.18 * 跳;
      缩Z = 1 - 0.12 * 跳;
      目左手Z = -1.25;
      目右手Z = 1.25;
      目杯Y = 跳 * 0.44 * k;
      目盖旋Z = 0.48 * 跳;
    } else if (是吟唱) {
      目身Y = Math.sin(t * 3.5) * 0.06 * k;
      直写帽旋 = true;
      目帽旋Y = this.帽旋相.步进(1.8, 6, dt);
      目左手X = -1.35;
      目右手X = -1.35;
      目杯Y = (0.14 + Math.sin(t * 3.5 + 1) * 0.08) * k;
    } else if (是眩晕 || 是失控) {
      目身旋Z += Math.sin(t * 9.5) * 0.26;
      目头旋Y = Math.sin(t * 7.5) * 0.40;
      目帽旋Z = Math.cos(t * 9.5) * 0.30;
      目杯旋Z = Math.sin(t * 11) * 0.26;
    } else if (是急停) {
      目身Y = -0.06 * k;
      目身旋X = -0.24;
      缩X = 1.18;
      缩Y = 0.80;
      缩Z = 1.18;
      目杯Z = 0.26 * k;
      目杯旋X = 0.24;
      目盖旋Z = 0.32;
    } else if (走跑中) {
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.25 : 1.0;
      const 跃 = Math.abs(s);
      目身Y = 跃 * 0.16 * k;
      目身旋X = (是倒车 ? -0.10 : 0.14) * 急;
      目身旋Z += s * 0.14;
      目帽旋Z = -s * 0.16;
      缩X = 1 - 0.08 * 跃;
      缩Y = 1 + 0.12 * 跃;
      缩Z = 1 - 0.08 * 跃;
      目左手X = c * 0.72 * 急;
      目右手X = -c * 0.72 * 急;
      目左脚X = -c * 0.55 * 急;
      目右脚X = c * 0.55 * 急;
      目杯Y = Math.abs(Math.sin(this.步态相 - 0.6)) * 0.15 * k;
      目杯旋Z = -s * 0.14;
    } else {
      const 息 = Math.sin(t * 2.8);
      缩X = 1 + 息 * 0.03;
      缩Y = 1 - 息 * 0.035;
      缩Z = 1 + 息 * 0.03;
      目身旋Z += Math.sin(t * 1.6) * 0.04;
      目帽旋Z = Math.sin(t * 1.6) * 0.06;
      目头旋Y = Math.sin(t * 1.1) * 0.14;
      目杯Y = Math.max(0, 息) * 0.02 * k;
      目杯旋Z = Math.sin(t * 2.2) * 0.035;
    }

    if (是飞天) {
      const 浮 = (环境?.飞行高度 ?? 0.65) * k;
      目身Y += 浮;
      目杯Y += 浮;
    }
    if (重创.激活) {
      目身旋Z += -重创.推向 * 0.36 * 重创.包络;
      目杯旋Z += 重创.推向 * 0.42 * 重创.包络;
      缩X *= 1 + 0.22 * 重创.扁压;
      缩Y *= 1 - 0.24 * 重创.扁压;
      缩Z *= 1 + 0.22 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 32 : 是复活 || 是特攻 ? 18 : 走跑中 ? 13 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    if (!直写帽旋 && this.上帧直写帽旋) {
      p.帽旋Y = 归一化角(p.帽旋Y);
      this.帽旋相.重置(0);
    }
    this.上帧直写帽旋 = 直写帽旋;

    const 盖弹 = this.盖弹簧.步进(目盖旋Z, dt);
    const 液晃 = this.奶液簧.步进(目杯旋Z, dt);

    p.身Y = 混(p.身Y, 目身Y);
    p.身Z = 混(p.身Z, 目身Z);
    p.身旋X = 混(p.身旋X, 目身旋X);
    p.身旋Y = 混(p.身旋Y, 目身旋Y);
    p.身旋Z = 混(p.身旋Z, 目身旋Z);
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.帽旋X = 混(p.帽旋X, 目帽旋X);
    p.帽旋Z = 混(p.帽旋Z, 目帽旋Z);
    p.帽旋Y = 直写帽旋 ? 目帽旋Y : 混(p.帽旋Y, 目帽旋Y);
    p.左手X = 混(p.左手X, 目左手X);
    p.左手Z = 混(p.左手Z, 目左手Z);
    p.右手X = 混(p.右手X, 目右手X);
    p.右手Z = 混(p.右手Z, 目右手Z);
    p.左脚X = 混(p.左脚X, 目左脚X);
    p.右脚X = 混(p.右脚X, 目右脚X);
    p.杯X = 混(p.杯X, 目杯X);
    p.杯Y = 混(p.杯Y, 目杯Y);
    p.杯Z = 混(p.杯Z, 目杯Z);
    p.杯旋X = 混(p.杯旋X, 目杯旋X);
    p.杯旋Y = 混(p.杯旋Y, 目杯旋Y);
    p.杯旋Z = 混(p.杯旋Z, 目杯旋Z);
    p.盖旋Z = 盖弹;

    this.菌身枢.position.set(0, p.身Y, p.身Z);
    this.菌身枢.rotation.set(p.身旋X, p.身旋Y, p.身旋Z);
    this.缩平.步进应用(this.菌身枢, 缩X, 缩Y, 缩Z, 16, dt);

    // 眨眼动画
    this.眨眼计时 -= dt;
    if (this.眨眼计时 < -0.14) this.眨眼计时 = 2.1 + Math.sin(t * 1.7) * 0.7;
    const 闭眼度 = 是死亡 ? 1.0 : 重创.激活 ? 0.9 : this.眨眼计时 < 0 ? 1.0 : 0;
    const 睑角 = -0.98 + 闭眼度 * 1.15;
    for (const 睑 of this.眼睑组) {
      睑.rotation.x = 睑角;
    }

    this.头脸枢.rotation.set(p.头旋X, p.头旋Y, 0);
    this.头帽枢.rotation.set(p.帽旋X, p.帽旋Y, p.帽旋Z);

    this.左小手枢.rotation.set(p.左手X, 0, p.左手Z);
    this.右小手枢.rotation.set(p.右手X, 0, p.右手Z);
    this.左小脚枢.rotation.x = p.左脚X;
    this.右小脚枢.rotation.x = p.右脚X;

    this.奶茶杯枢.position.set(p.杯X, p.杯Y, p.杯Z);
    this.奶茶杯枢.rotation.set(p.杯旋X, p.杯旋Y, p.杯旋Z);
    this.杯盖枢.rotation.z = p.盖旋Z;

    // 杯底红豆珍珠基于原始坐标平滑浮沉（避免漂移累积）
    const 珠晃 = 是死亡 ? 0 : 是特攻 ? 0.028 * k : 走跑中 ? 0.012 * k : 0.004 * k;
    for (let i = 0; i < this.珍珠群.length; i++) {
      const 珠 = this.珍珠群[i];
      const 基Y = this.珍珠基Y[i] ?? 0.06 * k;
      珠.position.y = 基Y + (Math.sin(t * (是特攻 ? 22 : 5) + i * 1.1) * 珠晃 + Math.abs(液晃) * 0.015 * k);
    }

    // 特殊攻击掀盖爆射红豆珍珠与樱花瓣弹幕（预览专用，不进入模型导出）
    if (!环境 && 是特攻 && 特相 >= 0.32 && 特相 <= 0.74) {
      this.预览射弹计时 += dt;
      if (this.预览射弹计时 >= 0.040) {
        this.预览射弹计时 = 0;
        const 粒 = this.预览珍珠池.find((d) => d.life <= 0) || this.预览珍珠池[0];
        if (粒) {
          粒.x = p.杯X + (Math.random() - 0.5) * 0.22 * k;
          粒.y = p.杯Y + (0.48 + Math.random() * 0.14) * k;
          粒.z = p.杯Z + 0.18 * k;
          粒.vx = (Math.random() - 0.5) * 2.4 - 0.6;
          粒.vy = 2.0 + Math.random() * 2.2;
          粒.vz = 5.4 + Math.random() * 2.8;
          粒.maxLife = 0.68;
          粒.life = 粒.maxLife;
        }
      }
    }

    for (const d of this.预览珍珠池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 10.5 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.06 * k) {
          d.y = 0.06 * k;
          d.vy = Math.abs(d.vy) * 0.52;
          d.vx *= 0.78;
          d.vz *= 0.84;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 9 * dt;
        d.mesh.rotation.z += 7 * dt;
        d.mesh.scale.setScalar(0.65 + 0.55 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 7. 金钱贝贝（全面升级：放射扇贝金壳 + 铰链上下壳 + 贪财大眼珠 + 巨型浮雕金币 + 炫富喷金币特殊攻击）
// ==========================================
interface 金钱贝贝纹理套装 {
  扇贝壳图: THREE.CanvasTexture;
  扇贝凹凸图: THREE.CanvasTexture;
  贝肉粉图: THREE.CanvasTexture;
  金币浮雕图: THREE.CanvasTexture;
}

let 缓存金钱贝贝纹理: 金钱贝贝纹理套装 | null = null;

function 获取金钱贝贝纹理套装(): 金钱贝贝纹理套装 {
  if (缓存金钱贝贝纹理) return 缓存金钱贝贝纹理;
  const rand = 狂蛆伪随机(70912);

  // 1. 扇贝放射彩纹贴图与放射凹凸沟槽图
  const 壳画 = document.createElement('canvas');
  壳画.width = 512;
  壳画.height = 512;
  const ctx = 壳画.getContext('2d')!;

  const 凹凸画 = document.createElement('canvas');
  凹凸画.width = 512;
  凹凸画.height = 512;
  const bCtx = 凹凸画.getContext('2d')!;

  const 底渐 = ctx.createLinearGradient(0, 0, 0, 512);
  底渐.addColorStop(0.0, '#fff7ed');
  底渐.addColorStop(0.32, '#fed7aa');
  底渐.addColorStop(0.68, '#fb923c');
  底渐.addColorStop(1.0, '#ea580c');
  ctx.fillStyle = 底渐;
  ctx.fillRect(0, 0, 512, 512);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // 放射扇骨纹（沿 u 方向周期排布）
  const 肋数 = 18;
  for (let i = 0; i < 肋数; i++) {
    const x = (i / 肋数) * 512;
    const 宽 = 512 / 肋数;
    const g = ctx.createLinearGradient(x, 0, x + 宽, 0);
    g.addColorStop(0.0, 'rgba(154, 52, 18, 0.32)');
    g.addColorStop(0.45, 'rgba(255, 251, 235, 0.50)');
    g.addColorStop(0.55, 'rgba(254, 240, 138, 0.42)');
    g.addColorStop(1.0, 'rgba(154, 52, 18, 0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 宽, 512);

    const bg = bCtx.createLinearGradient(x, 0, x + 宽, 0);
    bg.addColorStop(0.0, '#454545');
    bg.addColorStop(0.5, '#eaeaea');
    bg.addColorStop(1.0, '#454545');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x, 0, 宽, 512);
  }

  // 横向生长年轮弧纹
  for (let y = 36; y < 500; y += 34) {
    ctx.strokeStyle = y % 68 === 0 ? 'rgba(255, 237, 213, 0.45)' : 'rgba(194, 65, 12, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(40, 40, 40, 0.35)';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(512, y);
    bCtx.stroke();
  }

  // 2. 粉嫩贝肉贴图
  const 肉画 = document.createElement('canvas');
  肉画.width = 256;
  肉画.height = 256;
  const rCtx = 肉画.getContext('2d')!;
  const 肉渐 = rCtx.createRadialGradient(128, 128, 12, 128, 128, 132);
  肉渐.addColorStop(0.0, '#ffe4e6');
  肉渐.addColorStop(0.55, '#fbcfe8');
  肉渐.addColorStop(1.0, '#f472b6');
  rCtx.fillStyle = 肉渐;
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    rCtx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    rCtx.beginPath();
    rCtx.arc(rand() * 256, rand() * 256, 4 + rand() * 10, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 3. 大金币表面浮雕贴图（金灿灿方孔大钱）
  const 币画 = document.createElement('canvas');
  币画.width = 256;
  币画.height = 256;
  const cCtx = 币画.getContext('2d')!;
  const 币渐 = cCtx.createRadialGradient(104, 96, 16, 128, 128, 128);
  币渐.addColorStop(0.0, '#fef9c3');
  币渐.addColorStop(0.55, '#facc15');
  币渐.addColorStop(1.0, '#ca8a04');
  cCtx.fillStyle = 币渐;
  cCtx.fillRect(0, 0, 256, 256);

  cCtx.strokeStyle = '#a16207';
  cCtx.lineWidth = 14;
  cCtx.beginPath();
  cCtx.arc(128, 128, 108, 0, Math.PI * 2);
  cCtx.stroke();

  cCtx.strokeStyle = '#fef08a';
  cCtx.lineWidth = 5;
  cCtx.beginPath();
  cCtx.arc(128, 128, 96, 0, Math.PI * 2);
  cCtx.stroke();

  cCtx.fillStyle = '#854d0e';
  cCtx.fillRect(96, 96, 64, 64);
  cCtx.strokeStyle = '#fde047';
  cCtx.lineWidth = 5;
  cCtx.strokeRect(96, 96, 64, 64);

  const 设图 = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存金钱贝贝纹理 = {
    扇贝壳图: 设图(壳画, true),
    扇贝凹凸图: 设图(凹凸画, false),
    贝肉粉图: 设图(肉画, true),
    金币浮雕图: 设图(币画, true),
  };
  return 缓存金钱贝贝纹理;
}

interface 金币弹粒 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 金钱贝贝模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 下壳枢 = new THREE.Group();
  private 上壳枢 = new THREE.Group();
  private 大金币枢 = new THREE.Group();
  private 眼组枢 = new THREE.Group();
  private 眼睑组: THREE.Mesh[] = [];
  private 眨眼计时 = 1.7;
  private 金币材: THREE.MeshStandardMaterial | null = null;

  private 尾气挂点 = new THREE.Object3D();
  private 预览金币池: 金币弹粒[] = [];
  private 预览喷币计时 = 0;
  private 死亡已爆币 = false;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 金币旋相 = new 平滑相位积分器(2.6);
  private 上壳簧 = new 二阶惯性弹簧(-0.48, 140, 12);
  private 缩平 = new 平滑体积缩放();
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    壳Y: 0,
    壳Z: 0,
    壳旋X: 0,
    壳旋Y: 0,
    壳旋Z: 0,
    上盖X: 0,
    币Y: 0,
  };

  constructor() {
    super('npc_gold_clam', '金钱贝贝', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.24 * k;
  }

  构建() {
    this.模型组.clear();
    this.预览金币池 = [];
    this.眼睑组 = [];
    this.死亡已爆币 = false;
    this.姿态态.已初始化 = false;
    this.金币旋相.重置(2.6);
    this.上壳簧.重置(-0.48);
    this.缩平.重置();
    this.眨眼计时 = 1.7;

    const k = Number(this.参数.体格大小) || 1.0;
    const { 扇贝壳图, 扇贝凹凸图, 贝肉粉图, 金币浮雕图 } = 获取金钱贝贝纹理套装();

    const 贝壳材 = new THREE.MeshStandardMaterial({
      map: 扇贝壳图,
      bumpMap: 扇贝凹凸图,
      bumpScale: 0.055 * k,
      roughness: 0.30,
      metalness: 0.16,
      side: THREE.DoubleSide,
    });
    const 珠光内壳材 = new THREE.MeshPhysicalMaterial({
      color: 0xfff7ed,
      roughness: 0.16,
      metalness: 0.08,
      iridescence: 0.78,
      iridescenceIOR: 1.35,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
    });
    const 贝肉材 = new THREE.MeshPhysicalMaterial({
      map: 贝肉粉图,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.32,
    });
    this.金币材 = new THREE.MeshStandardMaterial({
      map: 金币浮雕图,
      color: 0xfef08a,
      emissive: 0xca8a04,
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.90,
    });
    const 小金材 = 金属着色(0xfacc15);
    const 眼白材 = 光滑着色(0xffffff);
    const 黑瞳材 = 光滑着色(0x111827);

    // 真放射波纹扇贝半壳几何 + 方孔古钱几何 + 贝耳扇片
    const { 外壳: 下壳外几, 内壳: 下壳内几 } = 创建波浪扇贝半壳(1.22 * k, 0.98 * k, 0.31 * k, 13, 18, 36, 0.032 * k);
    const { 外壳: 上壳外几, 内壳: 上壳内几 } = 创建波浪扇贝半壳(1.26 * k, 1.00 * k, 0.34 * k, 13, 18, 36, 0.034 * k);
    const 方孔大币几 = 创建方孔古钱几何(0.155 * k, 0.044 * k, 0.032 * k);
    const 小方孔币几 = 创建方孔古钱几何(0.080 * k, 0.023 * k, 0.020 * k);

    const 贝耳形 = new THREE.Shape();
    贝耳形.moveTo(0, 0);
    贝耳形.quadraticCurveTo(0.14 * k, 0.02 * k, 0.18 * k, -0.06 * k);
    贝耳形.quadraticCurveTo(0.11 * k, -0.13 * k, 0, -0.10 * k);
    贝耳形.closePath();
    const 贝耳几 = 居中挤出(贝耳形, 0.042 * k, 0.012 * k, 0.010 * k, 2, 10);

    this.总枢 = new THREE.Group();
    this.总枢.name = '金钱贝贝总枢';
    this.模型组.add(this.总枢);

    // 无手无脚纯大贝壳，弧形下壳贴稳地面 y=0
    this.下壳枢 = new THREE.Group();
    this.下壳枢.name = '下壳枢';
    this.下壳枢.position.set(0, 0.32 * k, 0);
    this.总枢.add(this.下壳枢);

    // 1. 真放射波浪下扇贝壳 + 珍珠母贝内衬 + 两侧贝耳翼
    const 下壳架 = new THREE.Group();
    下壳架.position.set(0, 0, -0.46 * k);
    下壳架.scale.y = -1;
    const 下壳外 = new THREE.Mesh(下壳外几, 贝壳材);
    下壳外.castShadow = true;
    下壳架.add(下壳外);
    const 下壳内 = new THREE.Mesh(下壳内几, 珠光内壳材);
    下壳架.add(下壳内);
    this.下壳枢.add(下壳架);

    // 后缘双耳小扇翅
    for (const sx of [-1, 1]) {
      const 贝耳 = new THREE.Mesh(贝耳几, 贝壳材);
      贝耳.position.set(sx * 0.22 * k, 0.0, -0.47 * k);
      贝耳.rotation.set(Math.PI * 0.5, 0, sx < 0 ? Math.PI : 0);
      this.下壳枢.add(贝耳);
    }

    // 软乎乎粉嫩贝肉垫 + 波浪外套膜褶 + 堆叠方孔小钱币
    const 粉贝肉 = new THREE.Mesh(new THREE.SphereGeometry(0.36 * k, 18, 12), 贝肉材);
    粉贝肉.scale.set(1.12, 0.40, 0.92);
    粉贝肉.position.set(0, 0.02 * k, 0.04 * k);
    this.下壳枢.add(粉贝肉);

    for (let i = 0; i < 9; i++) {
      const a = -1.15 + (i / 8) * 2.3;
      const 膜褶 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 8, 6), 贝肉材);
      膜褶.scale.set(1.1, 0.55, 1.3);
      膜褶.position.set(Math.sin(a) * 0.42 * k, 0.015 * k, -0.10 * k + Math.cos(a) * 0.44 * k);
      this.下壳枢.add(膜褶);
    }

    for (let i = 0; i < 8; i++) {
      const a = -1.05 + (i / 7) * 2.1;
      const 小币 = new THREE.Mesh(小方孔币几, 小金材);
      小币.position.set(Math.sin(a) * 0.30 * k, (0.05 + (i % 2) * 0.032) * k, Math.cos(a) * 0.26 * k);
      小币.rotation.set(Math.PI * 0.5 + 0.25 * (i % 2), a, 0.15);
      this.下壳枢.add(小币);
    }

    // 2. 贼精大眼睛（带眨眼肉皮眼睑，留足咬合安全间隙）
    this.眼组枢 = new THREE.Group();
    this.眼组枢.position.set(0, 0.11 * k, 0.30 * k);
    this.下壳枢.add(this.眼组枢);

    for (const sx of [-1, 1]) {
      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 14, 12), 眼白材);
      眼白.scale.set(1.0, 1.10, 0.72);
      眼白.position.set(sx * 0.165 * k, 0, 0);
      this.眼组枢.add(眼白);

      const 瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 10, 8), 黑瞳材);
      瞳.position.set(sx * 0.165 * k, 0, 0.048 * k);
      this.眼组枢.add(瞳);

      const 光点 = new THREE.Mesh(new THREE.SphereGeometry(0.020 * k, 8, 6), 眼白材);
      光点.position.set(sx * 0.165 * k - 0.016 * k, 0.024 * k, 0.088 * k);
      this.眼组枢.add(光点);

      const 上眼睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.095 * k, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        贝肉材
      );
      上眼睑.scale.set(1.02, 1.12, 0.76);
      上眼睑.position.set(sx * 0.165 * k, 0, 0);
      上眼睑.rotation.x = -0.96;
      this.眼组枢.add(上眼睑);
      this.眼睑组.push(上眼睑);
    }

    // 3. 铰接式可大张合的波浪放射上扇贝壳（轴在后端 z=-0.46*k）
    this.上壳枢 = new THREE.Group();
    this.上壳枢.position.set(0, 0.03 * k, -0.46 * k);
    this.上壳枢.rotation.x = -0.48;
    this.下壳枢.add(this.上壳枢);

    const 上壳外 = new THREE.Mesh(上壳外几, 贝壳材);
    上壳外.castShadow = true;
    this.上壳枢.add(上壳外);

    const 上壳内 = new THREE.Mesh(上壳内几, 珠光内壳材);
    this.上壳枢.add(上壳内);

    // 壳顶铰链金饰环
    const 铰金箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.048 * k, 0.24 * k, 12), 小金材);
    铰金箍.rotation.z = Math.PI * 0.5;
    铰金箍.position.set(0, 0.02 * k, 0.02 * k);
    this.上壳枢.add(铰金箍);

    // 4. 上贝壳背脊金冠基座与精致旋转方孔大金币（放在贝壳上方，咬合绝不穿模）
    const 顶币托座 = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * k, 0.145 * k, 0.055 * k, 16), 小金材);
    顶币托座.position.set(0, 0.362 * k, 0.54 * k);
    顶币托座.castShadow = true;
    this.上壳枢.add(顶币托座);

    const 顶托金圈 = new THREE.Mesh(new THREE.TorusGeometry(0.118 * k, 0.020 * k, 8, 20), 小金材);
    顶托金圈.rotation.x = Math.PI * 0.5;
    顶托金圈.position.set(0, 0.388 * k, 0.54 * k);
    this.上壳枢.add(顶托金圈);

    this.大金币枢 = new THREE.Group();
    this.大金币枢.position.set(0, 0.55 * k, 0.54 * k);
    this.上壳枢.add(this.大金币枢);

    const 币体 = new THREE.Mesh(方孔大币几, this.金币材);
    币体.castShadow = true;
    this.大金币枢.add(币体);

    const 币边圈 = new THREE.Mesh(new THREE.TorusGeometry(0.154 * k, 0.017 * k, 8, 24), 小金材);
    this.大金币枢.add(币边圈);

    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.08 * k, -0.58 * k);
    this.下壳枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 预览专用漫天爆金币池（特殊攻击喷钱雨、死亡原地炸出一大片金币，导出模型时不打包）
    const 弹币几 = new THREE.CylinderGeometry(0.085 * k, 0.085 * k, 0.022 * k, 14);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(弹币几, this.金币材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览金币池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.72,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    if (!是死亡 || t < 0.08) {
      this.死亡已爆币 = false;
    }

    const 走跑中 =
      (Math.abs(惯.有效速度) > 0.6 || 是行走 || 是倒车 || 是转弯 || 是加速) &&
      !是待机 && !是急停 && !是眩晕 && !是失控 && !是嘲讽 && !是笑话 && !是跳舞 && !是庆祝 && !是飞天 && !是攻 && !是吟唱 && !是复活 && !是死亡;

    const 目标频 = 走跑中 ? (是倒车 ? 6.2 : 是加速 ? 10.2 : 7.8) * 活 : 2.2;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 8, dt);
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.12) / 1.12 : 0;

    const 币基Y = 0.55 * k;
    let 目壳Y = 0.348 * k;
    let 目壳Z = 0;
    let 目壳旋X = 0;
    let 目壳旋Y = 0;
    let 目壳旋Z = -惯.有效侧偏 * 0.22;
    let 目上盖X = -0.48;
    let 目币Y = 币基Y;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    if (是死亡) {
      // 非循环死亡：夹紧哆嗦 -> 大贝壳狠狠掀开朝天彻底趴死，同时原地炸出一大片金币
      const d = 亡态.终倒;
      目壳Y = (0.348 - 0.05 * 亡态.蓄 + 0.10 * 亡态.弹 + 0.14 * d) * k;
      目壳Z = -0.12 * d * k;
      目壳旋X = 0.22 * 亡态.蓄 - 1.25 * d;
      目壳旋Z = 0.28 * d;
      目上盖X = -0.48 + 0.44 * 亡态.蓄 - 1.25 * d;
      目币Y = 币基Y - 0.015 * d * k;
    } else if (是复活) {
      // 复活入场：紧闭双壳从天坠砸地 -> 弹飞猛掀大壳把顶币抛起再落回金托
      if (复相 < 0.42) {
        const 落 = Math.pow(1 - 复相 / 0.42, 2);
        目壳Y = (0.348 + 1.55 * 落) * k;
        目上盖X = -0.02;
      } else if (复相 < 0.78) {
        const q = (复相 - 0.42) / 0.36;
        const 掀 = Math.sin(q * Math.PI);
        目壳Y = (0.348 + 0.34 * 掀) * k;
        目上盖X = -0.02 * (1 - q) - 1.18 * 掀;
        目币Y = 币基Y + 0.24 * 掀 * k;
        缩X = 1 + 0.16 * (1 - q) * 掀;
      } else {
        const r = (复相 - 0.78) / 0.22;
        目上盖X = -0.48 - 0.18 * Math.sin(r * Math.PI);
      }
    } else if (是特攻) {
      // 特殊攻击（炫富喷钱雨）：紧闭贝壳疯狂哆嗦攒钱 -> 大张上壳仰身爆喷漫天金币 -> 啪嗒扣合回正
      const 攒 = 特相 < 0.30 ? Math.sin((特相 / 0.30) * Math.PI * 0.5) : 0;
      const 喷 = 特相 >= 0.30 && 特相 < 0.76 ? Math.sin(((特相 - 0.30) / 0.46) * Math.PI) : 0;
      const 扣 = 特相 >= 0.76 ? Math.sin(((特相 - 0.76) / 0.24) * Math.PI) : 0;
      目壳Y = (0.348 - 0.08 * 攒 + 0.22 * 喷) * k;
      目壳旋X = 0.18 * 攒 - 0.28 * 喷 + 0.12 * 扣;
      目壳旋Z += Math.sin(t * 48) * 0.12 * 攒;
      缩X = 1 + 0.16 * 攒 - 0.06 * 喷;
      缩Y = 1 - 0.16 * 攒 + 0.12 * 喷;
      缩Z = 1 + 0.16 * 攒 - 0.06 * 喷;
      目上盖X = -0.04 * 攒 - 1.32 * 喷 - 0.48 * (1 - 攒 - 喷);
      目币Y = 币基Y + 0.16 * 喷 * k;
    } else if (是攻) {
      // 蓄颚暴咬：猛张血盆贝壳蓄力压扁 -> 向前闪扑咔嚓铁夹合壳猛咬震定
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.66);
      const 侧 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
      目壳Y = (0.348 + 0.08 * 蓄 + 0.24 * 刺) * k;
      目壳Z = (-0.18 * 蓄 + 0.56 * 刺) * k;
      目壳旋X = -0.28 * 蓄 + 0.38 * 刺;
      目壳旋Y = 侧 * (-0.42 * 蓄 + 0.62 * 刺);
      目壳旋Z += 震 * 0.04;
      缩X = 1 + 0.16 * 蓄 - 0.08 * 刺;
      缩Y = 1 - 0.16 * 蓄 + 0.08 * 刺;
      缩Z = 1 + 0.12 * 蓄 + 0.14 * 刺;
      目上盖X = -0.44 - 1.08 * 蓄 + 0.42 * 刺;
      目币Y = 币基Y + (0.08 * 蓄 + 0.14 * 刺) * k;
    } else if (是嘲讽) {
      // 上下贝壳哒哒哒像说话一样快速开合炫耀头顶大金币
      const 叭 = Math.abs(Math.sin(t * 9.5));
      目壳Y = (0.348 + 叭 * 0.14) * k;
      目壳旋Z += Math.sin(t * 6.5) * 0.16;
      目上盖X = -0.18 - 0.92 * 叭;
      目币Y = 币基Y + 0.09 * 叭 * k;
    } else if (是笑话) {
      const 笑 = Math.abs(Math.sin(t * 14));
      目壳旋X = -0.22 * 笑;
      目上盖X = -0.20 - 0.96 * 笑;
      缩X = 1 + 0.16 * 笑;
      缩Y = 1 - 0.16 * 笑;
    } else if (是跳舞) {
      const 舞 = Math.sin(t * 7.2);
      const 跳 = Math.abs(舞);
      目壳Y = (0.348 + 跳 * 0.24) * k;
      目壳旋Z += 舞 * 0.24;
      目上盖X = -0.28 - 跳 * 0.78;
    } else if (是庆祝) {
      const 跳 = Math.max(0, Math.sin(t * 7.5));
      目壳Y = (0.348 + 跳 * 0.42) * k;
      目上盖X = -0.35 - 0.92 * 跳;
      目币Y = 币基Y + 0.16 * 跳 * k;
    } else if (是吟唱) {
      目壳Y = (0.40 + Math.sin(t * 3.5) * 0.06) * k;
      目上盖X = -0.88;
      目币Y = 币基Y + (0.09 + Math.sin(t * 5) * 0.04) * k;
    } else if (是眩晕 || 是失控) {
      目壳旋Z += Math.sin(t * 10) * 0.28;
      目上盖X = -0.20 - Math.abs(Math.sin(t * 12)) * 0.70;
    } else if (走跑中) {
      // 无脚蹦跳前进：一跳一跳往外蹿，起跳和腾空把贝壳嘴张得老开，落地砸扁合拢
      const 半拍 = Math.sin(this.步态相 * 0.55);
      const 跃 = Math.abs(半拍);
      const 急 = 是加速 ? 1.28 : 1.0;
      const 落地压 = Math.pow(1 - 跃, 2);
      目壳Y = (0.348 + 跃 * 0.44 * 急) * k;
      目壳旋X = (0.24 - 跃 * 0.40) * (是倒车 ? -1 : 1) * 急;
      目壳旋Z += 半拍 * 0.14;
      目上盖X = -0.16 - 跃 * 1.15;
      目币Y = 币基Y + 0.12 * 跃 * k;
      缩X = 1 + 0.14 * 落地压;
      缩Y = 1 - 0.16 * 落地压;
      缩Z = 1 + 0.14 * 落地压;
    } else {
      const 息 = Math.sin(t * 2.5);
      目壳Y = (0.348 + 息 * 0.016) * k;
      目上盖X = -0.44 - Math.max(0, 息) * 0.22;
      目币Y = 币基Y + Math.max(0, 息) * 0.015 * k;
    }

    if (是飞天) {
      目壳Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目壳旋Z += -重创.推向 * 0.36 * 重创.包络;
      目上盖X -= 0.55 * 重创.包络;
      缩X *= 1 + 0.18 * 重创.扁压;
      缩Y *= 1 - 0.20 * 重创.扁压;
      缩Z *= 1 + 0.18 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 34 : 是复活 || 是特攻 ? 18 : 走跑中 ? 16 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    const 上盖弹 = this.上壳簧.步进(目上盖X, dt);

    p.壳Y = 混(p.壳Y, 目壳Y);
    p.壳Z = 混(p.壳Z, 目壳Z);
    p.壳旋X = 混(p.壳旋X, 目壳旋X);
    p.壳旋Y = 混(p.壳旋Y, 目壳旋Y);
    p.壳旋Z = 混(p.壳旋Z, 目壳旋Z);
    p.上盖X = 上盖弹;
    p.币Y = 混(p.币Y, 目币Y);

    this.下壳枢.position.set(0, p.壳Y, p.壳Z);
    this.下壳枢.rotation.set(p.壳旋X, p.壳旋Y, p.壳旋Z);
    this.缩平.步进应用(this.下壳枢, 缩X, 缩Y, 缩Z, 16, dt);

    // 贼精眨眼与闭壳
    this.眨眼计时 -= dt;
    if (this.眨眼计时 < -0.14) this.眨眼计时 = 1.9 + Math.sin(t * 2.3) * 0.7;
    const 闭眼度 = 是死亡 ? 1.0 : 重创.激活 ? 0.9 : this.眨眼计时 < 0 ? 1.0 : 0;
    const 睑角 = -0.96 + 闭眼度 * 1.15;
    for (const 睑 of this.眼睑组) {
      睑.rotation.x = 睑角;
    }

    this.上壳枢.rotation.x = p.上盖X;
    this.大金币枢.position.y = p.币Y;
    const 目标币速 = 是死亡 ? 0 : 是特攻 ? 12.0 : 是复活 ? 9.5 : 2.6;
    this.大金币枢.rotation.y = this.金币旋相.步进(目标币速, 8, dt);
    if (this.金币材) {
      const 亮 = 是死亡 ? 0.08 : 是特攻 ? 0.95 : 0.35;
      this.金币材.emissiveIntensity = 平滑阻尼(this.金币材.emissiveIntensity, 亮, 10, dt);
    }

    // 死亡炸出一大片金币（一圈四散喷飞砸地弹跳）
    if (!环境 && 是死亡 && !this.死亡已爆币 && 亡态.倒 >= 0.25) {
      this.死亡已爆币 = true;
      for (let i = 0; i < this.预览金币池.length; i++) {
        const 粒 = this.预览金币池[i];
        const 角度 = (i / this.预览金币池.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const 平速 = 1.8 + Math.random() * 2.8;
        粒.x = (Math.random() - 0.5) * 0.26 * k;
        粒.y = (0.42 + Math.random() * 0.18) * k;
        粒.z = (Math.random() - 0.5) * 0.26 * k;
        粒.vx = Math.cos(角度) * 平速;
        粒.vz = Math.sin(角度) * 平速;
        粒.vy = 3.2 + Math.random() * 3.0;
        粒.maxLife = 0.68 + Math.random() * 0.16;
        粒.life = 粒.maxLife;
      }
    }

    // 特殊攻击张嘴喷金币预览（导出模型时不打包）
    if (!环境 && 是特攻 && 特相 >= 0.30 && 特相 <= 0.74) {
      this.预览喷币计时 += dt;
      if (this.预览喷币计时 >= 0.032) {
        this.预览喷币计时 = 0;
        const 粒 = this.预览金币池.find((d) => d.life <= 0) || this.预览金币池[0];
        if (粒) {
          粒.x = (Math.random() - 0.5) * 0.34 * k;
          粒.y = (0.56 + Math.random() * 0.22) * k;
          粒.z = 0.28 * k;
          粒.vx = (Math.random() - 0.5) * 2.8;
          粒.vy = 2.4 + Math.random() * 2.4;
          粒.vz = 5.2 + Math.random() * 2.6;
          粒.maxLife = 0.68;
          粒.life = 粒.maxLife;
        }
      }
    }

    for (const d of this.预览金币池) {
      if (d.life > 0 && !环境 && (是特攻 || 是死亡)) {
        d.life -= dt;
        d.vy -= 11 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.06 * k) {
          d.y = 0.06 * k;
          d.vy = Math.abs(d.vy) * 0.45;
          d.vx *= 0.8;
          d.vz *= 0.82;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 12 * dt;
        d.mesh.rotation.y += 16 * dt;
        d.mesh.scale.setScalar(0.65 + 0.45 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 8. 苍蝇组长（全面升级：蜂窝大红复眼 + 墨绿绒毛分节腹 + 黄色安全工帽 + 6条折角蝇腿搓手手 + 4片透脉蝇翅 + 恶心绿痰连环吐特攻）
// ==========================================
interface 苍蝇组长纹理套装 {
  复眼蜂窝图: THREE.CanvasTexture;
  绿甲毛纹图: THREE.CanvasTexture;
  翅脉透明图: THREE.CanvasTexture;
}

let 缓存苍蝇组长纹理: 苍蝇组长纹理套装 | null = null;

function 获取苍蝇组长纹理套装(): 苍蝇组长纹理套装 {
  if (缓存苍蝇组长纹理) return 缓存苍蝇组长纹理;
  const rand = 狂蛆伪随机(80241);

  // 1. 血红蜂窝六角形复眼图
  const 眼画 = document.createElement('canvas');
  眼画.width = 256;
  眼画.height = 256;
  const eCtx = 眼画.getContext('2d')!;
  const 眼渐 = eCtx.createRadialGradient(96, 86, 12, 128, 128, 136);
  眼渐.addColorStop(0.0, '#fca5a5');
  眼渐.addColorStop(0.42, '#ef4444');
  眼渐.addColorStop(0.85, '#991b1b');
  眼渐.addColorStop(1.0, '#450a0a');
  eCtx.fillStyle = 眼渐;
  eCtx.fillRect(0, 0, 256, 256);

  const 步 = 16;
  for (let row = -1; row < 20; row++) {
    for (let col = -1; col < 20; col++) {
      const cx = (col + (row % 2 === 0 ? 0 : 0.5)) * 步;
      const cy = row * (步 * 0.86);
      eCtx.strokeStyle = 'rgba(69, 10, 10, 0.58)';
      eCtx.lineWidth = 1.6;
      eCtx.beginPath();
      eCtx.arc(cx, cy, 步 * 0.44, 0, Math.PI * 2);
      eCtx.stroke();
      eCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      eCtx.beginPath();
      eCtx.arc(cx - 2, cy - 2, 步 * 0.16, 0, Math.PI * 2);
      eCtx.fill();
    }
  }

  // 2. 墨绿金属光泽+横节+绒毛小点腹甲图
  const 甲画 = document.createElement('canvas');
  甲画.width = 512;
  甲画.height = 512;
  const ctx = 甲画.getContext('2d')!;
  const 甲渐 = ctx.createLinearGradient(0, 0, 0, 512);
  甲渐.addColorStop(0.0, '#064e3b');
  甲渐.addColorStop(0.28, '#15803d');
  甲渐.addColorStop(0.55, '#166534');
  甲渐.addColorStop(0.82, '#14532d');
  甲渐.addColorStop(1.0, '#052e16');
  ctx.fillStyle = 甲渐;
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 76; y < 480; y += 84) {
    ctx.fillStyle = 'rgba(5, 46, 22, 0.65)';
    ctx.fillRect(0, y, 512, 16);
    ctx.fillStyle = 'rgba(134, 239, 172, 0.24)';
    ctx.fillRect(0, y - 6, 512, 6);
  }
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.strokeStyle = 'rgba(2, 20, 10, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 10, y + 6 + rand() * 10);
    ctx.stroke();
  }

  // 3. 透明苍蝇翅膀翅脉图
  const 翅画 = document.createElement('canvas');
  翅画.width = 256;
  翅画.height = 512;
  const wCtx = 翅画.getContext('2d')!;
  wCtx.clearRect(0, 0, 256, 512);
  wCtx.fillStyle = 'rgba(224, 242, 254, 0.34)';
  wCtx.beginPath();
  wCtx.ellipse(128, 256, 114, 238, 0, 0, Math.PI * 2);
  wCtx.fill();

  wCtx.strokeStyle = 'rgba(51, 65, 85, 0.72)';
  wCtx.lineWidth = 4;
  wCtx.beginPath();
  wCtx.ellipse(128, 256, 114, 238, 0, 0, Math.PI * 2);
  wCtx.stroke();

  wCtx.lineWidth = 3;
  const 脉线: [number, number, number, number, number, number][] = [
    [128, 36, 110, 220, 96, 468],
    [128, 36, 154, 210, 168, 456],
    [118, 120, 54, 250, 44, 380],
    [142, 130, 202, 240, 214, 370],
    [104, 280, 62, 340, 68, 430],
    [154, 280, 198, 340, 192, 424],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of 脉线) {
    wCtx.beginPath();
    wCtx.moveTo(x0, y0);
    wCtx.quadraticCurveTo(x1, y1, x2, y2);
    wCtx.stroke();
  }

  const 转图 = (c: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存苍蝇组长纹理 = {
    复眼蜂窝图: 转图(眼画),
    绿甲毛纹图: 转图(甲画),
    翅脉透明图: 转图(翅画),
  };
  return 缓存苍蝇组长纹理;
}

interface 绿痰弹粒 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 苍蝇组长模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 胸腹枢 = new THREE.Group();
  private 腹尾枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 口器枢 = new THREE.Group();
  private 左翅枢 = new THREE.Group();
  private 右翅枢 = new THREE.Group();
  private 左平衡翅枢 = new THREE.Group();
  private 右平衡翅枢 = new THREE.Group();

  private 前手左枢 = new THREE.Group();
  private 前手右枢 = new THREE.Group();
  private 中足左枢 = new THREE.Group();
  private 中足右枢 = new THREE.Group();
  private 后足左枢 = new THREE.Group();
  private 后足右枢 = new THREE.Group();
  private 复眼材: THREE.MeshStandardMaterial | null = null;

  private 尾气挂点 = new THREE.Object3D();
  private 预览绿痰池: 绿痰弹粒[] = [];
  private 预览喷痰计时 = 0;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 翅相 = new 平滑相位积分器(28);
  private 腹弹簧 = new 二阶惯性弹簧(-0.10, 120, 10);
  private 缩平 = new 平滑体积缩放();
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    躯Y: 0,
    躯Z: 0,
    躯旋X: 0,
    躯旋Y: 0,
    躯旋Z: 0,
    腹旋X: 0,
    头旋X: 0,
    头旋Y: 0,
    口器Z: 0,
    前手左X: 0,
    前手左Z: 0,
    前手右X: 0,
    前手右Z: 0,
    中足左X: 0,
    中足右X: 0,
    后足左X: 0,
    后足右X: 0,
  };

  constructor() {
    super('npc_fly_boss', '苍蝇组长', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.54 * k;
  }

  构建() {
    this.模型组.clear();
    this.预览绿痰池 = [];
    this.姿态态.已初始化 = false;
    this.翅相.重置(28);
    this.腹弹簧.重置(-0.10);
    this.缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const { 复眼蜂窝图, 绿甲毛纹图, 翅脉透明图 } = 获取苍蝇组长纹理套装();

    const 绿甲材 = new THREE.MeshPhysicalMaterial({
      map: 绿甲毛纹图,
      roughness: 0.24,
      metalness: 0.42,
      iridescence: 0.65,
      iridescenceIOR: 1.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
    });
    const 深墨肢材 = 光滑着色(0x052e16);
    this.复眼材 = new THREE.MeshPhysicalMaterial({
      map: 复眼蜂窝图,
      emissive: 0x991b1b,
      emissiveIntensity: 0.38,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
    });
    const 工帽黄材 = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.20,
      metalness: 0.08,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      side: THREE.DoubleSide,
    });
    const 工帽红标材 = 粗糙着色(0xdc2626);
    const 翅膜材 = new THREE.MeshPhysicalMaterial({
      map: 翅脉透明图,
      transparent: true,
      depthWrite: false,
      roughness: 0.12,
      iridescence: 0.85,
      iridescenceIOR: 1.36,
      side: THREE.DoubleSide,
    });
    const 口器紫黑材 = 粗糙着色(0x3f2c33);
    const 绿痰材 = new THREE.MeshPhysicalMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      clearcoat: 0.6,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '苍蝇组长总枢';
    this.模型组.add(this.总枢);

    this.胸腹枢 = new THREE.Group();
    this.胸腹枢.name = '胸腹枢';
    this.胸腹枢.position.set(0, 0.78 * k, 0);
    this.总枢.add(this.胸腹枢);

    // 1. 圆鼓鼓的中胸 + 颈过渡肌 + 贴胸哨绳与圆润小黄哨
    const 胸部 = new THREE.Mesh(new THREE.SphereGeometry(0.34 * k, 22, 18), 绿甲材);
    胸部.scale.set(0.95, 0.92, 1.12);
    胸部.position.set(0, 0.06 * k, 0.12 * k);
    胸部.castShadow = true;
    this.胸腹枢.add(胸部);

    const 颈过渡 = new THREE.Mesh(new THREE.SphereGeometry(0.185 * k, 16, 12), 绿甲材);
    颈过渡.scale.set(1.0, 0.90, 1.18);
    颈过渡.position.set(0, 0.14 * k, 0.31 * k);
    this.胸腹枢.add(颈过渡);

    const 哨绳 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.15 * k, 0.15 * k, 0.29 * k),
          new THREE.Vector3(-0.09 * k, -0.04 * k, 0.38 * k),
          new THREE.Vector3(0, -0.14 * k, 0.39 * k),
          new THREE.Vector3(0.09 * k, -0.04 * k, 0.38 * k),
          new THREE.Vector3(0.15 * k, 0.15 * k, 0.29 * k),
        ],
        0.013 * k,
        0.013 * k,
        16,
        8
      ),
      工帽红标材
    );
    this.胸腹枢.add(哨绳);

    const 哨扣环 = new THREE.Mesh(new THREE.TorusGeometry(0.024 * k, 0.008 * k, 8, 12), 工帽黄材);
    哨扣环.position.set(0, -0.125 * k, 0.395 * k);
    const 哨鼓体 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 14, 12), 工帽黄材);
    哨鼓体.scale.set(0.85, 1.0, 1.12);
    哨鼓体.position.set(0, -0.165 * k, 0.405 * k);
    const 哨嘴 = new THREE.Mesh(new THREE.CapsuleGeometry(0.026 * k, 0.055 * k, 6, 10), 工帽黄材);
    哨嘴.rotation.x = Math.PI * 0.45;
    哨嘴.position.set(0, -0.155 * k, 0.455 * k);
    this.胸腹枢.add(哨扣环, 哨鼓体, 哨嘴);

    // 2. 放样五节环纹肥胖大蝇腹（严格从尾尖向腰部推进确保法线100%朝外不透明，带腰节过渡环防分离）
    this.腹尾枢 = new THREE.Group();
    this.腹尾枢.position.set(0, 0.04 * k, -0.14 * k);
    this.胸腹枢.add(this.腹尾枢);

    const 腰节环 = new THREE.Mesh(new THREE.SphereGeometry(0.185 * k, 16, 12), 深墨肢材);
    腰节环.scale.set(1.0, 0.92, 0.85);
    腰节环.position.set(0, 0.0, 0.02 * k);
    this.腹尾枢.add(腰节环);

    const 腹环列: THREE.Vector3[][] = [];
    const 腹段数 = 24;
    const 径向段 = 20;
    for (let i = 0; i <= 腹段数; i++) {
      const u = i / 腹段数;
      const z = -u * 0.72 * k;
      const 包络 = 0.34 * (1 - u) + Math.sin(Math.pow(u, 0.68) * Math.PI * 0.97);
      const 节沟 = 1 - 0.13 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4.5)), 3.2);
      const r = Math.max(0.024 * k, 0.39 * k * 包络 * 节沟);
      const 环: THREE.Vector3[] = [];
      for (let j = 0; j < 径向段; j++) {
        const ang = (j / 径向段) * Math.PI * 2;
        环.push(
          new THREE.Vector3(
            Math.cos(ang) * r * 0.96,
            Math.sin(ang) * r * 0.88 - Math.sin(u * Math.PI) * 0.04 * k,
            z
          )
        );
      }
      腹环列.push(环);
    }
    腹环列.reverse();
    const 大屁股几 = 创建放样截面几何(腹环列, true, true);
    const 大屁股 = new THREE.Mesh(大屁股几, 绿甲材);
    大屁股.castShadow = true;
    this.腹尾枢.add(大屁股);

    // 3. 大复眼蝇头 + 触角 + 实体闭合雕琢黄色安全工帽 + 弯管吮吸口器
    this.头枢 = new THREE.Group();
    this.头枢.position.set(0, 0.20 * k, 0.44 * k);
    this.胸腹枢.add(this.头枢);

    const 颅壳 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * k, 20, 16), 绿甲材);
    this.头枢.add(颅壳);

    for (const sx of [-1, 1]) {
      const 复眼 = new THREE.Mesh(new THREE.SphereGeometry(0.168 * k, 18, 14), this.复眼材);
      复眼.scale.set(0.92, 1.16, 1.04);
      复眼.position.set(sx * 0.165 * k, 0.04 * k, 0.11 * k);
      复眼.rotation.y = sx * 0.25;
      复眼.castShadow = true;
      this.头枢.add(复眼);

      const 触角 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.055 * k, 0.08 * k, 0.175 * k),
            new THREE.Vector3(sx * 0.09 * k, 0.16 * k, 0.25 * k),
            new THREE.Vector3(sx * 0.14 * k, 0.21 * k, 0.28 * k),
          ],
          0.020 * k,
          0.008 * k,
          8,
          6
        ),
        深墨肢材
      );
      const 触角尖 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 8, 8), 深墨肢材);
      触角尖.position.set(sx * 0.14 * k, 0.21 * k, 0.28 * k);
      this.头枢.add(触角, 触角尖);
    }

    // 歪戴在头顶的实体黄色安全工帽（严格自下帽檐向上顶点排序，彻底消除透明穿透）
    const 工帽组 = new THREE.Group();
    工帽组.position.set(0, 0.165 * k, -0.02 * k);
    工帽组.rotation.set(-0.18, 0, 0.10);
    const 帽轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.238 * k, 0.0),
      new THREE.Vector2(0.296 * k, 0.014 * k),
      new THREE.Vector2(0.254 * k, 0.044 * k),
      new THREE.Vector2(0.216 * k, 0.172 * k),
      new THREE.Vector2(0.120 * k, 0.236 * k),
      new THREE.Vector2(0.0, 0.246 * k),
    ];
    const 帽壳 = new THREE.Mesh(new THREE.LatheGeometry(帽轮廓, 26), 工帽黄材);
    帽壳.scale.set(1.0, 1.0, 1.12);
    帽壳.castShadow = true;
    工帽组.add(帽壳);

    const 帽脊形 = new THREE.Shape();
    帽脊形.moveTo(-0.14 * k, 0);
    帽脊形.quadraticCurveTo(0, 0.09 * k, 0.14 * k, 0);
    帽脊形.closePath();
    const 红顶脊 = new THREE.Mesh(
      居中挤出(帽脊形, 0.048 * k, 0.010 * k, 0.008 * k, 2, 12),
      工帽红标材
    );
    红顶脊.rotation.y = Math.PI * 0.5;
    红顶脊.position.set(0, 0.220 * k, 0);
    工帽组.add(红顶脊);

    const 组长铭牌 = new THREE.Mesh(
      创建圆角方体几何(0.11 * k, 0.064 * k, 0.032 * k, 0.016 * k, 4, 2),
      工帽红标材
    );
    组长铭牌.position.set(0, 0.115 * k, 0.242 * k);
    组长铭牌.rotation.x = -0.40;
    工帽组.add(组长铭牌);
    this.头枢.add(工帽组);

    // 弯曲可伸缩吮吸口器
    this.口器枢 = new THREE.Group();
    this.口器枢.position.set(0, -0.14 * k, 0.18 * k);
    this.头枢.add(this.口器枢);

    const 吸管口器 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.07 * k, 0.06 * k),
          new THREE.Vector3(0, -0.15 * k, 0.14 * k),
        ],
        0.042 * k,
        0.026 * k,
        12,
        8
      ),
      口器紫黑材
    );
    this.口器枢.add(吸管口器);

    const 口吸盘 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 12, 10), 口器紫黑材);
    口吸盘.scale.set(1.18, 0.55, 1.18);
    口吸盘.position.set(0, -0.15 * k, 0.15 * k);
    this.口器枢.add(口吸盘);

    // 4. 嵌胸翅根关节窝 + 虹彩主翅 + 后小平衡翅
    const 大翅几 = 创建弧面蝇翅几何(1.06 * k, 0.58 * k, 0.062 * k);
    const 小翅几 = 创建弧面蝇翅几何(0.50 * k, 0.28 * k, 0.032 * k);
    for (const [sx, 翅枢, 平衡枢] of [
      [-1, this.左翅枢, this.左平衡翅枢],
      [1, this.右翅枢, this.右平衡翅枢],
    ] as const) {
      翅枢.position.set(sx * 0.165 * k, 0.275 * k, 0.04 * k);
      const 大翅窝 = new THREE.Mesh(new THREE.SphereGeometry(0.064 * k, 10, 8), 绿甲材);
      const 大翅 = new THREE.Mesh(大翅几, 翅膜材);
      大翅.rotation.set(0.14, sx * -0.46 + Math.PI, 0);
      大翅.position.set(sx * 0.03 * k, 0.015 * k, 0);
      翅枢.add(大翅窝, 大翅);
      this.胸腹枢.add(翅枢);

      平衡枢.position.set(sx * 0.195 * k, 0.195 * k, -0.14 * k);
      const 小翅窝 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 8, 8), 绿甲材);
      const 小翅 = new THREE.Mesh(小翅几, 翅膜材);
      小翅.rotation.set(0.10, sx * -0.78 + Math.PI, 0);
      平衡枢.add(小翅窝, 小翅);
      this.胸腹枢.add(平衡枢);
    }

    // 5. 六条基节深嵌胸腹的弯曲有机苍蝇节肢（彻底告别悬空棍棒与分离关节）
    for (const [sx, 前手] of [
      [-1, this.前手左枢],
      [1, this.前手右枢],
    ] as const) {
      前手.position.set(sx * 0.185 * k, -0.04 * k, 0.30 * k);
      const 肩基球 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 12, 10), 绿甲材);
      前手.add(肩基球);

      const 弯前臂 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.03 * k, -0.055 * k, 0.075 * k),
            new THREE.Vector3(sx * -0.045 * k, -0.092 * k, 0.165 * k),
            new THREE.Vector3(sx * -0.095 * k, -0.115 * k, 0.245 * k),
          ],
          0.046 * k,
          0.026 * k,
          14,
          8
        ),
        深墨肢材
      );
      前手.add(弯前臂);

      const 肘微结 = new THREE.Mesh(new THREE.SphereGeometry(0.034 * k, 10, 8), 绿甲材);
      肘微结.position.set(sx * -0.045 * k, -0.092 * k, 0.165 * k);
      前手.add(肘微结);

      const 小爪掌 = new THREE.Mesh(new THREE.SphereGeometry(0.040 * k, 10, 8), 深墨肢材);
      小爪掌.scale.set(1.05, 0.80, 1.25);
      小爪掌.position.set(sx * -0.098 * k, -0.115 * k, 0.252 * k);
      前手.add(小爪掌);
      this.胸腹枢.add(前手);
    }

    const 建弯足 = (父: THREE.Group, x: number, y: number, z: number, 摆X: number, 落地高: number, 后掠: number) => {
      父.position.set(x, y, z);
      const 方向 = Math.sign(x);
      const 基节球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 12, 10), 绿甲材);
      父.add(基节球);

      const 膝位 = new THREE.Vector3(方向 * 摆X * 1.15, -落地高 * 0.36, 后掠 * 0.4);
      const 踝位 = new THREE.Vector3(方向 * 摆X * 0.92, -落地高 + 0.026 * k, 后掠);

      const 股管 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(方向 * 摆X * 0.72, -落地高 * 0.10, 后掠 * 0.18),
            膝位,
          ],
          0.052 * k,
          0.036 * k,
          10,
          8
        ),
        深墨肢材
      );
      股管.castShadow = true;
      父.add(股管);

      const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.040 * k, 10, 8), 绿甲材);
      膝球.position.copy(膝位);
      父.add(膝球);

      const 胫管 = new THREE.Mesh(
        创建弯管几何(
          [
            膝位,
            new THREE.Vector3(方向 * 摆X * 1.04, -落地高 * 0.68, 后掠 * 0.72),
            踝位,
          ],
          0.036 * k,
          0.023 * k,
          10,
          8
        ),
        深墨肢材
      );
      胫管.castShadow = true;
      父.add(胫管);

      const 爪垫 = new THREE.Mesh(new THREE.SphereGeometry(0.040 * k, 10, 8), 深墨肢材);
      爪垫.scale.set(1.18, 0.56, 1.42);
      爪垫.position.set(踝位.x, -落地高 + 0.020 * k, 踝位.z + 0.028 * k);
      父.add(爪垫);
      this.胸腹枢.add(父);
    };

    建弯足(this.中足左枢, -0.175 * k, -0.13 * k, 0.08 * k, 0.16 * k, 0.65 * k, 0.03 * k);
    建弯足(this.中足右枢, 0.175 * k, -0.13 * k, 0.08 * k, 0.16 * k, 0.65 * k, 0.03 * k);
    建弯足(this.后足左枢, -0.155 * k, -0.12 * k, -0.12 * k, 0.17 * k, 0.66 * k, -0.10 * k);
    建弯足(this.后足右枢, 0.155 * k, -0.12 * k, -0.12 * k, 0.17 * k, 0.66 * k, -0.10 * k);

    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, -0.02 * k, -0.84 * k);
    this.腹尾枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 预览专用恶心绿痰酸液球池（导出模型时不打包）
    const 痰几 = new THREE.SphereGeometry(0.072 * k, 10, 8);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(痰几, 绿痰材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览绿痰池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.72,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 11.4 : 8.6) * 活 : 2.4;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 8, dt);
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.08) / 1.08 : 0;

    let 目躯Y = 0.78 * k;
    let 目躯Z = 0;
    let 目躯旋X = 0.06;
    let 目躯旋Y = 0;
    let 目躯旋Z = -惯.有效侧偏 * 0.26;
    let 目腹旋X = -0.10;
    let 目头旋X = 0;
    let 目头旋Y = 0;
    let 目口器Z = 0.18 * k;

    let 目左X = 0;
    let 目左Z = 0;
    let 目右X = 0;
    let 目右Z = 0;
    let 目中左X = 0;
    let 目中右X = 0;
    let 目后左X = 0;
    let 目后右X = 0;

    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;
    let 翅频 = 28;
    let 翅幅 = 0.24;

    if (是死亡) {
      // 非循环死亡：打旋坠地翻肚子，翅膀僵停，六条腿缩成一团不动
      const d = 亡态.终倒;
      目躯Y = (0.78 - 0.10 * 亡态.蓄 + 0.10 * 亡态.弹 - 0.34 * d) * k;
      目躯旋X = -0.25 * 亡态.蓄;
      目躯旋Z = 2.85 * d;
      目腹旋X = -0.42 * d;
      目左X = -0.85 * d;
      目右X = -0.85 * d;
      目中左X = -0.75 * d;
      目中右X = -0.75 * d;
      目后左X = -0.75 * d;
      目后右X = -0.75 * d;
      翅幅 = 0.24 * Math.max(0, 1 - 亡态.倒);
    } else if (是复活) {
      // 复活入场：高空盘旋嗡嗡俯冲 -> 急刹振翅轻落踩地搓手
      翅频 = 48;
      翅幅 = 0.38;
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const 落 = Math.pow(1 - p, 1.45);
        目躯Y = (0.78 + 1.95 * 落 + Math.sin(p * Math.PI) * 0.22) * k;
        目躯旋X = 0.42 * 落;
        目躯旋Y = (1 - p) * Math.PI * 2;
        目中左X = 0.52 * 落;
        目中右X = 0.52 * 落;
        目后左X = 0.52 * 落;
        目后右X = 0.52 * 落;
      } else {
        const q = (复相 - 0.68) / 0.32;
        const 刹 = Math.sin(q * Math.PI);
        目躯Y = (0.78 + 0.16 * 刹) * k;
        目躯旋X = -0.24 * 刹;
        目左X = -0.45 * 刹;
        目右X = -0.45 * 刹;
      }
    } else if (是特攻) {
      // 特殊攻击（恶心绿痰连环吐）：悬空鼓胀大绿屁股狂搓前腿憋痰 -> 前探伸口器扫射连吐酸绿口水 -> 抹嘴
      翅频 = 46;
      翅幅 = 0.36;
      const 憋 = 特相 < 0.30 ? Math.sin((特相 / 0.30) * Math.PI * 0.5) : 0;
      const 吐 = 特相 >= 0.30 && 特相 < 0.74 ? Math.sin(((特相 - 0.30) / 0.44) * Math.PI) : 0;
      const 抹 = 特相 >= 0.74 ? Math.sin(((特相 - 0.74) / 0.26) * Math.PI) : 0;

      目躯Y = (0.78 + 0.38 * 憋 + 0.28 * 吐) * k;
      目躯Z = (-0.16 * 憋 + 0.26 * 吐) * k;
      目躯旋X = -0.28 * 憋 + 0.32 * 吐;
      目腹旋X = -0.32 * 憋 + 0.24 * 吐;
      缩X = 1 + 0.16 * 憋;
      缩Y = 1 + 0.14 * 憋;
      缩Z = 1 + 0.18 * 憋;
      目头旋X = -0.24 * 憋 + 0.36 * 吐;
      目口器Z = (0.18 + 0.16 * 吐) * k;
      目左X = -0.35 + Math.sin(t * 36) * 0.35 * (憋 + 抹);
      目右X = -0.35 - Math.sin(t * 36) * 0.35 * (憋 + 抹);
      目左Z = 0.35 * 憋;
      目右Z = -0.35 * 憋;
    } else if (是攻) {
      // 高爆冲叮刺：急速振翅高蓄后仰 -> 如飞镖般猛冲直刺戳口器震定
      翅频 = 58;
      翅幅 = 0.44;
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.64);
      const 侧 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
      目躯Y = (0.78 + 0.36 * 蓄 - 0.06 * 刺) * k;
      目躯Z = (-0.28 * 蓄 + 0.64 * 刺) * k;
      目躯旋X = -0.42 * 蓄 + 0.64 * 刺;
      目躯旋Y = 侧 * (-0.42 * 蓄 + 0.58 * 刺);
      目躯旋Z += 震 * 0.045;
      缩Z = 1 - 0.10 * 蓄 + 0.20 * 刺;
      目头旋X = -0.22 * 蓄 + 0.32 * 刺;
      目口器Z = (0.18 + 0.20 * 刺) * k;
      目左X = -0.25 + 0.45 * 蓄 - 0.85 * 刺;
      目右X = -0.25 + 0.45 * 蓄 - 0.85 * 刺;
    } else if (是嘲讽) {
      // 悬空欠揍扭大屁股，前爪疯狂搓手得意坏笑
      翅频 = 36;
      目躯Y = (0.94 + Math.sin(t * 8) * 0.08) * k;
      目躯旋Z += Math.sin(t * 7.5) * 0.26;
      目腹旋X = -0.25 + Math.sin(t * 15) * 0.24;
      目左X = -0.35 + Math.sin(t * 28) * 0.28;
      目右X = -0.35 - Math.sin(t * 28) * 0.28;
      目左Z = 0.36;
      目右Z = -0.36;
    } else if (是笑话) {
      const 笑 = Math.sin(t * 14);
      目躯旋X = -0.24 - 0.14 * 笑;
      目腹旋X = -0.32 * Math.abs(笑);
    } else if (是跳舞) {
      翅频 = 38;
      const 舞 = Math.sin(t * 7.5);
      目躯Y = (0.92 + Math.abs(舞) * 0.16) * k;
      目躯旋Z += 舞 * 0.24;
      目左Z = 0.45 * 舞;
      目右Z = 0.45 * 舞;
    } else if (是庆祝) {
      翅频 = 44;
      const 跳 = Math.max(0, Math.sin(t * 8.0));
      目躯Y = (0.86 + 跳 * 0.42) * k;
      目左Z = -0.65;
      目右Z = 0.65;
    } else if (是吟唱) {
      目躯Y = (0.94 + Math.sin(t * 3.5) * 0.06) * k;
      目左X = -0.25 + Math.sin(t * 24) * 0.22;
      目右X = -0.25 - Math.sin(t * 24) * 0.22;
    } else if (是眩晕 || 是失控) {
      目躯旋Z += Math.sin(t * 11) * 0.34;
      目头旋Y = Math.sin(t * 9) * 0.45;
      翅频 = 16;
    } else if (走跑中) {
      // 低空贴地掠飞带六腿同步迈腾
      翅频 = 是加速 ? 52 : 38;
      翅幅 = 是加速 ? 0.42 : 0.32;
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.25 : 1.0;
      目躯Y = (0.84 + Math.sin(t * 12) * 0.06) * k;
      目躯旋X = (是倒车 ? -0.10 : 0.22) * 急;
      目躯旋Z += s * 0.14;
      目中左X = c * 0.55 * 急;
      目中右X = -c * 0.55 * 急;
      目后左X = -c * 0.55 * 急;
      目后右X = c * 0.55 * 急;
    } else {
      // 待机：经典搓手手！两只前足凑到嘴前不停搓搓揉揉，大屁股一翘一翘
      const 搓 = Math.sin(t * 22);
      目躯Y = (0.78 + Math.sin(t * 3.2) * 0.03) * k;
      目腹旋X = -0.12 + Math.sin(t * 3.2) * 0.08;
      目头旋Y = Math.sin(t * 1.4) * 0.18;
      目左X = -0.28 + 搓 * 0.18;
      目右X = -0.28 - 搓 * 0.18;
      目左Z = 0.24;
      目右Z = -0.24;
    }

    if (是飞天) {
      目躯Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目躯旋Z += -重创.推向 * 0.36 * 重创.包络;
      缩X *= 1 + 0.16 * 重创.扁压;
      缩Y *= 1 - 0.18 * 重创.扁压;
      缩Z *= 1 + 0.16 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 34 : 是复活 || 是特攻 ? 18 : 走跑中 ? 14 : 9;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    const 腹弹 = this.腹弹簧.步进(目腹旋X, dt);

    p.躯Y = 混(p.躯Y, 目躯Y);
    p.躯Z = 混(p.躯Z, 目躯Z);
    p.躯旋X = 混(p.躯旋X, 目躯旋X);
    p.躯旋Y = 混(p.躯旋Y, 目躯旋Y);
    p.躯旋Z = 混(p.躯旋Z, 目躯旋Z);
    p.腹旋X = 腹弹;
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.口器Z = 混(p.口器Z, 目口器Z);
    p.前手左X = 混(p.前手左X, 目左X);
    p.前手左Z = 混(p.前手左Z, 目左Z);
    p.前手右X = 混(p.前手右X, 目右X);
    p.前手右Z = 混(p.前手右Z, 目右Z);
    p.中足左X = 混(p.中足左X, 目中左X);
    p.中足右X = 混(p.中足右X, 目中右X);
    p.后足左X = 混(p.后足左X, 目后左X);
    p.后足右X = 混(p.后足右X, 目后右X);

    this.胸腹枢.position.set(0, p.躯Y, p.躯Z);
    this.胸腹枢.rotation.set(p.躯旋X, p.躯旋Y, p.躯旋Z);
    this.缩平.步进应用(this.胸腹枢, 缩X, 缩Y, 缩Z, 16, dt);

    this.腹尾枢.rotation.x = p.腹旋X;
    this.头枢.rotation.set(p.头旋X, p.头旋Y, 0);
    this.口器枢.position.z = p.口器Z;

    this.前手左枢.rotation.set(p.前手左X, 0, p.前手左Z);
    this.前手右枢.rotation.set(p.前手右X, 0, p.前手右Z);
    this.中足左枢.rotation.x = p.中足左X;
    this.中足右枢.rotation.x = p.中足右X;
    this.后足左枢.rotation.x = p.后足左X;
    this.后足右枢.rotation.x = p.后足右X;

    // 连续相位积分高频扇动四片弧面苍蝇翅（切换动作绝不跳帧）
    const 翅相位 = this.翅相.步进(是死亡 ? 0 : 翅频, 10, dt);
    const 扇 = Math.sin(翅相位) * 翅幅;
    this.左翅枢.rotation.z = 扇;
    this.右翅枢.rotation.z = -扇;
    this.左平衡翅枢.rotation.z = -扇 * 1.1;
    this.右平衡翅枢.rotation.z = 扇 * 1.1;

    if (this.复眼材) {
      const 目标亮 = 是死亡 ? 0.04 : 是特攻 ? 0.95 : 0.38;
      this.复眼材.emissiveIntensity = 平滑阻尼(this.复眼材.emissiveIntensity, 目标亮, 10, dt);
    }

    // 特殊攻击连环吐恶心绿痰（预览专用，导出模型时不打包）
    if (!环境 && 是特攻 && 特相 >= 0.30 && 特相 <= 0.74) {
      this.预览喷痰计时 += dt;
      if (this.预览喷痰计时 >= 0.042) {
        this.预览喷痰计时 = 0;
        const 粒 = this.预览绿痰池.find((d) => d.life <= 0) || this.预览绿痰池[0];
        if (粒) {
          粒.x = (Math.random() - 0.5) * 0.24 * k;
          粒.y = p.躯Y + 0.06 * k;
          粒.z = p.躯Z + 0.62 * k;
          粒.vx = (Math.random() - 0.5) * 2.2;
          粒.vy = 1.6 + Math.random() * 1.8;
          粒.vz = 5.4 + Math.random() * 2.8;
          粒.maxLife = 0.65;
          粒.life = 粒.maxLife;
        }
      }
    }

    for (const d of this.预览绿痰池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 11 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.06 * k) {
          d.y = 0.06 * k;
          d.vy = Math.abs(d.vy) * 0.22;
          d.vx *= 0.65;
          d.vz *= 0.68;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.scale.set(0.6 + 0.7 * 比, 0.55 + 0.5 * 比, 0.7 + 0.8 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 9. 苍蝇蛋（密恐版：一颗颗紧紧挤成一堆的米粒虫卵丘 + 起伏搏动活卵 + 缝隙血红幼眼 + 爆卵喷涌特殊攻击）
// ==========================================
interface 苍蝇蛋纹理套装 {
  密恐卵膜图: THREE.CanvasTexture;
  密恐凹坑图: THREE.CanvasTexture;
  粘液底图: THREE.CanvasTexture;
}

let 缓存苍蝇蛋纹理: 苍蝇蛋纹理套装 | null = null;

function 获取苍蝇蛋纹理套装(): 苍蝇蛋纹理套装 {
  if (缓存苍蝇蛋纹理) return 缓存苍蝇蛋纹理;
  const rand = 狂蛆伪随机(90377);

  // 1. 密密麻麻微孔斑点与暗纹幼胚蛋壳图
  const 卵画 = document.createElement('canvas');
  卵画.width = 512;
  卵画.height = 512;
  const ctx = 卵画.getContext('2d')!;

  const 凹凸画 = document.createElement('canvas');
  凹凸画.width = 512;
  凹凸画.height = 512;
  const bCtx = 凹凸画.getContext('2d')!;

  const 底渐 = ctx.createLinearGradient(0, 0, 0, 512);
  底渐.addColorStop(0.0, '#fef9c3');
  底渐.addColorStop(0.50, '#ecfccb');
  底渐.addColorStop(1.0, '#bef264');
  ctx.fillStyle = 底渐;
  ctx.fillRect(0, 0, 512, 512);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, 512, 512);

  // 密密麻麻排成窝的小圆孔与深色凹窝（强化密恐颗粒感）
  for (let i = 0; i < 320; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 3 + rand() * 8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(101, 163, 13, 0.34)' : i % 2 === 0 ? 'rgba(63, 98, 18, 0.28)' : 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(77, 124, 15, 0.40)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    bCtx.fillStyle = i % 2 === 0 ? '#303030' : '#dcdcdc';
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 2. 黏糊糊酸绿底座粘液网图
  const 液画 = document.createElement('canvas');
  液画.width = 256;
  液画.height = 256;
  const sCtx = 液画.getContext('2d')!;
  const 液渐 = sCtx.createRadialGradient(128, 128, 16, 128, 128, 128);
  液渐.addColorStop(0.0, '#84cc16');
  液渐.addColorStop(0.68, '#4d7c0f');
  液渐.addColorStop(1.0, '#365314');
  sCtx.fillStyle = 液渐;
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    sCtx.fillStyle = 'rgba(217, 249, 157, 0.32)';
    sCtx.beginPath();
    sCtx.arc(rand() * 256, rand() * 256, 3 + rand() * 9, 0, Math.PI * 2);
    sCtx.fill();
  }

  const 设图 = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存苍蝇蛋纹理 = {
    密恐卵膜图: 设图(卵画, true),
    密恐凹坑图: 设图(凹凸画, false),
    粘液底图: 设图(液画, true),
  };
  return 缓存苍蝇蛋纹理;
}

interface 活卵单元 {
  mesh: THREE.Mesh;
  基尺X: number;
  基尺Y: number;
  基尺Z: number;
  基X: number;
  基Y: number;
  基Z: number;
  相位: number;
}

interface 爆卵弹粒 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class 苍蝇蛋模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 卵堆枢 = new THREE.Group();
  private 活卵群: 活卵单元[] = [];
  private 幼眼材: THREE.MeshStandardMaterial | null = null;

  private 尾气挂点 = new THREE.Object3D();
  private 预览爆卵池: 爆卵弹粒[] = [];
  private 预览喷卵计时 = 0;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 卵搏相 = new 平滑相位积分器(4.6);
  private 果冻Z簧 = new 二阶惯性弹簧(0, 110, 8.5);
  private 缩平 = new 平滑体积缩放();
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    堆Y: 0,
    堆Z: 0,
    堆旋X: 0,
    堆旋Y: 0,
    堆旋Z: 0,
  };

  constructor() {
    super('npc_fly_egg', '苍蝇蛋', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.15 * k;
  }

  构建() {
    this.模型组.clear();
    this.活卵群 = [];
    this.预览爆卵池 = [];
    this.姿态态.已初始化 = false;
    this.卵搏相.重置(4.6);
    this.果冻Z簧.重置(0);
    this.缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const rand = 狂蛆伪随机(61888);
    const { 密恐卵膜图, 密恐凹坑图, 粘液底图 } = 获取苍蝇蛋纹理套装();

    const 浅黄卵材 = new THREE.MeshPhysicalMaterial({
      color: 0xfefce8,
      map: 密恐卵膜图,
      bumpMap: 密恐凹坑图,
      bumpScale: 0.04 * k,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    const 青黄卵材 = new THREE.MeshPhysicalMaterial({
      color: 0xd9f99d,
      map: 密恐卵膜图,
      bumpMap: 密恐凹坑图,
      bumpScale: 0.045 * k,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.68,
      clearcoatRoughness: 0.16,
    });
    const 浓浆卵材 = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      map: 密恐卵膜图,
      bumpMap: 密恐凹坑图,
      bumpScale: 0.035 * k,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.78,
      clearcoatRoughness: 0.12,
    });
    const 粘液底座材 = new THREE.MeshPhysicalMaterial({
      map: 粘液底图,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.10,
    });
    const 暗气孔材 = 粗糙着色(0x365314);
    this.幼眼材 = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.35,
      roughness: 0.14,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '苍蝇蛋总枢';
    this.模型组.add(this.总枢);

    this.卵堆枢 = new THREE.Group();
    this.卵堆枢.name = '苍蝇蛋卵堆枢';
    this.总枢.add(this.卵堆枢);

    // 1. 底部一滩墨绿黏稠卵胶底座（稳稳贴合地面 y=0）
    const 粘液盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.56 * k, 0.62 * k, 0.08 * k, 26), 粘液底座材);
    粘液盘.position.y = 0.04 * k;
    粘液盘.castShadow = true;
    this.卵堆枢.add(粘液盘);

    const 卵芯粘团 = new THREE.Mesh(new THREE.SphereGeometry(0.38 * k, 18, 14), 粘液底座材);
    卵芯粘团.scale.set(1.12, 0.92, 1.08);
    卵芯粘团.position.y = 0.38 * k;
    this.卵堆枢.add(卵芯粘团);

    // 攀附牵连在卵堆表面的粘液丝网条（弯管贴附）
    const 粘液丝合集: THREE.BufferGeometry[] = [];
    for (let w = 0; w < 6; w++) {
      const a0 = (w / 6) * Math.PI * 2 + 0.15;
      const a1 = a0 + 0.85;
      粘液丝合集.push(
        创建弯管几何(
          [
            new THREE.Vector3(Math.cos(a0) * 0.50 * k, 0.10 * k, Math.sin(a0) * 0.50 * k),
            new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * 0.44 * k, 0.48 * k, Math.sin((a0 + a1) * 0.5) * 0.44 * k),
            new THREE.Vector3(Math.cos(a1) * 0.24 * k, 0.84 * k, Math.sin(a1) * 0.24 * k),
          ],
          0.022 * k,
          0.010 * k,
          12,
          6
        )
      );
    }
    const 粘液丝网 = new THREE.Mesh(合并静态几何组(粘液丝合集), 粘液底座材);
    粘液丝网.castShadow = true;
    this.卵堆枢.add(粘液丝网);

    // 2. 用六十多颗细长米粒形苍蝇卵严丝合缝挤成一大堆（分三色合并静态网格降绘调 + 保留18颗独立搏动活卵）
    const 三组几何: THREE.BufferGeometry[][] = [[], [], []];
    const 单卵模板 = new THREE.CapsuleGeometry(0.082 * k, 0.14 * k, 5, 10);
    const 矩阵 = new THREE.Matrix4();
    const 欧拉 = new THREE.Euler();
    const 四元 = new THREE.Quaternion();
    const 缩量 = new THREE.Vector3();
    const 位置 = new THREE.Vector3();

    const 总静态颗数 = 58;
    for (let i = 0; i < 总静态颗数; i++) {
      const h比 = i / (总静态颗数 - 1);
      const 层高 = (0.22 + Math.pow(h比, 0.85) * 0.72) * k;
      const 圈半径 = (0.44 * Math.sqrt(Math.max(0.04, 1 - h比 * 0.92))) * (0.88 + rand() * 0.24) * k;
      const 角 = i * 2.399963 + (rand() - 0.5) * 0.24;

      const px = Math.cos(角) * 圈半径;
      const pz = Math.sin(角) * 圈半径;
      const py = 层高;

      欧拉.set(
        Math.cos(角) * (0.35 + rand() * 0.45) - Math.PI * 0.10,
        角 + (rand() - 0.5) * 0.8,
        -Math.sin(角) * (0.35 + rand() * 0.45)
      );
      四元.setFromEuler(欧拉);
      const 尺 = 0.80 + rand() * 0.44;
      缩量.set(尺, 尺 * (0.95 + rand() * 0.35), 尺);
      位置.set(px, py, pz);
      矩阵.compose(位置, 四元, 缩量);

      const 几 = 单卵模板.clone();
      几.applyMatrix4(矩阵);
      三组几何[i % 3].push(几);
    }
    单卵模板.dispose();

    const 材表 = [浅黄卵材, 青黄卵材, 浓浆卵材];
    for (let gIdx = 0; gIdx < 3; gIdx++) {
      if (三组几何[gIdx].length === 0) continue;
      const 合几 = 合并静态几何组(三组几何[gIdx]);
      const 卵簇网 = new THREE.Mesh(合几, 材表[gIdx]);
      卵簇网.castShadow = true;
      卵簇网.receiveShadow = true;
      this.卵堆枢.add(卵簇网);
    }

    // 3. 嵌在堆面四周尤其是正面最显眼的 18 颗可独立鼓动大活卵
    const 活卵模板 = new THREE.CapsuleGeometry(0.090 * k, 0.15 * k, 6, 12);
    const 暗孔模板 = new THREE.SphereGeometry(0.024 * k, 6, 6);
    for (let i = 0; i < 18; i++) {
      const h比 = (i % 6) / 5.5;
      const 层高 = (0.25 + h比 * 0.66) * k;
      const 圈半径 = (0.48 * Math.sqrt(Math.max(0.06, 1 - h比 * 0.88))) * k;
      const 角 = (i / 18) * Math.PI * 2 + (i % 2) * 0.2;

      const 活卵 = new THREE.Mesh(活卵模板, 材表[(i + 1) % 3]);
      const bx = Math.cos(角) * 圈半径;
      const bz = Math.sin(角) * 圈半径;
      活卵.position.set(bx, 层高, bz);
      活卵.rotation.set(
        Math.sin(角) * 0.65,
        角,
        -Math.cos(角) * 0.65
      );
      const sx = 0.85 + rand() * 0.35;
      const sy = 0.95 + rand() * 0.30;
      活卵.scale.set(sx, sy, sx);
      活卵.castShadow = true;

      if (i % 2 === 0) {
        const 气孔 = new THREE.Mesh(暗孔模板, 暗气孔材);
        气孔.scale.set(1.0, 0.45, 1.0);
        气孔.position.set(0, 0.145 * k, 0);
        活卵.add(气孔);
      }

      this.卵堆枢.add(活卵);
      this.活卵群.push({
        mesh: 活卵,
        基尺X: sx,
        基尺Y: sy,
        基尺Z: sx,
        基X: bx,
        基Y: 层高,
        基Z: bz,
        相位: i * 0.92,
      });
    }

    // 堆顶破壳裂口与探出的小幼虫口器尖角
    const 破壳盖 = new THREE.Mesh(
      new THREE.SphereGeometry(0.135 * k, 14, 10, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64),
      浓浆卵材
    );
    破壳盖.position.set(0, 0.98 * k, 0.03 * k);
    this.卵堆枢.add(破壳盖);

    const 顶孔暗芯 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * k, 10, 8), 暗气孔材);
    顶孔暗芯.position.set(0, 0.99 * k, 0.03 * k);
    this.卵堆枢.add(顶孔暗芯);

    for (const sx of [-1, 1]) {
      const 探牙 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.04 * k, 1.02 * k, 0.03 * k),
            new THREE.Vector3(sx * 0.06 * k, 1.11 * k, 0.07 * k),
            new THREE.Vector3(sx * 0.02 * k, 1.17 * k, 0.10 * k),
          ],
          0.020 * k,
          0.005 * k,
          8,
          6
        ),
        暗气孔材
      );
      this.卵堆枢.add(探牙);
    }

    // 4. 从正面卵缝里贼溜溜往外偷看的几对发亮血红幼虫小眼睛（带暗腔眼眶）
    const 眼坐标: [number, number, number, number][] = [
      [-0.12, 0.52, 0.41, 0.044],
      [0.11, 0.54, 0.41, 0.044],
      [-0.24, 0.34, 0.38, 0.032],
      [0.24, 0.36, 0.37, 0.032],
    ];
    for (const [ex, ey, ez, er] of 眼坐标) {
      const 眼眶 = new THREE.Mesh(new THREE.SphereGeometry(er * 1.25 * k, 10, 8), 暗气孔材);
      眼眶.position.set(ex * k, ey * k, (ez - 0.014) * k);
      this.卵堆枢.add(眼眶);

      const 小眼 = new THREE.Mesh(new THREE.SphereGeometry(er * k, 10, 8), this.幼眼材);
      小眼.position.set(ex * k, ey * k, ez * k);
      this.卵堆枢.add(小眼);
    }

    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.24 * k, -0.52 * k);
    this.卵堆枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 预览专用密恐爆卵喷涌粒池（特殊攻击往外爆出一堆黏糊糊小虫卵弹跳，导出模型时不打包）
    const 爆卵几 = new THREE.CapsuleGeometry(0.056 * k, 0.095 * k, 5, 8);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(爆卵几, 材表[i % 3]);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览爆卵池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.72,
      });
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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 11.4 : 8.4) * 活 : 2.2;
    this.步频平滑 = 平滑阻尼(this.步频平滑, 目标频, 8, dt);
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.12) / 1.12 : 0;

    let 目堆Y = 0;
    let 目堆Z = 0;
    let 目堆旋X = 0;
    let 目堆旋Y = 0;
    let 目堆旋Z = -惯.有效侧偏 * 0.25;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;
    let 卵搏幅 = 0.14;
    let 卵搏频 = 4.6;

    if (是死亡) {
      // 非循环死亡：暴胀一抽 -> 啪叽一声整个蛋堆摊成一滩扁蛋饼，活卵全部停跳
      const d = 亡态.终倒;
      目堆Y = (0.04 * 亡态.蓄) * k;
      目堆旋Z = 0.28 * d;
      缩X = 1 - 0.10 * 亡态.蓄 + 0.42 * d;
      缩Y = 1 + 0.14 * 亡态.蓄 - 0.64 * d;
      缩Z = 1 - 0.10 * 亡态.蓄 + 0.42 * d;
      卵搏幅 = 0.14 * Math.max(0, 1 - 亡态.倒);
    } else if (是复活) {
      // 复活入场：黏糊虫卵堆从天重砸压扁 -> 弹性弹跳膨胀鼓出一堆新卵 -> 左右摇停
      卵搏频 = 10.5;
      卵搏幅 = 0.24;
      if (复相 < 0.40) {
        const 落 = Math.pow(1 - 复相 / 0.40, 2);
        目堆Y = 1.80 * 落 * k;
      } else if (复相 < 0.58) {
        const 压 = Math.sin(((复相 - 0.40) / 0.18) * Math.PI);
        缩X = 1 + 0.30 * 压;
        缩Y = 1 - 0.36 * 压;
        缩Z = 1 + 0.30 * 压;
      } else if (复相 < 0.82) {
        const 跳 = Math.sin(((复相 - 0.58) / 0.24) * Math.PI);
        目堆Y = 0.44 * 跳 * k;
        缩X = 1 - 0.14 * 跳;
        缩Y = 1 + 0.20 * 跳;
        缩Z = 1 - 0.14 * 跳;
      } else {
        const w = (复相 - 0.82) / 0.18;
        目堆旋Z = Math.sin(w * Math.PI * 3) * 0.26 * (1 - w);
      }
    } else if (是特攻) {
      // 特殊攻击（密恐爆卵喷涌）：蛋堆剧烈鼓胀乱颤 -> 猛然爆喷出大群弹跳小苍蝇卵 -> 泄气回缩
      const 鼓 = 特相 < 0.34 ? Math.sin((特相 / 0.34) * Math.PI * 0.5) : 0;
      const 爆 = 特相 >= 0.34 && 特相 < 0.74 ? Math.sin(((特相 - 0.34) / 0.40) * Math.PI) : 0;
      const 泄 = 特相 >= 0.74 ? Math.sin(((特相 - 0.74) / 0.26) * Math.PI) : 0;
      卵搏频 = 18;
      卵搏幅 = 0.34 * (鼓 + 爆) + 0.10;
      目堆Y = (-0.06 * 鼓 + 0.22 * 爆) * k;
      目堆旋Z += Math.sin(t * 50) * 0.14 * 鼓;
      缩X = 1 + 0.26 * 鼓 - 0.08 * 爆 + 0.14 * 泄;
      缩Y = 1 - 0.22 * 鼓 + 0.24 * 爆 - 0.16 * 泄;
      缩Z = 1 + 0.26 * 鼓 - 0.08 * 爆 + 0.14 * 泄;
    } else if (是攻) {
      // 蓄压弹射猛撞：整堆压扁高频震颤蓄能 -> 如炮弹般猛射撞出震定
      卵搏频 = 16;
      卵搏幅 = 0.28;
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.64);
      const 侧 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
      目堆Y = (0.38 * 刺) * k;
      目堆Z = (-0.18 * 蓄 + 0.64 * 刺) * k;
      目堆旋X = -0.18 * 蓄 + 0.48 * 刺;
      目堆旋Y = 侧 * (-0.38 * 蓄 + 0.56 * 刺);
      目堆旋Z += Math.sin(t * 54) * 0.16 * 蓄 + 震 * 0.05;
      缩X = 1 + 0.28 * 蓄 - 0.14 * 刺;
      缩Y = 1 - 0.28 * 蓄 + 0.16 * 刺;
      缩Z = 1 + 0.24 * 蓄 + 0.22 * 刺;
    } else if (是嘲讽) {
      卵搏频 = 14;
      卵搏幅 = 0.28;
      目堆旋Z += Math.sin(t * 8.5) * 0.22;
      缩X = 1 + Math.sin(t * 14) * 0.10;
      缩Y = 1 - Math.sin(t * 14) * 0.10;
    } else if (是笑话) {
      卵搏频 = 16;
      卵搏幅 = 0.30;
      const 笑 = Math.abs(Math.sin(t * 14));
      缩X = 1 + 0.20 * 笑;
      缩Y = 1 - 0.22 * 笑;
      缩Z = 1 + 0.20 * 笑;
    } else if (是跳舞) {
      卵搏频 = 11;
      const 舞 = Math.sin(t * 7.5);
      目堆Y = Math.abs(舞) * 0.18 * k;
      目堆旋Z += 舞 * 0.24;
      缩X = 1 + 0.12 * Math.abs(舞);
      缩Y = 1 - 0.12 * Math.abs(舞);
    } else if (是庆祝) {
      const 跳 = Math.max(0, Math.sin(t * 7.5));
      目堆Y = 跳 * 0.42 * k;
      缩X = 1 - 0.14 * 跳;
      缩Y = 1 + 0.22 * 跳;
      缩Z = 1 - 0.14 * 跳;
    } else if (是吟唱) {
      卵搏频 = 14;
      卵搏幅 = 0.26;
      目堆Y = (0.04 + Math.sin(t * 4) * 0.04) * k;
    } else if (是眩晕 || 是失控) {
      目堆旋Z += Math.sin(t * 11) * 0.32;
      缩X = 1 + Math.sin(t * 14) * 0.14;
    } else if (走跑中) {
      // Q弹黏虫卵堆一拱一拱前蹦
      const s = Math.sin(this.步态相);
      const 跃 = Math.abs(s);
      const 急 = 是加速 ? 1.25 : 1.0;
      目堆Y = 跃 * 0.22 * 急 * k;
      目堆旋X = (是倒车 ? -0.14 : 0.18) * 急;
      目堆旋Z += s * 0.16;
      缩X = 1 - 0.10 * 跃 + 0.10 * (1 - 跃);
      缩Y = 1 + 0.16 * 跃 - 0.12 * (1 - 跃);
      缩Z = 1 - 0.10 * 跃 + 0.10 * (1 - 跃);
    } else {
      // 待机：表面十几颗活虫卵此起彼伏独立搏动鼓包，整堆轻微黏弹颤动
      const 息 = Math.sin(t * 3.0);
      缩X = 1 + 息 * 0.04;
      缩Y = 1 - 息 * 0.05;
      缩Z = 1 + 息 * 0.04;
    }

    if (是飞天) {
      目堆Y += (环境?.飞行高度 ?? 0.65) * k;
    }
    if (重创.激活) {
      目堆旋Z += -重创.推向 * 0.36 * 重创.包络;
      缩X *= 1 + 0.24 * 重创.扁压;
      缩Y *= 1 - 0.28 * 重创.扁压;
      缩Z *= 1 + 0.24 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 34 : 是复活 || 是特攻 ? 18 : 走跑中 ? 13 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    const 果冻弹 = this.果冻Z簧.步进(目堆旋Z, dt);

    p.堆Y = 混(p.堆Y, 目堆Y);
    p.堆Z = 混(p.堆Z, 目堆Z);
    p.堆旋X = 混(p.堆旋X, 目堆旋X);
    p.堆旋Y = 混(p.堆旋Y, 目堆旋Y);
    p.堆旋Z = 果冻弹;

    this.卵堆枢.position.set(0, p.堆Y, p.堆Z);
    this.卵堆枢.rotation.set(p.堆旋X, p.堆旋Y, p.堆旋Z);
    this.缩平.步进应用(this.卵堆枢, 缩X, 缩Y, 缩Z, 16, dt);

    // 18颗活卵连续相位积分鼓包搏动（切换状态绝不跳动）
    const 搏相 = this.卵搏相.步进(是死亡 ? 0 : 卵搏频, 9, dt);
    const 动比 = 卵搏幅 / 0.14;
    for (const 卵 of this.活卵群) {
      const 波 = Math.sin(搏相 + 卵.相位);
      const 鼓量 = 1 + 波 * 卵搏幅;
      卵.mesh.scale.set(卵.基尺X * 鼓量, 卵.基尺Y * (1 + Math.cos(搏相 + 卵.相位) * 卵搏幅 * 0.8), 卵.基尺Z * 鼓量);
      卵.mesh.position.set(卵.基X, 卵.基Y + 动比 * Math.max(0, 波) * 0.015 * k, 卵.基Z);
    }

    if (this.幼眼材) {
      const 眼亮 = 是死亡 ? 0.08 : 是特攻 ? 2.1 : 1.35 + Math.sin(t * 7) * 0.25;
      this.幼眼材.emissiveIntensity = 平滑阻尼(this.幼眼材.emissiveIntensity, 眼亮, 10, dt);
    }

    // 特殊攻击向外爆射成群弹跳小苍蝇卵预览（导出模型时不打包）
    if (!环境 && 是特攻 && 特相 >= 0.34 && 特相 <= 0.74) {
      this.预览喷卵计时 += dt;
      if (this.预览喷卵计时 >= 0.036) {
        this.预览喷卵计时 = 0;
        const 粒 = this.预览爆卵池.find((d) => d.life <= 0) || this.预览爆卵池[0];
        if (粒) {
          粒.x = (Math.random() - 0.5) * 0.42 * k;
          粒.y = (0.48 + Math.random() * 0.30) * k;
          粒.z = 0.24 * k;
          粒.vx = (Math.random() - 0.5) * 3.8;
          粒.vy = 2.6 + Math.random() * 2.6;
          粒.vz = 4.2 + Math.random() * 3.0;
          粒.maxLife = 0.70;
          粒.life = 粒.maxLife;
        }
      }
    }

    for (const d of this.预览爆卵池) {
      if (d.life > 0 && !环境 && 是特攻) {
        d.life -= dt;
        d.vy -= 11 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.06 * k) {
          d.y = 0.06 * k;
          d.vy = Math.abs(d.vy) * 0.54;
          d.vx *= 0.80;
          d.vz *= 0.84;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 11 * dt;
        d.mesh.rotation.z += 9 * dt;
        d.mesh.scale.setScalar(0.65 + 0.55 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 10. 骷髅野牛（白骨老牛架子：高驼峰脊骨 + 六对弯肋骨 + 一对粗弯大牛角 + 晃荡大金鼻环 + 红眼冒火 + 刨蹄低头蛮牛大冲撞）
// ==========================================
interface 骷髅野牛纹理套装 {
  牛骨色图: THREE.CanvasTexture;
  牛骨凹凸图: THREE.CanvasTexture;
  牛角纹图: THREE.CanvasTexture;
}

let 缓存骷髅野牛纹理: 骷髅野牛纹理套装 | null = null;

function 获取骷髅野牛纹理套装(): 骷髅野牛纹理套装 {
  if (缓存骷髅野牛纹理) return 缓存骷髅野牛纹理;
  const rand = 狂蛆伪随机(40919);

  // 1. 发黄风化老牛骨色图 + 裂缝凹凸图
  const 骨画 = document.createElement('canvas');
  骨画.width = 256;
  骨画.height = 256;
  const ctx = 骨画.getContext('2d')!;

  const 凹凸画 = document.createElement('canvas');
  凹凸画.width = 256;
  凹凸画.height = 256;
  const bCtx = 凹凸画.getContext('2d')!;

  const 骨渐 = ctx.createLinearGradient(0, 0, 0, 256);
  骨渐.addColorStop(0.0, '#f5efe0');
  骨渐.addColorStop(0.55, '#e2d5b8');
  骨渐.addColorStop(1.0, '#bba682');
  ctx.fillStyle = 骨渐;
  ctx.fillRect(0, 0, 256, 256);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, 256, 256);

  // 骨孔和陈年土渍斑点
  for (let i = 0; i < 220; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(110, 86, 58, 0.16)' : 'rgba(255, 250, 240, 0.20)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = 'rgba(42, 42, 42, 0.35)';
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.75, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 干裂老骨纹
  for (let c = 0; c < 14; c++) {
    let cx = rand() * 256;
    let cy = rand() * 256;
    ctx.strokeStyle = 'rgba(72, 56, 36, 0.36)';
    ctx.lineWidth = 1.2 + rand() * 1.2;
    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 2.0;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (rand() - 0.5) * 34;
      cy += 12 + rand() * 24;
      ctx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // 2. 牛角一圈一圈粗糙角质横纹
  const 角画 = document.createElement('canvas');
  角画.width = 256;
  角画.height = 256;
  const kCtx = 角画.getContext('2d')!;
  const 角渐 = kCtx.createLinearGradient(0, 0, 0, 256);
  角渐.addColorStop(0.0, '#1c1917');
  角渐.addColorStop(0.45, '#44403c');
  角渐.addColorStop(0.82, '#a89984');
  角渐.addColorStop(1.0, '#d6ccb8');
  kCtx.fillStyle = 角渐;
  kCtx.fillRect(0, 0, 256, 256);

  for (let y = 14; y < 252; y += 16) {
    kCtx.strokeStyle = y < 130 ? 'rgba(12, 10, 9, 0.45)' : 'rgba(68, 58, 44, 0.36)';
    kCtx.lineWidth = 3;
    kCtx.beginPath();
    kCtx.moveTo(0, y);
    kCtx.lineTo(256, y + (rand() - 0.5) * 5);
    kCtx.stroke();
  }

  const 设图 = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存骷髅野牛纹理 = {
    牛骨色图: 设图(骨画, true),
    牛骨凹凸图: 设图(凹凸画, false),
    牛角纹图: 设图(角画, true),
  };
  return 缓存骷髅野牛纹理;
}

interface 牛蹄土渣粒 {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface 牛骨散架件 {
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
  缩至零: boolean;
}

const _牛散架逆模型矩阵 = new THREE.Matrix4();
const _牛散架父相对矩阵 = new THREE.Matrix4();
const _牛散架逆父矩阵 = new THREE.Matrix4();
const _牛散架父位 = new THREE.Vector3();
const _牛散架父旋 = new THREE.Quaternion();
const _牛散架父缩 = new THREE.Vector3();
const _牛散架父旋逆 = new THREE.Quaternion();
const _牛散架起室位 = new THREE.Vector3();
const _牛散架起室旋 = new THREE.Quaternion();
const _牛散架落室位 = new THREE.Vector3();
const _牛散架当室位 = new THREE.Vector3();
const _牛散架当室旋 = new THREE.Quaternion();
const _牛散架欧拉 = new THREE.Euler(0, 0, 0, 'YXZ');

export class 骷髅野牛模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 胸骨枢 = new THREE.Group();
  private 颈枢 = new THREE.Group();
  private 牛头骨枢 = new THREE.Group();
  private 下颌枢 = new THREE.Group();
  private 大鼻环枢 = new THREE.Group();

  private 前左肩枢 = new THREE.Group();
  private 前左腕枢 = new THREE.Group();
  private 前左蹄枢 = new THREE.Group();
  private 前右肩枢 = new THREE.Group();
  private 前右腕枢 = new THREE.Group();
  private 前右蹄枢 = new THREE.Group();

  private 后左髋枢 = new THREE.Group();
  private 后左膝枢 = new THREE.Group();
  private 后左踝枢 = new THREE.Group();
  private 后左蹄枢 = new THREE.Group();
  private 后右髋枢 = new THREE.Group();
  private 后右膝枢 = new THREE.Group();
  private 后右踝枢 = new THREE.Group();
  private 后右蹄枢 = new THREE.Group();

  private 尾基枢 = new THREE.Group();
  private 尾中枢 = new THREE.Group();
  private 尾梢枢 = new THREE.Group();

  private 眼火材: THREE.MeshStandardMaterial | null = null;
  private 胸火材: THREE.MeshStandardMaterial | null = null;

  private 尾气挂点 = new THREE.Object3D();
  private 预览骨土渣池: 牛蹄土渣粒[] = [];
  private 预览扬尘计时 = 0;
  private 散架件列表: 牛骨散架件[] = [];
  private 死亡爆尘已触发 = false;

  private 步态相 = 0;
  private 步频平滑 = 0;
  private 鼻环X簧 = new 二阶惯性弹簧(0.08, 130, 8.5);
  private 鼻环Z簧 = new 二阶惯性弹簧(0, 125, 8.0);
  private 颌簧 = new 二阶惯性弹簧(0.04, 175, 11);
  private 体缩平 = new 平滑体积缩放();
  private 惯性 = new 角色惯性器();
  private 姿态态 = {
    已初始化: false,
    胸Y: 0,
    胸Z: 0,
    胸旋X: 0,
    胸旋Y: 0,
    胸旋Z: 0,
    颈旋X: 0,
    颈旋Y: 0,
    头旋X: 0,
    头旋Y: 0,
    头旋Z: 0,
    颌旋X: 0,
    鼻环X: 0,
    鼻环Z: 0,
    前左肩X: 0,
    前左肩Z: 0,
    前左腕X: 0,
    前左蹄X: 0,
    前右肩X: 0,
    前右肩Z: 0,
    前右腕X: 0,
    前右蹄X: 0,
    后左髋X: 0,
    后左髋Z: 0,
    后左膝X: 0,
    后左踝X: 0,
    后左蹄X: 0,
    后右髋X: 0,
    后右髋Z: 0,
    后右膝X: 0,
    后右踝X: 0,
    后右蹄X: 0,
    尾基X: 0,
    尾基Y: 0,
    尾中X: 0,
    尾中Y: 0,
    尾梢Y: 0,
  };

  constructor() {
    super('npc_skull_buffalo', '骷髅野牛', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.88 * k;
  }

  构建() {
    this.模型组.clear();
    this.预览骨土渣池 = [];
    this.散架件列表 = [];
    this.死亡爆尘已触发 = false;
    this.姿态态.已初始化 = false;
    this.鼻环X簧.重置(0.08);
    this.鼻环Z簧.重置(0);
    this.颌簧.重置(0.04);
    this.体缩平.重置();

    const k = Number(this.参数.体格大小) || 1.0;
    const { 牛骨色图, 牛骨凹凸图, 牛角纹图 } = 获取骷髅野牛纹理套装();

    const 骨材 = new THREE.MeshStandardMaterial({
      map: 牛骨色图,
      bumpMap: 牛骨凹凸图,
      bumpScale: 0.045 * k,
      roughness: 0.66,
      metalness: 0.05,
    });
    const 旧暗骨材 = 粗糙着色(0xa89474);
    const 牙白材 = 光滑着色(0xfefce8);
    const 牛角材 = new THREE.MeshStandardMaterial({
      map: 牛角纹图,
      roughness: 0.44,
      metalness: 0.12,
    });
    const 蹄黑材 = 粗糙着色(0x1c1917);
    const 黑腔材 = 粗糙着色(0x0f0d0c);
    const 鼻环金材 = 金属着色(0xf59e0b);
    this.眼火材 = new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.胸火材 = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '骷髅野牛总枢';
    this.模型组.add(this.总枢);

    // 胸骨枢放在 0.96*k 高，四只牛蹄精准平踩地面 y=0
    this.胸骨枢 = new THREE.Group();
    this.胸骨枢.name = '胸骨枢';
    this.胸骨枢.position.set(0, 0.96 * k, 0.06 * k);
    this.总枢.add(this.胸骨枢);

    // 1. 雕琢背脊驼峰棘突链 + 分体左右肋排 + 分体肩胛与骨盆（死亡时可整副震碎散架）
    const 脊柱静态: THREE.BufferGeometry[] = [];
    const 左肋静态: THREE.BufferGeometry[] = [];
    const 右肋静态: THREE.BufferGeometry[] = [];
    const 推几何 = (
      目标集: THREE.BufferGeometry[],
      几何: THREE.BufferGeometry,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0,
      sx = 1,
      sy = 1,
      sz = 1
    ) => {
      const g = 几何.clone();
      g.scale(sx, sy, sz);
      if (rx || ry || rz) {
        g.rotateX(rx);
        g.rotateY(ry);
        g.rotateZ(rz);
      }
      g.translate(px, py, pz);
      目标集.push(g);
    };

    const 棘突形 = new THREE.Shape();
    棘突形.moveTo(-0.042 * k, 0);
    棘突形.lineTo(0.042 * k, 0);
    棘突形.lineTo(0.025 * k, 0.24 * k);
    棘突形.quadraticCurveTo(0, 0.28 * k, -0.025 * k, 0.24 * k);
    棘突形.closePath();
    const 棘突片几何 = 居中挤出(棘突形, 0.055 * k, 0.010 * k, 0.008 * k, 2, 4);

    // 7节脊椎 + 野牛高耸肩背驼峰棘突
    for (let i = 0; i < 7; i++) {
      const z = (0.46 - i * 0.175) * k;
      const 弓Y = (0.34 + Math.sin((i / 6) * Math.PI) * 0.11) * k;
      const 棘比 = 0.62 + Math.max(0, 1 - Math.abs(i - 1.4) * 0.42) * 0.95;
      推几何(脊柱静态, new THREE.CylinderGeometry(0.11 * k, 0.12 * k, 0.17 * k, 12), 0, 弓Y, z, Math.PI * 0.5);
      推几何(脊柱静态, 棘突片几何, 0, 弓Y + 0.06 * k, z, -0.22, 0, 0, 1, 棘比, 1);
    }

    // 胸骨龙骨条合并至主脊柱，左右6对肋骨分别合并为可爆裂的左肋排与右肋排
    推几何(脊柱静态, 创建圆角方体几何(0.16 * k, 0.10 * k, 0.86 * k, 0.04 * k, 4, 2), 0, -0.14 * k, 0.08 * k, -0.06);
    for (let r = 0; r < 6; r++) {
      const z = (0.38 - r * 0.145) * k;
      const 宽 = (0.38 - Math.abs(r - 2.2) * 0.032) * k;
      const 深 = (0.42 - Math.abs(r - 2.2) * 0.024) * k;
      const 肋顶Y = (0.33 - Math.abs(r - 2.0) * 0.015) * k;
      for (const sx of [-1, 1]) {
        const 肋骨 = 创建弯管几何(
          [
            new THREE.Vector3(sx * 0.05 * k, 肋顶Y, z),
            new THREE.Vector3(sx * 宽 * 0.85, 肋顶Y - 深 * 0.22, z + 0.02 * k),
            new THREE.Vector3(sx * 宽, 肋顶Y - 深 * 0.65, z + 0.05 * k),
            new THREE.Vector3(sx * 0.12 * k, 肋顶Y - 深 * 1.05, z + 0.08 * k),
          ],
          0.038 * k,
          0.022 * k,
          14,
          8
        );
        if (sx < 0) 左肋静态.push(肋骨);
        else 右肋静态.push(肋骨);
      }
    }

    const 胸骨合模 = new THREE.Mesh(合并静态几何组(脊柱静态), 骨材);
    胸骨合模.castShadow = true;
    胸骨合模.receiveShadow = true;
    this.胸骨枢.add(胸骨合模);

    const 左肋几何 = 合并静态几何组(左肋静态);
    左肋几何.translate(0.24 * k, -0.12 * k, -0.04 * k);
    const 左肋排 = new THREE.Mesh(左肋几何, 骨材);
    左肋排.position.set(-0.24 * k, 0.12 * k, 0.04 * k);
    左肋排.castShadow = true;
    左肋排.receiveShadow = true;

    const 右肋几何 = 合并静态几何组(右肋静态);
    右肋几何.translate(-0.24 * k, -0.12 * k, -0.04 * k);
    const 右肋排 = new THREE.Mesh(右肋几何, 骨材);
    右肋排.position.set(0.24 * k, 0.12 * k, 0.04 * k);
    右肋排.castShadow = true;
    右肋排.receiveShadow = true;
    this.胸骨枢.add(左肋排, 右肋排);

    // 雕琢三角肩胛板（左右独立，死亡散架飞出）
    const 肩胛形 = new THREE.Shape();
    肩胛形.moveTo(-0.14 * k, 0.22 * k);
    肩胛形.lineTo(0.14 * k, 0.22 * k);
    肩胛形.quadraticCurveTo(0.10 * k, -0.04 * k, 0.05 * k, -0.22 * k);
    肩胛形.lineTo(-0.05 * k, -0.22 * k);
    肩胛形.quadraticCurveTo(-0.12 * k, -0.04 * k, -0.14 * k, 0.22 * k);
    const 肩胛几何 = 居中挤出(肩胛形, 0.065 * k, 0.016 * k, 0.012 * k, 3, 6);

    const 左肩胛组 = new THREE.Group();
    左肩胛组.position.set(-0.32 * k, 0.10 * k, 0.33 * k);
    const 右肩胛组 = new THREE.Group();
    右肩胛组.position.set(0.32 * k, 0.10 * k, 0.33 * k);
    for (const [sx, 胛组] of [
      [-1, 左肩胛组],
      [1, 右肩胛组],
    ] as const) {
      const 胛片 = new THREE.Mesh(肩胛几何, 骨材);
      胛片.position.set(-sx * 0.01 * k, 0.08 * k, -0.01 * k);
      胛片.rotation.set(0.22, sx * 1.38, sx * -0.18);
      胛片.castShadow = true;
      const 关节臼 = new THREE.Mesh(new THREE.SphereGeometry(0.13 * k, 12, 10), 骨材);
      关节臼.position.set(sx * 0.01 * k, -0.14 * k, 0.01 * k);
      关节臼.castShadow = true;
      胛组.add(胛片, 关节臼);
      this.胸骨枢.add(胛组);
    }

    // 雕琢弧形骨盆（独立组，死亡散架向后翻落）
    const 骨盆组 = new THREE.Group();
    骨盆组.position.set(0, 0.08 * k, -0.45 * k);
    const 骨盆几 = 创建圆角方体几何(0.12 * k, 0.30 * k, 0.34 * k, 0.05 * k, 5, 2);
    for (const sx of [-1, 1]) {
      const 髂骨翼 = new THREE.Mesh(骨盆几, 骨材);
      髂骨翼.position.set(sx * 0.27 * k, 0.08 * k, 0);
      髂骨翼.rotation.set(-0.25, sx * -0.16, sx * 0.14);
      髂骨翼.castShadow = true;
      const 髋臼 = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 12, 10), 骨材);
      髋臼.position.set(sx * 0.31 * k, -0.12 * k, 0.01 * k);
      髋臼.castShadow = true;
      骨盆组.add(髂骨翼, 髋臼);
    }
    this.胸骨枢.add(骨盆组);

    // 胸腔暗芯 + 若隐若现跳动红火心
    const 胸腔暗核 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * k, 12, 10), 黑腔材);
    胸腔暗核.scale.set(0.95, 0.88, 1.45);
    胸腔暗核.position.set(0, 0.10 * k, 0.08 * k);
    this.胸骨枢.add(胸腔暗核);

    const 胸腔红心 = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * k, 1), this.胸火材);
    胸腔红心.position.set(0, 0.10 * k, 0.14 * k);
    this.胸骨枢.add(胸腔红心);

    // 2. 粗脖子脊柱 -> 解剖雕刻野牛大骷髅头 + 一体弯牛角 + 晃荡大金鼻环 + 弧形下颌
    this.颈枢 = new THREE.Group();
    this.颈枢.position.set(0, 0.22 * k, 0.48 * k);
    this.胸骨枢.add(this.颈枢);

    const 颈骨段 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.18 * k, 0.34 * k, 12), 骨材);
    颈骨段.rotation.x = Math.PI * 0.56;
    颈骨段.position.set(0, -0.02 * k, 0.15 * k);
    颈骨段.castShadow = true;
    this.颈枢.add(颈骨段);

    this.牛头骨枢 = new THREE.Group();
    this.牛头骨枢.position.set(0, -0.02 * k, 0.30 * k);
    this.颈枢.add(this.牛头骨枢);

    // 解剖级圆雕脑壳与收窄牛鼻梁放样体
    const 颅脑盒 = new THREE.Mesh(
      创建圆角方体几何(0.46 * k, 0.34 * k, 0.42 * k, 0.11 * k, 6, 3),
      骨材
    );
    颅脑盒.position.set(0, 0.12 * k, 0.16 * k);
    颅脑盒.castShadow = true;
    this.牛头骨枢.add(颅脑盒);

    const 厚眉骨 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.27 * k, 0.22 * k, 0.21 * k),
          new THREE.Vector3(-0.14 * k, 0.26 * k, 0.28 * k),
          new THREE.Vector3(0, 0.24 * k, 0.31 * k),
          new THREE.Vector3(0.14 * k, 0.26 * k, 0.28 * k),
          new THREE.Vector3(0.27 * k, 0.22 * k, 0.21 * k),
        ],
        0.048 * k,
        0.048 * k,
        16,
        10,
        (u) => 0.8 + Math.sin(u * Math.PI) * 0.45
      ),
      骨材
    );
    厚眉骨.castShadow = true;
    this.牛头骨枢.add(厚眉骨);

    const 牛鼻梁 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0, 0.11 * k, 0.22 * k),
          new THREE.Vector3(0, 0.01 * k, 0.40 * k),
          new THREE.Vector3(0, -0.09 * k, 0.58 * k),
        ],
        0.18 * k,
        0.135 * k,
        12,
        12,
        (_u, ang) => 0.86 + Math.abs(Math.cos(ang)) * 0.22
      ),
      骨材
    );
    牛鼻梁.castShadow = true;
    this.牛头骨枢.add(牛鼻梁);

    const 鼻头端 = new THREE.Mesh(
      创建圆角方体几何(0.27 * k, 0.15 * k, 0.15 * k, 0.058 * k, 5, 3),
      旧暗骨材
    );
    鼻头端.position.set(0, -0.10 * k, 0.58 * k);
    鼻头端.rotation.x = 0.34;
    this.牛头骨枢.add(鼻头端);

    const 弯牛角组: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) {
      const 眼窝 = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * k, 0.068 * k, 0.10 * k, 14), 黑腔材);
      眼窝.rotation.x = Math.PI * 0.5;
      眼窝.rotation.z = sx * -0.25;
      眼窝.position.set(sx * 0.20 * k, 0.13 * k, 0.31 * k);
      this.牛头骨枢.add(眼窝);

      const 红眼火 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 12, 10), this.眼火材);
      红眼火.position.set(sx * 0.20 * k, 0.13 * k, 0.34 * k);
      this.牛头骨枢.add(红眼火);

      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 10, 8), 黑腔材);
      鼻孔.position.set(sx * 0.08 * k, -0.09 * k, 0.65 * k);
      this.牛头骨枢.add(鼻孔);

      // 一体流线弯曲大牛角（以角体中点为枢轴，死亡时可独立崩飞散落）
      const 角心X = sx * 0.42 * k;
      const 角心Y = 0.44 * k;
      const 角心Z = 0.27 * k;
      const 弯牛角 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.22 * k - 角心X, 0.23 * k - 角心Y, 0.14 * k - 角心Z),
            new THREE.Vector3(sx * 0.42 * k - 角心X, 0.26 * k - 角心Y, 0.16 * k - 角心Z),
            new THREE.Vector3(sx * 0.57 * k - 角心X, 0.37 * k - 角心Y, 0.27 * k - 角心Z),
            new THREE.Vector3(sx * 0.62 * k - 角心X, 0.54 * k - 角心Y, 0.36 * k - 角心Z),
            new THREE.Vector3(sx * 0.54 * k - 角心X, 0.72 * k - 角心Y, 0.39 * k - 角心Z),
          ],
          0.108 * k,
          0.012 * k,
          24,
          12,
          (u) => 1 + Math.sin(u * Math.PI * 12) * 0.04
        ),
        牛角材
      );
      弯牛角.position.set(角心X, 角心Y, 角心Z);
      弯牛角.castShadow = true;
      this.牛头骨枢.add(弯牛角);
      弯牛角组.push(弯牛角);
    }

    // 上排雕琢板牙
    for (let i = -2; i <= 2; i++) {
      const 牙 = new THREE.Mesh(new THREE.CapsuleGeometry(0.022 * k, 0.036 * k, 4, 8), 牙白材);
      牙.position.set(i * 0.052 * k, -0.15 * k, 0.56 * k);
      this.牛头骨枢.add(牙);
    }

    // 晃荡大金鼻环
    this.大鼻环枢 = new THREE.Group();
    this.大鼻环枢.position.set(0, -0.12 * k, 0.65 * k);
    const 金鼻环 = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.022 * k, 12, 24), 鼻环金材);
    金鼻环.position.set(0, -0.10 * k, 0.01 * k);
    金鼻环.castShadow = true;
    this.大鼻环枢.add(金鼻环);
    this.牛头骨枢.add(this.大鼻环枢);

    // 活动U形弧弯下颌骨
    this.下颌枢 = new THREE.Group();
    this.下颌枢.position.set(0, -0.08 * k, 0.14 * k);
    const 下巴骨 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.14 * k, 0.02 * k, 0.02 * k),
          new THREE.Vector3(-0.12 * k, -0.09 * k, 0.25 * k),
          new THREE.Vector3(0, -0.14 * k, 0.43 * k),
          new THREE.Vector3(0.12 * k, -0.09 * k, 0.25 * k),
          new THREE.Vector3(0.14 * k, 0.02 * k, 0.02 * k),
        ],
        0.045 * k,
        0.045 * k,
        18,
        8
      ),
      旧暗骨材
    );
    this.下颌枢.add(下巴骨);
    for (let i = -1; i <= 1; i++) {
      const 下牙 = new THREE.Mesh(new THREE.CapsuleGeometry(0.021 * k, 0.032 * k, 4, 8), 牙白材);
      下牙.position.set(i * 0.058 * k, -0.10 * k, 0.42 * k);
      this.下颌枢.add(下牙);
    }
    this.牛头骨枢.add(this.下颌枢);

    // 3. 四条多关节白骨牛腿 + 分瓣契形黑牛蹄（严丝合缝踩在地面 y=0）
    const 建蹄瓣 = (w: number, h: number) =>
      创建圆角方体几何(w, h, w * 1.45, w * 0.28, 4, 2);

    const 建前腿 = (sx: number, 肩枢: THREE.Group, 腕枢: THREE.Group, 蹄枢: THREE.Group) => {
      肩枢.position.set(sx * 0.34 * k, -0.06 * k, 0.34 * k);
      const 肱骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.058 * k, 0.050 * k, 0.36 * k, 10), 骨材);
      肱骨.position.y = -0.18 * k;
      肱骨.castShadow = true;
      肩枢.add(肱骨);
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 10, 8), 旧暗骨材);
      肘球.position.y = -0.36 * k;
      肩枢.add(肘球);

      腕枢.position.set(0, -0.36 * k, 0);
      const 桡骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.042 * k, 0.34 * k, 10), 骨材);
      桡骨.position.y = -0.17 * k;
      桡骨.castShadow = true;
      腕枢.add(桡骨);

      蹄枢.position.set(0, -0.34 * k, 0);
      const 蹄球 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 旧暗骨材);
      蹄枢.add(蹄球);
      const 蹄瓣几 = 建蹄瓣(0.068 * k, 0.20 * k);
      for (const tx of [-0.038, 0.038]) {
        const 蹄瓣 = new THREE.Mesh(蹄瓣几, 蹄黑材);
        蹄瓣.position.set(tx * k, -0.10 * k, 0.025 * k);
        蹄瓣.castShadow = true;
        蹄枢.add(蹄瓣);
      }
      腕枢.add(蹄枢);
      肩枢.add(腕枢);
      this.胸骨枢.add(肩枢);
    };

    建前腿(-1, this.前左肩枢, this.前左腕枢, this.前左蹄枢);
    建前腿(1, this.前右肩枢, this.前右腕枢, this.前右蹄枢);

    const 建后腿 = (sx: number, 髋枢: THREE.Group, 膝枢: THREE.Group, 踝枢: THREE.Group, 蹄枢: THREE.Group) => {
      髋枢.position.set(sx * 0.32 * k, -0.06 * k, -0.44 * k);
      const 股骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.064 * k, 0.052 * k, 0.31 * k, 10), 骨材);
      股骨.position.set(0, -0.15 * k, 0.025 * k);
      股骨.rotation.x = -0.165;
      股骨.castShadow = true;
      髋枢.add(股骨);
      const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.070 * k, 10, 8), 旧暗骨材);
      膝球.position.set(0, -0.30 * k, 0.05 * k);
      髋枢.add(膝球);

      膝枢.position.set(0, -0.30 * k, 0.05 * k);
      const 胫骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.050 * k, 0.042 * k, 0.31 * k, 10), 骨材);
      胫骨.position.set(0, -0.14 * k, -0.055 * k);
      胫骨.rotation.x = 0.37;
      胫骨.castShadow = true;
      膝枢.add(胫骨);
      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 10, 8), 旧暗骨材);
      踝球.position.set(0, -0.28 * k, -0.11 * k);
      膝枢.add(踝球);

      踝枢.position.set(0, -0.28 * k, -0.11 * k);
      const 后管骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.038 * k, 0.17 * k, 10), 骨材);
      后管骨.position.set(0, -0.07 * k, 0.045 * k);
      后管骨.rotation.x = -0.57;
      后管骨.castShadow = true;
      踝枢.add(后管骨);

      蹄枢.position.set(0, -0.14 * k, 0.09 * k);
      const 后蹄球 = new THREE.Mesh(new THREE.SphereGeometry(0.054 * k, 10, 8), 旧暗骨材);
      蹄枢.add(后蹄球);
      const 后蹄几 = 建蹄瓣(0.064 * k, 0.18 * k);
      for (const tx of [-0.036, 0.036]) {
        const 蹄瓣 = new THREE.Mesh(后蹄几, 蹄黑材);
        蹄瓣.position.set(tx * k, -0.09 * k, 0.025 * k);
        蹄瓣.castShadow = true;
        蹄枢.add(蹄瓣);
      }
      踝枢.add(蹄枢);
      膝枢.add(踝枢);
      髋枢.add(膝枢);
      this.胸骨枢.add(髋枢);
    };

    建后腿(-1, this.后左髋枢, this.后左膝枢, this.后左踝枢, this.后左蹄枢);
    建后腿(1, this.后右髋枢, this.后右膝枢, this.后右踝枢, this.后右蹄枢);

    // 4. 三节白骨牛尾鞭
    this.尾基枢 = new THREE.Group();
    this.尾基枢.position.set(0, 0.22 * k, -0.62 * k);
    const 尾节1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.026 * k, 0.22 * k, 8), 骨材);
    尾节1.rotation.x = Math.PI * 0.35;
    尾节1.position.set(0, -0.06 * k, -0.09 * k);
    this.尾基枢.add(尾节1);

    this.尾中枢 = new THREE.Group();
    this.尾中枢.position.set(0, -0.12 * k, -0.18 * k);
    const 尾节2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.022 * k, 0.22 * k, 8), 骨材);
    尾节2.rotation.x = Math.PI * 0.18;
    尾节2.position.set(0, -0.09 * k, -0.06 * k);
    this.尾中枢.add(尾节2);

    this.尾梢枢 = new THREE.Group();
    this.尾梢枢.position.set(0, -0.18 * k, -0.12 * k);
    const 尾锤骨 = new THREE.Mesh(new THREE.OctahedronGeometry(0.065 * k, 0), 旧暗骨材);
    尾锤骨.scale.set(0.85, 1.35, 0.85);
    尾锤骨.position.y = -0.07 * k;
    this.尾梢枢.add(尾锤骨);

    this.尾中枢.add(this.尾梢枢);
    this.尾基枢.add(this.尾中枢);
    this.胸骨枢.add(this.尾基枢);

    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 0.10 * k, -0.78 * k);
    this.胸骨枢.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    // 5. 预览专用踩地碎骨土渣池（特殊攻击蛮牛冲撞、复活踏地扬尘、死亡散架崩渣，导出模型时不打包）
    const 土块几 = new THREE.DodecahedronGeometry(0.08 * k, 0);
    const 碎骨几 = 创建圆角方体几何(0.11 * k, 0.045 * k, 0.05 * k, 0.015 * k, 3, 1);
    const 土渣材 = 粗糙着色(0x78553a);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(i % 3 === 0 ? 碎骨几 : 土块几, i % 3 === 0 ? 骨材 : 土渣材);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览骨土渣池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.56,
      });
    }

    // 6. 注册死亡散架件（按父子层级顺序注册：躯干裂骨 -> 颈/头/角/颌/鼻环 -> 四肢关节 -> 尾节）
    this.注册散架件(左肋排, -0.58 * k, 0.09 * k, 0.18 * k, 0.12, -0.52, -1.42, 0.42, 0.05, 0.62, 0.16);
    this.注册散架件(右肋排, 0.56 * k, 0.09 * k, 0.06 * k, -0.14, 0.48, 1.42, 0.46, 0.05, 0.64, 0.16);
    this.注册散架件(左肩胛组, -0.68 * k, 0.07 * k, 0.56 * k, 1.48, -0.58, 0.12, 0.54, 0.04, 0.66, 0.18);
    this.注册散架件(右肩胛组, 0.72 * k, 0.07 * k, 0.48 * k, 1.44, 0.62, -0.14, 0.56, 0.04, 0.66, 0.18);
    this.注册散架件(骨盆组, 0.10 * k, 0.15 * k, -0.74 * k, -0.34, 0.28, 1.42, 0.36, 0.05, 0.60, 0.16);
    this.注册散架件(胸腔暗核, 0, 0.08 * k, 0.08 * k, 0, 0, 0, 0.12, 0.02, 0.34, 0.06, true);
    this.注册散架件(胸腔红心, 0.16 * k, 0.09 * k, 0.20 * k, 0.92, 0.64, 0.42, 0.48, 0.04, 0.58, 0.14);

    this.注册散架件(颈骨段, -0.14 * k, 0.14 * k, 0.68 * k, 0.06, -0.45, Math.PI * 0.46, 0.44, 0.04, 0.62, 0.16);
    this.注册散架件(this.牛头骨枢, -0.26 * k, 0.22 * k, 1.08 * k, 0.26, 0.48, 0.88, 0.64, 0.03, 0.72, 0.20);
    this.注册散架件(弯牛角组[0], -0.74 * k, 0.11 * k, 1.24 * k, 1.42, -0.68, 0.24, 0.76, 0.04, 0.74, 0.20);
    this.注册散架件(弯牛角组[1], 0.44 * k, 0.11 * k, 1.38 * k, -1.38, 0.74, -0.22, 0.78, 0.04, 0.74, 0.20);
    this.注册散架件(this.下颌枢, 0.18 * k, 0.09 * k, 1.32 * k, 0.08, -0.56, 0.24, 0.58, 0.05, 0.68, 0.18);
    this.注册散架件(this.大鼻环枢, -0.06 * k, 0.03 * k, 1.56 * k, Math.PI * 0.5, 0.35, 0.12, 0.66, 0.05, 0.70, 0.18);

    this.注册散架件(this.前左肩枢, -0.64 * k, 0.07 * k, 0.36 * k, 0.08, -0.42, Math.PI * 0.5, 0.46, 0.04, 0.64, 0.16);
    this.注册散架件(this.前左腕枢, -1.00 * k, 0.08 * k, 0.66 * k, 0.28, 0.55, Math.PI * 0.5, 0.56, 0.05, 0.68, 0.18);
    this.注册散架件(this.前右肩枢, 0.66 * k, 0.07 * k, 0.40 * k, -0.06, 0.48, -Math.PI * 0.5, 0.48, 0.04, 0.64, 0.16);
    this.注册散架件(this.前右腕枢, 1.02 * k, 0.08 * k, 0.18 * k, -0.24, -0.62, -Math.PI * 0.5, 0.58, 0.05, 0.68, 0.18);

    this.注册散架件(this.后左髋枢, -0.62 * k, 0.07 * k, -0.44 * k, 0.12, 0.38, Math.PI * 0.5, 0.44, 0.04, 0.64, 0.16);
    this.注册散架件(this.后左膝枢, -0.96 * k, 0.08 * k, -0.82 * k, -0.22, -0.48, Math.PI * 0.5, 0.54, 0.05, 0.68, 0.18);
    this.注册散架件(this.后右髋枢, 0.64 * k, 0.07 * k, -0.42 * k, -0.10, -0.42, -Math.PI * 0.5, 0.46, 0.04, 0.64, 0.16);
    this.注册散架件(this.后右膝枢, 0.96 * k, 0.08 * k, -0.72 * k, 0.24, 0.52, -Math.PI * 0.5, 0.56, 0.05, 0.68, 0.18);

    this.注册散架件(this.尾基枢, -0.18 * k, 0.04 * k, -0.96 * k, Math.PI * 0.45, -0.42, 0.18, 0.42, 0.04, 0.62, 0.14);
    this.注册散架件(this.尾中枢, 0.14 * k, 0.04 * k, -1.18 * k, Math.PI * 0.48, 0.55, -0.14, 0.48, 0.05, 0.64, 0.16);
    this.注册散架件(this.尾梢枢, -0.10 * k, 0.06 * k, -1.40 * k, 1.32, -0.75, 0.35, 0.58, 0.06, 0.68, 0.18);
  }

  private 注册散架件(
    对象: THREE.Object3D,
    落X: number,
    落Y: number,
    落Z: number,
    旋X: number,
    旋Y: number,
    旋Z: number,
    弹跳高 = 0.5,
    延迟 = 0.04,
    落时 = 0.64,
    弹长 = 0.18,
    缩至零 = false
  ) {
    _牛散架欧拉.set(旋X, 旋Y, 旋Z, 'YXZ');
    this.散架件列表.push({
      对象,
      初位: 对象.position.clone(),
      初旋: 对象.quaternion.clone(),
      初缩: 对象.scale.clone(),
      落点室位: new THREE.Vector3(落X, 落Y, 落Z),
      落点室旋: new THREE.Quaternion().setFromEuler(_牛散架欧拉),
      弹跳高,
      延迟,
      落时,
      弹长,
      缩至零,
    });
  }

  private 归位散架件() {
    for (let i = 0; i < this.散架件列表.length; i++) {
      const 件 = this.散架件列表[i];
      件.对象.position.copy(件.初位);
      件.对象.quaternion.copy(件.初旋);
      件.对象.scale.copy(件.初缩);
      件.对象.visible = true;
    }
  }

  private 更新牛骨散架(t: number, k: number) {
    if (this.散架件列表.length === 0) return;
    this.模型组.updateMatrixWorld(true);
    _牛散架逆模型矩阵.copy(this.模型组.matrixWorld).invert();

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

      _牛散架父相对矩阵.multiplyMatrices(_牛散架逆模型矩阵, 父.matrixWorld);
      _牛散架父相对矩阵.decompose(_牛散架父位, _牛散架父旋, _牛散架父缩);
      _牛散架父旋.normalize();
      _牛散架逆父矩阵.copy(_牛散架父相对矩阵).invert();

      _牛散架起室位.copy(件.初位).applyMatrix4(_牛散架父相对矩阵);
      _牛散架起室旋.copy(_牛散架父旋).multiply(件.初旋).normalize();

      _牛散架落室位.set(件.落点室位.x, 件.落点室位.y, 件.落点室位.z);
      _牛散架当室位.lerpVectors(_牛散架起室位, _牛散架落室位, e);
      _牛散架当室位.y += 弧高;
      _牛散架当室旋.slerpQuaternions(_牛散架起室旋, 件.落点室旋, e);

      件.对象.position.copy(_牛散架当室位).applyMatrix4(_牛散架逆父矩阵);
      _牛散架父旋逆.copy(_牛散架父旋).invert();
      件.对象.quaternion.copy(_牛散架父旋逆).multiply(_牛散架当室旋).normalize();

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
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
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

    const 目标频 = 走跑中 ? (是倒车 ? 6.8 : 是加速 ? 12.2 : 8.4) * 活 : 2.2;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-8 * dt));
    if (走跑中) {
      this.步态相 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.82) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活 ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.2)) : 0;
    const 特相 = 是特攻 ? (t % 1.16) / 1.16 : 0;

    let 目胸Y = 0.96 * k;
    let 目胸Z = 0.06 * k;
    let 目胸旋X = 0;
    let 目胸旋Y = 0;
    let 目胸旋Z = -惯.有效侧偏 * 0.18;
    let 目颈旋X = 0;
    let 目颈旋Y = 0;
    let 目头旋X = 0;
    let 目头旋Y = 0;
    let 目头旋Z = 0;
    let 目颌旋X = 0.04;
    let 目鼻环X = 0.08;
    let 目鼻环Z = 0;

    let 目前左肩X = 0;
    let 目前左肩Z = 0;
    let 目前左腕X = 0;
    let 目前左蹄X = 0;
    let 目前右肩X = 0;
    let 目前右肩Z = 0;
    let 目前右腕X = 0;
    let 目前右蹄X = 0;

    let 目后左髋X = 0;
    let 目后左髋Z = 0;
    let 目后左膝X = 0;
    let 目后左踝X = 0;
    let 目后左蹄X = 0;
    let 目后右髋X = 0;
    let 目后右髋Z = 0;
    let 目后右膝X = 0;
    let 目后右踝X = 0;
    let 目后右蹄X = 0;

    let 目尾基X = 0.18;
    let 目尾基Y = 0;
    let 目尾中X = 0.12;
    let 目尾中Y = 0;
    let 目尾梢Y = 0;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    if (是死亡) {
      // 非循环死亡：抽搐低头 -> 脊柱砸地 + 全身牛骨散架飞散，眼火熄灭
      const d = 亡态.终倒;
      目胸Y = (0.96 - 0.14 * 亡态.蓄 + 0.06 * 亡态.弹 - 0.78 * d) * k;
      目胸Z = (0.06 - 0.14 * d) * k;
      目胸旋X = 0.22 * 亡态.蓄 + 0.08 * d;
      目胸旋Z = 1.48 * d;
      目颈旋X = 0.35 * 亡态.蓄 - 0.25 * d;
      目头旋X = 0.25 * d;
      目头旋Z = 0.35 * d;
      目颌旋X = 0.42 * d;
      目鼻环Z = -1.25 * d;
      目前左肩Z = -0.35 * d;
      目前右肩Z = 0.28 * d;
      目前左腕X = 0.55 * d;
      目前右腕X = 0.45 * d;
      目后左髋Z = -0.32 * d;
      目后右髋Z = 0.25 * d;
      目后左膝X = -0.50 * d;
      目后右膝X = -0.40 * d;
      目尾基X = -0.15 * d;
    } else if (是复活) {
      // 复活入场：塌成一滩碎骨哆嗦爬起 -> 后腿撑起前蹄狠狠跺地大吼摇角
      if (复相 < 0.36) {
        const 趴 = 1 - Math.pow(复相 / 0.36, 2);
        const 抖 = Math.sin(复相 * 44) * 0.08 * 趴;
        目胸Y = (0.42 + 0.54 * (1 - 趴)) * k;
        目胸旋Z = 抖;
        目颈旋X = 0.35 * 趴;
        目颌旋X = 0.28 * 趴;
        目前左肩X = -0.75 * 趴;
        目前左腕X = 1.25 * 趴;
        目前右肩X = -0.75 * 趴;
        目前右腕X = 1.25 * 趴;
        目后左髋X = 0.65 * 趴;
        目后左膝X = -1.05 * 趴;
        目后右髋X = 0.65 * 趴;
        目后右膝X = -1.05 * 趴;
      } else if (复相 < 0.74) {
        const q = (复相 - 0.36) / 0.38;
        const 扬 = Math.sin(q * Math.PI);
        目胸Y = (0.96 + 0.34 * 扬) * k;
        目胸旋X = -0.52 * 扬;
        目颈旋X = -0.25 * 扬;
        目头旋X = -0.32 * 扬;
        目颌旋X = 0.48 * 扬;
        目鼻环X = 0.45 * 扬;
        目前左肩X = -0.95 * 扬;
        目前左腕X = 0.90 * 扬;
        目前右肩X = -0.95 * 扬;
        目前右腕X = 0.90 * 扬;
        目后左髋X = 0.40 * 扬;
        目后右髋X = 0.40 * 扬;
      } else {
        const r = (复相 - 0.74) / 0.26;
        const 震 = Math.sin(r * Math.PI);
        目胸Y = (0.96 - 0.10 * 震) * k;
        目头旋Z = Math.sin(r * Math.PI * 3) * 0.24;
        目鼻环Z = -目头旋Z * 1.4;
        目颌旋X = 0.22 * (1 - r);
      }
    } else if (是特攻) {
      // 特殊攻击（红眼蛮牛大冲撞）：右前蹄连刨两下地面 -> 死低牛头亮出大弯角一路猛冲扬尘 -> 急刹甩头
      if (特相 < 0.30) {
        const p = 特相 / 0.30;
        const 刨 = Math.sin(p * Math.PI * 4);
        目胸Y = 0.88 * k;
        目胸旋X = 0.16;
        目颈旋X = 0.36;
        目头旋X = 0.28;
        目鼻环X = 0.22 + 刨 * 0.25;
        目颌旋X = 0.22;
        目前右肩X = -0.35 + 刨 * 0.65;
        目前右腕X = 0.55 + Math.max(0, 刨) * 0.65;
        目前左肩X = 0.18;
        目后左髋X = -0.22;
        目后右髋X = -0.22;
      } else if (特相 < 0.78) {
        const c = (特相 - 0.30) / 0.48;
        const 冲浪 = Math.sin(c * Math.PI * 6);
        const 起伏 = Math.abs(冲浪);
        目胸Y = (0.90 + 起伏 * 0.24) * k;
        目胸Z = (0.06 + Math.sin(c * Math.PI) * 0.42) * k;
        目胸旋X = 0.24 - 冲浪 * 0.14;
        目颈旋X = 0.44;
        目头旋X = 0.36;
        目头旋Z = Math.sin(c * Math.PI * 4) * 0.14;
        目鼻环X = 0.65;
        目颌旋X = 0.26;
        目前左肩X = 冲浪 * 0.95;
        目前左腕X = Math.max(0, -冲浪) * 0.85;
        目前右肩X = -冲浪 * 0.95;
        目前右腕X = Math.max(0, 冲浪) * 0.85;
        目后左髋X = -冲浪 * 0.92;
        目后左膝X = -Math.max(0, 冲浪) * 0.65;
        目后右髋X = 冲浪 * 0.92;
        目后右膝X = -Math.max(0, -冲浪) * 0.65;
        目尾基X = 0.75;
        目尾基Y = 冲浪 * 0.45;
      } else {
        const r = (特相 - 0.78) / 0.22;
        const 刹 = Math.sin(r * Math.PI);
        目胸Y = (0.96 - 0.10 * 刹) * k;
        目胸旋X = -0.24 * 刹;
        目头旋X = -0.38 * 刹;
        目鼻环X = -0.45 * 刹;
        目前左肩X = -0.45 * 刹;
        目前右肩X = -0.45 * 刹;
      }
    } else if (是攻) {
      // 低首怒顶暴挑：沉蹄压头狙角蓄势 -> 暴发猛窜上挑牛角甩鼻环震定
      const { 蓄, 刺, 震 } = 计算蓄刺节拍(t, 0.70);
      const 侧 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
      目胸Y = (0.96 - 0.14 * 蓄 + 0.16 * 刺) * k;
      目胸Z = (0.06 - 0.18 * 蓄 + 0.50 * 刺) * k;
      目胸旋X = 0.24 * 蓄 - 0.28 * 刺;
      目胸旋Y = 侧 * (-0.36 * 蓄 + 0.54 * 刺);
      目胸旋Z += 震 * 0.038;
      目颈旋X = 0.54 * 蓄 - 0.48 * 刺;
      目头旋X = 0.46 * 蓄 - 0.68 * 刺;
      目头旋Y = 侧 * 0.50 * 刺;
      目头旋Z = 侧 * -0.32 * 刺;
      目颌旋X = 0.06 + 0.44 * 刺;
      目鼻环X = 0.30 * 蓄 + 0.74 * 刺;
      目鼻环Z = 侧 * -0.58 * 刺;
      目前左肩X = -0.52 * 蓄 + 0.76 * 刺;
      目前右肩X = -0.52 * 蓄 + 0.76 * 刺;
      目后左髋X = 0.36 * 蓄 - 0.44 * 刺;
      目后右髋X = 0.36 * 蓄 - 0.44 * 刺;
    } else if (是嘲讽) {
      // 前蹄刨地喷鼻息，大金鼻环左甩右甩挑衅
      const 甩 = Math.sin(t * 7.5);
      const 刨 = Math.sin(t * 11);
      目胸旋Z += 甩 * 0.10;
      目头旋Y = 甩 * 0.36;
      目头旋Z = -甩 * 0.22;
      目颌旋X = 0.18 + Math.abs(甩) * 0.18;
      目鼻环Z = 甩 * 0.62;
      目前右肩X = -0.28 + 刨 * 0.45;
      目前右腕X = 0.48 + Math.max(0, 刨) * 0.55;
      目尾基Y = 甩 * 0.55;
    } else if (是笑话) {
      const 晃 = Math.sin(t * 13);
      目胸Y = (0.96 + Math.abs(晃) * 0.08) * k;
      目头旋X = -0.20 + Math.abs(晃) * 0.22;
      目颌旋X = 0.10 + Math.abs(晃) * 0.42;
      目鼻环X = 0.32 * Math.abs(晃);
    } else if (是跳舞) {
      const 节 = Math.sin(t * 7.2);
      const 抬 = Math.max(0, Math.sin(t * 14.4));
      目胸Y = (0.96 + 抬 * 0.16) * k;
      目胸旋Z += 节 * 0.16;
      目头旋Z = -节 * 0.26;
      目鼻环Z = 节 * 0.48;
      目前左肩X = -Math.max(0, 节) * 0.65;
      目前左腕X = Math.max(0, 节) * 0.85;
      目前右肩X = -Math.max(0, -节) * 0.65;
      目前右腕X = Math.max(0, -节) * 0.85;
      目后左髋X = Math.max(0, -节) * 0.42;
      目后右髋X = Math.max(0, 节) * 0.42;
      目尾基Y = 节 * 0.65;
    } else if (是庆祝) {
      const 跃 = Math.max(0, Math.sin(t * 6.8));
      目胸Y = (0.96 + 跃 * 0.32) * k;
      目胸旋X = -0.42 * 跃;
      目头旋X = -0.35 * 跃;
      目颌旋X = 0.38 * 跃;
      目前左肩X = -0.85 * 跃;
      目前左腕X = 0.85 * 跃;
      目前右肩X = -0.85 * 跃;
      目前右腕X = 0.85 * 跃;
      目尾基X = 0.85 * 跃;
    } else if (是吟唱) {
      const 呼 = Math.sin(t * 4.0);
      目胸Y = (0.98 + 呼 * 0.04) * k;
      目颈旋X = 0.18;
      目头旋X = -0.18 + 呼 * 0.08;
      目颌旋X = 0.14 + Math.max(0, 呼) * 0.14;
    } else if (是急停) {
      // 四蹄死死扎地前撑急刹，牛头往后仰
      目胸Y = 0.84 * k;
      目胸旋X = -0.18;
      目头旋X = -0.22;
      目鼻环X = -0.55;
      目前左肩X = -0.52;
      目前右肩X = -0.52;
      目后左髋X = 0.46;
      目后左膝X = -0.45;
      目后右髋X = 0.46;
      目后右膝X = -0.45;
    } else if (是眩晕 || 是失控) {
      const 晕 = Math.sin(t * 9.0);
      目胸旋Z += 晕 * 0.24;
      目头旋Y = 晕 * 0.46;
      目头旋Z = Math.cos(t * 9.0) * 0.30;
      目鼻环Z = 晕 * 0.75;
      目颌旋X = 0.30;
    } else if (走跑中) {
      // 四足野牛对角步态（加速时改成猛牛前后蹄大奔腾）
      const s = Math.sin(this.步态相);
      const c = Math.cos(this.步态相);
      const 急 = 是加速 ? 1.28 : 1.0;
      const 步幅 = (是加速 ? 0.85 : 0.62) * 活;
      const 弹跳 = 是加速 ? Math.abs(Math.sin(this.步态相)) * 0.16 : Math.abs(Math.sin(this.步态相 * 2)) * 0.06;

      目胸Y = (0.96 + 弹跳) * k;
      目胸旋X = (是加速 ? 0.10 : 0.04) * (是倒车 ? -1 : 1) + c * 0.07 * 急;
      目胸旋Z += s * 0.08;
      目颈旋X = 0.12 + c * 0.08;
      目头旋X = 0.14 - c * 0.10;
      目鼻环X = 0.18 + Math.abs(s) * 0.25 * 急;
      目鼻环Z = s * 0.22;

      if (是加速) {
        const s2 = Math.sin(this.步态相 + 0.55);
        目前左肩X = s * 步幅;
        目前左腕X = Math.max(0, -c) * 0.80;
        目前右肩X = s2 * 步幅;
        目前右腕X = Math.max(0, -Math.cos(this.步态相 + 0.55)) * 0.80;
        目后左髋X = -s * 步幅 * 0.92;
        目后左膝X = -Math.max(0, c) * 0.62;
        目后右髋X = -s2 * 步幅 * 0.92;
        目后右膝X = -Math.max(0, Math.cos(this.步态相 + 0.55)) * 0.62;
      } else {
        // 稳健对角走：前左+后右同相，前右+后左反相
        目前左肩X = s * 步幅;
        目前左腕X = Math.max(0, -c) * 0.68;
        目前右肩X = -s * 步幅;
        目前右腕X = Math.max(0, c) * 0.68;
        目后左髋X = -s * 步幅 * 0.88;
        目后左膝X = -Math.max(0, c) * 0.55;
        目后右髋X = s * 步幅 * 0.88;
        目后右膝X = -Math.max(0, -c) * 0.55;
      }
      目尾基X = 0.35 + Math.abs(s) * 0.20;
      目尾基Y = s * 0.38;
      目尾中Y = -c * 0.32;
    } else {
      // 待机喘气：胸腔微起伏，牛头偶尔左右轻晃甩鼻环，尾巴轻摆
      const 息 = Math.sin(t * 2.2);
      const 尾摆 = Math.sin(t * 2.8);
      目胸Y = (0.96 + 息 * 0.022) * k;
      目头旋X = 0.06 + 息 * 0.04;
      目头旋Y = Math.sin(t * 0.9) * 0.08;
      目鼻环Z = -目头旋Y * 0.9 + Math.sin(t * 2.2) * 0.05;
      目颌旋X = 0.04 + Math.max(0, 息) * 0.05;
      目尾基Y = 尾摆 * 0.24;
      目尾中Y = Math.cos(t * 2.8) * 0.20;
      目尾梢Y = 尾摆 * 0.25;
    }

    if (是飞天) {
      目胸Y += (环境?.飞行高度 ?? 0.72) * k;
      目前左肩X -= 0.35;
      目前右肩X -= 0.35;
      目后左髋X += 0.35;
      目后右髋X += 0.35;
    }
    if (重创.激活) {
      目胸旋Z += -重创.推向 * 0.32 * 重创.包络;
      目头旋Z += 重创.推向 * 0.38 * 重创.包络;
      目颌旋X += 0.36 * 重创.包络;
      缩X *= 1 + 0.14 * 重创.扁压;
      缩Y *= 1 - 0.16 * 重创.扁压;
      缩Z *= 1 + 0.14 * 重创.扁压;
    }

    const 率 = 是死亡 ? 24 : 是攻 ? 32 : 是复活 || 是特攻 ? 18 : 走跑中 ? 14 : 8;
    const f = this.姿态态.已初始化 ? 1 - Math.exp(-率 * dt) : 1;
    this.姿态态.已初始化 = true;
    const p = this.姿态态;
    const 混 = (a: number, b: number) => a + (b - a) * f;

    p.胸Y = 混(p.胸Y, 目胸Y);
    p.胸Z = 混(p.胸Z, 目胸Z);
    p.胸旋X = 混(p.胸旋X, 目胸旋X);
    p.胸旋Y = 混(p.胸旋Y, 目胸旋Y);
    p.胸旋Z = 混(p.胸旋Z, 目胸旋Z);
    p.颈旋X = 混(p.颈旋X, 目颈旋X);
    p.颈旋Y = 混(p.颈旋Y, 目颈旋Y);
    p.头旋X = 混(p.头旋X, 目头旋X);
    p.头旋Y = 混(p.头旋Y, 目头旋Y);
    p.头旋Z = 混(p.头旋Z, 目头旋Z);
    p.颌旋X = 混(p.颌旋X, 目颌旋X);
    p.鼻环X = 混(p.鼻环X, 目鼻环X);
    p.鼻环Z = 混(p.鼻环Z, 目鼻环Z);

    p.前左肩X = 混(p.前左肩X, 目前左肩X);
    p.前左肩Z = 混(p.前左肩Z, 目前左肩Z);
    p.前左腕X = 混(p.前左腕X, 目前左腕X);
    p.前左蹄X = 混(p.前左蹄X, 目前左蹄X);
    p.前右肩X = 混(p.前右肩X, 目前右肩X);
    p.前右肩Z = 混(p.前右肩Z, 目前右肩Z);
    p.前右腕X = 混(p.前右腕X, 目前右腕X);
    p.前右蹄X = 混(p.前右蹄X, 目前右蹄X);

    p.后左髋X = 混(p.后左髋X, 目后左髋X);
    p.后左髋Z = 混(p.后左髋Z, 目后左髋Z);
    p.后左膝X = 混(p.后左膝X, 目后左膝X);
    p.后左踝X = 混(p.后左踝X, 目后左踝X);
    p.后左蹄X = 混(p.后左蹄X, 目后左蹄X);
    p.后右髋X = 混(p.后右髋X, 目后右髋X);
    p.后右髋Z = 混(p.后右髋Z, 目后右髋Z);
    p.后右膝X = 混(p.后右膝X, 目后右膝X);
    p.后右踝X = 混(p.后右踝X, 目后右踝X);
    p.后右蹄X = 混(p.后右蹄X, 目后右蹄X);

    p.尾基X = 混(p.尾基X, 目尾基X);
    p.尾基Y = 混(p.尾基Y, 目尾基Y);
    p.尾中X = 混(p.尾中X, 目尾中X);
    p.尾中Y = 混(p.尾中Y, 目尾中Y);
    p.尾梢Y = 混(p.尾梢Y, 目尾梢Y);

    if (!是死亡) {
      this.死亡爆尘已触发 = false;
      this.归位散架件();
    }

    this.胸骨枢.position.set(0, p.胸Y, p.胸Z);
    this.胸骨枢.rotation.set(p.胸旋X, p.胸旋Y, p.胸旋Z);
    this.体缩平.步进应用(this.胸骨枢, 缩X, 缩Y, 缩Z, 16, dt);

    const 颌弹 = this.颌簧.步进(目颌旋X, dt);
    const 鼻X = this.鼻环X簧.步进(目鼻环X + Math.max(0, Math.abs(惯.有效速度) * 0.025), dt);
    const 鼻Z = this.鼻环Z簧.步进(目鼻环Z - 惯.有效侧偏 * 0.48, dt);

    this.颈枢.rotation.set(p.颈旋X, p.颈旋Y, 0);
    this.牛头骨枢.rotation.set(p.头旋X, p.头旋Y, p.头旋Z);
    this.下颌枢.rotation.x = 颌弹;
    this.大鼻环枢.rotation.set(鼻X, 0, 鼻Z);

    this.前左肩枢.rotation.set(p.前左肩X, 0, p.前左肩Z);
    this.前左腕枢.rotation.x = p.前左腕X;
    this.前左蹄枢.rotation.x = p.前左蹄X;
    this.前右肩枢.rotation.set(p.前右肩X, 0, p.前右肩Z);
    this.前右腕枢.rotation.x = p.前右腕X;
    this.前右蹄枢.rotation.x = p.前右蹄X;

    this.后左髋枢.rotation.set(p.后左髋X, 0, p.后左髋Z);
    this.后左膝枢.rotation.x = p.后左膝X;
    this.后左踝枢.rotation.x = p.后左踝X;
    this.后左蹄枢.rotation.x = p.后左蹄X;
    this.后右髋枢.rotation.set(p.后右髋X, 0, p.后右髋Z);
    this.后右膝枢.rotation.x = p.后右膝X;
    this.后右踝枢.rotation.x = p.后右踝X;
    this.后右蹄枢.rotation.x = p.后右蹄X;

    this.尾基枢.rotation.set(p.尾基X, p.尾基Y - 惯.有效侧偏 * 0.25, 0);
    this.尾中枢.rotation.set(p.尾中X, p.尾中Y + Math.sin(t * 2.8 - 0.5) * 0.14, 0);
    this.尾梢枢.rotation.y = p.尾梢Y + Math.sin(t * 2.8 - 1.0) * 0.18;

    if (是死亡) {
      this.更新牛骨散架(t, k);
    }

    if (this.眼火材) {
      this.眼火材.emissiveIntensity = 是死亡 ? 0.05 : 是特攻 ? 2.6 : 1.5 + Math.sin(t * 5) * 0.25;
    }
    if (this.胸火材) {
      this.胸火材.emissiveIntensity = 是死亡 ? 0.04 : 是特攻 ? 1.7 : 0.85 + Math.sin(t * 3.5) * 0.2;
    }

    // 死亡散架爆尘 + 特殊攻击蛮牛冲撞 & 复活砸地扬尘（导出模型时不打包）
    if (!环境 && 是死亡 && !this.死亡爆尘已触发 && t >= 0.04) {
      this.死亡爆尘已触发 = true;
      for (let i = 0; i < this.预览骨土渣池.length; i++) {
        const 粒 = this.预览骨土渣池[i];
        const 角 = (i / this.预览骨土渣池.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const 速 = 1.4 + Math.random() * 2.2;
        粒.x = Math.cos(角) * 0.35 * k;
        粒.y = (0.28 + Math.random() * 0.35) * k;
        粒.z = Math.sin(角) * 0.55 * k;
        粒.vx = Math.cos(角) * 速;
        粒.vy = 1.6 + Math.random() * 2.4;
        粒.vz = Math.sin(角) * 速;
        粒.maxLife = 0.62;
        粒.life = 粒.maxLife;
      }
    }

    const 触发扬尘 = (是特攻 && 特相 >= 0.26 && 特相 <= 0.78) || (是复活 && 复相 >= 0.68 && 复相 <= 0.84);
    if (!环境 && 触发扬尘) {
      this.预览扬尘计时 += dt;
      if (this.预览扬尘计时 >= 0.036) {
        this.预览扬尘计时 = 0;
        const 粒 = this.预览骨土渣池.find((d) => d.life <= 0) || this.预览骨土渣池[0];
        if (粒) {
          粒.x = (Math.random() - 0.5) * 0.72 * k;
          粒.y = 0.08 * k;
          粒.z = (-0.25 + (Math.random() - 0.5) * 0.48) * k;
          粒.vx = (Math.random() - 0.5) * 2.6;
          粒.vy = 1.8 + Math.random() * 2.2;
          粒.vz = -(2.4 + Math.random() * 2.8);
          粒.maxLife = 0.56;
          粒.life = 粒.maxLife;
        }
      }
    }

    for (const d of this.预览骨土渣池) {
      if (d.life > 0 && !环境 && (是特攻 || 是复活 || 是死亡)) {
        d.life -= dt;
        d.vy -= 10.5 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.05 * k) {
          d.y = 0.05 * k;
          d.vy = Math.abs(d.vy) * 0.35;
          d.vx *= 0.78;
          d.vz *= 0.82;
        }
        const 比 = Math.max(0, d.life / d.maxLife);
        d.mesh.visible = d.life > 0;
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += 10 * dt;
        d.mesh.rotation.y += 8 * dt;
        d.mesh.scale.setScalar(0.55 + 0.75 * 比);
      } else {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }
}

