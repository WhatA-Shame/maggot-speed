import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  平滑阶跃,
  二阶惯性弹簧,
  角色惯性器,
} from '../entityShared.ts';

function 平滑阻尼(当前: number, 目标: number, 速率: number, dt: number): number {
  return 当前 + (目标 - 当前) * (1 - Math.exp(-速率 * dt));
}

function 构造随机(种子: number) {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface 火锅纹理集 {
  外盒图?: THREE.CanvasTexture;
  汤底图?: THREE.CanvasTexture;
  内胆拉丝?: THREE.CanvasTexture;
}

const 纹理缓存: 火锅纹理集 = {};

function 建画布纹理(
  宽: number,
  高: number,
  绘制: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 宽;
  c.height = 高;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  绘制(ctx, 宽, 高);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function 获取外盒纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.外盒图) return 纹理缓存.外盒图;
  纹理缓存.外盒图 = 建画布纹理(512, 256, (ctx, w, h) => {
    // 哑光黑红塑料自热盒机身
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#1f2328');
    grad.addColorStop(0.28, '#16181c');
    grad.addColorStop(0.74, '#131418');
    grad.addColorStop(1.0, '#0c0d10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 竖向防滑压纹竖棱
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 5, h);
    }

    // 醒目火红腰带标贴
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 74, w, 92);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 70, w, 5);
    ctx.fillRect(0, 165, w, 4);

    // 双面手绘感字标与简笔小辣椒纹章
    for (const cx of [128, 384]) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.roundRect(cx - 88, 86, 176, 68, 12);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('自热火锅', cx, 121);
    }

    // 底部透气散热孔槽纹理
    for (let x = 20; x < w; x += 28) {
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.roundRect(x, 196, 14, 34, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
      ctx.fillRect(x + 3, 202, 8, 22);
    }
  });
  return 纹理缓存.外盒图;
}

function 获取汤底纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.汤底图) return 纹理缓存.汤底图;
  const rand = 构造随机(66312);
  纹理缓存.汤底图 = 建画布纹理(512, 512, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rg = ctx.createRadialGradient(cx, cy, 24, cx, cy, w * 0.52);
    rg.addColorStop(0.0, '#dc2626');
    rg.addColorStop(0.45, '#b91c1c');
    rg.addColorStop(0.82, '#7f1d1d');
    rg.addColorStop(1.0, '#450a0a');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // 浮在表面的金黄红油花
    for (let i = 0; i < 160; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * (w * 0.44);
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const r = 4 + rand() * 18;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(251, 146, 60, 0.48)' : 'rgba(245, 158, 11, 0.34)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 辣椒籽与花椒粒点缀
    for (let i = 0; i < 220; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * (w * 0.46);
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      ctx.fillStyle = i % 4 === 0 ? '#fde047' : i % 4 === 1 ? '#29150b' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + rand() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return 纹理缓存.汤底图;
}

function 获取内胆拉丝纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.内胆拉丝) return 纹理缓存.内胆拉丝;
  纹理缓存.内胆拉丝 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.16)';
      ctx.fillRect(0, y, w, 2);
    }
  });
  return 纹理缓存.内胆拉丝;
}

interface 锅架腿节点 {
  枢: THREE.Group;
  方位角: number;
}

interface 菜料节点 {
  组: THREE.Group;
  原X: number;
  原Z: number;
  原Rot: [number, number, number];
  相位: number;
  浮重: number;
}

interface 油泡节点 {
  球: THREE.Mesh;
  原X: number;
  原Z: number;
  相位: number;
  基径: number;
}

interface 蒸汽团节点 {
  球: THREE.Mesh;
  材: THREE.MeshStandardMaterial;
  相位: number;
  径偏: number;
}

export class 自热火锅模型 extends 基类模型 {
  private 总枢 = new THREE.Group();
  private 铁架枢 = new THREE.Group();
  private 锅架腿组: 锅架腿节点[] = [];
  private 锅身枢 = new THREE.Group();
  private 汤面枢 = new THREE.Group();
  private 锅盖枢 = new THREE.Group();

  private 菜料组: 菜料节点[] = [];
  private 油泡组: 油泡节点[] = [];
  private 蒸汽组: 蒸汽团节点[] = [];

  private 发热光材: THREE.MeshStandardMaterial | null = null;
  private 汤面材: THREE.MeshPhysicalMaterial | null = null;
  private 外盒材: THREE.MeshStandardMaterial | null = null;

  private readonly 鲜汤色 = new THREE.Color(0xffffff);
  private readonly 凉汤色 = new THREE.Color(0x4a241b);
  private readonly 鲜汤光 = new THREE.Color(0xb91c1c);
  private readonly 熄汤光 = new THREE.Color(0x000000);

  private 步态相 = 0;
  private 煮沸平滑 = 0;
  private 冷却度 = 0;
  private 惯性 = new 角色惯性器();
  private 盖弹跳簧 = new 二阶惯性弹簧(0, 145, 7.2);
  private 盖倾弹簧 = new 二阶惯性弹簧(0, 110, 6.8);

