/**
 * 部件装配
 * ---------------------------------------------------------------
 * 2D 画不是一整张皮。玩家画的是一堆东西凑在一起：车壳、四个轮子、
 * 头、躯干、大腿、小腿、手掌、武器。这些东西在动画里必须**各自独立转动**，
 * 所以要先把它切开，一个部件挂一根骨，然后让骨头带着部件做刚体转动。
 *
 * 之前那版把整张画做成一张 SkinnedMesh 蒙在骨架上，是靠"权重"去拉扯顶点：
 * 轮子一转，周围那圈被分到轮子权重的肉就跟着被甩出去 —— 画面上就是撕裂。
 * 蒙皮适合"一整块连续的皮"，不适合"一堆零件"。
 *
 * 切法：离哪根骨最近就归哪根骨（骨段的 Voronoi 分割）。
 *   · 轮子先单独抠出来（按底部触点找），不参与距离分割，
 *     免得车轮和车身互相抢像素；
 *   · 每根骨只留自己那块的最大连通域，零散的边角料扔掉；
 *   · 厚度用**整张画**的距离场，不是部件自己的 ——
 *     这样部件在关节那一侧是满厚的，两个部件正好对上，不会缩成一个细腰。
 */
import * as THREE from 'three';
import { 找轮圈, 找底触点 } from './doodleClassifier.ts';

export interface 部件 {
  /** 挂在哪根骨上（骨架里的索引） */
  骨: number;
  /** 这个部件的像素（S×S） */
  掩码: Uint8Array;
  面积: number;
  /** 旋转锚点（世界坐标）：部件绕这里转，不是绕自己的质心 */
  锚X: number;
  锚Y: number;
  /** 包围盒（像素） */
  左: number;
  右: number;
  上: number;
  下: number;
}

function 点到段(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const L2 = vx * vx + vy * vy;
  let t = L2 > 1e-9 ? ((px - ax) * vx + (py - ay) * vy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/**
 * 带"越界罚分"的点到骨段距离 —— 分割部件用这一版。
 *
 * 光用点到段的距离，每根骨在自己的**两个端点**周围都有一片圆形势力范围：
 * 腿骨的起点在胯上，于是整个腰/胯那一片墨全被判给两条腿 ——
 * 实测长腿形那张画，y=90 那一行是一整块 82 宽的墨（画上就是腰），
 * 躯干只量到 30 宽，剩下 50 全成了大腿；生成出来是"细杆上身 + 两条肥腿"。
 *
 * 罚分 = 沿骨轴方向**超出端点多少像素**。像素在骨段的正上方/正下方时，
 * 到腿骨的距离会加上"高出胯多少"，腿就抢不到腰了；
 * 而真正的腿上，超界是 0，距离一点没变。
 *
 * 这相当于把骨头从"圆头胶囊"换成"平头柱"，Voronoi 的边界跟人的直觉一致。
 */
function 点到段罚(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const L2 = vx * vx + vy * vy;
  let t = L2 > 1e-9 ? ((px - ax) * vx + (py - ay) * vy) / L2 : 0;
  const 出 = t < 0 ? -t : t > 1 ? t - 1 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t)) + 出 * Math.sqrt(L2) * 罚分;
}

/**
 * 越界罚分的强度。
 *
 * 1 = 完全按"平头柱"算（超出去多少就加多少）。实测太狠：矮胖的四足
 * （蛙形）腿本来就短，身子又宽，腿一被削，四条腿的粗细差得更大
 *（`check:rig` 的"四肢粗细不一致"会响）。
 *
 * 0.5 = 超出去的那一段按"横向距离的一半"计，相当于把骨头的端点
 * 从"圆头"收到"半圆头" —— 腰/胯那一片墨腿骨抢不走了，而矮胖形状
 * 也不至于被削过头。回归：`check:rig` 错 0 · 疑 1（精灵形兜底，已知）。
 */
const 罚分 = 0.5;

/**
 * 找轮子：底部触点 + 按轮数补切。
 *
 * 轮子挨在一起的时候（手绘很常见，四个轮子糊成一条底边），
 * 底部触点是连成一段的，直接当成一个大轮子就会把整张画吞掉。
 * 所以段数不够就反复把最宽的那段对半切，直到够数。
 */
export function 找轮子(掩码: Uint8Array, S: number, 轮数: number) {
  let 段们 = 找底触点(掩码, S);
  if (!段们.length) return [];
  let 保护 = 0;
  while (段们.length < 轮数 && 保护++ < 8) {
    段们.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));
    const 宽 = 段们[0];
    const 中 = Math.round((宽.x0 + 宽.x1) / 2);
    if (中 <= 宽.x0 || 中 >= 宽.x1) break;
    段们.shift();
    段们.push({ x0: 宽.x0, x1: 中, 底Y: 宽.底Y, 心X: (宽.x0 + 中) / 2 });
    段们.push({ x0: 中 + 1, x1: 宽.x1, 底Y: 宽.底Y, 心X: (中 + 1 + 宽.x1) / 2 });
  }
  if (段们.length > 轮数) {
    段们 = 段们.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0)).slice(0, 轮数);
  }
  return 段们.sort((a, b) => a.心X - b.心X);
}


export interface 轮盘 {
  掩码: Uint8Array;
  面积: number;
  心X: number;
  心Y: number;
  /** 外径（像素）：圆心到轮圈外沿 */
  半径: number;
}

/** 从圆心朝 16 个方向走到墨迹的尽头，取中位数当外径 —— 单个方向会撞进车身 */
function 轮外径(掩码: Uint8Array, S: number, cx: number, cy: number) {
  const 长: number[] = [];
  for (let d = 0; d < 16; d++) {
    const a = (d / 16) * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    let 最后 = 0;
    for (let t = 1; t < S * 0.4; t += 1) {
      const x = Math.round(cx + dx * t), y = Math.round(cy + dy * t);
      if (x < 0 || y < 0 || x >= S || y >= S) break;
      if (掩码[y * S + x]) 最后 = t;
    }
    长.push(最后);
  }
  长.sort((a, b) => a - b);
  // 取 25% 分位而不是中位数：轮子贴着车身时，朝车身那半个方向的射线
  // 会一路扎进车壳里，数值很大；靠下的方向才是轮圈真正的外沿。
  return 长[3] ?? 0;
}

/**
 * 把轮子从画里抠出来。
 *
 * 优先按"画出来的圆环"找：机动车的轮子分前后两排，后排比前排高、
 * 画得也小，靠底部触点是找不到的，只有环能找。
 * 环没画出来（涂成一坨）才退回底部触点。
 *
 * 抠出来的像素记在 `已占` 里，后面切部件时不再分给车身 ——
 * 车轮必须是一个独立部件，否则一转就把车身撕开。
 */
export function 抠轮子(掩码: Uint8Array, S: number, 轮数: number) {
  const 已占 = new Uint8Array(S * S);
  const 盘们: 轮盘[] = [];
  const 抠 = (心X: number, 心Y: number, R: number) => {
    const 盘 = new Uint8Array(S * S);
    let 面积 = 0;
    for (let y = Math.max(0, Math.floor(心Y - R)); y <= Math.min(S - 1, Math.ceil(心Y + R)); y++) {
      for (let x = Math.max(0, Math.floor(心X - R)); x <= Math.min(S - 1, Math.ceil(心X + R)); x++) {
        if ((x - 心X) ** 2 + (y - 心Y) ** 2 > R * R) continue;
        const i = y * S + x;
        if (!掩码[i]) continue;
        盘[i] = 1;
        已占[i] = 1;
        面积++;
      }
    }
    if (面积 > 0) 盘们.push({ 掩码: 盘, 面积, 心X, 心Y, 半径: R });
  };

  // 墨迹最低点：轮子必须踩到这儿
  let 最低 = -1;
  for (let y = S - 1; y >= 0 && 最低 < 0; y--) {
    for (let x = 0; x < S; x++) {
      if (掩码[y * S + x]) {
        最低 = y;
        break;
      }
    }
  }

  const 用环 = () => {
    const 圈们 = 找轮圈(掩码, S, S);
    if (圈们.length < 2) return false;
    for (const c of 圈们.slice(0, 轮数)) {
      const 外 = 轮外径(掩码, S, c.cx, c.cy) || c.r * 1.6;
      抠(c.cx, c.cy, Math.min(S * 0.25, Math.max(外 + 2, c.r * 1.3)));
    }
    // 找环有时候找到的是车身与轮子之间夹出来的空腔（那种"轮子"悬在半空）。
    // 真轮子一定踩在地上：至少要有一个圆盘盖到墨迹的最低处附近。
    let 踩地 = false;
    for (const d of 盘们) if (d.心Y + d.半径 >= 最低 - S * 0.04) 踩地 = true;
    if (踩地) return true;
    盘们.length = 0;
    已占.fill(0);
    return false;
  };

  if (!用环()) {
    // 底边本来就已经分成好几段 = 画上确实有好几个轮子，别再去切它；
    // 糊成一两段（细车身把两个轮子的底边连成一条）才按分类器给的轮数补切。
    //
    // 这里以前是 `找轮子(掩码, S, 4)` 写死 4：摩托那种"细车身 + 两个大轮"
    // 底边连成一条，就被对半切两次切成 4 个假轮（r24 均匀排开，
    // 真轮子在两端），画出来一台车四个轮子。
    const 底段 = 找底触点(掩码, S).length;
    const 切到 = 底段 >= 3 ? Math.min(4, 底段) : 轮数;
    for (const 段 of 找轮子(掩码, S, 切到)) {
      const r = Math.max(2, (段.x1 - 段.x0 + 1) / 2);
      抠(段.心X, 段.底Y - r, r * 1.15);
    }
  }
  return { 盘们, 已占 };
}

