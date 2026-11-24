// @ts-nocheck
// 本文件是从 doodle-morph-demo.html 整段搬过来的规则分类器，逐字保留原实现，
// 不额外加类型标注（加了反而容易在搬运时改错）。对外接口在文件末尾，
// 用 _cls_ts.mjs 做回归：human / wheel4 / sphere / horse / cylinder 全部 top1 正确。
/**
 * 涂鸦形态分类器
 * ---------------------------------------------------------------
 * 从 doodle-morph-demo.html 里整段搬过来的规则分类器（不依赖任何 DOM）。
 * 输入：二值掩码（1 = 有笔迹）
 * 输出：17 个形态的打分，已排序
 *
 * 管线：掩码 → 膨胀+泛洪填内部 → 连通域取主体 → 欧氏距离变换 →
 *       Zhang-Suen 细化 → 骨架树 → 22 维特征 → 17 类加权打分
 */
const CLASSES = [
  {id:'sphere',name:'圆球形'},{id:'cylinder',name:'圆柱形'},{id:'wheel4',name:'四轮形'},
  {id:'wheel2',name:'双轮形'},{id:'moto',name:'摩托形'},{id:'frog',name:'蛙形'},
  {id:'horse',name:'马形'},{id:'longleg',name:'长腿形'},{id:'longarm',name:'长臂形'},
  {id:'human',name:'人形'},{id:'wing',name:'翅膀形'},{id:'slime',name:'史莱姆形'},
  {id:'head',name:'人头形'},{id:'worm',name:'蠕动形'},{id:'multileg',name:'多足形'},
  {id:'weapon',name:'持械形'},{id:'sprite',name:'精灵形'},
];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const clamp01 = (v: number) => clamp(v, 0, 1);

/* =========================================================
   2. 图像处理（全部在 ANA×ANA 栅格上）
   ========================================================= */
const NB8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];


function dilate(m,W,H){
  const o = new Uint8Array(W*H);
  for (let y=0;y<H;y++) for (let x=0;x<W;x++){
    const i = y*W+x;
    if (m[i]){ o[i]=1; continue; }
    for (let k=0;k<8;k++){
      const xx = x+NB8[k][0], yy = y+NB8[k][1];
      if (xx>=0 && yy>=0 && xx<W && yy<H && m[yy*W+xx]){ o[i]=1; break; }
    }
  }
  return o;
}

function floodOutside(m,W,H){
  const out = new Uint8Array(W*H);
  const q = new Int32Array(W*H);
  let h=0,t=0;
  const push = i => { if (!m[i] && !out[i]){ out[i]=1; q[t++]=i; } };
  for (let x=0;x<W;x++){ push(x); push((H-1)*W+x); }
  for (let y=0;y<H;y++){ push(y*W); push(y*W+W-1); }
  while (h<t){
    const i = q[h++], x = i%W, y = (i/W)|0;
    for (let k=0;k<8;k++){
      const xx=x+NB8[k][0], yy=y+NB8[k][1];
      if (xx>=0 && yy>=0 && xx<W && yy<H) push(yy*W+xx);
    }
  }
  return out;
}

function labelComponents(m,W,H){
  const lab = new Int32Array(W*H).fill(-1);
  const q = new Int32Array(W*H);
  const comps = [];
  let id = 0;
  for (let s=0;s<W*H;s++){
    if (!m[s] || lab[s] >= 0) continue;
    let h=0,t=0;
    q[t++] = s; lab[s] = id;
    const px = [];
    while (h<t){
      const i = q[h++]; px.push(i);
      const x = i%W, y = (i/W)|0;
      for (let k=0;k<8;k++){
        const xx=x+NB8[k][0], yy=y+NB8[k][1];
        if (xx<0||yy<0||xx>=W||yy>=H) continue;
        const j = yy*W+xx;
        if (m[j] && lab[j] < 0){ lab[j]=id; q[t++]=j; }
      }
    }
    comps.push(px); id++;
  }
  return {lab, comps};
}

// 原始笔迹里的封闭空腔（画出来的圆环 → 1 个洞）
function countHoles(m0,W,H){
  const bg = new Uint8Array(W*H);
  for (let i=0;i<W*H;i++) bg[i] = m0[i] ? 0 : 1;
  const {comps} = labelComponents(bg,W,H);
  const areas = [];
  for (const px of comps){
    let touch = false;
    for (const i of px){
      const x = i%W, y = (i/W)|0;
      if (x===0||y===0||x===W-1||y===H-1){ touch = true; break; }
    }
    if (!touch) areas.push(px.length);
  }
  return areas.sort((a,b)=>b-a);
}

// 倒角距离变换（两遍扫描）：正交步代价 1，对角步代价 √2。
// 注意不能用 8 邻域 BFS 每步代价都算 1 —— 那是切比雪夫距离(L∞)，
// 圆盘中心到边缘斜着走只要 R/√2 步，局部半径会被低估约 26%，形状全都偏扁。
function distanceTransform(m,W,H){
  const INF = 1e9;
  const d = new Float32Array(W*H);
  for (let i=0;i<W*H;i++) d[i] = m[i] ? INF : 0;
  const S2 = Math.SQRT2;

  for (let y=0;y<H;y++) for (let x=0;x<W;x++){
    const i = y*W+x;
    let v = d[i];
    if (v === 0) continue;
    if (x > 0)          v = Math.min(v, d[i-1] + 1);
    if (y > 0){
      v = Math.min(v, d[i-W] + 1);
      if (x > 0)        v = Math.min(v, d[i-W-1] + S2);
      if (x < W-1)      v = Math.min(v, d[i-W+1] + S2);
    }
    d[i] = v;
  }
  for (let y=H-1;y>=0;y--) for (let x=W-1;x>=0;x--){
    const i = y*W+x;
    let v = d[i];
    if (v === 0) continue;
    if (x < W-1)        v = Math.min(v, d[i+1] + 1);
    if (y < H-1){
      v = Math.min(v, d[i+W] + 1);
      if (x < W-1)      v = Math.min(v, d[i+W+1] + S2);
      if (x > 0)        v = Math.min(v, d[i+W-1] + S2);
    }
    d[i] = v;
  }
  return d;
}

// 内切球半径场：每个点取"包含它的最大内切圆"的半径。
// 做法是沿骨架（中轴）逐个盖章，写最大值。
// 有了它，厚度就能按"该处最粗能鼓多厚"来定，
// 细肢体自动是细圆管、胖身体自动是椭球，而不是一刀切的平板。
function medialRadius(mask,dist,W,H){
  const sk = thin(mask,W,H);
  const R = new Float32Array(W*H);
  for (let i=0;i<W*H;i++){
    if (!sk[i]) continue;
    const r = dist[i];
    if (r < 0.5) continue;
    const cx = i%W, cy = (i/W)|0;
    const ri = Math.ceil(r), r2 = r*r;
    for (let y=Math.max(0,cy-ri); y<=Math.min(H-1,cy+ri); y++){
      const dy = y-cy;
      for (let x=Math.max(0,cx-ri); x<=Math.min(W-1,cx+ri); x++){
        const dx = x-cx;
        if (dx*dx + dy*dy > r2) continue;
        const j = y*W+x;
        if (r > R[j]) R[j] = r;
      }
    }
  }
  // 骨架毛刺（r<0.5）没盖章，用 dist 兜底，保证 R >= d
  for (let i=0;i<W*H;i++) if (mask[i] && R[i] < dist[i]) R[i] = dist[i];
  return R;
}

// Zhang-Suen 细线化
function thin(m,W,H){
  const img = m.slice();
  const del = [];
  let changed = true;
  while (changed){
    changed = false;
    for (let pass=0; pass<2; pass++){
      del.length = 0;
      for (let y=1;y<H-1;y++) for (let x=1;x<W-1;x++){
        const i = y*W+x;
        if (!img[i]) continue;
        const p2=img[i-W], p3=img[i-W+1], p4=img[i+1], p5=img[i+W+1],
              p6=img[i+W], p7=img[i+W-1], p8=img[i-1], p9=img[i-W-1];
        const B = p2+p3+p4+p5+p6+p7+p8+p9;
        if (B<2 || B>6) continue;
        const A = (1-p2)*p3 + (1-p3)*p4 + (1-p4)*p5 + (1-p5)*p6
                + (1-p6)*p7 + (1-p7)*p8 + (1-p8)*p9 + (1-p9)*p2;
        if (A !== 1) continue;
        if (pass===0){ if (p2*p4*p6 || p4*p6*p8) continue; }
        else         { if (p2*p4*p8 || p2*p6*p8) continue; }
        del.push(i);
      }
      for (const i of del) img[i] = 0;
      if (del.length) changed = true;
    }
  }
  return img;
}

