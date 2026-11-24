/**
 * 涂鸦画板
 * ---------------------------------------------------------------
 * 三块叠起来的 canvas（三层图层），一个隐藏的合成 canvas 给外面用。
 *
 * 为什么是三层而不是一层：
 *   画人通常是"先描轮廓，再填色，最后补眼睛"三个动作。
 *   一层画下去，改轮廓就得连填色一起擦。分层之后每层单独清、单独撤。
 *
 * 为什么舞台是棋盘格不是白底：
 *   白底会让人以为"白色也是画的一部分"——填色的时候不敢留空，
 *   生成出来整个角色都是白的。棋盘格是"这里是透明的"的通用语言。
 *
 * 为什么有网格：
 *   角色会被归一化到同一个包围盒里，画在正中间、占满八成高度，
 *   生成出来的比例才稳定。没有参照就只能凭手感。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

export type 画笔种类 = '铅笔' | '马克笔' | '橡皮';

export const 色板 = [
  '#1f2a44',
  '#0b0b0f',
  '#c0392b',
  '#e8912a',
  '#e8c72a',
  '#3f9e5a',
  '#2f7fd0',
  '#8b5cf6',
  '#f4f0e4',
];

const 层数 = 3;
/** 撤销最多记多少步。每步是一层的整张 ImageData，多了吃内存 */
const 最多步 = 24;

