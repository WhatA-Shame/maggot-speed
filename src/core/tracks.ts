import * as THREE from 'three';
import {
  参数定义,
  子对象Dispose,
  粗糙着色,
  光滑着色,
} from './entityShared.ts';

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
