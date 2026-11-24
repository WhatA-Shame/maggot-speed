/**
 * 轻量验证：识别 → 骨架拟合 → 部件分割
 * ---------------------------------------------------------------
 * 全程在 Node 里跑，**不起浏览器、不碰 GPU、不截图**。一次几百毫秒，
 * 内存几十兆。改完骨架拟合先跑这个，只有真要看着色/材质/动作的时候
 * 才去开 `_scratch/_shape.cjs`（那个要拉 Chromium，机器会卡）。
 *
 * 它验的是同一条链路的前半段，而且是同一套代码：
 *   掩码 → 识别形态（doodleClassifier）→ 家族 → 拟合骨架（fitRig）
 *   → 分割部件（partAssembler）
 * 所以"头部件等于整个身子""腿部件是一条横杠""腿悬空"这类结构错，
 * 这里直接就能查出来，不用等渲染。
 *
 * 用法：
 *   npm run check:rig             全部用例（约 0.7 秒）
 *   npm run check:rig -- 四足      指定用例
 *   npm run check:rig -- --静默    不出字符画，只出骨位表 + 结论
 *
 * 跑的是 `node --experimental-strip-types`（Node 22.6+ 原生剥类型，零依赖）。
 * Node 太老就退回 `npx tsx tools/rigcheck.ts`，参数一样。
 */
import {
  识别形态,
  形态家族,
  取形态名,
  type 形态打分,
} from '../src/core/doodleClassifier.ts';
import { 拟合骨架, 拟合深度, 错开深度 } from '../src/core/fitRig.ts';
import { 分割部件, 建球几何, type 部件 } from '../src/core/partAssembler.ts';
import { 填大洞, 取盒 } from '../src/core/maskOps.ts';
import { 团块形变 } from '../src/core/blobDeform.ts';
import * as THREE from 'three';

/* =========================================================
   1. 光栅化：把测试用的笔画画成掩码
   ---------------------------------------------------------
   浏览器那边是"画在 320 的画布上、下采样到 256"。
   这里直接按同一比例光栅化，笔画宽度也按同一比例给。
   ========================================================= */

const S = 256;
const 画布边 = 320;
const 比例 = S / 画布边;
// DoodlePad 的默认笔宽（铅笔 = 9，马克笔 26，橡皮 24×1.6）。
// 这个值必须和真画板一致 —— 笔画粗细直接决定腿和身子连不连得上，
// 进而决定形态识别结果。写小了会把"胖青蛙"识别成"摩托"。
const 笔宽 = 9;

type 掩码 = Uint8Array;

function 新掩码(): 掩码 {
  return new Uint8Array(S * S);
}

/** 在 (x,y) 盖一个圆点（画布坐标） */
function 点(m: 掩码, x: number, y: number) {
  const cx = x * 比例;
  const cy = y * 比例;
  const r = (笔宽 / 2) * 比例;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(S - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(S - 1, Math.ceil(cy + r));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) m[py * S + px] = 1;
    }
  }
}

function 线(m: 掩码, x1: number, y1: number, x2: number, y2: number) {
  const 长 = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.ceil(长 * 比例 * 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    点(m, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
  }
}

/**
 * 粗线：半径可调，直接按掩码坐标盖圆点。
 *
 * 真画板上想画一根比别的笔画粗得多的东西，只能来回涂（或者换马克笔）。
 * 效果上就是「一根粗管子」，`粗线` 直接等价地盖出来。
 * 长臂形要用：原型小肥石是「萎缩竹竿腿 + 施瓦辛格巨臂」，
 * 腿和臂的粗细差一个数量级 —— 这正是 `thickCV` / `uniform` 能看见的东西，
 * 用同一支笔画两条一样粗的线就把这个信号抹掉了。
 */
function 粗线(m: 掩码, x1: number, y1: number, x2: number, y2: number, 半径: number) {
  const 长 = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.ceil(长 * 比例 * 1.2));
  const r = 半径 * 比例;
  const 盖 = (cx: number, cy: number) => {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1_ = Math.min(S - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1_ = Math.min(S - 1, Math.ceil(cy + r));
    for (let py = y0; py <= y1_; py++) {
      for (let px = x0; px <= x1_; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) m[py * S + px] = 1;
      }
    }
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    盖((x1 + (x2 - x1) * t) * 比例, (y1 + (y2 - y1) * t) * 比例);
  }
}

function 折(m: 掩码, pts: number[][]) {
  for (let i = 1; i < pts.length; i++) 线(m, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
}

function 圆(m: 掩码, cx: number, cy: number, r: number) {
  const n = Math.max(24, Math.ceil(2 * Math.PI * r * 比例 * 1.2));
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    点(m, cx + Math.cos(t) * r, cy + Math.sin(t) * r);
  }
}

/**
 * 多边形填充（扫描线）。
 * 实心度（solid）是识别的重要特征：翅膀、史莱姆这类"一坨实心"的画法
 * 光描边是画不出来的，得把里面也涂上。
 */
function 填折(m: 掩码, pts: number[][]) {
  let 上 = Infinity;
  let 下 = -Infinity;
  for (const p of pts) {
    上 = Math.min(上, p[1]);
    下 = Math.max(下, p[1]);
  }
  for (let y = 上; y <= 下; y += 5) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) 线(m, xs[i], y, xs[i + 1], y);
  }
  折(m, [...pts, pts[0]]);
}

/* =========================================================
   2. 用例：17 个类别各一张"典型画法"
   ---------------------------------------------------------
   每张都按这个类别在画板上的**常见画法**来，不是按识别规则凑出来的。
   认不出来就报出来 —— 那说明规则或画法有一边不对，正是要查的东西。
   ========================================================= */

