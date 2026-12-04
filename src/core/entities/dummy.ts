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
  _临时向量3,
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
import { 创建圆角方体几何 } from './jungleSculptHelpers.ts';

let 缓存木纹纹理: THREE.CanvasTexture | null = null;
function 获取木纹纹理(): THREE.CanvasTexture {
  if (缓存木纹纹理) return 缓存木纹纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dfb586';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#c4915d';
  for (let y = 0; y < 512; y += 5) {
    if (Math.sin(y * 0.09) > 0.15) {
      ctx.fillRect(0, y, 512, 2.2);
    }
  }
  缓存木纹纹理 = new THREE.CanvasTexture(canvas);
  缓存木纹纹理.wrapS = THREE.RepeatWrapping;
  缓存木纹纹理.wrapT = THREE.RepeatWrapping;
  缓存木纹纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存木纹纹理;
}

let 缓存工装牛仔纹理: THREE.CanvasTexture | null = null;
function 获取工装牛仔纹理(): THREE.CanvasTexture {
  if (缓存工装牛仔纹理) return 缓存工装牛仔纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#254b7c';
  ctx.fillRect(0, 0, 512, 512);

  // 斜纹牛仔布质感
  ctx.strokeStyle = 'rgba(72, 118, 178, 0.28)';
  ctx.lineWidth = 2;
  for (let i = -512; i < 1024; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
  }

  // 明黄工装车缝线
  ctx.strokeStyle = '#e5a93b';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(20, 20, 472, 472);
  ctx.setLineDash([]);

  // 一点机油小污渍（贴近干活的组装员质感）
  ctx.fillStyle = 'rgba(30, 26, 22, 0.22)';
  ctx.beginPath();
  ctx.ellipse(150, 340, 32, 18, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(380, 220, 22, 14, -0.3, 0, Math.PI * 2);
  ctx.fill();

  缓存工装牛仔纹理 = new THREE.CanvasTexture(canvas);
  缓存工装牛仔纹理.wrapS = THREE.RepeatWrapping;
  缓存工装牛仔纹理.wrapT = THREE.RepeatWrapping;
  缓存工装牛仔纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存工装牛仔纹理;
}

let 缓存工作衫纹理: THREE.CanvasTexture | null = null;
function 获取工作衫纹理(): THREE.CanvasTexture {
  if (缓存工作衫纹理) return 缓存工作衫纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f6efe0';
  ctx.fillRect(0, 0, 512, 512);

  // 暖橙工装细条纹
  ctx.fillStyle = 'rgba(234, 152, 68, 0.22)';
  for (let x = 0; x < 512; x += 24) {
    ctx.fillRect(x, 0, 6, 512);
  }

  // 后背车间编号印字
  ctx.fillStyle = '#254b7c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('组装', 256, 210);
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('01', 256, 272);

  缓存工作衫纹理 = new THREE.CanvasTexture(canvas);
  缓存工作衫纹理.wrapS = THREE.RepeatWrapping;
  缓存工作衫纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存工作衫纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存工作衫纹理;
}

let 缓存组装员脸部纹理: THREE.CanvasTexture | null = null;
function 获取组装员脸部纹理(): THREE.CanvasTexture {
  if (缓存组装员脸部纹理) return 缓存组装员脸部纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#f3cfa4');
  grad.addColorStop(0.58, '#e8bc8a');
  grad.addColorStop(1.0, '#d8a670');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 淡淡的细腻木纹人偶质感（保留无面组装木偶手感）
  ctx.fillStyle = 'rgba(176, 124, 72, 0.14)';
  for (let y = 0; y < 512; y += 6) {
    if (Math.sin(y * 0.08) > 0.1) {
      ctx.fillRect(0, y, 512, 2);
    }
  }

  // 左脸颊蹭了一道淡淡机油印
  ctx.fillStyle = 'rgba(54, 44, 38, 0.36)';
  ctx.beginPath();
  ctx.ellipse(172, 326, 18, 6, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(180, 337, 12, 4, -0.18, 0, Math.PI * 2);
  ctx.fill();

  缓存组装员脸部纹理 = new THREE.CanvasTexture(canvas);
  缓存组装员脸部纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存组装员脸部纹理;
}

let 缓存帽徽纹理: THREE.CanvasTexture | null = null;
function 获取帽徽纹理(): THREE.CanvasTexture {
  if (缓存帽徽纹理) return 缓存帽徽纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#1e3a5f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 116px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('装', 128, 134);

  缓存帽徽纹理 = new THREE.CanvasTexture(canvas);
  缓存帽徽纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存帽徽纹理;
}

export class 娃娃组装员模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 上身枢: THREE.Group = new THREE.Group();
  private 头部: THREE.Group = new THREE.Group();
  private 帽枢: THREE.Group = new THREE.Group();
  private 护目镜枢: THREE.Group = new THREE.Group();

  // 手臂、右手大扳手与左手木头机械娃娃
  private 肩左: THREE.Group = new THREE.Group();
  private 肩右: THREE.Group = new THREE.Group();
  private 肘左: THREE.Group = new THREE.Group();
  private 肘右: THREE.Group = new THREE.Group();
  private 大扳手枢: THREE.Group = new THREE.Group();
  private 娃娃枢: THREE.Group = new THREE.Group();
  private 娃娃头枢: THREE.Group = new THREE.Group();
  private 娃娃发条枢: THREE.Group = new THREE.Group();
  private 娃娃胸齿轮: THREE.Group = new THREE.Group();
  private 娃娃左臂枢: THREE.Group = new THREE.Group();
  private 娃娃右臂枢: THREE.Group = new THREE.Group();
  private 娃娃左腿枢: THREE.Group = new THREE.Group();
  private 娃娃右腿枢: THREE.Group = new THREE.Group();
  private 发条转角 = 0;

  // 双腿与工装跑鞋
  private 腿左: THREE.Group = new THREE.Group();
  private 腿右: THREE.Group = new THREE.Group();
  private 大腿左: THREE.Mesh | null = null;
  private 大腿右: THREE.Mesh | null = null;
  private 小腿左: THREE.Group = new THREE.Group();
  private 小腿右: THREE.Group = new THREE.Group();
  private 小腿柱左: THREE.Mesh | null = null;
  private 小腿柱右: THREE.Mesh | null = null;
  private 鞋左: THREE.Group = new THREE.Group();
  private 鞋右: THREE.Group = new THREE.Group();
  private 步态相位 = 0;
  private 平滑支撑Y = 0;

  // 真正的三维空间动态残影队列（鞋印 + 氨气加速全身拖尾残影）
  private 残影队列: {
    mesh: THREE.Group;
    材质红: THREE.MeshBasicMaterial;
    材质白: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 全身残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    躯干: THREE.Group;
    上身枢: THREE.Group;
    头部: THREE.Group;
    肩左: THREE.Group;
    肘左: THREE.Group;
    肩右: THREE.Group;
    肘右: THREE.Group;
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
  private 残影采样计时 = 0;
  private 全身残影计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('mannequin', '娃娃组装员', '穿背带工装裤的娃娃组装员，右手拎着大扳手，左手托着正在拧发条的小巧木头机械娃娃');
    this.参数 = { 奔跑幅度: 1.1, 腿长倍率: 1.0, 扳手大小: 1.0, 娃娃大小: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '奔跑幅度', 名称: '步幅跨度', 类型: '数字', 最小值: 0.5, 最大值: 1.8, 步长: 0.1, 默认值: 1.1 },
      { 键: '腿长倍率', 名称: '腿长比例', 类型: '数字', 最小值: 0.8, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '扳手大小', 名称: '扳手大小', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '娃娃大小', 名称: '娃娃大小', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  private 创建大扳手组(
    锻钢材: THREE.Material,
    胶把材: THREE.Material,
    铜扣材: THREE.Material,
    暗槽材: THREE.Material
  ): THREE.Group {
    const 扳手组 = new THREE.Group();
    扳手组.name = '组装员大扳手';

    // 1. 扁平锻钢扳手柄身（沿 Y 轴从 -0.34 延伸至 +0.44）
    const 柄轮廓 = new THREE.Shape();
    柄轮廓.moveTo(-0.048, -0.32);
    柄轮廓.lineTo(0.048, -0.32);
    柄轮廓.lineTo(0.058, 0.34);
    柄轮廓.lineTo(-0.058, 0.34);
    柄轮廓.closePath();
    const 柄几何 = new THREE.ExtrudeGeometry(柄轮廓, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    柄几何.translate(0, 0, -0.018);
    const 柄网 = new THREE.Mesh(柄几何, 锻钢材);
    柄网.castShadow = true;
    扳手组.add(柄网);

    // 柄身中间凹槽筋条（圆角机械细节）
    const 筋条 = new THREE.Mesh(创建圆角方体几何(0.036, 0.42, 0.052, 0.012, 4, 2), 暗槽材);
    筋条.position.set(0, 0.02, 0);
    扳手组.add(筋条);

    // 手握处橙色防滑橡胶套（圆润握柄）
    const 防滑套 = new THREE.Mesh(创建圆角方体几何(0.126, 0.24, 0.068, 0.026, 5, 3), 胶把材);
    防滑套.position.set(0, -0.06, 0);
    防滑套.castShadow = true;
    扳手组.add(防滑套);
    for (const wy of [-0.14, -0.06, 0.02]) {
      const 握纹 = new THREE.Mesh(创建圆角方体几何(0.132, 0.018, 0.072, 0.008, 3, 2), 暗槽材);
      握纹.position.set(0, wy, 0);
      扳手组.add(握纹);
    }

    // 2. 顶部大开口 C 形呆头扳口（朝上 +Y 略偏前，特征一眼就能认出）
    const 开口轮廓 = new THREE.Shape();
    const 外半 = 0.165;
    const 内半 = 0.088;
    const 起角 = Math.PI * 0.26;
    const 终角 = Math.PI * 1.74;
    for (let i = 0; i <= 20; i++) {
      const a = 起角 + ((终角 - 起角) * i) / 20;
      const px = Math.cos(a) * 外半;
      const py = Math.sin(a) * 外半;
      if (i === 0) 开口轮廓.moveTo(px, py);
      else 开口轮廓.lineTo(px, py);
    }
    for (let i = 20; i >= 0; i--) {
      const a = 起角 + ((终角 - 起角) * i) / 20;
      开口轮廓.lineTo(Math.cos(a) * 内半, Math.sin(a) * 内半);
    }
    开口轮廓.closePath();

    const 开口几何 = new THREE.ExtrudeGeometry(开口轮廓, {
      depth: 0.046,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    开口几何.translate(0, 0, -0.023);
    const 开口头 = new THREE.Mesh(开口几何, 锻钢材);
    开口头.position.set(0, 0.44, 0);
    开口头.rotation.z = Math.PI * 0.36; // 把 C 形开口朝前上方微斜，轮廓最抢眼
    开口头.castShadow = true;
    扳手组.add(开口头);

    // 3. 尾端梅花环头 + 铜钉固定轴
    const 尾环轮廓 = new THREE.Shape();
    尾环轮廓.absarc(0, 0, 0.095, 0, Math.PI * 2, false);
    const 尾洞 = new THREE.Path();
    尾洞.absarc(0, 0, 0.048, 0, Math.PI * 2, true);
    尾环轮廓.holes.push(尾洞);
    const 尾环几何 = new THREE.ExtrudeGeometry(尾环轮廓, {
      depth: 0.040,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 2,
    });
    尾环几何.translate(0, 0, -0.020);
    const 尾环网 = new THREE.Mesh(尾环几何, 锻钢材);
    尾环网.position.set(0, -0.37, 0);
    尾环网.castShadow = true;
    扳手组.add(尾环网);

    const 颈铜钉 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.064, 10), 铜扣材);
    颈铜钉.rotation.x = Math.PI / 2;
    颈铜钉.position.set(0, 0.29, 0);
    扳手组.add(颈铜钉);

    return 扳手组;
  }

  private 创建木头机械娃娃组(
    浅木材: THREE.Material,
    核桃木材: THREE.Material,
    黄铜材: THREE.Material,
    黑扣材: THREE.Material,
    高光白材: THREE.Material,
    亮红材: THREE.Material
  ): THREE.Group {
    const 娃娃根 = new THREE.Group();
    娃娃根.name = '木头机械娃娃';

    // 1. 肉墩墩圆木身子 + 胸前小领结 + 露在胸口的外露黄铜齿轮 + 背后转动的蝴蝶发条
    const 娃娃身 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.15, 14), 浅木材);
    娃娃身.position.set(0, 0.205, 0);
    娃娃身.castShadow = true;
    娃娃根.add(娃娃身);

    const 腰木环 = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 8, 16), 核桃木材);
    腰木环.rotation.x = Math.PI / 2;
    腰木环.position.set(0, 0.145, 0);
    娃娃根.add(腰木环);

    // 胸口小红蝴蝶结
    const 领结枢 = new THREE.Group();
    领结枢.position.set(0, 0.272, 0.068);
    const 领结心 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), 亮红材);
    const 领结左翅 = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.036, 8), 亮红材);
    领结左翅.rotation.z = -Math.PI / 2;
    领结左翅.position.x = -0.022;
    const 领结右翅 = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.036, 8), 亮红材);
    领结右翅.rotation.z = Math.PI / 2;
    领结右翅.position.x = 0.022;
    领结枢.add(领结心, 领结左翅, 领结右翅);
    娃娃根.add(领结枢);

    // 胸前会转动的小黄铜机械齿轮
    const 齿轮底凹 = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.010, 14), 核桃木材);
    齿轮底凹.rotation.x = Math.PI / 2;
    齿轮底凹.position.set(0, 0.202, 0.072);
    娃娃根.add(齿轮底凹);

    this.娃娃胸齿轮 = new THREE.Group();
    this.娃娃胸齿轮.name = '娃娃胸齿轮';
    this.娃娃胸齿轮.position.set(0, 0.202, 0.079);
    const 齿轮盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.014, 12), 黄铜材);
    齿轮盘.rotation.x = Math.PI / 2;
    this.娃娃胸齿轮.add(齿轮盘);
    for (let i = 0; i < 4; i++) {
      const 齿条 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.068, 3, 6), 黄铜材);
      齿条.rotation.z = (i * Math.PI) / 4;
      this.娃娃胸齿轮.add(齿条);
    }
    const 齿轮心钉 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), 亮红材);
    齿轮心钉.position.z = 0.008;
    this.娃娃胸齿轮.add(齿轮心钉);
    娃娃根.add(this.娃娃胸齿轮);

    // 背后卡塔卡塔转的大黄铜蝴蝶发条钥匙
    this.娃娃发条枢 = new THREE.Group();
    this.娃娃发条枢.name = '娃娃发条枢';
    this.娃娃发条枢.position.set(0, 0.212, -0.074);
    const 发条座 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.016, 12), 核桃木材);
    发条座.rotation.x = Math.PI / 2;
    const 发条杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.068, 10), 黄铜材);
    发条杆.rotation.x = Math.PI / 2;
    发条杆.position.z = -0.034;
    const 发条横梁 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.016, 4, 8), 黄铜材);
    发条横梁.rotation.z = Math.PI / 2;
    发条横梁.position.z = -0.064;
    this.娃娃发条枢.add(发条座, 发条杆, 发条横梁);
    for (const sx of [-0.034, 0.034]) {
      const 发条耳环 = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.009, 8, 14), 黄铜材);
      发条耳环.position.set(sx, 0, -0.066);
      发条耳环.castShadow = true;
      this.娃娃发条枢.add(发条耳环);
    }
    娃娃根.add(this.娃娃发条枢);

    // 2. 小短手（木臂 + 铜肩关节 + 圆木手套）
    const 建娃娃臂 = (sx: number) => {
      const 臂枢 = new THREE.Group();
      臂枢.position.set(sx * 0.092, 0.246, 0.005);
      const 铜肩 = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), 黄铜材);
      const 木臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.017, 0.088, 10), 浅木材);
      木臂.position.y = -0.044;
      木臂.castShadow = true;
      const 圆手 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), 核桃木材);
      圆手.position.y = -0.092;
      臂枢.add(铜肩, 木臂, 圆手);
      娃娃根.add(臂枢);
      return 臂枢;
    };
    this.娃娃左臂枢 = 建娃娃臂(-1);
    this.娃娃右臂枢 = 建娃娃臂(1);

    // 3. 小短腿 + 核桃木圆头小木鞋（鞋底落齐 y = 0）
    const 建娃娃腿 = (sx: number) => {
      const 腿枢 = new THREE.Group();
      腿枢.position.set(sx * 0.042, 0.132, 0);
      const 铜胯 = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), 黄铜材);
      const 木腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.019, 0.092, 10), 浅木材);
      木腿.position.y = -0.046;
      木腿.castShadow = true;
      const 小木鞋 = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), 核桃木材);
      小木鞋.scale.set(0.95, 0.72, 1.32);
      小木鞋.position.set(0, -0.108, 0.012);
      小木鞋.castShadow = true;
      腿枢.add(铜胯, 木腿, 小木鞋);
      娃娃根.add(腿枢);
      return 腿枢;
    };
    this.娃娃左腿枢 = 建娃娃腿(-1);
    this.娃娃右腿枢 = 建娃娃腿(1);

    // 4. 圆嘟嘟大木头脑袋 + 核桃木小帽檐头盖 + 弹簧小红球天线 + 黑亮纽扣豆豆眼 + 粉腮
    this.娃娃头枢 = new THREE.Group();
    this.娃娃头枢.name = '娃娃头枢';
    this.娃娃头枢.position.set(0, 0.285, 0);

    const 铜脖珠 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), 黄铜材);
    this.娃娃头枢.add(铜脖珠);

    const 娃娃头 = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 14), 浅木材);
    娃娃头.scale.set(1.06, 0.96, 0.98);
    娃娃头.position.set(0, 0.095, 0);
    娃娃头.castShadow = true;
    this.娃娃头枢.add(娃娃头);

    // 两侧圆木栓耳朵 + 铜心点
    for (const sx of [-1, 1]) {
      const 木耳 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.028, 12), 核桃木材);
      木耳.rotation.z = Math.PI / 2;
      木耳.position.set(sx * 0.112, 0.095, 0);
      const 耳钉 = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), 黄铜材);
      耳钉.position.set(sx * 0.125, 0.095, 0);
      this.娃娃头枢.add(木耳, 耳钉);
    }

    // 头顶小木帽壳 + 弹跳小弹簧 + 红木圆珠天线
    const 头顶帽盖 = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      核桃木材
    );
    头顶帽盖.scale.set(1.05, 0.92, 1.0);
    头顶帽盖.position.set(0, 0.112, -0.008);
    头顶帽盖.rotation.x = -0.14;
    this.娃娃头枢.add(头顶帽盖);

    for (const sy of [0.194, 0.208, 0.222]) {
      const 弹簧圈 = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0045, 6, 12), 黄铜材);
      弹簧圈.rotation.x = Math.PI / 2;
      弹簧圈.position.set(0, sy, -0.006);
      this.娃娃头枢.add(弹簧圈);
    }
    const 顶小红珠 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), 亮红材);
    顶小红珠.position.set(0, 0.242, -0.006);
    顶小红珠.castShadow = true;
    this.娃娃头枢.add(顶小红珠);

    // 可爱黑亮纽扣豆豆眼 + 白亮高光点（无鼻无腮红）
    for (const sx of [-1, 1]) {
      const 豆豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), 黑扣材);
      豆豆眼.scale.set(1.0, 1.12, 0.56);
      豆豆眼.position.set(sx * 0.042, 0.095, 0.093);
      const 眼高光 = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 6), 高光白材);
      眼高光.position.set(sx * 0.042 - 0.007, 0.103, 0.103);
      this.娃娃头枢.add(豆豆眼, 眼高光);
    }

    娃娃根.add(this.娃娃头枢);
    return 娃娃根;
  }

  构建() {
    this.躯干 = new THREE.Group();
    this.躯干.name = '组装员躯干';
    this.模型组.add(this.躯干);

    const 木质关节材 = new THREE.MeshStandardMaterial({
      map: 获取木纹纹理(),
      roughness: 0.48,
      metalness: 0.05,
    });
    const 工装牛仔材 = new THREE.MeshStandardMaterial({
      map: 获取工装牛仔纹理(),
      roughness: 0.78,
      metalness: 0.04,
    });
    const 工作衫材 = new THREE.MeshStandardMaterial({
      map: 获取工作衫纹理(),
      roughness: 0.74,
      metalness: 0.02,
    });
    const 脸皮材 = new THREE.MeshStandardMaterial({
      map: 获取组装员脸部纹理(),
      roughness: 0.54,
      metalness: 0.02,
    });
    const 安全帽黄橙 = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.34,
      metalness: 0.08,
    });
    const 帽徽材 = new THREE.MeshStandardMaterial({
      map: 获取帽徽纹理(),
      roughness: 0.40,
      metalness: 0.05,
    });
    const 护目镜片材 = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x075985,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.82,
      roughness: 0.10,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const 锻钢材 = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.24,
      metalness: 0.88,
    });
    const 黄铜材 = 金属着色(0xd4af37);
    const 深棕皮材 = 粗糙着色(0x5c3820);
    const 深灰手套材 = 粗糙着色(0x272d36);
    const 深褐发材 = 粗糙着色(0x2d1e17);
    const 跑鞋红橙 = 光滑着色(0xdc3522);
    const 橡胶白 = 光滑着色(0xf8fafc);
    const 暗胶材 = 粗糙着色(0x1f2937);
    const 镜光弧材 = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const 橡皮粉材 = 粗糙着色(0xf472b6);
    const 扳手胶把材 = 粗糙着色(0xf97316);
    const 娃娃浅木材 = new THREE.MeshStandardMaterial({
      map: 获取木纹纹理(),
      color: 0xffedd5,
      roughness: 0.44,
      metalness: 0.04,
    });
    const 娃娃核桃木材 = 粗糙着色(0x7c4a24);
    const 娃娃黑扣材 = 光滑着色(0x16181d);
    const 娃娃高光白材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 娃娃亮红材 = 光滑着色(0xef4444);

    const 比例 = this.参数.腿长倍率 || 1.0;
    const 扳手倍率 = this.参数.扳手大小 || 1.0;
    const 娃娃倍率 = this.参数.娃娃大小 || 1.0;
    const 大腿长 = 0.72 * 比例;
    const 小腿长 = 0.70 * 比例;
    const 胯高 = 大腿长 + 小腿长;

    // ------------------------------------------
    // 1. 雕塑感圆润背带裤骨盆 + 自然溜肩流线工作衫 + 胸兜零件 + 背部双风筒喷包
    // ------------------------------------------
    const 骨盆轮廓 = [
      new THREE.Vector2(0.001, -0.18),
      new THREE.Vector2(0.24, -0.15),
      new THREE.Vector2(0.33, -0.04),
      new THREE.Vector2(0.32, 0.10),
      new THREE.Vector2(0.275, 0.18),
      new THREE.Vector2(0.001, 0.20),
    ];
    const 骨盆几何 = new THREE.LatheGeometry(骨盆轮廓, 22);
    骨盆几何.scale(1.02, 1.0, 0.86);
    const 骨盆 = new THREE.Mesh(骨盆几何, 工装牛仔材);
    骨盆.position.y = 胯高;
    骨盆.castShadow = true;
    this.躯干.add(骨盆);

    // 后臀圆角裤兜
    for (const sx of [-0.135, 0.135]) {
      const 后兜 = new THREE.Mesh(创建圆角方体几何(0.16, 0.16, 0.045, 0.032, 5, 2), 工装牛仔材);
      后兜.position.set(sx, 胯高 - 0.01, -0.27);
      后兜.rotation.x = 0.16;
      后兜.rotation.y = sx * -0.55;
      this.躯干.add(后兜);
    }

    this.上身枢 = new THREE.Group();
    this.上身枢.name = '组装员上身';
    this.上身枢.position.set(0, 胯高 + 0.19, 0);
    this.躯干.add(this.上身枢);

    const 腰部衔接 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), 工装牛仔材);
    腰部衔接.scale.set(1.05, 0.62, 0.86);
    this.上身枢.add(腰部衔接);

    // 自然溜肩流线工作衫胸腔（肩宽收拢贴合手臂，无方块直角）
    const 胸轮廓 = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.265, 0.03),
      new THREE.Vector2(0.285, 0.18),
      new THREE.Vector2(0.338, 0.42),
      new THREE.Vector2(0.342, 0.56),
      new THREE.Vector2(0.285, 0.67),
      new THREE.Vector2(0.165, 0.74),
      new THREE.Vector2(0.001, 0.76),
    ];
    const 胸腔几何 = new THREE.LatheGeometry(胸轮廓, 24);
    胸腔几何.scale(1.02, 1.0, 0.84);
    const 胸腔 = new THREE.Mesh(胸腔几何, 工作衫材);
    胸腔.castShadow = true;
    this.上身枢.add(胸腔);

    // 蓝色工装背带护胸（正面大胸兜 + 两条肩背带 + 亮铜扣）
    const 胸兜形 = new THREE.Shape();
    胸兜形.moveTo(-0.19, 0.02);
    胸兜形.quadraticCurveTo(0, -0.02, 0.19, 0.02);
    胸兜形.lineTo(0.21, 0.41);
    胸兜形.quadraticCurveTo(0, 0.44, -0.21, 0.41);
    胸兜形.closePath();
    const 胸兜几何 = new THREE.ExtrudeGeometry(胸兜形, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.014,
      bevelSegments: 3,
    });
    const 胸兜护片 = new THREE.Mesh(胸兜几何, 工装牛仔材);
    胸兜护片.position.set(0, 0.11, 0.245);
    胸兜护片.rotation.x = -0.10;
    胸兜护片.castShadow = true;
    this.上身枢.add(胸兜护片);

    // 前胸圆角兜袋 + 兜里露出的小玩偶零件（一眼认出“娃娃组装员”）
    const 胸口袋 = new THREE.Mesh(创建圆角方体几何(0.24, 0.17, 0.042, 0.032, 5, 2), 工装牛仔材);
    胸口袋.position.set(0, 0.34, 0.315);
    胸口袋.rotation.x = -0.10;
    this.上身枢.add(胸口袋);

    const 兜里小娃臂 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.11, 4, 8), 木质关节材);
    兜里小娃臂.position.set(-0.06, 0.45, 0.315);
    兜里小娃臂.rotation.set(0.12, 0, 0.22);
    const 兜里小娃手 = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), 木质关节材);
    兜里小娃手.position.set(-0.08, 0.53, 0.325);
    const 兜里棉花团 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.052, 1), 橡胶白);
    兜里棉花团.position.set(0.045, 0.46, 0.308);
    const 兜里小螺丝刀柄 = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.085, 4, 8), 扳手胶把材);
    兜里小螺丝刀柄.position.set(0.095, 0.45, 0.308);
    兜里小螺丝刀柄.rotation.z = -0.18;
    this.上身枢.add(兜里小娃臂, 兜里小娃手, 兜里棉花团, 兜里小螺丝刀柄);

    // 左右工装肩带 + 铜扣
    for (const sx of [-0.19, 0.19]) {
      const 铜扣 = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 12), 黄铜材);
      铜扣.rotation.x = Math.PI / 2 - 0.12;
      铜扣.position.set(sx, 0.51, 0.305);
      this.上身枢.add(铜扣);

      const 肩带线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 0.52, 0.28),
        new THREE.Vector3(sx * 0.96, 0.72, 0.15),
        new THREE.Vector3(sx * 0.88, 0.73, -0.07),
        new THREE.Vector3(sx * 0.84, 0.54, -0.27),
        new THREE.Vector3(sx * 0.80, 0.14, -0.25),
      ]);
      const 肩带 = new THREE.Mesh(new THREE.TubeGeometry(肩带线, 16, 0.038, 10, false), 工装牛仔材);
      肩带.castShadow = true;
      this.上身枢.add(肩带);
    }

    // 皮革工具腰带 + 圆角铜扣 + 侧挂工具包
    const 腰带 = new THREE.Mesh(new THREE.CylinderGeometry(0.282, 0.292, 0.095, 22), 深棕皮材);
    腰带.scale.set(1.02, 1.0, 0.86);
    腰带.position.set(0, 0.06, 0);
    const 腰带扣 = new THREE.Mesh(创建圆角方体几何(0.135, 0.115, 0.055, 0.022, 5, 2), 黄铜材);
    腰带扣.position.set(0, 0.06, 0.265);
    const 左侧工具包 = new THREE.Mesh(创建圆角方体几何(0.105, 0.175, 0.155, 0.034, 5, 2), 深棕皮材);
    左侧工具包.position.set(-0.30, 0.05, 0.03);
    const 工具包盖 = new THREE.Mesh(创建圆角方体几何(0.116, 0.055, 0.165, 0.020, 5, 2), 黄铜材);
    工具包盖.position.set(-0.30, 0.125, 0.03);
    this.上身枢.add(腰带, 腰带扣, 左侧工具包, 工具包盖);

    // 后背双风筒热熔喷气小背包（圆角背板，尾气直接从这两根风口喷出）
    const 背板 = new THREE.Mesh(创建圆角方体几何(0.38, 0.34, 0.08, 0.034, 5, 2), 暗胶材);
    背板.position.set(0, 0.35, -0.27);
    this.上身枢.add(背板);

    this.尾气挂点组 = [];
    for (const sx of [-0.135, 0.135]) {
      const 气筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.086, 0.32, 14), 锻钢材);
      气筒.position.set(sx, 0.36, -0.34);
      气筒.rotation.x = 0.24;
      气筒.castShadow = true;

      const 顶铜帽 = new THREE.Mesh(new THREE.SphereGeometry(0.084, 10, 8), 黄铜材);
      顶铜帽.position.set(sx, 0.51, -0.34);

      const 喷嘴环 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.086, 0.10, 12), 扳手胶把材);
      喷嘴环.position.set(sx, 0.20, -0.42);
      喷嘴环.rotation.x = 0.42;

      this.上身枢.add(气筒, 顶铜帽, 喷嘴环);

      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.14, -0.46);
      this.上身枢.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // ------------------------------------------
    // 2. 脑袋完全重画：无嘴无人眼的光滑人偶木头脸 + 铅笔耳挂 + 大护目镜直接戴在脸上 + 橙黄安全工装帽
    // ------------------------------------------
    this.头部 = new THREE.Group();
    this.头部.name = '组装员头部';
    this.头部.position.set(0, 0.84, 0.04);

    const 颈部铜球 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), 黄铜材);
    const 衣领圈 = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.046, 8, 16), 工作衫材);
    衣领圈.rotation.x = Math.PI / 2 + 0.12;
    衣领圈.position.set(0, 0.03, 0.01);
    this.头部.add(颈部铜球, 衣领圈);

    // 立体雕刻光滑无面圆润人偶脑袋（无嘴、无人眼、无鼻）
    const 头轮廓 = [
      new THREE.Vector2(0.001, 0.03),
      new THREE.Vector2(0.17, 0.06),
      new THREE.Vector2(0.285, 0.15),
      new THREE.Vector2(0.325, 0.27),
      new THREE.Vector2(0.320, 0.41),
      new THREE.Vector2(0.275, 0.53),
      new THREE.Vector2(0.175, 0.61),
      new THREE.Vector2(0.001, 0.64),
    ];
    const 头颅几何 = new THREE.LatheGeometry(头轮廓, 24);
    头颅几何.rotateY(-Math.PI / 2);
    const 头颅 = new THREE.Mesh(头颅几何, 脸皮材);
    头颅.scale.set(1.04, 1.0, 1.03);
    头颅.castShadow = true;
    this.头部.add(头颅);

    // 左右圆耳 + 右耳上方夹着的木工铅笔
    for (const sx of [-1, 1]) {
      const 耳朵 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), 脸皮材);
      耳朵.scale.set(0.48, 1.12, 0.78);
      耳朵.position.set(sx * 0.328, 0.295, 0.01);
      this.头部.add(耳朵);
    }
    const 铅笔杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 6), 安全帽黄橙);
    铅笔杆.rotation.set(Math.PI / 2 - 0.15, 0, -0.08);
    铅笔杆.position.set(0.335, 0.375, 0.04);
    const 铅笔头 = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.042, 6), 木质关节材);
    铅笔头.rotation.x = Math.PI / 2 - 0.15;
    铅笔头.position.set(0.345, 0.395, 0.17);
    const 铅笔橡皮 = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.032, 6), 橡皮粉材);
    铅笔橡皮.rotation.x = Math.PI / 2 - 0.15;
    铅笔橡皮.position.set(0.325, 0.355, -0.09);
    this.头部.add(铅笔杆, 铅笔头, 铅笔橡皮);

    // 环绕脸部的大号双筒装配护目镜（直接戴在无面脸部正前方，纯镜片无任何人类眼球）
    const 镜带 = new THREE.Mesh(new THREE.TorusGeometry(0.336, 0.026, 8, 28), 暗胶材);
    镜带.rotation.x = Math.PI / 2;
    镜带.position.set(0, 0.345, 0.0);
    this.头部.add(镜带);

    this.护目镜枢 = new THREE.Group();
    this.护目镜枢.name = '装配护目镜';
    this.护目镜枢.position.set(0, 0.345, 0.322);

    const 镜桥 = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.085, 4, 8), 黄铜材);
    镜桥.rotation.z = Math.PI / 2;
    this.护目镜枢.add(镜桥);

    for (const sx of [-0.122, 0.122]) {
      const 软垫圈 = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.110, 0.045, 18), 暗胶材);
      软垫圈.rotation.x = Math.PI / 2;
      软垫圈.position.set(sx, 0, -0.018);

      const 镜筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.102, 0.088, 18), 锻钢材);
      镜筒.rotation.x = Math.PI / 2;
      镜筒.position.set(sx, 0, 0.012);
      镜筒.castShadow = true;

      const 铜箍 = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.014, 8, 18), 黄铜材);
      铜箍.position.set(sx, 0, 0.052);

      const 镜底片 = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.014, 18), 护目镜片材);
      镜底片.rotation.x = Math.PI / 2;
      镜底片.position.set(sx, 0, 0.044);

      const 放大内圈 = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.006, 6, 16), 黄铜材);
      放大内圈.position.set(sx, 0, 0.052);

      const 镜面斜光 = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.036, 3, 6), 镜光弧材);
      镜面斜光.position.set(sx - 0.022, 0.028, 0.055);
      镜面斜光.rotation.z = -0.92;

      this.护目镜枢.add(软垫圈, 镜筒, 铜箍, 镜底片, 放大内圈, 镜面斜光);
    }
    this.头部.add(this.护目镜枢);

    // 露出帽檐的短发簇 + 两侧圆润鬓角 + 后脑发尾
    for (const [fx, fy, fz, rz] of [
      [-0.14, 0.49, 0.25, 0.42],
      [0.0, 0.51, 0.27, 0.10],
      [0.14, 0.49, 0.25, -0.42],
    ]) {
      const 刘海簇 = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.12, 10), 深褐发材);
      刘海簇.position.set(fx, fy, fz);
      刘海簇.rotation.set(Math.PI * 0.72, 0, rz);
      this.头部.add(刘海簇);
    }
    for (const sx of [-1, 1]) {
      const 鬓角 = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.085, 5, 10), 深褐发材);
      鬓角.scale.set(0.76, 1.0, 1.28);
      鬓角.position.set(sx * 0.305, 0.38, 0.08);
      this.头部.add(鬓角);
    }
    const 后脑发簇 = new THREE.Mesh(new THREE.SphereGeometry(0.316, 22, 16), 深褐发材);
    后脑发簇.scale.set(1.00, 0.90, 0.96);
    后脑发簇.position.set(0, 0.33, -0.068);
    后脑发簇.castShadow = true;
    this.头部.add(后脑发簇);

    const 后发尾几 = new THREE.CapsuleGeometry(0.052, 0.11, 6, 12);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      const ang = Math.PI + u * 0.92;
      const 发尾 = new THREE.Mesh(后发尾几, 深褐发材);
      发尾.scale.set(1.05, 1.02 - Math.abs(u) * 0.16, 0.78);
      发尾.position.set(
        Math.sin(ang) * 0.275,
        0.18 + Math.abs(u) * 0.025,
        Math.cos(ang) * 0.275 - 0.062
      );
      发尾.rotation.x = 0.22;
      发尾.rotation.z = -u * 0.12;
      this.头部.add(发尾);
    }

    // 亮橙黄车间安全鸭舌帽 + 正面“装”字圆形工徽
    this.帽枢 = new THREE.Group();
    this.帽枢.name = '安全工装帽';
    this.帽枢.position.set(0, 0.465, -0.01);
    this.帽枢.rotation.x = -0.10;

    const 帽壳 = new THREE.Mesh(
      new THREE.SphereGeometry(0.348, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      安全帽黄橙
    );
    帽壳.scale.set(1.03, 0.88, 1.06);
    帽壳.castShadow = true;
    this.帽枢.add(帽壳);

    const 帽脊 = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.42, 6, 10), 安全帽黄橙);
    帽脊.rotation.x = Math.PI / 2;
    帽脊.position.set(0, 0.282, -0.01);
    this.帽枢.add(帽脊);

    const 帽檐形 = new THREE.Shape();
    帽檐形.moveTo(-0.26, 0.0);
    帽檐形.quadraticCurveTo(0, 0.34, 0.26, 0.0);
    帽檐形.quadraticCurveTo(0, 0.08, -0.26, 0.0);
    const 帽檐几何 = new THREE.ExtrudeGeometry(帽檐形, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    帽檐几何.rotateX(Math.PI / 2 + 0.08);
    const 帽檐 = new THREE.Mesh(帽檐几何, 暗胶材);
    帽檐.position.set(0, 0.032, 0.28);
    帽檐.castShadow = true;
    this.帽枢.add(帽檐);

    const 帽徽 = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.022, 16), 帽徽材);
    帽徽.rotation.x = Math.PI / 2 - 0.32;
    帽徽.rotation.y = Math.PI / 2;
    帽徽.position.set(0, 0.19, 0.305);
    this.帽枢.add(帽徽);

    this.头部.add(this.帽枢);
    this.上身枢.add(this.头部);

    // ------------------------------------------
    // 3. 贴合肩线流线肌理双臂、圆润工装手套与右手紧握大扳手
    // ------------------------------------------
    const 短袖几何 = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.085),
        new THREE.Vector2(0.095, 0.070),
        new THREE.Vector2(0.116, 0.0),
        new THREE.Vector2(0.125, -0.11),
        new THREE.Vector2(0.136, -0.19),
        new THREE.Vector2(0.001, -0.195),
      ],
      18
    );
    const 上臂轮廓 = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.082, -0.03),
      new THREE.Vector2(0.088, -0.16),
      new THREE.Vector2(0.078, -0.34),
      new THREE.Vector2(0.068, -0.47),
      new THREE.Vector2(0.001, -0.50),
    ];
    const 上臂几何 = new THREE.LatheGeometry(上臂轮廓, 16);
    const 前臂轮廓 = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.072, -0.04),
      new THREE.Vector2(0.078, -0.16),
      new THREE.Vector2(0.065, -0.32),
      new THREE.Vector2(0.056, -0.44),
      new THREE.Vector2(0.001, -0.46),
    ];
    const 前臂几何 = new THREE.LatheGeometry(前臂轮廓, 16);

    const 建臂 = (x: number, 是否右手: boolean) => {
      const 肩组 = new THREE.Group();
      肩组.position.set(x, 0.56, 0.03);

      const 短袖套 = new THREE.Mesh(短袖几何, 工作衫材);
      短袖套.rotation.z = x < 0 ? 0.14 : -0.14;
      短袖套.castShadow = true;
      肩组.add(短袖套);

      const 肩衬 = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), 黄铜材);
      肩组.add(肩衬);

      const 上臂长 = 0.50;
      const 上臂 = new THREE.Mesh(上臂几何, 木质关节材);
      上臂.castShadow = true;
      肩组.add(上臂);

      const 肘组 = new THREE.Group();
      肘组.position.y = -上臂长;
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), 黄铜材);
      肘组.add(肘球);

      const 前臂长 = 0.46;
      const 前臂 = new THREE.Mesh(前臂几何, 木质关节材);
      前臂.castShadow = true;
      肘组.add(前臂);

      // 工装防滑橡胶手套（圆润护腕、圆角掌体、五指自然握拳）
      const 手套腕 = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.064, 0.085, 14), 扳手胶把材);
      手套腕.position.y = -前臂长 + 0.04;
      const 手掌 = new THREE.Mesh(创建圆角方体几何(0.125, 0.122, 0.105, 0.044, 6, 3), 深灰手套材);
      手掌.position.set(0, -前臂长 - 0.035, 0.01);
      手掌.castShadow = true;
      const 拇指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.052, 4, 8), 深灰手套材);
      拇指.position.set(x < 0 ? 0.062 : -0.062, -前臂长 - 0.025, 0.048);
      拇指.rotation.set(0.75, 0, x < 0 ? -0.3 : 0.3);
      肘组.add(手套腕, 手掌, 拇指);

      for (let fi = 0; fi < 4; fi++) {
        const fx = (fi - 1.5) * 0.028;
        const 弯指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.048, 4, 8), 深灰手套材);
        弯指.position.set(fx, -前臂长 - 0.095, 0.026);
        弯指.rotation.x = 0.72;
        肘组.add(弯指);
      }

      if (是否右手) {
        const 扳手挂枢 = new THREE.Group();
        扳手挂枢.position.set(0.015, -前臂长 - 0.05, 0.02);
        扳手挂枢.rotation.set(Math.PI / 2 + 0.26, 0, -0.06);
        扳手挂枢.scale.setScalar(扳手倍率);
        const 扳手实体 = this.创建大扳手组(锻钢材, 扳手胶把材, 黄铜材, 暗胶材);
        扳手挂枢.add(扳手实体);
        肘组.add(扳手挂枢);
        this.大扳手枢 = 扳手挂枢;
      } else {
        // 左手掌托着自己组装好的小巧木头机械娃娃
        const 娃娃挂枢 = new THREE.Group();
        娃娃挂枢.position.set(-0.01, -前臂长 - 0.04, 0.065);
        娃娃挂枢.rotation.set(Math.PI / 2, -0.42, 0.05);
        娃娃挂枢.scale.setScalar(娃娃倍率);
        const 娃娃实体 = this.创建木头机械娃娃组(
          娃娃浅木材,
          娃娃核桃木材,
          黄铜材,
          娃娃黑扣材,
          娃娃高光白材,
          娃娃亮红材
        );
        娃娃挂枢.add(娃娃实体);
        肘组.add(娃娃挂枢);
        this.娃娃枢 = 娃娃挂枢;
      }

      肩组.add(肘组);
      this.上身枢.add(肩组);
      return { 肩组, 肘组 };
    };

    const 臂左 = 建臂(-0.355, false);
    const 臂右 = 建臂(0.355, true);
    this.肩左 = 臂左.肩组;
    this.肘左 = 臂左.肘组;
    this.肩右 = 臂右.肩组;
    this.肘右 = 臂右.肘组;

    // ------------------------------------------
    // 4. 立体雕花肌肉腿 + 牛仔短裤卷边 + 铜关节 + 圆润流线工装跑鞋
    // ------------------------------------------
    const 大腿轮廓点 = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.145, -大腿长 * 0.04),
      new THREE.Vector2(0.165, -大腿长 * 0.30),
      new THREE.Vector2(0.148, -大腿长 * 0.62),
      new THREE.Vector2(0.112, -大腿长 * 0.90),
      new THREE.Vector2(0.095, -大腿长 * 0.98),
      new THREE.Vector2(0.001, -大腿长),
    ];
    const 大腿几何 = new THREE.LatheGeometry(大腿轮廓点, 18);
    大腿几何.scale(0.95, 1.0, 1.08);

    const 小腿轮廓点 = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.105, -小腿长 * 0.05),
      new THREE.Vector2(0.132, -小腿长 * 0.32),
      new THREE.Vector2(0.105, -小腿长 * 0.64),
      new THREE.Vector2(0.072, -小腿长 * 0.92),
      new THREE.Vector2(0.068, -小腿长),
      new THREE.Vector2(0.001, -小腿长),
    ];
    const 小腿几何 = new THREE.LatheGeometry(小腿轮廓点, 18);
    小腿几何.scale(0.94, 1.0, 1.08);

    const 裤管几何 = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.02),
        new THREE.Vector2(0.168, 0.0),
        new THREE.Vector2(0.175, -大腿长 * 0.22),
        new THREE.Vector2(0.166, -大腿长 * 0.40),
        new THREE.Vector2(0.001, -大腿长 * 0.41),
      ],
      18
    );

    // 立体防滑中底轮廓（严格保持足底 y = 0）
    const 鞋底轮廓 = new THREE.Shape();
    鞋底轮廓.moveTo(-0.30, 0.015);
    鞋底轮廓.lineTo(-0.24, 0.0);
    鞋底轮廓.lineTo(0.24, 0.0);
    鞋底轮廓.quadraticCurveTo(0.36, 0.008, 0.40, 0.055);
    鞋底轮廓.lineTo(0.38, 0.095);
    鞋底轮廓.quadraticCurveTo(0.22, 0.078, 0.04, 0.076);
    鞋底轮廓.quadraticCurveTo(-0.14, 0.088, -0.30, 0.095);
    鞋底轮廓.closePath();
    const 中底几何 = new THREE.ExtrudeGeometry(鞋底轮廓, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.010,
      bevelSegments: 2,
    });
    中底几何.rotateY(-Math.PI / 2);
    中底几何.translate(0.14, 0, 0);

    const 鞋身几何 = 创建圆角方体几何(0.255, 0.145, 0.41, 0.068, 6, 3);
    const 鞋舌几何 = 创建圆角方体几何(0.135, 0.105, 0.055, 0.024, 5, 2);

    const 建腿 = (x: number) => {
      const 腿根 = new THREE.Group();
      腿根.position.set(x, 胯高, 0);

      const 髋 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), 工装牛仔材);
      腿根.add(髋);

      // 工装牛仔短裤管与裤脚卷边
      const 裤管 = new THREE.Mesh(裤管几何, 工装牛仔材);
      裤管.castShadow = true;
      const 裤脚卷边 = new THREE.Mesh(new THREE.TorusGeometry(0.164, 0.024, 8, 16), 工装牛仔材);
      裤脚卷边.rotation.x = Math.PI / 2;
      裤脚卷边.position.y = -大腿长 * 0.40;
      腿根.add(裤管, 裤脚卷边);

      const 大腿 = new THREE.Mesh(大腿几何, 木质关节材);
      大腿.castShadow = true;
      腿根.add(大腿);

      const 膝盖组 = new THREE.Group();
      膝盖组.position.y = -大腿长;
      const 膝轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.19, 14), 黄铜材);
      膝轴.rotation.z = Math.PI / 2;
      const 护膝盖 = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), 深灰手套材);
      护膝盖.scale.set(0.95, 1.08, 0.72);
      护膝盖.position.set(0, 0, 0.064);
      膝盖组.add(膝轴, 护膝盖);

      const 小腿柱 = new THREE.Mesh(小腿几何, 木质关节材);
      小腿柱.castShadow = true;
      膝盖组.add(小腿柱);

      // 立体红橙白工装跑鞋组（鞋底严格以 y=0 为底）
      const 鞋组 = new THREE.Group();
      鞋组.position.set(0, -小腿长, 0.02);

      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), 黄铜材);
      踝球.position.set(0, 0.09, -0.02);
      鞋组.add(踝球);

      const 鞋底 = new THREE.Mesh(中底几何, 橡胶白);
      鞋底.castShadow = true;
      鞋底.receiveShadow = true;

      const 鞋跟罩 = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.142, 0.16, 14), 跑鞋红橙);
      鞋跟罩.position.set(0, 0.155, -0.15);
      鞋跟罩.castShadow = true;

      const 鞋身 = new THREE.Mesh(鞋身几何, 跑鞋红橙);
      鞋身.position.set(0, 0.142, 0.035);
      鞋身.castShadow = true;

      const 鞋背坡 = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.128, 0.28, 12), 跑鞋红橙);
      鞋背坡.rotation.x = Math.PI / 2 + 0.24;
      鞋背坡.scale.set(1.05, 1.0, 0.65);
      鞋背坡.position.set(0, 0.135, 0.16);

      const 鞋头 = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), 暗胶材);
      鞋头.scale.set(1.02, 0.56, 1.15);
      鞋头.position.set(0, 0.098, 0.275);

      const 鞋舌 = new THREE.Mesh(鞋舌几何, 橡胶白);
      鞋舌.position.set(0, 0.215, 0.095);
      鞋舌.rotation.x = -0.58;

      for (let li = 0; li < 3; li++) {
        const 鞋带 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.13, 3, 6), 橡胶白);
        鞋带.rotation.z = Math.PI / 2;
        鞋带.position.set(0, 0.195 - li * 0.024, 0.105 + li * 0.055);
        鞋组.add(鞋带);
      }

      for (const sx of [-1, 1]) {
        const 侧条 = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.25, 3, 6), 安全帽黄橙);
        侧条.rotation.x = Math.PI / 2 - 0.14;
        侧条.position.set(sx * 0.128, 0.135, 0.03);
        鞋组.add(侧条);
      }

      鞋组.add(鞋底, 鞋跟罩, 鞋身, 鞋背坡, 鞋头, 鞋舌);
      膝盖组.add(鞋组);
      腿根.add(膝盖组);
      this.躯干.add(腿根);

      return { 腿根, 大腿, 膝盖组, 小腿柱, 鞋组 };
    };

    const 左 = 建腿(-0.22);
    const 右 = 建腿(0.22);
    this.腿左 = 左.腿根;
    this.大腿左 = 左.大腿;
    this.小腿左 = 左.膝盖组;
    this.小腿柱左 = 左.小腿柱;
    this.鞋左 = 左.鞋组;

    this.腿右 = 右.腿根;
    this.大腿右 = 右.大腿;
    this.小腿右 = 右.膝盖组;
    this.小腿柱右 = 右.小腿柱;
    this.鞋右 = 右.鞋组;

    // ------------------------------------------
    // 5. 跑鞋空间拖尾残影队列（8组，流线圆角鞋影）
    // ------------------------------------------
    const 影底几 = 创建圆角方体几何(0.30, 0.07, 0.70, 0.032, 4, 2);
    const 影面几 = 创建圆角方体几何(0.28, 0.16, 0.58, 0.055, 4, 2);
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材红 = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 材白 = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影底 = new THREE.Mesh(影底几, 材白);
      影底.position.set(0, 0.035, 0.05);
      const 影面 = new THREE.Mesh(影面几, 材红);
      影面.position.set(0, 0.15, 0.02);
      残影组.add(影底, 影面);
      残影组.visible = false;
      this.模型组.add(残影组);
      this.标记非导出特效(残影组);

      this.残影队列.push({
        mesh: 残影组,
        材质红: 材红,
        材质白: 材白,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 999,
        寿命: 0.32,
      });
    }

    // ------------------------------------------
    // 6. 氨气/连喷全身向后拖尾渐变残影队列（含工装帽檐与右手大扳手轮廓）
    // ------------------------------------------
    const 影骨盆几 = new THREE.CylinderGeometry(0.28, 0.33, 0.34, 12);
    const 影胸腔几 = 胸腔几何;
    const 影头几 = new THREE.SphereGeometry(0.32, 12, 10);
    const 影帽壳几 = new THREE.SphereGeometry(0.35, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const 影帽檐几 = 创建圆角方体几何(0.44, 0.04, 0.22, 0.018, 4, 1);
    const 影上臂几 = 上臂几何;
    const 影前臂几 = 前臂几何;
    const 影拳头几 = new THREE.SphereGeometry(0.085, 8, 8);
    const 影扳手柄几 = new THREE.CapsuleGeometry(0.048, 0.72, 4, 8);
    const 影扳手头几 = new THREE.TorusGeometry(0.11, 0.038, 6, 12, Math.PI * 1.45);
    const 影娃娃身几 = new THREE.CylinderGeometry(0.072, 0.080, 0.16, 10);
    const 影娃娃头几 = new THREE.SphereGeometry(0.105, 9, 8);
    const 影大腿几 = new THREE.CylinderGeometry(0.15, 0.10, 大腿长, 10);
    const 影小腿几 = new THREE.CylinderGeometry(0.115, 0.07, 小腿长, 10);
    const 影鞋几 = 创建圆角方体几何(0.26, 0.19, 0.64, 0.06, 4, 2);

    this.全身残影队列 = [];
    for (let i = 0; i < 10; i++) {
      const 外组 = new THREE.Group();
      const 影材 = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影躯干 = new THREE.Group();
      外组.add(影躯干);

      const 影盆 = new THREE.Mesh(影骨盆几, 影材);
      影盆.position.y = 胯高;
      影躯干.add(影盆);

      const 影上身 = new THREE.Group();
      影上身.position.set(0, 胯高 + 0.19, 0);
      const 影胸 = new THREE.Mesh(影胸腔几, 影材);
      影上身.add(影胸);
      影躯干.add(影上身);

      const 影头组 = new THREE.Group();
      影头组.position.set(0, 0.84, 0.04);
      const 影头体 = new THREE.Mesh(影头几, 影材);
      影头体.position.y = 0.33;
      const 影帽壳 = new THREE.Mesh(影帽壳几, 影材);
      影帽壳.position.set(0, 0.46, -0.01);
      影帽壳.rotation.x = -0.16;
      const 影帽檐 = new THREE.Mesh(影帽檐几, 影材);
      影帽檐.position.set(0, 0.49, 0.34);
      影帽檐.rotation.x = -0.10;
      影头组.add(影头体, 影帽壳, 影帽檐);
      影上身.add(影头组);

      const 建影臂 = (x: number, 带扳手: boolean) => {
        const 肩 = new THREE.Group();
        肩.position.set(x, 0.56, 0.03);
        const 上 = new THREE.Mesh(影上臂几, 影材);
        肩.add(上);
        const 肘 = new THREE.Group();
        肘.position.y = -0.50;
        const 前 = new THREE.Mesh(影前臂几, 影材);
        const 拳 = new THREE.Mesh(影拳头几, 影材);
        拳.position.set(0, -0.50, 0.01);
        肘.add(前, 拳);
        if (带扳手) {
          const 影扳组 = new THREE.Group();
          影扳组.position.set(0.015, -0.51, 0.02);
          影扳组.rotation.set(Math.PI / 2 + 0.26, 0, -0.06);
          影扳组.scale.setScalar(扳手倍率);
          const 影柄 = new THREE.Mesh(影扳手柄几, 影材);
          影柄.position.y = 0.06;
          const 影头 = new THREE.Mesh(影扳手头几, 影材);
          影头.position.y = 0.44;
          影扳组.add(影柄, 影头);
          肘.add(影扳组);
        } else {
          const 影娃组 = new THREE.Group();
          影娃组.position.set(-0.01, -0.50, 0.065);
          影娃组.rotation.set(Math.PI / 2, -0.42, 0.05);
          影娃组.scale.setScalar(娃娃倍率);
          const 影娃身 = new THREE.Mesh(影娃娃身几, 影材);
          影娃身.position.y = 0.205;
          const 影娃头 = new THREE.Mesh(影娃娃头几, 影材);
          影娃头.position.y = 0.38;
          影娃组.add(影娃身, 影娃头);
          肘.add(影娃组);
        }
        肩.add(肘);
        影上身.add(肩);
        return { 肩, 肘 };
      };
      const 影臂左 = 建影臂(-0.355, false);
      const 影臂右 = 建影臂(0.355, true);

      const 建影腿 = (x: number) => {
        const 腿 = new THREE.Group();
        腿.position.set(x, 胯高, 0);
        const 大 = new THREE.Mesh(影大腿几, 影材);
        大.position.y = -大腿长 / 2;
        腿.add(大);
        const 小 = new THREE.Group();
        小.position.y = -大腿长;
        const 小柱 = new THREE.Mesh(影小腿几, 影材);
        小柱.position.y = -小腿长 / 2;
        小.add(小柱);
        const 鞋 = new THREE.Group();
        鞋.position.set(0, -小腿长, 0.02);
        const 鞋体 = new THREE.Mesh(影鞋几, 影材);
        鞋体.position.set(0, 0.11, 0.05);
        鞋.add(鞋体);
        小.add(鞋);
        腿.add(小);
        影躯干.add(腿);
        return { 腿, 小, 鞋 };
      };
      const 影腿左 = 建影腿(-0.22);
      const 影腿右 = 建影腿(0.22);

      外组.visible = false;
      this.模型组.add(外组);
      this.标记非导出特效(外组);

      this.全身残影队列.push({
        mesh: 外组,
        材质: 影材,
        躯干: 影躯干,
        上身枢: 影上身,
        头部: 影头组,
        肩左: 影臂左.肩,
        肘左: 影臂左.肘,
        肩右: 影臂右.肩,
        肘右: 影臂右.肘,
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
        初始透明度: 0.42,
        存活时间: 999,
        寿命: 0.22,
      });
    }

    // ------------------------------------------
    // 7. 组装员左右工装鞋漂移触点（留交替红橙鞋擦痕 + 扬尘）
    // ------------------------------------------
    this.漂移触点组 = [];
    for (const [后缀, 鞋组] of [
      ['shoe-l', this.鞋左],
      ['shoe-r', this.鞋右],
    ] as const) {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.015, 0.04);
      鞋组.add(触点);
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点: 触点,
        贴地: true,
        宽: 0.15,
        轨色: [0.80, 0.26, 0.14],
        烟色: [0.88, 0.78, 0.62],
        烟起大: 0.9,
        烟终大: 2.5,
        烟频: 38,
        烟浓: 0.38,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const 比例 = this.参数.腿长倍率 || 1.0;
    const 大腿长 = 0.72 * 比例;
    const 小腿长 = 0.70 * 比例;
    const 胯高 = 大腿长 + 小腿长;
    this.模型组.scale.set(1, 1, 1);
    this.躯干.rotation.set(0, 0, 0);
    this.躯干.position.set(0, 0, 0);
    this.躯干.scale.set(1, 1, 1);
    this.上身枢.rotation.set(0, 0, 0);
    this.上身枢.position.set(0, 胯高 + 0.19, 0);
    this.大扳手枢.rotation.set(Math.PI / 2 + 0.26, 0, -0.06);
    this.娃娃枢.rotation.set(Math.PI / 2, -0.48, 0.08);

    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候 = 是嘲讽 || 是笑话 || 是跳舞;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 0.72) / 0.72;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 踢伸 = 踹相.蹬腿度;
    const 普攻蓄 = 是普攻 && 捣相 < 0.28 ? Math.sin((捣相 / 0.28) * Math.PI) : 0;
    const 普攻突 = 是普攻 && 捣相 >= 0.24 && 捣相 <= 0.78 ? Math.sin(((捣相 - 0.24) / 0.54) * Math.PI) : 0;
    const 重创 = this.步进重创状态(dt);

    if (是捣乱) {
      this.更新攻击轨迹(true, 攻向, 捣相, 0xf97316, 0xfde047, 1.75, 1.32, 0.02);
    } else if (是普攻) {
      this.更新攻击轨迹(true, -1, 捣相, 0xf97316, 0xfef08a, 1.55, 1.48, 0.92);
    } else {
      this.更新攻击轨迹(false, 0, 0, 0xf97316, 0xfde047, 1.75, 1.32, 0.02);
    }

    const 展示台跑 = !环境 && (this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' || 是转弯);
    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在运动 = (有效速 > 0.5 || (this.当前动作 !== '待机' && !是等候 && !是死亡 && !是吟唱 && this.当前动作 !== '眩晕')) && !是飞天 && !是捣乱 && !是普攻 && !是复位 && !是死亡 && !是吟唱;
    const 正在跑动 =
      (有效速 > 0.5 || this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' || 是转弯) &&
      this.当前动作 !== '急停' &&
      !是等候 &&
      this.当前动作 !== '庆祝' &&
      this.当前动作 !== '眩晕' &&
      this.当前动作 !== '失控' &&
      !是飞天 &&
      !是捣乱 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;

    const 侧偏 = 惯性态.有效侧偏 * 0.72;
    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 喷火步频倍率 = 是大喷 ? 1.95 : 是双喷 ? 1.65 : 是小喷 ? 1.35 : 1.0;
    const 频 = 正在运动 ? Math.max(6.2, Math.min(14.5, 6.2 + (有效速 / 34) * 8.0)) : 2.5;
    const 实际频 = 频 * 喷火步频倍率;
    if (正在跑动) {
      this.步态相位 += dt * 实际频;
    }
    const 实际相位 = 正在跑动 ? this.步态相位 : 时间 * 实际频;

    // 头部惯性摆动 + 护目镜颠动神态
    if (this.头部) {
      this.头部.position.x = 惯性态.离心甩 * 0.08 + 惯性态.横震 * 0.05;
      this.头部.position.y = 0.84;
      this.头部.rotation.z = -惯性态.离心甩 * 0.24 - 惯性态.横震 * 0.16;
      this.头部.rotation.y = 0;
      if (正在运动) {
        this.头部.position.z = 0.04 + Math.sin(实际相位 * 2) * 0.06 + 惯性态.纵拉 * 0.04;
        this.头部.rotation.x = Math.sin(实际相位 * 2) * 0.09 - 惯性态.纵拉 * 0.12;
      } else {
        this.头部.position.z = 0.04;
        this.头部.rotation.x = -惯性态.纵拉 * 0.12;
      }

      // 护目镜在狂奔、大加速或挨揍眩晕时跟着微微上下晃斜
      this.护目镜枢.rotation.x = (是大喷 ? 0.08 : 0) + (重创.激活 ? Math.sin(t * 24) * 0.14 : 0);
      this.护目镜枢.rotation.z = this.当前动作 === '眩晕' || this.当前动作 === '失控' ? Math.sin(t * 18) * 0.16 : 0;
    }

    switch (this.当前动作) {
      case '待机':
        if (!正在运动) {
          this.躯干.position.y = Math.sin(时间 * 2.5) * 0.02;
          this.上身枢.rotation.x = 0.05;
          this.头部.rotation.y = Math.sin(时间 * 1.1) * 0.24 - 0.12;
        }
        break;
      case '嘲讽': {
        this.躯干.position.y = 0.03 + Math.sin(t * 6.2) * 0.025;
        this.躯干.rotation.y = Math.sin(t * 3.1) * 0.30;
        this.上身枢.rotation.x = -0.06;
        this.头部.rotation.y = Math.sin(t * 6.2) * 0.50;
        this.头部.rotation.z = Math.cos(t * 6.2) * 0.12;
        // 左手举起小木头机械娃娃显摆、右手炫耀挥舞大扳手挑衅
        this.肩左.rotation.set(-0.55 + Math.sin(t * 6.2) * 0.08, 0.15, -0.32);
        this.肩右.rotation.set(-0.95 + Math.sin(t * 9.0) * 0.35, -0.30, -0.35);
        this.肘左.rotation.set(-1.05, 0, 0);
        this.肘右.rotation.set(-1.35 + Math.cos(t * 9.0) * 0.25, 0, 0);
        this.腿左.rotation.set(0.12, 0, -0.08);
        this.小腿左.rotation.set(0.35, 0, 0);
        this.腿右.rotation.set(-0.06, 0, 0.08);
        this.小腿右.rotation.set(0.18, 0, 0);
        this.鞋左.rotation.set(-0.35, 0, 0);
        this.鞋右.rotation.set(0, 0, 0);
        break;
      }
      case '笑话': {
        const 抖 = Math.sin(t * 14);
        this.躯干.position.y = 0.02 + Math.abs(抖) * 0.04;
        this.躯干.rotation.y = 0;
        this.上身枢.rotation.x = 0.14 + 抖 * 0.08;
        this.头部.rotation.y = Math.sin(t * 6) * 0.28;
        this.肩左.rotation.set(-0.35 + 抖 * 0.45, 0.3, -0.25);
        this.肩右.rotation.set(-0.55 - 抖 * 0.45, -0.25, 0.25);
        this.肘左.rotation.set(-1.45, 0, 0);
        this.肘右.rotation.set(-1.35, 0, 0);
        this.腿左.rotation.set(抖 * 0.22, 0, -0.05);
        this.小腿左.rotation.set(0.30 + Math.max(0, 抖) * 0.65, 0, 0);
        this.腿右.rotation.set(-抖 * 0.22, 0, 0.05);
        this.小腿右.rotation.set(0.30 + Math.max(0, -抖) * 0.65, 0, 0);
        this.鞋左.rotation.set(-0.20, 0, 0);
        this.鞋右.rotation.set(-0.20, 0, 0);
        break;
      }
      case '跳舞': {
        const 拍 = Math.sin(t * 8.0);
        const 蹦 = Math.abs(拍);
        this.躯干.position.y = 蹦 * 0.14;
        this.躯干.rotation.y = Math.sin(t * 4.0) * 0.36;
        this.上身枢.rotation.z = 拍 * 0.22;
        this.头部.rotation.z = -拍 * 0.26;
        this.肩左.rotation.set(-1.35 + 拍 * 0.65, 0.2, -0.55);
        this.肩右.rotation.set(-1.45 - 拍 * 0.65, -0.2, 0.55);
        this.肘左.rotation.set(-1.1, 0, 0);
        this.肘右.rotation.set(-0.95, 0, 0);
        this.大扳手枢.rotation.z = 拍 * 0.35;
        this.腿左.rotation.set(-0.32 - Math.max(0, 拍) * 0.42, 0, -0.10);
        this.小腿左.rotation.set(0.62, 0, 0);
        this.腿右.rotation.set(-0.32 - Math.max(0, -拍) * 0.42, 0, 0.10);
        this.小腿右.rotation.set(0.62, 0, 0);
        this.鞋左.rotation.set(-0.25, 0, 0);
        this.鞋右.rotation.set(-0.25, 0, 0);
        break;
      }
      case '左拐':
      case '右拐':
        this.躯干.rotation.z = -侧偏 * 0.34;
        this.躯干.rotation.y = 侧偏 * 0.18;
        this.头部.rotation.y = 侧偏 * 0.28;
        break;
      case '急停':
        this.躯干.rotation.x = -0.12;
        this.上身枢.rotation.x = Math.sin(t * 14) * Math.exp(-t * 4) * 0.45 - 0.18;
        this.头部.position.z = 0.16;
        this.躯干.position.y = -0.12;
        break;
      case '眩晕':
        this.头部.rotation.z = Math.sin(t * 9) * 0.58;
        this.头部.rotation.x = Math.cos(t * 7) * 0.34;
        break;
      case '小加速':
      case '中加速':
      case '大加速':
        break;
      case '失控':
        this.躯干.rotation.z = Math.sin(t * 30) * Math.exp(-t * 5) * 0.65;
        this.头部.position.y = 0.84 + Math.sin(t * 22) * 0.18;
        this.躯干.position.y = 0.22;
        break;
      case '庆祝':
        this.头部.rotation.y = Math.sin(t * 8) * 0.55;
        this.躯干.rotation.y = Math.sin(t * 6.5) * 0.42;
        this.上身枢.rotation.x = -0.22;
        this.躯干.position.y = 0.28 + Math.abs(Math.sin(t * 5.5)) * 0.36;
        break;
      case '滞空':
        this.躯干.position.y = (环境?.飞行高度 || 1.08) + Math.sin(t * 4.5) * 0.16;
        this.躯干.rotation.x = 0.22 + Math.sin(t * 3.8) * 0.08;
        this.上身枢.rotation.x = 0.24;
        this.头部.rotation.x = -0.24;
        break;
      case '左攻击':
      case '右攻击':
        this.躯干.position.y = -0.06 * 踹相.抬腿度 + 踢伸 * 0.24;
        this.躯干.position.x = -攻向 * 0.12 * 踹相.扭胯度 - 攻向 * 0.22 * 踢伸;
        this.躯干.rotation.z = 攻向 * (0.16 * 踹相.扭胯度 + 0.44 * 踢伸);
        this.躯干.rotation.y = 攻向 * (-0.20 * 踹相.扭胯度 - 0.16 * 踢伸);
        this.上身枢.rotation.z = 攻向 * 0.18 * 踢伸;
        this.头部.rotation.y = 攻向 * (0.35 + 0.42 * 踢伸);
        this.头部.rotation.z = -攻向 * 0.22 * 踢伸;
        break;
      case '普通攻击':
        // 蓄力后仰高举大扳手 -> 猛向前(+Z)劈砸下去！
        this.躯干.position.z = -0.20 * 普攻蓄 + 0.60 * 普攻突;
        this.躯干.position.y = -0.08 * 普攻蓄 + 0.06 * 普攻突;
        this.躯干.rotation.y = -0.45 * 普攻蓄 + 0.38 * 普攻突;
        this.上身枢.rotation.x = -0.22 * 普攻蓄 + 0.48 * 普攻突;
        this.头部.rotation.y = 0.28 * 普攻蓄 - 0.22 * 普攻突;
        break;
      case '死亡': {
        const 亡 = 计算倒地曲线(this.动作计时, 0.80);
        const 蓄 = 亡.蓄;
        const d = 亡.终倒;
        const 弹 = 亡.弹;
        this.躯干.rotation.set(0.24 * 蓄 - 1.42 * d, 0.10 * d, 0.12 * d);
        this.躯干.position.y = -0.08 * 蓄 + 0.18 * d + 0.06 * 弹;
        this.上身枢.rotation.x = 0.26 * 蓄 - 0.10 * d;
        this.头部.rotation.set(-0.18 * 蓄 + 0.22 * d, 0.38 * d, 0.34 * d);
        break;
      }
      case '吟唱':
        this.躯干.position.y = 0.04 + Math.sin(t * 2.8) * 0.03;
        this.上身枢.rotation.x = -0.18 + Math.sin(t * 2.4) * 0.06;
        this.上身枢.rotation.z = Math.sin(t * 2.2) * 0.10;
        this.头部.rotation.x = -0.30;
        this.头部.rotation.z = Math.sin(t * 2.6) * 0.14;
        break;
      case '复活': {
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          if (!环境) {
            this.躯干.position.x = -1.75 * (1 - e);
            this.躯干.position.y = Math.sin(p * Math.PI) * 1.75;
          }
          this.躯干.rotation.set((1 - e) * 0.35, (1 - e) * 1.2, Math.sin(位 * 18) * 0.28);
          this.上身枢.position.y = 胯高 + 0.21 + (1 - e) * 0.24;
          this.上身枢.rotation.z = Math.cos(位 * 20) * 0.34;
          this.头部.position.y = 0.84 + (1 - e) * 0.24;
        } else if (位 < 0.86) {
          const s = Math.sin(((位 - 0.68) / 0.18) * Math.PI);
          this.躯干.position.y = -0.18 * s;
          this.躯干.rotation.set(0.20 * s, 0, Math.sin(位 * 44) * 0.14 * s);
          this.上身枢.rotation.x = 0.38 * s;
          this.头部.position.y = 0.84 - 0.08 * s;
        } else {
          const r = 1 - (位 - 0.86) / 0.14;
          this.躯干.position.y = Math.sin(r * Math.PI) * 0.12;
          this.上身枢.rotation.x = -r * 0.14;
          this.头部.rotation.y = Math.sin(r * Math.PI * 2) * 0.18;
        }
        break;
      }
    }

    if (正在跑动) {
      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.12)), 0.78);
      const 滞空高 = 是大喷 ? 0.28 : 是双喷 ? 0.24 : 是小喷 ? 0.21 : Math.min(0.20, 0.15 + (有效速 / 45) * 0.05);
      this.躯干.position.y += -0.03 + 腾空波 * 滞空高;

      this.躯干.rotation.x = 是大喷 ? 0.16 : 是双喷 ? 0.14 : 是小喷 ? 0.11 : 0.08;
      const 基础前倾 = 0.24 + (有效速 / 60) * 0.08;
      const 冲刺前倾 = 是大喷 ? 0.56 : 是双喷 ? 0.46 : 是小喷 ? 0.36 : 基础前倾;
      this.上身枢.rotation.x = 冲刺前倾;
      if (!是转弯) {
        this.躯干.rotation.y = Math.cos(this.步态相位) * (是大喷 ? 0.04 : 0.08);
      }
      if (this.头部) {
        this.头部.rotation.x = -(this.上身枢.rotation.x * 0.58) + Math.sin(this.步态相位 * 2) * 0.09;
      }
    }

    // 急转弯与加减速惯性畸变
    if (!是等候 && !是捣乱 && !是普攻 && !是复位 && !是死亡 && !是吟唱) {
      const 原始侧倾 = this.躯干.rotation.z + 惯性态.离心甩 * 0.26 - 侧偏 * 0.16 + 惯性态.横震 * 0.12;
      const 侧倾上限 = this.当前动作 === '失控' || this.当前动作 === '眩晕' ? 0.48 : 0.32;
      this.躯干.rotation.z = Math.max(-侧倾上限, Math.min(侧倾上限, 原始侧倾));
      this.躯干.rotation.y += Math.max(-0.36, Math.min(0.36, 侧偏 * 0.20 - 惯性态.离心甩 * 0.14));
      this.躯干.rotation.x = Math.max(-0.30, Math.min(0.28, this.躯干.rotation.x + 惯性态.纵拉 * 0.06));
      this.躯干.position.x += Math.max(-0.34, Math.min(0.34, 惯性态.离心甩 * 0.18 + 惯性态.横震 * 0.06));

      this.上身枢.rotation.z = Math.max(-0.34, Math.min(0.34, 惯性态.离心甩 * 0.18 - 侧偏 * 0.10));

      const 压扁Y = Math.max(0.86, Math.min(1.14, 1.0 + 惯性态.垂压 * 0.14 - Math.abs(惯性态.离心甩) * 0.05));
      const 挤宽X = Math.max(0.88, Math.min(1.18, 1.0 + (1.0 - 压扁Y) * 0.7 + Math.abs(惯性态.离心甩) * 0.06));
      const 拉长Z = Math.max(0.88, Math.min(1.18, 1.0 + 惯性态.纵拉 * 0.12));
      this.躯干.scale.set(挤宽X, 压扁Y, 拉长Z);
    }

    // 受击形变
    if (重创.激活) {
      this.躯干.rotation.z += -重创.推向 * 0.56 * 重创.包络 + 重创.震波 * 0.28;
      this.躯干.rotation.y += 重创.推向 * 0.72 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.32 * 重创.包络;
      this.躯干.scale.set(1 + 重创.扁压 * 0.28, Math.max(0.72, 1 - 重创.扁压 * 0.26), 1 + 重创.扁压 * 0.22);
      this.上身枢.rotation.x += -0.45 * 重创.包络;
      this.上身枢.rotation.z += -重创.推向 * 0.42 * 重创.包络 + 重创.震波 * 0.25;
      if (this.头部) {
        this.头部.position.y = 0.84 + 重创.包络 * 0.24;
        this.头部.rotation.z += 重创.推向 * 0.55 * 重创.包络 + 重创.震波 * 0.48;
        this.头部.rotation.x += -0.44 * 重创.包络;
      }
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    // 补偿绕脚底旋转导致的骨盆微下沉
    this.躯干.position.y += (1 - (亡态 ? 亡态.终倒 : 0)) * 胯高 * (1.0 - Math.cos(this.躯干.rotation.x) * Math.cos(this.躯干.rotation.z));
    if (!环境?.是否腾空 && !是飞天 && !是复位飞 && !是死亡) {
      const 假人中地 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 假人低侧X = this.躯干.position.x - Math.sign(this.躯干.rotation.z || 1) * 0.42;
      const 假人侧地 = 获取局部地面高度(假人低侧X, this.躯干.position.z, 环境);
      const 假人安全Y = Math.max(假人中地, 假人侧地) + Math.abs(Math.sin(this.躯干.rotation.z)) * 0.24;
      if (this.躯干.position.y < 假人安全Y && (!正在跑动 || 假人中地 > 0.02)) {
        this.躯干.position.y = Math.max(this.躯干.position.y, 假人安全Y);
      }
    }

    // 1. 双臂与大扳手摆动动作
    if (重创.激活) {
      this.肩左.rotation.set(-1.35 * 重创.包络, 0, -0.95 - 重创.震波 * 0.45);
      this.肩右.rotation.set(-1.35 * 重创.包络, 0, 0.95 + 重创.震波 * 0.45);
      this.肘左.rotation.set(-0.35, 0, 0);
      this.肘右.rotation.set(-0.35, 0, 0);
    } else if (亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.终倒;
      const w = 1 - 亡态.倒;
      this.肩左.rotation.set(-0.22 * w - 0.45 * 蓄 + 0.18 * d, 0.14 * w + 0.25 * d, -0.34 - 0.78 * d);
      this.肩右.rotation.set(-0.18 * w - 0.45 * 蓄 + 0.24 * d, -0.12 * w - 0.25 * d, 0.22 + 0.86 * d);
      this.肘左.rotation.set(-1.38 * w - 0.22 * d, 0, 0);
      this.肘右.rotation.set(-1.45 * w - 0.28 * d, 0, 0);
    } else if (是吟唱) {
      const 咒摆 = Math.sin(t * 3.4) * 0.16;
      this.肩左.rotation.set(-2.65 + 咒摆, 0.22, -0.36);
      this.肩右.rotation.set(-2.65 - 咒摆, -0.22, 0.36);
      this.肘左.rotation.set(-0.48, 0, 0);
      this.肘右.rotation.set(-0.48, 0, 0);
    } else if (是普攻) {
      // 蓄力高举右手大扳手 -> 狠狠朝前砸下
      this.肩左.rotation.set(-0.95, 0.32, -0.28);
      this.肘左.rotation.set(-1.75, 0, 0);
      this.肩右.rotation.set(-2.45 * 普攻蓄 + 0.15 * 普攻突 - 1.35 * (1 - 普攻蓄) * 普攻突, -0.20 * 普攻突, 0.22);
      this.肘右.rotation.set(-0.85 * 普攻蓄 - 0.18 * 普攻突, 0, 0);
      this.大扳手枢.rotation.x = Math.PI / 2 + 0.26 - 0.55 * 普攻蓄 + 1.15 * 普攻突;
    } else if (是复位) {
      const 撑 = Math.sin(Math.min(1, 复相) * Math.PI);
      this.肩左.rotation.set(-0.85 * 撑, 0.2, -0.55 * 撑);
      this.肩右.rotation.set(-0.85 * 撑, -0.2, 0.55 * 撑);
      this.肘左.rotation.set(-1.1 * 撑, 0, 0);
      this.肘右.rotation.set(-1.1 * 撑, 0, 0);
    } else if (this.当前动作 === '急停') {
      this.肩左.rotation.set(-1.15, 0.15, -0.22);
      this.肩右.rotation.set(-1.15, -0.15, 0.22);
      this.肘左.rotation.set(-0.35, 0, 0);
      this.肘右.rotation.set(-0.35, 0, 0);
    } else if (this.当前动作 === '庆祝') {
      this.肩左.rotation.set(-1.45 + Math.sin(t * 11) * 0.18, 0.12, -0.40);
      this.肩右.rotation.set(-2.65, -0.2, 0.42);
      this.肘左.rotation.set(-0.35, 0, 0);
      this.肘右.rotation.set(-0.35, 0, 0);
      this.大扳手枢.rotation.z = Math.sin(t * 14) * 0.28;
    } else if (是飞天) {
      this.肩左.rotation.set(-1.25 + Math.sin(t * 12) * 0.22, 0.16, -0.42);
      this.肩右.rotation.set(-2.15 - Math.sin(t * 14) * 0.45, -0.2, 0.52);
      this.肘左.rotation.set(-0.68, 0, 0);
      this.肘右.rotation.set(-0.48, 0, 0);
    } else if (是捣乱) {
      const 左肩攻 = 攻向 < 0;
      const 右肩攻 = 攻向 > 0;
      this.肩左.rotation.set(左肩攻 ? -0.95 - 0.55 * 踢伸 : 0.15, 0, 左肩攻 ? -0.45 - 0.85 * 踢伸 : -0.62);
      this.肩右.rotation.set(右肩攻 ? -0.95 - 0.55 * 踢伸 : 0.45, 0, 右肩攻 ? 0.45 + 0.85 * 踢伸 : 0.82);
      this.肘左.rotation.set(左肩攻 ? -0.55 : -1.25, 0, 0);
      this.肘右.rotation.set(右肩攻 ? -0.25 : -1.15, 0, 0);
    } else if (this.当前动作 === '失控' || this.当前动作 === '眩晕') {
      this.肩左.rotation.set(Math.sin(t * 26) * 0.85, 0, -0.45);
      this.肩右.rotation.set(-Math.sin(t * 26) * 0.85, 0, 0.45);
      this.肘左.rotation.set(-1.25 + Math.sin(t * 18) * 0.4, 0, 0);
      this.肘右.rotation.set(-1.25 + Math.cos(t * 18) * 0.4, 0, 0);
    } else if (!是等候) {
      const 基础摆臂 = 正在运动 ? Math.max(0.75, Math.min(1.15, 0.80 + (有效速 / 45) * 0.35)) : 0.16;
      const 摆臂幅度 = 是大喷 ? 1.55 : 是双喷 ? 1.35 : 是小喷 ? 1.15 : 基础摆臂;
      // 左手稳稳托着木头机械娃娃前摆，右手抡着大扳手大步摆臂
      const 摆臂左 = 正在运动 ? -Math.sin(实际相位) * Math.min(0.48, 摆臂幅度 * 0.42) - 0.22 : -Math.sin(实际相位) * 0.05 - 0.22;
      const 摆臂右 = Math.sin(实际相位) * 摆臂幅度 - 0.18;

      this.肩左.rotation.x = 摆臂左;
      this.肩右.rotation.x = 摆臂右;
      this.肩左.rotation.z = -0.18 - 侧偏 * 0.18 + 惯性态.离心甩 * 0.14;
      this.肩右.rotation.z = 0.14 - 侧偏 * 0.22 + 惯性态.离心甩 * 0.16;
      this.肩左.rotation.y = 0.14;
      this.肩右.rotation.y = -0.12;

      this.肘左.rotation.x = -1.38 - Math.sin(实际相位) * 0.12;
      this.肘右.rotation.x = -1.45 + Math.sin(实际相位) * 0.20;
      this.肘左.rotation.y = 0;
      this.肘右.rotation.y = 0;
      this.肘左.rotation.z = 0;
      this.肘右.rotation.z = 0;
    }

    // 1B. 左手托着的小木头机械娃娃发条齿轮持续咔哒运转
    const 发条速 = 亡态
      ? (1 - 亡态.倒) * 2.5
      : this.当前动作 === '倒车'
        ? -4.5
        : 是大喷
          ? 14.0
          : 是双喷
            ? 11.0
            : 是小喷
              ? 8.5
              : 正在运动
                ? 5.5 + Math.min(6.0, 有效速 * 0.15)
                : 3.4;
    this.发条转角 += dt * 发条速;
    const 娃相 = this.发条转角;
    this.娃娃发条枢.rotation.z = 娃相;
    this.娃娃胸齿轮.rotation.z = -娃相 * 1.4;
    this.娃娃头枢.rotation.z = Math.sin(娃相 * 0.7) * 0.12 * (亡态 ? 1 - 亡态.终倒 : 1);
    this.娃娃头枢.rotation.y = Math.cos(娃相 * 0.45) * 0.16 * (亡态 ? 1 - 亡态.终倒 : 1);
    const 娃肢摆 = (亡态 ? 1 - 亡态.终倒 : 1) * Math.sin(娃相 * 1.5);
    this.娃娃左臂枢.rotation.x = -0.35 + 娃肢摆 * 0.42;
    this.娃娃右臂枢.rotation.x = -0.35 - 娃肢摆 * 0.42;
    this.娃娃左腿枢.rotation.x = 0.18 - 娃肢摆 * 0.34;
    this.娃娃右腿枢.rotation.x = 0.18 + 娃肢摆 * 0.34;
    if (this.当前动作 === '庆祝' || 是跳舞) {
      this.娃娃枢.position.y = -0.50 + Math.abs(Math.sin(t * 10)) * 0.03;
    } else {
      this.娃娃枢.position.y = -0.50;
    }

    // 2. 双腿步态与防穿模校验
    this.躯干.updateMatrix();

    let 左最高差 = -999;
    let 右最高差 = -999;
    let 左最低Y = 0;
    let 右最低Y = 0;
    let 左地高 = 0;
    let 右地高 = 0;

    const 计算并落位单腿 = (
      腿根: THREE.Group,
      膝盖: THREE.Group,
      鞋: THREE.Group,
      单腿相位: number,
      符号: number
    ) => {
      const 躯干俯仰 = this.躯干.rotation.x;
      const 躯干侧倾 = this.躯干.rotation.z;

      腿根.scale.set(1, 1, 1);
      鞋.scale.set(1, 1, 1);

      if (this.当前动作 === '急停') {
        腿根.rotation.set(-0.62, 0, 符号 * 0.12);
        膝盖.rotation.set(0.22, 0, 0);
        鞋.rotation.x = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x) - 0.18;
        鞋.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (亡态) {
        const 蓄 = 亡态.蓄;
        const d = 亡态.终倒;
        const w = 1 - 亡态.倒;
        腿根.rotation.set(-0.06 * w - 0.34 * 蓄 - 0.14 * d, 0, 符号 * (0.04 * w + 0.06 * 蓄 + 0.24 * d));
        膝盖.rotation.set(0.12 * w + 0.68 * 蓄 + 0.24 * d, 0, 0);
        鞋.rotation.set(-0.06 * w - 0.34 * 蓄 + 0.35 * d, 0, 0);
      } else if (是吟唱) {
        腿根.rotation.set(-0.08, 0, 符号 * 0.12);
        膝盖.rotation.set(0.16, 0, 0);
        鞋.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (是普攻) {
        if (符号 < 0) {
          腿根.rotation.set(-0.55 * 普攻突, 0, -0.12);
          膝盖.rotation.set(0.55 * 普攻突, 0, 0);
          鞋.rotation.x = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x);
        } else {
          腿根.rotation.set(0.45 * 普攻突, 0, 0.12);
          膝盖.rotation.set(0.22, 0, 0);
          鞋.rotation.x = 0.20;
        }
      } else if (this.当前动作 === '庆祝') {
        const 踢 = Math.sin(t * 10 + 符号) * 0.42;
        腿根.rotation.set(-0.65 + 踢, 0, 符号 * 0.14);
        膝盖.rotation.set(0.75 - 踢 * 0.4, 0, 0);
        鞋.rotation.x = -0.25;
        鞋.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (是飞天) {
        const 蹬空 = Math.sin(t * 15 + 符号 * 1.5);
        腿根.rotation.set(-0.32 + 蹬空 * 0.62, 0, 符号 * 0.14);
        膝盖.rotation.set(0.55 + Math.cos(t * 15 + 符号 * 1.5) * 0.42, 0, 0);
        鞋.rotation.set(0.32 + 蹬空 * 0.25, 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (是复位) {
        if (复相 < 0.68) {
          const 蹬空 = Math.sin(t * 16 + 符号 * 1.4);
          腿根.rotation.set(-0.52 + 蹬空 * 0.45, 0, 符号 * 0.14);
          膝盖.rotation.set(0.88 + Math.cos(t * 16 + 符号) * 0.35, 0, 0);
          鞋.rotation.set(0.18, 0, 0);
        } else if (复相 < 0.86) {
          const s = Math.sin(((复相 - 0.68) / 0.18) * Math.PI);
          腿根.rotation.set(-0.72 * s, 0, 符号 * 0.16 * s);
          膝盖.rotation.set(1.24 * s, 0, 0);
          鞋.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, 0);
        } else {
          const r = 1 - (复相 - 0.86) / 0.14;
          腿根.rotation.set(-0.24 * r, 0, 符号 * 0.06);
          膝盖.rotation.set(0.42 * r, 0, 0);
          鞋.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, 0);
        }
      } else if (是捣乱) {
        if (符号 === 攻向) {
          计算三段侧踹髋四元数(腿根.quaternion, 攻向, 踹相);
          膝盖.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
          鞋.rotation.set(0.22 * 踹相.蹬腿度 - 0.22 * 踹相.屈膝度, 0, 攻向 * 0.24 * 踹相.蹬腿度);
          腿根.scale.set(1 + 0.16 * 踹相.蹬腿度, 1 + 0.72 * 踹相.蹬腿度, 1 + 0.16 * 踹相.蹬腿度);
          鞋.scale.setScalar(1 + 0.34 * 踹相.蹬腿度);
        } else {
          腿根.rotation.set(-0.14, 0, -攻向 * 0.18);
          膝盖.rotation.set(0.28, 0, 0);
          鞋.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        }
      } else if (this.当前动作 === '失控' || this.当前动作 === '眩晕') {
        腿根.rotation.set(Math.sin(t * 16 + 符号) * 0.55, 0, 符号 * 0.14);
        膝盖.rotation.set(0.50 + Math.abs(Math.cos(t * 14 + 符号)) * 0.45, 0, 0);
        鞋.rotation.x = 0.25;
        鞋.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (!是等候) {
        if (!正在运动) {
          腿根.rotation.set(-0.06, 0, 符号 * 0.04);
          膝盖.rotation.set(0.12, 0, 0);
          鞋.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        } else {
          const 幅倍 = Math.max(0.84, Math.min(1.12, (this.参数.奔跑幅度 || 1.1) / 1.1));
          const 前摆高 = (是大喷 ? 1.54 : 是双喷 ? 1.50 : 是小喷 ? 1.46 : Math.min(1.44, 1.32 + (有效速 / 45) * 0.12)) * 幅倍;
          const 后蹬幅 = 是大喷 ? 0.45 : 是双喷 ? 0.41 : 是小喷 ? 0.38 : Math.min(0.36, 0.28 + (有效速 / 45) * 0.08);
          const 折膝幅 = 是大喷 ? 0.98 : 加速中 ? 0.94 : 0.90;

          const s = Math.sin(单腿相位);
          const c = Math.cos(单腿相位);
          const 摆 = (s * 0.96 - c * 0.22) / 0.985;

          const 大腿角 = 摆 >= 0 ? -(摆 * (1.22 - 0.22 * 摆)) * 前摆高 - 0.04 : (-摆) * 后蹬幅 - 0.04;
          const 折膝期 = Math.pow(Math.max(0, Math.sin(单腿相位 + 0.50)), 0.85) * 折膝幅;
          const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.28;
          const 蹬期微曲 = 摆 < -0.15 ? Math.pow((-摆 - 0.15) / 0.85, 1.05) * 0.56 : 0;
          const 屈膝 = 0.14 + 折膝期 + 落地缓膝 + 蹬期微曲;

          const 前迈勾权 = 平滑阶跃(-0.15, 0.42, 摆);
          const 后伸顺权 = 平滑阶跃(-0.30, -0.90, 摆);
          const 撑地贴权 = Math.max(0, -c) * (1 - 前迈勾权) * (1 - 后伸顺权);
          const 脚X_前勾 = -0.24 - 0.14 * Math.max(0, 摆);
          const 脚X_后顺 = 0.82;
          const 脚X_撑平 = Math.max(-0.42, Math.min(-0.06, -(躯干俯仰 + 大腿角 + 屈膝) + 0.06));
          const 脚X_基础 = 脚X_前勾 * 前迈勾权 + 脚X_后顺 * 后伸顺权 + -0.12 * Math.max(0, 1 - 前迈勾权 - 后伸顺权);
          const 脚踝角 = 脚X_基础 * (1 - 撑地贴权) + 脚X_撑平 * 撑地贴权;

          腿根.rotation.set(大腿角, 0, -侧偏 * 0.18 + 符号 * (0.05 + Math.max(0, -大腿角 - 0.35) * 0.08));
          膝盖.rotation.set(屈膝, 0, 0);
          鞋.rotation.set(脚踝角, 0, -(躯干侧倾 + 腿根.rotation.z));
        }
      }

      腿根.updateMatrix();
      膝盖.updateMatrix();
      鞋.updateMatrix();
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, 腿根.matrix).multiply(膝盖.matrix).multiply(鞋.matrix);

      _临时向量.set(0, 0, -0.30).applyMatrix4(_临时矩阵A);
      const 跟x = _临时向量.x;
      const 跟y = _临时向量.y;
      const 跟z = _临时向量.z;
      _临时向量2.set(0, 0, 0.04).applyMatrix4(_临时矩阵A);
      const 中y = _临时向量2.y;
      _临时向量3.set(0, 0, 0.38).applyMatrix4(_临时矩阵A);
      const 尖x = _临时向量3.x;
      const 尖y = _临时向量3.y;
      const 尖z = _临时向量3.z;

      const 最低Y = Math.min(跟y, 中y, 尖y);
      const 地面高 = Math.max(获取局部地面高度(跟x, 跟z, 环境), 获取局部地面高度(尖x, 尖z, 环境));
      return { 最低Y, 地面高, 差值: 地面高 + 0.008 - 最低Y };
    };

    const 左测 = 计算并落位单腿(this.腿左, this.小腿左, this.鞋左, 实际相位, -1);
    const 右测 = 计算并落位单腿(this.腿右, this.小腿右, this.鞋右, 实际相位 + Math.PI, 1);
    左最低Y = 左测.最低Y;
    左地高 = 左测.地面高;
    左最高差 = 左测.差值;
    右最低Y = 右测.最低Y;
    右地高 = 右测.地面高;
    右最高差 = 右测.差值;

    if (!环境?.是否腾空 && !是飞天 && !是复位飞) {
      const 最小防穿差 = Math.max(左最高差, 右最高差);
      const 腾空兜底 = 正在跑动 || this.当前动作 === '庆祝' || this.当前动作 === '失控' ? Math.max(左地高, 右地高) : -999;
      const 目标撑差 = 是死亡 ? Math.max(0, 最小防穿差) : Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = 是死亡 ? Math.max(0, 最小防穿差) : Math.max(this.平滑支撑Y, 最小防穿差 - 0.004);
      this.躯干.position.y += 终抬;
      左最低Y += 终抬;
      右最低Y += 终抬;
      this.躯干.updateMatrix();
    }

    if (this.漂移触点组[0]) {
      const 左着地 =
        !环境?.是否腾空 &&
        !是飞天 &&
        !是死亡 &&
        !是复位飞 &&
        !(是捣乱 && 攻向 < 0) &&
        this.当前动作 !== '庆祝' &&
        this.当前动作 !== '失控' &&
        (!正在跑动 || 左最低Y - 左地高 < 0.07);
      this.漂移触点组[0].贴地 = 左着地;
    }
    if (this.漂移触点组[1]) {
      const 右着地 =
        !环境?.是否腾空 &&
        !是飞天 &&
        !是死亡 &&
        !是复位飞 &&
        !(是捣乱 && 攻向 > 0) &&
        this.当前动作 !== '庆祝' &&
        this.当前动作 !== '失控' &&
        (!正在跑动 || 右最低Y - 右地高 < 0.07);
      this.漂移触点组[1].贴地 = 右着地;
    }

    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    const _模型逆四元数 = _临时逆四元数.copy(_临时模型四元数).invert();
    const _当前后移向量 = _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    // 3A. 跑鞋三维空间拖尾残影
    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        const 额外后飘 = 有效速 < 8 ? 10 : 1.8;
        g.世界坐标.addScaledVector(g.后移方向, 额外后飘 * 增量);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        _临时向量.y = Math.max(0.01, _临时向量.y);

        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_模型逆四元数).multiply(g.世界四元数);
        g.mesh.visible = true;
        g.材质红.opacity = 渐隐 * 0.48;
        g.材质白.opacity = 渐隐 * 0.32;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 有效速 > 10 || 是大喷 || 是双喷 || 是小喷;
    const 采样阈值 = 是大喷 ? 0.016 : 是双喷 ? 0.022 : 是小喷 ? 0.030 : 0.038;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 采样阈值) {
        this.残影采样计时 = 0;
        const 采样鞋 = Math.floor(时间 * 26) % 2 === 0 ? this.鞋左 : this.鞋右;
        if (采样鞋) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          采样鞋.updateWorldMatrix(true, false);
          采样鞋.getWorldPosition(可用.世界坐标);
          采样鞋.getWorldQuaternion(可用.世界四元数);
          可用.后移方向.copy(_当前后移向量);
          可用.存活时间 = 0;
          可用.寿命 = 0.24 + Math.min(0.12, (有效速 / 60) * 0.12);
        }
      }
    }

    // 3B. 氨气/连喷/小喷全身向后拖尾渐变残影
    for (const g of this.全身残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.5);
        const 后飘速度 = 有效速 < 8 ? 14 : 有效速 < 30 ? 5.5 : 2.5;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_模型逆四元数).multiply(g.世界四元数);

        const 缩减 = 1.0 - 进度 * 0.10;
        g.mesh.scale.set(
          (g.生成缩放.x / Math.max(0.1, this.模型组.scale.x)) * 缩减,
          (g.生成缩放.y / Math.max(0.1, this.模型组.scale.y)) * 缩减,
          (g.生成缩放.z / Math.max(0.1, this.模型组.scale.z)) * 缩减
        );

        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 全身残影触发 = 是大喷 || 是双喷 || 是小喷;
    const 全身采样间隔 = 是大喷 ? 0.016 : 是双喷 ? 0.022 : 0.032;
    if (全身残影触发) {
      this.全身残影计时 += 增量;
      if (this.全身残影计时 >= 全身采样间隔) {
        this.全身残影计时 = 0;
        const 可用 =
          this.全身残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.全身残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        可用.躯干.position.copy(this.躯干.position);
        可用.躯干.rotation.copy(this.躯干.rotation);
        可用.上身枢.position.copy(this.上身枢.position);
        可用.上身枢.rotation.copy(this.上身枢.rotation);
        可用.头部.position.copy(this.头部.position);
        可用.头部.rotation.copy(this.头部.rotation);
        可用.肩左.rotation.copy(this.肩左.rotation);
        可用.肘左.rotation.copy(this.肘左.rotation);
        可用.肩右.rotation.copy(this.肩右.rotation);
        可用.肘右.rotation.copy(this.肘右.rotation);
        可用.腿左.quaternion.copy(this.腿左.quaternion);
        可用.小腿左.rotation.copy(this.小腿左.rotation);
        可用.鞋左.rotation.copy(this.鞋左.rotation);
        可用.腿右.quaternion.copy(this.腿右.quaternion);
        可用.小腿右.rotation.copy(this.小腿右.rotation);
        可用.鞋右.rotation.copy(this.鞋右.rotation);

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_当前后移向量, 0.35);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_当前后移向量);
        可用.生成缩放.copy(this.模型组.scale);

        可用.材质.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xff9f43);
        可用.初始透明度 = 是大喷 ? 0.42 : 是双喷 ? 0.36 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 是双喷 ? 0.19 : 0.15;
      }
    }
  }
}

export { 娃娃组装员模型 as 跑步假人模型 };
