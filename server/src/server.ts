import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomInt } from '@burst/game-engine';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  PROTOCOL_VERSION,
  Room,
  cleanCode,
  cleanName,
  type RoomDeps,
  type RoomErrorCode,
  type RoomTimings,
  type ServerMessage,
} from '@burst/room';
import { WebSocket, WebSocketServer } from 'ws';
import { parseMessage } from './parse';
import { serveStatic } from './static';
import { RoomStore } from './store';

export interface ServerOptions {
  port: number;
  dataDir: string;
  webDir: string;
  timings?: Partial<RoomTimings>;
  maxRooms?: number;
  /** Set only behind a proxy you control, which sets x-forwarded-for. */
  trustProxy?: boolean;
  /** Header in which the host's proxy puts the player's address. Players must not be able to set it. */
  clientIpHeader?: string;
  /** Remove a room once everyone has been gone this long. */
  emptyRoomMs?: number;
  heartbeatMs?: number;
  messagesPerSecond?: number;
}

const random32 = () => randomBytes(4).readUInt32BE();
const FAILED_JOINS_PER_MINUTE = 15;

export async function startServer(options: ServerOptions) {
  const { maxRooms = 2000, emptyRoomMs = 30 * 60_000, heartbeatMs = 10_000, messagesPerSecond = 20 } = options;
  const store = new RoomStore(options.dataDir);
  const rooms = new Map<string, Room>();
  const emptySince = new Map<string, number>();
  const failedJoins = new Map<string, number>();
  const unsaved = new Set<Room>();

  const deps: RoomDeps = {
    random32,
    newId: randomUUID,
    timings: options.timings,
    onChange: (room) => {
      unsaved.add(room);
      if (room.connectedCount > 0) emptySince.delete(room.code);
      else if (!emptySince.has(room.code)) emptySince.set(room.code, Date.now());
    },
  };

  const removeRoom = (room: Room) => {
    room.close();
    rooms.delete(room.code);
    emptySince.delete(room.code);
    unsaved.delete(room);
    store.remove(room.code);
  };

  /** Runs right after each message or timer step, so an accepted move is on disk at once. */
  const save = () => {
    for (const room of unsaved) {
      unsaved.delete(room);
      if (!rooms.has(room.code)) continue;
      try {
        if (room.hasPeople) store.save(room.snapshot());
        else removeRoom(room);
      } catch (e) {
        console.error(`Could not save room ${room.code}`, e);
      }
    }
  };

  for (const saved of store.loadAll()) {
    rooms.set(saved.code, new Room(saved.code, deps, saved));
    emptySince.set(saved.code, Date.now());
  }

  const newCode = (): string => {
    for (;;) {
      const code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length, random32)],
      ).join('');
      if (!rooms.has(code)) return code;
    }
  };

  const http = createServer((req, res) => {
    if (req.url === '/health') return void res.writeHead(200).end('ok');
    serveStatic(options.webDir, req, res);
  });
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
  const alive = new WeakSet<WebSocket>();

  wss.on('connection', (socket: WebSocket, req: IncomingMessage) => {
    const forwarded = options.trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').pop();
    const named = options.clientIpHeader && req.headers[options.clientIpHeader.toLowerCase()];
    const ip = named?.toString().trim() || forwarded?.toString().trim() || req.socket.remoteAddress || '';
    let seat: { room: Room; playerId: string } | null = null;
    let budget = messagesPerSecond;
    let budgetAt = Date.now();

    const send = (message: ServerMessage) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify(message));
      if (message.t === 'closed') {
        seat = null;
        socket.close(1000);
      }
    };
    const refuse = (error: RoomErrorCode) => send({ t: 'error', error });

    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      const old = seat;
      seat = null;
      old?.room.disconnect(old.playerId, send);
      save();
    });

    socket.on('message', (data, isBinary) => {
      alive.add(socket);
      const now = Date.now();
      budget = Math.min(messagesPerSecond, budget + ((now - budgetAt) / 1000) * messagesPerSecond);
      budgetAt = now;
      if (budget < 1) return refuse('TOO_FAST');
      budget -= 1;

      const message = isBinary ? null : parseMessage(data.toString());
      if (!message) return refuse('BAD_MESSAGE');
      if (message.t === 'ping') return send({ t: 'pong' });

      try {
        if (message.t !== 'create' && message.t !== 'join' && message.t !== 'resume') {
          if (seat) seat.room.handle(seat.playerId, message);
          return;
        }
        if (message.v !== PROTOCOL_VERSION) return refuse('UPDATE_REQUIRED');
        if (seat) return refuse('NOT_NOW');

        const enter = (room: Room, result: ReturnType<Room['join']>) => {
          if ('error' in result) return refuse(result.error);
          seat = { room, playerId: result.playerId };
        };
        if (message.t === 'create') {
          const name = cleanName(message.name);
          if (!name) return refuse('BAD_NAME');
          if (rooms.size >= maxRooms) return refuse('TOO_MANY_ROOMS');
          const room = new Room(newCode(), deps);
          rooms.set(room.code, room);
          return enter(room, room.join(name, send));
        }

        // Slows down anyone guessing room codes.
        if ((failedJoins.get(ip) ?? 0) >= FAILED_JOINS_PER_MINUTE) return refuse('TOO_FAST');
        const room = rooms.get(cleanCode(message.code));
        if (!room) {
          failedJoins.set(ip, (failedJoins.get(ip) ?? 0) + 1);
          return refuse(message.t === 'resume' ? 'SEAT_LOST' : 'ROOM_NOT_FOUND');
        }
        if (message.t === 'resume') return enter(room, room.resume(message.token, send));
        const name = cleanName(message.name);
        if (!name) return refuse('BAD_NAME');
        enter(room, room.join(name, send));
      } finally {
        save();
      }
    });
  });

  const intervals = [
    setInterval(save, 250), // Picks up AI moves and timeouts
    setInterval(() => failedJoins.clear(), 60_000),
    setInterval(() => {
      for (const socket of wss.clients) {
        if (!alive.delete(socket)) socket.terminate();
        else socket.ping();
      }
      for (const [code, since] of emptySince) {
        const room = rooms.get(code);
        if (room && Date.now() - since > emptyRoomMs) removeRoom(room);
      }
    }, heartbeatMs),
  ];

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, resolve);
  });

  return {
    port: (http.address() as AddressInfo).port,
    rooms,
    /** Saves every game first, so players can reconnect to the next server process. */
    async stop() {
      intervals.forEach(clearInterval);
      for (const room of rooms.values()) unsaved.add(room);
      save();
      for (const socket of wss.clients) socket.terminate();
      const closed = new Promise((resolve) => http.close(resolve));
      http.closeAllConnections(); // Browsers keep spare connections open, which would delay the exit
      await closed;
    },
  };
}
