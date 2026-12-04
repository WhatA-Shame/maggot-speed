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
  _临时矩阵A,
  计算三段侧踹阶段,
  计算三段侧踹髋四元数,
  获取局部地面高度,
  角色惯性器,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存木娃娃木纹: THREE.CanvasTexture | null = null;
function 获取木娃娃木纹(): THREE.CanvasTexture {
  if (缓存木娃娃木纹) return 缓存木娃娃木纹;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#ffefd8');
  grad.addColorStop(0.55, '#f2cfa0');
  grad.addColorStop(1.0, '#deb076');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 温润抛光圆木年轮细纹
  ctx.fillStyle = 'rgba(176, 114, 54, 0.16)';
  for (let y = 0; y < 512; y += 6) {
    if (Math.sin(y * 0.085) > 0.08) {
      ctx.fillRect(0, y, 512, 2.2);
    }
  }
  ctx.strokeStyle = 'rgba(154, 92, 42, 0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(90 + (i * 137) % 340, 80 + (i * 173) % 360, 28, 12, 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }

  缓存木娃娃木纹 = new THREE.CanvasTexture(canvas);
  缓存木娃娃木纹.wrapS = THREE.RepeatWrapping;
  缓存木娃娃木纹.wrapT = THREE.RepeatWrapping;
  缓存木娃娃木纹.colorSpace = THREE.SRGBColorSpace;
  return 缓存木娃娃木纹;
}

