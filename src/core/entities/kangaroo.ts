import * as THREE from 'three';
import {
  获取车牌贴花纹理,
  二阶惯性弹簧,
} from '../entityShared.ts';
import {
  电驴规格,
  电驴骑手模型,
} from './riderBase.ts';

const _袋钩位置 = new THREE.Vector3();
const _袋左掌位置 = new THREE.Vector3();
const _袋右掌位置 = new THREE.Vector3();
const _袋手位置 = new THREE.Vector3();
const _袋钩四元 = new THREE.Quaternion();
const _袋左掌四元 = new THREE.Quaternion();
const _袋右掌四元 = new THREE.Quaternion();
const _袋手四元 = new THREE.Quaternion();
const _模型世界四元 = new THREE.Quaternion();
const _模型逆四元 = new THREE.Quaternion();

function 创建圆角块几何(宽: number, 高: number, 深: number, 圆角 = 0.018, 倒角 = 0.008): THREE.ExtrudeGeometry {
  const w = Math.max(0.004, 宽 - 倒角 * 2);
  const h = Math.max(0.004, 高 - 倒角 * 2);
  const d = Math.max(0.002, 深 - 倒角 * 2);
  const r = Math.min(圆角, w * 0.46, h * 0.46);
  const hw = w * 0.5;
  const hh = h * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: 倒角,
    bevelSize: 倒角,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -d * 0.5);
  return geo;
}

function 创建剖面节段几何(
  点组: [number, number][],
  径向段 = 14,
  x压 = 1.0,
  z压 = 1.0
): THREE.LatheGeometry {
  const pts = 点组.map(([y, r]) => new THREE.Vector2(Math.max(0, r), y));
  const geo = new THREE.LatheGeometry(pts, 径向段);
  if (x压 !== 1.0 || z压 !== 1.0) {
    geo.scale(x压, 1.0, z压);
  }
  geo.computeVertexNormals();
  return geo;
}

function 创建弧片几何(
  内径: number,
  外径: number,
  厚度: number,
  起角: number,
  终角: number,
  倒角 = 0.006
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 外径, 起角, 终角, false);
  shape.absarc(0, 0, 内径, 终角, 起角, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, 厚度 - 倒角 * 2),
    bevelEnabled: true,
    bevelThickness: 倒角,
    bevelSize: 倒角,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -(厚度 - 倒角 * 2) * 0.5);
  return geo;
}

