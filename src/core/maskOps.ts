/**
 * 掩码算子
 * ---------------------------------------------------------------
 * 从画布拿到的二值掩码上做的几件纯计算活。放在单独一个模块里，
 * 是为了让它们**不依赖浏览器** —— `tools/rigcheck.mjs` 能直接 import
 * 这套东西在 Node 里跑骨架拟合，不用起浏览器、不占 GPU。
 *
 * 之前这些函数埋在 `drawnCharacter.ts` 里，跟着 `document.createElement`
 * 一起被锁在浏览器里，验证一次形态就得开一个 Chromium 截图，
 * 电脑直接卡死。算子抽出来之后，同一套输入（掩码）能喂给两边，
 * 口径也不会因为"测试里重写一遍"而漂掉。
 */

/** 包围盒（像素坐标，y 向下） */
export interface 像素盒 {
  左: number;
  右: number;
  上: number;
  下: number;
}

/**
 * 填洞。
 * 玩家画人时头常常只画一个圈，直接膨胀出来是个甜甜圈。
 *
 * 判据不能只看面积 —— 头里的洞和轮子里的洞占墨迹的比例几乎一样
 * （实测都在 10~11%），按面积分不开。区别在**位置**：
 * 轮子永远在底部，头和身子在上半截。
 * 所以：上 68% 的封闭空腔一律填实，最下面 32% 留着（那是轮子）。
 *
 * @returns 填掉的像素数
 */
export function 填大洞(
  掩码: Uint8Array,
  W: number,
  H: number,
  包围: 像素盒
): number {
  const 高 = Math.max(1, 包围.下 - 包围.上 + 1);
  const 外 = new Uint8Array(W * H);
  const 栈: number[] = [];
  for (let x = 0; x < W; x++) {
    栈.push(x, (H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    栈.push(y * W, y * W + W - 1);
  }
  while (栈.length) {
    const i = 栈.pop()!;
    if (i < 0 || i >= W * H || 外[i] || 掩码[i]) continue;
    外[i] = 1;
    const x = i % W;
    const y = (i / W) | 0;
    if (x > 0) 栈.push(i - 1);
    if (x < W - 1) 栈.push(i + 1);
    if (y > 0) 栈.push(i - W);
    if (y < H - 1) 栈.push(i + W);
  }
  const 见 = new Uint8Array(W * H);
  let 填了 = 0;
  for (let i = 0; i < W * H; i++) {
    if (掩码[i] || 外[i] || 见[i]) continue;
    const 组: number[] = [];
    const q = [i];
    见[i] = 1;
    let 和Y = 0;
    while (q.length) {
      const j = q.pop()!;
      组.push(j);
      和Y += (j / W) | 0;
      const x = j % W;
      const y = (j / W) | 0;
      if (x > 0 && !见[j - 1] && !掩码[j - 1] && !外[j - 1]) {
        见[j - 1] = 1;
        q.push(j - 1);
      }
      if (x < W - 1 && !见[j + 1] && !掩码[j + 1] && !外[j + 1]) {
        见[j + 1] = 1;
        q.push(j + 1);
      }
      if (y > 0 && !见[j - W] && !掩码[j - W] && !外[j - W]) {
        见[j - W] = 1;
        q.push(j - W);
      }
      if (y < H - 1 && !见[j + W] && !掩码[j + W] && !外[j + W]) {
        见[j + W] = 1;
        q.push(j + W);
      }
    }
    const 质心Y = 和Y / Math.max(1, 组.length);
    const 相对 = (质心Y - 包围.上) / 高;
    // 太小的当噪点直接填；其余看位置，底部的当轮子留着
    if (组.length < 24 || 相对 < 0.68) {
      for (const j of 组) 掩码[j] = 1;
      填了 += 组.length;
    }
  }
  return 填了;
}

/** 掩码的包围盒；空掩码返回 null */
export function 取盒(掩码: Uint8Array, S: number): 像素盒 | null {
  let 左 = S;
  let 右 = -1;
  let 上 = S;
  let 下 = -1;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (!掩码[y * S + x]) continue;
      if (x < 左) 左 = x;
      if (x > 右) 右 = x;
      if (y < 上) 上 = y;
      if (y > 下) 下 = y;
    }
  }
  if (右 < 左 || 下 < 上) return null;
  return { 左, 右, 上, 下 };
}
