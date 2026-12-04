import * as THREE from 'three';
import { MAPS, MODES } from './maps.js';
import { buildCar, CAR_SKINS } from './carModel.js';
import { STAT_DIMS, UNIFORM_SCORES, getCharScores } from './charStats.js';
import { DEFAULT_KEYS, KEY_DEFS, keyLabel } from './input.js';
import { clamp, formatTime } from './util.js';

const $ = (id) => document.getElementById(id);
const CIRCLED_NUMS = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔';
const KIND_COLORS = {
  start: '#ffd23a',
  super: '#00f5d4',
  shortcut: '#ff9f1c',
  fork: '#63c7ff',
  tunnel: '#b49bff',
  light: '#ff5b6e',
  ramp: '#ff5b6e',
  rail: '#d7b4ff',
  straight: '#9be7ff',
  bend: '#f4f8ff',
  perforation: '#ff7b54',
};

export class MenuController {
  constructor(game, { difficulties, qualities, laps }) {
    this.game = game;
    this.DIFFS = difficulties;
    this.QUALITY = qualities;
    this.LAPS = laps;
    this.bindingAction = null;
    this.menuPreview = null;
    this._radarCur = null;
    this._radarTgt = null;
    this._radarWildVals = null;
    this._radarIsWild = false;
    this._radarDirty = false;
    this._mapPreview = { track: null, map: null, anns: [], placed: [], hoverNum: 0 };
  }

  build() {
    const g = this.game;
    const S = g.settings;
    const mapsEl = $('maps');
    mapsEl.innerHTML = MAPS.map((m) =>
      `<div class="map" data-id="${m.id}"${m.cardBg ? ` style="background:${m.cardBg}"` : ''}><div class="nm">${m.name}</div></div>`
    ).join('');

    const opts = (el, list, label, sub) => {
      el.innerHTML = list.map((it, i) => `<div class="opt" data-i="${i}">${label(it)}${sub ? `<small>${sub(it)}</small>` : ''}</div>`).join('');
    };
    opts($('modes'), MODES, (m) => m.name, (m) => m.desc);
    opts($('laps'), this.LAPS, (l) => `${l} 圈`);
    opts($('diff'), this.DIFFS, (d) => d.name);
    opts($('quality'), this.QUALITY, (q) => q.name);

    $('skins').innerHTML = CAR_SKINS.map((s, i) => ({ s, i }))
      .filter(({ s }) => s.selectable !== false)
      .map(({ s, i }) => `
      <div class="skin-card" data-i="${i}">
        <div class="skin-card-title">${s.name}</div>
      </div>
    `).join('');

    this.initPreview();

    const refresh = () => {
      mapsEl.querySelectorAll('.map').forEach((e) => e.classList.toggle('sel', e.dataset.id === S.map));
      $('modes').querySelectorAll('.opt').forEach((e) => e.classList.toggle('sel', MODES[e.dataset.i].id === S.mode));
      $('laps').querySelectorAll('.opt').forEach((e) => e.classList.toggle('sel', this.LAPS[e.dataset.i] === S.laps));
      $('diff').querySelectorAll('.opt').forEach((e) => e.classList.toggle('sel', +e.dataset.i === S.diff));
      $('quality').querySelectorAll('.opt').forEach((e) => e.classList.toggle('sel', this.QUALITY[e.dataset.i].id === S.quality));
      $('skins').querySelectorAll('.skin-card').forEach((e) => e.classList.toggle('sel', +e.dataset.i === S.skin));
      const curSkin = CAR_SKINS[S.skin];
      const isWild = S.mode === 'wild';
      const sc = getCharScores(curSkin.id, isWild);
      $('skinname').textContent = `${curSkin.name}  ${sc.trait || UNIFORM_SCORES.trait}`;
      const badge = $('radar-badge');
      if (badge) {
        badge.textContent = isWild ? '狂野各有特长' : '全员统一五十';
        badge.classList.toggle('wild', isWild);
      }
      this.setRadarTarget(curSkin.id, isWild);
      this.updatePreviewModel(S.skin);
      this.refreshMapPreviewMeta();
      g.save();
    };
    this._menuRefresh = refresh;

    const pushRoomCfgIfHost = () => {
      if (g.net?.room && g.net.isHost) {
        g.net.updateCfg({
          map: S.map,
          mode: S.mode,
          laps: S.laps,
          diff: S.diff,
          fillAI: g.net.room.cfg?.fillAI !== false,
        });
      }
    };

    mapsEl.addEventListener('click', (e) => {
      const m = e.target.closest('.map');
      if (!m || m.dataset.id === S.map || g.loading) return;
      if (g.net?.room && !g.net.isHost) {
        this.showMpError('进屋后只有房主能换场地');
        return;
      }
      S.map = m.dataset.id;
      refresh();
      g.audio.play('click');
      g.loadMap(S.map);
      pushRoomCfgIfHost();
    });

    const bind = (id, fn, roomRuleLocked = false) => $(id).addEventListener('click', (e) => {
      const o = e.target.closest('.opt,.skin-card');
      if (!o) return;
      if (roomRuleLocked && g.net?.room && !g.net.isHost) {
        this.showMpError('进屋后只有房主能改比赛规则');
        return;
      }
      fn(+o.dataset.i);
      refresh();
      g.audio.play('click');
      if (roomRuleLocked) pushRoomCfgIfHost();
      else if (id === 'skins' && g.net?.room) g.net.setSkin(S.skin);
    });
    bind('modes', (i) => (S.mode = MODES[i].id), true);
    bind('laps', (i) => (S.laps = this.LAPS[i]), true);
    bind('diff', (i) => (S.diff = i), true);
    bind('quality', (i) => { S.quality = this.QUALITY[i].id; g.camCtrl.setupQuality(); }, false);
    bind('skins', (i) => { S.skin = i; }, false);

    $('start').addEventListener('click', () => g.startRace());
    $('resume').addEventListener('click', () => g.togglePause());
    $('restart').addEventListener('click', () => {
      if (g.isNetRace) return;
      $('pause').classList.add('hidden');
      g.startRace();
    });
    $('quit').addEventListener('click', () => (g.isNetRace ? g.leaveNetToMenu() : g.toMenu()));
    $('again').addEventListener('click', () => (g.isNetRace ? g.exitRaceToRoom() : g.startRace()));
    $('back').addEventListener('click', () => (g.isNetRace ? g.leaveNetToMenu() : g.toMenu()));

    this.initKeySettings();
    this.initMapPreviewEvents();
    this.initMultiplayer();
    refresh();
  }

  showMpError(text) {
    const errEl = $('mp-err');
    if (!errEl) return;
    if (!text) {
      errEl.classList.add('hidden');
      errEl.textContent = '';
      return;
    }
    errEl.textContent = text;
    errEl.classList.remove('hidden');
    clearTimeout(this._mpErrT);
    this._mpErrT = setTimeout(() => {
      errEl.classList.add('hidden');
    }, 3600);
  }

