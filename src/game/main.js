import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LAYOUTS } from './layouts.js';
import { MAPS, MODES } from './maps.js';
import { Track } from './track.js';
import { buildSky, buildClouds, buildGround, buildWater, buildMountains, Batch, makeNoise } from './world.js';
import { buildProps } from './props.js';
import { buildTrackPlugins, resetTrackPlugins, disposeTrackPlugins, stepTrackPluginsFixed, updateTrackPluginsFrame } from './trackPlugins.js';
import { triggerVolcanoEruption } from './volcanoMechanics.js';
import { buildCar, CAR_SKINS } from './carModel.js';
import { getCharConfig } from './charRegistry.js';
import { PlayerCar, TUNE, NO_INPUT } from './vehicle.js';
import { AICar, pickAIProfiles } from './ai.js';
import { getRacerStatProfile } from './charStats.js';
import { Particles, SkidMarks, PoopSpray, BloodSpray, AttackRibbons, HeavyHitFX } from './effects.js';
import { GameAudio } from './audio.js';
import { Input, DEFAULT_KEYS } from './input.js';
import { HUD } from './hud.js';
import { ItemSystem } from './items.js';
import { MenuController } from './menuController.js';
import { CameraController } from './cameraController.js';
import { NetClient, packRacerSnapshot } from './netClient.js';
import { RemoteCar } from './remoteCar.js';
import { collideRacers, pushRacer, resolveAttacks, spawnPolicePursuers, spawnKidneyGuards, applyRacerHit, applyIncomingNetHit, getRacerCharType } from './combatSystem.js';
import { clamp, lerp, wrapAngle, mulberry32, formatTime } from './util.js';
import { setMaxAniso } from './textures.js';

const $ = (id) => document.getElementById(id);
const STORE = 'feiche3d.v1';
const DIFFS = [
  { id: 0, name: '新手', skill: [0.55, 0.75], rubber: [0.88, 1.03] },
  { id: 1, name: '熟练', skill: [0.85, 1.05], rubber: [0.93, 1.06] },
  { id: 2, name: '车神', skill: [1.2, 1.38], rubber: [0.97, 1.1] },
];
const QUALITY = [
  { id: 'low', name: '流畅' },
  { id: 'mid', name: '均衡' },
  { id: 'high', name: '极致' },
];
const LAPS = [1, 2, 3, 5];

const _nozzlePos = new THREE.Vector3();
const _nozzleDir = new THREE.Vector3();
const _nozzleRight = new THREE.Vector3();
const _fxProj = {};

function probeSoftwareGl() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(String(r || ''));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

function resolveExhaust(r, idx, outPos, outDir, defaultBackZ = 2.0, defaultHeight = 0.34, defaultSideX = 0) {
  const wacky = r.model?.userData?.wacky;
  if (wacky && wacky.获取尾气喷口 && wacky.获取尾气喷口(idx, outPos, outDir)) {
    return true;
  }
  const fxv = Math.sin(r.h), fzv = Math.cos(r.h);
  const lx = Math.cos(r.h), lz = -Math.sin(r.h);
  outPos.set(
    r.x + lx * defaultSideX - fxv * defaultBackZ,
    r.y + defaultHeight,
    r.z + lz * defaultSideX - fzv * defaultBackZ
  );
  outDir.set(-fxv, 0, -fzv);
  return false;
}

const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const DT = 1 / 60;

