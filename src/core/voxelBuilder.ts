/**
 * 双视图体素（visual hull）
 * ---------------------------------------------------------------
 * 一张画只能给出剪影。把剪影挤出（两面 + 直筒侧壁）出来的是"一块板"：
 * 正面看是车，转到侧面看还是那张正面 —— 没有厚度信息，只能是平的。
 *
 * 两张画（正面 + 侧面）才能给出体积。做法是 visual hull：
 *   正视图沿 z 轴拉伸成一个柱体，侧视图沿 x 轴拉伸成另一个柱体，
 *   两者**求交** —— 交集就是"两个剪影都同意"的那部分空间。
 *
 * 这个交集一定是原物体的**超集**（凹进去的地方会被填上），
 * 但对涂鸦角色恰好是优点：玩家画的东西本来就是实心的，
 * 腋下、裆下这些凹处填实了反而不会穿帮。
 *
 * 有了体积，部件分割就能在三维里做（离哪根骨最近），
 * 每个部件一个独立网格挂一根骨 —— 和 2D 那套是同一套逻辑，
 * 只是把"像素归属"换成了"体素归属"。
 */
import * as THREE from 'three';

export interface 视盒 {
  左: number;
  右: number;
  上: number;
  下: number;
}

/** 一个视图的度量：像素 ↔ 世界 */
export interface 视图度量 {
  盒: 视盒;
  /** 世界单位 / 像素。按各自的身高归一，保证两张画出来的角色一样高 */
  缩放: number;
  宽世界: number;
}

export function 量视图(盒: 视盒, 世界高: number): 视图度量 {
  const 像素高 = Math.max(1, 盒.下 - 盒.上 + 1);
  const 缩放 = 世界高 / 像素高;
  return { 盒, 缩放, 宽世界: (盒.右 - 盒.左 + 1) * 缩放 };
}

export interface 体素场 {
  N: number;
  /** 单个体素的世界边长 */
  边长: number;
  /** 体素 (0,0,0) 角的世界坐标 */
  原点: THREE.Vector3;
  /** N³，1 = 实心 */
  占: Uint8Array;
  /** N³，-1 = 空，否则 = 属于哪根骨 */
  归属: Int16Array;
  正: 视图度量;
  侧: 视图度量;
  世界高: number;
  体素数: number;
}

/**
 * 两张剪影求交 → 体素场。
 *
 * 网格是立方体（三轴同一个边长），覆盖 max(宽, 深, 高)：
 * 用非立方体素会把球画成椭球，也会让"离骨最近"的度量在三个方向上不等价。
 */
export function 双视图体素化(
  正视: Uint8Array,
  侧视: Uint8Array,
  S: number,
  正视盒: 视盒,
  侧视盒: 视盒,
  世界高: number,
  N = 80,
  /** 正视图里被别的流程占掉的像素（轮盘）：这些地方不生成体素 */
  排除?: Uint8Array
): 体素场 {
  const 正 = 量视图(正视盒, 世界高);
  const 侧 = 量视图(侧视盒, 世界高);
  const 宽世界 = 正.宽世界;
  const 深世界 = 侧.宽世界;
  const 半跨 = (Math.max(宽世界, 深世界, 世界高) / 2) * 1.03;
  const 边长 = (2 * 半跨) / N;
  // x 以身体中线为中心、y 以身高中心为中心、z 以 0 为中心
  const 原点 = new THREE.Vector3(宽世界 / 2 - 半跨, 世界高 / 2 - 半跨, -半跨);

  const 占 = new Uint8Array(N * N * N);
  const 归属 = new Int16Array(N * N * N).fill(-1);

  const 采样 = (m: Uint8Array, px: number, py: number) => {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    if (ix < 0 || iy < 0 || ix >= S || iy >= S) return 0;
    return m[iy * S + ix];
  };

  // 侧视图的深度 0 点 = 侧视包围盒的水平中心
  const 侧中X = 侧视盒.左 + (侧视盒.右 - 侧视盒.左 + 1) / 2;
  let 体素数 = 0;

  for (let iz = 0; iz < N; iz++) {
    const wz = 原点.z + (iz + 0.5) * 边长;
    const pz = wz / 侧.缩放 + 侧中X;
    // 超出侧视图墨迹范围的行整片跳过，省掉大部分采样
    if (pz < 侧视盒.左 - 1 || pz > 侧视盒.右 + 2) continue;
    for (let iy = 0; iy < N; iy++) {
      const wy = 原点.y + (iy + 0.5) * 边长;
      if (wy < 0 || wy > 世界高) continue;
      const py侧 = 侧视盒.下 - wy / 侧.缩放;
      if (!采样(侧视, pz, py侧)) continue;
      for (let ix = 0; ix < N; ix++) {
        const wx = 原点.x + (ix + 0.5) * 边长;
        const px = wx / 正.缩放 + 正视盒.左;
        const py正 = 正视盒.下 - wy / 正.缩放;
        if (!采样(正视, px, py正)) continue;
        if (排除) {
          const ex = Math.floor(px);
          const ey = Math.floor(py正);
          if (ex >= 0 && ey >= 0 && ex < S && ey < S && 排除[ey * S + ex]) continue;
        }
        占[(iz * N + iy) * N + ix] = 1;
        体素数++;
      }
    }
  }

  return { N, 边长, 原点, 占, 归属, 正, 侧, 世界高, 体素数 };
}

