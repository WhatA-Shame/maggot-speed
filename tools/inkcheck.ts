/**
 * 真手绘图体检：原图 → 掩码 → 识别 → 骨架 → 部件
 * ---------------------------------------------------------------
 * `rigcheck.ts` 跑的是**自己画的**合成用例 —— 那是自己出题自己答。
 * 这个工具跑**真人手绘的图**，用来验识别和骨架到底行不行。
 *
 * 用法：
 *   npm run check:ink                 跑 _doodles/ 下所有图
 *   npm run check:ink -- 01 人形      只跑文件名匹配的
 *   npm run check:ink -- --特征        打印 top3 的逐项得分
 *   npm run check:ink -- --掩码        额外把转出来的掩码打成字符画
 *
 * 只支持 PNG。JPG 请先另存为 PNG（画图、截图工具都能存）——
 * 这里没有图片解码依赖，PNG 是靠 Node 内置 zlib 手解的
 *（PNG = zlib(deflate) + 每行一个 filter 字节，结构比 JPG 简单得多）。
 *
 * 文件名里带类别名（人形 / 马形 / 摩托形 …）就自动核对识别结果。
 */
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { join } from 'node:path';
import { 识别形态, 形态家族, 取形态名 } from '../src/core/doodleClassifier.ts';
import { 拟合骨架, 取描边掩码 } from '../src/core/fitRig.ts';
import { 分割部件, type 部件 } from '../src/core/partAssembler.ts';
import { 填大洞, 取盒 } from '../src/core/maskOps.ts';

const S = 256; // 分析分辨率，和画板一致
const 图目录 = '_doodles';

/* =========================================================
   1. PNG 解码（8 位、非隔行：灰度 / RGB / 调色板 / 带 alpha）
   ========================================================= */

type 位图 = {
  w: number;
  h: number;
  灰: Uint8Array;
  rgb: Uint8Array;
  /** alpha 通道（0~255）。透明底的图靠它出掩码，和 app 里完全同一套口径 */
  透: Uint8Array;
};

function 解PNG(路径: string): 位图 {
  const buf = readFileSync(路径);
  const 签名 = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== 签名[i]) throw new Error('不是 PNG 文件');

  let p = 8;
  let w = 0;
  let h = 0;
  let 位深 = 8;
  let 色型 = 6;
  let 隔行 = 0;
  const 数据块: Buffer[] = [];
  let 调色板: Buffer | null = null;
  let 透明表: Buffer | null = null;

  while (p + 8 <= buf.length) {
    const 长 = buf.readUInt32BE(p);
    p += 4;
    const 类型 = buf.toString('ascii', p, p + 4);
    p += 4;
    const 数据 = buf.subarray(p, p + 长);
    p += 长 + 4; // 跳过 CRC
    if (类型 === 'IHDR') {
      w = 数据.readUInt32BE(0);
      h = 数据.readUInt32BE(4);
      位深 = 数据[8];
      色型 = 数据[9];
      隔行 = 数据[12];
    } else if (类型 === 'PLTE') 调色板 = Buffer.from(数据);
    else if (类型 === 'tRNS') 透明表 = Buffer.from(数据);
    else if (类型 === 'IDAT') 数据块.push(Buffer.from(数据));
    else if (类型 === 'IEND') break;
  }

  if (隔行) throw new Error('不支持隔行 PNG，导出时关掉 interlace');
  if (位深 !== 8) throw new Error(`不支持 ${位深} 位色深，导出 8 位 PNG`);
  if (!数据块.length) throw new Error('PNG 里没有图像数据');

  const 通道 = 色型 === 0 ? 1 : 色型 === 2 ? 3 : 色型 === 3 ? 1 : 色型 === 4 ? 2 : 4;
  const 原 = inflateSync(Buffer.concat(数据块));
  const 行字节 = w * 通道;
  const 像素 = Buffer.alloc(w * h * 通道);
  let 上一行 = Buffer.alloc(行字节);

  for (let y = 0; y < h; y++) {
    const 起 = y * (行字节 + 1);
    if (起 + 1 + 行字节 > 原.length) throw new Error('PNG 数据被截断');
    const f = 原[起];
    const 行 = Buffer.from(原.subarray(起 + 1, 起 + 1 + 行字节));
    for (let i = 0; i < 行字节; i++) {
      const a = i >= 通道 ? 行[i - 通道] : 0;
      const b = 上一行[i];
      const c = i >= 通道 ? 上一行[i - 通道] : 0;
      let v = 行[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      行[i] = v & 255;
    }
    行.copy(像素, y * 行字节);
    上一行 = 行;
  }

  // 灰度化。透明像素按"纸"处理（合成到白），否则截图里的透明边会变黑。
  const 灰 = new Uint8Array(w * h);
  const rgb = new Uint8Array(w * h * 3);
  const 透 = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 255;
    if (色型 === 0 || 色型 === 4) {
      r = g = b = 像素[i * 通道];
      if (通道 === 2) a = 像素[i * 通道 + 1];
    } else if (色型 === 3) {
      const k = 像素[i];
      r = 调色板?.[k * 3] ?? 0;
      g = 调色板?.[k * 3 + 1] ?? 0;
      b = 调色板?.[k * 3 + 2] ?? 0;
      if (透明表 && k < 透明表.length) a = 透明表[k];
    } else {
      r = 像素[i * 通道];
      g = 像素[i * 通道 + 1];
      b = 像素[i * 通道 + 2];
      if (通道 === 4) a = 像素[i * 通道 + 3];
    }
    const 透度 = a / 255;
    透[i] = a;
    // 透明像素合成到白：和浏览器里画在棋盘格上的观感一致
    rgb[i * 3] = Math.round(r * 透度 + 255 * (1 - 透度));
    rgb[i * 3 + 1] = Math.round(g * 透度 + 255 * (1 - 透度));
    rgb[i * 3 + 2] = Math.round(b * 透度 + 255 * (1 - 透度));
    灰[i] = Math.round(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]);
  }
  return { w, h, 灰, rgb, 透 };
}

