/**
 * 团块软体
 * ---------------------------------------------------------------
 * 圆球 / 史莱姆 / 蛆 这一族没有四肢，整团的表演**全在顶点上**：
 * 压扁、摊宽、顶部滞后、液面波动。原版 `黄色史莱姆模型` 就是这么做的
 * （原始顶点 + 高倍/宽倍 + 行进纵波），这里把同一套手感搬到玩家画的团块上。
 *
 * 为什么不用骨骼 scale：
 *   · scale 是刚性的，整团等比缩 —— 压扁时底边跟着往上收，不是悬空就是陷进地里；
 *   · 更要紧的是**没有滞后**。果冻的观感全在"底部先到、顶部晚半拍再回弹"，
 *     刚性 scale 出来是硬塑料。
 * 所以这里在顶点上按高度分配滞后权：底不动（跟当帧目标），顶跟弹簧。
 *
 * 体积守恒也照原版的口径：`宽 = 1/√高`，压得越扁摊得越开。
 */
import * as THREE from 'three';

/** 这一帧团块该变成什么样（上层算好再传进来） */
export interface 团块目标 {
  /** 横向拉伸，1 = 原样 */
  挤X: number;
  /** 竖向拉伸，1 = 原样，<1 压扁 */
  挤Y: number;
  /** 侧倾（弧度，绕 z，和 `枢轴.rotation.z` 同一口径） */
  侧倾: number;
  /** 俯仰（弧度，绕 x，和 `模型组.rotation.x` 同一口径） */
  俯仰: number;
}

/** 这一帧实际出来的形状，给骨用 */
export interface 团块形貌 {
  /** 顶部实际的竖向倍率（滞后后的） */
  压: number;
  /** 最宽处的横向倍率 */
  横: number;
  /** 顶部横向摆幅（世界单位） */
  摆X: number;
  /** 顶部前后摆幅（世界单位） */
  摆Z: number;
}

interface 构造参数 {
  /** 要一起变形的几何：第一个当"量尺寸"的基准（体），后面的是描边壳 */
  几何: THREE.BufferGeometry[];
  /** 跟着形变走的骨（团块模板里的 顶 / 左 / 右） */
  骨?: { 顶?: THREE.Bone; 左?: THREE.Bone; 右?: THREE.Bone };
}

const 弹簧劲 = 676; // ω ≈ 26 rad/s
const 弹簧阻 = 13.5; // ζ ≈ 0.26：冲过头四成再荡回来，约 0.6 秒落定
const 倾摆系 = 0.8; // 剪切式侧倾：0.8 比刚性旋转软，像肉不像板
const 倾摆最高 = 0.62; // 摆幅上限（占高度的比），别把团块甩成一根面条