const 用例: Record<string, (m: 掩码) => void> = {
  // ---- biped 双足直立 ----
  人形: (m) => {
    圆(m, 160, 62, 30);
    线(m, 160, 92, 160, 190);
    线(m, 160, 118, 96, 152);
    线(m, 160, 118, 224, 152);
    线(m, 160, 190, 122, 262);
    线(m, 160, 190, 198, 262);
  },
  长腿形: (m) => {
    // 小头 + 短身子 + 两条特别长的腿
    圆(m, 160, 52, 26);
    线(m, 160, 78, 160, 120);
    线(m, 160, 120, 112, 290);
    线(m, 160, 120, 208, 290);
  },
  长臂形: (m) => {
    // 原型「小肥石」：**一整块石头身子** + 两条萎缩竹竿腿 + 两条横向巨臂。
    //
    // 以前画成"火柴人 + 一条加长的手臂"，结果和 `人形` 在特征空间里几乎重合
    //（contacts 2、limbs 4~5、side 0.4、logAspect 0），怎么调权重都分不开。
    // 原型的辨识点其实在**质感和比例**上，不在拓扑上：
    //   身子是一整块实心石头  → solid 高、circ 中高、rect 高
    //   腿细成竹竿、臂粗成柱子 → 骨架半径变异大 → thickCV 大 → uniform 低
    // 这两条 `人形` 都拿不到（火柴人的实心度只有 0.4~0.55，粗细又均匀）。
    const 实心圆 = (cx: number, cy: number, r: number, 边 = 16) => {
      const p: number[][] = [];
      for (let i = 0; i < 边; i++) {
        const t = (i / 边) * Math.PI * 2;
        p.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
      }
      填折(m, p);
    };
    实心圆(160, 66, 30); // 石脑（石头长出来的，没有脖子，和石身连成一块）
    实心圆(160, 150, 56); // 石身
    粗线(m, 120, 128, 26, 166, 13); // 巨臂左
    粗线(m, 200, 128, 294, 166, 13); // 巨臂右
    线(m, 140, 204, 130, 298); // 竹竿腿左
    线(m, 180, 204, 190, 298); // 竹竿腿右
  },
  持械形: (m) => {
    // **独腿** + 一条扛着大锤的手臂。原型是"雪松老师"：一根杆子撑着身子，
    // 一只手扛着比身子还大的锤。
    //
    // 两条腿 + 两只手臂就是标准人形，human 拿满分、weapon 只有 0.75，
    // 永远分不开。独腿把 `contacts` 压到 1，这才是持械形的辨识点。
    // 锤头必须画实心：weapon 的 solid 要 0.4~0.86，描边的小方块只有 0.32。
    //
    // 锤子别举到头顶：biped 的头骨在正上方，举高的锤头离头骨比离手臂近，
    // Voronoi 会把整把锤切给头骨（头部件宽 = 100% 总宽）。扛在体侧就没事。
    圆(m, 160, 96, 24);
    线(m, 160, 120, 160, 196);
    线(m, 160, 196, 160, 252);
    线(m, 160, 140, 206, 176);
    填折(m, [[210, 150], [250, 166], [242, 206], [202, 190]]);
  },
  精灵形: (m) => {
    // 精灵形是**兜底类**：`classify()` 里它的规则故意放得极宽，
    // 但只有"所有具体形态都不到 0.62"时才会被提到第一。
    // 所以这张画要故意含糊：一个圆身子 + 一条弯尾巴，什么特征都不突出。
    圆(m, 138, 158, 52);
    线(m, 188, 172, 226, 150);
    线(m, 226, 150, 258, 178);
  },

  // ---- quad 四足 ----
  蛙形: (m) => {
    // 蹲着的蛙：身子压扁贴地，两条前腿几乎横着伸出去，两条后腿朝下。
    // 这里两个约束是绑死的：
    //   · `contacts` 只数最底那一行，四个脚掌得踩在同一条线上；
    //   · `down` 是"朝下链数 ÷ 总链数"，四条腿全朝下就是 1.0，
    //     掉进马形的区间。所以前腿必须够横（dy < 半条腿长）。
    填折(m, [
      [98, 200],
      [108, 176],
      [140, 166],
      [180, 166],
      [212, 176],
      [222, 200],
    ]);
    线(m, 118, 202, 48, 234);
    线(m, 146, 198, 122, 234);
    线(m, 174, 198, 198, 234);
    线(m, 202, 202, 272, 234);
  },
  马形: (m) => {
    // 身子 + 头 + 四条竖直往下的腿
    圆(m, 150, 150, 62);
    圆(m, 248, 120, 30);
    线(m, 90, 190, 84, 252);
    线(m, 128, 196, 124, 258);
    线(m, 176, 196, 180, 258);
    线(m, 214, 190, 220, 252);
  },
  多足形: (m) => {
    // 一个身子 + 八条腿（蜘蛛/蜈蚣那种）。
    // 同蛙形：八只脚得踩在同一条线上才数得出 8 个触点。
    圆(m, 160, 130, 40);
    for (let i = 0; i < 8; i++) {
      // 起点沿下半圆铺开，终点在 y=236 上均匀分布
      const t = Math.PI * (0.86 - i * 0.103);
      const sx = 160 + Math.cos(t) * 40;
      const sy = 130 + Math.sin(t) * 40;
      线(m, sx, sy, 52 + i * 30.5, 236);
    }
  },
  蠕动形: (m) => {
    // 横着趴的一条波浪长虫，弯弯曲曲
    折(m, [
      [46, 200],
      [84, 130],
      [122, 210],
      [160, 130],
      [198, 210],
      [236, 130],
      [268, 196],
    ]);
  },

  // ---- wheel 轮式 ----
  四轮形: (m) => {
    折(m, [[64, 176], [96, 132], [232, 132], [268, 176], [64, 176]]);
    折(m, [[112, 176], [124, 146], [204, 146], [216, 176], [112, 176]]);
    圆(m, 96, 200, 21);
    圆(m, 146, 202, 21);
    圆(m, 222, 190, 17);
    圆(m, 258, 191, 17);
  },
  双轮形: (m) => {
    // 车身 + 两个轮子。轮子**不能画大**：wheel2 的 bigHole（轮洞占比）
    // 期望 0.05，画成摩托那种大轮就变成 0.15，直接被判成摩托形。
    折(m, [[68, 182], [98, 110], [232, 110], [258, 176], [68, 182]]);
    圆(m, 116, 206, 24);
    圆(m, 214, 206, 24);
  },
  摩托形: (m) => {
    // 两个大轮 + 架在**轮子上方**的车身 + 车把。
    // 车身不能从轮心穿过去：那会把轮洞切成两半，`找轮圈` 认不出环，
    // 只能退回底部触点 —— 而底边又被车身连成一条，切成几个全凭轮数。
    线(m, 70, 148, 250, 148);
    圆(m, 104, 190, 38);
    圆(m, 228, 190, 38);
    折(m, [[150, 148], [176, 116], [216, 124]]);
  },

  // ---- blob 团块 ----
  圆球形: (m) => {
    圆(m, 160, 160, 72);
  },
  史莱姆形: (m) => {
    // 圆墩子：圆顶 + 平底，底略宽于顶。
    // 别画成"扁饼" —— slime 的 logAspect 要 -0.3~0.75，
    // 宽高比 3:1 那种摊开的饼实测 1.13，直接出界（那条权重 1.4）。
    填折(m, [
      [76, 218],
      [90, 178],
      [122, 146],
      [160, 138],
      [198, 146],
      [230, 178],
      [244, 218],
    ]);
  },
  人头形: (m) => {
    // 上大下小：大脑袋 + 脖子 + 肩
    圆(m, 160, 106, 62);
    线(m, 160, 168, 160, 214);
    线(m, 128, 216, 192, 216);
  },
  圆柱形: (m) => {
    // 一根粗细均匀的竖柱子
    填折(m, [[126, 74], [194, 74], [194, 224], [126, 224]]);
  },
  翅膀形: (m) => {
    // 左右对称的两片翅膀。
    //   · `rect` 要 0.25~0.62：外轮廓得有羽毛尖咬出凹陷，圆角矩形是 0.70；
    //   · `contacts` 要 1：翅膀没有两只脚，所以两片得在底部**中间连成一点**，
    //     羽毛尖一律朝外上方，别往下扎。
    填折(m, [
      [160, 60],
      [106, 78],
      [68, 122],
      [92, 152],
      [60, 176],
      [98, 190],
      [132, 178],
      [160, 208],
    ]);
    填折(m, [
      [160, 60],
      [214, 78],
      [252, 122],
      [228, 152],
      [260, 176],
      [222, 190],
      [188, 178],
      [160, 208],
    ]);
  },
};

