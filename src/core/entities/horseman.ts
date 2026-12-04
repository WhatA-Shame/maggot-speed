import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  光滑着色,
  粗糙着色,
  _临时向量,
  _临时向量2,
  _临时模型四元数,
  获取局部地面高度,
  角色惯性器,
  二阶惯性弹簧,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存人皮纹理: THREE.CanvasTexture | null = null;
function 获取人皮纹理(): THREE.CanvasTexture {
  if (缓存人皮纹理) return 缓存人皮纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#fbf7f4');
  grad.addColorStop(1, '#f3ece6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(180, 125, 95, 0.08)';
  for (let i = 0; i < 60; i++) {
    const x = (Math.sin(i * 19.7) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 31.3) * 0.5 + 0.5) * 256;
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  缓存人皮纹理 = new THREE.CanvasTexture(canvas);
  缓存人皮纹理.wrapS = THREE.RepeatWrapping;
  缓存人皮纹理.wrapT = THREE.RepeatWrapping;
  缓存人皮纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存人皮纹理;
}

let 缓存马毛纹理: THREE.CanvasTexture | null = null;
function 获取马毛纹理(): THREE.CanvasTexture {
  if (缓存马毛纹理) return 缓存马毛纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4cbc4';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const lum = 198 + Math.floor(Math.sin(y * 0.25) * 22 + Math.cos(y * 0.67) * 12);
    ctx.fillStyle = `rgb(${lum},${lum - 6},${lum - 12})`;
    ctx.fillRect(0, y, 256, 2);
  }
  缓存马毛纹理 = new THREE.CanvasTexture(canvas);
  缓存马毛纹理.wrapS = THREE.RepeatWrapping;
  缓存马毛纹理.wrapT = THREE.RepeatWrapping;
  缓存马毛纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存马毛纹理;
}

let 缓存短裤纹理: THREE.CanvasTexture | null = null;
function 获取短裤纹理(): THREE.CanvasTexture {
  if (缓存短裤纹理) return 缓存短裤纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < 256; x += 8) ctx.fillRect(x, 0, 2, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(18, 0, 14, 256);
  ctx.fillRect(40, 0, 14, 256);
  ctx.fillRect(202, 0, 14, 256);
  ctx.fillRect(224, 0, 14, 256);
  缓存短裤纹理 = new THREE.CanvasTexture(canvas);
  缓存短裤纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存短裤纹理;
}

interface 人臂骨骼 {
  肩骨: THREE.Bone;
  肘骨: THREE.Bone;
  腕骨: THREE.Bone;
  肩锚: THREE.Vector3;
  触地挂点: THREE.Object3D;
}

interface 人腿骨骼 {
  髋骨: THREE.Bone;
  膝骨: THREE.Bone;
  踝骨: THREE.Bone;
  髋锚: THREE.Vector3;
  触地挂点: THREE.Object3D;
}

