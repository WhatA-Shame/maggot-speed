import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  创建圆角方体几何,
  创建弯管几何,
} from './jungleSculptHelpers.ts';

function 构造随机(种子: number) {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface 商店纹理集 {
  围裙图?: THREE.CanvasTexture;
  蘑菇伞图?: THREE.CanvasTexture;
  砖石图?: THREE.CanvasTexture;
  木板图?: THREE.CanvasTexture;
  瓦片图?: THREE.CanvasTexture;
  蓝瓦图?: THREE.CanvasTexture;
  法书页图?: THREE.CanvasTexture;
  小卖部招牌图?: THREE.CanvasTexture;
  图书馆招牌图?: THREE.CanvasTexture;
  菜单牌图?: THREE.CanvasTexture;
  星盘地纹图?: THREE.CanvasTexture;
}

const 纹理缓存: 商店纹理集 = {};

function 建画布纹理(
  宽: number,
  高: number,
  绘制: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  重复X = 1,
  重复Y = 1
): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 宽;
  canvas.height = 高;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  绘制(ctx, 宽, 高);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (重复X !== 1 || 重复Y !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(重复X, 重复Y);
  }
  return tex;
}

function 获取围裙纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.围裙图) return 纹理缓存.围裙图;
  纹理缓存.围裙图 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < w; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    for (let j = 0; j < h; j += 16) {
      ctx.beginPath();
      ctx.moveTo(0, j);
      ctx.lineTo(w, j);
      ctx.stroke();
    }
    ctx.fillStyle = '#115e59';
    ctx.fillRect(54, 134, 148, 82);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(58, 138, 140, 74);
    ctx.setLineDash([]);
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(128, 80, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 42px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('货', 128, 82);
  });
  return 纹理缓存.围裙图;
}

function 获取蘑菇伞纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.蘑菇伞图) return 纹理缓存.蘑菇伞图;
  const rand = 构造随机(88421);
  纹理缓存.蘑菇伞图 = 建画布纹理(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4338ca');
    grad.addColorStop(0.5, '#6d28d9');
    grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 42; i++) {
      const cx = rand() * w;
      const cy = 28 + rand() * (h - 64);
      const r = 8 + rand() * 20;
      const spotGrad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      spotGrad.addColorStop(0, '#fef3c7');
      spotGrad.addColorStop(0.7, '#fde68a');
      spotGrad.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 0; x < w; x += 24) {
      ctx.fillRect(x, h - 18, 10, 18);
    }
  });
  return 纹理缓存.蘑菇伞图;
}

function 获取砖石纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.砖石图) return 纹理缓存.砖石图;
  const rand = 构造随机(1024);
  纹理缓存.砖石图 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#57534e';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 4;
    const bh = h / rows;
    const bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = Math.floor(118 + rand() * 34);
        ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 9})`;
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
  }, 2, 2);
  return 纹理缓存.砖石图;
}

function 获取木板纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.木板图) return 纹理缓存.木板图;
  const rand = 构造随机(7719);
  纹理缓存.木板图 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, 0, w, h);
    const planks = 6;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const g = 72 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${g + 56}, ${g + 6}, ${Math.max(14, g - 40)})`;
      ctx.fillRect(0, y + 2, w, ph - 3);
      ctx.fillStyle = 'rgba(28,12,4,0.35)';
      ctx.fillRect(0, y, w, 2);
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = 'rgba(40,18,6,0.16)';
        ctx.fillRect(rand() * w, y + 4 + rand() * (ph - 10), 28 + rand() * 48, 2);
      }
    }
  });
  return 纹理缓存.木板图;
}

function 获取瓦片纹理(底色 = '#c2410c', 线色 = '#7c2d12', 是蓝 = false): THREE.CanvasTexture | undefined {
  if (!是蓝 && 纹理缓存.瓦片图) return 纹理缓存.瓦片图;
  if (是蓝 && 纹理缓存.蓝瓦图) return 纹理缓存.蓝瓦图;
  const tex = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = 底色;
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 8;
    const rw = w / cols;
    const rh = h / rows;
    ctx.strokeStyle = 线色;
    ctx.lineWidth = 3;
    for (let r = 0; r < rows; r++) {
      const ox = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * rw + ox;
        const y = r * rh;
        ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
        ctx.beginPath();
        ctx.arc(x + rw * 0.5, y + rh * 0.45, rw * 0.52, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }
  }, 2, 2);
  if (是蓝) 纹理缓存.蓝瓦图 = tex;
  else 纹理缓存.瓦片图 = tex;
  return tex;
}

function 获取法书页纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.法书页图) return 纹理缓存.法书页图;
  纹理缓存.法书页图 = 建画布纹理(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,53,15,0.22)';
    ctx.fillRect(126, 0, 4, h);

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(64, 30);
    ctx.lineTo(94, 82);
    ctx.lineTo(34, 82);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#451a03';
    for (let y = 26; y <= 102; y += 14) {
      ctx.fillRect(146, y, 86, 4);
    }
    ctx.fillStyle = '#b45309';
    ctx.fillRect(146, 26, 22, 20);
  });
  return 纹理缓存.法书页图;
}

function 获取招牌纹理(文字: string, 主色: string, 边色: string, 字色: string): THREE.CanvasTexture | undefined {
  if (文字 === '小卖部' && 纹理缓存.小卖部招牌图) return 纹理缓存.小卖部招牌图;
  if (文字 === '图书馆' && 纹理缓存.图书馆招牌图) return 纹理缓存.图书馆招牌图;
  const tex = 建画布纹理(256, 128, (ctx, w, h) => {
    ctx.fillStyle = 主色;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 边色;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = 字色;
    ctx.font = 'bold 58px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(文字, w / 2, h / 2 + 2);
  });
  if (文字 === '小卖部') 纹理缓存.小卖部招牌图 = tex;
  if (文字 === '图书馆') 纹理缓存.图书馆招牌图 = tex;
  return tex;
}

function 获取菜单牌纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.菜单牌图) return 纹理缓存.菜单牌图;
  纹理缓存.菜单牌图 = 建画布纹理(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(26, 26, 64, 10);
    ctx.fillRect(26, 52, 92, 8);
    ctx.fillRect(26, 74, 78, 8);
    ctx.fillRect(26, 94, 56, 8);
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(194, 50, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(154, 82, 16, 0, Math.PI * 2);
    ctx.fill();
  });
  return 纹理缓存.菜单牌图;
}

function 获取星盘地面纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.星盘地纹图) return 纹理缓存.星盘地纹图;
  纹理缓存.星盘地纹图 = 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, 84, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.strokeStyle = i % 3 === 0 ? '#facc15' : 'rgba(125,211,252,0.55)';
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
      ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(250,204,21,0.55)';
    ctx.lineWidth = 2.5;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2 + (k * Math.PI) / 4;
        const px = 128 + Math.cos(a) * 76;
        const py = 128 + Math.sin(a) * 76;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  });
  return 纹理缓存.星盘地纹图;
}

function 建双目(x间距: number, y: number, z: number, 半径: number, 瞳色: number): THREE.Group {
  const 组 = new THREE.Group();
  组.position.set(0, y, z);
  const 白材 = 光滑着色(0xf8fafc);
  const 黑材 = 光滑着色(瞳色);
  const 高光材 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.45 });
  for (const sx of [-1, 1]) {
    const 眼白 = new THREE.Mesh(new THREE.SphereGeometry(半径, 12, 10), 白材);
    眼白.position.x = sx * x间距;
    眼白.scale.set(1, 1.08, 0.72);
    组.add(眼白);
    const 瞳 = new THREE.Mesh(new THREE.SphereGeometry(半径 * 0.62, 10, 8), 黑材);
    瞳.position.set(sx * x间距, 0, 半径 * 0.42);
    组.add(瞳);
    const 点 = new THREE.Mesh(new THREE.SphereGeometry(半径 * 0.22, 8, 6), 高光材);
    点.position.set(sx * x间距 + 半径 * 0.16, 半径 * 0.18, 半径 * 0.72);
    组.add(点);
  }
  return 组;
}

function 获取菌褶纹理(): THREE.CanvasTexture | undefined {
  return 建画布纹理(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(180,83,9,0.20)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, 0, 4, h);
    }
  }, 4, 1);
}

// ============================================================
// 1. 小卖部仓鼠商人模型（小巧可爱型，四肢短小，可站立于柜台）
// ============================================================
export class 仓鼠商人模型 extends 基类模型 {
  private 躯干 = new THREE.Group();
  private 主体枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 左耳枢 = new THREE.Group();
  private 右耳枢 = new THREE.Group();
  private 左腮帮 = new THREE.Mesh();
  private 右腮帮 = new THREE.Mesh();
  private 臂左 = new THREE.Group();
  private 臂右 = new THREE.Group();
  private 腿左 = new THREE.Group();
  private 腿右 = new THREE.Group();
  private 背包枢 = new THREE.Group();
  private 灯笼枢 = new THREE.Group();
  private 金币枢 = new THREE.Group();
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_hamster_shopkeeper', '仓鼠商人', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.8, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 0.84 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.躯干 = new THREE.Group();
    this.主体枢 = new THREE.Group();
    this.头枢 = new THREE.Group();
    this.左耳枢 = new THREE.Group();
    this.右耳枢 = new THREE.Group();
    this.臂左 = new THREE.Group();
    this.臂右 = new THREE.Group();
    this.腿左 = new THREE.Group();
    this.腿右 = new THREE.Group();
    this.背包枢 = new THREE.Group();
    this.灯笼枢 = new THREE.Group();
    this.金币枢 = new THREE.Group();

    this.模型组.add(this.躯干);
    this.躯干.add(this.主体枢, this.腿左, this.腿右);
    this.主体枢.add(this.头枢, this.臂左, this.臂右, this.背包枢);

    const 金毛材 = 粗糙着色(0xf59e0b);
    const 浅金材 = 粗糙着色(0xfbbf24);
    const 奶白材 = 粗糙着色(0xfef3c7);
    const 棕皮材 = 粗糙着色(0x78350f);
    const 红鼻材 = 光滑着色(0xfb7185);
    const 肉垫材 = 粗糙着色(0xfda4af);
    const 金币材 = 金属着色(0xfacc15);
    const 铜材 = 金属着色(0xd97706);
    const 围裙纹 = 获取围裙纹理();
    const 围裙材 = 围裙纹
      ? new THREE.MeshStandardMaterial({ map: 围裙纹, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.82, metalness: 0.08, side: THREE.DoubleSide });

