import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  _临时向量,
  _临时逆四元数,
  _临时模型四元数,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

const _临时向量2 = new THREE.Vector3();
const _弦上点 = new THREE.Vector3();
const _弦下点 = new THREE.Vector3();
const _弦拉点 = new THREE.Vector3();
const _弦中点 = new THREE.Vector3();
const _弦方向 = new THREE.Vector3();
const _正Y轴 = new THREE.Vector3(0, 1, 0);

// 经典鼠标指针多边形（顺时针：左竖边 -> 上尖端 -> 右斜翼 -> 内折 -> 尾柄）
const 光标基准轮廓: [number, number][] = [
  [-0.29, 1.06],
  [0.45, 0.22],
  [0.14, 0.20],
  [0.29, -0.14],
  [0.09, -0.22],
  [-0.06, 0.12],
  [-0.29, -0.02],
];

// 斜接外扩多边形（用于生成锐角不失真的立体粗黑描边外壳）
function 外扩轮廓点(点列: [number, number][], 外偏: number): [number, number][] {
  const n = 点列.length;
  const 出: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const pPrev = 点列[(i - 1 + n) % n];
    const pCurr = 点列[i];
    const pNext = 点列[(i + 1) % n];

    const e1x = pCurr[0] - pPrev[0];
    const e1y = pCurr[1] - pPrev[1];
    const l1 = Math.hypot(e1x, e1y) || 1;
    const u1x = e1x / l1;
    const u1y = e1y / l1;
    const n1x = -u1y;
    const n1y = u1x;

    const e2x = pNext[0] - pCurr[0];
    const e2y = pNext[1] - pCurr[1];
    const l2 = Math.hypot(e2x, e2y) || 1;
    const u2x = e2x / l2;
    const u2y = e2y / l2;
    const n2x = -u2y;
    const n2y = u2x;

    const cross = u1x * u2y - u1y * u2x;
    if (Math.abs(cross) < 0.08) {
      出.push([pCurr[0] + (n1x + n2x) * 0.5 * 外偏, pCurr[1] + (n1y + n2y) * 0.5 * 外偏]);
    } else {
      const dx = (n2x - n1x) * 外偏;
      const dy = (n2y - n1y) * 外偏;
      const t = (dx * u2y - dy * u2x) / cross;
      let ox = n1x * 外偏 + t * u1x;
      let oy = n1y * 外偏 + t * u1y;
      const dist = Math.hypot(ox, oy);
      const maxMiter = 外偏 * 2.45;
      if (dist > maxMiter) {
        ox = (ox / dist) * maxMiter;
        oy = (oy / dist) * maxMiter;
      }
      出.push([pCurr[0] + ox, pCurr[1] + oy]);
    }
  }
  return 出;
}

function 轮廓转挤压几何(
  点列: [number, number][],
  缩放: number,
  厚: number,
  倒角厚: number,
  倒角宽: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(点列[0][0] * 缩放, 点列[0][1] * 缩放);
  for (let i = 1; i < 点列.length; i++) {
    shape.lineTo(点列[i][0] * 缩放, 点列[i][1] * 缩放);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 厚,
    bevelEnabled: 倒角厚 > 0 && 倒角宽 > 0,
    bevelThickness: 倒角厚,
    bevelSize: 倒角宽,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -厚 * 0.5);
  return geo;
}

// 构造反曲大弓弯曲路径（居中于 (0, 0, 0)，上下弦梢分别朝后反曲）
function 创建反曲弓曲线(k: number, 弓倍: number): THREE.CatmullRomCurve3 {
  const s = k * 弓倍;
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08 * s, -0.68 * s, 0),
    new THREE.Vector3(0.05 * s, -0.58 * s, 0),
    new THREE.Vector3(0.18 * s, -0.36 * s, 0),
    new THREE.Vector3(0.10 * s, -0.10 * s, 0),
    new THREE.Vector3(0.08 * s, 0.0, 0),
    new THREE.Vector3(0.10 * s, 0.10 * s, 0),
    new THREE.Vector3(0.18 * s, 0.36 * s, 0),
    new THREE.Vector3(0.05 * s, 0.58 * s, 0),
    new THREE.Vector3(-0.08 * s, 0.68 * s, 0),
  ]);
}

function 创建反曲弓主体(
  k: number,
  弓倍: number,
  墨黑材: THREE.Material,
  瓷白材: THREE.Material,
  带静弦: boolean
): THREE.Group {
  const 弓组 = new THREE.Group();
  const 弓线 = 创建反曲弓曲线(k, 弓倍);
  const 弓黑壳 = new THREE.Mesh(new THREE.TubeGeometry(弓线, 28, 0.036 * k * 弓倍, 8, false), 墨黑材);
  弓黑壳.scale.set(1.0, 1.0, 0.72);
  弓黑壳.castShadow = true;
  弓组.add(弓黑壳);

  const 弓白芯 = new THREE.Mesh(new THREE.TubeGeometry(弓线, 28, 0.022 * k * 弓倍, 8, false), 瓷白材);
  弓白芯.scale.set(0.86, 1.0, 1.28);
  弓组.add(弓白芯);

  const 弓握把 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032 * k * 弓倍, 0.032 * k * 弓倍, 0.16 * k * 弓倍, 10),
    墨黑材
  );
  弓握把.position.set(0.08 * k * 弓倍, 0, 0);
  弓组.add(弓握把);

  for (const sy of [-1, 1]) {
    const 弦梢珠 = new THREE.Mesh(new THREE.SphereGeometry(0.034 * k * 弓倍, 10, 8), 墨黑材);
    弦梢珠.position.set(-0.08 * k * 弓倍, sy * 0.68 * k * 弓倍, 0);
    弓组.add(弦梢珠);
  }

  if (带静弦) {
    const 弓弦高 = 1.36 * k * 弓倍;
    const 弓弦 = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * k, 0.008 * k, 弓弦高, 6), 墨黑材);
    弓弦.position.set(-0.08 * k * 弓倍, 0, 0);
    弓组.add(弓弦);
  }
  return 弓组;
}

function 创建指针箭主体(
  k: number,
  弓倍: number,
  墨黑材: THREE.Material,
  瓷白材: THREE.Material,
  尾羽暗灰材: THREE.Material
): THREE.Group {
  const 箭组 = new THREE.Group();

  const 箭杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * k, 0.015 * k, 1.12 * k * 弓倍, 8), 墨黑材);
  箭杆.castShadow = true;
  箭组.add(箭杆);

  for (let fi = 0; fi < 3; fi++) {
    const a = (fi / 3) * Math.PI * 2;
    const 羽片黑 = new THREE.Mesh(new THREE.BoxGeometry(0.082 * k * 弓倍, 0.16 * k * 弓倍, 0.014 * k), 墨黑材);
    羽片黑.position.set(Math.cos(a) * 0.036 * k, -0.46 * k * 弓倍, Math.sin(a) * 0.036 * k);
    羽片黑.rotation.y = -a;
    const 羽片白 = new THREE.Mesh(
      new THREE.BoxGeometry(0.058 * k * 弓倍, 0.13 * k * 弓倍, 0.018 * k),
      fi === 0 ? 瓷白材 : 尾羽暗灰材
    );
    羽片白.position.copy(羽片黑.position);
    羽片白.rotation.copy(羽片黑.rotation);
    箭组.add(羽片黑, 羽片白);
  }

  const 指手枢 = new THREE.Group();
  指手枢.name = '指针手套箭头';
  指手枢.position.set(0, 0.56 * k * 弓倍, 0);
  箭组.add(指手枢);

  const 袖口环 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044 * k * 弓倍, 0.040 * k * 弓倍, 0.036 * k * 弓倍, 10),
    墨黑材
  );
  袖口环.position.y = 0.01 * k * 弓倍;
  指手枢.add(袖口环);

  const 手掌黑框 = new THREE.Mesh(
    new THREE.BoxGeometry(0.14 * k * 弓倍, 0.125 * k * 弓倍, 0.068 * k * 弓倍),
    墨黑材
  );
  手掌黑框.position.y = 0.08 * k * 弓倍;
  指手枢.add(手掌黑框);

  const 手掌白体 = new THREE.Mesh(
    new THREE.BoxGeometry(0.118 * k * 弓倍, 0.105 * k * 弓倍, 0.078 * k * 弓倍),
    瓷白材
  );
  手掌白体.position.y = 0.08 * k * 弓倍;
  指手枢.add(手掌白体);

  const 食指黑 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * k * 弓倍, 0.14 * k * 弓倍, 4, 8), 墨黑材);
  食指黑.position.set(-0.025 * k * 弓倍, 0.205 * k * 弓倍, 0);
  指手枢.add(食指黑);

  const 食指白 = new THREE.Mesh(new THREE.CapsuleGeometry(0.020 * k * 弓倍, 0.132 * k * 弓倍, 4, 8), 瓷白材);
  食指白.position.copy(食指黑.position);
  食指白.scale.set(0.88, 1.0, 1.25);
  指手枢.add(食指白);

  const 拇指黑 = new THREE.Mesh(new THREE.CapsuleGeometry(0.025 * k * 弓倍, 0.078 * k * 弓倍, 4, 8), 墨黑材);
  拇指黑.rotation.z = 0.72;
  拇指黑.position.set(-0.085 * k * 弓倍, 0.12 * k * 弓倍, 0);
  指手枢.add(拇指黑);

  const 拇指白 = new THREE.Mesh(new THREE.CapsuleGeometry(0.018 * k * 弓倍, 0.070 * k * 弓倍, 4, 8), 瓷白材);
  拇指白.rotation.z = 0.72;
  拇指白.position.copy(拇指黑.position);
  拇指白.scale.set(0.88, 1.0, 1.25);
  指手枢.add(拇指白);

  for (let fi = 0; fi < 3; fi++) {
    const 卷指黑 = new THREE.Mesh(new THREE.CapsuleGeometry(0.023 * k * 弓倍, 0.036 * k * 弓倍, 4, 8), 墨黑材);
    卷指黑.rotation.z = Math.PI / 2;
    卷指黑.position.set(0.058 * k * 弓倍, (0.11 - fi * 0.036) * k * 弓倍, 0);
    指手枢.add(卷指黑);

    const 卷指白 = new THREE.Mesh(new THREE.CapsuleGeometry(0.016 * k * 弓倍, 0.032 * k * 弓倍, 4, 8), 瓷白材);
    卷指白.rotation.z = Math.PI / 2;
    卷指白.position.copy(卷指黑.position);
    卷指白.scale.set(1.0, 0.88, 1.28);
    指手枢.add(卷指白);
  }

  return 箭组;
}

