import * as THREE from 'three';
import {
  ITEM_DEFS,
  FIXED_TYPES,
  getSharedItemAssets,
  makeFixedPickupMesh,
  pickWeightedItem,
  spawnRemoteItemEffect,
} from './itemRegistry.js';
import { triggerVolcanoChainAt } from './volcanoMechanics.js';

export { makeFixedPickupMesh };

function buildRandomItemBox() {
  const A = getSharedItemAssets();
  const g = new THREE.Group();

  const cube = new THREE.Mesh(A.boxShellGeo, A.boxShellMat);
  g.add(cube);

  const eOff = 0.98;
  for (const sx of [-eOff, eOff]) {
    for (const sz of [-eOff, eOff]) {
      const vBar = new THREE.Mesh(A.boxEdgeGeo, A.boxFrameMat);
      vBar.position.set(sx, 0, sz);
      g.add(vBar);
    }
    for (const sy of [-eOff, eOff]) {
      const zBar = new THREE.Mesh(A.boxEdgeGeo, A.boxFrameMat);
      zBar.rotation.x = Math.PI / 2;
      zBar.position.set(sx, sy, 0);
      const xBar = new THREE.Mesh(A.boxEdgeGeo, A.boxFrameMat);
      xBar.rotation.z = Math.PI / 2;
      xBar.position.set(0, sy, sx);
      g.add(zBar, xBar);
    }
  }

  for (const sx of [-eOff, eOff]) {
    for (const sy of [-eOff, eOff]) {
      for (const sz of [-eOff, eOff]) {
        const corner = new THREE.Mesh(A.boxCornerGeo, A.boxCornerMat);
        corner.position.set(sx, sy, sz);
        g.add(corner);
      }
    }
  }

  const faceDist = 0.99;
  for (let k = 0; k < 4; k++) {
    const face = new THREE.Mesh(A.boxFaceGeo, A.boxQMat);
    const a = k * (Math.PI / 2);
    face.position.set(Math.sin(a) * faceDist, 0, Math.cos(a) * faceDist);
    face.rotation.y = a;
    g.add(face);
  }

  const core = new THREE.Mesh(A.boxCoreGeo, A.boxCoreMat);
  const orbit = new THREE.Mesh(A.boxOrbitGeo, A.boxOrbitMat);
  orbit.rotation.x = Math.PI * 0.36;
  orbit.rotation.y = 0.35;
  g.add(core, orbit);

  const groundRing = new THREE.Mesh(A.boxShadowRingGeo, A.boxOrbitMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = -1.45;
  g.add(groundRing);

  return { g, cube, core, orbit };
}

export class ItemSystem {
  constructor(scene, track, game, rnd, opts = {}) {
    this.scene = scene;
    this.track = track;
    this.game = game;
    this.rnd = rnd;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.boxes = [];
    this.missiles = [];
    this.bananas = [];
    this.flyingDrops = [];

    if (opts.spawnBoxes === false) return;

    const hw = track.halfW;
    const isFreeRoam = !!track.freeRoam;
    const boxFracs = isFreeRoam ? [0.10, 0.25, 0.42, 0.58, 0.74, 0.89] : [0.1, 0.35, 0.6, 0.85];
    const boxLats = isFreeRoam ? [-0.66, -0.33, 0, 0.33, 0.66] : [-0.6, -0.3, 0, 0.3, 0.6];
    for (const f of boxFracs) {
      const d = f * track.length;
      const s = track.sample(d, {});
      for (const lat of boxLats) {
        const L = lat * hw;
        const off = track.surfaceOffset(s, L, {});
        const built = buildRandomItemBox();
        built.g.position.set(
          off.x - s.rx * Math.sin(off.theta) * 1.65,
          off.surfY + Math.cos(off.theta) * 1.65,
          off.z - s.rz * Math.sin(off.theta) * 1.65,
        );
        this.group.add(built.g);
        this.boxes.push({
          idx: this.boxes.length,
          g: built.g,
          cube: built.cube,
          core: built.core,
          orbit: built.orbit,
          respawn: 0,
          x: built.g.position.x,
          y: built.g.position.y,
          z: built.g.position.z,
          fixedType: null,
        });
      }
    }

    if (isFreeRoam) {
      const stations = [75, 145, track.length * 0.5];
      const latFrac = [-0.64, -0.32, 0, 0.32, 0.64];
      for (const sd of stations) {
        const s = track.sample(sd, {});
        for (let k = 0; k < FIXED_TYPES.length; k++) {
          const type = FIXED_TYPES[k];
          const L = latFrac[k] * hw;
          const off = track.surfaceOffset(s, L, {});
          const g = makeFixedPickupMesh(type);
          g.position.set(
            off.x - s.rx * Math.sin(off.theta) * 1.45,
            off.surfY + Math.cos(off.theta) * 1.45,
            off.z - s.rz * Math.sin(off.theta) * 1.45,
          );
          this.group.add(g);
          this.boxes.push({ idx: this.boxes.length, g, cube: null, core: null, orbit: null, respawn: 0, x: g.position.x, y: g.position.y, z: g.position.z, fixedType: type });
        }
      }
    }
  }

  reset() {
    for (const b of this.boxes) { b.respawn = 0; b.g.visible = true; }
    for (const m of this.missiles) this.group.remove(m.mesh);
    for (const b of this.bananas) this.group.remove(b.mesh);
    for (const f of this.flyingDrops) this.group.remove(f.mesh);
    this.missiles = [];
    this.bananas = [];
    this.flyingDrops = [];
  }

  dispose() { this.scene.remove(this.group); }

  pickRandomType(rank, total) {
    const tier = rank === 1 ? 'lead' : rank >= total - 1 ? 'back' : 'mid';
    return pickWeightedItem(tier, this.rnd);
  }

  spawnBellyBurstDrops(targetRacer, origin, rank, total) {
    const types = [this.pickRandomType(rank, total), this.pickRandomType(rank, total)];
    for (let k = 0; k < 2; k++) {
      const type = types[k];
      const mesh = makeFixedPickupMesh(type, false);
      mesh.scale.setScalar(1.35);
      mesh.position.copy(origin);
      this.group.add(mesh);
      const sideSpread = (k === 0 ? -1 : 1) * 2.4;
      this.flyingDrops.push({
        mesh,
        type,
        target: targetRacer,
        from: origin.clone(),
        sideSpread,
        arcH: 5.5 + k * 2.2,
        t: 0,
        dur: 0.42 + k * 0.16,
      });
    }
    return types;
  }

  giveFixed(r, it) {
    if (r.items.length >= 2) return false;
    r.items.push(it);
    if (r.isPlayer) this.game.onItemGet(it);
    return true;
  }

  giveRandom(r, rank, total) {
    if (r.items.length >= 2) return;
    const it = this.pickRandomType(rank, total);
    r.items.push(it);
    if (r.isPlayer) this.game.onItemGet(it);
  }

  swap(r) {
    if (r.items.length === 2) r.items.reverse();
  }

  use(r) {
    const it = r.items.shift();
    if (!it) return;
    if (this.game.isNetRace && (r.isPlayer || (!r.isRemote && this.game.netIsHost)) && this.game.net) {
      let targetSlot = -1;
      if (it === 'missile') {
        const tgt = r.isPlayer ? this.game.missileTargetFor(r) : this.game.racerAhead(r);
        if (tgt && typeof tgt.slot === 'number') targetSlot = tgt.slot;
      } else if (it === 'magnet') {
        const tgt = this.game.racerAhead(r);
        if (tgt && typeof tgt.slot === 'number') targetSlot = tgt.slot;
      }
      this.game.net.sendItemUse(it, {
        fromSlot: r.slot,
        targetSlot,
        x: r.x,
        y: r.y,
        z: r.z,
        h: r.h,
        s: r.s,
      });
    }
    const def = ITEM_DEFS[it];
    if (def?.use) def.use(this, r);
  }

  onNetBox(idx, byId, respawn) {
    const b = this.boxes[idx];
    if (!b) return;
    const wasVisible = b.g.visible;
    b.g.visible = false;
    b.respawn = respawn ?? (this.track.freeRoam ? 1.8 : 2.5);
    if (wasVisible && byId !== this.game.net?.selfId) {
      this.game.fx.burst(b.x, b.y, b.z, 0x55c8ff);
    }
  }

  spawnRemoteUse(fromRacer, msg) {
    spawnRemoteItemEffect(this, fromRacer, msg);
  }

  update(dt, racers, standings) {
    const t = performance.now() * 0.001;
    const isFreeRoam = !!this.track.freeRoam;
    const isNet = !!this.game.isNetRace;
    for (const b of this.boxes) {
      if (b.respawn > 0) {
        b.respawn -= dt;
        if (b.respawn <= 0) b.g.visible = true;
        continue;
      }
      b.g.rotation.y = t * 1.5;
      if (!b.fixedType) {
        b.g.rotation.x = Math.sin(t * 1.3 + b.z * 0.05) * 0.16;
        if (b.core) b.core.rotation.y = -t * 3.4;
        if (b.orbit) b.orbit.rotation.z = t * 2.1;
      }
      b.g.position.y = b.y + Math.sin(t * 2.2 + b.x) * 0.22;
      for (const r of racers) {
        if (r.isPolice || r.isKidneyGuard) continue;
        if (isNet && (r.isRemote || (!r.isPlayer && !this.game.netIsHost))) continue;
        const dx = r.x - b.x, dz = r.z - b.z, dy = r.y + 0.8 - b.y;
        if (dx * dx + dz * dz < 6.5 && Math.abs(dy) < 3) {
          b.g.visible = false;
          b.respawn = isFreeRoam ? 1.8 : 2.5;
          if (b.fixedType) {
            this.giveFixed(r, b.fixedType);
          } else {
            const rank = standings.indexOf(r) + 1;
            this.giveRandom(r, rank, racers.length);
          }
          this.game.fx.burst(b.x, b.y, b.z, 0x55c8ff);
          if (isNet && this.game.net) this.game.net.sendItemPick(b.idx);
          break;
        }
      }
    }

    for (let i = this.flyingDrops.length - 1; i >= 0; i--) {
      const fd = this.flyingDrops[i];
      fd.t += dt;
      const u = Math.min(1, fd.t / fd.dur);
      const r = fd.target;
      const ease = 1 - Math.pow(1 - u, 2);
      const tx = r.x + Math.sin(r.h + 1.57) * fd.sideSpread * (1 - u);
      const ty = r.y + 1.6;
      const tz = r.z + Math.cos(r.h + 1.57) * fd.sideSpread * (1 - u);
      fd.mesh.position.set(
        fd.from.x + (tx - fd.from.x) * ease,
        fd.from.y + (ty - fd.from.y) * ease + Math.sin(u * Math.PI) * fd.arcH,
        fd.from.z + (tz - fd.from.z) * ease,
      );
      fd.mesh.rotation.y += dt * 9;
      fd.mesh.rotation.x += dt * 4;
      if (u >= 1) {
        while (r.items.length >= 2) r.items.shift();
        r.items.push(fd.type);
        if (r.isPlayer) this.game.onItemGet(fd.type);
        this.game.fx.burst(r.x, r.y + 1.4, r.z, 0xffd23a);
        this.group.remove(fd.mesh);
        this.flyingDrops.splice(i, 1);
      }
    }

    for (let i = this.bananas.length - 1; i >= 0; i--) {
      const bn = this.bananas[i];
      bn.age += dt;
      bn.mesh.rotation.y += dt;
      let hit = null;
      for (const r of racers) {
        if (r.policeStunned || r.policeGone || r.guardKnocked) continue;
        if (r === bn.owner && bn.age < 1.2) continue;
        const dx = r.x - bn.mesh.position.x, dz = r.z - bn.mesh.position.z;
        if (dx * dx + dz * dz < 4.4 && Math.abs(r.y - bn.mesh.position.y) < 2.5) { hit = r; break; }
      }
      if (hit || bn.age > 90) {
        if (hit && (!isNet || !hit.isRemote)) this.game.hitRacer(hit, 'banana');
        this.group.remove(bn.mesh);
        this.bananas.splice(i, 1);
      }
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      const p = m.mesh.position;
      if (m.target && m.target.isPolice && (m.target.policeStunned || m.target.policeGone) && m.owner?.isPlayer) {
        m.target = this.game.missileTargetFor(m.owner);
      }
      if (m.target && !m.target.finished) {
        const to = new THREE.Vector3(m.target.x - p.x, m.target.y + 0.8 - p.y, m.target.z - p.z);
        const dist = to.length();
        to.normalize();
        const turnRate = m.target.isPolice ? 12 : 6;
        m.dir.lerp(to, Math.min(1, dt * turnRate)).normalize();
        m.v = Math.max(m.v, Math.abs(m.target.s) + 36);
        if (dist < (m.target.isPolice ? 3.2 : 2.6)) {
          if (!isNet || !m.target.isRemote) this.game.hitRacer(m.target, 'missile', m.dir);
          this.game.fx.explode(p.x, p.y, p.z);
          triggerVolcanoChainAt(this.track, p.x, p.y, p.z, 10.5, racers, this.game.time || 0, this.game);
          this.group.remove(m.mesh);
          this.missiles.splice(i, 1);
          continue;
        }
      }
      p.addScaledVector(m.dir, m.v * dt);
      m.mesh.lookAt(p.x + m.dir.x, p.y + m.dir.y, p.z + m.dir.z);
      this.game.fx.trail(p.x - m.dir.x, p.y - m.dir.y, p.z - m.dir.z);
      if (m.life <= 0) {
        this.game.fx.explode(p.x, p.y, p.z);
        triggerVolcanoChainAt(this.track, p.x, p.y, p.z, 10.5, racers, this.game.time || 0, this.game);
        this.group.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  aiThink(r, dt, standings) {
    if (this.game.isNetRace && (r.isRemote || !this.game.netIsHost)) return;
    if (!r.items.length) return;
    const prof = r.profile;
    const freq = (prof?.itemFreq || 1.0) * (this.track.freeRoam ? 1.55 : 1.0);
    const it = r.items[0];
    if (prof?.bananaTrap && it === 'banana') {
      for (const o of standings) {
        if (o === r || o.finished) continue;
        const behind = r.progress - o.progress;
        if (behind > 3 && behind < 30 && Math.abs((o.lat ?? 0) - r.lat) < 3.6) {
          this.use(r);
          r.itemTimer = (1 + this.rnd() * 2.2) / freq;
          return;
        }
      }
    }
    r.itemTimer -= dt;
    if (r.itemTimer > 0) return;
    r.itemTimer = (1 + this.rnd() * 3) / freq;
    const ahead = this.game.racerAhead(r);
    const gap = ahead ? ahead.progress - r.progress : 1e9;
    const def = ITEM_DEFS[it];
    const decision = def?.aiCheck ? def.aiCheck(this, r, ahead, gap, prof) : 'use';
    if (decision === 'swap') { this.swap(r); return; }
    if (decision === 'hold') return;
    this.use(r);
  }
}