/**
 * 去掉孤立体素。
 * 两张画的边缘只要差一格，就会在体素网格里留下一串孤零零的点，
 * 它们不连任何东西，只会变成飞在空中的碎渣。
 */
export function 清理孤立(场: 体素场): number {
  const { N, 占 } = 场;
  const 删: number[] = [];
  for (let iz = 1; iz < N - 1; iz++) {
    for (let iy = 1; iy < N - 1; iy++) {
      for (let ix = 1; ix < N - 1; ix++) {
        const i = (iz * N + iy) * N + ix;
        if (!占[i]) continue;
        let n = 0;
        if (占[i - 1]) n++;
        if (占[i + 1]) n++;
        if (占[i - N]) n++;
        if (占[i + N]) n++;
        if (占[i - N * N]) n++;
        if (占[i + N * N]) n++;
        if (n <= 1) 删.push(i);
      }
    }
  }
  for (const i of 删) 占[i] = 0;
  场.体素数 -= 删.length;
  return 删.length;
}

/**
 * 逐层圆化截面。
 *
 * 两个正交剪影求交，得到的每个水平截面永远是**矩形**：
 * 球在某个高度上本应是个圆，求交后变成边长 2a 的正方形，
 * 四个角凸出来 —— 画个球出来是个"圆角方块"，体积比真球大 27%。
 * （1.27 这个数是算出来的：交集体积 = 16r³/3，球 = 4πr³/3。）
 *
 * 修正：如果这一层在 x 和 z 上的跨度差不多（说明它本该是圆的），
 * 就把方形截面裁成椭圆。跨度差得多（车壳、扁躯干、两腿并排）
 * 说明本来就是扁的，不动。
 *
 * 判据除了宽深比，还看填充率：两腿并排时包围矩形很宽但中间是空的，
 * 直接按矩形裁椭圆会把两条腿各削掉一半。
 */
export function 圆化截面(场: 体素场, 阈值 = 0.15): number {
  const { N, 占 } = 场;
  let 削 = 0;
  for (let iy = 0; iy < N; iy++) {
    let x0 = N, x1 = -1, z0 = N, z1 = -1, n = 0;
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        if (!占[(iz * N + iy) * N + ix]) continue;
        n++;
        if (ix < x0) x0 = ix;
        if (ix > x1) x1 = ix;
        if (iz < z0) z0 = iz;
        if (iz > z1) z1 = iz;
      }
    }
    if (n < 8) continue;
    const a = (x1 - x0 + 1) / 2;
    const c = (z1 - z0 + 1) / 2;
    const 大 = Math.max(a, c);
    const 小 = Math.min(a, c);
    if (大 < 2 || (大 - 小) / 大 > 阈值) continue;
    // 填充率对不上（中间空着）说明不是一整块圆，别裁
    const 椭圆面积 = Math.PI * a * c;
    if (n / 椭圆面积 < 0.55) continue;

    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const i = (iz * N + iy) * N + ix;
        if (!占[i]) continue;
        const u = (ix - cx) / a;
        const v = (iz - cz) / c;
        if (u * u + v * v > 1) {
          占[i] = 0;
          削++;
        }
      }
    }
  }
  场.体素数 -= 削;
  return 削;
}

function 点段距(
  px: number, py: number, pz: number,
  a: THREE.Vector3, b: THREE.Vector3
) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const vz = b.z - a.z;
  const L2 = vx * vx + vy * vy + vz * vz;
  let t = L2 > 1e-9 ? ((px - a.x) * vx + (py - a.y) * vy + (pz - a.z) * vz) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - (a.x + vx * t);
  const dy = py - (a.y + vy * t);
  const dz = pz - (a.z + vz * t);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * 体素归属：离哪根骨最近就归哪根。
 * 3D 版的 Voronoi 分割，和 2D 那套同一个思路。
 */