class Game {
  constructor() {
    this.isSoftwareGl = probeSoftwareGl();
    const loaded = this.load();
    this.settings = Object.assign({ map: 'highway', mode: 'speed', skin: 0, laps: 2, diff: 1, quality: this.isSoftwareGl ? 'low' : 'mid', song: 0 }, loaded);
    this.settings.keys = Object.assign({}, DEFAULT_KEYS, loaded.keys || {});
    if ((loaded.keysVer || 1) < 2) {
      if (this.settings.keys.smallBoost === 'KeyW' && this.settings.keys.reset === 'KeyR') {
        this.settings.keys.reset = DEFAULT_KEYS.reset;
        this.settings.keys.smallBoost = DEFAULT_KEYS.smallBoost;
      }
      this.settings.keysVer = 2;
      this.save();
    }
    if (!LAPS.includes(this.settings.laps)) this.settings.laps = 3;
    if (typeof this.settings.skin !== 'number' || this.settings.skin < 0 || this.settings.skin >= CAR_SKINS.length || CAR_SKINS[this.settings.skin]?.selectable === false) {
      this.settings.skin = 0;
    }
    if (!MAPS.find((m) => m.id === this.settings.map)) this.settings.map = 'highway';
    if (!MODES.find((m) => m.id === this.settings.mode)) this.settings.mode = 'speed';

    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setMaxAniso(Math.min(this.isSoftwareGl ? 2 : 8, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.3, 9000);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;

    this.audio = new GameAudio();
    this.input = new Input();
    this.input.setKeys(this.settings.keys);
    this.hud = new HUD();
    this.fx = this.makeFx();
    this.scene.add(this.fx.smoke.points, this.fx.glow.points, this.fx.skids.mesh, this.fx.poop.mesh, this.fx.blood.mesh, this.fx.ribbons.mesh, this.fx.heavy.group);
    this.state = 'menu';
    this.time = 0;
    this.acc = 0;
    this.racers = [];
    this.isNetRace = false;
    this.netIsHost = false;
    this.netRoomFillAI = true;
    this.pauseMenuOpen = false;
    this.net = new NetClient();
    if (this.settings.mpName) this.net.selfName = this.settings.mpName;

    this.camCtrl = new CameraController(this);
    this.menu = new MenuController(this, { difficulties: DIFFS, qualities: QUALITY, laps: LAPS });

    this.input.onKey = (code) => this.onKey(code);
    if (IS_TOUCH) {
      document.body.classList.add('touch');
      this.input.bindTouch($('touch'));
    }
    this.camCtrl.setupQuality();
    this.menu.build();
    this.bindNetEvents();
    this.net.connect();
    window.addEventListener('resize', () => this.camCtrl.resize());
    this.camCtrl.resize();

    const unlock = () => {
      this.audio.init();
      if (!this.audio.playing) this.audio.startMusic();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('beforeunload', (e) => {
      if (this.state === 'race' || this.state === 'countdown' || this.state === 'paused') {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    this._loadSeq = 0;
    this.loadMap(this.settings.map).then(() => {
      this.last = performance.now();
      requestAnimationFrame(() => this.loop());
    });
  }

  load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
  save() { try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* 忽略 */ } }

  addShake(v) { this.camCtrl.shake = Math.max(this.camCtrl.shake, v); }
  setShake(v) { this.camCtrl.shake = v; }
  setWantedCooldown(v) { this.wantedCooldown = v; }
  pushRacer(r, px, pz) { pushRacer(this, r, px, pz); }
  hitRacer(r, kind, hitDir = null) { applyRacerHit(this, r, kind, hitDir); }
  onRedLightBreach(offender = this.player) {
    if (!offender) return;
    if (offender.isPlayer) {
      this.wantedCooldown = 2.5;
      this.hud.message('通缉！', '#ff2845', true);
      this.audio.play('wanted');
    } else {
      this.hud.message(`${offender.name} 闯红灯了`, '#ff2845', true);
      this.audio.play('wanted');
    }
    spawnPolicePursuers(this, offender);
  }

  bindNetEvents() {
    const net = this.net;
    net.on('raceStart', (msg) => this.startNetRace(msg));
    net.on('raceTick', (msg) => {
      if (!this.isNetRace) return;
      if (typeof msg.firstFinishTime === 'number' && msg.firstFinishTime >= 0 && this.firstFinish < 0) {
        this.firstFinish = msg.firstFinishTime;
      }
      if ((this.state === 'race' || this.state === 'finish') && typeof msg.raceTime === 'number') {
        if (Math.abs(msg.raceTime - this.raceTime) > 0.16) {
          this.raceTime = msg.raceTime;
        }
      }
    });
    net.on('raceState', (msg) => this.onNetRaceState(msg));
    net.on('itemBox', (msg) => {
      if (this.isNetRace && this.items) this.items.onNetBox(msg.idx, msg.byId, msg.respawn);
    });
    net.on('itemUse', (msg) => this.onNetItemUse(msg));
    net.on('racerAttack', (msg) => {
      if (!this.isNetRace) return;
      const r = this.racers.find((x) => x.netId === msg.fromId);
      if (r && r.startAttack(msg.dir)) this.sfx('atkSwing', r);
    });
    net.on('racerHit', (msg) => {
      if (this.isNetRace) applyIncomingNetHit(this, msg);
    });
    net.on('gateClose', (msg) => {
      if (!this.isNetRace || !this.track?.hasOpenSuperGate?.()) return;
      this.track.setSuperGateClosed(true);
      this.hud.message(`${msg.name || '中央超级近道'}已关闭`, '#ff4b5c');
      this.audio.play('wanted');
    });
    net.on('racerFinished', (msg) => {
      if (!this.isNetRace) return;
      const r = this.racers.find((x) => x.netId === msg.id);
      if (r && !r.finished) {
        r.finished = true;
        r.finishTime = msg.finishTime;
      }
      if (this.firstFinish < 0 && typeof msg.firstFinishTime === 'number' && msg.firstFinishTime >= 0) {
        this.firstFinish = msg.firstFinishTime;
      }
    });
    net.on('raceEnd', () => {
      if (!this.isNetRace || this.resultShown) return;
      this.resultShown = true;
      this.state = 'finish';
      this.hud.finalCount('');
      this.menu.showResults({ standings: this.standings, player: this.player, trackLength: this.track.length, laps: this.settings.laps });
    });
    net.on('playerLeft', (playerId) => {
      if (!this.isNetRace) return;
      const r = this.racers.find((x) => x.netId === playerId);
      if (r) this.hud.message(`${r.name} 退赛了`, '#ff9a1f', true);
    });
    net.on('host', (hostId) => {
      if (!this.isNetRace) return;
      this.netIsHost = hostId === net.selfId;
      if (this.netIsHost) this.promoteHostAI();
    });
  }

  onNetRaceState(msg) {
    if (!this.isNetRace) return;
    if (msg.id && Array.isArray(msg.s)) {
      const hr = this.racers.find((x) => x.netId === msg.id);
      if (hr) hr.applySnapshot(msg.s);
    }
    if (!this.netIsHost && Array.isArray(msg.ai)) {
      for (const arr of msg.ai) {
        const slot = arr[23];
        const ar = this.racers.find((x) => !x.isRemoteHuman && x.isRemote && x.slot === slot);
        if (ar) ar.applySnapshot(arr);
      }
    }
  }

  onNetItemUse(msg) {
    if (!this.isNetRace || !this.items) return;
    let from = null;
    if (typeof msg.fromSlot === 'number' && msg.fromSlot >= 0) {
      from = this.racers.find((x) => x.slot === msg.fromSlot);
    }
    if (!from && msg.fromId) {
      from = this.racers.find((x) => x.netId === msg.fromId);
    }
    if (!from || from.isPlayer) return;
    this.items.spawnRemoteUse(from, msg);
  }

  promoteHostAI() {
    if (!this.isNetRace || !this.track) return;
    const isWild = this.settings.mode === 'wild';
    const diff = DIFFS[this.settings.diff] || DIFFS[1];
    const rnd = mulberry32((this._netSeed || 1) + 999);
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (!r.isRemote || r.isRemoteHuman || r.isPolice || r.isKidneyGuard) continue;
      const prof = r.profile || pickAIProfiles(1, rnd)[0];
      const skill = lerp(diff.skill[0], diff.skill[1], 0.5);
      const skin = r.model?.userData?.skin;
      const ai = new AICar(this.track, r.model, prof, skill, rnd, getRacerStatProfile(skin?.id, isWild));
      ai.reset(r.d, r.lat || 0);
      ai.x = r.x; ai.y = r.y; ai.z = r.z; ai.h = r.h; ai.s = r.s;
      ai.dist = r.progress || r.dist || r.d;
      ai.progress = r.progress || ai.dist;
      ai.lapsDone = r.lapsDone ?? 0;
      ai.finished = !!r.finished;
      ai.finishTime = r.finishTime || 0;
      ai.slot = r.slot;
      ai.lapTimes = r.lapTimes || [];
      ai.items = r.items || [];
      ai.itemTimer = 1.5;
      ai.stats = r.stats || { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };
      this.racers[i] = ai;
    }
  }

  toMenu() {
    this.isNetRace = false;
    this.pauseMenuOpen = false;
    ['pause', 'result'].forEach((i) => $(i).classList.add('hidden'));
    $('menu').classList.remove('hidden');
    $('touch').classList.add('hidden');
    this.hud.setWanted(false);
    this.hud.show(false);
    this.hud.countdown('');
    this.audio.silence();
    this.startDemo();
    this._menuBackdropDirty = true;
  }

  exitRaceToRoom() {
    this.toMenu();
  }

  leaveNetToMenu() {
    this.net?.leaveRoom();
    this.toMenu();
  }

  onKey(code) {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
    const pUsed = Object.values(this.settings.keys).includes('KeyP');
    if (code === 'Escape' || (code === 'KeyP' && !pUsed)) {
      if (this.state === 'race' || this.state === 'countdown' || this.state === 'paused') this.togglePause();
    } else if (this.input.matches('cam', code)) this.camCtrl.cycleMode();
    else if (this.input.matches('help', code)) this.hud.toggleKeys();
    else if (this.input.matches('music', code)) this.hud.song(this.audio.toggleMusic() ? '音乐：开' : '音乐：关');
    else if (code === 'PageUp' || code === 'PageDown') {
      this.settings.song = (this.settings.song ?? 0) + (code === 'PageUp' ? -1 : 1);
      this.hud.song(this.audio.setSong(this.settings.song));
    } else if (code === 'Enter' && this.state === 'menu' && !$('menu').classList.contains('hidden') && !this.net?.room) this.startRace();
  }

  togglePause() {
    if (this.isNetRace) {
      this.pauseMenuOpen = !this.pauseMenuOpen;
      $('pause-keywrap')?.classList.add('hidden');
      $('pause').classList.toggle('hidden', !this.pauseMenuOpen);
      if (!this.pauseMenuOpen) this.menu.cancelBinding();
      return;
    }
    if (this.state === 'paused') {
      this.menu.cancelBinding();
      $('pause-keywrap')?.classList.add('hidden');
      this.state = this.pausedFrom;
      $('pause').classList.add('hidden');
      this.last = performance.now();
    } else {
      this.pausedFrom = this.state;
      this.state = 'paused';
      $('pause-keywrap')?.classList.add('hidden');
      $('pause').classList.remove('hidden');
      this.audio.silence();
    }
  }

  // ---------- 关卡 ----------
  async loadMap(id) {
    const seq = ++this._loadSeq;
    const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
    const map = MAPS.find((m) => m.id === id) || MAPS[0];
    this.loading = true;
    $('loading').classList.remove('hidden');
    $('loadtxt').textContent = `正在切换场地：${map.name}`;

    try {
      await nextFrame();
      if (seq !== this._loadSeq) return;

      if (this.level) this.disposeLevel();
      this.map = map;
      this.tubeLight = null;
      const root = new THREE.Group();
      const rnd = mulberry32(id.length * 997 + 13);
      const track = new Track(LAYOUTS[map.layout], {
        isBridge: map.isBridge,
        jumpGap: map.jumpGap,
        cliffDrop: map.cliffDrop,
        volcanoCrater: map.volcanoCrater,
        noWalls: map.noWalls,
        canyonMode: map.canyonMode,
        abyssY: map.abyssY,
        waterFloorY: map.waterFloorY,
        tube: map.track.tube,
        mountainPeaks: map.track.mountainPeaks,
        tunnels: map.track.tunnels,
      });
      track.freeRoam = !!map.freeRoam;

      $('loadtxt').textContent = `正在铺设地形与路面：${map.name}`;
      await nextFrame();
      if (seq !== this._loadSeq) return;

      let groundFn;
      if (map.hideOutdoor) {
        let _fxHint = -1;
        groundFn = (wx, wz, wy) => {
          const p = track.project(wx, wy ?? 0, wz, _fxHint, _fxProj);
          _fxHint = p.i;
          return p.surfY;
        };
        root.add(track.build(map.track, null));
      } else {
        const noise = makeNoise(id.charCodeAt(0) * 31 + 7);
        const flatR = track.halfW + (map.track.shoulder ? map.track.shoulder.width + 2.5 : 3.5);
        const ter = map.terrain || {};
        const baseFn = ter.baseFn
          ? ter.baseFn(noise, track.bounds.cx, track.bounds.cz)
          : (x, z) => 3 + noise.fbm(x * 0.004, z * 0.004, 4) * 26 + Math.max(0, Math.hypot(x - track.bounds.cx, z - track.bounds.cz) - 650) * 0.18;
        const tintFn = ter.tintFn
          ? ter.tintFn(noise)
          : (x, z, h, col) => {
            const n = noise(x * 0.02, z * 0.02);
            col.setRGB(0.92 + n * 0.06, 0.96 + n * 0.04, 1.0);
          };
        const ground = buildGround(track, {
          base: baseFn,
          size: ter.size ?? 3200,
          seg: ter.seg ?? 200,
          flatR,
          texture: map.ground,
          colorAt: tintFn,
          repeat: ter.repeat ?? 22,
        });
        root.add(ground.mesh);
        groundFn = ground.heightAt;
        root.add(track.build(map.track, groundFn));
      }

      $('loadtxt').textContent = `正在搭建场边风景：${map.name}`;
      await nextFrame();
      if (seq !== this._loadSeq) return;

      const effectiveQ = this.isSoftwareGl ? 'low' : this.settings.quality;
      this.camera.far = map.hideOutdoor ? Math.min(9000, (map.fog?.[2] || 460) + 40) : 9000;
      this.camera.updateProjectionMatrix();
      this.renderer.shadowMap.enabled = !map.hideOutdoor && effectiveQ !== 'low';

      let sunDir = new THREE.Vector3(...(map.sky.sun || [0.3, 0.8, -0.4])).normalize();
      if (map.hideOutdoor) {
        this.skyMesh = null;
        this.cloudsGroup = null;
        this.scene.fog = new THREE.Fog(map.fog[0], map.fog[1], map.fog[2]);
        this.scene.background = new THREE.Color('#19060b');
        this.scene.environmentIntensity = 0.28;
        // 封闭腔道内改用提亮的半球光 + 平行光 + 管壁着色器解析补光，零 PointLight 显著减轻全屏片元开销
        const hemi = new THREE.HemisphereLight(map.hemi[0], map.hemi[1], map.hemi[2] * 1.18);
        root.add(hemi);
        this.hemiLight = hemi;
        const sun = new THREE.DirectionalLight(map.sky.sunColor, map.sky.sunI * 0.82);
        sun.castShadow = false;
        root.add(sun, sun.target);
        this.sun = sun;
        this.sunDir = sunDir;
        this.waters = [];
        this.tubeLight = null;
      } else {
        const builtSky = buildSky(map.sky);
        this.skyMesh = builtSky.sky;
        sunDir = builtSky.sunDir;
        root.add(builtSky.sky);
        if (!map.noClouds) {
          const clouds = buildClouds(rnd, { x: track.bounds.cx, z: track.bounds.cz }, 30);
          root.add(clouds);
          this.cloudsGroup = clouds;
        } else {
          this.cloudsGroup = null;
        }
        this.scene.fog = new THREE.Fog(map.fog[0], map.fog[1], map.fog[2]);
        this.scene.background = new THREE.Color(map.sky.horizon);
        this.scene.environmentIntensity = 0.28;
        const hemi = new THREE.HemisphereLight(map.hemi[0], map.hemi[1], map.hemi[2] * 0.62);
        root.add(hemi);
        this.hemiLight = hemi;
        const sun = new THREE.DirectionalLight(map.sky.sunColor, map.sky.sunI * 0.82);
        sun.castShadow = effectiveQ !== 'low';
        sun.shadow.mapSize.set(1024, 1024);
        const sc = sun.shadow.camera;
        sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 1; sc.far = 500;
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.04;
        root.add(sun, sun.target);
        this.sun = sun;
        this.sunDir = sunDir;
        if (map.water) {
          const water = buildWater(map.water, sunDir, map.sky.horizon, { x: track.bounds.cx, z: track.bounds.cz }, 7000);
          root.add(water);
          this.waters = [water];
        } else this.waters = [];
        if (map.mountains) {
          root.add(buildMountains(rnd, { x: track.bounds.cx, z: track.bounds.cz }, map.mountains));
        }
      }

      buildTrackPlugins(track, map.track, groundFn, root, map.name);
      const ctx = {
        track,
        mapCfg: map,
        batch: new Batch(),
        rnd,
        groundAt: groundFn,
        parent: root,
        updaters: [],
        quality: this.settings.quality,
        gasStations: map.track.gasStations || [],
      };
      this.gate = buildProps(id, ctx);
      ctx.batch.build(root);
      this.updaters = ctx.updaters;
      this.scene.add(root);
      this.level = root;
      this.track = track;
      this.groundAt = groundFn;
      this.hud.setupMinimap(track);
      this.menu?.updateMapPreview?.(track, map);
      this.fx.skids.clear();
      this.fx.poop.clear();
      this.fx.blood.clear();
      this.fx.ribbons.clear();
      this.fx.heavy.clear();
      this.audio.setSong(map.bgm);
      this.settings.song = map.bgm;

      if (this.state === 'menu') {
        $('loadtxt').textContent = `正在安排电脑车手上场：${map.name}`;
        await nextFrame();
        if (seq !== this._loadSeq) return;
        this.startDemo();
      }

      this.prewarmGpu();
    } finally {
      if (seq === this._loadSeq) {
        $('loading').classList.add('hidden');
        this.loading = false;
        this._menuBackdropDirty = true;
      }
    }
  }

  // 一次性预热所有贴图、几何顶点缓冲与管线状态，彻底消除第一圈路过新区域时的卡顿
  prewarmGpu() {
    if (!this.renderer || !this.scene || !this.camera) return;
    const savedVis = [];
    const savedCull = [];
    const textures = new Set();
    const collectMat = (m) => {
      if (!m) return;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) {
        if (m[k]) textures.add(m[k]);
      }
    };
    try {
      this.scene.traverse((o) => {
        if (!o.visible) {
          savedVis.push(o);
          o.visible = true;
        }
        if ((o.isMesh || o.isPoints || o.isSprite) && o.frustumCulled) {
          savedCull.push(o);
          o.frustumCulled = false;
        }
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(collectMat);
          else collectMat(o.material);
        }
      });

      if (typeof this.renderer.initTexture === 'function') {
        for (const tex of textures) {
          try { this.renderer.initTexture(tex); } catch { /* 忽略 */ }
        }
      }

      const prevSpasm = this.track?.tubeUniforms?.uHasSpasm?.value ?? 0;
      if (this.track?.tubeUniforms?.uHasSpasm) this.track.tubeUniforms.uHasSpasm.value = 1;

      this.renderer.compile(this.scene, this.camera);

      // 用 1x1 像素裁剪盒执行一次真正绘制，强制驱动立刻上传所有顶点缓冲并完成管线链接
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, 0, 1, 1);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setScissorTest(false);
      this.renderer.autoClear = prevAutoClear;

      if (this.track?.tubeUniforms?.uHasSpasm) this.track.tubeUniforms.uHasSpasm.value = prevSpasm;
    } catch {
      /* 忽略 */
    } finally {
      for (let i = 0; i < savedCull.length; i++) savedCull[i].frustumCulled = true;
      for (let i = 0; i < savedVis.length; i++) savedVis[i].visible = false;
    }
  }

