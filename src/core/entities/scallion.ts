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
  _临时逆四元数,
  _临时模型四元数,
  获取局部地面高度,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';

let 缓存大葱纹理: THREE.CanvasTexture | null = null;
function 获取大葱纹理(): THREE.CanvasTexture {
  if (缓存大葱纹理) return 缓存大葱纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // y=0 对应模型前端(+Z/底端 葱白根头)，y=512 对应顶端(葱绿叶鞘)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#f3f1dc');
  grad.addColorStop(0.10, '#fcfef7');
  grad.addColorStop(0.40, '#f4fae4');
  grad.addColorStop(0.60, '#c2ea96');
  grad.addColorStop(0.80, '#54bd4b');
  grad.addColorStop(1.0, '#2f9638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 纵向鲜脆植物维管束纤维纹与水润高光条
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(24,105,36,0.075)';
    ctx.fillRect(x, 0, 2, 512);
  }
  // 葱白转葱青处斜交包覆的薄皮叶鞘边缘纹（层次感更自然）
  for (let i = 0; i < 4; i++) {
    const y0 = 232 + i * 54;
    ctx.strokeStyle = 'rgba(255,255,244,0.52)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(170, y0 - 26, 340, y0 + 26, 512, y0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 120, 42, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y0 + 4);
    ctx.bezierCurveTo(170, y0 - 22, 340, y0 + 30, 512, y0 + 4);
    ctx.stroke();
  }
  // 葱根底端保留轻微温润米黄角质圈与晶莹水珠点缀（干净不脏）
  ctx.fillStyle = 'rgba(225, 206, 155, 0.25)';
  for (let i = 0; i < 28; i++) {
    ctx.beginPath();
    ctx.arc((i * 73) % 512, 8 + ((i * 19) % 26), 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 22; i++) {
    ctx.beginPath();
    ctx.arc((i * 89 + 24) % 512, 130 + ((i * 53) % 340), 2 + (i % 2.5), 0, Math.PI * 2);
    ctx.fill();
  }

  缓存大葱纹理 = new THREE.CanvasTexture(canvas);
  缓存大葱纹理.wrapS = THREE.RepeatWrapping;
  缓存大葱纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存大葱纹理;
}

let 缓存葱叶纹理: THREE.CanvasTexture | null = null;
function 获取葱叶纹理(): THREE.CanvasTexture {
  if (缓存葱叶纹理) return 缓存葱叶纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // 底端 y=256 (uv.y=0) 严格衔接大葱顶部 #2f9638，向上渐变成浓翠鲜嫩葱绿
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#58cf54');
  grad.addColorStop(0.45, '#288f31');
  grad.addColorStop(1, '#2f9638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(195,255,170,0.18)' : 'rgba(12,52,18,0.12)';
    ctx.fillRect(x, 0, 2.5, 256);
  }
  缓存葱叶纹理 = new THREE.CanvasTexture(canvas);
  缓存葱叶纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存葱叶纹理;
}

let 缓存砂纸纹理: THREE.CanvasTexture | null = null;
function 获取砂纸纹理(): THREE.CanvasTexture {
  if (缓存砂纸纹理) return 缓存砂纸纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#32363e' : '#101216';
    ctx.fillRect((i * 73) % 256, (i * 139) % 256, 2, 2);
  }
  // 砂纸上的粉笔手绘粗箭头与侧边防滑条
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 206);
  ctx.lineTo(128, 48);
  ctx.moveTo(86, 92);
  ctx.lineTo(128, 48);
  ctx.lineTo(170, 92);
  ctx.stroke();

  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(30, 128);
  ctx.lineTo(226, 128);
  ctx.stroke();

  缓存砂纸纹理 = new THREE.CanvasTexture(canvas);
  缓存砂纸纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存砂纸纹理;
}

let 缓存菜牌纹理: THREE.CanvasTexture | null = null;
function 获取菜牌纹理(): THREE.CanvasTexture {
  if (缓存菜牌纹理) return 缓存菜牌纹理;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffe135';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#fff59d';
  ctx.fillRect(14, 14, 228, 100);
  ctx.strokeStyle = '#d32f2f';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 108);
  ctx.fillStyle = '#c62828';
  ctx.font = 'bold 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('鲜葱特价', 134, 66);
  缓存菜牌纹理 = new THREE.CanvasTexture(canvas);
  缓存菜牌纹理.colorSpace = THREE.SRGBColorSpace;
  return 缓存菜牌纹理;
}