export function 分配归属(
  场: 体素场,
  段们: { a: THREE.Vector3; b: THREE.Vector3 }[],
  可用?: boolean[],
  /** 距离权重，<1 表示这根骨优先抢（躯干要压住肩和胯，不然柱子被切两头） */
  权重?: number[]
): void {
  const { N, 边长, 原点, 占, 归属 } = 场;
  const 中 = 段们.map((s) => new THREE.Vector3().addVectors(s.a, s.b).multiplyScalar(0.5));
  const 半 = 段们.map((s) => s.a.distanceTo(s.b) / 2);
  const 能 = 可用 ?? 段们.map(() => true);
  const 权 = 权重 ?? 段们.map(() => 1);

  for (let iz = 0; iz < N; iz++) {
    const wz = 原点.z + (iz + 0.5) * 边长;
    for (let iy = 0; iy < N; iy++) {
      const wy = 原点.y + (iy + 0.5) * 边长;
      for (let ix = 0; ix < N; ix++) {
        const i = (iz * N + iy) * N + ix;
        if (!占[i]) continue;
        const wx = 原点.x + (ix + 0.5) * 边长;
        let 最近 = Infinity;
        let 谁 = -1;
        for (let j = 0; j < 段们.length; j++) {
          if (!能[j]) continue;
          const dx = wx - 中[j].x;
          const dy = wy - 中[j].y;
          const dz = wz - 中[j].z;
          const 到中 = Math.sqrt(dx * dx + dy * dy + dz * dz);
          // 下界剪枝：到中点的距离减半长已经是到这段的最小可能距离
          if (到中 - 半[j] >= 最近) continue;
          const d = 点段距(wx, wy, wz, 段们[j].a, 段们[j].b) * 权[j];
          if (d < 最近) {
            最近 = d;
            谁 = j;
          }
        }
        归属[i] = 谁;
      }
    }
  }
}

/** 每根骨只留自己的最大连通块，零散的边角料扔掉 */
export function 留主块(场: 体素场, 骨数: number): number {
  const { N, 归属 } = 场;
  const 见 = new Uint8Array(N * N * N);
  let 扔 = 0;
  const 栈: number[] = [];
  for (let 骨 = 0; 骨 < 骨数; 骨++) {
    const 块们: number[][] = [];
    for (let i0 = 0; i0 < N * N * N; i0++) {
      if (归属[i0] !== 骨 || 见[i0]) continue;
      const 组: number[] = [];
      见[i0] = 1;
      栈.push(i0);
      while (栈.length) {
        const i = 栈.pop()!;
        组.push(i);
        const x = i % N;
        const y = ((i / N) | 0) % N;
        const z = (i / (N * N)) | 0;
        const 邻 = [
          x > 0 ? i - 1 : -1,
          x < N - 1 ? i + 1 : -1,
          y > 0 ? i - N : -1,
          y < N - 1 ? i + N : -1,
          z > 0 ? i - N * N : -1,
          z < N - 1 ? i + N * N : -1,
        ];
        for (const j of 邻) {
          if (j < 0 || 见[j] || 归属[j] !== 骨) continue;
          见[j] = 1;
          栈.push(j);
        }
      }
      块们.push(组);
    }
    if (块们.length <= 1) continue;
    块们.sort((a, b) => b.length - a.length);
    for (let k = 1; k < 块们.length; k++) {
      for (const i of 块们[k]) {
        归属[i] = -1;
        扔++;
      }
    }
  }
  return 扔;
}

export interface 骨网格 {
  骨: number;
  位置: Float32Array;
  法线: Float32Array;
  uv: Float32Array;
  索引: Uint32Array;
  体素数: number;
  /** 旋转锚点（世界坐标）：部件绕这里转，不是绕自己的几何中心 */
  锚: THREE.Vector3;
  /** 部件包围盒（世界坐标） */
  最小: THREE.Vector3;
  最大: THREE.Vector3;
  /** 端盖顶点从这个下标开始。描边壳不能外推它们，否则端面上翻出一圈深色边 */
  盖起: number;
}

// 六个面：顶点顺序保证绕序朝外（右手定则），法线就是方向本身
const 面表: {
  法线: [number, number, number];
  角: [number, number, number][];
  /** UV 走哪张图：0 = 侧视（左右面），1 = 正视（前后面 / 顶底面） */
  图: 0 | 1;
}[] = [
  { 法线: [1, 0, 0], 角: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], 图: 0 },
  { 法线: [-1, 0, 0], 角: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], 图: 0 },
  { 法线: [0, 1, 0], 角: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], 图: 1 },
  { 法线: [0, -1, 0], 角: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], 图: 1 },
  { 法线: [0, 0, 1], 角: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], 图: 1 },
  { 法线: [0, 0, -1], 角: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], 图: 1 },
];

/**
 * 一个部件 → 一块网格。
 *
 * 面剔除：只在该方向邻居不属于本部件时生成面。邻居属于**别的骨**
 * 也算"暴露"，因为部件是独立网格 —— 各自封口，转动时不会露出空洞。
 */
