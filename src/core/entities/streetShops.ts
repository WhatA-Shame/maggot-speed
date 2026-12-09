import * as THREE from 'three';
import {
  参数定义,
  受力补偿环境,
  基类模型,
  粗糙着色,
  光滑着色,
  金属着色,
  角色惯性器,
  计算倒地曲线,
} from '../entityShared.ts';
import {
  创建圆角方体几何,
  创建弯管几何,
} from './jungleSculptHelpers.ts';

interface 街区纹理缓存 {
  地砖色?: THREE.CanvasTexture;
  地砖凸?: THREE.CanvasTexture;
  外墙瓷砖色?: THREE.CanvasTexture;
  外墙瓷砖凸?: THREE.CanvasTexture;
  铝塑板色?: THREE.CanvasTexture;
  铝塑板凸?: THREE.CanvasTexture;
  拉丝金属粗?: THREE.CanvasTexture;
  木纹台面色?: THREE.CanvasTexture;
  外卖招牌?: THREE.CanvasTexture;
  取餐柜?: THREE.CanvasTexture;
  调度屏?: THREE.CanvasTexture;
  便利招牌?: THREE.CanvasTexture;
  全天灯牌?: THREE.CanvasTexture;
  货架陈列?: THREE.CanvasTexture;
  冰柜陈列?: THREE.CanvasTexture;
  饮料机面?: THREE.CanvasTexture;
}

const 纹理缓存: 街区纹理缓存 = {};

function 建画布纹理(
  宽: number,
  高: number,
  绘制: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  重复X = 1,
  重复Y = 1,
  是线性数据 = false
): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 宽;
  canvas.height = 高;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  绘制(ctx, 宽, 高);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = 是线性数据 ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (重复X !== 1 || 重复Y !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(重复X, 重复Y);
  }
  tex.needsUpdate = true;
  return tex;
}

function 伪随机(种子: number): () => number {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function 获取地砖材质纹(): {
  色?: THREE.CanvasTexture;
  凸?: THREE.CanvasTexture;
} {
  if (!纹理缓存.地砖色) {
    纹理缓存.地砖色 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        const rng = 伪随机(1024);
        ctx.fillStyle = '#7c8a9b';
        ctx.fillRect(0, 0, w, h);
        const n = 4;
        const s = w / n;
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const x = c * s;
            const y = r * s;
            const 明暗 = (r + c) % 2 === 0 ? 174 : 158;
            const 微偏 = Math.round((rng() - 0.5) * 10);
            ctx.fillStyle = `rgb(${明暗 + 微偏},${明暗 + 9 + 微偏},${明暗 + 22 + 微偏})`;
            ctx.fillRect(x + 3, y + 3, s - 6, s - 6);
            // 花岗岩矿物细点与边角磨亮
            for (let p = 0; p < 85; p++) {
              const px = x + 4 + rng() * (s - 8);
              const py = y + 4 + rng() * (s - 8);
              ctx.fillStyle = p % 3 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
              ctx.fillRect(px, py, 2, 2);
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 4, y + s - 4);
            ctx.lineTo(x + 4, y + 4);
            ctx.lineTo(x + s - 4, y + 4);
            ctx.stroke();
          }
        }
        ctx.strokeStyle = 'rgba(15,23,42,0.36)';
        ctx.lineWidth = 4;
        for (let i = 0; i <= n; i++) {
          ctx.beginPath();
          ctx.moveTo(i * s, 0);
          ctx.lineTo(i * s, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * s);
          ctx.lineTo(w, i * s);
          ctx.stroke();
        }
      },
      2,
      2
    );
  }
  if (!纹理缓存.地砖凸) {
    纹理缓存.地砖凸 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        const rng = 伪随机(2048);
        ctx.fillStyle = '#c8c8c8';
        ctx.fillRect(0, 0, w, h);
        const n = 4;
        const s = w / n;
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const x = c * s;
            const y = r * s;
            for (let p = 0; p < 120; p++) {
              const v = 170 + Math.floor(rng() * 65);
              ctx.fillStyle = `rgb(${v},${v},${v})`;
              ctx.fillRect(x + 5 + rng() * (s - 10), y + 5 + rng() * (s - 10), 3, 3);
            }
          }
        }
        ctx.strokeStyle = '#383838';
        ctx.lineWidth = 6;
        for (let i = 0; i <= n; i++) {
          ctx.beginPath();
          ctx.moveTo(i * s, 0);
          ctx.lineTo(i * s, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * s);
          ctx.lineTo(w, i * s);
          ctx.stroke();
        }
      },
      2,
      2,
      true
    );
  }
  return { 色: 纹理缓存.地砖色, 凸: 纹理缓存.地砖凸 };
}

function 获取外墙瓷砖材质纹(): {
  色?: THREE.CanvasTexture;
  凸?: THREE.CanvasTexture;
} {
  if (!纹理缓存.外墙瓷砖色) {
    纹理缓存.外墙瓷砖色 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        const rng = 伪随机(3072);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, w, h);
        const cols = 4;
        const rows = 8;
        const cw = w / cols;
        const ch = h / rows;
        for (let r = 0; r < rows; r++) {
          const 错位 = r % 2 === 1 ? cw * 0.5 : 0;
          for (let c = -1; c <= cols; c++) {
            const x = c * cw + 错位;
            const y = r * ch;
            const 亮 = 244 + Math.floor((rng() - 0.5) * 10);
            const g = ctx.createLinearGradient(x, y, x, y + ch);
            g.addColorStop(0, `rgb(${亮},${亮 + 2},${亮 + 4})`);
            g.addColorStop(1, `rgb(${亮 - 10},${亮 - 6},${亮 - 2})`);
            ctx.fillStyle = g;
            ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fillRect(x + 4, y + 3, cw - 8, 4);
          }
        }
      },
      2,
      2
    );
  }
  if (!纹理缓存.外墙瓷砖凸) {
    纹理缓存.外墙瓷砖凸 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#505050';
        ctx.fillRect(0, 0, w, h);
        const cols = 4;
        const rows = 8;
        const cw = w / cols;
        const ch = h / rows;
        ctx.fillStyle = '#e8e8e8';
        for (let r = 0; r < rows; r++) {
          const 错位 = r % 2 === 1 ? cw * 0.5 : 0;
          for (let c = -1; c <= cols; c++) {
            ctx.fillRect(c * cw + 错位 + 3, r * ch + 3, cw - 6, ch - 6);
          }
        }
      },
      2,
      2,
      true
    );
  }
  return { 色: 纹理缓存.外墙瓷砖色, 凸: 纹理缓存.外墙瓷砖凸 };
}

function 获取铝塑板材质纹(): {
  色?: THREE.CanvasTexture;
  凸?: THREE.CanvasTexture;
} {
  if (!纹理缓存.铝塑板色) {
    纹理缓存.铝塑板色 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#f8fafc');
        g.addColorStop(0.5, '#f1f5f9');
        g.addColorStop(1, '#e2e8f0');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        const cols = 2;
        const rows = 4;
        const cw = w / cols;
        const ch = h / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = c * cw;
            const y = r * ch;
            ctx.strokeStyle = 'rgba(51,65,85,0.28)';
            ctx.lineWidth = 4;
            ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 5, y + 5, cw - 10, ch - 10);
            // 工业铆钉细节
            ctx.fillStyle = '#94a3b8';
            for (const [rx, ry] of [
              [x + 14, y + 14],
              [x + cw - 14, y + 14],
              [x + 14, y + ch - 14],
              [x + cw - 14, y + ch - 14],
            ]) {
              ctx.beginPath();
              ctx.arc(rx, ry, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      },
      1,
      1
    );
  }
  if (!纹理缓存.铝塑板凸) {
    纹理缓存.铝塑板凸 = 建画布纹理(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(0, 0, w, h);
        const cols = 2;
        const rows = 4;
        const cw = w / cols;
        const ch = h / rows;
        ctx.strokeStyle = '#303030';
        ctx.lineWidth = 6;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            ctx.strokeRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
          }
        }
      },
      1,
      1,
      true
    );
  }
  return { 色: 纹理缓存.铝塑板色, 凸: 纹理缓存.铝塑板凸 };
}

function 获取拉丝金属粗糙纹(): THREE.CanvasTexture | undefined {
  if (纹理缓存.拉丝金属粗) return 纹理缓存.拉丝金属粗;
  纹理缓存.拉丝金属粗 = 建画布纹理(
    256,
    256,
    (ctx, w, h) => {
      const rng = 伪随机(4096);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        const v = 95 + Math.floor(rng() * 75);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }
    },
    1,
    1,
    true
  );
  return 纹理缓存.拉丝金属粗;
}