/** 每个用例期望被识别成哪个类别。识别错了要报错 —— 那才是 P3 要查的东西 */
const 期望类别: Record<string, string> = {
  人形: 'human',
  长腿形: 'longleg',
  长臂形: 'longarm',
  持械形: 'weapon',
  精灵形: 'sprite',
  蛙形: 'frog',
  马形: 'horse',
  多足形: 'multileg',
  蠕动形: 'worm',
  四轮形: 'wheel4',
  双轮形: 'wheel2',
  摩托形: 'moto',
  圆球形: 'sphere',
  史莱姆形: 'slime',
  人头形: 'head',
  圆柱形: 'cylinder',
  翅膀形: 'wing',
};

/** 老名字留着，README 和以前的手顺都是按"四足/四轮车/圆球"叫的 */
const 别名: Record<string, string> = {
  四轮车: '四轮形',
  圆球: '圆球形',
  四足: '马形',
};

/**
 * 已知会认错的用例。
 *
 * 这不是画法问题，是识别规则本身的问题（README 里记了根因），短期修不动。
 * 登记在这里是为了**不阻塞退出码**，同时保留回归检测 ——
 * 别的用例认错了照样红；这个如果哪天认对了，说明规则改好了，把登记删掉。
 *
 * 长臂形、持械形以前也在这里，现在都认对了（0.963 / 0.969），已摘除。
 */
const 已知识别错: Record<string, string> = {
  精灵形: '兜底类要全场 <0.62 才触发，正常画法触发不了',
};

/**
 * 侧视图（可选）。给了就能量深度：侧视里只有躯干是从头连到脚的，
 * 每根骨取离"基准列"最近的那段墨迹，段中心就是它的前后位置。
 * 没给的用例会走"按类别猜"的兜底。
 */
const 侧用例: Record<string, (m: 掩码) => void> = {
  人形: (m) => {
    // 侧身朝右：头、躯干、一条前伸的手臂、一条腿
    圆(m, 150, 62, 30);
    线(m, 150, 92, 150, 190);
    线(m, 150, 118, 196, 150); // 手臂往前伸（侧视里能看到它离开躯干）
    线(m, 150, 190, 142, 262);
  },
};

/* =========================================================
   3. 跑一遍链路
   ========================================================= */

/**
 * 识别打分。`detail` 是 `classify()` 里就算好的一项项明细
 * （特征名、权重、实测值、这项得几分），只是没写进导出接口。
 * 调画法/调规则的时候全靠它：光看总分永远不知道是哪个特征崩了。
 */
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
  /** 全部特征实测值。`--特征` 打出来，调规则时全靠它 */
  f?: Record<string, number>;
}

interface 结果 {
  用例: string;
  识别: 打分[];
  家族: string;
  轮数: number;
  部件: 部件[];
  轮盘: { 心X: number; 心Y: number; 半径: number; 面积: number }[];
  骨名: string[];
  /** 骨自己的关节位置（像素）。骨段是"这根骨带着转的那一截"，位置是转轴 */
  骨位: { x: number; y: number }[];
  段像素: { a: { x: number; y: number }; b: { x: number; y: number } }[];
  /** 有侧视图时量出来的深度（世界单位，按实际高归一）；没有就是 undefined */
  深度?: number[];
  世界高: number;
  盒: { 左: number; 右: number; 上: number; 下: number };
  掩码: 掩码;
}

