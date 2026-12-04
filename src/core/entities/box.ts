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
  _临时四元数,
  _临时模型四元数,
  计算三段侧踹阶段,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存纸箱纹理套件: {
  色图: THREE.CanvasTexture;
  凹凸图: THREE.CanvasTexture;
  粗糙图: THREE.CanvasTexture;
  白纸图: THREE.CanvasTexture;
  单据图: THREE.CanvasTexture;
} | null = null;

function 获取纸箱纹理套件() {
  if (缓存纸箱纹理套件) return 缓存纸箱纹理套件;
  const 新画布 = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  let seed = 409;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. 瓦楞牛皮纸箱（色图 + 瓦楞凹凸图 + 哑光/封箱胶带粗糙图）
  const 色布 = 新画布(512, 512);
  const 凸布 = 新画布(512, 512);
  const 粗布 = 新画布(512, 512);
  const cc = 色布.getContext('2d')!;
  const bc = 凸布.getContext('2d')!;
  const rc = 粗布.getContext('2d')!;

  cc.fillStyle = '#c9985f';
  cc.fillRect(0, 0, 512, 512);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, 512, 512);
  rc.fillStyle = '#ebebe8';
  rc.fillRect(0, 0, 512, 512);

  // 横向瓦楞纸暗纹与波纹凹凸
  for (let y = 0; y < 512; y += 8) {
    cc.fillStyle = y % 16 === 0 ? 'rgba(130, 86, 42, 0.10)' : 'rgba(232, 198, 148, 0.08)';
    cc.fillRect(0, y, 512, 4);
    bc.fillStyle = y % 16 === 0 ? 'rgba(95, 95, 95, 0.35)' : 'rgba(165, 165, 165, 0.35)';
    bc.fillRect(0, y, 512, 4);
  }

  // 牛皮纸纤维杂点与折痕
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const w = 1 + rnd() * 4;
    const h = 1 + rnd() * 1.6;
    cc.fillStyle = rnd() > 0.5 ? 'rgba(122, 80, 38, 0.16)' : 'rgba(235, 206, 162, 0.15)';
    cc.fillRect(x, y, w, h);
    const bv = Math.floor(110 + rnd() * 40);
    bc.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bc.fillRect(x, y, w, h);
  }

  // 边缘微磨损暗影
  const 边影 = cc.createRadialGradient(256, 256, 135, 256, 256, 360);
  边影.addColorStop(0, 'rgba(0,0,0,0)');
  边影.addColorStop(1, 'rgba(72,44,18,0.22)');
  cc.fillStyle = 边影;
  cc.fillRect(0, 0, 512, 512);

  // 半透明米黄封箱胶带（带微微亮面对比）
  cc.fillStyle = 'rgba(182, 134, 68, 0.62)';
  cc.fillRect(0, 224, 512, 56);
  cc.fillStyle = 'rgba(255, 236, 195, 0.18)';
  cc.fillRect(0, 228, 512, 10);
  rc.fillStyle = '#5c5c5c';
  rc.fillRect(0, 224, 512, 56);
  bc.fillStyle = '#929292';
  bc.fillRect(0, 224, 512, 56);

  // 快递白色运单贴纸 + 条形码 + 易碎标识（纯中文与几何符号，零外文）
  cc.save();
  cc.translate(46, 38);
  cc.rotate(-0.03);
  cc.fillStyle = 'rgba(0,0,0,0.16)';
  cc.fillRect(4, 5, 166, 98);
  cc.fillStyle = '#f8f5ec';
  cc.fillRect(0, 0, 166, 98);
  cc.strokeStyle = '#d6cebe';
  cc.lineWidth = 2;
  cc.strokeRect(0, 0, 166, 98);
  cc.fillStyle = '#1f1d1a';
  let bx = 12;
  for (let i = 0; i < 24; i++) {
    const bw = 2 + Math.floor(rnd() * 4);
    cc.fillRect(bx, 12, bw, 36);
    bx += bw + 2 + Math.floor(rnd() * 3);
    if (bx > 150) break;
  }
  cc.fillStyle = '#dc2626';
  cc.font = 'bold 20px sans-serif';
  cc.fillText('易碎急件', 12, 74);
  cc.fillStyle = '#3f3b36';
  cc.font = 'bold 12px sans-serif';
  cc.fillText('小心轻放 切勿倒置', 12, 90);
  cc.restore();

  // 黑色丝印向上箭头与小伞标
  cc.fillStyle = 'rgba(42, 26, 12, 0.68)';
  for (const ax of [376, 412]) {
    cc.beginPath();
    cc.moveTo(ax, 330);
    cc.lineTo(ax - 14, 356);
    cc.lineTo(ax - 5, 356);
    cc.lineTo(ax - 5, 392);
    cc.lineTo(ax + 5, 392);
    cc.lineTo(ax + 5, 356);
    cc.lineTo(ax + 14, 356);
    cc.closePath();
    cc.fill();
  }
  cc.fillRect(356, 398, 76, 7);

  // 2. 飞散白色文件纸张贴图
  const 白纸布 = 新画布(256, 256);
  const wc = 白纸布.getContext('2d')!;
  wc.fillStyle = '#fcfaf2';
  wc.fillRect(0, 0, 256, 256);
  wc.fillStyle = '#334155';
  wc.fillRect(24, 24, 96, 10);
  wc.fillStyle = '#94a3b8';
  for (let row = 0; row < 10; row++) {
    const len = 110 + rnd() * 90;
    wc.fillRect(24, 52 + row * 16, len, 5);
  }
  wc.strokeStyle = 'rgba(220, 38, 38, 0.72)';
  wc.lineWidth = 4;
  wc.beginPath();
  wc.arc(196, 202, 24, 0, Math.PI * 2);
  wc.stroke();

  // 3. 飞散黄色单据/便利贴纸张贴图
  const 单据布 = 新画布(256, 256);
  const dc = 单据布.getContext('2d')!;
  dc.fillStyle = '#fef0c7';
  dc.fillRect(0, 0, 256, 256);
  dc.strokeStyle = '#d97706';
  dc.lineWidth = 4;
  dc.strokeRect(14, 14, 228, 228);
  dc.fillStyle = '#b45309';
  dc.fillRect(28, 30, 120, 10);
  dc.fillStyle = 'rgba(120, 53, 15, 0.45)';
  for (let row = 0; row < 8; row++) {
    dc.fillRect(28, 56 + row * 20, 196, 2);
  }

  const 建图 = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  缓存纸箱纹理套件 = {
    色图: 建图(色布, true),
    凹凸图: 建图(凸布, false),
    粗糙图: 建图(粗布, false),
    白纸图: 建图(白纸布, true),
    单据图: 建图(单据布, true),
  };
  return 缓存纸箱纹理套件;
}

const _纸箱上方向 = new THREE.Vector3();
const _箱体当前世界位 = new THREE.Vector3();
const _箱体实时世界速 = new THREE.Vector3();
const _纸张逆四元数 = new THREE.Quaternion();

export class 多脚纸箱模型 extends 基类模型 {
  private 箱体组: THREE.Group = new THREE.Group();
  private 前盖枢: THREE.Group = new THREE.Group();
  private 后盖枢: THREE.Group = new THREE.Group();
  private 左盖枢: THREE.Group = new THREE.Group();
  private 右盖枢: THREE.Group = new THREE.Group();
  private 箱内纸堆: THREE.Group = new THREE.Group();

  private 步足群: {
    根: THREE.Group;
    髋摆: THREE.Group;
    大腿枢: THREE.Group;
    肘枢: THREE.Group;
    踝枢: THREE.Group;
    脚掌: THREE.Group;
    是左: boolean;
    列号: number;
    相位: number;
    基外展角: number;
    局部安装X: number;
    局部安装Y: number;
    局部安装Z: number;
    站距X: number;
    站距Z: number;
  }[] = [];

  // 实时软变形纸片模板（8种空中柔风波浪翻卷形态 + 2种落地软摊形态）
  private 飘飞纸膜组: {
    几: THREE.PlaneGeometry;
    原XY: Float32Array;
  }[] = [];
  private 落地纸膜组: THREE.PlaneGeometry[] = [];