interface 半马人残影项 {
  mesh: THREE.Group;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  后移方向: THREE.Vector3;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

interface 踏地碎屑项 {
  网格: THREE.Mesh;
  初速: THREE.Vector3;
  偏X: number;
  偏Z: number;
}

interface 踏地震波项 {
  组: THREE.Group;
  外环: THREE.Mesh;
  内环: THREE.Mesh;
  环材: THREE.MeshBasicMaterial;
  屑材: THREE.MeshBasicMaterial;
  碎屑: 踏地碎屑项[];
  世界坐标: THREE.Vector3;
  存活: number;
  寿命: number;
  强度: number;
}

interface 放样截面 {
  心: THREE.Vector3;
  切: THREE.Vector3;
  横半: number;
  竖半: number;
  肌雕?: (角: number) => { rxMul: number; ryMul: number; 沟色: number };
  毛过渡: number;
  权: { id: number; w: number }[];
}

const _肢向量 = new THREE.Vector3();
const _极向 = new THREE.Vector3();
const _侧轴 = new THREE.Vector3();
const _肘向 = new THREE.Vector3();
const _上段轴 = new THREE.Vector3();
const _反上段轴 = new THREE.Vector3();
const _下段轴 = new THREE.Vector3();
const _旋转矩阵 = new THREE.Matrix4();
const _四元数A = new THREE.Quaternion();
const _四元数B = new THREE.Quaternion();
const _局部挂点 = new THREE.Vector3();
const _肘极向 = new THREE.Vector3(0, 0.15, -1).normalize();
const _膝极向 = new THREE.Vector3(0, 0.15, 1).normalize();
const _目标LF = new THREE.Vector3();
const _目标RF = new THREE.Vector3();
const _目标LH = new THREE.Vector3();
const _目标RH = new THREE.Vector3();
const _震波世界 = new THREE.Vector3();
const _震波局部 = new THREE.Vector3();
const _上参考 = new THREE.Vector3(0, 1, 0);
const _后参考 = new THREE.Vector3(0, 0, 1);
const _基右 = new THREE.Vector3();
const _基上 = new THREE.Vector3();
const _临时点 = new THREE.Vector3();
const _马毛色Obj = new THREE.Color();
const _人皮浅Obj = new THREE.Color(0xf4c7a8);
const _人皮深Obj = new THREE.Color(0xd5926f);
const _混合色 = new THREE.Color();

function 构造无缝蒙皮放样(
  截面列表: 放样截面[],
  径向段数: number,
  带顶点色 = true
): { 几何: THREE.BufferGeometry; 毛过渡表: Float32Array; 沟深表: Float32Array } {
  const N = 截面列表.length;
  const cols = 径向段数 + 1;
  const 顶点数 = N * cols;

  const 位置 = new Float32Array(顶点数 * 3);
  const UV = new Float32Array(顶点数 * 2);
  const 骨索引 = new Uint16Array(顶点数 * 4);
  const 骨权重 = new Float32Array(顶点数 * 4);
  const 颜色 = 带顶点色 ? new Float32Array(顶点数 * 3) : null;
  const 毛过渡表 = new Float32Array(顶点数);
  const 沟深表 = new Float32Array(顶点数);
  const 索引: number[] = [];

  for (let i = 0; i < N; i++) {
    const s = 截面列表[i];
    const T = _临时向量.copy(s.切).normalize();
    // 沿身体中轴构造无扭转右手正交架：_基右朝 +X，_基上沿背侧 (+Y/+Z)，满足 _基右 x _基上 = T
    _基右.set(1, 0, 0).addScaledVector(T, -T.x);
    if (_基右.lengthSq() < 1e-5) _基右.crossVectors(T, _上参考);
    _基右.normalize();
    _基上.crossVectors(T, _基右).normalize();

    // 整理前 4 个最大权重并归一化
    const sorted = [...s.权].sort((a, b) => b.w - a.w).slice(0, 4);
    let wSum = 0;
    for (const item of sorted) wSum += item.w;
    if (wSum <= 1e-6) {
      sorted[0] = { id: 0, w: 1 };
      wSum = 1;
    }

    for (let j = 0; j <= 径向段数; j++) {
      const idx = i * cols + j;
      const u = j / 径向段数;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const mod = s.肌雕 ? s.肌雕(ang) : { rxMul: 1, ryMul: 1, 沟色: 0 };
      const rx = s.横半 * mod.rxMul;
      const ry = s.竖半 * mod.ryMul;

      _临时点.copy(s.心).addScaledVector(_基右, rx * ca).addScaledVector(_基上, ry * sa);
      位置[idx * 3] = _临时点.x;
      位置[idx * 3 + 1] = _临时点.y;
      位置[idx * 3 + 2] = _临时点.z;

      UV[idx * 2] = u;
      UV[idx * 2 + 1] = i / Math.max(1, N - 1);

      for (let k = 0; k < 4; k++) {
        const entry = sorted[k];
        骨索引[idx * 4 + k] = entry ? entry.id : 0;
        骨权重[idx * 4 + k] = entry ? entry.w / wSum : 0;
      }

      毛过渡表[idx] = s.毛过渡;
      沟深表[idx] = mod.沟色;
      if (颜色) {
        _混合色.copy(_人皮浅Obj).lerp(_人皮深Obj, mod.沟色);
        颜色[idx * 3] = _混合色.r;
        颜色[idx * 3 + 1] = _混合色.g;
        颜色[idx * 3 + 2] = _混合色.b;
      }
    }
  }

  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < 径向段数; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      索引.push(a, b, c, b, d, c);
    }
  }

  const 几何 = new THREE.BufferGeometry();
  几何.setAttribute('position', new THREE.BufferAttribute(位置, 3));
  几何.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(骨索引, 4));
  几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(骨权重, 4));
  if (颜色) 几何.setAttribute('color', new THREE.BufferAttribute(颜色, 3));
  几何.setIndex(索引);
  几何.computeVertexNormals();
  // 合并接缝 j=0 和 j=径向段数 的法线保证光影无缝
  const norm = 几何.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < N; i++) {
    const a = i * cols;
    const b = a + 径向段数;
    const nx = (norm.getX(a) + norm.getX(b)) * 0.5;
    const ny = (norm.getY(a) + norm.getY(b)) * 0.5;
    const nz = (norm.getZ(a) + norm.getZ(b)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(a, nx / len, ny / len, nz / len);
    norm.setXYZ(b, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
  return { 几何, 毛过渡表, 沟深表 };
}

// 骨骼索引常量（按 骨架数组 顺序严格对应）
const 骨_根 = 0;
const 骨_骨盆 = 1;
const 骨_腰腹 = 2;
const 骨_胸廓 = 3;
const 骨_下颈 = 4;
const 骨_上颈 = 5;
const 骨_马头 = 6;
const 骨_左肩 = 7;
const 骨_左肘 = 8;
const 骨_左腕 = 9;
const 骨_右肩 = 10;
const 骨_右肘 = 11;
const 骨_右腕 = 12;
const 骨_左髋 = 13;
const 骨_左膝 = 14;
const 骨_左踝 = 15;
const 骨_右髋 = 16;
const 骨_右膝 = 17;
const 骨_右踝 = 18;

export class 半马人模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 骨架!: THREE.Skeleton;
  private 根骨!: THREE.Bone;
  private 骨盆骨!: THREE.Bone;
  private 腰腹骨!: THREE.Bone;
  private 胸廓骨!: THREE.Bone;
  private 下颈骨!: THREE.Bone;
  private 上颈骨!: THREE.Bone;
  private 马头骨!: THREE.Bone;

  private 马下颌枢!: THREE.Group;
  private 左耳枢!: THREE.Group;
  private 右耳枢!: THREE.Group;
  private 左眼盖!: THREE.Mesh;
  private 右眼盖!: THREE.Mesh;
  private 左瞳!: THREE.Mesh;
  private 右瞳!: THREE.Mesh;
  private 左晕圈!: THREE.Mesh;
  private 右晕圈!: THREE.Mesh;
  private 左鼻孔!: THREE.Mesh;
  private 右鼻孔!: THREE.Mesh;
  private 颈鬃组: THREE.Group[] = [];
  private 额鬃枢!: THREE.Group;
  private 尾根枢!: THREE.Group;
  private 尾中枢!: THREE.Group;
  private 尾梢枢!: THREE.Group;

  private 左臂!: 人臂骨骼;
  private 右臂!: 人臂骨骼;
  private 左腿!: 人腿骨骼;
  private 右腿!: 人腿骨骼;

  private 身颈几何!: THREE.BufferGeometry;
  private 身颈毛过渡!: Float32Array;
  private 身颈沟深!: Float32Array;
  private 上次马毛色 = '';

  private 马毛材!: THREE.MeshStandardMaterial;
  private 短裤材!: THREE.MeshStandardMaterial;
  private 残影队列: 半马人残影项[] = [];
  private 踏地冲击池: 踏地震波项[] = [];

  private 步态相位 = 0;
  private 残影计时 = 0;
  private 眨眼计时 = 1.4;
  private 眨眼余时 = 0;
  private 惯性 = new 角色惯性器();
  private 上帧支撑 = [false, false, false, false];
  private 触地余震 = [0, 0, 0, 0];
  private 触地力度 = [0, 0, 0, 0];
  private 上帧空中 = false;
  private 上帧刨地相 = 0;
  private 最近全震 = 0;
  private 震动弹簧Y = new 二阶惯性弹簧();
  private 震动弹簧扭 = new 二阶惯性弹簧();
  private 下颌震颤 = new 二阶惯性弹簧();
  private 颈部滞后弹簧 = new 二阶惯性弹簧();

  private 上臂长 = 0.50;
  private 前臂长 = 0.48;
  private 大腿长 = 0.50;
  private 小腿长 = 0.48;
  private 腕高 = 0.065;
  private 踝高 = 0.12;

  constructor() {
    super('horseman', '半马人', '顶着大马脖子和大马脑袋，光溜溜的人身子无缝接在马脖子上，四只手脚完全按真马步法狂奔的怪东西');
    this.参数 = {
      体型倍率: 1.0,
      马毛颜色: '#7c3f1d',
      短裤颜色: '#dc2626',
      步频疯癫度: 1.1,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体型倍率', 名称: '个头大小', 类型: '数字', 最小值: 0.8, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '马毛颜色', 名称: '马头毛色', 类型: '颜色', 默认值: '#7c3f1d' },
      { 键: '短裤颜色', 名称: '短裤颜色', 类型: '颜色', 默认值: '#dc2626' },
      { 键: '步频疯癫度', 名称: '撒蹄频率', 类型: '数字', 最小值: 0.7, 最大值: 1.6, 步长: 0.05, 默认值: 1.1 },
    ];
  }

  private 刷新身颈马毛渐变(颜色值: string) {
    if (!this.身颈几何 || this.上次马毛色 === 颜色值) return;
    this.上次马毛色 = 颜色值;
    _马毛色Obj.set(颜色值 || '#7c3f1d');
    const colAttr = this.身颈几何.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < colAttr.count; i++) {
      const m = this.身颈毛过渡[i];
      const d = this.身颈沟深[i];
      _混合色.copy(_人皮浅Obj).lerp(_人皮深Obj, d).lerp(_马毛色Obj, m);
      colAttr.setXYZ(i, _混合色.r, _混合色.g, _混合色.b);
    }
    colAttr.needsUpdate = true;
  }

  构建() {
    while (this.模型组.children.length > 0) {
      this.模型组.remove(this.模型组.children[0]);
    }
    this.颈鬃组 = [];
    this.残影队列 = [];
    this.踏地冲击池 = [];
    this.上帧支撑 = [false, false, false, false];
    this.触地余震 = [0, 0, 0, 0];
    this.触地力度 = [0, 0, 0, 0];
    this.上帧空中 = false;
    this.上帧刨地相 = 0;
    this.最近全震 = 0;
    this.上次马毛色 = '';
    this.震动弹簧Y.位置 = 0;
    this.震动弹簧Y.速度 = 0;
    this.震动弹簧扭.位置 = 0;
    this.震动弹簧扭.速度 = 0;
    this.下颌震颤.位置 = 0;
    this.下颌震颤.速度 = 0;
    this.颈部滞后弹簧.位置 = 0;
    this.颈部滞后弹簧.速度 = 0;

    const k = Number(this.参数.体型倍率) || 1.0;
    this.上臂长 = 0.50 * k;
    this.前臂长 = 0.48 * k;
    this.大腿长 = 0.50 * k;
    this.小腿长 = 0.48 * k;
    this.腕高 = 0.065 * k;
    this.踝高 = 0.12 * k;

    const 一体皮毛材 = new THREE.MeshStandardMaterial({
      map: 获取人皮纹理(),
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.02,
    });
    const 人皮四肢材 = new THREE.MeshStandardMaterial({
      map: 获取人皮纹理(),
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.02,
    });
    const 人皮细节材 = new THREE.MeshStandardMaterial({
      color: 0xf1c2a2,
      roughness: 0.60,
      metalness: 0.02,
    });
    this.马毛材 = new THREE.MeshStandardMaterial({
      color: this.参数.马毛颜色 || '#7c3f1d',
      map: 获取马毛纹理(),
      roughness: 0.52,
      metalness: 0.04,
    });
    const 鬃毛黑材 = 粗糙着色(0x1a1412);
    const 白斑材 = 光滑着色(0xf5efe6);
    const 鼻粉材 = 粗糙着色(0x4b2a24);
    const 马牙白材 = 光滑着色(0xfffbeb);
    const 口腔暗材 = 粗糙着色(0x3a1014);
    const 眼白材 = 光滑着色(0xfcfaf5);
    const 瞳黑材 = 光滑着色(0x0c0b0e);
    const 晕旋材 = new THREE.MeshBasicMaterial({ color: 0xfef08a, wireframe: true });

    this.短裤材 = new THREE.MeshStandardMaterial({
      color: this.参数.短裤颜色 || '#dc2626',
      map: 获取短裤纹理(),
      roughness: 0.72,
      metalness: 0.03,
    });
    const 裤腰白材 = 粗糙着色(0xf8fafc);

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    // 1. 建立完整连续的人马骨架（严格按 骨_* 索引顺序）
    this.根骨 = new THREE.Bone();
    this.总枢.add(this.根骨);

    this.骨盆骨 = new THREE.Bone();
    this.骨盆骨.position.set(0, 0.88 * k, 0);
    this.根骨.add(this.骨盆骨);

    this.腰腹骨 = new THREE.Bone();
    this.腰腹骨.position.set(0, 0.01 * k, 0.02 * k);
    this.骨盆骨.add(this.腰腹骨);

    this.胸廓骨 = new THREE.Bone();
    this.胸廓骨.position.set(0, 0.01 * k, 0.10 * k);
    this.腰腹骨.add(this.胸廓骨);

    // 静息姿马脖自然斜向上前伸出，后续颈基旋转即为相对摆幅
    this.下颈骨 = new THREE.Bone();
    this.下颈骨.position.set(0, 0.08 * k, 0.44 * k);
    this.胸廓骨.add(this.下颈骨);

    this.上颈骨 = new THREE.Bone();
    this.上颈骨.position.set(0, 0.40 * k, 0.16 * k);
    this.下颈骨.add(this.上颈骨);

    this.马头骨 = new THREE.Bone();
    this.马头骨.position.set(0, 0.38 * k, 0.14 * k);
    this.上颈骨.add(this.马头骨);

    const 造臂骨 = (sx: number): 人臂骨骼 => {
      const 肩锚 = new THREE.Vector3(sx * 0.31 * k, -0.01 * k, 0.30 * k);
      const 肩骨 = new THREE.Bone();
      肩骨.position.copy(肩锚);
      this.胸廓骨.add(肩骨);

      const 肘骨 = new THREE.Bone();
      肘骨.position.set(0, -this.上臂长, 0);
      肩骨.add(肘骨);

      const 腕骨 = new THREE.Bone();
      腕骨.position.set(0, -this.前臂长, 0);
      肘骨.add(腕骨);

      const 触地挂点 = new THREE.Object3D();
      触地挂点.position.set(0, -this.腕高, 0.06 * k);
      腕骨.add(触地挂点);
      return { 肩骨, 肘骨, 腕骨, 肩锚, 触地挂点 };
    };
    this.左臂 = 造臂骨(1);
    this.右臂 = 造臂骨(-1);

    const 造腿骨 = (sx: number): 人腿骨骼 => {
      const 髋锚 = new THREE.Vector3(sx * 0.215 * k, -0.04 * k, -0.45 * k);
      const 髋骨 = new THREE.Bone();
      髋骨.position.copy(髋锚);
      this.骨盆骨.add(髋骨);

      const 膝骨 = new THREE.Bone();
      膝骨.position.set(0, -this.大腿长, 0);
      髋骨.add(膝骨);

      const 踝骨 = new THREE.Bone();
      踝骨.position.set(0, -this.小腿长, 0);
      膝骨.add(踝骨);

      const 触地挂点 = new THREE.Object3D();
      触地挂点.position.set(0, -0.082 * k, 0.14 * k);
      踝骨.add(触地挂点);
      return { 髋骨, 膝骨, 踝骨, 髋锚, 触地挂点 };
    };
    this.左腿 = 造腿骨(1);
    this.右腿 = 造腿骨(-1);

    const 所有骨骼: THREE.Bone[] = [
      this.根骨,
      this.骨盆骨,
      this.腰腹骨,
      this.胸廓骨,
      this.下颈骨,
      this.上颈骨,
      this.马头骨,
      this.左臂.肩骨,
      this.左臂.肘骨,
      this.左臂.腕骨,
      this.右臂.肩骨,
      this.右臂.肘骨,
      this.右臂.腕骨,
      this.左腿.髋骨,
      this.左腿.膝骨,
      this.左腿.踝骨,
      this.右腿.髋骨,
      this.右腿.膝骨,
      this.右腿.踝骨,
    ];
    this.总枢.updateMatrixWorld(true);
    this.骨架 = new THREE.Skeleton(所有骨骼);

    // 2. 构建无缝一体身躯+马脖网格（屁股 -> 细腰腹 -> 裸胸肩胛 -> 人皮无缝渐变成马毛长脖）
    const 身颈中心表: { p: THREE.Vector3; rx: number; ry: number; 毛: number; 沟: number; 骨: { id: number; w: number }[] }[] = [
      { p: new THREE.Vector3(0, 0.90 * k, -0.66 * k), rx: 0.002 * k, ry: 0.002 * k, 毛: 0, 沟: 0.35, 骨: [{ id: 骨_骨盆, w: 1 }] },
      { p: new THREE.Vector3(0, 0.91 * k, -0.61 * k), rx: 0.24 * k, ry: 0.21 * k, 毛: 0, 沟: 0.30, 骨: [{ id: 骨_骨盆, w: 1 }] },
      { p: new THREE.Vector3(0, 0.91 * k, -0.50 * k), rx: 0.31 * k, ry: 0.27 * k, 毛: 0, 沟: 0.18, 骨: [{ id: 骨_骨盆, w: 1 }] },
      { p: new THREE.Vector3(0, 0.90 * k, -0.36 * k), rx: 0.29 * k, ry: 0.25 * k, 毛: 0, 沟: 0.10, 骨: [{ id: 骨_骨盆, w: 1 }] },
      { p: new THREE.Vector3(0, 0.89 * k, -0.22 * k), rx: 0.26 * k, ry: 0.22 * k, 毛: 0, 沟: 0.12, 骨: [{ id: 骨_骨盆, w: 0.82 }, { id: 骨_腰腹, w: 0.18 }] },
      { p: new THREE.Vector3(0, 0.88 * k, -0.10 * k), rx: 0.24 * k, ry: 0.20 * k, 毛: 0, 沟: 0.18, 骨: [{ id: 骨_骨盆, w: 0.42 }, { id: 骨_腰腹, w: 0.58 }] },
      { p: new THREE.Vector3(0, 0.89 * k, 0.02 * k), rx: 0.255 * k, ry: 0.215 * k, 毛: 0, 沟: 0.16, 骨: [{ id: 骨_腰腹, w: 0.68 }, { id: 骨_胸廓, w: 0.32 }] },
      { p: new THREE.Vector3(0, 0.90 * k, 0.14 * k), rx: 0.30 * k, ry: 0.24 * k, 毛: 0, 沟: 0.12, 骨: [{ id: 骨_腰腹, w: 0.22 }, { id: 骨_胸廓, w: 0.78 }] },
      { p: new THREE.Vector3(0, 0.91 * k, 0.28 * k), rx: 0.345 * k, ry: 0.265 * k, 毛: 0, 沟: 0.10, 骨: [{ id: 骨_胸廓, w: 1 }] },
      { p: new THREE.Vector3(0, 0.93 * k, 0.42 * k), rx: 0.33 * k, ry: 0.255 * k, 毛: 0.04, 沟: 0.10, 骨: [{ id: 骨_胸廓, w: 0.88 }, { id: 骨_下颈, w: 0.12 }] },
      { p: new THREE.Vector3(0, 0.99 * k, 0.55 * k), rx: 0.24 * k, ry: 0.245 * k, 毛: 0.28, 沟: 0.14, 骨: [{ id: 骨_胸廓, w: 0.45 }, { id: 骨_下颈, w: 0.55 }] },
      { p: new THREE.Vector3(0, 1.11 * k, 0.62 * k), rx: 0.195 * k, ry: 0.255 * k, 毛: 0.72, 沟: 0.08, 骨: [{ id: 骨_胸廓, w: 0.12 }, { id: 骨_下颈, w: 0.88 }] },
      { p: new THREE.Vector3(0, 1.25 * k, 0.67 * k), rx: 0.175 * k, ry: 0.245 * k, 毛: 0.96, 沟: 0.04, 骨: [{ id: 骨_下颈, w: 0.82 }, { id: 骨_上颈, w: 0.18 }] },
      { p: new THREE.Vector3(0, 1.40 * k, 0.72 * k), rx: 0.158 * k, ry: 0.225 * k, 毛: 1.0, 沟: 0.02, 骨: [{ id: 骨_下颈, w: 0.35 }, { id: 骨_上颈, w: 0.65 }] },
      { p: new THREE.Vector3(0, 1.56 * k, 0.78 * k), rx: 0.142 * k, ry: 0.205 * k, 毛: 1.0, 沟: 0.02, 骨: [{ id: 骨_上颈, w: 0.88 }, { id: 骨_马头, w: 0.12 }] },
      { p: new THREE.Vector3(0, 1.72 * k, 0.84 * k), rx: 0.128 * k, ry: 0.175 * k, 毛: 1.0, 沟: 0.02, 骨: [{ id: 骨_上颈, w: 0.50 }, { id: 骨_马头, w: 0.50 }] },
      { p: new THREE.Vector3(0, 1.80 * k, 0.87 * k), rx: 0.002 * k, ry: 0.002 * k, 毛: 1.0, 沟: 0.04, 骨: [{ id: 骨_马头, w: 1 }] },
    ];

    const 身颈截面: 放样截面[] = [];
    for (let i = 0; i < 身颈中心表.length; i++) {
      const curr = 身颈中心表[i];
      const prev = 身颈中心表[Math.max(0, i - 1)].p;
      const next = 身颈中心表[Math.min(身颈中心表.length - 1, i + 1)].p;
      const 切 = new THREE.Vector3().subVectors(next, prev).normalize();
      const 是胸 = i >= 6 && i <= 9;
      const 是臀 = i >= 1 && i <= 3;
      const 是脖 = i >= 11;
      身颈截面.push({
        心: curr.p,
        切,
        横半: curr.rx,
        竖半: curr.ry,
        毛过渡: curr.毛,
        权: curr.骨,
        肌雕: (ang) => {
          const sa = Math.sin(ang);
          const ca = Math.cos(ang);
          let rxMul = 1;
          let ryMul = 1;
          let 沟色 = curr.沟;
          if (是胸) {
            // 腹面胸大肌饱满，背面脊柱沟凹陷+左右肩胛微微鼓起
            if (sa < -0.15) ryMul += Math.pow(Math.abs(ca), 0.7) * 0.14;
            if (sa > 0.35) {
              const 脊凹 = Math.exp(-Math.pow(ca * 4.5, 2));
              ryMul -= 脊凹 * 0.14;
              ryMul += Math.exp(-Math.pow((Math.abs(ca) - 0.55) * 3.5, 2)) * 0.12;
              沟色 += 脊凹 * 0.35;
            }
          } else if (是臀) {
            // 臀部中间略微凹陷区分左右两瓣
            if (sa > 0.3) {
              const 臀缝 = Math.exp(-Math.pow(ca * 5.0, 2));
              ryMul -= 臀缝 * 0.16;
              沟色 += 臀缝 * 0.28;
            }
          } else if (是脖) {
            // 马脖子背侧肌腱略尖凸
            if (sa > 0.4) ryMul += 0.08 * Math.exp(-Math.pow(ca * 2.5, 2));
          }
          return { rxMul, ryMul, 沟色 };
        },
      });
    }

    const 身颈构建 = 构造无缝蒙皮放样(身颈截面, 26, true);
    this.身颈几何 = 身颈构建.几何;
    this.身颈毛过渡 = 身颈构建.毛过渡表;
    this.身颈沟深 = 身颈构建.沟深表;
    this.刷新身颈马毛渐变(this.参数.马毛颜色 || '#7c3f1d');

    const 一体身颈网 = new THREE.SkinnedMesh(this.身颈几何, 一体皮毛材);
    一体身颈网.castShadow = true;
    一体身颈网.frustumCulled = false;
    一体身颈网.bind(this.骨架);
    this.总枢.add(一体身颈网);

    // 3. 贴身连体运动短裤（无缝贴合骨盆，两条裤腿顺滑包住大腿根并随大腿弯折）
    const 短裤截面: 放样截面[] = [
      { 心: new THREE.Vector3(0, 0.90 * k, -0.64 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.002 * k, 竖半: 0.002 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 1 }] },
      { 心: new THREE.Vector3(0, 0.91 * k, -0.60 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.27 * k, 竖半: 0.24 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 1 }] },
      { 心: new THREE.Vector3(0, 0.91 * k, -0.49 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.33 * k, 竖半: 0.29 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 1 }] },
      { 心: new THREE.Vector3(0, 0.90 * k, -0.35 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.31 * k, 竖半: 0.27 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 1 }] },
      { 心: new THREE.Vector3(0, 0.89 * k, -0.25 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.28 * k, 竖半: 0.24 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 0.90 }, { id: 骨_腰腹, w: 0.10 }] },
      { 心: new THREE.Vector3(0, 0.89 * k, -0.22 * k), 切: new THREE.Vector3(0, 0, 1), 横半: 0.26 * k, 竖半: 0.22 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 0.85 }, { id: 骨_腰腹, w: 0.15 }] },
    ];
    const 短裤构建 = 构造无缝蒙皮放样(短裤截面, 24, false);
    const 短裤网 = new THREE.SkinnedMesh(短裤构建.几何, this.短裤材);
    短裤网.castShadow = true;
    短裤网.frustumCulled = false;
    短裤网.bind(this.骨架);
    this.总枢.add(短裤网);

    const 裤腰松紧 = new THREE.Mesh(new THREE.CylinderGeometry(0.285 * k, 0.295 * k, 0.06 * k, 20), 裤腰白材);
    裤腰松紧.rotation.x = Math.PI * 0.5;
    裤腰松紧.scale.set(1.0, 1.0, 0.85);
    裤腰松紧.position.set(0, 0.01 * k, -0.23 * k);
    this.骨盆骨.add(裤腰松紧);

    for (const sx of [1, -1]) {
      const 髋骨ID = sx > 0 ? 骨_左髋 : 骨_右髋;
      const hipPos = sx > 0 ? this.左腿.髋锚 : this.右腿.髋锚;
      const hx = hipPos.x;
      const hy = 0.88 * k + hipPos.y;
      const hz = hipPos.z;
      const 裤筒截面: 放样截面[] = [
        { 心: new THREE.Vector3(hx * 0.82, hy + 0.08 * k, hz), 切: new THREE.Vector3(0, -1, 0), 横半: 0.175 * k, 竖半: 0.175 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 1 }] },
        { 心: new THREE.Vector3(hx, hy - 0.01 * k, hz), 切: new THREE.Vector3(0, -1, 0), 横半: 0.178 * k, 竖半: 0.178 * k, 毛过渡: 0, 权: [{ id: 骨_骨盆, w: 0.55 }, { id: 髋骨ID, w: 0.45 }] },
        { 心: new THREE.Vector3(hx, hy - 0.16 * k, hz), 切: new THREE.Vector3(0, -1, 0), 横半: 0.158 * k, 竖半: 0.158 * k, 毛过渡: 0, 权: [{ id: 髋骨ID, w: 1 }] },
      ];
      const 裤筒构建 = 构造无缝蒙皮放样(裤筒截面, 18, false);
      const 裤筒网 = new THREE.SkinnedMesh(裤筒构建.几何, this.短裤材);
      裤筒网.castShadow = true;
      裤筒网.frustumCulled = false;
      裤筒网.bind(this.骨架);
      this.总枢.add(裤筒网);
    }

    // 4. 构建无缝人臂（三角肌扎进胸肩内部 -> 二头肌 -> 无缝手肘 -> 小臂 -> 手腕 -> 人手掌与五指）
    const 造无缝人臂 = (sx: number, 臂骨: 人臂骨骼) => {
      const 肩ID = sx > 0 ? 骨_左肩 : 骨_右肩;
      const 肘ID = sx > 0 ? 骨_左肘 : 骨_右肘;
      const 腕ID = sx > 0 ? 骨_左腕 : 骨_右腕;
      const sx0 = 0.31 * k * sx;
      const sy0 = 0.90 * k; // 根骨参考系中胸廓(0,0.90,0.12) + 肩锚(sx*0.31, -0.01, 0.30) = (sx*0.31, 0.89, 0.42)
      const sz0 = 0.42 * k;
      const L1 = this.上臂长;
      const L2 = this.前臂长;

      const 臂站点: { y偏: number; x偏?: number; rx: number; rz: number; 沟: number; 权: { id: number; w: number }[] }[] = [
        { y偏: 0.08 * k, x偏: -sx * 0.06 * k, rx: 0.04 * k, rz: 0.04 * k, 沟: 0.15, 权: [{ id: 骨_胸廓, w: 0.85 }, { id: 肩ID, w: 0.15 }] },
        { y偏: 0.02 * k, x偏: -sx * 0.02 * k, rx: 0.118 * k, rz: 0.118 * k, 沟: 0.08, 权: [{ id: 骨_胸廓, w: 0.42 }, { id: 肩ID, w: 0.58 }] },
        { y偏: -0.06 * k, rx: 0.102 * k, rz: 0.106 * k, 沟: 0.05, 权: [{ id: 骨_胸廓, w: 0.12 }, { id: 肩ID, w: 0.88 }] },
        { y偏: -L1 * 0.38, rx: 0.088 * k, rz: 0.096 * k, 沟: 0.04, 权: [{ id: 肩ID, w: 1 }] },
        { y偏: -L1 * 0.72, rx: 0.078 * k, rz: 0.082 * k, 沟: 0.08, 权: [{ id: 肩ID, w: 0.92 }, { id: 肘ID, w: 0.08 }] },
        { y偏: -L1 + 0.05 * k, rx: 0.070 * k, rz: 0.072 * k, 沟: 0.14, 权: [{ id: 肩ID, w: 0.72 }, { id: 肘ID, w: 0.28 }] },
        { y偏: -L1, rx: 0.068 * k, rz: 0.070 * k, 沟: 0.16, 权: [{ id: 肩ID, w: 0.48 }, { id: 肘ID, w: 0.52 }] },
        { y偏: -L1 - 0.06 * k, rx: 0.074 * k, rz: 0.076 * k, 沟: 0.10, 权: [{ id: 肩ID, w: 0.20 }, { id: 肘ID, w: 0.80 }] },
        { y偏: -L1 - L2 * 0.34, rx: 0.072 * k, rz: 0.075 * k, 沟: 0.05, 权: [{ id: 肘ID, w: 1 }] },
        { y偏: -L1 - L2 * 0.72, rx: 0.054 * k, rz: 0.056 * k, 沟: 0.05, 权: [{ id: 肘ID, w: 1 }] },
        { y偏: -L1 - L2 + 0.04 * k, rx: 0.048 * k, rz: 0.046 * k, 沟: 0.08, 权: [{ id: 肘ID, w: 0.78 }, { id: 腕ID, w: 0.22 }] },
        { y偏: -L1 - L2, rx: 0.048 * k, rz: 0.046 * k, 沟: 0.10, 权: [{ id: 肘ID, w: 0.32 }, { id: 腕ID, w: 0.68 }] },
        { y偏: -L1 - L2 - 0.045 * k, rx: 0.058 * k, rz: 0.042 * k, 沟: 0.06, 权: [{ id: 腕ID, w: 1 }] },
        { y偏: -L1 - L2 - 0.060 * k, rx: 0.002 * k, rz: 0.002 * k, 沟: 0.08, 权: [{ id: 腕ID, w: 1 }] },
      ];

      const 截面: 放样截面[] = 臂站点.map((st, idx) => {
        const y = sy0 + st.y偏;
        const p = new THREE.Vector3(sx0 + (st.x偏 || 0), y, sz0);
        const pPrev = idx > 0 ? new THREE.Vector3(sx0 + (臂站点[idx - 1].x偏 || 0), sy0 + 臂站点[idx - 1].y偏, sz0) : p;
        const pNext = idx < 臂站点.length - 1 ? new THREE.Vector3(sx0 + (臂站点[idx + 1].x偏 || 0), sy0 + 臂站点[idx + 1].y偏, sz0) : p;
        const 切 = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
        if (切.lengthSq() < 1e-6) 切.set(0, -1, 0);
        return { 心: p, 切, 横半: st.rx, 竖半: st.rz, 毛过渡: 0, 权: st.权, 肌雕: () => ({ rxMul: 1, ryMul: 1, 沟色: st.沟 }) };
      });
      const 臂构建 = 构造无缝蒙皮放样(截面, 16, true);
      const 臂网 = new THREE.SkinnedMesh(臂构建.几何, 人皮四肢材);
      臂网.castShadow = true;
      臂网.frustumCulled = false;
      臂网.bind(this.骨架);
      this.总枢.add(臂网);

      // 立体人类手掌 + 大拇指 + 四根手指（无缝包覆腕骨）
      const 手掌体 = new THREE.Mesh(new THREE.BoxGeometry(0.118 * k, 0.044 * k, 0.135 * k), 人皮细节材);
      手掌体.position.set(0, -0.028 * k, 0.052 * k);
      手掌体.castShadow = true;
      臂骨.腕骨.add(手掌体);

      const 拇指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.016 * k, 0.055 * k, 4, 6), 人皮细节材);
      拇指.rotation.set(Math.PI * 0.45, 0, sx * 0.55);
      拇指.position.set(-sx * 0.064 * k, -0.032 * k, 0.072 * k);
      臂骨.腕骨.add(拇指);

      for (let fi = 0; fi < 4; fi++) {
        const 指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.014 * k, 0.062 * k, 4, 6), 人皮细节材);
        指.rotation.x = Math.PI * 0.52;
        指.position.set((-0.042 + fi * 0.028) * k, -0.035 * k, 0.140 * k);
        臂骨.腕骨.add(指);
      }
    };
    造无缝人臂(1, this.左臂);
    造无缝人臂(-1, this.右臂);

    // 5. 构建无缝人腿（无缝大腿根 -> 股四头肌 -> 无缝膝盖 -> 小腿肚 -> 脚踝 -> 脚掌脚趾）
    const 造无缝人腿 = (sx: number, 腿骨: 人腿骨骼) => {
      const 髋ID = sx > 0 ? 骨_左髋 : 骨_右髋;
      const 膝ID = sx > 0 ? 骨_左膝 : 骨_右膝;
      const 踝ID = sx > 0 ? 骨_左踝 : 骨_右踝;
      const hx = 腿骨.髋锚.x;
      const hy = 0.88 * k + 腿骨.髋锚.y;
      const hz = 腿骨.髋锚.z;
      const L1 = this.大腿长;
      const L2 = this.小腿长;

      const 腿站点: { y偏: number; z偏?: number; rx: number; rz: number; 沟: number; 权: { id: number; w: number }[] }[] = [
        { y偏: 0.08 * k, rx: 0.06 * k, rz: 0.06 * k, 沟: 0.12, 权: [{ id: 骨_骨盆, w: 0.80 }, { id: 髋ID, w: 0.20 }] },
        { y偏: 0.01 * k, rx: 0.140 * k, rz: 0.142 * k, 沟: 0.06, 权: [{ id: 骨_骨盆, w: 0.35 }, { id: 髋ID, w: 0.65 }] },
        { y偏: -L1 * 0.34, rx: 0.128 * k, rz: 0.132 * k, 沟: 0.04, 权: [{ id: 髋ID, w: 1 }] },
        { y偏: -L1 * 0.72, rx: 0.098 * k, rz: 0.102 * k, 沟: 0.08, 权: [{ id: 髋ID, w: 0.90 }, { id: 膝ID, w: 0.10 }] },
        { y偏: -L1 + 0.05 * k, rx: 0.084 * k, rz: 0.088 * k, 沟: 0.14, 权: [{ id: 髋ID, w: 0.70 }, { id: 膝ID, w: 0.30 }] },
        { y偏: -L1, rx: 0.082 * k, rz: 0.086 * k, 沟: 0.16, 权: [{ id: 髋ID, w: 0.48 }, { id: 膝ID, w: 0.52 }] },
        { y偏: -L1 - 0.07 * k, rx: 0.088 * k, rz: 0.090 * k, 沟: 0.08, 权: [{ id: 髋ID, w: 0.18 }, { id: 膝ID, w: 0.82 }] },
        { y偏: -L1 - L2 * 0.34, z偏: -0.015 * k, rx: 0.092 * k, rz: 0.100 * k, 沟: 0.04, 权: [{ id: 膝ID, w: 1 }] },
        { y偏: -L1 - L2 * 0.72, rx: 0.064 * k, rz: 0.068 * k, 沟: 0.06, 权: [{ id: 膝ID, w: 1 }] },
        { y偏: -L1 - L2 + 0.04 * k, rx: 0.055 * k, rz: 0.058 * k, 沟: 0.10, 权: [{ id: 膝ID, w: 0.78 }, { id: 踝ID, w: 0.22 }] },
        { y偏: -L1 - L2, rx: 0.056 * k, rz: 0.060 * k, 沟: 0.12, 权: [{ id: 膝ID, w: 0.30 }, { id: 踝ID, w: 0.70 }] },
        { y偏: -L1 - L2 - 0.05 * k, rx: 0.062 * k, rz: 0.078 * k, 沟: 0.06, 权: [{ id: 踝ID, w: 1 }] },
        { y偏: -L1 - L2 - 0.068 * k, rx: 0.002 * k, rz: 0.002 * k, 沟: 0.08, 权: [{ id: 踝ID, w: 1 }] },
      ];

      const 截面: 放样截面[] = 腿站点.map((st, idx) => {
        const p = new THREE.Vector3(hx, hy + st.y偏, hz + (st.z偏 || 0));
        const pPrev = idx > 0 ? new THREE.Vector3(hx, hy + 腿站点[idx - 1].y偏, hz + (腿站点[idx - 1].z偏 || 0)) : p;
        const pNext = idx < 腿站点.length - 1 ? new THREE.Vector3(hx, hy + 腿站点[idx + 1].y偏, hz + (腿站点[idx + 1].z偏 || 0)) : p;
        const 切 = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
        if (切.lengthSq() < 1e-6) 切.set(0, -1, 0);
        return { 心: p, 切, 横半: st.rx, 竖半: st.rz, 毛过渡: 0, 权: st.权, 肌雕: () => ({ rxMul: 1, ryMul: 1, 沟色: st.沟 }) };
      });
      const 腿构建 = 构造无缝蒙皮放样(截面, 16, true);
      const 腿网 = new THREE.SkinnedMesh(腿构建.几何, 人皮四肢材);
      腿网.castShadow = true;
      腿网.frustumCulled = false;
      腿网.bind(this.骨架);
      this.总枢.add(腿网);

      // 裸露人类脚掌 + 脚趾（跑动时脚后跟抬起模拟马飞节）
      const 脚掌体 = new THREE.Mesh(new THREE.BoxGeometry(0.122 * k, 0.050 * k, 0.215 * k), 人皮细节材);
      脚掌体.position.set(0, -0.054 * k, 0.058 * k);
      脚掌体.castShadow = true;
      腿骨.踝骨.add(脚掌体);

      for (let ti = 0; ti < 5; ti++) {
        const 趾 = new THREE.Mesh(new THREE.SphereGeometry((0.017 - ti * 0.0012) * k, 6, 6), 人皮细节材);
        趾.scale.set(0.9, 0.8, 1.35);
        趾.position.set(sx * (0.044 - ti * 0.022) * k, -0.060 * k, (0.180 - ti * 0.004) * k);
        腿骨.踝骨.add(趾);
      }
    };
    造无缝人腿(1, this.左腿);
    造无缝人腿(-1, this.右腿);

    // 6. 沿马颈背脊生长的 7 撮黑鬃毛（贴合斜伸的马脖曲线）
    for (let mi = 0; mi < 7; mi++) {
      const 鬃枢 = new THREE.Group();
      const 是下段 = mi < 3;
      const u = 是下段 ? mi / 2.6 : (mi - 3) / 3.4;
      鬃枢.position.set(0, (0.04 + u * 0.30) * k, (-0.17 + u * 0.11) * k);
      const 鬃束 = new THREE.Mesh(new THREE.ConeGeometry((0.068 - mi * 0.004) * k, (0.28 + (mi % 2) * 0.06) * k, 7), 鬃毛黑材);
      鬃束.scale.set(0.55, 1.0, 1.25);
      鬃束.position.set(0, 0.04 * k, -0.10 * k);
      鬃束.rotation.x = -Math.PI * 0.56;
      鬃束.castShadow = true;
      鬃枢.add(鬃束);
      if (是下段) this.下颈骨.add(鬃枢);
      else this.上颈骨.add(鬃枢);
      this.颈鬃组.push(鬃枢);
    }

    // 7. 写实马头（无缝咬合在上颈顶，无鼻前白气泡）
    const 马颅 = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 14, 12), this.马毛材);
    马颅.scale.set(0.92, 1.02, 1.26);
    马颅.position.set(0, 0.04 * k, 0.04 * k);
    马颅.castShadow = true;
    this.马头骨.add(马颅);

    for (const sx of [-1, 1]) {
      const 腮肌 = new THREE.Mesh(new THREE.SphereGeometry(0.148 * k, 10, 8), this.马毛材);
      腮肌.scale.set(0.68, 1.06, 1.18);
      腮肌.position.set(sx * 0.125 * k, -0.04 * k, 0.01 * k);
      this.马头骨.add(腮肌);
    }

    const 鼻梁长管 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * k, 0.165 * k, 0.46 * k, 12), this.马毛材);
    鼻梁长管.rotation.x = Math.PI * 0.56;
    鼻梁长管.scale.set(0.86, 1.0, 0.94);
    鼻梁长管.position.set(0, -0.03 * k, 0.34 * k);
    鼻梁长管.castShadow = true;
    this.马头骨.add(鼻梁长管);

    const 白流星 = new THREE.Mesh(new THREE.BoxGeometry(0.058 * k, 0.032 * k, 0.42 * k), 白斑材);
    白流星.position.set(0, 0.07 * k, 0.34 * k);
    白流星.rotation.x = 0.24;
    this.马头骨.add(白流星);

    const 上唇鼻头 = new THREE.Mesh(new THREE.SphereGeometry(0.112 * k, 12, 10), this.马毛材);
    上唇鼻头.scale.set(0.92, 0.72, 1.08);
    上唇鼻头.position.set(0, -0.09 * k, 0.56 * k);
    上唇鼻头.castShadow = true;
    this.马头骨.add(上唇鼻头);

    this.左鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 8, 6), 鼻粉材);
    this.左鼻孔.scale.set(0.65, 1.05, 1.2);
    this.左鼻孔.position.set(0.068 * k, -0.07 * k, 0.62 * k);
    this.右鼻孔 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 8, 6), 鼻粉材);
    this.右鼻孔.scale.set(0.65, 1.05, 1.2);
    this.右鼻孔.position.set(-0.068 * k, -0.07 * k, 0.62 * k);
    this.马头骨.add(this.左鼻孔, this.右鼻孔);

    const 口腔底 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.045 * k, 0.22 * k), 口腔暗材);
    口腔底.position.set(0, -0.125 * k, 0.44 * k);
    this.马头骨.add(口腔底);

    for (let ti = -1; ti <= 1; ti++) {
      const 上牙 = new THREE.Mesh(new THREE.BoxGeometry(0.032 * k, 0.038 * k, 0.028 * k), 马牙白材);
      上牙.position.set(ti * 0.036 * k, -0.142 * k, 0.56 * k);
      this.马头骨.add(上牙);
    }

    this.马下颌枢 = new THREE.Group();
    this.马下颌枢.position.set(0, -0.105 * k, 0.14 * k);
    const 下颌骨 = new THREE.Mesh(new THREE.BoxGeometry(0.115 * k, 0.065 * k, 0.36 * k), this.马毛材);
    下颌骨.position.set(0, -0.03 * k, 0.20 * k);
    下颌骨.rotation.x = 0.08;
    const 下巴尖 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 10, 8), this.马毛材);
    下巴尖.scale.set(0.88, 0.65, 1.0);
    下巴尖.position.set(0, -0.05 * k, 0.39 * k);
    this.马下颌枢.add(下颌骨, 下巴尖);
    for (let ti = -1; ti <= 1; ti++) {
      const 下牙 = new THREE.Mesh(new THREE.BoxGeometry(0.030 * k, 0.034 * k, 0.026 * k), 马牙白材);
      下牙.position.set(ti * 0.034 * k, -0.018 * k, 0.40 * k);
      this.马下颌枢.add(下牙);
    }
    this.马头骨.add(this.马下颌枢);

    const 造马眼 = (sx: number) => {
      const 眼枢 = new THREE.Group();
      眼枢.position.set(sx * 0.155 * k, 0.095 * k, 0.15 * k);
      眼枢.rotation.y = sx * 0.68;

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 10, 8), 眼白材);
      眼白.scale.set(0.85, 0.95, 0.65);
      眼枢.add(眼白);

      const 瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * k, 8, 8), 瞳黑材);
      瞳.scale.set(1.25, 0.68, 0.55);
      瞳.position.set(0, 0, 0.032 * k);
      眼枢.add(瞳);

      const 高光 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 6, 6), 眼白材);
      高光.position.set(sx * 0.014 * k, 0.014 * k, 0.050 * k);
      眼枢.add(高光);

      const 眼盖 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * k, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), this.马毛材);
      眼盖.scale.set(0.88, 0.98, 0.68);
      眼盖.rotation.x = -0.85;
      眼枢.add(眼盖);

      const 晕 = new THREE.Mesh(new THREE.TorusGeometry(0.055 * k, 0.010 * k, 6, 12), 晕旋材);
      晕.position.set(0, 0, 0.048 * k);
      晕.visible = false;
      眼枢.add(晕);

      this.马头骨.add(眼枢);
      return { 眼盖, 瞳, 晕 };
    };
    const 左眼 = 造马眼(1);
    const 右眼 = 造马眼(-1);
    this.左眼盖 = 左眼.眼盖;
    this.右眼盖 = 右眼.眼盖;
    this.左瞳 = 左眼.瞳;
    this.右瞳 = 右眼.瞳;
    this.左晕圈 = 左眼.晕;
    this.右晕圈 = 右眼.晕;

    const 造马耳 = (sx: number) => {
      const 耳枢 = new THREE.Group();
      耳枢.position.set(sx * 0.125 * k, 0.22 * k, -0.02 * k);
      const 外耳 = new THREE.Mesh(new THREE.ConeGeometry(0.056 * k, 0.21 * k, 8), this.马毛材);
      外耳.scale.set(0.75, 1.0, 0.55);
      外耳.position.y = 0.095 * k;
      外耳.castShadow = true;
      const 内耳 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * k, 0.15 * k, 6), 人皮细节材);
      内耳.scale.set(0.7, 1.0, 0.4);
      内耳.position.set(0, 0.08 * k, 0.015 * k);
      耳枢.add(外耳, 内耳);
      耳枢.rotation.z = -sx * 0.22;
      this.马头骨.add(耳枢);
      return 耳枢;
    };
    this.左耳枢 = 造马耳(1);
    this.右耳枢 = 造马耳(-1);

    this.额鬃枢 = new THREE.Group();
    this.额鬃枢.position.set(0, 0.22 * k, 0.07 * k);
    const 额鬃 = new THREE.Mesh(new THREE.ConeGeometry(0.068 * k, 0.22 * k, 7), 鬃毛黑材);
    额鬃.scale.set(0.95, 1.0, 0.45);
    额鬃.rotation.x = Math.PI * 0.64;
    额鬃.position.set(0, -0.04 * k, 0.08 * k);
    this.额鬃枢.add(额鬃);
    this.马头骨.add(this.额鬃枢);

    // 7b. 三段式自然垂落马尾（尾根 -> 尾中 -> 尾梢，黑马鬃材质）
    this.尾根枢 = new THREE.Group();
    this.尾根枢.position.set(0, 0.09 * k, -0.60 * k);
    const 尾根节 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 8, 8), 鬃毛黑材);
    尾根节.castShadow = true;
    const 尾根束 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.058 * k, 0.22 * k, 8), 鬃毛黑材);
    尾根束.scale.set(0.85, 1.0, 1.08);
    尾根束.position.set(0, -0.10 * k, -0.045 * k);
    尾根束.rotation.x = 0.40;
    尾根束.castShadow = true;
    this.尾根枢.add(尾根节, 尾根束);

    this.尾中枢 = new THREE.Group();
    this.尾中枢.position.set(0, -0.19 * k, -0.09 * k);
    const 尾中束 = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * k, 0.044 * k, 0.30 * k, 8), 鬃毛黑材);
    尾中束.scale.set(0.82, 1.0, 1.10);
    尾中束.position.set(0, -0.14 * k, -0.015 * k);
    尾中束.rotation.x = 0.08;
    尾中束.castShadow = true;
    this.尾中枢.add(尾中束);
    this.尾根枢.add(this.尾中枢);

    this.尾梢枢 = new THREE.Group();
    this.尾梢枢.position.set(0, -0.28 * k, -0.025 * k);
    const 尾梢束 = new THREE.Mesh(new THREE.ConeGeometry(0.044 * k, 0.26 * k, 8), 鬃毛黑材);
    尾梢束.scale.set(0.78, 1.0, 1.05);
    尾梢束.rotation.x = Math.PI;
    尾梢束.position.set(0, -0.12 * k, 0);
    尾梢束.castShadow = true;
    this.尾梢枢.add(尾梢束);
    this.尾中枢.add(this.尾梢枢);
    this.骨盆骨.add(this.尾根枢);

    // 8. 加速狂飙半透明残影池
    const 影体几 = new THREE.BoxGeometry(0.46 * k, 0.36 * k, 1.05 * k);
    const 影颈几 = new THREE.CylinderGeometry(0.14 * k, 0.20 * k, 0.85 * k, 8);
    const 影头几 = new THREE.BoxGeometry(0.24 * k, 0.26 * k, 0.62 * k);
    for (let i = 0; i < 6; i++) {
      const 影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影躯 = new THREE.Mesh(影体几, 材);
      影躯.position.set(0, 0.94 * k, 0);
      const 影颈 = new THREE.Mesh(影颈几, 材);
      影颈.position.set(0, 1.40 * k, 0.62 * k);
      影颈.rotation.x = 0.40;
      const 影头 = new THREE.Mesh(影头几, 材);
      影头.position.set(0, 1.78 * k, 0.95 * k);
      影头.rotation.x = 0.32;
      影组.add(影躯, 影颈, 影头);
      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.36,
      });
    }

    // 9. 尾气挂点：从红短裤屁股正后方喷出
    this.尾气挂点组 = [];
    for (const sx of [-0.14, 0.14]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx * k, 0.04 * k, -0.72 * k);
      this.骨盆骨.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 10. 四只赤脚/赤手贴地触点（绝对无电火花，只甩泥土灰尘和红棕擦痕）
    this.漂移触点组 = [];
    const 触点配置: { 后缀: string; 挂点: THREE.Object3D; 宽: number }[] = [
      { 后缀: 'hand-l', 挂点: this.左臂.触地挂点, 宽: 0.12 },
      { 后缀: 'hand-r', 挂点: this.右臂.触地挂点, 宽: 0.12 },
      { 后缀: 'foot-l', 挂点: this.左腿.触地挂点, 宽: 0.14 },
      { 后缀: 'foot-r', 挂点: this.右腿.触地挂点, 宽: 0.14 },
    ];
    for (const cfg of 触点配置) {
      this.漂移触点组.push({
        键后缀: cfg.后缀,
        挂点: cfg.挂点,
        贴地: true,
        宽: cfg.宽,
        轨色: [0.34, 0.25, 0.18],
        烟色: [0.86, 0.78, 0.66],
        烟起大: 0.85,
        烟终大: 2.35,
        烟频: 38,
        烟浓: 0.36,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }

    // 11. 踏地震波与扬尘碎石池（8套预分配，无火花，表现蹄掌拍地瞬间的震波环和踢起的泥石）
    const 外环几 = new THREE.RingGeometry(0.13 * k, 0.23 * k, 20);
    外环几.rotateX(-Math.PI * 0.5);
    const 内环几 = new THREE.RingGeometry(0.04 * k, 0.11 * k, 16);
    内环几.rotateX(-Math.PI * 0.5);
    const 泥块几 = new THREE.DodecahedronGeometry(0.036 * k, 0);
    for (let i = 0; i < 8; i++) {
      const 组 = new THREE.Group();
      const 环材 = new THREE.MeshBasicMaterial({
        color: 0xc2a882,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const 屑材 = new THREE.MeshBasicMaterial({
        color: 0x785b3f,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 外环 = new THREE.Mesh(外环几, 环材);
      const 内环 = new THREE.Mesh(内环几, 环材);
      内环.position.y = 0.008 * k;
      组.add(外环, 内环);
      const 碎屑: 踏地碎屑项[] = [];
      for (let j = 0; j < 4; j++) {
        const 块 = new THREE.Mesh(泥块几, 屑材);
        组.add(块);
        const 角 = (j / 4) * Math.PI * 2 + i * 0.55;
        碎屑.push({
          网格: 块,
          初速: new THREE.Vector3(Math.cos(角) * 1.4 * k, (1.1 + (j % 2) * 0.55) * k, Math.sin(角) * 1.4 * k - 0.8 * k),
          偏X: Math.cos(角) * 0.06 * k,
          偏Z: Math.sin(角) * 0.06 * k,
        });
      }
      组.visible = false;
      this.标记非导出特效(组);
      this.模型组.add(组);
      this.踏地冲击池.push({
        组,
        外环,
        内环,
        环材,
        屑材,
        碎屑,
        世界坐标: new THREE.Vector3(),
        存活: 1,
        寿命: 0.26,
        强度: 1,
      });
    }
  }

  private 解算人肢两段IK(
    根枢: THREE.Object3D,
    中枢: THREE.Object3D,
    L1: number,
    L2: number,
    目标世界系局部: THREE.Vector3,
    极向基准: THREE.Vector3
  ) {
    const parent = 根枢.parent!;
    _局部挂点.copy(目标世界系局部);
    this.总枢.localToWorld(_局部挂点);
    parent.worldToLocal(_局部挂点);
    _肢向量.copy(_局部挂点).sub(根枢.position);
    const maxLen = (L1 + L2) * 0.985;
    const minLen = Math.abs(L1 - L2) + 0.03;
    const d = Math.max(minLen, Math.min(maxLen, _肢向量.length()));
    _肢向量.normalize();

    const cosA = Math.max(-0.999, Math.min(0.999, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    _极向.copy(极向基准).transformDirection(this.总枢.matrixWorld);
    parent.getWorldQuaternion(_四元数B).invert();
    _极向.applyQuaternion(_四元数B).normalize();
    _极向.addScaledVector(_肢向量, -_极向.dot(_肢向量));
    if (_极向.lengthSq() < 1e-5) {
      _极向.copy(_后参考);
      _极向.addScaledVector(_肢向量, -_极向.dot(_肢向量));
    }
    _极向.normalize();

    _上段轴.copy(_肢向量).multiplyScalar(cosA).addScaledVector(_极向, sinA).normalize();
    _反上段轴.copy(_上段轴).negate();
    _侧轴.crossVectors(_极向, _上段轴).normalize();
    if (_侧轴.lengthSq() < 1e-5) _侧轴.set(1, 0, 0);
    _肘向.crossVectors(_上段轴, _侧轴).normalize();
    _旋转矩阵.makeBasis(_侧轴, _反上段轴, _肘向);
    _四元数A.setFromRotationMatrix(_旋转矩阵);
    根枢.quaternion.copy(_四元数A);

    _下段轴.copy(_肢向量).multiplyScalar(d).addScaledVector(_上段轴, -L1).normalize();
    _四元数B.copy(_四元数A).invert();
    _下段轴.applyQuaternion(_四元数B).normalize();
    _局部挂点.set(0, -1, 0);
    中枢.quaternion.setFromUnitVectors(_局部挂点, _下段轴);
  }

  private 触发踏地冲击(索引: number, 冲击点总枢局部: THREE.Vector3, 地面局部Y: number, 强度: number, k: number) {
    this.触地余震[索引] = 0.20;
    this.触地力度[索引] = 强度;
    this.最近全震 = Math.min(1.6, Math.max(this.最近全震, 强度));

    const 侧向 = 索引 === 0 || 索引 === 2 ? 1 : -1;
    const 是后脚 = 索引 >= 2;
    this.震动弹簧Y.速度 -= 强度 * (是后脚 ? 0.82 : 0.64) * k;
    this.震动弹簧扭.速度 += 侧向 * 强度 * (是后脚 ? 1.15 : 0.88);
    this.下颌震颤.速度 += 强度 * (是后脚 ? 2.6 : 1.9);

    if (this.踏地冲击池.length === 0) return;
    this.模型组.updateWorldMatrix(true, false);
    this.总枢.updateMatrixWorld(false);
    const 槽 =
      this.踏地冲击池.find((s) => s.存活 >= s.寿命) ||
      this.踏地冲击池.reduce((a, b) => (a.存活 / a.寿命 > b.存活 / b.寿命 ? a : b));
    _震波世界.set(冲击点总枢局部.x, 地面局部Y + 0.015 * k, 冲击点总枢局部.z);
    this.总枢.localToWorld(_震波世界);
    槽.世界坐标.copy(_震波世界);
    槽.存活 = 0;
    槽.寿命 = 0.20 + Math.min(0.14, 强度 * 0.09);
    槽.强度 = 强度;
    槽.环材.color.setHex(强度 > 1.0 ? 0xd6bfa0 : 0xb89c78);
    for (let j = 0; j < 槽.碎屑.length; j++) {
      const 块 = 槽.碎屑[j];
      const 角 = (j / 4) * Math.PI * 2 + 索引 * 1.1 + this.步态相位 * 3.7;
      const 溅速 = (1.1 + 强度 * 0.95) * k;
      块.初速.set(Math.cos(角) * 溅速, (0.95 + 强度 * 0.9 + (j % 2) * 0.35) * k, Math.sin(角) * 溅速 - 0.65 * k);
      块.偏X = Math.cos(角) * 0.05 * k;
      块.偏Z = Math.sin(角) * 0.05 * k;
    }
  }

  private 计算马步肢端轨迹(
    相01: number,
    站姿比: number,
    摆动高: number,
    步幅: number,
    基X: number,
    基Z: number,
    外摆X: number,
    是前臂: boolean,
    k: number,
    输出目标: THREE.Vector3,
    环境?: 受力补偿环境,
    是狂奔 = false
  ): { 腕踝弯: number; 是支撑: boolean; 肢前位: number; 支撑压: number; 地面Y: number } {
    const p = ((相01 % 1) + 1) % 1;
    const 是支撑 = p < 站姿比;
    let dz = 0;
    let dy = 0;
    let dx = 0;
    let 腕踝弯 = 0;
    let 支撑压 = 0;

    if (是支撑) {
      const u = p / 站姿比;
      dz = (0.5 - u) * 步幅;
      dy = 0;
      dx = 外摆X * Math.sin(u * Math.PI) * 0.25;
      腕踝弯 = 是前臂 ? -0.06 + u * 0.34 : 0.34 + u * 0.42;
      支撑压 = Math.sin(Math.pow(u, 0.72) * Math.PI);
    } else {
      const u = (p - 站姿比) / (1 - 站姿比);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      dz = (-0.5 + ease) * 步幅;
      // 奔跑时起腿果断利落、高高收拢再向前甩蹄，绝不在贴地面磨蹭爬行
      dy = Math.pow(Math.sin(u * Math.PI), 是狂奔 ? 0.54 : 0.72) * 摆动高;
      dx = 外摆X * Math.sin(u * Math.PI);
      if (是前臂) {
        腕踝弯 = u < 0.68 ? (是狂奔 ? 1.48 : 1.32) * Math.sin((u / 0.68) * Math.PI) : -0.24 * Math.sin(((u - 0.68) / 0.32) * Math.PI);
      } else {
        腕踝弯 = 0.66 + (是狂奔 ? 0.78 : 0.62) * Math.sin(u * Math.PI);
      }
    }

    const tx = 基X + dx;
    const tz = 基Z + dz;
    const 地面Y = 获取局部地面高度(tx, tz, 环境);
    const 垫高 = 是前臂 ? this.腕高 : this.踝高;
    输出目标.set(tx, 地面Y + 垫高 + dy * k, tz);
    return { 腕踝弯, 是支撑, 肢前位: 步幅 > 1e-4 ? dz / 步幅 : 0, 支撑压, 地面Y };
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体型倍率) || 1.0;
    const 疯癫 = Number(this.参数.步频疯癫度) || 1.1;

    const 马毛色 = String(this.参数.马毛颜色 || '#7c3f1d');
    this.马毛材.color.set(马毛色);
    this.短裤材.color.set(this.参数.短裤颜色 || '#dc2626');
    this.刷新身颈马毛渐变(马毛色);

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 重创 = this.步进重创状态(dt);

    const 是大喷 = this.当前动作 === '大加速';
    const 是连喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是连喷 || 是小喷;
    const 是急刹 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是冲线 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.85) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是空中 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 是倒车 =
      this.当前动作 !== '待机' &&
      (!!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是起步 &&
      !是飞天 &&
      !是攻击 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱 &&
      !加速中;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 攻相01 = (是攻击 || 是普攻) ? (环境 ? Math.min(1, this.动作计时 / 0.50) : (this.动作计时 % 0.85) / 0.85) : 0;

    // 真实马步态三分级：漫步(左后->左前->右后->右前, 3+蹄落地) -> 轻快小跑(对角弹性腾跃) -> 真马袭步狂奔(前胸仰起、高抬收蹄、四蹄凌空飞跃)
    const 驱动速度 = 是大喷
      ? Math.max(46, Math.abs(有效速度))
      : 是连喷
        ? Math.max(38, Math.abs(有效速度))
        : 是小喷
          ? Math.max(32, Math.abs(有效速度))
          : 是转弯 && Math.abs(有效速度) < 4
            ? 28
            : Math.abs(有效速度);

    let 步频 = 0;
    // 注意：滞后量采用 步态相位 - 滞后X，因此数值越大越靠后落地，绝不会搞反成顺拐！
    let 滞后LF = 0;
    let 滞后RF = 0.5;
    let 滞后LH = 0.5;
    let 滞后RH = 0;
    let 站姿比 = 0.65;
    let 摆高 = 0.22;
    let 步幅 = 0.48 * k;
    let 奔跑起伏 = 0;
    let 脊柱俯仰波 = 0;

    const 是漫步态 = !是倒车 && 驱动速度 > 0.6 && 驱动速度 < 9.5 && !加速中;
    const 是小跑态 = !是倒车 && 驱动速度 >= 9.5 && 驱动速度 < 18 && !加速中;
    const 是狂奔态 = !是倒车 && (驱动速度 >= 18 || 加速中);

    if (驱动速度 > 0.6 && !是急刹 && !是冲线 && !是打晕 && !是撞车 && !是起步 && !是普攻 && !是死亡 && !是吟唱) {
      if (是倒车) {
        // 倒车：二拍子对角倒退碎跑（左前+右后 对 右前+左后），绝不顺拐
        步频 = (2.1 + 驱动速度 * 0.11) * 疯癫;
        this.步态相位 -= dt * 步频;
        滞后LF = 0.0;
        滞后RH = 0.0;
        滞后RF = 0.5;
        滞后LH = 0.5;
        站姿比 = 0.52;
        摆高 = 0.20;
        步幅 = 0.44 * k;
        奔跑起伏 = Math.abs(Math.sin(this.步态相位 * Math.PI * 2)) * 0.06 * k;
      } else if (是漫步态) {
        // 1) 【漫步 (Walk)】：严格四拍子顺序 左后(0.00) -> 左前(0.25) -> 右后(0.50) -> 右前(0.75)
        // 站姿比=0.76（摆动期仅0.24 < 0.25），任何瞬间最多只有1只蹄离地，始终保证至少3只蹄子稳稳踩地！
        步频 = (0.95 + 驱动速度 * 0.08) * 疯癫;
        this.步态相位 += dt * 步频;
        滞后LH = 0.0;
        滞后LF = 0.25;
        滞后RH = 0.50;
        滞后RF = 0.75;
        站姿比 = 0.76;
        摆高 = 0.21;
        步幅 = 0.48 * k;
        奔跑起伏 = Math.sin(this.步态相位 * Math.PI * 4) * 0.015 * k;
        脊柱俯仰波 = Math.sin(this.步态相位 * Math.PI * 4) * 0.018;
      } else if (是小跑态) {
        // 2) 【轻快小跑 (Working Trot)】：左前+右后(0.0) 对 右前+左后(0.5) 对角线成对腾落，高抬腿弹性颠簸
        步频 = (2.20 + (驱动速度 - 9.5) * 0.06) * 疯癫;
        this.步态相位 += dt * 步频;
        滞后LF = 0.0;
        滞后RH = 0.0;
        滞后RF = 0.50;
        滞后LH = 0.50;
        站姿比 = 0.43;
        摆高 = 0.30;
        步幅 = 0.78 * k;
        const 弹性相 = ((this.步态相位 * 2) % 1 + 1) % 1;
        奔跑起伏 = Math.sin((弹性相 - 0.30) * Math.PI * 2) * 0.095 * k;
        脊柱俯仰波 = Math.sin((弹性相 - 0.15) * Math.PI * 2) * 0.065;
      } else {
        // 3) 【真马袭步狂奔 (Gallop)】：两手大幅前后岔开、两腿也大幅前后岔开，同频但四蹄严格错开绝不同时落地，后半拍高高跃起飞奔！
        const 疾度 = Math.min(1.5, 0.88 + Math.max(0, 驱动速度 - 18) * 0.024 + (是大喷 ? 0.30 : 0));
        步频 = (2.30 + Math.min(1.35, Math.max(0, 驱动速度 - 18) * 0.035) + (是大喷 ? 0.40 : 0)) * 疯癫;
        this.步态相位 += dt * 步频;
        if (侧偏 < -0.25) {
          滞后LH = 0.00;
          滞后RH = 0.20;
          滞后LF = 0.42;
          滞后RF = 0.62;
        } else {
          滞后RH = 0.00;
          滞后LH = 0.20;
          滞后RF = 0.42;
          滞后LF = 0.62;
        }
        // 站姿比=0.20：四肢在 0.00/0.20/0.42/0.62 严格依次触地、绝不同时落地；[0.82..1.00] 四蹄全部离地高高飞跃！
        站姿比 = 0.20;
        摆高 = 0.48 * Math.min(1.18, 疾度);
        步幅 = (1.02 + Math.min(0.28, Math.max(0, 驱动速度 - 18) * 0.011)) * k;
        const gp = ((this.步态相位 % 1) + 1) % 1;
        // 0.00..0.68 支撑蹬地阶段重心稳实发力，0.68..1.00 蹬离地面后大幅跃起腾空（峰值抬升 +0.27k）
        const 跃相 = (gp - 0.68 + 1) % 1;
        const 腾空跃 = 跃相 < 0.36 ? Math.sin((跃相 / 0.36) * Math.PI) : 0;
        const 支撑弹 = Math.sin(gp * Math.PI * 2) * 0.032;
        奔跑起伏 = (支撑弹 + 腾空跃 * 0.27 * Math.min(1.18, 疾度)) * k;
        // 后蹬时前胸猛仰(-0.24)，跃空最高点略前俯(+0.18)舒展落地
        脊柱俯仰波 = -Math.cos((gp - 0.16) * Math.PI * 2) * (0.22 + (是大喷 ? 0.05 : 0));
      }
    }

    const 中地面Y = 获取局部地面高度(0, 0, 环境);
    const 原步相 = ((this.步态相位 % 1) + 1) % 1;
    // 站姿基准高度提高到 0.94k（昂首挺立的马匹身架，彻底告别蹲趴爬行）
    let 躯干Y = 中地面Y + 0.94 * k + 奔跑起伏 + 惯性态.垂压 * 0.14 * k - 重创.扁压 * 0.22 * k;
    let 躯干Z = 惯性态.纵拉 * 0.08 * k;
    let 躯干X = 惯性态.离心甩 * 0.08 * k;
    let 躯干俯仰 = 脊柱俯仰波 - 惯性态.纵拉 * 0.12;
    let 躯干偏航 = 侧偏 * 0.18;
    let 躯干侧倾 = -侧偏 * 0.28 - 惯性态.离心甩 * 0.12;
    let 上身弓度 = -脊柱俯仰波 * 0.65;
    let 上身偏航 = 0;
    let 上身侧倾 = 0;
    let 上身偏X = 0;
    let 颈代偿偏航 = 0;
    let 颈代偿俯仰 = 0;

    // 静息骨组已自然斜向上前，故此处的旋转角度均为相对扭转增量
    let 颈基X = 0.02;
    const 颈中X = -0.10;
    let 头俯仰X = -0.10;
    let 头偏航Y = 侧偏 * 0.34;
    let 头歪Z = -侧偏 * 0.16;
    let 张嘴度 = 0.04;
    let 鼻孔胀 = 1.0;
    let 耳朵角 = 0.15;
    let 眼闭量 = 0;
    let 眼瞪度 = 1.0;
    let 晕显 = false;

    const 是闲停 = !是攻击 && !是普攻 && !是急刹 && !是冲线 && !是打晕 && !是撞车 && !是死亡 && !是吟唱 && 驱动速度 <= 0.6;
    this.眨眼计时 -= dt;
    if (this.眨眼计时 <= 0) {
      this.眨眼余时 = 0.17;
      this.眨眼计时 = 是闲停 ? 1.4 + Math.cos(t * 3.1) * 0.4 : 2.8 + Math.sin(t * 2.1) * 0.6;
    }
    if (this.眨眼余时 > 0) {
      this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
      眼闭量 = Math.sin((this.眨眼余时 / 0.17) * Math.PI);
    }

    if (驱动速度 > 0.6 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是倒车 && !是攻击 && !是普攻 && !是起步 && !是死亡 && !是吟唱) {
      if (是漫步态) {
        // 漫步点头：左前腿(0.25)和右前腿(0.75)每次落地瞬间，马脖和马头有规律地微微向下点动再平稳回抬
        const 点头波 = Math.cos((原步相 - 0.25) * Math.PI * 4) * 0.095;
        颈基X += 0.04 + 点头波;
        头俯仰X += 点头波 * 0.45;
      } else if (是小跑态) {
        const 弹性相 = ((原步相 * 2) % 1 + 1) % 1;
        const 头点波 = Math.sin((弹性相 - 0.12) * Math.PI * 2) * 0.09;
        颈基X += 头点波;
        头俯仰X -= 头点波 * 0.65;
      } else if (是狂奔态) {
        // 袭步狂奔：马脖高昂并随大跨步有力前后抽甩平衡
        const 头冲波 = Math.sin(原步相 * Math.PI * 2 + 0.5) * 0.20;
        颈基X += -0.05 + 头冲波;
        头俯仰X -= 头冲波 * 0.72;
      }
    }

    _目标LF.set(0.30 * k, this.腕高, 0.46 * k);
    _目标RF.set(-0.30 * k, this.腕高, 0.46 * k);
    _目标LH.set(0.24 * k, this.踝高, -0.46 * k);
    _目标RH.set(-0.24 * k, this.踝高, -0.46 * k);
    let 腕L弯 = 0.04;
    let 腕R弯 = 0.04;
    let 踝L弯 = 0.46;
    let 踝R弯 = 0.46;
    let 左肩滑Z = 0;
    let 右肩滑Z = 0;
    let 左肩滑Y = 0;
    let 右肩滑Y = 0;

    const 当前支撑: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    let 允许踏地检出 = false;
    let 踏地强度基准 = 0.6;

    if (重创.激活) {
      躯干俯仰 = -0.35 * 重创.包络;
      躯干侧倾 = 重创.推向 * 0.48 * 重创.包络;
      上身侧倾 = -重创.推向 * 0.22 * 重创.包络;
      颈基X = -0.22;
      头俯仰X = -0.42;
      张嘴度 = 0.72;
      眼瞪度 = 1.4;
      耳朵角 = -0.75;
    } else if (是冲线) {
      const 欢呼晃 = Math.sin(t * 11);
      躯干Y = 中地面Y + 1.18 * k + Math.abs(Math.sin(t * 7.5)) * 0.14 * k;
      躯干Z = -0.18 * k;
      躯干俯仰 = -1.08 + Math.sin(t * 7.5) * 0.12;
      上身弓度 = -0.16;
      上身偏航 = Math.sin(t * 6.5) * 0.16;
      颈基X = -0.16 + 欢呼晃 * 0.14;
      头俯仰X = -0.22 + Math.sin(t * 14) * 0.16;
      头偏航Y = Math.sin(t * 6.5) * 0.35;
      张嘴度 = 0.65 + Math.abs(Math.sin(t * 14)) * 0.35;
      耳朵角 = 0.38;
      鼻孔胀 = 1.45;

      const 踩L = 获取局部地面高度(0.26 * k, -0.36 * k, 环境);
      const 踩R = 获取局部地面高度(-0.26 * k, -0.36 * k, 环境);
      _目标LH.set(0.26 * k, 踩L + this.踝高, -0.36 * k);
      _目标RH.set(-0.26 * k, 踩R + this.踝高, -0.36 * k);
      _目标LF.set(0.38 * k, 躯干Y + (0.68 + Math.sin(t * 13) * 0.26) * k, 0.74 * k);
      _目标RF.set(-0.38 * k, 躯干Y + (0.68 + Math.cos(t * 13) * 0.26) * k, 0.74 * k);
      腕L弯 = 0.75 + Math.sin(t * 15) * 0.4;
      腕R弯 = 0.75 + Math.cos(t * 15) * 0.4;
    } else if (是攻击) {
      const 蓄 = Math.min(1, 攻相01 / 0.25);
      const 出 = 攻相01 < 0.25 ? 0 : Math.sin(Math.min(1, (攻相01 - 0.25) / 0.55) * Math.PI);
      躯干偏航 = -攻向 * 0.42 * 出;
      躯干侧倾 = -攻向 * 0.36 * 出 + 攻向 * 0.14 * 蓄;
      上身偏航 = 攻向 * 0.26 * 出;
      躯干Y = 中地面Y + (0.90 + 出 * 0.14) * k;
      颈基X = 0.14;
      头偏航Y = 攻向 * (0.95 * 出 - 0.2 * 蓄);
      头俯仰X = -0.04 + 0.18 * 出;
      张嘴度 = 出 > 0.2 ? 0.92 : 0.28;
      耳朵角 = -0.95;
      鼻孔胀 = 1.5;

      const 踹X = 攻向 * (0.36 + 出 * 0.95) * k;
      const 踹Y = (0.35 + 出 * 0.72) * k;
      if (攻向 > 0) {
        _目标LH.set(踹X, 中地面Y + 踹Y, -0.52 * k);
        _目标LF.set(攻向 * (0.36 + 出 * 0.72) * k, 中地面Y + (0.28 + 出 * 0.52) * k, 0.56 * k);
        _目标RH.set(-0.26 * k, 获取局部地面高度(-0.26 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
        _目标RF.set(-0.30 * k, 获取局部地面高度(-0.30 * k, 0.46 * k, 环境) + this.腕高, 0.46 * k);
        踝L弯 = 0.15;
        腕L弯 = 0.45;
      } else {
        _目标RH.set(踹X, 中地面Y + 踹Y, -0.52 * k);
        _目标RF.set(攻向 * (0.36 + 出 * 0.72) * k, 中地面Y + (0.28 + 出 * 0.52) * k, 0.56 * k);
        _目标LH.set(0.26 * k, 获取局部地面高度(0.26 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
        _目标LF.set(0.30 * k, 获取局部地面高度(0.30 * k, 0.46 * k, 环境) + this.腕高, 0.46 * k);
        踝R弯 = 0.15;
        腕R弯 = 0.45;
      }
    } else if (是普攻) {
      // 向前直击：人立微蓄势 -> 双前臂并拢狠狠向前砸拳猛扑，马嘴大张猛咬前方
      const 蓄 = Math.min(1, 攻相01 / 0.26);
      const 出 = 攻相01 < 0.26 ? 0 : Math.sin(Math.min(1, (攻相01 - 0.26) / 0.56) * Math.PI);
      躯干Y = 中地面Y + (0.94 + 0.10 * 蓄 - 0.06 * 出) * k;
      躯干Z = (-0.18 * 蓄 + 0.42 * 出) * k;
      躯干俯仰 = -0.34 * 蓄 + 0.24 * 出;
      上身弓度 = -0.18 * 蓄 + 0.22 * 出;
      颈基X = -0.16 * 蓄 + 0.28 * 出;
      头俯仰X = -0.22 * 蓄 + 0.24 * 出;
      头偏航Y = 0;
      张嘴度 = 出 > 0.15 ? 0.96 : 0.24;
      耳朵角 = -0.92;
      鼻孔胀 = 1.6;
      左肩滑Z = 0.12 * 出 * k;
      右肩滑Z = 0.12 * 出 * k;

      const 踩LH = 获取局部地面高度(0.26 * k, (-0.48 - 0.16 * 蓄) * k, 环境);
      const 踩RH = 获取局部地面高度(-0.26 * k, (-0.48 - 0.16 * 蓄) * k, 环境);
      _目标LH.set(0.26 * k, 踩LH + this.踝高, (-0.48 - 0.16 * 蓄) * k);
      _目标RH.set(-0.26 * k, 踩RH + this.踝高, (-0.48 - 0.16 * 蓄) * k);
      _目标LF.set(0.24 * k, 中地面Y + (0.74 - 0.14 * 蓄 + 0.46 * 出) * k, (0.42 - 0.18 * 蓄 + 0.72 * 出) * k);
      _目标RF.set(-0.24 * k, 中地面Y + (0.74 - 0.14 * 蓄 + 0.46 * 出) * k, (0.42 - 0.18 * 蓄 + 0.72 * 出) * k);
      腕L弯 = 0.55 - 0.35 * 出;
      腕R弯 = 0.55 - 0.35 * 出;
    } else if (是死亡 && 亡态) {
      // 蓄势仰嘶踉跄 -> 重力侧倒贴平地面 -> 微幅反弹稳住，四肢随倾倒渐进摊开
      const 蓄 = 亡态.蓄;
      const d = 亡态.倒;
      const b = 亡态.弹;
      躯干Y = 中地面Y + (0.94 * (1 - d) + 0.38 * d + 0.10 * b + 0.14 * 蓄) * k;
      躯干Z = 0;
      躯干X = 0;
      躯干俯仰 = -0.32 * 蓄 + 0.14 * d;
      躯干偏航 = 0.08 * d;
      躯干侧倾 = -0.18 * 蓄 + 1.46 * d - 0.14 * b;
      上身弓度 = 0.06 * d;
      上身侧倾 = 0.08 * d;
      颈基X = 0.14 * (1 - d) - 0.18 * 蓄 + 0.36 * d;
      头俯仰X = -0.10 * (1 - d) + 0.22 * d;
      头偏航Y = -0.24 * d;
      头歪Z = -0.28 * d;
      张嘴度 = 0.04 + 0.48 * 蓄 + 0.42 * d;
      眼闭量 = Math.min(1.0, d * 1.18);
      耳朵角 = -0.92 * d;
      const 站LFy = 获取局部地面高度(0.30 * k, 0.46 * k, 环境) + this.腕高 + 0.22 * 蓄 * k;
      const 站RFy = 获取局部地面高度(-0.30 * k, 0.46 * k, 环境) + this.腕高 + 0.18 * 蓄 * k;
      const 站LHy = 获取局部地面高度(0.24 * k, -0.46 * k, 环境) + this.踝高;
      const 站RHy = 获取局部地面高度(-0.24 * k, -0.46 * k, 环境) + this.踝高;
      _目标LF.set((0.30 * (1 - d) + 0.72 * d) * k, 站LFy * (1 - d) + (中地面Y + 0.24 * k) * d, (0.46 * (1 - d) + 0.54 * d) * k);
      _目标RF.set((-0.30 * (1 - d) + 0.56 * d) * k, 站RFy * (1 - d) + (中地面Y + 0.15 * k) * d, (0.46 * (1 - d) + 0.42 * d) * k);
      _目标LH.set((0.24 * (1 - d) + 0.68 * d) * k, 站LHy * (1 - d) + (中地面Y + 0.24 * k) * d, (-0.46) * k);
      _目标RH.set((-0.24 * (1 - d) + 0.52 * d) * k, 站RHy * (1 - d) + (中地面Y + 0.15 * k) * d, (-0.46 * (1 - d) - 0.52 * d) * k);
      腕L弯 = 0.35 * 蓄 + 0.15 * d;
      腕R弯 = 0.35 * 蓄 + 0.15 * d;
      踝L弯 = 0.46 * (1 - d) + 0.15 * d;
      踝R弯 = 0.46 * (1 - d) + 0.15 * d;
    } else if (是吟唱) {
      // 召唤吟唱：半腾空直立扬脖嘶鸣，双手举起向天画圈召唤
      const 浮浪 = Math.sin(t * 2.8);
      躯干Y = 中地面Y + (1.16 + 浮浪 * 0.06) * k;
      躯干Z = -0.10 * k;
      躯干俯仰 = -0.82 + Math.sin(t * 2.2) * 0.05;
      上身弓度 = -0.24;
      颈基X = -0.22 + Math.sin(t * 2.4) * 0.06;
      头俯仰X = -0.36;
      头偏航Y = Math.sin(t * 1.8) * 0.16;
      张嘴度 = 0.28 + Math.abs(Math.sin(t * 4.5)) * 0.20;
      鼻孔胀 = 1.35;
      耳朵角 = 0.42;

      const 踩LH = 获取局部地面高度(0.28 * k, -0.38 * k, 环境);
      const 踩RH = 获取局部地面高度(-0.28 * k, -0.38 * k, 环境);
      _目标LH.set(0.28 * k, 踩LH + this.踝高 + 0.06 * k, -0.38 * k);
      _目标RH.set(-0.28 * k, 踩RH + this.踝高 + 0.06 * k, -0.38 * k);
      _目标LF.set((0.40 + Math.cos(t * 2.8) * 0.08) * k, 躯干Y + (0.76 + 浮浪 * 0.10) * k, 0.56 * k);
      _目标RF.set((-0.40 - Math.cos(t * 2.8) * 0.08) * k, 躯干Y + (0.76 - 浮浪 * 0.10) * k, 0.56 * k);
      腕L弯 = -0.25;
      腕R弯 = -0.25;
    } else if (是急刹) {
      躯干Y = 中地面Y + 0.68 * k;
      躯干俯仰 = -0.34;
      上身弓度 = 0.22;
      颈基X = -0.24;
      头俯仰X = -0.30;
      张嘴度 = 0.68;
      眼瞪度 = 1.42;
      耳朵角 = -0.82;
      鼻孔胀 = 1.6;

      _目标LF.set(0.34 * k, 获取局部地面高度(0.34 * k, 0.78 * k, 环境) + this.腕高, 0.78 * k);
      _目标RF.set(-0.34 * k, 获取局部地面高度(-0.34 * k, 0.78 * k, 环境) + this.腕高, 0.78 * k);
      _目标LH.set(0.28 * k, 获取局部地面高度(0.28 * k, -0.02 * k, 环境) + this.踝高, -0.02 * k);
      _目标RH.set(-0.28 * k, 获取局部地面高度(-0.28 * k, -0.02 * k, 环境) + this.踝高, -0.02 * k);
      腕L弯 = 0.35;
      腕R弯 = 0.35;
      踝L弯 = 0.92;
      踝R弯 = 0.92;
    } else if (是打晕) {
      晕显 = true;
      躯干Y = 中地面Y + 0.80 * k + Math.sin(t * 14) * 0.04 * k;
      躯干侧倾 = Math.sin(t * 5.2) * 0.26;
      上身侧倾 = -Math.sin(t * 5.2) * 0.18;
      颈基X = 0.42 + Math.sin(t * 4.2) * 0.22;
      头俯仰X = 0.25;
      头偏航Y = Math.sin(t * 6.0) * 0.55;
      头歪Z = Math.cos(t * 7.2) * 0.42;
      耳朵角 = -0.95;
      张嘴度 = 0.35;
      const 抖 = Math.sin(t * 28) * 0.06 * k;
      _目标LF.set(0.46 * k + 抖, 获取局部地面高度(0.46 * k, 0.48 * k, 环境) + this.腕高, 0.48 * k);
      _目标RF.set(-0.46 * k - 抖, 获取局部地面高度(-0.46 * k, 0.48 * k, 环境) + this.腕高, 0.48 * k);
      _目标LH.set(0.40 * k - 抖, 获取局部地面高度(0.40 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
      _目标RH.set(-0.40 * k + 抖, 获取局部地面高度(-0.40 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
    } else if (是撞车 || 是空中) {
      const 空摆 = t * (是撞车 ? 18 : 11);
      躯干Y = 中地面Y + (是撞车 ? 1.08 : 0.98) * k;
      躯干俯仰 = 是撞车 ? -0.35 : Math.sin(t * 4.2) * 0.08;
      躯干侧倾 = 是撞车 ? Math.sin(t * 14) * 0.42 : -侧偏 * 0.22;
      上身偏航 = Math.sin(空摆) * 0.18;
      颈基X = 是撞车 ? -0.22 : 0.32;
      头俯仰X = 是撞车 ? -0.35 : -0.10;
      张嘴度 = 是撞车 ? 0.85 : 0.28;
      眼瞪度 = 是撞车 ? 1.45 : 1.15;
      耳朵角 = 是撞车 ? -0.9 : 0.1;

      _目标LF.set(0.32 * k, 躯干Y - 0.58 * k + Math.sin(空摆) * 0.28 * k, 0.46 * k + Math.cos(空摆) * 0.42 * k);
      _目标RF.set(-0.32 * k, 躯干Y - 0.58 * k + Math.sin(空摆 + 0.9) * 0.28 * k, 0.46 * k + Math.cos(空摆 + 0.9) * 0.42 * k);
      _目标LH.set(0.26 * k, 躯干Y - 0.60 * k + Math.sin(空摆 + 3.1) * 0.28 * k, -0.46 * k + Math.cos(空摆 + 3.1) * 0.42 * k);
      _目标RH.set(-0.26 * k, 躯干Y - 0.60 * k + Math.sin(空摆 + 4.0) * 0.28 * k, -0.46 * k + Math.cos(空摆 + 4.0) * 0.42 * k);
      腕L弯 = 0.95 * Math.max(0, Math.sin(空摆));
      腕R弯 = 0.95 * Math.max(0, Math.sin(空摆 + 0.9));
    } else if (是嘲讽) {
      // 嘲讽：右前蹄挑衅刨地扬尘、仰鼻喷气
      const 刨 = (t * 2.2) % 1;
      const 抬 = Math.sin(刨 * Math.PI);
      躯干Y = 中地面Y + 0.88 * k + Math.sin(t * 24) * 0.018 * k;
      上身偏航 = 抬 * 0.14;
      上身侧倾 = -抬 * 0.08;
      右肩滑Z = (0.5 - 刨) * 0.06 * k;
      颈基X = -0.05 + Math.sin(t * 7.5) * 0.14;
      头俯仰X = -0.10 - Math.sin(t * 7.5) * 0.14;
      张嘴度 = 0.22 + Math.max(0, Math.sin(t * 11)) * 0.25;
      鼻孔胀 = 1.45;
      耳朵角 = -0.35;

      const 刨地Y = 获取局部地面高度(-0.30 * k, 0.48 * k, 环境);
      _目标LF.set(0.30 * k, 获取局部地面高度(0.30 * k, 0.46 * k, 环境) + this.腕高, 0.46 * k);
      _目标RF.set(-0.30 * k, 刨地Y + this.腕高 + 抬 * 0.30 * k, (0.48 + (0.5 - 刨) * 0.36) * k);
      _目标LH.set(0.24 * k, 获取局部地面高度(0.24 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
      _目标RH.set(-0.24 * k, 获取局部地面高度(-0.24 * k, -0.46 * k, 环境) + this.踝高, -0.46 * k);
      腕R弯 = 1.15 * 抬;

      if (this.上帧刨地相 < 0.78 && 刨 >= 0.78 && !是空中) {
        this.触发踏地冲击(1, _目标RF, 刨地Y, 0.72, k);
      }
      this.上帧刨地相 = 刨;
    } else if (是笑话) {
      // 笑话：仰脖狂笑嘶鸣、下巴疯甩开合、身子前后乱晃
      const 笑震 = Math.sin(t * 16);
      躯干Y = 中地面Y + 0.90 * k + Math.abs(笑震) * 0.04 * k;
      躯干俯仰 = -0.14 + Math.sin(t * 7.5) * 0.08;
      上身偏航 = Math.sin(t * 6.0) * 0.18;
      颈基X = -0.18 + 笑震 * 0.10;
      头俯仰X = -0.24 + Math.cos(t * 14) * 0.14;
      头偏航Y = Math.sin(t * 6.0) * 0.35;
      张嘴度 = 0.42 + Math.abs(Math.sin(t * 19)) * 0.56;
      耳朵角 = 0.25;
      const 踩LH = 获取局部地面高度(0.24 * k, -0.46 * k, 环境);
      const 踩RH = 获取局部地面高度(-0.24 * k, -0.46 * k, 环境);
      const 踩RF = 获取局部地面高度(-0.30 * k, 0.46 * k, 环境);
      _目标LF.set(0.32 * k, 获取局部地面高度(0.32 * k, 0.46 * k, 环境) + this.腕高 + Math.max(0, 笑震) * 0.24 * k, 0.50 * k);
      _目标RF.set(-0.30 * k, 踩RF + this.腕高, 0.46 * k);
      _目标LH.set(0.24 * k, 踩LH + this.踝高, -0.46 * k);
      _目标RH.set(-0.24 * k, 踩RH + this.踝高, -0.46 * k);
      腕L弯 = Math.max(0, 笑震) * 0.9;
    } else if (是跳舞) {
      // 跳舞：盛装舞步四蹄踩点高低轮流颠跳，扭腰摆头
      const 拍 = t * 7.2;
      const 对角A = Math.max(0, Math.sin(拍));
      const 对角B = Math.max(0, -Math.sin(拍));
      躯干Y = 中地面Y + 0.92 * k + Math.abs(Math.sin(拍)) * 0.09 * k;
      躯干侧倾 = Math.sin(拍 * 0.5) * 0.14;
      上身偏航 = Math.sin(拍) * 0.16;
      颈基X = Math.sin(拍 * 2) * 0.12;
      头偏航Y = Math.sin(拍 * 0.5) * 0.32;
      耳朵角 = Math.sin(拍) * 0.35;
      张嘴度 = 0.14 + 对角A * 0.12;
      _目标LF.set(0.30 * k, 获取局部地面高度(0.30 * k, 0.46 * k, 环境) + this.腕高 + 对角A * 0.34 * k, (0.46 + 对角A * 0.12) * k);
      _目标RF.set(-0.30 * k, 获取局部地面高度(-0.30 * k, 0.46 * k, 环境) + this.腕高 + 对角B * 0.34 * k, (0.46 + 对角B * 0.12) * k);
      _目标LH.set(0.24 * k, 获取局部地面高度(0.24 * k, -0.46 * k, 环境) + this.踝高 + 对角B * 0.22 * k, -0.46 * k);
      _目标RH.set(-0.24 * k, 获取局部地面高度(-0.24 * k, -0.46 * k, 环境) + this.踝高 + 对角A * 0.22 * k, -0.46 * k);
      腕L弯 = 对角A * 0.95;
      腕R弯 = 对角B * 0.95;
    } else if (驱动速度 <= 0.6) {
      const 歇相 = Math.max(0, Math.sin(t * 0.8));
      const 地面LH = 获取局部地面高度(0.24 * k, -0.46 * k, 环境);
      const 地面RH = 获取局部地面高度(-0.24 * k, -0.46 * k, 环境);
      const 地面LF = 获取局部地面高度(0.30 * k, 0.46 * k, 环境);
      const 地面RF = 获取局部地面高度(-0.30 * k, 0.46 * k, 环境);
      _目标LF.set(0.30 * k, 地面LF + this.腕高, 0.46 * k);
      _目标RF.set(-0.30 * k, 地面RF + this.腕高, 0.46 * k);
      _目标LH.set(0.24 * k, 地面LH + this.踝高, -0.46 * k);
      _目标RH.set(-0.24 * k, 地面RH + this.踝高 + 歇相 * 0.05 * k, (-0.46 + 歇相 * 0.08) * k);
      踝R弯 = 0.46 + 歇相 * 0.45;
      躯干侧倾 += 歇相 * 0.055;
      上身侧倾 -= 歇相 * 0.04;
      颈基X = 0.14 + Math.sin(t * 1.4) * 0.12;
      头偏航Y = Math.sin(t * 1.1) * 0.45;
      头俯仰X = -0.10 + Math.sin(t * 2.2) * 0.08;
      耳朵角 = Math.sin(t * 3.8) * 0.25;
      张嘴度 = 0.04 + Math.max(0, Math.sin(t * 2.5)) * 0.08;
    } else {
      // 重要修正：用 步态相位 - 滞后X 计算四肢（同频错开落地、两手两腿前后左右都舒展岔开，绝非顺拐！）
      const 弯向 = 侧偏;
      const LF = this.计算马步肢端轨迹(this.步态相位 - 滞后LF, 站姿比, 摆高, 步幅, 0.35 * k, 0.48 * k, (0.065 + 弯向 * 0.10) * k, true, k, _目标LF, 环境, 是狂奔态);
      const RF = this.计算马步肢端轨迹(this.步态相位 - 滞后RF, 站姿比, 摆高, 步幅, -0.35 * k, 0.48 * k, (-0.065 + 弯向 * 0.10) * k, true, k, _目标RF, 环境, 是狂奔态);
      const LH = this.计算马步肢端轨迹(this.步态相位 - 滞后LH, 站姿比, 摆高 * 0.94, 步幅 * 1.04, 0.28 * k, -0.46 * k, (0.060 - 弯向 * 0.10) * k, false, k, _目标LH, 环境, 是狂奔态);
      const RH = this.计算马步肢端轨迹(this.步态相位 - 滞后RH, 站姿比, 摆高 * 0.94, 步幅 * 1.04, -0.28 * k, -0.46 * k, (-0.060 - 弯向 * 0.10) * k, false, k, _目标RH, 环境, 是狂奔态);
      腕L弯 = LF.腕踝弯;
      腕R弯 = RF.腕踝弯;
      踝L弯 = LH.腕踝弯;
      踝R弯 = RH.腕踝弯;

      当前支撑[0] = LF.是支撑;
      当前支撑[1] = RF.是支撑;
      当前支撑[2] = LH.是支撑;
      当前支撑[3] = RH.是支撑;
      允许踏地检出 = !是空中;

      踏地强度基准 = 是狂奔态 ? (是大喷 ? 1.35 : 1.10) : 是小跑态 ? 0.82 : 是倒车 ? 0.48 : 0.36;

      // 人身与马身生物力学对抗扭转
      const 步态权重 = Math.min(1, (驱动速度 - 0.6) / 6.5);
      const 前肢左右差 = LF.肢前位 - RF.肢前位;
      const 后肢左右差 = LH.肢前位 - RH.肢前位;
      const 前肢压差 = LF.支撑压 - RF.支撑压;
      const 后肢压差 = LH.支撑压 - RH.支撑压;

      const 扭幅 = 是小跑态 ? 0.18 : 是狂奔态 ? 0.13 : 0.095;
      const 滚幅 = 是小跑态 ? 0.13 : 是狂奔态 ? 0.10 : 0.050;
      const 骨盆扭转Y = -后肢左右差 * 扭幅 * 步态权重;
      const 骨盆滚转Z = 后肢压差 * 滚幅 * 步态权重;
      躯干偏航 += 骨盆扭转Y;
      躯干侧倾 += 骨盆滚转Z;
      躯干X += (RH.支撑压 - LF.支撑压 * 0.2 - LH.支撑压) * (是狂奔态 ? 0.032 : 是漫步态 ? 0.018 : 0.035) * k * 步态权重;

      const 目标胸偏航 = -前肢左右差 * (是小跑态 ? 0.20 : 是狂奔态 ? 0.14 : 0.105) * 步态权重;
      const 目标胸滚转 = 前肢压差 * (是小跑态 ? 0.12 : 0.085) * 步态权重;
      上身偏航 = 目标胸偏航 - 骨盆扭转Y;
      上身侧倾 = 目标胸滚转 - 骨盆滚转Z;
      上身偏X = (RF.支撑压 - LF.支撑压) * 0.024 * k * 步态权重 - 骨盆扭转Y * 0.04 * k;

      if (是狂奔态) {
        const 疾伸波 = Math.cos((原步相 - 0.18) * Math.PI * 2);
        上身弓度 = 疾伸波 * 0.24 - 脊柱俯仰波 * 0.50;
      } else {
        上身弓度 += (后肢压差 - 前肢压差) * 0.055;
      }

      const 肩滑幅度 = 是狂奔态 ? 0.105 : 是小跑态 ? 0.085 : 0.062;
      左肩滑Z = LF.肢前位 * 肩滑幅度 * k * 步态权重;
      右肩滑Z = RF.肢前位 * 肩滑幅度 * k * 步态权重;
      左肩滑Y = LF.支撑压 * 0.045 * k * 步态权重;
      右肩滑Y = RF.支撑压 * 0.045 * k * 步态权重;

      const 滞后胸航 = this.颈部滞后弹簧.更新(目标胸偏航, dt, 165, 15, 0.8);
      颈代偿偏航 = -目标胸偏航 * 0.62 - 滞后胸航 * 0.28;
      if (是狂奔态) {
        颈代偿俯仰 = Math.sin((原步相 - 0.20) * Math.PI * 2) * 0.18;
      }

      if (允许踏地检出) {
        const 目标组 = [_目标LF, _目标RF, _目标LH, _目标RH];
        const 地面组 = [LF.地面Y, RF.地面Y, LH.地面Y, RH.地面Y];
        for (let ci = 0; ci < 4; ci++) {
          if (!this.上帧支撑[ci] && 当前支撑[ci]) {
            const 肢权重 = ci >= 2 ? 1.15 : 0.94;
            this.触发踏地冲击(ci, 目标组[ci], 地面组[ci], 踏地强度基准 * 肢权重, k);
          }
        }
      }

      if (是倒车) {
        const 倒向 = 侧偏 >= 0 ? 1 : -1;
        头偏航Y = 倒向 * 2.45;
        颈基X = -0.04;
        头俯仰X = -0.08;
        眼瞪度 = 1.25;
        耳朵角 = -0.45;
        张嘴度 = 0.22;
      } else if (加速中) {
        颈基X = 0.18;
        头俯仰X = -0.16;
        耳朵角 = -0.88;
        张嘴度 = 是大喷 ? 0.84 + Math.sin(t * 22) * 0.12 : 0.42;
        鼻孔胀 = 是大喷 ? 1.55 : 1.3;
        眼瞪度 = 是大喷 ? 1.32 : 1.15;
      }
    }

    if (this.上帧空中 && !是空中 && !是冲线 && !是打晕 && !是撞车 && !是死亡 && !是吟唱) {
      this.触发踏地冲击(0, _目标LF, 获取局部地面高度(_目标LF.x, _目标LF.z, 环境), 1.25, k);
      this.触发踏地冲击(2, _目标LH, 获取局部地面高度(_目标LH.x, _目标LH.z, 环境), 1.35, k);
    }
    this.上帧空中 = 是空中;
    for (let ci = 0; ci < 4; ci++) {
      this.上帧支撑[ci] = 允许踏地检出 ? 当前支撑[ci] : false;
      this.触地余震[ci] = Math.max(0, this.触地余震[ci] - dt);
    }
    this.最近全震 = Math.max(0, this.最近全震 - dt * 5.2);

    const 震Y = 是死亡 || 是吟唱 ? 0 : this.震动弹簧Y.更新(0, dt, 240, 19, 0.35);
    const 震扭 = 是死亡 || 是吟唱 ? 0 : this.震动弹簧扭.更新(0, dt, 210, 17, 1.2);
    const 颌颤 = 是死亡 || 是吟唱 ? 0 : this.下颌震颤.更新(0, dt, 290, 15, 1.2);
    const 颤波 = !是死亡 && !是吟唱 && this.最近全震 > 0.02 ? Math.sin(t * 98) * this.最近全震 * 0.016 : 0;

    躯干Y += 震Y * 0.9 + 颤波 * 0.45 * k;
    躯干侧倾 += 震扭 * 0.09;
    上身侧倾 -= 震扭 * 0.05;
    上身弓度 -= 震Y * 0.45;
    张嘴度 = Math.max(0.02, 张嘴度 + 颌颤 * 0.085);

    const 腕L震 = this.触地余震[0] > 0 ? Math.sin((1 - this.触地余震[0] / 0.20) * Math.PI) * 0.24 * this.触地力度[0] : 0;
    const 腕R震 = this.触地余震[1] > 0 ? Math.sin((1 - this.触地余震[1] / 0.20) * Math.PI) * 0.24 * this.触地力度[1] : 0;
    const 踝L震 = this.触地余震[2] > 0 ? Math.sin((1 - this.触地余震[2] / 0.20) * Math.PI) * 0.26 * this.触地力度[2] : 0;
    const 踝R震 = this.触地余震[3] > 0 ? Math.sin((1 - this.触地余震[3] / 0.20) * Math.PI) * 0.26 * this.触地力度[3] : 0;
    腕L弯 -= 腕L震;
    腕R弯 -= 腕R震;
    踝L弯 += 踝L震;
    踝R弯 += 踝R震;
    左肩滑Y -= 腕L震 * 0.10 * k;
    右肩滑Y -= 腕R震 * 0.10 * k;

    // 骨骼链驱动（骨盆 -> 腰腹平分扭转 -> 胸廓 -> 下颈 -> 上颈 -> 马头，彻底无缝连续！）
    this.骨盆骨.position.set(躯干X + 颤波 * 0.35 * k, 躯干Y, 躯干Z);
    this.骨盆骨.rotation.set(躯干俯仰, 躯干偏航, 躯干侧倾);
    const 压弹Y = 是死亡 ? 1 : Math.max(0.90, Math.min(1.10, 1 + 惯性态.垂压 * 0.05 - 重创.扁压 * 0.10 + 震Y * 0.16));
    const 胀XZ = 1 / Math.sqrt(压弹Y);
    this.骨盆骨.scale.set(胀XZ, 压弹Y, 胀XZ * (是死亡 ? 1 : 1 + Math.max(0, 惯性态.纵拉) * 0.05));

    this.腰腹骨.position.set(上身偏X * 0.5, 0.01 * k, 0.02 * k);
    this.腰腹骨.rotation.set(上身弓度 * 0.45, 上身偏航 * 0.45, 上身侧倾 * 0.45);
    this.胸廓骨.position.set(上身偏X * 0.5, 0.01 * k, 0.10 * k);
    this.胸廓骨.rotation.set(上身弓度 * 0.55, 上身偏航 * 0.55, 上身侧倾 * 0.55);

    this.左臂.肩骨.position.set(this.左臂.肩锚.x, this.左臂.肩锚.y + 左肩滑Y, this.左臂.肩锚.z + 左肩滑Z);
    this.右臂.肩骨.position.set(this.右臂.肩锚.x, this.右臂.肩锚.y + 右肩滑Y, this.右臂.肩锚.z + 右肩滑Z);

    this.下颈骨.rotation.set(颈基X + 颈代偿俯仰 + 颤波 * 1.4, 头偏航Y * 0.42 + 颈代偿偏航 * 0.65, 头歪Z * 0.4 - 震扭 * 0.04);
    this.上颈骨.rotation.set(颈中X - 颈代偿俯仰 * 0.4, 头偏航Y * 0.22 + 颈代偿偏航 * 0.20, 0);
    this.马头骨.rotation.set(头俯仰X - 震Y * 0.35, 头偏航Y * 0.36 + 颈代偿偏航 * 0.35, 头歪Z * 0.6);
    this.马下颌枢.rotation.x = 张嘴度;

    this.左鼻孔.scale.set(0.65 * 鼻孔胀, 1.05 * 鼻孔胀, 1.2);
    this.右鼻孔.scale.set(0.65 * 鼻孔胀, 1.05 * 鼻孔胀, 1.2);

    const 耳震 = 颤波 * 3.2 - 震Y * 0.8;
    this.左耳枢.rotation.set(耳朵角 + 耳震, 0.12, -0.22 - 震扭 * 0.06);
    this.右耳枢.rotation.set(耳朵角 + 耳震, -0.12, 0.22 + 震扭 * 0.06);
    const 亡静 = 亡态 ? 1 - 亡态.倒 : 1;
    this.额鬃枢.rotation.x = Math.min(0.6, 驱动速度 * 0.015) + Math.sin(t * 14) * 0.16 * 亡静 + Math.abs(震Y) * 1.4;

    for (let mi = 0; mi < this.颈鬃组.length; mi++) {
      const 风掀 = Math.min(0.45, 驱动速度 * 0.012);
      this.颈鬃组[mi].rotation.set(
        -风掀 + Math.sin(t * 13 - mi * 0.7) * 0.18 * 亡静 + 颤波 * 3.8,
        0,
        Math.cos(t * 11 - mi * 0.8) * 0.24 * 亡静 + 震扭 * 0.14
      );
    }

    // 三段式马尾动画：漫步时自然垂落轻轻左右摆动；小跑时随节拍弹性扬起晃动；狂奔时向后扬起飞舞
    if (是狂奔态 && !是急刹 && !是打晕 && !是撞车 && !是冲线) {
      this.尾根枢.rotation.set(0.76 + Math.sin(原步相 * Math.PI * 2) * 0.18 - 震Y * 0.7, -侧偏 * 0.22, Math.sin(原步相 * Math.PI * 2) * 0.10 + 震扭 * 0.10);
      this.尾中枢.rotation.set(0.45 + Math.sin(t * 16) * 0.16, 0, Math.sin(原步相 * Math.PI * 2 - 0.8) * 0.14);
      this.尾梢枢.rotation.set(0.32 + Math.cos(t * 18) * 0.22, 0, Math.sin(t * 15) * 0.18);
    } else if (是小跑态 && !是急刹 && !是打晕 && !是撞车 && !是冲线) {
      const 弹波 = Math.sin(原步相 * Math.PI * 4);
      this.尾根枢.rotation.set(0.42 + 弹波 * 0.14 - 震Y * 0.8, Math.sin(原步相 * Math.PI * 2) * 0.12 - 侧偏 * 0.25, 震扭 * 0.10);
      this.尾中枢.rotation.set(0.24 - 弹波 * 0.12, 0, Math.sin(原步相 * Math.PI * 2 - 0.7) * 0.14);
      this.尾梢枢.rotation.set(0.16 + Math.cos(原步相 * Math.PI * 4) * 0.16, 0, Math.sin(原步相 * Math.PI * 2 - 1.4) * 0.18);
    } else if (是急刹) {
      this.尾根枢.rotation.set(0.12, 0, Math.sin(t * 16) * 0.12);
      this.尾中枢.rotation.set(0.10, 0, Math.sin(t * 16 - 0.7) * 0.16);
      this.尾梢枢.rotation.set(0.08, 0, Math.sin(t * 16 - 1.4) * 0.20);
    } else if (是撞车 || 是空中) {
      this.尾根枢.rotation.set(0.85 + Math.sin(t * 18) * 0.28, Math.cos(t * 14) * 0.35, 0);
      this.尾中枢.rotation.set(0.35, 0, Math.sin(t * 19) * 0.35);
      this.尾梢枢.rotation.set(0.25, 0, Math.cos(t * 21) * 0.40);
    } else {
      // 闲停 / 漫步 / 起步 / 倒车 / 死亡：自然垂落，死亡时随倒地逐渐垂停
      const 亡静止 = 亡态 ? 1 - 亡态.倒 : 1;
      const 慢摇角 = 是漫步态 ? 原步相 * Math.PI * 2 : t * 2.1;
      const 摇幅 = (是漫步态 ? 0.15 : 0.11) * 亡静止;
      this.尾根枢.rotation.set(0.04 + Math.sin(慢摇角 * 2) * 0.03 * 亡静止 - 震Y * 0.4, Math.sin(慢摇角) * 摇幅, Math.sin(慢摇角) * (摇幅 * 0.45));
      this.尾中枢.rotation.set(-0.08, 0, Math.sin(慢摇角 - 0.8) * (摇幅 * 0.9));
      this.尾梢枢.rotation.set(-0.06, 0, Math.sin(慢摇角 - 1.6) * (摇幅 * 1.1));
    }

    const 眼盖角 = -0.85 + 眼闭量 * 1.15;
    this.左眼盖.rotation.x = 眼盖角;
    this.右眼盖.rotation.x = 眼盖角;
    this.左瞳.scale.set(1.25 / 眼瞪度, 0.68 / 眼瞪度, 0.55);
    this.右瞳.scale.set(1.25 / 眼瞪度, 0.68 / 眼瞪度, 0.55);
    this.左晕圈.visible = 晕显;
    this.右晕圈.visible = 晕显;
    if (晕显) {
      this.左晕圈.rotation.z = t * 14;
      this.右晕圈.rotation.z = -t * 14;
    }

    this.总枢.updateMatrixWorld(true);

    this.解算人肢两段IK(this.左臂.肩骨, this.左臂.肘骨, this.上臂长, this.前臂长, _目标LF, _肘极向);
    this.解算人肢两段IK(this.右臂.肩骨, this.右臂.肘骨, this.上臂长, this.前臂长, _目标RF, _肘极向);
    this.解算人肢两段IK(this.左腿.髋骨, this.左腿.膝骨, this.大腿长, this.小腿长, _目标LH, _膝极向);
    this.解算人肢两段IK(this.右腿.髋骨, this.右腿.膝骨, this.大腿长, this.小腿长, _目标RH, _膝极向);

    const 稳水平腕 = (腕枢: THREE.Object3D, 弯: number) => {
      腕枢.parent!.getWorldQuaternion(_四元数A);
      this.总枢.getWorldQuaternion(_四元数B);
      _四元数A.premultiply(_四元数B.invert());
      腕枢.quaternion.copy(_四元数A.invert());
      腕枢.rotateX(弯);
    };
    稳水平腕(this.左臂.腕骨, 腕L弯);
    稳水平腕(this.右臂.腕骨, 腕R弯);
    稳水平腕(this.左腿.踝骨, 踝L弯);
    稳水平腕(this.右腿.踝骨, 踝R弯);

    this.模型组.updateWorldMatrix(true, false);
    this.总枢.getWorldQuaternion(_临时模型四元数);
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数).normalize();
    for (let i = 0; i < this.踏地冲击池.length; i++) {
      const s = this.踏地冲击池[i];
      if (s.存活 < s.寿命) {
        s.存活 += dt;
        const p = s.存活 / s.寿命;
        if (p >= 1) {
          s.组.visible = false;
        } else {
          s.组.visible = true;
          this.模型组.worldToLocal(_震波局部.copy(s.世界坐标));
          s.组.position.copy(_震波局部);
          const 扩倍 = 0.55 + p * (1.75 + s.强度 * 0.75);
          s.外环.scale.setScalar(Math.max(0.01, 扩倍));
          s.内环.scale.setScalar(Math.max(0.01, 0.35 + p * (1.25 + s.强度 * 0.45)));
          const 淡 = Math.pow(1 - p, 1.45);
          s.环材.opacity = Math.min(0.85, (0.52 + s.强度 * 0.25) * 淡);
          s.屑材.opacity = Math.min(0.9, 0.85 * (1 - p * p));
          const 块缩 = Math.max(0.001, (0.75 + s.强度 * 0.35) * (1 - p * 0.88));
          const 重力 = 9.5 * k;
          for (let j = 0; j < s.碎屑.length; j++) {
            const 块 = s.碎屑[j];
            const st = s.存活;
            块.网格.position.set(
              块.偏X + 块.初速.x * st,
              Math.max(0, 块.初速.y * st - 0.5 * 重力 * st * st),
              块.偏Z + 块.初速.z * st
            );
            块.网格.rotation.set(st * 12, st * 9, st * 7);
            块.网格.scale.setScalar(块缩);
          }
        }
      } else {
        s.组.visible = false;
      }
    }

    for (let i = 0; i < this.残影队列.length; i++) {
      const g = this.残影队列[i];
      if (g.存活时间 < g.寿命) {
        g.存活时间 += dt;
        const p = g.存活时间 / g.寿命;
        if (p >= 1) g.mesh.visible = false;
        else {
          g.mesh.visible = true;
          this.模型组.worldToLocal(_临时向量.copy(g.世界坐标).addScaledVector(g.后移方向, p * 1.55));
          g.mesh.position.copy(_临时向量);
          g.mesh.quaternion.copy(g.世界四元数);
          g.mesh.scale.setScalar(1 - p * 0.18);
          g.材质.opacity = g.初始透明度 * Math.pow(1 - p, 1.5);
        }
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线) {
      this.残影计时 += dt;
      const gap = 是大喷 ? 0.032 : 0.048;
      if (this.残影计时 >= gap) {
        this.残影计时 = 0;
        const 槽 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
        this.总枢.getWorldPosition(槽.世界坐标);
        槽.世界坐标.addScaledVector(_临时向量2, 0.20);
        this.总枢.getWorldQuaternion(槽.世界四元数);
        槽.后移方向.copy(_临时向量2);
        槽.材质.color.setHex(是冲线 ? 0xfacc15 : 是大喷 ? 0xef4444 : 0xf59e0b);
        槽.初始透明度 = 是大喷 ? 0.36 : 0.28;
        槽.存活时间 = 0;
        槽.寿命 = 0.22;
      }
    }

    this.模型组.updateMatrixWorld(true);
    for (let ci = 0; ci < this.漂移触点组.length; ci++) {
      const tp = this.漂移触点组[ci];
      tp.挂点.getWorldPosition(tp.世界坐标);
      if (是空中 || 是撞车 || 是死亡 || 是吟唱) tp.贴地 = false;
      else if (是冲线) tp.贴地 = ci >= 2;
      else if (是攻击) tp.贴地 = 攻向 > 0 ? ci % 2 === 1 : ci % 2 === 0;
      else if (是嘲讽) tp.贴地 = ci !== 1;
      else if (是笑话) tp.贴地 = ci !== 0;
      else if (允许踏地检出) tp.贴地 = 当前支撑[ci];
      else tp.贴地 = true;
    }
  }
}
