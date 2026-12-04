import * as THREE from 'three';
import { 原始黑猫模型六十四进制 } from './blackCatTripoBytes.ts';

export const 黑猫模型基准缩放 = 2.15;

export interface 黑猫骨骼节点定义 {
  名称: string;
  父下标: number;
  世界位: [number, number, number];
}

// 基于网格真实解剖位置与关节环带定位的 23 节完整猫科骨架（原始归一化坐标）
export const 黑猫骨骼定义列表: 黑猫骨骼节点定义[] = [
  { 名称: '盆骨', 父下标: -1, 世界位: [0.0, 0.260, -0.020] },     // 0
  { 名称: '腰骨', 父下标: 0, 世界位: [0.0, 0.345, -0.015] },      // 1
  { 名称: '胸骨', 父下标: 1, 世界位: [0.0, 0.435, -0.010] },      // 2
  { 名称: '颈骨', 父下标: 2, 世界位: [0.0, 0.520, 0.000] },       // 3
  { 名称: '头骨', 父下标: 3, 世界位: [0.0, 0.555, 0.010] },       // 4
  { 名称: '左耳骨', 父下标: 4, 世界位: [0.066, 0.692, 0.016] },   // 5
  { 名称: '右耳骨', 父下标: 4, 世界位: [-0.066, 0.692, 0.016] },  // 6
  { 名称: '左肩骨', 父下标: 2, 世界位: [0.125, 0.503, -0.020] },  // 7
  { 名称: '左肘骨', 父下标: 7, 世界位: [0.295, 0.505, -0.020] },  // 8
  { 名称: '左腕骨', 父下标: 8, 世界位: [0.425, 0.500, -0.012] },  // 9
  { 名称: '右肩骨', 父下标: 2, 世界位: [-0.125, 0.503, -0.020] }, // 10
  { 名称: '右肘骨', 父下标: 10, 世界位: [-0.295, 0.505, -0.020] },// 11
  { 名称: '右腕骨', 父下标: 11, 世界位: [-0.425, 0.500, -0.012] },// 12
  { 名称: '左髋骨', 父下标: 0, 世界位: [0.072, 0.235, -0.020] },  // 13
  { 名称: '左膝骨', 父下标: 13, 世界位: [0.070, 0.140, -0.002] }, // 14
  { 名称: '左踝骨', 父下标: 14, 世界位: [0.072, 0.055, -0.010] }, // 15
  { 名称: '右髋骨', 父下标: 0, 世界位: [-0.072, 0.235, -0.020] }, // 16
  { 名称: '右膝骨', 父下标: 16, 世界位: [-0.070, 0.140, -0.002] },// 17
  { 名称: '右踝骨', 父下标: 17, 世界位: [-0.072, 0.055, -0.010] },// 18
  { 名称: '尾1骨', 父下标: 0, 世界位: [0.000, 0.290, -0.145] },  // 19
  { 名称: '尾2骨', 父下标: 19, 世界位: [-0.020, 0.215, -0.350] }, // 20
  { 名称: '尾3骨', 父下标: 20, 世界位: [-0.090, 0.180, -0.510] }, // 21
  { 名称: '尾4骨', 父下标: 21, 世界位: [-0.178, 0.185, -0.635] }, // 22
];

export interface 黑猫网格解析数据 {
  位置: Float32Array;
  法线: Float32Array;
  UV: Float32Array;
  索引: Uint16Array;
  骨索引: Uint16Array;
  骨权重: Float32Array;
  贴图网址: string;
  顶点数: number;
}

let _缓存数据: 黑猫网格解析数据 | null = null;
let _缓存贴图图片: HTMLImageElement | null = null;