function perimeter(m,W,H){
  let p = 0;
  for (let y=0;y<H;y++) for (let x=0;x<W;x++){
    const i = y*W+x;
    if (!m[i]) continue;
    if (x===0||y===0||x===W-1||y===H-1 || !m[i-1]||!m[i+1]||!m[i-W]||!m[i+W]) p++;
  }
  return p;
}

function convexArea(m,W,H){
  const pts = [];
  for (let y=0;y<H;y+=2) for (let x=0;x<W;x+=2){
    const i = y*W+x;
    if (!m[i]) continue;
    if (x===0||y===0||x===W-1||y===H-1 || !m[i-1]||!m[i+1]||!m[i-W]||!m[i+W]) pts.push([x,y]);
  }
  if (pts.length < 3) return 0;
  pts.sort((a,b)=> a[0]-b[0] || a[1]-b[1]);
  const cross = (o,a,b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
  const lo = [], up = [];
  for (const p of pts){
    while (lo.length>=2 && cross(lo[lo.length-2], lo[lo.length-1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i=pts.length-1;i>=0;i--){
    const p = pts[i];
    while (up.length>=2 && cross(up[up.length-2], up[up.length-1], p) <= 0) up.pop();
    up.push(p);
  }
  const h = lo.slice(0,-1).concat(up.slice(0,-1));
  let a = 0;
  for (let i=0;i<h.length;i++){
    const j = (i+1)%h.length;
    a += h[i][0]*h[j][1] - h[j][0]*h[i][1];
  }
  return Math.abs(a)/2;
}

function symmetryScore(m,W,H,x0,x1){
  let inter = 0, uni = 0;
  for (let y=0;y<H;y++) for (let x=x0;x<=x1;x++){
    const mx = x1 - (x - x0);
    const a = m[y*W+x], b = m[y*W+mx];
    if (a||b){ uni++; if (a&&b) inter++; }
  }
  return uni ? inter/uni : 0;
}

// 底边轮廓上的"下垂凸起"数量 —— 轮子就是这么数出来的
function bottomLobes(m,W,H,x0,x1,y0,y1){
  const prof = [];
  for (let x=x0;x<=x1;x++){
    let my = -1;
    for (let y=y1;y>=y0;y--) if (m[y*W+x]){ my = y; break; }
    prof.push(my);
  }
  if (prof.length < 8) return 0;
  const K = 3;
  const sm = prof.map((v,i) => {
    let s=0,n=0;
    for (let j=Math.max(0,i-K);j<=Math.min(prof.length-1,i+K);j++){
      if (prof[j] >= 0){ s += prof[j]; n++; }
    }
    return n ? s/n : -1;
  });
  const valid = sm.filter(v=>v>=0).sort((a,b)=>a-b);
  if (!valid.length) return 0;
  const med = valid[Math.floor(valid.length*0.5)];
  const prom = (y1-y0)*0.07;
  let n = 0, lastPeak = -99;
  for (let i=1;i<sm.length-1;i++){
    if (sm[i] < med + prom) continue;
    if (sm[i] >= sm[i-1] && sm[i] > sm[i+1] && i-lastPeak > 4){ n++; lastPeak = i; }
  }
  return n;
}

// 触地数：在底边往上一点横扫一条线，数有几段连续墨迹
// 四个轮子→4，两条腿→2，一整块→1。比轮廓凸起稳得多
function groundContacts(m,W,H,x0,x1,y0,y1){
  const hh = y1-y0+1;
  const off = Math.max(2, Math.round(hh*0.06));
  let best = 0;
  for (let k=0;k<3;k++){
    const yb = clamp(y1 - off + k, 0, H-1);
    let runs = 0, prev = 0;
    for (let x=x0;x<=x1;x++){
      const v = m[yb*W+x] ? 1 : 0;
      if (v && !prev) runs++;
      prev = v;
    }
    if (runs > best) best = runs;
  }
  return best;
}

/**
 * 腿占比：两条腿从裆到脚底，占整个身高多少。
 *
 * **这是"长腿形"的定义**，也是它和"人形"唯一真正的差别 ——
 * 两类都是"头 + 躯干 + 两条腿 + 两条臂"，比例之外没有别的结构差异。
 *
 * 做法：在靠近底边的那一行找**离身体中线最近的两段墨**（就是两条腿），
 * 然后二分出"它们还连在一起的最低一行" —— 那一行就是裆。
 * 裆以下那段就是腿。
 *
 * 为什么不用"逐行数墨段"：手臂斜着垂下来时，从肩膀往下每一行都会
 * 横穿到手臂（左臂一段 + 躯干 + 右臂一段 = 3 段），段数一路都是 3，
 * 分不出裆在哪（实测人形会算成 0.78）。从两条腿往上灌水才不受手臂干扰。
 */
function legShare(m,W,H,x0,x1,y0,y1){
  const hh = y1-y0+1;
  const yb = clamp(y1 - Math.max(2, Math.round(hh*0.06)), y0, y1);
  // 底边那一行的所有墨段
  const runs = [];
  let s = -1;
  for (let x=x0;x<=x1+1;x++){
    const v = x<=x1 && m[yb*W+x];
    if (v && s<0) s = x;
    else if (!v && s>=0){ runs.push([s, x-1]); s = -1; }
  }
  if (runs.length < 2) return 0;
  const 中 = (x0+x1)/2;
  runs.sort((a,b)=>Math.abs((a[0]+a[1])/2-中) - Math.abs((b[0]+b[1])/2-中));
  const A = runs[0], B = runs[1];

  // 只用 [y..yb] 这些行，从 A 段灌水，看能不能碰到 B 段
  const 通 = (y) => {
    const 起 = yb*W + ((A[0]+A[1])>>1);
    if (!m[起]) return false;
    const 见 = new Uint8Array(W*H);
    const 栈 = [起];
    见[起] = 1;
    while (栈.length){
      const i = 栈.pop();
      const x = i%W, yy = (i/W)|0;
      if (yy === yb && x >= B[0] && x <= B[1]) return true;
      if (yy > y && m[i-W] && !见[i-W]){ 见[i-W] = 1; 栈.push(i-W); }
      if (yy < yb && m[i+W] && !见[i+W]){ 见[i+W] = 1; 栈.push(i+W); }
      if (x > x0 && m[i-1] && !见[i-1]){ 见[i-1] = 1; 栈.push(i-1); }
      if (x < x1 && m[i+1] && !见[i+1]){ 见[i+1] = 1; 栈.push(i+1); }
    }
    return false;
  };

  if (!通(y0)) return 0; // 两条腿根本连不上（画成了两块墨）→ 不算"腿占比"
  let 低 = y0, 高 = yb;  // 通(低)=true，通(高)=false；二分找最后一个"通"的行 = 裆
  while (低 < 高){
    const 中2 = (低+高+1)>>1;
    if (通(中2)) 低 = 中2; else 高 = 中2-1;
  }
  return clamp01((y1-低)/hh);
}

/* =========================================================
   3. 骨架树
   ========================================================= */
/**
 * 把细线化出来的骨架碎块接成一整棵。
 *
 * 玩家画"手臂和身子之间留一道缝"的画法时（长臂形那张：头和一小块身子在中间，
 * 两条巨臂是**独立的两块墨**），蒙版本来就是 5 个连通块，细线化之后骨架也是 5 截。
 *
 * `skeletonTree` 是从重心那一点 BFS 建树的，够不着另外 4 截 ——
 * 于是 `limbs` 只剩 1（画上明明是 4 条），`skelRatio` 掉到 0.82
 * （人形 2.33、长腿形 2.81），长臂形在任何规则下都拿不到分，
 * 被"蠕动形"吃掉，绑了一套四足骨架。
 *
 * 接的办法：每轮找出"离主块最近的一截"，在最近的那一对像素之间补一条直线，
 * 合并进主块，直到只剩一块。补出来的线只有几个像素（画上那道缝就是几个像素），
 * 只动骨架、不动蒙版，所以面积、实心度这些特征一个都不受影响。
 */
function 接骨架(sk,W,H){
  for (let round=0; round<12; round++){
    const {comps} = labelComponents(sk,W,H);
    if (comps.length < 2) return;
    comps.sort((a,b)=>b.length-a.length);
    const 主 = comps[0];
    let 最好 = null;
    for (let c=1;c<comps.length;c++){
      for (const i of comps[c]){
        const x = i%W, y = (i/W)|0;
        for (const j of 主){
          const dx = x - (j%W), dy = y - ((j/W)|0);
          const d = dx*dx + dy*dy;
          if (!最好 || d < 最好.d) 最好 = {d, a:i, b:j};
        }
      }
    }
    if (!最好) return;
    const x0 = 最好.a%W, y0 = (最好.a/W)|0;
    const x1 = 最好.b%W, y1 = (最好.b/W)|0;
    const n = Math.max(Math.abs(x1-x0), Math.abs(y1-y0)) || 1;
    for (let k=0;k<=n;k++){
      const x = Math.round(x0 + (x1-x0)*k/n);
      const y = Math.round(y0 + (y1-y0)*k/n);
      sk[y*W+x] = 1;
    }
  }
}

function skeletonTree(sk,dist,W,H,cx,cy){
  const idx = [], map = new Int32Array(W*H).fill(-1);
  for (let i=0;i<W*H;i++) if (sk[i]){ map[i] = idx.length; idx.push(i); }
  const n = idx.length;
  if (!n) return null;

  const adj = new Array(n);
  for (let k=0;k<n;k++) adj[k] = [];
  for (let k=0;k<n;k++){
    const i = idx[k], x = i%W, y = (i/W)|0;
    for (let q=0;q<8;q++){
      const xx=x+NB8[q][0], yy=y+NB8[q][1];
      if (xx<0||yy<0||xx>=W||yy>=H) continue;
      const j = map[yy*W+xx];
      if (j >= 0) adj[k].push(j);
    }
  }

  // 根：离重心最近的骨架点
  let root = 0, bd = Infinity;
  for (let k=0;k<n;k++){
    const i = idx[k], x = i%W, y = (i/W)|0;
    const d = (x-cx)*(x-cx) + (y-cy)*(y-cy);
    if (d < bd){ bd = d; root = k; }
  }

  // BFS 建树
  const par = new Int32Array(n).fill(-2);
  const order = [root];
  par[root] = -1;
  for (let h=0;h<order.length;h++){
    const u = order[h];
    for (const v of adj[u]) if (par[v] === -2){ par[v] = u; order.push(v); }
  }

  const hgt = new Int32Array(n);
  for (let h=order.length-1;h>0;h--){
    const u = order[h];
    if (hgt[u]+1 > hgt[par[u]]) hgt[par[u]] = hgt[u]+1;
  }

  const kids = new Array(n);
  for (let k=0;k<n;k++) kids[k] = [];
  for (let h=1;h<order.length;h++) kids[par[order[h]]].push(order[h]);

  // 剪掉细线化产生的短毛刺
  const spur = Math.max(3, Math.round(Math.min(W,H)*0.035));
  const keep = new Uint8Array(n).fill(1);
  for (const u of order){
    if (kids[u].length > 1){
      for (const c of kids[u]) if (hgt[c]+1 < spur) keep[c] = 0;
    }
  }
  for (const u of order){
    if (!keep[u]) for (const c of kids[u]) keep[c] = 0;
  }

  const kk = new Array(n);
  for (let k=0;k<n;k++) kk[k] = [];
  for (let h=1;h<order.length;h++){
    const u = order[h];
    if (keep[u] && keep[par[u]]) kk[par[u]].push(u);
  }

  // 沿骨架按固定间隔放关节，分叉点和末端必放
  const step = clamp(Math.round(Math.max(W,H)*0.085), 5, 16);
  const J = [{x: idx[root]%W, y: (idx[root]/W)|0, par:-1, pix: idx[root]}];
  const stack = [[root, 0]];
  let guard = 0;
  while (stack.length && guard++ < 4000){
    const top = stack.pop();
    const p0 = top[0], j = top[1];
    for (const c of kk[p0]){
      let p = c, len = 1;
      while (kk[p].length === 1 && len < step){ p = kk[p][0]; len++; }
      if (kk[p].length === 0 && len < 3) continue;
      if (J.length > 56) continue;
      const nj = J.length;
      J.push({x: idx[p]%W, y: (idx[p]/W)|0, par: j, pix: idx[p]});
      stack.push([p, nj]);
    }
  }

  // 半径 + 末端标记
  const nchild = new Int32Array(J.length);
  for (let j=1;j<J.length;j++) nchild[J[j].par]++;
  for (let j=0;j<J.length;j++){
    const d = dist[J[j].pix];
    J[j].rad = Math.max(1.5, d);
    J[j].leaf = (j > 0 && nchild[j] === 0);
  }

  // 末端链（从末端走到最近的分叉点/根）
  const chains = [];
  for (let j=1;j<J.length;j++){
    if (nchild[j] !== 0) continue;
    const joints = [j];
    let p = J[j].par;
    while (p > 0 && nchild[p] === 1){ joints.unshift(p); p = J[p].par; }
    let len = 0;
    let prev = J[p];
    for (const q of joints){
      len += Math.hypot(J[q].x-prev.x, J[q].y-prev.y);
      prev = J[q];
    }
    const tip = J[j];
    let dx = tip.x - J[p].x, dy = tip.y - J[p].y;
    const L = Math.hypot(dx,dy) || 1;
    chains.push({pivot:p, joints, len, straight:L, dx:dx/L, dy:dy/L});
  }

  // 骨架总长
  let skelLen = 0;
  for (let j=1;j<J.length;j++){
    skelLen += Math.hypot(J[j].x-J[J[j].par].x, J[j].y-J[J[j].par].y);
  }

  return {J, chains, skelLen, nLeaf: chains.length};
}

/* =========================================================
   4. 特征提取
   ========================================================= */
function gauss(v,mu,sg){
  const d = (v-mu)/sg;
  return Math.exp(-0.5*d*d);
}
function band(v,a,b,s){
  if (v >= a && v <= b) return 1;
  const d = v < a ? a-v : v-b;
  const w = clamp((s===undefined?0.12:s) * Math.max(b-a, 0.2), 0.08, 0.6);
  return Math.exp(-0.5*(d/w)*(d/w));
}

function computeFeatures(ctx){
  const {W,H,main,dist,tree,bx0,by0,bx1,by1,holeAreas,cx,cy,compCount,m0} = ctx;
  const bw = bx1-bx0+1, bh = by1-by0+1;
  const diag = Math.hypot(bw,bh) || 1;
  let area = 0;
  for (let i=0;i<W*H;i++) area += main[i];

  const F = {};
  F.holes = holeAreas.length;
  F.logAspect = Math.log(bw/bh);
  F.aspect = bw/bh;
  const per = perimeter(main,W,H) || 1;
  F.circ = clamp01(4*Math.PI*area/(per*per));
  const ca = convexArea(main,W,H);
  F.solid = ca > 0 ? clamp01(area/ca) : 1;
  F.rect = clamp01(area/(bw*bh));
  F.sym = symmetryScore(main,W,H,bx0,bx1);
  // 底部凸起必须在"没被填平"的蒙版上数：填充会把轮子之间的窄缝糊死
  F.lobes = m0 ? bottomLobes(dilate(m0,W,H),W,H,bx0,bx1,by0,by1) : 0;
  F.contacts = groundContacts(main,W,H,bx0,bx1,by0,by1);
  F.legShare = legShare(main,W,H,bx0,bx1,by0,by1);
  F.topHeavy = clamp((cy - (by0+by1)/2)/bh, -1, 1);
  F.comps = compCount;
  F.elong = Math.abs(F.logAspect);

  const bigHole = holeAreas.length ? holeAreas[0]/(bw*bh) : 0;
  F.bigHole = clamp01(bigHole);

  // 骨架相关
  if (tree){
    // 细线化会在轮廓起伏处产生短毛刺，只有足够长的末端链才算真正的"肢体"
    const minChain = 0.13 * diag;
    const rc = tree.chains.filter(c => c.len >= minChain);
    F.limbsAll = tree.chains.length;
    F.limbs = rc.length;

    // 弯曲度：最长末端链的 弧长/直线距离（直线肢体≈1，波浪虫明显>1）
    let best = null;
    for (const c of tree.chains) if (!best || c.len > best.len) best = c;
    F.tort = best ? clamp(best.len / (best.straight || 1), 0, 4) : 1;
    F.skelRatio = tree.skelLen / diag;

    const lens = rc.map(c => c.len);
    const lmax = lens.length ? Math.max.apply(null,lens) : 0;
    const lmean = lens.length ? lens.reduce((a,b)=>a+b,0)/lens.length : 0;
    F.limbMax = clamp01(lmax/diag);
    F.limbMean = lmean/diag;
    F.limbSpread = lmean > 1e-6 ? lmax/lmean : 1;
    let dn = 0, sd = 0, up = 0;
    for (const c of rc){
      if (c.dy > 0.5) dn++;
      if (c.dy < -0.5) up++;
      if (Math.abs(c.dx) > 0.7) sd++;
    }
    const n = rc.length || 1;
    F.down = rc.length ? dn/n : 0;
    F.side = rc.length ? sd/n : 0;
    F.up   = rc.length ? up/n : 0;

    // 粗细均匀度：骨架上的 dist 变异系数
    const rs = [];
    for (const j of tree.J) rs.push(j.rad);
    const m0 = rs.reduce((a,b)=>a+b,0)/(rs.length||1);
    let v0 = 0;
    for (const r of rs) v0 += (r-m0)*(r-m0);
    v0 = Math.sqrt(v0/(rs.length||1));
    F.thickCV = m0 > 1e-6 ? v0/m0 : 0;
    F.uniform = clamp01(1 - F.thickCV*1.4);
  } else {
    F.limbs = 0; F.limbsAll = 0; F.tort = 1; F.skelRatio = 0;
    F.limbMax = 0; F.limbMean = 0; F.limbSpread = 1;
    F.down = 0; F.side = 0; F.up = 0; F.thickCV = 0; F.uniform = 1;
  }
  return F;
}

/* =========================================================
   5. 视图判定（正面 / 侧面）
   ---------------------------------------------------------
   这一步必须在形态分类之前想清楚，但它**不改变几何**：
   网格永远是沿画面法线鼓起来的，正视图和侧视图的膨胀结果都成立。
   骨架也一样，骨骼都长在画面平面里 —— 正视图的"横向"是左右，
   侧视图的"横向"就是前后，同一套 DIRS 两边都对。

   视图真正影响的是两件事：
     1. 角色朝向：侧视图里得知道它朝左还是朝右，否则游戏里会横着跑
     2. 特征语义：sym / side 在侧视图下含义变了（正视图天然对称）

   判据两条，都很稳：
     headDx —— 顶部 30% 墨迹的质心相对包围盒中线的水平偏移。
               正视图头在正中（≈0），侧视图头偏在一端（0.15~0.4）
     sym    —— 左右对称度。正视图 0.85+，侧视图 0.3~0.6
   ========================================================= */
function detectView(main, geo, F){
  const {W,bx0,bx1,by0,by1,bw,bh} = geo;
  const cxB = (bx0+bx1)/2;
  const yEnd = by0 + Math.round(bh*0.30);
  let sx = 0, n = 0, ax = 0, an = 0;
  for (let y=by0; y<=by1; y++)
    for (let x=bx0; x<=bx1; x++) if (main[y*W+x]){
      ax += x; an++;
      if (y <= yEnd){ sx += x; n++; }
    }
  const headDx = n ? (sx/n - cxB)/bw : 0;   // 顶部 30% 的质心偏移
  const massDx = an ? (ax/an - cxB)/bw : 0; // 整块的质心偏移

  // 左右对称度是最稳的判据。实测：正视图 0.90~1.00，侧视图 0.12~0.74。
  // headDx 只对四足/车辆有用（侧视马的头明显探出），对直立人形无效
  // ——侧视人的头也在正上方，偏移只有 0.01。所以 headDx 只给 25% 权重。
  const sSym  = clamp01((0.95 - F.sym)/0.25);
  const sHead = Math.min(1, Math.abs(headDx)/0.16);
  const sideScore = clamp01(0.75*sSym + 0.25*sHead);
  const view = sideScore > 0.55 ? 'side' : 'front';

  // 朝向：头偏出去就以头为准；头在正中（直立人形）就看整体质心往哪边歪
  const dx = Math.abs(headDx) > 0.08 ? headDx : massDx;
  return {
    view, sideScore, headDx, massDx, sHead, sSym,
    facing: Math.abs(dx) < 0.03 ? 0 : (dx > 0 ? 1 : -1),
    conf: view === 'side' ? sideScore : 1 - sideScore,
    // 0.3~0.7 之间就是拿不准，宁可报"不确定"也不要瞎猜
    sure: Math.abs(sideScore - 0.5) > 0.2,
  };
}

/* =========================================================
   6. 规则分类器（17 类打分）
   ========================================================= */
const RULES = {
  sphere: [
    ['holes',1.4, v=>gauss(v,0,0.7)],
    ['contacts',2.0, v=>gauss(v,1,0.7)],
    ['limbs',1.4, v=>gauss(v,0,0.8)],
    ['logAspect',2.2, v=>gauss(v,0,0.18)],
    ['circ',2.6, v=>band(v,0.72,1.15,0.18)],
    ['rect',1.6, v=>band(v,0.68,1.0,0.12)],
    ['solid',1.2, v=>band(v,0.88,1.0,0.07)],
    ['tort',0.9, v=>band(v,0.85,1.35,0.3)],
    ['topHeavy',0.8, v=>gauss(v,0,0.15)],
  ],
  // 圆柱形：一坨实心的"罐子" + 几个小疙瘩。
  //
  // 原来这一组是照着"又细又长、粗细均匀的圆管"写的（elong ≥ 0.42、
  // uniform ≥ 0.62）—— 那是**合成用例**的形状。手绘的圆柱形是正对着看的一只罐子：
  // 圆角方身（circ 0.43、rect 0.62）、头顶和脚底各露一点点、两侧两只小短手。
  // 于是 elong 0.014、uniform 0.000 两项全 0，这一类一个像素都拿不到分，
  // 被 longarm 的 logAspect 吃掉（盒子宽 ≥ 高）。
  //
  // 改按"实心大块 + 短肢"量：
  //   rect     = 身子把包围盒填满了多少（罐子 0.62，细杆小人 0.34）
  //   circ     = 圆角方（0.43）不是圆（1.0）也不是火柴人（0.13）
  //   legShare = 腿从裆到脚底占身高多少（罐子的脚只是两个小疙瘩，0.12）
  cylinder: [
    ['holes',1.2, v=>gauss(v,0,0.7)],
    ['rect',2.6, v=>band(v,0.58,1.0,0.12)],
    ['circ',2.2, v=>band(v,0.25,0.62,0.15)],
    ['legShare',2.4, v=>band(v,0.0,0.22,0.1)],
    ['solid',1.6, v=>band(v,0.7,1.0,0.1)],
    // limbs 上限 6：罐子只有两只小短手两只小脚（实测 5），
    // 马 / 多足那种 8 条以上要挡在外面。原来 gauss(4,3) 太软，
    // 合成用例的马形 limbs=8 还能拿 0.41，把这一整类抬到了 top1。
    ['limbs',1.4, v=>band(v,0.0,6.0,1.0)],
    // 触地 2 段：罐子底下是两只小疙瘩。四条腿的马是 4 段 ——
    // 合成用例里马形就是这么被误判成圆柱形的，光靠 rect/circ 分不开。
    ['contacts',2.0, v=>band(v,0.0,2.5,0.8)],
    // 罐子正对着画，左右基本对称（手绘 0.868 / 0.910 / 0.932）；
    // 侧着放的、单边挂东西的都掉到 0.5 以下。
    ['sym',1.4, v=>band(v,0.5,1.0,0.15)],
    // 罐子是"站着"的，不是"竖着"的：logAspect 0.014（手绘）／0.066。
    // 人头形是竖长的（-0.306），原来没有这条，头部会以 0.995 vs 0.989
    // 把 cylinder 顶掉。上限放到 0.55 是为了让侧躺的画法也能进来。
    ['logAspect',1.8, v=>band(v,-0.15,0.55,0.2)],
    ['elong',1.0, v=>band(v,0.0,2.2,0.3)],
    ['tort',0.8, v=>band(v,0.9,1.3,0.2)],
    ['topHeavy',0.8, v=>gauss(v,0,0.2)],
  ],
  // 三个轮式类共用同一组本质特征：封闭圆环数(holes)、触地段数(contacts)、
  // 轮子占画面的比例(bigHole)。不用 limbs —— 轮子越多骨架毛刺越多，
  // limbs 在轮式形上完全没有意义（四轮车反而 limbs=4）。
  wheel4: [
    ['contacts',3.4, v=>gauss(v,4,0.85)],
    ['holes',2.0, v=>gauss(v,4,1.5)],
    ['logAspect',1.4, v=>band(v,0.05,1.1,0.2)],
    ['topHeavy',0.9, v=>band(v,0.0,0.4,0.15)],
    ['solid',0.6, v=>band(v,0.72,1.0,0.14)],
  ],
  wheel2: [
    ['contacts',3.2, v=>gauss(v,2,0.7)],
    ['holes',1.8, v=>gauss(v,2,1.4)],
    // bigHole = 最大洞面积 / 包围盒。双轮车的最大洞是**车身框**（车厢、
    // 座椅下的空腔），实测 0.30~0.45。原来写的 gauss(0.05, 0.075)
    // 是照着"轮洞很小"想的，但轮洞从来不是最大洞 —— 这条永远给 0 分，
    // 双轮形被摩托形稳压一头（0.80 vs 0.97），一画就判成摩托。
    ['bigHole',1.8, v=>gauss(v,0.38,0.12)],
    ['solid',1.0, v=>band(v,0.55,1.0,0.14)],
    ['logAspect',1.2, v=>band(v,-0.2,0.75,0.2)],
    ['topHeavy',0.8, v=>band(v,0.0,0.4,0.15)],
  ],
  moto: [
    ['holes',2.2, v=>gauss(v,2,1.0)],
    // 摩托反过来：最大洞是**轮洞**（车身只有一根细梁，几乎不围出空腔），
    // 实测 0.10~0.22。上限必须压在 0.30 以下，否则和双轮车的车身框重叠，
    // 两个类别就分不开了。
    ['bigHole',2.6, v=>gauss(v,0.16,0.09)],
    ['solid',2.0, v=>band(v,0.35,0.82,0.13)],
    ['contacts',1.6, v=>gauss(v,2,0.8)],
    ['logAspect',1.2, v=>band(v,0.0,0.8,0.2)],
  ],
  frog: [
    ['holes',1.8, v=>gauss(v,0,0.75)],
    ['contacts',2.0, v=>gauss(v,4,1.2)],
    ['limbs',2.0, v=>gauss(v,4,1.7)],
    ['logAspect',1.6, v=>band(v,-0.35,0.6,0.2)],
    ['down',2.0, v=>band(v,0.2,0.72,0.18)],
    ['side',1.6, v=>band(v,0.3,0.9,0.2)],
    ['limbMax',1.2, v=>band(v,0.2,0.45,0.12)],
    // 蛙是四条腿张开的，不是一整块实心板：实心度太高就不是蛙
    ['solid',1.4, v=>band(v,0.35,0.75,0.12)],
    ['topHeavy',0.8, v=>band(v,-0.1,0.3,0.15)],
  ],
  horse: [
    ['holes',1.8, v=>gauss(v,0,0.75)],
    ['contacts',2.2, v=>gauss(v,4,1.1)],
    ['limbs',1.8, v=>gauss(v,4,1.6)],
    // 权重 1.8 → 3.0：**马一定是横长的**，这条该是硬门槛。
    // 手绘的长腿形（盒 111×215、logAspect -0.66）本来 logAspect 得 0 分，
    // 可权重太低压不住，被 `down=1.0` 那 2.4 分抬成了 top1（0.630 vs 0.622）。
    ['logAspect',3.0, v=>band(v,0.25,1.1,0.18)],
    ['down',2.4, v=>band(v,0.72,1.0,0.15)],
    ['limbMax',1.4, v=>band(v,0.3,0.62,0.12)],
    ['solid',1.0, v=>band(v,0.55,0.95,0.15)],
  ],
  longleg: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    // 真手绘图上 `contacts` 很脏：两只脚的黑轮廓各算一段，实测量到 5。
    // 卡 gauss(2,0.7) 等于直接判死，放宽到 sigma 1.8。
    ['contacts',1.4, v=>gauss(v,2.5,1.8)],
    // limbs 期望 2 → 3：长腿形的双手常常是举起来的，那两条也是链，
    // 实测 4 条（两条腿 + 两条举起的臂）。卡在 2 等于只认"手垂着"的画法。
    ['limbs',2.4, v=>gauss(v,3,2.0)],
    // down 下限 0.6 → 0.45：手举起来时朝下的链正好占一半（实测 0.5），
    // 卡 0.6 会把这一类最典型的画法判死。
    ['down',2.4, v=>band(v,0.45,1.0,0.15)],
    // 真手绘图上手举过头顶，最长的一条链被头/肩截断，limbMax 只有 0.21。
    // 下限 0.5 → 0.42，再给一点过渡带，别一超出就 0 分。
    ['limbMax',2.2, v=>band(v,0.42,1.0,0.22)],
    // 长腿形的两只手是**举起来**的（原型就是举着手的瘦高个儿）。
    // 原来这里用 `up`（朝上的链占比）判，实测靠不住：头/脖子那条链
    // 在任何一个直立的角色上都是朝上的，`up` 天然有个和链数有关的下限 ——
    // 人形画得薄一点就量到 0.33，正好卡在"人形要 ≤0.2、长腿形要 ≥0.35"
    // 的死区里，两边都掉分，名次靠浮点误差决定。
    //
    // 换成 `legShare`：**腿从裆到脚底占身高的比例** —— 这就是"长腿形"的定义。
    // 手绘长腿形实测 0.55，人形 0.42。
    ['legShare',3.0, v=>band(v,0.47,0.92,0.12)],
    // 长腿形的画非常瘦：身高是宽的 3~5 倍，logAspect 会到 -1.6。
    // 原来下限卡 -0.95，长腿一画就出界，反而被判成持械形。
    // 权重 1.6 → 3.0：瘦高是这一类唯一的硬特征，必须压得住 horse 的 down。
    ['logAspect',3.0, v=>band(v,-1.6,-0.05,0.25)],
    ['topHeavy',1.2, v=>band(v,-0.35,0.05,0.15)],
    // 长腿形是**对称**的瘦高个儿（合成 1.000、手绘 0.578）。
    // 持械形举着一把大剑，盒子同样瘦（07 实测 -0.075 正好落进上面那条 band），
    // 只能靠这一条把它挡在门外 —— 0.169 直接归零。
    ['sym',2.0, v=>band(v,0.35,1.0,0.12)],
  ],
  longarm: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    // 原型「小肥石」：一整块石头身子 + 两条竹竿腿 + 两条横向巨臂。
    //
    // 以前这四条规则是照着"火柴人 + 一条加长的手臂"写的，全错：
    //   side  要 0.6~1.0 —— 有头（向上链）有腿（向下链）时，横向链最多
    //         占一半，实测永远 0.4~0.5，这条恒给 0 分
    //   limbs 要 2±0.7   —— 两条腿 + 两条臂本来就是 4~5 条
    //   limbMax 下限 0.45 —— 包围盒被横伸的臂撑到 235×216，
    //         最长的一条肢体只占对角线 0.34，也恒给 0 分
    // 结果长臂形在任何画法下都拿不到分，被 frog / human / weapon 轮流吃掉。
    //
    // 真正的硬差异只有一条：`logAspect`。臂一横伸，包围盒就变成
    // **宽 ≥ 高**；人形、长腿形永远是高 > 宽（-0.36 / -0.66）。
    // 所以这条权重给到 4，其余全是弱证据 —— 手绘的长臂形画法差得很远，
    // 卡严了就把这一类自己判死（以前 contacts 写死 2±0.7、down 要
    // 0.25~0.65、limbMax 要 0.22~0.62，猩猩式三条全 0，被 longleg 吃掉）。
    ['logAspect',4.0, v=>band(v,-0.05,0.8,0.2)],
    ['holes',1.0, v=>gauss(v,0,0.75)],
    // 实心度 0.35~0.85：巨臂 + 细腿把包围盒撑得很空，四足是 0.55~0.95。
    // 只当弱证据，用来把"纯线框"和"一整块板"挡在外面。
    ['solid',0.8, v=>band(v,0.35,0.85,0.15)],
    // 触点：猩猩式 3~4 个（两只手 + 两只脚），竹竿式 2 个。四足是 4 个 ——
    // 上限卡 3.5 就是把马 / 多足挡在外面的那一条。
    ['contacts',1.2, v=>band(v,1.5,3.5,1.0)],
    ['side',0.8, v=>band(v,0,0.8,0.2)],
    // 链的数量：竹竿式 4~5 条；猩猩式两条巨臂并进了身子的墨里，只剩 1~2 条。
    // 马 / 多足是 6~10 条（四条腿在骨架上还会再裂开）—— 它们的 logAspect
    // 也是正的，光看形状分不开，得靠这一条。
    ['limbs',2.2, v=>band(v,0.5,6.0,1.5)],
    ['limbMax',0.6, v=>band(v,0.3,1.0,0.2)],
    ['down',0.6, v=>band(v,0.2,1.0,0.25)],
    // `logAspect` 只说明"包围盒横过来了"，它不知道**是谁**把盒子撑横的。
    // 一条细杆小人举着一把大剑，盒子同样横（实测 07_持械形 -0.075），
    // 于是被这条 4 分权重的规则整个吃掉。
    //
    // 试过 `rect`（墨/包围盒）和 `limbMean`（平均肢体长/对角线），都不行 ——
    // 合成的长臂形是"火柴人 + 两条横伸的长臂"，盒子本来就空（rect 0.265），
    // 比持械形的 0.335 还低，拿它当判据会把这一类自己判死。
    //
    // 真正干净的是 `sym`：**长臂形是左右对称的**（合成 1.000、手绘 0.756），
    // 持械形一只手举着大剑、另一只手空着，镜像重叠率掉到 0.117 / 0.169。
    // 下限 0.55 而不是 0.5：侧着画的马（0.471）会从下沿蹭进来，
    // 把 horse 顶掉（实测 0.820 vs 0.811，靠浮点误差定胜负）。
    ['sym',2.4, v=>band(v,0.55,1.0,0.1)],
    // 长臂形是"有腿的"（合成 0.350、手绘 0.553）；罐子/圆柱形那两只小疙瘩
    // 只占身高 0.119，裆几乎贴着地。没有这条，圆柱形在 logAspect 上
    // 完美落在上面那条 band 里（0.014），两项都顶到 1.000，靠列表顺序定胜负。
    ['legShare',2.0, v=>band(v,0.25,1.0,0.12)],
  ],
  human: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    // contacts 权重 1.6 → 2.2：人形是**两条腿**，落地应该是 2 个触点。
    // 独腿的东西（持械形、单腿站着的角色）在这条上会掉到 0.54，
    // 权重太低就压不住，人形会把它们全吃掉。
    ['contacts',2.2, v=>gauss(v,2,0.9)],
    ['limbs',2.2, v=>gauss(v,4,1.5)],
    // 上限 -0.15 → -0.1，下限 -0.9 → -0.55：**腿占身高六成以上就是长腿形**，
    // 人形不该把 -0.66 那种瘦高个儿也算满分（实测长腿形就是这么被人形吃掉的）。
    ['logAspect',1.8, v=>band(v,-0.55,-0.1,0.15)],
    ['down',1.4, v=>band(v,0.3,0.8,0.2)],
    // side 权重 1.4 → 0.6：手举起来的长腿形 side 也有 0.67，这一条区分不了
    // 人形和长腿形，权重高了反而把人形抬到长腿形头上。
    ['side',0.6, v=>band(v,0.15,0.7,0.2)],
    ['limbMax',1.2, v=>band(v,0.24,0.56,0.12)],
    // 人形的手垂在身侧、腿长占身高四成出头 —— 和长腿形（腿占一半以上）
    // 只有这一条干净的差别。`up` 换掉了，理由见 longleg 那条注释。
    ['legShare',3.0, v=>band(v,0.05,0.45,0.12)],
    ['topHeavy',0.8, v=>band(v,-0.2,0.22,0.15)],
    // 人形是左右对称的（合成 1.000、手绘 0.486）。
    // 持械形只有 0.169 —— 一只手举着武器、另一只手空着，是它最硬的差别。
    ['sym',1.6, v=>band(v,0.35,1.0,0.12)],
  ],
  wing: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    ['sym',3.0, v=>band(v,0.82,1.0,0.1)],
    ['side',2.0, v=>band(v,0.5,1.0,0.2)],
    ['rect',2.0, v=>band(v,0.25,0.62,0.12)],
    ['solid',1.2, v=>band(v,0.85,1.0,0.08)],
    // 翅膀是两片实心大板，骨架末端链数量没有意义（三角形轮廓必然长毛刺）
    ['circ',1.4, v=>band(v,0.45,0.85,0.15)],
    ['logAspect',1.2, v=>band(v,-0.2,0.7,0.2)],
    ['contacts',1.2, v=>gauss(v,1,0.8)],
  ],
  slime: [
    ['contacts',2.2, v=>gauss(v,1,0.6)],
    ['holes',1.2, v=>gauss(v,0,0.7)],
    ['topHeavy',2.2, v=>band(v,0.1,0.45,0.12)],
    ['rect',2.2, v=>band(v,0.6,1.0,0.12)],
    ['solid',1.4, v=>band(v,0.88,1.0,0.07)],
    ['logAspect',1.4, v=>band(v,-0.3,0.75,0.2)],
    ['circ',1.0, v=>band(v,0.45,0.88,0.15)],
    ['limbs',1.0, v=>gauss(v,0.5,1.2)],
  ],
  head: [
    ['contacts',2.0, v=>gauss(v,1,0.6)],
    ['holes',1.2, v=>gauss(v,0,0.7)],
    ['topHeavy',2.0, v=>band(v,-0.4,-0.03,0.12)],
    ['circ',1.6, v=>band(v,0.5,0.95,0.15)],
    ['logAspect',1.6, v=>band(v,-0.35,0.3,0.15)],
    ['rect',1.2, v=>band(v,0.55,0.95,0.13)],
    ['limbs',1.0, v=>gauss(v,0.5,1.0)],
  ],
  worm: [
    ['holes',1.2, v=>gauss(v,0,0.75)],
    ['tort',3.0, v=>band(v,1.2,2.6,0.18)],
    ['limbs',1.4, v=>gauss(v,2,1.0)],
    ['logAspect',1.6, v=>band(v,0.5,1.6,0.2)],
    ['uniform',1.8, v=>band(v,0.6,1.0,0.13)],
    ['limbMax',1.0, v=>band(v,0.1,0.62,0.14)],
    ['side',1.0, v=>band(v,0.55,1.0,0.2)],
  ],
  multileg: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    // 下限抬到 8：蛙形是「身子 + 4 条腿」，细化后 limbs 正好也是 8，
    // 光看肢体数分不开，所以下面再加一条接触点数。
    ['limbs',3.6, v=>band(v,8,16,1.0)],
    // 多足落地的是很多只脚（蜘蛛 8 只、蜈蚣十几只），蛙只有 4 只。
    ['contacts',2.2, v=>band(v,6.5,20,1.0)],
    ['logAspect',0.8, v=>gauss(v,0.1,0.6)],
    ['sym',0.6, v=>band(v,0.5,1.0,0.2)],
  ],
  weapon: [
    ['holes',1.4, v=>gauss(v,0,0.75)],
    // limbs 从 gauss(2.5,0.9) 放宽到 gauss(3.2,1.2)：独腿持械形的骨架是
    // 「头 + 独腿 + 持械臂」三条主链，器械轮廓还会多算一条，实测 4 条。
    // 卡 2.5 的话这一项只给 0.25，weapon 被自己的人形亲戚压死。
    ['limbs',1.8, v=>gauss(v,3.2,1.2)],
    ['limbSpread',2.6, v=>band(v,1.5,4.0,0.25)],
    ['solid',1.4, v=>band(v,0.4,0.86,0.14)],
    ['limbMax',1.2, v=>band(v,0.35,0.8,0.15)],
    // 持械形是**独腿**的（原型雪松老师：一根杆撑着身子，一只手举大锤）。
    // `contacts`（落地触点段数）就是它和人形最硬的结构差异 ——
    // 独腿 1 个、人两条腿 2 个。原来这条权重只有 1.0、期望还是 1.5
    // （等于"1 个 2 个都行"），等于把这唯一的辨识点让掉了。
    //
    // 但 07 那张是**两条腿分开站**的弓步（腿一左一右撑开），contacts=2。
    // gauss(1,0.5) 在这里只给 0.135，3.2 分权重等于全丢 —— 现在改成
    // band(1,2.5)，独腿、分腿两种画法都满分，只把"四条腿落地"挡在外面。
    ['contacts',3.2, v=>band(v,1,2.5,0.8)],
    // 一只手举着武器、另一只手空着 —— **一定左右不对称**。
    // 合成 0.117、手绘 0.169；同一批 biped 里对称的那些都在 0.48 以上。
    ['sym',2.0, v=>band(v,0,0.4,0.12)],
  ],
  // 精灵形：短手短腿的小可爱，统一放滑板上。
  // 规则故意放得宽 —— 它本质是"认不出来"的兜底类，
  // 真正起作用的是 classify() 末尾的低分兜底，不是这里的特征。
  sprite: [
    ['limbs',1.6, v=>gauss(v,2,1.6)],
    ['limbMax',1.8, v=>band(v,0.05,0.32,0.12)],
    ['holes',1.2, v=>gauss(v,0,0.9)],
    ['solid',1.4, v=>band(v,0.4,0.9,0.16)],
    ['logAspect',1.2, v=>band(v,-0.5,0.75,0.25)],
    ['contacts',1.0, v=>gauss(v,1,1.2)],
  ],
};