export function 建骨网格(场: 体素场, 骨序: number, S: number): 骨网格 | null {
  const { N, 边长, 原点, 归属, 正, 侧 } = 场;
  const 位置: number[] = [];
  const 法线: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];
  let 体素数 = 0;
  const 锚 = new THREE.Vector3();
  const 最小 = new THREE.Vector3(Infinity, Infinity, Infinity);
  const 最大 = new THREE.Vector3(-Infinity, -Infinity, -Infinity);

  // 两张图的 UV 映射。图集是 2S×S：左半正视图、右半侧视图。
  const 正UV = (wx: number, wy: number) => {
    const px = wx / 正.缩放 + 正.盒.左;
    const py = 正.盒.下 - wy / 正.缩放;
    return [0.5 * (px / S), 1 - py / S];
  };
  const 侧UV = (wz: number, wy: number) => {
    const pz = wz / 侧.缩放 + 侧.盒.左 + (侧.盒.右 - 侧.盒.左 + 1) / 2;
    const py = 侧.盒.下 - wy / 侧.缩放;
    return [0.5 + 0.5 * (pz / S), 1 - py / S];
  };
  // 顶/底面：这一层 wy 是常数，拿正视图 UV 会把纹理压成一条线。
  // 俯视时应该用 x 当 u、z 当 v —— 等于把正视图当俯视图铺在顶上。
  const 顶UV = (wx: number, wz: number) => {
    const px = wx / 正.缩放 + 正.盒.左;
    const pz = wz / 侧.缩放 + 侧.盒.左 + (侧.盒.右 - 侧.盒.左 + 1) / 2;
    return [0.5 * (px / S), 1 - pz / S];
  };

  for (let iz = 0; iz < N; iz++) {
    for (let iy = 0; iy < N; iy++) {
      for (let ix = 0; ix < N; ix++) {
        const i = (iz * N + iy) * N + ix;
        if (归属[i] !== 骨序) continue;
        体素数++;
        锚.x += 原点.x + (ix + 0.5) * 边长;
        锚.y += 原点.y + (iy + 0.5) * 边长;
        锚.z += 原点.z + (iz + 0.5) * 边长;
        最小.x = Math.min(最小.x, 原点.x + ix * 边长);
        最小.y = Math.min(最小.y, 原点.y + iy * 边长);
        最小.z = Math.min(最小.z, 原点.z + iz * 边长);
        最大.x = Math.max(最大.x, 原点.x + (ix + 1) * 边长);
        最大.y = Math.max(最大.y, 原点.y + (iy + 1) * 边长);
        最大.z = Math.max(最大.z, 原点.z + (iz + 1) * 边长);

        for (let f = 0; f < 6; f++) {
          const [nx, ny, nz] = 面表[f].法线;
          const jx = ix + nx;
          const jy = iy + ny;
          const jz = iz + nz;
          let 邻 = -1;
          if (jx >= 0 && jy >= 0 && jz >= 0 && jx < N && jy < N && jz < N) {
            邻 = 归属[(jz * N + jy) * N + jx];
          }
          if (邻 === 骨序) continue;

          const 起 = 位置.length / 3;
          for (const [cx, cy, cz] of 面表[f].角) {
            const wx = 原点.x + (ix + cx) * 边长;
            const wy = 原点.y + (iy + cy) * 边长;
            const wz = 原点.z + (iz + cz) * 边长;
            位置.push(wx, wy, wz);
            法线.push(nx, ny, nz);
            const [u, v] =
              f === 2 || f === 3
                ? 顶UV(wx, wz)
                : 面表[f].图 === 0
                  ? 侧UV(wz, wy)
                  : 正UV(wx, wy);
            uv.push(u, v);
          }
          索引.push(起, 起 + 1, 起 + 2, 起, 起 + 2, 起 + 3);
        }
      }
    }
  }

  if (!体素数) return null;
  锚.multiplyScalar(1 / 体素数);

  // ---- 顶点法线平滑 ----
  // 体素表面是台阶：球面上每一级台阶都有一个朝上的面和一个朝外的面，
  // 光照一格格跳，看起来像千层糕。同一个角点上的几个面法线平均一下，
  // 台阶就变成连续的斜面 —— 几何还是方的，明暗是圆的。
  // 平面上的角点法线本来就一致，平均后不变，所以车壳的平面不会被搞脏。
  const 角格 = (x: number, y: number, z: number) =>
    (Math.round((x - 原点.x) / 边长) * 128 + Math.round((y - 原点.y) / 边长)) * 128 +
    Math.round((z - 原点.z) / 边长);
  const 键法线 = new Map<number, [number, number, number]>();
  const 顶点数 = 位置.length / 3;
  for (let i = 0; i < 顶点数; i++) {
    const k = 角格(位置[i * 3], 位置[i * 3 + 1], 位置[i * 3 + 2]);
    const v = 键法线.get(k);
    if (v) {
      v[0] += 法线[i * 3];
      v[1] += 法线[i * 3 + 1];
      v[2] += 法线[i * 3 + 2];
    } else {
      键法线.set(k, [法线[i * 3], 法线[i * 3 + 1], 法线[i * 3 + 2]]);
    }
  }
  for (let i = 0; i < 顶点数; i++) {
    const v = 键法线.get(角格(位置[i * 3], 位置[i * 3 + 1], 位置[i * 3 + 2]))!;
    const L = Math.hypot(v[0], v[1], v[2]) || 1;
    法线[i * 3] = v[0] / L;
    法线[i * 3 + 1] = v[1] / L;
    法线[i * 3 + 2] = v[2] / L;
  }

  return {
    骨: 骨序,
    // 像素挤出没有端盖，所有顶点都参与描边外推
    盖起: 位置.length / 3,
    位置: new Float32Array(位置),
    法线: new Float32Array(法线),
    uv: new Float32Array(uv),
    索引: new Uint32Array(索引),
    体素数,
    锚,
    最小,
    最大,
  };
}