function 夹(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

export class 团块形变 {
  /** 局部最低点（世界单位，相对骨根） */
  readonly 底: number;
  /** 局部总高 */
  readonly 高: number;
  /** 局部半宽 */
  readonly 半宽: number;

  private 几何: THREE.BufferGeometry[];
  private 基: Float32Array[];
  private 骨: 构造参数['骨'];

  // 弹簧状态。首帧直接吸到目标上，否则一生成就先弹一下
  private 垂 = 1;
  private 垂速 = 0;
  private 倾X = 0;
  private 倾X速 = 0;
  private 倾Z = 0;
  private 倾Z速 = 0;
  private 波相 = 0;
  private 首帧 = true;
  private 上次 = '';

  constructor(参数: 构造参数) {
    this.几何 = 参数.几何;
    this.骨 = 参数.骨;
    const 基准 = 参数.几何[0];
    if (!基准.boundingBox) 基准.computeBoundingBox();
    const 盒 = 基准.boundingBox!;
    this.底 = 盒.min.y;
    this.高 = Math.max(1e-4, 盒.max.y - 盒.min.y);
    this.半宽 = Math.max(1e-4, (盒.max.x - 盒.min.x) / 2);

    // 顶点基准值拷一份。之后每帧都从这份重新算，不在上一帧结果上累加
    // —— 累加会漂：来回压几次团块就慢慢塌了。
    this.基 = 参数.几何.map((g) => Float32Array.from(g.attributes.position.array as Float32Array));
  }

  /**
   * 推一帧。
   * @param dt 秒（调用方已经夹过上限）
   * @param 目标 这一帧的目标形状
   * @param 速度 角色速度，只影响液面波幅
   */
  步进(dt: number, 目标: 团块目标, 速度 = 0): 团块形貌 {
    const 目Y = 夹(目标.挤Y, 0.42, 1.95);
    const 目X = 夹(目标.挤X, 0.6, 2.3);
    // 侧倾/俯仰是角度，先换成"顶部横向摆多少"，再夹摆幅
    const 目倾X = 夹(-目标.侧倾, -0.5, 0.5) * 倾摆系;
    const 目倾Z = 夹(目标.俯仰, -0.5, 0.5) * 倾摆系;

    // 半隐式欧拉 + 细分步长：ω²·dt 超过 0.25 就会炸
    const h = Math.min(0.05, Math.max(0.001, dt));
    const 步 = Math.max(1, Math.ceil(h / 0.008));
    const 小h = h / 步;
    const 衰 = Math.exp(-弹簧阻 * 小h);
    for (let k = 0; k < 步; k++) {
      this.垂速 = (this.垂速 + (目Y - this.垂) * 弹簧劲 * 小h) * 衰;
      this.垂 += this.垂速 * 小h;
      this.倾X速 = (this.倾X速 + (目倾X - this.倾X) * 弹簧劲 * 小h) * 衰;
      this.倾X += this.倾X速 * 小h;
      this.倾Z速 = (this.倾Z速 + (目倾Z - this.倾Z) * 弹簧劲 * 小h) * 衰;
      this.倾Z += this.倾Z速 * 小h;
    }
    if (this.首帧) {
      this.垂 = 目Y;
      this.倾X = 目倾X;
      this.倾Z = 目倾Z;
      this.垂速 = this.倾X速 = this.倾Z速 = 0;
      this.首帧 = false;
    }

    // 液面波：速度越快波幅越大、跑得越快；静止也留一点点，团块看着是活的
    const 波幅 = this.高 * (0.010 + Math.min(0.032, Math.abs(速度) * 0.00045));
    this.波相 += (2.2 + Math.abs(速度) * 0.28) * h;

    // 全部参数都没动、弹簧也停了 → 不必再写一遍顶点
    const 印记 = `${目Y.toFixed(4)}|${目X.toFixed(4)}|${目倾X.toFixed(4)}|${目倾Z.toFixed(4)}|${this.波相.toFixed(2)}`;
    const 停了 =
      印记 === this.上次 &&
      Math.abs(this.垂 - 目Y) < 2e-4 &&
      Math.abs(this.倾X - 目倾X) < 2e-4 &&
      Math.abs(this.倾Z - 目倾Z) < 2e-4;
    if (停了) return this.形貌(目X);

    this.上次 = 印记;
    this.写顶点(目Y, 目X, 波幅);
    const 貌 = this.形貌(目X);
    this.写骨(貌, 目Y);
    return 貌;
  }

  private 形貌(目X: number): 团块形貌 {
    const 压 = this.垂;
    const 横 = Math.max(目X, 1 / Math.sqrt(Math.max(0.35, 压)));
    return {
      压,
      横,
      摆X: this.倾X * this.高,
      摆Z: this.倾Z * this.高,
    };
  }

  private 写顶点(目Y: number, 目X: number, 波幅: number) {
    const 底 = this.底;
    const 高 = this.高;
    const 摆X = this.倾X * 高;
    const 摆Z = this.倾Z * 高;
    for (let g = 0; g < this.几何.length; g++) {
      const 位 = this.几何[g].attributes.position as THREE.BufferAttribute;
      const 基 = this.基[g];
      const 写 = 位.array as Float32Array;
      for (let i = 0; i < 基.length; i += 3) {
        const x0 = 基[i];
        const y0 = 基[i + 1];
        const z0 = 基[i + 2];
        const u = 夹((y0 - 底) / 高, 0, 1);
        // 两端导数为 0：底边不跟着动，顶边也不会被"折"出一道棱
        const 权 = u * u * (3 - 2 * u);
        // 底部跟当帧目标，顶部跟弹簧 —— 中间的差就是"晚半拍"那一下
        const 压 = 目Y + (this.垂 - 目Y) * 权;
        const 横 = Math.max(目X, 1 / Math.sqrt(Math.max(0.35, 压)));
        const 波 = Math.sin(this.波相 - u * 4.4) * 波幅 * 权;
        写[i] = x0 * 横 + 摆X * 权 * u;
        写[i + 1] = 底 + (y0 - 底) * 压 + 波;
        写[i + 2] = z0 * 横 + 摆Z * 权 * u;
      }
      位.needsUpdate = true;
      this.几何[g].computeVertexNormals();
    }
  }

  /**
   * 骨跟着形变走。
   *
   * 顶 / 左 / 右 这三根在团块上没有挂几何（整团是一个部件），
   * 但它们得如实反映"肉现在到哪了"：不然诊断里看是 4 根骨、实际只有 1 根活，
   * 以后要往顶上挂顶帽子、往两边挂个挂点，全都会挂在原始球面上。
   *
   * 用的是**和顶点同一套公式**（按高度 u 分配滞后权），不是"顶骨 = 高×压" ——
   * 顶骨不在球顶而在 0.75 高处（拟合团块就是这么落的），
   * 按球顶算它会先跳一下再跟着走。
   */
  private 写骨(貌: 团块形貌, 目Y: number) {
    const 高 = this.高;
    const 摆X = this.倾X * 高;
    const 摆Z = this.倾Z * 高;
    const 摆 = (b: THREE.Bone | undefined) => {
      if (!b) return;
      // 基准只记一次：拿上一帧的结果当基准会一路累乘，几秒钟就摊成一张饼
      if (b.userData.基Y === undefined) b.userData.基Y = b.position.y;
      if (b.userData.基X === undefined) b.userData.基X = b.position.x;
      const 基Y = b.userData.基Y as number;
      const 基X = b.userData.基X as number;
      // 骨的局部原点在团块底部（核心骨就落在 盒.下），所以 u 直接除总高
      const u = 夹(基Y / 高, 0, 1);
      const 权 = u * u * (3 - 2 * u);
      const 压 = 目Y + (this.垂 - 目Y) * 权;
      const 横 = Math.max(貌.横, 1 / Math.sqrt(Math.max(0.35, 压)));
      b.position.y = 基Y * 压;
      b.position.x = 基X * 横 + 摆X * 权 * u;
      b.position.z = 摆Z * 权 * u;
    };
    摆(this.骨?.顶);
    摆(this.骨?.左);
    摆(this.骨?.右);
  }

  销毁() {
    this.几何.length = 0;
    this.基.length = 0;
    this.骨 = undefined;
  }
}