const NORM = {
  holes:2, logAspect:0.5, circ:0.2, solid:0.15, rect:0.15, sym:0.12,
  tort:0.4, uniform:0.3, limbs:3, limbMax:0.2, limbSpread:0.6,
  down:0.4, side:0.4, lobes:2, topHeavy:0.3, elong:0.5, bigHole:0.3,
  legShare:0.4
};

let MEM: any[] = [];

function featDist(a,b){
  let s = 0, n = 0;
  for (const k in NORM){
    const x = a[k]||0, y = b[k]||0;
    const d = (x-y)/NORM[k];
    s += d*d; n++;
  }
  return Math.sqrt(s/n);
}

function classify(F){
  const out = [];
  for (const c of CLASSES){
    const rules = RULES[c.id];
    let sw = 0, sv = 0;
    const detail = [];
    for (const [k, w, fn] of rules){
      const v = F[k] === undefined ? 0 : F[k];
      const s = fn(v);
      sw += w; sv += w*s;
      detail.push({k, w, v, s, contrib:w*s});
    }
    let score = sw ? sv/sw : 0;
    // 记忆微调
    let memNote = null;
    for (const m of MEM){
      if (m.label !== c.id) continue;
      const d = featDist(F, m.f);
      if (d < 0.55){
        const boost = 0.30*(1 - d/0.55);
        if (boost > (memNote ? memNote.boost : 0)) memNote = {boost, d};
      }
    }
    if (memNote) score = clamp01(score + memNote.boost);
    detail.sort((a,b)=>b.contrib-a.contrib);
    out.push({id:c.id, name:c.name, score, detail, memNote, f:F});
  }
  out.sort((a,b)=>b.score-a.score);

  // 精灵形是兜底类：它判的不是"像精灵"，而是"谁都不像"。
  // 所以它不参与正常排名 —— 那套宽规则几乎对所有形状都能拿高分，
  // 放在排名里会把正经形态全吃掉。先压到末位，只在兜底时提到第一。
  const sp = out.find(r => r.id === 'sprite');
  if (sp){
    out.splice(out.indexOf(sp), 1);
    out.push(sp);
    // 谁都没把握（最高分不到 0.62）→ 一律做成短手短腿的小可爱放滑板上。
    // 这比硬塞进某个形态再绑一套错骨架要好得多。
    const FALLBACK = 0.62;
    if (out[0].score < FALLBACK){
      sp.score = Math.max(sp.score, out[0].score);
      sp.fallback = true;
      out.pop();
      out.unshift(sp);
    }
  }
  return out;
}


