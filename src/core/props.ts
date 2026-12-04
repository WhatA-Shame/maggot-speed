import * as THREE from 'three';
import {
  参数定义,
  子对象Dispose,
  粗糙着色,
  光滑着色,
  金属着色,
} from './entityShared.ts';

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