  disposeLevel() {
    this.clearRacers();
    if (this.items) { this.items.dispose(); this.items = null; }
    disposeTrackPlugins(this.track);
    if (!this.level) return;
    this.level.traverse((o) => {
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    this.scene.remove(this.level);
    this.level = null;
  }

  clearRacers() {
    const disposeMat = (m) => { if (m && typeof m.dispose === 'function') m.dispose(); };
    for (const r of this.racers) {
      this.scene.remove(r.model);
      r.model.traverse((o) => {
        if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
        if (o.material && !o.isSprite) {
          if (Array.isArray(o.material)) o.material.forEach(disposeMat);
          else disposeMat(o.material);
        }
      });
    }
    this.racers = [];
    this.player = null;
  }

  makeRacers(withPlayer) {
    this.clearRacers();
    const S = this.settings;
    const isWild = S.mode === 'wild';
    const rnd = mulberry32((Date.now() & 0xffff) + 7);
    const diff = DIFFS[S.diff];
    const selectableSkins = CAR_SKINS.map((s, i) => i).filter((i) => CAR_SKINS[i].selectable !== false);
    const skins = selectableSkins.filter((i) => i !== S.skin);
    for (let i = skins.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [skins[i], skins[j]] = [skins[j], skins[i]]; }
    const total = this.map?.freeRoam ? 10 : 6;
    const playerSlot = withPlayer ? (this.map?.freeRoam ? 4 : 3) : -1;
    const aiCount = withPlayer ? total - 1 : total;
    const profiles = pickAIProfiles(aiCount, rnd);
    let ai = 0;
    for (let k = 0; k < total; k++) {
      const d = -14 - Math.floor(k / 2) * 11;
      const lat = (k % 2 ? 1 : -1) * (this.map?.freeRoam ? 8.0 : 5.5);
      let r;
      if (k === playerSlot) {
        const playerSkin = CAR_SKINS[S.skin];
        const model = buildCar(playerSkin, { isPlayer: true });
        r = new PlayerCar(this.track, model, '我', getRacerStatProfile(playerSkin.id, isWild));
        r.reset(d, lat);
      } else {
        const prof = profiles[ai % profiles.length];
        const skinIdx = withPlayer ? skins[ai % skins.length] : selectableSkins[k % selectableSkins.length];
        const skin = CAR_SKINS[skinIdx];
        const model = buildCar(skin, { name: prof.name });
        const skill = lerp(diff.skill[0], diff.skill[1], withPlayer ? rnd() : 0.8 + rnd() * 0.2);
        r = new AICar(this.track, model, prof, skill, rnd, getRacerStatProfile(skin.id, isWild));
        r.reset(d, lat);
        ai++;
      }
      r.slot = k;
      r.lapTimes = [];
      r.items = [];
      r.itemTimer = 2 + rnd() * 2;
      r.finished = false;
      r.finishTime = 0;
      r.stats = { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };
      if (r.isPlayer) {
        r.lapsDone = -1;
        r.owed = true;
        r.half = false;
        r.peakLapF = 0;
        r.prevFinishAlong = null;
        r.lastD = r.d;
        this.resetKeyPoints(r, true);
        this.player = r;
      }
      this.scene.add(r.model);
      this.racers.push(r);
    }
    for (const r of this.racers) this.updateProgress(r, true);
    this.standings = [...this.racers];
    spawnKidneyGuards(this);
  }

  makeNetRacers(msg) {
    this.clearRacers();
    const S = this.settings;
    const isWild = S.mode === 'wild';
    const rnd = mulberry32(msg.seed || 1);
    const diff = DIFFS[S.diff] || DIFFS[1];
    const selectableSkins = CAR_SKINS.map((s, i) => i).filter((i) => CAR_SKINS[i].selectable !== false);
    const fillAI = msg.cfg?.fillAI !== false;
    const humans = msg.players || [];
    const baseCap = this.map?.freeRoam ? 10 : 6;
    const total = fillAI ? Math.max(baseCap, humans.length) : humans.length;
    const aiNeeded = Math.max(0, total - humans.length);
    const profiles = pickAIProfiles(Math.max(1, aiNeeded), rnd);
    const humanBySlot = new Map(humans.map((p, idx) => [typeof p.slot === 'number' ? p.slot : idx, p]));

    let ai = 0;
    for (let k = 0; k < total; k++) {
      const d = -14 - Math.floor(k / 2) * 11;
      const lat = (k % 2 ? 1 : -1) * (this.map?.freeRoam ? 8.0 : 5.5);
      const hp = humanBySlot.get(k);
      let r;
      if (hp) {
        const skinIdx = clamp(hp.skin ?? 0, 0, CAR_SKINS.length - 1);
        const skin = CAR_SKINS[skinIdx] || CAR_SKINS[0];
        if (hp.id === this.net.selfId) {
          const model = buildCar(skin, { isPlayer: true });
          r = new PlayerCar(this.track, model, hp.name || '我', getRacerStatProfile(skin.id, isWild));
          r.netId = hp.id;
          r.reset(d, lat);
        } else {
          const model = buildCar(skin, { name: hp.name || '队友' });
          r = new RemoteCar(this.track, model, hp.name || '队友', getRacerStatProfile(skin.id, isWild), {
            isHuman: true,
            netId: hp.id,
            slot: k,
          });
          r.reset(d, lat);
        }
      } else {
        const prof = profiles[ai % profiles.length];
        const skinIdx = selectableSkins[(ai + k) % selectableSkins.length];
        const skin = CAR_SKINS[skinIdx];
        const skill = lerp(diff.skill[0], diff.skill[1], 0.35 + rnd() * 0.65);
        const stats = getRacerStatProfile(skin.id, isWild);
        const model = buildCar(skin, { name: prof.name });
        if (this.netIsHost) {
          r = new AICar(this.track, model, prof, skill, rnd, stats);
        } else {
          r = new RemoteCar(this.track, model, prof.name, stats, { isHuman: false, netId: null, slot: k });
          r.profile = prof;
        }
        r.reset(d, lat);
        ai++;
      }
      r.slot = k;
      r.lapTimes = [];
      r.items = [];
      r.itemTimer = 2 + rnd() * 2;
      r.finished = false;
      r.finishTime = 0;
      r.stats = { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };
      if (r.isPlayer) {
        r.lapsDone = -1;
        r.owed = true;
        r.half = false;
        r.peakLapF = 0;
        r.prevFinishAlong = null;
        r.lastD = r.d;
        this.resetKeyPoints(r, true);
        this.player = r;
      }
      this.scene.add(r.model);
      this.racers.push(r);
    }
    for (const r of this.racers) this.updateProgress(r, true);
    this.standings = [...this.racers];
    if (this.netIsHost) spawnKidneyGuards(this);
  }

  async startNetRace(msg) {
    if (!msg || !msg.cfg) return;
    this.audio.init();
    this.isNetRace = true;
    this.netIsHost = msg.hostId === this.net.selfId;
    this.pauseMenuOpen = false;
    this._netSeed = msg.seed || 1;
    this.settings.map = msg.cfg.map;
    this.settings.mode = msg.cfg.mode;
    this.settings.laps = msg.cfg.laps;
    this.settings.diff = msg.cfg.diff ?? 1;
    this.menu._menuRefresh?.();

    if (this.map?.id !== msg.cfg.map || !this.track) {
      await this.loadMap(msg.cfg.map);
    }
    if (!this.track) return;

    ['menu', 'pause', 'result'].forEach((i) => $(i).classList.add('hidden'));
    $('restart')?.classList.add('hidden');
    if ($('quit')) $('quit').textContent = '退屋回大厅';
    this.itemMode = this.settings.mode === 'item';
    const free = !!this.map?.freeRoam;
    const isOneLap = !free && this.settings.laps <= 1;
    if (this.track) this.track.totalLaps = Math.max(1, this.settings?.laps || 3);
    this.track?.setSuperGateClosed?.(isOneLap);
    this.makeNetRacers(msg);
    if (this.items) this.items.dispose();
    this.items = new ItemSystem(this.scene, this.track, this, mulberry32((msg.seed || 1) + 101), { spawnBoxes: this.itemMode || free });
    this._hudShowItems = !!(this.itemMode || free);
    this.hud.setItemMode(this.itemMode, free);
    this.hud.show(true);
    $('touch').classList.toggle('hidden', !IS_TOUCH);
    this.fx.skids.clear();
    this.fx.poop.clear();
    this.fx.blood.clear();
    this.fx.ribbons.clear();
    this.fx.heavy.clear();
    const remSec = clamp((msg.raceStartMs - this.net.serverNow) / 1000, 0, 3.0);
    this.state = remSec > 0.05 ? 'countdown' : 'race';
    this.cdT = Math.max(0, 3.0 - remSec);
    this.cdShown = -1;
    this.raceTime = remSec > 0.05 ? 0 : Math.max(0, (this.net.serverNow - msg.raceStartMs) / 1000);
    this.firstFinish = -1;
    this.startBoostReady = false;
    this.startTried = false;
    this.waitCancelled = false;
    this.resultShown = false;
    this.wantedCooldown = 0;
    resetTrackPlugins(this.track, this.racers, this.scene, this);
    this.hud.clearFilth();
    this.camCtrl.snap();
    this.prewarmGpu();
    this.audio.setSong(this.settings.song ?? this.map.bgm);
    this.audio.startMusic();
    this.gate?.set?.(0);
    this.last = performance.now();
    $('keys').classList.remove('hidden');
    clearTimeout(this.keysT);
    this.keysT = setTimeout(() => $('keys').classList.add('hidden'), 18000);
    if (this.player) this.net.sendRaceState(packRacerSnapshot(this.player), null, true);
  }

  startDemo() {
    if (!this.track) return;
    this.isNetRace = false;
    this.state = 'menu';
    this.track.totalLaps = Math.max(1, this.settings?.laps || 3);
    this.track.setSuperGateClosed?.(false);
    this.makeRacers(false);
    this.raceTime = 0;
    this.demoTarget = 0;
    this.demoT = 0;
    if (this.items) { this.items.dispose(); this.items = null; }
  }

  startRace() {
    if (this.loading) return;
    this.isNetRace = false;
    this.pauseMenuOpen = false;
    $('restart')?.classList.remove('hidden');
    if ($('quit')) $('quit').textContent = '返回大厅';
    this.audio.init();
    ['menu', 'pause', 'result'].forEach((i) => $(i).classList.add('hidden'));
    this.itemMode = this.settings.mode === 'item';
    const free = !!this.map?.freeRoam;
    const isOneLap = !free && this.settings.laps <= 1;
    if (this.track) this.track.totalLaps = Math.max(1, this.settings?.laps || 3);
    this.track?.setSuperGateClosed?.(isOneLap);
    this.makeRacers(true);
    if (this.items) this.items.dispose();
    this.items = new ItemSystem(this.scene, this.track, this, mulberry32(Date.now() & 0xffff), { spawnBoxes: this.itemMode || free });
    this._hudShowItems = !!(this.itemMode || free);
    this.hud.setItemMode(this.itemMode, free);
    this.hud.show(true);
    $('touch').classList.toggle('hidden', !IS_TOUCH);
    this.fx.skids.clear();
    this.fx.poop.clear();
    this.fx.blood.clear();
    this.fx.ribbons.clear();
    this.fx.heavy.clear();
    this.state = 'countdown';
    this.cdT = 0;
    this.cdShown = -1;
    this.raceTime = 0;
    this.firstFinish = -1;
    this.startBoostReady = false;
    this.startTried = false;
    this.waitCancelled = false;
    this.resultShown = false;
    this.wantedCooldown = 0;
    resetTrackPlugins(this.track, this.racers, this.scene, this);
    this.hud.clearFilth();
    this.camCtrl.snap();
    this.prewarmGpu();
    this.audio.setSong(this.settings.song ?? this.map.bgm);
    this.audio.startMusic();
    this.gate?.set?.(0);
    this.last = performance.now();
    $('keys').classList.remove('hidden');
    clearTimeout(this.keysT);
    this.keysT = setTimeout(() => $('keys').classList.add('hidden'), 18000);
  }

  // ---------- 主循环 ----------
  loop() {
    requestAnimationFrame(() => this.loop());
    try {
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (this.state === 'menu' && !$('menu').classList.contains('hidden')) {
        if (this._menuBackdropDirty && this.track && !this.loading) {
          this.time += DT;
          this.step(DT, NO_INPUT);
          this.camCtrl.render(DT);
          this._menuBackdropDirty = false;
        } else {
          this.menu.renderPreview(dt);
        }
        return;
      }
      this.time += dt;
      const inp = this.input.frame();
      if (this.state !== 'paused') this.step(dt, inp);
      this.camCtrl.render(dt);
    } catch (e) {
      console.error('渲染主循环报错：', e);
    }
  }

  step(dt, inp) {
    const st = this.state;
    const racing = st === 'race';
    if (st === 'countdown') {
      this.cdT += dt;
      const n = Math.floor(this.cdT);
      if (n !== this.cdShown && n <= 3) {
        this.cdShown = n;
        this.hud.countdown(n < 3 ? String(3 - n) : 'GO!');
        this.gate?.set?.(n < 3 ? n + 1 : 4);
        this.audio.play(n < 3 ? 'count' : 'go');
      }
      if (inp.upPressed && !this.startTried) {
        this.startTried = true;
        if (this.cdT > 2.72) this.startBoostReady = true;
      }
      if (inp.left || inp.right || inp.down || inp.shift || inp.up || inp.wPressed || inp.nitroPressed || inp.swapPressed || inp.attackLeftPressed || inp.attackRightPressed) {
        this.waitCancelled = true;
      }
      if (this.cdT >= 3) {
        this.state = 'race';
        this.raceTime = 0;
        for (const r of this.racers) r.lapStart = 0;
        if (this.startBoostReady) this.applyStartBoost();
        setTimeout(() => this.hud.countdown(''), 700);
      }
    }
    if (st === 'finish' || st === 'menu') this.raceTime += dt;
    if (st === 'race') {
      this.raceTime += dt;
      if (inp.upPressed && !this.startTried && this.raceTime < 0.28) { this.startTried = true; this.applyStartBoost(); }
      if (inp.upPressed) this.startTried = true;
    }

    const P = this.player;
    let pin = (this.isNetRace && this.pauseMenuOpen) ? NO_INPUT : inp;
    if (P) {
      if (P.finished || this.resultShown) pin = this.autopilot(P);
      else if (IS_TOUCH && racing) this.input.touch.up = true;
      if (IS_TOUCH && !racing) this.input.touch.up = false;
      if (pin.resetPressed && racing && !P.finished && P.resetT <= 0) {
        if (P.trainAirT > 0 || P.trainLockT > 0 || P.blastAirLockT > 0 || P.dungBallT > 0) this.audio.play('wrong');
        else this.resetPlayer();
      }
      if (this.items && racing && !P.finished) {
        if (this.itemMode) {
          if (pin.nitroPressed) this.items.use(P);
          if (pin.swapPressed) this.items.swap(P);
        } else {
          if (pin.nitroPressed && P.nitroCount <= 0 && P.items.length > 0) this.items.use(P);
          if (pin.swapPressed) this.items.swap(P);
        }
      }
    }

    const active = st === 'race' || st === 'finish';
    const aiActive = st === 'race' || st === 'menu' || st === 'finish';
    this.acc = Math.min(this.acc + dt, DT * 2);
    let first = true;
    const noEdge = { ...pin, upPressed: false, wPressed: false, nitroPressed: false, swapPressed: false, attackLeftPressed: false, attackRightPressed: false, resetPressed: false };
    while (this.acc >= DT) {
      this.acc -= DT;
      if (P) P.update(DT, first ? pin : noEdge, active, this.itemMode);
      first = false;
      for (const r of this.racers) {
        if (!r.isPlayer) r.update(DT, aiActive, this.raceTime, this.rubber(r), this.racers);
      }
      collideRacers(this);
      if (racing || st === 'finish') stepTrackPluginsFixed(this);
    }

    if (racing || st === 'finish') resolveAttacks(this, dt);
    const syncOpts = { isCountdown: this.state === 'countdown', waitCancelled: this.waitCancelled };
    const camPos = this.camera.position;
    for (const r of this.racers) {
      if (r.isKidneyGuard) {
        const d2 = (r.x - camPos.x) ** 2 + (r.y - camPos.y) ** 2 + (r.z - camPos.z) ** 2;
        const vis = r.guardState !== 'idle' || d2 < 185 * 185;
        r.model.visible = vis;
        if (!vis) continue;
      }
      r.syncModel(dt, syncOpts);
      this.updateProgress(r);
    }

    if (this.isNetRace && P && this.net?.connected && (st === 'countdown' || st === 'race' || st === 'finish')) {
      const aiList = this.netIsHost
        ? this.racers.filter((r) => !r.isPlayer && !r.isRemote && !r.isPolice && !r.isKidneyGuard).map((r) => packRacerSnapshot(r))
        : null;
      this.net.sendRaceState(packRacerSnapshot(P), aiList);
    }

    if (!this.standings) this.standings = [];
    this.standings.length = 0;
    for (let i = 0; i < this.racers.length; i++) {
      const rr = this.racers[i];
      if (!rr.isPolice && !rr.isKidneyGuard) this.standings.push(rr);
    }
    this.standings.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });

    if (this.items && (racing || st === 'finish')) {
      this.items.update(dt, this.racers, this.standings);
      for (const r of this.racers) if (!r.isPlayer && !r.isPolice && !r.isKidneyGuard && !r.finished) this.items.aiThink(r, dt, this.standings);
    }
    if (P) this.handleEvents(P);

    updateTrackPluginsFrame(this, dt, { racing, railActive: racing || st === 'menu' || st === 'finish' });

    this.emitEffects(dt);
    this.fx.smoke.update(dt);
    this.fx.glow.update(dt);
    this.fx.skids.update();
    this.fx.poop.update(dt, this.groundAt);
    this.fx.blood.update(dt, this.groundAt);
    this.fx.ribbons.update(dt);
    this.fx.heavy.update(dt, this.groundAt);
    for (const u of this.updaters) u(dt, this.time, this.camera.position, this.racers);
    for (const w of this.waters) w.material.uniforms.uTime.value = this.time;

    for (let i = this.racers.length - 1; i >= 0; i--) {
      const r = this.racers[i];
      if (!r.policeGone) continue;
      const disposeMat = (m) => { if (m && typeof m.dispose === 'function') m.dispose(); };
      this.scene.remove(r.model);
      r.model.traverse((o) => {
        if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
        if (o.material && !o.isSprite) {
          if (Array.isArray(o.material)) o.material.forEach(disposeMat);
          else disposeMat(o.material);
        }
      });
      this.racers.splice(i, 1);
    }

    if (P && (racing || st === 'finish' || st === 'countdown')) this.updateRaceHUD(dt);
    if (P && (racing || st === 'finish')) this.hud.updateFilth(dt, P.charStats?.filthClearMult ?? 1.0, P.dungBallT > 0);
    if (st === 'race' || st === 'finish') this.checkRaceEnd(dt);

    const wantedActive = st === 'race' && this.racers.some((r) => r.isPolice && r.policeTarget === P && !r.policeStunned && !r.policeGone);
    this.hud.setWanted(wantedActive);

    if (P && st !== 'menu') {
      const charType = getRacerCharType(P);
      this.audio.setEngine(Math.min(1.2, Math.abs(P.s) / TUNE.vmaxNitro), st === 'countdown' ? (this.input.has(...this.input.codesFor('up')) ? 1 : 0) : P.throttle, P.boosting, P.drifting && !P.airborne, true, charType);
      this.audio.setWanted(wantedActive);
    } else this.audio.silence();
  }