/* =========================================================
   环洞（轮圈）统计
   ---------------------------------------------------------
   原规则表里的 `holes` 是"所有封闭洞"。这在手绘输入上会失真：
   玩家画车是画一个车身轮廓圈 + 四个轮圈，车身内腔也被算成一个洞，
   于是 holes 变成 8 —— wheel4 的 gauss(v,4,1.5) 和 frog 的
   gauss(v,0,0.75) 同时崩掉，两者卡在 77 : 76，谁第一全靠浮点误差。
   同样地，把脑袋画成一个空心圈、眼睛画成小圈，都会凭空多出洞，
   让 human / longleg / frog 这些"holes≈0"的类集体掉分。

   所以 `holes` 应该只数"能当轮子的洞"，判据是形状 + 位置：
     · 包围盒接近正方（细缝、月牙不算）
     · 填充率够高（里面是空的一块，不是一条缝）
     · 面积占比 0.35%~45%（太大是车身内腔，太小是噪点）
     · 落在整个墨迹的下 58%（轮子永远在下半身，眼睛在头上）
   规则表本身一个字没动，只把这个特征的来源换掉，
   已经跑通的 17 类回归不受影响。
   ========================================================= */
export interface 轮圈 {
  /** 圆心（像素坐标，y 向下） */
  cx: number;
  cy: number;
  /** 内孔半径（像素） */
  r: number;
  面积: number;
}