function 获取木纹台面纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.木纹台面色) return 纹理缓存.木纹台面色;
  纹理缓存.木纹台面色 = 建画布纹理(256, 256, (ctx, w, h) => {
    const rng = 伪随机(5120);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#c27022');
    g.addColorStop(0.5, '#d9832f');
    g.addColorStop(1, '#b8641c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 拼接木条与纵横木丝
    for (let r = 0; r < 6; r++) {
      const y = (r / 6) * h;
      const 条高 = h / 6;
      const 偏 = Math.round((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${198 + 偏},${120 + Math.round(偏 * 0.7)},${46 + Math.round(偏 * 0.4)})`;
      ctx.fillRect(0, y + 1, w, 条高 - 2);
      ctx.strokeStyle = 'rgba(92,43,10,0.34)';
      ctx.lineWidth = 1.5;
      for (let s = 0; s < 5; s++) {
        const sy = y + 6 + s * 7;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        for (let x = 0; x <= w; x += 32) {
          ctx.lineTo(x, sy + Math.sin((x / w) * Math.PI * 3 + r + s) * 2.2);
        }
        ctx.stroke();
      }
    }
  });
  return 纹理缓存.木纹台面色;
}

function 获取外卖招牌纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.外卖招牌) return 纹理缓存.外卖招牌;
  纹理缓存.外卖招牌 = 建画布纹理(512, 160, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.44, h * 0.5, 20, w * 0.48, h * 0.5, w * 0.65);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.45, '#facc15');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 速度斜纹饰条
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 4; i++) {
      const sx = 24 + i * 26;
      ctx.beginPath();
      ctx.moveTo(sx, 14);
      ctx.lineTo(sx + 14, 14);
      ctx.lineTo(sx - 6, h - 14);
      ctx.lineTo(sx - 20, h - 14);
      ctx.closePath();
      ctx.fill();
    }

    // 外框铝边阴影 + 内高光条
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // 右侧圆章闪电徽标
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(w - 78, h / 2, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(w - 70, h / 2 - 28);
    ctx.lineTo(w - 96, h / 2 + 2);
    ctx.lineTo(w - 76, h / 2 + 2);
    ctx.lineTo(w - 86, h / 2 + 28);
    ctx.lineTo(w - 58, h / 2 - 4);
    ctx.lineTo(w - 78, h / 2 - 4);
    ctx.closePath();
    ctx.fill();

    // 立体字投影
    ctx.font = 'bold 80px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillText('外卖站', w * 0.43 + 3, h / 2 + 6);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('外卖站', w * 0.43, h / 2 + 3);
  });
  return 纹理缓存.外卖招牌;
}

function 获取取餐柜纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.取餐柜) return 纹理缓存.取餐柜;
  纹理缓存.取餐柜 = 建画布纹理(512, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#e2e8f0');
    bg.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cols = 3;
    const rows = 4;
    const pad = 16;
    const cw = (w - pad * (cols + 1)) / cols;
    const ch = (h - pad * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = pad + c * (cw + pad);
        const y = pad + r * (ch + pad);
        // 中列第2格做扫码中控屏
        if (r === 1 && c === 1) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x, y, cw, ch);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 14, y + 14, cw - 28, ch * 0.48);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(x + 22, y + ch * 0.70, cw - 44, 16);
          continue;
        }
        const hot = (r + c) % 3 === 0;
        const cold = (r * 3 + c) % 4 === 1;
        ctx.fillStyle = hot ? '#fef3c7' : cold ? '#e0f2fe' : '#f8fafc';
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = hot ? '#d97706' : cold ? '#0284c7' : '#64748b';
        ctx.lineWidth = 6;
        ctx.strokeRect(x, y, cw, ch);

        // 柜门透视视窗 + 反光斜线 + LED 状态灯 + 金属暗扣
        ctx.fillStyle = hot ? '#f59e0b' : cold ? '#0ea5e9' : '#94a3b8';
        ctx.fillRect(x + 14, y + 14, cw - 28, ch * 0.42);
        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        ctx.fillRect(x + 18, y + 18, cw - 36, 10);
        ctx.fillStyle = hot ? '#22c55e' : cold ? '#38bdf8' : '#64748b';
        ctx.beginPath();
        ctx.arc(x + 22, y + ch - 20, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + cw - 22, y + ch * 0.62, 8, 22);
      }
    }
  });
  return 纹理缓存.取餐柜;
}

function 获取调度屏纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.调度屏) return 纹理缓存.调度屏;
  纹理缓存.调度屏 = 建画布纹理(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(1, '#020617');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.lineWidth = 2;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 12);
      ctx.stroke();
    }

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    const bars = ['#22c55e', '#facc15', '#38bdf8', '#f97316'];
    for (let i = 0; i < 4; i++) {
      const y = 44 + i * 48;
      ctx.fillStyle = bars[i];
      ctx.beginPath();
      ctx.arc(54, y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(248,250,252,0.88)';
      ctx.fillRect(88, y - 9, 200 + ((i * 67) % 130), 18);
      ctx.fillStyle = bars[i];
      ctx.fillRect(w - 86, y - 9, 46, 18);
    }
  });
  return 纹理缓存.调度屏;
}

function 获取便利店招牌纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.便利招牌) return 纹理缓存.便利招牌;
  纹理缓存.便利招牌 = 建画布纹理(512, 160, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 16, w / 2, h / 2, w * 0.56);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.75, '#f8fafc');
    g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 经典三色便利店横带
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 4, w, 6);

    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, h - 28, w, 14);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, h - 14, w, 14);

    ctx.font = 'bold 78px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15,23,42,0.16)';
    ctx.fillText('便利店', w / 2 + 2, h / 2 + 3);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('便利店', w / 2, h / 2 + 1);
  });
  return 纹理缓存.便利招牌;
}

function 获取24H灯牌纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.全天灯牌) return 纹理缓存.全天灯牌;
  纹理缓存.全天灯牌 = 建画布纹理(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, w * 0.6);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(28, 28, w - 56, 22);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(28, h - 50, w - 56, 22);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 84px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('24H', w / 2, h / 2 + 3);
  });
  return 纹理缓存.全天灯牌;
}

function 获取货架陈列纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.货架陈列) return 纹理缓存.货架陈列;
  纹理缓存.货架陈列 = 建画布纹理(512, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fefce8');
    bg.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cols = ['#ef4444', '#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#fb7185', '#0ea5e9'];
    for (let r = 0; r < 4; r++) {
      const shelfY = 104 + r * 112;
      // 层板下灯带投影与标价条
      ctx.fillStyle = 'rgba(254,240,138,0.55)';
      ctx.fillRect(16, r * 112 + 8, w - 32, 14);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(14, shelfY, w - 28, 16);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(20, shelfY + 3, w - 40, 6);

      for (let c = 0; c < 10; c++) {
        const bx = 24 + c * 47;
        const bh = 46 + ((r * 3 + c) % 4) * 9;
        const bw = 34;
        ctx.fillStyle = cols[(r * 3 + c) % cols.length];
        ctx.fillRect(bx, shelfY - bh, bw, bh);
        // 包装腰封与高光条
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.fillRect(bx + 4, shelfY - bh + 10, bw - 8, 10);
        ctx.fillStyle = 'rgba(255,255,255,0.30)';
        ctx.fillRect(bx + 3, shelfY - bh + 2, 6, bh - 4);
      }
    }
  });
  return 纹理缓存.货架陈列;
}

function 获取冰柜陈列纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.冰柜陈列) return 纹理缓存.冰柜陈列;
  纹理缓存.冰柜陈列 = 建画布纹理(256, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#cffafe');
    bg.addColorStop(0.5, '#e0f2fe');
    bg.addColorStop(1, '#bae6fd');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cols = ['#0284c7', '#ef4444', '#16a34a', '#f97316', '#facc15', '#ec4899'];
    for (let r = 0; r < 5; r++) {
      const sy = 86 + r * 86;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(12, sy, w - 24, 10);
      for (let c = 0; c < 5; c++) {
        const bx = 22 + c * 44;
        const bh = 48 + ((r + c) % 2) * 10;
        ctx.fillStyle = cols[(r * 2 + c) % cols.length];
        ctx.fillRect(bx, sy - bh, 28, bh);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx + 6, sy - bh - 7, 16, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(bx + 4, sy - bh + 6, 6, bh - 12);
      }
    }
  });
  return 纹理缓存.冰柜陈列;
}

function 获取饮料机面纹理(): THREE.CanvasTexture | undefined {
  if (纹理缓存.饮料机面) return 纹理缓存.饮料机面;
  纹理缓存.饮料机面 = 建画布纹理(256, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#e0f2fe');
    g.addColorStop(1, '#bae6fd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const cols = ['#ef4444', '#facc15', '#22c55e', '#0ea5e9', '#f97316'];
    for (let r = 0; r < 4; r++) {
      const y = 38 + r * 74;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(18, y + 48, w - 36, 10);
      for (let c = 0; c < 4; c++) {
        const x = 28 + c * 52;
        ctx.fillStyle = cols[(r + c) % cols.length];
        ctx.fillRect(x, y, 34, 44);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(x + 5, y + 8, 8, 28);
      }
    }
    // 支付屏与取货推板口
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(w - 64, 342, 34, 24);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(34, 384, w - 68, 88);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.strokeRect(34, 384, w - 68, 88);
  });
  return 纹理缓存.饮料机面;
}

// ============================================================
// 1. 街区生活建筑：外卖站
// ============================================================
export class 外卖站模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 屋身枢 = new THREE.Group();
  private 屋顶枢 = new THREE.Group();
  private 招牌枢 = new THREE.Group();
  private 警示灯枢 = new THREE.Group();
  private 小电驴枢 = new THREE.Group();
  private 头盔枢 = new THREE.Group();
  private 餐袋组: THREE.Group[] = [];
  private 蒸汽A = new THREE.Mesh();
  private 蒸汽B = new THREE.Mesh();
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_delivery_station', '外卖站', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 3.55 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.屋身枢 = new THREE.Group();
    this.屋顶枢 = new THREE.Group();
    this.招牌枢 = new THREE.Group();
    this.警示灯枢 = new THREE.Group();
    this.小电驴枢 = new THREE.Group();
    this.头盔枢 = new THREE.Group();
    this.餐袋组 = [];

    this.模型组.add(this.根枢);
    this.根枢.add(this.屋身枢, this.小电驴枢);
    this.屋身枢.add(this.屋顶枢, this.招牌枢, this.警示灯枢);

    const 地砖 = 获取地砖材质纹();
    const 地面材 = 地砖.色
      ? new THREE.MeshStandardMaterial({
          map: 地砖.色,
          bumpMap: 地砖.凸,
          bumpScale: 0.018 * k,
          roughness: 0.88,
          metalness: 0.04,
        })
      : 粗糙着色(0x94a3b8);

    const 铝板 = 获取铝塑板材质纹();
    const 铝板白墙材 = 铝板.色
      ? new THREE.MeshPhysicalMaterial({
          map: 铝板.色,
          bumpMap: 铝板.凸,
          bumpScale: 0.012 * k,
          roughness: 0.34,
          metalness: 0.14,
          clearcoat: 0.35,
          clearcoatRoughness: 0.25,
        })
      : 光滑着色(0xf8fafc);

    const 拉丝粗 = 获取拉丝金属粗糙纹();
    const 拉丝钢材 = new THREE.MeshPhysicalMaterial({
      color: 0xdbe3ec,
      metalness: 0.86,
      roughness: 0.28,
      roughnessMap: 拉丝粗,
      clearcoat: 0.18,
    });
    const 炭黑钢架 = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.68,
      roughness: 0.42,
      roughnessMap: 拉丝粗,
    });
    const 深灰石材 = 粗糙着色(0x475569);
    const 明黄烤漆 = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    const 暖橙烤漆 = new THREE.MeshPhysicalMaterial({
      color: 0xf97316,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.09,
    });
    const 天蓝烤漆 = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.07,
    });
    const 护目镜材 = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.16,
      roughness: 0.05,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.86,
    });
    const 木纹 = 获取木纹台面纹理();
    const 原木台材 = 木纹
      ? new THREE.MeshPhysicalMaterial({
          map: 木纹,
          roughness: 0.42,
          metalness: 0.04,
          clearcoat: 0.32,
          clearcoatRoughness: 0.24,
        })
      : 粗糙着色(0xb45309);
    const 胶轮材 = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.04 });
    const 织袋材 = (色: number) =>
      new THREE.MeshStandardMaterial({ color: 色, roughness: 0.68, metalness: 0.05 });
    const 白贴纸材 = 光滑着色(0xf8fafc);
    const 暖光材 = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });

    // 1. 路边花岗岩地台 (y = 0) + 路缘护边 + 黄色盲道条 + 双色反光防撞柱
    const 地台 = new THREE.Mesh(创建圆角方体几何(2.96 * k, 0.16 * k, 2.26 * k, 0.03 * k), 地面材);
    地台.position.set(0, 0.08 * k, 0);
    地台.receiveShadow = true;
    地台.castShadow = true;
    this.屋身枢.add(地台);

    const 路缘护边 = new THREE.Mesh(创建圆角方体几何(3.00 * k, 0.05 * k, 0.10 * k, 0.01 * k), 深灰石材);
    路缘护边.position.set(0, 0.025 * k, 1.12 * k);
    this.屋身枢.add(路缘护边);

    const 路缘黄线 = new THREE.Mesh(创建圆角方体几何(2.88 * k, 0.032 * k, 0.11 * k, 0.008 * k), 明黄烤漆);
    路缘黄线.position.set(0, 0.166 * k, 1.03 * k);
    this.屋身枢.add(路缘黄线);

    for (const sx of [-1.32, 1.32]) {
      const 柱脚盘 = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * k, 0.095 * k, 0.03 * k, 12), 炭黑钢架);
      柱脚盘.position.set(sx * k, 0.175 * k, 0.96 * k);
      this.屋身枢.add(柱脚盘);
      const 防撞柱 = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.062 * k, 0.44 * k, 14), 明黄烤漆);
      防撞柱.position.set(sx * k, 0.39 * k, 0.96 * k);
      防撞柱.castShadow = true;
      this.屋身枢.add(防撞柱);
      const 反光环 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.060 * k, 0.060 * k, 0.075 * k, 14),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.35, roughness: 0.25 })
      );
      反光环.position.set(sx * k, 0.49 * k, 0.96 * k);
      this.屋身枢.add(反光环);
    }

    // 2. 主站房工业钢构柱 + 铝塑板背墙/侧墙 + 左侧智能取餐柜翼
    const 站房背墙 = new THREE.Mesh(创建圆角方体几何(2.12 * k, 1.56 * k, 0.18 * k, 0.025 * k), 铝板白墙材);
    站房背墙.position.set(-0.20 * k, 0.94 * k, -0.78 * k);
    站房背墙.castShadow = true;
    站房背墙.receiveShadow = true;
    this.屋身枢.add(站房背墙);

    const 后墙黄腰带 = new THREE.Mesh(创建圆角方体几何(2.16 * k, 0.24 * k, 0.21 * k, 0.015 * k), 明黄烤漆);
    后墙黄腰带.position.set(-0.20 * k, 0.56 * k, -0.78 * k);
    this.屋身枢.add(后墙黄腰带);

    for (const [px, pz] of [
      [-1.20, 0.64],
      [0.80, 0.64],
      [-1.20, -0.78],
      [0.80, -0.78],
    ]) {
      const 法兰盘 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.04 * k, 0.20 * k, 0.01 * k), 拉丝钢材);
      法兰盘.position.set(px * k, 0.18 * k, pz * k);
      this.屋身枢.add(法兰盘);
      const 立柱 = new THREE.Mesh(创建圆角方体几何(0.14 * k, 1.66 * k, 0.14 * k, 0.02 * k), 炭黑钢架);
      立柱.position.set(px * k, 0.99 * k, pz * k);
      立柱.castShadow = true;
      this.屋身枢.add(立柱);
    }

    // 右侧隔墙（加铝板饰条增强层次）
    const 右侧墙 = new THREE.Mesh(创建圆角方体几何(0.14 * k, 1.56 * k, 1.44 * k, 0.02 * k), 铝板白墙材);
    右侧墙.position.set(0.80 * k, 0.94 * k, -0.07 * k);
    右侧墙.castShadow = true;
    右侧墙.receiveShadow = true;
    this.屋身枢.add(右侧墙);

    const 右侧腰线 = new THREE.Mesh(创建圆角方体几何(0.165 * k, 0.14 * k, 1.42 * k, 0.01 * k), 明黄烤漆);
    右侧腰线.position.set(0.80 * k, 0.56 * k, -0.07 * k);
    this.屋身枢.add(右侧腰线);

    // 左侧智能取餐柜体
    const 取餐柜壳 = new THREE.Mesh(创建圆角方体几何(0.56 * k, 1.52 * k, 1.38 * k, 0.03 * k), 拉丝钢材);
    取餐柜壳.position.set(-1.12 * k, 0.92 * k, -0.08 * k);
    取餐柜壳.castShadow = true;
    this.屋身枢.add(取餐柜壳);

    const 柜门纹 = 获取取餐柜纹理();
    const 柜门材 = 柜门纹
      ? new THREE.MeshPhysicalMaterial({
          map: 柜门纹,
          roughness: 0.28,
          metalness: 0.15,
          clearcoat: 0.45,
          emissive: 0xffffff,
          emissiveMap: 柜门纹,
          emissiveIntensity: 0.12,
        })
      : 光滑着色(0xe2e8f0);
    const 取餐柜前面板 = new THREE.Mesh(创建圆角方体几何(0.50 * k, 1.34 * k, 0.05 * k, 0.015 * k), 柜门材);
    取餐柜前面板.position.set(-1.12 * k, 0.92 * k, 0.62 * k);
    this.屋身枢.add(取餐柜前面板);

    const 取餐柜顶灯带 = new THREE.Mesh(创建圆角方体几何(0.52 * k, 0.08 * k, 0.10 * k, 0.015 * k), 暖光材);
    取餐柜顶灯带.position.set(-1.12 * k, 1.62 * k, 0.62 * k);
    this.屋身枢.add(取餐柜顶灯带);

    // 3. 取餐前柜台 + 不锈钢边压条 + 调度叫号屏 + 餐袋 & 热饮杯
    const 前柜台底座 = new THREE.Mesh(创建圆角方体几何(1.66 * k, 0.68 * k, 0.42 * k, 0.025 * k), 炭黑钢架);
    前柜台底座.position.set(-0.08 * k, 0.50 * k, 0.58 * k);
    前柜台底座.castShadow = true;
    this.屋身枢.add(前柜台底座);

    const 前柜台黄饰板 = new THREE.Mesh(创建圆角方体几何(1.48 * k, 0.42 * k, 0.05 * k, 0.015 * k), 明黄烤漆);
    前柜台黄饰板.position.set(-0.08 * k, 0.50 * k, 0.80 * k);
    this.屋身枢.add(前柜台黄饰板);

    const 台面 = new THREE.Mesh(创建圆角方体几何(1.78 * k, 0.08 * k, 0.56 * k, 0.02 * k), 原木台材);
    台面.position.set(-0.08 * k, 0.88 * k, 0.60 * k);
    台面.receiveShadow = true;
    this.屋身枢.add(台面);

    const 台沿不锈钢条 = new THREE.Mesh(创建圆角方体几何(1.80 * k, 0.025 * k, 0.04 * k, 0.008 * k), 拉丝钢材);
    台沿不锈钢条.position.set(-0.08 * k, 0.89 * k, 0.875 * k);
    this.屋身枢.add(台沿不锈钢条);

    // 内部灯箱背板 & 高清调度屏
    const 内发光墙 = new THREE.Mesh(创建圆角方体几何(1.32 * k, 0.48 * k, 0.06 * k, 0.015 * k), 暖光材);
    内发光墙.position.set(-0.08 * k, 1.32 * k, -0.66 * k);
    this.屋身枢.add(内发光墙);

    const 屏纹 = 获取调度屏纹理();
    const 调度屏框 = new THREE.Mesh(创建圆角方体几何(0.86 * k, 0.42 * k, 0.07 * k, 0.015 * k), 炭黑钢架);
    调度屏框.position.set(-0.08 * k, 1.32 * k, -0.60 * k);
    this.屋身枢.add(调度屏框);
    const 调度屏面 = new THREE.Mesh(
      创建圆角方体几何(0.78 * k, 0.35 * k, 0.03 * k, 0.008 * k),
      屏纹
        ? new THREE.MeshPhysicalMaterial({
            map: 屏纹,
            emissive: 0xffffff,
            emissiveMap: 屏纹,
            emissiveIntensity: 0.48,
            roughness: 0.12,
            clearcoat: 0.9,
          })
        : 天蓝烤漆
    );
    调度屏面.position.set(-0.08 * k, 1.32 * k, -0.56 * k);
    this.屋身枢.add(调度屏面);

    // 柜台上 3 组待取外卖餐袋（折边质感 + 提手 + 单据）+ 旁侧热奶茶杯
    const 袋色 = [0xfacc15, 0x38bdf8, 0xf97316];
    for (let i = 0; i < 3; i++) {
      const 袋枢 = new THREE.Group();
      袋枢.position.set((-0.48 + i * 0.36) * k, 0.92 * k, 0.64 * k);
      const 袋身 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.24 * k, 0.16 * k, 0.02 * k), 织袋材(袋色[i]));
      袋身.position.y = 0.12 * k;
      袋身.castShadow = true;
      袋枢.add(袋身);
      const 袋封口条 = new THREE.Mesh(创建圆角方体几何(0.21 * k, 0.035 * k, 0.05 * k, 0.01 * k), 织袋材(袋色[i]));
      袋封口条.position.y = 0.24 * k;
      袋枢.add(袋封口条);
      const 提手 = new THREE.Mesh(new THREE.TorusGeometry(0.055 * k, 0.012 * k, 6, 12, Math.PI), 炭黑钢架);
      提手.position.y = 0.25 * k;
      袋枢.add(提手);
      const 小票 = new THREE.Mesh(new THREE.BoxGeometry(0.085 * k, 0.105 * k, 0.015 * k), 白贴纸材);
      小票.position.set(0, 0.14 * k, 0.085 * k);
      袋枢.add(小票);
      this.餐袋组.push(袋枢);
      this.屋身枢.add(袋枢);
    }

    // 柜台右侧小票机 + 发光屏 + 奶茶杯
    const 小票机 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.14 * k, 0.20 * k, 0.02 * k), 炭黑钢架);
    小票机.position.set(0.60 * k, 0.99 * k, 0.56 * k);
    this.屋身枢.add(小票机);
    const 热气冒 = new THREE.Mesh(new THREE.BoxGeometry(0.10 * k, 0.11 * k, 0.012 * k), 白贴纸材);
    热气冒.position.set(0.60 * k, 1.07 * k, 0.62 * k);
    热气冒.rotation.x = -0.35;
    this.屋身枢.add(热气冒);

    const 奶茶杯 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.034 * k, 0.14 * k, 14), 明黄烤漆);
    奶茶杯.position.set(0.42 * k, 0.99 * k, 0.66 * k);
    this.屋身枢.add(奶茶杯);
    const 杯盖 = new THREE.Mesh(new THREE.SphereGeometry(0.046 * k, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 白贴纸材);
    杯盖.position.set(0.42 * k, 1.06 * k, 0.66 * k);
    this.屋身枢.add(杯盖);

    // 4. 现代明黄大檐屋顶 + 前悬遮阳檐 + 拉杆撑条 + 高清灯箱“外卖站”招牌 + 车漆头盔雕像
    this.屋顶枢.position.set(-0.18 * k, 1.82 * k, 0);
    const 顶盖 = new THREE.Mesh(创建圆角方体几何(2.58 * k, 0.18 * k, 1.94 * k, 0.04 * k), 炭黑钢架);
    顶盖.castShadow = true;
    this.屋顶枢.add(顶盖);

    const 顶沿黄带 = new THREE.Mesh(创建圆角方体几何(2.64 * k, 0.12 * k, 2.00 * k, 0.03 * k), 明黄烤漆);
    顶沿黄带.position.y = 0.07 * k;
    this.屋顶枢.add(顶沿黄带);

    // 前挑檐雨棚 + 下方照明灯条 + 不锈钢拉杆
    const 前挑檐 = new THREE.Mesh(创建圆角方体几何(2.38 * k, 0.08 * k, 0.54 * k, 0.02 * k), 明黄烤漆);
    前挑檐.position.set(0, -0.06 * k, 1.06 * k);
    前挑檐.rotation.x = 0.18;
    this.屋顶枢.add(前挑檐);

    const 檐下灯条 = new THREE.Mesh(创建圆角方体几何(1.76 * k, 0.028 * k, 0.10 * k, 0.01 * k), 暖光材);
    檐下灯条.position.set(0.06 * k, -0.10 * k, 0.96 * k);
    this.屋顶枢.add(檐下灯条);

    for (const sx of [-0.96, 0.96]) {
      const 拉杆 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.54 * k, 8), 拉丝钢材);
      拉杆.position.set(sx * k, 0.08 * k, 1.02 * k);
      拉杆.rotation.x = 0.92;
      this.屋顶枢.add(拉杆);
    }

    // 前置醒目“外卖站”双面灯箱招牌
    this.招牌枢.position.set(-0.18 * k, 2.18 * k, 0.98 * k);
    const 牌框 = new THREE.Mesh(创建圆角方体几何(1.66 * k, 0.54 * k, 0.14 * k, 0.03 * k), 炭黑钢架);
    this.招牌枢.add(牌框);
    const 牌面纹 = 获取外卖招牌纹理();
    const 牌面材 = 牌面纹
      ? new THREE.MeshPhysicalMaterial({
          map: 牌面纹,
          emissive: 0xffffff,
          emissiveMap: 牌面纹,
          emissiveIntensity: 0.34,
          roughness: 0.14,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
        })
      : 明黄烤漆;
    const 牌面 = new THREE.Mesh(创建圆角方体几何(1.56 * k, 0.45 * k, 0.04 * k, 0.01 * k), 牌面材);
    牌面.position.z = 0.065 * k;
    this.招牌枢.add(牌面);
    const 牌背面 = new THREE.Mesh(创建圆角方体几何(1.56 * k, 0.45 * k, 0.04 * k, 0.01 * k), 牌面材);
    牌背面.rotation.y = Math.PI;
    牌背面.position.z = -0.065 * k;
    this.招牌枢.add(牌背面);

    // 屋顶巨型骑手头盔造型雕像（清漆外壳 + 光学护目镜片）
    this.头盔枢.position.set(0, 0.54 * k, -0.10 * k);
    const 顶座 = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * k, 0.54 * k, 0.18 * k, 18), 炭黑钢架);
    顶座.position.y = -0.34 * k;
    this.头盔枢.add(顶座);

    const 头盔轮廓 = [
      new THREE.Vector2(0, -0.18 * k),
      new THREE.Vector2(0.39 * k, -0.18 * k),
      new THREE.Vector2(0.45 * k, -0.05 * k),
      new THREE.Vector2(0.46 * k, 0.08 * k),
      new THREE.Vector2(0.39 * k, 0.27 * k),
      new THREE.Vector2(0.24 * k, 0.40 * k),
      new THREE.Vector2(0, 0.46 * k),
    ];
    const 头盔壳 = new THREE.Mesh(new THREE.LatheGeometry(头盔轮廓, 26), 明黄烤漆);
    头盔壳.castShadow = true;
    this.头盔枢.add(头盔壳);

    const 头盔底环 = new THREE.Mesh(new THREE.TorusGeometry(0.39 * k, 0.045 * k, 10, 26), 炭黑钢架);
    头盔底环.rotation.x = Math.PI / 2;
    头盔底环.position.y = -0.18 * k;
    this.头盔枢.add(头盔底环);

    const 内衬暗框 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.425 * k, 0.405 * k, 0.17 * k, 18, 1, false, -Math.PI * 0.33, Math.PI * 0.66),
      炭黑钢架
    );
    内衬暗框.position.set(0, -0.06 * k, 0.02 * k);
    this.头盔枢.add(内衬暗框);

    const 护目镜 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.445 * k, 0.425 * k, 0.185 * k, 20, 1, false, -Math.PI * 0.35, Math.PI * 0.70),
      护目镜材
    );
    护目镜.position.set(0, -0.06 * k, 0.032 * k);
    this.头盔枢.add(护目镜);

    for (const sx of [-1, 1]) {
      const 耳翼 = new THREE.Mesh(
        创建圆角方体几何(0.10 * k, 0.24 * k, 0.14 * k, 0.03 * k),
        sx < 0 ? 暖橙烤漆 : 天蓝烤漆
      );
      耳翼.position.set(sx * 0.42 * k, 0.32 * k, -0.04 * k);
      耳翼.rotation.z = sx * -0.35;
      this.头盔枢.add(耳翼);
    }
    this.屋顶枢.add(this.头盔枢);

    // 右前角旋转出餐警示灯
    this.警示灯枢.position.set(0.86 * k, 2.04 * k, 0.72 * k);
    const 灯座 = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.10 * k, 0.08 * k, 14), 炭黑钢架);
    this.警示灯枢.add(灯座);
    const 灯罩 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065 * k, 0.075 * k, 0.15 * k, 14),
      new THREE.MeshPhysicalMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: 1.35,
        roughness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      })
    );
    灯罩.position.y = 0.11 * k;
    this.警示灯枢.add(灯罩);
    const 转片 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * k, 0.05 * k, 0.03 * k), 拉丝钢材);
    转片.position.y = 0.11 * k;
    this.警示灯枢.add(转片);

    // 5. 路边停靠的外卖小电驴（右翼地面 x=+1.16, z=+0.34，含前叉减震与尾箱反光带）
    this.小电驴枢.position.set(1.16 * k, 0.16 * k, 0.34 * k);
    this.小电驴枢.rotation.y = -0.32;

    for (const wz of [-0.30, 0.30]) {
      const 轮胎 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.048 * k, 10, 20), 胶轮材);
      轮胎.rotation.y = Math.PI / 2;
      轮胎.position.set(0, 0.18 * k, wz * k);
      轮胎.castShadow = true;
      this.小电驴枢.add(轮胎);
      const 轮毂 = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * k, 0.095 * k, 0.065 * k, 14), 拉丝钢材);
      轮毂.rotation.z = Math.PI / 2;
      轮毂.position.set(0, 0.18 * k, wz * k);
      this.小电驴枢.add(轮毂);
    }

    const 车架踏板 = new THREE.Mesh(创建圆角方体几何(0.24 * k, 0.09 * k, 0.66 * k, 0.025 * k), 铝板白墙材);
    车架踏板.position.set(0, 0.24 * k, 0);
    this.小电驴枢.add(车架踏板);

    const 车头柱 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 0.42 * k, 0.15 * k, 0.03 * k), 天蓝烤漆);
    车头柱.position.set(0, 0.44 * k, 0.25 * k);
    车头柱.rotation.x = -0.22;
    this.小电驴枢.add(车头柱);

    const 车把 = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.40 * k, 10), 拉丝钢材);
    车把.rotation.z = Math.PI / 2;
    车把.position.set(0, 0.62 * k, 0.22 * k);
    this.小电驴枢.add(车把);

    const 车大灯 = new THREE.Mesh(new THREE.SphereGeometry(0.065 * k, 12, 10), 暖光材);
    车大灯.position.set(0, 0.48 * k, 0.33 * k);
    this.小电驴枢.add(车大灯);

    const 车座 = new THREE.Mesh(创建圆角方体几何(0.20 * k, 0.08 * k, 0.26 * k, 0.025 * k), 胶轮材);
    车座.position.set(0, 0.36 * k, -0.02 * k);
    this.小电驴枢.add(车座);

    const 尾箱 = new THREE.Mesh(创建圆角方体几何(0.32 * k, 0.30 * k, 0.32 * k, 0.03 * k), 明黄烤漆);
    尾箱.position.set(0, 0.50 * k, -0.32 * k);
    尾箱.castShadow = true;
    this.小电驴枢.add(尾箱);
    const 尾箱反光带 = new THREE.Mesh(
      创建圆角方体几何(0.335 * k, 0.045 * k, 0.335 * k, 0.01 * k),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.3, roughness: 0.2 })
    );
    尾箱反光带.position.set(0, 0.47 * k, -0.32 * k);
    this.小电驴枢.add(尾箱反光带);
    const 尾箱盖 = new THREE.Mesh(创建圆角方体几何(0.34 * k, 0.06 * k, 0.34 * k, 0.02 * k), 暖橙烤漆);
    尾箱盖.position.set(0, 0.64 * k, -0.32 * k);
    this.小电驴枢.add(尾箱盖);

    // 6. 左侧堆叠保温箱 + 热餐蒸汽球 (非导出特效)
    const 箱A = new THREE.Mesh(创建圆角方体几何(0.34 * k, 0.28 * k, 0.32 * k, 0.03 * k), 天蓝烤漆);
    箱A.position.set(-1.12 * k, 0.30 * k, 0.84 * k);
    箱A.rotation.y = 0.16;
    箱A.castShadow = true;
    this.屋身枢.add(箱A);

    const 烟材 = new THREE.MeshStandardMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.65, roughness: 0.9 });
    this.蒸汽A = new THREE.Mesh(new THREE.SphereGeometry(0.11 * k, 10, 8), 烟材);
    this.蒸汽A.position.set(-0.18 * k, 1.38 * k, 0.64 * k);
    this.蒸汽B = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 10, 8), 烟材);
    this.蒸汽B.position.set(0.18 * k, 1.48 * k, 0.62 * k);
    this.标记非导出特效(this.蒸汽A);
    this.标记非导出特效(this.蒸汽B);
    this.屋身枢.add(this.蒸汽A, this.蒸汽B);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.45 * k, -1.35 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) this.步相 += dt * 7.8 * 活;
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.85) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻相 = 是攻 ? (t % 0.72) / 0.72 : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    let 身Y = (是走 ? Math.abs(步) * 0.14 : 0) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? Math.sin(this.步相) * 0.05 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.14 + (是走 ? Math.cos(this.步相) * 0.06 : 0);
    let 缩X = 1;
    let 缩Y = 1 + (是走 ? Math.sin(this.步相 * 2) * 0.04 : Math.sin(t * 2.4) * 0.012);
    let 缩Z = 1;

    const 烟相A = (t * 0.65) % 1;
    const 烟相B = (t * 0.65 + 0.5) % 1;
    this.蒸汽A.position.set((-0.18 + Math.sin(t * 2.2) * 0.05) * k, (1.16 + 烟相A * 0.36) * k, 0.64 * k);
    this.蒸汽A.scale.setScalar(0.45 + 烟相A * 0.55);
    this.蒸汽B.position.set((0.18 + Math.cos(t * 2.0) * 0.05) * k, (1.16 + 烟相B * 0.36) * k, 0.62 * k);
    this.蒸汽B.scale.setScalar(0.45 + 烟相B * 0.55);

    for (let i = 0; i < this.餐袋组.length; i++) {
      this.餐袋组[i].position.y = (0.92 + Math.max(0, Math.sin(t * 3.0 + i * 1.4)) * 0.022) * k;
    }
    this.警示灯枢.rotation.y = t * (是攻 || 是特攻 ? 14.0 : 4.2);
    this.头盔枢.position.y = (0.54 + Math.sin(t * 2.2) * 0.03) * k;
    this.头盔枢.rotation.y = Math.sin(t * 1.3) * 0.22;
    this.招牌枢.rotation.z = Math.sin(t * 2.2) * 0.03 + 惯.离心甩 * 0.10;

    this.小电驴枢.position.set(1.16 * k, (0.16 + Math.abs(Math.sin(t * 8.0)) * 0.012) * k, 0.34 * k);
    this.小电驴枢.rotation.set(是走 ? -0.14 : 0, -0.32, Math.sin(t * 6.0) * 0.02);
    this.屋顶枢.position.y = 1.82 * k;
    this.屋顶枢.rotation.set(0, 0, 0);

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (是舞) {
      const 弹 = Math.abs(Math.sin(t * 5.8));
      身Y += 弹 * 0.20 * k;
      身旋Z += Math.sin(t * 5.8) * 0.09;
      缩Y = 0.93 + 弹 * 0.14;
      缩X = 1.04 - 弹 * 0.05;
      缩Z = 缩X;
      this.头盔枢.rotation.y = t * 4.5;
      this.小电驴枢.rotation.x = -0.26 * 弹;
    } else if (是亡) {
      身旋X = 0.08 * 亡态.蓄 - 0.72 * 亡态.终倒;
      身旋Z = 0.24 * 亡态.终倒;
      身Y = -0.18 * 亡态.终倒 * k;
      缩Y = 1 - 0.35 * 亡态.终倒;
      this.屋顶枢.rotation.z = -0.20 * 亡态.终倒;
      this.小电驴枢.rotation.z = 0.85 * 亡态.终倒;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.75 ? Math.sin(((复相 - 0.45) / 0.30) * Math.PI) : 0;
      身Y = 2.2 * 落 * k;
      缩Y = 1 - 0.22 * 压;
      缩X = 1 + 0.16 * 压;
      缩Z = 1 + 0.16 * 压;
    } else if (是特攻) {
      const 跃 = Math.sin(特相 * Math.PI);
      身Y += 0.38 * 跃 * k;
      this.屋顶枢.position.y = (1.82 + 0.18 * 跃) * k;
      this.头盔枢.rotation.y = t * 8.5;
      this.小电驴枢.position.z = (0.34 + 0.42 * 跃) * k;
      this.小电驴枢.rotation.x = -0.34 * 跃;
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      身Z += 0.24 * 击 * k;
      身旋X = 0.16 * 击;
      this.小电驴枢.position.z = (0.34 + 0.36 * 击) * k;
      this.小电驴枢.rotation.x = -0.24 * 击;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 7.5) * 0.16;
      this.头盔枢.rotation.z = Math.cos(t * 7.5) * 0.25;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.20 * 重创.包络;
      缩X *= 1 + 0.12 * 重创.扁压;
      缩Y *= 1 - 0.16 * 重创.扁压;
      缩Z *= 1 + 0.12 * 重创.扁压;
    }

    this.根枢.position.set(0, 身Y, 身Z);
    this.根枢.rotation.set(身旋X, 0, 身旋Z);
    this.根枢.scale.set(缩X, 缩Y, 缩Z);
  }
}

// ============================================================
// 2. 街区生活建筑：便利店
// ============================================================
export class 便利店模型 extends 基类模型 {
  private 根枢 = new THREE.Group();
  private 店体枢 = new THREE.Group();
  private 左门枢 = new THREE.Group();
  private 右门枢 = new THREE.Group();
  private 角牌枢 = new THREE.Group();
  private 扇叶枢 = new THREE.Group();
  private 屋顶饮品枢 = new THREE.Group();
  private 排气球A = new THREE.Mesh();
  private 排气球B = new THREE.Mesh();
  private 尾气点 = new THREE.Object3D();
  private 惯性 = new 角色惯性器();
  private 步相 = 0;

  constructor() {
    super('npc_convenience_store', '便利店', '');
    this.参数 = { 体格大小: 1.0, 活力倍率: 1.0 };
    this.构建();
  }

  获取参数定义(): 参数定义[] {
    return [
      { 键: '体格大小', 名称: '体格大小', 类型: '数字', 最小值: 0.65, 最大值: 1.45, 步长: 0.05, 默认值: 1.0 },
      { 键: '活力倍率', 名称: '动作幅', 类型: '数字', 最小值: 0.6, 最大值: 1.5, 步长: 0.1, 默认值: 1.0 },
    ];
  }

  获取模型顶高(): number {
    return 3.60 * (Number(this.参数.体格大小) || 1.0);
  }

  构建() {
    this.模型组.clear();
    const k = Number(this.参数.体格大小) || 1.0;

    this.根枢 = new THREE.Group();
    this.店体枢 = new THREE.Group();
    this.左门枢 = new THREE.Group();
    this.右门枢 = new THREE.Group();
    this.角牌枢 = new THREE.Group();
    this.扇叶枢 = new THREE.Group();
    this.屋顶饮品枢 = new THREE.Group();

    this.模型组.add(this.根枢);
    this.根枢.add(this.店体枢);
    this.店体枢.add(this.左门枢, this.右门枢, this.角牌枢, this.屋顶饮品枢);

    const 地砖 = 获取地砖材质纹();
    const 地面材 = 地砖.色
      ? new THREE.MeshStandardMaterial({
          map: 地砖.色,
          bumpMap: 地砖.凸,
          bumpScale: 0.018 * k,
          roughness: 0.88,
          metalness: 0.04,
        })
      : 粗糙着色(0x94a3b8);

    const 外瓷 = 获取外墙瓷砖材质纹();
    const 瓷砖白材 = 外瓷.色
      ? new THREE.MeshPhysicalMaterial({
          map: 外瓷.色,
          bumpMap: 外瓷.凸,
          bumpScale: 0.014 * k,
          roughness: 0.24,
          metalness: 0.05,
          clearcoat: 0.65,
          clearcoatRoughness: 0.14,
        })
      : 光滑着色(0xf8fafc);

    const 拉丝粗 = 获取拉丝金属粗糙纹();
    const 深灰钢 = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.36,
      roughnessMap: 拉丝粗,
    });
    const 银铝材 = new THREE.MeshPhysicalMaterial({
      color: 0xdbe3ec,
      metalness: 0.88,
      roughness: 0.26,
      roughnessMap: 拉丝粗,
      clearcoat: 0.2,
    });
    const 翡翠绿 = new THREE.MeshPhysicalMaterial({
      color: 0x16a34a,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    const 亮橙材 = new THREE.MeshPhysicalMaterial({
      color: 0xf97316,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    const 天蓝材 = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    const 门垫绿材 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.94, metalness: 0.0 });
    const 草绿材 = 粗糙着色(0x22c55e);
    const 陶土材 = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9, metalness: 0.02 });
    const 暖灯顶材 = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    });
    const 关东煮汤材 = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    });
    const 玻璃材 = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.04,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // 1. 便利店人行道地台 + 路缘护边 + 铝合金防滑门阶 (y = 0)
    const 地台 = new THREE.Mesh(创建圆角方体几何(2.96 * k, 0.16 * k, 2.34 * k, 0.03 * k), 地面材);
    地台.position.set(0, 0.08 * k, 0);
    地台.receiveShadow = true;
    地台.castShadow = true;
    this.店体枢.add(地台);

    const 路缘护边 = new THREE.Mesh(创建圆角方体几何(3.00 * k, 0.05 * k, 0.10 * k, 0.01 * k), 深灰钢);
    路缘护边.position.set(0, 0.025 * k, 1.15 * k);
    this.店体枢.add(路缘护边);

    const 门阶 = new THREE.Mesh(创建圆角方体几何(1.14 * k, 0.08 * k, 0.34 * k, 0.015 * k), 银铝材);
    门阶.position.set(0, 0.16 * k, 1.02 * k);
    this.店体枢.add(门阶);

    const 门垫 = new THREE.Mesh(创建圆角方体几何(0.84 * k, 0.025 * k, 0.24 * k, 0.01 * k), 门垫绿材);
    门垫.position.set(0, 0.205 * k, 0.94 * k);
    this.店体枢.add(门垫);

    // 2. 主建筑瓷砖三面围墙 + 室内货架/冷饮冰柜 + 暖色顶灯面板
    const 后墙 = new THREE.Mesh(创建圆角方体几何(2.14 * k, 1.70 * k, 0.16 * k, 0.025 * k), 瓷砖白材);
    后墙.position.set(0, 1.01 * k, -0.78 * k);
    后墙.castShadow = true;
    后墙.receiveShadow = true;
    this.店体枢.add(后墙);

    for (const sx of [-1, 1]) {
      const 侧墙 = new THREE.Mesh(创建圆角方体几何(0.16 * k, 1.70 * k, 1.66 * k, 0.025 * k), 瓷砖白材);
      侧墙.position.set(sx * 0.99 * k, 1.01 * k, -0.02 * k);
      侧墙.castShadow = true;
      侧墙.receiveShadow = true;
      this.店体枢.add(侧墙);

      const 角柱 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 1.74 * k, 0.18 * k, 0.02 * k), 深灰钢);
      角柱.position.set(sx * 0.99 * k, 1.03 * k, 0.76 * k);
      this.店体枢.add(角柱);
    }

    const 店内地板 = new THREE.Mesh(创建圆角方体几何(1.88 * k, 0.04 * k, 1.48 * k, 0.01 * k), 光滑着色(0xf1f5f9));
    店内地板.position.set(0, 0.18 * k, 0.02 * k);
    this.店体枢.add(店内地板);

    const 室内暖顶 = new THREE.Mesh(创建圆角方体几何(1.78 * k, 0.06 * k, 1.38 * k, 0.01 * k), 暖灯顶材);
    室内暖顶.position.set(0, 1.78 * k, -0.02 * k);
    this.店体枢.add(室内暖顶);

    // 室内左侧商品陈列货架 + 右侧冷藏冰柜
    const 货架纹 = 获取货架陈列纹理();
    const 货架材 = 货架纹
      ? new THREE.MeshStandardMaterial({
          map: 货架纹,
          emissive: 0xffffff,
          emissiveMap: 货架纹,
          emissiveIntensity: 0.34,
          roughness: 0.38,
        })
      : 亮橙材;
    const 后排货架体 = new THREE.Mesh(创建圆角方体几何(1.06 * k, 1.22 * k, 0.24 * k, 0.015 * k), 深灰钢);
    后排货架体.position.set(-0.34 * k, 0.81 * k, -0.56 * k);
    this.店体枢.add(后排货架体);
    const 后排货架面 = new THREE.Mesh(创建圆角方体几何(0.98 * k, 1.14 * k, 0.04 * k, 0.008 * k), 货架材);
    后排货架面.position.set(-0.34 * k, 0.81 * k, -0.43 * k);
    this.店体枢.add(后排货架面);

    const 冰柜纹 = 获取冰柜陈列纹理();
    const 冰柜材 = 冰柜纹
      ? new THREE.MeshPhysicalMaterial({
          map: 冰柜纹,
          emissive: 0xe0f2fe,
          emissiveMap: 冰柜纹,
          emissiveIntensity: 0.42,
          roughness: 0.14,
          clearcoat: 0.85,
        })
      : 天蓝材;
    const 冰柜框 = new THREE.Mesh(创建圆角方体几何(0.62 * k, 1.26 * k, 0.28 * k, 0.02 * k), 银铝材);
    冰柜框.position.set(0.56 * k, 0.83 * k, -0.54 * k);
    this.店体枢.add(冰柜框);
    const 冰柜面 = new THREE.Mesh(创建圆角方体几何(0.54 * k, 1.16 * k, 0.04 * k, 0.008 * k), 冰柜材);
    冰柜面.position.set(0.56 * k, 0.83 * k, -0.39 * k);
    this.店体枢.add(冰柜面);

    // 室内前侧结账台 + 暖光关东煮锅 + 收银屏
    const 结账台 = new THREE.Mesh(创建圆角方体几何(0.68 * k, 0.56 * k, 0.36 * k, 0.02 * k), 瓷砖白材);
    结账台.position.set(-0.56 * k, 0.48 * k, 0.14 * k);
    this.店体枢.add(结账台);
    const 结账台面 = new THREE.Mesh(创建圆角方体几何(0.72 * k, 0.045 * k, 0.40 * k, 0.012 * k), 银铝材);
    结账台面.position.set(-0.56 * k, 0.77 * k, 0.14 * k);
    this.店体枢.add(结账台面);
    const 关东煮锅 = new THREE.Mesh(创建圆角方体几何(0.28 * k, 0.11 * k, 0.22 * k, 0.015 * k), 银铝材);
    关东煮锅.position.set(-0.68 * k, 0.84 * k, 0.14 * k);
    this.店体枢.add(关东煮锅);
    const 关东煮汤 = new THREE.Mesh(创建圆角方体几何(0.22 * k, 0.03 * k, 0.16 * k, 0.008 * k), 关东煮汤材);
    关东煮汤.position.set(-0.68 * k, 0.895 * k, 0.14 * k);
    this.店体枢.add(关东煮汤);
    const 收银屏 = new THREE.Mesh(创建圆角方体几何(0.18 * k, 0.15 * k, 0.03 * k, 0.008 * k), 深灰钢);
    收银屏.position.set(-0.38 * k, 0.88 * k, 0.14 * k);
    收银屏.rotation.y = 0.22;
    this.店体枢.add(收银屏);

    // 3. 落地高反光玻璃橱窗 + 导轨盒 + 自动感应双开推拉门
    for (const sx of [-1, 1]) {
      const 下墙裙 = new THREE.Mesh(创建圆角方体几何(0.56 * k, 0.34 * k, 0.12 * k, 0.015 * k), 深灰钢);
      下墙裙.position.set(sx * 0.68 * k, 0.33 * k, 0.76 * k);
      this.店体枢.add(下墙裙);

      const 窗台压条 = new THREE.Mesh(创建圆角方体几何(0.58 * k, 0.04 * k, 0.14 * k, 0.008 * k), 银铝材);
      窗台压条.position.set(sx * 0.68 * k, 0.50 * k, 0.76 * k);
      this.店体枢.add(窗台压条);

      const 橱窗玻璃 = new THREE.Mesh(new THREE.BoxGeometry(0.52 * k, 1.14 * k, 0.04 * k), 玻璃材);
      橱窗玻璃.position.set(sx * 0.68 * k, 1.07 * k, 0.76 * k);
      橱窗玻璃.renderOrder = 2;
      this.店体枢.add(橱窗玻璃);

      const 橱窗贴条 = new THREE.Mesh(new THREE.BoxGeometry(0.52 * k, 0.045 * k, 0.045 * k), 翡翠绿);
      橱窗贴条.position.set(sx * 0.68 * k, 0.88 * k, 0.76 * k);
      this.店体枢.add(橱窗贴条);

      const 窗横框 = new THREE.Mesh(创建圆角方体几何(0.56 * k, 0.06 * k, 0.10 * k, 0.01 * k), 银铝材);
      窗横框.position.set(sx * 0.68 * k, 1.66 * k, 0.76 * k);
      this.店体枢.add(窗横框);
    }

    const 门头梁 = new THREE.Mesh(创建圆角方体几何(0.86 * k, 0.14 * k, 0.12 * k, 0.015 * k), 银铝材);
    门头梁.position.set(0, 1.64 * k, 0.76 * k);
    this.店体枢.add(门头梁);

    const 感应器 = new THREE.Mesh(创建圆角方体几何(0.22 * k, 0.05 * k, 0.06 * k, 0.01 * k), 深灰钢);
    感应器.position.set(0, 1.73 * k, 0.82 * k);
    this.店体枢.add(感应器);

    for (const sx of [-1, 1]) {
      const 门枢 = sx < 0 ? this.左门枢 : this.右门枢;
      门枢.position.set(sx * 0.19 * k, 0.89 * k, 0.75 * k);
      const 门顶条 = new THREE.Mesh(new THREE.BoxGeometry(0.37 * k, 0.07 * k, 0.045 * k), 银铝材);
      门顶条.position.y = 0.66 * k;
      const 门底条 = new THREE.Mesh(new THREE.BoxGeometry(0.37 * k, 0.08 * k, 0.045 * k), 银铝材);
      门底条.position.y = -0.66 * k;
      const 门侧条 = new THREE.Mesh(new THREE.BoxGeometry(0.05 * k, 1.36 * k, 0.045 * k), 银铝材);
      门侧条.position.x = sx * 0.16 * k;
      const 门玻璃 = new THREE.Mesh(new THREE.BoxGeometry(0.32 * k, 1.24 * k, 0.025 * k), 玻璃材);
      门玻璃.renderOrder = 2;
      const 门把手 = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.24 * k, 10), 深灰钢);
      门把手.position.set(-sx * 0.11 * k, 0, 0.03 * k);
      const 绿贴条 = new THREE.Mesh(new THREE.BoxGeometry(0.31 * k, 0.05 * k, 0.03 * k), 翡翠绿);
      绿贴条.position.set(0, -0.04 * k, 0);
      门枢.add(门顶条, 门底条, 门侧条, 门玻璃, 门把手, 绿贴条);
    }

    // 4. 经典三色亚克力门楣 + 铝扣条 + “便利店”发光灯箱 + 左侧“24H”悬挑角牌
    const 屋顶板 = new THREE.Mesh(创建圆角方体几何(2.36 * k, 0.16 * k, 1.94 * k, 0.03 * k), 瓷砖白材);
    屋顶板.position.set(0, 1.90 * k, 0.02 * k);
    屋顶板.castShadow = true;
    this.店体枢.add(屋顶板);

    const 绿带 = new THREE.Mesh(创建圆角方体几何(2.44 * k, 0.10 * k, 2.02 * k, 0.02 * k), 翡翠绿);
    绿带.position.set(0, 2.04 * k, 0.02 * k);
    const 橙带 = new THREE.Mesh(创建圆角方体几何(2.44 * k, 0.09 * k, 2.02 * k, 0.02 * k), 亮橙材);
    橙带.position.set(0, 1.94 * k, 0.02 * k);
    const 蓝带 = new THREE.Mesh(创建圆角方体几何(2.44 * k, 0.08 * k, 2.02 * k, 0.02 * k), 天蓝材);
    蓝带.position.set(0, 1.85 * k, 0.02 * k);
    const 铝分缝线 = new THREE.Mesh(创建圆角方体几何(2.455 * k, 0.018 * k, 2.035 * k, 0.005 * k), 银铝材);
    铝分缝线.position.set(0, 1.99 * k, 0.02 * k);
    this.店体枢.add(绿带, 橙带, 蓝带, 铝分缝线);

    const 牌纹 = 获取便利店招牌纹理();
    const 牌材 = 牌纹
      ? new THREE.MeshPhysicalMaterial({
          map: 牌纹,
          emissive: 0xffffff,
          emissiveMap: 牌纹,
          emissiveIntensity: 0.32,
          roughness: 0.12,
          clearcoat: 0.92,
          clearcoatRoughness: 0.06,
        })
      : 瓷砖白材;
    const 主招牌盒 = new THREE.Mesh(创建圆角方体几何(1.66 * k, 0.52 * k, 0.16 * k, 0.025 * k), 深灰钢);
    主招牌盒.position.set(0, 2.24 * k, 0.96 * k);
    this.店体枢.add(主招牌盒);
    const 主招牌面 = new THREE.Mesh(创建圆角方体几何(1.58 * k, 0.44 * k, 0.04 * k, 0.01 * k), 牌材);
    主招牌面.position.set(0, 2.24 * k, 1.03 * k);
    this.店体枢.add(主招牌面);

    const 吊架 = new THREE.Mesh(创建圆角方体几何(0.36 * k, 0.06 * k, 0.06 * k, 0.01 * k), 深灰钢);
    吊架.position.set(-1.26 * k, 1.98 * k, 0.72 * k);
    this.店体枢.add(吊架);

    this.角牌枢.position.set(-1.36 * k, 1.96 * k, 0.72 * k);
    const 角纹 = 获取24H灯牌纹理();
    const 角材 = 角纹
      ? new THREE.MeshPhysicalMaterial({
          map: 角纹,
          emissive: 0xffffff,
          emissiveMap: 角纹,
          emissiveIntensity: 0.36,
          roughness: 0.12,
          clearcoat: 0.92,
        })
      : 亮橙材;
    const 角牌框 = new THREE.Mesh(创建圆角方体几何(0.45 * k, 0.45 * k, 0.08 * k, 0.025 * k), 深灰钢);
    角牌框.position.y = -0.26 * k;
    角牌框.rotation.y = Math.PI / 2;
    const 角牌体 = new THREE.Mesh(创建圆角方体几何(0.41 * k, 0.41 * k, 0.095 * k, 0.02 * k), 角材);
    角牌体.position.y = -0.26 * k;
    角牌体.rotation.y = Math.PI / 2;
    this.角牌枢.add(角牌框, 角牌体);

    // 5. 左翼室外自动饮料售货机 + 右翼分类垃圾桶与花坛绿植
    const 饮料机体 = new THREE.Mesh(创建圆角方体几何(0.46 * k, 1.12 * k, 0.42 * k, 0.025 * k), 天蓝材);
    饮料机体.position.set(-1.24 * k, 0.72 * k, 0.14 * k);
    饮料机体.rotation.y = -0.06;
    饮料机体.castShadow = true;
    this.店体枢.add(饮料机体);

    const 饮料纹 = 获取饮料机面纹理();
    const 饮料窗 = new THREE.Mesh(
      创建圆角方体几何(0.05 * k, 0.94 * k, 0.35 * k, 0.01 * k),
      饮料纹
        ? new THREE.MeshPhysicalMaterial({
            map: 饮料纹,
            emissive: 0xffffff,
            emissiveMap: 饮料纹,
            emissiveIntensity: 0.38,
            roughness: 0.12,
            clearcoat: 0.95,
          })
        : 瓷砖白材
    );
    饮料窗.position.set(-1.46 * k, 0.74 * k, 0.14 * k);
    this.店体枢.add(饮料窗);

    const 花盆 = new THREE.Mesh(创建圆角方体几何(0.36 * k, 0.26 * k, 0.54 * k, 0.02 * k), 陶土材);
    花盆.position.set(1.24 * k, 0.29 * k, 0.50 * k);
    花盆.castShadow = true;
    this.店体枢.add(花盆);
    const 花盆边 = new THREE.Mesh(创建圆角方体几何(0.39 * k, 0.05 * k, 0.57 * k, 0.015 * k), 陶土材);
    花盆边.position.set(1.24 * k, 0.41 * k, 0.50 * k);
    this.店体枢.add(花盆边);
    for (let i = 0; i < 3; i++) {
      const 灌木 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 * k, 1), 草绿材);
      灌木.position.set(1.24 * k, 0.47 * k, (0.34 + i * 0.16) * k);
      灌木.castShadow = true;
      this.店体枢.add(灌木);
    }

    for (let b = 0; b < 2; b++) {
      const 桶体 = new THREE.Mesh(
        创建圆角方体几何(0.24 * k, 0.44 * k, 0.24 * k, 0.02 * k),
        b === 0 ? 翡翠绿 : 天蓝材
      );
      桶体.position.set(1.24 * k, 0.38 * k, (-0.16 - b * 0.28) * k);
      桶体.castShadow = true;
      this.店体枢.add(桶体);
      const 桶盖 = new THREE.Mesh(创建圆角方体几何(0.26 * k, 0.06 * k, 0.26 * k, 0.015 * k), 银铝材);
      桶盖.position.set(1.24 * k, 0.62 * k, (-0.16 - b * 0.28) * k);
      this.店体枢.add(桶盖);
    }

    // 6. 屋顶空调外机(含冷媒管与拉丝外壳) + 巨型招牌冷饮杯雕塑 + 排风白气(非导出特效)
    const 空调箱 = new THREE.Mesh(创建圆角方体几何(0.54 * k, 0.42 * k, 0.34 * k, 0.02 * k), 银铝材);
    空调箱.position.set(-0.68 * k, 2.30 * k, -0.44 * k);
    空调箱.castShadow = true;
    this.店体枢.add(空调箱);

    const 冷媒管 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(-0.42 * k, 2.22 * k, -0.44 * k),
          new THREE.Vector3(-0.28 * k, 2.18 * k, -0.44 * k),
          new THREE.Vector3(-0.26 * k, 1.98 * k, -0.44 * k),
        ],
        0.024 * k,
        0.024 * k,
        8,
        8
      ),
      深灰钢
    );
    this.店体枢.add(冷媒管);

    const 风口环 = new THREE.Mesh(new THREE.TorusGeometry(0.14 * k, 0.022 * k, 8, 20), 深灰钢);
    风口环.position.set(-0.68 * k, 2.30 * k, -0.26 * k);
    this.店体枢.add(风口环);

    this.扇叶枢.position.set(-0.68 * k, 2.30 * k, -0.26 * k);
    for (let i = 0; i < 3; i++) {
      const 叶 = new THREE.Mesh(new THREE.BoxGeometry(0.05 * k, 0.22 * k, 0.015 * k), 深灰钢);
      叶.rotation.z = (i * Math.PI) / 3;
      this.扇叶枢.add(叶);
    }
    this.店体枢.add(this.扇叶枢);

    // 屋顶招牌冷饮杯造型（闭合旋转体：釉面杯体 + 高光腰封 + 冰感穹盖 + 吸管）
    this.屋顶饮品枢.position.set(0.46 * k, 2.08 * k, -0.10 * k);
    const 杯轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.24 * k, 0),
      new THREE.Vector2(0.32 * k, 0.68 * k),
      new THREE.Vector2(0, 0.68 * k),
    ];
    const 巨杯体 = new THREE.Mesh(
      new THREE.LatheGeometry(杯轮廓, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.16, clearcoat: 0.85, clearcoatRoughness: 0.08 })
    );
    巨杯体.castShadow = true;
    this.屋顶饮品枢.add(巨杯体);

    const 杯腰带 = new THREE.Mesh(new THREE.CylinderGeometry(0.292 * k, 0.275 * k, 0.19 * k, 24), 亮橙材);
    杯腰带.position.y = 0.36 * k;
    this.屋顶饮品枢.add(杯腰带);

    const 冰盖轮廓 = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.33 * k, 0),
      new THREE.Vector2(0.31 * k, 0.11 * k),
      new THREE.Vector2(0.24 * k, 0.22 * k),
      new THREE.Vector2(0.13 * k, 0.29 * k),
      new THREE.Vector2(0, 0.31 * k),
    ];
    const 冰盖 = new THREE.Mesh(new THREE.LatheGeometry(冰盖轮廓, 24), 翡翠绿);
    冰盖.position.y = 0.68 * k;
    this.屋顶饮品枢.add(冰盖);

    const 吸管 = new THREE.Mesh(
      创建弯管几何(
        [
          new THREE.Vector3(0.06 * k, 0.82 * k, 0),
          new THREE.Vector3(0.10 * k, 1.12 * k, 0),
          new THREE.Vector3(0.28 * k, 1.24 * k, 0.06 * k),
        ],
        0.042 * k,
        0.042 * k,
        10,
        8
      ),
      天蓝材
    );
    this.屋顶饮品枢.add(吸管);

    const 排气材 = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.62, roughness: 0.9 });
    this.排气球A = new THREE.Mesh(new THREE.SphereGeometry(0.10 * k, 10, 8), 排气材);
    this.排气球A.position.set(-0.68 * k, 2.30 * k, -0.10 * k);
    this.排气球B = new THREE.Mesh(new THREE.SphereGeometry(0.13 * k, 10, 8), 排气材);
    this.排气球B.position.set(-0.68 * k, 2.36 * k, 0.08 * k);
    this.标记非导出特效(this.蒸汽或排气(this.排气球A));
    this.标记非导出特效(this.蒸汽或排气(this.排气球B));
    this.店体枢.add(this.排气球A, this.排气球B);

    this.尾气点 = new THREE.Object3D();
    this.尾气点.position.set(0, 0.45 * k, -1.35 * k);
    this.根枢.add(this.尾气点);
    this.尾气挂点组 = [this.尾气点];
  }

  private 蒸汽或排气(m: THREE.Object3D) {
    return m;
  }

  更新(时间: number, 增量: number, 速度 = 0, 转向角 = 0, 环境?: 受力补偿环境) {
    const dt = Math.min(0.05, Math.max(0.001, 增量 || 0.016));
    this.动作计时 += dt;
    const t = this.动作计时;
    const k = Number(this.参数.体格大小) || 1.0;
    const 活 = Number(this.参数.活力倍率) || 1.0;
    const 重创 = this.步进重创状态(dt);
    const 惯 = this.惯性.更新(时间, dt, 速度, 转向角, this.当前动作, 环境);

    const 是攻 = this.当前动作 === '普通攻击' || this.当前动作 === '左攻击' || this.当前动作 === '右攻击';
    const 是特攻 = this.当前动作 === '特殊攻击';
    const 是亡 = this.当前动作 === '死亡';
    const 是复活 = this.当前动作 === '复活';
    const 是舞 = this.当前动作 === '跳舞' || this.当前动作 === '庆祝' || this.当前动作 === '嘲讽' || this.当前动作 === '笑话';
    const 是走 =
      !是亡 && !是复活 && !是攻 && !是特攻 &&
      (this.当前动作 === '行走' || this.当前动作 === '左拐' || this.当前动作 === '右拐' ||
        this.当前动作 === '小加速' || this.当前动作 === '中加速' || this.当前动作 === '大加速' ||
        this.当前动作 === '倒车' || Math.abs(惯.有效速度) > 1.0);

    if (是走) this.步相 += dt * 7.6 * 活;
    const 步 = Math.sin(this.步相);
    const 亡态 = 是亡 ? 计算倒地曲线(t, 0.85) : { 蓄: 0, 倒: 0, 弹: 0, 终倒: 0 };
    const 复相 = 是复活
      ? (环境?.复位进度 !== undefined ? Math.max(0, Math.min(1, 环境.复位进度)) : Math.min(1, t / 1.25))
      : 0;
    const 攻相 = 是攻 ? (t % 0.72) / 0.72 : 0;
    const 特相 = 是特攻 ? (t % 1.05) / 1.05 : 0;

    let 身Y = (是走 ? Math.abs(步) * 0.14 : 0) * k;
    let 身Z = 0;
    let 身旋X = 是走 ? Math.sin(this.步相) * 0.05 : 0;
    let 身旋Z = -惯.有效侧偏 * 0.14 + (是走 ? Math.cos(this.步相) * 0.06 : 0);
    let 缩X = 1;
    let 缩Y = 1 + (是走 ? Math.sin(this.步相 * 2) * 0.04 : Math.sin(t * 2.1) * 0.01);
    let 缩Z = 1;

    this.扇叶枢.rotation.z = -t * (是特攻 || 是攻 ? 18.0 : 8.5);
    const 雾A = (t * 0.75) % 1;
    const 雾B = (t * 0.75 + 0.5) % 1;
    this.排气球A.position.set(-0.68 * k, (2.30 + Math.sin(t * 2.4) * 0.04) * k, (-0.16 + 雾A * 0.36) * k);
    this.排气球A.scale.setScalar(0.5 + 雾A * 0.7);
    this.排气球B.position.set(-0.68 * k, (2.34 + Math.cos(t * 2.2) * 0.04) * k, (-0.16 + 雾B * 0.36) * k);
    this.排气球B.scale.setScalar(0.5 + 雾B * 0.7);

    this.角牌枢.rotation.z = Math.sin(t * 2.5) * 0.08 + 惯.离心甩 * 0.14;
    this.屋顶饮品枢.position.y = (2.08 + Math.sin(t * 2.0) * 0.025) * k;
    this.屋顶饮品枢.rotation.set(0, Math.sin(t * 1.1) * 0.14, 0);

    let 门开量 = Math.max(0, Math.sin(t * 1.4)) * 0.15;
    if (是攻) 门开量 = Math.sin(攻相 * Math.PI) * 0.24;
    else if (是特攻) 门开量 = Math.sin(特相 * Math.PI) * 0.26;
    else if (是舞) 门开量 = (0.12 + 0.12 * Math.abs(Math.sin(t * 5.2)));

    this.左门枢.position.x = (-0.19 - 门开量) * k;
    this.右门枢.position.x = (0.19 + 门开量) * k;

    if (this.当前动作 === '滞空' || 环境?.是否腾空) {
      身Y += (环境?.飞行高度 ?? 0.65) * k;
    } else if (是舞) {
      const 弹 = Math.abs(Math.sin(t * 5.6));
      身Y += 弹 * 0.20 * k;
      身旋Z += Math.sin(t * 5.6) * 0.09;
      缩Y = 0.93 + 弹 * 0.14;
      缩X = 1.04 - 弹 * 0.05;
      缩Z = 缩X;
      this.屋顶饮品枢.position.y = (2.08 + 弹 * 0.16) * k;
      this.屋顶饮品枢.rotation.y = t * 4.2;
    } else if (是亡) {
      身旋X = 0.08 * 亡态.蓄 - 0.72 * 亡态.终倒;
      身旋Z = 0.24 * 亡态.终倒;
      身Y = -0.18 * 亡态.终倒 * k;
      缩Y = 1 - 0.35 * 亡态.终倒;
      this.屋顶饮品枢.rotation.z = -0.45 * 亡态.终倒;
    } else if (是复活) {
      const 落 = 复相 < 0.45 ? Math.pow(1 - 复相 / 0.45, 2) : 0;
      const 压 = 复相 >= 0.45 && 复相 < 0.75 ? Math.sin(((复相 - 0.45) / 0.30) * Math.PI) : 0;
      身Y = 2.2 * 落 * k;
      缩Y = 1 - 0.22 * 压;
      缩X = 1 + 0.16 * 压;
      缩Z = 1 + 0.16 * 压;
    } else if (是特攻) {
      const 跃 = Math.sin(特相 * Math.PI);
      身Y += 0.38 * 跃 * k;
      this.屋顶饮品枢.position.y = (2.08 + 0.28 * 跃) * k;
      this.屋顶饮品枢.rotation.y = t * 8.0;
    } else if (是攻) {
      const 击 = Math.sin(攻相 * Math.PI);
      身Z += 0.24 * 击 * k;
      身旋X = 0.16 * 击;
      this.屋顶饮品枢.rotation.x = 0.25 * 击;
    } else if (this.当前动作 === '眩晕' || this.当前动作 === '失控') {
      身旋Z = Math.sin(t * 7.5) * 0.16;
      this.屋顶饮品枢.rotation.z = Math.cos(t * 7.5) * 0.28;
    }

    if (重创.激活) {
      身旋Z += -重创.推向 * 0.20 * 重创.包络;
      缩X *= 1 + 0.12 * 重创.扁压;
      缩Y *= 1 - 0.16 * 重创.扁压;
      缩Z *= 1 + 0.12 * 重创.扁压;
    }

    this.根枢.position.set(0, 身Y, 身Z);
    this.根枢.rotation.set(身旋X, 0, 身旋Z);
    this.根枢.scale.set(缩X, 缩Y, 缩Z);
  }
}
