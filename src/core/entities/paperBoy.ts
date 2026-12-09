import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
  获取局部地面高度,
} from '../entityShared.ts';
import { 创建圆角方体几何, 创建弯管几何, 居中挤出 } from './jungleSculptHelpers.ts';

function 创建回字纹镶边纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 深藏蓝底色
  ctx.fillStyle = '#0d1b38';
  ctx.fillRect(0, 0, 256, 64);

  // 上下青碧细边
  ctx.fillStyle = '#14b8a6';
  ctx.fillRect(0, 4, 256, 5);
  ctx.fillRect(0, 55, 256, 5);

  ctx.fillStyle = '#0a1429';
  ctx.fillRect(0, 9, 256, 4);
  ctx.fillRect(0, 51, 256, 4);

  // 重复四组中式传统金黄回字纹
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  const 单元宽 = 64;
  for (let i = 0; i < 4; i++) {
    const ox = i * 单元宽;
    // 左半顺时针回纹
    ctx.beginPath();
    ctx.moveTo(ox + 6, 46);
    ctx.lineTo(ox + 6, 18);
    ctx.lineTo(ox + 30, 18);
    ctx.lineTo(ox + 30, 38);
    ctx.lineTo(ox + 15, 38);
    ctx.lineTo(ox + 15, 26);
    ctx.lineTo(ox + 22, 26);
    ctx.stroke();

    // 右半反向对称回纹
    ctx.beginPath();
    ctx.moveTo(ox + 58, 18);
    ctx.lineTo(ox + 58, 46);
    ctx.lineTo(ox + 34, 46);
    ctx.lineTo(ox + 34, 26);
    ctx.lineTo(ox + 49, 26);
    ctx.lineTo(ox + 49, 38);
    ctx.lineTo(ox + 42, 38);
    ctx.stroke();
  }

  // 轻微纸面纤维杂点
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 160; i++) {
    ctx.fillRect((i * 37) % 256, (i * 19) % 64, 2, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 创建蓝绸折纸纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1e3f8f');
  grad.addColorStop(0.5, '#173173');
  grad.addColorStop(1, '#102354');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 绸面经纬细丝
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }

  // 纸糊折痕与泛白磨痕（贴合民俗纸扎大襟褂质感）
  ctx.strokeStyle = 'rgba(219, 234, 254, 0.14)';
  ctx.lineWidth = 1.6;
  const 折痕 = [
    [18, 22, 128, 88],
    [128, 88, 238, 34],
    [40, 140, 134, 178],
    [134, 178, 226, 148],
    [126, 0, 130, 256],
    [12, 210, 96, 184],
  ];
  for (const [x1, y1, x2, y2] of 折痕) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // 暗影折印
  ctx.strokeStyle = 'rgba(6, 12, 32, 0.24)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(132, 0);
  ctx.lineTo(136, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 创建纸扎脸皮纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 惨白带冷粉蜡纸底色
  ctx.fillStyle = '#f8dde2';
  ctx.fillRect(0, 0, 256, 256);

  // 两颊与下巴诡异死板涂粉红晕（带不均匀纸糊感）
  const 腮L = ctx.createRadialGradient(84, 152, 8, 84, 152, 54);
  腮L.addColorStop(0, 'rgba(226, 126, 154, 0.56)');
  腮L.addColorStop(1, 'rgba(226, 126, 154, 0)');
  ctx.fillStyle = 腮L;
  ctx.fillRect(0, 0, 256, 256);

  const 腮R = ctx.createRadialGradient(172, 152, 8, 172, 152, 54);
  腮R.addColorStop(0, 'rgba(226, 126, 154, 0.56)');
  腮R.addColorStop(1, 'rgba(226, 126, 154, 0)');
  ctx.fillStyle = 腮R;
  ctx.fillRect(0, 0, 256, 256);

  const 下巴晕 = ctx.createRadialGradient(128, 214, 10, 128, 214, 48);
  下巴晕.addColorStop(0, 'rgba(218, 114, 146, 0.42)');
  下巴晕.addColorStop(1, 'rgba(218, 114, 146, 0)');
  ctx.fillStyle = 下巴晕;
  ctx.fillRect(0, 0, 256, 256);

  // 纸浆微小杂点
  ctx.fillStyle = 'rgba(130, 88, 98, 0.06)';
  for (let i = 0; i < 320; i++) {
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function 创建黑皱纸纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#14151a';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.5;
  for (let x = 4; x < 128; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ((x % 2) * 4 - 2), 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 造立体纸手(方向: 1 | -1, 缩放 = 1, 材质: THREE.Material): THREE.Group {
  const 手组 = new THREE.Group();

  // 圆润手腕与略呈弓形的白纸手掌
  const 腕节 = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.026 * 缩放, 0.024 * 缩放, 6, 12),
    材质
  );
  腕节.scale.set(1.18, 1.0, 0.62);
  腕节.position.set(0, -0.010 * 缩放, 0);
  手组.add(腕节);

  const 掌体 = new THREE.Mesh(
    创建圆角方体几何(0.088 * 缩放, 0.092 * 缩放, 0.026 * 缩放, 0.014 * 缩放, 5, 3),
    材质
  );
  掌体.position.set(0, -0.056 * 缩放, 0);
  掌体.castShadow = true;
  手组.add(掌体);

  // 五根僵硬微张的立体纸指（圆润胶囊指节）
  const 指参数: Array<[number, number, number, number, number]> = [
    [0.048, -0.048, 0.011, 0.050, 0.56],
    [0.032, -0.100, 0.010, 0.072, 0.16],
    [0.010, -0.106, 0.010, 0.078, 0.02],
    [-0.014, -0.102, 0.0095, 0.072, -0.10],
    [-0.036, -0.092, 0.009, 0.058, -0.24],
  ];
  for (const [fx, fy, r, len, ang] of 指参数) {
    const 指 = new THREE.Mesh(
      new THREE.CapsuleGeometry(r * 缩放, len * 缩放, 5, 10),
      材质
    );
    指.scale.set(1.0, 1.0, 0.74);
    const rotZ = 方向 * ang;
    指.rotation.z = rotZ;
    指.position.set(
      方向 * fx * 缩放 + Math.sin(rotZ) * len * 0.45 * 缩放,
      (fy - Math.cos(rotZ) * len * 0.34) * 缩放,
      0.002 * 缩放
    );
    指.castShadow = true;
    手组.add(指);
  }

  return 手组;
}

function 创建立体纸耳几何(缩放 = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.115 * 缩放);
  s.quadraticCurveTo(0.105 * 缩放, 0.132 * 缩放, 0.115 * 缩放, 0.02 * 缩放);
  s.quadraticCurveTo(0.095 * 缩放, -0.048 * 缩放, 0.072 * 缩放, -0.076 * 缩放);
  s.quadraticCurveTo(0.080 * 缩放, -0.132 * 缩放, 0.024 * 缩放, -0.132 * 缩放);
  s.lineTo(0, -0.095 * 缩放);
  s.closePath();

  const geo = 居中挤出(s, 0.014 * 缩放, 0.008 * 缩放, 0.007 * 缩放, 3, 14);
  geo.translate(0.054 * 缩放, -0.006 * 缩放, 0);
  geo.computeVertexNormals();
  return geo;
}

interface 纸人残影槽 {
  组: THREE.Group;
  袍材: THREE.MeshBasicMaterial;
  头材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  总缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  存活时间: number;
  寿命: number;
}

interface 幽火点 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  相位: number;
  半径: number;
  高偏: number;
  速率: number;
}

interface 音符粒 {
  组: THREE.Group;
  材质列表: THREE.MeshBasicMaterial[];
  相位: number;
  道偏X: number;
  道偏Y: number;
  速: number;
  旋速: number;
}

interface 音浪圈 {
  环: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  相位: number;
}

const _临时位 = new THREE.Vector3();
const _临时旋 = new THREE.Quaternion();
const _临时后 = new THREE.Vector3();
const _临时尺 = new THREE.Vector3();