  rubber(r) {
    if (!this.player || this.state === 'menu') return 1;
    const diff = DIFFS[this.settings.diff];
    const gap = r.progress - this.player.progress;
    if (gap > 0) return Math.max(diff.rubber[0], 1 - gap * 0.00045);
    return Math.min(diff.rubber[1], 1 - gap * 0.0004);
  }

  applyStartBoost() {
    const P = this.player;
    const charType = getRacerCharType(P);
    P.startBoost = 1.4;
    P.s = Math.max(P.s, 16);
    P.standBoostCd = 1.5;
    P.standstillReady = false;
    this.hud.message('起步加速!', '#ffd23a');
    this.audio.playBoost('small', charType);
    if (getCharConfig(charType).fx?.boostMode === 'poop') {
      this.fx.poopBurst(P, 12, 1.1);
    }
  }

  resetPlayer() {
    const P = this.player;
    if (!P || P.resetT > 0 || P.trainAirT > 0 || P.trainLockT > 0 || P.blastAirLockT > 0 || P.dungBallT > 0) return;
    let resetD = P.d;
    if ((P.volcanoFreefall || (P.volcanoSlopeT || 0) > 0) && Number.isFinite(P.lastSafeRoadD)) {
      const L = this.track.length || 1;
      resetD = ((P.lastSafeRoadD - 8) % L + L) % L;
      if (this.track.jumpGap) {
        for (let step = 0; step < 30; step++) {
          const idx = Math.floor(resetD / this.track.ds) % this.track.N;
          if (!this.track.jumpGap[idx]) break;
          resetD = ((resetD - 6) % L + L) % L;
        }
      }
    }
    const s = this.track.sample(resetD, {});
    this.fx.burst(P.x, P.y + 0.8, P.z, 0x38bdf8);
    if (!P.startReset(s)) return;
    this.audio.play('reset');
    this.hud.message('复位', '#ffffff', true);
  }

  autopilot(r) {
    if (r.tubeMode) {
      const e = wrapAngle(-r.relH + (r.theta || 0) * 0.45);
      return { ...NO_INPUT, up: Math.abs(r.s) < 38, left: e > 0.04, right: e < -0.04 };
    }
    const s = this.track.sample(r.d + 18, {});
    const want = Math.atan2(s.x - r.x, s.z - r.z);
    const e = wrapAngle(want - r.h);
    return { ...NO_INPUT, up: Math.abs(r.s) < 38, left: e > 0.04, right: e < -0.04 };
  }

  resetKeyPoints(r, syncVisual = false) {
    const kps = this.track?.keyPoints;
    const n = Array.isArray(kps) ? kps.length : 0;
    const totalLaps = Math.max(1, this.settings?.laps || 3);
    if (this.track) this.track.totalLaps = totalLaps;
    const lapNow = (r.lapsDone || 0) + 1;
    const hasPhases = n > 0 && kps.some((k) => k.phase === 'final') && kps.some((k) => k.phase === 'early');
    const isFinalRoute = hasPhases && totalLaps >= 2 && lapNow >= totalLaps;
    r.keyPointsHit = n ? new Array(n).fill(false) : null;
    r.keyPointsActive = n ? kps.map((k) => (!hasPhases || totalLaps < 2 ? true : (isFinalRoute ? k.phase === 'final' : k.phase === 'early'))) : null;
    r.keyPointsRequired = r.keyPointsActive ? r.keyPointsActive.filter(Boolean).length : 0;
    r.keyPointsCount = 0;
    r.keyPointsFinalRoute = isFinalRoute;
    r.lapMissingToastAt = -10;
    if (syncVisual && n) {
      if (this.track) this.track.isFinalWaterfallLap = isFinalRoute;
      for (let i = 0; i < n; i++) {
        kps[i].setActive?.(r.keyPointsActive[i]);
        kps[i].setHit?.(false);
      }
    }
  }