export class 转转光标模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 上身旋枢: THREE.Group = new THREE.Group();
  private 光标体枢: THREE.Group = new THREE.Group();
  private 左眼枢: THREE.Group = new THREE.Group();
  private 右眼枢: THREE.Group = new THREE.Group();
  private 左瞳枢: THREE.Group = new THREE.Group();
  private 右瞳枢: THREE.Group = new THREE.Group();
  private 左眼皮: THREE.Mesh = new THREE.Mesh();
  private 右眼皮: THREE.Mesh = new THREE.Mesh();
  private 左眉枢: THREE.Group = new THREE.Group();
  private 右眉枢: THREE.Group = new THREE.Group();
  private 背负弓箭枢: THREE.Group = new THREE.Group();
  private 背弓组: THREE.Group = new THREE.Group();
  private 背箭组: THREE.Group = new THREE.Group();

  private 手持弓枢: THREE.Group = new THREE.Group();
  private 持弓体: THREE.Group = new THREE.Group();
  private 弓弦上段: THREE.Mesh = new THREE.Mesh();
  private 弓弦下段: THREE.Mesh = new THREE.Mesh();
  private 搭弦箭外枢: THREE.Group = new THREE.Group();
  private 放箭冲击环: THREE.Mesh = new THREE.Mesh();
  private 放箭冲击材: THREE.MeshBasicMaterial = new THREE.MeshBasicMaterial();

  private 飞射箭枢: THREE.Group = new THREE.Group();
  private 飞射箭风痕: THREE.Mesh = new THREE.Mesh();
  private 飞射箭风材: THREE.MeshBasicMaterial = new THREE.MeshBasicMaterial();

  private 极速风环组: THREE.Group = new THREE.Group();
  private 眩晕星环: THREE.Group = new THREE.Group();

  private 肩左: THREE.Group = new THREE.Group();
  private 肩右: THREE.Group = new THREE.Group();
  private 肘左: THREE.Group = new THREE.Group();
  private 肘右: THREE.Group = new THREE.Group();

  private 腿左: THREE.Group = new THREE.Group();
  private 腿右: THREE.Group = new THREE.Group();
  private 小腿左: THREE.Group = new THREE.Group();
  private 小腿右: THREE.Group = new THREE.Group();
  private 鞋左: THREE.Group = new THREE.Group();
  private 鞋右: THREE.Group = new THREE.Group();

  private 尾气挂点: THREE.Object3D = new THREE.Object3D();

  private 步态相位 = 0;
  private 步频平滑 = 6.0;
  private 上身朝向角 = 0;
  private 失控转角 = 0;
  private 庆祝跳相 = 0;
  private 眨眼倒计时 = 1.9;
  private 眨眼余时 = 0;

  private 姿态态 = {
    已初始化: false,
    躯干X: 0,
    躯干Y: 0,
    躯干Z: 0,
    躯干旋X: 0,
    躯干旋Y: 0,
    躯干旋Z: 0,
    躯干缩X: 1,
    躯干缩Y: 1,
    躯干缩Z: 1,
    上身旋X: 0,
    上身旋Z: 0,
    光标点头X: 0,
    光标摆头Z: 0,
    肩左X: 0,
    肩左Y: 0.06,
    肩左Z: -0.18,
    肩右X: 0,
    肩右Y: -0.06,
    肩右Z: 0.18,
    肘左X: -0.42,
    肘右X: -0.42,
    腿左X: -0.04,
    腿左Y: 0,
    腿左Z: -0.04,
    膝左X: 0.08,
    鞋左X: -0.04,
    鞋左Z: 0.04,
    腿右X: -0.04,
    腿右Y: 0,
    腿右Z: 0.04,
    膝右X: 0.08,
    鞋右X: -0.04,
    鞋右Z: -0.04,
  };

  private 全身残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    躯干: THREE.Group;
    上身旋枢: THREE.Group;
    肩左: THREE.Group;
    肩右: THREE.Group;
    腿左: THREE.Group;
    小腿左: THREE.Group;
    鞋左: THREE.Group;
    腿右: THREE.Group;
    小腿右: THREE.Group;
    鞋右: THREE.Group;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    生成缩放: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 全身残影计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super(
      'spincursor',
      '转转光标',
      '黑白粗描边鼠标指针小人，脚踩黑白帆布鞋，背后斜背反曲大弓与白手套指针箭，掏弓搭箭快射对手'
    );
    this.参数 = { 体格大小: 1.0, 弓箭尺寸: 1.0, 灵活度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '弓箭尺寸', 名称: '弓箭尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '灵活度', 名称: '动作活力', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 2.02 * k;
  }

  构建() {
    this.姿态态.已初始化 = false;
    this.步态相位 = 0;
    this.步频平滑 = 6.0;
    this.上身朝向角 = 0;

    const k = Number(this.参数.体格大小) || 1.0;
    const 弓倍 = Number(this.参数.弓箭尺寸) || 1.0;

    const 瓷白材 = new THREE.MeshStandardMaterial({
      color: 0xfafcff,
      roughness: 0.34,
      metalness: 0.06,
    });
    const 墨黑材 = new THREE.MeshStandardMaterial({
      color: 0x0d1017,
      roughness: 0.76,
      metalness: 0.10,
    });
    const 亮黑漆材 = 光滑着色(0x11151f);
    const 纯白高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 银扣材 = 金属着色(0xcbd5e1);
    const 尾羽暗灰材 = 粗糙着色(0x334155);
    const 冲刺风环材 = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.躯干 = new THREE.Group();
    this.躯干.name = '转转光标躯干';
    this.模型组.add(this.躯干);

    const 大腿长 = 0.34 * k;
    const 小腿长 = 0.32 * k;
    const 胯高 = 大腿长 + 小腿长; // 0.66 * k

    // 上身总枢（转身瞄准、跑动扭腰与俯仰）
    this.上身旋枢 = new THREE.Group();
    this.上身旋枢.name = '光标上身枢';
    this.上身旋枢.position.set(0, 胯高, 0);
    this.躯干.add(this.上身旋枢);

    // ====================================================
    // 一、经典粗黑描边白光标主体（外黑轮廓壳 + 内瓷白光标体）
    // ====================================================
    this.光标体枢 = new THREE.Group();
    this.光标体枢.name = '光标身体枢';
    this.光标体枢.position.set(0, 0.18 * k, 0);
    this.上身旋枢.add(this.光标体枢);

    const 黑框轮廓 = 外扩轮廓点(光标基准轮廓, 0.048);
    const 黑框几 = 轮廓转挤压几何(黑框轮廓, k, 0.135 * k, 0.015 * k, 0.012 * k);
    const 黑框网格 = new THREE.Mesh(黑框几, 墨黑材);
    黑框网格.castShadow = true;
    黑框网格.receiveShadow = true;
    this.光标体枢.add(黑框网格);

    const 白体几 = 轮廓转挤压几何(光标基准轮廓, k, 0.172 * k, 0.008 * k, 0.006 * k);
    const 白体网格 = new THREE.Mesh(白体几, 瓷白材);
    白体网格.castShadow = true;
    白体网格.receiveShadow = true;
    this.光标体枢.add(白体网格);

    // 左侧腿根接桩：从光标左底边无缝延展到胯高髋球，避免悬空断档
    const 左接腿桩 = new THREE.Mesh(new THREE.CylinderGeometry(0.037 * k, 0.037 * k, 0.28 * k, 8), 墨黑材);
    左接腿桩.position.set(-0.145 * k, -0.07 * k, 0);
    this.光标体枢.add(左接腿桩);

    // ====================================================
    // 二、黑框白眼白 + 会转眼珠 + 耍帅上眼皮与挑眉
    // ====================================================
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.02,
    });
    const 眼皮材 = new THREE.MeshStandardMaterial({
      color: 0x0d1017,
      roughness: 0.70,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });

    const 建卡通眼 = (x: number, y: number, 名称: string) => {
      const 眼枢 = new THREE.Group();
      眼枢.name = 名称;
      眼枢.position.set(x * k, y * k, 0.095 * k);

      // 外圈粗黑眼眶描边（衬托出饱满雪白眼白）
      const 眼眶 = new THREE.Mesh(new THREE.SphereGeometry(0.098 * k, 20, 14), 亮黑漆材);
      眼眶.scale.set(1.02, 1.14, 0.22);
      眼枢.add(眼眶);

      // 明亮眼白球面
      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.084 * k, 20, 14), 眼白材);
      眼白.scale.set(1.0, 1.12, 0.42);
      眼白.position.z = 0.008 * k;
      眼枢.add(眼白);

      // 会沿眼白球面灵动滚动的黑眼珠 + 高光点
      const 瞳枢 = new THREE.Group();
      瞳枢.position.set(0, 0, 0.045 * k);

      const 黑眼珠 = new THREE.Mesh(new THREE.SphereGeometry(0.041 * k, 16, 12), 亮黑漆材);
      黑眼珠.scale.set(1.0, 1.08, 0.46);
      瞳枢.add(黑眼珠);

      const 主高光 = new THREE.Mesh(new THREE.SphereGeometry(0.014 * k, 10, 8), 纯白高光材);
      主高光.scale.set(1.0, 1.0, 0.45);
      主高光.position.set(-0.013 * k, 0.015 * k, 0.016 * k);
      瞳枢.add(主高光);

      const 次高光 = new THREE.Mesh(new THREE.SphereGeometry(0.0065 * k, 8, 6), 纯白高光材);
      次高光.scale.set(1.0, 1.0, 0.45);
      次高光.position.set(0.013 * k, -0.010 * k, 0.015 * k);
      瞳枢.add(次高光);

      眼枢.add(瞳枢);

      // 可半眯耍帅与眨眼的上眼皮
      const 眼皮 = new THREE.Mesh(
        new THREE.SphereGeometry(0.088 * k, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
        眼皮材
      );
      眼皮.scale.set(1.03, 1.13, 0.44);
      眼皮.position.z = 0.009 * k;
      眼皮.rotation.x = -0.85;
      眼枢.add(眼皮);

      this.光标体枢.add(眼枢);
      return { 眼枢, 瞳枢, 眼皮 };
    };

    const 左眼 = 建卡通眼(-0.145, 0.44, '左卡通眼');
    const 右眼 = 建卡通眼(0.068, 0.45, '右卡通眼');
    this.左眼枢 = 左眼.眼枢;
    this.右眼枢 = 右眼.眼枢;
    this.左瞳枢 = 左眼.瞳枢;
    this.右瞳枢 = 右眼.瞳枢;
    this.左眼皮 = 左眼.眼皮;
    this.右眼皮 = 右眼.眼皮;

    // 耍帅立体黑眉毛（可挑眉、斜眉瞄准）
    const 建眉毛 = (x: number, y: number, 名称: string) => {
      const 眉枢 = new THREE.Group();
      眉枢.name = 名称;
      眉枢.position.set(x * k, y * k, 0.114 * k);
      const 眉体 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * k, 0.105 * k, 4, 8), 墨黑材);
      眉体.rotation.z = Math.PI / 2;
      眉枢.add(眉体);
      this.光标体枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 建眉毛(-0.145, 0.565, '左眉毛');
    this.右眉枢 = 建眉毛(0.068, 0.575, '右眉毛');

    // ====================================================
    // 三、背在背上的反曲大弓与白手套指针箭 + 掏弓快射双态系统
    // ====================================================
    this.背负弓箭枢 = new THREE.Group();
    this.背负弓箭枢.name = '背负弓箭枢';
    this.背负弓箭枢.position.set(-0.02 * k, 0.46 * k, -0.115 * k);
    this.光标体枢.add(this.背负弓箭枢);

    const 背带 = new THREE.Mesh(new THREE.BoxGeometry(0.052 * k, 0.72 * k, 0.024 * k), 墨黑材);
    背带.rotation.z = -0.56;
    背带.position.set(0.02 * k, -0.02 * k, 0.015 * k);
    this.背负弓箭枢.add(背带);

    const 背带扣 = new THREE.Mesh(new THREE.BoxGeometry(0.064 * k, 0.048 * k, 0.032 * k), 银扣材);
    背带扣.rotation.z = -0.56;
    背带扣.position.set(0.02 * k, -0.02 * k, 0.018 * k);
    this.背负弓箭枢.add(背带扣);

    const 箭筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * k, 0.042 * k, 0.50 * k, 10), 墨黑材);
    箭筒.rotation.z = -0.68;
    箭筒.position.set(-0.02 * k, -0.04 * k, -0.015 * k);
    this.背负弓箭枢.add(箭筒);

    const 箭筒白边 = new THREE.Mesh(new THREE.TorusGeometry(0.056 * k, 0.012 * k, 8, 14), 瓷白材);
    箭筒白边.rotation.x = Math.PI / 2;
    箭筒白边.rotation.y = 0.68;
    箭筒白边.position.set(0.14 * k, 0.12 * k, -0.015 * k);
    this.背负弓箭枢.add(箭筒白边);

    this.背弓组 = 创建反曲弓主体(k, 弓倍, 墨黑材, 瓷白材, true);
    this.背弓组.name = '背负反曲弓';
    this.背弓组.position.set(0.03 * k, 0.02 * k, -0.035 * k);
    this.背弓组.rotation.z = -0.56;
    this.背负弓箭枢.add(this.背弓组);

    this.背箭组 = 创建指针箭主体(k, 弓倍, 墨黑材, 瓷白材, 尾羽暗灰材);
    this.背箭组.name = '背负指针箭';
    this.背箭组.position.set(0.04 * k, 0.02 * k, -0.055 * k);
    this.背箭组.rotation.z = -0.68;
    this.背负弓箭枢.add(this.背箭组);

    // ---- 手持拉弓瞄准组（仅捣乱/普攻掏弓快射时显现） ----
    this.手持弓枢 = new THREE.Group();
    this.手持弓枢.name = '手持拉弓瞄准枢';
    this.手持弓枢.visible = false;
    this.上身旋枢.add(this.手持弓枢);

    this.持弓体 = 创建反曲弓主体(k, 弓倍 * 0.94, 墨黑材, 瓷白材, false);
    this.持弓体.rotation.y = -Math.PI / 2; // +X 弓腹朝 +Z 射向，-X 弦朝 -Z
    this.手持弓枢.add(this.持弓体);

    const 弦几 = new THREE.CylinderGeometry(0.0115 * k, 0.0115 * k, 1.0, 6);
    this.弓弦上段 = new THREE.Mesh(弦几, 墨黑材);
    this.弓弦下段 = new THREE.Mesh(弦几, 墨黑材);
    this.手持弓枢.add(this.弓弦上段, this.弓弦下段);

    // 搭弦箭：箭尾跟弦后拉，👉 白手套箭头指尖直指目标
    this.搭弦箭外枢 = new THREE.Group();
    this.搭弦箭外枢.rotation.x = Math.PI / 2;
    const 搭弦箭内枢 = new THREE.Group();
    搭弦箭内枢.rotation.y = -Math.PI / 2;
    const 搭弦箭体 = 创建指针箭主体(k, 弓倍 * 0.95, 墨黑材, 瓷白材, 尾羽暗灰材);
    搭弦箭内枢.add(搭弦箭体);
    this.搭弦箭外枢.add(搭弦箭内枢);
    this.手持弓枢.add(this.搭弦箭外枢);

    this.放箭冲击材 = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.放箭冲击环 = new THREE.Mesh(new THREE.RingGeometry(0.14 * k, 0.24 * k, 20), this.放箭冲击材);
    this.放箭冲击环.position.set(0, 0, 0.14 * k);
    this.放箭冲击环.visible = false;
    this.手持弓枢.add(this.放箭冲击环);
    this.标记非导出特效(this.手持弓枢);

    // ---- 飞射出手的指针箭 + 尾迹风锥（挂载在躯干下独立沿射向疾飞） ----
    this.飞射箭枢 = new THREE.Group();
    this.飞射箭枢.name = '飞射指针箭枢';
    this.飞射箭枢.visible = false;
    this.躯干.add(this.飞射箭枢);

    const 飞箭外枢 = new THREE.Group();
    飞箭外枢.rotation.x = Math.PI / 2;
    const 飞箭内枢 = new THREE.Group();
    飞箭内枢.rotation.y = -Math.PI / 2;
    const 飞箭体 = 创建指针箭主体(k, 弓倍 * 1.02, 墨黑材, 瓷白材, 尾羽暗灰材);
    飞箭内枢.add(飞箭体);
    飞箭外枢.add(飞箭内枢);
    this.飞射箭枢.add(飞箭外枢);

    this.飞射箭风材 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.飞射箭风痕 = new THREE.Mesh(new THREE.ConeGeometry(0.18 * k, 1.15 * k, 14, 1, true), this.飞射箭风材);
    this.飞射箭风痕.rotation.x = Math.PI / 2;
    this.飞射箭风痕.position.set(0, 0, -0.35 * k);
    this.飞射箭枢.add(this.飞射箭风痕);
    this.标记非导出特效(this.飞射箭枢);

    // ====================================================
    // 四、细黑卡通双臂（火柴棍臂 + 圆球黑手）
    // ====================================================
    const 建手臂 = (sx: number) => {
      const 肩 = new THREE.Group();
      肩.name = sx < 0 ? '光标左肩' : '光标右肩';
      肩.position.set(sx < 0 ? -0.31 * k : 0.28 * k, sx < 0 ? 0.36 * k : 0.25 * k, 0);

      const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.034 * k, 10, 8), 墨黑材);
      肩.add(肩球);

      const 上臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * k, 0.022 * k, 0.21 * k, 8), 墨黑材);
      上臂.position.y = -0.105 * k;
      上臂.castShadow = true;
      肩.add(上臂);

      const 肘 = new THREE.Group();
      肘.name = sx < 0 ? '光标左肘' : '光标右肘';
      肘.position.y = -0.21 * k;

      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 8, 8), 墨黑材);
      肘.add(肘球);

      const 小臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.020 * k, 0.19 * k, 8), 墨黑材);
      小臂.position.y = -0.095 * k;
      小臂.castShadow = true;
      肘.add(小臂);

      const 黑手 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 12, 10), 亮黑漆材);
      黑手.position.y = -0.20 * k;
      黑手.castShadow = true;
      肘.add(黑手);

      肩.add(肘);
      this.光标体枢.add(肩);
      return { 肩, 肘 };
    };

    const 左臂 = 建手臂(-1);
    const 右臂 = 建手臂(1);
    this.肩左 = 左臂.肩;
    this.肘左 = 左臂.肘;
    this.肩右 = 右臂.肩;
    this.肘右 = 右臂.肘;

    // ====================================================
    // 五、细黑双腿 + 黑白经典帆布板鞋（白底、白鞋头、白鞋带、鞋侧白圆徽）
    // ====================================================
    const 建腿鞋 = (sx: number) => {
      const 腿根 = new THREE.Group();
      腿根.name = sx < 0 ? '光标左腿' : '光标右腿';
      腿根.position.set(sx * 0.145 * k, 胯高, 0);

      const 髋球 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 8, 8), 墨黑材);
      腿根.add(髋球);

      const 大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * k, 0.034 * k, 大腿长, 8), 墨黑材);
      大腿.position.y = -大腿长 * 0.5;
      大腿.castShadow = true;
      腿根.add(大腿);

      const 膝组 = new THREE.Group();
      膝组.name = sx < 0 ? '光标左膝' : '光标右膝';
      膝组.position.y = -大腿长;

      const 膝球 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 8, 8), 墨黑材);
      膝组.add(膝球);

      const 小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.030 * k, 小腿长, 8), 墨黑材);
      小腿.position.y = -小腿长 * 0.5;
      小腿.castShadow = true;
      膝组.add(小腿);

      const 鞋组 = new THREE.Group();
      鞋组.name = sx < 0 ? '光标左帆布鞋' : '光标右帆布鞋';
      const 踝偏 = 0.085 * k;
      鞋组.position.set(0, -小腿长 + 踝偏, 0);

      const 白底后 = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * k, 0.080 * k, 0.044 * k, 14), 瓷白材);
      白底后.position.set(0, 0.022 * k - 踝偏, -0.02 * k);
      const 白底中 = new THREE.Mesh(new THREE.BoxGeometry(0.156 * k, 0.044 * k, 0.16 * k), 瓷白材);
      白底中.position.set(0, 0.022 * k - 踝偏, 0.05 * k);
      const 白底前 = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * k, 0.080 * k, 0.044 * k, 14), 瓷白材);
      白底前.position.set(0, 0.022 * k - 踝偏, 0.13 * k);

      const 黑底条 = new THREE.Mesh(new THREE.BoxGeometry(0.162 * k, 0.010 * k, 0.18 * k), 墨黑材);
      黑底条.position.set(0, 0.046 * k - 踝偏, 0.05 * k);

      const 鞋帮 = new THREE.Mesh(new THREE.BoxGeometry(0.144 * k, 0.092 * k, 0.19 * k), 墨黑材);
      鞋帮.position.set(0, 0.092 * k - 踝偏, 0.025 * k);
      鞋帮.castShadow = true;

      const 鞋后跟 = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * k, 0.072 * k, 0.092 * k, 12), 墨黑材);
      鞋后跟.position.set(0, 0.092 * k - 踝偏, -0.05 * k);

      const 白鞋头 = new THREE.Mesh(new THREE.SphereGeometry(0.075 * k, 14, 10), 瓷白材);
      白鞋头.scale.set(1.0, 0.72, 1.15);
      白鞋头.position.set(0, 0.068 * k - 踝偏, 0.125 * k);

      for (let li = 0; li < 3; li++) {
        const 鞋带 = new THREE.Mesh(new THREE.BoxGeometry(0.088 * k, 0.014 * k, 0.018 * k), 纯白高光材);
        鞋带.position.set(0, (0.128 - li * 0.014) * k - 踝偏, (0.04 + li * 0.032) * k);
        鞋带.rotation.x = 0.25;
        鞋组.add(鞋带);
      }

      const 鞋徽 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 0.012 * k, 12), 纯白高光材);
      鞋徽.rotation.z = Math.PI / 2;
      鞋徽.position.set(sx * 0.073 * k, 0.095 * k - 踝偏, -0.02 * k);

      鞋组.add(白底后, 白底中, 白底前, 黑底条, 鞋帮, 鞋后跟, 白鞋头, 鞋徽);
      膝组.add(鞋组);
      腿根.add(膝组);
      this.躯干.add(腿根);
      return { 腿根, 膝组, 鞋组 };
    };

    const 左腿 = 建腿鞋(-1);
    const 右腿 = 建腿鞋(1);
    this.腿左 = 左腿.腿根;
    this.小腿左 = 左腿.膝组;
    this.鞋左 = 左腿.鞋组;
    this.腿右 = 右腿.腿根;
    this.小腿右 = 右腿.膝组;
    this.鞋右 = 右腿.鞋组;

    // ====================================================
    // 六、非导出特效：前向冲刺破风环 + 眩晕星环 + 全身残影
    // ====================================================
    this.极速风环组 = new THREE.Group();
    this.极速风环组.name = '冲刺破风环';
    this.极速风环组.position.set(0, 胯高 + 0.36 * k, 0.12 * k);
    this.极速风环组.visible = false;
    for (let i = 0; i < 2; i++) {
      const 环 = new THREE.Mesh(
        new THREE.TorusGeometry((0.48 + i * 0.15) * k, 0.015 * k, 6, 24, Math.PI * 1.35),
        冲刺风环材
      );
      环.position.z = -i * 0.28 * k;
      环.rotation.z = i * 1.6;
      this.极速风环组.add(环);
    }
    this.标记非导出特效(this.极速风环组);
    this.躯干.add(this.极速风环组);

    this.眩晕星环 = new THREE.Group();
    this.眩晕星环.position.set(-0.22 * k, 1.24 * k, 0);
    this.眩晕星环.visible = false;
    const 星几 = new THREE.OctahedronGeometry(0.068 * k, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(星几, i % 2 === 0 ? 纯白高光材 : 墨黑材);
      星.position.set(Math.cos(a) * 0.30 * k, 0, Math.sin(a) * 0.30 * k);
      this.眩晕星环.add(星);
    }
    this.标记非导出特效(this.眩晕星环);
    this.光标体枢.add(this.眩晕星环);

    // 8 组全身残影（带光标主体剪影 + 四肢）
    const 影体几 = 轮廓转挤压几何(光标基准轮廓, k, 0.14 * k, 0, 0);
    const 影臂几 = new THREE.CylinderGeometry(0.024 * k, 0.022 * k, 0.34 * k, 5);
    const 影腿几 = new THREE.CylinderGeometry(0.038 * k, 0.034 * k, 大腿长, 5);
    const 影小腿几 = new THREE.CylinderGeometry(0.034 * k, 0.030 * k, 小腿长, 5);
    const 影鞋几 = new THREE.BoxGeometry(0.15 * k, 0.10 * k, 0.26 * k);

    this.全身残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 外组 = new THREE.Group();
      const 影材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf8fafc : 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影躯干 = new THREE.Group();
      外组.add(影躯干);

      const 影上身 = new THREE.Group();
      影上身.position.set(0, 胯高, 0);
      影躯干.add(影上身);

      const 影光标 = new THREE.Mesh(影体几, 影材);
      影光标.position.set(0, 0.18 * k, 0);
      影上身.add(影光标);

      const 建影臂 = (sx: number) => {
        const 肩 = new THREE.Group();
        肩.position.set(sx < 0 ? -0.31 * k : 0.28 * k, (sx < 0 ? 0.36 : 0.25) * k + 0.18 * k, 0);
        const 臂 = new THREE.Mesh(影臂几, 影材);
        臂.position.y = -0.17 * k;
        肩.add(臂);
        影上身.add(肩);
        return 肩;
      };

      const 建影腿 = (sx: number) => {
        const 腿 = new THREE.Group();
        腿.position.set(sx * 0.145 * k, 胯高, 0);
        const 大 = new THREE.Mesh(影腿几, 影材);
        大.position.y = -大腿长 * 0.5;
        腿.add(大);
        const 小 = new THREE.Group();
        小.position.y = -大腿长;
        const 小柱 = new THREE.Mesh(影小腿几, 影材);
        小柱.position.y = -小腿长 * 0.5;
        小.add(小柱);
        const 鞋 = new THREE.Group();
        鞋.position.set(0, -小腿长 + 0.085 * k, 0);
        const 鞋块 = new THREE.Mesh(影鞋几, 影材);
        鞋块.position.set(0, (0.05 - 0.085) * k, 0.04 * k);
        鞋.add(鞋块);
        小.add(鞋);
        腿.add(小);
        影躯干.add(腿);
        return { 腿, 小, 鞋 };
      };

      const 影腿左 = 建影腿(-1);
      const 影腿右 = 建影腿(1);

      外组.visible = false;
      this.模型组.add(外组);
      this.标记非导出特效(外组);

      this.全身残影队列.push({
        mesh: 外组,
        材质: 影材,
        躯干: 影躯干,
        上身旋枢: 影上身,
        肩左: 建影臂(-1),
        肩右: 建影臂(1),
        腿左: 影腿左.腿,
        小腿左: 影腿左.小,
        鞋左: 影腿左.鞋,
        腿右: 影腿右.腿,
        小腿右: 影腿右.小,
        鞋右: 影腿右.鞋,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        生成缩放: new THREE.Vector3(1, 1, 1),
        初始透明度: 0.36,
        存活时间: 999,
        寿命: 0.22,
      });
    }

    // ====================================================
    // 七、尾气挂点与帆布鞋漂移磨地触点
    // ====================================================
    this.尾气挂点 = new THREE.Object3D();
    this.尾气挂点.position.set(0, 胯高 + 0.10 * k, -0.22 * k);
    this.躯干.add(this.尾气挂点);
    this.尾气挂点组 = [this.尾气挂点];

    this.漂移触点组 = [];
    for (const [后缀, 鞋组] of [
      ['spincursor-shoe-l', this.鞋左],
      ['spincursor-shoe-r', this.鞋右],
    ] as const) {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, (0.01 - 0.085) * k, 0.04 * k);
      鞋组.add(触点);
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点: 触点,
        贴地: true,
        宽: 0.13 * k,
        轨色: [0.12, 0.14, 0.18],
        烟色: [0.92, 0.96, 1.0],
        烟起大: 0.62,
        烟终大: 1.75,
        烟频: 32,
        烟浓: 0.36,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 更新动态弓弦(k: number, 弓倍: number, 拉弦距: number) {
    const s = k * 弓倍 * 0.94;
    _弦上点.set(0, 0.68 * s, -0.08 * s);
    _弦下点.set(0, -0.68 * s, -0.08 * s);
    _弦拉点.set(0, 0, -0.08 * s - 拉弦距);

    const 摆放弦段 = (段: THREE.Mesh, 端点: THREE.Vector3) => {
      _弦中点.addVectors(端点, _弦拉点).multiplyScalar(0.5);
      _弦方向.subVectors(端点, _弦拉点);
      const 长 = Math.max(0.01, _弦方向.length());
      _弦方向.divideScalar(长);
      段.position.copy(_弦中点);
      段.quaternion.setFromUnitVectors(_正Y轴, _弦方向);
      段.scale.set(1, 长, 1);
    };

    摆放弦段(this.弓弦上段, _弦上点);
    摆放弦段(this.弓弦下段, _弦下点);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 弓倍 = Number(this.参数.弓箭尺寸) || 1.0;
    const 活力 = Number(this.参数.灵活度) || 1.0;
    const 大腿长 = 0.34 * k;
    const 小腿长 = 0.32 * k;
    const 胯高 = 大腿长 + 小腿长;

    this.模型组.scale.set(1, 1, 1);

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是小喷 = this.当前动作 === '小加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是大喷 = this.当前动作 === '大加速';
    const 加速中 = 是小喷 || 是双喷 || 是大喷;
    const 是急停 = this.当前动作 === '急停';
    const 是眩晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是射箭 = 是捣乱 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;

    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    // 赛场攻击 0.50s，预览台循环 0.65s
    const 射相 = 是射箭 ? (环境 ? Math.min(1, t / 0.50) : (t % 0.65) / 0.65) : 0;
    const 重创 = this.步进重创状态(dt);
    // 禁用普通刀光月牙，改用弓弦冲击环与飞射指针箭风痕
    this.更新攻击轨迹(false, 0, 0, 0xffffff, 0x38bdf8, 1, 0.7, 0);

    const 展示台跑 = !环境 && (加速中 || 是转弯);
    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 侧偏 = 惯性态.有效侧偏 * 0.85;

    const 是倒车态 =
      是倒车 &&
      !是死亡 &&
      !是眩晕 &&
      !是失控 &&
      !是复位 &&
      !是飞天 &&
      !是射箭 &&
      !是急停;
    const 射箭中带跑 = 是射箭 && Math.abs(有效速) > 3.5;
    const 正在跑动 =
      ((Math.abs(有效速) > 0.5 || 加速中 || 是转弯 || 是行走) &&
        !是倒车态 &&
        !是待机 &&
        !是急停 &&
        !是嘲讽 &&
        !是笑话 &&
        !是跳舞 &&
        !是庆祝 &&
        !是眩晕 &&
        !是失控 &&
        !是飞天 &&
        !是复位 &&
        !是死亡 &&
        !是吟唱 &&
        !是射箭) ||
      射箭中带跑;

    const 步频倍 = 是倒车态 ? 0.92 : 是大喷 ? 1.35 : 是双喷 ? 1.20 : 是小喷 ? 1.10 : 1.0;
    const 步态驱动中 = 正在跑动 || 是倒车态;
    const 目标频 = 步态驱动中
      ? Math.max(8.2, Math.min(13.8, 8.2 + (Math.abs(有效速) / 34) * 5.6)) * 步频倍
      : 2.6;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-16 * dt));
    if (步态驱动中) {
      this.步态相位 += dt * this.步频平滑 * (是倒车态 ? -1 : 1);
    }
    const 实际相位 = this.步态相位;
    const 跑势强度 = 步态驱动中 ? Math.min(1, Math.max(0.55, Math.abs(有效速) / 10)) : 0;

    // 1. 黑框白眼白 + 会转眼珠 + 耍帅挑眉表情控制
    this.眨眼倒计时 -= dt;
    if (this.眨眼倒计时 <= 0) {
      this.眨眼余时 = 0.13;
      this.眨眼倒计时 = 1.6 + ((Math.sin(时间 * 2.3) + 1) * 0.5) * 2.3;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 正常眨 = this.眨眼余时 > 0 ? Math.sin((this.眨眼余时 / 0.13) * Math.PI) : 0;

    let 眼皮角 = -0.92; // 默认微带酷感轻眯
    let 盯向X = 侧偏 * 0.028 * k;
    let 盯向Y = 0;
    let 左眉高 = 0;
    let 右眉高 = 0;
    let 左眉斜 = 0.08;
    let 右眉斜 = -0.08;

    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.82) : null;

    if (重创.激活) {
      眼皮角 = 0.12;
      左眉高 = -0.018 * k;
      右眉高 = -0.018 * k;
      左眉斜 = 0.34;
      右眉斜 = -0.34;
    } else if (是死亡 && 亡态) {
      const 闭 = Math.min(1, 亡态.倒 * 1.15);
      眼皮角 = -0.68 + 0.80 * 闭;
      盯向X = 0;
      盯向Y = 0;
      左眉高 = (-0.004 - 0.014 * 闭) * k;
      右眉高 = (0.018 - 0.036 * 闭) * k;
      左眉斜 = -0.10 + 0.44 * 闭;
      右眉斜 = 0.14 - 0.48 * 闭;
    } else if (是射箭 && !重创.激活) {
      // 耍帅精准瞄准：清晰大眼白 + 锐利挑眉 + 眼珠紧盯射向
      if (是普攻) {
        眼皮角 = -0.84;
        盯向X = 0.026 * k;
        盯向Y = 0.009 * k;
        左眉高 = 0.010 * k;
        右眉高 = 0.022 * k;
        左眉斜 = -0.18;
        右眉斜 = 0.18;
      } else {
        眼皮角 = 射相 < 0.34 ? -0.48 : -0.78;
        盯向X = (攻向 !== 0 ? 攻向 : 0.45) * 0.032 * k;
        盯向Y = 0.008 * k;
        左眉高 = -0.008 * k;
        右眉高 = 0.012 * k;
        左眉斜 = -0.22;
        右眉斜 = 0.24;
      }
    } else if (是倒车态) {
      // 倒车：扭头回头看路，眼珠转向后方、耍帅挑眉
      const 倒看侧 = Math.abs(侧偏) > 0.12 ? (侧偏 > 0 ? 1 : -1) : 1;
      眼皮角 = -0.68;
      盯向X = 倒看侧 * 0.032 * k;
      盯向Y = Math.sin(t * 4.2) * 0.008 * k;
      左眉高 = 倒看侧 > 0 ? 0.022 * k : -0.004 * k;
      右眉高 = 倒看侧 < 0 ? 0.022 * k : -0.004 * k;
      左眉斜 = 0.14;
      右眉斜 = 0.14;
    } else if (是眩晕 || 是失控) {
      // 眩晕失控：眼珠子绕着眼白 360° 狂转！
      眼皮角 = -1.18;
      盯向X = Math.cos(t * 14.0) * 0.033 * k;
      盯向Y = Math.sin(t * 14.0) * 0.034 * k;
      左眉高 = Math.sin(t * 10) * 0.016 * k;
      右眉高 = -Math.sin(t * 10) * 0.016 * k;
      左眉斜 = 0.32;
      右眉斜 = -0.32;
    } else if (是嘲讽 || 是庆祝 || 是跳舞 || 是笑话) {
      // 喜欢耍帅：眼珠画圆溜转 + 单边挑眉酷笑
      眼皮角 = -0.52 + Math.sin(t * 6.0) * 0.08;
      盯向X = Math.sin(t * 3.4) * 0.026 * k;
      盯向Y = Math.cos(t * 3.4) * 0.018 * k;
      左眉高 = -0.006 * k;
      右眉高 = (0.024 + Math.sin(t * 4.5) * 0.008) * k;
      左眉斜 = -0.14;
      右眉斜 = 0.18;
    } else if (正在跑动) {
      // 极速奔跑：自信酷眯眼 + 眼珠随入弯和步伐左右灵动扫视
      眼皮角 = 加速中 ? -0.54 : -0.74;
      盯向X = Math.max(-0.034, Math.min(0.034, 侧偏 * 0.028 + Math.sin(t * 3.2) * 0.010)) * k;
      盯向Y = Math.sin(实际相位 * 2) * 0.006 * k;
      左眉高 = 0.006 * k;
      右眉高 = 0.016 * k;
      左眉斜 = -0.16;
      右眉斜 = 0.16;
    } else {
      // 待机：眼珠绕圈打转 + 偶尔斜眼偷瞄镜头 + 耍帅单边挑眉
      const 扫 = t * 2.1;
      眼皮角 = -0.68 + Math.sin(t * 1.4) * 0.12;
      盯向X = (Math.sin(扫) * 0.026 + Math.sin(扫 * 0.5) * 0.008) * k;
      盯向Y = Math.sin(扫 * 2.0) * 0.016 * k;
      左眉高 = -0.004 * k;
      右眉高 = (0.018 + Math.max(0, Math.sin(t * 2.2)) * 0.012) * k;
      左眉斜 = -0.10;
      右眉斜 = 0.14;
    }

    const 终眼皮角 = 眼皮角 + 正常眨 * (0.16 - 眼皮角);
    this.左眼皮.rotation.set(终眼皮角, 0, -0.06);
    this.右眼皮.rotation.set(终眼皮角, 0, 0.06);
    this.左眼枢.scale.set(1, 1, 1);
    this.右眼枢.scale.set(1, 1, 1);

    // 把黑眼珠精准贴在雪白眼白球面上滚动（零穿模零浮空）
    const 贴眼珠 = (瞳枢: THREE.Group, px: number, py: number) => {
      const r2 = Math.min(0.76, (px / (0.084 * k)) ** 2 + (py / (0.094 * k)) ** 2);
      const pz = 0.008 * k + 0.0355 * k * Math.sqrt(1 - r2) + 0.002 * k;
      瞳枢.position.set(px, py, pz);
      瞳枢.rotation.set((-py / k) * 6.5, (px / k) * 6.5, 0);
    };
    贴眼珠(this.左瞳枢, 盯向X, 盯向Y);
    贴眼珠(this.右瞳枢, 盯向X, 盯向Y);

    this.左眉枢.position.y = 0.565 * k + 左眉高;
    this.右眉枢.position.y = 0.575 * k + 右眉高;
    this.左眉枢.rotation.z = 左眉斜;
    this.右眉枢.rotation.z = 右眉斜;

    // 2. 跑动完全不乱转圈！平时与奔跑始终正脸向前，仅在掏弓快射/轻微扭腰时转向
    if (this.当前动作 !== '庆祝') this.庆祝跳相 = 0;
    if (this.当前动作 !== '失控') this.失控转角 = 0;

    // 3. 目标姿态初始化
    let 目躯干X = 0;
    let 目躯干Y = 0;
    let 目躯干Z = 0;
    let 目躯干旋X = 0;
    let 目躯干旋Y = 0;
    let 目躯干旋Z = 0;
    let 目躯干缩X = 1;
    let 目躯干缩Y = 1;
    let 目躯干缩Z = 1;
    let 目上身旋X = 0;
    let 目上身旋Y = 0;
    let 目上身旋Z = 0;
    let 目点头X = 0;
    let 目摆头Z = 0;

    let 目肩左X = -0.06;
    let 目肩左Y = 0.06;
    let 目肩左Z = -0.22;
    let 目肩右X = -0.06;
    let 目肩右Y = -0.06;
    let 目肩右Z = 0.22;
    let 目肘左X = -0.45;
    let 目肘右X = -0.45;

    let 目腿左X = -0.04;
    let 目腿左Y = 0;
    let 目腿左Z = -0.05;
    let 目膝左X = 0.08;
    let 目鞋左X = -0.04;
    let 目鞋左Z = 0.05;

    let 目腿右X = -0.04;
    let 目腿右Y = 0;
    let 目腿右Z = 0.05;
    let 目膝右X = 0.08;
    let 目鞋右X = -0.04;
    let 目鞋右Z = -0.05;

    // 弓箭道具显隐与动画默认关闭
    let 显示手弓 = false;
    let 显搭箭 = false;
    let 显飞箭 = false;
    let 拉弦距 = 0;
    let 弓蓄弯 = 0;

    // 4. 各标准动作姿态计算
    if (是死亡 && 亡态) {
      const 亡 = 亡态;
      const d = 亡.终倒;
      const f = 1 - d;
      目躯干旋X = 0.14 * 亡.蓄 - 1.44 * d;
      目躯干旋Y = 0.12 * d;
      目躯干旋Z = -0.08 * 亡.蓄 + 0.14 * d;
      目躯干Y = (-0.015 * f - 0.05 * 亡.蓄 + 0.16 * d + 0.06 * 亡.弹) * k;
      目躯干缩Y = 0.98 * f + d;
      目躯干缩X = 1.01 * f + d;
      目上身旋X = -0.20 * 亡.蓄 + 0.08 * 亡.弹;
      目上身旋Y = -0.18 * f;
      目摆头Z = -0.06 * f;
      目肩左X = -0.24 * f + 0.20 * d;
      目肩左Z = -0.48 * f - 0.36 * 亡.蓄 - 1.15 * d;
      目肘左X = -1.22 * f - 0.45 * d;
      目肩右X = -0.14 * f + 0.25 * d;
      目肩右Z = 0.28 * f + 0.36 * 亡.蓄 + 1.10 * d;
      目肘右X = -0.62 * f - 0.45 * d;
      目腿左X = -0.20 * f - 0.28 * 亡.蓄 - 0.16 * d;
      目腿左Z = -0.09 * f - 0.22 * d;
      目膝左X = 0.36 * f + 0.52 * 亡.蓄 + 0.26 * d;
      目鞋左X = -0.16 * f + 0.28 * d;
      目腿右X = -0.016 * f - 0.28 * 亡.蓄 - 0.20 * d;
      目腿右Z = 0.09 * f + 0.24 * d;
      目膝右X = 0.152 * f + 0.52 * 亡.蓄 + 0.30 * d;
      目鞋右X = -0.136 * f + 0.32 * d;
    } else if (是吟唱) {
      const 飘 = Math.sin(t * 3.0);
      目躯干Y = (0.08 + 飘 * 0.05) * k;
      目上身旋X = -0.14 + Math.sin(t * 2.4) * 0.05;
      目肩左X = -2.20 + Math.sin(t * 4.2) * 0.18;
      目肩左Z = -0.38;
      目肩右X = -2.20 - Math.sin(t * 4.2) * 0.18;
      目肩右Z = 0.38;
      目肘左X = -0.45;
      目肘右X = -0.45;
      目腿左X = -0.12;
      目膝左X = 0.22;
      目腿右X = -0.12;
      目膝右X = 0.22;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是射箭 && !重创.激活) {
      // 【核心动作：快速从背后掏弓搭箭，拉弦快射指针箭！】
      // 0.00~0.14: 快速从背上抄弓；0.14~0.30: 猛拉弓弦瞄准；0.30~0.72: 啪嗒放箭疾射；0.72~1.00: 干脆收弓回背
      const 拿弓度 = 射相 < 0.14 ? 射相 / 0.14 : 射相 > 0.78 ? Math.max(0, 1 - (射相 - 0.78) / 0.22) : 1;
      const 拉度 =
        射相 < 0.10
          ? 0
          : 射相 < 0.30
            ? Math.sin(((射相 - 0.10) / 0.20) * (Math.PI / 2))
            : 射相 < 0.36
              ? Math.max(0, 1 - (射相 - 0.30) / 0.06)
              : 0;
      const 放箭后余 = 射相 >= 0.30 && 射相 < 0.56 ? Math.sin(((射相 - 0.30) / 0.26) * Math.PI) : 0;
      const 弦震 = 射相 >= 0.30 && 射相 < 0.62 ? Math.sin((射相 - 0.30) * 68) * Math.exp(-(射相 - 0.30) * 14) * 0.055 * k : 0;

      显示手弓 = 射相 >= 0.08 && 射相 <= 0.88;
      显搭箭 = 射相 >= 0.08 && 射相 < 0.30;
      显飞箭 = 射相 >= 0.30 && 射相 <= 0.80;
      拉弦距 = Math.max(-0.04 * k, 拉度 * 0.34 * k * 弓倍 + 弦震);
      弓蓄弯 = 拉度;

      const 瞄准角 = 攻向 === 1 ? 1.24 : 攻向 === -1 ? -1.24 : 0;
      const 射倾 = 是普攻 ? (射箭中带跑 ? -0.10 : -0.12) : 0;
      目上身旋Y = 是普攻 ? 射倾 * 拿弓度 : 瞄准角 * 拿弓度;
      目上身旋X = 是普攻 ? 0.02 * 拉度 : 0.08 * 拉度 - 0.12 * 放箭后余;
      目上身旋Z = 是普攻 ? -0.05 * 拉度 : 0;
      目点头X = 是普攻 ? -0.02 * 拉度 : -0.06 * 拉度 + 0.08 * 放箭后余;
      目摆头Z = 是普攻 ? 0.04 * 拿弓度 : 0;

      // 放箭冲击环
      if (射相 >= 0.29 && 射相 <= 0.50) {
        const rp = (射相 - 0.29) / 0.21;
        this.放箭冲击环.visible = true;
        this.放箭冲击环.scale.setScalar(0.75 + rp * 2.2);
        this.放箭冲击材.opacity = (1 - rp) * 0.88;
      } else {
        this.放箭冲击环.visible = false;
      }

      // 手持弓枢随掏弓 -> 举弓瞄准 -> 放箭后坐平滑过渡
      const 掏弓插值 = Math.min(1, 射相 / 0.16);
      if (是普攻) {
        // 正面微侧耍帅侧拉反曲大弓：弓身摊在体侧与脸眼完全错开，轮廓与👉箭头清晰锐利
        this.手持弓枢.rotation.order = 'YXZ';
        this.手持弓枢.position.set((0.20 + 0.28 * 掏弓插值) * k, 0.43 * k, 0.18 * k);
        this.手持弓枢.rotation.set(-0.24 * 拿弓度, Math.PI / 2, 0);
      } else {
        this.手持弓枢.rotation.order = 'XYZ';
        const 抬高 = 射相 < 0.14 ? 0.66 - 0.14 * 掏弓插值 : 0.52 + 0.04 * 放箭后余;
        const 前伸 = 射相 < 0.14 ? -0.06 + 0.48 * 掏弓插值 : 0.42 - 0.05 * 放箭后余;
        this.手持弓枢.position.set(0.02 * k, 抬高 * k, 前伸 * k);
        this.手持弓枢.rotation.set(0, 0, (攻向 >= 0 ? -0.24 : 0.24) * 拿弓度);
      }
      this.持弓体.scale.set(1, 1 - 弓蓄弯 * 0.045, 1 + 弓蓄弯 * 0.09);

      // 飞射指针箭沿着真正射向疾飞出去
      if (显飞箭) {
        const fp = Math.min(1, (射相 - 0.30) / 0.44);
        const 飞行距 = (0.72 + Math.pow(fp, 0.72) * 4.1) * k;
        if (是普攻) {
          const 仰 = 0.24;
          const 距 = 0.46 * k + Math.pow(fp, 0.72) * 3.8 * k;
          this.飞射箭枢.position.set(
            Math.cos(仰) * 距,
            胯高 + 0.43 * k + Math.sin(仰) * 距,
            0.16 * k
          );
          this.飞射箭枢.rotation.order = 'YXZ';
          this.飞射箭枢.rotation.set(-仰, Math.PI / 2, 0);
        } else {
          const dx = Math.sin(瞄准角);
          const dz = Math.cos(瞄准角);
          this.飞射箭枢.position.set(dx * 飞行距, 胯高 + 0.54 * k + Math.sin(fp * Math.PI) * 0.08 * k, dz * 飞行距);
          this.飞射箭枢.rotation.order = 'XYZ';
          this.飞射箭枢.rotation.set(0, 瞄准角, 0);
        }
        const 尾渐隐 = fp < 0.75 ? 1 : Math.max(0, 1 - (fp - 0.75) / 0.25);
        this.飞射箭枢.scale.setScalar(0.85 + 0.25 * Math.min(1, fp * 4));
        this.飞射箭风材.opacity = 0.78 * 尾渐隐;
        this.飞射箭风痕.scale.set(1, 0.85 + fp * 0.7, 1);
      }

      // 手臂动作：抄弓 -> 撑弓前推 + 拉弦后拽 -> 放箭撒放甩手
      if (射相 < 0.12) {
        // 快手从肩后摸出弓箭
        目肩左X = 0.55;
        目肩左Z = -0.35;
        目肘左X = -1.75;
        目肩右X = -0.65;
        目肩右Z = 0.25;
        目肘右X = -1.65;
      } else if (是普攻) {
        // 右臂向体侧舒展持弓握把，左臂低位拉弦搭箭（完全不遮挡双眼与白脸）
        目肩右X = 0.04 + 放箭后余 * 0.10;
        目肩右Y = -0.18;
        目肩右Z = 1.65;
        目肘右X = -0.95;

        目肩左X = -0.35 - 拉度 * 0.06 + 放箭后余 * 0.18;
        目肩左Y = 0.15;
        目肩左Z = 0.96 - 放箭后余 * 0.45;
        目肘左X = -0.30 * 拉度 - 0.25 * (1 - 放箭后余);
      } else if (攻向 >= 0) {
        // 左攻击：右臂撑弓直推前方，左臂拉弦回拽，放箭瞬间左臂往后潇洒撒放
        目肩右X = -1.52 + 放箭后余 * 0.14;
        目肩右Y = -0.10;
        目肩右Z = 0.06;
        目肘右X = -0.16;

        目肩左X = -1.18 - 拉度 * 0.28 + 放箭后余 * 0.42;
        目肩左Y = 0.28;
        目肩左Z = -0.26 - 放箭后余 * 0.35;
        目肘左X = -1.45 * 拉度 - 0.42 * (1 - 放箭后余);
      } else {
        // 右攻击：左臂撑弓直推，右臂拉弦回拽撒放
        目肩左X = -1.52 + 放箭后余 * 0.14;
        目肩左Y = 0.10;
        目肩左Z = -0.06;
        目肘左X = -0.16;

        目肩右X = -1.18 - 拉度 * 0.28 + 放箭后余 * 0.42;
        目肩右Y = -0.28;
        目肩右Z = 0.26 + 放箭后余 * 0.35;
        目肘右X = -1.45 * 拉度 - 0.42 * (1 - 放箭后余);
      }

      // 下肢：跑动中射箭双腿照常敏捷奔跑，静止时帅气弓步站桩
      if (射箭中带跑) {
        const 腾空波 = Math.pow(Math.abs(Math.sin(实际相位 - 0.14)), 0.78);
        目躯干Y = (-0.045 + 腾空波 * 0.20) * 跑势强度 * k;
        目躯干旋X = 0.08 * 跑势强度;
        目躯干旋Z = -侧偏 * 0.24 + Math.sin(实际相位) * 0.07 * 跑势强度;
        const 算射跑腿 = (单相: number, 符号: number) => {
          const s = Math.sin(单相);
          const c = Math.cos(单相);
          const 摆 = (s * 0.95 - c * 0.26) / 0.985;
          const 大腿角 = 摆 >= 0 ? -(摆 * (1.20 - 0.18 * 摆)) * 1.38 * 跑势强度 - 0.05 : (-摆) * 0.48 * 跑势强度 - 0.05;
          const 折膝期 = Math.pow(Math.max(0, Math.sin(单相 + 0.62)), 0.80) * 1.05;
          const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.30;
          const 蹬期挑起 = 摆 < -0.10 ? Math.pow((-摆 - 0.10) / 0.90, 0.95) * 0.76 : 0;
          const 屈膝 = 0.16 + 折膝期 + 落地缓膝 + 蹬期挑起;
          const 前迈权 = 平滑阶跃(-0.15, 0.42, 摆);
          const 后伸权 = 平滑阶跃(-0.28, -0.88, 摆);
          const 撑权 = Math.max(0, -c) * (1 - 前迈权) * (1 - 后伸权);
          const 脚X_撑平 = Math.max(-0.44, Math.min(-0.04, -(目躯干旋X + 大腿角 + 屈膝) + 0.04));
          const 脚X_基础 = (-0.26 - 0.14 * Math.max(0, 摆)) * 前迈权 + 0.80 * 后伸权;
          return { 大腿角, 屈膝, 脚踝角: 脚X_基础 * (1 - 撑权) + 脚X_撑平 * 撑权, 腿Z: 符号 * 0.07 };
        };
        const 左脚标 = 算射跑腿(实际相位, -1);
        const 右脚标 = 算射跑腿(实际相位 + Math.PI, 1);
        目腿左X = 左脚标.大腿角;
        目腿左Z = 左脚标.腿Z;
        目膝左X = 左脚标.屈膝;
        目鞋左X = 左脚标.脚踝角;
        目腿右X = 右脚标.大腿角;
        目腿右Z = 右脚标.腿Z;
        目膝右X = 右脚标.屈膝;
        目鞋右X = 右脚标.脚踝角;
      } else if (是普攻) {
        // 跳跃射箭滞空姿：双髋外转展开侧影，镜头中清晰可见右腿高抬屈膝与左腿后勾跃起
        const 跃相 = 射相 < 0.08 ? 0 : Math.min(1, (射相 - 0.08) / 0.72);
        const 跳高 = 射相 < 0.08 ? 0 : Math.sin(Math.pow(跃相, 0.78) * Math.PI);
        目躯干Y = (-0.05 * (1 - 跳高) + 跳高 * 0.28) * k;
        目躯干旋Y = 0.08 * 跳高;
        目躯干旋X = -0.04 * 跳高;
        目躯干旋Z = -0.08 * 跳高;

        目腿右X = -0.16 - 0.82 * 跳高;
        目腿右Y = 1.08 * 跳高;
        目腿右Z = 0.14;
        目膝右X = 0.30 + 1.44 * 跳高;
        目鞋右X = 0.22 * 跳高 - 0.10 * (1 - 跳高);
        目鞋右Z = -0.04;

        目腿左X = -0.10 - 0.26 * 跳高;
        目腿左Y = -0.88 * 跳高;
        目腿左Z = -0.14;
        目膝左X = 0.22 + 1.08 * 跳高;
        目鞋左X = 0.28 * 跳高 - 0.08 * (1 - 跳高);
        目鞋左Z = 0.04;
      } else {
        // 弓箭手弓步蓄力站姿（重心下沉扎稳）
        目躯干Y = (-0.09 * 拉度 - 0.03) * k;
        目躯干旋Z = -攻向 * (0.08 * 拉度 - 0.05 * 放箭后余);
        目腿左X = -0.36;
        目腿左Z = -0.14;
        目膝左X = 0.58;
        目鞋左X = -(目腿左X + 目膝左X);
        目腿右X = 0.26;
        目腿右Z = 0.14;
        目膝右X = 0.24;
        目鞋右X = -(目腿右X + 目膝右X);
      }
    } else if (是复位) {
      const 位 = 复相;
      const 撑 = Math.sin(Math.min(1, 位) * Math.PI);
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          目躯干X = -1.15 * (1 - e) * k;
          目躯干Y = Math.sin(p * Math.PI) * 1.15 * k;
        }
        目躯干旋X = (1 - e) * 0.28;
        目躯干旋Y = (1 - e) * 1.5;
        目躯干旋Z = Math.sin(位 * 14) * 0.22;
        const 蹬空 = Math.sin(t * 14 + 1.4);
        目腿左X = -0.48 + 蹬空 * 0.38;
        目膝左X = 0.80 + Math.cos(t * 14 - 1.0) * 0.28;
        目鞋左X = 0.16;
        目腿右X = -0.48 - 蹬空 * 0.38;
        目膝右X = 0.80 + Math.cos(t * 14 + 1.0) * 0.28;
        目鞋右X = 0.16;
      } else if (位 < 0.86) {
        const s = Math.sin(((位 - 0.68) / 0.18) * Math.PI);
        目躯干Y = -0.09 * s * k;
        目上身旋X = 0.32 * s;
        const r = 1 - Math.min(1, (位 - 0.68) / 0.32);
        目腿左X = -0.40 * r;
        目膝左X = 0.72 * r;
        目腿右X = -0.40 * r;
        目膝右X = 0.72 * r;
      } else {
        const r = 1 - (位 - 0.86) / 0.14;
        目躯干Y = Math.sin(r * Math.PI) * 0.06 * k;
      }
      目肩左X = -0.92 * 撑;
      目肩左Z = -0.60 * 撑 - 0.18;
      目肩右X = -0.92 * 撑;
      目肩右Z = 0.60 * 撑 + 0.18;
      目肘左X = -0.85 * 撑 - 0.25;
      目肘右X = -0.85 * 撑 - 0.25;
    } else if (是飞天) {
      目躯干Y = ((环境?.飞行高度 || 0.95) + Math.sin(t * 4.8) * 0.12) * k;
      目躯干旋X = 0.16 + Math.sin(t * 3.8) * 0.07;
      目上身旋X = 0.14;
      目肩左X = -2.05 + Math.sin(t * 12) * 0.45;
      目肩左Z = -0.58;
      目肩右X = -2.05 - Math.sin(t * 12) * 0.45;
      目肩右Z = 0.58;
      目肘左X = -0.48;
      目肘右X = -0.48;
      const 蹬左 = Math.sin(t * 14 - 1.5);
      const 蹬右 = Math.sin(t * 14 + 1.5);
      目腿左X = -0.32 + 蹬左 * 0.54;
      目膝左X = 0.52 + Math.cos(t * 14 - 1.5) * 0.36;
      目鞋左X = 0.28 + 蹬左 * 0.20;
      目腿右X = -0.32 + 蹬右 * 0.54;
      目膝右X = 0.52 + Math.cos(t * 14 + 1.5) * 0.36;
      目鞋右X = 0.28 + 蹬右 * 0.20;
    } else if (是嘲讽) {
      // 喜欢耍帅：挺胸叉腰扭身 + 另一手潇洒比划炫耀，眼神挑眉斜睨
      const 律 = Math.sin(t * 6.0);
      const 蹲弹 = Math.abs(Math.cos(t * 3.0));
      目躯干Y = (-0.025 + 蹲弹 * 0.05) * k;
      目躯干缩Y = 0.97 + 蹲弹 * 0.04;
      目上身旋Y = -0.34 + Math.sin(t * 2.4) * 0.18;
      目上身旋X = -0.06;
      目上身旋Z = 律 * 0.12 * 活力;
      目点头X = 0.04 + Math.sin(t * 6.0) * 0.05;
      目摆头Z = -0.08 - 律 * 0.06;
      目肩左X = -0.28;
      目肩左Z = -0.54;
      目肘左X = -1.24;
      目肩右X = -1.68 + Math.sin(t * 8.5) * 0.18;
      目肩右Z = 0.36 + Math.cos(t * 8.5) * 0.12;
      目肘右X = -0.48 + Math.sin(t * 8.5) * 0.20;
      目腿左X = -0.20;
      目腿左Z = -0.12;
      目膝左X = 0.32;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目腿右X = 0.04;
      目腿右Z = 0.12;
      目膝右X = 0.14;
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是笑话) {
      const 笑跳 = Math.abs(Math.sin(t * 9.0));
      const 摇 = Math.sin(t * 9.0);
      目躯干Y = 笑跳 * 0.075 * k;
      目躯干缩Y = 0.94 + 笑跳 * 0.08;
      目躯干缩X = 1.04 - 笑跳 * 0.04;
      目上身旋Z = 摇 * 0.14;
      目点头X = -0.08 + 笑跳 * 0.14;
      目肩左X = -1.15 + 摇 * 0.28;
      目肩左Z = -0.42;
      目肘左X = -1.05;
      目肩右X = -1.15 - 摇 * 0.28;
      目肩右Z = 0.42;
      目肘右X = -1.05;
      目腿左X = -0.12;
      目膝左X = 0.24;
      目腿右X = -0.12;
      目膝右X = 0.24;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是跳舞) {
      // 节奏明快的活泼摇摆舞步，重心随拍左右踩点弹跳
      const 拍 = Math.sin(t * 7.2);
      const 蹦 = Math.abs(Math.cos(t * 7.2));
      目躯干Y = 蹦 * 0.09 * k;
      目躯干缩Y = 0.95 + 蹦 * 0.07;
      目上身旋Y = 拍 * 0.30;
      目上身旋Z = -拍 * 0.16;
      目摆头Z = 拍 * 0.10;
      目肩左X = -1.45 + 拍 * 0.55;
      目肩左Z = -0.48 - Math.abs(拍) * 0.16;
      目肘左X = -0.85 + 拍 * 0.25;
      目肩右X = -1.45 - 拍 * 0.55;
      目肩右Z = 0.48 + Math.abs(拍) * 0.16;
      目肘右X = -0.85 - 拍 * 0.25;
      目腿左X = 拍 * 0.28;
      目膝左X = Math.max(0.08, -拍 * 0.42 + 0.16);
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目腿右X = -拍 * 0.28;
      目膝右X = Math.max(0.08, 拍 * 0.42 + 0.16);
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是庆祝) {
      // 欢呼雀跃：高高跳起挥拳庆贺（干净利落不乱转圈）
      this.庆祝跳相 += dt * 7.4;
      const s = Math.sin(this.庆祝跳相);
      const 腾空高度 = Math.max(0, s) * 0.46 * k;
      const 落地压 = s < 0 ? s * 0.13 : 0;
      目躯干Y = 腾空高度;
      目躯干缩Y = 1 + 落地压;
      目躯干缩X = 1 - 落地压 * 0.45;
      目躯干缩Z = 1 - 落地压 * 0.45;
      目上身旋Z = Math.cos(this.庆祝跳相 * 0.5) * 0.14;
      目摆头Z = -Math.cos(this.庆祝跳相 * 0.5) * 0.08;
      目肩左X = -2.38 + Math.sin(this.庆祝跳相 * 2) * 0.24;
      目肩左Z = -0.48;
      目肘左X = -0.35;
      目肩右X = -2.38 - Math.sin(this.庆祝跳相 * 2) * 0.24;
      目肩右Z = 0.48;
      目肘右X = -0.35;
      if (腾空高度 > 0.05) {
        目腿左X = -0.36;
        目膝左X = 0.76;
        目鞋左X = 0.18;
        目腿右X = -0.36;
        目膝右X = 0.76;
        目鞋右X = 0.18;
      } else {
        目腿左X = -0.14;
        目膝左X = 0.28;
        目鞋左X = -0.14;
        目腿右X = -0.14;
        目膝右X = 0.28;
        目鞋右X = -0.14;
      }
    } else if (是眩晕) {
      目躯干旋Z = Math.sin(t * 4.5) * 0.24;
      目躯干旋X = Math.cos(t * 3.8) * 0.16;
      目上身旋Z = Math.sin(t * 6.5) * 0.18;
      目肩左X = -0.45;
      目肩左Z = -0.65;
      目肩右X = -0.45;
      目肩右Z = 0.65;
      目腿左X = -0.10;
      目膝左X = 0.20;
      目腿右X = -0.10;
      目膝右X = 0.20;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是失控) {
      this.失控转角 += dt * 13.5;
      目躯干Y = (0.28 + Math.abs(Math.sin(t * 10)) * 0.20) * k;
      目躯干旋Y = this.失控转角;
      目躯干旋Z = Math.sin(t * 14) * 0.36;
      目肩左X = -2.1;
      目肩左Z = -0.78;
      目肩右X = -2.1;
      目肩右Z = 0.78;
      目腿左X = -0.46 + Math.sin(t * 17) * 0.34;
      目膝左X = 0.72;
      目腿右X = -0.46 - Math.sin(t * 17) * 0.34;
      目膝右X = 0.72;
    } else if (是急停) {
      目躯干旋X = -0.24;
      目躯干Y = -0.05 * k;
      目上身旋X = -0.14;
      目肩左X = 0.58;
      目肩左Z = -0.52;
      目肩右X = 0.58;
      目肩右Z = 0.52;
      目肘左X = -0.35;
      目肘右X = -0.35;
      目腿左X = -0.44;
      目膝左X = 0.30;
      目鞋左X = 0.14;
      目腿右X = 0.26;
      目膝右X = 0.38;
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是倒车态) {
      // 专属倒车动作：耍帅回头看路 + 轻快炫酷倒踩步 + 一手叉腰一手甩臂找平衡
      const 倒侧 = Math.abs(侧偏) > 0.12 ? (侧偏 > 0 ? 1 : -1) : 1;
      const 腾空波 = Math.pow(Math.abs(Math.sin(实际相位 - 0.14)), 0.78);
      目躯干Y = (-0.045 + 腾空波 * 0.20) * k * 跑势强度;

      const 算倒车腿 = (单相: number, 符号: number) => {
        const s = Math.sin(单相);
        const c = Math.cos(单相);
        const 摆 = (s * 0.94 + c * 0.26) / 0.98;
        // 步态相位倒走：摆 < 0 腿往后伸出踩地，摆 > 0 屈膝抬腿往回抽收
        const 大腿角 = 摆 < 0 ? (-摆) * 0.86 * 跑势强度 - 0.04 : -摆 * 1.18 * 跑势强度 - 0.04;
        const 抽膝 = Math.pow(Math.max(0, Math.sin(单相 + 0.45)), 0.80) * 0.96 * 跑势强度;
        const 后踩弯 = 摆 < -0.10 ? Math.pow((-摆 - 0.10) / 0.90, 0.95) * 0.48 * 跑势强度 : 0;
        const 屈膝 = 0.18 + 抽膝 + 后踩弯;
        const 撑权 = Math.max(0, -c) * (1 - 平滑阶跃(0.10, 0.60, Math.abs(摆)));
        const 脚X_撑平 = Math.max(-0.42, Math.min(0.12, -(-0.08 + 大腿角 + 屈膝) + 0.04));
        const 脚X_摆 = 摆 < 0 ? 0.36 * (-摆) : -0.32 * 摆;
        const 脚踝角 = 脚X_摆 * (1 - 撑权) + 脚X_撑平 * 撑权;
        const 支撑权 = Math.max(0, Math.min(1, (摆 + 0.28) * 1.4));
        return { 大腿角, 屈膝, 脚踝角, 支撑权, 腿Z: -侧偏 * 0.12 + 符号 * 0.07 };
      };
      const 左标 = 算倒车腿(实际相位, -1);
      const 右标 = 算倒车腿(实际相位 + Math.PI, 1);
      const 左右撑差 = 左标.支撑权 - 右标.支撑权;

      目躯干X = 左右撑差 * 0.08 * k * 跑势强度;
      目躯干旋X = -0.08 * 跑势强度;
      目躯干旋Y = -倒侧 * 0.18 + Math.cos(实际相位) * 0.16 * 跑势强度;
      目躯干旋Z = -侧偏 * 0.22 - 左右撑差 * 0.09 * 跑势强度;

      const 倒弹 = (腾空波 - 0.45) * 0.12 * 跑势强度;
      目躯干缩Y = 1 + 倒弹;
      目躯干缩X = 1 - 倒弹 * 0.5;
      目躯干缩Z = 1 - 倒弹 * 0.5;

      // 潇洒扭身回头看后方路况
      目上身旋Y = 倒侧 * 0.82 + Math.sin(t * 2.2) * 0.10;
      目上身旋X = -0.12 + Math.sin(实际相位 * 2) * 0.05 * 跑势强度;
      目上身旋Z = -倒侧 * 0.10 + 左右撑差 * 0.10 * 跑势强度;
      目点头X = 0.04;
      目摆头Z = 倒侧 * 0.09;

      // 面对镜头那侧手叉腰耍帅，另一手随步伐大幅摆动平衡
      if (倒侧 > 0) {
        目肩左X = -0.30;
        目肩左Z = -0.52;
        目肘左X = -1.24;
        目肩右X = -0.36 - Math.sin(实际相位) * 0.68;
        目肩右Z = 0.36;
        目肘右X = -0.82 - Math.abs(Math.sin(实际相位)) * 0.30;
      } else {
        目肩右X = -0.30;
        目肩右Z = 0.52;
        目肘右X = -1.24;
        目肩左X = -0.36 + Math.sin(实际相位) * 0.68;
        目肩左Z = -0.36;
        目肘左X = -0.82 - Math.abs(Math.sin(实际相位)) * 0.30;
      }

      目腿左X = 左标.大腿角;
      目腿左Z = 左标.腿Z;
      目膝左X = 左标.屈膝;
      目鞋左X = 左标.脚踝角;
      目腿右X = 右标.大腿角;
      目腿右Z = 右标.腿Z;
      目膝右X = 右标.屈膝;
      目鞋右X = 右标.脚踝角;
    } else if (正在跑动) {
      // 活力短跑运动学：大步幅高抬膝 + 后蹬明显折腿甩脚跟 + 身体上下弹跳与左右晃动挤压
      const 腾空波 = Math.pow(Math.abs(Math.sin(实际相位 - 0.14)), 0.76);
      const 滞空高 = (是大喷 ? 0.33 : 是双喷 ? 0.28 : 是小喷 ? 0.24 : Math.min(0.22, 0.16 + (Math.abs(有效速) / 45) * 0.06)) * k * 跑势强度;
      目躯干Y = (-0.06 * 跑势强度) * k + 腾空波 * 滞空高;

      const 骨盆转 = Math.cos(实际相位) * (是大喷 ? 0.18 : 0.22) * 跑势强度;
      const 前摆高 = (是大喷 ? 1.65 : 是双喷 ? 1.58 : 是小喷 ? 1.50 : Math.min(1.46, 1.34 + (Math.abs(有效速) / 45) * 0.12)) * 跑势强度;
      const 后蹬幅 = (是大喷 ? 0.62 : 是双喷 ? 0.56 : 是小喷 ? 0.50 : 0.46) * 跑势强度;
      const 折膝幅 = (是大喷 ? 1.22 : 加速中 ? 1.16 : 1.08) * 跑势强度;
      const 蹬折幅 = (是大喷 ? 0.90 : 加速中 ? 0.84 : 0.74) * 跑势强度;

      const 算自然跑腿 = (单相: number, 符号: number) => {
        const s = Math.sin(单相);
        const c = Math.cos(单相);
        const 摆 = (s * 0.95 - c * 0.26) / 0.985;
        const 大腿角 = 摆 >= 0 ? -(摆 * (1.20 - 0.18 * 摆)) * 前摆高 - 0.05 : (-摆) * 后蹬幅 - 0.05;
        const 折膝期 = Math.pow(Math.max(0, Math.sin(单相 + 0.62)), 0.80) * 折膝幅;
        const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.36 * 跑势强度;
        const 蹬期挑起 = 摆 < -0.10 ? Math.pow((-摆 - 0.10) / 0.90, 0.95) * 蹬折幅 : 0;
        const 屈膝 = 0.18 + 折膝期 + 落地缓膝 + 蹬期挑起;

        const 前迈权 = 平滑阶跃(-0.15, 0.42, 摆);
        const 后伸权 = 平滑阶跃(-0.28, -0.88, 摆);
        const 撑权 = Math.max(0, -c) * (1 - 前迈权) * (1 - 后伸权);
        const 脚X_撑平 = Math.max(-0.46, Math.min(-0.04, -(0.12 + 大腿角 + 屈膝) + 0.05));
        const 脚X_基础 = (-0.28 - 0.16 * Math.max(0, 摆)) * 前迈权 + 0.86 * 后伸权;
        const 脚踝角 = 脚X_基础 * (1 - 撑权) + 脚X_撑平 * 撑权;
        const 支撑权 = Math.max(0, Math.min(1, (-摆 + 0.26) * 1.45));
        const 腿Z = -侧偏 * 0.14 + 符号 * (0.07 + Math.max(0, -大腿角 - 0.28) * 0.12);
        return { 大腿角, 腿Z, 屈膝, 脚踝角, 支撑权 };
      };
      const 左标 = 算自然跑腿(实际相位, -1);
      const 右标 = 算自然跑腿(实际相位 + Math.PI, 1);

      const 左右撑差 = 左标.支撑权 - 右标.支撑权;
      目躯干X = 左右撑差 * 0.10 * k * 跑势强度 + 惯性态.离心甩 * 0.08 * k;
      目躯干旋X = (是行走 ? 0.08 : 是小喷 ? 0.11 : 是双喷 ? 0.13 : 0.15) * 跑势强度;
      目躯干旋Z = -侧偏 * 0.28 - 左右撑差 * 0.12 * 跑势强度;
      目躯干旋Y = 侧偏 * 0.18 + 骨盆转;

      // 落地压扁 + 腾空拉长，弹性呼吸感明显
      const 跑弹缩 = (腾空波 - 0.45) * (是大喷 ? 0.18 : 0.14) * 跑势强度;
      目躯干缩Y = 1 + 跑弹缩;
      目躯干缩X = 1 - 跑弹缩 * 0.55;
      目躯干缩Z = 1 - 跑弹缩 * 0.55 + (是大喷 ? 0.06 : 0);

      // 上身前倾冲刺 + 节拍俯仰抖动 + 肩髋反拧
      const 颠震 = Math.sin(实际相位 * 2 - 0.35) * (是大喷 ? 0.11 : 0.085) * 跑势强度;
      目上身旋X = (是行走 ? 0.20 : 是小喷 ? 0.28 : 是双喷 ? 0.36 : 0.44) * 跑势强度 + 颠震 + Math.max(0, 惯性态.纵拉 * 0.08);
      目上身旋Y = -骨盆转 * 1.30 + 侧偏 * 0.20;
      目上身旋Z = 惯性态.离心甩 * 0.10 + 左右撑差 * 0.14 * 跑势强度;
      目点头X = -(目上身旋X * 0.35) + Math.sin(实际相位 * 2 - 0.5) * 0.10 * 跑势强度;
      目摆头Z = -Math.sin(实际相位) * 0.08 * 跑势强度;

      // 异侧臂腿大步对摆：前摆屈肘收紧，后摆甩开
      const 摆臂幅 = (是行走 ? 0.92 : 是小喷 ? 1.12 : 是双喷 ? 1.26 : 1.40) * 跑势强度;
      const 左臂旋 = Math.sin(实际相位);
      const 右臂旋 = -Math.sin(实际相位);
      目肩左X = 左臂旋 * 摆臂幅 - 0.14;
      目肩左Z = -0.24 - (是大喷 ? 0.15 : 0.07) - Math.abs(侧偏) * 0.10;
      目肘左X = -0.98 - Math.max(0, -左臂旋) * 0.52 + Math.max(0, 左臂旋) * 0.30;

      目肩右X = 右臂旋 * 摆臂幅 - 0.14;
      目肩右Z = 0.24 + (是大喷 ? 0.15 : 0.07) + Math.abs(侧偏) * 0.10;
      目肘右X = -0.98 - Math.max(0, -右臂旋) * 0.52 + Math.max(0, 右臂旋) * 0.30;

      目腿左X = 左标.大腿角;
      目腿左Z = 左标.腿Z;
      目膝左X = 左标.屈膝;
      目鞋左X = 左标.脚踝角;
      目鞋左Z = 0.04 + 侧偏 * 0.08;

      目腿右X = 右标.大腿角;
      目腿右Z = 右标.腿Z;
      目膝右X = 右标.屈膝;
      目鞋右X = 右标.脚踝角;
      目鞋右Z = -0.04 + 侧偏 * 0.08;
    } else {
      // 待机：喜欢耍帅的酷站姿（微侧身单手叉腰、微歪头转眼珠、重心弹性律动）
      const 弹 = Math.abs(Math.sin(t * 2.8));
      const 呼 = Math.sin(t * 2.8);
      const 晃 = Math.sin(t * 1.4);
      目躯干Y = (-0.015 + 弹 * 0.032) * k;
      目躯干缩Y = 0.98 + 弹 * 0.035;
      目躯干缩X = 1.01 - 弹 * 0.018;
      目上身旋Y = -0.18 + 晃 * 0.14 * 活力;
      目上身旋Z = Math.sin(t * 2.0) * 0.06 * 活力;
      目点头X = 呼 * 0.04;
      目摆头Z = -0.06 - 晃 * 0.04;

      目肩左X = -0.24;
      目肩左Z = -0.48;
      目肘左X = -1.22;
      目肩右X = -0.14 + 呼 * 0.10;
      目肩右Z = 0.28 + 弹 * 0.05;
      目肘右X = -0.62 - 弹 * 0.14;

      const 膝弹 = (1 - 弹) * 0.12;
      目腿左X = -0.14 - 膝弹 * 0.5;
      目腿左Z = -0.09;
      目膝左X = 0.24 + 膝弹;
      目鞋左X = -(目腿左X + 目膝左X);
      目腿右X = 0.02 - 膝弹 * 0.3;
      目腿右Z = 0.09;
      目膝右X = 0.08 + 膝弹 * 0.6;
      目鞋右X = -(目腿右X + 目膝右X);
    }

    // 5. 受击重创形变叠加
    if (重创.激活) {
      目躯干X += 重创.推向 * 0.36 * 重创.包络 * k;
      目躯干Y += Math.max(0, 重创.震波) * 0.08 * k;
      目躯干旋Z += -重创.推向 * 0.42 * 重创.包络;
      目躯干缩Y *= 1 - 0.28 * 重创.扁压;
      目躯干缩X *= 1 + 0.22 * 重创.扁压;
      目躯干缩Z *= 1 + 0.22 * 重创.扁压;
      目肩左Z -= 0.48 * 重创.包络;
      目肩右Z += 0.48 * 重创.包络;
    }

    // 6. 指数平滑插值应用姿态（跑动/倒车时保持高响应，完整保留抬腿曲膝与弹跳抖动幅度）
    const 机身率 = 是死亡 ? 18 : 是射箭 || 重创.激活 ? 28 : 步态驱动中 ? 40 : 18;
    const 肢体率 = 是死亡 ? 18 : 是射箭 || 重创.激活 ? 32 : 步态驱动中 ? 48 : 22;
    const f身 = this.姿态态.已初始化 ? 1 - Math.exp(-机身率 * dt) : 1;
    const f肢 = this.姿态态.已初始化 ? 1 - Math.exp(-肢体率 * dt) : 1;
    this.姿态态.已初始化 = true;

    const p = this.姿态态;
    const 混身 = (c: number, tgt: number) => c + (tgt - c) * f身;
    const 混肢 = (c: number, tgt: number) => c + (tgt - c) * f肢;
    p.躯干X = 混身(p.躯干X, 目躯干X);
    p.躯干Y = 混身(p.躯干Y, 目躯干Y);
    p.躯干Z = 混身(p.躯干Z, 目躯干Z);
    p.躯干旋X = 混身(p.躯干旋X, 目躯干旋X);
    p.躯干旋Y = 混身(p.躯干旋Y, 目躯干旋Y);
    p.躯干旋Z = 混身(p.躯干旋Z, 目躯干旋Z);
    p.躯干缩X = 混身(p.躯干缩X, 目躯干缩X);
    p.躯干缩Y = 混身(p.躯干缩Y, 目躯干缩Y);
    p.躯干缩Z = 混身(p.躯干缩Z, 目躯干缩Z);
    p.上身旋X = 混身(p.上身旋X, 目上身旋X);
    p.上身旋Z = 混身(p.上身旋Z, 目上身旋Z);
    p.光标点头X = 混身(p.光标点头X, 目点头X);
    p.光标摆头Z = 混身(p.光标摆头Z, 目摆头Z);
    p.肩左X = 混肢(p.肩左X, 目肩左X);
    p.肩左Y = 混肢(p.肩左Y, 目肩左Y);
    p.肩左Z = 混肢(p.肩左Z, 目肩左Z);
    p.肩右X = 混肢(p.肩右X, 目肩右X);
    p.肩右Y = 混肢(p.肩右Y, 目肩右Y);
    p.肩右Z = 混肢(p.肩右Z, 目肩右Z);
    p.肘左X = 混肢(p.肘左X, 目肘左X);
    p.肘右X = 混肢(p.肘右X, 目肘右X);
    p.腿左X = 混肢(p.腿左X, 目腿左X);
    p.腿左Y = 混肢(p.腿左Y, 目腿左Y);
    p.腿左Z = 混肢(p.腿左Z, 目腿左Z);
    p.膝左X = 混肢(p.膝左X, 目膝左X);
    p.鞋左X = 混肢(p.鞋左X, 目鞋左X);
    p.鞋左Z = 混肢(p.鞋左Z, 目鞋左Z);
    p.腿右X = 混肢(p.腿右X, 目腿右X);
    p.腿右Y = 混肢(p.腿右Y, 目腿右Y);
    p.腿右Z = 混肢(p.腿右Z, 目腿右Z);
    p.膝右X = 混肢(p.膝右X, 目膝右X);
    p.鞋右X = 混肢(p.鞋右X, 目鞋右X);
    p.鞋右Z = 混肢(p.鞋右Z, 目鞋右Z);

    const 转向率 = 是射箭 ? 28 : 步态驱动中 ? 26 : 14;
    this.上身朝向角 += (目上身旋Y - this.上身朝向角) * (1 - Math.exp(-转向率 * dt));

    // 7. 同步各骨骼节点与背负/手持弓箭切换
    this.躯干.position.set(p.躯干X, p.躯干Y, p.躯干Z);
    this.躯干.rotation.set(p.躯干旋X, p.躯干旋Y, p.躯干旋Z);
    this.躯干.scale.set(p.躯干缩X, p.躯干缩Y, p.躯干缩Z);

    this.上身旋枢.rotation.set(p.上身旋X, this.上身朝向角, p.上身旋Z);
    this.光标体枢.rotation.set(p.光标点头X, 0, p.光标摆头Z);

    this.背负弓箭枢.rotation.set(
      步态驱动中 ? Math.sin(实际相位 * 2 - 0.3) * 0.11 : 0,
      0,
      步态驱动中 ? Math.cos(实际相位) * 0.08 : 0
    );
    this.背弓组.visible = !显示手弓;
    this.背箭组.visible = !显示手弓;

    this.手持弓枢.visible = 显示手弓;
    this.搭弦箭外枢.visible = 显搭箭;
    if (显示手弓) {
      this.更新动态弓弦(k, 弓倍, 拉弦距);
      const 箭缩 = 是普攻 ? 0.74 : 1.0;
      const 箭基准Z = 是普攻 ? 0.31 * k * 弓倍 : 0.44 * k * 弓倍;
      this.搭弦箭外枢.scale.setScalar(箭缩);
      this.搭弦箭外枢.position.set(0, 0, 箭基准Z - 拉弦距);
    } else {
      this.放箭冲击环.visible = false;
    }
    this.飞射箭枢.visible = 显飞箭;

    this.肩左.rotation.set(p.肩左X, p.肩左Y, p.肩左Z);
    this.肩右.rotation.set(p.肩右X, p.肩右Y, p.肩右Z);
    this.肘左.rotation.x = p.肘左X;
    this.肘右.rotation.x = p.肘右X;

    this.腿左.rotation.set(p.腿左X, p.腿左Y, p.腿左Z);
    this.小腿左.rotation.set(p.膝左X, 0, 0);
    this.鞋左.rotation.set(p.鞋左X, 0, p.鞋左Z);

    this.腿右.rotation.set(p.腿右X, p.腿右Y, p.腿右Z);
    this.小腿右.rotation.set(p.膝右X, 0, 0);
    this.鞋右.rotation.set(p.鞋右X, 0, p.鞋右Z);

    // 8. 冲刺破风环与眩晕星环更新
    const 显风环 = (是双喷 || 是大喷) && !是死亡;
    this.极速风环组.visible = 显风环;
    if (显风环) {
      this.极速风环组.rotation.z = t * (是大喷 ? 16 : 11);
      const 风尺 = 是大喷 ? 1.16 : 0.94;
      this.极速风环组.scale.setScalar(风尺 + Math.sin(t * 22) * 0.05);
    }

    this.眩晕星环.visible = 是眩晕;
    if (是眩晕) {
      this.眩晕星环.rotation.y = t * 6.0;
    }

    // 9. 全身残影更新（加速或高速奔跑时拖尾）
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.全身残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1 - 进度, 1.45);
        g.世界坐标.addScaledVector(g.后移方向, (Math.abs(有效速) < 8 ? 8.5 : 3.2) * dt);
        _临时向量2.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量2);
        g.mesh.position.copy(_临时向量2);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        const 缩 = 1 - 进度 * 0.12;
        g.mesh.scale.set(g.生成缩放.x * 缩, g.生成缩放.y * 缩, g.生成缩放.z * 缩);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    if ((加速中 || Math.abs(有效速) > 25) && !是死亡) {
      this.全身残影计时 += dt;
      const 间隔 = 是大喷 ? 0.025 : 是双喷 ? 0.034 : 0.046;
      if (this.全身残影计时 >= 间隔) {
        this.全身残影计时 = 0;
        const 槽 =
          this.全身残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.全身残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        槽.躯干.position.copy(this.躯干.position);
        槽.躯干.rotation.copy(this.躯干.rotation);
        槽.躯干.scale.copy(this.躯干.scale);
        槽.上身旋枢.rotation.copy(this.上身旋枢.rotation);
        槽.肩左.rotation.copy(this.肩左.rotation);
        槽.肩右.rotation.copy(this.肩右.rotation);
        槽.腿左.quaternion.copy(this.腿左.quaternion);
        槽.小腿左.rotation.copy(this.小腿左.rotation);
        槽.鞋左.rotation.copy(this.鞋左.rotation);
        槽.腿右.quaternion.copy(this.腿右.quaternion);
        槽.小腿右.rotation.copy(this.小腿右.rotation);
        槽.鞋右.rotation.copy(this.鞋右.rotation);

        this.模型组.getWorldPosition(槽.世界坐标);
        槽.世界坐标.addScaledVector(_临时向量, 0.20);
        槽.世界四元数.copy(_临时模型四元数);
        槽.后移方向.copy(_临时向量);
        槽.生成缩放.set(1, 1, 1);
        槽.材质.color.setHex(是大喷 ? 0x38bdf8 : 0xf8fafc);
        槽.初始透明度 = 是大喷 ? 0.44 : 是双喷 ? 0.34 : 0.26;
        槽.存活时间 = 0;
        槽.寿命 = 是大喷 ? 0.24 : 0.20;
      }
    }

    // 10. 漂移触地开关
    const 接地 = !是否离地(环境, 是飞天, 是复位飞, 是死亡);
    for (let i = 0; i < this.漂移触点组.length; i++) {
      this.漂移触点组[i].贴地 = 接地;
    }
  }
}

function 是否离地(环境: 受力补偿环境 | undefined, 是飞天: boolean, 是复位飞: boolean, 是死亡: boolean): boolean {
  return !!环境?.是否腾空 || 是飞天 || 是复位飞 || 是死亡;
}
