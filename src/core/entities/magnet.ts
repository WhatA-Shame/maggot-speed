import * as THREE from 'three';
import {
  合并静态几何组,
  参数定义,
  受力补偿环境,
  基类模型,
  获取局部地面高度,
  二阶惯性弹簧,
  角色惯性器,
  计算倒地曲线,
  获取车牌贴花纹理,
} from '../entityShared.ts';

let 缓存磁铁吊车纹理套件: {
  警示漆纹: THREE.CanvasTexture;
  铁块纹: THREE.CanvasTexture;
} | null = null;

function 获取磁铁吊车纹理套件() {
  if (缓存磁铁吊车纹理套件) return 缓存磁铁吊车纹理套件;
  const 漆布 = document.createElement('canvas');
  漆布.width = 512;
  漆布.height = 512;
  const pc = 漆布.getContext('2d')!;
  pc.fillStyle = '#facc15';
  pc.fillRect(0, 0, 512, 512);
  // 工程玩具警示斜纹底边
  pc.save();
  pc.beginPath();
  pc.rect(0, 384, 512, 128);
  pc.clip();
  pc.fillStyle = '#18181b';
  for (let x = -256; x < 768; x += 64) {
    pc.beginPath();
    pc.moveTo(x, 384);
    pc.lineTo(x + 32, 384);
    pc.lineTo(x - 40, 512);
    pc.lineTo(x - 72, 512);
    pc.closePath();
    pc.fill();
  }
  pc.restore();
  // 侧面纯中文喷漆标识（绝无外文字符）
  pc.fillStyle = '#18181b';
  pc.fillRect(46, 130, 420, 124);
  pc.strokeStyle = '#fef08a';
  pc.lineWidth = 6;
  pc.strokeRect(52, 136, 408, 112);
  pc.fillStyle = '#facc15';
  pc.textAlign = 'center';
  pc.textBaseline = 'middle';
  pc.font = 'bold 64px "PingFang SC","Microsoft YaHei",sans-serif';
  pc.fillText('磁力永动', 256, 194);

  const 铁布 = document.createElement('canvas');
  铁布.width = 256;
  铁布.height = 256;
  const ic = 铁布.getContext('2d')!;
  ic.fillStyle = '#2d333d';
  ic.fillRect(0, 0, 256, 256);
  let seed = 731;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    ic.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
    ic.fillRect(x, y, 2 + rnd() * 4, 2 + rnd() * 3);
  }
  ic.strokeStyle = '#525b6a';
  ic.lineWidth = 8;
  ic.strokeRect(8, 8, 240, 240);
  ic.fillStyle = '#cbd5e1';
  ic.textAlign = 'center';
  ic.textBaseline = 'middle';
  ic.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
  ic.fillText('大铁块', 128, 128);

  const 警示漆纹 = new THREE.CanvasTexture(漆布);
  警示漆纹.colorSpace = THREE.SRGBColorSpace;
  const 铁块纹 = new THREE.CanvasTexture(铁布);
  铁块纹.colorSpace = THREE.SRGBColorSpace;
  缓存磁铁吊车纹理套件 = { 警示漆纹, 铁块纹 };
  return 缓存磁铁吊车纹理套件;
}

interface 磁铁残影槽 {
  mesh: THREE.Group;
  影车框组: THREE.Group;
  影吊臂组: THREE.Group;
  影磁铁组: THREE.Group;
  主材: THREE.MeshBasicMaterial;
  红材: THREE.MeshBasicMaterial;
  蓝材: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  车体缩放: THREE.Vector3;
  后移方向: THREE.Vector3;
  翘头角: number;
  吊塔角: number;
  吊臂角: number;
  吊臂伸: number;
  磁铁位置: THREE.Vector3;
  磁铁旋转: THREE.Euler;
  磁铁缩放: THREE.Vector3;
  存活时间: number;
  寿命: number;
  初始透明度: number;
}

const _磁铁向量 = new THREE.Vector3();
const _磁铁向量2 = new THREE.Vector3();
const _磁铁模型四元数 = new THREE.Quaternion();
const _磁铁逆四元数 = new THREE.Quaternion();

export class 智慧磁铁模型 extends 基类模型 {
  private 车体总枢: THREE.Group = new THREE.Group();
  private 翘头枢组: THREE.Group = new THREE.Group();
  private 车架主组: THREE.Group = new THREE.Group();
  private 前左轮转向枢: THREE.Group = new THREE.Group();
  private 前右轮转向枢: THREE.Group = new THREE.Group();
  private 前左轮旋: THREE.Group = new THREE.Group();
  private 前右轮旋: THREE.Group = new THREE.Group();
  private 后左轮旋: THREE.Group = new THREE.Group();
  private 后右轮旋: THREE.Group = new THREE.Group();
  private 空方向盘枢: THREE.Group = new THREE.Group();
  private 大铁块枢: THREE.Group = new THREE.Group();
  private 铁块磁热材: THREE.MeshStandardMaterial | null = null;
  private 吊塔转台枢: THREE.Group = new THREE.Group();
  private 绞盘轮: THREE.Mesh | null = null;
  private 吊臂根枢: THREE.Group = new THREE.Group();
  private 吊臂伸缩枢: THREE.Group = new THREE.Group();
  private 吊绳摆枢: THREE.Group = new THREE.Group();
  private 吊绳网格: THREE.Mesh | null = null;
  private 磁铁本体枢: THREE.Group = new THREE.Group();
  private 磁铁左眼: THREE.Mesh | null = null;
  private 磁铁右眼: THREE.Mesh | null = null;
  private 磁铁左眉: THREE.Mesh | null = null;
  private 磁铁右眉: THREE.Mesh | null = null;
  private 磁铁左臂枢: THREE.Group = new THREE.Group();
  private 磁铁右臂枢: THREE.Group = new THREE.Group();
  private 磁力波纹组: { 网: THREE.Mesh; 材: THREE.MeshBasicMaterial }[] = [];

  private 惯性 = new 角色惯性器();
  private 磁铁先转弹簧 = new 二阶惯性弹簧();
  private 吊塔弹簧 = new 二阶惯性弹簧();
  private 吊臂仰弹簧 = new 二阶惯性弹簧();
  private 磁铁俯仰弹簧 = new 二阶惯性弹簧();
  private 车身歪弹簧 = new 二阶惯性弹簧();
  private 翘头弹簧 = new 二阶惯性弹簧();
  private 吊绳前摆弹簧 = new 二阶惯性弹簧();
  private 吊绳侧摆弹簧 = new 二阶惯性弹簧();

  private 冲线转角 = 0;
  private 轮转角 = 0;
  private 残影采样计时 = 0;
  private 残影闪烁步 = 0;
  private 残影队列: 磁铁残影槽[] = [];