/**
 * 找轮圈：把画出来的封闭圆环找出来（轮心 + 内孔半径）。
 * 分类用它数轮子；绘画角色用它把轮子骨对准真正的轮心 ——
 * 骨对准了，轮子转起来才是在原地转，不会把车身拧成麻花。
 */
export function 找轮圈(m0: Uint8Array, W: number, H: number): 轮圈[] {
  const bg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) bg[i] = m0[i] ? 0 : 1;
  const { comps } = labelComponents(bg, W, H);
  let by0 = H, by1 = -1, ink = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m0[i]) continue;
    const y = (i / W) | 0;
    if (y < by0) by0 = y;
    if (y > by1) by1 = y;
    ink++;
  }
  const 高 = Math.max(1, by1 - by0 + 1);
  const 最远 = Math.max(4, 高 * 0.5);
  const 候选: 轮圈[] = [];
  for (const px of comps as any[]) {
    let 贴边 = false, 和Y = 0, 和X = 0;
    let hx0 = W, hx1 = -1, hy0 = H, hy1 = -1;
    for (const i of px as number[]) {
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) 贴边 = true;
      和Y += y;
      和X += x;
      if (x < hx0) hx0 = x;
      if (x > hx1) hx1 = x;
      if (y < hy0) hy0 = y;
      if (y > hy1) hy1 = y;
    }
    if (贴边) continue;
    const 面积 = px.length;
    const 占比 = 面积 / Math.max(1, ink);
    // 上限原来是 0.45，把"细线画大轮"整类都筛掉了：
    // 轮子画得大（r≈38）、笔画只有 9px 时，洞面积比环的墨迹还大 ——
    // 占比能到 0.55。手绘大轮本来就长这样，放到 0.65。
    // 车身内腔那种大空腔仍然拦得住（它的 asp / 填充率过不了下面两条）。
    if (占比 < 0.0035 || 占比 > 0.65) continue;
    const bw = hx1 - hx0 + 1, bh = hy1 - hy0 + 1;
    const asp = bw / bh;
    if (asp < 0.6 || asp > 1.7) continue;
    if (面积 / (bw * bh) < 0.55) continue;
    if ((和Y / 面积 - by0) / 高 < 0.42) continue;   // 偏上的当眼睛/装饰，不当轮子
    候选.push({ cx: 和X / 面积, cy: 和Y / 面积, r: (bw + bh) / 4, 面积 });
  }
  // 轮子应该一样大：按面积聚成几档，取成员最多的那一档。
  // 车身和轮子之间那块月牙空腔面积往往是轮子内孔的两三倍，
  // 会被这一步单独甩出去。手绘四个轮子大小不一时，留最大的那档。
  候选.sort((a, b) => b.面积 - a.面积);
  // 容差放到 2.2 倍：3/4 视角的车，后排轮子本来就画得比前排小，
  // 按 1.5 倍卡会把后排整个甩掉，只剩两个轮子。
  let 最佳组: 轮圈[] = [];
  for (const 头 of 候选) {
    const 组 = 候选.filter((o) => o.面积 <= 头.面积 * 2.2 && o.面积 >= 头.面积 / 2.2);
    if (组.length > 最佳组.length) 最佳组 = 组;
  }
  // 车最多四个轮子；多出来的都是轮子与车身之间夹出来的碎空腔
  return 最佳组.slice(0, 4).sort((a, b) => a.cx - b.cx);
}

