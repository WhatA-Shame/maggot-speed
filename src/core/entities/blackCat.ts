import * as THREE from 'three';
import {
  基类模型,
  参数定义,
  受力补偿环境,
  角色惯性器,
  获取局部地面高度,
  平滑阶跃,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  黑猫模型基准缩放,
  黑猫骨骼定义列表,
  获取黑猫模型数据,
  创建黑猫贴图,
} from '../assets/blackCatTripoData.ts';

interface 黑猫残影槽 {
  组: THREE.Group;
  材质: THREE.MeshBasicMaterial;
  世界坐标: THREE.Vector3;
  世界四元数: THREE.Quaternion;
  存活时间: number;
  寿命: number;
}

const _猫临时位 = new THREE.Vector3();
const _猫临时旋 = new THREE.Quaternion();
const _猫临时后 = new THREE.Vector3();
const _臂原轴 = new THREE.Vector3();
const _臂目标 = new THREE.Vector3();
const _臂绕轴 = new THREE.Vector3();
const _臂肘向 = new THREE.Vector3();
const _臂前轴 = new THREE.Vector3(0, 0, 1);
const _臂上轴 = new THREE.Vector3();
const _臂肘目 = new THREE.Vector3();
const _臂肘旋 = new THREE.Quaternion();
const _臂腕旋 = new THREE.Quaternion();
const _足世位L = new THREE.Vector3();
const _足世位R = new THREE.Vector3();
const _趾世位L = new THREE.Vector3();
const _趾世位R = new THREE.Vector3();
const _跟世位L = new THREE.Vector3();
const _跟世位R = new THREE.Vector3();

export class 心狠手辣喵模型 extends 基类模型 {
  private 总枢!: THREE.Group;
  private 根体枢!: THREE.Group;
  private 猫身网格!: THREE.SkinnedMesh;
  private 骨架!: THREE.Skeleton;
  private 骨骼表: THREE.Bone[] = [];

  // 23 节自动绑定骨骼快捷引用
  private 盆骨!: THREE.Bone;
  private 腰骨!: THREE.Bone;
  private 胸骨!: THREE.Bone;
  private 颈骨!: THREE.Bone;
  private 头骨!: THREE.Bone;
  private 左耳骨!: THREE.Bone;
  private 右耳骨!: THREE.Bone;
  private 左肩骨!: THREE.Bone;
  private 左肘骨!: THREE.Bone;
  private 左腕骨!: THREE.Bone;
  private 右肩骨!: THREE.Bone;
  private 右肘骨!: THREE.Bone;
  private 右腕骨!: THREE.Bone;
  private 左髋骨!: THREE.Bone;
  private 左膝骨!: THREE.Bone;
  private 左踝骨!: THREE.Bone;
  private 右髋骨!: THREE.Bone;
  private 右膝骨!: THREE.Bone;
  private 右踝骨!: THREE.Bone;
  private 尾骨群: THREE.Bone[] = [];

  private 左匕首根!: THREE.Group;
  private 右匕首根!: THREE.Group;
  private 左足底挂点!: THREE.Object3D;
  private 右足底挂点!: THREE.Object3D;
  private 左趾底挂点!: THREE.Object3D;
  private 右趾底挂点!: THREE.Object3D;
  private 左跟底挂点!: THREE.Object3D;
  private 右跟底挂点!: THREE.Object3D;
  private 盆骨基准高 = 0.260 * 黑猫模型基准缩放;
  private 盆骨基准Z = -0.020 * 黑猫模型基准缩放;

  private 眩晕星环!: THREE.Group;
  private 残影队列: 黑猫残影槽[] = [];
  private 残影计时 = 0;

  private 惯性 = new 角色惯性器();
  private 步态相位 = 0;
  private 失控旋角 = 0;
  private 已首帧定型 = false;
  private 平滑态 = {
    盆偏X: 0,
    盆抬Y: 0,
    盆偏Z: 0,
    盆仰X: 0.14,
    盆转Y: 0,
    盆歪Z: 0,
    腰曲X: 0.54,
    腰偏Y: 0,
    腰歪Z: 0,
    胸弓X: 0.56,
    胸偏Y: 0,
    胸歪Z: 0,
    颈仰X: -0.58,
    头仰X: -0.46,
    头偏Y: 0,
    头歪Z: 0,
    左臂X: 0.16,
    左臂Y: -0.26,
    左臂Z: 0.94,
    左肘屈: 2.26,
    左肘抬: 1.0,
    左腕翻: 0,
    左腕偏: 0.42,
    左腕转: -0.92,
    右臂X: 0.16,
    右臂Y: -0.26,
    右臂Z: 0.94,
    右肘屈: 2.26,
    右肘抬: 1.0,
    右腕翻: 0,
    右腕偏: -0.42,
    右腕转: 0.92,
    左髋X: -0.78,
    左髋Z: 0.08,
    左膝X: 1.26,
    左踝X: -0.02,
    右髋X: -0.92,
    右髋Z: -0.08,
    右膝X: 1.44,
    右踝X: 0.02,
    尾抬基: 0.22,
    尾摆幅: 0.26,
    尾摆速: 2.8,
    尾甩偏: 0,
    接地锁混: 1,
    步态混: 0,
    腿步幅: 0,
    抬腿幅: 0,
    抬髋幅: 0,
    步震幅: 0,
    臂摆Z: 0,
  };

