import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  _临时向量,
  _临时向量2,
  _临时四元数,
  _临时逆四元数,
  _临时模型四元数,
  _临时矩阵A,
  _临时矩阵B,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存大圣裤纹: THREE.CanvasTexture | null = null;
function 获取大圣裤纹(): THREE.CanvasTexture | undefined {
  if (缓存大圣裤纹) return 缓存大圣裤纹;
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // 经典大圣虎皮战裤底色：暖琥珀金橙粗纺斜纹布
  const baseGrad = ctx.createLinearGradient(0, 0, 256, 256);
  baseGrad.addColorStop(0, '#e39422');
  baseGrad.addColorStop(0.5, '#cf7d16');
  baseGrad.addColorStop(1, '#ba690e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // 细密粗布经纬纹理，避免塑料感
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // 有机尖尾虎斑纹（横向交错排列，包覆裤筒时呈自然环状虎纹）
  const 斑纹组 = [
    [16, 28, 128, 13, -0.06],
    [138, 52, 112, 11, 0.08],
    [4, 86, 108, 12, 0.05],
    [122, 108, 126, 14, -0.07],
    [22, 148, 118, 12, -0.04],
    [146, 174, 106, 11, 0.07],
    [10, 210, 124, 13, 0.06],
    [132, 236, 118, 12, -0.05],
  ];
  for (const [x, y, w, h, rot] of 斑纹组) {
    ctx.save();
    ctx.translate(x + w * 0.5, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#231409';
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.quadraticCurveTo(-w * 0.18, -h, w * 0.12, -h * 0.42);
    ctx.quadraticCurveTo(w * 0.34, -h * 0.9, w * 0.5, 0);
    ctx.quadraticCurveTo(w * 0.25, h * 0.85, -w * 0.05, h * 0.45);
    ctx.quadraticCurveTo(-w * 0.3, h * 0.9, -w * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 34, 8, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  缓存大圣裤纹 = new THREE.CanvasTexture(canvas);
  缓存大圣裤纹.wrapS = THREE.RepeatWrapping;
  缓存大圣裤纹.wrapT = THREE.RepeatWrapping;
  缓存大圣裤纹.repeat.set(1.5, 1.4);
  缓存大圣裤纹.colorSpace = THREE.SRGBColorSpace;
  return 缓存大圣裤纹;
}

function 创建圆角矩形路径(宽: number, 高: number, 圆角: number): THREE.Shape {
  const hw = 宽 * 0.5;
  const hh = 高 * 0.5;
  const r = Math.min(圆角, hw * 0.92, hh * 0.92);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function 创建圆角块几何(
  宽: number,
  高: number,
  深: number,
  圆角: number,
  斜角 = 0.012
): THREE.ExtrudeGeometry {
  const 斜 = Math.min(斜角, 深 * 0.35, 宽 * 0.25, 高 * 0.25);
  const 内深 = Math.max(0.002, 深 - 斜 * 2);
  const 形状 = 创建圆角矩形路径(Math.max(0.004, 宽 - 斜 * 2), Math.max(0.004, 高 - 斜 * 2), 圆角);
  const 几 = new THREE.ExtrudeGeometry(形状, {
    depth: 内深,
    bevelEnabled: true,
    bevelThickness: 斜,
    bevelSize: 斜,
    bevelSegments: 3,
    curveSegments: 8,
  });
  几.translate(0, 0, -内深 * 0.5);
  几.computeVertexNormals();
  return 几;
}

function 创建解剖节段几何(
  起点Y: number,
  终点Y: number,
  半径函数: (u: number) => number,
  横截塑形?: (u: number, x: number, z: number) => [number, number],
  轴向分段 = 16,
  径向分段 = 14
): THREE.LatheGeometry {
  const 点表: THREE.Vector2[] = [];
  const 总长 = 终点Y - 起点Y;
  点表.push(new THREE.Vector2(0, 起点Y));
  for (let i = 0; i <= 轴向分段; i++) {
    const u = i / 轴向分段;
    const 端柔 = Math.sin(Math.min(1, u * 9) * (Math.PI * 0.5)) * Math.sin(Math.min(1, (1 - u) * 9) * (Math.PI * 0.5));
    const r = Math.max(0.001, 半径函数(u) * (0.28 + 0.72 * 端柔));
    点表.push(new THREE.Vector2(r, 起点Y + u * 总长));
  }
  点表.push(new THREE.Vector2(0, 终点Y));

  const 几 = new THREE.LatheGeometry(点表, 径向分段);
  if (横截塑形) {
    const pos = 几.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const u = Math.max(0, Math.min(1, (y - 起点Y) / Math.max(1e-5, 总长)));
      const [nx, nz] = 横截塑形(u, pos.getX(i), pos.getZ(i));
      pos.setX(i, nx);
      pos.setZ(i, nz);
    }
    pos.needsUpdate = true;
  }
  几.computeVertexNormals();
  return 几;
}

function 创建变径弯管几何(
  控制点: THREE.Vector3[],
  半径函数: (u: number) => number,
  管段 = 12,
  环段 = 8
): THREE.TubeGeometry {
  const 曲线 = new THREE.CatmullRomCurve3(控制点);
  const 几 = new THREE.TubeGeometry(曲线, 管段, 1, 环段, false);
  const pos = 几.attributes.position;
  const 中心 = new THREE.Vector3();
  const 偏 = new THREE.Vector3();
  for (let i = 0; i <= 管段; i++) {
    const u = i / 管段;
    曲线.getPointAt(u, 中心);
    const 端收 = u > 0.86 ? Math.max(0.002, Math.cos(((u - 0.86) / 0.14) * Math.PI * 0.5)) : 1;
    const r = Math.max(0.001, 半径函数(u) * 端收);
    for (let j = 0; j <= 环段; j++) {
      const idx = i * (环段 + 1) + j;
      偏.set(pos.getX(idx) - 中心.x, pos.getY(idx) - 中心.y, pos.getZ(idx) - 中心.z);
      pos.setXYZ(idx, 中心.x + 偏.x * r, 中心.y + 偏.y * r, 中心.z + 偏.z * r);
    }
  }
  pos.needsUpdate = true;
  几.computeVertexNormals();
  return 几;
}

function 创建弧形护板几何(宽: number, 高: number, 厚: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = 宽 * 0.5;
  const hh = 高 * 0.5;
  s.moveTo(-hw * 0.9, -hh);
  s.quadraticCurveTo(0, -hh * 0.72, hw * 0.92, -hh);
  s.quadraticCurveTo(hw * 1.06, 0, hw * 0.72, hh * 0.78);
  s.quadraticCurveTo(0, hh * 1.25, -hw * 0.78, hh * 0.85);
  s.quadraticCurveTo(-hw * 1.04, 0.05 * 高, -hw * 0.9, -hh);
  const 斜 = Math.min(0.008, 厚 * 0.3);
  const 内深 = Math.max(0.002, 厚 - 斜 * 2);
  const 几 = new THREE.ExtrudeGeometry(s, {
    depth: 内深,
    bevelEnabled: true,
    bevelThickness: 斜,
    bevelSize: 斜,
    bevelSegments: 2,
    curveSegments: 10,
  });
  几.translate(0, 0, -内深 * 0.5);
  几.computeVertexNormals();
  return 几;
}

function 创建软舌几何(km: number): THREE.BufferGeometry {
  const 曲线点 = [
    new THREE.Vector3(0, 0.006 * km, -0.025 * km),
    new THREE.Vector3(0, 0.002 * km, 0.02 * km),
    new THREE.Vector3(0, -0.014 * km, 0.062 * km),
    new THREE.Vector3(0, -0.036 * km, 0.088 * km),
  ];
  const 几 = 创建变径弯管几何(
    曲线点,
    (u) => (0.032 - u * 0.011 + Math.sin(u * Math.PI) * 0.008) * km,
    10,
    10
  );
  const pos = 几.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const 沟 = Math.exp(-(x * x) / Math.max(1e-6, 0.0003 * km * km)) * 0.004 * km;
    pos.setX(i, x * 1.32);
    pos.setY(i, y * 0.52 - 沟);
  }
  pos.needsUpdate = true;
  几.computeVertexNormals();
  return 几;
}

function 创建飘带几何(长: number, 宽: number, 厚: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-宽 * 0.34, 0);
  s.quadraticCurveTo(-宽 * 0.42, -长 * 0.45, -宽 * 0.56, -长 * 0.92);
  s.lineTo(-宽 * 0.12, -长 * 0.78);
  s.lineTo(宽 * 0.06, -长);
  s.lineTo(宽 * 0.28, -长 * 0.80);
  s.lineTo(宽 * 0.54, -长 * 0.90);
  s.quadraticCurveTo(宽 * 0.40, -长 * 0.42, 宽 * 0.34, 0);
  s.closePath();

  const 几 = new THREE.ExtrudeGeometry(s, {
    depth: 厚,
    bevelEnabled: true,
    bevelThickness: 厚 * 0.35,
    bevelSize: 厚 * 0.35,
    bevelSegments: 2,
    curveSegments: 8,
  });
  几.rotateX(Math.PI * 0.5);
  const pos = 几.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, -z / Math.max(1e-5, 长)));
    const 波 = Math.sin(u * Math.PI * 2.2) * 0.028 * 长 * u;
    pos.setY(i, pos.getY(i) + 波);
  }
  pos.needsUpdate = true;
  几.computeVertexNormals();
  return 几;
}

function 创建盖腿披毯几何(km: number): THREE.BufferGeometry {
  // 收整为斜搭在右大腿外侧的折叠小盖毯，清晰露出整条虎皮长裤、裤腰与裤脚
  const 横段 = 14;
  const 纵段 = 10;
  const 顶点数 = (横段 + 1) * (纵段 + 1);
  const 位置 = new Float32Array(顶点数 * 3);
  const 索引: number[] = [];

  for (let iy = 0; iy <= 纵段; iy++) {
    const v = iy / 纵段; // 0 髋部 -> 1 大腿中前段
    const z = (0.04 + v * 0.25) * km;
    const 拱高 = (0.122 - v * 0.032) * km;
    const 顺坡 = v * 0.042 * km;
    for (let ix = 0; ix <= 横段; ix++) {
      const t = ix / 横段; // 0 外侧垂边 -> 1 胯间内缘
      const u = t * 2 - 1;
      const x = (-0.345 + t * 0.355) * km; // 覆于右大腿 (-0.21*km) 上方至中缝 (+0.01*km)
      const 垂弯 = Math.pow(Math.abs(u), 1.65) * 0.088 * km;
      const 褶 = Math.sin(t * Math.PI * 3.5 + v * 1.2) * 0.008 * km * (0.4 + 0.6 * v);
      const y = 拱高 - 垂弯 - 顺坡 + 褶;
      const idx = (iy * (横段 + 1) + ix) * 3;
      位置[idx] = x;
      位置[idx + 1] = y;
      位置[idx + 2] = z;
    }
  }

  for (let iy = 0; iy < 纵段; iy++) {
    for (let ix = 0; ix < 横段; ix++) {
      const a = iy * (横段 + 1) + ix;
      const b = a + 1;
      const c = a + (横段 + 1);
      const d = c + 1;
      索引.push(a, c, b, b, c, d);
    }
  }

  const 几 = new THREE.BufferGeometry();
  几.setAttribute('position', new THREE.BufferAttribute(位置, 3));
  几.setIndex(索引);
  几.computeVertexNormals();
  return 几;
}

function 创建飞月残影几何(k: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.02 * k, 0);
  s.quadraticCurveTo(0.06 * k, 0.24 * k, 0.015 * k, 0.48 * k);
  s.quadraticCurveTo(-0.045 * k, 0.26 * k, -0.055 * k, 0.02 * k);
  s.closePath();
  const 几 = new THREE.ExtrudeGeometry(s, {
    depth: 0.06 * k,
    bevelEnabled: true,
    bevelThickness: 0.008 * k,
    bevelSize: 0.008 * k,
    bevelSegments: 2,
  });
  几.translate(0, 0, -0.03 * k);
  几.computeVertexNormals();
  return 几;
}

// ==========================================
// 7. 轮椅大圣模型 (霍金瘫坐猴子 + 极速手摇轮椅 + 翘头狂飙)
// ==========================================
const _手轮目标点 = new THREE.Vector3();
const _肩本地向量 = new THREE.Vector3();
const _肘方向向量 = new THREE.Vector3();
const _极轴向量 = new THREE.Vector3();
const _垂直极轴 = new THREE.Vector3();
const _手腕点 = new THREE.Vector3();
const _肘关节世界点 = new THREE.Vector3();
const _正Y轴 = new THREE.Vector3(0, 1, 0);
const _正Z轴 = new THREE.Vector3(0, 0, 1);
const _火花方向 = new THREE.Vector3();
const _死肩四元 = new THREE.Quaternion();
const _死肘四元 = new THREE.Quaternion();
const _死欧拉 = new THREE.Euler();

export class 轮椅大圣模型 extends 基类模型 {
  private 轮椅枢纽: THREE.Group = new THREE.Group();
  private 左大轮旋: THREE.Group = new THREE.Group();
  private 右大轮旋: THREE.Group = new THREE.Group();
  private 左前叉: THREE.Group = new THREE.Group();
  private 右前叉: THREE.Group = new THREE.Group();
  private 左前轮旋: THREE.Group = new THREE.Group();
  private 右前轮旋: THREE.Group = new THREE.Group();
  private 左虚影环: THREE.Mesh | null = null;
  private 右虚影环: THREE.Mesh | null = null;
  private 虚影环材: THREE.MeshBasicMaterial | null = null;
  private 左火花环: THREE.Mesh | null = null;
  private 右火花环: THREE.Mesh | null = null;
  private 火花环材: THREE.MeshBasicMaterial | null = null;
  private 轮子火花池: {
    mesh: THREE.Mesh;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    粗度: number;
    长度: number;
  }[] = [];
  private 轮子火花计时 = 0;

  // 手臂极快旋转产生的多片模糊扫掠轨迹
  private 左轨迹片: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[] = [];
  private 右轨迹片: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[] = [];

  private 猴躯组: THREE.Group = new THREE.Group();
  private 上身组: THREE.Group = new THREE.Group();
  private 头部组: THREE.Group = new THREE.Group();
  private 舌头网格: THREE.Mesh | null = null;
  private 红领巾飘带左: THREE.Mesh | null = null;
  private 红领巾飘带右: THREE.Mesh | null = null;
  private 左飘带梢: THREE.Mesh | null = null;
  private 右飘带梢: THREE.Mesh | null = null;
  private 盖腿毯网格: THREE.Mesh | null = null;
  private 左腿组: THREE.Group = new THREE.Group();
  private 右腿组: THREE.Group = new THREE.Group();
  private 左膝枢: THREE.Group = new THREE.Group();
  private 右膝枢: THREE.Group = new THREE.Group();
  private 左踝枢: THREE.Group = new THREE.Group();
  private 右踝枢: THREE.Group = new THREE.Group();
  private 猴尾段: THREE.Group[] = [];

