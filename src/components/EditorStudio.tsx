import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  基类模型,
  基类道具,
  基类赛道,
  所有预设模型,
  所有预设道具,
  所有预设赛道,
  所有标准动作,
  预设模型目录,
  动作类型,
  参数定义,
} from '../core/baseEntities.ts';
import { 绘画角色模型, 设置当前涂鸦 } from '../core/drawnCharacter.ts';
import { 存涂鸦, 取Alpha } from '../core/doodleStore.ts';
import { 查源名 } from '../core/motionSource.ts';
import { 识别形态, 形态清单, 取形态名, 形态家族 } from '../core/doodleClassifier.ts';
import DoodlePad from './DoodlePad.tsx';

type 编辑分类 = '模型' | '道具' | '赛道';

/**
 * 涂鸦识别用的分析分辨率。
 *
 * 必须和 `绘画角色模型` 里那个 `分析边`（256）**一样**。
 * 原来是 160，于是同一张画在编辑器里识别一次（160）、生成时又拟合一次（256），
 * 两个分辨率下"细笔画的链有几条、朝上朝下各占多少"这些特征完全不同 ——
 * 实测 320×320 的人形降到 160 之后 limbMax/limbs 全变，识别成别的类。
 * `npm run check:ink` 用的也是 256，三处口径统一才不会互相打架。
 */
const 分析边 = 256;
/**
 * 画板内部逻辑分辨率。
 * 原来 220 —— 侧栏里巴掌大一块，笔画一粗就糊成一片。
 * 提到 320：放大到全屏画布上仍然清晰，存档体积也还能接受。
 */
const 画板边 = 320;