function 创建圆角块(宽: number, 高: number, 深: number, 圆角: number, 斜 = 0.012): THREE.ExtrudeGeometry {
  const hw = 宽 * 0.5 - 斜;
  const hh = 高 * 0.5 - 斜;
  const r = Math.min(圆角, hw * 0.9, hh * 0.9);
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
  const 内深 = Math.max(0.002, 深 - 斜 * 2);
  const 几 = new THREE.ExtrudeGeometry(s, {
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

function 创建弧形葱叶段几何(
  底半径: number,
  顶半径: number,
  长: number,
  微弧弯 = 0.024,
  闭合尖端 = false
): THREE.LatheGeometry {
  const 点表: THREE.Vector2[] = [];
  const 分段 = 12;
  if (!闭合尖端) {
    点表.push(new THREE.Vector2(底半径 * 0.4, 0));
  } else {
    点表.push(new THREE.Vector2(底半径 * 0.4, 0));
  }
  for (let i = 0; i <= 分段; i++) {
    const s = i / 分段;
    const y = s * 长;
    let r = 底半径 + (顶半径 - 底半径) * s;
    if (闭合尖端 && s > 0.72) {
      const kTip = (s - 0.72) / 0.28;
      r *= Math.max(0.001, Math.cos(kTip * Math.PI * 0.5));
    } else if (!闭合尖端) {
      r += Math.sin(s * Math.PI) * 底半径 * 0.05;
    }
    点表.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  if (闭合尖端) {
    点表.push(new THREE.Vector2(0, 长));
  }
  const 几 = new THREE.LatheGeometry(点表, 14);
  if (微弧弯 !== 0) {
    const pos = 几.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const s = Math.max(0, Math.min(1, y / Math.max(1e-5, 长)));
      pos.setZ(i, pos.getZ(i) + s * s * 微弧弯);
    }
    pos.needsUpdate = true;
  }
  几.computeVertexNormals();
  return 几;
}

export class 葱仔仔模型 extends 基类模型 {
  private 滑板组: THREE.Group = new THREE.Group();
  private 前桥枢: THREE.Group = new THREE.Group();
  private 后桥枢: THREE.Group = new THREE.Group();
  private 滚轮列表: THREE.Mesh[] = [];
  private 滚轮角 = 0;

  private 葱身: THREE.Group = new THREE.Group();
  private 左腿枢: THREE.Group = new THREE.Group();
  private 右腿枢: THREE.Group = new THREE.Group();
  private 左臂枢: THREE.Group = new THREE.Group();
  private 右臂枢: THREE.Group = new THREE.Group();

  private 眉左: THREE.Mesh | null = null;
  private 眉右: THREE.Mesh | null = null;
  private 左眼组: THREE.Group = new THREE.Group();
  private 右眼组: THREE.Group = new THREE.Group();
  private 菜牌: THREE.Group | null = null;
  private 叶发根: THREE.Group = new THREE.Group();
  private 尾叶群: {
    基组: THREE.Group;
    中节: THREE.Group;
    梢节: THREE.Group;
    基准XRot: number;
    基准ZRot: number;
    偏Y: number;
    相位: number;
  }[] = [];

  private 残影队列: {
    mesh: THREE.Group;
    材质: THREE.MeshBasicMaterial;
    世界坐标: THREE.Vector3;
    世界四元数: THREE.Quaternion;
    后移方向: THREE.Vector3;
    生成缩放: THREE.Vector3;
    初始透明度: number;
    存活时间: number;
    寿命: number;
  }[] = [];
  private 残影采样计时 = 0;
  private 惯性 = new 角色惯性器();

  constructor() {
    super('scallion', '葱仔仔', '');
    this.参数 = { 葱粗细: 0.42, 葱叶高度: 1.85 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '葱粗细', 名称: '大葱粗度', 类型: '数字', 最小值: 0.30, 最大值: 0.60, 步长: 0.04, 默认值: 0.42 },
      { 键: '葱叶高度', 名称: '葱绿高度', 类型: '数字', 最小值: 1.2, 最大值: 2.8, 步长: 0.1, 默认值: 1.85 },
    ];
  }

  构建() {
    this.滑板组 = new THREE.Group();
    this.模型组.add(this.滑板组);
    this.葱身 = new THREE.Group();
    this.葱身.position.set(0, 0.285, 0.02);
    this.滑板组.add(this.葱身);

    const 粗 = Number(this.参数.葱粗细) || 0.42;

    const 大葱材质 = new THREE.MeshStandardMaterial({
      map: 获取大葱纹理(),
      roughness: 0.38,
      metalness: 0.02,
    });
    const 葱叶材质 = new THREE.MeshStandardMaterial({
      map: 获取葱叶纹理(),
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const 葱心深绿 = 粗糙着色(0x0f3b14);
    const 短肢白 = 粗糙着色(0xf2f6e6);
    const 根须褐 = 粗糙着色(0x8c7048);
    const 红胶带材 = 光滑着色(0xe53935);
    const 黑砂纸材 = new THREE.MeshStandardMaterial({
      map: 获取砂纸纹理(),
      roughness: 0.94,
      metalness: 0.04,
    });
    const 枫木板材 = new THREE.MeshStandardMaterial({
      color: 0xc27d42,
      roughness: 0.56,
      metalness: 0.04,
    });
    const 板底彩条 = 光滑着色(0x16a34a);
    const 铝桥材 = 金属着色(0xcbd5e1);
    const 滑板轮绿 = 光滑着色(0x84cc16);
    const 轮毂银 = 金属着色(0xe2e8f0);
    const 鞋红材 = 粗糙着色(0xdc2626);
    const 鞋底白 = 粗糙着色(0xf8fafc);

    // -----------------------------------------
    // 1. 真正立体的翘头漂移滑板（圆润倒角枫木板面 + 彩绘底板 + 铝合金T字转向桥 + 倒角聚氨酯滑板轮）
    // -----------------------------------------
    const 轮半 = 0.135;
    const 桥中心Y = 轮半;
    const 板底Y = 0.245;

    // 弯翘一体圆润板面几何（中段平踏板 + 前后翘头翘尾 + 边缘圆角倒棱）
    const 板几何 = new THREE.BoxGeometry(0.76, 0.046, 2.08, 8, 2, 26);
    const 板pos = 板几何.attributes.position;
    for (let i = 0; i < 板pos.count; i++) {
      const x = 板pos.getX(i);
      const y = 板pos.getY(i);
      const z = 板pos.getZ(i);
      const az = Math.abs(z);
      const 宽缩 = az > 0.68 ? Math.sqrt(Math.max(0.06, 1.0 - Math.pow((az - 0.68) / 0.37, 2))) : 1.0;
      const 翘起Y = az > 0.54 ? Math.pow((az - 0.54) / 0.50, 1.45) * 0.185 : 0;
      const 脚窝弧 = Math.pow(Math.abs(x) / 0.38, 2) * 0.015;
      const 边倒圆 = Math.abs(x) > 0.32 ? 0.72 : 1.0;
      板pos.setXYZ(i, x * 宽缩, y * 边倒圆 + 翘起Y + 脚窝弧, z);
    }
    板几何.computeVertexNormals();
    const 木板底 = new THREE.Mesh(板几何, 枫木板材);
    木板底.position.y = 板底Y;
    木板底.castShadow = true;
    木板底.receiveShadow = true;
    this.滑板组.add(木板底);

    // 贴合在木板顶面的防滑黑砂纸（带手绘箭头与防滑条）
    const 砂纸几 = new THREE.BoxGeometry(0.70, 0.012, 1.98, 6, 1, 26);
    const 砂pos = 砂纸几.attributes.position;
    for (let i = 0; i < 砂pos.count; i++) {
      const x = 砂pos.getX(i);
      const y = 砂pos.getY(i);
      const z = 砂pos.getZ(i);
      const az = Math.abs(z);
      const 宽缩 = az > 0.66 ? Math.sqrt(Math.max(0.06, 1.0 - Math.pow((az - 0.66) / 0.34, 2))) : 1.0;
      const 翘起Y = az > 0.54 ? Math.pow((az - 0.54) / 0.50, 1.45) * 0.185 : 0;
      const 脚窝弧 = Math.pow(Math.abs(x) / 0.35, 2) * 0.015;
      砂pos.setXYZ(i, x * 宽缩, y + 翘起Y + 脚窝弧, z);
    }
    砂纸几.computeVertexNormals();
    const 砂纸盖 = new THREE.Mesh(砂纸几, 黑砂纸材);
    砂纸盖.position.y = 板底Y + 0.025;
    砂纸盖.receiveShadow = true;
    this.滑板组.add(砂纸盖);

    // 砂纸上的 8 颗银色桥钉帽
    const 桥钉几 = new THREE.CylinderGeometry(0.012, 0.012, 0.008, 6);
    for (const tz of [-0.58, -0.46, 0.46, 0.58]) {
      for (const tx of [-0.075, 0.075]) {
        const 钉 = new THREE.Mesh(桥钉几, 轮毂银);
        钉.position.set(tx, 板底Y + 0.032, tz);
        this.滑板组.add(钉);
      }
    }

    // 板底绿色圆角彩绘主条纹
    const 底彩纹 = new THREE.Mesh(创建圆角块(0.28, 0.016, 1.18, 0.06, 0.005), 板底彩条);
    底彩纹.position.set(0, 板底Y - 0.022, 0);
    this.滑板组.add(底彩纹);

    // 倒角聚氨酯滑板轮几何（带侧边圆弧与轴承凹槽）
    const 滑板轮轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.045, -0.056),
      new THREE.Vector2(轮半 * 0.84, -0.056),
      new THREE.Vector2(轮半, -0.036),
      new THREE.Vector2(轮半, 0.036),
      new THREE.Vector2(轮半 * 0.84, 0.056),
      new THREE.Vector2(0.045, 0.056),
    ];
    const 滑板轮几 = new THREE.LatheGeometry(滑板轮轮廓, 18);
    滑板轮几.rotateZ(Math.PI / 2);
    滑板轮几.computeVertexNormals();

    // 前后转向金属桥与 4 颗倒角滑板轮
    this.滚轮列表 = [];
    this.漂移触点组 = [];
    const 底座板几 = 创建圆角块(0.22, 0.026, 0.24, 0.03, 0.006);
    const 建滑板桥与轮 = (z轴: number, 是前桥: boolean) => {
      const 桥枢 = new THREE.Group();
      桥枢.position.set(0, 桥中心Y, z轴);
      this.滑板组.add(桥枢);

      const 底座 = new THREE.Mesh(底座板几, 铝桥材);
      底座.position.y = 0.098;
      const 主销柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.115, 8), 轮毂银);
      主销柱.position.set(0, 0.048, 是前桥 ? -0.012 : 0.012);
      主销柱.rotation.x = 是前桥 ? 0.25 : -0.25;
      const 减震垫 = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.068, 10), 红胶带材);
      减震垫.position.set(0, 0.052, 是前桥 ? -0.010 : 0.010);
      const 桥翼 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.34, 10), 铝桥材);
      桥翼.rotation.z = Math.PI / 2;
      const 轮轴杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.86, 10), 铝桥材);
      轮轴杆.rotation.z = Math.PI / 2;
      桥枢.add(底座, 主销柱, 减震垫, 桥翼, 轮轴杆);

      for (const sx of [-1, 1]) {
        const 轮 = new THREE.Mesh(滑板轮几, 滑板轮绿);
        轮.position.set(sx * 0.39, 0, 0);
        轮.castShadow = true;

        const 轴承盖 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.105, 12), 轮毂银);
        轴承盖.rotation.z = Math.PI / 2;
        const 轴螺母 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.125, 6), 铝桥材);
        轴螺母.rotation.z = Math.PI / 2;
        轮.add(轴承盖, 轴螺母);
        桥枢.add(轮);
        this.滚轮列表.push(轮);

        const 触点 = new THREE.Object3D();
        触点.position.set(sx * 0.39, -轮半, 0);
        桥枢.add(触点);
        this.漂移触点组.push({
          键后缀: 'scallion-w-' + (是前桥 ? 'f' : 'r') + (sx > 0 ? 'l' : 'r'),
          挂点: 触点,
          贴地: true,
          宽: 0.14,
          轨色: [0.22, 0.56, 0.18],
          烟色: [0.78, 0.96, 0.62],
          烟起大: 0.95,
          烟终大: 2.8,
          烟频: 30,
          烟浓: 0.38,
          有火花: false,
          世界坐标: new THREE.Vector3(),
        });
      }
      return 桥枢;
    };
    this.前桥枢 = 建滑板桥与轮(0.52, true);
    this.后桥枢 = 建滑板桥与轮(-0.52, false);

    // -----------------------------------------
    // 2. 站立滑板短腿帆布板鞋 + 竖直“葱白既是脑袋也是身体”主体 + 叠层葱鞘 + 红胶带菜牌
    // -----------------------------------------
    const 短腿轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.056, -0.235),
      new THREE.Vector2(0.068, -0.155),
      new THREE.Vector2(0.076, -0.065),
      new THREE.Vector2(0.082, 0.02),
      new THREE.Vector2(0.04, 0.05),
    ];
    const 短腿几 = new THREE.LatheGeometry(短腿轮廓, 12);
    短腿几.computeVertexNormals();
    const 鞋底几 = 创建圆角块(0.165, 0.042, 0.275, 0.068, 0.010);
    const 鞋身几 = 创建圆角块(0.146, 0.078, 0.235, 0.058, 0.016);

    const 建滑板短腿 = (脚X: number, 脚Z: number, 站位角: number) => {
      const 枢 = new THREE.Group();
      枢.position.set(脚X, 0.25, 脚Z);
      枢.rotation.y = 站位角;

      const 腿柱 = new THREE.Mesh(短腿几, 短肢白);
      腿柱.castShadow = true;
      枢.add(腿柱);

      // 小袜口护踝圈
      const 袜口 = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.018, 8, 14), 鞋底白);
      袜口.rotation.x = Math.PI / 2;
      袜口.position.set(0, -0.155, 0.005);
      枢.add(袜口);

      // 圆润立体帆布小板鞋（白橡胶底 + 翘头白包头 + 红帆布鞋身 + 两条白鞋带）
      const 小滑板鞋 = new THREE.Group();
      小滑板鞋.position.set(0, -0.245, 0.032);
      const 鞋底 = new THREE.Mesh(鞋底几, 鞋底白);
      鞋底.position.y = 0.020;
      const 鞋面 = new THREE.Mesh(鞋身几, 鞋红材);
      鞋面.position.set(0, 0.064, -0.012);
      const 鞋包头 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), 鞋底白);
      鞋包头.scale.set(1.06, 0.56, 0.92);
      鞋包头.position.set(0, 0.046, 0.088);
      小滑板鞋.add(鞋底, 鞋面, 鞋包头);
      for (const lz of [0.020, 0.056]) {
        const 鞋带 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.072, 4, 8), 鞋底白);
        鞋带.rotation.z = Math.PI / 2;
        鞋带.position.set(0, 0.102, lz);
        小滑板鞋.add(鞋带);
      }
      小滑板鞋.castShadow = true;
      枢.add(小滑板鞋);

      this.葱身.add(枢);
      return 枢;
    };
    this.左腿枢 = 建滑板短腿(0.12, 0.24, -0.28);
    this.右腿枢 = 建滑板短腿(-0.12, -0.24, 0.22);

    // 竖直饱满大葱身躯与脑袋一体（底端为白胖葱头，顶部自然收束到 0.90*粗 无缝接出大根葱绿主茎）
    const 葱身底Y = 0.20;
    const 葱身高 = 1.18;
    const 轮廓点: THREE.Vector2[] = [];
    const 采样数 = 26;
    for (let i = 0; i <= 采样数; i++) {
      const s = i / 采样数; // 0 = 底部白葱头, 1 = 顶部葱绿主茎接缝(y=1.38, r=0.90*粗)
      const y = 葱身底Y + s * 葱身高;
      let r = 粗;
      if (s < 0.10) {
        const u = 1.0 - s / 0.10;
        r = 粗 * 1.16 * Math.sqrt(Math.max(0.02, 1.0 - u * u * 0.90));
      } else if (s < 0.42) {
        r = 粗 * (1.16 - Math.sin(((s - 0.10) / 0.32) * (Math.PI * 0.5)) * 0.18);
      } else if (s < 0.80) {
        r = 粗 * (0.98 - ((s - 0.42) / 0.38) * 0.08);
      } else {
        r = 粗 * 0.90;
      }
      轮廓点.push(new THREE.Vector2(r, y));
    }
    const 葱体几何 = new THREE.LatheGeometry(轮廓点, 26);
    // 翻转 UV.v 使 CanvasTexture 的 y=0(葱白)贴到底部葱头、y=512(葱绿 #2f9638)严丝合缝贴到顶部(y=1.38)
    const 葱uv = 葱体几何.attributes.uv;
    for (let i = 0; i < 葱uv.count; i++) {
      葱uv.setY(i, 1.0 - 葱uv.getY(i));
    }
    葱uv.needsUpdate = true;
    葱体几何.computeVertexNormals();
    const 葱体网格 = new THREE.Mesh(葱体几何, 大葱材质);
    葱体网格.castShadow = true;
    this.葱身.add(葱体网格);

    // 大葱中上段两圈微凸的天然斜叶鞘叠边（增加鲜葱多层外衣的立体植物质感）
    const 葱鞘青材 = 粗糙着色(0x8fd674);
    const 葱鞘深材 = 粗糙着色(0x41ad46);
    const 下鞘环 = new THREE.Mesh(new THREE.TorusGeometry(粗 * 0.942, 0.016, 8, 26), 葱鞘青材);
    下鞘环.rotation.set(Math.PI / 2 - 0.14, 0, 0.08);
    下鞘环.position.set(0, 0.96, 0);
    const 上鞘环 = new THREE.Mesh(new THREE.TorusGeometry(粗 * 0.906, 0.015, 8, 26), 葱鞘深材);
    上鞘环.rotation.set(Math.PI / 2 + 0.12, 0, -0.06);
    上鞘环.position.set(0, 1.24, 0);
    this.葱身.add(下鞘环, 上鞘环);

    // 绑在葱白肚子上的加厚红胶带（带折角叠头、金属挂孔环与圆角“鲜葱特价”小菜牌）
    const 红腰带 = new THREE.Mesh(new THREE.TorusGeometry(粗 * 1.135, 0.038, 10, 26), 红胶带材);
    红腰带.rotation.x = Math.PI / 2;
    红腰带.scale.set(1.0, 1.0, 1.35);
    红腰带.position.set(0, 0.46, 0);
    this.葱身.add(红腰带);

    const 胶带叠头 = new THREE.Mesh(创建圆角块(0.08, 0.09, 0.032, 0.018, 0.008), 红胶带材);
    胶带叠头.position.set(粗 * 1.14, 0.46, 0.06);
    胶带叠头.rotation.y = -0.35;
    this.葱身.add(胶带叠头);

    this.菜牌 = new THREE.Group();
    this.菜牌.position.set(粗 * 1.17, 0.47, -0.03);
    const 挂绳弧线 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.01, 0.01, 0),
      new THREE.Vector3(0.06, -0.02, -0.01),
      new THREE.Vector3(0.11, -0.07, -0.015),
    ]);
    const 挂绳 = new THREE.Mesh(new THREE.TubeGeometry(挂绳弧线, 8, 0.011, 6, false), 根须褐);
    const 金属孔环 = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12), 轮毂银);
    金属孔环.position.set(0.11, -0.072, -0.015);
    金属孔环.rotation.y = Math.PI * 0.28;
    const 牌面 = new THREE.Mesh(
      创建圆角块(0.44, 0.23, 0.028, 0.035, 0.007),
      new THREE.MeshStandardMaterial({ map: 获取菜牌纹理(), roughness: 0.46 })
    );
    牌面.position.set(0.25, -0.105, -0.02);
    牌面.rotation.y = Math.PI * 0.28;
    牌面.castShadow = true;
    this.菜牌.add(挂绳, 金属孔环, 牌面);
    this.葱身.add(this.菜牌);

    // -----------------------------------------
    // 3. 葱白上位萌系豆豆眼 + 贴脸圆润胶囊眉 + 粉腮（无嘴无下须）
    // -----------------------------------------
    const 黑豆眼材 = new THREE.MeshPhysicalMaterial({
      color: 0x0b0c10,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });
    const 高光白材 = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const 眉材 = 粗糙着色(0x15803d);
    const 腮红材 = 光滑着色(0xff8ca2);

    // 将胶囊眉横向倒平并微弯贴合葱身圆弧，保留 rotation.z 直接控眉怒角
    const 弯眉几 = new THREE.CapsuleGeometry(0.021, 0.095, 6, 10);
    弯眉几.rotateZ(Math.PI * 0.5);
    const 弯眉pos = 弯眉几.attributes.position;
    for (let i = 0; i < 弯眉pos.count; i++) {
      const mx = 弯眉pos.getX(i);
      const my = 弯眉pos.getY(i);
      const mz = 弯眉pos.getZ(i);
      弯眉pos.setY(i, my + (0.0025 - mx * mx * 1.4));
      弯眉pos.setZ(i, mz - mx * mx * 1.8);
    }
    弯眉几.computeVertexNormals();

    this.左眼组 = new THREE.Group();
    this.右眼组 = new THREE.Group();
    for (const sx of [-1, 1]) {
      const 眼组 = sx > 0 ? this.左眼组 : this.右眼组;
      眼组.position.set(sx * (粗 * 0.44), 0.96, 粗 * 0.87);
      眼组.rotation.y = sx * 0.40;
      const 豆眼 = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 12), 黑豆眼材);
      豆眼.scale.set(0.88, 1.32, 0.56);
      const 主亮斑 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), 高光白材);
      主亮斑.position.set(0.016, 0.036, 0.030);
      const 次反光 = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), 高光白材);
      次反光.position.set(-0.015, -0.028, 0.031);
      眼组.add(豆眼, 主亮斑, 次反光);
      this.葱身.add(眼组);

      const 眉 = new THREE.Mesh(弯眉几, 眉材);
      眉.position.set(sx * (粗 * 0.45), 1.09, 粗 * 0.88);
      眉.rotation.y = sx * 0.40;
      眉.rotation.z = -sx * 0.20;
      this.葱身.add(眉);
      if (sx > 0) this.眉左 = 眉;
      else this.眉右 = 眉;

      const 腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), 腮红材);
      腮红.scale.set(1.26, 0.68, 0.30);
      腮红.position.set(sx * (粗 * 0.66), 0.82, 粗 * 0.78);
      腮红.rotation.y = sx * 0.62;
      this.葱身.add(腮红);
    }

    // -----------------------------------------
    // 4. 顺滑圆润短臂与萌系胖小手（带肩袖过渡与迷你小拇指）
    // -----------------------------------------
    const 短臂轮廓: THREE.Vector2[] = [
      new THREE.Vector2(0.04, -0.10),
      new THREE.Vector2(0.068, -0.06),
      new THREE.Vector2(0.062, 0.03),
      new THREE.Vector2(0.056, 0.10),
      new THREE.Vector2(0.03, 0.12),
    ];
    const 短臂几 = new THREE.LatheGeometry(短臂轮廓, 12);
    短臂几.computeVertexNormals();

    const 建短臂 = (符号: number) => {
      const 臂枢 = new THREE.Group();
      臂枢.position.set(符号 * (粗 * 0.90), 0.80, 0.02);

      const 肩圆球 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), 短肢白);
      肩圆球.position.set(符号 * 0.02, 0, 0);
      const 臂 = new THREE.Mesh(短臂几, 短肢白);
      臂.rotation.z = -符号 * (Math.PI / 2 - 0.18);
      臂.position.set(符号 * 0.12, -0.02, 0);
      臂.castShadow = true;

      const 小手组 = new THREE.Group();
      小手组.position.set(符号 * 0.245, -0.042, 0.02);
      const 掌心球 = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 10), 短肢白);
      掌心球.scale.set(1.06, 0.94, 0.94);
      const 小拇指 = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.034, 4, 8), 短肢白);
      小拇指.position.set(符号 * 0.015, 0.044, 0.042);
      小拇指.rotation.set(0.45, 0, -符号 * 0.35);
      小手组.add(掌心球, 小拇指);

      臂枢.add(肩圆球, 臂, 小手组);
      this.葱身.add(臂枢);
      return 臂枢;
    };
    this.左臂枢 = 建短臂(1);
    this.右臂枢 = 建短臂(-1);

    // -----------------------------------------
    // 5. 无缝衔接葱绿主茎 + 圆润弧形分级葱叶束（关节球封缝 + 有机尖尾）
    // -----------------------------------------
    this.叶发根 = new THREE.Group();
    this.叶发根.position.set(0, 1.38, 0);
    this.葱身.add(this.叶发根);

    const 叶高倍率 = Number(this.参数.葱叶高度) || 1.85;
    const 茎干高 = 0.62 * 叶高倍率;
    const 茎轮廓: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const s = i / 16;
      const y = -0.04 + s * (茎干高 + 0.04);
      const r = 粗 * (0.90 - Math.sin(s * Math.PI * 0.5) * 0.14);
      茎轮廓.push(new THREE.Vector2(r, y));
    }
    const 葱茎几何 = new THREE.LatheGeometry(茎轮廓, 24);
    葱茎几何.computeVertexNormals();
    const 葱茎主干 = new THREE.Mesh(葱茎几何, 葱叶材质);
    葱茎主干.castShadow = true;
    this.叶发根.add(葱茎主干);

    // 主茎顶部收口鞘环，干净包住六根分叉葱叶的发芽根部
    const 主茎鞘口 = new THREE.Mesh(new THREE.TorusGeometry(粗 * 0.74, 0.032, 8, 22), 葱鞘深材);
    主茎鞘口.rotation.x = Math.PI / 2;
    主茎鞘口.position.y = 茎干高 * 0.96;
    this.叶发根.add(主茎鞘口);

    // 关节球窝封住弯曲时的接缝：无论喷气后仰还是攻击甩鞭，根部永远严丝合缝！
    const 关节球 = new THREE.Mesh(new THREE.SphereGeometry(粗 * 0.895, 20, 14), 粗糙着色(0x2f9638));
    关节球.scale.set(1.0, 0.55, 1.0);
    关节球.position.y = -0.01;
    this.叶发根.add(关节球);

    this.尾叶群 = [];
    const 建头顶葱叶 = (
      偏X: number,
      偏Z: number,
      起始半径: number,
      基Z倾: number,
      基X倾: number,
      偏Y: number,
      总长倍: number,
      有折尖: boolean,
      相位: number
    ) => {
      const 基组 = new THREE.Group();
      基组.position.set(偏X, 茎干高 * 0.66, 偏Z);
      基组.rotation.set(基X倾, 偏Y, 基Z倾);
      this.叶发根.add(基组);

      const 叶长基 = 总长倍 * 叶高倍率;
      const h1 = 0.50 * 叶长基;
      const 段1 = new THREE.Mesh(
        创建弧形葱叶段几何(起始半径, 起始半径 * 0.84, h1, 0.020, false),
        葱叶材质
      );
      段1.castShadow = true;
      基组.add(段1);

      const 中节 = new THREE.Group();
      中节.position.set(0, h1, 0.020);
      中节.rotation.set(基X倾 * 0.32, 0, 基Z倾 * 0.32);
      基组.add(中节);

      // 中关节圆球封口，弯曲大角度不露断层
      const 中节球 = new THREE.Mesh(new THREE.SphereGeometry(起始半径 * 0.84, 10, 8), 葱叶材质);
      中节.add(中节球);

      const h2 = 0.46 * 叶长基;
      const 段2 = new THREE.Mesh(
        创建弧形葱叶段几何(起始半径 * 0.84, 起始半径 * 0.60, h2, 0.018, false),
        葱叶材质
      );
      段2.castShadow = true;
      中节.add(段2);

      const 梢节 = new THREE.Group();
      梢节.position.set(0, h2, 0.018);
      梢节.rotation.set(有折尖 ? -0.64 : 基X倾 * 0.25, 0, 有折尖 ? 0.26 : 基Z倾 * 0.22);
      中节.add(梢节);

      const 梢节球 = new THREE.Mesh(new THREE.SphereGeometry(起始半径 * 0.60, 10, 8), 葱叶材质);
      梢节.add(梢节球);

      if (有折尖) {
        const 折痕环 = new THREE.Mesh(new THREE.TorusGeometry(起始半径 * 0.58, 0.020, 6, 14), 粗糙着色(0x84cc16));
        折痕环.rotation.x = Math.PI / 2;
        梢节.add(折痕环);
      }

      const h3 = 0.44 * 叶长基;
      const 段3 = new THREE.Mesh(
        创建弧形葱叶段几何(起始半径 * 0.60, 起始半径 * 0.34, h3, 有折尖 ? 0.042 : 0.024, true),
        葱叶材质
      );
      段3.castShadow = true;
      const 葱心帽 = new THREE.Mesh(new THREE.SphereGeometry(起始半径 * 0.14, 6, 6), 葱心深绿);
      葱心帽.position.set(0, h3 * 0.96, 有折尖 ? 0.042 : 0.024);
      梢节.add(段3, 葱心帽);

      this.尾叶群.push({ 基组, 中节, 梢节, 基准XRot: 基X倾, 基准ZRot: 基Z倾, 偏Y, 相位 });
    };

    建头顶葱叶(0, 0, 粗 * 0.54, 0.0, -0.02, 0, 1.12, false, 0.0);
    建头顶葱叶(0.08, 0.02, 粗 * 0.44, -0.10, -0.03, 0.15, 1.00, false, 1.1);
    建头顶葱叶(-0.08, 0.02, 粗 * 0.44, 0.10, -0.03, -0.15, 0.98, false, 2.2);
    建头顶葱叶(0.05, -0.06, 粗 * 0.40, -0.08, -0.07, -0.25, 0.92, false, 3.3);
    建头顶葱叶(-0.06, -0.05, 粗 * 0.40, 0.08, -0.06, 0.25, 0.95, true, 4.4);
    建头顶葱叶(0.0, 0.07, 粗 * 0.38, 0.01, 0.05, 0, 0.88, false, 5.5);

    // -----------------------------------------
    // 6. 站在滑板上的超高亮绿葱仔仔残影队列
    // -----------------------------------------
    const 影板几 = new THREE.BoxGeometry(0.76, 0.05, 2.02);
    const 影身几 = new THREE.CylinderGeometry(粗 * 0.88, 粗 * 1.15, 1.25, 10);
    const 影叶高 = 1.55 * 叶高倍率;
    const 影叶几 = new THREE.ConeGeometry(粗 * 0.65, 影叶高, 8);
    this.残影队列 = [];
    for (let i = 0; i < 8; i++) {
      const 残影组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影板 = new THREE.Mesh(影板几, 材);
      影板.position.y = 0.25;
      const 影身 = new THREE.Mesh(影身几, 材);
      影身.position.set(0, 1.04, 0.02);
      残影组.add(影板, 影身);
      for (const [lx, rz] of [
        [0, 0],
        [-0.18, 0.14],
        [0.18, -0.14],
      ]) {
        const 影叶 = new THREE.Mesh(影叶几, 材);
        影叶.position.set(lx, 1.62 + 影叶高 * 0.46, 0);
        影叶.rotation.z = rz;
        残影组.add(影叶);
      }
      残影组.visible = false;
      this.标记非导出特效(残影组);
      this.模型组.add(残影组);
      this.残影队列.push({
        mesh: 残影组,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        后移方向: new THREE.Vector3(0, 0, -1),
        生成缩放: new THREE.Vector3(1, 1, 1),
        初始透明度: 0.34,
        存活时间: 999,
        寿命: 0.24,
      });
    }

    // -----------------------------------------
    // 8. 滑板尾端翘起处双喷口挂点
    // -----------------------------------------
    this.尾气挂点组 = [];
    for (const sx of [-0.20, 0.20]) {
      const 喷口 = new THREE.Object3D();
      喷口.position.set(sx, 0.38, -1.04);
      this.滑板组.add(喷口);
      this.尾气挂点组.push(喷口);
    }
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const 粗 = Number(this.参数.葱粗细) || 0.42;

    this.滑板组.position.set(0, 0, 0);
    this.滑板组.rotation.set(0, 0, 0);
    this.滑板组.scale.set(1, 1, 1);
    this.葱身.position.set(0, 0.285, 0.02);
    this.葱身.rotation.set(0, 0, 0);
    this.葱身.scale.set(1, 1, 1);
    this.叶发根.rotation.set(0, 0, 0);
    this.叶发根.scale.set(1, 1, 1);

    const 惯性态 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 离心 = 惯性态.离心甩;
    const 震 = 惯性态.横震;

    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是打晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是冲线 = this.当前动作 === '庆祝';
    const 是飞天 = this.当前动作 === '滞空';
    const 是左捣 = this.当前动作 === '左攻击';
    const 是右捣 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是攻击 = 是左捣 || 是右捣;
    const 是复位 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是等候 = 是嘲讽 || 是笑话 || 是跳舞;
    const 攻向 = 是左捣 ? 1 : 是右捣 ? -1 : 0;
    const 复相 = 是复位 ? (环境?.复位进度 !== undefined ? 环境.复位进度 : (this.动作计时 % 1.15) / 1.15) : 0;
    const 是否腾空 = !!环境?.是否腾空 || 是飞天 || (是复位 && 复相 < 0.68);

    this.动作计时 += dt;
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
    const 重创 = this.步进重创状态(dt);
    this.更新攻击轨迹(是攻击, 攻向, 捣相01, 0x22c55e, 0xbef264, 2.35, 2.05, 0.04);

    const 展示台跑 = !环境 && (加速中 || 是转弯 || 是冲线);
    const 有效速 = 展示台跑 ? Math.max(24, 惯性态.有效速度) : 惯性态.有效速度;
    const 喷吹度 = Math.min(1.25, (是大喷 ? 1.0 : 是双喷 ? 0.74 : 是小喷 ? 0.50 : 0) + Math.min(0.45, 有效速 / 58));

    // 轮子滚动与前后桥转向压弯
    if (this.当前动作 !== '急停' && !是打晕 && !是死亡 && !是吟唱) {
      this.滚轮角 += dt * (Math.max(0, 有效速) / 0.135) * (加速中 ? 1.35 : 1.0);
    }
    for (const 轮 of this.滚轮列表) {
      轮.rotation.x = this.滚轮角;
    }
    const 转向桥偏 = 侧偏 * 0.34;
    this.前桥枢.rotation.y = 转向桥偏;
    this.后桥枢.rotation.y = -转向桥偏 * 0.55;

    const 亡态 = 是死亡 ? 计算倒地曲线(this.动作计时, 0.80) : null;
    // 1. 活豆豆眼、眉毛与特价菜牌摆动（无嘴无下须）
    if (this.眉左 && this.眉右) {
      const 怒角 = 重创.激活 || 是打晕
        ? -0.65
        : 亡态
          ? 0.20 - 0.85 * 亡态.终倒
          : 加速中 || 是攻击 || 是普攻 || 是嘲讽
            ? 0.48
            : this.当前动作 === '急停'
              ? -0.36
              : 0.20;
      this.眉左.rotation.z = -怒角;
      this.眉右.rotation.z = 怒角;
    }
    const 瞄X = 侧偏 * 0.032 + 攻向 * (攻出击 * 0.05 - 攻蓄力 * 0.03);
    const 颤Y = 加速中 ? Math.sin(时间 * 42) * 0.014 : 重创.激活 ? 重创.震波 * 0.04 : 0;
    const 豆缩 = 亡态 ? 1.0 - 0.75 * 亡态.终倒 : 重创.激活 ? 1.38 : 加速中 ? 1.18 : 1.0;
    this.左眼组.position.set(粗 * 0.44 + 瞄X, 0.96 + 颤Y, 粗 * 0.88);
    this.右眼组.position.set(-粗 * 0.44 + 瞄X, 0.96 - 颤Y, 粗 * 0.88);
    this.左眼组.scale.set(重创.激活 ? 1.25 : 1, 豆缩, 1);
    this.右眼组.scale.set(重创.激活 ? 0.78 : 1, 豆缩 * (重创.激活 ? 1.18 : 1), 1);

    if (this.菜牌) {
      this.菜牌.rotation.z = 亡态
        ? -0.4 * 亡态.终倒 + Math.sin(时间 * 8) * 0.16 * (1 - 亡态.倒)
        : Math.sin(时间 * (8 + 有效速 * 0.5)) * 0.28 + 侧偏 * 0.32 - 离心 * 0.48 - 震 * 0.25 + (重创.激活 ? 重创.包络 * 2.4 : 0);
      this.菜牌.rotation.x = -0.12 - Math.min(0.55, 有效速 * 0.012);
    }

    // 3. 滑板动作姿态 + 大葱立身雕刻压弯漂移动画
    const 漂角 = 环境?.漂移侧滑角 || 0;
    const 演示漂 = !环境 && 是转弯 ? 侧偏 * 0.45 : 0;
    const 总漂 = Math.abs(漂角) > 0.06 ? 漂角 : 演示漂;
    const 悬空高 = 是飞天 ? Math.max(0.75, 环境?.飞行高度 ?? 1.02) + Math.sin(时间 * 5.0) * 0.14 : 0;

    if (是嘲讽) {
      // 单脚狠踩翘板尾，歪头晃葱叶挑衅
      this.滑板组.rotation.x = -0.22 + Math.sin(时间 * 6.4) * 0.05;
      this.滑板组.position.y = 0.16;
      this.葱身.rotation.y = Math.sin(时间 * 4.2) * 0.36;
      this.葱身.rotation.z = Math.cos(时间 * 4.2) * 0.12;
    } else if (是笑话) {
      // 滑板左右碎步咔咔抖，葱白胖肚子一颤一颤乐不可支
      const 抖 = Math.sin(时间 * 15);
      this.滑板组.position.y = Math.abs(抖) * 0.08;
      this.滑板组.rotation.z = 抖 * 0.14;
      this.葱身.scale.set(1 + Math.abs(抖) * 0.08, 1 - Math.abs(抖) * 0.07, 1 + Math.abs(抖) * 0.08);
      this.葱身.rotation.x = 抖 * 0.10;
    } else if (是跳舞) {
      // 踩着滑板原地左右甩尾扭胯跳蹦
      const 拍 = Math.sin(时间 * 7.5);
      this.滑板组.position.y = Math.abs(拍) * 0.14;
      this.滑板组.rotation.y = 拍 * 0.42;
      this.葱身.rotation.z = 拍 * 0.24;
      this.葱身.rotation.y = -拍 * 0.20;
    } else if (亡态) {
      const 蓄 = 亡态.蓄;
      const d = 亡态.终倒;
      const 弹 = 亡态.弹;
      // 滑板先剧烈晃摆，再侧翻拍地，葱身软倒在地面上方
      this.滑板组.position.set(0, 0.06 * 蓄 + 0.42 * d + 0.06 * 弹, 0);
      this.滑板组.rotation.set(0.14 * d, 0.25 * d, -0.18 * 蓄 + 1.42 * d);
      this.葱身.rotation.z = 0.14 * 蓄 - 0.18 * d;
      this.葱身.scale.set(1 + 0.06 * d, 1 - 0.10 * d, 1 + 0.06 * d);
    } else if (是吟唱) {
      // 滑板离地漂浮轻颤，大葱笔直悬停微仰召唤
      this.滑板组.position.y = 0.26 + Math.sin(时间 * 3.0) * 0.08;
      this.滑板组.rotation.z = Math.sin(时间 * 2.1) * 0.08;
      this.葱身.rotation.x = -0.14 + Math.sin(时间 * 2.6) * 0.06;
    } else if (是复位) {
      // 滑板与大葱一起带着抛物线飞回跑道中间并翻板360度稳稳踩实落地
      const 位 = 复相;
      if (位 < 0.68) {
        const p = 位 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          this.滑板组.position.x = -1.75 * (1 - e);
          this.滑板组.position.y = Math.sin(p * Math.PI) * 1.75 + 0.12;
        }
        this.滑板组.rotation.z = Math.PI * 2 * (1 - p);
        this.滑板组.rotation.x = 0.30 * (1 - p);
        this.滑板组.rotation.y = (1 - e) * 0.5;
      } else if (位 < 0.86) {
        const p = (位 - 0.68) / 0.18;
        this.滑板组.position.y = Math.sin(p * Math.PI) * 0.26;
        this.葱身.scale.set(1 + Math.sin(p * Math.PI) * 0.18, 1 - Math.sin(p * Math.PI) * 0.18, 1 + Math.sin(p * Math.PI) * 0.12);
      } else {
        const r = Math.sin(((位 - 0.86) / 0.14) * Math.PI);
        this.葱身.scale.set(1 + r * 0.08, 1 - r * 0.08, 1 + r * 0.06);
      }
    } else if (是飞天) {
      this.滑板组.position.y = 悬空高;
      this.滑板组.rotation.x = -0.14 + Math.sin(时间 * 4.5) * 0.09;
      this.滑板组.rotation.z = Math.sin(时间 * 3.8) * 0.16;
      this.葱身.rotation.z = -Math.sin(时间 * 3.8) * 0.10;
    } else if (是普攻) {
      // 向正前方(+Z)蓄力后仰，猛地俯冲前滑用葱头和葱叶砸向正前方！
      this.滑板组.position.z = -0.24 * 攻蓄力 + 0.58 * 攻出击;
      this.滑板组.position.y = 攻出击 * 0.16;
      this.滑板组.rotation.x = -0.22 * 攻蓄力 + 0.18 * 攻出击;
      this.葱身.rotation.x = -0.32 * 攻蓄力 + 0.34 * 攻出击;
    } else if (是攻击) {
      // 捣乱：整板横滑重心下压，葱身猛扭并朝攻向甩头狂抽葱叶！
      this.滑板组.position.x = -攻向 * 攻蓄力 * 0.24 + 攻向 * 攻出击 * 0.68;
      this.滑板组.position.y = 攻出击 * 0.18;
      this.滑板组.rotation.z = 攻向 * 攻蓄力 * 0.20 - 攻向 * 攻出击 * 0.24;
      this.滑板组.rotation.y = -攻向 * 攻蓄力 * 0.22 + 攻向 * 攻出击 * 0.42;
      this.葱身.rotation.z = 攻向 * 攻蓄力 * 0.28 - 攻向 * 攻出击 * 0.24;
    } else if (是打晕 || 是失控) {
      this.滑板组.rotation.z = Math.sin(时间 * 18) * 0.32;
      this.滑板组.position.y = 0.08 + Math.abs(Math.sin(时间 * 18)) * 0.14;
      this.葱身.rotation.z = Math.cos(时间 * 15) * 0.38;
    } else if (this.当前动作 === '急停') {
      // 狠压板尾刹停滑行！
      this.滑板组.rotation.x = -0.22;
      this.滑板组.rotation.y = 0.38 * (侧偏 >= 0 ? 1 : -1);
      this.葱身.rotation.x = -0.18;
      this.葱身.scale.set(1.10, 0.88, 1.08);
    } else if (是冲线) {
      // 豚跳高飞 + 板转庆祝！
      const 跳 = Math.abs(Math.sin(时间 * 5.2));
      this.滑板组.position.y = Math.pow(跳, 0.72) * 1.15;
      this.滑板组.rotation.x = Math.sin(时间 * 5.2) * 0.28;
      this.滑板组.rotation.y = Math.sin(时间 * 4.2) * 0.85;
      this.葱身.rotation.y = Math.cos(时间 * 6.5) * 0.32;
    } else if (this.当前动作 === '待机') {
      // 原地待机：站在停稳的滑板上微微起伏并左右张望
      this.葱身.rotation.y = Math.sin(时间 * 1.15) * 0.22;
      this.葱身.rotation.z = Math.sin(时间 * 1.6) * 0.04;
      this.葱身.scale.set(1, 1 - Math.sin(时间 * 2.4) * 0.02, 1);
    } else {
      // 正常/加速滑行雕刻漂移
      const 倾角 = -侧偏 * 0.28 - 总漂 * 0.36 + 离心 * 0.16;
      this.滑板组.rotation.z = Math.max(-0.36, Math.min(0.36, 倾角));
      this.滑板组.rotation.y = 总漂 * 0.38 + 侧偏 * 0.14;
      this.滑板组.position.y = 是大喷 ? 0.04 : 0;
      this.滑板组.rotation.x = 是大喷 ? -0.14 : 是双喷 ? -0.09 : 0;
      this.葱身.rotation.x = 喷吹度 * 0.18;
      this.葱身.rotation.z = 倾角 * 0.35 + 震 * 0.08;
      const 蹲缩 = Math.min(0.14, 喷吹度 * 0.08 + Math.abs(总漂) * 0.10);
      this.葱身.scale.set(1 + 蹲缩 * 0.6, 1 - 蹲缩, 1 + 蹲缩 * 0.4);
    }

    // 重创受击形变：滑板震飞翘起，大葱拦腰压扁折弯
    if (重创.激活) {
      this.滑板组.position.x += 重创.推向 * 0.34 * 重创.包络;
      this.滑板组.position.y += 重创.包络 * 0.36;
      this.滑板组.rotation.z += -重创.推向 * 0.46 * 重创.包络 + 重创.震波 * 0.22;
      this.葱身.scale.set(1 + 重创.扁压 * 0.34, Math.max(0.56, 1 - 重创.扁压 * 0.42), 1 + 重创.扁压 * 0.26);
      this.葱身.rotation.z += -重创.推向 * 0.48 * 重创.包络;
    }

    // 4. 短小四肢动作（腿随滑板半蹲、手臂外展平衡/挥拳欢呼/扑腾）
    const 腿蹲度 = 加速中 ? 0.22 : Math.abs(总漂) > 0.1 ? 0.18 : 0.05;
    this.左腿枢.scale.set(1, 1 - 腿蹲度, 1);
    this.右腿枢.scale.set(1, 1 - 腿蹲度, 1);
    if (重创.激活 && !是攻击) {
      this.左臂枢.rotation.set(0, 0, 1.15 * 重创.包络 + 重创.震波 * 0.4);
      this.右臂枢.rotation.set(0, 0, -1.15 * 重创.包络 - 重创.震波 * 0.4);
    } else if (亡态) {
      const d = 亡态.终倒;
      const 蓄 = 亡态.蓄;
      this.左臂枢.rotation.set(0.3 * d, 0.4 * d, -0.22 + 0.55 * 蓄 + 1.12 * d);
      this.右臂枢.rotation.set(-0.2 * d, -0.4 * d, 0.22 - 0.55 * 蓄 - 1.12 * d);
    } else if (是吟唱) {
      const 摇 = Math.sin(时间 * 3.5) * 0.16;
      this.左臂枢.rotation.set(-0.2, 0.15, 1.18 + 摇);
      this.右臂枢.rotation.set(-0.2, -0.15, -1.18 - 摇);
    } else if (是冲线 || 是跳舞) {
      this.左臂枢.rotation.set(0, Math.sin(时间 * 14) * 0.3, 1.05 + Math.cos(时间 * 14) * 0.22);
      this.右臂枢.rotation.set(0, -Math.sin(时间 * 14) * 0.3, -1.05 - Math.cos(时间 * 14) * 0.22);
    } else if (是飞天 || 是打晕 || 是失控) {
      this.左臂枢.rotation.set(0, Math.sin(时间 * 16) * 0.4, 0.72 + Math.cos(时间 * 16) * 0.36);
      this.右臂枢.rotation.set(0, -Math.sin(时间 * 16) * 0.4, -0.72 - Math.cos(时间 * 16) * 0.36);
    } else if (是普攻) {
      this.左臂枢.rotation.set(0, 0.85 * 攻出击 - 0.35 * 攻蓄力, 0.35);
      this.右臂枢.rotation.set(0, -0.85 * 攻出击 + 0.35 * 攻蓄力, -0.35);
    } else if (是攻击) {
      this.左臂枢.rotation.set(0, 攻向 * 0.35 * 攻出击, 0.45 * 攻蓄力 - 0.55 * 攻出击);
      this.右臂枢.rotation.set(0, 攻向 * 0.35 * 攻出击, -0.45 * 攻蓄力 + 0.55 * 攻出击);
    } else {
      const 平衡摆 = 侧偏 * 0.55 + Math.sin(时间 * 5.2) * 0.14;
      this.左臂枢.rotation.set(0, 喷吹度 * 0.35, -0.22 + 平衡摆);
      this.右臂枢.rotation.set(0, -喷吹度 * 0.35, 0.22 + 平衡摆);
    }

    // 5. 头顶超高绿葱发（平时笔直冲天贼高，喷气大力向后飘逸，攻击横向/向前拉长鞭扫！）
    if (是普攻) {
      // 后撤弯弓蓄力 -> 朝正前方(+Z)水平甩出长葱叶鞭！
      this.叶发根.rotation.set(-0.48 * 攻蓄力 + 0.72 * 攻出击, 0, Math.sin(时间 * 6) * 0.04);
      this.叶发根.scale.set(1 + 0.16 * 攻出击, 1 + 0.62 * 攻出击, 1 + 0.16 * 攻出击);
      this.尾叶群.forEach((叶, i) => {
        叶.基组.rotation.set(叶.基准XRot * 0.2 + 0.10 * 攻出击, 叶.偏Y, 叶.基准ZRot * 0.2);
        叶.中节.rotation.set(0.08 * 攻出击, 0, 0);
        叶.梢节.rotation.set((i === 4 ? -0.18 : 0.06) * 攻出击, 0, 0);
      });
    } else if (是攻击) {
      // 蓄力反弯 -> 出击顺着攻向水平狂扫且拉长成绿叶长鞭（严格水平高度绝不插地）！
      this.叶发根.rotation.set(
        0.08 * 攻出击,
        攻向 * 0.22 * 攻出击,
        攻向 * 0.48 * 攻蓄力 - 攻向 * 0.86 * 攻出击
      );
      this.叶发根.scale.set(1 + 0.18 * 攻出击, 1 + 0.65 * 攻出击, 1 + 0.18 * 攻出击);
      this.尾叶群.forEach((叶, i) => {
        叶.基组.rotation.set(叶.基准XRot * 0.25, 叶.偏Y, 叶.基准ZRot * 0.25 - 攻向 * 0.08 * 攻出击);
        叶.中节.rotation.set(0, 0, -攻向 * (0.06 + (i % 2) * 0.04) * 攻出击);
        叶.梢节.rotation.set(0, 0, -攻向 * 0.08 * 攻出击);
      });
    } else if (是吟唱) {
      // 六根葱叶呈莲花状向四周展开并徐徐摇曳召唤
      this.叶发根.rotation.set(Math.sin(时间 * 2.4) * 0.08, 时间 * 0.4, Math.cos(时间 * 2.1) * 0.08);
      this.叶发根.scale.set(1.06, 1.08, 1.06);
      this.尾叶群.forEach((叶, i) => {
        const 角 = (i / this.尾叶群.length) * Math.PI * 2;
        叶.基组.rotation.set(Math.sin(角) * 0.42 + Math.sin(时间 * 3 + i) * 0.12, 叶.偏Y, Math.cos(角) * 0.42);
        叶.中节.rotation.set(0.18, 0, 0);
        叶.梢节.rotation.set(0.16, 0, 0);
      });
    } else if (亡态) {
      const d = 亡态.终倒;
      const w = 1 - 亡态.倒;
      this.叶发根.rotation.set(-0.04 + 0.12 * d, 0, 0.16 * 亡态.蓄 - 0.22 * d);
      this.叶发根.scale.set(1.0, 1.0 - 0.14 * d, 1.0);
      this.尾叶群.forEach((叶, i) => {
        const 站基X = 叶.基准XRot + Math.sin(-叶.相位) * 0.06;
        const 站中X = Math.sin(-叶.相位 - 0.7) * 0.05;
        const 站中Z = 叶.基准ZRot * 0.35;
        const 站梢X = (i === 4 ? -0.78 : 叶.基准XRot * 0.3) + Math.sin(-叶.相位 - 1.4) * 0.06;
        const 站梢Z = i === 4 ? 0.46 : 叶.基准ZRot * 0.25;
        叶.基组.rotation.set(站基X * (1 - 0.6 * d), 叶.偏Y, 叶.基准ZRot * (1 - 0.7 * d) - 0.10 * d);
        叶.中节.rotation.set(站中X * w + 0.08 * d, 0, 站中Z * w - 0.06 * d);
        叶.梢节.rotation.set(站梢X * w + 0.06 * d, 0, 站梢Z * w - 0.05 * d);
      });
    } else {
      const 后飘倾角 = -(0.04 + Math.min(1.02, 喷吹度 * 0.78 + Math.min(0.24, 有效速 / 95)));
      const 离心侧甩 = 离心 * 0.24 - 侧偏 * 0.16 + (重创.激活 ? -重创.推向 * 0.48 * 重创.包络 : 0);
      this.叶发根.rotation.set(后飘倾角, 0, Math.max(-0.56, Math.min(0.56, 离心侧甩)));
      this.叶发根.scale.set(1.0, 1.0 + 喷吹度 * 0.26, 1.0);

      const 抖频 = 8.5 + 有效速 * 0.42 + 喷吹度 * 12;
      this.尾叶群.forEach((叶, i) => {
        const 浪 = Math.sin(时间 * 抖频 - 叶.相位);
        const 扑腾 = 是飞天 ? Math.sin(时间 * 20 + i) * 0.32 : 0;
        const 炸毛 = 重创.激活 ? Math.sin(i * 2.1 + 重创.进度 * 18) * 0.65 * 重创.包络 : 0;
        叶.基组.rotation.set(
          叶.基准XRot - 喷吹度 * 0.26 + 浪 * (0.06 + 喷吹度 * 0.12) + 扑腾,
          叶.偏Y,
          叶.基准ZRot + 离心 * 0.14 + 炸毛
        );
        叶.中节.rotation.set(
          -喷吹度 * 0.28 + Math.sin(时间 * 抖频 - 叶.相位 - 0.7) * (0.05 + 喷吹度 * 0.10),
          0,
          叶.基准ZRot * 0.35 + 炸毛 * 0.5
        );
        叶.梢节.rotation.set(
          (i === 4 ? -0.78 : 叶.基准XRot * 0.3) - 喷吹度 * 0.22 + Math.sin(时间 * 抖频 - 叶.相位 - 1.4) * (0.06 + 喷吹度 * 0.12),
          0,
          i === 4 ? 0.32 + Math.cos(时间 * 抖频) * 0.14 : 叶.基准ZRot * 0.25
        );
      });
    }

    // 6. 防滑板斜坡穿地兜底
    if (!是否腾空 && !是死亡) {
      const 底地 = Math.max(
        获取局部地面高度(-0.38, 0.52, 环境),
        获取局部地面高度(0.38, 0.52, 环境),
        获取局部地面高度(-0.38, -0.52, 环境),
        获取局部地面高度(0.38, -0.52, 环境)
      );
      if (this.滑板组.position.y < 底地) {
        this.滑板组.position.y = 底地;
      }
    }

    // 7. 翠绿立葱滑板拖尾残影
    this.模型组.updateWorldMatrix(true, false);
    this.滑板组.updateWorldMatrix(true, false);
    this.模型组.getWorldQuaternion(_临时模型四元数);
    _临时逆四元数.copy(_临时模型四元数).invert();
    _临时向量2.set(0, 0, -1).applyQuaternion(_临时模型四元数);

    for (const g of this.残影队列) {
      g.存活时间 += dt;
      if (g.存活时间 < g.寿命) {
        const 进度 = g.存活时间 / g.寿命;
        const 渐隐 = Math.pow(1.0 - 进度, 1.45);
        const 后飘速度 = 有效速 < 8 ? 12 : 有效速 < 30 ? 4.5 : 2.0;
        g.世界坐标.addScaledVector(g.后移方向, 后飘速度 * dt);
        _临时向量.copy(g.世界坐标);
        this.模型组.worldToLocal(_临时向量);
        g.mesh.position.copy(_临时向量);
        g.mesh.quaternion.copy(_临时逆四元数).multiply(g.世界四元数);
        const 缩 = 1.0 - 进度 * 0.12;
        g.mesh.scale.set(g.生成缩放.x * 缩, g.生成缩放.y * 缩, g.生成缩放.z * 缩);
        g.mesh.visible = true;
        g.材质.opacity = 渐隐 * g.初始透明度;
      } else {
        g.mesh.visible = false;
      }
    }

    const 高速 = 有效速 > 12 || 加速中;
    const 采样间隔 = 是大喷 ? 0.018 : 是双喷 ? 0.025 : 0.036;
    if (高速) {
      this.残影采样计时 += dt;
      if (this.残影采样计时 >= 采样间隔) {
        this.残影采样计时 = 0;
        const 可用 =
          this.残影队列.find((g) => g.存活时间 >= g.寿命) ||
          this.残影队列.reduce((a, b) => (a.存活时间 / a.寿命 > b.存活时间 / b.寿命 ? a : b));
        this.滑板组.getWorldPosition(可用.世界坐标);
        可用.世界坐标.addScaledVector(_临时向量2, 0.3);
        this.滑板组.getWorldQuaternion(可用.世界四元数);
        可用.后移方向.copy(_临时向量2);
        可用.生成缩放.copy(this.滑板组.scale);
        可用.材质.color.setHex(是大喷 ? 0x22d3ee : 0x4ade80);
        可用.初始透明度 = 是大喷 ? 0.38 : 是双喷 ? 0.32 : 0.22;
        可用.存活时间 = 0;
        可用.寿命 = 是大喷 ? 0.24 : 0.20;
      }
    }
  }
}
