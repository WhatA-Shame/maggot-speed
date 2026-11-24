import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function 合并静态几何组(列表: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const 规范: THREE.BufferGeometry[] = [];
  for (const g of 列表) {
    const c = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(c.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') c.deleteAttribute(k);
    }
    if (!c.attributes.normal) c.computeVertexNormals();
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    规范.push(c);
    g.dispose();
  }
  const merged = mergeGeometries(规范, false);
  for (const c of 规范) c.dispose();
  return merged;
}

// ==========================================
// 动作类型与列表
// ==========================================
export type 动作类型 =
  | '趴着不动'
  | '起步抖动'
  | '拐弯歪身子'
  | '急刹车'
  | '打晕晃头'
  | '小喷'
  | '连喷'
  | '大喷'
  | '撞车震飞'
  | '冲线'
  | '飞天悬空'
  | '向左捣乱'
  | '向右捣乱'
  | '复位'
  | '跑起来';

export const 所有标准动作: 动作类型[] = [
  '趴着不动',
  '起步抖动',
  '拐弯歪身子',
  '急刹车',
  '打晕晃头',
  '小喷',
  '连喷',
  '大喷',
  '撞车震飞',
  '冲线',
  '飞天悬空',
  '向左捣乱',
  '向右捣乱',
'复位',
  '跑起来',
];

// 参数定义（供编辑器自动生成调节面板）
export interface 参数定义 {
  键: string;
  名称: string;
  类型: '数字' | '颜色' | '勾选';
  最小值?: number;
  最大值?: number;
  步长?: number;
  默认值: number | string | boolean;
}

export interface 受力补偿环境 {
  纵向加速度?: number; // 前后重心转移受力分析
  油门?: number; // 1 踩油门加速，0 松开，-1 刹车
  横向过载?: number; // 左右离心过载受力分析
  转向角速度?: number; // 每秒车头甩动角速度
  漂移侧滑角?: number; // 漂移时车头与速度夹角
  是否腾空?: boolean; // 腾空自由下垂，无支撑反力
  飞行高度?: number; // 飞天悬空地图提供的额外浮空高度
  是否氨气?: boolean; // 当前是否处于氨气加速状态
  捣乱方向?: -1 | 0 | 1; // 1 向左(+X)捣乱，-1 向右(-X)捣乱
  复位进度?: number; // 0..1 复位移动与落地过程进度
  坡度俯仰?: number; // 赛道坡度角度
  侧倾角?: number; // 赛道横倾角度
  获得路面高度?: (世界X: number, 世界Z: number) => number; // 地形高度采样
  车体世界坐标?: THREE.Vector3;
  车体世界四元数?: THREE.Quaternion;
  是否倒车?: boolean;
  是否漂移?: boolean;
}

export interface 漂移触点 {
  键后缀: string;
  挂点: THREE.Object3D;
  贴地: boolean;
  宽: number;
  轨色: [number, number, number];
  烟色: [number, number, number];
  烟起大: number;
  烟终大: number;
  烟频: number;
  烟浓: number;
  有火花: boolean;
  世界坐标: THREE.Vector3;
}

// ==========================================
// 一、模型标准基类 (BaseCharacterModel)
// ==========================================
export abstract class 基类模型 {
  id: string;
  名称: string;
  描述: string;
  模型组: THREE.Group;
  当前动作: 动作类型 = '趴着不动';
  动作计时: number = 0;
  参数: Record<string, any> = {};
  protected 尾气挂点组: THREE.Object3D[] = [];
  protected 漂移触点组: 漂移触点[] = [];
  protected 受击计时 = 0;
  protected 受击总长 = 0.72;
  protected 受击方向 = 1;
  protected readonly _重创态 = {
    激活: false,
    进度: 0,
    包络: 0,
    震波: 0,
    扁压: 0,
    推向: 1,
  };
  private 攻击轨迹组: THREE.Group | null = null;
  private 攻击主弧: THREE.Mesh | null = null;
  private 攻击主材: THREE.MeshBasicMaterial | null = null;
  private 攻击副弧: THREE.Mesh | null = null;
  private 攻击副材: THREE.MeshBasicMaterial | null = null;
  private 攻击残芒: THREE.Mesh[] = [];
  private 攻击残材: THREE.MeshBasicMaterial[] = [];

  constructor(id: string, 名称: string, 描述: string) {
    this.id = id;
    this.名称 = 名称;
    this.描述 = 描述;
    this.模型组 = new THREE.Group();
    this.模型组.name = 名称;
  }

  // 抽象方法：由子类实现具体三维网格搭建
  abstract 构建(): void;

  // 抽象方法：返回此模型可由编辑器调节的参数项
  abstract 获取参数定义(): 参数定义[];

  // 抽象方法：每帧物理与骨骼反向运动学受力更新
  abstract 更新(时间: number, 增量: number, 速度?: number, 转向角?: number, 环境?: 受力补偿环境): void;

  // 标准方法：被重创击中时触发受击形变状态（推向侧: 1 向+X被推, -1 向-X被推）
  触发重创受击(推向侧 = 1, 时长 = 0.72) {
    this.受击总长 = Math.max(0.35, 时长);
    this.受击计时 = this.受击总长;
    this.受击方向 = 推向侧 >= 0 ? 1 : -1;
  }

  // 内部零分配步进重创受击波形（供每个角色自定义各自模型受击形变）
  protected 步进重创状态(增量: number) {
    const 态 = this._重创态;
    if (this.受击计时 <= 0) {
      态.激活 = false;
      态.进度 = 0;
      态.包络 = 0;
      态.震波 = 0;
      态.扁压 = 0;
      return 态;
    }
    this.受击计时 = Math.max(0, this.受击计时 - Math.max(0, 增量));
    const 进度 = 1 - this.受击计时 / Math.max(0.01, this.受击总长);
    态.激活 = this.受击计时 > 0;
    态.进度 = 进度;
    态.推向 = this.受击方向;
    // 撞击前段瞬间炸开并扁压，随后余震衰减回弹
    const 冲峰 = 进度 < 0.16 ? 进度 / 0.16 : Math.exp(-(进度 - 0.16) * 3.8);
    态.包络 = Math.max(0, Math.min(1.2, 冲峰));
    态.扁压 = Math.sin(Math.min(1, 进度 * 1.45) * Math.PI) * Math.exp(-进度 * 2.1);
    态.震波 = Math.sin(进度 * Math.PI * 10.5) * Math.exp(-进度 * 3.4);
    return 态;
  }

  private 创建月牙弧几何(内半: number, 外半: number, 起角: number, 终角: number, 段数 = 24): THREE.BufferGeometry {
    const 顶点 = new Float32Array((段数 + 1) * 2 * 3);
    const 颜色 = new Float32Array((段数 + 1) * 2 * 3);
    const 索引: number[] = [];
    for (let i = 0; i <= 段数; i++) {
      const u = i / 段数;
      const ang = 起角 + (终角 - 起角) * u;
      // 弧长方向：从尾端 u=0 细尖到前锋 u=0.88 最宽再到尖端 u=1 收尖
      const 宽包络 = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const 实际内 = 内半 + (1 - 宽包络) * (外半 - 内半) * 0.42;
      const 实际外 = 内半 + (外半 - 内半) * (0.35 + 0.65 * 宽包络);
      const cx = Math.cos(ang);
      const sz = Math.sin(ang);
      const yi = Math.sin(u * Math.PI) * 0.08;
      const v0 = i * 2;
      const v1 = v0 + 1;
      顶点[v0 * 3] = cx * 实际内;
      顶点[v0 * 3 + 1] = yi;
      顶点[v0 * 3 + 2] = sz * 实际内;
      顶点[v1 * 3] = cx * 实际外;
      顶点[v1 * 3 + 1] = yi + 0.04;
      顶点[v1 * 3 + 2] = sz * 实际外;

      // 尾部暗透到前锋高光渐变
      const 亮度 = Math.pow(u, 1.45);
      颜色[v0 * 3] = 亮度 * 0.55;
      颜色[v0 * 3 + 1] = 亮度 * 0.55;
      颜色[v0 * 3 + 2] = 亮度 * 0.55;
      颜色[v1 * 3] = Math.min(1, 亮度 * 1.15);
      颜色[v1 * 3 + 1] = Math.min(1, 亮度 * 1.15);
      颜色[v1 * 3 + 2] = Math.min(1, 亮度 * 1.15);

      if (i < 段数) {
        索引.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(顶点, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(颜色, 3));
    geo.setIndex(索引);
    return geo;
  }

  private 构建攻击轨迹() {
    if (this.攻击轨迹组) return;
    const 组 = new THREE.Group();
    组.visible = false;

    const 主材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const 主弧 = new THREE.Mesh(this.创建月牙弧几何(0.62, 1.52, -1.42, 1.18, 26), 主材);
    主弧.renderOrder = 6;
    组.add(主弧);

    const 副材 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const 副弧 = new THREE.Mesh(this.创建月牙弧几何(0.88, 1.82, -1.62, 0.92, 24), 副材);
    副弧.position.y = -0.05;
    副弧.renderOrder = 6;
    组.add(副弧);

    const 芒片几 = new THREE.PlaneGeometry(0.95, 0.16);
    const 残芒: THREE.Mesh[] = [];
    const 残材: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(芒片几, m);
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = (i - 1.5) * 0.28;
      mesh.position.set(1.05 + (i % 2) * 0.34, (i - 1.5) * 0.14, (i - 1.5) * 0.36);
      mesh.renderOrder = 6;
      组.add(mesh);
      残芒.push(mesh);
      残材.push(m);
    }

    this.模型组.add(组);
    this.攻击轨迹组 = 组;
    this.攻击主弧 = 主弧;
    this.攻击主材 = 主材;
    this.攻击副弧 = 副弧;
    this.攻击副材 = 副材;
    this.攻击残芒 = 残芒;
    this.攻击残材 = 残材;
  }

  protected 更新攻击轨迹(
    是否攻击: boolean,
    攻向: number,
    攻相01: number,
    主色: number,
    副色: number,
    半径 = 1.0,
    高度 = 0.72,
    仰斜 = 0.16
  ) {
    if (!是否攻击 || 攻向 === 0) {
      if (this.攻击轨迹组) this.攻击轨迹组.visible = false;
      return;
    }
    this.构建攻击轨迹();
    const 组 = this.攻击轨迹组!;
    组.visible = true;
    组.position.set(0, 高度, 0.08);
    组.scale.set(攻向 * 半径, 半径, 半径);

    // 蓄力(0..0.24)微弱聚能光 -> 挥击(0.24..0.72)极速横扫月牙轨迹 -> 余韵(0.72..1.0)消散
    const 蓄 = 攻相01 < 0.24 ? Math.sin((攻相01 / 0.24) * Math.PI) : 0;
    const 斩进 = 攻相01 >= 0.22 ? Math.min(1, (攻相01 - 0.22) / 0.56) : 0;
    const 挥包络 = 攻相01 >= 0.22 && 攻相01 <= 0.94 ? Math.sin(Math.min(1, (攻相01 - 0.22) / 0.72) * Math.PI) : 0;
    const 强 = Math.max(蓄 * 0.25, 挥包络);

    if (this.攻击主弧 && this.攻击主材) {
      this.攻击主弧.rotation.set(仰斜, -0.85 + 斩进 * 1.48, 0.12 * 仰斜);
      const s = 0.72 + 挥包络 * 0.44;
      this.攻击主弧.scale.set(s, 1, s);
      this.攻击主材.color.setHex(主色);
      this.攻击主材.opacity = Math.min(0.95, 强 * 0.96);
    }
    if (this.攻击副弧 && this.攻击副材) {
      this.攻击副弧.rotation.set(仰斜 * 1.35, -1.12 + 斩进 * 1.32, -0.18 * 仰斜);
      const s = 0.80 + 挥包络 * 0.52;
      this.攻击副弧.scale.set(s, 1, s);
      this.攻击副材.color.setHex(副色);
      this.攻击副材.opacity = Math.min(0.80, 挥包络 * 0.76);
    }
    for (let i = 0; i < this.攻击残芒.length; i++) {
      const m = this.攻击残芒[i];
      const mat = this.攻击残材[i];
      const 延迟进 = Math.max(0, Math.min(1, 斩进 * 1.25 - i * 0.11));
      const 绽 = Math.sin(延迟进 * Math.PI);
      m.position.x = 0.78 + 延迟进 * (0.92 + (i % 2) * 0.34);
      m.scale.set(0.45 + 绽 * 1.35, 0.7 + 绽 * 0.85, 1);
      mat.color.setHex(i % 2 === 0 ? 副色 : 主色);
      mat.opacity = 绽 * 0.82;
    }
  }

  // 标准方法：返回实时绑在屁股或尾巴骨骼上的尾气喷口数量
  获取尾气喷口数(): number {
    return this.尾气挂点组.length;
  }

  // 标准方法：采样指定喷口当下真实世界坐标与向后喷射方向（零内存分配）
  获取尾气喷口(序号: number, 出位置: THREE.Vector3, 出方向: THREE.Vector3): boolean {
    const 挂点 = this.尾气挂点组[序号];
    if (!挂点) return false;
    挂点.updateWorldMatrix(true, false);
    挂点.getWorldPosition(出位置);
    挂点.getWorldQuaternion(_临时四元数);
    出方向.set(0, 0, -1).applyQuaternion(_临时四元数).normalize();
    return true;
  }

  // 标准方法：采样当下贴地打滑的脚爪、鞋底或软肚皮触地点世界位置
  获取漂移触点组(): 漂移触点[] {
    for (let i = 0; i < this.漂移触点组.length; i++) {
      const 点 = this.漂移触点组[i];
      if (点.贴地) {
        点.挂点.updateWorldMatrix(true, false);
        点.挂点.getWorldPosition(点.世界坐标);
      }
    }
    return this.漂移触点组;
  }

  // 标准方法：切换当前动作（同动作不清空计时，防止每帧调用卡死热身与回弹动画）
  设置动作(动作: 动作类型) {
    if (this.当前动作 === 动作) return;
    this.当前动作 = 动作;
    this.动作计时 = 0;
  }

  // 标准方法：编辑器实时更新参数并热重载局部网格
  应用参数(新参数: Record<string, any>) {
    Object.assign(this.参数, 新参数);
    this.重构();
  }

  // 标准方法：清理网格重新构建
  重构() {
    this.尾气挂点组 = [];
    this.漂移触点组 = [];
    this.攻击轨迹组 = null;
    this.攻击主弧 = null;
    this.攻击主材 = null;
    this.攻击副弧 = null;
    this.攻击副材 = null;
    this.攻击残芒 = [];
    this.攻击残材 = [];
    while (this.模型组.children.length > 0) {
      const 子对象 = this.模型组.children[0];
      this.模型组.remove(子对象);
      子对象.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          子对象Dispose(obj.material);
        }
      });
    }
    this.构建();
  }

  // 标准方法：彻底销毁释放显存
  销毁() {
    this.模型组.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) 子对象Dispose(obj.material);
        else obj.material?.dispose();
      }
    });
  }
}

function 子对象Dispose(mats: any) {
  if (Array.isArray(mats)) mats.forEach((m) => m?.dispose());
  else mats?.dispose();
}

// 辅助着色器材质与程序化纹理缓存
let 缓存蛙皮纹理: THREE.CanvasTexture | null = null;
function 获取蛙皮纹理(): THREE.CanvasTexture {
  if (缓存蛙皮纹理) return 缓存蛙皮纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // 丑黄色底色
  ctx.fillStyle = '#bfa529';
  ctx.fillRect(0, 0, 512, 512);
  // 深绿褐色斑点与疣斑
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 26;
    ctx.fillStyle = Math.random() > 0.5 ? '#534710' : '#383008';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // 疣粒外圈凸起反光圈
    ctx.strokeStyle = '#e6d35e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  缓存蛙皮纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙皮纹理.wrapS = THREE.RepeatWrapping;
  缓存蛙皮纹理.wrapT = THREE.RepeatWrapping;
  缓存蛙皮纹理.repeat.set(2, 2);
  缓存蛙皮纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙皮纹理;
}

let 缓存蛙眼纹理: THREE.CanvasTexture | null = null;
function 获取蛙眼纹理(): THREE.CanvasTexture {
  if (缓存蛙眼纹理) return 缓存蛙眼纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // 亮黄铜金色虹膜
  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 120);
  grad.addColorStop(0, '#ffe838');
  grad.addColorStop(0.65, '#c99614');
  grad.addColorStop(1, '#473105');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // 真实青蛙的横向黑色一字瞳孔
  ctx.fillStyle = '#0a0a0a';
  ctx.beginPath();
  ctx.ellipse(128, 128, 92, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // 湿润眼球高光
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 85, 20, 0, Math.PI * 2);
  ctx.fill();
  缓存蛙眼纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙眼纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙眼纹理;
}

let 缓存木纹纹理: THREE.CanvasTexture | null = null;
function 获取木纹纹理(): THREE.CanvasTexture {
  if (缓存木纹纹理) return 缓存木纹纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cf9d69';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#a6723e';
  for (let y = 0; y < 512; y += 4) {
    if (Math.sin(y * 0.08) > 0.2) {
      ctx.fillRect(0, y, 512, 2.5);
    }
  }
  // 人偶标号油墨印
  ctx.fillStyle = '#6b3f17';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('01', 370, 460);
  缓存木纹纹理 = new THREE.CanvasTexture(canvas);
  缓存木纹纹理.wrapS = THREE.RepeatWrapping;
  缓存木纹纹理.wrapT = THREE.RepeatWrapping;
  缓存木纹纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存木纹纹理;
}

let 缓存纸箱纹理套件: {
  色图: THREE.CanvasTexture;
  凹凸图: THREE.CanvasTexture;
  粗糙图: THREE.CanvasTexture;
  白纸图: THREE.CanvasTexture;
  单据图: THREE.CanvasTexture;
} | null = null;

function 获取纸箱纹理套件() {
  if (缓存纸箱纹理套件) return 缓存纸箱纹理套件;
  const 新画布 = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  let seed = 409;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. 瓦楞牛皮纸箱（色图 + 瓦楞凹凸图 + 哑光/封箱胶带粗糙图）
  const 色布 = 新画布(512, 512);
  const 凸布 = 新画布(512, 512);
  const 粗布 = 新画布(512, 512);
  const cc = 色布.getContext('2d')!;
  const bc = 凸布.getContext('2d')!;
  const rc = 粗布.getContext('2d')!;

  cc.fillStyle = '#c9985f';
  cc.fillRect(0, 0, 512, 512);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, 512, 512);
  rc.fillStyle = '#ebebe8';
  rc.fillRect(0, 0, 512, 512);

  // 横向瓦楞纸暗纹与波纹凹凸
  for (let y = 0; y < 512; y += 8) {
    cc.fillStyle = y % 16 === 0 ? 'rgba(130, 86, 42, 0.10)' : 'rgba(232, 198, 148, 0.08)';
    cc.fillRect(0, y, 512, 4);
    bc.fillStyle = y % 16 === 0 ? 'rgba(95, 95, 95, 0.35)' : 'rgba(165, 165, 165, 0.35)';
    bc.fillRect(0, y, 512, 4);
  }

  // 牛皮纸纤维杂点与折痕
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const w = 1 + rnd() * 4;
    const h = 1 + rnd() * 1.6;
    cc.fillStyle = rnd() > 0.5 ? 'rgba(122, 80, 38, 0.16)' : 'rgba(235, 206, 162, 0.15)';
    cc.fillRect(x, y, w, h);
    const bv = Math.floor(110 + rnd() * 40);
    bc.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bc.fillRect(x, y, w, h);
  }

  // 边缘微磨损暗影
  const 边影 = cc.createRadialGradient(256, 256, 135, 256, 256, 360);
  边影.addColorStop(0, 'rgba(0,0,0,0)');
  边影.addColorStop(1, 'rgba(72,44,18,0.22)');
  cc.fillStyle = 边影;
  cc.fillRect(0, 0, 512, 512);

  // 半透明米黄封箱胶带（带微微亮面对比）
  cc.fillStyle = 'rgba(182, 134, 68, 0.62)';
  cc.fillRect(0, 224, 512, 56);
  cc.fillStyle = 'rgba(255, 236, 195, 0.18)';
  cc.fillRect(0, 228, 512, 10);
  rc.fillStyle = '#5c5c5c';
  rc.fillRect(0, 224, 512, 56);
  bc.fillStyle = '#929292';
  bc.fillRect(0, 224, 512, 56);

  // 快递白色运单贴纸 + 条形码 + 易碎标识（纯中文与几何符号，零外文）
  cc.save();
  cc.translate(46, 38);
  cc.rotate(-0.03);
  cc.fillStyle = 'rgba(0,0,0,0.16)';
  cc.fillRect(4, 5, 166, 98);
  cc.fillStyle = '#f8f5ec';
  cc.fillRect(0, 0, 166, 98);
  cc.strokeStyle = '#d6cebe';
  cc.lineWidth = 2;
  cc.strokeRect(0, 0, 166, 98);
  cc.fillStyle = '#1f1d1a';
  let bx = 12;
  for (let i = 0; i < 24; i++) {
    const bw = 2 + Math.floor(rnd() * 4);
    cc.fillRect(bx, 12, bw, 36);
    bx += bw + 2 + Math.floor(rnd() * 3);
    if (bx > 150) break;
  }
  cc.fillStyle = '#dc2626';
  cc.font = 'bold 20px sans-serif';
  cc.fillText('易碎急件', 12, 74);
  cc.fillStyle = '#3f3b36';
  cc.font = 'bold 12px sans-serif';
  cc.fillText('小心轻放 切勿倒置', 12, 90);
  cc.restore();

  // 黑色丝印向上箭头与小伞标
  cc.fillStyle = 'rgba(42, 26, 12, 0.68)';
  for (const ax of [376, 412]) {
    cc.beginPath();
    cc.moveTo(ax, 330);
    cc.lineTo(ax - 14, 356);
    cc.lineTo(ax - 5, 356);
    cc.lineTo(ax - 5, 392);
    cc.lineTo(ax + 5, 392);
    cc.lineTo(ax + 5, 356);
    cc.lineTo(ax + 14, 356);
    cc.closePath();
    cc.fill();
  }
  cc.fillRect(356, 398, 76, 7);

  // 2. 飞散白色文件纸张贴图
  const 白纸布 = 新画布(256, 256);
  const wc = 白纸布.getContext('2d')!;
  wc.fillStyle = '#fcfaf2';
  wc.fillRect(0, 0, 256, 256);
  wc.fillStyle = '#334155';
  wc.fillRect(24, 24, 96, 10);
  wc.fillStyle = '#94a3b8';
  for (let row = 0; row < 10; row++) {
    const len = 110 + rnd() * 90;
    wc.fillRect(24, 52 + row * 16, len, 5);
  }
  wc.strokeStyle = 'rgba(220, 38, 38, 0.72)';
  wc.lineWidth = 4;
  wc.beginPath();
  wc.arc(196, 202, 24, 0, Math.PI * 2);
  wc.stroke();

  // 3. 飞散黄色单据/便利贴纸张贴图
  const 单据布 = 新画布(256, 256);
  const dc = 单据布.getContext('2d')!;
  dc.fillStyle = '#fef0c7';
  dc.fillRect(0, 0, 256, 256);
  dc.strokeStyle = '#d97706';
  dc.lineWidth = 4;
  dc.strokeRect(14, 14, 228, 228);
  dc.fillStyle = '#b45309';
  dc.fillRect(28, 30, 120, 10);
  dc.fillStyle = 'rgba(120, 53, 15, 0.45)';
  for (let row = 0; row < 8; row++) {
    dc.fillRect(28, 56 + row * 20, 196, 2);
  }

  const 建图 = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存纸箱纹理套件 = {
    色图: 建图(色布, true),
    凹凸图: 建图(凸布, false),
    粗糙图: 建图(粗布, false),
    白纸图: 建图(白纸布, true),
    单据图: 建图(单据布, true),
  };
  return 缓存纸箱纹理套件;
}

let 缓存大葱纹理: THREE.CanvasTexture | null = null;
function 获取大葱纹理(): THREE.CanvasTexture {
  if (缓存大葱纹理) return 缓存大葱纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // y=0 对应模型前端(+Z 葱白根头)，y=512 对应后端(-Z 葱绿叶鞘)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#e6e0c2');
  grad.addColorStop(0.08, '#fcfdf4');
  grad.addColorStop(0.36, '#f4f9e2');
  grad.addColorStop(0.58, '#c7e99f');
  grad.addColorStop(0.78, '#58bd4e');
  grad.addColorStop(1.0, '#2f9638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 纵向鲜脆植物维管束纤维线
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(20,90,30,0.08)';
    ctx.fillRect(x, 0, 2, 512);
  }
  // 葱白转葱青处斜交包覆的薄皮叶鞘边缘纹
  ctx.strokeStyle = 'rgba(255,255,240,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const y0 = 230 + i * 52;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(170, y0 - 24, 340, y0 + 24, 512, y0);
    ctx.stroke();
  }
  // 葱头前端自然带一点土星点子与水珠反光
  ctx.fillStyle = 'rgba(115, 86, 48, 0.32)';
  for (let i = 0; i < 45; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 44, 1.5 + Math.random() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 512, 120 + Math.random() * 360, 2 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  缓存大葱纹理 = new THREE.CanvasTexture(canvas);
  缓存大葱纹理.wrapS = THREE.RepeatWrapping;
  缓存大葱纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大葱纹理;
}

let 缓存葱叶纹理: THREE.CanvasTexture | null = null;
function 获取葱叶纹理(): THREE.CanvasTexture {
  if (缓存葱叶纹理) return 缓存葱叶纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // 底端 y=256 (uv.y=0) 严格衔接大葱顶部 #2f9638，向上渐变成浓翠鲜嫩葱绿
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#4bc24e');
  grad.addColorStop(0.45, '#24832d');
  grad.addColorStop(1, '#2f9638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(180,255,160,0.14)' : 'rgba(10,45,15,0.14)';
    ctx.fillRect(x, 0, 2.5, 256);
  }
  缓存葱叶纹理 = new THREE.CanvasTexture(canvas);
  缓存葱叶纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存葱叶纹理;
}

let 缓存砂纸纹理: THREE.CanvasTexture | null = null;
function 获取砂纸纹理(): THREE.CanvasTexture {
  if (缓存砂纸纹理) return 缓存砂纸纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e2024';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#35383f' : '#101114';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // 砂纸上的粉笔手绘粗箭头
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 210);
  ctx.lineTo(128, 46);
  ctx.moveTo(86, 92);
  ctx.lineTo(128, 46);
  ctx.lineTo(170, 92);
  ctx.stroke();
  缓存砂纸纹理 = new THREE.CanvasTexture(canvas);
  缓存砂纸纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存砂纸纹理;
}

let 缓存菜牌纹理: THREE.CanvasTexture | null = null;
function 获取菜牌纹理(): THREE.CanvasTexture {
  if (缓存菜牌纹理) return 缓存菜牌纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffe135';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#d32f2f';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#c62828';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('鲜葱特价', 128, 66);
  缓存菜牌纹理 = new THREE.CanvasTexture(canvas);
  缓存菜牌纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存菜牌纹理;
}

let 缓存肥蛆纹理: THREE.CanvasTexture | null = null;
function 获取肥蛆表皮纹理(): THREE.CanvasTexture {
  if (缓存肥蛆纹理) return 缓存肥蛆纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // U方向(0..512)：0和512为背部中线（隐约可见半透明内脏暗线），256为贴地乳白肚皮
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#e3d5b2');
  grad.addColorStop(0.08, '#f1e7c9');
  grad.addColorStop(0.28, '#faf4e0');
  grad.addColorStop(0.5, '#fffdf4');
  grad.addColorStop(0.72, '#faf4e0');
  grad.addColorStop(0.92, '#f1e7c9');
  grad.addColorStop(1.0, '#e3d5b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // V方向(0..512)：18道清晰肉环深沟与微细表皮肉褶
  const 段高 = 512 / 18;
  for (let s = 0; s < 18; s++) {
    const gy = s * 段高;
    const 沟渐 = ctx.createLinearGradient(0, gy, 0, gy + 段高);
    沟渐.addColorStop(0.0, 'rgba(155, 118, 72, 0.34)');
    沟渐.addColorStop(0.14, 'rgba(185, 145, 95, 0.10)');
    沟渐.addColorStop(0.45, 'rgba(255, 255, 255, 0.22)');
    沟渐.addColorStop(0.86, 'rgba(185, 145, 95, 0.10)');
    沟渐.addColorStop(1.0, 'rgba(155, 118, 72, 0.34)');
    ctx.fillStyle = 沟渐;
    ctx.fillRect(0, gy, 512, 段高);
  }
  // 细密横纹肌理
  for (let y = 0; y < 512; y += 7) {
    ctx.fillStyle = y % 14 === 0 ? 'rgba(165, 132, 82, 0.08)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, y, 512, 2);
  }
  // 湿润黏液高光斑点（确定性伪随机分布）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 84; i++) {
    const rx = ((i * 197 + 43) % 512);
    const ry = ((i * 313 + 79) % 512);
    const rw = 4 + (i % 7) * 1.4;
    const rh = 2 + (i % 4) * 1.1;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  缓存肥蛆纹理 = new THREE.CanvasTexture(canvas);
  缓存肥蛆纹理.wrapS = THREE.RepeatWrapping;
  缓存肥蛆纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存肥蛆纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存肥蛆纹理;
}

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

const 粗糙着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.82, metalness: 0.08 });
const 光滑着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.28, metalness: 0.15 });
const 金属着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.45, metalness: 0.85 });
const 发光着色 = (颜色: number, 强度 = 2.4) =>
  new THREE.MeshStandardMaterial({ color: 颜色, emissive: 颜色, emissiveIntensity: 强度 });

const _临时向量 = new THREE.Vector3();
const _临时向量2 = new THREE.Vector3();
const _临时向量3 = new THREE.Vector3();
const _临时四元数 = new THREE.Quaternion();
const _临时逆四元数 = new THREE.Quaternion();
const _临时模型四元数 = new THREE.Quaternion();
const _临时矩阵A = new THREE.Matrix4();
const _临时矩阵B = new THREE.Matrix4();
const _临时矩阵C = new THREE.Matrix4();
const _临时欧拉 = new THREE.Euler(0, 0, 0, 'YXZ');
const _负Y轴 = new THREE.Vector3(0, -1, 0);
const _踹旋抬 = new THREE.Quaternion();
const _踹旋扭 = new THREE.Quaternion();
const _踹旋开 = new THREE.Quaternion();
const _踹绕X轴 = new THREE.Vector3(1, 0, 0);
const _踹绕Y轴 = new THREE.Vector3(0, 1, 0);

export interface 三段侧踹状态 {
  抬腿度: number;
  屈膝度: number;
  扭胯度: number;
  蹬腿度: number;
}

// 标准三段式腿踢攻击：
// 第一步(0.00~0.18)：抬腿弯膝盖成九十度；
// 第二步(0.18~0.36)：扭九十度大腿，把脚掌直接对准左侧(+X)或右侧(-X)；
// 第三步(0.36~0.68)：保持高位猛然伸直膝盖侧踹踢出，随后(0.68~1.00)顺畅收回。
export function 计算三段侧踹阶段(相01: number): 三段侧踹状态 {
  const s = (v: number) => {
    const c = Math.max(0, Math.min(1, v));
    return c * c * (3 - 2 * c);
  };
  if (相01 < 0.18) {
    const k = s(相01 / 0.18);
    return { 抬腿度: k, 屈膝度: k, 扭胯度: 0, 蹬腿度: 0 };
  }
  if (相01 < 0.36) {
    const k = s((相01 - 0.18) / 0.18);
    return { 抬腿度: 1, 屈膝度: 1, 扭胯度: k, 蹬腿度: 0 };
  }
  if (相01 < 0.48) {
    const k = s((相01 - 0.36) / 0.12);
    return { 抬腿度: 1, 屈膝度: 1 - k * 0.96, 扭胯度: 1, 蹬腿度: k };
  }
  if (相01 < 0.66) {
    return { 抬腿度: 1, 屈膝度: 0.04, 扭胯度: 1, 蹬腿度: 1 };
  }
  const r = 1 - s((相01 - 0.66) / 0.34);
  return {
    抬腿度: r,
    屈膝度: 0.04 * r + 0.55 * r * (1 - r) * 4,
    扭胯度: r,
    蹬腿度: r * r,
  };
}

function 计算三段侧踹髋四元数(目标: THREE.Quaternion, 攻向: number, 踹: 三段侧踹状态) {
  _踹旋抬.setFromAxisAngle(_踹绕X轴, -1.54 * 踹.抬腿度);
  _踹旋扭.setFromAxisAngle(_踹绕Y轴, -攻向 * 1.48 * 踹.扭胯度);
  _踹旋开.setFromAxisAngle(_踹绕Y轴, 攻向 * (0.12 * 踹.扭胯度 + 1.38 * 踹.蹬腿度));
  目标.copy(_踹旋开).multiply(_踹旋抬).multiply(_踹旋扭);
}

// 把模型局部底盘点 (lx, 0, lz) 下方的真实世界路面高，精确换算回未缩放模型局部坐标系的 Y 高度（绝不重复叠加坡度/侧倾）
function 获取局部地面高度(lx: number, lz: number, 环境?: 受力补偿环境): number {
  if (环境?.是否腾空) return 0;
  if (环境?.获得路面高度 && 环境?.车体世界坐标 && 环境?.车体世界四元数) {
    _临时向量.set(lx, 0, lz).applyQuaternion(环境.车体世界四元数).add(环境.车体世界坐标);
    const 真实地面高 = 环境.获得路面高度(_临时向量.x, _临时向量.z);
    _临时向量.y = 真实地面高;
    _临时向量.sub(环境.车体世界坐标);
    _临时逆四元数.copy(环境.车体世界四元数).invert();
    _临时向量.applyQuaternion(_临时逆四元数);
    return _临时向量.y;
  }
  return 0;
}

// 二阶弹簧阻尼惯性解算器：用来制造急转弯离心外甩、过冲回弹、急刹前扑、加速拉长与落地压扁畸变
class 二阶惯性弹簧 {
  位置 = 0;
  速度 = 0;

  更新(目标: number, 增量: number, 刚度 = 145, 阻尼 = 10.5, 限幅 = 2.8): number {
    const dt = Math.min(0.033, Math.max(0.001, 增量 || 0.016));
    const 步数 = dt > 0.016 ? 2 : 1;
    const h = dt / 步数;
    for (let i = 0; i < 步数; i++) {
      const 力 = -刚度 * (this.位置 - 目标) - 阻尼 * this.速度;
      this.速度 += 力 * h;
      this.位置 += this.速度 * h;
    }
    if (this.位置 > 限幅) {
      this.位置 = 限幅;
      this.速度 *= 0.25;
    } else if (this.位置 < -限幅) {
      this.位置 = -限幅;
      this.速度 *= 0.25;
    }
    return this.位置;
  }

  加冲击(冲量: number) {
    this.速度 += 冲量;
  }
}

export class 角色惯性器 {
  private 侧甩弹簧 = new 二阶惯性弹簧();
  private 横震弹簧 = new 二阶惯性弹簧();
  private 纵拉弹簧 = new 二阶惯性弹簧();
  private 垂压弹簧 = new 二阶惯性弹簧();
  private 上一转向 = 0;
  private 上一动作: 动作类型 = '趴着不动';
  private 上一腾空 = false;
  private 已初始化 = false;

  更新(时间: number, 增量: number, 速度: number, 转向角: number, 动作: 动作类型, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const 原始转向 = Math.max(-1, Math.min(1, 转向角));
    // 展示台未接入赛场物理时，在“拐弯歪身子”自动模拟急左右变向，便于直观看惯性畸变
    const 有效速度 = !环境 && 动作 === '拐弯歪身子' && 速度 < 1 ? 42 : 速度;
    const 有效侧偏 =
      !环境 && 动作 === '拐弯歪身子' && Math.abs(原始转向) < 0.05
        ? Math.tanh(Math.sin(时间 * 2.2) * 1.9)
        : 原始转向;

    const 是否腾空 = !!环境?.是否腾空;
    if (!this.已初始化) {
      this.已初始化 = true;
      this.上一转向 = 有效侧偏;
      this.上一动作 = 动作;
      this.上一腾空 = 是否腾空;
    }

    const 转向变化率 = Math.max(-14, Math.min(14, (有效侧偏 - this.上一转向) / dt));
    this.上一转向 = 有效侧偏;

    // 急打方向瞬间的角冲击：左转(+1)瞬间把软肉与上身惯性狠狠甩向右侧(-X)
    if (Math.abs(转向变化率) > 1.2) {
      this.侧甩弹簧.加冲击(-转向变化率 * 0.42);
      this.横震弹簧.加冲击(-转向变化率 * 0.65);
    }

    // 动作切换瞬间的物理冲击（加速猛拉、急刹前顶、落地砸扁、撞车震飞）
    if (动作 !== this.上一动作) {
      if (动作 === '大喷') {
        this.纵拉弹簧.加冲击(5.5);
        this.垂压弹簧.加冲击(-3.2);
      } else if (动作 === '连喷') {
        this.纵拉弹簧.加冲击(4.2);
        this.垂压弹簧.加冲击(-2.4);
      } else if (动作 === '小喷') {
        this.纵拉弹簧.加冲击(2.8);
        this.垂压弹簧.加冲击(-1.6);
      } else if (动作 === '急刹车') {
        this.纵拉弹簧.加冲击(-6.2);
        this.垂压弹簧.加冲击(-3.0);
      } else if (动作 === '撞车震飞') {
        this.垂压弹簧.加冲击(-7.5);
        this.横震弹簧.加冲击((Math.random() > 0.5 ? 1 : -1) * 7.0);
      }
      this.上一动作 = 动作;
    }

    if (this.上一腾空 && !是否腾空) {
      this.垂压弹簧.加冲击(-6.8);
    }
    this.上一腾空 = 是否腾空;

    const 速度比 = Math.min(1.5, Math.max(0.15, 有效速度 / 42));
    const 横向过载 = 环境?.横向过载 ?? 有效侧偏 * 速度比 * 2.8;
    const 漂移侧滑 = 环境?.漂移侧滑角 ?? 0;
    const 纵向加 = 环境?.纵向加速度 ?? 0;

    // 离心甩目标：左转(+)时，离心力把重心和软肉往右(-)狠狠甩出去
    const 离心目标 = Math.max(
      -2.2,
      Math.min(2.2, -(横向过载 * 0.34 + 有效侧偏 * 速度比 * 0.85 + 漂移侧滑 * 0.65))
    );
    const 动作纵目标 =
      动作 === '大喷' ? 0.85 : 动作 === '连喷' ? 0.58 : 动作 === '小喷' ? 0.36 : 动作 === '急刹车' ? -0.95 : 0;
    const 纵目标 = Math.max(-1.4, Math.min(1.4, 纵向加 * 0.032 + 动作纵目标));
    const 垂压目标 =
      动作 === '急刹车' ? -0.35 : -Math.min(0.45, Math.abs(离心目标) * 0.22) + (是否腾空 ? 0.24 : 0);

    const 离心甩 = this.侧甩弹簧.更新(离心目标, dt, 130, 8.8, 2.5);
    const 横震 = this.横震弹簧.更新(0, dt, 240, 10.2, 2.2);
    const 纵拉 = this.纵拉弹簧.更新(纵目标, dt, 145, 10.8, 1.8);
    const 垂压 = this.垂压弹簧.更新(垂压目标, dt, 175, 11.2, 1.4);

    return {
      离心甩,
      横震,
      纵拉,
      垂压,
      有效侧偏,
      有效速度,
      转向变化率,
    };
  }
}

// ------------------------------------------
// 1. 丑黄蛤蟆高精度实现 (塑形赖蛤蟆躯干 + 粗长肌肉后腿，绝不贴浮空泡泡球)
// ------------------------------------------
function 创建蛤蟆塑形躯干几何(k: number, 是肚皮: boolean): THREE.BufferGeometry {
  const 纵段 = 30;
  const 环段 = 32;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  for (let i = 0; i <= 纵段; i++) {
    const s = i / 纵段; // 0 = 最前端嘴尖(+Z)，1 = 屁股尾椎(-Z)
    const z = (1.58 - s * 3.16) * k;
    const 端收 = Math.pow(Math.max(0.0001, Math.sin(s * Math.PI)), 0.54);

    // 宽扁大嘴头 -> 脖颈微收 -> 扁宽肥壮肚腹 -> 收尖下斜蛤蟆屁股，并在肩胯处自然隆起肌包衔接四肢
    const 头宽 = Math.exp(-Math.pow((s - 0.16) / 0.13, 2)) * 0.98;
    const 颈收 = -Math.exp(-Math.pow((s - 0.30) / 0.07, 2)) * 0.14;
    const 腹宽 = Math.exp(-Math.pow((s - 0.58) / 0.24, 2)) * 1.24;
    const 胯肩外扩 = Math.exp(-Math.pow((s - 0.76) / 0.11, 2)) * 0.18 + Math.exp(-Math.pow((s - 0.27) / 0.09, 2)) * 0.12;
    const 屁尖 = Math.max(0.18, 1.0 - Math.max(0, s - 0.72) * 1.85);
    const 半宽 = (0.28 + 头宽 + 颈收 + 腹宽 + (是肚皮 ? 0 : 胯肩外扩)) * 端收 * 屁尖 * k;

    // 扁嘴头部 -> 鼓脊驼背 -> 下斜尾骨屁股
    const 头顶高 = Math.exp(-Math.pow((s - 0.22) / 0.14, 2)) * 0.42;
    const 背弓高 = Math.exp(-Math.pow((s - 0.56) / 0.22, 2)) * 0.68;
    const 上高 = (0.14 + 头顶高 + 背弓高) * 端收 * k;
    const 下深 = (0.18 + Math.exp(-Math.pow((s - 0.54) / 0.28, 2)) * 0.32) * 端收 * k;
    const 中心Y = (0.34 + 0.18 * Math.exp(-Math.pow((s - 0.52) / 0.32, 2)) - Math.max(0, s - 0.72) * 0.28) * k;

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      let rx = cosA * 半宽;
      let ry = sinA >= 0 ? Math.pow(sinA, 0.85) * 上高 : -Math.pow(-sinA, 0.72) * 下深;

      if (sinA > 0) {
        // 眼窝后方隆起眉骨与耳后腺肉棱，直接塑在网格上，绝不单独贴泡泡球
        const 眼棱区 = Math.exp(-Math.pow((s - 0.20) / 0.08, 2)) * Math.exp(-Math.pow((Math.abs(cosA) - 0.55) / 0.26, 2));
        const 背棱区 = Math.exp(-Math.pow((s - 0.46) / 0.20, 2)) * Math.exp(-Math.pow((Math.abs(cosA) - 0.42) / 0.28, 2));
        const 皱皮 = Math.sin(s * 26 + cosA * 4) * 0.022 * k * sinA;
        ry += (眼棱区 * 0.16 + 背棱区 * 0.09) * k + 皱皮;
      }

      if (是肚皮) {
        // 贴合在胸腹下侧的浅黄肥肚皮壳：顶部微缩藏入体内，下腹微浮贴合
        if (sinA > 0.05) {
          rx *= 0.78;
          ry *= 0.55;
        } else {
          rx *= 0.88;
          ry = ry * 1.015 - 0.008 * k;
        }
      }

      位置.push(rx, 中心Y + ry, z);
      uv坐标.push(j / 环段, s * 1.5);
    }
  }

  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function 创建肌肉腿段几何(长: number, 上粗: number, 肚粗: number, 下粗: number, 扁宽比 = 1.15): THREE.BufferGeometry {
  const 圆柱 = new THREE.CylinderGeometry(1, 1, 长, 16, 14);
  const pos = 圆柱.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // [-长/2, +长/2]，+长/2 为上端，-长/2 为下端
    const t = Math.max(0, Math.min(1, 0.5 - y / 长)); // 0=上端关节, 1=下端关节
    const 肌肚 = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const 半径 = 上粗 + (下粗 - 上粗) * t + 肚粗 * 肌肚;
    pos.setX(i, pos.getX(i) * 半径 * 扁宽比);
    pos.setZ(i, pos.getZ(i) * 半径);
  }
  圆柱.computeVertexNormals();
  return 圆柱;
}

const 融合段数 = 10;
const 融合环数 = 16;
const _融合P0 = new THREE.Vector3();
const _融合H = new THREE.Vector3();
const _融合K = new THREE.Vector3();
const _融合C1 = new THREE.Vector3();
const _融合C2 = new THREE.Vector3();
const _融合切线0 = new THREE.Vector3();
const _融合切线1 = new THREE.Vector3();
const _融合法线 = new THREE.Vector3();
const _融合副法 = new THREE.Vector3();
const _融合中心 = new THREE.Vector3();
const _融合旋转 = new THREE.Quaternion();
const _融合上参考 = new THREE.Vector3(0, 1, 0);
const _融合前参考 = new THREE.Vector3(0, 0, 1);

function 创建融合肉套网格(材质: THREE.Material): THREE.Mesh {
  const 顶点数 = (融合段数 + 1) * (融合环数 + 1);
  const 位置 = new Float32Array(顶点数 * 3);
  const uv = new Float32Array(顶点数 * 2);
  const 索引: number[] = [];

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    for (let j = 0; j <= 融合环数; j++) {
      const v = j / 融合环数;
      const idx = i * (融合环数 + 1) + j;
      uv[idx * 2] = v * 1.2;
      uv[idx * 2 + 1] = u * 1.4;
    }
  }
  for (let i = 0; i < 融合段数; i++) {
    for (let j = 0; j < 融合环数; j++) {
      const a = i * (融合环数 + 1) + j;
      const b = a + 融合环数 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(索引);
  const mesh = new THREE.Mesh(geo, 材质);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function 更新融合肉套网格(
  网格: THREE.Mesh,
  p0: THREE.Vector3,
  h: THREE.Vector3,
  k点: THREE.Vector3,
  k: number,
  是后腿: boolean
) {
  _融合C1.copy(h);
  _融合C2.copy(k点).sub(h).multiplyScalar(0.45).add(h);

  const posAttr = 网格.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    const inv = 1 - u;
    const b0 = inv * inv * inv;
    const b1 = 3 * inv * inv * u;
    const b2 = 3 * inv * u * u;
    const b3 = u * u * u;

    _融合中心.set(
      b0 * p0.x + b1 * _融合C1.x + b2 * _融合C2.x + b3 * k点.x,
      b0 * p0.y + b1 * _融合C1.y + b2 * _融合C2.y + b3 * k点.y,
      b0 * p0.z + b1 * _融合C1.z + b2 * _融合C2.z + b3 * k点.z
    );

    const d0 = 3 * inv * inv;
    const d1 = 6 * inv * u;
    const d2 = 3 * u * u;
    _融合切线1.set(
      d0 * (_融合C1.x - p0.x) + d1 * (_融合C2.x - _融合C1.x) + d2 * (k点.x - _融合C2.x),
      d0 * (_融合C1.y - p0.y) + d1 * (_融合C2.y - _融合C1.y) + d2 * (k点.y - _融合C2.y),
      d0 * (_融合C1.z - p0.z) + d1 * (_融合C2.z - _融合C1.z) + d2 * (k点.z - _融合C2.z)
    );
    if (_融合切线1.lengthSq() < 1e-8) {
      _融合切线1.copy(k点).sub(p0);
    }
    _融合切线1.normalize();

    if (i === 0) {
      _融合切线0.copy(_融合切线1);
      _融合法线.copy(_融合上参考).addScaledVector(_融合切线1, -_融合上参考.dot(_融合切线1));
      if (_融合法线.lengthSq() < 1e-4) {
        _融合法线.copy(_融合前参考).addScaledVector(_融合切线1, -_融合前参考.dot(_融合切线1));
      }
      _融合法线.normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
    } else {
      _融合旋转.setFromUnitVectors(_融合切线0, _融合切线1);
      _融合法线.applyQuaternion(_融合旋转);
      _融合法线.addScaledVector(_融合切线1, -_融合法线.dot(_融合切线1)).normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
      _融合切线0.copy(_融合切线1);
    }

    const 肌肚 = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const rN = 是后腿
      ? (0.30 * inv + 0.19 * u + 0.15 * 肌肚) * k
      : (0.19 * inv + 0.10 * u + 0.04 * 肌肚) * k;
    const rB = 是后腿
      ? (0.36 * inv + 0.19 * u + 0.18 * 肌肚) * k
      : (0.22 * inv + 0.10 * u + 0.05 * 肌肚) * k;

    for (let j = 0; j <= 融合环数; j++) {
      const a = (j / 融合环数) * Math.PI * 2;
      const cosA = Math.cos(a) * rN;
      const sinA = Math.sin(a) * rB;
      const off = (i * (融合环数 + 1) + j) * 3;
      arr[off] = _融合中心.x + _融合法线.x * cosA + _融合副法.x * sinA;
      arr[off + 1] = _融合中心.y + _融合法线.y * cosA + _融合副法.y * sinA;
      arr[off + 2] = _融合中心.z + _融合法线.z * cosA + _融合副法.z * sinA;
    }
  }

  posAttr.needsUpdate = true;
  网格.geometry.computeVertexNormals();
}

export class 丑黄蛤蟆模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 躯干肉体组: THREE.Group = new THREE.Group();
  private 喉囊: THREE.Mesh | null = null;
  private 舌头: THREE.Mesh | null = null;
  private 眼球左: THREE.Group | null = null;
  private 眼球右: THREE.Group | null = null;
  private 节肢群: {
    根: THREE.Group;
    大腿骨节: THREE.Group;
    大腿: THREE.Group;
    融合肉套: THREE.Mesh;
    膝盖: THREE.Group;
    小腿: THREE.Mesh;
    蹼脚: THREE.Group;
    基准偏角: number;
    是左: boolean;
    是后腿: boolean;
    基准X: number;
    基准Z: number;
    锚点X: number;
    跨度X: number;
    抬升Y: number;
    基准小腿长: number;
  }[] = [];
  // 真正的三维空间动态残影队列（在世界/模型空间留下的随时间渐隐的脚印残影，绝非死贴在脚底的板子）
  private 残影队列: {
    mesh: THREE.Group;
    存活时间: number;
    寿命: number;
    材质: THREE.MeshBasicMaterial;
  }[] = [];
  private 残影采样计时: number = 0;
  private 仪表针: THREE.Mesh | null = null;
  private 惯性 = new 角色惯性器();
  private 直立进度: number = 0;
  private 爬行相位: number = 0;
  private 奔跑相位: number = 0;

  constructor() {
    super('frog', '丑黄蛤蟆', '');
    this.参数 = {
      身体缩放: 1.0,
      基础步频: 12,
      关节粗细: 0.13,
      脓包密度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '身体缩放', 名称: '体型大小', 类型: '数字', 最小值: 0.6, 最大值: 1.8, 步长: 0.1, 默认值: 1.0 },
      { 键: '基础步频', 名称: '爬行步频', 类型: '数字', 最小值: 4, 最大值: 30, 步长: 1, 默认值: 12 },
      { 键: '关节粗细', 名称: '节肢粗细', 类型: '数字', 最小值: 0.06, 最大值: 0.24, 步长: 0.01, 默认值: 0.13 },
    ];
  }

  构建() {
    this.躯干 = new THREE.Group();
    this.躯干肉体组 = new THREE.Group();
    this.躯干.add(this.躯干肉体组);
    this.模型组.add(this.躯干);

    const k = (this.参数.身体缩放 || 1.0) * 0.76;

    // 1. 连贯塑形的扁宽赖蛤蟆身子（宽扁大嘴头 + 收窄脖颈 + 肥壮肚子 + 下斜尖屁股，绝非单椭圆）
    const 身体材质 = new THREE.MeshStandardMaterial({
      map: 获取蛙皮纹理(),
      color: 0xd4be36,
      roughness: 0.68,
      metalness: 0.08,
    });
    const 身体 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, false), 身体材质);
    身体.castShadow = true;
    this.躯干肉体组.add(身体);

    // 贴合在腹底的浅黄软肚皮
    const 肚皮 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, true), 粗糙着色(0xf5e888));
    this.躯干肉体组.add(肚皮);

    // 2. 宽扁大嘴缝、鼻孔、扁贴喉囊与搞笑长粉舌
    const 嘴唇几何 = new THREE.TorusGeometry(0.76 * k, 0.048 * k, 8, 24, Math.PI);
    const 嘴唇 = new THREE.Mesh(嘴唇几何, 粗糙着色(0x4b3f0e));
    嘴唇.rotation.x = Math.PI / 2;
    嘴唇.scale.set(1.06, 0.72, 1.0);
    嘴唇.position.set(0, 0.34 * k, 1.12 * k);
    this.躯干肉体组.add(嘴唇);

    const 舌头几何 = new THREE.BoxGeometry(0.30 * k, 0.05 * k, 0.82 * k);
    this.舌头 = new THREE.Mesh(舌头几何, 光滑着色(0xff5588));
    this.舌头.position.set(0, 0.33 * k, 1.48 * k);
    this.舌头.rotation.x = 0.15;
    this.舌头.visible = false;
    this.躯干肉体组.add(this.舌头);

    for (const sx of [-0.18, 0.18]) {
      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 6, 6), 粗糙着色(0x1a1604));
      鼻孔.position.set(sx * k, 0.50 * k, 1.44 * k);
      this.躯干肉体组.add(鼻孔);
    }

    // 3. 嵌在眉骨眼窝里的大眼珠（非浮空泡泡）
    for (const sx of [-0.52, 0.52]) {
      const 眼组 = new THREE.Group();
      眼组.position.set(sx * k, 0.76 * k, 0.88 * k);

      const 眼眶 = new THREE.Mesh(new THREE.SphereGeometry(0.34 * k, 12, 10), 粗糙着色(0x9a8620));
      眼眶.scale.set(1.0, 0.76, 1.06);
      眼组.add(眼眶);

      const 眼球 = new THREE.Mesh(
        new THREE.SphereGeometry(0.27 * k, 16, 16),
        new THREE.MeshStandardMaterial({ map: 获取蛙眼纹理(), roughness: 0.12, metalness: 0.08 })
      );
      眼球.rotation.y = sx > 0 ? 0.3 : -0.3;
      眼球.position.set(0, 0.04 * k, 0.08 * k);
      眼组.add(眼球);

      const 上眼皮 = new THREE.Mesh(new THREE.TorusGeometry(0.27 * k, 0.068 * k, 6, 12, Math.PI), 粗糙着色(0x6c5d10));
      上眼皮.position.set(0, 0.10 * k, 0.08 * k);
      上眼皮.rotation.x = -0.32;
      眼组.add(上眼皮);

      this.躯干肉体组.add(眼组);
      if (sx < 0) this.眼球左 = 眼组;
      else this.眼球右 = 眼组;
    }

    // 4. 扁贴下巴底部的软喉囊（平时微贴下巴，喷气鼓起绝不成圆球）
    const 喉囊几何 = new THREE.SphereGeometry(0.30 * k, 16, 12);
    喉囊几何.scale(1.18, 0.42, 0.92);
    this.喉囊 = new THREE.Mesh(
      喉囊几何,
      new THREE.MeshStandardMaterial({
        color: 0xf7eb8c,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.喉囊.position.set(0, 0.18 * k, 0.98 * k);
    this.躯干肉体组.add(this.喉囊);

    // 5. 紧凑鞍座与气压表
    const 鞍座 = new THREE.Mesh(new THREE.BoxGeometry(0.76 * k, 0.11 * k, 0.68 * k), 金属着色(0x333333));
    鞍座.position.set(0, 0.96 * k, -0.14 * k);
    const 靠背 = new THREE.Mesh(new THREE.BoxGeometry(0.76 * k, 0.42 * k, 0.10 * k), 金属着色(0x333333));
    靠背.position.set(0, 1.18 * k, -0.44 * k);
    靠背.rotation.x = -0.25;
    const 绑带 = new THREE.Mesh(new THREE.BoxGeometry(0.84 * k, 0.05 * k, 0.84 * k), 粗糙着色(0x6b3f17));
    绑带.position.set(0, 0.93 * k, -0.14 * k);
    const 表盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * k, 0.10 * k, 0.08 * k, 12), 金属着色(0xd4af37));
    表盘.rotation.x = Math.PI / 3;
    表盘.position.set(0.42 * k, 1.00 * k, 0.30 * k);
    this.仪表针 = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.08 * k, 0.01 * k), 发光着色(0xff2200, 1.5));
    this.仪表针.position.set(0.42 * k, 1.03 * k, 0.31 * k);
    this.躯干肉体组.add(鞍座, 靠背, 绑带, 表盘, this.仪表针);

    // 6. 四条实时变形连体青蛙腿（去掉硬插接骨桥与关节球，用连体融合肉套从躯干肩胯直连到大腿与膝盖，怎么转怎么抬都严丝合缝）
    this.节肢群 = [];
    const 足位 = [
      { x: -0.64, z: 0.72, 锚x: -0.34, 角: 0.24, 左: true, 序号: 0, 后: false },
      { x: 0.64, z: 0.72, 锚x: 0.34, 角: -0.24, 左: false, 序号: 1, 后: false },
      { x: -0.74, z: -0.82, 锚x: -0.38, 角: 0.28, 左: true, 序号: 2, 后: true },
      { x: 0.74, z: -0.82, 锚x: 0.38, 角: -0.28, 左: false, 序号: 3, 后: true },
    ];
    const 蛙皮材 = 身体材质;
    const 蛙腹肉色 = 粗糙着色(0xf3e896);
    const 蹼膜肉材 = 粗糙着色(0xb5a024);

    for (const c of 足位) {
      const 是后腿 = c.后;
      const 根 = new THREE.Group();
      根.position.set(c.x * k, (是后腿 ? 0.44 : 0.42) * k, c.z * k);
      根.rotation.y = c.角;

      const 大腿骨节 = new THREE.Group();
      根.add(大腿骨节);

      const 大腿组 = new THREE.Group();
      大腿骨节.add(大腿组);

      const 跨度X = (c.左 ? -1 : 1) * (是后腿 ? 1.38 : 0.84) * k;
      const 抬升Y = (是后腿 ? 0.58 : 0.30) * k;

      // 连体实时变形肉套：从躯干内壁无缝过渡到大腿肌肉直抵膝盖，彻底消除大腿根割裂感
      const 融合肉套 = 创建融合肉套网格(蛙皮材);
      this.躯干.add(融合肉套);

      // 膝关节球严格匹配末端半径，平滑衔接更修长顺滑的小腿
      const 膝盖 = new THREE.Group();
      膝盖.position.set(跨度X, 抬升Y, 0);
      const 膝接缝 = new THREE.Mesh(
        new THREE.SphereGeometry((是后腿 ? 0.19 : 0.10) * k, 10, 10),
        蛙皮材
      );
      膝盖.add(膝接缝);
      大腿组.add(膝盖);

      // 修长纤细的青蛙小腿（比大腿更长更细，彻底告别粗短小腿）
      const 基准小腿长 = (是后腿 ? 1.86 : 1.18) * k;
      const 小腿几何 = 是后腿
        ? 创建肌肉腿段几何(基准小腿长, 0.16 * k, 0.065 * k, 0.095 * k, 1.0)
        : 创建肌肉腿段几何(基准小腿长, 0.10 * k, 0.03 * k, 0.065 * k, 1.0);
      const 肌肉小腿 = new THREE.Mesh(小腿几何, 蛙皮材);
      肌肉小腿.position.set(0, -基准小腿长 / 2, 0);
      膝盖.add(肌肉小腿);

      // 四指宽蹼大脚掌（后脚蹼极大宽厚）
      const 蹼脚组 = new THREE.Group();
      蹼脚组.position.set(0, -基准小腿长, 0);

      const 踝接缝 = new THREE.Mesh(new THREE.SphereGeometry((是后腿 ? 0.105 : 0.07) * k, 8, 8), 蛙皮材);
      踝接缝.position.y = 0.06 * k;
      蹼脚组.add(踝接缝);

      const 蹼大小 = 是后腿 ? 1.46 : 0.90;
      const 蹼膜 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 * k * 蹼大小, 0.45 * k * 蹼大小, 0.04 * k, 8, 1, false, -Math.PI / 3, (Math.PI * 2) / 3),
        蹼膜肉材
      );
      蹼膜.position.set(0, 0.02 * k, 0.22 * k * 蹼大小);
      蹼脚组.add(蹼膜);

      const 趾角度 = [-0.65, -0.22, 0.22, 0.65];
      for (const a of 趾角度) {
        const 趾长 = (0.42 + Math.abs(a) * 0.1) * k * 蹼大小;
        const 趾 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.046 * k * 蹼大小, 0.036 * k * 蹼大小, 趾长, 6),
          蛙皮材
        );
        趾.rotation.x = Math.PI / 2;
        趾.rotation.z = a;
        趾.position.set(Math.sin(a) * (趾长 / 2), 0.03 * k, Math.cos(a) * (趾长 / 2));
        const 吸盘 = new THREE.Mesh(new THREE.SphereGeometry(0.065 * k * 蹼大小, 8, 6), 蛙腹肉色);
        吸盘.position.set(Math.sin(a) * 趾长, 0.03 * k, Math.cos(a) * 趾长);
        蹼脚组.add(趾, 吸盘);
      }

      膝盖.add(蹼脚组);
      this.躯干.add(根);

      this.节肢群.push({
        根,
        大腿骨节,
        大腿: 大腿组,
        融合肉套,
        膝盖,
        小腿: 肌肉小腿,
        蹼脚: 蹼脚组,
        基准偏角: c.角,
        是左: c.左,
        是后腿,
        基准X: c.x,
        基准Z: c.z,
        锚点X: c.锚x,
        跨度X,
        抬升Y,
        基准小腿长,
      });
    }

    // 7. 三维空间动态残影队列
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xffd23a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 影膜 = new THREE.Mesh(new THREE.CylinderGeometry(0.54 * k, 0.60 * k, 0.03 * k, 8, 1, false, -Math.PI / 3, (Math.PI * 2) / 3), 材);
      影膜.position.set(0, 0.02 * k, 0.24 * k);
      残影组.add(影膜);
      残影组.visible = false;
      this.模型组.add(残影组);
      this.残影队列.push({ mesh: 残影组, 存活时间: 999, 寿命: 0.32, 材质: 材 });
    }

    // 8. 尾气挂点绑在屁股末端躯干上
    this.尾气挂点组 = [];
    for (const sx of [-0.38, 0.38]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx * k, 0.40 * k, -1.42 * k);
      this.躯干肉体组.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 9. 四只蹼脚漂移触点
    this.漂移触点组 = [];
    this.节肢群.forEach((腿, idx) => {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.015 * k, 0.16 * k);
      腿.蹼脚.add(触点);
      this.漂移触点组.push({
        键后缀: 'frog-' + idx,
        挂点: 触点,
        贴地: true,
        宽: 腿.是后腿 ? 0.34 : 0.20,
        轨色: [0.36, 0.42, 0.12],
        烟色: [0.64, 0.68, 0.28],
        烟起大: 腿.是后腿 ? 1.2 : 0.85,
        烟终大: 腿.是后腿 ? 3.3 : 2.3,
        烟频: 腿.是后腿 ? 34 : 20,
        烟浓: 0.42,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    });
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    this.动作计时 += 增量;
    const t = this.动作计时;
    const k = (this.参数.身体缩放 || 1.0) * 0.76;
    this.模型组.scale.set(1, 1, 1);
    this.躯干.rotation.set(0, 0, 0);
    this.躯干.position.set(0, 0, 0);
    this.躯干肉体组.scale.set(1, 1, 1);

    if (this.仪表针) {
      this.仪表针.rotation.z = Math.sin(时间 * 28) * 0.45 + (速度 / 60) * 2.2;
    }

    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左捣 = this.当前动作 === '向左捣乱';
    const 是右捣 = this.当前动作 === '向右捣乱';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是冲线 = this.当前动作 === '冲线';
    const 是复位 = this.当前动作 === '复位';
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 0.72) / 0.72;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 收蓄 = Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.5), 踹相.扭胯度 * (1 - 踹相.蹬腿度));
    const 击浪 = 踹相.蹬腿度;
    const 重创 = this.步进重创状态(增量);

    this.更新攻击轨迹(是捣乱, 攻向, 捣相, 0x84cc16, 0xf43f5e, 1.56 * k, 0.74 * k, 0.20);

    if (this.喉囊) {
      if (重创.激活) {
        const 气 = 1.0 + 重创.扁压 * 0.92 + Math.abs(重创.震波) * 0.22;
        this.喉囊.scale.set(气 * 1.15, 气 * 0.82, 气);
      } else if (this.当前动作 === '大喷' || this.当前动作 === '连喷') {
        const 爆气 = 1.25 + Math.sin(时间 * 30) * 0.10;
        this.喉囊.scale.set(爆气, 爆气 * 1.15, 爆气);
      } else if (是飞天) {
        const 气球 = 1.46 + Math.sin(t * 14) * 0.12;
        this.喉囊.scale.set(气球, 气球 * 1.18, 气球);
      } else if (是冲线) {
        const 欢气 = 1.32 + Math.sin(t * 10) * 0.12;
        this.喉囊.scale.set(欢气, 欢气 * 1.15, 欢气);
      } else if (this.当前动作 === '急刹车') {
        this.喉囊.scale.set(1.15, 0.65, 1.15);
      } else {
        const 呼吸 = 1.0 + Math.sin(时间 * 4.8) * 0.15;
        this.喉囊.scale.set(呼吸, 呼吸 * 1.10, 呼吸);
      }
    }

    if (this.眼球左 && this.眼球右) {
      if (重创.激活) {
        const 暴凸 = 1.0 + 重创.扁压 * 0.85;
        this.眼球左.scale.set(暴凸 * (重创.推向 > 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球右.scale.set(暴凸 * (重创.推向 < 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球左.position.y = (0.76 + 重创.包络 * 0.26 + Math.sin(t * 42) * 0.08) * k;
        this.眼球右.position.y = (0.76 + 重创.包络 * 0.18 - Math.sin(t * 42) * 0.08) * k;
      } else {
        this.眼球左.scale.set(1, 1, 1);
        this.眼球右.scale.set(1, 1, 1);
        const 眼晃 = Math.sin(时间 * 18) * 0.04 * k;
        this.眼球左.position.y = 0.76 * k + 眼晃;
        this.眼球右.position.y = 0.76 * k - 眼晃;
      }
      this.眼球左.rotation.z = Math.sin(时间 * 12) * 0.12 + (重创.激活 ? 重创.震波 * 0.45 : 0);
      this.眼球右.rotation.z = -Math.sin(时间 * 12) * 0.12 + (重创.激活 ? -重创.震波 * 0.45 : 0);
    }

    if (this.舌头) {
      const 吐舌 = 重创.激活 || 是复位 || 速度 > 18 || this.当前动作 === '大喷' || this.当前动作 === '连喷' || this.当前动作 === '撞车震飞' || 是捣乱 || 是飞天 || 是冲线;
      this.舌头.visible = 吐舌;
      if (吐舌) {
        if (重创.激活) {
          this.舌头.rotation.x = 0.48 + 重创.震波 * 0.35;
          this.舌头.rotation.y = 重创.推向 * 0.85 * 重创.包络;
          this.舌头.scale.set(1.3, 1.3, 1.45 + 重创.包络 * 0.9);
        } else if (是捣乱) {
          this.舌头.rotation.x = 0.06;
          this.舌头.rotation.y = 攻向 * (0.48 + 击浪 * 0.58);
          this.舌头.scale.set(1.25, 1.25, 1.2 + 击浪 * 1.25);
        } else if (是飞天) {
          this.舌头.rotation.x = -0.22 + Math.sin(t * 24) * 0.42;
          this.舌头.rotation.y = Math.cos(t * 18) * 0.55;
          this.舌头.scale.set(1.0, 1.0, 1.15 + Math.sin(t * 22) * 0.3);
        } else {
          this.舌头.rotation.x = 0.2 + Math.sin(时间 * 36) * 0.35;
          this.舌头.rotation.y = Math.cos(时间 * 26) * 0.28;
          this.舌头.scale.set(1.0, 1.0, 1.0 + Math.sin(时间 * 30) * 0.4);
        }
      }
    }

    const 正在运动 = (速度 > 0.5 || this.当前动作 !== '趴着不动') && !是飞天 && !是捣乱 && !是冲线 && !是复位;
    const 惯性态 = this.惯性.更新(时间, 增量, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏 * 0.85;
    let 摆幅 = 正在运动 ? Math.max(0.45, Math.min(1.05, 0.52 + 惯性态.有效速度 / 48)) : 0.14;

    // 触发小喷、连喷、大喷或冲线庆祝时抬起直立；平时前进与巡航全程四肢趴地爬行
    const 安全增量 = Math.max(0.001, Math.min(0.08, 增量));
    const 是大喷 = this.当前动作 === '大喷';
    const 是连喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 是喷火加速 = 是小喷 || 是连喷 || 是大喷;
    const 目标直立 = 是喷火加速 || 是冲线 ? 1.0 : 0.0;
    const 过渡速度 = 目标直立 > this.直立进度 ? 7.2 : 5.8;
    this.直立进度 += (目标直立 - this.直立进度) * (1 - Math.exp(-过渡速度 * 安全增量));
    if (Math.abs(目标直立 - this.直立进度) < 0.002) this.直立进度 = 目标直立;
    const u = Math.max(0, Math.min(1, this.直立进度));
    const uS = u * u * (3 - 2 * u);

    // 平时前进与巡航采用高频青蛙跳跃步态（前后对称连蹦带跳，绝不慢吞吞四脚交替）；只有触发小喷、连喷、大喷时才抬起直立奔跑
    const 步频倍率 = Math.max(0.4, (this.参数.基础步频 || 12) / 12);
    const 跳跃频率 = 正在运动
      ? Math.min(72.0, (16.5 + 惯性态.有效速度 * 1.28) * 步频倍率)
      : 3.2;
    this.爬行相位 += 安全增量 * 跳跃频率;

    const 档位加频 = 是大喷 ? 17.0 : 是连喷 ? 10.0 : 是小喷 ? 4.0 : 0;
    const 奔跑频率 = Math.min(68.0, (19.0 + 惯性态.有效速度 * 0.46 + 档位加频) * 步频倍率);
    this.奔跑相位 += 安全增量 * 奔跑频率;

    switch (this.当前动作) {
      case '趴着不动':
        if (!正在运动) {
          this.躯干.position.y = Math.sin(时间 * 3) * 0.04;
          摆幅 = 0.1;
        }
        break;
      case '起步抖动': {
        const 热身周期 = (t % 3.0);
        if (热身周期 < 1.0) {
          const 阶段1 = 热身周期;
          this.躯干.position.y = 0.02 + Math.sin(阶段1 * Math.PI * 2) * 0.04;
          this.躯干.rotation.x = -0.05;
          if (this.喉囊) {
            const 鼓 = 1.0 + Math.sin(阶段1 * Math.PI * 2) * 0.25;
            this.喉囊.scale.set(鼓, 鼓 * 1.15, 鼓);
          }
          if (this.眼球左 && this.眼球右) {
            this.眼球左.position.y = (0.76 + Math.sin(阶段1 * Math.PI * 4) * 0.08) * k;
            this.眼球右.position.y = (0.76 - Math.sin(阶段1 * Math.PI * 4) * 0.08) * k;
          }
          摆幅 = 0.25;
        } else if (热身周期 < 2.0) {
          const 阶段2 = 热身周期 - 1.0;
          this.躯干.position.y = 0.04 + Math.abs(Math.sin(阶段2 * 10)) * 0.06;
          this.躯干.rotation.z = Math.sin(阶段2 * 10) * 0.10;
          if (this.舌头) {
            this.舌头.visible = true;
            this.舌头.scale.z = 0.5 + Math.sin(阶段2 * 12) * 0.4;
            this.舌头.rotation.y = Math.cos(阶段2 * 10) * 0.3;
          }
          摆幅 = 0.45;
        } else {
          const 阶段3 = 热身周期 - 2.0;
          const 蓄力震 = Math.sin(阶段3 * 40) * 0.025;
          this.躯干.position.y = -0.06 * k + 蓄力震;
          this.躯干.rotation.x = 0.24 + 蓄力震 * 2;
          this.躯干.rotation.z = 0;
          if (this.喉囊) {
            this.喉囊.scale.set(1.24, 1.30, 1.24);
          }
          if (this.舌头) this.舌头.visible = false;
          摆幅 = 0.12;
        }
        break;
      }
      case '拐弯歪身子':
        摆幅 = 0.88;
        break;
      case '急刹车':
        this.躯干.rotation.x = -Math.exp(-t * 5) * Math.sin(t * 14) * 0.40;
        this.躯干肉体组.scale.z = 0.84;
        this.躯干肉体组.scale.y = 0.78;
        this.躯干.position.y = 0.02;
        摆幅 = 0.05;
        break;
      case '打晕晃头':
        this.躯干.rotation.z = Math.sin(t * 7) * 0.52;
        this.躯干.rotation.x = Math.cos(t * 5) * 0.32;
        摆幅 = 0.22;
        break;
      case '小喷':
        if (this.喉囊) this.喉囊.scale.set(1.18, 1.24, 1.18);
        this.躯干肉体组.scale.z = 1.10;
        摆幅 = 1.05;
        break;
      case '连喷':
        if (this.喉囊) this.喉囊.scale.set(1.25, 1.32, 1.25);
        this.躯干肉体组.scale.z = 1.18;
        this.躯干肉体组.scale.y = 0.95;
        摆幅 = 1.15;
        break;
      case '大喷':
        if (this.喉囊) this.喉囊.scale.set(1.34, 1.40, 1.34);
        this.躯干肉体组.scale.z = 1.24;
        this.躯干肉体组.scale.y = 0.92;
        摆幅 = 1.25;
        break;
      case '撞车震飞': {
        const 震 = Math.exp(-t * 5);
        this.躯干肉体组.scale.y = 0.65 + (1 - 震) * 0.35;
        this.躯干肉体组.scale.x = 1.28 - (1 - 震) * 0.28;
        this.躯干.rotation.z = Math.sin(t * 32) * 震 * 0.62;
        this.躯干.position.y = 0.16 + Math.abs(Math.sin(t * 22)) * 0.34;
        break;
      }
      case '冲线': {
        const 欢跳 = Math.abs(Math.sin(t * 6.2));
        this.躯干.rotation.x = 0.08 * uS - 0.36 * (1 - uS) - 欢跳 * 0.08;
        this.躯干.rotation.y = Math.sin(t * 5.2) * 0.36;
        this.躯干.rotation.z = Math.sin(t * 9.5) * 0.14;
        this.躯干.position.y = (0.12 + 欢跳 * 0.72) * k;
        摆幅 = 0;
        break;
      }
      case '飞天悬空': {
        this.躯干.position.y = (环境?.飞行高度 || 1.05) * k + Math.sin(t * 4.5) * 0.16 * k;
        this.躯干.rotation.x = -0.18 + Math.sin(t * 5.2) * 0.10;
        this.躯干.rotation.z = Math.cos(t * 4.2) * 0.14;
        this.躯干肉体组.scale.set(1.06, 1.12, 1.04);
        摆幅 = 0;
        break;
      }
      case '向左捣乱':
      case '向右捣乱': {
        this.躯干.position.y = 0.08 * k + (0.14 * 踹相.抬腿度 + 0.22 * 击浪) * k;
        this.躯干.position.x = (-攻向 * 0.14 * 踹相.扭胯度 + 攻向 * 0.26 * 击浪) * k;
        this.躯干.rotation.z = 攻向 * (0.16 * 踹相.扭胯度 + 0.34 * 击浪);
        this.躯干.rotation.y = 攻向 * (-0.18 * 踹相.扭胯度 + 0.46 * 击浪);
        this.躯干.rotation.x = -0.10 * 击浪;
        摆幅 = 0;
        break;
      }
      case '复位': {
        // 抛物线飞回跑道中间再肚皮拍地摔扁、打嗝弹起复位（绝不原地瞬移）
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          if (!环境) {
            this.躯干.position.x = -1.75 * k * (1 - e);
            this.躯干.position.y = Math.sin(p * Math.PI) * 1.75 * k;
          }
          this.躯干.rotation.x = 0.28 + Math.sin(p * Math.PI) * 0.24;
          this.躯干.rotation.z = Math.sin(p * Math.PI * 2) * 0.24;
          this.躯干.rotation.y = (1 - e) * 0.42;
          this.躯干肉体组.scale.set(0.88, 1.18, 0.94);
        } else if (位 < 0.84) {
          const s = Math.sin(((位 - 0.68) / 0.16) * Math.PI);
          this.躯干.position.y = -0.05 * k * s;
          this.躯干肉体组.scale.set(1 + s * 0.52, Math.max(0.48, 1 - s * 0.48), 1 + s * 0.42);
          if (this.喉囊) this.喉囊.scale.set(1 + s * 0.65, 1 + s * 0.35, 1 + s * 0.65);
        } else {
          const b = Math.sin(((位 - 0.84) / 0.16) * Math.PI);
          this.躯干.position.y = b * 0.44 * k;
          this.躯干.rotation.x = -b * 0.26;
          this.躯干肉体组.scale.set(1 - b * 0.14, 1 + b * 0.22, 1 - b * 0.10);
          if (this.喉囊) this.喉囊.scale.set(1 + b * 0.55, 1 + b * 0.65, 1 + b * 0.55);
        }
        摆幅 = 0;
        break;
      }
    }

    const 跳动强度 = 正在运动 ? 摆幅 : 0;
    const 跳正弦 = Math.sin(this.爬行相位);
    const 跳余弦 = Math.cos(this.爬行相位);
    const 腾空跃度 = 跳正弦 > 0 ? Math.pow(跳正弦, 0.72) : 0;
    const 前爪正弦 = Math.sin(this.爬行相位 + 0.45);
    const 前爪余弦 = Math.cos(this.爬行相位 + 0.45);
    const 前爪腾空 = 前爪正弦 > 0 ? Math.pow(前爪正弦, 0.72) : 0;

    if (this.当前动作 !== '急刹车' && 正在运动) {
      const 跳跃起伏 = 腾空跃度 * 0.76 * k * 跳动强度 * (1 - uS);
      const 直立跑颠 = Math.abs(Math.sin(this.奔跑相位)) * 0.44 * k * uS;
      this.躯干.position.y += 跳跃起伏 + 直立跑颠;
      this.躯干.rotation.x += (-跳余弦 * 0.18 - 腾空跃度 * 0.14) * 跳动强度 * (1 - uS);
    }

    // 喷火直立：托起躯干让大嘴鼻孔正对着天，身子狂野扭摆
    const 直立仰角 = -Math.PI * 0.48 * uS + Math.sin(this.奔跑相位 * 2) * 0.04 * uS;
    this.躯干.position.y += 3.82 * k * uS;
    this.躯干.position.z += 0.35 * k * uS;
    this.躯干.rotation.x += 直立仰角;
    this.躯干.rotation.z += Math.sin(this.奔跑相位) * 0.19 * uS;
    this.躯干.rotation.y += Math.sin(this.奔跑相位) * 0.15 * uS;

    // 离心惯性畸变（带防侧翻限幅与防穿地抬升，漂移歪身子时肚皮、嘴巴和低侧脚掌绝不钻地）
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;
    const 仰角护栏 = 1 - 0.80 * uS;
    const 惯性侧倾 = Math.max(-0.34, Math.min(0.34, 离心 * 0.22 - 侧偏 * 0.16 + 震 * 0.09)) * (1 - 0.45 * uS);
    this.躯干.rotation.z += 惯性侧倾;
    this.躯干.rotation.y += Math.max(-0.38, Math.min(0.38, 侧偏 * 0.30 - 离心 * 0.10)) * (1 - 0.45 * uS);
    this.躯干.rotation.x += Math.max(-0.22, Math.min(0.22, -纵拉 * 0.14 + Math.abs(离心) * 0.06)) * 仰角护栏;
    this.躯干.position.x += Math.max(-0.36 * k, Math.min(0.36 * k, 离心 * 0.16 + 震 * 0.06));
    this.躯干.position.y += Math.max(0, 垂压 * 0.14) * (1 - 0.55 * uS);

    const 跳压高 = 跳动强度 > 0 ? (1 - uS) * (腾空跃度 * 0.06 - (1 - 腾空跃度) * 0.06) : 0;
    const 肉压宽 = Math.max(0.76, Math.min(1.42, 1.0 + Math.abs(离心) * 0.18 - 垂压 * 0.22 - 纵拉 * 0.14 - 跳压高 * 0.5));
    const 肉压高 = Math.max(0.68, Math.min(1.32, 1.0 - Math.abs(离心) * 0.14 + 垂压 * 0.26 - Math.max(0, 纵拉) * 0.10 + 跳压高));
    const 肉拉长 = Math.max(0.74, Math.min(1.44, 1.0 + 纵拉 * 0.20 + 跳压高 * 0.6));
    this.躯干肉体组.scale.set(
      this.躯干肉体组.scale.x * 肉压宽,
      this.躯干肉体组.scale.y * 肉压高,
      this.躯干肉体组.scale.z * 肉拉长
    );
    this.躯干肉体组.position.set(
      Math.max(-0.18 * k, Math.min(0.18 * k, (离心 + 震 * 0.55) * 0.07)),
      Math.max(0, 垂压 * 0.04),
      纵拉 * 0.05
    );
    const 肉体侧滚 = Math.max(-0.16, Math.min(0.16, -(离心 * 0.14 + 震 * 0.08))) * (1 - 0.5 * uS);
    this.躯干肉体组.rotation.set(0, 0, 肉体侧滚);

    // 【重创！受击形变：惨变青蛙大饼 + 横向扭甩剧震】
    if (重创.激活) {
      this.躯干肉体组.scale.x *= 1 + 重创.扁压 * 0.58;
      this.躯干肉体组.scale.y *= Math.max(0.46, 1 - 重创.扁压 * 0.46);
      this.躯干肉体组.scale.z *= 1 + 重创.扁压 * 0.42;
      this.躯干.rotation.z += -重创.推向 * 0.58 * 重创.包络 + 重创.震波 * 0.24;
      this.躯干.rotation.y += 重创.推向 * 0.46 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.28 * k * 重创.包络;
      this.躯干.position.y += 重创.包络 * 0.24 * k;
    }

    // 漂移/歪身子防躯干穿地：按身体倾斜后的最低侧翼与前后缘反推安全离地高度
    const 是否腾空 = !!环境?.是否腾空 || (是复位 && 复相 < 0.68);
    const 总侧倾角 = this.躯干.rotation.z + this.躯干肉体组.rotation.z;
    const 侧倾弧度 = Math.abs(总侧倾角);
    if (uS < 0.85 && !是飞天 && !是否腾空) {
      const 倾斜低侧X = 总侧倾角 >= 0 ? -1.15 * k : 1.15 * k;
      const 中心地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 低侧地高 = 获取局部地面高度(this.躯干.position.x + 倾斜低侧X, this.躯干.position.z, 环境);
      const 鼻尖地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z + 1.25 * k, 环境);
      const 尾端地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z - 1.25 * k, 环境);
      const 躯干地面顶 = Math.max(中心地高, 低侧地高, 鼻尖地高, 尾端地高);
      const 侧倾下沉 = 1.28 * k * 肉压宽 * Math.sin(侧倾弧度);
      const 俯仰下沉 = 1.35 * k * Math.sin(Math.min(0.45, Math.abs(this.躯干.rotation.x)));
      const 躯干安全底高 = 躯干地面顶 + (0.08 * k + 侧倾下沉 + 俯仰下沉) * (1 - uS * 0.7);
      if (this.躯干.position.y < 躯干安全底高) {
        this.躯干.position.y = 躯干安全底高;
      }
    }

    for (const 喷口 of this.尾气挂点组) {
      喷口.rotation.x = 1.35 * uS;
    }

    if (this.眼球左 && this.眼球右) {
      this.眼球左.position.x = -0.52 * k + 离心 * 0.07 * k + 震 * 0.04 * k - (重创.激活 ? 重创.扁压 * 0.22 * k : 0);
      this.眼球右.position.x = 0.52 * k + 离心 * 0.07 * k + 震 * 0.04 * k + (重创.激活 ? 重创.扁压 * 0.22 * k : 0);
    }
    if (this.喉囊) {
      this.喉囊.position.x = 离心 * 0.08 * k + (重创.激活 ? 重创.推向 * 重创.震波 * 0.14 * k : 0);
    }

    // 【真三维矩阵IK反向运动学 + 实时连体变形腿根：平时跳跃式连蹦带跳，喷火直立狂野大步跨】
    const 纵向加速度 = 环境?.纵向加速度 || 0;
    const 横向过载 = 环境?.横向过载 || 0;

    this.躯干.updateMatrix();
    this.躯干肉体组.updateMatrix();

    this.节肢群.forEach((腿, i) => {
      const 奔跑腿相 = this.奔跑相位 + (腿.是左 ? 0 : Math.PI);
      const 奔跑正弦 = Math.sin(奔跑腿相);
      const 奔跑余弦 = Math.cos(奔跑腿相);
      const 奔跑抬起 = 奔跑正弦 > 0 ? Math.pow(奔跑正弦, 0.65) : 0;
      const 奔跑蹬地 = 奔跑正弦 <= 0 ? (-奔跑正弦) : 0;
      const 前迈高踢 = Math.max(0, -奔跑余弦);

      const 腿侧向 = 腿.是左 ? 1 : -1;
      const 是倾斜低侧 = (总侧倾角 > 0.03 && 腿.是左) || (总侧倾角 < -0.03 && !腿.是左);
      const 抗压上抬Z = 是倾斜低侧
        ? (腿.是左 ? -1 : 1) * Math.min(0.32, 侧倾弧度 * 0.72) * (1 - uS)
        : 0;
      const 跳跃摆角 = 腿.是后腿
        ? (0.18 * 腾空跃度 - 0.34 * 跳余弦) * Math.min(0.45, 跳动强度 * 0.42)
        : (-0.32 * 前爪余弦) * Math.min(0.42, 跳动强度 * 0.38);
      const 根Y = 腿.基准偏角 + 腿侧向 * 跳跃摆角 - 侧偏 * 0.16;

      腿.根.position.set(腿.基准X * k, (腿.是后腿 ? 0.44 : 0.42) * k, 腿.基准Z * k);

      const 腿攻侧 = 腿.基准X * 攻向 > 0;
      if (是飞天) {
        const 划动 = Math.sin(t * 17 + i * 1.65);
        _临时欧拉.set(划动 * 0.35, 根Y, (腿.是左 ? -0.35 : 0.35) + Math.cos(t * 14 + i) * 0.25, 'XYZ');
        腿.根.quaternion.setFromEuler(_临时欧拉);
        腿.大腿骨节.quaternion.identity();
        腿.大腿.rotation.set(划动 * 0.42, 0, (腿.是左 ? -0.25 : 0.25) + Math.cos(t * 15 + i) * 0.32);
      } else if (是捣乱) {
        if (腿攻侧) {
          // 第一步抬腿折膝 -> 第二步扭胯把脚掌对准左右 -> 第三步膝盖伸直侧踹出去
          const 前折 = 踹相.抬腿度 * (1 - 踹相.扭胯度 * 0.25);
          _临时欧拉.set(-0.62 * 前折, 根Y + 攻向 * (0.28 * 踹相.抬腿度 - 0.72 * 踹相.扭胯度 + 0.52 * 踹相.蹬腿度), 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(
            -0.55 * 踹相.抬腿度 + 0.42 * 踹相.蹬腿度,
            0,
            (腿.是左 ? 1 : -1) * (-0.52 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.18 * 踹相.扭胯度 + 0.58 * 踹相.蹬腿度)
          );
        } else {
          _临时欧拉.set(0, 根Y, 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(0, 0, 0);
        }
      } else if (腿.是后腿) {
        _临时欧拉.set(0, 根Y, 抗压上抬Z, 'XYZ');
        const 爬行根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 庆跳 = Math.abs(Math.sin(t * 6.2));
        // 直立狂野大跨步或冲线直立双腿欢跳：膝盖往身体两侧打开
        const 摆腿角X = 是冲线 ? -0.32 - 庆跳 * 0.36 : -0.42 - 0.62 * 奔跑抬起 + 0.32 * 奔跑余弦;
        const 膝外拢Y = (腿.是左 ? 0.24 : -0.24) + 侧偏 * 0.18;
        _临时欧拉.set(摆腿角X, 膝外拢Y, -侧偏 * 0.14, 'YXZ');
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立根四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行根四元).slerp(直立根四元, uS * 0.25);
        _临时四元数.copy(爬行根四元).slerp(直立根四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        const 直立外张Z = (腿.是左 ? 1 : -1) * (是冲线 ? 0.96 - 庆跳 * 0.18 : 1.22 - 0.34 * 奔跑抬起);
        const 跳跃大腿Z = (腿.是左 ? -0.22 : 0.22) + (腿.是左 ? 0.34 : -0.34) * 腾空跃度 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (跳余弦 * 跳动强度 * 0.18),
          0,
          (1 - uS) * 跳跃大腿Z + uS * 直立外张Z
        );
      } else {
        // 跑的时候两条手臂向身体左右两侧大大张开、狂野乱挥；冲线直立高举双爪欢呼！
        _临时欧拉.set(0, 根Y, 抗压上抬Z, 'XYZ');
        const 爬行前根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 摆臂 = 是冲线
          ? Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35)) * 1.05
          : Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
        _临时欧拉.set(
          是冲线 ? -0.58 - Math.abs(摆臂) * 0.28 : -0.12 - 摆臂 * 0.52,
          侧偏 * 0.18,
          (腿.是左 ? -0.36 : 0.36) + 摆臂 * (腿.是左 ? -0.34 : 0.34),
          'YXZ'
        );
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立臂四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行前根四元).slerp(直立臂四元, uS * 0.25);
        _临时四元数.copy(爬行前根四元).slerp(直立臂四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        const 跳跃前臂Z = (腿.是左 ? -0.10 : 0.10) + (腿.是左 ? 0.24 : -0.24) * 前爪腾空 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (前爪余弦 * 跳动强度 * 0.18),
          0,
          (1 - uS) * 跳跃前臂Z + uS * (腿.是左 ? (是冲线 ? 0.24 : 0.42) : (是冲线 ? -0.24 : -0.42))
        );
      }

      腿.根.updateMatrix();
      腿.大腿骨节.updateMatrix();
      腿.大腿.updateMatrix();

      // 实时用躯干肉体锚点 -> 髋/肩骨节 -> 膝/肘节点刷新无缝连体变形肉套
      _融合P0.set(腿.锚点X * k, (腿.是后腿 ? 0.42 : 0.42) * k, 腿.基准Z * k).applyMatrix4(this.躯干肉体组.matrix);
      _临时矩阵B.multiplyMatrices(腿.根.matrix, 腿.大腿骨节.matrix);
      _融合H.set(0, 0, 0).applyMatrix4(_临时矩阵B);
      _临时矩阵C.multiplyMatrices(_临时矩阵B, 腿.大腿.matrix);
      _融合K.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵C);
      更新融合肉套网格(腿.融合肉套, _融合P0, _融合H, _融合K, k, 腿.是后腿);

      // 计算模型空间中的真实膝/肘坐标
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, _临时矩阵C);
      _临时向量2.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵A);
      const kx = _临时向量2.x;
      const ky = _临时向量2.y;
      const kz = _临时向量2.z;

      const 是前肢 = !腿.是后腿;
      const 纵向受力比 = 1.0 + (是前肢 ? -1 : 1) * Math.max(-0.5, Math.min(0.5, 纵向加速度 / 20));
      const 横向过载比 = 1.0 + (腿.是左 ? -1 : 1) * Math.max(-0.6, Math.min(0.6, 横向过载 / 15));
      const 肢体总荷载 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0.1, 纵向受力比 * 横向过载比);
      const 关节缓冲抬升 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0, Math.min(0.05 * k, (1.0 - 肢体总荷载) * 0.04 * k));

      const 实际趾长 = (腿.是后腿 ? 0.80 : 0.46) * k;
      const 有效脚朝向 = 是捣乱 && 腿攻侧
        ? 攻向 * (-0.42 * 踹相.扭胯度 + 0.72 * 踹相.蹬腿度)
        : 腿.是后腿
          ? ((1 - uS) * (腿.是左 ? 0.26 : -0.26) + uS * ((腿.是左 ? 0.28 : -0.28) + (腿.是左 ? 0.36 : -0.36) * 奔跑抬起 + 侧偏 * 0.25))
          : ((1 - uS) * 根Y + uS * (腿.是左 ? 0.52 : -0.52));

      const 跳跃蹼弯 = 腿.是后腿
        ? (腾空跃度 * 0.34 * Math.min(1.0, 跳动强度) - (1 - 腾空跃度) * 0.14 * Math.min(1.0, 跳动强度))
        : (前爪腾空 * 0.26 * Math.min(1.0, 跳动强度));
      const 直立蹼弯 = 奔跑正弦 > 0 ? (0.36 * 奔跑抬起) : (-0.18 * 奔跑蹬地);
      const 摆臂值 = Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
      const 直立手弯 = 0.12 - 摆臂值 * 0.32;
      const 蹼弯曲 = 是飞天
        ? Math.sin(t * 18 + i) * 0.48
        : 是捣乱 && 腿攻侧
          ? 0.26 * 踹相.屈膝度 - 0.35 * 踹相.蹬腿度
          : 腿.是后腿
            ? ((1 - uS) * 跳跃蹼弯 + uS * 直立蹼弯)
            : ((1 - uS) * 跳跃蹼弯 + uS * 直立手弯);

      if (this.漂移触点组[i]) {
        this.漂移触点组[i].贴地 = !是飞天 && !(是复位 && 复相 < 0.68) && !(是捣乱 && 腿攻侧) && (腿.是后腿
          ? (!是否腾空 && !是冲线 && (uS > 0.35 ? (奔跑正弦 <= -0.20) : (腾空跃度 <= 0.18)))
          : (!是否腾空 && !是冲线 && uS < 0.25 && 前爪腾空 <= 0.18));
      }

      const 脚掌张开侧倾 = 是捣乱 && 腿攻侧
        ? 攻向 * (0.92 * 踹相.扭胯度 + 0.36 * 踹相.蹬腿度)
        : 腿.是后腿
          ? ((腿.是左 ? 0.46 : -0.46) * 奔跑抬起 * uS)
          : 0;
      const 最低点补偿 = 0.065 * k + Math.max(
        0,
        实际趾长 * Math.sin(Math.max(0, 蹼弯曲)),
        0.20 * k * Math.sin(Math.max(0, -蹼弯曲)),
        0.55 * k * Math.abs(Math.sin(脚掌张开侧倾))
      );

      let 目标脚踝X = kx;
      let 目标脚踝Y: number;
      let 目标脚踝Z = kz;
      let 脚底最高地面 = 0;
      if (是飞天 || 是否腾空) {
        const 踢频 = 是复位 ? 18 : 17;
        目标脚踝X = kx + (腿.基准X > 0 ? 0.34 : -0.34) * k + Math.cos(t * 15 + i * 1.4) * 0.22 * k;
        目标脚踝Z = kz + Math.cos(t * 16 + i * 1.6) * 0.44 * k;
        目标脚踝Y = ky - (腿.是后腿 ? 0.48 : 0.36) * k + Math.sin(t * 踢频 + i * 1.5) * 0.28 * k;
      } else if (是捣乱) {
        if (腿攻侧) {
          // 第一步抬膝折腿90度 -> 第二步扭胯把脚掌对准左侧或右侧 -> 第三步伸直膝盖侧踹出去
          const 踏步X = 攻向 * (-0.08 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.42 * 踹相.扭胯度 + 1.95 * 踹相.蹬腿度) * k;
          目标脚踝X = kx + 踏步X;
          目标脚踝Z = kz + (0.28 * 踹相.抬腿度 * (1 - 踹相.蹬腿度) + (腿.是后腿 ? 0.06 : 0.16)) * k;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = Math.max(
            脚底最高地面 + 最低点补偿,
            ky + (-0.36 * 踹相.屈膝度 * (1 - 踹相.扭胯度 * 0.85) + 0.14 * 踹相.扭胯度 + 0.42 * 踹相.蹬腿度) * k
          );
        } else {
          目标脚踝X = kx;
          目标脚踝Z = kz;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = 脚底最高地面 + 最低点补偿;
        }
      } else if (腿.是后腿) {
        const 庆跳 = Math.abs(Math.sin(t * 6.2));
        // 平时两只后腿同步蓄力蹬跳离地；直立跑时脚掌高高抬起并猛往前大步跨出；冲线时站直双腿一齐蹦高庆祝
        const 爬行脚X = kx + (腿.是左 ? 0.10 : -0.10) * k;
        const 爬行脚Z = kz - (0.48 + 0.44 * 跳余弦 * Math.min(1.0, 跳动强度)) * k;
        const 地面跟高 = 获取局部地面高度(爬行脚X, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 爬行地面高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 爬行地面高 + 最低点补偿;
        const 爬行脚Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 庆跳 * 0.65 * k : (腾空跃度 > 0 ? 腾空跃度 * 0.78 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );

        const 直立脚X = 是冲线
          ? kx * 0.92 + (腿.是左 ? 0.06 : -0.06) * k
          : kx + (腿.是左 ? (0.14 - 0.28 * 奔跑抬起) : (-0.14 + 0.28 * 奔跑抬起)) * k;
        const 直立脚Z = 是冲线 ? 0.08 * k : +0.38 * k - 0.96 * k * 奔跑余弦 + 0.28 * k * 奔跑抬起;
        const 直立地面高 = Math.max(
          获取局部地面高度(直立脚X, 直立脚Z, 环境),
          获取局部地面高度(直立脚X + Math.sin(有效脚朝向) * 实际趾长, 直立脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境)
        );
        const 悬空摆高 = 奔跑抬起 * 1.62 * k + 前迈高踢 * 0.35 * k;
        const 直立悬空底高 = 直立地面高 + 最低点补偿 + 0.10 * k + Math.abs(Math.sin(this.奔跑相位)) * 0.22 * k;
        const 直立脚Y = 是冲线
          ? 直立地面高 + 最低点补偿 + 庆跳 * 0.72 * k
          : Math.max(
              直立地面高 + 最低点补偿,
              Math.min(ky - 0.14 * k, 直立悬空底高 + 悬空摆高)
            );

        目标脚踝X = (1 - uS) * 爬行脚X + uS * 直立脚X;
        目标脚踝Y = (1 - uS) * 爬行脚Y + uS * 直立脚Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * 直立脚Z;
        脚底最高地面 = (1 - uS) * 爬行地面高 + uS * 直立地面高;
      } else {
        const 爬行脚Z = kz + 0.28 * k * 前爪腾空 * Math.min(1.0, 跳动强度);
        const 地面跟高 = 获取局部地面高度(kx, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(kx + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(kx + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 地面局部高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 地面局部高 + 最低点补偿;
        const 爬行脚踝Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 0.55 * k + Math.sin(t * 14 + i * 2) * 0.25 * k : (前爪腾空 > 0 ? 前爪腾空 * 0.74 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );
        const 冲线举爪摆 = Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35));
        const 空中前爪Y = 是冲线
          ? Math.max(爬行安全高, ky + (0.68 + Math.abs(冲线举爪摆) * 0.32) * k)
          : Math.max(爬行安全高, ky + (0.28 + 摆臂值 * 0.48) * k);
        目标脚踝Y = (1 - uS) * 爬行脚踝Y + uS * 空中前爪Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * (kz + (是冲线 ? 0.26 : 0.34 + 摆臂值 * 0.32) * k);
        目标脚踝X = kx + (腿.是左 ? -0.66 : 0.66) * k * uS * (是冲线 ? 0.78 + 冲线举爪摆 * 0.22 : 1);
        脚底最高地面 = 地面局部高;
      }

      // 绝对防穿地硬底线：无论漂移侧倾还是弯道斜坡，脚掌最低点绝不能掉到地面以下（飞天悬空或半空复位飞行时不吸地）
      if (!是否腾空 && !是飞天) {
        目标脚踝Y = Math.max(脚底最高地面 + 最低点补偿, 目标脚踝Y);
      }

      // 4. 转换到膝/肘局部坐标系驱动小腿与脚掌
      _临时四元数.setFromRotationMatrix(_临时矩阵A);
      _临时逆四元数.copy(_临时四元数).invert();

      _临时向量2.set(目标脚踝X - kx, 目标脚踝Y - ky, 目标脚踝Z - kz).applyQuaternion(_临时逆四元数);
      const 落差长 = Math.max(0.14 * k, _临时向量2.length());

      腿.蹼脚.position.copy(_临时向量2);
      腿.小腿.position.copy(_临时向量2).multiplyScalar(0.5);
      _临时向量3.copy(_临时向量2).normalize();
      腿.小腿.quaternion.setFromUnitVectors(_负Y轴, _临时向量3);
      腿.小腿.scale.set(1, 落差长 / 腿.基准小腿长, 1);

      // 5. 抬腿大跨步时宽蹼脚掌大幅向外翻开撑圆，落地后收稳
      _临时欧拉.set(蹼弯曲, 有效脚朝向, 脚掌张开侧倾);
      _临时模型四元数.setFromEuler(_临时欧拉);
      腿.蹼脚.quaternion.copy(_临时逆四元数).multiply(_临时模型四元数);

      if (是捣乱 && 腿攻侧) {
        腿.蹼脚.scale.setScalar(1 + 0.62 * 击浪);
      } else if (腿.是后腿) {
        const 张蹼倍率 = 1.0 + 0.28 * 奔跑抬起 * uS;
        腿.蹼脚.scale.set(张蹼倍率, 1.0, 1.0 + 0.16 * 奔跑抬起 * uS);
      } else {
        腿.蹼脚.scale.set(1, 1, 1);
      }
    });

    // 【真正的三维空间动态残影队列动画代码】：
    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 渐隐 = 1.0 - g.存活时间 / g.寿命;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * 0.48;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 速度 > 12 || 是喷火加速;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 0.045) {
        this.残影采样计时 = 0;
        const 腿索引 = uS > 0.35 ? (2 + (Math.floor(时间 * 20) % 2)) : (Math.floor(时间 * 20) % 4);
        const 选腿 = this.节肢群[腿索引];
        if (选腿 && 选腿.蹼脚) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          选腿.蹼脚.getWorldPosition(_临时向量);
          this.模型组.worldToLocal(_临时向量);
          _临时向量.y = Math.max(0.015, _临时向量.y);

          选腿.蹼脚.getWorldQuaternion(_临时四元数);
          this.模型组.getWorldQuaternion(_临时模型四元数);
          _临时模型四元数.invert();
          _临时四元数.premultiply(_临时模型四元数);

          可用.mesh.position.copy(_临时向量);
          可用.mesh.quaternion.copy(_临时四元数);
          可用.存活时间 = 0;
          可用.寿命 = 0.28 + (速度 / 50) * 0.12;
          可用.mesh.visible = true;
        }
      }
    }
  }
}

export class 跑步假人模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 上身枢: THREE.Group = new THREE.Group();
  private 头部: THREE.Group = new THREE.Group();
  private 嘴巴: THREE.Mesh | null = null;
  // 机械手臂（狂暴摆手动画）
  private 肩左: THREE.Group = new THREE.Group();
  private 肩右: THREE.Group = new THREE.Group();
  private 肘左: THREE.Group = new THREE.Group();
  private 肘右: THREE.Group = new THREE.Group();
  private 拳头左: THREE.Mesh | null = null;
  private 拳头右: THREE.Mesh | null = null;
  // 双腿与红白跑鞋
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
    super('mannequin', '跑步假人', '');
    this.参数 = { 奔跑幅度: 1.1, 腿长倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '奔跑幅度', 名称: '步幅跨度', 类型: '数字', 最小值: 0.5, 最大值: 1.8, 步长: 0.1, 默认值: 1.1 },
      { 键: '腿长倍率', 名称: '大长腿比例', 类型: '数字', 最小值: 0.8, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    this.躯干 = new THREE.Group();
    this.模型组.add(this.躯干);

    const 木质材 = new THREE.MeshStandardMaterial({
      map: 获取木纹纹理(),
      roughness: 0.45,
      metalness: 0.05,
    });
    const 铜螺栓 = 金属着色(0xd4af37);
    const 车把铬合金 = 金属着色(0xdddddd);
    const 跑鞋红 = 光滑着色(0xd32f2f);
    const 橡胶白 = 光滑着色(0xffffff);
    const 黑色皮质 = 粗糙着色(0x1a1a1a);

    const 比例 = this.参数.腿长倍率 || 1.0;
    const 大腿长 = 0.72 * 比例;
    const 小腿长 = 0.70 * 比例;
    const 胯高 = 大腿长 + 小腿长; // 与腿总长严密对齐，平时踩地不虚浮

    // 1. 人偶骨盆与上身枢（上身绕腰部铜球独立大幅前倾冲刺，绝不把高抬大腿别进胸膛）
    const 骨盆 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.34, 12), 木质材);
    骨盆.position.y = 胯高;
    骨盆.castShadow = true;
    this.躯干.add(骨盆);

    this.上身枢 = new THREE.Group();
    this.上身枢.position.set(0, 胯高 + 0.21, 0);
    this.躯干.add(this.上身枢);

    const 腰部球节 = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), 铜螺栓);
    this.上身枢.add(腰部球节);

    const 胸腔 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.72, 14), 木质材);
    胸腔.position.y = 0.37;
    胸腔.castShadow = true;
    this.上身枢.add(胸腔);

    // 2. 头部组：公鸡啄米搞怪头，大张惊恐嘴与瞪圆白眼珠
    this.头部 = new THREE.Group();
    this.头部.position.set(0, 0.84, 0.05);
    const 颈部球 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), 铜螺栓);
    const 蛋形头 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), 木质材);
    蛋形头.scale.set(0.95, 1.3, 1.0);
    蛋形头.position.y = 0.22;

    // 脸上刻画的夸张惊恐大嘴（随狂奔张大尖叫）
    this.嘴巴 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), 粗糙着色(0x111111));
    this.嘴巴.scale.set(1.0, 1.6, 0.4);
    this.嘴巴.position.set(0, 0.15, 0.3);

    // 两颗瞪大的白眼珠与黑眼珠
    for (const sx of [-0.12, 0.12]) {
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), 橡胶白);
      眼.position.set(sx, 0.28, 0.28);
      const 瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), 粗糙着色(0x000000));
      瞳.position.set(sx, 0.28, 0.33);
      this.头部.add(眼, 瞳);
    }
    this.头部.add(颈部球, 蛋形头, this.嘴巴);
    this.上身枢.add(this.头部);

    // 3. 【高灵动双臂关节点与短跑运动员大摆手，挂在独立前倾的上身枢上】
    const 建臂 = (x: number) => {
      const 肩组 = new THREE.Group();
      肩组.position.set(x, 0.54, 0.08);

      const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), 铜螺栓);
      肩组.add(肩球);

      const 上臂长 = 0.52;
      const 上臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 上臂长, 10), 木质材);
      上臂.position.y = -上臂长 / 2;
      上臂.castShadow = true;
      肩组.add(上臂);

      const 肘组 = new THREE.Group();
      肘组.position.y = -上臂长;
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), 铜螺栓);
      肘组.add(肘球);

      const 前臂长 = 0.48;
      const 前臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 前臂长, 10), 木质材);
      前臂.position.y = -前臂长 / 2;
      前臂.castShadow = true;
      肘组.add(前臂);

      const 拳头 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), 黑色皮质);
      拳头.position.y = -前臂长;
      肘组.add(拳头);

      肩组.add(肘组);
      this.上身枢.add(肩组);
      return { 肩组, 肘组, 拳头 };
    };

    const 臂左 = 建臂(-0.56);
    const 臂右 = 建臂(0.56);
    this.肩左 = 臂左.肩组;
    this.肘左 = 臂左.肘组;
    this.拳头左 = 臂左.拳头;
    this.肩右 = 臂右.肩组;
    this.肘右 = 臂右.肘组;
    this.拳头右 = 臂右.拳头;

    // 4. 雕花木纹立体肌肉腿 + 铜球形关节护膝 + 立体分层红白跑鞋
    const 大腿轮廓点 = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.145, -大腿长 * 0.04),
      new THREE.Vector2(0.165, -大腿长 * 0.30),
      new THREE.Vector2(0.148, -大腿长 * 0.62),
      new THREE.Vector2(0.112, -大腿长 * 0.90),
      new THREE.Vector2(0.095, -大腿长 * 0.98),
      new THREE.Vector2(0.001, -大腿长),
    ];
    const 大腿几何 = new THREE.LatheGeometry(大腿轮廓点, 16);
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
    const 小腿几何 = new THREE.LatheGeometry(小腿轮廓点, 16);
    小腿几何.scale(0.94, 1.0, 1.08);

    // 立体翘头防滑中底轮廓（严格保持足底 y = 0）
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
    // X轴为鞋宽方向(-0.14..0.14)，Y为高度，Z为前后(-0.30..+0.40)
    中底几何.rotateY(-Math.PI / 2);
    中底几何.translate(0.14, 0, 0);

    const 建腿 = (x: number) => {
      const 腿根 = new THREE.Group();
      腿根.position.set(x, 胯高, 0);

      const 髋 = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), 铜螺栓);
      腿根.add(髋);

      const 大腿 = new THREE.Mesh(大腿几何, 木质材);
      大腿.castShadow = true;
      腿根.add(大腿);

      const 膝盖组 = new THREE.Group();
      膝盖组.position.y = -大腿长;
      const 膝轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.26, 12), 铜螺栓);
      膝轴.rotation.z = Math.PI / 2;
      const 护膝盖 = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), 木质材);
      护膝盖.scale.set(0.95, 1.08, 0.72);
      护膝盖.position.set(0, 0, 0.068);
      膝盖组.add(膝轴, 护膝盖);

      const 小腿柱 = new THREE.Mesh(小腿几何, 木质材);
      小腿柱.castShadow = true;
      膝盖组.add(小腿柱);

      // 立体分层红白大跑鞋组（鞋底严格以 y=0 为最底平面，踝关节铜球衔接）
      const 鞋组 = new THREE.Group();
      鞋组.position.set(0, -小腿长, 0.02);

      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), 铜螺栓);
      踝球.position.set(0, 0.09, -0.02);
      鞋组.add(踝球);

      const 鞋底 = new THREE.Mesh(中底几何, 橡胶白);
      鞋底.castShadow = true;
      鞋底.receiveShadow = true;

      const 鞋跟罩 = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.165, 12), 跑鞋红);
      鞋跟罩.position.set(0, 0.155, -0.155);
      鞋跟罩.castShadow = true;

      const 鞋身 = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.145, 0.42), 跑鞋红);
      鞋身.position.set(0, 0.142, 0.035);
      鞋身.castShadow = true;

      const 鞋背坡 = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.132, 0.28, 10), 跑鞋红);
      鞋背坡.rotation.x = Math.PI / 2 + 0.24;
      鞋背坡.scale.set(1.05, 1.0, 0.65);
      鞋背坡.position.set(0, 0.135, 0.16);

      const 鞋头 = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), 橡胶白);
      鞋头.scale.set(1.02, 0.56, 1.15);
      鞋头.position.set(0, 0.098, 0.275);

      const 鞋舌 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), 橡胶白);
      鞋舌.position.set(0, 0.215, 0.095);
      鞋舌.rotation.x = -0.58;

      for (let li = 0; li < 3; li++) {
        const 鞋带 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.025), 橡胶白);
        鞋带.position.set(0, 0.195 - li * 0.024, 0.105 + li * 0.055);
        鞋组.add(鞋带);
      }

      for (const sx of [-1, 1]) {
        const 侧条 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.036, 0.28), 橡胶白);
        侧条.position.set(sx * 0.136, 0.135, 0.03);
        侧条.rotation.x = -0.14;
        鞋组.add(侧条);
      }

      鞋组.add(鞋底, 鞋跟罩, 鞋身, 鞋背坡, 鞋头, 鞋舌);
      膝盖组.add(鞋组);
      腿根.add(膝盖组);
      this.躯干.add(腿根);

      return { 腿根, 大腿, 膝盖组, 小腿柱, 鞋组 };
    };

    const 左 = 建腿(-0.40);
    const 右 = 建腿(0.40);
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

    // 5. 【真正的三维空间动态残影队列（8只红白跑鞋克隆留在地面空间）】
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材红 = new THREE.MeshBasicMaterial({
        color: 0xff3b30,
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

      const 影底 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.07, 0.70), 材白);
      影底.position.set(0, 0.035, 0.05);
      const 影面 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.58), 材红);
      影面.position.set(0, 0.15, 0.02);
      残影组.add(影底, 影面);
      残影组.visible = false;
      this.模型组.add(残影组);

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

    // 6. 【氨气/连喷全身向后拖尾渐变残影队列（10套完整关节人偶轮廓，同步上身前倾与滞空高抬腿）】
    const 影骨盆几 = new THREE.CylinderGeometry(0.28, 0.36, 0.34, 7);
    const 影胸腔几 = new THREE.CylinderGeometry(0.38, 0.28, 0.72, 8);
    const 影头几 = new THREE.SphereGeometry(0.32, 8, 7);
    const 影上臂几 = new THREE.CylinderGeometry(0.085, 0.072, 0.52, 6);
    const 影前臂几 = new THREE.CylinderGeometry(0.072, 0.058, 0.48, 6);
    const 影拳头几 = new THREE.SphereGeometry(0.12, 6, 6);
    const 影大腿几 = new THREE.CylinderGeometry(0.15, 0.10, 大腿长, 7);
    const 影小腿几 = new THREE.CylinderGeometry(0.12, 0.07, 小腿长, 7);
    const 影鞋几 = new THREE.BoxGeometry(0.28, 0.21, 0.68);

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
      影上身.position.set(0, 胯高 + 0.21, 0);
      const 影胸 = new THREE.Mesh(影胸腔几, 影材);
      影胸.position.y = 0.37;
      影上身.add(影胸);
      影躯干.add(影上身);

      const 影头组 = new THREE.Group();
      影头组.position.set(0, 0.84, 0.05);
      const 影头体 = new THREE.Mesh(影头几, 影材);
      影头体.scale.set(0.95, 1.3, 1.0);
      影头体.position.y = 0.22;
      影头组.add(影头体);
      影上身.add(影头组);

      const 建影臂 = (x: number) => {
        const 肩 = new THREE.Group();
        肩.position.set(x, 0.54, 0.08);
        const 上 = new THREE.Mesh(影上臂几, 影材);
        上.position.y = -0.26;
        肩.add(上);
        const 肘 = new THREE.Group();
        肘.position.y = -0.52;
        const 前 = new THREE.Mesh(影前臂几, 影材);
        前.position.y = -0.24;
        const 拳 = new THREE.Mesh(影拳头几, 影材);
        拳.position.y = -0.48;
        肘.add(前, 拳);
        肩.add(肘);
        影上身.add(肩);
        return { 肩, 肘 };
      };
      const 影臂左 = 建影臂(-0.56);
      const 影臂右 = 建影臂(0.56);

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
      const 影腿左 = 建影腿(-0.40);
      const 影腿右 = 建影腿(0.40);

      外组.visible = false;
      this.模型组.add(外组);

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

    // 6. 尾气挂点绑死在歪斜前倾奔跑的假人腰臀躯干后方
    this.尾气挂点组 = [];
    for (const sx of [-0.24, 0.24]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 胯高 - 0.03, -0.34);
      this.躯干.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 7. 跑步假人左右红白跑鞋漂移触点（只留交替着地鞋印红擦痕 + 木屑跑道灰，抬腿即断）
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
        轨色: [0.74, 0.16, 0.14],
        烟色: [0.88, 0.74, 0.54],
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
    this.上身枢.position.set(0, 胯高 + 0.21, 0);

    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左捣 = this.当前动作 === '向左捣乱';
    const 是右捣 = this.当前动作 === '向右捣乱';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是复位 = this.当前动作 === '复位';
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 0.72) / 0.72;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 收蓄 = Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.5), 踹相.扭胯度 * (1 - 踹相.蹬腿度));
    const 踢伸 = 踹相.蹬腿度;
    const 重创 = this.步进重创状态(dt);

    this.更新攻击轨迹(是捣乱, 攻向, 捣相, 0xef4444, 0xfde047, 1.75, 1.32, 0.02);

    const 展示台跑 = !环境 && (this.当前动作 === '小喷' || this.当前动作 === '连喷' || this.当前动作 === '大喷' || this.当前动作 === '拐弯歪身子');
    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在运动 = (有效速 > 0.5 || this.当前动作 !== '趴着不动') && !是飞天 && !是捣乱 && !是复位;
    const 正在跑动 =
      (有效速 > 0.5 || this.当前动作 === '小喷' || this.当前动作 === '连喷' || this.当前动作 === '大喷' || this.当前动作 === '拐弯歪身子') &&
      this.当前动作 !== '急刹车' &&
      this.当前动作 !== '起步抖动' &&
      this.当前动作 !== '冲线' &&
      this.当前动作 !== '打晕晃头' &&
      this.当前动作 !== '撞车震飞' &&
      !是飞天 &&
      !是捣乱 &&
      !是复位;

    const 侧偏 = 惯性态.有效侧偏 * 0.72;
    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 喷火步频倍率 = 是大喷 ? 1.95 : 是双喷 ? 1.65 : 是小喷 ? 1.35 : 1.0;
    const 频 = 正在运动 ? Math.max(6.2, Math.min(14.5, 6.2 + (有效速 / 34) * 8.0)) : 2.5;
    const 实际频 = 频 * 喷火步频倍率;
    if (正在跑动) {
      this.步态相位 += dt * 实际频;
    }
    const 实际相位 = 正在跑动 ? this.步态相位 : 时间 * 实际频;

    // 公鸡啄米狂奔搞怪甩头 + 急转弯头部离心甩滞
    if (this.头部) {
      this.头部.position.x = 惯性态.离心甩 * 0.08 + 惯性态.横震 * 0.05;
      this.头部.rotation.z = -惯性态.离心甩 * 0.24 - 惯性态.横震 * 0.16;
      if (正在运动) {
        this.头部.position.z = 0.05 + Math.sin(实际相位 * 2) * 0.08 + 惯性态.纵拉 * 0.04;
        this.头部.rotation.x = Math.sin(实际相位 * 2) * 0.12 - 惯性态.纵拉 * 0.14;
      } else {
        this.头部.position.z = 0.05;
        this.头部.rotation.x = -惯性态.纵拉 * 0.14;
      }
      if (this.嘴巴) {
        const 吃惊嘴 = 重创.激活 ? 1.8 + 重创.包络 * 2.2 : 1.2 + (正在运动 ? Math.abs(Math.sin(时间 * 16)) * 0.8 : 0);
        this.嘴巴.scale.set(重创.激活 ? 1.35 : 1.0, 吃惊嘴, 1.0);
      }
    }

    switch (this.当前动作) {
      case '趴着不动':
        if (!正在运动) {
          this.躯干.position.y = Math.sin(时间 * 2.5) * 0.02;
          this.上身枢.rotation.x = 0.06;
        }
        break;
      case '起步抖动': {
        // 候车倒数3秒短跑运动员专业热身动作
        const 热身周期 = (t % 3.0);
        if (热身周期 < 1.0) {
          const 阶段1 = 热身周期;
          this.躯干.position.y = 0.03 + Math.sin(阶段1 * Math.PI * 2) * 0.025;
          this.躯干.rotation.y = Math.sin(阶段1 * Math.PI * 2) * 0.30;
          this.上身枢.rotation.x = -0.06;
          this.头部.rotation.y = Math.sin(阶段1 * Math.PI * 2) * 0.52;
          this.头部.rotation.z = Math.cos(阶段1 * Math.PI * 2) * 0.12;
          this.肩左.rotation.set(0.18, 0.35, 0.85);
          this.肩右.rotation.set(0.18, -0.35, -0.85);
          this.肘左.rotation.set(-1.6, 0, 0);
          this.肘右.rotation.set(-1.6, 0, 0);
          this.腿左.rotation.set(0.12, 0, -0.08);
          this.小腿左.rotation.set(0.35, 0, 0);
          this.腿右.rotation.set(-0.06, 0, 0.08);
          this.小腿右.rotation.set(0.18, 0, 0);
          this.鞋左.rotation.set(-0.35, 0, 0);
          this.鞋右.rotation.set(0, 0, 0);
        } else if (热身周期 < 2.0) {
          const 阶段2 = 热身周期 - 1.0;
          this.躯干.position.y = 0.02 + Math.abs(Math.sin(阶段2 * 14)) * 0.04;
          this.躯干.rotation.y = 0;
          this.上身枢.rotation.x = 0.12;
          this.头部.rotation.y = Math.sin(阶段2 * 6) * 0.16;
          const 扩胸 = Math.sin(阶段2 * 14);
          this.肩左.rotation.set(-0.35 + 扩胸 * 0.45, 0.3, -0.25);
          this.肩右.rotation.set(-0.35 + 扩胸 * 0.45, -0.3, 0.25);
          this.肘左.rotation.set(-1.45, 0, 0);
          this.肘右.rotation.set(-1.45, 0, 0);
          this.腿左.rotation.set(Math.sin(阶段2 * 14) * 0.22, 0, -0.05);
          this.小腿左.rotation.set(0.30 + Math.max(0, Math.sin(阶段2 * 14)) * 0.65, 0, 0);
          this.腿右.rotation.set(-Math.sin(阶段2 * 14) * 0.22, 0, 0.05);
          this.小腿右.rotation.set(0.30 + Math.max(0, -Math.sin(阶段2 * 14)) * 0.65, 0, 0);
          this.鞋左.rotation.set(-0.20, 0, 0);
          this.鞋右.rotation.set(-0.20, 0, 0);
        } else {
          const 阶段3 = 热身周期 - 2.0;
          const 蓄力震 = Math.sin(阶段3 * 40) * 0.02;
          this.躯干.position.y = -0.16 + 蓄力震;
          this.躯干.rotation.x = 0.14;
          this.上身枢.rotation.x = 0.36 + 蓄力震 * 2;
          this.头部.rotation.x = -0.28;
          this.头部.rotation.y = 0;
          this.肩左.rotation.set(-1.15, 0, -0.18);
          this.肩右.rotation.set(0.95, 0, 0.18);
          this.肘左.rotation.set(-1.50, 0, 0);
          this.肘右.rotation.set(-1.50, 0, 0);
          this.腿左.rotation.set(0.42, 0, -0.06);
          this.小腿左.rotation.set(0.95, 0, 0);
          this.腿右.rotation.set(-0.56, 0, 0.06);
          this.小腿右.rotation.set(0.32, 0, 0);
          this.鞋左.rotation.x = -(this.躯干.rotation.x + this.腿左.rotation.x + this.小腿左.rotation.x);
          this.鞋右.rotation.x = -(this.躯干.rotation.x + this.腿右.rotation.x + this.小腿右.rotation.x);
        }
        break;
      }
      case '拐弯歪身子':
        this.躯干.rotation.z = -侧偏 * 0.34;
        this.躯干.rotation.y = 侧偏 * 0.18;
        this.头部.rotation.y = 侧偏 * 0.28;
        break;
      case '急刹车':
        this.躯干.rotation.x = -0.12;
        this.上身枢.rotation.x = Math.sin(t * 14) * Math.exp(-t * 4) * 0.45 - 0.18;
        this.头部.position.z = 0.18;
        this.躯干.position.y = -0.12;
        break;
      case '打晕晃头':
        this.头部.rotation.z = Math.sin(t * 9) * 0.65;
        this.头部.rotation.x = Math.cos(t * 7) * 0.4;
        break;
      case '小喷':
      case '连喷':
      case '大喷':
        break;
      case '撞车震飞':
        this.躯干.rotation.z = Math.sin(t * 30) * Math.exp(-t * 5) * 0.65;
        this.头部.position.y = 0.84 + Math.sin(t * 22) * 0.22;
        this.躯干.position.y = 0.22;
        break;
      case '冲线':
        this.头部.rotation.y = Math.sin(t * 8) * 0.55;
        this.躯干.rotation.y = Math.sin(t * 6.5) * 0.42;
        this.上身枢.rotation.x = -0.22;
        this.躯干.position.y = 0.28 + Math.abs(Math.sin(t * 5.5)) * 0.36;
        break;
      case '飞天悬空':
        this.躯干.position.y = (环境?.飞行高度 || 1.08) + Math.sin(t * 4.5) * 0.16;
        this.躯干.rotation.x = 0.22 + Math.sin(t * 3.8) * 0.08;
        this.上身枢.rotation.x = 0.24;
        this.头部.rotation.x = -0.24;
        break;
      case '向左捣乱':
      case '向右捣乱':
        this.躯干.position.y = -0.06 * 踹相.抬腿度 + 踢伸 * 0.24;
        this.躯干.position.x = (-攻向 * 0.12 * 踹相.扭胯度 - 攻向 * 0.22 * 踢伸);
        this.躯干.rotation.z = 攻向 * (0.16 * 踹相.扭胯度 + 0.44 * 踢伸);
        this.躯干.rotation.y = 攻向 * (-0.20 * 踹相.扭胯度 - 0.16 * 踢伸);
        this.上身枢.rotation.z = 攻向 * 0.18 * 踢伸;
        this.头部.rotation.y = 攻向 * (0.35 + 0.42 * 踢伸);
        this.头部.rotation.z = -攻向 * 0.22 * 踢伸;
        break;
      case '复位': {
        // 抛物线飞回跑道中间 + 假人散件落地咔嚓拼紧站起（绝不原地瞬移）
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          if (!环境) {
            this.躯干.position.x = -1.75 * (1 - e);
            this.躯干.position.y = Math.sin(p * Math.PI) * 1.75;
          }
          this.躯干.rotation.set((1 - e) * 0.35, (1 - e) * 1.2, Math.sin(位 * 18) * 0.28);
          this.上身枢.position.y = 胯高 + 0.21 + (1 - e) * 0.26;
          this.上身枢.rotation.z = Math.cos(位 * 20) * 0.34;
          this.头部.position.y = 0.84 + (1 - e) * 0.32;
        } else if (位 < 0.86) {
          const s = Math.sin(((位 - 0.68) / 0.18) * Math.PI);
          this.躯干.position.y = -0.18 * s;
          this.躯干.rotation.set(0.20 * s, 0, Math.sin(位 * 44) * 0.14 * s);
          this.上身枢.rotation.x = 0.38 * s;
          this.头部.position.y = 0.84 - 0.10 * s;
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
      // 双腿交替中途跳跃滞空悬空感：落地微压(-0.03)，换腿腾空跃起(+0.17 ~ +0.28)
      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.12)), 0.78);
      const 滞空高 = 是大喷 ? 0.28 : 是双喷 ? 0.24 : 是小喷 ? 0.21 : Math.min(0.20, 0.15 + (有效速 / 45) * 0.05);
      this.躯干.position.y += -0.03 + 腾空波 * 滞空高;

      this.躯干.rotation.x = 是大喷 ? 0.16 : 是双喷 ? 0.14 : 是小喷 ? 0.11 : 0.08;
      const 基础前倾 = 0.24 + (有效速 / 60) * 0.08;
      const 冲刺前倾 = 是大喷 ? 0.56 : 是双喷 ? 0.46 : 是小喷 ? 0.36 : 基础前倾;
      this.上身枢.rotation.x = 冲刺前倾;
      if (this.当前动作 !== '拐弯歪身子') {
        this.躯干.rotation.y = Math.cos(this.步态相位) * (是大喷 ? 0.04 : 0.08);
      }
      if (this.头部) {
        // 身体猛前倾时头部顺势抬平看路
        this.头部.rotation.x = -(this.上身枢.rotation.x * 0.58) + Math.sin(this.步态相位 * 2) * 0.10;
      }
    }

    // 假人急转弯与加减速惯性畸变：身体压弯滞后甩偏、过冲回弹
    if (this.当前动作 !== '起步抖动' && !是捣乱 && !是复位) {
      const 原始侧倾 = this.躯干.rotation.z + 惯性态.离心甩 * 0.26 - 侧偏 * 0.16 + 惯性态.横震 * 0.12;
      const 侧倾上限 = (this.当前动作 === '撞车震飞' || this.当前动作 === '打晕晃头') ? 0.48 : 0.32;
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

    // 【重创！受击形变：木偶关节剧烈扭甩折腰 + 脑袋猛晃弹出 + 张嘴吃惊】
    if (重创.激活) {
      this.躯干.rotation.z += -重创.推向 * 0.56 * 重创.包络 + 重创.震波 * 0.28;
      this.躯干.rotation.y += 重创.推向 * 0.72 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.32 * 重创.包络;
      this.躯干.scale.set(1 + 重创.扁压 * 0.28, Math.max(0.72, 1 - 重创.扁压 * 0.26), 1 + 重创.扁压 * 0.22);
      this.上身枢.rotation.x += -0.45 * 重创.包络;
      this.上身枢.rotation.z += -重创.推向 * 0.42 * 重创.包络 + 重创.震波 * 0.25;
      if (this.头部) {
        this.头部.position.y = 0.84 + 重创.包络 * 0.28;
        this.头部.rotation.z += 重创.推向 * 0.55 * 重创.包络 + 重创.震波 * 0.48;
        this.头部.rotation.x += -0.48 * 重创.包络;
      }
    }

    // 补偿绕脚底旋转导致的骨盆微下沉
    this.躯干.position.y += 胯高 * (1.0 - Math.cos(this.躯干.rotation.x) * Math.cos(this.躯干.rotation.z));
    if (!环境?.是否腾空 && !是飞天 && !是复位飞) {
      const 假人中地 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 假人低侧X = this.躯干.position.x - Math.sign(this.躯干.rotation.z || 1) * 0.60;
      const 假人侧地 = 获取局部地面高度(假人低侧X, this.躯干.position.z, 环境);
      const 假人安全Y = Math.max(假人中地, 假人侧地) + Math.abs(Math.sin(this.躯干.rotation.z)) * 0.24;
      if (this.躯干.position.y < 假人安全Y && (!正在跑动 || 假人中地 > 0.02)) {
        this.躯干.position.y = Math.max(this.躯干.position.y, 假人安全Y);
      }
    }

    // 【1. 纯正人类短跑大摆臂：肘关节向前折弯约90度，完全置于胸腔外侧，双拳前后狂暴摆臂】
    if (重创.激活) {
      this.肩左.rotation.set(-1.35 * 重创.包络, 0, -0.95 - 重创.震波 * 0.45);
      this.肩右.rotation.set(-1.35 * 重创.包络, 0, 0.95 + 重创.震波 * 0.45);
      this.肘左.rotation.set(-0.35, 0, 0);
      this.肘右.rotation.set(-0.35, 0, 0);
    } else if (是复位) {
      const 撑 = Math.sin(Math.min(1, 复相) * Math.PI);
      this.肩左.rotation.set(-0.85 * 撑, 0.2, -0.55 * 撑);
      this.肩右.rotation.set(-0.85 * 撑, -0.2, 0.55 * 撑);
      this.肘左.rotation.set(-1.1 * 撑, 0, 0);
      this.肘右.rotation.set(-1.1 * 撑, 0, 0);
    } else if (this.当前动作 === '急刹车') {
      this.肩左.rotation.set(-1.15, 0.15, -0.22);
      this.肩右.rotation.set(-1.15, -0.15, 0.22);
      this.肘左.rotation.set(-0.35, 0, 0);
      this.肘右.rotation.set(-0.35, 0, 0);
    } else if (this.当前动作 === '冲线') {
      this.肩左.rotation.set(-2.55, 0.2, -0.42);
      this.肩右.rotation.set(-2.55, -0.2, 0.42);
      this.肘左.rotation.set(-0.45, 0, 0);
      this.肘右.rotation.set(-0.45, 0, 0);
    } else if (是飞天) {
      this.肩左.rotation.set(-2.15 + Math.sin(t * 14) * 0.45, 0.2, -0.52);
      this.肩右.rotation.set(-2.15 - Math.sin(t * 14) * 0.45, -0.2, 0.52);
      this.肘左.rotation.set(-0.48, 0, 0);
      this.肘右.rotation.set(-0.48, 0, 0);
    } else if (是捣乱) {
      const 左肩攻 = 攻向 < 0;
      const 右肩攻 = 攻向 > 0;
      this.肩左.rotation.set(左肩攻 ? -0.95 - 0.55 * 踢伸 : 0.45, 0, 左肩攻 ? -0.45 - 0.85 * 踢伸 : -0.82);
      this.肩右.rotation.set(右肩攻 ? -0.95 - 0.55 * 踢伸 : 0.45, 0, 右肩攻 ? 0.45 + 0.85 * 踢伸 : 0.82);
      this.肘左.rotation.set(左肩攻 ? -0.25 : -1.15, 0, 0);
      this.肘右.rotation.set(右肩攻 ? -0.25 : -1.15, 0, 0);
    } else if (this.当前动作 === '撞车震飞' || this.当前动作 === '打晕晃头') {
      this.肩左.rotation.set(Math.sin(t * 26) * 0.85, 0, -0.45);
      this.肩右.rotation.set(-Math.sin(t * 26) * 0.85, 0, 0.45);
      this.肘左.rotation.set(-1.25 + Math.sin(t * 18) * 0.4, 0, 0);
      this.肘右.rotation.set(-1.25 + Math.cos(t * 18) * 0.4, 0, 0);
    } else if (this.当前动作 !== '起步抖动') {
      const 基础摆臂 = 正在运动 ? Math.max(0.75, Math.min(1.15, 0.80 + (有效速 / 45) * 0.35)) : 0.20;
      const 摆臂幅度 = 是大喷 ? 1.55 : 是双喷 ? 1.35 : 是小喷 ? 1.15 : 基础摆臂;
      // 左腿(-1)与右腿(+1)对侧协调摆臂
      const 摆臂左 = -Math.sin(实际相位) * 摆臂幅度 - 0.14;
      const 摆臂右 = Math.sin(实际相位) * 摆臂幅度 - 0.14;

      this.肩左.rotation.x = 摆臂左;
      this.肩右.rotation.x = 摆臂右;
      this.肩左.rotation.z = -0.18 - 侧偏 * 0.22 + 惯性态.离心甩 * 0.16;
      this.肩右.rotation.z = 0.18 - 侧偏 * 0.22 + 惯性态.离心甩 * 0.16;
      this.肩左.rotation.y = 0.12;
      this.肩右.rotation.y = -0.12;

      this.肘左.rotation.x = -1.45 - Math.sin(实际相位) * 0.20;
      this.肘右.rotation.x = -1.45 + Math.sin(实际相位) * 0.20;
      this.肘左.rotation.y = 0;
      this.肘右.rotation.y = 0;
      this.肘左.rotation.z = 0;
      this.肘右.rotation.z = 0;
    }

    // 【2. 精细人类短跑双腿（80度抬腿 + 小腿前甩 + 后腿40度弯膝 + 137度顺小腿脚掌）与滞空防穿模校验】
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

      if (this.当前动作 === '急刹车') {
        腿根.rotation.set(-0.62, 0, 符号 * 0.12);
        膝盖.rotation.set(0.22, 0, 0);
        鞋.rotation.x = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x) - 0.18;
        鞋.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (this.当前动作 === '冲线') {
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
          // 第一步抬腿弯膝90度 -> 第二步扭90度大腿脚掌对准左右 -> 第三步膝盖伸直爆发侧踹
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
      } else if (this.当前动作 === '撞车震飞' || this.当前动作 === '打晕晃头') {
        腿根.rotation.set(Math.sin(t * 16 + 符号) * 0.55, 0, 符号 * 0.14);
        膝盖.rotation.set(0.50 + Math.abs(Math.cos(t * 14 + 符号)) * 0.45, 0, 0);
        鞋.rotation.x = 0.25;
        鞋.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (this.当前动作 !== '起步抖动') {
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

          // 前摆高抬到 ~80度，后蹬紧凑有力
          const 大腿角 = 摆 >= 0 ? -(摆 * (1.22 - 0.22 * 摆)) * 前摆高 - 0.04 : (-摆) * 后蹬幅 - 0.04;
          // 过最高点后小腿往前甩出踢伸；腿到后面时膝盖弯到 ~40度
          const 折膝期 = Math.pow(Math.max(0, Math.sin(单腿相位 + 0.50)), 0.85) * 折膝幅;
          const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.28;
          const 蹬期微曲 = 摆 < -0.15 ? Math.pow((-摆 - 0.15) / 0.85, 1.05) * 0.56 : 0;
          const 屈膝 = 0.14 + 折膝期 + 落地缓膝 + 蹬期微曲;

          // 脚掌：朝前迈时明显勾脚掌，在后面时顺着小腿舒展放平并保留约137度大夹角（绝不180度或弯到后面）
          const 前迈勾权 = 平滑阶跃(-0.15, 0.42, 摆);
          const 后伸顺权 = 平滑阶跃(-0.30, -0.90, 摆);
          const 撑地贴权 = Math.max(0, -c) * (1 - 前迈勾权) * (1 - 后伸顺权);
          const 脚X_前勾 = -0.24 - 0.14 * Math.max(0, 摆);
          const 脚X_后顺 = 0.82;
          const 脚X_撑平 = Math.max(-0.42, Math.min(-0.06, -(躯干俯仰 + 大腿角 + 屈膝) + 0.06));
          const 脚X_基础 = 脚X_前勾 * 前迈勾权 + 脚X_后顺 * 后伸顺权 + (-0.12) * Math.max(0, 1 - 前迈勾权 - 后伸顺权);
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

    // 滞空期只向上防穿模托底，绝不把悬空跃起的假人硬拉回地面粘死！
    if (!环境?.是否腾空 && !是飞天 && !是复位飞) {
      const 最小防穿差 = Math.max(左最高差, 右最高差);
      const 腾空兜底 = 正在跑动 || this.当前动作 === '冲线' || this.当前动作 === '撞车震飞'
        ? Math.max(左地高, 右地高)
        : -999;
      const 目标撑差 = Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = Math.max(this.平滑支撑Y, 最小防穿差 - 0.004);
      this.躯干.position.y += 终抬;
      左最低Y += 终抬;
      右最低Y += 终抬;
      this.躯干.updateMatrix();
    }

    if (this.漂移触点组[0]) {
      const 左着地 = !环境?.是否腾空 && !是飞天 && !是复位飞 && !(是捣乱 && 攻向 < 0) && this.当前动作 !== '冲线' && this.当前动作 !== '撞车震飞' && (!正在跑动 || (左最低Y - 左地高) < 0.07);
      this.漂移触点组[0].贴地 = 左着地;
    }
    if (this.漂移触点组[1]) {
      const 右着地 = !环境?.是否腾空 && !是飞天 && !是复位飞 && !(是捣乱 && 攻向 > 0) && this.当前动作 !== '冲线' && this.当前动作 !== '撞车震飞' && (!正在跑动 || (右最低Y - 右地高) < 0.07);
      this.漂移触点组[1].贴地 = 右着地;
    }



    // 同步当前节点的世界变换矩阵，避免递归遍历整棵树
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    const _模型逆四元数 = _临时逆四元数.copy(_临时模型四元数).invert();
    const _当前后移向量 = _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    // 【3A. 跑鞋三维空间向后拖尾残影队列】
    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        // 编辑器静止演示或低速时额外向后飘移，高速时留在真实世界轨迹上自然向后拉出拖尾
        const 额外后飘 = 速度 < 8 ? 10 : 1.8;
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

    const 高速 = 速度 > 10 || 是大喷 || 是双喷 || 是小喷;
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
          可用.寿命 = 0.24 + Math.min(0.12, (速度 / 60) * 0.12);
        }
      }
    }

    // 【3B. 氨气大喷 / 连喷 / 小喷 全身关节定格向后拖尾残影（含头、躯干、摆臂、曲腿、跑鞋）】
    for (const g of this.全身残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.5);
        // 高速实跑时世界空间原地留影自然在角色正后方排开；低速或编辑器时加推后移拖尾
        const 后飘速度 = 速度 < 8 ? 14 : 速度 < 30 ? 5.5 : 2.5;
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

        // 完整复制当前这一瞬间假人的全部关节姿态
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

// ------------------------------------------
// 3. 多脚纸箱精雕重制版 (纯正立体开盖文件箱 + 十二根真二连杆IK细节步足 + 箱内喷涌软纸物理四散)
// ------------------------------------------
const _纸箱上方向 = new THREE.Vector3();
const _箱体当前世界位 = new THREE.Vector3();
const _箱体实时世界速 = new THREE.Vector3();
const _纸张逆四元数 = new THREE.Quaternion();

export class 多脚纸箱模型 extends 基类模型 {
  private 箱体组: THREE.Group = new THREE.Group();
  private 前盖枢: THREE.Group = new THREE.Group();
  private 后盖枢: THREE.Group = new THREE.Group();
  private 左盖枢: THREE.Group = new THREE.Group();
  private 右盖枢: THREE.Group = new THREE.Group();
  private 箱内纸堆: THREE.Group = new THREE.Group();

  private 步足群: {
    根: THREE.Group;
    髋摆: THREE.Group;
    大腿枢: THREE.Group;
    肘枢: THREE.Group;
    踝枢: THREE.Group;
    脚掌: THREE.Group;
    是左: boolean;
    列号: number;
    相位: number;
    基外展角: number;
    局部安装X: number;
    局部安装Y: number;
    局部安装Z: number;
    站距X: number;
    站距Z: number;
  }[] = [];

  // 实时软变形纸片模板（8种空中柔风波浪翻卷形态 + 2种落地软摊形态）
  private 飘飞纸膜组: {
    几: THREE.PlaneGeometry;
    原XY: Float32Array;
  }[] = [];
  private 落地纸膜组: THREE.PlaneGeometry[] = [];

  // 氨气加速从敞开箱顶内部飘出并随机四散的3D软纸池（速度越快散落越多）
  private 散落纸张池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    膜号: number;
    世界坐标: THREE.Vector3;
    世界速度: THREE.Vector3;
    翻滚角: THREE.Euler;
    翻滚速: THREE.Vector3;
    风颤相: number;
    风向X: number;
    风向Z: number;
    存活时间: number;
    寿命: number;
    落地: boolean;
  }[] = [];
  private 撒纸采样计时 = 0;
  private 上帧世界位 = new THREE.Vector3();
  private 有上帧世界位 = false;

  // 步足踩地光印残影队列
  private 残影队列: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;
  private 步态相位 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('box', '多脚纸箱', '');
    this.参数 = { 纸箱高度: 1.08, 爬行摆幅: 0.72 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '纸箱高度', 名称: '箱体高度', 类型: '数字', 最小值: 0.85, 最大值: 1.45, 步长: 0.05, 默认值: 1.08 },
      { 键: '爬行摆幅', 名称: '步足摆幅', 类型: '数字', 最小值: 0.35, 最大值: 1.25, 步长: 0.05, 默认值: 0.72 },
    ];
  }

  构建() {
    this.箱体组 = new THREE.Group();
    this.模型组.add(this.箱体组);

    const 套件 = 获取纸箱纹理套件();
    const 纸箱材质 = new THREE.MeshStandardMaterial({
      map: 套件.色图,
      bumpMap: 套件.凹凸图,
      bumpScale: 0.025,
      roughnessMap: 套件.粗糙图,
      roughness: 0.92,
      metalness: 0.0,
    });
    const 浅内衬材 = new THREE.MeshStandardMaterial({
      color: 0xa27442,
      bumpMap: 套件.凹凸图,
      bumpScale: 0.02,
      roughness: 0.94,
      metalness: 0.0,
    });
    const 胶带材 = new THREE.MeshStandardMaterial({
      color: 0xd4a45a,
      roughness: 0.36,
      metalness: 0.04,
    });
    const 废纸堆白材 = new THREE.MeshStandardMaterial({
      map: 套件.白纸图,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const 废纸堆黄材 = new THREE.MeshStandardMaterial({
      map: 套件.单据图,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const 箱宽 = 1.56;
    const 高 = this.参数.纸箱高度 || 1.08;
    const 箱长 = 1.66;
    const 壁厚 = 0.065;
    const 底高 = 0.66; // 离地基础悬空高度，给12条关节腿留足自然拱起弧度
    const 顶高 = 底高 + 高;

    // -----------------------------------------
    // 一、立体开盖瓦楞纸箱主体（四壁有厚实框边 + 装满文件纸堆 + 四片活动折页盖板）
    // -----------------------------------------
    const 底板 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 壁厚, 箱长), 纸箱材质);
    底板.position.set(0, 底高 + 壁厚 * 0.5, 0);
    底板.castShadow = true;
    底板.receiveShadow = true;
    this.箱体组.add(底板);

    const 内底暗衬 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 - 壁厚 * 2, 0.03, 箱长 - 壁厚 * 2), 浅内衬材);
    内底暗衬.position.set(0, 底高 + 壁厚 + 0.015, 0);
    this.箱体组.add(内底暗衬);

    const 前壁 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 高, 壁厚), 纸箱材质);
    前壁.position.set(0, 底高 + 高 / 2, 箱长 / 2 - 壁厚 / 2);
    前壁.castShadow = true;
    前壁.receiveShadow = true;
    this.箱体组.add(前壁);

    const 后壁 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 高, 壁厚), 纸箱材质);
    后壁.position.set(0, 底高 + 高 / 2, -箱长 / 2 + 壁厚 / 2);
    后壁.castShadow = true;
    后壁.receiveShadow = true;
    this.箱体组.add(后壁);

    for (const sx of [-1, 1]) {
      const 侧壁 = new THREE.Mesh(new THREE.BoxGeometry(壁厚, 高, 箱长 - 壁厚 * 2), 纸箱材质);
      侧壁.position.set(sx * (箱宽 / 2 - 壁厚 / 2), 底高 + 高 / 2, 0);
      侧壁.castShadow = true;
      侧壁.receiveShadow = true;
      this.箱体组.add(侧壁);

      // 纸箱两侧搬运扣手抠槽（深色凹槽 + 折边阴影）
      const 扣槽 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.42), 粗糙着色(0x3a2410));
      扣槽.position.set(sx * (箱宽 / 2 + 0.002), 底高 + 高 * 0.62, 0.05);
      this.箱体组.add(扣槽);

      // 侧角加固封箱胶带条
      const 角贴 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.10), 胶带材);
      角贴.position.set(sx * (箱宽 / 2 - 0.02), 底高 + 0.16, 箱长 / 2 - 0.03);
      this.箱体组.add(角贴);
    }

    // 底部机械底盘边梁（保证所有肩关节牢牢铆接在纸箱底裙上）
    const 金属灰 = 金属着色(0x475569);
    const 亮钢 = 金属着色(0x94a3b8);
    const 警示黄 = 光滑着色(0xfacc15);
    const 铜螺钉材 = 金属着色(0xd97706);
    const 橡胶黑 = 粗糙着色(0x18181b);

    const 底裙框 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 + 0.06, 0.10, 箱长 - 0.04), 金属灰);
    底裙框.position.set(0, 底高 + 0.02, 0);
    底裙框.castShadow = true;
    this.箱体组.add(底裙框);

    // 箱内鼓囊囊的文件纸堆（露在敞开顶口，氨气时呼应内部爆涌而出的漫天四散纸张）
    this.箱内纸堆 = new THREE.Group();
    this.箱内纸堆.position.set(0, 底高 + 高 * 0.66, 0);
    this.箱体组.add(this.箱内纸堆);

    const 纸叠块 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 * 0.82, 高 * 0.44, 箱长 * 0.78), 废纸堆白材);
    纸叠块.position.set(0, 0, 0);
    this.箱内纸堆.add(纸叠块);

    for (let p = 0; p < 16; p++) {
      const 是黄单 = p % 3 === 1;
      const w = 0.44 + (p % 4) * 0.11;
      const d = 0.54 + (p % 3) * 0.12;
      const 散页 = new THREE.Mesh(new THREE.PlaneGeometry(w, d), 是黄单 ? 废纸堆黄材 : 废纸堆白材);
      散页.rotation.set(
        -Math.PI / 2 + Math.sin(p * 2.1) * 0.38,
        p * 0.62,
        Math.cos(p * 1.7) * 0.36
      );
      散页.position.set(
        Math.sin(p * 1.9) * 0.36,
        高 * 0.25 + (p % 5) * 0.048,
        Math.cos(p * 1.3) * 0.36
      );
      this.箱内纸堆.add(散页);
    }

    // 四片真正沿箱顶边棱翻折的瓦楞折页盖板
    const 建折盖 = (枢: THREE.Group, px: number, py: number, pz: number, gw: number, gd: number, ox: number, oz: number, rotX: number, rotZ: number) => {
      枢.position.set(px, py, pz);
      枢.rotation.set(rotX, 0, rotZ);
      const 盖板 = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.042, gd), 纸箱材质);
      盖板.position.set(ox, 0, oz);
      盖板.castShadow = true;
      枢.add(盖板);
      const 折胶 = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.92, 0.046, gd * 0.22), 胶带材);
      折胶.position.set(ox * 0.4, 0, oz * 0.4);
      枢.add(折胶);
      this.箱体组.add(枢);
    };

    this.前盖枢 = new THREE.Group();
    建折盖(this.前盖枢, 0, 顶高, 箱长 / 2 - 壁厚 * 0.4, 箱宽 - 0.04, 0.56, 0, 0.28, -0.82, 0);

    this.后盖枢 = new THREE.Group();
    建折盖(this.后盖枢, 0, 顶高, -箱长 / 2 + 壁厚 * 0.4, 箱宽 - 0.04, 0.62, 0, -0.31, 0.58, 0);

    this.左盖枢 = new THREE.Group();
    建折盖(this.左盖枢, -箱宽 / 2 + 壁厚 * 0.4, 顶高, 0, 0.62, 箱长 - 0.10, -0.31, 0, 0, 0.42);

    this.右盖枢 = new THREE.Group();
    建折盖(this.右盖枢, 箱宽 / 2 - 壁厚 * 0.4, 顶高, 0, 0.62, 箱长 - 0.10, 0.31, 0, 0, -0.46);

    // -----------------------------------------
    // 二、正面物流面单贴袋与封箱加固胶带（纯正纸箱外观，无多余怪脸）
    // -----------------------------------------
    const 正面胶带横 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 + 0.01, 0.11, 0.025), 胶带材);
    正面胶带横.position.set(0, 底高 + 高 * 0.78, 箱长 / 2 + 0.008);
    this.箱体组.add(正面胶带横);

    const 物流面单 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.018), 废纸堆白材);
    物流面单.position.set(-0.26, 底高 + 高 * 0.44, 箱长 / 2 + 0.008);
    物流面单.rotation.z = 0.04;
    this.箱体组.add(物流面单);

    const 黄签角贴 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.018), 废纸堆黄材);
    黄签角贴.position.set(0.36, 底高 + 高 * 0.32, 箱长 / 2 + 0.008);
    黄签角贴.rotation.z = -0.06;
    this.箱体组.add(黄签角贴);

    // -----------------------------------------
    // 三、胶带粘附的双小易拉罐尾喷口（干净箱尾，无出纸槽）
    // -----------------------------------------
    const 易拉罐红 = 光滑着色(0xdc2626);
    for (const sx of [-0.42, 0.42]) {
      const 罐 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.30, 12), 易拉罐红);
      罐.rotation.x = Math.PI / 2;
      罐.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.06);
      this.箱体组.add(罐);

      const 罐口 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.05, 12), 亮钢);
      罐口.rotation.x = Math.PI / 2;
      罐口.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.21);
      this.箱体组.add(罐口);

      const 胶圈 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.10), 胶带材);
      胶圈.position.set(sx, 底高 + 0.22, -箱长 / 2 - 0.03);
      this.箱体组.add(胶圈);
    }

    this.尾气挂点组 = [];
    for (const sx of [-0.42, 0.42]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.25);
      this.箱体组.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // -----------------------------------------
    // 四、十二根多节细节步足（带真二连杆IK，零拉长变形、防穿模防脱离）
    // -----------------------------------------
    this.步足群 = [];
    const 大腿长 = 0.56;
    const 小腿长 = 0.70;
    const 基Z表 = [-0.66, -0.40, -0.14, 0.14, 0.40, 0.66];
    const 外展角表 = [-0.52, -0.30, -0.10, 0.10, 0.30, 0.52];
    const 站距X表 = [0.68, 0.76, 0.80, 0.80, 0.76, 0.68];

    for (let 边 = -1; 边 <= 1; 边 += 2) {
      const 是左 = 边 < 0;
      for (let i = 0; i < 6; i++) {
        const 局部安装X = 边 * (箱宽 / 2 + 0.01);
        const 局部安装Y = 底高 + 0.04;
        const 局部安装Z = 基Z表[i];

        // 根节（肩关节座，每帧锁死在箱体组对应侧裙位置，绝对不悬空脱落）
        const 根 = new THREE.Group();
        根.position.set(局部安装X, 局部安装Y, 局部安装Z);
        this.模型组.add(根);

        const 护板 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), 金属灰);
        护板.position.x = -边 * 0.02;
        根.add(护板);

        const 铜铆 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.10, 8), 铜螺钉材);
        铜铆.rotation.z = Math.PI / 2;
        根.add(铜铆);

        // 髋水平转向枢（+X 向外伸展，如果是左侧则绕Y或朝负X，统一用局部正方向外侧基准）
        const 髋摆 = new THREE.Group();
        根.add(髋摆);

        const 舵机鼓 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 10), 金属灰);
        舵机鼓.rotation.x = Math.PI / 2;
        髋摆.add(舵机鼓);

        // 大腿俯仰枢（+X 代表沿大腿朝肘伸出方向）
        const 大腿枢 = new THREE.Group();
        髋摆.add(大腿枢);

        const 大腿骨 = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 大腿长 - 0.10, 5, 10), 警示黄);
        大腿骨.rotation.z = Math.PI / 2;
        大腿骨.position.set(大腿长 * 0.5, 0, 0);
        大腿骨.castShadow = true;
        大腿枢.add(大腿骨);

        const 大腿护甲 = new THREE.Mesh(new THREE.BoxGeometry(大腿长 * 0.52, 0.11, 0.095), 金属灰);
        大腿护甲.position.set(大腿长 * 0.46, 0.015, 0);
        大腿枢.add(大腿护甲);

        const 液压细杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 大腿长 * 0.7, 6), 亮钢);
        液压细杆.rotation.z = Math.PI / 2;
        液压细杆.position.set(大腿长 * 0.45, -0.042, 0);
        大腿枢.add(液压细杆);

        // 膝关节枢
        const 肘枢 = new THREE.Group();
        肘枢.position.set(大腿长, 0, 0);
        大腿枢.add(肘枢);

        const 膝滚鼓 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.11, 10), 金属灰);
        膝滚鼓.rotation.x = Math.PI / 2;
        肘枢.add(膝滚鼓);

        const 膝铜芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.13, 8), 铜螺钉材);
        膝铜芯.rotation.x = Math.PI / 2;
        肘枢.add(膝铜芯);

        // 小腿杆（固定物理长度，不拉伸不变形）
        const 小腿上段 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 小腿长 * 0.62, 8), 亮钢);
        小腿上段.rotation.z = Math.PI / 2;
        小腿上段.position.set(小腿长 * 0.31, 0, 0);
        小腿上段.castShadow = true;
        肘枢.add(小腿上段);

        const 小腿护套 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 小腿长 * 0.42, 8), 橡胶黑);
        小腿护套.rotation.z = Math.PI / 2;
        小腿护套.position.set(小腿长 * 0.78, 0, 0);
        小腿护套.castShadow = true;
        肘枢.add(小腿护套);

        // 踝关节 + 三趾细节脚掌
        const 踝枢 = new THREE.Group();
        踝枢.position.set(小腿长, 0, 0);
        肘枢.add(踝枢);

        const 脚掌 = new THREE.Group();
        踝枢.add(脚掌);

        const 脚底垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.052, 10), 橡胶黑);
        脚底垫.position.y = -0.015;
        脚底垫.castShadow = true;
        脚掌.add(脚底垫);

        const 踝环 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), 警示黄);
        踝环.position.y = 0.012;
        脚掌.add(踝环);

        for (const toeAng of [-0.36, 0.36]) {
          const 前趾 = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 6), 橡胶黑);
          前趾.rotation.x = Math.PI / 2;
          前趾.rotation.z = -toeAng;
          前趾.position.set(Math.sin(toeAng) * 0.06, -0.02, 0.09);
          脚掌.add(前趾);
        }
        const 后跟刺 = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 6), 金属灰);
        后跟刺.rotation.x = -Math.PI / 2;
        后跟刺.position.set(0, -0.02, -0.08);
        脚掌.add(后跟刺);

        const 站X = 局部安装X + 边 * 站距X表[i];
        const 站Z = 局部安装Z + Math.sin(外展角表[i]) * 0.35;

        this.步足群.push({
          根,
          髋摆,
          大腿枢,
          肘枢,
          踝枢,
          脚掌,
          是左,
          列号: i,
          // 交替三脚架步态相位 + 轻微纵波差
          相位: ((i + (是左 ? 0 : 1)) % 2) * Math.PI + i * 0.38,
          基外展角: 外展角表[i],
          局部安装X,
          局部安装Y,
          局部安装Z,
          站距X: 站X,
          站距Z: 站Z,
        });
      }
    }

    // -----------------------------------------
    // 五、氨气加速从箱子内部向上飘出并随机四散的柔性3D文件纸张池（220张带实时软波浪弯曲纸页）
    // -----------------------------------------
    this.飘飞纸膜组 = [];
    for (let t = 0; t < 8; t++) {
      const w = t % 2 === 0 ? 0.30 : 0.34;
      const h = t % 2 === 0 ? 0.42 : 0.30;
      const 几 = new THREE.PlaneGeometry(w, h, 4, 5);
      const pos = 几.attributes.position as THREE.BufferAttribute;
      const 原XY = new Float32Array(pos.count * 2);
      for (let v = 0; v < pos.count; v++) {
        原XY[v * 2] = pos.getX(v);
        原XY[v * 2 + 1] = pos.getY(v);
      }
      this.飘飞纸膜组.push({ 几, 原XY });
    }

    this.落地纸膜组 = [];
    for (let t = 0; t < 2; t++) {
      const 几 = new THREE.PlaneGeometry(0.32, 0.40, 4, 4);
      const pos = 几.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) {
        const px = pos.getX(v);
        const py = pos.getY(v);
        pos.setZ(v, Math.sin(px * 8 + t * 1.4) * 0.018 + Math.cos(py * 6 - t) * 0.015);
      }
      几.computeVertexNormals();
      this.落地纸膜组.push(几);
    }

    this.散落纸张池 = [];
    for (let i = 0; i < 220; i++) {
      const 选图 = i % 3 === 1 ? 套件.单据图 : 套件.白纸图;
      const 纸色 = i % 3 === 1 ? 0xfff8dc : i % 5 === 0 ? 0xfef3c7 : 0xffffff;
      const 材质 = new THREE.MeshStandardMaterial({
        color: 纸色,
        map: 选图,
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      });
      const 膜号 = i % 8;
      const mesh = new THREE.Mesh(this.飘飞纸膜组[膜号].几, 材质);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.模型组.add(mesh);
      this.散落纸张池.push({
        mesh,
        材质,
        膜号,
        世界坐标: new THREE.Vector3(),
        世界速度: new THREE.Vector3(),
        翻滚角: new THREE.Euler(),
        翻滚速: new THREE.Vector3(),
        风颤相: i * 1.37,
        风向X: 0,
        风向Z: 0,
        存活时间: 99,
        寿命: 1.0,
        落地: false,
      });
    }

    // -----------------------------------------
    // 六、踩地机械步足光印残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 影 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 10), 材);
      影.visible = false;
      this.模型组.add(影);
      this.残影队列.push({
        mesh: 影,
        材质: 材,
        存活时间: 999,
        寿命: 0.28,
      });
    }

    // -----------------------------------------
    // 七、六路步足漂移爪痕与纸尘触点
    // -----------------------------------------
    this.漂移触点组 = [];
    for (const legIdx of [0, 2, 5, 6, 8, 11]) {
      const 腿 = this.步足群[legIdx];
      if (!腿) continue;
      const 触点 = new THREE.Object3D();
      触点.position.set(0, -0.025, 0);
      腿.脚掌.add(触点);
      this.漂移触点组.push({
        键后缀: 'box-' + legIdx,
        挂点: 触点,
        贴地: true,
        宽: 0.08,
        轨色: [0.16, 0.15, 0.18],
        烟色: [0.80, 0.65, 0.44],
        烟起大: 0.65,
        烟终大: 1.8,
        烟频: 18,
        烟浓: 0.35,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 发射散落纸张(
    数量: number,
    纸箱后方向: THREE.Vector3,
    纸箱右方向: THREE.Vector3,
    纸箱上方向: THREE.Vector3,
    车体世界速: THREE.Vector3,
    实时速度: number,
    是大喷: boolean
  ) {
    const 高 = this.参数.纸箱高度 || 1.08;
    for (let n = 0; n < 数量; n++) {
      const p =
        this.散落纸张池.find((q) => q.存活时间 >= q.寿命) ||
        this.散落纸张池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

      // 严格从敞开箱顶内部纸堆最上缘涌出（绝对不低于箱壁顶部、不从箱壁/脚底漏出）
      const 偏X = (Math.random() - 0.5) * 0.88;
      const 偏Y = 0.66 + 高 * (0.98 + Math.random() * 0.22);
      const 偏Z = (Math.random() - 0.5) * 0.90;
      _临时向量.set(偏X, 偏Y, 偏Z);
      this.箱体组.localToWorld(_临时向量);
      p.世界坐标.copy(_临时向量);

      // 继承车体大部分前进惯性，使纸张真实从箱顶先冲出空中，再受空气阻力往四周散开飘落
      p.世界速度.copy(车体世界速).multiplyScalar(0.76);

      const 散角 = Math.random() * Math.PI * 2;
      const 爆散速 = (3.6 + Math.random() * 6.8) * (1 + Math.min(0.75, 实时速度 * 0.012)) * (是大喷 ? 1.25 : 1.0);
      const 侧向分量 = Math.sin(散角) * 爆散速;
      const 前后分量 = Math.cos(散角) * 爆散速 + 0.8 + Math.random() * 2.2;
      const 上扬速 = 7.2 + Math.random() * (是大喷 ? 7.0 : 5.0) + Math.min(2.8, 实时速度 * 0.035);

      p.世界速度
        .addScaledVector(纸箱上方向, 上扬速)
        .addScaledVector(纸箱后方向, 前后分量)
        .addScaledVector(纸箱右方向, 侧向分量);

      p.风向X = (Math.random() - 0.5) * 6.5;
      p.风向Z = (Math.random() - 0.5) * 6.5;

      p.翻滚角.set(
        (Math.random() - 0.5) * 2.4,
        Math.random() * 6.28,
        (Math.random() - 0.5) * 2.4
      );
      p.翻滚速.set(
        (Math.random() - 0.5) * 11,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 12
      );
      p.风颤相 = Math.random() * 6.28;
      p.存活时间 = 0;
      p.寿命 = 1.25 + Math.random() * 0.65;
      p.落地 = false;
      p.mesh.geometry = this.飘飞纸膜组[p.膜号].几;
      const 纸宽缩 = 0.78 + Math.random() * 0.48;
      p.mesh.scale.set(纸宽缩, 纸宽缩, 1);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.箱体组.rotation.set(0, 0, 0);
    this.箱体组.position.set(0, 0, 0);
    this.箱体组.scale.set(1, 1, 1);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏 * 0.85;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 有效速 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是冲线 = this.当前动作 === '冲线';
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (!是起步 && !是冲线) {
      this.动作计时 += dt;
    }
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 捣相01 = 环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(捣相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    if (是攻击) {
      攻蓄力 = Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度));
      攻出击 = 踹相.蹬腿度;
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0xd97706, 0x38bdf8, 1.72, 1.05, 0.08);

    // -----------------------------------------
    // 1. 箱体姿态与四片瓦楞折页盖板、箱内纸堆鼓动
    // -----------------------------------------
    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 驱动速 = 展示台跑 ? Math.max(24, 有效速) : 有效速;
    const 正在跑动 = (驱动速 > 0.45 || 加速中 || 是起步 || 是飞天) && !是复位;
    const 步频 = 是起步 ? 18 : 是飞天 ? 16 : 4.2 + (驱动速 / 12) * 10.5;
    if (正在跑动) {
      this.步态相位 += dt * 步频;
    }

    const 冲线跃 = 是冲线 ? Math.abs(Math.sin(时间 * 5.2)) : 0;
    const 冲线弹 = 是冲线 ? Math.pow(冲线跃, 0.72) : 0;
    const 悬空高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 1.05) + Math.sin(时间 * 5.2) * 0.14 : 0;

    if (是起步) {
      const 热身周期 = (this.动作计时 += dt) % 3.0;
      if (热身周期 < 1.0) {
        this.箱体组.position.y = 0.02 + Math.sin(时间 * 10) * 0.035;
        this.箱体组.rotation.y = Math.sin(时间 * 5.5) * 0.16;
      } else if (热身周期 < 2.0) {
        this.箱体组.position.y = 0.04 + Math.abs(Math.sin(时间 * 18)) * 0.05;
        this.箱体组.rotation.z = Math.sin(时间 * 14) * 0.08;
      } else {
        this.箱体组.position.y = -0.10;
        this.箱体组.rotation.x = 0.22;
      }
    } else if (是复位) {
      // 压扁的快递纸箱板带着抛物线飞回赛道中间再猛然撑开立体
      const 位 = 复相;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          this.箱体组.position.x = -1.75 * (1 - e);
          this.箱体组.position.y = Math.sin(p * Math.PI) * 1.75;
        }
        this.箱体组.rotation.set((1 - e) * 0.28, (1 - e) * 1.2, Math.sin(位 * 18) * 0.22);
        this.箱体组.scale.set(1.18, 0.36, 1.14);
      } else if (位 < 0.85) {
        const pop = (位 - 0.68) / 0.17;
        const s = pop * pop * (3 - 2 * pop);
        this.箱体组.position.y = Math.sin(pop * Math.PI) * 0.24;
        this.箱体组.scale.set(1.18 - s * 0.30, 0.36 + s * 0.86, 1.14 - s * 0.24);
      } else {
        const b = Math.sin(((位 - 0.85) / 0.15) * Math.PI);
        this.箱体组.position.y = b * 0.14;
        this.箱体组.scale.set(0.88 + (1 - b) * 0.12, 1.22 - (1 - b) * 0.22, 0.90 + (1 - b) * 0.10);
      }
    } else if (是飞天) {
      this.箱体组.position.y = 悬空高;
      this.箱体组.rotation.x = -0.10 + Math.sin(时间 * 4.5) * 0.08;
      this.箱体组.rotation.z = Math.sin(时间 * 3.8) * 0.12;
    } else if (是攻击) {
      this.箱体组.position.x = -攻向 * 攻蓄力 * 0.24 + 攻向 * 攻出击 * 0.62;
      this.箱体组.position.y = 攻出击 * 0.16 - 攻蓄力 * 0.08;
      this.箱体组.rotation.z = 攻向 * 攻蓄力 * 0.24 - 攻向 * 攻出击 * 0.36;
      this.箱体组.rotation.y = -攻向 * 攻蓄力 * 0.22 + 攻向 * 攻出击 * 0.42;
    } else if (是大喷) {
      this.箱体组.rotation.x = 0.34;
      this.箱体组.position.y = -0.11 + Math.sin(this.步态相位 * 2) * 0.035;
    } else if (是双喷) {
      this.箱体组.rotation.x = 0.26;
      this.箱体组.position.y = -0.07 + Math.sin(this.步态相位 * 2) * 0.03;
    } else if (是小喷) {
      this.箱体组.rotation.x = 0.16;
      this.箱体组.position.y = -0.03 + Math.sin(this.步态相位 * 2) * 0.025;
    } else if (是急刹) {
      this.箱体组.rotation.x = -0.24;
      this.箱体组.position.y = -0.04;
    } else if (是撞车 || 是打晕) {
      this.箱体组.rotation.z = Math.sin(时间 * 18) * 0.30;
      this.箱体组.position.y = 0.08 + Math.abs(Math.sin(时间 * 14)) * 0.12;
    } else if (是冲线) {
      // 过线庆祝：高高跳起 + 仰头扭身得瑟 + 落地Q弹压扁蓄力再起跳
      this.箱体组.position.y = -0.10 + 冲线弹 * 0.96;
      this.箱体组.rotation.x = -0.24 * 冲线弹 + (1 - 冲线弹) * 0.10;
      this.箱体组.rotation.y = Math.sin(时间 * 4.4) * 0.62;
      this.箱体组.rotation.z = Math.sin(时间 * 5.2) * 0.20;
    } else if (正在跑动) {
      this.箱体组.position.y = Math.abs(Math.sin(this.步态相位 * 2)) * 0.055;
      this.箱体组.rotation.z = Math.sin(this.步态相位) * 0.045;
    } else {
      this.箱体组.position.y = Math.sin(时间 * 2.5) * 0.022;
    }

    if (!是起步 && !是复位) {
      const 原始箱倾 = this.箱体组.rotation.z + 离心 * 0.28 - 侧偏 * 0.16 + 震 * 0.12;
      const 箱倾上限 = (是撞车 || 是打晕 || 是攻击) ? 0.44 : 0.32;
      this.箱体组.rotation.z = Math.max(-箱倾上限, Math.min(箱倾上限, 原始箱倾));
      this.箱体组.rotation.y += Math.max(-0.45, Math.min(0.45, 侧偏 * 0.26 - 离心 * 0.12));
      this.箱体组.rotation.x = Math.max(-0.34, Math.min(0.38, this.箱体组.rotation.x - 惯性态.纵拉 * 0.14));
      this.箱体组.position.x += Math.max(-0.36, Math.min(0.36, 离心 * 0.18 + 震 * 0.06));
      this.箱体组.position.y += 惯性态.垂压 * 0.10;

      const 冲线压 = 是冲线 ? (冲线跃 < 0.2 ? (0.2 - 冲线跃) * 0.95 : -冲线弹 * 0.14) : 0;
      const 攻挤 = 是攻击 ? (攻蓄力 * 0.14 - 攻出击 * 0.08) : 0;
      const 箱宽X = Math.max(0.82, Math.min(1.26, 1.0 + Math.abs(离心) * 0.12 - 惯性态.垂压 * 0.14 + 冲线压 + 攻挤));
      const 箱高Y = Math.max(0.76, Math.min(1.24, 1.0 + 惯性态.垂压 * 0.16 - Math.abs(离心) * 0.10 - 冲线压 * 1.1 - 攻挤 * 0.9));
      const 箱长Z = Math.max(0.84, Math.min(1.24, 1.0 + 惯性态.纵拉 * 0.14 + 冲线压));
      this.箱体组.scale.set(箱宽X, 箱高Y, 箱长Z);

      // 纸箱漂移歪身子防穿地抬升（腾空时不强制往下贴地）
      const 箱体腾空 = !!环境?.是否腾空 || 是飞天 || 是复位飞;
      if (!箱体腾空) {
        const 箱x = this.箱体组.position.x;
        const 箱z = this.箱体组.position.z;
        const 箱地面顶 = Math.max(
          获取局部地面高度(箱x - 0.80, 箱z, 环境),
          获取局部地面高度(箱x + 0.80, 箱z, 环境),
          获取局部地面高度(箱x, 箱z - 0.85, 环境),
          获取局部地面高度(箱x, 箱z + 0.85, 环境)
        );
        const 倾斜后箱底高 =
          0.66 * 箱高Y * Math.cos(this.箱体组.rotation.x) * Math.cos(this.箱体组.rotation.z) -
          0.82 * 箱宽X * Math.abs(Math.sin(this.箱体组.rotation.z)) -
          0.86 * 箱长Z * Math.abs(Math.sin(this.箱体组.rotation.x));
        const 最小箱组Y = 箱地面顶 + 0.24 - 倾斜后箱底高;
        if (this.箱体组.position.y < 最小箱组Y) {
          this.箱体组.position.y = 最小箱组Y;
        }
      }
    }

    // 【重创！受击形变：瓦楞纸箱斜向狠狠压扁憋掉 + 四片盖板震开 + 箱内文件纸堆弹跳】
    if (重创.激活) {
      this.箱体组.scale.x *= 1 + 重创.扁压 * 0.44;
      this.箱体组.scale.y *= Math.max(0.48, 1 - 重创.扁压 * 0.48);
      this.箱体组.scale.z *= 1 + 重创.扁压 * 0.34;
      this.箱体组.rotation.z += -重创.推向 * 0.48 * 重创.包络 + 重创.震波 * 0.24;
      this.箱体组.rotation.y += 重创.推向 * 0.42 * 重创.包络;
      this.箱体组.position.x += 重创.推向 * 0.30 * 重创.包络;
      this.箱体组.position.y += 重创.包络 * 0.20;
    }

    // 折页盖板迎风拍打（冲线/飞天时四片盖板像翅膀大张狂扇）+ 内装文件纸堆颠簸翻涌
    const 风拍 = 正在跑动 ? Math.sin(时间 * (12 + Math.min(24, 驱动速 * 0.55))) * (0.12 + Math.min(0.28, 驱动速 * 0.008)) : Math.sin(时间 * 2.5) * 0.03;
    const 欢呼扇 = 是冲线 ? Math.sin(时间 * 16.5) * 0.56 : 是飞天 ? Math.sin(时间 * 18) * 0.48 : 0;
    const 盖震开 = 重创.激活 ? 重创.包络 * 0.92 + Math.abs(重创.震波) * 0.24 : 0;
    this.前盖枢.rotation.x = -0.82 - 风拍 * 0.55 - 惯性态.纵拉 * 0.25 - (是冲线 || 是飞天 ? 0.35 + 欢呼扇 : 0) - 盖震开;
    this.后盖枢.rotation.x = 0.58 + 风拍 * 0.85 + (加速中 ? 0.35 : 0) + (是冲线 || 是飞天 ? 0.48 + 欢呼扇 : 0) + 盖震开;
    this.左盖枢.rotation.z = 0.42 + 风拍 * 0.9 + 离心 * 0.22 + (是冲线 || 是飞天 ? 0.52 + Math.cos(时间 * 16.5) * 0.52 : 0) + (是右攻 ? 攻出击 * 0.75 : 0) + 盖震开;
    this.右盖枢.rotation.z = -0.46 - Math.cos(时间 * 14) * (正在跑动 ? 0.18 : 0.03) + 离心 * 0.22 - (是冲线 || 是飞天 ? 0.52 + Math.cos(时间 * 16.5) * 0.52 : 0) - (是左攻 ? 攻出击 * 0.75 : 0) - 盖震开;

    const 箱高基 = this.参数.纸箱高度 || 1.08;
    this.箱内纸堆.position.y =
      (0.66 + 箱高基 * 0.66) +
      (重创.激活 ? 重创.包络 * 0.58 : 是冲线 || 是攻击 ? 0.12 + Math.abs(Math.sin(时间 * 18)) * 0.16 : 加速中 || 是飞天 ? 0.05 + Math.abs(Math.sin(时间 * 24)) * 0.09 : Math.sin(时间 * 6) * 0.02);
    this.箱内纸堆.rotation.x = 重创.激活 ? 重创.震波 * 0.42 : 是冲线 || 是攻击 ? Math.sin(时间 * 15) * 0.14 : 加速中 ? Math.sin(时间 * 19) * 0.06 : 0;
    this.箱内纸堆.rotation.z = 重创.激活 ? -重创.推向 * 0.38 * 重创.包络 : 是冲线 || 是攻击 ? Math.cos(时间 * 14) * 0.14 : 加速中 ? Math.cos(时间 * 17) * 0.06 : 0;

    // -----------------------------------------
    // 2. 十二根步足自然交替波浪步态 + 真实二连杆解析IK（零拉伸、零穿模、紧贴箱体）
    // -----------------------------------------
    this.箱体组.updateMatrix();
    const 摆幅 = (this.参数.爬行摆幅 || 0.72) * (正在跑动 ? (加速中 ? 1.15 : 0.95) : 0.08);
    const 最大步半长 = 0.42 * 摆幅;
    const 抬脚高 = 正在跑动 ? (加速中 ? 0.30 : 0.24) : 0.0;
    const 纵向加速度 = 环境?.纵向加速度 || 0;
    const 横向过载 = 环境?.横向过载 || 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || 是复位飞;

    const L1 = 0.56;
    const L2 = 0.70;
    const 极限总长 = L1 + L2 - 0.018;

    this.步足群.forEach((腿, idx) => {
      // 1) 把肩根关节死死锚定在当前倾斜/伸缩后的箱体底裙对应坐标上
      _临时向量.set(腿.局部安装X, 腿.局部安装Y, 腿.局部安装Z).applyMatrix4(this.箱体组.matrix);
      腿.根.position.copy(_临时向量);
      腿.根.rotation.set(0, 0, 0);
      腿.根.scale.setScalar(1);

      // 2) 非对称自然步态 / 飞天悬空乱踢 / 三段式横向蹬踹 / 飞行复位收腿
      let 前后偏Z = 0;
      let 抬高Y = 0;
      let 趾俯仰 = 0;
      let 踩地中 = true;

      let 冲线外踢X = 0;
      const 是攻侧腿 = 腿.站距X * 攻向 > 0;
      let 拉长倍 = 1;
      let 脚掌斜侧角Z = 0;
      if (是复位飞) {
        冲线外踢X = this.箱体组.position.x + (腿.是左 ? -0.18 : 0.18);
        前后偏Z = Math.sin(时间 * 18 + 腿.相位) * 0.24;
        抬高Y = Math.max(0.08, this.箱体组.position.y - 0.22 + Math.cos(时间 * 20 + 腿.相位) * 0.16);
        趾俯仰 = -0.35;
        踩地中 = false;
      } else if (是打晕 || 是撞车) {
        前后偏Z = Math.sin(时间 * 20 + 腿.相位) * 0.22;
        抬高Y = 0.20 + Math.abs(Math.cos(时间 * 18 + 腿.相位)) * 0.18;
        踩地中 = false;
      } else if (是飞天) {
        前后偏Z = Math.sin(时间 * 17 + 腿.相位 * 1.3) * 0.34;
        冲线外踢X = (腿.是左 ? -1 : 1) * (0.14 + Math.sin(时间 * 13 + 腿.相位) * 0.14);
        抬高Y = Math.max(0.18, 悬空高 - 0.18 + Math.sin(时间 * 18 + 腿.相位 * 1.5) * 0.24);
        趾俯仰 = Math.sin(时间 * 18 + 腿.相位) * 0.45;
        踩地中 = false;
      } else if (是攻击) {
        if (是攻侧腿) {
          // 第一步抬腿弯膝 -> 第二步拧脚掌对准左侧或右侧 -> 第三步猛然伸直蹬踹出去
          拉长倍 = 1 + 0.78 * 踹相.蹬腿度;
          腿.根.scale.setScalar(拉长倍);
          冲线外踢X = 攻向 * (-0.08 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.28 * 踹相.扭胯度 + 1.82 * 踹相.蹬腿度);
          前后偏Z = 0.22 * 踹相.抬腿度 * (1 - 踹相.蹬腿度) + (idx % 2 === 0 ? 0.12 : -0.12) * 踹相.蹬腿度;
          抬高Y = 0.54 * 踹相.抬腿度 + 0.36 * 踹相.蹬腿度 + (idx % 3) * 0.06;
          趾俯仰 = -0.25 * 踹相.蹬腿度;
          脚掌斜侧角Z = 攻向 * (1.02 * 踹相.扭胯度 + 0.24 * 踹相.蹬腿度);
          踩地中 = false;
        } else {
          冲线外踢X = -攻向 * 0.12 * (攻蓄力 + 攻出击);
          前后偏Z = 0;
          抬高Y = 0;
          踩地中 = true;
        }
      } else if (是冲线) {
        // 冲线高跳时十二条腿全部腾空兴奋乱踢踏舞，落地瞬时才支稳地面
        const 踢浪 = Math.max(0, Math.sin(时间 * 19 + 腿.相位 * 1.4));
        前后偏Z = Math.cos(时间 * 18 + 腿.相位) * 0.42;
        冲线外踢X = (腿.是左 ? -1 : 1) * (0.14 + 冲线弹 * 0.26 + 踢浪 * 0.18);
        抬高Y = Math.max(0, 冲线弹 * 0.82 - 0.08) + 踢浪 * (0.28 + 冲线弹 * 0.22);
        趾俯仰 = Math.sin(时间 * 20 + 腿.相位) * 0.52;
        踩地中 = 抬高Y < 0.04;
      } else if (正在跑动) {
        const raw = ((this.步态相位 + 腿.相位) / (Math.PI * 2)) % 1;
        const u = raw < 0 ? raw + 1 : raw;
        if (u < 0.56) {
          // 站立蹬地相：从前向后平滑匀速蹬推，脚掌贴地
          const p = u / 0.56;
          前后偏Z = (1 - 2 * p) * 最大步半长;
          抬高Y = 0;
          踩地中 = true;
        } else {
          // 抬腿摆动相：高拱抬起快速跨向前方落点
          const p = (u - 0.56) / 0.44;
          const 平滑p = p * p * (3 - 2 * p);
          前后偏Z = (-1 + 2 * 平滑p) * 最大步半长;
          抬高Y = Math.pow(Math.sin(p * Math.PI), 0.82) * 抬脚高;
          趾俯仰 = -Math.sin(p * Math.PI) * 0.42;
          踩地中 = false;
        }
      }

      const 追踪位 = idx === 0 ? 0 : idx === 2 ? 1 : idx === 5 ? 2 : idx === 6 ? 3 : idx === 8 ? 4 : idx === 11 ? 5 : -1;
      if (追踪位 >= 0 && this.漂移触点组[追踪位]) {
        this.漂移触点组[追踪位].贴地 = !是否腾空 && 踩地中;
      }

      // 3) 计算目标落脚点（模型组坐标）与地面高度
      const 侧向微扩 = (腿.是左 ? -1 : 1) * (抬高Y > 0.04 ? 0.05 : 0) + 离心 * 0.06 + 冲线外踢X;
      const 目标X = 腿.站距X + 侧向微扩 - 侧偏 * 0.14;
      const 目标Z = 腿.站距Z + 前后偏Z + (腿.是左 ? -侧偏 : 侧偏) * 0.18;

      const 是前 = 腿.局部安装Z > 0;
      const 荷载缓冲 =
        是否腾空 || !踩地中
          ? 0
          : Math.max(0, Math.min(0.03, (0.5 - (是前 ? -纵向加速度 : 纵向加速度) * 0.02 - (腿.是左 ? -横向过载 : 横向过载) * 0.03) * 0.02));
      const 地面高 = 是否腾空 ? 0 : 获取局部地面高度(目标X, 目标Z, 环境);
      const 目标Y = 地面高 + 0.042 + 抬高Y + 荷载缓冲;

      // 4) 解析二连杆 IK 求解肩偏航、肩抬角、膝弯角（绝不拉长任何一根小腿骨）
      const dx = 目标X - 腿.根.position.x;
      const dy = 腿.根.position.y - 目标Y;
      const dz = 目标Z - 腿.根.position.z;
      const 水平距 = Math.max(0.08, Math.hypot(dx, dz));
      const 根偏航 = Math.atan2(-dz, dx); // +X 轴旋转到 (dx, dz) 方向
      腿.髋摆.rotation.set(0, 根偏航, 0);

      const effL1 = L1 * 拉长倍;
      const effL2 = L2 * 拉长倍;
      const effMax = effL1 + effL2 - 0.018;
      const D = Math.max(0.18, Math.min(effMax, Math.hypot(水平距, dy)));
      const 基俯角 = Math.atan2(dy, 水平距);
      const cosA = Math.max(-0.99, Math.min(0.99, (effL1 * effL1 + D * D - effL2 * effL2) / (2 * effL1 * D)));
      const 抬肩角 = Math.acos(cosA) - 基俯角; // >0 表示大腿斜向上拱起
      const cosB = Math.max(-0.99, Math.min(0.99, (effL1 * effL1 + effL2 * effL2 - D * D) / (2 * effL1 * effL2)));
      const 膝折角 = -(Math.PI - Math.acos(cosB)); // <0 表示小腿从大腿末端向下折弯踩地

      腿.大腿枢.rotation.set(0, 0, 抬肩角);
      腿.肘枢.rotation.set(0, 0, 膝折角);
      // 踝关节回补小腿倾角保持水平，侧踹时让脚掌斜向外踢开
      腿.踝枢.rotation.set(0, 0, -(抬肩角 + 膝折角));
      if (脚掌斜侧角Z !== 0) {
        腿.脚掌.rotation.order = 'ZXY';
        腿.脚掌.rotation.set(-趾俯仰, -根偏航, 脚掌斜侧角Z);
      } else {
        腿.脚掌.rotation.order = 'YXZ';
        腿.脚掌.rotation.set(-趾俯仰, -根偏航, 0);
      }
    });

    // -----------------------------------------
    // 3. 氨气加速从箱内飘出并随机四散的柔软3D纸张（速度越快撒得越多越狂野！）
    // -----------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.箱体组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _纸张逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数).normalize(); // 世界空间纸箱后方向
    _临时向量3.set(1, 0, 0).applyQuaternion(_临时模型四元数).normalize();  // 世界空间纸箱右方向

    this.箱体组.getWorldQuaternion(_临时四元数);
    _纸箱上方向.set(0, 1, 0).applyQuaternion(_临时四元数).normalize(); // 世界空间纸箱开口正上方方向

    this.模型组.getWorldPosition(_箱体当前世界位);
    if (this.有上帧世界位 && dt > 0) {
      _箱体实时世界速.subVectors(_箱体当前世界位, this.上帧世界位);
      if (_箱体实时世界速.lengthSq() < 36) {
        _箱体实时世界速.divideScalar(dt);
      } else {
        _箱体实时世界速.set(0, 0, 0);
      }
    } else {
      _箱体实时世界速.set(0, 0, 0);
      this.有上帧世界位 = true;
    }
    this.上帧世界位.copy(_箱体当前世界位);

    if (加速中 || 是冲线) {
      const 速度参考 = Math.max(8, 有效速 > 0.8 ? 有效速 : 是大喷 || 是冲线 ? 55 : 是双喷 ? 36 : 20);
      const 档倍 = 是大喷 || 是冲线 ? 1.5 : 是双喷 ? 1.15 : 0.8;
      const 纸张频 = (12 + Math.min(62, Math.pow(速度参考 / 10, 1.15) * 9.0)) * 档倍;
      this.撒纸采样计时 += dt * 纸张频;
      const 发射数 = Math.min(12, Math.floor(this.撒纸采样计时));
      this.撒纸采样计时 -= Math.floor(this.撒纸采样计时);
      if (发射数 > 0) {
        this.发射散落纸张(发射数, _临时向量2, _临时向量3, _纸箱上方向, _箱体实时世界速, 速度参考, 是大喷 || 是冲线);
      }
    } else {
      this.撒纸采样计时 = 0;
    }

    // 实时柔风波浪更新 8 套空中纸张网格顶点，让纸页像真纸一样边飞边弯卷扑扇
    let 有飘飞纸 = false;
    for (let i = 0; i < this.散落纸张池.length; i++) {
      if (this.散落纸张池[i].存活时间 < this.散落纸张池[i].寿命) {
        有飘飞纸 = true;
        break;
      }
    }
    if (有飘飞纸) {
      for (let t = 0; t < this.飘飞纸膜组.length; t++) {
        const 模 = this.飘飞纸膜组[t];
        const pos = 模.几.attributes.position as THREE.BufferAttribute;
        const 原 = 模.原XY;
        const 相基 = 时间 * (14 + t * 1.5) + t * 1.13;
        for (let v = 0; v < pos.count; v++) {
          const px = 原[v * 2];
          const py = 原[v * 2 + 1];
          const 长波 = Math.sin(py * 11.5 - 相基) * 0.055;
          const 宽卷 = Math.cos(px * 13.0 + 相基 * 0.82) * 0.036;
          const 折角 = px * py * 5.2 * Math.sin(相基 * 0.68);
          pos.setZ(v, 长波 + 宽卷 + 折角);
        }
        pos.needsUpdate = true;
        模.几.computeVertexNormals();
      }
    }

    const 空气阻衰减 = Math.exp(-2.6 * dt);
    const 旋转阻衰减 = Math.exp(-2.8 * dt);
    const 地面滑衰减 = Math.exp(-7.5 * dt);

    for (let i = 0; i < this.散落纸张池.length; i++) {
      const p = this.散落纸张池[i];
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        if (!p.落地) {
          // 薄纸强空气阻力快速减掉冲刺惯性，再进入轻飘慢速滑翔与风颤打漂阶段
          p.世界速度.x *= 空气阻衰减;
          p.世界速度.z *= 空气阻衰减;

          const 终端落速 = -1.35 - Math.abs(Math.sin(p.风颤相)) * 0.45;
          p.世界速度.y = Math.max(终端落速, p.世界速度.y - 7.8 * dt);

          // 升力脉动 + 倾斜面迎风侧滑（像真纸片一样左右荡着 Z 字飘落）
          const 升力扰 = Math.sin(p.存活时间 * 8.4 + p.风颤相 * 1.7) * 4.4;
          p.世界速度.y += 升力扰 * dt;

          const 滑翔力X = Math.sin(p.翻滚角.z) * 5.6 + p.风向X * 0.45 + Math.sin(p.存活时间 * 6.8 + p.风颤相) * 2.8;
          const 滑翔力Z = Math.sin(p.翻滚角.x) * 5.6 + p.风向Z * 0.45 + Math.cos(p.存活时间 * 6.2 + p.风颤相 * 1.3) * 2.8;
          p.世界坐标.addScaledVector(p.世界速度, dt);
          p.世界坐标.x += 滑翔力X * dt;
          p.世界坐标.z += 滑翔力Z * dt;

          // 空气阻尼旋转 + 气动力矩摆荡，彻底去掉硬邦邦死板等速旋转
          p.翻滚速.multiplyScalar(旋转阻衰减);
          p.翻滚速.x += Math.sin(p.存活时间 * 9.2 + p.风颤相) * 20 * dt;
          p.翻滚速.y += Math.cos(p.存活时间 * 5.8 + p.风颤相 * 1.6) * 10 * dt;
          p.翻滚速.z += Math.cos(p.存活时间 * 8.7 - p.风颤相) * 22 * dt;

          p.翻滚角.x += p.翻滚速.x * dt;
          p.翻滚角.y += p.翻滚速.y * dt;
          p.翻滚角.z += p.翻滚速.z * dt;

          // 本地化检查地面高度（先暂存本地XYZ再采样，避免被公共_临时向量覆写）
          _临时向量.copy(p.世界坐标);
          this.模型组.worldToLocal(_临时向量);
          const 纸本地X = _临时向量.x;
          const 纸本地Y = _临时向量.y;
          const 纸本地Z = _临时向量.z;
          const 面高 = 获取局部地面高度(纸本地X, 纸本地Z, 环境) + 0.032;
          if (纸本地Y <= 面高) {
            _临时向量.set(纸本地X, 面高, 纸本地Z);
            this.模型组.localToWorld(_临时向量);
            p.世界坐标.copy(_临时向量);
            p.落地 = true;
            p.世界速度.y = 0;
            p.世界速度.x *= 0.35;
            p.世界速度.z *= 0.35;
            p.mesh.geometry = this.落地纸膜组[p.膜号 % 2];
          }
        } else {
          // 落地后随地面摩擦快速滑停，姿态柔顺贴平地面（不硬卡死）
          p.世界速度.x *= 地面滑衰减;
          p.世界速度.z *= 地面滑衰减;
          p.世界坐标.x += p.世界速度.x * dt;
          p.世界坐标.z += p.世界速度.z * dt;

          const 目标仰 = Math.round(p.翻滚角.x / (Math.PI * 2)) * Math.PI * 2 + Math.PI / 2;
          const 目标侧 = Math.round(p.翻滚角.z / (Math.PI * 2)) * Math.PI * 2;
          const 贴平率 = Math.min(1, dt * 16);
          p.翻滚角.x += (目标仰 - p.翻滚角.x) * 贴平率;
          p.翻滚角.z += (目标侧 - p.翻滚角.z) * 贴平率;
        }

        _临时向量.copy(p.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        p.mesh.visible = true;
        p.mesh.position.copy(_临时向量);
        p.mesh.quaternion.copy(_纸张逆四元数);
        p.mesh.rotateX(p.翻滚角.x);
        p.mesh.rotateY(p.翻滚角.y);
        p.mesh.rotateZ(p.翻滚角.z);

        const 进 = p.存活时间 / p.寿命;
        p.材质.opacity = 进 > 0.72 ? Math.max(0, (1 - 进) / 0.28) : 1.0;
      } else {
        p.mesh.visible = false;
      }
    }

    // -----------------------------------------
    // 4. 踩地步足黄色光印残影消散与采样
    // -----------------------------------------
    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 渐隐 = 1.0 - g.存活时间 / g.寿命;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * 0.45;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 速度 > 12 || 加速中 || 是冲线;
    if (高速) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 0.045) {
        this.残影采样计时 = 0;
        const 选脚 = this.步足群[Math.floor(时间 * 24) % this.步足群.length];
        if (选脚 && 选脚.脚掌) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          选脚.脚掌.getWorldPosition(_临时向量);
          this.模型组.worldToLocal(_临时向量);
          _临时向量.y = Math.max(0.015, _临时向量.y);

          可用.mesh.position.copy(_临时向量);
          可用.存活时间 = 0;
          可用.寿命 = 0.26;
          可用.mesh.visible = true;
        }
      }
    }
  }
}

// ------------------------------------------
// 4. 葱仔仔精雕重制版 (站立弯翘滑板鲜白胖葱 + 超级高耸中空绿葱叶发束 + 红胶带特价菜牌 + 萌系豆豆眼 + 翠绿向后拖尾残影)
// ------------------------------------------
export class 葱仔仔模型 extends 基类模型 {
  private 滑板组: THREE.Group = new THREE.Group();
  private 前桥枢: THREE.Group = new THREE.Group();
  private 后桥枢: THREE.Group = new THREE.Group();
  private 滚轮列表: THREE.Mesh[] = [];
  private 滚轮角 = 0;

  private 葱身: THREE.Group = new THREE.Group();
  private 左腿枢: THREE.Group = new THREE.Group();
  private 右腿枢: THREE.Group = new THREE.Group();
  private 左臂枢: THREE.Group = new THREE.Group();
  private 右臂枢: THREE.Group = new THREE.Group();

  private 眉左: THREE.Mesh | null = null;
  private 眉右: THREE.Mesh | null = null;
  private 左眼组: THREE.Group = new THREE.Group();
  private 右眼组: THREE.Group = new THREE.Group();
  private 菜牌: THREE.Group | null = null;
  private 叶发根: THREE.Group = new THREE.Group();
  private 尾叶群: {
    基组: THREE.Group;
    中节: THREE.Group;
    梢节: THREE.Group;
    基准XRot: number;
    基准ZRot: number;
    偏Y: number;
    相位: number;
  }[] = [];

  private 残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    生成缩放: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('scallion', '葱仔仔', '');
    this.参数 = { 葱粗细: 0.42, 葱叶高度: 1.85 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '葱粗细', 名称: '大葱粗度', 类型: '数字', 最小值: 0.30, 最大值: 0.60, 步长: 0.04, 默认值: 0.42 },
      { 键: '葱叶高度', 名称: '葱绿高度', 类型: '数字', 最小值: 1.2, 最大值: 2.8, 步长: 0.1, 默认值: 1.85 },
    ];
  }

  构建() {
    this.滑板组 = new THREE.Group();
    this.模型组.add(this.滑板组);
    this.葱身 = new THREE.Group();
    this.葱身.position.set(0, 0.285, 0.02);
    this.滑板组.add(this.葱身);

    const 粗 = Number(this.参数.葱粗细) || 0.42;

    const 大葱材质 = new THREE.MeshStandardMaterial({
      map: 获取大葱纹理(),
      roughness: 0.38,
      metalness: 0.02,
    });
    const 葱叶材质 = new THREE.MeshStandardMaterial({
      map: 获取葱叶纹理(),
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const 葱心深绿 = 粗糙着色(0x0f3b14);
    const 短肢白 = 粗糙着色(0xf2f6e6);
    const 根须褐 = 粗糙着色(0x8c7048);
    const 红胶带材 = 光滑着色(0xe53935);
    const 黑砂纸材 = new THREE.MeshStandardMaterial({
      map: 获取砂纸纹理(),
      roughness: 0.94,
      metalness: 0.04,
    });
    const 枫木板材 = new THREE.MeshStandardMaterial({
      color: 0xc27d42,
      roughness: 0.56,
      metalness: 0.04,
    });
    const 板底彩条 = 光滑着色(0x16a34a);
    const 铝桥材 = 金属着色(0xcbd5e1);
    const 滑板轮绿 = 光滑着色(0x84cc16);
    const 轮毂银 = 金属着色(0xe2e8f0);
    const 鞋红材 = 粗糙着色(0xdc2626);
    const 鞋底白 = 粗糙着色(0xf8fafc);

    // -----------------------------------------
    // 1. 真正立体的翘头漂移滑板（弯翘枫木板面 + 黑砂纸防滑垫 + 双金属转向桥 + 四颗滚轮）
    // -----------------------------------------
    const 轮半 = 0.135;
    const 桥中心Y = 轮半;
    const 板底Y = 0.245;

    // 弯翘一体板面几何（中段平踏板 + 前后翘头翘尾）
    const 板几何 = new THREE.BoxGeometry(0.76, 0.044, 2.08, 4, 1, 24);
    const 板pos = 板几何.attributes.position;
    for (let i = 0; i < 板pos.count; i++) {
      const x = 板pos.getX(i);
      const y = 板pos.getY(i);
      const z = 板pos.getZ(i);
      const az = Math.abs(z);
      // 滑板两端缩圆翘起
      const 宽缩 = az > 0.68 ? Math.sqrt(Math.max(0.06, 1.0 - Math.pow((az - 0.68) / 0.37, 2))) : 1.0;
      const 翘起Y = az > 0.54 ? Math.pow((az - 0.54) / 0.50, 1.45) * 0.185 : 0;
      const 脚窝弧 = Math.pow(Math.abs(x) / 0.38, 2) * 0.014;
      板pos.setXYZ(i, x * 宽缩, y + 翘起Y + 脚窝弧, z);
    }
    板几何.computeVertexNormals();
    const 木板底 = new THREE.Mesh(板几何, 枫木板材);
    木板底.position.y = 板底Y;
    木板底.castShadow = true;
    木板底.receiveShadow = true;
    this.滑板组.add(木板底);

    // 贴合在木板顶面的防滑黑砂纸（带手绘黄色前进箭头）
    const 砂纸几 = new THREE.BoxGeometry(0.71, 0.012, 1.98, 4, 1, 24);
    const 砂pos = 砂纸几.attributes.position;
    for (let i = 0; i < 砂pos.count; i++) {
      const x = 砂pos.getX(i);
      const y = 砂pos.getY(i);
      const z = 砂pos.getZ(i);
      const az = Math.abs(z);
      const 宽缩 = az > 0.66 ? Math.sqrt(Math.max(0.06, 1.0 - Math.pow((az - 0.66) / 0.34, 2))) : 1.0;
      const 翘起Y = az > 0.54 ? Math.pow((az - 0.54) / 0.50, 1.45) * 0.185 : 0;
      const 脚窝弧 = Math.pow(Math.abs(x) / 0.355, 2) * 0.014;
      砂pos.setXYZ(i, x * 宽缩, y + 翘起Y + 脚窝弧, z);
    }
    砂纸几.computeVertexNormals();
    const 砂纸盖 = new THREE.Mesh(砂纸几, 黑砂纸材);
    砂纸盖.position.y = 板底Y + 0.024;
    砂纸盖.receiveShadow = true;
    this.滑板组.add(砂纸盖);

    // 板底绿色荧光条纹与底面特价菜标
    const 底彩纹 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 1.12), 板底彩条);
    底彩纹.position.set(0, 板底Y - 0.022, 0);
    this.滑板组.add(底彩纹);

    // 前后转向金属桥与 4 颗实心滑板轮
    this.滚轮列表 = [];
    this.漂移触点组 = [];
    const 建滑板桥与轮 = (z轴: number, 是前桥: boolean) => {
      const 桥枢 = new THREE.Group();
      桥枢.position.set(0, 桥中心Y, z轴);
      this.滑板组.add(桥枢);

      const 底座 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.24), 铝桥材);
      底座.position.y = 0.095;
      const 减震柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.095, 8), 红胶带材);
      减震柱.position.y = 0.045;
      const 轮轴杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.80, 8), 铝桥材);
      轮轴杆.rotation.z = Math.PI / 2;
      桥枢.add(底座, 减震柱, 轮轴杆);

      for (const sx of [-1, 1]) {
        const 轮 = new THREE.Mesh(new THREE.CylinderGeometry(轮半, 轮半, 0.115, 16), 滑板轮绿);
        轮.rotation.z = Math.PI / 2;
        轮.position.set(sx * 0.39, 0, 0);
        轮.castShadow = true;

        const 轴承盖 = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.122, 10), 轮毂银);
        轮.add(轴承盖);
        桥枢.add(轮);
        this.滚轮列表.push(轮);

        const 触点 = new THREE.Object3D();
        触点.position.set(sx * 0.39, -轮半, 0);
        桥枢.add(触点);
        this.漂移触点组.push({
          键后缀: 'scallion-w-' + (是前桥 ? 'f' : 'r') + (sx > 0 ? 'l' : 'r'),
          挂点: 触点,
          贴地: true,
          宽: 0.14,
          轨色: [0.22, 0.56, 0.18],
          烟色: [0.78, 0.96, 0.62],
          烟起大: 0.95,
          烟终大: 2.8,
          烟频: 30,
          烟浓: 0.38,
          有火花: false,
          世界坐标: new THREE.Vector3(),
        });
      }
      return 桥枢;
    };
    this.前桥枢 = 建滑板桥与轮(0.52, true);
    this.后桥枢 = 建滑板桥与轮(-0.52, false);

    // -----------------------------------------
    // 2. 站立滑板短腿 + 竖直“葱白既是脑袋也是身体”主体 + 红胶带菜牌
    // -----------------------------------------
    const 建滑板短腿 = (脚X: number, 脚Z: number, 站位角: number) => {
      const 枢 = new THREE.Group();
      枢.position.set(脚X, 0.25, 脚Z);
      枢.rotation.y = 站位角;

      const 腿柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.13, 6, 8), 短肢白);
      腿柱.position.y = -0.10;
      腿柱.castShadow = true;
      枢.add(腿柱);

      const 小滑板鞋 = new THREE.Group();
      小滑板鞋.position.set(0, -0.22, 0.03);
      const 鞋底 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.27), 鞋底白);
      鞋底.position.y = 0.022;
      const 鞋面 = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.075, 0.23), 鞋红材);
      鞋面.position.set(0, 0.068, -0.01);
      小滑板鞋.add(鞋底, 鞋面);
      枢.add(小滑板鞋);

      this.葱身.add(枢);
      return 枢;
    };
    this.左腿枢 = 建滑板短腿(0.12, 0.24, -0.28);
    this.右腿枢 = 建滑板短腿(-0.12, -0.24, 0.22);

    // 竖直饱满大葱身躯与脑袋一体（底端为白胖葱头，顶部自然收束到 0.90*粗 无缝接出大根葱绿主茎）
    const 葱身底Y = 0.20;
    const 葱身高 = 1.18;
    const 轮廓点: THREE.Vector2[] = [];
    const 采样数 = 26;
    for (let i = 0; i <= 采样数; i++) {
      const s = i / 采样数; // 0 = 底部白葱头, 1 = 顶部葱绿主茎接缝(y=1.38, r=0.90*粗)
      const y = 葱身底Y + s * 葱身高;
      let r = 粗;
      if (s < 0.10) {
        const u = 1.0 - s / 0.10;
        r = 粗 * 1.16 * Math.sqrt(Math.max(0.02, 1.0 - u * u * 0.90));
      } else if (s < 0.42) {
        r = 粗 * (1.16 - Math.sin(((s - 0.10) / 0.32) * (Math.PI * 0.5)) * 0.18);
      } else if (s < 0.80) {
        r = 粗 * (0.98 - ((s - 0.42) / 0.38) * 0.08);
      } else {
        r = 粗 * 0.90;
      }
      轮廓点.push(new THREE.Vector2(r, y));
    }
    const 葱体几何 = new THREE.LatheGeometry(轮廓点, 24);
    // 翻转 UV.v 使 CanvasTexture 的 y=0(葱白)贴到底部葱头、y=512(葱绿 #2f9638)严丝合缝贴到顶部(y=1.38)
    const 葱uv = 葱体几何.attributes.uv;
    for (let i = 0; i < 葱uv.count; i++) {
      葱uv.setY(i, 1.0 - 葱uv.getY(i));
    }
    葱uv.needsUpdate = true;
    葱体几何.computeVertexNormals();
    const 葱体网格 = new THREE.Mesh(葱体几何, 大葱材质);
    葱体网格.castShadow = true;
    this.葱身.add(葱体网格);

    // 绑在葱白肚子上的红胶带与侧面飘飞“鲜葱特价”小菜牌
    const 红腰带 = new THREE.Mesh(new THREE.CylinderGeometry(粗 * 1.12, 粗 * 1.15, 0.095, 22, 1, true), 红胶带材);
    红腰带.position.set(0, 0.46, 0);
    this.葱身.add(红腰带);

    this.菜牌 = new THREE.Group();
    this.菜牌.position.set(粗 * 1.16, 0.48, -0.04);
    const 挂绳 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), 根须褐);
    挂绳.position.set(0.06, -0.04, 0);
    挂绳.rotation.z = 0.72;
    const 牌面 = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.22, 0.022),
      new THREE.MeshStandardMaterial({ map: 获取菜牌纹理(), roughness: 0.48 })
    );
    牌面.position.set(0.24, -0.10, -0.02);
    牌面.rotation.y = Math.PI * 0.28;
    this.菜牌.add(挂绳, 牌面);
    this.葱身.add(this.菜牌);

    // -----------------------------------------
    // 3. 葱白上位萌系豆豆眼 + 粗绿眉 + 粉腮（无嘴无下须）
    // -----------------------------------------
    const 黑豆眼材 = new THREE.MeshPhysicalMaterial({
      color: 0x0b0c10,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const 高光白材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 眉材 = 粗糙着色(0x15803d);
    const 腮红材 = 光滑着色(0xff8fa3);

    this.左眼组 = new THREE.Group();
    this.右眼组 = new THREE.Group();
    for (const sx of [-1, 1]) {
      const 眼组 = sx > 0 ? this.左眼组 : this.右眼组;
      眼组.position.set(sx * (粗 * 0.44), 0.96, 粗 * 0.88);
      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), 黑豆眼材);
      豆眼.scale.set(0.88, 1.32, 0.62);
      const 亮斑 = new THREE.Mesh(new THREE.SphereGeometry(0.021, 6, 6), 高光白材);
      亮斑.position.set(0.019, 0.036, 0.032);
      眼组.add(豆眼, 亮斑);
      this.葱身.add(眼组);

      const 眉 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), 眉材);
      眉.position.set(sx * (粗 * 0.46), 1.09, 粗 * 0.90);
      眉.rotation.z = -sx * 0.20;
      this.葱身.add(眉);
      if (sx > 0) this.眉左 = 眉;
      else this.眉右 = 眉;

      const 腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), 腮红材);
      腮红.scale.set(1.28, 0.70, 0.35);
      腮红.position.set(sx * (粗 * 0.66), 0.82, 粗 * 0.82);
      this.葱身.add(腮红);
    }

    // -----------------------------------------
    // 5. 短小滑板平衡手（四肢短小）
    // -----------------------------------------
    const 建短臂 = (符号: number) => {
      const 臂枢 = new THREE.Group();
      臂枢.position.set(符号 * (粗 * 0.92), 0.80, 0.02);
      const 臂 = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.18, 6, 8), 短肢白);
      臂.rotation.z = -符号 * (Math.PI / 2 - 0.18);
      臂.position.set(符号 * 0.12, -0.02, 0);
      臂.castShadow = true;
      const 小爪球 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), 短肢白);
      小爪球.position.set(符号 * 0.25, -0.04, 0.02);
      臂枢.add(臂, 小爪球);
      this.葱身.add(臂枢);
      return 臂枢;
    };
    this.左臂枢 = 建短臂(1);
    this.右臂枢 = 建短臂(-1);

    // -----------------------------------------
    // 5. 原版大根无缝衔接葱绿主茎 + 超高粗壮绿葱叶束（从 0.90*粗 葱白顶无台阶平滑长出！）
    // -----------------------------------------
    this.叶发根 = new THREE.Group();
    this.叶发根.position.set(0, 1.38, 0);
    this.葱身.add(this.叶发根);

    const 叶高倍率 = Number(this.参数.葱叶高度) || 1.85;
    const 茎干高 = 0.62 * 叶高倍率;
    const 茎轮廓: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const s = i / 14;
      const y = -0.04 + s * (茎干高 + 0.04);
      // 底部严格对准 0.90*粗，微收束后厚实撑开分叉出大葱叶束
      const r = 粗 * (0.90 - Math.sin(s * Math.PI * 0.5) * 0.16);
      茎轮廓.push(new THREE.Vector2(r, y));
    }
    const 葱茎几何 = new THREE.LatheGeometry(茎轮廓, 24);
    葱茎几何.computeVertexNormals();
    const 葱茎主干 = new THREE.Mesh(葱茎几何, 葱叶材质);
    葱茎主干.castShadow = true;
    this.叶发根.add(葱茎主干);

    // 关节球窝封住弯曲时的接缝：无论喷气后仰还是攻击甩鞭，根部永远严丝合缝！
    const 关节球 = new THREE.Mesh(new THREE.SphereGeometry(粗 * 0.895, 20, 14), 粗糙着色(0x2f9638));
    关节球.scale.set(1.0, 0.55, 1.0);
    关节球.position.y = -0.01;
    this.叶发根.add(关节球);

    this.尾叶群 = [];
    const 建头顶葱叶 = (
      偏X: number,
      偏Z: number,
      起始半径: number,
      基Z倾: number,
      基X倾: number,
      偏Y: number,
      总长倍: number,
      有折尖: boolean,
      相位: number
    ) => {
      const 基组 = new THREE.Group();
      基组.position.set(偏X, 茎干高 * 0.62, 偏Z);
      基组.rotation.set(基X倾, 偏Y, 基Z倾);
      this.叶发根.add(基组);

      const 叶长基 = 总长倍 * 叶高倍率;
      const h1 = 0.50 * 叶长基;
      const 段1 = new THREE.Mesh(new THREE.CylinderGeometry(起始半径 * 0.84, 起始半径, h1, 12), 葱叶材质);
      段1.position.y = h1 * 0.5;
      段1.castShadow = true;
      基组.add(段1);

      const 中节 = new THREE.Group();
      中节.position.y = h1;
      中节.rotation.set(基X倾 * 0.32, 0, 基Z倾 * 0.32);
      基组.add(中节);

      const h2 = 0.46 * 叶长基;
      const 段2 = new THREE.Mesh(new THREE.CylinderGeometry(起始半径 * 0.60, 起始半径 * 0.84, h2, 12), 葱叶材质);
      段2.position.y = h2 * 0.5;
      段2.castShadow = true;
      中节.add(段2);

      const 梢节 = new THREE.Group();
      梢节.position.y = h2;
      梢节.rotation.set(有折尖 ? -0.64 : 基X倾 * 0.25, 0, 有折尖 ? 0.26 : 基Z倾 * 0.22);
      中节.add(梢节);

      if (有折尖) {
        const 折痕环 = new THREE.Mesh(new THREE.TorusGeometry(起始半径 * 0.58, 0.022, 6, 12), 粗糙着色(0x84cc16));
        折痕环.rotation.x = Math.PI / 2;
        梢节.add(折痕环);
      }

      const h3 = 0.40 * 叶长基;
      const 段3 = new THREE.Mesh(new THREE.ConeGeometry(起始半径 * 0.60, h3, 12), 葱叶材质);
      段3.position.y = h3 * 0.5;
      段3.castShadow = true;
      const 葱心帽 = new THREE.Mesh(new THREE.SphereGeometry(起始半径 * 0.16, 6, 6), 葱心深绿);
      葱心帽.position.y = h3;
      梢节.add(段3, 葱心帽);

      this.尾叶群.push({ 基组, 中节, 梢节, 基准XRot: 基X倾, 基准ZRot: 基Z倾, 偏Y, 相位 });
    };

    建头顶葱叶(0, 0, 粗 * 0.54, 0.0, -0.02, 0, 1.12, false, 0.0);
    建头顶葱叶(0.08, 0.02, 粗 * 0.44, -0.10, -0.03, 0.15, 1.00, false, 1.1);
    建头顶葱叶(-0.08, 0.02, 粗 * 0.44, 0.10, -0.03, -0.15, 0.98, false, 2.2);
    建头顶葱叶(0.05, -0.06, 粗 * 0.40, -0.08, -0.07, -0.25, 0.92, false, 3.3);
    建头顶葱叶(-0.06, -0.05, 粗 * 0.40, 0.08, -0.06, 0.25, 0.95, true, 4.4);
    建头顶葱叶(0.0, 0.07, 粗 * 0.38, 0.01, 0.05, 0, 0.88, false, 5.5);

    // -----------------------------------------
    // 6. 站在滑板上的超高亮绿葱仔仔残影队列
    // -----------------------------------------
    const 影板几 = new THREE.BoxGeometry(0.76, 0.05, 2.02);
    const 影身几 = new THREE.CylinderGeometry(粗 * 0.88, 粗 * 1.15, 1.25, 10);
    const 影叶高 = 1.55 * 叶高倍率;
    const 影叶几 = new THREE.ConeGeometry(粗 * 0.65, 影叶高, 8);
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影板 = new THREE.Mesh(影板几, 材);
      影板.position.y = 0.25;
      const 影身 = new THREE.Mesh(影身几, 材);
      影身.position.set(0, 1.04, 0.02);
      残影组.add(影板, 影身);
      for (const [lx, rz] of [
        [0, 0],
        [-0.18, 0.14],
        [0.18, -0.14],
      ]) {
        const 影叶 = new THREE.Mesh(影叶几, 材);
        影叶.position.set(lx, 1.62 + 影叶高 * 0.46, 0);
        影叶.rotation.z = rz;
        残影组.add(影叶);
      }
      残影组.visible = false;
      this.模型组.add(残影组);
      this.残影队列.push({
        mesh: 残影组,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        生成缩放: new THREE.Vector3(1, 1, 1),
        初始透明度: 0.34,
        存活时间: 999,
        寿命: 0.24,
      });
    }

    // -----------------------------------------
    // 8. 滑板尾端翘起处双喷口挂点
    // -----------------------------------------
    this.尾气挂点组 = [];
    for (const sx of [-0.20, 0.20]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.38, -1.04);
      this.滑板组.add(喷口);
      this.尾气挂点组.push(喷口);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const 粗 = Number(this.参数.葱粗细) || 0.42;

    this.滑板组.position.set(0, 0, 0);
    this.滑板组.rotation.set(0, 0, 0);
    this.滑板组.scale.set(1, 1, 1);
    this.葱身.position.set(0, 0.285, 0.02);
    this.葱身.rotation.set(0, 0, 0);
    this.葱身.scale.set(1, 1, 1);
    this.叶发根.rotation.set(0, 0, 0);
    this.叶发根.scale.set(1, 1, 1);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是冲线 = this.当前动作 === '冲线';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左捣 = this.当前动作 === '向左捣乱';
    const 是右捣 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左捣 || 是右捣;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    if (this.当前动作 !== '起步抖动') {
      this.动作计时 += dt;
    }
    const 捣相01 = 环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (捣相01 < 0.24) {
        攻蓄力 = Math.sin((捣相01 / 0.24) * Math.PI);
      } else if (捣相01 < 0.72) {
        攻出击 = Math.sin(((捣相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (捣相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0x22c55e, 0xbef264, 2.35, 2.05, 0.04);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || this.当前动作 === '冲线');
    const 有效速 = 展示台跑 ? Math.max(24, 惯性态.有效速度) : 惯性态.有效速度;
    const 喷吹度 = Math.min(1.25, (是大喷 ? 1.0 : 是双喷 ? 0.74 : 是小喷 ? 0.50 : 0) + Math.min(0.45, 有效速 / 58));

    // 轮子滚动与前后桥转向压弯
    if (this.当前动作 !== '急刹车' && this.当前动作 !== '打晕晃头') {
      this.滚轮角 += dt * (Math.max(0, 有效速) / 0.135) * (加速中 ? 1.35 : 1.0);
    }
    for (const 轮 of this.滚轮列表) {
      轮.rotation.x = this.滚轮角;
    }
    const 转向桥偏 = 侧偏 * 0.34;
    this.前桥枢.rotation.y = 转向桥偏;
    this.后桥枢.rotation.y = -转向桥偏 * 0.55;

    // 1. 活豆豆眼、眉毛与特价菜牌摆动（无嘴无下须）
    if (this.眉左 && this.眉右) {
      const 怒角 = 重创.激活 ? -0.65 : 加速中 || 是攻击 ? 0.48 : this.当前动作 === '急刹车' ? -0.36 : 0.20;
      this.眉左.rotation.z = -怒角;
      this.眉右.rotation.z = 怒角;
    }
    const 瞄X = 侧偏 * 0.032 + 攻向 * (攻出击 * 0.05 - 攻蓄力 * 0.03);
    const 颤Y = 加速中 ? Math.sin(时间 * 42) * 0.014 : 重创.激活 ? 重创.震波 * 0.04 : 0;
    const 豆缩 = 重创.激活 ? 1.38 : 加速中 ? 1.18 : 1.0;
    this.左眼组.position.set(粗 * 0.44 + 瞄X, 0.96 + 颤Y, 粗 * 0.88);
    this.右眼组.position.set(-粗 * 0.44 + 瞄X, 0.96 - 颤Y, 粗 * 0.88);
    this.左眼组.scale.set(重创.激活 ? 1.25 : 1, 豆缩, 1);
    this.右眼组.scale.set(重创.激活 ? 0.78 : 1, 豆缩 * (重创.激活 ? 1.18 : 1), 1);

    if (this.菜牌) {
      this.菜牌.rotation.z = Math.sin(时间 * (8 + 有效速 * 0.5)) * 0.28 + 侧偏 * 0.32 - 离心 * 0.48 - 震 * 0.25 + (重创.激活 ? 重创.包络 * 2.4 : 0);
      this.菜牌.rotation.x = -0.12 - Math.min(0.55, 有效速 * 0.012);
    }

    // 3. 滑板动作姿态 + 大葱立身雕刻压弯漂移动画
    const 漂角 = 环境?.漂移侧滑角 || 0;
    const 演示漂 = !环境 && this.当前动作 === '拐弯歪身子' ? 侧偏 * 0.45 : 0;
    const 总漂 = Math.abs(漂角) > 0.06 ? 漂角 : 演示漂;
    const 悬空高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 1.02) + Math.sin(时间 * 5.0) * 0.14 : 0;

    if (this.当前动作 === '起步抖动') {
      const 热身 = (this.动作计时 += dt) % 3.0;
      if (热身 < 1.0) {
        // 用单脚踩翘滑板尾抖动热身
        this.滑板组.rotation.x = 0.14 + Math.sin(时间 * 12) * 0.06;
        this.葱身.rotation.y = Math.sin(时间 * 5.5) * 0.22;
      } else if (热身 < 2.0) {
        this.滑板组.position.y = Math.abs(Math.sin(时间 * 16)) * 0.07;
        this.滑板组.rotation.z = Math.sin(时间 * 16) * 0.12;
      } else {
        this.葱身.scale.set(1.08, 0.86, 1.08);
        this.滑板组.rotation.x = 0.06;
      }
    } else if (是复位) {
      // 滑板与大葱一起带着抛物线飞回跑道中间并翻板360度稳稳踩实落地
      const 位 = 复相;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          this.滑板组.position.x = -1.75 * (1 - e);
          this.滑板组.position.y = Math.sin(p * Math.PI) * 1.75 + 0.12;
        }
        this.滑板组.rotation.z = Math.PI * 2 * (1 - p);
        this.滑板组.rotation.x = 0.30 * (1 - p);
        this.滑板组.rotation.y = (1 - e) * 0.5;
      } else if (位 < 0.86) {
        const p = (位 - 0.68) / 0.18;
        this.滑板组.position.y = Math.sin(p * Math.PI) * 0.26;
        this.葱身.scale.set(1 + Math.sin(p * Math.PI) * 0.18, 1 - Math.sin(p * Math.PI) * 0.18, 1 + Math.sin(p * Math.PI) * 0.12);
      } else {
        const r = Math.sin(((位 - 0.86) / 0.14) * Math.PI);
        this.葱身.scale.set(1 + r * 0.08, 1 - r * 0.08, 1 + r * 0.06);
      }
    } else if (是飞天) {
      this.滑板组.position.y = 悬空高;
      this.滑板组.rotation.x = -0.14 + Math.sin(时间 * 4.5) * 0.09;
      this.滑板组.rotation.z = Math.sin(时间 * 3.8) * 0.16;
      this.葱身.rotation.z = -Math.sin(时间 * 3.8) * 0.10;
    } else if (是攻击) {
      // 捣乱：整板横滑重心下压，葱身猛扭并朝攻向甩头狂抽葱叶！
      this.滑板组.position.x = -攻向 * 攻蓄力 * 0.24 + 攻向 * 攻出击 * 0.68;
      this.滑板组.position.y = 攻出击 * 0.14;
      this.滑板组.rotation.z = 攻向 * 攻蓄力 * 0.20 - 攻向 * 攻出击 * 0.36;
      this.滑板组.rotation.y = -攻向 * 攻蓄力 * 0.22 + 攻向 * 攻出击 * 0.42;
      this.葱身.rotation.z = 攻向 * 攻蓄力 * 0.28 - 攻向 * 攻出击 * 0.38;
    } else if (this.当前动作 === '打晕晃头' || this.当前动作 === '撞车震飞') {
      this.滑板组.rotation.z = Math.sin(时间 * 18) * 0.32;
      this.滑板组.position.y = 0.08 + Math.abs(Math.sin(时间 * 18)) * 0.14;
      this.葱身.rotation.z = Math.cos(时间 * 15) * 0.38;
    } else if (this.当前动作 === '急刹车') {
      // 狠压板尾刹停滑行！
      this.滑板组.rotation.x = -0.22;
      this.滑板组.rotation.y = 0.38 * (侧偏 >= 0 ? 1 : -1);
      this.葱身.rotation.x = -0.18;
      this.葱身.scale.set(1.10, 0.88, 1.08);
    } else if (this.当前动作 === '冲线') {
      // 豚跳高飞 + 板转庆祝！
      const 跳 = Math.abs(Math.sin(时间 * 5.2));
      this.滑板组.position.y = Math.pow(跳, 0.72) * 1.15;
      this.滑板组.rotation.x = Math.sin(时间 * 5.2) * 0.28;
      this.滑板组.rotation.y = Math.sin(时间 * 4.2) * 0.85;
      this.葱身.rotation.y = Math.cos(时间 * 6.5) * 0.32;
    } else {
      // 正常/加速滑行雕刻漂移
      const 倾角 = -侧偏 * 0.28 - 总漂 * 0.36 + 离心 * 0.16;
      this.滑板组.rotation.z = Math.max(-0.36, Math.min(0.36, 倾角));
      this.滑板组.rotation.y = 总漂 * 0.38 + 侧偏 * 0.14;
      this.滑板组.position.y = 是大喷 ? 0.04 : 0;
      this.滑板组.rotation.x = 是大喷 ? -0.14 : 是双喷 ? -0.09 : 0;
      this.葱身.rotation.x = 喷吹度 * 0.18;
      this.葱身.rotation.z = 倾角 * 0.35 + 震 * 0.08;
      const 蹲缩 = Math.min(0.14, 喷吹度 * 0.08 + Math.abs(总漂) * 0.10);
      this.葱身.scale.set(1 + 蹲缩 * 0.6, 1 - 蹲缩, 1 + 蹲缩 * 0.4);
    }

    // 重创受击形变：滑板震飞翘起，大葱拦腰压扁折弯
    if (重创.激活) {
      this.滑板组.position.x += 重创.推向 * 0.34 * 重创.包络;
      this.滑板组.position.y += 重创.包络 * 0.36;
      this.滑板组.rotation.z += -重创.推向 * 0.46 * 重创.包络 + 重创.震波 * 0.22;
      this.葱身.scale.set(1 + 重创.扁压 * 0.34, Math.max(0.56, 1 - 重创.扁压 * 0.42), 1 + 重创.扁压 * 0.26);
      this.葱身.rotation.z += -重创.推向 * 0.48 * 重创.包络;
    }

    // 4. 短小四肢动作（腿随滑板半蹲、手臂外展平衡/挥拳欢呼/扑腾）
    const 腿蹲度 = 加速中 ? 0.22 : Math.abs(总漂) > 0.1 ? 0.18 : 0.05;
    this.左腿枢.scale.set(1, 1 - 腿蹲度, 1);
    this.右腿枢.scale.set(1, 1 - 腿蹲度, 1);
    if (重创.激活 && !是攻击) {
      this.左臂枢.rotation.set(0, 0, 1.15 * 重创.包络 + 重创.震波 * 0.4);
      this.右臂枢.rotation.set(0, 0, -1.15 * 重创.包络 - 重创.震波 * 0.4);
    } else if (是冲线) {
      this.左臂枢.rotation.set(0, Math.sin(时间 * 14) * 0.3, 1.05 + Math.cos(时间 * 14) * 0.22);
      this.右臂枢.rotation.set(0, -Math.sin(时间 * 14) * 0.3, -1.05 - Math.cos(时间 * 14) * 0.22);
    } else if (是飞天 || 是打晕 || this.当前动作 === '撞车震飞') {
      this.左臂枢.rotation.set(0, Math.sin(时间 * 16) * 0.4, 0.72 + Math.cos(时间 * 16) * 0.36);
      this.右臂枢.rotation.set(0, -Math.sin(时间 * 16) * 0.4, -0.72 - Math.cos(时间 * 16) * 0.36);
    } else if (是攻击) {
      this.左臂枢.rotation.set(0, 攻向 * 0.35 * 攻出击, 0.45 * 攻蓄力 - 0.55 * 攻出击);
      this.右臂枢.rotation.set(0, 攻向 * 0.35 * 攻出击, -0.45 * 攻蓄力 + 0.55 * 攻出击);
    } else {
      const 平衡摆 = 侧偏 * 0.55 + Math.sin(时间 * 5.2) * 0.14;
      this.左臂枢.rotation.set(0, 喷吹度 * 0.35, -0.22 + 平衡摆);
      this.右臂枢.rotation.set(0, -喷吹度 * 0.35, 0.22 + 平衡摆);
    }

    // 5. 头顶超高绿葱发（平时笔直冲天贼高，喷气大力向后飘逸，捣乱横向拉长鞭扫攻击！）
    if (是攻击) {
      // 蓄力反弯 -> 出击顺着攻向水平狂扫且暴力拉长成绿叶长鞭！
      this.叶发根.rotation.set(
        0.12 * 攻出击,
        攻向 * 0.22 * 攻出击,
        攻向 * 0.52 * 攻蓄力 - 攻向 * 1.42 * 攻出击
      );
      this.叶发根.scale.set(1 + 0.20 * 攻出击, 1 + 1.15 * 攻出击, 1 + 0.20 * 攻出击);
      this.尾叶群.forEach((叶, i) => {
        叶.基组.rotation.set(叶.基准XRot * 0.3, 叶.偏Y, 叶.基准ZRot * 0.3 - 攻向 * 0.16 * 攻出击);
        叶.中节.rotation.set(0, 0, -攻向 * (0.12 + (i % 2) * 0.07) * 攻出击);
        叶.梢节.rotation.set(0, 0, -攻向 * 0.14 * 攻出击);
      });
    } else {
      const 后飘倾角 = -(0.04 + Math.min(1.02, 喷吹度 * 0.78 + Math.min(0.24, 有效速 / 95)));
      const 离心侧甩 = 离心 * 0.24 - 侧偏 * 0.16 + (重创.激活 ? -重创.推向 * 0.48 * 重创.包络 : 0);
      this.叶发根.rotation.set(后飘倾角, 0, Math.max(-0.56, Math.min(0.56, 离心侧甩)));
      this.叶发根.scale.set(1.0, 1.0 + 喷吹度 * 0.26, 1.0);

      const 抖频 = 8.5 + 有效速 * 0.42 + 喷吹度 * 12;
      this.尾叶群.forEach((叶, i) => {
        const 浪 = Math.sin(时间 * 抖频 - 叶.相位);
        const 扑腾 = 是飞天 ? Math.sin(时间 * 20 + i) * 0.32 : 0;
        const 炸毛 = 重创.激活 ? Math.sin(i * 2.1 + 重创.进度 * 18) * 0.65 * 重创.包络 : 0;
        叶.基组.rotation.set(
          叶.基准XRot - 喷吹度 * 0.26 + 浪 * (0.06 + 喷吹度 * 0.12) + 扑腾,
          叶.偏Y,
          叶.基准ZRot + 离心 * 0.14 + 炸毛
        );
        叶.中节.rotation.set(
          -喷吹度 * 0.28 + Math.sin(时间 * 抖频 - 叶.相位 - 0.7) * (0.05 + 喷吹度 * 0.10),
          0,
          叶.基准ZRot * 0.35 + 炸毛 * 0.5
        );
        叶.梢节.rotation.set(
          (i === 4 ? -0.78 : 叶.基准XRot * 0.3) - 喷吹度 * 0.22 + Math.sin(时间 * 抖频 - 叶.相位 - 1.4) * (0.06 + 喷吹度 * 0.12),
          0,
          i === 4 ? 0.32 + Math.cos(时间 * 抖频) * 0.14 : 叶.基准ZRot * 0.25
        );
      });
    }

    // 6. 防滑板斜坡穿地兜底
    if (!是否腾空) {
      const 底地 = Math.max(
        获取局部地面高度(-0.38, 0.52, 环境),
        获取局部地面高度(0.38, 0.52, 环境),
        获取局部地面高度(-0.38, -0.52, 环境),
        获取局部地面高度(0.38, -0.52, 环境)
      );
      if (this.滑板组.position.y < 底地) {
        this.滑板组.position.y = 底地;
      }
    }

    // 7. 翠绿立葱滑板拖尾残影
    this.模型组.updateWorldMatrix(true, false);
    this.滑板组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速度 = 速度 < 8 ? 12 : 速度 < 30 ? 4.5 : 2.0;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        const 缩 = 1.0 - 进度 * 0.12;
        g.mesh.scale.set(g.生成缩放.x * 缩, g.生成缩放.y * 缩, g.生成缩放.z * 缩);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 速度 > 12 || 加速中;
    const 采样间隔 = 是大喷 ? 0.018 : 是双喷 ? 0.025 : 0.036;
    if (高速) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
        this.滑板组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.3);
        this.滑板组.getWorldQuaternion(可用.世界四元数);
        可用.后移方向.copy(_临时向量2);
        可用.生成缩放.copy(this.滑板组.scale);
        可用.材质.color.setHex(是大喷 ? 0x22d3ee : 0x4ade80);
        可用.初始透明度 = 是大喷 ? 0.38 : 是双喷 ? 0.32 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.24 : 0.20;
      }
    }
  }
}

// ------------------------------------------
// 5. 白色大肥蛆精细骨骼蒙皮蠕动实现
//    - 无任何四肢与轮子，22级脊柱骨骼+22级肌肉膨胀子骨构成连续软体蒙皮网格
//    - 严格遵循生物步态：头部锚定咬地不动 -> 腰部高高拱起悬空桥 -> 尾部粘滞前拖 -> 尾部沉重压扁不动 -> 舒展身体 -> 头部前推 + 从头到尾依次波动的非线性粘滞肉浪
// ------------------------------------------
export class 白色大肥蛆模型 extends 基类模型 {
  private 蛆体组: THREE.Group = new THREE.Group();
  private 骨架根骨: THREE.Bone = new THREE.Bone();
  private 蛆体网格: THREE.SkinnedMesh | null = null;
  private 骨架: THREE.Skeleton | null = null;
  private 躯干总长 = 3.42;
  private 脊柱骨数 = 22;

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

  private 左口钩: THREE.Group | null = null;
  private 右口钩: THREE.Group | null = null;
  private 大嘴: THREE.Mesh | null = null;
  private 眼左: THREE.Mesh | null = null;
  private 眼右: THREE.Mesh | null = null;
  private 前粘液垫: THREE.Mesh | null = null;
  private 后粘液垫: THREE.Mesh | null = null;
  private 波相 = 0;
  private 转向历史 = new Float32Array(64);
  private 转向时间历史 = new Float32Array(64);
  private 历史头指针 = 0;
  private 累时 = 0;
  private 历史已初始化 = false;

  // 预分配临时数学对象，避免每帧产生垃圾回收
  private readonly _临时方向 = new THREE.Vector3();
  private readonly _临时前向向量 = new THREE.Vector3();
  private readonly _临时后向向量 = new THREE.Vector3();
  private readonly _临时逆模型四元数 = new THREE.Quaternion();
  private readonly _节距Z数组 = new Float32Array(22);
  private readonly _原始X = new Float32Array(22);
  private readonly _原始Z = new Float32Array(22);
  private readonly _节点离心倾角 = new Float32Array(22);
  private readonly _节点甩肉偏 = new Float32Array(22);
  private 惯性 = new 角色惯性器();
  private 甩尾弹簧 = new 二阶惯性弹簧();

  // 预览用局部屎块喷射池（仅在未传赛车环境时激活，赛场中由世界空间粒子系统接管）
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
  private 预览屎发射计时 = 0;

  // 世界空间向后拖尾的奶油白分段残影池（直接采样骨骼弯曲姿态）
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
    super('maggot', '白色大肥蛆', '');
    this.参数 = { 肥硕度: 1.0, 蠕动幅度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '肥硕度', 名称: '肥胖程度', 类型: '数字', 最小值: 0.75, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '蠕动幅度', 名称: '肌肉伸缩劲', 类型: '数字', 最小值: 0.5, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  private 计算轮廓半径(u: number, 胖: number): number {
    // 0 = 尖头口器，0.58 = 最肥重腹部，1 = 钝圆肥屁股
    let r = 0;
    if (u < 0.04) {
      r = 0.06 + (u / 0.04) * 0.18;
    } else if (u < 0.22) {
      const t = (u - 0.04) / 0.18;
      r = 0.24 + Math.pow(Math.sin(t * Math.PI * 0.5), 0.82) * 0.36;
    } else if (u < 0.78) {
      const t = (u - 0.22) / 0.56;
      r = 0.60 + Math.sin(t * Math.PI) * 0.15;
    } else if (u < 0.965) {
      const t = (u - 0.78) / 0.185;
      r = 0.60 - Math.pow(t, 1.55) * 0.22;
    } else {
      const t = (u - 0.965) / 0.035;
      r = 0.38 * Math.sqrt(Math.max(0, 1.0 - t * t));
    }
    return Math.max(0.015, r * 胖);
  }

  构建() {
    this.蛆体组 = new THREE.Group();
    this.模型组.add(this.蛆体组);

    const 胖 = this.参数.肥硕度 || 1.0;
    const 骨数 = this.脊柱骨数;
    const 总长 = this.躯干总长;

    // 湿润粘滞、半透脂肪光泽的奶油白蛆皮物理材质
    const 蛆皮材质 = new THREE.MeshPhysicalMaterial({
      map: 获取肥蛆表皮纹理(),
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.19,
      metalness: 0.01,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      sheen: 0.35,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffe6cc),
    });
    const 节缝浅粉材 = new THREE.MeshStandardMaterial({
      color: 0xe6caa0,
      roughness: 0.35,
      metalness: 0.02,
    });
    const 黏液垫材质 = new THREE.MeshPhysicalMaterial({
      color: 0xf7f2de,
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const 口钩黑甲材 = 光滑着色(0x141210);
    const 腮红粉 = 光滑着色(0xf4989c);
    const 口腔暗红 = 粗糙着色(0x4a1215);

    // 1. 构造高密度连续软体几何（18道雕刻肉环、贴地扁腹、深节间折痕、4骨骼高斯蒙皮权重）
    const 轴向分段 = 126; // 18 * 7 环
    const 径向分段 = 26;
    const 顶点数 = (轴向分段 + 1) * (径向分段 + 1);

    const positions = new Float32Array(顶点数 * 3);
    const colors = new Float32Array(顶点数 * 3);
    const uvs = new Float32Array(顶点数 * 2);
    const skinIndices = new Uint16Array(顶点数 * 4);
    const skinWeights = new Float32Array(顶点数 * 4);
    const indices: number[] = [];

    let vPtr = 0;
    let uvPtr = 0;
    let wPtr = 0;

    for (let r = 0; r <= 轴向分段; r++) {
      const u = r / 轴向分段; // 0=头(+Z/2), 1=尾(-Z/2)
      const baseZ = (0.5 - u) * 总长;
      const baseR = this.计算轮廓半径(u, 胖);

      // 雕刻18节肥肉褶皱深沟
      const 环数 = 18;
      const 环相 = (u * 环数) % 1;
      const 节内凹凸 = u > 0.025 && u < 0.975
        ? 0.85 + 0.185 * Math.pow(Math.sin(环相 * Math.PI), 0.72)
        : 1.0;
      const 实际半径 = baseR * 节内凹凸;
      const 沟深比 = Math.sin(环相 * Math.PI); // 0在沟底，1在肉峰

      // 计算平滑4骨骼高斯蒙皮权重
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
          const wt = Math.exp(-(dist * dist) / (2 * 0.66 * 0.66));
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
        for (let k = 0; k < 4; k++) uniqWt[k] /= wSum;
      } else {
        uniqWt[0] = 1;
      }

      for (let j = 0; j <= 径向分段; j++) {
        const theta = (j / 径向分段) * Math.PI * 2; // 0=背顶(+Y), PI=腹底(-Y)
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        const vx = -sinT * 实际半径 * 1.08;
        const rawY = cosT * 实际半径;
        const vy = rawY < 0 ? rawY * 0.72 : rawY * 1.02;

        positions[vPtr] = vx;
        positions[vPtr + 1] = vy;
        positions[vPtr + 2] = baseZ;

        // 顶点着色：节沟呈温润浅粉，肉脊呈奶油白，背部正中带极淡半透内脏暗影
        const 背影 = cosT > 0.72 ? (cosT - 0.72) * 0.24 : 0;
        const cr = (0.91 + 0.08 * 沟深比) - 背影 * 0.45;
        const cg = (0.81 + 0.17 * 沟深比) - 背影 * 0.42;
        const cb = (0.69 + 0.23 * 沟深比) - 背影 * 0.55;
        colors[vPtr] = cr;
        colors[vPtr + 1] = cg;
        colors[vPtr + 2] = cb;
        vPtr += 3;

        uvs[uvPtr] = j / 径向分段;
        uvs[uvPtr + 1] = u;
        uvPtr += 2;

        for (let k = 0; k < 4; k++) {
          skinIndices[wPtr + k] = uniqIdx[k];
          skinWeights[wPtr + k] = uniqWt[k];
        }
        wPtr += 4;
      }
    }

    for (let r = 0; r < 轴向分段; r++) {
      for (let j = 0; j < 径向分段; j++) {
        const a = r * (径向分段 + 1) + j;
        const b = a + (径向分段 + 1);
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c);
        indices.push(c, b, d);
      }
    }

    const 躯干几何 = new THREE.BufferGeometry();
    躯干几何.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    躯干几何.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    躯干几何.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    躯干几何.setIndex(indices);
    躯干几何.computeVertexNormals();

    // 2. 构建22级精细脊柱骨+肌肉子骨层级体系
    this.骨架根骨 = new THREE.Bone();
    this.脊柱节点 = [];
    const 绑定骨数组: THREE.Bone[] = [];

    for (let i = 0; i < 骨数; i++) {
      const u = i / (骨数 - 1);
      const restZ = (0.5 - u) * 总长;
      const r = this.计算轮廓半径(u, 胖);

      const 脊柱骨 = new THREE.Bone();
      脊柱骨.position.set(0, 0, restZ);
      脊柱骨.rotation.order = 'YXZ';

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
        计算Y: r * 0.72,
        计算Z: restZ,
        缩放X: 1,
        缩放Y: 1,
        骨桥高: 0,
      });
    }

    this.蛆体网格 = new THREE.SkinnedMesh(躯干几何, 蛆皮材质);
    this.蛆体网格.castShadow = true;
    this.蛆体网格.frustumCulled = false;
    this.蛆体网格.add(this.骨架根骨);
    this.骨架 = new THREE.Skeleton(绑定骨数组);
    this.蛆体网格.bind(this.骨架);
    this.蛆体组.add(this.蛆体网格);

    // 3. 挂接在精细骨骼上的口钩、小眼、前/后粘液防滑垫与尾气门
    const 头骨 = this.脊柱节点[0].脊柱骨;
    const 颈骨 = this.脊柱节点[1].脊柱骨;
    const 尾前骨 = this.脊柱节点[骨数 - 2].脊柱骨;
    const 尾骨 = this.脊柱节点[骨数 - 1].脊柱骨;

    // 0号尖头骨：暗红吸盘口与左右弯钩黑甲口器（咬地锚定核心）
    this.大嘴 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), 口腔暗红);
    this.大嘴.position.set(0, -0.02, 0.05);
    this.大嘴.scale.set(1.25, 0.85, 0.9);
    头骨.add(this.大嘴);

    const 建口钩 = (侧: number) => {
      const 钩组 = new THREE.Group();
      钩组.position.set(侧 * 0.055 * 胖, -0.025, 0.04);
      const 上段 = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 7), 口钩黑甲材);
      上段.rotation.x = Math.PI * 0.58;
      上段.rotation.z = -侧 * 0.24;
      上段.position.set(侧 * 0.01, -0.01, 0.055);
      const 尖钩 = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.095, 6), 口钩黑甲材);
      尖钩.rotation.x = Math.PI * 0.92;
      尖钩.position.set(侧 * 0.02, -0.06, 0.095);
      钩组.add(上段, 尖钩);
      头骨.add(钩组);
      return 钩组;
    };
    this.左口钩 = 建口钩(-1);
    this.右口钩 = 建口钩(1);

    // 1号颈骨：小黑豆眼、粉红腮帮与背侧小褶斑
    for (const sx of [-1, 1]) {
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), 口钩黑甲材);
      眼.position.set(sx * 0.14 * 胖, 0.09 * 胖, 0.03);
      if (sx < 0) this.眼左 = 眼;
      else this.眼右 = 眼;

      const 腮 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), 腮红粉);
      腮.scale.set(1.2, 0.72, 0.55);
      腮.position.set(sx * 0.19 * 胖, -0.01, -0.01);
      颈骨.add(眼, 腮);
    }

    const 颈背光斑 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), 节缝浅粉材);
    颈背光斑.position.set(0, this.脊柱节点[2].基准半径 * 0.95, 0);
    颈背光斑.scale.set(1.6, 0.28, 1.1);
    this.脊柱节点[2].脊柱骨.add(颈背光斑);

    // 前后粘液贴地防滑垫（锚定压扁时向外摊开，强化沉重粘滞吸地感）
    this.前粘液垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * 胖, 0.28 * 胖, 0.03, 14), 黏液垫材质);
    this.前粘液垫.position.set(0, -this.脊柱节点[1].基准半径 * 0.66, 0);
    颈骨.add(this.前粘液垫);

    this.后粘液垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * 胖, 0.36 * 胖, 0.03, 14), 黏液垫材质);
    this.后粘液垫.position.set(0, -this.脊柱节点[骨数 - 2].基准半径 * 0.66, 0);
    尾前骨.add(this.后粘液垫);

    // 尾端后气门点与紧随尾巴肉肌骨甩动的喷屎尾气挂点
    for (const sx of [-1, 1]) {
      const 气门 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.04, 10), 口钩黑甲材);
      气门.rotation.x = Math.PI / 2;
      气门.position.set(sx * 0.10 * 胖, 0.025, -0.03);
      尾骨.add(气门);
    }
    this.尾气挂点组 = [];
    const 尾肉肌骨 = this.脊柱节点[骨数 - 1].肉肌骨;
    const 喷屎挂点 = new THREE.Object3D();
    喷屎挂点.position.set(0, 0.02, -0.16);
    尾肉肌骨.add(喷屎挂点);
    this.尾气挂点组.push(喷屎挂点);

    // 肥蛆专属单条粗肥后腹粘液滑痕 + 前端断续口钩擦痕（彻底告别汽车双轮白烟印）
    this.漂移触点组 = [];
    const 后腹粘液挂点 = new THREE.Object3D();
    后腹粘液挂点.position.set(0, -this.脊柱节点[骨数 - 2].基准半径 * 0.64, 0);
    this.脊柱节点[骨数 - 2].肉肌骨.add(后腹粘液挂点);
    this.漂移触点组.push({
      键后缀: 'worm-belly',
      挂点: 后腹粘液挂点,
      贴地: true,
      宽: 0.54,
      轨色: [0.80, 0.75, 0.44],
      烟色: [0.86, 0.82, 0.48],
      烟起大: 1.35,
      烟终大: 3.4,
      烟频: 44,
      烟浓: 0.44,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    const 前口粘液挂点 = new THREE.Object3D();
    前口粘液挂点.position.set(0, -this.脊柱节点[1].基准半径 * 0.64, 0);
    this.脊柱节点[1].肉肌骨.add(前口粘液挂点);
    this.漂移触点组.push({
      键后缀: 'worm-head',
      挂点: 前口粘液挂点,
      贴地: true,
      宽: 0.22,
      轨色: [0.74, 0.68, 0.38],
      烟色: [0.84, 0.80, 0.46],
      烟起大: 0.8,
      烟终大: 2.0,
      烟频: 20,
      烟浓: 0.32,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    // 4. 氨气加速向后拖尾的奶油白分段残影池（10段采样骨骼桥拱轮廓）
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 节列表: THREE.Mesh[] = [];
      for (let s = 0; s < 10; s++) {
        const idx = Math.min(骨数 - 1, Math.round((s / 9) * (骨数 - 1)));
        const 球 = new THREE.Mesh(new THREE.SphereGeometry(this.脊柱节点[idx].基准半径 * 0.94, 8, 6), 材);
        残影组.add(球);
        节列表.push(球);
      }
      残影组.visible = false;
      this.模型组.add(残影组);
      this.残影队列.push({
        mesh: 残影组,
        节列表,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        初始透明度: 0.36,
        存活时间: 999,
        寿命: 0.24,
      });
    }

    // 5. 预览用局部屎块池（在模型展示台点小喷/连喷/大喷时也能看见喷屎）
    this.预览屎块池 = [];
    const 屎块材质 = new THREE.MeshStandardMaterial({
      color: 0x6b4423,
      roughness: 0.35,
      metalness: 0.04,
    });
    const 屎块几何 = new THREE.DodecahedronGeometry(0.11, 0);
    屎块几何.scale(1.1, 0.85, 1.35);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(屎块几何, 屎块材质);
      m.visible = false;
      this.模型组.add(m);
      this.预览屎块池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: -1.8,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.5,
      });
    }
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
    for (let k = 0; k < 节点.length - 1; k++) {
      const [t0, v0] = 节点[k];
      const [t1, v1] = 节点[k + 1];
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
    const 惯性态 = this.惯性.更新(时间, 安全增量, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 离心 = 惯性态.离心甩;
    const 横震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;

    // 急转弯尾甩滞后二阶弹簧：尾巴比躯干更软更重，急打方向先被甩偏再狠狠弹回
    if (Math.abs(惯性态.转向变化率) > 1.2) {
      this.甩尾弹簧.加冲击(-惯性态.转向变化率 * 0.58);
    }
    const 尾部离心目标 = 离心 * 1.18 - 侧偏 * 0.36;
    const 尾部甩滞 = this.甩尾弹簧.更新(尾部离心目标, 安全增量, 92, 6.8, 2.8);

    this.累时 += 安全增量;
    if (!this.历史已初始化) {
      this.历史已初始化 = true;
      for (let k = 0; k < this.转向历史.length; k++) {
        this.转向历史[k] = 侧偏;
        this.转向时间历史[k] = this.累时 - (this.转向历史.length - 1 - k) * 0.016;
      }
      this.历史头指针 = this.转向历史.length - 1;
    } else {
      this.历史头指针 = (this.历史头指针 + 1) % this.转向历史.length;
      this.转向历史[this.历史头指针] = 侧偏;
      this.转向时间历史[this.历史头指针] = this.累时;
    }

    const 是否腾空 = !!环境?.是否腾空;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;

    const 收缩幅 = this.参数.蠕动幅度 || 1.0;
    const 胖 = this.参数.肥硕度 || 1.0;

    // 蠕动频率直接随车速明显拉高（基础频率加快50%）：低速有明显一拱一伸感，高速/氨气疯狂加速蠕动
    const 基础波速 = 有效速度 > 0.25 ? 4.2 + Math.min(有效速度, 90) * 0.45 : 2.7;
    const 动作波倍率 = 是大喷 ? 1.38 : 是双喷 ? 1.24 : 是小喷 ? 1.12 : this.当前动作 === '起步抖动' ? 1.15 : 1.0;
    const 实际波速 = Math.min(48.0, 基础波速 * 动作波倍率);

    this.波相 += 安全增量 * 实际波速;
    const TAU = Math.PI * 2;
    const p = (((this.波相 % TAU) + TAU) % TAU) / TAU; // 0..1 周期进度

    const 是冲线 = this.当前动作 === '冲线';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    if (this.当前动作 !== '起步抖动' && this.当前动作 !== '冲线') {
      this.动作计时 += 安全增量;
    }
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 捣相01 = 环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (捣相01 < 0.24) {
        攻蓄力 = Math.sin((捣相01 / 0.24) * Math.PI);
      } else if (捣相01 < 0.72) {
        攻出击 = Math.sin(((捣相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (捣相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(安全增量);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0xfef08a, 0xa3e635, 1.48, 0.58, 0.14);

    const 移动中 = (有效速度 > 0.5 || 加速中 || 是飞天) && !是复位;
    let 运动强度 = 移动中 ? 1.0 : 0.14;
    let 拱背幅度 = (移动中 ? (是大喷 ? 1.22 : 是双喷 ? 1.10 : 0.98) : 0.04) * 收缩幅;
    let 扭腰幅 = 移动中 ? 0.09 : 0.012;
    let 抬头角 = Math.abs(侧偏) * 0.16;
    let 动作时间 = 时间;
    const 悬空基准高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 0.98) + Math.sin(时间 * 4.8) * 0.14 : 0;

    if (this.当前动作 === '起步抖动') {
      const 热身周期 = (this.动作计时 += 安全增量) % 3.0;
      if (热身周期 < 1.0) {
        抬头角 = 0.72;
        运动强度 = 0.42;
        拱背幅度 = 0.22;
        扭腰幅 = 0.32;
        动作时间 = 时间 * 1.45;
      } else if (热身周期 < 2.0) {
        运动强度 = 1.05;
        拱背幅度 = 0.72;
      } else {
        运动强度 = 1.2;
        拱背幅度 = 1.05;
      }
    } else if (是复位) {
      // 肥蛆蜷成肉球甩落砸扁后再一条长蛆往前摊开复位
      运动强度 = 0.1;
      拱背幅度 = 0;
      扭腰幅 = 0;
      抬头角 = 0;
    } else if (是飞天) {
      抬头角 = 0.35 + Math.sin(时间 * 5.2) * 0.12;
      扭腰幅 = 0.38;
      运动强度 = 0.85;
      拱背幅度 = 0.48;
      动作时间 = 时间 * 1.5;
    } else if (是攻击) {
      抬头角 = 0.45 * 攻出击;
      扭腰幅 = 0.18;
      运动强度 = 0.55;
      拱背幅度 = 0.30;
    } else if (this.当前动作 === '急刹车') {
      抬头角 = 0.52;
      运动强度 = 0.25;
      拱背幅度 = 0.08;
    } else if (this.当前动作 === '打晕晃头' || this.当前动作 === '撞车震飞') {
      抬头角 = 0.48 + Math.sin(时间 * 16) * 0.24;
      扭腰幅 = 0.42;
      运动强度 = 0.65;
      拱背幅度 = 0.45;
    } else if (是冲线) {
      抬头角 = 0.86 + Math.sin(时间 * 11) * 0.22;
      扭腰幅 = 0.36;
      运动强度 = 0.75;
      拱背幅度 = 0.55;
    }

    // ---------------------------------------------------------
    // 1. 严格两段式粘滞蠕动端点轨迹 + 纵向加减速/急刹惯性拉伸堆叠
    // ---------------------------------------------------------
    const 喷射拉长 = (是大喷 ? 0.24 : 是双喷 ? 0.15 : 是小喷 ? 0.08 : 0) + Math.max(0, 纵拉) * 0.16;
    const 急刹堆紧 = Math.max(0, -纵拉) * 0.28;
    const 静止头Z = 1.71 * (1 + 喷射拉长 * 0.45 - 急刹堆紧 * 0.22);
    const 静止尾Z = -1.71 * (1 + 喷射拉长 * 0.45 - 急刹堆紧 * 0.14);

    let 头Z = 静止头Z;
    let 尾Z = 静止尾Z;
    let 桥拱总高 = 0;
    let 头压扁 = 0;
    let 尾压扁 = 0;

    if (运动强度 > 0.2) {
      const 原始头Z = this.分段平滑插值(p, [
        [0.00, 1.71],
        [0.16, 1.65],
        [0.48, 1.28],
        [0.58, 1.14],
        [0.88, 1.96],
        [1.00, 1.71],
      ], p >= 0.58 && p <= 0.88 ? 0.82 : 1.0);

      const 拖尾非线性 = p >= 0.16 && p <= 0.48 ? 1.48 : 1.0;
      const 原始尾Z = this.分段平滑插值(p, [
        [0.00, -1.71],
        [0.16, -1.65],
        [0.48, -0.66],
        [0.58, -0.80],
        [0.88, -1.42],
        [1.00, -1.71],
      ], 拖尾非线性);

      头Z = 静止头Z + (原始头Z - 静止头Z) * Math.min(1.15, 运动强度) + 喷射拉长 * 0.35;
      尾Z = 静止尾Z + (原始尾Z - 静止尾Z) * Math.min(1.15, 运动强度) - 喷射拉长 * 0.22;

      桥拱总高 = this.分段平滑插值(p, [
        [0.00, 0.03],
        [0.16, 0.64],
        [0.40, 0.96],
        [0.52, 0.82],
        [0.84, 0.02],
        [1.00, 0.03],
      ]);

      尾压扁 = Math.exp(-Math.pow((p - 0.54) / 0.09, 2)) * 1.15
        + (p >= 0.56 && p <= 0.86 ? 0.55 : 0);
      头压扁 = Math.exp(-Math.pow((p - 0.96) / 0.08, 2)) * 1.15
        + Math.exp(-Math.pow((p - 0.04) / 0.08, 2)) * 0.9
        + (p >= 0.00 && p <= 0.44 ? 0.55 : 0);
    } else {
      尾压扁 = 0.35;
      头压扁 = 0.35;
    }

    // ---------------------------------------------------------
    // 2. 脊柱坐标 + 左转头往左(+X)咬住弯心、腰腹与尾巴受离心惯性略微迟一点往右(-X)甩偏与软肉晃波
    // ---------------------------------------------------------
    const 头尾总延迟 = Math.max(0.16, Math.min(0.28, 0.26 - Math.min(有效速度, 70) * 0.0014));
    const 离心强度 = Math.abs(离心) + Math.abs(横震) * 0.65;

    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const u = node.u; // 0=头部, 1=尾部

      const 局部波相 = this.波相 - u * 2.95;
      const 粘滞肉浪 = Math.tanh(2.1 * Math.sin(局部波相)) * 0.74 + 0.26 * Math.sin(局部波相 * 2 - 0.55);

      // 纵向前推与急刹挤压波：急刹时胖肉向前40%挤拢堆积，大喷时前段拉细伸长
      const 惯性纵挤偏移 = -纵拉 * 0.065 * Math.sin(u * Math.PI);
      const 波峰聚拢偏移 = (0.056 * 运动强度 * 收缩幅 * 粘滞肉浪 + 惯性纵挤偏移) * Math.sin(u * Math.PI);
      const uEff = Math.max(0, Math.min(1, u + 波峰聚拢偏移));
      this._节距Z数组[i] = 头Z * (1 - uEff) + 尾Z * uEff;

      const 桥段u = Math.max(0, Math.min(1, (u - 0.09) / 0.80));
      const 桥波偏 = 0.86 + 0.16 * Math.sin(局部波相 + 0.6);
      const 拱形 = Math.pow(Math.sin(桥段u * Math.PI), 1.32);
      const 骨桥高 = 桥拱总高 * 拱背幅度 * 拱形 * 桥波偏 * Math.max(0.45, 1.0 + 垂压 * 0.32);

      const 前推清擦 = (p > 0.58 && p < 0.88 && 运动强度 > 0.3)
        ? Math.sin(((p - 0.58) / 0.30) * Math.PI) * Math.max(0, 1 - u * 3.2) * 0.095
        : 0;

      const 前段比 = Math.max(0, 1.0 - u * 2.15);
      const 抬头抬升 = 抬头角 > 0 ? Math.pow(前段比, 1.38) * 抬头角 * 1.15 : 0;
      const 冲线翘屁股 = 是冲线 && u > 0.58
        ? Math.pow((u - 0.58) / 0.42, 1.45) * (0.64 + Math.sin(时间 * 14) * 0.14)
        : 0;

      // 复位动画脊柱重塑：抛物线飞回跑道中间，卷成胖球砸地再铺展蠕开
      let 复位高 = 0;
      let 复位横X = 0;
      if (是复位) {
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          const 团卷 = Math.sin(u * Math.PI) * 0.45 * Math.sin(p * Math.PI);
          this._节距Z数组[i] = (1 - u) * (1.71 * 0.55) + u * (-1.71 * 0.55);
          复位高 = (!环境 ? Math.sin(p * Math.PI) * 1.65 : 0) + 团卷;
          复位横X = (!环境 ? -1.75 * (1 - e) : 0) + Math.sin(u * Math.PI * 2 + 位 * 14) * 0.24 * Math.sin(p * Math.PI);
        } else if (位 < 0.84) {
          const 展度 = (位 - 0.68) / 0.16;
          const s = Math.sin(展度 * Math.PI);
          this._节距Z数组[i] = 头Z * (0.55 + 0.45 * 展度) * (1 - u) + 尾Z * (0.55 + 0.45 * 展度) * u;
          复位高 = Math.sin(u * Math.PI) * 0.16 * (1 - s);
        } else {
          const r = (位 - 0.84) / 0.16;
          复位高 = Math.sin(Math.max(0, 1 - Math.abs(u - r) * 3.0) * Math.PI) * 0.36;
        }
      }

      // 【重创！受击形变：中段软肉被猛踢凹成大S弯折，头尾往反方向鞭甩！】
      const 蛇身弯弧 = 重创.激活
        ? 重创.推向 * (Math.sin(u * Math.PI) * 1.38 - 0.45 * Math.cos(u * Math.PI * 2)) * 重创.包络
          + Math.sin(u * Math.PI * 3 + 重创.进度 * 26) * 0.28 * 重创.包络
        : 0;
      const 受击拱起 = 重创.激活 ? Math.sin(u * Math.PI) * 0.42 * 重创.包络 : 0;

      node.骨桥高 = 骨桥高 + 前推清擦 + 抬头抬升 + 冲线翘屁股 + 复位高 + 受击拱起;

      // 拐弯反摆甩尾 + 急转弯离心肚皮甩动 + 软肉果冻回弹波 + 横向甩肉捣乱
      const 前段转向 = this.采样滞后转向(u * 头尾总延迟 * 0.35);
      const 尾段转向 = this.采样滞后转向(头尾总延迟 * (0.42 + 0.58 * u));
      const 脑袋内摆 = 前段转向 * 1.04 * Math.pow(Math.max(0, 1 - u * 1.32), 1.30);
      const 尾巴基甩 = -尾段转向 * 1.10 * Math.pow(Math.max(0, (u - 0.14) / 0.86), 1.35);
      const 肚皮离心外甩 = (离心 * 0.42 * Math.pow(Math.sin(u * Math.PI), 0.85))
        + 尾部甩滞 * 0.38 * Math.pow(Math.max(0, (u - 0.18) / 0.82), 1.25);
      const 果冻颤波 = Math.sin(时间 * 21 - u * 5.2) * 横震 * 0.16 * (0.18 + 0.82 * u);
      const 蛇行微摆 = Math.sin(动作时间 * (加速中 || 是飞天 ? 12 : 7.0) - u * 2.75) * 扭腰幅 * 0.36;
      const 肥肉甩击X = 是攻击
        ? 攻向 * (-攻蓄力 * (0.35 + 0.28 * Math.sin(u * Math.PI)) + 攻出击 * (1.48 * Math.sin(u * Math.PI) + 0.65 * Math.max(0, 1 - u * 1.6)))
        : 0;

      this._原始X[i] = 脑袋内摆 + 尾巴基甩 + 肚皮离心外甩 + 果冻颤波 + 蛇行微摆 + 肥肉甩击X + 复位横X + 蛇身弯弧;
      // 记录每节软肉相对脊柱中心线的离心偏移与外倾角（中后段肥肉被离心力扯向弯道外侧）
      const 肚肥权重 = Math.sin(u * Math.PI) * 0.72 + Math.max(0, u - 0.35) * 0.45;
      this._节点甩肉偏[i] = (离心 * 0.12 + 横震 * 0.09 * Math.cos(时间 * 18 - u * 4.5)) * 肚肥权重 + (重创.激活 ? 重创.推向 * 0.16 * 重创.包络 * Math.sin(u * Math.PI) : 0);
      this._节点离心倾角[i] = -(离心 * 0.38 + 横震 * 0.22 * Math.sin(时间 * 18 - u * 4.0)) * (0.3 + 0.7 * 肚肥权重) + (重创.激活 ? -重创.推向 * 0.48 * 重创.包络 : 0);
    }

    // 按实际弯摆弧长收缩各节 Z 间距，保证拐弯甩尾时虫身总长度不拉扯变形
    this._原始Z[0] = this._节距Z数组[0];
    let 均Z = this._原始Z[0];
    for (let i = 1; i < 骨数; i++) {
      const ds = Math.max(0.02, this._节距Z数组[i - 1] - this._节距Z数组[i]);
      const dx = this._原始X[i - 1] - this._原始X[i];
      const dz = Math.sqrt(Math.max(ds * ds * 0.22, ds * ds - dx * dx));
      this._原始Z[i] = this._原始Z[i - 1] - dz;
      均Z += this._原始Z[i];
    }
    const 平直中点Z = 0.5 * (this._节距Z数组[0] + this._节距Z数组[骨数 - 1]);
    均Z = 均Z / 骨数 - 平直中点Z;
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      node.计算X = this._原始X[i];
      node.计算Z = this._原始Z[i] - 均Z;
    }

    // ---------------------------------------------------------
    // 3. 基于真实骨骼局部间距的非线性肌肉挤压形变 + 急转弯离心压扁摊宽 + 加减速惯性畸变
    // ---------------------------------------------------------
    const 基准节距 = this.躯干总长 / (骨数 - 1);
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const u = node.u;
      const 前 = this.脊柱节点[Math.max(0, i - 1)];
      const 后 = this.脊柱节点[Math.min(骨数 - 1, i + 1)];
      const 跨距数 = i === 0 || i === 骨数 - 1 ? 1 : 2;
      const 实际节距 = Math.max(
        基准节距 * 0.42,
        Math.min(
          基准节距 * 1.58,
          Math.hypot(前.计算X - 后.计算X, 前.骨桥高 - 后.骨桥高, 前.计算Z - 后.计算Z) / 跨距数
        )
      );

      const 压缩比 = 基准节距 / 实际节距;
      const 非线性膨胀 = Math.pow(压缩比, 0.58);

      const 局部波相 = this.波相 - u * 2.95;
      const 粘滞肉浪 = Math.tanh(2.1 * Math.sin(局部波相)) * 0.74 + 0.26 * Math.sin(局部波相 * 2 - 0.55);
      const 脉动涨缩 = 1.0 + 0.16 * 收缩幅 * (移动中 ? 1.0 : 0.45) * 粘滞肉浪;

      const 贴地系数 = Math.max(0, 1.0 - node.骨桥高 / 0.16);
      const 头权重 = Math.max(0, 1.0 - u * 3.8);
      const 尾权重 = Math.max(0, (u - 0.70) / 0.30);
      const 冲击压扁 = 头权重 * 头压扁 + 尾权重 * 尾压扁;

      // 急转弯离心力越大，中后肚皮横着摊宽压扁越明显；急刹前堆前段肥厚、大喷前伸拉细
      const 离心展宽 = Math.min(0.32, 离心强度 * 0.15) * (0.35 + 0.65 * Math.sin(u * Math.PI));
      const 离心压低 = Math.min(0.24, 离心强度 * 0.11) * (0.35 + 0.65 * Math.sin(u * Math.PI));
      const 纵惯胖瘦 = 纵拉 > 0
        ? -纵拉 * 0.12 * (1.0 - u * 0.6)
        : -纵拉 * 0.24 * Math.max(0, 1.0 - u * 1.4);
      const 垂压宽 = -垂压 * 0.18;
      const 垂压高 = 垂压 * 0.22;

      const 悬空拉紧 = Math.min(1, node.骨桥高 / 0.45);
      const 受击拱起 = 重创.激活 ? Math.sin(u * Math.PI) * 0.42 * 重创.包络 : 0;
      const 受击鼓 = 重创.激活 ? Math.sin(u * Math.PI) * 重创.扁压 * 0.58 : 0;
      const 复位扁 = 是复位 && 复相 >= 0.68 ? Math.sin(((复相 - 0.68) / 0.32) * Math.PI) * 0.34 : 0;
      const 横向系数 = 1.0 + 0.10 * 贴地系数 + 0.22 * 冲击压扁 - 0.06 * 悬空拉紧 + 离心展宽 + 纵惯胖瘦 + 垂压宽 + 受击鼓 + 复位扁 + (是攻击 ? 0.58 * 攻出击 * Math.sin(u * Math.PI) : 0);
      const 纵向系数 = 1.0 - 0.09 * 贴地系数 - 0.20 * 冲击压扁 + 0.05 * 悬空拉紧 - 离心压低 + 纵惯胖瘦 * 0.7 + 垂压高 - 受击鼓 * 0.52 - 复位扁 * 0.65;

      node.缩放X = Math.max(0.70, Math.min(1.92, 非线性膨胀 * 脉动涨缩 * 横向系数));
      node.缩放Y = Math.max(0.52, Math.min(1.55, 非线性膨胀 * 脉动涨缩 * 纵向系数));

      // 地面高度采样IK，同时按肉肌骨离心外倾角补偿腹底最低点，绝不因大幅离心甩歪而穿模钻地
      const 地形落差 = 是否腾空最终 ? 0 : 获取局部地面高度(node.计算X, node.计算Z, 环境);
      const 外倾 = Math.abs(this._节点离心倾角[i]);
      const 贴地等效Y缩放 = Math.max(
        node.缩放Y * 0.72,
        Math.sin(外倾) * node.缩放X * 0.56 + Math.cos(外倾) * node.缩放Y * 0.72
      );
      const 腹底贴地半径 = node.基准半径 * 贴地等效Y缩放;
      const 腾空浮动 = 是飞天
        ? 悬空基准高 + Math.sin(时间 * 9 + u * 3.8) * 0.14
        : 是否腾空最终
          ? Math.sin(时间 * 9 + u * 3.6) * 0.08
          : 0;
      node.计算Y = 地形落差 + 腹底贴地半径 + node.骨桥高 + 腾空浮动;
    }

    if (this.漂移触点组[0]) {
      this.漂移触点组[0].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[骨数 - 2].骨桥高 < 0.34;
    }
    if (this.漂移触点组[1]) {
      this.漂移触点组[1].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[1].骨桥高 < 0.16;
    }

    // ---------------------------------------------------------
    // 4. 驱动22级脊柱骨切线朝向与肌肉子骨离心剪切挤压形变
    // ---------------------------------------------------------
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const 前 = this.脊柱节点[Math.max(0, i - 1)];
      const 后 = this.脊柱节点[Math.min(骨数 - 1, i + 1)];
      const dx = 前.计算X - 后.计算X;
      const dy = 前.计算Y - 后.计算Y;
      const dz = 前.计算Z - 后.计算Z;
      const horiz = Math.max(0.05, Math.hypot(dx, dz));

      node.脊柱骨.position.set(node.计算X, node.计算Y, node.计算Z);
      node.脊柱骨.rotation.y = Math.atan2(dx, Math.max(0.05, dz));
      node.脊柱骨.rotation.x = -Math.atan2(dy, horiz);
      const 节点侧倾 = this.采样滞后转向(node.u * 头尾总延迟);
      node.脊柱骨.rotation.z = -节点侧倾 * 0.42;

      // 肉肌子骨本身顺着离心方向甩出与歪斜压扁，打破塑料管刚性感
      node.肉肌骨.position.set(this._节点甩肉偏[i], 0, 0);
      node.肉肌骨.rotation.set(0, 0, this._节点离心倾角[i]);
      node.肉肌骨.scale.set(node.缩放X, node.缩放Y, 1.0);
    }

    // 头部黑口钩与粘液吸地垫随两段式锚定状态联动
    if (this.左口钩 && this.右口钩) {
      // 头部不动阶段（0..0.46）：口钩向下深扎咬死路面；头部前推阶段（0.58..0.88）：口钩往前探张准备再咬
      const 口钩俯角 = p < 0.48
        ? 0.48 + 0.12 * Math.sin(p * Math.PI * 4)
        : 0.05 + 0.35 * Math.sin(((p - 0.48) / 0.52) * Math.PI);
      const 口钩张开 = p >= 0.56 && p <= 0.90 ? 0.30 : 0.10;
      this.左口钩.rotation.x = 口钩俯角;
      this.右口钩.rotation.x = 口钩俯角;
      this.左口钩.rotation.y = -口钩张开;
      this.右口钩.rotation.y = 口钩张开;
    }
    if (this.大嘴) {
      const 吸吮 = Math.max(0, Math.sin(this.波相));
      this.大嘴.scale.set(1.25 + 吸吮 * 0.45, 0.85 + (加速中 ? 0.45 : 吸吮 * 0.35), 0.9);
    }
    if (this.前粘液垫) {
      const 粘摊 = 1.0 + 头压扁 * 0.38;
      this.前粘液垫.scale.set(粘摊, 1.0, 粘摊 * 1.15);
    }
    if (this.后粘液垫) {
      const 粘摊 = 1.0 + 尾压扁 * 0.42;
      this.后粘液垫.scale.set(粘摊, 1.0, 粘摊 * 1.2);
    }

    // ---------------------------------------------------------
    // 5. 世界空间向后拖尾奶油白肥蛆分段残影（精确镜像拱腰桥骨架姿态）
    // ---------------------------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    this._临时逆模型四元数.copy(_临时模型四元数).invert();
    this._临时后向向量.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速度 = 速度 < 8 ? 12 : 速度 < 30 ? 4.5 : 2.0;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);

        this._临时前向向量.copy(g.世界坐标);
        this.模型组.worldToLocal(this._临时前向向量);
        g.mesh.position.copy(this._临时前向向量);
        g.mesh.quaternion.copy(this._临时逆模型四元数).multiply(g.世界四元数);
        const 缩 = 1.0 - 进度 * 0.12;
        g.mesh.scale.set(缩, 缩, 缩);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 速度 > 12 || 是大喷 || 是双喷 || 是小喷;
    const 采样间隔 = 是大喷 ? 0.018 : 是双喷 ? 0.025 : 0.036;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        for (let s = 0; s < 10; s++) {
          const idx = Math.min(骨数 - 1, Math.round((s / 9) * (骨数 - 1)));
          const src = this.脊柱节点[idx];
          可用.节列表[s].position.set(src.计算X, src.计算Y, src.计算Z);
          可用.节列表[s].scale.set(src.缩放X, src.缩放Y * 0.85, 1.05 * 胖 / Math.max(0.5, 胖));
        }

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(this._临时后向向量, 0.32);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(this._临时后向向量);
        可用.材质.color.setHex(是大喷 ? 0xfde68a : 0xfef3c7);
        可用.初始透明度 = 是大喷 ? 0.40 : 是双喷 ? 0.32 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.24 : 0.19;
      }
    }

    // ---------------------------------------------------------
    // 6. 预览模式局部喷屎效果（顺着真实尾巴末端骨骼坐标与歪斜方向喷射，绝不留原地）
    // ---------------------------------------------------------
    const 尾节 = this.脊柱节点[骨数 - 1];
    const 喷泉胜利 = 是冲线;
    if (!环境 && (加速中 || 喷泉胜利) && 尾节) {
      this.预览屎发射计时 += 安全增量;
      const 发射间隔 = 喷泉胜利 ? 0.032 : 是大喷 ? 0.042 : 是双喷 ? 0.062 : 0.092;
      if (this.预览屎发射计时 >= 发射间隔) {
        this.预览屎发射计时 = 0;
        const 闲屎 = this.预览屎块池.find((s) => s.life <= 0) || this.预览屎块池[0];
        const 尾角Y = 尾节.脊柱骨.rotation.y;
        const 尾后X = -Math.sin(尾角Y);
        const 尾后Z = -Math.cos(尾角Y);
        const 尾侧X = Math.cos(尾角Y);
        const 尾侧Z = -Math.sin(尾角Y);
        const 甩肉X = this._节点甩肉偏[骨数 - 1] || 0;
        const 喷点X = 尾节.计算X + 甩肉X + 尾后X * 0.14;
        const 喷点Y = 尾节.计算Y + 0.04;
        const 喷点Z = 尾节.计算Z + 尾后Z * 0.14;

        if (喷泉胜利) {
          // 冲线胜利：从翘起摇摆的肥屁股末端朝天喷射喷泉粑粑！
          闲屎.x = 喷点X + (Math.random() - 0.5) * 0.16;
          闲屎.y = 喷点Y + 0.12;
          闲屎.z = 喷点Z + (Math.random() - 0.5) * 0.16;
          闲屎.vx = (Math.random() - 0.5) * 3.2 + 尾后X * 1.4;
          闲屎.vy = 9.2 + Math.random() * 4.5;
          闲屎.vz = (Math.random() - 0.5) * 3.2 + 尾后Z * 1.4;
          闲屎.maxLife = 0.95 + Math.random() * 0.35;
        } else {
          const 射速 = (是大喷 ? 9.5 : 是双喷 ? 7.5 : 5.8) + Math.random() * 2.5;
          const 侧散 = (Math.random() - 0.5) * 2.2;
          闲屎.x = 喷点X + 尾侧X * (Math.random() - 0.5) * 0.14;
          闲屎.y = 喷点Y;
          闲屎.z = 喷点Z + 尾侧Z * (Math.random() - 0.5) * 0.14;
          闲屎.vx = 尾后X * 射速 + 尾侧X * 侧散;
          闲屎.vy = 1.8 + Math.random() * 2.2;
          闲屎.vz = 尾后Z * 射速 + 尾侧Z * 侧散;
          闲屎.maxLife = 0.48 + Math.random() * 0.22;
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
        if (s.y < 0.06) {
          s.y = 0.06;
          s.vy = Math.abs(s.vy) * 0.15;
          s.vx *= 0.6;
          s.vz *= 0.6;
        }
        const k = Math.max(0, s.life / s.maxLife);
        s.mesh.visible = s.life > 0;
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.x += s.rx * 安全增量;
        s.mesh.rotation.y += s.ry * 安全增量;
        const 扁 = s.y <= 0.07 ? 1.45 : 1.0;
        const 压 = s.y <= 0.07 ? 0.55 : 1.0;
        s.mesh.scale.set(k * 扁, k * 压, k * 扁);
      } else {
        s.life = 0;
        s.mesh.visible = false;
      }
    }
  }
}

// ------------------------------------------
// 6. 黄色史莱姆高精度实现 (半透明粘稠软泥贴地快速滑行，无骨无腿无轮)
// ------------------------------------------
export class 黄色史莱姆模型 extends 基类模型 {
  private 史莱姆组: THREE.Group = new THREE.Group();
  private 史莱姆体网格: THREE.Mesh | null = null;
  private 原始顶点: Float32Array = new Float32Array(0);
  private 原始UV: Float32Array = new Float32Array(0);
  private 顶点层比: Float32Array = new Float32Array(0);
  private 顶点圆角: Float32Array = new Float32Array(0);
  private 顶点接权: Float32Array = new Float32Array(0);

  private 内流液网格: THREE.Mesh | null = null;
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
  }[] = [];

  private 前脸组: THREE.Group = new THREE.Group();
  private 左眼组: THREE.Group = new THREE.Group();
  private 右眼组: THREE.Group = new THREE.Group();
  private 左瞳: THREE.Mesh | null = null;
  private 右瞳: THREE.Mesh | null = null;
  private 大嘴: THREE.Mesh | null = null;
  private 口水丝列表: {
    mesh: THREE.Mesh;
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

    // 1. 高精度连续软泥外膜（36x20网格 + 外摊湿地波浪裙边，可随漂移和速度大跨度熔化流动）
    const 径向分段 = 36;
    const 高度层数 = 20;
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
      const v = layer / 高度层数; // 0=果冻顶帽，0.84=贴地外摊液裙，1.0=平滑封底
      let y = 0.016;
      let r = 0;
      let zShift = 0;
      let 接权 = 0;

      if (v <= 0.84) {
        const t = v / 0.84;
        const 穹角 = t * Math.PI * 0.5;
        const 弧半径 = Math.sin(穹角);
        // 前圆浑饱满，后半截平缓压低收窄成贴地尖尖扁扁的黏液尾巴
        r = 1.06 * 胖 * (0.12 + 0.88 * Math.pow(弧半径, 0.78));
        if (t > 0.62) {
          const 裙摊 = (t - 0.62) / 0.38;
          r += 裙摊 * 裙摊 * 0.42 * 胖;
        }
        y = 0.02 + Math.pow(Math.cos(穹角), 0.92) * 1.16 * (0.9 + 0.1 * 胖);
        zShift = Math.sin(穹角) * 0.14 - (1 - t) * 0.05;
        接权 = Math.max(0, Math.min(1, (t - 0.42) / 0.45));
      } else {
        const tb = (v - 0.84) / 0.16;
        r = 1.48 * 胖 * (1.0 - tb);
        y = 0.016;
        zShift = 0.1 * (1.0 - tb);
        接权 = 1.0;
      }

      for (let j = 0; j <= 径向分段; j++) {
        const theta = (j / 径向分段) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const 后段 = Math.max(0, -cosT);
        // 尾巴尖尖扁扁：越往后越收尖、高度越压扁贴地并顺势拖长
        const 后尖窄 = 后段 > 0 ? 1.0 - Math.pow(后段, 1.28) * 0.86 : 1.0;
        const 后扁压 = 后段 > 0 ? 1.0 - Math.pow(后段, 1.05) * 0.76 : 1.0;
        const 纵拉比 = cosT >= 0 ? 1.24 : 1.72 + Math.pow(后段, 1.25) * 0.46;
        const 边波 = v > 0.48 && v <= 0.9 ? 1 + 0.075 * Math.sin(theta * 6 + 0.7) * ((v - 0.48) / 0.42) * 后尖窄 : 1.0;

        positions[pPtr] = sinT * r * 0.98 * 后尖窄 * 边波;
        positions[pPtr + 1] = v > 0.84 ? 0.016 : 0.018 + (y - 0.018) * 后扁压;
        positions[pPtr + 2] = cosT * r * 纵拉比 * 边波 + zShift;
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
    果冻几何.computeVertexNormals();

    const 果冻材质 = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      map: 获取史莱姆表皮纹理(),
      transparent: true,
      opacity: 0.56,
      roughness: 0.04,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      emissive: 0xeab308,
      emissiveIntensity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.史莱姆体网格 = new THREE.Mesh(果冻几何, 果冻材质);
    this.史莱姆体网格.castShadow = true;
    this.史莱姆体网格.renderOrder = 4;
    this.史莱姆组.add(this.史莱姆体网格);

    // 2. 第二层内流琥珀液团（与外膜错拍大幅晃荡，一眼看出透明皮里裹着流动液体）
    const 内径分 = 20;
    const 内层数 = 10;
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
    内液几何.computeVertexNormals();
    const 内液材质 = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.44,
      roughness: 0.08,
      clearcoat: 1.0,
      depthWrite: false,
    });
    this.内流液网格 = new THREE.Mesh(内液几何, 内液材质);
    this.内流液网格.renderOrder = 2;
    this.史莱姆组.add(this.内流液网格);

    // 3. 最里面的深橙发光内脏核球 + 12颗打旋浮动的金黄气泡
    const 内脏材 = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0xf97316,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.05,
    });
    this.内脏核 = new THREE.Mesh(new THREE.SphereGeometry(0.3 * 胖, 16, 12), 内脏材);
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
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.35;
      const dist = (0.32 + (i % 3) * 0.18) * 胖;
      const rad = 0.05 + (i % 4) * 0.024;
      const 泡 = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), 气泡材);
      const bx = Math.cos(ang) * dist * 0.9;
      const bz = Math.sin(ang) * dist * 1.12;
      const by = 0.22 + (i % 5) * 0.13;
      泡.position.set(bx, by, bz);
      泡.renderOrder = 3;
      this.史莱姆组.add(泡);
      this.气泡列表.push({
        mesh: 泡,
        基准X: bx,
        基准Y: by,
        基准Z: bz,
        相位: i * 1.17,
        飘速: 2.5 + (i % 3) * 0.7,
        半径: rad,
      });
    }

    // 4. 正面一大一小黑亮圆溜豆豆眼 + 歪咧软嘴 + 4根甩动拉丝黄口水
    const 豆豆眼材 = new THREE.MeshPhysicalMaterial({
      color: 0x0c0d10,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const 高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 嘴腔材 = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.5 });
    const 口水材 = new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.85,
      roughness: 0.05,
      clearcoat: 1.0,
    });

    this.前脸组.position.set(0, 0.52, 0.94 * 胖);
    this.史莱姆组.add(this.前脸组);

    this.左眼组.position.set(0.28 * 胖, 0.18, 0.08);
    this.左瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.165 * 胖, 14, 12), 豆豆眼材);
    this.左瞳.scale.set(0.84, 1.32, 0.68);
    const 左点光 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * 胖, 8, 6), 高光材);
    左点光.position.set(-0.042 * 胖, 0.058 * 胖, 0.11 * 胖);
    this.左瞳.add(左点光);
    this.左眼组.add(this.左瞳);
    this.前脸组.add(this.左眼组);

    this.右眼组.position.set(-0.27 * 胖, 0.11, 0.07);
    this.右瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.122 * 胖, 14, 12), 豆豆眼材);
    this.右瞳.scale.set(0.86, 1.24, 0.68);
    const 右点光 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * 胖, 8, 6), 高光材);
    右点光.position.set(-0.032 * 胖, 0.045 * 胖, 0.085 * 胖);
    this.右瞳.add(右点光);
    this.右眼组.add(this.右瞳);
    this.前脸组.add(this.右眼组);

    this.大嘴 = new THREE.Mesh(new THREE.SphereGeometry(0.26 * 胖, 14, 10), 嘴腔材);
    this.大嘴.scale.set(1.42, 0.54, 0.65);
    this.大嘴.position.set(0.02, -0.14, 0.12);
    this.大嘴.rotation.z = -0.14;
    this.前脸组.add(this.大嘴);

    const 口水点X = [-0.18 * 胖, -0.05 * 胖, 0.07 * 胖, 0.19 * 胖];
    for (let i = 0; i < 4; i++) {
      const 丝 = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * 胖, 0.01 * 胖, 0.26, 7), 口水材);
      丝.position.set(口水点X[i], -0.15, 0.24);
      this.前脸组.add(丝);
      this.口水丝列表.push({
        mesh: 丝,
        侧X: 口水点X[i],
        长倍率: i === 1 || i === 2 ? 1.24 : 0.92,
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

    // 7. 地面暂留亮黄粘液摊痕池（贴地留下扁平渐融黄色摊印，居中不左右乱甩）
    const 残滩几何 = new THREE.CylinderGeometry(1.02 * 胖, 1.18 * 胖, 0.03, 22);
    残滩几何.scale(1.12, 1.0, 1.32);
    残滩几何.translate(0, 0.016, 0);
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
    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头' || this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天;

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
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

    const 目标跟随权 = 环境 && 速度 > 3.5 && !倒车中 && !是否腾空最终 && !是冲线 && !是复位 ? Math.min(1, (速度 - 2.5) / 6.5) : 0;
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

    const 合成侧滑 = !环境 && this.当前动作 === '拐弯歪身子' ? 侧偏 * 0.65 : 0;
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

    // 表面液浪与表皮流光滚动速率
    const 滑波速 = (有效速度 > 0.3 ? 7.4 + Math.min(有效速度, 90) * 0.56 : 3.6) * (是大喷 ? 1.48 : 是双喷 ? 1.3 : 是小喷 ? 1.15 : 1.0);
    this.滑波相 += 安全增量 * 滑波速;
    this.漂波相 += 安全增量 * (6.5 + 漂移强度 * 10.5);
    this.液纹V = (this.液纹V + 安全增量 * (0.28 + Math.min(1.85, 有效速度 * 0.028) + (加速中 ? 0.55 : 0) + 漂移强度 * 0.35)) % 1;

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

    if (是急刹) {
      纵向拉长 = -0.32 - Math.max(0, -纵涌) * 0.15;
      高度压扁 = -0.36;
      额外摊宽 += 0.3;
      前推堆高 = 0.32;
    } else if (是起步) {
      const 周期 = this.动作计时 % 3.0;
      if (周期 < 1.0) {
        高度压扁 = 0.32 + Math.sin(时间 * 24) * 0.10 * 弹跳度;
        额外摊宽 += 0.28;
      } else if (周期 < 2.0) {
        抖动横 += Math.sin(时间 * 14) * 0.36 * 弹跳度;
        高度压扁 = 0.16 * Math.sin(时间 * 18);
      } else {
        纵向拉长 = 0.36;
        前推堆高 = -0.18;
        抖动横 += Math.sin(时间 * 28) * 0.14;
      }
    } else if (是飞天) {
      弹跳高 = Math.max(0.75, 环境?.飞行高度 ?? 1.02) + Math.sin(时间 * 4.8) * 0.16;
      翻滚绕Z = Math.sin(时间 * 3.8) * 0.14;
      高度压扁 = -0.24 + Math.sin(时间 * 9.5) * 0.08;
      额外摊宽 = 0.16;
    } else if (是攻击) {
      抖动横 += -攻向 * 攻蓄力 * 0.18 + 攻向 * 攻出击 * 0.28;
      高度压扁 = 攻蓄力 * 0.18 - 攻出击 * 0.08;
      额外摊宽 = 攻蓄力 * 0.16;
      翻滚绕Z = 0;
    } else if (是复位) {
      // 抛物线飞回跑道中间，啪唧砸成一大摊流黄泥饼 -> 哆嗦回弹耸成布丁塔恢复
      const 位 = 环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          抖动横 += -1.75 * (1 - e);
          弹跳高 = Math.sin(p * Math.PI) * 1.75;
        }
        高度压扁 = -0.26 * Math.sin(p * Math.PI);
        纵向拉长 = -0.14;
        扭转绕Y = (1 - e) * 0.8;
      } else if (位 < 0.84) {
        const s = Math.sin(((位 - 0.68) / 0.16) * Math.PI);
        高度压扁 = 0.64 * s;
        额外摊宽 += 0.80 * s;
        纵向拉长 = 0.34 * s;
      } else {
        const w = (位 - 0.84) / 0.16;
        const 弹 = Math.sin(w * Math.PI * 2.2) * Math.exp(-w * 2.4);
        弹跳高 = Math.max(0, 弹) * 0.48;
        高度压扁 = -弹 * 0.30;
        扭转绕Y = (1 - w) * Math.PI * 0.4;
      }
    } else if (是打晕) {
      const 晕频 = this.当前动作 === '撞车震飞' ? 20 : 12;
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
      } else {
        const d = (跳相 - 0.68) / 0.32;
        const 扁度 = Math.sin(d * Math.PI);
        弹跳高 = 0;
        高度压扁 = 0.58 * 扁度;
        额外摊宽 += 0.62 * 扁度;
        纵向拉长 = 0.24 * 扁度;
      }
    } else if (this.当前动作 === '趴着不动') {
      const 呼吸 = Math.sin(时间 * 2.5) * 0.085 * 弹跳度;
      高度压扁 = 呼吸;
      额外摊宽 += Math.max(0, 呼吸) * 0.8;
    }

    // 【重创！受击形变：软泥整坨挨炸猛压扁飞溅，果冻肉浪往受击侧斜歪】
    if (重创.激活) {
      抖动横 += 重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.22;
      高度压扁 += 重创.扁压 * 0.46;
      额外摊宽 += 重创.扁压 * 0.56;
      翻滚绕Z += -重创.推向 * 0.34 * 重创.包络 + 重创.震波 * 0.16;
    }

    const 高倍 = Math.max(0.36, 1.0 - 高度压扁);
    const 长倍 = Math.max(0.65, 1.0 + 纵向拉长);
    const 尾拖长倍 = Math.max(0.7, 长倍 * (1 + 速度拉伸 * 0.36));
    const 体保摊宽 = 1.0 / Math.sqrt(Math.max(0.42, 高倍 * (1 + 速度拉伸 * 0.42)));
    const 宽倍 = Math.max(0.74, 体保摊宽 + 额外摊宽);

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
    // 1. 外层半透明液膜：
    //    - 速度越快拉得越长，尖尖扁扁的尾巴越发细长贴地；
    //    - 冲刺：重心前移，前面相对拱起凸高，后半截略低收薄；
    //    - 漂移：脑袋往漂移方向靠并隆起，尖扁尾巴沿着之前行驶轨迹拖拽！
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
      const v = this.顶点层比[i];
      const theta = this.顶点圆角[i];
      const 接权 = this.顶点接权[i];

      const nz = Math.max(-1, Math.min(1, oz / (oz >= 0 ? 1.85 * 胖 : 2.65 * 胖)));
      const ntHead = Math.max(0, Math.min(1, (nz + 0.16) / 1.06));
      const 前靠权 = ntHead * ntHead * (3 - 2 * ntHead);
      const ntTail = Math.max(0, Math.min(1, (-nz + 0.04) / 1.04));
      const 后尾权 = ntTail * ntTail * (3 - 2 * ntTail);
      const 顶权 = Math.max(0, Math.min(1, oy / 1.16));

      // 流动液面波纹
      const 行进纵波 = Math.sin(this.滑波相 - nz * 4.4) * (0.045 + Math.min(0.055, 有效速度 * 0.0008)) * 弹跳度 * (1 - 后尾权 * 0.45);
      const 环涌波 =
        Math.sin(this.漂波相 - nz * 3.4 + Math.cos(theta * 2) * 1.1) *
        (0.022 + 漂移强度 * 0.068) *
        弹跳度 *
        (0.25 + 顶权 * 0.75) *
        (1 - 后尾权 * 0.4);
      const 裙边拍浪 =
        接权 > 0.1
          ? Math.sin(this.滑波相 * 1.15 - nz * 3.8 + Math.cos(theta * 4) * 1.2) *
            (0.11 + 漂移强度 * 0.13) *
            接权 *
            弹跳度 *
            (1 - 后尾权 * 0.7)
          : 0;

      // 高速时尖扁尾巴更收窄、更贴地压扁
      const 速度尾尖削 = 1.0 - Math.pow(后尾权, 1.15) * Math.min(0.45, 速度拉伸 * 0.36);
      const 速度尾扁削 = 1.0 - Math.pow(后尾权, 1.05) * Math.min(0.48, 速度拉伸 * 0.38);
      const 截宽 = (宽倍 + 裙边拍浪 * 0.65) * 速度尾尖削;
      let px = ox * 截宽;
      let py = oy * 高倍 * 速度尾扁削 + 行进纵波 + 环涌波;
      let pz = oz >= 0 ? oz * (1 + 纵向拉长 * 0.62) : oz * 尾拖长倍;

      if (oz < 0 && this.轨迹跟随权 > 0.005) {
        const 后距 = -pz;
        this.查局部轨迹(后距, 轨点);
        const 切斜 = Math.max(-0.38, Math.min(0.38, -轨点.斜率x * 0.45));
        px += 轨点.x;
        pz = 轨点.z + ox * 截宽 * 切斜 * 0.55;
      }

      // 冲刺重心前移 & 前面相对凸起（前后半截在oz=0处完全连续过渡）
      if (冲刺前涌 > 0) {
        const 拱峰 = Math.pow(前靠权, 1.15);
        py *= 1.0 + 冲刺前涌 * (拱峰 * 0.7 - 后尾权 * 0.3);
        pz += 冲刺前涌 * (0.22 + 顶权 * 0.34 * (1 - 后尾权 * 0.6) + 前靠权 * 0.24);
        px *= 1.0 - 前靠权 * 冲刺前涌 * 0.1;
      }

      if (前推堆高 > 0) {
        py *= 1.0 + Math.max(0, nz) * 前推堆高 * 1.2;
        pz += oy * 0.42 * 前推堆高;
      }

      // 漂移：脑袋重心朝着漂移的方向靠并且相对微凸；尖扁尾巴沿着之前的真实轨迹滑行
      const 靠强 = Math.abs(头靠);
      if (靠强 > 0.01) {
        px += 前靠权 * (0.34 + 0.42 * 顶权) * 头靠;
        pz += 前靠权 * 靠强 * 0.16;
        py *= 1.0 + 前靠权 * 靠强 * 0.22 * (0.38 + 0.62 * 顶权);
      }

      px += 抖动横 * 顶权;

      // 捣乱攻击：史莱姆脑袋直接向上化形拉长并猛变出一颗巨大平头黄软泥大锤横砸对手！
      if (是攻击 && v < 0.56) {
        const uHead = (0.56 - v) / 0.56; // 0=肩颈过渡, 1=最顶锤头顶盖
        const 化锤权 = Math.min(1, 攻蓄力 * 0.72 + 攻出击 * 1.15);
        const 锤柄缩 = uHead < 0.58 ? Math.sin((uHead / 0.58) * Math.PI) * 0.52 : 0;
        const 锤头涨 = 平滑阶跃(0.50, 0.70, uHead) * Math.sin(Math.min(1, Math.max(0.18, (1.0 - uHead) / 0.36)) * Math.PI * 0.5);
        const 锤头方棱 = 1.0 + 锤头涨 * 0.22 * (Math.pow(Math.abs(Math.sin(theta)), 2.5) + Math.pow(Math.abs(Math.cos(theta)), 2.5));
        const 锤水平移 = (-攻向 * 0.68 * 攻蓄力 + 攻向 * 1.88 * 攻出击) * Math.pow(uHead, 1.12);
        const 锤高抬 = (0.56 * Math.sin(uHead * Math.PI * 0.55) * 攻蓄力 + 0.44 * Math.sin(uHead * Math.PI * 0.62) * 攻出击) * 胖;
        const 锤桶高度 = uHead > 0.55 ? (uHead - 0.76) * 0.62 * 化锤权 * 胖 : 0;

        px = px * (1 - 锤柄缩 * 化锤权) * (1 + 锤头涨 * 1.12 * 化锤权 * 锤头方棱) + 锤水平移;
        pz = pz * (1 - 锤柄缩 * 化锤权) * (1 + 锤头涨 * 0.64 * 化锤权 * 锤头方棱);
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
      if (!是否腾空最终 && 弹跳高 <= 0.02 && v > 0.7) {
        py = Math.max(坡高 + 0.014, py);
      }

      arr[p3] = px;
      arr[p3 + 1] = py;
      arr[p3 + 2] = pz;

      // 实时滚动表皮液体流光纹
      uvArr[p2] = this.原始UV[p2] + Math.sin(this.滑波相 * 0.45 + nz * 2) * 0.04;
      uvArr[p2 + 1] = this.原始UV[p2 + 1] - this.液纹V;
    }
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    geom.computeVertexNormals();

    // ---------------------------------------------------------
    // 2. 第二层内流琥珀液团 + 深橙内脏核 + 气泡（随冲刺重心前移凸起、随漂移前靠）
    // ---------------------------------------------------------
    const 中地高 = 高中;
    const 核前涌Z = Math.max(0, 冲刺前涌) * 0.58;
    const 核前高Y = Math.max(0, 冲刺前涌) * 0.16 + Math.abs(头靠) * 0.06;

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
        const 浪 = Math.sin(this.漂波相 * 1.15 + Math.cos(th * 2) * 2 + 层 * 4) * (0.05 + 漂移强度 * 0.07) * 弹跳度;
        const 前流比 = Math.max(0, Math.min(1, oz / (0.85 * 胖) + 0.35));
        const 内宽收 = Math.min(1.06, 宽倍 * 0.88);
        const 泡浪 = 层 < 0.48 ? Math.max(0, 1 - 层 / 0.48) : 0;
        const 锤涌X = 是攻击 && 泡浪 > 0 ? (-攻向 * 0.56 * 攻蓄力 + 攻向 * 1.56 * 攻出击) * Math.pow(泡浪, 1.15) : 0;
        const 锤涌Y = 是攻击 && 泡浪 > 0 ? (0.48 * 攻蓄力 + 0.36 * 攻出击) * 泡浪 : 0;
        const 锤涌头 = 是攻击 && 层 < 0.24 ? (1 + (攻蓄力 * 0.55 + 攻出击 * 0.95) * Math.sin((1 - 层 / 0.24) * Math.PI * 0.75)) : 1.0;
        const ix = ox * (内宽收 + 浪) * 锤涌头 + 前流比 * 头靠 * 0.24 + 抖动横 * 0.65 + 锤涌X;
        const iy = Math.max(0.08, oy * 高倍 * (1 + Math.max(0, 冲刺前涌) * 前流比 * 0.42) + 浪 * 0.8 + 弹跳高 + 中地高 + 锤涌Y);
        const iz = (oz >= 0 ? oz * (1 + 纵向拉长 * 0.54) : oz * Math.min(1.55, 尾拖长倍 * 0.76)) + 核前涌Z * 0.65 + (是急刹 ? 0.22 : -纵涌 * 0.1);
        内arr[p3] = ix;
        内arr[p3 + 1] = iy;
        内arr[p3 + 2] = iz;
      }
      内pos.needsUpdate = true;
      内几.computeVertexNormals();
    }

    if (this.内脏核) {
      const 核X = 头靠 * 0.26 + 抖动横 * 0.65 + (重创.激活 ? 重创.推向 * 0.22 * 重创.包络 : 0);
      const 核Y = Math.max(0.18, 0.44 * 高倍 + 核前高Y + 弹跳高 + 中地高 + Math.sin(时间 * 8.5) * 0.055 * 弹跳度);
      const 核Z = -0.04 + 核前涌Z + (是急刹 ? 0.28 : -纵涌 * 0.14);
      this.内脏核.position.set(核X, 核Y, 核Z);
      this.内脏核.scale.set(
        1.05 + 额外摊宽 * 0.35,
        Math.max(0.55, 0.85 * 高倍 + Math.max(0, 冲刺前涌) * 0.22),
        1.22 + Math.max(0, 纵向拉长) * 0.38
      );
      this.内脏核.rotation.set(-Math.max(0, 冲刺前涌) * 0.18 + 纵涌 * 0.2, 头靠 * 0.2 + 扭转绕Y * 0.6, -头靠 * 0.12 + 翻滚绕Z * 0.4);
    }

    for (const b of this.气泡列表) {
      const 涡角 = Math.sin(时间 * 1.6 + b.相位) * 0.35 + 漂移强度 * 0.35 * Math.sin(时间 * 2.4 + b.相位);
      const cs = Math.cos(涡角);
      const sn = Math.sin(涡角);
      const 旋X = b.基准X * cs - b.基准Z * sn;
      const 旋Z = b.基准X * sn + b.基准Z * cs;
      const 漂浮 = Math.sin(时间 * b.飘速 + b.相位) * 0.095 * 弹跳度;
      const 泡前比 = Math.max(0, Math.min(1, 旋Z / (0.8 * 胖) + 0.3));
      const bx = 旋X * 宽倍 * 0.86 + 泡前比 * 头靠 * 0.22 + Math.cos(时间 * 3.5 + b.相位) * 0.045 + 抖动横 * 0.45;
      const by = Math.max(0.1, (b.基准Y + 漂浮) * 高倍 + 泡前比 * Math.max(0, 冲刺前涌) * 0.22 + 弹跳高 + 中地高);
      const bz = 旋Z * 长倍 + 核前涌Z * 0.55 + (是急刹 ? 0.18 : 0);
      b.mesh.position.set(bx, by, bz);
      const 泡缩 = 1 + Math.sin(时间 * 5.6 + b.相位) * 0.16 + (重创.激活 ? Math.abs(重创.震波) * 0.42 : 0);
      b.mesh.scale.setScalar(泡缩);
    }

    // ---------------------------------------------------------
    // 3. 前脸随着凸起的额头和漂移方向往前靠
    // ---------------------------------------------------------
    const 头探X = 头靠 * 0.44 + 抖动横 * 0.55;
    const 头探Z = 0.88 * 胖 * (1 + 纵向拉长 * 0.52) + Math.max(0, 冲刺前涌) * 0.44 + Math.abs(头靠) * 0.14;
    const 头Y = Math.max(0.24, 0.52 * 高倍 * (1 + Math.max(0, 冲刺前涌) * 0.34 + Math.abs(头靠) * 0.12)) + 弹跳高 + 高前 * 0.85;
    this.前脸组.position.set(头探X, 头Y, 头探Z);
    this.前脸组.rotation.set(
      是急刹 ? -0.26 : 加速中 ? 0.12 : 0,
      头靠 * 0.32 + 扭转绕Y * 0.8 + 攻向 * (攻出击 * 0.42 - 攻蓄力 * 0.28),
      -头靠 * 0.14 + 翻滚绕Z * 0.5 - 攻向 * 0.24 * 攻出击
    );

    if (this.左瞳 && this.右瞳) {
      if (是打晕 || 重创.激活) {
        this.左瞳.position.set(Math.cos(时间 * 16) * 0.055, Math.sin(时间 * 16) * 0.055, 0);
        this.右瞳.position.set(Math.cos(-时间 * 18) * 0.045, Math.sin(-时间 * 18) * 0.045, 0);
      } else {
        const 眼盯 = 侧偏 * 0.05;
        this.左瞳.position.set(眼盯, Math.sin(时间 * 4) * 0.015, 0);
        this.右瞳.position.set(眼盯 * 0.85, -Math.sin(时间 * 4) * 0.012, 0);
      }
      const 瞳张 = 重创.激活 ? 1.45 : 加速中 ? 1.24 : 是急刹 ? 0.72 : 1.0;
      this.左眼组.scale.set(重创.激活 ? 1.32 : 1, 瞳张, 1);
      this.右眼组.scale.set(重创.激活 ? 0.75 : 1, 瞳张 * (重创.激活 ? 1.22 : 1), 1);
    }

    const 张嘴度 = (重创.激活 ? 1.78 + Math.abs(重创.震波) * 0.35 : 加速中 ? 1.42 + Math.sin(时间 * 18) * 0.18 : 是急刹 ? 0.65 : 是冲线 ? 1.56 : 1.0 + Math.sin(时间 * 3.8) * 0.16);
    if (this.大嘴) {
      this.大嘴.scale.set(1.42 + 额外摊宽 * 0.25 + (重创.激活 ? 0.32 : 0), 0.54 * 张嘴度, 0.65);
    }
    for (const k of this.口水丝列表) {
      const 拉丝长 = (0.92 + 张嘴度 * 0.45 + 漂移强度 * 0.28 + Math.sin(时间 * 9 + k.相位) * 0.18) * k.长倍率;
      const 口水摆 = Math.sin(时间 * 8 + k.相位) * (0.14 + 漂移强度 * 0.16 + (重创.激活 ? 0.45 : 0));
      k.mesh.position.set(k.侧X, -0.14 - 拉丝长 * 0.05, 0.24);
      k.mesh.scale.set(1 / Math.sqrt(Math.max(0.45, 拉丝长)), 拉丝长, 1 / Math.sqrt(Math.max(0.45, 拉丝长)));
      k.mesh.rotation.z = 口水摆;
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
    const 贴地状态 = !是否腾空最终 && !是冲线 && !是复位 && 弹跳高 < 0.08;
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
        const 后飘速度 = 速度 < 3 ? 8.5 : 0;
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

function 横向摊宽量(x: number): number {
  return Math.max(0, Math.min(1.2, x));
}

// ==========================================
// 7. 轮椅大圣模型 (霍金瘫坐猴子 + 极速手摇轮椅 + 翘头狂飙)
// ==========================================
const _手轮目标点 = new THREE.Vector3();
const _肩本地向量 = new THREE.Vector3();
const _肘方向向量 = new THREE.Vector3();
const _极轴向量 = new THREE.Vector3();
const _垂直极轴 = new THREE.Vector3();
const _手腕点 = new THREE.Vector3();
const _肘关节世界点 = new THREE.Vector3();
const _正Y轴 = new THREE.Vector3(0, 1, 0);
const _正Z轴 = new THREE.Vector3(0, 0, 1);
const _火花方向 = new THREE.Vector3();

export class 轮椅大圣模型 extends 基类模型 {
  private 轮椅枢纽: THREE.Group = new THREE.Group();
  private 左大轮旋: THREE.Group = new THREE.Group();
  private 右大轮旋: THREE.Group = new THREE.Group();
  private 左前叉: THREE.Group = new THREE.Group();
  private 右前叉: THREE.Group = new THREE.Group();
  private 左前轮旋: THREE.Group = new THREE.Group();
  private 右前轮旋: THREE.Group = new THREE.Group();
  private 左虚影环: THREE.Mesh | null = null;
  private 右虚影环: THREE.Mesh | null = null;
  private 虚影环材: THREE.MeshBasicMaterial | null = null;
  private 左火花环: THREE.Mesh | null = null;
  private 右火花环: THREE.Mesh | null = null;
  private 火花环材: THREE.MeshBasicMaterial | null = null;
  private 轮子火花池: {
    mesh: THREE.Mesh;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    粗度: number;
    长度: number;
  }[] = [];
  private 轮子火花计时 = 0;

  // 手臂极快旋转产生的多片模糊扫掠轨迹
  private 左轨迹片: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[] = [];
  private 右轨迹片: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[] = [];

  private 猴躯组: THREE.Group = new THREE.Group();
  private 上身组: THREE.Group = new THREE.Group();
  private 头部组: THREE.Group = new THREE.Group();
  private 舌头网格: THREE.Mesh | null = null;
  private 红领巾飘带左: THREE.Mesh | null = null;
  private 红领巾飘带右: THREE.Mesh | null = null;
  private 盖腿毯网格: THREE.Mesh | null = null;
  private 左腿组: THREE.Group = new THREE.Group();
  private 右腿组: THREE.Group = new THREE.Group();
  private 猴尾段: THREE.Group[] = [];

  private 肩枢左: THREE.Group = new THREE.Group();
  private 肘枢左: THREE.Group = new THREE.Group();
  private 猴手左: THREE.Group = new THREE.Group();
  private 左二头肌: THREE.Mesh | null = null;
  private 左前臂肌: THREE.Mesh | null = null;
  private 左金箍棒: THREE.Group | null = null;

  private 肩枢右: THREE.Group = new THREE.Group();
  private 肘枢右: THREE.Group = new THREE.Group();
  private 猴手右: THREE.Group = new THREE.Group();
  private 右二头肌: THREE.Mesh | null = null;
  private 右前臂肌: THREE.Mesh | null = null;
  private 右金箍棒: THREE.Group | null = null;

  private 紧绷肌材: THREE.MeshStandardMaterial | null = null;

  private 手摇相位 = 0;
  private 轮转角 = 0;
  private 惯性 = new 角色惯性器();

  private 残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    轮椅角X: number;
    轮椅角Z: number;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
    左影轮: THREE.Group;
    右影轮: THREE.Group;
    左影臂: THREE.Group;
    右影臂: THREE.Group;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('monkey', '轮椅大圣', '');
    this.参数 = { 体格大小: 1.0, 手摇倍率: 1.4, 歪头程度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '手摇倍率', 名称: '手摇转速倍率', 类型: '数字', 最小值: 0.6, 最大值: 2.5, 步长: 0.1, 默认值: 1.4 },
      { 键: '歪头程度', 名称: '瘫坐歪头幅度', 类型: '数字', 最小值: 0.4, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    // 猴子身板大一号，威风又滑稽地塞满整台轮椅
    const m = 1.24;
    const 后轮半径 = 0.62 * k;
    const 后轴Z = -0.34 * k;
    const 前轮半径 = 0.18 * k;
    const 前轴相对Z = 1.08 * k;
    const 轮距半宽 = 0.84 * k;
    const 手推圈半宽 = 0.93 * k;
    const 手推圈半径 = 0.49 * k;

    this.轮椅枢纽 = new THREE.Group();
    this.轮椅枢纽.position.set(0, 后轮半径, 后轴Z);
    this.模型组.add(this.轮椅枢纽);

    // 材质（按物理粗糙度/金属度分层）
    const 钢管黑钛材 = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.36, metalness: 0.78 });
    const 亮银铬材 = new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.18, metalness: 0.92 });
    const 橡胶胎材 = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.9, metalness: 0.04 });
    const 坐垫皮材 = new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 0.78, metalness: 0.06 });
    const 护板贴花材 = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.25 });
    const 猴毛棕材 = new THREE.MeshStandardMaterial({ color: 0x8b5220, roughness: 0.86, metalness: 0.03 });
    this.紧绷肌材 = new THREE.MeshStandardMaterial({
      color: 0x9b5a24,
      emissive: 0x5c1d0c,
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.05,
    });
    const 猴皮桃材 = new THREE.MeshStandardMaterial({ color: 0xf1c286, roughness: 0.68, metalness: 0.02 });
    const 金箍材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.9,
    });
    const 破毯红材 = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92, metalness: 0.02 });
    const 眼白材 = new THREE.MeshStandardMaterial({ color: 0xfef9e7, roughness: 0.3, metalness: 0.02 });
    const 黑瞳材 = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.25, metalness: 0.1 });
    const 舌头材 = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5, metalness: 0.04 });
    const 眼镜框材 = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.32, metalness: 0.75 });
    const 镜片材 = new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.38,
      roughness: 0.1,
      metalness: 0.2,
    });

    // -----------------------------------------
    // 一、加宽加深钢架轮椅与防穿模高靠背
    // -----------------------------------------
    const 座椅Y = 0.06 * k;
    const 车架组 = new THREE.Group();
    this.轮椅枢纽.add(车架组);

    // 坐垫加宽加深，稳托大号猴子
    const 坐垫 = new THREE.Mesh(new THREE.BoxGeometry(0.98 * k, 0.09 * k, 0.92 * k), 坐垫皮材);
    坐垫.position.set(0, 座椅Y, 0.08 * k);
    坐垫.castShadow = true;
    车架组.add(坐垫);

    // 折叠 X 支架
    for (const dir of [-1, 1]) {
      const X管 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.84 * k, 10), 亮银铬材);
      X管.position.set(0, 座椅Y - 0.23 * k, 0.08 * k);
      X管.rotation.z = dir * 0.72;
      X管.castShadow = true;
      车架组.add(X管);
    }

    // 左右纵梁、靠背立柱、扶手、脚踏板
    for (const sx of [-1, 1]) {
      const x边 = sx * 0.52 * k;
      const 下纵梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.034 * k, 1.24 * k, 10), 钢管黑钛材);
      下纵梁.rotation.x = Math.PI / 2;
      下纵梁.position.set(x边, -后轮半径 + 0.25 * k, 0.44 * k);
      车架组.add(下纵梁);

      const 后轴套 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k, 0.044 * k, 0.36 * k, 12), 亮银铬材);
      后轴套.rotation.z = Math.PI / 2;
      后轴套.position.set(sx * 0.68 * k, 0, 0);
      车架组.add(后轴套);

      const 座边管 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.98 * k, 10), 钢管黑钛材);
      座边管.rotation.x = Math.PI / 2;
      座边管.position.set(x边, 座椅Y - 0.03 * k, 0.08 * k);
      车架组.add(座边管);

      // 加高后退的靠背倾斜立柱（z = -0.44 * k 起步后仰，留足猴背与大臀空间绝不穿出椅背）
      const 靠背杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 1.06 * k, 10), 钢管黑钛材);
      靠背杆.position.set(x边, 座椅Y + 0.50 * k, -0.48 * k);
      靠背杆.rotation.x = -0.22;
      靠背杆.castShadow = true;
      车架组.add(靠背杆);

      // 后推手柄
      const 推柄 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 0.28 * k, 10), 橡胶胎材);
      推柄.rotation.x = Math.PI / 2 - 0.12;
      推柄.position.set(x边, 座椅Y + 0.96 * k, -0.71 * k);
      车架组.add(推柄);

      // 内收矮扶手（留出外部宽裕空间给粗壮猴臂狂摇）
      const 扶手柱前 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.24 * k, 8), 亮银铬材);
      扶手柱前.position.set(x边 + sx * 0.03 * k, 座椅Y + 0.12 * k, 0.44 * k);
      车架组.add(扶手柱前);
      const 扶手垫 = new THREE.Mesh(new THREE.BoxGeometry(0.07 * k, 0.045 * k, 0.64 * k), 坐垫皮材);
      扶手垫.position.set(x边 + sx * 0.03 * k, 座椅Y + 0.24 * k, 0.10 * k);
      车架组.add(扶手垫);

      const 护板 = new THREE.Mesh(new THREE.BoxGeometry(0.032 * k, 0.25 * k, 0.58 * k), 护板贴花材);
      护板.position.set(sx * 0.56 * k, 座椅Y + 0.05 * k, 0.02 * k);
      车架组.add(护板);

      // 前斜下脚踏支架
      const 脚管 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 0.58 * k, 10), 亮银铬材);
      脚管.position.set(sx * 0.36 * k, 座椅Y - 0.20 * k, 0.76 * k);
      脚管.rotation.x = -0.68;
      车架组.add(脚管);

      // 脚踏板（保持离地 >= 0.17 * k）
      const 踏板 = new THREE.Mesh(new THREE.BoxGeometry(0.28 * k, 0.038 * k, 0.28 * k), 橡胶胎材);
      踏板.position.set(sx * 0.25 * k, -后轮半径 + 0.18 * k, 1.02 * k);
      踏板.rotation.x = 0.12;
      车架组.add(踏板);
    }

    // 加高加厚靠背软垫（底部留 0.10 * k 缝隙让猴尾顺畅穿出）
    const 靠背垫 = new THREE.Mesh(new THREE.BoxGeometry(0.98 * k, 0.90 * k, 0.10 * k), 坐垫皮材);
    靠背垫.position.set(0, 座椅Y + 0.54 * k, -0.47 * k);
    靠背垫.rotation.x = -0.22;
    靠背垫.castShadow = true;
    车架组.add(靠背垫);

    const 靠背金条 = new THREE.Mesh(new THREE.BoxGeometry(0.80 * k, 0.07 * k, 0.11 * k), 金箍材);
    靠背金条.position.set(0, 座椅Y + 0.80 * k, -0.53 * k);
    靠背金条.rotation.x = -0.22;
    车架组.add(靠背金条);

    // 后方双铁排气管
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 排气管 = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * k, 0.09 * k, 0.46 * k, 12), 钢管黑钛材);
      排气管.rotation.x = Math.PI / 2 - 0.22;
      排气管.position.set(sx * 0.26 * k, -0.14 * k, -0.58 * k);
      车架组.add(排气管);

      const 管口圈 = new THREE.Mesh(new THREE.TorusGeometry(0.074 * k, 0.015 * k, 8, 16), 亮银铬材);
      管口圈.position.set(sx * 0.26 * k, -0.19 * k, -0.80 * k);
      管口圈.rotation.x = -0.22;
      车架组.add(管口圈);

      const 喷口挂点 = new THREE.Object3D();
      喷口挂点.position.set(sx * 0.26 * k, -0.19 * k, -0.82 * k);
      喷口挂点.rotation.x = 0.22;
      车架组.add(喷口挂点);
      this.尾气挂点组.push(喷口挂点);
    }

    // -----------------------------------------
    // 二、大号辐条后轮 + 手推圈 + 高速虚影轨迹扇 + 前向导轮
    // -----------------------------------------
    this.虚影环材 = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const 构建后大轮 = (符号: number, 目标组: THREE.Group) => {
      目标组.position.set(符号 * 轮距半宽, 0, 0);
      this.轮椅枢纽.add(目标组);

      const 外胎几 = new THREE.TorusGeometry(后轮半径 - 0.058 * k, 0.058 * k, 12, 32);
      外胎几.rotateY(Math.PI / 2);
      const 外胎 = new THREE.Mesh(外胎几, 橡胶胎材);
      外胎.castShadow = true;
      目标组.add(外胎);

      const 内圈几 = new THREE.TorusGeometry(后轮半径 - 0.115 * k, 0.023 * k, 10, 28);
      内圈几.rotateY(Math.PI / 2);
      目标组.add(new THREE.Mesh(内圈几, 亮银铬材));

      const 推圈几 = new THREE.TorusGeometry(手推圈半径, 0.024 * k, 10, 30);
      推圈几.rotateY(Math.PI / 2);
      const 推圈 = new THREE.Mesh(推圈几, 亮银铬材);
      推圈.position.x = 符号 * (手推圈半宽 - 轮距半宽);
      目标组.add(推圈);

      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const 桥 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.095 * k, 6), 亮银铬材);
        桥.rotation.z = Math.PI / 2;
        桥.position.set(符号 * 0.045 * k, Math.sin(ang) * 手推圈半径, Math.cos(ang) * 手推圈半径);
        目标组.add(桥);
      }

      const 辐条长 = (后轮半径 - 0.125 * k) * 2;
      for (let i = 0; i < 6; i++) {
        const 辐条 = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * k, 0.01 * k, 辐条长, 6), 亮银铬材);
        辐条.rotation.x = (i * Math.PI) / 6;
        目标组.add(辐条);
      }

      const 轮毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * k, 0.1 * k, 0.12 * k, 14), 金箍材);
      轮毂.rotation.z = Math.PI / 2;
      目标组.add(轮毂);

      const 标记条 = new THREE.Mesh(new THREE.BoxGeometry(0.08 * k, 0.14 * k, 0.06 * k), 金箍材);
      标记条.position.set(符号 * 0.045 * k, 后轮半径 - 0.16 * k, 0);
      目标组.add(标记条);
    };

    this.左大轮旋 = new THREE.Group();
    this.右大轮旋 = new THREE.Group();
    构建后大轮(1, this.左大轮旋);
    构建后大轮(-1, this.右大轮旋);

    const 环几 = new THREE.TorusGeometry(手推圈半径 + 0.025 * k, 0.052 * k, 10, 32);
    环几.rotateY(Math.PI / 2);
    this.左虚影环 = new THREE.Mesh(环几, this.虚影环材);
    this.左虚影环.position.set(手推圈半宽 + 0.015 * k, 0, 0);
    this.左虚影环.visible = false;
    this.轮椅枢纽.add(this.左虚影环);

    this.右虚影环 = new THREE.Mesh(环几, this.虚影环材);
    this.右虚影环.position.set(-手推圈半宽 - 0.015 * k, 0, 0);
    this.右虚影环.visible = false;
    this.轮椅枢纽.add(this.右虚影环);

    // 氨气冲刺时轮缘摩擦发光火花圈（大轮外沿 + 推圈灼热火星光环）
    this.火花环材 = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const 火花环几 = new THREE.TorusGeometry(后轮半径 - 0.012 * k, 0.028 * k, 8, 32);
    火花环几.rotateY(Math.PI / 2);
    this.左火花环 = new THREE.Mesh(火花环几, this.火花环材);
    this.左火花环.position.set(轮距半宽, 0, 0);
    this.左火花环.visible = false;
    this.轮椅枢纽.add(this.左火花环);

    this.右火花环 = new THREE.Mesh(火花环几, this.火花环材);
    this.右火花环.position.set(-轮距半宽, 0, 0);
    this.右火花环.visible = false;
    this.轮椅枢纽.add(this.右火花环);

    // 预分配 52 颗高速飞溅火花条（零运行时内存分配）
    const 火花条几 = new THREE.ConeGeometry(0.024 * k, 0.24 * k, 4);
    火花条几.rotateX(Math.PI / 2);
    const 火花色材表 = [
      new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    ];
    this.轮子火花池 = [];
    for (let i = 0; i < 52; i++) {
      const mesh = new THREE.Mesh(火花条几, 火花色材表[i % 火花色材表.length]);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.模型组.add(mesh);
      this.轮子火花池.push({
        mesh,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 99,
        寿命: 0.25,
        粗度: 1,
        长度: 1,
      });
    }

    // 极快旋转时在推圈周围扫出的 6 层手臂模糊轨迹扇（紧贴圆周轨掠影）
    this.左轨迹片 = [];
    this.右轨迹片 = [];
    const 创建轨迹扇 = (符号: number, 目标表: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[]) => {
      for (let i = 0; i < 6; i++) {
        const 材 = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const 组 = new THREE.Group();
        // 拉长的切向手掌残影拖条
        const 手影 = new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * k, 0.22 * k, 4, 8), 材);
        手影.scale.set(0.75, 1.0, 1.15);
        手影.position.set(0, 0, 0);
        // 往肘部方向斜扫的前臂半透明模糊叶片
        const 臂刀影 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.48 * k, 0.14 * k), 材);
        臂刀影.position.set(-符号 * 0.14 * k, 0.22 * k, -0.08 * k);
        臂刀影.rotation.z = 符号 * 0.52;
        组.add(手影, 臂刀影);
        组.visible = false;
        this.轮椅枢纽.add(组);
        目标表.push({ 组, 材 });
      }
    };
    创建轨迹扇(1, this.左轨迹片);
    创建轨迹扇(-1, this.右轨迹片);

    // 前向导轮
    const 构建前导轮 = (符号: number, 叉组: THREE.Group, 轮旋组: THREE.Group) => {
      叉组.position.set(符号 * 0.48 * k, -后轮半径 + 前轮半径 + 0.08 * k, 前轴相对Z);
      this.轮椅枢纽.add(叉组);

      const 叉杆 = new THREE.Mesh(new THREE.BoxGeometry(0.07 * k, 0.14 * k, 0.07 * k), 亮银铬材);
      叉杆.position.set(0, -0.02 * k, 0);
      叉组.add(叉杆);

      轮旋组.position.set(0, -0.08 * k, -0.02 * k);
      叉组.add(轮旋组);

      const 小胎几 = new THREE.TorusGeometry(前轮半径 - 0.038 * k, 0.038 * k, 10, 20);
      小胎几.rotateY(Math.PI / 2);
      轮旋组.add(new THREE.Mesh(小胎几, 橡胶胎材));

      const 小毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.08 * k, 0.08 * k, 12), 亮银铬材);
      小毂.rotation.z = Math.PI / 2;
      轮旋组.add(小毂);
    };

    this.左前叉 = new THREE.Group();
    this.右前叉 = new THREE.Group();
    this.左前轮旋 = new THREE.Group();
    this.右前轮旋 = new THREE.Group();
    构建前导轮(1, this.左前叉, this.左前轮旋);
    构建前导轮(-1, this.右前叉, this.右前轮旋);

    // -----------------------------------------
    // 三、漂移贴地触点
    // -----------------------------------------
    this.漂移触点组 = [];
    const 触点配置: [string, number, number][] = [
      ['monkey-rear-l', 轮距半宽, 0],
      ['monkey-rear-r', -轮距半宽, 0],
      ['monkey-front-l', 0.48 * k, 前轴相对Z],
      ['monkey-front-r', -0.48 * k, 前轴相对Z],
    ];
    for (const [键后缀, px, pz] of 触点配置) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(px, -后轮半径 + 0.015 * k, pz);
      this.轮椅枢纽.add(挂点);
      this.漂移触点组.push({
        键后缀,
        挂点,
        贴地: true,
        宽: 键后缀.includes('rear') ? 0.15 : 0.08,
        轨色: [0.12, 0.11, 0.1],
        烟色: [0.88, 0.84, 0.72],
        烟起大: 0.35,
        烟终大: 1.5,
        烟频: 0.038,
        烟浓: 1.0,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      });
    }

    // -----------------------------------------
    // 四、放大版霍金瘫坐大圣（稳贴靠背不穿模 + 大块肌包 + 飘带领巾）
    // -----------------------------------------
    const km = k * m;
    this.猴躯组 = new THREE.Group();
    // 屁股坐点明显靠前（z = +0.08 * k），后背绝不穿到靠背外面
    this.猴躯组.position.set(0, 座椅Y + 0.10 * k, 0.08 * k);
    this.轮椅枢纽.add(this.猴躯组);

    const 猴屁股 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * km, 16, 12), 猴毛棕材);
    猴屁股.scale.set(1.12, 0.86, 0.84);
    猴屁股.castShadow = true;
    this.猴躯组.add(猴屁股);

    // 盖腿破红毯子
    this.盖腿毯网格 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 * km, 0.30 * km, 0.56 * km, 12, 1, false, -0.9, 3.6),
      破毯红材
    );
    this.盖腿毯网格.rotation.x = Math.PI / 2 + 0.06;
    this.盖腿毯网格.rotation.y = Math.PI / 2;
    this.盖腿毯网格.position.set(0, 0.05 * km, 0.28 * km);
    this.盖腿毯网格.castShadow = true;
    this.猴躯组.add(this.盖腿毯网格);

    // 耷拉无力的大号双腿（踩稳脚踏板）
    const 构建猴腿 = (符号: number, 腿组: THREE.Group) => {
      腿组.position.set(符号 * 0.21 * km, -0.01 * km, 0.06 * km);
      this.猴躯组.add(腿组);

      const 大腿 = new THREE.Mesh(new THREE.CapsuleGeometry(0.092 * km, 0.30 * km, 6, 10), 猴毛棕材);
      大腿.rotation.x = Math.PI / 2 + 0.08;
      大腿.position.set(0, -0.02 * km, 0.20 * km);
      腿组.add(大腿);

      const 小腿 = new THREE.Mesh(new THREE.CapsuleGeometry(0.072 * km, 0.30 * km, 6, 10), 猴毛棕材);
      小腿.rotation.x = -0.22;
      小腿.position.set(符号 * 0.02 * km, -0.23 * km, 0.46 * km);
      腿组.add(小腿);

      const 猴脚 = new THREE.Mesh(new THREE.BoxGeometry(0.13 * km, 0.065 * km, 0.22 * km), 猴皮桃材);
      猴脚.position.set(符号 * 0.03 * km, -0.40 * km, 0.56 * km);
      猴脚.rotation.y = 符号 * 0.24;
      腿组.add(猴脚);
    };

    this.左腿组 = new THREE.Group();
    this.右腿组 = new THREE.Group();
    构建猴腿(1, this.左腿组);
    构建猴腿(-1, this.右腿组);

    // 四节长猴尾（从靠背底部缝隙下方贴着座垫底穿出，绝不穿进靠背垫）
    this.猴尾段 = [];
    let 尾父: THREE.Object3D = this.猴躯组;
    for (let i = 0; i < 4; i++) {
      const 尾骨 = new THREE.Group();
      尾骨.position.set(0, i === 0 ? -0.03 * k : 0, i === 0 ? -0.34 * k : -0.30 * k);
      尾父.add(尾骨);
      const 粗 = (0.046 - i * 0.007) * km;
      const 尾肉 = new THREE.Mesh(new THREE.CapsuleGeometry(粗, 0.27 * k, 5, 8), 猴毛棕材);
      尾肉.rotation.x = Math.PI / 2;
      尾肉.position.set(0, 0, -0.14 * k);
      尾骨.add(尾肉);
      this.猴尾段.push(尾骨);
      尾父 = 尾骨;
    }

    // 魁梧瘫坐上身胸腹（中心略前移，让背脊紧贴靠背前面绝不透背）
    this.上身组 = new THREE.Group();
    this.上身组.position.set(0, 0.05 * km, 0.02 * k);
    this.猴躯组.add(this.上身组);

    const 胸膛 = new THREE.Mesh(new THREE.CapsuleGeometry(0.235 * km, 0.31 * km, 8, 14), 猴毛棕材);
    胸膛.scale.set(1.12, 1.04, 0.78);
    胸膛.position.set(0, 0.28 * km, 0.02 * k);
    胸膛.castShadow = true;
    this.上身组.add(胸膛);

    const 胸毛肚皮 = new THREE.Mesh(new THREE.SphereGeometry(0.195 * km, 12, 10), 猴皮桃材);
    胸毛肚皮.scale.set(1.0, 1.32, 0.56);
    胸毛肚皮.position.set(0, 0.26 * km, 0.13 * km);
    this.上身组.add(胸毛肚皮);

    // 破红领巾 + 两侧极速迎风拉扯飘带
    const 红领巾 = new THREE.Mesh(new THREE.TorusGeometry(0.165 * km, 0.046 * km, 8, 16), 破毯红材);
    红领巾.rotation.x = Math.PI / 2;
    红领巾.position.set(0, 0.50 * km, 0.03 * k);
    this.上身组.add(红领巾);

    this.红领巾飘带左 = new THREE.Mesh(new THREE.BoxGeometry(0.085 * km, 0.03 * km, 0.42 * km), 破毯红材);
    this.红领巾飘带左.geometry.translate(0, 0, -0.21 * km);
    this.红领巾飘带左.position.set(0.12 * km, 0.49 * km, -0.02 * k);
    this.上身组.add(this.红领巾飘带左);

    this.红领巾飘带右 = new THREE.Mesh(new THREE.BoxGeometry(0.085 * km, 0.03 * km, 0.42 * km), 破毯红材);
    this.红领巾飘带右.geometry.translate(0, 0, -0.21 * km);
    this.红领巾飘带右.position.set(-0.12 * km, 0.49 * km, -0.02 * k);
    this.上身组.add(this.红领巾飘带右);

    // -----------------------------------------
    // 五、放大版霍金歪瘫大圣脑袋
    // -----------------------------------------
    this.头部组 = new THREE.Group();
    this.头部组.position.set(0, 0.55 * km, 0.05 * k);
    this.上身组.add(this.头部组);

    const 猴脑壳 = new THREE.Mesh(new THREE.SphereGeometry(0.245 * km, 16, 14), 猴毛棕材);
    猴脑壳.position.set(0, 0.17 * km, 0.02 * km);
    猴脑壳.castShadow = true;
    this.头部组.add(猴脑壳);

    const 脸盘 = new THREE.Mesh(new THREE.SphereGeometry(0.195 * km, 14, 12), 猴皮桃材);
    脸盘.scale.set(1.04, 0.92, 0.62);
    脸盘.position.set(0, 0.17 * km, 0.17 * km);
    this.头部组.add(脸盘);

    const 嘴筒 = new THREE.Mesh(new THREE.SphereGeometry(0.15 * km, 14, 10), 猴皮桃材);
    嘴筒.scale.set(1.06, 0.78, 0.98);
    嘴筒.position.set(0, 0.085 * km, 0.23 * km);
    this.头部组.add(嘴筒);

    const 嘴洞 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * km, 10, 8), 黑瞳材);
    嘴洞.scale.set(1.18, 0.6, 0.5);
    嘴洞.position.set(-0.02 * km, 0.045 * km, 0.34 * km);
    嘴洞.rotation.z = -0.26;
    this.头部组.add(嘴洞);

    this.舌头网格 = new THREE.Mesh(new THREE.BoxGeometry(0.072 * km, 0.032 * km, 0.10 * km), 舌头材);
    this.舌头网格.position.set(-0.042 * km, 0.02 * km, 0.37 * km);
    this.舌头网格.rotation.set(0.32, 0, -0.35);
    this.头部组.add(this.舌头网格);

    for (const sx of [-1, 1]) {
      const 耳外 = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * km, 0.115 * km, 0.05 * km, 14), 猴毛棕材);
      耳外.rotation.x = Math.PI / 2;
      耳外.rotation.z = sx * 0.22;
      耳外.position.set(sx * 0.255 * km, 0.19 * km, 0.02 * km);
      this.头部组.add(耳外);

      const 耳心 = new THREE.Mesh(new THREE.CylinderGeometry(0.074 * km, 0.074 * km, 0.055 * km, 12), 猴皮桃材);
      耳心.rotation.x = Math.PI / 2;
      耳心.rotation.z = sx * 0.22;
      耳心.position.set(sx * 0.255 * km, 0.19 * km, 0.025 * km);
      this.头部组.add(耳心);
    }

    for (const sx of [-1, 1]) {
      const 眼珠 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * km, 10, 8), 眼白材);
      眼珠.position.set(sx * 0.08 * k * m, 0.195 * km, 0.24 * km);
      this.头部组.add(眼珠);

      const 瞳孔 = new THREE.Mesh(new THREE.SphereGeometry(0.024 * km, 8, 8), 黑瞳材);
      瞳孔.position.set(sx * 0.08 * km + 0.012 * km, 0.19 * km, 0.28 * km);
      this.头部组.add(瞳孔);

      const 上眼皮 = new THREE.Mesh(
        new THREE.SphereGeometry(0.052 * km, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        猴毛棕材
      );
      上眼皮.position.set(sx * 0.08 * km, 0.198 * km, 0.241 * km);
      上眼皮.rotation.x = 0.22;
      this.头部组.add(上眼皮);

      const 镜框 = new THREE.Mesh(new THREE.TorusGeometry(0.072 * km, 0.01 * km, 8, 18), 眼镜框材);
      镜框.position.set(sx * 0.082 * km, 0.19 * km, 0.305 * km);
      镜框.rotation.z = -0.14;
      this.头部组.add(镜框);

      const 镜片 = new THREE.Mesh(new THREE.CircleGeometry(0.066 * km, 16), 镜片材);
      镜片.position.set(sx * 0.082 * km, 0.19 * km, 0.306 * km);
      this.头部组.add(镜片);
    }
    const 眼镜鼻梁 = new THREE.Mesh(new THREE.BoxGeometry(0.045 * km, 0.012 * km, 0.012 * km), 眼镜框材);
    眼镜鼻梁.position.set(0, 0.198 * km, 0.308 * km);
    this.头部组.add(眼镜鼻梁);

    const 金箍 = new THREE.Mesh(new THREE.TorusGeometry(0.232 * km, 0.028 * km, 10, 28), 金箍材);
    金箍.rotation.x = Math.PI / 2 - 0.16;
    金箍.position.set(0, 0.28 * km, 0.03 * km);
    this.头部组.add(金箍);
    for (const sx of [-1, 1]) {
      const 卷角 = new THREE.Mesh(new THREE.TorusGeometry(0.04 * km, 0.016 * km, 8, 14), 金箍材);
      卷角.position.set(sx * 0.048 * km, 0.30 * km, 0.245 * km);
      卷角.rotation.y = sx * 0.4;
      this.头部组.add(卷角);
    }

    // -----------------------------------------
    // 六、带暴起二头肌与前臂肌包的手摇粗臂骨骼
    // -----------------------------------------
    const 上臂长 = 0.56 * k;
    const 前臂长 = 0.60 * k;

    const 构建单臂 = (
      符号: number,
      肩组: THREE.Group,
      肘组: THREE.Group,
      手组: THREE.Group
    ): { 二头肌: THREE.Mesh; 前臂肌: THREE.Mesh } => {
      肩组.position.set(符号 * 0.30 * km, 0.45 * km, 0.03 * k);
      this.上身组.add(肩组);

      // 宽厚三角肌肩包
      const 三角肌 = new THREE.Mesh(new THREE.SphereGeometry(0.098 * km, 12, 10), this.紧绷肌材!);
      三角肌.scale.set(1.12, 1.0, 0.95);
      肩组.add(三角肌);

      const 上臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * km, 上臂长 - 0.06 * k, 6, 10), 猴毛棕材);
      上臂柱.position.y = 上臂长 * 0.5;
      上臂柱.castShadow = true;
      肩组.add(上臂柱);

      // 隆起紧绷的肱二头肌包（手摇发力时明显鼓胀暴起）
      const 二头肌 = new THREE.Mesh(new THREE.SphereGeometry(0.078 * km, 12, 10), this.紧绷肌材!);
      二头肌.scale.set(1.0, 1.45, 1.05);
      二头肌.position.set(符号 * 0.02 * km, 上臂长 * 0.52, 0.035 * km);
      二头肌.castShadow = true;
      肩组.add(二头肌);

      肘组.position.set(0, 上臂长, 0);
      肩组.add(肘组);

      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * km, 8, 8), 猴毛棕材);
      肘组.add(肘球);

      const 前臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.054 * km, 前臂长 - 0.06 * k, 6, 10), 猴毛棕材);
      前臂柱.position.y = 前臂长 * 0.5;
      前臂柱.castShadow = true;
      肘组.add(前臂柱);

      // 发力紧绷的前臂肌群包
      const 前臂肌 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * km, 10, 8), this.紧绷肌材!);
      前臂肌.scale.set(1.0, 1.55, 1.05);
      前臂肌.position.set(符号 * 0.015 * km, 前臂长 * 0.38, 0.024 * km);
      肘组.add(前臂肌);

      手组.position.set(0, 前臂长, 0);
      肘组.add(手组);

      const 猴掌 = new THREE.Mesh(new THREE.SphereGeometry(0.08 * km, 10, 8), 猴皮桃材);
      猴掌.scale.set(0.88, 0.92, 1.2);
      手组.add(猴掌);

      return { 二头肌, 前臂肌 };
    };

    const 构建金箍棒 = (): THREE.Group => {
      const 棒组 = new THREE.Group();
      棒组.visible = false;
      const 金箍金材 = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.88,
        roughness: 0.18,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
      });
      const 棒身红材 = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        metalness: 0.35,
        roughness: 0.28,
        emissive: 0x991b1b,
        emissiveIntensity: 0.18,
      });
      const 棒辉环材 = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });

      const 棒长 = 1.26 * km;
      const 棒杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * km, 0.044 * km, 棒长, 12), 棒身红材);
      棒杆.position.set(0, 0.45 * km, 0);
      棒杆.castShadow = true;
      棒组.add(棒杆);

      for (const gy of [-0.14 * km, 1.04 * km]) {
        const 金头 = new THREE.Mesh(new THREE.CylinderGeometry(0.064 * km, 0.064 * km, 0.20 * km, 14), 金箍金材);
        金头.position.set(0, gy, 0);
        金头.castShadow = true;
        const 装饰环 = new THREE.Mesh(new THREE.TorusGeometry(0.066 * km, 0.015 * km, 8, 16), 金箍金材);
        装饰环.rotation.x = Math.PI / 2;
        装饰环.position.set(0, gy, 0);
        棒组.add(金头, 装饰环);
      }

      const 尖头辉 = new THREE.Mesh(new THREE.SphereGeometry(0.11 * km, 10, 8), 棒辉环材);
      尖头辉.position.set(0, 1.12 * km, 0);
      棒组.add(尖头辉);

      return 棒组;
    };

    this.肩枢左 = new THREE.Group();
    this.肘枢左 = new THREE.Group();
    this.猴手左 = new THREE.Group();
    const 左肌件 = 构建单臂(1, this.肩枢左, this.肘枢左, this.猴手左);
    this.左二头肌 = 左肌件.二头肌;
    this.左前臂肌 = 左肌件.前臂肌;
    this.左金箍棒 = 构建金箍棒();
    this.猴手左.add(this.左金箍棒);

    this.肩枢右 = new THREE.Group();
    this.肘枢右 = new THREE.Group();
    this.猴手右 = new THREE.Group();
    const 右肌件 = 构建单臂(-1, this.肩枢右, this.肘枢右, this.猴手右);
    this.右二头肌 = 右肌件.二头肌;
    this.右前臂肌 = 右肌件.前臂肌;
    this.右金箍棒 = 构建金箍棒();
    this.猴手右.add(this.右金箍棒);

    // -----------------------------------------
    // 七、向后拖尾的动态残影队列（8 组定格手轮虚影）
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影组 = new THREE.Group();
      影组.visible = false;

      const 创建影轮 = (符号: number) => {
        const g = new THREE.Group();
        g.position.set(符号 * 手推圈半宽, 后轮半径, 后轴Z);
        const 圈 = new THREE.Mesh(new THREE.TorusGeometry(手推圈半径, 0.036 * k, 6, 20), 材质);
        圈.rotation.y = Math.PI / 2;
        g.add(圈);
        影组.add(g);
        return g;
      };
      const 创建影臂 = (符号: number) => {
        const g = new THREE.Group();
        const 手 = new THREE.Mesh(new THREE.SphereGeometry(0.095 * k, 8, 6), 材质);
        const 臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * k, 0.06 * k, 0.52 * k, 6), 材质);
        臂.position.set(-符号 * 0.16 * k, 0.18 * k, -0.06 * k);
        臂.rotation.z = 符号 * 0.55;
        g.add(手, 臂);
        影组.add(g);
        return g;
      };

      const 左影轮 = 创建影轮(1);
      const 右影轮 = 创建影轮(-1);
      const 左影臂 = 创建影臂(1);
      const 右影臂 = 创建影臂(-1);

      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质,
        轮椅角X: 0,
        轮椅角Z: 0,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(),
        初始透明度: 0.35,
        存活时间: 99,
        寿命: 0.25,
        左影轮,
        右影轮,
        左影臂,
        右影臂,
      });
    }
  }

  private 求解双臂手摇(
    符号: number,
    肩组: THREE.Group,
    肘组: THREE.Group,
    手组: THREE.Group,
    目标在枢纽X: number,
    目标在枢纽Y: number,
    目标在枢纽Z: number,
    上臂长: number,
    前臂长: number
  ) {
    this.猴躯组.updateMatrix();
    this.上身组.updateMatrix();
    _临时矩阵A.multiplyMatrices(this.猴躯组.matrix, this.上身组.matrix);
    _临时矩阵B.copy(_临时矩阵A).invert();

    _手轮目标点.set(目标在枢纽X, 目标在枢纽Y, 目标在枢纽Z).applyMatrix4(_临时矩阵B);
    _肩本地向量.copy(肩组.position);
    _肘方向向量.subVectors(_手轮目标点, _肩本地向量);
    const 距 = Math.max(0.12, Math.min(上臂长 + 前臂长 - 0.015, _肘方向向量.length()));
    _肘方向向量.normalize();

    const cosA = Math.max(-0.98, Math.min(0.98, (上臂长 * 上臂长 + 距 * 距 - 前臂长 * 前臂长) / (2 * 上臂长 * 距)));
    const 角A = Math.acos(cosA);

    _极轴向量.set(符号 * 0.98, 0.26, -0.78).normalize();
    const 投影 = _极轴向量.dot(_肘方向向量);
    _垂直极轴.copy(_极轴向量).addScaledVector(_肘方向向量, -投影);
    if (_垂直极轴.lengthSq() < 1e-5) {
      _垂直极轴.set(符号, 0, 0);
    }
    _垂直极轴.normalize();

    _肘关节世界点
      .copy(_肩本地向量)
      .addScaledVector(_肘方向向量, Math.cos(角A) * 上臂长)
      .addScaledVector(_垂直极轴, Math.sin(角A) * 上臂长);

    _手腕点.subVectors(_肘关节世界点, _肩本地向量).normalize();
    肩组.quaternion.setFromUnitVectors(_正Y轴, _手腕点);

    _临时四元数.copy(肩组.quaternion).invert();
    _手腕点.subVectors(_手轮目标点, _肘关节世界点).normalize().applyQuaternion(_临时四元数);
    肘组.quaternion.setFromUnitVectors(_正Y轴, _手腕点);
    手组.rotation.set(0, 0, 0);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const m = 1.24;
    const 手摇倍率 = Number(this.参数.手摇倍率) || 1.4;
    const 歪头幅 = Number(this.参数.歪头程度) || 1.0;

    const 后轮半径 = 0.62 * k;
    const 前轮半径 = 0.18 * k;
    const 前轴相对Z = 1.08 * k;
    const 轮距半宽 = 0.84 * k;
    const 手推圈半宽 = 0.93 * k;
    const 上臂长 = 0.56 * k;
    const 前臂长 = 0.60 * k;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.72) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xf59e0b, 0xef4444, 2.25, 0.88, 0.08);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(24, 有效速度) : 有效速度;
    const 正在跑动 = 跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天;

    // -----------------------------------------
    // 1. 飞快手摇角速度 & 极速拉扯强度计算
    // -----------------------------------------
    let 摇速 = 0;
    if (是起步) {
      摇速 = 19.0 * 手摇倍率;
    } else if (是急刹 || 是打晕 || !正在跑动) {
      摇速 = 0;
    } else {
      const 档位加速倍 = 是大喷 ? 3.5 : 是双喷 ? 2.65 : 是小喷 ? 1.95 : 1.0;
      摇速 = (6.0 + (跑动速度 / 48) * 18.0) * 档位加速倍 * 手摇倍率;
    }
    this.手摇相位 += dt * 摇速;

    // 极速向后拉扯强度（用于小喷/连喷/大喷高速时身体、头部、飘带、尾巴向后拉扯形变）
    const 速度拉比 = Math.max(0, Math.min(0.45, (跑动速度 - 22) / 45));
    const 挡位拉比 = 是大喷 ? 1.0 : 是双喷 ? 0.72 : 是小喷 ? 0.44 : 0;
    const 极速拉扯度 = Math.min(1.15, Math.max(挡位拉比, 速度拉比 + (加速中 ? 0.25 : 0)));

    // 车轮滚动角度
    const 真实轮速 = (跑动速度 / Math.max(0.25, 后轮半径)) * (加速中 ? 1.45 : 1.0);
    if (!是急刹 && !是打晕) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 32) * 3.2 : 真实轮速);
    }
    this.左大轮旋.rotation.x = this.轮转角;
    this.右大轮旋.rotation.x = this.轮转角;
    const 前轮转角 = this.轮转角 * (后轮半径 / 前轮半径);
    this.左前轮旋.rotation.x = 前轮转角;
    this.右前轮旋.rotation.x = 前轮转角;

    const 导轮偏 = 侧偏 * 0.45 + (是打晕 ? Math.sin(t * 11) * 0.45 : 0);
    this.左前叉.rotation.y = 导轮偏;
    this.右前叉.rotation.y = 导轮偏;

    // 手推圈外高速飞转模糊光环
    const 摇轮半径 = 0.36 * k;
    const 摇心Y = 0.08 * k;
    const 摇心Z = 0.04 * k;
    const 转速强度 = Math.max(0, Math.min(1, (摇速 - 7.5) / 30));
    const 显示虚影轨迹 = 转速强度 > 0.05 && !是急刹 && !是打晕 && !是撞车;

    if (this.虚影环材 && this.左虚影环 && this.右虚影环) {
      this.左虚影环.visible = 显示虚影轨迹;
      this.右虚影环.visible = 显示虚影轨迹;
      if (显示虚影轨迹) {
        this.虚影环材.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        this.虚影环材.opacity = 转速强度 * (0.40 + Math.abs(Math.sin(t * 46)) * 0.28);
      }
    }

    // -----------------------------------------
    // 2. 轮椅翘头、起步颤动、冲线跳跃与防穿地
    // -----------------------------------------
    let 翘头角 = 0;
    if (是飞天) {
      翘头角 = 0.28 + Math.sin(t * 4.5) * 0.08;
    } else if (是复位) {
      翘头角 = 复相 < 0.4 ? (1 - 复相 / 0.4) * 0.22 : Math.sin(Math.min(1, (复相 - 0.4) / 0.6) * Math.PI * 2) * 0.42 * (1 - 复相);
    } else if (是大喷) {
      翘头角 = 0.48 + Math.sin(t * 16) * 0.035;
    } else if (是双喷) {
      翘头角 = 0.35 + Math.sin(t * 14) * 0.025;
    } else if (是小喷) {
      翘头角 = 0.22 + Math.sin(t * 12) * 0.02;
    } else if (是冲线) {
      翘头角 = 0.44 + Math.abs(Math.sin(t * 8.5)) * 0.14;
    } else if (是急刹) {
      翘头角 = -0.09;
    } else if (是撞车) {
      翘头角 = Math.sin(t * 24) * 0.28;
    } else if (是起步) {
      // 起步预备：轮椅前后猛搓摇晃蓄势
      翘头角 = 0.03 + Math.sin(t * 28) * 0.055;
    }
    if (重创.激活) 翘头角 += 0.48 * 重创.包络;

    let 侧倾角 = -侧偏 * 0.12 - 惯性态.离心甩 * 0.06 + (是撞车 ? Math.cos(t * 22) * 0.22 : 0) + (是飞天 ? Math.sin(t * 3.8) * 0.12 : 0) + (是攻击 ? 攻向 * 0.18 * 攻蓄力 - 攻向 * 0.28 * 攻出击 : 0);
    if (重创.激活) 侧倾角 += -重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.14;
    const 侧倾上限 = 重创.激活 ? 0.56 : 0.34;
    侧倾角 = Math.max(-侧倾上限, Math.min(侧倾上限, 侧倾角));

    const 后左地高 = 是否腾空 ? 0 : 获取局部地面高度(轮距半宽, -0.34 * k, 环境);
    const 后右地高 = 是否腾空 ? 0 : 获取局部地面高度(-轮距半宽, -0.34 * k, 环境);
    const 前左地高 = 是否腾空 ? 0 : 获取局部地面高度(0.48 * k, 0.74 * k, 环境);
    const 前右地高 = 是否腾空 ? 0 : 获取局部地面高度(-0.48 * k, 0.74 * k, 环境);

    const cosRoll = Math.cos(侧倾角);
    const sinRoll = Math.sin(侧倾角);
    const 后左需轴Y = 后左地高 + 后轮半径 * cosRoll - 轮距半宽 * sinRoll;
    const 后右需轴Y = 后右地高 + 后轮半径 * cosRoll + 轮距半宽 * sinRoll;
    let 枢纽高Y = Math.max(后左需轴Y, 后右需轴Y);

    const 前地面高 = Math.max(前左地高, 前右地高);
    if (!是否腾空 && 翘头角 < 0.08) {
      const 坡高差 = 前地面高 - Math.max(后左地高, 后右地高);
      const 防穿地最小抬角 = Math.atan2(Math.max(0, 坡高差 + 0.015), 前轴相对Z);
      翘头角 = Math.max(翘头角, Math.min(0.55, 防穿地最小抬角));
    }

    let 复转Y = 0;
    let 复横X = 0;
    if (是飞天) {
      枢纽高Y += (Math.max(0.75, 环境?.飞行高度 ?? 0.98) + Math.sin(t * 5.2) * 0.14) * k;
    } else if (是复位) {
      // 轮椅大圣带抛物线轨迹飞回跑道中间再旋转砸地弹跳翘头！
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          枢纽高Y += Math.sin(p * Math.PI) * 1.75 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        枢纽高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.36 * k;
      }
    } else if (是撞车) {
      枢纽高Y += Math.abs(Math.sin(t * 18)) * 0.34 * k;
    } else if (是冲线) {
      // 冲线单后轮弹跳欢呼
      枢纽高Y += Math.abs(Math.sin(t * 8.5)) * 0.22 * k;
    } else if (是攻击) {
      枢纽高Y += 攻出击 * 0.14 * k;
    }
    if (重创.激活) 枢纽高Y += 重创.扁压 * 0.26 * k;

    const 攻横X = 是攻击 ? (-攻向 * 0.22 * 攻蓄力 + 攻向 * 0.56 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.28 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.44 * 重创.包络 : 0;
    this.轮椅枢纽.position.set(复横X + 攻横X + 创横X, 枢纽高Y, -0.34 * k);
    this.轮椅枢纽.rotation.set(-翘头角, 复转Y + 创转Y + (是攻击 ? -攻向 * 0.20 * 攻蓄力 + 攻向 * 0.32 * 攻出击 : 0), 侧倾角);

    const 前轮着地 = !是否腾空 && 翘头角 < 0.08 && !是冲线 && !是复位;
    if (this.漂移触点组.length >= 4) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是复位;
      this.漂移触点组[1].贴地 = !是否腾空 && !是复位;
      this.漂移触点组[2].贴地 = 前轮着地;
      this.漂移触点组[3].贴地 = 前轮着地;
    }

    // -----------------------------------------
    // 3. 霍金瘫坐细化：上半身随手摇频率自然前后左右晃动 + 极速向后拉扯形变（绝不穿出椅背）
    // -----------------------------------------
    const 手摇呼吸 = 正在跑动 ? Math.sin(this.手摇相位) : 0;
    const 手摇倍频 = 正在跑动 ? Math.sin(this.手摇相位 * 2.0) : 0;
    const 晃动幅 = 是起步 ? 1.25 : 正在跑动 ? Math.min(1.35, 0.72 + (跑动速度 / 48) * 0.65) : 0;

    // 猴躯位置：靠前稳坐，急刹微前顶，加速/拉扯时死死贴稳靠背绝不后穿
    this.猴躯组.position.set(
      -侧偏 * 0.035 * k + 惯性态.离心甩 * 0.03 * k + Math.cos(this.手摇相位) * 0.018 * 晃动幅 * k,
      0.10 * k + 手摇倍频 * 0.022 * 晃动幅 * k,
      0.08 * k + (是急刹 ? 0.04 * k : 极速拉扯度 * 0.03 * k)
    );

    // 上身姿态：瘫坐基础侧塌 + 随手摇频率自然前后俯仰、左右摇肩、微扭腰；
    // 加速与氨气喷射时受极速惯性往后拉长变形，同时严格限制后仰角不穿出靠背
    const 手摇前俯摆 = 手摇呼吸 * 0.105 * 晃动幅;
    const 手摇左右晃 = Math.cos(this.手摇相位) * 0.115 * 晃动幅;
    const 手摇扭腰 = Math.sin(this.手摇相位) * 0.075 * 晃动幅;

    const 基础前仰 = 是起步
      ? 0.16 + Math.sin(t * 28) * 0.08 // 起步蓄力前倾咬牙发力
      : 是急刹
        ? -0.26
        : 是冲线
          ? -0.14 + Math.sin(t * 10) * 0.08
          : -0.16 - 极速拉扯度 * 0.13; // 高速加速向后拉扯仰靠

    // 限制最深后仰不超过 -0.32，防止后背穿出椅子外面
    const 终上身X = Math.max(-0.32, Math.min(0.32, 基础前仰 + 手摇前俯摆));
    const 终上身Z = Math.max(-0.62, Math.min(0.62, -0.17 * 歪头幅 + 手摇左右晃 + 惯性态.离心甩 * 0.19 + 惯性态.横震 * 0.08 + (重创.激活 ? -重创.推向 * 0.36 * 重创.包络 : 0)));

    // 当向后仰和向后拉扯形变时，前移上身枢轴补偿靠背贴合厚度，彻底锁死穿模
    this.上身组.position.set(0, 0.05 * k * m, 0.02 * k + 极速拉扯度 * 0.075 * k);
    this.上身组.rotation.set(终上身X, 侧偏 * 0.10 + 手摇扭腰, 终上身Z);
    // 上身极速向后拉扯形变：纵向与前后被高速气流拉长、横向收紧
    this.上身组.scale.set(
      1.0 - 极速拉扯度 * 0.08 + (重创.激活 ? 重创.扁压 * 0.14 : 0),
      1.0 + 极速拉扯度 * 0.14 - (重创.激活 ? 重创.扁压 * 0.18 : 0),
      1.0 + 极速拉扯度 * 0.28
    );

    // 歪瘫脑袋：滞后半拍跟着手摇频率无力晃荡，起步左右瞄人，冲线仰头狂笑，极速时顺风向后拉扯变形
    if (重创.激活) {
      this.头部组.rotation.set(
        0.22 + 重创.扁压 * 0.42,
        重创.推向 * 0.56 * 重创.包络,
        -0.50 * 歪头幅 - 重创.推向 * 0.62 * 重创.包络 + 重创.震波 * 0.38
      );
      this.头部组.scale.set(1.16, 0.86, 1.12);
    } else if (是复位) {
      const 歪摆 = 复相 < 0.5 ? Math.sin(复相 * Math.PI * 3) * 0.55 : Math.sin(((复相 - 0.5) / 0.5) * Math.PI) * -0.45;
      this.头部组.rotation.set(0.24, 0, -0.50 * 歪头幅 + 歪摆);
      this.头部组.scale.set(1, 1, 1);
    } else if (是打晕) {
      this.头部组.rotation.set(
        0.24 + Math.sin(t * 14) * 0.35,
        Math.cos(t * 12) * 0.55,
        -0.50 * 歪头幅 + Math.sin(t * 16) * 0.45
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是撞车) {
      this.头部组.rotation.set(
        Math.sin(t * 22) * 0.55,
        Math.cos(t * 19) * 0.55,
        -0.5 * 歪头幅 + Math.sin(t * 24) * 0.48
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是起步) {
      // 起步预备：歪着头左右紧盯对手、蓄势微微抽搐
      this.头部组.rotation.set(
        0.20 + Math.sin(t * 26) * 0.08,
        Math.sin(t * 4.5) * 0.38,
        -0.46 * 歪头幅 + Math.cos(t * 24) * 0.12
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是冲线) {
      // 冲线：仰起歪头哈哈大笑乱晃
      this.头部组.rotation.set(
        -0.28 + Math.sin(t * 16) * 0.18,
        Math.sin(t * 9) * 0.35,
        -0.38 * 歪头幅 + Math.cos(t * 14) * 0.25
      );
      this.头部组.scale.set(1, 1.05, 1);
    } else {
      const 滞后晃头X = 正在跑动 ? Math.sin(this.手摇相位 - 0.6) * 0.14 * 晃动幅 : Math.sin(t * 2.2) * 0.04;
      const 滞后晃头Z = 正在跑动 ? Math.cos(this.手摇相位 - 0.5) * 0.13 * 晃动幅 : 0;
      const 歪头基础 = -0.52 * 歪头幅;
      const 离心头甩 = 惯性态.离心甩 * 0.22 + 惯性态.横震 * 0.11;
      this.头部组.rotation.set(
        0.26 + (是急刹 ? 0.24 : -极速拉扯度 * 0.24) + 滞后晃头X,
        0.22 * 歪头幅 + 侧偏 * 0.16,
        Math.max(-0.92, Math.min(0.75, 歪头基础 + 离心头甩 + 滞后晃头Z))
      );
      // 头部和脸蛋在极速下往后（-Z）明显拉长变形
      this.头部组.scale.set(
        1.0 - 极速拉扯度 * 0.08,
        1.0 + 极速拉扯度 * 0.06,
        1.0 + 极速拉扯度 * 0.24
      );
    }

    // 红领巾飘带随速度与氨气向后狂甩拉长
    const 飘长 = 1.0 + 极速拉扯度 * 0.95 + (正在跑动 ? 0.25 : 0) + (重创.激活 ? 0.45 : 0);
    if (this.红领巾飘带左 && this.红领巾飘带右) {
      const 抖 = 正在跑动 ? Math.sin(t * 28) * 0.24 : Math.sin(t * 3) * 0.08;
      const 创甩 = 重创.激活 ? 重创.推向 * 0.65 * 重创.包络 : 0;
      this.红领巾飘带左.rotation.set(0.18 - 极速拉扯度 * 0.16 + 抖, 0.18 + 惯性态.离心甩 * 0.25 + 创甩, 0);
      this.红领巾飘带右.rotation.set(0.18 - 极速拉扯度 * 0.16 - 抖, -0.18 + 惯性态.离心甩 * 0.25 + 创甩, 0);
      this.红领巾飘带左.scale.set(1, 1, 飘长);
      this.红领巾飘带右.scale.set(1, 1, 飘长);
    }

    if (this.舌头网格) {
      this.舌头网格.rotation.z = -0.35 + Math.sin(t * 11) * 0.18 + 惯性态.离心甩 * 0.24 + (重创.激活 ? 重创.震波 * 0.55 : 0);
      this.舌头网格.scale.setScalar(重创.激活 ? 1.45 : 1.0);
    }

    // 盖腿毯随冲线蹬脚和高速微颤
    if (this.盖腿毯网格) {
      this.盖腿毯网格.rotation.x = Math.PI / 2 + 0.06 + (是冲线 ? Math.sin(t * 20) * 0.14 : 0);
    }

    // 双腿：平时瘫垂抖动，冲线/飞天时兴奋蹬踢
    if (是冲线 || 是飞天) {
      const 蹬频 = 是飞天 ? 20 : 18;
      this.左腿组.rotation.set(-0.28 + Math.sin(t * 蹬频) * 0.34, 0.1, -0.06);
      this.右腿组.rotation.set(-0.28 - Math.sin(t * 蹬频) * 0.34, -0.1, 0.06);
    } else {
      this.左腿组.rotation.set(手摇倍频 * 0.04, 0.06, -0.05 + 惯性态.离心甩 * 0.04);
      this.右腿组.rotation.set(-手摇倍频 * 0.04, -0.06, 0.05 + 惯性态.离心甩 * 0.04);
    }

    // 猴尾随极速拉直拉长、冲线狂甩
    for (let i = 0; i < this.猴尾段.length; i++) {
      const 尾 = this.猴尾段[i];
      const 翘 = 是冲线 ? 0.55 : (i === 0 ? 0.26 : i === 1 ? 0.32 : 0.38) * (1.0 - 极速拉扯度 * 0.72);
      const 摆 = Math.sin(t * (是冲线 ? 18 : 正在跑动 ? 13 : 3.2) - i * 0.75) * (是冲线 ? 0.36 : 正在跑动 ? 0.20 : 0.08);
      尾.rotation.set(翘, 惯性态.离心甩 * 0.24 + 摆, 0);
      尾.scale.set(1, 1, 1.0 + 极速拉扯度 * 0.30);
    }

    // -----------------------------------------
    // 4. 手臂肌肉紧绷充血表现 + 极速手摇圆周轨道与模糊轨迹扇
    // -----------------------------------------
    const 左推力 = 正在跑动 ? Math.max(0, Math.cos(this.手摇相位)) : 0;
    const 右推力 = 正在跑动 ? Math.max(0, Math.cos(this.手摇相位 + 0.5)) : 0;
    const 紧绷底力 = 是起步 ? 0.42 : 加速中 ? 0.48 : 正在跑动 ? 0.18 : 0;
    const 左肌涨 = 1.0 + 紧绷底力 + 左推力 * 0.28;
    const 右肌涨 = 1.0 + 紧绷底力 + 右推力 * 0.28;

    if (this.左二头肌 && this.左前臂肌 && this.右二头肌 && this.右前臂肌) {
      this.左二头肌.scale.set(左肌涨, 1.45, 左肌涨 * 1.08);
      this.左前臂肌.scale.set(左肌涨 * 0.96, 1.55, 左肌涨);
      this.右二头肌.scale.set(右肌涨, 1.45, 右肌涨 * 1.08);
      this.右前臂肌.scale.set(右肌涨 * 0.96, 1.55, 右肌涨);
    }
    if (this.紧绷肌材) {
      this.紧绷肌材.emissiveIntensity = 0.08 + 紧绷底力 * 0.65 + (是大喷 ? 0.22 : 0);
    }

    this.轮椅枢纽.updateMatrix();
    let 相L = -this.手摇相位;
    let 相R = -this.手摇相位 - 0.5;

    if (this.左金箍棒) {
      this.左金箍棒.visible = false;
      this.左金箍棒.scale.set(1, 1, 1);
    }
    if (this.右金箍棒) {
      this.右金箍棒.visible = false;
      this.右金箍棒.scale.set(1, 1, 1);
    }

    if (重创.激活 && !是攻击 && !是复位) {
      // 【重创！受击形变：双手被炸离推圈狂甩失控】
      this.肩枢左.rotation.set(-0.45 + 重创.震波 * 0.55, 0.35, 1.05 * 重创.包络 + 0.2);
      this.肘枢左.rotation.set(-0.55 - Math.abs(重创.震波) * 0.45, 0, 0);
      this.肩枢右.rotation.set(-0.45 - 重创.震波 * 0.55, -0.35, -1.05 * 重创.包络 - 0.2);
      this.肘枢右.rotation.set(-0.55 - Math.abs(重创.震波) * 0.45, 0, 0);
    } else if (是复位) {
      if (复相 < 0.55) {
        this.肩枢左.rotation.set(-0.6, 0.2, 0.72);
        this.肘枢左.rotation.set(-0.85, 0, 0);
        this.肩枢右.rotation.set(-0.6, -0.2, -0.72);
        this.肘枢右.rotation.set(-0.85, 0, 0);
      } else {
        this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.40 * k, 0.14 * k, 上臂长, 前臂长);
        this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.40 * k, 0.14 * k, 上臂长, 前臂长);
      }
    } else if (是飞天) {
      // 飞天悬空：双手放开轮圈向外狂扇扑腾保持悬浮！
      this.肩枢左.rotation.set(-0.25 + Math.sin(t * 16) * 0.38, 0.18, 0.85 + Math.cos(t * 16) * 0.42);
      this.肘枢左.rotation.set(-0.55 + Math.sin(t * 16) * 0.35, 0, 0);
      this.肩枢右.rotation.set(-0.25 - Math.sin(t * 16) * 0.38, -0.18, -0.85 - Math.cos(t * 16) * 0.42);
      this.肘枢右.rotation.set(-0.55 - Math.sin(t * 16) * 0.35, 0, 0);
    } else if (是攻击) {
      if (是左攻) {
        this.肩枢左.rotation.set(-0.22 * 攻出击, 0.24 * 攻出击, 0.55 * 攻蓄力 - 1.50 * 攻出击);
        this.肘枢左.rotation.set(-0.90 * 攻蓄力 - 0.08 * 攻出击, 0, 0);
        if (this.左金箍棒) {
          this.左金箍棒.visible = true;
          this.左金箍棒.scale.set(1 + 0.15 * 攻出击, 1 + 2.55 * 攻出击, 1 + 0.15 * 攻出击);
        }
        this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 摇心Y + Math.sin(相R) * 摇轮半径, 摇心Z + Math.cos(相R) * 摇轮半径, 上臂长, 前臂长);
      } else {
        this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 摇心Y + Math.sin(相L) * 摇轮半径, 摇心Z + Math.cos(相L) * 摇轮半径, 上臂长, 前臂长);
        this.肩枢右.rotation.set(-0.22 * 攻出击, -0.24 * 攻出击, -0.55 * 攻蓄力 + 1.50 * 攻出击);
        this.肘枢右.rotation.set(-0.90 * 攻蓄力 - 0.08 * 攻出击, 0, 0);
        if (this.右金箍棒) {
          this.右金箍棒.visible = true;
          this.右金箍棒.scale.set(1 + 0.15 * 攻出击, 1 + 2.55 * 攻出击, 1 + 0.15 * 攻出击);
        }
      }
    } else if (是冲线) {
      // 冲线：左手死命单手极速狂搓左轮，右手高高举起朝天攥拳画圈猛挥庆祝
      相L = -this.手摇相位 * 1.45;
      this.求解双臂手摇(
        1,
        this.肩枢左,
        this.肘枢左,
        this.猴手左,
        手推圈半宽,
        摇心Y + Math.sin(相L) * 摇轮半径,
        摇心Z + Math.cos(相L) * 摇轮半径,
        上臂长,
        前臂长
      );
      this.肩枢右.rotation.set(0.22 + Math.sin(t * 20) * 0.28, -0.15 + Math.cos(t * 20) * 0.22, 0.36 + Math.cos(t * 20) * 0.22);
      this.肘枢右.rotation.set(0.35 + Math.cos(t * 20) * 0.32, 0, 0);
    } else if (是打晕 || 是撞车) {
      this.肩枢左.rotation.set(Math.sin(t * 18) * 0.85, 0.2, -0.55);
      this.肘枢左.rotation.set(-1.1 + Math.cos(t * 16) * 0.4, 0, 0);
      this.肩枢右.rotation.set(-Math.sin(t * 18) * 0.85, -0.2, 0.55);
      this.肘枢右.rotation.set(-1.1 + Math.sin(t * 16) * 0.4, 0, 0);
    } else if (是急刹) {
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.30 * k, 0.30 * k, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.30 * k, 0.30 * k, 上臂长, 前臂长);
    } else if (!正在跑动) {
      const 呼吸 = Math.sin(t * 2.2) * 0.025 * k;
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.42 * k + 呼吸, 0.08 * k, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.42 * k + 呼吸, 0.08 * k, 上臂长, 前臂长);
    } else if (是起步) {
      // 起步预备：双手抓住手推圈上部高频猛力前后试探搓轮蓄力
      const 搓 = Math.sin(this.手摇相位 * 2.2) * 0.65;
      相L = Math.PI / 2 - 搓;
      相R = Math.PI / 2 + 搓;
      this.求解双臂手摇(
        1,
        this.肩枢左,
        this.肘枢左,
        this.猴手左,
        手推圈半宽,
        摇心Y + Math.sin(相L) * 摇轮半径,
        摇心Z + Math.cos(相L) * 摇轮半径,
        上臂长,
        前臂长
      );
      this.求解双臂手摇(
        -1,
        this.肩枢右,
        this.肘枢右,
        this.猴手右,
        -手推圈半宽,
        摇心Y + Math.sin(相R) * 摇轮半径,
        摇心Z + Math.cos(相R) * 摇轮半径,
        上臂长,
        前臂长
      );
    } else {
      // 狂飙手摇：双臂咬死外手推圈高速连续画圈猛摇
      this.求解双臂手摇(
        1,
        this.肩枢左,
        this.肘枢左,
        this.猴手左,
        手推圈半宽,
        摇心Y + Math.sin(相L) * 摇轮半径,
        摇心Z + Math.cos(相L) * 摇轮半径,
        上臂长,
        前臂长
      );
      this.求解双臂手摇(
        -1,
        this.肩枢右,
        this.肘枢右,
        this.猴手右,
        -手推圈半宽,
        摇心Y + Math.sin(相R) * 摇轮半径,
        摇心Z + Math.cos(相R) * 摇轮半径,
        上臂长,
        前臂长
      );
    }

    // 更新手推圈周围 6 层手臂极快旋转模糊轨迹扇
    const 更新单侧轨迹 = (
      片表: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[],
      符号: number,
      当前相: number,
      启用: boolean
    ) => {
      const 拖尾跨度 = 0.22 + 转速强度 * 0.24;
      for (let i = 0; i < 片表.length; i++) {
        const 片 = 片表[i];
        if (!启用) {
          片.组.visible = false;
          continue;
        }
        const 拖相 = 当前相 + (i + 1) * 拖尾跨度 * (是起步 ? Math.sin(t * 28) * 0.6 : 1);
        const py = 摇心Y + Math.sin(拖相) * 摇轮半径;
        const pz = 摇心Z + Math.cos(拖相) * 摇轮半径;
        片.组.visible = true;
        片.组.position.set(符号 * (手推圈半宽 + 0.015 * k), py, pz);
        片.组.rotation.set(-拖相 + Math.PI / 2, 0, 0);
        const 衰减 = 1.0 - i / 片表.length;
        const 缩 = 0.85 + 衰减 * 0.35;
        片.组.scale.set(1, 缩, 1.0 + 转速强度 * 0.55);
        片.材.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        片.材.opacity = 转速强度 * 衰减 * (加速中 ? 0.52 : 0.36);
      }
    };
    更新单侧轨迹(this.左轨迹片, 1, 相L, 显示虚影轨迹);
    更新单侧轨迹(this.右轨迹片, -1, 相R, 显示虚影轨迹 && !是冲线);

    // -----------------------------------------
    // 5. 世界空间向后拖尾动态残影
    // -----------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        const 后飘速度 = 速度 < 8 ? 11 : 3.2;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * dt);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.左影轮.rotation.x = g.轮椅角X * 0.45;
        g.右影轮.rotation.x = g.轮椅角X * 0.45;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (跑动速度 > 14 || 加速中 || 是冲线) && !是急刹 && !是打晕;
    const 采样间隔 = 是大喷 ? 0.02 : 是双喷 ? 0.026 : 0.04;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.25);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_临时向量2);
        可用.轮椅角X = -翘头角;
        可用.轮椅角Z = 侧倾角;

        const hy = 后轮半径 + 摇心Y + Math.sin(相L) * 摇轮半径;
        const hz = -0.34 * k + 摇心Z + Math.cos(相L) * 摇轮半径;
        可用.左影臂.position.set(手推圈半宽, hy, hz);
        可用.右影臂.position.set(-手推圈半宽, hy, hz);

        可用.材质.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        可用.初始透明度 = 是大喷 ? 0.46 : 是双喷 ? 0.38 : 0.26;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 0.17;
      }
    }

    // -----------------------------------------
    // 6. 氨气冲刺与冲线轮子摇出漫天火花（轮缘热光环 + 擦地/推圈飞溅火星）
    // -----------------------------------------
    const 需要轮火花 = (加速中 || 是冲线) && !是急刹 && !是打晕 && !是撞车;
    if (this.火花环材 && this.左火花环 && this.右火花环) {
      this.左火花环.visible = 需要轮火花;
      this.右火花环.visible = 需要轮火花;
      if (需要轮火花) {
        const 闪 = 0.65 + Math.abs(Math.sin(t * 58)) * 0.35;
        this.火花环材.color.setHex(Math.sin(t * 44) > 0 ? 0xfb923c : 0xfacc15);
        this.火花环材.opacity = (是大喷 ? 0.78 : 是双喷 ? 0.62 : 0.44) * 闪;
      }
    }

    if (需要轮火花) {
      const 火花劲 = 是大喷 ? 1.35 : 是双喷 ? 1.12 : 0.88;
      const 火花频 = 是大喷 ? 195 : 是双喷 ? 145 : 95;
      this.轮子火花计时 += dt * 火花频;
      const 本帧发射 = Math.min(10, Math.floor(this.轮子火花计时));
      this.轮子火花计时 -= Math.floor(this.轮子火花计时);

      for (let s = 0; s < 本帧发射; s++) {
        const 粒 =
          this.轮子火花池.find((p) => p.存活时间 >= p.寿命) ||
          this.轮子火花池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
        const 符号 = Math.random() < 0.5 ? 1 : -1;
        const 来自推圈切向 = Math.random() < 0.42;

        if (来自推圈切向) {
          // 从高速手摇的外圈/大轮后下半圈切向狠狠甩出火星子
          const 射角 = -Math.PI * 0.5 + (Math.random() - 0.35) * 1.15;
          const 半径 = 后轮半径 - 0.02 * k;
          粒.位置.set(
            符号 * (轮距半宽 + (Math.random() - 0.2) * 0.08 * k),
            Math.max(0.04 * k, 枢纽高Y + Math.sin(射角) * 半径),
            -0.34 * k + Math.cos(射角) * 半径
          );
          粒.速度.set(
            符号 * (1.4 + Math.random() * 4.4) * 火花劲,
            (2.2 + Math.random() * 6.4) * 火花劲,
            -(9.5 + Math.random() * 12.5) * 火花劲
          );
        } else {
          // 轮底擦地狂喷金橙炽热火花雨
          粒.位置.set(
            符号 * (轮距半宽 + (Math.random() - 0.5) * 0.08 * k),
            Math.max(0.03 * k, 枢纽高Y - 后轮半径 + 0.05 * k),
            -0.34 * k - (0.04 + Math.random() * 0.16) * k
          );
          粒.速度.set(
            符号 * (1.2 + Math.random() * 5.0) * 火花劲,
            (3.0 + Math.random() * 7.2) * 火花劲,
            -(11.0 + Math.random() * 14.0) * 火花劲
          );
        }

        粒.存活时间 = 0;
        粒.寿命 = (0.16 + Math.random() * 0.22) * (是大喷 ? 1.2 : 1.0);
        粒.粗度 = (0.75 + Math.random() * 0.85) * (是大喷 ? 1.25 : 1.0);
        粒.长度 = (0.9 + Math.random() * 1.45) * 火花劲;
      }
    } else {
      this.轮子火花计时 = 0;
    }

    for (let i = 0; i < this.轮子火花池.length; i++) {
      const p = this.轮子火花池[i];
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        const 进度 = p.存活时间 / p.寿命;
        p.速度.y -= 20.0 * dt;
        p.速度.multiplyScalar(Math.max(0.5, 1.0 - 0.85 * dt));
        p.位置.addScaledVector(p.速度, dt);
        if (p.位置.y < 0.025 * k && p.速度.y < 0) {
          p.位置.y = 0.025 * k;
          p.速度.y = Math.abs(p.速度.y) * 0.42;
          p.速度.x += (Math.random() - 0.5) * 2.4;
        }
        p.mesh.visible = true;
        p.mesh.position.copy(p.位置);
        _火花方向.copy(p.速度);
        if (_火花方向.lengthSq() > 1e-5) {
          _火花方向.normalize();
          p.mesh.quaternion.setFromUnitVectors(_正Z轴, _火花方向);
        }
        const 衰 = 1.0 - 进度;
        p.mesh.scale.set(p.粗度 * 衰, p.粗度 * 衰, p.长度 * (0.35 + 0.85 * 衰));
      } else {
        p.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 8. 杯杯菇模型 (纤维质感高大肥胖圆柱身 + 紫红绒感大伞帽 + 完整侧倒滚筒与阻力回弹减速)
// ==========================================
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
        轨色: [0.46, 0.28, 0.58],
        烟色: [0.85, 0.78, 0.90],
        烟起大: 键后缀 === 'mushroom-drum' ? 0.75 : 0.4,
        烟终大: 2.5,
        烟频: 0.036,
        烟浓: 1.0,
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

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(攻相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 攻蓄力 = 是攻击 ? Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度)) : 0;
    const 攻出击 = 是攻击 ? 踹相.蹬腿度 : 0;
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xc084fc, 0xf5d0fe, 1.68, 1.05, 0.12);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(24, 有效速度) : 有效速度;
    const 正在跑动 = 跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天;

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
    const 目标侧倒 = 加速中 && !是急刹 && !是打晕 && !是撞车 && !是复位 ? 1.0 : 0.0;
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

    let 复倒Z = 0;
    let 复转Y = 0;
    let 复横X = 0;
    if (是飞天) {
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
    } else if (是起步) {
      中心高 += Math.abs(Math.sin(t * 9.0)) * 0.14 * km;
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
    this.总枢.position.set(
      Math.max(-0.35 * km, Math.min(0.35 * km, 惯性态.离心甩 * 0.05 * km)) + 复横X + 攻横X + 创横X,
      是飞天 || 是复位 ? 中心高 : Math.max(最小菇离地, 中心高 - 刹车压沉),
      0
    );
    this.总枢.rotation.set(0, 复转Y + (重创.激活 ? 重创.推向 * 0.42 * 重创.包络 : 0), 0);

    // 外层滚筒前滚轴 + 中层侧倒90度轴（含阻力回弹向另一侧的晃荡过冲！）
    const 滚转权 = Math.max(0, Math.min(1, 侧正权 * 1.15));
    this.翻滚轮枢.rotation.set(this.翻滚角 * 滚转权, 0, 0);
    this.侧倒枢.rotation.set(
      0,
      0,
      this.侧倒权 * (Math.PI / 2) + (1 - 侧正权) * 直立侧倾 + 复倒Z
    );

    if (this.漂移触点组.length >= 3) {
      const 滚筒着地 = 侧正权 > 0.5;
      this.漂移触点组[0].贴地 = !是否腾空 && !滚筒着地 && !是冲线 && !是复位;
      this.漂移触点组[1].贴地 = !是否腾空 && !滚筒着地 && !是冲线 && !是复位;
      this.漂移触点组[2].贴地 = !是否腾空 && 滚筒着地 && !是复位;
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
    } else if (是飞天) {
      胖压扁Y = 0.94 + Math.sin(t * 8) * 0.06;
      胖摊宽XZ = 1.04 - Math.sin(t * 8) * 0.04;
      身前倾X = -0.14;
      身侧歪Z = Math.sin(t * 4.2) * 0.12;
    } else if (是攻击) {
      胖压扁Y = 1.0 - 0.16 * 攻蓄力 + 0.10 * 攻出击;
      胖摊宽XZ = 1.0 + 0.14 * 攻蓄力 - 0.08 * 攻出击;
      身前倾X = 0.08 * 攻蓄力;
      身侧歪Z = 攻向 * 0.32 * 攻蓄力 - 攻向 * 0.46 * 攻出击;
    } else if (是起步) {
      胖压扁Y = 0.86 + Math.sin(t * 18) * 0.08;
      胖摊宽XZ = 1.12 - Math.sin(t * 18) * 0.06;
      身前倾X = 0.18;
      身侧歪Z = Math.sin(t * 14) * 0.18;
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
    if (是打晕) {
      帽前倾 = Math.sin(t * 15) * 0.24;
      帽偏转 = Math.sin(t * 7.5) * 0.35;
      帽侧倾 = Math.cos(t * 15) * 0.28;
    } else if (是复位) {
      const 晃 = Math.sin(复相 * Math.PI * 3.5) * (1 - 复相);
      帽前倾 = 晃 * 0.26;
      帽侧倾 = 晃 * 0.38;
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
      const 嘴张 = 重创.激活 ? 1.88 : 是冲线 || 加速中 ? 1.35 : 回弹进 > 0.2 ? 1.4 : 是打晕 ? 0.65 : 1.0 + Math.sin(t * 3.5) * 0.15;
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
      } else if (是冲线) {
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
        const 后飘速度 = 速度 < 8 ? 10 : 3.0;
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

function 平滑阶跃(边缘0: number, 边缘1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - 边缘0) / (边缘1 - 边缘0 || 1)));
  return t * t * (3 - 2 * t);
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
    材质: THREE.MeshBasicMaterial;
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
    const 火花几何 = new THREE.BoxGeometry(0.028, 0.028, 0.15);
    for (let i = 0; i < 36; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff3b0 : i % 2 === 0 ? 0xffb703 : 0xff6d00,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(火花几何, 材质);
      mesh.visible = false;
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
        烟频: 48,
        烟浓: 0.44,
        有火花: true,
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

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是起步 = this.当前动作 === '起步抖动';
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(攻相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 攻蓄力 = 是攻击 ? Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度)) : 0;
    const 攻出击 = 是攻击 ? 踹相.蹬腿度 : 0;
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xff6b00, 0x38bdf8, 2.08, 1.58, -0.02);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在跑动 = 有效速 > 0.5 || 加速中 || this.当前动作 === '拐弯歪身子';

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
    const 实况漂移 = Math.abs(漂移角) > 0.08 && !是否腾空 && !是冲线 && !是急刹 && !是打晕 && !是撞车;
    const 演示漂移 = !环境 && this.当前动作 === '拐弯歪身子' && Math.abs(侧偏) > 0.22;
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

    if (是起步) {
      this.热身计时 += dt;
      const 周 = this.热身计时 % 3.0;
      if (周 < 1.35) {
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
        右大腿震颤 = Math.sin(t * 32) * 0.05;
      } else if (周 < 2.2) {
        const 抖 = Math.sin(t * 36) * 0.10;
        目标重心横移X = -0.14;
        目标胯骨侧倾Z = 0.08;
        左腿X = -0.24 + 抖;
        左腿Z = 0.09 * tk;
        左膝X = 0.48 + 抖;
        左脚X = -0.18 + Math.sin(t * 28) * 0.20;
        右腿X = 0.04;
        右腿Z = -0.09 * tk;
        右膝X = 0.10;
        右脚X = -0.14;
        左大腿震颤 = Math.sin(t * 42) * 0.08;
      } else {
        const 颤 = Math.sin(t * 42) * 0.03;
        总高Y = -0.18 + 颤;
        总倾X = 0.18;
        左腿X = -0.42;
        左腿Z = 0.11 * tk;
        左膝X = 0.78;
        左脚X = -0.36;
        右腿X = 0.22;
        右腿Z = -0.11 * tk;
        右膝X = 0.35;
        右脚X = -0.57;
        左大腿震颤 = Math.sin(t * 50) * 0.07;
        右大腿震颤 = -Math.sin(t * 50) * 0.07;
      }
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
    if (漂权 > 0.01 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位) {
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

    if (!是起步) {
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

    if (重创.激活) {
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

    const 总偏移X = (是起步 ? 0 : Math.max(-0.24, Math.min(0.24, 离心 * 0.11 + 震 * 0.04))) + this.稳重心横移X + (重创.激活 ? 重创.推向 * 0.28 * 重创.包络 : 0);
    this.总枢.position.set(总偏移X, 总高Y, 0);
    this.总枢.rotation.set(总倾X, 总转Y, 总倾Z);
    this.胯骨组.rotation.z = this.稳胯骨侧倾Z;

    // -----------------------------------------
    // 3. 膝关节弹性形变 + 拖鞋物理铰链碰撞反馈
    // -----------------------------------------
    const 左摆落地 = Math.sin(this.步态相位) * 0.96 - Math.cos(this.步态相位) * 0.22;
    const 右摆落地 = Math.sin(this.步态相位 + Math.PI) * 0.96 - Math.cos(this.步态相位 + Math.PI) * 0.22;
    const 强漂中 = 漂权 > 0.42 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位;
    const 左着地 = 是飞天 || (是复位 && 复相 < 0.34)
      ? false
      : 是左攻
        ? false
        : 强漂中
          ? 漂向 < 0
          : !正在跑动 || 是急刹 || (是起步 && this.热身计时 % 3.0 < 1.35) || (Math.cos(this.步态相位) < 0.15 && 左摆落地 <= 0.24);
    const 右着地 = 是飞天 || (是复位 && 复相 < 0.34)
      ? false
      : 是右攻
        ? false
        : 强漂中
          ? 漂向 > 0
          : !正在跑动 || 是急刹 || (!是起步 && Math.cos(this.步态相位 + Math.PI) < 0.15 && 右摆落地 <= 0.24);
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

    const 胸泵 = 加速中 ? 1.10 + Math.abs(Math.sin(t * 16)) * 0.08 : 1.0 + Math.sin(t * 3.5) * 0.04;
    this.左胸肌.scale.set(1.18 * 胸泵, 0.90 * 胸泵, 0.74 * 胸泵);
    this.右胸肌.scale.set(1.18 * 胸泵, 0.90 * 胸泵, 0.74 * 胸泵);

    this.左大臂枢.rotation.set(左大臂X, 0, 左大臂Z);
    this.左小臂枢.rotation.set(左小臂X, 0, 0);
    this.右大臂枢.rotation.set(右大臂X, 0, 右大臂Z);
    this.右小臂枢.rotation.set(右小臂X, 0, 0);

    if (this.牛尾枢) {
      this.牛尾枢.rotation.x = 加速中 ? 0.85 + Math.sin(t * 28) * 0.28 : 0.25 + Math.sin(t * 6) * 0.16;
      this.牛尾枢.rotation.z = 离心 * 0.45 + Math.sin(t * 7) * 0.32;
    }

    if (this.牛头枢) {
      if (重创.激活) {
        this.牛头枢.rotation.set(
          -0.25 * 重创.包络 + 重创.震波 * 0.32,
          -重创.推向 * 0.62 * 重创.包络,
          重创.推向 * 0.44 * 重创.包络
        );
      } else if (是打晕) {
        this.牛头枢.rotation.set(Math.sin(t * 14) * 0.35, Math.sin(t * 8) * 0.55, Math.cos(t * 14) * 0.45);
      } else if (是冲线) {
        this.牛头枢.rotation.set(-0.20 + Math.sin(t * 12) * 0.16, Math.sin(t * 7) * 0.32, Math.cos(t * 10) * 0.16);
      } else {
        this.牛头枢.rotation.set(
          -(this.上身仰X * 0.62) + (正在跑动 ? Math.sin(this.步态相位 * 2) * 0.07 : Math.sin(t * 3.5) * 0.04),
          侧偏 * 0.30,
          -离心 * 0.20 - this.上身歪Z * 0.30
        );
      }
      if (this.牛下巴) {
        this.牛下巴.position.y = 重创.激活
          ? -0.095
          : 加速中 || 是冲线
            ? -0.058
            : -0.040 - Math.abs(Math.sin(t * 4.5)) * 0.010;
      }
      if (this.鼻环枢) {
        this.鼻环枢.rotation.x = 重创.激活
          ? -0.82 * 重创.包络 + 重创.震波 * 0.45
          : 加速中
            ? -0.55 + Math.sin(t * 24) * 0.25
            : Math.sin(t * 5) * 0.12;
        this.鼻环枢.rotation.z = 重创.激活
          ? 重创.震波 * 0.72
          : Math.max(-0.55, Math.min(0.55, 离心 * 0.32 + 震 * 0.22));
      }
      if (this.左牛耳 && this.右牛耳) {
        const 耳扇 = 重创.激活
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

    if (!是否腾空最终) {
      const 最小防穿差 =
        是复位 && 复相 < 0.34
          ? Math.max(0, 左测.差值, 右测.差值)
          : Math.max(左测.差值, 右测.差值);
      const 腾空兜底 =
        是冲线 || (正在跑动 && !是急刹 && !是起步 && 漂权 < 0.35 && !是攻击 && !是复位)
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
      if (是否腾空最终 || 是冲线 || (是复位 && 复相 < 0.34)) {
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
    if (!是否腾空最终 && !是冲线) {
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
        const 后移速 = 速度 < 8 ? 11 : 3.2;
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
let _花岗岩石纹理: THREE.CanvasTexture | null = null;
function 获取花岗岩石纹理(): THREE.CanvasTexture {
  if (_花岗岩石纹理) return _花岗岩石纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c727c';
  ctx.fillRect(0, 0, 256, 256);

  // 粗糙岩石斑驳颗粒与矿点
  for (let i = 0; i < 900; i++) {
    const x = (Math.sin(i * 37.9) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 61.3) * 0.5 + 0.5) * 256;
    const r = 1.2 + (i % 5) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 46, 52, 0.28)' : i % 3 === 1 ? 'rgba(162, 170, 182, 0.24)' : 'rgba(92, 98, 108, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 深色岩石裂纹脉络
  ctx.strokeStyle = 'rgba(30, 33, 38, 0.45)';
  ctx.lineWidth = 1.6;
  for (let c = 0; c < 18; c++) {
    let x = ((c * 59) % 240) + 8;
    let y = ((c * 97) % 240) + 8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += Math.sin(c * 7 + s * 2.1) * 20;
      y += Math.cos(c * 5 + s * 1.7) * 20;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _花岗岩石纹理 = tex;
  return tex;
}

let _金发丝纹理: THREE.CanvasTexture | null = null;
function 获取金发丝纹理(): THREE.CanvasTexture {
  if (_金发丝纹理) return _金发丝纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#d97706');
  grad.addColorStop(0.35, '#fbbf24');
  grad.addColorStop(0.75, '#fde047');
  grad.addColorStop(1, '#fef08a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 64; i++) {
    const x = i * 2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 251, 210, 0.35)' : 'rgba(180, 95, 10, 0.25)';
    ctx.fillRect(x, 0, 1.2, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _金发丝纹理 = tex;
  return tex;
}

interface 精巧五指组 {
  掌枢: THREE.Group;
  四指: {
    基枢: THREE.Group;
    中枢: THREE.Group;
    末枢: THREE.Group;
    基础外展: number;
    自然曲: number;
  }[];
  拇指: {
    基枢: THREE.Group;
    末枢: THREE.Group;
    符号: number;
  };
}

interface 石怪巨臂组 {
  大臂枢: THREE.Group;
  上臂骨: THREE.Bone;
  二头肌泵骨: THREE.Bone;
  小臂枢: THREE.Bone;
  前臂扭骨: THREE.Bone;
  腕枢: THREE.Bone;
  手掌: 精巧五指组;
  掌跟点: THREE.Object3D;
  拳底点: THREE.Object3D;
  指尖点: THREE.Object3D;
}

interface 金发束链 {
  根枢: THREE.Group;
  中枢: THREE.Group;
  梢枢: THREE.Group;
  基础Y: number;
  基础Z: number;
  相位偏: number;
}

export class 小肥石模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 石身枢!: THREE.Group;
  private 腰骨!: THREE.Bone;
  private 胸肩骨!: THREE.Bone;
  private 石脑枢!: THREE.Group;
  private 红唇总枢!: THREE.Group;
  private 上唇枢!: THREE.Group;
  private 下唇枢!: THREE.Group;
  private 左石眼!: THREE.Mesh;
  private 右石眼!: THREE.Mesh;

  private 左巨臂!: 石怪巨臂组;
  private 右巨臂!: 石怪巨臂组;
  private 左竹竿大腿!: THREE.Group;
  private 左竹竿小腿!: THREE.Group;
  private 右竹竿大腿!: THREE.Group;
  private 右竹竿小腿!: THREE.Group;
  private 金发束组: 金发束链[] = [];
  private 左刘海枢!: THREE.Group;
  private 右刘海枢!: THREE.Group;

  private 步态相位 = 0;
  private 热身计时 = 0;
  private 上帧左着地 = true;
  private 上帧右着地 = true;
  private 火花计时 = 0;
  private 平滑支撑Y = 0;
  private 后飘权 = 0;
  private 惯性 = new 角色惯性器();

  // 金色漂移长发二阶弹簧状态
  private 金发侧甩Z = 0;
  private 金发侧甩Z速 = 0;
  private 金发飘扬X = 0;
  private 金发飘扬X速 = 0;
  private 漂移权重 = 0;
  private 平滑漂移向 = 1;

  private 火花池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
  }[] = [];

  private 石粉池: {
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
    身倾X: number;
    左臂角X: number;
    左臂角Z: number;
    右臂角X: number;
    右臂角Z: number;
    发飘角Z: number;
    身枢: THREE.Group;
    左臂: THREE.Group;
    右臂: THREE.Group;
    发片: THREE.Group;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始透明度: number;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('stone', '小肥石', '');
    this.参数 = { 手臂夸张度: 1.08, 金发长度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '手臂夸张度', 名称: '巨臂围度', 类型: '数字', 最小值: 0.85, 最大值: 1.35, 步长: 0.05, 默认值: 1.08 },
      { 键: '金发长度', 名称: '长发长度', 类型: '数字', 最小值: 0.75, 最大值: 1.40, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const ak = this.参数.手臂夸张度 || 1.08;
    const hk = this.参数.金发长度 || 1.0;

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    const 石纹理 = 获取花岗岩石纹理();
    const 花岗岩肌肉材 = new THREE.MeshStandardMaterial({
      map: 石纹理,
      bumpMap: 石纹理,
      bumpScale: 0.022,
      roughness: 0.72,
      metalness: 0.08,
      vertexColors: true,
    });
    const 花岗岩石材 = new THREE.MeshStandardMaterial({
      map: 石纹理,
      bumpMap: 石纹理,
      bumpScale: 0.024,
      roughness: 0.84,
      metalness: 0.06,
    });
    const 指节岩材 = new THREE.MeshStandardMaterial({
      color: 0x5c626c,
      roughness: 0.62,
      metalness: 0.10,
    });
    const 指甲光材 = 光滑着色(0x3a3e46);
    const 深岩缝材 = 粗糙着色(0x464a52);
    const 萎缩灰腿材 = 粗糙着色(0x9498a0);
    const 金发材 = new THREE.MeshStandardMaterial({
      map: 获取金发丝纹理(),
      roughness: 0.34,
      metalness: 0.18,
    });
    const 红唇材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x450514,
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.08,
    });
    const 唇高光材 = 光滑着色(0xff8fa3);
    const 唇缝深材 = 粗糙着色(0x2a0810);
    const 眼白材 = 光滑着色(0xf8fafc);
    const 黑瞳材 = 粗糙着色(0x111111);
    const 铁石管材 = 金属着色(0x3f434a);

    // -----------------------------------------
    // 一、雕刻级倒三角肌肉躯干蒙皮（胸大肌中缝、六块腹肌、人鱼线、背阔肌、斜方肌，收缩成窄石臀）
    // -----------------------------------------
    this.石身枢 = new THREE.Group();
    this.石身枢.position.set(0, 0.96, 0);
    this.总枢.add(this.石身枢);

    {
      const N周 = 32;
      const N环 = 24;
      const posArr: number[] = [];
      const uvArr: number[] = [];
      const colArr: number[] = [];
      const sIdxArr: number[] = [];
      const sWgtArr: number[] = [];
      const triArr: number[] = [];

      const 顶中心Y = 0.60;
      const 底中心Y = -0.35;

      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1); // 0 = 顶斜方颈圈, 1 = 萎缩窄臀底
        const yCoord = 0.59 - u * 0.93;

        // 倒三角体态基础宽深（肩背超宽 -> 收束细腰窄臀）
        let baseRx = 0.22;
        let baseRz = 0.19;
        if (u < 0.18) {
          const k = u / 0.18;
          baseRx = 0.18 + Math.sin(k * Math.PI * 0.5) * 0.37;
          baseRz = 0.16 + Math.sin(k * Math.PI * 0.5) * 0.19;
        } else if (u < 0.48) {
          const k = (u - 0.18) / 0.30;
          baseRx = 0.55 - k * 0.14;
          baseRz = 0.35 - k * 0.06;
        } else if (u < 0.80) {
          const k = (u - 0.48) / 0.32;
          baseRx = 0.41 - k * 0.15;
          baseRz = 0.29 - k * 0.06;
        } else {
          const k = (u - 0.80) / 0.20;
          baseRx = 0.26 - k * 0.06;
          baseRz = 0.23 - k * 0.04;
        }

        const wChest = 平滑阶跃(0.75, 0.34, u);
        const wWaist = 1.0 - wChest;

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +1 左, -1 右
          const cA = Math.cos(ang); // +1 前, -1 后
          const absS = Math.abs(sA);

          let rx = baseRx;
          let rz = baseRz;
          let shade = 1.0;

          // 1. 斜方肌厚山峰（顶部肩颈连接处）
          const trapEnv = Math.exp(-Math.pow((u - 0.10) / 0.10, 2));
          if (cA < 0.25) {
            const trapBump = trapEnv * Math.pow(Math.max(0, 1 - absS * 1.1), 0.7) * 0.12;
            rz += trapBump;
            shade -= trapEnv * Math.exp(-Math.pow(sA / 0.12, 2)) * 0.12;
          }

          // 2. 刀刻胸大肌 + 清晰胸肌中缝与下缘沟
          const pecU = Math.exp(-Math.pow((u - 0.28) / 0.11, 2));
          if (cA > 0.10 && pecU > 0.04) {
            const pecPair = Math.sin(Math.min(1, absS / 0.72) * Math.PI);
            const sternalCleft = Math.exp(-Math.pow(sA / 0.10, 2));
            const subPecLine = Math.exp(-Math.pow((u - 0.38) / 0.032, 2));
            rz += pecU * cA * (pecPair * 0.135 - sternalCleft * 0.055);
            rz -= subPecLine * cA * 0.042;
            shade += pecU * cA * (pecPair * 0.08 - sternalCleft * 0.28) - subPecLine * Math.max(0, cA) * 0.22;
          }

          // 3. 六块分明石腹肌 + 腹白线 + 人鱼线
          const absEnv = Math.exp(-Math.pow((u - 0.58) / 0.18, 2));
          if (cA > 0.25 && absEnv > 0.05) {
            const absRow = Math.max(0, Math.sin(((u - 0.40) / 0.36) * Math.PI * 3));
            const lineaAlba = Math.exp(-Math.pow(sA / 0.09, 2));
            const lateralEdge = Math.exp(-Math.pow((absS - 0.34) / 0.08, 2));
            const sixPack = absEnv * Math.pow(absS < 0.34 ? Math.sin((absS / 0.34) * Math.PI) : 0, 0.75) * absRow;
            rz += cA * (sixPack * 0.058 - lineaAlba * 0.030 - lateralEdge * 0.022);
            shade += cA * (sixPack * 0.07 - lineaAlba * 0.24 - (1 - absRow) * absEnv * 0.16);
          }

          // 4. 侧肋前锯肌与外斜肌（V 字人鱼线）
          const serratusEnv = Math.exp(-Math.pow((u - 0.46) / 0.12, 2)) * Math.exp(-Math.pow((absS - 0.78) / 0.18, 2));
          const serrWave = Math.sin(u * 42 + absS * 6) * 0.5 + 0.5;
          rx += serratusEnv * serrWave * 0.028;
          shade -= serratusEnv * (1 - serrWave) * 0.15;

          const vCut = Math.exp(-Math.pow((u - 0.76) / 0.08, 2)) * Math.max(0, cA) * Math.exp(-Math.pow((absS - 0.45) / 0.14, 2));
          rz -= vCut * 0.024;
          shade -= vCut * 0.22;

          // 5. 背阔肌大翅膀 + 深脊柱沟
          if (cA < -0.10) {
            const backAmt = -cA;
            const latEnv = Math.exp(-Math.pow((u - 0.30) / 0.18, 2));
            const spineGroove = Math.exp(-Math.pow(sA / 0.12, 2));
            const latWing = latEnv * Math.sin(Math.min(1, absS) * Math.PI * 0.85);
            rx += latEnv * Math.pow(absS, 1.5) * 0.09;
            rz += backAmt * (latWing * 0.08 - spineGroove * 0.055);
            shade += backAmt * (latWing * 0.05 - spineGroove * 0.28);
          }

          // 6. 萎缩石臀两小瓣
          if (u > 0.76 && cA < -0.1) {
            const glute = Math.exp(-Math.pow((u - 0.88) / 0.10, 2)) * Math.sin(Math.min(1, absS) * Math.PI);
            const cleft = Math.exp(-Math.pow(sA / 0.10, 2));
            rz += (-cA) * (glute * 0.042 - cleft * 0.028);
            shade -= (-cA) * cleft * 0.22;
          }

          const vx = sA * rx;
          const vz = cA * rz;
          posArr.push(vx, yCoord, vz);
          uvArr.push(1 - Math.abs((p / N周) * 2 - 1), u);
          const cl = Math.max(0.55, Math.min(1.12, shade));
          colArr.push(cl, cl, cl);
          sIdxArr.push(0, 1, 0, 0);
          sWgtArr.push(wWaist, wChest, 0, 0);
        }
      }

      const 顶心点 = posArr.length / 3;
      posArr.push(0, 顶中心Y, 0);
      uvArr.push(0.5, 0);
      colArr.push(0.95, 0.95, 0.95);
      sIdxArr.push(1, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      const 底心点 = posArr.length / 3;
      posArr.push(0, 底中心Y, -0.02);
      uvArr.push(0.5, 1);
      colArr.push(0.75, 0.75, 0.75);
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
        triArr.push(顶心点, p, pN);
        const last = (N环 - 1) * N周;
        triArr.push(底心点, last + pN, last + p);
      }

      const 躯干几何 = new THREE.BufferGeometry();
      躯干几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      躯干几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      躯干几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
      躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
      躯干几何.setIndex(triArr);
      躯干几何.computeVertexNormals();

      this.腰骨 = new THREE.Bone();
      this.腰骨.position.set(0, -0.32, 0);
      this.胸肩骨 = new THREE.Bone();
      this.胸肩骨.position.set(0, 0.46, 0);
      this.腰骨.add(this.胸肩骨);

      const 躯干骨架 = new THREE.Skeleton([this.腰骨, this.胸肩骨]);
      const 躯干网格 = new THREE.SkinnedMesh(躯干几何, 花岗岩肌肉材);
      躯干网格.castShadow = true;
      躯干网格.receiveShadow = true;
      躯干网格.frustumCulled = false;
      躯干网格.add(this.腰骨);
      躯干网格.bind(躯干骨架);
      this.石身枢.add(躯干网格);
    }

    // 背后双石筒尾气喷口（绑在胸肩背阔肌后侧）
    this.尾气挂点组 = [];
    for (const sx of [-0.21, 0.21]) {
      const 石管 = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.28, 8), 铁石管材);
      石管.rotation.x = Math.PI / 2 + 0.18;
      石管.position.set(sx, 0.08, -0.44);
      石管.castShadow = true;
      this.胸肩骨.add(石管);

      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.12, -0.60);
      this.胸肩骨.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // -----------------------------------------
    // 二、萎缩加粗一圈、跑起来依然在屁股后乱飘的两条小细腿（绑在窄腰臀骨上）
    // -----------------------------------------
    const 建竹竿小腿 = (符号: number) => {
      const 大腿枢 = new THREE.Group();
      大腿枢.position.set(符号 * 0.11, -0.02, -0.06);
      this.腰骨.add(大腿枢);

      const 细大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.30, 8), 萎缩灰腿材);
      细大腿.position.y = -0.15;
      大腿枢.add(细大腿);

      const 竹节膝 = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), 深岩缝材);
      竹节膝.position.y = -0.30;
      大腿枢.add(竹节膝);

      const 小腿枢 = new THREE.Group();
      小腿枢.position.y = -0.30;
      大腿枢.add(小腿枢);

      const 细小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.29, 8), 萎缩灰腿材);
      细小腿.position.y = -0.145;
      小腿枢.add(细小腿);

      const 迷你碎石脚 = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.042, 0.130), 深岩缝材);
      迷你碎石脚.position.set(0, -0.29, 0.036);
      小腿枢.add(迷你碎石脚);

      return { 大腿枢, 小腿枢 };
    };
    const 左竹 = 建竹竿小腿(1);
    const 右竹 = 建竹竿小腿(-1);
    this.左竹竿大腿 = 左竹.大腿枢;
    this.左竹竿小腿 = 左竹.小腿枢;
    this.右竹竿大腿 = 右竹.大腿枢;
    this.右竹竿小腿 = 右竹.小腿枢;

    // -----------------------------------------
    // 三、石脑壳 + 烈焰红唇 + 多束分段金色漂移长发（随胸肩联动）
    // -----------------------------------------
    this.石脑枢 = new THREE.Group();
    this.石脑枢.position.set(0, 0.50, 0.06);
    this.胸肩骨.add(this.石脑枢);

    const 石脑袋 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), 花岗岩石材);
    石脑袋.scale.set(1.06, 1.02, 1.08);
    石脑袋.position.set(0, 0.16, 0.04);
    石脑袋.castShadow = true;
    this.石脑枢.add(石脑袋);

    // 粗石眉骨与小眼神
    for (const sx of [-1, 1]) {
      const 石眉 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.048, 0.10), 深岩缝材);
      石眉.position.set(sx * 0.105, 0.245, 0.27);
      石眉.rotation.z = -sx * 0.22;
      this.石脑枢.add(石眉);

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), 眼白材);
      眼白.scale.set(1.15, 0.68, 0.6);
      眼白.position.set(sx * 0.105, 0.195, 0.265);
      const 黑瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), 黑瞳材);
      黑瞳.position.set(sx * 0.102, 0.195, 0.288);
      this.石脑枢.add(眼白, 黑瞳);
      if (sx > 0) this.左石眼 = 黑瞳;
      else this.右石眼 = 黑瞳;
    }

    // 超醒目油亮烈焰红唇（可嘟嘴飞吻、呲牙！）
    this.红唇总枢 = new THREE.Group();
    this.红唇总枢.position.set(0, 0.055, 0.305);
    this.石脑枢.add(this.红唇总枢);

    const 唇腔 = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), 唇缝深材);
    唇腔.scale.set(1.42, 0.42, 0.45);
    this.红唇总枢.add(唇腔);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.position.set(0, 0.028, 0.015);
    for (const sx of [-1, 1]) {
      const 上唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), 红唇材);
      上唇峰.scale.set(1.38, 0.64, 0.85);
      上唇峰.position.set(sx * 0.052, 0.008, 0);
      上唇峰.rotation.z = -sx * 0.22;
      this.上唇枢.add(上唇峰);
    }
    const 上唇心 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), 红唇材);
    上唇心.scale.set(1.15, 0.68, 0.92);
    上唇心.position.set(0, 0.012, 0.014);
    this.上唇枢.add(上唇心);
    this.红唇总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.position.set(0, -0.032, 0.015);
    const 下厚唇 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.145, 6, 10), 红唇材);
    下厚唇.rotation.z = Math.PI / 2;
    下厚唇.scale.set(1.0, 1.0, 0.95);
    this.下唇枢.add(下厚唇);
    const 下唇高光 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), 唇高光材);
    下唇高光.scale.set(2.4, 0.42, 0.52);
    下唇高光.position.set(0.02, 0.012, 0.044);
    this.下唇枢.add(下唇高光);
    this.红唇总枢.add(this.下唇枢);

    // 金色漂移长发：发顶罩 + 两侧飘拂刘海 + 7束3节柔性随风甩飞金发
    const 金发顶帽 = new THREE.Mesh(new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), 金发材);
    金发顶帽.scale.set(1.12, 0.92, 1.18);
    金发顶帽.position.set(0, 0.24, 0.01);
    金发顶帽.rotation.x = -0.22;
    this.石脑枢.add(金发顶帽);

    const 建甩刘海 = (符号: number) => {
      const 枢 = new THREE.Group();
      枢.position.set(符号 * 0.20, 0.34, 0.18);
      const 片 = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.44 * hk, 5), 金发材);
      片.scale.set(1.2, 1.0, 0.45);
      片.position.set(符号 * 0.05, -0.18 * hk, -0.06);
      片.rotation.z = 符号 * 0.32;
      片.rotation.x = 0.24;
      枢.add(片);
      this.石脑枢.add(枢);
      return 枢;
    };
    this.左刘海枢 = 建甩刘海(1);
    this.右刘海枢 = 建甩刘海(-1);

    this.金发束组 = [];
    for (let hi = 0; hi < 7; hi++) {
      const frac = (hi - 3) / 3;
      const yaw = frac * 0.78;
      const 段长 = (0.34 - Math.abs(frac) * 0.05) * hk;
      const 宽 = 0.125 - Math.abs(frac) * 0.022;

      const 根枢 = new THREE.Group();
      根枢.position.set(Math.sin(yaw) * 0.24, 0.31 - Math.abs(frac) * 0.05, -Math.cos(yaw) * 0.22);
      根枢.rotation.y = yaw;
      this.石脑枢.add(根枢);

      const 根片 = new THREE.Mesh(new THREE.BoxGeometry(宽, 段长, 0.058), 金发材);
      根片.position.set(0, -段长 * 0.48, -0.02);
      根片.castShadow = true;
      根枢.add(根片);

      const 中枢 = new THREE.Group();
      中枢.position.set(0, -段长 * 0.92, -0.02);
      根枢.add(中枢);

      const 中片 = new THREE.Mesh(new THREE.BoxGeometry(宽 * 0.88, 段长 * 0.95, 0.044), 金发材);
      中片.position.set(0, -段长 * 0.46, 0);
      中枢.add(中片);

      const 梢枢 = new THREE.Group();
      梢枢.position.set(0, -段长 * 0.88, 0);
      中枢.add(梢枢);

      const 梢片 = new THREE.Mesh(new THREE.ConeGeometry(宽 * 0.56, 段长 * 0.92, 4), 金发材);
      梢片.rotation.x = Math.PI;
      梢片.scale.set(1.15, 1.0, 0.42);
      梢片.position.set(0, -段长 * 0.42, 0);
      梢枢.add(梢片);

      this.金发束组.push({
        根枢,
        中枢,
        梢枢,
        基础Y: yaw * 0.35,
        基础Z: frac * 0.18,
        相位偏: hi * 0.85,
      });
    }

    // -----------------------------------------
    // 四、雕塑级连续蒙皮巨臂 + 精巧五指关节手掌（告别几何体硬拼！）
    // -----------------------------------------
    const 建精巧五指石掌 = (符号: number): 精巧五指组 => {
      const 掌枢 = new THREE.Group();
      掌枢.rotation.order = 'YXZ';

      // 1. 雕刻斜角手掌主体（ExtrudeGeometry 带圆润倒角）
      const pw = 0.142 * ak; // 半掌宽（总宽 0.284*ak）
      const ph = 0.235 * ak; // 掌长
      const pd = 0.088 * ak; // 掌厚
      const palmShape = new THREE.Shape();
      palmShape.moveTo(-pw * 0.78, 0);
      palmShape.lineTo(pw * 0.78, 0);
      palmShape.quadraticCurveTo(pw * 1.02, -ph * 0.42, pw * 1.04, -ph * 0.84);
      palmShape.quadraticCurveTo(pw * 0.45, -ph * 1.03, 0, -ph * 1.04);
      palmShape.quadraticCurveTo(-pw * 0.45, -ph * 1.00, -pw * 0.96, -ph * 0.80);
      palmShape.quadraticCurveTo(-pw * 0.98, -ph * 0.38, -pw * 0.78, 0);

      const 掌心几何 = new THREE.ExtrudeGeometry(palmShape, {
        depth: pd,
        bevelEnabled: true,
        bevelThickness: 0.022 * ak,
        bevelSize: 0.018 * ak,
        bevelSegments: 3,
        curveSegments: 10,
      });
      掌心几何.translate(0, 0, -pd * 0.5);
      const 掌心 = new THREE.Mesh(掌心几何, 花岗岩石材);
      掌心.castShadow = true;
      掌心.receiveShadow = true;
      掌枢.add(掌心);

      // 腕骨隆起 + 大鱼际肌群 + 小鱼际肌群 + 掌背四条肌腱骨脊（掌心朝 +Z，手背朝 -Z，拇指在 符号 * X 侧）
      const 大鱼际 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * ak, 10, 8), 花岗岩石材);
      大鱼际.scale.set(0.88, 1.48, 0.74);
      大鱼际.position.set(符号 * 0.078 * ak, -ph * 0.48, 0.036 * ak);
      大鱼际.rotation.z = -符号 * 0.22;
      掌枢.add(大鱼际);

      const 小鱼际 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * ak, 8, 8), 花岗岩石材);
      小鱼际.scale.set(0.74, 1.56, 0.68);
      小鱼际.position.set(-符号 * 0.098 * ak, -ph * 0.52, 0.030 * ak);
      掌枢.add(小鱼际);

      // 掌心横纹肌丘（指根垫）
      const 指根肉垫 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * ak, 0.18 * ak, 4, 8), 指节岩材);
      指根肉垫.rotation.z = Math.PI / 2;
      指根肉垫.position.set(0, -ph * 0.88, 0.036 * ak);
      掌枢.add(指根肉垫);

      // 2. 四根精巧三节手指（食指、中指、无名指、小指）
      const 指配置 = [
        { x: 符号 * 0.098 * ak, y: -ph * 0.94, len: 0.94, th: 1.00, splay: 0.07, nat: 0.26 },
        { x: 符号 * 0.032 * ak, y: -ph * 0.99, len: 1.06, th: 1.04, splay: 0.02, nat: 0.30 },
        { x: -符号 * 0.034 * ak, y: -ph * 0.96, len: 0.97, th: 0.96, splay: -0.03, nat: 0.34 },
        { x: -符号 * 0.096 * ak, y: -ph * 0.88, len: 0.78, th: 0.82, splay: -0.09, nat: 0.40 },
      ];

      const 四指: 精巧五指组['四指'] = [];
      for (const cfg of 指配置) {
        // 掌背肌腱隆起线条
        const 掌背筋 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * ak, 0.017 * ak, ph * 0.68, 6), 指节岩材);
        掌背筋.position.set(cfg.x * 0.86, -ph * 0.52, -0.048 * ak);
        掌背筋.rotation.z = Math.atan2(cfg.x * 0.18, ph * 0.68);
        掌枢.add(掌背筋);

        const L1 = 0.118 * cfg.len * ak;
        const L2 = 0.088 * cfg.len * ak;
        const L3 = 0.068 * cfg.len * ak;
        const R0 = 0.032 * cfg.th * ak;

        const 基枢 = new THREE.Group();
        基枢.position.set(cfg.x, cfg.y, 0.004 * ak);
        掌枢.add(基枢);

        const 基节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 1.05, 8, 7), 指节岩材);
        基枢.add(基节球);
        const 近指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.96, R0 * 0.84, L1, 8), 花岗岩石材);
        近指骨.position.y = -L1 * 0.5;
        近指骨.castShadow = true;
        基枢.add(近指骨);

        const 中枢 = new THREE.Group();
        中枢.position.y = -L1;
        基枢.add(中枢);

        const 中节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.88, 8, 7), 指节岩材);
        中枢.add(中节球);
        const 中指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.84, R0 * 0.72, L2, 8), 花岗岩石材);
        中指骨.position.y = -L2 * 0.5;
        中指骨.castShadow = true;
        中枢.add(中指骨);

        const 末枢 = new THREE.Group();
        末枢.position.y = -L2;
        中枢.add(末枢);

        const 末节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.74, 7, 6), 指节岩材);
        末枢.add(末节球);
        const 远指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.72, R0 * 0.54, L3, 8), 花岗岩石材);
        远指骨.position.y = -L3 * 0.5;
        远指骨.castShadow = true;
        末枢.add(远指骨);

        const 指尖帽 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.54, 7, 6), 花岗岩石材);
        指尖帽.position.y = -L3;
        末枢.add(指尖帽);

        // 精巧石指甲面（位于远节手背 -Z 侧）
        const 指甲 = new THREE.Mesh(new THREE.BoxGeometry(R0 * 0.95, L3 * 0.58, 0.008 * ak), 指甲光材);
        指甲.position.set(0, -L3 * 0.62, -R0 * 0.60);
        末枢.add(指甲);

        四指.push({
          基枢,
          中枢,
          末枢,
          基础外展: cfg.splay,
          自然曲: cfg.nat,
        });
      }

      // 3. 灵活可对握的精巧石大拇指（双关节：近节 + 远节 + 指甲）
      const 拇基枢 = new THREE.Group();
      拇基枢.position.set(符号 * 0.136 * ak, -ph * 0.42, 0.034 * ak);
      掌枢.add(拇基枢);

      const 拇R = 0.038 * ak;
      const 拇L1 = 0.106 * ak;
      const 拇L2 = 0.084 * ak;

      const 拇基球 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 1.05, 8, 7), 指节岩材);
      拇基枢.add(拇基球);
      const 拇近节 = new THREE.Mesh(new THREE.CylinderGeometry(拇R * 0.96, 拇R * 0.84, 拇L1, 8), 花岗岩石材);
      拇近节.position.y = -拇L1 * 0.5;
      拇近节.castShadow = true;
      拇基枢.add(拇近节);

      const 拇末枢 = new THREE.Group();
      拇末枢.position.y = -拇L1;
      拇基枢.add(拇末枢);

      const 拇末球 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 0.86, 8, 7), 指节岩材);
      拇末枢.add(拇末球);
      const 拇远节 = new THREE.Mesh(new THREE.CylinderGeometry(拇R * 0.82, 拇R * 0.60, 拇L2, 8), 花岗岩石材);
      拇远节.position.y = -拇L2 * 0.5;
      拇远节.castShadow = true;
      拇末枢.add(拇远节);

      const 拇指尖 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 0.60, 7, 6), 花岗岩石材);
      拇指尖.position.y = -拇L2;
      拇末枢.add(拇指尖);

      const 拇指甲 = new THREE.Mesh(new THREE.BoxGeometry(拇R * 1.02, 拇L2 * 0.56, 0.009 * ak), 指甲光材);
      拇指甲.position.set(0, -拇L2 * 0.60, -拇R * 0.66);
      拇末枢.add(拇指甲);

      return {
        掌枢,
        四指,
        拇指: { 基枢: 拇基枢, 末枢: 拇末枢, 符号 },
      };
    };

    const 建雕塑级巨臂 = (符号: number): 石怪巨臂组 => {
      const N周 = 24;
      const N环 = 38;
      const posArr: number[] = [];
      const uvArr: number[] = [];
      const colArr: number[] = [];
      const sIdxArr: number[] = [];
      const sWgtArr: number[] = [];
      const triArr: number[] = [];

      // 骨骼下标：0=骨_肩, 1=骨_上臂, 2=骨_二头肌泵, 3=骨_肘, 4=骨_前臂, 5=骨_腕
      const 臂总长 = 1.24; // y 从 +0.16 (三角肌顶) 到 -1.08 (手腕)
      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1);
        const yCoord = 0.16 - u * 臂总长;

        // 沿臂长的肌束剖面控制
        let baseR = 0.16 * ak;
        if (u < 0.24) {
          // 三角肌肩冠：饱满圆弧肩峰，至止点微收束
          const k = u / 0.24;
          baseR = ak * (0.14 + Math.sin(k * Math.PI * 0.85) * 0.17);
        } else if (u < 0.56) {
          // 上臂：比施瓦辛格还夸张的二头/三头肌围度
          const k = (u - 0.24) / 0.32;
          baseR = ak * (0.21 + Math.sin(k * Math.PI) * 0.105);
        } else if (u < 0.64) {
          // 肘节微收束
          const k = (u - 0.56) / 0.08;
          baseR = ak * (0.21 - Math.sin(k * Math.PI) * 0.025);
        } else {
          // 前臂：上段肱桡肌暴胀 -> 稳步收束至结实腕部
          const k = (u - 0.64) / 0.36;
          const flare = Math.exp(-Math.pow((k - 0.24) / 0.24, 2)) * 0.075;
          baseR = ak * (0.205 - k * 0.085 + flare);
        }

        // 蒙皮权重分配
        const wUpElbow = 平滑阶跃(0.46, 0.64, u);
        const wElbowFore = 平滑阶跃(0.64, 0.90, u);
        const wForeWrist = 平滑阶跃(0.90, 1.0, u);

        const wShoulder = (1 - 平滑阶跃(0.06, 0.20, u)) * 0.72;
        const wBicepPump = Math.exp(-Math.pow((u - 0.36) / 0.11, 2)) * 0.62 * (1 - wUpElbow);
        const wUpper = Math.max(0, 1 - wShoulder - wUpElbow - wBicepPump);
        const wElbow = Math.max(0, wUpElbow * (1 - wElbowFore));
        const wForearm = Math.max(0, wElbowFore * (1 - wForeWrist));
        const wWrist = wForeWrist;

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +1 左(-X/+X按方向)
          const cA = Math.cos(ang); // +1 前(二头/掌面), -1 后(三头/肘尖)
          const outX = 符号 * sA; // +1 外侧面, -1 内侧面
          let rMod = baseR;
          let shade = 1.0;

          // 1. 三角肌三束拉丝与止点 V 型深沟
          const deltEnv = Math.exp(-Math.pow((u - 0.13) / 0.09, 2));
          if (deltEnv > 0.05) {
            const frontHead = Math.max(0, cA) * Math.exp(-Math.pow((outX - 0.35) / 0.45, 2));
            const sideHead = Math.max(0, outX) * Math.exp(-Math.pow(cA / 0.55, 2));
            const rearHead = Math.max(0, -cA) * Math.exp(-Math.pow((outX - 0.30) / 0.45, 2));
            const headBump = frontHead * 0.048 + sideHead * 0.062 + rearHead * 0.044;
            const striation = (Math.sin(ang * 6) * 0.5 + 0.5) * 0.012;
            rMod += deltEnv * ak * (headBump + striation);
            shade += deltEnv * (headBump * 1.4 - 0.04);
          }
          const deltV = Math.exp(-Math.pow((u - 0.24) / 0.032, 2)) * Math.max(0, outX + 0.2);
          rMod -= deltV * ak * 0.032;
          shade -= deltV * 0.25;

          // 2. 上臂：超大二头肌峰（带长短头分沟） + 内外侧深肌间隔线 + 马蹄形三头肌！
          const upperEnv = Math.exp(-Math.pow((u - 0.38) / 0.13, 2));
          if (upperEnv > 0.05) {
            const bicepPeak = cA > 0 ? Math.pow(cA, 1.35) * 0.098 : 0;
            const bicepSplit = cA > 0.3 ? Math.exp(-Math.pow(outX / 0.22, 2)) * 0.016 : 0;
            // 外侧/内侧二头与三头肌分隔深槽（肌肉线条核心！）
            const septum = Math.exp(-Math.pow((cA + 0.06) / 0.22, 2));
            // 背面马蹄形三头肌双峰 + 肌腱平切
            const tricepLat = cA < 0 ? Math.pow(-cA, 1.1) * Math.exp(-Math.pow((outX - 0.45) / 0.42, 2)) * 0.078 : 0;
            const tricepLong = cA < 0 ? Math.pow(-cA, 1.1) * Math.exp(-Math.pow((outX + 0.45) / 0.42, 2)) * 0.072 : 0;
            const tricepNotch = cA < -0.5 ? Math.exp(-Math.pow(outX / 0.22, 2)) * Math.exp(-Math.pow((u - 0.46) / 0.06, 2)) * 0.036 : 0;

            rMod += upperEnv * ak * (bicepPeak - bicepSplit - septum * 0.038 + tricepLat + tricepLong - tricepNotch);
            shade += upperEnv * ((bicepPeak + tricepLat) * 0.8 - septum * 0.32 - bicepSplit * 3.5 - tricepNotch * 2.5);
          }

          // 3. 肘窝前褶与后肘尖（尺骨鹰嘴）
          const elbowEnv = Math.exp(-Math.pow((u - 0.58) / 0.045, 2));
          if (elbowEnv > 0.05) {
            const olecranon = cA < -0.45 ? Math.pow(-cA, 1.5) * 0.038 : 0;
            const crease = cA > 0.45 ? cA * 0.024 : 0;
            rMod += elbowEnv * ak * (olecranon - crease);
            shade -= elbowEnv * (crease * 4.5 + Math.abs(outX) * 0.06);
          }

          // 4. 前臂：粗壮肱桡肌外脊 + 屈肌/伸肌两条纵向肌肉沟！
          const foreEnv = Math.exp(-Math.pow((u - 0.74) / 0.14, 2));
          if (foreEnv > 0.05) {
            const brachio = Math.max(0, outX * 0.7 + cA * 0.6) * 0.052;
            const flexor = cA > 0.15 ? Math.exp(-Math.pow((outX + 0.35) / 0.42, 2)) * 0.042 : 0;
            const foreGrooves = Math.exp(-Math.pow((cA - 0.25) / 0.14, 2)) + Math.exp(-Math.pow((cA + 0.32) / 0.14, 2));
            rMod += foreEnv * ak * (brachio + flexor - foreGrooves * 0.018);
            shade += foreEnv * ((brachio + flexor) * 1.1 - foreGrooves * 0.18);
          }

          // 腕部扁圆造型（横宽纵略扁）
          const wristFlat = 平滑阶跃(0.86, 1.0, u);
          const rx = rMod * (1.02 + wristFlat * 0.12);
          const rz = rMod * (1.00 - wristFlat * 0.20);

          posArr.push(sA * rx, yCoord, cA * rz);
          uvArr.push(1 - Math.abs((p / N周) * 2 - 1), u * 1.8);
          const cl = Math.max(0.56, Math.min(1.12, shade));
          colArr.push(cl, cl, cl);

          const weights: [number, number][] = [
            [0, wShoulder],
            [1, wUpper],
            [2, wBicepPump],
            [3, wElbow],
            [4, wForearm],
            [5, wWrist],
          ].sort((a, b) => b[1] - a[1]) as [number, number][];
          const top4 = weights.slice(0, 4);
          const sum = top4.reduce((acc, v) => acc + v[1], 0) || 1;
          for (let k = 0; k < 4; k++) {
            sIdxArr.push(top4[k][0]);
            sWgtArr.push(top4[k][1] / sum);
          }
        }
      }

      const 顶心 = posArr.length / 3;
      posArr.push(0, 0.17, 0);
      uvArr.push(0.5, 0);
      colArr.push(0.95, 0.95, 0.95);
      sIdxArr.push(0, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      const 底心 = posArr.length / 3;
      posArr.push(0, -1.08, 0);
      uvArr.push(0.5, 1);
      colArr.push(0.82, 0.82, 0.82);
      sIdxArr.push(5, 0, 0, 0);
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

      const 臂几何 = new THREE.BufferGeometry();
      臂几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      臂几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      臂几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      臂几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
      臂几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
      臂几何.setIndex(triArr);
      臂几何.computeVertexNormals();

      const 大臂枢 = new THREE.Group();
      大臂枢.position.set(符号 * 0.56, 0.27, 0.03);
      this.胸肩骨.add(大臂枢);

      const 肩骨 = new THREE.Bone();
      const 上臂骨 = new THREE.Bone();
      上臂骨.position.set(0, -0.02, 0);
      肩骨.add(上臂骨);

      const 二头肌泵骨 = new THREE.Bone();
      二头肌泵骨.position.set(0, -0.26, 0);
      上臂骨.add(二头肌泵骨);

      const 小臂枢 = new THREE.Bone();
      小臂枢.position.set(0, -0.56, 0);
      上臂骨.add(小臂枢);

      const 前臂扭骨 = new THREE.Bone();
      前臂扭骨.position.set(0, -0.24, 0);
      小臂枢.add(前臂扭骨);

      const 腕枢 = new THREE.Bone();
      腕枢.position.set(0, -0.26, 0);
      前臂扭骨.add(腕枢);

      const 臂骨架 = new THREE.Skeleton([肩骨, 上臂骨, 二头肌泵骨, 小臂枢, 前臂扭骨, 腕枢]);
      const 臂网格 = new THREE.SkinnedMesh(臂几何, 花岗岩肌肉材);
      臂网格.castShadow = true;
      臂网格.receiveShadow = true;
      臂网格.frustumCulled = false;
      臂网格.add(肩骨);
      臂网格.bind(臂骨架);
      大臂枢.add(臂网格);

      const 手掌 = 建精巧五指石掌(符号);
      腕枢.add(手掌.掌枢);

      const 掌跟点 = new THREE.Object3D();
      掌跟点.position.set(0, -0.04 * ak, 0.066 * ak);
      手掌.掌枢.add(掌跟点);

      const 拳底点 = new THREE.Object3D();
      拳底点.position.set(0, -0.22 * ak, 0.066 * ak);
      手掌.掌枢.add(拳底点);

      const 指尖点 = new THREE.Object3D();
      指尖点.position.set(0, -0.50 * ak, 0.032 * ak);
      手掌.掌枢.add(指尖点);

      return { 大臂枢, 上臂骨, 二头肌泵骨, 小臂枢, 前臂扭骨, 腕枢, 手掌, 掌跟点, 拳底点, 指尖点 };
    };

    this.左巨臂 = 建雕塑级巨臂(1);
    this.右巨臂 = 建雕塑级巨臂(-1);

    // -----------------------------------------
    // 五、石拳/手掌摩擦路面火花池与石粉灰尘池
    // -----------------------------------------
    const 火花几何 = new THREE.BoxGeometry(0.032, 0.032, 0.16);
    for (let i = 0; i < 28; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffb703 : 0xff5400,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(火花几何, 材质);
      mesh.visible = false;
      this.模型组.add(mesh);
      this.火花池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.28,
      });
    }

    const 石粉几何 = new THREE.DodecahedronGeometry(0.13, 0);
    for (let i = 0; i < 22; i++) {
      const 材质 = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x9ca3af : 0xb8b2a6,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(石粉几何, 材质);
      mesh.visible = false;
      this.模型组.add(mesh);
      this.石粉池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.38,
        初始大小: 1,
        初始透明度: 0.56,
      });
    }

    // -----------------------------------------
    // 六、金发飘飞与巨臂飙车残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 影石材 = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0, depthWrite: false });
      const 影发材 = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, depthWrite: false });
      const 材质组 = [影石材, 影发材];

      const 身枢 = new THREE.Group();
      身枢.position.set(0, 0.96, 0);
      影组.add(身枢);

      const 影躯 = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.22, 0.92, 10), 影石材);
      影躯.scale.set(1.18, 1.0, 0.72);
      影躯.position.set(0, 0.14, 0.02);
      身枢.add(影躯);

      const 建影巨臂 = (符号: number) => {
        const 臂 = new THREE.Group();
        臂.position.set(符号 * 0.56, 0.41, 0.03);
        const 柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * ak, 0.16 * ak, 1.08, 7), 影石材);
        柱.position.y = -0.54;
        const 掌 = new THREE.Mesh(new THREE.BoxGeometry(0.28 * ak, 0.38 * ak, 0.18 * ak), 影石材);
        掌.position.set(0, -1.16, 0.04);
        臂.add(柱, 掌);
        身枢.add(臂);
        return 臂;
      };
      const 影左臂 = 建影巨臂(1);
      const 影右臂 = 建影巨臂(-1);

      const 影发片 = new THREE.Group();
      影发片.position.set(0, 0.96, -0.14);
      const 发尾块 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95 * hk, 5), 影发材);
      发尾块.rotation.x = Math.PI * 0.5;
      发尾块.scale.set(1.35, 1.0, 0.40);
      发尾块.position.set(0, 0, -0.45 * hk);
      影发片.add(发尾块);
      身枢.add(影发片);

      影组.visible = false;
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质组,
        身倾X: 0,
        左臂角X: 0,
        左臂角Z: 0,
        右臂角X: 0,
        右臂角Z: 0,
        发飘角Z: 0,
        身枢,
        左臂: 影左臂,
        右臂: 影右臂,
        发片: 影发片,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 999,
        寿命: 0.22,
        初始透明度: 0.34,
      });
    }

    // -----------------------------------------
    // 七、左右手掌/拳底专属漂移触点（只靠双手接触赛道！）
    // -----------------------------------------
    this.漂移触点组 = [];
    for (const [后缀, 挂点] of [
      ['stone-fist-l', this.左巨臂.拳底点],
      ['stone-fist-r', this.右巨臂.拳底点],
    ] as const) {
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点,
        贴地: true,
        宽: 0.38 * ak,
        轨色: [0.42, 0.44, 0.48],
        烟色: [0.76, 0.72, 0.66],
        烟起大: 1.35,
        烟终大: 3.6,
        烟频: 52,
        烟浓: 0.48,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 写手掌手指(
    掌: 精巧五指组,
    总曲: number,
    张开: number,
    拇曲: number,
    拇外展: number,
    食指直?: number,
    微颤?: number,
    四指曲?: number[],
    四指外展?: number[]
  ) {
    for (let i = 0; i < 掌.四指.length; i++) {
      const f = 掌.四指[i];
      const 颤 = 微颤 ? Math.sin(微颤 + i * 1.4) * 0.06 : 0;
      const 单曲 =
        四指曲 && 四指曲[i] !== undefined
          ? 四指曲[i]
          : i === 0 && 食指直 !== undefined
            ? 食指直
            : Math.max(0.02, 总曲 + (总曲 > 0.14 ? f.自然曲 * 0.16 : 0));
      const 节1 = -(单曲 * 0.88 + 颤);
      const 节2 = -(单曲 * 1.05 + 颤 * 0.7);
      const 节3 = -(单曲 * 0.76);
      const 外展Z =
        四指外展 && 四指外展[i] !== undefined
          ? 掌.拇指.符号 * 四指外展[i]
          : 掌.拇指.符号 * (f.基础外展 * (0.4 + 张开 * 2.4));
      f.基枢.rotation.set(节1, 0, 外展Z);
      f.中枢.rotation.set(节2, 0, 0);
      f.末枢.rotation.set(节3, 0, 0);
    }
    const s = 掌.拇指.符号;
    掌.拇指.基枢.rotation.set(-拇曲 * 0.82, -s * (0.35 + 拇曲 * 0.35), s * (0.28 + 拇外展));
    掌.拇指.末枢.rotation.set(-拇曲 * 0.95, 0, 0);
  }

  private 步进弹簧(当前: number, 速度: number, 目标: number, 刚度: number, 阻尼: number, dt: number): [number, number] {
    const a = (目标 - 当前) * 刚度 - 速度 * 阻尼;
    const ns = 速度 + a * dt;
    return [当前 + ns * dt, ns];
  }

  private 喷发拳底石粉火花(本地原点: THREE.Vector3, 火花数: number, 石粉数: number, 强度: number) {
    for (let k = 0; k < 火花数; k++) {
      const 颗 =
        this.火花池.find((p) => p.存活时间 >= p.寿命) ||
        this.火花池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      颗.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.34,
        Math.max(0.03, 本地原点.y + 0.03),
        本地原点.z + (Math.random() - 0.5) * 0.34
      );
      颗.速度.set(
        (Math.random() - 0.5) * (3.0 + 强度 * 2.4),
        1.8 + Math.random() * (3.0 + 强度 * 2.2),
        -(3.2 + Math.random() * (4.4 + 强度 * 3.8))
      );
      颗.存活时间 = 0;
      颗.寿命 = 0.20 + Math.random() * 0.14;
      颗.mesh.visible = true;
    }

    for (let k = 0; k < 石粉数; k++) {
      const 团 =
        this.石粉池.find((p) => p.存活时间 >= p.寿命) ||
        this.石粉池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      团.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.38,
        Math.max(0.08, 本地原点.y + 0.09),
        本地原点.z + (Math.random() - 0.5) * 0.38
      );
      团.速度.set(
        (Math.random() - 0.5) * (1.8 + 强度 * 1.2),
        0.8 + Math.random() * (1.4 + 强度 * 1.0),
        -(1.8 + Math.random() * (2.6 + 强度 * 1.8))
      );
      团.初始大小 = 0.8 + Math.random() * (0.5 + 强度 * 0.4);
      团.初始透明度 = 0.46 + 强度 * 0.18;
      团.存活时间 = 0;
      团.寿命 = 0.26 + Math.random() * 0.16;
      团.mesh.visible = true;
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const ak = this.参数.手臂夸张度 || 1.08;

    this.总枢.position.set(0, 0, 0);
    this.总枢.rotation.set(0, 0, 0);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 是否腾空 = !!环境?.是否腾空;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是起步 = this.当前动作 === '起步抖动';
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.72) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xf97316, 0xe2e8f0, 2.08, 1.44, 0.04);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在跑动 = 有效速 > 0.5 || 加速中 || this.当前动作 === '拐弯歪身子';

    const 步频倍率 = 是大喷 ? 1.80 : 是双喷 ? 1.55 : 是小喷 ? 1.28 : 1.0;
    const 步频 = (4.6 + (有效速 / 36) * 9.2) * 步频倍率;
    if (正在跑动) {
      this.步态相位 += dt * 步频;
    }

    const 漂移角 = 环境?.漂移侧滑角 || 0;
    const 实况漂移 = Math.abs(漂移角) > 0.08 && !是否腾空最终 && !是冲线 && !是急刹 && !是打晕 && !是撞车 && !是攻击 && !是复位;
    const 演示漂移 = !环境 && this.当前动作 === '拐弯歪身子' && Math.abs(侧偏) > 0.22;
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

    // 加速或飞天悬空时身体和腿脚往后飘的强度
    const 目标后飘 =
      !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是攻击 && !是复位
        ? 是飞天
          ? 0.65
          : 是大喷
            ? 1.0
            : 是双喷
              ? 0.80
              : 是小喷
                ? 0.58
                : 有效速 > 24
                  ? Math.min(0.28, ((有效速 - 24) / 22) * 0.28)
                  : 0
        : 0;
    this.后飘权 += (目标后飘 - this.后飘权) * (1 - Math.exp(-9 * dt));
    const 后飘 = this.后飘权;

    let 总高Y = 0;
    let 总倾X = 0;
    let 总倾Z = 0;
    let 总转Y = 0;

    let 石身倾X = 0;
    let 石身Z = 0;
    let 胸扭Y = 0;
    let 胸仰X = 0;

    let 左臂X = 0.06;
    let 左臂Z = 0.16;
    let 左臂Y = 0;
    let 左肘X = -0.18;
    let 左前臂旋 = 0;
    let 左掌Y = 0;
    let 左腕X = 0;
    let 左腕Z = 0;
    let 左臂泵 = 1.0;

    let 右臂X = 0.06;
    let 右臂Z = -0.16;
    let 右臂Y = 0;
    let 右肘X = -0.18;
    let 右前臂旋 = 0;
    let 右掌Y = 0;
    let 右腕X = 0;
    let 右腕Z = 0;
    let 右臂泵 = 1.0;

    // 五指手势控制状态
    let 左指曲 = 0.45;
    let 左指张 = 0.12;
    let 左拇曲 = 0.40;
    let 左拇张 = 0.12;
    let 左食指直: number | undefined;
    let 左指颤 = 0;
    let 左四指曲: number[] | undefined;
    let 左四指外展: number[] | undefined;

    let 右指曲 = 0.45;
    let 右指张 = 0.12;
    let 右拇曲 = 0.40;
    let 右拇张 = 0.12;
    let 右食指直: number | undefined;
    let 右指颤 = 0;
    let 右四指曲: number[] | undefined;
    let 右四指外展: number[] | undefined;

    let 左贴地权 = 0;
    let 右贴地权 = 0;

    let 嘟嘴度 = 0;
    let 张嘴度 = 0;
    let 复横X = 0;

    if (是起步) {
      // 起步倒数自动触发：摆姿势秀肌肉轮换（双臂二头肌 -> 侧胸飞吻 -> 蟹式蓄力）
      this.热身计时 += dt;
      const 周 = this.热身计时 % 3.0;
      const wA = 平滑阶跃(0.0, 0.25, 周) * (1 - 平滑阶跃(0.95, 1.25, 周));
      const wB = 平滑阶跃(0.95, 1.25, 周) * (1 - 平滑阶跃(1.95, 2.25, 周));
      const wC = 平滑阶跃(1.95, 2.25, 周) * (1 - 平滑阶跃(2.85, 3.0, 周));
      const wBase = 1 - Math.min(1, wA + wB + wC);
      const pA = wA + wBase;
      const pB = wB;
      const pC = wC;

      总高Y = Math.sin(t * 4.0) * 0.022;
      石身倾X = -0.06 * pA + 0.04 * pB + 0.16 * pC;
      胸仰X = -0.10 * pA - 0.04 * pB + 0.06 * pC;
      胸扭Y = Math.sin(t * 2.2) * 0.14 * pA + 0.34 * pB;

      左臂X = -0.35 * pA - 1.15 * pB - 0.56 * pC;
      左臂Z = 1.16 * pA + 0.48 * pB + 0.34 * pC;
      左臂Y = 0.24 * pA + 0.42 * pB + 0.54 * pC;
      左肘X = -1.74 * pA - 1.56 * pB - 1.48 * pC;
      左前臂旋 = 0.08 * pA + 0.32 * pB + 0.42 * pC;
      左腕X = -0.18 * pA + 0.32 * pB - 0.14 * pC;

      右臂X = -0.35 * pA - 0.22 * pB - 0.56 * pC;
      右臂Z = -1.16 * pA - 0.62 * pB - 0.34 * pC;
      右臂Y = -0.24 * pA - 0.18 * pB - 0.54 * pC;
      右肘X = -1.74 * pA - 1.42 * pB - 1.48 * pC;
      右前臂旋 = -0.08 * pA - 0.55 * pB - 0.42 * pC;
      右腕X = -0.18 * pA - 0.12 * pB - 0.14 * pC;

      const 抖泵 = Math.abs(Math.sin(t * 14)) * 0.08 * pC + Math.abs(Math.sin(t * 8)) * 0.06;
      左臂泵 = 1.32 + 抖泵;
      右臂泵 = 1.32 + 抖泵;

      左指曲 = 1.46 * pA + 0.22 * pB + 1.42 * pC;
      左指张 = 0.02 * pA + 0.34 * pB + 0.02 * pC;
      左拇曲 = 1.32 * pA + 0.18 * pB + 1.28 * pC;
      左拇张 = 0.02 * pA + 0.32 * pB + 0.02 * pC;

      右指曲 = 1.44;
      右指张 = 0.02;
      右拇曲 = 1.32;
      右拇张 = 0.02;
      嘟嘴度 = 0.4 + 0.8 * pB + Math.max(0, Math.sin(t * 6)) * 0.2;
    } else if (是冲线) {
      // 冲线：腾空高跳、双巨臂高举大字型展开、掌心朝前（+Z）比剪刀手（YES）+ 红唇飞吻！
      const 跳 = Math.abs(Math.sin(t * 5.8));
      总高Y = 0.22 + 跳 * 0.58;
      总转Y = Math.sin(t * 4.0) * 0.34;
      石身倾X = -0.14 + Math.sin(t * 8) * 0.08;
      胸仰X = -0.12;

      左臂X = -2.14 + Math.sin(t * 9) * 0.12;
      左臂Z = 0.68;
      左臂Y = 0.16;
      左肘X = -0.46 + Math.sin(t * 9) * 0.08;
      左前臂旋 = -1.06;
      左掌Y = -1.92;
      左腕X = 0.24;
      左腕Z = -0.10;

      右臂X = -2.14 - Math.sin(t * 9) * 0.12;
      右臂Z = -0.68;
      右臂Y = -0.16;
      右肘X = -0.46 - Math.sin(t * 9) * 0.08;
      右前臂旋 = 1.06;
      右掌Y = 1.92;
      右腕X = 0.24;
      右腕Z = 0.10;

      左臂泵 = 1.34;
      右臂泵 = 1.34;

      // 双手比YES：掌心正对前方，食指与中指笔直张成V字，无名指与小指紧扣，大拇指内扣压住无名指！
      左四指曲 = [0.02, 0.02, 1.56, 1.56];
      左四指外展 = [0.24, -0.22, -0.02, -0.08];
      左拇曲 = 1.38;
      左拇张 = -0.46;

      右四指曲 = [0.02, 0.02, 1.56, 1.56];
      右四指外展 = [0.24, -0.22, -0.02, -0.08];
      右拇曲 = 1.38;
      右拇张 = -0.46;

      嘟嘴度 = 0.75 + Math.abs(Math.sin(t * 10)) * 0.55;
    } else if (是飞天) {
      // 飞天悬空：石躯凌空飘浮、双巨臂在空中大幅划水游泳保持平衡、竹竿细腿向后飘甩！
      总高Y = Math.max(0.84, 环境?.飞行高度 ?? 1.06) + Math.sin(t * 4.8) * 0.15;
      石身倾X = 0.52 + Math.sin(t * 4.2) * 0.08;
      石身Z = -0.20;
      胸仰X = -0.14;
      总倾Z = Math.sin(t * 3.8) * 0.12;

      左臂X = -1.15 + Math.sin(t * 13) * 0.55;
      左臂Z = 0.65 + Math.cos(t * 13) * 0.32;
      左肘X = -0.35 - Math.abs(Math.sin(t * 13)) * 0.35;
      右臂X = -1.15 - Math.sin(t * 13) * 0.55;
      右臂Z = -0.65 - Math.cos(t * 13) * 0.32;
      右肘X = -0.35 - Math.abs(Math.cos(t * 13)) * 0.35;

      左指曲 = 0.38;
      左指张 = 0.24;
      右指曲 = 0.38;
      右指张 = 0.24;
      嘟嘴度 = 0.45 + Math.abs(Math.sin(t * 6)) * 0.35;
    } else if (是攻击) {
      // 捣乱水平横拳：上身挺直蓄力，紧接着在肩胸水平高度（y~1.44m）朝左(+X)或右(-X)笔直横挥暴胀巨石重拳！
      总高Y = -0.06 * 攻蓄力 + 0.14 * 攻出击;
      总倾Z = -攻向 * 0.10 * 攻蓄力 + 攻向 * 0.12 * 攻出击;
      石身倾X = -0.04 * 攻出击;
      胸扭Y = -攻向 * 0.45 * 攻蓄力 + 攻向 * 0.22 * 攻出击;
      胸仰X = -0.06 * 攻出击;

      if (是左攻) {
        左臂X = -0.25 * 攻蓄力;
        左臂Z = -0.58 * 攻蓄力 + 1.62 * 攻出击;
        左臂Y = -0.42 * 攻蓄力 - 0.18 * 攻出击;
        左肘X = -1.65 * 攻蓄力;
        左前臂旋 = 0;
        左臂泵 = 1.36 + 0.36 * 攻出击;
        左指曲 = 1.48;
        左指张 = 0.02;
        左拇曲 = 1.36;

        右臂X = -0.35;
        右臂Z = -0.52;
        右肘X = -1.25;
        右贴地权 = 0;
      } else {
        右臂X = -0.25 * 攻蓄力;
        右臂Z = 0.58 * 攻蓄力 - 1.62 * 攻出击;
        右臂Y = 0.42 * 攻蓄力 + 0.18 * 攻出击;
        右肘X = -1.65 * 攻蓄力;
        右前臂旋 = 0;
        右臂泵 = 1.36 + 0.36 * 攻出击;
        右指曲 = 1.48;
        右指张 = 0.02;
        右拇曲 = 1.36;

        左臂X = -0.35;
        左臂Z = 0.52;
        左肘X = -1.25;
        左贴地权 = 0;
      }
      张嘴度 = 0.65 * 攻出击;
    } else if (是复位) {
      // 专属复位：抛物线飞回跑道中间，陨石砸脸扑地 -> 十指撑地爆发俯卧撑震弹起身 -> 甩直金发补飞吻！
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * (1 - e);
          总高Y = Math.sin(p * Math.PI) * 1.75;
        }
        石身倾X = 0.85;
        左臂X = -1.25;
        左臂Z = 0.42;
        左肘X = -0.30;
        右臂X = -1.25;
        右臂Z = -0.42;
        右肘X = -0.30;
        张嘴度 = 0.65;
      } else if (复相 < 0.85) {
        const u = (复相 - 0.68) / 0.17;
        const 砸 = 1 - u;
        const 撑起 = Math.sin(u * Math.PI);
        总高Y = -0.20 * 砸 + 0.24 * 撑起;
        石身倾X = 0.92 * 砸 - 0.12 * u;
        胸仰X = -0.18 * 撑起;
        左臂X = -0.78 * 砸 - 0.35 * 撑起;
        左臂Z = 0.36;
        左肘X = -0.18 * 砸 - 1.15 * 撑起;
        左前臂旋 = 0.85;
        左掌Y = 2.05;
        左贴地权 = 1;
        右臂X = -0.78 * 砸 - 0.35 * 撑起;
        右臂Z = -0.36;
        右肘X = -0.18 * 砸 - 1.15 * 撑起;
        右前臂旋 = -0.85;
        右掌Y = -2.05;
        右贴地权 = 1;
        左臂泵 = 1.42;
        右臂泵 = 1.42;
        左指曲 = 0.03;
        左指张 = 0.42;
        左拇曲 = 0.04;
        左拇张 = 0.40;
        右指曲 = 0.03;
        右指张 = 0.42;
        右拇曲 = 0.04;
        右拇张 = 0.40;
        张嘴度 = 0.45 * 砸;
      } else {
        const 吻 = Math.sin(((复相 - 0.85) / 0.15) * Math.PI);
        总高Y = 0.14 * 吻;
        石身倾X = -0.16 * 吻;
        胸仰X = -0.14 * 吻;
        左臂X = -0.62 * 吻;
        左臂Z = 0.88 * 吻 + 0.20;
        左肘X = -1.45 * 吻;
        右臂X = -0.62 * 吻;
        右臂Z = -0.88 * 吻 - 0.20;
        右肘X = -1.45 * 吻;
        左臂泵 = 1.32;
        右臂泵 = 1.32;
        嘟嘴度 = 0.95 * 吻;
      }
    } else if (是急刹) {
      // 急刹：双巨臂往前下方狠撑，前臂旋正、腕部后折，十根精巧手指全张开五指平贴路面扒地刹车！
      总高Y = -0.14;
      石身倾X = -0.22;
      胸仰X = -0.12;
      左臂X = -0.78;
      左臂Z = 0.22;
      左肘X = -0.16;
      左前臂旋 = 0.85;
      左掌Y = 2.05;
      左贴地权 = 1;

      右臂X = -0.78;
      右臂Z = -0.22;
      右肘X = -0.16;
      右前臂旋 = -0.85;
      右掌Y = -2.05;
      右贴地权 = 1;

      左臂泵 = 1.28;
      右臂泵 = 1.28;

      左指曲 = 0.03;
      左指张 = 0.42;
      左拇曲 = 0.04;
      左拇张 = 0.40;
      左指颤 = t * 44;

      右指曲 = 0.03;
      右指张 = 0.42;
      右拇曲 = 0.04;
      右拇张 = 0.40;
      右指颤 = t * 44 + 1.2;
      张嘴度 = 0.40;
    } else if (是打晕 || 是撞车) {
      总高Y = 是撞车 ? 0.22 + Math.abs(Math.sin(t * 16)) * 0.36 : 0;
      总倾Z = Math.sin(t * 14) * 0.28;
      左臂X = Math.sin(t * 18) * 0.62;
      左臂Z = 0.55 + Math.sin(t * 14) * 0.22;
      右臂X = -Math.sin(t * 18) * 0.62;
      右臂Z = -0.55 - Math.cos(t * 14) * 0.22;
      左指曲 = 0.38 + Math.abs(Math.sin(t * 15)) * 0.30;
      左指张 = 0.24;
      右指曲 = 0.38 + Math.abs(Math.cos(t * 15)) * 0.30;
      右指张 = 0.24;
      张嘴度 = 0.75;
    } else if (正在跑动) {
      // 纯靠双巨臂交替狂撑狂奔 + 加速时整个身体与小腿被风吹得水平往后飘！
      const 撑摆 = 加速中 ? 0.92 : Math.min(0.88, 0.68 + (有效速 / 45) * 0.20);
      const lSin = Math.sin(this.步态相位);
      const rSin = Math.sin(this.步态相位 + Math.PI);

      const 机身横飘倾X = 0.16 + 后飘 * 0.78;
      石身倾X = 机身横飘倾X;
      石身Z = -后飘 * 0.32;
      胸仰X = -后飘 * 0.12;

      左臂X = -lSin * 撑摆 - 0.12 - 后飘 * 0.76;
      右臂X = -rSin * 撑摆 - 0.12 - 后飘 * 0.76;
      左肘X = -0.14 - Math.max(0, lSin) * 0.44 - 后飘 * 0.16;
      右肘X = -0.14 - Math.max(0, rSin) * 0.44 - 后飘 * 0.16;
      左臂Z = 0.18 + Math.max(0, lSin) * 0.14 + 后飘 * 0.10;
      右臂Z = -0.18 - Math.max(0, rSin) * 0.14 - 后飘 * 0.10;

      // 落地五指平贴地面，抬手腾空自然松开微曲！
      左贴地权 = 平滑阶跃(0.28, -0.08, lSin);
      右贴地权 = 平滑阶跃(0.28, -0.08, rSin);

      左前臂旋 = 0.26 * (1 - 左贴地权) + 0.85 * 左贴地权;
      右前臂旋 = -0.26 * (1 - 右贴地权) - 0.85 * 右贴地权;
      左掌Y = 2.05 * 左贴地权;
      右掌Y = -2.05 * 右贴地权;
      左腕X = -0.10 * (1 - 左贴地权);
      右腕X = -0.10 * (1 - 右贴地权);

      左臂泵 = 1.10 + Math.max(0, -lSin) * 0.22 + 后飘 * 0.10;
      右臂泵 = 1.10 + Math.max(0, -rSin) * 0.22 + 后飘 * 0.10;

      // 手掌落地时五指伸直张开平贴路面（曲度0.03、张开0.36），抬起来时松开自然微曲（曲度0.48、张开0.12）
      左指曲 = 0.48 * (1 - 左贴地权) + 0.03 * 左贴地权;
      左指张 = 0.12 * (1 - 左贴地权) + 0.36 * 左贴地权;
      左拇曲 = 0.40 * (1 - 左贴地权) + 0.04 * 左贴地权;
      左拇张 = 0.14 * (1 - 左贴地权) + 0.34 * 左贴地权;

      右指曲 = 0.48 * (1 - 右贴地权) + 0.03 * 右贴地权;
      右指张 = 0.12 * (1 - 右贴地权) + 0.36 * 右贴地权;
      右拇曲 = 0.40 * (1 - 右贴地权) + 0.04 * 右贴地权;
      右拇张 = 0.14 * (1 - 右贴地权) + 0.34 * 右贴地权;

      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.1)), 0.76);
      const 滞空高 = 是大喷 ? 0.30 : 是双喷 ? 0.26 : 是小喷 ? 0.22 : Math.min(0.20, 0.13 + (有效速 / 45) * 0.07);
      总高Y = -0.02 + 腾空波 * 滞空高 + 后飘 * 0.24;
      总倾Z = (lSin - rSin) * 0.10;
      总转Y = (rSin - lSin) * 0.11;
      嘟嘴度 = 加速中 ? 0.75 : 0.25;
    } else {
      // 等候待机动作（趴着不动）：施瓦辛格健美摆姿势秀肌肉 + 精巧五指攥拳/送飞吻轮换！
      const poseCycle = t % 6.0;
      const p1 = 平滑阶跃(0.0, 0.45, poseCycle) * (1 - 平滑阶跃(1.85, 2.25, poseCycle));
      const p2 = 平滑阶跃(1.95, 2.40, poseCycle) * (1 - 平滑阶跃(3.95, 4.35, poseCycle));
      const p3 = 平滑阶跃(4.05, 4.45, poseCycle) * (1 - 平滑阶跃(5.65, 6.0, poseCycle));
      const pWrap = 1 - Math.min(1, p1 + p2 + p3);
      const wA = p1 + pWrap * 0.5;
      const wB = p2;
      const wC = p3 + pWrap * 0.5;

      const 呼 = Math.sin(t * 2.6);
      总高Y = 呼 * 0.024;
      石身倾X = -0.06 * wA + 0.04 * wB + 0.16 * wC;
      胸仰X = -0.10 * wA - 0.04 * wB + 0.06 * wC;
      胸扭Y = Math.sin(t * 1.4) * 0.12 * wA + 0.34 * wB;

      左臂X = -0.35 * wA - 1.15 * wB - 0.58 * wC;
      左臂Z = 1.18 * wA + 0.48 * wB + 0.32 * wC;
      左臂Y = 0.24 * wA + 0.42 * wB + 0.56 * wC;
      左肘X = -1.74 * wA - 1.56 * wB - 1.48 * wC;
      左前臂旋 = 0.08 * wA + 0.32 * wB + 0.45 * wC;
      左腕X = -0.18 * wA + 0.35 * wB - 0.14 * wC;

      右臂X = -0.35 * wA - 0.22 * wB - 0.58 * wC;
      右臂Z = -1.18 * wA - 0.62 * wB - 0.32 * wC;
      右臂Y = -0.24 * wA - 0.18 * wB - 0.56 * wC;
      右肘X = -1.74 * wA - 1.42 * wB - 1.48 * wC;
      右前臂旋 = -0.08 * wA - 0.55 * wB - 0.45 * wC;
      右腕X = -0.18 * wA - 0.12 * wB - 0.14 * wC;

      const microPump = Math.abs(Math.sin(t * 7.5)) * 0.06;
      左臂泵 = 1.32 + microPump + 0.08 * wC;
      右臂泵 = 1.32 + microPump + 0.08 * wC;

      左指曲 = 1.46 * wA + 0.18 * wB + 1.42 * wC;
      左指张 = 0.02 * wA + 0.34 * wB + 0.02 * wC;
      左拇曲 = 1.32 * wA + 0.16 * wB + 1.28 * wC;
      左拇张 = 0.02 * wA + 0.34 * wB + 0.02 * wC;

      右指曲 = 1.46 * wA + 1.44 * wB + 1.42 * wC;
      右指张 = 0.02;
      右拇曲 = 1.32;
      右拇张 = 0.02;

      嘟嘴度 = 0.28 + 0.85 * wB + Math.max(0, Math.sin(t * 3.8)) * 0.25;
    }

    // 专属转向五指配合（跑动/加速转向且内侧手抬在空中时：松开并微伸食指切风导引；落地手保持五指贴地！）
    if (正在跑动 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && Math.abs(侧偏) > 0.08) {
      const turnK = Math.min(1, (Math.abs(侧偏) - 0.08) / 0.55);
      if (侧偏 > 0 && 左贴地权 < 0.35) {
        左腕Z -= 0.38 * turnK;
        左指张 = Math.max(左指张, 0.22 * turnK);
        左食指直 = 0.10 * turnK + 左指曲 * (1 - turnK);
      } else if (侧偏 < 0 && 右贴地权 < 0.35) {
        右腕Z += 0.38 * turnK;
        右指张 = Math.max(右指张, 0.22 * turnK);
        右食指直 = 0.10 * turnK + 右指曲 * (1 - turnK);
      }
    }

    // 专属漂移劈弯姿势：外侧手掌五指平贴地面狂飙火花，内侧巨臂高扬五指自然松开拉平衡！
    if (漂权 > 0.01 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位) {
      const w = 漂权;
      const d = 漂向;
      总高Y = 总高Y * (1 - w) + (-0.16 + 后飘 * 0.14) * w;
      总转Y = 总转Y * (1 - w) + (d * 0.38) * w;
      总倾Z = 总倾Z * (1 - w) + (-d * 0.26) * w;
      石身倾X = 石身倾X * (1 - w) + (0.28 + 后飘 * 0.46) * w;

      if (d > 0) {
        // 左漂：右掌五指平贴地狂搓，左臂高甩五指松开拉平衡
        右臂X = 右臂X * (1 - w) + (-0.42 - 后飘 * 0.42) * w;
        右臂Z = 右臂Z * (1 - w) + (-0.44) * w;
        右肘X = 右肘X * (1 - w) + (-0.18) * w;
        右前臂旋 = 右前臂旋 * (1 - w) + (-0.85) * w;
        右掌Y = 右掌Y * (1 - w) + (-2.05) * w;
        右贴地权 = Math.max(右贴地权, w);
        右腕Z = 右腕Z * (1 - w) + 0.18 * w;
        右臂泵 = Math.max(右臂泵, 1.28 * w);
        右指曲 = 右指曲 * (1 - w) + 0.03 * w;
        右指张 = Math.max(右指张, 0.40 * w);
        右拇曲 = 右拇曲 * (1 - w) + 0.04 * w;
        右拇张 = Math.max(右拇张, 0.38 * w);

        左臂X = 左臂X * (1 - w) + (-0.96) * w;
        左臂Z = 左臂Z * (1 - w) + 0.98 * w;
        左肘X = 左肘X * (1 - w) + (-0.78) * w;
        左前臂旋 = 左前臂旋 * (1 - w) + 0.30 * w;
        左掌Y = 左掌Y * (1 - w);
        左贴地权 = 左贴地权 * (1 - w);
        左指曲 = 左指曲 * (1 - w) + 0.45 * w;
        左指张 = 左指张 * (1 - w) + 0.14 * w;
        左拇曲 = 左拇曲 * (1 - w) + 0.38 * w;
        左拇张 = 左拇张 * (1 - w) + 0.14 * w;
        左食指直 = undefined;
      } else {
        // 右漂：左掌五指平贴地狂搓，右臂高甩五指松开拉平衡
        左臂X = 左臂X * (1 - w) + (-0.42 - 后飘 * 0.42) * w;
        左臂Z = 左臂Z * (1 - w) + 0.44 * w;
        左肘X = 左肘X * (1 - w) + (-0.18) * w;
        左前臂旋 = 左前臂旋 * (1 - w) + 0.85 * w;
        左掌Y = 左掌Y * (1 - w) + 2.05 * w;
        左贴地权 = Math.max(左贴地权, w);
        左腕Z = 左腕Z * (1 - w) - 0.18 * w;
        左臂泵 = Math.max(左臂泵, 1.28 * w);
        左指曲 = 左指曲 * (1 - w) + 0.03 * w;
        左指张 = Math.max(左指张, 0.40 * w);
        左拇曲 = 左拇曲 * (1 - w) + 0.04 * w;
        左拇张 = Math.max(左拇张, 0.38 * w);

        右臂X = 右臂X * (1 - w) + (-0.96) * w;
        右臂Z = 右臂Z * (1 - w) + (-0.98) * w;
        右肘X = 右肘X * (1 - w) + (-0.78) * w;
        右前臂旋 = 右前臂旋 * (1 - w) - 0.30 * w;
        右掌Y = 右掌Y * (1 - w);
        右贴地权 = 右贴地权 * (1 - w);
        右指曲 = 右指曲 * (1 - w) + 0.45 * w;
        右指张 = 右指张 * (1 - w) + 0.14 * w;
        右拇曲 = 右拇曲 * (1 - w) + 0.38 * w;
        右拇张 = 右拇张 * (1 - w) + 0.14 * w;
        右食指直 = undefined;
      }
      嘟嘴度 = Math.max(嘟嘴度, 0.85 * w);
    }

    if (!是起步) {
      总倾Z = Math.max(-0.36, Math.min(0.36, 总倾Z + 离心 * 0.18 - 侧偏 * 0.10 + 震 * 0.08));
      总转Y += Math.max(-0.34, Math.min(0.34, 侧偏 * 0.22 - 离心 * 0.10));
      总倾X = Math.max(-0.26, Math.min(0.32, 总倾X + 惯性态.纵拉 * 0.08));
    }

    // 落地手掌腕部后折自动贴平地面角度：使手心朝正下、五指水平前铺紧贴赛道！
    if (左贴地权 > 0.01) {
      const 平掌腕X = Math.max(0.28, Math.min(1.55, 总倾X + 石身倾X + 左臂X + 左肘X + Math.PI * 0.50));
      左腕X = 左腕X * (1 - 左贴地权) + 平掌腕X * 左贴地权;
    }
    if (右贴地权 > 0.01) {
      const 平掌腕X = Math.max(0.28, Math.min(1.55, 总倾X + 石身倾X + 右臂X + 右肘X + Math.PI * 0.50));
      右腕X = 右腕X * (1 - 右贴地权) + 平掌腕X * 右贴地权;
    }

    if (重创.激活) {
      总高Y += 重创.扁压 * 0.24;
      总倾Z += -重创.推向 * 0.34 * 重创.包络;
      石身倾X += 重创.震波 * 0.22;
      胸扭Y += 重创.推向 * 0.62 * 重创.包络;
      左臂Z = Math.max(左臂Z, 1.28 * 重创.包络);
      右臂Z = Math.min(右臂Z, -1.28 * 重创.包络);
      左指曲 = 0.25;
      右指曲 = 0.25;
      左指张 = 0.35;
      右指张 = 0.35;
      张嘴度 = Math.max(张嘴度, 0.95);
      嘟嘴度 = 0;
    }

    this.总枢.position.set(
      复横X + Math.max(-0.22, Math.min(0.22, 离心 * 0.10 + 震 * 0.05)) + (重创.激活 ? 重创.推向 * 0.28 * 重创.包络 + 重创.震波 * 0.16 : 0),
      总高Y,
      0
    );
    this.总枢.rotation.set(总倾X, 总转Y, 总倾Z);

    this.石身枢.position.set(0, 0.96 + 后飘 * 0.08, 石身Z);
    this.石身枢.rotation.set(石身倾X, 0, 0);

    // 胸肩骨随呼吸、秀肌肉、加速挺胸微幅拧转
    const 胸泵 = 加速中 || 是起步 || 是冲线 || !正在跑动 ? 1.07 + Math.abs(Math.sin(t * 6.5)) * 0.05 : 1.02 + Math.sin(t * 3.0) * 0.03;
    this.胸肩骨.rotation.set(胸仰X, 胸扭Y, 0);
    this.胸肩骨.scale.set(胸泵 * (重创.激活 ? 1 + 重创.扁压 * 0.18 : 1), 胸泵 * (重创.激活 ? 1 - 重创.扁压 * 0.12 : 1), 胸泵);

    // 写入双雕塑巨臂与腕掌五指姿势
    const 写巨臂 = (
      臂: 石怪巨臂组,
      ax: number,
      ay: number,
      az: number,
      ex: number,
      fy: number,
      wx: number,
      wyPalm: number,
      wz: number,
      pump: number,
      fc: number,
      fs: number,
      tc: number,
      ts: number,
      idx?: number,
      vib?: number,
      fcArr?: number[],
      fsArr?: number[],
      攻拉长?: number
    ) => {
      const 拉 = 攻拉长 || 0;
      臂.大臂枢.scale.set(1 + 0.20 * 拉, 1 + 0.68 * 拉, 1 + 0.20 * 拉);
      臂.大臂枢.rotation.set(ax, ay, az);
      臂.二头肌泵骨.scale.set(pump, 1.0, pump);
      臂.小臂枢.rotation.set(ex, 0, 0);
      臂.前臂扭骨.rotation.set(0, fy, 0);
      臂.腕枢.rotation.set(0, 0, 0);
      臂.手掌.掌枢.scale.setScalar(1 + 0.55 * 拉);
      臂.手掌.掌枢.rotation.set(wx, wyPalm, wz);
      this.写手掌手指(臂.手掌, fc, fs, tc, ts, idx, vib, fcArr, fsArr);
    };

    写巨臂(
      this.左巨臂,
      左臂X,
      左臂Y,
      左臂Z,
      左肘X,
      左前臂旋,
      左腕X,
      左掌Y,
      左腕Z - 总倾Z * 0.35,
      左臂泵,
      左指曲,
      左指张,
      左拇曲,
      左拇张,
      左食指直,
      左指颤,
      左四指曲,
      左四指外展,
      是左攻 ? 攻出击 : 0
    );
    写巨臂(
      this.右巨臂,
      右臂X,
      右臂Y,
      右臂Z,
      右肘X,
      右前臂旋,
      右腕X,
      右掌Y,
      右腕Z - 总倾Z * 0.35,
      右臂泵,
      右指曲,
      右指张,
      右拇曲,
      右拇张,
      右食指直,
      右指颤,
      右四指曲,
      右四指外展,
      是右攻 ? 攻出击 : 0
    );

    // 萎缩加粗小腿：待机下垂乱晃，加速时和身体一起被狂风吹得笔直往后飘飞！
    const 腿飘频 = 正在跑动 ? this.步态相位 * 1.45 + 后飘 * 6.5 : t * 3.8;
    const 风飘抬 = Math.min(0.65, 有效速 * 0.015) + 后飘 * 0.72;
    const 腿甩Z = Math.max(-0.85, Math.min(0.85, 离心 * 0.48 - 侧偏 * 0.25));
    const 腿抖幅 = 0.20 + 后飘 * 0.24;
    this.左竹竿大腿.rotation.set(0.28 + 风飘抬 + Math.sin(腿飘频) * 腿抖幅, 0, 腿甩Z + 0.12 + Math.cos(t * (7.2 + 后飘 * 14)) * (0.10 + 后飘 * 0.18));
    this.左竹竿小腿.rotation.set(0.26 - 后飘 * 0.16 + Math.cos(腿飘频) * (0.24 + 后飘 * 0.18), 0, Math.sin(t * (9.5 + 后飘 * 16)) * (0.12 + 后飘 * 0.20));
    this.右竹竿大腿.rotation.set(0.28 + 风飘抬 + Math.cos(腿飘频) * 腿抖幅, 0, 腿甩Z - 0.12 + Math.sin(t * (7.2 + 后飘 * 14)) * (0.10 + 后飘 * 0.18));
    this.右竹竿小腿.rotation.set(0.26 - 后飘 * 0.16 + Math.sin(腿飘频) * (0.24 + 后飘 * 0.18), 0, Math.cos(t * (9.5 + 后飘 * 16)) * (0.12 + 后飘 * 0.20));

    // 石头脑袋（加速时反向抬起直视前方！）、烈焰红唇与金色漂移长发动态甩飞
    if (重创.激活) {
      this.石脑枢.rotation.set(
        -0.30 * 重创.包络 + 重创.震波 * 0.32,
        -重创.推向 * 0.58 * 重创.包络,
        重创.推向 * 0.42 * 重创.包络
      );
    } else if (是打晕) {
      this.石脑枢.rotation.set(Math.sin(t * 14) * 0.36, Math.sin(t * 9) * 0.62, Math.cos(t * 14) * 0.48);
    } else {
      this.石脑枢.rotation.set(
        -(总倾X + 石身倾X * 0.78 + 胸仰X * 0.5) + (正在跑动 ? Math.sin(this.步态相位 * 2) * 0.05 : 0),
        侧偏 * 0.28 - 胸扭Y * 0.45,
        -离心 * 0.18
      );
    }

    const 眼偏 = 重创.激活 ? 0.015 : Math.max(-0.016, Math.min(0.016, 侧偏 * 0.015));
    this.左石眼.position.x = 0.102 + (重创.激活 ? -眼偏 : 眼偏);
    this.右石眼.position.x = -0.102 + 眼偏;

    // 烈焰红唇嘟嘴飞吻形变（被重创惊吓变成夸张O形大嘴）
    if (重创.激活) {
      this.红唇总枢.scale.set(0.62, 2.1, 1.85);
    } else {
      const 吻突Z = 1.0 + 嘟嘴度 * 0.72;
      const 吻缩X = 1.0 - 嘟嘴度 * 0.24;
      this.红唇总枢.scale.set(吻缩X, 1.0 + 张嘴度 * 0.35 + 嘟嘴度 * 0.15, 吻突Z);
    }
    this.上唇枢.position.y = 0.028 + 张嘴度 * 0.026;
    this.下唇枢.position.y = -0.032 - 张嘴度 * 0.032;

    // 金色漂移长发二阶弹簧甩尾
    const 目标发扬X = Math.min(1.48, (有效速 / 36) * 0.82 + 后飘 * 0.65 + (是急刹 ? -1.10 : 0) + 漂权 * 0.35 + (是复位 && 复相 >= 0.64 ? 0.95 : 0));
    const 目标发甩Z = Math.max(-1.25, Math.min(1.25, 离心 * 0.68 - 漂权 * 漂向 * 0.72 + (是打晕 ? Math.sin(t * 16) * 0.8 : 0)));
    [this.金发飘扬X, this.金发飘扬X速] = this.步进弹簧(this.金发飘扬X, this.金发飘扬X速, 目标发扬X, 95, 9.5, dt);
    [this.金发侧甩Z, this.金发侧甩Z速] = this.步进弹簧(this.金发侧甩Z, this.金发侧甩Z速, 目标发甩Z, 105, 8.8, dt);

    const 浪频 = 6.5 + Math.min(20, 有效速 * 0.40 + 后飘 * 8);
    for (let hi = 0; hi < this.金发束组.length; hi++) {
      const b = this.金发束组[hi];
      const 波 = Math.sin(t * 浪频 + b.相位偏) * (0.14 + (有效速 / 45) * 0.22 + 漂权 * 0.25 + 后飘 * 0.18);
      b.根枢.rotation.x = -(0.22 + this.金发飘扬X * 0.72 + 波 * 0.35);
      b.根枢.rotation.z = b.基础Z + this.金发侧甩Z * 0.68 + 波 * 0.45 + (重创.激活 ? Math.sin(hi * 1.9) * 0.55 * 重创.包络 : 0);
      b.中枢.rotation.x = -(0.12 + this.金发飘扬X * 0.36 + Math.sin(t * 浪频 + b.相位偏 - 0.8) * 0.22) - (重创.激活 ? 0.45 * 重创.包络 : 0);
      b.中枢.rotation.z = this.金发侧甩Z * 0.42 + Math.cos(t * 浪频 + b.相位偏 - 0.7) * 0.24;
      b.梢枢.rotation.x = -(0.10 + Math.sin(t * 浪频 + b.相位偏 - 1.6) * 0.32);
      b.梢枢.rotation.z = this.金发侧甩Z * 0.30 + Math.sin(t * 浪频 + b.相位偏 - 1.5) * 0.34;
    }
    this.左刘海枢.rotation.z = 0.32 + this.金发侧甩Z * 0.35 + Math.sin(t * 浪频) * 0.12 + (重创.激活 ? 0.45 * 重创.包络 : 0);
    this.右刘海枢.rotation.z = -0.32 + this.金发侧甩Z * 0.35 - Math.cos(t * 浪频) * 0.12 - (重创.激活 ? 0.45 * 重创.包络 : 0);

    // -----------------------------------------
    // 双手掌跟/掌心/指尖贴地校高（待机秀肌肉时以细腿稳住舞台地面，跑动/刹车让五指平贴不穿地！）
    // -----------------------------------------
    this.左巨臂.指尖点.updateWorldMatrix(true, false);
    this.左巨臂.拳底点.updateWorldMatrix(true, false);
    this.左巨臂.掌跟点.updateWorldMatrix(true, false);
    this.右巨臂.指尖点.updateWorldMatrix(true, false);
    this.右巨臂.拳底点.updateWorldMatrix(true, false);
    this.右巨臂.掌跟点.updateWorldMatrix(true, false);
    this.左竹竿小腿.updateWorldMatrix(true, false);
    const 测手底 = (臂: 石怪巨臂组) => {
      臂.掌跟点.getWorldPosition(_临时向量);
      this.模型组.worldToLocal(_临时向量);
      const y0 = _临时向量.y;
      const 地高0 = 获取局部地面高度(_临时向量.x, _临时向量.z, 环境);
      const 差0 = 地高0 + 0.012 - y0;

      臂.拳底点.getWorldPosition(_临时向量2);
      this.模型组.worldToLocal(_临时向量2);
      const lx1 = _临时向量2.x;
      const ly1 = _临时向量2.y;
      const lz1 = _临时向量2.z;
      const 地高1 = 获取局部地面高度(lx1, lz1, 环境);
      const 差1 = 地高1 + 0.012 - ly1;

      臂.指尖点.getWorldPosition(_临时向量3);
      this.模型组.worldToLocal(_临时向量3);
      const ly2 = _临时向量3.y;
      const 地高2 = 获取局部地面高度(_临时向量3.x, _临时向量3.z, 环境);
      const 差2 = 地高2 + 0.012 - ly2;

      const 最大差 = Math.max(差0, 差1, 差2);
      return {
        地高: Math.max(地高0, 地高1, 地高2),
        差值: 最大差,
        点: new THREE.Vector3(lx1, 差2 === 最大差 ? ly2 : ly1, lz1),
      };
    };

    const 左手测 = 测手底(this.左巨臂);
    const 右手测 = 测手底(this.右巨臂);

    const 待机秀肌肉 = !正在跑动 && !是急刹 && !是起步 && !是冲线 && !是打晕 && !是撞车 && !是飞天 && !是攻击 && !是复位;
    const 左触地 = !是否腾空最终 && !待机秀肌肉 && !是起步 && !是左攻 && (!是复位 || (复相 >= 0.68 && 复相 < 0.85)) && (漂权 > 0.42 ? 漂向 < 0 : !正在跑动 || 是急刹 || 是右攻 || (是复位 && 复相 >= 0.68 && 复相 < 0.85) || Math.sin(this.步态相位) <= 0.22);
    const 右触地 = !是否腾空最终 && !待机秀肌肉 && !是起步 && !是右攻 && (!是复位 || (复相 >= 0.68 && 复相 < 0.85)) && (漂权 > 0.42 ? 漂向 > 0 : !正在跑动 || 是急刹 || 是左攻 || (是复位 && 复相 >= 0.68 && 复相 < 0.85) || Math.sin(this.步态相位 + Math.PI) <= 0.22);

    if (!是否腾空最终) {
      let 最小防穿差 =
        是复位 && 复相 < 0.68
          ? Math.max(0, 左手测.差值, 右手测.差值)
          : Math.max(左手测.差值, 右手测.差值);
      if (待机秀肌肉 || 是起步 || 是冲线 || 是攻击 || (是复位 && 复相 >= 0.85)) {
        this.左竹竿小腿.getWorldPosition(_临时向量);
        this.模型组.worldToLocal(_临时向量);
        const legY = _临时向量.y;
        const 脚地 = 获取局部地面高度(0, 0, 环境);
        最小防穿差 = Math.max(脚地 - (legY - 0.31), 0);
      }
      const 腾空兜底 = 是冲线 || (正在跑动 && !是急刹 && !是起步 && 漂权 < 0.35 && !是攻击 && !是复位) ? Math.max(左手测.地高, 右手测.地高) : -999;
      const 目标撑差 = Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = Math.max(this.平滑支撑Y, 最小防穿差 - 0.005);
      this.总枢.position.y += 终抬;
      左手测.点.y += 终抬;
      右手测.点.y += 终抬;
    }

    if (this.漂移触点组.length >= 2) {
      if (是否腾空最终 || 是冲线 || 待机秀肌肉 || 是起步 || (是复位 && 复相 < 0.68)) {
        this.漂移触点组[0].贴地 = false;
        this.漂移触点组[1].贴地 = false;
      } else {
        this.漂移触点组[0].贴地 = 左触地;
        this.漂移触点组[1].贴地 = 右触地;
      }
    }

    // 石拳/手掌砸地火花与石粉粒子
    const 左砸瞬 = 左触地 && !this.上帧左着地 && 正在跑动;
    const 右砸瞬 = 右触地 && !this.上帧右着地 && 正在跑动;
    if (!是否腾空最终 && !是冲线 && !待机秀肌肉) {
      const 强 = 是大喷 ? 1.5 : 漂权 > 0.4 ? 1.45 : 是急刹 ? 1.35 : 0.85;
      if (左砸瞬) this.喷发拳底石粉火花(左手测.点, 加速中 ? 7 : 4, 加速中 ? 5 : 3, 强);
      if (右砸瞬) this.喷发拳底石粉火花(右手测.点, 加速中 ? 7 : 4, 加速中 ? 5 : 3, 强);

      if (加速中 || 是急刹 || 漂权 > 0.38) {
        this.火花计时 += dt;
        if (this.火花计时 >= 0.032) {
          this.火花计时 = 0;
          if (左触地) this.喷发拳底石粉火花(左手测.点, 3, 2, 强);
          if (右触地) this.喷发拳底石粉火花(右手测.点, 3, 2, 强);
        }
      }
    }
    this.上帧左着地 = 左触地;
    this.上帧右着地 = 右触地;

    for (const p of this.火花池) {
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        const k = p.存活时间 / p.寿命;
        p.速度.y -= 18 * dt;
        p.位置.addScaledVector(p.速度, dt);
        if (p.位置.y < 0.02) {
          p.位置.y = 0.02;
          p.速度.y = Math.abs(p.速度.y) * 0.42;
        }
        p.mesh.visible = true;
        p.mesh.position.copy(p.位置);
        _临时向量.copy(p.位置).add(p.速度);
        p.mesh.lookAt(_临时向量);
        const s = 1 - k * 0.6;
        p.mesh.scale.set(s, s, 0.8 + (1 - k) * 1.1);
        p.材质.opacity = Math.pow(1 - k, 0.8);
      } else {
        p.mesh.visible = false;
      }
    }

    for (const q of this.石粉池) {
      q.存活时间 += dt;
      if (q.存活时间 < q.寿命) {
        const k = q.存活时间 / q.寿命;
        q.速度.multiplyScalar(Math.max(0.75, 1 - 2.0 * dt));
        q.位置.addScaledVector(q.速度, dt);
        q.mesh.visible = true;
        q.mesh.position.copy(q.位置);
        q.mesh.rotation.x += dt * 4.5;
        q.mesh.rotation.y += dt * 3.5;
        const 胀 = q.初始大小 * (0.65 + k * 1.85);
        q.mesh.scale.set(胀, 胀 * 0.72, 胀);
        q.材质.opacity = Math.pow(1 - k, 1.2) * q.初始透明度;
      } else {
        q.mesh.visible = false;
      }
    }

    // 狂奔金色长发、横飘身躯与巨臂残影
    this.模型组.updateWorldMatrix(true, false);
    this.总枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const k = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1 - k, 1.45);
        g.世界坐标.addScaledVector(g.后移方向, (速度 < 8 ? 11 : 3.2) * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.身枢.rotation.x = g.身倾X;
        g.左臂.rotation.set(g.左臂角X, 0, g.左臂角Z);
        g.右臂.rotation.set(g.右臂角X, 0, g.右臂角Z);
        g.发片.rotation.z = g.发飘角Z;
        g.mesh.visible = true;
        for (const m of g.材质组) m.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线 || 漂权 > 0.48) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= (是大喷 ? 0.022 : 0.036)) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.24);
        this.总枢.getWorldQuaternion(可用.世界四元数);
        可用.后移方向.copy(_临时向量2);
        可用.身倾X = 石身倾X;
        可用.左臂角X = 左臂X;
        可用.左臂角Z = 左臂Z;
        可用.右臂角X = 右臂X;
        可用.右臂角Z = 右臂Z;
        可用.发飘角Z = this.金发侧甩Z;
        可用.材质组[0].color.setHex(是大喷 ? 0xff7b00 : 0x94a3b8);
        可用.材质组[1].color.setHex(0xfde047);
        可用.初始透明度 = 是大喷 ? 0.38 : 0.28;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 0.17;
      }
    }
    void ak;
  }
}

// ------------------------------------------
// 11 & 12. 共用"车头先拐"小电驴骨骼基类 + 袋鼠单王模型 + 熊猫警察模型
// ------------------------------------------
let 缓存外卖箱纹理: THREE.CanvasTexture | null = null;
function 获取外卖箱贴花纹理(): THREE.CanvasTexture {
  if (缓存外卖箱纹理) return 缓存外卖箱纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.55, '#facc15');
  grad.addColorStop(1, '#eab308');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 黑色粗边撞色条
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillRect(0, 470, 512, 42);

  // 反光安全斜杠
  ctx.fillStyle = '#fef9c3';
  for (let x = 24; x < 490; x += 68) {
    ctx.beginPath();
    ctx.moveTo(x, 476);
    ctx.lineTo(x + 28, 476);
    ctx.lineTo(x + 12, 506);
    ctx.lineTo(x - 16, 506);
    ctx.closePath();
    ctx.fill();
  }

  // 圆润袋鼠侧影黑标
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(256, 178, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.ellipse(256, 198, 34, 46, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(270, 146, 22, 0, Math.PI * 2);
  ctx.fill();
  // 双耳
  ctx.beginPath();
  ctx.ellipse(254, 114, 7, 22, -0.25, 0, Math.PI * 2);
  ctx.ellipse(274, 112, 7, 22, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // 纯大白话中文标语（无外文无数字无符号）
  ctx.fillStyle = '#18181b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 74px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('袋鼠单王', 256, 336);
  ctx.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('准时送到手', 256, 412);

  缓存外卖箱纹理 = new THREE.CanvasTexture(canvas);
  缓存外卖箱纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存外卖箱纹理;
}

let 缓存警用箱纹理: THREE.CanvasTexture | null = null;
function 获取警用箱贴花纹理(): THREE.CanvasTexture {
  if (缓存警用箱纹理) return 缓存警用箱纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 512);

  // 藏蓝警用腰带纹
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, 512, 92);
  ctx.fillRect(0, 420, 512, 92);

  // 荧光黄反光警示方格带
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#1e3a8a';
    ctx.fillRect(i * 64, 92, 64, 28);
  }

  // 金色盾牌警徽
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath();
  ctx.moveTo(256, 148);
  ctx.lineTo(324, 174);
  ctx.quadraticCurveTo(324, 256, 256, 294);
  ctx.quadraticCurveTo(188, 256, 188, 174);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.stroke();

  // 盾心五角星
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 34 : 15;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = 256 + Math.cos(a) * r;
    const py = 218 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // 纯大白话中文标语（无外文无数字无符号）
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 76px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('警用巡逻', 256, 362);

  缓存警用箱纹理 = new THREE.CanvasTexture(canvas);
  缓存警用箱纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存警用箱纹理;
}

const 车牌纹理缓存: Record<string, THREE.CanvasTexture> = {};
function 获取车牌贴花纹理(底色: string, 字色: string, 铭文: string): THREE.CanvasTexture {
  const 键 = `${底色}|${铭文}`;
  if (车牌纹理缓存[键]) return 车牌纹理缓存[键];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 底色;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 字色;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = 字色;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText(铭文, 128, 66);
  const 纹 = new THREE.CanvasTexture(canvas);
  纹.colorSpace = THREE.SRGBColorSpace;
  车牌纹理缓存[键] = 纹;
  return 纹;
}

let 缓存仪表盘纹理: THREE.CanvasTexture | null = null;
function 获取电驴仪表盘纹理(): THREE.CanvasTexture {
  if (缓存仪表盘纹理) return 缓存仪表盘纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#09111e';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  // 弧形速度表条
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 92, 62, Math.PI * 1.12, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(128, 92, 62, Math.PI * 1.72, Math.PI * 1.88);
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('电满飞奔', 128, 86);
  缓存仪表盘纹理 = new THREE.CanvasTexture(canvas);
  缓存仪表盘纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存仪表盘纹理;
}

let 缓存导航手机纹理: THREE.CanvasTexture | null = null;
function 获取外卖导航手机纹理(): THREE.CanvasTexture {
  if (缓存导航手机纹理) return 缓存导航手机纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dcfce7';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(14, 24, 42, 68);
  ctx.fillRect(74, 116, 40, 82);
  // 绿黄导航路线折线
  ctx.strokeStyle = '#16a34a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(28, 224);
  ctx.lineTo(28, 138);
  ctx.lineTo(92, 138);
  ctx.lineTo(92, 46);
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(92, 46, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 128, 30);
  ctx.fillStyle = '#facc15';
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('别超时', 64, 21);
  缓存导航手机纹理 = new THREE.CanvasTexture(canvas);
  缓存导航手机纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存导航手机纹理;
}

const _电驴手目标 = new THREE.Vector3();
const _电驴手世界 = new THREE.Vector3();
const _电驴肩向量 = new THREE.Vector3();
const _电驴肘向 = new THREE.Vector3();
const _电驴极轴 = new THREE.Vector3();
const _电驴垂轴 = new THREE.Vector3();
const _电驴肘点 = new THREE.Vector3();
const _电驴腕点 = new THREE.Vector3();
const _电驴世界正Y = new THREE.Vector3(0, 1, 0);

interface 电驴规格 {
  基础尺度: number;
  后轮半径: number;
  前轮半径: number;
  轮宽: number;
  后轴Z: number;
  前轴Z: number;
  前叉倾角: number;
  把立高: number;
  车把半宽: number;
  把高: number;
  座高: number;
  座Z: number;
  踏板高: number;
  踏板Z: number;
  上臂长: number;
  前臂长: number;
  大腿长: number;
  小腿长: number;
  攻轨迹主色: number;
  攻轨迹副色: number;
  残影主色: number;
  残影冲刺色: number;
  残影副色: number;
  红蓝警灯残影?: boolean;
  漂移键前缀: string;
  轨色: [number, number, number];
  烟色: [number, number, number];
}

interface 电驴残影项 {
  mesh: THREE.Group;
  影翘头枢: THREE.Group;
  影车头转向枢: THREE.Group;
  影骑手枢: THREE.Group;
  影上身枢: THREE.Group;
  主材: THREE.MeshBasicMaterial;
  副材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  车体缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  翘头角: number;
  车头角: number;
  骑手位置: THREE.Vector3;
  骑手旋转: THREE.Euler;
  上身旋转: THREE.Euler;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

// 共用"车头先拐"小电驴骨架：
// 车头把立(前轮、前叉、车把、大灯、左把挂物)优先绕转向柱转动，车身侧倾与重心滞后跟进；
// 骑手双手实时咬住转动的车把，出招/冲线时自然松把甩出专属武器动作。
abstract class 电驴骑手模型 extends 基类模型 {
  protected 车体总枢: THREE.Group = new THREE.Group();
  protected 翘头枢组: THREE.Group = new THREE.Group();
  protected 车身摆组: THREE.Group = new THREE.Group();
  protected 车身骨架组: THREE.Group = new THREE.Group();
  protected 转向柱倾角组: THREE.Group = new THREE.Group();
  protected 车头转向枢: THREE.Group = new THREE.Group();
  protected 前叉减震组: THREE.Group = new THREE.Group();
  protected 前轮旋: THREE.Group = new THREE.Group();
  protected 后轮旋: THREE.Group = new THREE.Group();

  protected 左手把挂点: THREE.Object3D = new THREE.Object3D();
  protected 右手把挂点: THREE.Object3D = new THREE.Object3D();

  protected 骑手根组: THREE.Group = new THREE.Group();
  protected 上身枢: THREE.Group = new THREE.Group();
  protected 头部枢: THREE.Group = new THREE.Group();
  protected 左肩枢: THREE.Group = new THREE.Group();
  protected 左肘枢: THREE.Group = new THREE.Group();
  protected 左手掌: THREE.Group = new THREE.Group();
  protected 右肩枢: THREE.Group = new THREE.Group();
  protected 右肘枢: THREE.Group = new THREE.Group();
  protected 右手掌: THREE.Group = new THREE.Group();
  protected 左大腿枢: THREE.Group = new THREE.Group();
  protected 左小腿枢: THREE.Group = new THREE.Group();
  protected 右大腿枢: THREE.Group = new THREE.Group();
  protected 右小腿枢: THREE.Group = new THREE.Group();

  private 轮转角 = 0;
  private 车头弹簧 = new 二阶惯性弹簧();
  private 车身歪弹簧 = new 二阶惯性弹簧();
  private 翘头弹簧 = new 二阶惯性弹簧();
  private 挂物摆弹簧X = new 二阶惯性弹簧();
  private 挂物摆弹簧Z = new 二阶惯性弹簧();
  private 惯性 = new 角色惯性器();
  private 残影队列: 电驴残影项[] = [];
  private 残影采样计时 = 0;
  private 残影闪烁步 = 0;

  protected abstract 获取电驴规格(): 电驴规格;
  protected abstract 构建车身与骑手外观(
    规格: 电驴规格,
    尺度: number,
    材库: { 轮胎材: THREE.Material; 亮银材: THREE.Material; 哑黑材: THREE.Material }
  ): void;
  protected abstract 更新专属细节(状态: {
    时间: number;
    增量: number;
    速度: number;
    车头角: number;
    车身歪角: number;
    翘头角: number;
    摆X: number;
    摆Z: number;
    正在跑: boolean;
    加速中: boolean;
    是大喷: boolean;
    是双喷: boolean;
    是急刹: boolean;
    是打晕: boolean;
    是撞车: boolean;
    是冲线: boolean;
    是起步: boolean;
    是飞天: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻蓄力: number;
    攻出击: number;
    是复位: boolean;
    复相: number;
    重创: { 激活: boolean; 进度: number; 包络: number; 震波: number; 扁压: number; 推向: number };
  }): void;

  constructor(id: string, 名称: string, 描述: string) {
    super(id, 名称, 描述);
    this.参数 = { 体格大小: 1.0, 车头抢拐倍率: 1.3, 侧倾幅度: 1.0 };
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '车头抢拐倍率', 名称: '车头先拐灵敏', 类型: '数字', 最小值: 0.6, 最大值: 2.2, 步长: 0.1, 默认值: 1.3 },
      { 键: '侧倾幅度', 名称: '压弯歪身幅度', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const 规 = this.获取电驴规格();
    const k = (Number(this.参数.体格大小) || 1.0) * 规.基础尺度;

    this.车体总枢 = new THREE.Group();
    this.模型组.add(this.车体总枢);

    // 围绕后轮轴心抬起车头：大喷/连喷高高翘前轮时后轮稳稳咬住地面，绝不穿地！
    this.翘头枢组 = new THREE.Group();
    this.翘头枢组.position.set(0, 规.后轮半径 * k, 规.后轴Z * k);
    this.车体总枢.add(this.翘头枢组);

    this.车身摆组 = new THREE.Group();
    this.车身摆组.position.set(0, -规.后轮半径 * k, -规.后轴Z * k);
    this.翘头枢组.add(this.车身摆组);

    this.车身骨架组 = new THREE.Group();
    this.车身摆组.add(this.车身骨架组);

    const 轮胎材 = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9, metalness: 0.04 });
    const 亮银材 = new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.2, metalness: 0.9 });
    const 哑黑材 = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.58, metalness: 0.35 });
    const 卡钳红材 = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 });
    const 避震金材 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.72 });
    const 转向橙材 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.2, roughness: 0.25 });
    const 仪表屏材 = new THREE.MeshStandardMaterial({
      map: 获取电驴仪表盘纹理(),
      emissiveMap: 获取电驴仪表盘纹理(),
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.22,
    });

    // 后轮（接在后轴处，轮胎底贴 y = 0）
    this.后轮旋 = new THREE.Group();
    this.后轮旋.position.set(0, 规.后轮半径 * k, 规.后轴Z * k);
    this.车身骨架组.add(this.后轮旋);

    const 造电驴车轮 = (半径: number, 轮宽: number, 目标: THREE.Group) => {
      const 胎管 = 轮宽 * 0.44;
      const 轮胎部分: THREE.BufferGeometry[] = [];
      const 外胎几 = new THREE.TorusGeometry((半径 - 胎管) * k, 胎管 * k, 10, 22);
      外胎几.rotateY(Math.PI / 2);
      轮胎部分.push(外胎几);

      for (let t = 0; t < 10; t++) {
        const 纹几 = new THREE.BoxGeometry(轮宽 * 0.72 * k, 0.018 * k, 0.036 * k);
        const ang = (t / 10) * Math.PI * 2;
        纹几.rotateX(ang);
        纹几.translate(0, Math.cos(ang) * (半径 - 0.008) * k, Math.sin(ang) * (半径 - 0.008) * k);
        轮胎部分.push(纹几);
      }
      const 外胎 = new THREE.Mesh(合并静态几何组(轮胎部分), 轮胎材);
      外胎.castShadow = true;
      目标.add(外胎);

      const 银件部分: THREE.BufferGeometry[] = [];
      const 轮毂几 = new THREE.CylinderGeometry((半径 - 胎管 * 1.65) * k, (半径 - 胎管 * 1.65) * k, 轮宽 * 0.68 * k, 14);
      轮毂几.rotateZ(Math.PI / 2);
      银件部分.push(轮毂几);
      const 碟几 = new THREE.CylinderGeometry((半径 * 0.56) * k, (半径 * 0.56) * k, 0.016 * k, 14);
      碟几.rotateZ(Math.PI / 2);
      碟几.translate((轮宽 * 0.44) * k, 0, 0);
      银件部分.push(碟几);
      目标.add(new THREE.Mesh(合并静态几何组(银件部分), 亮银材));

      const 黑件部分: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        const 辐几 = new THREE.BoxGeometry(轮宽 * 0.74 * k, 0.036 * k, (半径 - 胎管 * 1.4) * 1.82 * k);
        辐几.rotateX((i * Math.PI) / 5);
        黑件部分.push(辐几);
      }
      const 轴帽几 = new THREE.CylinderGeometry(0.038 * k, 0.038 * k, (轮宽 * 0.96) * k, 8);
      轴帽几.rotateZ(Math.PI / 2);
      黑件部分.push(轴帽几);
      目标.add(new THREE.Mesh(合并静态几何组(黑件部分), 哑黑材));
    };
    造电驴车轮(规.后轮半径, 规.轮宽 * 1.12, this.后轮旋);

    // 后轮刹车卡钳 + 双侧后摇臂 + 双弹簧减震器 + 左侧脚撑
    const 后卡钳 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.09 * k, 0.11 * k), 卡钳红材);
    后卡钳.position.set((规.轮宽 * 0.52) * k, (规.后轮半径 + 0.09) * k, (规.后轴Z + 0.09) * k);
    this.车身骨架组.add(后卡钳);

    for (const sx of [-1, 1]) {
      const 后摇臂 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.07 * k, 0.48 * k), 亮银材);
      后摇臂.position.set(sx * (规.轮宽 * 0.74) * k, 规.后轮半径 * k, (规.后轴Z + 0.22) * k);
      this.车身骨架组.add(后摇臂);

      const 避震芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.30 * k, 8), 亮银材);
      避震芯.position.set(sx * 0.20 * k, (规.后轮半径 + 0.16) * k, (规.后轴Z + 0.12) * k);
      避震芯.rotation.x = -0.32;
      this.车身骨架组.add(避震芯);

      for (let r = 0; r < 4; r++) {
        const 弹簧圈 = new THREE.Mesh(new THREE.TorusGeometry(0.034 * k, 0.011 * k, 6, 12), 避震金材);
        弹簧圈.rotation.x = Math.PI / 2 - 0.32;
        弹簧圈.position.set(sx * 0.20 * k, (规.后轮半径 + 0.08 + r * 0.048) * k, (规.后轴Z + 0.09 + r * 0.016) * k);
        this.车身骨架组.add(弹簧圈);
      }

      // 后座折叠脚踏
      const 后脚踏 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.03 * k, 0.055 * k), 哑黑材);
      后脚踏.position.set(sx * 0.25 * k, 0.38 * k, -0.32 * k);
      this.车身骨架组.add(后脚踏);
    }

    // 收起的边脚撑（左下方）
    const 边脚撑 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * k, 0.022 * k, 0.32 * k, 8), 亮银材);
    边脚撑.rotation.x = Math.PI / 2 - 0.36;
    边脚撑.rotation.z = 0.24;
    边脚撑.position.set(0.24 * k, 0.18 * k, -0.14 * k);
    this.车身骨架组.add(边脚撑);

    // 车头把立斜柱枢（核心骨骼：前轮+前叉+车把+大灯全部挂在车头转向枢下，绕此斜轴率先偏转）
    this.转向柱倾角组 = new THREE.Group();
    this.转向柱倾角组.position.set(0, 规.前轮半径 * k, 规.前轴Z * k);
    this.转向柱倾角组.rotation.x = -规.前叉倾角;
    this.车身摆组.add(this.转向柱倾角组);

    this.车头转向枢 = new THREE.Group();
    this.转向柱倾角组.add(this.车头转向枢);

    this.前叉减震组 = new THREE.Group();
    this.车头转向枢.add(this.前叉减震组);

    this.前轮旋 = new THREE.Group();
    this.前叉减震组.add(this.前轮旋);
    造电驴车轮(规.前轮半径, 规.轮宽, this.前轮旋);

    const 前卡钳 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.085 * k, 0.10 * k), 卡钳红材);
    前卡钳.position.set((规.轮宽 * 0.48) * k, 0.08 * k, -0.10 * k);
    this.前叉减震组.add(前卡钳);

    // 双前叉减震管、防尘波纹胶套、上下三星联板与把立纵柱
    for (const sx of [-1, 1]) {
      const 叉管 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.032 * k, (规.把立高 * 0.56) * k, 10), 亮银材);
      叉管.position.set(sx * (规.轮宽 * 0.68) * k, (规.把立高 * 0.25) * k, 0);
      this.前叉减震组.add(叉管);

      for (let b = 0; b < 3; b++) {
        const 胶套节 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k, 0.044 * k, 0.025 * k, 10), 轮胎材);
        胶套节.position.set(sx * (规.轮宽 * 0.68) * k, (0.14 + b * 0.038) * k, 0);
        this.前叉减震组.add(胶套节);
      }
    }
    const 下联板 = new THREE.Mesh(new THREE.BoxGeometry(规.轮宽 * 1.75 * k, 0.045 * k, 0.10 * k), 哑黑材);
    下联板.position.set(0, (规.把立高 * 0.46) * k, 0);
    this.车头转向枢.add(下联板);

    const 转向立柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k, 0.052 * k, 规.把高 * k, 12), 哑黑材);
    转向立柱.position.set(0, (规.把立高 * 0.45 + 规.把高 * 0.34) * k, 0);
    this.车头转向枢.add(转向立柱);

    const 把高Y = (规.把立高 * 0.45 + 规.把高 * 0.72) * k;
    const 横车把 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 规.车把半宽 * 2 * k, 12), 亮银材);
    横车把.rotation.z = Math.PI / 2;
    横车把.position.set(0, 把高Y, -0.02 * k);
    this.车头转向枢.add(横车把);

    for (const sx of [-1, 1]) {
      const 把套 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.16 * k, 10), 轮胎材);
      把套.rotation.z = Math.PI / 2;
      把套.position.set(sx * (规.车把半宽 - 0.07) * k, 把高Y, -0.02 * k);
      this.车头转向枢.add(把套);

      // 金属刹把
      const 刹把 = new THREE.Mesh(new THREE.BoxGeometry(0.13 * k, 0.018 * k, 0.035 * k), 亮银材);
      刹把.position.set(sx * (规.车把半宽 - 0.11) * k, 把高Y - 0.01 * k, 0.055 * k);
      刹把.rotation.y = sx * 0.18;
      this.车头转向枢.add(刹把);

      // 镀铬圆形后视镜
      const 镜杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.011 * k, 0.011 * k, 0.19 * k, 8), 亮银材);
      镜杆.position.set(sx * (规.车把半宽 - 0.16) * k, 把高Y + 0.095 * k, -0.01 * k);
      镜杆.rotation.z = -sx * 0.26;
      this.车头转向枢.add(镜杆);

      const 镜背壳 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.062 * k, 0.026 * k, 14), 哑黑材);
      镜背壳.rotation.x = Math.PI / 2 + 0.14;
      镜背壳.rotation.z = -sx * 0.18;
      镜背壳.position.set(sx * (规.车把半宽 - 0.12) * k, 把高Y + 0.185 * k, -0.005 * k);
      this.车头转向枢.add(镜背壳);

      const 镜面 = new THREE.Mesh(new THREE.CircleGeometry(0.056 * k, 14), 亮银材);
      镜面.rotation.y = Math.PI;
      镜面.position.set(0, -0.015 * k, 0);
      镜面.rotation.x = Math.PI / 2;
      镜背壳.add(镜面);

      // 车头左右橙色转向灯
      const 转向灯 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 8, 8), 转向橙材);
      转向灯.scale.set(0.85, 0.85, 1.3);
      转向灯.position.set(sx * (规.车把半宽 * 0.56) * k, (规.把立高 + 0.12) * k, 0.18 * k);
      this.车头转向枢.add(转向灯);
    }

    // 彩色液晶速度表屏
    const 仪表壳 = new THREE.Mesh(new THREE.BoxGeometry(0.20 * k, 0.04 * k, 0.11 * k), 哑黑材);
    仪表壳.position.set(0, 把高Y + 0.03 * k, 0.055 * k);
    仪表壳.rotation.x = -0.52;
    this.车头转向枢.add(仪表壳);
    const 仪表屏 = new THREE.Mesh(new THREE.PlaneGeometry(0.175 * k, 0.088 * k), 仪表屏材);
    仪表屏.rotation.x = -Math.PI / 2;
    仪表屏.position.set(0, 0.022 * k, 0);
    仪表壳.add(仪表屏);

    this.左手把挂点 = new THREE.Object3D();
    this.左手把挂点.position.set((规.车把半宽 - 0.07) * k, 把高Y, -0.02 * k);
    this.车头转向枢.add(this.左手把挂点);

    this.右手把挂点 = new THREE.Object3D();
    this.右手把挂点.position.set(-(规.车把半宽 - 0.07) * k, 把高Y, -0.02 * k);
    this.车头转向枢.add(this.右手把挂点);

    // 骑手骨骼层级
    this.骑手根组 = new THREE.Group();
    this.骑手根组.position.set(0, 规.座高 * k, 规.座Z * k);
    this.车身骨架组.add(this.骑手根组);

    this.上身枢 = new THREE.Group();
    this.上身枢.position.set(0, 0.08 * k, 0);
    this.骑手根组.add(this.上身枢);

    this.头部枢 = new THREE.Group();
    this.头部枢.position.set(0, 0.56 * k, 0.02 * k);
    this.上身枢.add(this.头部枢);

    this.左肩枢 = new THREE.Group();
    this.左肩枢.position.set(0.26 * k, 0.46 * k, 0.02 * k);
    this.左肘枢 = new THREE.Group();
    this.左肘枢.position.set(0, 规.上臂长 * k, 0);
    this.左手掌 = new THREE.Group();
    this.左手掌.position.set(0, 规.前臂长 * k, 0);
    this.上身枢.add(this.左肩枢);
    this.左肩枢.add(this.左肘枢);
    this.左肘枢.add(this.左手掌);

    this.右肩枢 = new THREE.Group();
    this.右肩枢.position.set(-0.26 * k, 0.46 * k, 0.02 * k);
    this.右肘枢 = new THREE.Group();
    this.右肘枢.position.set(0, 规.上臂长 * k, 0);
    this.右手掌 = new THREE.Group();
    this.右手掌.position.set(0, 规.前臂长 * k, 0);
    this.上身枢.add(this.右肩枢);
    this.右肩枢.add(this.右肘枢);
    this.右肘枢.add(this.右手掌);

    this.左大腿枢 = new THREE.Group();
    this.左大腿枢.position.set(0.18 * k, -0.02 * k, 0.06 * k);
    this.左小腿枢 = new THREE.Group();
    this.左小腿枢.position.set(0, 0, 规.大腿长 * k);
    this.骑手根组.add(this.左大腿枢);
    this.左大腿枢.add(this.左小腿枢);

    this.右大腿枢 = new THREE.Group();
    this.右大腿枢.position.set(-0.18 * k, -0.02 * k, 0.06 * k);
    this.右小腿枢 = new THREE.Group();
    this.右小腿枢.position.set(0, 0, 规.大腿长 * k);
    this.骑手根组.add(this.右大腿枢);
    this.右大腿枢.add(this.右小腿枢);

    // 漂移触点（前后两轮底点）
    this.漂移触点组 = [];
    const 后挂 = new THREE.Object3D();
    后挂.position.set(0, 0.015 * k, 规.后轴Z * k);
    this.车身骨架组.add(后挂);
    this.漂移触点组.push({
      键后缀: `${规.漂移键前缀}-rear`,
      挂点: 后挂,
      贴地: true,
      宽: 0.16 * k,
      轨色: 规.轨色,
      烟色: 规.烟色,
      烟起大: 0.42,
      烟终大: 1.85,
      烟频: 28,
      烟浓: 0.42,
      有火花: true,
      世界坐标: new THREE.Vector3(),
    });

    const 前挂 = new THREE.Object3D();
    前挂.position.set(0, -规.前轮半径 * k + 0.015 * k, 0);
    this.车头转向枢.add(前挂);
    this.漂移触点组.push({
      键后缀: `${规.漂移键前缀}-front`,
      挂点: 前挂,
      贴地: true,
      宽: 0.12 * k,
      轨色: 规.轨色,
      烟色: 规.烟色,
      烟起大: 0.34,
      烟终大: 1.45,
      烟频: 18,
      烟浓: 0.34,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    // 交由子类填充电动车外观、箱子、灯组、挂袋/警棍及动物身体细节
    this.构建车身与骑手外观(规, k, { 轮胎材, 亮银材, 哑黑材 });

    // 构建共享几何的世界空间拖尾残影池（囊括翘头、先拐车头、车箱/警灯与骑手俯冲姿势）
    this.构建电驴残影队列(规, k);
  }

  private 构建电驴残影队列(规: 电驴规格, k: number) {
    this.残影队列 = [];
    const 是警灯 = !!规.红蓝警灯残影;

    // 1. 车身主轮廓几何（踏板 + 坐垫 + 后箱/警箱边箱 + 尾杆/尾巴）
    const 车身部分: THREE.BufferGeometry[] = [];
    const 踏板几 = new THREE.BoxGeometry((是警灯 ? 0.48 : 0.44) * k, 0.11 * k, (是警灯 ? 0.98 : 0.92) * k);
    踏板几.translate(0, 0.28 * k, 0.12 * k);
    车身部分.push(踏板几);

    const 坐壳几 = new THREE.BoxGeometry((是警灯 ? 0.46 : 0.42) * k, 0.38 * k, 0.76 * k);
    坐壳几.translate(0, 0.54 * k, -0.34 * k);
    车身部分.push(坐壳几);

    const 坐垫几 = new THREE.BoxGeometry((是警灯 ? 0.40 : 0.36) * k, 0.12 * k, 0.56 * k);
    坐垫几.translate(0, 0.75 * k, -0.22 * k);
    车身部分.push(坐垫几);

    if (是警灯) {
      for (const sx of [-1, 1]) {
        const 边箱几 = new THREE.BoxGeometry(0.16 * k, 0.30 * k, 0.48 * k);
        边箱几.translate(sx * 0.31 * k, 0.52 * k, -0.64 * k);
        车身部分.push(边箱几);
      }
      const 尾箱几 = new THREE.BoxGeometry(0.48 * k, 0.38 * k, 0.42 * k);
      尾箱几.translate(0, 0.96 * k, -0.74 * k);
      车身部分.push(尾箱几);
      const 警灯杆几 = new THREE.CylinderGeometry(0.03 * k, 0.035 * k, 0.56 * k, 6);
      警灯杆几.translate(0, 1.34 * k, -0.84 * k);
      车身部分.push(警灯杆几);
    } else {
      const 外卖箱几 = new THREE.BoxGeometry(0.58 * k, 0.48 * k, 0.52 * k);
      外卖箱几.translate(0, 0.96 * k, -0.68 * k);
      车身部分.push(外卖箱几);
      const 催单旗几 = new THREE.BoxGeometry(0.04 * k, 0.42 * k, 0.20 * k);
      催单旗几.translate(0.18 * k, 1.38 * k, -0.92 * k);
      车身部分.push(催单旗几);
      const 袋鼠尾几 = new THREE.CylinderGeometry(0.05 * k, 0.10 * k, 0.62 * k, 6);
      袋鼠尾几.rotateX(-1.12);
      袋鼠尾几.translate(0, 0.78 * k, -0.78 * k);
      车身部分.push(袋鼠尾几);
    }
    const 车身主几何 = 合并静态几何组(车身部分);

    // 2. 后轮与尾灯/警灯高光副轮廓几何
    const 后副部分: THREE.BufferGeometry[] = [];
    const 后轮几 = new THREE.CylinderGeometry(规.后轮半径 * k, 规.后轮半径 * k, 规.轮宽 * 1.12 * k, 12);
    后轮几.rotateZ(Math.PI / 2);
    后轮几.translate(0, 规.后轮半径 * k, 规.后轴Z * k);
    后副部分.push(后轮几);

    if (是警灯) {
      const 爆闪条几 = new THREE.BoxGeometry(0.48 * k, 0.16 * k, 0.14 * k);
      爆闪条几.translate(0, 1.66 * k, -0.84 * k);
      后副部分.push(爆闪条几);
      for (const sx of [-1, 1]) {
        const 排气几 = new THREE.CylinderGeometry(0.05 * k, 0.06 * k, 0.42 * k, 6);
        排气几.rotateX(Math.PI / 2);
        排气几.translate(sx * 0.25 * k, 0.30 * k, -0.82 * k);
        后副部分.push(排气几);
      }
    } else {
      const 尾灯几 = new THREE.BoxGeometry(0.24 * k, 0.10 * k, 0.08 * k);
      尾灯几.translate(0, 0.52 * k, -0.80 * k);
      后副部分.push(尾灯几);
      const 排气几 = new THREE.CylinderGeometry(0.048 * k, 0.058 * k, 0.40 * k, 6);
      排气几.rotateX(Math.PI / 2);
      排气几.translate(-0.22 * k, 0.30 * k, -0.78 * k);
      后副部分.push(排气几);
    }
    const 后副几何 = 合并静态几何组(后副部分);

    // 3. 可随车头偏转的前轮 + 前脸 + 车把 + 风挡/把挂四方袋几何
    const 前头部分: THREE.BufferGeometry[] = [];
    const 前轮几 = new THREE.CylinderGeometry(规.前轮半径 * k, 规.前轮半径 * k, 规.轮宽 * k, 12);
    前轮几.rotateZ(Math.PI / 2);
    前头部分.push(前轮几);

    const 前脸几 = new THREE.BoxGeometry((是警灯 ? 0.44 : 0.36) * k, 0.48 * k, 0.24 * k);
    前脸几.translate(0, 0.56 * k, 0.08 * k);
    前头部分.push(前脸几);

    const 把高Y = (规.把立高 * 0.45 + 规.把高 * 0.72) * k;
    const 横把几 = new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 规.车把半宽 * 2.04 * k, 8);
    横把几.rotateZ(Math.PI / 2);
    横把几.translate(0, 把高Y, -0.02 * k);
    前头部分.push(横把几);

    if (是警灯) {
      const 高风挡几 = new THREE.BoxGeometry(0.40 * k, 0.36 * k, 0.04 * k);
      高风挡几.rotateX(-0.32);
      高风挡几.translate(0, 0.96 * k, 0.12 * k);
      前头部分.push(高风挡几);
    } else {
      const 把挂方袋几 = new THREE.BoxGeometry(0.28 * k, 0.28 * k, 0.24 * k);
      把挂方袋几.translate((规.车把半宽 - 0.02) * k, 把高Y - 0.30 * k, -0.01 * k);
      前头部分.push(把挂方袋几);
    }
    const 前头几何 = 合并静态几何组(前头部分);

    // 4. 骑手下盘双腿 + 骑手上身与大耳朵头盔几何
    const 腿部分: THREE.BufferGeometry[] = [];
    const 臀几 = new THREE.SphereGeometry(0.20 * k, 8, 6);
    腿部分.push(臀几);
    for (const sx of [-1, 1]) {
      const 腿几 = new THREE.BoxGeometry(0.14 * k, 0.44 * k, 0.28 * k);
      腿几.translate(sx * 0.19 * k, -0.18 * k, 0.22 * k);
      腿部分.push(腿几);
    }
    const 骑手腿几何 = 合并静态几何组(腿部分);

    const 上身部分: THREE.BufferGeometry[] = [];
    const 躯干几 = new THREE.CapsuleGeometry((是警灯 ? 0.22 : 0.18) * k, 0.30 * k, 4, 8);
    躯干几.translate(0, 0.26 * k, 0);
    上身部分.push(躯干几);

    const 头部几 = new THREE.SphereGeometry((是警灯 ? 0.25 : 0.22) * k, 10, 8);
    头部几.translate(0, 0.72 * k, 0.04 * k);
    上身部分.push(头部几);

    for (const sx of [-1, 1]) {
      const 臂伸几 = new THREE.BoxGeometry(0.11 * k, 0.11 * k, 0.46 * k);
      臂伸几.translate(sx * 0.26 * k, 0.44 * k, 0.20 * k);
      上身部分.push(臂伸几);

      if (是警灯) {
        const 熊猫圆耳几 = new THREE.SphereGeometry(0.088 * k, 7, 6);
        熊猫圆耳几.translate(sx * 0.19 * k, 0.94 * k, 0.02 * k);
        上身部分.push(熊猫圆耳几);
      } else {
        const 袋鼠长耳几 = new THREE.CapsuleGeometry(0.042 * k, 0.22 * k, 4, 6);
        袋鼠长耳几.rotateX(-0.55);
        袋鼠长耳几.rotateZ(-sx * 0.22);
        袋鼠长耳几.translate(sx * 0.12 * k, 0.98 * k, -0.04 * k);
        上身部分.push(袋鼠长耳几);
      }
    }
    const 骑手上身几何 = 合并静态几何组(上身部分);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 主材 = new THREE.MeshBasicMaterial({
        color: 规.残影主色,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 副材 = new THREE.MeshBasicMaterial({
        color: 规.残影副色,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影翘头枢 = new THREE.Group();
      影翘头枢.position.set(0, 规.后轮半径 * k, 规.后轴Z * k);
      影组.add(影翘头枢);

      const 影摆组 = new THREE.Group();
      影摆组.position.set(0, -规.后轮半径 * k, -规.后轴Z * k);
      影翘头枢.add(影摆组);

      影摆组.add(new THREE.Mesh(车身主几何, 主材));
      影摆组.add(new THREE.Mesh(后副几何, 副材));

      const 影转向柱 = new THREE.Group();
      影转向柱.position.set(0, 规.前轮半径 * k, 规.前轴Z * k);
      影转向柱.rotation.x = -规.前叉倾角;
      影摆组.add(影转向柱);

      const 影车头转向枢 = new THREE.Group();
      影转向柱.add(影车头转向枢);
      影车头转向枢.add(new THREE.Mesh(前头几何, 副材));

      const 影骑手枢 = new THREE.Group();
      影骑手枢.position.set(0, 规.座高 * k, 规.座Z * k);
      影摆组.add(影骑手枢);
      影骑手枢.add(new THREE.Mesh(骑手腿几何, 主材));

      const 影上身枢 = new THREE.Group();
      影上身枢.position.set(0, 0.08 * k, 0);
      影骑手枢.add(影上身枢);
      影上身枢.add(new THREE.Mesh(骑手上身几何, 主材));

      影组.visible = false;
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        影翘头枢,
        影车头转向枢,
        影骑手枢,
        影上身枢,
        主材,
        副材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        车体缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        翘头角: 0,
        车头角: 0,
        骑手位置: new THREE.Vector3(),
        骑手旋转: new THREE.Euler(),
        上身旋转: new THREE.Euler(),
        存活时间: 1,
        寿命: 0.22,
        初始透明度: 0.35,
      });
    }
  }

  private 求解握把手臂(
    符号: number,
    肩组: THREE.Group,
    肘组: THREE.Group,
    把挂点: THREE.Object3D,
    上臂长: number,
    前臂长: number
  ) {
    this.车体总枢.updateWorldMatrix(true, false);
    this.上身枢.updateWorldMatrix(true, false);
    把挂点.updateWorldMatrix(true, false);
    把挂点.getWorldPosition(_电驴手世界);
    _电驴手目标.copy(_电驴手世界);
    this.上身枢.worldToLocal(_电驴手目标);

    _电驴肩向量.copy(肩组.position);
    _电驴肘向.subVectors(_电驴手目标, _电驴肩向量);
    const 总臂 = 上臂长 + 前臂长;
    const 距 = Math.max(0.10, Math.min(总臂 - 0.012, _电驴肘向.length()));
    _电驴肘向.normalize();

    const cosA = Math.max(-0.98, Math.min(0.98, (上臂长 * 上臂长 + 距 * 距 - 前臂长 * 前臂长) / (2 * 上臂长 * 距)));
    const 角A = Math.acos(cosA);

    _电驴极轴.set(符号 * 0.85, -0.55, -0.58).normalize();
    const 投影 = _电驴极轴.dot(_电驴肘向);
    _电驴垂轴.copy(_电驴极轴).addScaledVector(_电驴肘向, -投影);
    if (_电驴垂轴.lengthSq() < 1e-5) _电驴垂轴.set(符号, -1, 0);
    _电驴垂轴.normalize();

    _电驴肘点
      .copy(_电驴肩向量)
      .addScaledVector(_电驴肘向, Math.cos(角A) * 上臂长)
      .addScaledVector(_电驴垂轴, Math.sin(角A) * 上臂长);

    _电驴腕点.subVectors(_电驴肘点, _电驴肩向量).normalize();
    肩组.quaternion.setFromUnitVectors(_电驴世界正Y, _电驴腕点);

    _临时四元数.copy(肩组.quaternion).invert();
    _电驴腕点.subVectors(_电驴手目标, _电驴肘点).normalize().applyQuaternion(_临时四元数);
    肘组.quaternion.setFromUnitVectors(_电驴世界正Y, _电驴腕点);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const 规 = this.获取电驴规格();
    const k = (Number(this.参数.体格大小) || 1.0) * 规.基础尺度;
    const 抢拐倍 = Number(this.参数.车头抢拐倍率) || 1.3;
    const 侧倾倍 = Number(this.参数.侧倾幅度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = 跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天;

    // 攻击四阶段：0..0.24 猛高举蓄力 -> 0.24..0.72 狂暴横扫出招 -> 0.72..1.0 收势
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    let 扫进 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.74) {
        const u = (攻相01 - 0.24) / 0.50;
        攻出击 = Math.sin(u * Math.PI);
        扫进 = u;
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.74) / 0.26) * 0.16;
        扫进 = 1;
      }
    }

    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 规.攻轨迹主色, 规.攻轨迹副色, 2.35 * 规.基础尺度, 1.18 * k, 0.08);

    // 车轮滚动（翘头大喷时悬空前轮也疯狂空转！）
    const 后轮角速 = (跑动速度 / Math.max(0.18, 规.后轮半径 * k)) * (是大喷 ? 1.75 : 加速中 ? 1.42 : 1.0);
    if (!是急刹 && !是打晕) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 36) * 2.4 : 后轮角速);
    }
    this.后轮旋.rotation.x = this.轮转角;
    this.前轮旋.rotation.x = this.轮转角 * (规.后轮半径 / 规.前轮半径) * (加速中 ? 1.25 : 1.0);

    // 核心机械骨骼：拐弯时"车头先拐"，前把+前轮+大灯+挂袋比后车身提前敏捷切入弯心
    let 目标车头角 = 侧偏 * 0.48 * 抢拐倍 + Math.max(-0.26, Math.min(0.26, 惯性态.转向变化率 * 0.042 * 抢拐倍));
    if (是打晕) 目标车头角 = Math.sin(t * 14) * 0.62;
    else if (是撞车) 目标车头角 = Math.sin(t * 22) * 0.78;
    else if (是飞天) 目标车头角 = Math.sin(t * 6.5) * 0.38;
    else if (是攻击) 目标车头角 += -攻向 * 0.30 * 攻出击;
    if (重创.激活) 目标车头角 += -重创.推向 * 0.68 * 重创.包络;
    目标车头角 = Math.max(-0.76, Math.min(0.76, 目标车头角));

    const 车头角 = this.车头弹簧.更新(目标车头角, dt, 340, 22, 0.85);
    this.车头转向枢.rotation.y = 车头角;

    // 车身滞后跟进歪身压弯，出招砸人时整车往出招那侧狠狠倾斜甩过去
    let 目标车身歪 = 侧偏 * 0.26 * 侧倾倍 + 惯性态.离心甩 * 0.06;
    if (是撞车) 目标车身歪 = Math.cos(t * 20) * 0.28;
    else if (是攻击) 目标车身歪 += -攻向 * 0.16 * 攻蓄力 + 攻向 * 0.34 * 攻出击;
    if (重创.激活) 目标车身歪 += -重创.推向 * 0.44 * 重创.包络 + 重创.震波 * 0.16;
    const 车身歪角 = this.车身歪弹簧.更新(Math.max(-0.56, Math.min(0.56, 目标车身歪)), dt, 108, 13.5, 0.54);

    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    // 搞笑夸张氨气前轮高高抬头前冲：普通油门加速就有明显仰头，小喷/连喷/大喷更是猛烈高翘车头！
    let 目标翘头 = 0;
    if (是飞天) 目标翘头 = 0.36 + Math.sin(t * 5.0) * 0.09;
    else if (是复位) 目标翘头 = 复相 < 0.45 ? 0.34 : Math.sin(((复相 - 0.45) / 0.55) * Math.PI * 2) * 0.38 * (1 - 复相);
    else if (是大喷 || (有氨气加速 && 加速中)) 目标翘头 = 1.06 + Math.sin(t * 22) * 0.085;
    else if (是双喷) 目标翘头 = 0.92 + Math.sin(t * 18) * 0.07;
    else if (是小喷) 目标翘头 = 0.68 + Math.sin(t * 15) * 0.055;
    else if (是急刹) 目标翘头 = -0.18;
    else if (是撞车) 目标翘头 = Math.sin(t * 22) * 0.28;
    else if (是起步) 目标翘头 = 0.14 + Math.sin(t * 36) * 0.06;
    else if (是冲线) 目标翘头 = 0.52 + Math.abs(Math.sin(t * 10.5)) * 0.16;
    else if (!是打晕 && ((环境?.油门 ?? 0) > 0.2 || (环境?.纵向加速度 ?? 0) > 2.0)) {
      目标翘头 = 0.34 + Math.min(0.22, Math.max(0, 环境?.纵向加速度 ?? 0) * 0.022);
    }
    if (重创.激活) 目标翘头 += 0.42 * 重创.包络;

    // 贴地高与悬空/复位弧线
    const 后地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 规.后轴Z * k, 环境);
    const 前地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 规.前轴Z * k, 环境);
    let 车高Y = 后地高;
    let 复横X = 0;
    let 复转Y = 0;

    if (!是否腾空 && 目标翘头 < 0.06) {
      const 坡高差 = 前地高 - 后地高;
      const 最小抬 = Math.atan2(Math.max(0, 坡高差 + 0.01), (规.前轴Z - 规.后轴Z) * k);
      目标翘头 = Math.max(目标翘头, Math.min(0.48, 最小抬));
    }
    const 翘头角 = this.翘头弹簧.更新(目标翘头, dt, 210, 14.0, 1.32);
    this.翘头枢组.rotation.x = -翘头角;
    if (翘头角 > 0.72) {
      车高Y += (翘头角 - 0.72) * 0.16 * k;
    }

    if (是飞天) {
      车高Y += (Math.max(0.75, 环境?.飞行高度 ?? 0.96) + Math.sin(t * 5.0) * 0.14) * k;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          车高Y += Math.sin(p * Math.PI) * 1.72 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        车高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.34 * k;
      }
    } else if (是撞车) {
      车高Y += Math.abs(Math.sin(t * 17)) * 0.36 * k;
    } else if (是冲线) {
      车高Y += Math.abs(Math.sin(t * 10.5)) * 0.24 * k;
    } else if (是起步) {
      车高Y += Math.abs(Math.sin(t * 36)) * 0.036 * k;
    } else if (是攻击) {
      车高Y += 攻出击 * 0.14 * k;
    }
    if (重创.激活) 车高Y += 重创.扁压 * 0.26 * k;

    const 攻横X = 是攻击 ? (-攻向 * 0.22 * 攻蓄力 + 攻向 * 0.68 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.28 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.42 * 重创.包络 : 0;
    // 氨气爆冲前探位移与纵向拉伸感，看着像摩托车一脚油门往前窜出去
    const 冲Z = (是大喷 || 有氨气加速) ? (0.40 + Math.sin(t * 20) * 0.05) * k : 是双喷 ? 0.24 * k : 是小喷 ? 0.14 * k : 0;

    this.车体总枢.position.set(复横X + 攻横X + 创横X, 车高Y, 冲Z);
    this.车体总枢.rotation.set(
      0,
      复转Y + 创转Y + (是攻击 ? -攻向 * 0.22 * 攻蓄力 + 攻向 * 0.34 * 攻出击 : 0),
      车身歪角
    );
    if (重创.激活) {
      this.车体总枢.scale.set(1 + 重创.扁压 * 0.24, 1 - 重创.扁压 * 0.24, 1 + 重创.扁压 * 0.14);
    } else if (加速中) {
      const 拉Z = 是大喷 ? 1.14 : 是双喷 ? 1.08 : 1.04;
      const 挤X = 是大喷 ? 0.94 : 0.97;
      this.车体总枢.scale.set(挤X, 1.0, 拉Z);
    } else {
      this.车体总枢.scale.set(1, 1, 1);
    }

    // 前减震下压伸缩：翘头离地时前叉伸长弹开，急刹狠狠压到底
    const 减震缩 = 是急刹 ? -0.10 * k : 翘头角 > 0.20 ? 0.06 * k : 重创.激活 ? -0.07 * 重创.扁压 * k : 是冲线 ? 0.05 * k : 0;
    this.前叉减震组.position.y = 减震缩;

    // 漂移触点贴地判断（翘头时前轮离地不冒烟，只有后轮贴地飙火花）
    if (this.漂移触点组.length >= 2) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是复位;
      this.漂移触点组[1].贴地 = !是否腾空 && !是复位 && 翘头角 < 0.14;
    }

    // 挂袋/配件的物理惯性摆角
    const 目标摆X = Math.max(-1.08, Math.min(0.85, (加速中 ? -0.82 : 是急刹 ? 0.72 : -(跑动速度 / 55) * 0.45) + (环境?.纵向加速度 ?? 0) * -0.015));
    const 目标摆Z = Math.max(-0.85, Math.min(0.85, -车头角 * 0.75 + 惯性态.离心甩 * 0.38));
    const 摆X = this.挂物摆弹簧X.更新(目标摆X, dt, 110, 7.2, 1.15);
    const 摆Z = this.挂物摆弹簧Z.更新(目标摆Z, dt, 120, 7.8, 1.05);

    // 骑手臀座与双腿姿态：停靠踩地、氨气死死趴在车上夹紧后窜、出招半站猛探身、冲线站在踏板狂欢
    const 起步抖Y = 是起步 ? Math.sin(t * 36) * 0.036 * k : 0;
    const 站起高 = 是冲线
      ? 0.30 * k + Math.abs(Math.sin(t * 10.5)) * 0.08 * k
      : 是攻击
        ? (0.14 * 攻蓄力 + 0.24 * 攻出击) * k
        : 是飞天
          ? 0.14 * k
          : 0;
    const 俯冲缩Z = 是大喷 ? 0.16 * k : 是双喷 ? 0.10 * k : 是小喷 ? 0.06 * k : 是急刹 ? -0.08 * k : 0;
    this.骑手根组.position.set(
      惯性态.离心甩 * 0.04 * k + (是攻击 ? 攻向 * 0.16 * 攻出击 * k : 0),
      规.座高 * k + 起步抖Y + 站起高 - (是大喷 ? 0.05 * k : 0),
      规.座Z * k + 俯冲缩Z
    );
    this.骑手根组.rotation.set(
      是冲线 ? -0.10 : 是大喷 ? 0.24 : 是双喷 ? 0.14 : 0,
      车头角 * 0.18,
      惯性态.离心甩 * 0.08 + 侧偏 * 0.12 + (是攻击 ? -攻向 * 0.22 * 攻出击 : 0)
    );

    if (是飞天) {
      const 蹬左 = Math.sin(t * 18) * 0.42;
      this.左大腿枢.rotation.set(0.32 + 蹬左, 0.24, 0.12);
      this.左小腿枢.rotation.set(-0.42 - 蹬左, 0, 0);
      this.右大腿枢.rotation.set(0.32 - 蹬左, -0.24, -0.12);
      this.右小腿枢.rotation.set(-0.42 + 蹬左, 0, 0);
    } else if (是冲线 || (是攻击 && 攻出击 > 0.25)) {
      const 微屈 = 是冲线 ? 1.26 : 0.65;
      this.左大腿枢.rotation.set(微屈, 0.18, 0.08);
      this.左小腿枢.rotation.set(-微屈 * 0.95, 0, 0);
      this.右大腿枢.rotation.set(微屈, -0.18, -0.08);
      this.右小腿枢.rotation.set(-微屈 * 0.95, 0, 0);
    } else if (是急刹) {
      // 双脚向前伸直叉开刹车
      this.左大腿枢.rotation.set(0.46, 0.36, 0.16);
      this.左小腿枢.rotation.set(-0.78, 0, 0);
      this.右大腿枢.rotation.set(0.46, -0.36, -0.16);
      this.右小腿枢.rotation.set(-0.78, 0, 0);
    } else if (!正在跑 && !是打晕 && !是撞车) {
      // 趴着不动：左脚伸下去撑在地面上稳住车身，右脚稳踩踏板
      this.左大腿枢.rotation.set(0.84, 0.42, 0.16);
      this.左小腿枢.rotation.set(-0.80, 0, 0);
      this.右大腿枢.rotation.set(0.18, -0.22, -0.06);
      this.右小腿枢.rotation.set(-0.14, 0, 0);
    } else {
      const 压膝外展 = Math.max(0, 侧偏) * 0.36;
      const 压膝内扣 = Math.max(0, -侧偏) * 0.36;
      const 趴蹲膝 = 是大喷 ? 0.14 : 0;
      this.左大腿枢.rotation.set(0.18 - 趴蹲膝, 0.24 + 压膝外展, 0.08 + 压膝外展 * 0.35);
      this.左小腿枢.rotation.set(-0.14 + 趴蹲膝 * 1.4, 0, 0);
      this.右大腿枢.rotation.set(0.18 - 趴蹲膝, -0.24 - 压膝内扣, -0.08 - 压膝内扣 * 0.35);
      this.右小腿枢.rotation.set(-0.14 + 趴蹲膝 * 1.4, 0, 0);
    }

    // 上身俯倾：氨气翘头时骑手狠狠扑向前把抗住狂风，出招时大幅拧腰向目标侧甩身
    let 上身X = 是大喷 ? 0.72 : 是双喷 ? 0.54 : 是小喷 ? 0.38 : 是急刹 ? -0.30 : 是冲线 ? -0.16 : 是起步 ? 0.26 + Math.sin(t * 36) * 0.06 : 0.16;
    if (是攻击) 上身X += -0.14 * 攻蓄力 + 0.24 * 攻出击;
    if (重创.激活) 上身X -= 0.40 * 重创.包络;
    const 上身Y = 是攻击 ? -攻向 * 0.62 * 攻蓄力 + 攻向 * (0.95 * 扫进 - 0.15) * 攻出击 : 车头角 * 0.24;
    const 上身Z = 车身歪角 * 0.45 + 惯性态.离心甩 * 0.12 + (是攻击 ? 攻向 * 0.28 * 攻蓄力 - 攻向 * 0.52 * 攻出击 : 0);
    this.上身枢.rotation.set(上身X, 上身Y, 上身Z);

    if (是打晕 || 是撞车) {
      this.头部枢.rotation.set(Math.sin(t * 16) * 0.36, Math.cos(t * 13) * 0.58, Math.sin(t * 18) * 0.44);
    } else if (重创.激活) {
      this.头部枢.rotation.set(重创.扁压 * 0.46, 重创.推向 * 0.58 * 重创.包络, -重创.推向 * 0.54 * 重创.包络 + 重创.震波 * 0.34);
    } else if (是冲线) {
      this.头部枢.rotation.set(-0.26 + Math.sin(t * 12) * 0.16, Math.sin(t * 6) * 0.34, Math.cos(t * 12) * 0.18);
    } else {
      this.头部枢.rotation.set(
        -上身X * 0.74 + (是起步 ? Math.sin(t * 28) * 0.07 : 0),
        车头角 * 0.45 + (是攻击 ? 攻向 * 0.48 * 攻出击 : 0),
        -上身Z * 0.48
      );
    }

    // 双臂默认死死握住先拐出去的车把；
    // 修复关键符号：Three.js 中上臂沿 +Y 向上，左攻(+X)需 rot.z = -1.58 才会真正甩向左外侧，右攻(-X)需 rot.z = +1.58 甩向右外侧！
    const 上臂 = 规.上臂长 * k;
    const 前臂 = 规.前臂长 * k;
    if (重创.激活) {
      this.左肩枢.rotation.set(-0.55, 0.3, -1.15 * 重创.包络 - 重创.震波 * 0.4);
      this.左肘枢.rotation.set(-0.45, 0, 0);
      this.右肩枢.rotation.set(-0.55, -0.3, 1.15 * 重创.包络 + 重创.震波 * 0.4);
      this.右肘枢.rotation.set(-0.45, 0, 0);
    } else if (是打晕 || 是撞车) {
      this.左肩枢.rotation.set(0.6 + Math.sin(t * 18) * 0.7, 0.25, -0.75);
      this.左肘枢.rotation.set(-0.9, 0, 0);
      this.右肩枢.rotation.set(0.6 - Math.sin(t * 18) * 0.7, -0.25, 0.75);
      this.右肘枢.rotation.set(-0.9, 0, 0);
    } else if (是冲线) {
      // 冲线左手死抓车把单手压，右手（或双臂高举武器）猛力向上挥！
      this.左肩枢.rotation.set(0.15, 0.1, -0.42 + Math.sin(t * 16) * 0.28);
      this.左肘枢.rotation.set(-0.35 + Math.cos(t * 16) * 0.22, 0, 0);
      this.右肩枢.rotation.set(0.15, -0.1, 0.42 - Math.sin(t * 16) * 0.28);
      this.右肘枢.rotation.set(-0.35 - Math.cos(t * 16) * 0.22, 0, 0);
    } else if (是左攻) {
      // 右手死死拉住右把稳住摩托，左手先高举蓄力 -> 猛地水平横甩向左侧 (+X) 大幅度从前扫到后！
      this.求解握把手臂(-1, this.右肩枢, this.右肘枢, this.右手把挂点, 上臂, 前臂);
      const 扫弧Y = 攻出击 > 0 ? -(1.05 - 2.15 * 扫进) : 0.45 * 攻蓄力;
      const 侧甩Z = 0.36 * 攻蓄力 - 1.62 * 攻出击;
      this.左肩枢.rotation.set(-0.28 * 攻蓄力, 扫弧Y, 侧甩Z);
      this.左肘枢.rotation.set(-1.15 * 攻蓄力 - 0.05 * 攻出击, 0, 0);
    } else if (是右攻) {
      // 左手握把，右手高举蓄力 -> 猛地水平横甩向右侧 (-X) 大幅度从前扫到后！
      this.求解握把手臂(1, this.左肩枢, this.左肘枢, this.左手把挂点, 上臂, 前臂);
      const 扫弧Y = 攻出击 > 0 ? (1.05 - 2.15 * 扫进) : -0.45 * 攻蓄力;
      const 侧甩Z = -0.36 * 攻蓄力 + 1.62 * 攻出击;
      this.右肩枢.rotation.set(-0.28 * 攻蓄力, 扫弧Y, 侧甩Z);
      this.右肘枢.rotation.set(-1.15 * 攻蓄力 - 0.05 * 攻出击, 0, 0);
    } else {
      this.求解握把手臂(1, this.左肩枢, this.左肘枢, this.左手把挂点, 上臂, 前臂);
      this.求解握把手臂(-1, this.右肩枢, this.右肘枢, this.右手把挂点, 上臂, 前臂);
    }

    // -----------------------------------------
    // 世界空间向后拖尾动态残影（同步翘头/先拐车头/压弯/骑手俯冲）
    // -----------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.车体总枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速 = !环境 || 速度 < 8 ? 11.5 : 3.8;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速 * dt);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.mesh.scale.copy(g.车体缩放);
        g.影翘头枢.rotation.x = -g.翘头角;
        g.影车头转向枢.rotation.y = g.车头角;
        g.影骑手枢.position.copy(g.骑手位置);
        g.影骑手枢.rotation.copy(g.骑手旋转);
        g.影上身枢.rotation.copy(g.上身旋转);
        g.mesh.visible = true;
        const 显透 = 渐隐 * g.初始透明度;
        g.主材.opacity = 显透;
        g.副材.opacity = 显透 * 1.12;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = 有氨气加速 && !是急刹 && !是打晕 && !是撞车;
    const 采样间隔 = (是大喷 || 是双喷) ? 0.024 : 0.032;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.车体总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.22);
        this.车体总枢.getWorldQuaternion(可用.世界四元数);
        可用.车体缩放.copy(this.车体总枢.scale);
        可用.后移方向.copy(_临时向量2);
        可用.翘头角 = 翘头角;
        可用.车头角 = 车头角;
        可用.骑手位置.copy(this.骑手根组.position);
        可用.骑手旋转.copy(this.骑手根组.rotation);
        可用.上身旋转.copy(this.上身枢.rotation);

        this.残影闪烁步++;
        if (规.红蓝警灯残影) {
          const 红先 = (this.残影闪烁步 & 1) === 0;
          可用.主材.color.setHex(红先 ? 规.残影冲刺色 : 规.残影主色);
          可用.副材.color.setHex(红先 ? 规.残影主色 : 规.残影冲刺色);
        } else {
          可用.主材.color.setHex(是大喷 ? 规.残影冲刺色 : 是双喷 ? 0xf59e0b : 规.残影主色);
          可用.副材.color.setHex(是大喷 ? 0xfef08a : 规.残影副色);
        }

        可用.初始透明度 = 0.44;
        可用.存活时间 = 0;
        可用.寿命 = 0.25;
      }
    }

    this.更新专属细节({
      时间: t,
      增量: dt,
      速度: 跑动速度,
      车头角,
      车身歪角,
      翘头角,
      摆X,
      摆Z,
      正在跑,
      加速中,
      是大喷,
      是双喷,
      是急刹,
      是打晕,
      是撞车,
      是冲线,
      是起步,
      是飞天,
      是攻击,
      攻向,
      攻相01,
      攻蓄力,
      攻出击,
      是复位,
      复相,
      重创,
    });
  }
}

export class 袋鼠单王模型 extends 电驴骑手模型 {
  private 把挂塑料袋枢: THREE.Group = new THREE.Group();
  private 左手锤袋枢: THREE.Group = new THREE.Group();
  private 右手锤袋枢: THREE.Group = new THREE.Group();
  private 左袋鼠耳: THREE.Group = new THREE.Group();
  private 右袋鼠耳: THREE.Group = new THREE.Group();
  private 催单小旗枢: THREE.Group = new THREE.Group();
  private 袋鼠尾段: THREE.Group[] = [];

  constructor() {
    super('kangaroo', '袋鼠单王', '');
    this.构建();
  }

  protected 获取电驴规格(): 电驴规格 {
    return {
      基础尺度: 1.02,
      后轮半径: 0.27,
      前轮半径: 0.26,
      轮宽: 0.14,
      后轴Z: -0.68,
      前轴Z: 0.72,
      前叉倾角: 0.26,
      把立高: 0.58,
      车把半宽: 0.36,
      把高: 0.62,
      座高: 0.80,
      座Z: -0.12,
      踏板高: 0.32,
      踏板Z: 0.34,
      上臂长: 0.41,
      前臂长: 0.41,
      大腿长: 0.34,
      小腿长: 0.38,
      攻轨迹主色: 0xfacc15,
      攻轨迹副色: 0xf97316,
      残影主色: 0xfacc15,
      残影冲刺色: 0xff7a00,
      残影副色: 0x38bdf8,
      红蓝警灯残影: false,
      漂移键前缀: 'kangaroo',
      轨色: [0.12, 0.12, 0.13],
      烟色: [0.92, 0.88, 0.76],
    };
  }

  protected 构建车身与骑手外观(
    规: 电驴规格,
    k: number,
    材库: { 轮胎材: THREE.Material; 亮银材: THREE.Material; 哑黑材: THREE.Material }
  ) {
    const 外卖黄材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.30, metalness: 0.16 });
    const 袋鼠毛材 = new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.85, metalness: 0.04 });
    const 袋鼠肚材 = new THREE.MeshStandardMaterial({ color: 0xf2d3a2, roughness: 0.82, metalness: 0.02 });
    const 反光荧光材 = new THREE.MeshStandardMaterial({
      color: 0xeaf7b2,
      emissive: 0xa3e635,
      emissiveIntensity: 0.4,
      roughness: 0.26,
      metalness: 0.55,
    });
    const 豆豆眼材 = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.16, metalness: 0.14 });
    const 高光白材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.1 });
    const 大白牙材 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.05 });
    const 护目玻材 = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.2,
    });
    const 大灯白材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 3.0 });
    const 尾灯红材 = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1e2d, emissiveIntensity: 2.6 });
    const 箱贴花材 = new THREE.MeshStandardMaterial({ map: 获取外卖箱贴花纹理(), roughness: 0.42, metalness: 0.08 });
    const 黄车牌材 = new THREE.MeshStandardMaterial({ map: 获取车牌贴花纹理('#facc15', '#18181b', '外卖狂飙'), roughness: 0.35 });
    const 手机屏材 = new THREE.MeshStandardMaterial({
      map: 获取外卖导航手机纹理(),
      emissiveMap: 获取外卖导航手机纹理(),
      emissive: 0xffffff,
      emissiveIntensity: 0.78,
      roughness: 0.2,
    });
    const 塑料袋材 = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.62,
      roughness: 0.24,
      metalness: 0.06,
    });
    const 塑料折边材 = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.85,
      roughness: 0.28,
    });
    const 汤盒白材 = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45, metalness: 0.04 });
    const 红油汤材 = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.30, metalness: 0.05 });
    const 奶茶橙材 = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.08 });
    const 绿茶瓶材 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.32, metalness: 0.08 });

    // 小电驴车身底盘、电池仓、防滑胶垫与黄黑侧裙
    const 底踏板 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.10 * k, 0.94 * k), 材库.哑黑材);
    底踏板.position.set(0, 0.28 * k, 0.12 * k);
    底踏板.castShadow = true;
    this.车身骨架组.add(底踏板);

    const 电池腹箱 = new THREE.Mesh(new THREE.BoxGeometry(0.36 * k, 0.12 * k, 0.56 * k), 材库.轮胎材);
    电池腹箱.position.set(0, 0.20 * k, 0.08 * k);
    this.车身骨架组.add(电池腹箱);

    for (let i = -2; i <= 2; i++) {
      const 防滑肋 = new THREE.Mesh(new THREE.BoxGeometry(0.38 * k, 0.015 * k, 0.03 * k), 材库.轮胎材);
      防滑肋.position.set(0, 0.336 * k, (0.20 + i * 0.11) * k);
      this.车身骨架组.add(防滑肋);
    }

    const 座下壳 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * k, 0.38 * k, 0.76 * k), 外卖黄材);
    座下壳.position.set(0, 0.52 * k, -0.34 * k);
    座下壳.castShadow = true;
    this.车身骨架组.add(座下壳);

    for (const sx of [-1, 1]) {
      const 侧边反光块 = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.06 * k, 0.52 * k), 反光荧光材);
      侧边反光块.position.set(sx * 0.215 * k, 0.50 * k, -0.34 * k);
      this.车身骨架组.add(侧边反光块);
    }

    const 黑坐垫 = new THREE.Mesh(new THREE.BoxGeometry(0.36 * k, 0.12 * k, 0.54 * k), 材库.轮胎材);
    黑坐垫.position.set(0, 0.74 * k, -0.22 * k);
    黑坐垫.castShadow = true;
    this.车身骨架组.add(黑坐垫);

    const 坐垫明线 = new THREE.Mesh(new THREE.BoxGeometry(0.37 * k, 0.025 * k, 0.44 * k), 外卖黄材);
    坐垫明线.position.set(0, 0.71 * k, -0.22 * k);
    this.车身骨架组.add(坐垫明线);

    const 后挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.30 * k, 0.18 * k, 12, 1, false, -0.4, 2.2), 材库.哑黑材);
    后挡泥板.rotation.z = Math.PI / 2;
    后挡泥板.position.set(0, 0.28 * k, 规.后轴Z * k);
    this.车身骨架组.add(后挡泥板);

    const 黄牌照 = new THREE.Mesh(new THREE.BoxGeometry(0.22 * k, 0.11 * k, 0.02 * k), 黄车牌材);
    黄牌照.position.set(0, 0.39 * k, -0.94 * k);
    黄牌照.rotation.x = 0.22;
    this.车身骨架组.add(黄牌照);

    const 尾灯 = new THREE.Mesh(new THREE.BoxGeometry(0.22 * k, 0.08 * k, 0.06 * k), 尾灯红材);
    尾灯.position.set(0, 0.52 * k, -0.78 * k);
    this.车身骨架组.add(尾灯);

    // 超大号后置黄色外卖保温大箱（印纯中文：袋鼠单王 + 盖缝边条 + 双卡扣 + 顶上弹力绑带 + 侧袋水瓶 + 催单弹簧小黄旗）
    const 外卖箱 = new THREE.Mesh(new THREE.BoxGeometry(0.60 * k, 0.50 * k, 0.54 * k), [
      外卖黄材,
      外卖黄材,
      外卖黄材,
      外卖黄材,
      箱贴花材,
      箱贴花材,
    ]);
    外卖箱.position.set(0, 0.96 * k, -0.68 * k);
    外卖箱.castShadow = true;
    this.车身骨架组.add(外卖箱);

    const 箱盖黑沿 = new THREE.Mesh(new THREE.BoxGeometry(0.62 * k, 0.045 * k, 0.56 * k), 材库.哑黑材);
    箱盖黑沿.position.set(0, 1.12 * k, -0.68 * k);
    this.车身骨架组.add(箱盖黑沿);

    for (const sx of [-1, 1]) {
      const 侧牌 = new THREE.Mesh(new THREE.PlaneGeometry(0.48 * k, 0.42 * k), 箱贴花材);
      侧牌.rotation.y = sx * (Math.PI / 2);
      侧牌.position.set(sx * 0.305 * k, 0.96 * k, -0.68 * k);
      this.车身骨架组.add(侧牌);

      const 箱卡扣 = new THREE.Mesh(new THREE.BoxGeometry(0.05 * k, 0.08 * k, 0.04 * k), 材库.哑黑材);
      箱卡扣.position.set(sx * 0.16 * k, 1.10 * k, -0.965 * k);
      this.车身骨架组.add(箱卡扣);

      const 顶绑带 = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.025 * k, 0.57 * k), 材库.轮胎材);
      顶绑带.position.set(sx * 0.13 * k, 1.22 * k, -0.68 * k);
      顶绑带.rotation.y = sx * 0.25;
      this.车身骨架组.add(顶绑带);
    }

    // 催单弹簧小黄旗：插在保温箱顶上，大喷时往后弯成一张飞扬小旗
    this.催单小旗枢 = new THREE.Group();
    this.催单小旗枢.position.set(0.20 * k, 1.21 * k, -0.86 * k);
    this.车身骨架组.add(this.催单小旗枢);
    const 旗杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.016 * k, 0.48 * k, 8), 材库.亮银材);
    旗杆.position.y = 0.24 * k;
    const 三角旗 = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.16 * k, 0.24 * k), 奶茶橙材);
    三角旗.position.set(0, 0.39 * k, -0.12 * k);
    this.催单小旗枢.add(旗杆, 三角旗);

    // 保温箱右侧网兜插着的大水瓶
    const 网兜 = new THREE.Mesh(new THREE.CylinderGeometry(0.058 * k, 0.052 * k, 0.14 * k, 10), 材库.哑黑材);
    网兜.position.set(-0.35 * k, 0.88 * k, -0.62 * k);
    this.车身骨架组.add(网兜);
    const 矿泉绿瓶 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.22 * k, 10), 绿茶瓶材);
    矿泉绿瓶.position.set(-0.35 * k, 0.94 * k, -0.62 * k);
    this.车身骨架组.add(矿泉绿瓶);

    // 排气管带防烫护板与尾气喷口
    const 排气管 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.056 * k, 0.44 * k, 10), 材库.哑黑材);
    排气管.rotation.x = Math.PI / 2 - 0.12;
    排气管.position.set(-0.22 * k, 0.30 * k, -0.74 * k);
    this.车身骨架组.add(排气管);
    const 防烫银板 = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.07 * k, 0.26 * k), 材库.亮银材);
    防烫银板.position.set(-0.275 * k, 0.30 * k, -0.73 * k);
    防烫银板.rotation.x = -0.12;
    this.车身骨架组.add(防烫银板);
    const 喷口挂点 = new THREE.Object3D();
    喷口挂点.position.set(-0.22 * k, 0.33 * k, -0.98 * k);
    this.车身骨架组.add(喷口挂点);
    this.尾气挂点组 = [喷口挂点];

    // 前挡泥板 + 车头前脸围板 + 大灯银框 + 内侧杂物袋兜 + 车把外卖导航手机支架
    const 前挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * k, 0.28 * k, 0.16 * k, 12, 1, false, -0.6, 2.2), 外卖黄材);
    前挡泥板.rotation.z = Math.PI / 2;
    this.前叉减震组.add(前挡泥板);

    const 前脸壳 = new THREE.Mesh(new THREE.BoxGeometry(0.38 * k, 0.48 * k, 0.24 * k), 外卖黄材);
    前脸壳.position.set(0, 0.56 * k, 0.08 * k);
    前脸壳.castShadow = true;
    this.车头转向枢.add(前脸壳);

    const 前脸反光牌 = new THREE.Mesh(new THREE.BoxGeometry(0.26 * k, 0.10 * k, 0.03 * k), 材库.哑黑材);
    前脸反光牌.position.set(0, 0.42 * k, 0.20 * k);
    this.车头转向枢.add(前脸反光牌);

    const 内储物兜 = new THREE.Mesh(new THREE.BoxGeometry(0.30 * k, 0.16 * k, 0.08 * k), 材库.哑黑材);
    内储物兜.position.set(0, 0.54 * k, -0.05 * k);
    this.车头转向枢.add(内储物兜);

    const 大灯银圈 = new THREE.Mesh(new THREE.TorusGeometry(0.106 * k, 0.018 * k, 8, 16), 材库.亮银材);
    大灯银圈.position.set(0, 0.64 * k, 0.21 * k);
    this.车头转向枢.add(大灯银圈);

    const 圆大灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * k, 0.10 * k, 0.08 * k, 14), 大灯白材);
    圆大灯.rotation.x = Math.PI / 2;
    圆大灯.position.set(0, 0.64 * k, 0.20 * k);
    this.车头转向枢.add(圆大灯);

    // 车把中央的手机导航支架（显示绿黄配送地图）
    const 把高Y = (规.把立高 * 0.45 + 规.把高 * 0.72) * k;
    const 手机夹 = new THREE.Mesh(new THREE.BoxGeometry(0.095 * k, 0.165 * k, 0.022 * k), 材库.哑黑材);
    手机夹.position.set(-0.08 * k, 把高Y + 0.10 * k, 0.03 * k);
    手机夹.rotation.x = 0.45;
    手机夹.rotation.y = 0.22;
    this.车头转向枢.add(手机夹);
    const 手机屏 = new THREE.Mesh(new THREE.PlaneGeometry(0.082 * k, 0.148 * k), 手机屏材);
    手机屏.position.set(0, 0, -0.013 * k);
    手机屏.rotation.y = Math.PI;
    手机夹.add(手机屏);

    // 左车把金属挂袋钩
    const 挂袋铁钩 = new THREE.Mesh(new THREE.TorusGeometry(0.032 * k, 0.009 * k, 6, 12, Math.PI * 1.4), 材库.亮银材);
    挂袋铁钩.position.set((规.车把半宽 - 0.02) * k, 把高Y - 0.015 * k, -0.01 * k);
    挂袋铁钩.rotation.y = Math.PI / 2;
    this.车头转向枢.add(挂袋铁钩);

    // 构建货真价实的四方形外卖塑料袋（棱角方体底角 + 四棱梯形收口领 + 双耳扁拎手带 + 热敏白小票 + 方餐盒与奶茶）
    const 造四方外卖袋 = (尺寸: number, 甩绳倍 = 1.0): THREE.Group => {
      const 袋 = new THREE.Group();
      const 绳高 = 0.15 * 甩绳倍;

      // 扁平双侧塑料提手带（甩锤攻击时会顺着力道拉长变成流星锤长绳）
      for (const sz of [-1, 1]) {
        const 提手带 = new THREE.Mesh(new THREE.BoxGeometry(0.032 * 尺寸, 绳高 * 尺寸, 0.014 * 尺寸), 塑料折边材);
        提手带.position.set(0, -绳高 * 0.5 * 尺寸, sz * 0.055 * 尺寸);
        袋.add(提手带);
      }
      const 提手顶环 = new THREE.Mesh(new THREE.BoxGeometry(0.042 * 尺寸, 0.024 * 尺寸, 0.13 * 尺寸), 塑料折边材);
      提手顶环.position.set(0, -0.012 * 尺寸, 0);
      袋.add(提手顶环);

      const 颈部Y = -绳高 * 尺寸;
      // 束口小四方抓皱颈环
      const 扎口方领 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * 尺寸, 0.195 * 尺寸, 0.075 * 尺寸, 4), 塑料袋材);
      扎口方领.rotation.y = Math.PI / 4;
      扎口方领.position.set(0, 颈部Y - 0.03 * 尺寸, 0);
      袋.add(扎口方领);

      // 飘出来的热敏纸外卖小票
      const 外卖小票 = new THREE.Mesh(new THREE.BoxGeometry(0.062 * 尺寸, 0.135 * 尺寸, 0.008 * 尺寸), 高光白材);
      外卖小票.position.set(0.115 * 尺寸, 颈部Y - 0.12 * 尺寸, 0.125 * 尺寸);
      外卖小票.rotation.set(0.18, 0.24, -0.28);
      袋.add(外卖小票);

      // 四方形塑料方袋主体（平底、棱角分明、四面竖直微折角）
      const 袋体高 = 0.27 * 尺寸;
      const 袋中Y = 颈部Y - 0.065 * 尺寸 - 袋体高 * 0.5;
      const 四方袋壳 = new THREE.Mesh(new THREE.BoxGeometry(0.30 * 尺寸, 袋体高, 0.25 * 尺寸), 塑料袋材);
      四方袋壳.position.set(0, 袋中Y, 0);
      四方袋壳.castShadow = true;
      袋.add(四方袋壳);

      // 方底压边折角底座（凸显四方形撑开装满盒饭的方袋轮廓）
      const 方底折边 = new THREE.Mesh(new THREE.BoxGeometry(0.32 * 尺寸, 0.036 * 尺寸, 0.27 * 尺寸), 塑料折边材);
      方底折边.position.set(0, 袋中Y - 袋体高 * 0.5 + 0.015 * 尺寸, 0);
      袋.add(方底折边);

      // 四条棱角竖边折痕（让半透明四方体轮廓在各角度都犀利分明）
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const 棱折线 = new THREE.Mesh(new THREE.BoxGeometry(0.016 * 尺寸, 袋体高 * 0.98, 0.016 * 尺寸), 塑料折边材);
          棱折线.position.set(sx * 0.146 * 尺寸, 袋中Y, sz * 0.121 * 尺寸);
          袋.add(棱折线);
        }
      }

      // 袋面明黄色配送招牌腰带贴条
      const 黄腰带标 = new THREE.Mesh(new THREE.BoxGeometry(0.304 * 尺寸, 0.056 * 尺寸, 0.254 * 尺寸), 外卖黄材);
      黄腰带标.position.set(0, 袋中Y + 0.01 * 尺寸, 0);
      袋.add(黄腰带标);

      // 袋内清晰透出来的四方外卖餐盒 + 辣油红汤盒 + 吸管奶茶
      const 底层方饭盒 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * 尺寸, 0.095 * 尺寸, 0.19 * 尺寸), 汤盒白材);
      底层方饭盒.position.set(-0.01 * 尺寸, 袋中Y - 0.072 * 尺寸, 0);
      const 上层红汤盒 = new THREE.Mesh(new THREE.BoxGeometry(0.21 * 尺寸, 0.075 * 尺寸, 0.16 * 尺寸), 红油汤材);
      上层红汤盒.position.set(-0.02 * 尺寸, 袋中Y + 0.02 * 尺寸, -0.015 * 尺寸);
      const 饮杯 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * 尺寸, 0.035 * 尺寸, 0.145 * 尺寸, 10), 奶茶橙材);
      饮杯.position.set(0.078 * 尺寸, 袋中Y + 0.03 * 尺寸, 0.052 * 尺寸);
      const 吸管 = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * 尺寸, 0.008 * 尺寸, 0.11 * 尺寸, 6), 外卖黄材);
      吸管.position.set(0.084 * 尺寸, 袋中Y + 0.13 * 尺寸, 0.055 * 尺寸);
      吸管.rotation.z = -0.22;

      袋.add(底层方饭盒, 上层红汤盒, 饮杯, 吸管);
      return 袋;
    };

    // 左把手挂着的四方塑料袋（+X 侧）
    this.把挂塑料袋枢 = new THREE.Group();
    this.把挂塑料袋枢.position.set((规.车把半宽 - 0.02) * k, 把高Y, -0.01 * k);
    this.把挂塑料袋枢.add(造四方外卖袋(k * 1.08, 1.0));
    this.车头转向枢.add(this.把挂塑料袋枢);

    // 左/右出招甩飞锤人用的长绳巨型四方外卖袋（沿手掌+Y延伸甩出去！）
    this.左手锤袋枢 = 造四方外卖袋(k * 1.56, 2.35);
    this.左手锤袋枢.rotation.z = Math.PI;
    this.左手锤袋枢.visible = false;
    this.左手掌.add(this.左手锤袋枢);

    this.右手锤袋枢 = 造四方外卖袋(k * 1.56, 2.35);
    this.右手锤袋枢.rotation.z = Math.PI;
    this.右手锤袋枢.visible = false;
    this.右手掌.add(this.右手锤袋枢);

    // 袋鼠躯体、外卖黄工服、立领拉链、荧光反光条、小腰包与带肚皮纹的超弹大尾巴
    const 臀 = new THREE.Mesh(new THREE.SphereGeometry(0.20 * k, 12, 10), 袋鼠毛材);
    臀.scale.set(1.05, 0.9, 1.0);
    this.骑手根组.add(臀);

    const 衣服身 = new THREE.Mesh(new THREE.CapsuleGeometry(0.18 * k, 0.28 * k, 6, 12), 外卖黄材);
    衣服身.position.set(0, 0.26 * k, 0);
    衣服身.castShadow = true;
    this.上身枢.add(衣服身);

    const 衣服下摆环 = new THREE.Mesh(new THREE.CylinderGeometry(0.188 * k, 0.195 * k, 0.07 * k, 12), 材库.哑黑材);
    衣服下摆环.position.set(0, 0.09 * k, 0);
    this.上身枢.add(衣服下摆环);

    const 立领 = new THREE.Mesh(new THREE.CylinderGeometry(0.135 * k, 0.145 * k, 0.08 * k, 12, 1, true), 材库.哑黑材);
    立领.position.set(0, 0.49 * k, 0);
    this.上身枢.add(立领);

    const 前拉链条 = new THREE.Mesh(new THREE.BoxGeometry(0.024 * k, 0.36 * k, 0.02 * k), 材库.亮银材);
    前拉链条.position.set(0, 0.28 * k, 0.175 * k);
    this.上身枢.add(前拉链条);

    const 荧光胸条 = new THREE.Mesh(new THREE.CylinderGeometry(0.188 * k, 0.188 * k, 0.052 * k, 14), 反光荧光材);
    荧光胸条.position.set(0, 0.21 * k, 0);
    this.上身枢.add(荧光胸条);

    const 荧光背竖条 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.26 * k, 0.02 * k), 反光荧光材);
    荧光背竖条.position.set(0, 0.30 * k, -0.176 * k);
    this.上身枢.add(荧光背竖条);

    const 黑护肩 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * k, 0.11 * k, 0.30 * k), 材库.哑黑材);
    黑护肩.position.set(0, 0.40 * k, 0);
    this.上身枢.add(黑护肩);

    const 胸袋徽 = new THREE.Mesh(new THREE.BoxGeometry(0.15 * k, 0.10 * k, 0.04 * k), 材库.哑黑材);
    胸袋徽.position.set(0.08 * k, 0.32 * k, 0.17 * k);
    this.上身枢.add(胸袋徽);

    // 快递小腰包（斜挂在右腰间）
    const 小腰包 = new THREE.Mesh(new THREE.BoxGeometry(0.15 * k, 0.095 * k, 0.09 * k), 材库.轮胎材);
    小腰包.position.set(-0.14 * k, 0.12 * k, 0.16 * k);
    小腰包.rotation.y = -0.5;
    this.上身枢.add(小腰包);

    // 夸张超长袋鼠大尾巴（带浅色肚皮腹纹，氨气翘头时像火箭尾翼般直直往后伸长！）
    this.袋鼠尾段 = [];
    let 尾父: THREE.Object3D = this.骑手根组;
    for (let i = 0; i < 4; i++) {
      const 节 = new THREE.Group();
      节.position.set(0, i === 0 ? 0.02 * k : 0, i === 0 ? -0.18 * k : -0.22 * k);
      尾父.add(节);
      const 尾块 = new THREE.Mesh(new THREE.CapsuleGeometry((0.094 - i * 0.017) * k, 0.20 * k, 5, 8), 袋鼠毛材);
      尾块.rotation.x = Math.PI / 2;
      尾块.position.set(0, 0, -0.10 * k);
      const 尾底纹 = new THREE.Mesh(new THREE.CapsuleGeometry((0.060 - i * 0.011) * k, 0.18 * k, 4, 8), 袋鼠肚材);
      尾底纹.rotation.x = Math.PI / 2;
      尾底纹.position.set(0, -0.028 * k, -0.10 * k);
      节.add(尾块, 尾底纹);
      this.袋鼠尾段.push(节);
      尾父 = 节;
    }

    // 夸张喜感袋鼠脑袋：大长嘴筒 + 两颗暴突白大门牙 + 急促八字粗眉 + 亮豆豆眼 + 亮黄头盔 + 超大一对长耳朵
    const 头球 = new THREE.Mesh(new THREE.SphereGeometry(0.19 * k, 14, 12), 袋鼠毛材);
    头球.position.set(0, 0.16 * k, 0.01 * k);
    头球.castShadow = true;
    this.头部枢.add(头球);

    const 长嘴筒 = new THREE.Mesh(new THREE.CapsuleGeometry(0.092 * k, 0.14 * k, 6, 10), 袋鼠肚材);
    长嘴筒.rotation.x = Math.PI / 2 + 0.18;
    长嘴筒.position.set(0, 0.105 * k, 0.18 * k);
    this.头部枢.add(长嘴筒);

    const 黑鼻头 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 8, 8), 豆豆眼材);
    黑鼻头.scale.set(1.25, 0.85, 0.9);
    黑鼻头.position.set(0, 0.132 * k, 0.295 * k);
    this.头部枢.add(黑鼻头);

    const 笑嘴角 = new THREE.Mesh(new THREE.TorusGeometry(0.052 * k, 0.009 * k, 6, 10, Math.PI * 0.72), 豆豆眼材);
    笑嘴角.rotation.set(0.3, 0, Math.PI * 1.14);
    笑嘴角.position.set(0, 0.080 * k, 0.24 * k);
    this.头部枢.add(笑嘴角);

    // 标志性喜剧白大门牙两颗
    for (const sx of [-1, 1]) {
      const 大门牙 = new THREE.Mesh(new THREE.BoxGeometry(0.026 * k, 0.036 * k, 0.018 * k), 大白牙材);
      大门牙.position.set(sx * 0.016 * k, 0.058 * k, 0.255 * k);
      大门牙.rotation.x = 0.15;
      this.头部枢.add(大门牙);

      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.037 * k, 10, 8), 豆豆眼材);
      豆眼.position.set(sx * 0.076 * k, 0.184 * k, 0.172 * k);
      this.头部枢.add(豆眼);

      const 眼高光 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * k, 6, 6), 高光白材);
      眼高光.position.set(sx * 0.086 * k, 0.198 * k, 0.200 * k);
      this.头部枢.add(眼高光);

      // 怕超时扣钱的紧锁八字急切粗眉
      const 急眉毛 = new THREE.Mesh(new THREE.BoxGeometry(0.068 * k, 0.018 * k, 0.022 * k), 材库.轮胎材);
      急眉毛.position.set(sx * 0.076 * k, 0.228 * k, 0.185 * k);
      急眉毛.rotation.z = sx * 0.36;
      this.头部枢.add(急眉毛);

      const 颊窝 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 8, 8), 袋鼠肚材);
      颊窝.scale.set(1.15, 0.85, 0.72);
      颊窝.position.set(sx * 0.095 * k, 0.105 * k, 0.16 * k);
      this.头部枢.add(颊窝);
    }

    const 黄色头盔 = new THREE.Mesh(new THREE.SphereGeometry(0.222 * k, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), 外卖黄材);
    黄色头盔.position.set(0, 0.18 * k, 0);
    黄色头盔.rotation.x = -0.15;
    黄色头盔.castShadow = true;
    this.头部枢.add(黄色头盔);

    const 盔顶银带 = new THREE.Mesh(new THREE.CylinderGeometry(0.226 * k, 0.226 * k, 0.036 * k, 16, 1, false, -0.35, Math.PI * 0.9), 反光荧光材);
    盔顶银带.rotation.z = Math.PI / 2;
    盔顶银带.rotation.y = Math.PI / 2;
    盔顶银带.position.set(0, 0.185 * k, 0);
    this.头部枢.add(盔顶银带);

    const 透明面罩 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.228 * k, 0.228 * k, 0.095 * k, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      护目玻材
    );
    透明面罩.position.set(0, 0.195 * k, 0.01 * k);
    透明面罩.rotation.x = -0.24;
    this.头部枢.add(透明面罩);

    const 头盔黑檐 = new THREE.Mesh(new THREE.BoxGeometry(0.29 * k, 0.032 * k, 0.15 * k), 材库.哑黑材);
    头盔黑檐.position.set(0, 0.21 * k, 0.195 * k);
    头盔黑檐.rotation.x = 0.24;
    this.头部枢.add(头盔黑檐);

    // 超夸张超大一对袋鼠长耳朵穿过头盔两侧，加黑圈耳孔护边
    const 造耳 = (sx: number, 耳组: THREE.Group) => {
      const 耳洞护圈 = new THREE.Mesh(new THREE.TorusGeometry(0.062 * k, 0.013 * k, 6, 12), 材库.哑黑材);
      耳洞护圈.rotation.x = Math.PI / 2;
      耳洞护圈.rotation.y = sx * 0.22;
      耳洞护圈.position.set(sx * 0.125 * k, 0.35 * k, -0.02 * k);
      this.头部枢.add(耳洞护圈);

      耳组.position.set(sx * 0.12 * k, 0.335 * k, -0.02 * k);
      耳组.rotation.z = -sx * 0.20;
      this.头部枢.add(耳组);
      const 外耳 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * k, 0.36 * k, 5, 8), 袋鼠毛材);
      外耳.position.y = 0.19 * k;
      const 内耳 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * k, 0.28 * k, 4, 8), 袋鼠肚材);
      内耳.position.set(0, 0.18 * k, 0.026 * k);
      耳组.add(外耳, 内耳);
    };
    this.左袋鼠耳 = new THREE.Group();
    this.右袋鼠耳 = new THREE.Group();
    造耳(1, this.左袋鼠耳);
    造耳(-1, this.右袋鼠耳);

    // 袋鼠双臂、半指骑行手套、双腿护膝
    const 装单臂 = (肩: THREE.Group, 肘: THREE.Group, 手: THREE.Group) => {
      const 上臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * k, 规.上臂长 * 0.85 * k, 5, 8), 外卖黄材);
      上臂柱.position.y = 规.上臂长 * 0.5 * k;
      肩.add(上臂柱);
      const 臂反光环 = new THREE.Mesh(new THREE.CylinderGeometry(0.058 * k, 0.058 * k, 0.04 * k, 10), 反光荧光材);
      臂反光环.position.y = 规.上臂长 * 0.76 * k;
      肩.add(臂反光环);
      const 前臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.044 * k, 规.前臂长 * 0.85 * k, 5, 8), 袋鼠毛材);
      前臂柱.position.y = 规.前臂长 * 0.5 * k;
      肘.add(前臂柱);
      const 半指手套 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.050 * k, 0.065 * k, 8), 材库.哑黑材);
      手.add(半指手套);
      const 爪掌 = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 8, 8), 袋鼠肚材);
      爪掌.position.y = 0.028 * k;
      手.add(爪掌);
    };
    装单臂(this.左肩枢, this.左肘枢, this.左手掌);
    装单臂(this.右肩枢, this.右肘枢, this.右手掌);

    const 装单腿 = (腿: THREE.Group, 膝: THREE.Group) => {
      const 大腿肉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * k, 规.大腿长 * 0.82 * k, 5, 8), 材库.哑黑材);
      大腿肉.rotation.x = Math.PI / 2;
      大腿肉.position.z = 规.大腿长 * 0.5 * k;
      腿.add(大腿肉);
      const 护膝甲 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 8, 8), 材库.轮胎材);
      护膝甲.position.set(0, 0, 规.大腿长 * 0.94 * k);
      腿.add(护膝甲);
      const 小腿肉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * k, 规.小腿长 * 0.82 * k, 5, 8), 袋鼠毛材);
      小腿肉.position.y = -规.小腿长 * 0.5 * k;
      膝.add(小腿肉);
      const 大脚板 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.06 * k, 0.20 * k), 材库.轮胎材);
      大脚板.position.set(0, -规.小腿长 * k, 0.05 * k);
      膝.add(大脚板);
    };
    装单腿(this.左大腿枢, this.左小腿枢);
    装单腿(this.右大腿枢, this.右小腿枢);
  }

  protected 更新专属细节(态: {
    时间: number;
    摆X: number;
    摆Z: number;
    加速中: boolean;
    是大喷: boolean;
    是双喷: boolean;
    是冲线: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻出击: number;
    重创: { 激活: boolean; 震波: number };
  }) {
    const t = 态.时间;
    const 出手拿袋 = 态.是攻击 && 态.攻相01 > 0.03 && 态.攻相01 < 0.97;

    // 平时四方形塑料外卖袋挂在左手把(+X)晃荡；出招捣乱时瞬间拎飞起来甩成长绳流星锤！
    this.把挂塑料袋枢.visible = !出手拿袋 && !态.是冲线;
    this.把挂塑料袋枢.rotation.set(态.摆X, 0, 态.摆Z);

    this.左手锤袋枢.visible = (出手拿袋 && 态.攻向 > 0) || 态.是冲线;
    this.右手锤袋枢.visible = 出手拿袋 && 态.攻向 < 0;
    const 袋胀 = 态.是冲线 ? 1.12 : 1.05 + 态.攻出击 * 0.72;
    this.左手锤袋枢.rotation.z = 态.是冲线 ? 0.12 : Math.PI;
    this.右手锤袋枢.rotation.z = Math.PI;
    this.左手锤袋枢.scale.set(袋胀, 1.0 + 态.攻出击 * 0.45, 袋胀);
    this.右手锤袋枢.scale.set(袋胀, 1.0 + 态.攻出击 * 0.45, 袋胀);

    // 袋鼠大耳朵：大喷翘头时像双飞机机翼般直直往后吹平！
    const 耳背倾 = 态.是大喷 ? -1.18 : 态.是双喷 ? -0.88 : 态.加速中 ? -0.58 : -0.14;
    const 耳抖 = 态.是冲线 ? Math.sin(t * 20) * 0.30 : Math.sin(t * 11) * 0.07;
    this.左袋鼠耳.rotation.set(耳背倾 + 耳抖, 0, -0.22 + (态.重创.激活 ? 态.重创.震波 * 0.45 : 0));
    this.右袋鼠耳.rotation.set(耳背倾 - 耳抖, 0, 0.22 - (态.重创.激活 ? 态.重创.震波 * 0.45 : 0));

    // 保温箱上催单小黄旗随狂风后弯狂抖
    this.催单小旗枢.rotation.set(态.是大喷 ? -0.78 : 态.加速中 ? -0.48 : -0.14, Math.sin(t * 22) * 0.24, Math.cos(t * 17) * 0.14);

    // 袋鼠长尾巴：氨气狂飙时拉直撑平
    for (let i = 0; i < this.袋鼠尾段.length; i++) {
      const 尾 = this.袋鼠尾段[i];
      const 垂 = 态.是大喷 ? -0.06 : 0.16;
      尾.rotation.set(垂 + (态.是冲线 ? Math.sin(t * 18 + i) * 0.24 : 0), Math.sin(t * 8 - i * 0.6) * (态.加速中 ? 0.24 : 0.16), 0);
    }
  }
}

export abstract class 警用骑手基类模型 extends 电驴骑手模型 {
  private 红警灯头材: THREE.MeshStandardMaterial | null = null;
  private 蓝警灯头材: THREE.MeshStandardMaterial | null = null;
  private 红警灯柱材: THREE.MeshStandardMaterial | null = null;
  private 蓝警灯柱材: THREE.MeshStandardMaterial | null = null;
  private 白爆闪材: THREE.MeshStandardMaterial | null = null;
  private 红灯旋转芯: THREE.Group = new THREE.Group();
  private 蓝灯旋转芯: THREE.Group = new THREE.Group();
  private 红光晕球: THREE.Mesh | null = null;
  private 蓝光晕球: THREE.Mesh | null = null;
  private 腰间挂棍: THREE.Group = new THREE.Group();
  private 左警棍: THREE.Group = new THREE.Group();
  private 右警棍: THREE.Group = new THREE.Group();
  private 大啤酒肚: THREE.Mesh | null = null;
  private 嘴叼警哨: THREE.Group = new THREE.Group();
  protected 左动物耳: THREE.Object3D | null = null;
  protected 右动物耳: THREE.Object3D | null = null;

  protected abstract 获取警官配色(): {
    漂移键前缀: string;
    车牌文字: string;
    体毛色: number;
    肢体毛色: number;
    嘴兜色: number;
    眉色: number;
    耳内色: number;
    带黑眼圈: boolean;
  };

  protected 获取电驴规格(): 电驴规格 {
    const 配色 = this.获取警官配色();
    return {
      // 比袋鼠单王大一号的警用重装小电驴
      基础尺度: 1.24,
      后轮半径: 0.28,
      前轮半径: 0.27,
      轮宽: 0.16,
      后轴Z: -0.72,
      前轴Z: 0.76,
      前叉倾角: 0.26,
      把立高: 0.60,
      车把半宽: 0.39,
      把高: 0.64,
      座高: 0.82,
      座Z: -0.14,
      踏板高: 0.33,
      踏板Z: 0.36,
      上臂长: 0.42,
      前臂长: 0.42,
      大腿长: 0.34,
      小腿长: 0.38,
      攻轨迹主色: 0x3b82f6,
      攻轨迹副色: 0xff1e38,
      残影主色: 0x2589ff,
      残影冲刺色: 0xff2845,
      残影副色: 0xff2845,
      红蓝警灯残影: true,
      漂移键前缀: 配色.漂移键前缀,
      轨色: [0.10, 0.11, 0.14],
      烟色: [0.84, 0.90, 0.98],
    };
  }

  protected 构建车身与骑手外观(
    规: 电驴规格,
    k: number,
    材库: { 轮胎材: THREE.Material; 亮银材: THREE.Material; 哑黑材: THREE.Material }
  ) {
    const 配色 = this.获取警官配色();
    const 警白材 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.15 });
    const 警蓝材 = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.34, metalness: 0.24 });
    const 反光黄材 = new THREE.MeshStandardMaterial({
      color: 0xeaf7b2,
      emissive: 0xa3e635,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.5,
    });
    const 金星材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.85 });
    const 体毛材 = new THREE.MeshStandardMaterial({ color: 配色.体毛色, roughness: 0.88, metalness: 0.02 });
    const 肢体毛材 = new THREE.MeshStandardMaterial({ color: 配色.肢体毛色, roughness: 0.80, metalness: 0.04 });
    const 嘴兜材 = new THREE.MeshStandardMaterial({ color: 配色.嘴兜色, roughness: 0.86, metalness: 0.02 });
    const 浓眉材 = new THREE.MeshStandardMaterial({ color: 配色.眉色, roughness: 0.78, metalness: 0.04 });
    const 耳内材 = new THREE.MeshStandardMaterial({ color: 配色.耳内色, roughness: 0.86, metalness: 0.02 });
    const 黑鼻材 = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.68, metalness: 0.06 });
    const 腮红粉材 = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.82, metalness: 0.02 });
    const 豆豆眼材 = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.14, metalness: 0.15 });
    const 高光白材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.1 });
    const 挡风玻材 = new THREE.MeshStandardMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.2,
    });
    const 大灯白材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 3.2 });
    const 尾灯红材 = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1e2d, emissiveIntensity: 2.6 });
    const 警箱贴花材 = new THREE.MeshStandardMaterial({ map: 获取警用箱贴花纹理(), roughness: 0.38, metalness: 0.1 });
    const 蓝车牌材 = new THREE.MeshStandardMaterial({ map: 获取车牌贴花纹理('#1e3a8a', '#f8fafc', 配色.车牌文字), roughness: 0.32 });

    // 红蓝警用闪烁材质（高发光度 + 辉光晕球 + 透明灯罩与内部反光旋转芯）
    this.红警灯头材 = new THREE.MeshStandardMaterial({ color: 0xff1e38, emissive: 0xff112b, emissiveIntensity: 4.6, roughness: 0.15 });
    this.蓝警灯头材 = new THREE.MeshStandardMaterial({ color: 0x1d7bff, emissive: 0x0066ff, emissiveIntensity: 4.6, roughness: 0.15 });
    this.红警灯柱材 = new THREE.MeshStandardMaterial({
      color: 0xff2845,
      emissive: 0xff112b,
      emissiveIntensity: 5.2,
      transparent: true,
      opacity: 0.86,
      roughness: 0.10,
    });
    this.蓝警灯柱材 = new THREE.MeshStandardMaterial({
      color: 0x2589ff,
      emissive: 0x0066ff,
      emissiveIntensity: 5.2,
      transparent: true,
      opacity: 0.86,
      roughness: 0.10,
    });
    this.白爆闪材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 3.5, roughness: 0.12 });

    const 红晕材 = new THREE.MeshBasicMaterial({
      color: 0xff2845,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const 蓝晕材 = new THREE.MeshBasicMaterial({
      color: 0x2589ff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    // 警用重装小电驴底盘 + 电池舱 + 胶垫 + 防撞保险护杠
    const 宽底盘 = new THREE.Mesh(new THREE.BoxGeometry(0.50 * k, 0.12 * k, 1.02 * k), 材库.哑黑材);
    宽底盘.position.set(0, 0.29 * k, 0.12 * k);
    宽底盘.castShadow = true;
    this.车身骨架组.add(宽底盘);

    const 电池腹箱 = new THREE.Mesh(new THREE.BoxGeometry(0.40 * k, 0.13 * k, 0.62 * k), 材库.轮胎材);
    电池腹箱.position.set(0, 0.20 * k, 0.08 * k);
    this.车身骨架组.add(电池腹箱);

    for (let i = -2; i <= 2; i++) {
      const 踩踏纹 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * k, 0.016 * k, 0.032 * k), 材库.轮胎材);
      踩踏纹.position.set(0, 0.358 * k, (0.20 + i * 0.11) * k);
      this.车身骨架组.add(踩踏纹);
    }

    const 后白车壳 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.40 * k, 0.80 * k), 警白材);
    后白车壳.position.set(0, 0.54 * k, -0.34 * k);
    后白车壳.castShadow = true;
    this.车身骨架组.add(后白车壳);

    // 侧面警蓝反光条纹 + 后银色防撞护杠
    for (const sx of [-1, 1]) {
      const 蓝条 = new THREE.Mesh(new THREE.BoxGeometry(0.025 * k, 0.11 * k, 0.72 * k), 警蓝材);
      蓝条.position.set(sx * 0.24 * k, 0.56 * k, -0.34 * k);
      this.车身骨架组.add(蓝条);

      const 黄警示条 = new THREE.Mesh(new THREE.BoxGeometry(0.028 * k, 0.038 * k, 0.64 * k), 反光黄材);
      黄警示条.position.set(sx * 0.242 * k, 0.47 * k, -0.34 * k);
      this.车身骨架组.add(黄警示条);

      const 侧护杠 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.018 * k, 0.56 * k, 8), 材库.亮银材);
      侧护杠.rotation.x = Math.PI / 2;
      侧护杠.position.set(sx * 0.41 * k, 0.44 * k, -0.58 * k);
      this.车身骨架组.add(侧护杠);
    }

    const 警用厚坐垫 = new THREE.Mesh(new THREE.BoxGeometry(0.40 * k, 0.13 * k, 0.58 * k), 材库.轮胎材);
    警用厚坐垫.position.set(0, 0.77 * k, -0.22 * k);
    警用厚坐垫.castShadow = true;
    this.车身骨架组.add(警用厚坐垫);

    const 后挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * k, 0.32 * k, 0.20 * k, 12, 1, false, -0.4, 2.2), 材库.哑黑材);
    后挡泥板.rotation.z = Math.PI / 2;
    后挡泥板.position.set(0, 0.29 * k, 规.后轴Z * k);
    this.车身骨架组.add(后挡泥板);

    const 蓝牌照 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.11 * k, 0.02 * k), 蓝车牌材);
    蓝牌照.position.set(0, 0.41 * k, -0.98 * k);
    蓝牌照.rotation.x = 0.22;
    this.车身骨架组.add(蓝牌照);

    const 尾红刹车灯 = new THREE.Mesh(new THREE.BoxGeometry(0.22 * k, 0.08 * k, 0.06 * k), 尾灯红材);
    尾红刹车灯.position.set(0, 0.54 * k, -0.78 * k);
    this.车身骨架组.add(尾红刹车灯);

    // 两侧警用边箱（银扣锁 + 蓝顶盖 + 侧向警示灯）+ 后尾箱（顶置镀铬行李架）
    for (const sx of [-1, 1]) {
      const 边箱 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * k, 0.30 * k, 0.48 * k), 警白材);
      边箱.position.set(sx * 0.31 * k, 0.52 * k, -0.64 * k);
      边箱.castShadow = true;
      const 边箱盖蓝 = new THREE.Mesh(new THREE.BoxGeometry(0.17 * k, 0.08 * k, 0.49 * k), 警蓝材);
      边箱盖蓝.position.set(sx * 0.31 * k, 0.65 * k, -0.64 * k);
      const 银锁扣 = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.06 * k, 0.08 * k), 材库.亮银材);
      银锁扣.position.set(sx * 0.395 * k, 0.58 * k, -0.64 * k);
      const 边箱闪灯 = new THREE.Mesh(
        new THREE.BoxGeometry(0.06 * k, 0.065 * k, 0.04 * k),
        sx > 0 ? this.红警灯头材 : this.蓝警灯头材
      );
      边箱闪灯.position.set(sx * 0.31 * k, 0.55 * k, -0.89 * k);
      this.车身骨架组.add(边箱, 边箱盖蓝, 银锁扣, 边箱闪灯);
    }

    const 警用尾箱 = new THREE.Mesh(new THREE.BoxGeometry(0.48 * k, 0.38 * k, 0.42 * k), 警箱贴花材);
    警用尾箱.position.set(0, 0.96 * k, -0.74 * k);
    警用尾箱.castShadow = true;
    this.车身骨架组.add(警用尾箱);

    const 尾箱银护栏 = new THREE.Mesh(new THREE.BoxGeometry(0.44 * k, 0.04 * k, 0.38 * k), 材库.亮银材);
    尾箱银护栏.position.set(0, 1.17 * k, -0.74 * k);
    this.车身骨架组.add(尾箱银护栏);

    // 高耸尾部警灯立杆 + 大喇叭警笛 + 多模组红白蓝旋转爆闪灯阵
    const 警灯立杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.032 * k, 0.58 * k, 10), 材库.亮银材);
    警灯立杆.position.set(0, 1.32 * k, -0.84 * k);
    this.车身骨架组.add(警灯立杆);

    const 警笛喇叭 = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * k, 0.040 * k, 0.16 * k, 10), 材库.哑黑材);
    警笛喇叭.rotation.x = Math.PI / 2;
    警笛喇叭.position.set(0, 1.36 * k, -0.76 * k);
    this.车身骨架组.add(警笛喇叭);

    const 灯座横梁 = new THREE.Mesh(new THREE.BoxGeometry(0.48 * k, 0.055 * k, 0.12 * k), 材库.哑黑材);
    灯座横梁.position.set(0, 1.58 * k, -0.84 * k);
    this.车身骨架组.add(灯座横梁);

    const 中白闪条 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.095 * k, 0.10 * k), this.白爆闪材);
    中白闪条.position.set(0, 1.65 * k, -0.84 * k);
    this.车身骨架组.add(中白闪条);

    const 左红柱灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * k, 0.078 * k, 0.17 * k, 12), this.红警灯柱材);
    左红柱灯.position.set(0.15 * k, 1.67 * k, -0.84 * k);
    this.车身骨架组.add(左红柱灯);

    const 右蓝柱灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * k, 0.078 * k, 0.17 * k, 12), this.蓝警灯柱材);
    右蓝柱灯.position.set(-0.15 * k, 1.67 * k, -0.84 * k);
    this.车身骨架组.add(右蓝柱灯);

    this.红灯旋转芯 = new THREE.Group();
    this.红灯旋转芯.position.copy(左红柱灯.position);
    this.红灯旋转芯.add(new THREE.Mesh(new THREE.BoxGeometry(0.08 * k, 0.11 * k, 0.025 * k), 材库.亮银材));
    this.车身骨架组.add(this.红灯旋转芯);

    this.蓝灯旋转芯 = new THREE.Group();
    this.蓝灯旋转芯.position.copy(右蓝柱灯.position);
    this.蓝灯旋转芯.add(new THREE.Mesh(new THREE.BoxGeometry(0.08 * k, 0.11 * k, 0.025 * k), 材库.亮银材));
    this.车身骨架组.add(this.蓝灯旋转芯);

    this.红光晕球 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 12, 10), 红晕材);
    this.红光晕球.position.copy(左红柱灯.position);
    this.车身骨架组.add(this.红光晕球);

    this.蓝光晕球 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 12, 10), 蓝晕材);
    this.蓝光晕球.position.copy(右蓝柱灯.position);
    this.车身骨架组.add(this.蓝光晕球);

    // 双出镀铬排气管 + 打孔防烫银罩 + 尾气挂点
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 管 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k, 0.058 * k, 0.48 * k, 10), 材库.亮银材);
      管.rotation.x = Math.PI / 2 - 0.10;
      管.position.set(sx * 0.25 * k, 0.30 * k, -0.78 * k);
      this.车身骨架组.add(管);
      const 防烫罩 = new THREE.Mesh(new THREE.BoxGeometry(0.024 * k, 0.075 * k, 0.28 * k), 材库.哑黑材);
      防烫罩.position.set(sx * 0.305 * k, 0.31 * k, -0.77 * k);
      防烫罩.rotation.x = -0.10;
      this.车身骨架组.add(防烫罩);
      const 挂 = new THREE.Object3D();
      挂.position.set(sx * 0.25 * k, 0.33 * k, -1.06 * k);
      this.车身骨架组.add(挂);
      this.尾气挂点组.push(挂);
    }

    // 车头：前镀铬粗防撞护杠 + 双辅射灯 + 警用大包围护腿板 + 镶边高挡风玻璃 + 对讲电台手柄 + 车头左红右蓝爆闪灯
    const 前挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.30 * k, 0.18 * k, 12, 1, false, -0.6, 2.2), 警白材);
    前挡泥板.rotation.z = Math.PI / 2;
    this.前叉减震组.add(前挡泥板);

    const 车头大包围 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.52 * k, 0.28 * k), 警白材);
    车头大包围.position.set(0, 0.56 * k, 0.09 * k);
    车头大包围.castShadow = true;
    this.车头转向枢.add(车头大包围);

    const 车头蓝条 = new THREE.Mesh(new THREE.BoxGeometry(0.47 * k, 0.12 * k, 0.29 * k), 警蓝材);
    车头蓝条.position.set(0, 0.48 * k, 0.09 * k);
    this.车头转向枢.add(车头蓝条);

    const 车头金盾章 = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * k, 0.050 * k, 0.025 * k, 6), 金星材);
    车头金盾章.rotation.x = Math.PI / 2;
    车头金盾章.position.set(0, 0.50 * k, 0.24 * k);
    this.车头转向枢.add(车头金盾章);

    const 前横护杠 = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * k, 0.025 * k, 0.62 * k, 8), 材库.亮银材);
    前横护杠.rotation.z = Math.PI / 2;
    前横护杠.position.set(0, 0.42 * k, 0.29 * k);
    this.车头转向枢.add(前横护杠);

    const 透明挡风 = new THREE.Mesh(new THREE.BoxGeometry(0.40 * k, 0.36 * k, 0.03 * k), 挡风玻材);
    透明挡风.position.set(0, 0.96 * k, 0.12 * k);
    透明挡风.rotation.x = -0.32;
    this.车头转向枢.add(透明挡风);

    const 风挡黑框顶 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * k, 0.03 * k, 0.042 * k), 材库.哑黑材);
    风挡黑框顶.position.set(0, 1.13 * k, 0.065 * k);
    风挡黑框顶.rotation.x = -0.32;
    this.车头转向枢.add(风挡黑框顶);

    for (const sx of [-1, 1]) {
      const 前大灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.06 * k, 12), 大灯白材);
      前大灯.rotation.x = Math.PI / 2;
      前大灯.position.set(sx * 0.11 * k, 0.64 * k, 0.23 * k);
      this.车头转向枢.add(前大灯);

      const 护腿翼板 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.44 * k, 0.18 * k), 警白材);
      护腿翼板.position.set(sx * 0.26 * k, 0.50 * k, 0.02 * k);
      护腿翼板.rotation.y = sx * 0.28;
      this.车头转向枢.add(护腿翼板);

      const 副射灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k, 0.046 * k, 0.055 * k, 10), 大灯白材);
      副射灯.rotation.x = Math.PI / 2;
      副射灯.position.set(sx * 0.22 * k, 0.46 * k, 0.29 * k);
      this.车头转向枢.add(副射灯);

      const 风挡撑杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.24 * k, 6), 材库.亮银材);
      风挡撑杆.position.set(sx * 0.14 * k, 0.84 * k, 0.06 * k);
      风挡撑杆.rotation.x = -0.32;
      this.车头转向枢.add(风挡撑杆);
    }

    const 电台话筒 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.095 * k, 0.036 * k), 材库.哑黑材);
    电台话筒.position.set(0.11 * k, 0.68 * k, -0.05 * k);
    电台话筒.rotation.x = -0.3;
    this.车头转向枢.add(电台话筒);

    const 车头左红灯 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * k, 0.10 * k, 0.11 * k), this.红警灯头材);
    车头左红灯.position.set(0.24 * k, 0.72 * k, 0.12 * k);
    this.车头转向枢.add(车头左红灯);

    const 车头右蓝灯 = new THREE.Mesh(new THREE.BoxGeometry(0.12 * k, 0.10 * k, 0.11 * k), this.蓝警灯头材);
    车头右蓝灯.position.set(-0.24 * k, 0.72 * k, 0.12 * k);
    this.车头转向枢.add(车头右蓝灯);

    // 搞笑圆胖警官：超大啤酒肚紧绷在腰带上面 + 深蓝紧身警服 + 反光背带 + 宽金扣腰带 + 对讲机
    const 臀 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * k, 12, 10), 肢体毛材);
    臀.scale.set(1.22, 0.88, 1.05);
    this.骑手根组.add(臀);

    const 圆尾 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 8, 8), 肢体毛材);
    圆尾.position.set(0, 0.06 * k, -0.24 * k);
    this.骑手根组.add(圆尾);

    const 警服胸 = new THREE.Mesh(new THREE.CapsuleGeometry(0.22 * k, 0.25 * k, 6, 12), 警蓝材);
    警服胸.scale.set(1.14, 1.0, 0.98);
    警服胸.position.set(0, 0.25 * k, 0);
    警服胸.castShadow = true;
    this.上身枢.add(警服胸);

    this.大啤酒肚 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 12, 10), 警蓝材);
    this.大啤酒肚.scale.set(1.06, 0.86, 1.04);
    this.大啤酒肚.position.set(0, 0.19 * k, 0.10 * k);
    this.上身枢.add(this.大啤酒肚);

    const 白衬领 = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * k, 0.145 * k, 0.065 * k, 12), 警白材);
    白衬领.position.set(0, 0.49 * k, 0.01 * k);
    this.上身枢.add(白衬领);

    const 荧光肩斜带 = new THREE.Mesh(new THREE.BoxGeometry(0.068 * k, 0.46 * k, 0.42 * k), 反光黄材);
    荧光肩斜带.position.set(0.04 * k, 0.27 * k, 0.02 * k);
    荧光肩斜带.rotation.z = -0.38;
    this.上身枢.add(荧光肩斜带);

    const 荧光腰带纹 = new THREE.Mesh(new THREE.CylinderGeometry(0.23 * k, 0.23 * k, 0.04 * k, 14), 反光黄材);
    荧光腰带纹.scale.set(1.12, 1.0, 1.06);
    荧光腰带纹.position.set(0, 0.17 * k, 0.02 * k);
    this.上身枢.add(荧光腰带纹);

    for (const sx of [-1, 1]) {
      const 肩章片 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.03 * k, 0.065 * k), 警蓝材);
      肩章片.position.set(sx * 0.17 * k, 0.47 * k, 0);
      肩章片.rotation.z = -sx * 0.22;
      this.上身枢.add(肩章片);

      const 肩章金星 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.018 * k, 0.015 * k, 5), 金星材);
      肩章金星.position.set(sx * 0.18 * k, 0.488 * k, 0);
      this.上身枢.add(肩章金星);
    }

    const 肩上对讲机 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.105 * k, 0.045 * k), 材库.哑黑材);
    肩上对讲机.position.set(0.21 * k, 0.41 * k, 0.12 * k);
    this.上身枢.add(肩上对讲机);
    const 对讲天线 = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * k, 0.007 * k, 0.16 * k, 6), 材库.哑黑材);
    对讲天线.position.set(0.015 * k, 0.12 * k, 0);
    肩上对讲机.add(对讲天线);

    const 黑腰带 = new THREE.Mesh(new THREE.CylinderGeometry(0.235 * k, 0.235 * k, 0.062 * k, 14), 材库.哑黑材);
    黑腰带.scale.set(1.08, 1.0, 1.08);
    黑腰带.position.set(0, 0.10 * k, 0.02 * k);
    this.上身枢.add(黑腰带);

    const 金警扣 = new THREE.Mesh(new THREE.BoxGeometry(0.10 * k, 0.072 * k, 0.045 * k), 金星材);
    金警扣.position.set(0, 0.10 * k, 0.26 * k);
    this.上身枢.add(金警扣);

    const 手铐包 = new THREE.Mesh(new THREE.BoxGeometry(0.095 * k, 0.085 * k, 0.06 * k), 材库.轮胎材);
    手铐包.position.set(-0.23 * k, 0.10 * k, 0.08 * k);
    this.上身枢.add(手铐包);

    const 胸警章 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.038 * k, 0.03 * k, 6), 金星材);
    胸警章.rotation.x = Math.PI / 2;
    胸警章.position.set(0.12 * k, 0.34 * k, 0.215 * k);
    this.上身枢.add(胸警章);

    // 胖嘟嘟宽脸大动物头 + 倒八字浓眉 + 豆豆眼 + 斜叼亮银警哨 + 腮红 + 白蓝警盔
    const 大头 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 16, 14), 体毛材);
    大头.scale.set(1.16, 0.94, 1.02);
    大头.position.set(0, 0.17 * k, 0);
    大头.castShadow = true;
    this.头部枢.add(大头);

    const 嘴兜 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * k, 10, 8), 嘴兜材);
    嘴兜.scale.set(1.28, 0.86, 0.92);
    嘴兜.position.set(0, 0.115 * k, 0.182 * k);
    this.头部枢.add(嘴兜);

    const 黑鼻 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 8, 8), 黑鼻材);
    黑鼻.scale.set(1.28, 0.82, 0.85);
    黑鼻.position.set(0, 0.135 * k, 0.244 * k);
    this.头部枢.add(黑鼻);

    const 笑嘴 = new THREE.Mesh(new THREE.TorusGeometry(0.038 * k, 0.008 * k, 6, 10, Math.PI * 0.7), 豆豆眼材);
    笑嘴.rotation.set(0.25, 0, Math.PI * 1.15);
    笑嘴.position.set(0, 0.098 * k, 0.228 * k);
    this.头部枢.add(笑嘴);

    this.嘴叼警哨 = new THREE.Group();
    this.嘴叼警哨.position.set(0.025 * k, 0.095 * k, 0.255 * k);
    this.嘴叼警哨.rotation.set(0.15, -0.35, -0.18);
    const 哨管 = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * k, 0.015 * k, 0.068 * k, 8), 材库.亮银材);
    哨管.rotation.x = Math.PI / 2;
    哨管.position.z = 0.02 * k;
    const 哨鼓 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * k, 8, 8), 材库.亮银材);
    哨鼓.position.set(0, -0.005 * k, 0.042 * k);
    this.嘴叼警哨.add(哨管, 哨鼓);
    this.头部枢.add(this.嘴叼警哨);

    for (const sx of [-1, 1]) {
      if (配色.带黑眼圈) {
        const 黑眼圈 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 10, 8), 黑鼻材);
        黑眼圈.scale.set(1.08, 1.28, 0.42);
        黑眼圈.rotation.z = sx * 0.26;
        黑眼圈.position.set(sx * 0.084 * k, 0.19 * k, 0.195 * k);
        this.头部枢.add(黑眼圈);
      }

      const 粗浓眉 = new THREE.Mesh(new THREE.BoxGeometry(0.084 * k, 0.024 * k, 0.024 * k), 浓眉材);
      粗浓眉.position.set(sx * 0.084 * k, 0.258 * k, 0.215 * k);
      粗浓眉.rotation.z = sx * 0.34;
      this.头部枢.add(粗浓眉);

      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 8, 8), 豆豆眼材);
      豆眼.position.set(sx * 0.084 * k, 0.192 * k, 0.218 * k);
      this.头部枢.add(豆眼);

      const 眼高光 = new THREE.Mesh(new THREE.SphereGeometry(0.010 * k, 6, 6), 高光白材);
      眼高光.position.set(sx * 0.092 * k, 0.203 * k, 0.236 * k);
      this.头部枢.add(眼高光);

      const 粉腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.040 * k, 8, 8), 腮红粉材);
      粉腮红.scale.set(1.25, 0.72, 0.5);
      粉腮红.position.set(sx * 0.148 * k, 0.130 * k, 0.172 * k);
      this.头部枢.add(粉腮红);
    }

    const 警盔 = new THREE.Mesh(new THREE.SphereGeometry(0.240 * k, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), 警白材);
    警盔.scale.set(1.08, 1.0, 1.0);
    警盔.position.set(0, 0.19 * k, 0);
    警盔.rotation.x = -0.10;
    警盔.castShadow = true;
    this.头部枢.add(警盔);

    const 警盔蓝围带 = new THREE.Mesh(new THREE.CylinderGeometry(0.244 * k, 0.244 * k, 0.038 * k, 16, 1, true), 警蓝材);
    警盔蓝围带.scale.set(1.08, 1.0, 1.0);
    警盔蓝围带.position.set(0, 0.215 * k, 0);
    警盔蓝围带.rotation.x = -0.10;
    this.头部枢.add(警盔蓝围带);

    const 警盔透明镜 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.248 * k, 0.248 * k, 0.088 * k, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      挡风玻材
    );
    警盔透明镜.scale.set(1.08, 1.0, 1.0);
    警盔透明镜.position.set(0, 0.205 * k, 0.01 * k);
    警盔透明镜.rotation.x = -0.22;
    this.头部枢.add(警盔透明镜);

    const 警盔帽檐 = new THREE.Mesh(new THREE.BoxGeometry(0.30 * k, 0.028 * k, 0.14 * k), 警蓝材);
    警盔帽檐.position.set(0, 0.24 * k, 0.20 * k);
    警盔帽檐.rotation.x = 0.22;
    this.头部枢.add(警盔帽檐);

    const 帽徽金盾 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.038 * k, 0.03 * k, 6), 金星材);
    帽徽金盾.rotation.x = Math.PI / 2;
    帽徽金盾.position.set(0, 0.31 * k, 0.21 * k);
    this.头部枢.add(帽徽金盾);

    const 造耳 = (sx: number) => {
      const 耳组 = new THREE.Group();
      耳组.position.set(sx * 0.18 * k, 0.37 * k, -0.01 * k);
      const 外耳 = new THREE.Mesh(new THREE.SphereGeometry(0.074 * k, 10, 8), 肢体毛材);
      外耳.scale.set(1.0, 1.0, 0.65);
      耳组.add(外耳);
      if (!配色.带黑眼圈) {
        const 内耳 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 8, 6), 耳内材);
        内耳.scale.set(1.0, 1.0, 0.45);
        内耳.position.set(0, 0, 0.030 * k);
        耳组.add(内耳);
      }
      this.头部枢.add(耳组);
      return 耳组;
    };
    this.左动物耳 = 造耳(1);
    this.右动物耳 = 造耳(-1);

    // 警服双臂 + 带红蓝爆闪灯头的可伸缩大警棍
    const 装警臂 = (肩: THREE.Group, 肘: THREE.Group, 手: THREE.Group) => {
      const 上臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.060 * k, 规.上臂长 * 0.85 * k, 5, 8), 警蓝材);
      上臂柱.position.y = 规.上臂长 * 0.5 * k;
      肩.add(上臂柱);
      const 前臂柱 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * k, 规.前臂长 * 0.85 * k, 5, 8), 警蓝材);
      前臂柱.position.y = 规.前臂长 * 0.5 * k;
      肘.add(前臂柱);
      const 白袖口 = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * k, 0.056 * k, 0.055 * k, 8), 警白材);
      白袖口.position.y = -0.02 * k;
      手.add(白袖口);
      const 白手套 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * k, 8, 8), 警白材);
      白手套.position.y = 0.02 * k;
      手.add(白手套);
    };
    装警臂(this.左肩枢, this.左肘枢, this.左手掌);
    装警臂(this.右肩枢, this.右肘枢, this.右手掌);

    const 造警棍 = (缩放 = 1): THREE.Group => {
      const 棍组 = new THREE.Group();
      const 棍身 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k * 缩放, 0.036 * k * 缩放, 0.72 * k * 缩放, 10), 材库.哑黑材);
      棍身.position.y = 0.32 * k * 缩放;
      棍身.castShadow = true;
      const 银头箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k * 缩放, 0.040 * k * 缩放, 0.10 * k * 缩放, 10), 材库.亮银材);
      银头箍.position.y = 0.62 * k * 缩放;
      const 棍头红灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k * 缩放, 0.046 * k * 缩放, 0.065 * k * 缩放, 10), this.红警灯头材!);
      棍头红灯.position.y = 0.70 * k * 缩放;
      const 棍头蓝灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k * 缩放, 0.046 * k * 缩放, 0.065 * k * 缩放, 10), this.蓝警灯头材!);
      棍头蓝灯.position.y = 0.76 * k * 缩放;
      const 丁字横柄 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k * 缩放, 0.022 * k * 缩放, 0.18 * k * 缩放, 8), 材库.哑黑材);
      丁字横柄.rotation.z = Math.PI / 2;
      丁字横柄.position.set(0.06 * k * 缩放, 0.10 * k * 缩放, 0);
      棍组.add(棍身, 银头箍, 棍头红灯, 棍头蓝灯, 丁字横柄);
      return 棍组;
    };

    const 腰棍套环 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k, 0.046 * k, 0.08 * k, 10), 材库.轮胎材);
    腰棍套环.position.set(0.24 * k, 0.10 * k, 0.02 * k);
    this.上身枢.add(腰棍套环);

    this.腰间挂棍 = 造警棍(0.56);
    this.腰间挂棍.position.set(0.24 * k, 0.12 * k, 0.02 * k);
    this.腰间挂棍.rotation.set(-2.6, 0, -0.25);
    this.上身枢.add(this.腰间挂棍);

    this.左警棍 = 造警棍();
    this.左警棍.visible = false;
    this.左手掌.add(this.左警棍);

    this.右警棍 = 造警棍();
    this.右警棍.visible = false;
    this.右手掌.add(this.右警棍);

    const 装警腿 = (腿: THREE.Group, 膝: THREE.Group) => {
      const 大腿肉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.082 * k, 规.大腿长 * 0.76 * k, 5, 8), 肢体毛材);
      大腿肉.rotation.x = Math.PI / 2;
      大腿肉.position.z = 规.大腿长 * 0.48 * k;
      腿.add(大腿肉);
      const 护膝壳 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 8, 8), 材库.哑黑材);
      护膝壳.position.set(0, 0, 规.大腿长 * 0.90 * k);
      腿.add(护膝壳);
      const 小腿肉 = new THREE.Mesh(new THREE.CapsuleGeometry(0.064 * k, 规.小腿长 * 0.76 * k, 5, 8), 肢体毛材);
      小腿肉.position.y = -规.小腿长 * 0.48 * k;
      膝.add(小腿肉);
      const 黑警靴 = new THREE.Mesh(new THREE.BoxGeometry(0.13 * k, 0.075 * k, 0.21 * k), 材库.轮胎材);
      黑警靴.position.set(0, -规.小腿长 * k, 0.04 * k);
      膝.add(黑警靴);
      const 银靴扣 = new THREE.Mesh(new THREE.BoxGeometry(0.136 * k, 0.022 * k, 0.04 * k), 材库.亮银材);
      银靴扣.position.set(0, (-规.小腿长 + 0.03) * k, 0.03 * k);
      膝.add(银靴扣);
    };
    装警腿(this.左大腿枢, this.左小腿枢);
    装警腿(this.右大腿枢, this.右小腿枢);
  }

  protected 更新专属细节(态: {
    时间: number;
    加速中: boolean;
    是大喷: boolean;
    是双喷: boolean;
    是冲线: boolean;
    是起步: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻出击: number;
    重创: { 激活: boolean; 震波: number };
  }) {
    const t = 态.时间;

    const 闪频 = 态.是冲线 || 态.是大喷 || 态.是攻击 ? 36 : 态.加速中 ? 26 : 态.是起步 ? 20 : 14;
    const 闪拍 = Math.sin(t * 闪频);
    const 红亮 = 闪拍 >= 0;
    const 白爆 = Math.sin(t * 闪频 * 2) > 0.65;
    const 红强 = 红亮 ? 7.2 : 0.4;
    const 蓝强 = !红亮 ? 7.2 : 0.4;

    if (this.红警灯头材 && this.蓝警灯头材 && this.红警灯柱材 && this.蓝警灯柱材) {
      this.红警灯头材.emissiveIntensity = 红强;
      this.红警灯柱材.emissiveIntensity = 红强;
      this.蓝警灯头材.emissiveIntensity = 蓝强;
      this.蓝警灯柱材.emissiveIntensity = 蓝强;
    }
    if (this.白爆闪材) {
      this.白爆闪材.emissiveIntensity = 白爆 ? 6.4 : 0.6;
    }
    this.红灯旋转芯.rotation.y = t * 22;
    this.蓝灯旋转芯.rotation.y = -t * 22;

    if (this.红光晕球 && this.蓝光晕球) {
      this.红光晕球.visible = 红亮;
      this.蓝光晕球.visible = !红亮;
      const 晕尺 = 0.96 + Math.abs(闪拍) * 0.56;
      this.红光晕球.scale.setScalar(晕尺);
      this.蓝光晕球.scale.setScalar(晕尺);
    }

    const 出棍 = 态.是攻击 && 态.攻相01 > 0.03 && 态.攻相01 < 0.97;
    this.腰间挂棍.visible = !出棍 && !态.是冲线;
    this.左警棍.visible = (出棍 && 态.攻向 > 0) || 态.是冲线;
    this.右警棍.visible = 出棍 && 态.攻向 < 0;
    const 棍长倍 = 态.是冲线 ? 1.25 : 1.0 + 态.攻出击 * 2.15;
    const 棍粗倍 = 态.是冲线 ? 1.15 : 1.0 + 态.攻出击 * 0.42;
    this.左警棍.rotation.set(0, 0, 态.是冲线 ? 0.25 : 0);
    this.右警棍.rotation.set(0, 0, 0);
    this.左警棍.scale.set(棍粗倍, 棍长倍, 棍粗倍);
    this.右警棍.scale.set(棍粗倍, 棍长倍, 棍粗倍);

    if (this.大啤酒肚) {
      const 肚抖 = 态.是冲线 ? Math.sin(t * 16) * 0.08 : 态.加速中 ? Math.sin(t * 24) * 0.05 : Math.sin(t * 7) * 0.02;
      this.大啤酒肚.scale.set(1.06 - 肚抖 * 0.5, 0.86 + 肚抖, 1.04 + 肚抖);
    }
    this.嘴叼警哨.rotation.z = -0.18 + (态.加速中 || 态.是冲线 ? Math.sin(t * 32) * 0.22 : Math.sin(t * 8) * 0.05);

    if (this.左动物耳 && this.右动物耳 && 态.重创.激活) {
      this.左动物耳.position.y = (0.37 + 态.重创.震波 * 0.04) * 1.24;
      this.右动物耳.position.y = (0.37 - 态.重创.震波 * 0.04) * 1.24;
    }
  }
}

export class 熊猫警察模型 extends 警用骑手基类模型 {
  constructor() {
    super('panda', '熊猫警察', '');
    this.构建();
  }

  protected 获取警官配色() {
    return {
      漂移键前缀: 'panda',
      车牌文字: '警巡一号',
      体毛色: 0xfafaf9,
      肢体毛色: 0x111317,
      嘴兜色: 0xfafaf9,
      眉色: 0x111317,
      耳内色: 0x111317,
      带黑眼圈: true,
    };
  }
}

export class 狗熊警官模型 extends 警用骑手基类模型 {
  constructor() {
    super('bear', '狗熊警官', '');
    this.构建();
  }

  protected 获取警官配色() {
    return {
      漂移键前缀: 'bear',
      车牌文字: '警巡二号',
      体毛色: 0x734522,
      肢体毛色: 0x5c3418,
      嘴兜色: 0xd9b382,
      眉色: 0x331b0b,
      耳内色: 0xd9b382,
      带黑眼圈: false,
    };
  }
}

// ==========================================
// 二、模型注册工厂
// ==========================================
let 缓存磁铁吊车纹理套件: {
  警示漆纹: THREE.CanvasTexture;
  铁块纹: THREE.CanvasTexture;
} | null = null;

function 获取磁铁吊车纹理套件() {
  if (缓存磁铁吊车纹理套件) return 缓存磁铁吊车纹理套件;
  const 漆布 = document.createElement('canvas');
  漆布.width = 512;
  漆布.height = 512;
  const pc = 漆布.getContext('2d')!;
  pc.fillStyle = '#facc15';
  pc.fillRect(0, 0, 512, 512);
  // 工程玩具警示斜纹底边
  pc.save();
  pc.beginPath();
  pc.rect(0, 384, 512, 128);
  pc.clip();
  pc.fillStyle = '#18181b';
  for (let x = -256; x < 768; x += 64) {
    pc.beginPath();
    pc.moveTo(x, 384);
    pc.lineTo(x + 32, 384);
    pc.lineTo(x - 40, 512);
    pc.lineTo(x - 72, 512);
    pc.closePath();
    pc.fill();
  }
  pc.restore();
  // 侧面纯中文喷漆标识（绝无外文字符）
  pc.fillStyle = '#18181b';
  pc.fillRect(46, 130, 420, 124);
  pc.strokeStyle = '#fef08a';
  pc.lineWidth = 6;
  pc.strokeRect(52, 136, 408, 112);
  pc.fillStyle = '#facc15';
  pc.textAlign = 'center';
  pc.textBaseline = 'middle';
  pc.font = 'bold 64px "PingFang SC","Microsoft YaHei",sans-serif';
  pc.fillText('磁力永动', 256, 194);

  const 铁布 = document.createElement('canvas');
  铁布.width = 256;
  铁布.height = 256;
  const ic = 铁布.getContext('2d')!;
  ic.fillStyle = '#2d333d';
  ic.fillRect(0, 0, 256, 256);
  let seed = 731;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    ic.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
    ic.fillRect(x, y, 2 + rnd() * 4, 2 + rnd() * 3);
  }
  ic.strokeStyle = '#525b6a';
  ic.lineWidth = 8;
  ic.strokeRect(8, 8, 240, 240);
  ic.fillStyle = '#cbd5e1';
  ic.textAlign = 'center';
  ic.textBaseline = 'middle';
  ic.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
  ic.fillText('大铁块', 128, 128);

  const 警示漆纹 = new THREE.CanvasTexture(漆布);
  警示漆纹.colorSpace = THREE.SRGBColorSpace;
  const 铁块纹 = new THREE.CanvasTexture(铁布);
  铁块纹.colorSpace = THREE.SRGBColorSpace;
  缓存磁铁吊车纹理套件 = { 警示漆纹, 铁块纹 };
  return 缓存磁铁吊车纹理套件;
}

interface 磁铁残影槽 {
  mesh: THREE.Group;
  影车框组: THREE.Group;
  影吊臂组: THREE.Group;
  影磁铁组: THREE.Group;
  主材: THREE.MeshBasicMaterial;
  红材: THREE.MeshBasicMaterial;
  蓝材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  车体缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  翘头角: number;
  吊塔角: number;
  吊臂角: number;
  吊臂伸: number;
  磁铁位置: THREE.Vector3;
  磁铁旋转: THREE.Euler;
  磁铁缩放: THREE.Vector3;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

const _磁铁向量 = new THREE.Vector3();
const _磁铁向量2 = new THREE.Vector3();
const _磁铁模型四元数 = new THREE.Quaternion();
const _磁铁逆四元数 = new THREE.Quaternion();

export class 智慧磁铁模型 extends 基类模型 {
  private 车体总枢: THREE.Group = new THREE.Group();
  private 翘头枢组: THREE.Group = new THREE.Group();
  private 车架主组: THREE.Group = new THREE.Group();
  private 前左轮转向枢: THREE.Group = new THREE.Group();
  private 前右轮转向枢: THREE.Group = new THREE.Group();
  private 前左轮旋: THREE.Group = new THREE.Group();
  private 前右轮旋: THREE.Group = new THREE.Group();
  private 后左轮旋: THREE.Group = new THREE.Group();
  private 后右轮旋: THREE.Group = new THREE.Group();
  private 空方向盘枢: THREE.Group = new THREE.Group();
  private 大铁块枢: THREE.Group = new THREE.Group();
  private 铁块磁热材: THREE.MeshStandardMaterial | null = null;
  private 吊塔转台枢: THREE.Group = new THREE.Group();
  private 绞盘轮: THREE.Mesh | null = null;
  private 吊臂根枢: THREE.Group = new THREE.Group();
  private 吊臂伸缩枢: THREE.Group = new THREE.Group();
  private 吊绳摆枢: THREE.Group = new THREE.Group();
  private 吊绳网格: THREE.Mesh | null = null;
  private 磁铁本体枢: THREE.Group = new THREE.Group();
  private 磁铁左眼: THREE.Mesh | null = null;
  private 磁铁右眼: THREE.Mesh | null = null;
  private 磁铁左眉: THREE.Mesh | null = null;
  private 磁铁右眉: THREE.Mesh | null = null;
  private 磁铁左臂枢: THREE.Group = new THREE.Group();
  private 磁铁右臂枢: THREE.Group = new THREE.Group();
  private 磁力波纹组: { 网: THREE.Mesh; 材: THREE.MeshBasicMaterial }[] = [];

  private 惯性 = new 角色惯性器();
  private 磁铁先转弹簧 = new 二阶惯性弹簧();
  private 吊塔弹簧 = new 二阶惯性弹簧();
  private 吊臂仰弹簧 = new 二阶惯性弹簧();
  private 磁铁俯仰弹簧 = new 二阶惯性弹簧();
  private 车身歪弹簧 = new 二阶惯性弹簧();
  private 翘头弹簧 = new 二阶惯性弹簧();
  private 吊绳前摆弹簧 = new 二阶惯性弹簧();
  private 吊绳侧摆弹簧 = new 二阶惯性弹簧();

  private 冲线转角 = 0;
  private 轮转角 = 0;
  private 残影采样计时 = 0;
  private 残影闪烁步 = 0;
  private 残影队列: 磁铁残影槽[] = [];

  constructor() {
    super('magnet', '智慧磁铁', '');
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '磁铁大小', 名称: '磁铁大小', 类型: '数字', 最小值: 0.80, 最大值: 1.45, 步长: 0.05, 默认值: 1.05 },
      { 键: '吊臂长度', 名称: '吊臂长度', 类型: '数字', 最小值: 0.85, 最大值: 1.30, 步长: 0.05, 默认值: 1.0 },
      { 键: '铁块大小', 名称: '铁块大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
    const 臂倍 = Number(this.参数.吊臂长度) || 1.0;
    const 铁倍 = Number(this.参数.铁块大小) || 1.0;

    const 轮半径 = 0.29 * k;
    const 轮宽 = 0.21 * k;
    const 轮距半 = 0.56 * k;
    const 前轴Z = 0.60 * k;
    const 后轴Z = -0.66 * k;

    const { 警示漆纹, 铁块纹 } = 获取磁铁吊车纹理套件();
    const 吊车黄漆材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.34, metalness: 0.14 });
    const 警示条材 = new THREE.MeshStandardMaterial({ map: 警示漆纹, roughness: 0.42, metalness: 0.14 });
    const 车牌材 = new THREE.MeshStandardMaterial({
      map: 获取车牌贴花纹理('#facc15', '#18181b', '永动一号'),
      roughness: 0.35,
    });
    const 铁块材 = new THREE.MeshStandardMaterial({ map: 铁块纹, roughness: 0.58, metalness: 0.78 });
    const 哑黑胶材 = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.86, metalness: 0.08 });
    const 深灰底盘材 = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.52, metalness: 0.72 });
    const 亮银钢材 = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.26, metalness: 0.88 });
    const 空座垫材 = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82, metalness: 0.06 });
    const 玻璃材 = new THREE.MeshStandardMaterial({
      color: 0xbfe8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.1,
    });
    const 车灯材 = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const 磁红材 = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.26 });
    const 磁蓝材 = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.28, metalness: 0.26 });
    const 磁极钢材 = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.92 });
    const 豆豆眼材 = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.08, metalness: 0.1 });
    const 眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 粗眉材 = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
    const 粉腮材 = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.55 });
    const 白手套材 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.04 });
    this.冲线转角 = 0;

    this.铁块磁热材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.32,
      roughness: 0.2,
    });

    this.车体总枢 = new THREE.Group();
    this.翘头枢组 = new THREE.Group();
    this.翘头枢组.position.set(0, 轮半径, 后轴Z);
    this.车体总枢.add(this.翘头枢组);

    this.车架主组 = new THREE.Group();
    this.车架主组.position.set(0, -轮半径, -后轴Z);
    this.翘头枢组.add(this.车架主组);

    // 1. 四个橡胶玩具小车轮（前轮带转向枢，轮毂纯黄配银螺母）
    const 造玩具车轮 = () => {
      const 轮组 = new THREE.Group();
      const 胎 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径, 轮半径, 轮宽, 18), 哑黑胶材);
      胎.rotation.z = Math.PI / 2;
      胎.castShadow = true;
      轮组.add(胎);

      const 毂 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径 * 0.58, 轮半径 * 0.58, 轮宽 * 1.05, 14), 吊车黄漆材);
      毂.rotation.z = Math.PI / 2;
      轮组.add(毂);

      const 轴帽 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径 * 0.22, 轮半径 * 0.22, 轮宽 * 1.12, 8), 亮银钢材);
      轴帽.rotation.z = Math.PI / 2;
      轮组.add(轴帽);
      return 轮组;
    };

    this.前左轮转向枢 = new THREE.Group();
    this.前左轮转向枢.position.set(轮距半, 轮半径, 前轴Z);
    this.前左轮旋 = 造玩具车轮();
    this.前左轮转向枢.add(this.前左轮旋);
    this.车架主组.add(this.前左轮转向枢);

    this.前右轮转向枢 = new THREE.Group();
    this.前右轮转向枢.position.set(-轮距半, 轮半径, 前轴Z);
    this.前右轮旋 = 造玩具车轮();
    this.前右轮转向枢.add(this.前右轮旋);
    this.车架主组.add(this.前右轮转向枢);

    this.后左轮旋 = 造玩具车轮();
    this.后左轮旋.position.set(轮距半, 轮半径, 后轴Z);
    this.车架主组.add(this.后左轮旋);

    this.后右轮旋 = 造玩具车轮();
    this.后右轮旋.position.set(-轮距半, 轮半径, 后轴Z);
    this.车架主组.add(this.后右轮旋);

    // 车底前后桥横杆
    for (const az of [前轴Z, 后轴Z]) {
      const 车轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.055 * k, 轮距半 * 2.02, 10), 深灰底盘材);
      车轴.rotation.z = Math.PI / 2;
      车轴.position.set(0, 轮半径, az);
      this.车架主组.add(车轴);
    }

    // 2. 玩具吊车车架、后配重箱、警示斜纹涂装与双铁排气管
    const 底盘箱 = new THREE.Mesh(new THREE.BoxGeometry(0.92 * k, 0.20 * k, 1.88 * k), 深灰底盘材);
    底盘箱.position.set(0, 0.34 * k, -0.04 * k);
    底盘箱.castShadow = true;
    this.车架主组.add(底盘箱);

    const 车台面 = new THREE.Mesh(new THREE.BoxGeometry(0.98 * k, 0.12 * k, 1.82 * k), 警示条材);
    车台面.position.set(0, 0.49 * k, -0.02 * k);
    车台面.castShadow = true;
    this.车架主组.add(车台面);

    // 后配重与发动机箱
    const 配重箱 = new THREE.Mesh(new THREE.BoxGeometry(0.94 * k, 0.40 * k, 0.68 * k), 警示条材);
    配重箱.position.set(0, 0.74 * k, -0.58 * k);
    配重箱.castShadow = true;
    this.车架主组.add(配重箱);

    const 车牌 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.22 * k, 0.04 * k), 车牌材);
    车牌.position.set(0, 0.52 * k, -0.95 * k);
    this.车架主组.add(车牌);

    // 双后排气管与焊接尾气挂点
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 排气管 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.068 * k, 0.42 * k, 10), 深灰底盘材);
      排气管.rotation.x = Math.PI / 2 - 0.18;
      排气管.position.set(sx * 0.31 * k, 0.56 * k, -0.96 * k);
      this.车架主组.add(排气管);

      const 尾口 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.05 * k, 8), 哑黑胶材);
      尾口.rotation.x = Math.PI / 2 - 0.18;
      尾口.position.set(sx * 0.31 * k, 0.60 * k, -1.16 * k);
      this.车架主组.add(尾口);

      const 喷口挂点 = new THREE.Object3D();
      喷口挂点.position.set(sx * 0.31 * k, 0.60 * k, -1.18 * k);
      喷口挂点.rotation.x = 0.16;
      this.车架主组.add(喷口挂点);
      this.尾气挂点组.push(喷口挂点);
    }

    // 3. 无人驾驶空驾驶室（透亮玻璃 + 空座 + 自转小方向盘，让人一眼看穿"里面根本没人"）
    const 座舱底板 = new THREE.Mesh(new THREE.BoxGeometry(0.82 * k, 0.08 * k, 0.68 * k), 吊车黄漆材);
    座舱底板.position.set(0, 0.56 * k, 0.44 * k);
    this.车架主组.add(座舱底板);

    // 驾驶室四角细柱与屋顶盖（四面大镂空，一眼看见空座椅）
    for (const sx of [-1, 1]) {
      const 前柱 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.66 * k, 0.06 * k), 吊车黄漆材);
      前柱.rotation.x = -0.18;
      前柱.position.set(sx * 0.36 * k, 0.90 * k, 0.71 * k);
      this.车架主组.add(前柱);

      const 后柱 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.66 * k, 0.06 * k), 吊车黄漆材);
      后柱.position.set(sx * 0.36 * k, 0.90 * k, 0.14 * k);
      this.车架主组.add(后柱);
    }
    const 挡风玻 = new THREE.Mesh(new THREE.BoxGeometry(0.66 * k, 0.54 * k, 0.03 * k), 玻璃材);
    挡风玻.rotation.x = -0.18;
    挡风玻.position.set(0, 0.91 * k, 0.72 * k);
    this.车架主组.add(挡风玻);

    const 车顶盖 = new THREE.Mesh(new THREE.BoxGeometry(0.80 * k, 0.08 * k, 0.62 * k), 吊车黄漆材);
    车顶盖.position.set(0, 1.24 * k, 0.41 * k);
    车顶盖.castShadow = true;
    this.车架主组.add(车顶盖);

    // 空座椅与自转小方向盘
    const 空坐垫 = new THREE.Mesh(new THREE.BoxGeometry(0.36 * k, 0.10 * k, 0.32 * k), 空座垫材);
    空坐垫.position.set(0, 0.64 * k, 0.34 * k);
    this.车架主组.add(空坐垫);
    const 空靠背 = new THREE.Mesh(new THREE.BoxGeometry(0.34 * k, 0.36 * k, 0.08 * k), 空座垫材);
    空靠背.rotation.x = -0.15;
    空靠背.position.set(0, 0.84 * k, 0.21 * k);
    this.车架主组.add(空靠背);

    const 仪表台 = new THREE.Mesh(new THREE.BoxGeometry(0.68 * k, 0.18 * k, 0.16 * k), 深灰底盘材);
    仪表台.position.set(0, 0.68 * k, 0.68 * k);
    this.车架主组.add(仪表台);

    const 转向柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * k, 0.03 * k, 0.24 * k, 8), 亮银钢材);
    转向柱.rotation.x = 0.75;
    转向柱.position.set(0, 0.76 * k, 0.60 * k);
    this.车架主组.add(转向柱);

    this.空方向盘枢 = new THREE.Group();
    this.空方向盘枢.position.set(0, 0.84 * k, 0.53 * k);
    this.空方向盘枢.rotation.x = -0.62;
    const 盘圈 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.024 * k, 8, 18), 哑黑胶材);
    this.空方向盘枢.add(盘圈);
    const 盘辐 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.026 * k, 0.026 * k), 亮银钢材);
    this.空方向盘枢.add(盘辐);
    this.车架主组.add(this.空方向盘枢);

    // 前保险杠与两侧玩具大灯
    const 前杠 = new THREE.Mesh(new THREE.BoxGeometry(1.00 * k, 0.14 * k, 0.18 * k), 深灰底盘材);
    前杠.position.set(0, 0.42 * k, 0.94 * k);
    this.车架主组.add(前杠);

    for (const sx of [-1, 1]) {
      const 支架 = new THREE.Mesh(new THREE.BoxGeometry(0.10 * k, 0.14 * k, 0.18 * k), 亮银钢材);
      支架.position.set(sx * 0.26 * k, 0.56 * k, 0.94 * k);
      this.车架主组.add(支架);

      const 玩具大灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.08 * k, 0.06 * k, 12), 车灯材);
      玩具大灯.rotation.x = Math.PI / 2;
      玩具大灯.position.set(sx * 0.40 * k, 0.56 * k, 0.93 * k);
      this.车架主组.add(玩具大灯);
    }

    // 4. 车头前面铆死的铸铁大铁块
    this.大铁块枢 = new THREE.Group();
    this.大铁块枢.position.set(0, 0.58 * k, 1.07 * k);
    this.车架主组.add(this.大铁块枢);

    const 铁块体 = new THREE.Mesh(new THREE.BoxGeometry(0.74 * 铁倍 * k, 0.48 * 铁倍 * k, 0.34 * 铁倍 * k), 铁块材);
    铁块体.castShadow = true;
    this.大铁块枢.add(铁块体);

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const 铆钉 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.37 * 铁倍 * k, 6), 亮银钢材);
        铆钉.rotation.x = Math.PI / 2;
        铆钉.position.set(sx * 0.28 * 铁倍 * k, sy * 0.16 * 铁倍 * k, 0);
        this.大铁块枢.add(铆钉);
      }
    }
    const 铁块磁热片 = new THREE.Mesh(new THREE.BoxGeometry(0.64 * 铁倍 * k, 0.38 * 铁倍 * k, 0.02 * k), this.铁块磁热材);
    铁块磁热片.position.set(0, 0, 0.18 * 铁倍 * k);
    this.大铁块枢.add(铁块磁热片);

    // 5. 后方吊塔转台 + 往前探出越过驾驶室的玩具吊臂 + 吊绳 + U形大磁铁本体
    this.吊塔转台枢 = new THREE.Group();
    this.吊塔转台枢.position.set(0, 0.94 * k, -0.56 * k);
    this.车架主组.add(this.吊塔转台枢);

    const 转台座 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.34 * k, 0.16 * k, 16), 深灰底盘材);
    转台座.position.set(0, 0.08 * k, 0);
    this.吊塔转台枢.add(转台座);

    const 转台体 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.34 * k, 0.48 * k), 吊车黄漆材);
    转台体.position.set(0, 0.32 * k, -0.02 * k);
    转台体.castShadow = true;
    this.吊塔转台枢.add(转台体);

    this.绞盘轮 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.11 * k, 0.30 * k, 12), 深灰底盘材);
    this.绞盘轮.rotation.z = Math.PI / 2;
    this.绞盘轮.position.set(0, 0.48 * k, -0.14 * k);
    this.吊塔转台枢.add(this.绞盘轮);

    this.吊臂根枢 = new THREE.Group();
    this.吊臂根枢.position.set(0, 0.44 * k, 0.16 * k);
    this.吊塔转台枢.add(this.吊臂根枢);

    // 主吊臂（向前斜上伸出）
    const 主臂长 = 1.62 * 臂倍 * k;
    const 主臂 = new THREE.Mesh(new THREE.BoxGeometry(0.22 * k, 0.22 * k, 主臂长), 吊车黄漆材);
    主臂.position.set(0, 0, 主臂长 * 0.5);
    主臂.castShadow = true;
    this.吊臂根枢.add(主臂);

    // 伸缩副臂
    this.吊臂伸缩枢 = new THREE.Group();
    this.吊臂伸缩枢.position.set(0, 0, 主臂长);
    this.吊臂根枢.add(this.吊臂伸缩枢);

    const 副臂长 = 1.10 * 臂倍 * k;
    const 副臂 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * k, 0.16 * k, 副臂长), 警示条材);
    副臂.position.set(0, 0, 副臂长 * 0.45);
    副臂.castShadow = true;
    this.吊臂伸缩枢.add(副臂);

    const 臂头滑轮 = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * k, 0.12 * k, 0.10 * k, 14), 磁红材);
    臂头滑轮.rotation.z = Math.PI / 2;
    臂头滑轮.position.set(0, -0.04 * k, 副臂长 * 0.94);
    this.吊臂伸缩枢.add(臂头滑轮);

    // 吊绳摆枢（挂在吊臂最尖端，天然产生秋千钟摆与挥击甩动）
    this.吊绳摆枢 = new THREE.Group();
    this.吊绳摆枢.position.set(0, -0.06 * k, 副臂长 * 0.94);
    this.吊臂伸缩枢.add(this.吊绳摆枢);

    const 绳长 = 0.72 * k;
    this.吊绳网格 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 绳长, 8), 哑黑胶材);
    this.吊绳网格.position.set(0, -绳长 * 0.5, 0);
    this.吊绳摆枢.add(this.吊绳网格);

    const 挂环 = new THREE.Mesh(new THREE.TorusGeometry(0.07 * k, 0.022 * k, 8, 14), 亮银钢材);
    挂环.position.set(0, -绳长, 0);
    this.吊绳摆枢.add(挂环);

    // 6. 主角本体：矩形截面无倒角 U 型柱体大磁铁（弯弧马蹄轮廓 + 平直上下顶底与侧壁，绝无倒角；仅配豆豆眼/粗眉/粉腮，无嘴巴，两侧挂白手套小手）
    this.磁铁本体枢 = new THREE.Group();
    this.磁铁本体枢.position.set(0, -绳长 - 0.10 * k, 0);
    this.吊绳摆枢.add(this.磁铁本体枢);

    const 内半 = 0.19 * 磁倍 * k;
    const 外半 = 0.37 * 磁倍 * k;
    const 臂厚 = 外半 - 内半;
    const 身厚Y = 0.28 * 磁倍 * k;
    const 直臂长 = 0.36 * 磁倍 * k;
    const 银头长 = 0.14 * 磁倍 * k;
    const 中心半 = (内半 + 外半) * 0.5;

    const 磁铁体容器 = new THREE.Group();
    this.磁铁本体枢.add(磁铁体容器);

    const 造半U柱几何 = (是左红: boolean, 弧段数 = 24) => {
      const 截面 = new THREE.Shape();
      if (是左红) {
        截面.moveTo(0, 内半);
        截面.absarc(0, 0, 内半, Math.PI * 0.5, 0, true);
        截面.lineTo(内半, -直臂长);
        截面.lineTo(外半, -直臂长);
        截面.lineTo(外半, 0);
        截面.absarc(0, 0, 外半, 0, Math.PI * 0.5, false);
        截面.closePath();
      } else {
        截面.moveTo(0, 外半);
        截面.absarc(0, 0, 外半, Math.PI * 0.5, Math.PI, false);
        截面.lineTo(-外半, -直臂长);
        截面.lineTo(-内半, -直臂长);
        截面.lineTo(-内半, 0);
        截面.absarc(0, 0, 内半, Math.PI, Math.PI * 0.5, true);
        截面.closePath();
      }
      const 柱几 = new THREE.ExtrudeGeometry(截面, {
        depth: 身厚Y,
        bevelEnabled: false,
        curveSegments: 弧段数,
      });
      柱几.translate(0, 0, -身厚Y * 0.5);
      柱几.rotateX(Math.PI / 2);
      return 柱几;
    };

    const 红U柱 = new THREE.Mesh(造半U柱几何(true, 24), 磁红材);
    红U柱.castShadow = true;
    磁铁体容器.add(红U柱);

    const 蓝U柱 = new THREE.Mesh(造半U柱几何(false, 24), 磁蓝材);
    蓝U柱.castShadow = true;
    磁铁体容器.add(蓝U柱);

    // 后端两只矩形截面亮银钢套磁极头（无倒角）
    const 红银头 = new THREE.Mesh(new THREE.BoxGeometry(臂厚 * 1.005, 身厚Y * 1.005, 银头长), 磁极钢材);
    红银头.position.set(中心半, 0, -直臂长 - 银头长 * 0.5);
    磁铁体容器.add(红银头);

    const 蓝银头 = new THREE.Mesh(new THREE.BoxGeometry(臂厚 * 1.005, 身厚Y * 1.005, 银头长), 磁极钢材);
    蓝银头.position.set(-中心半, 0, -直臂长 - 银头长 * 0.5);
    磁铁体容器.add(蓝银头);

    // 内槽上方连接左右磁极壁并穿过挂环的亮银钢横梁
    const 挂耳横梁 = new THREE.Mesh(new THREE.BoxGeometry(内半 * 2.08, 0.05 * k, 0.06 * k), 亮银钢材);
    挂耳横梁.position.set(0, 0.095 * k, 0);
    磁铁体容器.add(挂耳横梁);

    // U形前弧面上的萌系表情（仅保留带高光豆豆眼、粗眉与粉腮，绝不画嘴巴）
    const 脸面组 = new THREE.Group();
    脸面组.position.set(0, 0.01 * 磁倍 * k, 外半);
    this.磁铁本体枢.add(脸面组);

    const 求弧深偏 = (x: number) => Math.sqrt(Math.max(0, 外半 * 外半 - x * x)) - 外半;

    const 造豆豆眼 = (sx: number) => {
      const ex = sx * 0.115 * 磁倍 * k;
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * 磁倍 * k, 12, 10), 豆豆眼材);
      眼.scale.set(1, 1.12, 0.45);
      眼.position.set(ex, 0.010 * 磁倍 * k, 求弧深偏(ex) + 0.008 * 磁倍 * k);
      眼.rotation.y = sx * 0.32;
      const 光 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * 磁倍 * k, 8, 8), 眼高光材);
      光.position.set(0.016 * 磁倍 * k, 0.018 * 磁倍 * k, 0.040 * 磁倍 * k);
      眼.add(光);
      脸面组.add(眼);
      return 眼;
    };
    this.磁铁左眼 = 造豆豆眼(1);
    this.磁铁右眼 = 造豆豆眼(-1);

    const 造粗眉 = (sx: number) => {
      const mx = sx * 0.12 * 磁倍 * k;
      const 眉 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * 磁倍 * k, 0.032 * 磁倍 * k, 0.028 * 磁倍 * k), 粗眉材);
      眉.position.set(mx, 0.092 * 磁倍 * k, 求弧深偏(mx) + 0.012 * 磁倍 * k);
      眉.rotation.y = sx * 0.33;
      眉.rotation.z = sx * 0.16;
      脸面组.add(眉);
      return 眉;
    };
    this.磁铁左眉 = 造粗眉(1);
    this.磁铁右眉 = 造粗眉(-1);

    for (const sx of [-1, 1]) {
      const cx = sx * 0.18 * 磁倍 * k;
      const 腮 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * 磁倍 * k, 10, 8), 粉腮材);
      腮.scale.set(1.25, 0.70, 0.25);
      腮.position.set(cx, -0.056 * 磁倍 * k, 求弧深偏(cx) + 0.004 * 磁倍 * k);
      腮.rotation.y = sx * 0.50;
      脸面组.add(腮);
    }

    // 磁铁左右两侧的短小卡通手臂与白手套小手（冲线时高高举过头顶欢呼）
    const 造卡通小手 = (sx: number) => {
      const 臂枢 = new THREE.Group();
      臂枢.position.set(sx * (外半 + 0.01 * 磁倍 * k), -0.02 * 磁倍 * k, -0.04 * 磁倍 * k);

      const 细胳膊 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026 * 磁倍 * k, 0.024 * 磁倍 * k, 0.19 * 磁倍 * k, 8),
        深灰底盘材
      );
      细胳膊.position.set(0, -0.095 * 磁倍 * k, 0);
      臂枢.add(细胳膊);

      const 手套口 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044 * 磁倍 * k, 0.036 * 磁倍 * k, 0.05 * 磁倍 * k, 10),
        白手套材
      );
      手套口.position.set(0, -0.195 * 磁倍 * k, 0);
      臂枢.add(手套口);

      const 小拳掌 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * 磁倍 * k, 10, 8), 白手套材);
      小拳掌.scale.set(1.0, 1.14, 0.88);
      小拳掌.position.set(0, -0.25 * 磁倍 * k, 0);
      臂枢.add(小拳掌);

      const 大拇指 = new THREE.Mesh(new THREE.SphereGeometry(0.024 * 磁倍 * k, 8, 6), 白手套材);
      大拇指.position.set(-sx * 0.042 * 磁倍 * k, -0.238 * 磁倍 * k, 0.026 * 磁倍 * k);
      臂枢.add(大拇指);

      this.磁铁本体枢.add(臂枢);
      return 臂枢;
    };
    this.磁铁左臂枢 = 造卡通小手(1);
    this.磁铁右臂枢 = 造卡通小手(-1);

    // 7. 磁铁两极与大铁块之间一闪一闪的青蓝磁力波纹圈
    this.磁力波纹组 = [];
    for (let i = 0; i < 4; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0xfef08a,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 环 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.018 * k, 6, 22), 材);
      环.position.set(0, -0.02 * k, -直臂长 - 银头长 - 0.04 * k - i * 0.12 * k);
      this.磁铁本体枢.add(环);
      this.磁力波纹组.push({ 网: 环, 材 });
    }

    this.模型组.add(this.车体总枢);

    // 8. 绑定四个橡胶玩具车轮的漂移触点
    this.漂移触点组 = [];
    const 触点配置: { 后缀: string; 挂父: THREE.Object3D; 坐标: [number, number, number]; 宽: number; 有火花: boolean }[] = [
      { 后缀: 'magnet-rl', 挂父: this.车架主组, 坐标: [轮距半, 0.015 * k, 后轴Z], 宽: 轮宽 * 0.92, 有火花: false },
      { 后缀: 'magnet-rr', 挂父: this.车架主组, 坐标: [-轮距半, 0.015 * k, 后轴Z], 宽: 轮宽 * 0.92, 有火花: false },
      { 后缀: 'magnet-fl', 挂父: this.前左轮转向枢, 坐标: [0, -轮半径 + 0.015 * k, 0], 宽: 轮宽 * 0.84, 有火花: false },
      { 后缀: 'magnet-fr', 挂父: this.前右轮转向枢, 坐标: [0, -轮半径 + 0.015 * k, 0], 宽: 轮宽 * 0.84, 有火花: false },
    ];
    for (const c of 触点配置) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(c.坐标[0], c.坐标[1], c.坐标[2]);
      c.挂父.add(挂点);
      this.漂移触点组.push({
        键后缀: c.后缀,
        挂点,
        贴地: true,
        宽: c.宽,
        轨色: [0.16, 0.18, 0.22],
        烟色: [0.68, 0.84, 0.96],
        烟起大: 0.48,
        烟终大: 1.9,
        烟频: 26,
        烟浓: 0.36,
        有火花: c.有火花,
        世界坐标: new THREE.Vector3(),
      });
    }

    // 9. 世界空间拖尾残影池（囊括吊车轮廓、吊臂与前面领跑的大磁铁）
    this.构建磁铁残影队列(k, 磁倍, 臂倍, 铁倍, 轮半径, 后轴Z);
  }

  private 构建磁铁残影队列(
    k: number,
    磁倍: number,
    臂倍: number,
    铁倍: number,
    轮半径: number,
    后轴Z: number
  ) {
    this.残影队列 = [];

    const 车身部分: THREE.BufferGeometry[] = [];
    const 车架几 = new THREE.BoxGeometry(0.96 * k, 0.28 * k, 1.88 * k);
    车架几.translate(0, 0.40 * k, -0.02 * k);
    车身部分.push(车架几);
    const 尾箱几 = new THREE.BoxGeometry(0.92 * k, 0.38 * k, 0.66 * k);
    尾箱几.translate(0, 0.74 * k, -0.58 * k);
    车身部分.push(尾箱几);
    const 顶棚几 = new THREE.BoxGeometry(0.78 * k, 0.12 * k, 0.60 * k);
    顶棚几.translate(0, 1.22 * k, 0.41 * k);
    车身部分.push(顶棚几);
    const 铁块几 = new THREE.BoxGeometry(0.72 * 铁倍 * k, 0.46 * 铁倍 * k, 0.32 * 铁倍 * k);
    铁块几.translate(0, 0.58 * k, 1.07 * k);
    车身部分.push(铁块几);
    const 车身轮廓几何 = 合并静态几何组(车身部分);

    const 吊臂长 = 2.65 * 臂倍 * k;
    const 吊臂轮廓几何 = new THREE.BoxGeometry(0.20 * k, 0.20 * k, 吊臂长);
    吊臂轮廓几何.translate(0, 0, 吊臂长 * 0.5);

    const 内半 = 0.19 * 磁倍 * k;
    const 外半 = 0.37 * 磁倍 * k;
    const 身厚Y = 0.28 * 磁倍 * k;
    const 直臂长 = 0.48 * 磁倍 * k;

    const 红形 = new THREE.Shape();
    红形.moveTo(0, 内半);
    红形.absarc(0, 0, 内半, Math.PI * 0.5, 0, true);
    红形.lineTo(内半, -直臂长);
    红形.lineTo(外半, -直臂长);
    红形.lineTo(外半, 0);
    红形.absarc(0, 0, 外半, 0, Math.PI * 0.5, false);
    红形.closePath();
    const 磁红几何 = new THREE.ExtrudeGeometry(红形, { depth: 身厚Y, bevelEnabled: false, curveSegments: 10 });
    磁红几何.translate(0, 0, -身厚Y * 0.5);
    磁红几何.rotateX(Math.PI / 2);

    const 蓝形 = new THREE.Shape();
    蓝形.moveTo(0, 外半);
    蓝形.absarc(0, 0, 外半, Math.PI * 0.5, Math.PI, false);
    蓝形.lineTo(-外半, -直臂长);
    蓝形.lineTo(-内半, -直臂长);
    蓝形.lineTo(-内半, 0);
    蓝形.absarc(0, 0, 内半, Math.PI, Math.PI * 0.5, true);
    蓝形.closePath();
    const 磁蓝几何 = new THREE.ExtrudeGeometry(蓝形, { depth: 身厚Y, bevelEnabled: false, curveSegments: 10 });
    磁蓝几何.translate(0, 0, -身厚Y * 0.5);
    磁蓝几何.rotateX(Math.PI / 2);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 主材 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false });
      const 红材 = new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0, depthWrite: false });
      const 蓝材 = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0, depthWrite: false });

      const 影车框组 = new THREE.Group();
      影车框组.position.set(0, 轮半径, 后轴Z);
      const 影偏 = new THREE.Group();
      影偏.position.set(0, -轮半径, -后轴Z);
      影偏.add(new THREE.Mesh(车身轮廓几何, 主材));
      影车框组.add(影偏);
      影组.add(影车框组);

      const 影吊臂组 = new THREE.Group();
      影吊臂组.position.set(0, 1.38 * k, -0.40 * k);
      影吊臂组.add(new THREE.Mesh(吊臂轮廓几何, 主材));
      影偏.add(影吊臂组);

      const 影磁铁组 = new THREE.Group();
      影磁铁组.add(new THREE.Mesh(磁红几何, 红材));
      影磁铁组.add(new THREE.Mesh(磁蓝几何, 蓝材));
      影组.add(影磁铁组);

      影组.visible = false;
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        影车框组,
        影吊臂组,
        影磁铁组,
        主材,
        红材,
        蓝材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        车体缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        翘头角: 0,
        吊塔角: 0,
        吊臂角: 0,
        吊臂伸: 0,
        磁铁位置: new THREE.Vector3(),
        磁铁旋转: new THREE.Euler(),
        磁铁缩放: new THREE.Vector3(1, 1, 1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.40,
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 臂倍 = Number(this.参数.吊臂长度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = 跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天;
    const 是等候 =
      this.当前动作 === '趴着不动' &&
      !正在跑 &&
      !加速中 &&
      !是起步 &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位;

    // 攻击四阶段：0..0.24 反拧蓄力 -> 0.24..0.74 吊臂抡出磁铁横砸 -> 0.74..1.0 收回
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.74) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.50) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.74) / 0.26) * 0.14;
      }
    }

    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0x38bdf8, 0xef4444, 2.35 * k, 1.15 * k, 0.08);

    // 四只橡胶玩具车轮滚动（急刹抱死，悬空慢空转，大喷狂转）
    const 轮角速 = (跑动速度 / Math.max(0.18, 0.29 * k)) * (是大喷 ? 1.65 : 加速中 ? 1.35 : 是飞天 ? 0.55 : 1.0);
    if (!是急刹 && !是打晕) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 36) * 2.2 : 轮角速);
    }
    this.前左轮旋.rotation.x = this.轮转角;
    this.前右轮旋.rotation.x = this.轮转角;
    this.后左轮旋.rotation.x = this.轮转角;
    this.后右轮旋.rotation.x = this.轮转角;

    // 1. 本体核心：前面的方角大磁铁率先转向切弯（头先转、吊塔跟转、无人空车滞后压弯）
    let 目标磁铁偏角 = 侧偏 * 0.55 + Math.max(-0.28, Math.min(0.28, 惯性态.转向变化率 * 0.045));
    if (是等候) 目标磁铁偏角 = Math.sin(t * 0.9) * 0.08;
    else if (是打晕) 目标磁铁偏角 = Math.sin(t * 14) * 0.75;
    else if (是撞车) 目标磁铁偏角 = Math.cos(t * 20) * 0.85;
    else if (是冲线) 目标磁铁偏角 = Math.sin(t * 7.5) * 0.36;
    else if (是攻击) 目标磁铁偏角 = -攻向 * 0.52 * 攻蓄力 + 攻向 * 1.15 * 攻出击;
    if (重创.激活) 目标磁铁偏角 += -重创.推向 * 0.78 * 重创.包络;
    const 磁铁偏角 = this.磁铁先转弹簧.更新(Math.max(-1.3, Math.min(1.3, 目标磁铁偏角)), dt, 300, 18, 1.4);

    // 前轮跟着磁铁拉力打方向，空驾驶室里的方向盘也自己鬼畜瞎转！
    const 前轮转向 = 是等候 ? 0 : Math.max(-0.55, Math.min(0.55, 磁铁偏角 * 0.68));
    this.前左轮转向枢.rotation.y = 前轮转向;
    this.前右轮转向枢.rotation.y = 前轮转向;
    this.空方向盘枢.rotation.z = 是冲线
      ? t * 14
      : 是打晕
        ? Math.sin(t * 18) * 1.8
        : 是等候
          ? Math.sin(t * 1.2) * 0.12
          : -前轮转向 * 2.4 + (是起步 ? Math.sin(t * 34) * 0.25 : 0);

    // 吊塔转台角：冲线时360度向四周螺旋转圈，退出冲线则顺滑归位
    let 目标吊塔角 = 是等候 ? 0 : 侧偏 * 0.36;
    if (是攻击) 目标吊塔角 = -攻向 * 0.45 * 攻蓄力 + 攻向 * 1.32 * 攻出击;
    else if (是打晕) 目标吊塔角 = Math.sin(t * 11) * 0.48;
    else if (是冲线) 目标吊塔角 = 0;
    if (重创.激活) 目标吊塔角 += -重创.推向 * 0.56 * 重创.包络;
    const 吊塔角 = this.吊塔弹簧.更新(目标吊塔角, dt, 240, 14.5, 1.45);
    if (是冲线) {
      this.冲线转角 += dt * 4.4;
    } else if (Math.abs(this.冲线转角) > 0.0001) {
      const 两派 = Math.PI * 2;
      let 余角 = this.冲线转角 % 两派;
      if (余角 > Math.PI) 余角 -= 两派;
      if (余角 < -Math.PI) 余角 += 两派;
      this.冲线转角 = 余角 * Math.exp(-9 * dt);
      if (Math.abs(this.冲线转角) < 0.001) this.冲线转角 = 0;
    }
    const 吊塔总角 = 吊塔角 + this.冲线转角;
    this.吊塔转台枢.rotation.y = 吊塔总角;

    // 2. 吊臂仰角与伸缩长度（等候时吊臂高抬让磁铁下垂休息；冲线时吊臂高吊并螺旋伸缩；急刹仰起断吸；飞天拉高吊着空车飞）
    let 目标吊臂仰角 = 0.08 + Math.sin(t * 2.4) * 0.015;
    let 臂伸出 = 0;
    if (是等候) {
      目标吊臂仰角 = -0.58 + Math.sin(t * 1.4) * 0.025;
      臂伸出 = -0.08 * 臂倍 * k;
    } else if (是急刹) {
      目标吊臂仰角 = -0.52; // 往后高高仰起强行拉开磁铁断掉永动机！
      臂伸出 = -0.18 * 臂倍 * k;
    } else if (是飞天) {
      目标吊臂仰角 = -0.46 + Math.sin(t * 5.2) * 0.06;
      臂伸出 = 0.22 * 臂倍 * k;
    } else if (是攻击) {
      目标吊臂仰角 = -0.22 * 攻蓄力 + 0.04 * 攻出击;
      臂伸出 = 0.56 * 攻出击 * 臂倍 * k;
    } else if (是大喷 || 有氨气加速) {
      目标吊臂仰角 = 0.14 + Math.sin(t * 24) * 0.025;
      臂伸出 = 0.24 * 臂倍 * k;
    } else if (是双喷) {
      目标吊臂仰角 = 0.12;
      臂伸出 = 0.15 * 臂倍 * k;
    } else if (是小喷) {
      目标吊臂仰角 = 0.10;
      臂伸出 = 0.09 * 臂倍 * k;
    } else if (是冲线) {
      目标吊臂仰角 = -0.64 + Math.sin(t * 4.8) * 0.18;
      臂伸出 = (0.14 + Math.sin(t * 4.8 + 1.1) * 0.22) * 臂倍 * k;
    }
    if (重创.激活) 目标吊臂仰角 -= 0.34 * 重创.包络;
    const 吊臂仰角 = this.吊臂仰弹簧.更新(目标吊臂仰角, dt, 180, 14.5, 1.35);
    this.吊臂根枢.rotation.x = 吊臂仰角;
    this.吊臂伸缩枢.position.z = 1.62 * 臂倍 * k + 臂伸出;
    if (this.绞盘轮) this.绞盘轮.rotation.x = 臂伸出 * 3.5 + (正在跑 ? t * 4.0 : 0);

    // 3. 吊绳前后/左右钟摆摆动，以及主角方角大磁铁本身的独立动作与表情
    let 目标绳前摆 = 加速中 ? 0.24 : 是急刹 ? -0.42 : 是飞天 ? -0.28 : -(跑动速度 / 65) * 0.12;
    let 目标绳侧摆 = -侧偏 * 0.22 + 惯性态.离心甩 * 0.18;
    if (是等候) {
      目标绳前摆 = Math.sin(t * 1.5) * 0.045;
      目标绳侧摆 = Math.cos(t * 1.15) * 0.055;
    } else if (是冲线) {
      目标绳前摆 = 0.08 + Math.sin(t * 4.8) * 0.10;
      目标绳侧摆 = Math.cos(t * 4.4) * 0.18;
    } else if (是攻击) {
      目标绳侧摆 = -攻向 * 0.32 * 攻蓄力 + 攻向 * 0.58 * 攻出击;
    }
    if (是打晕) {
      目标绳前摆 = Math.sin(t * 14) * 0.38;
      目标绳侧摆 = Math.cos(t * 14) * 0.42;
    } else if (是撞车) {
      目标绳前摆 = -0.35 + Math.sin(t * 22) * 0.45;
      目标绳侧摆 = Math.cos(t * 20) * 0.48;
    }
    if (重创.激活) {
      目标绳前摆 -= 0.42 * 重创.包络; // 磁铁被砸得往后撞上大铁块再弹开
      目标绳侧摆 += 重创.推向 * 0.46 * 重创.包络;
    }
    const 绳前摆 = this.吊绳前摆弹簧.更新(目标绳前摆, dt, 130, 8.2, 1.1);
    const 绳侧摆 = this.吊绳侧摆弹簧.更新(目标绳侧摆, dt, 130, 8.2, 1.1);
    this.吊绳摆枢.rotation.set(-吊臂仰角 + 绳前摆, 0, 绳侧摆);

    // 磁铁本体姿态与倾斜（等候时两极垂直下垂晃悠休息；跑动时前倾吸铁；急刹翻歪断吸；冲线蹦跳欢呼）
    let 目标磁铁俯仰 = 0.08;
    let 磁铁歪头 = 侧偏 * 0.28;
    let 磁铁缩放 = 1.0;
    let 磁铁抖X = 0;
    let 磁铁抖Y = Math.sin(t * 3.2) * 0.03 * k;
    if (是等候) {
      目标磁铁俯仰 = -1.18 + Math.sin(t * 1.5 - 0.5) * 0.07;
      磁铁歪头 = Math.sin(t * 1.15) * 0.09;
      磁铁抖Y = Math.sin(t * 1.5) * 0.02 * k;
    } else if (是急刹) {
      目标磁铁俯仰 = -0.82; // 朝天歪斜翻开，断掉吸力！
      磁铁歪头 = 0.55;
    } else if (是起步) {
      目标磁铁俯仰 = 0.24;
      磁铁抖X = Math.sin(t * 48) * 0.045 * k;
      磁铁抖Y = Math.cos(t * 42) * 0.03 * k;
    } else if (是大喷 || 有氨气加速) {
      目标磁铁俯仰 = 0.20 + Math.sin(t * 28) * 0.04;
      磁铁抖X = Math.sin(t * 54) * 0.035 * k;
      磁铁缩放 = 1.08 + Math.sin(t * 24) * 0.04;
    } else if (加速中) {
      目标磁铁俯仰 = 0.16;
      磁铁抖X = Math.sin(t * 40) * 0.025 * k;
      磁铁缩放 = 1.04;
    } else if (是飞天) {
      目标磁铁俯仰 = -0.25 + Math.sin(t * 5.2) * 0.08;
      磁铁歪头 = Math.sin(t * 3.8) * 0.14;
    } else if (是冲线) {
      目标磁铁俯仰 = -0.22 + Math.sin(t * 9.6) * 0.14;
      磁铁歪头 = Math.sin(t * 9.6) * 0.24;
      磁铁抖Y = Math.abs(Math.sin(t * 9.6)) * 0.14 * k;
    } else if (是攻击) {
      磁铁缩放 = 1.0 + 攻出击 * 0.36;
      磁铁歪头 = 攻向 * 0.42 * 攻出击;
    } else if (是打晕) {
      目标磁铁俯仰 = Math.sin(t * 16) * 0.45;
      磁铁歪头 = Math.cos(t * 13) * 0.65;
    }
    const 磁铁俯仰 = this.磁铁俯仰弹簧.更新(目标磁铁俯仰, dt, 165, 13.0, 1.65);
    this.磁铁本体枢.position.set(磁铁抖X, -0.82 * k + 磁铁抖Y, 0);
    this.磁铁本体枢.rotation.set(磁铁俯仰, 是冲线 ? 磁铁偏角 : 磁铁偏角 - 吊塔角 * 0.45, 磁铁歪头);
    this.磁铁本体枢.scale.setScalar(磁铁缩放);

    // 白手套小手姿态（等候时放松垂落，冲线时高高举过头顶摇晃欢呼）
    let 左臂Z = 0.24;
    let 右臂Z = -0.24;
    let 左臂X = 0;
    let 右臂X = 0;
    if (是冲线) {
      左臂Z = 2.74 + Math.sin(t * 14) * 0.34;
      右臂Z = -2.74 - Math.sin(t * 14 + 0.45) * 0.34;
      左臂X = -0.28 + Math.cos(t * 14) * 0.24;
      右臂X = -0.28 + Math.cos(t * 14 + 0.45) * 0.24;
    } else if (是等候) {
      左臂Z = 0.15 + Math.sin(t * 1.5) * 0.04;
      右臂Z = -0.15 - Math.sin(t * 1.5) * 0.04;
      左臂X = 0.10;
      右臂X = 0.10;
    } else if (是飞天) {
      左臂Z = 1.38 + Math.sin(t * 10) * 0.22;
      右臂Z = -1.38 - Math.sin(t * 10) * 0.22;
    } else if (是打晕 || 是撞车) {
      左臂Z = 1.45 + Math.sin(t * 18) * 0.55;
      右臂Z = -1.45 - Math.cos(t * 18) * 0.55;
      左臂X = Math.sin(t * 15) * 0.5;
      右臂X = Math.cos(t * 15) * 0.5;
    } else if (是攻击) {
      左臂Z = 0.45 + 攻出击 * 0.9;
      右臂Z = -0.45 - 攻出击 * 0.9;
    } else if (加速中 || 是起步) {
      左臂Z = 0.40 + Math.sin(t * 24) * 0.10;
      右臂Z = -0.40 - Math.sin(t * 24) * 0.10;
      左臂X = -0.45;
      右臂X = -0.45;
    }
    const 臂平滑 = 1 - Math.exp(-16 * dt);
    this.磁铁左臂枢.rotation.z += (左臂Z - this.磁铁左臂枢.rotation.z) * 臂平滑;
    this.磁铁右臂枢.rotation.z += (右臂Z - this.磁铁右臂枢.rotation.z) * 臂平滑;
    this.磁铁左臂枢.rotation.x += (左臂X - this.磁铁左臂枢.rotation.x) * 臂平滑;
    this.磁铁右臂枢.rotation.x += (右臂X - this.磁铁右臂枢.rotation.x) * 臂平滑;

    // 豆豆眼眨眼 & 粗眉神态变化（无嘴巴）
    const 眨期 = t % 3.6;
    const 眨眼缩 = (眨期 > 3.42 && !是打晕 && !加速中) ? Math.max(0.12, 1 - Math.sin(((眨期 - 3.42) / 0.18) * Math.PI) * 0.88) : 1.0;
    if (this.磁铁左眼 && this.磁铁右眼) {
      const 眼宽 = 是打晕 ? 1.2 : 1.0;
      const 眼高 = 1.12 * 眨眼缩 * (是冲线 ? 0.65 : 是打晕 ? 1.25 : 1.0);
      this.磁铁左眼.scale.set(眼宽, 眼高, 0.45);
      this.磁铁右眼.scale.set(眼宽, 眼高, 0.45);
    }
    if (this.磁铁左眉 && this.磁铁右眉) {
      const 怒眉角 = (加速中 || 是起步 || 是攻击) ? 0.34 : 是打晕 ? -0.35 : 是冲线 ? -0.22 : 是等候 ? 0.04 : 0.12;
      const 眉抬 = 是冲线 ? 0.03 * k : 是打晕 ? Math.sin(t * 14) * 0.02 * k : 0;
      const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
      this.磁铁左眉.rotation.z = 怒眉角;
      this.磁铁右眉.rotation.z = -怒眉角;
      this.磁铁左眉.position.y = 0.092 * 磁倍 * k + 眉抬;
      this.磁铁右眉.position.y = 0.092 * 磁倍 * k - 眉抬 * (是打晕 ? 1 : -1);
    }

    // 磁力波纹圈动画（等候下垂或急刹断吸时完全不吸不冒波纹，开跑与加速时高速脉冲）
    const 磁力强 = (是急刹 || 是等候) ? 0 : (是大喷 || 有氨气加速) ? 1.0 : 加速中 ? 0.85 : 是飞天 ? 0.90 : 正在跑 ? 0.62 : 0.36;
    const 波速 = (是大喷 || 有氨气加速) ? 9.5 : 加速中 ? 6.5 : 3.2;
    const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
    for (let i = 0; i < this.磁力波纹组.length; i++) {
      const { 网, 材 } = this.磁力波纹组[i];
      const u = (t * 波速 + i * 0.25) % 1;
      网.position.z = -0.50 * 磁倍 * k - (1 - u) * 0.42 * k;
      const sc = 0.65 + u * 0.65;
      网.scale.set(sc, sc * 0.72, 1);
      材.color.setHex((是大喷 || 有氨气加速) && i % 2 === 1 ? 0xfacc15 : 0x38bdf8);
      材.opacity = 磁力强 <= 0 ? 0 : Math.sin(u * Math.PI) * 磁力强 * 0.88;
      网.visible = 材.opacity > 0.03;
    }
    if (this.铁块磁热材) {
      this.铁块磁热材.emissive.setHex((是大喷 || 有氨气加速) ? 0xf97316 : 0x38bdf8);
      this.铁块磁热材.emissiveIntensity = 是等候 ? 0 : (是大喷 || 有氨气加速) ? 1.45 : 加速中 ? 0.95 : 是急刹 ? 0.02 : 0.28;
      this.铁块磁热材.opacity = 是等候 ? 0 : 是急刹 ? 0.06 : (加速中 ? 0.68 : 0.28);
    }

    // 4. 车身惯性侧倾、前轮轻抬翘头与贴地高度采样（360度管道自动退出高度夹持）
    let 目标车身歪 = 侧偏 * 0.24 + 惯性态.离心甩 * 0.065;
    if (是撞车) 目标车身歪 = Math.cos(t * 20) * 0.28;
    else if (是攻击) 目标车身歪 += -攻向 * 0.14 * 攻蓄力 + 攻向 * 0.26 * 攻出击;
    if (重创.激活) 目标车身歪 += -重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.14;
    const 车身歪角 = this.车身歪弹簧.更新(Math.max(-0.52, Math.min(0.52, 目标车身歪)), dt, 115, 13.0, 0.56);

    let 目标翘头 = 0;
    if (是飞天) 目标翘头 = 0.18 + Math.sin(t * 5.2) * 0.06;
    else if (是复位) 目标翘头 = 复相 < 0.45 ? 0.22 : Math.sin(((复相 - 0.45) / 0.55) * Math.PI * 2) * 0.26 * (1 - 复相);
    else if (是大喷 || (有氨气加速 && 加速中)) 目标翘头 = 0.34 + Math.sin(t * 20) * 0.045;
    else if (是双喷) 目标翘头 = 0.24 + Math.sin(t * 16) * 0.035;
    else if (是小喷) 目标翘头 = 0.16;
    else if (是急刹) 目标翘头 = -0.14;
    else if (是撞车) 目标翘头 = Math.sin(t * 20) * 0.22;
    else if (是冲线) 目标翘头 = 0.38 + Math.abs(Math.sin(t * 10)) * 0.14;
    else if (是起步) 目标翘头 = 0.06 + Math.sin(t * 36) * 0.04;
    if (重创.激活) 目标翘头 += 0.28 * 重创.包络;

    const 后地高 = 是否腾空 ? 0 : 获取局部地面高度(0, -0.66 * k, 环境);
    const 前地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 0.60 * k, 环境);
    if (!是否腾空 && 目标翘头 < 0.05) {
      const 坡高差 = 前地高 - 后地高;
      const 最小抬 = Math.atan2(Math.max(0, 坡高差 + 0.01), 1.26 * k);
      目标翘头 = Math.max(目标翘头, Math.min(0.45, 最小抬));
    }
    const 翘头角 = this.翘头弹簧.更新(目标翘头, dt, 195, 13.5, 0.9);
    this.翘头枢组.rotation.x = -翘头角;

    let 车高Y = 后地高;
    let 复横X = 0;
    let 复转Y = 0;
    if (是飞天) {
      车高Y += (Math.max(0.72, 环境?.飞行高度 ?? 0.95) + Math.sin(t * 5.2) * 0.12) * k;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          车高Y += Math.sin(p * Math.PI) * 1.72 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        车高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.32 * k;
      }
    } else if (是撞车) {
      车高Y += Math.abs(Math.sin(t * 17)) * 0.34 * k;
    } else if (是冲线) {
      车高Y += Math.abs(Math.sin(t * 10)) * 0.22 * k;
    } else if (是起步) {
      车高Y += Math.abs(Math.sin(t * 36)) * 0.032 * k;
    } else if (是攻击) {
      车高Y += 攻出击 * 0.10 * k;
    }
    if (重创.激活) 车高Y += 重创.扁压 * 0.22 * k;

    const 攻横X = 是攻击 ? (-攻向 * 0.16 * 攻蓄力 + 攻向 * 0.42 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.24 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.36 * 重创.包络 : 0;
    const 冲Z = (是大喷 || 有氨气加速) ? (0.28 + Math.sin(t * 20) * 0.04) * k : 是双喷 ? 0.16 * k : 是小喷 ? 0.09 * k : 0;

    this.车体总枢.position.set(复横X + 攻横X + 创横X, 车高Y, 冲Z);
    this.车体总枢.rotation.set(
      0,
      复转Y + 创转Y + (是攻击 ? -攻向 * 0.16 * 攻蓄力 + 攻向 * 0.28 * 攻出击 : 0),
      车身歪角
    );
    if (重创.激活) {
      this.车体总枢.scale.set(1 + 重创.扁压 * 0.22, 1 - 重创.扁压 * 0.22, 1 + 重创.扁压 * 0.12);
    } else if (加速中) {
      const 拉Z = 是大喷 ? 1.09 : 是双喷 ? 1.05 : 1.02;
      const 挤X = 是大喷 ? 0.96 : 0.98;
      this.车体总枢.scale.set(挤X, 1.0, 拉Z);
    } else {
      this.车体总枢.scale.set(1, 1, 1);
    }

    // 更新四只小车轮漂移贴地标志
    if (this.漂移触点组.length >= 4) {
      const 后地 = !是否腾空 && !是复位;
      const 前地 = !是否腾空 && !是复位 && 翘头角 < 0.14;
      this.漂移触点组[0].贴地 = 后地;
      this.漂移触点组[1].贴地 = 后地;
      this.漂移触点组[2].贴地 = 前地;
      this.漂移触点组[3].贴地 = 前地;
    }

    // 5. 世界空间蓝金/红蓝磁力残影更新
    this.模型组.updateWorldMatrix(true, false);
    this.车体总枢.updateWorldMatrix(true, false);
    this.磁铁本体枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_磁铁模型四元数);
    _磁铁逆四元数.copy(_磁铁模型四元数).invert();
    _磁铁向量2.set(0, 0, -1).applyQuaternion(_磁铁模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速 = !环境 || 速度 < 8 ? 10.5 : 3.6;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速 * dt);

        _磁铁向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_磁铁向量);
        g.mesh.position.copy(_磁铁向量);
        g.mesh.quaternion.copy(_磁铁逆四元数).multiply(g.世界四元数);
        g.mesh.scale.copy(g.车体缩放);
        g.影车框组.rotation.x = -g.翘头角;
        g.影吊臂组.rotation.set(g.吊臂角, g.吊塔角, 0);
        g.影磁铁组.position.copy(g.磁铁位置);
        g.影磁铁组.rotation.copy(g.磁铁旋转);
        g.影磁铁组.scale.copy(g.磁铁缩放);
        g.mesh.visible = true;
        const 显透 = 渐隐 * g.初始透明度;
        g.主材.opacity = 显透 * 0.72;
        g.红材.opacity = 显透 * 1.15;
        g.蓝材.opacity = 显透 * 1.15;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (有氨气加速 || 加速中 || 是飞天) && !是急刹 && !是打晕 && !是撞车;
    const 采样间隔 = (是大喷 || 是双喷) ? 0.025 : 0.036;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.车体总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_磁铁向量2, 0.20);
        this.车体总枢.getWorldQuaternion(可用.世界四元数);
        可用.车体缩放.copy(this.车体总枢.scale);
        可用.后移方向.copy(_磁铁向量2);
        可用.翘头角 = 翘头角;
        可用.吊塔角 = 吊塔总角;
        可用.吊臂角 = 吊臂仰角;
        可用.吊臂伸 = 臂伸出;

        // 抓取磁铁本体相对车体总枢的局部坐标，同步拖出前方大磁铁残影
        this.磁铁本体枢.getWorldPosition(_磁铁向量);
        this.车体总枢.worldToLocal(_磁铁向量);
        可用.磁铁位置.copy(_磁铁向量);
        可用.磁铁旋转.set(磁铁俯仰, 吊塔总角 + this.磁铁本体枢.rotation.y, 磁铁歪头);
        可用.磁铁缩放.copy(this.磁铁本体枢.scale);

        this.残影闪烁步++;
        可用.主材.color.setHex(是大喷 ? 0xfacc15 : 0x38bdf8);
        可用.红材.color.setHex(0xf87171);
        可用.蓝材.color.setHex(0x60a5fa);
        可用.初始透明度 = 是大喷 ? 0.46 : 0.36;
        可用.存活时间 = 0;
        可用.寿命 = 0.24;
      }
    }
  }
}

// ------------------------------------------
// 13. 雪松老师模型（塞在红陶花盆里的肌肉雪松老树：戴小圆框老师眼镜、顶塔状多层松针树冠与雪松果、肌肉树枝臂握长柄大铁锤撑跳飙车，冲线弹跳不瞎转头）
// ------------------------------------------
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

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 是空中滞空 = !!环境?.是否腾空 && !是飞天 && !是复位 && !是打晕 && !是撞车 && !是冲线 && !是攻击;
    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    const 是倒车 =
      (!!环境?.是否倒车 || 速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !加速中;
    const 漂移角量 = Math.abs(环境?.漂移侧滑角 ?? 0);
    const 漂移权 =
      !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是倒车
        ? 环境?.是否漂移
          ? 1.0
          : 漂移角量 > 0.14
            ? Math.min(1.0, (漂移角量 - 0.10) / 0.28)
            : !环境 && this.当前动作 === '拐弯歪身子'
              ? Math.min(1.0, Math.max(0, (Math.abs(侧偏) - 0.14) / 0.34))
              : 0
        : 0;
    const 是漂移态 = 漂移权 > 0.25;
    const 漂移向 = Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : sideS;
    const 冲刺前倾 =
      !是急刹 && !是倒车 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位
        ? 是大喷 || 有氨气加速
          ? 1.0
          : 是双喷
            ? 0.85
            : 是小喷
              ? 0.58
              : 0
        : 0;

    const 展示台跑 = !环境 && (加速中 || this.当前动作 === '拐弯歪身子' || 是冲线);
    const 倒车速 = 是倒车 ? Math.max(8, Math.abs(速度)) : 0;
    const 跑动速度 = 是倒车 ? 倒车速 : 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = 是倒车 || 跑动速度 > 0.6 || 加速中 || this.当前动作 === '拐弯歪身子';
    const 是等候 =
      this.当前动作 === '趴着不动' &&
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
      !是复位;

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
        攻回旋Y = -攻向 * 0.24 * 攻蓄力;
      } else if (攻相01 < 0.78) {
        const a = (攻相01 - 0.18) / 0.60;
        const sm = a * a * (3 - 2 * a);
        攻跃高 = Math.sin(a * Math.PI);
        攻出击 = Math.sin(Math.pow(a, 0.82) * Math.PI);
        攻回旋Y = 攻向 * (-0.24 + sm * (Math.PI * 2 + 0.24));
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
      是攻击 && 攻相01 >= 0.14,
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
    const 起步抬锤权 = 平滑阶跃(0.06, 0.22, 起步相) * (1 - 平滑阶跃(0.46, 0.62, 起步相));

    let 目标盆歪Z = -侧偏 * (0.18 + 0.12 * 漂移权) + 惯性态.离心甩 * 0.05 - sideS * 0.03;
    let 目标腰歪Z = -侧偏 * (0.10 + 0.10 * 漂移权) + 惯性态.离心甩 * 0.04;
    if (是空中滞空) {
      // 跳坡/半空滞空动作：拔离地面后高举大铁锤在身前挥舞抓平衡，花盆微后仰御风、大松冠被狂风往后吹拂
      窜跃Y = Math.sin(t * 7.5) * 0.045 * k;
      目标盆倾X = -0.22 + 冲刺前倾 * 0.16 + Math.sin(t * 8.2) * 0.06;
      目标盆歪Z = -侧偏 * 0.24 + Math.cos(t * 7.0) * 0.06;
      目标腰倾X = -0.14 + Math.sin(t * 9.0) * 0.10;
      目标腰歪Z = -侧偏 * 0.14;
      目标腰转Y = sideS * 0.44 + 侧偏 * 0.34;
    } else if (是等候) {
      // 休闲等候待机：拄着竖直长锤当手杖，身子轻轻呼吸左右张望
      目标盆歪Z = Math.sin(t * 1.5) * 0.045;
      目标腰歪Z = Math.sin(t * 1.5 + 0.4) * 0.03;
      目标盆倾X = Math.sin(t * 2.1) * 0.03;
      目标腰倾X = 0.05 + Math.sin(t * 2.1) * 0.04;
      目标腰转Y = sideS * 0.36 + Math.sin(t * 1.15) * 0.28;
      锤撑着地 = true;
    } else if (是起步) {
      // 开局倒数等候热身动作：轮流高举大锤左右甩肩热身 -> 俯身砸锤咬住起跑线路面抖动蓄势！
      const 热身转 = Math.sin(t * 7.2) * 0.50;
      const 蓄力颤 = Math.sin(t * 38) * 0.055;
      目标盆倾X = (-0.10 + Math.cos(t * 14) * 0.06) * 起步抬锤权 + (0.12 + 蓄力颤) * (1 - 起步抬锤权);
      目标盆歪Z = Math.sin(t * 7.2) * 0.12 * 起步抬锤权 + Math.cos(t * 32) * 0.04 * (1 - 起步抬锤权);
      目标腰倾X = (-0.08 * 起步抬锤权) + (0.16 + Math.sin(t * 34) * 0.05) * (1 - 起步抬锤权);
      目标腰歪Z = Math.sin(t * 7.2) * 0.08 * 起步抬锤权;
      目标腰转Y = sideS * 0.38 + 热身转 * 起步抬锤权;
      锤撑着地 = 起步抬锤权 < 0.25;
    } else if (是急刹) {
      // 急刹车放锤方式：花盆往后仰死，树身狠狠后拽拉住插进前方路面的大铁锤阻停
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
    } else if (是攻击) {
      // 跳起来回旋锤：蓄力蹲下扭身 -> 腾空三百六十度甩锤猛抡 -> 落地回正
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

    const 盆歪Z = this.盆歪弹簧.更新(Math.max(-0.55, Math.min(0.55, 目标盆歪Z)), dt, 620, 32, 0.65);
    const 盆倾X = this.盆倾弹簧.更新(Math.max(-0.55, Math.min(0.55, 目标盆倾X)), dt, 1500, 48, 0.65);
    const 腰倾X = this.腰倾弹簧.更新(Math.max(-0.70, Math.min(0.76, 目标腰倾X)), dt, 1500, 48, 0.85);
    const 腰歪Z = this.腰歪弹簧.更新(Math.max(-0.45, Math.min(0.45, 目标腰歪Z)), dt, 720, 34, 0.70);
    const 腰转Y = this.腰转弹簧.更新(Math.max(-1.45, Math.min(1.45, 目标腰转Y)), dt, 1600, 50, 1.45);

    this.花盆摇枢.rotation.set(盆倾X, 0, 盆歪Z);
    this.树干腰枢.position.y = (是打晕 ? 0.46 : 0.60) * k;
    this.树干胸枢.rotation.set(腰倾X, 腰转Y, 腰歪Z);

    // 2. 在花盆总枢水平地面坐标系里定死锤头与握点，确保急刹前插/倒车前撑/漂移外撇擦地/正跑后推/滞空御风永不浮空穿模！
    let 锤伸长 = 1.0;
    let 锤头放大 = 1.0;
    const 换边避障 = Math.max(0, 1 - Math.abs(sideS) / 0.85);
    const 由握算锤_斜撑 = (gx: number, gz: number, dx: number, dz: number, hy: number, 用长 = 有效撑长) => {
      const horizSq = dx * dx + dz * dz;
      const dy = Math.sqrt(Math.max(0.25 * k * k, 用长 * 用长 - horizSq));
      _树目标握点_盆.set(gx, hy + dy, gz);
      _树目标锤头_盆.set(gx + dx, hy, gz + dz);
    };

    const 特写动作中 = 是空中滞空 || 是打晕 || 是撞车 || 是冲线 || 是飞天 || 是攻击 || (是起步 && 起步抬锤权 > 0.05);

    if (是空中滞空) {
      // 滞空动作：双手提锤举到身前上方，跟着转向和风势在半空划弧抓平衡，随时准备落地再一锤狠砸地面！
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
    } else if (是起步) {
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
    } else if (是急刹) {
      // 急刹车放锤方式：长锤狠狠前斜插进前方路面当撬棍刹车桩！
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
      // 冲线欢呼：右手捏住长锤中段当花棍在身前划8字狂飙猛转，左手高高抛举晃拳欢呼！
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
    } else if (是攻击) {
      // 跳起来回旋锤：大锤高平举甩开并拉长放大，随花盆整周360度横扫四周！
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
    if (!特写动作中 || 是起步) {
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
    const 风压 = (是空中滞空 ? 0.62 : Math.min(0.56, 跑动速度 / 55)) + (加速中 || 有氨气加速 || 是飞天 ? 0.34 : 0);
    const 冠呼吸 = Math.sin(t * 2.8) * 0.028;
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
      this.冠下层枢.rotation.set(Math.sin(t * 5.2) * (0.02 + 风压 * 0.04), 0, -侧偏 * 0.06);
      this.冠中层枢.rotation.set(-风压 * 0.10 + Math.sin(t * 6.0 + 0.7) * (0.03 + 风压 * 0.05), 0, -侧偏 * 0.09);
      this.冠顶层枢.rotation.set(-风压 * 0.15 + Math.cos(t * 6.8) * (0.04 + 风压 * 0.07), 0, -侧偏 * 0.13);
    }

    const 眨期 = t % 3.4;
    const 眨眼缩 = 眨期 > 3.22 && !是打晕 && !是冲线 ? Math.max(0.12, 1 - Math.sin(((眨期 - 3.22) / 0.18) * Math.PI) * 0.88) : 1.0;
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

    if (是飞天) {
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
    } else if (是起步) {
      总高Y += Math.abs(Math.sin(t * 14)) * 0.08 * k * 起步抬锤权 + Math.abs(Math.sin(t * 36)) * 0.03 * k * (1 - 起步抬锤权);
    } else if (是攻击) {
      总高Y += 攻跃高 * 0.78 * k;
    }
    if (重创.激活) 总高Y += 重创.扁压 * 0.20 * k;

    const 攻横X = 是攻击 ? 攻向 * 0.22 * 攻出击 * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.24 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.38 * 重创.包络 : 0;
    const 冲Z = (是大喷 || 有氨气加速) ? 0.24 * k : 是双喷 ? 0.14 * k : 是小喷 ? 0.08 * k : 0;

    this.花盆总枢.position.set(复横X + 攻横X + 创横X, 总高Y, 冲Z + 盆移Z);
    this.花盆总枢.rotation.set(0, 复转Y + 创转Y + 攻回旋Y, 0);
    if (重创.激活) {
      this.花盆总枢.scale.set(1 + 重创.扁压 * 0.24, 1 - 重创.扁压 * 0.24, 1 + 重创.扁压 * 0.14);
    } else if (是攻击) {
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

    // 5. 盆底与铁锹刃尖双触地擦火花控制（抬锹前伸悬空摆臂时不误判触地）
    if (this.漂移触点组.length >= 2) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是复位 && !是攻击 && 窜跃Y < 0.08 * k;
      this.漂移触点组[1].贴地 =
        !是否腾空 && !是复位 && !是攻击 && (锤撑着地 || 是急刹 || 是漂移态);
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
        const 后飘速 = !环境 || 速度 < 8 ? 10.5 : 3.6;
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

    const 触发残影 = (有氨气加速 || 加速中 || 是飞天) && !是急刹 && !是打晕 && !是撞车;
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

// ------------------------------------------
// 14. 漂浮大脑袋高精度实现 (一颗飘在半空的巨大人头，浓密立体发型 + 标致五官 + 鲜活大表情)
// ------------------------------------------
const _人头向量1 = new THREE.Vector3();
const _人头向量2 = new THREE.Vector3();
const _人头四元数 = new THREE.Quaternion();

let 缓存大脑袋肤质纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋肤质纹理(): THREE.CanvasTexture {
  if (缓存大脑袋肤质纹理) return 缓存大脑袋肤质纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#ffe8d6');
  grad.addColorStop(0.30, '#fcd7ba');
  grad.addColorStop(0.65, '#f6c59f');
  grad.addColorStop(0.88, '#e3aa82');
  grad.addColorStop(1.0, '#bd7d58');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // SphereGeometry 正前脸在 u = 0.25 (x = 128)，加一点柔和额鼻光与脸颊暖晕
  const 脸柔光 = ctx.createRadialGradient(128, 220, 16, 128, 230, 110);
  脸柔光.addColorStop(0, 'rgba(255, 248, 240, 0.34)');
  脸柔光.addColorStop(1, 'rgba(255, 248, 240, 0)');
  ctx.fillStyle = 脸柔光;
  ctx.fillRect(0, 80, 256, 300);

  const 颈底影 = ctx.createLinearGradient(0, 445, 0, 512);
  颈底影.addColorStop(0, 'rgba(110, 52, 30, 0)');
  颈底影.addColorStop(1, 'rgba(72, 28, 16, 0.45)');
  ctx.fillStyle = 颈底影;
  ctx.fillRect(0, 445, 512, 67);

  缓存大脑袋肤质纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋肤质纹理.wrapS = THREE.RepeatWrapping;
  缓存大脑袋肤质纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存大脑袋肤质纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋肤质纹理;
}

let 缓存大脑袋秀发纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋秀发纹理(): THREE.CanvasTexture {
  if (缓存大脑袋秀发纹理) return 缓存大脑袋秀发纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfcac6';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 5) {
    const shade = 178 + Math.floor(Math.sin(x * 0.22) * 34 + Math.cos(x * 0.53) * 20);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, 0, 3, 512);
  }
  const 发高光 = ctx.createLinearGradient(0, 50, 0, 260);
  发高光.addColorStop(0, 'rgba(255,255,255,0)');
  发高光.addColorStop(0.48, 'rgba(255,255,255,0.40)');
  发高光.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = 发高光;
  ctx.fillRect(0, 50, 512, 210);

  缓存大脑袋秀发纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋秀发纹理.wrapS = THREE.RepeatWrapping;
  缓存大脑袋秀发纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存大脑袋秀发纹理.repeat.set(3, 1);
  缓存大脑袋秀发纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋秀发纹理;
}

let 缓存大脑袋虹膜纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋虹膜纹理(): THREE.CanvasTexture {
  if (缓存大脑袋虹膜纹理) return 缓存大脑袋虹膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#140b06';
  ctx.fillRect(0, 0, 256, 256);

  const irisGrad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
  irisGrad.addColorStop(0.0, '#0d0704');
  irisGrad.addColorStop(0.36, '#874c22');
  irisGrad.addColorStop(0.74, '#47240c');
  irisGrad.addColorStop(0.92, '#1c0e06');
  irisGrad.addColorStop(1.0, '#100703');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(236, 174, 98, 0.36)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44);
    ctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    ctx.stroke();
  }

  ctx.fillStyle = '#070709';
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(88, 84, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(162, 160, 10, 0, Math.PI * 2);
  ctx.fill();

  缓存大脑袋虹膜纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋虹膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋虹膜纹理;
}

let 缓存大脑袋眩晕眼纹理: THREE.CanvasTexture | null = null;
function 获取大脑袋眩晕眼纹理(): THREE.CanvasTexture {
  if (缓存大脑袋眩晕眼纹理) return 缓存大脑袋眩晕眼纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#141418';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let t = 0; t < Math.PI * 6.4; t += 0.14) {
    const r = t * 5.6;
    const x = 128 + Math.cos(t) * r;
    const y = 128 + Math.sin(t) * r;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  缓存大脑袋眩晕眼纹理 = new THREE.CanvasTexture(canvas);
  缓存大脑袋眩晕眼纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大脑袋眩晕眼纹理;
}

// 全头唯一基准轮廓函数：头颅、发冠壳、五官贴脸锚点、每根发束全部由同一轮廓推导，彻底杜绝五官陷进肉里或头发缩进头壳里
function 求人头轮廓点(nx: number, ny: number, nz: number, k: number, 出向量: [number, number, number]) {
  let sx = 0.78;
  const sy = 0.96;
  let sz = 0.86;

  if (ny < 0) {
    const low = Math.min(1, -ny);
    sx = 0.78 - 0.33 * Math.pow(low, 1.55);
    sz = 0.86 - 0.24 * Math.pow(low, 1.65);
    if (low > 0.78) {
      const neckT = (low - 0.78) / 0.22;
      sx = sx * (1 - neckT * 0.28);
      sz = sz * (1 - neckT * 0.24);
    }
  } else {
    sx += Math.sin(Math.min(1, ny / 0.75) * Math.PI) * 0.03;
  }

  const x = nx * sx;
  let y = ny * sy;
  let z = nz * sz;

  if (nz > 0.22) {
    const brow =
      Math.exp(-Math.pow((ny - 0.29) / 0.11, 2)) *
      Math.exp(-Math.pow((Math.abs(nx) - 0.28) / 0.26, 2)) *
      nz;
    z += brow * 0.034;

    const eyeL = Math.exp(-(Math.pow((nx - 0.33) / 0.17, 2) + Math.pow((ny - 0.14) / 0.14, 2))) * nz;
    const eyeR = Math.exp(-(Math.pow((nx + 0.33) / 0.17, 2) + Math.pow((ny - 0.14) / 0.14, 2))) * nz;
    z -= (eyeL + eyeR) * 0.056;

    const cheekL = Math.exp(-(Math.pow((nx - 0.38) / 0.22, 2) + Math.pow((ny + 0.08) / 0.15, 2))) * nz;
    const cheekR = Math.exp(-(Math.pow((nx + 0.38) / 0.22, 2) + Math.pow((ny + 0.08) / 0.15, 2))) * nz;
    z += (cheekL + cheekR) * 0.028;

    const chin = Math.exp(-(Math.pow(nx / 0.24, 2) + Math.pow((ny + 0.62) / 0.16, 2))) * Math.max(0, nz);
    z += chin * 0.048;
  }

  if (nz < -0.15) {
    const backOcc = Math.exp(-Math.pow((ny - 0.14) / 0.34, 2)) * (-nz);
    z -= backOcc * 0.045;
    if (ny < -0.45) {
      const nape = Math.min(1, (-ny - 0.45) / 0.45) * (-nz);
      z += nape * 0.14;
    }
  }

  if (y < -0.84) {
    y = -0.84 + (y + 0.84) * 0.48;
  }

  出向量[0] = x * k;
  出向量[1] = y * k;
  出向量[2] = z * k;
}

// 给定正脸期望的 (x, y)，精确反算出头颅前表面的 Z 坐标，让眉毛/鼻翼/嘴唇/红晕零误差贴在脸上
function 求前脸表面点(目标X: number, 目标Y: number, k: number): [number, number, number] {
  const tx = 目标X / k;
  const ty = 目标Y / k;
  let nx = Math.max(-0.92, Math.min(0.92, tx / 0.78));
  let ny = Math.max(-0.92, Math.min(0.92, ty / 0.96));
  const out: [number, number, number] = [0, 0, 0];
  for (let iter = 0; iter < 5; iter++) {
    const r2 = nx * nx + ny * ny;
    const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
    求人头轮廓点(nx, ny, nz, 1.0, out);
    nx = Math.max(-0.95, Math.min(0.95, nx + (tx - out[0]) * 1.15));
    ny = Math.max(-0.95, Math.min(0.95, ny + (ty - out[1]) * 0.95));
  }
  const r2 = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
  求人头轮廓点(nx, ny, nz, k, out);
  return out;
}

function 创建精致人头几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 48, 38);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    求人头轮廓点(pos.getX(i), pos.getY(i), pos.getZ(i), k, p);
    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// 厚实立体外包发冠壳：严格包裹头顶、两侧及后脑勺外侧，边缘平滑收进刘海和鬓角之下，绝不出现锯齿破面
function 创建发冠壳几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 52, 40);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    求人头轮廓点(nx, ny, nz, k, p);

    const 额发际线Y = 0.44 - 0.07 * Math.exp(-Math.pow(nx / 0.22, 2)) - 0.26 * Math.pow(Math.min(1, Math.abs(nx) / 0.74), 2);
    const 侧后发缘Y = nz > 0.08 ? 额发际线Y : nz > -0.22 ? -0.14 : -0.60;
    const 混合缘Y =
      nz > 0.22
        ? 额发际线Y
        : nz > -0.22
          ? 侧后发缘Y + ((nz + 0.22) / 0.44) * (额发际线Y - 侧后发缘Y)
          : -0.60;

    const rawT = Math.max(0, Math.min(1, (ny - 混合缘Y) / 0.20));
    let 头发权重 = rawT * rawT * (3 - 2 * rawT);

    // 给左右耳朵留出避让凹口
    const 耳距 = Math.hypot((Math.abs(nx) - 0.90) / 0.24, (ny - 0.02) / 0.25, (nz + 0.02) / 0.28);
    if (耳距 < 1.0) {
      头发权重 *= Math.max(0, Math.pow(耳距, 2.2));
    }

    // 头发权重=0时轻微退到皮肤内 0.015*k，头发区则实打实外鼓 0.075..0.145*k
    const 蓬松 = 0.078 + 0.062 * Math.max(0, ny) + 0.036 * Math.max(0, -nz);
    const 发波 = Math.sin(Math.atan2(nx, nz) * 12 + ny * 5.5) * 0.015;
    const 外移 = (-0.016 + (蓬松 + 发波 + 0.016) * 头发权重) * k;
    p[0] += nx * 外移;
    p[1] += ny * 外移 * 1.04;
    p[2] += nz * 外移;

    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// 沿着人头球面轨迹放样的立体蓬松发束（扁椭圆横截面 + 法线严格朝外 + 绝不倒刺穿模）
function 创建贴头弧形发束几何(
  方向点组: [number, number, number][],
  外浮组: number[],
  半宽: number,
  半厚: number,
  k: number,
  局部偏移?: [number, number, number]
): THREE.BufferGeometry {
  const 弧点 = 方向点组.map(([dx, dy, dz], idx) => {
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    const p: [number, number, number] = [0, 0, 0];
    求人头轮廓点(nx, ny, nz, k, p);
    const lift = 外浮组[idx] * k;
    return new THREE.Vector3(
      p[0] + nx * lift - (局部偏移 ? 局部偏移[0] * k : 0),
      p[1] + ny * lift - (局部偏移 ? 局部偏移[1] * k : 0),
      p[2] + nz * lift - (局部偏移 ? 局部偏移[2] * k : 0)
    );
  });

  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 14;
  const 环段 = 10;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 头心偏移 = 局部偏移 ? new THREE.Vector3(-局部偏移[0] * k, -局部偏移[1] * k, -局部偏移[2] * k) : new THREE.Vector3();
  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(中心).sub(头心偏移).normalize();
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const 轮廓缩放 = (0.72 + 0.34 * Math.sin(t * Math.PI * 0.65)) * (1 - Math.pow(t, 1.8));
    const rw = Math.max(0.002 * k, 半宽 * 轮廓缩放);
    const rh = Math.max(0.0015 * k, 半厚 * 轮廓缩放);

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * rw;
      const sa = Math.sin(a) * rh;
      位置.push(
        中心.x + 侧向.x * ca + 法向.x * sa,
        中心.y + 侧向.y * ca + 法向.y * sa,
        中心.z + 侧向.z * ca + 法向.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      // 经 T x N = B 验证：(a, b, a+1) 严格保证法线朝发束外侧
      索引.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 精确贴合前脸曲面放样的立体人鼻（鼻梁根、鼻头、鼻翼边缘全嵌入皮肤内 0.018*k，零漂浮零破缝）
function 创建雕塑人鼻几何(k: number): THREE.BufferGeometry {
  const NU = 14;
  const NS = 16;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU; // 0 = 眉心鼻根, 0.72 = 鼻尖, 1.0 = 鼻底收进人中
    const y = (0.17 - u * 0.325) * k;
    let 突Z = 0;
    let 半宽 = 0.055 * k;
    if (u < 0.72) {
      const a = u / 0.72;
      突Z = (0.012 + Math.pow(a, 0.9) * 0.168) * k;
      半宽 = (0.050 + Math.pow(a, 1.55) * 0.072) * k;
    } else {
      const a = (u - 0.72) / 0.28;
      突Z = 0.180 * Math.cos(a * Math.PI * 0.5) * k;
      半宽 = (0.122 - a * 0.056) * k;
    }
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1;
      const x = s * 半宽;
      const baseP = 求前脸表面点(x, y, k);
      const 鼻翼微鼓 = u > 0.52 && u < 0.88 ? Math.sin(((u - 0.52) / 0.36) * Math.PI) * Math.exp(-Math.pow((Math.abs(s) - 0.65) / 0.26, 2)) * 0.022 * k : 0;
      const c = Math.max(0, Math.cos(s * Math.PI * 0.5));
      const z = baseP[2] - 0.018 * k + 突Z * Math.pow(c, 0.85) + 鼻翼微鼓;
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j;
      const b = a + NS + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 完美贴合眼球弧度的球面虹膜罩
function 创建贴合虹膜罩几何(半径: number, 角半张: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 22, 12, 0, Math.PI * 2, 0, 角半张);
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const maxR = 半径 * Math.sin(角半张);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, 0.5 + x / (2 * maxR), 0.5 + y / (2 * maxR));
  }
  uv.needsUpdate = true;
  return geo;
}

function 创建弧形眼皮几何(半径: number, 是下眼皮: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(半径, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
  if (是下眼皮) {
    geo.rotateZ(Math.PI);
  }
  return geo;
}

// 严格贴合前脸曲面的弧形眉毛
function 创建贴脸眉毛几何(k: number, sx: number, 锚点: [number, number, number]): THREE.BufferGeometry {
  const 点表: THREE.Vector3[] = [];
  for (const [dx, dy] of [
    [-sx * 0.12, -0.012],
    [-sx * 0.02, 0.022],
    [sx * 0.08, 0.014],
    [sx * 0.145, -0.024],
  ]) {
    const p = 求前脸表面点(锚点[0] + dx * k, 锚点[1] + dy * k, k);
    点表.push(new THREE.Vector3(p[0] - 锚点[0], p[1] - 锚点[1], p[2] - 锚点[2] + 0.018 * k));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(点表), 14, 0.026 * k, 8, false);
}

// 严格贴合嘴部脸颊弧度的嘴唇弧管
function 创建贴脸嘴弧管几何(半宽: number, 管粗: number, 拱高: number, 嘴心Y: number, 嘴心Z: number, k: number): THREE.BufferGeometry {
  const 点表: THREE.Vector3[] = [];
  for (const s of [-1, -0.5, 0, 0.5, 1]) {
    const x = s * 半宽;
    const dy = (1 - 1.4 * s * s) * 拱高;
    const p = 求前脸表面点(x, 嘴心Y + dy, k);
    点表.push(new THREE.Vector3(x, dy, p[2] - 嘴心Z + 0.016 * k));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(点表), 18, 管粗, 8, false);
}

// 弧形弯牙排（绝不用方砖块）
function 创建弧形牙排几何(半宽: number, 高: number, 嘴心Y: number, 嘴心Z: number, k: number): THREE.BufferGeometry {
  const 弧线 = new THREE.CatmullRomCurve3(
    [-0.95, -0.45, 0, 0.45, 0.95].map((s) => {
      const x = s * 半宽;
      const p = 求前脸表面点(x, 嘴心Y, k);
      return new THREE.Vector3(x, 0, p[2] - 嘴心Z + 0.008 * k);
    })
  );
  const geo = new THREE.TubeGeometry(弧线, 12, 高 * 0.5, 8, false);
  geo.scale(1, 1.3, 0.55);
  return geo;
}

interface 大脑袋残影单元 {
  mesh: THREE.Group;
  头材: THREE.MeshBasicMaterial;
  发材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  总缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

interface 表情目标态 {
  眉高: number;
  眉倾: number;
  眉前探: number;
  上睑闭: number;
  下睑抬: number;
  眼皮倾: number;
  瞳缩: number;
  瞳看X: number;
  瞳看Y: number;
  斗鸡: number;
  下巴张: number;
  下巴歪Z: number;
  嘴撅: number;
  嘴笑宽: number;
  腮鼓: number;
  红晕度: number;
  鼻孔张: number;
  鼻红度: number;
  舌伸: number;
  舌甩: number;
  舌歪: number;
  青筋显: number;
  汗滴显: number;
  眩晕显: number;
  头看偏Y: number;
  头仰X: number;
  头歪Z: number;
  左眨闭: number;
  右眨闭: number;
}

export class 漂浮大脑袋模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 头飘枢!: THREE.Group;
  private 头本体枢!: THREE.Group;
  private 头颅网!: THREE.Mesh;
  private 顶风发枢!: THREE.Group;
  private 左眉枢!: THREE.Group;
  private 右眉枢!: THREE.Group;
  private 左眼枢!: THREE.Group;
  private 右眼枢!: THREE.Group;
  private 左瞳枢!: THREE.Group;
  private 右瞳枢!: THREE.Group;
  private 左上眼皮!: THREE.Mesh;
  private 右上眼皮!: THREE.Mesh;
  private 左下眼皮!: THREE.Mesh;
  private 右下眼皮!: THREE.Mesh;
  private 左眩晕眼!: THREE.Mesh;
  private 右眩晕眼!: THREE.Mesh;
  private 鼻子网!: THREE.Mesh;
  private 鼻材!: THREE.MeshStandardMaterial;
  private 左腮帮!: THREE.Mesh;
  private 右腮帮!: THREE.Mesh;
  private 左红晕!: THREE.Mesh;
  private 右红晕!: THREE.Mesh;
  private 红晕材!: THREE.MeshBasicMaterial;
  private 嘴巴总枢!: THREE.Group;
  private 嘴腔片!: THREE.Mesh;
  private 上牙排!: THREE.Mesh;
  private 下牙排!: THREE.Mesh;
  private 上唇枢!: THREE.Group;
  private 下唇枢!: THREE.Group;
  private 嘟嘴环!: THREE.Mesh;
  private 舌头枢!: THREE.Group;
  private 口水喷射组!: THREE.Group;
  private 主口水弹!: THREE.Mesh;
  private 口水丝!: THREE.Mesh;
  private 口水飞沫组: THREE.Mesh[] = [];
  private 口水飞沫偏置: { vx: number; vy: number; vz: number; s0: number; delay: number }[] = [];
  private 口水材!: THREE.MeshStandardMaterial;
  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 左青筋!: THREE.Group;
  private 右青筋!: THREE.Group;
  private 汗滴!: THREE.Mesh;
  private 喷气风环!: THREE.Mesh;
  private 喷气风材!: THREE.MeshBasicMaterial;
  private 眉锚L: [number, number, number] = [0, 0, 0];
  private 眉锚R: [number, number, number] = [0, 0, 0];
  private 嘴基准Z = 0;
  private 肤色RGB = new THREE.Color(0xf4c39c);
  private 鼻红RGB = new THREE.Color(0xef5b5b);

  private 残影队列: 大脑袋残影单元[] = [];
  private 残影采样计时 = 0;
  private 眨眼计时 = 0.28;
  private 眨眼时长 = 0;
  private 眨眼总长 = 0.19;
  private 连眨余次 = 1;
  private 眨眼计数 = 0;
  private 上帧静止等候 = false;
  private 冲线旋转角 = 0;
  private 表情态: 表情目标态 = {
    眉高: 0,
    眉倾: 0,
    眉前探: 0,
    上睑闭: -0.70,
    下睑抬: -0.45,
    眼皮倾: 0,
    瞳缩: 1,
    瞳看X: 0,
    瞳看Y: 0,
    斗鸡: 0,
    下巴张: 0.04,
    下巴歪Z: 0,
    嘴撅: 0,
    嘴笑宽: 1,
    腮鼓: 1,
    红晕度: 0.22,
    鼻孔张: 1,
    鼻红度: 0,
    舌伸: 0,
    舌甩: 0,
    舌歪: 0,
    青筋显: 0,
    汗滴显: 0,
    眩晕显: 0,
    头看偏Y: 0,
    头仰X: 0,
    头歪Z: 0,
    左眨闭: 0,
    右眨闭: 0,
  };
  private 惯性 = new 角色惯性器();

  constructor() {
    super('bighead', '漂浮大脑袋', '一颗飘在半空的巨大人头，顶着一头浓密碎发，五官表情跟着跑跳碰撞乱变');
    this.参数 = {
      体格大小: 1.0,
      悬浮高度: 1.0,
      表情夸张: 1.15,
      肤色: '#f4c39c',
      发色: '#261a14',
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '大脑袋尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '悬浮高度', 名称: '飘着离地高', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '表情夸张', 名称: '表情夸张度', 类型: '数字', 最小值: 0.6, 最大值: 1.6, 步长: 0.05, 默认值: 1.15 },
      { 键: '肤色', 名称: '皮肤颜色', 类型: '颜色', 默认值: '#f4c39c' },
      { 键: '发色', 名称: '头发眉毛色', 类型: '颜色', 默认值: '#261a14' },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    const 皮肤色值 = this.参数.肤色 || '#f4c39c';
    this.肤色RGB.set(皮肤hex或值(皮肤色值));

    const 肤材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB,
      map: 获取大脑袋肤质纹理(),
      roughness: 0.56,
      metalness: 0.02,
    });
    this.鼻材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(this.鼻红RGB, 0.12),
      roughness: 0.48,
      metalness: 0.02,
    });
    const 鼻孔材 = new THREE.MeshStandardMaterial({
      color: 0x3b1812,
      roughness: 0.9,
    });
    const 唇材 = new THREE.MeshStandardMaterial({
      color: 0xd46a64,
      roughness: 0.42,
      metalness: 0.03,
    });
    const 发材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#261a14',
      map: 获取大脑袋秀发纹理(),
      roughness: 0.48,
      metalness: 0.12,
    });
    const 眉材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#261a14',
      roughness: 0.70,
      metalness: 0.05,
    });
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x333333,
      emissiveIntensity: 0.24,
      roughness: 0.14,
      metalness: 0.02,
    });
    const 虹膜材 = new THREE.MeshBasicMaterial({
      map: 获取大脑袋虹膜纹理(),
    });
    const 眩晕材 = new THREE.MeshBasicMaterial({
      map: 获取大脑袋眩晕眼纹理(),
    });
    const 口腔材 = new THREE.MeshStandardMaterial({
      color: 0x3b0d14,
      roughness: 0.85,
    });
    const 牙齿材 = new THREE.MeshStandardMaterial({
      color: 0xfffdf6,
      roughness: 0.20,
      metalness: 0.04,
    });
    const 舌头材 = new THREE.MeshStandardMaterial({
      color: 0xf47284,
      roughness: 0.42,
      metalness: 0.02,
    });
    this.口水材 = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.14,
      transparent: true,
      opacity: 0.90,
    });
    const 脖底暗材 = new THREE.MeshStandardMaterial({
      color: 0x5c2b22,
      roughness: 0.85,
    });
    const 青筋材 = new THREE.MeshBasicMaterial({
      color: 0xef4444,
    });
    const 汗滴材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.红晕材 = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    // 1. 头飘枢 & 头本体枢（直接干干净净飘在半空，绝不放任何底座或地面圈）
    this.头飘枢 = new THREE.Group();
    this.头飘枢.position.set(0, 1.44 * 浮高 * k, 0);
    this.总枢.add(this.头飘枢);

    this.头本体枢 = new THREE.Group();
    this.头飘枢.add(this.头本体枢);

    // 3. 统一平滑人头主轮廓（无缝下颌与下巴，不拼多余球块）
    this.头颅网 = new THREE.Mesh(创建精致人头几何(k), 肤材);
    this.头颅网.castShadow = true;
    this.头颅网.receiveShadow = true;
    this.头本体枢.add(this.头颅网);

    const 颈底托 = new THREE.Mesh(new THREE.CircleGeometry(0.28 * k, 20), 脖底暗材);
    颈底托.rotation.x = Math.PI * 0.5;
    颈底托.position.set(0, -0.87 * k, 0.01 * k);
    this.头本体枢.add(颈底托);

    // 4. 整套浓密立体三维发型（外包发冠壳 + 贴头弧形斜分刘海 + 两鬓 + 后脑两层蓬松发束 + 顶风飘发）
    const 发壳 = new THREE.Mesh(创建发冠壳几何(k), 发材);
    发壳.castShadow = true;
    发壳.receiveShadow = true;
    this.头本体枢.add(发壳);

    // 前额斜分碎刘海（六股贴着头壳表面弧度垂落额前，盖住发际线边缘又清晰露出眉毛和眼睛）
    const 前刘海配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.18, 0.72, 0.62], [0.06, 0.60, 0.76], [-0.04, 0.46, 0.85]], 外浮: [0.10, 0.09, 0.045], 宽: 0.145, 厚: 0.065 },
      { 路径: [[0.24, 0.68, 0.58], [0.18, 0.56, 0.72], [0.10, 0.43, 0.82]], 外浮: [0.10, 0.085, 0.045], 宽: 0.140, 厚: 0.062 },
      { 路径: [[0.04, 0.74, 0.62], [-0.10, 0.61, 0.75], [-0.22, 0.45, 0.80]], 外浮: [0.105, 0.09, 0.045], 宽: 0.150, 厚: 0.065 },
      { 路径: [[-0.14, 0.70, 0.60], [-0.29, 0.54, 0.70], [-0.42, 0.36, 0.72]], 外浮: [0.095, 0.085, 0.045], 宽: 0.145, 厚: 0.062 },
      { 路径: [[0.34, 0.62, 0.56], [0.46, 0.48, 0.64], [0.56, 0.31, 0.62]], 外浮: [0.095, 0.085, 0.045], 宽: 0.135, 厚: 0.060 },
      { 路径: [[-0.36, 0.58, 0.54], [-0.52, 0.40, 0.56], [-0.62, 0.22, 0.48]], 外浮: [0.095, 0.08, 0.045], 宽: 0.135, 厚: 0.058 },
    ];
    for (const cfg of 前刘海配置) {
      const 束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      束.castShadow = true;
      this.头本体枢.add(束);
    }

    // 两侧鬓角与耳后垂发（贴合脸颊与太阳穴下缘，左右脸轮廓干净利落）
    for (const sx of [-1, 1]) {
      const 鬓前 = new THREE.Mesh(
        创建贴头弧形发束几何(
          [
            [sx * 0.66, 0.34, 0.36],
            [sx * 0.74, 0.16, 0.28],
            [sx * 0.72, -0.06, 0.24],
          ],
          [0.08, 0.065, 0.032],
          0.115,
          0.052,
          k
        ),
        发材
      );
      鬓前.castShadow = true;
      this.头本体枢.add(鬓前);

      const 耳后 = new THREE.Mesh(
        创建贴头弧形发束几何(
          [
            [sx * 0.72, 0.28, -0.18],
            [sx * 0.70, 0.02, -0.28],
            [sx * 0.60, -0.28, -0.34],
          ],
          [0.09, 0.085, 0.05],
          0.155,
          0.072,
          k
        ),
        发材
      );
      耳后.castShadow = true;
      this.头本体枢.add(耳后);
    }

    // 后脑勺与后颈双层厚实立体发梢（追尾视角看过去是一整颗蓬松饱满、发丝分明的帅气人头后脑）
    const 后脑配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      // 上层后脑波浪发束
      { 路径: [[0.0, 0.66, -0.68], [0.0, 0.34, -0.88], [0.0, 0.02, -0.94]], 外浮: [0.13, 0.14, 0.11], 宽: 0.24, 厚: 0.095 },
      { 路径: [[0.30, 0.62, -0.64], [0.36, 0.30, -0.82], [0.34, -0.02, -0.84]], 外浮: [0.125, 0.135, 0.105], 宽: 0.22, 厚: 0.090 },
      { 路径: [[-0.30, 0.62, -0.64], [-0.36, 0.30, -0.82], [-0.34, -0.02, -0.84]], 外浮: [0.125, 0.135, 0.105], 宽: 0.22, 厚: 0.090 },
      // 下层后颈收束发尾
      { 路径: [[0.0, 0.08, -0.92], [0.0, -0.24, -0.86], [0.0, -0.58, -0.68]], 外浮: [0.12, 0.11, 0.07], 宽: 0.22, 厚: 0.088 },
      { 路径: [[0.26, 0.06, -0.86], [0.28, -0.24, -0.78], [0.22, -0.54, -0.62]], 外浮: [0.115, 0.105, 0.068], 宽: 0.19, 厚: 0.082 },
      { 路径: [[-0.26, 0.06, -0.86], [-0.28, -0.24, -0.78], [-0.22, -0.54, -0.62]], 外浮: [0.115, 0.105, 0.068], 宽: 0.19, 厚: 0.082 },
      { 路径: [[0.52, 0.04, -0.72], [0.50, -0.22, -0.64], [0.40, -0.48, -0.52]], 外浮: [0.105, 0.095, 0.062], 宽: 0.17, 厚: 0.076 },
      { 路径: [[-0.52, 0.04, -0.72], [-0.50, -0.22, -0.64], [-0.40, -0.48, -0.52]], 外浮: [0.105, 0.095, 0.062], 宽: 0.17, 厚: 0.076 },
    ];
    for (const cfg of 后脑配置) {
      const 后束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      后束.castShadow = true;
      this.头本体枢.add(后束);
    }

    // 头顶随风翻涌的蓬松发冠簇（跑跳大喷时会跟着迎风向后摆浪）
    const 顶枢锚: [number, number, number] = [0, 0.88, 0.06];
    this.顶风发枢 = new THREE.Group();
    this.顶风发枢.position.set(顶枢锚[0] * k, 顶枢锚[1] * k, 顶枢锚[2] * k);
    this.头本体枢.add(this.顶风发枢);
    const 顶发配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.0, 0.90, 0.20], [0.02, 0.94, -0.14], [0.02, 0.80, -0.52]], 外浮: [0.12, 0.22, 0.16], 宽: 0.18, 厚: 0.085 },
      { 路径: [[0.20, 0.86, 0.18], [0.24, 0.88, -0.16], [0.22, 0.74, -0.50]], 外浮: [0.11, 0.19, 0.14], 宽: 0.16, 厚: 0.078 },
      { 路径: [[-0.20, 0.86, 0.18], [-0.24, 0.88, -0.16], [-0.22, 0.74, -0.50]], 外浮: [0.11, 0.19, 0.14], 宽: 0.16, 厚: 0.078 },
      { 路径: [[0.05, 0.94, 0.05], [0.08, 0.98, -0.22], [0.10, 0.90, -0.46]], 外浮: [0.15, 0.28, 0.22], 宽: 0.13, 厚: 0.070 },
    ];
    for (const cfg of 顶发配置) {
      const 顶束 = new THREE.Mesh(创建贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k, 顶枢锚), 发材);
      顶束.castShadow = true;
      this.顶风发枢.add(顶束);
    }

    // 5. 左右大眼睛（炯炯有神完全睁开、明亮白眼仁 + 大虹膜高光 + 贴边睫毛）
    const 造眼球 = (sx: number) => {
      const eyeSurf = 求前脸表面点(sx * 0.28 * k, 0.14 * k, k);
      const 眼枢 = new THREE.Group();
      眼枢.position.set(eyeSurf[0], eyeSurf[1], eyeSurf[2] - 0.052 * k);
      眼枢.rotation.y = sx * 0.15;
      this.头本体枢.add(眼枢);

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.156 * k, 22, 16), 眼白材);
      眼白.scale.set(1.02, 1.06, 0.80);
      眼枢.add(眼白);

      const 瞳枢 = new THREE.Group();
      眼枢.add(瞳枢);

      const 虹膜壳 = new THREE.Mesh(创建贴合虹膜罩几何(0.158 * k, 0.60), 虹膜材);
      虹膜壳.scale.set(1.02, 1.06, 0.80);
      瞳枢.add(虹膜壳);

      const 上皮 = new THREE.Mesh(创建弧形眼皮几何(0.165 * k, false), 肤材);
      上皮.scale.set(1.03, 1.07, 0.83);
      const 睫毛线 = new THREE.Mesh(new THREE.TorusGeometry(0.165 * k, 0.010 * k, 6, 20, Math.PI), 眉材);
      睫毛线.rotation.x = Math.PI * 0.5;
      睫毛线.position.y = Math.cos(Math.PI * 0.45) * 0.165 * k;
      睫毛线.scale.setScalar(Math.sin(Math.PI * 0.45));
      上皮.add(睫毛线);
      眼枢.add(上皮);

      const 下皮 = new THREE.Mesh(创建弧形眼皮几何(0.163 * k, true), 肤材);
      下皮.scale.set(1.02, 1.06, 0.82);
      眼枢.add(下皮);

      const 眩晕片 = new THREE.Mesh(new THREE.CircleGeometry(0.142 * k, 20), 眩晕材);
      眩晕片.position.set(0, 0, 0.138 * k);
      眩晕片.visible = false;
      眼枢.add(眩晕片);

      return { 眼枢, 瞳枢, 上皮, 下皮, 眩晕片 };
    };
    const 左眼组 = 造眼球(1);
    const 右眼组 = 造眼球(-1);
    this.左眼枢 = 左眼组.眼枢;
    this.右眼枢 = 右眼组.眼枢;
    this.左瞳枢 = 左眼组.瞳枢;
    this.右瞳枢 = 右眼组.瞳枢;
    this.左上眼皮 = 左眼组.上皮;
    this.右上眼皮 = 右眼组.上皮;
    this.左下眼皮 = 左眼组.下皮;
    this.右下眼皮 = 右眼组.下皮;
    this.左眩晕眼 = 左眼组.眩晕片;
    this.右眩晕眼 = 右眼组.眩晕片;

    // 6. 紧贴眉骨曲面的弧形浓眉
    this.眉锚L = 求前脸表面点(0.285 * k, 0.34 * k, k);
    this.眉锚R = 求前脸表面点(-0.285 * k, 0.34 * k, k);
    const 造眉毛 = (sx: number, 锚点: [number, number, number]) => {
      const 眉枢 = new THREE.Group();
      眉枢.position.set(锚点[0], 锚点[1], 锚点[2]);
      眉枢.add(new THREE.Mesh(创建贴脸眉毛几何(k, sx, 锚点), 眉材));
      this.头本体枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, this.眉锚L);
    this.右眉枢 = 造眉毛(-1, this.眉锚R);

    // 7. 贴脸雕刻流畅人鼻 + 两个小巧鼻孔点
    this.鼻子网 = new THREE.Mesh(创建雕塑人鼻几何(k), this.鼻材);
    this.鼻子网.castShadow = true;
    const 鼻尖表 = 求前脸表面点(0, -0.095 * k, k);
    for (const sx of [-1, 1]) {
      const 鼻孔点 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * k, 8, 6), 鼻孔材);
      鼻孔点.scale.set(1.25, 0.65, 0.8);
      鼻孔点.position.set(sx * 0.042 * k, -0.126 * k, 鼻尖表[2] + 0.048 * k);
      this.鼻子网.add(鼻孔点);
    }
    this.头本体枢.add(this.鼻子网);

    // 8. 严密贴合下脸曲率的嘴巴总枢（绝不陷进脸皮，也绝不生硬凸一块）
    const 嘴心Y = -0.34 * k;
    const 嘴心表 = 求前脸表面点(0, 嘴心Y, k);
    this.嘴基准Z = 嘴心表[2];
    this.嘴巴总枢 = new THREE.Group();
    this.嘴巴总枢.position.set(0, 嘴心Y, this.嘴基准Z);
    this.头本体枢.add(this.嘴巴总枢);

    this.嘴腔片 = new THREE.Mesh(new THREE.SphereGeometry(0.175 * k, 18, 14), 口腔材);
    this.嘴腔片.scale.set(1.10, 0.14, 0.20);
    this.嘴腔片.position.set(0, 0, -0.004 * k);
    this.嘴巴总枢.add(this.嘴腔片);

    this.上牙排 = new THREE.Mesh(创建弧形牙排几何(0.13 * k, 0.042 * k, 嘴心Y, this.嘴基准Z, k), 牙齿材);
    this.上牙排.position.set(0, 0.055 * k, 0.008 * k);
    this.上牙排.visible = false;
    this.嘴巴总枢.add(this.上牙排);

    this.下牙排 = new THREE.Mesh(创建弧形牙排几何(0.115 * k, 0.038 * k, 嘴心Y, this.嘴基准Z, k), 牙齿材);
    this.下牙排.position.set(0, -0.058 * k, 0.004 * k);
    this.下牙排.visible = false;
    this.嘴巴总枢.add(this.下牙排);

    this.舌头枢 = new THREE.Group();
    this.舌头枢.position.set(0, -0.04 * k, 0.012 * k);
    const 舌片 = new THREE.Mesh(new THREE.SphereGeometry(0.095 * k, 12, 10), 舌头材);
    舌片.scale.set(1.02, 0.34, 1.32);
    舌片.position.set(0, 0, 0.068 * k);
    this.舌头枢.add(舌片);
    this.舌头枢.visible = false;
    this.嘴巴总枢.add(this.舌头枢);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.add(new THREE.Mesh(创建贴脸嘴弧管几何(0.178 * k, 0.022 * k, 0.016 * k, 嘴心Y, this.嘴基准Z, k), 唇材));
    this.嘴巴总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.add(new THREE.Mesh(创建贴脸嘴弧管几何(0.168 * k, 0.024 * k, -0.024 * k, 嘴心Y, this.嘴基准Z, k), 唇材));
    this.嘴巴总枢.add(this.下唇枢);

    this.嘟嘴环 = new THREE.Mesh(new THREE.TorusGeometry(0.068 * k, 0.024 * k, 10, 20), 唇材);
    this.嘟嘴环.position.set(0, 0, 0.024 * k);
    this.嘟嘴环.visible = false;
    this.嘴巴总枢.add(this.嘟嘴环);

    // 吐口水立体弹道与飞沫水珠（随嘴巴朝左或朝右狠狠喷出去）
    this.口水喷射组 = new THREE.Group();
    this.口水喷射组.position.set(0, 0, 0.04 * k);
    this.口水喷射组.visible = false;
    this.嘴巴总枢.add(this.口水喷射组);

    this.主口水弹 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 12, 10), this.口水材);
    this.口水喷射组.add(this.主口水弹);

    const 口水丝几 = new THREE.CylinderGeometry(0.014 * k, 0.036 * k, 1.0 * k, 8);
    口水丝几.rotateX(Math.PI * 0.5);
    this.口水丝 = new THREE.Mesh(口水丝几, this.口水材);
    this.口水喷射组.add(this.口水丝);

    this.口水飞沫组 = [];
    this.口水飞沫偏置 = [
      { vx: 0.22, vy: 0.16, vz: 0.96, s0: 0.056, delay: 0.00 },
      { vx: -0.20, vy: 0.14, vz: 0.94, s0: 0.050, delay: 0.03 },
      { vx: 0.12, vy: -0.10, vz: 1.04, s0: 0.044, delay: 0.05 },
      { vx: -0.14, vy: -0.06, vz: 1.00, s0: 0.048, delay: 0.02 },
      { vx: 0.30, vy: 0.02, vz: 0.88, s0: 0.038, delay: 0.06 },
      { vx: -0.28, vy: 0.05, vz: 0.90, s0: 0.040, delay: 0.04 },
      { vx: 0.06, vy: 0.24, vz: 0.92, s0: 0.036, delay: 0.07 },
      { vx: -0.05, vy: -0.18, vz: 0.86, s0: 0.042, delay: 0.08 },
      { vx: 0.18, vy: 0.10, vz: 0.78, s0: 0.032, delay: 0.10 },
      { vx: -0.16, vy: 0.12, vz: 0.80, s0: 0.034, delay: 0.09 },
    ];
    for (const cfg of this.口水飞沫偏置) {
      const 滴 = new THREE.Mesh(new THREE.SphereGeometry(cfg.s0 * k, 8, 6), this.口水材);
      this.口水喷射组.add(滴);
      this.口水飞沫组.push(滴);
    }

    // 9. 仅吹气或蓄力吐口水时才鼓出双腮 + 贴脸淡红晕
    const 腮锚L = 求前脸表面点(0.39 * k, -0.22 * k, k);
    const 腮锚R = 求前脸表面点(-0.39 * k, -0.22 * k, k);
    const 腮几 = new THREE.SphereGeometry(0.18 * k, 14, 12);
    this.左腮帮 = new THREE.Mesh(腮几, 肤材);
    this.左腮帮.position.set(腮锚L[0] - 0.04 * k, 腮锚L[1], 腮锚L[2] - 0.06 * k);
    this.左腮帮.visible = false;
    this.右腮帮 = new THREE.Mesh(腮几, 肤材);
    this.右腮帮.position.set(腮锚R[0] + 0.04 * k, 腮锚R[1], 腮锚R[2] - 0.06 * k);
    this.右腮帮.visible = false;
    this.头本体枢.add(this.左腮帮, this.右腮帮);

    const 红晕锚L = 求前脸表面点(0.41 * k, -0.08 * k, k);
    const 红晕锚R = 求前脸表面点(-0.41 * k, -0.08 * k, k);
    const 红晕几 = new THREE.SphereGeometry(0.13 * k, 12, 10);
    this.左红晕 = new THREE.Mesh(红晕几, this.红晕材);
    this.左红晕.scale.set(1.20, 0.64, 0.16);
    this.左红晕.position.set(红晕锚L[0], 红晕锚L[1], 红晕锚L[2] - 0.005 * k);
    this.左红晕.rotation.y = 0.56;
    this.右红晕 = new THREE.Mesh(红晕几, this.红晕材);
    this.右红晕.scale.set(1.20, 0.64, 0.16);
    this.右红晕.position.set(红晕锚R[0], 红晕锚R[1], 红晕锚R[2] - 0.005 * k);
    this.右红晕.rotation.y = -0.56;
    this.头本体枢.add(this.左红晕, this.右红晕);

    // 10. 贴合侧颅外侧的立体人耳（稳稳露在脸颊外侧，正面和后面都清晰可见）
    const 造耳朵 = (sx: number) => {
      const 耳枢 = new THREE.Group();
      耳枢.position.set(sx * 0.785 * k, 0.01 * k, -0.02 * k);
      耳枢.rotation.y = -sx * 0.28;

      const 外轮 = new THREE.Mesh(new THREE.TorusGeometry(0.145 * k, 0.044 * k, 10, 18), 肤材);
      外轮.scale.set(0.75, 1.24, 0.62);
      外轮.rotation.y = Math.PI * 0.5;
      外轮.castShadow = true;
      耳枢.add(外轮);

      const 耳窝 = new THREE.Mesh(new THREE.SphereGeometry(0.10 * k, 12, 10), this.鼻材);
      耳窝.scale.set(0.36, 1.05, 0.74);
      耳窝.position.set(-sx * 0.012 * k, 0, 0.01 * k);
      耳枢.add(耳窝);

      const 耳垂 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 10, 8), 肤材);
      耳垂.scale.set(0.78, 1.04, 0.80);
      耳垂.position.set(sx * 0.008 * k, -0.15 * k, 0.01 * k);
      耳枢.add(耳垂);

      this.头本体枢.add(耳枢);
      return 耳枢;
    };
    this.左耳枢 = 造耳朵(1);
    this.右耳枢 = 造耳朵(-1);

    // 11. 漫画暴起青筋 + 惊恐大汗滴 + 吹气冲击风环
    const 造青筋 = (sx: number) => {
      const p = 求前脸表面点(sx * 0.44 * k, 0.44 * k, k);
      const 筋组 = new THREE.Group();
      筋组.position.set(p[0], p[1], p[2] + 0.04 * k);
      筋组.rotation.set(-0.22, sx * 0.52, 0);
      const 筋片 = new THREE.BoxGeometry(0.082 * k, 0.022 * k, 0.022 * k);
      for (const ang of [0.35, Math.PI * 0.5 + 0.35, Math.PI + 0.35, Math.PI * 1.5 + 0.35]) {
        const 叉 = new THREE.Mesh(筋片, 青筋材);
        叉.rotation.z = ang;
        叉.position.set(Math.cos(ang) * 0.04 * k, Math.sin(ang) * 0.04 * k, 0);
        筋组.add(叉);
      }
      筋组.visible = false;
      this.头本体枢.add(筋组);
      return 筋组;
    };
    this.左青筋 = 造青筋(1);
    this.右青筋 = 造青筋(-1);

    const 汗锚 = 求前脸表面点(-0.60 * k, 0.28 * k, k);
    this.汗滴 = new THREE.Mesh(new THREE.ConeGeometry(0.056 * k, 0.18 * k, 10), 汗滴材);
    this.汗滴.position.set(汗锚[0] - 0.02 * k, 汗锚[1], 汗锚[2] + 0.04 * k);
    this.汗滴.rotation.set(0, 0, -0.16);
    this.汗滴.visible = false;
    this.头本体枢.add(this.汗滴);

    this.喷气风材 = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.喷气风环 = new THREE.Mesh(new THREE.TorusGeometry(0.15 * k, 0.022 * k, 8, 20), this.喷气风材);
    this.喷气风环.position.set(0, 嘴心Y, this.嘴基准Z + 0.14 * k);
    this.喷气风环.visible = false;
    this.头本体枢.add(this.喷气风环);

    // 12. 尾气挂点组
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 尾点 = new THREE.Object3D();
      尾点.position.set(sx * 0.28 * k, -0.66 * k, -0.58 * k);
      this.头飘枢.add(尾点);
      this.尾气挂点组.push(尾点);
    }

    // 13. 占位禁轨迹触点（保持贴地为 false 且无火花无烟，彻底屏蔽默认双轮车辙与烟尘）
    const 空挂点 = new THREE.Object3D();
    this.总枢.add(空挂点);
    this.漂移触点组 = [
      {
        键后缀: 'bighead-none',
        挂点: 空挂点,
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

    // 14. 加速残影池
    this.构建大脑袋残影队列(k);
  }

  private 构建大脑袋残影队列(k: number) {
    this.残影队列 = [];
    const 影头几 = 创建精致人头几何(k);
    const 影发几 = 创建发冠壳几何(k);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 头材 = new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0, depthWrite: false });
      const 发材 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false });
      影组.add(new THREE.Mesh(影头几, 头材));
      影组.add(new THREE.Mesh(影发几, 发材));
      影组.visible = false;
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        头材,
        发材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        总缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.38,
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    const 夸张 = Number(this.参数.表情夸张) || 1.15;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 是空中滞空 = !!环境?.是否腾空 && !是飞天 && !是复位 && !是打晕 && !是撞车 && !是冲线 && !是攻击;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷 || 是双喷;

    const 是倒车 =
      (!!环境?.是否倒车 || 速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !加速中;
    const 漂移角量 = Math.abs(环境?.漂移侧滑角 ?? 0);
    const 漂移度 =
      !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是倒车
        ? 环境?.是否漂移
          ? 1.0
          : Math.min(1.0, Math.max(0, (漂移角量 - 0.12) / 0.28))
        : 0;

    const 速度比 = Math.min(2.0, Math.abs(有效速度) / 36);
    const 重创 = this.步进重创状态(dt);

    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻横移 = 0;
    let 攻甩头 = 0;
    let 攻鼓腮 = 1.0;
    let 攻撅嘴 = 0;
    let 攻笑宽 = 1.0;
    let 攻仰角 = 0;
    if (是攻击) {
      if (攻相01 < 0.22) {
        // 蓄力嘬腮含口水：略微蓄势歪头，双腮猛鼓
        const a = 攻相01 / 0.22;
        攻横移 = -攻向 * 0.14 * a;
        攻甩头 = 攻向 * 0.45 * a;
        攻鼓腮 = 1.0 + 0.42 * a;
        攻撅嘴 = 0.72 * a;
        攻仰角 = 0.08 * a;
      } else if (攻相01 < 0.72) {
        // 狠狠拧头朝左或朝右把大口水喷出去
        const a = (攻相01 - 0.22) / 0.50;
        const  snap = Math.min(1, a / 0.22);
        攻横移 = 攻向 * (-0.14 + snap * 0.58);
        攻甩头 = 攻向 * (0.45 + snap * 1.05);
        攻鼓腮 = Math.max(0.88, 1.42 - snap * 0.54);
        攻撅嘴 = 1.0;
        攻仰角 = -0.10;
      } else {
        // 吐完贼笑回正
        const a = (攻相01 - 0.72) / 0.28;
        const 退 = 1 - a * a;
        攻横移 = 攻向 * 0.44 * 退;
        攻甩头 = 攻向 * 1.50 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.24;
      }
    }

    const 是静止等候 = (this.当前动作 === '趴着不动' && Math.abs(有效速度) <= 2.5) || 是起步;
    if (是静止等候 && !this.上帧静止等候) {
      this.眨眼计时 = Math.min(this.眨眼计时, 0.24);
      this.连眨余次 = 1;
    }
    this.上帧静止等候 = 是静止等候;

    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼总长 = 是静止等候 ? 0.20 : 0.17;
      this.眨眼时长 = this.眨眼总长;
      if (是静止等候) {
        if (this.连眨余次 > 0) {
          this.连眨余次 -= 1;
          this.眨眼计时 = this.眨眼总长 + 0.11;
        } else {
          this.眨眼计数 += 1;
          this.连眨余次 = this.眨眼计数 % 2 === 0 ? 1 : 0;
          this.眨眼计时 = 1.05 + (Math.sin(t * 5.7) + 1) * 0.22;
        }
      } else {
        this.连眨余次 = 0;
        this.眨眼计时 = 1.7 + (Math.sin(t * 7.3) + 1) * 0.85;
      }
    }
    let 眨眼量 = 0;
    if (this.眨眼时长 > 0) {
      this.眨眼时长 = Math.max(0, this.眨眼时长 - dt);
      const p = Math.sin((this.眨眼时长 / Math.max(0.05, this.眨眼总长)) * Math.PI);
      眨眼量 = Math.min(1, Math.pow(Math.max(0, p), 0.68) * 1.12);
    }

    if (是冲线) {
      this.冲线旋转角 += dt * (7.8 + Math.sin(t * 6.0) * 1.4);
    } else if (this.冲线旋转角 !== 0) {
      const twopi = Math.PI * 2;
      let 余角 = this.冲线旋转角 % twopi;
      if (余角 > Math.PI) 余角 -= twopi;
      else if (余角 < -Math.PI) 余角 += twopi;
      this.表情态.头看偏Y += 余角;
      this.冲线旋转角 = 0;
    }

    let 眉高 = 0;
    let 眉倾 = 0;
    let 眉前探 = 0;
    let 上睑闭 = -0.70;
    let 下睑抬 = -0.45;
    let 眼皮倾 = 0;
    let 瞳缩 = 1.0;
    let 瞳看X = 侧偏 * 0.34;
    let 瞳看Y = 0;
    let 斗鸡 = 0;
    let 下巴张 = 0.04;
    let 下巴歪Z = 0;
    let 嘴撅 = 0;
    let 嘴笑宽 = 1.0;
    let 腮鼓 = 1.0;
    let 红晕度 = 0.18;
    let 鼻孔张 = 1.0;
    let 鼻红度 = 0.12;
    let 舌伸 = 0;
    let 舌甩 = 0;
    let 舌歪 = 0;
    let 青筋显 = 0;
    let 汗滴显 = 0;
    let 眩晕显 = 0;
    let 头看偏Y = 侧偏 * 0.42;
    let 头仰X = 0;
    let 头歪Z = -侧偏 * 0.20;
    let 左眨闭 = 眨眼量;
    let 右眨闭 = 眨眼量;

    if (重创.激活) {
      上睑闭 = 0.22;
      下睑抬 = 0.18;
      眼皮倾 = -0.32;
      眉高 = -0.04;
      眉倾 = -0.44;
      下巴张 = 0.28 + Math.abs(重创.震波) * 0.20;
      下巴歪Z = 重创.推向 * 0.15;
      腮鼓 = 1.18;
      青筋显 = 1;
      鼻红度 = 0.72;
      头仰X = -0.24 * 重创.包络;
      头歪Z = 重创.推向 * 0.38 * 重创.包络;
    } else if (是打晕) {
      眩晕显 = 1;
      上睑闭 = -0.82;
      下睑抬 = -0.52;
      眉高 = 0.04;
      眉倾 = 0.28;
      下巴张 = 0.62 + Math.sin(t * 9) * 0.08;
      下巴歪Z = Math.sin(t * 7) * 0.16;
      嘴笑宽 = 0.82;
      舌伸 = 0.85;
      舌歪 = 0.42;
      舌甩 = Math.sin(t * 11) * 0.18;
      头看偏Y = Math.sin(t * 5.2) * 0.55;
      头歪Z = Math.cos(t * 6.4) * 0.34;
      头仰X = Math.sin(t * 4.4) * 0.22;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是撞车) {
      上睑闭 = 0.24;
      下睑抬 = 0.20;
      眼皮倾 = -0.34;
      眉高 = -0.04;
      眉倾 = -0.46;
      下巴张 = 0.22 + Math.abs(Math.sin(t * 22)) * 0.14;
      下巴歪Z = Math.sin(t * 18) * 0.14;
      腮鼓 = 1.16;
      红晕度 = 0.48;
      青筋显 = 1;
      鼻红度 = 0.78;
      头看偏Y = Math.sin(t * 14) * 0.35;
      头歪Z = Math.sin(t * 17) * 0.30;
    } else if (是急刹) {
      上睑闭 = -0.94;
      下睑抬 = -0.60;
      眉高 = 0.08;
      眉倾 = 0.32;
      瞳缩 = 0.48;
      瞳看Y = 0.10;
      下巴张 = 0.56;
      嘴撅 = 0.86;
      嘴笑宽 = 0.72;
      汗滴显 = 1;
      鼻孔张 = 1.18;
      头仰X = -0.32;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是攻击) {
      上睑闭 = 攻相01 < 0.22 ? -0.36 : -0.58;
      下睑抬 = -0.14;
      眼皮倾 = 0.22;
      眉高 = -0.03;
      眉倾 = -0.46;
      眉前探 = 0.025;
      瞳缩 = 0.74;
      瞳看X = 攻向 * 0.48;
      下巴张 = 0.05;
      嘴撅 = 攻撅嘴;
      嘴笑宽 = 攻笑宽;
      腮鼓 = 攻鼓腮;
      红晕度 = 0.42;
      鼻孔张 = 1.18;
      青筋显 = 攻相01 >= 0.22 && 攻相01 < 0.72 ? 1 : 0;
      头看偏Y = 攻甩头;
      头仰X = 攻仰角;
      头歪Z = -攻向 * 0.12;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是大喷 || (有氨气 && !是双喷)) {
      上睑闭 = -0.92;
      下睑抬 = -0.56;
      眉高 = 0.03;
      眉倾 = -0.52;
      眉前探 = 0.03;
      瞳缩 = 0.54;
      下巴张 = 0.80 + Math.sin(t * 28) * 0.06;
      嘴笑宽 = 1.22;
      腮鼓 = 0.92;
      鼻孔张 = 1.24;
      鼻红度 = 0.72;
      红晕度 = 0.50;
      舌伸 = 1.0;
      舌甩 = Math.sin(t * 36) * 0.45;
      青筋显 = 1;
      头仰X = 0.20;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是双喷) {
      const 律 = Math.sin(t * 7.5);
      const 鼓相 = Math.max(0, 律);
      上睑闭 = -0.56;
      下睑抬 = -0.26;
      眼皮倾 = 0.20;
      眉高 = -0.03;
      眉倾 = -0.38;
      瞳缩 = 0.82;
      瞳看X = Math.sin(t * 3.2) * 0.22 + 侧偏 * 0.26;
      下巴张 = 0.12 + (1 - 鼓相) * 0.34;
      嘴撅 = 鼓相 * 0.78;
      嘴笑宽 = 1.16 - 鼓相 * 0.22;
      腮鼓 = 1.0 + 鼓相 * 0.24;
      鼻孔张 = 1.12;
      鼻红度 = 0.42;
      红晕度 = 0.44;
      头看偏Y = Math.sin(t * 2.2) * 0.32 + 侧偏 * 0.45;
      头仰X = 0.14;
    } else if (是小喷) {
      上睑闭 = -0.48;
      下睑抬 = -0.20;
      眉高 = -0.02;
      眉倾 = -0.34;
      瞳缩 = 0.84;
      下巴张 = 0.04;
      嘴撅 = 1.0;
      嘴笑宽 = 0.70;
      腮鼓 = 1.28;
      红晕度 = 0.52;
      鼻孔张 = 1.15;
      鼻红度 = 0.42;
      头仰X = 0.12;
    } else if (是冲线) {
      const 媚眼 = Math.sin(t * 4.5);
      上睑闭 = -0.72;
      下睑抬 = -0.14;
      眉高 = 0.09;
      眉倾 = 0.26;
      瞳缩 = 1.18;
      下巴张 = 0.68 + Math.sin(t * 15) * 0.12;
      嘴笑宽 = 1.34;
      腮鼓 = 1.08;
      红晕度 = 0.96;
      鼻红度 = 0.46;
      舌伸 = 0.42;
      舌甩 = Math.sin(t * 16) * 0.18;
      左眨闭 = 媚眼 > 0.56 ? Math.min(1, ((媚眼 - 0.56) / 0.44) * 1.15) : 0;
      右眨闭 = 媚眼 < -0.56 ? Math.min(1, ((-媚眼 - 0.56) / 0.44) * 1.15) : 0;
      头看偏Y = 0;
      头仰X = -0.16 + Math.sin(t * 10.5) * 0.14;
      头歪Z = Math.sin(t * 6.8) * 0.25;
    } else if (是倒车) {
      上睑闭 = -0.56;
      下睑抬 = -0.24;
      眉高 = 0.04;
      眉倾 = 0.16;
      瞳缩 = 0.92;
      瞳看X = -侧偏 * 0.32;
      下巴张 = 0.04;
      嘴撅 = 0.46;
      汗滴显 = 0.7;
      头看偏Y = (侧偏 >= 0 ? 1 : -1) * 2.48;
      头仰X = -0.10;
      头歪Z = 0.14;
    } else if (是飞天 || 是空中滞空) {
      上睑闭 = -0.84;
      下睑抬 = -0.54;
      眉高 = 0.07;
      眉倾 = 0.20;
      瞳看Y = -0.24;
      下巴张 = 0.16;
      嘴撅 = 0.72;
      腮鼓 = 1.04;
      红晕度 = 0.32;
      头仰X = -0.18;
      头歪Z = Math.sin(t * 3.4) * 0.14;
    } else if (是起步) {
      上睑闭 = -0.64;
      下睑抬 = -0.34;
      眼皮倾 = 0.18;
      眉高 = -0.03;
      眉倾 = -0.34;
      斗鸡 = 0.08;
      下巴张 = 0.10;
      腮鼓 = 1.15;
      红晕度 = 0.52;
      鼻红度 = 0.38;
      头仰X = 0.12 + Math.sin(t * 28) * 0.04;
    } else if (this.当前动作 === '拐弯歪身子' || 漂移度 > 0.2 || Math.abs(侧偏) > 0.18) {
      const 弯向 = Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : 1;
      上睑闭 = -0.64;
      下睑抬 = -0.34;
      眼皮倾 = 0.18;
      眉高 = -0.02;
      眉倾 = -0.30;
      瞳看X = 弯向 * 0.44;
      下巴张 = 0.16 + 漂移度 * 0.16;
      下巴歪Z = -弯向 * 0.08;
      嘴笑宽 = 1.16;
      腮鼓 = 1.06;
      红晕度 = 0.38;
      头看偏Y = 弯向 * (0.48 + 漂移度 * 0.28);
      头歪Z = -弯向 * (0.24 + 漂移度 * 0.18);
    } else if (有效速度 > 2.5) {
      上睑闭 = -0.72;
      下睑抬 = -0.46;
      眉倾 = -0.14;
      下巴张 = 0.08 + Math.sin(t * 6.5) * 0.03;
      头看偏Y = 侧偏 * 0.36;
      头仰X = Math.min(0.16, 速度比 * 0.08);
    } else {
      const 环顾 = Math.sin(t * 1.15);
      上睑闭 = -0.72;
      下睑抬 = -0.46;
      眉高 = Math.sin(t * 1.7) * 0.018;
      眉倾 = Math.sin(t * 1.3) * 0.12;
      瞳看X = 环顾 * 0.40;
      瞳看Y = Math.sin(t * 2.1) * 0.12;
      下巴张 = 0.04 + Math.max(0, Math.sin(t * 1.8)) * 0.05;
      嘴撅 = Math.max(0, Math.sin(t * 0.9)) * 0.26;
      头看偏Y = 环顾 * 0.52;
      头歪Z = Math.sin(t * 1.15) * 0.09;
    }

    眉高 *= 夸张;
    眉倾 *= 夸张;
    下巴张 = Math.min(0.92, 下巴张 * (0.68 + 夸张 * 0.32));
    红晕度 = Math.min(1.0, 红晕度 * 夸张);

    const 态 = this.表情态;
    const rate = 1 - Math.exp(-(是攻击 || 是大喷 || 重创.激活 ? 26 : 14) * dt);
    const lerpV = (cur: number, tgt: number) => cur + (tgt - cur) * rate;
    态.眉高 = lerpV(态.眉高, 眉高);
    态.眉倾 = lerpV(态.眉倾, 眉倾);
    态.眉前探 = lerpV(态.眉前探, 眉前探);
    态.上睑闭 = lerpV(态.上睑闭, 上睑闭);
    态.下睑抬 = lerpV(态.下睑抬, 下睑抬);
    态.眼皮倾 = lerpV(态.眼皮倾, 眼皮倾);
    态.瞳缩 = lerpV(态.瞳缩, 瞳缩);
    态.瞳看X = lerpV(态.瞳看X, 瞳看X);
    态.瞳看Y = lerpV(态.瞳看Y, 瞳看Y);
    态.斗鸡 = lerpV(态.斗鸡, 斗鸡);
    态.下巴张 = lerpV(态.下巴张, 下巴张);
    态.下巴歪Z = lerpV(态.下巴歪Z, 下巴歪Z);
    态.嘴撅 = lerpV(态.嘴撅, 嘴撅);
    态.嘴笑宽 = lerpV(态.嘴笑宽, 嘴笑宽);
    态.腮鼓 = lerpV(态.腮鼓, 腮鼓);
    态.红晕度 = lerpV(态.红晕度, 红晕度);
    态.鼻孔张 = lerpV(态.鼻孔张, 鼻孔张);
    态.鼻红度 = lerpV(态.鼻红度, 鼻红度);
    态.舌伸 = lerpV(态.舌伸, 舌伸);
    态.舌甩 = lerpV(态.舌甩, 舌甩);
    态.舌歪 = lerpV(态.舌歪, 舌歪);
    态.青筋显 = lerpV(态.青筋显, 青筋显);
    态.汗滴显 = lerpV(态.汗滴显, 汗滴显);
    态.眩晕显 = lerpV(态.眩晕显, 眩晕显);
    态.头看偏Y = lerpV(态.头看偏Y, 头看偏Y);
    态.头仰X = lerpV(态.头仰X, 头仰X);
    态.头歪Z = lerpV(态.头歪Z, 头歪Z);
    态.左眨闭 = 左眨闭;
    态.右眨闭 = 右眨闭;

    const 地面Y = 获取局部地面高度(0, 0, 环境);
    const 飘波 =
      是冲线
        ? Math.abs(Math.sin(t * 8.4)) * 0.62 * k
        : Math.sin(t * (加速中 ? 6.8 : 3.1)) * (加速中 ? 0.08 : 0.11) * k;
    const 撞震偏移X = 是撞车 ? Math.sin(t * 28) * 0.14 * k : 0;
    const 撞震偏移Y = 是撞车 ? Math.abs(Math.sin(t * 22)) * 0.24 * k : 0;
    const 复高低 = 是复位 ? Math.sin(Math.min(1, 复相 / 0.72) * Math.PI) * 1.15 * k : 0;
    const 基础离地 = (1.44 * 浮高 + (是飞天 ? 0.42 : 0)) * k;

    this.头飘枢.position.set(
      (惯性态.离心甩 * 0.10 + 攻横移) * k + 撞震偏移X,
      地面Y + 基础离地 + 飘波 + 撞震偏移Y + 复高低 + 惯性态.垂压 * 0.16 * k,
      惯性态.纵拉 * 0.10 * k
    );

    const 冲线弹缩 = 是冲线 ? Math.sin(t * 16.8 - 0.65) * 0.08 : 0;
    const 弹压Y = Math.max(0.84, Math.min(1.20, 1 + 惯性态.垂压 * 0.12 - 重创.扁压 * 0.22 + 冲线弹缩));
    const 弹胀XZ = 1 / Math.sqrt(弹压Y);
    this.头飘枢.scale.set(
      弹胀XZ * (1 + 重创.扁压 * 0.16),
      弹压Y,
      弹胀XZ * (1 + Math.max(0, 惯性态.纵拉) * 0.08)
    );

    const 起步抖 = 是起步 ? Math.sin(t * 36) * 0.05 : 0;
    this.头本体枢.rotation.set(
      态.头仰X + 惯性态.纵拉 * 0.14 + 起步抖,
      态.头看偏Y + this.冲线旋转角 + (是复位 ? 复相 * Math.PI * 2 : 0),
      态.头歪Z - 惯性态.离心甩 * 0.14
    );

    // 眉毛贴脸移动倾角
    this.左眉枢.position.y = this.眉锚L[1] + 态.眉高 * k;
    this.右眉枢.position.y = this.眉锚R[1] + (态.眉高 + (是倒车 ? 0.04 : 0)) * k;
    this.左眉枢.position.z = this.眉锚L[2] + 态.眉前探 * k;
    this.右眉枢.position.z = this.眉锚R[2] + 态.眉前探 * k;
    this.左眉枢.rotation.z = 态.眉倾;
    this.右眉枢.rotation.z = -态.眉倾 + (是倒车 ? 0.16 : 0);

    const 眨L = Math.max(0, Math.min(1, 态.左眨闭));
    const 眨R = Math.max(0, Math.min(1, 态.右眨闭));
    const 左上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨L));
    const 右上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨R));
    const 左下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨L));
    const 右下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨R));
    this.左上眼皮.rotation.set(左上闭, 0, -态.眼皮倾);
    this.右上眼皮.rotation.set(右上闭, 0, 态.眼皮倾);
    this.左下眼皮.rotation.set(-左下抬, 0, 态.眼皮倾 * 0.65);
    this.右下眼皮.rotation.set(-右下抬, 0, -态.眼皮倾 * 0.65);

    // 驱动吐口水弹道与口水飞沫
    const 吐口水进度 = 是攻击 && 攻相01 >= 0.22 && 攻相01 < 0.72 ? (攻相01 - 0.22) / 0.50 : -1;
    if (吐口水进度 >= 0) {
      this.口水喷射组.visible = true;
      const u = 吐口水进度;
      const dist = (0.14 + Math.pow(u, 0.75) * 3.15) * k;
      const dropY = (0.16 * u - 0.85 * u * u) * k;
      this.主口水弹.position.set(0, dropY, dist);
      const splash = u > 0.78 ? 1 + (u - 0.78) * 3.2 : 1;
      this.主口水弹.scale.set(0.76 * splash, 0.76 * splash, (1.9 - u * 0.7) / splash);
      this.口水材.opacity = u < 0.72 ? 0.92 : Math.max(0, 0.92 * (1 - (u - 0.72) / 0.28));

      if (u < 0.45) {
        this.口水丝.visible = true;
        const 丝长 = Math.max(0.15, dist * 0.95);
        this.口水丝.position.set(0, dropY * 0.45, 丝长 * 0.5);
        this.口水丝.scale.set(1 - u * 1.4, 1 - u * 1.4, 丝长 / k);
      } else {
        this.口水丝.visible = false;
      }

      for (let i = 0; i < this.口水飞沫组.length; i++) {
        const 滴 = this.口水飞沫组[i];
        const cfg = this.口水飞沫偏置[i];
        const du = (u - cfg.delay) / (1 - cfg.delay);
        if (du <= 0 || du >= 1) {
          滴.visible = false;
        } else {
          滴.visible = true;
          const p = Math.pow(du, 0.8);
          滴.position.set(
            cfg.vx * p * 1.35 * k,
            (cfg.vy * p * 1.15 - 0.95 * du * du) * k,
            (0.08 + cfg.vz * p * 3.0) * k
          );
          滴.scale.set(1, 1, 1.45 - du * 0.4);
        }
      }
    } else {
      this.口水喷射组.visible = false;
    }

    this.左瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X - 态.斗鸡, 0);
    this.右瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X + 态.斗鸡, 0);
    this.左瞳枢.scale.set(态.瞳缩, 态.瞳缩, 1);
    this.右瞳枢.scale.set(态.瞳缩, 态.瞳缩, 1);

    const 显示眩晕 = 态.眩晕显 > 0.35;
    this.左眩晕眼.visible = 显示眩晕;
    this.右眩晕眼.visible = 显示眩晕;
    if (显示眩晕) {
      this.左眩晕眼.rotation.z = t * 14;
      this.右眩晕眼.rotation.z = -t * 14;
    }

    this.鼻子网.scale.set(态.鼻孔张, 1, 1);
    this.鼻材.color.copy(this.肤色RGB).lerp(this.鼻红RGB, 态.鼻红度);

    const 鼓差 = Math.max(0, 态.腮鼓 - 1.04);
    if (鼓差 > 0.01) {
      this.左腮帮.visible = true;
      this.右腮帮.visible = true;
      const sc = 0.56 + 鼓差 * 1.45;
      this.左腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
      this.右腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
    } else {
      this.左腮帮.visible = false;
      this.右腮帮.visible = false;
    }
    this.红晕材.opacity = 态.红晕度 * 0.45;

    const 张口度 = Math.max(0.03, 态.下巴张);
    const 显嘟嘴 = 态.嘴撅 > 0.30;
    this.嘟嘴环.visible = 显嘟嘴;
    this.上唇枢.visible = !显嘟嘴;
    this.下唇枢.visible = !显嘟嘴;

    if (显嘟嘴) {
      const p = 0.58 + 态.嘴撅 * 0.52;
      this.嘟嘴环.scale.set(p, p * (0.95 + Math.sin(t * 18) * 0.08), 1.15);
      this.嘴腔片.scale.set(0.42 * p, 0.34 * p, 0.22);
      this.上牙排.visible = false;
      this.下牙排.visible = false;
    } else {
      const 嘴宽 = 态.嘴笑宽;
      this.嘴腔片.scale.set(1.06 * 嘴宽, 0.14 + 张口度 * 0.88, 0.24);
      this.上唇枢.position.set(0, (0.015 + 张口度 * 0.042) * k, 0);
      this.上唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.position.set(0, (-0.018 - 张口度 * 0.145) * k, -张口度 * 0.025 * k);
      this.下唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.rotation.z = 态.下巴歪Z * 0.6;
      this.上牙排.visible = 张口度 > 0.22;
      this.上牙排.position.set(0, (0.026 + 张口度 * 0.035) * k, 0.008 * k);
      this.下牙排.visible = 张口度 > 0.36;
      this.下牙排.position.set(0, (-0.028 - 张口度 * 0.105) * k, 0.002 * k);
    }

    const 显舌头 = (态.舌伸 > 0.10 || 张口度 > 0.40) && !显嘟嘴;
    this.舌头枢.visible = 显舌头;
    if (显舌头) {
      this.舌头枢.position.set(0, (-0.038 - 张口度 * 0.055) * k, (0.012 + 态.舌伸 * 0.055) * k);
      this.舌头枢.rotation.set(0.18 + 态.舌甩 * 0.32, 态.舌甩 * 0.38, 态.舌歪);
    }

    const 吹气感 = Math.max(0, 态.嘴撅 * (加速中 ? 1.0 : 0.0));
    this.喷气风环.visible = 吹气感 > 0.25;
    if (this.喷气风环.visible) {
      const f = (t * 4.5) % 1;
      this.喷气风环.position.set(0, -0.34 * k, this.嘴基准Z + (0.12 + f * 0.58) * k);
      const rs = 0.55 + f * 1.1;
      this.喷气风环.scale.set(rs, rs, 1);
      this.喷气风材.opacity = (1 - f) * 吹气感 * 0.68;
    }

    const 耳扇 = 是冲线 ? Math.sin(t * 18) * 0.34 : Math.sin(t * 5.2) * 0.06;
    const 耳贴 = Math.min(0.35, 速度比 * 0.18);
    this.左耳枢.rotation.y = -0.28 - 耳贴 + 耳扇;
    this.右耳枢.rotation.y = 0.28 + 耳贴 - 耳扇;

    const 风压 = Math.min(0.62, 速度比 * 0.28 + (是大喷 ? 0.26 : 0));
    this.顶风发枢.rotation.x =
      -风压 +
      Math.sin(t * (是冲线 ? 16.8 : 9 + 速度比 * 11)) * (是冲线 ? 0.24 : 0.08 + 风压 * 0.16);
    this.顶风发枢.rotation.z = -侧偏 * 0.22 + Math.cos(t * 8.5) * 0.05;

    const 显青筋 = 态.青筋显 > 0.35;
    this.左青筋.visible = 显青筋;
    this.右青筋.visible = 显青筋;
    if (显青筋) {
      const pulse = 0.92 + Math.abs(Math.sin(t * 18)) * 0.30;
      this.左青筋.scale.set(pulse, pulse, pulse);
      this.右青筋.scale.set(pulse, pulse, pulse);
    }

    const 显汗 = 态.汗滴显 > 0.35;
    this.汗滴.visible = 显汗;
    if (显汗) {
      const drop = (t * 2.4) % 1;
      this.汗滴.position.y = (0.32 - drop * 0.26) * k;
      this.汗滴.scale.setScalar(0.8 + (1 - drop) * 0.35);
    }

    this.模型组.updateWorldMatrix(true, false);
    this.头飘枢.getWorldQuaternion(_人头四元数);
    _人头向量2.set(0, 0, -1).applyQuaternion(_人头四元数).normalize();

    for (let i = 0; i < this.残影队列.length; i++) {
      const g = this.残影队列[i];
      if (g.存活时间 < g.寿命) {
        g.存活时间 += dt;
        const 进度 = g.存活时间 / g.寿命;
        if (进度 >= 1) {
          g.mesh.visible = false;
        } else {
          g.mesh.visible = true;
          this.模型组.worldToLocal(_人头向量1.copy(g.世界坐标).addScaledVector(g.后移方向, 进度 * 1.45));
          g.mesh.position.copy(_人头向量1);
          g.mesh.quaternion.copy(g.世界四元数);
          const sc = 1 - 进度 * 0.20;
          g.mesh.scale.copy(g.总缩放).multiplyScalar(sc);
          const alpha = g.初始透明度 * Math.pow(1 - 进度, 1.5);
          g.头材.opacity = alpha;
          g.发材.opacity = alpha * 0.9;
        }
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线) {
      this.残影采样计时 += dt;
      const 间隔 = 是大喷 ? 0.028 : 是冲线 ? 0.036 : 0.042;
      if (this.残影采样计时 >= 间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.头飘枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_人头向量2, 0.22);
        this.头本体枢.getWorldQuaternion(可用.世界四元数);
        可用.总缩放.copy(this.头飘枢.scale);
        可用.后移方向.copy(_人头向量2);
        可用.头材.color.setHex(是冲线 ? 0xfacc15 : 是大喷 ? 0xf97316 : 0xfdba74);
        可用.发材.color.setHex(是冲线 ? 0xf472b6 : 是大喷 ? 0xfacc15 : 0x38bdf8);
        可用.初始透明度 = 是大喷 ? 0.42 : 是冲线 ? 0.34 : 0.30;
        可用.存活时间 = 0;
        可用.寿命 = 0.22;
      }
    }
  }
}

function 皮肤hex或值(值: string): string {
  return typeof 值 === 'string' && 值.startsWith('#') ? 值 : '#f4c39c';
}

// ------------------------------------------
// 15. 漂浮女脑袋高精度实现 (同系骨架轮廓，娇俏小脸 + 双马尾蝴蝶结 + 长翘睫毛 + 樱桃粉唇 + 飞吻爱心)
// ------------------------------------------
let 缓存女孩肤质纹理: THREE.CanvasTexture | null = null;
function 获取女孩肤质纹理(): THREE.CanvasTexture {
  if (缓存女孩肤质纹理) return 缓存女孩肤质纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#fff2eb');
  grad.addColorStop(0.32, '#ffe4d6');
  grad.addColorStop(0.68, '#ffd4c2');
  grad.addColorStop(0.90, '#f3b7a3');
  grad.addColorStop(1.0, '#cf8873');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const 脸柔光 = ctx.createRadialGradient(128, 224, 16, 128, 232, 124);
  脸柔光.addColorStop(0, 'rgba(255, 252, 248, 0.45)');
  脸柔光.addColorStop(1, 'rgba(255, 245, 242, 0)');
  ctx.fillStyle = 脸柔光;
  ctx.fillRect(0, 80, 256, 300);

  const 颈底影 = ctx.createLinearGradient(0, 448, 0, 512);
  颈底影.addColorStop(0, 'rgba(130, 58, 48, 0)');
  颈底影.addColorStop(1, 'rgba(92, 34, 28, 0.36)');
  ctx.fillStyle = 颈底影;
  ctx.fillRect(0, 448, 512, 64);

  缓存女孩肤质纹理 = new THREE.CanvasTexture(canvas);
  缓存女孩肤质纹理.wrapS = THREE.RepeatWrapping;
  缓存女孩肤质纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存女孩肤质纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存女孩肤质纹理;
}

let 缓存女孩虹膜纹理: THREE.CanvasTexture | null = null;
function 获取女孩虹膜纹理(): THREE.CanvasTexture {
  if (缓存女孩虹膜纹理) return 缓存女孩虹膜纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b0b24';
  ctx.fillRect(0, 0, 256, 256);

  const irisGrad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
  irisGrad.addColorStop(0.0, '#2a0f3b');
  irisGrad.addColorStop(0.38, '#9333ea');
  irisGrad.addColorStop(0.72, '#db2777');
  irisGrad.addColorStop(0.92, '#4c0519');
  irisGrad.addColorStop(1.0, '#1f0614');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 207, 232, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44);
    ctx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
    ctx.stroke();
  }

  ctx.fillStyle = '#0d0614';
  ctx.beginPath();
  ctx.arc(128, 128, 50, 0, Math.PI * 2);
  ctx.fill();

  // 下缘浅樱桃粉亮月牙反光
  ctx.fillStyle = 'rgba(253, 164, 175, 0.72)';
  ctx.beginPath();
  ctx.ellipse(128, 194, 48, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // 超大灵动眼眸高光 + 星星亮点
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(82, 82, 28, 22, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(170, 152, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(166, 90, 8, 0, Math.PI * 2);
  ctx.fill();

  缓存女孩虹膜纹理 = new THREE.CanvasTexture(canvas);
  缓存女孩虹膜纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存女孩虹膜纹理;
}

// 女孩头颅轮廓：骨架同源（等高宽比例接近），下颌更秀气尖俏、苹果肌微饱满、额眉骨柔顺圆润
function 求女孩头轮廓点(nx: number, ny: number, nz: number, k: number, 出向量: [number, number, number]) {
  let sx = 0.75;
  const sy = 0.95;
  let sz = 0.84;

  if (ny < 0) {
    const low = Math.min(1, -ny);
    sx = 0.75 - 0.37 * Math.pow(low, 1.42);
    sz = 0.84 - 0.25 * Math.pow(low, 1.55);
    if (low > 0.74) {
      const neckT = (low - 0.74) / 0.26;
      sx = sx * (1 - neckT * 0.30);
      sz = sz * (1 - neckT * 0.26);
    }
  } else {
    sx += Math.sin(Math.min(1, ny / 0.78) * Math.PI) * 0.025;
  }

  const x = nx * sx;
  let y = ny * sy;
  let z = nz * sz;

  if (nz > 0.20) {
    const brow =
      Math.exp(-Math.pow((ny - 0.31) / 0.12, 2)) *
      Math.exp(-Math.pow((Math.abs(nx) - 0.26) / 0.26, 2)) *
      nz;
    z += brow * 0.018;

    const eyeL = Math.exp(-(Math.pow((nx - 0.34) / 0.19, 2) + Math.pow((ny - 0.12) / 0.16, 2))) * nz;
    const eyeR = Math.exp(-(Math.pow((nx + 0.34) / 0.19, 2) + Math.pow((ny - 0.12) / 0.16, 2))) * nz;
    z -= (eyeL + eyeR) * 0.048;

    const cheekL = Math.exp(-(Math.pow((nx - 0.37) / 0.23, 2) + Math.pow((ny + 0.04) / 0.16, 2))) * nz;
    const cheekR = Math.exp(-(Math.pow((nx + 0.37) / 0.23, 2) + Math.pow((ny + 0.04) / 0.16, 2))) * nz;
    z += (cheekL + cheekR) * 0.036;

    const chin = Math.exp(-(Math.pow(nx / 0.20, 2) + Math.pow((ny + 0.63) / 0.15, 2))) * Math.max(0, nz);
    z += chin * 0.034;
  }

  if (nz < -0.15) {
    const backOcc = Math.exp(-Math.pow((ny - 0.14) / 0.36, 2)) * (-nz);
    z -= backOcc * 0.042;
    if (ny < -0.45) {
      const nape = Math.min(1, (-ny - 0.45) / 0.45) * (-nz);
      z += nape * 0.13;
    }
  }

  if (y < -0.83) {
    y = -0.83 + (y + 0.83) * 0.46;
  }

  出向量[0] = x * k;
  出向量[1] = y * k;
  出向量[2] = z * k;
}

function 求女孩前脸表面点(目标X: number, 目标Y: number, k: number): [number, number, number] {
  const tx = 目标X / k;
  const ty = 目标Y / k;
  let nx = Math.max(-0.92, Math.min(0.92, tx / 0.75));
  let ny = Math.max(-0.92, Math.min(0.92, ty / 0.95));
  const out: [number, number, number] = [0, 0, 0];
  for (let iter = 0; iter < 5; iter++) {
    const r2 = nx * nx + ny * ny;
    const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
    求女孩头轮廓点(nx, ny, nz, 1.0, out);
    nx = Math.max(-0.95, Math.min(0.95, nx + (tx - out[0]) * 1.15));
    ny = Math.max(-0.95, Math.min(0.95, ny + (ty - out[1]) * 0.95));
  }
  const r2 = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
  求女孩头轮廓点(nx, ny, nz, k, out);
  return out;
}

function 创建女孩头颅几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 48, 38);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    求女孩头轮廓点(pos.getX(i), pos.getY(i), pos.getZ(i), k, p);
    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建女孩发冠壳几何(k: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 52, 40);
  const pos = geo.attributes.position;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    求女孩头轮廓点(nx, ny, nz, k, p);

    const 额发际线Y = 0.45 - 0.08 * Math.exp(-Math.pow(nx / 0.20, 2)) - 0.24 * Math.pow(Math.min(1, Math.abs(nx) / 0.72), 2);
    const 侧后发缘Y = nz > 0.08 ? 额发际线Y : nz > -0.20 ? -0.18 : -0.72;
    const 混合缘Y =
      nz > 0.22
        ? 额发际线Y
        : nz > -0.20
          ? 侧后发缘Y + ((nz + 0.20) / 0.42) * (额发际线Y - 侧后发缘Y)
          : -0.72;

    const rawT = Math.max(0, Math.min(1, (ny - 混合缘Y) / 0.18));
    let 头发权重 = rawT * rawT * (3 - 2 * rawT);

    const 耳距 = Math.hypot((Math.abs(nx) - 0.90) / 0.22, (ny - 0.0) / 0.24, (nz + 0.02) / 0.26);
    if (耳距 < 1.0) {
      头发权重 *= Math.max(0, Math.pow(耳距, 2.2));
    }

    const 蓬松 = 0.084 + 0.068 * Math.max(0, ny) + 0.044 * Math.max(0, -nz);
    const 发波 = Math.sin(Math.atan2(nx, nz) * 14 + ny * 6.0) * 0.012;
    const 外移 = (-0.014 + (蓬松 + 发波 + 0.014) * 头发权重) * k;
    p[0] += nx * 外移;
    p[1] += ny * 外移 * 1.05;
    p[2] += nz * 外移;

    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建女孩贴头弧形发束几何(
  方向点组: [number, number, number][],
  外浮组: number[],
  半宽: number,
  半厚: number,
  k: number,
  收尖幂 = 1.65
): THREE.BufferGeometry {
  const 弧点 = 方向点组.map(([dx, dy, dz], idx) => {
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    const p: [number, number, number] = [0, 0, 0];
    求女孩头轮廓点(nx, ny, nz, k, p);
    const lift = 外浮组[idx] * k;
    return new THREE.Vector3(p[0] + nx * lift, p[1] + ny * lift, p[2] + nz * lift);
  });

  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 14;
  const 环段 = 10;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(中心).normalize();
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const 轮廓缩放 = (0.76 + 0.30 * Math.sin(t * Math.PI * 0.62)) * (1 - Math.pow(t, 收尖幂));
    const rw = Math.max(0.002 * k, 半宽 * 轮廓缩放);
    const rh = Math.max(0.0015 * k, 半厚 * 轮廓缩放);

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * rw;
      const sa = Math.sin(a) * rh;
      位置.push(
        中心.x + 侧向.x * ca + 法向.x * sa,
        中心.y + 侧向.y * ca + 法向.y * sa,
        中心.z + 侧向.z * ca + 法向.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      索引.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 女孩飘逸双马尾辫束（从绑发点向外下方甩垂，尾端自然翘卷，法线严格朝外）
function 创建女孩马尾辫几何(
  曲线点组: [number, number, number][],
  半径表: number[],
  k: number
): THREE.BufferGeometry {
  const 弧点 = 曲线点组.map((pt) => new THREE.Vector3(pt[0] * k, pt[1] * k, pt[2] * k));
  const 曲线 = new THREE.CatmullRomCurve3(弧点);
  const 长段 = 20;
  const 环段 = 12;
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];

  const 切向 = new THREE.Vector3();
  const 法向 = new THREE.Vector3();
  const 侧向 = new THREE.Vector3();
  const 上参照 = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= 长段; i++) {
    const t = i / 长段;
    const 中心 = 曲线.getPoint(t);
    曲线.getTangent(t, 切向).normalize();
    法向.copy(上参照);
    if (Math.abs(切向.dot(法向)) > 0.92) 法向.set(1, 0, 0);
    侧向.crossVectors(切向, 法向).normalize();
    法向.crossVectors(侧向, 切向).normalize();

    const idxF = t * (半径表.length - 1);
    const i0 = Math.min(半径表.length - 1, Math.floor(idxF));
    const i1 = Math.min(半径表.length - 1, i0 + 1);
    const r = (半径表[i0] + (半径表[i1] - 半径表[i0]) * (idxF - i0)) * k;

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * 0.86;
      位置.push(
        中心.x + 侧向.x * ca + 法向.x * sa,
        中心.y + 侧向.y * ca + 法向.y * sa,
        中心.z + 侧向.z * ca + 法向.z * sa
      );
      uv.push(j / 环段, t);
    }
  }

  for (let i = 0; i < 长段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      索引.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

// 女孩小巧微翘鼻：鼻梁细秀，鼻头小圆润微微上扬
function 创建女孩秀气小鼻几何(k: number): THREE.BufferGeometry {
  const NU = 12;
  const NS = 14;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    const y = (0.12 - u * 0.235) * k;
    let 突Z = 0;
    let 半宽 = 0.036 * k;
    if (u < 0.72) {
      const a = u / 0.72;
      突Z = (0.008 + Math.pow(a, 1.15) * 0.118) * k;
      半宽 = (0.030 + Math.pow(a, 1.6) * 0.044) * k;
    } else {
      const a = (u - 0.72) / 0.28;
      突Z = 0.126 * Math.cos(a * Math.PI * 0.5) * k;
      半宽 = (0.074 - a * 0.034) * k;
    }
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1;
      const x = s * 半宽;
      const baseP = 求女孩前脸表面点(x, y, k);
      const c = Math.max(0, Math.cos(s * Math.PI * 0.5));
      const z = baseP[2] - 0.015 * k + 突Z * Math.pow(c, 0.9);
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j;
      const b = a + NS + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 女孩纤细高挑柳叶弯眉
function 创建女孩柳叶眉几何(k: number, sx: number, 锚点: [number, number, number]): THREE.BufferGeometry {
  const 点表: THREE.Vector3[] = [];
  for (const [dx, dy] of [
    [-sx * 0.105, -0.014],
    [-sx * 0.01, 0.026],
    [sx * 0.075, 0.020],
    [sx * 0.138, -0.026],
  ]) {
    const p = 求女孩前脸表面点(锚点[0] + dx * k, 锚点[1] + dy * k, k);
    点表.push(new THREE.Vector3(p[0] - 锚点[0], p[1] - 锚点[1], p[2] - 锚点[2] + 0.014 * k));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(点表), 14, 0.013 * k, 8, false);
}

// 女孩 M 型上唇峰樱桃嘴弧管
function 创建女孩樱桃唇几何(半宽: number, 管粗: number, 是上唇: boolean, 嘴心Y: number, 嘴心Z: number, k: number): THREE.BufferGeometry {
  const 点表: THREE.Vector3[] = [];
  const sampleS = 是上唇 ? [-1, -0.58, -0.26, 0, 0.26, 0.58, 1] : [-1, -0.5, 0, 0.5, 1];
  for (const s of sampleS) {
    const x = s * 半宽;
    const dy = 是上唇
      ? (0.012 * Math.exp(-Math.pow((Math.abs(s) - 0.30) / 0.22, 2)) - 0.008 * Math.exp(-Math.pow(s / 0.14, 2)) + (1 - 1.5 * s * s) * 0.008) * (k / 1)
      : -(1 - 1.3 * s * s) * 0.026 * (k / 1);
    const p = 求女孩前脸表面点(x, 嘴心Y + dy, k);
    点表.push(new THREE.Vector3(x, dy, p[2] - 嘴心Z + 0.016 * k));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(点表), 18, 管粗, 8, false);
}

function 创建女孩牙排几何(半宽: number, 高: number, 嘴心Y: number, 嘴心Z: number, k: number): THREE.BufferGeometry {
  const 弧线 = new THREE.CatmullRomCurve3(
    [-0.95, -0.45, 0, 0.45, 0.95].map((s) => {
      const x = s * 半宽;
      const p = 求女孩前脸表面点(x, 嘴心Y, k);
      return new THREE.Vector3(x, 0, p[2] - 嘴心Z + 0.008 * k);
    })
  );
  const geo = new THREE.TubeGeometry(弧线, 12, 高 * 0.5, 8, false);
  geo.scale(1, 1.3, 0.55);
  return geo;
}

function 创建飞吻爱心几何(半径: number): THREE.BufferGeometry {
  const s = 半径;
  const 心形 = new THREE.Shape();
  心形.moveTo(0, -0.92 * s);
  心形.bezierCurveTo(1.10 * s, -0.20 * s, 1.32 * s, 0.85 * s, 0.56 * s, 1.05 * s);
  心形.bezierCurveTo(0.20 * s, 1.14 * s, 0, 0.78 * s, 0, 0.46 * s);
  心形.bezierCurveTo(0, 0.78 * s, -0.20 * s, 1.14 * s, -0.56 * s, 1.05 * s);
  心形.bezierCurveTo(-1.32 * s, 0.85 * s, -1.10 * s, -0.20 * s, 0, -0.92 * s);
  const geo = new THREE.ExtrudeGeometry(心形, {
    depth: 0.36 * s,
    bevelEnabled: true,
    bevelThickness: 0.14 * s,
    bevelSize: 0.12 * s,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  return geo;
}

export class 漂浮女脑袋模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 头飘枢!: THREE.Group;
  private 头本体枢!: THREE.Group;
  private 头颅网!: THREE.Mesh;
  private 左辫枢!: THREE.Group;
  private 右辫枢!: THREE.Group;
  private 顶呆毛枢!: THREE.Group;
  private 左眉枢!: THREE.Group;
  private 右眉枢!: THREE.Group;
  private 左眼枢!: THREE.Group;
  private 右眼枢!: THREE.Group;
  private 左瞳枢!: THREE.Group;
  private 右瞳枢!: THREE.Group;
  private 左上眼皮!: THREE.Mesh;
  private 右上眼皮!: THREE.Mesh;
  private 左下眼皮!: THREE.Mesh;
  private 右下眼皮!: THREE.Mesh;
  private 左眩晕眼!: THREE.Mesh;
  private 右眩晕眼!: THREE.Mesh;
  private 鼻子网!: THREE.Mesh;
  private 鼻材!: THREE.MeshStandardMaterial;
  private 左腮帮!: THREE.Mesh;
  private 右腮帮!: THREE.Mesh;
  private 左红晕!: THREE.Mesh;
  private 右红晕!: THREE.Mesh;
  private 红晕材!: THREE.MeshBasicMaterial;
  private 嘴巴总枢!: THREE.Group;
  private 嘴腔片!: THREE.Mesh;
  private 上牙排!: THREE.Mesh;
  private 下牙排!: THREE.Mesh;
  private 上唇枢!: THREE.Group;
  private 下唇枢!: THREE.Group;
  private 嘟嘴环!: THREE.Mesh;
  private 舌头枢!: THREE.Group;
  private 飞吻喷射组!: THREE.Group;
  private 主爱心弹!: THREE.Mesh;
  private 爱心飞沫组: THREE.Mesh[] = [];
  private 爱心飞沫偏置: { vx: number; vy: number; vz: number; s0: number; delay: number }[] = [];
  private 爱心材!: THREE.MeshStandardMaterial;
  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 左耳坠枢!: THREE.Group;
  private 右耳坠枢!: THREE.Group;
  private 左青筋!: THREE.Group;
  private 右青筋!: THREE.Group;
  private 汗滴!: THREE.Mesh;
  private 喷气风环!: THREE.Mesh;
  private 喷气风材!: THREE.MeshBasicMaterial;
  private 眉锚L: [number, number, number] = [0, 0, 0];
  private 眉锚R: [number, number, number] = [0, 0, 0];
  private 嘴基准Z = 0;
  private 肤色RGB = new THREE.Color(0xffe1d2);
  private 鼻红RGB = new THREE.Color(0xfb7185);

  private 残影队列: 大脑袋残影单元[] = [];
  private 残影采样计时 = 0;
  private 眨眼计时 = 0.24;
  private 眨眼时长 = 0;
  private 眨眼总长 = 0.19;
  private 连眨余次 = 1;
  private 眨眼计数 = 0;
  private 上帧静止等候 = false;
  private 冲线旋转角 = 0;
  private 表情态: 表情目标态 = {
    眉高: 0,
    眉倾: 0,
    眉前探: 0,
    上睑闭: -0.74,
    下睑抬: -0.44,
    眼皮倾: 0,
    瞳缩: 1,
    瞳看X: 0,
    瞳看Y: 0,
    斗鸡: 0,
    下巴张: 0.03,
    下巴歪Z: 0,
    嘴撅: 0,
    嘴笑宽: 1.04,
    腮鼓: 1,
    红晕度: 0.52,
    鼻孔张: 1,
    鼻红度: 0.16,
    舌伸: 0,
    舌甩: 0,
    舌歪: 0,
    青筋显: 0,
    汗滴显: 0,
    眩晕显: 0,
    头看偏Y: 0,
    头仰X: 0,
    头歪Z: 0,
    左眨闭: 0,
    右眨闭: 0,
  };
  private 惯性 = new 角色惯性器();

  constructor() {
    super('girlhead', '漂浮女脑袋', '一颗扎着大双马尾的漂浮女孩头，长翘睫毛樱桃粉唇，捣乱朝旁边飞吻甩辫子');
    this.参数 = {
      体格大小: 1.0,
      悬浮高度: 1.0,
      表情夸张: 1.15,
      肤色: '#ffe1d2',
      发色: '#462217',
      蝴蝶结色: '#f43f5e',
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '大脑袋尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '悬浮高度', 名称: '飘着离地高', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '表情夸张', 名称: '表情夸张度', 类型: '数字', 最小值: 0.6, 最大值: 1.6, 步长: 0.05, 默认值: 1.15 },
      { 键: '肤色', 名称: '皮肤颜色', 类型: '颜色', 默认值: '#ffe1d2' },
      { 键: '发色', 名称: '头发眉毛色', 类型: '颜色', 默认值: '#462217' },
      { 键: '蝴蝶结色', 名称: '发圈唇彩红', 类型: '颜色', 默认值: '#f43f5e' },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    this.肤色RGB.set(皮肤hex或值(this.参数.肤色 || '#ffe1d2'));
    const 蝶结色 = this.参数.蝴蝶结色 || '#f43f5e';

    const 肤材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB,
      map: 获取女孩肤质纹理(),
      roughness: 0.48,
      metalness: 0.02,
    });
    const 眼影眼皮材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(new THREE.Color(0xfba4b8), 0.34),
      roughness: 0.46,
      metalness: 0.03,
    });
    this.鼻材 = new THREE.MeshStandardMaterial({
      color: this.肤色RGB.clone().lerp(this.鼻红RGB, 0.16),
      roughness: 0.42,
      metalness: 0.02,
    });
    const 鼻孔材 = new THREE.MeshStandardMaterial({
      color: 0x6b272a,
      roughness: 0.85,
    });
    const 唇材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.18,
      roughness: 0.22,
      metalness: 0.08,
    });
    const 发材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#462217',
      map: 获取大脑袋秀发纹理(),
      roughness: 0.40,
      metalness: 0.16,
    });
    const 眉材 = new THREE.MeshStandardMaterial({
      color: this.参数.发色 || '#462217',
      roughness: 0.65,
      metalness: 0.05,
    });
    const 睫毛材 = new THREE.MeshStandardMaterial({
      color: 0x160c12,
      roughness: 0.55,
    });
    const 蝶结材 = new THREE.MeshStandardMaterial({
      color: 蝶结色,
      roughness: 0.32,
      metalness: 0.12,
    });
    const 耳坠金材 = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.68,
    });
    const 眼白材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x3b3340,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.02,
    });
    const 虹膜材 = new THREE.MeshBasicMaterial({
      map: 获取女孩虹膜纹理(),
    });
    const 眩晕材 = new THREE.MeshBasicMaterial({
      map: 获取大脑袋眩晕眼纹理(),
    });
    const 口腔材 = new THREE.MeshStandardMaterial({
      color: 0x5c1124,
      roughness: 0.80,
    });
    const 牙齿材 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.04,
    });
    const 舌头材 = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.38,
      metalness: 0.02,
    });
    this.爱心材 = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xfb7185,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.14,
      transparent: true,
      opacity: 0.94,
    });
    const 脖底暗材 = new THREE.MeshStandardMaterial({
      color: 0x7f3d36,
      roughness: 0.82,
    });
    const 青筋材 = new THREE.MeshBasicMaterial({
      color: 0xef4444,
    });
    const 汗滴材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.红晕材 = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    // 1. 悬空漂浮骨架：和男孩一致，干干净净飘在半空，绝无地面圈
    this.头飘枢 = new THREE.Group();
    this.头飘枢.position.set(0, 1.44 * 浮高 * k, 0);
    this.总枢.add(this.头飘枢);

    this.头本体枢 = new THREE.Group();
    this.头飘枢.add(this.头本体枢);

    // 2. 娇俏鹅蛋脸头颅主网格
    this.头颅网 = new THREE.Mesh(创建女孩头颅几何(k), 肤材);
    this.头颅网.castShadow = true;
    this.头颅网.receiveShadow = true;
    this.头本体枢.add(this.头颅网);

    const 颈底托 = new THREE.Mesh(new THREE.CircleGeometry(0.24 * k, 20), 脖底暗材);
    颈底托.rotation.x = Math.PI * 0.5;
    颈底托.position.set(0, -0.85 * k, 0.01 * k);
    this.头本体枢.add(颈底托);

    // 3. 女孩整套立体发型：顺滑发冠壳 + 八字空气刘海 + 姬发长鬓角 + 后颈长披发 + 呆毛 + 两条活蹦乱跳的蝴蝶结大双马尾
    const 发壳 = new THREE.Mesh(创建女孩发冠壳几何(k), 发材);
    发壳.castShadow = true;
    发壳.receiveShadow = true;
    this.头本体枢.add(发壳);

    // 前额中分八字空气刘海（五缕温柔弧形，清清爽爽露出高挑柳叶眉和大眼睛）
    const 空气刘海配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.02, 0.72, 0.62], [0.16, 0.58, 0.76], [0.34, 0.40, 0.76]], 外浮: [0.095, 0.085, 0.042], 宽: 0.135, 厚: 0.056 },
      { 路径: [[-0.02, 0.72, 0.62], [-0.16, 0.58, 0.76], [-0.34, 0.40, 0.76]], 外浮: [0.095, 0.085, 0.042], 宽: 0.135, 厚: 0.056 },
      { 路径: [[0.00, 0.73, 0.64], [0.03, 0.60, 0.78], [0.09, 0.46, 0.85]], 外浮: [0.095, 0.08, 0.042], 宽: 0.095, 厚: 0.045 },
      { 路径: [[0.24, 0.66, 0.58], [0.42, 0.50, 0.66], [0.56, 0.30, 0.62]], 外浮: [0.095, 0.08, 0.042], 宽: 0.125, 厚: 0.052 },
      { 路径: [[-0.24, 0.66, 0.58], [-0.42, 0.50, 0.66], [-0.56, 0.30, 0.62]], 外浮: [0.095, 0.08, 0.042], 宽: 0.125, 厚: 0.052 },
    ];
    for (const cfg of 空气刘海配置) {
      const 束 = new THREE.Mesh(创建女孩贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k), 发材);
      束.castShadow = true;
      this.头本体枢.add(束);
    }

    // 两侧姬发式长鬓角垂发 + 耳后长披发（一直顺垂到下巴斜下方，轮廓一眼就是女孩）
    for (const sx of [-1, 1]) {
      const 姬发鬓 = new THREE.Mesh(
        创建女孩贴头弧形发束几何(
          [
            [sx * 0.62, 0.36, 0.42],
            [sx * 0.72, 0.08, 0.34],
            [sx * 0.68, -0.26, 0.28],
            [sx * 0.58, -0.58, 0.24],
          ],
          [0.082, 0.072, 0.058, 0.036],
          0.115,
          0.052,
          k,
          1.95
        ),
        发材
      );
      姬发鬓.castShadow = true;
      this.头本体枢.add(姬发鬓);

      const 侧披发 = new THREE.Mesh(
        创建女孩贴头弧形发束几何(
          [
            [sx * 0.70, 0.30, -0.14],
            [sx * 0.70, -0.02, -0.24],
            [sx * 0.60, -0.40, -0.30],
            [sx * 0.46, -0.74, -0.30],
          ],
          [0.095, 0.088, 0.072, 0.045],
          0.145,
          0.068,
          k,
          1.95
        ),
        发材
      );
      侧披发.castShadow = true;
      this.头本体枢.add(侧披发);
    }

    // 后脑勺分层长发帘（从追尾视角看过去柔顺厚实）
    const 后脑长发配置: { 路径: [number, number, number][]; 外浮: number[]; 宽: number; 厚: number }[] = [
      { 路径: [[0.0, 0.68, -0.66], [0.0, 0.32, -0.88], [0.0, -0.06, -0.92], [0.0, -0.54, -0.72]], 外浮: [0.13, 0.14, 0.12, 0.08], 宽: 0.24, 厚: 0.090 },
      { 路径: [[0.28, 0.62, -0.64], [0.34, 0.26, -0.82], [0.32, -0.12, -0.82], [0.24, -0.56, -0.66]], 外浮: [0.125, 0.13, 0.11, 0.075], 宽: 0.21, 厚: 0.084 },
      { 路径: [[-0.28, 0.62, -0.64], [-0.34, 0.26, -0.82], [-0.32, -0.12, -0.82], [-0.24, -0.56, -0.66]], 外浮: [0.125, 0.13, 0.11, 0.075], 宽: 0.21, 厚: 0.084 },
    ];
    for (const cfg of 后脑长发配置) {
      const 后束 = new THREE.Mesh(创建女孩贴头弧形发束几何(cfg.路径, cfg.外浮, cfg.宽, cfg.厚, k, 2.0), 发材);
      后束.castShadow = true;
      this.头本体枢.add(后束);
    }

    // 头顶翘起的可爱呆毛（会跟着蹦跳、刹车、冲线欢呼甩动）
    this.顶呆毛枢 = new THREE.Group();
    this.顶呆毛枢.position.set(0, 0.96 * k, 0.02 * k);
    const 呆毛弓 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05 * k, 0.16 * k, -0.02 * k),
      new THREE.Vector3(0.18 * k, 0.22 * k, -0.12 * k),
      new THREE.Vector3(0.26 * k, 0.13 * k, -0.22 * k),
    ]);
    const 呆毛网 = new THREE.Mesh(new THREE.TubeGeometry(呆毛弓, 14, 0.032 * k, 8, false), 发材);
    呆毛网.castShadow = true;
    this.顶呆毛枢.add(呆毛网);
    this.头本体枢.add(this.顶呆毛枢);

    // 左右高位大双马尾 + 粉色蝴蝶结发圈（随速度和甩头物理大幅摆荡）
    const 造马尾与蝴蝶结 = (sx: number) => {
      const 辫枢 = new THREE.Group();
      辫枢.position.set(sx * 0.68 * k, 0.56 * k, -0.20 * k);
      this.头本体枢.add(辫枢);

      // 立体大蝴蝶结发圈
      const 结枢 = new THREE.Group();
      结枢.rotation.set(0.15, sx * 0.42, -sx * 0.28);
      结枢.position.set(sx * 0.06 * k, 0.03 * k, -0.02 * k);
      const 中心结 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 蝶结材);
      中心结.scale.set(1.0, 0.9, 0.9);
      结枢.add(中心结);
      for (const bx of [-1, 1]) {
        const 结翅 = new THREE.Mesh(new THREE.ConeGeometry(0.088 * k, 0.16 * k, 10), 蝶结材);
        结翅.rotation.z = bx * Math.PI * 0.5;
        结翅.scale.set(1.0, 1.0, 0.48);
        结翅.position.set(bx * 0.095 * k, 0.015 * k, 0);
        结枢.add(结翅);

        const 垂带 = new THREE.Mesh(new THREE.BoxGeometry(0.036 * k, 0.15 * k, 0.014 * k), 蝶结材);
        垂带.position.set(bx * 0.052 * k, -0.105 * k, -0.01 * k);
        垂带.rotation.z = bx * 0.34;
        结枢.add(垂带);
      }
      辫枢.add(结枢);

      // 主马尾长束 + 蓬松副发束（外甩、微卷收尖）
      const 主辫 = new THREE.Mesh(
        创建女孩马尾辫几何(
          [
            [0, 0, 0],
            [sx * 0.24, 0.06, -0.12],
            [sx * 0.42, -0.22, -0.26],
            [sx * 0.48, -0.62, -0.32],
            [sx * 0.44, -1.00, -0.26],
            [sx * 0.58, -1.16, -0.18],
          ],
          [0.095, 0.145, 0.165, 0.135, 0.082, 0.018],
          k
        ),
        发材
      );
      主辫.castShadow = true;
      辫枢.add(主辫);

      const 副辫 = new THREE.Mesh(
        创建女孩马尾辫几何(
          [
            [0, 0, 0],
            [sx * 0.16, -0.02, -0.16],
            [sx * 0.28, -0.30, -0.34],
            [sx * 0.30, -0.68, -0.40],
            [sx * 0.24, -0.94, -0.34],
          ],
          [0.070, 0.105, 0.115, 0.088, 0.016],
          k
        ),
        发材
      );
      副辫.castShadow = true;
      辫枢.add(副辫);

      return 辫枢;
    };
    this.左辫枢 = 造马尾与蝴蝶结(1);
    this.右辫枢 = 造马尾与蝴蝶结(-1);

    // 4. 左右灵动杏仁大眼睛（更大瞳眸 + 淡淡粉色眼影上眼皮 + 眼尾三根长翘睫毛）
    const 造大眼 = (sx: number) => {
      const eyeSurf = 求女孩前脸表面点(sx * 0.295 * k, 0.12 * k, k);
      const 眼枢 = new THREE.Group();
      眼枢.position.set(eyeSurf[0], eyeSurf[1], eyeSurf[2] - 0.056 * k);
      眼枢.rotation.y = sx * 0.16;
      this.头本体枢.add(眼枢);

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.172 * k, 22, 16), 眼白材);
      眼白.scale.set(1.04, 1.09, 0.78);
      眼枢.add(眼白);

      const 瞳枢 = new THREE.Group();
      眼枢.add(瞳枢);

      const 虹膜壳 = new THREE.Mesh(创建贴合虹膜罩几何(0.174 * k, 0.64), 虹膜材);
      虹膜壳.scale.set(1.04, 1.09, 0.78);
      瞳枢.add(虹膜壳);

      // 淡粉眼影上眼皮 + 加粗黑眼线弧 + 眼尾三根飞翘睫毛
      const 上皮 = new THREE.Mesh(创建弧形眼皮几何(0.182 * k, false), 眼影眼皮材);
      上皮.scale.set(1.05, 1.10, 0.81);
      const 睫毛线 = new THREE.Mesh(new THREE.TorusGeometry(0.182 * k, 0.012 * k, 6, 22, Math.PI), 睫毛材);
      睫毛线.rotation.x = Math.PI * 0.5;
      睫毛线.position.y = Math.cos(Math.PI * 0.45) * 0.182 * k;
      睫毛线.scale.setScalar(Math.sin(Math.PI * 0.45));
      上皮.add(睫毛线);

      // 外眼角三根翘起的长睫毛（眨眼、抛媚眼的时候超明显）
      const Rrim = Math.sin(Math.PI * 0.45) * 0.182 * k;
      const Yrim = Math.cos(Math.PI * 0.45) * 0.182 * k;
      const 翘羽配置 = [
        { ang: 0.12, len: 0.078, tilt: 0.55 },
        { ang: 0.34, len: 0.068, tilt: 0.38 },
        { ang: 0.56, len: 0.052, tilt: 0.22 },
      ];
      for (const lc of 翘羽配置) {
        const 睫羽 = new THREE.Mesh(new THREE.ConeGeometry(0.010 * k, lc.len * k, 6), 睫毛材);
        const cx = sx * Math.cos(lc.ang) * Rrim;
        const cz = Math.sin(lc.ang) * Rrim;
        睫羽.position.set(cx + sx * lc.len * 0.32 * k, Yrim + lc.len * 0.25 * k, cz + 0.01 * k);
        睫羽.rotation.z = -sx * (Math.PI * 0.5 - lc.tilt);
        睫羽.rotation.y = sx * 0.25;
        上皮.add(睫羽);
      }
      眼枢.add(上皮);

      const 下皮 = new THREE.Mesh(创建弧形眼皮几何(0.180 * k, true), 肤材);
      下皮.scale.set(1.04, 1.09, 0.80);
      眼枢.add(下皮);

      const 眩晕片 = new THREE.Mesh(new THREE.CircleGeometry(0.155 * k, 20), 眩晕材);
      眩晕片.position.set(0, 0, 0.148 * k);
      眩晕片.visible = false;
      眼枢.add(眩晕片);

      return { 眼枢, 瞳枢, 上皮, 下皮, 眩晕片 };
    };
    const 左眼组 = 造大眼(1);
    const 右眼组 = 造大眼(-1);
    this.左眼枢 = 左眼组.眼枢;
    this.右眼枢 = 右眼组.眼枢;
    this.左瞳枢 = 左眼组.瞳枢;
    this.右瞳枢 = 右眼组.瞳枢;
    this.左上眼皮 = 左眼组.上皮;
    this.右上眼皮 = 右眼组.上皮;
    this.左下眼皮 = 左眼组.下皮;
    this.右下眼皮 = 右眼组.下皮;
    this.左眩晕眼 = 左眼组.眩晕片;
    this.右眩晕眼 = 右眼组.眩晕片;

    // 5. 纤细高挑柳叶弯眉
    this.眉锚L = 求女孩前脸表面点(0.285 * k, 0.365 * k, k);
    this.眉锚R = 求女孩前脸表面点(-0.285 * k, 0.365 * k, k);
    const 造眉毛 = (sx: number, 锚点: [number, number, number]) => {
      const 眉枢 = new THREE.Group();
      眉枢.position.set(锚点[0], 锚点[1], 锚点[2]);
      眉枢.add(new THREE.Mesh(创建女孩柳叶眉几何(k, sx, 锚点), 眉材));
      this.头本体枢.add(眉枢);
      return 眉枢;
    };
    this.左眉枢 = 造眉毛(1, this.眉锚L);
    this.右眉枢 = 造眉毛(-1, this.眉锚R);

    // 6. 小巧微翘鼻子 + 微型鼻孔点
    this.鼻子网 = new THREE.Mesh(创建女孩秀气小鼻几何(k), this.鼻材);
    this.鼻子网.castShadow = true;
    const 鼻尖表 = 求女孩前脸表面点(0, -0.065 * k, k);
    for (const sx of [-1, 1]) {
      const 鼻孔点 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 8, 6), 鼻孔材);
      鼻孔点.scale.set(1.1, 0.6, 0.7);
      鼻孔点.position.set(sx * 0.025 * k, -0.095 * k, 鼻尖表[2] + 0.030 * k);
      this.鼻子网.add(鼻孔点);
    }
    this.头本体枢.add(this.鼻子网);

    // 7. 饱满亮粉 M 字樱桃小嘴 + 飞吻爱心弹
    const 嘴心Y = -0.32 * k;
    const 嘴心表 = 求女孩前脸表面点(0, 嘴心Y, k);
    this.嘴基准Z = 嘴心表[2];
    this.嘴巴总枢 = new THREE.Group();
    this.嘴巴总枢.position.set(0, 嘴心Y, this.嘴基准Z);
    this.头本体枢.add(this.嘴巴总枢);

    this.嘴腔片 = new THREE.Mesh(new THREE.SphereGeometry(0.140 * k, 18, 14), 口腔材);
    this.嘴腔片.scale.set(1.06, 0.14, 0.20);
    this.嘴腔片.position.set(0, 0, -0.004 * k);
    this.嘴巴总枢.add(this.嘴腔片);

    this.上牙排 = new THREE.Mesh(创建女孩牙排几何(0.105 * k, 0.036 * k, 嘴心Y, this.嘴基准Z, k), 牙齿材);
    this.上牙排.position.set(0, 0.048 * k, 0.008 * k);
    this.上牙排.visible = false;
    this.嘴巴总枢.add(this.上牙排);

    this.下牙排 = new THREE.Mesh(创建女孩牙排几何(0.092 * k, 0.032 * k, 嘴心Y, this.嘴基准Z, k), 牙齿材);
    this.下牙排.position.set(0, -0.050 * k, 0.004 * k);
    this.下牙排.visible = false;
    this.嘴巴总枢.add(this.下牙排);

    this.舌头枢 = new THREE.Group();
    this.舌头枢.position.set(0, -0.036 * k, 0.012 * k);
    const 舌片 = new THREE.Mesh(new THREE.SphereGeometry(0.078 * k, 12, 10), 舌头材);
    舌片.scale.set(0.98, 0.34, 1.25);
    舌片.position.set(0, 0, 0.056 * k);
    this.舌头枢.add(舌片);
    this.舌头枢.visible = false;
    this.嘴巴总枢.add(this.舌头枢);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.add(new THREE.Mesh(创建女孩樱桃唇几何(0.136 * k, 0.022 * k, true, 嘴心Y, this.嘴基准Z, k), 唇材));
    this.嘴巴总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.add(new THREE.Mesh(创建女孩樱桃唇几何(0.128 * k, 0.026 * k, false, 嘴心Y, this.嘴基准Z, k), 唇材));
    this.嘴巴总枢.add(this.下唇枢);

    this.嘟嘴环 = new THREE.Mesh(new THREE.TorusGeometry(0.056 * k, 0.024 * k, 10, 20), 唇材);
    this.嘟嘴环.position.set(0, 0, 0.026 * k);
    this.嘟嘴环.visible = false;
    this.嘴巴总枢.add(this.嘟嘴环);

    // 朝左侧或右侧飞吻喷出的立体粉红大爱心弹 + 漫天碎心泡沫
    this.飞吻喷射组 = new THREE.Group();
    this.飞吻喷射组.position.set(0, 0, 0.045 * k);
    this.飞吻喷射组.visible = false;
    this.嘴巴总枢.add(this.飞吻喷射组);

    this.主爱心弹 = new THREE.Mesh(创建飞吻爱心几何(0.165 * k), this.爱心材);
    this.飞吻喷射组.add(this.主爱心弹);

    this.爱心飞沫组 = [];
    this.爱心飞沫偏置 = [
      { vx: 0.28, vy: 0.22, vz: 0.96, s0: 0.068, delay: 0.00 },
      { vx: -0.26, vy: 0.18, vz: 0.94, s0: 0.062, delay: 0.03 },
      { vx: 0.16, vy: -0.10, vz: 1.02, s0: 0.054, delay: 0.05 },
      { vx: -0.18, vy: -0.06, vz: 0.98, s0: 0.058, delay: 0.02 },
      { vx: 0.34, vy: 0.04, vz: 0.86, s0: 0.046, delay: 0.06 },
      { vx: -0.32, vy: 0.08, vz: 0.88, s0: 0.048, delay: 0.04 },
      { vx: 0.08, vy: 0.30, vz: 0.90, s0: 0.044, delay: 0.07 },
      { vx: -0.06, vy: -0.16, vz: 0.84, s0: 0.050, delay: 0.08 },
    ];
    for (const cfg of this.爱心飞沫偏置) {
      const 小心 = new THREE.Mesh(创建飞吻爱心几何(cfg.s0 * k), this.爱心材);
      this.飞吻喷射组.add(小心);
      this.爱心飞沫组.push(小心);
    }

    // 8. 鼓腮帮 + 常驻软萌粉红脸颊腮红
    const 腮锚L = 求女孩前脸表面点(0.36 * k, -0.20 * k, k);
    const 腮锚R = 求女孩前脸表面点(-0.36 * k, -0.20 * k, k);
    const 腮几 = new THREE.SphereGeometry(0.165 * k, 14, 12);
    this.左腮帮 = new THREE.Mesh(腮几, 肤材);
    this.左腮帮.position.set(腮锚L[0] - 0.04 * k, 腮锚L[1], 腮锚L[2] - 0.06 * k);
    this.左腮帮.visible = false;
    this.右腮帮 = new THREE.Mesh(腮几, 肤材);
    this.右腮帮.position.set(腮锚R[0] + 0.04 * k, 腮锚R[1], 腮锚R[2] - 0.06 * k);
    this.右腮帮.visible = false;
    this.头本体枢.add(this.左腮帮, this.右腮帮);

    const 红晕锚L = 求女孩前脸表面点(0.39 * k, -0.07 * k, k);
    const 红晕锚R = 求女孩前脸表面点(-0.39 * k, -0.07 * k, k);
    const 红晕几 = new THREE.SphereGeometry(0.138 * k, 12, 10);
    this.左红晕 = new THREE.Mesh(红晕几, this.红晕材);
    this.左红晕.scale.set(1.24, 0.72, 0.16);
    this.左红晕.position.set(红晕锚L[0], 红晕锚L[1], 红晕锚L[2] - 0.004 * k);
    this.左红晕.rotation.y = 0.54;
    this.右红晕 = new THREE.Mesh(红晕几, this.红晕材);
    this.右红晕.scale.set(1.24, 0.72, 0.16);
    this.右红晕.position.set(红晕锚R[0], 红晕锚R[1], 红晕锚R[2] - 0.004 * k);
    this.右红晕.rotation.y = -0.54;
    this.头本体枢.add(this.左红晕, this.右红晕);

    // 9. 小巧圆润耳朵 + 晃晃悠悠的金圈爱心耳坠
    const 造耳朵 = (sx: number) => {
      const 耳枢 = new THREE.Group();
      耳枢.position.set(sx * 0.745 * k, 0.0 * k, -0.02 * k);
      耳枢.rotation.y = -sx * 0.26;

      const 外轮 = new THREE.Mesh(new THREE.TorusGeometry(0.125 * k, 0.036 * k, 10, 18), 肤材);
      外轮.scale.set(0.72, 1.18, 0.60);
      外轮.rotation.y = Math.PI * 0.5;
      外轮.castShadow = true;
      耳枢.add(外轮);

      const 耳窝 = new THREE.Mesh(new THREE.SphereGeometry(0.086 * k, 12, 10), this.鼻材);
      耳窝.scale.set(0.34, 1.0, 0.72);
      耳窝.position.set(-sx * 0.01 * k, 0, 0.01 * k);
      耳枢.add(耳窝);

      const 耳垂 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 肤材);
      耳垂.scale.set(0.76, 1.0, 0.78);
      耳垂.position.set(sx * 0.008 * k, -0.13 * k, 0.01 * k);
      耳枢.add(耳垂);

      // 挂在耳垂下面的摇晃小耳坠
      const 耳坠枢 = new THREE.Group();
      耳坠枢.position.set(sx * 0.02 * k, -0.175 * k, 0.015 * k);
      const 金扣环 = new THREE.Mesh(new THREE.TorusGeometry(0.026 * k, 0.007 * k, 6, 12), 耳坠金材);
      金扣环.rotation.y = Math.PI * 0.5;
      耳坠枢.add(金扣环);
      const 坠心 = new THREE.Mesh(创建飞吻爱心几何(0.052 * k), 蝶结材);
      坠心.position.set(0, -0.068 * k, 0);
      坠心.rotation.y = sx * Math.PI * 0.25;
      耳坠枢.add(坠心);
      耳枢.add(耳坠枢);

      this.头本体枢.add(耳枢);
      return { 耳枢, 耳坠枢 };
    };
    const 左耳 = 造耳朵(1);
    const 右耳 = 造耳朵(-1);
    this.左耳枢 = 左耳.耳枢;
    this.右耳枢 = 右耳.耳枢;
    this.左耳坠枢 = 左耳.耳坠枢;
    this.右耳坠枢 = 右耳.耳坠枢;

    // 10. 青筋 + 急刹大汗滴 + 吹气风环
    const 造青筋 = (sx: number) => {
      const p = 求女孩前脸表面点(sx * 0.42 * k, 0.42 * k, k);
      const 筋组 = new THREE.Group();
      筋组.position.set(p[0], p[1], p[2] + 0.035 * k);
      筋组.rotation.set(-0.22, sx * 0.52, 0);
      const 筋片 = new THREE.BoxGeometry(0.076 * k, 0.020 * k, 0.020 * k);
      for (const ang of [0.35, Math.PI * 0.5 + 0.35, Math.PI + 0.35, Math.PI * 1.5 + 0.35]) {
        const 叉 = new THREE.Mesh(筋片, 青筋材);
        叉.rotation.z = ang;
        叉.position.set(Math.cos(ang) * 0.036 * k, Math.sin(ang) * 0.036 * k, 0);
        筋组.add(叉);
      }
      筋组.visible = false;
      this.头本体枢.add(筋组);
      return 筋组;
    };
    this.左青筋 = 造青筋(1);
    this.右青筋 = 造青筋(-1);

    const 汗锚 = 求女孩前脸表面点(-0.56 * k, 0.26 * k, k);
    this.汗滴 = new THREE.Mesh(new THREE.ConeGeometry(0.054 * k, 0.17 * k, 10), 汗滴材);
    this.汗滴.position.set(汗锚[0] - 0.02 * k, 汗锚[1], 汗锚[2] + 0.04 * k);
    this.汗滴.rotation.set(0, 0, -0.16);
    this.汗滴.visible = false;
    this.头本体枢.add(this.汗滴);

    this.喷气风材 = new THREE.MeshBasicMaterial({
      color: 0xfce7f3,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.喷气风环 = new THREE.Mesh(new THREE.TorusGeometry(0.13 * k, 0.020 * k, 8, 20), this.喷气风材);
    this.喷气风环.position.set(0, 嘴心Y, this.嘴基准Z + 0.14 * k);
    this.喷气风环.visible = false;
    this.头本体枢.add(this.喷气风环);

    // 11. 尾气挂点 + 禁轨迹占位点（不留车辙也不画地面圈）
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 尾点 = new THREE.Object3D();
      尾点.position.set(sx * 0.28 * k, -0.66 * k, -0.58 * k);
      this.头飘枢.add(尾点);
      this.尾气挂点组.push(尾点);
    }

    const 空挂点 = new THREE.Object3D();
    this.总枢.add(空挂点);
    this.漂移触点组 = [
      {
        键后缀: 'girlhead-none',
        挂点: 空挂点,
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

    // 12. 加速与冲线粉金残影池
    this.残影队列 = [];
    const 影头几 = 创建女孩头颅几何(k);
    const 影发几 = 创建女孩发冠壳几何(k);
    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 头材 = new THREE.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0, depthWrite: false });
      const 发材 = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0, depthWrite: false });
      影组.add(new THREE.Mesh(影头几, 头材));
      影组.add(new THREE.Mesh(影发几, 发材));
      影组.visible = false;
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        头材,
        发材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        总缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.38,
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 浮高 = Number(this.参数.悬浮高度) || 1.0;
    const 夸张 = Number(this.参数.表情夸张) || 1.15;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大喷';
    const 是双喷 = this.当前动作 === '连喷';
    const 是小喷 = this.当前动作 === '小喷';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急刹车';
    const 是打晕 = this.当前动作 === '打晕晃头';
    const 是撞车 = this.当前动作 === '撞车震飞';
    const 是冲线 = this.当前动作 === '冲线';
    const 是起步 = this.当前动作 === '起步抖动';
    const 是飞天 = this.当前动作 === '飞天悬空';
    const 是左攻 = this.当前动作 === '向左捣乱';
    const 是右攻 = this.当前动作 === '向右捣乱';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复位';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 是空中滞空 = !!环境?.是否腾空 && !是飞天 && !是复位 && !是打晕 && !是撞车 && !是冲线 && !是攻击;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷 || 是双喷;

    const 是倒车 =
      (!!环境?.是否倒车 || 速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !加速中;
    const 漂移角量 = Math.abs(环境?.漂移侧滑角 ?? 0);
    const 漂移度 =
      !是空中滞空 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是复位 && !是倒车
        ? 环境?.是否漂移
          ? 1.0
          : Math.min(1.0, Math.max(0, (漂移角量 - 0.12) / 0.28))
        : 0;

    const 速度比 = Math.min(2.0, Math.abs(有效速度) / 36);
    const 重创 = this.步进重创状态(dt);

    // 飞吻攻击波形：微收下巴嘟唇 -> 狠狠朝左侧或右侧扭头把大粉红爱心飞吻喷出去，同时甩动双马尾
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻横移 = 0;
    let 攻甩头 = 0;
    let 攻鼓腮 = 1.0;
    let 攻撅嘴 = 0;
    let 攻笑宽 = 1.04;
    let 攻仰角 = 0;
    if (是攻击) {
      if (攻相01 < 0.22) {
        const a = 攻相01 / 0.22;
        攻横移 = -攻向 * 0.12 * a;
        攻甩头 = 攻向 * 0.42 * a;
        攻鼓腮 = 1.0 + 0.36 * a;
        攻撅嘴 = 0.85 * a;
        攻仰角 = -0.06 * a;
      } else if (攻相01 < 0.72) {
        const a = (攻相01 - 0.22) / 0.50;
        const snap = Math.min(1, a / 0.22);
        攻横移 = 攻向 * (-0.12 + snap * 0.56);
        攻甩头 = 攻向 * (0.42 + snap * 1.06);
        攻鼓腮 = Math.max(0.90, 1.36 - snap * 0.46);
        攻撅嘴 = 1.0;
        攻仰角 = -0.10;
      } else {
        const a = (攻相01 - 0.72) / 0.28;
        const 退 = 1 - a * a;
        攻横移 = 攻向 * 0.44 * 退;
        攻甩头 = 攻向 * 1.48 * 退;
        攻撅嘴 = 0;
        攻笑宽 = 1.26;
      }
    }

    // 等候眨眼机制：静止等候或起步倒计时，马上且频繁自然双眨
    const 是静止等候 = (this.当前动作 === '趴着不动' && Math.abs(有效速度) <= 2.5) || 是起步;
    if (是静止等候 && !this.上帧静止等候) {
      this.眨眼计时 = Math.min(this.眨眼计时, 0.22);
      this.连眨余次 = 1;
    }
    this.上帧静止等候 = 是静止等候;

    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼总长 = 是静止等候 ? 0.20 : 0.17;
      this.眨眼时长 = this.眨眼总长;
      if (是静止等候) {
        if (this.连眨余次 > 0) {
          this.连眨余次 -= 1;
          this.眨眼计时 = this.眨眼总长 + 0.11;
        } else {
          this.眨眼计数 += 1;
          this.连眨余次 = this.眨眼计数 % 2 === 0 ? 1 : 0;
          this.眨眼计时 = 1.0 + (Math.cos(t * 5.3) + 1) * 0.22;
        }
      } else {
        this.连眨余次 = 0;
        this.眨眼计时 = 1.65 + (Math.cos(t * 6.9) + 1) * 0.85;
      }
    }
    let 眨眼量 = 0;
    if (this.眨眼时长 > 0) {
      this.眨眼时长 = Math.max(0, this.眨眼时长 - dt);
      const p = Math.sin((this.眨眼时长 / Math.max(0.05, this.眨眼总长)) * Math.PI);
      眨眼量 = Math.min(1, Math.pow(Math.max(0, p), 0.68) * 1.12);
    }

    // 冲线旋转欢呼连续 360 度累计旋转
    if (是冲线) {
      this.冲线旋转角 += dt * (8.2 + Math.sin(t * 6.2) * 1.4);
    } else if (this.冲线旋转角 !== 0) {
      const twopi = Math.PI * 2;
      let 余角 = this.冲线旋转角 % twopi;
      if (余角 > Math.PI) 余角 -= twopi;
      else if (余角 < -Math.PI) 余角 += twopi;
      this.表情态.头看偏Y += 余角;
      this.冲线旋转角 = 0;
    }

    let 眉高 = 0.01;
    let 眉倾 = 0.04;
    let 眉前探 = 0;
    let 上睑闭 = -0.74;
    let 下睑抬 = -0.44;
    let 眼皮倾 = 0.06;
    let 瞳缩 = 1.04;
    let 瞳看X = 侧偏 * 0.32;
    let 瞳看Y = 0;
    let 斗鸡 = 0;
    let 下巴张 = 0.03;
    let 下巴歪Z = 0;
    let 嘴撅 = 0;
    let 嘴笑宽 = 1.06;
    let 腮鼓 = 1.0;
    let 红晕度 = 0.52;
    let 鼻孔张 = 1.0;
    let 鼻红度 = 0.16;
    let 舌伸 = 0;
    let 舌甩 = 0;
    let 舌歪 = 0;
    let 青筋显 = 0;
    let 汗滴显 = 0;
    let 眩晕显 = 0;
    let 头看偏Y = 侧偏 * 0.36;
    let 头仰X = 0;
    let 头歪Z = -侧偏 * 0.16;
    let 左眨闭 = 眨眼量;
    let 右眨闭 = 眨眼量;

    // 各个动作都设计了完全区别于男孩的灵动女孩表情
    if (重创.激活) {
      上睑闭 = 0.23;
      下睑抬 = 0.19;
      眼皮倾 = -0.42;
      眉高 = 0.02;
      眉倾 = 0.36;
      下巴张 = 0.24 + Math.abs(重创.震波) * 0.16;
      嘴撅 = 0.55;
      腮鼓 = 1.24;
      红晕度 = 0.96;
      鼻红度 = 0.72;
      头仰X = -0.22 * 重创.包络;
      头歪Z = 重创.推向 * 0.42 * 重创.包络;
    } else if (是打晕) {
      眩晕显 = 1;
      上睑闭 = -0.84;
      下睑抬 = -0.50;
      眉高 = 0.06;
      眉倾 = 0.38;
      下巴张 = 0.14;
      嘴撅 = 0.82;
      红晕度 = 0.85;
      头看偏Y = Math.sin(t * 5.0) * 0.48;
      头歪Z = Math.cos(t * 6.2) * 0.32;
      头仰X = Math.sin(t * 4.2) * 0.18;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是撞车) {
      // 委屈紧闭哭哭眼（跟男孩狠瞪龇牙完全不同）
      上睑闭 = 0.24;
      下睑抬 = 0.20;
      眼皮倾 = -0.44;
      眉高 = 0.03;
      眉倾 = 0.44;
      下巴张 = 0.22;
      嘴撅 = 0.72;
      腮鼓 = 1.18;
      红晕度 = 1.0;
      鼻红度 = 0.78;
      汗滴显 = 1;
      头看偏Y = Math.sin(t * 14) * 0.32;
      头歪Z = Math.sin(t * 17) * 0.28;
    } else if (是急刹) {
      上睑闭 = -0.96;
      下睑抬 = -0.60;
      眉高 = 0.09;
      眉倾 = 0.36;
      瞳缩 = 0.46;
      瞳看Y = 0.08;
      下巴张 = 0.52;
      嘴撅 = 0.90;
      嘴笑宽 = 0.68;
      红晕度 = 0.74;
      汗滴显 = 1;
      头仰X = -0.28;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是攻击) {
      // 抛媚眼飞吻攻击：一侧眼俏皮闭上飞吻、脸颊泛大红晕
      上睑闭 = -0.72;
      下睑抬 = -0.18;
      眼皮倾 = 0.12;
      眉高 = 0.06;
      眉倾 = 0.20;
      瞳缩 = 1.12;
      瞳看X = 攻向 * 0.46;
      下巴张 = 0.04;
      嘴撅 = 攻撅嘴;
      嘴笑宽 = 攻笑宽;
      腮鼓 = 攻鼓腮;
      红晕度 = 0.96;
      鼻红度 = 0.42;
      左眨闭 = 攻相01 >= 0.18 && 攻相01 < 0.76 && 攻向 > 0 ? 0.98 : 0;
      右眨闭 = 攻相01 >= 0.18 && 攻相01 < 0.76 && 攻向 < 0 ? 0.98 : 0;
      头看偏Y = 攻甩头;
      头仰X = 攻仰角;
      头歪Z = -攻向 * 0.18;
    } else if (是大喷 || (有氨气 && !是双喷)) {
      // 大喷：女战神飙车高喊，柳眉倒竖，星眸暴睁，嘴张欢呼大叫
      上睑闭 = -0.94;
      下睑抬 = -0.56;
      眉高 = 0.03;
      眉倾 = -0.44;
      眉前探 = 0.025;
      瞳缩 = 0.72;
      下巴张 = 0.72 + Math.sin(t * 26) * 0.06;
      嘴笑宽 = 1.24;
      红晕度 = 0.88;
      鼻红度 = 0.48;
      舌伸 = 0.45;
      青筋显 = 0.8;
      头仰X = 0.16;
      左眨闭 = 0;
      右眨闭 = 0;
    } else if (是双喷) {
      // 连喷：甜酷咯咯笑颜 + 俏皮眉眼节奏眨
      const 律 = Math.sin(t * 7.2);
      const 鼓相 = Math.max(0, 律);
      上睑闭 = -0.68;
      下睑抬 = -0.22;
      眼皮倾 = 0.14;
      眉高 = 0.05;
      眉倾 = 0.16;
      瞳缩 = 1.12;
      瞳看X = Math.sin(t * 3.0) * 0.20 + 侧偏 * 0.24;
      下巴张 = 0.22 + (1 - 鼓相) * 0.28;
      嘴笑宽 = 1.26;
      腮鼓 = 1.0 + 鼓相 * 0.14;
      红晕度 = 0.82;
      头看偏Y = Math.sin(t * 2.4) * 0.26 + 侧偏 * 0.36;
      头歪Z = Math.sin(t * 4.8) * 0.14;
      头仰X = 0.08;
    } else if (是小喷) {
      // 小喷：鼓起樱桃气鼓鼓嘟嘟嘴 + 单眼俏皮眨
      上睑闭 = -0.64;
      下睑抬 = -0.24;
      眉高 = 0.02;
      眉倾 = -0.24;
      下巴张 = 0.03;
      嘴撅 = 0.94;
      嘴笑宽 = 0.74;
      腮鼓 = 1.32;
      红晕度 = 0.84;
      鼻红度 = 0.38;
      右眨闭 = 0.94;
      头歪Z = 0.15;
      头仰X = 0.08;
    } else if (是冲线) {
      // 冲线：三百六十度狂转飞辫子，闭单眼抛开心媚眼，张嘴甜笑欢呼
      const 媚眼 = Math.sin(t * 4.8);
      上睑闭 = -0.78;
      下睑抬 = -0.14;
      眉高 = 0.09;
      眉倾 = 0.30;
      瞳缩 = 1.20;
      下巴张 = 0.64 + Math.sin(t * 15) * 0.10;
      嘴笑宽 = 1.36;
      腮鼓 = 1.06;
      红晕度 = 0.98;
      鼻红度 = 0.44;
      舌伸 = 0.28;
      左眨闭 = 媚眼 > 0.52 ? Math.min(1, ((媚眼 - 0.52) / 0.48) * 1.15) : 0;
      右眨闭 = 媚眼 < -0.52 ? Math.min(1, ((-媚眼 - 0.52) / 0.48) * 1.15) : 0;
      头看偏Y = 0;
      头仰X = -0.16 + Math.sin(t * 10.5) * 0.14;
      头歪Z = Math.sin(t * 6.8) * 0.26;
    } else if (是倒车) {
      上睑闭 = -0.64;
      下睑抬 = -0.24;
      眉高 = 0.06;
      眉倾 = 0.24;
      瞳缩 = 0.96;
      瞳看X = -侧偏 * 0.30;
      下巴张 = 0.04;
      嘴撅 = 0.54;
      红晕度 = 0.68;
      汗滴显 = 0.65;
      头看偏Y = (侧偏 >= 0 ? 1 : -1) * 2.45;
      头仰X = -0.08;
      头歪Z = 0.16;
    } else if (是飞天 || 是空中滞空) {
      上睑闭 = -0.88;
      下睑抬 = -0.52;
      眉高 = 0.08;
      眉倾 = 0.26;
      瞳看Y = -0.20;
      下巴张 = 0.38;
      嘴笑宽 = 1.24;
      红晕度 = 0.74;
      头仰X = -0.18;
      头歪Z = Math.sin(t * 3.4) * 0.16;
    } else if (是起步) {
      // 起步等待：认真皱起小弯眉，目光亮晶晶直盯前方，边抖边频繁眨眼
      上睑闭 = -0.72;
      下睑抬 = -0.36;
      眼皮倾 = 0.12;
      眉高 = -0.01;
      眉倾 = -0.22;
      瞳缩 = 1.08;
      下巴张 = 0.05;
      嘴撅 = 0.24;
      嘴笑宽 = 1.12;
      腮鼓 = 1.08;
      红晕度 = 0.72;
      鼻红度 = 0.28;
      头仰X = 0.08 + Math.sin(t * 28) * 0.035;
      头歪Z = Math.sin(t * 4.5) * 0.06;
    } else if (this.当前动作 === '拐弯歪身子' || 漂移度 > 0.2 || Math.abs(侧偏) > 0.18) {
      // 拐弯歪头杀：外侧眼轻眨媚眼，歪着小脑袋嘴角甜笑
      const 弯向 = Math.abs(侧偏) > 0.05 ? Math.sign(侧偏) : 1;
      上睑闭 = -0.72;
      下睑抬 = -0.32;
      眼皮倾 = 0.14;
      眉高 = 0.03;
      眉倾 = 0.12;
      瞳看X = 弯向 * 0.44;
      下巴张 = 0.18 + 漂移度 * 0.14;
      嘴笑宽 = 1.24;
      红晕度 = 0.74;
      if (弯向 > 0) 左眨闭 = 0.88;
      else 右眨闭 = 0.88;
      头看偏Y = 弯向 * (0.44 + 漂移度 * 0.24);
      头歪Z = -弯向 * (0.28 + 漂移度 * 0.16);
    } else if (有效速度 > 2.5) {
      上睑闭 = -0.78;
      下睑抬 = -0.44;
      眉高 = 0.02;
      眉倾 = 0.08;
      下巴张 = 0.10 + Math.sin(t * 6.5) * 0.03;
      嘴笑宽 = 1.16;
      红晕度 = 0.62;
      头看偏Y = 侧偏 * 0.32;
      头仰X = Math.min(0.12, 速度比 * 0.06);
    } else {
      // 等候闲停：温柔歪头卖萌，四处顾盼，甜甜微笑，伴随高频明显眨眼
      const 环顾 = Math.sin(t * 1.1);
      上睑闭 = -0.76;
      下睑抬 = -0.44;
      眉高 = 0.02 + Math.sin(t * 1.8) * 0.015;
      眉倾 = 0.10 + Math.sin(t * 1.3) * 0.08;
      瞳看X = 环顾 * 0.36;
      瞳看Y = Math.sin(t * 2.0) * 0.10;
      下巴张 = 0.05 + Math.max(0, Math.sin(t * 1.7)) * 0.05;
      嘴笑宽 = 1.16;
      红晕度 = 0.64;
      头看偏Y = 环顾 * 0.42;
      头歪Z = 0.12 * Math.sin(t * 1.45 + 0.6);
    }

    眉高 *= 夸张;
    眉倾 *= 夸张;
    下巴张 = Math.min(0.88, 下巴张 * (0.68 + 夸张 * 0.32));
    红晕度 = Math.min(1.0, 红晕度 * Math.max(0.95, 夸张));

    const 态 = this.表情态;
    const rate = 1 - Math.exp(-(是攻击 || 是大喷 || 重创.激活 ? 26 : 14) * dt);
    const lerpV = (cur: number, tgt: number) => cur + (tgt - cur) * rate;
    态.眉高 = lerpV(态.眉高, 眉高);
    态.眉倾 = lerpV(态.眉倾, 眉倾);
    态.眉前探 = lerpV(态.眉前探, 眉前探);
    态.上睑闭 = lerpV(态.上睑闭, 上睑闭);
    态.下睑抬 = lerpV(态.下睑抬, 下睑抬);
    态.眼皮倾 = lerpV(态.眼皮倾, 眼皮倾);
    态.瞳缩 = lerpV(态.瞳缩, 瞳缩);
    态.瞳看X = lerpV(态.瞳看X, 瞳看X);
    态.瞳看Y = lerpV(态.瞳看Y, 瞳看Y);
    态.斗鸡 = lerpV(态.斗鸡, 斗鸡);
    态.下巴张 = lerpV(态.下巴张, 下巴张);
    态.下巴歪Z = lerpV(态.下巴歪Z, 下巴歪Z);
    态.嘴撅 = lerpV(态.嘴撅, 嘴撅);
    态.嘴笑宽 = lerpV(态.嘴笑宽, 嘴笑宽);
    态.腮鼓 = lerpV(态.腮鼓, 腮鼓);
    态.红晕度 = lerpV(态.红晕度, 红晕度);
    态.鼻孔张 = lerpV(态.鼻孔张, 鼻孔张);
    态.鼻红度 = lerpV(态.鼻红度, 鼻红度);
    态.舌伸 = lerpV(态.舌伸, 舌伸);
    态.舌甩 = lerpV(态.舌甩, 舌甩);
    态.舌歪 = lerpV(态.舌歪, 舌歪);
    态.青筋显 = lerpV(态.青筋显, 青筋显);
    态.汗滴显 = lerpV(态.汗滴显, 汗滴显);
    态.眩晕显 = lerpV(态.眩晕显, 眩晕显);
    态.头看偏Y = lerpV(态.头看偏Y, 头看偏Y);
    态.头仰X = lerpV(态.头仰X, 头仰X);
    态.头歪Z = lerpV(态.头歪Z, 头歪Z);
    态.左眨闭 = 左眨闭;
    态.右眨闭 = 右眨闭;

    const 地面Y = 获取局部地面高度(0, 0, 环境);
    const 飘波 =
      是冲线
        ? Math.abs(Math.sin(t * 8.4)) * 0.64 * k
        : Math.sin(t * (加速中 ? 7.0 : 3.3)) * (加速中 ? 0.08 : 0.11) * k;
    const 撞震偏移X = 是撞车 ? Math.sin(t * 28) * 0.13 * k : 0;
    const 撞震偏移Y = 是撞车 ? Math.abs(Math.sin(t * 22)) * 0.22 * k : 0;
    const 复高低 = 是复位 ? Math.sin(Math.min(1, 复相 / 0.72) * Math.PI) * 1.15 * k : 0;
    const 基础离地 = (1.44 * 浮高 + (是飞天 ? 0.42 : 0)) * k;

    this.头飘枢.position.set(
      (惯性态.离心甩 * 0.10 + 攻横移) * k + 撞震偏移X,
      地面Y + 基础离地 + 飘波 + 撞震偏移Y + 复高低 + 惯性态.垂压 * 0.16 * k,
      惯性态.纵拉 * 0.10 * k
    );

    const 冲线弹缩 = 是冲线 ? Math.sin(t * 16.8 - 0.65) * 0.08 : 0;
    const 弹压Y = Math.max(0.84, Math.min(1.20, 1 + 惯性态.垂压 * 0.12 - 重创.扁压 * 0.22 + 冲线弹缩));
    const 弹胀XZ = 1 / Math.sqrt(弹压Y);
    this.头飘枢.scale.set(
      弹胀XZ * (1 + 重创.扁压 * 0.16),
      弹压Y,
      弹胀XZ * (1 + Math.max(0, 惯性态.纵拉) * 0.08)
    );

    const 起步抖 = 是起步 ? Math.sin(t * 36) * 0.045 : 0;
    this.头本体枢.rotation.set(
      态.头仰X + 惯性态.纵拉 * 0.14 + 起步抖,
      态.头看偏Y + this.冲线旋转角 + (是复位 ? 复相 * Math.PI * 2 : 0),
      态.头歪Z - 惯性态.离心甩 * 0.14
    );

    this.左眉枢.position.y = this.眉锚L[1] + 态.眉高 * k;
    this.右眉枢.position.y = this.眉锚R[1] + (态.眉高 + (是倒车 ? 0.04 : 0)) * k;
    this.左眉枢.position.z = this.眉锚L[2] + 态.眉前探 * k;
    this.右眉枢.position.z = this.眉锚R[2] + 态.眉前探 * k;
    this.左眉枢.rotation.z = 态.眉倾;
    this.右眉枢.rotation.z = -态.眉倾 + (是倒车 ? 0.16 : 0);

    const 眨L = Math.max(0, Math.min(1, 态.左眨闭));
    const 眨R = Math.max(0, Math.min(1, 态.右眨闭));
    const 左上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨L));
    const 右上闭 = Math.max(-0.98, Math.min(0.36, 态.上睑闭 + (0.25 - 态.上睑闭) * 眨R));
    const 左下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨L));
    const 右下抬 = Math.max(-0.65, Math.min(0.36, 态.下睑抬 + (0.21 - 态.下睑抬) * 眨R));
    this.左上眼皮.rotation.set(左上闭, 0, -态.眼皮倾);
    this.右上眼皮.rotation.set(右上闭, 0, 态.眼皮倾);
    this.左下眼皮.rotation.set(-左下抬, 0, 态.眼皮倾 * 0.65);
    this.右下眼皮.rotation.set(-右下抬, 0, -态.眼皮倾 * 0.65);

    // 驱动飞吻立体爱心弹道
    const 飞吻进度 = 是攻击 && 攻相01 >= 0.22 && 攻相01 < 0.72 ? (攻相01 - 0.22) / 0.50 : -1;
    if (飞吻进度 >= 0) {
      this.飞吻喷射组.visible = true;
      const u = 飞吻进度;
      const dist = (0.16 + Math.pow(u, 0.75) * 3.10) * k;
      const floatY = (0.34 * Math.sin(u * Math.PI) + 0.16 * u) * k;
      this.主爱心弹.position.set(0, floatY, dist);
      const pop = 0.85 + Math.sin(Math.min(1, u * 2.4) * Math.PI) * 0.55;
      this.主爱心弹.scale.setScalar(pop);
      this.主爱心弹.rotation.set(0, Math.sin(u * 10) * 0.35, Math.sin(u * 12) * 0.24);
      this.爱心材.opacity = u < 0.72 ? 0.94 : Math.max(0, 0.94 * (1 - (u - 0.72) / 0.28));

      for (let i = 0; i < this.爱心飞沫组.length; i++) {
        const 小心 = this.爱心飞沫组[i];
        const cfg = this.爱心飞沫偏置[i];
        const du = (u - cfg.delay) / (1 - cfg.delay);
        if (du <= 0 || du >= 1) {
          小心.visible = false;
        } else {
          小心.visible = true;
          const p = Math.pow(du, 0.78);
          小心.position.set(
            cfg.vx * p * 1.40 * k,
            (cfg.vy * p * 1.25 + 0.22 * Math.sin(du * Math.PI)) * k,
            (0.10 + cfg.vz * p * 2.95) * k
          );
          小心.rotation.z = Math.sin(t * 14 + i) * 0.42;
          小心.scale.setScalar(0.85 + 0.35 * Math.sin(du * Math.PI));
        }
      }
    } else {
      this.飞吻喷射组.visible = false;
    }

    this.左瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X - 态.斗鸡, 0);
    this.右瞳枢.rotation.set(-态.瞳看Y, 态.瞳看X + 态.斗鸡, 0);
    this.左瞳枢.scale.set(态.瞳缩, 态.瞳缩, 1);
    this.右瞳枢.scale.set(态.瞳缩, 态.瞳缩, 1);

    const 显示眩晕 = 态.眩晕显 > 0.35;
    this.左眩晕眼.visible = 显示眩晕;
    this.右眩晕眼.visible = 显示眩晕;
    if (显示眩晕) {
      this.左眩晕眼.rotation.z = t * 14;
      this.右眩晕眼.rotation.z = -t * 14;
    }

    this.鼻子网.scale.set(态.鼻孔张, 1, 1);
    this.鼻材.color.copy(this.肤色RGB).lerp(this.鼻红RGB, 态.鼻红度);

    const 鼓差 = Math.max(0, 态.腮鼓 - 1.04);
    if (鼓差 > 0.01) {
      this.左腮帮.visible = true;
      this.右腮帮.visible = true;
      const sc = 0.56 + 鼓差 * 1.45;
      this.左腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
      this.右腮帮.scale.set(sc, sc * 0.88, sc * 0.78);
    } else {
      this.左腮帮.visible = false;
      this.右腮帮.visible = false;
    }
    this.红晕材.opacity = 态.红晕度 * 0.56;

    const 张口度 = Math.max(0.03, 态.下巴张);
    const 显嘟嘴 = 态.嘴撅 > 0.30;
    this.嘟嘴环.visible = 显嘟嘴;
    this.上唇枢.visible = !显嘟嘴;
    this.下唇枢.visible = !显嘟嘴;

    if (显嘟嘴) {
      const p = 0.58 + 态.嘴撅 * 0.52;
      this.嘟嘴环.scale.set(p, p * (0.95 + Math.sin(t * 18) * 0.08), 1.15);
      this.嘴腔片.scale.set(0.40 * p, 0.34 * p, 0.22);
      this.上牙排.visible = false;
      this.下牙排.visible = false;
    } else {
      const 嘴宽 = 态.嘴笑宽;
      this.嘴腔片.scale.set(1.04 * 嘴宽, 0.14 + 张口度 * 0.88, 0.24);
      this.上唇枢.position.set(0, (0.014 + 张口度 * 0.038) * k, 0);
      this.上唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.position.set(0, (-0.016 - 张口度 * 0.135) * k, -张口度 * 0.022 * k);
      this.下唇枢.scale.set(嘴宽, 1, 1);
      this.下唇枢.rotation.z = 态.下巴歪Z * 0.6;
      this.上牙排.visible = 张口度 > 0.22;
      this.上牙排.position.set(0, (0.024 + 张口度 * 0.032) * k, 0.008 * k);
      this.下牙排.visible = 张口度 > 0.36;
      this.下牙排.position.set(0, (-0.026 - 张口度 * 0.098) * k, 0.002 * k);
    }

    const 显舌头 = (态.舌伸 > 0.10 || 张口度 > 0.42) && !显嘟嘴;
    this.舌头枢.visible = 显舌头;
    if (显舌头) {
      this.舌头枢.position.set(0, (-0.035 - 张口度 * 0.050) * k, (0.012 + 态.舌伸 * 0.048) * k);
      this.舌头枢.rotation.set(0.18 + 态.舌甩 * 0.32, 态.舌甩 * 0.38, 态.舌歪);
    }

    const 吹气感 = Math.max(0, 态.嘴撅 * (加速中 ? 1.0 : 0.0));
    this.喷气风环.visible = 吹气感 > 0.25;
    if (this.喷气风环.visible) {
      const f = (t * 4.5) % 1;
      this.喷气风环.position.set(0, -0.32 * k, this.嘴基准Z + (0.12 + f * 0.56) * k);
      const rs = 0.55 + f * 1.1;
      this.喷气风环.scale.set(rs, rs, 1);
      this.喷气风材.opacity = (1 - f) * 吹气感 * 0.68;
    }

    // 活蹦乱跳的双马尾 + 呆毛 + 摇晃耳坠物理摆动
    const 耳扇 = 是冲线 ? Math.sin(t * 18) * 0.32 : Math.sin(t * 5.2) * 0.05;
    const 耳贴 = Math.min(0.32, 速度比 * 0.16);
    this.左耳枢.rotation.y = -0.26 - 耳贴 + 耳扇;
    this.右耳枢.rotation.y = 0.26 + 耳贴 - 耳扇;

    const 耳坠摆Z = -惯性态.离心甩 * 0.36 + Math.sin(t * 6.5) * 0.12 + (是冲线 ? 0.55 : 0);
    const 耳坠摆X = Math.min(0.45, 速度比 * 0.22 + 惯性态.纵拉 * 0.24);
    this.左耳坠枢.rotation.set(耳坠摆X, 0, 耳坠摆Z);
    this.右耳坠枢.rotation.set(耳坠摆X, 0, 耳坠摆Z);

    const 辫后飘 = 是急刹 ? -0.58 : Math.min(0.68, 速度比 * 0.38 + (是大喷 ? 0.24 : 0));
    const 辫外甩 = 是冲线
      ? 0.92 + Math.sin(t * 16.8) * 0.16
      : 0.08 + Math.min(0.36, 速度比 * 0.14) + Math.sin(t * (是冲线 ? 16.8 : 4.2 + 速度比 * 4.5)) * (0.06 + 速度比 * 0.04) - 惯性态.垂压 * 0.45;
    const 辫攻击摆L = 是攻击 ? -攻向 * 0.48 : 0;
    const 辫攻击摆R = 是攻击 ? 攻向 * 0.48 : 0;
    this.左辫枢.rotation.set(辫后飘 + Math.sin(t * 7.2) * 0.06, -Math.min(0.42, 速度比 * 0.22), 辫外甩 - 惯性态.离心甩 * 0.28 + 辫攻击摆L);
    this.右辫枢.rotation.set(辫后飘 + Math.cos(t * 7.2) * 0.06, Math.min(0.42, 速度比 * 0.22), -辫外甩 - 惯性态.离心甩 * 0.28 + 辫攻击摆R);

    const 风压 = Math.min(0.62, 速度比 * 0.28 + (是大喷 ? 0.26 : 0));
    this.顶呆毛枢.rotation.set(
      -风压 * 0.8 + Math.sin(t * (是冲线 ? 16.8 : 8.5 + 速度比 * 9)) * (是冲线 ? 0.34 : 0.12),
      是冲线 ? Math.sin(t * 14) * 0.3 : 0,
      -侧偏 * 0.30 + Math.cos(t * 7.5) * 0.08
    );

    const 显青筋 = 态.青筋显 > 0.35;
    this.左青筋.visible = 显青筋;
    this.右青筋.visible = 显青筋;
    if (显青筋) {
      const pulse = 0.92 + Math.abs(Math.sin(t * 18)) * 0.30;
      this.左青筋.scale.set(pulse, pulse, pulse);
      this.右青筋.scale.set(pulse, pulse, pulse);
    }

    const 显汗 = 态.汗滴显 > 0.35;
    this.汗滴.visible = 显汗;
    if (显汗) {
      const drop = (t * 2.4) % 1;
      this.汗滴.position.y = (0.30 - drop * 0.24) * k;
      this.汗滴.scale.setScalar(0.8 + (1 - drop) * 0.35);
    }

    this.模型组.updateWorldMatrix(true, false);
    this.头飘枢.getWorldQuaternion(_人头四元数);
    _人头向量2.set(0, 0, -1).applyQuaternion(_人头四元数).normalize();

    for (let i = 0; i < this.残影队列.length; i++) {
      const g = this.残影队列[i];
      if (g.存活时间 < g.寿命) {
        g.存活时间 += dt;
        const 进度 = g.存活时间 / g.寿命;
        if (进度 >= 1) {
          g.mesh.visible = false;
        } else {
          g.mesh.visible = true;
          this.模型组.worldToLocal(_人头向量1.copy(g.世界坐标).addScaledVector(g.后移方向, 进度 * 1.45));
          g.mesh.position.copy(_人头向量1);
          g.mesh.quaternion.copy(g.世界四元数);
          const sc = 1 - 进度 * 0.20;
          g.mesh.scale.copy(g.总缩放).multiplyScalar(sc);
          const alpha = g.初始透明度 * Math.pow(1 - 进度, 1.5);
          g.头材.opacity = alpha;
          g.发材.opacity = alpha * 0.9;
        }
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线) {
      this.残影采样计时 += dt;
      const 间隔 = 是大喷 ? 0.028 : 是冲线 ? 0.036 : 0.042;
      if (this.残影采样计时 >= 间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.头飘枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_人头向量2, 0.22);
        this.头本体枢.getWorldQuaternion(可用.世界四元数);
        可用.总缩放.copy(this.头飘枢.scale);
        可用.后移方向.copy(_人头向量2);
        可用.头材.color.setHex(是冲线 ? 0xfacc15 : 是大喷 ? 0xf43f5e : 0xfda4af);
        可用.发材.color.setHex(是冲线 ? 0xf472b6 : 是大喷 ? 0xfbbf24 : 0xc084fc);
        可用.初始透明度 = 是大喷 ? 0.42 : 是冲线 ? 0.34 : 0.30;
        可用.存活时间 = 0;
        可用.寿命 = 0.22;
      }
    }
  }
}
// ==========================================
// 二、模型注册工厂
// ==========================================
export const 所有预设模型: (() => 基类模型)[] = [
  () => new 丑黄蛤蟆模型(),
  () => new 跑步假人模型(),
  () => new 多脚纸箱模型(),
  () => new 葱仔仔模型(),
  () => new 白色大肥蛆模型(),
  () => new 黄色史莱姆模型(),
  () => new 轮椅大圣模型(),
  () => new 杯杯菇模型(),
  () => new 大脚牛模型(),
  () => new 小肥石模型(),
  () => new 袋鼠单王模型(),
  () => new 熊猫警察模型(),
  () => new 狗熊警官模型(),
];

// ==========================================
// 三、道具标准基类 (BaseItem)
// ==========================================
export abstract class 基类道具 {
  id: string;
  名称: string;
  描述: string;
  模型组: THREE.Group;
  参数: Record<string, any> = {};

  constructor(id: string, 名称: string, 描述: string) {
    this.id = id;
    this.名称 = 名称;
    this.描述 = 描述;
    this.模型组 = new THREE.Group();
    this.模型组.name = 名称;
  }

  abstract 构建(): void;
  abstract 获取参数定义(): 参数定义[];
  abstract 更新(时间: number, 增量: number): void;
  abstract 触发效果(): string;
  abstract 重置(): void;

  应用参数(新参数: Record<string, any>) {
    Object.assign(this.参数, 新参数);
    this.重构();
  }

  重构() {
    while (this.模型组.children.length > 0) {
      const 子 = this.模型组.children[0];
      this.模型组.remove(子);
    }
    this.构建();
  }

  销毁() {
    this.模型组.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        子对象Dispose(obj.material);
      }
    });
  }
}

export class 假终点道具 extends 基类道具 {
  private 漩涡: THREE.Mesh | null = null;
  private 计时 = 0;
  private 弹飞 = false;

  constructor() {
    super('fake_gate', '假终点', '立在大路正中的虚假胜利拱门，冲入后吸住并倒弹反向');
    this.参数 = { 拱门宽度: 4.4, 反弹距离: 50 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '拱门宽度', 名称: '门洞宽度', 类型: '数字', 最小值: 3.0, 最大值: 7.0, 步长: 0.2, 默认值: 4.4 },
      { 键: '反弹距离', 名称: '反弹米数', 类型: '数字', 最小值: 20, 最大值: 100, 步长: 5, 默认值: 50 },
    ];
  }

  构建() {
    const w = this.参数.拱门宽度 || 4.4;
    const 柱材 = 粗糙着色(0xdddddd);
    const 柱左 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.8, 10), 柱材);
    柱左.position.set(-w / 2, 1.9, 0);
    const 柱右 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.8, 10), 柱材);
    柱右.position.set(w / 2, 1.9, 0);
    const 梁 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.5, 0.5), 光滑着色(0xff3333));
    梁.position.set(0, 3.8, 0);

    const 漩涡几何 = new THREE.PlaneGeometry(w - 0.4, 3.4);
    this.漩涡 = new THREE.Mesh(
      漩涡几何,
      new THREE.MeshBasicMaterial({ color: 0xaa22ff, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    this.漩涡.position.set(0, 1.8, 0);
    this.模型组.add(柱左, 柱右, 梁, this.漩涡);
  }

  更新(时间: number, 增量: number) {
    this.计时 += 增量;
    if (this.漩涡) {
      this.漩涡.rotation.z = Math.sin(this.计时 * 3) * 0.1;
    }
  }

  触发效果() {
    this.弹飞 = true;
    return `碰壁假终点了！被倒弹回退了 ${this.参数.反弹距离 || 50} 米！`;
  }

  重置() {
    this.弹飞 = false;
  }
}

export class 飞天马桶道具 extends 基类道具 {
  private 计时 = 0;
  private 扣头 = false;

  constructor() {
    super('homing_toilet', '飞天马桶', '贴地自导火箭抽水马桶，直接扣在第一名头上');
    this.参数 = { 飞行速度: 60, 遮挡秒数: 2.5 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '飞行速度', 名称: '火箭冲刺速度', 类型: '数字', 最小值: 40, 最大值: 90, 步长: 5, 默认值: 60 },
      { 键: '遮挡秒数', 名称: '扣头失明秒数', 类型: '数字', 最小值: 1.0, 最大值: 5.0, 步长: 0.5, 默认值: 2.5 },
    ];
  }

  构建() {
    const 盆 = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), 光滑着色(0xffffff));
    盆.scale.set(1.0, 0.8, 1.3);
    盆.position.y = 0.55;
    const 水箱 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.55), 光滑着色(0xf5f5f5));
    水箱.position.set(0, 1.15, -0.7);
    const 搋子 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), 粗糙着色(0xd2a679));
    搋子.position.set(0, 1.9, -0.7);
    this.模型组.add(盆, 水箱, 搋子);
  }

  更新(时间: number, 增量: number) {
    this.计时 += 增量;
    this.模型组.position.y = this.扣头 ? 2.2 : 0.4 + Math.sin(this.计时 * 6) * 0.15;
  }

  触发效果() {
    this.扣头 = true;
    return `被马桶扣头了！眼前全黑 ${this.参数.遮挡秒数 || 2.5} 秒，泥汤子黏地跑不动了！`;
  }

  重置() {
    this.扣头 = false;
  }
}

export class 弹簧香蕉皮道具 extends 基类道具 {
  private 弹飞 = false;

  constructor() {
    super('spring_peel', '弹簧香蕉皮', '底部装压缩镀铬弹簧的大黄香蕉皮，踩中弹飞八米高');
    this.参数 = { 弹跳高度: 8 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '弹跳高度', 名称: '垂直弹飞高度', 类型: '数字', 最小值: 4, 最大值: 15, 步长: 1, 默认值: 8 },
    ];
  }

  构建() {
    const 弹簧材 = 金属着色(0xcccccc);
    for (let i = 0; i < 5; i++) {
      const 圈 = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.08, 6, 12), 弹簧材);
      圈.position.y = i * 0.12;
      圈.rotation.x = Math.PI / 2;
      this.模型组.add(圈);
    }
    const 皮材 = 光滑着色(0xffdf00);
    for (let i = 0; i < 4; i++) {
      const 皮 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 0.9, 6), 皮材);
      皮.rotation.z = 1.1;
      皮.rotation.y = (i * Math.PI) / 2;
      皮.position.set(Math.cos((i * Math.PI) / 2) * 0.3, 0.7, Math.sin((i * Math.PI) / 2) * 0.3);
      this.模型组.add(皮);
    }
  }

  更新(时间: number, 增量: number) {
    if (this.弹飞) {
      this.模型组.position.y = 1.0 + Math.sin(时间 * 10) * 1.5;
    }
  }

  触发效果() {
    this.弹飞 = true;
    return `踩雷了！直接被弹簧蹦起 ${this.参数.弹跳高度 || 8} 米高空中转筋！`;
  }

  重置() {
    this.弹飞 = false;
    this.模型组.position.y = 0;
  }
}

export class 假身镜道具 extends 基类道具 {
  constructor() {
    super('mirror', '假身镜', '召唤两具同步全息假人，被撞碎闪盲敌方视线');
    this.参数 = { 假人数量: 2 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '假人数量', 名称: '分身数量', 类型: '数字', 最小值: 1, 最大值: 4, 步长: 1, 默认值: 2 },
    ];
  }

  构建() {
    const 框 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.12, 8, 20), 金属着色(0xd4af37));
    const 镜 = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x88ccff, roughness: 0.1, metalness: 0.9 })
    );
    this.模型组.add(框, 镜);
  }

  更新(时间: number, 增量: number) {
    this.模型组.position.y = 1.2 + Math.sin(时间 * 3) * 0.2;
    this.模型组.rotation.y = 时间 * 1.5;
  }

  触发效果() {
    return `假身破碎了！${this.参数.假人数量 || 2} 个假人扰敌，撞击者眼睛被闪瞎！`;
  }

  重置() {}
}

export class 砸地大锤道具 extends 基类道具 {
  private 砸 = false;
  private 计时 = 0;

  constructor() {
    super('hammer', '砸地大锤', '火箭充气大红锤，猛砸路面产生扩散震波掀翻周围');
    this.参数 = { 震波半径: 25 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '震波半径', 名称: '砸地波及范围', 类型: '数字', 最小值: 10, 最大值: 40, 步长: 5, 默认值: 25 },
    ];
  }

  构建() {
    const 柄 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), 金属着色(0x555555));
    柄.position.y = 1.1;
    const 头 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.4, 8), 光滑着色(0xee2222));
    头.rotation.z = Math.PI / 2;
    头.position.y = 2.0;
    this.模型组.add(柄, 头);
  }

  更新(时间: number, 增量: number) {
    this.计时 += 增量;
    if (this.砸) {
      this.模型组.rotation.x = Math.max(0, Math.sin(this.计时 * 10) * 1.5);
    }
  }

  触发效果() {
    this.砸 = true;
    return `大锤砸地！震波扩开 ${this.参数.震波半径 || 25} 米，所有小喷被震断！`;
  }

  重置() {
    this.砸 = false;
    this.模型组.rotation.set(0, 0, 0);
  }
}

export const 所有预设道具: (() => 基类道具)[] = [
  () => new 假终点道具(),
  () => new 飞天马桶道具(),
  () => new 弹簧香蕉皮道具(),
  () => new 假身镜道具(),
  () => new 砸地大锤道具(),
];

// ==========================================
// 四、赛道标准基类 (BaseTrack)
// ==========================================
export abstract class 基类赛道 {
  id: string;
  名称: string;
  描述: string;
  场景组: THREE.Group;
  参数: Record<string, any> = {};

  constructor(id: string, 名称: string, 描述: string) {
    this.id = id;
    this.名称 = 名称;
    this.描述 = 描述;
    this.场景组 = new THREE.Group();
    this.场景组.name = 名称;
  }

  abstract 构建(): void;
  abstract 获取参数定义(): 参数定义[];
  abstract 更新(时间: number, 增量: number): void;
  abstract 踩坑测试(车位: THREE.Vector3): string | null;

  应用参数(新参数: Record<string, any>) {
    Object.assign(this.参数, 新参数);
    this.重构();
  }

  重构() {
    while (this.场景组.children.length > 0) {
      const 子 = this.场景组.children[0];
      this.场景组.remove(子);
    }
    this.构建();
  }

  销毁() {
    this.场景组.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        子对象Dispose(obj.material);
      }
    });
  }
}

export class 假悬崖标准赛道 extends 基类赛道 {
  constructor() {
    super('mirage', '假悬崖', '画出来的假近道薄如纸片一踩就掉坑，悬崖底藏着真气流');
    this.参数 = { 假路长: 18 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '假路长', 名称: '纸片假路长度', 类型: '数字', 最小值: 10, 最大值: 30, 步长: 2, 默认值: 18 },
    ];
  }

  构建() {
    const 主路 = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 40), 粗糙着色(0x333333));
    const 假路 = new THREE.Mesh(
      new THREE.PlaneGeometry(5, this.参数.假路长 || 18),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    假路.rotation.x = -Math.PI / 2;
    假路.position.set(7, 0.21, 10);

    const 坑 = new THREE.Mesh(new THREE.BoxGeometry(7, 1, 20), 粗糙着色(0x110505));
    坑.position.set(7, -8, 10);

    const 气流 = new THREE.Mesh(
      new THREE.BoxGeometry(5, 0.2, 22),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    气流.position.set(-7, -2.5, 10);
    this.场景组.add(主路, 假路, 坑, 气流);
  }

  更新(时间: number, 增量: number) {}

  踩坑测试(车位: THREE.Vector3) {
    if (车位.x > 4.5 && 车位.x < 9.5 && 车位.z > 2 && 车位.z < (this.参数.假路长 || 18)) {
      return '掉下去了！画出来的绿路是假路，直接摔进悬崖底！';
    }
    if (车位.x < -4.5 && 车位.x > -9.5 && 车位.z > 0 && 车位.z < 20) {
      return '走对路了！悬崖底下是隐形气流近道，一口气超车！';
    }
    return null;
  }
}

export class 碰壁假终点标准赛道 extends 基类赛道 {
  constructor() {
    super('doppelganger', '碰壁假终点', '冲刺并排三座门，两座是反弹弹簧网，唯有一座真门');
    this.参数 = { 反弹强弱: 100 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '反弹强弱', 名称: '反弹米数', 类型: '数字', 最小值: 50, 最大值: 200, 步长: 10, 默认值: 100 },
    ];
  }

  构建() {
    const 路 = new THREE.Mesh(new THREE.BoxGeometry(22, 0.4, 35), 粗糙着色(0x2b2b2b));
    this.场景组.add(路);
    for (const sx of [-7, 0, 7]) {
      const 门 = new THREE.Group();
      门.position.set(sx, 0, 8);
      const 梁 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.6, 0.6), 光滑着色(sx === 0 ? 0x22c55e : 0xff3333));
      梁.position.y = 5;
      门.add(梁);
      this.场景组.add(门);
    }
  }

  更新(时间: number, 增量: number) {}

  踩坑测试(车位: THREE.Vector3) {
    if (Math.abs(车位.z - 8) < 1.5) {
      if (Math.abs(车位.x) < 2.0) return '冲线了！这是真门，顺利过关！';
      if (Math.abs(车位.x - -7) < 2.2 || Math.abs(车位.x - 7) < 2.2) {
        return `撞墙了！撞上假门弹簧网，倒弹 ${this.参数.反弹强弱 || 100} 米！`;
      }
    }
    return null;
  }
}

export class 拱起来的破路标准赛道 extends 基类赛道 {
  private 路面: THREE.Mesh | null = null;
  private 顶点备份: Float32Array = new Float32Array();
  private 计时 = 0;

  constructor() {
    super('seismic', '拱起来的破路', '路面实时正弦波浪剧烈起伏，冲上波峰起跳蹭小喷');
    this.参数 = { 拱起高度: 1.5, 震颤速度: 3.5 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '拱起高度', 名称: '波峰拱起高', 类型: '数字', 最小值: 0.5, 最大值: 3.0, 步长: 0.1, 默认值: 1.5 },
      { 键: '震颤速度', 名称: '地壳波浪频', 类型: '数字', 最小值: 1.0, 最大值: 8.0, 步长: 0.5, 默认值: 3.5 },
    ];
  }

  构建() {
    const 宽 = 14;
    const 长 = 40;
    const 几何 = new THREE.PlaneGeometry(宽, 长, 20, 50);
    几何.rotateX(-Math.PI / 2);
    this.顶点备份 = 几何.attributes.position.array.slice() as Float32Array;
    this.路面 = new THREE.Mesh(几何, 粗糙着色(0x9a7b56));
    this.场景组.add(this.路面);
  }

  更新(时间: number, 增量: number) {
    this.计时 += 增量;
    if (!this.路面) return;
    const attr = this.路面.geometry.attributes.position;
    const pos = attr.array as Float32Array;
    const h = this.参数.拱起高度 || 1.5;
    const spd = this.参数.震颤速度 || 3.5;
    for (let i = 0; i < pos.length / 3; i++) {
      const z = this.顶点备份[i * 3 + 2];
      pos[i * 3 + 1] = Math.sin(z * 0.4 + this.计时 * spd) * h;
    }
    attr.needsUpdate = true;
  }

  踩坑测试(车位: THREE.Vector3) {
    const h = Math.sin(车位.z * 0.4 + this.计时 * (this.参数.震颤速度 || 3.5)) * (this.参数.拱起高度 || 1.5);
    if (h > 1.1) return '踩中波峰！腾空起跳蹭了个小喷！';
    if (h < -1.0) return '掉进凹槽坑里了！车身剧烈颠簸！';
    return null;
  }
}

export const 所有预设赛道: (() => 基类赛道)[] = [
  () => new 假悬崖标准赛道(),
  () => new 碰壁假终点标准赛道(),
  () => new 拱起来的破路标准赛道(),
];