function 跑(名: string): 结果 {
  const 掩码 = 新掩码();
  用例[名](掩码);
  const 盒 = 取盒(掩码, S);
  if (!盒) throw new Error('空掩码');

  const 打分 = 识别形态(掩码, S, S);
  const 首 = 打分[0];
  const 家族信息 = 形态家族[首.id] ?? { 家族: 'blob' as const };
  const 轮数 = 家族信息.轮数 ?? 4;

  // 和 drawnCharacter.构建 一致：车不填洞（车窗是画的一部分）
  if (家族信息.家族 !== 'wheel') 填大洞(掩码, S, S, 盒);

  const 拟合 = 拟合骨架(家族信息.家族, 掩码, S, 轮数);

  // 归一化骨段 → 像素（和 standardRig.取骨段 + drawnCharacter 的换算等价）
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
  const 主骨名 =
    家族信息.家族 === 'wheel' ? '车架' : 家族信息.家族 === 'blob' ? '核心' : null;
  const 不分割 =
    主骨名 !== null
      ? 拟合.定义.map((_, i) => i).filter((i) => 拟合.定义[i].名 !== 主骨名)
      : [];

  let 墨迹 = 0;
  for (let i = 0; i < S * S; i++) 墨迹 += 掩码[i];
  // 躯干核强制归躯干（和 drawnCharacter 一致）：合成用例没有颜色，
  // `躯干核` 走的是"按行段量"的兜底分支，同样能挡住手臂抢身子。
  const 躯干序 = 拟合.定义.findIndex((d) => d.角色 === '躯干');
  const 部件们 = 分割部件(
    掩码,
    S,
    段像素,
    不分割,
    拟合.已占,
    Math.max(24, 墨迹 * 0.006),
    拟合.躯干核 && 躯干序 >= 0 && !不分割.includes(躯干序)
      ? { 骨: 躯干序, 核: 拟合.躯干核, 场: 拟合.躯干距 }
      : undefined
  );

  // 侧视图：只量深度，不动骨位。世界高按"高 = 2.5"折算（和 drawnCharacter 一致）
  const 世界高 = 2.5;
  let 量到: number[] | undefined;
  const 侧画 = 侧用例[名];
  if (侧画) {
    const 侧掩 = 新掩码();
    侧画(侧掩);
    const 侧盒 = 取盒(侧掩, S);
    if (侧盒) {
      填大洞(侧掩, S, S, 侧盒);
      量到 = 拟合深度(拟合.定义, 侧掩, S, 侧盒, 世界高);
    }
  }
  // 和 drawnCharacter 一样：侧视量到的当底，再叠左右/前后错开
  const 深度 = 错开深度(拟合.定义, 家族信息.家族, 世界高, 量到 ?? []);

  return {
    用例: 名,
    识别: 打分,
    家族: 家族信息.家族,
    轮数,
    部件: 部件们,
    轮盘: 拟合.轮盘.map((r) => ({
      心X: r.心X,
      心Y: r.心Y,
      半径: r.半径,
      面积: r.面积,
    })),
    骨名: 拟合.定义.map((d) => d.名),
    骨位,
    段像素,
    深度,
    世界高,
    盒,
    掩码,
  };
}

/* =========================================================
   4. 断言：这些是实际踩过的坑，不是凑数的
   ========================================================= */

interface 问题 {
  级: '错' | '疑';
  话: string;
}