  private 肩枢左: THREE.Group = new THREE.Group();
  private 肘枢左: THREE.Group = new THREE.Group();
  private 猴手左: THREE.Group = new THREE.Group();
  private 左二头肌: THREE.Mesh | null = null;
  private 左前臂肌: THREE.Mesh | null = null;
  private 左金箍棒: THREE.Group | null = null;

  private 肩枢右: THREE.Group = new THREE.Group();
  private 肘枢右: THREE.Group = new THREE.Group();
  private 猴手右: THREE.Group = new THREE.Group();
  private 右二头肌: THREE.Mesh | null = null;
  private 右前臂肌: THREE.Mesh | null = null;
  private 右金箍棒: THREE.Group | null = null;

  private 紧绷肌材: THREE.MeshStandardMaterial | null = null;

  private 手摇相位 = 0;
  private 轮转角 = 0;
  private 惯性 = new 角色惯性器();

  private 残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    轮椅角X: number;
    轮椅角Z: number;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
    左影轮: THREE.Group;
    右影轮: THREE.Group;
    左影臂: THREE.Group;
    右影臂: THREE.Group;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('monkey', '轮椅大圣', '');
    this.参数 = { 体格大小: 1.0, 手摇倍率: 1.4, 歪头程度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体尺寸', 类型: '数字', 最小值: 0.75, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '手摇倍率', 名称: '手摇转速倍率', 类型: '数字', 最小值: 0.6, 最大值: 2.5, 步长: 0.1, 默认值: 1.4 },
      { 键: '歪头程度', 名称: '瘫坐歪头幅度', 类型: '数字', 最小值: 0.4, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const k = Number(this.参数.体格大小) || 1.0;
    // 猴子身板大一号，威风又滑稽地塞满整台轮椅
    const m = 1.24;
    const 后轮半径 = 0.62 * k;
    const 后轴Z = -0.34 * k;
    const 前轮半径 = 0.18 * k;
    const 前轴相对Z = 1.08 * k;
    const 轮距半宽 = 0.84 * k;
    const 手推圈半宽 = 0.93 * k;
    const 手推圈半径 = 0.49 * k;

    this.轮椅枢纽 = new THREE.Group();
    this.轮椅枢纽.position.set(0, 后轮半径, 后轴Z);
    this.模型组.add(this.轮椅枢纽);

    // 材质（按物理粗糙度/金属度分层）
    const 钢管黑钛材 = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.36, metalness: 0.78 });
    const 亮银铬材 = new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.18, metalness: 0.92 });
    const 橡胶胎材 = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.9, metalness: 0.04 });
    const 坐垫皮材 = new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 0.78, metalness: 0.06 });
    const 护板贴花材 = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.25 });
    const 猴毛棕材 = new THREE.MeshStandardMaterial({ color: 0x8b5220, roughness: 0.86, metalness: 0.03 });
    this.紧绷肌材 = new THREE.MeshStandardMaterial({
      color: 0x9b5a24,
      emissive: 0x5c1d0c,
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.05,
    });
    const 猴皮桃材 = new THREE.MeshStandardMaterial({ color: 0xf1c286, roughness: 0.68, metalness: 0.02 });
    const 金箍材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.9,
    });
    const 破毯红材 = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92, metalness: 0.02 });
    const 眼白材 = new THREE.MeshStandardMaterial({ color: 0xfef9e7, roughness: 0.3, metalness: 0.02 });
    const 黑瞳材 = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.25, metalness: 0.1 });
    const 舌头材 = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5, metalness: 0.04 });
    const 眼镜框材 = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.32, metalness: 0.75 });
    const 镜片材 = new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.38,
      roughness: 0.1,
      metalness: 0.2,
    });

    // -----------------------------------------
    // 一、加宽加深钢架轮椅与防穿模高靠背
    // -----------------------------------------
    const 座椅Y = 0.06 * k;
    const 车架组 = new THREE.Group();
    this.轮椅枢纽.add(车架组);

    const 坐垫 = new THREE.Mesh(创建圆角块几何(0.98 * k, 0.095 * k, 0.92 * k, 0.09 * k, 0.02 * k), 坐垫皮材);
    坐垫.position.set(0, 座椅Y, 0.08 * k);
    坐垫.castShadow = true;
    车架组.add(坐垫);

    // 折叠 X 支架
    for (const dir of [-1, 1]) {
      const X管 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.84 * k, 10), 亮银铬材);
      X管.position.set(0, 座椅Y - 0.23 * k, 0.08 * k);
      X管.rotation.z = dir * 0.72;
      X管.castShadow = true;
      车架组.add(X管);
    }

    const 护板几 = 创建弧形护板几何(0.58 * k, 0.26 * k, 0.034 * k);
    护板几.rotateY(Math.PI * 0.5);
    const 踏板几 = 创建圆角块几何(0.28 * k, 0.042 * k, 0.27 * k, 0.05 * k, 0.009 * k);
    const 扶手几 = 创建圆角块几何(0.078 * k, 0.052 * k, 0.64 * k, 0.025 * k, 0.014 * k);

    // 左右纵梁、靠背立柱、扶手、脚踏板
    for (const sx of [-1, 1]) {
      const x边 = sx * 0.52 * k;
      const 下纵梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.034 * k, 1.24 * k, 10), 钢管黑钛材);
      下纵梁.rotation.x = Math.PI / 2;
      下纵梁.position.set(x边, -后轮半径 + 0.25 * k, 0.44 * k);
      车架组.add(下纵梁);

      const 后轴套 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * k, 0.044 * k, 0.36 * k, 12), 亮银铬材);
      后轴套.rotation.z = Math.PI / 2;
      后轴套.position.set(sx * 0.68 * k, 0, 0);
      车架组.add(后轴套);

      const 座边管 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.98 * k, 10), 钢管黑钛材);
      座边管.rotation.x = Math.PI / 2;
      座边管.position.set(x边, 座椅Y - 0.03 * k, 0.08 * k);
      车架组.add(座边管);

      const 靠背杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 1.06 * k, 10), 钢管黑钛材);
      靠背杆.position.set(x边, 座椅Y + 0.50 * k, -0.48 * k);
      靠背杆.rotation.x = -0.22;
      靠背杆.castShadow = true;
      车架组.add(靠背杆);

      const 推柄 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * k, 0.24 * k, 6, 10), 橡胶胎材);
      推柄.rotation.x = Math.PI / 2 - 0.12;
      推柄.position.set(x边, 座椅Y + 0.96 * k, -0.71 * k);
      车架组.add(推柄);

      const 扶手柱前 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.24 * k, 8), 亮银铬材);
      扶手柱前.position.set(x边 + sx * 0.03 * k, 座椅Y + 0.12 * k, 0.44 * k);
      车架组.add(扶手柱前);
      const 扶手垫 = new THREE.Mesh(扶手几, 坐垫皮材);
      扶手垫.position.set(x边 + sx * 0.03 * k, 座椅Y + 0.24 * k, 0.10 * k);
      车架组.add(扶手垫);

      const 护板 = new THREE.Mesh(护板几, 护板贴花材);
      护板.position.set(sx * 0.56 * k, 座椅Y + 0.06 * k, 0.02 * k);
      车架组.add(护板);

      const 脚管 = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 0.56 * k, 10), 亮银铬材);
      脚管.position.set(sx * 0.34 * k, 座椅Y - 0.19 * k, 0.72 * k);
      脚管.rotation.x = -0.66;
      车架组.add(脚管);

      const 踏板 = new THREE.Mesh(踏板几, 橡胶胎材);
      踏板.position.set(sx * 0.25 * k, -后轮半径 + 0.20 * k, 0.92 * k);
      踏板.rotation.x = 0.14;
      踏板.rotation.y = sx * 0.12;
      车架组.add(踏板);
    }

    const 靠背垫 = new THREE.Mesh(创建圆角块几何(0.98 * k, 0.90 * k, 0.11 * k, 0.14 * k, 0.026 * k), 坐垫皮材);
    靠背垫.position.set(0, 座椅Y + 0.54 * k, -0.47 * k);
    靠背垫.rotation.x = -0.22;
    靠背垫.castShadow = true;
    车架组.add(靠背垫);

    const 靠背金条 = new THREE.Mesh(创建圆角块几何(0.76 * k, 0.065 * k, 0.095 * k, 0.026 * k, 0.015 * k), 金箍材);
    靠背金条.position.set(0, 座椅Y + 0.80 * k, -0.53 * k);
    靠背金条.rotation.x = -0.22;
    车架组.add(靠背金条);

    // 后方双铁排气管
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 排气管 = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * k, 0.09 * k, 0.46 * k, 12), 钢管黑钛材);
      排气管.rotation.x = Math.PI / 2 - 0.22;
      排气管.position.set(sx * 0.26 * k, -0.14 * k, -0.58 * k);
      车架组.add(排气管);

      const 管口圈 = new THREE.Mesh(new THREE.TorusGeometry(0.074 * k, 0.015 * k, 8, 16), 亮银铬材);
      管口圈.position.set(sx * 0.26 * k, -0.19 * k, -0.80 * k);
      管口圈.rotation.x = -0.22;
      车架组.add(管口圈);

      const 喷口挂点 = new THREE.Object3D();
      喷口挂点.position.set(sx * 0.26 * k, -0.19 * k, -0.82 * k);
      喷口挂点.rotation.x = 0.22;
      车架组.add(喷口挂点);
      this.尾气挂点组.push(喷口挂点);
    }

    // -----------------------------------------
    // 二、大号辐条后轮 + 手推圈 + 高速虚影轨迹扇 + 前向导轮
    // -----------------------------------------
    this.虚影环材 = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const 标记弧几 = 创建圆角块几何(0.055 * k, 0.13 * k, 0.055 * k, 0.02 * k, 0.01 * k);
    const 构建后大轮 = (符号: number, 目标组: THREE.Group) => {
      目标组.position.set(符号 * 轮距半宽, 0, 0);
      this.轮椅枢纽.add(目标组);

      const 外胎几 = new THREE.TorusGeometry(后轮半径 - 0.058 * k, 0.058 * k, 12, 32);
      外胎几.rotateY(Math.PI / 2);
      const 外胎 = new THREE.Mesh(外胎几, 橡胶胎材);
      外胎.castShadow = true;
      目标组.add(外胎);

      const 内圈几 = new THREE.TorusGeometry(后轮半径 - 0.115 * k, 0.023 * k, 10, 28);
      内圈几.rotateY(Math.PI / 2);
      目标组.add(new THREE.Mesh(内圈几, 亮银铬材));

      const 推圈几 = new THREE.TorusGeometry(手推圈半径, 0.024 * k, 10, 30);
      推圈几.rotateY(Math.PI / 2);
      const 推圈 = new THREE.Mesh(推圈几, 亮银铬材);
      推圈.position.x = 符号 * (手推圈半宽 - 轮距半宽);
      目标组.add(推圈);

      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const 桥 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.095 * k, 6), 亮银铬材);
        桥.rotation.z = Math.PI / 2;
        桥.position.set(符号 * 0.045 * k, Math.sin(ang) * 手推圈半径, Math.cos(ang) * 手推圈半径);
        目标组.add(桥);
      }

      const 辐条长 = (后轮半径 - 0.125 * k) * 2;
      for (let i = 0; i < 6; i++) {
        const 辐条 = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * k, 0.01 * k, 辐条长, 6), 亮银铬材);
        辐条.rotation.x = (i * Math.PI) / 6;
        目标组.add(辐条);
      }

      const 轮毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * k, 0.1 * k, 0.12 * k, 14), 金箍材);
      轮毂.rotation.z = Math.PI / 2;
      目标组.add(轮毂);

      const 标记条 = new THREE.Mesh(标记弧几, 金箍材);
      标记条.position.set(符号 * 0.045 * k, 后轮半径 - 0.16 * k, 0);
      目标组.add(标记条);
    };

    this.左大轮旋 = new THREE.Group();
    this.右大轮旋 = new THREE.Group();
    构建后大轮(1, this.左大轮旋);
    构建后大轮(-1, this.右大轮旋);

    const 环几 = new THREE.TorusGeometry(手推圈半径 + 0.025 * k, 0.052 * k, 10, 32);
    环几.rotateY(Math.PI / 2);
    this.左虚影环 = new THREE.Mesh(环几, this.虚影环材);
    this.左虚影环.position.set(手推圈半宽 + 0.015 * k, 0, 0);
    this.左虚影环.visible = false;
    this.标记非导出特效(this.左虚影环);
    this.轮椅枢纽.add(this.左虚影环);

    this.右虚影环 = new THREE.Mesh(环几, this.虚影环材);
    this.右虚影环.position.set(-手推圈半宽 - 0.015 * k, 0, 0);
    this.右虚影环.visible = false;
    this.标记非导出特效(this.右虚影环);
    this.轮椅枢纽.add(this.右虚影环);

    // 氨气冲刺时轮缘摩擦发光火花圈（大轮外沿 + 推圈灼热火星光环）
    this.火花环材 = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const 火花环几 = new THREE.TorusGeometry(后轮半径 - 0.012 * k, 0.028 * k, 8, 32);
    火花环几.rotateY(Math.PI / 2);
    this.左火花环 = new THREE.Mesh(火花环几, this.火花环材);
    this.左火花环.position.set(轮距半宽, 0, 0);
    this.左火花环.visible = false;
    this.标记非导出特效(this.左火花环);
    this.轮椅枢纽.add(this.左火花环);

    this.右火花环 = new THREE.Mesh(火花环几, this.火花环材);
    this.右火花环.position.set(-轮距半宽, 0, 0);
    this.右火花环.visible = false;
    this.标记非导出特效(this.右火花环);
    this.轮椅枢纽.add(this.右火花环);

    // 预分配 52 颗高速飞溅火花条（零运行时内存分配）
    const 火花条几 = new THREE.ConeGeometry(0.024 * k, 0.24 * k, 4);
    火花条几.rotateX(Math.PI / 2);
    const 火花色材表 = [
      new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    ];
    this.轮子火花池 = [];
    for (let i = 0; i < 52; i++) {
      const mesh = new THREE.Mesh(火花条几, 火花色材表[i % 火花色材表.length]);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.轮子火花池.push({
        mesh,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 99,
        寿命: 0.25,
        粗度: 1,
        长度: 1,
      });
    }

    // 极快旋转时在推圈周围扫出的 6 层手臂模糊轨迹扇（紧贴圆周轨掠影）
    this.左轨迹片 = [];
    this.右轨迹片 = [];
    const 残影刃几 = 创建飞月残影几何(k);
    const 创建轨迹扇 = (符号: number, 目标表: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[]) => {
      for (let i = 0; i < 6; i++) {
        const 材 = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const 组 = new THREE.Group();
        const 手影 = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * k, 0.20 * k, 4, 8), 材);
        手影.scale.set(0.75, 1.0, 1.15);
        const 臂刀影 = new THREE.Mesh(残影刃几, 材);
        臂刀影.position.set(-符号 * 0.14 * k, 0.04 * k, -0.06 * k);
        臂刀影.rotation.set(0, Math.PI * 0.5, 符号 * 0.48);
        组.add(手影, 臂刀影);
        组.visible = false;
        this.标记非导出特效(组);
        this.轮椅枢纽.add(组);
        目标表.push({ 组, 材 });
      }
    };
    创建轨迹扇(1, this.左轨迹片);
    创建轨迹扇(-1, this.右轨迹片);

    // 前向导轮（圆弧抱叉替代方块）
    const 构建前导轮 = (符号: number, 叉组: THREE.Group, 轮旋组: THREE.Group) => {
      叉组.position.set(符号 * 0.48 * k, -后轮半径 + 前轮半径 + 0.08 * k, 前轴相对Z);
      this.轮椅枢纽.add(叉组);

      const 叉顶 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.038 * k, 0.055 * k, 12), 亮银铬材);
      叉顶.position.set(0, 0.04 * k, 0);
      叉组.add(叉顶);
      for (const side of [-1, 1]) {
        const 叉臂 = new THREE.Mesh(new THREE.CapsuleGeometry(0.014 * k, 0.10 * k, 4, 8), 亮银铬材);
        叉臂.position.set(side * 0.048 * k, -0.025 * k, -0.01 * k);
        叉臂.rotation.x = 0.18;
        叉臂.rotation.z = -side * 0.15;
        叉组.add(叉臂);
      }

      轮旋组.position.set(0, -0.08 * k, -0.02 * k);
      叉组.add(轮旋组);

      const 小胎几 = new THREE.TorusGeometry(前轮半径 - 0.038 * k, 0.038 * k, 10, 20);
      小胎几.rotateY(Math.PI / 2);
      轮旋组.add(new THREE.Mesh(小胎几, 橡胶胎材));

      const 小毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.08 * k, 0.08 * k, 12), 亮银铬材);
      小毂.rotation.z = Math.PI / 2;
      轮旋组.add(小毂);
    };

    this.左前叉 = new THREE.Group();
    this.右前叉 = new THREE.Group();
    this.左前轮旋 = new THREE.Group();
    this.右前轮旋 = new THREE.Group();
    构建前导轮(1, this.左前叉, this.左前轮旋);
    构建前导轮(-1, this.右前叉, this.右前轮旋);

    // -----------------------------------------
    // 三、漂移贴地触点
    // -----------------------------------------
    this.漂移触点组 = [];
    const 触点配置: [string, number, number][] = [
      ['monkey-rear-l', 轮距半宽, 0],
      ['monkey-rear-r', -轮距半宽, 0],
      ['monkey-front-l', 0.48 * k, 前轴相对Z],
      ['monkey-front-r', -0.48 * k, 前轴相对Z],
    ];
    for (const [键后缀, px, pz] of 触点配置) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(px, -后轮半径 + 0.015 * k, pz);
      this.轮椅枢纽.add(挂点);
      this.漂移触点组.push({
        键后缀,
        挂点,
        贴地: true,
        宽: 键后缀.includes('rear') ? 0.16 : 0.09,
        轨色: [0.12, 0.11, 0.1],
        烟色: [0.98, 0.90, 0.56],
        烟起大: 0.72,
        烟终大: 2.6,
        烟频: 键后缀.includes('rear') ? 42 : 20,
        烟浓: 0.46,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }

    // -----------------------------------------
    // 四、放大版霍金瘫坐大圣（有机流线肌骨 + 多关节腿脚 + 灵长类手爪）
    // -----------------------------------------
    const km = k * m;
    this.猴躯组 = new THREE.Group();
    this.猴躯组.position.set(0, 座椅Y + 0.10 * k, 0.08 * k);
    this.轮椅枢纽.add(this.猴躯组);

    const 裤纹 = 获取大圣裤纹();
    const 大圣裤材 = new THREE.MeshStandardMaterial({
      map: 裤纹,
      color: 裤纹 ? 0xffffff : 0xd4831a,
      roughness: 0.78,
      metalness: 0.04,
    });
    const 裤腰布材 = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.80, metalness: 0.05 });
    const 裤口束材 = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.84, metalness: 0.05 });

    // 立体宽松虎皮长裤臀裆 + 折边红腰封 + 双股金头裤绳
    const 裤臀几 = 创建解剖节段几何(
      -0.135 * km,
      0.135 * km,
      (u) => (0.222 + Math.sin(u * Math.PI) * 0.062) * km,
      (u, x, z) => {
        const 褶 = 1 + Math.sin(Math.atan2(z, x) * 6 + u * 4) * 0.025;
        return [x * 1.18 * 褶, z * 0.90 * 褶 + Math.sin(u * Math.PI) * 0.014 * km];
      },
      14,
      18
    );
    const 裤臀 = new THREE.Mesh(裤臀几, 大圣裤材);
    裤臀.castShadow = true;
    this.猴躯组.add(裤臀);

    // 红布松紧裤腰与前端抽绳结
    const 裤腰圈几 = 创建解剖节段几何(
      0.032 * km,
      0.118 * km,
      (u) => (0.244 - Math.pow(u, 1.3) * 0.022 + Math.sin(u * Math.PI) * 0.012) * km,
      (_u, x, z) => [x * 1.15, z * 0.88],
      10,
      18
    );
    const 裤腰圈 = new THREE.Mesh(裤腰圈几, 裤腰布材);
    裤腰圈.castShadow = true;
    this.猴躯组.add(裤腰圈);

    const 腰金边 = new THREE.Mesh(new THREE.TorusGeometry(0.234 * km, 0.013 * km, 8, 24), 金箍材);
    腰金边.rotation.x = Math.PI * 0.5;
    腰金边.scale.set(1.13, 0.88, 1.0);
    腰金边.position.set(0, 0.072 * km, 0);
    this.猴躯组.add(腰金边);

    const 裤绳结 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * km, 8, 8), 金箍材);
    裤绳结.position.set(0, 0.075 * km, 0.214 * km);
    this.猴躯组.add(裤绳结);
    for (const sx of [-1, 1]) {
      const 抽绳 = new THREE.Mesh(
        创建变径弯管几何(
          [
            new THREE.Vector3(sx * 0.008 * km, 0.070 * km, 0.214 * km),
            new THREE.Vector3(sx * 0.024 * km, 0.018 * km, 0.236 * km),
            new THREE.Vector3(sx * 0.030 * km, -0.042 * km, 0.230 * km),
          ],
          (u) => (0.0085 - u * 0.0015) * km,
          6,
          6
        ),
        金箍材
      );
      this.猴躯组.add(抽绳);
    }

    // 斜搭在右大腿外侧的软褶红毯子（既保留梗点又完整亮出双腿虎皮裤）
    const 破毯双面材 = 破毯红材.clone();
    破毯双面材.side = THREE.DoubleSide;
    this.盖腿毯网格 = new THREE.Mesh(创建盖腿披毯几何(km), 破毯双面材);
    this.盖腿毯网格.position.set(0, 0.04 * km, 0.02 * km);
    this.盖腿毯网格.castShadow = true;
    this.猴躯组.add(this.盖腿毯网格);

    // 雕琢带布褶的宽松虎皮裤腿（大腿裤筒 -> 护膝布褶 -> 小腿收褶裤筒 -> 束口裤脚 -> 毛踝猴脚）
    const 大腿裤几何 = 创建解剖节段几何(
      -0.045 * km,
      0.385 * km,
      (u) => {
        const 根 = 0.132 * (1 - u);
        const 裤褶 = Math.sin(u * Math.PI * 3.2) * 0.009 + Math.sin(Math.pow(u, 0.85) * Math.PI) * 0.036;
        const 膝口 = 0.078 * u;
        return (根 + 裤褶 + 膝口) * km;
      },
      (u, x, z) => {
        const 拱Y = Math.sin(u * Math.PI) * 0.016 * km;
        return [x * 1.02, z * 1.10 + 拱Y];
      },
      16,
      16
    );
    大腿裤几何.rotateX(Math.PI * 0.5 + 0.16);

    const 小腿裤几何 = 创建解剖节段几何(
      -0.245 * km,
      0.032 * km,
      (u) => {
        // u=0 为束口下缘 (-0.245*km), u=1 为膝盖上方 (+0.032*km)
        const 堆褶 = Math.exp(-Math.pow((u - 0.18) / 0.14, 2)) * 0.024; // 束脚口上方堆叠布褶
        const 裤筒腹 = Math.sin(u * Math.PI) * 0.022;
        return (0.056 + 堆褶 + 裤筒腹 + u * 0.022) * km;
      },
      (u, x, z) => {
        const 堆褶波 = 1 + Math.sin(u * Math.PI * 4) * 0.035;
        return [x * 1.02 * 堆褶波, z * 1.08 * 堆褶波];
      },
      16,
      16
    );

    const 裸露小腿踝几 = 创建解剖节段几何(
      -0.355 * km,
      -0.23 * km,
      (u) => (0.041 + u * 0.008) * km,
      undefined,
      8,
      12
    );

    const 构建猴脚 = (符号: number): THREE.Group => {
      const 脚组 = new THREE.Group();
      // 足弓掌骨体（桃肉色，后跟圆、足弓收、前掌宽）
      const 脚掌几 = 创建解剖节段几何(
        -0.045 * km,
        0.135 * km,
        (u) => {
          const 跟 = 0.042 * (1 - u);
          const 掌 = Math.sin(Math.pow(u, 1.35) * Math.PI * 0.82) * 0.032 + 0.036 * u;
          return (跟 + 掌) * km;
        },
        (u, x, z) => {
          const 宽度展 = 0.92 + u * 0.34;
          const 扁度 = 0.54 - u * 0.10;
          const 弓起 = Math.sin(u * Math.PI) * 0.010 * km;
          return [x * 宽度展, z * 扁度 + 弓起];
        },
        12,
        14
      );
      脚掌几.rotateX(Math.PI * 0.5);
      const 脚掌 = new THREE.Mesh(脚掌几, 猴皮桃材);
      脚掌.position.set(0, -0.012 * km, 0);
      脚掌.castShadow = true;
      脚组.add(脚掌);

      // 四根弯曲前脚趾（长度渐变）
      const 趾偏X表 = [-0.030, -0.010, 0.011, 0.031];
      const 趾长表 = [0.064, 0.072, 0.066, 0.052];
      for (let tIdx = 0; tIdx < 4; tIdx++) {
        const bx = (趾偏X表[tIdx] * 符号) * km;
        const len = 趾长表[tIdx] * km;
        const 趾几 = 创建变径弯管几何(
          [
            new THREE.Vector3(bx, -0.006 * km, 0.112 * km),
            new THREE.Vector3(bx * 1.08, -0.002 * km, 0.112 * km + len * 0.45),
            new THREE.Vector3(bx * 1.15, -0.018 * km, 0.112 * km + len),
          ],
          (u) => (0.0145 - u * 0.0035) * km,
          8,
          8
        );
        const 趾 = new THREE.Mesh(趾几, 猴皮桃材);
        趾.castShadow = true;
        脚组.add(趾);
      }

      // 灵长类内侧对握大脚趾（拇趾）
      const 拇趾几 = 创建变径弯管几何(
        [
          new THREE.Vector3(-符号 * 0.034 * km, -0.008 * km, 0.055 * km),
          new THREE.Vector3(-符号 * 0.056 * km, -0.006 * km, 0.088 * km),
          new THREE.Vector3(-符号 * 0.052 * km, -0.016 * km, 0.118 * km),
        ],
        (u) => (0.017 - u * 0.003) * km,
        8,
        8
      );
      const 拇趾 = new THREE.Mesh(拇趾几, 猴皮桃材);
      脚组.add(拇趾);

      return 脚组;
    };

    const 构建猴腿 = (符号: number, 腿组: THREE.Group, 膝枢: THREE.Group, 踝枢: THREE.Group) => {
      腿组.position.set(符号 * 0.21 * km, -0.01 * km, 0.06 * km);
      this.猴躯组.add(腿组);

      const 大腿裤 = new THREE.Mesh(大腿裤几何, 大圣裤材);
      大腿裤.castShadow = true;
      腿组.add(大腿裤);

      膝枢.position.set(符号 * 0.012 * km, -0.055 * km, 0.355 * km);
      腿组.add(膝枢);

      // 膝关节褶皱包布（踢腿屈伸不断层露肉）
      const 膝部布褶 = new THREE.Mesh(new THREE.SphereGeometry(0.075 * km, 12, 10), 大圣裤材);
      膝部布褶.scale.set(1.02, 0.96, 1.08);
      膝枢.add(膝部布褶);

      const 小腿摆组 = new THREE.Group();
      小腿摆组.rotation.x = -0.34;
      膝枢.add(小腿摆组);

      const 小腿裤 = new THREE.Mesh(小腿裤几何, 大圣裤材);
      小腿裤.castShadow = true;
      小腿摆组.add(小腿裤);

      // 罗纹束脚裤口 + 细金边滚条
      const 裤脚束口 = new THREE.Mesh(new THREE.TorusGeometry(0.053 * km, 0.016 * km, 10, 18), 裤口束材);
      裤脚束口.rotation.x = Math.PI * 0.5;
      裤脚束口.position.y = -0.242 * km;
      小腿摆组.add(裤脚束口);

      const 裤脚金线 = new THREE.Mesh(new THREE.TorusGeometry(0.064 * km, 0.006 * km, 6, 18), 金箍材);
      裤脚金线.rotation.x = Math.PI * 0.5;
      裤脚金线.position.y = -0.228 * km;
      小腿摆组.add(裤脚金线);

      // 裤脚下方露出一截棕色猴踝，自然过渡到光脚丫
      const 毛踝 = new THREE.Mesh(裸露小腿踝几, 猴毛棕材);
      毛踝.castShadow = true;
      小腿摆组.add(毛踝);

      踝枢.position.set(0, -0.32 * km, 0.115 * km);
      膝枢.add(踝枢);

      const 踝毛圈 = new THREE.Mesh(new THREE.SphereGeometry(0.044 * km, 10, 8), 猴毛棕材);
      踝枢.add(踝毛圈);

      const 猴脚 = 构建猴脚(符号);
      猴脚.rotation.set(0.10, 符号 * 0.20, 0);
      踝枢.add(猴脚);
    };

    this.左腿组 = new THREE.Group();
    this.右腿组 = new THREE.Group();
    this.左膝枢 = new THREE.Group();
    this.右膝枢 = new THREE.Group();
    this.左踝枢 = new THREE.Group();
    this.右踝枢 = new THREE.Group();
    构建猴腿(1, this.左腿组, this.左膝枢, this.左踝枢);
    构建猴腿(-1, this.右腿组, this.右膝枢, this.右踝枢);

    // 五节流畅渐细长猴尾 + 毛绒尾梢
    this.猴尾段 = [];
    let 尾父: THREE.Object3D = this.猴躯组;
    for (let i = 0; i < 5; i++) {
      const 尾骨 = new THREE.Group();
      尾骨.position.set(0, i === 0 ? -0.03 * k : 0, i === 0 ? -0.32 * k : -0.24 * k);
      尾父.add(尾骨);
      const 粗起 = (0.046 - i * 0.0065) * km;
      const 粗止 = (0.039 - i * 0.0065) * km;
      const 尾肉几 = 创建解剖节段几何(
        -0.25 * k,
        0.02 * k,
        (u) => 粗止 + (粗起 - 粗止) * u,
        undefined,
        8,
        10
      );
      尾肉几.rotateX(Math.PI * 0.5);
      const 尾肉 = new THREE.Mesh(尾肉几, 猴毛棕材);
      尾骨.add(尾肉);
      if (i === 4) {
        const 尾梢几 = 创建解剖节段几何(
          -0.14 * k,
          0.02 * k,
          (u) => (0.012 + Math.sin(u * Math.PI) * 0.026) * km,
          undefined,
          8,
          10
        );
        尾梢几.rotateX(Math.PI * 0.5);
        const 尾梢 = new THREE.Mesh(尾梢几, 猴毛棕材);
        尾梢.position.set(0, 0, -0.22 * k);
        尾骨.add(尾梢);
      }
      this.猴尾段.push(尾骨);
      尾父 = 尾骨;
    }

    // 雕琢健硕上身躯干（斜方肌、胸廓、收腰、柔和前倾脊线）
    this.上身组 = new THREE.Group();
    this.上身组.position.set(0, 0.05 * km, 0.02 * k);
    this.猴躯组.add(this.上身组);

    const 躯干几何 = 创建解剖节段几何(
      -0.02 * km,
      0.56 * km,
      (u) => {
        const 腰 = 0.215 * (1 - u);
        const 胸廓隆 = Math.exp(-Math.pow((u - 0.64) / 0.26, 2)) * 0.068;
        const 颈收 = u > 0.84 ? -((u - 0.84) / 0.16) * 0.09 : 0;
        return (腰 + 胸廓隆 + 0.16 * u + 颈收) * km;
      },
      (u, x, z) => {
        const 肩展 = 1.05 + Math.sin(u * Math.PI * 0.85) * 0.22;
        const 胸厚 = 0.76 + Math.exp(-Math.pow((u - 0.62) / 0.28, 2)) * 0.10;
        const 脊弧Z = Math.sin(u * Math.PI) * 0.028 * km;
        return [x * 肩展, z * 胸厚 + 脊弧Z];
      },
      18,
      18
    );
    const 胸膛 = new THREE.Mesh(躯干几何, 猴毛棕材);
    胸膛.castShadow = true;
    this.上身组.add(胸膛);

    // 贴合胸廓曲面的桃色胸腹皮毛斑
    const 胸腹皮几 = 创建解剖节段几何(
      0.04 * km,
      0.47 * km,
      (u) => (0.145 + Math.sin(u * Math.PI * 0.9) * 0.055) * km,
      (u, x, z) => [x * 0.96, z * 0.42 + Math.sin(u * Math.PI) * 0.018 * km],
      14,
      14
    );
    const 胸毛肚皮 = new THREE.Mesh(胸腹皮几, 猴皮桃材);
    胸毛肚皮.position.set(0, 0, 0.125 * km);
    this.上身组.add(胸毛肚皮);

    // 破红领巾 + 两侧两段式柔软迎风飘带
    const 红领巾 = new THREE.Mesh(new THREE.TorusGeometry(0.158 * km, 0.042 * km, 10, 20), 破毯红材);
    红领巾.rotation.x = Math.PI / 2;
    红领巾.position.set(0, 0.50 * km, 0.03 * k);
    this.上身组.add(红领巾);

    const 飘带上半几 = 创建飘带几何(0.24 * km, 0.088 * km, 0.018 * km);
    const 飘带尾梢几 = 创建飘带几何(0.22 * km, 0.076 * km, 0.014 * km);

    this.红领巾飘带左 = new THREE.Mesh(飘带上半几, 破毯红材);
    this.红领巾飘带左.position.set(0.12 * km, 0.49 * km, -0.02 * k);
    this.上身组.add(this.红领巾飘带左);
    this.左飘带梢 = new THREE.Mesh(飘带尾梢几, 破毯红材);
    this.左飘带梢.position.set(0, 0, -0.22 * km);
    this.红领巾飘带左.add(this.左飘带梢);

    this.红领巾飘带右 = new THREE.Mesh(飘带上半几, 破毯红材);
    this.红领巾飘带右.position.set(-0.12 * km, 0.49 * km, -0.02 * k);
    this.上身组.add(this.红领巾飘带右);
    this.右飘带梢 = new THREE.Mesh(飘带尾梢几, 破毯红材);
    this.右飘带梢.position.set(0, 0, -0.22 * km);
    this.红领巾飘带右.add(this.右飘带梢);

    // -----------------------------------------
    // 五、放大版霍金歪瘫大圣脑袋（圆润颊毛、弧面招风耳、软舌与架耳镜腿）
    // -----------------------------------------
    this.头部组 = new THREE.Group();
    this.头部组.position.set(0, 0.55 * km, 0.05 * k);
    this.上身组.add(this.头部组);

    const 猴脑壳 = new THREE.Mesh(new THREE.SphereGeometry(0.245 * km, 18, 16), 猴毛棕材);
    猴脑壳.position.set(0, 0.17 * km, 0.02 * km);
    猴脑壳.castShadow = true;
    this.头部组.add(猴脑壳);

    const 脸盘 = new THREE.Mesh(new THREE.SphereGeometry(0.195 * km, 16, 14), 猴皮桃材);
    脸盘.scale.set(1.04, 0.92, 0.62);
    脸盘.position.set(0, 0.17 * km, 0.17 * km);
    this.头部组.add(脸盘);

    // 立体猴吻、鼻梁鼻孔、歪咧上下唇、深凹口腔与犬齿
    const 嘴筒 = new THREE.Mesh(new THREE.SphereGeometry(0.146 * km, 18, 14), 猴皮桃材);
    嘴筒.scale.set(1.06, 0.72, 0.96);
    嘴筒.position.set(0, 0.094 * km, 0.222 * km);
    this.头部组.add(嘴筒);

    const 嘴深肌材 = new THREE.MeshStandardMaterial({ color: 0xdfa064, roughness: 0.72, metalness: 0.02 });
    const 口腔暗腔材 = new THREE.MeshStandardMaterial({ color: 0x24080b, roughness: 0.88, metalness: 0.02 });
    const 牙釉白材 = new THREE.MeshStandardMaterial({ color: 0xf8f3e4, roughness: 0.26, metalness: 0.04 });

    // 猴鼻梁隆起与双侧鼻翼、鼻孔（置于眼镜鼻梁下方，不挡镜片）
    const 鼻梁 = new THREE.Mesh(
      创建变径弯管几何(
        [
          new THREE.Vector3(0, 0.168 * km, 0.285 * km),
          new THREE.Vector3(0, 0.145 * km, 0.324 * km),
          new THREE.Vector3(0, 0.128 * km, 0.342 * km),
        ],
        (u) => (0.018 + u * 0.012) * km,
        8,
        8
      ),
      嘴深肌材
    );
    this.头部组.add(鼻梁);

    for (const sx of [-1, 1]) {
      const 鼻翼 = new THREE.Mesh(new THREE.SphereGeometry(0.022 * km, 10, 8), 嘴深肌材);
      鼻翼.scale.set(1.05, 0.86, 0.9);
      鼻翼.position.set(sx * 0.022 * km, 0.126 * km, 0.336 * km);
      this.头部组.add(鼻翼);

      const 鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.010 * km, 8, 6), 口腔暗腔材);
      鼻孔.scale.set(0.95, 1.15, 0.65);
      鼻孔.position.set(sx * 0.021 * km, 0.123 * km, 0.351 * km);
      this.头部组.add(鼻孔);
    }

    // 深嵌式歪咧口腔暗窝（嵌入嘴筒内部而非浮贴黑球）
    const 口腔深槽 = new THREE.Mesh(new THREE.SphereGeometry(0.074 * km, 14, 10), 口腔暗腔材);
    口腔深槽.scale.set(1.18, 0.56, 0.72);
    口腔深槽.position.set(-0.014 * km, 0.046 * km, 0.305 * km);
    口腔深槽.rotation.z = -0.22;
    this.头部组.add(口腔深槽);

    // 歪嘴弧形上唇（带有灵猴咧嘴弧度，覆盖牙龈与口角）
    const 上唇 = new THREE.Mesh(
      创建变径弯管几何(
        [
          new THREE.Vector3(-0.088 * km, 0.044 * km, 0.302 * km),
          new THREE.Vector3(-0.042 * km, 0.068 * km, 0.348 * km),
          new THREE.Vector3(0.0, 0.080 * km, 0.358 * km),
          new THREE.Vector3(0.044 * km, 0.078 * km, 0.346 * km),
          new THREE.Vector3(0.084 * km, 0.066 * km, 0.304 * km),
        ],
        (u) => (0.015 + Math.sin(u * Math.PI) * 0.008) * km,
        12,
        8
      ),
      嘴深肌材
    );
    this.头部组.add(上唇);

    // 上排四颗小板牙 + 两侧猴犬牙，露出狡黠大圣歪笑表情
    const 牙X表 = [-0.032, -0.011, 0.011, 0.032];
    for (const tx of 牙X表) {
      const 门牙 = new THREE.Mesh(new THREE.SphereGeometry(0.0115 * km, 8, 8), 牙釉白材);
      门牙.scale.set(0.86, 1.18, 0.68);
      门牙.position.set(tx * km - 0.004 * km, 0.060 * km - tx * 0.16 * km, 0.342 * km - Math.abs(tx) * 0.15 * km);
      this.头部组.add(门牙);
    }
    for (const sx of [-1, 1]) {
      const 犬牙 = new THREE.Mesh(new THREE.ConeGeometry(0.011 * km, 0.025 * km, 8), 牙釉白材);
      犬牙.rotation.x = Math.PI;
      犬牙.rotation.z = sx * 0.16;
      犬牙.position.set(sx * 0.048 * km - 0.004 * km, 0.056 * km - sx * 0.008 * km, 0.328 * km);
      this.头部组.add(犬牙);
    }

    // 下唇兜与立体下巴（承托吐出的软舌）
    const 下唇 = new THREE.Mesh(
      创建变径弯管几何(
        [
          new THREE.Vector3(-0.082 * km, 0.026 * km, 0.298 * km),
          new THREE.Vector3(-0.038 * km, 0.014 * km, 0.336 * km),
          new THREE.Vector3(0.006 * km, 0.022 * km, 0.344 * km),
          new THREE.Vector3(0.048 * km, 0.034 * km, 0.332 * km),
          new THREE.Vector3(0.080 * km, 0.054 * km, 0.298 * km),
        ],
        (u) => (0.014 + Math.sin(u * Math.PI) * 0.007) * km,
        12,
        8
      ),
      嘴深肌材
    );
    this.头部组.add(下唇);

    const 下巴 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * km, 12, 10), 猴皮桃材);
    下巴.scale.set(1.02, 0.62, 0.92);
    下巴.position.set(-0.004 * km, 0.002 * km, 0.268 * km);
    this.头部组.add(下巴);

    this.舌头网格 = new THREE.Mesh(创建软舌几何(km), 舌头材);
    this.舌头网格.position.set(-0.028 * km, 0.028 * km, 0.316 * km);
    this.舌头网格.rotation.set(0.24, -0.06, -0.35);
    this.头部组.add(this.舌头网格);

    // 雕琢外翻弧耳 + 颊侧毛簇
    const 耳外廓几 = 创建解剖节段几何(
      -0.022 * km,
      0.026 * km,
      (u) => (0.115 - Math.pow(u, 1.4) * 0.02) * km,
      (_u, x, z) => [x * 0.94, z * 1.12],
      6,
      16
    );
    耳外廓几.rotateX(Math.PI * 0.5);

    for (const sx of [-1, 1]) {
      const 耳组 = new THREE.Group();
      耳组.position.set(sx * 0.245 * km, 0.19 * km, 0.02 * km);
      耳组.rotation.set(0, sx * 0.32, sx * 0.18);
      this.头部组.add(耳组);

      const 耳背 = new THREE.Mesh(耳外廓几, 猴毛棕材);
      耳组.add(耳背);
      const 耳轮 = new THREE.Mesh(new THREE.TorusGeometry(0.095 * km, 0.020 * km, 8, 18), 猴皮桃材);
      耳轮.scale.set(0.92, 1.12, 0.72);
      耳轮.position.z = 0.012 * km;
      耳组.add(耳轮);
      const 耳窝 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * km, 12, 10), 猴皮桃材);
      耳窝.scale.set(0.9, 1.05, 0.30);
      耳窝.position.z = 0.016 * km;
      耳组.add(耳窝);

      const 颊毛 = new THREE.Mesh(
        创建变径弯管几何(
          [
            new THREE.Vector3(sx * 0.175 * km, 0.165 * km, 0.14 * km),
            new THREE.Vector3(sx * 0.225 * km, 0.115 * km, 0.15 * km),
            new THREE.Vector3(sx * 0.205 * km, 0.065 * km, 0.18 * km),
          ],
          (u) => (0.042 - u * 0.018) * km,
          8,
          8
        ),
        猴毛棕材
      );
      this.头部组.add(颊毛);
    }

    for (const sx of [-1, 1]) {
      const 眼珠 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * km, 10, 8), 眼白材);
      眼珠.position.set(sx * 0.08 * k * m, 0.195 * km, 0.24 * km);
      this.头部组.add(眼珠);

      const 瞳孔 = new THREE.Mesh(new THREE.SphereGeometry(0.024 * km, 8, 8), 黑瞳材);
      瞳孔.position.set(sx * 0.08 * km + 0.012 * km, 0.19 * km, 0.28 * km);
      this.头部组.add(瞳孔);

      const 上眼皮 = new THREE.Mesh(
        new THREE.SphereGeometry(0.052 * km, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        猴毛棕材
      );
      上眼皮.position.set(sx * 0.08 * km, 0.198 * km, 0.241 * km);
      上眼皮.rotation.x = 0.22;
      this.头部组.add(上眼皮);

      const 镜框 = new THREE.Mesh(new THREE.TorusGeometry(0.072 * km, 0.01 * km, 8, 18), 眼镜框材);
      镜框.position.set(sx * 0.082 * km, 0.19 * km, 0.305 * km);
      镜框.rotation.z = -0.14;
      this.头部组.add(镜框);

      const 镜片 = new THREE.Mesh(new THREE.CircleGeometry(0.066 * km, 16), 镜片材);
      镜片.position.set(sx * 0.082 * km, 0.19 * km, 0.306 * km);
      this.头部组.add(镜片);

      const 镜腿 = new THREE.Mesh(
        创建变径弯管几何(
          [
            new THREE.Vector3(sx * 0.152 * km, 0.198 * km, 0.30 * km),
            new THREE.Vector3(sx * 0.225 * km, 0.215 * km, 0.18 * km),
            new THREE.Vector3(sx * 0.24 * km, 0.225 * km, 0.03 * km),
          ],
          () => 0.0065 * km,
          8,
          6
        ),
        眼镜框材
      );
      this.头部组.add(镜腿);
    }
    const 眼镜鼻梁 = new THREE.Mesh(
      创建变径弯管几何(
        [
          new THREE.Vector3(-0.025 * km, 0.196 * km, 0.306 * km),
          new THREE.Vector3(0, 0.208 * km, 0.312 * km),
          new THREE.Vector3(0.025 * km, 0.196 * km, 0.306 * km),
        ],
        () => 0.007 * km,
        6,
        6
      ),
      眼镜框材
    );
    this.头部组.add(眼镜鼻梁);

    const 金箍 = new THREE.Mesh(new THREE.TorusGeometry(0.232 * km, 0.028 * km, 10, 28), 金箍材);
    金箍.rotation.x = Math.PI / 2 - 0.16;
    金箍.position.set(0, 0.28 * km, 0.03 * km);
    this.头部组.add(金箍);
    for (const sx of [-1, 1]) {
      const 卷角 = new THREE.Mesh(new THREE.TorusGeometry(0.04 * km, 0.016 * km, 8, 14), 金箍材);
      卷角.position.set(sx * 0.048 * km, 0.30 * km, 0.245 * km);
      卷角.rotation.y = sx * 0.4;
      this.头部组.add(卷角);
    }

    // -----------------------------------------
    // 六、解剖级雕塑粗臂骨骼与五指灵长类手爪
    // -----------------------------------------
    const 上臂长 = 0.56 * k;
    const 前臂长 = 0.60 * k;

    const 创建雕琢上臂几何 = (符号: number) =>
      创建解剖节段几何(
        -0.055 * km,
        上臂长 + 0.03 * km,
        (u) => {
          const 三角肌 = Math.exp(-Math.pow((u - 0.16) / 0.14, 2)) * 0.042;
          const 上臂腹 = Math.sin(u * Math.PI) * 0.024;
          const 肘收 = 0.054 + (1 - u) * 0.014;
          return (肘收 + 三角肌 + 上臂腹) * km;
        },
        (u, x, z) => {
          const 外展 = Math.exp(-Math.pow((u - 0.18) / 0.16, 2)) * 符号 * 0.014 * km;
          const 前弓 = Math.sin(u * Math.PI) * 0.012 * km;
          return [x * 1.04 + 外展, z * 0.98 + 前弓];
        },
        16,
        14
      );

    const 创建雕琢前臂几何 = (符号: number) =>
      创建解剖节段几何(
        -0.042 * km,
        前臂长 + 0.015 * km,
        (u) => {
          const 肘头 = Math.exp(-Math.pow(u / 0.14, 2)) * 0.022;
          const 肱桡肌 = Math.exp(-Math.pow((u - 0.32) / 0.24, 2)) * 0.036;
          const 渐细 = 0.052 * (1 - u) + 0.034 * u;
          return (渐细 + 肘头 + 肱桡肌) * km;
        },
        (u, x, z) => {
          const 腕扁 = 1.0 - u * 0.24;
          const 外隆 = Math.exp(-Math.pow((u - 0.30) / 0.22, 2)) * 符号 * 0.010 * km;
          return [x * (0.94 + (1 - u) * 0.10) + 外隆, z * (0.98 + 腕扁 * 0.12)];
        },
        16,
        14
      );

    const 构建猴手 = (符号: number, 手组: THREE.Group) => {
      // 腕部毛皮过渡圈
      const 腕毛 = new THREE.Mesh(
        创建解剖节段几何(-0.022 * km, 0.018 * km, (u) => (0.040 - u * 0.004) * km, undefined, 6, 10),
        猴毛棕材
      );
      手组.add(腕毛);

      // 掌心本体（略向内侧 -符号*X 凹握，指根宽、腕部收窄）
      const 手掌几 = 创建解剖节段几何(
        -0.008 * km,
        0.072 * km,
        (u) => (0.036 + Math.sin(u * Math.PI * 0.85) * 0.014 + u * 0.006) * km,
        (u, x, z) => [x * (0.58 - u * 0.08) + 符号 * 0.016 * km, z * (1.02 + u * 0.28)],
        10,
        12
      );
      const 手掌 = new THREE.Mesh(手掌几, 猴皮桃材);
      手掌.castShadow = true;
      手组.add(手掌);

      // 四根弯曲抓握手指（包绕掌心内侧与金箍棒杆体）
      const 指Z分布 = [0.034, 0.012, -0.011, -0.032];
      const 指长系数 = [0.94, 1.04, 0.98, 0.82];
      for (let f = 0; f < 4; f++) {
        const fz = 指Z分布[f] * km;
        const fl = 指长系数[f];
        const 指几 = 创建变径弯管几何(
          [
            new THREE.Vector3(符号 * 0.020 * km, 0.068 * km, fz),
            new THREE.Vector3(符号 * 0.002 * km, (0.068 + 0.038 * fl) * km, fz * 1.05),
            new THREE.Vector3(-符号 * 0.026 * km, (0.068 + 0.044 * fl) * km, fz * 1.04),
            new THREE.Vector3(-符号 * 0.034 * km, (0.068 + 0.018 * fl) * km, fz * 0.98),
          ],
          (u) => (0.0135 - u * 0.0032) * km,
          10,
          8
        );
        const 指 = new THREE.Mesh(指几, 猴皮桃材);
        指.castShadow = true;
        手组.add(指);
      }

      // 灵长类对握大拇指（大鱼际鼓包 + 弯曲拇指）
      const 大鱼际 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * km, 10, 8), 猴皮桃材);
      大鱼际.scale.set(0.85, 1.25, 0.95);
      大鱼际.position.set(符号 * 0.006 * km, 0.030 * km, 0.036 * km);
      手组.add(大鱼际);

      const 拇指几 = 创建变径弯管几何(
        [
          new THREE.Vector3(符号 * 0.004 * km, 0.034 * km, 0.044 * km),
          new THREE.Vector3(-符号 * 0.018 * km, 0.058 * km, 0.056 * km),
          new THREE.Vector3(-符号 * 0.034 * km, 0.072 * km, 0.036 * km),
        ],
        (u) => (0.016 - u * 0.003) * km,
        8,
        8
      );
      const 拇指 = new THREE.Mesh(拇指几, 猴皮桃材);
      拇指.castShadow = true;
      手组.add(拇指);
    };

    const 构建单臂 = (
      符号: number,
      肩组: THREE.Group,
      肘组: THREE.Group,
      手组: THREE.Group
    ): { 二头肌: THREE.Mesh; 前臂肌: THREE.Mesh } => {
      肩组.position.set(符号 * 0.30 * km, 0.45 * km, 0.03 * k);
      this.上身组.add(肩组);

      const 上臂柱 = new THREE.Mesh(创建雕琢上臂几何(符号), 猴毛棕材);
      上臂柱.castShadow = true;
      肩组.add(上臂柱);

      // 顺滑贴合上臂前缘的梭形肱二头肌峰（发力时随动作鼓胀而不突兀）
      const 二头肌几 = 创建解剖节段几何(
        -0.11 * km,
        0.11 * km,
        (u) => Math.sin(u * Math.PI) * 0.056 * km,
        (_u, x, z) => [x * 0.95, z * 0.88],
        10,
        10
      );
      const 二头肌 = new THREE.Mesh(二头肌几, this.紧绷肌材!);
      二头肌.position.set(符号 * 0.016 * km, 上臂长 * 0.50, 0.042 * km);
      二头肌.castShadow = true;
      肩组.add(二头肌);

      肘组.position.set(0, 上臂长, 0);
      肩组.add(肘组);

      const 前臂柱 = new THREE.Mesh(创建雕琢前臂几何(符号), 猴毛棕材);
      前臂柱.castShadow = true;
      肘组.add(前臂柱);

      // 顺滑贴合前臂外前侧的梭形肌腹
      const 前臂肌几 = 创建解剖节段几何(
        -0.11 * km,
        0.11 * km,
        (u) => Math.sin(u * Math.PI) * 0.048 * km,
        (_u, x, z) => [x * 0.92, z * 0.88],
        10,
        10
      );
      const 前臂肌 = new THREE.Mesh(前臂肌几, this.紧绷肌材!);
      前臂肌.position.set(符号 * 0.014 * km, 前臂长 * 0.34, 0.030 * km);
      肘组.add(前臂肌);

      手组.position.set(0, 前臂长, 0);
      肘组.add(手组);
      构建猴手(符号, 手组);

      return { 二头肌, 前臂肌 };
    };

    const 构建金箍棒 = (): THREE.Group => {
      const 棒组 = new THREE.Group();
      棒组.visible = false;
      const 金箍金材 = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.88,
        roughness: 0.18,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
      });
      const 棒身红材 = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        metalness: 0.35,
        roughness: 0.28,
        emissive: 0x991b1b,
        emissiveIntensity: 0.18,
      });
      const 棒辉环材 = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });

      const 棒长 = 1.26 * km;
      const 棒杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * km, 0.044 * km, 棒长, 12), 棒身红材);
      棒杆.position.set(0, 0.45 * km, 0);
      棒杆.castShadow = true;
      棒组.add(棒杆);

      for (const gy of [-0.14 * km, 1.04 * km]) {
        const 金头 = new THREE.Mesh(new THREE.CylinderGeometry(0.064 * km, 0.064 * km, 0.20 * km, 14), 金箍金材);
        金头.position.set(0, gy, 0);
        金头.castShadow = true;
        const 装饰环 = new THREE.Mesh(new THREE.TorusGeometry(0.066 * km, 0.015 * km, 8, 16), 金箍金材);
        装饰环.rotation.x = Math.PI / 2;
        装饰环.position.set(0, gy, 0);
        棒组.add(金头, 装饰环);
      }

      const 尖头辉 = new THREE.Mesh(new THREE.SphereGeometry(0.11 * km, 10, 8), 棒辉环材);
      尖头辉.position.set(0, 1.12 * km, 0);
      this.标记非导出特效(尖头辉);
      棒组.add(尖头辉);

      return 棒组;
    };

    this.肩枢左 = new THREE.Group();
    this.肘枢左 = new THREE.Group();
    this.猴手左 = new THREE.Group();
    const 左肌件 = 构建单臂(1, this.肩枢左, this.肘枢左, this.猴手左);
    this.左二头肌 = 左肌件.二头肌;
    this.左前臂肌 = 左肌件.前臂肌;
    this.左金箍棒 = 构建金箍棒();
    this.猴手左.add(this.左金箍棒);

    this.肩枢右 = new THREE.Group();
    this.肘枢右 = new THREE.Group();
    this.猴手右 = new THREE.Group();
    const 右肌件 = 构建单臂(-1, this.肩枢右, this.肘枢右, this.猴手右);
    this.右二头肌 = 右肌件.二头肌;
    this.右前臂肌 = 右肌件.前臂肌;
    this.右金箍棒 = 构建金箍棒();
    this.猴手右.add(this.右金箍棒);

    // -----------------------------------------
    // 七、向后拖尾的动态残影队列（8 组定格手轮虚影）
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 材质 = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影组 = new THREE.Group();
      影组.visible = false;

      const 创建影轮 = (符号: number) => {
        const g = new THREE.Group();
        g.position.set(符号 * 手推圈半宽, 后轮半径, 后轴Z);
        const 圈 = new THREE.Mesh(new THREE.TorusGeometry(手推圈半径, 0.036 * k, 6, 20), 材质);
        圈.rotation.y = Math.PI / 2;
        g.add(圈);
        影组.add(g);
        return g;
      };
      const 创建影臂 = (符号: number) => {
        const g = new THREE.Group();
        const 手 = new THREE.Mesh(new THREE.SphereGeometry(0.095 * k, 8, 6), 材质);
        const 臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * k, 0.06 * k, 0.52 * k, 6), 材质);
        臂.position.set(-符号 * 0.16 * k, 0.18 * k, -0.06 * k);
        臂.rotation.z = 符号 * 0.55;
        g.add(手, 臂);
        影组.add(g);
        return g;
      };

      const 左影轮 = 创建影轮(1);
      const 右影轮 = 创建影轮(-1);
      const 左影臂 = 创建影臂(1);
      const 右影臂 = 创建影臂(-1);

      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质,
        轮椅角X: 0,
        轮椅角Z: 0,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(),
        初始透明度: 0.35,
        存活时间: 99,
        寿命: 0.25,
        左影轮,
        右影轮,
        左影臂,
        右影臂,
      });
    }
  }

  private 求解双臂手摇(
    符号: number,
    肩组: THREE.Group,
    肘组: THREE.Group,
    手组: THREE.Group,
    目标在枢纽X: number,
    目标在枢纽Y: number,
    目标在枢纽Z: number,
    上臂长: number,
    前臂长: number
  ) {
    this.猴躯组.updateMatrix();
    this.上身组.updateMatrix();
    _临时矩阵A.multiplyMatrices(this.猴躯组.matrix, this.上身组.matrix);
    _临时矩阵B.copy(_临时矩阵A).invert();

    _手轮目标点.set(目标在枢纽X, 目标在枢纽Y, 目标在枢纽Z).applyMatrix4(_临时矩阵B);
    _肩本地向量.copy(肩组.position);
    _肘方向向量.subVectors(_手轮目标点, _肩本地向量);
    const 距 = Math.max(0.12, Math.min(上臂长 + 前臂长 - 0.015, _肘方向向量.length()));
    _肘方向向量.normalize();

    const cosA = Math.max(-0.98, Math.min(0.98, (上臂长 * 上臂长 + 距 * 距 - 前臂长 * 前臂长) / (2 * 上臂长 * 距)));
    const 角A = Math.acos(cosA);

    _极轴向量.set(符号 * 0.98, 0.26, -0.78).normalize();
    const 投影 = _极轴向量.dot(_肘方向向量);
    _垂直极轴.copy(_极轴向量).addScaledVector(_肘方向向量, -投影);
    if (_垂直极轴.lengthSq() < 1e-5) {
      _垂直极轴.set(符号, 0, 0);
    }
    _垂直极轴.normalize();

    _肘关节世界点
      .copy(_肩本地向量)
      .addScaledVector(_肘方向向量, Math.cos(角A) * 上臂长)
      .addScaledVector(_垂直极轴, Math.sin(角A) * 上臂长);

    _手腕点.subVectors(_肘关节世界点, _肩本地向量).normalize();
    肩组.quaternion.setFromUnitVectors(_正Y轴, _手腕点);

    _临时四元数.copy(肩组.quaternion).invert();
    _手腕点.subVectors(_手轮目标点, _肘关节世界点).normalize().applyQuaternion(_临时四元数);
    肘组.quaternion.setFromUnitVectors(_正Y轴, _手腕点);
    手组.rotation.set(0, 0, 0);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const m = 1.24;
    const 手摇倍率 = Number(this.参数.手摇倍率) || 1.4;
    const 歪头幅 = Number(this.参数.歪头程度) || 1.0;

    const 后轮半径 = 0.62 * k;
    const 前轮半径 = 0.18 * k;
    const 前轴相对Z = 1.08 * k;
    const 轮距半宽 = 0.84 * k;
    const 手推圈半宽 = 0.93 * k;
    const 上臂长 = 0.56 * k;
    const 前臂长 = 0.60 * k;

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
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 || 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击 || 是普攻) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.72) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xf59e0b, 0xef4444, 2.25, 0.88, 0.08);

    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(24, 有效速度) : 有效速度;
    const 正在跑动 = !是死亡 && !是吟唱 && (跑动速度 > 0.6 || 加速中 || 是起步 || 是飞天);

    // -----------------------------------------
    // 1. 飞快手摇角速度 & 极速拉扯强度计算
    // -----------------------------------------
    let 摇速 = 0;
    if (是死亡 || 是吟唱 || 是急刹 || 是打晕 || !正在跑动) {
      摇速 = 0;
    } else if (是起步) {
      摇速 = (是跳舞 ? 14.5 : 18.0) * 手摇倍率;
    } else {
      const 档位加速倍 = 是大喷 ? 3.5 : 是双喷 ? 2.65 : 是小喷 ? 1.95 : 1.0;
      摇速 = (6.0 + (跑动速度 / 48) * 18.0) * 档位加速倍 * 手摇倍率;
    }
    this.手摇相位 += dt * 摇速;

    // 极速向后拉扯强度（用于加速高速时身体、头部、飘带、尾巴向后拉扯形变）
    const 速度拉比 = Math.max(0, Math.min(0.45, (跑动速度 - 22) / 45));
    const 挡位拉比 = 是大喷 ? 1.0 : 是双喷 ? 0.72 : 是小喷 ? 0.44 : 0;
    const 极速拉扯度 = 是死亡 || 是吟唱 ? 0 : Math.min(1.15, Math.max(挡位拉比, 速度拉比 + (加速中 ? 0.25 : 0)));

    // 车轮滚动角度
    const 真实轮速 = (跑动速度 / Math.max(0.25, 后轮半径)) * (加速中 ? 1.45 : 1.0);
    if (!是死亡 && !是吟唱 && !是急刹 && !是打晕) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 32) * 3.2 : 真实轮速);
    }
    this.左大轮旋.rotation.x = this.轮转角;
    this.右大轮旋.rotation.x = this.轮转角;
    const 前轮转角 = this.轮转角 * (后轮半径 / 前轮半径);
    this.左前轮旋.rotation.x = 前轮转角;
    this.右前轮旋.rotation.x = 前轮转角;

    const 导轮偏 = 侧偏 * 0.45 + (是打晕 ? Math.sin(t * 11) * 0.45 : 0);
    this.左前叉.rotation.y = 导轮偏;
    this.右前叉.rotation.y = 导轮偏;

    // 手推圈外高速飞转模糊光环
    const 摇轮半径 = 0.36 * k;
    const 摇心Y = 0.08 * k;
    const 摇心Z = 0.04 * k;
    const 转速强度 = Math.max(0, Math.min(1, (摇速 - 7.5) / 30));
    const 显示虚影轨迹 = 转速强度 > 0.05 && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;

    if (this.虚影环材 && this.左虚影环 && this.右虚影环) {
      this.左虚影环.visible = 显示虚影轨迹;
      this.右虚影环.visible = 显示虚影轨迹;
      if (显示虚影轨迹) {
        this.虚影环材.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        this.虚影环材.opacity = 转速强度 * (0.40 + Math.abs(Math.sin(t * 46)) * 0.28);
      }
    }

    // -----------------------------------------
    // 2. 轮椅翘头、起步动作、死亡侧翻、吟唱悬浮与防穿地
    // -----------------------------------------
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    const 亡蓄 = 亡态 ? 亡态.蓄 : 0;
    const 亡倒 = 亡态 ? 亡态.终倒 : 0;
    const 亡弹 = 亡态 ? 亡态.弹 : 0;
    let 翘头角 = 0;
    if (亡态) {
      翘头角 = -0.10 * 亡蓄 + 0.14 * 亡倒;
    } else if (是吟唱) {
      翘头角 = 0.22 + Math.sin(t * 2.6) * 0.04;
    } else if (是飞天) {
      翘头角 = 0.28 + Math.sin(t * 4.5) * 0.08;
    } else if (是复位) {
      翘头角 = 复相 < 0.4 ? (1 - 复相 / 0.4) * 0.22 : Math.sin(Math.min(1, (复相 - 0.4) / 0.6) * Math.PI * 2) * 0.42 * (1 - 复相);
    } else if (是大喷) {
      翘头角 = 0.48 + Math.sin(t * 16) * 0.035;
    } else if (是双喷) {
      翘头角 = 0.35 + Math.sin(t * 14) * 0.025;
    } else if (是小喷) {
      翘头角 = 0.22 + Math.sin(t * 12) * 0.02;
    } else if (是冲线) {
      翘头角 = 0.44 + Math.abs(Math.sin(t * 8.5)) * 0.14;
    } else if (是急刹) {
      翘头角 = -0.09;
    } else if (是撞车) {
      翘头角 = Math.sin(t * 24) * 0.28;
    } else if (是跳舞) {
      翘头角 = 0.14 + Math.abs(Math.sin(t * 8)) * 0.14;
    } else if (是嘲讽) {
      翘头角 = 0.06 + Math.sin(t * 10) * 0.03;
    } else if (是笑话) {
      翘头角 = 0.02 + Math.abs(Math.sin(t * 18)) * 0.06;
    } else if (是普攻) {
      翘头角 = 0.18 * 攻蓄力 - 0.06 * 攻出击;
    }
    if (重创.激活 && !是死亡) 翘头角 += 0.48 * 重创.包络;

    let 侧倾角 =
      亡态
        ? -0.18 * 亡蓄 + 1.38 * 亡倒 + 0.06 * 亡弹
        : 是吟唱
          ? Math.sin(t * 2.2) * 0.06
          : -侧偏 * 0.12 -
            惯性态.离心甩 * 0.06 +
            (是撞车 ? Math.cos(t * 22) * 0.22 : 0) +
            (是飞天 ? Math.sin(t * 3.8) * 0.12 : 0) +
            (是跳舞 ? Math.sin(t * 8) * 0.15 : 0) +
            (是嘲讽 ? 0.12 * Math.sin(t * 4.5) : 0) +
            (是攻击 ? 攻向 * 0.18 * 攻蓄力 - 攻向 * 0.28 * 攻出击 : 0);
    if (重创.激活 && !是死亡) 侧倾角 += -重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.14;
    const 侧倾上限 = 是死亡 ? 1.5 : 重创.激活 ? 0.56 : 0.34;
    侧倾角 = Math.max(-侧倾上限, Math.min(侧倾上限, 侧倾角));

    const 后左地高 = 是否腾空 ? 0 : 获取局部地面高度(轮距半宽, -0.34 * k, 环境);
    const 后右地高 = 是否腾空 ? 0 : 获取局部地面高度(-轮距半宽, -0.34 * k, 环境);
    const 前左地高 = 是否腾空 ? 0 : 获取局部地面高度(0.48 * k, 0.74 * k, 环境);
    const 前右地高 = 是否腾空 ? 0 : 获取局部地面高度(-0.48 * k, 0.74 * k, 环境);

    const cosRoll = Math.cos(侧倾角);
    const sinRoll = Math.sin(侧倾角);
    const 后左需轴Y = 后左地高 + 后轮半径 * cosRoll - 轮距半宽 * sinRoll;
    const 后右需轴Y = 后右地高 + 后轮半径 * cosRoll + 轮距半宽 * sinRoll;
    const 平常枢纽高 = Math.max(后左需轴Y, 后右需轴Y);
    const 倒地枢纽高 = Math.max(后左地高, 后右地高) + 0.93 * k * Math.sin(1.38) + 0.49 * k * Math.cos(1.38) + 0.05 * k;
    let 枢纽高Y = 亡态
      ? 平常枢纽高 + (倒地枢纽高 - 平常枢纽高) * 亡倒 + 0.05 * k * 亡弹
      : 平常枢纽高;

    const 前地面高 = Math.max(前左地高, 前右地高);
    if (!是否腾空 && !是死亡 && 翘头角 < 0.08) {
      const 坡高差 = 前地面高 - Math.max(后左地高, 后右地高);
      const 防穿地最小抬角 = Math.atan2(Math.max(0, 坡高差 + 0.015), 前轴相对Z);
      翘头角 = Math.max(翘头角, Math.min(0.55, 防穿地最小抬角));
    }

    let 复转Y = 0;
    let 复横X = 0;
    if (是吟唱) {
      枢纽高Y += (0.28 + Math.sin(t * 3.0) * 0.06) * k;
    } else if (是飞天) {
      枢纽高Y += (Math.max(0.75, 环境?.飞行高度 ?? 0.98) + Math.sin(t * 5.2) * 0.14) * k;
    } else if (是复位) {
      // 轮椅大圣带抛物线轨迹飞回跑道中间再旋转砸地弹跳翘头！
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          枢纽高Y += Math.sin(p * Math.PI) * 1.75 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        枢纽高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.36 * k;
      }
    } else if (是撞车) {
      枢纽高Y += Math.abs(Math.sin(t * 18)) * 0.34 * k;
    } else if (是冲线) {
      // 冲线单后轮弹跳欢呼
      枢纽高Y += Math.abs(Math.sin(t * 8.5)) * 0.22 * k;
    } else if (是攻击) {
      枢纽高Y += 攻出击 * 0.14 * k;
    } else if (是普攻) {
      枢纽高Y += 攻出击 * 0.10 * k;
    }
    if (重创.激活 && !是死亡) 枢纽高Y += 重创.扁压 * 0.26 * k;

    const 攻横X = 是攻击 ? (-攻向 * 0.22 * 攻蓄力 + 攻向 * 0.56 * 攻出击) * k : 0;
    const 攻前Z = 是普攻 ? (-0.18 * 攻蓄力 + 0.52 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.28 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.44 * 重创.包络 : 0;
    this.轮椅枢纽.position.set(复横X + 攻横X + 创横X, 枢纽高Y, -0.34 * k + 攻前Z);
    this.轮椅枢纽.rotation.set(-翘头角, 复转Y + 创转Y + (是攻击 ? -攻向 * 0.20 * 攻蓄力 + 攻向 * 0.32 * 攻出击 : 0), 侧倾角);

    const 前轮着地 = !是否腾空 && !是死亡 && !是吟唱 && 翘头角 < 0.08 && !是冲线 && !是复位;
    if (this.漂移触点组.length >= 4) {
      this.漂移触点组[0].贴地 = !是否腾空 && !是死亡 && !是吟唱 && !是复位;
      this.漂移触点组[1].贴地 = !是否腾空 && !是死亡 && !是吟唱 && !是复位;
      this.漂移触点组[2].贴地 = 前轮着地;
      this.漂移触点组[3].贴地 = 前轮着地;
    }

    // -----------------------------------------
    // 3. 霍金瘫坐细化：上半身随手摇频率自然前后左右晃动 + 极速向后拉扯形变
    // -----------------------------------------
    const 手摇呼吸 = 正在跑动 ? Math.sin(this.手摇相位) : 0;
    const 手摇倍频 = 正在跑动 ? Math.sin(this.手摇相位 * 2.0) : 0;
    const 晃动幅 = 是起步 ? 1.25 : 正在跑动 ? Math.min(1.35, 0.72 + (跑动速度 / 48) * 0.65) : 0;

    this.猴躯组.position.set(
      -侧偏 * 0.035 * k + 惯性态.离心甩 * 0.03 * k + Math.cos(this.手摇相位) * 0.018 * 晃动幅 * k,
      0.10 * k + 手摇倍频 * 0.022 * 晃动幅 * k,
      0.08 * k + (是急刹 ? 0.04 * k : 极速拉扯度 * 0.03 * k)
    );

    const 手摇前俯摆 = 手摇呼吸 * 0.105 * 晃动幅;
    const 手摇左右晃 = Math.cos(this.手摇相位) * 0.115 * 晃动幅;
    const 手摇扭腰 = Math.sin(this.手摇相位) * 0.075 * 晃动幅;

    const 基础前仰 = 亡态
      ? -0.16 * (1 - 亡倒) - 0.12 * 亡蓄 + 0.28 * 亡倒
      : 是吟唱
        ? -0.10 + Math.sin(t * 3.0) * 0.05
        : 是笑话
          ? 0.24 + Math.abs(Math.sin(t * 18)) * 0.14
          : 是嘲讽
            ? 0.14 + Math.sin(t * 10) * 0.06
            : 是跳舞
              ? 0.08 + Math.sin(t * 8) * 0.08
              : 是普攻
                ? -0.22 * 攻蓄力 + 0.30 * 攻出击
                : 是急刹
                  ? -0.26
                  : 是冲线
                    ? -0.14 + Math.sin(t * 10) * 0.08
                    : -0.16 - 极速拉扯度 * 0.13;

    const 终上身X = Math.max(-0.32, Math.min(0.32, 基础前仰 + 手摇前俯摆));
    const 终上身Z = 亡态
      ? -0.17 * 歪头幅 * (1 - 亡倒) + 0.14 * 亡蓄 - 0.38 * 亡倒
      : 是吟唱
        ? Math.sin(t * 2.6) * 0.06
        : Math.max(-0.62, Math.min(0.62, -0.17 * 歪头幅 + 手摇左右晃 + 惯性态.离心甩 * 0.19 + 惯性态.横震 * 0.08 + (重创.激活 ? -重创.推向 * 0.36 * 重创.包络 : 0)));

    this.上身组.position.set(0, 0.05 * k * m, 0.02 * k + 极速拉扯度 * 0.075 * k);
    this.上身组.rotation.set(终上身X, 侧偏 * 0.10 + 手摇扭腰, 终上身Z);
    this.上身组.scale.set(
      1.0 - 极速拉扯度 * 0.08 + (重创.激活 ? 重创.扁压 * 0.14 : 0),
      1.0 + 极速拉扯度 * 0.14 - (重创.激活 ? 重创.扁压 * 0.18 : 0),
      1.0 + 极速拉扯度 * 0.28
    );

    if (亡态) {
      this.头部组.rotation.set(
        0.26 * (1 - 亡倒) - 0.18 * 亡蓄 + 0.55 * 亡倒,
        0.22 * 歪头幅 * (1 - 亡倒) + 0.28 * 亡倒,
        (-0.52 * (1 - 亡倒) - 0.78 * 亡倒) * 歪头幅
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是吟唱) {
      this.头部组.rotation.set(-0.34 + Math.sin(t * 3.0) * 0.08, Math.sin(t * 1.8) * 0.18, -0.18 * 歪头幅);
      this.头部组.scale.set(1, 1, 1);
    } else if (重创.激活) {
      this.头部组.rotation.set(
        0.22 + 重创.扁压 * 0.42,
        重创.推向 * 0.56 * 重创.包络,
        -0.50 * 歪头幅 - 重创.推向 * 0.62 * 重创.包络 + 重创.震波 * 0.38
      );
      this.头部组.scale.set(1.16, 0.86, 1.12);
    } else if (是复位) {
      const 歪摆 = 复相 < 0.5 ? Math.sin(复相 * Math.PI * 3) * 0.55 : Math.sin(((复相 - 0.5) / 0.5) * Math.PI) * -0.45;
      this.头部组.rotation.set(0.24, 0, -0.50 * 歪头幅 + 歪摆);
      this.头部组.scale.set(1, 1, 1);
    } else if (是打晕) {
      this.头部组.rotation.set(
        0.24 + Math.sin(t * 14) * 0.35,
        Math.cos(t * 12) * 0.55,
        -0.50 * 歪头幅 + Math.sin(t * 16) * 0.45
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是撞车) {
      this.头部组.rotation.set(
        Math.sin(t * 22) * 0.55,
        Math.cos(t * 19) * 0.55,
        -0.5 * 歪头幅 + Math.sin(t * 24) * 0.48
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是嘲讽) {
      this.头部组.rotation.set(
        0.22 + Math.sin(t * 16) * 0.10,
        Math.sin(t * 6.5) * 0.44,
        -0.44 * 歪头幅 + Math.cos(t * 12) * 0.16
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是笑话) {
      this.头部组.rotation.set(
        -0.18 + Math.sin(t * 18) * 0.28,
        Math.sin(t * 7) * 0.22,
        -0.36 * 歪头幅 + Math.cos(t * 18) * 0.14
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是跳舞) {
      this.头部组.rotation.set(
        0.10 + Math.sin(t * 16) * 0.14,
        Math.sin(t * 8) * 0.28,
        -0.38 * 歪头幅 + Math.sin(t * 8) * 0.24
      );
      this.头部组.scale.set(1, 1, 1);
    } else if (是冲线) {
      this.头部组.rotation.set(
        -0.28 + Math.sin(t * 16) * 0.18,
        Math.sin(t * 9) * 0.35,
        -0.38 * 歪头幅 + Math.cos(t * 14) * 0.25
      );
      this.头部组.scale.set(1, 1.05, 1);
    } else {
      const 滞后晃头X = 正在跑动 ? Math.sin(this.手摇相位 - 0.6) * 0.14 * 晃动幅 : Math.sin(t * 2.2) * 0.04;
      const 滞后晃头Z = 正在跑动 ? Math.cos(this.手摇相位 - 0.5) * 0.13 * 晃动幅 : 0;
      const 歪头基础 = -0.52 * 歪头幅;
      const 离心头甩 = 惯性态.离心甩 * 0.22 + 惯性态.横震 * 0.11;
      this.头部组.rotation.set(
        0.26 + (是急刹 ? 0.24 : -极速拉扯度 * 0.24) + 滞后晃头X,
        0.22 * 歪头幅 + 侧偏 * 0.16,
        Math.max(-0.92, Math.min(0.75, 歪头基础 + 离心头甩 + 滞后晃头Z))
      );
      this.头部组.scale.set(
        1.0 - 极速拉扯度 * 0.08,
        1.0 + 极速拉扯度 * 0.06,
        1.0 + 极速拉扯度 * 0.24
      );
    }

    // 红领巾飘带随速度与加速向后狂甩拉长（双段联动起伏）
    const 飘长 = 1.0 + 极速拉扯度 * 0.85 + (正在跑动 ? 0.20 : 0) + (重创.激活 ? 0.40 : 0);
    if (this.红领巾飘带左 && this.红领巾飘带右) {
      const 抖 = 是死亡 ? 0 : 正在跑动 ? Math.sin(t * 28) * 0.22 : Math.sin(t * 3) * 0.08;
      const 创甩 = 重创.激活 ? 重创.推向 * 0.65 * 重创.包络 : 0;
      this.红领巾飘带左.rotation.set(0.18 - 极速拉扯度 * 0.16 + 抖, 0.18 + 惯性态.离心甩 * 0.25 + 创甩, 0);
      this.红领巾飘带右.rotation.set(0.18 - 极速拉扯度 * 0.16 - 抖, -0.18 + 惯性态.离心甩 * 0.25 + 创甩, 0);
      this.红领巾飘带左.scale.set(1, 1, 飘长);
      this.红领巾飘带右.scale.set(1, 1, 飘长);
      if (this.左飘带梢 && this.右飘带梢) {
        const 梢抖 = 是死亡 ? 0 : 正在跑动 ? Math.sin(t * 28 - 1.1) * 0.34 : Math.sin(t * 3 - 0.9) * 0.12;
        this.左飘带梢.rotation.set(梢抖, 惯性态.离心甩 * 0.18, 0);
        this.右飘带梢.rotation.set(-梢抖, 惯性态.离心甩 * 0.18, 0);
      }
    }

    if (this.舌头网格) {
      this.舌头网格.rotation.z = 亡态 ? -0.35 - 0.30 * 亡倒 : -0.35 + Math.sin(t * (是嘲讽 ? 20 : 11)) * 0.18 + 惯性态.离心甩 * 0.24 + (重创.激活 ? 重创.震波 * 0.55 : 0);
      this.舌头网格.scale.setScalar(亡态 ? 1.0 + 0.55 * 亡倒 : 是嘲讽 ? 1.35 : 重创.激活 ? 1.45 : 1.0);
    }

    if (this.盖腿毯网格) {
      this.盖腿毯网格.rotation.x = 0.04 + (是冲线 || 是笑话 ? Math.sin(t * 20) * 0.12 : 0);
    }

    // 双腿：多关节（髋-膝-踝）协同动作，庆祝/滞空/笑话时蹬踢，死亡瘫垂
    if (亡态) {
      this.左腿组.rotation.set(0.18 * 亡倒, 0.06 + 0.12 * 亡倒, -0.05 - 0.10 * 亡倒);
      this.右腿组.rotation.set(0.24 * 亡倒, -0.06 - 0.16 * 亡倒, 0.05 + 0.07 * 亡倒);
      this.左膝枢.rotation.set(0.15 * 亡倒, 0, -0.06 * 亡倒);
      this.右膝枢.rotation.set(0.20 * 亡倒, 0, 0.08 * 亡倒);
      this.左踝枢.rotation.set(0.22 * 亡倒, 0, 0);
      this.右踝枢.rotation.set(0.25 * 亡倒, 0, 0);
    } else if (是冲线 || 是飞天 || 是笑话) {
      const 蹬频 = 是飞天 ? 20 : 18;
      const 踢L = Math.sin(t * 蹬频);
      const 踢R = -踢L;
      this.左腿组.rotation.set(-0.24 + 踢L * 0.28, 0.1, -0.06);
      this.右腿组.rotation.set(-0.24 + 踢R * 0.28, -0.1, 0.06);
      this.左膝枢.rotation.set(-0.28 + 踢L * 0.36, 0, 0);
      this.右膝枢.rotation.set(-0.28 + 踢R * 0.36, 0, 0);
      this.左踝枢.rotation.set(Math.sin(t * 蹬频 - 0.6) * 0.28, 0, 0);
      this.右踝枢.rotation.set(-Math.sin(t * 蹬频 - 0.6) * 0.28, 0, 0);
    } else {
      const 振 = 手摇倍频 * 0.04;
      this.左腿组.rotation.set(振, 0.06, -0.05 + 惯性态.离心甩 * 0.04);
      this.右腿组.rotation.set(-振, -0.06, 0.05 + 惯性态.离心甩 * 0.04);
      this.左膝枢.rotation.set(-振 * 0.8 + (重创.激活 ? -0.35 * 重创.包络 : 0), 0, 0);
      this.右膝枢.rotation.set(振 * 0.8 + (重创.激活 ? -0.30 * 重创.包络 : 0), 0, 0);
      this.左踝枢.rotation.set(Math.sin(t * 3.5) * 0.04, 0, 0);
      this.右踝枢.rotation.set(-Math.sin(t * 3.5) * 0.04, 0, 0);
    }

    // 猴尾随极速拉直拉长、庆祝狂甩
    for (let i = 0; i < this.猴尾段.length; i++) {
      const 尾 = this.猴尾段[i];
      const 翘基 = i === 0 ? 0.22 : i === 1 ? 0.26 : i === 2 ? 0.30 : 0.34;
      const 翘 = 亡态 ? 翘基 * (1 - 亡倒) - 0.06 * 亡倒 : 是冲线 ? 0.48 : 翘基 * (1.0 - 极速拉扯度 * 0.72);
      const 摆 = 亡态
        ? (1 - 亡态.倒) * Math.sin(t * 3.2 - i * 0.58) * 0.07
        : Math.sin(t * (是冲线 ? 18 : 正在跑动 ? 13 : 3.2) - i * 0.58) * (是冲线 ? 0.30 : 正在跑动 ? 0.16 : 0.07);
      尾.rotation.set(翘, 惯性态.离心甩 * 0.20 + 摆, 0);
      尾.scale.set(1, 1, 1.0 + 极速拉扯度 * 0.26);
    }

    // -----------------------------------------
    // 4. 手臂肌肉紧绷充血表现 + 极速手摇圆周轨道与模糊轨迹扇
    // -----------------------------------------
    const 左推力 = 正在跑动 ? Math.max(0, Math.cos(this.手摇相位)) : 0;
    const 右推力 = 正在跑动 ? Math.max(0, Math.cos(this.手摇相位 + 0.5)) : 0;
    const 紧绷底力 = 是死亡 ? 0 : 是起步 ? 0.42 : 加速中 ? 0.48 : 正在跑动 ? 0.18 : 0;
    const 左肌涨 = 1.0 + 紧绷底力 * 0.65 + 左推力 * 0.28;
    const 右肌涨 = 1.0 + 紧绷底力 * 0.65 + 右推力 * 0.28;

    if (this.左二头肌 && this.左前臂肌 && this.右二头肌 && this.右前臂肌) {
      this.左二头肌.scale.set(左肌涨, 1.0 + 左推力 * 0.06, 左肌涨 * 1.12);
      this.左前臂肌.scale.set(左肌涨 * 0.96, 1.0 + 左推力 * 0.05, 左肌涨 * 1.06);
      this.右二头肌.scale.set(右肌涨, 1.0 + 右推力 * 0.06, 右肌涨 * 1.12);
      this.右前臂肌.scale.set(右肌涨 * 0.96, 1.0 + 右推力 * 0.05, 右肌涨 * 1.06);
    }
    if (this.紧绷肌材) {
      this.紧绷肌材.emissiveIntensity = 是死亡 ? 0.04 : 0.08 + 紧绷底力 * 0.65 + (是大喷 ? 0.22 : 0);
    }

    this.轮椅枢纽.updateMatrix();
    let 相L = -this.手摇相位;
    let 相R = -this.手摇相位 - 0.5;

    if (this.左金箍棒) {
      this.左金箍棒.visible = false;
      this.左金箍棒.scale.set(1, 1, 1);
    }
    if (this.右金箍棒) {
      this.右金箍棒.visible = false;
      this.右金箍棒.scale.set(1, 1, 1);
    }

    if (亡态) {
      // 翻倒昏死：从握轮手摇待机姿平滑惊缩离把，再软塌搭在腿上与侧边，绝不穿地
      const 呼0 = Math.sin(t * 2.2) * 0.025 * k * (1 - 亡倒);
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.42 * k + 呼0, 0.08 * k, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.42 * k + 呼0, 0.08 * k, 上臂长, 前臂长);
      const 混 = Math.min(1, 亡倒 * 1.15 + 亡蓄 * 0.35);
      _死欧拉.set(-0.35 * 亡蓄 + 0.65 * 亡倒, -0.25 * 亡倒, 0.45 * 亡蓄 - 0.35 * 亡倒);
      _死肩四元.setFromEuler(_死欧拉);
      this.肩枢左.quaternion.slerp(_死肩四元, 混);
      _死欧拉.set(-0.55 * (1 - 亡倒) + 0.75 * 亡倒, 0, 0);
      _死肘四元.setFromEuler(_死欧拉);
      this.肘枢左.quaternion.slerp(_死肘四元, 混);

      _死欧拉.set(-0.35 * 亡蓄 + 0.75 * 亡倒, 0.35 * 亡倒, -0.45 * 亡蓄 + 0.55 * 亡倒);
      _死肩四元.setFromEuler(_死欧拉);
      this.肩枢右.quaternion.slerp(_死肩四元, 混);
      _死欧拉.set(-0.55 * (1 - 亡倒) + 0.85 * 亡倒, 0, 0);
      _死肘四元.setFromEuler(_死欧拉);
      this.肘枢右.quaternion.slerp(_死肘四元, 混);
    } else if (是吟唱) {
      // 吟唱：左手高举金箍棒指天召唤，右手向上托举随咒语微颤
      this.肩枢左.rotation.set(-0.18 + Math.sin(t * 3.0) * 0.08, 0.12, 0.24);
      this.肘枢左.rotation.set(0.16, 0, 0);
      if (this.左金箍棒) {
        this.左金箍棒.visible = true;
        this.左金箍棒.scale.set(1, 1.35 + Math.sin(t * 6.0) * 0.06, 1);
      }
      this.肩枢右.rotation.set(-0.22 - Math.sin(t * 3.0) * 0.08, -0.15, -0.28 + Math.sin(t * 4.2) * 0.08);
      this.肘枢右.rotation.set(0.28 + Math.cos(t * 4.2) * 0.1, 0, 0);
    } else if (重创.激活 && !是攻击 && !是普攻 && !是复位) {
      // 【重创！受击形变：双手被炸离推圈狂甩失控】
      this.肩枢左.rotation.set(-0.45 + 重创.震波 * 0.55, 0.35, 1.05 * 重创.包络 + 0.2);
      this.肘枢左.rotation.set(-0.55 - Math.abs(重创.震波) * 0.45, 0, 0);
      this.肩枢右.rotation.set(-0.45 - 重创.震波 * 0.55, -0.35, -1.05 * 重创.包络 - 0.2);
      this.肘枢右.rotation.set(-0.55 - Math.abs(重创.震波) * 0.45, 0, 0);
    } else if (是复位) {
      if (复相 < 0.55) {
        this.肩枢左.rotation.set(-0.6, 0.2, 0.72);
        this.肘枢左.rotation.set(-0.85, 0, 0);
        this.肩枢右.rotation.set(-0.6, -0.2, -0.72);
        this.肘枢右.rotation.set(-0.85, 0, 0);
      } else {
        this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.40 * k, 0.14 * k, 上臂长, 前臂长);
        this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.40 * k, 0.14 * k, 上臂长, 前臂长);
      }
    } else if (是飞天) {
      // 滞空：双手放开轮圈向外狂扇扑腾保持悬浮！
      this.肩枢左.rotation.set(-0.25 + Math.sin(t * 16) * 0.38, 0.18, 0.85 + Math.cos(t * 16) * 0.42);
      this.肘枢左.rotation.set(-0.55 + Math.sin(t * 16) * 0.35, 0, 0);
      this.肩枢右.rotation.set(-0.25 - Math.sin(t * 16) * 0.38, -0.18, -0.85 - Math.cos(t * 16) * 0.42);
      this.肘枢右.rotation.set(-0.55 - Math.sin(t * 16) * 0.35, 0, 0);
    } else if (是普攻) {
      // 普通攻击：左手死命抓稳左轮，右手抄起伸长金箍棒向前平直突刺！
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 摇心Y + Math.sin(相L) * 摇轮半径, 摇心Z + Math.cos(相L) * 摇轮半径, 上臂长, 前臂长);
      this.肩枢右.rotation.set(-0.35 * 攻蓄力 + 1.10 * 攻出击, 0.08, -0.12);
      this.肘枢右.rotation.set(-1.15 * 攻蓄力 + 0.06 * 攻出击, 0, 0);
      if (this.右金箍棒) {
        this.右金箍棒.visible = true;
        this.右金箍棒.scale.set(1 + 0.15 * 攻出击, 1 + 1.45 * 攻出击, 1 + 0.15 * 攻出击);
      }
    } else if (是攻击) {
      if (是左攻) {
        this.肩枢左.rotation.set(-0.22 * 攻出击, 0.24 * 攻出击, 0.55 * 攻蓄力 - 1.02 * 攻出击);
        this.肘枢左.rotation.set(-0.90 * 攻蓄力 - 0.05 * 攻出击, 0, 0);
        if (this.左金箍棒) {
          this.左金箍棒.visible = true;
          this.左金箍棒.scale.set(1 + 0.15 * 攻出击, 1 + 1.35 * 攻出击, 1 + 0.15 * 攻出击);
        }
        this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 摇心Y + Math.sin(相R) * 摇轮半径, 摇心Z + Math.cos(相R) * 摇轮半径, 上臂长, 前臂长);
      } else {
        this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 摇心Y + Math.sin(相L) * 摇轮半径, 摇心Z + Math.cos(相L) * 摇轮半径, 上臂长, 前臂长);
        this.肩枢右.rotation.set(-0.22 * 攻出击, -0.24 * 攻出击, -0.55 * 攻蓄力 + 1.12 * 攻出击);
        this.肘枢右.rotation.set(-0.90 * 攻蓄力 - 0.05 * 攻出击, 0, 0);
        if (this.右金箍棒) {
          this.右金箍棒.visible = true;
          this.右金箍棒.scale.set(1 + 0.15 * 攻出击, 1 + 1.35 * 攻出击, 1 + 0.15 * 攻出击);
        }
      }
    } else if (是冲线) {
      // 庆祝：左手死命单手极速狂搓左轮，右手高高举起朝天攥拳画圈猛挥庆祝
      相L = -this.手摇相位 * 1.45;
      this.求解双臂手摇(
        1,
        this.肩枢左,
        this.肘枢左,
        this.猴手左,
        手推圈半宽,
        摇心Y + Math.sin(相L) * 摇轮半径,
        摇心Z + Math.cos(相L) * 摇轮半径,
        上臂长,
        前臂长
      );
      this.肩枢右.rotation.set(0.22 + Math.sin(t * 20) * 0.28, -0.15 + Math.cos(t * 20) * 0.22, 0.36 + Math.cos(t * 20) * 0.22);
      this.肘枢右.rotation.set(0.35 + Math.cos(t * 20) * 0.32, 0, 0);
    } else if (是打晕 || 是撞车) {
      this.肩枢左.rotation.set(Math.sin(t * 18) * 0.85, 0.2, -0.55);
      this.肘枢左.rotation.set(-1.1 + Math.cos(t * 16) * 0.4, 0, 0);
      this.肩枢右.rotation.set(-Math.sin(t * 18) * 0.85, -0.2, 0.55);
      this.肘枢右.rotation.set(-1.1 + Math.sin(t * 16) * 0.4, 0, 0);
    } else if (是急刹) {
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.30 * k, 0.30 * k, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.30 * k, 0.30 * k, 上臂长, 前臂长);
    } else if (是嘲讽) {
      const 搓 = Math.sin(this.手摇相位 * 2.0) * 0.45;
      相L = Math.PI / 2 - 搓;
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 摇心Y + Math.sin(相L) * 摇轮半径, 摇心Z + Math.cos(相L) * 摇轮半径, 上臂长, 前臂长);
      this.肩枢右.rotation.set(1.18 + Math.sin(t * 16) * 0.22, -0.18, -0.35 + Math.cos(t * 12) * 0.2);
      this.肘枢右.rotation.set(0.45 + Math.sin(t * 16) * 0.28, 0, 0);
    } else if (是笑话) {
      const 搓 = Math.sin(this.手摇相位 * 2.4) * 0.72;
      相L = Math.PI / 2 - 搓;
      相R = Math.PI / 2 + 搓;
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 摇心Y + Math.sin(相L) * 摇轮半径, 摇心Z + Math.cos(相L) * 摇轮半径, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 摇心Y + Math.sin(相R) * 摇轮半径, 摇心Z + Math.cos(相R) * 摇轮半径, 上臂长, 前臂长);
    } else if (是跳舞) {
      this.肩枢左.rotation.set(0.35 + Math.sin(t * 8) * 0.45, 0.2, 0.55 + Math.cos(t * 8) * 0.35);
      this.肘枢左.rotation.set(0.55 + Math.sin(t * 8) * 0.35, 0, 0);
      this.肩枢右.rotation.set(0.35 - Math.sin(t * 8) * 0.45, -0.2, -0.55 + Math.cos(t * 8) * 0.35);
      this.肘枢右.rotation.set(0.55 - Math.sin(t * 8) * 0.35, 0, 0);
    } else if (!正在跑动) {
      const 呼吸 = Math.sin(t * 2.2) * 0.025 * k;
      this.求解双臂手摇(1, this.肩枢左, this.肘枢左, this.猴手左, 手推圈半宽, 0.42 * k + 呼吸, 0.08 * k, 上臂长, 前臂长);
      this.求解双臂手摇(-1, this.肩枢右, this.肘枢右, this.猴手右, -手推圈半宽, 0.42 * k + 呼吸, 0.08 * k, 上臂长, 前臂长);
    } else {
      // 狂飙手摇：双臂咬死外手推圈高速连续画圈猛摇
      this.求解双臂手摇(
        1,
        this.肩枢左,
        this.肘枢左,
        this.猴手左,
        手推圈半宽,
        摇心Y + Math.sin(相L) * 摇轮半径,
        摇心Z + Math.cos(相L) * 摇轮半径,
        上臂长,
        前臂长
      );
      this.求解双臂手摇(
        -1,
        this.肩枢右,
        this.肘枢右,
        this.猴手右,
        -手推圈半宽,
        摇心Y + Math.sin(相R) * 摇轮半径,
        摇心Z + Math.cos(相R) * 摇轮半径,
        上臂长,
        前臂长
      );
    }

    // 更新手推圈周围 6 层手臂极快旋转模糊轨迹扇
    const 更新单侧轨迹 = (
      片表: { 组: THREE.Group; 材: THREE.MeshBasicMaterial }[],
      符号: number,
      当前相: number,
      启用: boolean
    ) => {
      const 拖尾跨度 = 0.22 + 转速强度 * 0.24;
      for (let i = 0; i < 片表.length; i++) {
        const 片 = 片表[i];
        if (!启用) {
          片.组.visible = false;
          continue;
        }
        const 拖相 = 当前相 + (i + 1) * 拖尾跨度 * (是起步 ? Math.sin(t * 28) * 0.6 : 1);
        const py = 摇心Y + Math.sin(拖相) * 摇轮半径;
        const pz = 摇心Z + Math.cos(拖相) * 摇轮半径;
        片.组.visible = true;
        片.组.position.set(符号 * (手推圈半宽 + 0.015 * k), py, pz);
        片.组.rotation.set(-拖相 + Math.PI / 2, 0, 0);
        const 衰减 = 1.0 - i / 片表.length;
        const 缩 = 0.85 + 衰减 * 0.35;
        片.组.scale.set(1, 缩, 1.0 + 转速强度 * 0.55);
        片.材.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        片.材.opacity = 转速强度 * 衰减 * (加速中 ? 0.52 : 0.36);
      }
    };
    更新单侧轨迹(this.左轨迹片, 1, 相L, 显示虚影轨迹 && !是跳舞);
    更新单侧轨迹(this.右轨迹片, -1, 相R, 显示虚影轨迹 && !是冲线 && !是嘲讽 && !是跳舞);

    // -----------------------------------------
    // 5. 世界空间向后拖尾动态残影
    // -----------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        const 后飘速度 = 有效速度 < 8 ? 11 : 3.2;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * dt);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.左影轮.rotation.x = g.轮椅角X * 0.45;
        g.右影轮.rotation.x = g.轮椅角X * 0.45;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (跑动速度 > 14 || 加速中 || 是冲线) && !是急刹 && !是打晕 && !是死亡 && !是吟唱;
    const 采样间隔 = 是大喷 ? 0.02 : 是双喷 ? 0.026 : 0.04;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.25);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_临时向量2);
        可用.轮椅角X = -翘头角;
        可用.轮椅角Z = 侧倾角;

        const hy = 后轮半径 + 摇心Y + Math.sin(相L) * 摇轮半径;
        const hz = -0.34 * k + 摇心Z + Math.cos(相L) * 摇轮半径;
        可用.左影臂.position.set(手推圈半宽, hy, hz);
        可用.右影臂.position.set(-手推圈半宽, hy, hz);

        可用.材质.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0x60a5fa : 0xfacc15);
        可用.初始透明度 = 是大喷 ? 0.46 : 是双喷 ? 0.38 : 0.26;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 0.17;
      }
    }

    // -----------------------------------------
    // 6. 氨气冲刺与冲线轮子摇出漫天火花（轮缘热光环 + 擦地/推圈飞溅火星）
    // -----------------------------------------
    const 需要轮火花 = (加速中 || 是冲线) && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;
    if (this.火花环材 && this.左火花环 && this.右火花环) {
      this.左火花环.visible = 需要轮火花;
      this.右火花环.visible = 需要轮火花;
      if (需要轮火花) {
        const 闪 = 0.65 + Math.abs(Math.sin(t * 58)) * 0.35;
        this.火花环材.color.setHex(Math.sin(t * 44) > 0 ? 0xfb923c : 0xfacc15);
        this.火花环材.opacity = (是大喷 ? 0.78 : 是双喷 ? 0.62 : 0.44) * 闪;
      }
    }

    if (需要轮火花) {
      const 火花劲 = 是大喷 ? 1.35 : 是双喷 ? 1.12 : 0.88;
      const 火花频 = 是大喷 ? 195 : 是双喷 ? 145 : 95;
      this.轮子火花计时 += dt * 火花频;
      const 本帧发射 = Math.min(10, Math.floor(this.轮子火花计时));
      this.轮子火花计时 -= Math.floor(this.轮子火花计时);

      for (let s = 0; s < 本帧发射; s++) {
        const 粒 =
          this.轮子火花池.find((p) => p.存活时间 >= p.寿命) ||
          this.轮子火花池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
        const 符号 = Math.random() < 0.5 ? 1 : -1;
        const 来自推圈切向 = Math.random() < 0.42;

        if (来自推圈切向) {
          // 从高速手摇的外圈/大轮后下半圈切向狠狠甩出火星子
          const 射角 = -Math.PI * 0.5 + (Math.random() - 0.35) * 1.15;
          const 半径 = 后轮半径 - 0.02 * k;
          粒.位置.set(
            符号 * (轮距半宽 + (Math.random() - 0.2) * 0.08 * k),
            Math.max(0.04 * k, 枢纽高Y + Math.sin(射角) * 半径),
            -0.34 * k + Math.cos(射角) * 半径
          );
          粒.速度.set(
            符号 * (1.4 + Math.random() * 4.4) * 火花劲,
            (2.2 + Math.random() * 6.4) * 火花劲,
            -(9.5 + Math.random() * 12.5) * 火花劲
          );
        } else {
          // 轮底擦地狂喷金橙炽热火花雨
          粒.位置.set(
            符号 * (轮距半宽 + (Math.random() - 0.5) * 0.08 * k),
            Math.max(0.03 * k, 枢纽高Y - 后轮半径 + 0.05 * k),
            -0.34 * k - (0.04 + Math.random() * 0.16) * k
          );
          粒.速度.set(
            符号 * (1.2 + Math.random() * 5.0) * 火花劲,
            (3.0 + Math.random() * 7.2) * 火花劲,
            -(11.0 + Math.random() * 14.0) * 火花劲
          );
        }

        粒.存活时间 = 0;
        粒.寿命 = (0.16 + Math.random() * 0.22) * (是大喷 ? 1.2 : 1.0);
        粒.粗度 = (0.75 + Math.random() * 0.85) * (是大喷 ? 1.25 : 1.0);
        粒.长度 = (0.9 + Math.random() * 1.45) * 火花劲;
      }
    } else {
      this.轮子火花计时 = 0;
    }

    for (let i = 0; i < this.轮子火花池.length; i++) {
      const p = this.轮子火花池[i];
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        const 进度 = p.存活时间 / p.寿命;
        p.速度.y -= 20.0 * dt;
        p.速度.multiplyScalar(Math.max(0.5, 1.0 - 0.85 * dt));
        p.位置.addScaledVector(p.速度, dt);
        if (p.位置.y < 0.025 * k && p.速度.y < 0) {
          p.位置.y = 0.025 * k;
          p.速度.y = Math.abs(p.速度.y) * 0.42;
          p.速度.x += (Math.random() - 0.5) * 2.4;
        }
        p.mesh.visible = true;
        p.mesh.position.copy(p.位置);
        _火花方向.copy(p.速度);
        if (_火花方向.lengthSq() > 1e-5) {
          _火花方向.normalize();
          p.mesh.quaternion.setFromUnitVectors(_正Z轴, _火花方向);
        }
        const 衰 = 1.0 - 进度;
        p.mesh.scale.set(p.粗度 * 衰, p.粗度 * 衰, p.长度 * (0.35 + 0.85 * 衰));
      } else {
        p.mesh.visible = false;
      }
    }
  }
}

// ==========================================
// 8. 杯杯菇模型 (纤维质感高大肥胖圆柱身 + 紫红绒感大伞帽 + 完整侧倒滚筒与阻力回弹减速)
// ==========================================
