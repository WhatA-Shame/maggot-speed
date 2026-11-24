import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface PlayerConn {
  id: string;
  ws: WebSocket;
  name: string;
  skin: number;
  ready: boolean;
  roomId: string | null;
  slot: number;
  finished: boolean;
  finishTime: number;
  bestLap: number;
  lapsDone: number;
  progress: number;
  lastState: Record<string, unknown> | null;
}

interface RoomCfg {
  map: string;
  mode: string;
  laps: number;
  diff: number;
  fillAI: boolean;
}

interface Room {
  id: string;
  hostId: string;
  cfg: RoomCfg;
  status: 'lobby' | 'countdown' | 'race' | 'finish';
  players: Map<string, PlayerConn>;
  seed: number;
  raceStartMs: number;
  firstFinishTime: number;
  superGateClosed: boolean;
  boxCooldowns: Map<number, number>;
  tickTimer: ReturnType<typeof setInterval> | null;
}

const VALID_MAPS = new Set(['highway', 'volcano', 'intestine', 'playground']);
const VALID_MODES = new Set(['speed', 'item', 'wild']);
const VALID_LAPS = new Set([1, 2, 3, 5]);

const rooms = new Map<string, Room>();
const clients = new Map<string, PlayerConn>();

let nextClientSeq = 1;
const chineseNums = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function defaultPlayerName(seq: number): string {
  if (seq <= 10) return `车手${chineseNums[seq]}号`;
  return `车手${seq}号`;
}

function genRoomId(): string {
  for (let k = 0; k < 50; k++) {
    const id = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(id)) return id;
  }
  return String(10000 + Math.floor(Math.random() * 90000));
}

function sanitizeName(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = s.replace(/[A-Za-z0-9_!@#$%^&*()+=[\]{};:'"<>,.?/\\|`~\-\s]/g, '').slice(0, 8);
  return cleaned || fallback;
}

function maxHumanCap(mapId: string): number {
  return mapId === 'playground' ? 10 : 6;
}

function serializeRoom(room: Room) {
  return {
    id: room.id,
    hostId: room.hostId,
    status: room.status,
    cfg: room.cfg,
    maxPlayers: maxHumanCap(room.cfg.map),
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      skin: p.skin,
      ready: p.ready || p.id === room.hostId,
      slot: p.slot,
      isHost: p.id === room.hostId,
      finished: p.finished,
      finishTime: p.finishTime,
    })),
  };
}

function serializeRoomList() {
  const list: ReturnType<typeof serializeRoom>[] = [];
  for (const r of rooms.values()) {
    list.push({
      ...serializeRoom(r),
    });
  }
  return list;
}