function 环洞统计(m0: Uint8Array, W: number, H: number) {
  return { 数: 找轮圈(m0, W, H).length };
}

/**
 * 找底部触点：车轮一定是最下面那几坨墨。
 *
 * 逐列取最低的墨点，比全局最低点高不超过 10% 画幅的列算"落地"，
 * 连起来就是一个个轮子。跟玩家把轮子画成空心圈、实心圆还是乱涂一团
 * 都没关系 —— 这也是为什么不能靠"轮圈里的孔"来找轮子：
 * 12px 的粗笔触 + 下采样会把那个小孔糊死，能找到的只剩车身与轮子之间的缝隙。
 */
export function 找底触点(掩码: Uint8Array, S: number) {
  const 底 = new Int32Array(S).fill(-1);
  for (let x = 0; x < S; x++) {
    for (let y = S - 1; y >= 0; y--) {
      if (掩码[y * S + x]) {
        底[x] = y;
        break;
      }
    }
  }
  let 最低 = -1;
  for (let x = 0; x < S; x++) if (底[x] > 最低) 最低 = 底[x];
  if (最低 < 0) return [] as { x0: number; x1: number; 底Y: number; 心X: number }[];
  const 阈 = 最低 - Math.max(3, Math.round(S * 0.1));
  const 段们: { x0: number; x1: number; 底Y: number; 心X: number }[] = [];
  let 起 = -1;
  for (let x = 0; x <= S; x++) {
    const 落 = x < S && 底[x] >= 阈;
    if (落 && 起 < 0) 起 = x;
    if (!落 && 起 >= 0) {
      段们.push({ x0: 起, x1: x - 1, 底Y: 最低, 心X: (起 + x - 1) / 2 });
      起 = -1;
    }
  }
  // 太窄的是噪点或者单根线条，当不了轮子
  return 段们.filter((s) => s.x1 - s.x0 + 1 >= S * 0.04);
}