/* =========================================================
   1b. PNG 编码 + 画布 —— 用来输出"骨架叠加图"
   ---------------------------------------------------------
   光看骨位数字判断不了骨架对不对，得把它画回原图上。
   只写 8 位 RGB，够用；zlib 是 Node 内置的，CRC32 自己算。
   ========================================================= */

const CRC表 = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function CRC32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC表[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function 块(类型: string, 数据: Buffer): Buffer {
  const 头 = Buffer.alloc(4);
  头.writeUInt32BE(数据.length, 0);
  const 身 = Buffer.concat([Buffer.from(类型, 'ascii'), 数据]);
  const 尾 = Buffer.alloc(4);
  尾.writeUInt32BE(CRC32(身), 0);
  return Buffer.concat([头, 身, 尾]);
}

function 编码PNG(w: number, h: number, rgb: Uint8Array): Buffer {
  const 行 = w * 3;
  const raw = Buffer.alloc((行 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (行 + 1)] = 0; // filter: none
    for (let x = 0; x < 行; x++) raw[y * (行 + 1) + 1 + x] = rgb[y * 行 + x];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 位深
  ihdr[9] = 2; // 色型 RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    块('IHDR', ihdr),
    块('IDAT', deflateSync(raw, { level: 6 })),
    块('IEND', Buffer.alloc(0)),
  ]);
}

type RGB = [number, number, number];

function 新画布(w: number, h: number, 底: RGB) {
  const px = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    px[i * 3] = 底[0];
    px[i * 3 + 1] = 底[1];
    px[i * 3 + 2] = 底[2];
  }
  const 置 = (x: number, y: number, c: RGB) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  };
  const 点 = (x: number, y: number, 半: number, c: RGB) => {
    for (let dy = -半; dy <= 半; dy++)
      for (let dx = -半; dx <= 半; dx++)
        if (dx * dx + dy * dy <= 半 * 半) 置(Math.round(x + dx), Math.round(y + dy), c);
  };
  const 线 = (x0: number, y0: number, x1: number, y1: number, 粗: number, c: RGB) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      点(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 粗, c);
    }
  };
  return { px, 置, 点, 线 };
}

/** 骨名 → 颜色。躯干黑、头红、臂蓝、腿绿、其它橙 —— 一眼看出哪根骨跑偏了 */
function 骨色(名: string): RGB {
  if (/^(躯干|核心|车架|身体)/.test(名)) return [25, 25, 25];
  if (/^头/.test(名)) return [225, 29, 72];
  if (/^(肩|肘|手)/.test(名)) return [37, 99, 235];
  if (/^(腿|膝|脚)/.test(名)) return [22, 163, 74];
  return [234, 140, 10];
}

/* =========================================================
   2. 灰度图 → 墨迹掩码
   ---------------------------------------------------------
   难点是"不知道纸是什么颜色"。手机拍照可能偏灰，也可能是深色桌面上
   放白纸，还可能是数字画板的纯白。所以不写死"白纸黑笔"：
   取四条边那一圈的平均灰度当**背景色**，和背景差得远的就是墨迹。
   黑底白笔也自动反得过来。
   ========================================================= */