  constructor() {
    super('magnet', '智慧磁铁', '');
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '整体大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
      { 键: '磁铁大小', 名称: '磁铁大小', 类型: '数字', 最小值: 0.80, 最大值: 1.45, 步长: 0.05, 默认值: 1.05 },
      { 键: '吊臂长度', 名称: '吊臂长度', 类型: '数字', 最小值: 0.85, 最大值: 1.30, 步长: 0.05, 默认值: 1.0 },
      { 键: '铁块大小', 名称: '铁块大小', 类型: '数字', 最小值: 0.75, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    this.吊臂仰弹簧.位置 = -0.58;
    this.吊臂仰弹簧.速度 = 0;
    this.磁铁俯仰弹簧.位置 = -1.18;
    this.磁铁俯仰弹簧.速度 = 0;
    this.吊绳侧摆弹簧.位置 = 0.055;
    this.吊绳侧摆弹簧.速度 = 0;

    const k = Number(this.参数.体格大小) || 1.0;
    const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
    const 臂倍 = Number(this.参数.吊臂长度) || 1.0;
    const 铁倍 = Number(this.参数.铁块大小) || 1.0;

    const 轮半径 = 0.29 * k;
    const 轮宽 = 0.21 * k;
    const 轮距半 = 0.56 * k;
    const 前轴Z = 0.60 * k;
    const 后轴Z = -0.66 * k;

    const { 警示漆纹, 铁块纹 } = 获取磁铁吊车纹理套件();
    const 吊车黄漆材 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.34, metalness: 0.14 });
    const 警示条材 = new THREE.MeshStandardMaterial({ map: 警示漆纹, roughness: 0.42, metalness: 0.14 });
    const 车牌材 = new THREE.MeshStandardMaterial({
      map: 获取车牌贴花纹理('#facc15', '#18181b', '永动一号'),
      roughness: 0.35,
    });
    const 铁块材 = new THREE.MeshStandardMaterial({ map: 铁块纹, roughness: 0.58, metalness: 0.78 });
    const 哑黑胶材 = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.86, metalness: 0.08 });
    const 深灰底盘材 = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.52, metalness: 0.72 });
    const 亮银钢材 = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.26, metalness: 0.88 });
    const 空座垫材 = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82, metalness: 0.06 });
    const 玻璃材 = new THREE.MeshStandardMaterial({
      color: 0xbfe8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.1,
    });
    const 车灯材 = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const 磁红材 = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.26 });
    const 磁蓝材 = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.28, metalness: 0.26 });
    const 磁极钢材 = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.92 });
    const 豆豆眼材 = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.08, metalness: 0.1 });
    const 眼高光材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 粗眉材 = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
    const 粉腮材 = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.55 });
    const 白手套材 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.04 });
    this.冲线转角 = 0;

    this.铁块磁热材 = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.32,
      roughness: 0.2,
    });

    this.车体总枢 = new THREE.Group();
    this.翘头枢组 = new THREE.Group();
    this.翘头枢组.position.set(0, 轮半径, 后轴Z);
    this.车体总枢.add(this.翘头枢组);

    this.车架主组 = new THREE.Group();
    this.车架主组.position.set(0, -轮半径, -后轴Z);
    this.翘头枢组.add(this.车架主组);

    // 1. 四个橡胶玩具小车轮（前轮带转向枢，轮毂纯黄配银螺母）
    const 造玩具车轮 = () => {
      const 轮组 = new THREE.Group();
      const 胎 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径, 轮半径, 轮宽, 18), 哑黑胶材);
      胎.rotation.z = Math.PI / 2;
      胎.castShadow = true;
      轮组.add(胎);

      const 毂 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径 * 0.58, 轮半径 * 0.58, 轮宽 * 1.05, 14), 吊车黄漆材);
      毂.rotation.z = Math.PI / 2;
      轮组.add(毂);

      const 轴帽 = new THREE.Mesh(new THREE.CylinderGeometry(轮半径 * 0.22, 轮半径 * 0.22, 轮宽 * 1.12, 8), 亮银钢材);
      轴帽.rotation.z = Math.PI / 2;
      轮组.add(轴帽);
      return 轮组;
    };

    this.前左轮转向枢 = new THREE.Group();
    this.前左轮转向枢.position.set(轮距半, 轮半径, 前轴Z);
    this.前左轮旋 = 造玩具车轮();
    this.前左轮转向枢.add(this.前左轮旋);
    this.车架主组.add(this.前左轮转向枢);

    this.前右轮转向枢 = new THREE.Group();
    this.前右轮转向枢.position.set(-轮距半, 轮半径, 前轴Z);
    this.前右轮旋 = 造玩具车轮();
    this.前右轮转向枢.add(this.前右轮旋);
    this.车架主组.add(this.前右轮转向枢);

    this.后左轮旋 = 造玩具车轮();
    this.后左轮旋.position.set(轮距半, 轮半径, 后轴Z);
    this.车架主组.add(this.后左轮旋);

    this.后右轮旋 = 造玩具车轮();
    this.后右轮旋.position.set(-轮距半, 轮半径, 后轴Z);
    this.车架主组.add(this.后右轮旋);

    // 车底前后桥横杆
    for (const az of [前轴Z, 后轴Z]) {
      const 车轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.055 * k, 轮距半 * 2.02, 10), 深灰底盘材);
      车轴.rotation.z = Math.PI / 2;
      车轴.position.set(0, 轮半径, az);
      this.车架主组.add(车轴);
    }

    // 2. 玩具吊车车架、后配重箱、警示斜纹涂装与双铁排气管
    const 底盘箱 = new THREE.Mesh(new THREE.BoxGeometry(0.92 * k, 0.20 * k, 1.88 * k), 深灰底盘材);
    底盘箱.position.set(0, 0.34 * k, -0.04 * k);
    底盘箱.castShadow = true;
    this.车架主组.add(底盘箱);

    const 车台面 = new THREE.Mesh(new THREE.BoxGeometry(0.98 * k, 0.12 * k, 1.82 * k), 警示条材);
    车台面.position.set(0, 0.49 * k, -0.02 * k);
    车台面.castShadow = true;
    this.车架主组.add(车台面);

    // 后配重与发动机箱
    const 配重箱 = new THREE.Mesh(new THREE.BoxGeometry(0.94 * k, 0.40 * k, 0.68 * k), 警示条材);
    配重箱.position.set(0, 0.74 * k, -0.58 * k);
    配重箱.castShadow = true;
    this.车架主组.add(配重箱);

    const 车牌 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.22 * k, 0.04 * k), 车牌材);
    车牌.position.set(0, 0.52 * k, -0.95 * k);
    this.车架主组.add(车牌);

    // 双后排气管与焊接尾气挂点
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 排气管 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.068 * k, 0.42 * k, 10), 深灰底盘材);
      排气管.rotation.x = Math.PI / 2 - 0.18;
      排气管.position.set(sx * 0.31 * k, 0.56 * k, -0.96 * k);
      this.车架主组.add(排气管);

      const 尾口 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.05 * k, 8), 哑黑胶材);
      尾口.rotation.x = Math.PI / 2 - 0.18;
      尾口.position.set(sx * 0.31 * k, 0.60 * k, -1.16 * k);
      this.车架主组.add(尾口);

      const 喷口挂点 = new THREE.Object3D();
      喷口挂点.position.set(sx * 0.31 * k, 0.60 * k, -1.18 * k);
      喷口挂点.rotation.x = 0.16;
      this.车架主组.add(喷口挂点);
      this.尾气挂点组.push(喷口挂点);
    }

    // 3. 无人驾驶空驾驶室（透亮玻璃 + 空座 + 自转小方向盘，让人一眼看穿"里面根本没人"）
    const 座舱底板 = new THREE.Mesh(new THREE.BoxGeometry(0.82 * k, 0.08 * k, 0.68 * k), 吊车黄漆材);
    座舱底板.position.set(0, 0.56 * k, 0.44 * k);
    this.车架主组.add(座舱底板);

    // 驾驶室四角细柱与屋顶盖（四面大镂空，一眼看见空座椅）
    for (const sx of [-1, 1]) {
      const 前柱 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.66 * k, 0.06 * k), 吊车黄漆材);
      前柱.rotation.x = -0.18;
      前柱.position.set(sx * 0.36 * k, 0.90 * k, 0.71 * k);
      this.车架主组.add(前柱);

      const 后柱 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.66 * k, 0.06 * k), 吊车黄漆材);
      后柱.position.set(sx * 0.36 * k, 0.90 * k, 0.14 * k);
      this.车架主组.add(后柱);
    }
    const 挡风玻 = new THREE.Mesh(new THREE.BoxGeometry(0.66 * k, 0.54 * k, 0.03 * k), 玻璃材);
    挡风玻.rotation.x = -0.18;
    挡风玻.position.set(0, 0.91 * k, 0.72 * k);
    this.车架主组.add(挡风玻);

    const 车顶盖 = new THREE.Mesh(new THREE.BoxGeometry(0.80 * k, 0.08 * k, 0.62 * k), 吊车黄漆材);
    车顶盖.position.set(0, 1.24 * k, 0.41 * k);
    车顶盖.castShadow = true;
    this.车架主组.add(车顶盖);

    // 空座椅与自转小方向盘
    const 空坐垫 = new THREE.Mesh(new THREE.BoxGeometry(0.36 * k, 0.10 * k, 0.32 * k), 空座垫材);
    空坐垫.position.set(0, 0.64 * k, 0.34 * k);
    this.车架主组.add(空坐垫);
    const 空靠背 = new THREE.Mesh(new THREE.BoxGeometry(0.34 * k, 0.36 * k, 0.08 * k), 空座垫材);
    空靠背.rotation.x = -0.15;
    空靠背.position.set(0, 0.84 * k, 0.21 * k);
    this.车架主组.add(空靠背);

    const 仪表台 = new THREE.Mesh(new THREE.BoxGeometry(0.68 * k, 0.18 * k, 0.16 * k), 深灰底盘材);
    仪表台.position.set(0, 0.68 * k, 0.68 * k);
    this.车架主组.add(仪表台);

    const 转向柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * k, 0.03 * k, 0.24 * k, 8), 亮银钢材);
    转向柱.rotation.x = 0.75;
    转向柱.position.set(0, 0.76 * k, 0.60 * k);
    this.车架主组.add(转向柱);

    this.空方向盘枢 = new THREE.Group();
    this.空方向盘枢.position.set(0, 0.84 * k, 0.53 * k);
    this.空方向盘枢.rotation.x = -0.62;
    const 盘圈 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.024 * k, 8, 18), 哑黑胶材);
    this.空方向盘枢.add(盘圈);
    const 盘辐 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.026 * k, 0.026 * k), 亮银钢材);
    this.空方向盘枢.add(盘辐);
    this.车架主组.add(this.空方向盘枢);

    // 前保险杠与两侧玩具大灯
    const 前杠 = new THREE.Mesh(new THREE.BoxGeometry(1.00 * k, 0.14 * k, 0.18 * k), 深灰底盘材);
    前杠.position.set(0, 0.42 * k, 0.94 * k);
    this.车架主组.add(前杠);

    for (const sx of [-1, 1]) {
      const 支架 = new THREE.Mesh(new THREE.BoxGeometry(0.10 * k, 0.14 * k, 0.18 * k), 亮银钢材);
      支架.position.set(sx * 0.26 * k, 0.56 * k, 0.94 * k);
      this.车架主组.add(支架);

      const 玩具大灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.08 * k, 0.06 * k, 12), 车灯材);
      玩具大灯.rotation.x = Math.PI / 2;
      玩具大灯.position.set(sx * 0.40 * k, 0.56 * k, 0.93 * k);
      this.车架主组.add(玩具大灯);
    }

    // 4. 车头前面铆死的铸铁大铁块
    this.大铁块枢 = new THREE.Group();
    this.大铁块枢.position.set(0, 0.58 * k, 1.07 * k);
    this.车架主组.add(this.大铁块枢);

    const 铁块体 = new THREE.Mesh(new THREE.BoxGeometry(0.74 * 铁倍 * k, 0.48 * 铁倍 * k, 0.34 * 铁倍 * k), 铁块材);
    铁块体.castShadow = true;
    this.大铁块枢.add(铁块体);

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const 铆钉 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.37 * 铁倍 * k, 6), 亮银钢材);
        铆钉.rotation.x = Math.PI / 2;
        铆钉.position.set(sx * 0.28 * 铁倍 * k, sy * 0.16 * 铁倍 * k, 0);
        this.大铁块枢.add(铆钉);
      }
    }
    const 铁块磁热片 = new THREE.Mesh(new THREE.BoxGeometry(0.64 * 铁倍 * k, 0.38 * 铁倍 * k, 0.02 * k), this.铁块磁热材);
    铁块磁热片.position.set(0, 0, 0.18 * 铁倍 * k);
    this.大铁块枢.add(铁块磁热片);

    // 5. 后方吊塔转台 + 往前探出越过驾驶室的玩具吊臂 + 吊绳 + U形大磁铁本体
    this.吊塔转台枢 = new THREE.Group();
    this.吊塔转台枢.position.set(0, 0.94 * k, -0.56 * k);
    this.车架主组.add(this.吊塔转台枢);

    const 转台座 = new THREE.Mesh(new THREE.CylinderGeometry(0.30 * k, 0.34 * k, 0.16 * k, 16), 深灰底盘材);
    转台座.position.set(0, 0.08 * k, 0);
    this.吊塔转台枢.add(转台座);

    const 转台体 = new THREE.Mesh(new THREE.BoxGeometry(0.46 * k, 0.34 * k, 0.48 * k), 吊车黄漆材);
    转台体.position.set(0, 0.32 * k, -0.02 * k);
    转台体.castShadow = true;
    this.吊塔转台枢.add(转台体);

    this.绞盘轮 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.11 * k, 0.30 * k, 12), 深灰底盘材);
    this.绞盘轮.rotation.z = Math.PI / 2;
    this.绞盘轮.position.set(0, 0.48 * k, -0.14 * k);
    this.吊塔转台枢.add(this.绞盘轮);

    this.吊臂根枢 = new THREE.Group();
    this.吊臂根枢.position.set(0, 0.44 * k, 0.16 * k);
    this.吊塔转台枢.add(this.吊臂根枢);

    // 主吊臂（向前斜上伸出）
    const 主臂长 = 1.62 * 臂倍 * k;
    const 主臂 = new THREE.Mesh(new THREE.BoxGeometry(0.22 * k, 0.22 * k, 主臂长), 吊车黄漆材);
    主臂.position.set(0, 0, 主臂长 * 0.5);
    主臂.castShadow = true;
    this.吊臂根枢.add(主臂);

    // 伸缩副臂
    this.吊臂伸缩枢 = new THREE.Group();
    this.吊臂伸缩枢.position.set(0, 0, 主臂长);
    this.吊臂根枢.add(this.吊臂伸缩枢);

    const 副臂长 = 1.10 * 臂倍 * k;
    const 副臂 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * k, 0.16 * k, 副臂长), 警示条材);
    副臂.position.set(0, 0, 副臂长 * 0.45);
    副臂.castShadow = true;
    this.吊臂伸缩枢.add(副臂);

    const 臂头滑轮 = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * k, 0.12 * k, 0.10 * k, 14), 磁红材);
    臂头滑轮.rotation.z = Math.PI / 2;
    臂头滑轮.position.set(0, -0.04 * k, 副臂长 * 0.94);
    this.吊臂伸缩枢.add(臂头滑轮);

    // 吊绳摆枢（挂在吊臂最尖端，天然产生秋千钟摆与挥击甩动）
    this.吊绳摆枢 = new THREE.Group();
    this.吊绳摆枢.position.set(0, -0.06 * k, 副臂长 * 0.94);
    this.吊臂伸缩枢.add(this.吊绳摆枢);

    const 绳长 = 0.72 * k;
    this.吊绳网格 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 绳长, 8), 哑黑胶材);
    this.吊绳网格.position.set(0, -绳长 * 0.5, 0);
    this.吊绳摆枢.add(this.吊绳网格);

    const 挂环 = new THREE.Mesh(new THREE.TorusGeometry(0.07 * k, 0.022 * k, 8, 14), 亮银钢材);
    挂环.position.set(0, -绳长, 0);
    this.吊绳摆枢.add(挂环);

    // 6. 主角本体：矩形截面无倒角 U 型柱体大磁铁（弯弧马蹄轮廓 + 平直上下顶底与侧壁，绝无倒角；仅配豆豆眼/粗眉/粉腮，无嘴巴，两侧挂白手套小手）
    this.磁铁本体枢 = new THREE.Group();
    this.磁铁本体枢.position.set(0, -绳长 - 0.10 * k, 0);
    this.吊绳摆枢.add(this.磁铁本体枢);

    const 内半 = 0.19 * 磁倍 * k;
    const 外半 = 0.37 * 磁倍 * k;
    const 臂厚 = 外半 - 内半;
    const 身厚Y = 0.28 * 磁倍 * k;
    const 直臂长 = 0.36 * 磁倍 * k;
    const 银头长 = 0.14 * 磁倍 * k;
    const 中心半 = (内半 + 外半) * 0.5;

    const 磁铁体容器 = new THREE.Group();
    this.磁铁本体枢.add(磁铁体容器);

    const 造半U柱几何 = (是左红: boolean, 弧段数 = 24) => {
      const 截面 = new THREE.Shape();
      if (是左红) {
        截面.moveTo(0, 内半);
        截面.absarc(0, 0, 内半, Math.PI * 0.5, 0, true);
        截面.lineTo(内半, -直臂长);
        截面.lineTo(外半, -直臂长);
        截面.lineTo(外半, 0);
        截面.absarc(0, 0, 外半, 0, Math.PI * 0.5, false);
        截面.closePath();
      } else {
        截面.moveTo(0, 外半);
        截面.absarc(0, 0, 外半, Math.PI * 0.5, Math.PI, false);
        截面.lineTo(-外半, -直臂长);
        截面.lineTo(-内半, -直臂长);
        截面.lineTo(-内半, 0);
        截面.absarc(0, 0, 内半, Math.PI, Math.PI * 0.5, true);
        截面.closePath();
      }
      const 柱几 = new THREE.ExtrudeGeometry(截面, {
        depth: 身厚Y,
        bevelEnabled: false,
        curveSegments: 弧段数,
      });
      柱几.translate(0, 0, -身厚Y * 0.5);
      柱几.rotateX(Math.PI / 2);
      return 柱几;
    };

    const 红U柱 = new THREE.Mesh(造半U柱几何(true, 24), 磁红材);
    红U柱.castShadow = true;
    磁铁体容器.add(红U柱);

    const 蓝U柱 = new THREE.Mesh(造半U柱几何(false, 24), 磁蓝材);
    蓝U柱.castShadow = true;
    磁铁体容器.add(蓝U柱);

    // 后端两只矩形截面亮银钢套磁极头（无倒角）
    const 红银头 = new THREE.Mesh(new THREE.BoxGeometry(臂厚 * 1.005, 身厚Y * 1.005, 银头长), 磁极钢材);
    红银头.position.set(中心半, 0, -直臂长 - 银头长 * 0.5);
    磁铁体容器.add(红银头);

    const 蓝银头 = new THREE.Mesh(new THREE.BoxGeometry(臂厚 * 1.005, 身厚Y * 1.005, 银头长), 磁极钢材);
    蓝银头.position.set(-中心半, 0, -直臂长 - 银头长 * 0.5);
    磁铁体容器.add(蓝银头);

    // 内槽上方连接左右磁极壁并穿过挂环的亮银钢横梁
    const 挂耳横梁 = new THREE.Mesh(new THREE.BoxGeometry(内半 * 2.08, 0.05 * k, 0.06 * k), 亮银钢材);
    挂耳横梁.position.set(0, 0.095 * k, 0);
    磁铁体容器.add(挂耳横梁);

    // U形前弧面上的萌系表情（仅保留带高光豆豆眼、粗眉与粉腮，绝不画嘴巴）
    const 脸面组 = new THREE.Group();
    脸面组.position.set(0, 0.01 * 磁倍 * k, 外半);
    this.磁铁本体枢.add(脸面组);

    const 求弧深偏 = (x: number) => Math.sqrt(Math.max(0, 外半 * 外半 - x * x)) - 外半;

    const 造豆豆眼 = (sx: number) => {
      const ex = sx * 0.115 * 磁倍 * k;
      const 眼 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * 磁倍 * k, 12, 10), 豆豆眼材);
      眼.scale.set(1, 1.12, 0.45);
      眼.position.set(ex, 0.010 * 磁倍 * k, 求弧深偏(ex) + 0.008 * 磁倍 * k);
      眼.rotation.y = sx * 0.32;
      const 光 = new THREE.Mesh(new THREE.SphereGeometry(0.017 * 磁倍 * k, 8, 8), 眼高光材);
      光.position.set(0.016 * 磁倍 * k, 0.018 * 磁倍 * k, 0.040 * 磁倍 * k);
      眼.add(光);
      脸面组.add(眼);
      return 眼;
    };
    this.磁铁左眼 = 造豆豆眼(1);
    this.磁铁右眼 = 造豆豆眼(-1);

    const 造粗眉 = (sx: number) => {
      const mx = sx * 0.12 * 磁倍 * k;
      const 眉 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * 磁倍 * k, 0.032 * 磁倍 * k, 0.028 * 磁倍 * k), 粗眉材);
      眉.position.set(mx, 0.092 * 磁倍 * k, 求弧深偏(mx) + 0.012 * 磁倍 * k);
      眉.rotation.y = sx * 0.33;
      眉.rotation.z = sx * 0.16;
      脸面组.add(眉);
      return 眉;
    };
    this.磁铁左眉 = 造粗眉(1);
    this.磁铁右眉 = 造粗眉(-1);

    for (const sx of [-1, 1]) {
      const cx = sx * 0.18 * 磁倍 * k;
      const 腮 = new THREE.Mesh(new THREE.SphereGeometry(0.036 * 磁倍 * k, 10, 8), 粉腮材);
      腮.scale.set(1.25, 0.70, 0.25);
      腮.position.set(cx, -0.056 * 磁倍 * k, 求弧深偏(cx) + 0.004 * 磁倍 * k);
      腮.rotation.y = sx * 0.50;
      脸面组.add(腮);
    }

    // 磁铁左右两侧的短小卡通手臂与白手套小手（冲线时高高举过头顶欢呼）
    const 造卡通小手 = (sx: number) => {
      const 臂枢 = new THREE.Group();
      臂枢.position.set(sx * (外半 + 0.01 * 磁倍 * k), -0.02 * 磁倍 * k, -0.04 * 磁倍 * k);

      const 细胳膊 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026 * 磁倍 * k, 0.024 * 磁倍 * k, 0.19 * 磁倍 * k, 8),
        深灰底盘材
      );
      细胳膊.position.set(0, -0.095 * 磁倍 * k, 0);
      臂枢.add(细胳膊);

      const 手套口 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044 * 磁倍 * k, 0.036 * 磁倍 * k, 0.05 * 磁倍 * k, 10),
        白手套材
      );
      手套口.position.set(0, -0.195 * 磁倍 * k, 0);
      臂枢.add(手套口);

      const 小拳掌 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * 磁倍 * k, 10, 8), 白手套材);
      小拳掌.scale.set(1.0, 1.14, 0.88);
      小拳掌.position.set(0, -0.25 * 磁倍 * k, 0);
      臂枢.add(小拳掌);

      const 大拇指 = new THREE.Mesh(new THREE.SphereGeometry(0.024 * 磁倍 * k, 8, 6), 白手套材);
      大拇指.position.set(-sx * 0.042 * 磁倍 * k, -0.238 * 磁倍 * k, 0.026 * 磁倍 * k);
      臂枢.add(大拇指);

      this.磁铁本体枢.add(臂枢);
      return 臂枢;
    };
    this.磁铁左臂枢 = 造卡通小手(1);
    this.磁铁右臂枢 = 造卡通小手(-1);

    // 7. 磁铁两极与大铁块之间一闪一闪的青蓝磁力波纹圈
    this.磁力波纹组 = [];
    for (let i = 0; i < 4; i++) {
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0xfef08a,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const 环 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.018 * k, 6, 22), 材);
      环.position.set(0, -0.02 * k, -直臂长 - 银头长 - 0.04 * k - i * 0.12 * k);
      this.标记非导出特效(环);
      this.磁铁本体枢.add(环);
      this.磁力波纹组.push({ 网: 环, 材 });
    }

    this.模型组.add(this.车体总枢);

    // 8. 绑定四个橡胶玩具车轮的漂移触点
    this.漂移触点组 = [];
    const 触点配置: { 后缀: string; 挂父: THREE.Object3D; 坐标: [number, number, number]; 宽: number; 有火花: boolean }[] = [
      { 后缀: 'magnet-rl', 挂父: this.车架主组, 坐标: [轮距半, 0.015 * k, 后轴Z], 宽: 轮宽 * 0.92, 有火花: false },
      { 后缀: 'magnet-rr', 挂父: this.车架主组, 坐标: [-轮距半, 0.015 * k, 后轴Z], 宽: 轮宽 * 0.92, 有火花: false },
      { 后缀: 'magnet-fl', 挂父: this.前左轮转向枢, 坐标: [0, -轮半径 + 0.015 * k, 0], 宽: 轮宽 * 0.84, 有火花: false },
      { 后缀: 'magnet-fr', 挂父: this.前右轮转向枢, 坐标: [0, -轮半径 + 0.015 * k, 0], 宽: 轮宽 * 0.84, 有火花: false },
    ];
    for (const c of 触点配置) {
      const 挂点 = new THREE.Object3D();
      挂点.position.set(c.坐标[0], c.坐标[1], c.坐标[2]);
      c.挂父.add(挂点);
      this.漂移触点组.push({
        键后缀: c.后缀,
        挂点,
        贴地: true,
        宽: c.宽,
        轨色: [0.16, 0.18, 0.22],
        烟色: [0.68, 0.84, 0.96],
        烟起大: 0.48,
        烟终大: 1.9,
        烟频: 26,
        烟浓: 0.36,
        有火花: c.有火花,
        世界坐标: new THREE.Vector3(),
      });
    }

    // 9. 世界空间拖尾残影池（囊括吊车轮廓、吊臂与前面领跑的大磁铁）
    this.构建磁铁残影队列(k, 磁倍, 臂倍, 铁倍, 轮半径, 后轴Z);
  }

  private 构建磁铁残影队列(
    k: number,
    磁倍: number,
    臂倍: number,
    铁倍: number,
    轮半径: number,
    后轴Z: number
  ) {
    this.残影队列 = [];

    const 车身部分: THREE.BufferGeometry[] = [];
    const 车架几 = new THREE.BoxGeometry(0.96 * k, 0.28 * k, 1.88 * k);
    车架几.translate(0, 0.40 * k, -0.02 * k);
    车身部分.push(车架几);
    const 尾箱几 = new THREE.BoxGeometry(0.92 * k, 0.38 * k, 0.66 * k);
    尾箱几.translate(0, 0.74 * k, -0.58 * k);
    车身部分.push(尾箱几);
    const 顶棚几 = new THREE.BoxGeometry(0.78 * k, 0.12 * k, 0.60 * k);
    顶棚几.translate(0, 1.22 * k, 0.41 * k);
    车身部分.push(顶棚几);
    const 铁块几 = new THREE.BoxGeometry(0.72 * 铁倍 * k, 0.46 * 铁倍 * k, 0.32 * 铁倍 * k);
    铁块几.translate(0, 0.58 * k, 1.07 * k);
    车身部分.push(铁块几);
    const 车身轮廓几何 = 合并静态几何组(车身部分);

    const 吊臂长 = 2.65 * 臂倍 * k;
    const 吊臂轮廓几何 = new THREE.BoxGeometry(0.20 * k, 0.20 * k, 吊臂长);
    吊臂轮廓几何.translate(0, 0, 吊臂长 * 0.5);

    const 内半 = 0.19 * 磁倍 * k;
    const 外半 = 0.37 * 磁倍 * k;
    const 身厚Y = 0.28 * 磁倍 * k;
    const 直臂长 = 0.48 * 磁倍 * k;

    const 红形 = new THREE.Shape();
    红形.moveTo(0, 内半);
    红形.absarc(0, 0, 内半, Math.PI * 0.5, 0, true);
    红形.lineTo(内半, -直臂长);
    红形.lineTo(外半, -直臂长);
    红形.lineTo(外半, 0);
    红形.absarc(0, 0, 外半, 0, Math.PI * 0.5, false);
    红形.closePath();
    const 磁红几何 = new THREE.ExtrudeGeometry(红形, { depth: 身厚Y, bevelEnabled: false, curveSegments: 10 });
    磁红几何.translate(0, 0, -身厚Y * 0.5);
    磁红几何.rotateX(Math.PI / 2);

    const 蓝形 = new THREE.Shape();
    蓝形.moveTo(0, 外半);
    蓝形.absarc(0, 0, 外半, Math.PI * 0.5, Math.PI, false);
    蓝形.lineTo(-外半, -直臂长);
    蓝形.lineTo(-内半, -直臂长);
    蓝形.lineTo(-内半, 0);
    蓝形.absarc(0, 0, 内半, Math.PI, Math.PI * 0.5, true);
    蓝形.closePath();
    const 磁蓝几何 = new THREE.ExtrudeGeometry(蓝形, { depth: 身厚Y, bevelEnabled: false, curveSegments: 10 });
    磁蓝几何.translate(0, 0, -身厚Y * 0.5);
    磁蓝几何.rotateX(Math.PI / 2);

    for (let i = 0; i < 8; i++) {
      const 影组 = new THREE.Group();
      const 主材 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false });
      const 红材 = new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0, depthWrite: false });
      const 蓝材 = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0, depthWrite: false });

      const 影车框组 = new THREE.Group();
      影车框组.position.set(0, 轮半径, 后轴Z);
      const 影偏 = new THREE.Group();
      影偏.position.set(0, -轮半径, -后轴Z);
      影偏.add(new THREE.Mesh(车身轮廓几何, 主材));
      影车框组.add(影偏);
      影组.add(影车框组);

      const 影吊臂组 = new THREE.Group();
      影吊臂组.position.set(0, 1.38 * k, -0.40 * k);
      影吊臂组.add(new THREE.Mesh(吊臂轮廓几何, 主材));
      影偏.add(影吊臂组);

      const 影磁铁组 = new THREE.Group();
      影磁铁组.add(new THREE.Mesh(磁红几何, 红材));
      影磁铁组.add(new THREE.Mesh(磁蓝几何, 蓝材));
      影组.add(影磁铁组);

      影组.visible = false;
      this.标记非导出特效(影组);
      this.模型组.add(影组);
      this.残影队列.push({
        mesh: 影组,
        影车框组,
        影吊臂组,
        影磁铁组,
        主材,
        红材,
        蓝材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        车体缩放: new THREE.Vector3(1, 1, 1),
        后移方向: new THREE.Vector3(0, 0, -1),
        翘头角: 0,
        吊塔角: 0,
        吊臂角: 0,
        吊臂伸: 0,
        磁铁位置: new THREE.Vector3(),
        磁铁旋转: new THREE.Euler(),
        磁铁缩放: new THREE.Vector3(1, 1, 1),
        存活时间: 1,
        寿命: 0.24,
        初始透明度: 0.40,
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const 臂倍 = Number(this.参数.吊臂长度) || 1.0;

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
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是拐弯 = this.当前动作 === '左拐' || this.当前动作 === '右拐';
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);
    const 有氨气加速 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : (是大喷 || 是双喷);

    const 展示台跑 = !环境 && (加速中 || 是拐弯 || 是冲线);
    const 跑动速度 = 展示台跑 ? Math.max(26, 有效速度) : 有效速度;
    const 正在跑 = !是死亡 && !是吟唱 && (跑动速度 > 0.6 || 加速中 || 是飞天);
    const 是等候 =
      this.当前动作 === '待机' &&
      !正在跑 &&
      !加速中 &&
      !是起步 &&
      !是急刹 &&
      !是打晕 &&
      !是撞车 &&
      !是冲线 &&
      !是飞天 &&
      !是攻击 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;

    // 攻击四阶段：0..0.24 反拧蓄力 -> 0.24..0.74 吊臂抡出磁铁 -> 0.74..1.0 收回
    const 攻相01 = 是攻击 ? (环境 ? Math.min(1, this.动作计时 / 0.5) : (this.动作计时 % 0.72) / 0.72) : 0;
    let 攻蓄力 = 0;
    let 攻出击 = 0;
    if (是攻击) {
      if (攻相01 < 0.24) {
        攻蓄力 = Math.sin((攻相01 / 0.24) * Math.PI);
      } else if (攻相01 < 0.74) {
        攻出击 = Math.sin(((攻相01 - 0.24) / 0.50) * Math.PI);
      } else {
        攻出击 = Math.max(0, 1 - (攻相01 - 0.74) / 0.26) * 0.14;
      }
    }

    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是侧攻, 攻向, 攻相01, 0x38bdf8, 0xef4444, 2.35 * k, 1.15 * k, 0.08);

    // 四只橡胶玩具车轮滚动
    const 轮角速 = (跑动速度 / Math.max(0.18, 0.29 * k)) * (是大喷 ? 1.65 : 加速中 ? 1.35 : 是飞天 ? 0.55 : 1.0);
    if (!是急刹 && !是打晕 && !是死亡 && !是吟唱) {
      this.轮转角 += dt * (是起步 ? Math.sin(t * 30) * 1.8 : 轮角速);
    }
    this.前左轮旋.rotation.x = this.轮转角;
    this.前右轮旋.rotation.x = this.轮转角;
    this.后左轮旋.rotation.x = this.轮转角;
    this.后右轮旋.rotation.x = this.轮转角;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.72) : null;
    const 亡蓄 = 亡态 ? 亡态.蓄 * Math.min(1, this.动作计时 / 0.10) : 0;
    // 1. 本体核心：前面的方角大磁铁率先转向切弯
    let 目标磁铁偏角 = 侧偏 * 0.55 + Math.max(-0.28, Math.min(0.28, 惯性态.转向变化率 * 0.045));
    if (亡态) 目标磁铁偏角 = -0.22 * 亡蓄 + 0.56 * 亡态.终倒;
    else if (是吟唱) 目标磁铁偏角 = Math.sin(t * 2.2) * 0.10;
    else if (是等候) 目标磁铁偏角 = Math.sin(t * 0.9) * 0.08;
    else if (是打晕) 目标磁铁偏角 = Math.sin(t * 14) * 0.75;
    else if (是撞车) 目标磁铁偏角 = Math.cos(t * 20) * 0.85;
    else if (是冲线) 目标磁铁偏角 = Math.sin(t * 7.5) * 0.36;
    else if (是嘲讽) 目标磁铁偏角 = Math.sin(t * 5.0) * 0.34;
    else if (是跳舞) 目标磁铁偏角 = Math.sin(t * 8.4) * 0.42;
    else if (是侧攻) 目标磁铁偏角 = -攻向 * 0.52 * 攻蓄力 + 攻向 * 1.15 * 攻出击;
    if (重创.激活) 目标磁铁偏角 += -重创.推向 * 0.78 * 重创.包络;
    const 磁铁偏角 = this.磁铁先转弹簧.更新(Math.max(-1.3, Math.min(1.3, 目标磁铁偏角)), dt, 300, 是死亡 ? 32 : 18, 1.4);

    // 前轮跟着磁铁拉力打方向
    const 前轮转向 = (是等候 || 是死亡 || 是吟唱) ? 0 : Math.max(-0.55, Math.min(0.55, 磁铁偏角 * 0.68));
    this.前左轮转向枢.rotation.y = 前轮转向;
    this.前右轮转向枢.rotation.y = 前轮转向;
    this.空方向盘枢.rotation.z = 亡态
      ? 0.22 * 亡态.终倒
      : 是吟唱
        ? Math.sin(t * 2.5) * 0.24
        : 是冲线
          ? t * 14
          : 是打晕
            ? Math.sin(t * 18) * 1.8
            : 是等候
              ? Math.sin(t * 1.2) * 0.12
              : -前轮转向 * 2.4 + (是起步 ? Math.sin(t * 28) * 0.25 : 0);

    // 吊塔转台角
    let 目标吊塔角 = (是等候 || 是吟唱) ? 0 : 侧偏 * 0.36;
    if (亡态) 目标吊塔角 = -0.18 * 亡蓄 + 0.46 * 亡态.终倒;
    else if (是侧攻) 目标吊塔角 = -攻向 * 0.45 * 攻蓄力 + 攻向 * 1.32 * 攻出击;
    else if (是打晕) 目标吊塔角 = Math.sin(t * 11) * 0.48;
    else if (是跳舞) 目标吊塔角 = Math.sin(t * 8.4) * 0.34;
    else if (是嘲讽) 目标吊塔角 = Math.sin(t * 4.5) * 0.18;
    else if (是冲线) 目标吊塔角 = 0;
    if (重创.激活) 目标吊塔角 += -重创.推向 * 0.56 * 重创.包络;
    const 吊塔角 = this.吊塔弹簧.更新(目标吊塔角, dt, 240, 是死亡 ? 30 : 14.5, 1.45);
    if (是冲线) {
      this.冲线转角 += dt * 4.4;
    } else if (Math.abs(this.冲线转角) > 0.0001) {
      const 两派 = Math.PI * 2;
      let 余角 = this.冲线转角 % 两派;
      if (余角 > Math.PI) 余角 -= 两派;
      if (余角 < -Math.PI) 余角 += 两派;
      this.冲线转角 = 余角 * Math.exp(-9 * dt);
      if (Math.abs(this.冲线转角) < 0.001) this.冲线转角 = 0;
    }
    const 吊塔总角 = 吊塔角 + this.冲线转角;
    this.吊塔转台枢.rotation.y = 吊塔总角;

    // 2. 吊臂仰角与伸缩长度
    let 目标吊臂仰角 = 0.08 + Math.sin(t * 2.4) * 0.015;
    let 臂伸出 = 0;
    if (亡态) {
      const w = 1 - 亡态.倒;
      目标吊臂仰角 = -0.58 * w - 0.28 * 亡蓄 + 0.34 * 亡态.终倒 + 0.08 * 亡态.弹;
      臂伸出 = (-0.08 * w + 0.14 * 亡蓄 - 0.18 * 亡态.终倒) * 臂倍 * k;
    } else if (是吟唱) {
      目标吊臂仰角 = -0.48 + Math.sin(t * 2.8) * 0.04;
      臂伸出 = 0.16 * 臂倍 * k;
    } else if (是等候) {
      目标吊臂仰角 = -0.58 + Math.sin(t * 1.4) * 0.025;
      臂伸出 = -0.08 * 臂倍 * k;
    } else if (是急刹) {
      目标吊臂仰角 = -0.52;
      臂伸出 = -0.18 * 臂倍 * k;
    } else if (是飞天) {
      目标吊臂仰角 = -0.46 + Math.sin(t * 5.2) * 0.06;
      臂伸出 = 0.22 * 臂倍 * k;
    } else if (是普攻) {
      目标吊臂仰角 = -0.28 * 攻蓄力 + 0.14 * 攻出击;
      臂伸出 = (-0.25 * 攻蓄力 + 0.92 * 攻出击) * 臂倍 * k;
    } else if (是侧攻) {
      目标吊臂仰角 = -0.22 * 攻蓄力 + 0.04 * 攻出击;
      臂伸出 = 0.56 * 攻出击 * 臂倍 * k;
    } else if (是大喷 || 有氨气加速) {
      目标吊臂仰角 = 0.14 + Math.sin(t * 24) * 0.025;
      臂伸出 = 0.24 * 臂倍 * k;
    } else if (是双喷) {
      目标吊臂仰角 = 0.12;
      臂伸出 = 0.15 * 臂倍 * k;
    } else if (是小喷) {
      目标吊臂仰角 = 0.10;
      臂伸出 = 0.09 * 臂倍 * k;
    } else if (是冲线) {
      目标吊臂仰角 = -0.64 + Math.sin(t * 4.8) * 0.18;
      臂伸出 = (0.14 + Math.sin(t * 4.8 + 1.1) * 0.22) * 臂倍 * k;
    } else if (是跳舞) {
      目标吊臂仰角 = -0.32 + Math.sin(t * 16.8) * 0.10;
    } else if (是笑话) {
      目标吊臂仰角 = -0.28 + Math.abs(Math.sin(t * 14)) * 0.12;
    } else if (是嘲讽) {
      目标吊臂仰角 = -0.16;
      臂伸出 = 0.12 * 臂倍 * k;
    }
    if (重创.激活) 目标吊臂仰角 -= 0.34 * 重创.包络;
    const 吊臂仰角 = this.吊臂仰弹簧.更新(目标吊臂仰角, dt, 是死亡 ? 260 : 180, 是死亡 ? 30 : 14.5, 1.35);
    this.吊臂根枢.rotation.x = 吊臂仰角;
    this.吊臂伸缩枢.position.z = 1.62 * 臂倍 * k + 臂伸出;
    if (this.绞盘轮 && !是死亡) this.绞盘轮.rotation.x = 臂伸出 * 3.5 + (正在跑 ? t * 4.0 : 0);

    // 3. 吊绳前后/左右钟摆摆动
    let 目标绳前摆 = 加速中 ? 0.24 : 是急刹 ? -0.42 : 是飞天 ? -0.28 : -(跑动速度 / 65) * 0.12;
    let 目标绳侧摆 = -侧偏 * 0.22 + 惯性态.离心甩 * 0.18;
    if (亡态) {
      目标绳前摆 = -0.24 * 亡蓄 + 0.18 * 亡态.终倒;
      目标绳侧摆 = 0.055 * (1 - 亡态.倒) - 0.26 * 亡蓄 + 0.48 * 亡态.终倒;
    } else if (是吟唱) {
      目标绳前摆 = Math.sin(t * 2.8) * 0.04;
      目标绳侧摆 = Math.cos(t * 2.4) * 0.05;
    } else if (是等候) {
      目标绳前摆 = Math.sin(t * 1.5) * 0.045;
      目标绳侧摆 = Math.cos(t * 1.15) * 0.055;
    } else if (是冲线) {
      目标绳前摆 = 0.08 + Math.sin(t * 4.8) * 0.10;
      目标绳侧摆 = Math.cos(t * 4.4) * 0.18;
    } else if (是普攻) {
      目标绳前摆 = -0.35 * 攻蓄力 + 0.58 * 攻出击;
      目标绳侧摆 = 0;
    } else if (是侧攻) {
      目标绳侧摆 = -攻向 * 0.32 * 攻蓄力 + 攻向 * 0.58 * 攻出击;
    } else if (是跳舞) {
      目标绳侧摆 = Math.sin(t * 8.4) * 0.28;
    }
    if (是打晕) {
      目标绳前摆 = Math.sin(t * 14) * 0.38;
      目标绳侧摆 = Math.cos(t * 14) * 0.42;
    } else if (是撞车) {
      目标绳前摆 = -0.35 + Math.sin(t * 22) * 0.45;
      目标绳侧摆 = Math.cos(t * 20) * 0.48;
    }
    if (重创.激活) {
      目标绳前摆 -= 0.42 * 重创.包络;
      目标绳侧摆 += 重创.推向 * 0.46 * 重创.包络;
    }
    const 绳前摆 = this.吊绳前摆弹簧.更新(目标绳前摆, dt, 是死亡 ? 260 : 130, 是死亡 ? 30 : 8.2, 1.1);
    const 绳侧摆 = this.吊绳侧摆弹簧.更新(目标绳侧摆, dt, 是死亡 ? 260 : 130, 是死亡 ? 30 : 8.2, 1.1);
    this.吊绳摆枢.rotation.set(-吊臂仰角 + 绳前摆, 0, 绳侧摆);

    // 磁铁本体姿态与倾斜
    let 目标磁铁俯仰 = 0.08;
    let 磁铁歪头 = 侧偏 * 0.28;
    let 磁铁缩放 = 1.0;
    let 磁铁抖X = 0;
    let 磁铁抖Y = Math.sin(t * 3.2) * 0.03 * k;
    if (亡态) {
      const w = 1 - 亡态.倒;
      目标磁铁俯仰 = -1.18 * w + 0.24 * 亡蓄 - 1.25 * 亡态.终倒;
      磁铁歪头 = -0.18 * 亡蓄 + 0.45 * 亡态.终倒;
      磁铁抖Y = 0.06 * 亡态.弹 * k;
    } else if (是吟唱) {
      目标磁铁俯仰 = -0.58 + Math.sin(t * 2.8) * 0.06;
      磁铁歪头 = Math.sin(t * 2.4) * 0.08;
      磁铁抖Y = Math.sin(t * 3.0) * 0.05 * k;
    } else if (是等候) {
      目标磁铁俯仰 = -1.18 + Math.sin(t * 1.5 - 0.5) * 0.07;
      磁铁歪头 = Math.sin(t * 1.15) * 0.09;
      磁铁抖Y = Math.sin(t * 1.5) * 0.02 * k;
    } else if (是急刹) {
      目标磁铁俯仰 = -0.82;
      磁铁歪头 = 0.55;
    } else if (是嘲讽) {
      目标磁铁俯仰 = 0.16 + Math.sin(t * 10) * 0.06;
      磁铁歪头 = Math.sin(t * 5.0) * 0.24;
    } else if (是笑话) {
      目标磁铁俯仰 = -0.36 + Math.sin(t * 14) * 0.16;
      磁铁抖Y = Math.abs(Math.sin(t * 14)) * 0.12 * k;
    } else if (是跳舞) {
      目标磁铁俯仰 = -0.18 + Math.sin(t * 16.8) * 0.12;
      磁铁歪头 = Math.sin(t * 8.4) * 0.34;
      磁铁抖Y = Math.abs(Math.sin(t * 8.4)) * 0.10 * k;
    } else if (是大喷 || 有氨气加速) {
      目标磁铁俯仰 = 0.20 + Math.sin(t * 28) * 0.04;
      磁铁抖X = Math.sin(t * 54) * 0.035 * k;
      磁铁缩放 = 1.08 + Math.sin(t * 24) * 0.04;
    } else if (加速中) {
      目标磁铁俯仰 = 0.16;
      磁铁抖X = Math.sin(t * 40) * 0.025 * k;
      磁铁缩放 = 1.04;
    } else if (是飞天) {
      目标磁铁俯仰 = -0.25 + Math.sin(t * 5.2) * 0.08;
      磁铁歪头 = Math.sin(t * 3.8) * 0.14;
    } else if (是冲线) {
      目标磁铁俯仰 = -0.22 + Math.sin(t * 9.6) * 0.14;
      磁铁歪头 = Math.sin(t * 9.6) * 0.24;
      磁铁抖Y = Math.abs(Math.sin(t * 9.6)) * 0.14 * k;
    } else if (是普攻) {
      目标磁铁俯仰 = -0.22 * 攻蓄力 + 0.32 * 攻出击;
      磁铁缩放 = 1.0 + 攻出击 * 0.34;
    } else if (是侧攻) {
      磁铁缩放 = 1.0 + 攻出击 * 0.36;
      磁铁歪头 = 攻向 * 0.42 * 攻出击;
    } else if (是打晕) {
      目标磁铁俯仰 = Math.sin(t * 16) * 0.45;
      磁铁歪头 = Math.cos(t * 13) * 0.65;
    }
    const 磁铁俯仰 = this.磁铁俯仰弹簧.更新(目标磁铁俯仰, dt, 是死亡 ? 260 : 165, 是死亡 ? 30 : 13.0, 1.65);
    this.磁铁本体枢.position.set(磁铁抖X, -0.82 * k + 磁铁抖Y, 0);
    this.磁铁本体枢.rotation.set(磁铁俯仰, 是冲线 ? 磁铁偏角 : 磁铁偏角 - 吊塔角 * 0.45, 磁铁歪头);
    this.磁铁本体枢.scale.setScalar(磁铁缩放);

    // 白手套小手姿态
    let 左臂Z = 0.24;
    let 右臂Z = -0.24;
    let 左臂X = 0;
    let 右臂X = 0;
    if (亡态) {
      const w = 1 - 亡态.倒;
      左臂Z = 0.15 * w + 0.08 * 亡态.终倒;
      右臂Z = -0.15 * w - 0.08 * 亡态.终倒;
      左臂X = 0.10 * w + 0.35 * 亡态.终倒;
      右臂X = 0.10 * w + 0.35 * 亡态.终倒;
    } else if (是吟唱) {
      左臂Z = 2.66 + Math.sin(t * 3.4) * 0.16;
      右臂Z = -2.66 - Math.sin(t * 3.4) * 0.16;
      左臂X = -0.26;
      右臂X = -0.26;
    } else if (是冲线) {
      左臂Z = 2.74 + Math.sin(t * 14) * 0.34;
      右臂Z = -2.74 - Math.sin(t * 14 + 0.45) * 0.34;
      左臂X = -0.28 + Math.cos(t * 14) * 0.24;
      右臂X = -0.28 + Math.cos(t * 14 + 0.45) * 0.24;
    } else if (是等候) {
      左臂Z = 0.15 + Math.sin(t * 1.5) * 0.04;
      右臂Z = -0.15 - Math.sin(t * 1.5) * 0.04;
      左臂X = 0.10;
      右臂X = 0.10;
    } else if (是嘲讽) {
      左臂Z = 0.35;
      右臂Z = -1.65 + Math.sin(t * 10) * 0.38;
      右臂X = -0.85;
    } else if (是笑话) {
      左臂Z = 0.72 + Math.sin(t * 14) * 0.45;
      右臂Z = -0.72 - Math.sin(t * 14) * 0.45;
      左臂X = -0.65;
      右臂X = -0.65;
    } else if (是跳舞) {
      const 舞波 = Math.sin(t * 8.4);
      左臂Z = 1.68 + 舞波 * 0.75;
      右臂Z = -1.68 + 舞波 * 0.75;
      左臂X = -0.35 + Math.cos(t * 8.4) * 0.35;
      右臂X = -0.35 - Math.cos(t * 8.4) * 0.35;
    } else if (是飞天) {
      左臂Z = 1.38 + Math.sin(t * 10) * 0.22;
      右臂Z = -1.38 - Math.sin(t * 10) * 0.22;
    } else if (是打晕 || 是撞车) {
      左臂Z = 1.45 + Math.sin(t * 18) * 0.55;
      右臂Z = -1.45 - Math.cos(t * 18) * 0.55;
      左臂X = Math.sin(t * 15) * 0.5;
      右臂X = Math.cos(t * 15) * 0.5;
    } else if (是普攻) {
      左臂Z = 0.42;
      右臂Z = -0.42;
      左臂X = 0.45 * 攻蓄力 - 1.38 * 攻出击;
      右臂X = 0.45 * 攻蓄力 - 1.38 * 攻出击;
    } else if (是侧攻) {
      左臂Z = 0.45 + 攻出击 * 0.9;
      右臂Z = -0.45 - 攻出击 * 0.9;
    } else if (加速中) {
      左臂Z = 0.40 + Math.sin(t * 24) * 0.10;
      右臂Z = -0.40 - Math.sin(t * 24) * 0.10;
      左臂X = -0.45;
      右臂X = -0.45;
    }
    const 臂平滑 = 1 - Math.exp(-16 * dt);
    this.磁铁左臂枢.rotation.z += (左臂Z - this.磁铁左臂枢.rotation.z) * 臂平滑;
    this.磁铁右臂枢.rotation.z += (右臂Z - this.磁铁右臂枢.rotation.z) * 臂平滑;
    this.磁铁左臂枢.rotation.x += (左臂X - this.磁铁左臂枢.rotation.x) * 臂平滑;
    this.磁铁右臂枢.rotation.x += (右臂X - this.磁铁右臂枢.rotation.x) * 臂平滑;

    // 豆豆眼眨眼 & 粗眉神态变化
    const 眨期 = t % 3.6;
    const 眨眼缩 = (眨期 > 3.42 && !是打晕 && !加速中 && !是死亡) ? Math.max(0.12, 1 - Math.sin(((眨期 - 3.42) / 0.18) * Math.PI) * 0.88) : 1.0;
    if (this.磁铁左眼 && this.磁铁右眼) {
      const 眼宽 = 是打晕 ? 1.2 : 1.0;
      const 眼高 = 是死亡 ? 0.14 : 1.12 * 眨眼缩 * (是冲线 || 是笑话 ? 0.65 : 是打晕 ? 1.25 : 1.0);
      this.磁铁左眼.scale.set(眼宽, 眼高, 0.45);
      this.磁铁右眼.scale.set(眼宽, 眼高, 0.45);
    }
    if (this.磁铁左眉 && this.磁铁右眉) {
      const 怒眉角 = 是死亡
        ? 0.04 * (1 - (亡态?.倒 ?? 1)) - 0.28 * (亡态?.倒 ?? 1)
        : 是吟唱
          ? 0.24
          : (加速中 || 是嘲讽 || 是攻击)
            ? 0.34
            : 是打晕
              ? -0.35
              : (是冲线 || 是笑话)
                ? -0.22
                : 是等候
                  ? 0.04
                  : 0.12;
      const 眉抬 = (是冲线 || 是笑话 || 是吟唱) ? 0.03 * k : 是打晕 ? Math.sin(t * 14) * 0.02 * k : 0;
      const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
      this.磁铁左眉.rotation.z = 怒眉角;
      this.磁铁右眉.rotation.z = -怒眉角;
      this.磁铁左眉.position.y = 0.092 * 磁倍 * k + 眉抬;
      this.磁铁右眉.position.y = 0.092 * 磁倍 * k - 眉抬 * (是打晕 ? 1 : -1);
    }

    // 磁力波纹圈动画
    const 磁力强 = (是急刹 || 是等候 || 是死亡) ? 0 : (是大喷 || 有氨气加速) ? 1.0 : 加速中 || 是吟唱 ? 0.88 : 是飞天 ? 0.90 : 正在跑 ? 0.62 : 0.36;
    const 波速 = (是大喷 || 有氨气加速) ? 9.5 : 加速中 ? 6.5 : 是吟唱 ? 4.4 : 3.2;
    const 磁倍 = Number(this.参数.磁铁大小) || 1.05;
    for (let i = 0; i < this.磁力波纹组.length; i++) {
      const { 网, 材 } = this.磁力波纹组[i];
      const u = (t * 波速 + i * 0.25) % 1;
      网.position.z = -0.50 * 磁倍 * k - (1 - u) * 0.42 * k;
      const sc = 0.65 + u * 0.65;
      网.scale.set(sc, sc * 0.72, 1);
      材.color.setHex((是大喷 || 有氨气加速) && i % 2 === 1 ? 0xfacc15 : 0x38bdf8);
      材.opacity = 磁力强 <= 0 ? 0 : Math.sin(u * Math.PI) * 磁力强 * 0.88;
      网.visible = 材.opacity > 0.03;
    }
    if (this.铁块磁热材) {
      this.铁块磁热材.emissive.setHex((是大喷 || 有氨气加速) ? 0xf97316 : 0x38bdf8);
      this.铁块磁热材.emissiveIntensity = (是等候 || 是死亡) ? 0 : (是大喷 || 有氨气加速) ? 1.45 : (加速中 || 是吟唱) ? 0.95 : 是急刹 ? 0.02 : 0.28;
      this.铁块磁热材.opacity = (是等候 || 是死亡) ? 0 : 是急刹 ? 0.06 : ((加速中 || 是吟唱) ? 0.68 : 0.28);
    }

    // 4. 车身惯性侧倾、前轮轻抬翘头与贴地高度采样
    let 目标车身歪 = 侧偏 * 0.24 + 惯性态.离心甩 * 0.065;
    if (亡态) 目标车身歪 = -0.16 * 亡蓄 + 1.28 * 亡态.终倒 + 0.08 * 亡态.弹;
    else if (是吟唱) 目标车身歪 = Math.sin(t * 2.8) * 0.05;
    else if (是撞车) 目标车身歪 = Math.cos(t * 20) * 0.28;
    else if (是跳舞) 目标车身歪 = Math.sin(t * 8.4) * 0.14;
    else if (是侧攻) 目标车身歪 += -攻向 * 0.14 * 攻蓄力 + 攻向 * 0.26 * 攻出击;
    if (重创.激活) 目标车身歪 += -重创.推向 * 0.38 * 重创.包络 + 重创.震波 * 0.14;
    const 车身歪限 = 是死亡 ? 1.40 : 0.52;
    const 车身歪角 = this.车身歪弹簧.更新(Math.max(-车身歪限, Math.min(车身歪限, 目标车身歪)), dt, 是死亡 ? 220 : 115, 是死亡 ? 28 : 13.0, 车身歪限);

    let 目标翘头 = 0;
    if (亡态) 目标翘头 = 0.12 * 亡蓄 - 0.06 * 亡态.终倒;
    else if (是吟唱) 目标翘头 = 0.08 + Math.sin(t * 2.8) * 0.04;
    else if (是飞天) 目标翘头 = 0.18 + Math.sin(t * 5.2) * 0.06;
    else if (是复位) 目标翘头 = 复相 < 0.45 ? 0.22 : Math.sin(((复相 - 0.45) / 0.55) * Math.PI * 2) * 0.26 * (1 - 复相);
    else if (是大喷 || (有氨气加速 && 加速中)) 目标翘头 = 0.34 + Math.sin(t * 20) * 0.045;
    else if (是双喷) 目标翘头 = 0.24 + Math.sin(t * 16) * 0.035;
    else if (是小喷) 目标翘头 = 0.16;
    else if (是急刹) 目标翘头 = -0.14;
    else if (是撞车) 目标翘头 = Math.sin(t * 20) * 0.22;
    else if (是冲线) 目标翘头 = 0.38 + Math.abs(Math.sin(t * 10)) * 0.14;
    else if (是普攻) 目标翘头 = -0.08 * 攻蓄力 + 0.18 * 攻出击;
    else if (是跳舞) 目标翘头 = Math.abs(Math.sin(t * 8.4)) * 0.10;
    else if (是笑话) 目标翘头 = Math.abs(Math.sin(t * 14)) * 0.08;
    else if (是嘲讽) 目标翘头 = 0.06 + Math.sin(t * 16) * 0.03;
    if (重创.激活) 目标翘头 += 0.28 * 重创.包络;

    const 后地高 = 是否腾空 ? 0 : 获取局部地面高度(0, -0.66 * k, 环境);
    const 前地高 = 是否腾空 ? 0 : 获取局部地面高度(0, 0.60 * k, 环境);
    if (!是否腾空 && !是死亡 && 目标翘头 < 0.05) {
      const 坡高差 = 前地高 - 后地高;
      const 最小抬 = Math.atan2(Math.max(0, 坡高差 + 0.01), 1.26 * k);
      目标翘头 = Math.max(目标翘头, Math.min(0.45, 最小抬));
    }
    const 翘头角 = this.翘头弹簧.更新(目标翘头, dt, 195, 13.5, 0.9);
    this.翘头枢组.rotation.x = -翘头角;

    let 车高Y = 后地高;
    let 复横X = 0;
    let 复转Y = 0;
    if (亡态) {
      车高Y += Math.sin(Math.min(Math.PI * 0.5, Math.abs(车身歪角))) * 0.36 * k + 0.05 * 亡态.弹 * k;
    } else if (是吟唱) {
      车高Y += (0.24 + Math.sin(t * 3.0) * 0.05) * k;
    } else if (是飞天) {
      车高Y += (Math.max(0.72, 环境?.飞行高度 ?? 0.95) + Math.sin(t * 5.2) * 0.12) * k;
    } else if (是复位) {
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          复横X = -1.75 * k * (1 - e);
          车高Y += Math.sin(p * Math.PI) * 1.72 * k;
        }
        复转Y = (1 - p) * Math.PI * 2;
      } else {
        const e = (复相 - 0.68) / 0.32;
        车高Y += Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * 0.32 * k;
      }
    } else if (是撞车) {
      车高Y += Math.abs(Math.sin(t * 17)) * 0.34 * k;
    } else if (是冲线) {
      车高Y += Math.abs(Math.sin(t * 10)) * 0.22 * k;
    } else if (是跳舞) {
      车高Y += Math.abs(Math.sin(t * 8.4)) * 0.07 * k;
    } else if (是笑话) {
      车高Y += Math.abs(Math.sin(t * 14)) * 0.05 * k;
    } else if (是嘲讽) {
      车高Y += Math.abs(Math.sin(t * 18)) * 0.024 * k;
    } else if (是侧攻) {
      车高Y += 攻出击 * 0.10 * k;
    }
    if (重创.激活) 车高Y += 重创.扁压 * 0.22 * k;

    const 攻横X = 是侧攻 ? (-攻向 * 0.16 * 攻蓄力 + 攻向 * 0.42 * 攻出击) * k : 0;
    const 创横X = 重创.激活 ? 重创.推向 * 0.24 * 重创.包络 * k : 0;
    const 创转Y = 重创.激活 ? 重创.推向 * 0.36 * 重创.包络 : 0;
    const 普攻冲Z = 是普攻 ? (-0.12 * 攻蓄力 + 0.42 * 攻出击) * k : 0;
    const 冲Z = ((是大喷 || 有氨气加速) ? (0.28 + Math.sin(t * 20) * 0.04) * k : 是双喷 ? 0.16 * k : 是小喷 ? 0.09 * k : 0) + 普攻冲Z;

    this.车体总枢.position.set(复横X + 攻横X + 创横X, 车高Y, 冲Z);
    this.车体总枢.rotation.set(
      0,
      复转Y + 创转Y + (是侧攻 ? -攻向 * 0.16 * 攻蓄力 + 攻向 * 0.28 * 攻出击 : 0),
      车身歪角
    );
    if (重创.激活) {
      this.车体总枢.scale.set(1 + 重创.扁压 * 0.22, 1 - 重创.扁压 * 0.22, 1 + 重创.扁压 * 0.12);
    } else if (加速中) {
      const 拉Z = 是大喷 ? 1.09 : 是双喷 ? 1.05 : 1.02;
      const 挤X = 是大喷 ? 0.96 : 0.98;
      this.车体总枢.scale.set(挤X, 1.0, 拉Z);
    } else {
      this.车体总枢.scale.set(1, 1, 1);
    }

    // 更新四只小车轮漂移贴地标志
    if (this.漂移触点组.length >= 4) {
      const 后地 = !是否腾空 && !是复位 && !是死亡 && !是吟唱;
      const 前地 = !是否腾空 && !是复位 && !是死亡 && !是吟唱 && 翘头角 < 0.14;
      this.漂移触点组[0].贴地 = 后地;
      this.漂移触点组[1].贴地 = 后地;
      this.漂移触点组[2].贴地 = 前地;
      this.漂移触点组[3].贴地 = 前地;
    }

    // 5. 世界空间蓝金/红蓝磁力残影更新
    this.模型组.updateWorldMatrix(true, false);
    this.车体总枢.updateWorldMatrix(true, false);
    this.磁铁本体枢.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_磁铁模型四元数);
    _磁铁逆四元数.copy(_磁铁模型四元数).invert();
    _磁铁向量2.set(0, 0, -1).applyQuaternion(_磁铁模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速 = !环境 || 有效速度 < 8 ? 10.5 : 3.6;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速 * dt);

        _磁铁向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_磁铁向量);
        g.mesh.position.copy(_磁铁向量);
        g.mesh.quaternion.copy(_磁铁逆四元数).multiply(g.世界四元数);
        g.mesh.scale.copy(g.车体缩放);
        g.影车框组.rotation.x = -g.翘头角;
        g.影吊臂组.rotation.set(g.吊臂角, g.吊塔角, 0);
        g.影磁铁组.position.copy(g.磁铁位置);
        g.影磁铁组.rotation.copy(g.磁铁旋转);
        g.影磁铁组.scale.copy(g.磁铁缩放);
        g.mesh.visible = true;
        const 显透 = 渐隐 * g.初始透明度;
        g.主材.opacity = 显透 * 0.72;
        g.红材.opacity = 显透 * 1.15;
        g.蓝材.opacity = 显透 * 1.15;
      } else {
        g.mesh.visible = false;
      }
    }

    const 触发残影 = (有氨气加速 || 加速中 || 是飞天) && !是急刹 && !是打晕 && !是撞车 && !是死亡 && !是吟唱;
    const 采样间隔 = (是大喷 || 是双喷) ? 0.025 : 0.036;
    if (触发残影) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        this.车体总枢.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_磁铁向量2, 0.20);
        this.车体总枢.getWorldQuaternion(可用.世界四元数);
        可用.车体缩放.copy(this.车体总枢.scale);
        可用.后移方向.copy(_磁铁向量2);
        可用.翘头角 = 翘头角;
        可用.吊塔角 = 吊塔总角;
        可用.吊臂角 = 吊臂仰角;
        可用.吊臂伸 = 臂伸出;

        // 抓取磁铁本体相对车体总枢的局部坐标，同步拖出前方大磁铁残影
        this.磁铁本体枢.getWorldPosition(_磁铁向量);
        this.车体总枢.worldToLocal(_磁铁向量);
        可用.磁铁位置.copy(_磁铁向量);
        可用.磁铁旋转.set(磁铁俯仰, 吊塔总角 + this.磁铁本体枢.rotation.y, 磁铁歪头);
        可用.磁铁缩放.copy(this.磁铁本体枢.scale);

        this.残影闪烁步++;
        可用.主材.color.setHex(是大喷 ? 0xfacc15 : 0x38bdf8);
        可用.红材.color.setHex(0xf87171);
        可用.蓝材.color.setHex(0x60a5fa);
        可用.初始透明度 = 是大喷 ? 0.46 : 0.36;
        可用.存活时间 = 0;
        可用.寿命 = 0.24;
      }
    }
  }
}

// ------------------------------------------
// 13. 雪松老师模型（塞在红陶花盆里的肌肉雪松老树：戴小圆框老师眼镜、顶塔状多层松针树冠与雪松果、肌肉树枝臂握长柄大铁锤撑跳飙车，冲线弹跳不瞎转头）
