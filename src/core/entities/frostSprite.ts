import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  合并静态几何组,
  平滑阶跃,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

// ------------------------------------------
// 模块级缓存纹理与零分配临时数学对象
// ------------------------------------------
const _霜灵临时位 = new THREE.Vector3();
const _霜灵临时旋 = new THREE.Quaternion();
const _霜灵临时后 = new THREE.Vector3();
const _霜灵尾气位 = new THREE.Vector3();
const _霜灵尾气后 = new THREE.Vector3();
const _霜灵音位 = new THREE.Vector3();
const _霜灵音前 = new THREE.Vector3();
const _霜灵音上 = new THREE.Vector3();
const _霜灵音侧 = new THREE.Vector3();

let 缓存软膜纹理: THREE.CanvasTexture | null = null;
function 获取霜灵软膜纹理(): THREE.CanvasTexture {
  if (缓存软膜纹理) return 缓存软膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#e0f2fe');
  grad.addColorStop(0.32, '#7dd3fc');
  grad.addColorStop(0.74, '#38bdf8');
  grad.addColorStop(1.0, '#0ea5e9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 柔和发光冰霜流光斑点（让半透明球体看起来软绵绵、水灵灵）
  for (let i = 0; i < 48; i++) {
    const x = (i * 179 + 37) % 512;
    const y = (i * 251 + 53) % 512;
    const r = 10 + (i % 5) * 7;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    g.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  缓存软膜纹理 = new THREE.CanvasTexture(canvas);
  缓存软膜纹理.wrapS = THREE.RepeatWrapping;
  缓存软膜纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存软膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存软膜纹理;
}

let 缓存霜灵虹膜纹理: THREE.CanvasTexture | null = null;
function 获取霜灵虹膜纹理(): THREE.CanvasTexture {
  if (缓存霜灵虹膜纹理) return 缓存霜灵虹膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#073660';
  ctx.fillRect(0, 0, 256, 256);

  const iris = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  iris.addColorStop(0.0, '#072a4f');
  iris.addColorStop(0.36, '#0369a1');
  iris.addColorStop(0.70, '#38bdf8');
  iris.addColorStop(0.92, '#bae6fd');
  iris.addColorStop(1.0, '#0c4a6e');
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44);
    ctx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
    ctx.stroke();
  }

  ctx.fillStyle = '#06203d';
  ctx.beginPath();
  ctx.arc(128, 128, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(186, 230, 253, 0.92)';
  ctx.beginPath();
  ctx.ellipse(128, 190, 56, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(84, 82, 34, 28, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(172, 152, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(166, 86, 10, 0, Math.PI * 2);
  ctx.fill();

  缓存霜灵虹膜纹理 = new THREE.CanvasTexture(canvas);
  缓存霜灵虹膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存霜灵虹膜纹理;
}

let 缓存冰笛纹理: THREE.CanvasTexture | null = null;
function 获取冰笛纹理(): THREE.CanvasTexture {
  if (缓存冰笛纹理) return 缓存冰笛纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#f0f9ff');
  grad.addColorStop(0.42, '#7dd3fc');
  grad.addColorStop(0.75, '#38bdf8');
  grad.addColorStop(1.0, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2;
  for (const y of [22, 64, 106]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  缓存冰笛纹理 = new THREE.CanvasTexture(canvas);
  缓存冰笛纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存冰笛纹理;
}

// 螺旋变细鞭毛管几何（屁股后面旋转推进用，带清晰立体螺旋波纹）
function 创建螺旋鞭毛几何(长: number, 起半径: number, 粗细: number, 圈数 = 2.4): THREE.BufferGeometry {
  const 采样数 = 36;
  const 曲线点: THREE.Vector3[] = [];
  for (let i = 0; i <= 采样数; i++) {
    const t = i / 采样数;
    const z = -t * 长;
    const 摆幅 = 起半径 * Math.sin(t * Math.PI * 0.92) * (0.45 + t * 0.85);
    const 旋角 = t * Math.PI * 2 * 圈数;
    曲线点.push(new THREE.Vector3(Math.cos(旋角) * 摆幅, Math.sin(旋角) * 摆幅, z));
  }
  const 曲线 = new THREE.CatmullRomCurve3(曲线点);
  const 段 = 36;
  const 环 = 8;
  const 顶: number[] = [];
  const uv: number[] = [];
  const 索: number[] = [];
  const 切 = new THREE.Vector3();
  const 副 = new THREE.Vector3();
  const 侧 = new THREE.Vector3();
  const 上 = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= 段; i++) {
    const t = i / 段;
    const 心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切).normalize();
    副.copy(上);
    if (Math.abs(切.dot(副)) > 0.92) 副.set(1, 0, 0);
    侧.crossVectors(切, 副).normalize();
    副.crossVectors(侧, 切).normalize();

    const r = 粗细 * Math.max(0.14, 1 - Math.pow(t, 1.35) * 0.86);
    for (let j = 0; j <= 环; j++) {
      const a = (j / 环) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      顶.push(心.x + 侧.x * ca + 副.x * sa, 心.y + 侧.y * ca + 副.y * sa, 心.z + 侧.z * ca + 副.z * sa);
      uv.push(j / 环, t);
    }
  }
  for (let i = 0; i < 段; i++) {
    for (let j = 0; j < 环; j++) {
      const a = i * (环 + 1) + j;
      const b = a + 环 + 1;
      索.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(顶, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索);
  geo.computeVertexNormals();
  return geo;
}

function 创建弯月眉毛几何(k: number, sx: 1 | -1): THREE.BufferGeometry {
  const 曲线 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-sx * 0.052 * k, -0.008 * k, 0),
    new THREE.Vector3(0, 0.016 * k, 0.006 * k),
    new THREE.Vector3(sx * 0.055 * k, -0.012 * k, -0.004 * k),
  ]);
  return new THREE.TubeGeometry(曲线, 10, 0.010 * k, 6, false);
}

function 创建八分音符几何(k: number): THREE.BufferGeometry {
  const 符头 = new THREE.SphereGeometry(0.068 * k, 10, 8);
  符头.scale(1.24, 0.88, 0.56);
  符头.rotateZ(0.32);
  符头.translate(-0.04 * k, -0.09 * k, 0);

  const 符干 = new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.25 * k, 8);
  符干.translate(0.025 * k, 0.035 * k, 0);

  const 旗上 = new THREE.BoxGeometry(0.092 * k, 0.026 * k, 0.026 * k);
  旗上.rotateZ(-0.42);
  旗上.translate(0.064 * k, 0.135 * k, 0);

  const 旗下 = new THREE.BoxGeometry(0.065 * k, 0.022 * k, 0.024 * k);
  旗下.rotateZ(-1.05);
  旗下.translate(0.098 * k, 0.092 * k, 0);

  return 合并静态几何组([符头, 符干, 旗上, 旗下]);
}

function 创建双音符几何(k: number): THREE.BufferGeometry {
  const 左头 = new THREE.SphereGeometry(0.060 * k, 10, 8);
  左头.scale(1.22, 0.88, 0.54);
  左头.rotateZ(0.30);
  左头.translate(-0.088 * k, -0.095 * k, 0);

  const 右头 = new THREE.SphereGeometry(0.060 * k, 10, 8);
  右头.scale(1.22, 0.88, 0.54);
  右头.rotateZ(0.30);
  右头.translate(0.072 * k, -0.062 * k, 0);

  const 左干 = new THREE.CylinderGeometry(0.013 * k, 0.013 * k, 0.22 * k, 8);
  左干.translate(-0.030 * k, 0.015 * k, 0);

  const 右干 = new THREE.CylinderGeometry(0.013 * k, 0.013 * k, 0.22 * k, 8);
  右干.translate(0.128 * k, 0.048 * k, 0);

  const 横梁 = new THREE.BoxGeometry(0.184 * k, 0.030 * k, 0.026 * k);
  横梁.rotateZ(0.20);
  横梁.translate(0.050 * k, 0.135 * k, 0);

  return 合并静态几何组([左头, 右头, 左干, 右干, 横梁]);
}

interface 内发光泡 {
  网格: THREE.Mesh;
  基X: number;
  基Y: number;
  基Z: number;
  相位: number;
  速率: number;
}

interface 冰霜星点 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  相位: number;
  半径: number;
  高偏: number;
  速率: number;
}

interface 冰雪拖尾粒 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  漂移方向: THREE.Vector3;
  自转轴偏: number;
  初始尺: number;
  存活时间: number;
  寿命: number;
}

interface 音符弹粒 {
  网格: THREE.Mesh;
  材质: THREE.MeshStandardMaterial;
  世界起点: THREE.Vector3;
  飞向: THREE.Vector3;
  侧向: THREE.Vector3;
  上向: THREE.Vector3;
  波偏: number;
  侧偏: number;
  仰偏: number;
  初尺: number;
  存活时间: number;
  寿命: number;
}

interface 音波环粒 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  世界起点: THREE.Vector3;
  世界朝向: THREE.Quaternion;
  飞向: THREE.Vector3;
  存活时间: number;
  寿命: number;
}

interface 霜灵残影槽 {
  网格: THREE.Mesh;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  后移方向: THREE.Vector3;
  存活时间: number;
  寿命: number;
}