function Otsu(直方图: Float64Array, 总数: number): number {
  let 总和 = 0;
  for (let i = 0; i < 256; i++) 总和 += i * 直方图[i];
  let 背景权 = 0;
  let 背景和 = 0;
  let 最好 = -1;
  let 阈值 = 128;
  for (let t = 0; t < 256; t++) {
    背景权 += 直方图[t];
    if (背景权 === 0) continue;
    const 前景权 = 总数 - 背景权;
    if (前景权 === 0) break;
    背景和 += t * 直方图[t];
    const 背景均 = 背景和 / 背景权;
    const 前景均 = (总和 - 背景和) / 前景权;
    const 差 = 背景均 - 前景均;
    const 方差 = 背景权 * 前景权 * 差 * 差;
    if (方差 > 最好) {
      最好 = 方差;
      阈值 = t;
    }
  }
  return 阈值;
}

type 转出 = {
  w: number;
  h: number;
  掩码: Uint8Array; // 1 = 墨迹
  rgb: Uint8Array; // 原图颜色（w*h*3），给部件取色用
  /** 覆盖率（0~255）。透明底 = alpha 原值；不透明底 = 掩码二值化到 0/255 */
  透: Uint8Array;
  背景灰: number;
  阈值: number;
  前景比: number;
};

function 转掩码(图: 位图): 转出 {
  const { w, h, 灰, 透 } = 图;

  // ---- 透明底的图：直接看 alpha，和 app 里同一套口径 ----
  //
  // 这条是**必须**的。画板导出的 PNG 是透明底 + 深色勾边 + 彩色填充，
  // 而"和背景差得远"那套是按拍照纸写的：黄色的填充（灰度 180）离白纸
  // 只差 75，落在 Otsu 阈值（134）以内，整个填充被当成纸 —— 掩码只剩
  // 一圈勾边。识别出来的是"线框人"，和 app 里跑的"实心剪影"完全是两个
  // 东西，体检结果对不上编辑器里的识别。
  let 空 = 0;
  for (let i = 0; i < w * h; i++) if (透[i] < 24) 空++;
  if (空 > w * h * 0.2) {
    const 掩码 = new Uint8Array(w * h);
    let 前景 = 0;
    for (let i = 0; i < w * h; i++) {
      if (透[i] > 24) {
        掩码[i] = 1;
        前景++;
      }
    }
    return { w, h, 掩码, rgb: 图.rgb, 透, 背景灰: -1, 阈值: 24, 前景比: 前景 / (w * h) };
  }

  // 背景色：四条边各 6% 厚度的一圈取中位数（中位数，边上偶尔有笔也带不偏）
  const 边 = Math.max(2, Math.round(Math.min(w, h) * 0.06));
  const 采样: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 边 || x >= w - 边 || y < 边 || y >= h - 边) 采样.push(灰[y * w + x]);
    }
  }
  采样.sort((a, b) => a - b);
  const 背景灰 = 采样[(采样.length / 2) | 0] ?? 255;

  // 和背景的差值直方图，Otsu 找把"纸"和"笔"分开的阈值
  const 直方 = new Float64Array(256);
  for (let i = 0; i < w * h; i++) 直方[Math.abs(灰[i] - 背景灰)]++;
  const 阈值 = Math.max(12, Otsu(直方, w * h));

  const 掩码 = new Uint8Array(w * h);
  const 透出 = new Uint8Array(w * h);
  let 前景 = 0;
  for (let i = 0; i < w * h; i++) {
    if (Math.abs(灰[i] - 背景灰) > 阈值) {
      掩码[i] = 1;
      透出[i] = 255;
      前景++;
    }
  }
  return { w, h, 掩码, rgb: 图.rgb, 透: 透出, 背景灰, 阈值, 前景比: 前景 / (w * h) };
}

/* =========================================================
   3. 裁到墨迹包围盒，等比缩放到画布，居中
   ---------------------------------------------------------
   必须保持长宽比：画板是正方形，但手绘可能画在 A4 上，
   硬拉成正方形会把马压成猪。按长边缩，短边居中留白。
   ========================================================= */

/**
 * 整张图直接等比缩到画布（不裁包围盒）。
 *
 * **透明底的 PNG 必须走这条。** 画板导出的是 320×320 的正方形，
 * app 里 `取掩码` 就是把它 `drawImage` 到 256 —— 不裁、不放大。
 * 裁到包围盒再撑满 84% 会把角色放大将近一倍，"实心度、矩形度、对称度"
 * 这些跟尺寸有关的特征全跟着变，体检出来的识别结果和编辑器里对不上
 *（实测人形 / 长腿形会互相翻转）。
 */