  // ---------- 进度 / 圈数 ----------
  updateProgress(r, init = false) {
    if (r.isRemote) return;
    const L = this.track.length;
    if (r.isPlayer) {
      const tr = this.track;
      const kps = Array.isArray(tr.keyPoints) && tr.keyPoints.length ? tr.keyPoints : null;
      const fx0 = tr.px[0], fz0 = tr.pz[0];
      const ftx = tr.tx[0], ftz = tr.tz[0];
      const frx = tr.rx[0], frz = tr.rz[0];
      const alongNow = (r.x - fx0) * ftx + (r.z - fz0) * ftz;
      const latNow = (r.x - fx0) * frx + (r.z - fz0) * frz;
      const prevAlong = r.prevFinishAlong;
      r.prevFinishAlong = alongNow;

      let d = r.d;
      if (init) {
        r.peakLapF = 0;
        r.lastD = d;
        if (kps) this.resetKeyPoints(r, true);
      } else if (!r.finished && r.trainAirT <= 0 && !r.onMountain) {
        // 动态路线打卡判定：前几圈走外环四个高山点，最后一圈切换走中央大瀑布穿心两个点！
        if (kps) {
          if (!r.keyPointsHit || r.keyPointsHit.length !== kps.length || !r.keyPointsActive) {
            this.resetKeyPoints(r, true);
          }
          const req = r.keyPointsRequired || kps.length;
          for (let ki = 0; ki < kps.length; ki++) {
            if (!r.keyPointsActive[ki] || r.keyPointsHit[ki]) continue;
            const kp = kps[ki];
            const dx = r.x - kp.x, dz = r.z - kp.z;
            const rad = kp.radius || 28;
            if (dx * dx + dz * dz <= rad * rad) {
              r.keyPointsHit[ki] = true;
              r.keyPointsCount = (r.keyPointsCount || 0) + 1;
              kp.setHit?.(true);
              this.audio.play('item');
              this.fx.burst(kp.x, kp.y + 3.5, kp.z, 0x28ff8c);
              const left = req - r.keyPointsCount;
              if (left > 0) {
                this.hud.message(`踩到${kp.title} 还差${left}个点`, '#52ffa8', true);
              } else {
                this.hud.message(r.keyPointsFinalRoute ? '瀑布穿心点全踩齐了 冲线拿第一' : '本圈点位全踩齐了 快冲线', '#ffd23a', true);
              }
            }
          }
        }

        const reqNow = r.keyPointsRequired || (kps ? kps.length : 0);
        // 1) 忽略高度的二维终点线平面判定：无论贴地还是飞过终点，满足本圈点位条件即进圈/完赛
        const corridorW = tr.noWalls ? (tr.halfW || 14) + 180 : (tr.halfW || 14) + 45;
        const crossedPlane =
          prevAlong !== null &&
          prevAlong <= 0 &&
          alongNow > 0 &&
          alongNow - prevAlong < 220 &&
          Math.abs(latNow) <= corridorW;

        let countedByPlane = false;
        if (crossedPlane) {
          if (r.owed) {
            r.lapsDone++;
            r.owed = false;
            r.peakLapF = 0;
            d = clamp(alongNow, 0, 0.2 * L);
            r.d = d;
            r.lastD = d;
            r.lastSafeRoadD = d;
            countedByPlane = true;
          } else if (kps) {
            if ((r.keyPointsCount || 0) >= reqNow) {
              r.lapsDone++;
              r.half = false;
              r.peakLapF = 0;
              d = clamp(alongNow, 0, 0.2 * L);
              r.d = d;
              r.lastD = d;
              r.lastSafeRoadD = d;
              countedByPlane = true;
              this.resetKeyPoints(r, true);
              this.onLap(r);
              if (!r.finished && r.keyPointsFinalRoute) {
                this.hud.message('最后一圈改走瀑布穿心路 踩两个瀑布点冲线', '#2ef2ff', true);
              }
            } else if (this.raceTime - (r.lapMissingToastAt || -10) > 2.2) {
              r.lapMissingToastAt = this.raceTime;
              const miss = reqNow - (r.keyPointsCount || 0);
              this.hud.message(`还差${miss}个点没踩 不算一圈`, '#ff7b54', true);
            }
          } else if (r.half && ((r.peakLapF || 0) >= 0.70 || r.lastD >= 0.70 * L)) {
            r.lapsDone++;
            r.half = false;
            r.peakLapF = 0;
            d = clamp(alongNow, 0, 0.2 * L);
            r.d = d;
            r.lastD = d;
            r.lastSafeRoadD = d;
            countedByPlane = true;
            this.onLap(r);
          }
        }

        // 2) 常规沿赛道里程回绕判定
        if (!countedByPlane && !r.volcanoFreefall) {
          const highEnough = r.lastD > 0.75 * L || ((r.peakLapF || 0) >= 0.78 && r.lastD > 0.55 * L);
          if (highEnough && d < 0.25 * L) {
            if (r.owed) {
              r.lapsDone++;
              r.owed = false;
              r.peakLapF = 0;
            } else if (kps) {
              if ((r.keyPointsCount || 0) >= reqNow) {
                r.lapsDone++;
                r.half = false;
                r.peakLapF = 0;
                this.resetKeyPoints(r, true);
                this.onLap(r);
                if (!r.finished && r.keyPointsFinalRoute) {
                  this.hud.message('最后一圈改走瀑布穿心路 踩两个瀑布点冲线', '#2ef2ff', true);
                }
              } else if (this.raceTime - (r.lapMissingToastAt || -10) > 2.2) {
                r.lapMissingToastAt = this.raceTime;
                const miss = reqNow - (r.keyPointsCount || 0);
                this.hud.message(`还差${miss}个点没踩 不算一圈`, '#ff7b54', true);
              }
            } else if (r.half) {
              r.lapsDone++;
              r.half = false;
              r.peakLapF = 0;
              this.onLap(r);
            }
          } else if (!kps && r.lastD < 0.25 * L && d > 0.75 * L) {
            r.lapsDone--;
            r.owed = true;
          }
          if (d > 0.4 * L && d < 0.6 * L) r.half = true;
          if (!r.owed && r.half && d / L > (r.peakLapF || 0)) {
            r.peakLapF = d / L;
          }
          r.lastD = d;
        }
      }
      if (kps) {
        const cnt = r.keyPointsCount || 0;
        const req = Math.max(1, r.keyPointsRequired || kps.length);
        const frac = cnt >= req
          ? 0.90 + 0.09 * clamp(d / L, 0, 1)
          : (cnt / req) * 0.86 + 0.08 * clamp(d / L, 0, 1);
        r.progress = r.lapsDone * L + frac * L;
      } else {
        r.progress = r.lapsDone * L + d;
      }
    } else {
      const laps = Math.floor(r.dist / L);
      if (!init && r.lapsDone !== undefined && laps > r.lapsDone && laps >= 1) { r.lapsDone = laps; this.onLap(r); }
      r.lapsDone = laps;
      r.progress = r.dist;
    }
    if (
      !init &&
      !this.map?.freeRoam &&
      this.settings.laps <= 1 &&
      this.state === 'race' &&
      !r.isPolice &&
      !r.isKidneyGuard &&
      !r.isRemote &&
      this.track?.volcanoEruption &&
      !this.track.volcanoEruption.active &&
      r.d > 0.45 * L &&
      r.d < 0.88 * L
    ) {
      triggerVolcanoEruption(this.track, this);
    }
  }

  onLap(r) {
    if (r.isPolice || r.isKidneyGuard || r.isRemote || (this.state !== 'race' && this.state !== 'finish')) return;
    const t = this.raceTime - (r.lapStart || 0);
    r.lapStart = this.raceTime;
    r.lapTimes.push(t);
    if (this.map?.freeRoam) {
      if (r.isPlayer) {
        const best = Math.min(...r.lapTimes);
        this.audio.play('lap');
        this.hud.message(`第 ${r.lapsDone} 圈 ${formatTime(t)}${t <= best && r.lapTimes.length > 1 ? ' 更快了!' : ''}`, '#6dff9e', true);
      }
      return;
    }
    const laps = this.settings.laps;
    if (r.lapsDone >= laps && !r.finished) {
      r.finished = true;
      r.finishTime = this.raceTime;
      if (this.firstFinish < 0) this.firstFinish = this.raceTime;
      if (this.isNetRace && r.isPlayer && this.net) {
        const best = r.lapTimes.length ? Math.min(...r.lapTimes) : r.finishTime;
        this.net.sendFinish(r.finishTime, best);
      }
      const charCfg = getCharConfig(getRacerCharType(r));
      if (charCfg.fx?.finishMode === 'poopFountain') {
        this.fx.poopFountain(r, 26);
        if (r.isPlayer) this.audio.play('fartNitro');
      }
      if (r.isPlayer) {
        this.hud.finalCount('');
        this.hud.message('完成比赛', '#ffd23a');
        this.audio.play('finish');
        this.state = 'finish';
        this.finishT = 0;
      }
      return;
    }
    if (laps > 1 && r.lapsDone === laps - 1 && this.track?.hasOpenSuperGate?.()) {
      const closedNames = this.track.setSuperGateClosed(true);
      const label = closedNames[0] || '超级近道';
      this.hud.message(`${label}已关闭`, '#ff4b5c');
      this.audio.play('wanted');
      if (this.isNetRace && (r.isPlayer || (!r.isRemote && this.netIsHost)) && this.net) {
        this.net.sendGateClose(label);
      }
    }
    if (laps > 1 && r.lapsDone === laps - 1 && this.track?.volcanoEruption && !this.track.volcanoEruption.active) {
      triggerVolcanoEruption(this.track, this);
    }
    if (r.isPlayer) {
      const best = Math.min(...r.lapTimes);
      this.audio.play('lap');
      this.hud.message(`第 ${r.lapsDone} 圈 ${formatTime(t)}${t <= best && r.lapTimes.length > 1 ? ' 最佳' : ''}`, '#6dff9e', true);
      if (r.lapsDone === laps - 1) setTimeout(() => this.hud.message('最后一圈', '#ff5fa8'), 900);
    }
  }

  checkRaceEnd(dt) {
    if (this.map?.freeRoam) return;
    const P = this.player;
    if (this.resultShown) return;
    const laps = Math.max(1, this.settings.laps || 1);
    // 冲线后等待倒计时：1圈多等10秒，此后每多1圈额外多等15秒
    const waitSec = 10 + (laps - 1) * 15;
    if (this.state === 'finish') {
      this.finishT += dt;
      const allDone = this.standings.every((r) => r.finished);
      if (this.finishT > 4 && (allDone || this.raceTime - this.firstFinish > waitSec || this.finishT > waitSec + 2)) {
        this.resultShown = true;
        this.state = 'finish';
        this.hud.finalCount('');
        this.menu.showResults({ standings: this.standings, player: P, trackLength: this.track.length, laps: this.settings.laps });
      }
      return;
    }
    if (this.firstFinish >= 0 && !P.finished) {
      const left = waitSec - (this.raceTime - this.firstFinish);
      this.hud.finalCount(`有人冲线了 剩余 ${Math.max(0, Math.ceil(left))} 秒`);
      if (left <= 0) {
        this.resultShown = true;
        this.state = 'finish';
        this.hud.finalCount('');
        this.menu.showResults({ standings: this.standings, player: P, trackLength: this.track.length, laps: this.settings.laps });
      }
    }
  }

  racerAhead(r) {
    const i = this.standings.indexOf(r);
    return i > 0 ? this.standings[i - 1] : null;
  }

  missileTargetFor(r) {
    let bestCop = null;
    let bestDist = Infinity;
    for (const c of this.racers) {
      if (!c.isPolice || c.policeStunned || c.policeGone) continue;
      if (c.policeTarget && c.policeTarget !== r) continue;
      const d = Math.hypot(c.x - r.x, c.z - r.z);
      if (d < bestDist) {
        bestDist = d;
        bestCop = c;
      }
    }
    if (bestCop) return bestCop;
    return this.racerAhead(r);
  }

  sfx(name, r) {
    const P = this.player;
    if (!P) return;
    const d = Math.hypot(r.x - P.x, r.z - P.z);
    if (d < 120) this.audio.play(name);
  }

  onItemGet() { this.audio.play('item'); }
  onMissileLock() { this.missileWarn = 1.6; this.audio.play('wrong'); }