export default function EditorStudio({ on去跑道 }: { on去跑道?: () => void } = {}) {
  const 挂载Ref = useRef<HTMLDivElement>(null);
  const 场景Ref = useRef<THREE.Scene | null>(null);

  const [分类, 设置分类] = useState<编辑分类>('模型');
  const [当前模型, 设置当前模型] = useState<基类模型 | null>(null);
  const 当前模型Ref = useRef<基类模型 | null>(null);
  const 重创方向次Ref = useRef<number>(0);
  const [当前道具, 设置当前道具] = useState<基类道具 | null>(null);
  const [当前赛道, 设置当前赛道] = useState<基类赛道 | null>(null);

  const [选中动作, 设置选中动作] = useState<动作类型>('待机');
  const [参数列表, 设置参数列表] = useState<参数定义[]>([]);
  const [参数值, 设置参数值] = useState<Record<string, any>>({});
  const [骨架模式, 设置骨架模式] = useState<boolean>(false);
  const [慢放模式, 设置慢放模式] = useState<boolean>(false);
  const [提示文本, 设置提示文本] = useState<string>('编辑器已就绪，可随时调节参数与动作');

  // 当前选中的实体索引
  const [实体序号, 设置实体序号] = useState<number>(0);

  // ---- 涂鸦角色 ----
  const 画板Ref = useRef<HTMLCanvasElement>(null);
  const 侧板Ref = useRef<HTMLCanvasElement>(null);
  // 全屏画板：正面 / 侧面两张，用同一套工具
  const [画板打开, 设置画板打开] = useState(false);
  const [画板面, 设置画板面] = useState<'正' | '侧'>('正');
  const [清空信号, 设置清空信号] = useState(0);
  // 侧栏缩略图（dataURL）。画板每次落笔结束给一张
  const [缩略图, 设置缩略图] = useState<{ 正: string; 侧: string }>({ 正: '', 侧: '' });
  const [涂鸦版本, 设置涂鸦版本] = useState(0);
  const [识别结果, 设置识别结果] = useState<{ id: string; name: string; score: number }[]>([]);
  const [涂鸦类别, 设置涂鸦类别] = useState<string>('');
  const [涂鸦轮数, 设置涂鸦轮数] = useState<number>(0);   // 0 = 跟形态默认走
  const [涂鸦提示, 设置涂鸦提示] = useState<string>('在左边方框里画一个东西');

  // 预设模型 + 涂鸦角色，同一个列表
  const 模型工厂表 = useMemo(() => [...所有预设模型, () => new 绘画角色模型()], []);
  const 模型名表 = useMemo(
    () =>
      模型工厂表.map((工厂) => {
        const m = 工厂();
        const 项 = { id: m.id, 名称: m.名称 };
        m.销毁();
        return 项;
      }),
    [模型工厂表]
  );
  const 涂鸦序号 = 模型工厂表.length - 1;

  // 模型选择表按分组切段：角色 / 野怪 / npc / 建筑 / 蓝小兵 / 红小兵
  const 模型分组表 = useMemo(() => {
    const 组序: string[] = ['角色', '野怪', 'npc', '建筑', '蓝小兵', '红小兵'];
    const 表 = new Map<string, number[]>();
    预设模型目录.forEach((项, idx) => {
      const 组 = String(项.分组);
      if (!表.has(组)) 表.set(组, []);
      表.get(组)!.push(idx);
    });
    return 组序.filter((g) => 表.has(g)).map((组) => ({ 组, 序号: 表.get(组)! }));
  }, []);

  // 全工程一套动作词，涂鸦角色和原版角色共用同一份动作表
  const 动作列表 = 所有标准动作;

  // 初始化实体与场景
  useEffect(() => {
    const 容器 = 挂载Ref.current;
    if (!容器) return;

    const 场景 = new THREE.Scene();
    场景Ref.current = 场景;
    场景.background = new THREE.Color(0x141416);

    const 相机 = new THREE.PerspectiveCamera(
      45,
      容器.clientWidth / 容器.clientHeight,
      0.1,
      120
    );
    // 接近平视：原来 3.2 的高度俯角 15°，把斜向下的手臂压成了水平线 ——
    // 看着像 T-pose，其实骨架是斜的。降下来跟游戏里看到的姿态对齐。
    相机.position.set(0, 2.05, 7.0);

    const 渲染器 = new THREE.WebGLRenderer({ antialias: true });
    渲染器.setSize(容器.clientWidth, 容器.clientHeight);
    渲染器.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    渲染器.shadowMap.enabled = true;
    渲染器.toneMapping = THREE.ACESFilmicToneMapping;
    容器.appendChild(渲染器.domElement);

    const 控制器 = new OrbitControls(相机, 渲染器.domElement);
    控制器.enableDamping = true;
    控制器.dampingFactor = 0.05;
    控制器.target.set(0, 1.45, 0);

    // 灯光
    const 主光 = new THREE.DirectionalLight(0xfff7ed, 2.6);
    主光.position.set(6, 12, 6);
    主光.castShadow = true;
    场景.add(主光);

    const 补光 = new THREE.DirectionalLight(0x7dd3fc, 1.2);
    补光.position.set(-6, 6, -6);
    场景.add(补光);

    const 环境光 = new THREE.AmbientLight(0xffffff, 0.85);
    场景.add(环境光);

    // 圆盘舞台底座与网格
    const 底盘 = new THREE.Mesh(
      new THREE.CylinderGeometry(4.0, 4.2, 0.2, 32),
      new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.6 })
    );
    底盘.position.y = -0.1;
    底盘.receiveShadow = true;
    场景.add(底盘);

    const 网格 = new THREE.GridHelper(8, 16, 0x52525b, 0x3f3f46);
    网格.position.y = 0.01;
    场景.add(网格);

    // 根据分类构建实体
    let 活跃实体: any = null;
    if (分类 === '模型') {
      const 模型工厂 = 模型工厂表[实体序号 % 模型工厂表.length];
      const m = 模型工厂();
      场景.add(m.模型组);
      当前模型Ref.current = m;
      设置当前模型(m);
      设置当前道具(null);
      设置当前赛道(null);
      设置参数列表(m.获取参数定义());
      设置参数值({ ...m.参数 });
      活跃实体 = m;
    } else if (分类 === '道具') {
      const 道具工厂 = 所有预设道具[实体序号 % 所有预设道具.length];
      const item = 道具工厂();
      场景.add(item.模型组);
      当前模型Ref.current = null;
      设置当前道具(item);
      设置当前模型(null);
      设置当前赛道(null);
      设置参数列表(item.获取参数定义());
      设置参数值({ ...item.参数 });
      活跃实体 = item;
    } else {
      const 赛道工厂 = 所有预设赛道[实体序号 % 所有预设赛道.length];
      const track = 赛道工厂();
      场景.add(track.场景组);
      当前模型Ref.current = null;
      设置当前赛道(track);
      设置当前模型(null);
      设置当前道具(null);
      设置参数列表(track.获取参数定义());
      设置参数值({ ...track.参数 });
      活跃实体 = track;
    }

    let 动画帧ID: number;
    let 上次时间 = performance.now();

    const 循环 = () => {
      const 现在 = performance.now();
      const 实际增量 = (现在 - 上次时间) / 1000;
      上次时间 = 现在;
      const 增量 = 慢放模式 ? 实际增量 * 0.35 : 实际增量;
      const 秒数 = 现在 / 1000;

      if (活跃实体 && 活跃实体.更新) {
        if (分类 === '模型') {
          活跃实体.更新(秒数, 增量, 25, 0);
        } else {
          活跃实体.更新(秒数, 增量);
        }
      }

      控制器.update();
      渲染器.render(场景, 相机);
      动画帧ID = requestAnimationFrame(循环);
    };

    循环();

    const 调整 = () => {
      if (!容器) return;
      相机.aspect = 容器.clientWidth / 容器.clientHeight;
      相机.updateProjectionMatrix();
      渲染器.setSize(容器.clientWidth, 容器.clientHeight);
    };
    window.addEventListener('resize', 调整);

    return () => {
      cancelAnimationFrame(动画帧ID);
      window.removeEventListener('resize', 调整);
      控制器.dispose();
      if (活跃实体) 活跃实体.销毁();
      渲染器.dispose();
      if (容器.contains(渲染器.domElement)) {
        容器.removeChild(渲染器.domElement);
      }
    };
  }, [分类, 实体序号, 涂鸦版本]);

  // 更新模型动作
  useEffect(() => {
    if (当前模型) {
      当前模型.设置动作(选中动作);
      // 调试钩子：截图脚本要把骨旋转清零，看静止姿态和画差多少
      (globalThis as unknown as { __模型?: unknown }).__模型 = 当前模型;
    }
  }, [选中动作, 当前模型]);

  // 修改参数
  const 调节参数 = (键: string, 值: any) => {
    const 新值 = { ...参数值, [键]: 值 };
    设置参数值(新值);
    if (当前模型) 当前模型.应用参数(新值);
    if (当前道具) 当前道具.应用参数(新值);
    if (当前赛道) 当前赛道.应用参数(新值);
    设置提示文本(`已修改参数 [${键}]：${值}`);
  };

  // 触发道具效果
  const 触发道具 = () => {
    if (当前道具) {
      const 响应 = 当前道具.触发效果();
      设置提示文本(响应);
    }
  };

  const 重置道具 = () => {
    if (当前道具) {
      当前道具.重置();
      设置提示文本('已重置道具状态');
    }
  };

  // 复制当前配置 JSON
  const 导出配置 = () => {
    const json = JSON.stringify(参数值, null, 2);
    navigator.clipboard.writeText(json);
    设置提示文本('已复制当前配置代码到剪贴板！');
  };

  // ============ 涂鸦角色 ============
  const 清空画板 = () => {
    // 真正的画在三层里，信号一变画板自己清；这里只负责把外面的状态归零
    设置清空信号((k) => k + 1);
    设置识别结果([]);
    设置涂鸦类别('');
    设置涂鸦提示('点「打开画板」开始画');
  };

  /** 把画板缩到分析栅格，出二值掩码 */
  const 取掩码 = () => {
    const cv = 画板Ref.current;
    if (!cv) return null;
    const tmp = document.createElement('canvas');
    tmp.width = 分析边;
    tmp.height = 分析边;
    const g = tmp.getContext('2d')!;
    g.drawImage(cv, 0, 0, 分析边, 分析边);
    const px = g.getImageData(0, 0, 分析边, 分析边).data;
    const 掩码 = new Uint8Array(分析边 * 分析边);
    let 有 = 0;
    for (let i = 0; i < 分析边 * 分析边; i++) {
      if (px[i * 4 + 3] > 24) {
        掩码[i] = 1;
        有++;
      }
    }
    if (有 < 60) return null;
    return 掩码;
  };

  const 自动识别 = () => {
    const 掩码 = 取掩码();
    if (!掩码) {
      设置涂鸦提示('画板还是空的');
      return;
    }
    const 排名 = 识别形态(掩码, 分析边, 分析边).slice(0, 3);
    if ((globalThis as unknown as { __特征?: boolean }).__特征) {
      let 墨 = 0;
      for (let i = 0; i < 掩码.length; i++) 墨 += 掩码[i];
      console.log(
        `[特征] 墨${墨} ` +
          Object.entries(排名[0]?.f ?? {})
            .map(([k, v]) => `${k}=${(v as number).toFixed(3)}`)
            .join(' ')
      );
    }
    设置识别结果(排名);
    if (排名.length) {
      const 首 = 排名[0];
      设置涂鸦类别(首.id);
      设置涂鸦提示(`识别为 ${首.name}（${Math.round(首.score * 100)}%）`);
    }
  };

  const 应用涂鸦 = (指定?: string, 指定轮数?: number) => {
    const cv = 画板Ref.current;
    if (!cv) return;
    const 掩码 = 取掩码();
    if (!掩码) {
      设置涂鸦提示('画板还是空的');
      return;
    }
    let id = 指定 ?? 涂鸦类别;
    if (!id) {
      const 排名 = 识别形态(掩码, 分析边, 分析边);
      if (!排名.length) {
        设置涂鸦提示('识别失败，换个画法试试');
        return;
      }
      设置识别结果(排名.slice(0, 3));
      id = 排名[0].id;
      设置涂鸦类别(id);
    }
    const 家 = 形态家族[id] ?? { 家族: 'blob' as const };
    const 轮数 = 家.家族 === 'wheel' ? (指定轮数 || 涂鸦轮数 || 家.轮数 || 4) : 家.轮数;
    // 侧面画了就走双视图体素（真体积），没画就走单视图挤出（薄板）
    const 侧 = 侧板Ref.current;
    let 侧有 = false;
    if (侧) {
      const 像 = 侧.getContext('2d')!.getImageData(0, 0, 画板边, 画板边).data;
      for (let i = 3; i < 像.length; i += 4) {
        if (像[i] > 24) {
          侧有 = true;
          break;
        }
      }
    }
    // 模型里会自己再下采样，直接把画板塞进去
    设置当前涂鸦({
      画布: cv,
      侧视图: 侧有 ? 侧 : null,
      类别: id,
      家族: 家.家族,
      轮数,
      类别名: 取形态名(id),
    });
    // 存进 localStorage，游戏那边（原版游戏，不是另起的场景）会读它建模型
    存涂鸦({
      边: 画板边,
      正: 取Alpha(cv),
      侧: 侧有 ? 取Alpha(侧!) : null,
      类别: id,
      家族: 家.家族,
      轮数,
      类别名: 取形态名(id),
    });

    设置涂鸦版本((v) => v + 1);
    设置实体序号(涂鸦序号);
    设置分类('模型');
    设置提示文本(
      `已生成涂鸦角色：${取形态名(id)} · ${家.家族} 骨架 · ${侧有 ? '双视图体素' : '单视图挤出'} · 动作源：${查源名(id)}`
    );
  };

  return (
    <>
    <div className="flex flex-col lg:flex-row h-full w-full bg-zinc-950 text-zinc-100 select-none">
      {/* 画板的合成输出：常驻不卸载，切分类也不会丢 */}
      <canvas ref={画板Ref} width={画板边} height={画板边} className="hidden" />
      <canvas ref={侧板Ref} width={画板边} height={画板边} className="hidden" />
      {/* 3D 编辑器主视口 */}
      <div className="relative flex-1 h-[55vh] lg:h-full bg-zinc-900 overflow-hidden">
        <div ref={挂载Ref} className="w-full h-full" />

        {/* 顶部状态条 */}
        <div className="absolute top-4 left-4 flex flex-col gap-1 pointer-events-none">
          <div className="text-lg font-bold text-amber-400">
            {当前模型?.名称 || 当前道具?.名称 || 当前赛道?.名称 || '实体编辑器'}
          </div>
          {(当前模型?.描述 || 当前道具?.描述 || 当前赛道?.描述) && (
            <div className="text-xs text-zinc-400 max-w-md">
              {当前模型?.描述 || 当前道具?.描述 || 当前赛道?.描述}
            </div>
          )}
          <div className="mt-1 bg-zinc-900/90 border border-amber-500/40 px-3 py-1.5 rounded text-amber-200 text-xs font-semibold max-w-lg shadow">
            {提示文本}
          </div>
        </div>

        {/* 右上角快捷视角与调试 */}
        <div className="absolute top-4 right-4 flex gap-2">
          <button
            onClick={() => 设置慢放模式(!慢放模式)}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors ${
              慢放模式
                ? 'bg-amber-500 text-zinc-950 border-amber-400'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            {慢放模式 ? '慢放开' : '慢放关'}
          </button>
          <button
            onClick={() => 设置骨架模式(!骨架模式)}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors ${
              骨架模式
                ? 'bg-amber-500 text-zinc-950 border-amber-400'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            {骨架模式 ? '骨架开' : '骨架关'}
          </button>
          {on去跑道 && (
            <button
              onClick={on去跑道}
              className="px-3 py-1.5 text-xs font-black rounded border bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400 transition-colors"
            >
              进游戏开 →
            </button>
          )}
        </div>

        {/* 道具专用触发键 */}
        {分类 === '道具' && (
          <div className="absolute bottom-5 right-5 flex gap-2">
            <button
              onClick={触发道具}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-500 active:scale-95 text-white font-bold rounded-lg shadow-lg text-sm"
            >
              扔
            </button>
            <button
              onClick={重置道具}
              className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold rounded-lg border border-zinc-700 text-sm"
            >
              重来
            </button>
          </div>
        )}
      </div>

      {/* 右侧属性与逻辑检查面板 */}
      <div className="w-full lg:w-96 bg-zinc-950 border-t lg:border-t-0 lg:border-l border-zinc-800 p-5 flex flex-col gap-4 overflow-y-auto">
        {/* 分类切换 */}
        <div className="flex bg-zinc-900 p-1 rounded-lg border border-zinc-800">
          {(['模型', '道具', '赛道'] as 编辑分类[]).map((tab) => (
            <button
              key={tab}
              onClick={() => {
                设置分类(tab);
                设置实体序号(0);
              }}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-colors ${
                分类 === tab
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* 涂鸦角色：画 → 识别形态 → 绑标准骨架 */}
        {分类 === '模型' && (
        <div className="flex flex-col gap-2 bg-zinc-900/70 p-3 rounded-lg border border-violet-800/60">
          <div className="flex items-start justify-between">
            <div className="text-xs font-bold text-violet-300 uppercase tracking-wider">涂鸦角色</div>
            <div className="text-[10px] text-zinc-500">正面必需 · 侧面可选</div>
          </div>
          {/* 画板不再挤在侧栏里 —— 两块缩略图 + 一个全屏入口 */}
          <div className="flex gap-2">
            {([
              ['正', '正面', 缩略图.正],
              ['侧', '侧面', 缩略图.侧],
            ] as const).map(([键, 名, 图]) => (
              <button
                key={键}
                onClick={() => {
                  设置画板面(键);
                  设置画板打开(true);
                }}
                className="flex-1 min-w-0 flex flex-col gap-1 group"
              >
                <span className="text-[10px] font-bold text-zinc-400 group-hover:text-violet-300 text-left">
                  {名}
                  {键 === '侧' && <span className="text-zinc-600 font-normal">（可留空）</span>}
                </span>
                <div className="relative w-full aspect-square rounded border border-zinc-700 overflow-hidden bg-[#e6e6ea] group-hover:border-violet-500">
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #cfcfd6 25%, transparent 25%, transparent 75%, #cfcfd6 75%), linear-gradient(45deg, #cfcfd6 25%, transparent 25%, transparent 75%, #cfcfd6 75%)',
                      backgroundSize: '12px 12px',
                      backgroundPosition: '0 0, 6px 6px',
                    }}
                  />
                  {图 && <img src={图} alt={名} className="absolute inset-0 w-full h-full" />}
                  <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/55 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-[11px] font-bold text-white">点开放大画</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              设置画板面('正');
              设置画板打开(true);
            }}
            className="w-full py-2 text-xs font-black rounded border bg-violet-600 text-white border-violet-400 hover:bg-violet-500"
          >
            打开画板（三层 / 色板 / 撤销）
          </button>
          <div className="flex gap-1.5">
            <button
              onClick={清空画板}
              className="flex-1 py-1.5 text-[11px] font-semibold rounded border bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700"
            >
              清空
            </button>
            <button
              onClick={自动识别}
              className="flex-1 py-1.5 text-[11px] font-semibold rounded border bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700"
            >
              识别形态
            </button>
            <button
              onClick={() => 应用涂鸦()}
              className="flex-1 py-1.5 text-[11px] font-bold rounded border bg-violet-600 text-white border-violet-400 hover:bg-violet-500"
            >
              生成角色
            </button>
          </div>
          {(形态家族[涂鸦类别]?.家族 === 'wheel') && (
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-zinc-500 w-8">轮数</span>
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    设置涂鸦轮数(n);
                    // 直接把这个数传下去：setState 还没生效，读 涂鸦轮数 拿到的是旧值
                    if (涂鸦版本 > 0) 应用涂鸦(涂鸦类别, n);
                  }}
                  className={`flex-1 py-1 text-[11px] rounded border ${
                    (涂鸦轮数 || 形态家族[涂鸦类别]?.轮数 || 4) === n
                      ? 'bg-violet-700/60 text-violet-100 border-violet-500 font-bold'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:bg-zinc-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {识别结果.length > 0 && (
            <div className="flex flex-col gap-0.5">
              {识别结果.map((r, i) => (
                <button
                  key={r.id}
                  onClick={() => {
                    设置涂鸦类别(r.id);
                    // 已经生成过角色的话，点候选名就直接按这个类别重建，
                    // 不用再点一次"生成角色"—— 认错了应该一键就能改回来
                    if (涂鸦版本 > 0) 应用涂鸦(r.id);
                    else 设置涂鸦提示(`已选定 ${r.name}，点"生成角色"套上这套骨架`);
                  }}
                  className={`flex justify-between text-[11px] px-2 py-1 rounded ${
                    涂鸦类别 === r.id
                      ? 'bg-violet-700/60 text-violet-100 font-bold'
                      : 'text-zinc-400 hover:bg-zinc-800'
                  }`}
                >
                  <span>
                    {i + 1}. {r.name}
                  </span>
                  <span className="font-mono">{Math.round(r.score * 100)}%</span>
                </button>
              ))}
            </div>
          )}
          <div className="text-[10px] text-zinc-500 leading-relaxed">{涂鸦提示}</div>
        </div>
        )}

        {/* 实体选择列表 */}
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
            选择修改对象
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {分类 === '模型' &&
              模型分组表.map(({ 组, 序号 }) => (
                <React.Fragment key={组}>
                  <div className="col-span-2 mt-1 flex items-center gap-2 first:mt-0">
                    <span className="text-[10px] font-bold text-zinc-500 tracking-widest">{组}</span>
                    <span className="text-[10px] text-zinc-700">{序号.length}</span>
                    <span className="h-px flex-1 bg-zinc-800" />
                  </div>
                  {序号.map((idx) => {
                    const 实例 = 模型名表[idx];
                    return (
                      <button
                        key={实例.id}
                        onClick={() => 设置实体序号(idx)}
                        className={`py-2 px-2.5 text-xs font-semibold rounded text-left transition-all border ${
                          实体序号 === idx
                            ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {实例.名称}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            {分类 === '模型' && (
              <React.Fragment>
                <div className="col-span-2 mt-1 flex items-center gap-2">
                  <span className="text-[10px] font-bold text-violet-400 tracking-widest">涂鸦</span>
                  <span className="h-px flex-1 bg-violet-900/60" />
                </div>
                <button
                  onClick={() => 设置实体序号(涂鸦序号)}
                  className={`col-span-2 py-2 px-2.5 text-xs font-semibold rounded text-left transition-all border ${
                    实体序号 === 涂鸦序号
                      ? 'bg-violet-600 text-white border-violet-400 font-bold'
                      : 'bg-violet-900/40 text-violet-200 border-violet-800 hover:bg-violet-800/60'
                  }`}
                >
                  {模型名表[涂鸦序号]?.名称 || '我的涂鸦'}
                </button>
              </React.Fragment>
            )}
            {分类 === '道具' &&
              所有预设道具.map((工厂, idx) => {
                const 实例 = 工厂();
                return (
                  <button
                    key={实例.id}
                    onClick={() => 设置实体序号(idx)}
                    className={`py-2 px-2.5 text-xs font-semibold rounded text-left transition-all border ${
                      实体序号 === idx
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    {实例.名称}
                  </button>
                );
              })}
            {分类 === '赛道' &&
              所有预设赛道.map((工厂, idx) => {
                const 实例 = 工厂();
                return (
                  <button
                    key={实例.id}
                    onClick={() => 设置实体序号(idx)}
                    className={`py-2 px-2.5 text-xs font-semibold rounded text-left transition-all border ${
                      实体序号 === idx
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    {实例.名称}
                  </button>
                );
              })}
          </div>
        </div>

        {/* 模型专用：动作即时触发 */}
        {分类 === '模型' && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
              测试动作
            </div>
            <div className="grid grid-cols-2 gap-1">
              {动作列表.map((动作) => (
                <button
                  key={动作}
                  onClick={() => 设置选中动作(动作)}
                  className={`py-1.5 px-2 text-[11px] font-semibold rounded text-center border transition-all ${
                    选中动作 === 动作
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-bold'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                  }`}
                >
                  {动作}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                const 方向 = 重创方向次Ref.current++ % 2 === 0 ? 1 : -1;
                当前模型Ref.current?.触发重创受击(方向, 0.72);
                设置提示文本(方向 > 0 ? '已触发：向左受击重创形变' : '已触发：向右受击重创形变');
              }}
              className="mt-1 py-1.5 px-3 text-xs font-bold rounded text-center bg-rose-600 hover:bg-rose-500 active:scale-95 text-white border border-rose-400/60 transition-all cursor-pointer"
            >
              重创受击
            </button>
          </div>
        )}

        {/* 动态属性参数调节面板 */}
        <div className="flex flex-col gap-3 bg-zinc-900/70 p-3.5 rounded-lg border border-zinc-800">
          <div className="flex justify-between items-center">
            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
              基类参数配置
            </div>
            <button
              onClick={导出配置}
              className="text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer"
            >
              复制配置
            </button>
          </div>

          {参数列表.length === 0 ? (
            <div className="text-xs text-zinc-500">此实体暂无额外调节参数</div>
          ) : (
            参数列表.map((项) => (
              <div key={项.键} className="flex flex-col gap-1">
                <div className="flex justify-between text-xs text-zinc-300 font-medium">
                  <span>{项.名称}</span>
                  <span className="font-mono text-amber-400">
                    {参数值[项.键] ?? 项.默认值}
                  </span>
                </div>
                {项.类型 === '数字' && (
                  <input
                    type="range"
                    min={项.最小值 ?? 0}
                    max={项.最大值 ?? 100}
                    step={项.步长 ?? 1}
                    value={参数值[项.键] ?? 项.默认值}
                    onChange={(e) => 调节参数(项.键, Number(e.target.value))}
                    className="w-full accent-amber-500 bg-zinc-800 h-1.5 rounded cursor-pointer"
                  />
                )}
              </div>
            ))
          )}
        </div>

        {/* 新增扩展提示 */}
        <div className="mt-auto p-3 bg-zinc-900/40 rounded border border-zinc-800/60 text-xs text-zinc-400 leading-relaxed">
          <div className="font-bold text-zinc-300 mb-1">新增扩展方法：</div>
          在代码中继承 <span className="font-mono text-amber-300">基类模型</span>、<span className="font-mono text-amber-300">基类道具</span> 或 <span className="font-mono text-amber-300">基类赛道</span>，并向注册工厂添加一行，即可自动出现在上方列表中并支持所有参数与动作。
        </div>
      </div>
    </div>

    {/* 全屏画板：正面 / 侧面各一套，各自保留自己的三层和撤销历史 */}
    <DoodlePad
      输出引用={画板Ref}
      边={画板边}
      打开={画板打开 && 画板面 === '正'}
      on关闭={() => 设置画板打开(false)}
      标题="正面 · 画一个东西"
      提示="先点「识别形态」，再点「生成角色」"
      清空信号={清空信号}
      on变化={(图) => 设置缩略图((t) => ({ ...t, 正: 图 }))}
      /* [临时] 把正面画板这张图直接存到 _doodles/，给识别验收用。
         走 _temp-doodle/server.mjs 那个本地口子，验收完连按钮一起删。 */
      on临时保存={async (图) => {
        const 名 = window.prompt('名字（带上类别：人形 / 马形 / 摩托形 …）', '');
        if (!名) return;
        try {
          const r = await fetch('http://127.0.0.1:5199/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 名, png: 图 }),
          });
          const j = await r.json();
          window.alert(j.ok ? `已存：${j.文件}` : `失败：${j.错}`);
        } catch {
          window.alert('连不上临时保存服务（_temp-doodle/server.mjs 没在跑？）');
        }
      }}
    />
    <DoodlePad
      输出引用={侧板Ref}
      边={画板边}
      打开={画板打开 && 画板面 === '侧'}
      on关闭={() => 设置画板打开(false)}
      标题="侧面 · 可留空"
      提示="人形按骨架自动长圆管，不靠侧面；车和团块画了侧面才有真体积"
      清空信号={清空信号}
      on变化={(图) => 设置缩略图((t) => ({ ...t, 侧: 图 }))}
    />
    </>
  );
}