/** 一次扫完，把每根骨的网格都建出来 */
export function 建全部网格(场: 体素场, 骨数: number, S: number): (骨网格 | null)[] {
  const 出: (骨网格 | null)[] = [];
  for (let j = 0; j < 骨数; j++) 出.push(建骨网格(场, j, S));
  return 出;
}

/**
 * 一个部件 → 一根"逐层轮廓柱"。
 *
 * 体素网格的问题在细东西上：腿只有四格宽，台阶就是腿径的四分之一，
 * 看起来是一串括号。而涂鸦角色基本都是"一层层截面摞起来"的形状，
 * 所以换个表示：每一层只取一个**轮廓环**（从该层质心朝 20 个方向射线，
 * 找最远的实心距离），相邻层之间用四边形带连起来。
 *
 * 好处：
 *   · 表面沿高度是连续的，没有台阶；
 *   · 面数少一个数量级（80 层 × 20 段 = 1600 顶点，而不是几万）；
 *   · 截面形状完全来自数据 —— 圆的层出来是圆，方的层出来是方，
 *     不需要假设"这是球"还是"这是柱"。
 *   · 斜的部件（手臂）质心逐层移动，柱子自然跟着斜。
 *
 * 体素在这里只负责两件事：算出归属（谁归哪根骨）、给出每层的轮廓。
 */