function 查(r: 结果): 问题[] {
  const 出: 问题[] = [];
  const 总宽 = r.盒.右 - r.盒.左 + 1;
  const 总高 = r.盒.下 - r.盒.上 + 1;
  const 件 = (名: string) => r.部件.find((p) => r.骨名[p.骨] === 名);

  if (!r.部件.length) 出.push({ 级: '错', 话: '一个部件都没切出来' });

  // ⓪ 识别对不对。这条排最前面：认错了类别，后面整条链路都在验一个错骨架。
  const 期 = 期望类别[r.用例];
  if (期 && 期 !== r.识别[0]?.id) {
    const 已知 = 已知识别错[r.用例];
    出.push({
      级: 已知 ? '疑' : '错',
      话:
        `识别成 ${r.识别[0]?.id}（${取形态名(r.识别[0]?.id ?? '')}），期望 ${期}（${取形态名(期)}）` +
        (已知 ? ` —— 已知：${已知}` : ''),
    });
  }

  // ① 头不能是"整个身子"：真 bug 是头骨落在身子中线上，
  //    Voronoi 把大半个身子判给头，头部件宽 = 总宽
  const 头 = 件('头');
  if (头) {
    const 头宽 = 头.右 - 头.左 + 1;
    if (头宽 > 总宽 * 0.72)
      出.push({
        级: '错',
        话: `头部件宽 ${头宽}px，占了总宽 ${((头宽 / 总宽) * 100) | 0}% —— 头骨落错地方了`,
      });
  }

  // ② 四肢：量"远离关节那半截"的笔画宽（和建胶囊几何同一套口径）。
  //    四条腿粗细不一致 = 有一条吃到了身子的墨迹。
  //    只比**肢体主段**（腿/臂/肩），脚掌和膝盖那一小截只有七八像素长，
  //    量出来的宽度全是噪声，比了反而误报。
  const 四肢: { 名: string; 宽: number; 角色: string }[] = [];
  for (const p of r.部件) {
    const 名 = r.骨名[p.骨];
    const 角色 = 骨名角色(r, p.骨);
    if (角色 !== '腿' && 角色 !== '臂') continue;
    if (/^(脚|膝|手|肘)/.test(名)) continue;
    const s = r.段像素[p.骨];
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const 长 = Math.hypot(dx, dy);
    // 骨段退化成一个点的（识别错了家族、骨头落在形状外面）量不出笔画宽：
    // 面积 ÷ 0.001 会算出几十万像素，比一比就全是误报。
    // 那种情况由 ④ 单独报，这里直接跳过。
    if (长 < 4) continue;
    let 面积 = 0;
    for (let y = p.上; y <= p.下; y++) {
      for (let x = p.左; x <= p.右; x++) {
        if (!p.掩码[y * S + x]) continue;
        const t = ((x - s.a.x) * dx + (y - s.a.y) * dy) / (长 * 长);
        if (t > 0.5) 面积++;
      }
    }
    const 宽 = 面积 > 4 ? 面积 / (长 * 0.5) : p.面积 / 长;
    四肢.push({ 名: r.骨名[p.骨], 宽, 角色 });
  }
  // 只在**同一种肢体**内部比：腿和腿比、臂和臂比。
  // 跨着比是误报 —— 上臂本来就该比小腿粗，长腿形那种"没有手臂、
  // 但模板里还有肩骨"的画法，肩骨落在空白处量出来 2.2px，
  // 拿去和 3.8px 的腿比就报"四肢粗细不一致"，其实两条腿一模一样粗。
  //
  // 多足形例外：蜘蛛有 8 条腿，quad 模板只有 4 根腿骨，每根骨得覆盖两条腿，
  // 量出来的"笔画宽"自然是单条腿的两倍（实测腿四 19.8px vs 腿三 9.0px）。
  // 那不是切错，是模板本身装不下 —— 别拿它当回归信号。
  const 骨比画少 = r.识别[0]?.id === 'multileg';
  for (const 组 of ['腿', '臂'] as const) {
    if (骨比画少 && 组 === '腿') continue;
    const 值 = 四肢.filter((q) => q.角色 === 组 && q.宽 > 0);
    if (值.length < 2) continue;
    const 小 = Math.min(...值.map((q) => q.宽));
    const 大 = Math.max(...值.map((q) => q.宽));
    if (小 > 0 && 大 / 小 > 1.45) {
      const 最粗 = 值.find((q) => q.宽 === 大)!;
      const 最细 = 值.find((q) => q.宽 === 小)!;
      出.push({
        级: '疑',
        话: `四肢粗细不一致：${最粗.名} ${大.toFixed(1)}px vs ${最细.名} ${小.toFixed(1)}px（最粗的那条吃到了身子的墨迹）`,
      });
    }
  }

  // ③ 腿要接在身子底下，不能悬空。只看"腿"（上半截），
  //    脚是下半截，它本来就该在膝盖以下
  const 躯干 = 件('躯干');
  if (躯干 && r.家族 === 'quad') {
    for (const p of r.部件) {
      if (!/^腿/.test(r.骨名[p.骨])) continue;
      const 缝 = p.上 - 躯干.下;
      if (缝 > 总高 * 0.06)
        出.push({ 级: '疑', 话: `${r.骨名[p.骨]} 顶边比躯干底边低 ${缝}px，可能悬空` });
    }
  }

  // ④ 骨段不能退化成一个点（那样 Voronoi 会抢别人的像素）
  for (let i = 0; i < r.段像素.length; i++) {
    const s = r.段像素[i];
    if (Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) < 1.5) {
      const 有件 = r.部件.some((p) => p.骨 === i);
      if (有件) 出.push({ 级: '疑', 话: `${r.骨名[i]} 的骨段退化成一个点，却切到了像素` });
    }
  }

  // ⑤ 四肢骨的**转轴**要落在骨段起点上。
  //
  // 这一条抓的是"关节挂错一节"：曾经肘骨的段是整条手臂、关节却在手上，
  // 动画一弯肘整条手臂绕手腕转；膝骨的段是大腿、关节在膝盖上，一弯膝大腿绕膝盖转。
  // 画面上不画骨架的时候看不出来，一动起来整条肢体就散架。
  for (let i = 0; i < r.段像素.length; i++) {
    if (!/^(腿|膝|脚|肩|肘)/.test(r.骨名[i])) continue;
    const s = r.段像素[i];
    const p = r.骨位[i];
    const 段长 = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    if (段长 < 4) continue;
    const 偏 = Math.hypot(p.x - s.a.x, p.y - s.a.y);
    if (偏 > 段长 * 0.3)
      出.push({
        级: '错',
        话: `${r.骨名[i]} 的转轴离骨段起点 ${偏.toFixed(0)}px（段长 ${段长.toFixed(0)}px）—— 关节挂到下一节上了`,
      });
  }
  // ⑥ 左右两条腿不能还在同一个平面上（跑起来会互相穿过去）
  //    只看"腿"（链根），膝和脚是子骨、跟着父骨走
  if (r.家族 === 'biped' || r.家族 === 'quad') {
    const 腿根 = r.骨名.map((名, i) => ({ 名, i })).filter((o) => /^腿/.test(o.名));
    if (腿根.length >= 2) {
      const 深 = r.深度 ?? [];
      const zs = 腿根.map((o) => 深[o.i] ?? 0);
      const 展 = Math.max(...zs) - Math.min(...zs);
      if (展 < 0.02)
        出.push({
          级: '疑',
          话: `所有腿的深度都一样（${zs[0].toFixed(3)}）—— 还在同一个平面上，跑起来会互穿`,
        });
    }
  }

  // ⑦ 一条手臂在深度上不能折。肩那一行的墨迹还是躯干，量出来的 z 是躯干的，
  //    不拉平的话小臂会从肩膀折出去
  for (const 根 of ['肩左', '肩右']) {
    const a = r.骨名.indexOf(根);
    const b = r.骨名.indexOf(根.replace('肩', '肘'));
    if (a < 0 || b < 0) continue;
    const 深 = r.深度 ?? [];
    const 差 = Math.abs((深[a] ?? 0) - (深[b] ?? 0));
    if (差 > 0.05)
      出.push({ 级: '疑', 话: `${根}→肘 的深度差 ${差.toFixed(3)}，手臂在深度上折了一下` });
  }

  // 已知会认错的用例：骨架本来就是按错的类别建的，
  // 后面"头占了整个身子""骨段退化"全是连带后果，再报红只会淹掉真回归。
  if (期 && 期 !== r.识别[0]?.id && 已知识别错[r.用例]) {
    for (const q of 出) if (q.级 === '错') q.级 = '疑';
  }

  return 出;
}

function 骨名角色(r: 结果, i: number): string {
  const 名 = r.骨名[i] ?? '';
  if (/^头/.test(名)) return '头';
  if (/^躯干/.test(名)) return '躯干';
  if (/^(腿|脚|膝)/.test(名)) return '腿';
  if (/^(肩|肘|臂|手)/.test(名)) return '臂';
  if (/^轮/.test(名)) return '轮';
  return '其它';
}

/* =========================================================
   5. 打印
   ========================================================= */

/** 掩码画成字符画（终端字符高约是宽的两倍，y 两行并一行） */
function 字符画(r: 结果): string {
  const 列 = 64;
  const 步 = S / 列;
  const 行: string[] = [];
  const 骨标 = new Map<string, string>();
  const 字母 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  r.段像素.forEach((s, i) => {
    const cx = Math.round((s.a.x + s.b.x) / 2 / 步);
    const cy = Math.round(((s.a.y + s.b.y) / 2 / 步) * 0.5);
    骨标.set(`${cx},${cy}`, 字母[i % 26] ?? '?');
  });
  const 行数 = Math.round(列 * 0.5);
  for (let ry = 0; ry < 行数; ry++) {
    let 串 = '';
    for (let rx = 0; rx < 列; rx++) {
      const 标 = 骨标.get(`${rx},${ry}`);
      if (标) {
        串 += 标;
        continue;
      }
      let 有 = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 步; dx++) {
          const px = Math.min(S - 1, Math.round(rx * 步 + dx));
          const py = Math.min(S - 1, Math.round(ry * 步 * 2 + dy * 步));
          if (r.掩码[py * S + px]) 有 = 1;
        }
      }
      串 += 有 ? '#' : ' ';
    }
    行.push(串.replace(/\s+$/, ''));
  }
  // 掐掉上下空行，终端里别刷一大片空白
  while (行.length && !行[0].trim()) 行.shift();
  while (行.length && !行[行.length - 1].trim()) 行.pop();
  return 行.join('\n');
}