  // 氨气加速从敞开箱顶内部飘出并随机四散的3D软纸池（速度越快散落越多）
  private 散落纸张池: {
    mesh: THREE.Mesh;
    材质: THREE.MeshStandardMaterial;
    膜号: number;
    世界坐标: THREE.Vector3;
    世界速度: THREE.Vector3;
    翻滚角: THREE.Euler;
    翻滚速: THREE.Vector3;
    风颤相: number;
    风向X: number;
    风向Z: number;
    存活时间: number;
    寿命: number;
    落地: boolean;
  }[] = [];
  private 撒纸采样计时 = 0;
  private 上帧世界位 = new THREE.Vector3();
  private 有上帧世界位 = false;

  // 步足踩地光印残影队列
  private 残影队列: {
    mesh: THREE.Mesh;
    材质: THREE.MeshBasicMaterial;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;
  private 步态相位 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('box', '多脚纸箱', '');
    this.参数 = { 纸箱高度: 1.08, 爬行摆幅: 0.72 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '纸箱高度', 名称: '箱体高度', 类型: '数字', 最小值: 0.85, 最大值: 1.45, 步长: 0.05, 默认值: 1.08 },
      { 键: '爬行摆幅', 名称: '步足摆幅', 类型: '数字', 最小值: 0.35, 最大值: 1.25, 步长: 0.05, 默认值: 0.72 },
    ];
  }

  构建() {
    this.箱体组 = new THREE.Group();
    this.模型组.add(this.箱体组);

    const 套件 = 获取纸箱纹理套件();
    const 纸箱材质 = new THREE.MeshStandardMaterial({
      map: 套件.色图,
      bumpMap: 套件.凹凸图,
      bumpScale: 0.025,
      roughnessMap: 套件.粗糙图,
      roughness: 0.92,
      metalness: 0.0,
    });
    const 浅内衬材 = new THREE.MeshStandardMaterial({
      color: 0xa27442,
      bumpMap: 套件.凹凸图,
      bumpScale: 0.02,
      roughness: 0.94,
      metalness: 0.0,
    });
    const 胶带材 = new THREE.MeshStandardMaterial({
      color: 0xd4a45a,
      roughness: 0.36,
      metalness: 0.04,
    });
    const 废纸堆白材 = new THREE.MeshStandardMaterial({
      map: 套件.白纸图,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const 废纸堆黄材 = new THREE.MeshStandardMaterial({
      map: 套件.单据图,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const 箱宽 = 1.56;
    const 高 = this.参数.纸箱高度 || 1.08;
    const 箱长 = 1.66;
    const 壁厚 = 0.065;
    const 底高 = 0.66; // 离地基础悬空高度，给12条关节腿留足自然拱起弧度
    const 顶高 = 底高 + 高;

    // -----------------------------------------
    // 一、立体开盖瓦楞纸箱主体（四壁有厚实框边 + 装满文件纸堆 + 四片活动折页盖板）
    // -----------------------------------------
    const 底板 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 壁厚, 箱长), 纸箱材质);
    底板.position.set(0, 底高 + 壁厚 * 0.5, 0);
    底板.castShadow = true;
    底板.receiveShadow = true;
    this.箱体组.add(底板);

    const 内底暗衬 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 - 壁厚 * 2, 0.03, 箱长 - 壁厚 * 2), 浅内衬材);
    内底暗衬.position.set(0, 底高 + 壁厚 + 0.015, 0);
    this.箱体组.add(内底暗衬);

    const 前壁 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 高, 壁厚), 纸箱材质);
    前壁.position.set(0, 底高 + 高 / 2, 箱长 / 2 - 壁厚 / 2);
    前壁.castShadow = true;
    前壁.receiveShadow = true;
    this.箱体组.add(前壁);

    const 后壁 = new THREE.Mesh(new THREE.BoxGeometry(箱宽, 高, 壁厚), 纸箱材质);
    后壁.position.set(0, 底高 + 高 / 2, -箱长 / 2 + 壁厚 / 2);
    后壁.castShadow = true;
    后壁.receiveShadow = true;
    this.箱体组.add(后壁);

    for (const sx of [-1, 1]) {
      const 侧壁 = new THREE.Mesh(new THREE.BoxGeometry(壁厚, 高, 箱长 - 壁厚 * 2), 纸箱材质);
      侧壁.position.set(sx * (箱宽 / 2 - 壁厚 / 2), 底高 + 高 / 2, 0);
      侧壁.castShadow = true;
      侧壁.receiveShadow = true;
      this.箱体组.add(侧壁);

      // 纸箱两侧搬运扣手抠槽（深色凹槽 + 折边阴影）
      const 扣槽 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.42), 粗糙着色(0x3a2410));
      扣槽.position.set(sx * (箱宽 / 2 + 0.002), 底高 + 高 * 0.62, 0.05);
      this.箱体组.add(扣槽);

      // 侧角加固封箱胶带条
      const 角贴 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.10), 胶带材);
      角贴.position.set(sx * (箱宽 / 2 - 0.02), 底高 + 0.16, 箱长 / 2 - 0.03);
      this.箱体组.add(角贴);
    }

    // 底部机械底盘边梁（保证所有肩关节牢牢铆接在纸箱底裙上）
    const 金属灰 = 金属着色(0x475569);
    const 亮钢 = 金属着色(0x94a3b8);
    const 警示黄 = 光滑着色(0xfacc15);
    const 铜螺钉材 = 金属着色(0xd97706);
    const 橡胶黑 = 粗糙着色(0x18181b);

    const 底裙框 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 + 0.06, 0.10, 箱长 - 0.04), 金属灰);
    底裙框.position.set(0, 底高 + 0.02, 0);
    底裙框.castShadow = true;
    this.箱体组.add(底裙框);

    // 箱内鼓囊囊的文件纸堆（露在敞开顶口，氨气时呼应内部爆涌而出的漫天四散纸张）
    this.箱内纸堆 = new THREE.Group();
    this.箱内纸堆.position.set(0, 底高 + 高 * 0.66, 0);
    this.箱体组.add(this.箱内纸堆);

    const 纸叠块 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 * 0.82, 高 * 0.44, 箱长 * 0.78), 废纸堆白材);
    纸叠块.position.set(0, 0, 0);
    this.箱内纸堆.add(纸叠块);

    for (let p = 0; p < 16; p++) {
      const 是黄单 = p % 3 === 1;
      const w = 0.44 + (p % 4) * 0.11;
      const d = 0.54 + (p % 3) * 0.12;
      const 散页 = new THREE.Mesh(new THREE.PlaneGeometry(w, d), 是黄单 ? 废纸堆黄材 : 废纸堆白材);
      散页.rotation.set(
        -Math.PI / 2 + Math.sin(p * 2.1) * 0.38,
        p * 0.62,
        Math.cos(p * 1.7) * 0.36
      );
      散页.position.set(
        Math.sin(p * 1.9) * 0.36,
        高 * 0.25 + (p % 5) * 0.048,
        Math.cos(p * 1.3) * 0.36
      );
      this.箱内纸堆.add(散页);
    }

    // 四片真正沿箱顶边棱翻折的瓦楞折页盖板
    const 建折盖 = (枢: THREE.Group, px: number, py: number, pz: number, gw: number, gd: number, ox: number, oz: number, rotX: number, rotZ: number) => {
      枢.position.set(px, py, pz);
      枢.rotation.set(rotX, 0, rotZ);
      const 盖板 = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.042, gd), 纸箱材质);
      盖板.position.set(ox, 0, oz);
      盖板.castShadow = true;
      枢.add(盖板);
      const 折胶 = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.92, 0.046, gd * 0.22), 胶带材);
      折胶.position.set(ox * 0.4, 0, oz * 0.4);
      枢.add(折胶);
      this.箱体组.add(枢);
    };

    this.前盖枢 = new THREE.Group();
    建折盖(this.前盖枢, 0, 顶高, 箱长 / 2 - 壁厚 * 0.4, 箱宽 - 0.04, 0.56, 0, 0.28, -0.82, 0);

    this.后盖枢 = new THREE.Group();
    建折盖(this.后盖枢, 0, 顶高, -箱长 / 2 + 壁厚 * 0.4, 箱宽 - 0.04, 0.62, 0, -0.31, 0.58, 0);

    this.左盖枢 = new THREE.Group();
    建折盖(this.左盖枢, -箱宽 / 2 + 壁厚 * 0.4, 顶高, 0, 0.62, 箱长 - 0.10, -0.31, 0, 0, 0.42);

    this.右盖枢 = new THREE.Group();
    建折盖(this.右盖枢, 箱宽 / 2 - 壁厚 * 0.4, 顶高, 0, 0.62, 箱长 - 0.10, 0.31, 0, 0, -0.46);

    // -----------------------------------------
    // 二、正面物流面单贴袋与封箱加固胶带（纯正纸箱外观，无多余怪脸）
    // -----------------------------------------
    const 正面胶带横 = new THREE.Mesh(new THREE.BoxGeometry(箱宽 + 0.01, 0.11, 0.025), 胶带材);
    正面胶带横.position.set(0, 底高 + 高 * 0.78, 箱长 / 2 + 0.008);
    this.箱体组.add(正面胶带横);

    const 物流面单 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.018), 废纸堆白材);
    物流面单.position.set(-0.26, 底高 + 高 * 0.44, 箱长 / 2 + 0.008);
    物流面单.rotation.z = 0.04;
    this.箱体组.add(物流面单);

    const 黄签角贴 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.018), 废纸堆黄材);
    黄签角贴.position.set(0.36, 底高 + 高 * 0.32, 箱长 / 2 + 0.008);
    黄签角贴.rotation.z = -0.06;
    this.箱体组.add(黄签角贴);

    // -----------------------------------------
    // 三、胶带粘附的双小易拉罐尾喷口（干净箱尾，无出纸槽）
    // -----------------------------------------
    const 易拉罐红 = 光滑着色(0xdc2626);
    for (const sx of [-0.42, 0.42]) {
      const 罐 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.30, 12), 易拉罐红);
      罐.rotation.x = Math.PI / 2;
      罐.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.06);
      this.箱体组.add(罐);

      const 罐口 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.05, 12), 亮钢);
      罐口.rotation.x = Math.PI / 2;
      罐口.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.21);
      this.箱体组.add(罐口);

      const 胶圈 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.10), 胶带材);
      胶圈.position.set(sx, 底高 + 0.22, -箱长 / 2 - 0.03);
      this.箱体组.add(胶圈);
    }

    this.尾气挂点组 = [];
    for (const sx of [-0.42, 0.42]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 底高 + 0.16, -箱长 / 2 - 0.25);
      this.箱体组.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // -----------------------------------------
    // 四、十二根多节细节步足（带真二连杆IK，零拉长变形、防穿模防脱离）
    // -----------------------------------------
    this.步足群 = [];
    const 大腿长 = 0.56;
    const 小腿长 = 0.70;
    const 基Z表 = [-0.66, -0.40, -0.14, 0.14, 0.40, 0.66];
    const 外展角表 = [-0.52, -0.30, -0.10, 0.10, 0.30, 0.52];
    const 站距X表 = [0.68, 0.76, 0.80, 0.80, 0.76, 0.68];

    for (let 边 = -1; 边 <= 1; 边 += 2) {
      const 是左 = 边 < 0;
      for (let i = 0; i < 6; i++) {
        const 局部安装X = 边 * (箱宽 / 2 + 0.01);
        const 局部安装Y = 底高 + 0.04;
        const 局部安装Z = 基Z表[i];

        // 根节（肩关节座，每帧锁死在箱体组对应侧裙位置，绝对不悬空脱落）
        const 根 = new THREE.Group();
        根.position.set(局部安装X, 局部安装Y, 局部安装Z);
        this.模型组.add(根);

        const 护板 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), 金属灰);
        护板.position.x = -边 * 0.02;
        根.add(护板);

        const 铜铆 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.10, 8), 铜螺钉材);
        铜铆.rotation.z = Math.PI / 2;
        根.add(铜铆);

        // 髋水平转向枢（+X 向外伸展，如果是左侧则绕Y或朝负X，统一用局部正方向外侧基准）
        const 髋摆 = new THREE.Group();
        根.add(髋摆);

        const 舵机鼓 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 10), 金属灰);
        舵机鼓.rotation.x = Math.PI / 2;
        髋摆.add(舵机鼓);

        // 大腿俯仰枢（+X 代表沿大腿朝肘伸出方向）
        const 大腿枢 = new THREE.Group();
        髋摆.add(大腿枢);

        const 大腿骨 = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 大腿长 - 0.10, 5, 10), 警示黄);
        大腿骨.rotation.z = Math.PI / 2;
        大腿骨.position.set(大腿长 * 0.5, 0, 0);
        大腿骨.castShadow = true;
        大腿枢.add(大腿骨);

        const 大腿护甲 = new THREE.Mesh(new THREE.BoxGeometry(大腿长 * 0.52, 0.11, 0.095), 金属灰);
        大腿护甲.position.set(大腿长 * 0.46, 0.015, 0);
        大腿枢.add(大腿护甲);

        const 液压细杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 大腿长 * 0.7, 6), 亮钢);
        液压细杆.rotation.z = Math.PI / 2;
        液压细杆.position.set(大腿长 * 0.45, -0.042, 0);
        大腿枢.add(液压细杆);

        // 膝关节枢
        const 肘枢 = new THREE.Group();
        肘枢.position.set(大腿长, 0, 0);
        大腿枢.add(肘枢);

        const 膝滚鼓 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.11, 10), 金属灰);
        膝滚鼓.rotation.x = Math.PI / 2;
        肘枢.add(膝滚鼓);

        const 膝铜芯 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.13, 8), 铜螺钉材);
        膝铜芯.rotation.x = Math.PI / 2;
        肘枢.add(膝铜芯);

        // 小腿杆（固定物理长度，不拉伸不变形）
        const 小腿上段 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 小腿长 * 0.62, 8), 亮钢);
        小腿上段.rotation.z = Math.PI / 2;
        小腿上段.position.set(小腿长 * 0.31, 0, 0);
        小腿上段.castShadow = true;
        肘枢.add(小腿上段);

        const 小腿护套 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 小腿长 * 0.42, 8), 橡胶黑);
        小腿护套.rotation.z = Math.PI / 2;
        小腿护套.position.set(小腿长 * 0.78, 0, 0);
        小腿护套.castShadow = true;
        肘枢.add(小腿护套);

        // 踝关节 + 三趾细节脚掌
        const 踝枢 = new THREE.Group();
        踝枢.position.set(小腿长, 0, 0);
        肘枢.add(踝枢);

        const 脚掌 = new THREE.Group();
        踝枢.add(脚掌);

        const 脚底垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.052, 10), 橡胶黑);
        脚底垫.position.y = -0.015;
        脚底垫.castShadow = true;
        脚掌.add(脚底垫);

        const 踝环 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), 警示黄);
        踝环.position.y = 0.012;
        脚掌.add(踝环);

        for (const toeAng of [-0.36, 0.36]) {
          const 前趾 = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 6), 橡胶黑);
          前趾.rotation.x = Math.PI / 2;
          前趾.rotation.z = -toeAng;
          前趾.position.set(Math.sin(toeAng) * 0.06, -0.02, 0.09);
          脚掌.add(前趾);
        }
        const 后跟刺 = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 6), 金属灰);
        后跟刺.rotation.x = -Math.PI / 2;
        后跟刺.position.set(0, -0.02, -0.08);
        脚掌.add(后跟刺);

        const 站X = 局部安装X + 边 * 站距X表[i];
        const 站Z = 局部安装Z + Math.sin(外展角表[i]) * 0.35;

        this.步足群.push({
          根,
          髋摆,
          大腿枢,
          肘枢,
          踝枢,
          脚掌,
          是左,
          列号: i,
          // 交替三脚架步态相位 + 轻微纵波差
          相位: ((i + (是左 ? 0 : 1)) % 2) * Math.PI + i * 0.38,
          基外展角: 外展角表[i],
          局部安装X,
          局部安装Y,
          局部安装Z,
          站距X: 站X,
          站距Z: 站Z,
        });
      }
    }

    // -----------------------------------------
    // 五、氨气加速从箱子内部向上飘出并随机四散的柔性3D文件纸张池（220张带实时软波浪弯曲纸页）
    // -----------------------------------------
    this.飘飞纸膜组 = [];
    for (let t = 0; t < 8; t++) {
      const w = t % 2 === 0 ? 0.30 : 0.34;
      const h = t % 2 === 0 ? 0.42 : 0.30;
      const 几 = new THREE.PlaneGeometry(w, h, 4, 5);
      const pos = 几.attributes.position as THREE.BufferAttribute;
      const 原XY = new Float32Array(pos.count * 2);
      for (let v = 0; v < pos.count; v++) {
        原XY[v * 2] = pos.getX(v);
        原XY[v * 2 + 1] = pos.getY(v);
      }
      this.飘飞纸膜组.push({ 几, 原XY });
    }

    this.落地纸膜组 = [];
    for (let t = 0; t < 2; t++) {
      const 几 = new THREE.PlaneGeometry(0.32, 0.40, 4, 4);
      const pos = 几.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) {
        const px = pos.getX(v);
        const py = pos.getY(v);
        pos.setZ(v, Math.sin(px * 8 + t * 1.4) * 0.018 + Math.cos(py * 6 - t) * 0.015);
      }
      几.computeVertexNormals();
      this.落地纸膜组.push(几);
    }

    this.散落纸张池 = [];
    for (let i = 0; i < 220; i++) {
      const 选图 = i % 3 === 1 ? 套件.单据图 : 套件.白纸图;
      const 纸色 = i % 3 === 1 ? 0xfff8dc : i % 5 === 0 ? 0xfef3c7 : 0xffffff;
      const 材质 = new THREE.MeshStandardMaterial({
        color: 纸色,
        map: 选图,
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      });
      const 膜号 = i % 8;
      const mesh = new THREE.Mesh(this.飘飞纸膜组[膜号].几, 材质);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.模型组.add(mesh);
      this.标记非导出特效(mesh);
      this.散落纸张池.push({
        mesh,
        材质,
        膜号,
        世界坐标: new THREE.Vector3(),
        世界速度: new THREE.Vector3(),
        翻滚角: new THREE.Euler(),
        翻滚速: new THREE.Vector3(),
        风颤相: i * 1.37,
        风向X: 0,
        风向Z: 0,
        存活时间: 99,
        寿命: 1.0,
        落地: false,
      });
    }

    // -----------------------------------------
    // 六、踩地机械步足光印残影队列
    // -----------------------------------------
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 影 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 10), 材);
      影.visible = false;
      this.模型组.add(影);
      this.标记非导出特效(影);
      this.残影队列.push({
        mesh: 影,
        材质: 材,
        存活时间: 999,
        寿命: 0.28,
      });
    }

    // -----------------------------------------
    // 七、六路步足漂移爪痕与纸尘触点
    // -----------------------------------------
    this.漂移触点组 = [];
    for (const legIdx of [0, 2, 5, 6, 8, 11]) {
      const 腿 = this.步足群[legIdx];
      if (!腿) continue;
      const 触点 = new THREE.Object3D();
      触点.position.set(0, -0.025, 0);
      腿.脚掌.add(触点);
      this.漂移触点组.push({
        键后缀: 'box-' + legIdx,
        挂点: 触点,
        贴地: true,
        宽: 0.10,
        轨色: [0.46, 0.30, 0.16],
        烟色: [0.80, 0.65, 0.44],
        烟起大: 0.72,
        烟终大: 2.1,
        烟频: 26,
        烟浓: 0.36,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  private 发射散落纸张(
    数量: number,
    纸箱后方向: THREE.Vector3,
    纸箱右方向: THREE.Vector3,
    纸箱上方向: THREE.Vector3,
    车体世界速: THREE.Vector3,
    实时速度: number,
    是大喷: boolean
  ) {
    const 高 = this.参数.纸箱高度 || 1.08;
    for (let n = 0; n < 数量; n++) {
      const p =
        this.散落纸张池.find((q) => q.存活时间 >= q.寿命) ||
        this.散落纸张池.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

      // 严格从敞开箱顶内部纸堆最上缘涌出（绝对不低于箱壁顶部、不从箱壁/脚底漏出）
      const 偏X = (Math.random() - 0.5) * 0.88;
      const 偏Y = 0.66 + 高 * (0.98 + Math.random() * 0.22);
      const 偏Z = (Math.random() - 0.5) * 0.90;
      _临时向量.set(偏X, 偏Y, 偏Z);
      this.箱体组.localToWorld(_临时向量);
      p.世界坐标.copy(_临时向量);

      // 继承车体大部分前进惯性，使纸张真实从箱顶先冲出空中，再受空气阻力往四周散开飘落
      p.世界速度.copy(车体世界速).multiplyScalar(0.76);

      const 散角 = Math.random() * Math.PI * 2;
      const 爆散速 = (3.6 + Math.random() * 6.8) * (1 + Math.min(0.75, 实时速度 * 0.012)) * (是大喷 ? 1.25 : 1.0);
      const 侧向分量 = Math.sin(散角) * 爆散速;
      const 前后分量 = Math.cos(散角) * 爆散速 + 0.8 + Math.random() * 2.2;
      const 上扬速 = 7.2 + Math.random() * (是大喷 ? 7.0 : 5.0) + Math.min(2.8, 实时速度 * 0.035);

      p.世界速度
        .addScaledVector(纸箱上方向, 上扬速)
        .addScaledVector(纸箱后方向, 前后分量)
        .addScaledVector(纸箱右方向, 侧向分量);

      p.风向X = (Math.random() - 0.5) * 6.5;
      p.风向Z = (Math.random() - 0.5) * 6.5;

      p.翻滚角.set(
        (Math.random() - 0.5) * 2.4,
        Math.random() * 6.28,
        (Math.random() - 0.5) * 2.4
      );
      p.翻滚速.set(
        (Math.random() - 0.5) * 11,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 12
      );
      p.风颤相 = Math.random() * 6.28;
      p.存活时间 = 0;
      p.寿命 = 1.25 + Math.random() * 0.65;
      p.落地 = false;
      p.mesh.geometry = this.飘飞纸膜组[p.膜号].几;
      const 纸宽缩 = 0.78 + Math.random() * 0.48;
      p.mesh.scale.set(纸宽缩, 纸宽缩, 1);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.箱体组.rotation.set(0, 0, 0);
    this.箱体组.position.set(0, 0, 0);
    this.箱体组.scale.set(1, 1, 1);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏 * 0.85;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;
    const 有效速 = 惯性态.有效速度;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是冲线 = this.当前动作 === '庆祝';
    const 是急刹 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是撞车 = this.当前动作 === '失控';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候 = 是嘲讽 || 是笑话 || 是跳舞;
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
    const 是吟唱 = this.当前动作 === '吟唱';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    this.动作计时 += dt;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 捣相01 = 环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72;
    const 踹相 = 是攻击 ? 计算三段侧踹阶段(捣相01) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    if (是攻击) {
      攻蓄力 = Math.max(踹相.抬腿度 * (1 - 踹相.蹬腿度 * 0.4), 踹相.扭胯度 * (1 - 踹相.蹬腿度));
      攻出击 = 踹相.蹬腿度;
    }
    const 普攻蓄 = 是普攻 && 捣相01 < 0.28 ? Math.sin((捣相01 / 0.28) * Math.PI) : 0;
    const 普攻突 = 是普攻 && 捣相01 >= 0.24 && 捣相01 <= 0.78 ? Math.sin(((捣相01 - 0.24) / 0.54) * Math.PI) : 0;
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0xd97706, 0x38bdf8, 1.72, 1.05, 0.08);

    // -----------------------------------------
    // 1. 箱体姿态与四片瓦楞折页盖板、箱内纸堆鼓动
    // -----------------------------------------
    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 驱动速 = 展示台跑 ? Math.max(24, 有效速) : 有效速;
    const 正在跑动 = (驱动速 > 0.45 || 加速中 || 是笑话 || 是跳舞 || 是飞天) && !是复位 && !是死亡 && !是吟唱 && !是普攻;
    const 步频 = 是笑话 || 是跳舞 ? 16 : 是飞天 ? 16 : 4.2 + (驱动速 / 12) * 10.5;
    if (正在跑动) {
      this.步态相位 += dt * 步频;
    }

    const 冲线跃 = 是冲线 ? Math.abs(Math.sin(时间 * 5.2)) : 0;
    const 冲线弹 = 是冲线 ? Math.pow(冲线跃, 0.72) : 0;
    const 悬空高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 1.05) + Math.sin(时间 * 5.2) * 0.14 : 0;

    if (是嘲讽) {
      // 箱子原地扭身晃盖炫耀
      this.箱体组.position.y = 0.03 + Math.sin(this.动作计时 * 8) * 0.04;
      this.箱体组.rotation.y = Math.sin(this.动作计时 * 4) * 0.28;
      this.箱体组.rotation.x = -0.10;
    } else if (是笑话) {
      // 打哆嗦左右磕碰盖子颠簸
      this.箱体组.position.y = 0.04 + Math.abs(Math.sin(this.动作计时 * 14)) * 0.06;
      this.箱体组.rotation.z = Math.sin(this.动作计时 * 14) * 0.14;
    } else if (是跳舞) {
      const 拍 = Math.sin(this.动作计时 * 7.6);
      this.箱体组.position.y = Math.abs(拍) * 0.20;
      this.箱体组.rotation.y = Math.sin(this.动作计时 * 3.8) * 0.42;
      this.箱体组.rotation.z = 拍 * 0.18;
    } else if (是普攻) {
      // 后仰蓄力 -> 往前猛撞顶翻，箱内文件往前冲
      this.箱体组.position.z = -0.22 * 普攻蓄 + 0.68 * 普攻突;
      this.箱体组.position.y = -0.06 * 普攻蓄 + 0.20 * 普攻突;
      this.箱体组.rotation.x = -0.26 * 普攻蓄 + 0.34 * 普攻突;
      this.箱体组.scale.set(1 + 0.10 * 普攻蓄, 1 - 0.12 * 普攻蓄 + 0.12 * 普攻突, 1 + 0.16 * 普攻突);
    } else if (是死亡) {
      const 亡 = 计算倒地曲线(this.动作计时, 0.80);
      const 蓄 = 亡.蓄;
      const d = 亡.终倒;
      const 弹 = 亡.弹;
      this.箱体组.position.y = -0.08 * 蓄 - 0.22 * d + 0.06 * 弹;
      this.箱体组.rotation.set(-0.10 * 蓄 + 0.08 * d, 0.10 * d, 0.16 * d);
      this.箱体组.scale.set(
        1 + 0.06 * 蓄 + 0.22 * d + 0.08 * 弹,
        1 - 0.08 * 蓄 - 0.44 * d - 0.08 * 弹,
        1 + 0.05 * 蓄 + 0.16 * d
      );
    } else if (是吟唱) {
      // 箱体稳稳抬升漂浮，箱盖朝天绽开如祭坛，箱内纸页悬浮
      this.箱体组.position.y = 0.24 + Math.sin(this.动作计时 * 3.2) * 0.08;
      this.箱体组.rotation.y = Math.sin(this.动作计时 * 1.8) * 0.18;
      this.箱体组.rotation.z = Math.sin(this.动作计时 * 2.5) * 0.08;
    } else if (是复位) {
      // 压扁的快递纸箱板带着抛物线飞回赛道中间再猛然撑开立体
      const 位 = 复相;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          this.箱体组.position.x = -1.75 * (1 - e);
          this.箱体组.position.y = Math.sin(p * Math.PI) * 1.75;
        }
        this.箱体组.rotation.set((1 - e) * 0.28, (1 - e) * 1.2, Math.sin(位 * 18) * 0.22);
        this.箱体组.scale.set(1.18, 0.36, 1.14);
      } else if (位 < 0.85) {
        const pop = (位 - 0.68) / 0.17;
        const s = pop * pop * (3 - 2 * pop);
        this.箱体组.position.y = Math.sin(pop * Math.PI) * 0.24;
        this.箱体组.scale.set(1.18 - s * 0.30, 0.36 + s * 0.86, 1.14 - s * 0.24);
      } else {
        const b = Math.sin(((位 - 0.85) / 0.15) * Math.PI);
        this.箱体组.position.y = b * 0.14;
        this.箱体组.scale.set(0.88 + (1 - b) * 0.12, 1.22 - (1 - b) * 0.22, 0.90 + (1 - b) * 0.10);
      }
    } else if (是飞天) {
      this.箱体组.position.y = 悬空高;
      this.箱体组.rotation.x = -0.10 + Math.sin(时间 * 4.5) * 0.08;
      this.箱体组.rotation.z = Math.sin(时间 * 3.8) * 0.12;
    } else if (是攻击) {
      this.箱体组.position.x = -攻向 * 攻蓄力 * 0.24 + 攻向 * 攻出击 * 0.62;
      this.箱体组.position.y = 攻出击 * 0.16 - 攻蓄力 * 0.08;
      this.箱体组.rotation.z = 攻向 * 攻蓄力 * 0.24 - 攻向 * 攻出击 * 0.36;
      this.箱体组.rotation.y = -攻向 * 攻蓄力 * 0.22 + 攻向 * 攻出击 * 0.42;
    } else if (是大喷) {
      this.箱体组.rotation.x = 0.34;
      this.箱体组.position.y = -0.11 + Math.sin(this.步态相位 * 2) * 0.035;
    } else if (是双喷) {
      this.箱体组.rotation.x = 0.26;
      this.箱体组.position.y = -0.07 + Math.sin(this.步态相位 * 2) * 0.03;
    } else if (是小喷) {
      this.箱体组.rotation.x = 0.16;
      this.箱体组.position.y = -0.03 + Math.sin(this.步态相位 * 2) * 0.025;
    } else if (是急刹) {
      this.箱体组.rotation.x = -0.24;
      this.箱体组.position.y = -0.04;
    } else if (是撞车 || 是打晕) {
      this.箱体组.rotation.z = Math.sin(时间 * 18) * 0.30;
      this.箱体组.position.y = 0.08 + Math.abs(Math.sin(时间 * 14)) * 0.12;
    } else if (是冲线) {
      // 过线庆祝：高高跳起 + 仰头扭身得瑟 + 落地Q弹压扁蓄力再起跳
      this.箱体组.position.y = -0.10 + 冲线弹 * 0.96;
      this.箱体组.rotation.x = -0.24 * 冲线弹 + (1 - 冲线弹) * 0.10;
      this.箱体组.rotation.y = Math.sin(时间 * 4.4) * 0.62;
      this.箱体组.rotation.z = Math.sin(时间 * 5.2) * 0.20;
    } else if (正在跑动) {
      this.箱体组.position.y = Math.abs(Math.sin(this.步态相位 * 2)) * 0.055;
      this.箱体组.rotation.z = Math.sin(this.步态相位) * 0.045;
    } else {
      this.箱体组.position.y = Math.sin(时间 * 2.5) * 0.022;
    }

    if (!是等候 && !是复位 && !是死亡 && !是吟唱) {
      const 原始箱倾 = this.箱体组.rotation.z + 离心 * 0.28 - 侧偏 * 0.16 + 震 * 0.12;
      const 箱倾上限 = (是撞车 || 是打晕 || 是攻击) ? 0.44 : 0.32;
      this.箱体组.rotation.z = Math.max(-箱倾上限, Math.min(箱倾上限, 原始箱倾));
      this.箱体组.rotation.y += Math.max(-0.45, Math.min(0.45, 侧偏 * 0.26 - 离心 * 0.12));
      this.箱体组.rotation.x = Math.max(-0.34, Math.min(0.38, this.箱体组.rotation.x - 惯性态.纵拉 * 0.14));
      this.箱体组.position.x += Math.max(-0.36, Math.min(0.36, 离心 * 0.18 + 震 * 0.06));
      this.箱体组.position.y += 惯性态.垂压 * 0.10;

      const 冲线压 = 是冲线 ? (冲线跃 < 0.2 ? (0.2 - 冲线跃) * 0.95 : -冲线弹 * 0.14) : 0;
      const 攻挤 = 是攻击 ? (攻蓄力 * 0.14 - 攻出击 * 0.08) : 0;
      const 箱宽X = Math.max(0.82, Math.min(1.26, 1.0 + Math.abs(离心) * 0.12 - 惯性态.垂压 * 0.14 + 冲线压 + 攻挤));
      const 箱高Y = Math.max(0.76, Math.min(1.24, 1.0 + 惯性态.垂压 * 0.16 - Math.abs(离心) * 0.10 - 冲线压 * 1.1 - 攻挤 * 0.9));
      const 箱长Z = Math.max(0.84, Math.min(1.24, 1.0 + 惯性态.纵拉 * 0.14 + 冲线压));
      this.箱体组.scale.set(箱宽X, 箱高Y, 箱长Z);

      // 纸箱漂移歪身子防穿地抬升（腾空时不强制往下贴地）
      const 箱体腾空 = !!环境?.是否腾空 || 是飞天 || 是复位飞;
      if (!箱体腾空) {
        const 箱x = this.箱体组.position.x;
        const 箱z = this.箱体组.position.z;
        const 箱地面顶 = Math.max(
          获取局部地面高度(箱x - 0.80, 箱z, 环境),
          获取局部地面高度(箱x + 0.80, 箱z, 环境),
          获取局部地面高度(箱x, 箱z - 0.85, 环境),
          获取局部地面高度(箱x, 箱z + 0.85, 环境)
        );
        const 倾斜后箱底高 =
          0.66 * 箱高Y * Math.cos(this.箱体组.rotation.x) * Math.cos(this.箱体组.rotation.z) -
          0.82 * 箱宽X * Math.abs(Math.sin(this.箱体组.rotation.z)) -
          0.86 * 箱长Z * Math.abs(Math.sin(this.箱体组.rotation.x));
        const 最小箱组Y = 箱地面顶 + 0.24 - 倾斜后箱底高;
        if (this.箱体组.position.y < 最小箱组Y) {
          this.箱体组.position.y = 最小箱组Y;
        }
      }
    }

    // 【重创！受击形变：瓦楞纸箱斜向狠狠压扁憋掉 + 四片盖板震开 + 箱内文件纸堆弹跳】
    if (重创.激活) {
      this.箱体组.scale.x *= 1 + 重创.扁压 * 0.44;
      this.箱体组.scale.y *= Math.max(0.48, 1 - 重创.扁压 * 0.48);
      this.箱体组.scale.z *= 1 + 重创.扁压 * 0.34;
      this.箱体组.rotation.z += -重创.推向 * 0.48 * 重创.包络 + 重创.震波 * 0.24;
      this.箱体组.rotation.y += 重创.推向 * 0.42 * 重创.包络;
      this.箱体组.position.x += 重创.推向 * 0.30 * 重创.包络;
      this.箱体组.position.y += 重创.包络 * 0.20;
    }

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    const 静止因子 = 亡态 ? 1 - 亡态.倒 : 1;
    const 风拍 = (正在跑动 ? Math.sin(时间 * (12 + Math.min(24, 驱动速 * 0.55))) * (0.12 + Math.min(0.28, 驱动速 * 0.008)) : Math.sin(时间 * 2.5) * 0.03) * 静止因子;
    const 欢呼扇 = 是冲线 ? Math.sin(时间 * 16.5) * 0.56 : 是飞天 ? Math.sin(时间 * 18) * 0.48 : 是吟唱 ? Math.sin(时间 * 3.5) * 0.22 : 0;
    const 盖震开 = 重创.激活 ? 重创.包络 * 0.92 + Math.abs(重创.震波) * 0.24 : 亡态 ? 1.15 * 亡态.终倒 + 0.26 * 亡态.弹 : 0;
    this.前盖枢.rotation.x = -0.82 - 风拍 * 0.55 - 惯性态.纵拉 * 0.25 - (是冲线 || 是飞天 || 是吟唱 ? 0.35 + 欢呼扇 : 0) - (是普攻 ? 0.85 * 普攻突 : 0) - 盖震开;
    this.后盖枢.rotation.x = 0.58 + 风拍 * 0.85 + (加速中 ? 0.35 : 0) + (是冲线 || 是飞天 || 是吟唱 ? 0.48 + 欢呼扇 : 0) + 盖震开;
    this.左盖枢.rotation.z = 0.42 + 风拍 * 0.9 + 离心 * 0.22 + (是冲线 || 是飞天 || 是吟唱 ? 0.52 + Math.cos(时间 * 16.5) * 0.52 : 0) + (是右攻 ? 攻出击 * 0.75 : 0) + 盖震开;
    this.右盖枢.rotation.z = -0.46 - Math.cos(时间 * 14) * (正在跑动 ? 0.18 : 0.03) * 静止因子 + 离心 * 0.22 - (是冲线 || 是飞天 || 是吟唱 ? 0.52 + Math.cos(时间 * 16.5) * 0.52 : 0) - (是左攻 ? 攻出击 * 0.75 : 0) - 盖震开;

    const 箱高基 = this.参数.纸箱高度 || 1.08;
    this.箱内纸堆.position.y =
      (0.66 + 箱高基 * 0.66) +
      (重创.激活 ? 重创.包络 * 0.58 : 是吟唱 ? 0.38 + Math.sin(时间 * 3.6) * 0.18 : 是普攻 ? 0.28 * 普攻突 : 是冲线 || 是攻击 ? 0.12 + Math.abs(Math.sin(时间 * 18)) * 0.16 : 加速中 || 是飞天 ? 0.05 + Math.abs(Math.sin(时间 * 24)) * 0.09 : Math.sin(时间 * 6) * 0.02 * 静止因子) - (亡态 ? 0.14 * 亡态.终倒 : 0);
    this.箱内纸堆.rotation.x = 重创.激活 ? 重创.震波 * 0.42 : 是冲线 || 是攻击 || 是普攻 ? Math.sin(时间 * 15) * 0.14 : 加速中 ? Math.sin(时间 * 19) * 0.06 : 0;
    this.箱内纸堆.rotation.z = 重创.激活 ? -重创.推向 * 0.38 * 重创.包络 : 是冲线 || 是攻击 ? Math.cos(时间 * 14) * 0.14 : 加速中 ? Math.cos(时间 * 17) * 0.06 : 0;

    // -----------------------------------------
    // 2. 十二根步足自然交替波浪步态 + 真实二连杆解析IK（零拉伸、零穿模、紧贴箱体）
    // -----------------------------------------
    this.箱体组.updateMatrix();
    const 摆幅 = (this.参数.爬行摆幅 || 0.72) * (正在跑动 ? (加速中 ? 1.15 : 0.95) : 0.08);
    const 最大步半长 = 0.42 * 摆幅;
    const 抬脚高 = 正在跑动 ? (加速中 ? 0.30 : 0.24) : 0.0;
    const 纵向加速度 = 环境?.纵向加速度 || 0;
    const 横向过载 = 环境?.横向过载 || 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || 是复位飞;

    const L1 = 0.56;
    const L2 = 0.70;
    const 极限总长 = L1 + L2 - 0.018;

    this.步足群.forEach((腿, idx) => {
      // 1) 把肩根关节死死锚定在当前倾斜/伸缩后的箱体底裙对应坐标上
      _临时向量.set(腿.局部安装X, 腿.局部安装Y, 腿.局部安装Z).applyMatrix4(this.箱体组.matrix);
      腿.根.position.copy(_临时向量);
      腿.根.rotation.set(0, 0, 0);
      腿.根.scale.setScalar(1);

      // 2) 非对称自然步态 / 飞天悬空乱踢 / 三段式横向蹬踹 / 飞行复位收腿
      let 前后偏Z = 0;
      let 抬高Y = 0;
      let 趾俯仰 = 0;
      let 踩地中 = true;

      let 冲线外踢X = 0;
      const 是攻侧腿 = 腿.站距X * 攻向 > 0;
      let 拉长倍 = 1;
      let 脚掌斜侧角Z = 0;
      if (是复位飞) {
        冲线外踢X = this.箱体组.position.x + (腿.是左 ? -0.18 : 0.18);
        前后偏Z = Math.sin(时间 * 18 + 腿.相位) * 0.24;
        抬高Y = Math.max(0.08, this.箱体组.position.y - 0.22 + Math.cos(时间 * 20 + 腿.相位) * 0.16);
        趾俯仰 = -0.35;
        踩地中 = false;
      } else if (是打晕 || 是撞车) {
        前后偏Z = Math.sin(时间 * 20 + 腿.相位) * 0.22;
        抬高Y = 0.20 + Math.abs(Math.cos(时间 * 18 + 腿.相位)) * 0.18;
        踩地中 = false;
      } else if (是飞天) {
        前后偏Z = Math.sin(时间 * 17 + 腿.相位 * 1.3) * 0.34;
        冲线外踢X = (腿.是左 ? -1 : 1) * (0.14 + Math.sin(时间 * 13 + 腿.相位) * 0.14);
        抬高Y = Math.max(0.18, 悬空高 - 0.18 + Math.sin(时间 * 18 + 腿.相位 * 1.5) * 0.24);
        趾俯仰 = Math.sin(时间 * 18 + 腿.相位) * 0.45;
        踩地中 = false;
      } else if (亡态) {
        冲线外踢X = (腿.是左 ? -1 : 1) * 0.42 * 亡态.终倒;
        前后偏Z = (idx - 2.5) * 0.08 * 亡态.终倒;
        抬高Y = 0.05 * 亡态.蓄;
        踩地中 = true;
      } else if (是吟唱) {
        const 浮脚 = idx < 2;
        前后偏Z = 浮脚 ? 0.36 : 0;
        抬高Y = 浮脚 ? 0.48 + Math.sin(时间 * 3.5 + idx) * 0.12 : 0;
        踩地中 = !浮脚;
      } else if (是普攻) {
        const 是前腿 = 腿.局部安装Z > 0;
        前后偏Z = 是前腿 ? (-0.18 * 普攻蓄 + 0.85 * 普攻突) : 0;
        抬高Y = 是前腿 ? 0.42 * 普攻突 : 0;
        踩地中 = !是前腿;
      } else if (是攻击) {
        if (是攻侧腿) {
          // 第一步抬腿弯膝 -> 第二步拧脚掌对准左侧或右侧 -> 第三步猛然伸直蹬踹出去
          拉长倍 = 1 + 0.78 * 踹相.蹬腿度;
          腿.根.scale.setScalar(拉长倍);
          冲线外踢X = 攻向 * (-0.08 * 踹相.抬腿度 * (1 - 踹相.扭胯度) + 0.28 * 踹相.扭胯度 + 1.82 * 踹相.蹬腿度);
          前后偏Z = 0.22 * 踹相.抬腿度 * (1 - 踹相.蹬腿度) + (idx % 2 === 0 ? 0.12 : -0.12) * 踹相.蹬腿度;
          抬高Y = 0.54 * 踹相.抬腿度 + 0.36 * 踹相.蹬腿度 + (idx % 3) * 0.06;
          趾俯仰 = -0.25 * 踹相.蹬腿度;
          脚掌斜侧角Z = 攻向 * (1.02 * 踹相.扭胯度 + 0.24 * 踹相.蹬腿度);
          踩地中 = false;
        } else {
          冲线外踢X = -攻向 * 0.12 * (攻蓄力 + 攻出击);
          前后偏Z = 0;
          抬高Y = 0;
          踩地中 = true;
        }
      } else if (是冲线) {
        // 冲线高跳时十二条腿全部腾空兴奋乱踢踏舞，落地瞬时才支稳地面
        const 踢浪 = Math.max(0, Math.sin(时间 * 19 + 腿.相位 * 1.4));
        前后偏Z = Math.cos(时间 * 18 + 腿.相位) * 0.42;
        冲线外踢X = (腿.是左 ? -1 : 1) * (0.14 + 冲线弹 * 0.26 + 踢浪 * 0.18);
        抬高Y = Math.max(0, 冲线弹 * 0.82 - 0.08) + 踢浪 * (0.28 + 冲线弹 * 0.22);
        趾俯仰 = Math.sin(时间 * 20 + 腿.相位) * 0.52;
        踩地中 = 抬高Y < 0.04;
      } else if (正在跑动) {
        const raw = ((this.步态相位 + 腿.相位) / (Math.PI * 2)) % 1;
        const u = raw < 0 ? raw + 1 : raw;
        if (u < 0.56) {
          // 站立蹬地相：从前向后平滑匀速蹬推，脚掌贴地
          const p = u / 0.56;
          前后偏Z = (1 - 2 * p) * 最大步半长;
          抬高Y = 0;
          踩地中 = true;
        } else {
          // 抬腿摆动相：高拱抬起快速跨向前方落点
          const p = (u - 0.56) / 0.44;
          const 平滑p = p * p * (3 - 2 * p);
          前后偏Z = (-1 + 2 * 平滑p) * 最大步半长;
          抬高Y = Math.pow(Math.sin(p * Math.PI), 0.82) * 抬脚高;
          趾俯仰 = -Math.sin(p * Math.PI) * 0.42;
          踩地中 = false;
        }
      }

      const 追踪位 = idx === 0 ? 0 : idx === 2 ? 1 : idx === 5 ? 2 : idx === 6 ? 3 : idx === 8 ? 4 : idx === 11 ? 5 : -1;
      if (追踪位 >= 0 && this.漂移触点组[追踪位]) {
        this.漂移触点组[追踪位].贴地 = !是否腾空 && 踩地中;
      }

      // 3) 计算目标落脚点（模型组坐标）与地面高度
      const 侧向微扩 = (腿.是左 ? -1 : 1) * (抬高Y > 0.04 ? 0.05 : 0) + 离心 * 0.06 + 冲线外踢X;
      const 目标X = 腿.站距X + 侧向微扩 - 侧偏 * 0.14;
      const 目标Z = 腿.站距Z + 前后偏Z + (腿.是左 ? -侧偏 : 侧偏) * 0.18;

      const 是前 = 腿.局部安装Z > 0;
      const 荷载缓冲 =
        是否腾空 || !踩地中
          ? 0
          : Math.max(0, Math.min(0.03, (0.5 - (是前 ? -纵向加速度 : 纵向加速度) * 0.02 - (腿.是左 ? -横向过载 : 横向过载) * 0.03) * 0.02));
      const 地面高 = 是否腾空 ? 0 : 获取局部地面高度(目标X, 目标Z, 环境);
      const 目标Y = 地面高 + 0.042 + 抬高Y + 荷载缓冲;

      // 4) 解析二连杆 IK 求解肩偏航、肩抬角、膝弯角（绝不拉长任何一根小腿骨）
      const dx = 目标X - 腿.根.position.x;
      const dy = 腿.根.position.y - 目标Y;
      const dz = 目标Z - 腿.根.position.z;
      const 水平距 = Math.max(0.08, Math.hypot(dx, dz));
      const 根偏航 = Math.atan2(-dz, dx); // +X 轴旋转到 (dx, dz) 方向
      腿.髋摆.rotation.set(0, 根偏航, 0);

      const effL1 = L1 * 拉长倍;
      const effL2 = L2 * 拉长倍;
      const effMax = effL1 + effL2 - 0.018;
      const D = Math.max(0.18, Math.min(effMax, Math.hypot(水平距, dy)));
      const 基俯角 = Math.atan2(dy, 水平距);
      const cosA = Math.max(-0.99, Math.min(0.99, (effL1 * effL1 + D * D - effL2 * effL2) / (2 * effL1 * D)));
      const 抬肩角 = Math.acos(cosA) - 基俯角; // >0 表示大腿斜向上拱起
      const cosB = Math.max(-0.99, Math.min(0.99, (effL1 * effL1 + effL2 * effL2 - D * D) / (2 * effL1 * effL2)));
      const 膝折角 = -(Math.PI - Math.acos(cosB)); // <0 表示小腿从大腿末端向下折弯踩地

      腿.大腿枢.rotation.set(0, 0, 抬肩角);
      腿.肘枢.rotation.set(0, 0, 膝折角);
      // 踝关节回补小腿倾角保持水平，侧踹时让脚掌斜向外踢开
      腿.踝枢.rotation.set(0, 0, -(抬肩角 + 膝折角));
      if (脚掌斜侧角Z !== 0) {
        腿.脚掌.rotation.order = 'ZXY';
        腿.脚掌.rotation.set(-趾俯仰, -根偏航, 脚掌斜侧角Z);
      } else {
        腿.脚掌.rotation.order = 'YXZ';
        腿.脚掌.rotation.set(-趾俯仰, -根偏航, 0);
      }
    });

    // -----------------------------------------
    // 3. 氨气加速从箱内飘出并随机四散的柔软3D纸张（速度越快撒得越多越狂野！）
    // -----------------------------------------
    this.模型组.updateWorldMatrix(true, false);
    this.箱体组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _纸张逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数).normalize(); // 世界空间纸箱后方向
    _临时向量3.set(1, 0, 0).applyQuaternion(_临时模型四元数).normalize();  // 世界空间纸箱右方向

    this.箱体组.getWorldQuaternion(_临时四元数);
    _纸箱上方向.set(0, 1, 0).applyQuaternion(_临时四元数).normalize(); // 世界空间纸箱开口正上方方向

    this.模型组.getWorldPosition(_箱体当前世界位);
    if (this.有上帧世界位 && dt > 0) {
      _箱体实时世界速.subVectors(_箱体当前世界位, this.上帧世界位);
      if (_箱体实时世界速.lengthSq() < 36) {
        _箱体实时世界速.divideScalar(dt);
      } else {
        _箱体实时世界速.set(0, 0, 0);
      }
    } else {
      _箱体实时世界速.set(0, 0, 0);
      this.有上帧世界位 = true;
    }
    this.上帧世界位.copy(_箱体当前世界位);

    if (加速中 || 是冲线) {
      const 速度参考 = Math.max(8, 有效速 > 0.8 ? 有效速 : 是大喷 || 是冲线 ? 55 : 是双喷 ? 36 : 20);
      const 档倍 = 是大喷 || 是冲线 ? 1.5 : 是双喷 ? 1.15 : 0.8;
      const 纸张频 = (12 + Math.min(62, Math.pow(速度参考 / 10, 1.15) * 9.0)) * 档倍;
      this.撒纸采样计时 += dt * 纸张频;
      const 发射数 = Math.min(12, Math.floor(this.撒纸采样计时));
      this.撒纸采样计时 -= Math.floor(this.撒纸采样计时);
      if (发射数 > 0) {
        this.发射散落纸张(发射数, _临时向量2, _临时向量3, _纸箱上方向, _箱体实时世界速, 速度参考, 是大喷 || 是冲线);
      }
    } else {
      this.撒纸采样计时 = 0;
    }

    // 实时柔风波浪更新 8 套空中纸张网格顶点，让纸页像真纸一样边飞边弯卷扑扇
    let 有飘飞纸 = false;
    for (let i = 0; i < this.散落纸张池.length; i++) {
      if (this.散落纸张池[i].存活时间 < this.散落纸张池[i].寿命) {
        有飘飞纸 = true;
        break;
      }
    }
    if (有飘飞纸) {
      for (let t = 0; t < this.飘飞纸膜组.length; t++) {
        const 模 = this.飘飞纸膜组[t];
        const pos = 模.几.attributes.position as THREE.BufferAttribute;
        const 原 = 模.原XY;
        const 相基 = 时间 * (14 + t * 1.5) + t * 1.13;
        for (let v = 0; v < pos.count; v++) {
          const px = 原[v * 2];
          const py = 原[v * 2 + 1];
          const 长波 = Math.sin(py * 11.5 - 相基) * 0.055;
          const 宽卷 = Math.cos(px * 13.0 + 相基 * 0.82) * 0.036;
          const 折角 = px * py * 5.2 * Math.sin(相基 * 0.68);
          pos.setZ(v, 长波 + 宽卷 + 折角);
        }
        pos.needsUpdate = true;
        模.几.computeVertexNormals();
      }
    }

    const 空气阻衰减 = Math.exp(-2.6 * dt);
    const 旋转阻衰减 = Math.exp(-2.8 * dt);
    const 地面滑衰减 = Math.exp(-7.5 * dt);

    for (let i = 0; i < this.散落纸张池.length; i++) {
      const p = this.散落纸张池[i];
      p.存活时间 += dt;
      if (p.存活时间 < p.寿命) {
        if (!p.落地) {
          // 薄纸强空气阻力快速减掉冲刺惯性，再进入轻飘慢速滑翔与风颤打漂阶段
          p.世界速度.x *= 空气阻衰减;
          p.世界速度.z *= 空气阻衰减;

          const 终端落速 = -1.35 - Math.abs(Math.sin(p.风颤相)) * 0.45;
          p.世界速度.y = Math.max(终端落速, p.世界速度.y - 7.8 * dt);

          // 升力脉动 + 倾斜面迎风侧滑（像真纸片一样左右荡着 Z 字飘落）
          const 升力扰 = Math.sin(p.存活时间 * 8.4 + p.风颤相 * 1.7) * 4.4;
          p.世界速度.y += 升力扰 * dt;

          const 滑翔力X = Math.sin(p.翻滚角.z) * 5.6 + p.风向X * 0.45 + Math.sin(p.存活时间 * 6.8 + p.风颤相) * 2.8;
          const 滑翔力Z = Math.sin(p.翻滚角.x) * 5.6 + p.风向Z * 0.45 + Math.cos(p.存活时间 * 6.2 + p.风颤相 * 1.3) * 2.8;
          p.世界坐标.addScaledVector(p.世界速度, dt);
          p.世界坐标.x += 滑翔力X * dt;
          p.世界坐标.z += 滑翔力Z * dt;

          // 空气阻尼旋转 + 气动力矩摆荡，彻底去掉硬邦邦死板等速旋转
          p.翻滚速.multiplyScalar(旋转阻衰减);
          p.翻滚速.x += Math.sin(p.存活时间 * 9.2 + p.风颤相) * 20 * dt;
          p.翻滚速.y += Math.cos(p.存活时间 * 5.8 + p.风颤相 * 1.6) * 10 * dt;
          p.翻滚速.z += Math.cos(p.存活时间 * 8.7 - p.风颤相) * 22 * dt;

          p.翻滚角.x += p.翻滚速.x * dt;
          p.翻滚角.y += p.翻滚速.y * dt;
          p.翻滚角.z += p.翻滚速.z * dt;

          // 本地化检查地面高度（先暂存本地XYZ再采样，避免被公共_临时向量覆写）
          _临时向量.copy(p.世界坐标);
          this.模型组.worldToLocal(_临时向量);
          const 纸本地X = _临时向量.x;
          const 纸本地Y = _临时向量.y;
          const 纸本地Z = _临时向量.z;
          const 面高 = 获取局部地面高度(纸本地X, 纸本地Z, 环境) + 0.032;
          if (纸本地Y <= 面高) {
            _临时向量.set(纸本地X, 面高, 纸本地Z);
            this.模型组.localToWorld(_临时向量);
            p.世界坐标.copy(_临时向量);
            p.落地 = true;
            p.世界速度.y = 0;
            p.世界速度.x *= 0.35;
            p.世界速度.z *= 0.35;
            p.mesh.geometry = this.落地纸膜组[p.膜号 % 2];
          }
        } else {
          // 落地后随地面摩擦快速滑停，姿态柔顺贴平地面（不硬卡死）
          p.世界速度.x *= 地面滑衰减;
          p.世界速度.z *= 地面滑衰减;
          p.世界坐标.x += p.世界速度.x * dt;
          p.世界坐标.z += p.世界速度.z * dt;

          const 目标仰 = Math.round(p.翻滚角.x / (Math.PI * 2)) * Math.PI * 2 + Math.PI / 2;
          const 目标侧 = Math.round(p.翻滚角.z / (Math.PI * 2)) * Math.PI * 2;
          const 贴平率 = Math.min(1, dt * 16);
          p.翻滚角.x += (目标仰 - p.翻滚角.x) * 贴平率;
          p.翻滚角.z += (目标侧 - p.翻滚角.z) * 贴平率;
        }

        _临时向量.copy(p.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        p.mesh.visible = true;
        p.mesh.position.copy(_临时向量);
        p.mesh.quaternion.copy(_纸张逆四元数);
        p.mesh.rotateX(p.翻滚角.x);
        p.mesh.rotateY(p.翻滚角.y);
        p.mesh.rotateZ(p.翻滚角.z);

        const 进 = p.存活时间 / p.寿命;
        p.材质.opacity = 进 > 0.72 ? Math.max(0, (1 - 进) / 0.28) : 1.0;
      } else {
        p.mesh.visible = false;
      }
    }

    // -----------------------------------------
    // 4. 踩地步足黄色光印残影消散与采样
    // -----------------------------------------
    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 渐隐 = 1.0 - g.存活时间 / g.寿命;
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * 0.45;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 驱动速 > 12 || 加速中 || 是冲线;
    if (高速) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 0.045) {
        this.残影采样计时 = 0;
        const 选脚 = this.步足群[Math.floor(时间 * 24) % this.步足群.length];
        if (选脚 && 选脚.脚掌) {
          const 可用 = this.残影队列.find((g) => g.存活时间 >= g.寿命) || this.残影队列[0];
          选脚.脚掌.getWorldPosition(_临时向量);
          this.模型组.worldToLocal(_临时向量);
          _临时向量.y = Math.max(0.015, _临时向量.y);

          可用.mesh.position.copy(_临时向量);
          可用.存活时间 = 0;
          可用.寿命 = 0.26;
          可用.mesh.visible = true;
        }
      }
    }
  }
}

// ------------------------------------------
// 4. 葱仔仔精雕重制版 (站立弯翘滑板鲜白胖葱 + 超级高耸中空绿葱叶发束 + 红胶带特价菜牌 + 萌系豆豆眼 + 翠绿向后拖尾残影)
// ------------------------------------------