/** 4 邻域连通域，返回每个连通块的像素下标数组 */
function 连通块(掩码: Uint8Array, S: number) {
  const 见 = new Uint8Array(S * S);
  const 块: number[][] = [];
  const 栈: number[] = [];
  for (let i0 = 0; i0 < S * S; i0++) {
    if (!掩码[i0] || 见[i0]) continue;
    const 组: number[] = [];
    见[i0] = 1;
    栈.push(i0);
    while (栈.length) {
      const i = 栈.pop()!;
      组.push(i);
      const x = i % S;
      const y = (i / S) | 0;
      if (x > 0 && 掩码[i - 1] && !见[i - 1]) {
        见[i - 1] = 1;
        栈.push(i - 1);
      }
      if (x < S - 1 && 掩码[i + 1] && !见[i + 1]) {
        见[i + 1] = 1;
        栈.push(i + 1);
      }
      if (y > 0 && 掩码[i - S] && !见[i - S]) {
        见[i - S] = 1;
        栈.push(i - S);
      }
      if (y < S - 1 && 掩码[i + S] && !见[i + S]) {
        见[i + S] = 1;
        栈.push(i + S);
      }
    }
    块.push(组);
  }
  return 块;
}

/**
 * 把墨迹切成部件。
 * @param 骨段像素  骨段坐标已经换算到像素空间（不是世界坐标）
 * @param 排除骨    不参与分割的骨（轮子骨：它们有自己的抠图流程）
 * @param 已占      已经被别的流程占掉的像素（轮子）
 */
export function 分割部件(
  掩码: Uint8Array,
  S: number,
  骨段像素: { a: { x: number; y: number }; b: { x: number; y: number } }[],
  排除骨: number[],
  已占: Uint8Array,
  最小面积: number,
  /**
   * 强制归属：`{ 骨, 核, 场 }`。`核` 里的像素**必须**归这根骨，不参与最近骨段的竞争；
   * `场` 是核的距离场，核外面的像素拿"离核几像素"和"离骨几像素"一起比。
   *
   * 用来治"手臂抢走身子"：Voronoi 按"离哪根骨段近"切，可躯干骨是一条细线，
   * 手臂骨是从肩往外伸的一段 —— 手一举起来贴近身子，整条侧腰就比中线
   * 更靠近肩骨。03 长腿形实测肩左切走 44×54@1296 一条（顺左侧吃到胯），
   * 主色被算成身子的黄，生成出来胳膊下面挂一只黄靴子。
   */
  强制?: { 骨: number; 核: Uint8Array; 场?: Int32Array }
): 部件[] {
  const 排除 = new Set(排除骨);
  const 可选: number[] = [];
  for (let j = 0; j < 骨段像素.length; j++) {
    if (排除.has(j)) continue;
    const s = 骨段像素[j];
    // 退化成一个点的骨段不参与分割。
    //
    // 这种骨是怎么来的：家族模板给了固定数量的骨（quad 永远 4 条腿、
    // biped 永远两条臂），但画上并没有那么多 —— 侧视的青蛙只看得见
    // 两条腿，独腿的持械形只有一条臂。`fitRig` 把多余的骨收到躯干中心，
    // 长度归零。
    //
    // 零长度的骨没有方向、没有长度，不可能对应一个部件。可它离躯干中心
    // 最近，Voronoi 照样会给它切走一圈像素：实测蛙形的 `腿三` 因此拿到
    // 18px 宽的一条身子（"腿三 18.3px vs 腿四 5.0px"就是这么来的），
    // 持械形的 `肩左` 也切到一小块。这些像素本来就该归躯干。
    if (Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) < 1) continue;
    可选.push(j);
  }
  if (!可选.length) return [];

  // ---- 1. 每个墨迹像素归给最近的那根骨 ----
  const 归属 = new Int16Array(S * S).fill(-1);
  const 桶 = new Map<number, Uint8Array>();
  for (const j of 可选) 桶.set(j, new Uint8Array(S * S));
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      if (!掩码[i] || 已占[i]) continue;
      const 强桶 = 强制 && 强制.核[i] ? 桶.get(强制.骨) : undefined;
      if (强桶) {
        归属[i] = 强制!.骨;
        强桶[i] = 1;
        continue;
      }
      let 最近 = Infinity;
      let 谁 = 可选[0];
      for (const j of 可选) {
        // 强制骨单独按"离核多远"算（见下面的 `核距`），不参与骨段竞争
        if (强制 && j === 强制.骨) continue;
        const s = 骨段像素[j];
        const d = 点到段罚(x + 0.5, y + 0.5, s.a.x, s.a.y, s.b.x, s.b.y);
        if (d < 最近) {
          最近 = d;
          谁 = j;
        }
      }
      // 离身子填充色比离任何一根骨都近 → 归躯干。
      //
      // 身子两侧那圈勾边离填充色只有两三像素，而手臂骨离它有十几像素，
      // 于是勾边跟着躯干走，手臂只剩自己伸出去那截笔画。
      if (强制?.场 && 桶.has(强制.骨)) {
        const 核距 = 强制.场[i];
        if (核距 < 最近) {
          最近 = 核距;
          谁 = 强制.骨;
        }
      }
      归属[i] = 谁;
      桶.get(谁)![i] = 1;
    }
  }

  // ---- 2. 每根骨只留最大连通块，零散的边角料扔掉 ----
  const 部件们: 部件[] = [];
  for (const j of 可选) {
    const 原 = 桶.get(j)!;
    let 有 = false;
    for (let i = 0; i < S * S; i++) {
      if (原[i]) {
        有 = true;
        break;
      }
    }
    if (!有) continue;
    const 块 = 连通块(原, S);
    块.sort((a, b) => b.length - a.length);
    const 主 = 块[0];
    if (主.length < 最小面积) continue;
    const 掩 = new Uint8Array(S * S);
    let 和X = 0, 和Y = 0, 左 = S, 右 = -1, 上 = S, 下 = -1;
    for (const i of 主) {
      掩[i] = 1;
      const x = i % S;
      const y = (i / S) | 0;
      和X += x;
      和Y += y;
      if (x < 左) 左 = x;
      if (x > 右) 右 = x;
      if (y < 上) 上 = y;
      if (y > 下) 下 = y;
    }
    const 段 = 骨段像素[j];
    部件们.push({
      骨: j,
      掩码: 掩,
      面积: 主.length,
      锚X: (段.a.x + 段.b.x) / 2,
      锚Y: (段.a.y + 段.b.y) / 2,
      左,
      右,
      上,
      下,
    });
    void 和X;
    void 和Y;
  }
  return 部件们;
}

/**
 * 一个部件 → 一块网格（像素栅格挤出，边界处厚度收到 0 自然闭合）。
 * 厚度取**整张画**的距离场：关节那一侧是满厚的，两个部件正好对上。
 */