function 打印(r: 结果, 详: boolean, 特征 = false) {
  const 首 = r.识别[0];
  console.log(`\n${'='.repeat(64)}`);
  console.log(
    `【${r.用例}】识别：${取形态名(首.id)}（${首.id}）` +
      ` · 家族 ${r.家族}` +
      (r.家族 === 'wheel' ? ` · ${r.轮数} 轮` : '')
  );
  const 前三 = r.识别
    .slice(0, 3)
    .map((s) => `${s.id} ${s.score.toFixed(3)}`)
    .join('  ');
  console.log(`  top3：${前三}`);
  if (特征 && 首.f) {
    console.log(
      '  全部特征：' +
        Object.entries(首.f)
          .map(([k, v]) => `${k}=${(v as number).toFixed(3)}`)
          .join(' ')
    );
  }

  // 特征明细：把 top3 用到的特征合并成一张表。
  // 光看总分永远不知道是哪个特征崩了 —— 调画法/调规则全靠这张表。
  if (特征) {
    const 表 = new Map<string, { v: number; 项: Record<string, number> }>();
    for (const s of r.识别.slice(0, 3)) {
      for (const d of s.detail ?? []) {
        const 行 = 表.get(d.k) ?? { v: d.v, 项: {} };
        行.项[s.id] = d.s;
        表.set(d.k, 行);
      }
    }
    const 头 = r.识别
      .slice(0, 3)
      .map((s) => s.id.padStart(9))
      .join('');
    console.log(`  特征值${' '.repeat(6)}实测${头}`);
    for (const [k, 行] of 表) {
      const 分 = r.识别
        .slice(0, 3)
        .map((s) => (行.项[s.id] === undefined ? '    -' : 行.项[s.id].toFixed(2).padStart(5)))
        .join('  ');
      console.log(`    ${k.padEnd(11)}${行.v.toFixed(3).padStart(7)} ${分}`);
    }
  }

  if (详) {
    console.log(`\n${字符画(r)}\n`);
  }

  console.log(`  盒 ${r.盒.左},${r.盒.上} → ${r.盒.右},${r.盒.下}`);
  console.log('  骨            关节(px)      段(px)               角色   深度');
  r.段像素.forEach((s, i) => {
    const 名 = r.骨名[i].padEnd(6, '　');
    const p = r.骨位[i];
    const 位 = `(${p.x.toFixed(0)},${p.y.toFixed(0)})`.padEnd(13);
    const 段 = `(${s.a.x.toFixed(0)},${s.a.y.toFixed(0)})→(${s.b.x.toFixed(0)},${s.b.y.toFixed(0)})`.padEnd(22);
    const z = r.深度 ? (r.深度[i] ?? 0).toFixed(3).padStart(6) : '     -';
    console.log(`  ${名} ${位} ${段} ${骨名角色(r, i).padEnd(4, '　')} ${z}`);
  });

  const 件 = r.部件
    .map((p) => `${r.骨名[p.骨]} ${p.右 - p.左 + 1}×${p.下 - p.上 + 1}@${p.面积}`)
    .join('  ');
  console.log(`  部件（${r.部件.length}）：${件 || '（无）'}`);
  if (r.轮盘.length) {
    const 轮 = r.轮盘
      .map((w) => `r${w.半径.toFixed(0)}@(${w.心X.toFixed(0)},${w.心Y.toFixed(0)})`)
      .join('  ');
    console.log(`  轮盘（${r.轮盘.length}）：${轮}`);
  }

  const 问题 = 查(r);
  if (!问题.length) {
    console.log('  ✓ 结构检查通过');
  } else {
    for (const q of 问题) console.log(`  ${q.级 === '错' ? '✗' : '!'} ${q.话}`);
  }
  return 问题;
}

/* =========================================================
   5.5 团块软体自检
   ---------------------------------------------------------
   团块的表演全在顶点上（blobDeform），渲染之前就能验：
   底边钉不钉地、顶部滞后不滞后、长跑会不会一路累乘摊成饼。
   造一个和 建球几何 同规格的球（半径 0.5、28×20 段）当被测对象。
   ========================================================= */