function sendJson(ws: WebSocket, msg: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room, msg: unknown, excludeId?: string) {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function broadcastLobbyList() {
  const payload = JSON.stringify({ t: 'rooms:list', rooms: serializeRoomList() });
  for (const c of clients.values()) {
    if (!c.roomId && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function clearRoomTimers(room: Room) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
}

function finishRaceRoom(room: Room) {
  if (room.status === 'lobby') return;
  clearRoomTimers(room);
  room.status = 'lobby';
  for (const p of room.players.values()) {
    p.ready = p.id === room.hostId;
    p.finished = false;
  }
  broadcastRoom(room, { t: 'race:end' });
  broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
  broadcastLobbyList();
}

function startRoomRace(room: Room) {
  if (room.status !== 'lobby') return;
  clearRoomTimers(room);

  const playerList = Array.from(room.players.values());
  playerList.forEach((p, idx) => {
    p.slot = idx;
    p.finished = false;
    p.finishTime = 0;
    p.bestLap = 0;
    p.lapsDone = 0;
    p.progress = 0;
    p.lastState = null;
  });

  room.status = 'countdown';
  room.seed = (Date.now() & 0xffff) + Math.floor(Math.random() * 50000);
  room.firstFinishTime = -1;
  room.superGateClosed = room.cfg.map === 'highway' && room.cfg.laps <= 1;
  room.boxCooldowns.clear();

  // 给 3.2 秒加载与倒计时起点对表
  const countdownDelayMs = 3000;
  room.raceStartMs = Date.now() + countdownDelayMs;

  broadcastRoom(room, {
    t: 'race:start',
    seed: room.seed,
    cfg: room.cfg,
    hostId: room.hostId,
    serverNow: Date.now(),
    raceStartMs: room.raceStartMs,
    players: playerList.map((p) => ({
      id: p.id,
      name: p.name,
      skin: p.skin,
      slot: p.slot,
      isHost: p.id === room.hostId,
    })),
  });
  broadcastLobbyList();

  room.tickTimer = setInterval(() => {
    const now = Date.now();
    const raceTime = Math.max(0, (now - room.raceStartMs) / 1000);
    if (room.status === 'countdown' && now >= room.raceStartMs) {
      room.status = 'race';
    }
    if (room.status === 'race' || room.status === 'finish') {
      const laps = Math.max(1, room.cfg.laps || 1);
      const waitSec = 10 + (laps - 1) * 15;
      const allHumansDone = room.players.size > 0 && Array.from(room.players.values()).every((p) => p.finished);
      let remaining = -1;
      if (room.firstFinishTime >= 0) {
        remaining = Math.max(0, waitSec - (raceTime - room.firstFinishTime));
        if (allHumansDone && raceTime - room.firstFinishTime > 4.2 && !room.cfg.fillAI) {
          finishRaceRoom(room);
          return;
        }
        if (remaining <= 0) {
          finishRaceRoom(room);
          return;
        }
      }
      broadcastRoom(room, {
        t: 'race:tick',
        raceTime,
        firstFinishTime: room.firstFinishTime,
        waitSec,
        remaining,
      });
    }
  }, 250);
}

function leaveCurrentRoom(c: PlayerConn) {
  if (!c.roomId) return;
  const room = rooms.get(c.roomId);
  c.roomId = null;
  c.ready = false;
  c.slot = -1;
  if (!room) return;

  room.players.delete(c.id);
  if (room.players.size === 0) {
    clearRoomTimers(room);
    rooms.delete(room.id);
    broadcastLobbyList();
    return;
  }

  if (room.hostId === c.id) {
    const nextHost = room.players.values().next().value as PlayerConn | undefined;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.ready = true;
      broadcastRoom(room, { t: 'room:host', hostId: nextHost.id });
    }
  }

  broadcastRoom(room, { t: 'room:left', playerId: c.id });
  broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
  broadcastLobbyList();
}

async function boot() {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: serializeRoomList() });
  });

  if (IS_PROD) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const seq = nextClientSeq++;
    const conn: PlayerConn = {
      id: `p_${seq}_${Math.random().toString(36).slice(2, 6)}`,
      ws,
      name: defaultPlayerName(seq),
      skin: 0,
      ready: false,
      roomId: null,
      slot: -1,
      finished: false,
      finishTime: 0,
      bestLap: 0,
      lapsDone: 0,
      progress: 0,
      lastState: null,
    };
    clients.set(conn.id, conn);

    sendJson(ws, {
      t: 'hello',
      id: conn.id,
      name: conn.name,
      rooms: serializeRoomList(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const type = msg.t;
      if (typeof type !== 'string') return;

      if (type === 'ping') {
        sendJson(ws, { t: 'pong', c: msg.c, s: Date.now() });
        return;
      }

      if (type === 'rooms:list') {
        sendJson(ws, { t: 'rooms:list', rooms: serializeRoomList() });
        return;
      }

      if (type === 'player:name') {
        conn.name = sanitizeName(msg.name, conn.name);
        if (conn.roomId) {
          const room = rooms.get(conn.roomId);
          if (room) broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
        }
        return;
      }

      if (type === 'room:create') {
        leaveCurrentRoom(conn);
        const rawCfg = (msg.cfg as Record<string, unknown>) || {};
        const map = VALID_MAPS.has(String(rawCfg.map)) ? String(rawCfg.map) : 'highway';
        const mode = VALID_MODES.has(String(rawCfg.mode)) ? String(rawCfg.mode) : 'speed';
        const laps = VALID_LAPS.has(Number(rawCfg.laps)) ? Number(rawCfg.laps) : 3;
        const diff = Math.max(0, Math.min(2, Number(rawCfg.diff) || 1));
        const fillAI = rawCfg.fillAI !== false;
        const skin = Math.max(0, Math.floor(Number(msg.skin) || 0));
        conn.name = sanitizeName(msg.name, conn.name);
        conn.skin = skin;
        conn.ready = true;

        const roomId = genRoomId();
        const room: Room = {
          id: roomId,
          hostId: conn.id,
          cfg: { map, mode, laps, diff, fillAI },
          status: 'lobby',
          players: new Map([[conn.id, conn]]),
          seed: 1,
          raceStartMs: 0,
          firstFinishTime: -1,
          superGateClosed: false,
          boxCooldowns: new Map(),
          tickTimer: null,
        };
        conn.roomId = roomId;
        rooms.set(roomId, room);
        sendJson(ws, { t: 'room:joined', room: serializeRoom(room), selfId: conn.id });
        broadcastLobbyList();
        return;
      }

      if (type === 'room:join') {
        const targetId = String(msg.roomId || '').trim();
        const room = rooms.get(targetId);
        if (!room) {
          sendJson(ws, { t: 'room:err', msg: '没找到这个房间' });
          return;
        }
        if (room.status !== 'lobby') {
          sendJson(ws, { t: 'room:err', msg: '这屋已经发车开跑了' });
          return;
        }
        if (room.players.size >= maxHumanCap(room.cfg.map)) {
          sendJson(ws, { t: 'room:err', msg: '这屋车手已经坐满了' });
          return;
        }
        leaveCurrentRoom(conn);
        conn.name = sanitizeName(msg.name, conn.name);
        conn.skin = Math.max(0, Math.floor(Number(msg.skin) || 0));
        conn.ready = false;
        conn.roomId = room.id;
        room.players.set(conn.id, conn);
        sendJson(ws, { t: 'room:joined', room: serializeRoom(room), selfId: conn.id });
        broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
        broadcastLobbyList();
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(conn);
        sendJson(ws, { t: 'room:leftSelf', rooms: serializeRoomList() });
        return;
      }

      const room = conn.roomId ? rooms.get(conn.roomId) : undefined;
      if (!room) return;

      if (type === 'room:cfg' && room.hostId === conn.id && room.status === 'lobby') {
        const rawCfg = (msg.cfg as Record<string, unknown>) || {};
        if (VALID_MAPS.has(String(rawCfg.map))) room.cfg.map = String(rawCfg.map);
        if (VALID_MODES.has(String(rawCfg.mode))) room.cfg.mode = String(rawCfg.mode);
        if (VALID_LAPS.has(Number(rawCfg.laps))) room.cfg.laps = Number(rawCfg.laps);
        if (typeof rawCfg.diff === 'number') room.cfg.diff = Math.max(0, Math.min(2, rawCfg.diff));
        if (typeof rawCfg.fillAI === 'boolean') room.cfg.fillAI = rawCfg.fillAI;
        broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
        broadcastLobbyList();
        return;
      }

      if (type === 'room:skin' && room.status === 'lobby') {
        conn.skin = Math.max(0, Math.floor(Number(msg.skin) || 0));
        broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:ready' && room.status === 'lobby') {
        conn.ready = conn.id === room.hostId ? true : Boolean(msg.ready);
        broadcastRoom(room, { t: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:start' && room.hostId === conn.id && room.status === 'lobby') {
        const allReady = Array.from(room.players.values()).every((p) => p.ready || p.id === room.hostId);
        if (!allReady) {
          sendJson(ws, { t: 'room:err', msg: '还有队友没点准备' });
          return;
        }
        startRoomRace(room);
        return;
      }

      if (type === 'room:abortRace' && room.hostId === conn.id) {
        finishRaceRoom(room);
        return;
      }

      // 赛中实时状态转发（自己状态 + 房主顺带转发电脑车手状态）
      if (type === 'race:state') {
        if (room.status !== 'countdown' && room.status !== 'race' && room.status !== 'finish') return;
        conn.lastState = msg;
        broadcastRoom(
          room,
          {
            t: 'race:state',
            id: conn.id,
            s: msg.s,
            ai: room.hostId === conn.id ? msg.ai : undefined,
          },
          conn.id,
        );
        return;
      }

      // 道具箱拾取（房间内唯一防重复拿箱）
      if (type === 'item:pick') {
        const idx = Math.floor(Number(msg.idx));
        const now = Date.now();
        const nextOk = room.boxCooldowns.get(idx) || 0;
        if (now < nextOk) return;
        const cdMs = room.cfg.map === 'playground' ? 1800 : 2500;
        room.boxCooldowns.set(idx, now + cdMs);
        broadcastRoom(room, { t: 'item:box', idx, byId: conn.id, respawn: cdMs / 1000 });
        return;
      }

      if (type === 'item:use') {
        broadcastRoom(
          room,
          {
            t: 'item:use',
            fromId: conn.id,
            fromSlot: Number.isFinite(Number(msg.fromSlot)) ? Number(msg.fromSlot) : -1,
            kind: msg.kind,
            targetSlot: msg.targetSlot,
            x: msg.x,
            y: msg.y,
            z: msg.z,
            h: msg.h,
            s: msg.s,
          },
          conn.id,
        );
        return;
      }

      if (type === 'racer:attack') {
        broadcastRoom(room, { t: 'racer:attack', fromId: conn.id, dir: msg.dir }, conn.id);
        return;
      }

      if (type === 'racer:hit') {
        const targetId = String(msg.targetId || '');
        const targetConn = room.players.get(targetId);
        if (targetConn) {
          sendJson(targetConn.ws, {
            t: 'racer:hit',
            fromId: conn.id,
            kind: msg.kind,
            perfect: Boolean(msg.perfect),
            dx: Number(msg.dx) || 0,
            dz: Number(msg.dz) || 0,
          });
        }
        return;
      }

      if (type === 'gate:close') {
        if (!room.superGateClosed) {
          room.superGateClosed = true;
          broadcastRoom(room, { t: 'gate:close', name: msg.name || '中央超级近道' });
        }
        return;
      }

      if (type === 'race:finish') {
        if (conn.finished) return;
        const ft = Math.max(0.1, Number(msg.finishTime) || (Date.now() - room.raceStartMs) / 1000);
        conn.finished = true;
        conn.finishTime = ft;
        if (Number.isFinite(Number(msg.bestLap))) conn.bestLap = Number(msg.bestLap);
        if (room.firstFinishTime < 0) room.firstFinishTime = ft;
        broadcastRoom(room, {
          t: 'race:racerFinished',
          id: conn.id,
          finishTime: ft,
          bestLap: conn.bestLap,
          firstFinishTime: room.firstFinishTime,
        });
        return;
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(conn.id);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (mode=${IS_PROD ? 'prod' : 'dev'})`);
  });
}

boot().catch((err) => {
  console.error(err);
  process.exit(1);
});