function 创建弯指几何(
  点组: THREE.Vector3[],
  起半径: number,
  末半径: number,
  沿线段 = 8,
  径向段 = 7
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(点组);
  const frames = curve.computeFrenetFrames(沿线段, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= 沿线段; i++) {
    const u = i / 沿线段;
    const p = curve.getPointAt(u);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const r = 起半径 + (末半径 - 起半径) * u;
    for (let j = 0; j <= 径向段; j++) {
      const th = (j / 径向段) * Math.PI * 2;
      const cos = Math.cos(th);
      const sin = Math.sin(th);
      const nx = n.x * cos + b.x * sin;
      const ny = n.y * cos + b.y * sin;
      const nz = n.z * cos + b.z * sin;
      positions.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      normals.push(nx, ny, nz);
    }
  }

  const stride = 径向段 + 1;
  for (let i = 0; i < 沿线段; i++) {
    for (let j = 0; j < 径向段; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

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

export class 袋鼠单王模型 extends 电驴骑手模型 {
  private 挂袋挂点: THREE.Object3D = new THREE.Object3D();
  private 左手袋挂点: THREE.Object3D = new THREE.Object3D();
  private 右手袋挂点: THREE.Object3D = new THREE.Object3D();
  private 主塑料袋枢: THREE.Group = new THREE.Group();
  private 袋绳枢: THREE.Group = new THREE.Group();
  private 袋体下坠枢: THREE.Group = new THREE.Group();
  private 主袋基准尺 = 1.0;
  private 袋鼠首帧已同步 = false;
  private 手持袋弹簧 = new 二阶惯性弹簧(0, 144, 24);
  private 持袋手弹簧 = new 二阶惯性弹簧(0, 121, 22);
  private 袋缩放弹簧 = new 二阶惯性弹簧(1, 144, 24);
  private 袋绳倍弹簧 = new 二阶惯性弹簧(1, 144, 24);
  private 袋庆摆弹簧 = new 二阶惯性弹簧(0, 100, 20);
  private 手持袋平滑 = 0;
  private 持袋手平滑 = 0;
  private 袋缩放平滑 = 1.0;
  private 袋绳倍平滑 = 1.0;
  private 袋庆摆平滑 = 0;
  private 耳背倾弹簧 = new 二阶惯性弹簧(-0.14, 121, 22);
  private 耳张角弹簧 = new 二阶惯性弹簧(0.22, 121, 22);
  private 旗倾弹簧 = new 二阶惯性弹簧(-0.14, 121, 22);
  private 尾垂弹簧 = new 二阶惯性弹簧(0.12, 121, 22);
  private 尾摆幅弹簧 = new 二阶惯性弹簧(0.13, 121, 22);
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
      轨色: [0.18, 0.14, 0.10],
      烟色: [0.94, 0.84, 0.56],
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

    // 小电驴车身底盘、电池仓、防滑胶垫与圆润流线侧裙
    const 底踏板 = new THREE.Mesh(创建圆角块几何(0.46 * k, 0.10 * k, 0.94 * k, 0.045 * k, 0.014 * k), 材库.哑黑材);
    底踏板.position.set(0, 0.28 * k, 0.12 * k);
    底踏板.castShadow = true;
    this.车身骨架组.add(底踏板);

    const 电池腹箱 = new THREE.Mesh(创建圆角块几何(0.36 * k, 0.12 * k, 0.56 * k, 0.045 * k, 0.012 * k), 材库.轮胎材);
    电池腹箱.position.set(0, 0.20 * k, 0.08 * k);
    this.车身骨架组.add(电池腹箱);

    for (let i = -2; i <= 2; i++) {
      const 防滑肋 = new THREE.Mesh(创建圆角块几何(0.38 * k, 0.016 * k, 0.032 * k, 0.008 * k, 0.004 * k), 材库.轮胎材);
      防滑肋.position.set(0, 0.336 * k, (0.20 + i * 0.11) * k);
      this.车身骨架组.add(防滑肋);
    }

    const 座下壳 = new THREE.Mesh(创建圆角块几何(0.42 * k, 0.38 * k, 0.76 * k, 0.11 * k, 0.032 * k), 外卖黄材);
    座下壳.position.set(0, 0.52 * k, -0.34 * k);
    座下壳.castShadow = true;
    this.车身骨架组.add(座下壳);

    for (const sx of [-1, 1]) {
      const 侧边反光块 = new THREE.Mesh(创建圆角块几何(0.022 * k, 0.056 * k, 0.50 * k, 0.014 * k, 0.005 * k), 反光荧光材);
      侧边反光块.position.set(sx * 0.212 * k, 0.50 * k, -0.34 * k);
      this.车身骨架组.add(侧边反光块);
    }

    const 黑坐垫 = new THREE.Mesh(创建圆角块几何(0.36 * k, 0.12 * k, 0.56 * k, 0.085 * k, 0.028 * k), 材库.轮胎材);
    黑坐垫.position.set(0, 0.74 * k, -0.22 * k);
    黑坐垫.castShadow = true;
    this.车身骨架组.add(黑坐垫);

    const 坐垫明线 = new THREE.Mesh(创建圆角块几何(0.37 * k, 0.026 * k, 0.44 * k, 0.020 * k, 0.006 * k), 外卖黄材);
    坐垫明线.position.set(0, 0.71 * k, -0.22 * k);
    this.车身骨架组.add(坐垫明线);

    const 后挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.30 * k, 0.18 * k, 14, 1, false, -0.4, 2.2), 材库.哑黑材);
    后挡泥板.rotation.z = Math.PI / 2;
    后挡泥板.position.set(0, 0.28 * k, 规.后轴Z * k);
    this.车身骨架组.add(后挡泥板);

    const 黄牌照 = new THREE.Mesh(创建圆角块几何(0.22 * k, 0.11 * k, 0.02 * k, 0.012 * k, 0.004 * k), 黄车牌材);
    黄牌照.position.set(0, 0.39 * k, -0.94 * k);
    黄牌照.rotation.x = 0.22;
    this.车身骨架组.add(黄牌照);

    const 尾灯 = new THREE.Mesh(创建圆角块几何(0.22 * k, 0.08 * k, 0.06 * k, 0.026 * k, 0.010 * k), 尾灯红材);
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
    const 旗形 = new THREE.Shape();
    旗形.moveTo(0, 0.08 * k);
    旗形.quadraticCurveTo(0.12 * k, 0.06 * k, 0.25 * k, 0.015 * k);
    旗形.quadraticCurveTo(0.13 * k, -0.045 * k, 0, -0.08 * k);
    旗形.closePath();
    const 旗几 = new THREE.ExtrudeGeometry(旗形, {
      depth: 0.012 * k,
      bevelEnabled: true,
      bevelThickness: 0.004 * k,
      bevelSize: 0.004 * k,
      bevelSegments: 2,
    });
    旗几.rotateY(Math.PI / 2);
    const 三角旗 = new THREE.Mesh(旗几, 奶茶橙材);
    三角旗.position.set(-0.006 * k, 0.39 * k, 0);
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
    const 防烫银板 = new THREE.Mesh(创建圆角块几何(0.020 * k, 0.07 * k, 0.26 * k, 0.012 * k, 0.005 * k), 材库.亮银材);
    防烫银板.position.set(-0.275 * k, 0.30 * k, -0.73 * k);
    防烫银板.rotation.x = -0.12;
    this.车身骨架组.add(防烫银板);
    const 喷口挂点 = new THREE.Object3D();
    喷口挂点.position.set(-0.22 * k, 0.33 * k, -0.98 * k);
    this.车身骨架组.add(喷口挂点);
    this.尾气挂点组 = [喷口挂点];

    // 前挡泥板 + 圆润车头前脸围板 + 大灯银框 + 内侧杂物袋兜 + 车把外卖导航手机支架
    const 前挡泥板 = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * k, 0.28 * k, 0.16 * k, 14, 1, false, -0.6, 2.2), 外卖黄材);
    前挡泥板.rotation.z = Math.PI / 2;
    this.前叉减震组.add(前挡泥板);

    const 前脸壳 = new THREE.Mesh(创建圆角块几何(0.38 * k, 0.48 * k, 0.24 * k, 0.095 * k, 0.030 * k), 外卖黄材);
    前脸壳.position.set(0, 0.56 * k, 0.08 * k);
    前脸壳.castShadow = true;
    this.车头转向枢.add(前脸壳);

    const 前脸反光牌 = new THREE.Mesh(创建圆角块几何(0.26 * k, 0.10 * k, 0.03 * k, 0.022 * k, 0.006 * k), 材库.哑黑材);
    前脸反光牌.position.set(0, 0.42 * k, 0.195 * k);
    this.车头转向枢.add(前脸反光牌);

    const 内储物兜 = new THREE.Mesh(创建圆角块几何(0.30 * k, 0.16 * k, 0.08 * k, 0.030 * k, 0.012 * k), 材库.哑黑材);
    内储物兜.position.set(0, 0.54 * k, -0.045 * k);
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
    const 手机夹 = new THREE.Mesh(创建圆角块几何(0.095 * k, 0.165 * k, 0.022 * k, 0.014 * k, 0.005 * k), 材库.哑黑材);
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

    // 构建可无缝伸缩提手长度的四方形外卖塑料袋（挂车把与手甩共用同一只实体袋，彻底消除瞬隐瞬现）
    const 造四方外卖袋 = (尺寸: number) => {
      const 袋 = new THREE.Group();
      const 绳枢 = new THREE.Group();
      const 袋体枢 = new THREE.Group();
      const 绳高 = 0.15;

      // 扁平双侧塑料提手带（随出手力度平顺拉长变成流星锤长绳，回把时缩回）
      for (const sz of [-1, 1]) {
        const 提手带 = new THREE.Mesh(new THREE.BoxGeometry(0.032 * 尺寸, 绳高 * 尺寸, 0.014 * 尺寸), 塑料折边材);
        提手带.position.set(0, -绳高 * 0.5 * 尺寸, sz * 0.055 * 尺寸);
        绳枢.add(提手带);
      }
      const 提手顶环 = new THREE.Mesh(new THREE.BoxGeometry(0.042 * 尺寸, 0.024 * 尺寸, 0.13 * 尺寸), 塑料折边材);
      提手顶环.position.set(0, -0.012 * 尺寸, 0);
      袋.add(提手顶环, 绳枢, 袋体枢);

      const 颈部Y = -绳高 * 尺寸;
      // 束口小四方抓皱颈环
      const 扎口方领 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * 尺寸, 0.195 * 尺寸, 0.075 * 尺寸, 4), 塑料袋材);
      扎口方领.rotation.y = Math.PI / 4;
      扎口方领.position.set(0, 颈部Y - 0.03 * 尺寸, 0);
      袋体枢.add(扎口方领);

      // 飘出来的热敏纸外卖小票
      const 外卖小票 = new THREE.Mesh(new THREE.BoxGeometry(0.062 * 尺寸, 0.135 * 尺寸, 0.008 * 尺寸), 高光白材);
      外卖小票.position.set(0.115 * 尺寸, 颈部Y - 0.12 * 尺寸, 0.125 * 尺寸);
      外卖小票.rotation.set(0.18, 0.24, -0.28);
      袋体枢.add(外卖小票);

      // 四方形塑料方袋主体（平底、棱角分明、四面竖直微折角）
      const 袋体高 = 0.27 * 尺寸;
      const 袋中Y = 颈部Y - 0.065 * 尺寸 - 袋体高 * 0.5;
      const 四方袋壳 = new THREE.Mesh(new THREE.BoxGeometry(0.30 * 尺寸, 袋体高, 0.25 * 尺寸), 塑料袋材);
      四方袋壳.position.set(0, 袋中Y, 0);
      四方袋壳.castShadow = true;
      袋体枢.add(四方袋壳);

      // 方底压边折角底座（凸显四方形撑开装满盒饭的方袋轮廓）
      const 方底折边 = new THREE.Mesh(new THREE.BoxGeometry(0.32 * 尺寸, 0.036 * 尺寸, 0.27 * 尺寸), 塑料折边材);
      方底折边.position.set(0, 袋中Y - 袋体高 * 0.5 + 0.015 * 尺寸, 0);
      袋体枢.add(方底折边);

      // 四条棱角竖边折痕（让半透明四方体轮廓在各角度都犀利分明）
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const 棱折线 = new THREE.Mesh(new THREE.BoxGeometry(0.016 * 尺寸, 袋体高 * 0.98, 0.016 * 尺寸), 塑料折边材);
          棱折线.position.set(sx * 0.146 * 尺寸, 袋中Y, sz * 0.121 * 尺寸);
          袋体枢.add(棱折线);
        }
      }

      // 袋面明黄色配送招牌腰带贴条
      const 黄腰带标 = new THREE.Mesh(new THREE.BoxGeometry(0.304 * 尺寸, 0.056 * 尺寸, 0.254 * 尺寸), 外卖黄材);
      黄腰带标.position.set(0, 袋中Y + 0.01 * 尺寸, 0);
      袋体枢.add(黄腰带标);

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

      袋体枢.add(底层方饭盒, 上层红汤盒, 饮杯, 吸管);
      return { 袋, 绳枢, 袋体枢 };
    };

    // 车把钩挂点与左右掌抓取挂点 + 唯一连续实体的四方外卖袋（永不瞬隐瞬现）
    this.挂袋挂点 = new THREE.Object3D();
    this.挂袋挂点.position.set((规.车把半宽 - 0.02) * k, 把高Y, -0.01 * k);
    this.车头转向枢.add(this.挂袋挂点);

    this.左手袋挂点 = new THREE.Object3D();
    this.左手袋挂点.rotation.z = Math.PI;
    this.左手掌.add(this.左手袋挂点);

    this.右手袋挂点 = new THREE.Object3D();
    this.右手袋挂点.rotation.z = Math.PI;
    this.右手掌.add(this.右手袋挂点);

    this.主袋基准尺 = k * 1.08;
    const 袋构件 = 造四方外卖袋(this.主袋基准尺);
    this.主塑料袋枢 = 袋构件.袋;
    this.袋绳枢 = 袋构件.绳枢;
    this.袋体下坠枢 = 袋构件.袋体枢;
    this.模型组.add(this.主塑料袋枢);

    this.袋鼠首帧已同步 = false;
    this.手持袋弹簧.重置(0);
    this.持袋手弹簧.重置(0);
    this.袋缩放弹簧.重置(1.0);
    this.袋绳倍弹簧.重置(1.0);
    this.袋庆摆弹簧.重置(0);
    this.手持袋平滑 = 0;
    this.持袋手平滑 = 0;
    this.袋缩放平滑 = 1.0;
    this.袋绳倍平滑 = 1.0;
    this.袋庆摆平滑 = 0;
    this.耳背倾弹簧.重置(-0.14);
    this.耳张角弹簧.重置(0.22);
    this.旗倾弹簧.重置(-0.14);
    this.尾垂弹簧.重置(0.12);
    this.尾摆幅弹簧.重置(0.13);

    // 袋鼠流线躯干、收腰外卖黄工服、立领拉链、贴合肩鞍、反光条与圆角腰包
    const 臀 = new THREE.Mesh(new THREE.SphereGeometry(0.205 * k, 14, 12), 袋鼠毛材);
    臀.scale.set(1.08, 0.88, 1.02);
    this.骑手根组.add(臀);

    const 衣服身几 = 创建剖面节段几何(
      [
        [0.05 * k, 0.158 * k],
        [0.12 * k, 0.172 * k],
        [0.21 * k, 0.194 * k],
        [0.32 * k, 0.212 * k],
        [0.41 * k, 0.202 * k],
        [0.47 * k, 0.155 * k],
        [0.50 * k, 0.115 * k],
      ],
      16,
      1.10,
      0.86
    );
    const 衣服身 = new THREE.Mesh(衣服身几, 外卖黄材);
    衣服身.castShadow = true;
    this.上身枢.add(衣服身);

    const 衣服下摆环 = new THREE.Mesh(
      创建剖面节段几何(
        [
          [0.05 * k, 0.172 * k],
          [0.085 * k, 0.178 * k],
          [0.115 * k, 0.175 * k],
        ],
        16,
        1.10,
        0.87
      ),
      材库.哑黑材
    );
    this.上身枢.add(衣服下摆环);

    const 立领 = new THREE.Mesh(new THREE.CylinderGeometry(0.132 * k, 0.144 * k, 0.078 * k, 14, 1, true), 材库.哑黑材);
    立领.position.set(0, 0.49 * k, 0);
    this.上身枢.add(立领);

    const 前拉链条 = new THREE.Mesh(创建圆角块几何(0.022 * k, 0.36 * k, 0.018 * k, 0.008 * k, 0.004 * k), 材库.亮银材);
    前拉链条.position.set(0, 0.28 * k, 0.178 * k);
    this.上身枢.add(前拉链条);

    const 拉链头 = new THREE.Mesh(new THREE.CapsuleGeometry(0.010 * k, 0.018 * k, 4, 6), 材库.亮银材);
    拉链头.position.set(0, 0.44 * k, 0.184 * k);
    this.上身枢.add(拉链头);

    const 荧光胸条 = new THREE.Mesh(
      创建剖面节段几何(
        [
          [0.185 * k, 0.194 * k],
          [0.215 * k, 0.198 * k],
          [0.242 * k, 0.200 * k],
        ],
        16,
        1.11,
        0.88
      ),
      反光荧光材
    );
    this.上身枢.add(荧光胸条);

    const 荧光背竖条 = new THREE.Mesh(创建圆角块几何(0.056 * k, 0.25 * k, 0.020 * k, 0.016 * k, 0.005 * k), 反光荧光材);
    荧光背竖条.position.set(0, 0.30 * k, -0.176 * k);
    this.上身枢.add(荧光背竖条);

    const 黑护肩鞍 = new THREE.Mesh(
      创建剖面节段几何(
        [
          [0.37 * k, 0.216 * k],
          [0.415 * k, 0.212 * k],
          [0.465 * k, 0.164 * k],
        ],
        16,
        1.12,
        0.87
      ),
      材库.哑黑材
    );
    this.上身枢.add(黑护肩鞍);

    for (const sx of [-1, 1]) {
      const 肩甲球 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 12, 10), 材库.哑黑材);
      肩甲球.scale.set(1.05, 0.78, 0.96);
      肩甲球.position.set(sx * 0.215 * k, 0.405 * k, 0);
      this.上身枢.add(肩甲球);
    }

    const 胸袋徽 = new THREE.Mesh(创建圆角块几何(0.135 * k, 0.095 * k, 0.032 * k, 0.018 * k, 0.007 * k), 材库.哑黑材);
    胸袋徽.position.set(0.082 * k, 0.32 * k, 0.172 * k);
    this.上身枢.add(胸袋徽);

    // 快递小腰包（圆角曲面包体斜挂右腰间）
    const 小腰包 = new THREE.Mesh(创建圆角块几何(0.15 * k, 0.095 * k, 0.085 * k, 0.026 * k, 0.012 * k), 材库.轮胎材);
    小腰包.position.set(-0.14 * k, 0.12 * k, 0.155 * k);
    小腰包.rotation.y = -0.5;
    this.上身枢.add(小腰包);

    // 五段无缝渐变粗壮袋鼠大尾巴（带球形关节桥接与浅色腹面流线纹，弯曲零折痕）
    this.袋鼠尾段 = [];
    let 尾父: THREE.Object3D = this.骑手根组;
    const 尾半径列 = [0.106, 0.088, 0.068, 0.049, 0.032, 0.010];
    for (let i = 0; i < 5; i++) {
      const r0 = 尾半径列[i] * k;
      const r1 = 尾半径列[i + 1] * k;
      const 段长 = 0.185 * k;
      const 节 = new THREE.Group();
      节.position.set(0, i === 0 ? 0.01 * k : 0, i === 0 ? -0.17 * k : -段长 * 0.90);
      尾父.add(节);

      const 关节球 = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.96, 10, 8), 袋鼠毛材);
      节.add(关节球);

      const 尾段几 = 创建剖面节段几何(
        [
          [0, r0],
          [段长 * 0.5, (r0 + r1) * 0.52],
          [段长, r1],
        ],
        12,
        0.96,
        1.02
      );
      尾段几.rotateX(-Math.PI / 2);
      const 尾块 = new THREE.Mesh(尾段几, 袋鼠毛材);
      尾块.castShadow = true;
      节.add(尾块);

      const 腹面几 = 创建剖面节段几何(
        [
          [0.01 * k, r0 * 0.64],
          [段长 * 0.5, (r0 + r1) * 0.32],
          [段长 * 0.92, r1 * 0.66],
        ],
        10,
        0.95,
        0.85
      );
      腹面几.rotateX(-Math.PI / 2);
      const 尾底纹 = new THREE.Mesh(腹面几, 袋鼠肚材);
      尾底纹.position.y = -r0 * 0.34;
      节.add(尾底纹);

      if (i === 4) {
        const 尾梢球 = new THREE.Mesh(new THREE.SphereGeometry(r1 * 1.15, 8, 8), 袋鼠毛材);
        尾梢球.position.z = -段长;
        节.add(尾梢球);
      }

      this.袋鼠尾段.push(节);
      尾父 = 节;
    }

    // 夸张喜感袋鼠脑袋：大长嘴筒 + 圆角两颗白大门牙 + 弯弧急促粗眉 + 亮豆豆眼 + 亮黄头盔 + 曲面弧形黑檐 + 立体杯状大长耳
    const 头球 = new THREE.Mesh(new THREE.SphereGeometry(0.19 * k, 16, 14), 袋鼠毛材);
    头球.position.set(0, 0.16 * k, 0.01 * k);
    头球.castShadow = true;
    this.头部枢.add(头球);

    const 长嘴筒 = new THREE.Mesh(new THREE.CapsuleGeometry(0.092 * k, 0.14 * k, 6, 12), 袋鼠肚材);
    长嘴筒.rotation.x = Math.PI / 2 + 0.18;
    长嘴筒.position.set(0, 0.105 * k, 0.18 * k);
    this.头部枢.add(长嘴筒);

    const 黑鼻头 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 10, 8), 豆豆眼材);
    黑鼻头.scale.set(1.25, 0.85, 0.9);
    黑鼻头.position.set(0, 0.132 * k, 0.295 * k);
    this.头部枢.add(黑鼻头);

    const 笑嘴角 = new THREE.Mesh(new THREE.TorusGeometry(0.052 * k, 0.009 * k, 6, 12, Math.PI * 0.72), 豆豆眼材);
    笑嘴角.rotation.set(0.3, 0, Math.PI * 1.14);
    笑嘴角.position.set(0, 0.080 * k, 0.24 * k);
    this.头部枢.add(笑嘴角);

    // 标志性喜剧白大门牙两颗 + 弯眉
    for (const sx of [-1, 1]) {
      const 大门牙 = new THREE.Mesh(创建圆角块几何(0.025 * k, 0.036 * k, 0.017 * k, 0.006 * k, 0.004 * k), 大白牙材);
      大门牙.position.set(sx * 0.016 * k, 0.058 * k, 0.255 * k);
      大门牙.rotation.x = 0.15;
      this.头部枢.add(大门牙);

      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.037 * k, 10, 8), 豆豆眼材);
      豆眼.position.set(sx * 0.076 * k, 0.184 * k, 0.172 * k);
      this.头部枢.add(豆眼);

      const 眼高光 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * k, 6, 6), 高光白材);
      眼高光.position.set(sx * 0.086 * k, 0.198 * k, 0.200 * k);
      this.头部枢.add(眼高光);

      // 怕超时扣钱的弯弧急切粗眉
      const 眉弧线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.044 * k, 0.214 * k, 0.188 * k),
        new THREE.Vector3(sx * 0.076 * k, 0.232 * k, 0.190 * k),
        new THREE.Vector3(sx * 0.106 * k, 0.236 * k, 0.174 * k),
      ]);
      const 急眉毛 = new THREE.Mesh(new THREE.TubeGeometry(眉弧线, 10, 0.011 * k, 6, false), 材库.轮胎材);
      this.头部枢.add(急眉毛);

      const 颊窝 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 8, 8), 袋鼠肚材);
      颊窝.scale.set(1.15, 0.85, 0.72);
      颊窝.position.set(sx * 0.095 * k, 0.105 * k, 0.16 * k);
      this.头部枢.add(颊窝);
    }

    const 黄色头盔 = new THREE.Mesh(new THREE.SphereGeometry(0.222 * k, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 外卖黄材);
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
      new THREE.CylinderGeometry(0.228 * k, 0.228 * k, 0.095 * k, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      护目玻材
    );
    透明面罩.position.set(0, 0.195 * k, 0.01 * k);
    透明面罩.rotation.x = -0.24;
    this.头部枢.add(透明面罩);

    const 头盔帽檐几 = 创建弧片几何(0.195 * k, 0.305 * k, 0.022 * k, Math.PI * 0.16, Math.PI * 0.84, 0.006 * k);
    头盔帽檐几.rotateX(Math.PI / 2);
    const 头盔黑檐 = new THREE.Mesh(头盔帽檐几, 材库.哑黑材);
    头盔黑檐.position.set(0, 0.23 * k, 0.02 * k);
    头盔黑檐.rotation.x = 0.20;
    this.头部枢.add(头盔黑檐);

    // 立体杯状叶形袋鼠大耳朵穿过头盔两侧，带耳洞护圈与微凹浅色耳廓
    const 外耳几 = 创建剖面节段几何(
      [
        [0, 0.034 * k],
        [0.06 * k, 0.056 * k],
        [0.16 * k, 0.064 * k],
        [0.27 * k, 0.052 * k],
        [0.36 * k, 0.026 * k],
        [0.41 * k, 0.006 * k],
        [0.42 * k, 0],
      ],
      14,
      1.04,
      0.42
    );
    const 内耳几 = 创建剖面节段几何(
      [
        [0.04 * k, 0.020 * k],
        [0.11 * k, 0.036 * k],
        [0.21 * k, 0.040 * k],
        [0.30 * k, 0.028 * k],
        [0.35 * k, 0.008 * k],
        [0.36 * k, 0],
      ],
      12,
      0.95,
      0.34
    );

    const 造耳 = (sx: number, 耳组: THREE.Group) => {
      const 耳洞护圈 = new THREE.Mesh(new THREE.TorusGeometry(0.060 * k, 0.013 * k, 8, 14), 材库.哑黑材);
      耳洞护圈.rotation.x = Math.PI / 2;
      耳洞护圈.rotation.y = sx * 0.22;
      耳洞护圈.position.set(sx * 0.125 * k, 0.35 * k, -0.02 * k);
      this.头部枢.add(耳洞护圈);

      耳组.position.set(sx * 0.12 * k, 0.335 * k, -0.02 * k);
      耳组.rotation.z = -sx * 0.20;
      this.头部枢.add(耳组);

      const 外耳 = new THREE.Mesh(外耳几, 袋鼠毛材);
      外耳.rotation.y = -sx * 0.22;
      外耳.castShadow = true;
      const 内耳 = new THREE.Mesh(内耳几, 袋鼠肚材);
      内耳.rotation.y = -sx * 0.22;
      内耳.position.set(sx * 0.004 * k, 0.01 * k, 0.015 * k);
      耳组.add(外耳, 内耳);
    };
    this.左袋鼠耳 = new THREE.Group();
    this.右袋鼠耳 = new THREE.Group();
    造耳(1, this.左袋鼠耳);
    造耳(-1, this.右袋鼠耳);

    // 雕塑级流线袋鼠双臂 + 半指骑行手套 + 弧形握把五爪指 + 肌肉双腿与弓形袋鼠脚掌
    const 上臂节段几 = 创建剖面节段几何(
      [
        [0, 0.056 * k],
        [规.上臂长 * 0.28 * k, 0.066 * k],
        [规.上臂长 * 0.68 * k, 0.058 * k],
        [规.上臂长 * k, 0.048 * k],
      ],
      14,
      1.05,
      0.95
    );
    const 前臂节段几 = 创建剖面节段几何(
      [
        [0, 0.048 * k],
        [规.前臂长 * 0.30 * k, 0.056 * k],
        [规.前臂长 * 0.72 * k, 0.042 * k],
        [规.前臂长 * k, 0.035 * k],
      ],
      14,
      1.02,
      0.94
    );
    const 手套袖口几 = 创建剖面节段几何(
      [
        [-0.015 * k, 0.042 * k],
        [0.015 * k, 0.049 * k],
        [0.048 * k, 0.050 * k],
      ],
      12,
      1.12,
      0.78
    );

    const 装单臂 = (肩: THREE.Group, 肘: THREE.Group, 手: THREE.Group, sx: number) => {
      const 肩袖球 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 10, 10), 外卖黄材);
      肩.add(肩袖球);

      const 上臂柱 = new THREE.Mesh(上臂节段几, 外卖黄材);
      上臂柱.castShadow = true;
      肩.add(上臂柱);

      const 臂反光环 = new THREE.Mesh(new THREE.TorusGeometry(0.056 * k, 0.011 * k, 8, 16), 反光荧光材);
      臂反光环.rotation.x = Math.PI / 2;
      臂反光环.scale.set(1.06, 0.96, 1.0);
      臂反光环.position.y = 规.上臂长 * 0.74 * k;
      肩.add(臂反光环);

      const 肘关节包 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 10, 8), 外卖黄材);
      肘.add(肘关节包);

      const 前臂柱 = new THREE.Mesh(前臂节段几, 袋鼠毛材);
      前臂柱.castShadow = true;
      肘.add(前臂柱);

      const 半指手套 = new THREE.Mesh(手套袖口几, 材库.哑黑材);
      手.add(半指手套);

      const 拳背护片 = new THREE.Mesh(创建圆角块几何(0.076 * k, 0.032 * k, 0.022 * k, 0.012 * k, 0.005 * k), 材库.轮胎材);
      拳背护片.position.set(0, 0.048 * k, -0.026 * k);
      手.add(拳背护片);

      const 爪掌 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * k, 12, 10), 袋鼠肚材);
      爪掌.scale.set(1.16, 1.05, 0.72);
      爪掌.position.set(0, 0.044 * k, -0.002 * k);
      手.add(爪掌);

      // 四根弯曲抓握露指 + 对握大拇指（末端带球形指腹与小爪尖，顺着掌心+Z自然扣住车把）
      for (let fi = 0; fi < 4; fi++) {
        const fx = -sx * (-0.028 + fi * 0.019) * k;
        const 弯度 = 0.040 * k + (fi === 1 || fi === 2 ? 0.008 * k : 0);
        const 指节几 = 创建弯指几何(
          [
            new THREE.Vector3(fx, 0.068 * k, -0.008 * k),
            new THREE.Vector3(fx, 0.095 * k, -0.002 * k),
            new THREE.Vector3(fx, 0.106 * k, 弯度 * 0.55),
            new THREE.Vector3(fx, 0.082 * k, 弯度),
          ],
          0.0125 * k,
          0.0085 * k
        );
        手.add(new THREE.Mesh(指节几, 袋鼠肚材));

        const 指尖球 = new THREE.Mesh(new THREE.SphereGeometry(0.0085 * k, 6, 6), 袋鼠肚材);
        指尖球.position.set(fx, 0.082 * k, 弯度);
        手.add(指尖球);

        const 小爪尖 = new THREE.Mesh(new THREE.ConeGeometry(0.006 * k, 0.014 * k, 6), 豆豆眼材);
        小爪尖.position.set(fx, 0.076 * k, 弯度 + 0.004 * k);
        小爪尖.rotation.x = Math.PI * 0.68;
        手.add(小爪尖);
      }

      const 拇指几 = 创建弯指几何(
        [
          new THREE.Vector3(-sx * 0.038 * k, 0.032 * k, -0.006 * k),
          new THREE.Vector3(-sx * 0.056 * k, 0.058 * k, 0.012 * k),
          new THREE.Vector3(-sx * 0.042 * k, 0.072 * k, 0.034 * k),
        ],
        0.014 * k,
        0.009 * k
      );
      手.add(new THREE.Mesh(拇指几, 袋鼠肚材));

      const 拇指尖 = new THREE.Mesh(new THREE.SphereGeometry(0.009 * k, 6, 6), 袋鼠肚材);
      拇指尖.position.set(-sx * 0.042 * k, 0.072 * k, 0.034 * k);
      手.add(拇指尖);
    };
    装单臂(this.左肩枢, this.左肘枢, this.左手掌, 1);
    装单臂(this.右肩枢, this.右肘枢, this.右手掌, -1);

    const 大腿节段几 = 创建剖面节段几何(
      [
        [0, 0.088 * k],
        [规.大腿长 * 0.34 * k, 0.094 * k],
        [规.大腿长 * 0.72 * k, 0.074 * k],
        [规.大腿长 * k, 0.058 * k],
      ],
      14,
      0.92,
      1.12
    );
    大腿节段几.rotateX(Math.PI / 2);

    const 小腿节段几 = 创建剖面节段几何(
      [
        [0, 0.054 * k],
        [-规.小腿长 * 0.32 * k, 0.064 * k],
        [-规.小腿长 * 0.72 * k, 0.044 * k],
        [-规.小腿长 * k, 0.036 * k],
      ],
      14,
      0.96,
      1.06
    );

    const 护膝壳几 = 创建弧片几何(0.054 * k, 0.074 * k, 0.115 * k, -Math.PI * 0.42, Math.PI * 0.42, 0.007 * k);
    护膝壳几.rotateY(-Math.PI / 2);

    const 袋鼠足底几 = 创建剖面节段几何(
      [
        [-0.048 * k, 0.038 * k],
        [-0.01 * k, 0.054 * k],
        [0.055 * k, 0.056 * k],
        [0.115 * k, 0.048 * k],
        [0.145 * k, 0.022 * k],
      ],
      14,
      1.04,
      0.66
    );
    袋鼠足底几.rotateX(Math.PI / 2);

    const 装单腿 = (腿: THREE.Group, 膝: THREE.Group) => {
      const 髋关节球 = new THREE.Mesh(new THREE.SphereGeometry(0.086 * k, 12, 10), 材库.哑黑材);
      腿.add(髋关节球);

      const 大腿肉 = new THREE.Mesh(大腿节段几, 材库.哑黑材);
      大腿肉.castShadow = true;
      腿.add(大腿肉);

      const 膝盖球 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 材库.哑黑材);
      膝盖球.position.z = 规.大腿长 * k;
      腿.add(膝盖球);

      const 护膝甲 = new THREE.Mesh(护膝壳几, 材库.轮胎材);
      护膝甲.position.set(0, -0.005 * k, 规.大腿长 * 0.94 * k);
      腿.add(护膝甲);

      const 护膝银条 = new THREE.Mesh(创建圆角块几何(0.052 * k, 0.020 * k, 0.016 * k, 0.006 * k, 0.003 * k), 材库.亮银材);
      护膝银条.position.set(0, 0.018 * k, (规.大腿长 * 0.94 + 0.068) * k);
      腿.add(护膝银条);

      const 小腿肉 = new THREE.Mesh(小腿节段几, 袋鼠毛材);
      小腿肉.castShadow = true;
      膝.add(小腿肉);

      const 踝护圈 = new THREE.Mesh(new THREE.TorusGeometry(0.040 * k, 0.013 * k, 8, 12), 材库.哑黑材);
      踝护圈.rotation.x = Math.PI / 2;
      踝护圈.position.set(0, -规.小腿长 * 0.96 * k, 0.004 * k);
      膝.add(踝护圈);

      const 袋鼠足 = new THREE.Mesh(袋鼠足底几, 材库.轮胎材);
      袋鼠足.position.set(0, -规.小腿长 * k, 0.018 * k);
      袋鼠足.castShadow = true;
      膝.add(袋鼠足);

      const 黄色鞋边 = new THREE.Mesh(创建圆角块几何(0.112 * k, 0.018 * k, 0.175 * k, 0.045 * k, 0.005 * k), 外卖黄材);
      黄色鞋边.position.set(0, (-规.小腿长 - 0.022) * k, 0.066 * k);
      膝.add(黄色鞋边);

      for (let ti = -1; ti <= 1; ti++) {
        const 趾包 = new THREE.Mesh(new THREE.SphereGeometry(0.021 * k, 8, 8), 材库.轮胎材);
        趾包.scale.set(0.86, 0.74, 1.38);
        趾包.position.set(ti * 0.032 * k, (-规.小腿长 - 0.010) * k, 0.156 * k);
        膝.add(趾包);
      }
    };
    装单腿(this.左大腿枢, this.左小腿枢);
    装单腿(this.右大腿枢, this.右小腿枢);
  }

  protected 更新专属细节(态: {
    时间: number;
    增量: number;
    速度: number;
    加速中: boolean;
    是大喷: boolean;
    是双喷: boolean;
    是冲线: boolean;
    是嘲讽: boolean;
    是笑话: boolean;
    是跳舞: boolean;
    是飞天: boolean;
    是左攻: boolean;
    是右攻: boolean;
    是普攻: boolean;
    是攻击: boolean;
    攻向: number;
    攻相01: number;
    攻出击: number;
    攻离把度?: number;
    摆X: number;
    摆Z: number;
    是死亡: boolean;
    死倒度?: number;
    是吟唱: boolean;
    重创: { 激活: boolean; 震波: number };
  }) {
    const t = 态.时间;
    const dt = Math.max(0.001, Math.min(0.05, 态.增量 || 0.016));
    const 死度 = 态.死倒度 ?? (态.是死亡 ? 1 : 0);
    const 滑01 = (v: number) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };

    // 1. 同一只四方外卖袋：平时随车把惯性晃荡；出招/庆祝时从车把钩顺滑抓起到手上并拉长提手甩动，收招再顺滑放回钩上，绝不瞬隐瞬现
    this.挂袋挂点.rotation.set(态.摆X, 0, 态.摆Z);

    let 目标手持度 = 0;
    let 目标手侧 = this.持袋手平滑;
    if (态.是冲线) {
      目标手持度 = 1.0;
      目标手侧 = 0;
    } else if (态.是左攻 || 态.是右攻 || 态.是普攻) {
      目标手持度 = 态.攻相01 < 0.02
        ? 0
        : 态.攻相01 < 0.20
          ? 滑01((态.攻相01 - 0.02) / 0.18)
          : 态.攻相01 < 0.76
            ? 1.0
            : 态.攻相01 < 0.94
              ? 1 - 滑01((态.攻相01 - 0.76) / 0.18)
              : 0;
      目标手侧 = 态.是左攻 ? 0 : 1;
    }

    const 袋刚度 = 态.是攻击 ? 196 : 81;
    const 袋阻尼 = 态.是攻击 ? 28 : 18;

    if (!this.袋鼠首帧已同步 || this.手持袋平滑 < 0.025) {
      this.持袋手弹簧.重置(目标手侧);
      this.持袋手平滑 = 目标手侧;
    } else {
      this.持袋手平滑 = Math.max(0, Math.min(1, this.持袋手弹簧.更新(目标手侧, dt, 121, 22, 1.0)));
    }

    if (!this.袋鼠首帧已同步) this.手持袋弹簧.重置(目标手持度);
    this.手持袋平滑 = Math.max(
      0,
      Math.min(1, this.袋鼠首帧已同步 ? this.手持袋弹簧.更新(目标手持度, dt, 袋刚度, 袋阻尼, 1.0) : 目标手持度)
    );
    if (this.手持袋平滑 < 0.002 && 目标手持度 === 0) {
      this.手持袋平滑 = 0;
      this.手持袋弹簧.重置(0);
    }

    if (!this.袋鼠首帧已同步) this.袋庆摆弹簧.重置(态.是冲线 ? 1 : 0);
    this.袋庆摆平滑 = Math.max(0, Math.min(1, this.袋鼠首帧已同步 ? this.袋庆摆弹簧.更新(态.是冲线 ? 1 : 0, dt, 100, 20, 1.0) : (态.是冲线 ? 1 : 0)));
    this.左手袋挂点.rotation.z = Math.PI - this.袋庆摆平滑 * (Math.PI - 0.12);
    this.右手袋挂点.rotation.z = Math.PI;

    const 目标缩放 = 1.0 + (态.是冲线 ? 0.14 : 0.38) * this.手持袋平滑 + 0.24 * 态.攻出击 * this.手持袋平滑;
    const 目标绳倍 = 1.0 + (态.是冲线 ? 0.48 : 1.15) * this.手持袋平滑 + 0.40 * 态.攻出击 * this.手持袋平滑;
    if (!this.袋鼠首帧已同步) {
      this.袋缩放弹簧.重置(目标缩放);
      this.袋绳倍弹簧.重置(目标绳倍);
    }
    this.袋缩放平滑 = this.袋鼠首帧已同步 ? this.袋缩放弹簧.更新(目标缩放, dt, 144, 24, 2.2) : 目标缩放;
    this.袋绳倍平滑 = Math.max(0.85, this.袋鼠首帧已同步 ? this.袋绳倍弹簧.更新(目标绳倍, dt, 144, 24, 3.2) : 目标绳倍);

    this.模型组.updateWorldMatrix(true, false);
    this.挂袋挂点.updateWorldMatrix(true, false);
    this.左手袋挂点.updateWorldMatrix(true, false);
    this.右手袋挂点.updateWorldMatrix(true, false);

    this.模型组.getWorldQuaternion(_模型世界四元);
    _模型逆四元.copy(_模型世界四元).invert();

    this.挂袋挂点.getWorldPosition(_袋钩位置);
    this.模型组.worldToLocal(_袋钩位置);
    this.挂袋挂点.getWorldQuaternion(_袋钩四元);
    _袋钩四元.premultiply(_模型逆四元);

    this.左手袋挂点.getWorldPosition(_袋左掌位置);
    this.模型组.worldToLocal(_袋左掌位置);
    this.左手袋挂点.getWorldQuaternion(_袋左掌四元);
    _袋左掌四元.premultiply(_模型逆四元);

    this.右手袋挂点.getWorldPosition(_袋右掌位置);
    this.模型组.worldToLocal(_袋右掌位置);
    this.右手袋挂点.getWorldQuaternion(_袋右掌四元);
    _袋右掌四元.premultiply(_模型逆四元);

    _袋手位置.copy(_袋左掌位置).lerp(_袋右掌位置, this.持袋手平滑);
    _袋手四元.copy(_袋左掌四元).slerp(_袋右掌四元, this.持袋手平滑);

    const w = this.手持袋平滑;
    this.主塑料袋枢.visible = true;
    this.主塑料袋枢.position.copy(_袋钩位置).lerp(_袋手位置, w);
    if (w > 0.001 && w < 0.999) {
      const 抬弧 = Math.sin(w * Math.PI);
      this.主塑料袋枢.position.y += 抬弧 * 0.13 * this.主袋基准尺;
      this.主塑料袋枢.position.z += 抬弧 * 0.06 * this.主袋基准尺;
    }
    this.主塑料袋枢.quaternion.copy(_袋钩四元).slerp(_袋手四元, w);
    this.主塑料袋枢.scale.set(this.袋缩放平滑, this.袋缩放平滑, this.袋缩放平滑);
    this.袋绳枢.scale.set(1, this.袋绳倍平滑, 1);
    this.袋体下坠枢.position.y = -(this.袋绳倍平滑 - 1.0) * 0.15 * this.主袋基准尺;

    // 2. 袋鼠大耳朵（各动作切换间平顺俯仰张合 + 二次风摆）
    const 目标耳背倾 = 态.是死亡
      ? -0.14 - 0.18 * 死度
      : 态.是吟唱
        ? 0.24
        : 态.是大喷
          ? -1.18
          : 态.是双喷
            ? -0.88
            : 态.加速中
              ? -0.58
              : -0.14;
    const 目标耳张角 = 态.是死亡 ? 0.22 + 0.60 * 死度 : 态.是吟唱 ? 0.10 : 0.22;
    if (!this.袋鼠首帧已同步) {
      this.耳背倾弹簧.重置(目标耳背倾);
      this.耳张角弹簧.重置(目标耳张角);
    }
    const 耳背倾 = this.袋鼠首帧已同步 ? this.耳背倾弹簧.更新(目标耳背倾, dt, 121, 22, 2.5) : 目标耳背倾;
    const 耳张角 = this.袋鼠首帧已同步 ? this.耳张角弹簧.更新(目标耳张角, dt, 121, 22, 2.0) : 目标耳张角;

    const 耳抖 = 态.是死亡
      ? 0
      : 态.是吟唱
        ? Math.sin(t * 3.6) * 0.12
        : 态.是冲线
          ? Math.sin(t * 20) * 0.30
          : 态.是跳舞
            ? Math.sin(t * 8.4) * 0.28
            : 态.是笑话
              ? Math.sin(t * 14) * 0.24
              : 态.是嘲讽
                ? Math.sin(t * 10) * 0.16
                : Math.sin(t * 11) * 0.07;
    const 震耳 = !态.是死亡 && 态.重创.激活 ? 态.重创.震波 * 0.45 : 0;
    this.左袋鼠耳.rotation.set(耳背倾 + 耳抖, 0, -耳张角 + 震耳);
    this.右袋鼠耳.rotation.set(耳背倾 + (态.是吟唱 ? 耳抖 : -耳抖), 0, 耳张角 - 震耳);

    // 3. 保温箱上催单小黄旗
    const 目标旗倾 = 态.是死亡 ? -0.14 + 0.32 * 死度 : 态.是吟唱 ? -0.10 : 态.是大喷 ? -0.78 : 态.加速中 ? -0.48 : -0.14;
    if (!this.袋鼠首帧已同步) this.旗倾弹簧.重置(目标旗倾);
    const 旗倾 = this.袋鼠首帧已同步 ? this.旗倾弹簧.更新(目标旗倾, dt, 121, 22, 2.0) : 目标旗倾;
    const 旗摇Y = 态.是死亡 ? 0 : 态.是吟唱 ? Math.sin(t * 4.5) * 0.28 : Math.sin(t * 22) * 0.24;
    const 旗摇Z = 态.是死亡 ? (0.14 * (1 - 死度) + 0.22 * 死度) : 态.是吟唱 ? Math.cos(t * 3.8) * 0.12 : Math.cos(t * 17) * 0.14;
    this.催单小旗枢.rotation.set(旗倾, 旗摇Y, 旗摇Z);

    // 4. 袋鼠五节长尾巴（波浪平滑递传）
    const 目标尾垂 = 态.是死亡 ? (0.16 - 0.08 * 死度) : 态.是吟唱 ? 0.08 : 态.是大喷 ? -0.05 : 0.12;
    const 目标尾摆幅 = 态.是死亡 ? 0 : 态.是吟唱 ? 0.10 : (态.加速中 || 态.是跳舞 ? 0.20 : 0.13);
    if (!this.袋鼠首帧已同步) {
      this.尾垂弹簧.重置(目标尾垂);
      this.尾摆幅弹簧.重置(目标尾摆幅);
    }
    const 尾垂 = this.袋鼠首帧已同步 ? this.尾垂弹簧.更新(目标尾垂, dt, 121, 22, 1.5) : 目标尾垂;
    const 尾摆幅 = this.袋鼠首帧已同步 ? this.尾摆幅弹簧.更新(目标尾摆幅, dt, 121, 22, 1.0) : 目标尾摆幅;
    for (let i = 0; i < this.袋鼠尾段.length; i++) {
      const 尾 = this.袋鼠尾段[i];
      if (态.是死亡) {
        const 尾静角 = Math.sin(-i * 0.6) * 0.16;
        尾.rotation.set(尾垂, 尾静角 * (1 - 死度) + 0.12 * 死度, 0);
      } else {
        const 尾波X = 态.是吟唱 ? Math.sin(t * 3.0 + i * 0.5) * 0.10 : 态.是冲线 ? Math.sin(t * 18 + i) * 0.20 : 0;
        const 尾波Y = Math.sin(t * (态.是吟唱 ? 2.5 : 8) - i * 0.55) * 尾摆幅;
        尾.rotation.set(尾垂 + 尾波X, 尾波Y, 0);
      }
    }

    this.袋鼠首帧已同步 = true;
  }
}
