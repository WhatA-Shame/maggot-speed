import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  _临时向量,
  _临时向量2,
  _临时向量3,
  _临时逆四元数,
  _临时模型四元数,
  _临时矩阵A,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

const _ikV1 = new THREE.Vector3();
const _ikV2 = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikUp = new THREE.Vector3();
const _ikY = new THREE.Vector3();
const _ikZ = new THREE.Vector3();
const _ikX = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
const _atkP0 = new THREE.Vector3();
const _atkP1 = new THREE.Vector3();
const _atkP2 = new THREE.Vector3();
const _atkQ0 = new THREE.Quaternion();
const _atkQ1 = new THREE.Quaternion();
const _atkE = new THREE.Euler(0, 0, 0, 'XYZ');
const _atkScale = new THREE.Vector3();
const _dribMatInv = new THREE.Matrix4();
const _dribQ = new THREE.Quaternion();
const _dribV1 = new THREE.Vector3();
const _dribV2 = new THREE.Vector3();
const _dribV3 = new THREE.Vector3();
const _dribV4 = new THREE.Vector3();

function _atkVPosBlend(a: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) {
  out.lerpVectors(a, b, Math.max(0, Math.min(1, t)));
}

function 解算骨臂IK(
  肩: THREE.Group,
  肘: THREE.Group,
  目标: THREE.Vector3,
  极向: THREE.Vector3,
  l1 = 0.52,
  l2 = 0.48
) {
  _ikV2.subVectors(目标, 肩.position);
  let d = _ikV2.length();
  if (d < 0.04) {
    _ikV2.set(0, -1, 0);
    d = 0.04;
  } else {
    _ikV2.multiplyScalar(1 / d);
  }
  const dClamped = Math.min(l1 + l2 - 0.015, Math.max(0.14, d));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dClamped * dClamped - l2 * l2) / (2 * l1 * dClamped)));
  const cosB = Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - dClamped * dClamped) / (2 * l1 * l2)));
  const alpha = Math.acos(cosA);
  const beta = Math.acos(cosB);

  _ikUp.copy(极向).addScaledVector(_ikV2, -极向.dot(_ikV2));
  if (_ikUp.lengthSq() < 1e-5) {
    _ikUp.set(0, 0, -1).addScaledVector(_ikV2, -_ikV2.z * -1);
    if (_ikUp.lengthSq() < 1e-5) _ikUp.set(1, 0, 0);
  }
  _ikUp.normalize();

  const sinA = Math.sin(alpha);
  const cosAl = Math.cos(alpha);
  // upperDir = u * cosA + p * sinA; shoulder -Y points along upperDir
  _ikY.set(0, 0, 0).addScaledVector(_ikV2, -cosAl).addScaledVector(_ikUp, -sinA).normalize();
  // bendTarget = u * sinA - p * cosA; elbow rotation.x < 0 bends -Y toward +Z
  _ikZ.set(0, 0, 0).addScaledVector(_ikV2, sinA).addScaledVector(_ikUp, -cosAl).normalize();
  _ikX.crossVectors(_ikY, _ikZ).normalize();
  _ikZ.crossVectors(_ikX, _ikY).normalize();

  _ikMat.makeBasis(_ikX, _ikY, _ikZ);
  肩.quaternion.setFromRotationMatrix(_ikMat);
  肘.rotation.set(-(Math.PI - beta), 0, 0);
}

let 缓存骨纹纹理: THREE.CanvasTexture | null = null;
function 获取骨纹纹理(): THREE.CanvasTexture {
  if (缓存骨纹纹理) return 缓存骨纹纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f5efe0');
  grad.addColorStop(0.5, '#ebe1cb');
  grad.addColorStop(1, '#d7cbb0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(115, 95, 68, 0.14)';
  for (let i = 0; i < 42; i++) {
    const x = ((Math.sin(i * 17.3) * 0.5 + 0.5) * 256) | 0;
    const h = 18 + (i % 5) * 14;
    const y = ((Math.cos(i * 29.1) * 0.5 + 0.5) * (256 - h)) | 0;
    ctx.fillRect(x, y, 1.5, h);
  }
  ctx.strokeStyle = 'rgba(85, 68, 48, 0.22)';
  ctx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    const sx = 28 + c * 38;
    const sy = 36 + (c % 3) * 58;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (c % 2 === 0 ? 12 : -10), sy + 24);
    ctx.lineTo(sx + (c % 2 === 0 ? 4 : -16), sy + 46);
    ctx.stroke();
  }
  缓存骨纹纹理 = new THREE.CanvasTexture(canvas);
  缓存骨纹纹理.wrapS = THREE.RepeatWrapping;
  缓存骨纹纹理.wrapT = THREE.RepeatWrapping;
  缓存骨纹纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存骨纹纹理;
}