  // ---------- 玩家事件 → 提示/音效/特效 ----------
  handleEvents(P) {
    const st = P.stats;
    st.top = Math.max(st.top, P.speedKmh);
    const charType = getRacerCharType(P);
    const isPoopBoost = getCharConfig(charType).fx?.boostMode === 'poop';
    for (const e of P.events) {
      switch (e.type) {
        case 'driftStart': st.drift++; break;
        case 'smallBoost':
          st.small++;
          if (e.data.perfect) st.perfect++;
          this.hud.message(e.data.perfect ? '完美小喷!' : '小喷!', '#ff9a1f');
          this.audio.playBoost('small', charType);
          if (isPoopBoost) this.fx.poopBurst(P, e.data.perfect ? 14 : 10, 1.05);
          else this.fx.boostBurst(P, 0xffa040);
          break;
        case 'landBoost':
          st.small++;
          this.hud.message('落地喷!', '#ff9a1f');
          this.audio.playBoost('small', charType);
          if (isPoopBoost) this.fx.poopBurst(P, 10, 1.0);
          else this.fx.boostBurst(P, 0xffa040);
          break;
        case 'double':
          st.double++;
          setTimeout(() => this.hud.message('双喷!!', '#ff5fa8'), 120);
          this.audio.playBoost('double', charType);
          if (isPoopBoost) this.fx.poopBurst(P, 16, 1.3);
          break;
        case 'nitro':
          st.nitro++;
          this.hud.message('氨气加速!', '#27c7ff');
          this.audio.playBoost('nitro', charType);
          if (isPoopBoost) this.fx.poopBurst(P, 24, 1.55);
          else this.fx.boostBurst(P, 0x39a8ff);
          this.addShake(0.25);
          break;
        case 'abyssFall':
          this.hud.message('掉下云层悬崖了', '#ff7b54', true);
          this.audio.play('reset');
          this.addShake(0.3);
          break;
        case 'gaugeFull':
          this.hud.message('集气完成 +1 氨气', '#7af0ff', true);
          this.audio.play('gauge');
          break;
        case 'crash':
          st.crash++;
          this.audio.play('crash', e.data.power);
          this.addShake(Math.min(0.9, e.data.power * 0.05));
          this.fx.sparks(e.data.x, P.y + 0.6, e.data.z, 18);
          break;
        case 'scrape':
          if (Math.random() < 0.3) this.fx.sparks(e.data.x, P.y + 0.5, e.data.z, 2);
          if (Math.random() < 0.08) this.audio.play('scrape');
          break;
        case 'land':
          if (e.data.air > 0.25) {
            this.audio.play('land', charType);
            this.addShake(0.3);
            this.fx.dust(P.x, P.y, P.z);
          }
          break;
        case 'pad':
          this.hud.message('加速带!', '#27c7ff', true);
          this.audio.playBoost('pad', charType);
          if (isPoopBoost) this.fx.poopBurst(P, 12, 1.1);
          break;
        case 'attackStart':
          this.audio.play('atkSwing');
          if (this.isNetRace && this.net) this.net.sendAttack(e.data.dir);
          break;
        case 'resetLand':
          this.fx.burst(e.data.x, e.data.y + 0.5, e.data.z, 0x38bdf8);
          this.fx.sparks(e.data.x, e.data.y + 0.35, e.data.z, 16);
          this.addShake(0.28);
          break;
        case 'standStartBoost':
          this.applyStartBoost();
          break;
        case 'springPad':
          this.audio.play(e.data.style === 'mushroom' ? 'mushroomJump' : 'springJump');
          if (isPoopBoost) this.fx.poopBurst(P, 12, 1.1);
          else this.fx.boostBurst(P, 0xffaa33);
          this.fx.burst(e.data.x, e.data.y + 1.0, e.data.z, e.data.style === 'mushroom' ? 0xff4858 : 0xff9d1a);
          this.addShake(0.32);
          break;
        case 'trainLand':
          this.audio.play('crash', 14);
          this.audio.play('land', charType);
          this.fx.dust(e.data.x, e.data.y, e.data.z);
          this.fx.sparks(e.data.x, e.data.y + 0.5, e.data.z, 22);
          this.addShake(0.72);
          break;
        case 'dungChurn':
          this.audio.play('dungChurn');
          this.addShake(0.32);
          break;
        case 'dungEscape':
          this.audio.play('dungEscape');
          this.addShake(0.55);
          break;
        case 'villiBreak':
          this.audio.play('villiBreak');
          this.addShake(0.28);
          break;
        case 'volcanoLavaSplash':
          this.audio.play('tankerBoom');
          this.fx.explode(e.data.x, e.data.y + 1.5, e.data.z);
          this.fx.sparks(e.data.x, e.data.y + 2.0, e.data.z, 26);
          this.addShake(0.85);
          this.hud.flash();
          break;
      }
    }
    P.events.length = 0;
  }

  updateRaceHUD(dt) {
    const P = this.player;
    const laps = this.settings.laps;
    if (!this._hudStandings) this._hudStandings = [];
    this._hudStandings.length = this.standings.length;
    for (let i = 0; i < this.standings.length; i++) {
      const r = this.standings[i];
      let row = this._hudStandings[i];
      if (!row) row = this._hudStandings[i] = { name: '', me: false, fin: false, color: '#ffffff' };
      row.name = r.name;
      row.me = r.isPlayer;
      row.fin = r.finished;
      row.color = '#' + r.model.userData.skin.body.toString(16).padStart(6, '0');
    }
    const free = !!this.map?.freeRoam;
    const wantShowItems = !!(this.itemMode || free || P.items.length > 0 || this.items?.flyingDrops?.length > 0);
    if (wantShowItems !== this._hudShowItems) {
      this._hudShowItems = wantShowItems;
      this.hud.setItemMode(this.itemMode, wantShowItems);
    }
    const lapNow = free ? Math.max(1, P.lapsDone + 1) : clamp(P.lapsDone + 1, 1, laps);
    const kpReq = P.keyPointsRequired || this.track?.keyPoints?.length || 0;
    const lapText = kpReq
      ? `第${lapNow}圈 踩${P.keyPointsCount || 0}/${kpReq}点`
      : (free ? `第 ${lapNow} 圈` : `${lapNow}/${laps}`);
    this.hud.update({
      lap: lapText,
      time: P.finished ? P.finishTime : this.state === 'countdown' ? 0 : this.raceTime,
      best: P.lapTimes.length ? Math.min(...P.lapTimes) : 0,
      kmh: P.speedKmh,
      rank: this.standings.indexOf(P) + 1,
      total: this.standings.length,
      gauge: P.gauge,
      nitro: P.nitroCount,
      standings: this._hudStandings,
      items: this.items ? P.items : null,
      nitroOn: P.nitroTime > 0,
      smallOn: P.smallBoost > 0 || P.startBoost > 0 || P.padTime > 0 || P.fireBoostT > 0,
    });
    this.hud.drawSpeedo(P.speedKmh, P.nitroTime > 0);
    this.hud.drawMinimap(this.racers, P);
    let warn = null;
    if (P.wrongWay > 1.2 && this.state === 'race') warn = '⚠ 方向错误！';
    if (this.missileWarn > 0) { this.missileWarn -= dt; warn = '⚠ 导弹锁定！'; }
    this.hud.warn(warn);
  }

  // ---------- 特效 ----------
  makeFx() {
    const pMax = IS_TOUCH || this.isSoftwareGl ? 700 : 1200;
    const smoke = new Particles(pMax, false);
    const glow = new Particles(pMax, true);
    const skids = new SkidMarks(3200);
    const poop = new PoopSpray(120);
    const blood = new BloodSpray(140);
    const ribbons = new AttackRibbons(280);
    const heavy = new HeavyHitFX(48, 10);
    const R = Math.random;
    return {
      smoke, glow, skids, poop, blood, ribbons, heavy,
      heavyHit(target, dirX, dirZ) {
        heavy.emitHit(target.x, target.y, target.z, dirX, dirZ, getRacerCharType(target));
      },
      bloodBurst(x, y, z, racer) {
        const sp = Math.abs(racer?.s || 18);
        const fxv = Math.sin(racer?.h || 0), fzv = Math.cos(racer?.h || 0);
        for (let i = 0; i < 24; i++) {
          const ang = R() * Math.PI * 2;
          const rad = 2.5 + R() * 8.5;
          blood.emit(
            x + (R() - 0.5) * 0.4,
            y + R() * 0.25,
            z + (R() - 0.5) * 0.4,
            Math.cos(ang) * rad + fxv * sp * 0.22,
            3.5 + R() * 7.5,
            Math.sin(ang) * rad + fzv * sp * 0.22,
            0.65 + R() * 0.45,
            0.85 + R() * 0.75
          );
        }
      },
      sparks(x, y, z, n) {
        for (let i = 0; i < n; i++) glow.emit(x, y, z, (R() - 0.5) * 16, R() * 7, (R() - 0.5) * 16, 0.4 + R() * 0.4, 0.5, 0.1, 1, 0.75 + R() * 0.25, 0.3, 1, 18, 1);
      },
      dust(x, y, z) {
        for (let i = 0; i < 24; i++) smoke.emit(x + (R() - 0.5) * 3, y + 0.3, z + (R() - 0.5) * 3, (R() - 0.5) * 8, R() * 2, (R() - 0.5) * 8, 1 + R(), 2, 6, 0.85, 0.8, 0.72, 0.5, -0.5, 1.5);
      },
      burst(x, y, z, color) {
        const c = new THREE.Color(color);
        for (let i = 0; i < 26; i++) glow.emit(x, y, z, (R() - 0.5) * 14, (R() - 0.2) * 10, (R() - 0.5) * 14, 0.5 + R() * 0.3, 1.2, 0.2, c.r, c.g, c.b, 1, 6, 2);
      },
      explode(x, y, z) {
        for (let i = 0; i < 40; i++) glow.emit(x, y, z, (R() - 0.5) * 22, R() * 14, (R() - 0.5) * 22, 0.5 + R() * 0.5, 3, 0.5, 1, 0.5 + R() * 0.4, 0.15, 1, 10, 2);
        for (let i = 0; i < 20; i++) smoke.emit(x, y, z, (R() - 0.5) * 8, R() * 6, (R() - 0.5) * 8, 1.2 + R(), 3, 9, 0.3, 0.3, 0.32, 0.6, -1, 1.5);
      },
      trail(x, y, z) {
        glow.emit(x, y, z, (R() - 0.5), (R() - 0.5), (R() - 0.5), 0.25, 1.2, 0.2, 1, 0.6, 0.2, 1);
        smoke.emit(x, y, z, (R() - 0.5), R(), (R() - 0.5), 0.8, 0.8, 3, 0.85, 0.85, 0.88, 0.4);
      },
      boostBurst(r, color) {
        const c = new THREE.Color(color);
        const wacky = r.model?.userData?.wacky;
        const count = wacky?.获取尾气喷口数?.() || 0;
        const nNozzles = count > 0 ? count : 1;
        const perNozzle = Math.ceil(14 / nNozzles);
        for (let si = 0; si < nNozzles; si++) {
          resolveExhaust(r, si, _nozzlePos, _nozzleDir, 2.2, 0.35, 0);
          for (let i = 0; i < perNozzle; i++) {
            glow.emit(
              _nozzlePos.x, _nozzlePos.y, _nozzlePos.z,
              (R() - 0.5) * 5 + _nozzleDir.x * 6,
              R() * 2 + _nozzleDir.y * 2,
              (R() - 0.5) * 5 + _nozzleDir.z * 6,
              0.22 + R() * 0.15, 0.75, 0.15,
              c.r * 0.8, c.g * 0.8, c.b * 0.8, 0.65, 0, 1.5
            );
          }
        }
      },
      poopBurst(r, count = 14, power = 1.0) {
        resolveExhaust(r, 0, _nozzlePos, _nozzleDir, 1.85, 0.34, 0);
        _nozzleRight.set(-_nozzleDir.z, 0, _nozzleDir.x);
        if (_nozzleRight.lengthSq() > 1e-4) _nozzleRight.normalize();
        else _nozzleRight.set(Math.cos(r.h), 0, -Math.sin(r.h));
        for (let i = 0; i < count; i++) {
          const lat = (R() - 0.5) * 6.5 * power;
          const back = (10 + R() * 12) * power;
          const jitter = (R() - 0.5) * 0.35;
          poop.emit(
            _nozzlePos.x + _nozzleRight.x * jitter,
            _nozzlePos.y + R() * 0.14,
            _nozzlePos.z + _nozzleRight.z * jitter,
            _nozzleDir.x * back + _nozzleRight.x * lat,
            (2.8 + R() * 5.2) * power + _nozzleDir.y * back * 0.4,
            _nozzleDir.z * back + _nozzleRight.z * lat,
            0.55 + R() * 0.45,
            (0.85 + R() * 0.65) * Math.min(1.3, power)
          );
        }
        for (let i = 0; i < Math.ceil(count * 0.6); i++) {
          smoke.emit(
            _nozzlePos.x + (R() - 0.5) * 0.36,
            _nozzlePos.y + 0.04,
            _nozzlePos.z + (R() - 0.5) * 0.36,
            _nozzleDir.x * 5 + (R() - 0.5) * 3.5,
            0.8 + R() * 1.6 + _nozzleDir.y * 2.0,
            _nozzleDir.z * 5 + (R() - 0.5) * 3.5,
            0.6 + R() * 0.45,
            0.7,
            3.2 * power,
            0.46 + R() * 0.12,
            0.44 + R() * 0.12,
            0.16,
            0.55,
            -0.5,
            1.6
          );
        }
      },
      poopFountain(r, count = 6) {
        const fxv = Math.sin(r.h), fzv = Math.cos(r.h);
        resolveExhaust(r, 0, _nozzlePos, _nozzleDir, 1.45, 0.72, 0);
        for (let i = 0; i < count; i++) {
          const ang = R() * Math.PI * 2;
          const spd = 1.5 + R() * 3.8;
          poop.emit(
            _nozzlePos.x + (R() - 0.5) * 0.22,
            _nozzlePos.y + 0.06 + R() * 0.18,
            _nozzlePos.z + (R() - 0.5) * 0.22,
            Math.cos(ang) * spd + fxv * (r.s * 0.45) + _nozzleDir.x * 1.8,
            10.5 + R() * 6.5,
            Math.sin(ang) * spd + fzv * (r.s * 0.45) + _nozzleDir.z * 1.8,
            0.95 + R() * 0.45,
            1.0 + R() * 0.55
          );
        }
        for (let i = 0; i < Math.ceil(count * 0.45); i++) {
          smoke.emit(
            _nozzlePos.x + (R() - 0.5) * 0.36,
            _nozzlePos.y + 0.08,
            _nozzlePos.z + (R() - 0.5) * 0.36,
            (R() - 0.5) * 2.5 + _nozzleDir.x * 1.5,
            4.5 + R() * 3.0,
            (R() - 0.5) * 2.5 + _nozzleDir.z * 1.5,
            0.75 + R() * 0.4,
            0.75,
            3.4,
            0.48,
            0.46,
            0.16,
            0.48,
            -0.4,
            1.4
          );
        }
      },
    };
  }

