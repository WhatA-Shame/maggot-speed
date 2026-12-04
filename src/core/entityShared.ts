import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function 合并静态几何组(列表: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
/**
 * 动作词。全工程只用这一套 23 个词 —— 模型内部的分支、驾驶层发指令、
 * 涂鸦骨架动作器、编辑器的动作按钮，全都说同一套话。
 *
 * 赛车侧原来那套（趴着不动 / 小喷 / 连喷 / 大喷 / 拐弯歪身子 / 撞车震飞 …）
 * 已经全部改写成这里的词：趴着不动拆成「待机 / 行走」（按速度选）、
 * 拐弯歪身子拆成「左拐 / 右拐」（按转向选）、小喷/连喷/大喷换成
 * 小加速/中加速/大加速、撞车震飞换成失控、冲线换成庆祝、
 * 飞天悬空换成滞空、向左/向右捣乱换成左/右攻击、复位换成复活。
 */
export type 动作类型 =
  | '待机'
  | '行走'
  | '倒车'
  | '嘲讽'
  | '笑话'
  | '跳舞'
  | '左拐'
  | '右拐'
  | '急停'
  | '眩晕'
  | '小加速'
  | '中加速'
  | '大加速'
  | '失控'
  | '庆祝'
  | '滞空'
  | '左攻击'
  | '右攻击'
  | '普通攻击'
  | '复活'
  | '死亡'
  | '吟唱'
  | '特殊攻击';

export const 所有标准动作: 动作类型[] = [
  '待机',
  '行走',
  '倒车',
  '嘲讽',
  '笑话',
  '跳舞',
  '左拐',
  '右拐',
  '急停',
  '眩晕',
  '小加速',
  '中加速',
  '大加速',
  '失控',
  '庆祝',
  '滞空',
  '左攻击',
  '右攻击',
  '普通攻击',
  '复活',
  '死亡',
  '吟唱',
  '特殊攻击',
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
  是否倒车?: boolean; // 当前是否处于倒车状态
  是否漂移?: boolean; // 当前是否处于漂移侧滑状态
  捣乱方向?: -1 | 0 | 1; // 1 向左(+X)捣乱，-1 向右(-X)捣乱
  复位进度?: number; // 0..1 复位移动与落地过程进度
  坡度俯仰?: number; // 赛道坡度角度
  侧倾角?: number; // 赛道横倾角度
  获得路面高度?: (世界X: number, 世界Z: number) => number; // 地形高度采样
  车体世界坐标?: THREE.Vector3;
  车体世界四元数?: THREE.Quaternion;
  攻击目标世界坐标?: THREE.Vector3; // 建筑或炮台追踪攻击的目标世界坐标
  攻击方向角?: number; // 可选：外部指定的绕Y轴自由旋转攻击方向角（弧度）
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
  当前动作: 动作类型 = '待机';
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

  protected 标记非导出特效(...对象列表: (THREE.Object3D | null | undefined)[]) {
    for (const 对象 of 对象列表) {
      if (!对象) continue;
      对象.traverse((子节点) => {
        子节点.userData.非导出特效 = true;
      });
    }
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

  // 标准方法：撞到赛道护栏、路障或地形机关等任意阻碍时通知模型（供史太郎缩水粪球等机制响应）
  通知碰撞阻碍(_强度 = 1.0) {}

  // 标准方法：返回当前主体相对标准车体(~0.95)的额外碰撞扩展半径（供滚大的粪球等动态体积机制计算碰撞）
  获取碰撞扩展半径(): number {
    return 0;
  }

  // 标准方法：返回当前模型主体顶部参考高度（供名字牌等头顶挂件在模型升高时自动上移）
  获取模型顶高(): number | undefined {
    return undefined;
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
    this.标记非导出特效(组);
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

  // 标准方法：切换当前动作（同动作默认不清空计时；传入 强制重置=true 可重播非循环动作）
  设置动作(动作: 动作类型, 强制重置 = false) {
    if (!强制重置 && this.当前动作 === 动作) return;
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

export function 子对象Dispose(mats: any) {
  if (Array.isArray(mats)) mats.forEach((m) => m?.dispose());
  else mats?.dispose();
}


export const 粗糙着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.82, metalness: 0.08 });
export const 光滑着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.28, metalness: 0.15 });
export const 金属着色 = (颜色: number) =>
  new THREE.MeshStandardMaterial({ color: 颜色, roughness: 0.45, metalness: 0.85 });
export const 发光着色 = (颜色: number, 强度 = 2.4) =>
  new THREE.MeshStandardMaterial({ color: 颜色, emissive: 颜色, emissiveIntensity: 强度 });

export const _临时向量 = new THREE.Vector3();
export const _临时向量2 = new THREE.Vector3();
export const _临时向量3 = new THREE.Vector3();
export const _临时四元数 = new THREE.Quaternion();
export const _临时逆四元数 = new THREE.Quaternion();
export const _临时模型四元数 = new THREE.Quaternion();
export const _临时矩阵A = new THREE.Matrix4();
export const _临时矩阵B = new THREE.Matrix4();
export const _临时矩阵C = new THREE.Matrix4();
export const _临时欧拉 = new THREE.Euler(0, 0, 0, 'YXZ');
export const _负Y轴 = new THREE.Vector3(0, -1, 0);
export const _踹旋抬 = new THREE.Quaternion();
export const _踹旋扭 = new THREE.Quaternion();
export const _踹旋开 = new THREE.Quaternion();
export const _踹绕X轴 = new THREE.Vector3(1, 0, 0);
export const _踹绕Y轴 = new THREE.Vector3(0, 1, 0);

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

export function 计算三段侧踹髋四元数(目标: THREE.Quaternion, 攻向: number, 踹: 三段侧踹状态) {
  _踹旋抬.setFromAxisAngle(_踹绕X轴, -1.54 * 踹.抬腿度);
  _踹旋扭.setFromAxisAngle(_踹绕Y轴, -攻向 * 1.48 * 踹.扭胯度);
  _踹旋开.setFromAxisAngle(_踹绕Y轴, 攻向 * (0.12 * 踹.扭胯度 + 1.38 * 踹.蹬腿度));
  目标.copy(_踹旋开).multiply(_踹旋抬).multiply(_踹旋扭);
}

// 把模型局部底盘点 (lx, 0, lz) 下方的真实世界路面高，精确换算回未缩放模型局部坐标系的 Y 高度（绝不重复叠加坡度/侧倾）
export function 获取局部地面高度(lx: number, lz: number, 环境?: 受力补偿环境): number {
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
export class 二阶惯性弹簧 {
  位置 = 0;
  速度 = 0;
  默认刚度 = 145;
  默认阻尼 = 10.5;

  constructor(初始位置 = 0, 默认刚度 = 145, 默认阻尼 = 10.5) {
    this.位置 = 初始位置;
    this.默认刚度 = 默认刚度;
    this.默认阻尼 = 默认阻尼;
  }

  重置(位置 = 0) {
    this.位置 = 位置;
    this.速度 = 0;
  }

  步进(目标: number, 增量: number, 限幅 = 2.8): number {
    return this.更新(目标, 增量, this.默认刚度, this.默认阻尼, 限幅);
  }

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
  private 上一动作: 动作类型 = '待机';
  private 上一腾空 = false;
  private 已初始化 = false;

  重置() {
    this.侧甩弹簧.位置 = 0;
    this.侧甩弹簧.速度 = 0;
    this.横震弹簧.位置 = 0;
    this.横震弹簧.速度 = 0;
    this.纵拉弹簧.位置 = 0;
    this.纵拉弹簧.速度 = 0;
    this.垂压弹簧.位置 = 0;
    this.垂压弹簧.速度 = 0;
    this.上一转向 = 0;
    this.上一动作 = '待机';
    this.上一腾空 = false;
    this.已初始化 = false;
  }

  更新(时间: number, 增量: number, 速度: number, 转向角: number, 动作: 动作类型, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const 原始转向 = Math.max(-1, Math.min(1, 转向角));
    const 是待机 = 动作 === '待机';
    const 是行走 = 动作 === '行走';
    const 是倒车 = 动作 === '倒车';
    const 是左拐 = 动作 === '左拐';
    const 是右拐 = 动作 === '右拐';
    // 待机必须原地不动；未接赛场物理时，“行走/倒车”默认按对应行进速度，“左拐/右拐”自动模拟对应方向急转
    const 有效速度 = 是待机
      ? 0
      : !环境 && (是左拐 || 是右拐) && Math.abs(速度) < 1
        ? 36
        : !环境 && 是行走 && Math.abs(速度) < 1
          ? 24
          : !环境 && 是倒车 && Math.abs(速度) < 1
            ? -16
            : 速度;
    const 有效侧偏 = 是待机
      ? 0
      : !环境 && 是左拐 && Math.abs(原始转向) < 0.05
        ? 0.85
        : !环境 && 是右拐 && Math.abs(原始转向) < 0.05
          ? -0.85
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

    // 动作切换瞬间的物理冲击（加速猛拉、急停前顶、落地砸扁、失控震飞）
    if (动作 !== this.上一动作) {
      if (动作 === '大加速') {
        this.纵拉弹簧.加冲击(5.5);
        this.垂压弹簧.加冲击(-3.2);
      } else if (动作 === '中加速') {
        this.纵拉弹簧.加冲击(4.2);
        this.垂压弹簧.加冲击(-2.4);
      } else if (动作 === '小加速') {
        this.纵拉弹簧.加冲击(1.3);
        this.垂压弹簧.加冲击(-0.7);
      } else if (动作 === '急停') {
        this.纵拉弹簧.加冲击(-6.2);
        this.垂压弹簧.加冲击(-3.0);
      } else if (动作 === '普通攻击') {
        this.纵拉弹簧.加冲击(3.8);
        this.垂压弹簧.加冲击(-2.2);
      } else if (动作 === '失控') {
        this.垂压弹簧.加冲击(-7.5);
        this.横震弹簧.加冲击(((时间 * 10) % 2 >= 1 ? 1 : -1) * 7.0);
      } else if (动作 === '死亡') {
        this.垂压弹簧.加冲击(-5.0);
      }
      this.上一动作 = 动作;
    }

    if (this.上一腾空 && !是否腾空) {
      this.垂压弹簧.加冲击(-6.8);
    }
    this.上一腾空 = 是否腾空;

    const 速度比 = Math.abs(有效速度) < 0.05 ? 0 : Math.min(1.5, Math.max(0.15, Math.abs(有效速度) / 42));
    const 横向过载 = 环境?.横向过载 ?? 有效侧偏 * 速度比 * 2.8;
    const 漂移侧滑 = 环境?.漂移侧滑角 ?? 0;
    const 纵向加 = Math.max(-36, Math.min(36, 环境?.纵向加速度 ?? 0));

    // 离心甩目标：左转(+)时，离心力把重心和软肉往右(-)狠狠甩出去
    const 离心目标 = Math.max(
      -2.2,
      Math.min(2.2, -(横向过载 * 0.34 + 有效侧偏 * 速度比 * 0.85 + 漂移侧滑 * 0.65))
    );
    const 动作纵目标 =
      动作 === '大加速' ? 0.85 : 动作 === '中加速' ? 0.58 : 动作 === '小加速' ? 0.30 : 动作 === '急停' ? -0.95 : 动作 === '普通攻击' ? 0.42 : 0;
    const 纵目标 = Math.max(-1.2, Math.min(1.2, 纵向加 * 0.018 + 动作纵目标));
    const 垂压目标 =
      动作 === '急停' ? -0.35 : 动作 === '死亡' ? -0.25 : -Math.min(0.45, Math.abs(离心目标) * 0.22) + (是否腾空 ? 0.24 : 0);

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

export function 平滑阶跃(边缘0: number, 边缘1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - 边缘0) / (边缘1 - 边缘0 || 1)));
  return t * t * (3 - 2 * t);
}

export interface 倒地曲线态 {
  蓄: number;
  倒: number;
  弹: number;
  终倒: number;
}

// 非循环物理倒地包络：0..0.22 踉跄退缩/屈膝 -> 0.16..0.74 重力加速倾倒 -> 0.74..1.00 砸地微弹 -> 静止躺平
export function 计算倒地曲线(t: number, 倒下总长 = 0.80): 倒地曲线态 {
  const u = Math.max(0, Math.min(1, t / Math.max(0.1, 倒下总长)));
  const 蓄 = u < 0.22 ? Math.pow(Math.sin((u / 0.22) * Math.PI), 2) : 0;
  let 倒 = 0;
  if (u >= 0.74) {
    倒 = 1;
  } else if (u >= 0.16) {
    const p = (u - 0.16) / 0.58;
    倒 = Math.pow(p, 2.05);
  }
  const 弹 = u >= 0.74 && u < 1.0 ? Math.sin(((u - 0.74) / 0.26) * Math.PI) : 0;
  const 终倒 = Math.max(0, 倒 - 0.06 * 弹);
  return { 蓄, 倒, 弹, 终倒 };
}

export const 车牌纹理缓存: Record<string, THREE.CanvasTexture> = {};
export function 获取车牌贴花纹理(底色: string, 字色: string, 铭文: string): THREE.CanvasTexture {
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