    // 1. 圆润短胖小腿与软萌毛绒爪脚（腿根球深嵌躯干底部，无积木方靴、行走不分离）
    for (const sx of [-1, 1]) {
      const 腿枢 = sx < 0 ? this.腿左 : this.腿右;
      腿枢.position.set(sx * 0.102 * k, 0.105 * k, 0.012 * k);

      const 腿根球 = new THREE.Mesh(new THREE.SphereGeometry(0.072 * k, 14, 12), 金毛材);
      腿根球.scale.set(1.0, 0.95, 1.05);
      腿根球.position.y = -0.015 * k;
      腿枢.add(腿根球);

      const 毛绒裤口 = new THREE.Mesh(new THREE.TorusGeometry(0.054 * k, 0.016 * k, 8, 14), 奶白材);
      毛绒裤口.rotation.x = Math.PI / 2;
      毛绒裤口.position.y = -0.048 * k;
      腿枢.add(毛绒裤口);

      const 胖脚掌 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 14, 10), 棕皮材);
      胖脚掌.scale.set(0.88, 0.56, 1.32);
      胖脚掌.position.set(0, -0.072 * k, 0.032 * k);
      腿枢.add(胖脚掌);

      const 鞋带环 = new THREE.Mesh(new THREE.TorusGeometry(0.048 * k, 0.011 * k, 8, 14), 金币材);
      鞋带环.rotation.x = Math.PI * 0.35;
      鞋带环.position.set(0, -0.056 * k, 0.032 * k);
      腿枢.add(鞋带环);

      // 三个圆润粉嫩小脚趾
      for (const tx of [-0.025, 0, 0.025]) {
        const 趾 = new THREE.Mesh(new THREE.SphereGeometry(0.016 * k, 8, 6), 肉垫材);
        趾.position.set(tx * k, -0.084 * k, 0.104 * k);
        腿枢.add(趾);
      }
    }

    // 2. 圆滚滚梨形迷你躯干 + 围裙 + 圆润铜扣 + 钱袋 + 小圆尾
    this.主体枢.position.set(0, 0.095 * k, 0);
    const 身轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.18 * k, 0.02 * k),
      new THREE.Vector2(0.245 * k, 0.12 * k),
      new THREE.Vector2(0.228 * k, 0.23 * k),
      new THREE.Vector2(0.172 * k, 0.31 * k),
      new THREE.Vector2(0, 0.335 * k),
    ];
    const 身网格 = new THREE.Mesh(new THREE.LatheGeometry(身轮廓, 26), 金毛材);
    this.主体枢.add(身网格);

    const 肚皮 = new THREE.Mesh(new THREE.SphereGeometry(0.188 * k, 18, 14), 奶白材);
    肚皮.scale.set(0.95, 1.04, 0.62);
    肚皮.position.set(0, 0.16 * k, 0.115 * k);
    this.主体枢.add(肚皮);

    // 围裙布 + 后系带蝴蝶结
    const 围裙布 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.188 * k, 0.246 * k, 0.23 * k, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      围裙材
    );
    围裙布.position.set(0, 0.145 * k, 0.012 * k);
    this.主体枢.add(围裙布);

    // 肩背皮革背带（贴合肩膀圆弧过渡）
    for (const sx of [-1, 1]) {
      const 背带 = new THREE.Mesh(new THREE.TorusGeometry(0.148 * k, 0.015 * k, 8, 20), 棕皮材);
      背带.rotation.y = Math.PI / 2;
      背带.rotation.x = sx * 0.10;
      背带.position.set(sx * 0.102 * k, 0.21 * k, -0.02 * k);
      this.主体枢.add(背带);
    }

    const 腰带 = new THREE.Mesh(new THREE.TorusGeometry(0.228 * k, 0.019 * k, 10, 24), 棕皮材);
    腰带.rotation.x = Math.PI / 2;
    腰带.position.set(0, 0.13 * k, 0);
    this.主体枢.add(腰带);

    const 铜扣 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.022 * k, 16), 金币材);
    铜扣.rotation.x = Math.PI / 2;
    铜扣.position.set(0, 0.13 * k, 0.234 * k);
    this.主体枢.add(铜扣);

    const 钱袋 = new THREE.Mesh(new THREE.SphereGeometry(0.058 * k, 12, 10), 棕皮材);
    钱袋.scale.set(0.9, 1.15, 0.85);
    钱袋.position.set(0.21 * k, 0.095 * k, 0.09 * k);
    this.主体枢.add(钱袋);

    const 小圆尾 = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 12, 10), 奶白材);
    小圆尾.position.set(0, 0.065 * k, -0.22 * k);
    this.主体枢.add(小圆尾);

    // 3. 超萌大头（头身比约1:1）+ 饱满大腮帮 + 细胡须 + 铜丝小眼镜 + 小贝雷帽
    this.头枢.position.set(0, 0.31 * k, 0.02 * k);
    const 头颅 = new THREE.Mesh(new THREE.SphereGeometry(0.225 * k, 26, 22), 金毛材);
    头颅.scale.set(1.08, 0.94, 0.98);
    头颅.position.y = 0.165 * k;
    this.头枢.add(头颅);

    // 浅金色额头绒毛斑纹
    const 额绒 = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 14, 12), 浅金材);
    额绒.scale.set(0.85, 0.65, 0.55);
    额绒.position.set(0, 0.25 * k, 0.13 * k);
    this.头枢.add(额绒);

    const 嘴鼻白罩 = new THREE.Mesh(new THREE.SphereGeometry(0.145 * k, 16, 14), 奶白材);
    嘴鼻白罩.scale.set(1.22, 0.78, 0.78);
    嘴鼻白罩.position.set(0, 0.105 * k, 0.15 * k);
    this.头枢.add(嘴鼻白罩);

    this.左腮帮 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 16, 14), 奶白材);
    this.左腮帮.position.set(-0.155 * k, 0.115 * k, 0.12 * k);
    this.右腮帮 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 16, 14), 奶白材);
    this.右腮帮.position.set(0.155 * k, 0.115 * k, 0.12 * k);
    this.头枢.add(this.左腮帮, this.右腮帮);

    // 腮红与小鼻头
    for (const sx of [-1, 1]) {
      const 腮红 = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 10, 8), 红鼻材);
      腮红.scale.set(1.25, 0.72, 0.32);
      腮红.position.set(sx * 0.15 * k, 0.142 * k, 0.195 * k);
      this.头枢.add(腮红);
    }

    const 鼻子 = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 12, 10), 红鼻材);
    鼻子.scale.set(1.2, 0.88, 0.85);
    鼻子.position.set(0, 0.145 * k, 0.235 * k);
    this.头枢.add(鼻子);

    const 牙材 = 光滑着色(0xffffff);
    for (const sx of [-1, 1]) {
      const 门牙 = new THREE.Mesh(创建圆角方体几何(0.022 * k, 0.032 * k, 0.015 * k, 0.004 * k), 牙材);
      门牙.position.set(sx * 0.013 * k, 0.088 * k, 0.228 * k);
      this.头枢.add(门牙);
    }

    // 三对纤细收尖小胡须
    const 须材 = 粗糙着色(0x451a03);
    for (const sx of [-1, 1]) {
      for (const dy of [-0.016, 0.008, 0.032]) {
        const 须 = new THREE.Mesh(
          创建弯管几何(
            [
              new THREE.Vector3(sx * 0.085 * k, (0.125 + dy) * k, 0.215 * k),
              new THREE.Vector3(sx * 0.20 * k, (0.12 + dy * 1.3) * k, 0.19 * k),
              new THREE.Vector3(sx * 0.28 * k, (0.10 + dy * 1.7) * k, 0.145 * k),
            ],
            0.0045 * k,
            0.0012 * k,
            8,
            6
          ),
          须材
        );
        this.头枢.add(须);
      }
    }

    // 水灵灵大眼睛 + 铜丝小眼镜
    this.头枢.add(建双目(0.082 * k, 0.195 * k, 0.195 * k, 0.036 * k, 0x18181b));

    for (const sx of [-1, 1]) {
      const 镜框 = new THREE.Mesh(new THREE.TorusGeometry(0.052 * k, 0.007 * k, 8, 20), 铜材);
      镜框.position.set(sx * 0.082 * k, 0.195 * k, 0.225 * k);
      this.头枢.add(镜框);

      const 镜腿 = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * k, 0.004 * k, 0.14 * k, 6), 铜材);
      镜腿.rotation.x = Math.PI / 2;
      镜腿.position.set(sx * 0.132 * k, 0.198 * k, 0.155 * k);
      this.头枢.add(镜腿);
    }
    const 镜梁 = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * k, 0.006 * k, 0.056 * k, 8), 铜材);
    镜梁.rotation.z = Math.PI / 2;
    镜梁.position.set(0, 0.20 * k, 0.228 * k);
    this.头枢.add(镜梁);

    // 圆乎乎粉耳心仓鼠大耳朵
    for (const sx of [-1, 1]) {
      const 耳枢 = sx < 0 ? this.左耳枢 : this.右耳枢;
      耳枢.position.set(sx * 0.175 * k, 0.315 * k, 0.01 * k);
      const 外耳 = new THREE.Mesh(new THREE.SphereGeometry(0.078 * k, 14, 12), 金毛材);
      外耳.scale.set(0.95, 1.08, 0.44);
      外耳.position.set(sx * 0.025 * k, 0.045 * k, 0);
      耳枢.add(外耳);
      const 内耳 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 12, 10), 肉垫材);
      内耳.scale.set(0.9, 1.0, 0.32);
      内耳.position.set(sx * 0.025 * k, 0.045 * k, 0.020 * k);
      耳枢.add(内耳);
      this.头枢.add(耳枢);
    }

    // 俏皮绿掌柜小圆帽 + 金钱徽章
    const 绿帽材 = 粗糙着色(0x0f766e);
    const 帽檐 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.165 * k, 0.018 * k, 20), 铜材);
    帽檐.position.set(0, 0.355 * k, -0.01 * k);
    this.头枢.add(帽檐);
    const 帽冠 = new THREE.Mesh(new THREE.CylinderGeometry(0.105 * k, 0.13 * k, 0.08 * k, 18), 绿帽材);
    帽冠.position.set(0, 0.395 * k, -0.015 * k);
    this.头枢.add(帽冠);
    const 帽顶珠 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 10, 8), 金币材);
    帽顶珠.position.set(0, 0.44 * k, -0.015 * k);
    this.头枢.add(帽顶珠);

    // 4. 肩球深嵌躯干的圆润软萌短臂（彻底消除身体与手的分离感与积木感）
    const 建软萌臂 = (臂枢: THREE.Group, sx: number) => {
      臂枢.position.set(sx * 0.155 * k, 0.242 * k, 0.025 * k);
      const 肩球 = new THREE.Mesh(new THREE.SphereGeometry(0.070 * k, 14, 12), 金毛材);
      臂枢.add(肩球);

      const 弯臂 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.058 * k, -0.048 * k, 0.036 * k),
            new THREE.Vector3(sx * 0.052 * k, -0.102 * k, 0.088 * k),
          ],
          0.066 * k,
          0.046 * k,
          12,
          10
        ),
        金毛材
      );
      臂枢.add(弯臂);

      const 腕绒 = new THREE.Mesh(new THREE.TorusGeometry(0.045 * k, 0.012 * k, 8, 12), 奶白材);
      腕绒.rotation.x = Math.PI * 0.35;
      腕绒.position.set(sx * 0.053 * k, -0.094 * k, 0.078 * k);
      臂枢.add(腕绒);

      const 肉爪 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * k, 12, 10), 肉垫材);
      肉爪.scale.set(0.95, 0.90, 1.12);
      肉爪.position.set(sx * 0.052 * k, -0.108 * k, 0.094 * k);
      臂枢.add(肉爪);
    };

    建软萌臂(this.臂左, -1);

    // 迷你木框圆润小算盘（紧贴左爪握持）
    const 算盘组 = new THREE.Group();
    算盘组.position.set(-0.054 * k, -0.115 * k, 0.136 * k);
    算盘组.rotation.set(0.38, 0.18, 0);
    for (const py of [-0.044, 0.044]) {
      const 横木 = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.135 * k, 8), 棕皮材);
      横木.rotation.z = Math.PI / 2;
      横木.position.y = py * k;
      算盘组.add(横木);
    }
    for (const px of [-0.064, 0.064]) {
      const 竖木 = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.092 * k, 8), 棕皮材);
      竖木.position.x = px * k;
      算盘组.add(竖木);
    }
    for (const py of [-0.018, 0.018]) {
      const 穿杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * k, 0.004 * k, 0.125 * k, 6), 铜材);
      穿杆.rotation.z = Math.PI / 2;
      穿杆.position.y = py * k;
      算盘组.add(穿杆);
      for (const px of [-0.034, 0, 0.034]) {
        const 珠 = new THREE.Mesh(new THREE.SphereGeometry(0.014 * k, 8, 6), 金币材);
        珠.position.set(px * k, py * k, 0);
        算盘组.add(珠);
      }
    }
    this.臂左.add(算盘组);

    建软萌臂(this.臂右, 1);

    this.金币枢.position.set(0.054 * k, -0.102 * k, 0.140 * k);
    const 大金币 = new THREE.Mesh(new THREE.CylinderGeometry(0.084 * k, 0.084 * k, 0.020 * k, 20), 金币材);
    大金币.rotation.x = Math.PI / 2;
    this.金币枢.add(大金币);
    const 金币圈 = new THREE.Mesh(new THREE.TorusGeometry(0.078 * k, 0.008 * k, 8, 20), 铜材);
    this.金币枢.add(金币圈);
    const 方孔 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * k, 0.016 * k, 0.024 * k, 4), 棕皮材);
    方孔.rotation.x = Math.PI / 2;
    方孔.rotation.y = Math.PI / 4;
    this.金币枢.add(方孔);
    this.臂右.add(this.金币枢);

    // 5. 圆润藤编商旅背篓 + 汽水瓶 + 棒棒糖 + 小提灯（贴背连接）
    this.背包枢.position.set(0, 0.195 * k, -0.205 * k);
    const 木纹 = 获取木板纹理();
    const 木箱材 = 木纹
      ? new THREE.MeshStandardMaterial({ map: 木纹, roughness: 0.78 })
      : 粗糙着色(0x92400e);
    const 篓轮廓 = [
      new THREE.Vector2(0, -0.13 * k),
      new THREE.Vector2(0.145 * k, -0.12 * k),
      new THREE.Vector2(0.185 * k, 0.0 * k),
      new THREE.Vector2(0.175 * k, 0.12 * k),
      new THREE.Vector2(0.145 * k, 0.135 * k),
      new THREE.Vector2(0, 0.135 * k),
    ];
    const 背篓 = new THREE.Mesh(new THREE.LatheGeometry(篓轮廓, 20), 木箱材);
    背篓.scale.set(1.05, 1.0, 0.68);
    this.背包枢.add(背篓);

    const 篓口圈 = new THREE.Mesh(new THREE.TorusGeometry(0.165 * k, 0.016 * k, 8, 22), 棕皮材);
    篓口圈.rotation.x = Math.PI / 2;
    篓口圈.scale.set(1.08, 0.70, 1.0);
    篓口圈.position.y = 0.11 * k;
    this.背包枢.add(篓口圈);

    const 瓶轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.042 * k, 0),
      new THREE.Vector2(0.045 * k, 0.10 * k),
      new THREE.Vector2(0.018 * k, 0.16 * k),
      new THREE.Vector2(0.020 * k, 0.20 * k),
      new THREE.Vector2(0, 0.20 * k),
    ];
    const 汽水瓶 = new THREE.Mesh(new THREE.LatheGeometry(瓶轮廓, 14), 光滑着色(0x38bdf8));
    汽水瓶.position.set(-0.085 * k, 0.09 * k, -0.01 * k);
    汽水瓶.rotation.z = 0.18;
    this.背包枢.add(汽水瓶);

    const 糖棍 = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.20 * k, 8), 牙材);
    糖棍.position.set(0.085 * k, 0.175 * k, -0.01 * k);
    糖棍.rotation.z = -0.22;
    this.背包枢.add(糖棍);
    const 糖盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.022 * k, 18), 光滑着色(0xf43f5e));
    糖盘.rotation.x = Math.PI / 2;
    糖盘.position.set(0.115 * k, 0.29 * k, -0.01 * k);
    this.背包枢.add(糖盘);
    const 糖圈 = new THREE.Mesh(new THREE.TorusGeometry(0.04 * k, 0.01 * k, 8, 16), 牙材);
    糖圈.position.set(0.115 * k, 0.29 * k, 0.004 * k);
    this.背包枢.add(糖圈);

    // 小货箱侧挂细铁弯钩与暖光提灯
    const 铁架 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.135 * k, 0.125 * k, 0),
          new THREE.Vector3(0.205 * k, 0.25 * k, 0.01 * k),
          new THREE.Vector3(0.255 * k, 0.215 * k, 0.045 * k),
        ],
        0.011 * k,
        0.007 * k,
        12,
        8
      ),
      金属着色(0x334155)
    );
    this.背包枢.add(铁架);

    this.灯笼枢.position.set(0.255 * k, 0.215 * k, 0.045 * k);
    const 灯帽 = new THREE.Mesh(new THREE.ConeGeometry(0.058 * k, 0.036 * k, 10), 铜材);
    灯帽.position.y = -0.032 * k;
    this.灯笼枢.add(灯帽);
    const 灯罩 = new THREE.Mesh(
      new THREE.SphereGeometry(0.052 * k, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.4, roughness: 0.3 })
    );
    灯罩.position.y = -0.078 * k;
    this.灯笼枢.add(灯罩);
    this.背包枢.add(this.灯笼枢);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.22 * k, -0.36 * k);
    this.躯干.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 && !是吟唱 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) {
      this.步相 += dt * (this.当前动作 === '倒车' ? -9.5 : 12.0) * 活;
    }
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.1))
      : 0;
    const 攻相 = 是攻 ? (t % 0.62) / 0.62 : 0;
    const 特相 = 是特攻 ? (t % 0.92) / 0.92 : 0;

    this.主体枢.position.set(0, 0.095 * k, 0);
    this.主体枢.rotation.set(0, 0, 0);
    this.主体枢.scale.set(1, 1, 1);

    const 嚼 = 1 + Math.sin(t * 7.8) * 0.09;
    this.左腮帮.scale.set(嚼, 0.96, 嚼);
    this.右腮帮.scale.set(嚼, 0.96, 嚼);
    this.左耳枢.rotation.z = 0.08 + Math.sin(t * 5.6) * 0.09;
    this.右耳枢.rotation.z = -0.08 - Math.cos(t * 5.6) * 0.09;

    let 身Y = (是走 ? Math.abs(步) * 0.045 : Math.sin(t * 3.0) * 0.012) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? 0.14 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.24;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    this.头枢.rotation.set(Math.sin(t * 2.4) * 0.05, Math.sin(t * 1.5) * 0.12, 0);
    this.臂左.rotation.set(是走 ? 步 * 0.65 : -0.14 + Math.sin(t * 2.6) * 0.08, 0, 0.05);
    this.臂右.rotation.set(是走 ? -步 * 0.65 : -0.35 + Math.cos(t * 2.6) * 0.10, 0, -0.05);
    this.腿左.rotation.set(是走 ? -步 * 0.80 : 0, 0, 0);
    this.腿右.rotation.set(是走 ? 步 * 0.80 : 0, 0, 0);
    this.金币枢.position.y = -0.105 * k;
    this.金币枢.rotation.y = t * 2.6;

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.55) * k;
    } else if (是舞) {
      身Y += Math.abs(Math.sin(t * 7.0)) * 0.12 * k;
      身旋Z += Math.sin(t * 7.0) * 0.20;
      this.臂左.rotation.set(-1.15 + Math.sin(t * 8.5) * 0.40, 0, -0.12);
      this.臂右.rotation.set(-1.15 - Math.sin(t * 8.5) * 0.40, 0, 0.12);
    } else if (是吟唱) {
      this.臂左.rotation.set(-0.95 + Math.sin(t * 11) * 0.16, 0.20, 0.04);
      this.臂右.rotation.set(-1.05, -0.20, -0.04);
      this.金币枢.position.y = (-0.06 + Math.abs(Math.sin(t * 5)) * 0.08) * k;
    } else if (是亡) {
      身旋X = 0.14 * 亡态.蓄 - 1.48 * 亡态.终倒;
      身旋Z = 0.18 * 亡态.终倒;
      身Y = (-0.02 * 亡态.蓄 + 0.18 * 亡态.终倒 + 0.03 * 亡态.弹) * k;
      this.臂左.rotation.set(-0.5 * 亡态.蓄, 0, -0.25 * 亡态.终倒);
      this.臂右.rotation.set(-0.5 * 亡态.蓄, 0, 0.25 * 亡态.终倒);
    } else if (是复活) {
      const 落 = 复相 < 0.5 ? Math.pow(1 - 复相 / 0.5, 2) : 0;
      const 弹 = 复相 >= 0.5 ? Math.sin(((复相 - 0.5) / 0.5) * Math.PI) : 0;
      身Y = (0.95 * 落 + 0.12 * 弹) * k;
      this.臂左.rotation.z = -0.22 * 落;
      this.臂右.rotation.z = 0.22 * 落;
    } else if (是特攻) {
      const 蓄 = 特相 < 0.32 ? 特相 / 0.32 : 0;
      const 跃 = 特相 >= 0.32 && 特相 < 0.74 ? Math.sin(((特相 - 0.32) / 0.42) * Math.PI) : 0;
      身Y += (-0.06 * 蓄 + 0.22 * 跃) * k;
      身旋X = -0.25 * 蓄 + 0.38 * 跃;
      this.臂右.rotation.set(-1.9 * 跃, 0, 0.05);
      this.金币枢.rotation.y = t * 14;
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      const 侧 = this.当前动作 === '左攻击' ? 1 : this.当前动作 === '右攻击' ? -1 : 0;
      身Z += 0.14 * 击 * k;
      this.主体枢.rotation.y = 侧 * 0.45 * 击;
      this.臂右.rotation.set(-1.65 * 击, 0, -0.05);
      this.臂左.rotation.set(-0.85 * 击, 0, 0.05);
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 8.5) * 0.28;
      this.头枢.rotation.z = Math.cos(t * 7) * 0.25;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.34 * 重创.包络;
      缩X *= 1 + 0.16 * 重创.扁压;
      缩Y *= 1 - 0.22 * 重创.扁压;
      缩Z *= 1 + 0.16 * 重创.扁压;
    }

    this.背包枢.rotation.x = 是走 ? Math.sin(this.步相 * 2) * 0.08 : Math.sin(t * 2.8) * 0.03;
    this.灯笼枢.rotation.z = Math.sin(t * 3.6) * 0.18 + 惯.离心甩 * 0.15;
    this.灯笼枢.rotation.x = Math.cos(t * 2.9) * 0.10;

    this.躯干.position.set(0, 身Y, 身Z);
    this.躯干.rotation.set(身旋X, 0, 身旋Z);
    this.躯干.scale.set(缩X, 缩Y, 缩Z);
  }
}