function 直缩(转: 转出): { 掩码: Uint8Array; 灰: Uint8Array; rgb: Uint8Array } {
  const { w, h, 透, rgb: 原RGB } = 转;
  const 出 = new Uint8Array(S * S);
  const 灰 = new Uint8Array(S * S).fill(255);
  const rgb = new Uint8Array(S * S * 3).fill(255);
  const kx = w / S;
  const ky = h / S;
  // 和浏览器 `drawImage(源, 0, 0, S, S)` 逐像素等价：
  //
  // 浏览器缩小时做的是**区域滤波** —— 每个目标像素取它覆盖的那块源区域，
  // 按重叠面积加权平均。注意平均的是 **alpha 值**，平均完再和 24 比；
  // 不是先二值化再平均（那是"过半"口径，边缘会整整少一圈，人形和长腿形
  // 只差 0.02，一圈就能把名次翻过来）。
  //
  // rgb 也按 alpha 加权 —— canvas 是预乘存储，缩小时颜色按覆盖量摊。
  for (let ty = 0; ty < S; ty++) {
    const y0 = ty * ky;
    const y1 = y0 + ky;
    const py0 = Math.max(0, Math.floor(y0));
    const py1 = Math.min(h, Math.ceil(y1));
    for (let tx = 0; tx < S; tx++) {
      const x0 = tx * kx;
      const x1 = x0 + kx;
      const px0 = Math.max(0, Math.floor(x0));
      const px1 = Math.min(w, Math.ceil(x1));
      let 权和 = 0;
      let 透和 = 0;
      let rr = 0;
      let gg = 0;
      let bb = 0;
      for (let py = py0; py < py1; py++) {
        const wy = Math.min(y1, py + 1) - Math.max(y0, py);
        if (wy <= 0) continue;
        for (let px = px0; px < px1; px++) {
          const wx = Math.min(x1, px + 1) - Math.max(x0, px);
          if (wx <= 0) continue;
          const 权 = wx * wy;
          const j = py * w + px;
          const a = 透[j] / 255;
          权和 += 权;
          透和 += 权 * a;
          if (a > 0) {
            rr += 权 * a * 原RGB[j * 3];
            gg += 权 * a * 原RGB[j * 3 + 1];
            bb += 权 * a * 原RGB[j * 3 + 2];
          }
        }
      }
      const i = ty * S + tx;
      const 平均透 = 权和 > 0 ? 透和 / 权和 : 0;
      出[i] = Math.round(平均透 * 255) > 24 ? 1 : 0;
      灰[i] = Math.round(255 - 平均透 * 255);
      if (透和 > 0) {
        rgb[i * 3] = Math.round(rr / 透和);
        rgb[i * 3 + 1] = Math.round(gg / 透和);
        rgb[i * 3 + 2] = Math.round(bb / 透和);
      }
    }
  }
  return { 掩码: 出, 灰, rgb };
}

function 归一到画布(转: 转出): { 掩码: Uint8Array; 灰: Uint8Array; rgb: Uint8Array } {
  const { w, h, 掩码, rgb: 原RGB } = 转;
  let 左 = w;
  let 右 = -1;
  let 上 = h;
  let 下 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!掩码[y * w + x]) continue;
      if (x < 左) 左 = x;
      if (x > 右) 右 = x;
      if (y < 上) 上 = y;
      if (y > 下) 下 = y;
    }
  }
  const 出 = new Uint8Array(S * S);
  const 灰 = new Uint8Array(S * S).fill(255);
  const rgb = new Uint8Array(S * S * 3).fill(255);
  if (右 < 0) return { 掩码: 出, 灰, rgb };

  const 墨宽 = 右 - 左 + 1;
  const 墨高 = 下 - 上 + 1;
  const 可用 = S * 0.84; // 留 8% 边距，和画板上手画的留白差不多
  const 缩放 = Math.min(可用 / 墨宽, 可用 / 墨高);
  const 偏X = (S - 墨宽 * 缩放) / 2;
  const 偏Y = (S - 墨高 * 缩放) / 2;

  // 反查采样：目标像素中心映射回原图，双线性
  for (let ty = 0; ty < S; ty++) {
    for (let tx = 0; tx < S; tx++) {
      const sx = 左 + (tx + 0.5 - 偏X) / 缩放 - 0.5;
      const sy = 上 + (ty + 0.5 - 偏Y) / 缩放 - 0.5;
      if (sx < 左 - 1 || sx > 右 + 1 || sy < 上 - 1 || sy > 下 + 1) continue;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      let 值 = 0;
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let 权和 = 0;
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const px = x0 + dx;
          const py = y0 + dy;
          if (px < 0 || px >= w || py < 0 || py >= h) continue;
          const 权 = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
          const k = py * w + px;
          值 += 权 * 掩码[k];
          rr += 权 * 原RGB[k * 3];
          gg += 权 * 原RGB[k * 3 + 1];
          bb += 权 * 原RGB[k * 3 + 2];
          权和 += 权;
        }
      }
      灰[ty * S + tx] = Math.round(255 - 值 * 255);
      const 倒 = 权和 > 1e-6 ? 1 / 权和 : 0;
      rgb[(ty * S + tx) * 3] = Math.round(rr * 倒);
      rgb[(ty * S + tx) * 3 + 1] = Math.round(gg * 倒);
      rgb[(ty * S + tx) * 3 + 2] = Math.round(bb * 倒);
      // 0.35 是"墨迹覆盖率过半才算墨"的偏保守值：手绘线条边缘有毛刺，
      // 卡 0.5 会把细线整条吃掉，卡 0.25 又会把噪点留下。
      if (值 > 0.35) 出[ty * S + tx] = 1;
    }
  }
  return { 掩码: 出, 灰, rgb };
}