  emitEffects(dt) {
    const fx = this.fx;
    const R = Math.random;
    const cam = this.camera.position;
    for (const r of this.racers) {
      if (r.isKidneyGuard && !r.model.visible) continue;
      const far = (r.x - cam.x) ** 2 + (r.z - cam.z) ** 2 > 250 * 250;
      const h = r.h;
      const fxv = Math.sin(h), fzv = Math.cos(h);
      const lx = Math.cos(h), lz = -Math.sin(h);
      const sp = Math.abs(r.s);
      const drifting = r.drifting && !r.airborne && sp > 10;
      const wacky = r.model?.userData?.wacky;
      const charCfg = getCharConfig(getRacerCharType(r));
      const fxCfg = charCfg.fx || {};

      const atkKey = (r.isPlayer ? 'p' : r.slot) + '-atk';
      if (!far && r.attackT > 0.08 && r.attackT < 0.42 && !r.spin) {
        const p = Math.max(0, Math.min(1, (r.attackT - 0.08) / 0.34));
        const ang = -1.15 + p * 2.45;
        const reachVis = r.isPolice ? 1.15 : (r.charStats?.reachMult ?? 1);
        const ax = Math.cos(ang * 0.65) * 1.95 * reachVis * r.attackDir;
        const az = Math.sin(ang) * 2.05 * Math.max(0.8, reachVis);
        const ay = 0.92 + Math.sin(p * Math.PI) * 0.38;
        const wx = r.x + lx * ax + fxv * az;
        const wz = r.z + lz * ax + fzv * az;
        const [cr, cg, cb] = charCfg.ribbonColor || [1.0, 0.42, 0.2];
        fx.ribbons.addRibbon(atkKey, wx, r.y + ay, wz, lx * r.attackDir * 0.26, 0.34, lz * r.attackDir * 0.26, 0.52, cr, cg, cb, 0.28);
      } else {
        fx.ribbons.cut(atkKey);
      }

      const contactPts = wacky?.获取漂移触点组?.();
      if (contactPts && contactPts.length > 0) {
        const prefix = r.isPlayer ? 'p' : r.slot;
        for (let ci = 0; ci < contactPts.length; ci++) {
          const pt = contactPts[ci];
          const key = prefix + '-' + pt.键后缀;
          if (drifting && pt.贴地) {
            const p = pt.世界坐标;
            fx.skids.add(key, p.x, p.y, p.z, lx, lz, pt.宽, r.isPlayer ? 1 : 0.72, pt.轨色[0], pt.轨色[1], pt.轨色[2]);
            if (!far) {
              const rate = (r.isPlayer ? pt.烟频 : pt.烟频 * 0.42) * dt;
              for (let k = 0; k < rate + (R() < rate % 1 ? 1 : 0); k++) {
                fx.smoke.emit(
                  p.x + (R() - 0.5) * 0.35, p.y + 0.14, p.z + (R() - 0.5) * 0.35,
                  (R() - 0.5) * 2.4 - fxv * sp * 0.06, 0.6 + R() * 1.1, (R() - 0.5) * 2.4 - fzv * sp * 0.06,
                  0.55 + R() * 0.45, pt.烟起大, pt.烟终大 + R() * 0.8,
                  pt.烟色[0], pt.烟色[1], pt.烟色[2], r.isPlayer ? pt.烟浓 : pt.烟浓 * 0.7, -0.5, 1.4
                );
              }
              if ((r.isPlayer && R() < 0.38) || (pt.有火花 && R() < 0.16)) {
                const c = pt.有火花
                  ? [1, 0.72, 0.25]
                  : r.gauge >= 1 || r.nitroCount >= 2 ? [1, 0.85, 0.3] : [0.5, 0.85, 1];
                fx.glow.emit(p.x, p.y + 0.12, p.z, (R() - 0.5) * 3, R() * 2.5, (R() - 0.5) * 3, 0.22, 0.42, 0.1, c[0], c[1], c[2], 0.9, 8, 1);
              }
            }
          } else {
            fx.skids.cut(key);
          }
        }
      } else {
        for (let w = 0; w < 2; w++) {
          const sx = w ? 0.93 : -0.93;
          const wx = r.x + lx * sx - fxv * 1.38, wz = r.z + lz * sx - fzv * 1.38;
          const key = (r.isPlayer ? 'p' : r.slot) + '-' + w;
          if (drifting) {
            fx.skids.add(key, wx, r.y, wz, lx, lz, 0.2, r.isPlayer ? 1 : 0.7);
            if (!far) {
              const rate = (r.isPlayer ? 55 : 22) * dt;
              for (let k = 0; k < rate + (R() < rate % 1 ? 1 : 0); k++) {
                fx.smoke.emit(wx + (R() - 0.5) * 0.6, r.y + 0.25, wz + (R() - 0.5) * 0.6, (R() - 0.5) * 2 - fxv * sp * 0.08, 0.8 + R() * 1.2, (R() - 0.5) * 2 - fzv * sp * 0.08, 0.8 + R() * 0.7, 1.3, 5 + R() * 2, 0.95, 0.95, 0.97, r.isPlayer ? 0.42 : 0.3, -0.6, 1.2);
              }
              if (r.isPlayer && R() < 0.5) {
                const c = r.gauge >= 1 || r.nitroCount >= 2 ? [1, 0.85, 0.3] : [0.5, 0.85, 1];
                fx.glow.emit(wx, r.y + 0.2, wz, (R() - 0.5) * 3, R() * 3, (R() - 0.5) * 3, 0.25, 0.5, 0.1, c[0], c[1], c[2], 1, 8, 1);
              }
            }
          } else fx.skids.cut(key);
        }
      }

      const nitro = r.nitroTime > 0;
      const fireBoost = (r.fireBoostT || 0) > 0;
      const small = r.smallBoost > 0 || r.padTime > 0 || r.startBoost > 0 || fireBoost;
      const isPoopBoost = fxCfg.boostMode === 'poop';

      if (fireBoost) {
        if (!r._fireMats && r.model) {
          r._fireMats = [];
          const cloned = new Map();
          r.model.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const handleMat = (m) => {
              if (!m || m.transparent && m.opacity < 0.35) return m;
              if (cloned.has(m)) return cloned.get(m);
              const cm = m.clone();
              cloned.set(m, cm);
              r._fireMats.push({
                mat: cm,
                hasEmissive: !!cm.emissive,
                origEm: cm.emissive ? cm.emissive.clone() : null,
                origEmInt: cm.emissiveIntensity ?? 0,
                origCol: cm.color ? cm.color.clone() : null,
              });
              return cm;
            };
            if (Array.isArray(obj.material)) {
              obj.material = obj.material.map(handleMat);
            } else {
              obj.material = handleMat(obj.material);
            }
          });
        }
        if (r._fireMats && r._fireMats.length) {
          const heat = clamp((r.fireBoostT || 0) / 3.5, 0, 1);
          const fade = Math.pow(heat, 0.72);
          const flick = 0.86 + 0.14 * Math.sin(this.time * 28 + (r.slot || 0) * 1.7);
          const w = clamp(fade * flick, 0, 1);
          for (let fi = 0; fi < r._fireMats.length; fi++) {
            const fm = r._fireMats[fi];
            const m = fm.mat;
            if (fm.hasEmissive && fm.origEm) {
              m.emissive.setRGB(
                fm.origEm.r + (1.0 - fm.origEm.r) * w,
                fm.origEm.g + (0.14 - fm.origEm.g) * w,
                fm.origEm.b + (0.02 - fm.origEm.b) * w
              );
              m.emissiveIntensity = fm.origEmInt + w * 1.35;
              if (fm.origCol && m.color) {
                m.color.setRGB(
                  fm.origCol.r + (1.0 - fm.origCol.r) * w * 0.45,
                  fm.origCol.g + (0.38 - fm.origCol.g) * w * 0.45,
                  fm.origCol.b + (0.22 - fm.origCol.b) * w * 0.45
                );
              }
            } else if (fm.origCol && m.color) {
              m.color.setRGB(
                fm.origCol.r + (1.0 - fm.origCol.r) * w * 0.72,
                fm.origCol.g + (0.22 - fm.origCol.g) * w * 0.72,
                fm.origCol.b + (0.06 - fm.origCol.b) * w * 0.72
              );
            }
          }
          r._fireGlowActive = true;
        }
        if (!far) {
          const fRate = (r.isPlayer ? 96 : 48) * dt;
          const fCnt = Math.floor(fRate) + (R() < fRate % 1 ? 1 : 0);
          for (let k = 0; k < fCnt; k++) {
            const ox = (R() - 0.5) * 2.1;
            const oz = (R() - 0.5) * 2.1;
            fx.glow.emit(
              r.x + ox, r.y + 0.3 + R() * 1.4, r.z + oz,
              -fxv * (7 + R() * 10) + (R() - 0.5) * 3.2, 3.0 + R() * 5.2, -fzv * (7 + R() * 10) + (R() - 0.5) * 3.2,
              0.28 + R() * 0.2, 1.05 + R() * 0.55, 0.16,
              1.0, 0.25 + R() * 0.52, 0.04, 1.0, 2.2, 1.0
            );
            if (R() < 0.55) {
              fx.smoke.emit(
                r.x + ox * 0.85, r.y + 0.55 + R() * 1.0, r.z + oz * 0.85,
                -fxv * (4 + R() * 6), 2.4 + R() * 3.2, -fzv * (4 + R() * 6),
                0.45 + R() * 0.25, 1.15, 3.4,
                0.98, 0.28, 0.05, 0.68, -1.4, 1.08
              );
            }
          }
        }
      } else if (r._fireGlowActive && r._fireMats) {
        for (let fi = 0; fi < r._fireMats.length; fi++) {
          const fm = r._fireMats[fi];
          const m = fm.mat;
          if (fm.hasEmissive && fm.origEm) {
            m.emissive.copy(fm.origEm);
            m.emissiveIntensity = fm.origEmInt;
          }
          if (fm.origCol && m.color) {
            m.color.copy(fm.origCol);
          }
        }
        r._fireGlowActive = false;
      }

