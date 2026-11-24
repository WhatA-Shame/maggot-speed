import * as THREE from 'three';
import { softDotTexture } from './textures.js';
import { getCharConfig } from './charRegistry.js';

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
varying vec4 vColor;
uniform float uScale;
#include <fog_pars_vertex>
void main() {
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec4 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
  if (gl_FragColor.a < 0.01) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// 通用粒子池
export class Particles {
  constructor(max, additive) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.rgb = new Float32Array(max * 3);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: softDotTexture() }, uScale: { value: 400 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: true,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
  }

  setScale(h) { this.points.material.uniforms.uScale.value = h * 0.9; }

  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a;
    this.rgb[i * 3] = r * r; this.rgb[i * 3 + 1] = g * g; this.rgb[i * 3 + 2] = b * b; // 近似 sRGB→线性
    this.grav[i] = grav; this.drag[i] = drag;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        if (this.size[i] !== 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; dirty = true; }
        continue;
      }
      dirty = true;
      this.life[i] -= dt;
      const k = 1 - Math.max(0, this.life[i]) / this.maxLife[i];
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= dr;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      this.col[i * 4] = this.rgb[i * 3];
      this.col[i * 4 + 1] = this.rgb[i * 3 + 1];
      this.col[i * 4 + 2] = this.rgb[i * 3 + 2];
      this.col[i * 4 + 3] = this.a0[i] * (1 - k) * Math.min(1, k * 8 + 0.2);
    }
    if (!dirty) return;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
}

// 地面摩擦/黏液/爪痕轨迹：支持每个角色独立颜色与宽度的环形缓冲带状网格
export class SkidMarks {
  constructor(maxQuads = 3600) {
    this.max = maxQuads;
    this.pos = new Float32Array(maxQuads * 4 * 3);
    this.alpha = new Float32Array(maxQuads * 4);
    this.color = new Float32Array(maxQuads * 4 * 3);
    const idx = new Uint32Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) {
      const a = q * 4;
      idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], q * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vCol;
        #include <fog_pars_vertex>
        void main(){ vA = alpha; vCol = color; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying float vA; varying vec3 vCol;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(vCol, vA * 0.68);
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.cursor = 0;
    this.last = new Map();
  }

  // key 标识一条独立地面轨迹（按各自脚爪或肚皮触地点单独记录）
  add(key, x, y, z, rx, rz, w, strength, cr = 0.08, cg = 0.08, cb = 0.09) {
    const prev = this.last.get(key);
    const lr = cr * cr, lg = cg * cg, lb = cb * cb;
    let prx = rx, prz = rz;
    if (prev) {
      const dx = x - prev.x, dz = z - prev.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0036 && d2 < 25) {
        const inv = 1 / Math.sqrt(d2);
        prx = -dz * inv;
        prz = dx * inv;
      }
    }
    const cur = { x, y: y + 0.06, z, rx: prx, rz: prz, s: strength, cr: lr, cg: lg, cb: lb };
    if (prev && (x - prev.x) ** 2 + (z - prev.z) ** 2 < 25) {
      const q = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const p = this.pos, o = q * 12;
      const pw = prev.w ?? w;
      p[o] = prev.x - prev.rx * pw; p[o + 1] = prev.y; p[o + 2] = prev.z - prev.rz * pw;
      p[o + 3] = prev.x + prev.rx * pw; p[o + 4] = prev.y; p[o + 5] = prev.z + prev.rz * pw;
      p[o + 6] = x - prx * w; p[o + 7] = cur.y; p[o + 8] = z - prz * w;
      p[o + 9] = x + prx * w; p[o + 10] = cur.y; p[o + 11] = z + prz * w;
      const a = q * 4;
      this.alpha[a] = this.alpha[a + 1] = prev.s ?? strength;
      this.alpha[a + 2] = this.alpha[a + 3] = strength;
      const c = this.color;
      c[o] = c[o + 3] = prev.cr ?? lr;
      c[o + 1] = c[o + 4] = prev.cg ?? lg;
      c[o + 2] = c[o + 5] = prev.cb ?? lb;
      c[o + 6] = c[o + 9] = lr;
      c[o + 7] = c[o + 10] = lg;
      c[o + 8] = c[o + 11] = lb;
      this.dirty = true;
    }
    cur.w = w;
    this.last.set(key, cur);
  }

  cut(key) { this.last.delete(key); }

  update() {
    if (!this.dirty) return;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
    this.dirty = false;
  }

  clear() {
    this.pos.fill(0);
    this.alpha.fill(0);
    this.color.fill(0);
    this.last.clear();
    this.dirty = true;
    this.update();
  }
}