// ============================================================
// 2. 图书馆蘑菇老登模型（精细学究长袍与完全封闭实体菌褶菌盖）
// ============================================================
export class 蘑菇老登模型 extends 基类模型 {
  private 躯干 = new THREE.Group();
  private 主体枢 = new THREE.Group();
  private 头枢 = new THREE.Group();
  private 蘑菇帽枢 = new THREE.Group();
  private 胡须枢 = new THREE.Group();
  private 臂左 = new THREE.Group();
  private 臂右 = new THREE.Group();
  private 腿左 = new THREE.Group();
  private 腿右 = new THREE.Group();
  private 提灯枢 = new THREE.Group();
  private 流苏枢 = new THREE.Group();
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_mushroom_librarian', '蘑菇老登', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.7, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 2.08 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.躯干 = new THREE.Group();
    this.主体枢 = new THREE.Group();
    this.头枢 = new THREE.Group();
    this.蘑菇帽枢 = new THREE.Group();
    this.胡须枢 = new THREE.Group();
    this.臂左 = new THREE.Group();
    this.臂右 = new THREE.Group();
    this.腿左 = new THREE.Group();
    this.腿右 = new THREE.Group();
    this.提灯枢 = new THREE.Group();
    this.流苏枢 = new THREE.Group();

    this.模型组.add(this.躯干);
    this.躯干.add(this.主体枢, this.腿左, this.腿右);
    this.主体枢.add(this.头枢, this.臂左, this.臂右);