let 缓存肚兜工牌纹理: THREE.CanvasTexture | null = null;
function 获取肚兜工牌纹理(): THREE.CanvasTexture {
  if (缓存肚兜工牌纹理) return 缓存肚兜工牌纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(16, 16, 224, 224);
  ctx.setLineDash([]);

  // 小胸牌圆徽
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(128, 128, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 74px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('木', 128, 132);

  缓存肚兜工牌纹理 = new THREE.CanvasTexture(canvas);
  缓存肚兜工牌纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存肚兜工牌纹理;
}

export class 木娃娃模型 extends 基类模型 {
  private 躯干: THREE.Group = new THREE.Group();
  private 上身枢: THREE.Group = new THREE.Group();
  private 头部: THREE.Group = new THREE.Group();
  private 弹簧天线枢: THREE.Group = new THREE.Group();

  // 胸口齿轮与背后发条
  private 发条枢: THREE.Group = new THREE.Group();
  private 胸主齿轮: THREE.Group = new THREE.Group();
  private 胸副齿轮: THREE.Group = new THREE.Group();
  private 左眼枢: THREE.Group = new THREE.Group();
  private 右眼枢: THREE.Group = new THREE.Group();

  // 短圆木手与木腿木鞋
  private 肩左: THREE.Group = new THREE.Group();
  private 肩右: THREE.Group = new THREE.Group();
  private 肘左: THREE.Group = new THREE.Group();
  private 肘右: THREE.Group = new THREE.Group();

  private 腿左: THREE.Group = new THREE.Group();
  private 腿右: THREE.Group = new THREE.Group();
  private 小腿左: THREE.Group = new THREE.Group();
  private 小腿右: THREE.Group = new THREE.Group();
  private 鞋左: THREE.Group = new THREE.Group();
  private 鞋右: THREE.Group = new THREE.Group();

  private 步态相位 = 0;
  private 步频平滑 = 5.6;
  private 发条转角 = 0;
  private 平滑支撑Y = 0;
  private 失控转角 = 0;
  private 庆祝跳相 = 0;
  private 眨眼倒计时 = 1.8;
  private 眨眼余时 = 0;
  private 上一动作 = '';
  private 上一躯干Y = 0;
  private 天线角X = 0;
  private 天线速X = 0;
  private 天线角Z = 0;
  private 天线速Z = 0;
  private 姿态态 = {
    已初始化: false,
    躯干X: 0,
    躯干Y: 0,
    躯干Z: 0,
    躯干旋X: 0,
    躯干旋Y: 0,
    躯干旋Z: 0,
    躯干缩X: 1,
    躯干缩Y: 1,
    躯干缩Z: 1,
    上身旋X: 0,
    上身旋Y: 0,
    上身旋Z: 0,
    头旋X: 0,
    头旋Y: 0,
    头旋Z: 0,
    肩左X: 0,
    肩左Y: 0.08,
    肩左Z: -0.14,
    肩右X: 0,
    肩右Y: -0.08,
    肩右Z: 0.14,
    肘左X: -0.26,
    肘右X: -0.26,
    腿左X: -0.05,
    腿左Z: -0.04,
    膝左X: 0.10,
    鞋左X: -0.05,
    鞋左Z: 0.04,
    腿右X: -0.05,
    腿右Z: 0.04,
    膝右X: 0.10,
    鞋右X: -0.05,
    鞋右Z: -0.04,
  };

  private 全身残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    躯干: THREE.Group;
    上身枢: THREE.Group;
    头部: THREE.Group;
    发条枢: THREE.Group;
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
  private 全身残影计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super(
      'wooddoll',
      '木娃娃',
      '只有娃娃组装员一半高的小巧木头机械娃娃，背后插着一直转的黄铜发条，胸口齿轮咔哒直响，迈着小木鞋哒哒狂奔'
    );
    this.参数 = { 体格大小: 1.0, 奔跑幅度: 1.15, 腿长倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.7, 最大值: 1.4, 步长: 0.05, 默认值: 1.0 },
      { 键: '奔跑幅度', 名称: '步幅跨度', 类型: '数字', 最小值: 0.6, 最大值: 1.7, 步长: 0.1, 默认值: 1.15 },
      { 键: '腿长倍率', 名称: '腿长比例', 类型: '数字', 最小值: 0.8, 最大值: 1.35, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    const k = Number(this.参数.体格大小) || 1.0;
    const 腿比 = Number(this.参数.腿长倍率) || 1.0;
    return (1.22 + 0.43 * 腿比) * k;
  }

  构建() {
    this.姿态态.已初始化 = false;
    this.天线角X = 0;
    this.天线速X = 0;
    this.天线角Z = 0;
    this.天线速Z = 0;
    this.上一躯干Y = 0;
    this.步频平滑 = 5.6;

    const k = Number(this.参数.体格大小) || 1.0;
    const 腿比 = Number(this.参数.腿长倍率) || 1.0;

    this.躯干 = new THREE.Group();
    this.躯干.name = '木娃娃躯干';
    this.模型组.add(this.躯干);

    const 浅木材 = new THREE.MeshStandardMaterial({
      map: 获取木娃娃木纹(),
      roughness: 0.44,
      metalness: 0.04,
    });
    const 核桃木材 = 粗糙着色(0x7c4a24);
    const 深褐木槽 = 粗糙着色(0x3f2311);
    const 黄铜材 = 金属着色(0xd4af37);
    const 肚兜蓝材 = new THREE.MeshStandardMaterial({
      map: 获取肚兜工牌纹理(),
      roughness: 0.68,
      metalness: 0.05,
    });
    const 亮红材 = 光滑着色(0xef4444);
    const 黑扣材 = 光滑着色(0x16181d);
    const 高光白材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 暖铜芯灯 = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const 大腿长 = 0.22 * k * 腿比;
    const 小腿长 = 0.21 * k * 腿比;
    const 胯高 = 大腿长 + 小腿长;

    // ====================================================
    // 一、圆润骨盆 + 小短身子 + 胸前蓝工装肚兜 + 露出齿轮 + 背后大发条
    // ====================================================
    const 骨盆 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.19 * k, 0.14 * k, 14), 核桃木材);
    骨盆.position.y = 胯高;
    骨盆.castShadow = true;
    this.躯干.add(骨盆);

    this.上身枢 = new THREE.Group();
    this.上身枢.name = '木娃娃上身';
    this.上身枢.position.set(0, 胯高 + 0.06 * k, 0);
    this.躯干.add(this.上身枢);

    const 腰铜圈 = new THREE.Mesh(new THREE.TorusGeometry(0.175 * k, 0.026 * k, 8, 16), 黄铜材);
    腰铜圈.rotation.x = Math.PI / 2;
    腰铜圈.position.y = 0.02 * k;
    this.上身枢.add(腰铜圈);

    // 主木偶胸腹
    const 胸腹 = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * k, 0.22 * k, 0.42 * k, 16), 浅木材);
    胸腹.position.y = 0.22 * k;
    胸腹.castShadow = true;
    this.上身枢.add(胸腹);

    // 正面工装小肚兜布片
    const 肚兜片 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.26 * k, 0.06 * k), 肚兜蓝材);
    肚兜片.position.set(0, 0.17 * k, 0.185 * k);
    肚兜片.rotation.x = -0.08;
    肚兜片.castShadow = true;
    this.上身枢.add(肚兜片);

    // 胸口机械视窗（框 + 双啮合转动黄铜齿轮）
    const 齿轮窗框 = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * k, 0.115 * k, 0.026 * k, 16), 核桃木材);
    齿轮窗框.rotation.x = Math.PI / 2;
    齿轮窗框.position.set(0, 0.22 * k, 0.215 * k);
    const 齿轮底黑 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * k, 0.095 * k, 0.028 * k, 16), 深褐木槽);
    齿轮底黑.rotation.x = Math.PI / 2;
    齿轮底黑.position.set(0, 0.22 * k, 0.216 * k);
    this.上身枢.add(齿轮窗框, 齿轮底黑);

    const 建齿轮 = (半径: number, 齿数: number, 芯亮: boolean) => {
      const 轮 = new THREE.Group();
      const 盘 = new THREE.Mesh(new THREE.CylinderGeometry(半径, 半径, 0.018 * k, 12), 黄铜材);
      盘.rotation.x = Math.PI / 2;
      轮.add(盘);
      for (let i = 0; i < 齿数; i++) {
        const 齿 = new THREE.Mesh(new THREE.BoxGeometry(0.020 * k, 半径 * 2.55, 0.016 * k), 黄铜材);
        齿.rotation.z = (i * Math.PI) / 齿数;
        轮.add(齿);
      }
      const 轴钉 = new THREE.Mesh(
        new THREE.SphereGeometry(半径 * 0.36, 8, 8),
        芯亮 ? 暖铜芯灯 : 亮红材
      );
      轴钉.position.z = 0.012 * k;
      轮.add(轴钉);
      return 轮;
    };

    this.胸主齿轮 = 建齿轮(0.048 * k, 4, false);
    this.胸主齿轮.position.set(-0.024 * k, 0.205 * k, 0.232 * k);
    this.胸副齿轮 = 建齿轮(0.032 * k, 3, true);
    this.胸副齿轮.position.set(0.046 * k, 0.248 * k, 0.232 * k);
    this.上身枢.add(this.胸主齿轮, this.胸副齿轮);

    // 脖领小红蝴蝶结
    const 领结枢 = new THREE.Group();
    领结枢.position.set(0, 0.415 * k, 0.185 * k);
    const 领结心 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 8, 8), 亮红材);
    const 领结左 = new THREE.Mesh(new THREE.ConeGeometry(0.050 * k, 0.085 * k, 8), 亮红材);
    领结左.rotation.z = -Math.PI / 2;
    领结左.position.x = -0.052 * k;
    const 领结右 = new THREE.Mesh(new THREE.ConeGeometry(0.050 * k, 0.085 * k, 8), 亮红材);
    领结右.rotation.z = Math.PI / 2;
    领结右.position.x = 0.052 * k;
    领结枢.add(领结心, 领结左, 领结右);
    this.上身枢.add(领结枢);

    // 背后醒目的大号黄铜蝴蝶发条钥匙
    this.发条枢 = new THREE.Group();
    this.发条枢.name = '木娃娃发条';
    this.发条枢.position.set(0, 0.23 * k, -0.205 * k);

    const 发条背垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.072 * k, 0.036 * k, 14), 核桃木材);
    发条背垫.rotation.x = Math.PI / 2;
    const 发条中轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * k, 0.028 * k, 0.16 * k, 10), 黄铜材);
    发条中轴.rotation.x = Math.PI / 2;
    发条中轴.position.z = -0.08 * k;
    const 发条横档 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.055 * k, 0.04 * k), 黄铜材);
    发条横档.position.z = -0.155 * k;
    this.发条枢.add(发条背垫, 发条中轴, 发条横档);

    for (const sx of [-0.085 * k, 0.085 * k]) {
      const 发条大环 = new THREE.Mesh(new THREE.TorusGeometry(0.076 * k, 0.022 * k, 10, 18), 黄铜材);
      发条大环.position.set(sx, 0, -0.16 * k);
      发条大环.castShadow = true;
      this.发条枢.add(发条大环);
    }
    this.上身枢.add(this.发条枢);

    // 背后腰际一对迷你铜制发条小喷气口（喷出尾气粒子）
    this.尾气挂点组 = [];
    for (const sx of [-0.10 * k, 0.10 * k]) {
      const 铜喷筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.044 * k, 0.11 * k, 10), 黄铜材);
      铜喷筒.rotation.x = Math.PI / 2 - 0.18;
      铜喷筒.position.set(sx, 0.09 * k, -0.22 * k);
      const 喷筒口圈 = new THREE.Mesh(new THREE.TorusGeometry(0.038 * k, 0.009 * k, 6, 12), 核桃木材);
      喷筒口圈.position.set(sx, 0.08 * k, -0.275 * k);
      this.上身枢.add(铜喷筒, 喷筒口圈);

      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.08 * k, -0.29 * k);
      this.上身枢.add(喷口);
      this.尾气挂点组.push(喷口);
    }

    // ====================================================
    // 二、大头木偶脑袋 + 木耳 + 核桃木小帽盖 + 弹簧红球天线 + 黑扣豆豆眼
    // ====================================================
    this.头部 = new THREE.Group();
    this.头部.name = '木娃娃头部';
    this.头部.position.set(0, 0.44 * k, 0.01 * k);

    const 铜脖珠 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 10, 8), 黄铜材);
    this.头部.add(铜脖珠);

    const 头球 = new THREE.Mesh(new THREE.SphereGeometry(0.275 * k, 22, 16), 浅木材);
    头球.scale.set(1.06, 0.94, 0.98);
    头球.position.y = 0.24 * k;
    头球.castShadow = true;
    this.头部.add(头球);

    // 两侧木栓耳朵 + 黄铜心钉
    for (const sx of [-1, 1]) {
      const 木耳 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.065 * k, 14), 核桃木材);
      木耳.rotation.z = Math.PI / 2;
      木耳.position.set(sx * 0.295 * k, 0.24 * k, 0);
      const 耳钉 = new THREE.Mesh(new THREE.SphereGeometry(0.025 * k, 8, 8), 黄铜材);
      耳钉.position.set(sx * 0.328 * k, 0.24 * k, 0);
      this.头部.add(木耳, 耳钉);
    }

    // 头顶核桃木小帽壳 + 小刘海木卷
    const 帽盖 = new THREE.Mesh(
      new THREE.SphereGeometry(0.248 * k, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      核桃木材
    );
    帽盖.scale.set(1.05, 0.92, 1.0);
    帽盖.position.set(0, 0.275 * k, -0.02 * k);
    帽盖.rotation.x = -0.14;
    帽盖.castShadow = true;
    this.头部.add(帽盖);

    const 额前木卷 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 10, 8), 核桃木材);
    额前木卷.scale.set(1.3, 0.72, 0.8);
    额前木卷.position.set(0.04 * k, 0.435 * k, 0.165 * k);
    this.头部.add(额前木卷);

    // 会跟着跑步拐弯晃动的黄铜弹簧 + 小红木球天线
    this.弹簧天线枢 = new THREE.Group();
    this.弹簧天线枢.name = '木娃娃弹簧天线';
    this.弹簧天线枢.position.set(0, 0.48 * k, -0.015 * k);
    for (const sy of [0.022, 0.056, 0.090]) {
      const 弹簧圈 = new THREE.Mesh(new THREE.TorusGeometry(0.040 * k, 0.011 * k, 8, 14), 黄铜材);
      弹簧圈.rotation.x = Math.PI / 2;
      弹簧圈.position.y = sy * k;
      this.弹簧天线枢.add(弹簧圈);
    }
    const 顶红木珠 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 12, 10), 亮红材);
    顶红木珠.position.y = 0.145 * k;
    顶红木珠.castShadow = true;
    this.弹簧天线枢.add(顶红木珠);
    this.头部.add(this.弹簧天线枢);

    // 可爱黑亮纽扣豆豆眼 + 白高光（干净木偶脸，不加鼻子和腮红）
    for (const sx of [-1, 1]) {
      const 眼枢 = new THREE.Group();
      眼枢.position.set(sx * 0.115 * k, 0.225 * k, 0.252 * k);
      const 眼座线 = new THREE.Mesh(new THREE.TorusGeometry(0.054 * k, 0.008 * k, 6, 14), 核桃木材);
      const 豆豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.050 * k, 12, 10), 黑扣材);
      豆豆眼.scale.set(1.0, 1.12, 0.52);
      const 眼高光 = new THREE.Mesh(new THREE.SphereGeometry(0.016 * k, 8, 8), 高光白材);
      眼高光.position.set(-0.018 * k, 0.020 * k, 0.025 * k);
      const 眼副光 = new THREE.Mesh(new THREE.SphereGeometry(0.008 * k, 6, 6), 高光白材);
      眼副光.position.set(0.014 * k, -0.015 * k, 0.024 * k);
      眼枢.add(眼座线, 豆豆眼, 眼高光, 眼副光);
      this.头部.add(眼枢);
      if (sx < 0) this.左眼枢 = 眼枢;
      else this.右眼枢 = 眼枢;
    }

    this.上身枢.add(this.头部);

    // ====================================================
    // 三、关节圆木臂 + 圆头木手套
    // ====================================================
    const 建臂 = (sx: number) => {
      const 肩组 = new THREE.Group();
      肩组.position.set(sx * 0.26 * k, 0.36 * k, 0.01 * k);

      const 铜肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 黄铜材);
      肩组.add(铜肩球);

      const 上臂长 = 0.20 * k;
      const 上臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.042 * k, 上臂长, 12), 浅木材);
      上臂.position.y = -上臂长 / 2;
      上臂.castShadow = true;
      肩组.add(上臂);

      const 肘组 = new THREE.Group();
      肘组.position.y = -上臂长;
      const 铜肘球 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * k, 10, 8), 黄铜材);
      肘组.add(铜肘球);

      const 前臂长 = 0.18 * k;
      const 前臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.036 * k, 前臂长, 12), 浅木材);
      前臂.position.y = -前臂长 / 2;
      前臂.castShadow = true;
      肘组.add(前臂);

      const 木手套 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 12, 10), 核桃木材);
      木手套.scale.set(0.95, 1.05, 1.05);
      木手套.position.set(0, -前臂长 - 0.02 * k, 0.01 * k);
      木手套.castShadow = true;
      const 拇指 = new THREE.Mesh(new THREE.SphereGeometry(0.025 * k, 8, 6), 核桃木材);
      拇指.position.set(-sx * 0.046 * k, -前臂长 - 0.015 * k, 0.035 * k);
      肘组.add(木手套, 拇指);

      肩组.add(肘组);
      this.上身枢.add(肩组);
      return { 肩组, 肘组 };
    };

    const 臂左 = 建臂(-1);
    const 臂右 = 建臂(1);
    this.肩左 = 臂左.肩组;
    this.肘左 = 臂左.肘组;
    this.肩右 = 臂右.肩组;
    this.肘右 = 臂右.肘组;

    // ====================================================
    // 四、短壮圆木腿 + 核桃木小木鞋（鞋底严格落于 y = 0）
    // ====================================================
    const 鞋底廓 = new THREE.Shape();
    鞋底廓.moveTo(-0.13 * k, 0.008 * k);
    鞋底廓.lineTo(-0.10 * k, 0);
    鞋底廓.lineTo(0.11 * k, 0);
    鞋底廓.quadraticCurveTo(0.17 * k, 0.006 * k, 0.19 * k, 0.036 * k);
    鞋底廓.lineTo(0.17 * k, 0.065 * k);
    鞋底廓.lineTo(-0.13 * k, 0.065 * k);
    鞋底廓.closePath();

    const 木鞋底几何 = new THREE.ExtrudeGeometry(鞋底廓, {
      depth: 0.14 * k,
      bevelEnabled: true,
      bevelThickness: 0.008 * k,
      bevelSize: 0.006 * k,
      bevelSegments: 2,
    });
    木鞋底几何.rotateY(-Math.PI / 2);
    木鞋底几何.translate(0.07 * k, 0, 0);

    const 建腿 = (sx: number) => {
      const 腿根 = new THREE.Group();
      腿根.position.set(sx * 0.115 * k, 胯高, 0);

      const 铜胯球 = new THREE.Mesh(new THREE.SphereGeometry(0.056 * k, 10, 8), 黄铜材);
      腿根.add(铜胯球);

      const 大腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.058 * k, 0.048 * k, 大腿长, 12), 浅木材);
      大腿.position.y = -大腿长 / 2;
      大腿.castShadow = true;
      腿根.add(大腿);

      const 膝组 = new THREE.Group();
      膝组.position.y = -大腿长;
      const 铜膝轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.105 * k, 10), 黄铜材);
      铜膝轴.rotation.z = Math.PI / 2;
      膝组.add(铜膝轴);

      const 小腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * k, 0.038 * k, 小腿长, 12), 浅木材);
      小腿.position.y = -小腿长 / 2;
      小腿.castShadow = true;
      膝组.add(小腿);

      const 鞋组 = new THREE.Group();
      鞋组.position.set(0, -小腿长, 0.01 * k);

      const 铜踝球 = new THREE.Mesh(new THREE.SphereGeometry(0.038 * k, 8, 8), 黄铜材);
      铜踝球.position.set(0, 0.052 * k, -0.01 * k);
      const 木鞋底 = new THREE.Mesh(木鞋底几何, 核桃木材);
      木鞋底.castShadow = true;
      木鞋底.receiveShadow = true;
      const 木鞋帮 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 12, 10), 亮红材);
      木鞋帮.scale.set(0.95, 0.72, 1.48);
      木鞋帮.position.set(0, 0.068 * k, 0.045 * k);
      木鞋帮.castShadow = true;
      const 鞋扣 = new THREE.Mesh(new THREE.BoxGeometry(0.06 * k, 0.025 * k, 0.028 * k), 黄铜材);
      鞋扣.position.set(0, 0.105 * k, 0.075 * k);
      鞋组.add(铜踝球, 木鞋底, 木鞋帮, 鞋扣);

      膝组.add(鞋组);
      腿根.add(膝组);
      this.躯干.add(腿根);
      return { 腿根, 膝组, 鞋组 };
    };

    const 左 = 建腿(-1);
    const 右 = 建腿(1);
    this.腿左 = 左.腿根;
    this.小腿左 = 左.膝组;
    this.鞋左 = 左.鞋组;
    this.腿右 = 右.腿根;
    this.小腿右 = 右.膝组;
    this.鞋右 = 右.鞋组;

    // ====================================================
    // 五、加速全身拖尾渐隐残影（8组，带圆头与发条轮廓）
    // ====================================================
    const 影盆几 = new THREE.CylinderGeometry(0.16 * k, 0.19 * k, 0.14 * k, 8);
    const 影胸几 = new THREE.CylinderGeometry(0.195 * k, 0.22 * k, 0.42 * k, 8);
    const 影头几 = new THREE.SphereGeometry(0.275 * k, 9, 8);
    const 影发条几 = new THREE.BoxGeometry(0.26 * k, 0.11 * k, 0.12 * k);
    const 影上臂几 = new THREE.CylinderGeometry(0.048 * k, 0.042 * k, 0.20 * k, 6);
    const 影前臂几 = new THREE.CylinderGeometry(0.042 * k, 0.036 * k, 0.18 * k, 6);
    const 影大腿几 = new THREE.CylinderGeometry(0.058 * k, 0.048 * k, 大腿长, 6);
    const 影小腿几 = new THREE.CylinderGeometry(0.048 * k, 0.038 * k, 小腿长, 6);
    const 影鞋几 = new THREE.BoxGeometry(0.15 * k, 0.10 * k, 0.30 * k);

    this.全身残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 外组 = new THREE.Group();
      const 影材 = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const 影躯干 = new THREE.Group();
      外组.add(影躯干);

      const 影盆 = new THREE.Mesh(影盆几, 影材);
      影盆.position.y = 胯高;
      影躯干.add(影盆);

      const 影上身 = new THREE.Group();
      影上身.position.set(0, 胯高 + 0.06 * k, 0);
      const 影胸 = new THREE.Mesh(影胸几, 影材);
      影胸.position.y = 0.22 * k;
      影上身.add(影胸);

      const 影发条 = new THREE.Group();
      影发条.position.set(0, 0.23 * k, -0.205 * k);
      const 影发条块 = new THREE.Mesh(影发条几, 影材);
      影发条块.position.z = -0.14 * k;
      影发条.add(影发条块);
      影上身.add(影发条);

      const 影头组 = new THREE.Group();
      影头组.position.set(0, 0.44 * k, 0.01 * k);
      const 影头体 = new THREE.Mesh(影头几, 影材);
      影头体.scale.set(1.06, 0.94, 0.98);
      影头体.position.y = 0.24 * k;
      影头组.add(影头体);
      影上身.add(影头组);
      影躯干.add(影上身);

      const 建影臂 = (sx: number) => {
        const 肩 = new THREE.Group();
        肩.position.set(sx * 0.26 * k, 0.36 * k, 0.01 * k);
        const 上 = new THREE.Mesh(影上臂几, 影材);
        上.position.y = -0.10 * k;
        肩.add(上);
        const 肘 = new THREE.Group();
        肘.position.y = -0.20 * k;
        const 前 = new THREE.Mesh(影前臂几, 影材);
        前.position.y = -0.09 * k;
        肘.add(前);
        肩.add(肘);
        影上身.add(肩);
        return { 肩, 肘 };
      };
      const 影臂左 = 建影臂(-1);
      const 影臂右 = 建影臂(1);

      const 建影腿 = (sx: number) => {
        const 腿 = new THREE.Group();
        腿.position.set(sx * 0.115 * k, 胯高, 0);
        const 大 = new THREE.Mesh(影大腿几, 影材);
        大.position.y = -大腿长 / 2;
        腿.add(大);
        const 小 = new THREE.Group();
        小.position.y = -大腿长;
        const 小柱 = new THREE.Mesh(影小腿几, 影材);
        小柱.position.y = -小腿长 / 2;
        小.add(小柱);
        const 鞋 = new THREE.Group();
        鞋.position.set(0, -小腿长, 0.01 * k);
        const 鞋体 = new THREE.Mesh(影鞋几, 影材);
        鞋体.position.set(0, 0.05 * k, 0.03 * k);
        鞋.add(鞋体);
        小.add(鞋);
        腿.add(小);
        影躯干.add(腿);
        return { 腿, 小, 鞋 };
      };
      const 影腿左 = 建影腿(-1);
      const 影腿右 = 建影腿(1);

      外组.visible = false;
      this.模型组.add(外组);
      this.标记非导出特效(外组);

      this.全身残影队列.push({
        mesh: 外组,
        材质: 影材,
        躯干: 影躯干,
        上身枢: 影上身,
        头部: 影头组,
        发条枢: 影发条,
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
        初始透明度: 0.40,
        存活时间: 999,
        寿命: 0.22,
      });
    }

    // ====================================================
    // 六、小木鞋漂移磨地触点
    // ====================================================
    this.漂移触点组 = [];
    for (const [后缀, 鞋组] of [
      ['wooddoll-shoe-l', this.鞋左],
      ['wooddoll-shoe-r', this.鞋右],
    ] as const) {
      const 触点 = new THREE.Object3D();
      触点.position.set(0, 0.01 * k, 0.02 * k);
      鞋组.add(触点);
      this.漂移触点组.push({
        键后缀: 后缀,
        挂点: 触点,
        贴地: true,
        宽: 0.11 * k,
        轨色: [0.68, 0.42, 0.18],
        烟色: [0.94, 0.82, 0.60],
        烟起大: 0.65,
        烟终大: 1.8,
        烟频: 34,
        烟浓: 0.34,
        有火花: false,
        世界坐标: new THREE.Vector3(),
      });
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    if (this.上一动作 !== this.当前动作) {
      this.上一动作 = this.当前动作;
    }
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 腿比 = Number(this.参数.腿长倍率) || 1.0;
    const 大腿长 = 0.22 * k * 腿比;
    const 小腿长 = 0.21 * k * 腿比;
    const 胯高 = 大腿长 + 小腿长;

    this.模型组.scale.set(1, 1, 1);

    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是捣乱 = 是左捣 || 是右捣;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是倒车 = this.当前动作 === '倒车' || !!环境?.是否倒车;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候 = 是嘲讽 || 是笑话 || 是跳舞;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (t % 1.15) / 1.15) : 0;
    const 是复位飞 = 是复位 && 复相 < 0.68;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 捣相 = 环境 ? Math.min(1, t / 0.48) : (t % 0.68) / 0.68;
    const 踹相 = 是捣乱 ? 计算三段侧踹阶段(捣相) : { 抬腿度: 0, 屈膝度: 0, 扭胯度: 0, 蹬腿度: 0 };
    const 踢伸 = 踹相.蹬腿度;
    const 普攻蓄 = 是普攻 && 捣相 < 0.28 ? Math.sin((捣相 / 0.28) * Math.PI) : 0;
    const 普攻突 = 是普攻 && 捣相 >= 0.24 && 捣相 <= 0.78 ? Math.sin(((捣相 - 0.24) / 0.54) * Math.PI) : 0;
    const 重创 = this.步进重创状态(dt);

    if (是捣乱) {
      this.更新攻击轨迹(true, 攻向, 捣相, 0xfbbf24, 0xfef08a, 1.05 * k, 0.66 * k, 0.04);
    } else if (是普攻) {
      this.更新攻击轨迹(true, -1, 捣相, 0xf97316, 0xfef08a, 0.95 * k, 0.78 * k, 0.85);
    } else {
      this.更新攻击轨迹(false, 0, 0, 0xfbbf24, 0xfef08a, 1.05 * k, 0.66 * k, 0.04);
    }

    const 展示台跑 = !环境 && (this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' || 是转弯);
    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 有效速 = 展示台跑 ? Math.max(26, 惯性态.有效速度) : 惯性态.有效速度;
    const 正在运动 =
      (有效速 > 0.5 || (this.当前动作 !== '待机' && !是等候 && !是死亡 && !是吟唱 && this.当前动作 !== '眩晕')) &&
      !是飞天 &&
      !是捣乱 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;
    const 正在跑动 =
      (有效速 > 0.5 || this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' || 是转弯) &&
      this.当前动作 !== '急停' &&
      !是等候 &&
      this.当前动作 !== '庆祝' &&
      this.当前动作 !== '眩晕' &&
      this.当前动作 !== '失控' &&
      !是飞天 &&
      !是捣乱 &&
      !是普攻 &&
      !是复位 &&
      !是死亡 &&
      !是吟唱;

    const 侧偏 = 惯性态.有效侧偏 * 0.78;
    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 喷火步频倍率 = 是大喷 ? 1.65 : 是双喷 ? 1.45 : 是小喷 ? 1.25 : 1.0;

    // 短腿高步频快跑：随速度快速拉起，保持利落弹跳感
    const 目标频 = 正在跑动
      ? Math.max(8.8, Math.min(16.6, 8.8 + (有效速 / 32) * 7.8)) * 喷火步频倍率
      : 2.6;
    this.步频平滑 += (目标频 - this.步频平滑) * (1 - Math.exp(-14 * dt));
    if (正在跑动) {
      this.步态相位 += dt * this.步频平滑 * (是倒车 ? -1 : 1);
    }
    const 实际相位 = this.步态相位;
    const 跑势强度 = 正在跑动 ? Math.min(1, Math.max(0.55, 有效速 / 10)) : 0;

    // 1. 眨眼控制与豆豆眼表情
    this.眨眼倒计时 -= dt;
    if (this.眨眼倒计时 <= 0) {
      this.眨眼余时 = 0.14;
      this.眨眼倒计时 = 1.6 + ((Math.sin(时间 * 2.7) + 1) * 0.5) * 2.2;
    }
    if (this.眨眼余时 > 0) this.眨眼余时 = Math.max(0, this.眨眼余时 - dt);
    const 正常眨 = this.眨眼余时 > 0 ? Math.sin((this.眨眼余时 / 0.14) * Math.PI) : 0;

    let 眼压Y = 1.0 - 正常眨 * 0.85;
    const 亡态 = 是死亡 ? 计算倒地曲线(t, 0.72) : null;
    if (重创.激活 || (亡态 && 亡态.倒 > 0.35)) 眼压Y = 0.14;
    else if (this.当前动作 === '庆祝' || 是跳舞) 眼压Y = 0.58 + Math.sin(t * 10) * 0.18;
    else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') 眼压Y = 0.36;
    this.左眼枢.scale.set(1, Math.max(0.12, 眼压Y), 1);
    this.右眼枢.scale.set(1, Math.max(0.12, 眼压Y), 1);

    // 2. 背后大黄铜发条 + 胸口双啮合齿轮持续咔哒转动（死亡时发条由急转慢再彻底卡死）
    const 发条速 = 亡态
      ? 3.4 * Math.max(0, 1 - 亡态.倒)
      : 重创.激活
        ? 16.0
        : 是倒车
          ? -7.5
          : 是大喷
            ? 18.0
            : 是双喷
              ? 14.0
              : 是小喷
                ? 10.5
                : 正在运动
                  ? 6.4 + Math.min(7.2, 有效速 * 0.20)
                  : 3.4;
    this.发条转角 += dt * 发条速;
    this.发条枢.rotation.z = this.发条转角;
    this.胸主齿轮.rotation.z = -this.发条转角 * 1.3;
    this.胸副齿轮.rotation.z = this.发条转角 * 1.95;

    if (this.当前动作 !== '庆祝') this.庆祝跳相 = 0;
    if (this.当前动作 !== '失控') this.失控转角 = 0;

    // 3. 目标姿态初始化（每帧先算自然目标角，再做指数阻尼平滑过渡）
    let 目躯干X = 0;
    let 目躯干Y = 0;
    let 目躯干Z = 0;
    let 目躯干旋X = 0;
    let 目躯干旋Y = 0;
    let 目躯干旋Z = 0;
    let 目躯干缩X = 1;
    let 目躯干缩Y = 1;
    let 目躯干缩Z = 1;
    let 目上身旋X = 0.03;
    let 目上身旋Y = 0;
    let 目上身旋Z = 0;
    let 目头旋X = 0;
    let 目头旋Y = 0;
    let 目头旋Z = 0;

    let 目肩左X = 0;
    let 目肩左Y = 0.08;
    let 目肩左Z = -0.14;
    let 目肩右X = 0;
    let 目肩右Y = -0.08;
    let 目肩右Z = 0.14;
    let 目肘左X = -0.26;
    let 目肘右X = -0.26;

    let 目腿左X = -0.05;
    let 目腿左Z = -0.04;
    let 目膝左X = 0.10;
    let 目鞋左X = -0.05;
    let 目鞋左Z = 0.04;

    let 目腿右X = -0.05;
    let 目腿右Z = 0.04;
    let 目膝右X = 0.10;
    let 目鞋右X = -0.05;
    let 目鞋右Z = -0.04;

    // 4. 各标准动作自然姿态计算
    if (亡态) {
      目躯干旋X = 0.14 * 亡态.蓄 - 1.44 * 亡态.终倒;
      目躯干旋Y = 0.10 * 亡态.终倒;
      目躯干旋Z = -0.08 * 亡态.蓄 + 0.14 * 亡态.终倒;
      目躯干Y = (-0.05 * 亡态.蓄 + 0.19 * 亡态.终倒 + 0.06 * 亡态.弹) * k;
      目上身旋X = 0.03 * (1 - 亡态.终倒) - 0.22 * 亡态.蓄 - 0.08 * 亡态.终倒 + 0.10 * 亡态.弹;
      目头旋X = -0.18 * 亡态.蓄 + 0.22 * 亡态.终倒;
      目头旋Y = 0.30 * 亡态.终倒;
      目头旋Z = 0.24 * 亡态.终倒;
      目肩左X = 0.22 * 亡态.终倒;
      目肩左Y = 0.08 + 0.14 * 亡态.终倒;
      目肩左Z = -0.14 - 0.34 * 亡态.蓄 - 0.98 * 亡态.终倒;
      目肩右X = 0.28 * 亡态.终倒;
      目肩右Y = -0.08 - 0.14 * 亡态.终倒;
      目肩右Z = 0.14 + 0.34 * 亡态.蓄 + 0.92 * 亡态.终倒;
      目肘左X = -0.26 - 0.25 * 亡态.蓄 + 0.02 * 亡态.终倒;
      目肘右X = -0.26 - 0.25 * 亡态.蓄 - 0.02 * 亡态.终倒;
      目腿左X = -0.05 - 0.28 * 亡态.蓄 - 0.09 * 亡态.终倒;
      目腿左Z = -0.04 - 0.18 * 亡态.终倒;
      目膝左X = 0.10 + 0.52 * 亡态.蓄 + 0.14 * 亡态.终倒;
      目鞋左X = -0.05 + 0.33 * 亡态.终倒;
      目腿右X = -0.05 - 0.28 * 亡态.蓄 - 0.13 * 亡态.终倒;
      目腿右Z = 0.04 + 0.22 * 亡态.终倒;
      目膝右X = 0.10 + 0.52 * 亡态.蓄 + 0.20 * 亡态.终倒;
      目鞋右X = -0.05 + 0.37 * 亡态.终倒;
    } else if (是吟唱) {
      const 咒摆 = Math.sin(t * 3.8) * 0.18;
      目躯干Y = (0.04 + Math.sin(t * 2.8) * 0.03) * k;
      目上身旋X = -0.14 + Math.sin(t * 2.4) * 0.05;
      目上身旋Z = Math.sin(t * 2.1) * 0.10;
      目头旋X = -0.20 + Math.sin(t * 2.8) * 0.04;
      目肩左X = -2.30 + 咒摆;
      目肩左Y = 0.22;
      目肩左Z = -0.35;
      目肩右X = -2.30 - 咒摆;
      目肩右Y = -0.22;
      目肩右Z = 0.35;
      目肘左X = -0.52;
      目肘右X = -0.52;
      目腿左X = -0.10;
      目腿左Z = -0.10;
      目膝左X = 0.18;
      目腿右X = -0.10;
      目腿右Z = 0.10;
      目膝右X = 0.18;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    } else if (是普攻) {
      目躯干Z = (-0.12 * 普攻蓄 + 0.40 * 普攻突) * k;
      目躯干Y = (-0.04 * 普攻蓄 + 0.08 * 普攻突) * k;
      目上身旋X = -0.26 * 普攻蓄 + 0.50 * 普攻突;
      目头旋X = -0.14 * 普攻蓄 + 0.22 * 普攻突;
      目肩左X = -1.7 * 普攻蓄 - 1.2 * 普攻突;
      目肩左Y = 0.24;
      目肩左Z = -0.28;
      目肩右X = -1.7 * 普攻蓄 - 1.2 * 普攻突;
      目肩右Y = -0.24;
      目肩右Z = 0.28;
      目肘左X = -0.45 * 普攻蓄 - 0.18 * 普攻突;
      目肘右X = -0.45 * 普攻蓄 - 0.18 * 普攻突;
      目腿左X = -0.52 * 普攻突;
      目腿左Z = -0.10;
      目膝左X = 0.52 * 普攻突 + 0.10;
      目腿右X = 0.42 * 普攻突;
      目腿右Z = 0.10;
      目膝右X = 0.22;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目鞋右X = 0.20;
    } else if (是捣乱) {
      目躯干Y = (-0.04 * 踹相.抬腿度 + 踢伸 * 0.14) * k;
      目躯干X = (-攻向 * 0.08 * 踹相.扭胯度 - 攻向 * 0.14 * 踢伸) * k;
      目躯干旋Z = 攻向 * (0.18 * 踹相.扭胯度 + 0.38 * 踢伸);
      目躯干旋Y = 攻向 * (-0.22 * 踹相.扭胯度 - 0.18 * 踢伸);
      目上身旋Z = 攻向 * 0.16 * 踢伸;
      目头旋Y = 攻向 * (0.34 + 0.38 * 踢伸);
      const 左肩攻 = 攻向 < 0;
      const 右肩攻 = 攻向 > 0;
      目肩左X = 左肩攻 ? -0.92 - 0.50 * 踢伸 : 0.36;
      目肩左Z = 左肩攻 ? -0.45 - 0.72 * 踢伸 : -0.72;
      目肩右X = 右肩攻 ? -0.92 - 0.50 * 踢伸 : 0.36;
      目肩右Z = 右肩攻 ? 0.45 + 0.72 * 踢伸 : 0.72;
      目肘左X = 左肩攻 ? -0.32 : -0.98;
      目肘右X = 右肩攻 ? -0.32 : -0.98;
      if (攻向 > 0) {
        目腿左X = -0.14;
        目腿左Z = -0.16;
        目膝左X = 0.26;
        目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      } else {
        目腿右X = -0.14;
        目腿右Z = 0.16;
        目膝右X = 0.26;
        目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
      }
    } else if (是复位) {
      const 位 = 复相;
      const 撑 = Math.sin(Math.min(1, 位) * Math.PI);
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          目躯干X = -1.15 * (1 - e) * k;
          目躯干Y = Math.sin(p * Math.PI) * 1.10 * k;
        }
        目躯干旋X = (1 - e) * 0.32;
        目躯干旋Y = (1 - e) * 1.45;
        目躯干旋Z = Math.sin(位 * 14) * 0.22;
        const 蹬空 = Math.sin(t * 14 + 1.4);
        目腿左X = -0.48 + 蹬空 * 0.38;
        目膝左X = 0.80 + Math.cos(t * 14 - 1.0) * 0.28;
        目鞋左X = 0.16;
        目腿右X = -0.48 - 蹬空 * 0.38;
        目膝右X = 0.80 + Math.cos(t * 14 + 1.0) * 0.28;
        目鞋右X = 0.16;
      } else if (位 < 0.86) {
        const s = Math.sin(((位 - 0.68) / 0.18) * Math.PI);
        目躯干Y = -0.09 * s * k;
        目上身旋X = 0.32 * s;
        const r = 1 - Math.min(1, (位 - 0.68) / 0.32);
        目腿左X = -0.40 * r;
        目膝左X = 0.72 * r;
        目腿右X = -0.40 * r;
        目膝右X = 0.72 * r;
      } else {
        const r = 1 - (位 - 0.86) / 0.14;
        目躯干Y = Math.sin(r * Math.PI) * 0.06 * k;
      }
      目肩左X = -0.92 * 撑;
      目肩左Y = 0.18;
      目肩左Z = -0.60 * 撑 - 0.14;
      目肩右X = -0.92 * 撑;
      目肩右Y = -0.18;
      目肩右Z = 0.60 * 撑 + 0.14;
      目肘左X = -0.85 * 撑 - 0.25;
      目肘右X = -0.85 * 撑 - 0.25;
    } else if (是飞天) {
      目躯干Y = ((环境?.飞行高度 || 0.95) + Math.sin(t * 4.6) * 0.11) * k;
      目躯干旋X = 0.18 + Math.sin(t * 3.8) * 0.07;
      目上身旋X = 0.20;
      目头旋X = -0.18;
      目肩左X = -1.95 + Math.sin(t * 11) * 0.45;
      目肩左Y = 0.18;
      目肩左Z = -0.55;
      目肩右X = -1.95 - Math.sin(t * 11) * 0.45;
      目肩右Y = -0.18;
      目肩右Z = 0.55;
      目肘左X = -0.45;
      目肘右X = -0.45;
      const 蹬左 = Math.sin(t * 13 - 1.5);
      const 蹬右 = Math.sin(t * 13 + 1.5);
      目腿左X = -0.32 + 蹬左 * 0.54;
      目膝左X = 0.52 + Math.cos(t * 13 - 1.5) * 0.36;
      目鞋左X = 0.28 + 蹬左 * 0.20;
      目腿右X = -0.32 + 蹬右 * 0.54;
      目膝右X = 0.52 + Math.cos(t * 13 + 1.5) * 0.36;
      目鞋右X = 0.28 + 蹬右 * 0.20;
    } else if (是嘲讽) {
      const 晃 = Math.sin(t * 7.2);
      目躯干Y = (0.02 + Math.abs(晃) * 0.036) * k;
      目躯干旋Y = Math.sin(t * 3.6) * 0.42;
      目上身旋Z = 晃 * 0.24;
      目头旋Y = 晃 * 0.34;
      目头旋Z = -晃 * 0.18;
      目肩左X = -0.25;
      目肩左Y = 0.20;
      目肩左Z = 0.68;
      目肩右X = -1.32 + Math.sin(t * 9.5) * 0.42;
      目肩右Y = -0.20;
      目肩右Z = -0.44;
      目肘左X = -1.30;
      目肘右X = -0.72;
      目腿左X = 0.10;
      目腿左Z = -0.08;
      目膝左X = 0.24;
      目鞋左X = -0.24;
      目腿右X = -0.08;
      目腿右Z = 0.08;
      目膝右X = 0.18;
      目鞋右X = -0.10;
    } else if (是笑话) {
      const 抖 = Math.sin(t * 15);
      目躯干Y = (0.02 + Math.abs(抖) * 0.048) * k;
      目上身旋X = 0.16 + 抖 * 0.15;
      目头旋X = -0.20 + 抖 * 0.16;
      目肩左X = -0.65 + 抖 * 0.32;
      目肩左Y = 0.40;
      目肩左Z = -0.24;
      目肩右X = -0.65 - 抖 * 0.32;
      目肩右Y = -0.40;
      目肩右Z = 0.24;
      目肘左X = -1.35;
      目肘右X = -1.35;
      目腿左X = 抖 * 0.22;
      目腿左Z = -0.08;
      目膝左X = 0.28 + Math.max(0, 抖) * 0.45;
      目鞋左X = -0.20;
      目腿右X = -抖 * 0.22;
      目腿右Z = 0.08;
      目膝右X = 0.28 + Math.max(0, -抖) * 0.45;
      目鞋右X = -0.20;
    } else if (是跳舞) {
      const 拍 = Math.sin(t * 8.0);
      目躯干Y = Math.pow(Math.abs(拍), 0.82) * 0.105 * k;
      目躯干旋Y = Math.sin(t * 4.0) * 0.42;
      目上身旋Z = 拍 * 0.28;
      目头旋Z = -拍 * 0.30;
      目肩左X = -1.22 + 拍 * 0.72;
      目肩左Y = 0.20;
      目肩左Z = -0.44;
      目肩右X = -1.22 - 拍 * 0.72;
      目肩右Y = -0.20;
      目肩右Z = 0.44;
      目肘左X = -0.85;
      目肘右X = -0.85;
      目腿左X = -0.26 - Math.max(0, 拍) * 0.44;
      目腿左Z = -0.10;
      目膝左X = 0.54;
      目鞋左X = -0.24;
      目腿右X = -0.26 - Math.max(0, -拍) * 0.44;
      目腿右Z = 0.10;
      目膝右X = 0.54;
      目鞋右X = -0.24;
    } else if (this.当前动作 === '庆祝') {
      this.庆祝跳相 += dt * 7.0;
      const 跳波 = Math.sin(this.庆祝跳相);
      const 腾空 = Math.max(0, 跳波);
      const 缓冲蹲 = Math.max(0, -跳波);
      目躯干Y = (腾空 * 0.29 - 缓冲蹲 * 0.05) * k;
      目躯干旋Y = Math.sin(t * 5.2) * 0.46;
      目上身旋X = -0.16 + 缓冲蹲 * 0.15;
      目头旋Y = Math.sin(t * 7.5) * 0.42;
      const 挥 = Math.sin(t * 12.5) * 0.36;
      目肩左X = -2.35 + 挥;
      目肩左Y = 0.20;
      目肩左Z = -0.45;
      目肩右X = -2.35 - 挥;
      目肩右Y = -0.20;
      目肩右Z = 0.45;
      目肘左X = -0.42 + 缓冲蹲 * 0.28;
      目肘右X = -0.42 + 缓冲蹲 * 0.28;
      const 踢 = Math.sin(t * 10.5) * 0.42;
      目腿左X = -0.42 - 腾空 * 0.24 + 踢 - 缓冲蹲 * 0.20;
      目腿左Z = -0.14;
      目膝左X = 0.48 + 腾空 * 0.36 + 缓冲蹲 * 0.34;
      目鞋左X = -0.20;
      目腿右X = -0.42 - 腾空 * 0.24 - 踢 - 缓冲蹲 * 0.20;
      目腿右Z = 0.14;
      目膝右X = 0.48 + 腾空 * 0.36 + 缓冲蹲 * 0.34;
      目鞋右X = -0.20;
    } else if (this.当前动作 === '急停') {
      const 刹车震 = Math.sin(t * 14) * Math.exp(-t * 4.2);
      目躯干旋X = -0.16 + 刹车震 * 0.09;
      目上身旋X = -0.22 + 刹车震 * 0.34;
      目躯干Y = -0.06 * k;
      目头旋X = 0.12 + 刹车震 * 0.10;
      目肩左X = -1.05 + 刹车震 * 0.26;
      目肩左Y = 0.18;
      目肩左Z = -0.36;
      目肩右X = -1.05 + 刹车震 * 0.26;
      目肩右Y = -0.18;
      目肩右Z = 0.36;
      目肘左X = -0.44;
      目肘右X = -0.44;
      目腿左X = -0.58;
      目腿左Z = -0.12;
      目膝左X = 0.44;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X) - 0.12;
      目腿右X = -0.48;
      目腿右Z = 0.12;
      目膝右X = 0.40;
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X) - 0.12;
    } else if (this.当前动作 === '失控' || this.当前动作 === '眩晕') {
      if (this.当前动作 === '失控') {
        this.失控转角 += dt * 11.2;
        目躯干旋Y = this.失控转角;
        目躯干旋Z = Math.sin(t * 22) * 0.44;
        目躯干Y = (0.11 + Math.abs(Math.sin(t * 13)) * 0.10) * k;
      } else {
        目头旋Z = Math.sin(t * 9.5) * 0.56;
        目头旋X = Math.cos(t * 7.6) * 0.32;
        目上身旋Z = Math.sin(t * 5.8) * 0.18;
      }
      const 慌摆 = Math.sin(t * 20) * 0.85;
      目肩左X = 慌摆;
      目肩左Z = -0.54;
      目肩右X = -慌摆;
      目肩右Z = 0.54;
      目肘左X = -1.12;
      目肘右X = -1.12;
      目腿左X = Math.sin(t * 16 - 1) * 0.52;
      目腿左Z = -0.14;
      目膝左X = 0.46 + Math.abs(Math.cos(t * 15 - 1)) * 0.42;
      目鞋左X = 0.20;
      目腿右X = Math.sin(t * 16 + 1) * 0.52;
      目腿右Z = 0.14;
      目膝右X = 0.46 + Math.abs(Math.cos(t * 15 + 1)) * 0.42;
      目鞋右X = 0.20;
    } else if (正在跑动) {
      // 高步频弹性跑动：双峰腾空弹跳、胯胸反拧、轻快发条微抖、前摆屈肘后摆舒展
      const 腾空波 = Math.pow(Math.abs(Math.sin(实际相位 - 0.16)), 0.95);
      const 滞空高 = (是大喷 ? 0.165 : 是双喷 ? 0.140 : 是小喷 ? 0.120 : Math.min(0.115, 0.080 + (有效速 / 45) * 0.035)) * k * 跑势强度;
      目躯干Y = (-0.020 * 跑势强度) * k + 腾空波 * 滞空高;

      const 骨盆转 = Math.cos(实际相位) * (是大喷 ? 0.14 : 0.19) * 跑势强度;
      const 骨盆侧摇 = Math.sin(实际相位) * 0.085 * 跑势强度;
      const 机械震 = Math.sin(实际相位 * 2.0 + 0.4) * (是大喷 ? 0.055 : 0.040) * 跑势强度;
      目躯干旋X = (是大喷 ? 0.18 : 是双喷 ? 0.15 : 是小喷 ? 0.12 : 0.08) * 跑势强度 + 机械震 * 0.55;
      目躯干旋Y = (是转弯 ? 侧偏 * 0.24 : 0) + 骨盆转;
      目躯干旋Z = (是转弯 ? -侧偏 * 0.38 : 0) + 骨盆侧摇;

      目上身旋X = (是大喷 ? 0.46 : 是双喷 ? 0.38 : 是小喷 ? 0.30 : 0.22) * 跑势强度 + 机械震;
      目上身旋Y = -骨盆转 * 1.22;
      目上身旋Z = (是转弯 ? -侧偏 * 0.14 : -骨盆侧摇 * 0.65);

      目头旋X = -(目上身旋X * 0.44) + Math.sin(实际相位 * 2) * 0.12 * 跑势强度;
      目头旋Y = (是转弯 ? 侧偏 * 0.38 : 0) - 目上身旋Y * 0.52;
      目头旋Z = -(是转弯 ? 侧偏 * 0.10 : 0) + Math.sin(实际相位) * 0.075 * 跑势强度;

      // 跑动微压弹形变
      const 跑弹缩 = (腾空波 - 0.5) * (是大喷 ? 0.14 : 0.10) * 跑势强度;
      目躯干缩Y = 1.0 + 跑弹缩;
      目躯干缩X = 1.0 - 跑弹缩 * 0.55;
      目躯干缩Z = 1.0 - 跑弹缩 * 0.55;

      // 不对称摆臂：前摆手肘弯紧、后摆略舒展、幅度更大更有劲
      const 基础摆臂 = Math.max(0.82, Math.min(1.25, 0.85 + (有效速 / 45) * 0.40)) * 跑势强度;
      const 摆臂幅度 = (是大喷 ? 1.52 : 是双喷 ? 1.38 : 是小喷 ? 1.24 : 基础摆臂);
      const 左前摆度 = -Math.sin(实际相位);
      const 右前摆度 = Math.sin(实际相位);
      目肩左X = 左前摆度 * 摆臂幅度 - 0.16;
      目肩右X = 右前摆度 * 摆臂幅度 - 0.16;
      目肩左Y = 0.14 - 左前摆度 * 0.12;
      目肩右Y = -0.14 + 右前摆度 * 0.12;
      目肩左Z = -0.24 - 侧偏 * 0.18 + 惯性态.离心甩 * 0.16;
      目肩右Z = 0.24 - 侧偏 * 0.18 + 惯性态.离心甩 * 0.16;
      目肘左X = -0.94 - Math.max(0, 左前摆度) * 0.48 + Math.max(0, -左前摆度) * 0.36;
      目肘右X = -0.94 - Math.max(0, 右前摆度) * 0.48 + Math.max(0, -右前摆度) * 0.36;

      const 幅倍 = Math.max(0.8, Math.min(1.20, (this.参数.奔跑幅度 || 1.15) / 1.15));
      const 前摆高 = (是大喷 ? 1.48 : 是双喷 ? 1.40 : 是小喷 ? 1.32 : Math.min(1.28, 1.12 + (有效速 / 45) * 0.16)) * 幅倍 * 跑势强度;
      const 后蹬幅 = (是大喷 ? 0.52 : 0.40) * 跑势强度;
      const 算单腿目标 = (单相: number, 符号: number) => {
        const s = Math.sin(单相);
        const c = Math.cos(单相);
        const 摆 = (s * 0.96 - c * 0.22) / 0.985;
        const 大腿角 = 摆 >= 0 ? -(摆 * (1.16 - 0.18 * 摆)) * 前摆高 - 0.04 : (-摆) * 后蹬幅 - 0.04;
        const 落地缓冲 = Math.pow(Math.max(0, -c), 2.0) * 0.18 * 跑势强度;
        const 屈膝 = 0.12 + Math.pow(Math.max(0, Math.sin(单相 + 0.5)), 0.85) * 0.90 + 落地缓冲;
        const 前迈权 = 平滑阶跃(-0.15, 0.42, 摆);
        const 后伸权 = 平滑阶跃(-0.30, -0.90, 摆);
        const 撑权 = Math.max(0, -c) * (1 - 前迈权) * (1 - 后伸权);
        const 脚X_撑平 = Math.max(-0.42, Math.min(-0.04, -(目躯干旋X + 大腿角 + 屈膝) + 0.04));
        const 脚X_基础 = (-0.22 - 0.12 * Math.max(0, 摆)) * 前迈权 + 0.78 * 后伸权;
        const 脚踝角 = 脚X_基础 * (1 - 撑权) + 脚X_撑平 * 撑权;
        const 腿Z = -侧偏 * 0.16 + 符号 * 0.06;
        return { 大腿角, 腿Z, 屈膝, 脚踝角 };
      };
      const 左标 = 算单腿目标(实际相位, -1);
      const 右标 = 算单腿目标(实际相位 + Math.PI, 1);
      目腿左X = 左标.大腿角;
      目腿左Z = 左标.腿Z;
      目膝左X = 左标.屈膝;
      目鞋左X = 左标.脚踝角;
      目腿右X = 右标.大腿角;
      目腿右Z = 右标.腿Z;
      目膝右X = 右标.屈膝;
      目鞋右X = 右标.脚踝角;
    } else {
      // 灵动待机 / 倒车停稳：明显一点的机械呼吸起伏、左右张望、小手臂微摆
      const 呼吸 = Math.sin(时间 * 2.6);
      const 重心晃 = Math.sin(时间 * 1.35);
      目躯干Y = 呼吸 * 0.020 * k;
      目躯干旋Z = 重心晃 * 0.045;
      目上身旋X = (是倒车 ? -0.10 : 0.04) + 呼吸 * 0.038;
      目上身旋Z = -重心晃 * 0.035;
      目头旋Y = 是倒车
        ? 0.52 * Math.sin(t * 1.8)
        : Math.sin(时间 * 1.15) * 0.24 + Math.sin(时间 * 0.52) * 0.10;
      目头旋Z = Math.sin(时间 * 1.6) * 0.09;
      目头旋X = -呼吸 * 0.045;
      目肩左X = 呼吸 * 0.09;
      目肩左Y = 0.09;
      目肩左Z = -0.15 - 重心晃 * 0.035;
      目肩右X = -呼吸 * 0.09;
      目肩右Y = -0.09;
      目肩右Z = 0.15 - 重心晃 * 0.035;
      目肘左X = -0.28 + Math.sin(时间 * 2.6 - 0.5) * 0.055;
      目肘右X = -0.28 - Math.sin(时间 * 2.6 - 0.5) * 0.055;
      目腿左X = -0.05 - 重心晃 * 0.025;
      目腿左Z = -0.045 - 重心晃 * 0.03;
      目膝左X = 0.10 + 重心晃 * 0.045;
      目鞋左X = -(目躯干旋X + 目腿左X + 目膝左X);
      目腿右X = -0.05 + 重心晃 * 0.025;
      目腿右Z = 0.045 - 重心晃 * 0.03;
      目膝右X = 0.10 - 重心晃 * 0.045;
      目鞋右X = -(目躯干旋X + 目腿右X + 目膝右X);
    }

    // 5. 急转弯与加减速惯性挤压形变
    if (!是等候 && !是捣乱 && !是普攻 && !是复位 && !是死亡 && !是吟唱) {
      const 原始侧倾 = 目躯干旋Z + 惯性态.离心甩 * 0.25 - 侧偏 * 0.16 + 惯性态.横震 * 0.12;
      const 侧倾上限 = this.当前动作 === '失控' || this.当前动作 === '眩晕' ? 0.46 : 0.34;
      目躯干旋Z = Math.max(-侧倾上限, Math.min(侧倾上限, 原始侧倾));
      目躯干旋Y += Math.max(-0.36, Math.min(0.36, 侧偏 * 0.22 - 惯性态.离心甩 * 0.15));
      目躯干旋X = Math.max(-0.30, Math.min(0.28, 目躯干旋X + 惯性态.纵拉 * 0.07));
      目躯干X += Math.max(-0.20, Math.min(0.20, 惯性态.离心甩 * 0.11 + 惯性态.横震 * 0.04)) * k;

      目躯干缩Y = Math.max(0.84, Math.min(1.16, 目躯干缩Y + 惯性态.垂压 * 0.16 - Math.abs(惯性态.离心甩) * 0.06));
      目躯干缩X = Math.max(0.86, Math.min(1.20, 目躯干缩X + 惯性态.垂压 * -0.11 + Math.abs(惯性态.离心甩) * 0.07));
      目躯干缩Z = Math.max(0.86, Math.min(1.20, 目躯干缩Z + 惯性态.纵拉 * 0.14));
    }

    // 6. 受击剧烈形变
    if (重创.激活) {
      目躯干旋Z += -重创.推向 * 0.56 * 重创.包络 + 重创.震波 * 0.30;
      目躯干旋Y += 重创.推向 * 0.75 * 重创.包络;
      目躯干X += 重创.推向 * 0.20 * 重创.包络 * k;
      目躯干缩X = 1 + 重创.扁压 * 0.30;
      目躯干缩Y = Math.max(0.68, 1 - 重创.扁压 * 0.28);
      目躯干缩Z = 1 + 重创.扁压 * 0.24;
      目上身旋X += -0.42 * 重创.包络;
      目头旋Z += 重创.推向 * 0.58 * 重创.包络 + 重创.震波 * 0.45;
      目肩左X = -1.35 * 重创.包络;
      目肩左Z = -0.95 - 重创.震波 * 0.45;
      目肩右X = -1.35 * 重创.包络;
      目肩右Z = 0.95 + 重创.震波 * 0.45;
      目肘左X = -0.35;
      目肘右X = -0.35;
    }

    // 7. 指数阻尼平滑过渡（切动作不突兀，跑动和震动保留完整弹性幅度）
    const 态 = this.姿态态;
    const 机身阻尼 = 是死亡 ? 1 - Math.exp(-18 * dt) : 正在跑动 ? 1 - Math.exp(-32 * dt) : 1 - Math.exp(-20 * dt);
    const 肢体阻尼 = 是死亡 ? 1 - Math.exp(-18 * dt) : 正在跑动 ? 1 - Math.exp(-38 * dt) : 1 - Math.exp(-22 * dt);

    const 逼近 = (当前: number, 目标: number, 权: number) => 当前 + (目标 - 当前) * 权;
    const 逼近角 = (当前: number, 目标: number, 权: number) => {
      if (this.当前动作 === '失控') return 目标;
      return 当前 + (目标 - 当前) * 权;
    };

    if (!态.已初始化) {
      态.已初始化 = true;
      态.躯干X = 目躯干X;
      态.躯干Y = 目躯干Y;
      态.躯干Z = 目躯干Z;
      态.躯干旋X = 目躯干旋X;
      态.躯干旋Y = 目躯干旋Y;
      态.躯干旋Z = 目躯干旋Z;
      态.躯干缩X = 目躯干缩X;
      态.躯干缩Y = 目躯干缩Y;
      态.躯干缩Z = 目躯干缩Z;
      态.上身旋X = 目上身旋X;
      态.上身旋Y = 目上身旋Y;
      态.上身旋Z = 目上身旋Z;
      态.头旋X = 目头旋X;
      态.头旋Y = 目头旋Y;
      态.头旋Z = 目头旋Z;
      态.肩左X = 目肩左X;
      态.肩左Y = 目肩左Y;
      态.肩左Z = 目肩左Z;
      态.肩右X = 目肩右X;
      态.肩右Y = 目肩右Y;
      态.肩右Z = 目肩右Z;
      态.肘左X = 目肘左X;
      态.肘右X = 目肘右X;
      态.腿左X = 目腿左X;
      态.腿左Z = 目腿左Z;
      态.膝左X = 目膝左X;
      态.鞋左X = 目鞋左X;
      态.鞋左Z = 目鞋左Z;
      态.腿右X = 目腿右X;
      态.腿右Z = 目腿右Z;
      态.膝右X = 目膝右X;
      态.鞋右X = 目鞋右X;
      态.鞋右Z = 目鞋右Z;
    } else {
      态.躯干X = 逼近(态.躯干X, 目躯干X, 机身阻尼);
      态.躯干Y = 逼近(态.躯干Y, 目躯干Y, 机身阻尼);
      态.躯干Z = 逼近(态.躯干Z, 目躯干Z, 机身阻尼);
      态.躯干旋X = 逼近(态.躯干旋X, 目躯干旋X, 机身阻尼);
      态.躯干旋Y = 逼近角(态.躯干旋Y, 目躯干旋Y, 机身阻尼);
      态.躯干旋Z = 逼近(态.躯干旋Z, 目躯干旋Z, 机身阻尼);
      态.躯干缩X = 逼近(态.躯干缩X, 目躯干缩X, 机身阻尼);
      态.躯干缩Y = 逼近(态.躯干缩Y, 目躯干缩Y, 机身阻尼);
      态.躯干缩Z = 逼近(态.躯干缩Z, 目躯干缩Z, 机身阻尼);

      态.上身旋X = 逼近(态.上身旋X, 目上身旋X, 机身阻尼);
      态.上身旋Y = 逼近(态.上身旋Y, 目上身旋Y, 机身阻尼);
      态.上身旋Z = 逼近(态.上身旋Z, 目上身旋Z, 机身阻尼);
      态.头旋X = 逼近(态.头旋X, 目头旋X, 机身阻尼);
      态.头旋Y = 逼近(态.头旋Y, 目头旋Y, 机身阻尼);
      态.头旋Z = 逼近(态.头旋Z, 目头旋Z, 机身阻尼);

      态.肩左X = 逼近(态.肩左X, 目肩左X, 肢体阻尼);
      态.肩左Y = 逼近(态.肩左Y, 目肩左Y, 肢体阻尼);
      态.肩左Z = 逼近(态.肩左Z, 目肩左Z, 肢体阻尼);
      态.肩右X = 逼近(态.肩右X, 目肩右X, 肢体阻尼);
      态.肩右Y = 逼近(态.肩右Y, 目肩右Y, 肢体阻尼);
      态.肩右Z = 逼近(态.肩右Z, 目肩右Z, 肢体阻尼);
      态.肘左X = 逼近(态.肘左X, 目肘左X, 肢体阻尼);
      态.肘右X = 逼近(态.肘右X, 目肘右X, 肢体阻尼);

      态.腿左X = 逼近(态.腿左X, 目腿左X, 肢体阻尼);
      态.腿左Z = 逼近(态.腿左Z, 目腿左Z, 肢体阻尼);
      态.膝左X = 逼近(态.膝左X, 目膝左X, 肢体阻尼);
      态.鞋左X = 逼近(态.鞋左X, 目鞋左X, 肢体阻尼);
      态.鞋左Z = 逼近(态.鞋左Z, 目鞋左Z, 肢体阻尼);
      态.腿右X = 逼近(态.腿右X, 目腿右X, 肢体阻尼);
      态.腿右Z = 逼近(态.腿右Z, 目腿右Z, 肢体阻尼);
      态.膝右X = 逼近(态.膝右X, 目膝右X, 肢体阻尼);
      态.鞋右X = 逼近(态.鞋右X, 目鞋右X, 肢体阻尼);
      态.鞋右Z = 逼近(态.鞋右Z, 目鞋右Z, 肢体阻尼);
    }

    // 应用平滑后的躯干、上身、头部、双臂
    this.躯干.position.set(态.躯干X, 态.躯干Y, 态.躯干Z);
    this.躯干.rotation.set(态.躯干旋X, 态.躯干旋Y, 态.躯干旋Z);
    this.躯干.scale.set(态.躯干缩X, 态.躯干缩Y, 态.躯干缩Z);
    this.上身枢.position.set(0, 胯高 + 0.06 * k, 0);
    this.上身枢.rotation.set(态.上身旋X, 态.上身旋Y, 态.上身旋Z);

    this.头部.position.set(
      (惯性态.离心甩 * 0.042 + 惯性态.横震 * 0.032) * k,
      0.44 * k,
      (0.01 + (正在跑动 ? Math.sin(实际相位 * 2) * 0.024 * 跑势强度 : 0)) * k
    );
    this.头部.rotation.set(
      态.头旋X - 惯性态.纵拉 * 0.11,
      态.头旋Y,
      态.头旋Z - 惯性态.离心甩 * 0.25 - 惯性态.横震 * 0.18
    );

    // 二阶弹性弹簧天线：加大弹跳甩动与离心回弹幅度
    const 躯干垂速 = (态.躯干Y - this.上一躯干Y) / dt;
    this.上一躯干Y = 态.躯干Y;
    const 弹簧目标X = -惯性态.纵拉 * 0.48 - (正在跑动 ? 0.26 * 跑势强度 : 0) - Math.max(-0.65, Math.min(0.65, 躯干垂速 * 0.42));
    const 弹簧目标Z = -惯性态.离心甩 * 0.62 - 惯性态.横震 * 0.38 - 态.躯干旋Z * 0.58;
    const 弹簧刚度 = 是死亡 ? 260 : 220;
    const 弹簧阻尼 = 是死亡 ? 32 : 7.2;
    this.天线速X += ((弹簧目标X - this.天线角X) * 弹簧刚度 - this.天线速X * 弹簧阻尼) * dt;
    this.天线速Z += ((弹簧目标Z - this.天线角Z) * 弹簧刚度 - this.天线速Z * 弹簧阻尼) * dt;
    this.天线角X = Math.max(-0.95, Math.min(0.95, this.天线角X + this.天线速X * dt));
    this.天线角Z = Math.max(-0.95, Math.min(0.95, this.天线角Z + this.天线速Z * dt));
    this.弹簧天线枢.rotation.set(this.天线角X, 0, this.天线角Z);

    this.肩左.rotation.set(态.肩左X, 态.肩左Y, 态.肩左Z);
    this.肩右.rotation.set(态.肩右X, 态.肩右Y, 态.肩右Z);
    this.肘左.rotation.set(态.肘左X, 0, 0);
    this.肘右.rotation.set(态.肘右X, 0, 0);

    // 8. 双腿步态与防穿模校验
    if (!是死亡) {
      this.躯干.position.y += 胯高 * (1.0 - Math.cos(this.躯干.rotation.x) * Math.cos(this.躯干.rotation.z));
    }
    this.躯干.updateMatrix();

    let 左最低Y = 0;
    let 右最低Y = 0;
    let 左地高 = 0;
    let 右地高 = 0;
    let 左最高差 = -999;
    let 右最高差 = -999;

    const 计算并落位单腿 = (
      腿根: THREE.Group,
      膝盖: THREE.Group,
      鞋: THREE.Group,
      符号: number
    ) => {
      const 躯干侧倾 = this.躯干.rotation.z;
      腿根.scale.set(1, 1, 1);
      鞋.scale.set(1, 1, 1);

      if (是捣乱 && 符号 === 攻向) {
        计算三段侧踹髋四元数(腿根.quaternion, 攻向, 踹相);
        膝盖.rotation.set(1.57 * 踹相.屈膝度, 0, 0);
        鞋.rotation.set(0.22 * 踹相.蹬腿度 - 0.22 * 踹相.屈膝度, 0, 攻向 * 0.24 * 踹相.蹬腿度);
        腿根.scale.set(1 + 0.16 * 踹相.蹬腿度, 1 + 0.72 * 踹相.蹬腿度, 1 + 0.16 * 踹相.蹬腿度);
        鞋.scale.setScalar(1 + 0.32 * 踹相.蹬腿度);
      } else if (符号 < 0) {
        腿根.rotation.set(态.腿左X, 0, 态.腿左Z);
        膝盖.rotation.set(态.膝左X, 0, 0);
        鞋.rotation.set(态.鞋左X, 0, -(躯干侧倾 + 态.腿左Z));
      } else {
        腿根.rotation.set(态.腿右X, 0, 态.腿右Z);
        膝盖.rotation.set(态.膝右X, 0, 0);
        鞋.rotation.set(态.鞋右X, 0, -(躯干侧倾 + 态.腿右Z));
      }

      腿根.updateMatrix();
      膝盖.updateMatrix();
      鞋.updateMatrix();
      _临时矩阵A.multiplyMatrices(this.躯干.matrix, 腿根.matrix).multiply(膝盖.matrix).multiply(鞋.matrix);

      _临时向量.set(0, 0, -0.13 * k).applyMatrix4(_临时矩阵A);
      const 跟x = _临时向量.x;
      const 跟y = _临时向量.y;
      const 跟z = _临时向量.z;
      _临时向量2.set(0, 0, 0.02 * k).applyMatrix4(_临时矩阵A);
      const 中y = _临时向量2.y;
      _临时向量3.set(0, 0, 0.18 * k).applyMatrix4(_临时矩阵A);
      const 尖x = _临时向量3.x;
      const 尖y = _临时向量3.y;
      const 尖z = _临时向量3.z;

      const 最低Y = Math.min(跟y, 中y, 尖y);
      const 地面高 = Math.max(获取局部地面高度(跟x, 跟z, 环境), 获取局部地面高度(尖x, 尖z, 环境));
      return { 最低Y, 地面高, 差值: 地面高 + 0.006 - 最低Y };
    };

    const 左测 = 计算并落位单腿(this.腿左, this.小腿左, this.鞋左, -1);
    const 右测 = 计算并落位单腿(this.腿右, this.小腿右, this.鞋右, 1);
    左最低Y = 左测.最低Y;
    左地高 = 左测.地面高;
    左最高差 = 左测.差值;
    右最低Y = 右测.最低Y;
    右地高 = 右测.地面高;
    右最高差 = 右测.差值;

    if (!环境?.是否腾空 && !是飞天 && !是复位飞) {
      const 最小防穿差 = Math.max(左最高差, 右最高差);
      const 腾空兜底 = 正在跑动 || this.当前动作 === '庆祝' || this.当前动作 === '失控' ? Math.max(左地高, 右地高) : -999;
      const 目标撑差 = 是死亡 ? Math.max(0, 最小防穿差) : Math.max(最小防穿差, 腾空兜底);
      this.平滑支撑Y += (目标撑差 - this.平滑支撑Y) * (1 - Math.exp(-26 * dt));
      const 终抬 = 是死亡 ? Math.max(0, 最小防穿差) : Math.max(this.平滑支撑Y, 最小防穿差 - 0.004);
      this.躯干.position.y += 终抬;
      左最低Y += 终抬;
      右最低Y += 终抬;
      this.躯干.updateMatrix();
    }

    if (this.漂移触点组[0]) {
      this.漂移触点组[0].贴地 =
        !环境?.是否腾空 &&
        !是飞天 &&
        !是死亡 &&
        !是复位飞 &&
        !(是捣乱 && 攻向 < 0) &&
        this.当前动作 !== '庆祝' &&
        this.当前动作 !== '失控' &&
        (!正在跑动 || 左最低Y - 左地高 < 0.06);
    }
    if (this.漂移触点组[1]) {
      this.漂移触点组[1].贴地 =
        !环境?.是否腾空 &&
        !是飞天 &&
        !是死亡 &&
        !是复位飞 &&
        !(是捣乱 && 攻向 > 0) &&
        this.当前动作 !== '庆祝' &&
        this.当前动作 !== '失控' &&
        (!正在跑动 || 右最低Y - 右地高 < 0.06);
    }

    // 9. 全身拖尾残影采样
    this.模型组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    const _模型逆四元数 = _临时逆四元数.copy(_临时模型四元数).invert();
    const _当前后移向量 = _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.全身残影队列) {
      g.存活时间 += 增量;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.5);
        const 后飘速度 = 有效速 < 8 ? 10 : 有效速 < 30 ? 4.5 : 2.2;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * 增量);

        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_模型逆四元数).multiply(g.世界四元数);

        const 缩减 = 1.0 - 进度 * 0.12;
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
    const 全身采样间隔 = 是大喷 ? 0.018 : 是双喷 ? 0.024 : 0.034;
    if (全身残影触发) {
      this.全身残影计时 += 增量;
      if (this.全身残影计时 >= 全身采样间隔) {
        this.全身残影计时 = 0;
        const 可用 =
          this.全身残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.全身残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));

        可用.躯干.position.copy(this.躯干.position);
        可用.躯干.rotation.copy(this.躯干.rotation);
        可用.上身枢.position.copy(this.上身枢.position);
        可用.上身枢.rotation.copy(this.上身枢.rotation);
        可用.头部.position.copy(this.头部.position);
        可用.头部.rotation.copy(this.头部.rotation);
        可用.发条枢.rotation.copy(this.发条枢.rotation);
        可用.肩左.rotation.copy(this.肩左.rotation);
        可用.肘左.rotation.copy(this.肘左.rotation);
        可用.肩右.rotation.copy(this.肩右.rotation);
        可用.肘右.rotation.copy(this.肘右.rotation);
        可用.腿左.quaternion.copy(this.腿左.quaternion);
        可用.小腿左.rotation.copy(this.小腿左.rotation);
        可用.鞋左.rotation.copy(this.鞋左.rotation);
        可用.腿右.quaternion.copy(this.腿右.quaternion);
        可用.小腿右.rotation.copy(this.小腿右.rotation);
        可用.鞋右.rotation.copy(this.鞋右.rotation);

        this.模型组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_当前后移向量, 0.25);
        可用.世界四元数.copy(_临时模型四元数);
        可用.后移方向.copy(_当前后移向量);
        可用.生成缩放.copy(this.模型组.scale);

        可用.材质.color.setHex(是大喷 ? 0x38bdf8 : 是双喷 ? 0xfbbf24 : 0xf97316);
        可用.初始透明度 = 是大喷 ? 0.42 : 是双喷 ? 0.34 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.22 : 是双喷 ? 0.19 : 0.15;
      }
    }
  }
}