/* =========================================================
   对外接口：掩码 → 17 类排名
   ========================================================= */
export interface 形态打分 {
  id: string;
  name: string;
  score: number;
  fallback?: boolean;
  /** 特征向量，调试用（`npm run check:ink -- --特征` 会打出来） */
  f?: Record<string, number>;
}

export function 识别形态(m0: Uint8Array, W: number, H: number): 形态打分[] {
  const holeAreas = countHoles(m0, W, H);
  const mm = dilate(dilate(m0, W, H), W, H);
  const out = floodOutside(mm, W, H);
  const inner = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) inner[i] = !out[i] && !mm[i] ? 1 : 0;
  const fill = dilate(dilate(inner, W, H), W, H);
  const filled = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) filled[i] = m0[i] || fill[i] ? 1 : 0;

  const { comps } = labelComponents(filled, W, H);
  comps.sort((p: any, q: any) => q.length - p.length);
  if (!comps.length) return [];
  const main = new Uint8Array(W * H);
  const parts = comps.filter((c: any) => c.length >= comps[0].length * 0.04);
  for (const c of parts) for (const i of c) main[i] = 1;

  let bx0 = W, by0 = H, bx1 = -1, by1 = -1, sx = 0, sy = 0, area = 0;
  for (let i = 0; i < W * H; i++) {
    if (!main[i]) continue;
    const x = i % W, y = (i / W) | 0;
    if (x < bx0) bx0 = x;
    if (x > bx1) bx1 = x;
    if (y < by0) by0 = y;
    if (y > by1) by1 = y;
    sx += x; sy += y; area++;
  }
  if (!area) return [];
  const cx = sx / area, cy = sy / area;
  const dist = distanceTransform(main, W, H);
  const sk = thin(main, W, H);
  // 蒙版分成好几块时（手臂和身子之间留缝的画法），骨架也是好几截，
  // 从重心 BFS 建树够不着其他几截 —— 先接起来再建树
  接骨架(sk, W, H);
  const tree = skeletonTree(sk, dist, W, H, cx, cy);
  const F = computeFeatures({ W, H, main, dist, tree, bx0, by0, bx1, by1, holeAreas, cx, cy, compCount: parts.length, m0 });
  // holes 换成"环洞数"：车身内腔、空心头、眼睛圈都不算轮子
  const 环数 = 环洞统计(m0, W, H).数;
  F.holes = 环数;
  const 排名 = classify(F) as 形态打分[];
  // 画了闭环圆环 = 画了轮子。环是轮式最硬的证据：
  // 3/4 视角的机动车只有前排两个轮子踩地，contacts 只有 2，
  // 光靠规则表会被判成摩托/双轮。所以环数够就直接定档。
  const 抬到第一 = (id: string) => {
    const i = 排名.findIndex((r) => r.id === id);
    if (i <= 0) return;
    const 项 = 排名.splice(i, 1)[0];
    项.score = Math.max(项.score, 0.88);
    排名.unshift(项);
  };
  if (环数 >= 3) 抬到第一('wheel4');
  else if (环数 === 2) {
    // 两个环不一定是两个轮子：机动车画的是"一个车身框 + 一个车窗"，
    // 轮子涂成实心圆没有孔，环数也是 2。这时候靠底部触点分：
    // 数一数最下面有几坨墨，三个以上就说明画了不止两个轮子。
    const 底段 = W === H ? 找底触点(m0, W).length : 0;
    if (底段 >= 3) {
      抬到第一('wheel4');
    } else {
      const 轮2 = 排名.find((r) => r.id === 'wheel2');
      const 摩托 = 排名.find((r) => r.id === 'moto');
      if ((摩托?.score ?? 0) > (轮2?.score ?? 0)) 抬到第一('moto');
      else 抬到第一('wheel2');
    }
  }
  return 排名;
}

/** 形态 → 骨架家族 + 轮数（绘画角色绑骨架时用） */
export const 形态家族: Record<string, { 家族: 'biped' | 'quad' | 'wheel' | 'blob'; 轮数?: number }> = {
  human: { 家族: 'biped' },
  longleg: { 家族: 'biped' },
  longarm: { 家族: 'biped' },
  weapon: { 家族: 'biped' },
  sprite: { 家族: 'biped' },
  frog: { 家族: 'quad' },
  horse: { 家族: 'quad' },
  multileg: { 家族: 'quad' },
  worm: { 家族: 'quad' },
  wheel4: { 家族: 'wheel', 轮数: 4 },
  wheel2: { 家族: 'wheel', 轮数: 2 },
  moto: { 家族: 'wheel', 轮数: 2 },
  sphere: { 家族: 'blob' },
  slime: { 家族: 'blob' },
  head: { 家族: 'blob' },
  cylinder: { 家族: 'blob' },
  wing: { 家族: 'blob' },
};

export function 取形态名(id: string): string {
  return CLASSES.find((c) => c.id === id)?.name ?? id;
}

export function 形态清单() {
  return CLASSES.map((c) => ({ ...c, ...(形态家族[c.id] ?? { 家族: 'blob' as const }) }));
}
