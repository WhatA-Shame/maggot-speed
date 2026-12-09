import * as THREE from 'three';

export type 建筑特效风格 = 'blue_nexus' | 'blue_tower' | 'red_nexus' | 'red_tower';

// 所有水晶与防御塔共享统一、恒定的飞行弹速（按体格大小 k 等比缩放）
export const 结构追踪弹速 = 5.6;

const _正Z轴 = new THREE.Vector3(0, 0, 1);
const _目标方向 = new THREE.Vector3();
const _零星偏 = new THREE.Vector3();
const _垂直轴 = new THREE.Vector3(0, 1, 0);

export function 规范弧度(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

export function 角度平滑追随(当前: number, 目标: number, 速率: number, dt: number): number {
  const 差 = 规范弧度(目标 - 当前);
  return 规范弧度(当前 + 差 * (1 - Math.exp(-速率 * dt)));
}

export function 计算默认巡回靶点(
  动作: string,
  计时: number,
  k: number,
  输出: THREE.Vector3
): THREE.Vector3 {
  let 角 = 计时 * 0.92;
  if (动作 === '左攻击') {
    角 = Math.PI * 0.5 + Math.sin(计时 * 1.45) * 1.15;
  } else if (动作 === '右攻击') {
    角 = -Math.PI * 0.5 + Math.sin(计时 * 1.45) * 1.15;
  }
  const 半径 = (2.55 + Math.sin(计时 * 1.65) * 0.28) * k;
  const 高度 = (1.12 + Math.sin(计时 * 2.15) * 0.52) * k;
  return 输出.set(Math.sin(角) * 半径, Math.max(0.45 * k, 高度), Math.cos(角) * 半径);
}

interface 追踪弹槽 {
  激活: boolean;
  组: THREE.Group;
  旋核: THREE.Group;
  尾珠组: THREE.Mesh[];
  尾珠材: THREE.MeshBasicMaterial[];
  历史点: THREE.Vector3[];
  采样计时: number;
  位置: THREE.Vector3;
  方向: THREE.Vector3;
  已飞: number;
  最大寿命: number;
  速度: number;
  自转角: number;
}

interface 发射闪槽 {
  激活: boolean;
  组: THREE.Group;
  核心球: THREE.Mesh;
  核心材: THREE.MeshBasicMaterial;
  脉冲环: THREE.Mesh;
  环材: THREE.MeshBasicMaterial;
  已过: number;
  寿命: number;
}

interface 碎片粒子 {
  网格: THREE.Mesh;
  材质: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  速度: THREE.Vector3;
  角速: THREE.Vector3;
  重力: number;
  阻力: number;
  底尺: number;
  受地弹: boolean;
}

interface 爆炸槽 {
  激活: boolean;
  组: THREE.Group;
  核心球: THREE.Mesh;
  核心材: THREE.MeshBasicMaterial;
  主环: THREE.Mesh;
  主环材: THREE.MeshBasicMaterial;
  副环: THREE.Mesh;
  副环材: THREE.MeshBasicMaterial;
  地环: THREE.Mesh | null;
  地环材: THREE.MeshBasicMaterial | null;
  冲天柱: THREE.Mesh | null;
  冲天柱材: THREE.MeshBasicMaterial | null;
  烟团组: THREE.Mesh[];
  烟团材: THREE.MeshStandardMaterial[];
  烟速组: THREE.Vector3[];
  碎片组: 碎片粒子[];
  已过: number;
  寿命: number;
  倍率: number;
}

export class 建筑攻爆特效器 {
  readonly 特效根组 = new THREE.Group();
  readonly 靶标枢 = new THREE.Group();

  private 风格: 建筑特效风格;
  private k: number;
  private 弹池: 追踪弹槽[] = [];
  private 闪池: 发射闪槽[] = [];
  private 命中爆池: 爆炸槽[] = [];
  private 摧毁爆!: 爆炸槽;
  private 靶标环组: THREE.Mesh[] = [];
  private 靶标受击脉冲 = 0;

  constructor(风格: 建筑特效风格, k: number) {
    this.风格 = 风格;
    this.k = k;
    this.特效根组.name = '建筑专属特效根';
    this.靶标枢.name = '预览锁定靶标';
    this.靶标枢.visible = false;
    this.特效根组.add(this.靶标枢);

    this.构建靶标();
    for (let i = 0; i < 6; i++) this.弹池.push(this.构建追踪弹槽());
    for (let i = 0; i < 4; i++) this.闪池.push(this.构建发射闪槽());
    for (let i = 0; i < 4; i++) this.命中爆池.push(this.构建爆炸槽(false));
    this.摧毁爆 = this.构建爆炸槽(true);
  }

  private 取配色() {
    switch (this.风格) {
      case 'blue_nexus':
        return {
          主光: 0x38bdf8,
          亮芯: 0xe0f2fe,
          深光: 0x2563eb,
          次光: 0x67e8f9,
          碎甲: 0x1d4ed8,
          碎衬: 0xf1f5f9,
          有烟: false,
        };
      case 'blue_tower':
        return {
          主光: 0x0ea5e9,
          亮芯: 0xf0f9ff,
          深光: 0x1d4ed8,
          次光: 0x38bdf8,
          碎甲: 0x334155,
          碎衬: 0x2563eb,
          有烟: false,
        };
      case 'red_nexus':
        return {
          主光: 0xf97316,
          亮芯: 0xfef08a,
          深光: 0xdc2626,
          次光: 0xfb923c,
          碎甲: 0x450a0a,
          碎衬: 0xe7d5b8,
          有烟: true,
        };
      case 'red_tower':
        return {
          主光: 0xef4444,
          亮芯: 0xfde047,
          深光: 0xb91c1c,
          次光: 0xf97316,
          碎甲: 0x6b3e22,
          碎衬: 0x991b1b,
          有烟: true,
        };
    }
  }

  private 构建靶标() {
    const k = this.k;
    const 色 = this.取配色();
    const 外环材 = new THREE.MeshBasicMaterial({
      color: 色.主光,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 外环 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.018 * k, 8, 24), 外环材);
    外环.rotation.x = Math.PI / 2;
    外环.renderOrder = 5;

    const 内环材 = new THREE.MeshBasicMaterial({
      color: 色.亮芯,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 内环 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.014 * k, 6, 18), 内环材);
    内环.renderOrder = 5;

    const 标核 = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075 * k, 0),
      new THREE.MeshBasicMaterial({
        color: 色.亮芯,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    标核.renderOrder = 5;

    this.靶标枢.add(外环, 内环, 标核);
    this.靶标环组.push(外环, 内环, 标核);
  }

  private 构建追踪弹槽(): 追踪弹槽 {
    const k = this.k;
    const 色 = this.取配色();
    const 组 = new THREE.Group();
    const 旋核 = new THREE.Group();
    组.visible = false;
    组.add(旋核);
    this.特效根组.add(组);

    const 芯材 = new THREE.MeshBasicMaterial({ color: 色.亮芯 });
    const 辉材 = new THREE.MeshBasicMaterial({
      color: 色.主光,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 实红材 = new THREE.MeshStandardMaterial({
      color: 色.深光,
      emissive: 色.主光,
      emissiveIntensity: 1.25,
      roughness: 0.32,
      metalness: 0.35,
    });

    if (this.风格 === 'blue_nexus') {
      const 核 = new THREE.Mesh(new THREE.SphereGeometry(0.13 * k, 12, 10), 芯材);
      const 电壳 = new THREE.Mesh(new THREE.SphereGeometry(0.19 * k, 12, 10), 辉材);
      电壳.renderOrder = 5;
      const 环一 = new THREE.Mesh(new THREE.TorusGeometry(0.22 * k, 0.022 * k, 8, 18), 芯材);
      const 环二 = new THREE.Mesh(new THREE.TorusGeometry(0.18 * k, 0.018 * k, 8, 16), 实红材);
      环二.rotation.x = Math.PI / 2;
      旋核.add(核, 电壳, 环一, 环二);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const 棱 = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * k, 0), 芯材);
        棱.position.set(Math.cos(a) * 0.22 * k, Math.sin(a) * 0.22 * k, 0);
        旋核.add(棱);
      }
    } else if (this.风格 === 'blue_tower') {
      const 弹身 = new THREE.Mesh(new THREE.ConeGeometry(0.082 * k, 0.46 * k, 10), 实红材);
      弹身.rotation.x = Math.PI / 2;
      弹身.position.z = 0.04 * k;
      const 弹尖 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 10, 8), 芯材);
      弹尖.position.z = 0.22 * k;
      const 光环 = new THREE.Mesh(new THREE.TorusGeometry(0.125 * k, 0.018 * k, 6, 16), 芯材);
      光环.position.z = -0.04 * k;
      const 尾焰 = new THREE.Mesh(new THREE.ConeGeometry(0.095 * k, 0.28 * k, 8), 辉材);
      尾焰.rotation.x = -Math.PI / 2;
      尾焰.position.z = -0.20 * k;
      尾焰.renderOrder = 5;
      旋核.add(弹身, 弹尖, 光环, 尾焰);
    } else if (this.风格 === 'red_nexus') {
      const 熔核 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 * k, 0), 实红材);
      const 炽芯 = new THREE.Mesh(new THREE.SphereGeometry(0.11 * k, 10, 8), 芯材);
      const 炎环 = new THREE.Mesh(new THREE.TorusGeometry(0.20 * k, 0.024 * k, 8, 16), 辉材);
      炎环.renderOrder = 5;
      旋核.add(熔核, 炽芯, 炎环);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const 焰尾 = new THREE.Mesh(new THREE.ConeGeometry(0.075 * k, 0.36 * k, 7), 辉材);
        焰尾.rotation.x = -Math.PI / 2;
        焰尾.position.set(Math.cos(a) * 0.07 * k, Math.sin(a) * 0.07 * k, -0.20 * k);
        焰尾.renderOrder = 5;
        旋核.add(焰尾);
      }
    } else {
      // red_tower：完整烈焰战矛追踪弹
      const 木杆材 = new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.78 });
      const 铁刃材 = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.28 });
      const 杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.024 * k, 0.78 * k, 8), 木杆材);
      杆.rotation.x = Math.PI / 2;
      const 矛头 = new THREE.Mesh(new THREE.ConeGeometry(0.068 * k, 0.24 * k, 6), 铁刃材);
      矛头.rotation.x = Math.PI / 2;
      矛头.scale.set(0.75, 1, 1.15);
      矛头.position.z = 0.44 * k;
      const 火罩 = new THREE.Mesh(new THREE.ConeGeometry(0.108 * k, 0.34 * k, 8), 辉材);
      火罩.rotation.x = Math.PI / 2;
      火罩.position.z = 0.36 * k;
      火罩.renderOrder = 5;
      const 缠环 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * k, 0.016 * k, 6, 12), 实红材);
      缠环.position.z = 0.24 * k;
      旋核.add(杆, 矛头, 火罩, 缠环);
      for (let f = 0; f < 3; f++) {
        const a = (f * Math.PI * 2) / 3;
        const 尾羽 = new THREE.Mesh(new THREE.ConeGeometry(0.040 * k, 0.16 * k, 4), 实红材);
        尾羽.rotation.x = -Math.PI / 2;
        尾羽.position.set(Math.cos(a) * 0.03 * k, Math.sin(a) * 0.03 * k, -0.34 * k);
        旋核.add(尾羽);
      }
    }

    const 尾珠数 = 8;
    const 尾珠组: THREE.Mesh[] = [];
    const 尾珠材: THREE.MeshBasicMaterial[] = [];
    const 历史点: THREE.Vector3[] = [];
    const 尾珠几 =
      this.风格 === 'blue_nexus' || this.风格 === 'blue_tower'
        ? new THREE.OctahedronGeometry(0.072 * k, 0)
        : new THREE.DodecahedronGeometry(0.076 * k, 0);

    for (let j = 0; j < 尾珠数; j++) {
      const m = new THREE.MeshBasicMaterial({
        color: j < 3 ? 色.亮芯 : 色.主光,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(尾珠几, m);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.特效根组.add(mesh);
      尾珠组.push(mesh);
      尾珠材.push(m);
      历史点.push(new THREE.Vector3());
    }

    return {
      激活: false,
      组,
      旋核,
      尾珠组,
      尾珠材,
      历史点,
      采样计时: 0,
      位置: new THREE.Vector3(),
      方向: new THREE.Vector3(0, 0, 1),
      已飞: 0,
      最大寿命: 2.4,
      速度: 结构追踪弹速 * k,
      自转角: 0,
    };
  }

  private 构建发射闪槽(): 发射闪槽 {
    const k = this.k;
    const 色 = this.取配色();
    const 组 = new THREE.Group();
    组.visible = false;
    this.特效根组.add(组);

    const 核心材 = new THREE.MeshBasicMaterial({
      color: 色.亮芯,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 核心球 = new THREE.Mesh(new THREE.SphereGeometry(0.18 * k, 10, 8), 核心材);
    核心球.renderOrder = 5;

    const 环材 = new THREE.MeshBasicMaterial({
      color: 色.主光,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 脉冲环 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.028 * k, 8, 20), 环材);
    脉冲环.renderOrder = 5;

    组.add(核心球, 脉冲环);
    return { 激活: false, 组, 核心球, 核心材, 脉冲环, 环材, 已过: 0, 寿命: 0.28 };
  }

  private 构建爆炸槽(是否摧毁大爆: boolean): 爆炸槽 {
    const k = this.k;
    const 倍 = 是否摧毁大爆 ? 2.25 : 1.0;
    const 色 = this.取配色();
    const 组 = new THREE.Group();
    组.visible = false;
    this.特效根组.add(组);

    const 核心材 = new THREE.MeshBasicMaterial({
      color: 色.亮芯,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 核心球 = new THREE.Mesh(new THREE.SphereGeometry(0.28 * k * 倍, 16, 12), 核心材);
    核心球.renderOrder = 6;

    const 主环材 = new THREE.MeshBasicMaterial({
      color: 色.主光,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 主环 = new THREE.Mesh(new THREE.TorusGeometry(0.34 * k * 倍, 0.038 * k * 倍, 8, 28), 主环材);
    主环.rotation.x = Math.PI / 2;
    主环.renderOrder = 6;

    const 副环材 = new THREE.MeshBasicMaterial({
      color: 色.次光,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const 副环 = new THREE.Mesh(new THREE.TorusGeometry(0.28 * k * 倍, 0.026 * k * 倍, 8, 24), 副环材);
    副环.rotation.set(0.65, 0.4, 0.3);
    副环.renderOrder = 6;

    组.add(核心球, 主环, 副环);

    let 地环: THREE.Mesh | null = null;
    let 地环材: THREE.MeshBasicMaterial | null = null;
    let 冲天柱: THREE.Mesh | null = null;
    let 冲天柱材: THREE.MeshBasicMaterial | null = null;
    if (是否摧毁大爆) {
      地环材 = new THREE.MeshBasicMaterial({
        color: 色.次光,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      地环 = new THREE.Mesh(new THREE.RingGeometry(0.38 * k, 0.68 * k, 32), 地环材);
      地环.rotation.x = -Math.PI / 2;
      地环.renderOrder = 6;

      冲天柱材 = new THREE.MeshBasicMaterial({
        color: 色.主光,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      冲天柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * k, 0.56 * k, 3.2 * k, 16, 1, true), 冲天柱材);
      冲天柱.position.y = 0.95 * k;
      冲天柱.renderOrder = 6;
      组.add(地环, 冲天柱);
    }

    const 烟团组: THREE.Mesh[] = [];
    const 烟团材: THREE.MeshStandardMaterial[] = [];
    const 烟速组: THREE.Vector3[] = [];
    if (色.有烟 || 是否摧毁大爆) {
      const 烟数 = 是否摧毁大爆 ? 12 : 5;
      const 烟几 = new THREE.DodecahedronGeometry(0.17 * k * 倍, 1);
      for (let s = 0; s < 烟数; s++) {
        const 是蓝烟 = !色.有烟;
        const sm = new THREE.MeshStandardMaterial({
          color: 是蓝烟 ? (s % 2 === 0 ? 0x1e293b : 0x334155) : s % 2 === 0 ? 0x292524 : 0x44403c,
          emissive: 是蓝烟 ? 色.深光 : 色.深光,
          emissiveIntensity: 是蓝烟 ? 0.55 : 0.35,
          roughness: 0.92,
          transparent: true,
          opacity: 0,
        });
        const mesh = new THREE.Mesh(烟几, sm);
        mesh.renderOrder = 4;
        组.add(mesh);
        烟团组.push(mesh);
        烟团材.push(sm);
        烟速组.push(new THREE.Vector3());
      }
    }

    const 碎片数 = 是否摧毁大爆 ? 34 : 11;
    const 碎片组: 碎片粒子[] = [];
    const 蓝电碎几 = new THREE.OctahedronGeometry(0.072 * k * 倍, 0);
    const 蓝针碎几 = new THREE.ConeGeometry(0.036 * k * 倍, 0.22 * k * 倍, 5);
    const 红岩碎几 = new THREE.DodecahedronGeometry(0.078 * k * 倍, 0);
    const 红木碎几 = new THREE.CylinderGeometry(0.028 * k * 倍, 0.032 * k * 倍, 0.24 * k * 倍, 6);

    for (let i = 0; i < 碎片数; i++) {
      const 是亮片 = i % 3 !== 0;
      const mat = new THREE.MeshStandardMaterial({
        color: 是亮片 ? 色.主光 : i % 2 === 0 ? 色.碎甲 : 色.碎衬,
        emissive: 是亮片 ? 色.主光 : 色.深光,
        emissiveIntensity: 是亮片 ? 2.1 : 0.42,
        roughness: 是亮片 ? 0.20 : 0.68,
        metalness: this.风格.startsWith('blue') ? 0.55 : 0.15,
      });
      const geo =
        this.风格 === 'blue_nexus'
          ? (i % 3 === 0 ? 蓝针碎几 : 蓝电碎几)
          : this.风格 === 'blue_tower'
            ? (i % 2 === 0 ? 蓝针碎几 : 蓝电碎几)
            : this.风格 === 'red_nexus'
              ? 红岩碎几
              : i % 2 === 0
                ? 红木碎几
                : 红岩碎几;
      const mesh = new THREE.Mesh(geo, mat);
      组.add(mesh);
      碎片组.push({
        网格: mesh,
        材质: mat,
        速度: new THREE.Vector3(),
        角速: new THREE.Vector3(),
        重力: (this.风格.startsWith('red') || 是否摧毁大爆) ? 8.8 * k : 2.2 * k,
        阻力: this.风格.startsWith('blue') && !是否摧毁大爆 ? 3.2 : 1.35,
        底尺: (是否摧毁大爆 ? 0.72 : 0.75) + (i % 5) * 0.16,
        受地弹: 是否摧毁大爆,
      });
    }

    return {
      激活: false,
      组,
      核心球,
      核心材,
      主环,
      主环材,
      副环,
      副环材,
      地环,
      地环材,
      冲天柱,
      冲天柱材,
      烟团组,
      烟团材,
      烟速组,
      碎片组,
      已过: 0,
      寿命: 是否摧毁大爆 ? 1.85 : 0.62,
      倍率: 倍,
    };
  }

  发射追踪弹(起点本地: THREE.Vector3, 初始方向本地: THREE.Vector3) {
    const k = this.k;
    const 弹 = this.弹池.find((d) => !d.激活) || this.弹池[0];
    弹.激活 = true;
    弹.位置.copy(起点本地);
    弹.方向.copy(初始方向本地);
    if (弹.方向.lengthSq() < 1e-6) 弹.方向.set(0, 0, 1);
    else 弹.方向.normalize();
    弹.已飞 = 0;
    弹.最大寿命 = 2.6;
    弹.速度 = 结构追踪弹速 * k;
    弹.采样计时 = 0;
    弹.自转角 = 0;
    for (let j = 0; j < 弹.历史点.length; j++) {
      弹.历史点[j].copy(起点本地);
      弹.尾珠组[j].visible = false;
      弹.尾珠材[j].opacity = 0;
    }
    弹.组.position.copy(弹.位置);
    弹.组.quaternion.setFromUnitVectors(_正Z轴, 弹.方向);
    弹.组.scale.setScalar(1);
    弹.组.visible = true;

    this.触发发射闪光(起点本地, 弹.方向);
  }

  private 触发发射闪光(位置: THREE.Vector3, 方向: THREE.Vector3) {
    const 闪 = this.闪池.find((f) => !f.激活) || this.闪池[0];
    闪.激活 = true;
    闪.已过 = 0;
    闪.寿命 = 0.26;
    闪.组.position.copy(位置);
    闪.组.quaternion.setFromUnitVectors(_正Z轴, 方向);
    闪.组.visible = true;
    闪.核心材.opacity = 0.95;
    闪.环材.opacity = 0.92;
  }

  触发命中爆炸(位置本地: THREE.Vector3) {
    const 爆 = this.命中爆池.find((b) => !b.激活) || this.命中爆池[0];
    this.启动爆炸槽(爆, 位置本地, false);
    this.靶标受击脉冲 = 1.0;
  }

  触发摧毁爆炸(位置本地: THREE.Vector3) {
    this.启动爆炸槽(this.摧毁爆, 位置本地, true);
  }

  private 启动爆炸槽(爆: 爆炸槽, 位置: THREE.Vector3, 是否摧毁大爆: boolean) {
    const k = this.k;
    爆.激活 = true;
    爆.已过 = 0;
    爆.寿命 = 是否摧毁大爆 ? 1.85 : 0.62;
    爆.组.position.copy(位置);
    爆.组.visible = true;
    爆.核心材.opacity = 1;
    爆.主环材.opacity = 0.95;
    爆.副环材.opacity = 0.85;
    if (爆.地环 && 爆.地环材) {
      爆.地环.position.y = 0.08 * k - 位置.y;
      爆.地环.scale.setScalar(0.5);
      爆.地环材.opacity = 0.92;
    }
    if (爆.冲天柱 && 爆.冲天柱材) {
      爆.冲天柱.scale.set(0.6, 0.25, 0.6);
      爆.冲天柱材.opacity = 0.92;
    }

    const 碎片数 = 爆.碎片组.length;
    for (let i = 0; i < 碎片数; i++) {
      const f = 爆.碎片组[i];
      const 方位 = (i * Math.PI * 2) / 碎片数 + ((i * 1.618) % 0.45);
      const 仰角 = 是否摧毁大爆 ? 0.22 + ((i * 0.37) % 1.05) : -0.35 + ((i * 0.53) % 1.15);
      const 初速 = (是否摧毁大爆 ? 4.4 + (i % 5) * 1.05 : 2.9 + (i % 3) * 0.85) * k;
      const cosA = Math.cos(仰角);
      f.速度.set(Math.cos(方位) * cosA * 初速, Math.sin(仰角) * 初速 + (是否摧毁大爆 ? 2.9 * k : 0.8 * k), Math.sin(方位) * cosA * 初速);
      f.角速.set(((i % 5) - 2) * 5.6, ((i % 3) - 1) * 6.8, ((i % 4) - 1.5) * 6.2);
      f.网格.position.set(0, 0, 0);
      f.网格.scale.setScalar(f.底尺);
      f.网格.visible = true;
    }

    for (let s = 0; s < 爆.烟团组.length; s++) {
      const a = (s * Math.PI * 2) / Math.max(1, 爆.烟团组.length);
      const r = (0.78 + (s % 3) * 0.55) * k * 爆.倍率;
      爆.烟速组[s].set(Math.cos(a) * r, (1.35 + (s % 4) * 0.48) * k * 爆.倍率, Math.sin(a) * r);
      爆.烟团组[s].position.set(0, 0, 0);
      爆.烟团组[s].scale.setScalar(0.45);
      爆.烟团组[s].visible = true;
      爆.烟团材[s].opacity = 0.82;
    }
  }

  清理攻击弹() {
    for (const 弹 of this.弹池) {
      弹.激活 = false;
      弹.组.visible = false;
      for (let j = 0; j < 弹.尾珠组.length; j++) {
        弹.尾珠组[j].visible = false;
      }
    }
    for (const 闪 of this.闪池) {
      闪.激活 = false;
      闪.组.visible = false;
    }
    this.靶标枢.visible = false;
  }

  清理爆炸(含摧毁 = true) {
    for (const 爆 of this.命中爆池) {
      爆.激活 = false;
      爆.组.visible = false;
    }
    if (含摧毁) {
      this.摧毁爆.激活 = false;
      this.摧毁爆.组.visible = false;
    }
  }

  private 步进单个爆炸(爆: 爆炸槽, dt: number) {
    if (!爆.激活) return;
    const k = this.k;
    爆.已过 += dt;
    const u = Math.min(1, 爆.已过 / 爆.寿命);
    if (u >= 1) {
      爆.激活 = false;
      爆.组.visible = false;
      return;
    }

    // 核心闪光先猛涨后急收消散
    const 芯缩 = u < 0.20 ? 0.55 + (u / 0.20) * 1.65 : Math.max(0.01, (1 - (u - 0.20) / 0.80) * 2.2);
    爆.核心球.scale.setScalar(芯缩);
    爆.核心材.opacity = Math.pow(Math.max(0, 1 - u * 1.25), 1.5);

    // 冲击环稳步扩张淡出
    const 环展 = 0.45 + Math.pow(u, 0.56) * 3.5;
    爆.主环.scale.setScalar(环展);
    爆.主环材.opacity = Math.pow(1 - u, 1.4) * 0.92;
    爆.副环.scale.setScalar(0.4 + Math.pow(u, 0.62) * 2.85);
    爆.副环.rotation.z += dt * 3.4;
    爆.副环材.opacity = Math.pow(1 - u, 1.6) * 0.78;

    if (爆.地环 && 爆.地环材) {
      爆.地环.scale.setScalar(0.6 + Math.pow(u, 0.50) * 5.2);
      爆.地环材.opacity = Math.pow(1 - u, 1.5) * 0.85;
    }
    if (爆.冲天柱 && 爆.冲天柱材) {
      const 柱高 = u < 0.28 ? 0.35 + (u / 0.28) * 1.25 : 1.6;
      const 柱粗 = 0.75 + u * 1.35;
      爆.冲天柱.scale.set(柱粗, 柱高, 柱粗);
      爆.冲天柱材.opacity = Math.pow(Math.max(0, 1 - u * 1.35), 1.4) * 0.86;
    }

    // 碎片散射（若触底则弹跳）
    for (const f of 爆.碎片组) {
      const 阻 = Math.exp(-f.阻力 * dt);
      f.速度.multiplyScalar(阻);
      f.速度.y -= f.重力 * dt;
      f.网格.position.addScaledVector(f.速度, dt);
      if (f.受地弹 && 爆.组.position.y + f.网格.position.y < 0.05 * k) {
        f.网格.position.y = 0.05 * k - 爆.组.position.y;
        f.速度.y = Math.abs(f.速度.y) * 0.42;
        f.速度.x *= 0.72;
        f.速度.z *= 0.72;
      }
      f.网格.rotation.x += f.角速.x * dt;
      f.网格.rotation.y += f.角速.y * dt;
      f.网格.rotation.z += f.角速.z * dt;
      const 残缩 = f.底尺 * (1 - Math.pow(u, 2.2));
      f.网格.scale.setScalar(Math.max(0.01, 残缩));
      f.网格.visible = 残缩 > 0.03;
    }

    // 火焰烟团上升膨胀消散
    for (let s = 0; s < 爆.烟团组.length; s++) {
      const 烟 = 爆.烟团组[s];
      烟.position.addScaledVector(爆.烟速组[s], dt);
      爆.烟速组[s].multiplyScalar(Math.exp(-2.1 * dt));
      烟.scale.setScalar(0.55 + u * 1.75);
      烟.rotation.y += dt * 1.8;
      爆.烟团材[s].opacity = Math.max(0, (1 - u) * 0.76);
    }
  }

  更新(
    dt: number,
    时间: number,
    目标本地点: THREE.Vector3,
    显示靶标: boolean
  ) {
    const k = this.k;

    // 1. 预览锁定靶标动态自转与受击回弹
    this.靶标受击脉冲 = Math.max(0, this.靶标受击脉冲 - dt * 4.5);
    this.靶标枢.visible = 显示靶标;
    if (显示靶标) {
      this.靶标枢.position.copy(目标本地点);
      const 靶缩 = 1 + this.靶标受击脉冲 * 0.42 + Math.sin(时间 * 6.5) * 0.06;
      this.靶标枢.scale.setScalar(靶缩);
      if (this.靶标环组[0]) this.靶标环组[0].rotation.z = 时间 * 2.4;
      if (this.靶标环组[1]) {
        this.靶标环组[1].rotation.x = 时间 * 3.1;
        this.靶标环组[1].rotation.y = 时间 * 2.2;
      }
      if (this.靶标环组[2]) this.靶标环组[2].rotation.y = -时间 * 4.0;
    }

    // 2. 发射闪光更新
    for (const 闪 of this.闪池) {
      if (!闪.激活) continue;
      闪.已过 += dt;
      const u = Math.min(1, 闪.已过 / 闪.寿命);
      if (u >= 1) {
        闪.激活 = false;
        闪.组.visible = false;
      } else {
        闪.核心球.scale.setScalar(1.15 - u * 0.85);
        闪.核心材.opacity = (1 - u) * 0.92;
        闪.脉冲环.scale.setScalar(0.5 + u * 2.2);
        闪.环材.opacity = Math.pow(1 - u, 1.4) * 0.9;
      }
    }

    // 3. 追踪弹恒速飞行 + 自由转向 + 弯曲尾迹更新
    for (const 弹 of this.弹池) {
      if (!弹.激活) continue;
      弹.已飞 += dt;
      if (弹.已飞 >= 弹.最大寿命) {
        弹.激活 = false;
        弹.组.visible = false;
        for (let j = 0; j < 弹.尾珠组.length; j++) 弹.尾珠组[j].visible = false;
        continue;
      }

      _目标方向.subVectors(目标本地点, 弹.位置);
      const 距 = _目标方向.length();
      const 步长 = 弹.速度 * dt;

      if (距 <= Math.max(0.24 * k, 步长 * 1.08)) {
        this.触发命中爆炸(目标本地点);
        弹.激活 = false;
        弹.组.visible = false;
        for (let j = 0; j < 弹.尾珠组.length; j++) 弹.尾珠组[j].visible = false;
        continue;
      }

      _目标方向.divideScalar(距);
      const 转向速率 = 8.0 + 11.0 / Math.max(0.32, 距 / k);
      const 混合 = 1 - Math.exp(-转向速率 * dt);

      if (弹.方向.dot(_目标方向) < -0.985) {
        _零星偏.crossVectors(弹.方向, _垂直轴);
        if (_零星偏.lengthSq() < 1e-4) _零星偏.set(1, 0, 0);
        else _零星偏.normalize();
        弹.方向.addScaledVector(_零星偏, 0.16).normalize();
      }
      弹.方向.lerp(_目标方向, 混合).normalize();
      弹.位置.addScaledVector(弹.方向, 步长);

      弹.组.position.copy(弹.位置);
      弹.组.quaternion.setFromUnitVectors(_正Z轴, 弹.方向);
      弹.自转角 += dt * 9.5;
      弹.旋核.rotation.z = 弹.自转角;
      if (this.风格 === 'blue_nexus' || this.风格 === 'red_nexus') {
        弹.旋核.rotation.x = Math.sin(弹.自转角 * 0.7) * 0.45;
      }

      // 采样弯曲历史轨点
      弹.采样计时 += dt;
      if (弹.采样计时 >= 0.022) {
        弹.采样计时 = 0;
        for (let j = 弹.历史点.length - 1; j > 0; j--) {
          弹.历史点[j].copy(弹.历史点[j - 1]);
        }
        弹.历史点[0].copy(弹.位置);
      }

      const 点数 = 弹.尾珠组.length;
      for (let j = 0; j < 点数; j++) {
        const u = j / 点数;
        const 珠 = 弹.尾珠组[j];
        const 珠材 = 弹.尾珠材[j];
        珠.position.copy(弹.历史点[j]);
        珠.visible = 弹.已飞 > j * 0.022;
        const 尺 = (1 - u * 0.78) * (0.92 + Math.sin(时间 * 18 + j) * 0.12);
        珠.scale.setScalar(Math.max(0.05, 尺));
        珠材.opacity = (1 - u) * 0.78;
      }
    }

    // 4. 命中爆炸与摧毁大爆炸步进
    for (const 爆 of this.命中爆池) {
      this.步进单个爆炸(爆, dt);
    }
    this.步进单个爆炸(this.摧毁爆, dt);
  }
}
