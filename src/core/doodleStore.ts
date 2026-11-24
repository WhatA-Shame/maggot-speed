/**
 * 涂鸦存档：编辑器写完，游戏侧同步读回来。
 *
 * 为什么不直接存 PNG dataURL —— `new Image()` 解码是异步的，
 * 而 `绘画角色模型` 的构造函数是同步的，菜单里一进就要出模型，
 * 等图片解码完再建会闪一帧空模型。
 *
 * 所以存**原始 RGBA**：同步能读，颜色也不丢。
 * 原来只存 alpha（48KB），结果玩家涂的橙色躯干、红色眼睛进游戏全没了 ——
 * 模型只看得到"哪里有墨迹"，看不到"那是什么颜色"。
 * 320×320×4 = 400KB，base64 之后 550KB，localStorage 放得下。
 */
import { 设置当前涂鸦 } from './drawnCharacter.ts';
import type { 骨架家族 } from './standardRig.ts';

const 键 = 'ququfeiche.doodle.v1';

export interface 涂鸦存档 {
  /** 画布边长 */
  边: number;
  /** 正视图 RGBA，base64（老存档是纯 alpha，靠长度区分） */
  正: string;
  /** 侧视图，同上。没画侧面就是 null */
  侧: string | null;
  类别: string;
  家族: 骨架家族;
  轮数?: number;
  类别名?: string;
}

/** Uint8Array → base64，分块避免 apply 参数过多爆栈 */
function 编(a: Uint8Array): string {
  let s = '';
  const 块 = 0x8000;
  for (let i = 0; i < a.length; i += 块) {
    s += String.fromCharCode(...a.subarray(i, i + 块));
  }
  return btoa(s);
}

function 解(b64: string): string {
  return atob(b64);
}

/** 从画布取完整 RGBA（不是只取 alpha） */
export function 取像素(画布: HTMLCanvasElement): string {
  const g = 画布.getContext('2d')!;
  const d = g.getImageData(0, 0, 画布.width, 画布.height).data;
  return 编(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
}

/** 老接口名，保留兼容 */
export const 取Alpha = 取像素;

/** RGBA → 画布（同步）。长度对不上就按老格式（纯 alpha）解 */
export function 建画布(边: number, b64: string): HTMLCanvasElement {
  const bin = 解(b64);
  const cv = document.createElement('canvas');
  cv.width = 边;
  cv.height = 边;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(边, 边);
  const d = img.data;
  if (bin.length >= 边 * 边 * 4) {
    for (let i = 0; i < 边 * 边 * 4; i++) d[i] = bin.charCodeAt(i);
  } else {
    // 老存档只有 alpha：颜色统一补深蓝，至少不变成白模型
    for (let i = 0; i < 边 * 边; i++) {
      d[i * 4] = 31;
      d[i * 4 + 1] = 42;
      d[i * 4 + 2] = 68;
      d[i * 4 + 3] = bin.charCodeAt(i) || 0;
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

export function 存涂鸦(数据: 涂鸦存档) {
  try {
    localStorage.setItem(键, JSON.stringify(数据));
  } catch {
    /* 隐私模式写不进去就算了，不影响当前这一局 */
  }
}

export function 读涂鸦(): 涂鸦存档 | null {
  try {
    const s = localStorage.getItem(键);
    if (!s) return null;
    const d = JSON.parse(s) as 涂鸦存档;
    if (!d || !d.正 || !d.边) return null;
    return d;
  } catch {
    return null;
  }
}

export function 有涂鸦(): boolean {
  return !!读涂鸦();
}

/**
 * 把存档装进 `当前涂鸦`，之后 `new 绘画角色模型()` 就能建出来。
 * 游戏侧在 bootGame 之前调一次。
 */
export function 装载涂鸦(): boolean {
  const d = 读涂鸦();
  if (!d) return false;
  try {
    设置当前涂鸦({
      画布: 建画布(d.边, d.正),
      侧视图: d.侧 ? 建画布(d.边, d.侧) : null,
      类别: d.类别,
      家族: d.家族,
      轮数: d.轮数,
      类别名: d.类别名,
    });
    return true;
  } catch {
    return false;
  }
}
