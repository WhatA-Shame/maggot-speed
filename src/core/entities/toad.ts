import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  发光着色,
  _临时向量,
  _临时向量2,
  _临时向量3,
  _临时四元数,
  _临时逆四元数,
  _临时模型四元数,
  _临时矩阵A,
  _临时矩阵B,
  _临时矩阵C,
  _临时欧拉,
  _负Y轴,
  计算三段侧踹阶段,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存蛙皮纹理: THREE.CanvasTexture | null = null;
function 获取蛙皮纹理(): THREE.CanvasTexture {
  if (缓存蛙皮纹理) return 缓存蛙皮纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // 丑黄色底色
  ctx.fillStyle = '#bfa529';
  ctx.fillRect(0, 0, 512, 512);
  // 深绿褐色斑点与疣斑
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 26;
    ctx.fillStyle = Math.random() > 0.5 ? '#534710' : '#383008';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // 疣粒外圈凸起反光圈
    ctx.strokeStyle = '#e6d35e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  缓存蛙皮纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙皮纹理.wrapS = THREE.RepeatWrapping;
  缓存蛙皮纹理.wrapT = THREE.RepeatWrapping;
  缓存蛙皮纹理.repeat.set(2, 2);
  缓存蛙皮纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙皮纹理;
}

let 缓存蛙眼纹理: THREE.CanvasTexture | null = null;
function 获取蛙眼纹理(): THREE.CanvasTexture {
  if (缓存蛙眼纹理) return 缓存蛙眼纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // 亮黄铜金色虹膜
  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 120);
  grad.addColorStop(0, '#ffe838');
  grad.addColorStop(0.65, '#c99614');
  grad.addColorStop(1, '#473105');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // 真实青蛙的横向黑色一字瞳孔
  ctx.fillStyle = '#0a0a0a';
  ctx.beginPath();
  ctx.ellipse(128, 128, 92, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // 湿润眼球高光
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 85, 20, 0, Math.PI * 2);
  ctx.fill();
  缓存蛙眼纹理 = new THREE.CanvasTexture(canvas);
  缓存蛙眼纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存蛙眼纹理;
}