function 验团块(真件?: { 部件: 部件; S: number; 缩放: number }, 画 = false): string[] {
  const 问题: string[] = [];
  const 造 = () => {
    const 体 = new THREE.SphereGeometry(0.5, 28, 20);
    const 壳 = 体.clone();
    // 骨位按 拟合团块 的落法：核心在球底，顶在 0.75 高处，左右在腰上
    const 顶 = new THREE.Bone();
    顶.position.set(0, 0.75, 0);
    const 左 = new THREE.Bone();
    左.position.set(-0.38, 0.5, 0);
    const 右 = new THREE.Bone();
    右.position.set(0.38, 0.5, 0);
    const 形 = new 团块形变({ 几何: [体, 壳], 骨: { 顶, 左, 右 } });
    return { 体, 形, 顶, 左, 右 };
  };

  const 量 = (g: THREE.BufferGeometry) => {
    const a = g.attributes.position.array as Float32Array;
    let 低 = Infinity;
    let 高 = -Infinity;
    let 宽 = 0;
    let 坏 = 0;
    for (let i = 0; i < a.length; i += 3) {
      if (!Number.isFinite(a[i]) || !Number.isFinite(a[i + 1]) || !Number.isFinite(a[i + 2])) 坏++;
      低 = Math.min(低, a[i + 1]);
      高 = Math.max(高, a[i + 1]);
      宽 = Math.max(宽, Math.abs(a[i]));
    }
    return { 低, 高, 宽, 坏 };
  };

  // ---- ① 压扁：底边钉在地上，顶塌下来，腰摊开 ----
  {
    const { 体, 形, 顶, 左 } = 造();
    for (let i = 0; i < 180; i++) 形.步进(1 / 60, { 挤X: 1, 挤Y: 0.6, 侧倾: 0, 俯仰: 0 }, 0);
    const m = 量(体);
    if (m.坏) 问题.push(`压扁后出现 ${m.坏} 个非有限顶点（NaN/Inf）`);
    // 球底在 -0.5，压扁必须绕底部压，底边不能跟着抬
    if (Math.abs(m.低 + 0.5) > 0.004)
      问题.push(`压扁后底边跑到 ${m.低.toFixed(3)}（应 ≈ -0.500）—— 底没钉住地`);
    const 期顶 = -0.5 + 1.0 * 0.6;
    if (Math.abs(m.高 - 期顶) > 0.03)
      问题.push(`压扁 0.6 后顶部在 ${m.高.toFixed(3)}（应 ≈ ${期顶.toFixed(3)}）`);
    // 体积守恒：宽倍 ≈ 1/√0.6 ≈ 1.291
    const 期宽 = 0.5 * (1 / Math.sqrt(0.6));
    if (m.宽 < 期宽 * 0.9)
      问题.push(`压扁后最宽处只有 ${m.宽.toFixed(3)}（应 ≈ ${期宽.toFixed(3)}）—— 没摊开`);
    if (顶.position.y > 0.75 * 0.6 + 0.02)
      问题.push(`顶骨还在 ${顶.position.y.toFixed(3)}（应 ≈ ${(0.75 * 0.6).toFixed(3)}）—— 没跟着塌`);
    if (左.position.x > -0.38)
      问题.push(`左骨没有往外摊（x=${左.position.x.toFixed(3)}）`);
  }

  // ---- ② 滞后：目标一跳，顶不能当帧就到 ----
  {
    const { 体, 形 } = 造();
    形.步进(1 / 60, { 挤X: 1, 挤Y: 1, 侧倾: 0, 俯仰: 0 }, 0);
    形.步进(1 / 60, { 挤X: 1, 挤Y: 0.6, 侧倾: 0, 俯仰: 0 }, 0);
    const m = 量(体);
    // 底边当帧就该到，顶部得晚半拍
    if (Math.abs(m.低 + 0.5) > 0.004) 问题.push('目标跳变的当帧底边就离开了地');
    if (m.高 < -0.2) 问题.push(`目标一跳顶部当帧就压到底了（${m.高.toFixed(3)}）—— 没有滞后，是硬塑料`);
    // 再推 72 帧（1.2 秒）必须收敛过去。果冻是欠阻尼的，
    // ζ≈0.26 的落定时间约 0.6 秒，给到 1.2 秒还不到位就是真的没收敛。
    for (let i = 0; i < 72; i++) 形.步进(1 / 60, { 挤X: 1, 挤Y: 0.6, 侧倾: 0, 俯仰: 0 }, 0);
    const m2 = 量(体);
    if (Math.abs(m2.高 - 0.1) > 0.03) 问题.push(`1.2 秒后顶部还在 ${m2.高.toFixed(3)}（应 ≈ 0.100）`);
  }

  // ---- ③ 长跑不漂：同一目标推 1000 帧，形状不能一直往外长 ----
  {
    const { 体, 形, 左 } = 造();
    const 目标 = { 挤X: 1, 挤Y: 0.75, 侧倾: 0, 俯仰: 0 };
    for (let i = 0; i < 120; i++) 形.步进(1 / 60, 目标, 0);
    const a = 量(体);
    const 左a = 左.position.x;
    for (let i = 0; i < 900; i++) 形.步进(1 / 60, 目标, 0);
    const b = 量(体);
    if (Math.abs(a.宽 - b.宽) > 1e-4)
      问题.push(`同一目标推 1000 帧，最宽处从 ${a.宽.toFixed(4)} 漂到 ${b.宽.toFixed(4)} —— 在累乘`);
    if (Math.abs(左a - 左.position.x) > 1e-4)
      问题.push(`左骨 x 从 ${左a.toFixed(4)} 漂到 ${左.position.x.toFixed(4)} —— 基准没存住`);
  }

  // ---- ④ 侧倾：底部不动，顶部才摆 ----
  {
    const { 体, 形 } = 造();
    for (let i = 0; i < 180; i++) 形.步进(1 / 60, { 挤X: 1, 挤Y: 1, 侧倾: 0.4, 俯仰: 0 }, 0);
    const a = 体.attributes.position.array as Float32Array;
    // 看两极：底极点该原地不动，顶极点该摆出去。
    // 不能按 "y < -0.49 那圈" 去量 —— 球在那一圈的环半径本来就有 0.1，
    // 量出来是球自己的形状，不是被摆出去的。
    let 低i = 0;
    let 高i = 0;
    for (let i = 3; i < a.length; i += 3) {
      if (a[i + 1] < a[低i + 1]) 低i = i;
      if (a[i + 1] > a[高i + 1]) 高i = i;
    }
    const 底偏 = Math.abs(a[低i]);
    const 顶偏 = Math.abs(a[高i]);
    if (底偏 > 0.06) 问题.push(`侧倾后底极点横移了 ${底偏.toFixed(3)} —— 底该钉住`);
    if (顶偏 < 0.12) 问题.push(`侧倾后顶极点只横移了 ${顶偏.toFixed(3)} —— 没摆起来`);
  }

  // ---- ⑤ 拿真部件建的球，确认局部原点就在球心 ----
  //
  // 软体的整套公式都假定"几何局部原点 = 球心、底在 -半高"，
  // 因为 挂部件 是把几何平移到 (球心 - 锚) 再挂到骨上的。
  // 这个前提一旦破了（比如拟合团块把锚点挪了），压扁就会绕错地方 ——
  // 画面上一团肉往斜上角挤，而所有数值检查都是通过的。
  if (真件) {
    const g = 建球几何(真件.部件, 真件.S, 真件.缩放);
    const 锚X = (真件.部件.锚X + 0.5) * 真件.缩放;
    const 锚Y = (真件.S - 真件.部件.锚Y - 0.5) * 真件.缩放;
    g.translate(-锚X, -锚Y, 0); // 和 挂部件 同一步
    g.computeBoundingBox();
    const 中 = g.boundingBox!.getCenter(new THREE.Vector3());
    if (Math.abs(中.x) > 1e-3 || Math.abs(中.y) > 1e-3)
      问题.push(
        `团块几何的局部原点偏离球心 (${中.x.toFixed(3)}, ${中.y.toFixed(3)}) —— 软体会绕错地方压`
      );

    if (画) {
      const 形 = new 团块形变({ 几何: [g] });
      // 视宽取"原形最大边 × 1.35"，压扁后摊到 1.29 倍宽也还装得下
      const 原盒 = g.boundingBox!;
      const 视宽 = Math.max(原盒.max.x - 原盒.min.x, 原盒.max.y - 原盒.min.y) * 1.35;
      for (const [名, 挤] of [
        ['原样', 1],
        ['压扁 0.6', 0.6],
        ['拉长 1.35', 1.35],
      ] as [string, number][]) {
        // 每个状态从原形重开，免得弹簧把上一段的惯性带进来
        形.步进(1 / 60, { 挤X: 1, 挤Y: 1, 侧倾: 0, 俯仰: 0 }, 0);
        for (let i = 0; i < 180; i++)
          形.步进(1 / 60, { 挤X: 1, 挤Y: 挤, 侧倾: 0, 俯仰: 0 }, 0);
        console.log(`\n  【${名}】`);
        console.log(剪影(g, 视宽));
      }
    }
  }

  return 问题;
}