/* =========================================================
   4. 跑链路 + 打印
   ========================================================= */

interface 打分项 {
  k: string;
  w: number;
  v: number;
  s: number;
  contrib: number;
}
interface 打分 {
  id: string;
  name: string;
  score: number;
  detail?: 打分项[];
  fallback?: boolean;
  f?: Record<string, number>;
}

const 类别名 = [
  '人形', '长腿形', '长臂形', '持械形', '精灵形', '蛙形', '马形', '多足形', '蠕动形',
  '四轮形', '双轮形', '摩托形', '圆球形', '史莱姆形', '人头形', '圆柱形', '翅膀形',
];

/**
 * 允许互相混淆的类。
 *
 * 圆球形 / 史莱姆形 / 圆柱形 是同一件事的三种画法：一坨实心、脸上没有分家、
 * 骨架和几何完全一样（blob 家族，四根骨一件）。手绘的界线只在于"圆一点、
 * 方一点、底下摊开一点" —— 实测两张图 rect 0.808 / 0.785、circ 都饱和在 1.0，
 * 差在噪声里。硬分只会分到"哪一张画得更圆"这种没有意义的地方去。
 */
const 同类: Record<string, string[]> = {
  圆球形: ['圆球形', '史莱姆形', '圆柱形'],
  史莱姆形: ['圆球形', '史莱姆形', '圆柱形'],
  圆柱形: ['圆球形', '史莱姆形', '圆柱形'],
};

function 猜期望(文件名: string): string[] | null {
  for (const 名 of 类别名) if (文件名.includes(名)) return 同类[名] ?? [名];
  return null;
}

function 字符画(掩码: Uint8Array, 宽 = 60) {
  const 高 = 26;
  const 行: string[] = [];
  for (let y = 0; y < 高; y++) {
    let s = '';
    for (let x = 0; x < 宽; x++) {
      const x0 = Math.floor((x * S) / 宽);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * S) / 宽));
      const y0 = Math.floor((y * S) / 高);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * S) / 高));
      let n = 0;
      let t = 0;
      for (let py = y0; py < y1; py++)
        for (let px = x0; px < x1; px++) {
          t++;
          if (掩码[py * S + px]) n++;
        }
      const r = t ? n / t : 0;
      s += r > 0.5 ? '#' : r > 0.18 ? '+' : r > 0.04 ? '.' : ' ';
    }
    行.push('  ' + s.replace(/\s+$/, ''));
  }
  return 行.join('\n');
}

/** 一个部件的主色：只统计**原图真画过的像素**，跳过 `填大洞` 补出来的空白 */
function 部件主色(件: 部件, rgb: Uint8Array, 原掩码: Uint8Array) {
  const 计 = new Map<number, number>();
  let 总 = 0;
  for (let y = 件.上; y <= 件.下; y++) {
    for (let x = 件.左; x <= 件.右; x++) {
      const i = y * S + x;
      if (!件.掩码[i] || !原掩码[i]) continue;
      const k = ((rgb[i * 3] >> 4) << 8) | ((rgb[i * 3 + 1] >> 4) << 4) | (rgb[i * 3 + 2] >> 4);
      计.set(k, (计.get(k) ?? 0) + 1);
      总++;
    }
  }
  if (!计.size) return null;
  let 最佳 = -1;
  let 最多 = 0;
  for (const [k, n] of 计) {
    if (n > 最多) {
      最多 = n;
      最佳 = k;
    }
  }
  const c: [number, number, number] = [
    ((最佳 >> 8) & 15) * 17,
    ((最佳 >> 4) & 15) * 17,
    (最佳 & 15) * 17,
  ];
  const hex = '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  return { c, hex, 占比: 最多 / Math.max(1, 总), 色数: 计.size };
}