export class 纸札弟模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 浮身枢!: THREE.Group;
  private 躯干枢!: THREE.Group;
  private 上身枢!: THREE.Group;
  private 颈枢!: THREE.Group;
  private 头枢!: THREE.Group;

  private 左目瞳枢!: THREE.Group;
  private 右目瞳枢!: THREE.Group;
  private 左上睑!: THREE.Mesh;
  private 右上睑!: THREE.Mesh;
  private 左眉枢!: THREE.Group;
  private 右眉枢!: THREE.Group;
  private 口缝框!: THREE.Mesh;
  private 下唇瓣!: THREE.Mesh;

  private 左臂枢!: THREE.Group;
  private 左肘枢!: THREE.Group;
  private 左手枢!: THREE.Group;
  private 右臂枢!: THREE.Group;
  private 右肘枢!: THREE.Group;
  private 右手枢!: THREE.Group;

  private 左腿枢!: THREE.Group;
  private 左膝枢!: THREE.Group;
  private 右腿枢!: THREE.Group;
  private 右膝枢!: THREE.Group;

  private 眩晕符环!: THREE.Group;
  private 幽火群: 幽火点[] = [];
  private 唢呐枢!: THREE.Group;
  private 唢呐碗枢!: THREE.Group;
  private 唢呐网格们: THREE.Mesh[] = [];
  private 唢呐穗枢!: THREE.Group;
  private 音符池: 音符粒[] = [];
  private 音浪池: 音浪圈[] = [];
  private 残影队列: 纸人残影槽[] = [];
  private 残影喷发计时 = 0;

  private 惯性 = new 角色惯性器();
  private 眨眼倒计时 = 2.6;
  private 眨眼余时 = 0;
  private 扭头脉冲计时 = 2.1;
  private 目标怪异扭头 = 0;
  private 目标怪异歪头 = 0;
  private 当前扭头 = 0;
  private 当前歪头 = 0;
  private 庆祝自转角 = 0;

  constructor() {
    super(
      'paperboy',
      '纸札弟',
      '糊着白纸画红嘴的大蓝褂子纸扎小人，死睁着眼皮笑肉不笑，双脚不沾地飘着往前走'
    );
    this.参数 = {
      体格大小: 1.0,
      悬浮高度: 1.0,
      歪头狠度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '个头大小', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
      { 键: '悬浮高度', 名称: '飘多高', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '歪头狠度', 名称: '歪头狠度', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;

    const 回字纹 = 创建回字纹镶边纹理();
    const 蓝绸纹 = 创建蓝绸折纸纹理();
    const 纸脸纹 = 创建纸扎脸皮纹理();
    const 黑皱纹 = 创建黑皱纸纹理();

    // 各部位质感材料
    const 纸脸材 = new THREE.MeshStandardMaterial({
      color: 纸脸纹 ? 0xffffff : 0xf7dce0,
      ...(纸脸纹 ? { map: 纸脸纹 } : {}),
      roughness: 0.44,
      metalness: 0.04,
    });
    const 白纸板材 = new THREE.MeshStandardMaterial({
      color: 0xf4eff1,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const 蓝绸褂材 = new THREE.MeshStandardMaterial({
      color: 蓝绸纹 ? 0xffffff : 0x1a3880,
      ...(蓝绸纹 ? { map: 蓝绸纹 } : {}),
      roughness: 0.34,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });
    const 袍内暗材 = new THREE.MeshStandardMaterial({
      color: 0x0b142d,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const 镶边材 = new THREE.MeshStandardMaterial({
      color: 回字纹 ? 0xffffff : 0xd97706,
      ...(回字纹 ? { map: 回字纹 } : {}),
      roughness: 0.42,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const 黑皱发材 = new THREE.MeshStandardMaterial({
      color: 黑皱纹 ? 0xffffff : 0x14151a,
      ...(黑皱纹 ? { map: 黑皱纹 } : {}),
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const 黑纸裤材 = new THREE.MeshStandardMaterial({
      color: 0x121318,
      roughness: 0.82,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const 黑纸鞋材 = new THREE.MeshStandardMaterial({
      color: 0x0c0d11,
      roughness: 0.62,
      metalness: 0.08,
    });
    const 竹架材 = new THREE.MeshStandardMaterial({
      color: 0xd9be8a,
      roughness: 0.88,
    });
    const 瓷白眼材 = new THREE.MeshStandardMaterial({
      color: 0xfcf9fc,
      roughness: 0.14,
      metalness: 0.05,
    });
    const 漆黑眼线材 = new THREE.MeshBasicMaterial({ color: 0x0c0b0e });
    const 黑瞳仁材 = new THREE.MeshBasicMaterial({ color: 0x09070a });
    const 眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 朱红唇材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.28,
      metalness: 0.06,
    });
    const 口缝暗材 = new THREE.MeshBasicMaterial({ color: 0x28040b });

    this.总枢 = new THREE.Group();
    this.总枢.name = '纸札弟总枢';
    this.模型组.add(this.总枢);

    this.浮身枢 = new THREE.Group();
    this.浮身枢.name = '浮身枢';
    this.浮身枢.position.y = 0.28 * k;
    this.总枢.add(this.浮身枢);

    this.躯干枢 = new THREE.Group();
    this.躯干枢.name = '躯干枢';
    this.浮身枢.add(this.躯干枢);

    // ====================================================
    // 一、悬空黑纸裤腿与尖头小黑纸鞋（y_local 0.00 ~ 0.88）
    // ====================================================
    const 造腿 = (sx: number, 名前缀: string) => {
      const 腿枢 = new THREE.Group();
      腿枢.name = `${名前缀}腿枢`;
      腿枢.position.set(sx * 0.138 * k, 0.88 * k, 0);

      // 黑色丝滑阔腿裤大腿段
      const 大腿剖面 = [
        new THREE.Vector2(0.092 * k, 0.02 * k),
        new THREE.Vector2(0.108 * k, -0.08 * k),
        new THREE.Vector2(0.116 * k, -0.24 * k),
        new THREE.Vector2(0.124 * k, -0.42 * k),
      ];
      const 大腿筒 = new THREE.Mesh(new THREE.LatheGeometry(大腿剖面, 20), 黑纸裤材);
      大腿筒.castShadow = true;
      腿枢.add(大腿筒);

      const 膝枢 = new THREE.Group();
      膝枢.name = `${名前缀}膝枢`;
      膝枢.position.y = -0.40 * k;
      腿枢.add(膝枢);

      // 空心阔裤管下摆（能看到里面露出一截白纸脚脖子）
      const 小腿剖面 = [
        new THREE.Vector2(0.114 * k, 0.02 * k),
        new THREE.Vector2(0.124 * k, -0.14 * k),
        new THREE.Vector2(0.136 * k, -0.32 * k),
        new THREE.Vector2(0.144 * k, -0.41 * k),
      ];
      const 小腿筒 = new THREE.Mesh(new THREE.LatheGeometry(小腿剖面, 20), 黑纸裤材);
      小腿筒.castShadow = true;
      膝枢.add(小腿筒);

      // 裤管内黑封底防透顶
      const 裤封底 = new THREE.Mesh(new THREE.CircleGeometry(0.118 * k, 18), 袍内暗材);
      裤封底.rotation.x = Math.PI / 2;
      裤封底.position.y = -0.14 * k;
      膝枢.add(裤封底);

      // 一小截露出的白纸脚脖子
      const 白踝 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * k, 0.058 * k, 0.11 * k, 16), 白纸板材);
      白踝.position.y = -0.41 * k;
      膝枢.add(白踝);

      // 圆润中式黑布鞋（鞋底严格停在 y = -0.48 * k，即浮身枢局部 y = 0.00）
      const 鞋组 = new THREE.Group();
      鞋组.name = `${名前缀}纸鞋`;
      鞋组.position.set(0, -0.48 * k, 0.03 * k);

      const 鞋帮 = new THREE.Mesh(
        创建圆角方体几何(0.128 * k, 0.092 * k, 0.21 * k, 0.038 * k, 6, 3),
        黑纸鞋材
      );
      鞋帮.position.set(0, 0.046 * k, -0.01 * k);
      鞋帮.castShadow = true;
      鞋组.add(鞋帮);

      const 鞋头 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 18, 12), 黑纸鞋材);
      鞋头.scale.set(0.95, 0.68, 1.52);
      鞋头.position.set(0, 0.042 * k, 0.112 * k);
      鞋头.castShadow = true;
      鞋组.add(鞋头);

      const 翘尖 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 14, 10), 黑纸鞋材);
      翘尖.scale.set(0.92, 0.72, 1.32);
      翘尖.position.set(0, 0.044 * k, 0.186 * k);
      鞋组.add(翘尖);

      膝枢.add(鞋组);
      this.躯干枢.add(腿枢);
      return { 腿枢, 膝枢 };
    };

    const 左腿对 = 造腿(1, '左');
    const 右腿对 = 造腿(-1, '右');
    this.左腿枢 = 左腿对.腿枢;
    this.左膝枢 = 左腿对.膝枢;
    this.右腿枢 = 右腿对.腿枢;
    this.右膝枢 = 右腿对.膝枢;

    // ====================================================
    // 二、蓝绸连肩大襟褂与回字纹镶边（上身枢 y_local 0.90）
    // ====================================================
    this.上身枢 = new THREE.Group();
    this.上身枢.name = '上身枢';
    this.上身枢.position.y = 0.90 * k;
    this.躯干枢.add(this.上身枢);

    // 褂身主纸袍：平滑圆润溜肩大襟袍，底下中空露竹骨交叉架
    const 袍剖面 = [
      new THREE.Vector2(0.352 * k, -0.07 * k),
      new THREE.Vector2(0.340 * k, 0.04 * k),
      new THREE.Vector2(0.322 * k, 0.22 * k),
      new THREE.Vector2(0.304 * k, 0.42 * k),
      new THREE.Vector2(0.292 * k, 0.58 * k),
      new THREE.Vector2(0.278 * k, 0.69 * k),
      new THREE.Vector2(0.228 * k, 0.77 * k),
      new THREE.Vector2(0.165 * k, 0.83 * k),
    ];
    const 袍体几 = new THREE.LatheGeometry(袍剖面, 32);
    const 袍pos = 袍体几.attributes.position;
    for (let i = 0; i < 袍pos.count; i++) {
      const vx = 袍pos.getX(i);
      const vy = 袍pos.getY(i);
      const vz = 袍pos.getZ(i);
      const 高度比 = Math.max(0, Math.min(1, (vy + 0.07 * k) / (0.90 * k)));
      const 折皱 = Math.sin(Math.atan2(vz, vx) * 5 + 高度比 * 3.5) * 0.008 * k * (1 - 高度比 * 0.7);
      袍pos.setX(i, vx * 1.03 + 折皱);
      袍pos.setZ(i, vz * 0.78 + 折皱 * 0.6);
    }
    袍体几.computeVertexNormals();

    const 蓝绸褂 = new THREE.Mesh(袍体几, 蓝绸褂材);
    蓝绸褂.castShadow = true;
    this.上身枢.add(蓝绸褂);

    // 褂子内部竹架交叉支撑 + 暗内衬
    const 内暗面 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.32 * k, 0.74 * k, 20, 1, true), 袍内暗材);
    内暗面.scale.set(1.0, 1.0, 0.75);
    内暗面.position.y = 0.34 * k;
    this.上身枢.add(内暗面);

    const 竹撑 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.58 * k, 12), 竹架材);
    竹撑.rotation.z = Math.PI / 2;
    竹撑.position.set(0, 0.08 * k, 0);
    const 竹撑2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.42 * k, 12), 竹架材);
    竹撑2.rotation.x = Math.PI / 2;
    竹撑2.position.set(0, 0.08 * k, 0);
    this.上身枢.add(竹撑, 竹撑2);

    // 下摆金青回字纹镶边
    const 下摆纹 = 回字纹 ? 回字纹.clone() : null;
    if (下摆纹) {
      下摆纹.repeat.set(5, 1);
      下摆纹.needsUpdate = true;
    }
    const 下摆材 = 下摆纹
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 下摆纹, roughness: 0.42, metalness: 0.18, side: THREE.DoubleSide })
      : 镶边材;
    const 下摆镶边 = new THREE.Mesh(new THREE.CylinderGeometry(0.342 * k, 0.356 * k, 0.105 * k, 28, 1, true), 下摆材);
    下摆镶边.scale.set(1.035, 1.0, 0.785);
    下摆镶边.position.y = -0.02 * k;
    this.上身枢.add(下摆镶边);

    // 右衽斜襟曲面褶线（贴合弧面袍身）
    const 襟竖片 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.036 * k, 0.02 * k, 0.272 * k),
          new THREE.Vector3(0.036 * k, 0.34 * k, 0.244 * k),
          new THREE.Vector3(0.032 * k, 0.68 * k, 0.218 * k),
        ],
        0.010 * k,
        0.009 * k,
        14,
        8
      ),
      蓝绸褂材
    );
    this.上身枢.add(襟竖片);

    // 胸前三道圆润中式回字纹盘扣
    const 扣纹 = 回字纹 ? 回字纹.clone() : null;
    if (扣纹) {
      扣纹.repeat.set(1, 1);
      扣纹.needsUpdate = true;
    }
    const 横扣材 = 扣纹
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 扣纹, roughness: 0.40, metalness: 0.20 })
      : 镶边材;
    for (const [ky, kz] of [
      [0.58, 0.228],
      [0.32, 0.244],
      [0.10, 0.262],
    ]) {
      const 扣块 = new THREE.Mesh(
        创建圆角方体几何(0.136 * k, 0.068 * k, 0.028 * k, 0.022 * k, 5, 3),
        横扣材
      );
      扣块.position.set(0.008 * k, ky * k, kz * k);
      扣块.rotation.x = -0.10;
      this.上身枢.add(扣块);

      for (const sx of [-1, 1]) {
        const 盘扣珠 = new THREE.Mesh(new THREE.SphereGeometry(0.016 * k, 10, 8), 镶边材);
        盘扣珠.position.set((0.008 + sx * 0.044) * k, ky * k, (kz + 0.012) * k);
        this.上身枢.add(盘扣珠);
      }
    }

    // 斜交叉高立领 + 领口双层金青回字纹滚边
    const 领圈组 = new THREE.Group();
    领圈组.position.set(0, 0.83 * k, 0.01 * k);
    const 左斜领 = new THREE.Mesh(new THREE.CylinderGeometry(0.165 * k, 0.188 * k, 0.145 * k, 24, 1, true, -0.3, Math.PI * 1.15), 镶边材);
    左斜领.rotation.y = 0.38;
    左斜领.rotation.z = 0.06;
    const 右斜领 = new THREE.Mesh(new THREE.CylinderGeometry(0.160 * k, 0.184 * k, 0.140 * k, 24, 1, true, Math.PI * 0.75, Math.PI * 1.15), 镶边材);
    右斜领.rotation.y = -0.35;
    右斜领.rotation.z = -0.06;
    领圈组.add(左斜领, 右斜领);
    this.上身枢.add(领圈组);

    // 僵硬白纸柱脖子
    const 纸脖子 = new THREE.Mesh(new THREE.CylinderGeometry(0.102 * k, 0.120 * k, 0.18 * k, 20), 纸脸材);
    纸脖子.position.set(0, 0.86 * k, 0.01 * k);
    this.上身枢.add(纸脖子);

    // ====================================================
    // 三、自然收肩蓝袖筒 + 立体白纸手掌
    // ====================================================
    const 造手臂 = (sx: 1 | -1, 名前缀: string) => {
      const 臂枢 = new THREE.Group();
      臂枢.name = `${名前缀}臂枢`;
      臂枢.position.set(sx * 0.275 * k, 0.685 * k, 0.012 * k);

      // 溜肩无缝肩头过渡球（紧贴褂肩收进身侧）
      const 肩袖球 = new THREE.Mesh(new THREE.SphereGeometry(0.104 * k, 18, 14), 蓝绸褂材);
      肩袖球.scale.set(0.94, 0.92, 0.86);
      肩袖球.castShadow = true;
      臂枢.add(肩袖球);

      // 上臂软垂袖筒
      const 上袖剖面 = [
        new THREE.Vector2(0.132 * k, -0.34 * k),
        new THREE.Vector2(0.126 * k, -0.20 * k),
        new THREE.Vector2(0.110 * k, -0.08 * k),
        new THREE.Vector2(0.096 * k, 0.00 * k),
      ];
      const 上袖 = new THREE.Mesh(new THREE.LatheGeometry(上袖剖面, 22), 蓝绸褂材);
      上袖.scale.set(0.98, 1.0, 0.86);
      上袖.castShadow = true;
      臂枢.add(上袖);

      const 肘枢 = new THREE.Group();
      肘枢.name = `${名前缀}肘枢`;
      肘枢.position.y = -0.34 * k;
      臂枢.add(肘枢);

      // 前臂喇叭宽袖（中空袖口）
      const 下袖剖面 = [
        new THREE.Vector2(0.174 * k, -0.315 * k),
        new THREE.Vector2(0.162 * k, -0.18 * k),
        new THREE.Vector2(0.144 * k, -0.07 * k),
        new THREE.Vector2(0.128 * k, 0.01 * k),
      ];
      const 下袖 = new THREE.Mesh(new THREE.LatheGeometry(下袖剖面, 22), 蓝绸褂材);
      下袖.scale.set(0.98, 1.0, 0.86);
      下袖.castShadow = true;
      肘枢.add(下袖);

      // 袖口内暗影环
      const 袖暗 = new THREE.Mesh(new THREE.CircleGeometry(0.158 * k, 20), 袍内暗材);
      袖暗.rotation.x = Math.PI / 2;
      袖暗.position.y = -0.18 * k;
      肘枢.add(袖暗);

      // 袖口回字纹镶边
      const 袖口纹 = 回字纹 ? 回字纹.clone() : null;
      if (袖口纹) {
        袖口纹.repeat.set(3, 1);
        袖口纹.needsUpdate = true;
      }
      const 袖口材 = 袖口纹
        ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 袖口纹, roughness: 0.42, metalness: 0.18, side: THREE.DoubleSide })
        : 镶边材;
      const 袖口边 = new THREE.Mesh(new THREE.CylinderGeometry(0.164 * k, 0.178 * k, 0.082 * k, 22, 1, true), 袖口材);
      袖口边.scale.set(0.99, 1.0, 0.87);
      袖口边.position.y = -0.280 * k;
      肘枢.add(袖口边);

      // 立体雕琢五指白纸手掌
      const 手枢 = new THREE.Group();
      手枢.name = `${名前缀}手枢`;
      手枢.position.set(0, -0.305 * k, 0.015 * k);
      手枢.rotation.y = sx * Math.PI * 0.42;
      手枢.add(造立体纸手(sx, 1.18 * k, 白纸板材));
      肘枢.add(手枢);

      this.上身枢.add(臂枢);
      return { 臂枢, 肘枢, 手枢 };
    };

    const 左臂对 = 造手臂(1, '左');
    const 右臂对 = 造手臂(-1, '右');
    this.左臂枢 = 左臂对.臂枢;
    this.左肘枢 = 左臂对.肘枢;
    this.左手枢 = 左臂对.手枢;
    this.右臂枢 = 右臂对.臂枢;
    this.右肘枢 = 右臂对.肘枢;
    this.右手枢 = 右臂对.手枢;

    // ====================================================
    // 四、恐怖谷中式民俗纸扎头颅（惨白皮笑肉不笑 + 锯齿刘海）
    // ====================================================
    this.颈枢 = new THREE.Group();
    this.颈枢.name = '颈枢';
    this.颈枢.position.set(0, 0.90 * k, 0.015 * k);
    this.上身枢.add(this.颈枢);

    this.头枢 = new THREE.Group();
    this.头枢.name = '头枢';
    this.头枢.position.set(0, 0.24 * k, 0.01 * k);
    this.颈枢.add(this.头枢);

    // 略长惨白蜡纸头型
    const 脸蛋 = new THREE.Mesh(new THREE.SphereGeometry(0.305 * k, 24, 20), 纸脸材);
    脸蛋.scale.set(0.88, 1.15, 0.86);
    脸蛋.castShadow = true;
    this.头枢.add(脸蛋);

    // 圆滑纸塑鼻梁
    const 鼻梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.032 * k, 0.125 * k, 14), 纸脸材);
    鼻梁.position.set(0, -0.002 * k, 0.258 * k);
    鼻梁.rotation.x = -0.22;
    const 鼻尖 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 12, 10), 纸脸材);
    鼻尖.scale.set(0.9, 0.85, 1.15);
    鼻尖.position.set(0, -0.056 * k, 0.276 * k);
    this.头枢.add(鼻梁, 鼻尖);

    // 左右斜角圆润白纸耳朵
    const 纸耳几 = 创建立体纸耳几何(1.05 * k);
    const 左耳 = new THREE.Mesh(纸耳几, 白纸板材);
    左耳.position.set(0.244 * k, -0.02 * k, -0.01 * k);
    左耳.rotation.y = -0.28;
    左耳.castShadow = true;
    const 右耳 = new THREE.Mesh(纸耳几, 白纸板材);
    右耳.position.set(-0.244 * k, -0.02 * k, -0.01 * k);
    右耳.rotation.y = Math.PI + 0.28;
    右耳.castShadow = true;
    this.头枢.add(左耳, 右耳);

    // 双眼组（放大版大杏眼描黑眼线 + 死盯大黑瞳 + 独立微微抽搐上眼皮）
    const 造眼睛 = (sx: 1 | -1, 名: string) => {
      const 眼窝 = new THREE.Group();
      眼窝.name = `${名}眼组`;
      眼窝.position.set(sx * 0.114 * k, 0.038 * k, 0.232 * k);
      眼窝.rotation.y = sx * 0.26;
      眼窝.rotation.z = sx * -0.05;

      // 瓷白杏仁状眼白（明显加大）
      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 16, 14), 瓷白眼材);
      眼白.scale.set(1.20, 0.78, 0.38);
      眼窝.add(眼白);

      // 上下描黑粗眼线 + 外挑眼尾
      const 上眼线 = new THREE.Mesh(
        new THREE.TorusGeometry(0.088 * k, 0.011 * k, 6, 18, Math.PI * 0.96),
        漆黑眼线材
      );
      上眼线.scale.set(1.20, 0.80, 0.50);
      上眼线.position.set(0, 0.004 * k, 0.012 * k);
      眼窝.add(上眼线);

      const 下眼线 = new THREE.Mesh(
        new THREE.TorusGeometry(0.086 * k, 0.0068 * k, 6, 16, Math.PI * 0.88),
        漆黑眼线材
      );
      下眼线.rotation.z = Math.PI * 1.06;
      下眼线.scale.set(1.16, 0.68, 0.44);
      下眼线.position.set(0, -0.003 * k, 0.012 * k);
      眼窝.add(下眼线);

      const 眼尾挑 = new THREE.Mesh(new THREE.CapsuleGeometry(0.005 * k, 0.028 * k, 4, 8), 漆黑眼线材);
      眼尾挑.position.set(sx * 0.102 * k, 0.011 * k, 0.006 * k);
      眼尾挑.rotation.z = Math.PI * 0.5 + sx * 0.42;
      眼窝.add(眼尾挑);

      // 死盯着看的黑眼珠（放大瞳仁 + 冷白反光点，周围留一圈惨白眼白最骇人）
      const 瞳枢 = new THREE.Group();
      瞳枢.name = `${名}瞳枢`;
      瞳枢.position.set(0, 0, 0.028 * k);
      const 瞳仁 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 14, 12), 黑瞳仁材);
      瞳仁.scale.set(0.95, 1.0, 0.30);
      瞳枢.add(瞳仁);
      const 针点光 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 6, 6), 眼高光材);
      针点光.position.set(0.015 * k, 0.016 * k, 0.013 * k);
      瞳枢.add(针点光);
      眼窝.add(瞳枢);

      // 平时几乎完全收起不眨的僵硬纸皮上眼睑（只偶尔抽搐半拍）
      const 上睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.093 * k, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
        纸脸材
      );
      上睑.scale.set(1.18, 0.82, 0.44);
      上睑.rotation.x = -0.92;
      眼窝.add(上睑);

      this.头枢.add(眼窝);
      return { 瞳枢, 上睑 };
    };

    const 左眼对 = 造眼睛(1, '左');
    const 右眼对 = 造眼睛(-1, '右');
    this.左目瞳枢 = 左眼对.瞳枢;
    this.右目瞳枢 = 右眼对.瞳枢;
    this.左上睑 = 左眼对.上睑;
    this.右上睑 = 右眼对.上睑;

    // 高挑画出来的黑细弯眉（抬高到大眼睛上方，完全不被刘海遮住）
    const 造眉毛 = (sx: 1 | -1, 名: string) => {
      const 眉枢 = new THREE.Group();
      眉枢.name = `${名}眉枢`;
      眉枢.position.set(sx * 0.114 * k, 0.132 * k, 0.232 * k);
      眉枢.rotation.y = sx * 0.24;
      const 眉弓 = new THREE.Mesh(
        new THREE.TorusGeometry(0.086 * k, 0.010 * k, 6, 14, Math.PI * 0.68),
        漆黑眼线材
      );
      眉弓.rotation.z = Math.PI * 0.16 + sx * 0.06;
      眉弓.scale.set(1.08, 0.52, 0.45);
      眉枢.add(眉弓);
      this.头枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, '左');
    this.右眉枢 = 造眉毛(-1, '右');

    // 明显放大版皮笑肉不笑朱红唇
    const 嘴组 = new THREE.Group();
    嘴组.name = '红唇嘴组';
    嘴组.position.set(0, -0.152 * k, 0.246 * k);

    const 左唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 12, 10), 朱红唇材);
    左唇峰.scale.set(1.22, 0.78, 0.52);
    左唇峰.position.set(0.026 * k, 0.017 * k, 0);
    左唇峰.rotation.z = 0.24;
    const 右唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 12, 10), 朱红唇材);
    右唇峰.scale.set(1.22, 0.78, 0.52);
    右唇峰.position.set(-0.026 * k, 0.017 * k, 0);
    右唇峰.rotation.z = -0.24;

    this.口缝框 = new THREE.Mesh(
      创建圆角方体几何(0.105 * k, 0.013 * k, 0.018 * k, 0.006 * k, 4, 2),
      口缝暗材
    );
    this.口缝框.position.set(0, 0.002 * k, 0.008 * k);

    this.下唇瓣 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 12, 10), 朱红唇材);
    this.下唇瓣.scale.set(1.36, 0.80, 0.54);
    this.下唇瓣.position.set(0, -0.014 * k, 0);

    嘴组.add(左唇峰, 右唇峰, this.口缝框, this.下唇瓣);
    this.头枢.add(嘴组);

    // 圆润饱满的黑纸发帽壳 + 立体后脑发包 + 层次发束（正面不遮眉眼，背面圆润有发量）
    const 发组 = new THREE.Group();
    发组.name = '黑纸发冠';

    // 贴合头顶前半圈高发际线与后脑勺的发壳（额前收在高发际线上方，脑后向后饱包裹住颅骨）
    const 发帽壳 = new THREE.Mesh(
      new THREE.SphereGeometry(0.318 * k, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.42),
      黑皱发材
    );
    发帽壳.scale.set(0.92, 1.14, 0.94);
    发帽壳.position.set(0, 0.036 * k, -0.026 * k);
    发帽壳.rotation.x = -0.35;
    发帽壳.castShadow = true;
    发组.add(发帽壳);

    // 头顶饱满圆润的发冠包（前后径饱实不扁平）
    const 顶冠剖面 = [
      new THREE.Vector2(0.252 * k, -0.075 * k),
      new THREE.Vector2(0.228 * k, -0.010 * k),
      new THREE.Vector2(0.172 * k, 0.055 * k),
      new THREE.Vector2(0.100 * k, 0.088 * k),
      new THREE.Vector2(0.0 * k, 0.098 * k),
    ];
    const 顶折冠 = new THREE.Mesh(new THREE.LatheGeometry(顶冠剖面, 24), 黑皱发材);
    顶折冠.scale.set(0.98, 1.0, 0.92);
    顶折冠.position.set(0, 0.365 * k, -0.035 * k);
    顶折冠.castShadow = true;
    发组.add(顶折冠);

    // 圆润后脑勺发包（完整凸出包裹后脑颅骨，避免后脑勺扁平或露白头皮）
    const 后脑发包 = new THREE.Mesh(new THREE.SphereGeometry(0.278 * k, 24, 18), 黑皱发材);
    后脑发包.scale.set(0.91, 1.02, 0.94);
    后脑发包.position.set(0, 0.01 * k, -0.075 * k);
    后脑发包.castShadow = true;
    发组.add(后脑发包);

    // 后脑与耳后垂落的中长发帘（向外饱满包覆，不穿插进前脸）
    const 后脑发帘剖面 = [
      new THREE.Vector2(0.268 * k, -0.18 * k),
      new THREE.Vector2(0.280 * k, -0.06 * k),
      new THREE.Vector2(0.286 * k, 0.08 * k),
      new THREE.Vector2(0.272 * k, 0.17 * k),
    ];
    const 后脑发 = new THREE.Mesh(
      new THREE.LatheGeometry(后脑发帘剖面, 22, Math.PI * 0.56, Math.PI * 0.88),
      黑皱发材
    );
    后脑发.scale.set(0.93, 1.0, 0.92);
    后脑发.position.set(0, -0.08 * k, -0.065 * k);
    后脑发.castShadow = true;
    发组.add(后脑发);

    // 后颈七缕立体层次垂发束（从后方清晰看到饱满发尾层次）
    const 后发束几 = new THREE.CapsuleGeometry(0.044 * k, 0.14 * k, 6, 12);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      const ang = Math.PI + u * 0.95;
      const 束 = new THREE.Mesh(后发束几, 黑皱发材);
      const 缩放L = 1.05 - Math.abs(u) * 0.18;
      束.scale.set(1.05, 缩放L, 0.72);
      束.position.set(
        Math.sin(ang) * 0.248 * k,
        (-0.18 + Math.abs(u) * 0.03) * k,
        Math.cos(ang) * 0.242 * k - 0.068 * k
      );
      束.rotation.x = 0.16;
      束.rotation.z = -u * 0.14;
      束.castShadow = true;
      发组.add(束);
    }

    // 额前 11 片参差不齐碎刘海（圆锥发束）
    const 尖齿几 = new THREE.ConeGeometry(0.022 * k, 0.054 * k, 10);
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) / 5;
      const ang = u * 0.76;
      const 齿 = new THREE.Mesh(尖齿几, 黑皱发材);
      const 长偏 = 0.82 + ((i * 7) % 4) * 0.14;
      齿.scale.set(1.0, 长偏, 0.50);
      齿.rotation.x = Math.PI + 0.18;
      齿.rotation.z = -ang * 0.24;
      齿.rotation.y = ang;
      齿.position.set(Math.sin(ang) * 0.236 * k, 0.254 * k - Math.abs(u) * 0.015 * k, Math.cos(ang) * 0.214 * k);
      发组.add(齿);
    }

    this.头枢.add(发组);

    // ====================================================
    // 五、非导出民俗诡异特效（晕厥纸符环、鬼火纸灰、虚影残像）
    // ====================================================
    this.眩晕符环 = new THREE.Group();
    this.眩晕符环.position.set(0, 0.45 * k, 0);
    this.眩晕符环.visible = false;
    const 黄符几 = 创建圆角方体几何(0.075 * k, 0.17 * k, 0.012 * k, 0.006 * k, 4, 2);
    const 黄符材 = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const 朱砂材 = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const 朱画几 = 创建圆角方体几何(0.028 * k, 0.10 * k, 0.016 * k, 0.005 * k, 4, 2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 符组 = new THREE.Group();
      符组.position.set(Math.cos(a) * 0.36 * k, 0, Math.sin(a) * 0.36 * k);
      符组.rotation.y = -a;
      符组.rotation.z = 0.18;
      const 符纸 = new THREE.Mesh(黄符几, 黄符材);
      const 朱画 = new THREE.Mesh(朱画几, 朱砂材);
      符组.add(符纸, 朱画);
      this.眩晕符环.add(符组);
    }
    this.标记非导出特效(this.眩晕符环);
    this.头枢.add(this.眩晕符环);

    this.幽火群 = [];
    const 幽火几 = new THREE.OctahedronGeometry(0.055 * k, 1);
    for (let i = 0; i < 6; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x2dd4bf : 0x67e8f9,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 球 = new THREE.Mesh(幽火几, 材);
      球.visible = false;
      this.标记非导出特效(球);
      this.浮身枢.add(球);
      this.幽火群.push({
        网格: 球,
        材质: 材,
        相位: i * ((Math.PI * 2) / 6),
        半径: (0.58 + (i % 3) * 0.14) * k,
        高偏: (0.55 + (i % 3) * 0.45) * k,
        速率: 2.2 + (i % 2) * 0.9,
      });
    }

    // 唢呐与吹奏音符特效（挂在头枢嘴唇处，吹奏时随嘴位精准贴合）
    this.唢呐枢 = new THREE.Group();
    this.唢呐枢.name = '纸札弟唢呐';
    this.唢呐枢.position.set(0, -0.152 * k, 0.260 * k);
    this.唢呐枢.rotation.x = 0.68;
    this.唢呐枢.visible = false;
    this.唢呐网格们 = [];

    const 黄铜材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.20,
      metalness: 0.88,
    });
    const 红木杆材 = new THREE.MeshStandardMaterial({
      color: 0x6b1d12,
      roughness: 0.38,
      metalness: 0.12,
    });
    const 芦苇哨材 = new THREE.MeshStandardMaterial({
      color: 0xf5deb3,
      roughness: 0.65,
      metalness: 0.04,
    });
    const 红绸穗材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.55,
      metalness: 0.05,
    });

    const 加唢呐件 = (父: THREE.Object3D, mesh: THREE.Mesh) => {
      mesh.visible = false;
      this.唢呐网格们.push(mesh);
      父.add(mesh);
    };

    // 扁苇哨片 + 细铜芯子 + 圆形气牌
    const 哨片 = new THREE.Mesh(
      创建圆角方体几何(0.024 * k, 0.010 * k, 0.036 * k, 0.004 * k, 3, 2),
      芦苇哨材
    );
    哨片.position.set(0, 0, 0.014 * k);
    加唢呐件(this.唢呐枢, 哨片);

    const 铜芯子 = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.015 * k, 0.075 * k, 12), 黄铜材);
    铜芯子.rotation.x = Math.PI / 2;
    铜芯子.position.set(0, 0, 0.062 * k);
    加唢呐件(this.唢呐枢, 铜芯子);

    const 气牌 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.036 * k, 0.012 * k, 18), 黄铜材);
    气牌.rotation.x = Math.PI / 2;
    气牌.position.set(0, 0, 0.095 * k);
    加唢呐件(this.唢呐枢, 气牌);

    // 红木锥形唢呐杆身 + 7个黑色音孔
    const 木杆剖面 = [
      new THREE.Vector2(0.016 * k, 0),
      new THREE.Vector2(0.022 * k, 0.12 * k),
      new THREE.Vector2(0.030 * k, 0.25 * k),
      new THREE.Vector2(0.034 * k, 0.28 * k),
    ];
    const 木杆几 = new THREE.LatheGeometry(木杆剖面, 18);
    木杆几.rotateX(Math.PI / 2);
    const 木杆 = new THREE.Mesh(木杆几, 红木杆材);
    木杆.position.set(0, 0, 0.102 * k);
    木杆.castShadow = true;
    加唢呐件(this.唢呐枢, 木杆);

    const 音孔环材 = new THREE.MeshBasicMaterial({ color: 0x111115 });
    for (let hi = 0; hi < 7; hi++) {
      const hz = (0.145 + hi * 0.032) * k;
      const hy = (0.018 + hi * 0.0020) * k;
      const 音孔 = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * k, 0.005 * k, 0.006 * k, 8), 音孔环材);
      音孔.position.set(0, hy, hz);
      加唢呐件(this.唢呐枢, 音孔);
    }

    // 上下黄铜箍环
    for (const cz of [0.110 * k, 0.376 * k]) {
      const 铜箍 = new THREE.Mesh(new THREE.TorusGeometry(0.024 * k, 0.005 * k, 8, 16), 黄铜材);
      铜箍.position.set(0, 0, cz);
      加唢呐件(this.唢呐枢, 铜箍);
    }

    // 喇叭铜碗（会随吹奏节奏微微鼓胀发声）
    this.唢呐碗枢 = new THREE.Group();
    this.唢呐碗枢.position.set(0, 0, 0.378 * k);
    this.唢呐枢.add(this.唢呐碗枢);

    const 铜碗剖面 = [
      new THREE.Vector2(0.033 * k, 0),
      new THREE.Vector2(0.044 * k, 0.045 * k),
      new THREE.Vector2(0.068 * k, 0.095 * k),
      new THREE.Vector2(0.118 * k, 0.140 * k),
      new THREE.Vector2(0.146 * k, 0.155 * k),
      new THREE.Vector2(0.140 * k, 0.162 * k),
      new THREE.Vector2(0.108 * k, 0.140 * k),
      new THREE.Vector2(0.028 * k, 0.015 * k),
    ];
    const 铜碗几 = new THREE.LatheGeometry(铜碗剖面, 24);
    铜碗几.rotateX(Math.PI / 2);
    const 铜碗 = new THREE.Mesh(铜碗几, 黄铜材);
    铜碗.castShadow = true;
    加唢呐件(this.唢呐碗枢, 铜碗);

    // 铜碗挂着的红绸穗子
    this.唢呐穗枢 = new THREE.Group();
    this.唢呐穗枢.position.set(0, -0.034 * k, 0.382 * k);
    this.唢呐枢.add(this.唢呐穗枢);
    const 穗结 = new THREE.Mesh(new THREE.SphereGeometry(0.014 * k, 8, 8), 红绸穗材);
    const 穗须 = new THREE.Mesh(new THREE.ConeGeometry(0.022 * k, 0.125 * k, 10), 红绸穗材);
    穗须.position.y = -0.072 * k;
    加唢呐件(this.唢呐穗枢, 穗结);
    加唢呐件(this.唢呐穗枢, 穗须);

    this.头枢.add(this.唢呐枢);

    // 吹唢呐非导出音浪光圈与立体飘飞音符池
    this.音浪池 = [];
    for (let i = 0; i < 4; i++) {
      const 圈材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfacc15 : 0x2dd4bf,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 圈 = new THREE.Mesh(new THREE.TorusGeometry(0.15 * k, 0.018 * k, 8, 28), 圈材);
      圈.visible = false;
      this.标记非导出特效(圈);
      this.唢呐碗枢.add(圈);
      this.音浪池.push({ 环: 圈, 材质: 圈材, 相位: i * 0.25 });
    }

    this.音符池 = [];
    const 音符色表 = [0xfacc15, 0x2dd4bf, 0xfb7185, 0xfef08a];
    const 单头几 = new THREE.SphereGeometry(0.056 * k, 12, 10);
    const 杆几 = new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.21 * k, 8);
    const 旗形 = new THREE.Shape();
    旗形.moveTo(0, 0);
    旗形.quadraticCurveTo(0.095 * k, -0.02 * k, 0.085 * k, -0.105 * k);
    旗形.quadraticCurveTo(0.055 * k, -0.055 * k, 0, -0.052 * k);
    旗形.closePath();
    const 旗几 = 居中挤出(旗形, 0.016 * k, 0.004 * k, 0.004 * k, 2, 8);
    const 横梁几 = new THREE.BoxGeometry(0.145 * k, 0.032 * k, 0.024 * k);

    for (let i = 0; i < 10; i++) {
      const 音符组 = new THREE.Group();
      const 符色 = 音符色表[i % 音符色表.length];
      const 主材 = new THREE.MeshBasicMaterial({
        color: 符色,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 晕材 = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 是双连 = i % 2 === 1;
      if (是双连) {
        for (const sx of [-1, 1]) {
          const 头 = new THREE.Mesh(单头几, 主材);
          头.scale.set(1.25, 0.90, 0.60);
          头.rotation.z = 0.28;
          头.position.set(sx * 0.062 * k, sx * 0.014 * k, 0);
          const 杆 = new THREE.Mesh(杆几, 主材);
          杆.position.set((sx * 0.062 + 0.042) * k, (0.105 + sx * 0.014) * k, 0);
          音符组.add(头, 杆);
        }
        const 梁 = new THREE.Mesh(横梁几, 主材);
        梁.position.set(0.042 * k, 0.206 * k, 0);
        梁.rotation.z = 0.22;
        音符组.add(梁);
      } else {
        const 头 = new THREE.Mesh(单头几, 主材);
        头.scale.set(1.28, 0.92, 0.62);
        头.rotation.z = 0.30;
        const 杆 = new THREE.Mesh(杆几, 主材);
        杆.position.set(0.044 * k, 0.105 * k, 0);
        const 旗 = new THREE.Mesh(旗几, 主材);
        旗.position.set(0.044 * k, 0.205 * k, 0);
        音符组.add(头, 杆, 旗);
      }
      const 亮核 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 8, 8), 晕材);
      亮核.position.set(0.02 * k, 0.08 * k, 0.01 * k);
      音符组.add(亮核);

      音符组.visible = false;
      this.标记非导出特效(音符组);
      this.唢呐碗枢.add(音符组);
      this.音符池.push({
        组: 音符组,
        材质列表: [主材, 晕材],
        相位: i / 10,
        道偏X: Math.sin(i * 2.15) * 0.26 * k,
        道偏Y: (0.10 + (i % 4) * 0.10) * k,
        速: 1.0 + (i % 3) * 0.14,
        旋速: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.6),
      });
    }

    // 加速时的幽蓝纸人虚影拖尾
    this.残影队列 = [];
    const 影袍几 = new THREE.CylinderGeometry(0.24 * k, 0.35 * k, 0.84 * k, 18);
    const 影头几 = new THREE.SphereGeometry(0.29 * k, 14, 12);
    for (let i = 0; i < 8; i++) {
      const 组 = new THREE.Group();
      const 袍材 = new THREE.MeshBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0, depthWrite: false });
      const 头材 = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0, depthWrite: false });
      const 影袍 = new THREE.Mesh(影袍几, 袍材);
      影袍.position.y = 1.24 * k;
      影袍.scale.set(1.03, 1.0, 0.78);
      const 影头 = new THREE.Mesh(影头几, 头材);
      影头.position.y = 2.02 * k;
      影头.scale.set(0.88, 1.14, 0.86);
      组.add(影袍, 影头);
      组.visible = false;
      this.标记非导出特效(组);
      this.模型组.add(组);
      this.残影队列.push({
        组,
        袍材,
        头材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        总缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 99,
        寿命: 0.28,
      });
    }

    // ====================================================
    // 六、尾气挂点组与浮空禁用轮胎印触点
    // ====================================================
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 喷点 = new THREE.Object3D();
      喷点.position.set(sx * 0.24 * k, 0.88 * k, -0.34 * k);
      this.浮身枢.add(喷点);
      this.尾气挂点组.push(喷点);
    }

    const 空触点 = new THREE.Object3D();
    this.总枢.add(空触点);
    this.漂移触点组 = [
      {
        键后缀: 'paperboy-none',
        挂点: 空触点,
        贴地: false,
        宽: 0,
        轨色: [0, 0, 0],
        烟色: [0, 0, 0],
        烟起大: 0,
        烟终大: 0,
        烟频: 0,
        烟浓: 0,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      },
    ];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高倍 = Number(this.参数.悬浮高度) || 1.0;
    const 狠度 = Number(this.参数.歪头狠度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 速度比 = Math.min(2.0, Math.abs(有效速度) / 36);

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
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是攻击 = 是左攻 || 是右攻 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷 || 是双喷;
    const 重创 = this.步进重创状态(dt);

    // 1. 恐怖谷诡异机械歪头与极少眨眼
    this.扭头脉冲计时 -= dt;
    if (this.扭头脉冲计时 <= 0) {
      this.扭头脉冲计时 = 1.65 + ((Math.sin(t * 9.3) + 1) * 0.5) * 1.85;
      const 抽号 = Math.sin(t * 17.7);
      this.目标怪异扭头 = 抽号 * 0.24 * 狠度;
      this.目标怪异歪头 = (抽号 > 0 ? 1 : -1) * (0.28 + Math.abs(Math.cos(t * 7.1)) * 0.26) * 狠度;
    }
    const 颈紧度 = 1 - Math.exp(-26 * dt);
    this.当前扭头 += (this.目标怪异扭头 - this.当前扭头) * 颈紧度;
    this.当前歪头 += (this.目标怪异歪头 - this.当前歪头) * 颈紧度;

    // 平时像塑料人偶一样死瞪着不眨眼，每隔好几秒才错开半拍抽搐一下眼皮
    this.眨眼倒计时 -= dt;
    if (this.眨眼倒计时 <= 0) {
      this.眨眼余时 = 0.16;
      this.眨眼倒计时 = 3.2 + ((Math.sin(t * 4.3) + 1) * 0.5) * 2.4;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 抽眨左 = this.眨眼余时 > 0.04 ? Math.sin(((this.眨眼余时 - 0.04) / 0.12) * Math.PI) : 0;
    const 抽眨右 = this.眨眼余时 > 0 && this.眨眼余时 < 0.13 ? Math.sin((this.眨眼余时 / 0.13) * Math.PI) : 0;

    // 2. 动作与漂浮物理拆解
    let 浮高 = (0.28 + Math.sin(t * 2.1) * 0.055) * 浮高倍;
    let 体仰X = 0;
    let 体歪Z = 0;
    let 体偏Y = 0;
    let 躯干压Y = 1.0;
    let 躯干胖XZ = 1.0;

    let 头偏Y = 0;
    let 头仰X = 0;
    let 头歪Z = 0;
    let 瞳看X = 侧偏 * 0.35;
    let 瞳看Y = 0;
    let 左闭 = Math.max(0, 抽眨左) * 0.72;
    let 右闭 = Math.max(0, 抽眨右) * 0.72;
    let 张嘴 = 0;
    let 眉挑 = 0;

    let 左臂X = 0.06;
    let 左臂Z = 0.22;
    let 左臂Y = 0;
    let 左肘X = -0.06;
    let 左肘Z = 0;
    let 右臂X = 0.06;
    let 右臂Z = -0.22;
    let 右臂Y = 0;
    let 右肘X = -0.06;
    let 右肘Z = 0;

    // 纸扎轻飘飘悬空垂坠的黑裤腿，随速度向后轻摆
    const 风吹腿仰 = Math.min(0.46, 速度比 * 0.28);
    let 左腿X = 风吹腿仰 + Math.sin(t * 2.4) * 0.06;
    let 左腿Z = 0.04;
    let 左膝X = 0.08 + Math.sin(t * 2.4 - 0.6) * 0.05;
    let 右腿X = 风吹腿仰 - Math.sin(t * 2.4) * 0.06;
    let 右腿Z = -0.04;
    let 右膝X = 0.08 - Math.sin(t * 2.4 - 0.6) * 0.05;

    let 攻轨迹进 = 0;
    let 显示幽火 = false;
    let 幽火强 = 0;
    let 吹唢呐度 = 0;
    let 吹奏脉 = 0;
    let 特攻相 = 0;

    if (!是冲线) this.庆祝自转角 = 0;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.74) : null;
    if (重创.激活) {
      // 被砸扁震颤：纸壳凹陷、头向侧边咔哒折断回弹
      浮高 = 0.22 * 浮高倍 + Math.abs(重创.震波) * 0.08;
      体歪Z = 重创.推向 * 0.38 * 重创.包络;
      体仰X = -0.22 * 重创.包络;
      躯干压Y = Math.max(0.76, 1 - 重创.扁压 * 0.24);
      躯干胖XZ = 1 + 重创.扁压 * 0.22;
      头歪Z = -重创.推向 * 0.62 * 重创.包络;
      头仰X = -0.28 * 重创.包络;
      左臂Z = 0.65 * 重创.包络;
      右臂Z = -0.65 * 重创.包络;
      左腿X = -0.18 * 重创.包络;
      右腿X = 0.26 * 重创.包络;
      张嘴 = 0.45 * 重创.包络;
    } else if (是死亡 && 亡态) {
      // 先在半空后仰惊颤，再僵硬纸板整片拍倒砸地微弹后摊平不动
      const 亡 = 亡态;
      浮高 = (0.28 * (1 - 亡.终倒) + 0.32 * 亡.终倒 + 0.08 * 亡.蓄 + 0.06 * 亡.弹) * 浮高倍;
      体仰X = 0.22 * 亡.蓄 - Math.PI * 0.46 * 亡.终倒;
      体歪Z = -0.10 * 亡.蓄 + 0.14 * 亡.终倒;
      躯干压Y = 1.0 - 0.12 * 亡.终倒 - 0.08 * 亡.弹;
      躯干胖XZ = 1.0 + 0.14 * 亡.终倒 + 0.08 * 亡.弹;
      头偏Y = 0.48 * 亡.终倒;
      头歪Z = -0.16 * 亡.蓄 + 0.56 * 亡.终倒;
      头仰X = -0.20 * 亡.蓄 + 0.24 * 亡.终倒;
      瞳看X = 0.45 * 亡.终倒;
      左闭 = 0.12 * 亡.倒;
      右闭 = 0.62 * 亡.倒;
      张嘴 = 0.55 * 亡.倒;
      左臂X = 0.06 * (1 - 亡.终倒) - 0.45 * 亡.终倒;
      左臂Z = 0.11 * (1 - 亡.终倒) + 0.42 * 亡.蓄 + 0.92 * 亡.终倒;
      左肘X = -0.06 * (1 - 亡.终倒) - 0.25 * 亡.终倒;
      右臂X = 0.06 * (1 - 亡.终倒) - 0.22 * 亡.终倒;
      右臂Z = -0.11 * (1 - 亡.终倒) - 0.42 * 亡.蓄 - 1.18 * 亡.终倒;
      右肘X = -0.06 * (1 - 亡.终倒) - 0.15 * 亡.终倒;
      左腿X = -0.18 * 亡.蓄 + 0.06 * 亡.终倒;
      左腿Z = 0.04 * (1 - 亡.终倒) + 0.18 * 亡.终倒;
      左膝X = 0.08 * (1 - 亡.终倒) + 0.34 * 亡.蓄 + 0.12 * 亡.终倒;
      右腿X = -0.18 * 亡.蓄 - 0.05 * 亡.终倒;
      右腿Z = -0.04 * (1 - 亡.终倒) - 0.22 * 亡.终倒;
      右膝X = 0.08 * (1 - 亡.终倒) + 0.34 * 亡.蓄 + 0.18 * 亡.终倒;
    } else if (是吟唱) {
      // 阴森招魂吟唱：缓缓拔高浮起，双手平举僵直朝天，头歪折近半圈嘴唇开合
      显示幽火 = true;
      幽火强 = 0.92;
      const 咒摆 = Math.sin(t * 2.8);
      浮高 = (0.58 + Math.sin(t * 2.2) * 0.09) * 浮高倍;
      体仰X = -0.14;
      体歪Z = 咒摆 * 0.08;
      头歪Z = (0.44 + Math.sin(t * 1.4) * 0.14) * 狠度;
      头仰X = -0.32 + Math.sin(t * 3.0) * 0.08;
      头偏Y = Math.sin(t * 1.1) * 0.26;
      瞳看Y = 0.35;
      左闭 = 0.06;
      右闭 = 0.22;
      眉挑 = 0.42;
      张嘴 = 0.28 + Math.abs(Math.sin(t * 6.5)) * 0.46;
      左臂X = -2.42 + Math.sin(t * 4.2) * 0.12;
      左臂Z = 0.34;
      左肘X = -0.32;
      右臂X = -2.42 - Math.sin(t * 4.2) * 0.12;
      右臂Z = -0.34;
      右肘X = -0.32;
      左腿X = 0.16 + Math.sin(t * 2.6) * 0.08;
      右腿X = 0.16 - Math.sin(t * 2.6) * 0.08;
    } else if (是复位) {
      // 空中纸灵降落归位：先高飘再咔哒咔哒折正落定
      const 降 = 平滑阶跃(0, 1, 复相);
      浮高 = (1.35 * (1 - 降) + 0.28) * 浮高倍;
      体偏Y = (1 - 降) * Math.PI * 2;
      体仰X = (1 - 降) * 0.36;
      头歪Z = (1 - 降) * 0.58 * 狠度;
      左臂Z = 0.12 + (1 - 降) * 1.15;
      右臂Z = -0.12 - (1 - 降) * 1.15;
      左腿X = (1 - 降) * 0.45;
      右腿X = (1 - 降) * 0.35;
    } else if (是攻击) {
      const 攻相01 = 环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72;
      攻轨迹进 = 攻相01;
      显示幽火 = 攻相01 > 0.16 && 攻相01 < 0.85;
      幽火强 = 0.78;
      浮高 = 0.34 * 浮高倍;
      const 蓄 = 攻相01 < 0.24 ? 平滑阶跃(0, 0.24, 攻相01) : 0;
      const 斩 = 攻相01 >= 0.24 && 攻相01 < 0.72 ? 平滑阶跃(0.24, 0.42, 攻相01) : 0;
      const 收 = 攻相01 >= 0.72 ? 1 - 平滑阶跃(0.72, 1.0, 攻相01) : 1;
      const 势 = 攻相01 < 0.24 ? 蓄 : 收;

      if (是普攻) {
        // 双白纸爪咔哒向前暴探猛抓
        体仰X = -0.22 * 蓄 + 0.36 * 斩 * 收;
        头仰X = -0.16 * 势;
        头歪Z = (攻相01 < 0.4 ? 0.38 : -0.32) * 狠度 * 势;
        眉挑 = 0.45;
        张嘴 = 0.42 * 斩 * 收;
        左臂X = -0.55 * 蓄 - 1.58 * 斩 * 收;
        左臂Z = 0.28 * 蓄 + 0.12 * 收;
        左肘X = -0.75 * 蓄 - 0.10 * 斩;
        右臂X = -0.55 * 蓄 - 1.58 * 斩 * 收;
        右臂Z = -0.28 * 蓄 - 0.12 * 收;
        右肘X = -0.75 * 蓄 - 0.10 * 斩;
        左腿X = 0.34 * 势;
        右腿X = 0.22 * 势;
      } else {
        // 左/右攻击：脖子咔哒先反拧蓄力，再朝一侧狠劈僵硬白纸掌
        const 劈 = 攻相01 < 0.24 ? -0.45 * 蓄 : 1.15 * 斩 * 收;
        体偏Y = 攻向 * (-0.38 * 蓄 + 0.65 * 斩 * 收);
        体歪Z = -攻向 * 0.26 * 斩 * 收;
        头偏Y = 攻向 * (0.72 * (攻相01 < 0.24 ? 蓄 : 收));
        头歪Z = -攻向 * 0.42 * 狠度 * 势;
        瞳看X = 攻向 * 0.52;
        眉挑 = 0.48;
        if (攻向 > 0) {
          左臂X = -1.25 * Math.abs(劈);
          左臂Z = 1.45 * Math.max(0.15, 斩 * 收 + 蓄 * 0.3);
          左肘X = -0.12;
          右臂Z = -0.35;
        } else {
          右臂X = -1.25 * Math.abs(劈);
          右臂Z = -1.45 * Math.max(0.15, 斩 * 收 + 蓄 * 0.3);
          右肘X = -0.12;
          左臂Z = 0.35;
        }
      }
    } else if (是特攻) {
      // 特殊攻击：民俗纸扎鬼娃举起唢呐猛吹，身体后仰狂震、双纸手虚按音孔、黄铜喇叭口喷涌音浪与音符
      特攻相 = 环境 ? Math.min(1, this.动作计时 / 1.05) : (this.动作计时 % 1.05) / 1.05;
      const 举度 = 特攻相 < 0.16
        ? 平滑阶跃(0, 0.16, 特攻相)
        : 特攻相 > 0.84
          ? 1 - 平滑阶跃(0.84, 1.0, 特攻相)
          : 1;
      const 吹区 = 特攻相 >= 0.14 && 特攻相 <= 0.86
        ? Math.sin(((特攻相 - 0.14) / 0.72) * Math.PI)
        : 0;
      吹唢呐度 = 举度;
      吹奏脉 = 吹区 * (0.65 + 0.35 * Math.sin(t * 28));

      显示幽火 = 举度 > 0.25;
      幽火强 = 0.72 * 举度;

      const 音摆 = Math.sin(t * 10.5) * 吹区;
      const 震点 = Math.abs(Math.sin(t * 22)) * 吹区;
      浮高 = (0.34 + 0.10 * 举度 + 0.04 * 震点) * 浮高倍;
      体仰X = -0.08 * 吹区 + 0.04 * 震点;
      体歪Z = 音摆 * 0.12;
      体偏Y = 音摆 * 0.12;
      躯干胖XZ = 1 + 0.05 * 吹奏脉;

      // 脑袋配合双臂保持稳稳含住哨嘴，仅随乐点微扬微晃
      头仰X = -0.05 * 举度 - 0.06 * 震点;
      头偏Y = 音摆 * 0.06;
      头歪Z = 音摆 * 0.08;
      眉挑 = 0.52 * 举度;
      张嘴 = 0.22 * 举度 + 0.14 * 吹奏脉;
      左闭 = 0.18 * 吹区;
      右闭 = 0.18 * 吹区;

      // 双纸臂举起交汇到胸口前上方含哨的唢呐杆身：左手扶上管、右手扶下管
      左臂X = (-1.40 - 0.05 * 震点) * 举度 + 0.06 * (1 - 举度);
      左臂Y = -0.60 * 举度;
      左臂Z = 0.22 * (1 - 举度) + 0.20 * 举度;
      左肘X = -1.50 * 举度 - 0.06 * (1 - 举度);
      左肘Z = -0.30 * 举度;

      右臂X = (-1.40 - 0.05 * 震点) * 举度 + 0.06 * (1 - 举度);
      右臂Y = 0.40 * 举度;
      右臂Z = -0.22 * (1 - 举度) - 0.10 * 举度;
      右肘X = -1.10 * 举度 - 0.06 * (1 - 举度);
      右肘Z = 0.60 * 举度;

      左腿X = 0.18 * 举度 + Math.sin(t * 7.5) * 0.12 * 吹区;
      右腿X = 0.18 * 举度 - Math.sin(t * 7.5) * 0.12 * 吹区;
    } else if (是打晕) {
      // 脑袋咔咔拧歪转圈 + 四张黄色驱邪符围着头顶打转
      浮高 = 0.26 * 浮高倍;
      体歪Z = Math.sin(t * 5.2) * 0.28;
      体仰X = Math.cos(t * 4.4) * 0.20;
      头偏Y = Math.sin(t * 6.0) * 0.95;
      头歪Z = Math.cos(t * 7.2) * 0.56 * 狠度;
      头仰X = Math.sin(t * 5.5) * 0.32;
      瞳看X = Math.sin(t * 10) * 0.50;
      瞳看Y = Math.cos(t * 10) * 0.42;
      左闭 = 0.52;
      右闭 = 0.14;
      张嘴 = 0.48;
      左臂Z = 0.38 + Math.sin(t * 8) * 0.24;
      右臂Z = -0.38 - Math.sin(t * 8) * 0.24;
      左臂X = Math.cos(t * 7) * 0.35;
      右臂X = -Math.cos(t * 7) * 0.35;
    } else if (是撞车) {
      // 纸风筝撞散失控狂卷翻滚
      浮高 = 0.38 * 浮高倍 + Math.abs(Math.sin(t * 14)) * 0.18;
      体仰X = Math.sin(t * 16) * 0.55;
      体歪Z = Math.cos(t * 14) * 0.58;
      体偏Y = t * 8.5;
      头歪Z = Math.sin(t * 19) * 0.65;
      头偏Y = Math.cos(t * 17) * 0.68;
      张嘴 = 0.72;
      左臂Z = 1.1 + Math.sin(t * 22) * 0.4;
      右臂Z = -1.1 - Math.cos(t * 22) * 0.4;
      左腿X = Math.sin(t * 18) * 0.52;
      右腿X = -Math.sin(t * 18) * 0.52;
    } else if (是冲线) {
      // 幽灵大旋转漂浮升空，双纸掌高举欢庆但脸还是一脸木然皮笑肉不笑
      显示幽火 = true;
      幽火强 = 0.85;
      this.庆祝自转角 += dt * 4.4;
      浮高 = (0.64 + Math.sin(t * 4.5) * 0.14) * 浮高倍;
      体偏Y = this.庆祝自转角;
      体仰X = -0.08;
      头歪Z = Math.sin(t * 5.2) * 0.28 * 狠度;
      眉挑 = 0.36;
      张嘴 = 0.18;
      左臂X = -2.25;
      左臂Z = 0.52 + Math.sin(t * 8) * 0.18;
      右臂X = -2.25;
      右臂Z = -0.52 - Math.sin(t * 8) * 0.18;
      左腿X = 0.22 + Math.sin(t * 7) * 0.15;
      右腿X = 0.22 - Math.sin(t * 7) * 0.15;
    } else if (是飞天 || !!环境?.是否腾空) {
      // 像一只阴森蓝袍纸鸢展开双袖滑翔
      浮高 = 0.56 * 浮高倍;
      体仰X = 0.34;
      体歪Z = -侧偏 * 0.32;
      头仰X = -0.32;
      头歪Z = -侧偏 * 0.24;
      左臂Z = 1.28;
      左臂X = -0.18;
      右臂Z = -1.28;
      右臂X = -0.18;
      左腿X = 0.48 + Math.sin(t * 4.8) * 0.08;
      右腿X = 0.48 - Math.sin(t * 4.8) * 0.08;
    } else if (是急刹) {
      // 突然悬停后仰，袖管和双黑纸裤管顺着惯性甩到身前
      浮高 = 0.24 * 浮高倍;
      体仰X = -0.36;
      头仰X = 0.24;
      头歪Z = 0.26 * 狠度;
      左臂Z = 0.92;
      左臂X = 0.28;
      右臂Z = -0.92;
      右臂X = 0.28;
      左腿X = -0.52;
      左膝X = 0.28;
      右腿X = -0.44;
      右膝X = 0.22;
    } else if (是嘲讽) {
      // 诡异斜探身抬手勾指头，死盯镜头
      const 勾 = Math.sin(t * 6.5);
      浮高 = (0.30 + Math.sin(t * 3.0) * 0.05) * 浮高倍;
      体仰X = 0.16;
      体歪Z = -0.14;
      头偏Y = Math.sin(t * 2.5) * 0.22;
      头歪Z = 0.36 * 狠度;
      瞳看X = 0.15;
      眉挑 = 0.32;
      张嘴 = 0.15;
      左臂X = -1.18 + 勾 * 0.20;
      左臂Z = 0.26;
      左肘X = -0.65 + 勾 * 0.24;
      右臂X = 0.20;
      右臂Z = -0.22;
    } else if (是笑话) {
      // 浑身咔哒抖动咯咯无声冷笑，头左右机械歪闪
      const 抖 = Math.sin(t * 16);
      浮高 = (0.30 + Math.abs(Math.sin(t * 8)) * 0.07) * 浮高倍;
      体仰X = -0.14 + 抖 * 0.07;
      头仰X = -0.22 + 抖 * 0.12;
      头偏Y = Math.sin(t * 9.5) * 0.38;
      头歪Z = Math.cos(t * 9.5) * 0.34 * 狠度;
      张嘴 = 0.38 + Math.abs(抖) * 0.35;
      左臂X = -0.35 + 抖 * 0.25;
      左臂Z = 0.42;
      左肘X = -0.95;
      右臂X = -0.35 - 抖 * 0.25;
      右臂Z = -0.42;
      右肘X = -0.95;
    } else if (是跳舞) {
      // 民俗僵硬提线木偶舞：抬僵臂、歪脖一顿一顿蹦跳
      const 拍 = t * 5.2;
      const 跳 = Math.abs(Math.sin(拍));
      const 切 = Math.sin(拍) >= 0 ? 1 : -1;
      浮高 = (0.24 + 跳 * 0.18) * 浮高倍;
      体歪Z = 切 * 0.14;
      体偏Y = Math.sin(拍 * 0.5) * 0.22;
      头歪Z = -切 * 0.40 * 狠度;
      头偏Y = 切 * 0.28;
      左臂X = -1.48 + 切 * 0.32;
      左臂Z = 0.46;
      左肘X = -0.25;
      右臂X = -1.48 - 切 * 0.32;
      右臂Z = -0.46;
      右肘X = -0.25;
      左腿X = 切 * 0.28;
      右腿X = -切 * 0.28;
    } else if (加速中 || 有氨气) {
      // 贴地阴风狂飙：纸身前倾如幽灵贴飞，双袖双腿被冷风吹直向后飘
      显示幽火 = true;
      幽火强 = 是大喷 || 有氨气 ? 1.0 : 是双喷 ? 0.72 : 0.45;
      const 猛 = 是大喷 || 有氨气 ? 1.0 : 是双喷 ? 0.78 : 0.55;
      浮高 = (0.34 + Math.sin(t * 9.5) * 0.04) * 浮高倍;
      体仰X = 0.30 * 猛;
      体歪Z = -侧偏 * 0.34;
      头仰X = -0.26 * 猛;
      头偏Y = 侧偏 * 0.36;
      头歪Z = Math.sin(t * 7.5) * 0.16 * 狠度 - 侧偏 * 0.14;
      眉挑 = 0.30 * 猛;
      左臂X = 0.55 * 猛;
      左臂Z = 0.34 + 猛 * 0.22;
      右臂X = 0.55 * 猛;
      右臂Z = -0.34 - 猛 * 0.22;
      左腿X = 0.58 * 猛 + Math.sin(t * 14) * 0.08;
      右腿X = 0.58 * 猛 - Math.sin(t * 14) * 0.08;
    } else if (是左拐 || 是右拐 || Math.abs(侧偏) > 0.14) {
      // 弯道漂浮侧滑：身子歪进弯心，但脑袋却怪异地朝反侧或内侧狠拧死盯
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.sign(侧偏);
      const 度 = 是左拐 || 是右拐 ? 0.85 : Math.min(1, Math.abs(侧偏));
      体仰X = 0.16 * 速度比;
      体歪Z = -弯向 * 0.32 * 度;
      体偏Y = 弯向 * 0.20 * 度;
      头偏Y = 弯向 * 0.52 * 度;
      头歪Z = 弯向 * 0.22 * 狠度 * 度;
      瞳看X = 弯向 * 0.46;
      左臂Z = 0.28 + 弯向 * 0.32 * 度;
      右臂Z = -0.28 + 弯向 * 0.32 * 度;
      左臂X = 0.22 * 速度比;
      右臂X = 0.22 * 速度比;
      左腿Z = 0.06 - 弯向 * 0.18 * 度;
      右腿Z = -0.06 - 弯向 * 0.18 * 度;
    } else if (速度比 > 0.08) {
      // 平稳幽幽向前飘行：身子微微前倾，双袖双黑裤像垂挂风铃轻晃
      体仰X = Math.min(0.24, 速度比 * 0.15);
      体歪Z = Math.sin(t * 2.8) * 0.04;
      头仰X = -Math.min(0.18, 速度比 * 0.10);
      头歪Z = this.当前歪头 * 0.55 + Math.sin(t * 1.9) * 0.06;
      头偏Y = this.当前扭头 * 0.55;
      左臂X = 0.18 * 速度比 + Math.sin(t * 3.1) * 0.07;
      右臂X = 0.18 * 速度比 - Math.sin(t * 3.1) * 0.07;
      左臂Z = 0.24 + 速度比 * 0.10;
      右臂Z = -0.24 - 速度比 * 0.10;
    } else {
      // 静止待机：脚不沾地悬空静飘，时不时咔哒歪一下脑袋死盯你
      头歪Z = this.当前歪头;
      头偏Y = this.当前扭头;
      瞳看X = Math.sin(t * 0.85) * 0.28;
      左臂Z = 0.22 + Math.sin(t * 1.6) * 0.04;
      右臂Z = -0.22 - Math.sin(t * 1.6) * 0.04;
      左臂X = 0.05 + Math.sin(t * 1.4) * 0.04;
      右臂X = 0.05 - Math.sin(t * 1.4) * 0.04;
    }

    // 3. 叠合二阶惯性离心甩、加减速纵拉与路面起伏补偿
    const 地高 = 获取局部地面高度(0, 0, 环境);
    const 非倒 = 亡态 ? 1 - 亡态.倒 : 1.0;
    const 实际浮高 = Math.max(0.0, 地高 + 浮高 * k);

    this.浮身枢.position.set(
      惯性态.离心甩 * 0.10 * k * 非倒,
      实际浮高,
      -惯性态.纵拉 * 0.08 * k * 非倒
    );
    this.浮身枢.rotation.set(
      体仰X - 惯性态.纵拉 * 0.08 * 非倒,
      体偏Y,
      体歪Z + 惯性态.离心甩 * 0.12 * 非倒
    );

    const 垂压尺Y = Math.max(0.75, Math.min(1.22, 躯干压Y + 惯性态.垂压 * 0.14 * 非倒));
    const 横展尺XZ = Math.max(0.82, Math.min(1.25, 躯干胖XZ / Math.sqrt(垂压尺Y)));
    this.躯干枢.scale.set(横展尺XZ, 垂压尺Y, 横展尺XZ);

    // 4. 头部五官与纸人关节写入
    this.头枢.rotation.set(头仰X, 头偏Y, 头歪Z);
    this.颈枢.rotation.set(0, 0, -体歪Z * 0.16);

    const 瞳限X = Math.max(-0.032, Math.min(0.032, 瞳看X * 0.046)) * k;
    const 瞳限Y = Math.max(-0.018, Math.min(0.018, 瞳看Y * 0.028)) * k;
    this.左目瞳枢.position.set(瞳限X, 瞳限Y, 0.028 * k);
    this.右目瞳枢.position.set(瞳限X, 瞳限Y, 0.028 * k);

    // 上眼睑旋转控制：-0.92 敞开睁死眼，-0.12 几乎闭眼
    this.左上睑.rotation.x = -0.92 + Math.max(0, Math.min(1, 左闭)) * 0.80;
    this.右上睑.rotation.x = -0.92 + Math.max(0, Math.min(1, 右闭)) * 0.80;

    this.左眉枢.position.y = (0.132 + 眉挑 * 0.028) * k;
    this.右眉枢.position.y = (0.132 + 眉挑 * 0.028) * k;
    this.左眉枢.rotation.z = -眉挑 * 0.16;
    this.右眉枢.rotation.z = 眉挑 * 0.16;

    // 嘴唇微启与黑缝
    this.口缝框.scale.y = 1 + 张嘴 * 5.2;
    this.下唇瓣.position.y = (-0.014 - 张嘴 * 0.034) * k;

    // 双臂双腿关节写入
    this.左臂枢.rotation.set(左臂X, 左臂Y, 左臂Z + 惯性态.离心甩 * 0.14 * 非倒);
    this.左肘枢.rotation.set(左肘X, 0, 左肘Z);
    this.左手枢.rotation.z = Math.sin(t * 3.4) * 0.08 * 非倒;

    this.右臂枢.rotation.set(右臂X, 右臂Y, 右臂Z + 惯性态.离心甩 * 0.14 * 非倒);
    this.右肘枢.rotation.set(右肘X, 0, 右肘Z);
    this.右手枢.rotation.z = -Math.sin(t * 3.4) * 0.08 * 非倒;

    this.左腿枢.rotation.set(左腿X, 0, 左腿Z + 惯性态.离心甩 * 0.18 * 非倒);
    this.左膝枢.rotation.set(左膝X, 0, 0);
    this.右腿枢.rotation.set(右腿X, 0, 右腿Z + 惯性态.离心甩 * 0.18 * 非倒);
    this.右膝枢.rotation.set(右膝X, 0, 0);

    // 5. 非导出特效更新（刀芒、眩晕符、幽火、加速残影）
    this.更新攻击轨迹(
      是攻击,
      是普攻 ? 1 : 攻向,
      攻轨迹进,
      0x2dd4bf,
      0x99f6e4,
      1.05 * k,
      1.15 * k,
      是普攻 ? 0.06 : 0.18
    );

    this.眩晕符环.visible = 是打晕;
    if (是打晕) {
      this.眩晕符环.rotation.y = t * 4.6;
      this.眩晕符环.position.y = (0.46 + Math.sin(t * 7.2) * 0.04) * k;
    }

    // 唢呐实体显隐与吹奏音浪/音符粒子更新
    const 显呐 = 吹唢呐度 > 0.02;
    this.唢呐枢.visible = 显呐;
    for (const 网 of this.唢呐网格们) {
      网.visible = 显呐;
    }
    if (显呐) {
      const 呐尺 = Math.max(0.001, 吹唢呐度);
      this.唢呐枢.scale.setScalar(呐尺);
      const 碗胀 = 1 + 0.09 * 吹奏脉;
      this.唢呐碗枢.scale.set(碗胀, 碗胀, 1 + 0.04 * 吹奏脉);
      this.唢呐穗枢.rotation.z = Math.sin(t * 14) * 0.24 * 吹奏脉;
      this.唢呐穗枢.rotation.x = -0.68 + Math.cos(t * 11) * 0.14;
    }

    const 在吹音 = 吹唢呐度 > 0.45 && 特攻相 >= 0.14 && 特攻相 <= 0.88;
    for (const 圈 of this.音浪池) {
      圈.环.visible = 在吹音;
      if (在吹音) {
        const 程 = (特攻相 * 2.4 + 圈.相位) % 1.0;
        const 扩 = 0.9 + 程 * 2.9;
        圈.环.position.set(0, 0, (0.16 + 程 * 0.88) * k);
        圈.环.scale.setScalar(扩);
        圈.材质.opacity = (1 - 程) * (1 - 程) * 0.85 * Math.min(1, 吹奏脉 + 0.25);
      }
    }

    for (const 符 of this.音符池) {
      符.组.visible = 在吹音;
      if (在吹音) {
        const 程 = (特攻相 * 1.9 * 符.速 + 符.相位) % 1.0;
        const 飞Z = (0.20 + 程 * 1.35) * k;
        const 飞X = 符.道偏X * (0.25 + 程 * 1.65) + Math.sin(程 * Math.PI * 3 + 符.相位 * 6.28) * 0.11 * k;
        const 飞Y = 符.道偏Y * (0.2 + 程 * 2.1) + Math.sin(程 * Math.PI) * 0.26 * k;
        const 符尺 = 0.45 + 0.72 * Math.sin(Math.min(1, 程 * 1.15) * Math.PI);
        符.组.position.set(飞X, 飞Y, 飞Z);
        符.组.rotation.set(-0.68, Math.sin(t * 4 + 符.相位 * 6) * 0.35, 程 * 符.旋速 * 0.45);
        符.组.scale.setScalar(符尺);
        const 透 = 程 < 0.15 ? 程 / 0.15 : 1 - Math.pow((程 - 0.15) / 0.85, 1.5);
        符.材质列表[0].opacity = Math.max(0, Math.min(1, 透 * 0.95));
        符.材质列表[1].opacity = Math.max(0, Math.min(1, 透 * 0.65));
      }
    }

    for (const 点 of this.幽火群) {
      点.网格.visible = 显示幽火;
      if (显示幽火) {
        const a = t * 点.速率 + 点.相位;
        点.网格.position.set(
          Math.cos(a) * 点.半径,
          点.高偏 + Math.sin(a * 1.7) * 0.22 * k,
          Math.sin(a) * 点.半径
        );
        点.网格.rotation.y = a * 2;
        点.材质.opacity = (0.45 + 0.45 * Math.sin(a * 2.3)) * 幽火强;
      }
    }

    // 加速阴风残影池
    const 喷残影 = (是加速大类: boolean) => 是加速大类 && !是死亡 && !重创.激活;
    if (喷残影(加速中 || 有氨气)) {
      this.残影喷发计时 -= dt;
      if (this.残影喷发计时 <= 0) {
        this.残影喷发计时 = 是大喷 || 有氨气 ? 0.045 : 0.075;
        for (const 槽 of this.残影队列) {
          if (槽.存活时间 >= 槽.寿命) {
            this.浮身枢.updateWorldMatrix(true, false);
            this.浮身枢.getWorldPosition(_临时位);
            this.浮身枢.getWorldQuaternion(_临时旋);
            this.模型组.getWorldScale(_临时尺);
            _临时后.set(0, 0, -1).applyQuaternion(_临时旋).normalize();
            槽.世界坐标.copy(_临时位);
            槽.世界四元数.copy(_临时旋);
            槽.总缩放.copy(_临时尺);
            槽.后移方向.copy(_临时后);
            槽.存活时间 = 0;
            槽.寿命 = 是大喷 || 有氨气 ? 0.28 : 0.20;
            break;
          }
        }
      }
    }

    for (const 槽 of this.残影队列) {
      if (槽.存活时间 < 槽.寿命) {
        槽.存活时间 += dt;
        const 进 = Math.min(1, 槽.存活时间 / 槽.寿命);
        const 透 = (1 - 进) * (是加速大类(加速中, 有氨气) ? 0.34 : 0.22);
        槽.组.visible = 透 > 0.015;
        if (槽.组.visible) {
          _临时位.copy(槽.世界坐标).addScaledVector(槽.后移方向, 进 * (是加速大类(加速中, 有氨气) ? 1.85 : 0.85));
          this.模型组.worldToLocal(_临时位);
          this.模型组.getWorldQuaternion(_临时旋);
          槽.组.position.copy(_临时位);
          槽.组.quaternion.copy(_临时旋).invert().multiply(槽.世界四元数);
          槽.组.scale.setScalar(1 - 进 * 0.14);
          槽.袍材.opacity = 透;
          槽.头材.opacity = 透 * 0.88;
        }
      } else {
        槽.组.visible = false;
      }
    }
  }
}

function 是加速大类(加速中: boolean, 有氨气: boolean) {
  return 加速中 || 有氨气;
}