export function 建部件几何(
  部件: 部件,
  S: number,
  全局距离: Float32Array,
  缩放: number,
  最大厚: number,
  /** 半厚 = 系数 × 部件短边。0.34 是薄板（四肢、车壳），0.5 是实心球 */
  厚系数 = 0.34
): THREE.BufferGeometry {
  const gw = 部件.右 - 部件.左 + 1;
  const gh = 部件.下 - 部件.上 + 1;
  // 厚度上限按部件自己的尺寸收一收：轮子直径 50px 却挤出 0.6 的厚度，
  // 出来就是个球，不像轮子。薄片状的东西应该薄。
  const 薄 = Math.min(最大厚, 厚系数 * Math.min(gw, gh) * 缩放);
  const 顶点: number[] = [];
  const 法线: number[] = [];
  const uv: number[] = [];
  const 厚表: number[] = [];
  const 位X: number[] = [];
  const 位Y: number[] = [];

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const px = 部件.左 + gx;
      const py = 部件.上 + gy;
      const i = py * S + px;
      // 厚度：边缘 2.5px 内收到 0（这样前后两层在轮廓处正好合上，不会露出侧壁），
      // 里面直接给满厚。
      //
      // 以前是"按距离线性加厚"（0.55 * 距离），结果车壳这种大块方形被挤成了
      // 一个枕头 —— 中间厚、四周薄，看着像面团。方块就该是平的，
      // 厚度只跟部件尺寸有关，跟"离边缘多远"无关。
      //
      // 但**不能真的收到 0**：前后两层在轮廓处重合，深度缓冲分不出谁在前，
      // 就会沿边缘抖出一圈斑马纹（大块车壳上最明显）。留一截底厚，
      // 两层永远分开 —— 反正现在有侧壁兜着，边上不会露缝。
      //
      // 收边宽度只给 1.2px、底厚只留 1.5%：
      //
      // 侧壁是**一格一格**拼出来的，斜边就是一条像素阶梯 —— 底厚越大，
      // 每一级台阶的立面越高，斜边侧面就显出一条条平行的明暗条纹（车壳上
      // 最明显，像瓦楞板）。底厚压到 1.5%，立面矮到看不见，台阶就退化成
      // 一条细缝，被描边盖住；同时两层仍然分开，不会 z-fighting。
      const e = Math.min(1, 全局距离[i] / 1.2);
      const h = 部件.掩码[i] ? 薄 * (0.015 + 0.985 * e * e * (3 - 2 * e)) : 0;
      厚表.push(h);
      位X.push((px + 0.5) * 缩放);
      位Y.push((S - py - 0.5) * 缩放);
    }
  }

  for (let 层 = 0; 层 < 2; 层++) {
    const 符号 = 层 === 0 ? 1 : -1;
    for (let k = 0; k < gw * gh; k++) {
      顶点.push(位X[k], 位Y[k], 符号 * 厚表[k]);
      法线.push(0, 0, 符号);
      uv.push(位X[k] / (S * 缩放), 1 - 位Y[k] / (S * 缩放));
    }
  }

  const 每层 = gw * gh;
  const 索引: number[] = [];
  const 加面 = (a: number, b: number, c: number, d: number) => {
    索引.push(a, b, c, a, c, d);
  };
  for (let gy = 0; gy < gh - 1; gy++) {
    for (let gx = 0; gx < gw - 1; gx++) {
      const px = 部件.左 + gx;
      const py = 部件.上 + gy;
      if (!部件.掩码[py * S + px]) continue;
      const a = gy * gw + gx;
      const b = a + 1;
      const c = a + gw + 1;
      const d = a + gw;
      // 图像 y 向下、世界 y 向上，绕序要反着写
      加面(a, d, c, b);
      加面(每层 + a, 每层 + b, 每层 + c, 每层 + d);
    }
  }

  // ---- 侧壁：沿部件轮廓把前后两层缝起来 ----
  //
  // 以前没有侧壁，靠"边缘厚度收到 0"让前后两层在轮廓处自己合上。可只要
  // 边缘留了一点厚度（不留就会 z-fighting，见上），两层之间就裂出一道缝，
  // 从正面稍微偏一点看过去就是**一排能看穿的锯齿**（车壳、翅膀那种大块
  // 平面最明显，因为它一整条轮廓都是缝）。
  //
  // 补上侧壁，部件就是一个封闭实体：怎么转都看不到里面，描边壳也能正常
  // 沿轮廓外扩。侧壁顶点单独生成，不跟面网格共用 —— 共用要处理"最后一列
  // 没有右邻点"的越界，而侧壁本来就是一条窄边，法线不焊接看不出来。
  const 在部件 = (px: number, py: number) => {
    if (px < 部件.左 || px > 部件.右 || py < 部件.上 || py > 部件.下) return false;
    return !!部件.掩码[py * S + px];
  };
  const 角X = (gx: number) => (部件.左 + gx + 0.5) * 缩放;
  const 角Y = (gy: number) => (S - 部件.上 - gy - 0.5) * 缩放;
  // p1 → p2 是这条边在画面上从左到右（或从上到下）的两个角，
  // 顺序要"从外面看逆时针"，法线才朝外。
  const 加墙 = (x1: number, y1: number, x2: number, y2: number, h: number) => {
    const 起 = 顶点.length / 3;
    for (const 符号 of [1, -1]) {
      顶点.push(x1, y1, 符号 * h, x2, y2, 符号 * h);
      法线.push(0, 0, 符号, 0, 0, 符号);
      uv.push(x1 / (S * 缩放), 1 - y1 / (S * 缩放), x2 / (S * 缩放), 1 - y2 / (S * 缩放));
    }
    // 前层 0/1、后层 2/3
    索引.push(起, 起 + 1, 起 + 3, 起, 起 + 3, 起 + 2);
  };
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const px = 部件.左 + gx;
      const py = 部件.上 + gy;
      const i = py * S + px;
      if (!部件.掩码[i]) continue;
      const h = 厚表[gy * gw + gx];
      const x0 = 角X(gx);
      const x1 = 角X(gx + 1);
      const y0 = 角Y(gy);
      const y1 = 角Y(gy + 1);
      if (!在部件(px - 1, py)) 加墙(x0, y1, x0, y0, h); // 左壁朝 -x
      if (!在部件(px + 1, py)) 加墙(x1, y0, x1, y1, h); // 右壁朝 +x
      if (!在部件(px, py - 1)) 加墙(x0, y0, x1, y0, h); // 上壁朝 +y
      if (!在部件(px, py + 1)) 加墙(x1, y1, x0, y1, h); // 下壁朝 -y
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(顶点, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(法线, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 掩码 → 若干条闭合轮廓环（格点坐标，y 向下）。
 *
 * 不用"细化 + 描点"，而是**沿格子的边**走：每个掩码像素的四条边里，
 * 邻居不在掩码里的那条就是边界，把所有这些有向边首尾相连就成环。
 * 好处是绝对闭合、不会漏角，孔（车窗、空心轮圈）也自然是一条独立的环。
 */
function 追环(掩码: Uint8Array, S: number): { x: number; y: number }[][] {
  const 在 = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < S && y < S && !!掩码[y * S + x];
  const W = S + 1;
  const 出 = new Map<number, number[]>();
  const 加 = (ax: number, ay: number, bx: number, by: number) => {
    const ka = ay * W + ax;
    const kb = by * W + bx;
    const l = 出.get(ka);
    if (l) l.push(kb);
    else 出.set(ka, [kb]);
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (!掩码[y * S + x]) continue;
      // 方向：掩码在左手里侧，绕出来是一条闭合环
      if (!在(x, y - 1)) 加(x, y, x + 1, y);
      if (!在(x + 1, y)) 加(x + 1, y, x + 1, y + 1);
      if (!在(x, y + 1)) 加(x + 1, y + 1, x, y + 1);
      if (!在(x - 1, y)) 加(x, y + 1, x, y);
    }
  }
  const 环们: { x: number; y: number }[][] = [];
  for (const [起, 目标们] of 出) {
    while (目标们.length) {
      const 环: { x: number; y: number }[] = [];
      let 当前 = 起;
      let 下一步 = 目标们.shift()!;
      let 保护 = 0;
      while (保护++ < 200000) {
        环.push({ x: 当前 % W, y: (当前 / W) | 0 });
        if (下一步 === 起) break;
        const 列表 = 出.get(下一步);
        if (!列表 || !列表.length) break;
        当前 = 下一步;
        下一步 = 列表.shift()!;
      }
      if (环.length > 2) 环们.push(环);
    }
  }
  return 环们;
}

function 环面积(环: { x: number; y: number }[]) {
  let s = 0;
  for (let i = 0, n = 环.length; i < n; i++) {
    const a = 环[i];
    const b = 环[(i + 1) % n];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Douglas-Peucker，闭合环版本：先取离起点最远的那点，切成两条开链各跑一遍 */
function 简化环(环: { x: number; y: number }[], 容差: number): { x: number; y: number }[] {
  const n = 环.length;
  if (n < 4) return 环;
  const 距 = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const L2 = vx * vx + vy * vy;
    if (L2 < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
    let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
  };
  const 开链 = (点: { x: number; y: number }[]) => {
    const 留 = new Uint8Array(点.length);
    留[0] = 1;
    留[点.length - 1] = 1;
    const 栈: [number, number][] = [[0, 点.length - 1]];
    while (栈.length) {
      const [i0, i1] = 栈.pop()!;
      let 最远 = -1;
      let 谁 = -1;
      for (let i = i0 + 1; i < i1; i++) {
        const d = 距(点[i], 点[i0], 点[i1]);
        if (d > 最远) {
          最远 = d;
          谁 = i;
        }
      }
      if (谁 > 0 && 最远 > 容差) {
        留[谁] = 1;
        栈.push([i0, 谁], [谁, i1]);
      }
    }
    return 点.filter((_, i) => 留[i]);
  };
  // 找离 环[0] 最远的点
  let 远 = 0;
  let 远I = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(环[i].x - 环[0].x, 环[i].y - 环[0].y);
    if (d > 远) {
      远 = d;
      远I = i;
    }
  }
  if (远I < 2) return 环;
  const 前半 = 开链(环.slice(0, 远I + 1));
  const 后半 = 开链([...环.slice(远I), 环[0]]);
  return [...前半.slice(0, -1), ...后半.slice(0, -1)];
}

/**
 * 像素挤出 → **轮廓多边形挤出**。
 *
 * 为什么换掉像素挤出：挤出是"一格一格的柱体拼起来"，轮廓在像素空间只有
 * 五十来像素宽的时候，斜边就是一条条平行的台阶。正面看还行，一转 3/4
 * 视角整辆车变成一张瓦楞纸板 —— 每一级台阶的立面都反一次光。
 *
 * 现在先把轮廓追成多边形、DP 简化掉共线的点，再用 ExtrudeGeometry 加一圈
 * 小倒角。斜的还是斜的，圆的是多边形近似的圆，侧面是平的。
 */
export function 建轮廓几何(
  部件: 部件,
  S: number,
  缩放: number,
  厚: number,
  /** 简化容差（像素）。默认 1.6；形体越大给得越大，否则斜边还是一格一格 */
  容差 = 1.6
): THREE.BufferGeometry | null {
  const 环们 = 追环(部件.掩码, S);
  if (!环们.length) return null;
  // 面积最大的那条是外轮廓，其余当孔（车窗、轮圈内孔）
  环们.sort((a, b) => Math.abs(环面积(b)) - Math.abs(环面积(a)));
  const 到世界 = (p: { x: number; y: number }) =>
    new THREE.Vector2(p.x * 缩放, (S - p.y) * 缩放);
  // 容差默认 1.6px：格子边追出来的轮廓，斜边上每一格都有一个直角小凸起，
  // 容差太小这些凸起全留着，看着还是锯齿。1.6 能把斜边拉直、圆保留成多边形。
  const 外 = 简化环(环们[0], 容差).map(到世界);
  if (外.length < 3) return null;
  const shape = new THREE.Shape(外);
  for (let i = 1; i < 环们.length; i++) {
    const 孔 = 简化环(环们[i], 容差).map(到世界);
    // 太小的环是抗锯齿毛刺，别当孔
    if (孔.length >= 3 && Math.abs(环面积(环们[i])) > 6) shape.holes.push(new THREE.Path(孔));
  }
  const 倒角 = Math.min(厚 * 0.22, 缩放 * 3);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-3, 厚 - 倒角 * 2),
    bevelEnabled: 倒角 > 1e-4,
    bevelThickness: 倒角,
    bevelSize: 倒角,
    bevelSegments: 2,
    curveSegments: 5,
  });
  // ExtrudeGeometry 从 z=0 往 +z 长，挪回居中
  geo.translate(0, 0, -厚 / 2 + 倒角);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 轮子 → 圆柱。
 *
 * 轮子是唯一一个"玩家一定画成正圆"的东西，按轮廓挤出会得到一个多边形，
 * 而且空心圆还会被掏成环（看起来是个甜甜圈立在车上）。
 * 直接给一个圆柱：外径照画量的，厚度按车身比例。
 */