function 体检(
  路径: string,
  显示名: string,
  选项: { 特征: boolean; 掩码: boolean; 出图: boolean; 部件: boolean; 核: boolean }
) {
  const 图 = 解PNG(路径);
  const 转 = 转掩码(图);
  // 透明底（画板导出的图）走直缩，和 app 里的 `drawImage` 完全一致；
  // 拍照 / 截图那种带纸边的才裁包围盒归一
  const { 掩码, 灰, rgb } = 转.背景灰 < 0 ? 直缩(转) : 归一到画布(转);

  let 墨 = 0;
  for (let i = 0; i < 掩码.length; i++) 墨 += 掩码[i];
  const 占比 = 墨 / (S * S);

  console.log('\n' + '='.repeat(66));
  console.log(
    `【${显示名}】 原图 ${图.w}×${图.h} · 背景灰 ${转.背景灰} · 阈值 ${转.阈值} · ` +
      `前景 ${(转.前景比 * 100).toFixed(1)}% → 归一后 ${(占比 * 100).toFixed(1)}%`
  );

  if (占比 < 0.005) {
    console.log('  ! 几乎没读到墨迹 —— 可能不是笔画在浅底上，或者笔画太浅');
    return { 认对: false, 空: true };
  }
  if (占比 > 0.55) console.log('  ! 墨迹超过半屏 —— 阈值可能把背景当墨了（反色判反？）');

  if (选项.掩码) console.log(字符画(掩码));

  const 盒 = 取盒(掩码, S);
  if (!盒) {
    console.log('  ! 取不到包围盒');
    return { 认对: false, 空: true };
  }

  const 排名 = 识别形态(掩码, S, S) as 打分[];
  const 首 = 排名[0];
  const 家 = 首 ? (形态家族[首.id] ?? { 家族: 'blob' as const }) : { 家族: 'blob' as const };
  const 轮数 = (家 as { 轮数?: number }).轮数 ?? 4;

  const 期望 = 猜期望(显示名);
  const 认对 = !期望 || (!!首 && 期望.includes(首.name));
  console.log(
    `  ${!期望 ? '·' : 认对 ? '✓' : '✗'} 识别：${首 ? `${取形态名(首.id)}（${首.id}）` : '无'} · 家族 ${家.家族}` +
      (期望 ? `   期望 ${期望.join('/')}` : '   （文件名没写类别，不核对）')
  );
  console.log(
    '  top3：' + 排名.slice(0, 3).map((s) => `${s.id} ${s.score.toFixed(3)}`).join('  ')
  );
  if (选项.特征 && 首?.detail) {
    // 前两名都摊开。只打 top1 的话，"人形被长腿形吃掉"这种只差 0.05 的
    // 翻转根本看不出是哪一项崩的 —— 得把两边的明细并排看。
    for (const 项 of 排名.slice(0, 2)) {
      console.log(`    ── ${项.id} ${项.score.toFixed(3)}`);
      for (const d of 项.detail ?? []) {
        console.log(
          `      ${d.k.padEnd(12, ' ')} 实测 ${d.v.toFixed(3).padStart(8, ' ')}  ×${d.w} → ${d.s.toFixed(3)}`
        );
      }
    }
  }
  if (选项.特征 && 首?.f) {
    console.log(
      '    全部特征：' +
        Object.entries(首.f)
          .map(([k, v]) => `${k}=${typeof v === 'number' ? v.toFixed(3) : v}`)
          .join(' ')
    );
  }

  // 车不填洞（车窗是画的一部分），和 drawnCharacter 一致
  // 填之前留一份原始掩码：统计部件颜色时只能看"真画过的像素"，
  // 填出来的洞在原图上是空的，算进去会把主色拉成白。
  const 原掩码 = 掩码.slice();
  if (家.家族 !== 'wheel') 填大洞(掩码, S, S, 盒);

  const 拟合 = 拟合骨架(家.家族, 掩码, S, 轮数, 取描边掩码(rgb, 掩码, S));
  const 宽 = 盒.右 - 盒.左;
  const 高 = 盒.下 - 盒.上;
  const 中X = (盒.左 + 盒.右) / 2;
  const 段像素 = 拟合.定义.map((d) => ({
    a: { x: 中X + d.段[0][0] * 宽, y: 盒.下 - d.段[0][1] * 高 },
    b: { x: 中X + d.段[1][0] * 宽, y: 盒.下 - d.段[1][1] * 高 },
  }));
  const 骨位 = 拟合.定义.map((d) => ({
    x: 中X + d.x * 宽,
    y: 盒.下 - d.y * 高,
  }));

  // 车壳/整球只让主骨参与分割（多根骨穿过同一块实体，Voronoi 会劈成几瓣）
  const 主骨名 = 家.家族 === 'wheel' ? '车架' : 家.家族 === 'blob' ? '核心' : null;
  const 不分割 =
    主骨名 !== null
      ? 拟合.定义.map((_, i) => i).filter((i) => 拟合.定义[i].名 !== 主骨名)
      : [];

  const 躯干序 = 拟合.定义.findIndex((d) => d.角色 === '躯干');
  const 件们: 部件[] = 分割部件(
    掩码,
    S,
    段像素,
    不分割,
    拟合.已占,
    Math.max(24, 墨 * 0.006),
    拟合.躯干核 && 躯干序 >= 0 && !不分割.includes(躯干序)
      ? { 骨: 躯干序, 核: 拟合.躯干核, 场: 拟合.躯干距 }
      : undefined
  );

  console.log(`  盒 ${盒.左},${盒.上} → ${盒.右},${盒.下}   骨 ${拟合.定义.length} · 件 ${件们.length}`);
  for (let i = 0; i < 拟合.定义.length; i++) {
    const d = 拟合.定义[i];
    const s = 段像素[i];
    console.log(
      `    ${d.名.padEnd(5, '　')} 轴(${骨位[i].x.toFixed(0)},${骨位[i].y.toFixed(0)})  ` +
        `段(${s.a.x.toFixed(0)},${s.a.y.toFixed(0)})→(${s.b.x.toFixed(0)},${s.b.y.toFixed(0)})`
    );
  }
  for (const p of 件们) {
    const 色 = 部件主色(p, rgb, 原掩码);
    console.log(
      `    件 ${(拟合.定义[p.骨]?.名 ?? String(p.骨)).padEnd(5, '　')} ` +
        `${p.右 - p.左 + 1}×${p.下 - p.上 + 1}@${p.面积} 框(${p.左},${p.上})-(${p.右},${p.下})` +
        (色
          ? `  主色 ${色.hex} (${Math.round(色.占比 * 100)}%, 共 ${色.色数} 种)`
          : '  主色 —— 原图上这个部件一个像素都没有')
    );
  }
  if (件们.length === 0) console.log('    ! 一个部件都没切出来');

  // 部件字符画：Voronoi 到底把哪块墨分给了谁。调"肢体抢身子"这类问题时
  // 光看包围盒没用 —— 得看见形状。
  if (选项.部件) {
    const 名们 = 拟合.定义.map((d) => d.名);
    const 号 = '0123456789abcdefghijklmnopqrstuvwxyz';
    const 图 = new Uint8Array(S * S);
    for (const p of 件们) {
      for (let i = 0; i < S * S; i++) if (p.掩码[i]) 图[i] = p.骨 + 1;
    }
    const 宽列 = 64;
    const 高行 = 34;
    for (let ry = 0; ry < 高行; ry++) {
      let s = '  ';
      for (let rx = 0; rx < 宽列; rx++) {
        const x0 = Math.floor((rx * S) / 宽列);
        const x1 = Math.max(x0 + 1, Math.floor(((rx + 1) * S) / 宽列));
        const y0 = Math.floor((ry * S) / 高行);
        const y1 = Math.max(y0 + 1, Math.floor(((ry + 1) * S) / 高行));
        const 计 = new Map<number, number>();
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const v = 图[y * S + x];
            if (v) 计.set(v, (计.get(v) ?? 0) + 1);
          }
        let 多 = 0;
        let 谁 = 0;
        for (const [k, n] of 计)
          if (n > 多) {
            多 = n;
            谁 = k;
          }
        s += 谁 ? 号[(谁 - 1) % 号.length] : ' ';
      }
      console.log(s);
    }
    console.log('  ' + 件们.map((p) => `${号[p.骨 % 号.length]}=${名们[p.骨]}`).join(' '));
  }

  // 躯干核：被强制归给躯干骨的那一坨。调"手臂抢身子"时看它有没有淌到
  // 胳膊上（多出来的黄块就是淌出去的），有没有把胯漏掉。
  if (选项.核) {
    const 核 = 拟合.躯干核;
    const 宽列 = 64;
    const 高行 = 34;
    for (let ry = 0; ry < 高行; ry++) {
      let s = '  ';
      for (let rx = 0; rx < 宽列; rx++) {
        const x0 = Math.floor((rx * S) / 宽列);
        const x1 = Math.max(x0 + 1, Math.floor(((rx + 1) * S) / 宽列));
        const y0 = Math.floor((ry * S) / 高行);
        const y1 = Math.max(y0 + 1, Math.floor(((ry + 1) * S) / 高行));
        let 有 = 0;
        let 总 = 0;
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            if (!掩码[y * S + x]) continue;
            总++;
            if (核?.[y * S + x]) 有++;
          }
        s += 总 && 有 * 2 >= 总 ? '#' : 有 ? '+' : '·';
      }
      console.log(s);
    }
    console.log('  # 全是核   + 一半是核   · 没核');
  }

  // 骨架叠加图：把掩码和骨架画在一起，肉眼判断骨架对不对
  if (选项.出图) {
    const 倍 = 2;
    const 边 = S * 倍;
    const 画 = 新画布(边, 边, [255, 255, 255]);
    // 掩码用灰度铺底（不是纯二值），能看出笔画粗细
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const g = 灰[y * S + x];
        if (g >= 250) continue;
        const c = Math.round(210 + (g / 255) * 45);
        for (let dy = 0; dy < 倍; dy++)
          for (let dx = 0; dx < 倍; dx++) 画.置(x * 倍 + dx, y * 倍 + dy, [c, c, c]);
      }
    }
    // 骨段
    for (let i = 0; i < 拟合.定义.length; i++) {
      const s = 段像素[i];
      const c = 骨色(拟合.定义[i].名);
      画.线(s.a.x * 倍, s.a.y * 倍, s.b.x * 倍, s.b.y * 倍, 1, c);
    }
    // 关节画在骨段之上，深一点、大一点
    for (let i = 0; i < 拟合.定义.length; i++) {
      const c = 骨色(拟合.定义[i].名);
      const 深: RGB = [Math.round(c[0] * 0.55), Math.round(c[1] * 0.55), Math.round(c[2] * 0.55)];
      画.点(骨位[i].x * 倍, 骨位[i].y * 倍, 3, 深);
    }
    const 出目录 = join(图目录, 'out');
    if (!existsSync(出目录)) mkdirSync(出目录, { recursive: true });
    const 出路径 = join(出目录, 显示名.replace(/\.png$/i, '') + '_骨架.png');
    writeFileSync(出路径, 编码PNG(边, 边, 画.px));
    console.log(`  出图：${出路径}`);
  }
  return { 认对, 空: false };
}