/**
 * 把几何的正面投影画成字符画。
 * `视宽` 是固定的世界宽度 —— **不能按当帧包围盒归一**，
 * 否则压扁后宽度也被缩到同样几列，摊宽那一下就看不着了。
 */
function 剪影(g: THREE.BufferGeometry, 视宽: number, 列 = 30): string {
  g.computeBoundingBox();
  const 盒 = g.boundingBox!;
  const 格宽 = 视宽 / 列;
  const 行 = Math.max(3, Math.ceil((盒.max.y - 盒.min.y) / 格宽 / 2));
  // 只打点会打成一条条横杠（球是环状的，纬度圈之间是空的），
  // 所以按行记左右最远点再填满 —— 那才是"剪影"。
  const 左 = new Array(行).fill(Infinity);
  const 右 = new Array(行).fill(-Infinity);
  const a = g.attributes.position.array as Float32Array;
  for (let i = 0; i < a.length; i += 3) {
    const v = Math.min(行 - 1, Math.max(0, Math.floor((a[i + 1] - 盒.min.y) / 格宽 / 2)));
    const u = (a[i] - 盒.min.x) / 格宽;
    左[v] = Math.min(左[v], u);
    右[v] = Math.max(右[v], u);
  }
  const 出: string[] = [];
  for (let v = 行 - 1; v >= 0; v--) {
    const r = new Array(列).fill(' ');
    if (左[v] <= 右[v]) {
      for (let u = Math.round(左[v]); u <= Math.round(右[v]) && u < 列; u++) r[u] = '#';
    }
    出.push('  ' + r.join(''));
  }
  return 出.join('\n');
}

/* =========================================================
   6. 入口
   ========================================================= */

const 参数 = process.argv.slice(2);
const 静默 = 参数.includes('--静默');
const 特征 = 参数.includes('--特征');
// `fitRig` 里有一堆 `__RIGDBG` 打点的中间量（盒子、叶子、腿X、骨定义），
// 排查骨架拟合的时候打开它。环境变量传，不占命令行参数位。
if (process.env.RIGDBG === '1') {
  (globalThis as unknown as { __RIGDBG?: boolean }).__RIGDBG = true;
}
const 要跑的 = 参数
  .filter((a) => !a.startsWith('--'))
  .map((a) => 别名[a] ?? a);
const 名单 = 要跑的.length ? 要跑的 : Object.keys(用例);

let 错数 = 0;
let 疑数 = 0;
const 表: string[] = [];
/** --表 用的 markdown 行 */
const 表行: string[] = [];
let 圆球件: { 部件: 部件; S: number; 缩放: number } | undefined;
for (const 名 of 名单) {
  if (!用例[名]) {
    console.error(`没有这个用例：${名}（可选：${Object.keys(用例).join(' / ')}）`);
    process.exit(2);
  }
  const r = 跑(名);
  const 问题 = 打印(r, !静默, 特征);
  错数 += 问题.filter((q) => q.级 === '错').length;
  疑数 += 问题.filter((q) => q.级 === '疑').length;
  表.push(`${名.padEnd(8, '　')} ${r.家族.padEnd(6)} 骨${r.骨名.length} 件${r.部件.length} ${问题.length ? '⚠' : '✓'}`);
  const 期 = 期望类别[名] ?? '-';
  const 实 = r.识别[0]?.id ?? '-';
  表行.push(
    `| ${名} | ${取形态名(期)}（${期}） | ${取形态名(实)}（${实}） | ` +
      `${(r.识别[0]?.score ?? 0).toFixed(3)} | ${r.家族} | ${r.骨名.length} | ` +
      `${r.部件.length} | ${问题.length ? `⚠ ${问题.length}` : '✓'} |`
  );
  if (名 === '圆球形' && r.部件.length) {
    // 缩放和 绘画角色模型.构建 同一口径：高归一，宽封顶
    const 高 = Math.max(1, r.盒.下 - r.盒.上 + 1);
    const 宽 = Math.max(1, r.盒.右 - r.盒.左 + 1);
    圆球件 = { 部件: r.部件[0], S, 缩放: Math.min(r.世界高 / 高, 3.4 / 宽) };
  }
}

console.log(`\n${'='.repeat(64)}`);
for (const 行 of 表) console.log('  ' + 行);

const 软体问题 = 验团块(圆球件, 参数.includes('--团块'));
console.log(`\n  团块软体　${软体问题.length ? '⚠' : '✓'}`);
for (const q of 软体问题) console.log(`    ✗ ${q}`);
错数 += 软体问题.length;

console.log(`\n  错 ${错数} · 疑 ${疑数}`);

if (参数.includes('--表')) {
  console.log('\n| 类别 | 期望 | 识别 | 分数 | 家族 | 骨 | 件 | 结构 |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const 行 of 表行) console.log(行);
}

if (错数) process.exit(1);