  constructor() {
    super(
      'blackcat',
      '心狠手辣喵',
      '弓着黑背戴眼罩的坏猫刺客，自动绑定骨架驱动全身动作，两爪反握双匕首贴地猛冲'
    );
    this.参数 = {
      体格大小: 1.0,
      弓背狠度: 1.0,
      匕首长度: 1.0,
    };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '猫有多大', 类型: '数字', 最小值: 0.78, 最大值: 1.32, 步长: 0.04, 默认值: 1.0 },
      { 键: '弓背狠度', 名称: '弓背多深', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
      { 键: '匕首长度', 名称: '刀有多长', 类型: '数字', 最小值: 0.7, 最大值: 1.5, 步长: 0.05, 默认值: 1.0 },
    ];
  }

  构建() {
    this.已首帧定型 = false;
    this.失控旋角 = 0;
    const k = Number(this.参数.体格大小) || 1.0;
    const 刃倍 = Number(this.参数.匕首长度) || 1.0;
    const S = 黑猫模型基准缩放 * k;
    this.盆骨基准高 = 黑猫骨骼定义列表[0].世界位[1] * S;
    this.盆骨基准Z = 黑猫骨骼定义列表[0].世界位[2] * S;

    this.总枢 = new THREE.Group();
    this.总枢.name = '心狠手辣喵总枢';
    this.模型组.add(this.总枢);

    this.根体枢 = new THREE.Group();
    this.根体枢.name = '黑猫根体枢';
    this.总枢.add(this.根体枢);

    // 1. 生成缩放后的原始蒙皮几何体
    const 数据 = 获取黑猫模型数据();
    const 位置 = new Float32Array(数据.位置.length);
    for (let i = 0; i < 数据.位置.length; i++) {
      位置[i] = 数据.位置[i] * S;
    }

    const 几何 = new THREE.BufferGeometry();
    几何.setAttribute('position', new THREE.BufferAttribute(位置, 3));
    几何.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(数据.法线), 3));
    几何.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(数据.UV), 2));
    几何.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(数据.骨索引), 4));
    几何.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(数据.骨权重), 4));
    几何.setIndex(new THREE.BufferAttribute(new Uint16Array(数据.索引), 1));

    const 贴图 = 创建黑猫贴图();
    const 猫身材质 = new THREE.MeshStandardMaterial({
      color: 贴图 ? 0xffffff : 0x1a1d28,
      ...(贴图 ? { map: 贴图 } : {}),
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    // 2. 构建 23 节树形骨架并挂载到根体枢
    this.骨骼表 = [];
    for (const 定义 of 黑猫骨骼定义列表) {
      const 骨 = new THREE.Bone();
      骨.name = 定义.名称;
      if (定义.父下标 < 0) {
        骨.position.set(
          定义.世界位[0] * S,
          定义.世界位[1] * S,
          定义.世界位[2] * S
        );
        this.根体枢.add(骨);
      } else {
        const 父定义 = 黑猫骨骼定义列表[定义.父下标];
        骨.position.set(
          (定义.世界位[0] - 父定义.世界位[0]) * S,
          (定义.世界位[1] - 父定义.世界位[1]) * S,
          (定义.世界位[2] - 父定义.世界位[2]) * S
        );
        this.骨骼表[定义.父下标].add(骨);
      }
      this.骨骼表.push(骨);
    }

    this.盆骨 = this.骨骼表[0];
    this.腰骨 = this.骨骼表[1];
    this.胸骨 = this.骨骼表[2];
    this.颈骨 = this.骨骼表[3];
    this.头骨 = this.骨骼表[4];
    this.左耳骨 = this.骨骼表[5];
    this.右耳骨 = this.骨骼表[6];
    this.左肩骨 = this.骨骼表[7];
    this.左肘骨 = this.骨骼表[8];
    this.左腕骨 = this.骨骼表[9];
    this.右肩骨 = this.骨骼表[10];
    this.右肘骨 = this.骨骼表[11];
    this.右腕骨 = this.骨骼表[12];
    this.左髋骨 = this.骨骼表[13];
    this.左膝骨 = this.骨骼表[14];
    this.左踝骨 = this.骨骼表[15];
    this.右髋骨 = this.骨骼表[16];
    this.右膝骨 = this.骨骼表[17];
    this.右踝骨 = this.骨骼表[18];
    this.尾骨群 = [
      this.骨骼表[19],
      this.骨骼表[20],
      this.骨骼表[21],
      this.骨骼表[22],
    ];

    // 3. 绑定蒙皮网格（位于总枢下，根体枢移动时与骨骼一起自然运动）
    this.猫身网格 = new THREE.SkinnedMesh(几何, 猫身材质);
    this.猫身网格.name = '心狠手辣喵蒙皮身';
    this.猫身网格.castShadow = true;
    this.猫身网格.receiveShadow = true;
    this.猫身网格.frustumCulled = false;
    this.总枢.add(this.猫身网格);

    this.总枢.updateMatrixWorld(true);
    this.骨架 = new THREE.Skeleton(this.骨骼表);
    this.猫身网格.bind(this.骨架);

    // 4. 左右猫爪装配反握弯刃刺客双匕首
    const 暗红柄材 = new THREE.MeshStandardMaterial({
      color: 0x9f1239,
      roughness: 0.62,
      metalness: 0.08,
    });
    const 金扣材 = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.28,
      metalness: 0.86,
    });
    const 寒铁刃材 = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.16,
      metalness: 0.92,
      side: THREE.DoubleSide,
    });

    const 造匕首 = (sx: number, 腕骨: THREE.Bone, 前缀: string) => {
      const 匕首根 = new THREE.Group();
      匕首根.name = `${前缀}匕首根`;
      // 放在猫爪掌心处：沿小臂反手伸出弯刃
      匕首根.position.set(sx * 0.048 * S, -0.008 * S, 0.012 * S);
      匕首根.rotation.set(Math.PI * 0.52, 0, sx * 0.28);

      const 刀柄 = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.020 * k, 0.14 * k, 6, 12),
        暗红柄材
      );
      匕首根.add(刀柄);

      const 刀环尾 = new THREE.Mesh(
        new THREE.TorusGeometry(0.024 * k, 0.0075 * k, 8, 14),
        金扣材
      );
      刀环尾.position.y = 0.095 * k;
      匕首根.add(刀环尾);

      const 护手横 = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.013 * k, 0.095 * k, 6, 10),
        金扣材
      );
      护手横.rotation.z = Math.PI / 2;
      护手横.position.y = -0.085 * k;
      匕首根.add(护手横);

      const 刃形 = new THREE.Shape();
      刃形.moveTo(0, 0);
      刃形.quadraticCurveTo(0.036 * k, -0.15 * k * 刃倍, 0.022 * k, -0.32 * k * 刃倍);
      刃形.quadraticCurveTo(0.009 * k, -0.44 * k * 刃倍, -0.012 * k, -0.52 * k * 刃倍);
      刃形.quadraticCurveTo(-0.022 * k, -0.36 * k * 刃倍, -0.024 * k, -0.17 * k * 刃倍);
      刃形.quadraticCurveTo(-0.020 * k, -0.05 * k * 刃倍, -0.013 * k, 0);
      刃形.closePath();
      const 弯刃几 = new THREE.ExtrudeGeometry(刃形, {
        depth: 0.010 * k,
        bevelEnabled: true,
        bevelThickness: 0.004 * k,
        bevelSize: 0.004 * k,
        bevelSegments: 2,
      });
      弯刃几.rotateY(Math.PI / 2);
      弯刃几.translate(-0.005 * k, -0.090 * k, 0);
      const 主刃 = new THREE.Mesh(弯刃几, 寒铁刃材);
      主刃.castShadow = true;
      匕首根.add(主刃);

      腕骨.add(匕首根);
      return 匕首根;
    };

    this.左匕首根 = 造匕首(1, this.左腕骨, '左');
    this.右匕首根 = 造匕首(-1, this.右腕骨, '右');

    // 5. 足底、脚尖、脚跟贴地参考挂点（脚尖掂地时精准以趾尖落地面，脚跟清晰离地）
    const 踝偏Y = -黑猫骨骼定义列表[15].世界位[1] * S;
    this.左足底挂点 = new THREE.Object3D();
    this.左足底挂点.name = '左足底挂点';
    this.左足底挂点.position.set(0, 踝偏Y, 0.025 * S);
    this.左踝骨.add(this.左足底挂点);

    this.右足底挂点 = new THREE.Object3D();
    this.右足底挂点.name = '右足底挂点';
    this.右足底挂点.position.set(0, 踝偏Y, 0.025 * S);
    this.右踝骨.add(this.右足底挂点);

    this.左趾底挂点 = new THREE.Object3D();
    this.左趾底挂点.name = '左趾底挂点';
    this.左趾底挂点.position.set(0, 踝偏Y * 0.96, 0.080 * S);
    this.左踝骨.add(this.左趾底挂点);

    this.右趾底挂点 = new THREE.Object3D();
    this.右趾底挂点.name = '右趾底挂点';
    this.右趾底挂点.position.set(0, 踝偏Y * 0.96, 0.080 * S);
    this.右踝骨.add(this.右趾底挂点);

    this.左跟底挂点 = new THREE.Object3D();
    this.左跟底挂点.name = '左跟底挂点';
    this.左跟底挂点.position.set(0, 踝偏Y, -0.032 * S);
    this.左踝骨.add(this.左跟底挂点);

    this.右跟底挂点 = new THREE.Object3D();
    this.右跟底挂点.name = '右跟底挂点';
    this.右跟底挂点.position.set(0, 踝偏Y, -0.032 * S);
    this.右踝骨.add(this.右跟底挂点);

    // 6. 非导出特效（眩晕小金星、潜行冲刺残影）
    this.眩晕星环 = new THREE.Group();
    this.眩晕星环.position.set(0, 0.24 * S, 0);
    this.眩晕星环.visible = false;
    const 星几 = new THREE.OctahedronGeometry(0.062 * k, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const 星 = new THREE.Mesh(星几, 金扣材);
      星.position.set(Math.cos(a) * 0.34 * k, 0, Math.sin(a) * 0.34 * k);
      this.眩晕星环.add(星);
    }
    this.标记非导出特效(this.眩晕星环);
    this.头骨.add(this.眩晕星环);

    this.残影队列 = [];
    const 影体几 = new THREE.SphereGeometry(0.26 * k, 10, 8);
    const 影头几 = new THREE.SphereGeometry(0.24 * k, 10, 8);
    for (let i = 0; i < 8; i++) {
      const 组 = new THREE.Group();
      const 材 = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x312e81 : 0x9f1239,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const 影身 = new THREE.Mesh(影体几, 材);
      影身.scale.set(0.95, 1.35, 1.15);
      影身.position.set(0, 0.86 * k, 0.04 * k);
      const 影头 = new THREE.Mesh(影头几, 材);
      影头.position.set(0, 1.30 * k, 0.18 * k);
      组.add(影身, 影头);
      组.visible = false;
      this.标记非导出特效(组);
      this.模型组.add(组);
      this.残影队列.push({
        组,
        材质: 材,
        世界坐标: new THREE.Vector3(),
        世界四元数: new THREE.Quaternion(),
        存活时间: 99,
        寿命: 0.24,
      });
    }

    // 7. 尾气与漂移接地触点
    this.尾气挂点组 = [];
    for (const sx of [-1, 1]) {
      const 喷点 = new THREE.Object3D();
      喷点.position.set(sx * 0.08 * S, 0.02 * S, -0.14 * S);
      this.盆骨.add(喷点);
      this.尾气挂点组.push(喷点);
    }

    this.漂移触点组 = [
      {
        键后缀: 'blackcat-L',
        挂点: this.左足底挂点,
        贴地: true,
        宽: 0.24 * k,
        轨色: [0.16, 0.12, 0.24],
        烟色: [0.42, 0.36, 0.50],
        烟起大: 0.18,
        烟终大: 0.44,
        烟频: 14,
        烟浓: 0.45,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      },
      {
        键后缀: 'blackcat-R',
        挂点: this.右足底挂点,
        贴地: true,
        宽: 0.24 * k,
        轨色: [0.16, 0.12, 0.24],
        烟色: [0.42, 0.36, 0.50],
        烟起大: 0.18,
        烟终大: 0.44,
        烟频: 14,
        烟浓: 0.45,
        有火花: true,
        世界坐标: new THREE.Vector3(),
      },
    ];
  }

  // 把大字平举待绑手臂按三维朝向精准摆到位，彻底摆脱平举硬直姿态
  private 摆动单臂(
    side: 1 | -1,
    肩骨: THREE.Bone,
    肘骨: THREE.Bone,
    腕骨: THREE.Bone,
    大臂朝向X: number,
    大臂朝向Y: number,
    大臂朝向Z: number,
    肘屈度: number,
    肘抬度: number,
    腕翻X: number,
    腕偏Y: number,
    腕转Z: number
  ) {
    _臂原轴.set(side, 0, 0);
    _臂目标.set(side * 大臂朝向X, 大臂朝向Y, 大臂朝向Z);
    if (_臂目标.lengthSq() < 1e-6) {
      _臂目标.set(side * 0.25, -0.95, 0.12);
    }
    _臂目标.normalize();

    肩骨.quaternion.setFromUnitVectors(_臂原轴, _臂目标);
    // 让手臂默认弯曲轴对齐胸背侧向，这样屈肘总是自然往前上方收拢
    const 拧正 = side > 0 ? -0.22 : 0.22;
    _臂腕旋.setFromAxisAngle(_臂原轴, 拧正);
    肩骨.quaternion.multiply(_臂腕旋);

    // 在肩骨局部坐标系里把前臂(+side,0,0)按肘抬度在往前(+Z)与往胸口上方提臂之间平滑过渡
    _臂上轴.set(-0.18 * side, 0.92, -0.34).normalize();
    _臂肘目.copy(_臂前轴).lerp(_臂上轴, Math.max(0, Math.min(1, 肘抬度))).normalize();
    _臂肘向.copy(_臂肘目).applyQuaternion(肩骨.quaternion.clone().invert());
    _臂绕轴.crossVectors(_臂原轴, _臂肘向);
    if (_臂绕轴.lengthSq() < 1e-5) {
      _臂绕轴.set(0, -side, 0);
    } else {
      _臂绕轴.normalize();
    }
    _臂肘旋.setFromAxisAngle(_臂绕轴, Math.max(0, 肘屈度));
    肘骨.quaternion.copy(_臂肘旋);

    腕骨.rotation.set(腕翻X, 腕偏Y, 腕转Z);
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const t = 时间;
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    const k = Number(this.参数.体格大小) || 1.0;
    const S = 黑猫模型基准缩放 * k;
    const 弓狠度 = Number(this.参数.弓背狠度) || 1.0;

    this.动作计时 += dt;
    const 惯性态 = this.惯性.更新(t, dt, 速度, 转向角, this.当前动作, 环境);
    const 侧偏 = 惯性态.有效侧偏;
    const 有效速度 = 惯性态.有效速度;

    const 是待机 = this.当前动作 === '待机';
    const 是行走 = this.当前动作 === '行走';
    const 是倒车动作 = this.当前动作 === '倒车';
    const 是大喷 = this.当前动作 === '大加速';
    const 是双喷 = this.当前动作 === '中加速';
    const 是小喷 = this.当前动作 === '小加速';
    const 加速中 = 是大喷 || 是双喷 || 是小喷;
    const 是急停 = this.当前动作 === '急停';
    const 是打晕 = this.当前动作 === '眩晕';
    const 是失控 = this.当前动作 === '失控';
    const 是庆祝 = this.当前动作 === '庆祝';
    const 是嘲讽 = this.当前动作 === '嘲讽';
    const 是笑话 = this.当前动作 === '笑话';
    const 是跳舞 = this.当前动作 === '跳舞';
    const 是起步 = 是嘲讽 || 是笑话 || 是跳舞;
    const 是滞空 = this.当前动作 === '滞空';
    const 是左攻 = this.当前动作 === '左攻击';
    const 是右攻 = this.当前动作 === '右攻击';
    const 是普攻 = this.当前动作 === '普通攻击';
    const 是侧攻 = 是左攻 || 是右攻;
    const 是攻击 = 是侧攻 || 是普攻;
    const 是复活 = this.当前动作 === '复活';
    const 是死亡 = this.当前动作 === '死亡';
    const 是吟唱 = this.当前动作 === '吟唱';
    const 是左拐 = this.当前动作 === '左拐';
    const 是右拐 = this.当前动作 === '右拐';
    const 是转弯 = 是左拐 || 是右拐;
    const 攻向 = 是左攻 ? 1 : 是右攻 ? -1 : 0;

    const 复相 = 是复活
      ? 环境?.复位进度 !== undefined
        ? 环境.复位进度
        : (this.动作计时 % 1.15) / 1.15
      : 0;
    const 有氨气 = 环境?.是否氨气 !== undefined ? !!环境.是否氨气 : 是大喷 || 是双喷;
    const 是倒车 =
      !是待机 &&
      (是倒车动作 || !!环境?.是否倒车 || 有效速度 < -0.5) &&
      !是急停 &&
      !是起步 &&
      !是打晕 &&
      !是失控 &&
      !是庆祝 &&
      !是滞空 &&
      !是攻击 &&
      !是复活 &&
      !是死亡 &&
      !是吟唱 &&
      !加速中;

    const 展示台跑 = !环境 && (是行走 || 是倒车动作 || 加速中 || 是转弯);
    const 跑动速度 = 是待机 ? 0 : 展示台跑 ? Math.max(24, Math.abs(有效速度)) : Math.abs(有效速度);
    const 正在跑动 =
      !是待机 &&
      !是起步 &&
      !是急停 &&
      !是打晕 &&
      !是失控 &&
      !是庆祝 &&
      !是滞空 &&
      !是复活 &&
      !是死亡 &&
      !是吟唱 &&
      (是倒车 || 跑动速度 > 0.5 || 加速中 || 是转弯 || 是行走);

    const 重创 = this.步进重创状态(dt);

    const 是漂移 = !!环境?.是否漂移;
    const 是滑行过渡 = 是急停 || 是转弯 || 是漂移;
    const 姿态平滑率 = 重创.激活 || 是攻击 || 是复活 ? 26 : 是急停 ? 9.5 : 是滑行过渡 || this.平滑态.步震幅 < 0.05 ? 11.5 : 16;
    const 柔插 = this.已首帧定型 ? 1 - Math.exp(-姿态平滑率 * dt) : 1;
    const 步态混目标 = 正在跑动 ? 1 : 0;
    this.平滑态.步态混 += (步态混目标 - this.平滑态.步态混) * (this.已首帧定型 ? 1 - Math.exp(-14 * dt) : 1);

    const 步频倍率 = 是倒车 ? 1.18 : 是大喷 ? 1.65 : 是双喷 ? 1.44 : 是小喷 ? 1.24 : 1.0;
    const 步频 = Math.min(44, (8.4 + Math.min(44, 跑动速度) * 0.34) * 步频倍率);
    if (正在跑动) {
      this.步态相位 += dt * 步频 * (是倒车 ? -1 : 1);
    }

    // 默认贼溜溜驼背小偷站姿（深驼背、提臂垂爪、高曲膝、脚尖掂地）
    let 盆偏X = 0;
    let 盆抬Y = 0;
    let 盆偏Z = 0;
    let 盆仰X = 0.14;
    let 盆转Y = 0;
    let 盆歪Z = 0;

    let 腰曲X = 0.54 * 弓狠度;
    let 腰偏Y = 0;
    let 腰歪Z = 0;

    let 胸弓X = 0.56 * 弓狠度;
    let 胸偏Y = 0;
    let 胸歪Z = 0;

    let 颈仰X = -0.58 * 弓狠度;
    let 头仰X = -0.46 * 弓狠度;
    let 头偏Y = 0;
    let 头歪Z = 0;

    // 左臂/右臂默认收拢自然下垂；待机与潜行分支会抬肘垂爪端至胸前
    let 左臂向: [number, number, number] = [0.16, -0.26, 0.94];
    let 左肘屈 = 2.26;
    let 左肘抬 = 0;
    let 左腕翻 = 0;
    let 左腕偏 = 0;
    let 左腕转 = 0;

    let 右臂向: [number, number, number] = [0.16, -0.26, 0.94];
    let 右肘屈 = 2.26;
    let 右肘抬 = 0;
    let 右腕翻 = 0;
    let 右腕偏 = 0;
    let 右腕转 = 0;

    // 默认双腿曲膝踮脚尖蹲姿
    let 左髋X = -0.78;
    let 左髋Z = 0.08;
    let 左膝X = 1.26;
    let 左踝X = -0.24;

    let 右髋X = -0.78;
    let 右髋Z = -0.08;
    let 右膝X = 1.26;
    let 右踝X = -0.24;

    let 尾抬基 = 0.22;
    let 尾摆幅 = 0.24;
    let 尾摆速 = 3.2;

    let 攻轨迹进 = 0;
    let 禁用贴地锁 = false;

    // 奔跑震步幅值（经平滑态阻尼，确保任何时刻急停或漂移都不产生单帧跳变）
    let 目标腿步幅 = 0;
    let 目标抬腿幅 = 0;
    let 目标抬髋幅 = 0;
    let 目标步震幅 = 0;
    let 目标臂摆Z = 0;

    if (重创.激活) {
      禁用贴地锁 = true;
      盆抬Y = (0.14 + Math.abs(重创.震波) * 0.14) * k;
      盆歪Z = 重创.推向 * 0.40 * 重创.包络;
      腰曲X = 0.56 * 弓狠度 + 重创.扁压 * 0.22;
      胸弓X = 0.44 * 弓狠度;
      头偏Y = -重创.推向 * 0.42 * 重创.包络;
      头歪Z = -重创.推向 * 0.34 * 重创.包络;
      左臂向 = [0.85, 0.35, 0.25];
      右臂向 = [0.85, 0.35, 0.25];
      左肘屈 = 0.55;
      右肘屈 = 0.55;
      左肘抬 = 0;
      右肘抬 = 0;
      左腕偏 = 0;
      左腕转 = 0;
      右腕偏 = 0;
      右腕转 = 0;
      尾抬基 = 0.78;
      尾摆幅 = 0.42;
    } else if (是死亡) {
      // 先踉跄一愣再侧翻摔平地面，落地微弹后四肢软摊不动
      const 亡态 = 计算倒地曲线(this.动作计时, 0.80);
      const d = 亡态.终倒;
      const f = 1 - d;
      禁用贴地锁 = 亡态.倒 > 0.25;
      盆抬Y = (0.04 * 亡态.蓄 - 0.12 * d + 0.04 * 亡态.弹) * k;
      盆仰X = 0.14 * f - 0.16 * 亡态.蓄;
      盆歪Z = 0.04 * f - 0.18 * 亡态.蓄 + 1.48 * d;
      腰曲X = 0.55 * 弓狠度 * f + 0.16 * d;
      胸弓X = 0.56 * 弓狠度 * f + 0.14 * d;
      颈仰X = -0.58 * 弓狠度 * f + 0.10 * d;
      头仰X = -0.46 * 弓狠度 * f - 0.20 * 亡态.蓄 + 0.15 * d;
      头歪Z = 0.16 * 亡态.蓄 - 0.26 * d;
      左臂向 = [
        0.16 + 0.26 * d,
        -0.25 * f - 0.78 * d,
        0.94 - 0.56 * d,
      ];
      左肘屈 = 2.28 * f + 0.65 * d;
      左肘抬 = f;
      左腕偏 = 0.42 * f;
      左腕转 = -0.92 * f;
      右臂向 = [
        0.16 + 0.26 * d,
        -0.27 * f - 0.78 * d,
        0.94 - 1.29 * d,
      ];
      右肘屈 = 2.22 * f + 0.55 * d;
      右肘抬 = f;
      右腕偏 = -0.42 * f;
      右腕转 = 0.92 * f;
      左髋X = -0.78 * f - 0.26 * 亡态.蓄 - 0.22 * d;
      左膝X = 1.26 * f + 0.36 * 亡态.蓄 + 0.32 * d;
      左踝X = -0.02 * f;
      右髋X = -0.96 * f - 0.26 * 亡态.蓄 + 0.14 * d;
      右膝X = 1.48 * f + 0.36 * 亡态.蓄 + 0.24 * d;
      右踝X = 0.02 * f;
      尾抬基 = 0.18 * f + 0.28 * 亡态.蓄 + 0.18 * d;
      尾摆幅 = 0.24 * (1 - 亡态.倒);
    } else if (是吟唱) {
      盆抬Y = Math.sin(t * 2.6) * 0.04 * k;
      盆仰X = -0.10;
      腰曲X = 0.18;
      胸弓X = 0.16;
      颈仰X = -0.24;
      头仰X = -0.30 + Math.sin(t * 2.8) * 0.08;
      头歪Z = Math.sin(t * 1.9) * 0.20;
      左臂向 = [0.42, 0.88, 0.32 + Math.sin(t * 3.8) * 0.15];
      左肘屈 = 0.42;
      右臂向 = [0.42, 0.88, 0.32 - Math.sin(t * 3.8) * 0.15];
      右肘屈 = 0.42;
      左髋X = -0.48;
      左膝X = 0.76;
      左踝X = -0.28;
      右髋X = -0.48;
      右膝X = 0.76;
      右踝X = -0.28;
      尾抬基 = 0.54;
      尾摆幅 = 0.34;
      尾摆速 = 4.5;
    } else if (是复活) {
      禁用贴地锁 = 复相 < 0.68;
      if (复相 < 0.68) {
        const p = 复相 / 0.68;
        const e = p * p * (3 - 2 * p);
        if (!环境) {
          盆偏X = -1.60 * k * (1 - e);
        }
        盆抬Y = Math.sin(p * Math.PI) * 1.65 * k;
        盆仰X = (1 - e) * Math.PI * 2 + 0.32;
        左臂向 = [0.88, 0.22, 0.24];
        右臂向 = [0.88, 0.22, 0.24];
        左肘屈 = 0.65;
        右肘屈 = 0.65;
        左髋X = -0.78;
        左膝X = 1.15;
        右髋X = -0.78;
        右膝X = 1.15;
      } else {
        const s = Math.sin(((复相 - 0.68) / 0.32) * Math.PI);
        腰曲X = (0.42 + s * 0.22) * 弓狠度;
        胸弓X = (0.40 + s * 0.18) * 弓狠度;
        左髋X = -0.76 - s * 0.20;
        左膝X = 1.22 + s * 0.28;
        左踝X = -0.44 - s * 0.10;
        右髋X = 左髋X;
        右膝X = 左膝X;
        右踝X = 左踝X;
      }
    } else if (是攻击) {
      const 攻相01 = 环境 ? Math.min(1, this.动作计时 / 0.48) : (this.动作计时 % 0.72) / 0.72;
      攻轨迹进 = 攻相01;
      const 蓄 = 攻相01 < 0.24 ? 平滑阶跃(0, 0.24, 攻相01) : 0;
      const 斩 = 攻相01 >= 0.24 && 攻相01 < 0.72 ? 平滑阶跃(0.24, 0.42, 攻相01) : 0;
      const 收 = 攻相01 >= 0.72 ? 1 - 平滑阶跃(0.72, 1.0, 攻相01) : 1;
      const 挥势 = 攻相01 < 0.24 ? 蓄 : 收;

      if (是普攻) {
        盆抬Y = (0.14 * 斩 * 收) * k;
        盆偏Z = (-0.18 * 蓄 + 0.42 * 斩 * 收) * k;
        盆仰X = -0.16 * 蓄 + 0.30 * 斩 * 收;
        腰曲X = (0.48 - 0.20 * 斩 * 收) * 弓狠度;
        const 刺 = 斩 * 收;
        左臂向 = [0.36 - 0.18 * 刺, -0.55 + 0.75 * 刺, -0.55 * 蓄 + 0.98 * 刺];
        左肘屈 = 1.15 * 蓄 + 0.22 * 刺;
        左腕翻 = -0.75 * 刺;
        右臂向 = [0.36 - 0.18 * 刺, -0.55 + 0.75 * 刺, -0.55 * 蓄 + 0.98 * 刺];
        右肘屈 = 1.15 * 蓄 + 0.22 * 刺;
        右腕翻 = -0.75 * 刺;
        左髋X = -0.74 + 0.38 * 挥势;
        右髋X = -0.56 + 0.22 * 挥势;
      } else {
        const 劈 = 斩 * 收;
        盆抬Y = 0.08 * 劈 * k;
        盆转Y = 攻向 * (-0.30 * 蓄 + 0.58 * 劈);
        盆歪Z = -攻向 * 0.20 * 劈;
        腰偏Y = 攻向 * (-0.25 * 蓄 + 0.38 * 劈);
        头偏Y = 攻向 * 0.48 * 挥势;
        if (攻向 > 0) {
          左臂向 = [0.68 * Math.max(0.25, 劈), -0.30 + 0.55 * 劈, -0.52 * 蓄 + 0.92 * 劈];
          左肘屈 = 1.05 * 蓄 + 0.20 * 劈;
          左腕翻 = -0.65 * 劈;
          右臂向 = [0.24, -0.82, -0.35];
          右肘屈 = 1.32;
        } else {
          右臂向 = [0.68 * Math.max(0.25, 劈), -0.30 + 0.55 * 劈, -0.52 * 蓄 + 0.92 * 劈];
          右肘屈 = 1.05 * 蓄 + 0.20 * 劈;
          右腕翻 = -0.65 * 劈;
          左臂向 = [0.24, -0.82, -0.35];
          左肘屈 = 1.32;
        }
      }
      if (跑动速度 > 0.8) {
        const 腿摆 = Math.sin(this.步态相位) * 0.44;
        左髋X = -0.62 + 腿摆;
        右髋X = -0.62 - 腿摆;
        左膝X = 0.96 - Math.max(0, 腿摆) * 0.30;
        右膝X = 0.96 - Math.max(0, -腿摆) * 0.30;
      }
    } else if (是打晕) {
      盆歪Z = Math.sin(t * 5.2) * 0.20;
      腰曲X = 0.44 * 弓狠度;
      头偏Y = Math.sin(t * 6.5) * 0.42;
      头歪Z = Math.cos(t * 7.2) * 0.32;
      左臂向 = [0.32, -0.55, 0.72];
      左肘屈 = 1.45;
      左肘抬 = 0.45;
      右臂向 = [0.35, -0.85, 0.28];
      右肘屈 = 1.15;
      右肘抬 = 0.25;
      尾抬基 = -0.10;
      尾摆幅 = 0.14;
    } else if (是失控) {
      禁用贴地锁 = true;
      this.失控旋角 += dt * 7.5;
      盆抬Y = (0.18 + Math.abs(Math.sin(t * 14)) * 0.24) * k;
      盆仰X = Math.sin(t * 16) * 0.48;
      盆歪Z = Math.cos(t * 14) * 0.48;
      盆转Y = this.失控旋角;
      左臂向 = [0.85, 0.35 + Math.sin(t * 24) * 0.35, 0.25];
      右臂向 = [0.85, 0.35 - Math.cos(t * 24) * 0.35, 0.25];
      左肘屈 = 0.32;
      右肘屈 = 0.32;
      左髋X = -0.45 + Math.sin(t * 20) * 0.55;
      右髋X = -0.45 - Math.sin(t * 20) * 0.55;
      尾抬基 = 0.85;
      尾摆幅 = 0.65;
      尾摆速 = 14;
    } else if (是庆祝) {
      禁用贴地锁 = true;
      const 跃 = Math.abs(Math.sin(t * 5.5));
      盆抬Y = Math.pow(跃, 0.7) * 0.62 * k;
      盆仰X = -0.12;
      盆转Y = Math.sin(t * 3.8) * 0.48;
      腰曲X = 0.10;
      胸弓X = 0.08;
      颈仰X = -0.10;
      头仰X = -0.15;
      左臂向 = [0.48 + Math.sin(t * 10) * 0.16, 0.88, 0.24];
      左肘屈 = 0.30;
      右臂向 = [0.48 - Math.sin(t * 10) * 0.16, 0.88, 0.24];
      右肘屈 = 0.30;
      左髋X = -0.72 - 跃 * 0.22;
      左膝X = 1.25;
      右髋X = -0.38;
      右膝X = 0.85;
      尾抬基 = 0.68;
      尾摆幅 = 0.38;
      尾摆速 = 8.5;
    } else if (是滞空) {
      禁用贴地锁 = true;
      盆抬Y = ((环境?.飞行高度 || 1.06) - 0.55 + Math.sin(t * 4.5) * 0.14) * k;
      盆仰X = 0.32;
      盆歪Z = -侧偏 * 0.28;
      腰曲X = 0.24 * 弓狠度;
      胸弓X = 0.18;
      颈仰X = -0.32;
      头仰X = -0.24;
      左臂向 = [0.95, 0.18, -0.12];
      左肘屈 = 0.25;
      右臂向 = [0.95, 0.18, -0.12];
      右肘屈 = 0.25;
      左髋X = 0.20 + Math.sin(t * 6) * 0.16;
      左膝X = 0.55;
      右髋X = 0.20 - Math.sin(t * 6) * 0.16;
      右膝X = 0.55;
      尾抬基 = 0.14;
      尾摆幅 = 0.34;
      尾摆速 = 7.5;
    } else if (是急停) {
      // 急刹猫爪扒地弓背：深压蹲重心、弓高背、双爪护前低探抓地刹车
      const 刹偏 = Math.max(-1, Math.min(1, 侧偏)) * (是漂移 ? 1.0 : 0.45);
      盆仰X = -0.16;
      盆转Y = 刹偏 * 0.22;
      盆歪Z = -刹偏 * 0.26;
      腰曲X = 0.50 * 弓狠度;
      胸弓X = 0.44 * 弓狠度;
      颈仰X = -0.36 * 弓狠度;
      头仰X = -0.28 * 弓狠度;
      头偏Y = 刹偏 * 0.28;
      左臂向 = [0.36, -0.78, 0.56];
      左肘屈 = 1.05;
      左肘抬 = 0.25;
      左腕偏 = 0;
      左腕转 = 0;
      右臂向 = [0.36, -0.78, 0.56];
      右肘屈 = 1.05;
      右肘抬 = 0.25;
      右腕偏 = 0;
      右腕转 = 0;
      左髋X = -0.94;
      左髋Z = 0.14 + Math.max(0, 刹偏) * 0.18;
      左膝X = 1.24;
      左踝X = -0.28;
      右髋X = -0.82;
      右髋Z = -0.14 - Math.max(0, -刹偏) * 0.18;
      右膝X = 1.12;
      右踝X = -0.28;
      尾抬基 = 0.88;
      尾摆幅 = 0.10;
    } else if (是嘲讽) {
      const 抹 = Math.sin(t * 5.2);
      盆转Y = -0.22;
      腰曲X = 0.32 * 弓狠度;
      胸弓X = 0.30 * 弓狠度;
      头偏Y = 0.24;
      头歪Z = 0.18;
      左臂向 = [-0.25 + 抹 * 0.22, -0.20, 0.90];
      左肘屈 = 1.35;
      左腕翻 = -0.45;
      右臂向 = [0.32, -0.82, -0.20];
      右肘屈 = 1.15;
      尾抬基 = 0.42;
      尾摆幅 = 0.34;
      尾摆速 = 4.6;
    } else if (是笑话) {
      const 抖 = Math.sin(t * 15);
      腰曲X = (0.42 + 抖 * 0.05) * 弓狠度;
      胸弓X = 0.38 * 弓狠度;
      头仰X = -0.24 + 抖 * 0.09;
      左臂向 = [-0.22, -0.18 + 抖 * 0.08, 0.92];
      左肘屈 = 1.55;
      右臂向 = [0.28, -0.82, -0.18 + 抖 * 0.12];
      右肘屈 = 1.22;
      尾抬基 = 0.32;
      尾摆幅 = 0.40;
      尾摆速 = 8.0;
    } else if (是跳舞) {
      const 拍 = Math.sin(t * 7.8);
      const 跳 = Math.abs(拍);
      盆抬Y = 跳 * 0.12 * k;
      盆转Y = Math.sin(t * 3.9) * 0.38;
      盆歪Z = 拍 * 0.14;
      腰曲X = 0.30 * 弓狠度;
      胸歪Z = -拍 * 0.16;
      左臂向 = [0.55, 0.25 + 拍 * 0.52, 0.72];
      左肘屈 = 0.72;
      左腕转 = Math.sin(t * 7.5) * 0.85;
      右臂向 = [0.55, 0.25 - 拍 * 0.52, 0.72];
      右肘屈 = 0.72;
      右腕转 = -Math.sin(t * 7.5) * 0.85;
      左髋X = -0.62 - Math.max(0, 拍) * 0.34;
      左膝X = 1.08;
      右髋X = -0.62 - Math.max(0, -拍) * 0.34;
      右膝X = 1.08;
      尾抬基 = 0.48;
      尾摆幅 = 0.38;
      尾摆速 = 7.8;
    } else if (是待机) {
      // 鬼鬼祟祟小偷踮脚待机：深驼背缩脖子偷瞄，两臂弯起垂爪护胸前，脚尖掂地微曲膝蓄势
      const 贼瞄 = Math.tanh(Math.sin(t * 1.45) * 2.3) * 0.52 + Math.sin(t * 3.1) * 0.08;
      const 呼吸 = Math.sin(t * 2.8);
      const 掂脚晃 = Math.sin(t * 2.1);
      盆仰X = 0.14;
      盆转Y = Math.sin(t * 0.95) * 0.12;
      盆歪Z = 0.04;
      腰曲X = (0.55 + 呼吸 * 0.028) * 弓狠度;
      胸弓X = (0.56 + 呼吸 * 0.02) * 弓狠度;
      颈仰X = -0.58 * 弓狠度;
      头仰X = -0.46 * 弓狠度 + Math.sin(t * 2.1) * 0.05;
      头偏Y = 贼瞄;
      头歪Z = Math.sin(t * 1.25) * 0.12;
      左臂向 = [0.16, -0.25 + 呼吸 * 0.03, 0.94];
      左肘屈 = 2.28 + 呼吸 * 0.06;
      左肘抬 = 1.0;
      左腕翻 = 0;
      左腕偏 = 0.42;
      左腕转 = -0.92 - Math.sin(t * 3.2) * 0.08;
      右臂向 = [0.16, -0.27 - 呼吸 * 0.03, 0.94];
      右肘屈 = 2.22 - 呼吸 * 0.06;
      右肘抬 = 1.0;
      右腕翻 = 0;
      右腕偏 = -0.42;
      右腕转 = 0.92 + Math.sin(t * 3.2) * 0.08;
      // 左脚脚尖稳稳掂地，右腿微抬蓄势也勾着脚尖，神似卡通贼猫踮脚猫着腰
      左髋X = -0.78;
      左膝X = 1.26;
      左踝X = -0.02;
      右髋X = -0.96 + 掂脚晃 * 0.05;
      右膝X = 1.48 - 掂脚晃 * 0.06;
      右踝X = 0.02;
      尾抬基 = 0.18 + Math.sin(t * 1.9) * 0.08;
      尾摆幅 = 0.24;
      尾摆速 = 2.6;
    } else {
      // 贼溜溜高抬腿踮脚猫步（驼背、提臂、腿抬高、脚尖掂地）+ 转向保持迈腿 + 漂移专属锁腿滑行
      const 猛度 = 是大喷 || 有氨气 ? 1.0 : 是双喷 ? 0.72 : 是小喷 ? 0.32 : 0.0;
      const 原s = Math.sin(this.步态相位);
      const s = Math.tanh(原s * 1.45) * 1.05;
      const c = Math.cos(this.步态相位);

      // 普通左右转弯只倾身转腰，腿照样迈开高抬；只有真正漂移时才切入固定锁腿侧滑姿势
      const 目标弯偏 = 是左拐 ? 0.88 : 是右拐 ? -0.88 : Math.max(-1, Math.min(1, 侧偏));
      const 左转度 = 平滑阶跃(0.03, 0.45, 目标弯偏);
      const 右转度 = 平滑阶跃(0.03, 0.45, -目标弯偏);
      const 转弯总 = Math.min(1, 左转度 + 右转度);
      const 有向转 = 左转度 - 右转度;

      const 左向比 = 平滑阶跃(-0.28, 0.28, 目标弯偏);
      const 左漂度 = 是漂移 ? 左向比 : 0;
      const 右漂度 = 是漂移 ? 1 - 左向比 : 0;
      const 漂度总 = 是漂移 ? 1 : 0;
      const 倒混 = 是倒车 && !是漂移 ? 1 : 0;
      const 高速掠臂混 = 是大喷 || 是双喷 || 有氨气 ? (是双喷 ? 0.85 : 1.0) : 是小喷 ? 0.18 : 0;

      // 左右转弯时重心与上半身顺势往内侧压斜，倒车时身体微往后撤并扭腰回头偷看路况
      盆偏X = 有向转 * 0.16 * k;
      盆仰X = (0.15 + 猛度 * 0.16 + c * 0.03) * (1 - 倒混) + -0.06 * 倒混;
      盆转Y = -s * (0.12 - 猛度 * 0.04) * (1 - 漂度总 * 0.85) + 有向转 * (0.18 + 漂度总 * 0.12) + 0.16 * 倒混;
      盆歪Z = -s * 0.07 * (1 - 漂度总) - 有向转 * (0.42 + 漂度总 * 0.14);

      腰曲X = (0.55 + 猛度 * 0.14 + 漂度总 * 0.06 - 0.18 * 倒混) * 弓狠度;
      腰偏Y = s * 0.14 * (1 - 漂度总 * 0.7) + 有向转 * 0.16 + 0.34 * 倒混;
      腰歪Z = -有向转 * 0.18;
      胸弓X = (0.56 + 猛度 * 0.14 + 漂度总 * 0.05 - 0.18 * 倒混) * 弓狠度;
      胸偏Y = s * 0.16 * (1 - 漂度总 * 0.7) + 有向转 * 0.20 + 0.42 * 倒混;
      胸歪Z = -有向转 * 0.18;
      颈仰X = -(0.58 + 猛度 * 0.10 - 0.16 * 倒混) * 弓狠度;
      头仰X = -(0.46 + 猛度 * 0.08 - 0.10 * 倒混) * 弓狠度;
      头偏Y = (1 - 转弯总) * (1 - 倒混) * Math.sin(t * 2.4) * 0.14 + 有向转 * 0.30 + 倒混 * (0.76 + Math.sin(t * 2.4) * 0.14);
      头歪Z = -有向转 * 0.08 + 倒混 * 0.12;

      // 平时走路/普通转弯/倒车/小加速保持贼猫提臂垂爪，中/大加速才掠臂，只有漂移时压低侧滑护地
      const 偷臂X = 0.16;
      const 偷臂Y = -0.26;
      const 偷臂Z = 0.94;
      const 掠臂X = 0.28 + 猛度 * 0.08;
      const 掠臂Y = -0.94;
      const 掠臂Z = -0.14 - 猛度 * 0.14;

      const 跑臂X = 偷臂X * (1 - 高速掠臂混) + 掠臂X * 高速掠臂混;
      const 跑臂Y = 偷臂Y * (1 - 高速掠臂混) + 掠臂Y * 高速掠臂混;
      const 跑臂Z = 偷臂Z * (1 - 高速掠臂混) + 掠臂Z * 高速掠臂混;
      const 跑肘 = 2.26 * (1 - 高速掠臂混) + 0.50 * 高速掠臂混;
      const 跑肘抬 = 1.0 * (1 - 高速掠臂混);

      const 内臂向: [number, number, number] = [0.44, -0.76, 0.48];
      const 外臂向: [number, number, number] = [0.52, -0.56, -0.46];
      const 内肘 = 1.05;
      const 外肘 = 0.92;

      左臂向 = [
        跑臂X * (1 - 漂度总) + 内臂向[0] * 左漂度 + 外臂向[0] * 右漂度,
        跑臂Y * (1 - 漂度总) + 内臂向[1] * 左漂度 + 外臂向[1] * 右漂度,
        跑臂Z * (1 - 漂度总) + 内臂向[2] * 左漂度 + 外臂向[2] * 右漂度,
      ];
      右臂向 = [
        跑臂X * (1 - 漂度总) + 内臂向[0] * 右漂度 + 外臂向[0] * 左漂度,
        跑臂Y * (1 - 漂度总) + 内臂向[1] * 右漂度 + 外臂向[1] * 左漂度,
        跑臂Z * (1 - 漂度总) + 内臂向[2] * 右漂度 + 外臂向[2] * 左漂度,
      ];
      左肘屈 = 跑肘 * (1 - 漂度总) + 内肘 * 左漂度 + 外肘 * 右漂度;
      右肘屈 = 跑肘 * (1 - 漂度总) + 内肘 * 右漂度 + 外肘 * 左漂度;
      左肘抬 = 跑肘抬 * (1 - 漂度总 * 0.78);
      右肘抬 = 跑肘抬 * (1 - 漂度总 * 0.78);

      const 腕垂混 = (1 - 高速掠臂混) * (1 - 漂度总 * 0.85);
      左腕翻 = 0;
      左腕偏 = 0.42 * 腕垂混;
      左腕转 = -0.92 * 腕垂混;
      右腕翻 = 0;
      右腕偏 = -0.42 * 腕垂混;
      右腕转 = 0.92 * 腕垂混;
      目标臂摆Z = (1 - 高速掠臂混) * (1 - 漂度总) * (0.56 + 猛度 * 0.24 + 倒混 * 0.06) + 高速掠臂混 * (1 - 漂度总) * 0.24;

      // 只有漂移时锁定叉腿滑行，非漂移时不管直行、左右拐还是倒车都大幅摆臂、大步迈腿高抬膝
      目标腿步幅 = (0.54 + 猛度 * 0.26 - 倒混 * 0.14) * (1 - 漂度总);
      目标抬腿幅 = 1 - 漂度总;
      目标抬髋幅 = (0.82 * (1 - 高速掠臂混 * 0.28) - 倒混 * 0.24) * (1 - 漂度总);
      目标步震幅 = (0.095 + 猛度 * 0.045 - 倒混 * 0.020) * (1 - 漂度总);

      const 直髋X = -0.68 - 猛度 * 0.08 + 倒混 * 0.04;
      const 直膝X = 1.18 - 倒混 * 0.08;
      const 直踝X = -0.02 + 高速掠臂混 * -0.14;

      左髋X = 直髋X * (1 - 漂度总) + -0.84 * 左漂度 + 0.08 * 右漂度;
      左髋Z = (0.08 + 转弯总 * 0.04) * (1 - 漂度总) + 0.26 * 左漂度 + 0.56 * 右漂度;
      左膝X = 直膝X * (1 - 漂度总) + 1.34 * 左漂度 + 0.68 * 右漂度;
      左踝X = 直踝X * (1 - 漂度总) - 0.18 * 左漂度 - 0.12 * 右漂度;

      右髋X = 直髋X * (1 - 漂度总) + -0.84 * 右漂度 + 0.08 * 左漂度;
      右髋Z = (-0.08 - 转弯总 * 0.04) * (1 - 漂度总) - 0.26 * 右漂度 - 0.56 * 左漂度;
      右膝X = 直膝X * (1 - 漂度总) + 1.34 * 右漂度 + 0.68 * 左漂度;
      右踝X = 直踝X * (1 - 漂度总) - 0.18 * 右漂度 - 0.12 * 左漂度;

      尾抬基 = 0.16 - 猛度 * 0.12 + 倒混 * 0.18;
      尾摆幅 = 0.18 + (1 - 漂度总) * 0.08;
      尾摆速 = 6.2 + 猛度 * 5.8 + 倒混 * 1.4;
    }

    // 对所有基础姿态参数进行平滑插值，彻底消除切动作与急刹瞬移
    const 平 = this.平滑态;
    平.盆偏X += (盆偏X - 平.盆偏X) * 柔插;
    平.盆抬Y += (盆抬Y - 平.盆抬Y) * 柔插;
    平.盆偏Z += (盆偏Z - 平.盆偏Z) * 柔插;
    平.盆仰X += (盆仰X - 平.盆仰X) * 柔插;
    if (是失控) {
      平.盆转Y = 盆转Y;
    } else {
      平.盆转Y += (盆转Y - 平.盆转Y) * 柔插;
    }
    平.盆歪Z += (盆歪Z - 平.盆歪Z) * 柔插;

    平.腰曲X += (腰曲X - 平.腰曲X) * 柔插;
    平.腰偏Y += (腰偏Y - 平.腰偏Y) * 柔插;
    平.腰歪Z += (腰歪Z - 平.腰歪Z) * 柔插;

    平.胸弓X += (胸弓X - 平.胸弓X) * 柔插;
    平.胸偏Y += (胸偏Y - 平.胸偏Y) * 柔插;
    平.胸歪Z += (胸歪Z - 平.胸歪Z) * 柔插;

    平.颈仰X += (颈仰X - 平.颈仰X) * 柔插;
    平.头仰X += (头仰X - 平.头仰X) * 柔插;
    平.头偏Y += (头偏Y - 平.头偏Y) * 柔插;
    平.头歪Z += (头歪Z - 平.头歪Z) * 柔插;

    平.左臂X += (左臂向[0] - 平.左臂X) * 柔插;
    平.左臂Y += (左臂向[1] - 平.左臂Y) * 柔插;
    平.左臂Z += (左臂向[2] - 平.左臂Z) * 柔插;
    平.左肘屈 += (左肘屈 - 平.左肘屈) * 柔插;
    平.左肘抬 += (左肘抬 - 平.左肘抬) * 柔插;
    平.左腕翻 += (左腕翻 - 平.左腕翻) * 柔插;
    平.左腕偏 += (左腕偏 - 平.左腕偏) * 柔插;
    平.左腕转 += (左腕转 - 平.左腕转) * 柔插;

    平.右臂X += (右臂向[0] - 平.右臂X) * 柔插;
    平.右臂Y += (右臂向[1] - 平.右臂Y) * 柔插;
    平.右臂Z += (右臂向[2] - 平.右臂Z) * 柔插;
    平.右肘屈 += (右肘屈 - 平.右肘屈) * 柔插;
    平.右肘抬 += (右肘抬 - 平.右肘抬) * 柔插;
    平.右腕翻 += (右腕翻 - 平.右腕翻) * 柔插;
    平.右腕偏 += (右腕偏 - 平.右腕偏) * 柔插;
    平.右腕转 += (右腕转 - 平.右腕转) * 柔插;

    平.左髋X += (左髋X - 平.左髋X) * 柔插;
    平.左髋Z += (左髋Z - 平.左髋Z) * 柔插;
    平.左膝X += (左膝X - 平.左膝X) * 柔插;
    平.左踝X += (左踝X - 平.左踝X) * 柔插;

    平.右髋X += (右髋X - 平.右髋X) * 柔插;
    平.右髋Z += (右髋Z - 平.右髋Z) * 柔插;
    平.右膝X += (右膝X - 平.右膝X) * 柔插;
    平.右踝X += (右踝X - 平.右踝X) * 柔插;

    平.尾抬基 += (尾抬基 - 平.尾抬基) * 柔插;
    平.尾摆幅 += (尾摆幅 - 平.尾摆幅) * 柔插;
    平.尾摆速 += (尾摆速 - 平.尾摆速) * 柔插;
    const 目标尾甩偏 = (是左拐 ? 0.14 : 是右拐 ? -0.14 : 侧偏 * 0.12) - 惯性态.离心甩 * 0.12 * (是死亡 ? 0.08 : 1.0);
    平.尾甩偏 += (目标尾甩偏 - 平.尾甩偏) * 柔插;
    平.接地锁混 += ((禁用贴地锁 ? 0 : 1) - 平.接地锁混) * 柔插;
    平.腿步幅 += (目标腿步幅 - 平.腿步幅) * 柔插;
    平.抬腿幅 += (目标抬腿幅 - 平.抬腿幅) * 柔插;
    平.抬髋幅 += (目标抬髋幅 - 平.抬髋幅) * 柔插;
    平.步震幅 += (目标步震幅 - 平.步震幅) * 柔插;
    平.臂摆Z += (目标臂摆Z - 平.臂摆Z) * 柔插;
    this.已首帧定型 = true;

    // 步态正弦波与身体高低震步均在平滑态包络之后直接按步频驱动，避免被低通滤波吃掉抖动感
    const 步态原s = Math.tanh(Math.sin(this.步态相位) * 1.45) * 1.05;
    const 步态s = 步态原s * 平.步态混;
    const 步抬L = Math.pow(Math.max(0, 步态原s), 0.72) * 平.抬腿幅 * 平.步态混;
    const 步抬R = Math.pow(Math.max(0, -步态原s), 0.72) * 平.抬腿幅 * 平.步态混;
    const 步波 = -Math.cos(this.步态相位 * 2);
    const 步弹 = (0.5 + 0.5 * 步波) * 平.步震幅 * 平.步态混;
    const 步震 = 步波 * 平.步震幅 * 平.步态混;

    // 写入惯性与骨骼姿势
    const 地面高 = Math.max(0, 获取局部地面高度(0, 0, 环境));
    const 非倒 = 是死亡 ? 0.08 : 1.0;
    const 弯脚保稳 = 是转弯 || 是漂移 ? 0.06 : 0.10;

    this.根体枢.position.set(
      平.盆偏X + 惯性态.离心甩 * 0.08 * k * 非倒,
      地面高 + 平.盆抬Y + 步弹 * 0.85 * k,
      0
    );

    this.盆骨.position.set(
      0,
      this.盆骨基准高 + 惯性态.垂压 * 0.08 * k * 非倒,
      this.盆骨基准Z + 平.盆偏Z - 惯性态.纵拉 * 0.05 * k * 非倒
    );
    this.盆骨.rotation.set(
      平.盆仰X - 惯性态.纵拉 * 0.06 * 非倒,
      平.盆转Y,
      平.盆歪Z + 惯性态.离心甩 * 弯脚保稳 * 非倒
    );

    this.腰骨.rotation.set(平.腰曲X + 步震 * 0.45, 平.腰偏Y, 平.腰歪Z);
    this.胸骨.rotation.set(平.胸弓X + 步震 * 0.45, 平.胸偏Y, 平.胸歪Z + 惯性态.横震 * 0.06 * 非倒);
    this.颈骨.rotation.set(平.颈仰X, 0, 0);
    this.头骨.rotation.set(平.头仰X - 步震 * 0.35, 平.头偏Y, 平.头歪Z - 惯性态.离心甩 * 0.05 * 非倒);

    const 耳抖 = 是待机 ? Math.sin(t * 7.5) * (Math.sin(t * 1.4) > 0.7 ? 0.22 : 0.02) : 0;
    const 飞机耳 = 重创.激活 || 加速中 || 是急停 || 是漂移 ? 0.38 : 0;
    this.左耳骨.rotation.set(-飞机耳 * 0.24, 0, -飞机耳 * 0.45 + 耳抖);
    this.右耳骨.rotation.set(-飞机耳 * 0.24, 0, 飞机耳 * 0.45 - 耳抖);

    // 写入双臂与双匕首（按大臂前后摆与小臂收展大幅交替摆臂，保持提臂小偷轮廓）
    const 偷摆权 = Math.max(平.左肘抬, 平.右肘抬);
    const 臂前后L = -步态s * 平.臂摆Z;
    const 臂前后R = 步态s * 平.臂摆Z;
    this.摆动单臂(
      1,
      this.左肩骨,
      this.左肘骨,
      this.左腕骨,
      平.左臂X,
      平.左臂Y + 臂前后L * 0.92 * 偷摆权,
      平.左臂Z + 臂前后L * (0.58 * 偷摆权 + 1.0 * (1 - 偷摆权)),
      平.左肘屈 + 臂前后L * 0.38 * 偷摆权 + Math.max(0, -步态s) * 0.16 * 平.步态混 - 步震 * 0.85,
      平.左肘抬,
      平.左腕翻,
      平.左腕偏,
      平.左腕转 - 臂前后L * 0.24 * 偷摆权
    );
    this.摆动单臂(
      -1,
      this.右肩骨,
      this.右肘骨,
      this.右腕骨,
      平.右臂X,
      平.右臂Y + 臂前后R * 0.92 * 偷摆权,
      平.右臂Z + 臂前后R * (0.58 * 偷摆权 + 1.0 * (1 - 偷摆权)),
      平.右肘屈 + 臂前后R * 0.38 * 偷摆权 + Math.max(0, 步态s) * 0.16 * 平.步态混 - 步震 * 0.85,
      平.右肘抬,
      平.右腕翻,
      平.右腕偏,
      平.右腕转 + 臂前后R * 0.24 * 偷摆权
    );

    // 写入后肢（大幅前后摆腿、高抬大腿、锐折膝盖、后蹬伸展且脚尖掂地）
    const 撑屈弹 = 步震 * 1.25;
    this.左髋骨.rotation.set(平.左髋X - 步态s * 平.腿步幅 - 步抬L * 平.抬髋幅 + 撑屈弹 * 0.55, 0, 平.左髋Z);
    this.左膝骨.rotation.set(平.左膝X + 步抬L * 1.02 - Math.max(0, -步态s) * 0.38 * 平.步态混 - 撑屈弹, 0, 0);
    this.左踝骨.rotation.set(平.左踝X + 步抬L * 0.42 + 撑屈弹 * 0.35, 0, 0);

    this.右髋骨.rotation.set(平.右髋X + 步态s * 平.腿步幅 - 步抬R * 平.抬髋幅 + 撑屈弹 * 0.55, 0, 平.右髋Z);
    this.右膝骨.rotation.set(平.右膝X + 步抬R * 1.02 - Math.max(0, 步态s) * 0.38 * 平.步态混 - 撑屈弹, 0, 0);
    this.右踝骨.rotation.set(平.右踝X + 步抬R * 0.42 + 撑屈弹 * 0.35, 0, 0);

    // 写入 S 形长猫尾动态甩摆
    for (let i = 0; i < this.尾骨群.length; i++) {
      const 骨 = this.尾骨群[i];
      骨.rotation.x = i === 0 ? 平.尾抬基 : i === 1 ? 0.16 : -0.10;
      骨.rotation.y = Math.sin(t * 平.尾摆速 - i * 0.72) * 平.尾摆幅 + 平.尾甩偏;
    }

    // 贴地防穿模锁：同时检查脚尖/脚掌/脚跟最低点，确保踮脚时只用脚尖稳稳踩在地面上不穿地
    if (平.接地锁混 > 0.005) {
      this.总枢.updateMatrixWorld(true);
      this.左足底挂点.getWorldPosition(_足世位L);
      this.右足底挂点.getWorldPosition(_足世位R);
      this.左趾底挂点.getWorldPosition(_趾世位L);
      this.右趾底挂点.getWorldPosition(_趾世位R);
      this.左跟底挂点.getWorldPosition(_跟世位L);
      this.右跟底挂点.getWorldPosition(_跟世位R);
      this.总枢.worldToLocal(_足世位L);
      this.总枢.worldToLocal(_足世位R);
      this.总枢.worldToLocal(_趾世位L);
      this.总枢.worldToLocal(_趾世位R);
      this.总枢.worldToLocal(_跟世位L);
      this.总枢.worldToLocal(_跟世位R);
      const 最低脚Y = Math.min(
        _足世位L.y,
        _足世位R.y,
        _趾世位L.y,
        _趾世位R.y,
        _跟世位L.y,
        _跟世位R.y
      );
      const 期望脚Y = 地面高 + 平.盆抬Y + 步弹 * 0.85 * k;
      this.根体枢.position.y += (期望脚Y - 最低脚Y) * 平.接地锁混;
    }

    // 刀光攻击轨迹与非导出特效
    this.更新攻击轨迹(
      是侧攻,
      攻向,
      攻轨迹进,
      0xe11d48,
      0xfef08a,
      1.35 * k,
      0.86 * k,
      0.12
    );

    this.眩晕星环.visible = 是打晕;
    if (是打晕) {
      this.眩晕星环.rotation.y = t * 5.2;
      this.眩晕星环.position.y = (0.24 + Math.sin(t * 7.5) * 0.03) * S;
    }

    const 触发残影 = (加速中 || 有氨气) && !是死亡 && !是待机 && !重创.激活;
    if (触发残影) {
      this.残影计时 -= dt;
      if (this.残影计时 <= 0) {
        this.残影计时 = 是大喷 || 有氨气 ? 0.042 : 0.072;
        for (const 槽 of this.残影队列) {
          if (槽.存活时间 >= 槽.寿命) {
            this.根体枢.updateWorldMatrix(true, false);
            this.根体枢.getWorldPosition(_猫临时位);
            this.根体枢.getWorldQuaternion(_猫临时旋);
            _猫临时后.set(0, 0, -1).applyQuaternion(_猫临时旋).normalize();
            槽.世界坐标.copy(_猫临时位);
            槽.世界四元数.copy(_猫临时旋);
            槽.存活时间 = 0;
            槽.寿命 = 是大喷 || 有氨气 ? 0.26 : 0.18;
            break;
          }
        }
      }
    }

    for (const 槽 of this.残影队列) {
      if (槽.存活时间 < 槽.寿命) {
        槽.存活时间 += dt;
        const 进 = Math.min(1, 槽.存活时间 / 槽.寿命);
        const 透 = (1 - 进) * 0.32;
        槽.组.visible = 透 > 0.02;
        if (槽.组.visible) {
          _猫临时位.copy(槽.世界坐标).addScaledVector(_猫临时后, 进 * (加速中 ? 1.7 : 0.7));
          this.模型组.worldToLocal(_猫临时位);
          this.模型组.getWorldQuaternion(_猫临时旋);
          槽.组.position.copy(_猫临时位);
          槽.组.quaternion.copy(_猫临时旋).invert().multiply(槽.世界四元数);
          槽.组.scale.setScalar(1 - 进 * 0.14);
          槽.材质.opacity = 透;
        }
      } else {
        槽.组.visible = false;
      }
    }
  }
}