export function 建轮几何(
  盘: { 心X: number; 心Y: number; 半径: number },
  S: number,
  缩放: number,
  厚: number
): THREE.BufferGeometry {
  // 0.9：`轮外径` 取的是 25% 分位，本来略偏大，再乘 0.9 才跟画里那个轮子对得上
  const r = Math.max(1e-3, 盘.半径 * 缩放 * 0.9);
  const geo = new THREE.CylinderGeometry(r, r, Math.max(1e-3, 厚), 30, 1, false);
  // 圆柱默认沿 +Y，轮盘是朝观众（+Z）的，绕 X 转 90°
  geo.rotateX(Math.PI / 2);
  geo.translate((盘.心X + 0.5) * 缩放, (S - 盘.心Y - 0.5) * 缩放, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 这块部件是不是"一个球"。
 * 判据：包围盒接近正方 + 填充率在圆和方之间。
 *   圆 ≈ 0.785，方块 ≈ 1.0，竖长条（圆柱形角色）宽高比就不对。
 */
/**
 * 像拳头吗 —— 比 `像球` 松得多。
 *
 * 拳头在画上就是一小坨黑，可它在 Voronoi 里常常被剑/手臂切掉一块，
 * 剩下的是一条斜着的细条（07 手右 23×27 只有 33% 填充）。按 `像球`
 * 判 false，走锥体放样，出来是一片斜插的板子，外面再套一圈描边壳 ——
 * 看着就是一只黑甜甜圈套在剑上。
 *
 * 拳头不需要还原轮廓，是个球就够了，所以只要够方、不太空就判成拳球。
 */
export function 像拳(部件: 部件): boolean {
  const gw = 部件.右 - 部件.左 + 1;
  const gh = 部件.下 - 部件.上 + 1;
  if (!gw || !gh) return false;
  const asp = gw / gh;
  if (asp < 0.6 || asp > 1.7) return false;
  return 部件.面积 / (gw * gh) >= 0.22;
}

/**
 * 每一行"包住中线的那一段"的宽度。
 *
 * 为什么要挑这一段：团块两侧的胳膊/脚和身子是连着的，整行的首尾会被它们
 * 拉出去（05 圆柱形包围盒 222 宽，可罐子本身只有 150）。包住中线的那一段
 * 才是身子自己。
 */
function 中段宽们(部件: 部件, S: number): number[] {
  const 中 = Math.round((部件.左 + 部件.右) / 2);
  const 宽们: number[] = [];
  for (let y = 部件.上; y <= 部件.下; y++) {
    let a = -1;
    let b = -1;
    let 中段 = -1;
    for (let x = 部件.左; x <= 部件.右 + 1; x++) {
      const 有 = x <= 部件.右 && 部件.掩码[y * S + x];
      if (有) {
        if (a < 0) a = x;
        b = x;
      } else if (a >= 0) {
        if (a <= 中 && 中 <= b) {
          中段 = b - a + 1;
          break;
        }
        a = -1;
        b = -1;
      }
    }
    if (中段 < 0) continue;
    宽们.push(中段);
  }
  return 宽们;
}

/** 身子自己的半宽（不含两侧胳膊）—— 做圆柱时的半径 */
export function 剖面半宽(部件: 部件, S: number): number {
  const 宽们 = 中段宽们(部件, S);
  if (!宽们.length) return Math.max(1, (部件.右 - 部件.左 + 1) / 2);
  return Math.max(1, Math.max(...宽们) / 2);
}

/**
 * 方度：0 = 圆，1 = 直筒（圆柱/罐子）。
 *
 * 团块家族整团挂核心骨走"一个球"，可 05 圆柱形画的是一只罐子 ——
 * 渲出来是个正球，跟画完全不是一回事。
 * 判据：正圆的宽度剖面是 √(1-u²)，几乎没几行一样宽；罐子从顶到底一个宽度。
 * 数"和中位宽度相差不超过最大宽 3% 的行占多少"。
 * 实测：圆球 0.00、史莱姆 0.00、罐子 0.76。
 */
export function 方度(部件: 部件, S: number): number {
  const 宽们 = 中段宽们(部件, S);
  if (宽们.length < 6) return 0;
  const 最大 = Math.max(...宽们);
  const 排 = 宽们.slice().sort((a, b) => a - b);
  const 中位 = 排[Math.floor(排.length / 2)];
  const 平 = 宽们.filter((w) => Math.abs(w - 中位) <= 最大 * 0.03).length / 宽们.length;
  return Math.max(0, Math.min(1, (平 - 0.25) / 0.35));
}

export function 像球(部件: 部件, S: number): boolean {
  const gw = 部件.右 - 部件.左 + 1;
  const gh = 部件.下 - 部件.上 + 1;
  if (!gw || !gh) return false;
  const asp = gw / gh;
  if (asp < 0.82 || asp > 1.22) return false;
  const 填充 = 实心面积(部件, S) / (gw * gh);
  return 填充 > 0.62 && 填充 < 0.92;
}

/**
 * 部件的实心面积：把内部空洞也算上。
 *
 * 画上剑从拳头里穿过去，拳头那一圈黑描边在 Voronoi 里就是一个**环**。
 * 面积只算环本身，包围盒填充率 0.44，`像球` 判 false，于是走锥体放样，
 * 出来是一只黑甜甜圈套在剑上（07 实测 手右 20×19@167）。
 * 把洞补上以后填充率 0.83，正常判成拳球，出来就是一个实心拳头。
 */
export function 实心面积(部件: 部件, S: number): number {
  const gw = 部件.右 - 部件.左 + 1;
  const gh = 部件.下 - 部件.上 + 1;
  if (!gw || !gh) return 部件.面积;
  // 从包围盒四边泛洪部件外面的连通背景，泛不到又不是部件的像素就是洞
  const 外 = new Uint8Array(gw * gh);
  const 队: number[] = [];
  const 推 = (x: number, y: number) => {
    const k = y * gw + x;
    if (外[k]) return;
    if (部件.掩码[(部件.上 + y) * S + (部件.左 + x)]) return;
    外[k] = 1;
    队.push(k);
  };
  for (let x = 0; x < gw; x++) {
    推(x, 0);
    推(x, gh - 1);
  }
  for (let y = 0; y < gh; y++) {
    推(0, y);
    推(gw - 1, y);
  }
  for (let k = 0; k < 队.length; k++) {
    const x = 队[k] % gw;
    const y = (队[k] / gw) | 0;
    if (x > 0) 推(x - 1, y);
    if (x < gw - 1) 推(x + 1, y);
    if (y > 0) 推(x, y - 1);
    if (y < gh - 1) 推(x, y + 1);
  }
  let 实 = 部件.面积;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (外[k]) continue;
      if (!部件.掩码[(部件.上 + y) * S + (部件.左 + x)]) 实++;
    }
  return 实;
}


/**
 * 球体几何。
 *
 * 挤出（两层平面 + 直筒侧壁）永远给不出球面 —— 画个圆出来是个圆柱。
 * 圆球形/史莱姆这种明确的球，直接用 SphereGeometry，UV 走平面投影：
 * 把球正面当成画布，顶点 (x,y) 直接映射到画布坐标。
 * 背面会镜像显示同一张图，但追尾镜头看不到背面。
 */
/**
 * 脚掌 → 一块扁椭球。
 *
 * 不能走胶囊：脚那一截在画上只有 10×10 像素，胶囊半径会被"看着像游戏角色"
 * 的下限（0.040×身高）夹住，出来是一个球，小腿直接接一个圆球当脚 ——
 * 跑步时像两根圆规。
 *
 * 脚掌真正需要的是"扁 + 前后长"：高度压到宽度的 0.55，前后拉到宽度的 1.45。
 * 画上是俯视/正视都只有一小块，深度得靠这个比例补。
 */
export function 建脚几何(
  部件: 部件,
  S: number,
  缩放: number,
  世界高: number
): THREE.BufferGeometry {
  const gw = Math.max(1, 部件.右 - 部件.左 + 1);
  const gh = Math.max(1, 部件.下 - 部件.上 + 1);
  const rx = Math.max((gw / 2) * 缩放, 世界高 * 0.042);
  const ry = Math.max((gh / 2) * 缩放 * 0.9, 世界高 * 0.030);
  // 深度不能给 1.45×rx。
  //
  // 手绘图上脚是一条横着的长条（实测 39×12），宽是高的三倍多 ——
  // 按 1.45 倍宽度做深度，一只脚变成 39 宽 × 56 深，
  // 3/4 视角下就是地上摊着两块黑饼，和画里那条线完全对不上。
  // 脚是"扁"的：深度只比高度多三成，横向长度留给画出来的宽度。
  const rz = Math.max(ry * 1.3, rx * 0.42);
  const geo = new THREE.SphereGeometry(1, 24, 16);
  geo.scale(rx, ry, rz);
  // 贴地：球心抬到离地一个 ry，脚底正好踩在部件底边上
  geo.translate(
    ((部件.左 + 部件.右 + 1) / 2) * 缩放,
    (S - 部件.下) * 缩放 + ry,
    0
  );
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 拳头 → 球。
 *
 * 手不能走 `建胶囊几何`：那个函数的半径被 `0.058×身高` 封顶
 * （上臂直径 ≈ 身高 11% 是卡通比例的经验值），可玩家画拳头是**故意画大**的 ——
 * 手绘图上拳头 35px 宽、脑袋才 46px，拳头直径是身高的 16%。
 * 被 0.058 一夹，半径从 17.5 掉到 12.5，生成出来是一颗小黑豆，
 * 画上那两个大黑拳头的气势全没了。
 *
 * 拳头本来就是"一坨"，直接按部件包围盒做个球，尺寸完全听画的。
 * 只在 `像球(部件)` 成立时才用它 —— 没画拳头的画法（手臂一路细下去），
 * 手那一件是个薄楔子，按球做会在前臂末端挂一颗小珠子。
 */
export function 建拳几何(部件: 部件, S: number, 缩放: number): THREE.BufferGeometry {
  const gw = Math.max(1, 部件.右 - 部件.左 + 1);
  const gh = Math.max(1, 部件.下 - 部件.上 + 1);
  const rx = (gw / 2) * 缩放;
  const ry = (gh / 2) * 缩放;
  const geo = new THREE.SphereGeometry(1, 24, 18);
  // 前后给到短半径的 1.05：拳头是个球，不该是个薄饼
  geo.scale(rx, ry, Math.min(rx, ry) * 1.05);
  geo.translate(
    ((部件.左 + 部件.右 + 1) / 2) * 缩放,
    (S - (部件.上 + 部件.下 + 1) / 2) * 缩放,
    0
  );
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 身子（四足/矮胖形态）→ 椭球。
 *
 * 不能直接用部件的包围盒：部件是 Voronoi 切出来的，头会从身子顶上咬掉一块，
 * 四条腿也会从底下咬掉一截。包围盒跟着缩水，生成出来的身子比画的矮一圈，
 * 腿就悬在半空。
 *
 * 所以竖直半径用**距离场量出来的身子核半径**（身子自己的几何尺寸，
 * 跟头/腿切走多少无关），水平半径取"核半径"和"部件半宽"里大的那个
 * （身子画成横长条时，核半径只是半高，得靠部件宽度补出长度）。
 */
export function 建身体几何(
  部件: 部件,
  S: number,
  缩放: number,
  中心: { x: number; y: number },
  核半径: number
): THREE.BufferGeometry {
  const gw = 部件.右 - 部件.左 + 1;
  const rx = Math.max(核半径, gw / 2) * 缩放;
  const ry = Math.max(4, 核半径) * 缩放;
  const geo = new THREE.SphereGeometry(1, 32, 22);
  geo.scale(rx, ry, Math.min(rx, ry) * 0.9);
  geo.translate(中心.x * 缩放, (S - 中心.y) * 缩放, 0);
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

export function 建球几何(
  部件: 部件,
  S: number,
  缩放: number,
  /** 方度：0 = 正球，1 = 直筒圆柱（见 `方度`）。中间值连续过渡 */
  方 = 0
): THREE.BufferGeometry {
  const gw = 部件.右 - 部件.左 + 1;
  const gh = 部件.下 - 部件.上 + 1;
  const 球心X = (部件.锚X + 0.5) * 缩放;
  const 球心Y = (S - 部件.锚Y - 0.5) * 缩放;

  let geo: THREE.BufferGeometry;
  if (方 > 0.01) {
    // 圆 → 圆柱：把 2D 超椭圆**剖面**绕竖轴转一圈。
    //
    // 这里不能拿球面顶点按 p 范数往外顶 —— 那样得到的是**圆角方块**，
    // 横截面也是方的。05 圆柱形画的是一只罐子：竖看是直的，横截面是圆的，
    // 出来一个方盒子当然不对。
    //
    // 旋转体才是对的：剖面用超椭圆（p=2 是椭圆，p 越大越直），绕竖轴一转 ——
    // 侧面是圆柱面、顶底是平的、四条竖棱自然圆掉。
    //
    // 半径用"包住中线那一段"的最宽值，不用包围盒：包围盒被两侧的胳膊
    // 撑大了（05 实测 222 vs 罐子本身 198），按它做出来是个矮胖桶。
    const R = 剖面半宽(部件, S) * 缩放;
    const H = (gh / 2) * 缩放;
    const p = 2 + Math.min(1, 方) * 6;
    const 点: THREE.Vector2[] = [];
    const 段 = 56;
    for (let i = 0; i <= 段; i++) {
      // 按**极角**均匀取点：超椭圆沿方向 φ 的半径是
      //   ρ(φ) = (|cosφ|^p + |sinφ|^p)^(-1/p)
      // 直接代入 x=R·cos^2/p、y=H·sin^2/p 那种参数化不行 ——
      // p 大时它在顶底角上跑得无穷快：i=0 是 (0,-H)，i=1 已经蹦到
      // (0.999R, -0.52H)，中间那一大段被一根斜线拉过去，圆柱的顶底
      // 就变成了两个尖锥（"这不是圆柱阿"的第二层）。
      // 极角参数化下点沿轮廓均匀铺开，顶底是一片接近水平的扇形，
      // p=2 时又精确退化成椭圆（ρ≡1），球和圆柱用同一段代码。
      const t = -Math.PI / 2 + (i / 段) * Math.PI;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const ρ = Math.pow(
        Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p),
        -1 / p
      );
      点.push(new THREE.Vector2(ρ * c * R, ρ * s * H));
    }
    geo = new THREE.LatheGeometry(点, 48);
  } else {
    const 半径 = (Math.min(gw, gh) / 2) * 缩放;
    geo = new THREE.SphereGeometry(半径, 28, 20);
    // 画的不是正圆就拉成椭球，别硬做成正球
    geo.scale(gw / Math.min(gw, gh), gh / Math.min(gw, gh), 1);
  }

  // 平面投影 UV（用世界坐标，和挤出部件的 UV 同一套）。
  // 必须在**定形之后**算：UV 用的就是顶点位置，先算再拉会把贴图拉偏。
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const 边 = S * 缩放;
  for (let i = 0; i < pos.count; i++) {
    const x = 球心X + pos.getX(i);
    const y = 球心Y + pos.getY(i);
    uv.setXY(i, x / 边, 1 - y / 边);
  }
  uv.needsUpdate = true;
  geo.translate(球心X, 球心Y, 0);
  geo.computeVertexNormals();
  return geo;
}

/** 把几何的 UV 改成"把整张画当成正面的平面投影" —— 和挤出部件同一套口径 */
function 平面UV(geo: THREE.BufferGeometry, S: number, 缩放: number) {
  const 边 = S * 缩放;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  if (!uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / 边, 1 - pos.getY(i) / 边);
  }
  uv.needsUpdate = true;
}

/**
 * 一根骨 → 一根胶囊（管子）。
 *
 * 为什么不能沿用像素挤出：挤出是沿 **深度（z）** 加厚的，而火柴人的手臂
 * 在画布上只有 4px 宽 —— 沿笔画法线方向几乎没肉，沿 z 方向却有 0.3。
 * 结果是一条**立着的刀片**，正面看是手臂，转 45° 看就是一张纸。
 *
 * 管子把截面做圆：半径由"笔画有多宽"决定（面积 ÷ 骨段长 ≈ 笔画宽），
 * 再夹到一个"看着像游戏角色"的区间 —— 火柴人画的线太细，
 * 按真实宽度长出来是铁丝，不是胳膊。
 *
 * 轴向跟着**骨段**走，不跟着笔画走：骨头怎么转，管子就怎么转，
 * 动画里不会出现"骨头已经抬起来了，肉还挂在地上"。
 */
export function 建胶囊几何(
  部件: 部件,
  /** 骨段，像素坐标（y 向下） */
  骨段: { a: { x: number; y: number }; b: { x: number; y: number } },
  S: number,
  缩放: number,
  世界高: number
): THREE.BufferGeometry {
  const dx = 骨段.b.x - 骨段.a.x;
  const dy = 骨段.b.y - 骨段.a.y;
  const 长px = Math.max(1e-3, Math.hypot(dx, dy));
  const 长 = 长px * 缩放;
  // 面积 ÷ 长度 = 平均笔画宽。
  //
  // 但只能在**远离关节的那半边**量：骨段靠关节的一头是 Voronoi 的地盘，
  // 会连着一块身子的墨迹（腿根那一坨）。拿整个部件的面积去除长度，
  // 量出来是"腿 + 半块身子"的宽度，四条腿粗细还不一致 —— 中间的腿离身子近，
  // 分到的身子墨迹多，长出来比边上的腿粗一圈。
  let 面积 = 0;
  const 长平方 = 长px * 长px;
  for (let y = 部件.上; y <= 部件.下; y++) {
    for (let x = 部件.左; x <= 部件.右; x++) {
      if (!部件.掩码[y * S + x]) continue;
      const t = ((x - 骨段.a.x) * dx + (y - 骨段.a.y) * dy) / 长平方;
      if (t > 0.5) 面积++;
    }
  }
  // 远半截一个像素都没有（骨段比部件还长）：退回整个部件
  //
  // 骨段退化成一个点的时候（识别错了家族，骨头落在形状外面）`部件.面积 / 长px`
  // 会算出几十万像素。半径虽然被下面的区间夹住了、渲染不会炸，
  // 但这个数本身是垃圾，诊断里比一比就全是误报。用包围盒对角线封顶。
  const 宽上限 = Math.hypot(部件.右 - 部件.左 + 1, 部件.下 - 部件.上 + 1);
  const 笔画宽px = Math.min(
    宽上限,
    面积 > 4 ? 面积 / (长px * 0.5) : 部件.面积 / 长px
  );
  // 半径区间按**身高**给，不按笔画宽给。
  //
  // 火柴人的线只有 4px，可玩家画的意思是"这是条胳膊"，不是"胳膊就这么粗"。
  // 按真实笔画长出来的管子是铁丝；但也不能反过来随便加粗 —— 之前上限给到
  // 0.115×身高（直径 23% 身高），比躯干还粗，整个人是四根香肠插在一个小方块上。
  //
  // 卡通角色的经验值：上臂直径 ≈ 身高 11%，小腿 ≈ 9%。
  // 所以半径上限 0.058×身高、下限 0.040×身高。
  const 半径 = Math.min(
    世界高 * 0.058,
    Math.max(世界高 * 0.040, (笔画宽px / 2) * 缩放)
  );

  // 柱长比"骨段减两个球头"再**多给一个半径**：
  // 一根腿被 Voronoi 切成大腿/小腿/脚三段，每段单独一根胶囊，
  // 两段之间只靠球头相切 —— 膝盖一弯就露出一道缝，整条腿变成糖葫芦。
  // 多给的长度让相邻两段**互相插进去**，弯到 90° 也还是连着的一根。
  const 柱长 = Math.max(1e-3, 长 - 半径);
  const geo = new THREE.CapsuleGeometry(半径, 柱长, 8, 20);
  // CapsuleGeometry 沿 +Y；转到骨段方向。世界 y 是反的，所以 dy 取负。
  geo.rotateZ(Math.atan2(-dx, -dy));
  geo.translate(
    ((骨段.a.x + 骨段.b.x) / 2) * 缩放,
    (S - (骨段.a.y + 骨段.b.y) / 2) * 缩放,
    0
  );
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 一条肢体 → 沿骨轴"放样"出来的锥体（每一圈的粗细都从画上量）。
 *
 * 这是 `建胶囊几何` 的替换。胶囊是**一根等半径的管子**：
 * 玩家画的胳膊是"肩粗腕细、中间还带个鼓包"，一条腿是"大腿粗小腿细"，
 * 简化成一根均匀圆柱，画上的匀称度、长短、粗细变化全丢了 ——
 * 生成出来是几根一模一样的香肠插在一个罐头上。
 *
 * 这里沿骨轴切 N 个截面，每个截面的半径**直接量画**：
 * 落在该截面附近的墨迹像素，到骨轴的垂直距离取 90% 分位。
 * 为什么不用最大值：骨段靠关节那一头是 Voronoi 的地盘，会连着身子的一角，
 * 最大值会把"半块身子"算进腿的粗细里。90% 分位能剔掉那一角，
 * 又留得住画手抖出来的鼓包。
 *
 * 量出来的半径只做两端收敛（capsule 那种圆头），中间一段**完全照画**，
 * 所以"整条都很细"和"上粗下细"会长成两个完全不同的东西。
 */
export function 建锥体几何(
  部件: 部件,
  骨段: { a: { x: number; y: number }; b: { x: number; y: number } },
  S: number,
  缩放: number,
  世界高: number,
  /** 整张画的厚度场（`距离场(掩码)`）：骨轴上"这里的墨有多厚"。用来把关节两头的半径对齐 */
  距离?: Float32Array
): THREE.BufferGeometry {
  const dx = 骨段.b.x - 骨段.a.x;
  const dy = 骨段.b.y - 骨段.a.y;
  const 长px = Math.hypot(dx, dy);
  // 骨段退化（识别错了家族、骨头落在形状外面）：退回胶囊，至少不会炸
  if (长px < 2) return 建胶囊几何(部件, 骨段, S, 缩放, 世界高);

  const ux = dx / 长px;
  const uy = dy / 长px;
  // 面内法向（垂直于骨轴，在画面平面里）
  const nx = -uy;
  const ny = ux;

  const N = 12;
  const 桶: number[][] = Array.from({ length: N + 1 }, () => []);
  for (let y = 部件.上; y <= 部件.下; y++) {
    for (let x = 部件.左; x <= 部件.右; x++) {
      if (!部件.掩码[y * S + x]) continue;
      const rx = x - 骨段.a.x;
      const ry = y - 骨段.a.y;
      const t = (rx * ux + ry * uy) / 长px;
      if (t < -0.02 || t > 1.02) continue;
      // 带符号的横向偏移：正负都要，才知道这一段墨是偏在骨轴哪一边
      const s = rx * nx + ry * ny;
      const k = Math.max(0, Math.min(N, Math.round(t * N)));
      桶[k].push(s);
    }
  }
  // ---- 每个截面：墨在这条法向上的**中心和半宽** ----
  //
  // 不能只量"到骨轴的绝对距离"。骨轴是按骨架推出来的，不一定压在墨的正中间
  // （手绘图上实测偏了小半个臂宽），那样量出来的半宽会大出去一大截 ——
  // 前臂实测 23.6px，可那一块部件整个才 36px 宽，半径不可能超过 18。
  //
  // 取带符号偏移的 min/max：中心 = (max+min)/2，半宽 = (max-min)/2。
  // 中心让管子**跟着墨走**（墨偏左，管子就偏左），半宽才是真正的粗细。
  const 心: number[] = [];
  const 半: number[] = [];
  for (const v of 桶) {
    if (!v.length) {
      心.push(NaN);
      半.push(NaN);
      continue;
    }
    let lo = Infinity;
    let hi = -Infinity;
    let 和 = 0;
    for (const s of v) {
      if (s < lo) lo = s;
      if (s > hi) hi = s;
      和 += s;
    }
    // 中心用中位数而不是 min/max 的中点：min/max 会被一个毛刺像素拉走
    心.push(和 / v.length);
    半.push(Math.max(0, (hi - lo) / 2));
  }
  const 补空 = (a: number[]) => {
    for (let i = 0; i < a.length; i++) {
      if (Number.isFinite(a[i])) continue;
      let x = i - 1;
      let y = i + 1;
      while (x >= 0 && !Number.isFinite(a[x])) x--;
      while (y < a.length && !Number.isFinite(a[y])) y++;
      if (x >= 0 && y < a.length) a[i] = (a[x] + a[y]) / 2;
      else if (x >= 0) a[i] = a[x];
      else if (y < a.length) a[i] = a[y];
      else a[i] = 0;
    }
  };
  补空(心);
  补空(半);
  // 三点滑动平均：格子量化出来的 ±0.5px 抖动不要变成表面上的麻点
  const 平 = (a: number[]) =>
    a.map((_, i) => {
      const p = a[Math.max(0, i - 1)];
      const q = a[i];
      const r = a[Math.min(a.length - 1, i + 1)];
      return (p + q * 2 + r) / 4;
    });
  const 平滑 = 平(半);
  const 中心 = 平(心);

  // 半径区间：下限只是"别细成一根针"，上限防识别错时炸出一个球
  const 下限 = 世界高 * 0.010;
  const 上限 = 世界高 * 0.16;
  let 粗 = 平滑.slice();

  // ---- 关节两头对齐 ----
  //
  // 每条肢体都被 Voronoi 切成几段（肩 / 肘 / 手），各自是一个独立网格。
  // 各段在**自己那一块掩码**上量半径，可关节那一点两边量到的是不同的东西：
  // 肩段靠肘那一头会连着前臂的一角，前臂段靠肘那一头又连着上臂的一角，
  // 于是两根管子接缝处一大一小，渲染出来是一圈明显的台阶。
  //
  // 骨段端点是**同一点**，全图的厚度场在这一点只有一个值。
  // 用它当接头，两段自然对得上；中段仍然完全照画。
  const 采样厚 = (x: number, y: number) => {
    if (!距离) return NaN;
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 1 || yi < 1 || xi >= S - 1 || yi >= S - 1) return NaN;
    // 双线性：chamfer 出来的值有台阶，直接取整会一跳一跳
    const fx = x - xi;
    const fy = y - yi;
    const p = (a: number, b: number) => 距离[b * S + a];
    const v =
      p(xi, yi) * (1 - fx) * (1 - fy) +
      p(xi + 1, yi) * fx * (1 - fy) +
      p(xi, yi + 1) * (1 - fx) * fy +
      p(xi + 1, yi + 1) * fx * fy;
    return v > 0.5 ? v : NaN;
  };
  const 端A = 采样厚(骨段.a.x, 骨段.a.y);
  const 端B = 采样厚(骨段.b.x, 骨段.b.y);
  const 过渡 = 0.18;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    if (Number.isFinite(端A) && t < 过渡) {
      const k = t / 过渡;
      粗[i] = 端A * (1 - k) + 粗[i] * k;
    }
    if (Number.isFinite(端B) && t > 1 - 过渡) {
      const k = (t - (1 - 过渡)) / 过渡;
      粗[i] = 端B * k + 粗[i] * (1 - k);
    }
  }
  const r = 粗.map((v) => Math.min(上限, Math.max(下限, v * 缩放)));

  // 前后各补两圈收成圆头：一圈半价、一圈零点
  const 环心: THREE.Vector3[] = [];
  const 环径: number[] = [];
  const 圈数 = 10;
  const 推环 = (t: number, 半径: number, 偏: number) => {
    // t 可以超出 [0,1]：超出的部分就是伸出骨段两端的圆头
    // 偏：截面中心在法向上偏离骨轴多少像素（管子跟着墨走）
    const px = 骨段.a.x + ux * 长px * t + nx * 偏;
    const py = 骨段.a.y + uy * 长px * t + ny * 偏;
    环心.push(new THREE.Vector3(px * 缩放, (S - py) * 缩放, 0));
    环径.push(半径);
  };
  const 头长 = 0.5 / N;
  推环(-头长 * 1.6, 0, 中心[0]);
  推环(-头长, r[0] * 0.55, 中心[0]);
  for (let i = 0; i <= N; i++) 推环(i / N, r[i], 中心[i]);
  推环(1 + 头长, r[N] * 0.55, 中心[N]);
  推环(1 + 头长 * 1.6, 0, 中心[N]);

  const 位: number[] = [];
  const 序: number[] = [];
  for (let k = 0; k < 环心.length; k++) {
    const c = 环心[k];
    // 环径已经是世界单位（上面乘过 缩放），这里不能再乘一次
    const rr = 环径[k];
    for (let j = 0; j < 圈数; j++) {
      const a = (j / 圈数) * Math.PI * 2;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      // 面内法向在像素坐标里是 (nx, ny)，世界 y 是反的 → 取 (nx, -ny)
      位.push(c.x + nx * rr * cs, c.y - ny * rr * cs, rr * sn);
    }
  }
  for (let k = 0; k < 环心.length - 1; k++) {
    for (let j = 0; j < 圈数; j++) {
      const a = k * 圈数 + j;
      const b = k * 圈数 + ((j + 1) % 圈数);
      const c = (k + 1) * 圈数 + j;
      const d = (k + 1) * 圈数 + ((j + 1) % 圈数);
      序.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位, 3));
  geo.setIndex(序);
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 头 → 椭球。
 *
 * 头是唯一一个"玩家一定会画成圆的"部件，而挤出只能挤出圆柱。
 * 用一个球的 UV 做平面投影：正面采样画布，玩家画的五官（如果有）
 * 正好落在正脸上；背面镜像同一张图，追尾镜头看不到。
 */
export function 建头几何(
  部件: 部件,
  S: number,
  缩放: number,
  /**
   * 头在画布上的真实范围（像素）。不给就用部件的包围盒。
   *
   * 为什么需要它：部件是 Voronoi 切出来的，切在哪儿取决于头骨有多长，
   * 而头骨的下端是 `颈Y`。没有脖子的画法（头是一个大圆直接坐在肩膀上）
   * 里 `颈Y` 落在头的中间，部件只剩上面一小条 —— 按它建出来的头
   * 是一片扁饼，脸和眼睛全丢在躯干那一块里。
   */
  盒?: { 左: number; 右: number; 上: number; 下: number }
): THREE.BufferGeometry {
  const b = 盒 ?? 部件;
  const gw = Math.max(1, b.右 - b.左 + 1);
  const gh = Math.max(1, b.下 - b.上 + 1);
  const rx = (gw / 2) * 缩放;
  const ry = (gh / 2) * 缩放;
  const geo = new THREE.SphereGeometry(1, 28, 20);
  // 前后（z）给到宽度的 0.92：正圆的头不该是个薄饼
  geo.scale(rx, ry, Math.min(rx, ry) * 0.92);
  geo.translate(((b.左 + b.右 + 1) / 2) * 缩放, (S - (b.上 + b.下 + 1) / 2) * 缩放, 0);
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 躯干 → 按画放样的柱体（肩 → 腰 → 胯）。
 *
 * 身子是玩家最在意的部分（衣服、颜色都在这一块），所以**每一层的粗细和中心
 * 都量画**。
 *
 * 原来是一个写死的轮廓 `√(1-|1-2t|^8) × (0.9+0.1(1-t))` ——
 * 中段恒定、上下收圆，所以不管画成什么样，生成出来都是一根**均匀的桶**。
 * 手绘图上那条身子是"细长、肩膀略窄、腰上有一点点鼓"，
 * 全被这个固定轮廓抹平了。
 *
 * 现在每一行都从画上量：中心 = 那一行墨段的中点，半宽 = 那一行墨段的半长。
 * 上面收成圆顶封口（收口区藏在头球里），下面接**胯**（见 `胯带`）——
 * 胯是身子最宽的一行，不能收；胯底下再补一个浅穹顶收口。
 */
export function 建躯干几何(
  部件: 部件,
  S: number,
  缩放: number,
  世界高: number,
  /** 半径下限。人形传"头的半径×0.6"，避免身子比头还窄，出来一根棒棒糖 */
  最小半径: number,
  /** 整张画的厚度场。只在没给 `骨段们` 时兜底用 */
  距离?: Float32Array,
  /**
   * 躯干骨（颈→胯）。给了就**只在骨段这一截上放样**。
   *
   * 不能拿部件的上下边当范围：躯干部件是 Voronoi 切出来的，
   * 它天然会往上吃掉脖子、往下吃掉胯缝，实测包围盒 51~138，
   * 而躯干骨是 62~115 —— 多出来那 40 行是脖子和胯缝，
   * 照包围盒放样，身子顶上会多出一根细脖子、底下多出一坨，
   * 中间一道台阶，看着像"叠了个盘子"。
   * 颈和胯是量出来的（`颈Y` / `胯Y`），直接用它们当上下界。
   */
  骨段?: { a: { x: number; y: number }; b: { x: number; y: number } },
  /** 全部骨段（像素坐标）。给了就按"这一行的墨归谁"来量宽度，见下 */
  骨段们?: { a: { x: number; y: number }; b: { x: number; y: number } }[],
  /** 躯干骨在 `骨段们` 里的下标 */
  本骨?: number,
  /** 整张画的掩码。给了就按全图的墨量宽度（部件的掩码是切过的，量不出完整的身子） */
  全掩码?: Uint8Array,
  /**
   * 胯带（`拟合结果.胯带`）：裆那一行、两条腿的外沿，以及裆在哪。
   *
   * 给了就在"腰 → 裆"这一段改用**整块墨**量宽度。原因见 `量胯`：
   * 腰胯在画上是身子的一部分，在 Voronoi 里却离大腿骨更近，
   * 被两条腿对半分走 —— 躯干只剩中间一条窄缝，胯整个不见。
   */
  胯带?: { 左: number; 右: number; 下: number }
): THREE.BufferGeometry {
  const 起 = 骨段 ? Math.round(Math.min(骨段.a.y, 骨段.b.y)) : 部件.上;
  const 止 = 骨段 ? Math.round(Math.max(骨段.a.y, 骨段.b.y)) : 部件.下;
  const 图 = 全掩码 ?? 部件.掩码;

  // ---- 一行里的墨段 ----
  const 行墨段 = (y: number): [number, number][] => {
    const 出: [number, number][] = [];
    if (y < 0 || y >= S) return 出;
    let s = -1;
    for (let x = 0; x <= S; x++) {
      const 墨 = x < S && 图[y * S + x] !== 0;
      if (墨 && s < 0) s = x;
      if ((!墨 || x === S) && s >= 0) {
        出.push([s, x - 1]);
        s = -1;
      }
    }
    return 出;
  };

  // ---- 逐行量半宽 ----
  //
  // 量的不是"部件掩码的左右边界"，也不是"厚度场"：
  //
  //  * 部件掩码不可信 —— 它是 Voronoi 切的，手臂一举起来，身子两侧到手臂
  //    之间的墨全归了躯干骨，包围盒被撑到 119 宽（画上身子只有 50）。
  //    反过来也会切太窄：长腿形那张躯干件只有 39 宽，而画上的身子从 49 宽
  //    一路张到 102（胯）。
  //
  //  * 厚度场（最大内切圆半径）也不对 —— 那是**半厚**不是**半宽**。
  //    身子是个横宽的块，内切圆被最近的边卡住：长腿形脖子上量到 16，
  //    实际半宽 24.5；胯上更惨，离胯缝只有 2px，量出来 2。
  //    用厚度场放样，身子会被压成一根细棍。
  //
  // 真正的"这一行身子有多宽"= 从骨轴往左右走，**只要墨还归躯干骨**就继续。
  // 墨归谁用的就是分割部件时那套最近骨段判据，所以量出来的范围
  // 跟 Voronoi 切出来的部件是同一个边界：
  // 走到手臂的墨就停（手臂那一片归肩骨/肘骨），走到腿上就停，
  // 走到脖子外面就停。这不是常数，是这张画自己的分割。
  const 归我 = (x: number, y: number) => {
    if (!骨段们 || 本骨 === undefined) return true;
    let 近 = Infinity;
    let 谁 = -1;
    for (let k = 0; k < 骨段们.length; k++) {
      const s = 骨段们[k];
      const d = 点到段罚(x + 0.5, y + 0.5, s.a.x, s.a.y, s.b.x, s.b.y);
      if (d < 近) {
        近 = d;
        谁 = k;
      }
    }
    return 谁 === 本骨;
  };
  const 墨在 = (x: number, y: number) =>
    x >= 0 && x < S && y >= 0 && y < S && 图[y * S + x] !== 0;
  // 从 fromX 往左右扩，返回 [左, 右]；走到不满足 `判` 的像素就停
  const 扩 = (y: number, fromX: number, 判: (x: number) => boolean): [number, number] | null => {
    if (y < 0 || y >= S || fromX < 0 || fromX >= S) return null;
    if (!墨在(fromX, y) || !判(fromX)) return null;
    let l = fromX;
    let r = fromX;
    while (l - 1 >= 0 && 墨在(l - 1, y) && 判(l - 1)) l--;
    while (r + 1 < S && 墨在(r + 1, y) && 判(r + 1)) r++;
    return [l, r];
  };
  const 量上身 = (y: number) => 扩(y, 轴X, (x) => 归我(x, y));

  // ---- 骨轴 x：不能直接用部件重心 ----
  //
  // 部件的重心是被 Voronoi 切过的那块墨的重心，身子只切到左边一点、
  // 右边被手臂拿走时，重心就偏了。骨轴一偏，量出来的左右宽度也不对称。
  // 反过来迭代几次：量这一行的墨，取中点当新骨轴。
  let 轴X = Math.round(骨段 ? 骨段.a.x : 部件.锚X);
  for (let it = 0; it < 4; it++) {
    let 和 = 0;
    let 数 = 0;
    for (let k = 1; k <= 4; k++) {
      const y = Math.round(起 + ((止 - 起) * k) / 5);
      const r = 量上身(y);
      if (!r) continue;
      和 += (r[0] + r[1]) / 2;
      数++;
    }
    if (!数) break;
    const 新 = Math.round(和 / 数);
    if (新 === 轴X) break;
    轴X = 新;
  }

  // ---- 逐行量：左沿 / 右沿 ----
  const 原左: number[] = [];
  const 原右: number[] = [];
  for (let y = 起; y <= 止; y++) {
    const s = 量上身(y);
    if (s) {
      原左.push(s[0]);
      原右.push(s[1]);
      continue;
    }
    if (!骨段们 || 本骨 === undefined) {
      // 兜底 1：厚度场（横向取 5 个像素的最大值 —— 骨轴只要偏一格就会
      // 掉进描边里，厚度 1~2，整圈突然缩成一根针）
      let d = 0;
      if (距离 && 轴X >= 0 && 轴X < S && y >= 0 && y < S) {
        for (let k = -2; k <= 2; k++) {
          const x = 轴X + k;
          if (x < 0 || x >= S) continue;
          const v = 距离[y * S + x];
          if (v > d) d = v;
        }
      }
      if (d > 0) {
        原左.push(轴X - d);
        原右.push(轴X + d);
        continue;
      }
      // 兜底 2：部件自己的包围盒
      let l = Infinity;
      let r = -Infinity;
      for (let x = 部件.左; x <= 部件.右; x++) {
        if (!部件.掩码[y * S + x]) continue;
        if (x < l) l = x;
        if (x > r) r = x;
      }
      if (r >= l) {
        原左.push(l);
        原右.push(r);
        continue;
      }
    }
    原左.push(NaN);
    原右.push(NaN);
  }
  const 补空 = (a: number[]) => {
    for (let i = 0; i < a.length; i++) {
      if (Number.isFinite(a[i])) continue;
      let x = i - 1;
      let y = i + 1;
      while (x >= 0 && !Number.isFinite(a[x])) x--;
      while (y < a.length && !Number.isFinite(a[y])) y++;
      if (x >= 0 && y < a.length) a[i] = (a[x] + a[y]) / 2;
      else if (x >= 0) a[i] = a[x];
      else if (y < a.length) a[i] = a[y];
      else a[i] = 轴X;
    }
  };
  补空(原左);
  补空(原右);

  // ---- 胯：把腰胯从大腿骨手里拿回来 ----
  //
  // 躯干骨的段止于**裆**，而画上的身子是从肩一路张开、到裆才最宽的一只花瓶。
  // 腰胯那一整块墨在画上属于身子，在 Voronoi 里却离大腿骨的起点（就在裆上）
  // 更近 —— 于是两条腿各分走半个胯，躯干只剩中间一条窄缝。
  // 生成出来就是"细杆上身 + 两条肥腿"，中间一个尖屁股。
  //
  // 腰 = 下半截里躯干量得最宽的那一行。躯干到胯应该一路张开，
  // 一旦开始收，就是腿骨把腰胯抢走了。从腰到裆，宽度改按**整块墨**量：
  // 取落在两腿之间（`胯带.左..右`）的所有墨段的外沿 —— 裆那一行中线
  // 正好落在缝里，所以不能从骨轴灌水，要取所有段的最左/最右。
  let 腰Y = -1;
  if (胯带) {
    // 裆那一行是"过渡走完"的地方；裆以下的几行（胯缝里）也按胯量 ——
    // 那几行的墨已经分成两条腿，Voronoi 量出来是个位数，
    // 留在轮廓尾巴上就是一个凹口（平滑窗一拉，最后几行会突然收进去）。
    const 裆 = Math.min(原左.length - 1, Math.max(0, Math.round(胯带.下) - 起));
    const 末 = 原左.length - 1;
    let 腰 = -1;
    let 最宽 = -1;
    for (let i = Math.floor(原左.length * 0.35); i <= 裆; i++) {
      const w = 原右[i] - 原左[i];
      if (!Number.isFinite(w)) continue;
      if (w > 最宽) {
        最宽 = w;
        腰 = i;
      }
    }
    if (腰 >= 0 && 裆 > 腰) {
      const 起左 = 原左[腰];
      const 起右 = 原右[腰];
      for (let i = 腰; i <= 末; i++) {
        const 段们 = 行墨段(起 + i).filter(([a, b]) => b >= 胯带.左 && a <= 胯带.右);
        if (!段们.length) continue;
        const l = Math.max(胯带.左, Math.min(...段们.map((s) => s[0])));
        const r = Math.min(胯带.右, Math.max(...段们.map((s) => s[1])));
        if (r <= l) continue;
        // 从腰往下用 smoothstep 过渡：腰那一行还是躯干的量法，
        // 裆那一行完全按胯的量法，中间不出台阶
        const t = Math.min(1, (i - 腰) / (裆 - 腰));
        const k = t * t * (3 - 2 * t);
        原左[i] = 起左 + (l - 起左) * k;
        原右[i] = 起右 + (r - 起右) * k;
      }
      腰Y = 起 + 腰;
    }
  }

  // ---- 平滑：窗口按**部件高度**取，不按像素 ----
  //
  // 原来是"18 等分抽样 + 三点平均"。18 个点铺在 70 多行上，
  // 相邻两点隔 4 行，而厚度场是 chamfer 出来的整数，相邻两点差 2~3px
  // 就变成一圈台阶 —— 渲染出来是个"叠盘子"的躯干，四道横棱。
  //
  // 现在每行都量，再套一个宽度 = 部件高 8% 的均值窗。
  // 这个比例跟图的大小无关：画得再高再矮，抹掉的都是"同一个相对尺度"的抖动，
  // 而躯干的粗细变化（肩宽→腰细→胯宽）跨度远超 8%，不会被抹平。
  const 窗 = Math.max(1, Math.round((止 - 起 + 1) * 0.08));
  const 平 = (a: number[]) =>
    a.map((_, i) => {
      let 和 = 0;
      let 数 = 0;
      for (let k = -窗; k <= 窗; k++) {
        const j = i + k;
        if (j < 0 || j >= a.length) continue;
        和 += a[j];
        数++;
      }
      return 和 / Math.max(1, 数);
    });
  const 左 = 平(原左);
  const 右 = 平(原右);

  // ---- 上下界取"身子真正有肉"的那一段 ----
  //
  // 骨段端点落在空白里时会长出一圈半径为 0 的空环，Lathe 会把它拧成一个尖。
  let i0 = 0;
  let i1 = 左.length - 1;
  while (i0 < i1 && 右[i0] - 左[i0] < 1.6) i0++;
  while (i1 > i0 && 右[i1] - 左[i1] < 1.6) i1--;

  const 半px = (i: number) => (右[i] - 左[i] + 1) / 2;
  const 心px = (i: number) => (左[i] + 右[i] + 1) / 2;
  const rx最大 = Math.max(...左.map((_, i) => 半px(i) * 缩放));
  if ((globalThis as unknown as { __RIGDBG?: boolean }).__RIGDBG) {
    console.log(
      `[躯干] 轴X=${轴X} 起止=${起}~${止} 腰Y=${腰Y} ` +
        `原=${左.map((v, i) => Math.round(半px(i))).join(',')}`
    );
  }

  // ---- 轮廓：每一行一圈，圈心也跟着墨走 ----
  //
  // 段数跟着图走，不再降采样到固定 18 段（18 段铺在 70 行上，
  // 相邻两点隔 4 行，量出来的粗细一跳就是一整圈台阶）。
  //
  // 上面 16% 收成圆顶封口：收口区藏在头球里，看不见接缝。
  // **下面不收** —— 胯是身子最宽的一行，收了就是尖屁股，
  // 胯底下单独补一个浅穹顶。
  const 圈 = 32;
  const rz比 = 0.78;
  const 行数 = Math.max(1, i1 - i0);
  const 环: { y: number; cx: number; r: number }[] = [];
  // 从**下往上**走：i1 是画上最低的一行（像素 y 最大），世界坐标里最矮。
  //
  // 原来是从 i0 往上建，可 `起` 是 min(骨段两端) —— 那是画上**最高**的一行。
  // 于是整个躯干上下颠倒：脖子那一圈的半径被放在了屁股上。
  // 轮廓接近等宽时（实测 15~16）看不出来，胯一宽就成了一个倒扣的盘子。
  for (let i = i1; i >= i0; i--) {
    const t = (i1 - i) / 行数;
    const u = Math.max(0, (t - 0.84) / 0.16);
    const 收 = Math.sqrt(Math.max(0, 1 - u * u));
    const r = Math.min(rx最大, Math.max(最小半径, 半px(i) * 缩放)) * 收;
    环.push({ y: (S - (起 + i)) * 缩放, cx: 心px(i) * 缩放, r });
  }

  // ---- 胯底：穹顶 ----
  //
  // 深度跟着胯的**半宽**走，不是跟着"腰到裆"那一小段走：
  // 胯是个又宽又扁的块（实测 105 宽、17 行高），按那 17 行去收口，
  // 底就是一个平盘 —— 描边壳沿法线往外推，推出来一圈黑边，
  // 正面看是"裙摆"，腿从裙摆底下伸出来。
  // 按半宽给 0.5R，底是个半球，腿从球的侧面长出来，接缝是一条弧。
  // 单位统一成像素：世界高 / 缩放 = 画布上的高。
  //
  // 上限 7% 画布高会**把 0.5R 提前截断**：长腿形的胯半宽 52px，0.5R = 26，
  // 可 7% 只有 18 —— 穹深不到半径的 1/3，底就又扁成一道横台阶
  // （正面看是"裙摆下沿"，腿上沿比它窄，形成一圈台阶）。
  // 放到 14% 让 0.5R 真正生效，同时给"胯特别宽"的画法留一条上限。
  const 底半径px = 半px(i1);
  const 穹深 = Math.max(2, Math.min((世界高 / 缩放) * 0.14, 底半径px * 0.5));
  const 底环 = 环[0];
  const 穹: { y: number; cx: number; r: number }[] = [
    { y: 底环.y - 穹深 * 缩放, cx: 底环.cx, r: 0 },
  ];
  for (const t of [0.85, 0.6, 0.3]) {
    穹.push({
      y: 底环.y - t * 穹深 * 缩放,
      cx: 底环.cx,
      r: 底环.r * Math.sqrt(1 - t * t),
    });
  }
  环.unshift(...穹);

  const 位: number[] = [];
  const 序: number[] = [];
  for (const q of 环) {
    for (let j = 0; j < 圈; j++) {
      const a = (j / 圈) * Math.PI * 2;
      位.push(q.cx + Math.cos(a) * q.r, q.y, Math.sin(a) * q.r * rz比);
    }
  }
  for (let k = 0; k < 环.length - 1; k++) {
    for (let j = 0; j < 圈; j++) {
      const a = k * 圈 + j;
      const b = k * 圈 + ((j + 1) % 圈);
      const c = (k + 1) * 圈 + j;
      const d = (k + 1) * 圈 + ((j + 1) % 圈);
      序.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位, 3));
  geo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array((位.length / 3) * 2), 2)
  );
  geo.setIndex(序);
  平面UV(geo, S, 缩放);
  geo.computeVertexNormals();
  return geo;
}