  initMultiplayer() {
    const g = this.game;
    const net = g.net;
    if (!net) return;

    const connEl = $('mp-conn');
    const nameInp = $('mp-name');
    const nameBtn = $('mp-name-btn');
    const aiToggleBtn = $('mp-ai-toggle');
    const createBtn = $('mp-create');
    const codeInp = $('mp-code');
    const joinCodeBtn = $('mp-join-code');
    const refreshBtn = $('mp-refresh');
    const lobbyEl = $('mp-lobby');
    const roomsEl = $('mp-rooms');
    const roomEl = $('mp-room');
    const roomInfoEl = $('mp-room-info');
    const roomAiBtn = $('mp-room-ai');
    const playersEl = $('mp-players');
    const readyBtn = $('mp-ready');
    const goBtn = $('mp-go');
    const leaveBtn = $('mp-leave');
    const tipEl = $('mp-room-tip');
    const startBtn = $('start');
    const aiTipEl = $('mp-ai-tip');

    const mapNameOf = (id) => MAPS.find((m) => m.id === id)?.name || id;
    const modeNameOf = (id) => MODES.find((m) => m.id === id)?.name || id;
    const skinNameOf = (idx) => CAR_SKINS[idx]?.name || '默认车手';

    const updateConn = (ok) => {
      if (!connEl) return;
      connEl.textContent = ok ? '已连上服务器' : '断线重连中';
      connEl.classList.toggle('on', !!ok);
      connEl.classList.toggle('off', !ok);
    };

    const renderLobby = (list) => {
      if (!roomsEl) return;
      if (!Array.isArray(list) || !list.length) {
        roomsEl.innerHTML = '<div class="mp-empty">现在还没人建屋，点建个新屋喊人进来</div>';
        return;
      }
      roomsEl.innerHTML = list.map((r) => {
        const stText = r.status === 'lobby' ? '等着开跑' : '已经开跑了';
        const full = r.players.length >= r.maxPlayers;
        const canJoin = r.status === 'lobby' && !full;
        const aiText = r.cfg?.fillAI === false ? '只要真人' : '电脑凑数';
        return `<div class="mp-room-item"><div class="mp-room-meta"><b>屋号 ${r.id}</b><span>场地 ${mapNameOf(r.cfg?.map)}</span><span>模式 ${modeNameOf(r.cfg?.mode)}</span><span>${r.cfg?.laps || 2} 圈</span><span>${aiText}</span><span>人数 ${r.players.length} / ${r.maxPlayers}</span><span>${stText}</span></div><button type="button" class="mp-btn primary" data-room="${r.id}" ${canJoin ? '' : 'disabled'}>${canJoin ? '进这屋' : full ? '坐满了' : '开跑中'}</button></div>`;
      }).join('');
    };

    const renderRoom = (room) => {
      const inRoom = !!room;
      lobbyEl?.classList.toggle('hidden', inRoom);
      roomEl?.classList.toggle('hidden', !inRoom);
      startBtn?.classList.toggle('hidden', inRoom);
      aiToggleBtn?.classList.toggle('hidden', inRoom);
      aiTipEl?.classList.toggle('hidden', inRoom);
      if (!room) return;

      const isHost = room.hostId === net.selfId;
      const me = room.players.find((p) => p.id === net.selfId);
      const fillAI = room.cfg?.fillAI !== false;
      const totalGrid = room.cfg?.map === 'playground' ? 10 : 6;
      const aiCount = fillAI ? Math.max(0, totalGrid - room.players.length) : 0;

      if (roomInfoEl) {
        roomInfoEl.innerHTML = `<b>屋号 ${room.id}</b><span>场地 ${mapNameOf(room.cfg?.map)}</span><span>模式 ${modeNameOf(room.cfg?.mode)}</span><span>${room.cfg?.laps || 2} 圈</span><span>真人 ${room.players.length} 电脑 ${aiCount}</span>`;
      }
      if (roomAiBtn) {
        roomAiBtn.textContent = `电脑凑数：${fillAI ? '要' : '不要'}`;
        roomAiBtn.classList.toggle('hidden', !isHost);
      }
      if (readyBtn) {
        readyBtn.classList.toggle('hidden', isHost);
        readyBtn.textContent = me?.ready ? '取消准备' : '准备好了';
        readyBtn.classList.toggle('warm', !me?.ready);
      }
      if (goBtn) {
        goBtn.classList.toggle('hidden', !isHost);
        const allOk = room.players.every((p) => p.ready || p.id === room.hostId);
        goBtn.disabled = !allOk;
        goBtn.textContent = allOk ? '全员发车' : '等队友准备';
      }
      if (playersEl) {
        playersEl.innerHTML = room.players.map((p) => {
          const isMe = p.id === net.selfId;
          const tagCls = p.isHost ? 'host' : p.ready ? 'ok' : '';
          const tagTxt = p.isHost ? '房主' : p.ready ? '准备好了' : '还没准备';
          return `<div class="mp-player${isMe ? ' me' : ''}"><div class="mp-p-left"><span class="mp-p-name">${p.name}</span><span class="mp-p-skin">${skinNameOf(p.skin)}</span></div><span class="mp-p-tag ${tagCls}">${tagTxt}</span></div>`;
        }).join('');
      }
      if (tipEl) {
        tipEl.textContent = isHost
          ? '你是房主，直接在上面点选场地、比赛模式、圈数和对手水平就能同步给屋里人，大家准备好就点全员发车'
          : '你是队友，在上面挑好自己要跑的角色，等房主定好场地规则后点准备好了';
      }

      if (!isHost && g.state === 'menu' && room.cfg) {
        const S = g.settings;
        let dirty = false;
        let mapChanged = false;
        if (room.cfg.map && S.map !== room.cfg.map) { S.map = room.cfg.map; dirty = true; mapChanged = true; }
        if (room.cfg.mode && S.mode !== room.cfg.mode) { S.mode = room.cfg.mode; dirty = true; }
        if (room.cfg.laps && S.laps !== room.cfg.laps) { S.laps = room.cfg.laps; dirty = true; }
        if (typeof room.cfg.diff === 'number' && S.diff !== room.cfg.diff) { S.diff = room.cfg.diff; dirty = true; }
        if (dirty) this._menuRefresh?.();
        if (mapChanged && !g.loading) g.loadMap(S.map);
      }
    };

    const applyName = () => {
      const raw = (nameInp?.value || '').trim().replace(/[A-Za-z0-9_!@#$%^&*()+=[\]{};:'"<>,.?/\\|`~\-\s]/g, '').slice(0, 8);
      if (!raw) {
        this.showMpError('请填一个纯中文外号，别带字母数字和符号');
        return;
      }
      g.settings.mpName = raw;
      g.save();
      net.setName(raw);
      if (nameInp) nameInp.value = raw;
      g.audio.play('click');
    };

    nameBtn?.addEventListener('click', applyName);
    nameInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyName();
    });
    aiToggleBtn?.addEventListener('click', () => {
      g.netRoomFillAI = !g.netRoomFillAI;
      aiToggleBtn.textContent = `电脑凑数：${g.netRoomFillAI ? '要' : '不要'}`;
      g.audio.play('click');
    });
    createBtn?.addEventListener('click', () => {
      if (!net.connected) { this.showMpError('还没连上服务器，等一下再试'); return; }
      const S = g.settings;
      this.showMpError('');
      net.createRoom({ map: S.map, mode: S.mode, laps: S.laps, diff: S.diff, fillAI: g.netRoomFillAI }, S.skin);
      g.audio.play('click');
    });
    joinCodeBtn?.addEventListener('click', () => {
      if (!net.connected) { this.showMpError('还没连上服务器，等一下再试'); return; }
      const code = (codeInp?.value || '').trim();
      if (!code) { this.showMpError('先把屋号填上去'); return; }
      this.showMpError('');
      net.joinRoom(code, g.settings.skin);
      g.audio.play('click');
    });
    refreshBtn?.addEventListener('click', () => {
      if (!net.connected) { this.showMpError('还没连上服务器'); return; }
      net.refreshRooms();
      g.audio.play('click');
    });
    roomsEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-room]');
      if (!btn) return;
      if (!net.connected) { this.showMpError('还没连上服务器'); return; }
      this.showMpError('');
      net.joinRoom(btn.dataset.room, g.settings.skin);
      g.audio.play('click');
    });
    roomAiBtn?.addEventListener('click', () => {
      if (!net.room || !net.isHost) return;
      const nextFill = net.room.cfg?.fillAI === false;
      net.updateCfg({ ...net.room.cfg, fillAI: nextFill });
      g.audio.play('click');
    });
    readyBtn?.addEventListener('click', () => {
      if (!net.room) return;
      const me = net.room.players.find((p) => p.id === net.selfId);
      net.setReady(!me?.ready);
      g.audio.play('click');
    });
    goBtn?.addEventListener('click', () => {
      if (!net.room || !net.isHost) return;
      this.showMpError('');
      net.startMatch();
      g.audio.play('click');
    });
    leaveBtn?.addEventListener('click', () => {
      net.leaveRoom();
      g.audio.play('click');
    });

    net.on('conn', updateConn);
    net.on('hello', (msg) => {
      updateConn(true);
      const chosen = g.settings.mpName || msg.name;
      if (nameInp && !nameInp.value) nameInp.value = chosen;
      if (g.settings.mpName && g.settings.mpName !== msg.name) net.setName(g.settings.mpName);
    });
    net.on('rooms', renderLobby);
    net.on('room', renderRoom);
    net.on('err', (m) => this.showMpError(m));
    updateConn(net.connected);
    if (nameInp && net.selfName) nameInp.value = net.selfName;
  }

  initKeySettings() {
    const g = this.game;
    const grids = ['keygrid-menu', 'keygrid-pause'].map((id) => $(id)).filter(Boolean);
    const handleGridClick = (e) => {
      const btn = e.target.closest('.kbtn[data-bind]');
      if (!btn) return;
      const action = btn.dataset.bind;
      if (this.bindingAction === action) {
        this.bindingAction = null;
        g.input.cancelCapture();
        this.renderKeyBindings();
        return;
      }
      this.bindingAction = action;
      this.renderKeyBindings();
      g.audio.play('click');
      g.input.capture((code) => {
        if (code) {
          const prev = g.settings.keys[action];
          for (const k of Object.keys(g.settings.keys)) {
            if (k !== action && g.settings.keys[k] === code) {
              g.settings.keys[k] = prev;
            }
          }
          g.settings.keys[action] = code;
          g.input.setKeys(g.settings.keys);
          g.save();
          g.audio.play('click');
        }
        this.bindingAction = null;
        this.renderKeyBindings();
      });
    };
    for (const grid of grids) grid.addEventListener('click', handleGridClick);

    const resetKeys = () => {
      this.bindingAction = null;
      g.input.cancelCapture();
      g.settings.keys = { ...DEFAULT_KEYS };
      g.input.setKeys(g.settings.keys);
      g.save();
      this.renderKeyBindings();
      g.audio.play('click');
    };
    $('reset-keys-menu')?.addEventListener('click', resetKeys);
    $('reset-keys-pause')?.addEventListener('click', resetKeys);
    $('pause-keys-btn')?.addEventListener('click', () => {
      const wrap = $('pause-keywrap');
      if (!wrap) return;
      wrap.classList.toggle('hidden');
      if (wrap.classList.contains('hidden') && this.bindingAction) {
        this.bindingAction = null;
        g.input.cancelCapture();
        this.renderKeyBindings();
      }
      g.audio.play('click');
    });
    this.renderKeyBindings();
  }

  cancelBinding() {
    this.bindingAction = null;
    this.game.input.cancelCapture();
    this.renderKeyBindings();
  }

  renderKeyBindings() {
    const K = this.game.settings.keys;
    const html = KEY_DEFS.map((d) => {
      const waiting = this.bindingAction === d.key;
      const text = waiting ? '请按键' : keyLabel(K[d.key]);
      return `<div class="keyitem"><span class="klbl">${d.label}</span><button type="button" class="kbtn${waiting ? ' wait' : ''}" data-bind="${d.key}">${text}</button></div>`;
    }).join('');
    for (const id of ['keygrid-menu', 'keygrid-pause']) {
      const el = $(id);
      if (el) el.innerHTML = html;
    }
    const keysHud = $('keys');
    if (keysHud) {
      keysHud.innerHTML = [
        `<div><b>${keyLabel(K.up)}</b>往前跑 <b>${keyLabel(K.down)}</b>刹车/倒跑 <b>${keyLabel(K.left)}${keyLabel(K.right)}</b>拐弯</div>`,
        `<div><b>${keyLabel(K.shift)}</b>+方向 漂移 <b>${keyLabel(K.smallBoost)}</b>或出弯点<b>${keyLabel(K.up)}</b>小喷</div>`,
        `<div><b>${keyLabel(K.nitro)}</b>大喷/扔道具 <b>${keyLabel(K.swap)}</b>换道具</div>`,
        `<div><b>${keyLabel(K.attackLeft)}</b>向左捣乱 <b>${keyLabel(K.attackRight)}</b>向右捣乱</div>`,
        `<div><b>${keyLabel(K.reset)}</b>摆回 <b>${keyLabel(K.cam)}</b>换视角 <b>${keyLabel(K.music)}</b>音乐 <b>Esc</b>暂停</div>`,
        `<div class="close"><b>${keyLabel(K.help)}</b> 隐藏或显示按键提示</div>`,
      ].join('');
    }
    const hint = $('item-hint');
    if (hint) {
      hint.innerHTML = `${keyLabel(K.nitro)} 扔道具<br>${keyLabel(K.swap)} 换道具`;
    }
  }

  initPreview() {
    const canvas = $('menu-preview-canvas');
    if (!canvas || this.menuPreview) return;
    const scene = new THREE.Scene();
    scene.background = null;
    const w = canvas.clientWidth || 560;
    const h = canvas.clientHeight || 240;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
    camera.position.set(0, 2.5, 6.2);
    camera.lookAt(0, 0.7, 0);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !this.game.isSoftwareGl, powerPreference: 'high-performance' });
    renderer.setPixelRatio(this.game.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.6, 0.18, 32),
      new THREE.MeshStandardMaterial({ color: 0x1f293d, metalness: 0.6, roughness: 0.3 })
    );
    pedestal.position.y = -0.09;
    scene.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.35, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb13b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const amb = new THREE.AmbientLight(0xffffff, 1.4);
    const dir = new THREE.DirectionalLight(0xffffff, 2.5);
    dir.position.set(5, 8, 6);
    const rim = new THREE.DirectionalLight(0x38bdf8, 2.0);
    rim.position.set(-5, 4, -5);
    scene.add(amb, dir, rim);

    const modelHolder = new THREE.Group();
    scene.add(modelHolder);

    this.menuPreview = {
      renderer,
      scene,
      camera,
      modelHolder,
      cache: new Map(),
      activeModel: null,
      wackyInstance: null,
      wheels: [],
      skinIndex: -1,
    };
  }

  updatePreviewModel(skinIndex) {
    if (!this.menuPreview) return;
    const P = this.menuPreview;
    if (P.skinIndex === skinIndex && P.activeModel) return;
    P.skinIndex = skinIndex;

    while (P.modelHolder.children.length > 0) {
      P.modelHolder.remove(P.modelHolder.children[0]);
    }

    let entry = P.cache.get(skinIndex);
    if (!entry) {
      const skin = CAR_SKINS[skinIndex];
      const carModel = buildCar(skin, { isPlayer: false });
      carModel.position.set(0, 0, 0);
      entry = {
        carModel,
        wackyInstance: carModel.userData?.wacky || null,
        wheels: carModel.userData?.wheels || [],
      };
      P.cache.set(skinIndex, entry);
    }

    entry.carModel.rotation.set(0, Math.PI * 0.25, 0);
    P.activeModel = entry.carModel;
    P.wackyInstance = entry.wackyInstance;
    P.wheels = entry.wheels;
    P.modelHolder.add(entry.carModel);
  }

  renderPreview(dt) {
    if (!this.menuPreview || this.game.state !== 'menu' || $('menu').classList.contains('hidden')) return;
    const P = this.menuPreview;
    const canvas = $('menu-preview-canvas');
    if (canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
      const curAspect = canvas.clientWidth / canvas.clientHeight;
      if (Math.abs(P.camera.aspect - curAspect) > 0.02) {
        P.camera.aspect = curAspect;
        P.camera.updateProjectionMatrix();
        P.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      }
    }
    const t = performance.now() * 0.001;
    P.modelHolder.rotation.y += dt * 0.75;

    if (P.wackyInstance) {
      P.wackyInstance.设置动作('中加速');
      P.wackyInstance.更新(t, dt, 40, 0);
    }
    for (const w of P.wheels) {
      w.spin.rotation.x += dt * 15;
    }

    P.renderer.render(P.scene, P.camera);
    this.renderCharRadar(dt);
  }

  initMapPreviewEvents() {
    const canvas = $('map-preview-canvas');
    const legend = $('map-preview-legend');
    const setHover = (num, scrollLegend = false) => {
      if (this._mapPreview.hoverNum === num) return;
      this._mapPreview.hoverNum = num;
      this.renderMapPreview();
      if (legend) {
        legend.querySelectorAll('.mp-item').forEach((el) => {
          const act = +el.dataset.num === num;
          el.classList.toggle('act', act);
          if (act && scrollLegend) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
    };
    if (canvas) {
      const hitAt = (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        let bestNum = 0;
        let bestDist = 20;
        for (const p of this._mapPreview.placed) {
          const dBadge = Math.hypot(mx - p.x, my - p.y);
          const dAnc = Math.hypot(mx - p.ax, my - p.ay);
          const d = Math.min(dBadge, dAnc);
          if (d < bestDist) {
            bestDist = d;
            bestNum = p.num;
          }
        }
        return bestNum;
      };
      canvas.addEventListener('pointermove', (e) => setHover(hitAt(e), false));
      canvas.addEventListener('pointerleave', () => setHover(0, false));
      canvas.addEventListener('click', (e) => {
        const hit = hitAt(e);
        if (hit) setHover(hit, true);
      });
    }
    if (legend) {
      legend.addEventListener('pointerover', (e) => {
        const item = e.target.closest('.mp-item');
        if (item) setHover(+item.dataset.num, false);
      });
      legend.addEventListener('pointerleave', () => setHover(0, false));
      legend.addEventListener('click', (e) => {
        const item = e.target.closest('.mp-item');
        if (item) setHover(+item.dataset.num, false);
      });
    }
    window.addEventListener('resize', () => {
      if (this._mapPreview.track) this.renderMapPreview();
    });
  }

  refreshMapPreviewMeta() {
    const meta = $('map-preview-meta');
    const mp = this._mapPreview;
    if (!meta || !mp.track) return;
    const lenM = Math.round(mp.track.length);
    const hasSuper = mp.track.branches?.some((b) => b.type === 'super');
    if (hasSuper) {
      const oneLap = !mp.map?.freeRoam && this.game.settings.laps <= 1;
      meta.textContent = oneLap
        ? `主线全长 ${lenM} 米 选一圈就封近道`
        : `主线 ${lenM} 米 超级近道省十秒 最后一圈封口`;
    } else if (mp.track.noWalls) {
      meta.textContent = `主路全长 ${lenM} 米 无围栏随便乱跑 每圈必须踩齐五个关键点`;
    } else if (mp.track.isTube) {
      meta.textContent = `赛道全长 ${lenM} 米 有直线铁管 大宽腔 窄岔洞 胃穿孔和部分失重区`;
    } else {
      meta.textContent = `赛道全长 ${lenM} 米`;
    }
  }

  updateMapPreview(track, map) {
    if (!track) return;
    const anns = typeof track.getPreviewAnnotations === 'function'
      ? track.getPreviewAnnotations(map)
      : [];
    this._mapPreview.track = track;
    this._mapPreview.map = map;
    this._mapPreview.anns = anns;
    this._mapPreview.hoverNum = 0;
    this.refreshMapPreviewMeta();

    const legend = $('map-preview-legend');
    if (legend) {
      legend.innerHTML = anns.map((a) => {
        const glyph = CIRCLED_NUMS[a.num - 1] || String(a.num);
        const col = KIND_COLORS[a.kind] || '#e8f1ff';
        return `<div class="mp-item" data-num="${a.num}"><span class="mp-num" style="color:${col}">${glyph}</span><span class="mp-txt">${a.title}</span></div>`;
      }).join('');
    }
    this.renderMapPreview();
  }

  renderMapPreview() {
    const canvas = $('map-preview-canvas');
    const mp = this._mapPreview;
    const track = mp.track;
    const mapCfg = mp.map;
    if (!canvas || !track) return;
    const cw = canvas.clientWidth || 380;
    const ch = canvas.clientHeight || 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cw * dpr);
    const ph = Math.round(ch * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const g = canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(dpr, dpr);
    g.clearRect(0, 0, cw, ch);

    // 微妙背景网格
    g.strokeStyle = 'rgba(110, 175, 255, 0.08)';
    g.lineWidth = 1;
    for (let x = 24; x < cw; x += 28) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ch); g.stroke();
    }
    for (let y = 24; y < ch; y += 28) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke();
    }

    // 统一世界包围盒并采用与 3D 行驶完全一致的正向俯视投影（+X 朝右，+Z 朝下）
    const b = track.bounds;
    let minX = b.minX, maxX = b.maxX, minZ = b.minZ, maxZ = b.maxZ;
    if (Array.isArray(track.branches)) {
      for (const br of track.branches) {
        for (let i = 0; i < br.N; i += 4) {
          if (br.px[i] < minX) minX = br.px[i];
          if (br.px[i] > maxX) maxX = br.px[i];
          if (br.pz[i] < minZ) minZ = br.pz[i];
          if (br.pz[i] > maxZ) maxZ = br.pz[i];
        }
      }
    }
    if (Array.isArray(track.decorPaths)) {
      for (const dp of track.decorPaths) {
        if (!dp.pts) continue;
        for (const p of dp.pts) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minZ) minZ = p[1];
          if (p[1] > maxZ) maxZ = p[1];
        }
      }
    }
    const peaks = mapCfg?.track?.mountainPeaks || [];
    for (const pk of peaks) {
      const r = (pk.rx || 80) * 0.45;
      minX = Math.min(minX, pk.x - r);
      maxX = Math.max(maxX, pk.x + r);
      minZ = Math.min(minZ, pk.z - r);
      maxZ = Math.max(maxZ, pk.z + r);
    }
    const padX = 28;
    const padY = 26;
    const spanX = Math.max(60, maxX - minX);
    const spanZ = Math.max(60, maxZ - minZ);
    const sc = Math.min((cw - padX * 2) / spanX, (ch - padY * 2) / spanZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const toC = (x, z) => [cw * 0.5 + (x - cx) * sc, ch * 0.5 + (z - cz) * sc];

    // 1. 高耸山体等高线底图
    for (const pk of peaks) {
      const [px, py] = toC(pk.x, pk.z);
      const rx = (pk.rx || 120) * sc * 0.65;
      const rz = (pk.rz || 120) * sc * 0.65;
      for (let ring = 3; ring >= 1; ring--) {
        const s = ring / 3;
        g.save();
        g.beginPath();
        g.ellipse(px, py, rx * s, rz * s, 0, 0, Math.PI * 2);
        g.fillStyle = ring === 3 ? 'rgba(98, 128, 108, 0.14)' : ring === 2 ? 'rgba(116, 146, 124, 0.16)' : 'rgba(155, 178, 160, 0.22)';
        g.fill();
        g.strokeStyle = 'rgba(155, 195, 165, 0.24)';
        g.lineWidth = 1;
        g.stroke();
        g.restore();
      }
    }

    // 2. 高铁线路轨迹
    const railways = Array.isArray(mapCfg?.track?.railways)
      ? mapCfg.track.railways
      : (mapCfg?.track?.railway ? [mapCfg.track.railway] : []);
    for (const rw of railways) {
      if (!Array.isArray(rw.crossings) || rw.crossings.length < 2) continue;
      const [c0, c1] = rw.crossings;
      const dx = c1[0] - c0[0];
      const dz = c1[1] - c0[1];
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const [rx0, ry0] = toC(c0[0] - ux * 110, c0[1] - uz * 110);
      const [rx1, ry1] = toC(c1[0] + ux * 110, c1[1] + uz * 110);
      g.save();
      g.strokeStyle = 'rgba(215, 180, 255, 0.42)';
      g.lineWidth = 2;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(rx0, ry0);
      g.lineTo(rx1, ry1);
      g.stroke();
      g.restore();
    }

    // 3. 外接封闭匝道（不与主路内侧穿模）
    if (Array.isArray(track.decorPaths)) {
      for (const dp of track.decorPaths) {
        if (!dp.pts || dp.pts.length < 2) continue;
        g.save();
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(150, 164, 184, 0.55)';
        g.lineWidth = 4.5;
        g.beginPath();
        for (let i = 0; i < dp.pts.length; i++) {
          const [x, y] = toC(dp.pts[i][0], dp.pts[i][1]);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        // 匝道端头封口红杠
        const [bx, by] = toC(dp.pts[0][0], dp.pts[0][1]);
        const [nx, ny] = toC(dp.pts[1][0], dp.pts[1][1]);
        const ang = Math.atan2(ny - by, nx - bx) + Math.PI * 0.5;
        g.strokeStyle = '#ff4b5c';
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(bx - Math.cos(ang) * 4.5, by - Math.sin(ang) * 4.5);
        g.lineTo(bx + Math.cos(ang) * 4.5, by + Math.sin(ang) * 4.5);
        g.stroke();
        g.restore();
      }
    }

    // 4. 主赛道轮廓与路面
    const drawMainLoop = () => {
      g.beginPath();
      for (let i = 0; i <= track.N; i += 2) {
        const k = i % track.N;
        const [x, y] = toC(track.px[k], track.pz[k]);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';

    if (track.isTube) {
      // 十二指大道：按真实局部管径绘制宽腔/窄缩口肉管解剖廓形 + 悬肌扇束 + 皱襞横纹 + 底部胃线 + 直线铁管
      const steps = 220;
      const centerPts = [];
      const spTmp = {};
      for (let i = 0; i < steps; i++) {
        const d = (i / steps) * track.length;
        track.sample(d, spTmp);
        const R = track.tubeRadiusAt(d);
        const halfPx = Math.max(2.6, Math.min(16.5, R * sc * 0.56));
        const [cxp, cyp] = toC(spTmp.x, spTmp.z);
        centerPts.push([cxp, cyp, halfPx, spTmp.rx, spTmp.rz, i / steps]);
      }

      // 悬肌扇形肌腱束（画在空肠曲内弯上方，模拟解剖图吊起效果）
      g.save();
      const [ancX, ancY] = toC(45, -245);
      g.strokeStyle = 'rgba(180, 218, 232, 0.52)';
      g.lineWidth = 1.6;
      for (let k = 0; k < 7; k++) {
        const fLig = 0.79 + k * 0.014;
        const spL = track.sample(fLig * track.length, {});
        const [lx, ly] = toC(spL.x, spL.z);
        g.beginPath();
        g.moveTo(ancX + (k - 3) * 3.5, ancY - 6);
        g.lineTo(lx, ly);
        g.stroke();
      }
      g.restore();

      g.save();
      // 逐小段填充保证交叉/回折处无镂空瑕疵
      for (let pass = 0; pass < 2; pass++) {
        const pad = pass === 0 ? 2.4 : 0;
        g.fillStyle = pass === 0 ? '#2b0711' : '#cf5d77';
        for (let i = 0; i < steps; i++) {
          const j = (i + 1) % steps;
          const a = centerPts[i];
          const b = centerPts[j];
          const wa = a[2] + pad;
          const wb = b[2] + pad;
          g.beginPath();
          g.moveTo(a[0] - a[3] * wa, a[1] - a[4] * wa);
          g.lineTo(b[0] - b[3] * wb, b[1] - b[4] * wb);
          g.lineTo(b[0] + b[3] * wb, b[1] + b[4] * wb);
          g.lineTo(a[0] + a[3] * wa, a[1] + a[4] * wa);
          g.closePath();
          g.fill();
        }
      }
      // 肉管内壁环状皱襞纹理刻度（凸显宽腔与缩口层次）
      g.strokeStyle = 'rgba(110, 22, 42, 0.45)';
      g.lineWidth = 1.1;
      for (let i = 0; i < steps; i += 3) {
        const [cxp, cyp, hp, rx, rz, fFrac] = centerPts[i];
        if (track.tubeIronWeightAt(fFrac) > 0.45) continue;
        const w = hp * 0.86;
        g.beginPath();
        g.moveTo(cxp - rx * w, cyp - rz * w);
        g.lineTo(cxp + rx * w, cyp + rz * w);
        g.stroke();
      }
      g.restore();

      // 部分失重区荧光青绿包边
      if (Array.isArray(track.gravityZones) && track.gravityZones.length) {
        g.save();
        g.strokeStyle = '#38f2b8';
        g.lineWidth = 3.2;
        g.globalAlpha = 0.72;
        for (const gz of track.gravityZones) {
          const d0 = (gz.f0 ?? 0) * track.length;
          const d1 = (gz.f1 ?? 1) * track.length;
          const span = d1 >= d0 ? (d1 - d0) : (track.length - d0 + d1);
          for (const side of [-1, 1]) {
            g.beginPath();
            let started = false;
            for (let dd = 0; dd <= span; dd += 8) {
              const sp = track.sample(d0 + dd, {});
              const R = track.tubeRadiusAt(d0 + dd);
              const hp = Math.max(2.6, Math.min(16.5, R * sc * 0.56)) + 1.5;
              const [cxp, cyp] = toC(sp.x, sp.z);
              const x = cxp + sp.rx * hp * side;
              const y = cyp + sp.rz * hp * side;
              if (!started) { g.moveTo(x, y); started = true; }
              else g.lineTo(x, y);
            }
            g.stroke();
          }
        }
        g.restore();
      }

      // 明显的底部胃线（亮米黄中轴线贯穿全环）
      g.save();
      g.strokeStyle = 'rgba(255, 238, 152, 0.92)';
      g.lineWidth = 1.8;
      drawMainLoop();
      g.stroke();
      g.restore();

      // 直线铁管通道口（粗金属直管 + 铆钉法兰横杠）
      if (track.ironPipe) {
        const dStart = (track.ironPipe.fromF ?? 0.986) * track.length;
        const dEnd = (track.ironPipe.toF ?? 0.066) * track.length;
        const span = dEnd >= dStart ? (dEnd - dStart) : (track.length - dStart + dEnd);
        const drawIronChord = () => {
          g.beginPath();
          let started = false;
          for (let dd = 0; dd <= span; dd += 4) {
            const sp = track.sample(dStart + dd, {});
            const [x, y] = toC(sp.x, sp.z);
            if (!started) { g.moveTo(x, y); started = true; }
            else g.lineTo(x, y);
          }
        };
        g.save();
        g.strokeStyle = '#1b2634';
        g.lineWidth = 14.0;
        drawIronChord();
        g.stroke();
        g.strokeStyle = '#95b2d0';
        g.lineWidth = 10.2;
        drawIronChord();
        g.stroke();
        g.strokeStyle = '#33465c';
        g.lineWidth = 5.4;
        drawIronChord();
        g.stroke();
        g.strokeStyle = '#ffe568';
        g.lineWidth = 1.6;
        g.setLineDash([4, 3]);
        drawIronChord();
        g.stroke();
        g.setLineDash([]);
        g.strokeStyle = '#e2f0ff';
        g.lineWidth = 1.8;
        for (let dd = 8; dd < span - 6; dd += 26) {
          const sp = track.sample(dStart + dd, {});
          const [cxp, cyp] = toC(sp.x, sp.z);
          const nx = sp.rx * 6.5;
          const ny = sp.rz * 6.5;
          g.beginPath();
          g.moveTo(cxp - nx, cyp - ny);
          g.lineTo(cxp + nx, cyp + ny);
          g.stroke();
        }
        g.restore();
      }
    } else {
      g.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      g.lineWidth = 10;
      drawMainLoop();
      g.stroke();

      g.strokeStyle = '#e7f0ff';
      g.lineWidth = 5.5;
      drawMainLoop();
      g.stroke();
    }

    // 高架桥与山体隧道段落高亮
    g.lineWidth = 3.5;
    g.strokeStyle = '#56c2ff';
    for (let i = 0; i < track.N; i += 2) {
      if (!track.bridge[i]) continue;
      const j = (i + 2) % track.N;
      const [x1, y1] = toC(track.px[i], track.pz[i]);
      const [x2, y2] = toC(track.px[j], track.pz[j]);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    if (Array.isArray(track.tunnelZones)) {
      g.save();
      g.strokeStyle = '#9b87ff';
      g.lineWidth = 8.5;
      g.globalAlpha = 0.55;
      for (const tz of track.tunnelZones) {
        g.beginPath();
        let started = false;
        for (let d = tz.d0; d <= tz.d1; d += 6) {
          const sp = track.sample(d, {});
          const [x, y] = toC(sp.x, sp.z);
          if (!started) { g.moveTo(x, y); started = true; }
          else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.restore();
    }

    // 5. 岔路、超级近道、180° 漂移窄近道
    if (Array.isArray(track.branches)) {
      for (const br of track.branches) {
        const isSuper = br.type === 'super';
        const isShort = br.type === 'shortcut';
        g.save();
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i < br.N; i += 2) {
          const [x, y] = toC(br.px[i], br.pz[i]);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokeStyle = 'rgba(0, 0, 0, 0.68)';
        g.lineWidth = isShort ? 7 : 8.5;
        g.stroke();
        g.strokeStyle = isSuper ? '#00f5d4' : isShort ? '#ff9f1c' : '#bfe6ff';
        g.lineWidth = isSuper ? 4.8 : isShort ? 3.5 : 4.2;
        if (isShort || br.isTube) g.setLineDash([5, 4]);
        g.stroke();
        g.restore();
      }
    }

    // 5b. 十二指大道：胃穿孔破洞标记圆环
    if (track.isTube && Array.isArray(track.perforations) && track.perforations.length) {
      for (const pf of track.perforations) {
        const sp = track.sample((pf.f || 0) * track.length, {});
        const [px, py] = toC(sp.x, sp.z);
        g.save();
        g.beginPath();
        g.arc(px, py, 6.2, 0, Math.PI * 2);
        g.fillStyle = 'rgba(25, 6, 11, 0.85)';
        g.fill();
        g.strokeStyle = '#ff7b54';
        g.lineWidth = 2.0;
        g.setLineDash([3, 2]);
        g.stroke();
        g.restore();
      }
    }

    // 5c. 无围栏地图：必经关键点菱形标记（前期山路为金菱形，最后一圈瀑布密道为亮青菱形）
    if (Array.isArray(mapCfg?.keyPoints) && mapCfg.keyPoints.length) {
      for (const kp of mapCfg.keyPoints) {
        const seg = kp.branch ? (track.branches?.find((b) => b.id === kp.branch) || track) : track;
        const sp = seg.sample(((kp.f || 0) % 1) * seg.length, {});
        const [kx, ky] = toC(sp.x + sp.rx * (kp.lat || 0), sp.z + sp.rz * (kp.lat || 0));
        g.save();
        g.translate(kx, ky);
        g.fillStyle = kp.phase === 'final' ? '#2ef2ff' : '#ffd23a';
        g.strokeStyle = '#182430';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, -6.5);
        g.lineTo(6.5, 0);
        g.lineTo(0, 6.5);
        g.lineTo(-6.5, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }
    }

    // 6. 起终点格子线 + 主线行驶方向箭头
    const s0 = track.sample(0, {});
    const [sx0, sy0] = toC(s0.x, s0.z);
    g.save();
    g.translate(sx0, sy0);
    g.rotate(-s0.hd + Math.PI * 0.5);
    g.fillStyle = '#ffd23a';
    g.fillRect(-3.5, -8, 7, 16);
    g.fillStyle = '#0b142c';
    g.fillRect(-2, -6, 4, 4);
    g.fillRect(-2, 2, 4, 4);
    g.restore();

    const arrowCount = 6;
    for (let k = 0; k < arrowCount; k++) {
      const d = (track.length * (k + 0.38)) / arrowCount;
      const sa = track.sample(d, {});
      const [ax, ay] = toC(sa.x, sa.z);
      g.save();
      g.translate(ax, ay);
      g.rotate(-sa.hd);
      g.fillStyle = 'rgba(11, 20, 44, 0.85)';
      g.beginPath();
      g.moveTo(0, 4.5);
      g.lineTo(-3.4, -2.5);
      g.lineTo(3.4, -2.5);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 7. 旁置编号标注（外推躲避路网与彼此碰撞）
    const anns = mp.anns || [];
    const roadPts = [];
    for (let i = 0; i < track.N; i += 6) {
      roadPts.push(toC(track.px[i], track.pz[i]));
    }
    const nodes = anns.map((a) => {
      const [ax, ay] = toC(a.x, a.z);
      const nLen = Math.hypot(a.nx || 0, a.nz || 0) || 1;
      const ux = (a.nx || 0) / nLen;
      const uy = (a.nz || -1) / nLen;
      return {
        num: a.num,
        kind: a.kind,
        title: a.title,
        ax,
        ay,
        x: clamp(ax + ux * 20, 14, cw - 14),
        y: clamp(ay + uy * 20, 14, ch - 14),
      };
    });
    for (let iter = 0; iter < 18; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        // 尽量推离赛道中心线
        for (let r = 0; r < roadPts.length; r++) {
          const rx = roadPts[r][0], ry = roadPts[r][1];
          const dx = a.x - rx, dy = a.y - ry;
          const dist = Math.hypot(dx, dy);
          if (dist < 14) {
            const push = (14 - dist) * 0.25;
            const dInv = dist > 0.1 ? 1 / dist : 1;
            a.x += dx * dInv * push;
            a.y += dy * dInv * push;
          }
        }
        // 编号彼此避让
        for (let j = i + 1; j < nodes.length; j++) {
          const bNode = nodes[j];
          const dx = a.x - bNode.x, dy = a.y - bNode.y;
          const dist = Math.hypot(dx, dy);
          const minSep = 20;
          if (dist < minSep) {
            const push = (minSep - dist) * 0.48;
            const ux = dist > 0.1 ? dx / dist : (i % 2 ? 1 : -1);
            const uy = dist > 0.1 ? dy / dist : (j % 2 ? 1 : -1);
            a.x += ux * push;
            a.y += uy * push;
            bNode.x -= ux * push;
            bNode.y -= uy * push;
          }
        }
        // 轻微拉回锚点附近保持指向清晰
        a.x += (a.ax - a.x) * 0.04;
        a.y += (a.ay - a.y) * 0.04;
        a.x = clamp(a.x, 12, cw - 12);
        a.y = clamp(a.y, 12, ch - 12);
      }
    }

    const hoverNum = mp.hoverNum || 0;
    for (const n of nodes) {
      const col = KIND_COLORS[n.kind] || '#f4f8ff';
      const isAct = hoverNum === n.num;
      // 牵引细线与路面锚点
      g.save();
      g.strokeStyle = isAct ? '#ffd23a' : 'rgba(205, 228, 255, 0.55)';
      g.lineWidth = isAct ? 2 : 1;
      g.beginPath();
      g.moveTo(n.ax, n.ay);
      g.lineTo(n.x, n.y);
      g.stroke();

      g.beginPath();
      g.arc(n.ax, n.ay, isAct ? 4.2 : 2.6, 0, Math.PI * 2);
      g.fillStyle = isAct ? '#ffd23a' : col;
      g.fill();

      // 编号圆牌
      const rad = isAct ? 10.5 : 8.5;
      g.beginPath();
      g.arc(n.x, n.y, rad, 0, Math.PI * 2);
      g.fillStyle = isAct ? '#ffb13b' : '#0b1838';
      g.fill();
      g.lineWidth = isAct ? 2.2 : 1.4;
      g.strokeStyle = isAct ? '#fff7d6' : col;
      g.stroke();

      const glyph = CIRCLED_NUMS[n.num - 1] || String(n.num);
      g.fillStyle = isAct ? '#09142b' : col;
      g.font = `900 ${isAct ? 12 : 10.5}px "PingFang SC","Microsoft YaHei",sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(glyph, n.x, n.y + 0.5);
      g.restore();
    }
    mp.placed = nodes;
    g.restore();
  }

  setRadarTarget(skinId, isWild) {
    const curScores = getCharScores(skinId, isWild);
    const wildScores = getCharScores(skinId, true);
    const vals = STAT_DIMS.map((d) => curScores[d.key] ?? 50);
    const wildVals = STAT_DIMS.map((d) => wildScores[d.key] ?? 50);
    if (!this._radarCur) this._radarCur = [...vals];
    this._radarTgt = vals;
    this._radarWildVals = wildVals;
    this._radarIsWild = !!isWild;
    this._radarDirty = true;
    this.renderCharRadar(0);
  }

  renderCharRadar(dt = 0.016) {
    const canvas = $('radar-canvas');
    if (!canvas || !this._radarTgt) return;
    const cw = canvas.clientWidth || 300;
    const ch = canvas.clientHeight || 195;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cw * dpr);
    const ph = Math.round(ch * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      this._radarDirty = true;
    }

    let moving = false;
    const k = dt > 0 ? 1 - Math.exp(-16 * dt) : 1;
    for (let i = 0; i < STAT_DIMS.length; i++) {
      const diff = this._radarTgt[i] - this._radarCur[i];
      if (Math.abs(diff) > 0.15) {
        this._radarCur[i] += diff * k;
        moving = true;
      } else if (diff !== 0) {
        this._radarCur[i] = this._radarTgt[i];
        moving = true;
      }
    }
    if (!moving && !this._radarDirty) return;
    this._radarDirty = false;

    const g = canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(dpr, dpr);
    g.clearRect(0, 0, cw, ch);

    const N = STAT_DIMS.length;
    const cx = cw * 0.5;
    const cy = ch * 0.51;
    const R = Math.max(36, Math.min(cw * 0.27, ch * 0.30));
    const angleAt = (idx) => -Math.PI / 2 + (idx * Math.PI * 2) / N;

    const levels = [25, 50, 75, 100];
    for (const lv of levels) {
      const r = (R * lv) / 100;
      g.beginPath();
      for (let i = 0; i < N; i++) {
        const a = angleAt(i);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      if (lv === 50) {
        g.setLineDash([4, 3]);
        g.strokeStyle = 'rgba(122, 240, 255, 0.45)';
        g.lineWidth = 1.25;
      } else {
        g.setLineDash([]);
        g.strokeStyle = 'rgba(160, 200, 255, 0.18)';
        g.lineWidth = 1;
      }
      g.stroke();
    }
    g.setLineDash([]);

    g.strokeStyle = 'rgba(160, 200, 255, 0.22)';
    g.lineWidth = 1;
    for (let i = 0; i < N; i++) {
      const a = angleAt(i);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      g.stroke();
    }

    if (!this._radarIsWild && this._radarWildVals) {
      g.save();
      g.beginPath();
      for (let i = 0; i < N; i++) {
        const a = angleAt(i);
        const r = (R * clamp(this._radarWildVals[i], 0, 100)) / 100;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.setLineDash([3, 3]);
      g.strokeStyle = 'rgba(255, 195, 70, 0.48)';
      g.lineWidth = 1.3;
      g.stroke();
      g.restore();
    }

    const isWild = this._radarIsWild;
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const a = angleAt(i);
      const r = (R * clamp(this._radarCur[i], 0, 100)) / 100;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    const fillGrd = g.createRadialGradient(cx, cy, 4, cx, cy, R);
    if (isWild) {
      fillGrd.addColorStop(0, 'rgba(255, 210, 58, 0.26)');
      fillGrd.addColorStop(1, 'rgba(255, 122, 0, 0.44)');
      g.strokeStyle = '#ffb13b';
    } else {
      fillGrd.addColorStop(0, 'rgba(39, 199, 255, 0.16)');
      fillGrd.addColorStop(1, 'rgba(39, 199, 255, 0.34)');
      g.strokeStyle = '#38bdf8';
    }
    g.fillStyle = fillGrd;
    g.fill();
    g.lineWidth = 2.1;
    g.stroke();

    g.font = '700 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
    for (let i = 0; i < N; i++) {
      const a = angleAt(i);
      const ca = Math.cos(a), sa = Math.sin(a);
      const val = Math.round(this._radarTgt[i]);
      const rVal = (R * clamp(this._radarCur[i], 0, 100)) / 100;
      const vx = cx + ca * rVal;
      const vy = cy + sa * rVal;

      let dotCol = '#7af0ff';
      if (isWild) dotCol = val >= 75 ? '#ffd23a' : val <= 35 ? '#ff7c7c' : '#7af0ff';
      g.beginPath();
      g.arc(vx, vy, 3.2, 0, Math.PI * 2);
      g.fillStyle = dotCol;
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = '#09142b';
      g.stroke();

      const labelR = R + (Math.abs(ca) < 0.25 ? 8 : 11);
      const lx = cx + ca * labelR;
      const ly = cy + sa * labelR;
      if (Math.abs(ca) < 0.25) {
        g.textAlign = 'center';
        g.textBaseline = sa < 0 ? 'bottom' : 'top';
      } else {
        g.textAlign = ca > 0 ? 'left' : 'right';
        g.textBaseline = 'middle';
      }
      g.fillStyle = isWild && val >= 75 ? '#ffe380' : isWild && val <= 35 ? '#ff9d9d' : '#dbe9ff';
      g.fillText(`${STAT_DIMS[i].label} ${val}`, lx, ly);
    }
    g.restore();
  }

  showResults({ standings, player, trackLength, laps }) {
    const order = [...standings];
    const P = player;
    const place = order.indexOf(P) + 1;
    const title = !P.finished ? '未完成比赛' : place === 1 ? '冠军！' : `第 ${place} 名`;
    $('resTitle').textContent = title;
    $('resTitle').classList.toggle('win', P.finished && place === 1);
    const st = P.stats;
    $('resStats').innerHTML = [
      ['漂移', st.drift], ['小喷', st.small], ['完美小喷', st.perfect], ['双喷', st.double], ['氨气', st.nitro], ['捣乱', st.attack || 0], ['重创', st.perfectAtk || 0], ['最高时速', Math.round(st.top) + ''], ['碰撞', st.crash],
    ].map(([k, v]) => `<div class="stat"><b>${v}</b>${k}</div>`).join('');
    $('resBody').innerHTML = order.map((r, i) => {
      const best = r.lapTimes.length ? Math.min(...r.lapTimes) : 0;
      const total = r.finished ? formatTime(r.finishTime) : `未完成 (${Math.floor(Math.max(0, Math.min(99, (r.progress / trackLength) * 100 / laps)))}%)`;
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="pos">${i + 1}</td><td>${r.name}</td><td>${total}</td><td>${formatTime(best)}</td></tr>`;
    }).join('');
    const againBtn = $('again');
    const backBtn = $('back');
    if (this.game.isNetRace) {
      if (againBtn) againBtn.textContent = '回到屋子';
      if (backBtn) backBtn.textContent = '退屋回大厅';
    } else {
      if (againBtn) againBtn.textContent = '再来一局';
      if (backBtn) backBtn.textContent = '返回大厅';
    }
    setTimeout(() => {
      $('result').classList.remove('hidden');
      $('touch').classList.add('hidden');
    }, 400);
  }
}
