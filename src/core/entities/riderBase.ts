import * as THREE from 'three';
import {
  合并静态几何组,
  参数定义,
  受力补偿环境,
  漂移触点,
  基类模型,
  _临时向量,
  _临时向量2,
  _临时四元数,
  _临时逆四元数,
  _临时模型四元数,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

export let 缓存仪表盘纹理: THREE.CanvasTexture | null = null;
export function 获取电驴仪表盘纹理(): THREE.CanvasTexture {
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

export const _电驴手目标 = new THREE.Vector3();
export const _电驴手世界 = new THREE.Vector3();
export const _电驴肩向量 = new THREE.Vector3();
export const _电驴肘向 = new THREE.Vector3();
export const _电驴极轴 = new THREE.Vector3();
export const _电驴垂轴 = new THREE.Vector3();
export const _电驴肘点 = new THREE.Vector3();
export const _电驴腕点 = new THREE.Vector3();
export const _电驴世界正Y = new THREE.Vector3(0, 1, 0);
const _电驴死四元 = new THREE.Quaternion();
const _电驴死欧拉 = new THREE.Euler();
const _电驴目标欧拉 = new THREE.Euler();
const _电驴目标四元 = new THREE.Quaternion();
const _电驴目标向量 = new THREE.Vector3();
const _左把肩四元 = new THREE.Quaternion();
const _左把肘四元 = new THREE.Quaternion();
const _右把肩四元 = new THREE.Quaternion();
const _右把肘四元 = new THREE.Quaternion();
const _左自由肩目标 = new THREE.Quaternion();
const _左自由肘目标 = new THREE.Quaternion();
const _右自由肩目标 = new THREE.Quaternion();
const _右自由肘目标 = new THREE.Quaternion();

export interface 电驴规格 {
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

export interface 电驴残影项 {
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
export abstract class 电驴骑手模型 extends 基类模型 {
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
  private 骨骼首帧已同步 = false;
  private 抬高Y弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 车体X弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 车体Z弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 减震Y弹簧 = new 二阶惯性弹簧(0, 169, 26);
  private 平滑车体缩放 = new THREE.Vector3(1, 1, 1);
  private 骑手位X弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 骑手位Y弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 骑手位Z弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 骑手角X弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 骑手角Y弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 骑手角Z弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 上身角X弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 上身角Y弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 上身角Z弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 平滑头部四元 = new THREE.Quaternion();
  private 平滑左大腿四元 = new THREE.Quaternion();
  private 平滑左小腿四元 = new THREE.Quaternion();
  private 平滑右大腿四元 = new THREE.Quaternion();
  private 平滑右小腿四元 = new THREE.Quaternion();
  private 平滑左自由肩四元 = new THREE.Quaternion();
  private 平滑左自由肘四元 = new THREE.Quaternion();
  private 平滑右自由肩四元 = new THREE.Quaternion();
  private 平滑右自由肘四元 = new THREE.Quaternion();
  private 左离把弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 右离把弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 左手离把权 = 0;
  private 右手离把权 = 0;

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
    是嘲讽: boolean;
    是笑话: boolean;
    是跳舞: boolean;
    是起步: boolean;
    是飞天: boolean;
    是左攻: boolean;
    是右攻: boolean;
    是普攻: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻蓄力: number;
    攻出击: number;
    攻离把度?: number;
    是复位: boolean;
    复相: number;
    是死亡: boolean;
    死倒度?: number;
    是吟唱: boolean;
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
    this.骨骼首帧已同步 = false;
    this.车头弹簧.重置(0);
    this.车身歪弹簧.重置(0);
    this.翘头弹簧.重置(0);
    this.挂物摆弹簧X.重置(0);
    this.挂物摆弹簧Z.重置(0);
    this.抬高Y弹簧.重置(0);
    this.车体X弹簧.重置(0);
    this.车体Z弹簧.重置(0);
    this.减震Y弹簧.重置(0);
    this.骑手位X弹簧.重置(0);
    this.骑手位Y弹簧.重置(规.座高 * k);
    this.骑手位Z弹簧.重置(规.座Z * k);
    this.骑手角X弹簧.重置(0);
    this.骑手角Y弹簧.重置(0);
    this.骑手角Z弹簧.重置(0);
    this.上身角X弹簧.重置(0.16);
    this.上身角Y弹簧.重置(0);
    this.上身角Z弹簧.重置(0);
    this.左离把弹簧.重置(0);
    this.右离把弹簧.重置(0);
    this.左手离把权 = 0;
    this.右手离把权 = 0;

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
      宽: 0.18 * k,
      轨色: 规.轨色,
      烟色: 规.烟色,
      烟起大: 0.56,
      烟终大: 2.15,
      烟频: 32,
      烟浓: 0.42,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    const 前挂 = new THREE.Object3D();
    前挂.position.set(0, -规.前轮半径 * k + 0.015 * k, 0);
    this.车头转向枢.add(前挂);
    this.漂移触点组.push({
      键后缀: `${规.漂移键前缀}-front`,
      挂点: 前挂,
      贴地: true,
      宽: 0.13 * k,
      轨色: 规.轨色,
      烟色: 规.烟色,
      烟起大: 0.40,
      烟终大: 1.60,
      烟频: 20,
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
      const 大腿影几 = new THREE.CapsuleGeometry(0.068 * k, 规.大腿长 * 0.72 * k, 4, 6);
      大腿影几.rotateX(Math.PI / 2);
      大腿影几.translate(sx * 0.19 * k, 0, 规.大腿长 * 0.5 * k);
      腿部分.push(大腿影几);

      const 小腿影几 = new THREE.CapsuleGeometry(0.052 * k, 规.小腿长 * 0.76 * k, 4, 6);
      小腿影几.translate(sx * 0.19 * k, -规.小腿长 * 0.5 * k, 规.大腿长 * 0.92 * k);
      腿部分.push(小腿影几);

      const 足影几 = new THREE.CapsuleGeometry(0.042 * k, 0.12 * k, 4, 6);
      足影几.rotateX(Math.PI / 2);
      足影几.translate(sx * 0.19 * k, -规.小腿长 * k, 规.大腿长 * 0.96 * k + 0.05 * k);
      腿部分.push(足影几);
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
      const 臂伸几 = new THREE.CapsuleGeometry(0.052 * k, 0.36 * k, 4, 6);
      臂伸几.rotateX(Math.PI / 2);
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
      this.标记非导出特效(影组);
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

  private 计算握把手臂目标(
    符号: number,
    肩组: THREE.Group,
    把挂点: THREE.Object3D,
    上臂长: number,
    前臂长: number,
    出肩四元: THREE.Quaternion,
    出肘四元: THREE.Quaternion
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
    const 距 = Math.max(0.10, Math.min(总臂 - 0.028, _电驴肘向.length()));
    _电驴肘向.normalize();

    const cosA = Math.max(-0.965, Math.min(0.965, (上臂长 * 上臂长 + 距 * 距 - 前臂长 * 前臂长) / (2 * 上臂长 * 距)));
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
    出肩四元.setFromUnitVectors(_电驴世界正Y, _电驴腕点);

    _临时四元数.copy(出肩四元).invert();
    _电驴腕点.subVectors(_电驴手目标, _电驴肘点).normalize().applyQuaternion(_临时四元数);
    出肘四元.setFromUnitVectors(_电驴世界正Y, _电驴腕点);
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

    const 展示台跑 = !环境 && (加速中 || 是拐弯 || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = !是死亡 && !是吟唱 && (跑动速度 > 0.6 || 加速中 || 是飞天);

    // 攻击四阶段：0..0.18 从车把平顺抬手蓄力 -> 0.18..0.76 蓄力甩击 -> 0.76..1.00 平顺回把收手（全段 C1 连续无跳变）
    const 滑 = (v: number) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.64) : (this.动作计时 % 0.96) / 0.96) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    let 扫进 = 0;
    let 攻离把度 = 0;
    if (是攻击) {
      攻离把度 = 攻相01 < 0.18
        ? 滑(攻相01 / 0.18)
        : 攻相01 < 0.76
          ? 1.0
          : 1 - 滑((攻相01 - 0.76) / 0.24);
      攻蓄力 = 攻相01 < 0.30 ? Math.sin((攻相01 / 0.30) * Math.PI) : 0;
      攻出击 = 攻相01 >= 0.22 && 攻相01 <= 0.80
        ? Math.pow(Math.sin(((攻相01 - 0.22) / 0.58) * Math.PI), 0.88)
        : 0;
      扫进 = 攻相01 <= 0.22 ? 0 : 攻相01 >= 0.76 ? 1 : 滑((攻相01 - 0.22) / 0.54);
    }

    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是侧攻, 攻向, 攻相01, 规.攻轨迹主色, 规.攻轨迹副色, 2.35 * 规.基础尺度, 1.18 * k, 0.08);

    // 车轮滚动（翘头大喷时悬空前轮也疯狂空转！）
    const 后轮角速 = (跑动速度 / Math.max(0.18, 规.后轮半径 * k)) * (是大喷 ? 1.75 : 加速中 ? 1.42 : 1.0);
    if (!是急刹 && !是打晕 && !是死亡 && !是吟唱) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 28) * 1.8 : 后轮角速);
    }
    this.后轮旋.rotation.x = this.轮转角;
    this.前轮旋.rotation.x = this.轮转角 * (规.后轮半径 / 规.前轮半径) * (加速中 ? 1.25 : 1.0);

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.76) : null;
    const 亡蓄 = 亡态 ? 亡态.蓄 : 0;
    const 亡倒 = 亡态 ? 亡态.终倒 : 0;
    const 亡弹 = 亡态 ? 亡态.弹 : 0;

    // 核心机械骨骼：拐弯时"车头先拐"，前把+前轮+大灯+挂袋比后车身提前敏捷切入弯心
    let 目标车头角 = 侧偏 * 0.48 * 抢拐倍 + Math.max(-0.26, Math.min(0.26, 惯性态.转向变化率 * 0.042 * 抢拐倍));
    if (亡态) 目标车头角 = 0.18 * 亡蓄 - 0.34 * 亡倒;
    else if (是吟唱) 目标车头角 = Math.sin(t * 2.2) * 0.06;
    else if (是打晕) 目标车头角 = Math.sin(t * 14) * 0.62;
    else if (是撞车) 目标车头角 = Math.sin(t * 22) * 0.78;
    else if (是飞天) 目标车头角 = Math.sin(t * 6.5) * 0.38;
    else if (是嘲讽) 目标车头角 = Math.sin(t * 5.2) * 0.22;
    else if (是跳舞) 目标车头角 = Math.sin(t * 8.4) * 0.28;
    else if (是侧攻) 目标车头角 += -攻向 * 0.30 * 攻出击;
    if (重创.激活) 目标车头角 += -重创.推向 * 0.68 * 重创.包络;
    目标车头角 = Math.max(-0.76, Math.min(0.76, 目标车头角));

    const 车头角 = this.车头弹簧.更新(目标车头角, dt, 340, 是死亡 ? 32 : 22, 0.85);
    this.车头转向枢.rotation.y = 车头角;

    // 车身滞后跟进歪身压弯，出招砸人时整车往出招那侧狠狠倾斜甩过去
    let 目标车身歪 = 侧偏 * 0.26 * 侧倾倍 + 惯性态.离心甩 * 0.06;
    if (亡态) 目标车身歪 = -0.16 * 亡蓄 + 1.38 * 亡倒 + 0.06 * 亡弹;
    else if (是吟唱) 目标车身歪 = Math.sin(t * 2.8) * 0.06;
    else if (是撞车) 目标车身歪 = Math.cos(t * 20) * 0.28;
    else if (是跳舞) 目标车身歪 = Math.sin(t * 8.4) * 0.16;
    else if (是嘲讽) 目标车身歪 = 0.08 + Math.sin(t * 4.2) * 0.06;
    else if (是笑话) 目标车身歪 = Math.sin(t * 14) * 0.07;
    else if (是侧攻) 目标车身歪 += -攻向 * 0.16 * 攻蓄力 + 攻向 * 0.34 * 攻出击;
    if (重创.激活) 目标车身歪 += -重创.推向 * 0.44 * 重创.包络 + 重创.震波 * 0.16;
    const 歪角限 = 是死亡 ? 1.45 : 0.56;
    const 车身歪角 = this.车身歪弹簧.更新(Math.max(-歪角限, Math.min(歪角限, 目标车身歪)), dt, 是死亡 ? 200 : 108, 是死亡 ? 28 : 13.5, 歪角限);

    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    let 目标翘头 = 0;
    if (是死亡) 目标翘头 = 0;
    else if (是吟唱) 目标翘头 = 0.10 + Math.sin(t * 2.8) * 0.04;
    else if (是飞天) 目标翘头 = 0.36 + Math.sin(t * 5.0) * 0.09;
    else if (是复位) 目标翘头 = 复相 < 0.45 ? 0.34 : Math.sin(((复相 - 0.45) / 0.55) * Math.PI * 2) * 0.38 * (1 - 复相);
    else if (是大喷 || (有氨气加速 && 加速中)) 目标翘头 = 1.06 + Math.sin(t * 22) * 0.085;
    else if (是双喷) 目标翘头 = 0.92 + Math.sin(t * 18) * 0.07;
    else if (是小喷) 目标翘头 = 0.68 + Math.sin(t * 15) * 0.055;
    else if (是急刹) 目标翘头 = -0.18;
    else if (是撞车) 目标翘头 = Math.sin(t * 22) * 0.28;
    else if (是嘲讽) 目标翘头 = 0.12 + Math.sin(t * 16) * 0.05;
    else if (是笑话) 目标翘头 = 0.10 + Math.abs(Math.sin(t * 14)) * 0.09;
    else if (是跳舞) 目标翘头 = 0.08 + Math.abs(Math.sin(t * 8.4)) * 0.12;
    else if (是普攻) 目标翘头 = -0.10 * 攻蓄力 + 0.26 * 攻出击;
    else if (是冲线) 目标翘头 = 0.52 + Math.abs(Math.sin(t * 10.5)) * 0.16;
    else if (!是打晕 && ((环境?.油门 ?? 0) > 0.2 || (环境?.纵向加速度 ?? 0) > 2.0)) {
      目标翘头 = 0.34 + Math.min(0.22, Math.max(0, 环境?.纵向加速度 ?? 0) * 0.022);
    }
    if (重创.激活) 目标翘头 += 0.42 * 重创.包络;

    // 贴地高与悬空/复位弧线（仅对非地形的动作抬高量做阻尼平滑，保证轮胎贴地不延迟穿模）
    const 后地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 规.后轴Z * k, 环境);
    const 前地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 规.前轴Z * k, 环境);
    let 目标动作抬高Y = 0;
    let 复横X = 0;
    let 复转Y = 0;

    if (!是否腾空 && !是死亡 && 目标翘头 < 0.06) {
      const 坡高差 = 前地高 - 后地高;
      const 最小抬 = Math.atan2(Math.max(0, 坡高差 + 0.01), (规.前轴Z - 规.后轴Z) * k);
      目标翘头 = Math.max(目标翘头, Math.min(0.48, 最小抬));
    }
    const 翘头角 = this.翘头弹簧.更新(目标翘头, dt, 185, 19.0, 1.32);
    this.翘头枢组.rotation.x = -翘头角;
    if (翘头角 > 0.72) {
      目标动作抬高Y += (翘头角 - 0.72) * 0.16 * k;
    }

    if (是死亡) {
      目标动作抬高Y += Math.sin(Math.min(Math.PI * 0.5, Math.abs(车身歪角))) * 0.44 * k;
    } else if (是吟唱) {
      目标动作抬高Y += (0.28 + Math.sin(t * 3.0) * 0.06) * k;
    } else if (是飞天) {
      目标动作抬高Y += (Math.max(0.75, 环境?.飞行高度 ?? 0.96) + Math.sin(t * 5.0) * 0.14) * k;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          目标动作抬高Y += Math.sin(p * Math.PI) * 1.72 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        目标动作抬高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.34 * k;
      }
    } else if (是撞车) {
      目标动作抬高Y += Math.abs(Math.sin(t * 17)) * 0.36 * k;
    } else if (是冲线) {
      目标动作抬高Y += Math.abs(Math.sin(t * 10.5)) * 0.24 * k;
    } else if (是笑话) {
      目标动作抬高Y += Math.abs(Math.sin(t * 14)) * 0.06 * k;
    } else if (是跳舞) {
      目标动作抬高Y += Math.abs(Math.sin(t * 8.4)) * 0.08 * k;
    } else if (是嘲讽) {
      目标动作抬高Y += Math.abs(Math.sin(t * 18)) * 0.024 * k;
    } else if (是侧攻) {
      目标动作抬高Y += 攻出击 * 0.14 * k;
    } else if (是普攻) {
      目标动作抬高Y += 攻出击 * 0.08 * k;
    }
    if (重创.激活) 目标动作抬高Y += 重创.扁压 * 0.26 * k;

    const 平滑系数中 = this.骨骼首帧已同步 ? 1 - Math.exp(-12 * dt) : 1;
    if (!this.骨骼首帧已同步) this.抬高Y弹簧.重置(目标动作抬高Y);
    const 动作抬高Y = this.骨骼首帧已同步 ? this.抬高Y弹簧.更新(目标动作抬高Y, dt, 144, 24, 3.0) : 目标动作抬高Y;
    const 车高Y = 后地高 + 动作抬高Y;

    const 攻横X = 是侧攻 ? (-攻向 * 0.22 * 攻蓄力 + 攻向 * 0.68 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.28 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.42 * 重创.包络 : 0;
    const 普攻冲Z = 是普攻 ? (-0.16 * 攻蓄力 + 0.54 * 攻出击) * k : 0;
    const 目标冲Z = ((是大喷 || 有氨气加速) ? (0.40 + Math.sin(t * 20) * 0.05) * k : 是双喷 ? 0.24 * k : 是小喷 ? 0.14 * k : 0) + 普攻冲Z;
    const 目标车X = 复横X + 攻横X + 创横X;
    if (!this.骨骼首帧已同步) {
      this.车体X弹簧.重置(目标车X);
      this.车体Z弹簧.重置(目标冲Z);
    }
    const 车位置X = this.骨骼首帧已同步 ? this.车体X弹簧.更新(目标车X, dt, 144, 24, 3.0) : 目标车X;
    const 车位置Z = this.骨骼首帧已同步 ? this.车体Z弹簧.更新(目标冲Z, dt, 144, 24, 2.0) : 目标冲Z;

    this.车体总枢.position.set(车位置X, 车高Y, 车位置Z);
    this.车体总枢.rotation.set(
      0,
      复转Y + 创转Y + (是侧攻 ? -攻向 * 0.22 * 攻蓄力 + 攻向 * 0.34 * 攻出击 : 0),
      车身歪角
    );
    if (重创.激活) {
      _电驴目标向量.set(1 + 重创.扁压 * 0.24, 1 - 重创.扁压 * 0.24, 1 + 重创.扁压 * 0.14);
    } else if (加速中) {
      const 拉Z = 是大喷 ? 1.14 : 是双喷 ? 1.08 : 1.04;
      const 挤X = 是大喷 ? 0.94 : 0.97;
      _电驴目标向量.set(挤X, 1.0, 拉Z);
    } else if (是普攻) {
      _电驴目标向量.set(1 - 0.04 * 攻出击, 1 + 0.03 * 攻蓄力, 1 + 0.09 * 攻出击);
    } else {
      _电驴目标向量.set(1, 1, 1);
    }
    this.平滑车体缩放.lerp(_电驴目标向量, 平滑系数中);
    this.车体总枢.scale.copy(this.平滑车体缩放);

    // 前减震下压伸缩：翘头离地时前叉伸长弹开，急刹狠狠压到底
    const 目标减震缩 = 是急刹 ? -0.10 * k : 翘头角 > 0.20 ? 0.06 * k : 重创.激活 ? -0.07 * 重创.扁压 * k : 是冲线 ? 0.05 * k : 0;
    if (!this.骨骼首帧已同步) this.减震Y弹簧.重置(目标减震缩);
    this.前叉减震组.position.y = this.骨骼首帧已同步 ? this.减震Y弹簧.更新(目标减震缩, dt, 169, 26, 0.5) : 目标减震缩;

    // 漂移触点贴地判断（翘头时前轮离地不冒烟，只有后轮贴地飙火花）
    if (this.漂移触点组.length >= 2) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是复位 && !是死亡 && !是吟唱;
      this.漂移触点组[1].贴地 = !是否腾空 && !是复位 && !是死亡 && !是吟唱 && 翘头角 < 0.14;
    }

    // 挂袋/配件的物理惯性摆角
    const 目标摆X = 亡态
      ? 0.65 * 亡倒
      : 是吟唱
        ? -0.25 + Math.sin(t * 3.0) * 0.12
        : Math.max(-1.08, Math.min(0.85, (加速中 ? -0.82 : 是急刹 ? 0.72 : -(跑动速度 / 55) * 0.45) + (环境?.纵向加速度 ?? 0) * -0.015));
    const 目标摆Z = 亡态
      ? 0.45 * 亡倒
      : Math.max(-0.85, Math.min(0.85, -车头角 * 0.75 + 惯性态.离心甩 * 0.38));
    const 摆X = this.挂物摆弹簧X.更新(目标摆X, dt, 是死亡 ? 240 : 110, 是死亡 ? 30 : 7.2, 1.15);
    const 摆Z = this.挂物摆弹簧Z.更新(目标摆Z, dt, 是死亡 ? 240 : 120, 是死亡 ? 30 : 7.8, 1.05);

    // 骑手臀座与双腿姿态
    const 起步抖Y = 是笑话 ? Math.abs(Math.sin(t * 14)) * 0.04 * k : 是跳舞 ? Math.abs(Math.sin(t * 8.4)) * 0.06 * k : 是嘲讽 ? Math.sin(t * 18) * 0.02 * k : 0;
    const 站起高 = 是冲线
      ? 0.30 * k + Math.abs(Math.sin(t * 10.5)) * 0.08 * k
      : 是吟唱
        ? 0.18 * k + Math.sin(t * 3.0) * 0.03 * k
        : 是侧攻
          ? (0.14 * 攻蓄力 + 0.24 * 攻出击) * k
          : 是普攻
            ? 0.16 * 攻出击 * k
            : 是飞天
              ? 0.14 * k
              : 0;
    const 俯冲缩Z = 是大喷 ? 0.16 * k : 是双喷 ? 0.10 * k : 是小喷 ? 0.06 * k : 是急刹 ? -0.08 * k : 是普攻 ? 0.14 * 攻出击 * k : 0;
    const 骨平 = this.骨骼首帧已同步 ? 1 - Math.exp(-13 * dt) : 1;
    const 目标骑位X = 惯性态.离心甩 * 0.04 * k + (是侧攻 ? 攻向 * 0.16 * 攻出击 * k : 0) + (是跳舞 ? Math.sin(t * 8.4) * 0.06 * k : 0);
    const 目标骑位Y = 规.座高 * k + 起步抖Y + 站起高 - (是大喷 ? 0.05 * k : 0) - 0.06 * k * 亡倒;
    const 目标骑位Z = 规.座Z * k + 俯冲缩Z;
    if (!this.骨骼首帧已同步) {
      this.骑手位X弹簧.重置(目标骑位X);
      this.骑手位Y弹簧.重置(目标骑位Y);
      this.骑手位Z弹簧.重置(目标骑位Z);
    }
    this.骑手根组.position.set(
      this.骨骼首帧已同步 ? this.骑手位X弹簧.更新(目标骑位X, dt, 121, 22, 2.0) : 目标骑位X,
      this.骨骼首帧已同步 ? this.骑手位Y弹簧.更新(目标骑位Y, dt, 121, 22, 3.0) : 目标骑位Y,
      this.骨骼首帧已同步 ? this.骑手位Z弹簧.更新(目标骑位Z, dt, 121, 22, 2.0) : 目标骑位Z
    );

    const 目标骑角X = 亡态 ? 0.22 * 亡倒 : 是冲线 ? -0.10 : 是大喷 ? 0.24 : 是双喷 ? 0.14 : 是普攻 ? 0.18 * 攻出击 : 0;
    const 目标骑角Y = 亡态 ? 0.25 * 亡倒 : 车头角 * 0.18 + (是嘲讽 ? Math.sin(t * 5.2) * 0.16 : 0);
    const 目标骑角Z = 亡态 ? 0.18 * 亡倒 : 惯性态.离心甩 * 0.08 + 侧偏 * 0.12 + (是侧攻 ? -攻向 * 0.22 * 攻出击 : 0) + (是跳舞 ? Math.sin(t * 8.4) * 0.18 : 0);
    if (!this.骨骼首帧已同步) {
      this.骑手角X弹簧.重置(目标骑角X);
      this.骑手角Y弹簧.重置(目标骑角Y);
      this.骑手角Z弹簧.重置(目标骑角Z);
    }
    this.骑手根组.rotation.set(
      this.骨骼首帧已同步 ? this.骑手角X弹簧.更新(目标骑角X, dt, 121, 22, 3.2) : 目标骑角X,
      this.骨骼首帧已同步 ? this.骑手角Y弹簧.更新(目标骑角Y, dt, 144, 24, 3.2) : 目标骑角Y,
      this.骨骼首帧已同步 ? this.骑手角Z弹簧.更新(目标骑角Z, dt, 121, 22, 3.2) : 目标骑角Z
    );

    let 左大X = 0.18;
    let 左大Y = 0.24;
    let 左大Z = 0.08;
    let 左小X = -0.14;
    let 右大X = 0.18;
    let 右大Y = -0.24;
    let 右大Z = -0.08;
    let 右小X = -0.14;
    if (亡态) {
      左大X = 0.84 + 0.11 * 亡倒;
      左大Y = 0.42 + 0.03 * 亡倒;
      左大Z = 0.16 + 0.12 * 亡倒;
      左小X = -0.80 + 0.15 * 亡倒;
      右大X = 0.18 + 0.24 * 亡倒;
      右大Y = -0.22 - 0.13 * 亡倒;
      右大Z = -0.06 - 0.16 * 亡倒;
      右小X = -0.14 - 0.21 * 亡倒;
    } else if (是吟唱) {
      左大X = 0.56;
      左大Y = 0.22;
      左大Z = 0.10;
      左小X = -0.56;
      右大X = 0.56;
      右大Y = -0.22;
      右大Z = -0.10;
      右小X = -0.56;
    } else if (是飞天) {
      const 蹬左 = Math.sin(t * 18) * 0.42;
      左大X = 0.32 + 蹬左;
      左大Y = 0.24;
      左大Z = 0.12;
      左小X = -0.42 - 蹬左;
      右大X = 0.32 - 蹬左;
      右大Y = -0.24;
      右大Z = -0.12;
      右小X = -0.42 + 蹬左;
    } else if (是冲线 || (是侧攻 && 攻出击 > 0.25)) {
      const 微屈 = 是冲线 ? 1.26 : 0.65;
      左大X = 微屈;
      左大Y = 0.18;
      左大Z = 0.08;
      左小X = -微屈 * 0.95;
      右大X = 微屈;
      右大Y = -0.18;
      右大Z = -0.08;
      右小X = -微屈 * 0.95;
    } else if (是急刹) {
      左大X = 0.46;
      左大Y = 0.36;
      左大Z = 0.16;
      左小X = -0.78;
      右大X = 0.46;
      右大Y = -0.36;
      右大Z = -0.16;
      右小X = -0.78;
    } else if (!正在跑 && !是打晕 && !是撞车) {
      // 待机：左脚伸下去撑在地面上稳住车身，右脚稳踩踏板
      左大X = 0.84;
      左大Y = 0.42;
      左大Z = 0.16;
      左小X = -0.80;
      右大X = 0.18;
      右大Y = -0.22;
      右大Z = -0.06;
      右小X = -0.14;
    } else {
      const 压膝外展 = Math.max(0, 侧偏) * 0.36;
      const 压膝内扣 = Math.max(0, -侧偏) * 0.36;
      const 趴蹲膝 = 是大喷 ? 0.14 : 0;
      左大X = 0.18 - 趴蹲膝;
      左大Y = 0.24 + 压膝外展;
      左大Z = 0.08 + 压膝外展 * 0.35;
      左小X = -0.14 + 趴蹲膝 * 1.4;
      右大X = 0.18 - 趴蹲膝;
      右大Y = -0.24 - 压膝内扣;
      右大Z = -0.08 - 压膝内扣 * 0.35;
      右小X = -0.14 + 趴蹲膝 * 1.4;
    }
    const 腿平 = this.骨骼首帧已同步 ? 1 - Math.exp(-14 * dt) : 1;
    this.平滑左大腿四元.slerp(_电驴目标四元.setFromEuler(_电驴目标欧拉.set(左大X, 左大Y, 左大Z)), 腿平);
    this.平滑左小腿四元.slerp(_电驴目标四元.setFromEuler(_电驴目标欧拉.set(左小X, 0, 0)), 腿平);
    this.平滑右大腿四元.slerp(_电驴目标四元.setFromEuler(_电驴目标欧拉.set(右大X, 右大Y, 右大Z)), 腿平);
    this.平滑右小腿四元.slerp(_电驴目标四元.setFromEuler(_电驴目标欧拉.set(右小X, 0, 0)), 腿平);
    this.左大腿枢.quaternion.copy(this.平滑左大腿四元);
    this.左小腿枢.quaternion.copy(this.平滑左小腿四元);
    this.右大腿枢.quaternion.copy(this.平滑右大腿四元);
    this.右小腿枢.quaternion.copy(this.平滑右小腿四元);

    // 上身俯倾
    let 上身X = 亡态
      ? 0.16 - 0.18 * 亡蓄 + 0.16 * 亡倒
      : 是吟唱
        ? -0.22 + Math.sin(t * 3.0) * 0.06
        : 是大喷
          ? 0.72
          : 是双喷
            ? 0.54
            : 是小喷
              ? 0.38
              : 是急刹
                ? -0.30
                : 是冲线
                  ? -0.16
                  : 是笑话
                    ? -0.32 + Math.sin(t * 14) * 0.16
                    : 是跳舞
                      ? Math.sin(t * 16.8) * 0.14
                      : 是嘲讽
                        ? -0.12 + Math.sin(t * 5.2) * 0.08
                        : 0.16;
    if (是侧攻) 上身X += -0.14 * 攻蓄力 + 0.24 * 攻出击;
    if (是普攻) 上身X += -0.24 * 攻蓄力 + 0.52 * 攻出击;
    if (重创.激活) 上身X -= 0.40 * 重创.包络;
    const 上身Y = 是侧攻
      ? -攻向 * 0.62 * 攻蓄力 + 攻向 * (0.95 * 扫进 - 0.15) * 攻出击
      : 是普攻
        ? 0.22 * 攻蓄力 - 0.30 * 攻出击
        : 是嘲讽
          ? 0.35 + Math.sin(t * 5.2) * 0.22
          : 是跳舞
            ? Math.sin(t * 8.4) * 0.32
            : 车头角 * 0.24;
    const 上身Z = 车身歪角 * (是死亡 ? 0.15 : 0.45) + 惯性态.离心甩 * 0.12 + (是侧攻 ? 攻向 * 0.22 * 攻蓄力 - 攻向 * 0.22 * 攻出击 : 0) + (是跳舞 ? Math.sin(t * 8.4) * 0.22 : 0);
    const 上身刚度 = 是攻击 ? 169 : 121;
    const 上身阻尼 = 是攻击 ? 26 : 22;
    if (!this.骨骼首帧已同步) {
      this.上身角X弹簧.重置(上身X);
      this.上身角Y弹簧.重置(上身Y);
      this.上身角Z弹簧.重置(上身Z);
    }
    this.上身枢.rotation.set(
      this.骨骼首帧已同步 ? this.上身角X弹簧.更新(上身X, dt, 上身刚度, 上身阻尼, 3.2) : 上身X,
      this.骨骼首帧已同步 ? this.上身角Y弹簧.更新(上身Y, dt, 上身刚度, 上身阻尼, 3.2) : 上身Y,
      this.骨骼首帧已同步 ? this.上身角Z弹簧.更新(上身Z, dt, 上身刚度, 上身阻尼, 3.2) : 上身Z
    );

    if (亡态) {
      _电驴目标欧拉.set(-0.18 * 亡蓄 + 0.38 * 亡倒, -0.45 * 亡倒, 0.30 * 亡倒);
    } else if (是吟唱) {
      _电驴目标欧拉.set(-0.36 + Math.sin(t * 3.0) * 0.08, Math.sin(t * 2.2) * 0.12, 0);
    } else if (是打晕 || 是撞车) {
      _电驴目标欧拉.set(Math.sin(t * 16) * 0.36, Math.cos(t * 13) * 0.58, Math.sin(t * 18) * 0.44);
    } else if (重创.激活) {
      _电驴目标欧拉.set(重创.扁压 * 0.46, 重创.推向 * 0.58 * 重创.包络, -重创.推向 * 0.54 * 重创.包络 + 重创.震波 * 0.34);
    } else if (是冲线) {
      _电驴目标欧拉.set(-0.26 + Math.sin(t * 12) * 0.16, Math.sin(t * 6) * 0.34, Math.cos(t * 12) * 0.18);
    } else if (是笑话) {
      _电驴目标欧拉.set(-0.32 + Math.sin(t * 14) * 0.20, Math.sin(t * 7) * 0.22, Math.cos(t * 14) * 0.14);
    } else if (是嘲讽) {
      _电驴目标欧拉.set(0.14 + Math.sin(t * 5.2) * 0.12, -0.35 + Math.sin(t * 5.2) * 0.18, 0.18);
    } else if (是跳舞) {
      _电驴目标欧拉.set(Math.sin(t * 16.8) * 0.16, Math.sin(t * 8.4) * 0.28, -Math.sin(t * 8.4) * 0.22);
    } else {
      _电驴目标欧拉.set(
        -上身X * 0.74,
        车头角 * 0.45 + (是侧攻 ? 攻向 * 0.48 * 攻出击 : 0),
        -上身Z * 0.48
      );
    }
    this.平滑头部四元.slerp(_电驴目标四元.setFromEuler(_电驴目标欧拉), 骨平);
    this.头部枢.quaternion.copy(this.平滑头部四元);

    // 双臂控制：先基于平滑后的上身实时算出把立握持 IK，再与自由动作四元数平顺混合（转弯零滞后、切招零跳变）
    const 上臂 = 规.上臂长 * k;
    const 前臂 = 规.前臂长 * k;
    this.计算握把手臂目标(1, this.左肩枢, this.左手把挂点, 上臂, 前臂, _左把肩四元, _左把肘四元);
    this.计算握把手臂目标(-1, this.右肩枢, this.右手把挂点, 上臂, 前臂, _右把肩四元, _右把肘四元);

    let 目标左离把 = 0;
    let 目标右离把 = 0;
    if (亡态) {
      const 混 = Math.min(1, 亡态.倒);
      目标左离把 = 混;
      目标右离把 = 混;
      _左自由肩目标.setFromEuler(_电驴死欧拉.set(0.55 * 亡倒 - 0.30 * 亡蓄, 0.22 * 亡倒, -0.62 * 亡倒));
      _左自由肘目标.setFromEuler(_电驴死欧拉.set(-0.35 * 亡倒, 0, 0));
      _右自由肩目标.setFromEuler(_电驴死欧拉.set(0.42 * 亡倒 - 0.30 * 亡蓄, -0.18 * 亡倒, 0.52 * 亡倒));
      _右自由肘目标.setFromEuler(_电驴死欧拉.set(-0.28 * 亡倒, 0, 0));
    } else if (是吟唱) {
      目标左离把 = 1;
      目标右离把 = 1;
      const 振 = Math.sin(t * 3.6) * 0.12;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.32, 0.15, -2.56 + 振));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.38, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.32, -0.15, 2.56 - 振));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.38, 0, 0));
    } else if (重创.激活) {
      目标左离把 = 1;
      目标右离把 = 1;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.55, 0.3, -1.15 * 重创.包络 - 重创.震波 * 0.4));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.45, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.55, -0.3, 1.15 * 重创.包络 + 重创.震波 * 0.4));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.45, 0, 0));
    } else if (是打晕 || 是撞车) {
      目标左离把 = 1;
      目标右离把 = 1;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(0.6 + Math.sin(t * 18) * 0.7, 0.25, -0.75));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.9, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(0.6 - Math.sin(t * 18) * 0.7, -0.25, 0.75));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.9, 0, 0));
    } else if (是冲线) {
      目标左离把 = 1;
      目标右离把 = 1;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(0.15, 0.1, -0.42 + Math.sin(t * 16) * 0.28));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.35 + Math.cos(t * 16) * 0.22, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(0.15, -0.1, 0.42 - Math.sin(t * 16) * 0.28));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.35 - Math.cos(t * 16) * 0.22, 0, 0));
    } else if (是嘲讽) {
      目标左离把 = 0;
      目标右离把 = 1;
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(1.18 + Math.sin(t * 9.5) * 0.24, -0.18, 0.34));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.65 - Math.sin(t * 9.5) * 0.45, 0, 0));
    } else if (是笑话) {
      目标左离把 = 1;
      目标右离把 = 1;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(0.82 + Math.sin(t * 14) * 0.28, 0.25, -0.45));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-1.15 + Math.cos(t * 14) * 0.25, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(0.82 - Math.sin(t * 14) * 0.28, -0.25, 0.45));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-1.15 - Math.cos(t * 14) * 0.25, 0, 0));
    } else if (是跳舞) {
      目标左离把 = 1;
      目标右离把 = 1;
      const 节 = Math.sin(t * 8.4);
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(0.35 + 节 * 0.55, 0.15, -0.75 - 节 * 0.55));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.95 + Math.cos(t * 8.4) * 0.35, 0, 0));
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(0.35 - 节 * 0.55, -0.15, 0.75 - 节 * 0.55));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-0.95 - Math.cos(t * 8.4) * 0.35, 0, 0));
    } else if (是普攻) {
      目标左离把 = 0;
      目标右离把 = 攻离把度;
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.65 * 攻蓄力 + 1.54 * 攻出击, 0.16 * 攻出击, 0.28 * 攻蓄力 + 0.08 * 攻出击));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-1.12 * 攻蓄力 - 0.05 * 攻出击, 0, 0));
    } else if (是左攻) {
      目标右离把 = 0;
      目标左离把 = 攻离把度;
      const 左蓄弧 = 0.52 * 滑(Math.min(1, 攻相01 / 0.20));
      const 扫弧Y = 左蓄弧 - 1.72 * 扫进;
      const 侧甩Z = 0.36 * 攻蓄力 - 1.12 * 攻出击;
      _左自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.28 * 攻蓄力, 扫弧Y, 侧甩Z));
      _左自由肘目标.setFromEuler(_电驴目标欧拉.set(-1.15 * 攻蓄力 - 0.05 * 攻出击, 0, 0));
    } else if (是右攻) {
      目标左离把 = 0;
      目标右离把 = 攻离把度;
      const 右蓄弧 = -0.52 * 滑(Math.min(1, 攻相01 / 0.20));
      const 扫弧Y = 右蓄弧 + 1.72 * 扫进;
      const 侧甩Z = -0.36 * 攻蓄力 + 1.12 * 攻出击;
      _右自由肩目标.setFromEuler(_电驴目标欧拉.set(-0.28 * 攻蓄力, 扫弧Y, 侧甩Z));
      _右自由肘目标.setFromEuler(_电驴目标欧拉.set(-1.15 * 攻蓄力 - 0.05 * 攻出击, 0, 0));
    }

    const 臂刚度 = 是攻击 ? 225 : 100;
    const 臂阻尼 = 是攻击 ? 30 : 20;
    const 自由臂平 = this.骨骼首帧已同步 ? 1 - Math.exp(-(是攻击 ? 14 : 11) * dt) : 1;

    if (目标左离把 > 0.01) {
      if (this.左手离把权 < 0.02 || !this.骨骼首帧已同步) {
        this.平滑左自由肩四元.copy(_左自由肩目标);
        this.平滑左自由肘四元.copy(_左自由肘目标);
      } else {
        this.平滑左自由肩四元.slerp(_左自由肩目标, 自由臂平);
        this.平滑左自由肘四元.slerp(_左自由肘目标, 自由臂平);
      }
    }
    if (!this.骨骼首帧已同步) this.左离把弹簧.重置(目标左离把);
    this.左手离把权 = Math.max(0, Math.min(1, this.骨骼首帧已同步 ? this.左离把弹簧.更新(目标左离把, dt, 臂刚度, 臂阻尼, 1.0) : 目标左离把));
    if (this.左手离把权 < 0.002 && 目标左离把 === 0) {
      this.左手离把权 = 0;
      this.左离把弹簧.重置(0);
    }
    this.左肩枢.quaternion.copy(_左把肩四元).slerp(this.平滑左自由肩四元, this.左手离把权);
    this.左肘枢.quaternion.copy(_左把肘四元).slerp(this.平滑左自由肘四元, this.左手离把权);

    if (目标右离把 > 0.01) {
      if (this.右手离把权 < 0.02 || !this.骨骼首帧已同步) {
        this.平滑右自由肩四元.copy(_右自由肩目标);
        this.平滑右自由肘四元.copy(_右自由肘目标);
      } else {
        this.平滑右自由肩四元.slerp(_右自由肩目标, 自由臂平);
        this.平滑右自由肘四元.slerp(_右自由肘目标, 自由臂平);
      }
    }
    if (!this.骨骼首帧已同步) this.右离把弹簧.重置(目标右离把);
    this.右手离把权 = Math.max(0, Math.min(1, this.骨骼首帧已同步 ? this.右离把弹簧.更新(目标右离把, dt, 臂刚度, 臂阻尼, 1.0) : 目标右离把));
    if (this.右手离把权 < 0.002 && 目标右离把 === 0) {
      this.右手离把权 = 0;
      this.右离把弹簧.重置(0);
    }
    this.右肩枢.quaternion.copy(_右把肩四元).slerp(this.平滑右自由肩四元, this.右手离把权);
    this.右肘枢.quaternion.copy(_右把肘四元).slerp(this.平滑右自由肘四元, this.右手离把权);

    this.骨骼首帧已同步 = true;

    // -----------------------------------------
    // 世界空间向后拖尾动态残影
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
        const 后飘速 = !环境 || 有效速度 < 8 ? 11.5 : 3.8;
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

    const 触发残影 = 有氨气加速 && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;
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
      是嘲讽,
      是笑话,
      是跳舞,
      是起步,
      是飞天,
      是左攻,
      是右攻,
      是普攻,
      是攻击,
      攻向,
      攻相01,
      攻蓄力,
      攻出击,
      攻离把度,
      是复位,
      复相,
      是死亡,
      死倒度: 亡倒,
      是吟唱,
      重创,
    });
  }
}
