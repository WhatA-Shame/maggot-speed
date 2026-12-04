import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  _临时向量,
  _临时向量2,
  _临时向量3,
  _临时逆四元数,
  _临时模型四元数,
  获取局部地面高度,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

let _花岗岩石纹理: THREE.CanvasTexture | null = null;
function 获取花岗岩石纹理(): THREE.CanvasTexture {
  if (_花岗岩石纹理) return _花岗岩石纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c727c';
  ctx.fillRect(0, 0, 256, 256);

  // 粗糙岩石斑驳颗粒与矿点
  for (let i = 0; i < 900; i++) {
    const x = (Math.sin(i * 37.9) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 61.3) * 0.5 + 0.5) * 256;
    const r = 1.2 + (i % 5) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 46, 52, 0.28)' : i % 3 === 1 ? 'rgba(162, 170, 182, 0.24)' : 'rgba(92, 98, 108, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 深色岩石裂纹脉络
  ctx.strokeStyle = 'rgba(30, 33, 38, 0.45)';
  ctx.lineWidth = 1.6;
  for (let c = 0; c < 18; c++) {
    let x = ((c * 59) % 240) + 8;
    let y = ((c * 97) % 240) + 8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += Math.sin(c * 7 + s * 2.1) * 20;
      y += Math.cos(c * 5 + s * 1.7) * 20;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _花岗岩石纹理 = tex;
  return tex;
}

interface 精巧五指组 {
  掌枢: THREE.Group;
  四指: {
    基枢: THREE.Group;
    中枢: THREE.Group;
    末枢: THREE.Group;
    基础外展: number;
    自然曲: number;
  }[];
  拇指: {
    基枢: THREE.Group;
    末枢: THREE.Group;
    符号: number;
  };
}

interface 石怪巨臂组 {
  大臂枢: THREE.Group;
  上臂骨: THREE.Bone;
  二头肌泵骨: THREE.Bone;
  小臂枢: THREE.Bone;
  前臂扭骨: THREE.Bone;
  腕枢: THREE.Bone;
  手掌: 精巧五指组;
  掌跟点: THREE.Object3D;
  拳底点: THREE.Object3D;
  指尖点: THREE.Object3D;
}

interface 帽带链 {
  根枢: THREE.Group;
  梢枢: THREE.Group;
  基础Z: number;
  相位偏: number;
}

export class 小肥石模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 石身枢!: THREE.Group;
  private 腰骨!: THREE.Bone;
  private 胸肩骨!: THREE.Bone;
  private 石脑枢!: THREE.Group;
  private 红唇总枢!: THREE.Group;
  private 上唇枢!: THREE.Group;
  private 下唇枢!: THREE.Group;
  private 左石眼!: THREE.Mesh;
  private 右石眼!: THREE.Mesh;

  private 左巨臂!: 石怪巨臂组;
  private 右巨臂!: 石怪巨臂组;
  private 左竹竿大腿!: THREE.Group;
  private 左竹竿小腿!: THREE.Group;
  private 右竹竿大腿!: THREE.Group;
  private 右竹竿小腿!: THREE.Group;
  private 安全帽枢!: THREE.Group;
  private 帽带组: 帽带链[] = [];

  private 步态相位 = 0;
  private 热身计时 = 0;
  private 上帧左着地 = true;
  private 上帧右着地 = true;
  private 火花计时 = 0;
  private 平滑支撑Y = 0;
  private 后飘权 = 0;
  private 惯性 = new 角色惯性器();

  // 安全帽微晃与下颏带二阶弹簧状态
  private 帽侧甩Z = 0;
  private 帽侧甩Z速 = 0;
  private 帽飘扬X = 0;
  private 帽飘扬X速 = 0;
  private 漂移权重 = 0;
  private 平滑漂移向 = 1;

  private 火花池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
  }[] = [];

  private 石粉池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    位置: THREE.Vector3;
    速度: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始大小: number;
    初始透明度: number;
  }[] = [];

  private 残影队列: {
    mesh: THREE.Group;
    材质组: THREE.MeshBasicMaterial[];
    身倾X: number;
    左臂角X: number;
    左臂角Z: number;
    右臂角X: number;
    右臂角Z: number;
    发飘角Z: number;
    身枢: THREE.Group;
    左臂: THREE.Group;
    右臂: THREE.Group;
    发片: THREE.Group;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    存活时间: number;
    寿命: number;
    初始透明度: number;
  }[] = [];
  private 残影采样计时 = 0;

  constructor() {
    super('stone', '小肥石', '');
    this.参数 = { 手臂夸张度: 1.08, 安全帽尺寸: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '手臂夸张度', 名称: '巨臂围度', 类型: '数字', 最小值: 0.85, 最大值: 1.35, 步长: 0.05, 默认值: 1.08 },
      { 键: '安全帽尺寸', 名称: '安全帽大小', 类型: '数字', 最小值: 0.85, 最大值: 1.30, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    const ak = this.参数.手臂夸张度 || 1.08;
    const hk = this.参数.安全帽尺寸 || 1.0;

    this.总枢 = new THREE.Group();
    this.模型组.add(this.总枢);

    const 石纹理 = 获取花岗岩石纹理();
    const 花岗岩肌肉材 = new THREE.MeshStandardMaterial({
      map: 石纹理,
      bumpMap: 石纹理,
      bumpScale: 0.022,
      roughness: 0.72,
      metalness: 0.08,
      vertexColors: true,
    });
    const 花岗岩石材 = new THREE.MeshStandardMaterial({
      map: 石纹理,
      bumpMap: 石纹理,
      bumpScale: 0.024,
      roughness: 0.84,
      metalness: 0.06,
    });
    const 指节岩材 = new THREE.MeshStandardMaterial({
      color: 0x5c626c,
      roughness: 0.62,
      metalness: 0.10,
    });
    const 指甲光材 = 光滑着色(0x3a3e46);
    const 深岩缝材 = 粗糙着色(0x464a52);
    const 萎缩灰腿材 = 粗糙着色(0x9498a0);
    const 安全帽黄材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.12,
    });
    const 帽内衬材 = 粗糙着色(0x1e293b);
    const 帽反光材 = new THREE.MeshStandardMaterial({
      color: 0xeaf7b2,
      emissive: 0x84cc16,
      emissiveIntensity: 0.36,
      roughness: 0.24,
      metalness: 0.48,
    });
    const 帽带材 = 粗糙着色(0x334155);
    const 红唇材 = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x450514,
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.08,
    });
    const 唇高光材 = 光滑着色(0xff8fa3);
    const 唇缝深材 = 粗糙着色(0x2a0810);
    const 眼白材 = 光滑着色(0xf8fafc);
    const 黑瞳材 = 粗糙着色(0x111111);
    const 铁石管材 = 金属着色(0x3f434a);

    // -----------------------------------------
    // 一、雕刻级倒三角肌肉躯干蒙皮（胸大肌中缝、六块腹肌、人鱼线、背阔肌、斜方肌，收缩成窄石臀）
    // -----------------------------------------
    this.石身枢 = new THREE.Group();
    this.石身枢.position.set(0, 0.96, 0);
    this.总枢.add(this.石身枢);

    {
      const N周 = 32;
      const N环 = 24;
      const posArr: number[] = [];
      const uvArr: number[] = [];
      const colArr: number[] = [];
      const sIdxArr: number[] = [];
      const sWgtArr: number[] = [];
      const triArr: number[] = [];

      const 顶中心Y = 0.60;
      const 底中心Y = -0.35;

      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1); // 0 = 顶斜方颈圈, 1 = 萎缩窄臀底
        const yCoord = 0.59 - u * 0.93;

        // 倒三角体态基础宽深（肩背超宽 -> 收束细腰窄臀）
        let baseRx = 0.22;
        let baseRz = 0.19;
        if (u < 0.18) {
          const k = u / 0.18;
          baseRx = 0.18 + Math.sin(k * Math.PI * 0.5) * 0.37;
          baseRz = 0.16 + Math.sin(k * Math.PI * 0.5) * 0.19;
        } else if (u < 0.48) {
          const k = (u - 0.18) / 0.30;
          baseRx = 0.55 - k * 0.14;
          baseRz = 0.35 - k * 0.06;
        } else if (u < 0.80) {
          const k = (u - 0.48) / 0.32;
          baseRx = 0.41 - k * 0.15;
          baseRz = 0.29 - k * 0.06;
        } else {
          const k = (u - 0.80) / 0.20;
          baseRx = 0.26 - k * 0.06;
          baseRz = 0.23 - k * 0.04;
        }

        const wChest = 平滑阶跃(0.75, 0.34, u);
        const wWaist = 1.0 - wChest;

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +1 左, -1 右
          const cA = Math.cos(ang); // +1 前, -1 后
          const absS = Math.abs(sA);

          let rx = baseRx;
          let rz = baseRz;
          let shade = 1.0;

          // 1. 斜方肌厚山峰（顶部肩颈连接处）
          const trapEnv = Math.exp(-Math.pow((u - 0.10) / 0.10, 2));
          if (cA < 0.25) {
            const trapBump = trapEnv * Math.pow(Math.max(0, 1 - absS * 1.1), 0.7) * 0.12;
            rz += trapBump;
            shade -= trapEnv * Math.exp(-Math.pow(sA / 0.12, 2)) * 0.12;
          }

          // 2. 刀刻胸大肌 + 清晰胸肌中缝与下缘沟
          const pecU = Math.exp(-Math.pow((u - 0.28) / 0.11, 2));
          if (cA > 0.10 && pecU > 0.04) {
            const pecPair = Math.sin(Math.min(1, absS / 0.72) * Math.PI);
            const sternalCleft = Math.exp(-Math.pow(sA / 0.10, 2));
            const subPecLine = Math.exp(-Math.pow((u - 0.38) / 0.032, 2));
            rz += pecU * cA * (pecPair * 0.135 - sternalCleft * 0.055);
            rz -= subPecLine * cA * 0.042;
            shade += pecU * cA * (pecPair * 0.08 - sternalCleft * 0.28) - subPecLine * Math.max(0, cA) * 0.22;
          }

          // 3. 六块分明石腹肌 + 腹白线 + 人鱼线
          const absEnv = Math.exp(-Math.pow((u - 0.58) / 0.18, 2));
          if (cA > 0.25 && absEnv > 0.05) {
            const absRow = Math.max(0, Math.sin(((u - 0.40) / 0.36) * Math.PI * 3));
            const lineaAlba = Math.exp(-Math.pow(sA / 0.09, 2));
            const lateralEdge = Math.exp(-Math.pow((absS - 0.34) / 0.08, 2));
            const sixPack = absEnv * Math.pow(absS < 0.34 ? Math.sin((absS / 0.34) * Math.PI) : 0, 0.75) * absRow;
            rz += cA * (sixPack * 0.058 - lineaAlba * 0.030 - lateralEdge * 0.022);
            shade += cA * (sixPack * 0.07 - lineaAlba * 0.24 - (1 - absRow) * absEnv * 0.16);
          }

          // 4. 侧肋前锯肌与外斜肌（V 字人鱼线）
          const serratusEnv = Math.exp(-Math.pow((u - 0.46) / 0.12, 2)) * Math.exp(-Math.pow((absS - 0.78) / 0.18, 2));
          const serrWave = Math.sin(u * 42 + absS * 6) * 0.5 + 0.5;
          rx += serratusEnv * serrWave * 0.028;
          shade -= serratusEnv * (1 - serrWave) * 0.15;

          const vCut = Math.exp(-Math.pow((u - 0.76) / 0.08, 2)) * Math.max(0, cA) * Math.exp(-Math.pow((absS - 0.45) / 0.14, 2));
          rz -= vCut * 0.024;
          shade -= vCut * 0.22;

          // 5. 背阔肌大翅膀 + 深脊柱沟
          if (cA < -0.10) {
            const backAmt = -cA;
            const latEnv = Math.exp(-Math.pow((u - 0.30) / 0.18, 2));
            const spineGroove = Math.exp(-Math.pow(sA / 0.12, 2));
            const latWing = latEnv * Math.sin(Math.min(1, absS) * Math.PI * 0.85);
            rx += latEnv * Math.pow(absS, 1.5) * 0.09;
            rz += backAmt * (latWing * 0.08 - spineGroove * 0.055);
            shade += backAmt * (latWing * 0.05 - spineGroove * 0.28);
          }

          // 6. 萎缩石臀两小瓣
          if (u > 0.76 && cA < -0.1) {
            const glute = Math.exp(-Math.pow((u - 0.88) / 0.10, 2)) * Math.sin(Math.min(1, absS) * Math.PI);
            const cleft = Math.exp(-Math.pow(sA / 0.10, 2));
            rz += (-cA) * (glute * 0.042 - cleft * 0.028);
            shade -= (-cA) * cleft * 0.22;
          }

          const vx = sA * rx;
          const vz = cA * rz;
          posArr.push(vx, yCoord, vz);
          uvArr.push(1 - Math.abs((p / N周) * 2 - 1), u);
          const cl = Math.max(0.55, Math.min(1.12, shade));
          colArr.push(cl, cl, cl);
          sIdxArr.push(0, 1, 0, 0);
          sWgtArr.push(wWaist, wChest, 0, 0);
        }
      }

      const 顶心点 = posArr.length / 3;
      posArr.push(0, 顶中心Y, 0);
      uvArr.push(0.5, 0);
      colArr.push(0.95, 0.95, 0.95);
      sIdxArr.push(1, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      const 底心点 = posArr.length / 3;
      posArr.push(0, 底中心Y, -0.02);
      uvArr.push(0.5, 1);
      colArr.push(0.75, 0.75, 0.75);
      sIdxArr.push(0, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      for (let r = 0; r < N环 - 1; r++) {
        const rA = r * N周;
        const rB = (r + 1) * N周;
        for (let p = 0; p < N周; p++) {
          const pN = (p + 1) % N周;
          const a = rA + p;
          const b = rB + p;
          const c = rA + pN;
          const d = rB + pN;
          triArr.push(a, b, c, c, b, d);
        }
      }
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        triArr.push(顶心点, p, pN);
        const last = (N环 - 1) * N周;
        triArr.push(底心点, last + pN, last + p);
      }

      const 躯干几何 = new THREE.BufferGeometry();
      躯干几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      躯干几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      躯干几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      躯干几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
      躯干几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
      躯干几何.setIndex(triArr);
      躯干几何.computeVertexNormals();

      this.腰骨 = new THREE.Bone();
      this.腰骨.position.set(0, -0.32, 0);
      this.胸肩骨 = new THREE.Bone();
      this.胸肩骨.position.set(0, 0.46, 0);
      this.腰骨.add(this.胸肩骨);

      const 躯干骨架 = new THREE.Skeleton([this.腰骨, this.胸肩骨]);
      const 躯干网格 = new THREE.SkinnedMesh(躯干几何, 花岗岩肌肉材);
      躯干网格.castShadow = true;
      躯干网格.receiveShadow = true;
      躯干网格.frustumCulled = false;
      躯干网格.add(this.腰骨);
      躯干网格.bind(躯干骨架);
      this.石身枢.add(躯干网格);
    }

    // 背后双石筒尾气喷口（绑在胸肩背阔肌后侧）
    this.尾气挂点组 = [];
    for (const sx of [-0.21, 0.21]) {
      const 石管 = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.28, 8), 铁石管材);
      石管.rotation.x = Math.PI / 2 + 0.18;
      石管.position.set(sx, 0.08, -0.44);
      石管.castShadow = true;
      this.胸肩骨.add(石管);

      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.12, -0.60);
      this.胸肩骨.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // -----------------------------------------
    // 二、萎缩加粗一圈、跑起来依然在屁股后乱飘的两条小细腿（绑在窄腰臀骨上）
    // -----------------------------------------
    const 建竹竿小腿 = (符号: number) => {
      const 大腿枢 = new THREE.Group();
      大腿枢.position.set(符号 * 0.11, -0.02, -0.06);
      this.腰骨.add(大腿枢);

      const 细大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.30, 8), 萎缩灰腿材);
      细大腿.position.y = -0.15;
      大腿枢.add(细大腿);

      const 竹节膝 = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), 深岩缝材);
      竹节膝.position.y = -0.30;
      大腿枢.add(竹节膝);

      const 小腿枢 = new THREE.Group();
      小腿枢.position.y = -0.30;
      大腿枢.add(小腿枢);

      const 细小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.29, 8), 萎缩灰腿材);
      细小腿.position.y = -0.145;
      小腿枢.add(细小腿);

      const 迷你碎石脚 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.058, 1), 深岩缝材);
      迷你碎石脚.scale.set(0.84, 0.44, 1.32);
      迷你碎石脚.position.set(0, -0.29, 0.036);
      小腿枢.add(迷你碎石脚);

      return { 大腿枢, 小腿枢 };
    };
    const 左竹 = 建竹竿小腿(1);
    const 右竹 = 建竹竿小腿(-1);
    this.左竹竿大腿 = 左竹.大腿枢;
    this.左竹竿小腿 = 左竹.小腿枢;
    this.右竹竿大腿 = 右竹.大腿枢;
    this.右竹竿小腿 = 右竹.小腿枢;

    // -----------------------------------------
    // 三、石脑壳 + 烈焰红唇 + 多束分段金色漂移长发（随胸肩联动）
    // -----------------------------------------
    this.石脑枢 = new THREE.Group();
    this.石脑枢.position.set(0, 0.50, 0.06);
    this.胸肩骨.add(this.石脑枢);

    const 石脑袋 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), 花岗岩石材);
    石脑袋.scale.set(1.06, 1.02, 1.08);
    石脑袋.position.set(0, 0.16, 0.04);
    石脑袋.castShadow = true;
    this.石脑枢.add(石脑袋);

    // 粗石眉骨与小眼神
    for (const sx of [-1, 1]) {
      const 石眉 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.048, 0.10), 深岩缝材);
      石眉.position.set(sx * 0.105, 0.245, 0.27);
      石眉.rotation.z = -sx * 0.22;
      this.石脑枢.add(石眉);

      const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), 眼白材);
      眼白.scale.set(1.15, 0.68, 0.6);
      眼白.position.set(sx * 0.105, 0.195, 0.265);
      const 黑瞳 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), 黑瞳材);
      黑瞳.position.set(sx * 0.102, 0.195, 0.288);
      this.石脑枢.add(眼白, 黑瞳);
      if (sx > 0) this.左石眼 = 黑瞳;
      else this.右石眼 = 黑瞳;
    }

    // 超醒目油亮烈焰红唇（可嘟嘴飞吻、呲牙！）
    this.红唇总枢 = new THREE.Group();
    this.红唇总枢.position.set(0, 0.055, 0.305);
    this.石脑枢.add(this.红唇总枢);

    const 唇腔 = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), 唇缝深材);
    唇腔.scale.set(1.42, 0.42, 0.45);
    this.红唇总枢.add(唇腔);

    this.上唇枢 = new THREE.Group();
    this.上唇枢.position.set(0, 0.028, 0.015);
    for (const sx of [-1, 1]) {
      const 上唇峰 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), 红唇材);
      上唇峰.scale.set(1.38, 0.64, 0.85);
      上唇峰.position.set(sx * 0.052, 0.008, 0);
      上唇峰.rotation.z = -sx * 0.22;
      this.上唇枢.add(上唇峰);
    }
    const 上唇心 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), 红唇材);
    上唇心.scale.set(1.15, 0.68, 0.92);
    上唇心.position.set(0, 0.012, 0.014);
    this.上唇枢.add(上唇心);
    this.红唇总枢.add(this.上唇枢);

    this.下唇枢 = new THREE.Group();
    this.下唇枢.position.set(0, -0.032, 0.015);
    const 下厚唇 = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.145, 6, 10), 红唇材);
    下厚唇.rotation.z = Math.PI / 2;
    下厚唇.scale.set(1.0, 1.0, 0.95);
    this.下唇枢.add(下厚唇);
    const 下唇高光 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), 唇高光材);
    下唇高光.scale.set(2.4, 0.42, 0.52);
    下唇高光.position.set(0.02, 0.012, 0.044);
    this.下唇枢.add(下唇高光);
    this.红唇总枢.add(this.下唇枢);

    // 工地亮黄安全帽：流线圆顶帽壳 + 加强顶筋 + 弧形遮阳帽檐 + 防撞内衬 + 荧光反光带 + 随风摆动双侧帽带
    this.安全帽枢 = new THREE.Group();
    this.安全帽枢.position.set(0, 0.28, 0.03);
    this.安全帽枢.scale.setScalar(hk);
    this.安全帽枢.rotation.x = -0.10;
    this.石脑枢.add(this.安全帽枢);

    const 帽壳剖面 = [
      new THREE.Vector2(0.328, -0.022),
      new THREE.Vector2(0.336, -0.012),
      new THREE.Vector2(0.320, 0.004),
      new THREE.Vector2(0.312, 0.035),
      new THREE.Vector2(0.304, 0.082),
      new THREE.Vector2(0.284, 0.135),
      new THREE.Vector2(0.238, 0.186),
      new THREE.Vector2(0.165, 0.224),
      new THREE.Vector2(0.082, 0.244),
      new THREE.Vector2(0.0, 0.250),
    ];
    const 帽壳几 = new THREE.LatheGeometry(帽壳剖面, 24);
    const 帽壳 = new THREE.Mesh(帽壳几, 安全帽黄材);
    帽壳.scale.set(1.06, 1.0, 1.12);
    帽壳.castShadow = true;
    帽壳.receiveShadow = true;
    this.安全帽枢.add(帽壳);

    // 帽顶主加强筋与双侧防砸筋骨
    const 中顶筋线 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, 0.345),
      new THREE.Vector3(0, 0.155, 0.275),
      new THREE.Vector3(0, 0.256, 0.04),
      new THREE.Vector3(0, 0.232, -0.175),
      new THREE.Vector3(0, 0.045, -0.345),
    ]);
    const 中顶筋 = new THREE.Mesh(new THREE.TubeGeometry(中顶筋线, 18, 0.024, 8, false), 安全帽黄材);
    中顶筋.scale.set(1.45, 0.72, 1.0);
    中顶筋.castShadow = true;
    this.安全帽枢.add(中顶筋);

    for (const sx of [-1, 1]) {
      const 侧顶筋线 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.125, 0.055, 0.285),
        new THREE.Vector3(sx * 0.135, 0.188, 0.16),
        new THREE.Vector3(sx * 0.132, 0.218, -0.04),
        new THREE.Vector3(sx * 0.120, 0.125, -0.255),
      ]);
      const 侧顶筋 = new THREE.Mesh(new THREE.TubeGeometry(侧顶筋线, 14, 0.013, 6, false), 安全帽黄材);
      this.安全帽枢.add(侧顶筋);
    }

    // 弧形工地帽檐（遮阳但保留下方石眉与小眼睛完整外露）
    const 帽檐弧形 = new THREE.Shape();
    帽檐弧形.absarc(0, 0, 0.445, Math.PI * 0.16, Math.PI * 0.84, false);
    帽檐弧形.absarc(0, 0, 0.318, Math.PI * 0.84, Math.PI * 0.16, true);
    帽檐弧形.closePath();
    const 帽檐几 = new THREE.ExtrudeGeometry(帽檐弧形, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 18,
    });
    帽檐几.rotateX(Math.PI / 2);
    const 前帽檐 = new THREE.Mesh(帽檐几, 安全帽黄材);
    前帽檐.scale.set(1.04, 1.0, 1.08);
    前帽檐.position.set(0, -0.005, 0.03);
    前帽檐.rotation.x = 0.06;
    前帽檐.castShadow = true;
    this.安全帽枢.add(前帽檐);

    // 帽沿内衬箍 + 高亮反光条 + 铭牌黑徽
    const 内衬箍 = new THREE.Mesh(new THREE.TorusGeometry(0.308, 0.024, 8, 22), 帽内衬材);
    内衬箍.rotation.x = Math.PI / 2;
    内衬箍.scale.set(1.05, 1.12, 1.0);
    内衬箍.position.set(0, -0.022, 0);
    this.安全帽枢.add(内衬箍);

    const 反光环 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.320, 0.326, 0.028, 20, 1, true, Math.PI * 0.24, Math.PI * 1.52),
      帽反光材
    );
    反光环.scale.set(1.06, 1.0, 1.12);
    反光环.position.set(0, 0.018, 0);
    this.安全帽枢.add(反光环);

    const 帽徽座 = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.018, 12), 帽内衬材);
    帽徽座.rotation.x = Math.PI / 2 - 0.32;
    帽徽座.position.set(0, 0.095, 0.342);
    this.安全帽枢.add(帽徽座);

    const 帽徽标 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 10), 帽反光材);
    帽徽标.rotation.x = Math.PI / 2 - 0.32;
    帽徽标.position.set(0, 0.095, 0.345);
    this.安全帽枢.add(帽徽标);

    // 两侧挂耳反光安全帽带（二阶弹簧随极速与漂移甩飞）
    const 帽带形 = new THREE.Shape();
    帽带形.moveTo(-0.022, 0);
    帽带形.lineTo(0.022, 0);
    帽带形.quadraticCurveTo(0.024, -0.08, 0.018, -0.14);
    帽带形.quadraticCurveTo(0, -0.155, -0.018, -0.14);
    帽带形.quadraticCurveTo(-0.024, -0.08, -0.022, 0);
    const 帽带段几 = new THREE.ExtrudeGeometry(帽带形, {
      depth: 0.010,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    帽带段几.translate(0, 0, -0.005);

    this.帽带组 = [];
    for (const sx of [-1, 1]) {
      const 侧耳槽 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 10), 帽内衬材);
      侧耳槽.rotation.z = Math.PI / 2;
      侧耳槽.position.set(sx * 0.334, 0.008, 0.02);
      this.安全帽枢.add(侧耳槽);

      const 根枢 = new THREE.Group();
      根枢.position.set(sx * 0.325, -0.015, 0.015);
      根枢.rotation.z = sx * 0.14;
      this.安全帽枢.add(根枢);

      const 上带 = new THREE.Mesh(帽带段几, 帽带材);
      根枢.add(上带);

      const 梢枢 = new THREE.Group();
      梢枢.position.set(0, -0.135, 0);
      根枢.add(梢枢);

      const 下带 = new THREE.Mesh(帽带段几, 帽反光材);
      下带.scale.set(0.92, 0.85, 0.9);
      梢枢.add(下带);

      this.帽带组.push({
        根枢,
        梢枢,
        基础Z: sx * 0.14,
        相位偏: sx > 0 ? 0 : 1.35,
      });
    }

    // -----------------------------------------
    // 四、雕塑级连续蒙皮巨臂 + 精巧五指关节手掌（告别几何体硬拼！）
    // -----------------------------------------
    const 建精巧五指石掌 = (符号: number): 精巧五指组 => {
      const 掌枢 = new THREE.Group();
      掌枢.rotation.order = 'YXZ';

      // 1. 雕刻斜角手掌主体（ExtrudeGeometry 带圆润倒角）
      const pw = 0.142 * ak; // 半掌宽（总宽 0.284*ak）
      const ph = 0.235 * ak; // 掌长
      const pd = 0.088 * ak; // 掌厚
      const palmShape = new THREE.Shape();
      palmShape.moveTo(-pw * 0.78, 0);
      palmShape.lineTo(pw * 0.78, 0);
      palmShape.quadraticCurveTo(pw * 1.02, -ph * 0.42, pw * 1.04, -ph * 0.84);
      palmShape.quadraticCurveTo(pw * 0.45, -ph * 1.03, 0, -ph * 1.04);
      palmShape.quadraticCurveTo(-pw * 0.45, -ph * 1.00, -pw * 0.96, -ph * 0.80);
      palmShape.quadraticCurveTo(-pw * 0.98, -ph * 0.38, -pw * 0.78, 0);

      const 掌心几何 = new THREE.ExtrudeGeometry(palmShape, {
        depth: pd,
        bevelEnabled: true,
        bevelThickness: 0.022 * ak,
        bevelSize: 0.018 * ak,
        bevelSegments: 3,
        curveSegments: 10,
      });
      掌心几何.translate(0, 0, -pd * 0.5);
      const 掌心 = new THREE.Mesh(掌心几何, 花岗岩石材);
      掌心.castShadow = true;
      掌心.receiveShadow = true;
      掌枢.add(掌心);

      // 腕骨隆起 + 大鱼际肌群 + 小鱼际肌群 + 掌背四条肌腱骨脊（掌心朝 +Z，手背朝 -Z，拇指在 符号 * X 侧）
      const 大鱼际 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * ak, 10, 8), 花岗岩石材);
      大鱼际.scale.set(0.88, 1.48, 0.74);
      大鱼际.position.set(符号 * 0.078 * ak, -ph * 0.48, 0.036 * ak);
      大鱼际.rotation.z = -符号 * 0.22;
      掌枢.add(大鱼际);

      const 小鱼际 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * ak, 8, 8), 花岗岩石材);
      小鱼际.scale.set(0.74, 1.56, 0.68);
      小鱼际.position.set(-符号 * 0.098 * ak, -ph * 0.52, 0.030 * ak);
      掌枢.add(小鱼际);

      // 掌心横纹肌丘（指根垫）
      const 指根肉垫 = new THREE.Mesh(new THREE.CapsuleGeometry(0.028 * ak, 0.18 * ak, 4, 8), 指节岩材);
      指根肉垫.rotation.z = Math.PI / 2;
      指根肉垫.position.set(0, -ph * 0.88, 0.036 * ak);
      掌枢.add(指根肉垫);

      // 2. 四根精巧三节手指（食指、中指、无名指、小指）
      const 指配置 = [
        { x: 符号 * 0.098 * ak, y: -ph * 0.94, len: 0.94, th: 1.00, splay: 0.07, nat: 0.26 },
        { x: 符号 * 0.032 * ak, y: -ph * 0.99, len: 1.06, th: 1.04, splay: 0.02, nat: 0.30 },
        { x: -符号 * 0.034 * ak, y: -ph * 0.96, len: 0.97, th: 0.96, splay: -0.03, nat: 0.34 },
        { x: -符号 * 0.096 * ak, y: -ph * 0.88, len: 0.78, th: 0.82, splay: -0.09, nat: 0.40 },
      ];

      const 四指: 精巧五指组['四指'] = [];
      for (const cfg of 指配置) {
        // 掌背肌腱隆起线条
        const 掌背筋 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * ak, 0.017 * ak, ph * 0.68, 6), 指节岩材);
        掌背筋.position.set(cfg.x * 0.86, -ph * 0.52, -0.048 * ak);
        掌背筋.rotation.z = Math.atan2(cfg.x * 0.18, ph * 0.68);
        掌枢.add(掌背筋);

        const L1 = 0.118 * cfg.len * ak;
        const L2 = 0.088 * cfg.len * ak;
        const L3 = 0.068 * cfg.len * ak;
        const R0 = 0.032 * cfg.th * ak;

        const 基枢 = new THREE.Group();
        基枢.position.set(cfg.x, cfg.y, 0.004 * ak);
        掌枢.add(基枢);

        const 基节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 1.05, 8, 7), 指节岩材);
        基枢.add(基节球);
        const 近指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.96, R0 * 0.84, L1, 8), 花岗岩石材);
        近指骨.position.y = -L1 * 0.5;
        近指骨.castShadow = true;
        基枢.add(近指骨);

        const 中枢 = new THREE.Group();
        中枢.position.y = -L1;
        基枢.add(中枢);

        const 中节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.88, 8, 7), 指节岩材);
        中枢.add(中节球);
        const 中指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.84, R0 * 0.72, L2, 8), 花岗岩石材);
        中指骨.position.y = -L2 * 0.5;
        中指骨.castShadow = true;
        中枢.add(中指骨);

        const 末枢 = new THREE.Group();
        末枢.position.y = -L2;
        中枢.add(末枢);

        const 末节球 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.74, 7, 6), 指节岩材);
        末枢.add(末节球);
        const 远指骨 = new THREE.Mesh(new THREE.CylinderGeometry(R0 * 0.72, R0 * 0.54, L3, 8), 花岗岩石材);
        远指骨.position.y = -L3 * 0.5;
        远指骨.castShadow = true;
        末枢.add(远指骨);

        const 指尖帽 = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.54, 7, 6), 花岗岩石材);
        指尖帽.position.y = -L3;
        末枢.add(指尖帽);

        // 精巧石指甲面（位于远节手背 -Z 侧）
        const 指甲 = new THREE.Mesh(new THREE.BoxGeometry(R0 * 0.95, L3 * 0.58, 0.008 * ak), 指甲光材);
        指甲.position.set(0, -L3 * 0.62, -R0 * 0.60);
        末枢.add(指甲);

        四指.push({
          基枢,
          中枢,
          末枢,
          基础外展: cfg.splay,
          自然曲: cfg.nat,
        });
      }

      // 3. 灵活可对握的精巧石大拇指（双关节：近节 + 远节 + 指甲）
      const 拇基枢 = new THREE.Group();
      拇基枢.position.set(符号 * 0.136 * ak, -ph * 0.42, 0.034 * ak);
      掌枢.add(拇基枢);

      const 拇R = 0.038 * ak;
      const 拇L1 = 0.106 * ak;
      const 拇L2 = 0.084 * ak;

      const 拇基球 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 1.05, 8, 7), 指节岩材);
      拇基枢.add(拇基球);
      const 拇近节 = new THREE.Mesh(new THREE.CylinderGeometry(拇R * 0.96, 拇R * 0.84, 拇L1, 8), 花岗岩石材);
      拇近节.position.y = -拇L1 * 0.5;
      拇近节.castShadow = true;
      拇基枢.add(拇近节);

      const 拇末枢 = new THREE.Group();
      拇末枢.position.y = -拇L1;
      拇基枢.add(拇末枢);

      const 拇末球 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 0.86, 8, 7), 指节岩材);
      拇末枢.add(拇末球);
      const 拇远节 = new THREE.Mesh(new THREE.CylinderGeometry(拇R * 0.82, 拇R * 0.60, 拇L2, 8), 花岗岩石材);
      拇远节.position.y = -拇L2 * 0.5;
      拇远节.castShadow = true;
      拇末枢.add(拇远节);

      const 拇指尖 = new THREE.Mesh(new THREE.SphereGeometry(拇R * 0.60, 7, 6), 花岗岩石材);
      拇指尖.position.y = -拇L2;
      拇末枢.add(拇指尖);

      const 拇指甲 = new THREE.Mesh(new THREE.BoxGeometry(拇R * 1.02, 拇L2 * 0.56, 0.009 * ak), 指甲光材);
      拇指甲.position.set(0, -拇L2 * 0.60, -拇R * 0.66);
      拇末枢.add(拇指甲);

      return {
        掌枢,
        四指,
        拇指: { 基枢: 拇基枢, 末枢: 拇末枢, 符号 },
      };
    };

    const 建雕塑级巨臂 = (符号: number): 石怪巨臂组 => {
      const N周 = 24;
      const N环 = 38;
      const posArr: number[] = [];
      const uvArr: number[] = [];
      const colArr: number[] = [];
      const sIdxArr: number[] = [];
      const sWgtArr: number[] = [];
      const triArr: number[] = [];

      // 骨骼下标：0=骨_肩, 1=骨_上臂, 2=骨_二头肌泵, 3=骨_肘, 4=骨_前臂, 5=骨_腕
      const 臂总长 = 1.24; // y 从 +0.16 (三角肌顶) 到 -1.08 (手腕)
      for (let r = 0; r < N环; r++) {
        const u = r / (N环 - 1);
        const yCoord = 0.16 - u * 臂总长;

        // 沿臂长的肌束剖面控制
        let baseR = 0.16 * ak;
        if (u < 0.24) {
          // 三角肌肩冠：饱满圆弧肩峰，至止点微收束
          const k = u / 0.24;
          baseR = ak * (0.14 + Math.sin(k * Math.PI * 0.85) * 0.17);
        } else if (u < 0.56) {
          // 上臂：比施瓦辛格还夸张的二头/三头肌围度
          const k = (u - 0.24) / 0.32;
          baseR = ak * (0.21 + Math.sin(k * Math.PI) * 0.105);
        } else if (u < 0.64) {
          // 肘节微收束
          const k = (u - 0.56) / 0.08;
          baseR = ak * (0.21 - Math.sin(k * Math.PI) * 0.025);
        } else {
          // 前臂：上段肱桡肌暴胀 -> 稳步收束至结实腕部
          const k = (u - 0.64) / 0.36;
          const flare = Math.exp(-Math.pow((k - 0.24) / 0.24, 2)) * 0.075;
          baseR = ak * (0.205 - k * 0.085 + flare);
        }

        // 蒙皮权重分配
        const wUpElbow = 平滑阶跃(0.46, 0.64, u);
        const wElbowFore = 平滑阶跃(0.64, 0.90, u);
        const wForeWrist = 平滑阶跃(0.90, 1.0, u);

        const wShoulder = (1 - 平滑阶跃(0.06, 0.20, u)) * 0.72;
        const wBicepPump = Math.exp(-Math.pow((u - 0.36) / 0.11, 2)) * 0.62 * (1 - wUpElbow);
        const wUpper = Math.max(0, 1 - wShoulder - wUpElbow - wBicepPump);
        const wElbow = Math.max(0, wUpElbow * (1 - wElbowFore));
        const wForearm = Math.max(0, wElbowFore * (1 - wForeWrist));
        const wWrist = wForeWrist;

        for (let p = 0; p < N周; p++) {
          const ang = (p / N周) * Math.PI * 2;
          const sA = Math.sin(ang); // +1 左(-X/+X按方向)
          const cA = Math.cos(ang); // +1 前(二头/掌面), -1 后(三头/肘尖)
          const outX = 符号 * sA; // +1 外侧面, -1 内侧面
          let rMod = baseR;
          let shade = 1.0;

          // 1. 三角肌三束拉丝与止点 V 型深沟
          const deltEnv = Math.exp(-Math.pow((u - 0.13) / 0.09, 2));
          if (deltEnv > 0.05) {
            const frontHead = Math.max(0, cA) * Math.exp(-Math.pow((outX - 0.35) / 0.45, 2));
            const sideHead = Math.max(0, outX) * Math.exp(-Math.pow(cA / 0.55, 2));
            const rearHead = Math.max(0, -cA) * Math.exp(-Math.pow((outX - 0.30) / 0.45, 2));
            const headBump = frontHead * 0.048 + sideHead * 0.062 + rearHead * 0.044;
            const striation = (Math.sin(ang * 6) * 0.5 + 0.5) * 0.012;
            rMod += deltEnv * ak * (headBump + striation);
            shade += deltEnv * (headBump * 1.4 - 0.04);
          }
          const deltV = Math.exp(-Math.pow((u - 0.24) / 0.032, 2)) * Math.max(0, outX + 0.2);
          rMod -= deltV * ak * 0.032;
          shade -= deltV * 0.25;

          // 2. 上臂：超大二头肌峰（带长短头分沟） + 内外侧深肌间隔线 + 马蹄形三头肌！
          const upperEnv = Math.exp(-Math.pow((u - 0.38) / 0.13, 2));
          if (upperEnv > 0.05) {
            const bicepPeak = cA > 0 ? Math.pow(cA, 1.35) * 0.098 : 0;
            const bicepSplit = cA > 0.3 ? Math.exp(-Math.pow(outX / 0.22, 2)) * 0.016 : 0;
            // 外侧/内侧二头与三头肌分隔深槽（肌肉线条核心！）
            const septum = Math.exp(-Math.pow((cA + 0.06) / 0.22, 2));
            // 背面马蹄形三头肌双峰 + 肌腱平切
            const tricepLat = cA < 0 ? Math.pow(-cA, 1.1) * Math.exp(-Math.pow((outX - 0.45) / 0.42, 2)) * 0.078 : 0;
            const tricepLong = cA < 0 ? Math.pow(-cA, 1.1) * Math.exp(-Math.pow((outX + 0.45) / 0.42, 2)) * 0.072 : 0;
            const tricepNotch = cA < -0.5 ? Math.exp(-Math.pow(outX / 0.22, 2)) * Math.exp(-Math.pow((u - 0.46) / 0.06, 2)) * 0.036 : 0;

            rMod += upperEnv * ak * (bicepPeak - bicepSplit - septum * 0.038 + tricepLat + tricepLong - tricepNotch);
            shade += upperEnv * ((bicepPeak + tricepLat) * 0.8 - septum * 0.32 - bicepSplit * 3.5 - tricepNotch * 2.5);
          }

          // 3. 肘窝前褶与后肘尖（尺骨鹰嘴）
          const elbowEnv = Math.exp(-Math.pow((u - 0.58) / 0.045, 2));
          if (elbowEnv > 0.05) {
            const olecranon = cA < -0.45 ? Math.pow(-cA, 1.5) * 0.038 : 0;
            const crease = cA > 0.45 ? cA * 0.024 : 0;
            rMod += elbowEnv * ak * (olecranon - crease);
            shade -= elbowEnv * (crease * 4.5 + Math.abs(outX) * 0.06);
          }

          // 4. 前臂：粗壮肱桡肌外脊 + 屈肌/伸肌两条纵向肌肉沟！
          const foreEnv = Math.exp(-Math.pow((u - 0.74) / 0.14, 2));
          if (foreEnv > 0.05) {
            const brachio = Math.max(0, outX * 0.7 + cA * 0.6) * 0.052;
            const flexor = cA > 0.15 ? Math.exp(-Math.pow((outX + 0.35) / 0.42, 2)) * 0.042 : 0;
            const foreGrooves = Math.exp(-Math.pow((cA - 0.25) / 0.14, 2)) + Math.exp(-Math.pow((cA + 0.32) / 0.14, 2));
            rMod += foreEnv * ak * (brachio + flexor - foreGrooves * 0.018);
            shade += foreEnv * ((brachio + flexor) * 1.1 - foreGrooves * 0.18);
          }

          // 腕部扁圆造型（横宽纵略扁）
          const wristFlat = 平滑阶跃(0.86, 1.0, u);
          const rx = rMod * (1.02 + wristFlat * 0.12);
          const rz = rMod * (1.00 - wristFlat * 0.20);

          posArr.push(sA * rx, yCoord, cA * rz);
          uvArr.push(1 - Math.abs((p / N周) * 2 - 1), u * 1.8);
          const cl = Math.max(0.56, Math.min(1.12, shade));
          colArr.push(cl, cl, cl);

          const weights: [number, number][] = [
            [0, wShoulder],
            [1, wUpper],
            [2, wBicepPump],
            [3, wElbow],
            [4, wForearm],
            [5, wWrist],
          ].sort((a, b) => b[1] - a[1]) as [number, number][];
          const top4 = weights.slice(0, 4);
          const sum = top4.reduce((acc, v) => acc + v[1], 0) || 1;
          for (let k = 0; k < 4; k++) {
            sIdxArr.push(top4[k][0]);
            sWgtArr.push(top4[k][1] / sum);
          }
        }
      }

      const 顶心 = posArr.length / 3;
      posArr.push(0, 0.17, 0);
      uvArr.push(0.5, 0);
      colArr.push(0.95, 0.95, 0.95);
      sIdxArr.push(0, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      const 底心 = posArr.length / 3;
      posArr.push(0, -1.08, 0);
      uvArr.push(0.5, 1);
      colArr.push(0.82, 0.82, 0.82);
      sIdxArr.push(5, 0, 0, 0);
      sWgtArr.push(1, 0, 0, 0);

      for (let r = 0; r < N环 - 1; r++) {
        const rA = r * N周;
        const rB = (r + 1) * N周;
        for (let p = 0; p < N周; p++) {
          const pN = (p + 1) % N周;
          const a = rA + p;
          const b = rB + p;
          const c = rA + pN;
          const d = rB + pN;
          triArr.push(a, b, c, c, b, d);
        }
      }
      for (let p = 0; p < N周; p++) {
        const pN = (p + 1) % N周;
        triArr.push(顶心, p, pN);
        const last = (N环 - 1) * N周;
        triArr.push(底心, last + pN, last + p);
      }

      const 臂几何 = new THREE.BufferGeometry();
      臂几何.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      臂几何.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      臂几何.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      臂几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdxArr, 4));
      臂几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgtArr, 4));
      臂几何.setIndex(triArr);
      臂几何.computeVertexNormals();

      const 大臂枢 = new THREE.Group();
      大臂枢.position.set(符号 * 0.56, 0.27, 0.03);
      this.胸肩骨.add(大臂枢);

      const 肩骨 = new THREE.Bone();
      const 上臂骨 = new THREE.Bone();
      上臂骨.position.set(0, -0.02, 0);
      肩骨.add(上臂骨);

      const 二头肌泵骨 = new THREE.Bone();
      二头肌泵骨.position.set(0, -0.26, 0);
      上臂骨.add(二头肌泵骨);

      const 小臂枢 = new THREE.Bone();
      小臂枢.position.set(0, -0.56, 0);
      上臂骨.add(小臂枢);

      const 前臂扭骨 = new THREE.Bone();
      前臂扭骨.position.set(0, -0.24, 0);
      小臂枢.add(前臂扭骨);

      const 腕枢 = new THREE.Bone();
      腕枢.position.set(0, -0.26, 0);
      前臂扭骨.add(腕枢);

      const 臂骨架 = new THREE.Skeleton([肩骨, 上臂骨, 二头肌泵骨, 小臂枢, 前臂扭骨, 腕枢]);
      const 臂网格 = new THREE.SkinnedMesh(臂几何, 花岗岩肌肉材);
      臂网格.castShadow = true;
      臂网格.receiveShadow = true;
      臂网格.frustumCulled = false;
      臂网格.add(肩骨);
      臂网格.bind(臂骨架);
      大臂枢.add(臂网格);

      const 手掌 = 建精巧五指石掌(符号);
      腕枢.add(手掌.掌枢);

      const 掌跟点 = new THREE.Object3D();
      掌跟点.position.set(0, -0.04 * ak, 0.066 * ak);
      手掌.掌枢.add(掌跟点);

      const 拳底点 = new THREE.Object3D();
      拳底点.position.set(0, -0.22 * ak, 0.066 * ak);
      手掌.掌枢.add(拳底点);

      const 指尖点 = new THREE.Object3D();
      指尖点.position.set(0, -0.50 * ak, 0.032 * ak);
      手掌.掌枢.add(指尖点);

      return { 大臂枢, 上臂骨, 二头肌泵骨, 小臂枢, 前臂扭骨, 腕枢, 手掌, 掌跟点, 拳底点, 指尖点 };
    };

    this.左巨臂 = 建雕塑级巨臂(1);
    this.右巨臂 = 建雕塑级巨臂(-1);

    // -----------------------------------------
    // 五、石拳/手掌摩擦路面火花池与石粉灰尘池
    // -----------------------------------------
    const 火花几何 = new THREE.DodecahedronGeometry(0.068, 0);
    for (let i = 0; i < 28; i++) {
      const 材质 = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x525866 : i % 2 === 0 ? 0x7b808a : 0xa3a8b0,
        roughness: 0.94,
        metalness: 0.05,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(火花几何, 材质);
      mesh.visible = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.火花池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.28,
      });
    }

    const 石粉几何 = new THREE.DodecahedronGeometry(0.13, 0);
    for (let i = 0; i < 22; i++) {
      const 材质 = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x9ca3af : 0xb8b2a6,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(石粉几何, 材质);
      mesh.visible = false;
      this.标记非导出特效(mesh);
      this.模型组.add(mesh);
      this.石粉池.push({
        mesh,
        材质,
        位置: new THREE.Vector3(),
        速度: new THREE.Vector3(),
        存活时间: 999,
        寿命: 0.38,
        初始大小: 1,
        初始透明度: 0.56,
      });
    }

    // -----------------------------------------
    // 六、金发飘飞与巨臂飙车残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 影石材 = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0, depthWrite: false });
      const 影发材 = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, depthWrite: false });
      const 材质组 = [影石材, 影发材];

      const 身枢 = new THREE.Group();
      身枢.position.set(0, 0.96, 0);
      影组.add(身枢);

      const 影躯 = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.22, 0.92, 10), 影石材);
      影躯.scale.set(1.18, 1.0, 0.72);
      影躯.position.set(0, 0.14, 0.02);
      身枢.add(影躯);

      const 建影巨臂 = (符号: number) => {
        const 臂 = new THREE.Group();
        臂.position.set(符号 * 0.56, 0.41, 0.03);
        const 柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * ak, 0.16 * ak, 1.08, 7), 影石材);
        柱.position.y = -0.54;
        const 掌 = new THREE.Mesh(new THREE.BoxGeometry(0.28 * ak, 0.38 * ak, 0.18 * ak), 影石材);
        掌.position.set(0, -1.16, 0.04);
        臂.add(柱, 掌);
        身枢.add(臂);
        return 臂;
      };
      const 影左臂 = 建影巨臂(1);
      const 影右臂 = 建影巨臂(-1);

      const 影帽片 = new THREE.Group();
      影帽片.position.set(0, 1.02, 0.04);
      影帽片.scale.setScalar(hk);
      const 影帽顶 = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        影发材
      );
      影帽顶.scale.set(1.06, 0.9, 1.12);
      const 影帽檐 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.43, 0.026, 10, 1, false, -Math.PI * 0.34, Math.PI * 0.68),
        影发材
      );
      影帽檐.position.set(0, 0.0, 0.03);
      影帽片.add(影帽顶, 影帽檐);
      身枢.add(影帽片);

      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        材质组,
        身倾X: 0,
        左臂角X: 0,
        左臂角Z: 0,
        右臂角X: 0,
        右臂角Z: 0,
        发飘角Z: 0,
        身枢,
        左臂: 影左臂,
        右臂: 影右臂,
        发片: 影帽片,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        存活时间: 999,
        寿命: 0.22,
        初始透明度: 0.34,
      });
    }

    // -----------------------------------------
    // 七、左右手掌/拳底专属漂移触点（只靠双手接触赛道！）
    // -----------------------------------------
    this.漂移触点组 = [];
    for (const [后缀, 挂点] of [
      ['stone-fist-l', this.左巨臂.拳底点],
      ['stone-fist-r', this.右巨臂.拳底点],
    ] as const) {
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点,
        贴地: true,
        宽: 0.38 * ak,
        轨色: [0.42, 0.44, 0.48],
        烟色: [0.76, 0.72, 0.66],
        烟起大: 1.35,
        烟终大: 3.6,
        烟频: 50,
        烟浓: 0.48,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 写手掌手指(
    掌: 精巧五指组,
    总曲: number,
    张开: number,
    拇曲: number,
    拇外展: number,
    食指直?: number,
    微颤?: number,
    四指曲?: number[],
    四指外展?: number[]
  ) {
    for (let i = 0; i < 掌.四指.length; i++) {
      const f = 掌.四指[i];
      const 颤 = 微颤 ? Math.sin(微颤 + i * 1.4) * 0.06 : 0;
      const 单曲 =
        四指曲 && 四指曲[i] !== undefined
          ? 四指曲[i]
          : i === 0 && 食指直 !== undefined
            ? 食指直
            : Math.max(0.02, 总曲 + (总曲 > 0.14 ? f.自然曲 * 0.16 : 0));
      const 节1 = -(单曲 * 0.88 + 颤);
      const 节2 = -(单曲 * 1.05 + 颤 * 0.7);
      const 节3 = -(单曲 * 0.76);
      const 外展Z =
        四指外展 && 四指外展[i] !== undefined
          ? 掌.拇指.符号 * 四指外展[i]
          : 掌.拇指.符号 * (f.基础外展 * (0.4 + 张开 * 2.4));
      f.基枢.rotation.set(节1, 0, 外展Z);
      f.中枢.rotation.set(节2, 0, 0);
      f.末枢.rotation.set(节3, 0, 0);
    }
    const s = 掌.拇指.符号;
    掌.拇指.基枢.rotation.set(-拇曲 * 0.82, -s * (0.35 + 拇曲 * 0.35), s * (0.28 + 拇外展));
    掌.拇指.末枢.rotation.set(-拇曲 * 0.95, 0, 0);
  }

  private 步进弹簧(当前: number, 速度: number, 目标: number, 刚度: number, 阻尼: number, dt: number): [number, number] {
    const a = (目标 - 当前) * 刚度 - 速度 * 阻尼;
    const ns = 速度 + a * dt;
    return [当前 + ns * dt, ns];
  }

  private 喷发拳底石粉火花(本地原点: THREE.Vector3, 火花数: number, 石粉数: number, 强度: number) {
    for (let k = 0; k < 火花数; k++) {
      const 颗 =
        this.火花池.find((p) => p.存活时间 >= p.寿命) ||
        this.火花池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      颗.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.34,
        Math.max(0.03, 本地原点.y + 0.03),
        本地原点.z + (Math.random() - 0.5) * 0.34
      );
      颗.速度.set(
        (Math.random() - 0.5) * (3.0 + 强度 * 2.4),
        1.8 + Math.random() * (3.0 + 强度 * 2.2),
        -(3.2 + Math.random() * (4.4 + 强度 * 3.8))
      );
      颗.存活时间 = 0;
      颗.寿命 = 0.20 + Math.random() * 0.14;
      颗.mesh.visible = true;
    }

    for (let k = 0; k < 石粉数; k++) {
      const 团 =
        this.石粉池.find((p) => p.存活时间 >= p.寿命) ||
        this.石粉池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
      团.位置.set(
        本地原点.x + (Math.random() - 0.5) * 0.38,
        Math.max(0.08, 本地原点.y + 0.09),
        本地原点.z + (Math.random() - 0.5) * 0.38
      );
      团.速度.set(
        (Math.random() - 0.5) * (1.8 + 强度 * 1.2),
        0.8 + Math.random() * (1.4 + 强度 * 1.0),
        -(1.8 + Math.random() * (2.6 + 强度 * 1.8))
      );
      团.初始大小 = 0.8 + Math.random() * (0.5 + 强度 * 0.4);
      团.初始透明度 = 0.46 + 强度 * 0.18;
      团.存活时间 = 0;
      团.寿命 = 0.26 + Math.random() * 0.16;
      团.mesh.visible = true;
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const ak = this.参数.手臂夸张度 || 1.08;

    this.总枢.position.set(0, 0, 0);
    this.总枢.rotation.set(0, 0, 0);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 是否腾空 = !!环境?.是否腾空;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是急刹 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是冲线 = this.当前动作 === '庆祝';
    const 是飞天 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是攻击 = 是左攻 || 是右攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.90) : null;
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是转弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空最终 = 是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    const 攻相01 = 是攻击 || 是普攻 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    let 刺拳蓄 = 0;
    let 刺拳伸 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.72) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.48) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.72) / 0.28) * 0.15;
      }
    } else if (是普攻) {
      // 标准刺拳节奏：0..0.16 紧凑沉肩微蓄 -> 0.16..0.38 闪电出拳贯直 -> 0.38..0.72 极速收拳回架 -> 0.72..1.0 护架微弹
      if (攻相01 < 0.16) {
        刺拳蓄 = Math.sin((攻相01 / 0.16) * (Math.PI * 0.5));
      } else if (攻相01 < 0.38) {
        const u = (攻相01 - 0.16) / 0.22;
        刺拳蓄 = 1 - u;
        刺拳伸 = Math.pow(Math.sin(u * (Math.PI * 0.5)), 0.55);
      } else if (攻相01 < 0.74) {
        const u = (攻相01 - 0.38) / 0.36;
        刺拳伸 = Math.pow(Math.cos(u * (Math.PI * 0.5)), 1.35);
      } else {
        刺拳伸 = 0;
      }
      攻蓄力 = 刺拳蓄;
      攻出击 = 刺拳伸;
    }
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 攻相01, 0xf97316, 0xe2e8f0, 2.08, 1.44, 0.04);

    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在跑动 = !是死亡 && !是吟唱 && (有效速 > 0.5 || 加速中 || 是转弯);

    const 步频倍率 = 是大喷 ? 1.80 : 是双喷 ? 1.55 : 是小喷 ? 1.28 : 1.0;
    const 步频 = (4.6 + (有效速 / 36) * 9.2) * 步频倍率;
    if (正在跑动) {
      this.步态相位 += dt * 步频;
    }

    const 漂移角 = 环境?.漂移侧滑角 || 0;
    const 实况漂移 = Math.abs(漂移角) > 0.08 && !是否腾空最终 && !是冲线 && !是急刹 && !是打晕 && !是撞车 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱;
    const 演示漂移 = !环境 && 是转弯 && Math.abs(侧偏) > 0.22;
    const 目标漂权 = 实况漂移
      ? Math.min(1, (Math.abs(漂移角) - 0.08) / 0.24)
      : 演示漂移
        ? Math.min(1, (Math.abs(侧偏) - 0.22) / 0.40)
        : 0;
    this.漂移权重 += (目标漂权 - this.漂移权重) * (1 - Math.exp(-12 * dt));
    if (目标漂权 > 0.05) {
      const 目标向 = Math.sign(实况漂移 ? 漂移角 : 侧偏);
      if (目标向 !== 0) this.平滑漂移向 = 目标向;
    }
    const 漂权 = this.漂移权重;
    const 漂向 = this.平滑漂移向;

    // 加速或滞空时身体和腿脚往后飘的强度
    const 目标后飘 =
      !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱
        ? 是飞天
          ? 0.65
          : 是大喷
            ? 1.0
            : 是双喷
              ? 0.80
              : 是小喷
                ? 0.58
                : 有效速 > 24
                  ? Math.min(0.28, ((有效速 - 24) / 22) * 0.28)
                  : 0
        : 0;
    this.后飘权 += (目标后飘 - this.后飘权) * (1 - Math.exp(-9 * dt));
    const 后飘 = this.后飘权;

    let 总高Y = 0;
    let 总倾X = 0;
    let 总倾Z = 0;
    let 总转Y = 0;

    let 石身倾X = 0;
    let 石身Z = 0;
    let 腰仰X = 0;
    let 腰扭Y = 0;
    let 腰倾Z = 0;
    let 胸扭Y = 0;
    let 胸仰X = 0;

    let 左臂X = 0.06;
    let 左臂Z = 0.16;
    let 左臂Y = 0;
    let 左肘X = -0.18;
    let 左前臂旋 = 0;
    let 左掌Y = 0;
    let 左腕X = 0;
    let 左腕Z = 0;
    let 左臂泵 = 1.0;

    let 右臂X = 0.06;
    let 右臂Z = -0.16;
    let 右臂Y = 0;
    let 右肘X = -0.18;
    let 右前臂旋 = 0;
    let 右掌Y = 0;
    let 右腕X = 0;
    let 右腕Z = 0;
    let 右臂泵 = 1.0;

    // 五指手势控制状态
    let 左指曲 = 0.45;
    let 左指张 = 0.12;
    let 左拇曲 = 0.40;
    let 左拇张 = 0.12;
    let 左食指直: number | undefined;
    let 左指颤 = 0;
    let 左四指曲: number[] | undefined;
    let 左四指外展: number[] | undefined;

    let 右指曲 = 0.45;
    let 右指张 = 0.12;
    let 右拇曲 = 0.40;
    let 右拇张 = 0.12;
    let 右食指直: number | undefined;
    let 右指颤 = 0;
    let 右四指曲: number[] | undefined;
    let 右四指外展: number[] | undefined;

    let 左贴地权 = 0;
    let 右贴地权 = 0;

    let 嘟嘴度 = 0;
    let 张嘴度 = 0;
    let 复横X = 0;

    if (是死亡 && 亡态) {
      // 死亡：从健美待机屈臂攥拳姿平滑接续，先踉跄后仰，接着轰然面朝下拍扁停稳
      const 蓄 = 亡态.蓄 * Math.min(1, this.动作计时 / 0.10);
      const d = 亡态.倒;
      const b = 亡态.弹;
      const f = 1 - d;
      总高Y = -0.08 * 蓄 - 0.56 * d + 0.10 * b;
      石身倾X = 0.05 * f - 0.18 * 蓄 + 1.44 * d - 0.14 * b;
      石身Z = 0.06 * d;
      胸仰X = -0.02 * f - 0.12 * 蓄 + 0.06 * d;
      左臂X = -0.465 * f - 0.45 * 蓄 - 1.35 * d + 0.18 * b;
      左臂Y = 0.40 * f;
      左臂Z = 0.75 * f + 0.42 * 蓄 + 0.72 * d;
      左肘X = -1.61 * f - 0.55 * 蓄 - 0.16 * d;
      左前臂旋 = 0.265 * f + 0.45 * d;
      左腕X = -0.16 * f + 0.4 * d;
      右臂X = -0.465 * f - 0.45 * 蓄 - 1.35 * d + 0.18 * b;
      右臂Y = -0.40 * f;
      右臂Z = -0.75 * f - 0.42 * 蓄 - 0.72 * d;
      右肘X = -1.61 * f - 0.55 * 蓄 - 0.16 * d;
      右前臂旋 = -0.265 * f - 0.45 * d;
      右腕X = -0.16 * f + 0.4 * d;
      左臂泵 = 1.36 * f + 1.0 * d;
      右臂泵 = 1.36 * f + 1.0 * d;
      左指曲 = 1.44 * f + 0.18 * d;
      左指张 = 0.02 * f + 0.25 * d;
      左拇曲 = 1.30 * f + 0.18 * d;
      左拇张 = 0.02 * f + 0.22 * d;
      右指曲 = 1.44 * f + 0.18 * d;
      右指张 = 0.02 * f + 0.25 * d;
      右拇曲 = 1.30 * f + 0.18 * d;
      右拇张 = 0.02 * f + 0.22 * d;
      嘟嘴度 = 0.28 * f;
      张嘴度 = 0.55 * 蓄 + 0.35 * d;
    } else if (是吟唱) {
      // 吟唱：小细腿撑地微蹲，巨胸后仰、双巨臂高举朝天召唤、五指张开微颤
      总高Y = Math.sin(t * 2.8) * 0.04;
      石身倾X = -0.16;
      胸仰X = -0.20 + Math.sin(t * 2.8) * 0.05;
      左臂X = -2.42 + Math.sin(t * 3.0) * 0.08;
      左臂Z = 0.48;
      左肘X = -0.22;
      左前臂旋 = -0.55;
      左掌Y = -0.55;
      右臂X = -2.42 - Math.sin(t * 3.0) * 0.08;
      右臂Z = -0.48;
      右肘X = -0.22;
      右前臂旋 = 0.55;
      右掌Y = 0.55;
      左臂泵 = 1.24;
      右臂泵 = 1.24;
      左指曲 = 0.16;
      左指张 = 0.42;
      左拇曲 = 0.12;
      左拇张 = 0.38;
      左指颤 = t * 14;
      右指曲 = 0.16;
      右指张 = 0.42;
      右拇曲 = 0.12;
      右拇张 = 0.38;
      右指颤 = t * 14 + 0.8;
      张嘴度 = 0.32 + Math.abs(Math.sin(t * 3.2)) * 0.22;
    } else if (是嘲讽) {
      // 嘲讽：侧胸展肌 + 单手飞吻挑衅歪笑
      总高Y = Math.sin(t * 5.0) * 0.025;
      石身倾X = 0.04;
      胸仰X = -0.04;
      胸扭Y = 0.34 + Math.sin(t * 3.5) * 0.14;
      左臂X = -1.15;
      左臂Z = 0.48;
      左臂Y = 0.42;
      左肘X = -1.56;
      左前臂旋 = 0.32;
      左腕X = 0.32;
      右臂X = -0.22;
      右臂Z = -0.62;
      右臂Y = -0.18;
      右肘X = -1.42;
      右前臂旋 = -0.55;
      右腕X = -0.12;
      左臂泵 = 1.36;
      右臂泵 = 1.36;
      左指曲 = 0.22;
      左指张 = 0.34;
      左拇曲 = 0.18;
      左拇张 = 0.32;
      右指曲 = 1.44;
      右指张 = 0.02;
      右拇曲 = 1.32;
      右拇张 = 0.02;
      嘟嘴度 = 0.95 + Math.abs(Math.sin(t * 8)) * 0.3;
    } else if (是笑话) {
      // 笑话：蟹式大张臂哈哈大笑浑身狂颤
      总高Y = Math.abs(Math.sin(t * 14)) * 0.04;
      石身倾X = 0.14 + Math.sin(t * 14) * 0.06;
      胸仰X = -0.06 + Math.sin(t * 14) * 0.12;
      胸扭Y = Math.sin(t * 7) * 0.12;
      左臂X = -0.56 + Math.sin(t * 14) * 0.14;
      左臂Z = 0.34;
      左臂Y = 0.54;
      左肘X = -1.48;
      左前臂旋 = 0.42;
      左腕X = -0.14;
      右臂X = -0.56 + Math.sin(t * 14) * 0.14;
      右臂Z = -0.34;
      右臂Y = -0.54;
      右肘X = -1.48;
      右前臂旋 = -0.42;
      右腕X = -0.14;
      const 抖泵 = Math.abs(Math.sin(t * 14)) * 0.12;
      左臂泵 = 1.36 + 抖泵;
      右臂泵 = 1.36 + 抖泵;
      左指曲 = 1.42;
      左指张 = 0.02;
      左拇曲 = 1.28;
      右指曲 = 1.42;
      右指张 = 0.02;
      右拇曲 = 1.28;
      张嘴度 = 0.65 + Math.abs(Math.sin(t * 16)) * 0.25;
    } else if (是跳舞) {
      // 跳舞：双臂二头肌健美节奏摇摆秀肌
      const 摇 = Math.sin(t * 6.5);
      总高Y = Math.abs(Math.sin(t * 13)) * 0.05;
      石身倾X = -0.06;
      总倾Z = 摇 * 0.10;
      胸仰X = -0.10;
      胸扭Y = 摇 * 0.26;
      左臂X = -0.35 + 摇 * 0.18;
      左臂Z = 1.16 + Math.cos(t * 6.5) * 0.14;
      左臂Y = 0.24;
      左肘X = -1.74;
      左前臂旋 = 0.08;
      左腕X = -0.18;
      右臂X = -0.35 - 摇 * 0.18;
      右臂Z = -1.16 - Math.cos(t * 6.5) * 0.14;
      右臂Y = -0.24;
      右肘X = -1.74;
      右前臂旋 = -0.08;
      右腕X = -0.18;
      const 抖泵 = Math.abs(Math.sin(t * 13)) * 0.10;
      左臂泵 = 1.34 + 抖泵;
      右臂泵 = 1.34 + 抖泵;
      左指曲 = 1.46;
      左指张 = 0.02;
      左拇曲 = 1.32;
      右指曲 = 1.46;
      右指张 = 0.02;
      右拇曲 = 1.32;
      嘟嘴度 = 0.55;
    } else if (是普攻) {
      // 普通攻击：标准前手直刺拳（右手护颌防御架 + 左肩暴拧螺旋刺拳直轰正前方 + 极速回防）
      const 步弹 = Math.sin(攻相01 * Math.PI * 2) * 0.03;
      总高Y = -0.10 * 刺拳蓄 + 0.06 * 刺拳伸 + 步弹;
      总倾X = 0.06 * 刺拳伸;
      石身倾X = 0.10 - 0.14 * 刺拳蓄 + 0.24 * 刺拳伸;
      腰仰X = 0.06 * 刺拳伸;
      腰扭Y = 0.12 * 刺拳蓄 - 0.14 * 刺拳伸;
      胸扭Y = 0.20 * 刺拳蓄 - 0.40 * 刺拳伸;
      胸仰X = -0.06 * 刺拳蓄 + 0.12 * 刺拳伸;

      // 左臂：抱架 -> 直刺拳螺旋出击（手背朝上、掌心朝下、拇指内扣）
      左臂X = -0.58 - 0.14 * 刺拳蓄 - 0.94 * 刺拳伸;
      左臂Z = 0.24 + 0.06 * 刺拳蓄 + 0.08 * 刺拳伸;
      左臂Y = -0.18 + 0.12 * 刺拳蓄 - 0.14 * 刺拳伸;
      左肘X = -1.78 - 0.16 * 刺拳蓄 + 1.72 * 刺拳伸;
      左前臂旋 = -0.45 * (1 - 刺拳伸) - 2.90 * 刺拳伸;
      左腕X = 0.06 * (1 - 刺拳伸);
      左腕Z = -0.06 * 刺拳伸;
      左臂泵 = 1.26 + 0.42 * 刺拳伸;
      左指曲 = 1.52;
      左指张 = 0.02;
      左拇曲 = 1.40;
      左拇张 = 0.02;

      // 右臂：紧扣下颌高架防守，随出拳微沉拉动肩胛平衡
      右臂X = -0.94 + 0.12 * 刺拳伸;
      右臂Z = -0.22 - 0.08 * 刺拳伸;
      右臂Y = -0.24;
      右肘X = -1.82;
      右前臂旋 = 1.35;
      右腕X = 0.08;
      右臂泵 = 1.30 + 0.14 * 刺拳蓄;
      右指曲 = 1.48;
      右指张 = 0.02;
      右拇曲 = 1.36;
      右拇张 = 0.02;
      张嘴度 = 0.78 * 刺拳伸;
    } else if (是冲线) {
      // 冲线：腾空高跳、双巨臂高举大字型展开、掌心朝前（+Z）比剪刀手（YES）+ 红唇飞吻！
      const 跳 = Math.abs(Math.sin(t * 5.8));
      总高Y = 0.22 + 跳 * 0.58;
      总转Y = Math.sin(t * 4.0) * 0.34;
      石身倾X = -0.14 + Math.sin(t * 8) * 0.08;
      胸仰X = -0.12;

      左臂X = -2.14 + Math.sin(t * 9) * 0.12;
      左臂Z = 0.68;
      左臂Y = 0.16;
      左肘X = -0.46 + Math.sin(t * 9) * 0.08;
      左前臂旋 = -1.06;
      左掌Y = -1.92;
      左腕X = 0.24;
      左腕Z = -0.10;

      右臂X = -2.14 - Math.sin(t * 9) * 0.12;
      右臂Z = -0.68;
      右臂Y = -0.16;
      右肘X = -0.46 - Math.sin(t * 9) * 0.08;
      右前臂旋 = 1.06;
      右掌Y = 1.92;
      右腕X = 0.24;
      右腕Z = 0.10;

      左臂泵 = 1.34;
      右臂泵 = 1.34;

      // 双手比YES：掌心正对前方，食指与中指笔直张成V字，无名指与小指紧扣，大拇指内扣压住无名指！
      左四指曲 = [0.02, 0.02, 1.56, 1.56];
      左四指外展 = [0.24, -0.22, -0.02, -0.08];
      左拇曲 = 1.38;
      左拇张 = -0.46;

      右四指曲 = [0.02, 0.02, 1.56, 1.56];
      右四指外展 = [0.24, -0.22, -0.02, -0.08];
      右拇曲 = 1.38;
      右拇张 = -0.46;

      嘟嘴度 = 0.75 + Math.abs(Math.sin(t * 10)) * 0.55;
    } else if (是飞天) {
      // 飞天悬空：石躯凌空飘浮、双巨臂在空中大幅划水游泳保持平衡、竹竿细腿向后飘甩！
      总高Y = Math.max(0.84, 环境?.飞行高度 ?? 1.06) + Math.sin(t * 4.8) * 0.15;
      石身倾X = 0.52 + Math.sin(t * 4.2) * 0.08;
      石身Z = -0.20;
      胸仰X = -0.14;
      总倾Z = Math.sin(t * 3.8) * 0.12;

      左臂X = -1.15 + Math.sin(t * 13) * 0.55;
      左臂Z = 0.65 + Math.cos(t * 13) * 0.32;
      左肘X = -0.35 - Math.abs(Math.sin(t * 13)) * 0.35;
      右臂X = -1.15 - Math.sin(t * 13) * 0.55;
      右臂Z = -0.65 - Math.cos(t * 13) * 0.32;
      右肘X = -0.35 - Math.abs(Math.cos(t * 13)) * 0.35;

      左指曲 = 0.38;
      左指张 = 0.24;
      右指曲 = 0.38;
      右指张 = 0.24;
      嘟嘴度 = 0.45 + Math.abs(Math.sin(t * 6)) * 0.35;
    } else if (是攻击) {
      // 捣乱水平横拳：上身挺直蓄力，紧接着在肩胸水平高度（y~1.44m）朝左(+X)或右(-X)笔直横挥暴胀巨石重拳！
      总高Y = -0.06 * 攻蓄力 + 0.14 * 攻出击;
      总倾Z = -攻向 * 0.10 * 攻蓄力 + 攻向 * 0.12 * 攻出击;
      石身倾X = -0.04 * 攻出击;
      胸扭Y = -攻向 * 0.45 * 攻蓄力 + 攻向 * 0.22 * 攻出击;
      胸仰X = -0.06 * 攻出击;

      if (是左攻) {
        左臂X = -0.25 * 攻蓄力;
        左臂Z = -0.58 * 攻蓄力 + 1.62 * 攻出击;
        左臂Y = -0.42 * 攻蓄力 - 0.18 * 攻出击;
        左肘X = -1.65 * 攻蓄力;
        左前臂旋 = 0;
        左臂泵 = 1.36 + 0.36 * 攻出击;
        左指曲 = 1.48;
        左指张 = 0.02;
        左拇曲 = 1.36;

        右臂X = -0.35;
        右臂Z = -0.52;
        右肘X = -1.25;
        右贴地权 = 0;
      } else {
        右臂X = -0.25 * 攻蓄力;
        右臂Z = 0.58 * 攻蓄力 - 1.62 * 攻出击;
        右臂Y = 0.42 * 攻蓄力 + 0.18 * 攻出击;
        右肘X = -1.65 * 攻蓄力;
        右前臂旋 = 0;
        右臂泵 = 1.36 + 0.36 * 攻出击;
        右指曲 = 1.48;
        右指张 = 0.02;
        右拇曲 = 1.36;

        左臂X = -0.35;
        左臂Z = 0.52;
        左肘X = -1.25;
        左贴地权 = 0;
      }
      张嘴度 = 0.65 * 攻出击;
    } else if (是复位) {
      // 专属复位：抛物线飞回跑道中间，陨石砸脸扑地 -> 十指撑地爆发俯卧撑震弹起身 -> 甩直金发补飞吻！
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * (1 - e);
          总高Y = Math.sin(p * Math.PI) * 1.75;
        }
        石身倾X = 0.85;
        左臂X = -1.25;
        左臂Z = 0.42;
        左肘X = -0.30;
        右臂X = -1.25;
        右臂Z = -0.42;
        右肘X = -0.30;
        张嘴度 = 0.65;
      } else if (复相 < 0.85) {
        const u = (复相 - 0.68) / 0.17;
        const 砸 = 1 - u;
        const 撑起 = Math.sin(u * Math.PI);
        总高Y = -0.20 * 砸 + 0.24 * 撑起;
        石身倾X = 0.92 * 砸 - 0.12 * u;
        胸仰X = -0.18 * 撑起;
        左臂X = -0.78 * 砸 - 0.35 * 撑起;
        左臂Z = 0.36;
        左肘X = -0.18 * 砸 - 1.15 * 撑起;
        左前臂旋 = -2.95;
        左掌Y = 0;
        左贴地权 = 1;
        右臂X = -0.78 * 砸 - 0.35 * 撑起;
        右臂Z = -0.36;
        右肘X = -0.18 * 砸 - 1.15 * 撑起;
        右前臂旋 = 2.95;
        右掌Y = 0;
        右贴地权 = 1;
        左臂泵 = 1.42;
        右臂泵 = 1.42;
        左指曲 = 0.03;
        左指张 = 0.42;
        左拇曲 = 0.04;
        左拇张 = 0.40;
        右指曲 = 0.03;
        右指张 = 0.42;
        右拇曲 = 0.04;
        右拇张 = 0.40;
        张嘴度 = 0.45 * 砸;
      } else {
        const 吻 = Math.sin(((复相 - 0.85) / 0.15) * Math.PI);
        总高Y = 0.14 * 吻;
        石身倾X = -0.16 * 吻;
        胸仰X = -0.14 * 吻;
        左臂X = -0.62 * 吻;
        左臂Z = 0.88 * 吻 + 0.20;
        左肘X = -1.45 * 吻;
        右臂X = -0.62 * 吻;
        右臂Z = -0.88 * 吻 - 0.20;
        右肘X = -1.45 * 吻;
        左臂泵 = 1.32;
        右臂泵 = 1.32;
        嘟嘴度 = 0.95 * 吻;
      }
    } else if (是急刹) {
      // 急刹：双巨臂往前下方狠撑，前臂顺向内旋正、腕节后折，十根精巧手指全张开平贴路面扒地刹车！
      总高Y = -0.14;
      石身倾X = -0.22;
      胸仰X = -0.12;
      腰仰X = 0.12;
      左臂X = -0.78;
      左臂Z = 0.22;
      左肘X = -0.18;
      左前臂旋 = -2.95;
      左掌Y = 0;
      左贴地权 = 1;

      右臂X = -0.78;
      右臂Z = -0.22;
      右肘X = -0.18;
      右前臂旋 = 2.95;
      右掌Y = 0;
      右贴地权 = 1;

      左臂泵 = 1.28;
      右臂泵 = 1.28;

      左指曲 = 0.03;
      左指张 = 0.42;
      左拇曲 = 0.04;
      左拇张 = 0.40;
      左指颤 = t * 44;

      右指曲 = 0.03;
      右指张 = 0.42;
      右拇曲 = 0.04;
      右拇张 = 0.40;
      右指颤 = t * 44 + 1.2;
      张嘴度 = 0.40;
    } else if (是打晕 || 是撞车) {
      总高Y = 是撞车 ? 0.22 + Math.abs(Math.sin(t * 16)) * 0.36 : 0;
      总倾Z = Math.sin(t * 14) * 0.28;
      腰扭Y = Math.sin(t * 11) * 0.24;
      左臂X = Math.sin(t * 18) * 0.62;
      左臂Z = 0.55 + Math.sin(t * 14) * 0.22;
      左肘X = -0.45 - Math.abs(Math.sin(t * 12)) * 0.45;
      右臂X = -Math.sin(t * 18) * 0.62;
      右臂Z = -0.55 - Math.cos(t * 14) * 0.22;
      右肘X = -0.45 - Math.abs(Math.cos(t * 12)) * 0.45;
      左指曲 = 0.38 + Math.abs(Math.sin(t * 15)) * 0.30;
      左指张 = 0.24;
      右指曲 = 0.38 + Math.abs(Math.cos(t * 15)) * 0.30;
      右指张 = 0.24;
      张嘴度 = 0.75;
    } else if (正在跑动) {
      // 四相真关节步态：前摆抬肘屈臂 -> 前伸落掌 -> 平掌贴地推蹬 -> 后摆提腕屈指（前臂顺向内旋，绝不反掌！）
      const 撑摆 = 加速中 ? 0.88 : Math.min(0.84, 0.70 + (有效速 / 45) * 0.14);
      const lSin = Math.sin(this.步态相位);
      const lCos = Math.cos(this.步态相位);
      const rSin = Math.sin(this.步态相位 + Math.PI);
      const rCos = Math.cos(this.步态相位 + Math.PI);

      // 落地推蹬相（cos < 0，且手臂在身体下方区间）：手掌稳稳按地推进；抬手前摆相（cos > 0）：屈肘高提
      const lSwingLift = Math.max(0, lCos);
      const rSwingLift = Math.max(0, rCos);
      const lWindow = 平滑阶跃(-0.78, -0.38, lSin) * 平滑阶跃(0.82, 0.42, lSin);
      const rWindow = 平滑阶跃(-0.78, -0.38, rSin) * 平滑阶跃(0.82, 0.42, rSin);
      左贴地权 = 平滑阶跃(0.32, -0.24, lCos) * lWindow;
      右贴地权 = 平滑阶跃(0.32, -0.24, rCos) * rWindow;

      const 机身横飘倾X = 0.20 + 后飘 * 0.74;
      石身倾X = 机身横飘倾X + Math.sin(this.步态相位 * 2) * 0.04;
      石身Z = -后飘 * 0.30;
      腰仰X = 0.08 + Math.sin(this.步态相位 * 2) * 0.06;
      腰扭Y = (lSin - rSin) * 0.12;
      腰倾Z = (lSin - rSin) * 0.05;
      胸扭Y = -(lSin - rSin) * 0.17;
      胸仰X = -0.06 - 后飘 * 0.10 + Math.cos(this.步态相位 * 2) * 0.04;

      左臂X = -lSin * 撑摆 - 0.16 - 后飘 * 0.68;
      右臂X = -rSin * 撑摆 - 0.16 - 后飘 * 0.68;
      左肘X = -0.22 - lSwingLift * 0.78 - Math.max(0, lSin) * 0.18 - 后飘 * 0.14;
      右肘X = -0.22 - rSwingLift * 0.78 - Math.max(0, rSin) * 0.18 - 后飘 * 0.14;
      左臂Z = 0.16 + lSwingLift * 0.18 + 后飘 * 0.08;
      右臂Z = -0.16 - rSwingLift * 0.18 - 后飘 * 0.08;

      // 全程顺向内旋（掌心始终朝下/内侧，杜绝180度反掌与手腕拧断！）
      左前臂旋 = -2.42 * (1 - 左贴地权) - 2.94 * 左贴地权;
      右前臂旋 = 2.42 * (1 - 右贴地权) + 2.94 * 右贴地权;
      左掌Y = 0;
      右掌Y = 0;
      左腕X = 0.36 * (1 - 左贴地权);
      右腕X = 0.36 * (1 - 右贴地权);

      左臂泵 = 1.12 + 左贴地权 * 0.24 + 后飘 * 0.10;
      右臂泵 = 1.12 + 右贴地权 * 0.24 + 后飘 * 0.10;

      // 落地五指张开按地，抬摆时自然依次微曲放松
      左指曲 = 0.56 * (1 - 左贴地权) + 0.04 * 左贴地权;
      左指张 = 0.14 * (1 - 左贴地权) + 0.38 * 左贴地权;
      左拇曲 = 0.44 * (1 - 左贴地权) + 0.05 * 左贴地权;
      左拇张 = 0.14 * (1 - 左贴地权) + 0.34 * 左贴地权;
      左指颤 = lSwingLift * (t * 8.0);

      右指曲 = 0.56 * (1 - 右贴地权) + 0.04 * 右贴地权;
      右指张 = 0.14 * (1 - 右贴地权) + 0.38 * 右贴地权;
      右拇曲 = 0.44 * (1 - 右贴地权) + 0.05 * 右贴地权;
      右拇张 = 0.14 * (1 - 右贴地权) + 0.34 * 右贴地权;
      右指颤 = rSwingLift * (t * 8.0 + 1.5);

      const 腾空波 = Math.pow(Math.abs(Math.sin(this.步态相位 - 0.1)), 0.76);
      const 滞空高 = 是大喷 ? 0.30 : 是双喷 ? 0.26 : 是小喷 ? 0.22 : Math.min(0.20, 0.13 + (有效速 / 45) * 0.07);
      总高Y = -0.02 + 腾空波 * 滞空高 + 后飘 * 0.24;
      总倾Z = (lSin - rSin) * 0.09;
      总转Y = (rSin - lSin) * 0.10;
      嘟嘴度 = 加速中 ? 0.75 : 0.25;
    } else {
      // 等候待机动作（趴着不动）：施瓦辛格健美摆姿势秀肌肉 + 精巧五指攥拳/送飞吻轮换！
      const poseCycle = t % 6.0;
      const p1 = 平滑阶跃(0.0, 0.45, poseCycle) * (1 - 平滑阶跃(1.85, 2.25, poseCycle));
      const p2 = 平滑阶跃(1.95, 2.40, poseCycle) * (1 - 平滑阶跃(3.95, 4.35, poseCycle));
      const p3 = 平滑阶跃(4.05, 4.45, poseCycle) * (1 - 平滑阶跃(5.65, 6.0, poseCycle));
      const pWrap = 1 - Math.min(1, p1 + p2 + p3);
      const wA = p1 + pWrap * 0.5;
      const wB = p2;
      const wC = p3 + pWrap * 0.5;

      const 呼 = Math.sin(t * 2.6);
      总高Y = 呼 * 0.024;
      石身倾X = -0.06 * wA + 0.04 * wB + 0.16 * wC;
      胸仰X = -0.10 * wA - 0.04 * wB + 0.06 * wC;
      胸扭Y = Math.sin(t * 1.4) * 0.12 * wA + 0.34 * wB;

      左臂X = -0.35 * wA - 1.15 * wB - 0.58 * wC;
      左臂Z = 1.18 * wA + 0.48 * wB + 0.32 * wC;
      左臂Y = 0.24 * wA + 0.42 * wB + 0.56 * wC;
      左肘X = -1.74 * wA - 1.56 * wB - 1.48 * wC;
      左前臂旋 = 0.08 * wA + 0.32 * wB + 0.45 * wC;
      左腕X = -0.18 * wA + 0.35 * wB - 0.14 * wC;

      右臂X = -0.35 * wA - 0.22 * wB - 0.58 * wC;
      右臂Z = -1.18 * wA - 0.62 * wB - 0.32 * wC;
      右臂Y = -0.24 * wA - 0.18 * wB - 0.56 * wC;
      右肘X = -1.74 * wA - 1.42 * wB - 1.48 * wC;
      右前臂旋 = -0.08 * wA - 0.55 * wB - 0.45 * wC;
      右腕X = -0.18 * wA - 0.12 * wB - 0.14 * wC;

      const microPump = Math.abs(Math.sin(t * 7.5)) * 0.06;
      左臂泵 = 1.32 + microPump + 0.08 * wC;
      右臂泵 = 1.32 + microPump + 0.08 * wC;

      左指曲 = 1.46 * wA + 0.18 * wB + 1.42 * wC;
      左指张 = 0.02 * wA + 0.34 * wB + 0.02 * wC;
      左拇曲 = 1.32 * wA + 0.16 * wB + 1.28 * wC;
      左拇张 = 0.02 * wA + 0.34 * wB + 0.02 * wC;

      右指曲 = 1.46 * wA + 1.44 * wB + 1.42 * wC;
      右指张 = 0.02;
      右拇曲 = 1.32;
      右拇张 = 0.02;

      嘟嘴度 = 0.28 + 0.85 * wB + Math.max(0, Math.sin(t * 3.8)) * 0.25;
    }

    // 专属转向五指配合（跑动/加速转向且内侧手抬在空中时：松开并微伸食指切风导引；落地手保持五指贴地！）
    if (正在跑动 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱 && Math.abs(侧偏) > 0.08) {
      const turnK = Math.min(1, (Math.abs(侧偏) - 0.08) / 0.55);
      if (侧偏 > 0 && 左贴地权 < 0.35) {
        左腕Z -= 0.38 * turnK;
        左指张 = Math.max(左指张, 0.22 * turnK);
        左食指直 = 0.10 * turnK + 左指曲 * (1 - turnK);
      } else if (侧偏 < 0 && 右贴地权 < 0.35) {
        右腕Z += 0.38 * turnK;
        右指张 = Math.max(右指张, 0.22 * turnK);
        右食指直 = 0.10 * turnK + 右指曲 * (1 - turnK);
      }
    }

    // 专属漂移劈弯姿势：外侧手掌五指平贴地面狂飙火花，内侧巨臂高扬五指自然松开拉平衡！
    if (漂权 > 0.01 && !是起步 && !是急刹 && !是打晕 && !是撞车 && !是冲线 && !是飞天 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱) {
      const w = 漂权;
      const d = 漂向;
      总高Y = 总高Y * (1 - w) + (-0.16 + 后飘 * 0.14) * w;
      总转Y = 总转Y * (1 - w) + (d * 0.38) * w;
      总倾Z = 总倾Z * (1 - w) + (-d * 0.26) * w;
      石身倾X = 石身倾X * (1 - w) + (0.28 + 后飘 * 0.46) * w;

      if (d > 0) {
        // 左漂：右掌五指顺向平贴地狂搓，左臂高甩五指松开拉平衡
        右臂X = 右臂X * (1 - w) + (-0.42 - 后飘 * 0.42) * w;
        右臂Z = 右臂Z * (1 - w) + (-0.44) * w;
        右肘X = 右肘X * (1 - w) + (-0.22) * w;
        右前臂旋 = 右前臂旋 * (1 - w) + 2.94 * w;
        右掌Y = 右掌Y * (1 - w);
        右贴地权 = Math.max(右贴地权, w);
        右腕Z = 右腕Z * (1 - w) + 0.18 * w;
        右臂泵 = Math.max(右臂泵, 1.28 * w);
        右指曲 = 右指曲 * (1 - w) + 0.04 * w;
        右指张 = Math.max(右指张, 0.40 * w);
        右拇曲 = 右拇曲 * (1 - w) + 0.05 * w;
        右拇张 = Math.max(右拇张, 0.38 * w);

        左臂X = 左臂X * (1 - w) + (-0.96) * w;
        左臂Z = 左臂Z * (1 - w) + 0.98 * w;
        左肘X = 左肘X * (1 - w) + (-0.78) * w;
        左前臂旋 = 左前臂旋 * (1 - w) + (-0.40) * w;
        左掌Y = 左掌Y * (1 - w);
        左贴地权 = 左贴地权 * (1 - w);
        左指曲 = 左指曲 * (1 - w) + 0.45 * w;
        左指张 = 左指张 * (1 - w) + 0.14 * w;
        左拇曲 = 左拇曲 * (1 - w) + 0.38 * w;
        左拇张 = 左拇张 * (1 - w) + 0.14 * w;
        左食指直 = undefined;
      } else {
        // 右漂：左掌五指顺向平贴地狂搓，右臂高甩五指松开拉平衡
        左臂X = 左臂X * (1 - w) + (-0.42 - 后飘 * 0.42) * w;
        左臂Z = 左臂Z * (1 - w) + 0.44 * w;
        左肘X = 左肘X * (1 - w) + (-0.22) * w;
        左前臂旋 = 左前臂旋 * (1 - w) + (-2.94) * w;
        左掌Y = 左掌Y * (1 - w);
        左贴地权 = Math.max(左贴地权, w);
        左腕Z = 左腕Z * (1 - w) - 0.18 * w;
        左臂泵 = Math.max(左臂泵, 1.28 * w);
        左指曲 = 左指曲 * (1 - w) + 0.04 * w;
        左指张 = Math.max(左指张, 0.40 * w);
        左拇曲 = 左拇曲 * (1 - w) + 0.05 * w;
        左拇张 = Math.max(左拇张, 0.38 * w);

        右臂X = 右臂X * (1 - w) + (-0.96) * w;
        右臂Z = 右臂Z * (1 - w) + (-0.98) * w;
        右肘X = 右肘X * (1 - w) + (-0.78) * w;
        右前臂旋 = 右前臂旋 * (1 - w) + 0.40 * w;
        右掌Y = 右掌Y * (1 - w);
        右贴地权 = 右贴地权 * (1 - w);
        右指曲 = 右指曲 * (1 - w) + 0.45 * w;
        右指张 = 右指张 * (1 - w) + 0.14 * w;
        右拇曲 = 右拇曲 * (1 - w) + 0.38 * w;
        右拇张 = 右拇张 * (1 - w) + 0.14 * w;
        右食指直 = undefined;
      }
      嘟嘴度 = Math.max(嘟嘴度, 0.85 * w);
    }

    if (!是起步 && !是死亡 && !是吟唱) {
      总倾Z = Math.max(-0.36, Math.min(0.36, 总倾Z + 离心 * 0.18 - 侧偏 * 0.10 + 震 * 0.08));
      总转Y += Math.max(-0.34, Math.min(0.34, 侧偏 * 0.22 - 离心 * 0.10));
      总倾X = Math.max(-0.26, Math.min(0.32, 总倾X + 惯性态.纵拉 * 0.08));
    }

    // 落地手掌腕部后折自动贴平地面角度：顺向内旋后，正值Rx直接将掌心平贴地面、五指朝前！
    if (左贴地权 > 0.01) {
      const 平掌腕X = Math.max(0.32, Math.min(1.52, 总倾X + 石身倾X + 腰仰X + 左臂X + 左肘X + Math.PI * 0.50));
      左腕X = 左腕X * (1 - 左贴地权) + 平掌腕X * 左贴地权;
    }
    if (右贴地权 > 0.01) {
      const 平掌腕X = Math.max(0.32, Math.min(1.52, 总倾X + 石身倾X + 腰仰X + 右臂X + 右肘X + Math.PI * 0.50));
      右腕X = 右腕X * (1 - 右贴地权) + 平掌腕X * 右贴地权;
    }

    if (重创.激活 && !是死亡) {
      总高Y += 重创.扁压 * 0.24;
      总倾Z += -重创.推向 * 0.34 * 重创.包络;
      石身倾X += 重创.震波 * 0.22;
      胸扭Y += 重创.推向 * 0.62 * 重创.包络;
      左臂Z = Math.max(左臂Z, 1.28 * 重创.包络);
      右臂Z = Math.min(右臂Z, -1.28 * 重创.包络);
      左指曲 = 0.25;
      右指曲 = 0.25;
      左指张 = 0.35;
      右指张 = 0.35;
      张嘴度 = Math.max(张嘴度, 0.95);
      嘟嘴度 = 0;
    }

    this.总枢.position.set(
      复横X + (是死亡 || 是吟唱 ? 0 : Math.max(-0.22, Math.min(0.22, 离心 * 0.10 + 震 * 0.05))) + (重创.激活 && !是死亡 ? 重创.推向 * 0.28 * 重创.包络 + 重创.震波 * 0.16 : 0),
      总高Y,
      0
    );
    this.总枢.rotation.set(总倾X, 总转Y, 总倾Z);

    this.石身枢.position.set(0, 0.96 + 后飘 * 0.08, 石身Z);
    this.石身枢.rotation.set(石身倾X, 0, 0);
    this.腰骨.rotation.set(腰仰X, 腰扭Y, 腰倾Z);

    // 胸肩骨随呼吸、秀肌肉、加速挺胸微幅拧转（死亡后止动）
    const 胸泵 = 是死亡 && 亡态
      ? 1.07 * (1 - 亡态.倒) + 1.0 * 亡态.倒
      : 加速中 || 是起步 || 是冲线 || !正在跑动
        ? 1.07 + Math.abs(Math.sin(t * 6.5)) * 0.05
        : 1.02 + Math.sin(t * 3.0) * 0.03;
    this.胸肩骨.rotation.set(胸仰X, 胸扭Y, 0);
    this.胸肩骨.scale.set(胸泵 * (重创.激活 ? 1 + 重创.扁压 * 0.18 : 1), 胸泵 * (重创.激活 ? 1 - 重创.扁压 * 0.12 : 1), 胸泵);

    // 写入双雕塑巨臂与腕掌五指姿势（腕枢骨骼分担35%屈伸，蒙皮手腕真正弯折连贯！）
    const 写巨臂 = (
      臂: 石怪巨臂组,
      ax: number,
      ay: number,
      az: number,
      ex: number,
      fy: number,
      wx: number,
      wyPalm: number,
      wz: number,
      pump: number,
      fc: number,
      fs: number,
      tc: number,
      ts: number,
      idx?: number,
      vib?: number,
      fcArr?: number[],
      fsArr?: number[],
      攻拉长?: number
    ) => {
      const 拉 = 攻拉长 || 0;
      臂.大臂枢.scale.set(1 + 0.18 * 拉, 1 + 0.56 * 拉, 1 + 0.18 * 拉);
      臂.大臂枢.rotation.set(ax, ay, az);
      臂.二头肌泵骨.scale.set(pump, 1.0, pump);
      臂.小臂枢.rotation.set(ex, 0, 0);
      臂.前臂扭骨.rotation.set(0, fy, 0);
      臂.腕枢.rotation.set(wx * 0.35, 0, wz * 0.30);
      臂.手掌.掌枢.scale.setScalar(1 + 0.42 * 拉);
      臂.手掌.掌枢.rotation.set(wx * 0.65, wyPalm, wz * 0.70);
      this.写手掌手指(臂.手掌, fc, fs, tc, ts, idx, vib, fcArr, fsArr);
    };

    写巨臂(
      this.左巨臂,
      左臂X,
      左臂Y,
      左臂Z,
      左肘X,
      左前臂旋,
      左腕X,
      左掌Y,
      左腕Z - 总倾Z * 0.35,
      左臂泵,
      左指曲,
      左指张,
      左拇曲,
      左拇张,
      左食指直,
      左指颤,
      左四指曲,
      左四指外展,
      是左攻 ? 攻出击 : 是普攻 ? 刺拳伸 * 0.34 : 0
    );
    写巨臂(
      this.右巨臂,
      右臂X,
      右臂Y,
      右臂Z,
      右肘X,
      右前臂旋,
      右腕X,
      右掌Y,
      右腕Z - 总倾Z * 0.35,
      右臂泵,
      右指曲,
      右指张,
      右拇曲,
      右拇张,
      右食指直,
      右指颤,
      右四指曲,
      右四指外展,
      是右攻 ? 攻出击 : 0
    );

    // 萎缩加粗小腿：走跑时交替屈膝摆蹬，出拳时蹲步稳桩，加速时随风后飘！
    const 腿飘频 = 正在跑动 ? this.步态相位 : t * 2.8;
    const 风飘抬 = 是急刹 ? -0.82 : Math.min(0.55, 有效速 * 0.012) + 后飘 * 0.72;
    const 腿甩Z = Math.max(-0.85, Math.min(0.85, 离心 * 0.48 - 侧偏 * 0.25));
    const 亡倒 = 亡态 ? 亡态.倒 : 0;
    const 亡蓄 = 亡态 ? 亡态.蓄 * Math.min(1, this.动作计时 / 0.10) : 0;
    const 亡静 = 是死亡 ? 1 - 亡倒 : 1;
    const 腿摆幅 = 是急刹 || 是普攻 ? 0 : (正在跑动 ? 0.42 + 后飘 * 0.18 : 0.12) * 亡静;
    const 腿闲频 = 是死亡 ? 0 : 腿飘频;
    const 腿侧频 = 是死亡 ? 0 : t * (6.0 + 后飘 * 12);
    const 膝侧频 = 是死亡 ? 0 : t * (7.5 + 后飘 * 14);
    const 拳蹲股X = 是普攻 ? -0.28 + 0.18 * 刺拳伸 : 0;
    const 拳蹲膝X = 是普攻 ? 0.56 - 0.18 * 刺拳伸 : 0;
    const 左腿弯 = 正在跑动 ? Math.max(0, Math.sin(腿闲频)) * 0.58 : 0.18;
    const 右腿弯 = 正在跑动 ? Math.max(0, Math.sin(腿闲频 + Math.PI)) * 0.58 : 0.18;
    this.左竹竿大腿.rotation.set(
      (是死亡 ? 0.28 * 亡静 - 0.25 * 亡蓄 - 1.1 * 亡倒 : 0.24 + 风飘抬 + 拳蹲股X) + Math.sin(腿闲频) * 腿摆幅,
      0,
      (是死亡 ? 0.12 : 腿甩Z + 0.12) + Math.cos(腿侧频) * (0.08 + 后飘 * 0.16) * 亡静
    );
    this.左竹竿小腿.rotation.set(
      (是死亡 ? 0.26 * 亡静 + 0.35 * 亡蓄 + 0.18 * 亡倒 : 是急刹 ? 0.68 : 0.26 + 拳蹲膝X + 左腿弯 - 后飘 * 0.16) + Math.cos(腿闲频) * (0.18 + 后飘 * 0.16) * 亡静,
      0,
      Math.sin(膝侧频) * (0.08 + 后飘 * 0.16) * 亡静
    );
    this.右竹竿大腿.rotation.set(
      (是死亡 ? 0.28 * 亡静 - 0.25 * 亡蓄 - 1.1 * 亡倒 : 0.24 + 风飘抬 + 拳蹲股X * 0.8) + Math.sin(腿闲频 + Math.PI) * 腿摆幅,
      0,
      (是死亡 ? -0.12 : 腿甩Z - 0.12) + Math.sin(腿侧频) * (0.08 + 后飘 * 0.16) * 亡静
    );
    this.右竹竿小腿.rotation.set(
      (是死亡 ? 0.26 * 亡静 + 0.35 * 亡蓄 + 0.18 * 亡倒 : 是急刹 ? 0.68 : 0.26 + 拳蹲膝X + 右腿弯 - 后飘 * 0.16) + Math.cos(腿闲频 + Math.PI) * (0.18 + 后飘 * 0.16) * 亡静,
      0,
      Math.cos(膝侧频) * (0.08 + 后飘 * 0.16) * 亡静
    );

    // 石头脑袋、烈焰红唇与金色漂移长发动态甩飞
    if (是死亡 && 亡态) {
      this.石脑枢.rotation.set(-0.22 * 亡蓄 - 0.25 * 亡倒, 0.35 * 亡倒, 0.42 * 亡倒);
    } else if (是吟唱) {
      this.石脑枢.rotation.set(-0.42 + Math.sin(t * 2.8) * 0.08, Math.sin(t * 2.0) * 0.18, 0);
    } else if (重创.激活) {
      this.石脑枢.rotation.set(
        -0.30 * 重创.包络 + 重创.震波 * 0.32,
        -重创.推向 * 0.58 * 重创.包络,
        重创.推向 * 0.42 * 重创.包络
      );
    } else if (是打晕) {
      this.石脑枢.rotation.set(Math.sin(t * 14) * 0.36, Math.sin(t * 9) * 0.62, Math.cos(t * 14) * 0.48);
    } else {
      this.石脑枢.rotation.set(
        -(总倾X + 石身倾X * 0.78 + 胸仰X * 0.5) + (正在跑动 ? Math.sin(this.步态相位 * 2) * 0.05 : 0),
        侧偏 * 0.28 - 胸扭Y * 0.45,
        -离心 * 0.18
      );
    }

    const 眼偏 = 重创.激活 ? 0.015 : Math.max(-0.016, Math.min(0.016, 侧偏 * 0.015));
    this.左石眼.position.x = 0.102 + (重创.激活 ? -眼偏 : 眼偏);
    this.右石眼.position.x = -0.102 + 眼偏;

    if (重创.激活 && !是死亡) {
      this.红唇总枢.scale.set(0.62, 2.1, 1.85);
    } else {
      const 吻突Z = 1.0 + 嘟嘴度 * 0.72;
      const 吻缩X = 1.0 - 嘟嘴度 * 0.24;
      this.红唇总枢.scale.set(吻缩X, 1.0 + 张嘴度 * 0.35 + 嘟嘴度 * 0.15, 吻突Z);
    }
    this.上唇枢.position.y = 0.028 + 张嘴度 * 0.026;
    this.下唇枢.position.y = -0.032 - 张嘴度 * 0.032;

    // 安全帽微晃与下颏安全带二阶弹簧甩动
    const 目标帽扬X = 是死亡
      ? -0.25
      : 是吟唱
        ? 0.42
        : Math.min(1.35, (有效速 / 36) * 0.78 + 后飘 * 0.60 + (是急刹 ? -0.95 : 0) + 漂权 * 0.32 + (是复位 && 复相 >= 0.64 ? 0.85 : 0));
    const 目标帽甩Z = 是死亡 ? 0.12 : Math.max(-1.15, Math.min(1.15, 离心 * 0.62 - 漂权 * 漂向 * 0.65 + (是打晕 ? Math.sin(t * 16) * 0.72 : 0)));
    [this.帽飘扬X, this.帽飘扬X速] = this.步进弹簧(this.帽飘扬X, this.帽飘扬X速, 目标帽扬X, 是死亡 ? 220 : 105, 是死亡 ? 30 : 10.5, dt);
    [this.帽侧甩Z, this.帽侧甩Z速] = this.步进弹簧(this.帽侧甩Z, this.帽侧甩Z速, 目标帽甩Z, 是死亡 ? 220 : 110, 是死亡 ? 30 : 9.4, dt);

    this.安全帽枢.rotation.x = -0.10 - this.帽飘扬X * 0.045 + (重创.激活 ? -0.09 * 重创.包络 : 0);
    this.安全帽枢.rotation.z = this.帽侧甩Z * 0.055;

    const 带频 = 7.2 + Math.min(20, 有效速 * 0.40 + 后飘 * 8);
    const 带时间 = 是死亡 ? 0 : t;
    for (let bi = 0; bi < this.帽带组.length; bi++) {
      const b = this.帽带组[bi];
      const 波 = Math.sin(带时间 * 带频 + b.相位偏) * (0.14 + (有效速 / 45) * 0.24 + 漂权 * 0.26 + 后飘 * 0.18) * 亡静;
      b.根枢.rotation.x = -(0.12 + this.帽飘扬X * 0.62 + 波 * 0.32);
      b.根枢.rotation.z = b.基础Z + this.帽侧甩Z * 0.55 + 波 * 0.42 + (重创.激活 ? Math.sin(bi * 2.1) * 0.48 * 重创.包络 : 0);
      b.梢枢.rotation.x = -(0.08 + this.帽飘扬X * 0.38 + Math.sin(带时间 * 带频 + b.相位偏 - 0.8) * 0.24 * 亡静);
      b.梢枢.rotation.z = this.帽侧甩Z * 0.36 + Math.cos(带时间 * 带频 + b.相位偏 - 0.7) * 0.26 * 亡静;
    }

    // -----------------------------------------
    // 双手掌跟/掌心/指尖贴地校高
    // -----------------------------------------
    this.左巨臂.指尖点.updateWorldMatrix(true, false);
    this.左巨臂.拳底点.updateWorldMatrix(true, false);
    this.左巨臂.掌跟点.updateWorldMatrix(true, false);
    this.右巨臂.指尖点.updateWorldMatrix(true, false);
    this.右巨臂.拳底点.updateWorldMatrix(true, false);
    this.右巨臂.掌跟点.updateWorldMatrix(true, false);
    this.左竹竿小腿.updateWorldMatrix(true, false);
    const 测手底 = (臂: 石怪巨臂组) => {
      臂.掌跟点.getWorldPosition(_临时向量);
      this.模型组.worldToLocal(_临时向量);
      const y0 = _临时向量.y;
      const 地高0 = 获取局部地面高度(_临时向量.x, _临时向量.z, 环境);
      const 差0 = 地高0 + 0.012 - y0;

      臂.拳底点.getWorldPosition(_临时向量2);
      this.模型组.worldToLocal(_临时向量2);
      const lx1 = _临时向量2.x;
      const ly1 = _临时向量2.y;
      const lz1 = _临时向量2.z;
      const 地高1 = 获取局部地面高度(lx1, lz1, 环境);
      const 差1 = 地高1 + 0.012 - ly1;

      臂.指尖点.getWorldPosition(_临时向量3);
      this.模型组.worldToLocal(_临时向量3);
      const ly2 = _临时向量3.y;
      const 地高2 = 获取局部地面高度(_临时向量3.x, _临时向量3.z, 环境);
      const 差2 = 地高2 + 0.012 - ly2;

      const 最大差 = Math.max(差0, 差1, 差2);
      return {
        地高: Math.max(地高0, 地高1, 地高2),
        差值: 最大差,
        点: new THREE.Vector3(lx1, 差2 === 最大差 ? ly2 : ly1, lz1),
      };
    };

    const 左手测 = 测手底(this.左巨臂);
    const 右手测 = 测手底(this.右巨臂);

    const 步态左触地 = Math.cos(this.步态相位) < 0.28 && Math.sin(this.步态相位) > -0.75 && Math.sin(this.步态相位) < 0.80;
    const 步态右触地 = Math.cos(this.步态相位 + Math.PI) < 0.28 && Math.sin(this.步态相位 + Math.PI) > -0.75 && Math.sin(this.步态相位 + Math.PI) < 0.80;
    const 待机秀肌肉 = !正在跑动 && !是急刹 && !是起步 && !是冲线 && !是打晕 && !是撞车 && !是飞天 && !是攻击 && !是普攻 && !是复位 && !是死亡 && !是吟唱;
    const 左触地 = !是否腾空最终 && !待机秀肌肉 && !是起步 && !是死亡 && !是吟唱 && !是左攻 && !是普攻 && (!是复位 || (复相 >= 0.68 && 复相 < 0.85)) && (漂权 > 0.42 ? 漂向 < 0 : !正在跑动 || 是急刹 || 是右攻 || (是复位 && 复相 >= 0.68 && 复相 < 0.85) || 步态左触地);
    const 右触地 = !是否腾空最终 && !待机秀肌肉 && !是起步 && !是死亡 && !是吟唱 && !是右攻 && !是普攻 && (!是复位 || (复相 >= 0.68 && 复相 < 0.85)) && (漂权 > 0.42 ? 漂向 > 0 : !正在跑动 || 是急刹 || 是左攻 || (是复位 && 复相 >= 0.68 && 复相 < 0.85) || 步态右触地);

    if (!是否腾空最终) {
      this.左竹竿小腿.getWorldPosition(_临时向量);
      this.模型组.worldToLocal(_临时向量);
      const legY = _临时向量.y;
      const 脚地 = 获取局部地面高度(0, 0, 环境);
      const 脚底防穿差 = Math.max(0, 脚地 - (legY - 0.32));

      let 最小防穿差 =
        是死亡
          ? Math.max(0, 左手测.差值, 右手测.差值, 脚底防穿差)
          : 是复位 && 复相 < 0.68
            ? Math.max(0, 左手测.差值, 右手测.差值)
            : Math.max(左手测.差值, 右手测.差值, 脚底防穿差);
      if (待机秀肌肉 || 是起步 || 是吟唱 || 是冲线 || 是攻击 || 是普攻 || (是复位 && 复相 >= 0.85)) {
        最小防穿差 = 脚底防穿差;
      }
      const 腾空兜底 = 是冲线 || (正在跑动 && !是急刹 && !是起步 && 漂权 < 0.35 && !是攻击 && !是普攻 && !是复位) ? Math.max(左手测.地高, 右手测.地高) : -999;
      const 目标撑差 = Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = 是死亡 ? 最小防穿差 : Math.max(this.平滑支撑Y, 最小防穿差 - 0.005);
      this.总枢.position.y += 终抬;
      左手测.点.y += 终抬;
      右手测.点.y += 终抬;
    }

    if (this.漂移触点组.length >= 2) {
      if (是否腾空最终 || 是冲线 || 待机秀肌肉 || 是起步 || 是死亡 || 是吟唱 || (是复位 && 复相 < 0.68)) {
        this.漂移触点组[0].贴地 = false;
        this.漂移触点组[1].贴地 = false;
      } else {
        this.漂移触点组[0].贴地 = 左触地;
        this.漂移触点组[1].贴地 = 右触地;
      }
    }

    // 石拳/手掌砸地火花与石粉粒子
    const 左砸瞬 = 左触地 && !this.上帧左着地 && 正在跑动;
    const 右砸瞬 = 右触地 && !this.上帧右着地 && 正在跑动;
    if (!是否腾空最终 && !是冲线 && !待机秀肌肉 && !是死亡 && !是吟唱) {
      const 强 = 是大喷 ? 1.5 : 漂权 > 0.4 ? 1.45 : 是急刹 ? 1.35 : 0.85;
      if (左砸瞬) this.喷发拳底石粉火花(左手测.点, 加速中 ? 7 : 4, 加速中 ? 5 : 3, 强);
      if (右砸瞬) this.喷发拳底石粉火花(右手测.点, 加速中 ? 7 : 4, 加速中 ? 5 : 3, 强);

      if (加速中 || 是急刹 || 漂权 > 0.38) {
        this.火花计时 += dt;
        if (this.火花计时 >= 0.032) {
          this.火花计时 = 0;
          if (左触地) this.喷发拳底石粉火花(左手测.点, 3, 2, 强);
          if (右触地) this.喷发拳底石粉火花(右手测.点, 3, 2, 强);
        }
      }
    }
    this.上帧左着地 = 左触地;
    this.上帧右着地 = 右触地;

    for (const p of this.火花池) {
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        const k = p.存活时间 / p.寿命;
        p.速度.y -= 18 * dt;
        p.位置.addScaledVector(p.速度, dt);
        if (p.位置.y < 0.02) {
          p.位置.y = 0.02;
          p.速度.y = Math.abs(p.速度.y) * 0.42;
        }
        p.mesh.visible = true;
        p.mesh.position.copy(p.位置);
        _临时向量.copy(p.位置).add(p.速度);
        p.mesh.lookAt(_临时向量);
        const s = 1 - k * 0.6;
        p.mesh.scale.set(s, s, 0.8 + (1 - k) * 1.1);
        p.材质.opacity = Math.pow(1 - k, 0.8);
      } else {
        p.mesh.visible = false;
      }
    }

    for (const q of this.石粉池) {
      q.存活时间 += dt;
      if (q.存活时间 < q.寿命) {
        const k = q.存活时间 / q.寿命;
        q.速度.multiplyScalar(Math.max(0.75, 1 - 2.0 * dt));
        q.位置.addScaledVector(q.速度, dt);
        q.mesh.visible = true;
        q.mesh.position.copy(q.位置);
        q.mesh.rotation.x += dt * 4.5;
        q.mesh.rotation.y += dt * 3.5;
        const 胀 = q.初始大小 * (0.65 + k * 1.85);
        q.mesh.scale.set(胀, 胀 * 0.72, 胀);
        q.材质.opacity = Math.pow(1 - k, 1.2) * q.初始透明度;
      } else {
        q.mesh.visible = false;
      }
    }

    // 狂奔金色长发、横飘身躯与巨臂残影
    this.模型组.updateWorldMatrix(true, false);
    this.总枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const k = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1 - k, 1.45);
        g.世界坐标.addScaledVector(g.后移方向, (有效速 < 8 ? 11 : 3.2) * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        g.身枢.rotation.x = g.身倾X;
        g.左臂.rotation.set(g.左臂角X, 0, g.左臂角Z);
        g.右臂.rotation.set(g.右臂角X, 0, g.右臂角Z);
        g.发片.rotation.z = g.发飘角Z;
        g.mesh.visible = true;
        for (const m of g.材质组) m.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    if (加速中 || 是冲线 || 漂权 > 0.48) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= (是大喷 ? 0.022 : 0.036)) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.24);
        this.总枢.getWorldQuaternion(可用.世界四元数);
        可用.后移方向.copy(_临时向量2);
        可用.身倾X = 石身倾X;
        可用.左臂角X = 左臂X;
        可用.左臂角Z = 左臂Z;
        可用.右臂角X = 右臂X;
        可用.右臂角Z = 右臂Z;
        可用.发飘角Z = this.帽侧甩Z;
        可用.材质组[0].color.setHex(是大喷 ? 0xff7b00 : 0x94a3b8);
        可用.材质组[1].color.setHex(0xfde047);
        可用.初始透明度 = 是大喷 ? 0.38 : 0.28;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 0.17;
      }
    }
    void ak;
  }
}

// ------------------------------------------
// 11 & 12. 共用"车头先拐"小电驴骨骼基类 + 袋鼠单王模型 + 熊猫警察模型
// ------------------------------------------