// ------------------------------------------
// 1. 丑黄蛤蟆高精度实现 (塑形赖蛤蟆躯干 + 粗长肌肉后腿，绝不贴浮空泡泡球)
// ------------------------------------------
function 创建蛤蟆塑形躯干几何(k: number, 是肚皮: boolean): THREE.BufferGeometry {
  const 纵段 = 30;
  const 环段 = 32;
  const 位置: number[] = [];
  const uv坐标: number[] = [];
  const 索引: number[] = [];

  for (let i = 0; i <= 纵段; i++) {
    const s = i / 纵段; // 0 = 最前端嘴尖(+Z)，1 = 屁股尾椎(-Z)
    const z = (1.58 - s * 3.16) * k;
    const 端收 = Math.pow(Math.max(0.0001, Math.sin(s * Math.PI)), 0.54);

    // 宽扁大嘴头 -> 脖颈微收 -> 扁宽肥壮肚腹 -> 收尖下斜蛤蟆屁股，并在肩胯处自然隆起肌包衔接四肢
    const 头宽 = Math.exp(-Math.pow((s - 0.16) / 0.13, 2)) * 0.98;
    const 颈收 = -Math.exp(-Math.pow((s - 0.30) / 0.07, 2)) * 0.14;
    const 腹宽 = Math.exp(-Math.pow((s - 0.58) / 0.24, 2)) * 1.24;
    const 胯肩外扩 = Math.exp(-Math.pow((s - 0.76) / 0.11, 2)) * 0.18 + Math.exp(-Math.pow((s - 0.27) / 0.09, 2)) * 0.12;
    const 屁尖 = Math.max(0.18, 1.0 - Math.max(0, s - 0.72) * 1.85);
    const 半宽 = (0.28 + 头宽 + 颈收 + 腹宽 + (是肚皮 ? 0 : 胯肩外扩)) * 端收 * 屁尖 * k;

    // 扁嘴头部 -> 鼓脊驼背 -> 下斜尾骨屁股
    const 头顶高 = Math.exp(-Math.pow((s - 0.22) / 0.14, 2)) * 0.42;
    const 背弓高 = Math.exp(-Math.pow((s - 0.56) / 0.22, 2)) * 0.68;
    const 上高 = (0.14 + 头顶高 + 背弓高) * 端收 * k;
    const 下深 = (0.18 + Math.exp(-Math.pow((s - 0.54) / 0.28, 2)) * 0.32) * 端收 * k;
    const 中心Y = (0.34 + 0.18 * Math.exp(-Math.pow((s - 0.52) / 0.32, 2)) - Math.max(0, s - 0.72) * 0.28) * k;

    for (let j = 0; j <= 环段; j++) {
      const a = (j / 环段) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      let rx = cosA * 半宽;
      let ry = sinA >= 0 ? Math.pow(sinA, 0.85) * 上高 : -Math.pow(-sinA, 0.72) * 下深;

      if (sinA > 0) {
        // 眼窝后方隆起眉骨与耳后腺肉棱，直接塑在网格上，绝不单独贴泡泡球
        const 眼棱区 = Math.exp(-Math.pow((s - 0.20) / 0.08, 2)) * Math.exp(-Math.pow((Math.abs(cosA) - 0.55) / 0.26, 2));
        const 背棱区 = Math.exp(-Math.pow((s - 0.46) / 0.20, 2)) * Math.exp(-Math.pow((Math.abs(cosA) - 0.42) / 0.28, 2));
        const 皱皮 = Math.sin(s * 26 + cosA * 4) * 0.022 * k * sinA;
        ry += (眼棱区 * 0.16 + 背棱区 * 0.09) * k + 皱皮;
      }

      if (是肚皮) {
        // 贴合在胸腹下侧的浅黄肥肚皮壳：顶部微缩藏入体内，下腹微浮贴合
        if (sinA > 0.05) {
          rx *= 0.78;
          ry *= 0.55;
        } else {
          rx *= 0.88;
          ry = ry * 1.015 - 0.008 * k;
        }
      }

      位置.push(rx, 中心Y + ry, z);
      uv坐标.push(j / 环段, s * 1.5);
    }
  }

  for (let i = 0; i < 纵段; i++) {
    for (let j = 0; j < 环段; j++) {
      const a = i * (环段 + 1) + j;
      const b = a + 环段 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv坐标, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

function 创建肌肉腿段几何(长: number, 上粗: number, 肚粗: number, 下粗: number, 扁宽比 = 1.15): THREE.BufferGeometry {
  const 圆柱 = new THREE.CylinderGeometry(1, 1, 长, 16, 14);
  const pos = 圆柱.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // [-长/2, +长/2]，+长/2 为上端，-长/2 为下端
    const t = Math.max(0, Math.min(1, 0.5 - y / 长)); // 0=上端关节, 1=下端关节
    const 肌肚 = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const 半径 = 上粗 + (下粗 - 上粗) * t + 肚粗 * 肌肚;
    pos.setX(i, pos.getX(i) * 半径 * 扁宽比);
    pos.setZ(i, pos.getZ(i) * 半径);
  }
  圆柱.computeVertexNormals();
  return 圆柱;
}

const 融合段数 = 10;
const 融合环数 = 16;
const _融合P0 = new THREE.Vector3();
const _融合H = new THREE.Vector3();
const _融合K = new THREE.Vector3();
const _融合C1 = new THREE.Vector3();
const _融合C2 = new THREE.Vector3();
const _融合切线0 = new THREE.Vector3();
const _融合切线1 = new THREE.Vector3();
const _融合法线 = new THREE.Vector3();
const _融合副法 = new THREE.Vector3();
const _融合中心 = new THREE.Vector3();
const _融合旋转 = new THREE.Quaternion();
const _融合上参考 = new THREE.Vector3(0, 1, 0);
const _融合前参考 = new THREE.Vector3(0, 0, 1);

function 创建融合肉套网格(材质: THREE.Material): THREE.Mesh {
  const 顶点数 = (融合段数 + 1) * (融合环数 + 1);
  const 位置 = new Float32Array(顶点数 * 3);
  const uv = new Float32Array(顶点数 * 2);
  const 索引: number[] = [];

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    for (let j = 0; j <= 融合环数; j++) {
      const v = j / 融合环数;
      const idx = i * (融合环数 + 1) + j;
      uv[idx * 2] = v * 1.2;
      uv[idx * 2 + 1] = u * 1.4;
    }
  }
  for (let i = 0; i < 融合段数; i++) {
    for (let j = 0; j < 融合环数; j++) {
      const a = i * (融合环数 + 1) + j;
      const b = a + 融合环数 + 1;
      const c = a + 1;
      const d = b + 1;
      索引.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(位置, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(索引);
  const mesh = new THREE.Mesh(geo, 材质);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function 更新融合肉套网格(
  网格: THREE.Mesh,
  p0: THREE.Vector3,
  h: THREE.Vector3,
  k点: THREE.Vector3,
  k: number,
  是后腿: boolean
) {
  _融合C1.copy(h);
  _融合C2.copy(k点).sub(h).multiplyScalar(0.45).add(h);

  const posAttr = 网格.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  for (let i = 0; i <= 融合段数; i++) {
    const u = i / 融合段数;
    const inv = 1 - u;
    const b0 = inv * inv * inv;
    const b1 = 3 * inv * inv * u;
    const b2 = 3 * inv * u * u;
    const b3 = u * u * u;

    _融合中心.set(
      b0 * p0.x + b1 * _融合C1.x + b2 * _融合C2.x + b3 * k点.x,
      b0 * p0.y + b1 * _融合C1.y + b2 * _融合C2.y + b3 * k点.y,
      b0 * p0.z + b1 * _融合C1.z + b2 * _融合C2.z + b3 * k点.z
    );

    const d0 = 3 * inv * inv;
    const d1 = 6 * inv * u;
    const d2 = 3 * u * u;
    _融合切线1.set(
      d0 * (_融合C1.x - p0.x) + d1 * (_融合C2.x - _融合C1.x) + d2 * (k点.x - _融合C2.x),
      d0 * (_融合C1.y - p0.y) + d1 * (_融合C2.y - _融合C1.y) + d2 * (k点.y - _融合C2.y),
      d0 * (_融合C1.z - p0.z) + d1 * (_融合C2.z - _融合C1.z) + d2 * (k点.z - _融合C2.z)
    );
    if (_融合切线1.lengthSq() < 1e-8) {
      _融合切线1.copy(k点).sub(p0);
    }
    _融合切线1.normalize();

    if (i === 0) {
      _融合切线0.copy(_融合切线1);
      _融合法线.copy(_融合上参考).addScaledVector(_融合切线1, -_融合上参考.dot(_融合切线1));
      if (_融合法线.lengthSq() < 1e-4) {
        _融合法线.copy(_融合前参考).addScaledVector(_融合切线1, -_融合前参考.dot(_融合切线1));
      }
      _融合法线.normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
    } else {
      _融合旋转.setFromUnitVectors(_融合切线0, _融合切线1);
      _融合法线.applyQuaternion(_融合旋转);
      _融合法线.addScaledVector(_融合切线1, -_融合法线.dot(_融合切线1)).normalize();
      _融合副法.crossVectors(_融合法线, _融合切线1).normalize();
      _融合切线0.copy(_融合切线1);
    }

    const 肌肚 = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const rN = 是后腿
      ? (0.30 * inv + 0.19 * u + 0.15 * 肌肚) * k
      : (0.19 * inv + 0.10 * u + 0.04 * 肌肚) * k;
    const rB = 是后腿
      ? (0.36 * inv + 0.19 * u + 0.18 * 肌肚) * k
      : (0.22 * inv + 0.10 * u + 0.05 * 肌肚) * k;

    for (let j = 0; j <= 融合环数; j++) {
      const a = (j / 融合环数) * Math.PI * 2;
      const cosA = Math.cos(a) * rN;
      const sinA = Math.sin(a) * rB;
      const off = (i * (融合环数 + 1) + j) * 3;
      arr[off] = _融合中心.x + _融合法线.x * cosA + _融合副法.x * sinA;
      arr[off + 1] = _融合中心.y + _融合法线.y * cosA + _融合副法.y * sinA;
      arr[off + 2] = _融合中心.z + _融合法线.z * cosA + _融合副法.z * sinA;
    }
  }

  posAttr.needsUpdate = true;
  网格.geometry.computeVertexNormals();
}

export class 丑黄蛤蟆模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 躯干肉体组: THREE.Group = new THREE.Group();
  private 喉囊: THREE.Mesh | null = null;
  private 舌头: THREE.Mesh | null = null;
  private 眼球左: THREE.Group | null = null;
  private 眼球右: THREE.Group | null = null;
  private 节肢群: {
    根: THREE.Group;
    大腿骨节: THREE.Group;
    大腿: THREE.Group;
    融合肉套: THREE.Mesh;
    膝盖: THREE.Group;
    小腿: THREE.Mesh;
    蹼脚: THREE.Group;
    基准偏角: number;
    是左: boolean;
    是后腿: boolean;
    基准X: number;
    基准Z: number;
    锚点X: number;
    跨度X: number;
    抬升Y: number;
    基准小腿长: number;
  }[] = [];
  // 真正的三维空间动态残影队列（在世界/模型空间留下的随时间渐隐的脚印残影，绝非死贴在脚底的板子）
  private 残影队列: {
    mesh: THREE.Group;
    存活时间: number;
    寿命: number;
    材质: THREE.MeshBasicMaterial;
  }[] = [];
  private 残影采样计时: number = 0;
  private 仪表针: THREE.Mesh | null = null;
  private 惯性 = new 角色惯性器();
  private 直立进度: number = 0;
  private 爬行相位: number = 0;
  private 奔跑相位: number = 0;

  constructor() {
    super('frog', '丑黄蛤蟆', '');
    this.参数 = {
      身体缩放: 1.0,
      基础步频: 12,
      关节粗细: 0.13,
      脓包密度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '身体缩放', 名称: '体型大小', 类型: '数字', 最小值: 0.6, 最大值: 1.8, 步长: 0.1, 默认值: 1.0 },
      { 键: '基础步频', 名称: '爬行步频', 类型: '数字', 最小值: 4, 最大值: 30, 步长: 1, 默认值: 12 },
      { 键: '关节粗细', 名称: '节肢粗细', 类型: '数字', 最小值: 0.06, 最大值: 0.24, 步长: 0.01, 默认值: 0.13 },
    ];
  }

  构建() {
    this.躯干 = new THREE.Group();
    this.躯干肉体组 = new THREE.Group();
    this.躯干.add(this.躯干肉体组);
    this.模型组.add(this.躯干);

    const k = (this.参数.身体缩放 || 1.0) * 0.76;

    // 1. 连贯塑形的扁宽赖蛤蟆身子（宽扁大嘴头 + 收窄脖颈 + 肥壮肚子 + 下斜尖屁股，绝非单椭圆）
    const 身体材质 = new THREE.MeshStandardMaterial({
      map: 获取蛙皮纹理(),
      color: 0xd4be36,
      roughness: 0.68,
      metalness: 0.08,
    });
    const 身体 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, false), 身体材质);
    身体.castShadow = true;
    this.躯干肉体组.add(身体);

    // 贴合在腹底的浅黄软肚皮
    const 肚皮 = new THREE.Mesh(创建蛤蟆塑形躯干几何(k, true), 粗糙着色(0xf5e888));
    this.躯干肉体组.add(肚皮);

    // 2. 宽扁大嘴缝、鼻孔、扁贴喉囊与搞笑长粉舌
    const 嘴唇几何 = new THREE.TorusGeometry(0.76 * k, 0.048 * k, 8, 24, Math.PI);
    const 嘴唇 = new THREE.Mesh(嘴唇几何, 粗糙着色(0x4b3f0e));
    嘴唇.rotation.x = Math.PI / 2;
    嘴唇.scale.set(1.06, 0.72, 1.0);
    嘴唇.position.set(0, 0.34 * k, 1.12 * k);
    this.躯干肉体组.add(嘴唇);

    const 舌头几何 = new THREE.BoxGeometry(0.30 * k, 0.05 * k, 0.82 * k);
    this.舌头 = new THREE.Mesh(舌头几何, 光滑着色(0xff5588));
    this.舌头.position.set(0, 0.33 * k, 1.48 * k);
    this.舌头.rotation.x = 0.15;
    this.舌头.visible = false;
    this.躯干肉体组.add(this.舌头);

    for (const sx of [-0.18, 0.18]) {
      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 6, 6), 粗糙着色(0x1a1604));
      鼻孔.position.set(sx * k, 0.50 * k, 1.44 * k);
      this.躯干肉体组.add(鼻孔);
    }

    // 3. 嵌在眉骨眼窝里的大眼珠（非浮空泡泡）
    for (const sx of [-0.52, 0.52]) {
      const 眼组 = new THREE.Group();
      眼组.position.set(sx * k, 0.76 * k, 0.88 * k);

      const 眼眶 = new THREE.Mesh(new THREE.SphereGeometry(0.34 * k, 12, 10), 粗糙着色(0x9a8620));
      眼眶.scale.set(1.0, 0.76, 1.06);
      眼组.add(眼眶);

      const 眼球 = new THREE.Mesh(
        new THREE.SphereGeometry(0.27 * k, 16, 16),
        new THREE.MeshStandardMaterial({ map: 获取蛙眼纹理(), roughness: 0.12, metalness: 0.08 })
      );
      眼球.rotation.y = sx > 0 ? 0.3 : -0.3;
      眼球.position.set(0, 0.04 * k, 0.08 * k);
      眼组.add(眼球);

      const 上眼皮 = new THREE.Mesh(new THREE.TorusGeometry(0.27 * k, 0.068 * k, 6, 12, Math.PI), 粗糙着色(0x6c5d10));
      上眼皮.position.set(0, 0.10 * k, 0.08 * k);
      上眼皮.rotation.x = -0.32;
      眼组.add(上眼皮);

      this.躯干肉体组.add(眼组);
      if (sx < 0) this.眼球左 = 眼组;
      else this.眼球右 = 眼组;
    }

    // 4. 扁贴下巴底部的软喉囊（平时微贴下巴，喷气鼓起绝不成圆球）
    const 喉囊几何 = new THREE.SphereGeometry(0.30 * k, 16, 12);
    喉囊几何.scale(1.18, 0.42, 0.92);
    this.喉囊 = new THREE.Mesh(
      喉囊几何,
      new THREE.MeshStandardMaterial({
        color: 0xf7eb8c,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.喉囊.position.set(0, 0.18 * k, 0.98 * k);
    this.躯干肉体组.add(this.喉囊);

    // 5. 紧凑鞍座与气压表
    const 鞍座 = new THREE.Mesh(new THREE.BoxGeometry(0.76 * k, 0.11 * k, 0.68 * k), 金属着色(0x333333));
    鞍座.position.set(0, 0.96 * k, -0.14 * k);
    const 靠背 = new THREE.Mesh(new THREE.BoxGeometry(0.76 * k, 0.42 * k, 0.10 * k), 金属着色(0x333333));
    靠背.position.set(0, 1.18 * k, -0.44 * k);
    靠背.rotation.x = -0.25;
    const 绑带 = new THREE.Mesh(new THREE.BoxGeometry(0.84 * k, 0.05 * k, 0.84 * k), 粗糙着色(0x6b3f17));
    绑带.position.set(0, 0.93 * k, -0.14 * k);
    const 表盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * k, 0.10 * k, 0.08 * k, 12), 金属着色(0xd4af37));
    表盘.rotation.x = Math.PI / 3;
    表盘.position.set(0.42 * k, 1.00 * k, 0.30 * k);
    this.仪表针 = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.08 * k, 0.01 * k), 发光着色(0xff2200, 1.5));
    this.仪表针.position.set(0.42 * k, 1.03 * k, 0.31 * k);
    this.躯干肉体组.add(鞍座, 靠背, 绑带, 表盘, this.仪表针);

    // 6. 四条实时变形连体青蛙腿（去掉硬插接骨桥与关节球，用连体融合肉套从躯干肩胯直连到大腿与膝盖，怎么转怎么抬都严丝合缝）
    this.节肢群 = [];
    const 足位 = [
      { x: -0.64, z: 0.72, 锚x: -0.34, 角: 0.24, 左: true, 序号: 0, 后: false },
      { x: 0.64, z: 0.72, 锚x: 0.34, 角: -0.24, 左: false, 序号: 1, 后: false },
      { x: -0.74, z: -0.82, 锚x: -0.38, 角: 0.28, 左: true, 序号: 2, 后: true },
      { x: 0.74, z: -0.82, 锚x: 0.38, 角: -0.28, 左: false, 序号: 3, 后: true },
    ];
    const 蛙皮材 = 身体材质;
    const 蛙腹肉色 = 粗糙着色(0xf3e896);
    const 蹼膜肉材 = 粗糙着色(0xb5a024);

    for (const c of 足位) {
      const 是后腿 = c.后;
      const 根 = new THREE.Group();
      根.position.set(c.x * k, (是后腿 ? 0.44 : 0.42) * k, c.z * k);
      根.rotation.y = c.角;

      const 大腿骨节 = new THREE.Group();
      根.add(大腿骨节);

      const 大腿组 = new THREE.Group();
      大腿骨节.add(大腿组);

      const 跨度X = (c.左 ? -1 : 1) * (是后腿 ? 1.38 : 0.84) * k;
      const 抬升Y = (是后腿 ? 0.58 : 0.30) * k;

      // 连体实时变形肉套：从躯干内壁无缝过渡到大腿肌肉直抵膝盖，彻底消除大腿根割裂感
      const 融合肉套 = 创建融合肉套网格(蛙皮材);
      this.躯干.add(融合肉套);

      // 膝关节球严格匹配末端半径，平滑衔接更修长顺滑的小腿
      const 膝盖 = new THREE.Group();
      膝盖.position.set(跨度X, 抬升Y, 0);
      const 膝接缝 = new THREE.Mesh(
        new THREE.SphereGeometry((是后腿 ? 0.19 : 0.10) * k, 10, 10),
        蛙皮材
      );
      膝盖.add(膝接缝);
      大腿组.add(膝盖);

      // 修长纤细的青蛙小腿（比大腿更长更细，彻底告别粗短小腿）
      const 基准小腿长 = (是后腿 ? 1.86 : 1.18) * k;
      const 小腿几何 = 是后腿
        ? 创建肌肉腿段几何(基准小腿长, 0.16 * k, 0.065 * k, 0.095 * k, 1.0)
        : 创建肌肉腿段几何(基准小腿长, 0.10 * k, 0.03 * k, 0.065 * k, 1.0);
      const 肌肉小腿 = new THREE.Mesh(小腿几何, 蛙皮材);
      肌肉小腿.position.set(0, -基准小腿长 / 2, 0);
      膝盖.add(肌肉小腿);

      // 四指宽蹼大脚掌（后脚蹼极大宽厚）
      const 蹼脚组 = new THREE.Group();
      蹼脚组.position.set(0, -基准小腿长, 0);

      const 踝接缝 = new THREE.Mesh(new THREE.SphereGeometry((是后腿 ? 0.105 : 0.07) * k, 8, 8), 蛙皮材);
      踝接缝.position.y = 0.06 * k;
      蹼脚组.add(踝接缝);

      const 蹼大小 = 是后腿 ? 1.46 : 0.90;
      const 蹼膜 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 * k * 蹼大小, 0.45 * k * 蹼大小, 0.04 * k, 8, 1, false, -Math.PI / 3, (Math.PI * 2) / 3),
        蹼膜肉材
      );
      蹼膜.position.set(0, 0.02 * k, 0.22 * k * 蹼大小);
      蹼脚组.add(蹼膜);

      const 趾角度 = [-0.65, -0.22, 0.22, 0.65];
      for (const a of 趾角度) {
        const 趾长 = (0.42 + Math.abs(a) * 0.1) * k * 蹼大小;
        const 趾 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.046 * k * 蹼大小, 0.036 * k * 蹼大小, 趾长, 6),
          蛙皮材
        );
        趾.rotation.x = Math.PI / 2;
        趾.rotation.z = a;
        趾.position.set(Math.sin(a) * (趾长 / 2), 0.03 * k, Math.cos(a) * (趾长 / 2));
        const 吸盘 = new THREE.Mesh(new THREE.SphereGeometry(0.065 * k * 蹼大小, 8, 6), 蛙腹肉色);
        吸盘.position.set(Math.sin(a) * 趾长, 0.03 * k, Math.cos(a) * 趾长);
        蹼脚组.add(趾, 吸盘);
      }

      膝盖.add(蹼脚组);
      this.躯干.add(根);

      this.节肢群.push({
        根,
        大腿骨节,
        大腿: 大腿组,
        融合肉套,
        膝盖,
        小腿: 肌肉小腿,
        蹼脚: 蹼脚组,
        基准偏角: c.角,
        是左: c.左,
        是后腿,
        基准X: c.x,
        基准Z: c.z,
        锚点X: c.锚x,
        跨度X,
        抬升Y,
        基准小腿长,
      });
    }

    // 7. 三维空间动态残影队列
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xffd23a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 影膜 = new THREE.Mesh(new THREE.CylinderGeometry(0.54 * k, 0.60 * k, 0.03 * k, 8, 1, false, -Math.PI / 3, (Math.PI * 2) / 3), 材);
      影膜.position.set(0, 0.02 * k, 0.24 * k);
      残影组.add(影膜);
      残影组.visible = false;
      this.模型组.add(残影组);
      this.标记非导出特效(残影组);
      this.残影队列.push({ mesh: 残影组, 存活时间: 999, 寿命: 0.32, 材质: 材 });
    }

    // 8. 尾气挂点绑在屁股末端躯干上
    this.尾气挂点组 = [];
    for (const sx of [-0.38, 0.38]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx * k, 0.40 * k, -1.42 * k);
      this.躯干肉体组.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 9. 四只蹼脚漂移触点
    this.漂移触点组 = [];
    this.节肢群.forEach((腿, idx) => {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.015 * k, 0.16 * k);
      腿.蹼脚.add(触点);
      this.漂移触点组.push({
        键后缀: 'frog-' + idx,
        挂点: 触点,
        贴地: true,
        宽: 腿.是后腿 ? 0.34 : 0.20,
        轨色: [0.36, 0.42, 0.12],
        烟色: [0.64, 0.68, 0.28],
        烟起大: 腿.是后腿 ? 1.2 : 0.85,
        烟终大: 腿.是后腿 ? 3.3 : 2.3,
        烟频: 腿.是后腿 ? 34 : 20,
        烟浓: 0.42,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    });
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    this.动作计时 += 增量;
    const t = this.动作计时;
    const k = (this.参数.身体缩放 || 1.0) * 0.76;
    const 惯性态 = this.惯性.更新(时间, 增量, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 惯性态.有效速度;
    this.模型组.scale.set(1, 1, 1);
    this.躯干.rotation.set(0, 0, 0);
    this.躯干.position.set(0, 0, 0);
    this.躯干肉体组.scale.set(1, 1, 1);

    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是冲线 = this.当前动作 === '庆祝';
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;

    if (this.仪表针) {
      const 针静 = 亡态 ? 1 - 亡态.倒 : 1;
      const 针颤幅 = Math.min(0.45, 0.06 + (有效速 / 60) * 0.39);
      this.仪表针.rotation.z = Math.sin(时间 * 12) * 针颤幅 * 针静 + (有效速 / 60) * 2.2;
    }
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候动作 = 是嘲讽 || 是笑话 || 是跳舞;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 0.72) / 0.72;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 收蓄 = Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.5), 踹相.扭胯度 * (1 - 踹相.蹬腿度));
    const 击浪 = 踹相.蹬腿度;
    const 普攻蓄 = 是普攻 && 捣相 < 0.28 ? Math.sin((捣相 / 0.28) * Math.PI) : 0;
    const 普攻突 = 是普攻 && 捣相 >= 0.24 && 捣相 <= 0.78 ? Math.sin(((捣相 - 0.24) / 0.54) * Math.PI) : 0;
    const 重创 = this.步进重创状态(增量);

    this.更新攻击轨迹(是捣乱, 攻向, 捣相, 0x84cc16, 0xf43f5e, 1.56 * k, 0.74 * k, 0.20);

    if (this.喉囊) {
      if (重创.激活) {
        const 气 = 1.0 + 重创.扁压 * 0.92 + Math.abs(重创.震波) * 0.22;
        this.喉囊.scale.set(气 * 1.15, 气 * 0.82, 气);
      } else if (亡态) {
        const 气 = 1.0 + 0.20 * 亡态.蓄 + 0.18 * 亡态.终倒;
        this.喉囊.scale.set(气, Math.max(0.46, 1.0 + 0.12 * 亡态.蓄 - 0.54 * 亡态.终倒), 1.0 + 0.12 * 亡态.终倒);
      } else if (是吟唱) {
        const 咒鼓 = 1.38 + Math.sin(t * 7.5) * 0.22;
        this.喉囊.scale.set(咒鼓,咒鼓 * 1.24, 咒鼓);
      } else if (是普攻) {
        const 吸鼓 = 1.0 + 普攻蓄 * 0.52 + 普攻突 * 0.65;
        this.喉囊.scale.set(吸鼓, 吸鼓 * 1.16, 吸鼓);
      } else if (this.当前动作 === '大加速' || this.当前动作 === '中加速') {
        const 爆气 = 1.25 + Math.sin(时间 * 30) * 0.10;
        this.喉囊.scale.set(爆气, 爆气 * 1.15, 爆气);
      } else if (是飞天) {
        const 气球 = 1.46 + Math.sin(t * 14) * 0.12;
        this.喉囊.scale.set(气球, 气球 * 1.18, 气球);
      } else if (是冲线) {
        const 欢气 = 1.32 + Math.sin(t * 10) * 0.12;
        this.喉囊.scale.set(欢气, 欢气 * 1.15, 欢气);
      } else if (this.当前动作 === '急停') {
        this.喉囊.scale.set(1.15, 0.65, 1.15);
      } else {
        const 呼吸 = 1.0 + Math.sin(时间 * 4.8) * 0.15;
        this.喉囊.scale.set(呼吸, 呼吸 * 1.10, 呼吸);
      }
    }

    if (this.眼球左 && this.眼球右) {
      if (重创.激活) {
        const 暴凸 = 1.0 + 重创.扁压 * 0.85;
        this.眼球左.scale.set(暴凸 * (重创.推向 > 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球右.scale.set(暴凸 * (重创.推向 < 0 ? 1.2 : 0.9), 暴凸 * 1.25, 暴凸);
        this.眼球左.position.y = (0.76 + 重创.包络 * 0.26 + Math.sin(t * 42) * 0.08) * k;
        this.眼球右.position.y = (0.76 + 重创.包络 * 0.18 - Math.sin(t * 42) * 0.08) * k;
      } else if (亡态) {
        const d = 亡态.终倒;
        const 蓄 = 亡态.蓄;
        this.眼球左.scale.set(1 + 0.18 * d + 0.12 * 蓄, 1 - 0.58 * d + 0.18 * 蓄, 1);
        this.眼球右.scale.set(1 - 0.25 * d + 0.12 * 蓄, 1 - 0.65 * d + 0.18 * 蓄, 1);
        this.眼球左.position.y = (0.76 + 0.04 * 蓄 - 0.10 * d) * k;
        this.眼球右.position.y = (0.76 + 0.04 * 蓄 - 0.14 * d) * k;
      } else {
        this.眼球左.scale.set(1, 1, 1);
        this.眼球右.scale.set(1, 1, 1);
        const 眼晃 = Math.sin(时间 * 18) * 0.04 * k;
        this.眼球左.position.y = 0.76 * k + 眼晃;
        this.眼球右.position.y = 0.76 * k - 眼晃;
      }
      const 眼震权 = 亡态 ? 1 - 亡态.倒 : 1;
      this.眼球左.rotation.z = Math.sin(时间 * 12) * 0.12 * 眼震权 + (重创.激活 ? 重创.震波 * 0.45 : 0);
      this.眼球右.rotation.z = -Math.sin(时间 * 12) * 0.12 * 眼震权 + (重创.激活 ? -重创.震波 * 0.45 : 0);
    }

    if (this.舌头) {
      const 吐舌 = 重创.激活 || 是复位 || 是普攻 || (亡态 !== null && 亡态.终倒 > 0.05) || 是笑话 || 有效速 > 18 || this.当前动作 === '大加速' || this.当前动作 === '中加速' || this.当前动作 === '失控' || 是捣乱 || 是飞天 || 是冲线;
      this.舌头.visible = 吐舌;
      if (吐舌) {
        if (重创.激活) {
          this.舌头.rotation.x = 0.48 + 重创.震波 * 0.35;
          this.舌头.rotation.y = 重创.推向 * 0.85 * 重创.包络;
          this.舌头.scale.set(1.3, 1.3, 1.45 + 重创.包络 * 0.9);
        } else if (亡态) {
          const d = 亡态.终倒;
          this.舌头.rotation.x = 0.35 * d;
          this.舌头.rotation.y = 0.58 * d;
          this.舌头.scale.set(1 + 0.15 * d, 1 - 0.20 * d, 0.35 + 1.10 * d);
        } else if (是普攻) {
          this.舌头.rotation.x = -0.05;
          this.舌头.rotation.y = 0;
          this.舌头.scale.set(1.32, 1.32, 0.8 + 普攻突 * 2.15);
        } else if (是捣乱) {
          this.舌头.rotation.x = 0.06;
          this.舌头.rotation.y = 攻向 * (0.48 + 击浪 * 0.58);
          this.舌头.scale.set(1.25, 1.25, 1.2 + 击浪 * 1.25);
        } else if (是飞天) {
          this.舌头.rotation.x = -0.22 + Math.sin(t * 24) * 0.42;
          this.舌头.rotation.y = Math.cos(t * 18) * 0.55;
          this.舌头.scale.set(1.0, 1.0, 1.15 + Math.sin(t * 22) * 0.3);
        } else {
          this.舌头.rotation.x = 0.2 + Math.sin(时间 * 36) * 0.35;
          this.舌头.rotation.y = Math.cos(时间 * 26) * 0.28;
          this.舌头.scale.set(1.0, 1.0, 1.0 + Math.sin(时间 * 30) * 0.4);
        }
      }
    }

    const 静止动作 = this.当前动作 === '待机' || 是死亡 || 是吟唱 || 是等候动作 || this.当前动作 === '眩晕';
    const 正在运动 = this.当前动作 !== '待机' && (有效速 > 0.5 || !静止动作) && !是飞天 && !是捣乱 && !是普攻 && !是冲线 && !是复位 && !是死亡 && !是吟唱;
    const 侧偏 = 惯性态.有效侧偏 * 0.85;
    let 摆幅 = 正在运动 ? Math.max(0.45, Math.min(1.05, 0.52 + 有效速 / 48)) : 0.08;

    // 触发小加速、中加速、大加速、庆祝或吟唱时抬起直立；平时前进与巡航全程四肢趴地爬行
    const 安全增量 = Math.max(0.001, Math.min(0.08, 增量));
    const 是大喷 = this.当前动作 === '大加速';
    const 是连喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 是喷火加速 = 是小喷 || 是连喷 || 是大喷;
    const 目标直立 = 是喷火加速 || 是冲线 || 是吟唱 ? 1.0 : 0.0;
    const 过渡速度 = 目标直立 > this.直立进度 ? 7.2 : 5.8;
    this.直立进度 += (目标直立 - this.直立进度) * (1 - Math.exp(-过渡速度 * 安全增量));
    if (Math.abs(目标直立 - this.直立进度) < 0.002) this.直立进度 = 目标直立;
    const u = Math.max(0, Math.min(1, this.直立进度));
    const uS = u * u * (3 - 2 * u);

    // 平时前进与巡航采用高频青蛙跳跃步态（前后对称连蹦带跳）；触发加速时直立奔跑
    const 步频倍率 = Math.max(0.4, (this.参数.基础步频 || 12) / 12);
    const 跳跃频率 = 正在运动
      ? Math.min(72.0, (16.5 + 有效速 * 1.28) * 步频倍率)
      : 3.2;
    this.爬行相位 += 安全增量 * 跳跃频率;

    const 档位加频 = 是大喷 ? 17.0 : 是连喷 ? 10.0 : 是小喷 ? 4.0 : 0;
    const 奔跑频率 = Math.min(68.0, (19.0 + 有效速 * 0.46 + 档位加频) * 步频倍率);
    this.奔跑相位 += 安全增量 * 奔跑频率;

    switch (this.当前动作) {
      case '待机':
        if (!正在运动) {
          this.躯干.position.y = Math.sin(时间 * 3.0) * 0.025;
          this.躯干.rotation.y = Math.sin(时间 * 1.15) * 0.16;
          this.躯干.rotation.z = Math.cos(时间 * 0.85) * 0.03;
          摆幅 = 0;
        }
        break;
      case '嘲讽': {
        this.躯干.position.y = 0.03 + Math.sin(t * 6.2) * 0.04;
        this.躯干.rotation.x = -0.10;
        this.躯干.rotation.y = Math.sin(t * 3.1) * 0.24;
        if (this.喉囊) {
          const 鼓 = 1.15 + Math.sin(t * 6.2) * 0.30;
          this.喉囊.scale.set(鼓,鼓 * 1.15, 鼓);
        }
        if (this.眼球左 && this.眼球右) {
          this.眼球左.position.y = (0.76 + Math.sin(t * 12) * 0.08) * k;
          this.眼球右.position.y = (0.76 - Math.sin(t * 12) * 0.08) * k;
        }
        摆幅 = 0.22;
        break;
      }
      case '笑话': {
        this.躯干.position.y = 0.04 + Math.abs(Math.sin(t * 9.5)) * 0.08;
        this.躯干.rotation.z = Math.sin(t * 9.5) * 0.14;
        if (this.舌头) {
          this.舌头.visible = true;
          this.舌头.scale.set(1.15, 1.0, 0.7 + Math.abs(Math.sin(t * 12)) * 0.8);
          this.舌头.rotation.y = Math.cos(t * 10) * 0.42;
        }
        摆幅 = 0.38;
        break;
      }
      case '跳舞': {
        const 跳 = Math.abs(Math.sin(t * 7.2));
        this.躯干.position.y = 跳 * 0.22 * k;
        this.躯干.rotation.y = Math.sin(t * 3.6) * 0.48;
        this.躯干.rotation.z = Math.sin(t * 7.2) * 0.18;
        this.躯干.rotation.x = -0.08 - 跳 * 0.12;
        摆幅 = 0.30;
        break;
      }
      case '左拐':
      case '右拐':
        摆幅 = 0.88;
        break;
      case '急停':
        this.躯干.rotation.x = -Math.exp(-t * 5) * Math.sin(t * 14) * 0.40;
        this.躯干肉体组.scale.z = 0.84;
        this.躯干肉体组.scale.y = 0.78;
        this.躯干.position.y = 0.02;
        摆幅 = 0.05;
        break;
      case '眩晕':
        this.躯干.rotation.z = Math.sin(t * 7) * 0.52;
        this.躯干.rotation.x = Math.cos(t * 5) * 0.32;
        摆幅 = 0.22;
        break;
      case '小加速':
        if (this.喉囊) this.喉囊.scale.set(1.18, 1.24, 1.18);
        this.躯干肉体组.scale.z = 1.10;
        摆幅 = 1.05;
        break;
      case '中加速':
        if (this.喉囊) this.喉囊.scale.set(1.25, 1.32, 1.25);
        this.躯干肉体组.scale.z = 1.18;
        this.躯干肉体组.scale.y = 0.95;
        摆幅 = 1.15;
        break;
      case '大加速':
        if (this.喉囊) this.喉囊.scale.set(1.34, 1.40, 1.34);
        this.躯干肉体组.scale.z = 1.24;
        this.躯干肉体组.scale.y = 0.92;
        摆幅 = 1.25;
        break;
      case '失控': {
        const 震 = Math.exp(-t * 5);
        this.躯干肉体组.scale.y = 0.65 + (1 - 震) * 0.35;
        this.躯干肉体组.scale.x = 1.28 - (1 - 震) * 0.28;
        this.躯干.rotation.z = Math.sin(t * 32) * 震 * 0.62;
        this.躯干.position.y = 0.16 + Math.abs(Math.sin(t * 22)) * 0.34;
        break;
      }
      case '庆祝': {
        const 欢跳 = Math.abs(Math.sin(t * 6.2));
        this.躯干.rotation.x = 0.08 * uS - 0.36 * (1 - uS) - 欢跳 * 0.08;
        this.躯干.rotation.y = Math.sin(t * 5.2) * 0.36;
        this.躯干.rotation.z = Math.sin(t * 9.5) * 0.14;
        this.躯干.position.y = (0.12 + 欢跳 * 0.72) * k;
        摆幅 = 0;
        break;
      }
      case '滞空': {
        this.躯干.position.y = (环境?.飞行高度 || 1.05) * k + Math.sin(t * 4.5) * 0.16 * k;
        this.躯干.rotation.x = -0.18 + Math.sin(t * 5.2) * 0.10;
        this.躯干.rotation.z = Math.cos(t * 4.2) * 0.14;
        this.躯干肉体组.scale.set(1.06, 1.12, 1.04);
        摆幅 = 0;
        break;
      }
      case '左攻击':
      case '右攻击': {
        this.躯干.position.y = 0.08 * k + (0.14 * 踹相.抬腿度 + 0.22 * 击浪) * k;
        this.躯干.position.x = (-攻向 * 0.14 * 踹相.扭胯度 + 攻向 * 0.26 * 击浪) * k;
        this.躯干.rotation.z = 攻向 * (0.16 * 踹相.扭胯度 + 0.34 * 击浪);
        this.躯干.rotation.y = 攻向 * (-0.18 * 踹相.扭胯度 + 0.46 * 击浪);
        this.躯干.rotation.x = -0.10 * 击浪;
        摆幅 = 0;
        break;
      }
      case '普通攻击': {
        // 向正前方猛扑吐舌暴咬
        this.躯干.position.z = (-0.24 * 普攻蓄 + 0.72 * 普攻突) * k;
        this.躯干.position.y = (0.04 + 0.22 * 普攻突) * k;
        this.躯干.rotation.x = -0.20 * 普攻蓄 + 0.26 * 普攻突;
        this.躯干肉体组.scale.set(1 + 0.14 * 普攻蓄 - 0.10 * 普攻突, 1 - 0.12 * 普攻蓄 + 0.10 * 普攻突, 1 - 0.14 * 普攻蓄 + 0.32 * 普攻突);
        摆幅 = 0;
        break;
      }
      case '死亡': {
        const 蓄 = 亡态!.蓄;
        const d = 亡态!.终倒;
        const 弹 = 亡态!.弹;
        this.躯干.position.y = (0.09 * 蓄 + 0.02 * d + 0.06 * 弹) * k;
        this.躯干.rotation.z = -0.10 * 蓄 + 0.28 * d;
        this.躯干.rotation.x = -0.14 * 蓄 + 0.12 * d;
        this.躯干肉体组.scale.set(
          1 - 0.08 * 蓄 + 0.32 * d + 0.08 * 弹,
          1 + 0.12 * 蓄 - 0.44 * d - 0.08 * 弹,
          1 - 0.06 * 蓄 + 0.18 * d
        );
        摆幅 = 0;
        break;
      }
      case '吟唱': {
        // 直立抬头望天，前爪高举朝天吟唱召唤
        const 晃 = Math.sin(t * 2.6);
        this.躯干.position.y = (0.10 + Math.sin(t * 3.8) * 0.06) * k;
        this.躯干.rotation.x = -0.12;
        this.躯干.rotation.z = 晃 * 0.10;
        this.躯干.rotation.y = Math.sin(t * 1.9) * 0.16;
        摆幅 = 0;
        break;
      }
      case '复活': {
        // 抛物线飞回跑道中间再肚皮拍地摔扁、打嗝弹起复位（绝不原地瞬移）
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          if (!环境) {
            this.躯干.position.x = -1.75 * k * (1 - e);
            this.躯干.position.y = Math.sin(p * Math.PI) * 1.75 * k;
          }
          this.躯干.rotation.x = 0.28 + Math.sin(p * Math.PI) * 0.24;
          this.躯干.rotation.z = Math.sin(p * Math.PI * 2) * 0.24;
          this.躯干.rotation.y = (1 - e) * 0.42;
          this.躯干肉体组.scale.set(0.88, 1.18, 0.94);
        } else if (位 < 0.84) {
          const s = Math.sin(((位 - 0.68) / 0.16) * Math.PI);
          this.躯干.position.y = -0.05 * k * s;
          this.躯干肉体组.scale.set(1 + s * 0.52, Math.max(0.48, 1 - s * 0.48), 1 + s * 0.42);
          if (this.喉囊) this.喉囊.scale.set(1 + s * 0.65, 1 + s * 0.35, 1 + s * 0.65);
        } else {
          const b = Math.sin(((位 - 0.84) / 0.16) * Math.PI);
          this.躯干.position.y = b * 0.44 * k;
          this.躯干.rotation.x = -b * 0.26;
          this.躯干肉体组.scale.set(1 - b * 0.14, 1 + b * 0.22, 1 - b * 0.10);
          if (this.喉囊) this.喉囊.scale.set(1 + b * 0.55, 1 + b * 0.65, 1 + b * 0.55);
        }
        摆幅 = 0;
        break;
      }
    }

    const 跳动强度 = 正在运动 ? 摆幅 : 0;
    const 跳正弦 = Math.sin(this.爬行相位);
    const 跳余弦 = Math.cos(this.爬行相位);
    const 腾空跃度 = 跳正弦 > 0 ? Math.pow(跳正弦, 0.72) : 0;
    const 前爪正弦 = Math.sin(this.爬行相位 + 0.45);
    const 前爪余弦 = Math.cos(this.爬行相位 + 0.45);
    const 前爪腾空 = 前爪正弦 > 0 ? Math.pow(前爪正弦, 0.72) : 0;

    if (this.当前动作 !== '急停' && 正在运动) {
      const 跳跃起伏 = 腾空跃度 * 0.76 * k * 跳动强度 * (1 - uS);
      const 直立跑颠 = Math.abs(Math.sin(this.奔跑相位)) * 0.44 * k * uS;
      this.躯干.position.y += 跳跃起伏 + 直立跑颠;
      this.躯干.rotation.x += (-跳余弦 * 0.18 - 腾空跃度 * 0.14) * 跳动强度 * (1 - uS);
    }

    // 喷火直立：托起躯干让大嘴鼻孔正对着天，身子狂野扭摆
    const 直立仰角 = -Math.PI * 0.48 * uS + Math.sin(this.奔跑相位 * 2) * 0.04 * uS;
    this.躯干.position.y += 3.82 * k * uS;
    this.躯干.position.z += 0.35 * k * uS;
    this.躯干.rotation.x += 直立仰角;
    this.躯干.rotation.z += Math.sin(this.奔跑相位) * 0.19 * uS;
    this.躯干.rotation.y += Math.sin(this.奔跑相位) * 0.15 * uS;

    // 离心惯性畸变（带防侧翻限幅与防穿地抬升，漂移歪身子时肚皮、嘴巴和低侧脚掌绝不钻地）
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;
    const 仰角护栏 = 1 - 0.80 * uS;
    const 惯性侧倾 = Math.max(-0.34, Math.min(0.34, 离心 * 0.22 - 侧偏 * 0.16 + 震 * 0.09)) * (1 - 0.45 * uS);
    this.躯干.rotation.z += 惯性侧倾;
    this.躯干.rotation.y += Math.max(-0.38, Math.min(0.38, 侧偏 * 0.30 - 离心 * 0.10)) * (1 - 0.45 * uS);
    this.躯干.rotation.x += Math.max(-0.22, Math.min(0.22, -纵拉 * 0.14 + Math.abs(离心) * 0.06)) * 仰角护栏;
    this.躯干.position.x += Math.max(-0.36 * k, Math.min(0.36 * k, 离心 * 0.16 + 震 * 0.06));
    this.躯干.position.y += Math.max(0, 垂压 * 0.14) * (1 - 0.55 * uS);

    const 跳压高 = 跳动强度 > 0 ? (1 - uS) * (腾空跃度 * 0.06 - (1 - 腾空跃度) * 0.06) : 0;
    const 肉压宽 = Math.max(0.76, Math.min(1.42, 1.0 + Math.abs(离心) * 0.18 - 垂压 * 0.22 - 纵拉 * 0.14 - 跳压高 * 0.5));
    const 肉压高 = Math.max(0.68, Math.min(1.32, 1.0 - Math.abs(离心) * 0.14 + 垂压 * 0.26 - Math.max(0, 纵拉) * 0.10 + 跳压高));
    const 肉拉长 = Math.max(0.74, Math.min(1.44, 1.0 + 纵拉 * 0.20 + 跳压高 * 0.6));
    this.躯干肉体组.scale.set(
      this.躯干肉体组.scale.x * 肉压宽,
      this.躯干肉体组.scale.y * 肉压高,
      this.躯干肉体组.scale.z * 肉拉长
    );
    this.躯干肉体组.position.set(
      Math.max(-0.18 * k, Math.min(0.18 * k, (离心 + 震 * 0.55) * 0.07)),
      Math.max(0, 垂压 * 0.04),
      纵拉 * 0.05
    );
    const 肉体侧滚 = Math.max(-0.16, Math.min(0.16, -(离心 * 0.14 + 震 * 0.08))) * (1 - 0.5 * uS);
    this.躯干肉体组.rotation.set(0, 0, 肉体侧滚);

    // 【重创！受击形变：惨变青蛙大饼 + 横向扭甩剧震】
    if (重创.激活) {
      this.躯干肉体组.scale.x *= 1 + 重创.扁压 * 0.58;
      this.躯干肉体组.scale.y *= Math.max(0.46, 1 - 重创.扁压 * 0.46);
      this.躯干肉体组.scale.z *= 1 + 重创.扁压 * 0.42;
      this.躯干.rotation.z += -重创.推向 * 0.58 * 重创.包络 + 重创.震波 * 0.24;
      this.躯干.rotation.y += 重创.推向 * 0.46 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.28 * k * 重创.包络;
      this.躯干.position.y += 重创.包络 * 0.24 * k;
    }

    // 漂移/歪身子防躯干穿地：按身体倾斜后的最低侧翼与前后缘反推安全离地高度
    const 是否腾空 = !!环境?.是否腾空 || (是复位 && 复相 < 0.68);
    const 总侧倾角 = this.躯干.rotation.z + this.躯干肉体组.rotation.z;
    const 侧倾弧度 = Math.abs(总侧倾角);
    if (uS < 0.85 && !是飞天 && !是否腾空) {
      const 倾斜低侧X = 总侧倾角 >= 0 ? -1.15 * k : 1.15 * k;
      const 中心地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 低侧地高 = 获取局部地面高度(this.躯干.position.x + 倾斜低侧X, this.躯干.position.z, 环境);
      const 鼻尖地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z + 1.25 * k, 环境);
      const 尾端地高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z - 1.25 * k, 环境);
      const 躯干地面顶 = Math.max(中心地高, 低侧地高, 鼻尖地高, 尾端地高);
      const 侧倾下沉 = 1.28 * k * 肉压宽 * Math.sin(侧倾弧度);
      const 俯仰下沉 = 1.35 * k * Math.sin(Math.min(0.45, Math.abs(this.躯干.rotation.x)));
      const 躯干安全底高 = 躯干地面顶 + (0.08 * k + 侧倾下沉 + 俯仰下沉) * (1 - uS * 0.7);
      if (this.躯干.position.y < 躯干安全底高) {
        this.躯干.position.y = 躯干安全底高;
      }
    }

    for (const 喷口 of this.尾气挂点组) {
      喷口.rotation.x = 1.35 * uS;
    }

    if (this.眼球左 && this.眼球右) {
      this.眼球左.position.x = -0.52 * k + 离心 * 0.07 * k + 震 * 0.04 * k - (重创.激活 ? 重创.扁压 * 0.22 * k : 0);
      this.眼球右.position.x = 0.52 * k + 离心 * 0.07 * k + 震 * 0.04 * k + (重创.激活 ? 重创.扁压 * 0.22 * k : 0);
    }
    if (this.喉囊) {
      this.喉囊.position.x = 离心 * 0.08 * k + (重创.激活 ? 重创.推向 * 重创.震波 * 0.14 * k : 0);
    }

    // 【真三维矩阵IK反向运动学 + 实时连体变形腿根：平时跳跃式连蹦带跳，喷火直立狂野大步跨】
    const 纵向加速度 = 环境?.纵向加速度 || 0;
    const 横向过载 = 环境?.横向过载 || 0;

    this.躯干.updateMatrix();
    this.躯干肉体组.updateMatrix();

    this.节肢群.forEach((腿, i) => {
      const 奔跑腿相 = this.奔跑相位 + (腿.是左 ? 0 : Math.PI);
      const 奔跑正弦 = Math.sin(奔跑腿相);
      const 奔跑余弦 = Math.cos(奔跑腿相);
      const 奔跑抬起 = 奔跑正弦 > 0 ? Math.pow(奔跑正弦, 0.65) : 0;
      const 奔跑蹬地 = 奔跑正弦 <= 0 ? (-奔跑正弦) : 0;
      const 前迈高踢 = Math.max(0, -奔跑余弦);

      const 腿侧向 = 腿.是左 ? 1 : -1;
      const 是倾斜低侧 = (总侧倾角 > 0.03 && 腿.是左) || (总侧倾角 < -0.03 && !腿.是左);
      const 抗压上抬Z = 是倾斜低侧
        ? (腿.是左 ? -1 : 1) * Math.min(0.32, 侧倾弧度 * 0.72) * (1 - uS)
        : 0;
      const 跳跃摆角 = 腿.是后腿
        ? (0.18 * 腾空跃度 - 0.34 * 跳余弦) * Math.min(0.45, 跳动强度 * 0.42)
        : (-0.32 * 前爪余弦) * Math.min(0.42, 跳动强度 * 0.38);
      const 根Y = 腿.基准偏角 + 腿侧向 * 跳跃摆角 - 侧偏 * 0.16;

      腿.根.position.set(腿.基准X * k, (腿.是后腿 ? 0.44 : 0.42) * k, 腿.基准Z * k);

      const 腿攻侧 = 腿.基准X * 攻向 > 0;
      if (是飞天) {
        const 划动 = Math.sin(t * 17 + i * 1.65);
        _临时欧拉.set(划动 * 0.35, 根Y, (腿.是左 ? -0.35 : 0.35) + Math.cos(t * 14 + i) * 0.25, 'XYZ');
        腿.根.quaternion.setFromEuler(_临时欧拉);
        腿.大腿骨节.quaternion.identity();
        腿.大腿.rotation.set(划动 * 0.42, 0, (腿.是左 ? -0.25 : 0.25) + Math.cos(t * 15 + i) * 0.32);
      } else if (是捣乱) {
        if (腿攻侧) {
          // 第一步抬腿折膝 -> 第二步扭胯把脚掌对准左右 -> 第三步膝盖伸直侧踹出去
          const 前折 = 踹相.抬腿度 * (1 - 踹相.扭胯度 * 0.25);
          _临时欧拉.set(-0.62 * 前折, 根Y + 攻向 * (0.28 * 踹相.抬腿度 - 0.72 * 踹相.扭胯度 + 0.52 * 踹相.蹬腿度), 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(
            -0.55 * 踹相.抬腿度 + 0.42 * 踹相.蹬腿度,
            0,
            (腿.是左 ? 1 : -1) * (-0.52 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.18 * 踹相.扭胯度 + 0.58 * 踹相.蹬腿度)
          );
        } else {
          _临时欧拉.set(0, 根Y, 0, 'XYZ');
          腿.根.quaternion.setFromEuler(_临时欧拉);
          腿.大腿骨节.quaternion.identity();
          腿.大腿.rotation.set(0, 0, 0);
        }
      } else if (腿.是后腿) {
        _临时欧拉.set(0, 根Y, 抗压上抬Z, 'XYZ');
        const 爬行根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 摆Leg = 是冲线 || 是吟唱;
        const 庆跳 = 是冲线 ? Math.abs(Math.sin(t * 6.2)) : 0;
        const 吟摆 = 是吟唱 ? Math.sin(t * 2.8 + (腿.是左 ? 0 : Math.PI)) * 0.10 : 0;
        // 直立狂野大跨步或冲线直立双腿欢跳/吟唱站稳：膝盖往身体两侧打开
        const 摆腿角X = 是吟唱 ? -0.18 + 吟摆 : 是冲线 ? -0.32 - 庆跳 * 0.36 : -0.42 - 0.62 * 奔跑抬起 + 0.32 * 奔跑余弦;
        const 膝外拢Y = (腿.是左 ? 0.24 : -0.24) + 侧偏 * 0.18;
        _临时欧拉.set(摆腿角X, 膝外拢Y, -侧偏 * 0.14, 'YXZ');
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立根四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行根四元).slerp(直立根四元, uS * 0.25);
        _临时四元数.copy(爬行根四元).slerp(直立根四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        const 直立外张Z = (腿.是左 ? 1 : -1) * (摆Leg ? 0.96 - 庆跳 * 0.18 : 1.22 - 0.34 * 奔跑抬起);
        const 跳跃大腿Z = (腿.是左 ? -0.22 : 0.22) + (腿.是左 ? 0.34 : -0.34) * 腾空跃度 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (跳余弦 * 跳动强度 * 0.18),
          0,
          (1 - uS) * 跳跃大腿Z + uS * 直立外张Z
        );
      } else {
        // 跑的时候两条手臂向身体左右两侧大大张开、狂野乱挥；庆祝/吟唱直立高举双爪！
        _临时欧拉.set(0, 根Y,抗压上抬Z, 'XYZ');
        const 爬行前根四元 = _临时四元数.setFromEuler(_临时欧拉).clone();

        const 摆臂 = 是吟唱
          ? Math.sin(t * 2.8 + (腿.是左 ? 0 : Math.PI * 0.5)) * 0.45 + 0.65
          : 是冲线
            ? Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35)) * 1.05
            : Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
        _临时欧拉.set(
          是吟唱 ? -0.82 - Math.sin(t * 3.5) * 0.16 : 是冲线 ? -0.58 - Math.abs(摆臂) * 0.28 : -0.12 - 摆臂 * 0.52,
          侧偏 * 0.18,
          (腿.是左 ? -0.36 : 0.36) + 摆臂 * (腿.是左 ? -0.34 : 0.34),
          'YXZ'
        );
        _临时模型四元数.setFromEuler(_临时欧拉);
        _临时逆四元数.copy(this.躯干.quaternion).invert();
        const 直立臂四元 = _临时逆四元数.clone().multiply(_临时模型四元数);

        腿.根.quaternion.copy(爬行前根四元).slerp(直立臂四元, uS * 0.25);
        _临时四元数.copy(爬行前根四元).slerp(直立臂四元, uS);
        腿.大腿骨节.quaternion.copy(腿.根.quaternion).invert().multiply(_临时四元数);
        const 跳跃前臂Z = (腿.是左 ? -0.10 : 0.10) + (腿.是左 ? 0.24 : -0.24) * 前爪腾空 * Math.min(1.0, 跳动强度);
        腿.大腿.rotation.set(
          (1 - uS) * (前爪余弦 * 跳动强度 * 0.18),
          0,
          (1 - uS) * 跳跃前臂Z + uS * (腿.是左 ? (是冲线 || 是吟唱 ? 0.24 : 0.42) : (是冲线 || 是吟唱 ? -0.24 : -0.42))
        );
      }

      腿.根.updateMatrix();
      腿.大腿骨节.updateMatrix();
      腿.大腿.updateMatrix();

      // 实时用躯干肉体锚点 -> 髋/肩骨节 -> 膝/肘节点刷新无缝连体变形肉套
      _融合P0.set(腿.锚点X * k, (腿.是后腿 ? 0.42 : 0.42) * k, 腿.基准Z * k).applyMatrix4(this.躯干肉体组.matrix);
      _临时矩阵B.multiplyMatrices(腿.根.matrix, 腿.大腿骨节.matrix);
      _融合H.set(0, 0, 0).applyMatrix4(_临时矩阵B);
      _临时矩阵C.multiplyMatrices(_临时矩阵B, 腿.大腿.matrix);
      _融合K.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵C);
      更新融合肉套网格(腿.融合肉套, _融合P0, _融合H, _融合K, k, 腿.是后腿);

      // 计算模型空间中的真实膝/肘坐标
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, _临时矩阵C);
      _临时向量2.set(腿.跨度X, 腿.抬升Y, 0).applyMatrix4(_临时矩阵A);
      const kx = _临时向量2.x;
      const ky = _临时向量2.y;
      const kz = _临时向量2.z;

      const 是前肢 = !腿.是后腿;
      const 纵向受力比 = 1.0 + (是前肢 ? -1 : 1) * Math.max(-0.5, Math.min(0.5, 纵向加速度 / 20));
      const 横向过载比 = 1.0 + (腿.是左 ? -1 : 1) * Math.max(-0.6, Math.min(0.6, 横向过载 / 15));
      const 肢体总荷载 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0.1, 纵向受力比 * 横向过载比);
      const 关节缓冲抬升 = 是否腾空 || 是飞天 ? 0.0 : Math.max(0, Math.min(0.05 * k, (1.0 - 肢体总荷载) * 0.04 * k));

      const 实际趾长 = (腿.是后腿 ? 0.80 : 0.46) * k;
      const 有效脚朝向 = 是捣乱 && 腿攻侧
        ? 攻向 * (-0.42 * 踹相.扭胯度 + 0.72 * 踹相.蹬腿度)
        : 腿.是后腿
          ? ((1 - uS) * (腿.是左 ? 0.26 : -0.26) + uS * ((腿.是左 ? 0.28 : -0.28) + (腿.是左 ? 0.36 : -0.36) * 奔跑抬起 + 侧偏 * 0.25))
          : ((1 - uS) * 根Y + uS * (腿.是左 ? 0.52 : -0.52));

      const 跳跃蹼弯 = 腿.是后腿
        ? (腾空跃度 * 0.34 * Math.min(1.0, 跳动强度) - (1 - 腾空跃度) * 0.14 * Math.min(1.0, 跳动强度))
        : (前爪腾空 * 0.26 * Math.min(1.0, 跳动强度));
      const 直立蹼弯 = 奔跑正弦 > 0 ? (0.36 * 奔跑抬起) : (-0.18 * 奔跑蹬地);
      const 摆臂值 = Math.sin(this.奔跑相位 + (腿.是左 ? Math.PI : 0));
      const 直立手弯 = 0.12 - 摆臂值 * 0.32;
      const 蹼弯曲 = 是飞天
        ? Math.sin(t * 18 + i) * 0.48
        : 是捣乱 && 腿攻侧
          ? 0.26 * 踹相.屈膝度 - 0.35 * 踹相.蹬腿度
          : 腿.是后腿
            ? ((1 - uS) * 跳跃蹼弯 + uS * 直立蹼弯)
            : ((1 - uS) * 跳跃蹼弯 + uS * 直立手弯);

      if (this.漂移触点组[i]) {
        this.漂移触点组[i].贴地 = !是飞天 && !是死亡 && !(是复位 && 复相 < 0.68) && !(是捣乱 && 腿攻侧) && (腿.是后腿
          ? (!是否腾空 && !是冲线 && !是吟唱 && (uS > 0.35 ? (奔跑正弦 <= -0.20) : (腾空跃度 <= 0.18)))
          : (!是否腾空 && !是冲线 && !是吟唱 && uS < 0.25 && 前爪腾空 <= 0.18));
      }

      const 脚掌张开侧倾 = 是捣乱 && 腿攻侧
        ? 攻向 * (0.92 * 踹相.扭胯度 + 0.36 * 踹相.蹬腿度)
        : 腿.是后腿
          ? ((腿.是左 ? 0.46 : -0.46) * 奔跑抬起 * uS)
          : 0;
      const 最低点补偿 = 0.065 * k + Math.max(
        0,
        实际趾长 * Math.sin(Math.max(0, 蹼弯曲)),
        0.20 * k * Math.sin(Math.max(0, -蹼弯曲)),
        0.55 * k * Math.abs(Math.sin(脚掌张开侧倾))
      );

      let 目标脚踝X = kx;
      let 目标脚踝Y: number;
      let 目标脚踝Z = kz;
      let 脚底最高地面 = 0;
      if (是飞天 || 是否腾空) {
        const 踢频 = 是复位 ? 18 : 17;
        目标脚踝X = kx + (腿.基准X > 0 ? 0.34 : -0.34) * k + Math.cos(t * 15 + i * 1.4) * 0.22 * k;
        目标脚踝Z = kz + Math.cos(t * 16 + i * 1.6) * 0.44 * k;
        目标脚踝Y = ky - (腿.是后腿 ? 0.48 : 0.36) * k + Math.sin(t * 踢频 + i * 1.5) * 0.28 * k;
      } else if (亡态) {
        const 蓄 = 亡态.蓄;
        const d = 亡态.终倒;
        const 站偏X = 腿.是后腿 ? (腿.是左 ? 0.10 : -0.10) * (1 - d) : 0;
        const 站偏Z = 腿.是后腿 ? -0.48 * (1 - d) : 0;
        目标脚踝X = kx + (站偏X + (腿.是左 ? 0.55 : -0.55) * d) * k;
        目标脚踝Z = kz + (站偏Z + (腿.是后腿 ? -0.42 : 0.38) * d) * k;
        脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
        目标脚踝Y = 脚底最高地面 + 最低点补偿 + (腿.是后腿 ? 0.04 : 0.10) * 蓄 * k;
      } else if (是普攻) {
        目标脚踝X = kx;
        目标脚踝Z = kz + (腿.是后腿 ? -0.25 : 0.52 * 普攻突) * k;
        脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
        目标脚踝Y = 脚底最高地面 + 最低点补偿 + (腿.是后腿 ? 0 : 0.36 * 普攻突 * k);
      } else if (是捣乱) {
        if (腿攻侧) {
          // 第一步抬膝折腿90度 -> 第二步扭胯把脚掌对准左侧或右侧 -> 第三步伸直膝盖侧踹出去
          const 踏步X = 攻向 * (-0.08 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.42 * 踹相.扭胯度 + 1.95 * 踹相.蹬腿度) * k;
          目标脚踝X = kx + 踏步X;
          目标脚踝Z = kz + (0.28 * 踹相.抬腿度 * (1 - 踹相.蹬腿度) + (腿.是后腿 ? 0.06 : 0.16)) * k;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = Math.max(
            脚底最高地面 + 最低点补偿,
            ky + (-0.36 * 踹相.屈膝度 * (1 - 踹相.扭胯度 * 0.85) + 0.14 * 踹相.扭胯度 + 0.42 * 踹相.蹬腿度) * k
          );
        } else {
          目标脚踝X = kx;
          目标脚踝Z = kz;
          脚底最高地面 = 获取局部地面高度(目标脚踝X, 目标脚踝Z, 环境);
          目标脚踝Y = 脚底最高地面 + 最低点补偿;
        }
      } else if (腿.是后腿) {
        const 庆跳 = 是冲线 ? Math.abs(Math.sin(t * 6.2)) : 0;
        // 平时两只后腿同步蓄力蹬跳离地；直立跑时脚掌高高抬起并猛往前大步跨出；冲线时站直双腿一齐蹦高庆祝
        const 爬行脚X = kx + (腿.是左 ? 0.10 : -0.10) * k;
        const 爬行脚Z = kz - (0.48 + 0.44 * 跳余弦 * Math.min(1.0, 跳动强度)) * k;
        const 地面跟高 = 获取局部地面高度(爬行脚X, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(爬行脚X + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 爬行地面高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 爬行地面高 + 最低点补偿;
        const 爬行脚Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 庆跳 * 0.65 * k : (腾空跃度 > 0 ? 腾空跃度 * 0.78 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );

        const 直立脚X = 是冲线 || 是吟唱
          ? kx * 0.92 + (腿.是左 ? 0.06 : -0.06) * k
          : kx + (腿.是左 ? (0.14 - 0.28 * 奔跑抬起) : (-0.14 + 0.28 * 奔跑抬起)) * k;
        const 直立脚Z = 是冲线 || 是吟唱 ? 0.08 * k : +0.38 * k - 0.96 * k * 奔跑余弦 + 0.28 * k * 奔跑抬起;
        const 直立地面高 = Math.max(
          获取局部地面高度(直立脚X, 直立脚Z, 环境),
          获取局部地面高度(直立脚X + Math.sin(有效脚朝向) * 实际趾长, 直立脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境)
        );
        const 悬空摆高 = 奔跑抬起 * 1.62 * k + 前迈高踢 * 0.35 * k;
        const 直立悬空底高 = 直立地面高 + 最低点补偿 + 0.10 * k + Math.abs(Math.sin(this.奔跑相位)) * 0.22 * k;
        const 直立脚Y = 是吟唱
          ? 直立地面高 + 最低点补偿
          : 是冲线
            ? 直立地面高 + 最低点补偿 + 庆跳 * 0.72 * k
            : Math.max(
                直立地面高 + 最低点补偿,
                Math.min(ky - 0.14 * k, 直立悬空底高 + 悬空摆高)
              );

        目标脚踝X = (1 - uS) * 爬行脚X + uS * 直立脚X;
        目标脚踝Y = (1 - uS) * 爬行脚Y + uS * 直立脚Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * 直立脚Z;
        脚底最高地面 = (1 - uS) * 爬行地面高 + uS * 直立地面高;
      } else {
        const 爬行脚Z = kz + 0.28 * k * 前爪腾空 * Math.min(1.0, 跳动强度);
        const 地面跟高 = 获取局部地面高度(kx, 爬行脚Z, 环境);
        const 地面中趾 = 获取局部地面高度(kx + Math.sin(有效脚朝向) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向) * 实际趾长, 环境);
        const 地面侧趾 = 获取局部地面高度(kx + Math.sin(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 爬行脚Z + Math.cos(有效脚朝向 + 腿侧向 * 0.65) * 实际趾长, 环境);
        const 地面局部高 = Math.max(地面跟高, 地面中趾, 地面侧趾);
        const 爬行安全高 = 地面局部高 + 最低点补偿;
        const 爬行脚踝Y = Math.max(
          爬行安全高,
          爬行安全高 + (是冲线 ? 0.55 * k + Math.sin(t * 14 + i * 2) * 0.25 * k : (前爪腾空 > 0 ? 前爪腾空 * 0.74 * k * Math.min(1.2, 跳动强度) : 关节缓冲抬升))
        );
        const 冲线举爪摆 = 是吟唱 ? Math.sin(t * 3.5 + (腿.是左 ? 0 : Math.PI * 0.4)) : Math.sin(t * 11.5 + (腿.是左 ? 0 : Math.PI * 0.35));
        const 空中前爪Y = 是吟唱
          ? Math.max(爬行安全高, ky + (0.86 + Math.sin(t * 3.2) * 0.16) * k)
          : 是冲线
            ? Math.max(爬行安全高, ky + (0.68 + Math.abs(冲线举爪摆) * 0.32) * k)
            : Math.max(爬行安全高, ky + (0.28 + 摆臂值 * 0.48) * k);
        目标脚踝Y = (1 - uS) * 爬行脚踝Y + uS * 空中前爪Y;
        目标脚踝Z = (1 - uS) * 爬行脚Z + uS * (kz + (是吟唱 ? 0.18 : 是冲线 ? 0.26 : 0.34 + 摆臂值 * 0.32) * k);
        目标脚踝X = kx + (腿.是左 ? -0.66 : 0.66) * k * uS * (是冲线 || 是吟唱 ? 0.78 + 冲线举爪摆 * 0.22 : 1);
        脚底最高地面 = 地面局部高;
      }

      // 绝对防穿地硬底线：无论漂移侧倾还是弯道斜坡，脚掌最低点绝不能掉到地面以下（飞天悬空或半空复位飞行时不吸地）
      if (!是否腾空 && !是飞天) {
        目标脚踝Y = Math.max(脚底最高地面 + 最低点补偿, 目标脚踝Y);
      }

      // 4. 转换到膝/肘局部坐标系驱动小腿与脚掌
      _临时四元数.setFromRotationMatrix(_临时矩阵A);
      _临时逆四元数.copy(_临时四元数).invert();

      _临时向量2.set(目标脚踝X - kx, 目标脚踝Y - ky, 目标脚踝Z - kz).applyQuaternion(_临时逆四元数);
      const 落差长 = Math.max(0.14 * k, _临时向量2.length());

      腿.蹼脚.position.copy(_临时向量2);
      腿.小腿.position.copy(_临时向量2).multiplyScalar(0.5);
      _临时向量3.copy(_临时向量2).normalize();
      腿.小腿.quaternion.setFromUnitVectors(_负Y轴, _临时向量3);
      腿.小腿.scale.set(1, 落差长 / 腿.基准小腿长, 1);

      // 5. 抬腿大跨步时宽蹼脚掌大幅向外翻开撑圆，落地后收稳
      _临时欧拉.set(蹼弯曲, 有效脚朝向, 脚掌张开侧倾);
      _临时模型四元数.setFromEuler(_临时欧拉);
      腿.蹼脚.quaternion.copy(_临时逆四元数).multiply(_临时模型四元数);

      if (是捣乱 && 腿攻侧) {
        腿.蹼脚.scale.setScalar(1 + 0.62 * 击浪);
      } else if (腿.是后腿) {
        const 张蹼倍率 = 1.0 + 0.28 * 奔跑抬起 * uS;
        腿.蹼脚.scale.set(张蹼倍率, 1.0, 1.0 + 0.16 * 奔跑抬起 * uS);
      } else {
        腿.蹼脚.scale.set(1, 1, 1);
      }
    });

    // 【真正的三维空间动态残影队列动画代码】：
    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 渐隐 = 1.0 - g.存活时间 / g.寿命;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * 0.48;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 有效速 > 12 || 是喷火加速;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 0.045) {
        this.残影采样计时 = 0;
        const 腿索引 = uS > 0.35 ? (2 + (Math.floor(时间 * 20) % 2)) : (Math.floor(时间 * 20) % 4);
        const 选腿 = this.节肢群[腿索引];
        if (选腿 && 选腿.蹼脚) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          选腿.蹼脚.getWorldPosition(_临时向量);
          this.模型组.worldToLocal(_临时向量);
          _临时向量.y = Math.max(0.015, _临时向量.y);

          选腿.蹼脚.getWorldQuaternion(_临时四元数);
          this.模型组.getWorldQuaternion(_临时模型四元数);
          _临时模型四元数.invert();
          _临时四元数.premultiply(_临时模型四元数);

          可用.mesh.position.copy(_临时向量);
          可用.mesh.quaternion.copy(_临时四元数);
          可用.存活时间 = 0;
          可用.寿命 = 0.28 + (有效速 / 50) * 0.12;
          可用.mesh.visible = true;
        }
      }
    }
  }
}
