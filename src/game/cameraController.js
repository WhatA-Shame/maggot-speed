import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, damp, dampAngle, lerp, wrapAngle } from './util.js';

const _camWant = new THREE.Vector3();
const _camLookT = new THREE.Vector3();
const _camTubeProj = {};
const _camBasis = {};
const _camFwd = new THREE.Vector3();
const _camNormal = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _lightIron = new THREE.Color(0xb8d8f8);
const _lightLowG = new THREE.Color(0x9ef7cf);
const _lightGut = new THREE.Color(0xffcfc4);

export class CameraController {
  constructor(game) {
    this.game = game;
    this.camMode = 0;
    this.shake = 0;
    this.camPos = new THREE.Vector3(0, 50, 0);
    this.camLook = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.camYaw = 0;
    this.camRelYaw = 0;
    this.composer = null;
    this.bloom = null;
    this._inDungBall = false;
    this._dungEnvSaved = false;
    this._savedBg = new THREE.Color();
    this._savedFogColor = new THREE.Color();
    this._savedFogNear = 95;
    this._savedFogFar = 380;
  }

  _syncDungEnv(active, db) {
    const sc = this.game.scene;
    if (!sc) return;
    if (active) {
      if (!this._dungEnvSaved) {
        if (sc.background && sc.background.isColor) this._savedBg.copy(sc.background);
        else this._savedBg.setHex(0x240a10);
        if (sc.fog) {
          this._savedFogColor.copy(sc.fog.color);
          this._savedFogNear = sc.fog.near;
          this._savedFogFar = sc.fog.far;
        }
        this._dungEnvSaved = true;
      }
      if (sc.background && sc.background.isColor) sc.background.setHex(0x3a1f08);
      if (sc.fog) {
        sc.fog.color.setHex(0x472609);
        sc.fog.near = 0.35;
        sc.fog.far = Math.max(5.5, (db?.radius || 6) * 1.45);
      }
    } else if (this._dungEnvSaved) {
      if (sc.background && sc.background.isColor) sc.background.copy(this._savedBg);
      if (sc.fog) {
        sc.fog.color.copy(this._savedFogColor);
        sc.fog.near = this._savedFogNear;
        sc.fog.far = this._savedFogFar;
      }
      this._dungEnvSaved = false;
    }
  }

  cycleMode() {
    this.camMode = (this.camMode + 1) % 3;
  }