export default function DoodlePad({
  输出引用,
  边,
  打开,
  on关闭,
  标题,
  提示,
  清空信号,
  on变化,
  on临时保存,
}: {
  输出引用: React.RefObject<HTMLCanvasElement | null>;
  边: number;
  打开: boolean;
  on关闭: () => void;
  标题?: string;
  提示?: string;
  /** 数字变化时把三层一起清空（外面那个「清空」按钮用） */
  清空信号?: number;
  /** 每次落笔结束 / 撤销 / 清空后回调一张缩略图（dataURL） */
  on变化?: (缩略图: string) => void;
  /**
   * [临时] 导出当前合成图（透明底 PNG 的 dataURL）。
   * 给的是给外部"存到本地文件"用的口子，不传就不显示那个按钮。
   * 验收完删掉这个 prop 和工具栏里那颗按钮即可。
   */
  on临时保存?: (图: string) => void;
}) {
  const [工具, 设置工具] = useState<画笔种类>('铅笔');
  const [色, 设置色] = useState(色板[0]);
  const [粗细, 设置粗细] = useState(9);
  const [当前层, 设置当前层] = useState(0);
  const [层可见, 设置层可见] = useState([true, true, true]);
  const [层有料, 设置层有料] = useState([false, false, false]);
  const [可撤步数, 设置可撤步数] = useState(0);

  const 层Ref = useRef<(HTMLCanvasElement | null)[]>([null, null, null]);
  const 画中 = useRef(false);
  const 上笔 = useRef<{ x: number; y: number } | null>(null);
  const 历史 = useRef<{ 层: number; 图: ImageData }[]>([]);

  // ---- 合成：三层按可见性叠到输出画布 ----
  const 合成 = useCallback(() => {
    const 出 = 输出引用.current;
    if (!出) return;
    const g = 出.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, 边, 边);
    for (let i = 0; i < 层数; i++) {
      const c = 层Ref.current[i];
      if (c && 层可见[i]) g.drawImage(c, 0, 0);
    }
  }, [边, 层可见, 输出引用]);

  useEffect(() => {
    合成();
  }, [合成, 打开]);

  // ---- 每层画完一轮就看看有没有内容（用来点亮层号上的小圆点）----
  const 刷新有料 = useCallback(() => {
    const 新 = [false, false, false];
    for (let i = 0; i < 层数; i++) {
      const c = 层Ref.current[i];
      if (!c) continue;
      const d = c.getContext('2d')!.getImageData(0, 0, 边, 边).data;
      for (let k = 3; k < d.length; k += 4) {
        if (d[k] > 8) {
          新[i] = true;
          break;
        }
      }
    }
    设置层有料(新);
  }, [边]);

  const 取点 = (e: React.PointerEvent<HTMLDivElement>) => {
    const c = 层Ref.current[0];
    if (!c) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 边,
      y: ((e.clientY - r.top) / r.height) * 边,
    };
  };

  const 落笔 = (e: React.PointerEvent<HTMLDivElement>) => {
    const cv = 层Ref.current[当前层];
    if (!cv) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const g = cv.getContext('2d')!;
    // 一笔 = 一个撤销步。落笔前先把这层拍个快照
    历史.current.push({ 层: 当前层, 图: g.getImageData(0, 0, 边, 边) });
    if (历史.current.length > 最多步) 历史.current.shift();
    设置可撤步数(历史.current.length);

    画中.current = true;
    const p = 取点(e);
    上笔.current = p;
    画一段(g, p, p);
  };

  const 移动 = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!画中.current) return;
    const cv = 层Ref.current[当前层];
    const 上 = 上笔.current;
    if (!cv || !上) return;
    const p = 取点(e);
    画一段(cv.getContext('2d')!, 上, p);
    上笔.current = p;
  };

  const 抬笔 = () => {
    if (!画中.current) return;
    画中.current = false;
    上笔.current = null;
    合成();
    刷新有料();
    通知();
  };

  /** 把当前合成结果递给外面当缩略图。只在手势结束时调，不跟着 pointermove 走 */
  const 通知 = useCallback(() => {
    const 出 = 输出引用.current;
    if (出 && on变化) on变化(出.toDataURL());
  }, [输出引用, on变化]);

  const 画一段 = (g: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }) => {
    g.save();
    // 橡皮走 destination-out：只擦当前层，擦不穿下面的层
    g.globalCompositeOperation = 工具 === '橡皮' ? 'destination-out' : 'source-over';
    g.strokeStyle = 色;
    g.fillStyle = 色;
    g.globalAlpha = 工具 === '马克笔' ? 0.55 : 1;
    g.lineWidth = 工具 === '橡皮' ? 粗细 * 1.6 : 粗细;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (a.x === b.x && a.y === b.y) {
      g.beginPath();
      g.arc(a.x, a.y, g.lineWidth / 2, 0, Math.PI * 2);
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    g.restore();
    // 实时预览：不等抬笔就把当前层叠到输出上
    合成();
  };

  const 撤销 = () => {
    const 末 = 历史.current.pop();
    if (!末) return;
    const cv = 层Ref.current[末.层];
    if (cv) cv.getContext('2d')!.putImageData(末.图, 0, 0);
    设置可撤步数(历史.current.length);
    合成();
    刷新有料();
    通知();
  };

  const 清空当前层 = () => {
    const cv = 层Ref.current[当前层];
    if (!cv) return;
    const g = cv.getContext('2d')!;
    历史.current.push({ 层: 当前层, 图: g.getImageData(0, 0, 边, 边) });
    if (历史.current.length > 最多步) 历史.current.shift();
    设置可撤步数(历史.current.length);
    g.clearRect(0, 0, 边, 边);
    合成();
    刷新有料();
    通知();
  };

  const 清空全部 = () => {
    for (let i = 0; i < 层数; i++) 层Ref.current[i]?.getContext('2d')!.clearRect(0, 0, 边, 边);
    历史.current = [];
    设置可撤步数(0);
    合成();
    刷新有料();
    通知();
  };

  // Ctrl+Z / Cmd+Z
  useEffect(() => {
    if (!打开) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        撤销();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 换工具时给个顺手的默认粗细
  const 切工具 = (t: 画笔种类) => {
    设置工具(t);
    if (t === '铅笔') 设置粗细(9);
    else if (t === '马克笔') 设置粗细(26);
    else 设置粗细(24);
  };

  // 外面点「清空」：三层一起清掉
  useEffect(() => {
    if (!清空信号) return;
    for (let i = 0; i < 层数; i++) 层Ref.current[i]?.getContext('2d')!.clearRect(0, 0, 边, 边);
    历史.current = [];
    设置可撤步数(0);
    合成();
    刷新有料();
    通知();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [清空信号]);

  return (
    <div className={打开 ? 'fixed inset-0 z-50 flex flex-col bg-zinc-950' : 'hidden'}>
      {/* ---- 工具栏 ---- */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-zinc-900 border-b border-zinc-800">
        <div className="flex items-center gap-1">
          {(['铅笔', '马克笔', '橡皮'] as 画笔种类[]).map((t) => (
            <button
              key={t}
              onClick={() => 切工具(t)}
              className={`px-3 py-1.5 text-xs font-bold rounded border transition-colors ${
                工具 === t
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-zinc-500">粗细</span>
          <input
            type="range"
            min={3}
            max={48}
            value={粗细}
            onChange={(e) => 设置粗细(Number(e.target.value))}
            className="w-24 accent-amber-500"
          />
          <span className="text-[10px] text-zinc-400 w-6 tabular-nums">{粗细}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {色板.map((c) => (
            <button
              key={c}
              onClick={() => {
                设置色(c);
                if (工具 === '橡皮') 切工具('铅笔');
              }}
              style={{ background: c }}
              title={c}
              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                色 === c ? 'border-amber-400 scale-110' : 'border-zinc-700 hover:scale-105'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] text-zinc-500 mr-1">图层</span>
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              onClick={() => 设置当前层(i)}
              className={`relative w-8 h-7 text-[11px] font-bold rounded border ${
                当前层 === i
                  ? 'bg-violet-600 text-white border-violet-400'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:bg-zinc-700'
              }`}
            >
              {i + 1}
              {层有料[i] && (
                <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          ))}
          <button
            onClick={() => {
              const 新 = [...层可见];
              新[当前层] = !新[当前层];
              设置层可见(新);
            }}
            className={`ml-1 px-2 h-7 text-[11px] rounded border ${
              层可见[当前层]
                ? 'bg-zinc-800 text-zinc-300 border-zinc-700'
                : 'bg-zinc-950 text-zinc-600 border-zinc-800'
            }`}
          >
            {层可见[当前层] ? '显示' : '隐藏'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            onClick={撤销}
            disabled={!可撤步数}
            className={`px-3 py-1.5 text-xs font-semibold rounded border ${
              可撤步数
                ? 'bg-zinc-800 text-zinc-200 border-zinc-700 hover:bg-zinc-700'
                : 'bg-zinc-900 text-zinc-600 border-zinc-800 cursor-not-allowed'
            }`}
          >
            撤销 {可撤步数 > 0 && <span className="text-zinc-500">{可撤步数}</span>}
          </button>
          <button
            onClick={清空当前层}
            className="px-3 py-1.5 text-xs font-semibold rounded border bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700"
          >
            清空本层
          </button>
          <button
            onClick={清空全部}
            className="px-3 py-1.5 text-xs font-semibold rounded border bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700"
          >
            全清
          </button>
          <button
            onClick={() => {
              合成();
              on关闭();
            }}
            className="px-4 py-1.5 text-xs font-black rounded border bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400"
          >
            完成
          </button>
          {/* [临时] 把这张图直接存到 _doodles/，给识别验收用 */}
          {on临时保存 && (
            <button
              onClick={() => {
                合成();
                const 出 = 输出引用.current;
                if (!出) return;
                on临时保存(出.toDataURL('image/png'));
              }}
              className="px-3 py-1.5 text-xs font-bold rounded border bg-violet-600 text-white border-violet-500 hover:bg-violet-500"
            >
              存到 _doodles
            </button>
          )}
        </div>
      </div>

      {/* ---- 画布 ---- */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center p-4">
        <div className="h-full max-h-full aspect-square relative rounded-lg overflow-hidden shadow-2xl ring-1 ring-zinc-700">
          {/* 棋盘格：表示"这里是透明的"。压淡一点，别跟网格抢注意力 */}
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: '#eaeaee',
              backgroundImage:
                'linear-gradient(45deg, #dcdce2 25%, transparent 25%, transparent 75%, #dcdce2 75%), linear-gradient(45deg, #dcdce2 25%, transparent 25%, transparent 75%, #dcdce2 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 8px 8px',
            }}
          />
          {/* 三层 */}
          {[0, 1, 2].map((i) => (
            <canvas
              key={i}
              ref={(el) => {
                层Ref.current[i] = el;
              }}
              width={边}
              height={边}
              className="absolute inset-0 w-full h-full"
              style={{ opacity: 层可见[i] ? 1 : 0.12 }}
            />
          ))}
          {/* 网格：16×16。压过棋盘格，不然看不见 */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(40,40,70,.26) 1px, transparent 1px), linear-gradient(to bottom, rgba(40,40,70,.26) 1px, transparent 1px)',
              backgroundSize: '6.25% 6.25%',
            }}
          />
          <div className="absolute inset-y-0 left-1/2 w-px bg-amber-500/45 pointer-events-none" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-amber-500/45 pointer-events-none" />
          {/* 事件层 */}
          <div
            className="absolute inset-0 touch-none cursor-crosshair"
            onPointerDown={落笔}
            onPointerMove={移动}
            onPointerUp={抬笔}
            onPointerCancel={抬笔}
          />
        </div>

        {/* 右侧说明：绝对定位，不占画布的位置，画布才真正居中 */}
        <div className="hidden xl:flex flex-col gap-2 absolute right-5 top-5 w-56 text-[11px] text-zinc-500 leading-relaxed pointer-events-none">
          <div className="text-xs font-bold text-zinc-300">{标题 || '画角色'}</div>
          <div>· 画在正中间，占满八成高度，比例最稳</div>
          <div>· 棋盘格是透明的，不用把背景涂满</div>
          <div>· 三层分开画：轮廓 / 填色 / 细节</div>
          <div>· 橡皮只擦当前层，擦不穿下面</div>
          <div>· Ctrl+Z 撤销</div>
          {提示 && <div className="mt-2 text-amber-300/80">{提示}</div>}
        </div>
      </div>
    </div>
  );
}