    const 菌肉材 = 粗糙着色(0xfef3c7);
    const 菌底材 = new THREE.MeshStandardMaterial({
      map: 获取菌褶纹理(),
      color: 0xfde68a,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const 学者袍材 = 粗糙着色(0x1e293b);
    const 紫边材 = 粗糙着色(0x6d28d9);
    const 红绸材 = 粗糙着色(0x991b1b);
    const 金边材 = 金属着色(0xfbbf24);
    const 铜材 = 金属着色(0xb45309);
    const 白须材 = 粗糙着色(0xf8fafc);
    const 木杖材 = 粗糙着色(0x78350f);
    const 书皮材 = 粗糙着色(0x7f1d1d);
    const 伞纹 = 获取蘑菇伞纹理();
    const 伞材 = 伞纹
      ? new THREE.MeshStandardMaterial({ map: 伞纹, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.82, metalness: 0.08, side: THREE.DoubleSide });

    // 1. 翘头刺绣圆润软鞋与深嵌袍底短腿 (y = 0)
    for (const sx of [-1, 1]) {
      const 腿枢 = sx < 0 ? this.腿左 : this.腿右;
      腿枢.position.set(sx * 0.165 * k, 0.28 * k, 0.01 * k);

      const 腿根球 = new THREE.Mesh(new THREE.SphereGeometry(0.088 * k, 12, 10), 菌肉材);
      腿枢.add(腿根球);

      const 菌脚 = new THREE.Mesh(new THREE.CapsuleGeometry(0.082 * k, 0.12 * k, 6, 10), 菌肉材);
      菌脚.position.y = -0.10 * k;
      腿枢.add(菌脚);

      const 绒鞋 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 14, 12), 紫边材);
      绒鞋.scale.set(0.88, 0.52, 1.32);
      绒鞋.position.set(0, -0.228 * k, 0.042 * k);
      腿枢.add(绒鞋);

      const 鞋口绒圈 = new THREE.Mesh(new THREE.TorusGeometry(0.072 * k, 0.018 * k, 8, 14), 金边材);
      鞋口绒圈.rotation.x = Math.PI / 2;
      鞋口绒圈.position.set(0, -0.185 * k, 0.02 * k);
      腿枢.add(鞋口绒圈);

      const 弯鞋尖 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, -0.23 * k, 0.145 * k),
            new THREE.Vector3(0, -0.21 * k, 0.195 * k),
            new THREE.Vector3(0, -0.16 * k, 0.215 * k),
          ],
          0.036 * k,
          0.014 * k,
          8,
          8
        ),
        紫边材
      );
      腿枢.add(弯鞋尖);

      const 翘鞋球 = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 10, 8), 金边材);
      翘鞋球.position.set(0, -0.155 * k, 0.215 * k);
      腿枢.add(翘鞋球);
    }

    // 2. 略驼背菌柄躯干 + 多层学究长袍 + 圆润贴身礼带 + 绑带古书捆
    this.主体枢.position.set(0, 0.28 * k, 0);
    const 袍轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.39 * k, 0.02 * k),
      new THREE.Vector2(0.36 * k, 0.28 * k),
      new THREE.Vector2(0.305 * k, 0.56 * k),
      new THREE.Vector2(0.245 * k, 0.72 * k),
      new THREE.Vector2(0, 0.74 * k),
    ];
    const 长袍 = new THREE.Mesh(new THREE.LatheGeometry(袍轮廓, 28), 学者袍材);
    this.主体枢.add(长袍);

    // 金绣下摆与圆润披肩领圈
    const 金下摆 = new THREE.Mesh(new THREE.TorusGeometry(0.382 * k, 0.024 * k, 8, 28), 金边材);
    金下摆.rotation.x = Math.PI / 2;
    金下摆.position.y = 0.035 * k;
    this.主体枢.add(金下摆);

    const 披肩 = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * k, 0.375 * k, 0.24 * k, 24), 紫边材);
    披肩.position.set(0, 0.62 * k, 0);
    this.主体枢.add(披肩);

    const 颈绒领 = new THREE.Mesh(new THREE.TorusGeometry(0.205 * k, 0.044 * k, 10, 22), 菌肉材);
    颈绒领.rotation.x = Math.PI / 2;
    颈绒领.position.set(0, 0.725 * k, 0.02 * k);
    this.主体枢.add(颈绒领);

    // 贴合前胸曲线的飘逸红绸学究绶带
    for (const sx of [-1, 1]) {
      const 领巾带 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.11 * k, 0.66 * k, 0.22 * k),
            new THREE.Vector3(sx * 0.12 * k, 0.45 * k, 0.315 * k),
            new THREE.Vector3(sx * 0.13 * k, 0.20 * k, 0.345 * k),
          ],
          0.036 * k,
          0.042 * k,
          12,
          8
        ),
        红绸材
      );
      领巾带.scale.set(1.0, 1.0, 0.42);
      this.主体枢.add(领巾带);
    }

    const 紫腰带 = new THREE.Mesh(new THREE.TorusGeometry(0.324 * k, 0.032 * k, 10, 24), 紫边材);
    紫腰带.rotation.x = Math.PI / 2;
    紫腰带.position.y = 0.36 * k;
    this.主体枢.add(紫腰带);

    const 腰扣 = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * k, 0.056 * k, 0.028 * k, 18), 金边材);
    腰扣.rotation.x = Math.PI / 2;
    腰扣.position.set(0, 0.36 * k, 0.335 * k);
    this.主体枢.add(腰扣);

    // 腰间黄铜图书馆钥匙与皮卷轴筒
    const 钥匙环 = new THREE.Mesh(new THREE.TorusGeometry(0.048 * k, 0.012 * k, 8, 14), 金边材);
    钥匙环.position.set(-0.31 * k, 0.30 * k, 0.12 * k);
    this.主体枢.add(钥匙环);
    const 钥匙杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.010 * k, 0.010 * k, 0.12 * k, 8), 金边材);
    钥匙杆.position.set(-0.31 * k, 0.21 * k, 0.12 * k);
    this.主体枢.add(钥匙杆);
    const 钥匙齿片 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.034 * k, 8), 金边材);
    钥匙齿片.rotation.z = Math.PI / 2;
    钥匙齿片.position.set(-0.292 * k, 0.175 * k, 0.12 * k);
    this.主体枢.add(钥匙齿片);

    const 卷轴筒 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.045 * k, 0.26 * k, 12), 木杖材);
    卷轴筒.rotation.set(0.3, 0, -0.45);
    卷轴筒.position.set(0.32 * k, 0.30 * k, 0.06 * k);
    this.主体枢.add(卷轴筒);

    // 背后用双肩皮带紧束贴背的三本厚重线装典籍
    for (const sx of [-1, 1]) {
      const 捆书背带 = new THREE.Mesh(new THREE.TorusGeometry(0.24 * k, 0.018 * k, 8, 20), 木杖材);
      捆书背带.rotation.y = Math.PI / 2;
      捆书背带.position.set(sx * 0.12 * k, 0.48 * k, -0.06 * k);
      this.主体枢.add(捆书背带);
    }
    const 书堆组 = new THREE.Group();
    书堆组.position.set(0, 0.44 * k, -0.275 * k);
    书堆组.rotation.x = 0.15;
    const 书色表 = [0x991b1b, 0x0f766e, 0x92400e];
    for (let i = 0; i < 3; i++) {
      const 书层 = new THREE.Group();
      书层.position.set((i - 1) * 0.018 * k, i * 0.114 * k, 0);
      书层.rotation.y = (i - 1) * 0.14;
      const 封面 = new THREE.Mesh(创建圆角方体几何(0.40 * k, 0.106 * k, 0.28 * k, 0.022 * k), 粗糙着色(书色表[i]));
      书层.add(封面);
      const 书背棱 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * k, 0.052 * k, 0.28 * k, 10), 金边材);
      书背棱.rotation.x = Math.PI / 2;
      书背棱.position.x = -0.19 * k;
      书层.add(书背棱);
      const 书芯 = new THREE.Mesh(创建圆角方体几何(0.37 * k, 0.072 * k, 0.26 * k, 0.014 * k), 菌肉材);
      书芯.position.z = 0.015 * k;
      书层.add(书芯);
      书堆组.add(书层);
    }
    this.主体枢.add(书堆组);

    // 3. 精细老者菌头 + 拱形白眉/八字胡/长须 + 老花镜 + 菌环衔接 + 完全封闭实体花蘑菇伞帽
    this.头枢.position.set(0, 0.72 * k, 0.05 * k);
    const 菌头 = new THREE.Mesh(new THREE.SphereGeometry(0.28 * k, 22, 18), 菌肉材);
    菌头.scale.set(0.98, 1.06, 0.96);
    菌头.position.y = 0.22 * k;
    this.头枢.add(菌头);

    const 菌环 = new THREE.Mesh(new THREE.TorusGeometry(0.235 * k, 0.036 * k, 10, 22), 菌肉材);
    菌环.rotation.x = Math.PI / 2 - 0.12;
    菌环.position.set(0, 0.435 * k, -0.02 * k);
    this.头枢.add(菌环);

    this.头枢.add(建双目(0.098 * k, 0.25 * k, 0.24 * k, 0.044 * k, 0x1e293b));

    const 圆鼻 = new THREE.Mesh(new THREE.SphereGeometry(0.062 * k, 12, 10), 粗糙着色(0xfde68a));
    圆鼻.scale.set(1.08, 0.92, 1.0);
    圆鼻.position.set(0, 0.19 * k, 0.29 * k);
    this.头枢.add(圆鼻);

    // 半月形金框老花镜 + 镜架腿
    for (const sx of [-1, 1]) {
      const 镜 = new THREE.Mesh(new THREE.TorusGeometry(0.068 * k, 0.010 * k, 8, 16), 金边材);
      镜.position.set(sx * 0.105 * k, 0.23 * k, 0.295 * k);
      this.头枢.add(镜);
      const 镜臂 = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * k, 0.006 * k, 0.18 * k, 6), 金边材);
      镜臂.rotation.x = Math.PI / 2;
      镜臂.position.set(sx * 0.165 * k, 0.235 * k, 0.205 * k);
      this.头枢.add(镜臂);
    }

    // 两簇蓬松拱形白长眉（一体渐细弧线）
    for (const sx of [-1, 1]) {
      const 主眉 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.040 * k, 0.304 * k, 0.264 * k),
            new THREE.Vector3(sx * 0.105 * k, 0.336 * k, 0.262 * k),
            new THREE.Vector3(sx * 0.168 * k, 0.312 * k, 0.242 * k),
            new THREE.Vector3(sx * 0.212 * k, 0.285 * k, 0.218 * k),
          ],
          0.026 * k,
          0.008 * k,
          12,
          8
        ),
        白须材
      );
      this.头枢.add(主眉);
      const 眉尖 = new THREE.Mesh(new THREE.SphereGeometry(0.009 * k, 8, 8), 白须材);
      眉尖.position.set(sx * 0.212 * k, 0.285 * k, 0.218 * k);
      this.头枢.add(眉尖);
    }

    // 蓬松腮须托 + 弯卷八字胡 + 多缕波浪长白胡须
    this.胡须枢.position.set(0, 0.145 * k, 0.26 * k);
    const 须底托 = new THREE.Mesh(new THREE.SphereGeometry(0.082 * k, 14, 12), 白须材);
    须底托.scale.set(1.15, 0.92, 0.80);
    须底托.position.set(0, -0.048 * k, 0.004 * k);
    this.胡须枢.add(须底托);

    for (const sx of [-1, 1]) {
      const 腮须团 = new THREE.Mesh(new THREE.SphereGeometry(0.066 * k, 12, 10), 白须材);
      腮须团.scale.set(0.95, 1.05, 0.82);
      腮须团.position.set(sx * 0.072 * k, -0.024 * k, -0.024 * k);
      this.胡须枢.add(腮须团);

      const 上唇须 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.010 * k, 0.026 * k, 0.032 * k),
            new THREE.Vector3(sx * 0.068 * k, 0.008 * k, 0.028 * k),
            new THREE.Vector3(sx * 0.128 * k, -0.012 * k, 0.006 * k),
            new THREE.Vector3(sx * 0.165 * k, 0.016 * k, -0.020 * k),
          ],
          0.030 * k,
          0.010 * k,
          12,
          8
        ),
        白须材
      );
      this.胡须枢.add(上唇须);

      const 唇须尖 = new THREE.Mesh(new THREE.SphereGeometry(0.011 * k, 8, 8), 白须材);
      唇须尖.position.set(sx * 0.165 * k, 0.016 * k, -0.020 * k);
      this.胡须枢.add(唇须尖);

      const 内波浪须 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.056 * k, -0.036 * k, -0.006 * k),
            new THREE.Vector3(sx * 0.072 * k, -0.128 * k, 0.032 * k),
            new THREE.Vector3(sx * 0.058 * k, -0.222 * k, 0.060 * k),
            new THREE.Vector3(sx * 0.034 * k, -0.302 * k, 0.064 * k),
          ],
          0.052 * k,
          0.014 * k,
          14,
          10
        ),
        白须材
      );
      this.胡须枢.add(内波浪须);

      const 内须尖 = new THREE.Mesh(new THREE.SphereGeometry(0.015 * k, 8, 8), 白须材);
      内须尖.position.set(sx * 0.034 * k, -0.302 * k, 0.064 * k);
      this.胡须枢.add(内须尖);

      const 外卷须 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(sx * 0.098 * k, -0.026 * k, -0.028 * k),
            new THREE.Vector3(sx * 0.114 * k, -0.102 * k, 0.002 * k),
            new THREE.Vector3(sx * 0.092 * k, -0.180 * k, 0.026 * k),
            new THREE.Vector3(sx * 0.068 * k, -0.222 * k, 0.030 * k),
          ],
          0.038 * k,
          0.012 * k,
          12,
          8
        ),
        白须材
      );
      this.胡须枢.add(外卷须);

      const 外须尖 = new THREE.Mesh(new THREE.SphereGeometry(0.013 * k, 8, 8), 白须材);
      外须尖.position.set(sx * 0.068 * k, -0.222 * k, 0.030 * k);
      this.胡须枢.add(外须尖);
    }

    const 中波浪须 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0, -0.042 * k, 0.006 * k),
          new THREE.Vector3(0.006 * k, -0.132 * k, 0.046 * k),
          new THREE.Vector3(-0.008 * k, -0.232 * k, 0.078 * k),
          new THREE.Vector3(0.006 * k, -0.322 * k, 0.086 * k),
          new THREE.Vector3(0, -0.392 * k, 0.070 * k),
        ],
        0.076 * k,
        0.017 * k,
        16,
        10
      ),
      白须材
    );
    this.胡须枢.add(中波浪须);

    const 中须尖 = new THREE.Mesh(new THREE.SphereGeometry(0.018 * k, 10, 8), 白须材);
    中须尖.position.set(0, -0.392 * k, 0.070 * k);
    this.胡须枢.add(中须尖);
    this.头枢.add(this.胡须枢);

    // 完全封闭、内部绝不透明的双层实体花蘑菇帽
    this.蘑菇帽枢.position.set(0, 0.39 * k, -0.05 * k);
    this.蘑菇帽枢.rotation.x = -0.15;

    // 外伞盖（严格自下缘向上顶点顺序，法线朝外+双面兜底，彻底消除外表面透明穿透）
    const 外伞轮廓 = [
      new THREE.Vector2(0.64 * k, 0.02 * k),
      new THREE.Vector2(0.71 * k, 0.02 * k),
      new THREE.Vector2(0.74 * k, 0.10 * k),
      new THREE.Vector2(0.60 * k, 0.33 * k),
      new THREE.Vector2(0.32 * k, 0.52 * k),
      new THREE.Vector2(0, 0.58 * k),
    ];
    const 外菌伞 = new THREE.Mesh(new THREE.LatheGeometry(外伞轮廓, 32), 伞材);
    this.蘑菇帽枢.add(外菌伞);

    // 封闭乳黄底盘菌肉（法线朝下 + DoubleSide，彻底消除仰视镂空透明问题）
    const 底肉轮廓 = [
      new THREE.Vector2(0, 0.22 * k),
      new THREE.Vector2(0.24 * k, 0.18 * k),
      new THREE.Vector2(0.48 * k, 0.08 * k),
      new THREE.Vector2(0.66 * k, 0.02 * k),
      new THREE.Vector2(0.71 * k, 0.02 * k),
    ];
    const 内菌肉 = new THREE.Mesh(new THREE.LatheGeometry(底肉轮廓, 32), 菌底材);
    this.蘑菇帽枢.add(内菌肉);

    // 伞缘奶白卷边环
    const 伞缘唇 = new THREE.Mesh(new THREE.TorusGeometry(0.68 * k, 0.032 * k, 10, 32), 菌肉材);
    伞缘唇.rotation.x = Math.PI / 2;
    伞缘唇.position.y = 0.025 * k;
    this.蘑菇帽枢.add(伞缘唇);

    // 32片立体放射菌褶贴合在实体菌盖下方
    const 褶材 = 粗糙着色(0xfde68a);
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const 褶 = new THREE.Mesh(new THREE.BoxGeometry(0.014 * k, 0.038 * k, 0.43 * k), 褶材);
      褶.position.set(Math.sin(ang) * 0.42 * k, 0.095 * k, Math.cos(ang) * 0.42 * k);
      褶.rotation.order = 'YXZ';
      褶.rotation.set(0.28, ang, 0);
      this.蘑菇帽枢.add(褶);
    }

    // 伞顶3D立体奶白斑块 + 两朵封闭实体萌芽小蘑菇
    const 斑点坐标: [number, number, number, number][] = [
      [-0.36, 0.36, 0.22, 0.075],
      [0.32, 0.39, 0.20, 0.065],
      [-0.18, 0.48, -0.25, 0.08],
      [0.44, 0.24, -0.24, 0.07],
    ];
    for (const [bx, by, bz, br] of 斑点坐标) {
      const 斑块 = new THREE.Mesh(new THREE.SphereGeometry(br * k, 12, 10), 菌肉材);
      斑块.scale.set(1.1, 1.1, 0.42);
      斑块.position.set(bx * k, by * k, bz * k);
      斑块.lookAt(0, 0.1 * k, 0);
      this.蘑菇帽枢.add(斑块);
    }

    for (const [mx, my, mz, ms, tilt] of [
      [0.21, 0.54, 0.08, 1.0, -0.28],
      [-0.38, 0.34, -0.10, 0.72, 0.36],
    ] as [number, number, number, number, number][]) {
      const 小茎 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k * ms, 0.03 * k * ms, 0.10 * k * ms, 8), 菌肉材);
      小茎.position.set(mx * k, my * k, mz * k);
      小茎.rotation.z = tilt;
      this.蘑菇帽枢.add(小茎);
      const 小伞 = new THREE.Mesh(new THREE.SphereGeometry(0.092 * k * ms, 12, 10), 紫边材);
      小伞.scale.set(1.0, 0.58, 1.0);
      小伞.position.set((mx - Math.sin(tilt) * 0.05) * k, (my + 0.048 * ms) * k, mz * k);
      小伞.rotation.z = tilt;
      this.蘑菇帽枢.add(小伞);
    }

    this.流苏枢.position.set(-0.62 * k, 0.04 * k, 0.16 * k);
    const 丝带 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(-0.02 * k, -0.10 * k, 0.02 * k),
          new THREE.Vector3(-0.01 * k, -0.21 * k, 0.01 * k),
        ],
        0.016 * k,
        0.012 * k,
        8,
        8
      ),
      金边材
    );
    this.流苏枢.add(丝带);
    const 流苏球 = new THREE.Mesh(new THREE.ConeGeometry(0.036 * k, 0.085 * k, 10), 红绸材);
    流苏球.position.set(-0.01 * k, -0.25 * k, 0.01 * k);
    this.流苏枢.add(流苏球);
    this.蘑菇帽枢.add(this.流苏枢);

    this.头枢.add(this.蘑菇帽枢);

    // 4. 肩袖球深嵌披肩的一体式宽大长袍袖 + 左手捧V型发光魔法古籍
    const 建学究长袖 = (臂枢: THREE.Group, sx: number) => {
      臂枢.position.set(sx * 0.235 * k, 0.56 * k, 0.025 * k);
      const 肩袖球 = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 14, 12), 紫边材);
      臂枢.add(肩袖球);

      const 弯袖 = new THREE.Mesh(
        创建弯管几何(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(sx * 0.075 * k, -0.14 * k, 0.055 * k),
            new THREE.Vector3(sx * 0.095 * k, -0.29 * k, 0.115 * k),
          ],
          0.090 * k,
          0.125 * k,
          14,
          12
        ),
        学者袍材
      );
      臂枢.add(弯袖);

      const 袖金边 = new THREE.Mesh(new THREE.TorusGeometry(0.122 * k, 0.014 * k, 8, 18), 金边材);
      袖金边.rotation.x = Math.PI * 0.40;
      袖金边.position.set(sx * 0.095 * k, -0.29 * k, 0.115 * k);
      臂枢.add(袖金边);

      const 肉手 = new THREE.Mesh(new THREE.SphereGeometry(0.068 * k, 12, 10), 菌肉材);
      肉手.position.set(sx * 0.095 * k, -0.315 * k, 0.145 * k);
      臂枢.add(肉手);
    };

    建学究长袖(this.臂左, -1);

    const 法书组 = new THREE.Group();
    法书组.position.set(-0.065 * k, -0.295 * k, 0.275 * k);
    法书组.rotation.set(0.55, 0.25, 0);
    const 页纹 = 获取法书页纹理();
    const 书页材 = 页纹
      ? new THREE.MeshStandardMaterial({ map: 页纹, emissive: 0x38bdf8, emissiveIntensity: 0.32, roughness: 0.60 })
      : 粗糙着色(0xfef3c7);

    // 书脊 + 左右V形展开封皮与书页
    const 书脊 = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * k, 0.024 * k, 0.29 * k, 10), 金边材);
    书脊.rotation.x = Math.PI / 2;
    法书组.add(书脊);
    for (const sx of [-1, 1]) {
      const 半封皮 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.024 * k, 0.29 * k, 0.012 * k), 书皮材);
      半封皮.position.set(sx * 0.095 * k, 0.015 * k, 0);
      半封皮.rotation.z = sx * 0.22;
      法书组.add(半封皮);

      const 半书页 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.030 * k, 0.25 * k, 0.010 * k), 书页材);
      半书页.position.set(sx * 0.088 * k, 0.028 * k, 0);
      半书页.rotation.z = sx * 0.22;
      法书组.add(半书页);
    }
    const 书签带 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.01 * k, 0.02 * k, 0.11 * k),
          new THREE.Vector3(0.02 * k, -0.02 * k, 0.17 * k),
          new THREE.Vector3(0.03 * k, -0.09 * k, 0.19 * k),
        ],
        0.010 * k,
        0.008 * k,
        8,
        6
      ),
      红绸材
    );
    法书组.add(书签带);
    this.臂左.add(法书组);

    // 5. 右手拄苍老盘曲弯木法杖 + 六角黄铜书虫吊灯
    建学究长袖(this.臂右, 1);

    const 杖杆 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.09 * k, -0.78 * k, 0.16 * k),
          new THREE.Vector3(0.07 * k, -0.32 * k, 0.15 * k),
          new THREE.Vector3(0.11 * k, 0.34 * k, 0.20 * k),
          new THREE.Vector3(0.24 * k, 0.52 * k, 0.26 * k),
          new THREE.Vector3(0.35 * k, 0.44 * k, 0.28 * k),
        ],
        0.028 * k,
        0.018 * k,
        16,
        10
      ),
      木杖材
    );
    this.臂右.add(杖杆);

    const 杖底铜箍 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.022 * k, 0.09 * k, 10), 铜材);
    杖底铜箍.position.set(0.09 * k, -0.74 * k, 0.16 * k);
    this.臂右.add(杖底铜箍);

    this.提灯枢.position.set(0.35 * k, 0.44 * k, 0.28 * k);
    const 灯顶 = new THREE.Mesh(new THREE.ConeGeometry(0.095 * k, 0.075 * k, 6), 金边材);
    灯顶.position.y = -0.06 * k;
    this.提灯枢.add(灯顶);
    const 灯芯 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062 * k, 0.052 * k, 0.14 * k, 6),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 1.5, roughness: 0.2 })
    );
    灯芯.position.y = -0.15 * k;
    this.提灯枢.add(灯芯);
    const 灯底托 = new THREE.Mesh(new THREE.ConeGeometry(0.075 * k, 0.05 * k, 6), 金边材);
    灯底托.rotation.x = Math.PI;
    灯底托.position.y = -0.24 * k;
    this.提灯枢.add(灯底托);
    this.臂右.add(this.提灯枢);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.42 * k, -0.58 * k);
    this.躯干.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 && !是吟唱 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) {
      this.步相 += dt * (this.当前动作 === '倒车' ? -7.2 : 8.4) * 活;
    }
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.80) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.15))
      : 0;
    const 攻相 = 是攻 ? (t % 0.72) / 0.72 : 0;
    const 特相 = 是特攻 ? (t % 1.0) / 1.0 : 0;

    this.主体枢.position.set(0, 0.28 * k, 0);
    this.主体枢.rotation.set(0.06, 0, 0);

    let 身Y = (是走 ? Math.abs(步) * 0.065 : Math.sin(t * 2.1) * 0.018) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? 0.10 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.20;
    let 缩X = 1;
    let 缩Y = 1;
    let 缩Z = 1;

    this.头枢.rotation.set(0.05 + Math.sin(t * 2.1) * 0.05, Math.sin(t * 1.1) * 0.10, 0);
    this.蘑菇帽枢.rotation.set(-0.15 + Math.sin(t * 2.3) * 0.03, 0, Math.cos(t * 1.9) * 0.04);
    this.胡须枢.rotation.x = Math.sin(t * 3.0) * 0.08;
    this.流苏枢.rotation.z = Math.sin(t * 3.2) * 0.15;
    this.提灯枢.rotation.z = Math.sin(t * 2.8) * 0.16 + 惯.离心甩 * 0.16;

    this.臂左.rotation.set(是走 ? 步 * 0.35 - 0.35 : -0.35 + Math.sin(t * 2.0) * 0.06, 0, 0);
    this.臂右.rotation.set(是走 ? -步 * 0.45 : Math.sin(t * 2.0) * 0.05, 0, 0);
    this.腿左.rotation.set(是走 ? -步 * 0.55 : 0, 0, 0);
    this.腿右.rotation.set(是走 ? 步 * 0.55 : 0, 0, 0);

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (是舞) {
      身Y += Math.abs(Math.sin(t * 5.2)) * 0.14 * k;
      身旋Z += Math.sin(t * 5.2) * 0.16;
      this.臂左.rotation.set(-1.1 + Math.sin(t * 6) * 0.35, 0, -0.2);
      this.臂右.rotation.set(-1.1 - Math.sin(t * 6) * 0.35, 0, 0.2);
    } else if (是吟唱) {
      this.臂左.rotation.set(-1.15, 0.3, 0);
      this.臂右.rotation.set(-1.35 + Math.sin(t * 4) * 0.15, -0.2, 0);
      this.蘑菇帽枢.rotation.z = Math.sin(t * 4.5) * 0.08;
    } else if (是亡) {
      身旋X = 0.12 * 亡态.蓄 - 1.44 * 亡态.终倒;
      身旋Z = 0.15 * 亡态.终倒;
      身Y = (-0.04 * 亡态.蓄 + 0.30 * 亡态.终倒 + 0.05 * 亡态.弹) * k;
      this.臂左.rotation.set(-0.4 * 亡态.蓄, 0, -0.7 * 亡态.终倒);
      this.臂右.rotation.set(-0.4 * 亡态.蓄, 0, 0.7 * 亡态.终倒);
    } else if (是复活) {
      const 冒 = 1 - 复相;
      身Y = (-0.45 * 冒 + Math.sin(复相 * Math.PI) * 0.22) * k;
      缩Y = 0.4 + 0.6 * 复相;
    } else if (是特攻) {
      const 蓄 = 特相 < 0.35 ? 特相 / 0.35 : 0;
      const 震 = 特相 >= 0.35 && 特相 < 0.78 ? Math.sin(((特相 - 0.35) / 0.43) * Math.PI) : 0;
      身Y += (-0.08 * 蓄 + 0.26 * 震) * k;
      this.臂右.rotation.set(-2.1 * 蓄 + 0.75 * 震, 0, 0);
      this.臂左.rotation.set(-1.25 * 震, 0.25, 0);
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      const 侧 = this.当前动作 === '左攻击' ? 1 : this.当前动作 === '右攻击' ? -1 : 0;
      身Z += 0.18 * 击 * k;
      this.主体枢.rotation.y = 侧 * 0.42 * 击;
      this.臂右.rotation.set(-1.65 * 击, 0, 0);
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 7.2) * 0.22;
      this.蘑菇帽枢.rotation.z = Math.cos(t * 6.5) * 0.24;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.30 * 重创.包络;
      缩X *= 1 + 0.15 * 重创.扁压;
      缩Y *= 1 - 0.20 * 重创.扁压;
      缩Z *= 1 + 0.15 * 重创.扁压;
    }

    this.躯干.position.set(0, 身Y, 身Z);
    this.躯干.rotation.set(身旋X, 0, 身旋Z);
    this.躯干.scale.set(缩X, 缩Y, 缩Z);
  }
}

