import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  _临时模型四元数,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存肥蛆纹理: THREE.CanvasTexture | null = null;
function 获取肥蛆表皮纹理(): THREE.CanvasTexture {
  if (缓存肥蛆纹理) return 缓存肥蛆纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // U方向(0..512)：0和512为背部中线（隐约可见半透明内脏暗线），256为贴地乳白肚皮
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#e3d5b2');
  grad.addColorStop(0.08, '#f1e7c9');
  grad.addColorStop(0.28, '#faf4e0');
  grad.addColorStop(0.5, '#fffdf4');
  grad.addColorStop(0.72, '#faf4e0');
  grad.addColorStop(0.92, '#f1e7c9');
  grad.addColorStop(1.0, '#e3d5b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // V方向(0..512)：18道清晰肉环深沟与微细表皮肉褶
  const 段高 = 512 / 18;
  for (let s = 0; s < 18; s++) {
    const gy = s * 段高;
    const 沟渐 = ctx.createLinearGradient(0, gy, 0, gy + 段高);
    沟渐.addColorStop(0.0, 'rgba(155, 118, 72, 0.34)');
    沟渐.addColorStop(0.14, 'rgba(185, 145, 95, 0.10)');
    沟渐.addColorStop(0.45, 'rgba(255, 255, 255, 0.22)');
    沟渐.addColorStop(0.86, 'rgba(185, 145, 95, 0.10)');
    沟渐.addColorStop(1.0, 'rgba(155, 118, 72, 0.34)');
    ctx.fillStyle = 沟渐;
    ctx.fillRect(0, gy, 512, 段高);
  }
  // 细密横纹肌理
  for (let y = 0; y < 512; y += 7) {
    ctx.fillStyle = y % 14 === 0 ? 'rgba(165, 132, 82, 0.08)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, y, 512, 2);
  }
  // 湿润黏液高光斑点（确定性伪随机分布）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 84; i++) {
    const rx = ((i * 197 + 43) % 512);
    const ry = ((i * 313 + 79) % 512);
    const rw = 4 + (i % 7) * 1.4;
    const rh = 2 + (i % 4) * 1.1;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  缓存肥蛆纹理 = new THREE.CanvasTexture(canvas);
  缓存肥蛆纹理.wrapS = THREE.RepeatWrapping;
  缓存肥蛆纹理.wrapT = THREE.ClampToEdgeWrapping;
  缓存肥蛆纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存肥蛆纹理;
}

export class 白色大肥蛆模型 extends 基类模型 {
  private 蛆体组: THREE.Group = new THREE.Group();
  private 骨架根骨: THREE.Bone = new THREE.Bone();
  private 蛆体网格: THREE.SkinnedMesh | null = null;
  private 骨架: THREE.Skeleton | null = null;
  private 躯干总长 = 3.42;
  private 脊柱骨数 = 22;

  private 脊柱节点: {
    脊柱骨: THREE.Bone;
    肉肌骨: THREE.Bone;
    u: number;
    基准半径: number;
    计算X: number;
    计算Y: number;
    计算Z: number;
    缩放X: number;
    缩放Y: number;
    骨桥高: number;
  }[] = [];

  private 左口钩: THREE.Group | null = null;
  private 右口钩: THREE.Group | null = null;
  private 大嘴: THREE.Mesh | null = null;
  private 眼左: THREE.Mesh | null = null;
  private 眼右: THREE.Mesh | null = null;
  private 前粘液垫: THREE.Mesh | null = null;
  private 后粘液垫: THREE.Mesh | null = null;
  private 波相 = 0;
  private 转向历史 = new Float32Array(64);
  private 转向时间历史 = new Float32Array(64);
  private 历史头指针 = 0;
  private 累时 = 0;
  private 历史已初始化 = false;

  // 预分配临时数学对象，避免每帧产生垃圾回收
  private readonly _临时方向 = new THREE.Vector3();
  private readonly _临时前向向量 = new THREE.Vector3();
  private readonly _临时后向向量 = new THREE.Vector3();
  private readonly _临时逆模型四元数 = new THREE.Quaternion();
  private readonly _节距Z数组 = new Float32Array(22);
  private readonly _原始X = new Float32Array(22);
  private readonly _原始Z = new Float32Array(22);
  private readonly _节点离心倾角 = new Float32Array(22);
  private readonly _节点甩肉偏 = new Float32Array(22);
  private 惯性 = new 角色惯性器();
  private 甩尾弹簧 = new 二阶惯性弹簧();

  // 预览用局部屎块喷射池（仅在未传赛车环境时激活，赛场中由世界空间粒子系统接管）
  private 预览屎块池: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    life: number;
    maxLife: number;
  }[] = [];
  private 预览屎发射计时 = 0;

  // 世界空间向后拖尾的奶油白分段残影池（直接采样骨骼弯曲姿态）
  private 残影队列: {
    mesh: THREE.Group;
    节列表: THREE.Mesh[];
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('maggot', '白色大肥蛆', '');
    this.参数 = { 肥硕度: 1.0, 蠕动幅度: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '肥硕度', 名称: '肥胖程度', 类型: '数字', 最小值: 0.75, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '蠕动幅度', 名称: '肌肉伸缩劲', 类型: '数字', 最小值: 0.5, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  private 计算轮廓半径(u: number, 胖: number): number {
    // 0 = 尖头口器，0.58 = 最肥重腹部，1 = 钝圆肥屁股
    let r = 0;
    if (u < 0.04) {
      r = 0.06 + (u / 0.04) * 0.18;
    } else if (u < 0.22) {
      const t = (u - 0.04) / 0.18;
      r = 0.24 + Math.pow(Math.sin(t * Math.PI * 0.5), 0.82) * 0.36;
    } else if (u < 0.78) {
      const t = (u - 0.22) / 0.56;
      r = 0.60 + Math.sin(t * Math.PI) * 0.15;
    } else if (u < 0.965) {
      const t = (u - 0.78) / 0.185;
      r = 0.60 - Math.pow(t, 1.55) * 0.22;
    } else {
      const t = (u - 0.965) / 0.035;
      r = 0.38 * Math.sqrt(Math.max(0, 1.0 - t * t));
    }
    return Math.max(0.015, r * 胖);
  }

  构建() {
    this.蛆体组 = new THREE.Group();
    this.模型组.add(this.蛆体组);

    const 胖 = this.参数.肥硕度 || 1.0;
    const 骨数 = this.脊柱骨数;
    const 总长 = this.躯干总长;

    // 湿润粘滞、半透脂肪光泽的奶油白蛆皮物理材质
    const 蛆皮材质 = new THREE.MeshPhysicalMaterial({
      map: 获取肥蛆表皮纹理(),
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.19,
      metalness: 0.01,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      sheen: 0.35,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffe6cc),
    });
    const 节缝浅粉材 = new THREE.MeshStandardMaterial({
      color: 0xe6caa0,
      roughness: 0.35,
      metalness: 0.02,
    });
    const 黏液垫材质 = new THREE.MeshPhysicalMaterial({
      color: 0xf7f2de,
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const 口钩黑甲材 = 光滑着色(0x141210);
    const 腮红粉 = 光滑着色(0xf4989c);
    const 口腔暗红 = 粗糙着色(0x4a1215);

    // 1. 构造高密度连续软体几何（18道雕刻肉环、贴地扁腹、深节间折痕、4骨骼高斯蒙皮权重）
    const 轴向分段 = 126; // 18 * 7 环
    const 径向分段 = 26;
    const 顶点数 = (轴向分段 + 1) * (径向分段 + 1);

    const positions = new Float32Array(顶点数 * 3);
    const colors = new Float32Array(顶点数 * 3);
    const uvs = new Float32Array(顶点数 * 2);
    const skinIndices = new Uint16Array(顶点数 * 4);
    const skinWeights = new Float32Array(顶点数 * 4);
    const indices: number[] = [];

    let vPtr = 0;
    let uvPtr = 0;
    let wPtr = 0;

    for (let r = 0; r <= 轴向分段; r++) {
      const u = r / 轴向分段; // 0=头(+Z/2), 1=尾(-Z/2)
      const baseZ = (0.5 - u) * 总长;
      const baseR = this.计算轮廓半径(u, 胖);

      // 雕刻18节肥肉褶皱深沟
      const 环数 = 18;
      const 环相 = (u * 环数) % 1;
      const 节内凹凸 = u > 0.025 && u < 0.975
        ? 0.85 + 0.185 * Math.pow(Math.sin(环相 * Math.PI), 0.72)
        : 1.0;
      const 实际半径 = baseR * 节内凹凸;
      const 沟深比 = Math.sin(环相 * Math.PI); // 0在沟底，1在肉峰

      // 计算平滑4骨骼高斯蒙皮权重
      const posF = u * (骨数 - 1);
      const baseBone = Math.floor(posF);
      const cand = [baseBone - 1, baseBone, baseBone + 1, baseBone + 2];
      const uniqIdx: number[] = [];
      const uniqWt: number[] = [];
      let wSum = 0;
      for (const bRaw of cand) {
        const b = Math.max(0, Math.min(骨数 - 1, bRaw));
        if (!uniqIdx.includes(b)) {
          const dist = posF - b;
          const wt = Math.exp(-(dist * dist) / (2 * 0.66 * 0.66));
          uniqIdx.push(b);
          uniqWt.push(wt);
          wSum += wt;
        }
      }
      while (uniqIdx.length < 4) {
        uniqIdx.push(0);
        uniqWt.push(0);
      }
      if (wSum > 0) {
        for (let k = 0; k < 4; k++) uniqWt[k] /= wSum;
      } else {
        uniqWt[0] = 1;
      }

      for (let j = 0; j <= 径向分段; j++) {
        const theta = (j / 径向分段) * Math.PI * 2; // 0=背顶(+Y), PI=腹底(-Y)
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        const vx = -sinT * 实际半径 * 1.08;
        const rawY = cosT * 实际半径;
        const vy = rawY < 0 ? rawY * 0.72 : rawY * 1.02;

        positions[vPtr] = vx;
        positions[vPtr + 1] = vy;
        positions[vPtr + 2] = baseZ;

        // 顶点着色：节沟呈温润浅粉，肉脊呈奶油白，背部正中带极淡半透内脏暗影
        const 背影 = cosT > 0.72 ? (cosT - 0.72) * 0.24 : 0;
        const cr = (0.91 + 0.08 * 沟深比) - 背影 * 0.45;
        const cg = (0.81 + 0.17 * 沟深比) - 背影 * 0.42;
        const cb = (0.69 + 0.23 * 沟深比) - 背影 * 0.55;
        colors[vPtr] = cr;
        colors[vPtr + 1] = cg;
        colors[vPtr + 2] = cb;
        vPtr += 3;

        uvs[uvPtr] = j / 径向分段;
        uvs[uvPtr + 1] = u;
        uvPtr += 2;

        for (let k = 0; k < 4; k++) {
          skinIndices[wPtr + k] = uniqIdx[k];
          skinWeights[wPtr + k] = uniqWt[k];
        }
        wPtr += 4;
      }
    }

    for (let r = 0; r < 轴向分段; r++) {
      for (let j = 0; j < 径向分段; j++) {
        const a = r * (径向分段 + 1) + j;
        const b = a + (径向分段 + 1);
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c);
        indices.push(c, b, d);
      }
    }

    const 躯干几何 = new THREE.BufferGeometry();
    躯干几何.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    躯干几何.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    躯干几何.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    躯干几何.setIndex(indices);
    躯干几何.computeVertexNormals();

    // 2. 构建22级精细脊柱骨+肌肉子骨层级体系
    this.骨架根骨 = new THREE.Bone();
    this.脊柱节点 = [];
    const 绑定骨数组: THREE.Bone[] = [];

    for (let i = 0; i < 骨数; i++) {
      const u = i / (骨数 - 1);
      const restZ = (0.5 - u) * 总长;
      const r = this.计算轮廓半径(u, 胖);

      const 脊柱骨 = new THREE.Bone();
      脊柱骨.position.set(0, 0, restZ);
      脊柱骨.rotation.order = 'YXZ';

      const 肉肌骨 = new THREE.Bone();
      脊柱骨.add(肉肌骨);
      this.骨架根骨.add(脊柱骨);

      绑定骨数组.push(肉肌骨);
      this.脊柱节点.push({
        脊柱骨,
        肉肌骨,
        u,
        基准半径: r,
        计算X: 0,
        计算Y: r * 0.72,
        计算Z: restZ,
        缩放X: 1,
        缩放Y: 1,
        骨桥高: 0,
      });
    }

    this.蛆体网格 = new THREE.SkinnedMesh(躯干几何, 蛆皮材质);
    this.蛆体网格.castShadow = true;
    this.蛆体网格.frustumCulled = false;
    this.蛆体网格.add(this.骨架根骨);
    this.骨架 = new THREE.Skeleton(绑定骨数组);
    this.蛆体网格.bind(this.骨架);
    this.蛆体组.add(this.蛆体网格);

    // 3. 挂接在精细骨骼上的口钩、小眼、前/后粘液防滑垫与尾气门
    const 头骨 = this.脊柱节点[0].脊柱骨;
    const 颈骨 = this.脊柱节点[1].脊柱骨;
    const 尾前骨 = this.脊柱节点[骨数 - 2].脊柱骨;
    const 尾骨 = this.脊柱节点[骨数 - 1].脊柱骨;

    // 0号尖头骨：暗红吸盘口与左右弯钩黑甲口器（咬地锚定核心）
    this.大嘴 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), 口腔暗红);
    this.大嘴.position.set(0, -0.02, 0.05);
    this.大嘴.scale.set(1.25, 0.85, 0.9);
    头骨.add(this.大嘴);

    const 建口钩 = (侧: number) => {
      const 钩组 = new THREE.Group();
      钩组.position.set(侧 * 0.055 * 胖, -0.025, 0.04);
      const 上段 = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 7), 口钩黑甲材);
      上段.rotation.x = Math.PI * 0.58;
      上段.rotation.z = -侧 * 0.24;
      上段.position.set(侧 * 0.01, -0.01, 0.055);
      const 尖钩 = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.095, 6), 口钩黑甲材);
      尖钩.rotation.x = Math.PI * 0.92;
      尖钩.position.set(侧 * 0.02, -0.06, 0.095);
      钩组.add(上段, 尖钩);
      头骨.add(钩组);
      return 钩组;
    };
    this.左口钩 = 建口钩(-1);
    this.右口钩 = 建口钩(1);

    // 1号颈骨：小黑豆眼、粉红腮帮与背侧小褶斑
    for (const sx of [-1, 1]) {
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), 口钩黑甲材);
      眼.position.set(sx * 0.14 * 胖, 0.09 * 胖, 0.03);
      if (sx < 0) this.眼左 = 眼;
      else this.眼右 = 眼;

      const 腮 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), 腮红粉);
      腮.scale.set(1.2, 0.72, 0.55);
      腮.position.set(sx * 0.19 * 胖, -0.01, -0.01);
      颈骨.add(眼, 腮);
    }

    const 颈背光斑 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), 节缝浅粉材);
    颈背光斑.position.set(0, this.脊柱节点[2].基准半径 * 0.95, 0);
    颈背光斑.scale.set(1.6, 0.28, 1.1);
    this.脊柱节点[2].脊柱骨.add(颈背光斑);

    // 前后粘液贴地防滑垫（锚定压扁时向外摊开，保持水平贴地）
    this.前粘液垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * 胖, 0.28 * 胖, 0.03, 14), 黏液垫材质);
    this.前粘液垫.rotation.order = 'ZXY';
    this.前粘液垫.position.set(0, -this.脊柱节点[1].基准半径 * 0.66, 0);
    颈骨.add(this.前粘液垫);

    this.后粘液垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * 胖, 0.36 * 胖, 0.03, 14), 黏液垫材质);
    this.后粘液垫.rotation.order = 'ZXY';
    this.后粘液垫.position.set(0, -this.脊柱节点[骨数 - 2].基准半径 * 0.66, 0);
    尾前骨.add(this.后粘液垫);

    // 尾端后气门点与紧随尾巴肉肌骨甩动的喷屎尾气挂点
    for (const sx of [-1, 1]) {
      const 气门 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.04, 10), 口钩黑甲材);
      气门.rotation.x = Math.PI / 2;
      气门.position.set(sx * 0.10 * 胖, 0.025, -0.03);
      尾骨.add(气门);
    }
    this.尾气挂点组 = [];
    const 尾肉肌骨 = this.脊柱节点[骨数 - 1].肉肌骨;
    const 喷屎挂点 = new THREE.Object3D();
    喷屎挂点.position.set(0, 0.02, -0.16);
    尾肉肌骨.add(喷屎挂点);
    this.尾气挂点组.push(喷屎挂点);

    // 肥蛆专属单条粗肥后腹粘液滑痕 + 前端断续口钩擦痕（彻底告别汽车双轮白烟印）
    this.漂移触点组 = [];
    const 后腹粘液挂点 = new THREE.Object3D();
    后腹粘液挂点.position.set(0, -this.脊柱节点[骨数 - 2].基准半径 * 0.64, 0);
    this.脊柱节点[骨数 - 2].肉肌骨.add(后腹粘液挂点);
    this.漂移触点组.push({
      键后缀: 'worm-belly',
      挂点: 后腹粘液挂点,
      贴地: true,
      宽: 0.54,
      轨色: [0.80, 0.75, 0.44],
      烟色: [0.86, 0.82, 0.48],
      烟起大: 1.35,
      烟终大: 3.4,
      烟频: 44,
      烟浓: 0.44,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    const 前口粘液挂点 = new THREE.Object3D();
    前口粘液挂点.position.set(0, -this.脊柱节点[1].基准半径 * 0.64, 0);
    this.脊柱节点[1].肉肌骨.add(前口粘液挂点);
    this.漂移触点组.push({
      键后缀: 'worm-head',
      挂点: 前口粘液挂点,
      贴地: true,
      宽: 0.22,
      轨色: [0.74, 0.68, 0.38],
      烟色: [0.84, 0.80, 0.46],
      烟起大: 0.8,
      烟终大: 2.0,
      烟频: 20,
      烟浓: 0.32,
      有火花: false,
      世界坐标: new THREE.Vector3(),
    });

    // 4. 氨气加速向后拖尾的奶油白分段残影池（10段采样骨骼桥拱轮廓）
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 节列表: THREE.Mesh[] = [];
      for (let s = 0; s < 10; s++) {
        const idx = Math.min(骨数 - 1, Math.round((s / 9) * (骨数 - 1)));
        const 球 = new THREE.Mesh(new THREE.SphereGeometry(this.脊柱节点[idx].基准半径 * 0.94, 8, 6), 材);
        残影组.add(球);
        节列表.push(球);
      }
      残影组.visible = false;
      this.标记非导出特效(残影组);
      this.模型组.add(残影组);
      this.残影队列.push({
        mesh: 残影组,
        节列表,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        初始透明度: 0.36,
        存活时间: 999,
        寿命: 0.24,
      });
    }

    // 5. 预览用局部屎块池（在模型展示台点小喷/连喷/大喷时也能看见喷屎）
    this.预览屎块池 = [];
    const 屎块材质 = new THREE.MeshStandardMaterial({
      color: 0x6b4423,
      roughness: 0.35,
      metalness: 0.04,
    });
    const 屎块几何 = new THREE.DodecahedronGeometry(0.11, 0);
    屎块几何.scale(1.1, 0.85, 1.35);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(屎块几何, 屎块材质);
      m.visible = false;
      this.标记非导出特效(m);
      this.模型组.add(m);
      this.预览屎块池.push({
        mesh: m,
        x: 0,
        y: 0,
        z: -1.8,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  private 采样滞后转向(延迟秒: number): number {
    const 目标时刻 = this.累时 - Math.max(0, 延迟秒);
    const n = this.转向历史.length;
    let idx = this.历史头指针;
    let prevIdx = idx;
    for (let step = 0; step < n; step++) {
      const tCur = this.转向时间历史[idx];
      if (tCur <= 目标时刻 || step === n - 1) {
        if (step === 0) return this.转向历史[idx];
        const tNext = this.转向时间历史[prevIdx];
        const span = tNext - tCur;
        const alpha = span > 1e-5 ? Math.max(0, Math.min(1, (目标时刻 - tCur) / span)) : 0;
        return this.转向历史[idx] + (this.转向历史[prevIdx] - this.转向历史[idx]) * alpha;
      }
      prevIdx = idx;
      idx = (idx - 1 + n) % n;
    }
    return this.转向历史[this.历史头指针];
  }

  private 分段平滑插值(p: number, 节点: [number, number][], 幂次 = 1.0): number {
    for (let k = 0; k < 节点.length - 1; k++) {
      const [t0, v0] = 节点[k];
      const [t1, v1] = 节点[k + 1];
      if (p >= t0 && p <= t1) {
        const u = (p - t0) / Math.max(1e-5, t1 - t0);
        const s = u * u * (3 - 2 * u);
        const w = 幂次 === 1.0 ? s : Math.pow(s, 幂次);
        return v0 + (v1 - v0) * w;
      }
    }
    return 节点[节点.length - 1][1];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const 骨数 = this.脊柱节点.length;
    if (骨数 === 0) return;

    const 安全增量 = Math.max(0.0005, Math.min(0.05, 增量 || 0.016));
    const 惯性态 = this.惯性.更新(时间, 安全增量, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;
    const 离心 = 惯性态.离心甩;
    const 横震 = 惯性态.横震;
    const 纵拉 = 惯性态.纵拉;
    const 垂压 = 惯性态.垂压;

    // 急转弯尾甩滞后二阶弹簧：尾巴比躯干更软更重，急打方向先被甩偏再狠狠弹回
    if (Math.abs(惯性态.转向变化率) > 1.2) {
      this.甩尾弹簧.加冲击(-惯性态.转向变化率 * 0.58);
    }
    const 尾部离心目标 = 离心 * 1.18 - 侧偏 * 0.36;
    const 尾部甩滞 = this.甩尾弹簧.更新(尾部离心目标, 安全增量, 92, 6.8, 2.8);

    this.累时 += 安全增量;
    if (!this.历史已初始化) {
      this.历史已初始化 = true;
      for (let k = 0; k < this.转向历史.length; k++) {
        this.转向历史[k] = 侧偏;
        this.转向时间历史[k] = this.累时 - (this.转向历史.length - 1 - k) * 0.016;
      }
      this.历史头指针 = this.转向历史.length - 1;
    } else {
      this.历史头指针 = (this.历史头指针 + 1) % this.转向历史.length;
      this.转向历史[this.历史头指针] = 侧偏;
      this.转向时间历史[this.历史头指针] = this.累时;
    }

    const 是否腾空 = !!环境?.是否腾空;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;

    const 收缩幅 = this.参数.蠕动幅度 || 1.0;
    const 胖 = this.参数.肥硕度 || 1.0;

    const 是冲线 = this.当前动作 === '庆祝';
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是打晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    // 蠕动频率直接随车速明显拉高：低速有明显一拱一伸感，高速/加速疯狂加速蠕动
    const 基础波速 = 有效速度 > 0.25 ? 4.2 + Math.min(有效速度, 90) * 0.45 : 2.7;
    const 动作波倍率 = 是大喷 ? 1.38 : 是双喷 ? 1.24 : 是小喷 ? 1.12 : 是等候 ? 1.15 : 亡态 ? (1 - 亡态.倒) * 0.6 : 1.0;
    const 实际波速 = Math.min(48.0, 基础波速 * 动作波倍率);

    this.波相 += 安全增量 * 实际波速;
    const TAU = Math.PI * 2;
    const p = 亡态 && 亡态.倒 >= 1 ? 0 : (((this.波相 % TAU) + TAU) % TAU) / TAU; // 0..1 周期进度

    this.动作计时 += 安全增量;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 捣相01 = 环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击 || 是普攻) {
      if (捣相01 < 0.24) {
        攻蓄力 = Math.sin((捣相01 / 0.24) * Math.PI);
      } else if (捣相01 < 0.72) {
        攻出击 = Math.sin(((捣相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (捣相01 - 0.72) / 0.28) * 0.15;
      }
    }
    const 重创 = this.步进重创状态(安全增量);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0xfef08a, 0xa3e635, 1.48, 0.58, 0.14);

    const 移动中 = (有效速度 > 0.5 || 加速中 || 是飞天) && !是复位 && !是死亡 && !是吟唱;
    let 运动强度 = 移动中 ? 1.0 : 0.14;
    let 拱背幅度 = (移动中 ? (是大喷 ? 1.22 : 是双喷 ? 1.10 : 0.98) : 0.04) * 收缩幅;
    let 扭腰幅 = 移动中 ? 0.09 : 0.012;
    let 抬头角 = Math.abs(侧偏) * 0.16;
    let 动作时间 = 时间;
    const 悬空基准高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 0.98) + Math.sin(时间 * 4.8) * 0.14 : 0;

    if (是嘲讽) {
      // 昂起上半身左右摇晃呲口钩挑衅
      抬头角 = 0.85;
      运动强度 = 0.25;
      拱背幅度 = 0.15;
      扭腰幅 = 0.42;
      动作时间 = 时间 * 1.45;
    } else if (是笑话) {
      // 肥肚皮高频一抖一抖弹笑
      运动强度 = 1.05;
      拱背幅度 = 0.72;
      扭腰幅 = 0.18;
    } else if (是跳舞) {
      // 像波浪蛇一样踩拍S形扭动拱身
      运动强度 = 1.2;
      拱背幅度 = 1.05;
      扭腰幅 = 0.55;
      动作时间 = 时间 * 1.6;
    } else if (亡态) {
      // 先猛然仰头缩身一震，再渐次瘫平在地上、肥肉摊宽归于静止
      运动强度 = (1 - 亡态.倒) * 0.14;
      拱背幅度 = 0.28 * 亡态.蓄;
      扭腰幅 = 0;
      抬头角 = 0.42 * 亡态.蓄;
    } else if (是吟唱) {
      // 前半截肉身像眼镜蛇一样高高立起面向天空摇曳召唤
      抬头角 = 1.65;
      运动强度 = 0.12;
      拱背幅度 = 0.08;
      扭腰幅 = 0.26;
      动作时间 = 时间 * 0.7;
    } else if (是复位) {
      // 肥蛆蜷成肉球甩落砸扁后再一条长蛆往前摊开复活
      运动强度 = 0.1;
      拱背幅度 = 0;
      扭腰幅 = 0;
      抬头角 = 0;
    } else if (是飞天) {
      抬头角 = 0.35 + Math.sin(时间 * 5.2) * 0.12;
      扭腰幅 = 0.38;
      运动强度 = 0.85;
      拱背幅度 = 0.48;
      动作时间 = 时间 * 1.5;
    } else if (是普攻) {
      // 先向后缩积蓄弹性 -> 再猛地向正前方(+Z)弹射啃咬！
      抬头角 = 0.32 * 攻蓄力 + 0.56 * 攻出击;
      扭腰幅 = 0.08;
      运动强度 = 0.25;
      拱背幅度 = 0.55 * 攻蓄力;
    } else if (是攻击) {
      抬头角 = 0.45 * 攻出击;
      扭腰幅 = 0.18;
      运动强度 = 0.55;
      拱背幅度 = 0.30;
    } else if (this.当前动作 === '急停') {
      抬头角 = 0.52;
      运动强度 = 0.25;
      拱背幅度 = 0.08;
    } else if (是打晕 || 是失控) {
      抬头角 = 0.48 + Math.sin(时间 * 16) * 0.24;
      扭腰幅 = 0.42;
      运动强度 = 0.65;
      拱背幅度 = 0.45;
    } else if (是冲线) {
      抬头角 = 0.86 + Math.sin(时间 * 11) * 0.22;
      扭腰幅 = 0.36;
      运动强度 = 0.75;
      拱背幅度 = 0.55;
    }

    // ---------------------------------------------------------
    // 1. 严格两段式粘滞蠕动端点轨迹 + 纵向加减速/急刹惯性拉伸堆叠
    // ---------------------------------------------------------
    const 喷射拉长 = (是大喷 ? 0.24 : 是双喷 ? 0.15 : 是小喷 ? 0.08 : 0) + Math.max(0, 纵拉) * 0.16 + (是普攻 ? 0.38 * 攻出击 - 0.28 * 攻蓄力 : 0);
    const 急刹堆紧 = Math.max(0, -纵拉) * 0.28;
    const 静止头Z = (1.71 + (是普攻 ? 0.75 * 攻出击 - 0.32 * 攻蓄力 : 0)) * (1 + 喷射拉长 * 0.45 - 急刹堆紧 * 0.22);
    const 静止尾Z = (-1.71 + (是普攻 ? 0.32 * 攻出击 : 0)) * (1 + 喷射拉长 * 0.45 - 急刹堆紧 * 0.14);

    let 头Z = 静止头Z;
    let 尾Z = 静止尾Z;
    let 桥拱总高 = 0;
    let 头压扁 = 0;
    let 尾压扁 = 0;

    if (运动强度 > 0.2) {
      const 原始头Z = this.分段平滑插值(p, [
        [0.00, 1.71],
        [0.16, 1.65],
        [0.48, 1.28],
        [0.58, 1.14],
        [0.88, 1.96],
        [1.00, 1.71],
      ], p >= 0.58 && p <= 0.88 ? 0.82 : 1.0);

      const 拖尾非线性 = p >= 0.16 && p <= 0.48 ? 1.48 : 1.0;
      const 原始尾Z = this.分段平滑插值(p, [
        [0.00, -1.71],
        [0.16, -1.65],
        [0.48, -0.66],
        [0.58, -0.80],
        [0.88, -1.42],
        [1.00, -1.71],
      ], 拖尾非线性);

      头Z = 静止头Z + (原始头Z - 静止头Z) * Math.min(1.15, 运动强度) + 喷射拉长 * 0.35;
      尾Z = 静止尾Z + (原始尾Z - 静止尾Z) * Math.min(1.15, 运动强度) - 喷射拉长 * 0.22;

      桥拱总高 = this.分段平滑插值(p, [
        [0.00, 0.03],
        [0.16, 0.64],
        [0.40, 0.96],
        [0.52, 0.82],
        [0.84, 0.02],
        [1.00, 0.03],
      ]);

      尾压扁 = Math.exp(-Math.pow((p - 0.54) / 0.09, 2)) * 1.15
        + (p >= 0.56 && p <= 0.86 ? 0.55 : 0);
      头压扁 = Math.exp(-Math.pow((p - 0.96) / 0.08, 2)) * 1.15
        + Math.exp(-Math.pow((p - 0.04) / 0.08, 2)) * 0.9
        + (p >= 0.00 && p <= 0.44 ? 0.55 : 0);
    } else if (亡态) {
      尾压扁 = 0.35 + 0.70 * 亡态.终倒;
      头压扁 = 0.35 + 0.70 * 亡态.终倒;
    } else {
      尾压扁 = 0.35;
      头压扁 = 0.35;
    }

    // ---------------------------------------------------------
    // 2. 脊柱坐标 + 左转头往左(+X)咬住弯心、腰腹与尾巴受离心惯性略微迟一点往右(-X)甩偏与软肉晃波
    // ---------------------------------------------------------
    const 头尾总延迟 = Math.max(0.16, Math.min(0.28, 0.26 - Math.min(有效速度, 70) * 0.0014));
    const 离心强度 = Math.abs(离心) + Math.abs(横震) * 0.65;

    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const u = node.u; // 0=头部, 1=尾部

      const 局部波相 = this.波相 - u * 2.95;
      const 粘滞肉浪 = (亡态 ? 1 - 亡态.倒 : 1) * (Math.tanh(2.1 * Math.sin(局部波相)) * 0.74 + 0.26 * Math.sin(局部波相 * 2 - 0.55));

      // 纵向前推与急刹挤压波：急刹时胖肉向前40%挤拢堆积，大喷时前段拉细伸长
      const 惯性纵挤偏移 = -纵拉 * 0.065 * Math.sin(u * Math.PI);
      const 波峰聚拢偏移 = (0.056 * 运动强度 * 收缩幅 * 粘滞肉浪 + 惯性纵挤偏移) * Math.sin(u * Math.PI);
      const uEff = Math.max(0, Math.min(1, u + 波峰聚拢偏移));
      this._节距Z数组[i] = 头Z * (1 - uEff) + 尾Z * uEff;

      const 桥段u = Math.max(0, Math.min(1, (u - 0.09) / 0.80));
      const 桥波偏 = 0.86 + 0.16 * Math.sin(局部波相 + 0.6);
      const 拱形 = Math.pow(Math.sin(桥段u * Math.PI), 1.32);
      const 骨桥高 = 桥拱总高 * 拱背幅度 * 拱形 * 桥波偏 * Math.max(0.45, 1.0 + 垂压 * 0.32);

      const 前推清擦 = (p > 0.58 && p < 0.88 && 运动强度 > 0.3)
        ? Math.sin(((p - 0.58) / 0.30) * Math.PI) * Math.max(0, 1 - u * 3.2) * 0.095
        : 0;

      const 前段比 = Math.max(0, 1.0 - u * (是吟唱 ? 1.55 : 2.15));
      const 抬头抬升 = 抬头角 > 0 ? Math.pow(前段比, 是吟唱 ? 1.18 : 1.38) * 抬头角 * 1.15 : 0;
      const 冲线翘屁股 = 是冲线 && u > 0.58
        ? Math.pow((u - 0.58) / 0.42, 1.45) * (0.64 + Math.sin(时间 * 14) * 0.14)
        : 0;

      // 复位动画脊柱重塑：抛物线飞回跑道中间，卷成胖球砸地再铺展蠕开
      let 复位高 = 0;
      let 复位横X = 0;
      if (是复位) {
        const 位 = 复相;
        if (位 < 0.68) {
          const p = 位 / 0.68;
          const e = p * p * (3 - 2 * p);
          const 团卷 = Math.sin(u * Math.PI) * 0.45 * Math.sin(p * Math.PI);
          this._节距Z数组[i] = (1 - u) * (1.71 * 0.55) + u * (-1.71 * 0.55);
          复位高 = (!环境 ? Math.sin(p * Math.PI) * 1.65 : 0) + 团卷;
          复位横X = (!环境 ? -1.75 * (1 - e) : 0) + Math.sin(u * Math.PI * 2 + 位 * 14) * 0.24 * Math.sin(p * Math.PI);
        } else if (位 < 0.84) {
          const 展度 = (位 - 0.68) / 0.16;
          const s = Math.sin(展度 * Math.PI);
          this._节距Z数组[i] = 头Z * (0.55 + 0.45 * 展度) * (1 - u) + 尾Z * (0.55 + 0.45 * 展度) * u;
          复位高 = Math.sin(u * Math.PI) * 0.16 * (1 - s);
        } else {
          const r = (位 - 0.84) / 0.16;
          复位高 = Math.sin(Math.max(0, 1 - Math.abs(u - r) * 3.0) * Math.PI) * 0.36;
        }
      }

      // 【重创！受击形变：中段软肉被猛踢凹成大S弯折，头尾往反方向鞭甩！】
      const 蛇身弯弧 = 重创.激活
        ? 重创.推向 * (Math.sin(u * Math.PI) * 1.38 - 0.45 * Math.cos(u * Math.PI * 2)) * 重创.包络
          + Math.sin(u * Math.PI * 3 + 重创.进度 * 26) * 0.28 * 重创.包络
        : 0;
      const 受击拱起 = 重创.激活 ? Math.sin(u * Math.PI) * 0.42 * 重创.包络 : 0;

      node.骨桥高 = 骨桥高 + 前推清擦 + 抬头抬升 + 冲线翘屁股 + 复位高 + 受击拱起;

      // 拐弯反摆甩尾 + 急转弯离心肚皮甩动 + 软肉果冻回弹波 + 横向甩肉捣乱
      const 前段转向 = this.采样滞后转向(u * 头尾总延迟 * 0.35);
      const 尾段转向 = this.采样滞后转向(头尾总延迟 * (0.42 + 0.58 * u));
      const 脑袋内摆 = 前段转向 * 1.04 * Math.pow(Math.max(0, 1 - u * 1.32), 1.30);
      const 尾巴基甩 = -尾段转向 * 1.10 * Math.pow(Math.max(0, (u - 0.14) / 0.86), 1.35);
      const 肚皮离心外甩 = (离心 * 0.42 * Math.pow(Math.sin(u * Math.PI), 0.85))
        + 尾部甩滞 * 0.38 * Math.pow(Math.max(0, (u - 0.18) / 0.82), 1.25);
      const 果冻颤波 = Math.sin(时间 * 21 - u * 5.2) * 横震 * 0.16 * (0.18 + 0.82 * u);
      const 蛇行微摆 = Math.sin(动作时间 * (加速中 || 是飞天 ? 12 : 7.0) - u * 2.75) * 扭腰幅 * 0.36;
      const 肥肉甩击X = 是攻击
        ? 攻向 * (-攻蓄力 * (0.35 + 0.28 * Math.sin(u * Math.PI)) + 攻出击 * (1.48 * Math.sin(u * Math.PI) + 0.65 * Math.max(0, 1 - u * 1.6)))
        : 0;

      this._原始X[i] = 脑袋内摆 + 尾巴基甩 + 肚皮离心外甩 + 果冻颤波 + 蛇行微摆 + 肥肉甩击X + 复位横X + 蛇身弯弧;
      // 记录每节软肉相对脊柱中心线的离心偏移与外倾角（中后段肥肉被离心力扯向弯道外侧）
      const 肚肥权重 = Math.sin(u * Math.PI) * 0.72 + Math.max(0, u - 0.35) * 0.45;
      this._节点甩肉偏[i] = (离心 * 0.12 + 横震 * 0.09 * Math.cos(时间 * 18 - u * 4.5)) * 肚肥权重 + (重创.激活 ? 重创.推向 * 0.16 * 重创.包络 * Math.sin(u * Math.PI) : 0);
      this._节点离心倾角[i] = -(离心 * 0.38 + 横震 * 0.22 * Math.sin(时间 * 18 - u * 4.0)) * (0.3 + 0.7 * 肚肥权重) + (重创.激活 ? -重创.推向 * 0.48 * 重创.包络 : 0);
    }

    // 按实际弯摆弧长收缩各节 Z 间距，保证拐弯甩尾时虫身总长度不拉扯变形
    this._原始Z[0] = this._节距Z数组[0];
    let 均Z = this._原始Z[0];
    for (let i = 1; i < 骨数; i++) {
      const ds = Math.max(0.02, this._节距Z数组[i - 1] - this._节距Z数组[i]);
      const dx = this._原始X[i - 1] - this._原始X[i];
      const dz = Math.sqrt(Math.max(ds * ds * 0.22, ds * ds - dx * dx));
      this._原始Z[i] = this._原始Z[i - 1] - dz;
      均Z += this._原始Z[i];
    }
    const 平直中点Z = 0.5 * (this._节距Z数组[0] + this._节距Z数组[骨数 - 1]);
    均Z = 均Z / 骨数 - 平直中点Z;
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      node.计算X = this._原始X[i];
      node.计算Z = this._原始Z[i] - 均Z;
    }

    // ---------------------------------------------------------
    // 3. 基于真实骨骼局部间距的非线性肌肉挤压形变 + 急转弯离心压扁摊宽 + 加减速惯性畸变
    // ---------------------------------------------------------
    const 基准节距 = this.躯干总长 / (骨数 - 1);
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const u = node.u;
      const 前 = this.脊柱节点[Math.max(0, i - 1)];
      const 后 = this.脊柱节点[Math.min(骨数 - 1, i + 1)];
      const 跨距数 = i === 0 || i === 骨数 - 1 ? 1 : 2;
      const 实际节距 = Math.max(
        基准节距 * 0.42,
        Math.min(
          基准节距 * 1.58,
          Math.hypot(前.计算X - 后.计算X, 前.骨桥高 - 后.骨桥高, 前.计算Z - 后.计算Z) / 跨距数
        )
      );

      const 压缩比 = 基准节距 / 实际节距;
      const 非线性膨胀 = Math.pow(压缩比, 0.58);

      const 局部波相 = this.波相 - u * 2.95;
      const 粘滞肉浪 = (亡态 ? 1 - 亡态.倒 : 1) * (Math.tanh(2.1 * Math.sin(局部波相)) * 0.74 + 0.26 * Math.sin(局部波相 * 2 - 0.55));
      const 脉动涨缩 = 1.0 + 0.16 * 收缩幅 * (移动中 ? 1.0 : 亡态 ? (1 - 亡态.倒) * 0.45 : 0.45) * 粘滞肉浪;

      const 贴地系数 = Math.max(0, 1.0 - node.骨桥高 / 0.16);
      const 头权重 = Math.max(0, 1.0 - u * 3.8);
      const 尾权重 = Math.max(0, (u - 0.70) / 0.30);
      const 冲击压扁 = 头权重 * 头压扁 + 尾权重 * 尾压扁;

      // 急转弯离心力越大，中后肚皮横着摊宽压扁越明显；急刹前堆前段肥厚、大喷前伸拉细
      const 离心展宽 = Math.min(0.32, 离心强度 * 0.15) * (0.35 + 0.65 * Math.sin(u * Math.PI));
      const 离心压低 = Math.min(0.24, 离心强度 * 0.11) * (0.35 + 0.65 * Math.sin(u * Math.PI));
      const 纵惯胖瘦 = 纵拉 > 0
        ? -纵拉 * 0.12 * (1.0 - u * 0.6)
        : -纵拉 * 0.24 * Math.max(0, 1.0 - u * 1.4);
      const 垂压宽 = -垂压 * 0.18;
      const 垂压高 = 垂压 * 0.22;

      const 悬空拉紧 = Math.min(1, node.骨桥高 / 0.45);
      const 受击鼓 = 重创.激活 ? Math.sin(u * Math.PI) * 重创.扁压 * 0.58 : 0;
      const 复位扁 = 是复位 && 复相 >= 0.68 ? Math.sin(((复相 - 0.68) / 0.32) * Math.PI) * 0.34 : 0;
      const 死亡滩 = 亡态 ? 0.36 * 亡态.终倒 + 0.08 * 亡态.弹 : 0;
      const 横向系数 = 1.0 + 0.10 * 贴地系数 + 0.22 * 冲击压扁 - 0.06 * 悬空拉紧 + 离心展宽 + 纵惯胖瘦 + 垂压宽 + 受击鼓 + 复位扁 + 死亡滩 + (是攻击 ? 0.58 * 攻出击 * Math.sin(u * Math.PI) : 0);
      const 纵向系数 = 1.0 - 0.09 * 贴地系数 - 0.20 * 冲击压扁 + 0.05 * 悬空拉紧 - 离心压低 + 纵惯胖瘦 * 0.7 + 垂压高 - 受击鼓 * 0.52 - 复位扁 * 0.65 - 死亡滩 * 0.78;

      node.缩放X = Math.max(0.70, Math.min(1.92, 非线性膨胀 * 脉动涨缩 * 横向系数));
      node.缩放Y = Math.max(0.52, Math.min(1.55, 非线性膨胀 * 脉动涨缩 * 纵向系数));

      // 地面高度采样IK，同时按肉肌骨离心外倾角补偿腹底最低点，绝不因大幅离心甩歪而穿模钻地
      const 地形落差 = 是否腾空最终 ? 0 : 获取局部地面高度(node.计算X, node.计算Z, 环境);
      const 外倾 = Math.abs(this._节点离心倾角[i]);
      const 贴地等效Y缩放 = Math.max(
        node.缩放Y * 0.72,
        Math.sin(外倾) * node.缩放X * 0.56 + Math.cos(外倾) * node.缩放Y * 0.72
      );
      const 腹底贴地半径 = node.基准半径 * 贴地等效Y缩放;
      const 腾空浮动 = 是飞天
        ? 悬空基准高 + Math.sin(时间 * 9 + u * 3.8) * 0.14
        : 是否腾空最终
          ? Math.sin(时间 * 9 + u * 3.6) * 0.08
          : 0;
      node.计算Y = 地形落差 + 腹底贴地半径 + node.骨桥高 + 腾空浮动;
    }

    if (this.漂移触点组[0]) {
      this.漂移触点组[0].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[骨数 - 2].骨桥高 < 0.34;
    }
    if (this.漂移触点组[1]) {
      this.漂移触点组[1].贴地 = !是否腾空最终 && !是冲线 && this.脊柱节点[1].骨桥高 < 0.16;
    }

    // ---------------------------------------------------------
    // 4. 驱动22级脊柱骨切线朝向与肌肉子骨离心剪切挤压形变
    // ---------------------------------------------------------
    for (let i = 0; i < 骨数; i++) {
      const node = this.脊柱节点[i];
      const 前 = this.脊柱节点[Math.max(0, i - 1)];
      const 后 = this.脊柱节点[Math.min(骨数 - 1, i + 1)];
      const dx = 前.计算X - 后.计算X;
      const dy = 前.计算Y - 后.计算Y;
      const dz = 前.计算Z - 后.计算Z;
      const horiz = Math.max(0.05, Math.hypot(dx, dz));

      node.脊柱骨.position.set(node.计算X, node.计算Y, node.计算Z);
      node.脊柱骨.rotation.y = Math.atan2(dx, Math.max(0.05, dz));
      node.脊柱骨.rotation.x = -Math.atan2(dy, horiz);
      const 节点侧倾 = this.采样滞后转向(node.u * 头尾总延迟);
      node.脊柱骨.rotation.z = -节点侧倾 * 0.42;

      // 肉肌子骨本身顺着离心方向甩出与歪斜压扁，打破塑料管刚性感
      node.肉肌骨.position.set(this._节点甩肉偏[i], 0, 0);
      node.肉肌骨.rotation.set(0, 0, this._节点离心倾角[i]);
      node.肉肌骨.scale.set(node.缩放X, node.缩放Y, 1.0);
    }

    // 头部黑口钩与粘液吸地垫随两段式锚定状态联动
    if (this.左口钩 && this.右口钩) {
      const 活 = 亡态 ? 1 - 亡态.倒 : 1;
      const 口钩俯角 = 活 * (p < 0.48
        ? 0.48 + 0.12 * Math.sin(p * Math.PI * 4)
        : 0.05 + 0.35 * Math.sin(((p - 0.48) / 0.52) * Math.PI));
      const 口钩张开 = 活 * (p >= 0.56 && p <= 0.90 ? 0.30 : 0.10);
      this.左口钩.rotation.x = 口钩俯角;
      this.右口钩.rotation.x = 口钩俯角;
      this.左口钩.rotation.y = -口钩张开;
      this.右口钩.rotation.y = 口钩张开;
    }
    if (this.大嘴) {
      const 吸吮 = (亡态 ? 1 - 亡态.倒 : 1) * Math.max(0, Math.sin(this.波相));
      this.大嘴.scale.set(1.25 + 吸吮 * 0.45, (亡态 ? 0.85 - 0.35 * 亡态.终倒 : 0.85) + (加速中 ? 0.45 :吸吮 * 0.35), 0.9);
    }
    if (this.前粘液垫) {
      const 粘摊 = 1.0 + 头压扁 * 0.38;
      const n1 = this.脊柱节点[1];
      const 地1 = 是否腾空最终 ? 0 : 获取局部地面高度(n1.计算X, n1.计算Z, 环境);
      this.前粘液垫.position.y = Math.max(地1 - n1.计算Y + 0.025, -n1.基准半径 * 0.62 * n1.缩放Y);
      this.前粘液垫.rotation.set(-n1.脊柱骨.rotation.x, 0, -n1.脊柱骨.rotation.z);
      this.前粘液垫.scale.set(粘摊, 1.0, 粘摊 * 1.15);
    }
    if (this.后粘液垫) {
      const 粘摊 = 1.0 + 尾压扁 * 0.42;
      const n2 = this.脊柱节点[骨数 - 2];
      const 地2 = 是否腾空最终 ? 0 : 获取局部地面高度(n2.计算X, n2.计算Z, 环境);
      this.后粘液垫.position.y = Math.max(地2 - n2.计算Y + 0.025, -n2.基准半径 * 0.62 * n2.缩放Y);
      this.后粘液垫.rotation.set(-n2.脊柱骨.rotation.x, 0, -n2.脊柱骨.rotation.z);
      this.后粘液垫.scale.set(粘摊, 1.0, 粘摊 * 1.2);
    }

    // ---------------------------------------------------------
    // 5. 世界空间向后拖尾奶油白肥蛆分段残影（精确镜像拱腰桥骨架姿态）
    // ---------------------------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    this._临时逆模型四元数.copy(_临时模型四元数).invert();
    this._临时后向向量.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速度 = 有效速度 < 8 ? 12 : 有效速度 < 30 ? 4.5 : 2.0;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);

        this._临时前向向量.copy(g.世界坐标);
        this.模型组.worldToLocal(this._临时前向向量);
        g.mesh.position.copy(this._临时前向向量);
        g.mesh.quaternion.copy(this._临时逆模型四元数).multiply(g.世界四元数);
        const 缩 = 1.0 - 进度 * 0.12;
        g.mesh.scale.set(缩, 缩, 缩);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 有效速度 > 12 || 是大喷 || 是双喷 || 是小喷;
    const 采样间隔 = 是大喷 ? 0.018 : 是双喷 ? 0.025 : 0.036;
    if (高速) {
      this.残影采样计时 += 增量;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        for (let s = 0; s < 10; s++) {
          const idx = Math.min(骨数 - 1, Math.round((s / 9) * (骨数 - 1)));
          const src = this.脊柱节点[idx];
          可用.节列表[s].position.set(src.计算X, src.计算Y, src.计算Z);
          可用.节列表[s].scale.set(src.缩放X, src.缩放Y * 0.85, 1.05 * 胖 / Math.max(0.5, 胖));
        }

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(this._临时后向向量, 0.32);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(this._临时后向向量);
        可用.材质.color.setHex(是大喷 ? 0xfde68a : 0xfef3c7);
        可用.初始透明度 = 是大喷 ? 0.40 : 是双喷 ? 0.32 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.24 : 0.19;
      }
    }

    // ---------------------------------------------------------
    // 6. 预览模式局部喷屎效果（顺着真实尾巴末端骨骼坐标与歪斜方向喷射，绝不留原地）
    // ---------------------------------------------------------
    const 尾节 = this.脊柱节点[骨数 - 1];
    const 喷泉胜利 = 是冲线;
    if (!环境 && (加速中 || 喷泉胜利) && 尾节) {
      this.预览屎发射计时 += 安全增量;
      const 发射间隔 = 喷泉胜利 ? 0.032 : 是大喷 ? 0.042 : 是双喷 ? 0.062 : 0.092;
      if (this.预览屎发射计时 >= 发射间隔) {
        this.预览屎发射计时 = 0;
        const 闲屎 = this.预览屎块池.find((s) => s.life <= 0) || this.预览屎块池[0];
        const 尾角Y = 尾节.脊柱骨.rotation.y;
        const 尾后X = -Math.sin(尾角Y);
        const 尾后Z = -Math.cos(尾角Y);
        const 尾侧X = Math.cos(尾角Y);
        const 尾侧Z = -Math.sin(尾角Y);
        const 甩肉X = this._节点甩肉偏[骨数 - 1] || 0;
        const 喷点X = 尾节.计算X + 甩肉X + 尾后X * 0.14;
        const 喷点Y = 尾节.计算Y + 0.04;
        const 喷点Z = 尾节.计算Z + 尾后Z * 0.14;

        if (喷泉胜利) {
          // 冲线胜利：从翘起摇摆的肥屁股末端朝天喷射喷泉粑粑！
          闲屎.x = 喷点X + (Math.random() - 0.5) * 0.16;
          闲屎.y = 喷点Y + 0.12;
          闲屎.z = 喷点Z + (Math.random() - 0.5) * 0.16;
          闲屎.vx = (Math.random() - 0.5) * 3.2 + 尾后X * 1.4;
          闲屎.vy = 9.2 + Math.random() * 4.5;
          闲屎.vz = (Math.random() - 0.5) * 3.2 + 尾后Z * 1.4;
          闲屎.maxLife = 0.95 + Math.random() * 0.35;
        } else {
          const 射速 = (是大喷 ? 9.5 : 是双喷 ? 7.5 : 5.8) + Math.random() * 2.5;
          const 侧散 = (Math.random() - 0.5) * 2.2;
          闲屎.x = 喷点X + 尾侧X * (Math.random() - 0.5) * 0.14;
          闲屎.y = 喷点Y;
          闲屎.z = 喷点Z + 尾侧Z * (Math.random() - 0.5) * 0.14;
          闲屎.vx = 尾后X * 射速 + 尾侧X * 侧散;
          闲屎.vy = 1.8 + Math.random() * 2.2;
          闲屎.vz = 尾后Z * 射速 + 尾侧Z * 侧散;
          闲屎.maxLife = 0.48 + Math.random() * 0.22;
        }
        闲屎.rx = (Math.random() - 0.5) * 14;
        闲屎.ry = (Math.random() - 0.5) * 14;
        闲屎.life = 闲屎.maxLife;
      }
    }
    for (const s of this.预览屎块池) {
      if (s.life > 0 && !环境) {
        s.life -= 安全增量;
        s.vy -= 14 * 安全增量;
        s.x += s.vx * 安全增量;
        s.y += s.vy * 安全增量;
        s.z += s.vz * 安全增量;
        if (s.y < 0.06) {
          s.y = 0.06;
          s.vy = Math.abs(s.vy) * 0.15;
          s.vx *= 0.6;
          s.vz *= 0.6;
        }
        const k = Math.max(0, s.life / s.maxLife);
        s.mesh.visible = s.life > 0;
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.x += s.rx * 安全增量;
        s.mesh.rotation.y += s.ry * 安全增量;
        const 扁 = s.y <= 0.07 ? 1.45 : 1.0;
        const 压 = s.y <= 0.07 ? 0.55 : 1.0;
        s.mesh.scale.set(k * 扁, k * 压, k * 扁);
      } else {
        s.life = 0;
        s.mesh.visible = false;
      }
    }
  }
}

// ------------------------------------------
// 6. 黄色史莱姆高精度实现 (半透明粘稠软泥贴地快速滑行，无骨无腿无轮)
// ------------------------------------------