  constructor() {
    super('npc_self_hotpot', '自热火锅', '');
    this.参数 = { 体格大小: 1.0, 火力强度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '火力强度', 名称: '火力强度', 类型: '数字', 最小值: 0.5, 最大值: 1.6, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    return 1.48 * k;
  }

  private 创建辣椒几何(k: number): THREE.BufferGeometry {
    const 曲线 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.07 * k, 0, 0),
      new THREE.Vector3(-0.02 * k, 0.02 * k, 0.015 * k),
      new THREE.Vector3(0.04 * k, 0.015 * k, 0.01 * k),
      new THREE.Vector3(0.08 * k, -0.01 * k, -0.01 * k),
    ]);
    return new THREE.TubeGeometry(曲线, 10, 0.019 * k, 7, false);
  }

  构建() {
    this.模型组.clear();
    this.锅架腿组 = [];
    this.菜料组 = [];
    this.油泡组 = [];
    this.蒸汽组 = [];
    this.步态相 = 0;
    this.煮沸平滑 = 0;
    this.冷却度 = 0;
    this.盖弹跳簧.重置(0);
    this.盖倾弹簧.重置(0);

    const k = Number(this.参数.体格大小) || 1.0;

    const 外盒纹 = 获取外盒纹理();
    const 汤底纹 = 获取汤底纹理();
    const 内胆纹 = 获取内胆拉丝纹理();

    const 铁架材 = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.46,
      metalness: 0.82,
    });
    const 脚垫材 = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      roughness: 0.88,
      metalness: 0.06,
    });
    this.外盒材 = new THREE.MeshStandardMaterial({
      color: 外盒纹 ? 0xffffff : 0x18181b,
      ...(外盒纹 ? { map: 外盒纹 } : {}),
      roughness: 0.42,
      metalness: 0.12,
    });
    const 红饰材 = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.32,
      metalness: 0.15,
    });
    const 内胆材 = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      ...(内胆纹 ? { map: 内胆纹 } : {}),
      roughness: 0.28,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    this.发热光材 = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf97316,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    this.汤面材 = new THREE.MeshPhysicalMaterial({
      color: 汤底纹 ? 0xffffff : 0xb91c1c,
      ...(汤底纹 ? { map: 汤底纹 } : {}),
      emissive: 0xb91c1c,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const 油泡材 = new THREE.MeshPhysicalMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const 锅盖透明材 = new THREE.MeshPhysicalMaterial({
      color: 0xfef3c7,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '自热火锅总枢';
    this.模型组.add(this.总枢);

    // ---------------------------------------------------------
    // 1. 架在地上的高挑折叠金属支架（y = 0 .. 0.68*k，四足稳稳站地）
    // ---------------------------------------------------------
    this.铁架枢 = new THREE.Group();
    this.铁架枢.name = '折叠铁架枢';
    this.总枢.add(this.铁架枢);

    const 承托铁圈 = new THREE.Mesh(
      new THREE.TorusGeometry(0.415 * k, 0.026 * k, 10, 32),
      铁架材
    );
    承托铁圈.rotation.x = Math.PI * 0.5;
    承托铁圈.position.y = 0.68 * k;
    承托铁圈.castShadow = true;
    this.铁架枢.add(承托铁圈);

    // 中腰稳定加固圆环
    const 中腰铁圈 = new THREE.Mesh(
      new THREE.TorusGeometry(0.495 * k, 0.016 * k, 8, 28),
      铁架材
    );
    中腰铁圈.rotation.x = Math.PI * 0.5;
    中腰铁圈.position.y = 0.34 * k;
    中腰铁圈.castShadow = true;
    this.铁架枢.add(中腰铁圈);

    // 上层十字拉筋托起锅底加热区
    for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const 拉筋 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015 * k, 0.015 * k, 0.80 * k, 8),
        铁架材
      );
      拉筋.rotation.z = Math.PI * 0.5;
      拉筋.rotation.y = ang;
      拉筋.position.y = 0.62 * k;
      this.铁架枢.add(拉筋);
    }

    // 4根修长外撑折脚（贴地 y = 0）
    const 脚角列表 = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI * 0.25];
    脚角列表.forEach((ang, idx) => {
      const 脚枢 = new THREE.Group();
      脚枢.name = `铁架脚_${idx}`;
      脚枢.position.set(Math.cos(ang) * 0.41 * k, 0.67 * k, Math.sin(ang) * 0.41 * k);
      脚枢.rotation.y = -ang;
      this.铁架枢.add(脚枢);

      const 铁腿 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.020 * k, 0.018 * k, 0.71 * k, 8),
        铁架材
      );
      铁腿.position.set(0.105 * k, -0.335 * k, 0);
      铁腿.rotation.z = 0.30;
      铁腿.castShadow = true;
      脚枢.add(铁腿);

      const 胶脚垫 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036 * k, 0.042 * k, 0.04 * k, 12),
        脚垫材
      );
      胶脚垫.position.set(0.21 * k, -0.65 * k, 0);
      胶脚垫.castShadow = true;
      脚枢.add(胶脚垫);

      this.锅架腿组.push({ 枢: 脚枢, 方位角: ang });
    });

    // ---------------------------------------------------------
    // 2. 架在铁架上的精致小自热火锅主体（坐稳于 y = 0.62*k）
    // ---------------------------------------------------------
    this.锅身枢 = new THREE.Group();
    this.锅身枢.name = '火锅主体枢';
    this.锅身枢.position.set(0, 0.62 * k, 0);
    this.锅身枢.scale.setScalar(0.72);
    this.总枢.add(this.锅身枢);

    // 底部发热包光盘 + 环形散热出气槽光效
    const 发热底盘 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42 * k, 0.44 * k, 0.03 * k, 24),
      this.发热光材
    );
    发热底盘.position.y = 0.015 * k;
    this.锅身枢.add(发热底盘);

    const 发热边环 = new THREE.Mesh(
      new THREE.TorusGeometry(0.555 * k, 0.022 * k, 8, 28),
      this.发热光材
    );
    发热边环.rotation.x = Math.PI * 0.5;
    发热边环.position.y = 0.12 * k;
    this.锅身枢.add(发热边环);

    // 外塑料锅身（带内壁回折中空，绝不透底）
    const 外盒点列: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.02 * k),
      new THREE.Vector2(0.53 * k, 0.02 * k),
      new THREE.Vector2(0.58 * k, 0.08 * k),
      new THREE.Vector2(0.62 * k, 0.34 * k),
      new THREE.Vector2(0.71 * k, 0.62 * k),
      new THREE.Vector2(0.77 * k, 0.65 * k),
      new THREE.Vector2(0.77 * k, 0.68 * k),
      new THREE.Vector2(0.69 * k, 0.68 * k),
      new THREE.Vector2(0.64 * k, 0.42 * k),
      new THREE.Vector2(0.56 * k, 0.24 * k),
      new THREE.Vector2(0.0, 0.24 * k),
    ];
    const 外盒 = new THREE.Mesh(new THREE.LatheGeometry(外盒点列, 32), this.外盒材);
    外盒.castShadow = true;
    外盒.receiveShadow = true;
    this.锅身枢.add(外盒);

    // 锅口红边压条 + 两侧防烫红耳柄
    const 口沿红圈 = new THREE.Mesh(
      new THREE.TorusGeometry(0.735 * k, 0.026 * k, 10, 32),
      红饰材
    );
    口沿红圈.rotation.x = Math.PI * 0.5;
    口沿红圈.position.y = 0.675 * k;
    口沿红圈.castShadow = true;
    this.锅身枢.add(口沿红圈);

    for (const sx of [-1, 1]) {
      const 耳柄组 = new THREE.Group();
      耳柄组.position.set(sx * 0.74 * k, 0.59 * k, 0);
      耳柄组.rotation.z = sx * -0.14;
      const 黑托 = new THREE.Mesh(
        new THREE.BoxGeometry(0.14 * k, 0.055 * k, 0.28 * k),
        铁架材
      );
      黑托.castShadow = true;
      耳柄组.add(黑托);
      const 红防烫套 = new THREE.Mesh(
        new THREE.BoxGeometry(0.11 * k, 0.068 * k, 0.22 * k),
        红饰材
      );
      红防烫套.position.x = sx * 0.03 * k;
      耳柄组.add(红防烫套);
      this.锅身枢.add(耳柄组);
    }

    // 铝箔内胆碗（坐入外盒上半部分）
    const 内胆点列: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.26 * k),
      new THREE.Vector2(0.53 * k, 0.26 * k),
      new THREE.Vector2(0.60 * k, 0.44 * k),
      new THREE.Vector2(0.66 * k, 0.65 * k),
      new THREE.Vector2(0.70 * k, 0.665 * k),
    ];
    const 内胆 = new THREE.Mesh(new THREE.LatheGeometry(内胆点列, 28), 内胆材);
    内胆.receiveShadow = true;
    this.锅身枢.add(内胆);

    // ---------------------------------------------------------
    // 3. 滚烫麻辣红油汤底 + 丰富火锅食材 + 动态油泡
    // ---------------------------------------------------------
    this.汤面枢 = new THREE.Group();
    this.汤面枢.name = '红油汤面枢';
    this.汤面枢.position.set(0, 0.54 * k, 0);
    this.锅身枢.add(this.汤面枢);

    const 汤面盘 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.625 * k, 0.61 * k, 0.04 * k, 28),
      this.汤面材
    );
    汤面盘.receiveShadow = true;
    this.汤面枢.add(汤面盘);

    const 莲藕材 = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 });
    const 藕孔材 = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 });
    const 肥牛材 = new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.38 });
    const 丸子材 = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.32 });
    const 辣椒材 = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.26 });
    const 青菜材 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.48 });

    // 两片带孔莲藕
    for (const [idx, ox, oz, rot] of [
      [0, -0.22, -0.14, 0.4],
      [1, 0.24, 0.16, -0.5],
    ] as const) {
      const 组 = new THREE.Group();
      const 片 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.11 * k, 0.025 * k, 16), 莲藕材);
      组.add(片);
      for (let h = 0; h < 6; h++) {
        const a = (h / 6) * Math.PI * 2;
        const 孔 = new THREE.Mesh(new THREE.CylinderGeometry(0.017 * k, 0.017 * k, 0.028 * k, 8), 藕孔材);
        孔.position.set(Math.cos(a) * 0.056 * k, 0.001 * k, Math.sin(a) * 0.056 * k);
        组.add(孔);
      }
      组.position.set(ox * k, 0.018 * k, oz * k);
      组.rotation.set(0.18, rot, -0.12);
      this.汤面枢.add(组);
      this.菜料组.push({ 组, 原X: ox * k, 原Z: oz * k, 原Rot: [0.18, rot, -0.12], 相位: idx * 1.9, 浮重: 1.0 });
    }

    // 三颗弹牙丸子
    for (const [idx, mx, mz] of [
      [0, 0.02, -0.26],
      [1, -0.28, 0.18],
      [2, 0.30, -0.16],
    ] as const) {
      const 组 = new THREE.Group();
      const 丸 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 12, 10), 丸子材);
      组.add(丸);
      组.position.set(mx * k, 0.022 * k, mz * k);
      this.汤面枢.add(组);
      this.菜料组.push({ 组, 原X: mx * k, 原Z: mz * k, 原Rot: [0, 0, 0], 相位: 0.7 + idx * 1.5, 浮重: 1.15 });
    }

    // 肥牛卷与红辣椒与青菜叶
    const 肥牛组 = new THREE.Group();
    const 肥牛卷 = new THREE.Mesh(new THREE.TorusGeometry(0.068 * k, 0.028 * k, 8, 16), 肥牛材);
    肥牛卷.rotation.x = Math.PI * 0.42;
    肥牛组.add(肥牛卷);
    肥牛组.position.set(0.04 * k, 0.024 * k, 0.25 * k);
    this.汤面枢.add(肥牛组);
    this.菜料组.push({ 组: 肥牛组, 原X: 0.04 * k, 原Z: 0.25 * k, 原Rot: [0, 0, 0], 相位: 2.3, 浮重: 1.1 });

    const 辣椒几 = this.创建辣椒几何(k);
    for (const [idx, px, pz, ry] of [
      [0, -0.08, 0.02, 0.8],
      [1, 0.18, -0.04, -1.2],
    ] as const) {
      const 组 = new THREE.Group();
      const 椒 = new THREE.Mesh(辣椒几, 辣椒材);
      组.add(椒);
      组.position.set(px * k, 0.028 * k, pz * k);
      组.rotation.set(0.1, ry, 0.1);
      this.汤面枢.add(组);
      this.菜料组.push({ 组, 原X: px * k, 原Z: pz * k, 原Rot: [0.1, ry, 0.1], 相位: 3.1 + idx * 1.3, 浮重: 1.25 });
    }

    for (const [idx, gx, gz, ry] of [
      [0, -0.34, -0.02, 0.4],
      [1, 0.08, 0.08, 2.2],
    ] as const) {
      const 组 = new THREE.Group();
      const 叶 = new THREE.Mesh(new THREE.SphereGeometry(0.075 * k, 10, 8), 青菜材);
      叶.scale.set(1.25, 0.22, 0.85);
      组.add(叶);
      组.position.set(gx * k, 0.024 * k, gz * k);
      组.rotation.y = ry;
      this.汤面枢.add(组);
      this.菜料组.push({ 组, 原X: gx * k, 原Z: gz * k, 原Rot: [0, ry, 0], 相位: 4.2 + idx * 1.1, 浮重: 0.95 });
    }

    // 10颗沸腾红油泡泡
    const rand = 构造随机(88712);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rand() * 0.4;
      const dist = (0.10 + rand() * 0.40) * k;
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;
      const 基径 = (0.028 + rand() * 0.028) * k;
      const 球 = new THREE.Mesh(new THREE.SphereGeometry(基径, 10, 8), 油泡材);
      球.position.set(px, 0.02 * k, pz);
      this.汤面枢.add(球);
      this.油泡组.push({ 球, 原X: px, 原Z: pz, 相位: rand() * Math.PI * 2, 基径 });
    }

    // ---------------------------------------------------------
    // 4. 带排气孔与红色提手的透明穹顶锅盖（可被沸腾气浪顶起！）
    // ---------------------------------------------------------
    this.锅盖枢 = new THREE.Group();
    this.锅盖枢.name = '锅盖枢';
    this.锅盖枢.position.set(0, 0.685 * k, 0);
    this.锅身枢.add(this.锅盖枢);

    const 盖穹点列: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.25 * k),
      new THREE.Vector2(0.26 * k, 0.24 * k),
      new THREE.Vector2(0.52 * k, 0.19 * k),
      new THREE.Vector2(0.69 * k, 0.09 * k),
      new THREE.Vector2(0.745 * k, 0.0),
    ];
    const 透明盖罩 = new THREE.Mesh(new THREE.LatheGeometry(盖穹点列, 32), 锅盖透明材);
    透明盖罩.castShadow = true;
    this.锅盖枢.add(透明盖罩);

    // 盖沿防漏黑胶圈（轮廓清晰可见）
    const 盖沿圈 = new THREE.Mesh(
      new THREE.TorusGeometry(0.745 * k, 0.024 * k, 10, 32),
      铁架材
    );
    盖沿圈.rotation.x = Math.PI * 0.5;
    盖沿圈.castShadow = true;
    this.锅盖枢.add(盖沿圈);

    // 顶心防烫红色提手
    const 提手座 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065 * k, 0.095 * k, 0.06 * k, 16),
      铁架材
    );
    提手座.position.y = 0.27 * k;
    this.锅盖枢.add(提手座);

    const 红提钮 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115 * k, 0.088 * k, 0.055 * k, 18),
      红饰材
    );
    红提钮.position.y = 0.315 * k;
    红提钮.castShadow = true;
    this.锅盖枢.add(红提钮);

    // 偏置圆形透气孔护圈
    const 气孔圈 = new THREE.Mesh(
      new THREE.TorusGeometry(0.048 * k, 0.014 * k, 8, 16),
      红饰材
    );
    气孔圈.rotation.x = Math.PI * 0.44;
    气孔圈.rotation.z = -0.22;
    气孔圈.position.set(0.28 * k, 0.23 * k, 0.12 * k);
    this.锅盖枢.add(气孔圈);

    const 气孔内 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.040 * k, 0.040 * k, 0.018 * k, 12),
      脚垫材
    );
    气孔内.position.copy(气孔圈.position);
    气孔内.rotation.set(0.06, 0, -0.22);
    this.锅盖枢.add(气孔内);

    // ---------------------------------------------------------
    // 5. 动态蒸汽团（仅实时渲染，自动标记非导出特效）
    // ---------------------------------------------------------
    for (let i = 0; i < 8; i++) {
      const 材 = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.15,
        roughness: 0.95,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const 球 = new THREE.Mesh(new THREE.SphereGeometry(0.095 * k, 10, 8), 材);
      球.userData.非导出特效 = true;
      this.锅身枢.add(球);
      this.蒸汽组.push({ 球, 材, 相位: i / 8, 径偏: (i * 2.17) % (Math.PI * 2) });
    }
  }

  private 更新沸腾与蒸汽(t: number, 煮沸强度: number, k: number, 死亡熄火度: number) {
    // 油泡翻滚节奏
    const 泡速 = 1.8 + 煮沸强度 * 5.2;
    for (const 泡 of this.油泡组) {
      if (死亡熄火度 > 0.7) {
        泡.球.scale.setScalar(0.01);
        continue;
      }
      const p = ((t * 泡速 * 0.35 + 泡.相位) % 1 + 1) % 1;
      const 膨 = Math.sin(p * Math.PI);
      const 尺度 = (0.35 + 1.05 * 膨) * (0.45 + 0.85 * 煮沸强度) * (1 - 死亡熄火度);
      泡.球.position.set(
        泡.原X + Math.sin(t * 4 + 泡.相位) * 0.018 * 煮沸强度 * k,
        (0.015 + p * (0.04 + 0.08 * 煮沸强度)) * k,
        泡.原Z + Math.cos(t * 4 + 泡.相位) * 0.018 * 煮沸强度 * k
      );
      泡.球.scale.setScalar(Math.max(0.01, 尺度));
    }

    // 锅内菜料随汤波上下浮沉跳动
    for (const 料 of this.菜料组) {
      const 跳 =
        死亡熄火度 > 0.5
          ? 0
          : (0.008 + 0.055 * 煮沸强度) * Math.max(0, Math.sin(t * (3.5 + 煮沸强度 * 7.5) + 料.相位)) * 料.浮重;
      料.组.position.set(料.原X, (0.02 + 跳) * k, 料.原Z);
      料.组.rotation.set(
        料.原Rot[0] + Math.sin(t * 4 + 料.相位) * 0.22 * 煮沸强度,
        料.原Rot[1] + Math.cos(t * 3 + 料.相位) * 0.14 * 煮沸强度,
        料.原Rot[2] + Math.cos(t * 4.5 + 料.相位) * 0.20 * 煮沸强度
      );
    }

    // 蒸汽团：平时从排气孔冒小缕，顶盖沸腾时从锅沿四周和气孔齐喷
    for (const 汽 of this.蒸汽组) {
      if (死亡熄火度 > 0.45) {
        汽.球.visible = false;
        continue;
      }
      汽.球.visible = true;
      const 速 = 0.65 + 煮沸强度 * 1.35;
      const u = ((t * 速 + 汽.相位) % 1 + 1) % 1;
      const 爆沿 = 煮沸强度 > 0.55;
      const 起点X = 爆沿 ? Math.cos(汽.径偏) * 0.52 * k : 0.28 * k;
      const 起点Z = 爆沿 ? Math.sin(汽.径偏) * 0.52 * k : 0.12 * k;
      const 起点Y = 爆沿 ? 0.72 * k : 0.92 * k;
      const 散开 = (0.06 + 0.26 * 煮沸强度) * u * k;
      汽.球.position.set(
        起点X + Math.cos(汽.径偏 + t * 2) * 散开,
        起点Y + u * (0.48 + 0.75 * 煮沸强度) * k,
        起点Z + Math.sin(汽.径偏 + t * 2) * 散开
      );
      const 膨大 = (0.45 + 1.35 * u) * (0.55 + 0.95 * 煮沸强度);
      汽.球.scale.setScalar(膨大);
      const 淡出 = Math.sin(u * Math.PI);
      汽.材.opacity = Math.min(0.62, 淡出 * (0.20 + 0.42 * 煮沸强度) * (1 - 死亡熄火度));
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 火 = Number(this.参数.火力强度) || 1.0;

    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是复活 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是眩晕 = this.当前动作 === '眩晕' || this.当前动作 === '失控';
    const 是情绪 = this.当前动作 === '嘲讽' || this.当前动作 === '笑话' || this.当前动作 === '跳舞' || this.当前动作 === '庆祝';
    const 是滞空 = this.当前动作 === '滞空' || !!环境?.是否腾空;

    const 走跑中 =
      !是复活 &&
      !是死亡 &&
      !是特攻 &&
      !是吟唱 &&
      !是攻 &&
      !是眩晕 &&
      !是情绪 &&
      (Math.abs(惯.有效速度) > 0.6 ||
        this.当前动作 === '行走' ||
        this.当前动作 === '倒车' ||
        this.当前动作 === '左拐' ||
        this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' ||
        this.当前动作 === '中加速' ||
        this.当前动作 === '大加速');

    if (走跑中) {
      const 步频 = (this.当前动作 === '大加速' ? 14 : 9.5) * (惯.有效速度 < 0 ? -1 : 1);
      this.步态相 += dt * 步频;
    }

    let 总Y = 是滞空 ? (环境?.飞行高度 ?? 0.85) * 0.45 * k + Math.sin(t * 4.5) * 0.07 * k : 0;
    let 总X = 0;
    let 总Z = 0;
    let 总旋X = 0;
    let 总旋Y = 0;
    let 总旋Z = 0;
    let 总ScaleX = 1;
    let 总ScaleY = 1;
    let 总ScaleZ = 1;

    let 锅身Y = 0.62 * k;
    let 锅身RX = 0;
    let 锅身RZ = 0;
    const 锅体基缩 = 0.72;
    let 锅身ScaleX = 锅体基缩;
    let 锅身ScaleY = 锅体基缩;
    let 锅身ScaleZ = 锅体基缩;

    let 目标盖Y = 0;
    let 目标盖RX = 0;
    let 目标盖RZ = 0;
    let 盖X = 0;
    let 盖Z = 0;

    let 汤面Y = 0.54 * k;
    let 目标煮沸 = 0.25 * 火;
    let 目标冷却 = 0;

    const 腿外张 = [0, 0, 0, 0];
    const 腿抬起 = [0, 0, 0, 0];

    // ---------------------------------------------------------
    // 1. 召唤动画（映射：复活）
    // ---------------------------------------------------------
    if (是复活) {
      let p: number;
      if (环境?.复位进度 !== undefined) {
        p = Math.max(0, Math.min(1, 环境.复位进度));
      } else {
        const 周期 = 2.4;
        const u = (t % 周期) / 周期;
        if (u < 0.72) p = u / 0.72;
        else if (u < 0.90) p = 1.0;
        else p = Math.max(0, 1 - (u - 0.90) / 0.10);
      }

      // 阶段A：铁架从地面展开撑起（0..0.38）
      const 架展 = 平滑阶跃(0.02, 0.36, p);
      const 架砸弹 = p > 0.32 ? Math.sin((p - 0.32) * 18) * Math.exp(-(p - 0.32) * 8) * 0.06 : 0;
      总ScaleX = 0.25 + 0.75 * 架展 + 架砸弹;
      总ScaleZ = 0.25 + 0.75 * 架展 + 架砸弹;
      总ScaleY = 0.15 + 0.85 * 架展 - 架砸弹 * 1.2;
      for (let i = 0; i < 4; i++) {
        腿外张[i] = (1 - 架展) * -0.95; // 从收拢状态啪一下展开撑地
      }

      // 阶段B：火锅本体凌空落稳到高脚铁架上（0.24..0.64）
      const 锅落 = 平滑阶跃(0.24, 0.62, p);
      const 抛高 = (1 - 锅落) * 0.95 * k;
      const 砸扁 = p > 0.58 ? Math.sin((p - 0.58) * 20) * Math.exp(-(p - 0.58) * 7.5) * 0.14 : 0;
      锅身Y = 0.62 * k + 抛高;
      锅身ScaleX = 锅体基缩 * (0.35 + 0.65 * 锅落 + 砸扁);
      锅身ScaleY = 锅体基缩 * (0.35 + 0.65 * 锅落 - 砸扁 * 1.1);
      锅身ScaleZ = 锅体基缩 * (0.35 + 0.65 * 锅落 + 砸扁);

      // 阶段C：锅盖啪嗒扣合上顶跳回弹 + 发热包点亮（0.52..0.92）
      const 盖落 = 平滑阶跃(0.52, 0.84, p);
      const 盖余弹 = p > 0.80 ? Math.abs(Math.sin((p - 0.80) * 24)) * Math.exp(-(p - 0.80) * 6.5) * 0.18 * k : 0;
      目标盖Y = (1 - 盖落) * 0.65 * k + 盖余弹;
      目标盖RZ = (1 - 盖落) * 0.25;
      目标煮沸 = 平滑阶跃(0.55, 1.0, p) * 0.65 * 火;
    }
    // ---------------------------------------------------------
    // 2. 死亡动画（映射：死亡）
    // ---------------------------------------------------------
    else if (是死亡) {
      目标冷却 = 1;
      const 颤 = Math.max(0, 1 - t / 0.24);
      const 塌 = 平滑阶跃(0.18, 0.86, t);
      const 盖飞 = 平滑阶跃(0.14, 0.78, t);

      目标煮沸 = 0.45 * 颤;
      总X = Math.sin(t * 48) * 0.03 * 颤 * k;

      // 铁架四腿大劈叉垮塌贴地
      for (let i = 0; i < 4; i++) {
        腿外张[i] = 0.85 * 塌;
      }
      总Y = -0.27 * 塌 * k;
      锅身Y = (0.62 - 0.06 * 塌) * k;
      锅身RX = 0.18 * 塌;
      锅身RZ = -0.14 * 塌;

      // 锅盖被余压顶歪甩落到锅旁地面，底沿贴地不穿底
      目标盖Y = (0.42 * Math.sin(盖飞 * Math.PI) - 0.52 * 盖飞) * k;
      盖X = 0.96 * 盖飞 * k;
      盖Z = 0.24 * 盖飞 * k;
      目标盖RX = 0.08 * 盖飞;
      目标盖RZ = -0.12 * 盖飞;
    }
    // ---------------------------------------------------------
    // 3. 沸腾把锅盖顶起来的特殊动作（映射：特殊攻击）
    // ---------------------------------------------------------
    else if (是特攻) {
      const 周期 = 1.45;
      const u = (t % 周期) / 周期;

      if (u < 0.26) {
        // 蓄压狂沸：底座发热飙红，锅体高频抖动，锅盖在锅沿上哒哒预震
        const q = u / 0.26;
        目标煮沸 = (0.55 + 0.55 * q) * 火;
        const 哒 = Math.abs(Math.sin(t * 46)) * q;
        锅身Y = (0.62 + Math.sin(t * 58) * 0.012 * q) * k;
        锅身RX = Math.sin(t * 42) * 0.04 * q;
        锅身RZ = Math.cos(t * 46) * 0.04 * q;
        目标盖Y = 哒 * 0.12 * k;
        目标盖RZ = Math.sin(t * 36) * 0.18 * q;
        汤面Y = (0.54 + 0.04 * q) * k;
      } else if (u < 0.72) {
        // 高潮爆顶：沸水冲起把锅盖高高顶飞悬晃在蒸汽柱上！
        const b = (u - 0.26) / 0.46;
        const 顶弧 = Math.sin(b * Math.PI);
        const 悬抖 = Math.sin(t * 26) * 0.08 * 顶弧;
        目标煮沸 = (1.15 + 0.25 * 顶弧) * 火;

        // 铁架与锅体随沸浪欢快蹦震
        const 蹦 = Math.abs(Math.sin(b * Math.PI * 3)) * 0.055 * k;
        总Y += 蹦;
        锅身ScaleX = 锅体基缩 * (1 + 0.06 * 顶弧);
        锅身ScaleY = 锅体基缩 * (1 - 0.05 * 顶弧 + 0.04 * Math.sin(t * 32));
        锅身ScaleZ = 锅体基缩 * (1 + 0.06 * 顶弧);
        锅身RX = Math.sin(t * 22) * 0.07;
        锅身RZ = Math.cos(t * 25) * 0.07;

        // 汤面膨胀涌高
        汤面Y = (0.54 + 0.085 * 顶弧 + Math.sin(t * 32) * 0.015) * k;

        // 锅盖被强力顶起并伴随倾歪摇摆
        目标盖Y = (0.18 + 0.68 * 顶弧 + 悬抖) * k;
        目标盖RX = Math.sin(t * 17) * 0.34 * 顶弧;
        目标盖RZ = Math.cos(t * 19) * 0.38 * 顶弧;
        盖X = Math.sin(t * 15) * 0.07 * 顶弧 * k;
        盖Z = Math.cos(t * 14) * 0.06 * 顶弧 * k;
      } else {
        // 回落磕边：锅盖啪哒跌回锅口，左右磕两下回稳
        const r = (u - 0.72) / 0.28;
        目标煮沸 = (0.95 - 0.55 * r) * 火;
        const 余震 = Math.abs(Math.sin(r * Math.PI * 2.5)) * (1 - r);
        目标盖Y = 余震 * 0.14 * k;
        目标盖RZ = Math.sin(r * Math.PI * 3) * 0.24 * (1 - r);
        锅身ScaleX = 锅体基缩 * (1 + 0.06 * Math.sin(r * Math.PI) * (1 - r));
        锅身ScaleY = 锅体基缩 * (1 - 0.07 * Math.sin(r * Math.PI) * (1 - r));
        锅身ScaleZ = 锅体基缩 * (1 + 0.06 * Math.sin(r * Math.PI) * (1 - r));
        汤面Y = (0.54 + 0.03 * (1 - r)) * k;
      }
    }
    // ---------------------------------------------------------
    // 4. 其他状态：待机微沸 / 走跑迈步 / 吟唱 / 攻击 / 眩晕 / 情绪
    // ---------------------------------------------------------
    else {
      if (是吟唱) {
        // 吟唱：持续高压冒汽，盖子不断哒哒微掀
        目标煮沸 = 0.85 * 火;
        目标盖Y = Math.abs(Math.sin(t * 28)) * 0.13 * k;
        目标盖RZ = Math.sin(t * 21) * 0.14;
        锅身RX = Math.sin(t * 18) * 0.03;
      } else if (是攻) {
        const 周期 = 0.72;
        const u = (t % 周期) / 周期;
        const 冲 = u < 0.35 ? Math.sin((u / 0.35) * Math.PI) : 0;
        const 侧 = this.当前动作 === '左攻击' ? 1 : this.当前动作 === '右攻击' ? -1 : 0;
        目标煮沸 = (0.5 + 0.65 * 冲) * 火;
        总Z = 0.24 * 冲 * k;
        锅身RX = 0.26 * 冲;
        锅身RZ = -侧 * 0.24 * 冲;
        目标盖Y = 0.32 * 冲 * k;
        目标盖RX = -0.45 * 冲;
      } else if (是眩晕) {
        目标煮沸 = 0.4 * 火;
        总旋Z = Math.sin(t * 8.5) * 0.18;
        总旋X = Math.cos(t * 7.2) * 0.14;
        目标盖Y = Math.abs(Math.sin(t * 12)) * 0.12 * k;
        目标盖RZ = Math.sin(t * 14) * 0.32;
      } else if (是情绪) {
        目标煮沸 = 0.65 * 火;
        const 跳 = Math.abs(Math.sin(t * 6.5));
        总Y += 跳 * 0.14 * k;
        总旋Y = this.当前动作 === '跳舞' ? Math.sin(t * 3.8) * 0.45 : 0;
        目标盖Y = 跳 * 0.18 * k;
        目标盖RZ = Math.sin(t * 6.5) * 0.22;
      } else if (走跑中) {
        // 四条铁腿交替迈步奔跑！
        目标煮沸 = 0.55 * 火;
        for (let i = 0; i < 4; i++) {
          const 步相 = this.步态相 + (i % 2 === 0 ? 0 : Math.PI);
          腿抬起[i] = Math.sin(步相) * 0.38;
          腿外张[i] = Math.max(0, Math.sin(步相)) * 0.16;
        }
        总Y += Math.abs(Math.sin(this.步态相)) * 0.08 * k;
        总旋Z = Math.sin(this.步态相) * 0.07 - 惯.离心甩 * 0.12;
        总旋X = 惯.纵拉 * 0.15;
        目标盖Y = Math.abs(Math.sin(this.步态相)) * 0.09 * k;
        目标盖RZ = Math.sin(this.步态相) * 0.12;
      } else {
        // 待机：小火咕嘟，每隔一小段会有微弱气顶微掀
        目标煮沸 = 0.32 * 火;
        const 脉冲 = Math.max(0, Math.sin(t * 2.2));
        const 微顶 = Math.pow(脉冲, 6) * Math.abs(Math.sin(t * 34)) * 0.05 * k;
        目标盖Y = 微顶;
        目标盖RZ = Math.pow(脉冲, 6) * Math.sin(t * 24) * 0.07;
        锅身ScaleY = 锅体基缩 * (1 + Math.sin(t * 3.6) * 0.014);
      }
    }

    // ---------------------------------------------------------
    // 5. 重创受击叠加（外力撞击铁架歪斜 + 锅盖震飞磕回）
    // ---------------------------------------------------------
    if (重创.激活) {
      const 推 = 重创.推向;
      总旋Z += -推 * 0.26 * 重创.包络;
      锅身ScaleX += 锅体基缩 * 0.14 * 重创.扁压;
      锅身ScaleY -= 锅体基缩 * 0.16 * 重创.扁压;
      锅身ScaleZ += 锅体基缩 * 0.14 * 重创.扁压;
      目标盖Y += 0.38 * 重创.包络 * k;
      目标盖RZ += -推 * 0.52 * 重创.包络 + 0.32 * 重创.震波;
    }

    // 平滑状态与弹簧驱动
    this.煮沸平滑 = 平滑阻尼(this.煮沸平滑, 目标煮沸, 8.5, dt);
    this.冷却度 = 平滑阻尼(this.冷却度, 目标冷却, 是死亡 ? 3.8 : 9.0, dt);

    let 盖Y = 是复活 || 是死亡 ? 目标盖Y : this.盖弹跳簧.步进(目标盖Y, dt, 1.5);
    if (!是复活 && !是死亡 && 盖Y < 0) {
      this.盖弹跳簧.位置 = -盖Y * 0.42;
      this.盖弹跳簧.速度 = Math.abs(this.盖弹跳簧.速度) * 0.42;
      盖Y = this.盖弹跳簧.位置;
    }
    const 盖RZ = 是复活 || 是死亡 ? 目标盖RZ : this.盖倾弹簧.步进(目标盖RZ, dt, 1.5);

    // 发热包发光 & 汤面鲜凉色过渡
    if (this.发热光材) {
      const 脉动 = 0.85 + 0.15 * Math.sin(t * 16);
      this.发热光材.emissiveIntensity = (0.45 + 1.85 * this.煮沸平滑) * (1 - this.冷却度) * 脉动;
    }
    if (this.汤面材) {
      this.汤面材.color.copy(this.鲜汤色).lerp(this.凉汤色, this.冷却度);
      this.汤面材.emissive.copy(this.鲜汤光).lerp(this.熄汤光, this.冷却度);
      this.汤面材.emissiveIntensity = (0.22 + 0.35 * this.煮沸平滑) * (1 - this.冷却度);
    }

    this.更新沸腾与蒸汽(t, this.煮沸平滑, k, this.冷却度);

    // 应用层级姿态
    this.总枢.position.set(总X, 总Y, 总Z);
    this.总枢.rotation.set(总旋X, 总旋Y, 总旋Z);
    this.总枢.scale.set(
      Math.max(0.05, 总ScaleX),
      Math.max(0.05, 总ScaleY),
      Math.max(0.05, 总ScaleZ)
    );

    for (let i = 0; i < this.锅架腿组.length; i++) {
      const 腿 = this.锅架腿组[i];
      腿.枢.rotation.set(0, -腿.方位角 + 腿抬起[i] * 0.35, 腿外张[i]);
    }

    this.锅身枢.position.set(0, 锅身Y, 0);
    this.锅身枢.rotation.set(锅身RX, 0, 锅身RZ);
    this.锅身枢.scale.set(
      Math.max(0.05, 锅身ScaleX),
      Math.max(0.05, 锅身ScaleY),
      Math.max(0.05, 锅身ScaleZ)
    );

    this.汤面枢.position.y = 汤面Y;

    this.锅盖枢.position.set(盖X, 0.685 * k + Math.max(-0.74 * k, 盖Y), 盖Z);
    this.锅盖枢.rotation.set(目标盖RX, 0, 盖RZ);
  }
}