function 解码二进制(b64Str: string): Uint8Array {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(b64Str, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binStr = atob(b64Str);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function 编码六十四进制(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binStr = '';
  const 块 = 0x8000;
  for (let i = 0; i < bytes.length; i += 块) {
    binStr += String.fromCharCode(...bytes.subarray(i, i + 块));
  }
  return btoa(binStr);
}

function 平滑插值(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function 写入四权重(
  骨索引: Uint16Array,
  骨权重: Float32Array,
  vIdx: number,
  贡献表: [number, number][]
) {
  const 合并 = new Map<number, number>();
  for (const [b, w] of 贡献表) {
    if (w <= 1e-5) continue;
    合并.set(b, (合并.get(b) || 0) + w);
  }
  const 排序 = Array.from(合并.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  if (排序.length === 0) {
    排序.push([0, 1]);
  }
  let 总重 = 0;
  for (const [, w] of 排序) 总重 += w;
  const base = vIdx * 4;
  for (let k = 0; k < 4; k++) {
    if (k < 排序.length && 总重 > 1e-6) {
      骨索引[base + k] = 排序[k][0];
      骨权重[base + k] = 排序[k][1] / 总重;
    } else {
      骨索引[base + k] = 0;
      骨权重[base + k] = 0;
    }
  }
}

export function 获取黑猫模型数据(): 黑猫网格解析数据 {
  if (_缓存数据) return _缓存数据;

  const bytes = 解码二进制(原始黑猫模型六十四进制);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLen = dv.getUint32(12, true);
  const jsonBytes = bytes.subarray(20, 20 + jsonLen);
  const gltf = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));

  const binHeader = 20 + jsonLen;
  const binLen = dv.getUint32(binHeader, true);
  const binStart = binHeader + 8;
  const binDv = new DataView(bytes.buffer, bytes.byteOffset + binStart, binLen);

  const prim = gltf.meshes[0].primitives[0];
  const posAcc = gltf.accessors[prim.attributes.POSITION];
  const nrmAcc = gltf.accessors[prim.attributes.NORMAL];
  const uvAcc = gltf.accessors[prim.attributes.TEXCOORD_0];
  const idxAcc = gltf.accessors[prim.indices];

  const getOff = (acc: { bufferView: number; byteOffset?: number }) =>
    (gltf.bufferViews[acc.bufferView].byteOffset || 0) + (acc.byteOffset || 0);

  const 顶点数: number = posAcc.count;
  const posOff = getOff(posAcc);
  const nrmOff = getOff(nrmAcc);
  const uvOff = getOff(uvAcc);
  const idxOff = getOff(idxAcc);

  const 位置 = new Float32Array(顶点数 * 3);
  const 法线 = new Float32Array(顶点数 * 3);
  const UV = new Float32Array(顶点数 * 2);
  const 索引 = new Uint16Array(idxAcc.count);

  const minRawY = -0.391628;
  const centerRawX = 0.285;

  for (let i = 0; i < 顶点数; i++) {
    const rx = binDv.getFloat32(posOff + i * 12, true);
    const ry = binDv.getFloat32(posOff + i * 12 + 4, true);
    const rz = binDv.getFloat32(posOff + i * 12 + 8, true);
    位置[i * 3] = -rz;
    位置[i * 3 + 1] = ry - minRawY;
    位置[i * 3 + 2] = rx - centerRawX;

    const rnx = binDv.getFloat32(nrmOff + i * 12, true);
    const rny = binDv.getFloat32(nrmOff + i * 12 + 4, true);
    const rnz = binDv.getFloat32(nrmOff + i * 12 + 8, true);
    法线[i * 3] = -rnz;
    法线[i * 3 + 1] = rny;
    法线[i * 3 + 2] = rnx;

    UV[i * 2] = binDv.getFloat32(uvOff + i * 8, true);
    UV[i * 2 + 1] = binDv.getFloat32(uvOff + i * 8 + 4, true);
  }

  for (let i = 0; i < idxAcc.count; i++) {
    索引[i] = binDv.getUint16(idxOff + i * 2, true);
  }

  // 焊接重合缝隙顶点，建立真表面拓扑连通图，彻底杜绝四肢与躯干、左右腿串权重
  const 坐标建表 = new Map<string, number>();
  const 顶点到焊点 = new Int32Array(顶点数);
  const 焊点坐标: [number, number, number][] = [];
  for (let i = 0; i < 顶点数; i++) {
    const x = 位置[i * 3];
    const y = 位置[i * 3 + 1];
    const z = 位置[i * 3 + 2];
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let wid = 坐标建表.get(key);
    if (wid === undefined) {
      wid = 焊点坐标.length;
      坐标建表.set(key, wid);
      焊点坐标.push([x, y, z]);
    }
    顶点到焊点[i] = wid;
  }

  const 焊点数 = 焊点坐标.length;
  const 邻接: number[][] = Array.from({ length: 焊点数 }, () => []);
  for (let i = 0; i < 索引.length; i += 3) {
    const a = 顶点到焊点[索引[i]];
    const b = 顶点到焊点[索引[i + 1]];
    const c = 顶点到焊点[索引[i + 2]];
    if (!邻接[a].includes(b)) 邻接[a].push(b);
    if (!邻接[a].includes(c)) 邻接[a].push(c);
    if (!邻接[b].includes(a)) 邻接[b].push(a);
    if (!邻接[b].includes(c)) 邻接[b].push(c);
    if (!邻接[c].includes(a)) 邻接[c].push(a);
    if (!邻接[c].includes(b)) 邻接[c].push(b);
  }

  const 所属块 = new Int32Array(焊点数).fill(-1);
  const 连通块: number[][] = [];
  for (let i = 0; i < 焊点数; i++) {
    if (所属块[i] !== -1) continue;
    const cid = 连通块.length;
    const q = [i];
    所属块[i] = cid;
    for (let k = 0; k < q.length; k++) {
      for (const nxt of 邻接[q[k]]) {
        if (所属块[nxt] === -1) {
          所属块[nxt] = cid;
          q.push(nxt);
        }
      }
    }
    连通块.push(q);
  }

  let 主体块 = 0;
  for (let i = 1; i < 连通块.length; i++) {
    if (连通块[i].length > 连通块[主体块].length) 主体块 = i;
  }

  type 块类型 =
    | '主体'
    | '尾巴'
    | '尾环'
    | '左爪'
    | '右爪'
    | '左耳饰'
    | '右耳饰'
    | '胡须'
    | '围脖'
    | '胯包'
    | '腰带';

  const 块分类: 块类型[] = new Array(连通块.length);
  for (let cid = 0; cid < 连通块.length; cid++) {
    if (cid === 主体块) {
      块分类[cid] = '主体';
      continue;
    }
    let minX = 9, maxX = -9, minY = 9, maxY = -9, minZ = 9, maxZ = -9;
    for (const wid of 连通块[cid]) {
      const [x, y, z] = 焊点坐标[wid];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    if (minZ < -0.50) 块分类[cid] = '尾巴';
    else if (maxZ < -0.35) 块分类[cid] = '尾环';
    else if (maxY < 0.04) 块分类[cid] = minX > 0 ? '左爪' : '右爪';
    else if (minY > 0.65 && maxX < -0.08) 块分类[cid] = '右耳饰';
    else if (minY > 0.65 && minX > 0.08) 块分类[cid] = '左耳饰';
    else if (minZ > 0.10 && minY > 0.55) 块分类[cid] = '胡须';
    else if (minY > 0.48 && maxY < 0.58) 块分类[cid] = '围脖';
    else if (minZ < -0.14 && maxY < 0.40) 块分类[cid] = '胯包';
    else 块分类[cid] = '腰带';
  }

  // 从手腕沿手臂网格做连通搜索，精确圈定左右手臂顶点，不会误伤猫脸腮毛
  const 臂归属 = new Int8Array(焊点数);
  for (const side of [1, -1]) {
    const q: number[] = [];
    for (const wid of 连通块[主体块]) {
      const [x, y] = 焊点坐标[wid];
      if (x * side > 0.44 && y > 0.44 && y < 0.56) {
        臂归属[wid] = side;
        q.push(wid);
      }
    }
    for (let k = 0; k < q.length; k++) {
      const u = q[k];
      for (const v of 邻接[u]) {
        if (臂归属[v] !== 0) continue;
        const [vx, vy] = 焊点坐标[v];
        if (vx * side > 0.118 && vy >= 0.45 && vy <= 0.545) {
          臂归属[v] = side;
          q.push(v);
        }
      }
    }
  }

  const 骨索引 = new Uint16Array(顶点数 * 4);
  const 骨权重 = new Float32Array(顶点数 * 4);

  const 算尾巴权重 = (z: number): [number, number][] => {
    if (z >= -0.145) {
      const t = 平滑插值(-0.08, -0.145, z);
      return [[0, 1 - t * 0.7], [19, t * 0.7]];
    }
    if (z >= -0.350) {
      const t = 平滑插值(-0.145, -0.350, z);
      const rootMix = (1 - t) * (1 - 平滑插值(-0.145, -0.22, z)) * 0.3;
      return [[0, rootMix], [19, (1 - t) * (1 - rootMix)], [20, t]];
    }
    if (z >= -0.510) {
      const t = 平滑插值(-0.350, -0.510, z);
      return [[20, 1 - t], [21, t]];
    }
    const t = 平滑插值(-0.510, -0.635, z);
    return [[21, 1 - t], [22, t]];
  };

  for (let i = 0; i < 顶点数; i++) {
    const wid = 顶点到焊点[i];
    const x = 位置[i * 3];
    const y = 位置[i * 3 + 1];
    const z = 位置[i * 3 + 2];
    const cat = 块分类[所属块[wid]];

    if (cat === '尾巴' || cat === '尾环') {
      写入四权重(骨索引, 骨权重, i, 算尾巴权重(z));
      continue;
    }
    if (cat === '胯包') {
      写入四权重(骨索引, 骨权重, i, [[0, 1]]);
      continue;
    }
    if (cat === '腰带') {
      const t = 平滑插值(0.295, 0.335, y) * 0.45;
      写入四权重(骨索引, 骨权重, i, [[0, 1 - t], [1, t]]);
      continue;
    }
    if (cat === '围脖') {
      const t = 平滑插值(0.505, 0.545, y);
      写入四权重(骨索引, 骨权重, i, [[2, 1 - t], [3, t]]);
      continue;
    }
    if (cat === '左耳饰') {
      写入四权重(骨索引, 骨权重, i, [[5, 1]]);
      continue;
    }
    if (cat === '右耳饰') {
      写入四权重(骨索引, 骨权重, i, [[6, 1]]);
      continue;
    }
    if (cat === '胡须') {
      写入四权重(骨索引, 骨权重, i, [[4, 1]]);
      continue;
    }
    if (cat === '左爪') {
      写入四权重(骨索引, 骨权重, i, [[15, 1]]);
      continue;
    }
    if (cat === '右爪') {
      写入四权重(骨索引, 骨权重, i, [[18, 1]]);
      continue;
    }

    const arm = 臂归属[wid];
    if (arm !== 0) {
      const ax = Math.abs(x);
      const bShoulder = arm > 0 ? 7 : 10;
      const bElbow = arm > 0 ? 8 : 11;
      const bWrist = arm > 0 ? 9 : 12;
      if (ax < 0.165) {
        const t = 平滑插值(0.118, 0.165, ax);
        写入四权重(骨索引, 骨权重, i, [[2, 1 - t], [bShoulder, t]]);
      } else if (ax < 0.265) {
        写入四权重(骨索引, 骨权重, i, [[bShoulder, 1]]);
      } else if (ax < 0.325) {
        const t = 平滑插值(0.265, 0.325, ax);
        写入四权重(骨索引, 骨权重, i, [[bShoulder, 1 - t], [bElbow, t]]);
      } else if (ax < 0.400) {
        写入四权重(骨索引, 骨权重, i, [[bElbow, 1]]);
      } else if (ax < 0.445) {
        const t = 平滑插值(0.400, 0.445, ax);
        写入四权重(骨索引, 骨权重, i, [[bElbow, 1 - t], [bWrist, t]]);
      } else {
        写入四权重(骨索引, 骨权重, i, [[bWrist, 1]]);
      }
      continue;
    }

    if (y < 0.245) {
      const isLeft = x >= 0;
      const bHip = isLeft ? 13 : 16;
      const bKnee = isLeft ? 14 : 17;
      const bAnkle = isLeft ? 15 : 18;
      const 裆部软化 =
        y > 0.185
          ? (1 - 平滑插值(0.0, 0.055, Math.abs(x))) * 平滑插值(0.185, 0.235, y) * 0.75
          : 0;

      if (y <= 0.038) {
        写入四权重(骨索引, 骨权重, i, [[bAnkle, 1]]);
      } else if (y < 0.072) {
        const t = 平滑插值(0.038, 0.072, y);
        写入四权重(骨索引, 骨权重, i, [[bAnkle, 1 - t], [bKnee, t]]);
      } else if (y < 0.115) {
        写入四权重(骨索引, 骨权重, i, [[bKnee, 1]]);
      } else if (y < 0.165) {
        const t = 平滑插值(0.115, 0.165, y);
        写入四权重(骨索引, 骨权重, i, [[bKnee, 1 - t], [bHip, t]]);
      } else if (y < 0.205) {
        写入四权重(骨索引, 骨权重, i, [[bHip, 1 - 裆部软化], [0, 裆部软化]]);
      } else {
        const t = Math.max(裆部软化, 平滑插值(0.205, 0.245, y));
        写入四权重(骨索引, 骨权重, i, [[bHip, 1 - t], [0, t]]);
      }
      continue;
    }

    if (y > 0.680 && Math.abs(x) > 0.022) {
      const bEar = x >= 0 ? 5 : 6;
      const t = 平滑插值(0.680, 0.715, y);
      写入四权重(骨索引, 骨权重, i, [[4, 1 - t], [bEar, t]]);
      continue;
    }

    if (y < 0.310) {
      写入四权重(骨索引, 骨权重, i, [[0, 1]]);
    } else if (y < 0.375) {
      const t = 平滑插值(0.310, 0.375, y);
      写入四权重(骨索引, 骨权重, i, [[0, 1 - t], [1, t]]);
    } else if (y < 0.455) {
      const t = 平滑插值(0.375, 0.455, y);
      写入四权重(骨索引, 骨权重, i, [[1, 1 - t], [2, t]]);
    } else if (y < 0.505) {
      写入四权重(骨索引, 骨权重, i, [[2, 1]]);
    } else if (y < 0.538) {
      const t = 平滑插值(0.505, 0.538, y);
      写入四权重(骨索引, 骨权重, i, [[2, 1 - t], [3, t]]);
    } else if (y < 0.575) {
      const t = 平滑插值(0.538, 0.575, y);
      写入四权重(骨索引, 骨权重, i, [[3, 1 - t], [4, t]]);
    } else {
      写入四权重(骨索引, 骨权重, i, [[4, 1]]);
    }
  }

  let 贴图网址 = '';
  if (gltf.images && gltf.images[0]) {
    const imgDef = gltf.images[0];
    const bv = gltf.bufferViews[imgDef.bufferView];
    const imgStart = binStart + (bv.byteOffset || 0);
    const imgBytes = bytes.subarray(imgStart, imgStart + bv.byteLength);
    const mime = imgDef.mimeType || 'image/jpeg';
    贴图网址 = `data:${mime};base64,${编码六十四进制(imgBytes)}`;
  }

  _缓存数据 = { 位置, 法线, UV, 索引, 骨索引, 骨权重, 贴图网址, 顶点数 };
  return _缓存数据;
}

export function 创建黑猫贴图(): THREE.Texture | null {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const 数据 = 获取黑猫模型数据();
  if (!数据.贴图网址) return null;

  if (!_缓存贴图图片) {
    _缓存贴图图片 = new Image();
    _缓存贴图图片.src = 数据.贴图网址;
  }

  const tex = new THREE.Texture(_缓存贴图图片);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (_缓存贴图图片.complete) {
    tex.needsUpdate = true;
  } else {
    _缓存贴图图片.addEventListener(
      'load',
      () => {
        tex.needsUpdate = true;
      },
      { once: true }
    );
  }
  return tex;
}