// ============================================================
// 3. 英雄联盟风格独立建筑：小卖部
// ============================================================
function 创建斜坡瓦面(宽: number, 长: number, 厚: number, 材: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(创建圆角方体几何(宽, 厚, 长, 0.025 * Math.min(宽, 长)), 材);
}

export class 小卖部模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 屋身枢 = new THREE.Group();
  private 屋顶枢 = new THREE.Group();
  private 招牌枢 = new THREE.Group();
  private 左灯枢 = new THREE.Group();
  private 右灯枢 = new THREE.Group();
  private 风铃组: THREE.Group[] = [];
  private 烟球A = new THREE.Mesh();
  private 烟球B = new THREE.Mesh();
  private 货架药水组: THREE.Mesh[] = [];
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_canteen_shop', '小卖部', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 3.45 * (Number(this.参数.体格大小) || 1.0);
  }

  获取台面挂点(): THREE.Group {
    return this.屋身枢;
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.屋身枢 = new THREE.Group();
    this.屋顶枢 = new THREE.Group();
    this.招牌枢 = new THREE.Group();
    this.左灯枢 = new THREE.Group();
    this.右灯枢 = new THREE.Group();
    this.风铃组 = [];
    this.货架药水组 = [];

    this.模型组.add(this.根枢);
    this.根枢.add(this.屋身枢);
    this.屋身枢.add(this.屋顶枢, this.招牌枢, this.左灯枢, this.右灯枢);

    const 砖纹 = 获取砖石纹理();
    const 石材 = 砖纹
      ? new THREE.MeshStandardMaterial({ map: 砖纹, roughness: 0.88 })
      : 粗糙着色(0x64748b);
    const 深石材 = 粗糙着色(0x475569);
    const 木纹 = 获取木板纹理();
    const 木材 = 木纹
      ? new THREE.MeshStandardMaterial({ map: 木纹, roughness: 0.78 })
      : 粗糙着色(0x78350f);
    const 深木材 = 粗糙着色(0x451a03);
    const 暖黄木 = 粗糙着色(0xb45309);
    const 瓦纹 = 获取瓦片纹理('#c2410c', '#7c2d12', false);
    const 瓦材 = 瓦纹
      ? new THREE.MeshStandardMaterial({ map: 瓦纹, roughness: 0.68 })
      : 粗糙着色(0xc2410c);
    const 红棚材 = 粗糙着色(0xdc2626);
    const 白棚材 = 粗糙着色(0xfef3c7);
    const 绿植材 = 粗糙着色(0x22c55e);
    const 花粉材 = 粗糙着色(0xf43f5e);
    const 花黄材 = 粗糙着色(0xfacc15);
    const 铁材 = 金属着色(0x334155);
    const 铜材 = 金属着色(0xf59e0b);
    const 金材 = 金属着色(0xfacc15);
    const 暖窗材 = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.2, roughness: 0.25 });

    // 1. 八角石砌台基 + 护石边箍 + 木地板 + 雕石前沿台阶 (y = 0)
    const 地基 = new THREE.Mesh(new THREE.CylinderGeometry(1.52 * k, 1.66 * k, 0.20 * k, 8), 石材);
    地基.position.y = 0.10 * k;
    地基.rotation.y = Math.PI / 8;
    地基.castShadow = true;
    地基.receiveShadow = true;
    this.屋身枢.add(地基);

    const 台基沿环 = new THREE.Mesh(new THREE.CylinderGeometry(1.56 * k, 1.58 * k, 0.05 * k, 8), 深石材);
    台基沿环.position.y = 0.19 * k;
    台基沿环.rotation.y = Math.PI / 8;
    this.屋身枢.add(台基沿环);

    const 木台板 = new THREE.Mesh(创建圆角方体几何(2.26 * k, 0.06 * k, 1.96 * k, 0.03 * k), 木材);
    木台板.position.set(0, 0.22 * k, 0);
    木台板.receiveShadow = true;
    this.屋身枢.add(木台板);

    const 台阶1 = new THREE.Mesh(创建圆角方体几何(1.24 * k, 0.10 * k, 0.42 * k, 0.02 * k), 石材);
    台阶1.position.set(0, 0.05 * k, 1.48 * k);
    this.屋身枢.add(台阶1);
    const 台阶2 = new THREE.Mesh(创建圆角方体几何(1.00 * k, 0.10 * k, 0.28 * k, 0.02 * k), 石材);
    台阶2.position.set(0, 0.15 * k, 1.34 * k);
    this.屋身枢.add(台阶2);

    for (const sx of [-1, 1]) {
      const 阶石墩 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 0.24 * k, 0.48 * k, 0.02 * k), 深石材);
      阶石墩.position.set(sx * 0.64 * k, 0.12 * k, 1.44 * k);
      this.屋身枢.add(阶石墩);
    }

    // 2. 四根粗木柱 + 斜撑木肘 + 木质护壁与花窗侧墙
    const 柱坐标: [number, number][] = [
      [-0.96, 0.78],
      [0.96, 0.78],
      [-0.96, -0.78],
      [0.96, -0.78],
    ];
    for (const [px, pz] of 柱坐标) {
      const 墩 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.17 * k, 0.18 * k, 8), 深石材);
      墩.position.set(px * k, 0.30 * k, pz * k);
      this.屋身枢.add(墩);

      const 柱 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 1.52 * k, 0.18 * k, 0.025 * k), 深木材);
      柱.position.set(px * k, 1.10 * k, pz * k);
      柱.castShadow = true;
      this.屋身枢.add(柱);

      const 铁箍 = new THREE.Mesh(new THREE.BoxGeometry(0.20 * k, 0.07 * k, 0.20 * k), 铁材);
      铁箍.position.set(px * k, 0.50 * k, pz * k);
      this.屋身枢.add(铁箍);

      // 檐下斜撑木肘
      const 肘 = new THREE.Mesh(创建圆角方体几何(0.09 * k, 0.40 * k, 0.09 * k, 0.015 * k), 深木材);
      肘.position.set(px * 0.84 * k, 1.62 * k, pz * k);
      肘.rotation.z = px > 0 ? -0.68 : 0.68;
      this.屋身枢.add(肘);
    }

    const 后墙 = new THREE.Mesh(创建圆角方体几何(1.94 * k, 1.44 * k, 0.16 * k, 0.025 * k), 木材);
    后墙.position.set(0, 0.94 * k, -0.78 * k);
    后墙.castShadow = true;
    this.屋身枢.add(后墙);

    // 后墙外立面护壁石裙 + 竖向桁架木条
    const 后石裙 = new THREE.Mesh(创建圆角方体几何(2.00 * k, 0.44 * k, 0.20 * k, 0.02 * k), 石材);
    后石裙.position.set(0, 0.42 * k, -0.80 * k);
    this.屋身枢.add(后石裙);
    for (const wx of [-0.52, 0, 0.52]) {
      const 桁柱 = new THREE.Mesh(创建圆角方体几何(0.09 * k, 1.04 * k, 0.20 * k, 0.015 * k), 深木材);
      桁柱.position.set(wx * k, 1.16 * k, -0.80 * k);
      this.屋身枢.add(桁柱);
    }

    // 左侧墙体 + 开敞小侧窗与花箱
    const 左半墙 = new THREE.Mesh(创建圆角方体几何(0.14 * k, 0.82 * k, 1.54 * k, 0.02 * k), 木材);
    左半墙.position.set(-0.96 * k, 0.63 * k, 0);
    this.屋身枢.add(左半墙);
    const 左护腰梁 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.08 * k, 1.62 * k, 0.015 * k), 深木材);
    左护腰梁.position.set(-0.96 * k, 1.04 * k, 0);
    this.屋身枢.add(左护腰梁);

    // 左侧花箱与簇花
    const 花箱槽 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.18 * k, 0.68 * k, 0.02 * k), 深木材);
    花箱槽.position.set(-1.14 * k, 0.96 * k, 0.08 * k);
    this.屋身枢.add(花箱槽);
    for (let f = 0; f < 4; f++) {
      const fz = (-0.14 + f * 0.14) * k;
      const 叶丛 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.10 * k, 0), 绿植材);
      叶丛.position.set(-1.14 * k, 1.09 * k, fz);
      this.屋身枢.add(叶丛);
      const 花 = new THREE.Mesh(new THREE.SphereGeometry(0.052 * k, 8, 6), f % 2 === 0 ? 花粉材 : 花黄材);
      花.position.set(-1.18 * k, 1.16 * k, fz);
      this.屋身枢.add(花);
    }

    // 内部双层货架背板 + 发光格子灯窗 + 罐装货物
    const 内货架下 = new THREE.Mesh(创建圆角方体几何(1.56 * k, 0.07 * k, 0.30 * k, 0.015 * k), 深木材);
    内货架下.position.set(0, 0.94 * k, -0.58 * k);
    this.屋身枢.add(内货架下);
    const 内货架上 = new THREE.Mesh(创建圆角方体几何(1.56 * k, 0.07 * k, 0.28 * k, 0.015 * k), 深木材);
    内货架上.position.set(0, 1.24 * k, -0.58 * k);
    this.屋身枢.add(内货架上);

    for (let j = 0; j < 4; j++) {
      const 罐 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055 * k, 0.06 * k, 0.14 * k, 10),
        j % 2 === 0 ? 铜材 : 光滑着色(0x38bdf8)
      );
      罐.position.set((-0.58 + j * 0.38) * k, 1.04 * k, -0.56 * k);
      this.屋身枢.add(罐);
    }

    const 内灯窗框 = new THREE.Mesh(创建圆角方体几何(0.64 * k, 0.48 * k, 0.08 * k, 0.02 * k), 深木材);
    内灯窗框.position.set(0, 1.42 * k, -0.68 * k);
    this.屋身枢.add(内灯窗框);
    const 内灯窗 = new THREE.Mesh(创建圆角方体几何(0.54 * k, 0.38 * k, 0.06 * k, 0.015 * k), 暖窗材);
    内灯窗.position.set(0, 1.42 * k, -0.66 * k);
    this.屋身枢.add(内灯窗);
    const 窗竖棂 = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.40 * k, 0.08 * k), 深木材);
    窗竖棂.position.set(0, 1.42 * k, -0.66 * k);
    const 窗横棂 = new THREE.Mesh(new THREE.BoxGeometry(0.56 * k, 0.03 * k, 0.08 * k), 深木材);
    窗横棂.position.set(0, 1.42 * k, -0.66 * k);
    this.屋身枢.add(窗竖棂, 窗横棂);

    // 3. 前柜台 + 菜单挂板 + 金币堆 + 账本 + 黄铜天平 + 糖罐（保留仓鼠商人站位 x=-0.24,z=0.62 净空）
    const 柜台体 = new THREE.Mesh(创建圆角方体几何(1.76 * k, 0.60 * k, 0.44 * k, 0.03 * k), 木材);
    柜台体.position.set(0, 0.52 * k, 0.78 * k);
    this.屋身枢.add(柜台体);

    const 柜台前框 = new THREE.Mesh(创建圆角方体几何(1.62 * k, 0.46 * k, 0.04 * k, 0.015 * k), 深木材);
    柜台前框.position.set(0, 0.52 * k, 1.00 * k);
    this.屋身枢.add(柜台前框);

    const 菜单纹 = 获取菜单牌纹理();
    const 菜单牌 = new THREE.Mesh(
      创建圆角方体几何(0.58 * k, 0.32 * k, 0.04 * k, 0.01 * k),
      菜单纹 ? new THREE.MeshStandardMaterial({ map: 菜单纹, roughness: 0.6 }) : 粗糙着色(0x1e293b)
    );
    菜单牌.position.set(-0.46 * k, 0.52 * k, 1.02 * k);
    this.屋身枢.add(菜单牌);

    const 柜台面 = new THREE.Mesh(创建圆角方体几何(1.96 * k, 0.09 * k, 0.60 * k, 0.025 * k), 深木材);
    柜台面.position.set(0, 0.85 * k, 0.80 * k);
    this.屋身枢.add(柜台面);

    for (let i = 0; i < 4; i++) {
      const 金堆 = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * k, 0.068 * k, (0.055 + i * 0.022) * k, 12), 金材);
      金堆.position.set((-0.78 + i * 0.11) * k, (0.92 + i * 0.01) * k, 0.92 * k);
      this.屋身枢.add(金堆);
    }

    // 右前账本与墨水瓶
    const 账本 = new THREE.Mesh(创建圆角方体几何(0.28 * k, 0.045 * k, 0.22 * k, 0.01 * k), 粗糙着色(0x991b1b));
    账本.position.set(0.18 * k, 0.92 * k, 0.88 * k);
    账本.rotation.y = 0.22;
    this.屋身枢.add(账本);

    // 黄铜天平秤 (x=0.52, z=0.88)
    const 秤柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * k, 0.042 * k, 0.26 * k, 10), 铜材);
    秤柱.position.set(0.48 * k, 1.02 * k, 0.90 * k);
    this.屋身枢.add(秤柱);
    const 秤杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * k, 0.01 * k, 0.28 * k, 8), 铜材);
    秤杆.rotation.z = Math.PI / 2 - 0.12;
    秤杆.position.set(0.48 * k, 1.13 * k, 0.90 * k);
    this.屋身枢.add(秤杆);
    for (const sx of [-1, 1]) {
      const 秤盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.036 * k, 0.02 * k, 10), 金材);
      秤盘.position.set((0.48 + sx * 0.12) * k, (1.03 - sx * 0.014) * k, 0.90 * k);
      this.屋身枢.add(秤盘);
    }

    const 糖罐 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * k, 0.095 * k, 0.20 * k, 12), 光滑着色(0xbae6fd));
    糖罐.position.set(0.76 * k, 1.00 * k, 0.84 * k);
    this.屋身枢.add(糖罐);
    const 罐盖 = new THREE.Mesh(new THREE.CylinderGeometry(0.105 * k, 0.105 * k, 0.04 * k, 12), 红棚材);
    罐盖.position.set(0.76 * k, 1.11 * k, 0.84 * k);
    this.屋身枢.add(罐盖);

    // 4. 红白条纹波浪遮阳雨棚 + 铁撑杆 + 双侧晃动风铃
    const 雨棚组 = new THREE.Group();
    雨棚组.position.set(0, 1.72 * k, 1.06 * k);
    for (let i = 0; i < 7; i++) {
      const bx = (i - 3) * 0.30 * k;
      const 材 = i % 2 === 0 ? 红棚材 : 白棚材;
      const 条 = new THREE.Mesh(创建圆角方体几何(0.31 * k, 0.07 * k, 0.66 * k, 0.02 * k), 材);
      条.position.set(bx, 0, 0);
      条.rotation.x = 0.34;
      雨棚组.add(条);

      const 垂片 = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.15 * k, 0.055 * k, 12), 材);
      垂片.rotation.x = Math.PI / 2;
      垂片.position.set(bx, -0.12 * k, 0.31 * k);
      雨棚组.add(垂片);
    }
    for (const sx of [-1, 1]) {
      const 棚撑 = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * k, 0.02 * k, 0.44 * k, 8), 铁材);
      棚撑.position.set(sx * 0.96 * k, -0.16 * k, -0.08 * k);
      棚撑.rotation.x = 0.72;
      雨棚组.add(棚撑);

      const 铃枢 = new THREE.Group();
      铃枢.position.set(sx * 1.02 * k, -0.13 * k, 0.31 * k);
      const 铃索 = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * k, 0.008 * k, 0.09 * k, 6), 铜材);
      铃索.position.y = -0.045 * k;
      铃枢.add(铃索);
      const 铜铃 = new THREE.Mesh(new THREE.ConeGeometry(0.055 * k, 0.10 * k, 10), 金材);
      铜铃.position.y = -0.12 * k;
      铃枢.add(铜铃);
      this.风铃组.push(铃枢);
      雨棚组.add(铃枢);
    }
    this.屋身枢.add(雨棚组);

    // 5. 人字双坡瓦片主屋顶 + 椽头 + 封檐木 + 阁楼天窗棂叶 + 粗木屋脊 + 砌砖烟囱
    this.屋顶枢.position.set(0, 1.82 * k, 0);
    const 檐梁框 = new THREE.Mesh(创建圆角方体几何(2.40 * k, 0.12 * k, 2.04 * k, 0.025 * k), 深木材);
    this.屋顶枢.add(檐梁框);

    // 外露椽头
    for (const sz of [-0.78, -0.26, 0.26, 0.78]) {
      const 椽条 = new THREE.Mesh(创建圆角方体几何(2.58 * k, 0.075 * k, 0.09 * k, 0.015 * k), 深木材);
      椽条.position.set(0, -0.02 * k, sz * k);
      this.屋顶枢.add(椽条);
    }

    const 左坡 = 创建斜坡瓦面(1.52 * k, 2.28 * k, 0.11 * k, 瓦材);
    左坡.position.set(-0.62 * k, 0.44 * k, 0);
    左坡.rotation.z = 0.56;
    左坡.castShadow = true;
    this.屋顶枢.add(左坡);

    const 右坡 = 创建斜坡瓦面(1.52 * k, 2.28 * k, 0.11 * k, 瓦材);
    右坡.position.set(0.62 * k, 0.44 * k, 0);
    右坡.rotation.z = -0.56;
    右坡.castShadow = true;
    this.屋顶枢.add(右坡);

    // 前后山墙三角木板 + 人字封檐木条 + 十字窗棂与小木百叶窗扇
    const 山墙形状 = new THREE.Shape();
    山墙形状.moveTo(-1.12 * k, 0);
    山墙形状.lineTo(1.12 * k, 0);
    山墙形状.lineTo(0, 0.74 * k);
    山墙形状.closePath();
    const 山墙几何 = new THREE.ExtrudeGeometry(山墙形状, { depth: 1.80 * k, bevelEnabled: false });
    山墙几何.center();
    const 山墙 = new THREE.Mesh(山墙几何, 木材);
    山墙.position.set(0, 0.40 * k, 0);
    this.屋顶枢.add(山墙);

    for (const fz of [-1.08, 1.08]) {
      for (const sx of [-1, 1]) {
        const 封檐 = new THREE.Mesh(创建圆角方体几何(1.48 * k, 0.09 * k, 0.09 * k, 0.015 * k), 深木材);
        封檐.position.set(sx * 0.62 * k, 0.47 * k, fz * k);
        封檐.rotation.z = sx > 0 ? -0.56 : 0.56;
        this.屋顶枢.add(封檐);
      }
    }

    const 阁楼窗框 = new THREE.Mesh(new THREE.TorusGeometry(0.19 * k, 0.032 * k, 8, 18), 深木材);
    阁楼窗框.position.set(0, 0.36 * k, 0.91 * k);
    this.屋顶枢.add(阁楼窗框);
    const 阁楼窗玻璃 = new THREE.Mesh(new THREE.CircleGeometry(0.175 * k, 16), 暖窗材);
    阁楼窗玻璃.position.set(0, 0.36 * k, 0.905 * k);
    this.屋顶枢.add(阁楼窗玻璃);
    const 阁窗横 = new THREE.Mesh(new THREE.BoxGeometry(0.35 * k, 0.025 * k, 0.03 * k), 深木材);
    阁窗横.position.set(0, 0.36 * k, 0.915 * k);
    const 阁窗竖 = new THREE.Mesh(new THREE.BoxGeometry(0.025 * k, 0.35 * k, 0.03 * k), 深木材);
    阁窗竖.position.set(0, 0.36 * k, 0.915 * k);
    this.屋顶枢.add(阁窗横, 阁窗竖);

    // 主屋脊与前后铜葫芦脊饰
    const 屋脊 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.16 * k, 2.38 * k, 0.03 * k), 深木材);
    屋脊.position.set(0, 0.85 * k, 0);
    this.屋顶枢.add(屋脊);

    const 顶葫芦 = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 12, 10), 铜材);
    顶葫芦.position.set(0, 1.00 * k, 1.08 * k);
    this.屋顶枢.add(顶葫芦);
    const 脊顶球 = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 12, 10), 金材);
    脊顶球.position.set(0, 0.99 * k, 0);
    this.屋顶枢.add(脊顶球);

    // 砌砖烟囱 + 烟帽沿 + 蒸汽烟球
    const 烟囱 = new THREE.Mesh(创建圆角方体几何(0.28 * k, 0.78 * k, 0.28 * k, 0.025 * k), 石材);
    烟囱.position.set(-0.78 * k, 0.68 * k, -0.56 * k);
    this.屋顶枢.add(烟囱);
    const 烟囱帽唇 = new THREE.Mesh(创建圆角方体几何(0.36 * k, 0.08 * k, 0.36 * k, 0.02 * k), 深石材);
    烟囱帽唇.position.set(-0.78 * k, 1.06 * k, -0.56 * k);
    this.屋顶枢.add(烟囱帽唇);

    const 烟材 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72, roughness: 0.9 });
    this.烟球A = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 10, 8), 烟材);
    this.烟球A.position.set(-0.78 * k, 1.18 * k, -0.56 * k);
    this.烟球B = new THREE.Mesh(new THREE.SphereGeometry(0.16 * k, 10, 8), 烟材);
    this.烟球B.position.set(-0.75 * k, 1.40 * k, -0.54 * k);
    this.标记非导出特效(this.烟球A);
    this.标记非导出特效(this.烟球B);
    this.屋顶枢.add(this.烟球A, this.烟球B);

    // 6. 右侧外挂双层药水架（顶盖 + 挂钩红蓝绿发光药水 + 小圆盾）+ 左侧橡木酒桶与大面包货箱
    const 货架柱 = new THREE.Mesh(创建圆角方体几何(0.48 * k, 1.02 * k, 0.38 * k, 0.025 * k), 深木材);
    货架柱.position.set(1.18 * k, 0.72 * k, 0.16 * k);
    this.屋身枢.add(货架柱);
    const 货架檐 = new THREE.Mesh(创建圆角方体几何(0.54 * k, 0.06 * k, 0.46 * k, 0.015 * k), 暖黄木);
    货架檐.position.set(1.18 * k, 1.56 * k, 0.16 * k);
    货架檐.rotation.z = -0.18;
    this.屋身枢.add(货架檐);
    for (const pz of [-0.02, 0.34]) {
      const 细柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * k, 0.025 * k, 0.38 * k, 8), 深木材);
      细柱.position.set(1.38 * k, 1.38 * k, pz * k);
      this.屋身枢.add(细柱);
    }

    const 药水色 = [0xef4444, 0x3b82f6, 0x22c55e];
    for (let i = 0; i < 3; i++) {
      const 瓶材 = new THREE.MeshStandardMaterial({
        color: 药水色[i],
        emissive: 药水色[i],
        emissiveIntensity: 0.65,
        roughness: 0.25,
      });
      const 瓶 = new THREE.Mesh(new THREE.SphereGeometry(0.08 * k, 12, 10), 瓶材);
      瓶.position.set((1.05 + i * 0.13) * k, 1.31 * k, 0.22 * k);
      this.货架药水组.push(瓶);
      this.屋身枢.add(瓶);

      const 瓶塞 = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * k, 0.02 * k, 0.045 * k, 8), 木材);
      瓶塞.position.set((1.05 + i * 0.13) * k, 1.40 * k, 0.22 * k);
      this.屋身枢.add(瓶塞);
    }

    const 侧小盾 = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * k, 0.18 * k, 0.04 * k, 12), 铜材);
    侧小盾.rotation.z = Math.PI / 2;
    侧小盾.position.set(1.44 * k, 0.72 * k, 0.16 * k);
    this.屋身枢.add(侧小盾);
    const 盾心 = new THREE.Mesh(new THREE.SphereGeometry(0.06 * k, 10, 8), 红棚材);
    盾心.position.set(1.46 * k, 0.72 * k, 0.16 * k);
    this.屋身枢.add(盾心);

    const 桶轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.22 * k, 0),
      new THREE.Vector2(0.28 * k, 0.25 * k),
      new THREE.Vector2(0.22 * k, 0.50 * k),
      new THREE.Vector2(0, 0.50 * k),
    ];
    const 木桶 = new THREE.Mesh(new THREE.LatheGeometry(桶轮廓, 16), 木材);
    木桶.position.set(-1.18 * k, 0.20 * k, 0.45 * k);
    this.屋身枢.add(木桶);
    for (const hy of [0.31, 0.58]) {
      const 铁箍 = new THREE.Mesh(new THREE.TorusGeometry(0.25 * k, 0.02 * k, 8, 18), 铁材);
      铁箍.rotation.x = Math.PI / 2;
      铁箍.position.set(-1.18 * k, hy * k, 0.45 * k);
      this.屋身枢.add(铁箍);
    }
    const 酒龙头 = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * k, 0.02 * k, 0.10 * k, 8), 铜材);
    酒龙头.rotation.z = Math.PI / 2;
    酒龙头.position.set(-1.44 * k, 0.34 * k, 0.45 * k);
    this.屋身枢.add(酒龙头);
    const 大奶酪 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.14 * k, 0.09 * k, 12), 花黄材);
    大奶酪.position.set(-1.18 * k, 0.74 * k, 0.45 * k);
    this.屋身枢.add(大奶酪);

    const 货箱 = new THREE.Mesh(创建圆角方体几何(0.42 * k, 0.34 * k, 0.40 * k, 0.02 * k), 木材);
    货箱.position.set(-1.18 * k, 0.37 * k, -0.35 * k);
    货箱.rotation.y = 0.22;
    this.屋身枢.add(货箱);
    const 箱箍 = new THREE.Mesh(创建圆角方体几何(0.44 * k, 0.06 * k, 0.42 * k, 0.01 * k), 铁材);
    箱箍.position.set(-1.18 * k, 0.48 * k, -0.35 * k);
    箱箍.rotation.y = 0.22;
    this.屋身枢.add(箱箍);
    const 盘绳 = new THREE.Mesh(new THREE.TorusGeometry(0.12 * k, 0.032 * k, 8, 14), 暖黄木);
    盘绳.rotation.x = Math.PI / 2;
    盘绳.position.set(-1.18 * k, 0.56 * k, -0.35 * k);
    this.屋身枢.add(盘绳);

    // 7. 悬挂“小卖部”招牌 + 双侧摇晃暖光灯笼
    const 招牌架 = new THREE.Mesh(创建圆角方体几何(0.95 * k, 0.07 * k, 0.07 * k, 0.015 * k), 铁材);
    招牌架.position.set(1.08 * k, 1.86 * k, 0.96 * k);
    this.屋身枢.add(招牌架);

    this.招牌枢.position.set(1.22 * k, 1.82 * k, 0.96 * k);
    this.招牌枢.rotation.y = -0.25;
    const 招牌纹 = 获取招牌纹理('小卖部', '#92400e', '#fbbf24', '#fef3c7');
    const 牌面材 = 招牌纹
      ? new THREE.MeshStandardMaterial({ map: 招牌纹, roughness: 0.65 })
      : 粗糙着色(0x92400e);
    const 招牌板 = new THREE.Mesh(创建圆角方体几何(0.84 * k, 0.42 * k, 0.07 * k, 0.02 * k), 牌面材);
    招牌板.position.y = -0.26 * k;
    this.招牌枢.add(招牌板);

    for (const sx of [-1, 1]) {
      const 灯枢 = sx < 0 ? this.左灯枢 : this.右灯枢;
      灯枢.position.set(sx * 0.96 * k, 1.56 * k, 1.16 * k);
      const 绳 = new THREE.Mesh(new THREE.CylinderGeometry(0.013 * k, 0.013 * k, 0.14 * k, 6), 铁材);
      绳.position.y = -0.07 * k;
      灯枢.add(绳);
      const 灯笼体 = new THREE.Mesh(
        new THREE.SphereGeometry(0.13 * k, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xf97316, emissiveIntensity: 1.35, roughness: 0.3 })
      );
      灯笼体.scale.set(0.95, 1.18, 0.95);
      灯笼体.position.y = -0.22 * k;
      灯枢.add(灯笼体);
      const 上盖 = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * k, 0.085 * k, 0.035 * k, 10), 金材);
      上盖.position.y = -0.12 * k;
      灯枢.add(上盖);
      const 下穗 = new THREE.Mesh(new THREE.ConeGeometry(0.032 * k, 0.09 * k, 8), 金材);
      下穗.position.y = -0.39 * k;
      灯枢.add(下穗);
    }

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.50 * k, -1.35 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) this.步相 += dt * 7.5 * 活;
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.85) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻相 = 是攻 ? (t % 0.72) / 0.72 : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    let 身Y = (是走 ? Math.abs(步) * 0.14 : 0) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? Math.sin(this.步相) * 0.05 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.14 + (是走 ? Math.cos(this.步相) * 0.06 : 0);
    let 缩X = 1;
    let 缩Y = 1 + (是走 ? Math.sin(this.步相 * 2) * 0.04 : Math.sin(t * 2.2) * 0.012);
    let 缩Z = 1;

    const 烟相A = (t * 0.55) % 1;
    const 烟相B = (t * 0.55 + 0.5) % 1;
    this.烟球A.position.set((-0.78 + Math.sin(t * 2) * 0.07) * k, (1.16 + 烟相A * 0.48) * k, -0.56 * k);
    this.烟球A.scale.setScalar(0.6 + 烟相A * 0.9);
    this.烟球B.position.set((-0.75 + Math.cos(t * 1.8) * 0.08) * k, (1.16 + 烟相B * 0.54) * k, -0.54 * k);
    this.烟球B.scale.setScalar(0.6 + 烟相B * 0.9);

    for (let i = 0; i < this.货架药水组.length; i++) {
      this.货架药水组[i].position.y = (1.31 + Math.sin(t * 3.2 + i * 1.5) * 0.025) * k;
    }
    for (let i = 0; i < this.风铃组.length; i++) {
      this.风铃组[i].rotation.z = Math.sin(t * 4.2 + i * 1.7) * 0.18 + 惯.离心甩 * 0.18;
    }

    this.招牌枢.rotation.z = Math.sin(t * 2.4) * 0.08 + 惯.离心甩 * 0.12;
    this.左灯枢.rotation.z = Math.sin(t * 3.1) * 0.14 + 惯.离心甩 * 0.14;
    this.右灯枢.rotation.z = Math.cos(t * 2.9) * 0.14 + 惯.离心甩 * 0.14;
    this.屋顶枢.rotation.set(0, 0, 0);
    this.屋顶枢.position.y = 1.82 * k;

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (是舞) {
      const 弹 = Math.abs(Math.sin(t * 5.6));
      身Y += 弹 * 0.22 * k;
      身旋Z += Math.sin(t * 5.6) * 0.10;
      缩Y = 0.92 + 弹 * 0.16;
      缩X = 1.04 - 弹 * 0.06;
      缩Z = 缩X;
      this.屋顶枢.position.y = (1.82 + 弹 * 0.12) * k;
    } else if (是亡) {
      身旋X = 0.08 * 亡态.蓄 - 0.72 * 亡态.终倒;
      身旋Z = 0.26 * 亡态.终倒;
      身Y = -0.18 * 亡态.终倒 * k;
      缩Y = 1 - 0.35 * 亡态.终倒;
      this.屋顶枢.rotation.z = -0.22 * 亡态.终倒;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.75 ? Math.sin(((复相 - 0.45) / 0.30) * Math.PI) : 0;
      身Y = 2.2 * 落 * k;
      缩Y = 1 - 0.22 * 压;
      缩X = 1 + 0.16 * 压;
      缩Z = 1 + 0.16 * 压;
    } else if (是特攻) {
      const 跃 = Math.sin(特相 * Math.PI);
      身Y += 0.42 * 跃 * k;
      this.屋顶枢.position.y = (1.82 + 0.22 * 跃) * k;
      this.招牌枢.rotation.z = Math.sin(t * 16) * 0.35;
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      身Z += 0.26 * 击 * k;
      身旋X = 0.18 * 击;
      this.招牌枢.rotation.z = 0.38 * 击;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 7.5) * 0.18;
      this.屋顶枢.rotation.z = Math.cos(t * 7.5) * 0.15;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.22 * 重创.包络;
      缩X *= 1 + 0.12 * 重创.扁压;
      缩Y *= 1 - 0.16 * 重创.扁压;
      缩Z *= 1 + 0.12 * 重创.扁压;
    }

    this.根枢.position.set(0, 身Y, 身Z);
    this.根枢.rotation.set(身旋X, 0, 身旋Z);
    this.根枢.scale.set(缩X, 缩Y, 缩Z);
  }
}

