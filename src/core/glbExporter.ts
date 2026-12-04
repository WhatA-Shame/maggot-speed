import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  基类模型,
  动作类型,
  所有标准动作,
  受力补偿环境,
} from './entityShared.ts';
import { 基类道具 } from './props.ts';
import { 基类赛道 } from './tracks.ts';

export interface 动作预览配置 {
  速度: number;
  转向角: number;
  时长: number;
  采样帧率: number;
  环境?: 受力补偿环境;
}

export function 获取动作预览配置(动作: 动作类型): 动作预览配置 {
  switch (动作) {
    case '待机':
      return { 速度: 0, 转向角: 0, 时长: 2.0, 采样帧率: 24 };
    case '行走':
      return { 速度: 24, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
    case '倒车':
      return { 速度: -16, 转向角: 0, 时长: 1.5, 采样帧率: 24, 环境: { 是否倒车: true } };
    case '嘲讽':
    case '笑话':
    case '跳舞':
    case '吟唱':
      return { 速度: 0, 转向角: 0, 时长: 2.0, 采样帧率: 24 };
    case '左拐':
      return { 速度: 34, 转向角: 0.9, 时长: 1.5, 采样帧率: 24 };
    case '右拐':
      return { 速度: 34, 转向角: -0.9, 时长: 1.5, 采样帧率: 24 };
    case '急停':
    case '眩晕':
    case '庆祝':
    case '死亡':
      return { 速度: 0, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
    case '小加速':
      return { 速度: 30, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
    case '中加速':
      return { 速度: 38, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
    case '大加速':
      return { 速度: 46, 转向角: 0, 时长: 1.5, 采样帧率: 24, 环境: { 是否氨气: true } };
    case '失控':
      return { 速度: 18, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
    case '滞空':
      return { 速度: 20, 转向角: 0, 时长: 1.5, 采样帧率: 24, 环境: { 是否腾空: true, 飞行高度: 1.08 } };
    case '左攻击':
      return { 速度: 14, 转向角: 0, 时长: 0.8, 采样帧率: 24, 环境: { 捣乱方向: 1 } };
    case '右攻击':
      return { 速度: 14, 转向角: 0, 时长: 0.8, 采样帧率: 24, 环境: { 捣乱方向: -1 } };
    case '普通攻击':
      return { 速度: 16, 转向角: 0, 时长: 0.8, 采样帧率: 24 };
    case '复活':
      return { 速度: 0, 转向角: 0, 时长: 1.2, 采样帧率: 24 };
    case '特殊攻击':
      return { 速度: 0, 转向角: 0, 时长: 1.05, 采样帧率: 24 };
    default:
      return { 速度: 0, 转向角: 0, 时长: 1.5, 采样帧率: 24 };
  }
}

const _极小隐藏缩放 = 0.0001;

function 是否为非导出特效节点(节点: THREE.Object3D): boolean {
  if (节点.userData?.非导出特效) return true;
  if (节点 instanceof THREE.Points || 节点 instanceof THREE.Line) return true;
  if (节点 instanceof THREE.Mesh) {
    const 材质列表 = Array.isArray(节点.material) ? 节点.material : [节点.material];
    if (
      材质列表.length > 0 &&
      材质列表.every(
        (mat) =>
          mat &&
          mat.transparent === true &&
          mat.blending === THREE.AdditiveBlending
      )
    ) {
      return true;
    }
  }
  return false;
}

function 清洗节点名(原始名: string): string {
  const 去空格 = (原始名 || '').trim().replace(/\s+/g, '_').replace(/[.:/\\\[\]]/g, '_');
  return 去空格 || '节点';
}

function 收集导出节点并命名(根: THREE.Object3D, 清理空挂点 = true): THREE.Object3D[] {
  // 先自底向上移除特效子树与无意义空挂点
  const 待移除 = new Set<THREE.Object3D>();

  const 标记子树 = (节点: THREE.Object3D): boolean => {
    if (是否为非导出特效节点(节点)) {
      待移除.add(节点);
      return false;
    }
    let 保留孩子数 = 0;
    for (const 子 of 节点.children) {
      if (标记子树(子)) 保留孩子数++;
    }
    const 是骨骼或网格 =
      节点 instanceof THREE.Mesh ||
      节点 instanceof THREE.SkinnedMesh ||
      节点 instanceof THREE.Bone;
    if (清理空挂点 && !是骨骼或网格 && 保留孩子数 === 0 && 节点 !== 根) {
      待移除.add(节点);
      return false;
    }
    return true;
  };

  标记子树(根);

  for (const 节点 of 待移除) {
    if (节点.parent) {
      节点.parent.remove(节点);
    }
  }

  // 按固定先序遍历分配唯一确定性节点名，确保主导出树与动画采样树名一一对应
  const 导出列表: THREE.Object3D[] = [];
  const 已用名 = new Set<string>();
  const 遍历命名 = (节点: THREE.Object3D) => {
    const 基底 = 清洗节点名(节点.name);
    let 最终名 = 基底;
    let 索引 = 1;
    while (已用名.has(最终名)) {
      最终名 = `${基底}_${索引++}`;
    }
    已用名.add(最终名);
    节点.name = 最终名;
    导出列表.push(节点);
    for (const 子 of 节点.children) {
      遍历命名(子);
    }
  };
  遍历命名(根);
  return 导出列表;
}

interface 节点基准态 {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
}

function 烘焙单动作动画(
  模型工厂: () => 基类模型,
  参数表: Record<string, any> | undefined,
  动作: 动作类型,
  基准节点数: number,
  基准态表: Map<string, 节点基准态>
): THREE.AnimationClip {
  const 采样实例 = 模型工厂();
  if (参数表 && Object.keys(参数表).length > 0) {
    Object.assign(采样实例.参数, 参数表);
    采样实例.重构();
  }

  采样实例.设置动作(动作);
  const 配置 = 获取动作预览配置(动作);
  const 帧数 = Math.max(8, Math.round(配置.时长 * 配置.采样帧率) + 1);
  const 步长 = 配置.时长 / (帧数 - 1);

  // 先做一帧预更新以创建必要节点（同时不改变确定性骨架）
  const 初始环境: 受力补偿环境 | undefined =
    动作 === '复活'
      ? { 复位进度: 0 }
      : 配置.环境
        ? { ...配置.环境 }
        : undefined;
  采样实例.更新(0, 0.016, 配置.速度, 配置.转向角, 初始环境);

  const 节点列表 = 收集导出节点并命名(采样实例.模型组, true);
  const 结构匹配 = 节点列表.length === 基准节点数;

  const 时间轴 = new Float32Array(帧数);
  const 位置缓冲 = 节点列表.map(() => new Float32Array(帧数 * 3));
  const 四元缓冲 = 节点列表.map(() => new Float32Array(帧数 * 4));
  const 缩放缓冲 = 节点列表.map(() => new Float32Array(帧数 * 3));
  const 上一四元 = 节点列表.map(() => new THREE.Quaternion());
  const 当前四元 = new THREE.Quaternion();

  for (let 帧 = 0; 帧 < 帧数; 帧++) {
    const 秒 = 帧 * 步长;
    时间轴[帧] = 秒;
    if (帧 > 0) {
      const 帧环境: 受力补偿环境 | undefined =
        动作 === '复活'
          ? { 复位进度: 帧 / (帧数 - 1) }
          : 配置.环境
            ? { ...配置.环境 }
            : undefined;
      采样实例.更新(秒, 步长, 配置.速度, 配置.转向角, 帧环境);
    }

    for (let i = 0; i < 节点列表.length; i++) {
      const 节点 = 节点列表[i];
      const pos = 节点.position;
      位置缓冲[i][帧 * 3] = pos.x;
      位置缓冲[i][帧 * 3 + 1] = pos.y;
      位置缓冲[i][帧 * 3 + 2] = pos.z;

      当前四元.copy(节点.quaternion).normalize();
      if (帧 > 0 && 上一四元[i].dot(当前四元) < 0) {
        当前四元.set(-当前四元.x, -当前四元.y, -当前四元.z, -当前四元.w);
      }
      上一四元[i].copy(当前四元);
      四元缓冲[i][帧 * 4] = 当前四元.x;
      四元缓冲[i][帧 * 4 + 1] = 当前四元.y;
      四元缓冲[i][帧 * 4 + 2] = 当前四元.z;
      四元缓冲[i][帧 * 4 + 3] = 当前四元.w;

      const 隐藏 = !节点.visible && 节点 instanceof THREE.Mesh;
      const sx = 隐藏 ? _极小隐藏缩放 : 节点.scale.x;
      const sy = 隐藏 ? _极小隐藏缩放 : 节点.scale.y;
      const sz = 隐藏 ? _极小隐藏缩放 : 节点.scale.z;
      缩放缓冲[i][帧 * 3] = sx;
      缩放缓冲[i][帧 * 3 + 1] = sy;
      缩放缓冲[i][帧 * 3 + 2] = sz;
    }
  }

  const 轨道列表: THREE.KeyframeTrack[] = [];
  const 阈值 = 1e-4;

  for (let i = 0; i < 节点列表.length; i++) {
    const 节点名 = 节点列表[i].name;
    const 基准 = 基准态表.get(节点名);
    if (!结构匹配 && !基准) continue;

    const pBuf = 位置缓冲[i];
    const qBuf = 四元缓冲[i];
    const sBuf = 缩放缓冲[i];

    const bx = 基准 ? 基准.pos.x : pBuf[0];
    const by = 基准 ? 基准.pos.y : pBuf[1];
    const bz = 基准 ? 基准.pos.z : pBuf[2];
    let 位置有变 = false;
    for (let 帧 = 0; 帧 < 帧数; 帧++) {
      if (
        Math.abs(pBuf[帧 * 3] - bx) > 阈值 ||
        Math.abs(pBuf[帧 * 3 + 1] - by) > 阈值 ||
        Math.abs(pBuf[帧 * 3 + 2] - bz) > 阈值
      ) {
        位置有变 = true;
        break;
      }
    }
    if (位置有变) {
      轨道列表.push(new THREE.VectorKeyframeTrack(`${节点名}.position`, 时间轴, pBuf));
    }

    const qx0 = 基准 ? 基准.quat.x : qBuf[0];
    const qy0 = 基准 ? 基准.quat.y : qBuf[1];
    const qz0 = 基准 ? 基准.quat.z : qBuf[2];
    const qw0 = 基准 ? 基准.quat.w : qBuf[3];
    let 旋转有变 = false;
    for (let 帧 = 0; 帧 < 帧数; 帧++) {
      const dot = Math.abs(
        qBuf[帧 * 4] * qx0 +
          qBuf[帧 * 4 + 1] * qy0 +
          qBuf[帧 * 4 + 2] * qz0 +
          qBuf[帧 * 4 + 3] * qw0
      );
      if (1 - Math.min(1, dot) > 1e-5) {
        旋转有变 = true;
        break;
      }
    }
    if (旋转有变) {
      轨道列表.push(new THREE.QuaternionKeyframeTrack(`${节点名}.quaternion`, 时间轴, qBuf));
    }

    const sx0 = 基准 ? 基准.scale.x : sBuf[0];
    const sy0 = 基准 ? 基准.scale.y : sBuf[1];
    const sz0 = 基准 ? 基准.scale.z : sBuf[2];
    let 缩放有变 = false;
    for (let 帧 = 0; 帧 < 帧数; 帧++) {
      if (
        Math.abs(sBuf[帧 * 3] - sx0) > 阈值 ||
        Math.abs(sBuf[帧 * 3 + 1] - sy0) > 阈值 ||
        Math.abs(sBuf[帧 * 3 + 2] - sz0) > 阈值
      ) {
        缩放有变 = true;
        break;
      }
    }
    if (缩放有变) {
      轨道列表.push(new THREE.VectorKeyframeTrack(`${节点名}.scale`, 时间轴, sBuf));
    }
  }

  采样实例.销毁();
  return new THREE.AnimationClip(动作, 配置.时长, 轨道列表);
}

export async function 导出带动画模型字节(
  模型工厂: () => 基类模型,
  参数表?: Record<string, any>,
  动作集合: 动作类型[] = 所有标准动作
): Promise<{ 名称: string; 字节: Uint8Array; 动画数: number }> {
  const 宿主 = 模型工厂();
  if (参数表 && Object.keys(参数表).length > 0) {
    Object.assign(宿主.参数, 参数表);
    宿主.重构();
  }
  宿主.设置动作('待机');
  宿主.更新(0, 0.016, 0, 0);

  const 导出节点列表 = 收集导出节点并命名(宿主.模型组, true);
  const 基准态表 = new Map<string, 节点基准态>();
  for (const 节点 of 导出节点列表) {
    const 隐藏 = !节点.visible && 节点 instanceof THREE.Mesh;
    const 初始缩放 = 隐藏
      ? new THREE.Vector3(_极小隐藏缩放, _极小隐藏缩放, _极小隐藏缩放)
      : 节点.scale.clone();
    if (隐藏) {
      节点.scale.copy(初始缩放);
    }
    基准态表.set(节点.name, {
      pos: 节点.position.clone(),
      quat: 节点.quaternion.clone().normalize(),
      scale: 初始缩放,
    });
  }

  const 动画剪辑表: THREE.AnimationClip[] = [];
  for (const 动作 of 动作集合) {
    动画剪辑表.push(烘焙单动作动画(模型工厂, 参数表, 动作, 导出节点列表.length, 基准态表));
  }

  const 导出器 = new GLTFExporter();
  const 缓冲 = (await 导出器.parseAsync(宿主.模型组, {
    binary: true,
    onlyVisible: false,
    animations: 动画剪辑表,
  })) as ArrayBuffer;

  const 模型名称 = 宿主.名称;
  宿主.销毁();
  return {
    名称: 模型名称,
    字节: new Uint8Array(缓冲),
    动画数: 动画剪辑表.length,
  };
}

export async function 导出静态姿态字节(
  实体: 基类模型 | 基类道具 | 基类赛道
): Promise<{ 名称: string; 字节: Uint8Array }> {
  const 原组 = 实体 instanceof 基类赛道 ? 实体.场景组 : 实体.模型组;
  const 克隆根 = SkeletonUtils.clone(原组);
  const 待剪除: THREE.Object3D[] = [];
  克隆根.traverse((节点: THREE.Object3D) => {
    if (是否为非导出特效节点(节点) || (!节点.visible && 节点 !== 克隆根)) {
      待剪除.push(节点);
    }
  });
  for (const 节点 of 待剪除) {
    if (节点.parent) 节点.parent.remove(节点);
  }
  收集导出节点并命名(克隆根, true);

  const 导出器 = new GLTFExporter();
  const 缓冲 = (await 导出器.parseAsync(克隆根, {
    binary: true,
    onlyVisible: true,
  })) as ArrayBuffer;

  return {
    名称: 实体.名称,
    字节: new Uint8Array(缓冲),
  };
}

export async function 打包批量导出字节(
  模型工厂列表: (() => 基类模型)[],
  进度回调?: (当前序号: number, 总数: number, 模型名: string) => void
): Promise<Uint8Array> {
  const 压缩文件表: Record<string, Uint8Array> = {};
  const 总数 = 模型工厂列表.length;

  for (let i = 0; i < 总数; i++) {
    const 工厂 = 模型工厂列表[i];
    const { 名称, 字节 } = await 导出带动画模型字节(工厂);
    const 安全名 = (名称 || `模型_${i + 1}`).replace(/[\\/:*?"<>|]/g, '_');
    压缩文件表[`${安全名}.glb`] = 字节;
    进度回调?.(i + 1, 总数, 名称);
    await new Promise((r) => setTimeout(r, 0));
  }

  return zipSync(压缩文件表, { level: 6 });
}

export function 触发浏览器下载(字节: Uint8Array, 文件名: string, 类型 = 'application/octet-stream') {
  const 安全副本 = new Uint8Array(字节.byteLength);
  安全副本.set(字节);
  const blob = new Blob([安全副本.buffer], { type: 类型 });
  const 链接 = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = 链接;
  a.download = 文件名;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(链接), 2000);
}