export function 建层柱网格(场: 体素场, 骨序: number, S: number, 环段 = 32): 骨网格 | null {
  const { N, 边长, 原点, 归属, 正, 占 } = 场;

  interface 层 {
    iy: number;
    cx: number;
    cz: number;
    r: Float32Array;
  }
  const 层们: 层[] = [];
  let 体素数 = 0;
  const 层掩码 = new Uint8Array(N * N);
  const 见 = new Uint8Array(N * N);
  const 栈: number[] = [];

  for (let iy = 0; iy < N; iy++) {
    层掩码.fill(0);
    let 有 = false;
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        if (归属[(iz * N + iy) * N + ix] !== 骨序) continue;
        层掩码[iz * N + ix] = 1;
        有 = true;
      }
    }
    if (!有) continue;

    // 这一层只留最大连通块。
    // Voronoi 偶尔会在同一高度留下两小块（比如手臂根和躯干各沾一点），
    // 质心落在两块中间，射线朝两边各扫一个半径，柱面就会把两块
    // 连成一个粗筒 —— 画面上是身体无缘无故胖了一圈。
    见.fill(0);
    let 最大块: number[] = [];
    for (let i0 = 0; i0 < N * N; i0++) {
      if (!层掩码[i0] || 见[i0]) continue;
      const 组: number[] = [];
      见[i0] = 1;
      栈.push(i0);
      while (栈.length) {
        const i = 栈.pop()!;
        组.push(i);
        const x = i % N;
        const z = (i / N) | 0;
        if (x > 0 && 层掩码[i - 1] && !见[i - 1]) {
          见[i - 1] = 1;
          栈.push(i - 1);
        }
        if (x < N - 1 && 层掩码[i + 1] && !见[i + 1]) {
          见[i + 1] = 1;
          栈.push(i + 1);
        }
        if (z > 0 && 层掩码[i - N] && !见[i - N]) {
          见[i - N] = 1;
          栈.push(i - N);
        }
        if (z < N - 1 && 层掩码[i + N] && !见[i + N]) {
          见[i + N] = 1;
          栈.push(i + N);
        }
      }
      if (组.length > 最大块.length) 最大块 = 组;
    }
    层掩码.fill(0);
    for (const i of 最大块) 层掩码[i] = 1;
    体素数 += 最大块.length;

    let sx = 0;
    let sz = 0;
    for (const i of 最大块) {
      sx += i % N;
      sz += (i / N) | 0;
    }
    const cx = sx / 最大块.length;
    const cz = sz / 最大块.length;

    const r = new Float32Array(环段);
    for (let k = 0; k < 环段; k++) {
      const a = (k / 环段) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let 末 = 0;
      let 穿 = 0;
      for (let t = 0.5; t < N * 0.5; t += 0.5) {
        const ix = Math.round(cx + dx * t);
        const iz = Math.round(cz + dz * t);
        if (ix < 0 || iz < 0 || ix >= N || iz >= N) break;
        if (!层掩码[iz * N + ix]) {
          // 允许穿过一小段"相邻骨的体素"：躯干的上下两头在 Voronoi 里
          // 判给了肩和胯，射线一碰就停，柱子中间粗两头细，出来是个纺锤 ——
          // 玩家画的方身子就成了球。穿几格就能接上。
          if (占[(iz * N + iy) * N + ix] && 穿 < 3) {
            穿++;
            continue;
          }
          // 质心可能落在挖空的地方（环状截面），前面一格宽容一下
          if (t > 1.2) break;
          continue;
        }
        穿 = 0;
        末 = t;
      }
      r[k] = 末;
    }
    if (!r.some((v) => v > 0)) continue;
    层们.push({ iy, cx, cz, r });
  }

  if (!层们.length) return null;

  // ---- 平滑 ----
  // 逐层宽度会因为体素栅格跳一格，柱面就是"一节粗一节细"。
  // 沿高度做两遍 [1 2 1] 滑动平均，柱面就顺了。
  const 心X = 层们.map((c) => c.cx);
  const 心Z = 层们.map((c) => c.cz);
  const 半径 = 层们.map((c) => Float32Array.from(c.r));
  if (层们.length >= 5) {
    // [1 2 1] 很轻，四遍也只是把逐层的栅格跳变抹掉，玩家画的不规则轮廓
    // 特征尺度远大于一层，不会被抹平。遍数少的话球面上会留一圈圈"千层糕"
    // 一样的横向环纹。
    for (let pass = 0; pass < 4; pass++) {
      const 旧X = [...心X];
      const 旧Z = [...心Z];
      const 旧R = 半径.map((a) => Float32Array.from(a));
      for (let i = 1; i < 层们.length - 1; i++) {
        心X[i] = (旧X[i - 1] + 2 * 旧X[i] + 旧X[i + 1]) / 4;
        心Z[i] = (旧Z[i - 1] + 2 * 旧Z[i] + 旧Z[i + 1]) / 4;
        for (let k = 0; k < 环段; k++) {
          半径[i][k] = (旧R[i - 1][k] + 2 * 旧R[i][k] + 旧R[i + 1][k]) / 4;
        }
      }
    }
  }

  // ---- 半径保底 ----
  // 手臂末端、脚掌这些地方，体素只占一两层，射线扫出来的半径接近 0，
  // 柱子会收成一个尖 —— 看起来像根针。取半径中位数的一小部分当底线，
  // 末端就是个圆头而不是针尖。
  const 半径池: number[] = [];
  for (const c of 层们) for (const v of c.r) if (v > 0) 半径池.push(v);
  半径池.sort((a, b) => a - b);
  const 中位 = 半径池[半径池.length >> 1] ?? 1;
  // 0.2 太狠：球顶最后一层本来就该收得很细，保底一撑就是一个平台，
  // 端盖再盖上去就成了头顶的一个小方块。
  const 保底 = Math.max(0.5, 中位 * 0.15);
  const 主R = 半径池[半径池.length - 1] ?? 1;

  // ---- 顶点 ----
  const 位置: number[] = [];
  const uv: number[] = [];
  const 索引: number[] = [];
  const 最小 = new THREE.Vector3(Infinity, Infinity, Infinity);
  const 最大 = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const 锚 = new THREE.Vector3();
  const 层Y: number[] = [];

  // 首末层各外扩 1.5 层：相邻骨的柱子在这里重叠，平端盖被埋进对方体内。
  // 不外扩的话，两个端盖正好面对面贴住，光照下一个朝上一个朝下，
  // 关节处就是一道黑缝 —— 看起来像腿断了。
  const 末 = 层们.length - 1;

  // 整根柱共用一个采样点：部件正中的那一点。位置取中位层，避开首末层
  // 因为外扩而落到别的部件上的情况。
  const 中i = 层们.length >> 1;
  const px心 = (原点.x + 心X[中i] * 边长) / 正.缩放 + 正.盒.左;
  const py中 = 正.盒.下 - (原点.y + (层们[中i].iy + 0.5) * 边长) / 正.缩放;

  for (let i = 0; i < 层们.length; i++) {
    const c = 层们[i];
    const 扩 = i === 0 ? -1.5 : i === 末 ? 1.5 : 0;
    const wy = 原点.y + (c.iy + 0.5 + 扩) * 边长;
    层Y.push(wy);
    锚.x += 原点.x + 心X[i] * 边长;
    锚.y += wy;
    锚.z += 原点.z + 心Z[i] * 边长;
    for (let k = 0; k < 环段; k++) {
      const a = (k / 环段) * Math.PI * 2;
      const rr = Math.max(保底, 半径[i][k]);
      const wx = 原点.x + (心X[i] + Math.cos(a) * rr) * 边长;
      const wz = 原点.z + (心Z[i] + Math.sin(a) * rr) * 边长;
      位置.push(wx, wy, wz);
      最小.set(Math.min(最小.x, wx), Math.min(最小.y, wy), Math.min(最小.z, wz));
      最大.set(Math.max(最大.x, wx), Math.max(最大.y, wy), Math.max(最大.z, wz));
      // UV 一律落在正视图那半区（u < 0.5）。在两半区之间混合 u 是个坑：
      // 混合值会落在 0.5 附近，而 0.5 正好是两张图的分界线，两边都是空白，
      // 整个模型就白了。
      //
      // 不再逐顶点去采墨迹：顶点本来就压在墨迹轮廓上，采到的全是描边 ——
      // 侧面是一整片深色，头顶是深色圆环，柱身两端是深色横带。
      // 描边交给几何壳，纹理只负责"这个部件是什么颜色"。
      uv.push(0.5 * (px心 / S), 1 - py中 / S);
    }
  }
  锚.multiplyScalar(1 / 层们.length);

  // ---- 侧壁 ----
  for (let i = 0; i < 层们.length - 1; i++) {
    // 断层（中间缺了几层）不要硬连，否则会拉出一根斜带
    if (层们[i + 1].iy - 层们[i].iy > 2) continue;
    const a0 = i * 环段;
    const b0 = (i + 1) * 环段;
    for (let k = 0; k < 环段; k++) {
      const k1 = (k + 1) % 环段;
      索引.push(a0 + k, b0 + k, b0 + k1, a0 + k, b0 + k1, a0 + k1);
    }
  }

  // ---- 封顶封底 ----
  // 从 +y 俯视，x 向右、z 向下，θ 增大是顺时针；
  // 所以顶盖要写 (心, k+1, k) 才朝上，底盖反过来。
  //
  // 中心点往外推半个半径，端面就是圆顶而不是平盘 ——
  // 平盘 + 描边壳会在头顶显出一个"深色圆环"，像给角色扣了个盖。
  const 加盖 = (层序: number, 朝上: boolean) => {
    const wy = 层Y[层序];
    let 和 = 0;
    for (let k = 0; k < 环段; k++) 和 += Math.max(保底, 半径[层序][k]);
    // 半径是"格数"，要乘边长才是世界单位
    const R = (和 / 环段) * 边长;
    // 端盖补的是"体素球被切掉的那一小块球冠"。球顶就在最后一层之上一个层高
    // 附近，所以高度跟着层高走；按半径比例补（0.75R）会把头补成一顶高帽子。
    // 细肢体半径小于 1.5 层时反过来用半径，端头才是圆头而不是平口。
    // 端盖补的是"体素球被切掉的那一小块球冠"。高度用球冠公式反推：
    // 已知底半径 r 和球的主半径 主R，缺的高度就是 主R - √(主R² - r²)。
    // 按比例拍（0.75r）会两头出错 —— 球顶补出一个小尖，手臂上补出
    // 一个从侧面顶出来的疙瘩。r ≥ 主R（圆柱端头）时退化成半球。
    // 末层半径接近主半径 = 柱体（方头、方身子、圆柱），端面就该是平的；
    // 只有明显收窄（球顶）才补球冠。不分这个的话方头会被补成圆顶。
    const r格 = 和 / 环段;
    const 收窄 = r格 < 主R * 0.8;
    const 缺 = 收窄 ? 主R - Math.sqrt(Math.max(0, 主R * 主R - r格 * r格)) : 0;
    const 凸 = Math.max(0.5, 缺) * 边长;
    // 端盖整片取"部件正中"的颜色（和柱身同一个采样点）。
    const 上uv = 0.5 * (px心 / S);
    const 下uv = 1 - py中 / S;

    // 端盖用"球冠"参数化：给定底半径 R 和高 凸，反推出球半径，
    // 再沿球面切分。用椭球参数化（缩=cos、抬=sin·凸）在底圈是垂直的，
    // 和柱身最后一层 58° 的斜面接不上 —— 描边壳一裹就是一段"烟囱"。
    // 球冠在底圈的切线正好接住柱身，顶也就顺了。
    const 球R = (R * R + 凸 * 凸) / (2 * 凸);
    const 基Y = Math.sqrt(Math.max(0, 球R * 球R - R * R));
    const θ0 = Math.asin(Math.min(1, R / 球R));
    const 段 = 6;
    let 前环 = 层序 * 环段;
    // 只到 段-1：j=段 时缩到 0，整圈顶点缩到同一个点，全是退化三角形，
    // 法线算出来是 NaN —— 头顶那块硬邦邦的方形凸块就是这么来的。
    // 最后一圈之后直接连中心顶点。
    for (let j = 1; j < 段; j++) {
      const θ = θ0 * (1 - j / 段);
      const 缩 = (球R * Math.sin(θ)) / R;
      const 抬 = 球R * Math.cos(θ) - 基Y;
      const 起 = 位置.length / 3;
      for (let k = 0; k < 环段; k++) {
        const a = (k / 环段) * Math.PI * 2;
        const rr = Math.max(保底, 半径[层序][k]) * 缩;
        const wx = 原点.x + (心X[层序] + Math.cos(a) * rr) * 边长;
        const wz = 原点.z + (心Z[层序] + Math.sin(a) * rr) * 边长;
        const yy = wy + (朝上 ? 抬 : -抬);
        位置.push(wx, yy, wz);
        最小.set(Math.min(最小.x, wx), Math.min(最小.y, yy), Math.min(最小.z, wz));
        最大.set(Math.max(最大.x, wx), Math.max(最大.y, yy), Math.max(最大.z, wz));
        uv.push(上uv, 下uv);
      }
      for (let k = 0; k < 环段; k++) {
        const k1 = (k + 1) % 环段;
        if (朝上) 索引.push(前环 + k, 起 + k, 起 + k1, 前环 + k, 起 + k1, 前环 + k1);
        else 索引.push(前环 + k, 起 + k1, 起 + k, 前环 + k, 前环 + k1, 起 + k1);
      }
      前环 = 起;
    }

    const 心 = 位置.length / 3;
    const 顶Y = wy + (朝上 ? 凸 : -凸);
    位置.push(原点.x + 心X[层序] * 边长, 顶Y, 原点.z + 心Z[层序] * 边长);
    最小.set(Math.min(最小.x, 位置[心 * 3]), Math.min(最小.y, 顶Y), Math.min(最小.z, 位置[心 * 3 + 2]));
    最大.set(Math.max(最大.x, 位置[心 * 3]), Math.max(最大.y, 顶Y), Math.max(最大.z, 位置[心 * 3 + 2]));
    uv.push(上uv, 下uv);
    for (let k = 0; k < 环段; k++) {
      const k1 = (k + 1) % 环段;
      if (朝上) 索引.push(心, 前环 + k1, 前环 + k);
      else 索引.push(心, 前环 + k, 前环 + k1);
    }
  };
  const 底盖起 = 层们.length * 环段;
  加盖(0, false);
  const 底盖止 = 位置.length / 3;
  加盖(层们.length - 1, true);

  // ---- 法线 ----
  // 不能用 computeVertexNormals：它按面平均，而层柱是一圈圈圆台拼的，
  // 相邻圆台的倾角在层边界上跳一下，法线就跟着跳 —— 球面上会显出一圈圈
  // "千层糕"横纹，半径序列明明很平滑也救不回来。
  // 按旋转体的母线直接算法线：径向单位向量 + 高度分量 -dr/dy。
  // 圆柱 dr/dy=0 → 法线水平；球上半 dr/dy<0 → 法线朝上。逐层连续。
  const 法线 = new Float32Array(位置.length);
  for (let i = 0; i < 层们.length; i++) {
    const cxw = 原点.x + 心X[i] * 边长;
    const czw = 原点.z + 心Z[i] * 边长;
    const 上 = Math.min(i + 1, 末);
    const 下 = Math.max(i - 1, 0);
    const 跨Y = 层Y[上] - 层Y[下] || 边长;
    for (let k = 0; k < 环段; k++) {
      const o = (i * 环段 + k) * 3;
      const dx = 位置[o] - cxw;
      const dz = 位置[o + 2] - czw;
      const 平 = Math.hypot(dx, dz) || 1;
      const dr = (Math.max(保底, 半径[上][k]) - Math.max(保底, 半径[下][k])) * 边长;
      const 斜 = dr / 跨Y;
      const 长 = Math.hypot(1, 斜);
      法线[o] = dx / 平 / 长;
      法线[o + 1] = -斜 / 长;
      法线[o + 2] = dz / 平 / 长;
    }
  }
  // 端盖顶点：从端盖所在层的中心向外辐射，球冠才有一点点明暗过渡
  const 盖法 = (起: number, 止: number, 层序: number) => {
    const cxw = 原点.x + 心X[层序] * 边长;
    const czw = 原点.z + 心Z[层序] * 边长;
    const cyw = 层Y[层序];
    for (let v = 起; v < 止; v++) {
      const o = v * 3;
      const dx = 位置[o] - cxw;
      const dy = 位置[o + 1] - cyw;
      const dz = 位置[o + 2] - czw;
      const 长 = Math.hypot(dx, dy, dz) || 1;
      法线[o] = dx / 长;
      法线[o + 1] = dy / 长;
      法线[o + 2] = dz / 长;
    }
  };
  盖法(底盖起, 底盖止, 0);
  盖法(底盖止, 位置.length / 3, 末);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(位置, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(法线, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(索引);

  return {
    骨: 骨序,
    // 像素挤出没有端盖，所有顶点都参与描边外推
    盖起: 位置.length / 3,
    位置: new Float32Array(位置),
    法线: new Float32Array(法线),
    uv: new Float32Array(uv),
    索引: new Uint32Array(索引),
    体素数,
    锚,
    最小,
    最大,
  };
}

/** 把骨网格转成 BufferGeometry（顶点已经是世界坐标） */
export function 网格转几何(g: 骨网格): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.位置, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.法线, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(g.索引, 1));
  return geo;
}