/* =========================================================
   5. 入口
   ========================================================= */

const 参数 = process.argv.slice(2);
// 和 rigcheck 一样：RIGDBG=1 打开 fitRig 里现成的打点（盒子 / 叶子 / 腿X / 骨定义）
if (process.env.RIGDBG === '1') {
  (globalThis as unknown as { __RIGDBG?: boolean }).__RIGDBG = true;
}
const 选项 = {
  特征: 参数.includes('--特征'),
  掩码: 参数.includes('--掩码'),
  出图: 参数.includes('--出图'),
  部件: 参数.includes('--部件'),
  核: 参数.includes('--核'),
};
const 过滤 = 参数.filter((a) => !a.startsWith('--'));

if (!existsSync(图目录)) {
  console.log(`没有 ${图目录}/ 目录`);
  process.exit(0);
}

const 全部 = readdirSync(图目录).filter((f) => /\.png$/i.test(f)).sort();
if (!全部.length) {
  console.log(
    `\n${图目录}/ 里还没有 PNG。\n` +
      `把 10 张手绘图放进去，文件名带上类别（例如 01_人形.png、02_马形.png），\n` +
      `然后跑 npm run check:ink。\n`
  );
  process.exit(0);
}

const 要跑 = 过滤.length ? 全部.filter((f) => 过滤.some((k) => f.includes(k))) : 全部;
let 对 = 0;
let 错 = 0;
for (const f of 要跑) {
  try {
    const r = 体检(join(图目录, f), f, 选项);
    if (r.空) continue;
    if (r.认对) 对++;
    else 错++;
  } catch (e) {
    console.log(`\n【${f}】 读不了：${(e as Error).message}`);
    错++;
  }
}
console.log('\n' + '='.repeat(66));
console.log(`识别：对 ${对} · 错 ${错}`);
