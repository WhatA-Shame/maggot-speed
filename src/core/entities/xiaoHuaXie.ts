import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  计算倒地曲线,
  获取局部地面高度,
} from '../entityShared.ts';
import { 创建圆角方体几何, 居中挤出 } from './jungleSculptHelpers.ts';

function 创建粉绸折纸纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#f45198');
  grad.addColorStop(0.5, '#e83e88');
  grad.addColorStop(1, '#d32973');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 细密绸缎经纬纹理
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }

  // 轻微纸糊折痕与亮边
  ctx.strokeStyle = 'rgba(255, 228, 240, 0.16)';
  ctx.lineWidth = 1.6;
  const 折痕 = [
    [16, 24, 128, 86],
    [128, 86, 236, 32],
    [36, 138, 132, 176],
    [132, 176, 228, 144],
    [126, 0, 129, 256],
    [14, 212, 98, 186],
  ];
  for (const [x1, y1, x2, y2] of 折痕) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(131, 24, 67, 0.18)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(131, 0);
  ctx.lineTo(134, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 创建白底粉花边纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // 洁白织锦底色
  ctx.fillStyle = '#fdf4f6';
  ctx.fillRect(0, 0, 256, 64);

  // 上下粉红滚边线
  ctx.fillStyle = '#ec4899';
  ctx.fillRect(0, 3, 256, 4);
  ctx.fillRect(0, 57, 256, 4);

  ctx.fillStyle = '#f9a8d4';
  ctx.fillRect(0, 9, 256, 2);
  ctx.fillRect(0, 53, 256, 2);

  // 重复小粉花与枝叶纹样
  for (let i = 0; i < 6; i++) {
    const cx = 21 + i * 42;
    const cy = 32;

    // 淡青/粉绿小枝叶
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 4);
    ctx.quadraticCurveTo(cx, cy - 6, cx + 16, cy + 4);
    ctx.stroke();

    // 五瓣粉红小花
    ctx.fillStyle = '#f472b6';
    for (let p = 0; p < 5; p++) {
      const ang = (p * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * 7.5, cy + Math.sin(ang) * 7.5, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 玫瑰红花心与白点
    ctx.fillStyle = '#be185d';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(244, 114, 182, 0.08)';
  for (let i = 0; i < 120; i++) {
    ctx.fillRect((i * 41) % 256, (i * 23) % 64, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 创建粉花方扣纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8f0f2';
  ctx.fillRect(0, 0, 64, 64);

  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 58, 58);

  // 中心粉白绣花
  ctx.fillStyle = '#f472b6';
  for (let p = 0; p < 4; p++) {
    const a = (p * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(32 + Math.cos(a) * 11, 32 + Math.sin(a) * 11, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.arc(32, 32, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function 创建女纸人粉脸纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#fae3e8';
  ctx.fillRect(0, 0, 256, 256);

  const 腮L = ctx.createRadialGradient(84, 152, 8, 84, 152, 54);
  腮L.addColorStop(0, 'rgba(244, 134, 168, 0.50)');
  腮L.addColorStop(1, 'rgba(244, 134, 168, 0)');
  ctx.fillStyle = 腮L;
  ctx.fillRect(0, 0, 256, 256);

  const 腮R = ctx.createRadialGradient(172, 152, 8, 172, 152, 54);
  腮R.addColorStop(0, 'rgba(244, 134, 168, 0.50)');
  腮R.addColorStop(1, 'rgba(244, 134, 168, 0)');
  ctx.fillStyle = 腮R;
  ctx.fillRect(0, 0, 256, 256);

  const 下巴晕 = ctx.createRadialGradient(128, 214, 10, 128, 214, 46);
  下巴晕.addColorStop(0, 'rgba(236, 124, 158, 0.34)');
  下巴晕.addColorStop(1, 'rgba(236, 124, 158, 0)');
  ctx.fillStyle = 下巴晕;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(130, 88, 98, 0.05)';
  for (let i = 0; i < 280; i++) {
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function 创建黑皱纸纹理(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#15161c';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.5;
  for (let x = 4; x < 128; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ((x % 2) * 4 - 2), 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function 造立体纸手(方向: 1 | -1, 缩放 = 1, 材质: THREE.Material): THREE.Group {
  const 手组 = new THREE.Group();

  const 腕节 = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.024 * 缩放, 0.022 * 缩放, 6, 12),
    材质
  );
  腕节.scale.set(1.14, 1.0, 0.62);
  腕节.position.set(0, -0.010 * 缩放, 0);
  手组.add(腕节);

  const 掌体 = new THREE.Mesh(
    创建圆角方体几何(0.082 * 缩放, 0.086 * 缩放, 0.024 * 缩放, 0.013 * 缩放, 5, 3),
    材质
  );
  掌体.position.set(0, -0.052 * 缩放, 0);
  掌体.castShadow = true;
  手组.add(掌体);

  const 指参数: Array<[number, number, number, number, number]> = [
    [0.044, -0.045, 0.010, 0.046, 0.56],
    [0.029, -0.094, 0.0095, 0.068, 0.15],
    [0.009, -0.100, 0.0095, 0.074, 0.02],
    [-0.013, -0.096, 0.009, 0.068, -0.10],
    [-0.034, -0.086, 0.0085, 0.055, -0.24],
  ];
  for (const [fx, fy, r, len, ang] of 指参数) {
    const 指 = new THREE.Mesh(
      new THREE.CapsuleGeometry(r * 缩放, len * 缩放, 5, 10),
      材质
    );
    指.scale.set(1.0, 1.0, 0.74);
    const rotZ = 方向 * ang;
    指.rotation.z = rotZ;
    指.position.set(
      方向 * fx * 缩放 + Math.sin(rotZ) * len * 0.45 * 缩放,
      (fy - Math.cos(rotZ) * len * 0.34) * 缩放,
      0.002 * 缩放
    );
    指.castShadow = true;
    手组.add(指);
  }

  return 手组;
}

function 创建立体纸耳几何(缩放 = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.110 * 缩放);
  s.quadraticCurveTo(0.100 * 缩放, 0.125 * 缩放, 0.108 * 缩放, 0.02 * 缩放);
  s.quadraticCurveTo(0.090 * 缩放, -0.045 * 缩放, 0.068 * 缩放, -0.074 * 缩放);
  s.quadraticCurveTo(0.074 * 缩放, -0.126 * 缩放, 0.022 * 缩放, -0.126 * 缩放);
  s.lineTo(0, -0.090 * 缩放);
  s.closePath();

  const geo = 居中挤出(s, 0.014 * 缩放, 0.008 * 缩放, 0.007 * 缩放, 3, 14);
  geo.translate(0.050 * 缩放, -0.006 * 缩放, 0);
  geo.computeVertexNormals();
  return geo;
}

function 创建鞋花瓣几何(缩放 = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-0.028 * 缩放, 0.032 * 缩放, -0.024 * 缩放, 0.066 * 缩放);
  s.quadraticCurveTo(0, 0.082 * 缩放, 0.024 * 缩放, 0.066 * 缩放);
  s.quadraticCurveTo(0.028 * 缩放, 0.032 * 缩放, 0, 0);
  s.closePath();

  const geo = 居中挤出(s, 0.010 * 缩放, 0.004 * 缩放, 0.004 * 缩放, 2, 10);
  geo.computeVertexNormals();
  return geo;
}

function 造鞋面大粉花(
  缩放: number,
  外瓣材: THREE.Material,
  内瓣材: THREE.Material,
  花芯材: THREE.Material
): THREE.Group {
  const 花组 = new THREE.Group();
  const 大瓣几 = 创建鞋花瓣几何(缩放);
  const 小瓣几 = 创建鞋花瓣几何(缩放 * 0.68);

  // 外圈8片厚实粉白褶花瓣，微微向上拢起
  for (let i = 0; i < 8; i++) {
    const 角度 = (i * Math.PI * 2) / 8;
    const 瓣枢 = new THREE.Group();
    瓣枢.rotation.y = 角度;
    const 瓣 = new THREE.Mesh(大瓣几, 外瓣材);
    瓣.rotation.x = -Math.PI * 0.38;
    瓣.position.set(0, 0.006 * 缩放, 0.010 * 缩放);
    瓣.castShadow = true;
    瓣枢.add(瓣);
    花组.add(瓣枢);
  }

  // 内圈5片偏深一度的层次小花瓣
  for (let i = 0; i < 5; i++) {
    const 角度 = (i * Math.PI * 2) / 5 + 0.32;
    const 瓣枢 = new THREE.Group();
    瓣枢.rotation.y = 角度;
    const 瓣 = new THREE.Mesh(小瓣几, 内瓣材);
    瓣.rotation.x = -Math.PI * 0.28;
    瓣.position.set(0, 0.014 * 缩放, 0.006 * 缩放);
    瓣.castShadow = true;
    瓣枢.add(瓣);
    花组.add(瓣枢);
  }

  // 中心银珠绣花芯扣
  const 花托 = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * 缩放, 0.022 * 缩放, 0.014 * 缩放, 14), 花芯材);
  花托.position.y = 0.018 * 缩放;
  const 花珠 = new THREE.Mesh(new THREE.SphereGeometry(0.015 * 缩放, 12, 10), 花芯材);
  花珠.scale.set(1.0, 0.68, 1.0);
  花珠.position.y = 0.025 * 缩放;
  花组.add(花托, 花珠);

  return 花组;
}

export class 小花鞋模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 身枢!: THREE.Group;
  private 躯干枢!: THREE.Group;
  private 上身枢!: THREE.Group;
  private 颈枢!: THREE.Group;
  private 头枢!: THREE.Group;

  private 左目瞳枢!: THREE.Group;
  private 右目瞳枢!: THREE.Group;
  private 左上睑!: THREE.Mesh;
  private 右上睑!: THREE.Mesh;

  private 左臂枢!: THREE.Group;
  private 左肘枢!: THREE.Group;
  private 左手枢!: THREE.Group;
  private 右臂枢!: THREE.Group;
  private 右肘枢!: THREE.Group;
  private 右手枢!: THREE.Group;

  private 左腿枢!: THREE.Group;
  private 左膝枢!: THREE.Group;
  private 左脚枢!: THREE.Group;
  private 右腿枢!: THREE.Group;
  private 右膝枢!: THREE.Group;
  private 右脚枢!: THREE.Group;

  private 眨眼倒计时 = 2.8;
  private 眨眼余时 = 0;
  private 歪头计时 = 2.4;
  private 目标怪异扭头 = 0;
  private 目标怪异歪头 = 0;
  private 当前扭头 = 0;
  private 当前歪头 = 0;

  constructor() {
    super('npc_xiaohuaxie', '小花鞋', '');
    this.参数 = {
      体格大小: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '个头大小', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;

    const 粉绸纹 = 创建粉绸折纸纹理();
    const 花边纹 = 创建白底粉花边纹理();
    const 方扣纹 = 创建粉花方扣纹理();
    const 纸脸纹 = 创建女纸人粉脸纹理();
    const 黑皱纹 = 创建黑皱纸纹理();

    const 纸脸材 = new THREE.MeshStandardMaterial({
      color: 纸脸纹 ? 0xffffff : 0xfae3e8,
      ...(纸脸纹 ? { map: 纸脸纹 } : {}),
      roughness: 0.42,
      metalness: 0.04,
    });
    const 白纸板材 = new THREE.MeshStandardMaterial({
      color: 0xf7f1f3,
      roughness: 0.70,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const 粉绸褂材 = new THREE.MeshStandardMaterial({
      color: 粉绸纹 ? 0xffffff : 0xec4899,
      ...(粉绸纹 ? { map: 粉绸纹 } : {}),
      roughness: 0.34,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const 袍内暗材 = new THREE.MeshStandardMaterial({
      color: 0x3b0a24,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const 花边材 = new THREE.MeshStandardMaterial({
      color: 花边纹 ? 0xffffff : 0xfdf2f8,
      ...(花边纹 ? { map: 花边纹 } : {}),
      roughness: 0.42,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });
    const 方扣材 = new THREE.MeshStandardMaterial({
      color: 方扣纹 ? 0xffffff : 0xf8f0f2,
      ...(方扣纹 ? { map: 方扣纹 } : {}),
      roughness: 0.32,
      metalness: 0.16,
    });
    const 黑皱发材 = new THREE.MeshStandardMaterial({
      color: 黑皱纹 ? 0xffffff : 0x15161c,
      ...(黑皱纹 ? { map: 黑皱纹 } : {}),
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const 黑纸裤材 = new THREE.MeshStandardMaterial({
      color: 0x121318,
      roughness: 0.82,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const 黑布鞋材 = new THREE.MeshStandardMaterial({
      color: 0x0d0e13,
      roughness: 0.60,
      metalness: 0.08,
    });
    const 竹架材 = new THREE.MeshStandardMaterial({
      color: 0xd9be8a,
      roughness: 0.88,
    });
    const 瓷白眼材 = new THREE.MeshStandardMaterial({
      color: 0xfcf9fc,
      roughness: 0.14,
      metalness: 0.05,
    });
    const 漆黑眼线材 = new THREE.MeshBasicMaterial({ color: 0x0c0b0e });
    const 黑瞳仁材 = new THREE.MeshBasicMaterial({ color: 0x09070a });
    const 眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 樱桃唇材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.26,
      metalness: 0.06,
    });
    const 口缝暗材 = new THREE.MeshBasicMaterial({ color: 0x3b0712 });
    const 鞋花外瓣材 = new THREE.MeshStandardMaterial({
      color: 0xf9dce4,
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const 鞋花内瓣材 = new THREE.MeshStandardMaterial({
      color: 0xf3bed0,
      roughness: 0.52,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const 花芯扣材 = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.26,
      metalness: 0.65,
    });

    this.总枢 = new THREE.Group();
    this.总枢.name = '小花鞋总枢';
    this.模型组.add(this.总枢);

    // 站地锚点（y = 0）
    this.身枢 = new THREE.Group();
    this.身枢.name = '身枢';
    this.总枢.add(this.身枢);

    this.躯干枢 = new THREE.Group();
    this.躯干枢.name = '躯干枢';
    this.身枢.add(this.躯干枢);

    // ====================================================
    // 一、黑纸裤腿与标志性大花朵黑布鞋（落地 y = 0.00）
    // ====================================================
    const 造腿 = (sx: 1 | -1, 名前缀: string) => {
      const 腿枢 = new THREE.Group();
      腿枢.name = `${名前缀}腿枢`;
      腿枢.position.set(sx * 0.142 * k, 0.88 * k, 0);

      const 大腿剖面 = [
        new THREE.Vector2(0.092 * k, 0.02 * k),
        new THREE.Vector2(0.106 * k, -0.08 * k),
        new THREE.Vector2(0.114 * k, -0.24 * k),
        new THREE.Vector2(0.122 * k, -0.42 * k),
      ];
      const 大腿筒 = new THREE.Mesh(new THREE.LatheGeometry(大腿剖面, 20), 黑纸裤材);
      大腿筒.castShadow = true;
      腿枢.add(大腿筒);

      const 膝枢 = new THREE.Group();
      膝枢.name = `${名前缀}膝枢`;
      膝枢.position.y = -0.40 * k;
      腿枢.add(膝枢);

      const 小腿剖面 = [
        new THREE.Vector2(0.112 * k, 0.02 * k),
        new THREE.Vector2(0.120 * k, -0.14 * k),
        new THREE.Vector2(0.132 * k, -0.30 * k),
        new THREE.Vector2(0.138 * k, -0.38 * k),
      ];
      const 小腿筒 = new THREE.Mesh(new THREE.LatheGeometry(小腿剖面, 20), 黑纸裤材);
      小腿筒.castShadow = true;
      膝枢.add(小腿筒);

      const 裤封底 = new THREE.Mesh(new THREE.CircleGeometry(0.114 * k, 18), 袍内暗材);
      裤封底.rotation.x = Math.PI / 2;
      裤封底.position.y = -0.14 * k;
      膝枢.add(裤封底);

      // 一截微露的惨白脚踝与脚背
      const 白踝 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * k, 0.058 * k, 0.115 * k, 16), 白纸板材);
      白踝.position.y = -0.40 * k;
      膝枢.add(白踝);

      // 鞋底严格落平在 y = -0.48 * k（即地面 y = 0.00）
      const 脚枢 = new THREE.Group();
      脚枢.name = `${名前缀}花鞋`;
      脚枢.position.set(0, -0.48 * k, 0.03 * k);

      const 鞋帮 = new THREE.Mesh(
        创建圆角方体几何(0.132 * k, 0.090 * k, 0.21 * k, 0.036 * k, 6, 3),
        黑布鞋材
      );
      鞋帮.position.set(0, 0.045 * k, -0.01 * k);
      鞋帮.castShadow = true;
      脚枢.add(鞋帮);

      const 鞋头 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * k, 18, 12), 黑布鞋材);
      鞋头.scale.set(1.02, 0.66, 1.50);
      鞋头.position.set(0, 0.042 * k, 0.112 * k);
      鞋头.castShadow = true;
      脚枢.add(鞋头);

      const 翘头 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 14, 10), 黑布鞋材);
      翘头.scale.set(0.98, 0.72, 1.24);
      翘头.position.set(0, 0.044 * k, 0.184 * k);
      脚枢.add(翘头);

      // 露出的一抹浅白脚背
      const 露脚背 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 12, 10), 白纸板材);
      露脚背.scale.set(0.95, 0.48, 1.15);
      露脚背.position.set(0, 0.082 * k, 0.020 * k);
      脚枢.add(露脚背);

      // 标志性鞋面立体粉白大花朵
      const 鞋花 = 造鞋面大粉花(1.18 * k, 鞋花外瓣材, 鞋花内瓣材, 花芯扣材);
      鞋花.position.set(0, 0.084 * k, 0.128 * k);
      鞋花.rotation.x = 0.28;
      脚枢.add(鞋花);

      膝枢.add(脚枢);
      this.躯干枢.add(腿枢);
      return { 腿枢, 膝枢, 脚枢 };
    };

    const 左腿对 = 造腿(1, '左');
    const 右腿对 = 造腿(-1, '右');
    this.左腿枢 = 左腿对.腿枢;
    this.左膝枢 = 左腿对.膝枢;
    this.左脚枢 = 左腿对.脚枢;
    this.右腿枢 = 右腿对.腿枢;
    this.右膝枢 = 右腿对.膝枢;
    this.右脚枢 = 右腿对.脚枢;

    // ====================================================
    // 二、玫粉绸高立领对襟小褂 + 白底粉花边 + 三颗方扣
    // ====================================================
    this.上身枢 = new THREE.Group();
    this.上身枢.name = '上身枢';
    this.上身枢.position.y = 0.90 * k;
    this.躯干枢.add(this.上身枢);

    const 袍剖面 = [
      new THREE.Vector2(0.354 * k, -0.07 * k),
      new THREE.Vector2(0.340 * k, 0.05 * k),
      new THREE.Vector2(0.320 * k, 0.24 * k),
      new THREE.Vector2(0.300 * k, 0.42 * k),
      new THREE.Vector2(0.286 * k, 0.58 * k),
      new THREE.Vector2(0.270 * k, 0.69 * k),
      new THREE.Vector2(0.220 * k, 0.77 * k),
      new THREE.Vector2(0.160 * k, 0.83 * k),
    ];
    const 袍体几 = new THREE.LatheGeometry(袍剖面, 32);
    const 袍pos = 袍体几.attributes.position;
    for (let i = 0; i < 袍pos.count; i++) {
      const vx = 袍pos.getX(i);
      const vy = 袍pos.getY(i);
      const vz = 袍pos.getZ(i);
      const 高度比 = Math.max(0, Math.min(1, (vy + 0.07 * k) / (0.90 * k)));
      const 折皱 = Math.sin(Math.atan2(vz, vx) * 5 + 高度比 * 3.5) * 0.008 * k * (1 - 高度比 * 0.7);
      袍pos.setX(i, vx * 1.03 + 折皱);
      袍pos.setZ(i, vz * 0.78 + 折皱 * 0.6);
    }
    袍体几.computeVertexNormals();

    const 粉绸褂 = new THREE.Mesh(袍体几, 粉绸褂材);
    粉绸褂.castShadow = true;
    this.上身枢.add(粉绸褂);

    const 内暗面 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.32 * k, 0.74 * k, 20, 1, true), 袍内暗材);
    内暗面.scale.set(1.0, 1.0, 0.75);
    内暗面.position.y = 0.34 * k;
    this.上身枢.add(内暗面);

    const 竹撑 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.58 * k, 12), 竹架材);
    竹撑.rotation.z = Math.PI / 2;
    竹撑.position.set(0, 0.08 * k, 0);
    const 竹撑2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.42 * k, 12), 竹架材);
    竹撑2.rotation.x = Math.PI / 2;
    竹撑2.position.set(0, 0.08 * k, 0);
    this.上身枢.add(竹撑, 竹撑2);

    // 下摆白底粉花边
    const 下摆纹 = 花边纹 ? 花边纹.clone() : null;
    if (下摆纹) {
      下摆纹.repeat.set(5, 1);
      下摆纹.needsUpdate = true;
    }
    const 下摆材 = 下摆纹
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 下摆纹, roughness: 0.42, metalness: 0.10, side: THREE.DoubleSide })
      : 花边材;
    const 下摆花边 = new THREE.Mesh(new THREE.CylinderGeometry(0.344 * k, 0.358 * k, 0.095 * k, 28, 1, true), 下摆材);
    下摆花边.scale.set(1.035, 1.0, 0.785);
    下摆花边.position.y = -0.025 * k;
    this.上身枢.add(下摆花边);

    // 胸前竖中襟线
    const 中襟线 = new THREE.Mesh(
      创建圆角方体几何(0.014 * k, 0.76 * k, 0.014 * k, 0.005 * k, 3, 2),
      粉绸褂材
    );
    中襟线.position.set(0, 0.38 * k, 0.240 * k);
    中襟线.rotation.x = -0.09;
    this.上身枢.add(中襟线);

    // 正中三颗方形白底粉花盘扣
    for (const [ky, kz] of [
      [0.64, 0.222],
      [0.34, 0.244],
      [0.10, 0.262],
    ]) {
      const 方扣 = new THREE.Mesh(
        创建圆角方体几何(0.068 * k, 0.068 * k, 0.024 * k, 0.010 * k, 4, 2),
        方扣材
      );
      方扣.position.set(0, ky * k, kz * k);
      方扣.rotation.x = -0.09;
      this.上身枢.add(方扣);

      const 扣芯珠 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * k, 10, 8), 樱桃唇材);
      扣芯珠.position.set(0, ky * k, (kz + 0.012) * k);
      this.上身枢.add(扣芯珠);
    }

    // 挺立高立领 + 领缘一圈白底粉花边
    const 立领纹 = 花边纹 ? 花边纹.clone() : null;
    if (立领纹) {
      立领纹.repeat.set(3, 1);
      立领纹.needsUpdate = true;
    }
    const 立领边材 = 立领纹
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 立领纹, roughness: 0.42, metalness: 0.10, side: THREE.DoubleSide })
      : 花边材;

    const 高立领筒 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.160 * k, 0.184 * k, 0.165 * k, 24, 1, true, 0.12, Math.PI * 1.92),
      粉绸褂材
    );
    高立领筒.position.set(0, 0.84 * k, 0.01 * k);
    高立领筒.rotation.y = Math.PI * 0.54;
    this.上身枢.add(高立领筒);

    const 领口花边 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.161 * k, 0.166 * k, 0.056 * k, 24, 1, true, 0.12, Math.PI * 1.92),
      立领边材
    );
    领口花边.position.set(0, 0.902 * k, 0.01 * k);
    领口花边.rotation.y = Math.PI * 0.54;
    this.上身枢.add(领口花边);

    const 纸脖子 = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * k, 0.116 * k, 0.19 * k, 20), 纸脸材);
    纸脖子.position.set(0, 0.87 * k, 0.01 * k);
    this.上身枢.add(纸脖子);

    // ====================================================
    // 三、玫粉宽袖筒 + 白底粉花袖口 + 白纸手
    // ====================================================
    const 造手臂 = (sx: 1 | -1, 名前缀: string) => {
      const 臂枢 = new THREE.Group();
      臂枢.name = `${名前缀}臂枢`;
      臂枢.position.set(sx * 0.268 * k, 0.685 * k, 0.012 * k);

      const 肩袖球 = new THREE.Mesh(new THREE.SphereGeometry(0.100 * k, 18, 14), 粉绸褂材);
      肩袖球.scale.set(0.94, 0.92, 0.86);
      肩袖球.castShadow = true;
      臂枢.add(肩袖球);

      const 上袖剖面 = [
        new THREE.Vector2(0.128 * k, -0.34 * k),
        new THREE.Vector2(0.122 * k, -0.20 * k),
        new THREE.Vector2(0.106 * k, -0.08 * k),
        new THREE.Vector2(0.094 * k, 0.00 * k),
      ];
      const 上袖 = new THREE.Mesh(new THREE.LatheGeometry(上袖剖面, 22), 粉绸褂材);
      上袖.scale.set(0.98, 1.0, 0.86);
      上袖.castShadow = true;
      臂枢.add(上袖);

      const 肘枢 = new THREE.Group();
      肘枢.name = `${名前缀}肘枢`;
      肘枢.position.y = -0.34 * k;
      臂枢.add(肘枢);

      const 下袖剖面 = [
        new THREE.Vector2(0.172 * k, -0.310 * k),
        new THREE.Vector2(0.160 * k, -0.18 * k),
        new THREE.Vector2(0.142 * k, -0.07 * k),
        new THREE.Vector2(0.124 * k, 0.01 * k),
      ];
      const 下袖 = new THREE.Mesh(new THREE.LatheGeometry(下袖剖面, 22), 粉绸褂材);
      下袖.scale.set(0.98, 1.0, 0.86);
      下袖.castShadow = true;
      肘枢.add(下袖);

      const 袖暗 = new THREE.Mesh(new THREE.CircleGeometry(0.156 * k, 20), 袍内暗材);
      袖暗.rotation.x = Math.PI / 2;
      袖暗.position.y = -0.18 * k;
      肘枢.add(袖暗);

      const 袖口纹 = 花边纹 ? 花边纹.clone() : null;
      if (袖口纹) {
        袖口纹.repeat.set(3, 1);
        袖口纹.needsUpdate = true;
      }
      const 袖口材 = 袖口纹
        ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: 袖口纹, roughness: 0.42, metalness: 0.10, side: THREE.DoubleSide })
        : 花边材;
      const 袖口花边 = new THREE.Mesh(new THREE.CylinderGeometry(0.164 * k, 0.176 * k, 0.074 * k, 22, 1, true), 袖口材);
      袖口花边.scale.set(0.99, 1.0, 0.87);
      袖口花边.position.y = -0.278 * k;
      肘枢.add(袖口花边);

      const 手枢 = new THREE.Group();
      手枢.name = `${名前缀}手枢`;
      手枢.position.set(0, -0.295 * k, 0.015 * k);
      手枢.rotation.y = sx * Math.PI * 0.42;
      手枢.add(造立体纸手(sx, 1.12 * k, 白纸板材));
      肘枢.add(手枢);

      this.上身枢.add(臂枢);
      return { 臂枢, 肘枢, 手枢 };
    };

    const 左臂对 = 造手臂(1, '左');
    const 右臂对 = 造手臂(-1, '右');
    this.左臂枢 = 左臂对.臂枢;
    this.左肘枢 = 左臂对.肘枢;
    this.左手枢 = 左臂对.手枢;
    this.右臂枢 = 右臂对.臂枢;
    this.右肘枢 = 右臂对.肘枢;
    this.右手枢 = 右臂对.手枢;

    // ====================================================
    // 四、双胞胎妹妹纸扎脸蛋与双粉丸子头髻
    // ====================================================
    this.颈枢 = new THREE.Group();
    this.颈枢.name = '颈枢';
    this.颈枢.position.set(0, 0.90 * k, 0.015 * k);
    this.上身枢.add(this.颈枢);

    this.头枢 = new THREE.Group();
    this.头枢.name = '头枢';
    this.头枢.position.set(0, 0.24 * k, 0.01 * k);
    this.颈枢.add(this.头枢);

    // 粉白纸娃娃小圆脸
    const 脸蛋 = new THREE.Mesh(new THREE.SphereGeometry(0.300 * k, 24, 20), 纸脸材);
    脸蛋.scale.set(0.88, 1.13, 0.86);
    脸蛋.castShadow = true;
    this.头枢.add(脸蛋);

    const 鼻梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.013 * k, 0.028 * k, 0.118 * k, 14), 纸脸材);
    鼻梁.position.set(0, -0.002 * k, 0.254 * k);
    鼻梁.rotation.x = -0.22;
    const 鼻尖 = new THREE.Mesh(new THREE.SphereGeometry(0.023 * k, 12, 10), 纸脸材);
    鼻尖.scale.set(0.9, 0.85, 1.15);
    鼻尖.position.set(0, -0.052 * k, 0.270 * k);
    this.头枢.add(鼻梁, 鼻尖);

    const 纸耳几 = 创建立体纸耳几何(1.0 * k);
    const 左耳 = new THREE.Mesh(纸耳几, 白纸板材);
    左耳.position.set(0.240 * k, -0.02 * k, -0.01 * k);
    左耳.rotation.y = -0.28;
    左耳.castShadow = true;
    const 右耳 = new THREE.Mesh(纸耳几, 白纸板材);
    右耳.position.set(-0.240 * k, -0.02 * k, -0.01 * k);
    右耳.rotation.y = Math.PI + 0.28;
    右耳.castShadow = true;
    this.头枢.add(左耳, 右耳);

    // 上挑细眼线杏眼 + 亮黑瞳仁
    const 造眼睛 = (sx: 1 | -1, 名: string) => {
      const 眼窝 = new THREE.Group();
      眼窝.name = `${名}眼组`;
      眼窝.position.set(sx * 0.112 * k, 0.036 * k, 0.228 * k);
      眼窝.rotation.y = sx * 0.26;
      眼窝.rotation.z = sx * -0.04;

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.084 * k, 16, 14), 瓷白眼材);
      眼白.scale.set(1.22, 0.74, 0.38);
      眼窝.add(眼白);

      const 上眼线 = new THREE.Mesh(
        new THREE.TorusGeometry(0.084 * k, 0.011 * k, 6, 18, Math.PI * 0.96),
        漆黑眼线材
      );
      上眼线.scale.set(1.22, 0.76, 0.50);
      上眼线.position.set(0, 0.004 * k, 0.012 * k);
      眼窝.add(上眼线);

      const 下眼线 = new THREE.Mesh(
        new THREE.TorusGeometry(0.082 * k, 0.006 * k, 6, 16, Math.PI * 0.88),
        漆黑眼线材
      );
      下眼线.rotation.z = Math.PI * 1.06;
      下眼线.scale.set(1.18, 0.65, 0.44);
      下眼线.position.set(0, -0.003 * k, 0.012 * k);
      眼窝.add(下眼线);

      const 眼尾挑 = new THREE.Mesh(new THREE.CapsuleGeometry(0.005 * k, 0.032 * k, 4, 8), 漆黑眼线材);
      眼尾挑.position.set(sx * 0.100 * k, 0.013 * k, 0.006 * k);
      眼尾挑.rotation.z = Math.PI * 0.5 + sx * 0.46;
      眼窝.add(眼尾挑);

      const 瞳枢 = new THREE.Group();
      瞳枢.name = `${名}瞳枢`;
      瞳枢.position.set(0, 0, 0.027 * k);
      const 瞳仁 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 14, 12), 黑瞳仁材);
      瞳仁.scale.set(0.95, 1.0, 0.30);
      瞳枢.add(瞳仁);
      const 针点光 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 6, 6), 眼高光材);
      针点光.position.set(0.014 * k, 0.015 * k, 0.013 * k);
      瞳枢.add(针点光);
      眼窝.add(瞳枢);

      const 上睑 = new THREE.Mesh(
        new THREE.SphereGeometry(0.089 * k, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
        纸脸材
      );
      上睑.scale.set(1.20, 0.78, 0.44);
      上睑.rotation.x = -0.92;
      眼窝.add(上睑);

      this.头枢.add(眼窝);
      return { 瞳枢, 上睑 };
    };

    const 左眼对 = 造眼睛(1, '左');
    const 右眼对 = 造眼睛(-1, '右');
    this.左目瞳枢 = 左眼对.瞳枢;
    this.右目瞳枢 = 右眼对.瞳枢;
    this.左上睑 = 左眼对.上睑;
    this.右上睑 = 右眼对.上睑;

    // 细弯柳叶黑眉
    for (const sx of [1, -1] as const) {
      const 眉枢 = new THREE.Group();
      眉枢.position.set(sx * 0.112 * k, 0.128 * k, 0.228 * k);
      眉枢.rotation.y = sx * 0.24;
      const 眉弓 = new THREE.Mesh(
        new THREE.TorusGeometry(0.084 * k, 0.0085 * k, 6, 14, Math.PI * 0.68),
        漆黑眼线材
      );
      眉弓.rotation.z = Math.PI * 0.16 + sx * 0.08;
      眉弓.scale.set(1.08, 0.48, 0.45);
      眉枢.add(眉弓);
      this.头枢.add(眉枢);
    }

    // 小巧樱桃红唇
    const 嘴组 = new THREE.Group();
    嘴组.name = '樱桃嘴组';
    嘴组.position.set(0, -0.148 * k, 0.242 * k);

    const 左唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.030 * k, 12, 10), 樱桃唇材);
    左唇峰.scale.set(1.16, 0.76, 0.52);
    左唇峰.position.set(0.020 * k, 0.013 * k, 0);
    左唇峰.rotation.z = 0.26;
    const 右唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.030 * k, 12, 10), 樱桃唇材);
    右唇峰.scale.set(1.16, 0.76, 0.52);
    右唇峰.position.set(-0.020 * k, 0.013 * k, 0);
    右唇峰.rotation.z = -0.26;

    const 口缝 = new THREE.Mesh(
      创建圆角方体几何(0.072 * k, 0.008 * k, 0.014 * k, 0.004 * k, 3, 2),
      口缝暗材
    );
    口缝.position.set(0, 0.001 * k, 0.006 * k);

    const 下唇瓣 = new THREE.Mesh(new THREE.SphereGeometry(0.034 * k, 12, 10), 樱桃唇材);
    下唇瓣.scale.set(1.22, 0.80, 0.54);
    下唇瓣.position.set(0, -0.011 * k, 0);

    嘴组.add(左唇峰, 右唇峰, 口缝, 下唇瓣);
    this.头枢.add(嘴组);

    // 黑纸发壳 + 齐碎短刘海 + 后脑圆发包 + 顶左右双粉布发髻
    const 发组 = new THREE.Group();
    发组.name = '女娃发髻';

    const 发帽壳 = new THREE.Mesh(
      new THREE.SphereGeometry(0.312 * k, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.42),
      黑皱发材
    );
    发帽壳.scale.set(0.92, 1.13, 0.94);
    发帽壳.position.set(0, 0.038 * k, -0.024 * k);
    发帽壳.rotation.x = -0.35;
    发帽壳.castShadow = true;
    发组.add(发帽壳);

    const 顶包 = new THREE.Mesh(new THREE.SphereGeometry(0.240 * k, 22, 16), 黑皱发材);
    顶包.scale.set(0.98, 0.58, 0.95);
    顶包.position.set(0, 0.280 * k, -0.030 * k);
    顶包.castShadow = true;
    发组.add(顶包);

    const 后脑发包 = new THREE.Mesh(new THREE.SphereGeometry(0.274 * k, 24, 18), 黑皱发材);
    后脑发包.scale.set(0.91, 1.02, 0.94);
    后脑发包.position.set(0, 0.01 * k, -0.074 * k);
    后脑发包.castShadow = true;
    发组.add(后脑发包);

    const 后脑发帘剖面 = [
      new THREE.Vector2(0.258 * k, -0.15 * k),
      new THREE.Vector2(0.274 * k, -0.04 * k),
      new THREE.Vector2(0.280 * k, 0.09 * k),
      new THREE.Vector2(0.266 * k, 0.17 * k),
    ];
    const 后脑发 = new THREE.Mesh(
      new THREE.LatheGeometry(后脑发帘剖面, 22, Math.PI * 0.56, Math.PI * 0.88),
      黑皱发材
    );
    后脑发.scale.set(0.93, 1.0, 0.92);
    后脑发.position.set(0, -0.07 * k, -0.064 * k);
    后脑发.castShadow = true;
    发组.add(后脑发);

    // 贴着眉上的齐碎短刘海（11缕小黑碎毛，还原图里齐刷刷的短刘海）
    const 碎海几 = new THREE.ConeGeometry(0.018 * k, 0.046 * k, 8);
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) / 5;
      const ang = u * 0.72;
      const 丝 = new THREE.Mesh(碎海几, 黑皱发材);
      const 长偏 = 0.84 + ((i * 5) % 3) * 0.14;
      丝.scale.set(0.95, 长偏, 0.48);
      丝.rotation.x = Math.PI + 0.18;
      丝.rotation.z = -ang * 0.22;
      丝.rotation.y = ang;
      丝.position.set(
        Math.sin(ang) * 0.232 * k,
        0.246 * k - Math.abs(u) * 0.012 * k,
        Math.cos(ang) * 0.212 * k
      );
      发组.add(丝);
    }

    // 头顶左右两侧对称粉红布裹小丸子发髻
    for (const sx of [1, -1] as const) {
      const 髻枢 = new THREE.Group();
      髻枢.name = sx > 0 ? '左粉发髻' : '右粉发髻';
      髻枢.position.set(sx * 0.178 * k, 0.342 * k, -0.025 * k);
      髻枢.rotation.z = -sx * 0.42;

      const 发圈座 = new THREE.Mesh(new THREE.TorusGeometry(0.078 * k, 0.016 * k, 8, 18), 黑皱发材);
      发圈座.rotation.x = Math.PI / 2;
      发圈座.position.y = -0.020 * k;
      髻枢.add(发圈座);

      const 粉髻包 = new THREE.Mesh(new THREE.SphereGeometry(0.094 * k, 18, 14), 粉绸褂材);
      粉髻包.scale.set(1.06, 0.86, 1.02);
      粉髻包.position.y = 0.016 * k;
      粉髻包.castShadow = true;
      髻枢.add(粉髻包);

      发组.add(髻枢);
    }

    this.头枢.add(发组);

    // 漂移触点占位（禁用轮胎印）
    const 空触点 = new THREE.Object3D();
    this.总枢.add(空触点);
    this.漂移触点组 = [
      {
        键后缀: 'xiaohuaxie-none',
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

  更新(时间: number, 增量: number, 速度 = 0, _转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;

    this.动作计时 += dt;
    const 重创 = this.步进重创状态(dt);

    const 动作名 = this.当前动作;
    const 是死亡 = 动作名 === '死亡';
    const 是移动动作 =
      动作名 === '行走' ||
      动作名 === '倒车' ||
      动作名 === '左拐' ||
      动作名 === '右拐' ||
      动作名 === '小加速' ||
      动作名 === '中加速' ||
      动作名 === '大加速' ||
      Math.abs(速度) > 1.2;
    const 是行走 = !是死亡 && 是移动动作;

    // 轻微诡异歪头与偶尔纸娃抽搐眨眼
    this.歪头计时 -= dt;
    if (this.歪头计时 <= 0) {
      this.歪头计时 = 2.0 + ((Math.sin(t * 7.1) + 1) * 0.5) * 2.2;
      const 号 = Math.sin(t * 13.7);
      this.目标怪异扭头 = 号 * 0.16;
      this.目标怪异歪头 = (号 > 0 ? 1 : -1) * (0.14 + Math.abs(Math.cos(t * 5.9)) * 0.16);
    }
    const 颈紧度 = 1 - Math.exp(-20 * dt);
    this.当前扭头 += (this.目标怪异扭头 - this.当前扭头) * 颈紧度;
    this.当前歪头 += (this.目标怪异歪头 - this.当前歪头) * 颈紧度;

    this.眨眼倒计时 -= dt;
    if (this.眨眼倒计时 <= 0) {
      this.眨眼余时 = 0.16;
      this.眨眼倒计时 = 3.0 + ((Math.sin(t * 4.1) + 1) * 0.5) * 2.5;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 抽眨左 = this.眨眼余时 > 0.04 ? Math.sin(((this.眨眼余时 - 0.04) / 0.12) * Math.PI) : 0;
    const 抽眨右 = this.眨眼余时 > 0 && this.眨眼余时 < 0.13 ? Math.sin((this.眨眼余时 / 0.13) * Math.PI) : 0;

    let 身浮Y = 0;
    let 体仰X = 0;
    let 体歪Z = 0;
    let 体偏Y = 0;
    let 躯干压Y = 1.0;
    let 躯干胖XZ = 1.0;

    let 头偏Y = 0;
    let 头仰X = 0;
    let 头歪Z = 0;
    let 瞳看X = 0;
    let 瞳看Y = 0;
    let 左闭 = Math.max(0, 抽眨左) * 0.72;
    let 右闭 = Math.max(0, 抽眨右) * 0.72;

    let 左臂X = 0.04;
    let 左臂Z = 0.24;
    let 左肘X = -0.10;
    let 右臂X = 0.04;
    let 右臂Z = -0.24;
    let 右肘X = -0.10;

    let 左腿X = 0;
    let 左腿Z = 0.02;
    let 左膝X = 0;
    let 左脚X = 0;
    let 右腿X = 0;
    let 右腿Z = -0.02;
    let 右膝X = 0;
    let 右脚X = 0;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.74) : null;

    if (重创.激活) {
      身浮Y = Math.abs(重创.震波) * 0.05;
      体歪Z = 重创.推向 * 0.34 * 重创.包络;
      体仰X = -0.20 * 重创.包络;
      躯干压Y = Math.max(0.78, 1 - 重创.扁压 * 0.22);
      躯干胖XZ = 1 + 重创.扁压 * 0.20;
      头歪Z = -重创.推向 * 0.52 * 重创.包络;
      左臂Z = 0.56 * 重创.包络;
      右臂Z = -0.56 * 重创.包络;
    } else if (是死亡 && 亡态) {
      // 死亡：先僵直惊颤蓄力，随后整个人向后拍地倒平并微微弹起
      const 亡 = 亡态;
      身浮Y = 0.05 * 亡.蓄 + 0.14 * 亡.终倒 + 0.05 * 亡.弹;
      体仰X = 0.18 * 亡.蓄 - Math.PI * 0.48 * 亡.终倒;
      体歪Z = -0.08 * 亡.蓄 + 0.12 * 亡.终倒;
      躯干压Y = 1.0 - 0.10 * 亡.终倒 - 0.06 * 亡.弹;
      躯干胖XZ = 1.0 + 0.12 * 亡.终倒 + 0.06 * 亡.弹;
      头偏Y = 0.44 * 亡.终倒;
      头歪Z = -0.14 * 亡.蓄 + 0.48 * 亡.终倒;
      头仰X = -0.16 * 亡.蓄 + 0.22 * 亡.终倒;
      左闭 = 0.20 * 亡.倒;
      右闭 = 0.68 * 亡.倒;
      左臂X = -0.36 * 亡.终倒;
      左臂Z = 0.24 * (1 - 亡.终倒) + 0.38 * 亡.蓄 + 0.92 * 亡.终倒;
      左肘X = -0.10 * (1 - 亡.终倒) - 0.24 * 亡.终倒;
      右臂X = -0.22 * 亡.终倒;
      右臂Z = -0.24 * (1 - 亡.终倒) - 0.38 * 亡.蓄 - 1.08 * 亡.终倒;
      右肘X = -0.10 * (1 - 亡.终倒) - 0.16 * 亡.终倒;
      左腿X = -0.14 * 亡.蓄 + 0.04 * 亡.终倒;
      左腿Z = 0.02 * (1 - 亡.终倒) + 0.16 * 亡.终倒;
      左膝X = 0.28 * 亡.蓄 + 0.10 * 亡.终倒;
      右腿X = -0.14 * 亡.蓄 - 0.06 * 亡.终倒;
      右腿Z = -0.02 * (1 - 亡.终倒) - 0.18 * 亡.终倒;
      右膝X = 0.28 * 亡.蓄 + 0.14 * 亡.终倒;
    } else if (是行走) {
      // 行走：双脚贴地轮流迈步，花鞋清晰抬脚落步，宽粉袖自然对摆
      const 步频 = 动作名 === '倒车' ? -4.8 : 5.4;
      const 相 = this.动作计时 * 步频;
      const 摆 = Math.sin(相);
      const 踏 = Math.abs(Math.sin(相));
      const 左抬 = Math.max(0, Math.sin(相 + Math.PI * 0.5));
      const 右抬 = Math.max(0, Math.sin(相 - Math.PI * 0.5));

      身浮Y = 0.036 * 踏;
      体仰X = 动作名 === '倒车' ? -0.05 : 0.08;
      体歪Z = 摆 * 0.045;
      体偏Y = -摆 * 0.07;

      头仰X = -体仰X * 0.5 + Math.sin(相 * 2) * 0.025;
      头歪Z = -摆 * 0.05 + this.当前歪头 * 0.35;
      头偏Y = 摆 * 0.04 + this.当前扭头 * 0.35;
      瞳看X = Math.sin(t * 0.9) * 0.16;

      左腿X = -摆 * 0.44;
      左膝X = Math.max(0, 左抬 * 0.56 + (摆 < 0 ? 0.14 : 0));
      左脚X = Math.max(-0.22, -左腿X * 0.52 - 左膝X * 0.65);

      右腿X = 摆 * 0.44;
      右膝X = Math.max(0, 右抬 * 0.56 + (摆 > 0 ? 0.14 : 0));
      右脚X = Math.max(-0.22, -右腿X * 0.52 - 右膝X * 0.65);

      左臂X = 摆 * 0.42;
      左臂Z = 0.24 + Math.abs(摆) * 0.04;
      左肘X = -0.18 - Math.max(0, -摆) * 0.22;

      右臂X = -摆 * 0.42;
      右臂Z = -0.24 - Math.abs(摆) * 0.04;
      右肘X = -0.18 - Math.max(0, 摆) * 0.22;
    } else {
      // 待机：稳稳双花鞋站地，轻缓呼吸微晃，偶有纸娃机械小歪头
      const 息 = Math.sin(t * 1.9);
      身浮Y = 0;
      躯干压Y = 1.0 + 息 * 0.012;
      体歪Z = Math.sin(t * 1.2) * 0.018;
      头歪Z = this.当前歪头;
      头偏Y = this.当前扭头;
      瞳看X = Math.sin(t * 0.85) * 0.26;
      左臂Z = 0.23 + 息 * 0.025;
      右臂Z = -0.23 - 息 * 0.025;
      左臂X = 0.04 + Math.sin(t * 1.4) * 0.025;
      右臂X = 0.04 - Math.sin(t * 1.4) * 0.025;
      左肘X = -0.10;
      右肘X = -0.10;
    }

    const 地高 = 获取局部地面高度(0, 0, 环境);
    this.身枢.position.set(0, Math.max(0, 地高 + 身浮Y * k), 0);
    this.身枢.rotation.set(体仰X, 体偏Y, 体歪Z);

    const 横展XZ = 躯干胖XZ / Math.sqrt(Math.max(0.7, 躯干压Y));
    this.躯干枢.scale.set(横展XZ, 躯干压Y, 横展XZ);

    this.头枢.rotation.set(头仰X, 头偏Y, 头歪Z);
    this.颈枢.rotation.set(0, 0, -体歪Z * 0.16);

    const 瞳限X = Math.max(-0.028, Math.min(0.028, 瞳看X * 0.042)) * k;
    const 瞳限Y = Math.max(-0.016, Math.min(0.016, 瞳看Y * 0.024)) * k;
    this.左目瞳枢.position.set(瞳限X, 瞳限Y, 0.027 * k);
    this.右目瞳枢.position.set(瞳限X, 瞳限Y, 0.027 * k);

    this.左上睑.rotation.x = -0.92 + Math.max(0, Math.min(1, 左闭)) * 0.80;
    this.右上睑.rotation.x = -0.92 + Math.max(0, Math.min(1, 右闭)) * 0.80;

    this.左臂枢.rotation.set(左臂X, 0, 左臂Z);
    this.左肘枢.rotation.set(左肘X, 0, 0);
    this.左手枢.rotation.z = Math.sin(t * 2.8) * 0.05;

    this.右臂枢.rotation.set(右臂X, 0, 右臂Z);
    this.右肘枢.rotation.set(右肘X, 0, 0);
    this.右手枢.rotation.z = -Math.sin(t * 2.8) * 0.05;

    this.左腿枢.rotation.set(左腿X, 0, 左腿Z);
    this.左膝枢.rotation.set(左膝X, 0, 0);
    this.左脚枢.rotation.set(左脚X, 0, 0);

    this.右腿枢.rotation.set(右腿X, 0, 右腿Z);
    this.右膝枢.rotation.set(右膝X, 0, 0);
    this.右脚枢.rotation.set(右脚X, 0, 0);
  }
}