  setupQuality() {
    const g = this.game;
    const q = g.isSoftwareGl ? 'low' : g.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    g.renderer.setPixelRatio(q === 'high' ? Math.min(dpr, 1.5) : q === 'mid' ? Math.min(dpr, 1.25) : 1);
    const allowShadow = q !== 'low' && !g.map?.hideOutdoor;
    g.renderer.shadowMap.enabled = allowShadow;
    if (g.sun) {
      g.sun.castShadow = allowShadow;
      const ms = 1024;
      if (g.sun.shadow.mapSize.x !== ms) {
        g.sun.shadow.mapSize.set(ms, ms);
        if (g.sun.shadow.map) { g.sun.shadow.map.dispose(); g.sun.shadow.map = null; }
      }
    }
    g.scene.traverse((o) => {
      if (!o.material) return;
      if (Array.isArray(o.material)) o.material.forEach((m) => { if (m) m.needsUpdate = true; });
      else o.material.needsUpdate = true;
    });
    if (this.composer) {
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.dispose();
      this.composer = null;
      this.bloom = null;
    }
    g._menuBackdropDirty = true;
    if (q !== 'high') {
      this.resize();
      return;
    }
    const size = g.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 0 });
    this.composer = new EffectComposer(g.renderer, rt);
    this.composer.addPass(new RenderPass(g.scene, g.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.35, 1.15);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
  }

  resize() {
    const g = this.game;
    const w = window.innerWidth, h = window.innerHeight;
    g.renderer.setSize(w, h, false);
    g.camera.aspect = w / h;
    g.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(g.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    const ph = h * g.renderer.getPixelRatio();
    g.fx.smoke.setScale(ph);
    g.fx.glow.setScale(ph);
    g._menuBackdropDirty = true;
  }

  snap() {
    const g = this.game;
    const P = g.player;
    this._inDungBall = false;
    this._syncDungEnv(false, null);
    this.camYaw = P.h;
    this.camRelYaw = P.relH || 0;
    this.camUp.set(0, 1, 0);
    g.camera.up.set(0, 1, 0);
    this.camPos.set(P.x - Math.sin(P.h) * 9, P.y + 3.4, P.z - Math.cos(P.h) * 9);
    this.camLook.set(P.x, P.y + 1, P.z);
  }

  clampInsideTube(pos, hint = -1, target = null) {
    const track = this.game.track;
    if (!track?.isTube) return;
    const br = target?.activeBranch || null;
    if (br) {
      const sb = br.project(pos.x, pos.y, pos.z, target.branchHint ?? -1, _camTubeProj);
      const Rb = br.tubeRadiusAt(sb);
      const cyb = sb.y + Rb;
      const dxb = pos.x - sb.x, dyb = pos.y - cyb, dzb = pos.z - sb.z;
      const radB = Math.hypot(dxb, dyb, dzb);
      const maxRb = Math.max(2, Rb - 2.1);
      const ovB = radB - maxRb;
      if (ovB > 0) {
        if ((target.branchD ?? 0) < 42 || (target.branchD ?? 0) > br.length - 42) {
          const sm = track.project(pos.x, pos.y, pos.z, hint, _camBasis);
          const Rm = track.tubeRadiusAt(sm);
          const cym = sm.y + Rm;
          const dxm = pos.x - sm.x, dym = pos.y - cym, dzm = pos.z - sm.z;
          const radM = Math.hypot(dxm, dym, dzm);
          const maxRm = Math.max(2, Rm - 2.1);
          const ovM = radM - maxRm;
          if (ovM < ovB) {
            if (ovM > 0 && radM > 0.01) {
              const s = maxRm / radM;
              pos.set(sm.x + dxm * s, cym + dym * s, sm.z + dzm * s);
            }
            return;
          }
        }
        if (radB > 0.01) {
          const s = maxRb / radB;
          pos.set(sb.x + dxb * s, cyb + dyb * s, sb.z + dzb * s);
        }
      }
      return;
    }
    const sc = track.project(pos.x, pos.y, pos.z, hint, _camTubeProj);
    const R = track.tubeRadiusAt(sc);
    const cy = sc.y + R;
    const dx = pos.x - sc.x;
    const dy = pos.y - cy;
    const dz = pos.z - sc.z;
    const radial = Math.hypot(dx, dy, dz);
    const maxR = Math.max(2, R - 2.1);
    if (radial > maxR && radial > 0.01) {
      const s = maxR / radial;
      pos.set(sc.x + dx * s, cy + dy * s, sc.z + dz * s);
    }
  }

  update(dt) {
    const g = this.game;
    const cam = g.camera;
    if (cam.userData.fixed) return;
    const st = g.state;
    let target = g.player;
    if (st === 'menu') {
      const demoPool = g.standings?.length ? g.standings : g.racers;
      g.demoT += dt;
      if (g.demoT > 9 && demoPool.length) {
        g.demoT = 0;
        g.demoTarget = (g.demoTarget + 1) % demoPool.length;
        g.demoCut = true;
      }
      target = demoPool[g.demoTarget % Math.max(1, demoPool.length)];
    }
    if (!target) return;
    const tx = target.x, ty = target.y, tz = target.z;
    if (st === 'menu' || st === 'finish') {
      this.camUp.lerp(_worldUp, 1 - Math.exp(-6 * dt)).normalize();
      cam.up.copy(this.camUp);
      const a = st === 'finish' && !g.resultShown
        ? target.h + 0.52 + g.finishT * 0.55
        : g.track?.isTube
          ? target.h + Math.PI + Math.sin(g.time * 0.45) * 0.48
          : g.time * 0.25 + g.demoTarget;
      const dist = g.track?.isTube ? 6.2 : (st === 'finish' && !g.resultShown ? 7.6 : 11);
      const hOff = g.track?.isTube ? 2.0 : (st === 'finish' && !g.resultShown ? 2.4 : 3.2 + Math.sin(g.time * 0.4) * 1.2);
      _camWant.set(tx + Math.sin(a) * dist, ty + hOff, tz + Math.cos(a) * dist);
      this.clampInsideTube(_camWant, target.hint ?? -1, target);
      if (g.demoCut) { this.camPos.copy(_camWant); g.demoCut = false; }
      this.camPos.lerp(_camWant, 1 - Math.exp(-(st === 'finish' ? 5.5 : 3) * dt));
      this.clampInsideTube(this.camPos, target.hint ?? -1, target);
      this.camLook.set(tx, ty + 1.05, tz);
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      cam.fov = damp(cam.fov, 55, 3, dt);
      cam.updateProjectionMatrix();
      return;
    }

    const P = target;
    const modes = [
      { dist: 8.2, h: 3.0, look: 5, lookH: 1.3 },
      { dist: 12.5, h: 4.6, look: 6, lookH: 1.5 },
      { dist: 5.2, h: 1.9, look: 8, lookH: 1.1 },
    ];
    const m = modes[this.camMode];
    const boostPull = P.nitroTime > 0 ? 1.6 : P.smallBoost > 0 ? 0.8 : 0;
    const trainAir = P.trainAirT > 0;
    const trainPull = trainAir ? 5.5 : 0;
    const trainH = trainAir ? 3.0 : 0;
    const dist = m.dist + Math.abs(P.s) * 0.018 + boostPull + trainPull;
    const posLerp = trainAir ? 32 : 14;
    const lookLerp = trainAir ? 32 : 18;
    const lookFwd = trainAir ? 1.5 : m.look;
    const lookH = trainAir ? 0.4 : m.lookH;

    if (P.dungBallT > 0 && P.dungBallRef) {
      // 被卷入翻滚粪球：直接切入不透明棕色粪腔内部 + 棕色背景雾效，近距离贴着看蛆虫、玉米和碎骨
      const db = P.dungBallRef;
      this._syncDungEnv(true, db);
      const inDist = clamp(db.radius * 0.46, 1.4, 2.9);
      const orbitA = g.time * 2.1 + (db.spinAng || 0) * 0.4;
      _camWant.set(
        db.cx + Math.cos(orbitA) * inDist,
        db.cy + Math.sin(orbitA * 1.3) * (inDist * 0.52),
        db.cz + Math.sin(orbitA) * inDist,
      );
      _camLookT.set(
        lerp(P.x, db.cx, 0.25),
        lerp(P.y + 0.3, db.cy, 0.25),
        lerp(P.z, db.cz, 0.25),
      );
      if (!this._inDungBall) {
        this._inDungBall = true;
        this.camPos.copy(_camWant);
        this.camLook.copy(_camLookT);
      } else {
        this.camPos.lerp(_camWant, 1 - Math.exp(-18 * dt));
        this.camLook.lerp(_camLookT, 1 - Math.exp(-20 * dt));
      }
      _camNormal.set(Math.sin(g.time * 3.4) * 0.35, 1, Math.cos(g.time * 2.7) * 0.35).normalize();
      this.camUp.lerp(_camNormal, 1 - Math.exp(-10 * dt)).normalize();
      cam.up.copy(this.camUp);
      cam.position.copy(this.camPos);
      cam.position.x += (Math.random() - 0.5) * 0.16;
      cam.position.y += (Math.random() - 0.5) * 0.16;
      cam.position.z += (Math.random() - 0.5) * 0.16;
      cam.lookAt(this.camLook);
      cam.fov = damp(cam.fov, 80, 5, dt);
      cam.updateProjectionMatrix();
      return;
    }
    this._inDungBall = false;
    this._syncDungEnv(false, null);

    if (g.track?.isTube && P.tubeMode) {
      const curTube = P.activeBranch || g.track;
      const curD = P.activeBranch ? P.branchD : P.d;
      const b = curTube.tubeBasis(curD, P.theta ?? 0, _camBasis);
      const relYawT = P.s >= 0 ? wrapAngle((P.relM || 0) + wrapAngle((P.relH || 0) - (P.relM || 0)) * 0.35) : (P.relH || 0);
      this.camRelYaw = dampAngle(this.camRelYaw, relYawT, P.drifting ? 4.5 : 7, dt);
      const cY = Math.cos(this.camRelYaw), sY = Math.sin(this.camRelYaw);
      _camFwd.set(
        cY * b.Tx + sY * b.Lx,
        cY * b.Ty + sY * b.Ly,
        cY * b.Tz + sY * b.Lz
      ).normalize();
      if (P.airborne) {
        this.camUp.lerp(_worldUp, 1 - Math.exp(-4.5 * dt)).normalize();
        const centerY = b.y + curTube.tubeRadiusAt(b);
        const toCenterX = b.x - P.x, toCenterY = centerY - P.y, toCenterZ = b.z - P.z;
        const tcL = Math.hypot(toCenterX, toCenterY, toCenterZ) || 1;
        _camNormal.set(toCenterX / tcL, toCenterY / tcL, toCenterZ / tcL);
        _camWant.set(
          P.x - _camFwd.x * dist + _camNormal.x * 2.4,
          P.y - _camFwd.y * dist + _camNormal.y * 2.4 + 1.1,
          P.z - _camFwd.z * dist + _camNormal.z * 2.4
        );
        _camLookT.set(P.x + _camFwd.x * lookFwd, P.y + _camFwd.y * lookFwd + 0.6, P.z + _camFwd.z * lookFwd);
      } else {
        _camNormal.set(b.Nx, b.Ny, b.Nz);
        this.camUp.lerp(_camNormal, 1 - Math.exp(-8.5 * dt)).normalize();
        _camWant.set(
          P.x - _camFwd.x * dist + _camNormal.x * (m.h + trainH),
          P.y - _camFwd.y * dist + _camNormal.y * (m.h + trainH),
          P.z - _camFwd.z * dist + _camNormal.z * (m.h + trainH)
        );
        _camLookT.set(
          P.x + _camFwd.x * lookFwd + _camNormal.x * lookH,
          P.y + _camFwd.y * lookFwd + _camNormal.y * lookH,
          P.z + _camFwd.z * lookFwd + _camNormal.z * lookH
        );
      }
      this.clampInsideTube(_camWant, P.hint ?? -1, P);
      this.camPos.lerp(_camWant, 1 - Math.exp(-posLerp * dt));
      this.clampInsideTube(this.camPos, P.hint ?? -1, P);
      this.camLook.lerp(_camLookT, 1 - Math.exp(-lookLerp * dt));
      cam.up.copy(this.camUp);
      cam.position.copy(this.camPos);
    } else {
      this.camUp.set(0, 1, 0);
      cam.up.set(0, 1, 0);
      const yawT = P.s >= 0 ? P.m + wrapAngle(P.h - P.m) * 0.35 : P.h;
      this.camYaw = dampAngle(this.camYaw, yawT, P.drifting ? 4.5 : 7, dt);
      _camWant.set(P.x - Math.sin(this.camYaw) * dist, P.y + m.h + trainH, P.z - Math.cos(this.camYaw) * dist);
      const wantMtn = g.track.mountainHeightAt?.(_camWant.x, _camWant.z, _camWant.y) ?? -1e9;
      const gy = Math.max(g.groundAt(_camWant.x, _camWant.z, _camWant.y), wantMtn) + 1.0;
      if (_camWant.y < gy) _camWant.y = gy;
      if (P.airborne) _camWant.y = Math.max(_camWant.y, P.y + m.h + trainH);
      this.clampInsideTube(_camWant, P.hint ?? -1);
      const yDamp = trainAir ? 28 : 8;
      this.camPos.lerp(_camWant, 1 - Math.exp(-posLerp * dt));
      this.camPos.y = damp(this.camPos.y, _camWant.y, yDamp, dt);
      const posMtn = g.track.mountainHeightAt?.(this.camPos.x, this.camPos.z, this.camPos.y) ?? -1e9;
      const posMinY = Math.max(g.groundAt(this.camPos.x, this.camPos.z, this.camPos.y), posMtn) + 0.9;
      if (this.camPos.y < posMinY) this.camPos.y = posMinY;
      this.clampInsideTube(this.camPos, P.hint ?? -1);
      _camLookT.set(P.x + Math.sin(this.camYaw) * lookFwd, P.y + lookH, P.z + Math.cos(this.camYaw) * lookFwd);
      this.camLook.lerp(_camLookT, 1 - Math.exp(-lookLerp * dt));
      cam.position.copy(this.camPos);
    }

    if (this.shake > 0) {
      const k = this.shake * this.shake;
      cam.position.x += (Math.random() - 0.5) * k * 1.2;
      cam.position.y += (Math.random() - 0.5) * k * 1.0;
      cam.position.z += (Math.random() - 0.5) * k * 1.2;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    if (P.nitroTime > 0) {
      cam.position.x += (Math.random() - 0.5) * 0.06;
      cam.position.y += (Math.random() - 0.5) * 0.06;
    }
    this.clampInsideTube(cam.position, P.hint ?? -1, P);
    cam.lookAt(this.camLook);
    const fovT = 66 + Math.abs(P.s) * 0.12 + (P.nitroTime > 0 ? 9 : 0) + (P.smallBoost > 0 ? 4 : 0);
    cam.fov = damp(cam.fov, fovT, 4, dt);
    cam.updateProjectionMatrix();
  }

  render(dt) {
    const g = this.game;
    if (!g.track) return;
    this.update(dt);
    const cp = g.camera.position;
    if (g.skyMesh) g.skyMesh.position.copy(cp);
    const tubeU = g.track?.tubeUniforms;
    if (g.tubeLight || (tubeU && tubeU.uLightPos)) {
      const demoPool = g.standings?.length ? g.standings : g.racers;
      const f = g.player && g.state !== 'menu' ? g.player : demoPool[g.demoTarget % Math.max(1, demoPool.length)];
      if (f) {
        let lx = f.x, ly = f.y + 4.2, lz = f.z;
        let tgtCol = _lightGut;
        let tgtInt = 3.8;
        if (f.tubeMode && g.track?.isTube) {
          const curTube = f.activeBranch || g.track;
          const curD = f.activeBranch ? f.branchD : f.d;
          const b = curTube.tubeBasis(curD, f.theta || 0, _camBasis);
          const cH = Math.cos(f.relH || 0), sH = Math.sin(f.relH || 0);
          const fX = cH * b.Tx + sH * b.Lx;
          const fY = cH * b.Ty + sH * b.Ly;
          const fZ = cH * b.Tz + sH * b.Lz;
          lx = f.x + fX * 10 + b.Nx * 4.5;
          ly = f.y + fY * 10 + b.Ny * 4.5;
          lz = f.z + fZ * 10 + b.Nz * 4.5;
          const f01 = g.track.length > 0 ? (f.d / g.track.length) : 0;
          const ironW = g.track.tubeIronWeightAt ? g.track.tubeIronWeightAt(f01) : 0;
          const lowG = g.track.isLowGravityAt ? g.track.isLowGravityAt(f.d) : false;
          tgtCol = ironW > 0.5 ? _lightIron : lowG ? _lightLowG : _lightGut;
          tgtInt = ironW > 0.5 ? 4.0 : lowG ? 4.2 : 3.8;
        } else {
          const fwdX = Math.sin(f.h || 0), fwdZ = Math.cos(f.h || 0);
          lx = f.x + fwdX * 10;
          ly = f.y + 4.5;
          lz = f.z + fwdZ * 10;
          if (g.track?.isTube) {
            const f01 = g.track.length > 0 ? (f.d / g.track.length) : 0;
            const ironW = g.track.tubeIronWeightAt ? g.track.tubeIronWeightAt(f01) : 0;
            const lowG = g.track.isLowGravityAt ? g.track.isLowGravityAt(f.d) : false;
            tgtCol = ironW > 0.5 ? _lightIron : lowG ? _lightLowG : _lightGut;
          }
        }
        if (tubeU && tubeU.uLightPos) {
          tubeU.uLightPos.value.set(lx, ly, lz);
          tubeU.uLightCol.value.lerp(tgtCol, Math.min(1, dt * 6));
        }
        if (g.tubeLight) {
          g.tubeLight.position.set(lx, ly, lz);
          g.tubeLight.color.lerp(tgtCol, Math.min(1, dt * 6));
          g.tubeLight.intensity = damp(g.tubeLight.intensity, tgtInt, 6, dt);
        }
      }
    }
    if (g.sun) {
      const demoPool = g.standings?.length ? g.standings : g.racers;
      const f = g.player && g.state !== 'menu' ? g.player : demoPool[g.demoTarget % Math.max(1, demoPool.length)] || { x: cp.x, y: cp.y, z: cp.z };
      const snap = 150 / g.sun.shadow.mapSize.x;
      const fx = Math.round(f.x / snap) * snap, fz = Math.round(f.z / snap) * snap;
      g.sun.target.position.set(fx, f.y, fz);
      g.sun.position.set(fx + g.sunDir.x * 220, f.y + g.sunDir.y * 220, fz + g.sunDir.z * 220);
    }
    const P = g.player;
    if (P && (g.state === 'race' || g.state === 'finish')) {
      const k = clamp((Math.abs(P.s) - 42) / 30, 0, 1) * 0.6 + (P.nitroTime > 0 ? 0.6 : 0) + (P.smallBoost > 0 ? 0.25 : 0);
      g.hud.speedLines(dt, k, P.nitroTime > 0 ? '#bfe9ff' : '#ffffff');
    } else if (g.hud.lines.length) g.hud.clearFx();
    if (this.bloom) this.bloom.strength = g.settings.quality === 'high' ? 0.28 : 0.20;
    try {
      if (this.composer) this.composer.render(dt);
      else g.renderer.render(g.scene, g.camera);
    } catch {
      g.renderer.render(g.scene, g.camera);
    }
    g.menu.renderPreview(dt);
  }
}