export class 天冬宝模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 浮身枢!: THREE.Group;
  private 软身枢!: THREE.Group;

  private 外膜网格!: THREE.Mesh;
  private 外膜原顶: Float32Array = new Float32Array(0);
  private 外膜材!: THREE.MeshPhysicalMaterial;

  private 内软膜网格!: THREE.Mesh;
  private 内软原顶: Float32Array = new Float32Array(0);
  private 内荧光核!: THREE.Mesh;
  private 内荧光核材!: THREE.MeshStandardMaterial;
  private 外柔光晕!: THREE.Mesh;
  private 外柔光材!: THREE.MeshBasicMaterial;
  private 霜环枢!: THREE.Group;
  private 霜圈材!: THREE.MeshBasicMaterial;
  private 内冰泡群: 内发光泡[] = [];

  private 前脸枢!: THREE.Group;
  private 左腮!: THREE.Mesh;
  private 右腮!: THREE.Mesh;
  private 腮红材!: THREE.MeshBasicMaterial;
  private 左目眼组!: THREE.Group;
  private 右目眼组!: THREE.Group;
  private 左开眼组!: THREE.Group;
  private 右开眼组!: THREE.Group;
  private 左目瞳枢!: THREE.Group;
  private 右目瞳枢!: THREE.Group;
  private 左虹膜网格!: THREE.Mesh;
  private 右虹膜网格!: THREE.Mesh;
  private 左星眼组!: THREE.Group;
  private 右星眼组!: THREE.Group;
  private 左晕眼组!: THREE.Group;
  private 右晕眼组!: THREE.Group;
  private 左上睫!: THREE.Mesh;
  private 右上睫!: THREE.Mesh;
  private 左上睑!: THREE.Mesh;
  private 右上睑!: THREE.Mesh;
  private 左下笑睑!: THREE.Group;
  private 右下笑睑!: THREE.Group;
  private 左眉枢!: THREE.Group;
  private 右眉枢!: THREE.Group;

  private 表情态 = {
    瞳X: 0,
    瞳Y: 0,
    左瞳缩: 1,
    右瞳缩: 1,
    左闭: 0,
    右闭: 0,
    左笑眯: 0,
    右笑眯: 0,
    左眉高: 0,
    右眉高: 0,
    左眉斜: 0,
    右眉斜: 0,
    星眼权: 0,
    晕眼权: 0,
    腮红度: 0.58,
    惊缩度: 0,
  };

  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 呆毛枢!: THREE.Group;
  private 雪花冠枢!: THREE.Group;

  // 屁股后面的会旋转的鞭毛
  private 鞭毛枢!: THREE.Group;
  private 鞭毛旋枢!: THREE.Group;
  private 鞭毛尾珠!: THREE.Mesh;
  private 鞭毛喷点!: THREE.Object3D;

  private 左软臂枢!: THREE.Group;
  private 右软臂枢!: THREE.Group;
  private 冰笛枢!: THREE.Group;
  private 笛穗枢!: THREE.Group;
  private 笛音发射点!: THREE.Object3D;

  private 眩晕雪花环!: THREE.Group;
  private 冰霜星群: 冰霜星点[] = [];
  private 冰雪拖尾池: 冰雪拖尾粒[] = [];
  private 冰雪喷发计时 = 0;
  private 音符弹池: 音符弹粒[] = [];
  private 音波环池: 音波环粒[] = [];
  private 音符喷发计时 = 0;
  private 音符序号 = 0;
  private 残影队列: 霜灵残影槽[] = [];
  private 残影计时 = 0;

  private 惯性 = new 角色惯性器();
  private 软弹弹簧 = new 二阶惯性弹簧();
  private 前涌弹簧 = new 二阶惯性弹簧();
  private 眨眼倒计时 = 2.0;
  private 眨眼余时 = 0;
  private 鞭毛转角 = 0;
  private 庆祝转角 = 0;
  private 失控转角 = 0;
  private 笛穗摆角 = 0;
  private 霜环转角 = 0;
  private 雪花冠转角 = 0;

  constructor() {
    super(
      'tiandongbao',
      '天冬宝',
      '圆滚滚软绵绵的天蓝色冰霜小精灵，浑身半透明发着荧光，没长腿脚没翅膀也没嘴，屁股后面一根小鞭毛转着往后喷冰雪拖尾，手里拿把冰笛子'
    );
    this.参数 = {
      体格大小: 1.0,
      软弹程度: 1.0,
      荧光亮度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '圆球大小', 类型: '数字', 最小值: 0.78, 最大值: 1.35, 步长: 0.04, 默认值: 1.0 },
      { 键: '软弹程度', 名称: '多软多弹', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.05, 默认值: 1.0 },
      { 键: '荧光亮度', 名称: '荧光多亮', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 亮 = Number(this.参数.荧光亮度) || 1.0;

    this.内冰泡群 = [];
    this.冰霜星群 = [];
    this.冰雪拖尾池 = [];
    this.音符弹池 = [];
    this.音波环池 = [];
    this.残影队列 = [];

    const 软膜纹 = 获取霜灵软膜纹理();
    const 虹膜纹 = 获取霜灵虹膜纹理();
    const 笛纹 = 获取冰笛纹理();

    // 1. 外层半透明荧光果冻软膜材质
    this.外膜材 = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      map: 软膜纹,
      transparent: true,
      opacity: 0.54,
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.64 * 亮,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 2. 中层更柔和的软云内膜材质
    const 内软膜材 = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.78 * 亮,
      transparent: true,
      opacity: 0.42,
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.6,
      depthWrite: false,
    });

    // 3. 最里面的天蓝高荧光内芯 + 半透明绒手/耳/鞭毛材
    this.内荧光核材 = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.65 * 亮,
      roughness: 0.25,
      metalness: 0.0,
    });

    const 绒耳手材 = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.60 * 亮,
      transparent: true,
      opacity: 0.78,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.55,
    });

    const 鞭毛荧光材 = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.92 * 亮,
      transparent: true,
      opacity: 0.84,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.8,
    });

    const 雪绒晶材 = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.76 * 亮,
      roughness: 0.35,
      metalness: 0.05,
    });

    const 笛身材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: 笛纹,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42 * 亮,
      roughness: 0.20,
      metalness: 0.18,
    });
    const 银饰材 = new THREE.MeshStandardMaterial({
      color: 0xe2f1ff,
      roughness: 0.20,
      metalness: 0.85,
    });
    const 笛孔暗材 = new THREE.MeshBasicMaterial({ color: 0x082f49 });
    const 笛穗材 = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45 * 亮,
      roughness: 0.65,
      metalness: 0.04,
    });

    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xfcfdff,
      roughness: 0.16,
      metalness: 0.02,
    });
    const 虹膜材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: 虹膜纹,
    });
    const 睫眉材 = new THREE.MeshBasicMaterial({ color: 0x0c4a6e });
    const 眼皮肌材 = new THREE.MeshStandardMaterial({
      color: 0x8be0ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42 * 亮,
      roughness: 0.28,
      metalness: 0.0,
    });
    this.腮红材 = new THREE.MeshBasicMaterial({
      color: 0xff8fab,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '天冬宝总枢';
    this.模型组.add(this.总枢);

    // 脚底荧光霜雾圈（无腿脚，悬空飘浮的地面微光投影）
    this.霜环枢 = new THREE.Group();
    this.霜环枢.name = '悬浮霜光环';
    this.霜环枢.position.y = 0.04 * k;
    this.霜圈材 = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const 霜圈 = new THREE.Mesh(new THREE.RingGeometry(0.28 * k, 0.52 * k, 28), this.霜圈材);
    霜圈.rotation.x = -Math.PI / 2;
    this.霜环枢.add(霜圈);
    this.标记非导出特效(this.霜环枢);
    this.总枢.add(this.霜环枢);

    this.浮身枢 = new THREE.Group();
    this.浮身枢.name = '浮身枢';
    this.浮身枢.position.y = 0.86 * k;
    this.总枢.add(this.浮身枢);

    this.软身枢 = new THREE.Group();
    this.软身枢.name = '软身枢';
    this.浮身枢.add(this.软身枢);

    // ====================================================
    // 一、圆形软绵绵半透明荧光主体（三层结构：内荧光核 + 晃动内软膜 + 外半透明软球）
    // ====================================================
    this.内荧光核 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * k, 20, 16), this.内荧光核材);
    this.内荧光核.renderOrder = 1;
    this.软身枢.add(this.内荧光核);

    const 泡几 = new THREE.SphereGeometry(0.052 * k, 10, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = (0.26 + (i % 3) * 0.08) * k;
      const bx = Math.cos(a) * r;
      const by = ((i % 4) - 1.5) * 0.11 * k;
      const bz = Math.sin(a) * r;
      const 泡 = new THREE.Mesh(泡几, 雪绒晶材);
      泡.position.set(bx, by, bz);
      泡.scale.setScalar(0.65 + (i % 3) * 0.25);
      泡.renderOrder = 2;
      this.软身枢.add(泡);
      this.内冰泡群.push({
        网格: 泡,
        基X: bx,
        基Y: by,
        基Z: bz,
        相位: i * 0.9,
        速率: 2.0 + (i % 3) * 0.6,
      });
    }

    const 内球几 = new THREE.SphereGeometry(0.46 * k, 24, 18);
    const 内Pos = 内球几.attributes.position;
    for (let i = 0; i < 内Pos.count; i++) {
      const x = 内Pos.getX(i);
      const y = 内Pos.getY(i);
      const z = 内Pos.getZ(i);
      const 下胖 = y < 0 ? 1 + 0.08 * Math.min(1, -y / (0.46 * k)) : 1;
      内Pos.setXYZ(i, x * 1.06 * 下胖, y * 0.92, z * 1.04 * 下胖);
    }
    内球几.computeVertexNormals();
    this.内软原顶 = new Float32Array(内Pos.array as Float32Array);
    this.内软膜网格 = new THREE.Mesh(内球几, 内软膜材);
    this.内软膜网格.renderOrder = 3;
    this.软身枢.add(this.内软膜网格);

    const 外球几 = new THREE.SphereGeometry(0.62 * k, 32, 24);
    const 外Pos = 外球几.attributes.position;
    for (let i = 0; i < 外Pos.count; i++) {
      const x = 外Pos.getX(i);
      const y = 外Pos.getY(i);
      const z = 外Pos.getZ(i);
      const ny = y / (0.62 * k);
      const 下膨 = ny < 0 ? 1 + 0.08 * Math.sin(Math.min(1, -ny) * Math.PI * 0.85) : 1 - 0.03 * ny;
      外Pos.setXYZ(i, x * 1.08 * 下膨, y * 0.94, z * 1.04 * 下膨);
    }
    外球几.computeVertexNormals();
    this.外膜原顶 = new Float32Array(外Pos.array as Float32Array);
    this.外膜网格 = new THREE.Mesh(外球几, this.外膜材);
    this.外膜网格.castShadow = true;
    this.外膜网格.renderOrder = 4;
    this.软身枢.add(this.外膜网格);

    this.外柔光材 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.外柔光晕 = new THREE.Mesh(new THREE.SphereGeometry(0.76 * k, 20, 14), this.外柔光材);
    this.外柔光晕.scale.set(1.06, 0.94, 1.04);
    this.外柔光晕.renderOrder = 5;
    this.标记非导出特效(this.外柔光晕);
    this.软身枢.add(this.外柔光晕);

    // ====================================================
    // 二、圆脸前五官（无嘴巴！只有水灵大眼睛、弯眉与粉嫩腮红）
    // ====================================================
    this.前脸枢 = new THREE.Group();
    this.前脸枢.name = '前脸枢';
    this.前脸枢.position.set(0, 0.04 * k, 0.59 * k);
    this.软身枢.add(this.前脸枢);

    const 左腮 = new THREE.Mesh(new THREE.CircleGeometry(0.088 * k, 14), this.腮红材);
    左腮.position.set(0.245 * k, -0.105 * k, 0.036 * k);
    左腮.rotation.y = 0.40;
    左腮.scale.set(1.28, 0.72, 1);
    左腮.renderOrder = 6;
    this.左腮 = 左腮;
    this.前脸枢.add(左腮);

    const 右腮 = new THREE.Mesh(new THREE.CircleGeometry(0.088 * k, 14), this.腮红材);
    右腮.position.set(-0.245 * k, -0.105 * k, 0.036 * k);
    右腮.rotation.y = -0.40;
    右腮.scale.set(1.28, 0.72, 1);
    右腮.renderOrder = 6;
    this.右腮 = 右腮;
    this.前脸枢.add(右腮);

    const 星闪材 = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 });
    const 晕纹材 = new THREE.MeshBasicMaterial({ color: 0x072a47 });

    // 外凸曲面的虹膜圆形几何（保持正面径向UV不失真，同时贴合眼白绝不穿模）
    const 虹膜半径 = 0.084 * k;
    const 虹膜几 = new THREE.CircleGeometry(虹膜半径, 24);
    const 虹膜Pos = 虹膜几.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 虹膜Pos.count; i++) {
      const px = 虹膜Pos.getX(i);
      const py = 虹膜Pos.getY(i);
      const r2 = Math.min(1, (px * px + py * py) / (虹膜半径 * 虹膜半径));
      虹膜Pos.setZ(i, (1 - r2) * 0.012 * k);
    }
    虹膜几.computeVertexNormals();

    const 造大眼睛 = (sx: 1 | -1, 名: string) => {
      const 眼组 = new THREE.Group();
      眼组.name = `${名}眼组`;
      眼组.position.set(sx * 0.175 * k, 0.012 * k, 0.062 * k);
      眼组.rotation.y = sx * 0.25;

      const 开眼组 = new THREE.Group();
      眼组.add(开眼组);

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.106 * k, 18, 14), 眼白材);
      眼白.scale.set(1.04, 1.14, 0.24);
      开眼组.add(眼白);

      const 瞳枢 = new THREE.Group();
      瞳枢.name = `${名}瞳枢`;
      瞳枢.position.set(0, -0.002 * k, 0.021 * k);
      const 虹膜圆 = new THREE.Mesh(虹膜几, 虹膜材);
      虹膜圆.scale.set(0.96, 1.06, 1);
      瞳枢.add(虹膜圆);

      // 闪亮星光层（开心/庆祝/加速/唱歌吹笛/待机亮眼）
      const 星眼组 = new THREE.Group();
      星眼组.position.set(0, 0.008 * k, 0.014 * k);
      const 主星横 = new THREE.Mesh(new THREE.BoxGeometry(0.056 * k, 0.011 * k, 0.004 * k), 星闪材);
      const 主星竖 = new THREE.Mesh(new THREE.BoxGeometry(0.011 * k, 0.056 * k, 0.004 * k), 星闪材);
      const 副星 = new THREE.Mesh(new THREE.OctahedronGeometry(0.018 * k, 0), 星闪材);
      副星.scale.set(1, 1, 0.25);
      星眼组.add(主星横, 主星竖, 副星);
      星眼组.visible = false;
      瞳枢.add(星眼组);

      开眼组.add(瞳枢);

      // 眩晕叉叉/圈圈层（挂在眼组下，保证眩晕/死亡清晰可见）
      const 晕眼组 = new THREE.Group();
      晕眼组.position.set(0, 0, 0.036 * k);
      const 叉甲 = new THREE.Mesh(new THREE.BoxGeometry(0.112 * k, 0.022 * k, 0.006 * k), 晕纹材);
      叉甲.rotation.z = Math.PI * 0.25;
      const 叉乙 = new THREE.Mesh(new THREE.BoxGeometry(0.112 * k, 0.022 * k, 0.006 * k), 晕纹材);
      叉乙.rotation.z = -Math.PI * 0.25;
      晕眼组.add(叉甲, 叉乙);
      晕眼组.visible = false;
      眼组.add(晕眼组);

      const 上睫 = new THREE.Mesh(
        new THREE.TorusGeometry(0.106 * k, 0.012 * k, 6, 18, Math.PI * 0.92),
        睫眉材
      );
      上睫.scale.set(1.04, 1.14, 0.36);
      上睫.position.set(0, 0.008 * k, 0.018 * k);
      上睫.rotation.z = Math.PI * 0.04;
      开眼组.add(上睫);

      const 上睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.112 * k, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.50),
        眼皮肌材
      );
      上睑.scale.set(1.06, 1.16, 0.34);
      上睑.rotation.x = -1.12;
      上睑.visible = false;
      开眼组.add(上睑);

      // 纯净甜美“^”笑眼弯弧（仅在开心眯眼/wink时替代圆眼出现，绝不出现下眼袋）
      const 下笑睑 = new THREE.Group();
      const 笑眼弯睫 = new THREE.Mesh(
        new THREE.TorusGeometry(0.088 * k, 0.015 * k, 8, 20, Math.PI * 0.88),
        睫眉材
      );
      笑眼弯睫.scale.set(1.06, 0.68, 0.45);
      笑眼弯睫.rotation.z = Math.PI * 0.06;
      const 笑眼梢 = new THREE.Mesh(new THREE.CapsuleGeometry(0.009 * k, 0.026 * k, 4, 6), 睫眉材);
      笑眼梢.position.set(sx * 0.092 * k, 0.022 * k, 0);
      笑眼梢.rotation.z = sx * -0.65;
      下笑睑.add(笑眼弯睫, 笑眼梢);
      下笑睑.position.set(0, -0.012 * k, 0.026 * k);
      下笑睑.visible = false;
      眼组.add(下笑睑);

      this.前脸枢.add(眼组);
      return { 眼组, 开眼组, 瞳枢, 虹膜圆, 星眼组, 晕眼组, 上睫, 上睑, 下笑睑 };
    };

    const 左眼对 = 造大眼睛(1, '左');
    const 右眼对 = 造大眼睛(-1, '右');
    this.左目眼组 = 左眼对.眼组;
    this.右目眼组 = 右眼对.眼组;
    this.左开眼组 = 左眼对.开眼组;
    this.右开眼组 = 右眼对.开眼组;
    this.左目瞳枢 = 左眼对.瞳枢;
    this.右目瞳枢 = 右眼对.瞳枢;
    this.左虹膜网格 = 左眼对.虹膜圆;
    this.右虹膜网格 = 右眼对.虹膜圆;
    this.左星眼组 = 左眼对.星眼组;
    this.右星眼组 = 右眼对.星眼组;
    this.左晕眼组 = 左眼对.晕眼组;
    this.右晕眼组 = 右眼对.晕眼组;
    this.左上睫 = 左眼对.上睫;
    this.右上睫 = 右眼对.上睫;
    this.左上睑 = 左眼对.上睑;
    this.右上睑 = 右眼对.上睑;
    this.左下笑睑 = 左眼对.下笑睑;
    this.右下笑睑 = 右眼对.下笑睑;

    const 造眉毛 = (sx: 1 | -1, 名: string) => {
      const 眉枢 = new THREE.Group();
      眉枢.name = `${名}眉枢`;
      眉枢.position.set(sx * 0.175 * k, 0.172 * k, 0.056 * k);
      眉枢.rotation.y = sx * 0.22;
      眉枢.add(new THREE.Mesh(创建弯月眉毛几何(k, sx), 睫眉材));
      this.前脸枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, '左');
    this.右眉枢 = 造眉毛(-1, '右');

    // ====================================================
    // 三、软耳垂、呆毛、头顶雪花冠与屁股后面旋转螺旋鞭毛（绝对无翅膀）
    // ====================================================
    const 造软耳 = (sx: 1 | -1, 名: string) => {
      const 耳枢 = new THREE.Group();
      耳枢.name = `${名}耳枢`;
      耳枢.position.set(sx * 0.56 * k, 0.28 * k, -0.02 * k);
      const 软耳 = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 14, 12), 绒耳手材);
      软耳.scale.set(0.68, 1.55, 0.65);
      软耳.position.set(sx * 0.07 * k, 0.11 * k, 0);
      软耳.rotation.z = sx * -0.45;
      const 耳尖泡 = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 10, 8), 雪绒晶材);
      耳尖泡.position.set(sx * 0.15 * k, 0.26 * k, 0);
      耳枢.add(软耳, 耳尖泡);
      this.软身枢.add(耳枢);
      return 耳枢;
    };
    this.左耳枢 = 造软耳(1, '左');
    this.右耳枢 = 造软耳(-1, '右');

    this.呆毛枢 = new THREE.Group();
    this.呆毛枢.position.set(0, 0.57 * k, 0.04 * k);
    const 呆毛弯 = new THREE.Mesh(
      new THREE.TorusGeometry(0.088 * k, 0.026 * k, 8, 14, Math.PI * 0.88),
      绒耳手材
    );
    呆毛弯.position.set(0.025 * k, 0.03 * k, 0);
    呆毛弯.rotation.z = -0.35;
    this.呆毛枢.add(呆毛弯);
    this.软身枢.add(this.呆毛枢);

    this.雪花冠枢 = new THREE.Group();
    this.雪花冠枢.position.set(0, 0.72 * k, -0.02 * k);
    this.雪花冠枢.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.058 * k, 0), 雪绒晶材));
    const 枝几 = new THREE.BoxGeometry(0.020 * k, 0.18 * k, 0.020 * k);
    for (let i = 0; i < 3; i++) {
      const 枝 = new THREE.Mesh(枝几, 雪绒晶材);
      枝.rotation.z = (i * Math.PI) / 3;
      this.雪花冠枢.add(枝);
    }
    this.雪花冠枢.rotation.x = 0.24;
    this.软身枢.add(this.雪花冠枢);

    // 屁股后面的会旋转的荧光螺旋鞭毛（推进器核心部位）
    this.鞭毛枢 = new THREE.Group();
    this.鞭毛枢.name = '天冬宝鞭毛枢';
    this.鞭毛枢.position.set(0, -0.04 * k, -0.60 * k);

    const 鞭毛基球 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 12, 10), 绒耳手材);
    鞭毛基球.scale.set(1.0, 1.0, 0.85);
    this.鞭毛枢.add(鞭毛基球);

    this.鞭毛旋枢 = new THREE.Group();
    this.鞭毛旋枢.name = '天冬宝鞭毛旋枢';
    const 主鞭毛几 = 创建螺旋鞭毛几何(0.95 * k, 0.135 * k, 0.056 * k, 2.3);
    const 主鞭毛 = new THREE.Mesh(主鞭毛几, 鞭毛荧光材);
    主鞭毛.castShadow = true;
    this.鞭毛旋枢.add(主鞭毛);

    // 第二股细荧光缠绕鞭毛，转起来双螺旋视觉更炸裂
    const 副鞭毛几 = 创建螺旋鞭毛几何(0.84 * k, 0.095 * k, 0.026 * k, 2.3);
    const 副鞭毛 = new THREE.Mesh(副鞭毛几, 雪绒晶材);
    副鞭毛.rotation.z = Math.PI;
    this.鞭毛旋枢.add(副鞭毛);

    // 鞭毛尾尖发亮冰珠
    this.鞭毛尾珠 = new THREE.Mesh(new THREE.OctahedronGeometry(0.056 * k, 0), 雪绒晶材);
    this.鞭毛尾珠.position.set(0.04 * k, 0, -0.95 * k);
    this.鞭毛旋枢.add(this.鞭毛尾珠);

    // 绑定在鞭毛根后方的尾气挂点，供赛场系统采样真实世界位置
    this.鞭毛喷点 = new THREE.Object3D();
    this.鞭毛喷点.position.set(0, 0, -0.45 * k);
    this.鞭毛枢.add(this.鞭毛喷点);

    this.鞭毛枢.add(this.鞭毛旋枢);
    this.软身枢.add(this.鞭毛枢);

    // ====================================================
    // 四、软绵绵小短手（绝无腿脚）+ 握持冰霜荧光笛子
    // ====================================================
    const 造软小手 = (sx: 1 | -1, 名: string) => {
      const 臂枢 = new THREE.Group();
      臂枢.name = `${名}软臂枢`;
      臂枢.position.set(sx * 0.56 * k, -0.04 * k, 0.14 * k);

      const 软手 = new THREE.Mesh(new THREE.SphereGeometry(0.115 * k, 14, 12), 绒耳手材);
      软手.scale.set(0.86, 1.38, 0.86);
      软手.position.set(sx * 0.05 * k, -0.08 * k, 0.06 * k);
      软手.rotation.z = sx * 0.25;
      臂枢.add(软手);

      this.软身枢.add(臂枢);
      return 臂枢;
    };
    this.左软臂枢 = 造软小手(1, '左');
    this.右软臂枢 = 造软小手(-1, '右');

    this.冰笛枢 = new THREE.Group();
    this.冰笛枢.name = '天冬宝冰笛';
    this.冰笛枢.position.set(-0.04 * k, -0.13 * k, 0.12 * k);

    const 笛长 = 0.88 * k;
    const 笛管 = new THREE.Mesh(new THREE.CylinderGeometry(0.029 * k, 0.025 * k, 笛长, 14), 笛身材);
    笛管.rotation.z = Math.PI / 2;
    笛管.position.x = 0.14 * k;
    笛管.castShadow = true;
    this.冰笛枢.add(笛管);

    for (const rx of [-0.26, -0.10, 0.12, 0.36, 0.54]) {
      const 环 = new THREE.Mesh(new THREE.TorusGeometry(0.031 * k, 0.0055 * k, 6, 14), 银饰材);
      环.rotation.y = Math.PI / 2;
      环.position.x = rx * k;
      this.冰笛枢.add(环);
    }

    const 吹口环 = new THREE.Mesh(new THREE.TorusGeometry(0.015 * k, 0.0045 * k, 6, 12), 雪绒晶材);
    吹口环.rotation.x = Math.PI / 2;
    吹口环.position.set(-0.18 * k, 0.027 * k, 0);
    this.冰笛枢.add(吹口环);

    const 音孔几 = new THREE.CylinderGeometry(0.0085 * k, 0.0085 * k, 0.012 * k, 8);
    for (let i = 0; i < 6; i++) {
      const 孔 = new THREE.Mesh(音孔几, 笛孔暗材);
      孔.position.set((0.02 + i * 0.056) * k, 0.027 * k, 0.004 * k);
      this.冰笛枢.add(孔);
    }

    const 笛首晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.042 * k, 0), 雪绒晶材);
    笛首晶.scale.set(1.25, 0.85, 0.85);
    笛首晶.position.x = -0.31 * k;
    const 笛尾晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.050 * k, 0), 雪绒晶材);
    笛尾晶.scale.set(1.5, 0.9, 0.9);
    笛尾晶.position.x = 0.60 * k;
    this.冰笛枢.add(笛首晶, 笛尾晶);

    this.笛穗枢 = new THREE.Group();
    this.笛穗枢.position.set(0.56 * k, -0.025 * k, 0);
    const 穗结 = new THREE.Mesh(new THREE.SphereGeometry(0.024 * k, 8, 8), 雪绒晶材);
    const 穗须 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * k, 0.16 * k, 8), 笛穗材);
    穗须.position.y = -0.09 * k;
    this.笛穗枢.add(穗结, 穗须);
    this.冰笛枢.add(this.笛穗枢);

    // 普通攻击吹奏音符的笛口发射挂点
    this.笛音发射点 = new THREE.Object3D();
    this.笛音发射点.position.set(0.28 * k, 0.03 * k, 0.06 * k);
    this.冰笛枢.add(this.笛音发射点);

    this.右软臂枢.add(this.冰笛枢);

    // ====================================================
    // 五、非导出特效（预热防卡顿：眩晕雪花环、护身星、3D冰雪拖尾粒子池、半透明荧光残影）
    // ====================================================
    this.眩晕雪花环 = new THREE.Group();
    this.眩晕雪花环.position.set(0, 0.78 * k, 0);
    this.眩晕雪花环.scale.setScalar(0.0001);
    const 晕星几 = new THREE.OctahedronGeometry(0.058 * k, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(晕星几, 雪绒晶材);
      星.position.set(Math.cos(a) * 0.42 * k, 0, Math.sin(a) * 0.42 * k);
      this.眩晕雪花环.add(星);
    }
    this.标记非导出特效(this.眩晕雪花环);
    this.软身枢.add(this.眩晕雪花环);

    const 霜星几 = new THREE.OctahedronGeometry(0.052 * k, 0);
    for (let i = 0; i < 8; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 星 = new THREE.Mesh(霜星几, 材);
      星.scale.setScalar(0.0001);
      this.标记非导出特效(星);
      this.浮身枢.add(星);
      this.冰霜星群.push({
        网格: 星,
        材质: 材,
        相位: i * ((Math.PI * 2) / 8),
        半径: (0.72 + (i % 3) * 0.16) * k,
        高偏: ((i % 4) - 1.5) * 0.24 * k,
        速率: 2.2 + (i % 3) * 0.6,
      });
    }

    // 模型内置 3D 冰雪拖尾粒子池（24颗雪片/冰晶，从鞭毛后旋散开，预览和比赛都能清晰看见）
    const 冰晶几 = new THREE.OctahedronGeometry(0.085 * k, 0);
    const 雪片几 = new THREE.CylinderGeometry(0.092 * k, 0.092 * k, 0.018 * k, 6);
    for (let i = 0; i < 24; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xbae6fd : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 粒 = new THREE.Mesh(i % 2 === 0 ? 冰晶几 : 雪片几, 材);
      粒.scale.setScalar(0.0001);
      this.标记非导出特效(粒);
      this.模型组.add(粒);
      this.冰雪拖尾池.push({
        网格: 粒,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        漂移方向: new THREE.Vector3(0, 0, -1),
        自转轴偏: i * 0.7,
        初始尺: 0.75 + (i % 4) * 0.25,
        存活时间: 99,
        寿命: 0.45,
      });
    }

    // 普通攻击专用：冰笛吹出的 3D 发光音符弹池 + 扩散冰霜音波环池
    const 单音几 = 创建八分音符几何(k);
    const 双音几 = 创建双音符几何(k);
    const 音符色表 = [0x38bdf8, 0xfef08a, 0x67e8f9, 0xf9a8d4, 0xbae6fd];
    for (let i = 0; i < 12; i++) {
      const 色 = 音符色表[i % 音符色表.length];
      const 材 = new THREE.MeshStandardMaterial({
        color: 色,
        emissive: 色,
        emissiveIntensity: 1.05 * 亮,
        roughness: 0.20,
        metalness: 0.08,
        transparent: true,
        opacity: 0,
      });
      const 符 = new THREE.Mesh(i % 3 === 1 ? 双音几 : 单音几, 材);
      符.scale.setScalar(0.0001);
      this.标记非导出特效(符);
      this.模型组.add(符);
      this.音符弹池.push({
        网格: 符,
        材质: 材,
        世界起点: new THREE.Vector3(),
        飞向: new THREE.Vector3(0, 0, 1),
        侧向: new THREE.Vector3(1, 0, 0),
        上向: new THREE.Vector3(0, 1, 0),
        波偏: i * 1.1,
        侧偏: ((i % 5) - 2) * 0.24,
        仰偏: 0.16 + (i % 3) * 0.12,
        初尺: 0.92 + (i % 3) * 0.16,
        存活时间: 99,
        寿命: 0.65,
      });
    }

    const 音波环几 = new THREE.TorusGeometry(0.17 * k, 0.017 * k, 8, 22);
    for (let i = 0; i < 4; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 环 = new THREE.Mesh(音波环几, 材);
      环.scale.setScalar(0.0001);
      this.标记非导出特效(环);
      this.模型组.add(环);
      this.音波环池.push({
        网格: 环,
        材质: 材,
        世界起点: new THREE.Vector3(),
        世界朝向: new THREE.Quaternion(),
        飞向: new THREE.Vector3(0, 0, 1),
        存活时间: 99,
        寿命: 0.44,
      });
    }

    // 加速半透明荧光圆球残影池
    const 影球几 = new THREE.SphereGeometry(0.60 * k, 12, 10);
    for (let i = 0; i < 8; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 球 = new THREE.Mesh(影球几, 材);
      球.scale.setScalar(0.0001);
      this.标记非导出特效(球);
      this.模型组.add(球);
      this.残影队列.push({
        网格: 球,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 99,
        寿命: 0.28,
      });
    }

    // ====================================================
    // 六、尾气挂点组（绑在鞭毛旋转喷口）与纯悬浮触点（无腿脚不画轮胎印）
    // ====================================================
    this.尾气挂点组 = [this.鞭毛喷点];

    const 空触点 = new THREE.Object3D();
    this.总枢.add(空触点);
    this.漂移触点组 = [
      {
        键后缀: 'tiandongbao-none',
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

  private 更新软绵球形变(
    t: number,
    软度: number,
    压扁度: number,
    前拉度: number,
    侧甩度: number,
    波动强: number
  ) {
    const 外Pos = this.外膜网格.geometry.attributes.position as THREE.BufferAttribute;
    const 原 = this.外膜原顶;
    const 压 = Math.max(-0.35, Math.min(0.45, 压扁度 * 软度));
    const 横展 = 1 / Math.sqrt(Math.max(0.65, 1 - 压));
    for (let i = 0; i < 外Pos.count; i++) {
      const idx = i * 3;
      const x0 = 原[idx];
      const y0 = 原[idx + 1];
      const z0 = 原[idx + 2];
      const 垂比 = y0 * 1.4;
      const 软波 =
        Math.sin(t * 7.2 + y0 * 6.5 + x0 * 4.2) * 0.026 * 波动强 * 软度 +
        Math.cos(t * 5.8 + z0 * 5.5) * 0.018 * 波动强 * 软度;
      const 侧移 = 侧甩度 * (0.14 + Math.max(0, 垂比) * 0.16) * 软度;
      const 前伸 = 前拉度 * (z0 > 0 ? 0.22 : -0.12) * 软度;
      外Pos.setXYZ(
        i,
        x0 * 横展 * (1 + 软波) + 侧移,
        y0 * (1 - 压) * (1 - 软波 * 0.6),
        z0 * 横展 * (1 + 软波) + 前伸
      );
    }
    外Pos.needsUpdate = true;

    const 内Pos = this.内软膜网格.geometry.attributes.position as THREE.BufferAttribute;
    const 内原 = this.内软原顶;
    for (let i = 0; i < 内Pos.count; i++) {
      const idx = i * 3;
      const x0 = 内原[idx];
      const y0 = 内原[idx + 1];
      const z0 = 内原[idx + 2];
      const 滞波 = Math.sin(t * 6.4 - 0.9 + y0 * 7.0) * 0.030 * 波动强 * 软度;
      内Pos.setXYZ(
        i,
        x0 * 横展 * (1 - 滞波) + 侧甩度 * 0.18 * 软度,
        y0 * (1 - 压 * 0.85) * (1 + 滞波 * 0.5),
        z0 * 横展 + 前拉度 * 0.14 * 软度
      );
    }
    内Pos.needsUpdate = true;
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 软度 = Number(this.参数.软弹程度) || 1.0;
    const 亮 = Number(this.参数.荧光亮度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 速度比 = Math.min(2.0, Math.abs(有效速度) / 36);

    const 是行走 = this.当前动作 === '行走';
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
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

    // 1. 眨眼控制
    this.眨眼倒计时 -= dt;
    if (this.眨眼倒计时 <= 0) {
      this.眨眼余时 = 0.16;
      this.眨眼倒计时 = 1.7 + ((Math.sin(t * 3.1) + 1) * 0.5) * 2.1;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 正常眨 = this.眨眼余时 > 0 ? Math.sin((this.眨眼余时 / 0.16) * Math.PI) : 0;

    // 2. 动作与软球、旋转鞭毛参数目标
    let 浮高 = 0.84 + Math.sin(t * 3.2) * 0.08;
    let 体仰X = 0;
    let 体歪Z = 0;
    let 体偏Y = 0;
    let 压扁目标 = Math.sin(t * 3.2) * 0.04;
    let 前拉目标 = 0;
    let 波动强 = 0.65;

    let 瞳看X = 侧偏 * 0.35;
    let 瞳看Y = 0;
    let 左瞳缩 = 1.0;
    let 右瞳缩 = 1.0;
    let 左闭 = 正常眨;
    let 右闭 = 正常眨;
    let 左笑眯 = 0;
    let 右笑眯 = 0;
    let 左眉高 = 0;
    let 右眉高 = 0;
    let 左眉斜 = 0; // 正=外扬怒眉，负=内挑八字委屈眉
    let 右眉斜 = 0;
    let 星眼权 = 0;
    let 晕眼权 = 0;
    let 腮红度 = 0.56;
    let 惊缩度 = 0;

    let 左臂X = 0.08;
    let 左臂Y = 0;
    let 左臂Z = 0.24;
    let 右臂X = 0.08;
    let 右臂Y = 0;
    let 右臂Z = -0.24;
    let 笛俯仰 = 0;
    let 笛横偏 = 0;
    let 笛滚转 = 0;

    let 鞭毛转速 = 7.5 + 速度比 * 13.0;
    let 鞭毛仰X = 0;
    let 鞭毛摆Y = 0;
    let 喷冰雪 = 速度比 > 0.06 || 加速中 || 是飞天 || 是冲线 || 是跳舞 || !!环境?.是否漂移;
    let 冰雪密度 = 速度比 * 0.55;

    let 攻轨迹进 = 0;
    let 显示冰星 = false;
    let 冰星强 = 0;
    let 荧光脉动 = 1.0 + Math.sin(t * 3.6) * 0.16;

    if (!是冲线) this.庆祝转角 = 0;
    if (!是撞车) this.失控转角 = 0;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.82) : null;
    const 亡静 = 亡态 ? Math.max(0, 1 - 亡态.倒) : 1;

    if (重创.激活) {
      浮高 = 0.78 + Math.abs(重创.震波) * 0.10;
      体歪Z = 重创.推向 * 0.38 * 重创.包络;
      体仰X = -0.22 * 重创.包络;
      压扁目标 = 重创.扁压 * 0.36;
      波动强 = 2.2;
      左闭 = 0.65;
      右闭 = 0.65;
      左笑眯 = 0.90;
      右笑眯 = 0.90;
      左瞳缩 = 0.58;
      右瞳缩 = 0.58;
      左眉高 = -0.02;
      右眉高 = -0.02;
      左眉斜 = -0.58;
      右眉斜 = -0.58;
      晕眼权 = 重创.包络 > 0.55 ? 0.9 : 0;
      腮红度 = 0.92;
      左臂Z = 0.78 * 重创.包络;
      右臂Z = -0.78 * 重创.包络;
      鞭毛转速 = 26;
      荧光脉动 = 1.45;
    } else if (是死亡 && 亡态) {
      const 亡 = 亡态;
      const d = 亡.终倒;
      const f = 1 - d;
      浮高 = 0.84 * f + 0.34 * d + 0.08 * 亡.蓄 + 0.06 * 亡.弹;
      压扁目标 = -0.10 * 亡.蓄 + 0.42 * d + 0.10 * 亡.弹;
      体仰X = -0.22 * 亡.蓄 + 0.42 * d;
      体歪Z = -0.18 * 亡.蓄 + 1.22 * d;
      波动强 = 0.65 * 亡静;
      晕眼权 = Math.min(1, 亡.倒 * 1.35);
      左闭 = Math.max(0, 亡.倒 - 0.5) * 1.55;
      右闭 = 左闭;
      左眉高 = -0.04 * 亡.倒;
      右眉高 = -0.04 * 亡.倒;
      左眉斜 = -0.45 * 亡.倒;
      右眉斜 = -0.45 * 亡.倒;
      腮红度 = 0.20 * f;
      右臂X = -0.95 * f;
      右臂Y = 0.62 * f;
      右臂Z = 0.55 * f - 0.55 * d - 0.42 * 亡.蓄;
      左臂X = -0.88 * f;
      左臂Y = -0.58 * f;
      左臂Z = -0.45 * f + 0.55 * d + 0.42 * 亡.蓄;
      笛俯仰 = 0.10 * f;
      笛横偏 = 0.52 * f;
      笛滚转 = -0.12 * f;
      显示冰星 = 亡.倒 < 0.85;
      冰星强 = 0.44 * Math.max(0, 1 - 亡.倒 * 1.35);
      鞭毛转速 = 6.5 * 亡静;
      鞭毛仰X = 0.25 * 亡.蓄 - 0.35 * d;
      喷冰雪 = false;
      荧光脉动 = 1.0 - 0.55 * 亡.倒;
    } else if (是吟唱) {
      显示冰星 = true;
      冰星强 = 1.0;
      喷冰雪 = true;
      冰雪密度 = 0.65;
      浮高 = 1.08 + Math.sin(t * 2.5) * 0.10;
      压扁目标 = Math.sin(t * 5.0) * 0.06;
      体歪Z = Math.sin(t * 2.2) * 0.08;
      左闭 = 0;
      右闭 = 0;
      左笑眯 = 0.96;
      右笑眯 = 0.96;
      星眼权 = 0.85;
      左眉高 = 0.28;
      右眉高 = 0.28;
      左眉斜 = 0.06;
      右眉斜 = 0.06;
      腮红度 = 0.86 + Math.sin(t * 5.0) * 0.14;
      // 两只小软手举起笛子贴在脸前轻轻挥舞演奏
      右臂X = -0.95;
      右臂Y = 0.62;
      右臂Z = 0.55;
      左臂X = -0.88;
      左臂Y = -0.58;
      左臂Z = -0.45;
      笛俯仰 = 0.12;
      笛横偏 = 0.52;
      笛滚转 = -0.14;
      鞭毛转速 = 11.0;
      荧光脉动 = 1.38 + Math.sin(t * 6.0) * 0.22;
    } else if (是复位) {
      const 降 = 平滑阶跃(0, 1, 复相);
      浮高 = 1.85 * (1 - 降) + 0.82;
      体偏Y = (1 - 降) * Math.PI * 2;
      压扁目标 = (1 - 降) * -0.18 + (降 > 0.85 ? (降 - 0.85) * 1.4 : 0);
      左瞳缩 = 1.08;
      右瞳缩 = 1.08;
      星眼权 = 0.65;
      左眉高 = 0.28;
      右眉高 = 0.28;
      左臂Z = 0.30 + (1 - 降) * 0.85;
      右臂Z = -0.30 - (1 - 降) * 0.85;
      鞭毛转速 = 24;
      喷冰雪 = true;
      冰雪密度 = 0.8;
    } else if (是攻击) {
      const 攻相01 = 环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72;
      攻轨迹进 = 攻相01;
      显示冰星 = 攻相01 > 0.16 && 攻相01 < 0.88;
      冰星强 = 0.96;
      浮高 = 0.90;
      const 蓄 = 攻相01 < 0.24 ? 平滑阶跃(0, 0.24, 攻相01) : 0;
      const 斩 = 攻相01 >= 0.24 && 攻相01 < 0.72 ? 平滑阶跃(0.24, 0.40, 攻相01) : 0;
      const 收 = 攻相01 >= 0.72 ? 1 - 平滑阶跃(0.72, 1.0, 攻相01) : 1;
      压扁目标 = 0.18 * 蓄 - 0.16 * 斩 * 收;
      波动强 = 1.65;
      if (是普攻) {
        // 普通攻击：吸气鼓腮举起冰笛贴唇，节奏晃头吹出连串音符攻击前方
        const 吸气 = 攻相01 < 0.18 ? 平滑阶跃(0, 0.18, 攻相01) : 0;
        const 吹奏 = 攻相01 >= 0.15 && 攻相01 < 0.82 ? Math.sin(平滑阶跃(0.15, 0.82, 攻相01) * Math.PI) : 0;
        const 吹颤 = Math.sin(t * 22);
        浮高 = 0.90 + Math.abs(Math.sin(攻相01 * Math.PI * 2)) * 0.08;
        压扁目标 = -0.14 * 吸气 + 0.08 * 吹颤 * 吹奏;
        前拉目标 = -0.10 * 吸气 + 0.18 * 吹奏;
        体仰X = -0.16 * 吸气 + 0.18 * 吹奏 + 0.05 * 吹颤 * 吹奏;
        体歪Z = Math.sin(攻相01 * Math.PI * 3) * 0.15 * 吹奏;
        体偏Y = Math.sin(攻相01 * Math.PI * 2) * 0.12 * 吹奏;
        左闭 = 0;
        右闭 = 0;
        左笑眯 = 吹奏 > 0.35 ? 0.94 : 0;
        右笑眯 = 0;
        左瞳缩 = 1.02;
        右瞳缩 = 1.02;
        星眼权 = 0.92 * 吹奏;
        左眉高 = 0.24 * 吹奏;
        右眉高 = 0.16 * 吹奏;
        左眉斜 = 0.08 * 吹奏;
        右眉斜 = 0.14 * 吹奏;
        腮红度 = 0.78 + 0.26 * 吹奏;
        // 双手举笛贴在嘴前吹奏，随节拍微摆笛尾
        右臂X = -0.98 + 0.06 * 吹颤 * 吹奏;
        右臂Y = 0.64;
        右臂Z = 0.54;
        左臂X = -0.90 - 0.06 * 吹颤 * 吹奏;
        左臂Y = -0.58;
        左臂Z = -0.44;
        笛俯仰 = 0.14 + 0.08 * 吹颤 * 吹奏;
        笛横偏 = 0.38 - 0.12 * 吹奏;
        笛滚转 = -0.10;
        喷冰雪 = true;
        冰雪密度 = 0.62;
        鞭毛转速 = 20 + 10 * 吹奏;
        荧光脉动 = 1.38 + 0.28 * 吹奏;
      } else {
        左闭 = 0.24 + 0.34 * 蓄;
        右闭 = 左闭;
        左瞳缩 = 0.72 + 0.20 * 斩;
        右瞳缩 = 左瞳缩;
        左眉高 = -0.25;
        右眉高 = -0.25;
        左眉斜 = 0.56;
        右眉斜 = 0.56;
        腮红度 = 0.72;
        体偏Y = 攻向 * (-0.36 * 蓄 + 0.75 * 斩 * 收);
        体歪Z = -攻向 * 0.28 * 斩 * 收;
        瞳看X = 攻向 * 0.52;
        右臂X = -1.05 * Math.max(0.25, 斩 * 收);
        右臂Z = 攻向 > 0 ? 0.35 : -0.95 * Math.max(0.25, 斩 * 收);
        右臂Y = 攻向 * 0.95 * 斩 * 收;
        左臂Z = 攻向 > 0 ? 0.95 * Math.max(0.25, 斩 * 收) : 0.28;
        笛横偏 = 攻向 * 0.45;
        鞭毛转速 = 28;
        荧光脉动 = 1.45;
      }
    } else if (是打晕) {
      浮高 = 0.84;
      体歪Z = Math.sin(t * 5.5) * 0.24;
      体仰X = Math.cos(t * 4.6) * 0.18;
      压扁目标 = Math.sin(t * 10) * 0.12;
      波动强 = 1.6;
      瞳看X = Math.sin(t * 9) * 0.48;
      瞳看Y = Math.cos(t * 9) * 0.38;
      晕眼权 = 1.0;
      左闭 = 0.30;
      右闭 = 0.18;
      左眉高 = Math.sin(t * 9) * 0.35;
      右眉高 = -Math.sin(t * 9) * 0.35;
      左眉斜 = -0.44;
      右眉斜 = -0.44;
      腮红度 = 0.85;
      左臂Z = 0.45 + Math.sin(t * 8) * 0.25;
      右臂Z = -0.45 - Math.sin(t * 8) * 0.25;
      鞭毛转速 = 4.5;
      鞭毛摆Y = Math.sin(t * 9) * 0.35;
    } else if (是撞车) {
      this.失控转角 += dt * 9.8;
      浮高 = 0.96 + Math.abs(Math.sin(t * 14)) * 0.16;
      体仰X = Math.sin(t * 15) * 0.45;
      体歪Z = Math.cos(t * 13) * 0.48;
      体偏Y = this.失控转角;
      压扁目标 = Math.sin(t * 18) * 0.18;
      波动强 = 2.0;
      惊缩度 = 1.0;
      左瞳缩 = 0.52;
      右瞳缩 = 0.52;
      左眉高 = 0.60;
      右眉高 = 0.60;
      左眉斜 = -0.48;
      右眉斜 = -0.48;
      腮红度 = 0.95;
      左臂Z = 0.88 + Math.sin(t * 20) * 0.30;
      右臂Z = -0.88 - Math.cos(t * 20) * 0.30;
      鞭毛转速 = 34;
    } else if (是冲线) {
      显示冰星 = true;
      冰星强 = 1.0;
      喷冰雪 = true;
      冰雪密度 = 1.0;
      this.庆祝转角 += dt * 4.4;
      浮高 = 1.12 + Math.abs(Math.sin(t * 5.2)) * 0.22;
      压扁目标 = Math.sin(t * 10.4) * 0.14;
      体偏Y = this.庆祝转角;
      左笑眯 = 0.96;
      右笑眯 = 0.96;
      星眼权 = 1.0;
      左眉高 = 0.46;
      右眉高 = 0.46;
      左眉斜 = -0.20;
      右眉斜 = -0.20;
      腮红度 = 1.08;
      右臂X = -1.25 + Math.sin(t * 7.5) * 0.22;
      右臂Z = -0.32;
      左臂X = -1.25 - Math.sin(t * 7.5) * 0.22;
      左臂Z = 0.32;
      笛横偏 = 0.38;
      鞭毛转速 = 26;
      荧光脉动 = 1.5;
    } else if (是飞天 || !!环境?.是否腾空) {
      浮高 = 1.10;
      体仰X = 0.26;
      体歪Z = -侧偏 * 0.34;
      压扁目标 = -0.06;
      前拉目标 = 0.12;
      左瞳缩 = 1.08;
      右瞳缩 = 1.08;
      星眼权 = 0.80;
      左眉高 = 0.38;
      右眉高 = 0.38;
      腮红度 = 0.78;
      左臂Z = 0.88;
      右臂Z = -0.82;
      右臂X = -0.25;
      笛横偏 = 0.32;
      鞭毛转速 = 24;
      喷冰雪 = true;
      冰雪密度 = 0.85;
    } else if (是急刹) {
      浮高 = 0.78;
      体仰X = -0.32;
      压扁目标 = 0.22;
      前拉目标 = -0.18;
      波动强 = 1.4;
      惊缩度 = 0.90;
      左瞳缩 = 0.50;
      右瞳缩 = 0.50;
      左眉高 = 0.56;
      右眉高 = 0.56;
      左眉斜 = -0.45;
      右眉斜 = -0.45;
      腮红度 = 0.92;
      左臂Z = 0.72;
      右臂Z = -0.72;
      鞭毛转速 = -18;
      喷冰雪 = true;
      冰雪密度 = 0.65;
    } else if (是嘲讽) {
      // 鬼马小恶魔挑眉歪笑：一只眼弯成俏皮“^”眨眼，另一只眼亮晶晶斜睨，挑单边眉
      显示冰星 = true;
      冰星强 = 0.72;
      浮高 = 0.88 + Math.sin(t * 4.2) * 0.08;
      体歪Z = 0.16;
      瞳看X = 0.38 + Math.sin(t * 5.0) * 0.18;
      瞳看Y = 0.16;
      左闭 = 0;
      右闭 = 0;
      右笑眯 = 0.96;
      左笑眯 = 0;
      星眼权 = 0.92;
      左眉高 = 0.48;
      右眉高 = 0.08;
      左眉斜 = 0.08;
      右眉斜 = 0.24;
      腮红度 = 0.84;
      右臂X = -0.94;
      右臂Y = 0.60;
      右臂Z = 0.52;
      左臂Z = 0.45 + Math.sin(t * 5.5) * 0.15;
      笛横偏 = 0.50;
      鞭毛转速 = 12;
    } else if (是笑话) {
      const 抖 = Math.sin(t * 14);
      浮高 = 0.86 + Math.abs(Math.sin(t * 7)) * 0.12;
      压扁目标 = Math.abs(抖) * 0.18;
      体仰X = -0.12 + 抖 * 0.08;
      波动强 = 1.5;
      左笑眯 = 0.98;
      右笑眯 = 0.98;
      星眼权 = 0.60;
      左眉高 = 0.38 + Math.abs(抖) * 0.16;
      右眉高 = 左眉高;
      左眉斜 = -0.22;
      右眉斜 = -0.22;
      腮红度 = 1.12;
      左臂X = -0.45 + 抖 * 0.25;
      右臂X = -0.52 - 抖 * 0.25;
      鞭毛转速 = 16;
    } else if (是跳舞) {
      显示冰星 = true;
      冰星强 = 0.82;
      喷冰雪 = true;
      冰雪密度 = 0.65;
      const 拍 = t * 5.4;
      const 跳 = Math.abs(Math.sin(拍));
      const 切 = Math.sin(拍) >= 0 ? 1 : -1;
      const 交替眨 = Math.sin(拍 * 0.5);
      浮高 = 0.82 + 跳 * 0.20;
      压扁目标 = (1 - 跳) * 0.16 - 0.05;
      体歪Z = 切 * 0.16;
      体偏Y = Math.sin(拍 * 0.5) * 0.28;
      瞳看X = 切 * 0.24;
      瞳看Y = 跳 * 0.15;
      左笑眯 = 交替眨 > 0.35 ? 0.94 : 0;
      右笑眯 = 交替眨 < -0.35 ? 0.94 : 0;
      星眼权 = 0.92;
      左眉高 = 0.22 + Math.sin(拍) * 0.22;
      右眉高 = 0.22 - Math.sin(拍) * 0.22;
      腮红度 = 0.96;
      右臂X = -0.92 + Math.sin(拍) * 0.14;
      右臂Y = 0.60;
      右臂Z = 0.52;
      左臂X = -0.84 - Math.sin(拍) * 0.14;
      左臂Y = -0.54;
      左臂Z = -0.42;
      笛横偏 = 0.52;
      鞭毛转速 = 18;
      荧光脉动 = 1.25 + 跳 * 0.25;
    } else if (加速中 || 有氨气) {
      显示冰星 = true;
      冰星强 = 是大喷 || 有氨气 ? 1.0 : 是双喷 ? 0.80 : 0.55;
      const 猛 = 是大喷 || 有氨气 ? 1.0 : 是双喷 ? 0.76 : 0.52;
      浮高 = 0.94 + Math.sin(t * 10) * 0.05;
      体仰X = 0.30 * 猛;
      体歪Z = -侧偏 * 0.36;
      压扁目标 = -0.10 * 猛;
      前拉目标 = 0.24 * 猛;
      波动强 = 1.2 + 猛 * 0.6;
      左闭 = 0.22 * 猛;
      右闭 = 0.22 * 猛;
      左瞳缩 = 0.86;
      右瞳缩 = 0.86;
      星眼权 = 猛;
      左眉高 = -0.16 * 猛;
      右眉高 = -0.16 * 猛;
      左眉斜 = 0.48 * 猛;
      右眉斜 = 0.48 * 猛;
      腮红度 = 0.76 + 0.24 * 猛;
      右臂X = -0.95 * 猛;
      右臂Z = -0.25;
      左臂X = 0.35 * 猛;
      左臂Z = 0.42 + 猛 * 0.22;
      笛俯仰 = 0.32;
      笛横偏 = -0.18;
      // 小/双/大加速时屁股后面鞭毛高速狂转推进并猛喷冰雪拖尾
      鞭毛转速 = 26 + 猛 * 22;
      喷冰雪 = true;
      冰雪密度 = 0.72 + 猛 * 0.65;
      荧光脉动 = 1.32 + 猛 * 0.38;
    } else if (是倒车 || 有效速度 < -1.0) {
      const 步 = t * 7.8;
      浮高 = 0.84 + Math.abs(Math.sin(步)) * 0.06;
      体仰X = -0.16;
      体偏Y = Math.sin(t * 3.0) * 0.18;
      压扁目标 = Math.sin(步 * 2) * 0.07;
      瞳看X = 0.48 * (侧偏 >= 0 ? 1 : -1);
      瞳看Y = 0.16;
      左眉高 = 0.20;
      右眉高 = 0.20;
      左眉斜 = -0.30;
      右眉斜 = -0.30;
      左臂X = -0.30 - Math.sin(步) * 0.28;
      右臂X = -0.30 + Math.sin(步) * 0.28;
      笛横偏 = 0.25;
      // 倒车时鞭毛反转倒划
      鞭毛转速 = -16;
      喷冰雪 = true;
      冰雪密度 = 0.45;
    } else if (是左拐 || 是右拐 || Math.abs(侧偏) > 0.14) {
      const 弯向 = 是左拐 ? 1 : 是右拐 ? -1 : Math.sign(侧偏);
      const 度 = 是左拐 || 是右拐 ? 0.85 : Math.min(1, Math.abs(侧偏));
      浮高 = 0.84 + Math.sin(t * 6.5) * 0.05;
      体仰X = 0.16 * 速度比;
      体歪Z = -弯向 * 0.34 * 度;
      体偏Y = 弯向 * 0.18 * 度;
      瞳看X = 弯向 * 0.52;
      左眉高 = (弯向 > 0 ? 0.24 : -0.06) * 度;
      右眉高 = (弯向 < 0 ? 0.24 : -0.06) * 度;
      左眉斜 = 0.18 * 度;
      右眉斜 = 0.18 * 度;
      腮红度 = 0.68;
      左臂Z = 0.26 + 弯向 * 0.30 * 度;
      右臂Z = -0.26 + 弯向 * 0.30 * 度;
      鞭毛转速 = 18 + 速度比 * 10;
      鞭毛摆Y = -弯向 * 0.32 * 度;
      喷冰雪 = true;
      冰雪密度 = 0.68;
    } else if (是行走 || 速度比 > 0.08) {
      const 拍 = t * (6.2 + 速度比 * 5.0);
      const 弹 = Math.abs(Math.sin(拍));
      浮高 = 0.80 + 弹 * 0.16;
      压扁目标 = (1 - 弹) * 0.14 - 0.04;
      前拉目标 = 0.10 * 速度比;
      体仰X = Math.min(0.22, 0.08 + 速度比 * 0.12);
      体歪Z = Math.sin(拍) * 0.07;
      瞳看X = Math.sin(t * 1.8) * 0.22;
      左笑眯 = 0;
      右笑眯 = 0;
      左眉高 = 0.08 + 弹 * 0.12;
      右眉高 = 左眉高;
      腮红度 = 0.66;
      左臂X = Math.sin(拍) * 0.36;
      右臂X = -0.26 - Math.sin(拍) * 0.24;
      笛横偏 = 0.20;
      鞭毛转速 = 15 + 速度比 * 12;
      喷冰雪 = true;
      冰雪密度 = 0.45 + 速度比 * 0.35;
    } else {
      // 静止待机：亮晶晶水灵大眼 + 轻晃冰笛，三段可爱灵动表情（亮眼微倾 -> 机灵张望 -> 弯眼甜笑）
      显示冰星 = true;
      冰星强 = 0.48;
      const 曲拍 = t * 2.4;
      const 待周 = t % 6.0;
      const 亮眼段 = 1 - 平滑阶跃(2.2, 2.5, 待周) + 平滑阶跃(5.6, 5.95, 待周);
      const 张望段 = 平滑阶跃(2.3, 2.6, 待周) * (1 - 平滑阶跃(4.0, 4.3, 待周));
      const 甜笑段 = 平滑阶跃(4.1, 4.4, 待周) * (1 - 平滑阶跃(5.55, 5.90, 待周));
      const 望向 = Math.sin((待周 - 2.3) * 3.1);
      体歪Z = Math.sin(曲拍) * 0.05;
      瞳看X = 望向 * 0.36 * 张望段;
      瞳看Y = 0.02 * Math.min(1, 亮眼段) + Math.cos((待周 - 2.3) * 4.2) * 0.12 * 张望段;
      左瞳缩 = 1.04 + 0.04 * Math.min(1, 亮眼段);
      右瞳缩 = 左瞳缩;
      左闭 = 正常眨;
      右闭 = 正常眨;
      左笑眯 = 甜笑段 > 0.35 ? 0.96 : 0;
      右笑眯 = 左笑眯;
      星眼权 = 0;
      左眉高 = 0.14 * Math.min(1, 亮眼段) + 0.24 * Math.max(0, 望向) * 张望段 + 0.20 * 甜笑段;
      右眉高 = 0.14 * Math.min(1, 亮眼段) + 0.24 * Math.max(0, -望向) * 张望段 + 0.20 * 甜笑段;
      左眉斜 = 0.04 * Math.min(1, 亮眼段) + 0.10 * 望向 * 张望段 + 0.06 * 甜笑段;
      右眉斜 = 0.04 * Math.min(1, 亮眼段) - 0.10 * 望向 * 张望段 + 0.06 * 甜笑段;
      腮红度 = 0.68 + 0.26 * 甜笑段;
      右臂X = -0.95 + Math.sin(曲拍) * 0.04;
      右臂Y = 0.62;
      右臂Z = 0.55;
      左臂X = -0.88 - Math.sin(曲拍) * 0.04;
      左臂Y = -0.58;
      左臂Z = -0.45;
      笛俯仰 = 0.10;
      笛横偏 = 0.52;
      笛滚转 = -0.12;
      鞭毛转速 = 6.5;
    }

    // 3. 弹簧平滑 & 写入软身枢位移、旋转与顶点弹性形变
    const 压扁值 = 是死亡 ? 压扁目标 : this.软弹弹簧.更新(压扁目标 + 惯性态.垂压 * -0.18, dt, 155, 9.2, 0.45);
    const 前涌值 = 是死亡 ? 0 : this.前涌弹簧.更新(前拉目标 + 惯性态.纵拉 * 0.12, dt, 145, 9.8, 0.45);
    const 非倒 = 是死亡 ? 亡静 : 1.0;

    const 地高 = 获取局部地面高度(0, 0, 环境);
    const 实际浮高 = Math.max((是死亡 ? 0.30 : 0.45) * k, 地高 + 浮高 * k);

    this.浮身枢.position.set(
      惯性态.离心甩 * 0.10 * k * 非倒,
      实际浮高,
      -惯性态.纵拉 * 0.08 * k * 非倒
    );
    this.浮身枢.rotation.set(
      体仰X - 惯性态.纵拉 * 0.08 * 非倒,
      体偏Y,
      体歪Z + 惯性态.离心甩 * 0.14 * 非倒
    );

    this.更新软绵球形变(t, 软度, 压扁值 * 非倒, 前涌值 * 非倒, 惯性态.离心甩 * 非倒, 波动强);

    const 软压 = Math.max(-0.35, Math.min(0.45, 压扁值 * 非倒 * 软度));
    const 软横展 = 1 / Math.sqrt(Math.max(0.65, 1 - 软压));
    const 脸前移 = 前涌值 * 非倒 * 0.22 * 软度;
    const 脸侧甩 = 惯性态.离心甩 * 非倒 * 0.14 * 软度;

    this.外膜材.emissiveIntensity = 0.64 * 亮 * 荧光脉动;
    this.内荧光核材.emissiveIntensity = 1.65 * 亮 * 荧光脉动;
    this.内荧光核.scale.setScalar(0.94 + Math.sin(t * 4.5) * 0.08 * 亡静);
    this.外柔光材.opacity = Math.min(0.32, 0.16 * 亮 * 荧光脉动);
    this.外柔光晕.scale.set(1.06 * 软横展, 0.94 * (1 - 软压), 1.04 * 软横展);

    for (const 泡 of this.内冰泡群) {
      const a = t * 泡.速率 + 泡.相位;
      泡.网格.position.set(
        泡.基X + Math.sin(a) * 0.045 * k * 亡静,
        泡.基Y + Math.cos(a * 1.3) * 0.055 * k * 亡静,
        泡.基Z + Math.cos(a) * 0.045 * k * 亡静
      );
    }

    this.霜环枢.position.set(this.浮身枢.position.x, 地高 + 0.04 * k, this.浮身枢.position.z);
    this.霜环转角 += dt * 1.6 * 亡静;
    this.霜环枢.rotation.y = this.霜环转角;
    this.霜圈材.opacity = 是死亡 ? 0.18 * 亡静 : 0.36 * 荧光脉动;

    // 4. 五官（无嘴）、软耳、呆毛、雪花冠联动与平滑阻尼表情写入
    this.前脸枢.position.set(脸侧甩, 0.04 * k * (1 - 软压), 0.59 * k * 软横展 + 脸前移);

    const 表情跟 = 1 - Math.exp(-15 * dt);
    const 眨跟 = 1 - Math.exp(-26 * dt);
    const 态 = this.表情态;
    态.瞳X += (瞳看X - 态.瞳X) * 表情跟;
    态.瞳Y += (瞳看Y - 态.瞳Y) * 表情跟;
    态.左瞳缩 += (左瞳缩 - 态.左瞳缩) * 表情跟;
    态.右瞳缩 += (右瞳缩 - 态.右瞳缩) * 表情跟;
    态.左闭 += (左闭 - 态.左闭) * 眨跟;
    态.右闭 += (右闭 - 态.右闭) * 眨跟;
    态.左笑眯 += (左笑眯 - 态.左笑眯) * 表情跟;
    态.右笑眯 += (右笑眯 - 态.右笑眯) * 表情跟;
    态.左眉高 += (左眉高 - 态.左眉高) * 表情跟;
    态.右眉高 += (右眉高 - 态.右眉高) * 表情跟;
    态.左眉斜 += (左眉斜 - 态.左眉斜) * 表情跟;
    态.右眉斜 += (右眉斜 - 态.右眉斜) * 表情跟;
    态.星眼权 += (星眼权 - 态.星眼权) * 表情跟;
    态.晕眼权 += (晕眼权 - 态.晕眼权) * 表情跟;
    态.腮红度 += (腮红度 - 态.腮红度) * 表情跟;
    态.惊缩度 += (惊缩度 - 态.惊缩度) * 表情跟;

    const 瞳限X = Math.max(-0.024, Math.min(0.024, 态.瞳X * 0.036)) * k;
    const 瞳限Y = Math.max(-0.016, Math.min(0.016, 态.瞳Y * 0.024)) * k;
    this.左目瞳枢.position.set(瞳限X, 瞳限Y, 0.021 * k);
    this.右目瞳枢.position.set(瞳限X, 瞳限Y, 0.021 * k);

    const 眼扁Y = 1.0 + 态.惊缩度 * 0.10;
    const 眼宽X = 1.0 + 态.惊缩度 * 0.08;
    this.左目眼组.scale.set(眼宽X, 眼扁Y, 1);
    this.右目眼组.scale.set(眼宽X, 眼扁Y, 1);

    const 晕亮 = 态.晕眼权 > 0.45;
    const 左笑弯 = !晕亮 && 态.左笑眯 >= 0.50;
    const 右笑弯 = !晕亮 && 态.右笑眯 >= 0.50;
    const 星亮 = !晕亮 && 态.星眼权 > 0.30;

    this.左开眼组.visible = !左笑弯;
    this.右开眼组.visible = !右笑弯;
    this.左虹膜网格.visible = !晕亮;
    this.右虹膜网格.visible = !晕亮;
    this.左虹膜网格.scale.set(0.96 * 态.左瞳缩, 1.06 * 态.左瞳缩, 1);
    this.右虹膜网格.scale.set(0.96 * 态.右瞳缩, 1.06 * 态.右瞳缩, 1);

    this.左星眼组.visible = 星亮 && !左笑弯;
    this.右星眼组.visible = 星亮 && !右笑弯;
    if (星亮) {
      const 星缩 = (0.76 + Math.sin(t * 10) * 0.14) * 态.星眼权;
      this.左星眼组.scale.setScalar(星缩);
      this.右星眼组.scale.setScalar(星缩);
      this.左星眼组.rotation.z = t * 1.8;
      this.右星眼组.rotation.z = -t * 1.8;
    }

    this.左晕眼组.visible = 晕亮;
    this.右晕眼组.visible = 晕亮;
    if (晕亮) {
      this.左晕眼组.scale.setScalar(0.84 + 0.16 * 态.晕眼权);
      this.右晕眼组.scale.setScalar(0.84 + 0.16 * 态.晕眼权);
      const 晕转 = 是死亡 ? 0 : t * 4.8;
      this.左晕眼组.rotation.z = 晕转;
      this.右晕眼组.rotation.z = -晕转;
    }

    const 左闭夹 = Math.max(0, Math.min(1, 态.左闭));
    const 右闭夹 = Math.max(0, Math.min(1, 态.右闭));
    this.左上睑.visible = 左闭夹 > 0.06;
    this.右上睑.visible = 右闭夹 > 0.06;
    this.左上睑.rotation.x = -1.12 + 左闭夹 * 1.18;
    this.右上睑.rotation.x = -1.12 + 右闭夹 * 1.18;
    this.左上睫.rotation.z = Math.PI * 0.04 + 态.左眉斜 * 0.22;
    this.右上睫.rotation.z = Math.PI * 0.04 - 态.右眉斜 * 0.22;
    this.左上睫.position.y = (0.008 - 左闭夹 * 0.018) * k;
    this.右上睫.position.y = (0.008 - 右闭夹 * 0.018) * k;

    this.左下笑睑.visible = 左笑弯;
    this.右下笑睑.visible = 右笑弯;
    if (左笑弯) {
      const 弯弹 = Math.min(1.12, 0.88 + (态.左笑眯 - 0.5) * 0.45);
      this.左下笑睑.scale.set(1, 弯弹, 1);
    }
    if (右笑弯) {
      const 弯弹 = Math.min(1.12, 0.88 + (态.右笑眯 - 0.5) * 0.45);
      this.右下笑睑.scale.set(1, 弯弹, 1);
    }

    this.左眉枢.position.y = (0.172 + 态.左眉高 * 0.030) * k;
    this.右眉枢.position.y = (0.172 + 态.右眉高 * 0.030) * k;
    this.左眉枢.rotation.z = 态.左眉斜;
    this.右眉枢.rotation.z = -态.右眉斜;

    this.腮红材.opacity = Math.max(0.08, Math.min(0.88, 态.腮红度 * 0.62));
    const 腮尺 = 0.88 + 态.腮红度 * 0.26;
    this.左腮.scale.set(1.28 * 腮尺, 0.72 * 腮尺, 1);
    this.右腮.scale.set(1.28 * 腮尺, 0.72 * 腮尺, 1);

    const 耳垂甩 = Math.sin(t * 5.0) * 0.12 * 亡静 - 压扁值 * 0.55;
    this.左耳枢.position.set(0.56 * k * 软横展 + 脸侧甩, 0.28 * k * (1 - 软压), -0.02 * k);
    this.右耳枢.position.set(-0.56 * k * 软横展 + 脸侧甩, 0.28 * k * (1 - 软压), -0.02 * k);
    this.左耳枢.rotation.set(-速度比 * 0.18, 0, 耳垂甩 - 惯性态.离心甩 * 0.18 * 非倒);
    this.右耳枢.rotation.set(-速度比 * 0.18, 0, -耳垂甩 - 惯性态.离心甩 * 0.18 * 非倒);
    this.呆毛枢.position.set(脸侧甩 * 1.1, 0.57 * k * (1 - 软压), 0.04 * k);
    this.呆毛枢.rotation.set(-速度比 * 0.25 + Math.sin(t * 6.0) * 0.12 * 亡静, 0, -惯性态.离心甩 * 0.20 * 非倒);

    this.雪花冠转角 += dt * (加速中 ? 3.8 : 1.5) * 亡静;
    this.雪花冠枢.rotation.y = this.雪花冠转角;
    this.雪花冠枢.position.set(脸侧甩 * 1.2, (0.72 * (1 - 软压) + Math.sin(t * 3.4) * 0.025 * 亡静) * k, -0.02 * k);

    // 5. 屁股后面旋转螺旋鞭毛更新
    this.鞭毛转角 += dt * 鞭毛转速;
    this.鞭毛枢.position.set(脸侧甩 * 0.65, -0.04 * k * (1 - 软压), -0.60 * k * 软横展 - 前涌值 * 非倒 * 0.12 * 软度);
    this.鞭毛枢.rotation.set(
      鞭毛仰X + Math.sin(t * 4.5) * 0.06 * 亡静,
      鞭毛摆Y + 惯性态.离心甩 * 0.22 * 非倒,
      0
    );
    this.鞭毛旋枢.rotation.z = this.鞭毛转角;
    this.鞭毛尾珠.scale.setScalar(0.92 + Math.sin(t * 10) * 0.16 * 亡静);

    // 6. 软小手与荧光冰笛、丝穗写入
    this.左软臂枢.position.set(0.56 * k * 软横展 + 脸侧甩, -0.04 * k * (1 - 软压), 0.14 * k * 软横展 + 脸前移 * 0.5);
    this.右软臂枢.position.set(-0.56 * k * 软横展 + 脸侧甩, -0.04 * k * (1 - 软压), 0.14 * k * 软横展 + 脸前移 * 0.5);
    this.左软臂枢.rotation.set(左臂X, 左臂Y, 左臂Z + 惯性态.离心甩 * 0.14 * 非倒);
    this.右软臂枢.rotation.set(右臂X, 右臂Y, 右臂Z + 惯性态.离心甩 * 0.14 * 非倒);
    this.冰笛枢.rotation.set(笛俯仰, 笛横偏, 笛滚转);

    const 穗目标 = Math.max(-0.9, Math.min(0.9, 速度比 * 0.35 + 惯性态.离心甩 * 0.40 + Math.sin(t * 5.6) * 0.15)) * 亡静;
    this.笛穗摆角 += (穗目标 - this.笛穗摆角) * Math.min(1, dt * 10);
    this.笛穗枢.rotation.set(0, 0, this.笛穗摆角);

    // 7. 非导出特效更新：左右侧挥攻击寒波、普攻吹笛音符与音波环、眩晕雪花、护身星
    this.更新攻击轨迹(
      是攻击 && !是普攻,
      攻向,
      攻轨迹进,
      0x38bdf8,
      0xe0f2fe,
      1.05 * k,
      0.88 * k,
      0.16
    );

    const 普攻发声 = 是普攻 && !是死亡 && !重创.激活 && 攻轨迹进 >= 0.14 && 攻轨迹进 <= 0.80;
    if (!是普攻 || 攻轨迹进 < 0.14) {
      this.音符喷发计时 = 0;
    }
    if (普攻发声) {
      this.音符喷发计时 -= dt;
      if (this.音符喷发计时 <= 0) {
        this.音符喷发计时 = 环境 ? 0.095 : 0.125;
        this.笛音发射点.updateWorldMatrix(true, false);
        this.笛音发射点.getWorldPosition(_霜灵音位);
        this.浮身枢.updateWorldMatrix(true, false);
        this.浮身枢.getWorldQuaternion(_霜灵临时旋);
        _霜灵音前.set(0, 0, 1).applyQuaternion(_霜灵临时旋).normalize();
        _霜灵音侧.set(1, 0, 0).applyQuaternion(_霜灵临时旋).normalize();
        _霜灵音上.set(0, 1, 0).applyQuaternion(_霜灵临时旋).normalize();

        for (let idx = 0; idx < this.音符弹池.length; idx++) {
          const 弹 = this.音符弹池[(this.音符序号 + idx) % this.音符弹池.length];
          if (弹.存活时间 >= 弹.寿命) {
            弹.世界起点.copy(_霜灵音位);
            弹.飞向.copy(_霜灵音前);
            弹.侧向.copy(_霜灵音侧);
            弹.上向.copy(_霜灵音上);
            弹.侧偏 = ((this.音符序号 % 5) - 2) * 0.26;
            弹.仰偏 = 0.14 + (this.音符序号 % 3) * 0.10;
            弹.存活时间 = 0;
            弹.寿命 = 0.64;
            this.音符序号++;
            break;
          }
        }

        if (this.音符序号 % 2 === 1) {
          for (const 环 of this.音波环池) {
            if (环.存活时间 >= 环.寿命) {
              环.世界起点.copy(_霜灵音位);
              环.世界朝向.copy(_霜灵临时旋);
              环.飞向.copy(_霜灵音前);
              环.存活时间 = 0;
              环.寿命 = 0.42;
              break;
            }
          }
        }
      }
    }

    for (const 弹 of this.音符弹池) {
      if (弹.存活时间 < 弹.寿命) {
        弹.存活时间 += dt;
        const 进 = Math.min(1, 弹.存活时间 / 弹.寿命);
        const 显缩 = 进 < 0.18 ? 进 / 0.18 : 1 - 平滑阶跃(0.68, 1.0, 进);
        const 透 = 1 - 平滑阶跃(0.62, 1.0, 进);
        if (显缩 > 0.02 && 透 > 0.02) {
          const 前距 = (0.12 + 进 * 2.55) * k;
          const 侧荡 = (弹.侧偏 * 进 * 1.15 + Math.sin(进 * Math.PI * 3.0 + 弹.波偏) * 0.18) * k;
          const 升弧 = (弹.仰偏 * 进 * 1.1 + Math.sin(进 * Math.PI) * 0.24) * k;
          _霜灵音位
            .copy(弹.世界起点)
            .addScaledVector(弹.飞向, 前距)
            .addScaledVector(弹.侧向, 侧荡)
            .addScaledVector(弹.上向, 升弧);
          this.模型组.worldToLocal(_霜灵音位);
          弹.网格.position.copy(_霜灵音位);
          弹.网格.rotation.set(
            Math.sin(t * 7 + 弹.波偏) * 0.25,
            Math.sin(t * 5 + 弹.波偏) * 0.35,
            Math.sin(t * 9 + 弹.波偏) * 0.32
          );
          弹.网格.scale.setScalar(弹.初尺 * 显缩 * (0.95 + Math.sin(进 * Math.PI * 4) * 0.12));
          弹.材质.opacity = 0.96 * 透;
        } else {
          弹.网格.scale.setScalar(0.0001);
          弹.材质.opacity = 0;
        }
      } else {
        弹.网格.scale.setScalar(0.0001);
        弹.材质.opacity = 0;
      }
    }

    for (const 环 of this.音波环池) {
      if (环.存活时间 < 环.寿命) {
        环.存活时间 += dt;
        const 进 = Math.min(1, 环.存活时间 / 环.寿命);
        const 透 = (1 - 进) * 0.82;
        if (透 > 0.02) {
          _霜灵音位.copy(环.世界起点).addScaledVector(环.飞向, (0.10 + 进 * 1.85) * k);
          this.模型组.worldToLocal(_霜灵音位);
          this.模型组.getWorldQuaternion(_霜灵临时旋);
          环.网格.position.copy(_霜灵音位);
          环.网格.quaternion.copy(_霜灵临时旋).invert().multiply(环.世界朝向);
          环.网格.scale.setScalar(0.55 + 进 * 2.15);
          环.材质.opacity = 透;
        } else {
          环.网格.scale.setScalar(0.0001);
          环.材质.opacity = 0;
        }
      } else {
        环.网格.scale.setScalar(0.0001);
        环.材质.opacity = 0;
      }
    }

    if (是打晕) {
      this.眩晕雪花环.scale.setScalar(1);
      this.眩晕雪花环.rotation.y = t * 4.8;
      this.眩晕雪花环.position.y = (0.78 + Math.sin(t * 7.2) * 0.04) * k;
    } else {
      this.眩晕雪花环.scale.setScalar(0.0001);
    }

    for (const 点 of this.冰霜星群) {
      if (显示冰星) {
        const a = t * 点.速率 + 点.相位;
        点.网格.scale.setScalar(Math.max(0.0001, (0.75 + 0.35 * Math.sin(a * 2.5)) * 亡静));
        点.网格.position.set(
          Math.cos(a) * 点.半径,
          点.高偏 + Math.sin(a * 1.9) * 0.20 * k,
          Math.sin(a) * 点.半径
        );
        点.网格.rotation.set(a, a * 1.5, 0);
        点.材质.opacity = (0.45 + 0.45 * Math.sin(a * 2.2)) * 冰星强;
      } else {
        点.网格.scale.setScalar(0.0001);
        点.材质.opacity = 0;
      }
    }

    // 8. 模型内置 3D 冰雪拖尾粒子池（从屁股后旋转鞭毛处连续飞出旋转雪花和冰晶）
    if (喷冰雪 && !是死亡 && !重创.激活) {
      this.冰雪喷发计时 -= dt;
      const 间隔 = Math.max(0.018, 0.068 - Math.min(1.4, 冰雪密度) * 0.036);
      if (this.冰雪喷发计时 <= 0) {
        this.冰雪喷发计时 = 间隔;
        this.鞭毛喷点.updateWorldMatrix(true, false);
        this.鞭毛喷点.getWorldPosition(_霜灵尾气位);
        this.鞭毛喷点.getWorldQuaternion(_霜灵临时旋);
        _霜灵尾气后.set(0, 0, -1).applyQuaternion(_霜灵临时旋).normalize();
        for (const 粒 of this.冰雪拖尾池) {
          if (粒.存活时间 >= 粒.寿命) {
            const 散角 = this.鞭毛转角 + 粒.自转轴偏;
            粒.世界坐标.copy(_霜灵尾气位);
            粒.世界坐标.x += Math.cos(散角) * 0.14 * k;
            粒.世界坐标.y += Math.sin(散角) * 0.14 * k;
            粒.漂移方向
              .copy(_霜灵尾气后)
              .multiplyScalar(1.8 + 冰雪密度 * 1.6);
            粒.漂移方向.x += Math.cos(散角) * 0.45;
            粒.漂移方向.y += Math.sin(散角) * 0.35 + 0.25;
            粒.存活时间 = 0;
            粒.寿命 = 0.36 + (粒.初始尺 - 0.75) * 0.28;
            break;
          }
        }
      }
    }

    for (const 粒 of this.冰雪拖尾池) {
      if (粒.存活时间 < 粒.寿命) {
        粒.存活时间 += dt;
        const 进 = Math.min(1, 粒.存活时间 / 粒.寿命);
        const 透 = (1 - 进) * 0.88;
        if (透 > 0.02) {
          _霜灵临时位.copy(粒.世界坐标).addScaledVector(粒.漂移方向, 粒.存活时间);
          this.模型组.worldToLocal(_霜灵临时位);
          粒.网格.position.copy(_霜灵临时位);
          粒.网格.rotation.set(t * 4.5 + 粒.自转轴偏, t * 5.2, 粒.自转轴偏);
          粒.网格.scale.setScalar(粒.初始尺 * (1.0 - 进 * 0.65));
          粒.材质.opacity = 透;
        } else {
          粒.网格.scale.setScalar(0.0001);
          粒.材质.opacity = 0;
        }
      } else {
        粒.网格.scale.setScalar(0.0001);
        粒.材质.opacity = 0;
      }
    }

    // 9. 加速半透明荧光圆球残影
    if ((加速中 || 有氨气) && !是死亡 && !重创.激活) {
      this.残影计时 -= dt;
      if (this.残影计时 <= 0) {
        this.残影计时 = 是大喷 || 有氨气 ? 0.048 : 0.080;
        for (const 槽 of this.残影队列) {
          if (槽.存活时间 >= 槽.寿命) {
            this.浮身枢.updateWorldMatrix(true, false);
            this.浮身枢.getWorldPosition(_霜灵临时位);
            this.浮身枢.getWorldQuaternion(_霜灵临时旋);
            _霜灵临时后.set(0, 0, -1).applyQuaternion(_霜灵临时旋).normalize();
            槽.世界坐标.copy(_霜灵临时位);
            槽.世界四元数.copy(_霜灵临时旋);
            槽.后移方向.copy(_霜灵临时后);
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
        const 透 = (1 - 进) * (加速中 || 有氨气 ? 0.36 : 0.24);
        if (透 > 0.015) {
          _霜灵临时位.copy(槽.世界坐标).addScaledVector(槽.后移方向, 进 * (加速中 || 有氨气 ? 1.85 : 0.85));
          this.模型组.worldToLocal(_霜灵临时位);
          this.模型组.getWorldQuaternion(_霜灵临时旋);
          槽.网格.position.copy(_霜灵临时位);
          槽.网格.quaternion.copy(_霜灵临时旋).invert().multiply(槽.世界四元数);
          槽.网格.scale.set(1.06 * (1 - 进 * 0.16), 0.94 * (1 - 进 * 0.16), 1.04 * (1 - 进 * 0.16));
          槽.材质.opacity = 透;
        } else {
          槽.网格.scale.setScalar(0.0001);
          槽.材质.opacity = 0;
        }
      } else {
        槽.网格.scale.setScalar(0.0001);
        槽.材质.opacity = 0;
      }
    }
  }
}
