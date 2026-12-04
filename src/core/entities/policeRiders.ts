import * as THREE from 'three';
import {
  获取车牌贴花纹理,
} from '../entityShared.ts';
import {
  电驴规格,
  电驴骑手模型,
} from './riderBase.ts';
import {
  创建圆角方体几何,
  创建弯管几何,
} from './jungleSculptHelpers.ts';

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
  private 腹基准X = 1.06;
  private 腹基准Y = 0.86;
  private 腹基准Z = 1.04;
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

  protected 获取体型特征() {
    return {
      基础尺度: 1.24,
      胸宽倍: 1.08,
      肩宽倍: 1.08,
      肩高Y: 0.44,
      腹宽倍: 1.18,
      腹凸倍: 1.16,
      臂粗倍: 1.08,
      腿粗倍: 1.08,
      头宽倍: 1.16,
      嘴兜长: 1.0,
    };
  }

  protected 获取电驴规格(): 电驴规格 {
    const 配色 = this.获取警官配色();
    const 体 = this.获取体型特征();
    return {
      // 比袋鼠单王大一号的警用重装小电驴
      基础尺度: 体.基础尺度,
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

    // 警用重装小电驴流线型底盘 + 电池舱 + 胶垫 + 防撞保险护杠（去除积木方壳）
    const 宽底盘 = new THREE.Mesh(创建圆角方体几何(0.52 * k, 0.13 * k, 1.04 * k, 0.048 * k), 材库.哑黑材);
    宽底盘.position.set(0, 0.29 * k, 0.12 * k);
    宽底盘.castShadow = true;
    this.车身骨架组.add(宽底盘);

    const 电池腹箱 = new THREE.Mesh(创建圆角方体几何(0.42 * k, 0.14 * k, 0.64 * k, 0.042 * k), 材库.轮胎材);
    电池腹箱.position.set(0, 0.20 * k, 0.08 * k);
    this.车身骨架组.add(电池腹箱);

    for (let i = -2; i <= 2; i++) {
      const 踩踏纹 = new THREE.Mesh(创建圆角方体几何(0.42 * k, 0.018 * k, 0.032 * k, 0.008 * k), 材库.轮胎材);
      踩踏纹.position.set(0, 0.358 * k, (0.20 + i * 0.11) * k);
      this.车身骨架组.add(踩踏纹);
    }

    const 后白车壳 = new THREE.Mesh(创建圆角方体几何(0.48 * k, 0.42 * k, 0.82 * k, 0.11 * k), 警白材);
    后白车壳.position.set(0, 0.54 * k, -0.34 * k);
    后白车壳.castShadow = true;
    this.车身骨架组.add(后白车壳);

    // 侧面警蓝反光条纹 + 后银色防撞护杠
    for (const sx of [-1, 1]) {
      const 蓝条 = new THREE.Mesh(创建圆角方体几何(0.032 * k, 0.11 * k, 0.70 * k, 0.012 * k), 警蓝材);
      蓝条.position.set(sx * 0.238 * k, 0.56 * k, -0.34 * k);
      this.车身骨架组.add(蓝条);

      const 黄警示条 = new THREE.Mesh(创建圆角方体几何(0.034 * k, 0.040 * k, 0.62 * k, 0.010 * k), 反光黄材);
      黄警示条.position.set(sx * 0.240 * k, 0.47 * k, -0.34 * k);
      this.车身骨架组.add(黄警示条);

      const 侧护杠 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.018 * k, 0.56 * k, 8), 材库.亮银材);
      侧护杠.rotation.x = Math.PI / 2;
      侧护杠.position.set(sx * 0.41 * k, 0.44 * k, -0.58 * k);
      this.车身骨架组.add(侧护杠);
    }

    const 警用厚坐垫 = new THREE.Mesh(创建圆角方体几何(0.42 * k, 0.14 * k, 0.60 * k, 0.060 * k), 材库.轮胎材);
    警用厚坐垫.position.set(0, 0.77 * k, -0.22 * k);
    警用厚坐垫.castShadow = true;
    this.车身骨架组.add(警用厚坐垫);

    const 后挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * k, 0.32 * k, 0.20 * k, 12, 1, false, -0.4, 2.2), 材库.哑黑材);
    后挡泥板.rotation.z = Math.PI / 2;
    后挡泥板.position.set(0, 0.29 * k, 规.后轴Z * k);
    this.车身骨架组.add(后挡泥板);

    const 蓝牌照 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.11 * k, 0.022 * k, 0.008 * k), 蓝车牌材);
    蓝牌照.position.set(0, 0.41 * k, -0.98 * k);
    蓝牌照.rotation.x = 0.22;
    this.车身骨架组.add(蓝牌照);

    const 尾红刹车灯 = new THREE.Mesh(创建圆角方体几何(0.22 * k, 0.08 * k, 0.06 * k, 0.022 * k), 尾灯红材);
    尾红刹车灯.position.set(0, 0.54 * k, -0.78 * k);
    this.车身骨架组.add(尾红刹车灯);

    // 两侧流线圆角警用边箱（银扣锁 + 蓝顶盖 + 侧向警示灯）+ 后尾箱（镀铬管状行李架）
    for (const sx of [-1, 1]) {
      const 边箱 = new THREE.Mesh(创建圆角方体几何(0.17 * k, 0.31 * k, 0.49 * k, 0.055 * k), 警白材);
      边箱.position.set(sx * 0.31 * k, 0.52 * k, -0.64 * k);
      边箱.castShadow = true;
      const 边箱盖蓝 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.085 * k, 0.50 * k, 0.034 * k), 警蓝材);
      边箱盖蓝.position.set(sx * 0.31 * k, 0.65 * k, -0.64 * k);
      const 银锁扣 = new THREE.Mesh(创建圆角方体几何(0.032 * k, 0.06 * k, 0.08 * k, 0.010 * k), 材库.亮银材);
      银锁扣.position.set(sx * 0.395 * k, 0.58 * k, -0.64 * k);
      const 边箱闪灯 = new THREE.Mesh(
        创建圆角方体几何(0.065 * k, 0.068 * k, 0.042 * k, 0.015 * k),
        sx > 0 ? this.红警灯头材 : this.蓝警灯头材
      );
      边箱闪灯.position.set(sx * 0.31 * k, 0.55 * k, -0.89 * k);
      this.车身骨架组.add(边箱, 边箱盖蓝, 银锁扣, 边箱闪灯);
    }

    const 警用尾箱 = new THREE.Mesh(创建圆角方体几何(0.49 * k, 0.39 * k, 0.44 * k, 0.075 * k), 警箱贴花材);
    警用尾箱.position.set(0, 0.96 * k, -0.74 * k);
    警用尾箱.castShadow = true;
    this.车身骨架组.add(警用尾箱);

    const 尾箱银护栏 = new THREE.Mesh(new THREE.TorusGeometry(0.22 * k, 0.014 * k, 8, 20), 材库.亮银材);
    尾箱银护栏.rotation.x = Math.PI / 2;
    尾箱银护栏.scale.set(1.08, 0.90, 1.0);
    尾箱银护栏.position.set(0, 1.165 * k, -0.74 * k);
    this.车身骨架组.add(尾箱银护栏);

    // 高耸尾部警灯立杆 + 大喇叭警笛 + 多模组红白蓝旋转爆闪灯阵
    const 警灯立杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.032 * k, 0.58 * k, 10), 材库.亮银材);
    警灯立杆.position.set(0, 1.32 * k, -0.84 * k);
    this.车身骨架组.add(警灯立杆);

    const 警笛喇叭 = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * k, 0.040 * k, 0.16 * k, 10), 材库.哑黑材);
    警笛喇叭.rotation.x = Math.PI / 2;
    警笛喇叭.position.set(0, 1.36 * k, -0.76 * k);
    this.车身骨架组.add(警笛喇叭);

    const 灯座横梁 = new THREE.Mesh(创建圆角方体几何(0.49 * k, 0.058 * k, 0.125 * k, 0.022 * k), 材库.哑黑材);
    灯座横梁.position.set(0, 1.58 * k, -0.84 * k);
    this.车身骨架组.add(灯座横梁);

    const 中白闪条 = new THREE.Mesh(创建圆角方体几何(0.115 * k, 0.095 * k, 0.105 * k, 0.025 * k), this.白爆闪材);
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
    this.红灯旋转芯.add(new THREE.Mesh(创建圆角方体几何(0.08 * k, 0.11 * k, 0.025 * k, 0.008 * k), 材库.亮银材));
    this.车身骨架组.add(this.红灯旋转芯);

    this.蓝灯旋转芯 = new THREE.Group();
    this.蓝灯旋转芯.position.copy(右蓝柱灯.position);
    this.蓝灯旋转芯.add(new THREE.Mesh(创建圆角方体几何(0.08 * k, 0.11 * k, 0.025 * k, 0.008 * k), 材库.亮银材));
    this.车身骨架组.add(this.蓝灯旋转芯);

    this.红光晕球 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 12, 10), 红晕材);
    this.红光晕球.position.copy(左红柱灯.position);
    this.标记非导出特效(this.红光晕球);
    this.车身骨架组.add(this.红光晕球);

    this.蓝光晕球 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * k, 12, 10), 蓝晕材);
    this.蓝光晕球.position.copy(右蓝柱灯.position);
    this.标记非导出特效(this.蓝光晕球);
    this.车身骨架组.add(this.蓝光晕球);

    // 双出镀铬排气管 + 打孔防烫银罩 + 尾气挂点
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 管 = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * k, 0.058 * k, 0.48 * k, 10), 材库.亮银材);
      管.rotation.x = Math.PI / 2 - 0.10;
      管.position.set(sx * 0.25 * k, 0.30 * k, -0.78 * k);
      this.车身骨架组.add(管);
      const 防烫罩 = new THREE.Mesh(创建圆角方体几何(0.026 * k, 0.075 * k, 0.28 * k, 0.010 * k), 材库.哑黑材);
      防烫罩.position.set(sx * 0.305 * k, 0.31 * k, -0.77 * k);
      防烫罩.rotation.x = -0.10;
      this.车身骨架组.add(防烫罩);
      const 挂 = new THREE.Object3D();
      挂.position.set(sx * 0.25 * k, 0.33 * k, -1.06 * k);
      this.车身骨架组.add(挂);
      this.尾气挂点组.push(挂);
    }

    // 车头：前镀铬粗防撞护杠 + 双辅射灯 + 弧面警用大包围护腿板 + 弧形高挡风玻璃 + 圆形警灯
    const 前挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.30 * k, 0.18 * k, 12, 1, false, -0.6, 2.2), 警白材);
    前挡泥板.rotation.z = Math.PI / 2;
    this.前叉减震组.add(前挡泥板);

    const 车头大包围 = new THREE.Mesh(创建圆角方体几何(0.48 * k, 0.54 * k, 0.30 * k, 0.095 * k), 警白材);
    车头大包围.position.set(0, 0.56 * k, 0.09 * k);
    车头大包围.castShadow = true;
    this.车头转向枢.add(车头大包围);

    const 车头蓝条 = new THREE.Mesh(创建圆角方体几何(0.49 * k, 0.12 * k, 0.31 * k, 0.045 * k), 警蓝材);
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

    const 透明挡风 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * k, 0.30 * k, 0.36 * k, 16, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
      挡风玻材
    );
    透明挡风.position.set(0, 0.94 * k, -0.09 * k);
    透明挡风.rotation.x = -0.28;
    this.车头转向枢.add(透明挡风);

    const 风挡黑框顶 = new THREE.Mesh(
      new THREE.TorusGeometry(0.285 * k, 0.015 * k, 8, 16, Math.PI * 0.56),
      材库.哑黑材
    );
    风挡黑框顶.rotation.x = Math.PI / 2 - 0.28;
    风挡黑框顶.rotation.z = -Math.PI * 0.28;
    风挡黑框顶.position.set(0, 1.11 * k, -0.14 * k);
    this.车头转向枢.add(风挡黑框顶);

    for (const sx of [-1, 1]) {
      const 前大灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.06 * k, 12), 大灯白材);
      前大灯.rotation.x = Math.PI / 2;
      前大灯.position.set(sx * 0.11 * k, 0.64 * k, 0.23 * k);
      this.车头转向枢.add(前大灯);

      const 护腿翼板 = new THREE.Mesh(创建圆角方体几何(0.068 * k, 0.44 * k, 0.19 * k, 0.028 * k), 警白材);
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

    const 电台话筒 = new THREE.Mesh(创建圆角方体几何(0.058 * k, 0.098 * k, 0.038 * k, 0.015 * k), 材库.哑黑材);
    电台话筒.position.set(0.11 * k, 0.68 * k, -0.05 * k);
    电台话筒.rotation.x = -0.3;
    this.车头转向枢.add(电台话筒);

    const 车头左红灯 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 12, 10), this.红警灯头材);
    车头左红灯.scale.set(1.0, 0.85, 0.9);
    车头左红灯.position.set(0.24 * k, 0.72 * k, 0.12 * k);
    this.车头转向枢.add(车头左红灯);

    const 车头右蓝灯 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 12, 10), this.蓝警灯头材);
    车头右蓝灯.scale.set(1.0, 0.85, 0.9);
    车头右蓝灯.position.set(-0.24 * k, 0.72 * k, 0.12 * k);
    this.车头转向枢.add(车头右蓝灯);

    // 体型差异化一体塑形警官（狗熊肩宽健壮 vs 熊猫圆润微胖，肩/肘/胯深嵌无分离、零积木方片）
    const 体 = this.获取体型特征();
    this.左肩枢.position.set(0.215 * 体.肩宽倍 * k, 体.肩高Y * k, 0.015 * k);
    this.右肩枢.position.set(-0.215 * 体.肩宽倍 * k, 体.肩高Y * k, 0.015 * k);
    this.左大腿枢.position.set(0.155 * 体.腿粗倍 * k, -0.01 * k, 0.04 * k);
    this.右大腿枢.position.set(-0.155 * 体.腿粗倍 * k, -0.01 * k, 0.04 * k);

    const 臀 = new THREE.Mesh(new THREE.SphereGeometry(0.245 * k, 16, 12), 肢体毛材);
    臀.scale.set(1.16 * 体.腹宽倍, 0.88, 1.05);
    this.骑手根组.add(臀);

    const 圆尾 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 10, 8), 肢体毛材);
    圆尾.position.set(0, 0.06 * k, -0.24 * k);
    this.骑手根组.add(圆尾);

    // 一体化旋转塑形警服躯干（顺滑过渡肩胸腹腰，无胶囊硬接缝）
    const 警服胸轮廓 = [
      new THREE.Vector2(0, -0.02 * k),
      new THREE.Vector2(0.23 * 体.腹宽倍 * k, 0.03 * k),
      new THREE.Vector2(0.245 * 体.腹宽倍 * k, 0.17 * k),
      new THREE.Vector2(0.255 * 体.胸宽倍 * k, 0.34 * k),
      new THREE.Vector2(0.235 * 体.肩宽倍 * k, 0.45 * k),
      new THREE.Vector2(0.145 * k, 0.51 * k),
      new THREE.Vector2(0, 0.52 * k),
    ];
    const 警服胸 = new THREE.Mesh(new THREE.LatheGeometry(警服胸轮廓, 24), 警蓝材);
    警服胸.scale.set(1.02, 1.0, 0.94);
    警服胸.castShadow = true;
    this.上身枢.add(警服胸);

    // 熊猫微胖圆肚 vs 狗熊健壮胸腹
    this.腹基准X = 1.04 * 体.腹宽倍;
    this.腹基准Y = 0.88;
    this.腹基准Z = 1.02 * 体.腹凸倍;
    this.大啤酒肚 = new THREE.Mesh(new THREE.SphereGeometry(0.205 * k, 16, 14), 警蓝材);
    this.大啤酒肚.scale.set(this.腹基准X, this.腹基准Y, this.腹基准Z);
    this.大啤酒肚.position.set(0, 0.19 * k, 0.085 * k);
    this.上身枢.add(this.大啤酒肚);

    // 厚实领口环（紧密衔接大头与胸肩，转头无空隙）
    const 白衬领 = new THREE.Mesh(new THREE.CylinderGeometry(0.135 * k, 0.165 * k, 0.095 * k, 16), 警白材);
    白衬领.position.set(0, 0.51 * k, 0.01 * k);
    this.上身枢.add(白衬领);
    const 颈毛座 = new THREE.Mesh(new THREE.SphereGeometry(0.145 * k, 14, 12), 体毛材);
    颈毛座.scale.set(1.06, 0.65, 1.0);
    颈毛座.position.set(0, 0.545 * k, 0.01 * k);
    this.上身枢.add(颈毛座);

    // 贴身弯管反光斜挎背带（告别方片插片）
    const 荧光肩斜带 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.15 * 体.肩宽倍 * k, 0.45 * k, 0.14 * k),
          new THREE.Vector3(0, 0.29 * k, 0.245 * 体.腹凸倍 * k),
          new THREE.Vector3(0.20 * 体.腹宽倍 * k, 0.14 * k, 0.14 * k),
        ],
        0.022 * k,
        0.022 * k,
        14,
        8
      ),
      反光黄材
    );
    this.上身枢.add(荧光肩斜带);

    const 荧光腰带纹 = new THREE.Mesh(
      new THREE.TorusGeometry(0.238 * 体.腹宽倍 * k, 0.018 * k, 8, 24),
      反光黄材
    );
    荧光腰带纹.rotation.x = Math.PI / 2;
    荧光腰带纹.scale.set(1.02, 0.96 * 体.腹凸倍, 1.0);
    荧光腰带纹.position.set(0, 0.15 * k, 0.02 * k);
    this.上身枢.add(荧光腰带纹);

    for (const sx of [-1, 1]) {
      const 肩章片 = new THREE.Mesh(创建圆角方体几何(0.11 * k, 0.032 * k, 0.068 * k, 0.014 * k), 警蓝材);
      肩章片.position.set(sx * 0.175 * 体.肩宽倍 * k, 0.465 * k, 0);
      肩章片.rotation.z = -sx * 0.24;
      this.上身枢.add(肩章片);

      const 肩章金星 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.018 * k, 0.016 * k, 5), 金星材);
      肩章金星.position.set(sx * 0.185 * 体.肩宽倍 * k, 0.484 * k, 0);
      this.上身枢.add(肩章金星);
    }

    const 肩上对讲机 = new THREE.Mesh(创建圆角方体几何(0.058 * k, 0.105 * k, 0.048 * k, 0.016 * k), 材库.哑黑材);
    肩上对讲机.position.set(0.20 * 体.肩宽倍 * k, 0.40 * k, 0.14 * k);
    this.上身枢.add(肩上对讲机);
    const 对讲天线 = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * k, 0.007 * k, 0.16 * k, 6), 材库.哑黑材);
    对讲天线.position.set(0.015 * k, 0.12 * k, 0);
    肩上对讲机.add(对讲天线);

    const 黑腰带 = new THREE.Mesh(new THREE.TorusGeometry(0.236 * 体.腹宽倍 * k, 0.030 * k, 10, 24), 材库.哑黑材);
    黑腰带.rotation.x = Math.PI / 2;
    黑腰带.scale.set(1.02, 0.98 * 体.腹凸倍, 1.0);
    黑腰带.position.set(0, 0.10 * k, 0.02 * k);
    this.上身枢.add(黑腰带);

    const 金警扣 = new THREE.Mesh(创建圆角方体几何(0.105 * k, 0.075 * k, 0.046 * k, 0.018 * k), 金星材);
    金警扣.position.set(0, 0.10 * k, (0.245 * 体.腹凸倍 + 0.02) * k);
    this.上身枢.add(金警扣);

    const 手铐包 = new THREE.Mesh(创建圆角方体几何(0.095 * k, 0.088 * k, 0.062 * k, 0.022 * k), 材库.轮胎材);
    手铐包.position.set(-0.235 * 体.腹宽倍 * k, 0.10 * k, 0.08 * k);
    this.上身枢.add(手铐包);

    const 胸警章 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.038 * k, 0.03 * k, 6), 金星材);
    胸警章.rotation.x = Math.PI / 2;
    胸警章.position.set(0.12 * 体.胸宽倍 * k, 0.34 * k, 0.22 * k);
    this.上身枢.add(胸警章);

    // 圆胖/健壮大动物头 + 弧形弯管浓眉 + 豆豆眼 + 斜叼亮银警哨 + 腮红 + 弧檐白蓝警盔
    const 大头 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 18, 16), 体毛材);
    大头.scale.set(体.头宽倍, 0.94, 1.02);
    大头.position.set(0, 0.17 * k, 0);
    大头.castShadow = true;
    this.头部枢.add(大头);

    const 嘴兜 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * k, 12, 10), 嘴兜材);
    嘴兜.scale.set(1.26, 0.86, 0.94 * 体.嘴兜长);
    嘴兜.position.set(0, 0.115 * k, 0.182 * 体.嘴兜长 * k);
    this.头部枢.add(嘴兜);

    const 黑鼻 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * k, 10, 8), 黑鼻材);
    黑鼻.scale.set(1.28, 0.82, 0.85);
    黑鼻.position.set(0, 0.135 * k, 0.244 * 体.嘴兜长 * k);
    this.头部枢.add(黑鼻);

    const 笑嘴 = new THREE.Mesh(new THREE.TorusGeometry(0.038 * k, 0.008 * k, 6, 10, Math.PI * 0.7), 豆豆眼材);
    笑嘴.rotation.set(0.25, 0, Math.PI * 1.15);
    笑嘴.position.set(0, 0.098 * k, 0.228 * 体.嘴兜长 * k);
    this.头部枢.add(笑嘴);

    this.嘴叼警哨 = new THREE.Group();
    this.嘴叼警哨.position.set(0.025 * k, 0.095 * k, 0.255 * 体.嘴兜长 * k);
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
        const 黑眼圈 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 12, 10), 黑鼻材);
        黑眼圈.scale.set(1.08, 1.28, 0.42);
        黑眼圈.rotation.z = sx * 0.26;
        黑眼圈.position.set(sx * 0.084 * k, 0.19 * k, 0.195 * k);
        this.头部枢.add(黑眼圈);
      }

      const 粗浓眉 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.042 * k, 0.242 * k, 0.215 * k),
            new THREE.Vector3(sx * 0.088 * k, 0.265 * k, 0.218 * k),
            new THREE.Vector3(sx * 0.132 * k, 0.248 * k, 0.198 * k),
          ],
          0.016 * k,
          0.011 * k,
          8,
          6
        ),
        浓眉材
      );
      this.头部枢.add(粗浓眉);

      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 10, 8), 豆豆眼材);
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

    const 警盔 = new THREE.Mesh(new THREE.SphereGeometry(0.240 * k, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), 警白材);
    警盔.scale.set(1.08, 1.0, 1.0);
    警盔.position.set(0, 0.19 * k, 0);
    警盔.rotation.x = -0.10;
    警盔.castShadow = true;
    this.头部枢.add(警盔);

    const 警盔蓝围带 = new THREE.Mesh(new THREE.CylinderGeometry(0.244 * k, 0.244 * k, 0.038 * k, 18, 1, true), 警蓝材);
    警盔蓝围带.scale.set(1.08, 1.0, 1.0);
    警盔蓝围带.position.set(0, 0.215 * k, 0);
    警盔蓝围带.rotation.x = -0.10;
    this.头部枢.add(警盔蓝围带);

    const 警盔透明镜 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.248 * k, 0.248 * k, 0.088 * k, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      挡风玻材
    );
    警盔透明镜.scale.set(1.08, 1.0, 1.0);
    警盔透明镜.position.set(0, 0.205 * k, 0.01 * k);
    警盔透明镜.rotation.x = -0.22;
    this.头部枢.add(警盔透明镜);

    const 警盔帽檐 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.255 * k, 0.285 * k, 0.024 * k, 16, 1, false, -Math.PI * 0.26, Math.PI * 0.52),
      警蓝材
    );
    警盔帽檐.scale.set(1.08, 1.0, 1.05);
    警盔帽檐.position.set(0, 0.225 * k, 0.03 * k);
    警盔帽檐.rotation.x = 0.16;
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

    // 肩球+肘球深嵌无缝警服双臂（随体格粗细区分健壮/发福，IK弯曲零分离）
    const 装警臂 = (肩: THREE.Group, 肘: THREE.Group, 手: THREE.Group) => {
      const 臂粗 = 体.臂粗倍;
      const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * 臂粗 * k, 12, 10), 警蓝材);
      肩.add(肩球);
      const 上臂柱 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068 * 臂粗 * k, 0.080 * 臂粗 * k, 规.上臂长 * 1.02 * k, 12),
        警蓝材
      );
      上臂柱.position.y = 规.上臂长 * 0.5 * k;
      肩.add(上臂柱);
      const 肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * 臂粗 * k, 10, 10), 警蓝材);
      肘.add(肘球);
      const 前臂柱 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056 * 臂粗 * k, 0.066 * 臂粗 * k, 规.前臂长 * 1.0 * k, 12),
        警蓝材
      );
      前臂柱.position.y = 规.前臂长 * 0.5 * k;
      肘.add(前臂柱);
      const 白袖口 = new THREE.Mesh(new THREE.TorusGeometry(0.054 * 臂粗 * k, 0.016 * k, 8, 14), 警白材);
      白袖口.rotation.x = Math.PI / 2;
      白袖口.position.y = -0.01 * k;
      手.add(白袖口);
      const 白手套 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * 臂粗 * k, 12, 10), 警白材);
      白手套.position.y = 0.025 * k;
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
    腰棍套环.position.set(0.24 * 体.腹宽倍 * k, 0.10 * k, 0.02 * k);
    this.上身枢.add(腰棍套环);

    this.腰间挂棍 = 造警棍(0.56);
    this.腰间挂棍.position.set(0.24 * 体.腹宽倍 * k, 0.12 * k, 0.02 * k);
    this.腰间挂棍.rotation.set(-2.6, 0, -0.25);
    this.上身枢.add(this.腰间挂棍);

    this.左警棍 = 造警棍();
    this.左警棍.visible = false;
    this.左手掌.add(this.左警棍);

    this.右警棍 = 造警棍();
    this.右警棍.visible = false;
    this.右手掌.add(this.右警棍);

    // 胯球+圆润机车长靴（无积木方靴、髋膝无缝连接）
    const 装警腿 = (腿: THREE.Group, 膝: THREE.Group) => {
      const 腿粗 = 体.腿粗倍;
      const 胯球 = new THREE.Mesh(new THREE.SphereGeometry(0.096 * 腿粗 * k, 12, 10), 肢体毛材);
      腿.add(胯球);
      const 大腿肉 = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * 腿粗 * k, 0.090 * 腿粗 * k, 规.大腿长 * 0.98 * k, 12), 肢体毛材);
      大腿肉.rotation.x = Math.PI / 2;
      大腿肉.position.z = 规.大腿长 * 0.48 * k;
      腿.add(大腿肉);
      const 护膝壳 = new THREE.Mesh(new THREE.SphereGeometry(0.086 * 腿粗 * k, 10, 10), 材库.哑黑材);
      护膝壳.position.set(0, 0, 规.大腿长 * 0.90 * k);
      腿.add(护膝壳);
      const 小腿肉 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * 腿粗 * k, 0.080 * 腿粗 * k, 规.小腿长 * 0.95 * k, 12), 肢体毛材);
      小腿肉.position.y = -规.小腿长 * 0.48 * k;
      膝.add(小腿肉);
      const 靴筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * 腿粗 * k, 0.078 * 腿粗 * k, 0.11 * k, 12), 材库.轮胎材);
      靴筒.position.set(0, (-规.小腿长 + 0.04) * k, 0);
      膝.add(靴筒);
      const 黑警靴 = new THREE.Mesh(new THREE.SphereGeometry(0.086 * 腿粗 * k, 12, 10), 材库.轮胎材);
      黑警靴.scale.set(0.84, 0.56, 1.38);
      黑警靴.position.set(0, -规.小腿长 * k, 0.045 * k);
      膝.add(黑警靴);
      const 银靴扣环 = new THREE.Mesh(new THREE.TorusGeometry(0.074 * 腿粗 * k, 0.012 * k, 8, 14), 材库.亮银材);
      银靴扣环.rotation.x = Math.PI / 2;
      银靴扣环.position.set(0, (-规.小腿长 + 0.04) * k, 0.01 * k);
      膝.add(银靴扣环);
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
    是嘲讽: boolean;
    是笑话: boolean;
    是跳舞: boolean;
    是起步: boolean;
    是左攻: boolean;
    是右攻: boolean;
    是普攻: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻出击: number;
    是死亡: boolean;
    死倒度?: number;
    是吟唱: boolean;
    重创: { 激活: boolean; 震波: number };
  }) {
    const t = 态.时间;
    const 死度 = 态.死倒度 ?? (态.是死亡 ? 1 : 0);

    const 闪频 = 态.是冲线 || 态.是大喷 || 态.是攻击 ? 36 : 态.加速中 ? 26 : 态.是起步 ? 20 : 态.是吟唱 ? 8 : 14;
    const 闪拍 = Math.sin(t * 闪频);
    const 红亮 = 死度 < 0.7 && 闪拍 >= 0;
    const 白爆 = 死度 < 0.7 && Math.sin(t * 闪频 * 2) > 0.65;
    const 渐熄 = 1 - 死度;
    const 红强 = 态.是死亡 ? 0.08 + (红亮 ? 6.0 * 渐熄 : 0.3 * 渐熄) : 态.是吟唱 ? 3.2 + Math.sin(t * 4) * 1.4 : 红亮 ? 7.2 : 0.4;
    const 蓝强 = 态.是死亡 ? 0.08 + (!红亮 && 死度 < 0.7 ? 6.0 * 渐熄 : 0.3 * 渐熄) : 态.是吟唱 ? 3.2 + Math.cos(t * 4) * 1.4 : !红亮 ? 7.2 : 0.4;

    if (this.红警灯头材 && this.蓝警灯头材 && this.红警灯柱材 && this.蓝警灯柱材) {
      this.红警灯头材.emissiveIntensity = 红强;
      this.红警灯柱材.emissiveIntensity = 红强;
      this.蓝警灯头材.emissiveIntensity = 蓝强;
      this.蓝警灯柱材.emissiveIntensity = 蓝强;
    }
    if (this.白爆闪材) {
      this.白爆闪材.emissiveIntensity = 态.是死亡 ? 0.08 + 2.0 * 渐熄 : 白爆 ? 6.4 : 0.6;
    }
    if (态.是死亡) {
      const 步角 = (1 / 60) * 4.5 * 渐熄;
      this.红灯旋转芯.rotation.y += 步角;
      this.蓝灯旋转芯.rotation.y -= 步角;
    } else if (死度 < 0.9) {
      this.红灯旋转芯.rotation.y = t * (态.是吟唱 ? 6 : 22);
      this.蓝灯旋转芯.rotation.y = -t * (态.是吟唱 ? 6 : 22);
    }

    if (this.红光晕球 && this.蓝光晕球) {
      this.红光晕球.visible = 死度 < 0.7 && 红亮;
      this.蓝光晕球.visible = 死度 < 0.7 && !红亮;
      const 晕尺 = 0.96 + Math.abs(闪拍) * 0.56;
      this.红光晕球.scale.setScalar(晕尺);
      this.蓝光晕球.scale.setScalar(晕尺);
    }

    const 出棍 = (态.是左攻 || 态.是右攻 || 态.是普攻) && 态.攻相01 > 0.03 && 态.攻相01 < 0.97;
    this.腰间挂棍.visible = !出棍 && !态.是冲线;
    this.左警棍.visible = (出棍 && 态.攻向 > 0) || 态.是冲线;
    this.右警棍.visible = 出棍 && (态.攻向 < 0 || 态.是普攻);
    const 棍长倍 = 态.是冲线 ? 1.25 : 1.0 + 态.攻出击 * 1.45;
    const 棍粗倍 = 态.是冲线 ? 1.15 : 1.0 + 态.攻出击 * 0.38;
    this.左警棍.rotation.set(0, 0, 态.是冲线 ? 0.25 : 0);
    this.右警棍.rotation.set(0, 0, 0);
    this.左警棍.scale.set(棍粗倍, 棍长倍, 棍粗倍);
    this.右警棍.scale.set(棍粗倍, 棍长倍, 棍粗倍);

    if (this.大啤酒肚) {
      const 肚抖 = 态.是死亡
        ? Math.sin(t * 7) * 0.02 * 渐熄
        : 态.是冲线 || 态.是笑话
          ? Math.sin(t * 16) * 0.09
          : 态.是跳舞
            ? Math.sin(t * 8.4) * 0.07
            : 态.加速中
              ? Math.sin(t * 24) * 0.05
              : Math.sin(t * 7) * 0.02;
      this.大啤酒肚.scale.set(
        this.腹基准X - 肚抖 * 0.5,
        this.腹基准Y + 肚抖,
        this.腹基准Z + 肚抖
      );
    }
    this.嘴叼警哨.rotation.z = -0.18 + (态.是死亡 ? 0.12 * 死度 : 态.加速中 || 态.是冲线 || 态.是嘲讽 ? Math.sin(t * 32) * 0.22 : Math.sin(t * 8) * 0.05);

    if (this.左动物耳 && this.右动物耳 && 态.重创.激活) {
      const kScale = this.获取体型特征().基础尺度;
      this.左动物耳.position.y = (0.37 + 态.重创.震波 * 0.04) * kScale;
      this.右动物耳.position.y = (0.37 - 态.重创.震波 * 0.04) * kScale;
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

  protected 获取体型特征() {
    return {
      基础尺度: 1.24,
      胸宽倍: 1.04,
      肩宽倍: 1.04,
      肩高Y: 0.44,
      腹宽倍: 1.22,
      腹凸倍: 1.24,
      臂粗倍: 1.08,
      腿粗倍: 1.08,
      头宽倍: 1.20,
      嘴兜长: 0.96,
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

  protected 获取体型特征() {
    return {
      基础尺度: 1.29,
      胸宽倍: 1.24,
      肩宽倍: 1.22,
      肩高Y: 0.45,
      腹宽倍: 1.02,
      腹凸倍: 0.92,
      臂粗倍: 1.24,
      腿粗倍: 1.20,
      头宽倍: 1.12,
      嘴兜长: 1.18,
    };
  }
}

// ------------------------------------------
// 12. 智慧磁铁模型（经典永动机：U形大磁铁作为本体，吸住车头铁块拖拽无人驾驶四轮玩具吊车狂飙）
