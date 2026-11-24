// 轻联机客户端：房间管理 + 25赫兹状态同步 + 服务器时钟对表

export class NetClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.selfId = null;
    this.selfName = '狂飙玩家';
    this.rooms = [];
    this.room = null;
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.listeners = new Map();
    this._reconnectTimer = null;
    this._pingTimer = null;
    this._lastSendMs = 0;
    this._destroyed = false;
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  connect() {
    if (this._destroyed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws`;
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.emit('conn', true);
      if (this.selfName) this.send({ t: 'player:name', name: this.selfName });
      this.send({ t: 'ping', c: Date.now() });
      clearInterval(this._pingTimer);
      this._pingTimer = setInterval(() => {
        if (this.connected) this.send({ t: 'ping', c: Date.now() });
      }, 4000);
    };

    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this._handle(msg);
    };

    ws.onclose = () => {
      this.connected = false;
      clearInterval(this._pingTimer);
      this.emit('conn', false);
      this._scheduleReconnect();
    };

    ws.onerror = () => {
      // 由 onclose 接管重连
    };
  }

  _scheduleReconnect() {
    if (this._destroyed || this._reconnectTimer) return;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this.connect();
    }, 1800);
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(obj));
    return true;
  }

  _handle(msg) {
    switch (msg.t) {
      case 'hello':
        this.selfId = msg.id;
        if (!this.selfName || this.selfName === '狂飙玩家') this.selfName = msg.name;
        this.rooms = msg.rooms || [];
        this.emit('hello', msg);
        this.emit('rooms', this.rooms);
        break;
      case 'pong': {
        const now = Date.now();
        const rtt = Math.max(0, now - (msg.c || now));
        this.rttMs = rtt;
        this.clockOffsetMs = (msg.s || now) + rtt * 0.5 - now;
        this.emit('ping', rtt);
        break;
      }
      case 'rooms:list':
        this.rooms = msg.rooms || [];
        this.emit('rooms', this.rooms);
        break;
      case 'room:joined':
      case 'room:state':
        this.room = msg.room;
        this.emit('room', this.room);
        break;
      case 'room:leftSelf':
        this.room = null;
        this.rooms = msg.rooms || [];
        this.emit('room', null);
        this.emit('rooms', this.rooms);
        break;
      case 'room:host':
        if (this.room) this.room.hostId = msg.hostId;
        this.emit('host', msg.hostId);
        break;
      case 'room:left':
        this.emit('playerLeft', msg.playerId);
        break;
      case 'room:err':
        this.emit('err', msg.msg || '操作失败');
        break;
      case 'race:start':
        this.emit('raceStart', msg);
        break;
      case 'race:tick':
        this.emit('raceTick', msg);
        break;
      case 'race:state':
        this.emit('raceState', msg);
        break;
      case 'race:racerFinished':
        this.emit('racerFinished', msg);
        break;
      case 'race:end':
        this.emit('raceEnd', msg);
        break;
      case 'item:box':
        this.emit('itemBox', msg);
        break;
      case 'item:use':
        this.emit('itemUse', msg);
        break;
      case 'racer:attack':
        this.emit('racerAttack', msg);
        break;
      case 'racer:hit':
        this.emit('racerHit', msg);
        break;
      case 'gate:close':
        this.emit('gateClose', msg);
        break;
    }
  }

  get serverNow() {
    return Date.now() + this.clockOffsetMs;
  }

  get isHost() {
    return !!(this.room && this.selfId && this.room.hostId === this.selfId);
  }

  refreshRooms() {
    this.send({ t: 'rooms:list' });
  }

  setName(name) {
    this.selfName = name;
    this.send({ t: 'player:name', name });
  }

  createRoom(cfg, skin) {
    this.send({ t: 'room:create', cfg, skin, name: this.selfName });
  }

  joinRoom(roomId, skin) {
    this.send({ t: 'room:join', roomId, skin, name: this.selfName });
  }

  leaveRoom() {
    this.send({ t: 'room:leave' });
  }

  updateCfg(cfg) {
    this.send({ t: 'room:cfg', cfg });
  }

  setSkin(skin) {
    this.send({ t: 'room:skin', skin });
  }

  setReady(ready) {
    this.send({ t: 'room:ready', ready });
  }

  startMatch() {
    this.send({ t: 'room:start' });
  }

  sendRaceState(playerState, aiStates, force = false) {
    const now = performance.now();
    if (!force && now - this._lastSendMs < 40) return;
    this._lastSendMs = now;
    this.send({
      t: 'race:state',
      s: playerState,
      ai: aiStates || undefined,
    });
  }

  sendItemPick(idx) {
    this.send({ t: 'item:pick', idx });
  }

  sendItemUse(kind, data = {}) {
    this.send({ t: 'item:use', kind, ...data });
  }

  sendAttack(dir) {
    this.send({ t: 'racer:attack', dir });
  }

  sendHit(targetId, kind, perfect, dx, dz) {
    this.send({ t: 'racer:hit', targetId, kind, perfect, dx, dz });
  }

  sendGateClose(name) {
    this.send({ t: 'gate:close', name });
  }

  sendFinish(finishTime, bestLap = 0) {
    this.send({ t: 'race:finish', finishTime, bestLap });
  }
}

export function packRacerSnapshot(r) {
  return [
    Math.round(r.x * 100) / 100,
    Math.round(r.y * 100) / 100,
    Math.round(r.z * 100) / 100,
    Math.round(r.h * 1000) / 1000,
    Math.round(r.s * 10) / 10,
    Math.round((r.pitchVis || 0) * 1000) / 1000,
    Math.round((r.rollVis || 0) * 1000) / 1000,
    r.drifting ? (r.driftDir || 1) : 0,
    r.nitroTime > 0 ? 1 : 0,
    r.smallBoost > 0 || r.padTime > 0 || r.startBoost > 0 ? 1 : 0,
    r.spin > 0 || (r.spinAng || 0) > 0 ? 1 : 0,
    r.resetT > 0 ? 1 : 0,
    r.attackT > 0 ? (r.attackDir || 1) : 0,
    r.shield > 0 ? 1 : 0,
    r.airborne ? 1 : 0,
    Math.round((r.flyHeight || 0) * 10) / 10,
    r.trainAirT > 0 || r.dungBallT > 0 ? 1 : 0,
    r.finished ? 1 : 0,
    Math.round((r.progress || 0) * 10) / 10,
    r.lapsDone || 0,
    Math.round((r.steer || 0) * 100) / 100,
    r.onMountain ? 1 : 0,
    Math.round((r.theta || 0) * 1000) / 1000,
    r.slot ?? 0,
    r.policeStunned ? 1 : 0,
  ];
}