      if (!r.isPlayer) {
        if (r.justSmallBoosted) {
          r.justSmallBoosted = false;
          if (!far) {
            if (isPoopBoost) fx.poopBurst(r, 8, 0.95);
            else fx.boostBurst(r, 0xffa040);
          }
        }
        if (r.justResetLanded) {
          r.justResetLanded = false;
          if (!far) {
            fx.burst(r.x, r.y + 0.5, r.z, 0x38bdf8);
            fx.sparks(r.x, r.y + 0.35, r.z, 12);
          }
        }
        if (r.justSpringJumped) {
          const st = r.justSpringJumped;
          r.justSpringJumped = null;
          if (!far) {
            if (isPoopBoost) fx.poopBurst(r, 10, 1.0);
            else fx.boostBurst(r, 0xffaa33);
            fx.burst(r.x, r.y + 0.8, r.z, st === 'mushroom' ? 0xff4858 : 0xff9d1a);
            if (this.state === 'race') this.sfx(st === 'mushroom' ? 'mushroomJump' : 'springJump', r);
          }
        }
        if (r.justTrainLanded) {
          r.justTrainLanded = false;
          if (!far) {
            fx.dust(r.x, r.y, r.z);
            fx.sparks(r.x, r.y + 0.5, r.z, 16);
          }
        }
      }

      if (r.trainAirT > 0 && !far) {
        fx.trail(r.x, r.y + 0.5, r.z);
        if (R() < 0.45) fx.sparks(r.x, r.y + 0.4, r.z, 2);
      }

      if (r.finished && fxCfg.finishMode === 'poopFountain' && !far) {
        const fRate = 38 * dt;
        const cnt = Math.floor(fRate) + (R() < fRate % 1 ? 1 : 0);
        if (cnt > 0) fx.poopFountain(r, cnt);
      }

      if (fxCfg.sprintSparksMode === 'contactGround' && !far && !r.finished && contactPts && contactPts.length >= 2 && (nitro || small || (r.throttle < 0 && sp > 6))) {
        const braking = r.throttle < 0 && sp > 6;
        const rate = (nitro ? (r.isPlayer ? 62 : 28) : braking ? 42 : 32) * dt;
        const dustRgb = fxCfg.sparkDustRgb || [0.86, 0.79, 0.67];
        for (let ci = 0; ci < 2; ci++) {
          const cp = contactPts[ci];
          if (!cp.贴地 && !braking) continue;
          const wp = cp.世界坐标;
          const sideSign = ci === 0 ? 1 : -1;
          const cnt = Math.floor(rate) + (R() < rate % 1 ? 1 : 0);
          for (let k = 0; k < cnt; k++) {
            const hot = R();
            fx.glow.emit(
              wp.x + (R() - 0.5) * 0.24, wp.y + 0.05 + R() * 0.14, wp.z + (R() - 0.5) * 0.24,
              -fxv * (5.5 + R() * 8.5) + lx * sideSign * (1.2 + R() * 2.8) + (R() - 0.5) * 2.2,
              1.6 + R() * 4.4,
              -fzv * (5.5 + R() * 8.5) + lz * sideSign * (1.2 + R() * 2.8) + (R() - 0.5) * 2.2,
              0.20 + R() * 0.14, 0.36 + R() * 0.24, 0.05,
              1.0, hot > 0.5 ? 0.88 : 0.48 + hot * 0.36, hot > 0.82 ? 0.45 : 0.08 + hot * 0.15,
              0.96, 15, 1
            );
            if (R() < 0.58) {
              fx.smoke.emit(
                wp.x + (R() - 0.5) * 0.34, wp.y + 0.12 + R() * 0.12, wp.z + (R() - 0.5) * 0.34,
                -fxv * (2.5 + R() * 3.8) + (R() - 0.5) * 2.0, 0.7 + R() * 1.4, -fzv * (2.5 + R() * 3.8) + (R() - 0.5) * 2.0,
                0.36 + R() * 0.22, 0.65 + R() * 0.30, 2.5 + R() * 1.1,
                dustRgb[0], dustRgb[1], dustRgb[2], r.isPlayer ? 0.45 : 0.30, -0.3, 1.2
              );
            }
          }
        }
      }

      if ((nitro || small) && !far) {
        if (fxCfg.sprintDustMode === 'mushroomRoll') {
          const dustRate = (nitro ? (r.isPlayer ? 46 : 24) : 26) * dt;
          const dCnt = Math.floor(dustRate) + (R() < dustRate % 1 ? 1 : 0);
          for (let k = 0; k < dCnt; k++) {
            const latOff = (R() - 0.5) * 1.65;
            const dX = r.x + lx * latOff - fxv * (0.15 + R() * 0.45);
            const dZ = r.z + lz * latOff - fzv * (0.15 + R() * 0.45);
            const isVioletTint = R() < 0.35;
            fx.smoke.emit(
              dX, r.y + 0.14 + R() * 0.14, dZ,
              -fxv * (3.2 + R() * 4.5) + lx * latOff * 1.4, 0.9 + R() * 1.8, -fzv * (3.2 + R() * 4.5) + lz * latOff * 1.4,
              0.42 + R() * 0.30, 0.72 + R() * 0.35, nitro ? 3.2 : 2.3,
              isVioletTint ? 0.78 : 0.88, isVioletTint ? 0.70 : 0.82, isVioletTint ? 0.86 : 0.74,
              r.isPlayer ? 0.50 : 0.34, -0.35, 1.4
            );
          }
        }
        if (fxCfg.sprintSparksMode === 'monkeyWheel' && contactPts && contactPts.length >= 2) {
          const sparkRate = (nitro ? (r.isPlayer ? 85 : 42) : 45) * dt;
          const cnt = Math.floor(sparkRate) + (R() < sparkRate % 1 ? 1 : 0);
          for (let wi = 0; wi < 2; wi++) {
            const wp = contactPts[wi].世界坐标;
            const sideSign = wi === 0 ? 1 : -1;
            for (let k = 0; k < cnt; k++) {
              const hot = R();
              fx.glow.emit(
                wp.x + (R() - 0.5) * 0.18, wp.y + 0.08 + R() * 0.38, wp.z + (R() - 0.5) * 0.18,
                -fxv * (7 + R() * 11) + lx * sideSign * (1.5 + R() * 3.5) + (R() - 0.5) * 2.5,
                2.2 + R() * 6.0,
                -fzv * (7 + R() * 11) + lz * sideSign * (1.5 + R() * 3.5) + (R() - 0.5) * 2.5,
                0.24 + R() * 0.16, 0.42 + R() * 0.25, 0.06,
                1.0, hot > 0.55 ? 0.92 : 0.55 + hot * 0.35, hot > 0.8 ? 0.55 : 0.12 + hot * 0.18,
                0.95, 16, 1
              );
            }
          }
        }
        if (isPoopBoost) {
          resolveExhaust(r, 0, _nozzlePos, _nozzleDir, 1.85, 0.34, 0);
          _nozzleRight.set(-_nozzleDir.z, 0, _nozzleDir.x);
          if (_nozzleRight.lengthSq() > 1e-4) _nozzleRight.normalize();
          else _nozzleRight.set(lx, 0, lz);
          const rate = (nitro ? 34 : 20) * dt;
          for (let k = 0; k < rate + (R() < rate % 1 ? 1 : 0); k++) {
            const back = (nitro ? 11 : 7) + R() * 9;
            const lat = (R() - 0.5) * (nitro ? 5.2 : 3.2);
            const jitter = (R() - 0.5) * 0.28;
            fx.poop.emit(
              _nozzlePos.x + _nozzleRight.x * jitter, _nozzlePos.y + R() * 0.12, _nozzlePos.z + _nozzleRight.z * jitter,
              _nozzleDir.x * back + _nozzleRight.x * lat,
              1.6 + R() * (nitro ? 4.2 : 2.6) + _nozzleDir.y * back * 0.35,
              _nozzleDir.z * back + _nozzleRight.z * lat,
              0.52 + R() * 0.38, (nitro ? 1.05 : 0.82) + R() * 0.45
            );
          }
          if (R() < (nitro ? 0.85 : 0.55)) {
            fx.smoke.emit(
              _nozzlePos.x + (R() - 0.5) * 0.32, _nozzlePos.y + 0.03, _nozzlePos.z + (R() - 0.5) * 0.32,
              _nozzleDir.x * 4.5 + (R() - 0.5) * 2.5, 0.6 + R() * 1.2 + _nozzleDir.y * 1.5, _nozzleDir.z * 4.5 + (R() - 0.5) * 2.5,
              0.48 + R() * 0.32, 0.65, nitro ? 3.2 : 2.2,
              0.44 + R() * 0.12, 0.42 + R() * 0.10, 0.15, 0.48, -0.4, 1.6
            );
          }
          if (r.isPlayer && nitro) {
            r._fartPulse = (r._fartPulse || 0) + dt;
            if (r._fartPulse > 0.52) {
              r._fartPulse = 0;
              this.audio.play('fartSmall');
            }
          }
        } else {
          const isWacky = !!wacky;
          const sz = isWacky ? 0.32 : 0.45;
          const op = isWacky ? 0.25 : 0.40;
          const c = nitro ? [0.22, 0.55, 0.85] : [0.85, 0.45, 0.15];
          const nNozzles = wacky?.获取尾气喷口数?.() || 0;
          if (nNozzles > 0) {
            for (let si = 0; si < nNozzles; si++) {
              resolveExhaust(r, si, _nozzlePos, _nozzleDir, 2.2, 0.22, 0);
              fx.glow.emit(
                _nozzlePos.x, _nozzlePos.y, _nozzlePos.z,
                _nozzleDir.x * 5 + (R() - 0.5) * 1.0, _nozzleDir.y * 2 + R() * 0.4, _nozzleDir.z * 5 + (R() - 0.5) * 1.0,
                0.12 + R() * 0.05, sz, 0.08, c[0], c[1], c[2], op
              );
            }
          } else {
            const spreadX = 0.35, backZ = 2.2, hY = 0.22;
            for (const sx of [-spreadX, spreadX]) {
              const ex = r.x + lx * sx - fxv * backZ, ez = r.z + lz * sx - fzv * backZ;
              fx.glow.emit(ex, r.y + hY, ez, -fxv * 5 + (R() - 0.5) * 1.0, R() * 0.4, -fzv * 5 + (R() - 0.5) * 1.0, 0.12 + R() * 0.05, sz, 0.08, c[0], c[1], c[2], op);
            }
          }
        }
      } else if (r._fartPulse) {
        r._fartPulse = 0;
      }

      if (r.isPlayer && r.magnet > 0 && r.magnetTarget && !far) {
        const t = r.magnetTarget;
        for (let k = 0; k < 3; k++) {
          const f = R();
          fx.glow.emit(lerp(r.x, t.x, f), lerp(r.y, t.y, f) + 1, lerp(r.z, t.z, f), 0, 0, 0, 0.12, 0.8, 0.3, 0.8, 0.4, 1, 1);
        }
      }
    }
  }
}

function bootGame() {
  if (window.game) return;
  try {
    window.game = new Game();
  } catch (e) {
    document.body.innerHTML = `<div style="padding:40px;color:#fff;font-family:sans-serif">无法初始化游戏：${e.message}</div>`;
    console.error('Game initialization error:', e);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame);
} else {
  bootGame();
}