// ============================================================
// 4. 英雄联盟风格独立建筑：图书馆
// ============================================================
export class 图书馆模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 阁体枢 = new THREE.Group();
  private 天文环外 = new THREE.Mesh();
  private 天文环内 = new THREE.Mesh();
  private 魔晶核 = new THREE.Mesh();
  private 悬浮魔典枢 = new THREE.Group();
  private 飞页枢 = new THREE.Group();
  private 招牌枢 = new THREE.Group();
  private 左灯枢 = new THREE.Group();
  private 右灯枢 = new THREE.Group();
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_library_shop', '图书馆', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 3.88 * (Number(this.参数.体格大小) || 1.0);
  }

  获取台面挂点(): THREE.Group {
    return this.阁体枢;
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.阁体枢 = new THREE.Group();
    this.悬浮魔典枢 = new THREE.Group();
    this.飞页枢 = new THREE.Group();
    this.招牌枢 = new THREE.Group();
    this.左灯枢 = new THREE.Group();
    this.右灯枢 = new THREE.Group();

    this.模型组.add(this.根枢);
    this.根枢.add(this.阁体枢);
    this.阁体枢.add(this.悬浮魔典枢, this.飞页枢, this.招牌枢, this.左灯枢, this.右灯枢);

    const 砖纹 = 获取砖石纹理();
    const 黑石材 = 砖纹
      ? new THREE.MeshStandardMaterial({ map: 砖纹, color: 0x94a3b8, roughness: 0.85 })
      : 粗糙着色(0x475569);
    const 暗石材 = 粗糙着色(0x334155);
    const 红砖材 = 粗糙着色(0x6b2137);
    const 深橡木 = 粗糙着色(0x451a03);
    const 蓝瓦纹 = 获取瓦片纹理('#1e3a8a', '#0f172a', true);
    const 蓝瓦材 = 蓝瓦纹
      ? new THREE.MeshStandardMaterial({ map: 蓝瓦纹, roughness: 0.60, metalness: 0.15 })
      : 粗糙着色(0x1e3a8a);
    const 黄铜材 = 金属着色(0xd97706);
    const 金边材 = 金属着色(0xfacc15);
    const 羊皮纸材 = 粗糙着色(0xfef3c7);
    const 暖窗材 = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.2, roughness: 0.25 });
    const 魔晶材 = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.6, roughness: 0.18 });

    // 1. 双层石阶圆形底座 + 镶嵌地面星盘 + 铜护栏台阶 (y = 0)
    const 底层基座 = new THREE.Mesh(new THREE.CylinderGeometry(1.56 * k, 1.70 * k, 0.16 * k, 12), 黑石材);
    底层基座.position.y = 0.08 * k;
    底层基座.receiveShadow = true;
    this.阁体枢.add(底层基座);

    const 上层基座 = new THREE.Mesh(new THREE.CylinderGeometry(1.32 * k, 1.42 * k, 0.14 * k, 12), 黑石材);
    上层基座.position.y = 0.23 * k;
    上层基座.receiveShadow = true;
    this.阁体枢.add(上层基座);

    const 星盘纹 = 获取星盘地面纹理();
    const 星盘材 = 星盘纹
      ? new THREE.MeshStandardMaterial({ map: 星盘纹, roughness: 0.55, metalness: 0.25 })
      : 暗石材;
    const 星盘地砖 = new THREE.Mesh(new THREE.CylinderGeometry(1.18 * k, 1.18 * k, 0.016 * k, 24), 星盘材);
    星盘地砖.position.y = 0.304 * k;
    this.阁体枢.add(星盘地砖);

    const 底座铜环 = new THREE.Mesh(new THREE.TorusGeometry(1.36 * k, 0.022 * k, 8, 28), 金边材);
    底座铜环.rotation.x = Math.PI / 2;
    底座铜环.position.y = 0.31 * k;
    this.阁体枢.add(底座铜环);

    const 台阶1 = new THREE.Mesh(创建圆角方体几何(1.14 * k, 0.12 * k, 0.46 * k, 0.02 * k), 黑石材);
    台阶1.position.set(0, 0.06 * k, 1.54 * k);
    this.阁体枢.add(台阶1);
    const 台阶2 = new THREE.Mesh(创建圆角方体几何(0.94 * k, 0.12 * k, 0.32 * k, 0.02 * k), 黑石材);
    台阶2.position.set(0, 0.18 * k, 1.38 * k);
    this.阁体枢.add(台阶2);

    // 前阶黄铜栏柱与扶手
    for (const sx of [-1, 1]) {
      const 栏前 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.044 * k, 0.36 * k, 8), 黄铜材);
      栏前.position.set(sx * 0.54 * k, 0.30 * k, 1.62 * k);
      const 栏后 = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * k, 0.044 * k, 0.36 * k, 8), 黄铜材);
      栏后.position.set(sx * 0.54 * k, 0.46 * k, 1.24 * k);
      const 扶手 = new THREE.Mesh(创建圆角方体几何(0.05 * k, 0.045 * k, 0.44 * k, 0.01 * k), 金边材);
      扶手.position.set(sx * 0.54 * k, 0.56 * k, 1.43 * k);
      扶手.rotation.x = -0.38;
      this.阁体枢.add(栏前, 栏后, 扶手);
    }

    // 2. 五根雕饰石柱 + 外阶梯石扶壁 + 哥特尖拱彩窗（带石窗框与玫瑰花格窗棂）
    const 柱角 = [Math.PI * 0.26, Math.PI * 0.68, Math.PI, Math.PI * 1.32, Math.PI * 1.74];
    for (const ang of 柱角) {
      const px = Math.sin(ang) * 1.12 * k;
      const pz = Math.cos(ang) * 1.06 * k;
      const 柱脚 = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.17 * k, 0.14 * k, 8), 暗石材);
      柱脚.position.set(px, 0.37 * k, pz);
      this.阁体枢.add(柱脚);

      const 柱身 = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.13 * k, 1.68 * k, 8), 黑石材);
      柱身.position.set(px, 1.14 * k, pz);
      柱身.castShadow = true;
      this.阁体枢.add(柱身);

      const 柱腰箍 = new THREE.Mesh(new THREE.TorusGeometry(0.125 * k, 0.018 * k, 8, 12), 金边材);
      柱腰箍.rotation.x = Math.PI / 2;
      柱腰箍.position.set(px, 1.18 * k, pz);
      this.阁体枢.add(柱腰箍);

      const 柱帽 = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * k, 0.12 * k, 0.10 * k, 8), 金边材);
      柱帽.position.set(px, 1.98 * k, pz);
      this.阁体枢.add(柱帽);
    }

    const 后主墙 = new THREE.Mesh(
      new THREE.CylinderGeometry(1.10 * k, 1.12 * k, 1.66 * k, 16, 1, false, Math.PI * 0.42, Math.PI * 1.16),
      红砖材
    );
    后主墙.position.y = 1.13 * k;
    后主墙.castShadow = true;
    this.阁体枢.add(后主墙);

    // 墙体外部阶梯石扶壁
    for (const ang of [Math.PI * 0.50, Math.PI * 0.84, Math.PI * 1.16, Math.PI * 1.50]) {
      const bx = Math.sin(ang) * 1.24 * k;
      const bz = Math.cos(ang) * 1.24 * k;
      const 扶壁 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 1.26 * k, 0.24 * k, 0.02 * k), 暗石材);
      扶壁.position.set(bx, 0.90 * k, bz);
      扶壁.rotation.y = ang;
      this.阁体枢.add(扶壁);
    }

    for (const ang of [Math.PI * 0.65, Math.PI, Math.PI * 1.35]) {
      const wx = Math.sin(ang) * 1.12 * k;
      const wz = Math.cos(ang) * 1.12 * k;
      const 窗框 = new THREE.Group();
      窗框.position.set(wx, 1.18 * k, wz);
      窗框.rotation.y = ang;

      const 石框 = new THREE.Mesh(创建圆角方体几何(0.34 * k, 0.68 * k, 0.06 * k, 0.02 * k), 暗石材);
      窗框.add(石框);
      const 玻璃 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.56 * k, 0.07 * k, 0.015 * k), 暖窗材);
      窗框.add(玻璃);
      const 尖拱 = new THREE.Mesh(new THREE.ConeGeometry(0.16 * k, 0.22 * k, 4), 暖窗材);
      尖拱.rotation.y = Math.PI / 4;
      尖拱.position.y = 0.37 * k;
      窗框.add(尖拱);
      const 竖窗棂 = new THREE.Mesh(new THREE.BoxGeometry(0.024 * k, 0.56 * k, 0.08 * k), 深橡木);
      const 横窗棂 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.024 * k, 0.08 * k), 深橡木);
      横窗棂.position.y = 0.06 * k;
      const 玫瑰窗环 = new THREE.Mesh(new THREE.TorusGeometry(0.072 * k, 0.014 * k, 6, 12), 金边材);
      玫瑰窗环.position.set(0, 0.22 * k, 0.03 * k);
      窗框.add(竖窗棂, 横窗棂, 玫瑰窗环);
      this.阁体枢.add(窗框);
    }

    // 3. 左右两侧塞满金边古籍与羊皮卷轴的橡木大书架
    const 书色 = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706, 0x9333ea, 0x0f766e];
    for (const sx of [-1, 1]) {
      const 书架组 = new THREE.Group();
      书架组.position.set(sx * 0.80 * k, 0.30 * k, 0.28 * k);
      书架组.rotation.y = sx * -0.56;

      const 背板 = new THREE.Mesh(创建圆角方体几何(0.68 * k, 1.38 * k, 0.24 * k, 0.02 * k), 深橡木);
      背板.position.y = 0.69 * k;
      书架组.add(背板);

      const 顶冠 = new THREE.Mesh(创建圆角方体几何(0.76 * k, 0.10 * k, 0.30 * k, 0.02 * k), 黄铜材);
      顶冠.position.y = 1.40 * k;
      书架组.add(顶冠);

      for (let row = 0; row < 3; row++) {
        const 层板 = new THREE.Mesh(new THREE.BoxGeometry(0.64 * k, 0.036 * k, 0.26 * k), 黄铜材);
        层板.position.set(0, (0.25 + row * 0.38) * k, 0.03 * k);
        书架组.add(层板);

        if (row === 2 && sx > 0) {
          // 顶格放置卷轴筒
          for (let r = 0; r < 3; r++) {
            const 卷轴 = new THREE.Mesh(new THREE.CylinderGeometry(0.034 * k, 0.034 * k, 0.20 * k, 10), 羊皮纸材);
            卷轴.rotation.x = Math.PI / 2;
            卷轴.position.set((-0.16 + r * 0.11) * k, 1.07 * k, 0.04 * k);
            书架组.add(卷轴);
          }
          const 铜地球仪 = new THREE.Mesh(new THREE.SphereGeometry(0.08 * k, 10, 8), 金边材);
          铜地球仪.position.set(0.20 * k, 1.12 * k, 0.04 * k);
          书架组.add(铜地球仪);
        } else {
          for (let b = 0; b < 5; b++) {
            const 书高 = (0.22 + ((b + row) % 3) * 0.035) * k;
            const 书 = new THREE.Mesh(
              new THREE.BoxGeometry(0.082 * k, 书高, 0.18 * k),
              粗糙着色(书色[(b + row * 2) % 书色.length])
            );
            书.position.set((-0.20 + b * 0.10) * k, (0.28 + row * 0.38) * k + 书高 * 0.5, 0.04 * k);
            if (b === 4 && row === 1) 书.rotation.z = 0.22;
            书架组.add(书);

            const 金书脊线 = new THREE.Mesh(new THREE.BoxGeometry(0.084 * k, 0.022 * k, 0.184 * k), 金边材);
            金书脊线.position.copy(书.position);
            金书脊线.position.y += 书高 * 0.28;
            if (b === 4 && row === 1) 金书脊线.rotation.z = 0.22;
            书架组.add(金书脊线);
          }
        }
      }
      this.阁体枢.add(书架组);
    }

    // 4. 正前方雕纹讲台 + 悬浮发光大魔法书 + 3张环绕飞页符
    const 讲台基 = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * k, 0.38 * k, 0.08 * k, 8), 暗石材);
    讲台基.position.set(0, 0.34 * k, 0.78 * k);
    this.阁体枢.add(讲台基);
    const 讲台底座 = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * k, 0.28 * k, 0.64 * k, 8), 深橡木);
    讲台底座.position.set(0, 0.68 * k, 0.78 * k);
    this.阁体枢.add(讲台底座);
    const 讲台托 = new THREE.Mesh(创建圆角方体几何(0.56 * k, 0.07 * k, 0.42 * k, 0.02 * k), 黄铜材);
    讲台托.position.set(0, 1.02 * k, 0.80 * k);
    讲台托.rotation.x = 0.32;
    this.阁体枢.add(讲台托);

    this.悬浮魔典枢.position.set(0, 1.20 * k, 0.82 * k);
    this.悬浮魔典枢.rotation.x = 0.38;
    const 书壳 = new THREE.Mesh(创建圆角方体几何(0.50 * k, 0.04 * k, 0.36 * k, 0.014 * k), 红砖材);
    this.悬浮魔典枢.add(书壳);
    const 页纹 = 获取法书页纹理();
    const 页材 = 页纹
      ? new THREE.MeshStandardMaterial({ map: 页纹, emissive: 0x38bdf8, emissiveIntensity: 0.48, roughness: 0.55 })
      : 羊皮纸材;
    const 书页 = new THREE.Mesh(创建圆角方体几何(0.44 * k, 0.048 * k, 0.30 * k, 0.01 * k), 页材);
    书页.position.y = 0.018 * k;
    this.悬浮魔典枢.add(书页);
    const 书签带 = new THREE.Mesh(创建圆角方体几何(0.035 * k, 0.015 * k, 0.26 * k, 0.005 * k), 金边材);
    书签带.position.set(0.04 * k, 0.01 * k, 0.14 * k);
    this.悬浮魔典枢.add(书签带);

    // 围绕魔典飘浮的3枚微型符文纸页
    this.飞页枢.position.set(0, 1.28 * k, 0.82 * k);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const 飞页 = new THREE.Mesh(创建圆角方体几何(0.11 * k, 0.012 * k, 0.14 * k, 0.004 * k), 羊皮纸材);
      飞页.position.set(Math.cos(a) * 0.36 * k, (i - 1) * 0.06 * k, Math.sin(a) * 0.36 * k);
      飞页.rotation.set(0.25, -a, 0.18);
      this.飞页枢.add(飞页);
    }

    // 5. 双层靛蓝尖顶穹屋（含8道金铜屋脊肋 + 小阁楼窗）+ 八角灯阁窗格 + 旋转黄铜浑天仪魔晶
    const 主檐盘 = new THREE.Mesh(new THREE.CylinderGeometry(1.40 * k, 1.48 * k, 0.12 * k, 12), 金边材);
    主檐盘.position.y = 2.04 * k;
    this.阁体枢.add(主檐盘);

    const 一层穹顶 = new THREE.Mesh(new THREE.ConeGeometry(1.42 * k, 0.72 * k, 8), 蓝瓦材);
    一层穹顶.position.y = 2.44 * k;
    一层穹顶.rotation.y = Math.PI / 8;
    一层穹顶.castShadow = true;
    this.阁体枢.add(一层穹顶);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const 脊框 = new THREE.Group();
      脊框.position.y = 2.44 * k;
      脊框.rotation.y = a;
      const 肋 = new THREE.Mesh(创建圆角方体几何(0.055 * k, 0.065 * k, 1.56 * k, 0.015 * k), 金边材);
      肋.position.set(0, 0, 0.72 * k);
      肋.rotation.x = 0.45;
      脊框.add(肋);
      this.阁体枢.add(脊框);
    }

    const 天窗阁 = new THREE.Mesh(new THREE.CylinderGeometry(0.48 * k, 0.54 * k, 0.38 * k, 8), 暖窗材);
    天窗阁.position.y = 2.80 * k;
    this.阁体枢.add(天窗阁);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const 阁柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * k, 0.036 * k, 0.40 * k, 6), 暗石材);
      阁柱.position.set(Math.sin(a) * 0.52 * k, 2.80 * k, Math.cos(a) * 0.52 * k);
      this.阁体枢.add(阁柱);
    }

    const 二层尖顶 = new THREE.Mesh(new THREE.ConeGeometry(0.64 * k, 0.54 * k, 8), 蓝瓦材);
    二层尖顶.position.y = 3.17 * k;
    this.阁体枢.add(二层尖顶);

    const 尖顶座 = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * k, 0.12 * k, 0.16 * k, 8), 金边材);
    尖顶座.position.y = 3.44 * k;
    this.阁体枢.add(尖顶座);

    this.魔晶核 = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * k, 0), 魔晶材);
    this.魔晶核.position.y = 3.54 * k;
    this.阁体枢.add(this.魔晶核);

    this.天文环外 = new THREE.Mesh(new THREE.TorusGeometry(0.28 * k, 0.022 * k, 8, 24), 金边材);
    this.天文环外.position.y = 3.54 * k;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星珠 = new THREE.Mesh(new THREE.SphereGeometry(0.035 * k, 8, 6), 魔晶材);
      星珠.position.set(Math.cos(a) * 0.28 * k, Math.sin(a) * 0.28 * k, 0);
      this.天文环外.add(星珠);
    }
    this.阁体枢.add(this.天文环外);

    this.天文环内 = new THREE.Mesh(new THREE.TorusGeometry(0.21 * k, 0.016 * k, 8, 20), 黄铜材);
    this.天文环内.position.y = 3.54 * k;
    this.阁体枢.add(this.天文环内);

    // 6. 悬挂“图书馆”招牌 + 双侧奥术石灯柱与吊灯
    const 招牌架 = new THREE.Mesh(创建圆角方体几何(0.84 * k, 0.07 * k, 0.07 * k, 0.015 * k), 金边材);
    招牌架.position.set(1.10 * k, 1.88 * k, 0.96 * k);
    this.阁体枢.add(招牌架);

    this.招牌枢.position.set(1.20 * k, 1.84 * k, 0.96 * k);
    this.招牌枢.rotation.y = -0.25;
    const 招牌纹 = 获取招牌纹理('图书馆', '#1e293b', '#fbbf24', '#fef3c7');
    const 牌面材 = 招牌纹
      ? new THREE.MeshStandardMaterial({ map: 招牌纹, roughness: 0.62 })
      : 粗糙着色(0x1e293b);
    const 招牌板 = new THREE.Mesh(创建圆角方体几何(0.84 * k, 0.42 * k, 0.07 * k, 0.02 * k), 牌面材);
    招牌板.position.y = -0.26 * k;
    this.招牌枢.add(招牌板);

    for (const sx of [-1, 1]) {
      const 石灯座 = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * k, 0.19 * k, 0.64 * k, 8), 黑石材);
      石灯座.position.set(sx * 1.24 * k, 0.32 * k, 1.00 * k);
      this.阁体枢.add(石灯座);

      const 灯盘座 = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * k, 0.12 * k, 0.06 * k, 8), 金边材);
      灯盘座.position.set(sx * 1.24 * k, 0.65 * k, 1.00 * k);
      this.阁体枢.add(灯盘座);

      const 火晶 = new THREE.Mesh(new THREE.OctahedronGeometry(0.12 * k, 0), 魔晶材);
      火晶.position.set(sx * 1.24 * k, 0.80 * k, 1.00 * k);
      this.阁体枢.add(火晶);

      const 灯枢 = sx < 0 ? this.左灯枢 : this.右灯枢;
      灯枢.position.set(sx * 0.90 * k, 1.94 * k, 1.14 * k);
      const 链 = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * k, 0.012 * k, 0.14 * k, 6), 金边材);
      链.position.y = -0.07 * k;
      灯枢.add(链);
      const 吊灯帽 = new THREE.Mesh(new THREE.ConeGeometry(0.12 * k, 0.08 * k, 6), 金边材);
      吊灯帽.position.y = -0.14 * k;
      灯枢.add(吊灯帽);
      const 吊灯 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * k, 0.075 * k, 0.18 * k, 6), 暖窗材);
      吊灯.position.y = -0.24 * k;
      灯枢.add(吊灯);
    }

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.55 * k, -1.42 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 && !是吟唱 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) this.步相 += dt * 7.2 * 活;
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.85) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻相 = 是攻 ? (t % 0.72) / 0.72 : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    const 仪速 = 是吟唱 || 是特攻 ? 4.5 : 1.1;
    this.天文环外.rotation.set(t * 0.8 * 仪速, t * 1.1 * 仪速, 0.35);
    this.天文环内.rotation.set(-t * 1.2 * 仪速, t * 0.7 * 仪速, -0.45);
    this.魔晶核.rotation.y = t * 2.0 * 仪速;
    this.魔晶核.position.y = (3.54 + Math.sin(t * 2.8) * 0.05) * k;
    this.悬浮魔典枢.position.y = (1.20 + Math.sin(t * 2.6) * 0.045) * k;
    this.悬浮魔典枢.rotation.z = Math.sin(t * 1.8) * 0.06;
    this.飞页枢.rotation.y = t * 1.45 * 仪速;
    this.飞页枢.position.y = (1.28 + Math.sin(t * 2.6) * 0.05) * k;

    this.招牌枢.rotation.z = Math.sin(t * 2.2) * 0.07 + 惯.离心甩 * 0.12;
    this.左灯枢.rotation.z = Math.sin(t * 2.9) * 0.12 + 惯.离心甩 * 0.14;
    this.右灯枢.rotation.z = Math.cos(t * 2.7) * 0.12 + 惯.离心甩 * 0.14;

    let 身Y = (是走 ? Math.abs(步) * 0.13 : 0) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? Math.sin(this.步相) * 0.05 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.14 + (是走 ? Math.cos(this.步相) * 0.06 : 0);
    let 缩X = 1;
    let 缩Y = 1 + (是走 ? Math.sin(this.步相 * 2) * 0.04 : Math.sin(t * 2.0) * 0.01);
    let 缩Z = 1;

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (是舞) {
      const 弹 = Math.abs(Math.sin(t * 5.2));
      身Y += 弹 * 0.22 * k;
      身旋Z += Math.sin(t * 5.2) * 0.10;
      缩Y = 0.94 + 弹 * 0.14;
    } else if (是吟唱) {
      this.悬浮魔典枢.position.y = (1.42 + Math.sin(t * 6) * 0.08) * k;
    } else if (是亡) {
      身旋X = 0.08 * 亡态.蓄 - 0.72 * 亡态.终倒;
      身旋Z = 0.26 * 亡态.终倒;
      身Y = -0.18 * 亡态.终倒 * k;
      缩Y = 1 - 0.35 * 亡态.终倒;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.75 ? Math.sin(((复相 - 0.45) / 0.30) * Math.PI) : 0;
      身Y = 2.2 * 落 * k;
      缩Y = 1 - 0.22 * 压;
      缩X = 1 + 0.16 * 压;
      缩Z = 1 + 0.16 * 压;
    } else if (是特攻) {
      const 跃 = Math.sin(特相 * Math.PI);
      身Y += 0.38 * 跃 * k;
      this.悬浮魔典枢.position.y = (1.55 + 0.20 * 跃) * k;
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      身Z += 0.24 * 击 * k;
      身旋X = 0.15 * 击;
      this.招牌枢.rotation.z = 0.32 * 击;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 7.0) * 0.16;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.20 * 重创.包络;
      缩X *= 1 + 0.12 * 重创.扁压;
      缩Y *= 1 - 0.15 * 重创.扁压;
      缩Z *= 1 + 0.12 * 重创.扁压;
    }

    this.根枢.position.set(0, 身Y, 身Z);
    this.根枢.rotation.set(身旋X, 0, 身旋Z);
    this.根枢.scale.set(缩X, 缩Y, 缩Z);
  }
}