const _poopDummy = new THREE.Object3D();
const _poopCol = new THREE.Color();

// 肥蛆专属喷屎系统（三维块状屎粒+落地摊扁溅射）
export class PoopSpray {
  constructor(max = 120) {
    this.max = max;
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.pz = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.vz = new Float32Array(max);
    this.rx = new Float32Array(max);
    this.ry = new Float32Array(max);
    this.rz = new Float32Array(max);
    this.vrx = new Float32Array(max);
    this.vry = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseScale = new Float32Array(max);
    this.splat = new Uint8Array(max);
    this.cursor = 0;

    // 捏一坨带螺旋节段与尖头的三维屎块几何
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const y = (t - 0.5) * 0.42;
      const pinch = 0.85 + 0.18 * Math.sin(t * Math.PI * 5);
      const r = Math.sin(t * Math.PI) * (0.14 + (1 - t) * 0.05) * pinch;
      pts.push(new THREE.Vector2(Math.max(0.008, r), y));
    }
    const geo = new THREE.LatheGeometry(pts, 10);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      // 弯成一节略歪扭的天然坨状
      posAttr.setXYZ(i, x + Math.sin(y * 12) * 0.03, y, z + Math.cos(y * 10) * 0.025);
    }
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.04,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;

    const palette = [0x6b4423, 0x5c3c18, 0x7b5224, 0x4f3516, 0x6f5321];
    _poopDummy.scale.set(0, 0, 0);
    _poopDummy.updateMatrix();
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, _poopDummy.matrix);
      _poopCol.setHex(palette[i % palette.length]);
      this.mesh.setColorAt(i, _poopCol);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emit(x, y, z, vx, vy, vz, life = 0.7, scale = 1.0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.rx[i] = Math.random() * 6.28;
    this.ry[i] = Math.random() * 6.28;
    this.rz[i] = Math.random() * 6.28;
    this.vrx[i] = (Math.random() - 0.5) * 16;
    this.vry[i] = (Math.random() - 0.5) * 16;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.baseScale[i] = scale;
    this.splat[i] = 0;
  }

  update(dt, groundAt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        if (this.baseScale[i] !== 0) {
          this.baseScale[i] = 0;
          _poopDummy.position.set(0, -999, 0);
          _poopDummy.scale.set(0, 0, 0);
          _poopDummy.updateMatrix();
          this.mesh.setMatrixAt(i, _poopDummy.matrix);
          any = true;
        }
        continue;
      }
      any = true;
      this.life[i] -= dt;
      if (!this.splat[i]) {
        this.vy[i] -= 22 * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.rx[i] += this.vrx[i] * dt;
        this.ry[i] += this.vry[i] * dt;
        const gy = (groundAt ? groundAt(this.px[i], this.pz[i], this.py[i]) : 0) + 0.08;
        if (this.py[i] <= gy) {
          this.py[i] = gy;
          this.splat[i] = 1;
          this.vx[i] *= 0.25;
          this.vz[i] *= 0.25;
          this.vy[i] = 0;
        }
      } else {
        this.px[i] += this.vx[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.vx[i] *= Math.exp(-8 * dt);
        this.vz[i] *= Math.exp(-8 * dt);
      }
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const fade = k < 0.25 ? k / 0.25 : 1.0;
      const s = this.baseScale[i] * fade;
      _poopDummy.position.set(this.px[i], this.py[i], this.pz[i]);
      if (this.splat[i]) {
        _poopDummy.rotation.set(0, this.ry[i], 0);
        _poopDummy.scale.set(s * 1.55, s * 0.42, s * 1.55);
      } else {
        _poopDummy.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
        _poopDummy.scale.set(s, s, s);
      }
      _poopDummy.updateMatrix();
      this.mesh.setMatrixAt(i, _poopDummy.matrix);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.baseScale.fill(0);
    _poopDummy.position.set(0, -999, 0);
    _poopDummy.scale.set(0, 0, 0);
    _poopDummy.updateMatrix();
    for (let i = 0; i < this.max; i++) this.mesh.setMatrixAt(i, _poopDummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const _bloodDummy = new THREE.Object3D();
const _bloodCol = new THREE.Color();

// 爆浆血滴与肉碎三维飞溅特效（高速喷射并砸扁在地面）
export class BloodSpray {
  constructor(max = 140) {
    this.max = max;
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.pz = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.vz = new Float32Array(max);
    this.rx = new Float32Array(max);
    this.ry = new Float32Array(max);
    this.rz = new Float32Array(max);
    this.vrx = new Float32Array(max);
    this.vry = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseScale = new Float32Array(max);
    this.splat = new Uint8Array(max);
    this.cursor = 0;

    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    geo.scale(1.0, 0.72, 1.35);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.05,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;

    const palette = [0xb80b14, 0x8a060d, 0xdc1420, 0x6e040a];
    _bloodDummy.scale.set(0, 0, 0);
    _bloodDummy.updateMatrix();
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, _bloodDummy.matrix);
      _bloodCol.setHex(palette[i % palette.length]);
      this.mesh.setColorAt(i, _bloodCol);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emit(x, y, z, vx, vy, vz, life = 0.85, scale = 1.0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.rx[i] = Math.random() * 6.28;
    this.ry[i] = Math.random() * 6.28;
    this.rz[i] = Math.random() * 6.28;
    this.vrx[i] = (Math.random() - 0.5) * 20;
    this.vry[i] = (Math.random() - 0.5) * 20;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.baseScale[i] = scale;
    this.splat[i] = 0;
  }

  update(dt, groundAt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        if (this.baseScale[i] !== 0) {
          this.baseScale[i] = 0;
          _bloodDummy.position.set(0, -999, 0);
          _bloodDummy.scale.set(0, 0, 0);
          _bloodDummy.updateMatrix();
          this.mesh.setMatrixAt(i, _bloodDummy.matrix);
          any = true;
        }
        continue;
      }
      any = true;
      this.life[i] -= dt;
      if (!this.splat[i]) {
        this.vy[i] -= 25 * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.rx[i] += this.vrx[i] * dt;
        this.ry[i] += this.vry[i] * dt;
        const gy = (groundAt ? groundAt(this.px[i], this.pz[i], this.py[i]) : 0) + 0.05;
        if (this.py[i] <= gy) {
          this.py[i] = gy;
          this.splat[i] = 1;
          this.vx[i] *= 0.18;
          this.vz[i] *= 0.18;
          this.vy[i] = 0;
        }
      } else {
        this.px[i] += this.vx[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.vx[i] *= Math.exp(-10 * dt);
        this.vz[i] *= Math.exp(-10 * dt);
      }
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const fade = k < 0.25 ? k / 0.25 : 1.0;
      const s = this.baseScale[i] * fade;
      _bloodDummy.position.set(this.px[i], this.py[i], this.pz[i]);
      if (this.splat[i]) {
        _bloodDummy.rotation.set(0, this.ry[i], 0);
        _bloodDummy.scale.set(s * 1.85, s * 0.28, s * 1.85);
      } else {
        _bloodDummy.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
        _bloodDummy.scale.set(s, s, s);
      }
      _bloodDummy.updateMatrix();
      this.mesh.setMatrixAt(i, _bloodDummy.matrix);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.baseScale.fill(0);
    _bloodDummy.position.set(0, -999, 0);
    _bloodDummy.scale.set(0, 0, 0);
    _bloodDummy.updateMatrix();
    for (let i = 0; i < this.max; i++) this.mesh.setMatrixAt(i, _bloodDummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// 捣乱出招三维挥击轨迹光带（世界空间动态弧线丝带，随时间平滑渐隐）
export class AttackRibbons {
  constructor(maxQuads = 360) {
    this.max = maxQuads;
    this.pos = new Float32Array(maxQuads * 4 * 3);
    this.alpha = new Float32Array(maxQuads * 4);
    this.color = new Float32Array(maxQuads * 4 * 3);
    this.fadeRate = new Float32Array(maxQuads);
    const idx = new Uint32Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) {
      const a = q * 4;
      idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], q * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vCol;
        #include <fog_pars_vertex>
        void main(){ vA = alpha; vCol = color; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying float vA; varying vec3 vCol;
        #include <fog_pars_fragment>
        void main(){ if(vA <= 0.005) discard; gl_FragColor = vec4(vCol, vA * 0.92);
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: true,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.cursor = 0;
    this.last = new Map();
    this.dirtyGeo = false;
  }

  addRibbon(key, x, y, z, rx, ry, rz, width, cr, cg, cb, life = 0.28) {
    const prev = this.last.get(key);
    const lr = cr * cr, lg = cg * cg, lb = cb * cb;
    const rl = Math.hypot(rx, ry, rz) || 1;
    const ux = (rx / rl) * width, uy = (ry / rl) * width, uz = (rz / rl) * width;
    if (prev) {
      const dx = x - prev.x, dy = y - prev.y, dz = z - prev.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 0.0004 && d2 < 36) {
        const q = this.cursor;
        this.cursor = (this.cursor + 1) % this.max;
        const p = this.pos, o = q * 12;
        p[o] = prev.x - prev.ux; p[o + 1] = prev.y - prev.uy; p[o + 2] = prev.z - prev.uz;
        p[o + 3] = prev.x + prev.ux; p[o + 4] = prev.y + prev.uy; p[o + 5] = prev.z + prev.uz;
        p[o + 6] = x - ux; p[o + 7] = y - uy; p[o + 8] = z - uz;
        p[o + 9] = x + ux; p[o + 10] = y + uy; p[o + 11] = z + uz;
        const a = q * 4;
        this.alpha[a] = this.alpha[a + 1] = prev.s;
        this.alpha[a + 2] = this.alpha[a + 3] = 0.96;
        const c = this.color;
        c[o] = c[o + 3] = prev.cr; c[o + 1] = c[o + 4] = prev.cg; c[o + 2] = c[o + 5] = prev.cb;
        c[o + 6] = c[o + 9] = lr; c[o + 7] = c[o + 10] = lg; c[o + 8] = c[o + 11] = lb;
        this.fadeRate[q] = 1 / Math.max(0.08, life);
        this.dirtyGeo = true;
      }
    }
    this.last.set(key, { x, y, z, ux, uy, uz, s: 0.96, cr: lr, cg: lg, cb: lb });
  }

  cut(key) { this.last.delete(key); }

  update(dt) {
    let anyFade = false;
    for (let q = 0; q < this.max; q++) {
      const a = q * 4;
      if (this.alpha[a] > 0 || this.alpha[a + 2] > 0) {
        const dec = this.fadeRate[q] * dt;
        const na0 = Math.max(0, this.alpha[a] - dec);
        const na2 = Math.max(0, this.alpha[a + 2] - dec);
        this.alpha[a] = this.alpha[a + 1] = na0;
        this.alpha[a + 2] = this.alpha[a + 3] = na2;
        anyFade = true;
      }
    }
    if (this.dirtyGeo) {
      this.mesh.geometry.attributes.position.needsUpdate = true;
      this.mesh.geometry.attributes.color.needsUpdate = true;
      this.dirtyGeo = false;
    }
    if (anyFade) {
      this.mesh.geometry.attributes.alpha.needsUpdate = true;
    }
  }

  clear() {
    this.pos.fill(0);
    this.alpha.fill(0);
    this.color.fill(0);
    this.fadeRate.fill(0);
    this.last.clear();
    this.dirtyGeo = true;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

const _hitDummy = new THREE.Object3D();
const _hitCol = new THREE.Color();

// 重创专属冲击波与按角色材质配色生成的碎块飞溅特效
export class HeavyHitFX {
  constructor(maxChunks = 56, maxRings = 12) {
    this.group = new THREE.Group();
    this.maxChunks = maxChunks;
    this.maxRings = maxRings;

    const innerGeo = new THREE.RingGeometry(0.45, 0.92, 28);
    const outerGeo = new THREE.RingGeometry(0.75, 1.12, 28);
    const haloGeo = new THREE.SphereGeometry(0.85, 14, 10);

    this.rings = [];
    for (let i = 0; i < maxRings; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.rotation.x = Math.PI / 2;
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.rotation.x = Math.PI * 0.28;
      const halo = new THREE.Mesh(haloGeo, haloMat);
      grp.add(inner, outer, halo);
      this.group.add(grp);
      this.rings.push({ grp, inner, outer, halo, innerMat, outerMat, haloMat, life: 0, maxLife: 0.42, maxScale: 5.5 });
    }
    this.ringCursor = 0;

    this.px = new Float32Array(maxChunks);
    this.py = new Float32Array(maxChunks);
    this.pz = new Float32Array(maxChunks);
    this.vx = new Float32Array(maxChunks);
    this.vy = new Float32Array(maxChunks);
    this.vz = new Float32Array(maxChunks);
    this.rx = new Float32Array(maxChunks);
    this.ry = new Float32Array(maxChunks);
    this.rz = new Float32Array(maxChunks);
    this.vrx = new Float32Array(maxChunks);
    this.vry = new Float32Array(maxChunks);
    this.life = new Float32Array(maxChunks);
    this.maxLife = new Float32Array(maxChunks);
    this.sx = new Float32Array(maxChunks);
    this.sy = new Float32Array(maxChunks);
    this.sz = new Float32Array(maxChunks);
    this.chunkCursor = 0;

    const chunkGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const chunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.16 });
    this.chunks = new THREE.InstancedMesh(chunkGeo, chunkMat, maxChunks);
    this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chunks.frustumCulled = false;
    this.chunks.castShadow = false;
    _hitDummy.position.set(0, -999, 0);
    _hitDummy.scale.set(0, 0, 0);
    _hitDummy.updateMatrix();
    for (let i = 0; i < maxChunks; i++) {
      this.chunks.setMatrixAt(i, _hitDummy.matrix);
      _hitCol.setHex(0xffffff);
      this.chunks.setColorAt(i, _hitCol);
    }
    this.chunks.instanceMatrix.needsUpdate = true;
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
    this.group.add(this.chunks);
  }

  emitHit(x, y, z, dirX, dirZ, charId = 'car') {
    const theme = getCharConfig(charId).heavyTheme;
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.maxRings;
    r.life = 0.42;
    r.maxLife = 0.42;
    r.maxScale = 5.8;
    r.grp.visible = true;
    r.grp.position.set(x, y + 0.95, z);
    r.grp.rotation.set(dirZ * 0.25, Math.atan2(dirX, dirZ), -dirX * 0.25);
    r.innerMat.color.setHex(theme.ring);
    r.outerMat.color.setHex(theme.halo);
    r.haloMat.color.setHex(theme.halo);
    r.inner.scale.setScalar(0.5);
    r.outer.scale.setScalar(0.5);
    r.halo.scale.setScalar(0.75);

    const n = 12;
    for (let k = 0; k < n; k++) {
      const i = this.chunkCursor;
      this.chunkCursor = (this.chunkCursor + 1) % this.maxChunks;
      const spread = (Math.random() - 0.5) * 14;
      const fwd = 9 + Math.random() * 14;
      this.px[i] = x + (Math.random() - 0.5) * 0.6;
      this.py[i] = y + 0.8 + Math.random() * 0.6;
      this.pz[i] = z + (Math.random() - 0.5) * 0.6;
      this.vx[i] = dirX * fwd - dirZ * spread;
      this.vy[i] = 6.5 + Math.random() * 9.5;
      this.vz[i] = dirZ * fwd + dirX * spread;
      this.rx[i] = Math.random() * 6.28;
      this.ry[i] = Math.random() * 6.28;
      this.rz[i] = Math.random() * 6.28;
      this.vrx[i] = (Math.random() - 0.5) * 20;
      this.vry[i] = (Math.random() - 0.5) * 20;
      const lf = 0.58 + Math.random() * 0.34;
      this.life[i] = lf;
      this.maxLife[i] = lf;
      const sc = 0.72 + Math.random() * 0.68;
      this.sx[i] = theme.scale[0] * sc;
      this.sy[i] = theme.scale[1] * sc;
      this.sz[i] = theme.scale[2] * sc;
      _hitCol.setHex(theme.chunks[k % theme.chunks.length]);
      this.chunks.setColorAt(i, _hitCol);
    }
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
  }

  update(dt, groundAt) {
    for (let i = 0; i < this.maxRings; i++) {
      const r = this.rings[i];
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.grp.visible = false;
        continue;
      }
      const k = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const sc1 = 0.5 + (r.maxScale - 0.5) * ease;
      const sc2 = 0.55 + (r.maxScale * 1.15 - 0.55) * Math.min(1, ease * 1.12);
      r.inner.scale.setScalar(sc1);
      r.outer.scale.setScalar(sc2);
      r.outer.rotation.z += dt * 5.0;
      r.halo.scale.setScalar(0.85 + ease * 2.8);
      r.innerMat.opacity = Math.pow(1 - k, 1.35) * 0.92;
      r.outerMat.opacity = Math.pow(1 - k, 1.55) * 0.78;
      r.haloMat.opacity = Math.max(0, 1 - k * 2.6) * 0.72;
    }

    let anyChunks = false;
    for (let i = 0; i < this.maxChunks; i++) {
      if (this.life[i] <= 0) {
        if (this.sx[i] !== 0) {
          this.sx[i] = 0;
          _hitDummy.position.set(0, -999, 0);
          _hitDummy.scale.set(0, 0, 0);
          _hitDummy.updateMatrix();
          this.chunks.setMatrixAt(i, _hitDummy.matrix);
          anyChunks = true;
        }
        continue;
      }
      anyChunks = true;
      this.life[i] -= dt;
      this.vy[i] -= 26 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      this.rx[i] += this.vrx[i] * dt;
      this.ry[i] += this.vry[i] * dt;
      const gy = (groundAt ? groundAt(this.px[i], this.pz[i], this.py[i]) : 0) + 0.14;
      if (this.py[i] < gy) {
        this.py[i] = gy;
        this.vy[i] = Math.abs(this.vy[i]) * 0.44;
        this.vx[i] *= 0.72;
        this.vz[i] *= 0.72;
      }
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const fade = k < 0.25 ? k / 0.25 : 1.0;
      _hitDummy.position.set(this.px[i], this.py[i], this.pz[i]);
      _hitDummy.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
      _hitDummy.scale.set(this.sx[i] * fade, this.sy[i] * fade, this.sz[i] * fade);
      _hitDummy.updateMatrix();
      this.chunks.setMatrixAt(i, _hitDummy.matrix);
    }
    if (anyChunks) this.chunks.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (const r of this.rings) {
      r.life = 0;
      r.grp.visible = false;
    }
    this.life.fill(0);
    this.sx.fill(0);
    _hitDummy.position.set(0, -999, 0);
    _hitDummy.scale.set(0, 0, 0);
    _hitDummy.updateMatrix();
    for (let i = 0; i < this.maxChunks; i++) this.chunks.setMatrixAt(i, _hitDummy.matrix);
    this.chunks.instanceMatrix.needsUpdate = true;
  }
}