export class 暴走骷髅模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 上身枢: THREE.Group = new THREE.Group();
  private 头部: THREE.Group = new THREE.Group();
  private 下颌枢: THREE.Group = new THREE.Group();
  private 左眼火: THREE.Mesh | null = null;
  private 右眼火: THREE.Mesh | null = null;
  private 头带尾左: THREE.Mesh | null = null;
  private 头带尾右: THREE.Mesh | null = null;

  private 肩左: THREE.Group = new THREE.Group();
  private 肩右: THREE.Group = new THREE.Group();
  private 肘左: THREE.Group = new THREE.Group();
  private 肘右: THREE.Group = new THREE.Group();
  private 拳头左: THREE.Group | null = null;
  private 拳头右: THREE.Group | null = null;

  private 腿左: THREE.Group = new THREE.Group();
  private 腿右: THREE.Group = new THREE.Group();
  private 小腿左: THREE.Group = new THREE.Group();
  private 小腿右: THREE.Group = new THREE.Group();
  private 鞋左: THREE.Group = new THREE.Group();
  private 鞋右: THREE.Group = new THREE.Group();

  private 骨头材!: THREE.MeshStandardMaterial;
  private 眼火材!: THREE.MeshStandardMaterial;

  private 步态相位 = 0;
  private 平滑支撑Y = 0;
  private 残影队列: {
    mesh: THREE.Group;
    材质骨: THREE.MeshBasicMaterial;
    材质火: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 全身残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    躯干: THREE.Group;
    上身枢: THREE.Group;
    头部: THREE.Group;
    肩左: THREE.Group;
    肘左: THREE.Group;
    肩右: THREE.Group;
    肘右: THREE.Group;
    腿左: THREE.Group;
    小腿左: THREE.Group;
    鞋左: THREE.Group;
    腿右: THREE.Group;
    小腿右: THREE.Group;
    鞋右: THREE.Group;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    生成缩放: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;
  private 全身残影计时 = 0;
  private 惯性 = new 角色惯性器();
  private 颅弹Y = new 二阶惯性弹簧();
  private 下巴弹 = new 二阶惯性弹簧();
  private 胸弹 = new 二阶惯性弹簧();
  private 上帧动作: string = '待机';
  private 动作过渡进度 = 1;
  private 动作过渡时长 = 0.14;
  private 已采首帧 = false;
  private 过渡起点: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[] = [];
  private 上帧终态: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[] = [];
  private readonly _过渡tmpP = new THREE.Vector3();
  private readonly _过渡tmpQ = new THREE.Quaternion();
  private readonly _过渡tmpS = new THREE.Vector3();

  constructor() {
    super('skeleton', '暴走骷髅', '全身白骨精雕还能透过肋骨缝看穿后背，眼眶冒着火、扯着红头带大张下巴狂奔');
    this.参数 = {
      奔跑幅度: 1.1,
      腿长倍率: 1.0,
      骨头颜色: '#efe7d6',
      眼火颜色: '#ff3b1f',
    };
    for (let i = 0; i < 18; i++) {
      this.过渡起点.push({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) });
      this.上帧终态.push({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) });
    }
    this.构建();
  }

  private 取混叠节点(idx: number): THREE.Object3D | null {
    switch (idx) {
      case 0: return this.躯干;
      case 1: return this.上身枢;
      case 2: return this.腿左;
      case 3: return this.小腿左;
      case 4: return this.鞋左;
      case 5: return this.腿右;
      case 6: return this.小腿右;
      case 7: return this.鞋右;
      case 8: return this.头部;
      case 9: return this.下颌枢;
      case 10: return this.肩左;
      case 11: return this.肘左;
      case 12: return this.拳头左;
      case 13: return this.肩右;
      case 14: return this.肘右;
      case 15: return this.拳头右;
      case 16: return this.头带尾左;
      case 17: return this.头带尾右;
      default: return null;
    }
  }

  private 拷贝快照(目标: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[], 起: number, 止: number) {
    for (let i = 起; i <= 止; i++) {
      const 节 = this.取混叠节点(i);
      if (!节) continue;
      目标[i].p.copy(节.position);
      目标[i].q.copy(节.quaternion);
      目标[i].s.copy(节.scale);
    }
  }

  private 混入过渡(起: number, 止: number, w: number) {
    if (w >= 0.999) return;
    for (let i = 起; i <= 止; i++) {
      const 节 = this.取混叠节点(i);
      if (!节) continue;
      const 从 = this.过渡起点[i];
      this._过渡tmpP.copy(节.position);
      this._过渡tmpQ.copy(节.quaternion);
      this._过渡tmpS.copy(节.scale);
      节.position.lerpVectors(从.p, this._过渡tmpP, w);
      节.quaternion.slerpQuaternions(从.q, this._过渡tmpQ, w);
      节.scale.lerpVectors(从.s, this._过渡tmpS, w);
    }
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '奔跑幅度', 名称: '步幅跨度', 类型: '数字', 最小值: 0.5, 最大值: 1.8, 步长: 0.1, 默认值: 1.1 },
      { 键: '腿长倍率', 名称: '大长腿比例', 类型: '数字', 最小值: 0.8, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '骨头颜色', 名称: '骨头颜色', 类型: '颜色', 默认值: '#efe7d6' },
      { 键: '眼火颜色', 名称: '眼火颜色', 类型: '颜色', 默认值: '#ff3b1f' },
    ];
  }

  构建() {
    while (this.模型组.children.length > 0) {
      this.模型组.remove(this.模型组.children[0]);
    }

    this.躯干 = new THREE.Group();
    this.模型组.add(this.躯干);

    this.骨头材 = new THREE.MeshStandardMaterial({
      color: this.参数.骨头颜色 || '#efe7d6',
      map: 获取骨纹纹理(),
      roughness: 0.42,
      metalness: 0.03,
    });
    const 骨缝深材 = 粗糙着色(0x8e8068);
    const 黑洞材 = 粗糙着色(0x0b090c);
    const 牙齿白材 = 光滑着色(0xfcfaf2);
    const 头带红材 = 粗糙着色(0xdc2626);
    const 眼火色 = this.参数.眼火颜色 || '#ff3b1f';
    this.眼火材 = new THREE.MeshStandardMaterial({
      color: 眼火色,
      emissive: 眼火色,
      emissiveIntensity: 2.2,
      roughness: 0.22,
      metalness: 0.05,
    });

    const 比例 = this.参数.腿长倍率 || 1.0;
    const 大腿长 = 0.72 * 比例;
    const 小腿长 = 0.70 * 比例;
    const 胯高 = 大腿长 + 小腿长;

    // 1. 骨盆：中央骶骨 + 左右扇形髂骨翼 + 坐骨环 + 尾椎尖
    const 骨盆组 = new THREE.Group();
    骨盆组.position.y = 胯高;
    const 骶骨体 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.28, 8), this.骨头材);
    骶骨体.position.set(0, 0.04, -0.08);
    骶骨体.castShadow = true;
    骨盆组.add(骶骨体);

    const 尾椎尖 = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), 骨缝深材);
    尾椎尖.rotation.x = Math.PI + 0.35;
    尾椎尖.position.set(0, -0.11, -0.12);
    骨盆组.add(尾椎尖);

    const 髂骨形状 = new THREE.Shape();
    髂骨形状.moveTo(0, -0.08);
    髂骨形状.quadraticCurveTo(0.20, -0.14, 0.30, 0.02);
    髂骨形状.quadraticCurveTo(0.32, 0.18, 0.15, 0.20);
    髂骨形状.quadraticCurveTo(0.05, 0.14, 0, 0.08);
    髂骨形状.closePath();
    const 髂骨几 = new THREE.ExtrudeGeometry(髂骨形状, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    髂骨几.center();

    for (const sx of [-1, 1]) {
      const 髂骨翼 = new THREE.Mesh(髂骨几, this.骨头材);
      髂骨翼.scale.set(sx, 1, 1);
      髂骨翼.position.set(sx * 0.20, 0.06, -0.02);
      髂骨翼.rotation.y = sx * 0.42;
      髂骨翼.rotation.x = -0.16;
      髂骨翼.castShadow = true;
      骨盆组.add(髂骨翼);

      const 坐骨环 = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.028, 7, 14), 骨缝深材);
      坐骨环.position.set(sx * 0.16, -0.09, 0.02);
      坐骨环.rotation.y = sx * 0.25;
      骨盆组.add(坐骨环);
    }
    const 耻骨桥 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.09), this.骨头材);
    耻骨桥.position.set(0, -0.07, 0.10);
    骨盆组.add(耻骨桥);
    this.躯干.add(骨盆组);

    // 2. 上身枢：节节分明的腰椎柱 + 中空可透视的胸廓肋骨笼 + 胸骨剑突 + 肩胛骨 + 锁骨
    this.上身枢 = new THREE.Group();
    this.上身枢.position.set(0, 胯高 + 0.21, 0);
    this.躯干.add(this.上身枢);

    const 腰部椎节 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.11, 10), 骨缝深材);
    this.上身枢.add(腰部椎节);

    for (let vi = 0; vi < 6; vi++) {
      const vy = 0.08 + vi * 0.105;
      const vz = -0.11 - Math.sin((vi / 5) * Math.PI) * 0.04;
      const 椎体 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.072, 10), this.骨头材);
      椎体.position.set(0, vy, vz);
      椎体.castShadow = true;
      const 软骨盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.028, 8), 骨缝深材);
      软骨盘.position.set(0, vy - 0.048, vz);
      const 棘突 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.045, 0.095), this.骨头材);
      棘突.position.set(0, vy, vz - 0.09);
      棘突.rotation.x = 0.32;
      this.上身枢.add(椎体, 软骨盘, 棘突);
    }

    // 正面胸骨剑突板
    const 胸骨柄 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.055), this.骨头材);
    胸骨柄.position.set(0, 0.44, 0.20);
    胸骨柄.rotation.x = -0.14;
    胸骨柄.castShadow = true;
    const 剑突尖 = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), 骨缝深材);
    剑突尖.rotation.x = Math.PI;
    剑突尖.position.set(0, 0.23, 0.22);
    this.上身枢.add(胸骨柄, 剑突尖);

    // 6对弧形肋骨弓（中间中空，前后左右都能透过肋骨间隙看过去）
    for (let ri = 0; ri < 6; ri++) {
      const tRib = ri / 5;
      const ry = 0.22 + tRib * 0.38;
      const rzSpine = -0.12 - Math.sin(tRib * Math.PI) * 0.03;
      const rxWidth = 0.25 + Math.sin(tRib * Math.PI * 0.85) * 0.12;
      const rzFront = 0.17 + Math.sin(tRib * Math.PI * 0.7) * 0.06;
      const 是真肋 = ri >= 2;
      for (const sx of [-1, 1]) {
        const 肋线 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.06, ry + 0.03, rzSpine),
          new THREE.Vector3(sx * rxWidth * 0.75, ry + 0.01, rzSpine - 0.04),
          new THREE.Vector3(sx * rxWidth, ry - 0.02, (rzSpine + rzFront) * 0.5),
          new THREE.Vector3(
            sx * (是真肋 ? 0.065 : rxWidth * 0.58),
            ry - (是真肋 ? 0.045 : 0.075),
            是真肋 ? rzFront : rzFront * 0.78
          ),
        ]);
        const 肋骨几 = new THREE.TubeGeometry(肋线, 10, 0.024, 6, false);
        const 肋骨 = new THREE.Mesh(肋骨几, this.骨头材);
        肋骨.castShadow = true;
        this.上身枢.add(肋骨);
      }
    }

    // 左右锁骨 + 背部三角肩胛骨
    for (const sx of [-1, 1]) {
      const 锁骨线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.06, 0.60, 0.17),
        new THREE.Vector3(sx * 0.26, 0.63, 0.16),
        new THREE.Vector3(sx * 0.48, 0.58, 0.09),
      ]);
      const 锁骨 = new THREE.Mesh(new THREE.TubeGeometry(锁骨线, 8, 0.028, 6, false), this.骨头材);
      锁骨.castShadow = true;
      this.上身枢.add(锁骨);

      const 肩胛骨 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 3), 骨缝深材);
      肩胛骨.scale.set(0.95, 1.0, 0.26);
      肩胛骨.rotation.x = Math.PI + 0.12;
      肩胛骨.rotation.z = sx * 0.24;
      肩胛骨.position.set(sx * 0.22, 0.48, -0.18);
      肩胛骨.castShadow = true;
      this.上身枢.add(肩胛骨);
    }

    // 两节颈椎固定在上身枢顶部，把脑袋取下来拍篮球时脖子断骨留在胸廓上方
    for (let ci = 0; ci < 2; ci++) {
      const 颈椎 = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.08, 8), this.骨头材);
      颈椎.position.set(0, 0.78 + ci * 0.08, 0.01);
      this.上身枢.add(颈椎);
    }

    // 3. 头部组：大骷髅头 + 深黑眼眶 + 冒火鬼眼 + 咬合开合下颌骨与大板牙 + 暴走红头带
    this.头部 = new THREE.Group();
    this.头部.position.set(0, 0.84, 0.05);

    const 颅骨顶 = new THREE.Mesh(new THREE.SphereGeometry(0.30, 16, 14), this.骨头材);
    颅骨顶.scale.set(0.96, 1.08, 1.08);
    颅骨顶.position.set(0, 0.28, -0.02);
    颅骨顶.castShadow = true;
    this.头部.add(颅骨顶);

    const 眉弓 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.14), this.骨头材);
    眉弓.position.set(0, 0.33, 0.24);
    眉弓.rotation.x = 0.15;
    this.头部.add(眉弓);

    const 上颌骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.155, 0.16, 12), this.骨头材);
    上颌骨.scale.set(1.05, 1.0, 0.88);
    上颌骨.position.set(0, 0.11, 0.17);
    上颌骨.castShadow = true;
    this.头部.add(上颌骨);

    const 嘴洞 = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.12), 黑洞材);
    嘴洞.position.set(0, 0.09, 0.21);
    this.头部.add(嘴洞);

    // 倒三角鼻腔黑洞
    const 鼻洞 = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.095, 3), 黑洞材);
    鼻洞.position.set(0, 0.19, 0.29);
    鼻洞.rotation.x = -0.15;
    this.头部.add(鼻洞);

    // 颧骨外扩 + 深黑大眼眶 + 冒火鬼眼珠
    for (const sx of [-1, 1]) {
      const 颧骨 = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), this.骨头材);
      颧骨.scale.set(1.1, 0.72, 1.05);
      颧骨.position.set(sx * 0.18, 0.18, 0.19);
      this.头部.add(颧骨);

      const 眼眶 = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.10, 12), 黑洞材);
      眼眶.rotation.x = Math.PI / 2;
      眼眶.position.set(sx * 0.115, 0.265, 0.255);
      this.头部.add(眼眶);

      const 眼火 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), this.眼火材);
      眼火.scale.set(0.95, 1.15, 0.9);
      眼火.position.set(sx * 0.115, 0.265, 0.285);
      this.头部.add(眼火);
      if (sx < 0) this.左眼火 = 眼火;
      else this.右眼火 = 眼火;
    }

    // 上排大板牙
    for (let ti = -2; ti <= 2; ti++) {
      const 上牙 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.052, 0.032), 牙齿白材);
      上牙.position.set(ti * 0.042, 0.052, 0.285 - Math.abs(ti) * 0.015);
      this.头部.add(上牙);
    }

    // 可开合的关节下颌骨 + 下排牙齿
    this.下颌枢 = new THREE.Group();
    this.下颌枢.position.set(0, 0.11, 0.05);
    const 下巴前弧 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.16), this.骨头材);
    下巴前弧.position.set(0, -0.095, 0.18);
    下巴前弧.castShadow = true;
    this.下颌枢.add(下巴前弧);
    for (const sx of [-1, 1]) {
      const 下颌支 = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.16), this.骨头材);
      下颌支.position.set(sx * 0.125, -0.04, 0.08);
      下颌支.rotation.x = 0.55;
      this.下颌枢.add(下颌支);
    }
    for (let ti = -2; ti <= 2; ti++) {
      const 下牙 = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.046, 0.030), 牙齿白材);
      下牙.position.set(ti * 0.040, -0.048, 0.24 - Math.abs(ti) * 0.015);
      this.下颌枢.add(下牙);
    }
    this.头部.add(this.下颌枢);

    // 暴走红头带 + 脑后两条随风狂甩的飘带尾
    const 头带圈 = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.038, 8, 22), 头带红材);
    头带圈.rotation.x = Math.PI / 2 - 0.14;
    头带圈.scale.set(0.98, 1.12, 1.0);
    头带圈.position.set(0, 0.39, -0.01);
    const 头带结 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), 头带红材);
    头带结.position.set(0, 0.36, -0.32);
    this.头部.add(头带圈, 头带结);

    const 尾带几 = new THREE.BoxGeometry(0.07, 0.022, 0.38);
    尾带几.translate(0, 0, -0.19);
    this.头带尾左 = new THREE.Mesh(尾带几, 头带红材);
    this.头带尾左.position.set(-0.04, 0.36, -0.32);
    this.头带尾左.rotation.y = 0.26;
    this.头带尾右 = new THREE.Mesh(尾带几, 头带红材);
    this.头带尾右.position.set(0.04, 0.34, -0.32);
    this.头带尾右.rotation.y = -0.26;
    this.头部.add(this.头带尾左, this.头带尾右);

    this.上身枢.add(this.头部);

    // 4. 双骨臂（大头端骨节 + 细长骨干 + 双前臂尺桡骨 + 五指骨爪拳）
    const 造骨头几何 = (长: number, 端半径: number, 干半径: number) => {
      const pts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(端半径, -长 * 0.06),
        new THREE.Vector2(端半径 * 0.85, -长 * 0.14),
        new THREE.Vector2(干半径, -长 * 0.25),
        new THREE.Vector2(干半径 * 0.92, -长 * 0.50),
        new THREE.Vector2(干半径, -长 * 0.75),
        new THREE.Vector2(端半径 * 0.88, -长 * 0.86),
        new THREE.Vector2(端半径, -长 * 0.94),
        new THREE.Vector2(0.001, -长),
      ];
      return new THREE.LatheGeometry(pts, 12);
    };

    const 上臂骨几 = 造骨头几何(0.52, 0.088, 0.046);
    const 前臂单骨几 = 造骨头几何(0.48, 0.044, 0.024);

    const 建骨臂 = (x: number) => {
      // 留在锁骨上的空心黑肩窝与断口骨环：手臂被扯下来时清楚露出黑洞窝口
      const 肩窝 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), 黑洞材);
      肩窝.scale.set(0.55, 1.0, 1.0);
      肩窝.position.set(x * 0.96, 0.54, 0.08);
      const 肩窝骨环 = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 6, 12), this.骨头材);
      肩窝骨环.rotation.y = Math.PI / 2;
      肩窝骨环.position.set(x * 0.95, 0.54, 0.08);
      this.上身枢.add(肩窝, 肩窝骨环);

      const 肩组 = new THREE.Group();
      肩组.position.set(x, 0.54, 0.08);

      const 肩臼 = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), 骨缝深材);
      肩组.add(肩臼);

      const 上臂骨 = new THREE.Mesh(上臂骨几, this.骨头材);
      上臂骨.castShadow = true;
      肩组.add(上臂骨);

      const 肘组 = new THREE.Group();
      肘组.position.y = -0.52;
      const 肘节 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), 骨缝深材);
      肘组.add(肘节);

      // 尺骨+桡骨双管小臂
      for (const ox of [-0.026, 0.026]) {
        const 骨管 = new THREE.Mesh(前臂单骨几, this.骨头材);
        骨管.position.x = ox;
        骨管.castShadow = true;
        肘组.add(骨管);
      }

      const 骨拳 = new THREE.Group();
      骨拳.position.y = -0.48;
      const 掌骨块 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.09), this.骨头材);
      骨拳.add(掌骨块);
      for (let fi = 0; fi < 4; fi++) {
        const 指节 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.085, 6), 骨缝深材);
        指节.position.set(-0.036 + fi * 0.024, -0.05, 0.035);
        指节.rotation.x = 0.65;
        骨拳.add(指节);
      }
      肘组.add(骨拳);

      肩组.add(肘组);
      this.上身枢.add(肩组);
      return { 肩组, 肘组, 骨拳 };
    };

    const 臂左 = 建骨臂(-0.56);
    const 臂右 = 建骨臂(0.56);
    this.肩左 = 臂左.肩组;
    this.肘左 = 臂左.肘组;
    this.拳头左 = 臂左.骨拳;
    this.肩右 = 臂右.肩组;
    this.肘右 = 臂右.肘组;
    this.拳头右 = 臂右.骨拳;

    // 5. 股骨大腿 + 髌骨护膝 + 胫腓双骨小腿 + 骨骼爪大光脚（脚底严密贴齐 y = 0）
    const 股骨几 = 造骨头几何(大腿长, 0.112, 0.062);
    const 胫骨几 = 造骨头几何(小腿长, 0.088, 0.048);
    const 腓骨几 = 造骨头几何(小腿长 * 0.94, 0.038, 0.020);

    const 建骨腿 = (x: number) => {
      const 腿根 = new THREE.Group();
      腿根.position.set(x, 胯高, 0);

      const 股骨头 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), 骨缝深材);
      腿根.add(股骨头);

      const 股骨 = new THREE.Mesh(股骨几, this.骨头材);
      股骨.castShadow = true;
      腿根.add(股骨);

      const 膝盖组 = new THREE.Group();
      膝盖组.position.y = -大腿长;
      const 膝轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.19, 10), 骨缝深材);
      膝轴.rotation.z = Math.PI / 2;
      const 髌骨盖 = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 8), this.骨头材);
      髌骨盖.scale.set(0.95, 1.05, 0.55);
      髌骨盖.position.set(0, 0, 0.082);
      膝盖组.add(膝轴, 髌骨盖);

      const 胫骨 = new THREE.Mesh(胫骨几, this.骨头材);
      胫骨.position.x = -Math.sign(x) * 0.015;
      胫骨.castShadow = true;
      const 腓骨 = new THREE.Mesh(腓骨几, 骨缝深材);
      腓骨.position.set(Math.sign(x) * 0.052, -小腿长 * 0.03, -0.018);
      腓骨.castShadow = true;
      膝盖组.add(胫骨, 腓骨);

      // 骨脚掌：跟骨(y=0) + 踝距骨 + 5根放射跖趾骨爪(y=0..0.06)
      const 脚组 = new THREE.Group();
      脚组.position.set(0, -小腿长, 0.02);

      const 踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), 骨缝深材);
      踝球.position.set(0, 0.095, -0.02);
      脚组.add(踝球);

      const 跟骨 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.088, 0.24), this.骨头材);
      跟骨.position.set(0, 0.044, -0.10);
      跟骨.castShadow = true;
      脚组.add(跟骨);

      const 跖桥 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.13), 骨缝深材);
      跖桥.position.set(0, 0.044, 0.05);
      跖桥.rotation.x = 0.18;
      脚组.add(跖桥);

      for (let ti = 0; ti < 5; ti++) {
        const tx = -0.088 + ti * 0.044;
        const 长 = ti === 0 || ti === 1 ? 0.25 : 0.23 - ti * 0.012;
        const 趾骨 = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, 长, 7), this.骨头材);
        趾骨.rotation.x = Math.PI / 2 + 0.08;
        趾骨.rotation.z = (ti - 2) * -0.045;
        趾骨.position.set(tx, 0.032, 0.14 + 长 * 0.38);
        趾骨.castShadow = true;
        const 趾尖 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), 骨缝深材);
        趾尖.scale.set(1.0, 0.72, 1.25);
        趾尖.position.set(tx + (ti - 2) * 0.012, 0.016, 0.15 + 长 * 0.84);
        脚组.add(趾骨, 趾尖);
      }

      膝盖组.add(脚组);
      腿根.add(膝盖组);
      this.躯干.add(腿根);

      return { 腿根, 膝盖组, 脚组 };
    };

    const 左 = 建骨腿(-0.40);
    const 右 = 建骨腿(0.40);
    this.腿左 = 左.腿根;
    this.小腿左 = 左.膝盖组;
    this.鞋左 = 左.脚组;

    this.腿右 = 右.腿根;
    this.小腿右 = 右.膝盖组;
    this.鞋右 = 右.脚组;

    // 6. 地面大步骨脚踏残影（幽火橙 + 白骨双色半透明）
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材骨 = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 材火 = new THREE.MeshBasicMaterial({
        color: 0xff4500,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影底 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.56), 材骨);
      影底.position.set(0, 0.028, 0.06);
      const 影火 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.44), 材火);
      影火.position.set(0, 0.07, 0.02);
      残影组.add(影底, 影火);
      残影组.visible = false;
      this.标记非导出特效(残影组);
      this.模型组.add(残影组);

      this.残影队列.push({
        mesh: 残影组,
        材质骨: 材骨,
        材质火: 材火,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 999,
        寿命: 0.32,
      });
    }

    // 7. 氨气/连喷全身白骨定格向后拖尾残影
    const 影骨盆几 = new THREE.BoxGeometry(0.56, 0.26, 0.28);
    const 影胸廓几 = new THREE.CylinderGeometry(0.35, 0.22, 0.68, 8);
    const 影头几 = new THREE.SphereGeometry(0.30, 8, 7);
    const 影上臂几 = new THREE.CylinderGeometry(0.065, 0.052, 0.52, 6);
    const 影前臂几 = new THREE.CylinderGeometry(0.055, 0.044, 0.48, 6);
    const 影拳头几 = new THREE.SphereGeometry(0.10, 6, 6);
    const 影大腿几 = new THREE.CylinderGeometry(0.10, 0.07, 大腿长, 6);
    const 影小腿几 = new THREE.CylinderGeometry(0.08, 0.05, 小腿长, 6);
    const 影脚几 = new THREE.BoxGeometry(0.22, 0.08, 0.54);

    this.全身残影队列 = [];
    for (let i = 0; i < 10; i++) {
      const 外组 = new THREE.Group();
      const 影材 = new THREE.MeshBasicMaterial({
        color: 0xff5722,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影躯干 = new THREE.Group();
      外组.add(影躯干);

      const 影盆 = new THREE.Mesh(影骨盆几, 影材);
      影盆.position.y = 胯高;
      影躯干.add(影盆);

      const 影上身 = new THREE.Group();
      影上身.position.set(0, 胯高 + 0.21, 0);
      const 影胸 = new THREE.Mesh(影胸廓几, 影材);
      影胸.position.y = 0.37;
      影上身.add(影胸);
      影躯干.add(影上身);

      const 影头组 = new THREE.Group();
      影头组.position.set(0, 0.84, 0.05);
      const 影头体 = new THREE.Mesh(影头几, 影材);
      影头体.scale.set(0.96, 1.08, 1.08);
      影头体.position.y = 0.28;
      影头组.add(影头体);
      影上身.add(影头组);

      const 建影臂 = (x: number) => {
        const 肩 = new THREE.Group();
        肩.position.set(x, 0.54, 0.08);
        const 上 = new THREE.Mesh(影上臂几, 影材);
        上.position.y = -0.26;
        肩.add(上);
        const 肘 = new THREE.Group();
        肘.position.y = -0.52;
        const 前 = new THREE.Mesh(影前臂几, 影材);
        前.position.y = -0.24;
        const 拳 = new THREE.Mesh(影拳头几, 影材);
        拳.position.y = -0.48;
        肘.add(前, 拳);
        肩.add(肘);
        影上身.add(肩);
        return { 肩, 肘 };
      };
      const 影臂左 = 建影臂(-0.56);
      const 影臂右 = 建影臂(0.56);

      const 建影腿 = (x: number) => {
        const 腿 = new THREE.Group();
        腿.position.set(x, 胯高, 0);
        const 大 = new THREE.Mesh(影大腿几, 影材);
        大.position.y = -大腿长 / 2;
        腿.add(大);
        const 小 = new THREE.Group();
        小.position.y = -大腿长;
        const 小柱 = new THREE.Mesh(影小腿几, 影材);
        小柱.position.y = -小腿长 / 2;
        小.add(小柱);
        const 鞋 = new THREE.Group();
        鞋.position.set(0, -小腿长, 0.02);
        const 鞋体 = new THREE.Mesh(影脚几, 影材);
        鞋体.position.set(0, 0.04, 0.06);
        鞋.add(鞋体);
        小.add(鞋);
        腿.add(小);
        影躯干.add(腿);
        return { 腿, 小, 鞋 };
      };
      const 影腿左 = 建影腿(-0.40);
      const 影腿右 = 建影腿(0.40);

      外组.visible = false;
      this.标记非导出特效(外组);
      this.模型组.add(外组);

      this.全身残影队列.push({
        mesh: 外组,
        材质: 影材,
        躯干: 影躯干,
        上身枢: 影上身,
        头部: 影头组,
        肩左: 影臂左.肩,
        肘左: 影臂左.肘,
        肩右: 影臂右.肩,
        肘右: 影臂右.肘,
        腿左: 影腿左.腿,
        小腿左: 影腿左.小,
        鞋左: 影腿左.鞋,
        腿右: 影腿右.腿,
        小腿右: 影腿右.小,
        鞋右: 影腿右.鞋,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        生成缩放: new THREE.Vector3(1, 1, 1),
        初始透明度: 0.42,
        存活时间: 999,
        寿命: 0.22,
      });
    }

    // 8. 尾气挂点：从骷髅尾椎腰后喷出
    this.尾气挂点组 = [];
    for (const sx of [-0.24, 0.24]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 胯高 - 0.03, -0.34);
      this.躯干.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // 9. 漂移触点：左右骨骼脚底（骨灰白烟与红焦擦痕，绝无电火花）
    this.漂移触点组 = [];
    for (const [后缀, 脚组] of [
      ['skel-foot-l', this.鞋左],
      ['skel-foot-r', this.鞋右],
    ] as const) {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.015, 0.04);
      脚组.add(触点);
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点: 触点,
        贴地: true,
        宽: 0.14,
        轨色: [0.22, 0.18, 0.20],
        烟色: [0.88, 0.84, 0.76],
        烟起大: 0.9,
        烟终大: 2.5,
        烟频: 38,
        烟浓: 0.36,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;

    this.骨头材.color.set(this.参数.骨头颜色 || '#efe7d6');
    const 眼火色 = this.参数.眼火颜色 || '#ff3b1f';
    this.眼火材.color.set(眼火色);
    this.眼火材.emissive.set(眼火色);

    const 比例 = this.参数.腿长倍率 || 1.0;
    const 大腿长 = 0.72 * 比例;
    const 小腿长 = 0.70 * 比例;
    const 胯高 = 大腿长 + 小腿长;

    // 每帧清零所有骨骼位置、旋转与缩放，确保切换动作不残留歪斜
    this.模型组.scale.set(1, 1, 1);
    this.躯干.rotation.set(0, 0, 0);
    this.躯干.position.set(0, 0, 0);
    this.躯干.scale.set(1, 1, 1);
    this.上身枢.rotation.set(0, 0, 0);
    this.上身枢.position.set(0, 胯高 + 0.21, 0);
    this.上身枢.scale.set(1, 1, 1);
    this.头部.position.set(0, 0.84, 0.05);
    this.头部.rotation.set(0, 0, 0);
    this.头部.scale.set(1, 1, 1);
    this.下颌枢.position.set(0, 0.11, 0.05);
    this.下颌枢.rotation.set(0, 0, 0);
    this.下颌枢.scale.set(1, 1, 1);
    this.肩左.position.set(-0.56, 0.54, 0.08);
    this.肩右.position.set(0.56, 0.54, 0.08);
    this.肩左.rotation.set(0, 0, 0);
    this.肩右.rotation.set(0, 0, 0);
    this.肩左.scale.set(1, 1, 1);
    this.肩右.scale.set(1, 1, 1);
    this.肘左.rotation.set(0, 0, 0);
    this.肘右.rotation.set(0, 0, 0);
    this.肘左.scale.set(1, 1, 1);
    this.肘右.scale.set(1, 1, 1);
    if (this.拳头左) this.拳头左.scale.set(1, 1, 1);
    if (this.拳头右) this.拳头右.scale.set(1, 1, 1);
    this.腿左.scale.set(1, 1, 1);
    this.腿右.scale.set(1, 1, 1);
    this.小腿左.scale.set(1, 1, 1);
    this.小腿右.scale.set(1, 1, 1);
    this.鞋左.scale.set(1, 1, 1);
    this.鞋右.scale.set(1, 1, 1);

    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是复位 = this.当前动作 === '复活';
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.5) : (t % 1.32) / 1.32;
    const 普攻相 = 是普攻 ? (环境 ? Math.min(1, t / 0.45) : (t % 0.72) / 0.72) : 0;
    const 普攻蓄 = 是普攻 ? Math.sin(平滑阶跃(0.0, 0.28, 普攻相) * Math.PI) : 0;
    const 普攻突 = 是普攻 ? Math.sin(平滑阶跃(0.24, 0.78, 普攻相) * Math.PI) : 0;
    const 普攻收 = 是普攻 && 普攻相 > 0.72 ? Math.sin(((普攻相 - 0.72) / 0.28) * Math.PI) : 0;

    // 骷髅专属扯胳膊狂揍四段：伸手抓对侧臂 -> 猛拽出肩窝 -> 抡成骨棒横扫 -> 咔哒插回肩窝
    const 捣抓进 = 是捣乱 ? 平滑阶跃(0.0, 0.14, 捣相) : 0;
    const 捣拔度 = 是捣乱 ? 平滑阶跃(0.14, 0.30, 捣相) : 0;
    const 捣挥进 = 是捣乱 ? 平滑阶跃(0.30, 0.66, 捣相) : 0;
    const 捣挥包 = 是捣乱 && 捣相 >= 0.26 && 捣相 < 0.72 ? Math.sin(((捣相 - 0.26) / 0.46) * Math.PI) : 0;
    const 捣插回 = 是捣乱 ? 平滑阶跃(0.72, 0.88, 捣相) : 0;
    const 捣放手 = 是捣乱 ? 平滑阶跃(0.88, 1.0, 捣相) : 0;
    const 捣脱手 = 是捣乱 ? Math.max(0, 捣拔度 * (1 - 捣插回)) : 0;
    const 捣拔震 = 是捣乱 ? Math.exp(-Math.pow((捣相 - 0.22) / 0.06, 2)) : 0;
    const 捣插震 = 是捣乱 ? Math.exp(-Math.pow((捣相 - 0.88) / 0.05, 2)) : 0;
    const 重创 = this.步进重创状态(dt);

    const 轨迹相 = 是捣乱 ? Math.max(0, Math.min(1, (捣相 - 0.24) / 0.46)) : 0;
    this.更新攻击轨迹(是捣乱, 攻向, 轨迹相, 0xff4500, 0xfef08a, 2.25, 1.44, 0.08);

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 展示台跑 = !环境 && (加速中 || 是转弯);
    const 是急刹 = this.当前动作 === '急停';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是冲线 = this.当前动作 === '庆祝';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是倒车 =
      this.当前动作 !== '待机' &&
      (!!环境?.是否倒车 || 速度 < -0.5) &&
      !是急刹 &&
      !是起步 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是捣乱 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱 &&
      !加速中;

    if (this.已采首帧 && this.当前动作 !== this.上帧动作) {
      if (this.当前动作 === '复活' && 复相 < 0.05) {
        this.动作过渡进度 = 1;
      } else {
        for (let i = 0; i < 18; i++) {
          this.过渡起点[i].p.copy(this.上帧终态[i].p);
          this.过渡起点[i].q.copy(this.上帧终态[i].q);
          this.过渡起点[i].s.copy(this.上帧终态[i].s);
        }
        this.动作过渡进度 = 0;
        this.动作过渡时长 = (是普攻 || 是捣乱 || 是急刹 || 是撞车)
          ? 0.075
          : (加速中 || 是转弯 || this.当前动作 === '行走' || 是倒车 || 是飞天 || 是复位)
            ? 0.13
            : 0.18;
      }
      if (是急刹) { this.颅弹Y.加冲击(2.2); this.下巴弹.加冲击(4.6); this.胸弹.加冲击(-2.8); }
      else if (是普攻) { this.胸弹.加冲击(-1.8); this.下巴弹.加冲击(2.2); }
      else if (是撞车) { this.颅弹Y.加冲击(3.6); this.下巴弹.加冲击(5.2); this.胸弹.加冲击(-3.4); }
      else if (是死亡) { this.颅弹Y.加冲击(1.6); this.下巴弹.加冲击(3.8); this.胸弹.加冲击(-2.6); }
      else if (是大喷) { this.胸弹.加冲击(2.4); this.颅弹Y.加冲击(1.1); }
    }
    this.上帧动作 = this.当前动作;
    if (this.动作过渡进度 < 1) {
      this.动作过渡进度 = Math.min(1, this.动作过渡进度 + dt / Math.max(0.01, this.动作过渡时长));
    }
    const 过渡权 = 平滑阶跃(0, 1, this.动作过渡进度);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 是倒车
      ? Math.max(5.5, Math.abs(速度), Math.abs(惯性态.有效速度))
      : 展示台跑
        ? Math.max(26, 惯性态.有效速度)
        : 惯性态.有效速度;
    const 倒车攻 = 是捣乱 && (!!环境?.是否倒车 || 有效速 < -0.5);
    const 跑攻中 = 是捣乱 && !倒车攻 && (有效速 > 0.5 || 加速中);
    const 冲线跑中 = 是冲线 && !环境?.是否倒车 && 有效速 > 0.5;
    const 正在跑动 =
      !是倒车 &&
      (有效速 > 0.5 || 加速中 || 是转弯) &&
      !是急刹 &&
      !是起步 &&
      !是冲线 &&
      !是打晕 &&
      !是撞车 &&
      !是飞天 &&
      !是捣乱 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;
    const 正在腿跑 = 正在跑动 || 跑攻中 || 冲线跑中;
    const 正在腿退 = 是倒车 || 倒车攻;
    const 正在运动 = 正在腿跑 || 正在腿退 || (this.当前动作 !== '待机' && !是飞天 && !是捣乱 && !是普攻 && !是复位 && !是死亡 && !是吟唱);

    const 侧偏 = 惯性态.有效侧偏 * 0.72;
    const 喷火步频倍率 = 是大喷 ? 2.05 : 是双喷 ? 1.72 : 是小喷 ? 1.38 : 正在腿退 ? 0.88 : 1.0;
    const 频 = 正在运动 ? Math.max(6.4, Math.min(15.0, 6.4 + (有效速 / 34) * 8.2)) : 2.6;
    const 实际频 = 频 * 喷火步频倍率;
    if (正在腿跑 || 正在腿退) {
      this.步态相位 += dt * 实际频;
    }
    const 实际相位 = 正在腿跑 || 正在腿退 ? this.步态相位 : 时间 * 实际频;

    // 骨骼专属二次弹簧（颅骨弹脱、下颌脱臼、胸腔挤压回弹）
    const 颅目标 =
      是撞车 ? 0.34 + Math.abs(Math.sin(t * 22)) * 0.16 :
      是急刹 ? Math.exp(-t * 4.5) * 0.12 :
      是飞天 ? 0.08 + Math.sin(t * 4.8 - 0.6) * 0.04 :
      是吟唱 ? 0.10 + Math.sin(t * 2.8 - 0.8) * 0.035 :
      是打晕 ? 0.06 + Math.abs(Math.sin(t * 14)) * 0.06 :
      正在跑动 ? Math.sin(实际相位 * 2 - 0.55) * (是大喷 ? 0.035 : 0.022) : 0;
    const 颅弹值 = this.颅弹Y.更新(颅目标, dt, 180, 10.5, 0.55);

    const 下巴目标 =
      重创.激活 ? 0.82 :
      是急刹 ? 0.92 * Math.exp(-t * 2.6) + 0.38 :
      是撞车 ? 0.88 + Math.sin(t * 28) * 0.16 :
      是大喷 ? 0.72 + Math.abs(Math.sin(时间 * 26)) * 0.24 :
      是笑话 ? 0.42 + Math.abs(Math.sin(t * 16)) * 0.58 :
      是捣乱 ? 0.52 + 捣挥包 * 0.34 :
      是普攻 ? 0.68 * 普攻突 + 0.12 :
      是死亡 ? 0.62 * 平滑阶跃(0.15, 0.60, t) : 0;
    const 下巴弹值 = this.下巴弹.更新(下巴目标, dt, 220, 11.5, 1.35);

    const 奔跑着地压缩 = 正在跑动 ? -Math.cos(实际相位 * 2 - 0.2) * (是大喷 ? 0.11 : 0.07) : 0;
    const 胸目标 =
      是急刹 ? -0.14 :
      是大喷 ? 0.10 + 奔跑着地压缩 :
      正在跑动 ? 奔跑着地压缩 :
      是吟唱 ? Math.sin(t * 2.8) * 0.05 : 0;
    const 胸弹值 = this.胸弹.更新(胸目标, dt, 165, 10.0, 0.38);

    // 1. 头部基础晃动、脱臼下巴、眼火拉伸、红头带随风波浪
    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.84) : null;
    const 头基础X = 惯性态.离心甩 * 0.09 + 惯性态.横震 * 0.06;
    const 头基础Z斜 = -惯性态.离心甩 * 0.26 - 惯性态.横震 * 0.18;
    const 死亡进度 = 亡态 ? 亡态.终倒 : 0;
    const 死亡弹跳 = 亡态 ? 亡态.弹 * 0.14 : 0;
    if (this.头部) {
      this.头部.position.x = 头基础X;
      this.头部.position.y = 0.84 + (!是冲线 ? 颅弹值 : 0);
      this.头部.rotation.z = 头基础Z斜;
      if (是倒车) {
        const 回头向 = 侧偏 < -0.05 ? -1 : 1;
        this.头部.position.z = 0.03;
        this.头部.rotation.y = 回头向 * 0.72 + Math.sin(实际相位) * 0.10;
        this.头部.rotation.x = 0.04 + Math.sin(实际相位 * 2) * 0.04;
        this.头部.rotation.z = -回头向 * 0.10 + 头基础Z斜 * 0.5;
      } else if (正在跑动) {
        this.头部.position.z = 0.07 + Math.sin(实际相位 * 2 - 0.35) * 0.08 + 惯性态.纵拉 * 0.05 + (是大喷 ? 0.09 : 0);
        this.头部.rotation.x = Math.sin(实际相位 * 2 - 0.3) * 0.14 - 惯性态.纵拉 * 0.14;
      } else {
        this.头部.position.z = 0.05;
        this.头部.rotation.x = -惯性态.纵拉 * 0.14;
      }

      const 嘴张角 = 重创.激活
        ? Math.max(下巴弹值, 0.68 + 重创.包络 * 0.42)
        : 是死亡
          ? 0.60 * 死亡进度 + 死亡弹跳 * 1.6
          : 是吟唱
            ? 0.22 + Math.abs(Math.sin(t * 4.6)) * 0.22
            : 是普攻
              ? Math.max(下巴弹值 * 0.75, 0.62 * 普攻突 + 0.14)
              : 是大喷
                ? Math.max(下巴弹值 * 0.75, 0.64 + Math.abs(Math.sin(时间 * 26)) * 0.26)
                : 是急刹
                  ? Math.max(下巴弹值 * 0.85, 0.76)
                  : 是倒车
                    ? 0.18 + Math.abs(Math.sin(时间 * 15)) * 0.24
                    : 是冲线
                      ? 0.18 + Math.abs(Math.sin(时间 * 20)) * 0.24
                      : 是捣乱
                        ? 0.52 + 捣挥包 * 0.38 + Math.abs(Math.sin(时间 * 22)) * 0.18
                        : 正在跑动
                          ? 0.22 + Math.abs(Math.sin(时间 * 18)) * 0.34 + (加速中 ? 0.16 : 0)
                          : 0.08 + Math.max(0, Math.sin(时间 * 3.1)) * 0.12;
      this.下颌枢.rotation.x = 嘴张角;
      // 夸张下巴脱臼下垂
      const 脱臼量 = Math.max(0, 嘴张角 - 0.48);
      this.下颌枢.position.y = 0.11 - 脱臼量 * 0.075;
      this.下颌枢.scale.set(1 - 脱臼量 * 0.08, 1 + 脱臼量 * 0.22, 1);

      const 眼火缩放 =
        是死亡
          ? Math.max(0.14, 1.0 - 死亡进度 * 0.86)
          : 1.0 +
            (是吟唱 ? 0.65 : 是大喷 ? 0.90 : 加速中 ? 0.55 : 正在跑动 ? 0.26 : 0) +
            (重创.激活 || 是捣乱 || 是普攻 ? 0.52 : 0) +
            Math.sin(时间 * 28) * 0.18;
      this.眼火材.emissiveIntensity = 是死亡
        ? 2.2 * (1 - 死亡进度) + 0.05
        : 是吟唱 ? 4.4 + Math.sin(t * 9) * 0.9 : 是大喷 ? 4.4 : 加速中 ? 3.5 : 2.3 + Math.sin(时间 * 18) * 0.45;
      const 眼火拉长Z = 是大喷 ? 2.25 : 是双喷 ? 1.65 : 是小喷 ? 1.32 : 是急刹 ? 1.45 : 1.0;
      const 眼火拔高Y = (是吟唱 || 重创.激活 || 是急刹 || 是撞车) ? 1.32 : 1.15;
      if (this.左眼火) this.左眼火.scale.set(0.95 * 眼火缩放, 眼火拔高Y * 眼火缩放, 0.9 * 眼火缩放 * 眼火拉长Z);
      if (this.右眼火) this.右眼火.scale.set(0.95 * 眼火缩放, 眼火拔高Y * 眼火缩放, 0.9 * 眼火缩放 * 眼火拉长Z);

      const 风速 = 是死亡 ? 0.1 * (1 - 死亡进度) : Math.min(1.5, (有效速 / 32) + (加速中 ? 0.60 : 0) + (是飞天 ? 0.45 : 0));
      if (this.头带尾左) {
        this.头带尾左.rotation.x = 是死亡 ? 0.15 : 0.24 + 风速 * 0.46 + Math.sin(时间 * 19) * (0.14 + 风速 * 0.22);
        this.头带尾左.rotation.y = 是死亡 ? 0.15 : 0.26 - 侧偏 * 0.48 + Math.cos(时间 * 15) * 0.16;
        this.头带尾左.scale.z = 1 + 风速 * 0.24;
      }
      if (this.头带尾右) {
        this.头带尾右.rotation.x = 是死亡 ? 0.15 : 0.20 + 风速 * 0.44 + Math.cos(时间 * 20) * (0.14 + 风速 * 0.22);
        this.头带尾右.rotation.y = 是死亡 ? -0.15 : -0.26 - 侧偏 * 0.48 + Math.sin(时间 * 16) * 0.16;
        this.头带尾右.scale.z = 1 + 风速 * 0.24;
      }
    }

    // 2. 全套专属骷髅躯干与头部核心动作
    switch (this.当前动作) {
      case '待机':
        if (!正在运动) {
          // 佝偻鬼祟待机：呼吸肋骨伸缩 + 骨盆重心左右挪移 + 每3.4秒打冷颤颅骨弹咔哒
          const 抖周 = 时间 % 3.4;
          const 抖强 = 抖周 < 0.48 ? Math.sin((抖周 / 0.48) * Math.PI) : 0;
          const 咔哒 = 抖强 * Math.sin(时间 * 56);
          const 呼吸 = Math.sin(时间 * 2.8);
          const 重心晃 = Math.sin(时间 * 1.4);
          this.躯干.position.y = -0.10 + 呼吸 * 0.022 + Math.abs(咔哒) * 0.024;
          this.躯干.position.x = 重心晃 * 0.036;
          this.躯干.rotation.y = 重心晃 * 0.07 + 咔哒 * 0.10;
          this.躯干.rotation.z = -重心晃 * 0.045;
          this.上身枢.rotation.x = 0.23 + 呼吸 * 0.045;
          this.上身枢.rotation.z = 重心晃 * 0.055 + 咔哒 * 0.12;
          this.上身枢.scale.set(1 + 呼吸 * 0.038, 1 - 呼吸 * 0.022, 1 + 呼吸 * 0.045);
          this.头部.position.y = 0.84 + 抖强 * 0.055;
          this.头部.rotation.y = Math.sin(时间 * 1.35) * 0.34 + Math.sin(时间 * 2.7) * 0.08 + 咔哒 * 0.18;
          this.头部.rotation.z = Math.cos(时间 * 1.15) * 0.14 + 咔哒 * 0.22;
          this.头部.rotation.x = -0.12 - 呼吸 * 0.04;
          this.下颌枢.rotation.x = 0.08 + Math.abs(咔哒) * 0.48 + Math.max(0, Math.sin(时间 * 3.8)) * 0.12;
        }
        break;

      case '嘲讽': {
        // 歪头拽颅炫耀嘲讽：单手叉腰扭胯，右手把骷髅头从颈椎拔起晃动咔哒再拍回去
        const 周 = t % 1.45;
        const 掰 = 周 < 0.68 ? 平滑阶跃(0, 0.30, 周) : Math.max(0, 1 - (周 - 0.68) / 0.42);
        const 响震 = 周 >= 0.42 && 周 < 0.92 ? Math.sin(周 * 52) * 0.14 : 0;
        const 拍回压 = 周 >= 0.92 && 周 < 1.18 ? Math.sin(((周 - 0.92) / 0.26) * Math.PI) : 0;
        this.躯干.position.y = -0.05 - 拍回压 * 0.06;
        this.躯干.position.x = -0.07 * 掰;
        this.躯干.rotation.z = 0.14 * 掰;
        this.躯干.scale.set(1 + 拍回压 * 0.10, 1 - 拍回压 * 0.11, 1 + 拍回压 * 0.08);
        this.上身枢.rotation.x = 0.10 + 拍回压 * 0.12;
        this.上身枢.rotation.z = -0.18 * 掰;
        this.头部.position.y = 0.84 + 0.14 * 掰 - 拍回压 * 0.05;
        this.头部.position.x = 0.08 * 掰;
        this.头部.rotation.z = -1.08 * 掰 + 响震;
        this.头部.rotation.y = 0.28 * 掰 + 响震 * 0.8;
        this.头部.scale.set(1 + 拍回压 * 0.12, 1 - 拍回压 * 0.12, 1 + 拍回压 * 0.10);
        this.下颌枢.rotation.x = 0.18 + 0.46 * Math.abs(Math.sin(t * 14));
        this.肩右.rotation.set(-2.28 * 掰 - 0.48 * (1 - 掰), -0.34 * 掰, 0.38 * 掰 + 0.18);
        this.肘右.rotation.set(-1.72 * 掰 - 0.88 * (1 - 掰), 0, 0);
        this.肩左.rotation.set(-0.42, 0.26, -0.56);
        this.肘左.rotation.set(-1.55, 0, 0);
        this.腿左.rotation.set(-0.22, 0, -0.12);
        this.小腿左.rotation.set(0.38, 0, 0);
        this.腿右.rotation.set(-0.16, 0, 0.14);
        this.小腿右.rotation.set(0.28, 0, 0);
        this.鞋左.rotation.set(-0.16, 0, 0);
        this.鞋右.rotation.set(-0.12, 0, 0);
        break;
      }

      case '笑话': {
        // 捧腹狂笑脱臼：前仰后合肋骨狂胀、下巴直接掉开哈哈震颤
        const 甩 = Math.sin(t * 16);
        const 仰 = Math.sin(t * 8);
        const 笑胀 = Math.max(0, 仰);
        this.躯干.position.y = -0.07 + Math.abs(甩) * 0.06;
        this.躯干.rotation.y = 甩 * 0.38;
        this.躯干.scale.set(1 + 笑胀 * 0.08, 1 - 笑胀 * 0.06, 1 + 笑胀 * 0.08);
        this.上身枢.rotation.x = 0.16 - 仰 * 0.30;
        this.上身枢.rotation.y = -甩 * 0.48;
        this.上身枢.rotation.z = Math.cos(t * 16) * 0.22;
        this.上身枢.scale.set(1 + 笑胀 * 0.12, 1 - 笑胀 * 0.05, 1 + 笑胀 * 0.14);
        this.头部.position.y = 0.84 + 0.06 * 笑胀;
        this.头部.rotation.x = -0.26 * 笑胀;
        this.头部.rotation.y = 甩 * 0.38;
        this.头部.rotation.z = -甩 * 0.26;
        this.下颌枢.rotation.x = 0.42 + Math.abs(甩) * 0.56;
        this.下颌枢.position.y = 0.11 - Math.abs(甩) * 0.045;
        this.肩左.rotation.set(-0.78 + 甩 * 0.55, 0.32, -0.58);
        this.肩右.rotation.set(-0.78 - 甩 * 0.55, -0.32, 0.58);
        this.肘左.rotation.set(-0.75 + Math.cos(t * 16) * 0.38, 0, 0);
        this.肘右.rotation.set(-0.75 - Math.cos(t * 16) * 0.38, 0, 0);
        this.腿左.rotation.set(-0.28 + 甩 * 0.18, 0, -0.16);
        this.小腿左.rotation.set(0.50, 0, 0);
        this.腿右.rotation.set(-0.28 - 甩 * 0.18, 0, 0.16);
        this.小腿右.rotation.set(0.50, 0, 0);
        this.鞋左.rotation.set(-0.22, 0, 0);
        this.鞋右.rotation.set(-0.22, 0, 0);
        break;
      }

      case '跳舞': {
        // 骷髅鬼步律动：节拍压扁弹跳 + 脊柱S波 + 颈椎平移 + 耸肩错落
        const 拍 = Math.sin(t * 8.2);
        const 拍滞 = Math.sin(t * 8.2 - 0.75);
        const 踩 = Math.abs(拍);
        const 压扁 = Math.pow(1 - 踩, 2);
        this.躯干.position.y = -0.16 + 踩 * 0.12;
        this.躯干.rotation.x = 0.14;
        this.躯干.rotation.y = Math.sin(t * 4.1) * 0.34;
        this.躯干.rotation.z = 拍 * 0.10;
        this.躯干.scale.set(1 + 压扁 * 0.09, 1 - 压扁 * 0.09, 1 + 压扁 * 0.07);
        this.上身枢.rotation.x = 0.24;
        this.上身枢.rotation.z = -拍滞 * 0.24;
        this.头部.position.x = Math.sin(t * 4.1) * 0.10;
        this.头部.rotation.x = -0.24;
        this.头部.rotation.z = 拍滞 * 0.28;
        this.下颌枢.rotation.x = 0.14 + 踩 * 0.28;
        this.肩左.position.y = 0.54 + 拍 * 0.055;
        this.肩右.position.y = 0.54 - 拍 * 0.055;
        this.肩左.rotation.set(-1.35 + 拍 * 0.58, 0.24, -0.44);
        this.肩右.rotation.set(-1.35 - 拍 * 0.58, -0.24, 0.44);
        this.肘左.rotation.set(-0.82 + Math.cos(t * 8.2) * 0.42, 0, 0);
        this.肘右.rotation.set(-0.82 - Math.cos(t * 8.2) * 0.42, 0, 0);
        this.腿左.rotation.set(-0.56 - Math.max(0, 拍) * 0.38, 0, -0.14);
        this.小腿左.rotation.set(0.88 + Math.max(0, 拍) * 0.16, 0, 0);
        this.腿右.rotation.set(-0.56 - Math.max(0, -拍) * 0.38, 0, 0.14);
        this.小腿右.rotation.set(0.88 + Math.max(0, -拍) * 0.16, 0, 0);
        this.鞋左.rotation.x = -(this.躯干.rotation.x + this.腿左.rotation.x + this.小腿左.rotation.x);
        this.鞋右.rotation.x = -(this.躯干.rotation.x + this.腿右.rotation.x + this.小腿右.rotation.x);
        break;
      }

      case '左拐':
      case '右拐':
        if (!是倒车) {
          this.躯干.rotation.z = -侧偏 * 0.44;
          this.躯干.rotation.y = 侧偏 * 0.26;
          this.上身枢.rotation.y = -侧偏 * 0.30;
          this.上身枢.rotation.z = -侧偏 * 0.14;
          this.头部.rotation.y = 侧偏 * 0.44;
          this.头部.rotation.z = 侧偏 * 0.34;
        }
        break;

      case '急停': {
        // 急刹车甩头脱臼：上身前甩鞭打，颅骨往前弹脱、下巴掉到胸口、身体先压扁再回弹
        const 折晃 = Math.sin(t * 18) * Math.exp(-t * 3.4) * 0.40;
        const 冲压 = Math.exp(-t * 5.2);
        this.躯干.position.y = -0.18;
        this.躯干.rotation.x = -0.18;
        this.躯干.scale.set(1 + 冲压 * 0.16, 1 - 冲压 * 0.15, 1 + 冲压 * 0.10);
        this.上身枢.rotation.x = 0.68 + 折晃;
        this.上身枢.scale.set(0.95, 1 + 冲压 * 0.10, 1.06);
        this.头部.rotation.x = -0.44 + 折晃 * 0.65;
        this.头部.position.z = 0.26 + 冲压 * 0.12;
        this.头部.position.y = 0.84 + 颅弹值;
        this.头部.scale.set(0.92, 0.94, 1.16);
        break;
      }

      case '眩晕': {
        // 软骨醉晕波：骨盆-上身-颅骨三段相位错开画圈，下巴歪斜晃荡
        const w1 = Math.sin(t * 7.2);
        const w2 = Math.sin(t * 7.2 - 0.95);
        const w3 = Math.sin(t * 7.2 - 1.9);
        this.躯干.position.x = w1 * 0.08;
        this.躯干.rotation.y = w1 * 0.28;
        this.躯干.rotation.z = w1 * 0.14;
        this.上身枢.rotation.z = w2 * 0.36;
        this.上身枢.rotation.x = Math.cos(t * 6.5) * 0.22;
        this.头部.position.y = 0.86 + 颅弹值;
        this.头部.position.x = Math.cos(t * 9.5) * 0.08;
        this.头部.position.z = 0.05 + Math.sin(t * 9.5) * 0.08;
        this.头部.rotation.z = w3 * 0.78;
        this.头部.rotation.y = Math.cos(t * 11) * 0.64;
        this.头部.rotation.x = Math.sin(t * 9) * 0.34;
        this.下颌枢.rotation.z = Math.sin(t * 5.5) * 0.20;
        break;
      }

      case '小加速':
      case '中加速':
      case '大加速':
        break;

      case '失控':
        this.躯干.position.y = 0.26 + Math.abs(Math.sin(t * 18)) * 0.10;
        this.躯干.rotation.z = Math.sin(t * 26) * Math.exp(-t * 3.2) * 0.72 + Math.sin(t * 14) * 0.22;
        this.躯干.rotation.x = -0.34 + Math.cos(t * 22) * 0.22;
        this.躯干.scale.set(0.92, 1.12, 0.92);
        this.上身枢.rotation.x = -0.32 + Math.sin(t * 20) * 0.18;
        this.头部.position.y = 0.84 + 颅弹值;
        this.头部.rotation.z = Math.sin(t * 26) * 0.58;
        this.头部.rotation.y = Math.cos(t * 22) * 0.42;
        this.头部.scale.set(0.92, 1.14, 0.94);
        break;

      case '庆祝': {
        const 蹲进 = t < 0.52 ? 平滑阶跃(0.18, 0.52, t) : 1;
        const 节拍 = t >= 0.52 ? ((t - 0.52) / 0.56) % 4 : 0;
        const u = 节拍 % 2;
        const dir = u < 1 ? 1 : -1;
        const s = u < 1 ? u : u - 1;
        const 运晃 = t >= 0.52 ? Math.cos(s * Math.PI) : 1;
        const 律动 = t >= 0.52 ? Math.abs(Math.sin(u * Math.PI)) : 0;
        const 拍压 = t >= 0.52 ? Math.exp(-Math.pow((s - 0.50) / 0.18, 2)) : 0;
        const 转相 = t >= 0.52 ? Math.max(0, Math.min(1, (节拍 - 2.0) / 1.5)) : 0;
        const 转身角 = 平滑阶跃(0, 1, 转相) * Math.PI * 2;
        const 跑幅 = 冲线跑中 ? Math.min(1, 有效速 / 4) : 0;
        const 跑波 = 跑幅 > 0 ? Math.pow(Math.abs(Math.sin(实际相位 - 0.10)), 0.72) * 0.14 * 跑幅 : 0;

        this.躯干.position.y = -0.24 * 蹲进 + 0.06 * 律动 * 蹲进 + 跑波;
        this.躯干.position.x = -dir * 0.18 * 运晃 * 蹲进;
        this.躯干.rotation.x = 0.10 * 跑幅;
        this.躯干.rotation.y = 转身角 + Math.sin(u * Math.PI) * 0.26 * 蹲进;
        this.躯干.scale.set(1 + 拍压 * 0.08 * 蹲进, 1 - 拍压 * 0.08 * 蹲进, 1 + 拍压 * 0.05 * 蹲进);
        this.上身枢.rotation.x = (0.38 + 0.08 * Math.cos(s * Math.PI * 2)) * 蹲进 + 0.08 * 跑幅;
        this.上身枢.rotation.z = dir * 0.20 * 运晃 * 蹲进;
        break;
      }

      case '滞空':
        this.躯干.position.y = (环境?.飞行高度 || 1.14) + Math.sin(t * 4.8) * 0.18;
        this.躯干.rotation.x = -0.24 + Math.sin(t * 4.0) * 0.08;
        this.躯干.scale.set(0.95, 1.07, 0.95);
        this.上身枢.rotation.x = 0.18;
        this.肩左.position.y = 0.56 + Math.sin(t * 4.8 - 0.5) * 0.03;
        this.肩右.position.y = 0.56 + Math.sin(t * 4.8 - 0.5) * 0.03;
        this.头部.position.y = 0.84 + 颅弹值;
        this.头部.rotation.x = 0.16;
        this.头部.rotation.z = Math.sin(t * 5.2) * 0.18;
        break;

      case '左攻击':
      case '右攻击': {
        const 抓期 = 捣抓进 * (1 - 捣拔度);
        const 接期 = 捣插回 * (1 - 捣放手);
        const 回身 = Math.max(抓期, 接期);
        if (跑攻中) {
          const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.10)), 0.72);
          const 滞空高 = Math.min(0.24, 0.16 + (有效速 / 45) * 0.06);
          this.躯干.position.y = -0.05 + 腾空波 * 滞空高;
          this.躯干.rotation.x = 0.12;
          this.躯干.rotation.y = -Math.cos(this.步态相位) * 0.10 + 攻向 * 0.26 * 捣挥包;
          this.躯干.rotation.z = -攻向 * 0.18 * 捣挥包;
          this.上身枢.rotation.x = 0.30 + 0.18 * 捣挥包;
        } else {
          this.躯干.position.y = -0.14 * 捣拔度 * (1 - 捣插回) + 0.07 * 捣挥包 - 0.05 * 捣插震;
          this.躯干.rotation.x = 0.08 * 捣挥包;
          this.躯干.rotation.y = 攻向 * (0.30 * 捣挥包 - 0.16 * 回身);
          this.躯干.rotation.z = -攻向 * 0.22 * 捣挥包 + 攻向 * 0.10 * 回身 + 攻向 * 0.12 * 捣拔震;
          this.上身枢.rotation.x = 0.16 * 回身 + 0.26 * 捣挥包;
        }
        const 拔扯压 = 捣拔震 * 0.10 + 捣插震 * 0.12;
        this.躯干.scale.set(1 + 拔扯压, 1 - 拔扯压 * 0.9, 1 + 拔扯压 * 0.6);
        this.躯干.position.x = 攻向 * 0.24 * 捣挥包 - 攻向 * 0.08 * 回身 + 攻向 * 0.08 * 捣拔震;
        this.上身枢.rotation.y = 攻向 * (-0.30 * 捣脱手 * (1 - 捣挥进) + 0.26 * 捣挥包 - 0.16 * 回身);
        this.上身枢.rotation.z = -攻向 * 0.24 * 捣挥包 + 攻向 * 0.14 * 捣拔度 * (1 - 捣挥包);
        this.头部.position.z = 0.06 + 0.12 * 捣挥包;
        this.头部.position.y = 0.84 + 0.07 * 捣拔震;
        this.头部.rotation.y = 攻向 * (-0.22 * 回身 + 0.34 * 捣挥包);
        this.头部.rotation.x = 0.12 * 回身 - 0.18 * 捣挥包;
        this.头部.rotation.z = -攻向 * 0.20 * 捣挥包 + 攻向 * 0.18 * 捣拔震;
        break;
      }

      case '普通攻击': {
        // 蓄力压紧 -> 暴冲骨拳拉伸 -> 余震回弹
        const 蓄压 = 普攻蓄 * 0.14;
        const 突拉 = 普攻突 * 0.12;
        this.躯干.position.z = -0.24 * 普攻蓄 + 0.66 * 普攻突;
        this.躯干.position.y = -0.14 * 普攻蓄 + 0.05 * 普攻突;
        this.躯干.rotation.y = -0.64 * 普攻蓄 + 0.48 * 普攻突 - 0.10 * 普攻收;
        this.躯干.scale.set(1 + 蓄压 - 突拉 * 0.5, 1 - 蓄压 + 突拉 * 0.4, 1 + 突拉);
        this.上身枢.rotation.x = -0.16 * 普攻蓄 + 0.48 * 普攻突;
        this.头部.position.z = 0.05 + 0.10 * 普攻突;
        this.头部.rotation.x = -0.16 * 普攻突 + 0.10 * 普攻蓄;
        this.头部.rotation.y = 0.44 * 普攻蓄 - 0.30 * 普攻突;
        break;
      }

      case '死亡': {
        // 先屈膝捂胸后晃，再仰面摔平地面、砸地微弹后摊开不动
        const 蓄 = 亡态 ? 亡态.蓄 : 0;
        const 扑摔 = 死亡进度;
        this.躯干.rotation.set(0.18 * 蓄 - 1.46 * 扑摔, 0.12 * 扑摔, -0.08 * 蓄 + 0.08 * 扑摔);
        this.躯干.position.set(0, (-0.12 * 蓄 + 0.24 * 扑摔 + 0.05 * (亡态 ? 亡态.弹 : 0)) * 比例, -0.35 * 比例 * 扑摔);
        this.躯干.scale.set(1 + 死亡弹跳, Math.max(0.76, 1 - 死亡弹跳 * 1.1), 1 + 死亡弹跳 * 0.8);
        this.上身枢.rotation.x = -0.24 * 蓄 + 0.24 * 蓄 * (1 - 扑摔) - 0.06 * 扑摔;
        this.头部.position.y = 0.84 + 0.05 * 死亡弹跳 * 2;
        this.头部.rotation.set(-0.22 * 蓄 + 0.18 * 扑摔, 0.42 * 扑摔, 0.28 * 扑摔);
        break;
      }

      case '吟唱': {
        // 冥火悬骨吟唱：双肩与颅骨微幅脱离悬浮，胸腔深呼吸搏动
        const 悬波 = Math.sin(t * 2.8);
        this.躯干.position.y = 0.16 + 悬波 * 0.055;
        this.上身枢.rotation.x = -0.20 + Math.sin(t * 2.4) * 0.05;
        this.上身枢.rotation.z = Math.sin(t * 2.0) * 0.08;
        this.上身枢.scale.set(1 + 胸弹值 * 0.5, 1 + 0.05 - 胸弹值 * 0.2, 1 + 胸弹值 * 0.5);
        this.肩左.position.y = 0.57 + Math.sin(t * 2.8 - 0.4) * 0.025;
        this.肩右.position.y = 0.57 + Math.sin(t * 2.8 - 0.4) * 0.025;
        this.头部.position.y = 0.84 + 颅弹值;
        this.头部.rotation.x = -0.34;
        this.头部.rotation.z = Math.sin(t * 2.5) * 0.14;
        break;
      }

      case '复活': {
        const 位 = Math.max(0, Math.min(1, 复相));
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          const 弧 = Math.sin(p * Math.PI);
          const 准备 = 平滑阶跃(0.58, 1.0, p);
          const 飞摆 = Math.sin(p * Math.PI * 2) * 弧 * (1 - 准备);
          if (!环境) {
            this.躯干.position.x = -1.55 * (1 - e);
          }
          this.躯干.position.y = (环境 ? 0 : 弧 * 1.50) - 0.075 * 准备;
          this.躯干.scale.set(1 - 0.06 * 弧 * (1 - 准备), 1 + 0.08 * 弧 * (1 - 准备), 1 - 0.04 * 弧 * (1 - 准备));
          this.躯干.rotation.set(-0.16 * 弧 * (1 - 准备) + 0.10 * 准备, 0, 0.16 * 飞摆);
          this.上身枢.rotation.set(-0.10 * 弧 * (1 - 准备) + 0.16 * 准备, 0.14 * 飞摆, 0);
          this.头部.position.y = 0.84 + 0.06 * 弧 * (1 - 准备);
          this.头部.rotation.set(
            0.12 * 弧 * (1 - 准备) - 0.14 * 准备,
            0.22 * 飞摆,
            0.14 * Math.cos(p * Math.PI * 2) * 弧 * (1 - 准备)
          );
          this.下颌枢.rotation.x = 0.14 + 0.42 * 弧;
        } else {
          const u = (位 - 0.68) / 0.32;
          const 蹲 = Math.pow(Math.sin(Math.min(1, u / 0.58) * Math.PI), 1.15);
          const 回正 = 平滑阶跃(0.32, 1.0, u);
          const 弹 = Math.sin(平滑阶跃(0.50, 1.0, u) * Math.PI);
          this.躯干.position.y = -0.075 * (1 - 回正) - 0.15 * 蹲 - 0.10 * 回正;
          this.躯干.scale.set(1 + 0.18 * 蹲, 1 - 0.18 * 蹲, 1 + 0.14 * 蹲);
          this.躯干.rotation.set(0.10 * (1 - 回正) + 0.15 * 蹲, 0, Math.sin(u * Math.PI * 2) * 0.06 * 弹);
          this.上身枢.rotation.set(0.16 * (1 - 回正) + 0.28 * 蹲, 0, 0);
          this.头部.position.y = 0.84 + 0.05 * 弹 - 0.03 * 蹲;
          this.头部.rotation.set(
            -0.14 * (1 - 回正) - 0.16 * 蹲,
            Math.sin(u * Math.PI * 2) * 0.16 * 弹,
            Math.sin(u * Math.PI * 2) * 0.12 * 弹
          );
          this.下颌枢.rotation.x = 0.12 * (1 - 回正) + 0.38 * 蹲 + 0.18 * 弹;
        }
        break;
      }
    }

    // 3. 暴走骷髅专属疯跑 / 倒车后退躯干姿态（骨盆反向扭转 + 步频压弹形变）
    if (是倒车) {
      const 回头向 = 侧偏 < -0.05 ? -1 : 1;
      const 踏波 = Math.abs(Math.sin(this.步态相位));
      this.躯干.position.y += -0.07 + 踏波 * 0.05;
      this.躯干.position.x = -Math.sin(this.步态相位) * 0.05;
      this.躯干.rotation.x = -0.08;
      this.躯干.rotation.y = 回头向 * 0.16 + Math.cos(this.步态相位) * 0.10 + 侧偏 * 0.16;
      this.躯干.rotation.z = -侧偏 * 0.16 + Math.sin(this.步态相位) * 0.05;
      this.上身枢.rotation.x = -0.10;
      this.上身枢.rotation.y = 回头向 * 0.38 - Math.cos(this.步态相位) * 0.12;
    } else if (正在跑动) {
      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.10)), 0.72);
      const 滞空高 = 是大喷 ? 0.34 : 是双喷 ? 0.28 : 是小喷 ? 0.24 : Math.min(0.24, 0.17 + (有效速 / 45) * 0.06);
      this.躯干.position.y += -0.06 + 腾空波 * 滞空高;
      this.躯干.position.x = Math.sin(this.步态相位) * (是大喷 ? 0.04 : 0.075);

      this.躯干.rotation.x = 是大喷 ? 0.28 : 是双喷 ? 0.21 : 是小喷 ? 0.16 : 0.12;
      const 基础前扑 = 0.36 + (有效速 / 58) * 0.10;
      const 冲刺前扑 = 是大喷 ? 0.76 : 是双喷 ? 0.58 : 是小喷 ? 0.48 : 基础前扑;
      this.上身枢.rotation.x = 冲刺前扑 + Math.sin(this.步态相位 * 2 - 0.3) * 0.08;
      this.上身枢.rotation.y = Math.cos(this.步态相位) * (是大喷 ? 0.18 : 0.30);
      if (!是转弯) {
        this.躯干.rotation.y = -Math.cos(this.步态相位) * (是大喷 ? 0.10 : 0.16);
        this.躯干.rotation.z = Math.sin(this.步态相位) * 0.065;
      }
      if (是大喷 || 是双喷) {
        const 拉伸量 = 是大喷 ? 0.12 : 0.07;
        this.上身枢.scale.set(1 - 拉伸量 * 0.45, 1 + 拉伸量, 1 + 拉伸量 * 0.5);
        this.头部.scale.set(1 - 拉伸量 * 0.35, 1 - 拉伸量 * 0.3, 1 + 拉伸量 * 1.15);
      }
      if (this.头部) {
        this.头部.rotation.x = -(this.上身枢.rotation.x * 0.68) + Math.sin(this.步态相位 * 2 - 0.25) * 0.15;
        this.头部.rotation.z += Math.sin(this.步态相位) * (是大喷 ? 0.08 : 0.14);
      }
    }

    // 4. 实时惯性与离心扭摆 + 二阶压缩拉伸
    if (!是起步 && !是捣乱 && !是普攻 && !是复位 && !是死亡 && !是吟唱) {
      const 原始侧倾 = this.躯干.rotation.z + 惯性态.离心甩 * 0.28 - 侧偏 * 0.18 + 惯性态.横震 * 0.14;
      const 侧倾上限 = (是撞车 || 是打晕 || 是转弯) ? 0.52 : 0.34;
      this.躯干.rotation.z = Math.max(-侧倾上限, Math.min(侧倾上限, 原始侧倾));
      this.躯干.rotation.y += Math.max(-0.38, Math.min(0.38, 侧偏 * 0.22 - 惯性态.离心甩 * 0.14));
      this.躯干.rotation.x = Math.max(-0.34, Math.min(0.34, this.躯干.rotation.x + 惯性态.纵拉 * 0.06));
      this.躯干.position.x += Math.max(-0.36, Math.min(0.36, 惯性态.离心甩 * 0.18 + 惯性态.横震 * 0.06));

      this.上身枢.rotation.z += Math.max(-0.36, Math.min(0.36, 惯性态.离心甩 * 0.20 - 侧偏 * 0.12));

      const 压扁Y = Math.max(0.82, Math.min(1.18, 1.0 + 惯性态.垂压 * 0.14 + 胸弹值 * 0.72 - Math.abs(惯性态.离心甩) * 0.05));
      const 挤宽X = Math.max(0.86, Math.min(1.22, 1.0 + (1.0 - 压扁Y) * 0.75 + Math.abs(惯性态.离心甩) * 0.06));
      const 拉长Z = Math.max(0.88, Math.min(1.20, 1.0 + 惯性态.纵拉 * 0.12));
      this.躯干.scale.set(
        this.躯干.scale.x * 挤宽X,
        this.躯干.scale.y * 压扁Y,
        this.躯干.scale.z * 拉长Z
      );
    }

    // 5. 被重创挨打：颅骨弹歪、下巴掉开、骨节散架挤压回弹
    if (重创.激活) {
      this.躯干.rotation.z += -重创.推向 * 0.62 * 重创.包络 + 重创.震波 * 0.32;
      this.躯干.rotation.y += 重创.推向 * 0.85 * 重创.包络;
      this.躯干.position.x += 重创.推向 * 0.36 * 重创.包络;
      this.躯干.scale.set(1 + 重创.扁压 * 0.32, Math.max(0.68, 1 - 重创.扁压 * 0.30), 1 + 重创.扁压 * 0.24);
      this.上身枢.rotation.x += -0.52 * 重创.包络;
      this.上身枢.rotation.z += -重创.推向 * 0.48 * 重创.包络 + 重创.震波 * 0.28;
      if (this.头部) {
        this.头部.position.y = 0.84 + 重创.包络 * 0.40;
        this.头部.rotation.z += 重创.推向 * 0.76 * 重创.包络 + 重创.震波 * 0.56;
        this.头部.rotation.x += -0.52 * 重创.包络;
        this.头部.scale.set(1 + 重创.扁压 * 0.16, 1 - 重创.扁压 * 0.14, 1 + 重创.扁压 * 0.12);
      }
    }

    if (!是死亡) {
      this.躯干.position.y += 胯高 * (1.0 - Math.cos(this.躯干.rotation.x) * Math.cos(this.躯干.rotation.z));
    }
    if (!环境?.是否腾空 && !是飞天 && !是复位飞 && !是死亡) {
      const 中地 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 低侧X = this.躯干.position.x - Math.sign(this.躯干.rotation.z || 1) * 0.60;
      const 侧地 = 获取局部地面高度(低侧X, this.躯干.position.z, 环境);
      const 安全Y = Math.max(中地, 侧地) + Math.abs(Math.sin(this.躯干.rotation.z)) * 0.24;
      if (this.躯干.position.y < 安全Y && !是复位 && (!正在跑动 || 中地 > 0.02)) {
        this.躯干.position.y = Math.max(this.躯干.position.y, 安全Y);
      }
    }

    // 6. 骨臂全套专属动作（加入滞后甩肘、蓄力拉伸拳、飘浮失重甩手）
    if (重创.激活) {
      this.肩左.rotation.set(-1.55 * 重创.包络, 0.3, -1.15 - 重创.震波 * 0.55);
      this.肩右.rotation.set(-1.55 * 重创.包络, -0.3, 1.15 + 重创.震波 * 0.55);
      this.肘左.rotation.set(-0.22, 0, 0);
      this.肘右.rotation.set(-0.22, 0, 0);
    } else if (是死亡) {
      const 蓄 = 亡态 ? 亡态.蓄 : 0;
      this.肩左.rotation.set(-0.78 * (1 - 死亡进度) - 0.45 * 蓄 + 0.18 * 死亡进度, 0.24 + 0.04 * 死亡进度, -0.26 * (1 - 死亡进度) - 0.36 * 蓄 - 1.08 * 死亡进度);
      this.肩右.rotation.set(-0.78 * (1 - 死亡进度) - 0.45 * 蓄 + 0.24 * 死亡进度, -0.24 - 0.04 * 死亡进度, 0.26 * (1 - 死亡进度) + 0.36 * 蓄 + 1.06 * 死亡进度);
      this.肘左.rotation.set(-1.25 * (1 - 死亡进度) - 0.22 * 死亡进度, 0, 0);
      this.肘右.rotation.set(-1.25 * (1 - 死亡进度) - 0.26 * 死亡进度, 0, 0);
    } else if (是吟唱) {
      const 咒摇 = Math.sin(t * 3.2) * 0.18;
      const 咒摆 = Math.cos(t * 3.2) * 0.12;
      this.肩左.rotation.set(-2.62 + 咒摇, 0.24 + 咒摆, -0.38);
      this.肩右.rotation.set(-2.62 - 咒摇, -0.24 - 咒摆, 0.38);
      this.肘左.rotation.set(-0.46 + 咒摆 * 0.8, 0, 0);
      this.肘右.rotation.set(-0.46 - 咒摆 * 0.8, 0, 0);
    } else if (是普攻) {
      this.肩左.rotation.set(-0.92 + 0.24 * 普攻蓄, 0.30, -0.30);
      this.肘左.rotation.set(-1.65, 0, 0);
      this.肩右.rotation.set(0.64 * 普攻蓄 - 1.66 * 普攻突, -0.24 * 普攻突, 0.22);
      this.肘右.rotation.set(-1.68 * (1 - 普攻突 * 0.94), 0, 0);
      // 夸张重拳拉伸变形
      this.肩右.scale.set(1 + 0.10 * 普攻蓄, 1 - 0.14 * 普攻蓄 + 0.48 * 普攻突, 1 + 0.10 * 普攻蓄);
      if (this.拳头右) this.拳头右.scale.setScalar(1 + 0.88 * 普攻突);
    } else if (是复位) {
      const 位 = Math.max(0, Math.min(1, 复相));
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const 弧 = Math.sin(p * Math.PI);
        const 准备 = 平滑阶跃(0.58, 1.0, p);
        const 扑腾 = Math.sin(p * Math.PI * 2.5) * 0.36 * 弧 * (1 - 准备);
        this.肩左.rotation.set(
          -0.78 * (1 - 弧) * (1 - 准备) - 1.35 * 弧 * (1 - 准备) + 扑腾 - 0.68 * 准备,
          0.24 * (1 - 准备) + 0.22 * 准备,
          -0.26 * (1 - 弧) * (1 - 准备) - 0.62 * 弧 * (1 - 准备) - 0.32 * 准备
        );
        this.肩右.rotation.set(
          -0.78 * (1 - 弧) * (1 - 准备) - 1.35 * 弧 * (1 - 准备) - 扑腾 - 0.68 * 准备,
          -0.24 * (1 - 准备) - 0.22 * 准备,
          0.26 * (1 - 弧) * (1 - 准备) + 0.62 * 弧 * (1 - 准备) + 0.32 * 准备
        );
        this.肘左.rotation.set(-1.25 * (1 - 弧) * (1 - 准备) - 0.45 * 弧 * (1 - 准备) - 0.95 * 准备, 0, 0);
        this.肘右.rotation.set(-1.25 * (1 - 弧) * (1 - 准备) - 0.45 * 弧 * (1 - 准备) - 0.95 * 准备, 0, 0);
      } else {
        const u = (位 - 0.68) / 0.32;
        const 蹲 = Math.pow(Math.sin(Math.min(1, u / 0.58) * Math.PI), 1.15);
        const 回正 = 平滑阶跃(0.32, 1.0, u);
        this.肩左.rotation.set(-0.68 * (1 - 回正) + 0.16 * 蹲 - 0.78 * 回正, 0.22 * (1 - 回正) + 0.24 * 回正, -0.32 * (1 - 回正) - 0.28 * 蹲 - 0.26 * 回正);
        this.肩右.rotation.set(-0.68 * (1 - 回正) + 0.16 * 蹲 - 0.78 * 回正, -0.22 * (1 - 回正) - 0.24 * 回正, 0.32 * (1 - 回正) + 0.28 * 蹲 + 0.26 * 回正);
        this.肘左.rotation.set(-0.95 * (1 - 回正) + 0.15 * 蹲 - 1.25 * 回正, 0, 0);
        this.肘右.rotation.set(-0.95 * (1 - 回正) + 0.15 * 蹲 - 1.25 * 回正, 0, 0);
      }
    } else if (是急刹) {
      this.肩左.rotation.set(0.95 + Math.sin(t * 24) * 0.24, -0.2, -0.45);
      this.肩右.rotation.set(0.95 - Math.sin(t * 24) * 0.24, 0.2, 0.45);
      this.肘左.rotation.set(-0.42 + Math.cos(t * 24) * 0.16, 0, 0);
      this.肘右.rotation.set(-0.42 - Math.cos(t * 24) * 0.16, 0, 0);
    } else if (是冲线) {
      // 冲线的骷髅头篮球坐标与双手拍运IK在下方骨盆落位校验后统一精确解算
    } else if (是飞天) {
      this.肩左.rotation.set(-1.45 + Math.sin(t * 10) * 0.30, 0.24, -0.38);
      this.肩右.rotation.set(-1.45 - Math.sin(t * 10) * 0.30, -0.24, 0.38);
      this.肘左.rotation.set(-0.45 + Math.cos(t * 12) * 0.24, 0, 0);
      this.肘右.rotation.set(-0.45 - Math.cos(t * 12) * 0.24, 0, 0);
    } else if (是捣乱) {
      const 持肩 = 攻向 > 0 ? this.肩右 : this.肩左;
      const 持肘 = 攻向 > 0 ? this.肘右 : this.肘左;
      const 持拳 = 攻向 > 0 ? this.拳头右 : this.拳头左;
      const 拆肩 = 攻向 > 0 ? this.肩左 : this.肩右;
      const 拆肘 = 攻向 > 0 ? this.肘左 : this.肘右;
      const 拆拳 = 攻向 > 0 ? this.拳头左 : this.拳头右;

      const 在窝抬 = Math.max(捣抓进 * (1 - 捣拔度), 捣插回 * (1 - 捣放手));
      const 咔哒 = 捣相 > 0.88 ? Math.sin((捣相 - 0.88) * 65) * 0.12 * (1 - 捣放手) : 0;
      拆肩.position.set(-0.56 * 攻向, 0.54, 0.08);
      拆肩.rotation.set(-0.52 * 在窝抬 + 咔哒, 0, 攻向 * (0.68 * 在窝抬) + 咔哒 * 0.6);
      拆肘.rotation.set(-0.58 * 在窝抬 - 0.22 * (1 - 在窝抬), 0, 0);
      拆肩.updateMatrix();
      _atkP1.set(0, -0.30, 0).applyMatrix4(拆肩.matrix);
      _atkQ0.copy(拆肩.quaternion);
      _atkP0.copy(拆肩.position);

      const xHold = 0.56 * 攻向;
      const pStart = _atkP2.set(xHold - 0.04 * 攻向, -0.18, 0.44);
      if (捣相 < 0.14) {
        _atkVPosBlend(pStart, _atkP1, 捣抓进, _ikV1);
      } else if (捣相 < 0.30) {
        _atkVPosBlend(_atkP1, _atkP0.set(0.86 * 攻向, 0.96, 0.22), 捣拔度, _ikV1);
      } else if (捣相 < 0.66) {
        const u = 捣挥进;
        if (u < 0.5) {
          _atkVPosBlend(_atkP0.set(0.86 * 攻向, 0.96, 0.22), _atkP2.set(1.36 * 攻向, 0.58, 0.48), u * 2, _ikV1);
        } else {
          _atkVPosBlend(_atkP0.set(1.36 * 攻向, 0.58, 0.48), _atkP2.set(1.24 * 攻向, 0.46, 0.02), (u - 0.5) * 2, _ikV1);
        }
      } else if (捣相 < 0.72) {
        const w = 平滑阶跃(0.66, 0.72, 捣相);
        _atkVPosBlend(_atkP0.set(1.24 * 攻向, 0.46, 0.02), _atkP2.set(0.86 * 攻向, 0.62, 0.34), w, _ikV1);
      } else if (捣相 < 0.88) {
        const w = 平滑阶跃(0.72, 0.88, 捣相);
        _atkVPosBlend(_atkP0.set(0.86 * 攻向, 0.62, 0.34), _atkP1, w, _ikV1);
      } else {
        _atkVPosBlend(_atkP1, pStart, 捣放手, _ikV1);
      }

      _ikPole.set(0.32 * 攻向, -0.40, -0.86).normalize();
      解算骨臂IK(持肩, 持肘, _ikV1, _ikPole, 0.52, 0.48);

      if (捣脱手 > 0.001 && 持拳) {
        持肩.updateMatrix();
        持肘.updateMatrix();
        持拳.updateMatrix();
        _临时矩阵A.multiplyMatrices(持肩.matrix, 持肘.matrix).multiply(持拳.matrix);
        _atkP2.setFromMatrixPosition(_临时矩阵A);

        const u = 捣挥进;
        if (捣相 < 0.30) {
          _ikV2.set(0.62 * 攻向, 0.86, 0.22).normalize();
        } else if (u < 0.5) {
          _dribV1.set(0.62 * 攻向, 0.86, 0.22);
          _dribV2.set(1.0 * 攻向, 0.08, 0.44);
          _ikV2.lerpVectors(_dribV1, _dribV2, u * 2).normalize();
        } else {
          _dribV1.set(1.0 * 攻向, 0.08, 0.44);
          _dribV2.set(1.0 * 攻向, -0.06, -0.18);
          _ikV2.lerpVectors(_dribV1, _dribV2, (u - 0.5) * 2).normalize();
        }

        const 棒放大 = 1 + 0.54 * 捣挥包;
        _atkQ1.setFromUnitVectors(_dribV4.set(0, -1, 0), _ikV2);
        _dribV3.copy(_atkP2).addScaledVector(_ikV2, -0.28 * 棒放大);

        拆肩.position.lerpVectors(_atkP0, _dribV3, 捣脱手);
        拆肩.quaternion.slerpQuaternions(_atkQ0, _atkQ1, 捣脱手);
        拆肘.rotation.set(-0.58 * 在窝抬 * (1 - 捣脱手) - 0.05 * 捣挥包, 0, 0);
        拆肩.scale.set(1 + 0.22 * 捣挥包, 棒放大, 1 + 0.22 * 捣挥包);
        if (拆拳) 拆拳.scale.setScalar(1 + 0.78 * 捣挥包);
      } else {
        拆肘.rotation.set(-0.58 * 在窝抬 - 0.22 * (1 - 在窝抬) + 咔哒 * 0.5, 0, 0);
      }
    } else if (是打晕) {
      const 肘滞 = Math.sin(t * 7.2 - 1.3) * 0.26;
      this.肩左.rotation.set(-2.22 + Math.sin(t * 7.2) * 0.14, 0.45, -0.35 + 肘滞);
      this.肩右.rotation.set(-2.22 - Math.sin(t * 7.2) * 0.14, -0.45, 0.35 + 肘滞);
      this.肘左.rotation.set(-1.62 + Math.sin(t * 18) * 0.24, 0, 0);
      this.肘右.rotation.set(-1.62 - Math.sin(t * 18) * 0.24, 0, 0);
    } else if (是撞车) {
      this.肩左.rotation.set(-1.25 + Math.sin(t * 23) * 0.92, 0, -1.05);
      this.肩右.rotation.set(-1.25 - Math.sin(t * 19) * 0.92, 0, 1.05);
      this.肘左.rotation.set(-0.35 + Math.cos(t * 23) * 0.25, 0, 0);
      this.肘右.rotation.set(-0.35 - Math.cos(t * 19) * 0.25, 0, 0);
    } else if (是倒车) {
      const 回头向 = 侧偏 < -0.05 ? -1 : 1;
      const 摆 = Math.sin(实际相位);
      // 倒车时一只手向后扶平衡、另一只手护在胸前小心垫步
      if (回头向 > 0) {
        this.肩左.rotation.set(-0.35 - 摆 * 0.24, 0.18, -0.36);
        this.肘左.rotation.set(-0.98 + 摆 * 0.16, 0, 0);
        this.肩右.rotation.set(0.45 + 摆 * 0.36, 0.24, 0.52);
        this.肘右.rotation.set(-0.42 - 摆 * 0.20, 0, 0);
      } else {
        this.肩右.rotation.set(-0.35 + 摆 * 0.24, -0.18, 0.36);
        this.肘右.rotation.set(-0.98 - 摆 * 0.16, 0, 0);
        this.肩左.rotation.set(0.45 - 摆 * 0.36, -0.24, -0.52);
        this.肘左.rotation.set(-0.42 + 摆 * 0.20, 0, 0);
      }
    } else if (是转弯) {
      const 弯向 = Math.sign(侧偏 || 0.001);
      const 倾度 = Math.min(1, Math.abs(侧偏) * 1.45);
      const 摆波 = Math.sin(实际相位) * 0.22;
      if (弯向 > 0) {
        this.肩左.rotation.set(-0.55 + 摆波, 0.2, -1.25 * 倾度 - 0.35);
        this.肘左.rotation.set(-0.45, 0, 0);
        this.肩右.rotation.set(-0.95 * 倾度 - 摆波, -0.2, 0.95 * 倾度 + 0.42);
        this.肘右.rotation.set(-0.28, 0, 0);
      } else {
        this.肩右.rotation.set(-0.55 - 摆波, -0.2, 1.25 * 倾度 + 0.35);
        this.肘右.rotation.set(-0.45, 0, 0);
        this.肩左.rotation.set(-0.95 * 倾度 + 摆波, 0.2, -0.95 * 倾度 - 0.42);
        this.肘左.rotation.set(-0.28, 0, 0);
      }
    } else if (!是起步) {
      if (!正在运动) {
        const 呼吸 = Math.sin(时间 * 2.8);
        this.肩左.rotation.set(-0.78 + 呼吸 * 0.09, 0.24, -0.26 - 呼吸 * 0.03);
        this.肩右.rotation.set(-0.78 + 呼吸 * 0.09, -0.24, 0.26 + 呼吸 * 0.03);
        this.肘左.rotation.set(-1.25 + Math.cos(时间 * 2.8) * 0.10, 0, 0);
        this.肘右.rotation.set(-1.25 + Math.cos(时间 * 2.8) * 0.10, 0, 0);
      } else if (是大喷) {
        const 振 = Math.sin(实际相位 * 2) * 0.14;
        const 肘飘 = Math.cos(实际相位 * 2) * 0.14;
        this.肩左.rotation.set(1.22 + 振, -0.22, -0.54);
        this.肩右.rotation.set(1.22 - 振, 0.22, 0.54);
        this.肩左.scale.set(0.95, 1.14, 0.95);
        this.肩右.scale.set(0.95, 1.14, 0.95);
        this.肘左.rotation.set(-0.24 + 肘飘, 0, 0);
        this.肘右.rotation.set(-0.24 - 肘飘, 0, 0);
      } else {
        const 抓幅 = 是双喷 ? 1.38 : 是小喷 ? 1.18 : Math.max(0.75, Math.min(1.08, 0.78 + (有效速 / 45) * 0.30));
        const 左抓 = Math.sin(实际相位);
        const 右抓 = -左抓;
        const 左滞 = Math.sin(实际相位 - 0.65);
        const 右滞 = -左滞;
        this.肩左.rotation.x = -0.95 - 左抓 * 抓幅;
        this.肩右.rotation.x = -0.95 - 右抓 * 抓幅;
        this.肩左.rotation.z = -0.34 - Math.max(0, 左抓) * 0.24 - 侧偏 * 0.22 + 惯性态.离心甩 * 0.18;
        this.肩右.rotation.z = 0.34 + Math.max(0, 右抓) * 0.24 - 侧偏 * 0.22 + 惯性态.离心甩 * 0.18;
        this.肩左.rotation.y = 0.22 - 左抓 * 0.18;
        this.肩右.rotation.y = -0.22 + 右抓 * 0.18;

        this.肘左.rotation.x = -0.78 + 左滞 * 0.48;
        this.肘右.rotation.x = -0.78 + 右滞 * 0.48;
        this.肘左.rotation.y = 0;
        this.肘右.rotation.y = 0;
        this.肘左.rotation.z = 0;
        this.肘右.rotation.z = 0;
      }
    }

    // 7. 骨腿专属狂野步态与防穿模校验（先混合躯干与上身，保证脚底防穿模基于真实过渡姿态解算）
    if (过渡权 < 1) {
      this.混入过渡(0, 1, 过渡权);
    }
    this.躯干.updateMatrix();

    let 左最高差 = -999;
    let 右最高差 = -999;
    let 左最低Y = 0;
    let 右最低Y = 0;
    let 左地高 = 0;
    let 右地高 = 0;

    const 计算并落位单腿 = (
      腿根: THREE.Group,
      膝盖: THREE.Group,
      脚: THREE.Group,
      单腿相位: number,
      符号: number
    ) => {
      const 躯干俯仰 = this.躯干.rotation.x;
      const 躯干侧倾 = this.躯干.rotation.z;

      腿根.scale.set(1, 1, 1);
      脚.scale.set(1, 1, 1);

      if (是急刹) {
        // 脚跟斜往前死蹬犁地 + 冲击微弹
        const 蹬震 = Math.sin(t * 20) * Math.exp(-t * 4.5) * 0.08;
        腿根.rotation.set(-0.76 + 蹬震, 0, 符号 * 0.16);
        膝盖.rotation.set(0.22 - 蹬震 * 0.6, 0, 0);
        脚.rotation.x = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x) - 0.28;
        脚.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (是死亡) {
        const 跪 = 亡态 ? 亡态.蓄 * 0.45 : 0;
        腿根.rotation.set(-0.32 * (1 - 死亡进度) - 0.10 * 死亡进度 - 跪 * 0.5, 0, 符号 * (0.10 + 0.12 * 死亡进度));
        膝盖.rotation.set(0.62 * (1 - 死亡进度) + 0.18 * 死亡进度 + 跪, 0, 0);
        脚.rotation.set(0.32 * 死亡进度, 0, 0);
      } else if (是吟唱) {
        腿根.rotation.set(-0.14, 0, 符号 * 0.14);
        膝盖.rotation.set(0.28, 0, 0);
        脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (是普攻 && !跑攻中 && !倒车攻) {
        if (符号 < 0) {
          腿根.rotation.set(-0.56 * 普攻突, 0, -0.14);
          膝盖.rotation.set(0.56 * 普攻突, 0, 0);
          脚.rotation.x = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x);
        } else {
          腿根.rotation.set(0.42 * 普攻突, 0, 0.14);
          膝盖.rotation.set(0.24, 0, 0);
          脚.rotation.x = 0.20;
        }
      } else if (是冲线) {
        // 冲线胯下运球双腿：有前进速度时保持外八高抬膝大步狂奔/转身步法，停住时切回节奏分腿垫步
        const 胯进 = t < 0.52 ? 平滑阶跃(0.18, 0.52, t) : 1;
        const 跑幅 = 冲线跑中 ? Math.min(1, 有效速 / 4) : 0;
        const 节拍 = t >= 0.52 ? ((t - 0.52) / 0.56) % 4 : 0;
        const 跨步偏 = t >= 0.52 ? Math.cos((节拍 % 2) * Math.PI) * 胯进 : 胯进;

        // 让跑步迈腿节拍与胯下运球换手严格同相：左脚迈起时球从左往右穿裆，右脚迈起时球从右往左穿裆
        const 跑态相 = ((t - 0.52) / 0.56) * Math.PI + Math.PI * 0.5 + (符号 < 0 ? 0 : Math.PI);
        const rs = Math.sin(跑态相);
        const rc = Math.cos(跑态相);
        const 摆 = (rs * 0.94 - rc * 0.26) / 0.98;
        const 跑大腿 = 摆 >= 0 ? -(摆 * (1.16 - 0.18 * 摆)) * 1.02 - 0.16 : (-摆) * 0.42 - 0.16;
        const 跑屈膝 =
          0.30 +
          Math.pow(Math.max(0, Math.sin(跑态相 + 0.54)), 0.82) * 0.86 +
          Math.max(0, -rc) * Math.exp(-Math.pow(rs / 0.45, 2)) * 0.24 +
          (摆 < -0.12 ? Math.pow((-摆 - 0.12) / 0.88, 1.0) * 0.54 : 0);
        const 跑脚踝 = -(躯干俯仰 + 跑大腿 + 跑屈膝) * Math.max(0.25, Math.max(0, -rc)) + 0.34 * Math.max(0, -摆);

        const 静大腿 = -0.62 * 胯进 - 0.22 * (-符号 * 跨步偏) - 0.12 * (1 - 胯进);
        const 静屈膝 = 0.98 * 胯进 + 0.22 * (-符号 * 跨步偏) + 0.24 * (1 - 胯进);
        const 静脚踝 = -(躯干俯仰 + 静大腿 + 静屈膝);

        腿根.rotation.set(
          静大腿 * (1 - 跑幅) + 跑大腿 * 跑幅,
          符号 * 0.18,
          符号 * (0.18 + 0.18 * 胯进) - 侧偏 * 0.18
        );
        膝盖.rotation.set(静屈膝 * (1 - 跑幅) + 跑屈膝 * 跑幅, 0, 0);
        脚.rotation.x = 静脚踝 * (1 - 跑幅) + 跑脚踝 * 跑幅;
        脚.rotation.z = -(躯干侧倾 + 腿根.rotation.z);
      } else if (是飞天) {
        // 仰飘踩空气单车
        const 蹬空 = Math.sin(t * 12 + 符号 * Math.PI * 0.5);
        腿根.rotation.set(-0.52 + 蹬空 * 0.58, 0, 符号 * 0.16);
        膝盖.rotation.set(0.75 + Math.cos(t * 12 + 符号 * Math.PI * 0.5) * 0.52, 0, 0);
        脚.rotation.set(0.28 + 蹬空 * 0.25, 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (是复位) {
        const 位 = Math.max(0, Math.min(1, 复相));
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const 弧 = Math.sin(p * Math.PI);
          const 准备 = 平滑阶跃(0.58, 1.0, p);
          const 踏空 = 符号 * Math.sin(p * Math.PI * 2.5) * 0.30 * 弧 * (1 - 准备);
          腿根.rotation.set(-0.36 * (1 - 准备) + 踏空 - 0.34 * 准备, 符号 * 0.12 * (1 - 准备), 符号 * 0.10);
          膝盖.rotation.set(0.68 * (1 - 准备) + 0.64 * 准备 - 踏空 * 0.35, 0, 0);
          const 踏地平 = -(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x);
          脚.rotation.set(0.18 * 弧 * (1 - 准备) + 踏地平 * (1 - 弧 * (1 - 准备)), 0, -(躯干侧倾 + 腿根.rotation.z));
        } else {
          const u = (位 - 0.68) / 0.32;
          const 蹲 = Math.pow(Math.sin(Math.min(1, u / 0.58) * Math.PI), 1.15);
          const 回正 = 平滑阶跃(0.32, 1.0, u);
          腿根.rotation.set(
            -0.34 * (1 - 回正) - 0.32 * 蹲 - 0.36 * 回正,
            符号 * 0.12 * 回正,
            符号 * 0.10
          );
          膝盖.rotation.set(0.64 * (1 - 回正) + 0.54 * 蹲 + 0.68 * 回正, 0, 0);
          脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        }
      } else if (是捣乱 && !跑攻中 && !倒车攻) {
        // 原地站定捣乱：宽步弓步踩实挥击，不僵直罚站
        const 抓跨 = Math.max(捣抓进 * (1 - 捣拔度), 捣插回 * (1 - 捣放手));
        if (符号 === 攻向) {
          腿根.rotation.set(-0.58 * 捣挥包 - 0.34 * 抓跨 - 0.26, 0, 符号 * (0.22 + 0.26 * 捣挥包));
          膝盖.rotation.set(0.86 * 捣挥包 + 0.52 * 抓跨 + 0.44, 0, 0);
          脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        } else {
          腿根.rotation.set(0.24 * 捣挥包 - 0.28 * 抓跨 - 0.22, 0, -攻向 * 0.16);
          膝盖.rotation.set(0.38 + 0.28 * 抓跨, 0, 0);
          脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        }
      } else if (是打晕) {
        // 双腿软绵绵画圈发抖
        腿根.rotation.set(-0.28 + Math.sin(t * 14 + 符号) * 0.24, 0, 符号 * (0.14 + Math.cos(t * 14) * 0.10));
        膝盖.rotation.set(0.58 + Math.sin(t * 18 + 符号) * 0.22, 0, 0);
        脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (是撞车) {
        // 空中撇开呈大字乱踢
        腿根.rotation.set(-0.42 + Math.sin(t * 24 + 符号 * 2) * 0.62, 0, 符号 * 0.56);
        膝盖.rotation.set(0.45 + Math.abs(Math.cos(t * 20 + 符号)) * 0.45, 0, 0);
        脚.rotation.set(0.32, 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (正在腿退) {
        const s = Math.sin(单腿相位);
        const c = Math.cos(单腿相位);
        const 大腿角 = s * 0.48 - 0.08;
        const 抬膝摆 = Math.pow(Math.max(0, c), 0.78) * 0.82;
        const 屈膝 = 0.28 + 抬膝摆;
        const 撑地权 = 平滑阶跃(-0.25, 0.35, -c);
        const 脚平 = -(躯干俯仰 + 大腿角 + 屈膝);
        const 脚摆 = 0.26 * Math.max(0, c);
        const 脚踝角 = 脚平 * 撑地权 + 脚摆 * (1 - 撑地权);

        腿根.rotation.set(大腿角, 符号 * 0.10, -侧偏 * 0.14 + 符号 * 0.12);
        膝盖.rotation.set(屈膝, 0, 0);
        脚.rotation.set(脚踝角, 0, -(躯干侧倾 + 腿根.rotation.z));
      } else if (!是起步) {
        if (!正在运动) {
          // 鬼祟半蹲站姿（随呼吸与重心微移微屈膝，脚底始终贴实地面）
          const 呼吸 = Math.sin(时间 * 2.8);
          const 屈调 = 呼吸 * 0.03 + 符号 * Math.sin(时间 * 1.4) * 0.035;
          腿根.rotation.set(-0.36 - 屈调, 符号 * 0.12, 符号 * 0.10);
          膝盖.rotation.set(0.68 + 屈调 * 1.7, 0, 0);
          脚.rotation.set(-(躯干俯仰 + 腿根.rotation.x + 膝盖.rotation.x), 0, -(躯干侧倾 + 腿根.rotation.z));
        } else {
          // 暴走骷髅外八高抬膝 + 后甩踢小腿鬼步狂奔
          const 幅倍 = Math.max(0.84, Math.min(1.16, (this.参数.奔跑幅度 || 1.1) / 1.1));
          const 前摆高 = (是大喷 ? 1.62 : 是双喷 ? 1.54 : 是小喷 ? 1.48 : Math.min(1.46, 1.32 + (有效速 / 45) * 0.14)) * 幅倍;
          const 后蹬幅 = 是大喷 ? 0.62 : 是双喷 ? 0.54 : 是小喷 ? 0.48 : Math.min(0.45, 0.34 + (有效速 / 45) * 0.10);
          const 折膝幅 = 是大喷 ? 1.12 : 加速中 ? 1.04 : 0.96;

          const s = Math.sin(单腿相位);
          const c = Math.cos(单腿相位);
          const 摆 = (s * 0.94 - c * 0.28) / 0.98;

          const 大腿角 = 摆 >= 0 ? -(摆 * (1.24 - 0.20 * 摆)) * 前摆高 - 0.08 : (-摆) * 后蹬幅 - 0.08;
          const 折膝期 = Math.pow(Math.max(0, Math.sin(单腿相位 + 0.56)), 0.82) * 折膝幅;
          const 落地缓膝 = Math.max(0, -c) * Math.exp(-Math.pow(s / 0.45, 2)) * 0.32;
          const 蹬期挑起 = 摆 < -0.12 ? Math.pow((-摆 - 0.12) / 0.88, 1.0) * 0.72 : 0;
          const 屈膝 = 0.20 + 折膝期 + 落地缓膝 + 蹬期挑起;

          const 前迈勾权 = 平滑阶跃(-0.15, 0.42, 摆);
          const 后伸顺权 = 平滑阶跃(-0.28, -0.88, 摆);
          const 撑地贴权 = Math.max(0, -c) * (1 - 前迈勾权) * (1 - 后伸顺权);
          const 脚X_前勾 = -0.28 - 0.16 * Math.max(0, 摆);
          const 脚X_后顺 = 0.88;
          const 脚X_撑平 = Math.max(-0.44, Math.min(-0.06, -(躯干俯仰 + 大腿角 + 屈膝) + 0.06));
          const 脚X_基础 = 脚X_前勾 * 前迈勾权 + 脚X_后顺 * 后伸顺权 + (-0.12) * Math.max(0, 1 - 前迈勾权 - 后伸顺权);
          const 脚踝角 = 脚X_基础 * (1 - 撑地贴权) + 脚X_撑平 * 撑地贴权;

          // 外八字甩腿感 + 大喷高速拉伸微变
          const 外甩角 = 符号 * (0.14 + Math.max(0, -大腿角 - 0.25) * 0.15);
          腿根.rotation.set(大腿角, 符号 * 0.12, -侧偏 * 0.20 + 外甩角);
          膝盖.rotation.set(屈膝, 0, 0);
          脚.rotation.set(脚踝角, 0, -(躯干侧倾 + 腿根.rotation.z));
          if (是大喷 && 摆 > 0.2) {
            腿根.scale.set(0.95, 1 + 0.08 * 摆, 0.95);
          }
        }
      }

      if (过渡权 < 1) {
        const 腿基 = 符号 < 0 ? 2 : 5;
        this.混入过渡(腿基, 腿基 + 2, 过渡权);
      }

      腿根.updateMatrix();
      膝盖.updateMatrix();
      脚.updateMatrix();
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, 腿根.matrix).multiply(膝盖.matrix).multiply(脚.matrix);

      _临时向量.set(0, 0, -0.22).applyMatrix4(_临时矩阵A);
      const 跟x = _临时向量.x;
      const 跟y = _临时向量.y;
      const 跟z = _临时向量.z;
      _临时向量2.set(0, 0, 0.05).applyMatrix4(_临时矩阵A);
      const 中y = _临时向量2.y;
      _临时向量3.set(0, 0, 0.34).applyMatrix4(_临时矩阵A);
      const 尖x = _临时向量3.x;
      const 尖y = _临时向量3.y;
      const 尖z = _临时向量3.z;

      const 最低Y = Math.min(跟y, 中y, 尖y);
      const 地面高 = Math.max(获取局部地面高度(跟x, 跟z, 环境), 获取局部地面高度(尖x, 尖z, 环境));
      return { 最低Y, 地面高, 差值: 地面高 + 0.008 - 最低Y };
    };

    const 左测 = 计算并落位单腿(this.腿左, this.小腿左, this.鞋左, 实际相位, -1);
    const 右测 = 计算并落位单腿(this.腿右, this.小腿右, this.鞋右, 实际相位 + Math.PI, 1);
    左最低Y = 左测.最低Y;
    左地高 = 左测.地面高;
    左最高差 = 左测.差值;
    右最低Y = 右测.最低Y;
    右地高 = 右测.地面高;
    右最高差 = 右测.差值;

    if (!环境?.是否腾空 && !是飞天 && !是复位飞 && !是死亡) {
      const 最小防穿差 = Math.max(左最高差, 右最高差);
      const 腾空兜底 = 正在腿跑 || 正在腿退 || 是撞车
        ? Math.max(左地高, 右地高)
        : -999;
      const 目标撑差 = Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = Math.max(this.平滑支撑Y, 最小防穿差 - 0.004);
      this.躯干.position.y += 终抬;
      左最低Y += 终抬;
      右最低Y += 终抬;
      this.躯干.updateMatrix();
    } else if (是复位飞) {
      this.平滑支撑Y *= Math.exp(-20 * dt);
    }

    // 冲线绝活：在纯转身偏航基准系下大开大合两段纯直线砸地V字反弹 + 颅骨高速自旋翻滚！
    if (是冲线) {
      this.上身枢.updateMatrix();
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, this.上身枢.matrix);
      _dribMatInv.copy(_临时矩阵A).invert();

      const 冲线拍长 = 0.56;
      const 节拍 = t >= 0.52 ? ((t - 0.52) / 冲线拍长) % 4 : 0;
      const 转相 = t >= 0.52 ? Math.max(0, Math.min(1, (节拍 - 2.0) / 1.5)) : 0;
      const 纯转身角 =
        平滑阶跃(0, 1, 转相) * Math.PI * 2 +
        Math.max(-0.38, Math.min(0.38, 侧偏 * 0.22 - 惯性态.离心甩 * 0.14));
      const cy = Math.cos(纯转身角);
      const sy = Math.sin(纯转身角);
      const 地面基高 = 获取局部地面高度(this.躯干.position.x, this.躯干.position.z, 环境);
      const 转体域转世界 = (v: THREE.Vector3) => {
        const lx = v.x;
        const lz = v.z;
        v.x = lx * cy + lz * sy;
        v.y = 地面基高 + v.y;
        v.z = -lx * sy + lz * cy;
      };

      // 默认附着颈部时头心在模型坐标的位置
      _dribV4.set(0, 0.84 + 0.28, 0.05 + 0.02).applyMatrix4(_临时矩阵A);

      if (t < 0.52) {
        const 抓 = 平滑阶跃(0.0, 0.14, t);
        const 拔 = 平滑阶跃(0.14, 0.30, t);
        const 降 = 平滑阶跃(0.28, 0.52, t);
        // 拔离颈椎 -> 大幅度甩进高举左手准备暴拍 (-1.12, 1.44, 0.26)
        _atkP0.copy(_dribV4).add(_dribV1.set(0, 0.26 * 拔, 0.08 * 拔));
        _atkP1.set(-1.12, 1.44, 0.26);
        转体域转世界(_atkP1);
        _dribV1.lerpVectors(_atkP0, _atkP1, 降);
        if (降 > 0 && 降 < 1) _dribV1.y += Math.sin(降 * Math.PI) * 0.14;

        // 双手从体前 -> 扶住头骨太阳穴抬离 -> 左手压顶、右手摆到右侧高位接应
        _atkP2.copy(_dribV1).add(_dribV2.set(-0.28 * (1 - 降), 0.04 * (1 - 降) + 0.28 * 降, 0.04 * (1 - 降)));
        _dribV2.set(-0.42, 1.32, 0.36);
        转体域转世界(_dribV2);
        _dribV2.lerp(_atkP2, 抓);

        _atkP2.copy(_dribV1).add(_dribV3.set(0.28, 0.04, 0.04));
        _dribV3.set(0.42, 1.32, 0.36);
        转体域转世界(_dribV3);
        _dribV3.lerp(_atkP2, 抓);
        _atkP0.set(1.06, 1.38, 0.26);
        转体域转世界(_atkP0);
        _dribV3.lerp(_atkP0, 降);

        _atkE.set(0.22 * 降, 0.18 * Math.sin(拔 * Math.PI), 0);
        _atkQ0.setFromEuler(_atkE);
        _dribQ.setFromAxisAngle(_ikUp.set(0, 1, 0), 纯转身角);
        _atkQ0.premultiply(_dribQ);
        this.头部.scale.set(1, 1, 1);
      } else {
        const u = 节拍 % 2;
        const dir = u < 1 ? 1 : -1;
        const s = u < 1 ? u : u - 1;
        const 转波 = Math.sin(转相 * Math.PI);
        const zSide = 0.26 + 0.10 * 转波;
        const zMid = 0.20 + 0.10 * 转波;

        // 大幅度两段纯直线V字折返：高位出手 (-1.12, 1.44) -> 地面狠砸 (0, 0.46) -> 高位接球 (+1.12, 1.44)
        _atkP0.set(-dir * 1.12, 1.44, zSide);
        _atkP1.set(0, 0.46, zMid);
        _atkP2.set(dir * 1.12, 1.44, zSide);
        if (s < 0.5) {
          const 落程 = Math.pow(s * 2, 1.24);
          _dribV1.lerpVectors(_atkP0, _atkP1, 落程);
        } else {
          const 弹程 = 1 - Math.pow((1 - s) * 2, 1.24);
          _dribV1.lerpVectors(_atkP1, _atkP2, 弹程);
        }

        // 触地瞬间压缩回弹 + 持续高速水平自旋 + 每拍按运球方向整圈360°翻滚！
        const 触地扁 = Math.exp(-Math.pow((s - 0.50) / 0.10, 2));
        this.头部.scale.set(1 + 0.14 * 触地扁, 1 - 0.16 * 触地扁, 1 + 0.14 * 触地扁);
        _atkQ0.setFromAxisAngle(_ikX.set(1, 0, 0), 0.22);
        _atkQ1.setFromAxisAngle(_ikUp.set(0, 1, 0), (t - 0.52) * 13.0);
        _atkQ0.premultiply(_atkQ1);
        _atkQ1.setFromAxisAngle(_ikZ.set(0, 0, 1), -dir * s * Math.PI * 2);
        _atkQ0.premultiply(_atkQ1);
        _dribQ.setFromAxisAngle(_ikUp.set(0, 1, 0), 纯转身角);
        _atkQ0.premultiply(_dribQ);

        // 发球手大幅下压甩球后收至高位，接球手从对侧高位迎球捞住（全程留足IK伸展余量不拉直）
        const 压权 = 1 - 平滑阶跃(0.10, 0.26, s);
        const 接权 = 平滑阶跃(0.70, 0.90, s);
        _atkP0.set(_dribV1.x, _dribV1.y + 0.28, _dribV1.z); // 球顶掌拍点
        _atkP1.set(-dir * 1.06, 1.38, zSide); // 发球手收回待机点
        _atkP2.set(dir * 1.06, 1.38 - Math.sin(s * Math.PI) * 0.18, zSide - Math.sin(s * Math.PI) * 0.04); // 接球手迎球下沉点

        if (dir > 0) {
          _dribV2.lerpVectors(_atkP1, _atkP0, 压权);
          _dribV3.lerpVectors(_atkP2, _atkP0, 接权);
        } else {
          _dribV3.lerpVectors(_atkP1, _atkP0, 压权);
          _dribV2.lerpVectors(_atkP2, _atkP0, 接权);
        }

        转体域转世界(_dribV1);
        转体域转世界(_dribV2);
        转体域转世界(_dribV3);
      }

      // 转换世界头心到上身枢局部空间（确保无论弯腰/跑跳/转身/自旋翻滚，脑袋刚好弹地不穿地）
      _dribMatInv.decompose(_atkP0, _dribQ, _atkScale);
      this.头部.quaternion.copy(_dribQ).multiply(_atkQ0);
      _dribV1.applyMatrix4(_dribMatInv);
      _atkP1.set(0, 0.28 * this.头部.scale.y, 0.02 * this.头部.scale.z).applyQuaternion(this.头部.quaternion);
      this.头部.position.copy(_dribV1).sub(_atkP1);

      // 转换双手目标点到上身枢局部空间并运行精确双骨IK拍运
      _dribV2.applyMatrix4(_dribMatInv);
      _ikPole.set(-0.35, -0.45, -0.82).normalize();
      解算骨臂IK(this.肩左, this.肘左, _dribV2, _ikPole, 0.52, 0.48);

      _dribV3.applyMatrix4(_dribMatInv);
      _ikPole.set(0.35, -0.45, -0.82).normalize();
      解算骨臂IK(this.肩右, this.肘右, _dribV3, _ikPole, 0.52, 0.48);
    }

    if (过渡权 < 1) {
      this.混入过渡(8, 17, 过渡权);
    }
    this.拷贝快照(this.上帧终态, 0, 17);
    this.已采首帧 = true;

    if (this.漂移触点组[0]) {
      const 左着地 = !环境?.是否腾空 && !是飞天 && !是复位飞 && !是撞车 && !是死亡 && !是吟唱 && ((!正在腿跑 && !正在腿退 && !是捣乱) || (左最低Y - 左地高) < 0.07);
      this.漂移触点组[0].贴地 = 左着地;
    }
    if (this.漂移触点组[1]) {
      const 右着地 = !环境?.是否腾空 && !是飞天 && !是复位飞 && !是撞车 && !是死亡 && !是吟唱 && ((!正在腿跑 && !正在腿退 && !是捣乱) || (右最低Y - 右地高) < 0.07);
      this.漂移触点组[1].贴地 = 右着地;
    }

    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    const _模型逆四元数 = _临时逆四元数.copy(_临时模型四元数).invert();
    const _当前后移向量 = _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.4);
        const 额外后飘 = 速度 < 8 ? 10 : 1.8;
        g.世界坐标.addScaledVector(g.后移方向, 额外后飘 * 增量);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        _临时向量.y = Math.max(0.01, _临时向量.y);

        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_模型逆四元数).multiply(g.世界四元数);
        g.mesh.visible = true;
        g.材质骨.opacity = 渐隐 * 0.45;
        g.材质火.opacity = 渐隐 * 0.36;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = !是倒车 && (有效速 > 10 || 是大喷 || 是双喷 || 是小喷);
    const 采样阈值 = 是大喷 ? 0.016 : 是双喷 ? 0.022 : 是小喷 ? 0.030 : 0.038;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 采样阈值) {
        this.残影采样计时 = 0;
        const 采样脚 = Math.floor(时间 * 26) % 2 === 0 ? this.鞋左 : this.鞋右;
        if (采样脚) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          采样脚.updateWorldMatrix(true, false);
          采样脚.getWorldPosition(可用.世界坐标);
          采样脚.getWorldQuaternion(可用.世界四元数);
          可用.后移方向.copy(_当前后移向量);
          可用.存活时间 = 0;
          可用.寿命 = 0.24 + Math.min(0.12, (有效速 / 60) * 0.12);
        }
      }
    }

    for (const g of this.全身残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.5);
        const 后飘速度 = 有效速 < 8 ? 14 : 有效速 < 30 ? 5.5 : 2.5;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_模型逆四元数).multiply(g.世界四元数);

        const 缩减 = 1.0 - 进度 * 0.10;
        g.mesh.scale.set(
          (g.生成缩放.x / Math.max(0.1, this.模型组.scale.x)) * 缩减,
          (g.生成缩放.y / Math.max(0.1, this.模型组.scale.y)) * 缩减,
          (g.生成缩放.z / Math.max(0.1, this.模型组.scale.z)) * 缩减
        );

        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 全身残影触发 = 是大喷 || 是双喷 || 是小喷;
    const 全身采样间隔 = 是大喷 ? 0.016 : 是双喷 ? 0.022 : 0.032;
    if (全身残影触发) {
      this.全身残影计时 += 增量;
      if (this.全身残影计时 >= 全身采样间隔) {
        this.全身残影计时 = 0;
        const 可用 =
          this.全身残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.全身残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        可用.躯干.position.copy(this.躯干.position);
        可用.躯干.rotation.copy(this.躯干.rotation);
        可用.躯干.scale.copy(this.躯干.scale);
        可用.上身枢.position.copy(this.上身枢.position);
        可用.上身枢.rotation.copy(this.上身枢.rotation);
        可用.上身枢.scale.copy(this.上身枢.scale);
        可用.头部.position.copy(this.头部.position);
        可用.头部.rotation.copy(this.头部.rotation);
        可用.头部.scale.copy(this.头部.scale);
        可用.肩左.position.copy(this.肩左.position);
        可用.肩左.rotation.copy(this.肩左.rotation);
        可用.肘左.rotation.copy(this.肘左.rotation);
        可用.肩右.position.copy(this.肩右.position);
        可用.肩右.rotation.copy(this.肩右.rotation);
        可用.肘右.rotation.copy(this.肘右.rotation);
        可用.腿左.quaternion.copy(this.腿左.quaternion);
        可用.小腿左.rotation.copy(this.小腿左.rotation);
        可用.鞋左.rotation.copy(this.鞋左.rotation);
        可用.腿右.quaternion.copy(this.腿右.quaternion);
        可用.小腿右.rotation.copy(this.小腿右.rotation);
        可用.鞋右.rotation.copy(this.鞋右.rotation);

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_当前后移向量, 0.35);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_当前后移向量);
        可用.生成缩放.copy(this.模型组.scale);

        可用.材质.color.setHex(是大喷 ? 0xff4500 : 是双喷 ? 0xf97316 : 0xfacc15);
        可用.初始透明度 = 是大喷 ? 0.44 : 是双喷 ? 0.38 : 0.24;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 是双喷 ? 0.19 : 0.15;
      }
    }
  }
}
