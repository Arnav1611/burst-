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
  type RoomSnapshot,
  type RoomTimings,
  type ServerMessage,
} from '@burst/room';
import { parseMessage } from './parse';

/** Where rooms are kept, so that games survive a restart. */
export interface Store {
  save(snapshot: RoomSnapshot): void;
  remove(code: string): void;
  loadAll(): RoomSnapshot[];
}

/** One open connection to a player. */
export interface Wire {
  send(text: string): void;
  close(): void;
}

export interface HubOptions {
  store: Store;
  timings?: Partial<RoomTimings>;
  maxRooms?: number;
  /** Remove a room once everyone has been gone this long. */
  emptyRoomMs?: number;
  messagesPerSecond?: number;
}

const random32 = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
const FAILED_JOINS_PER_MINUTE = 15;

/** All rooms and who sits in them. It knows nothing about the network or the host it runs on. */
export function createHub(options: HubOptions) {
  const { store, maxRooms = 2000, emptyRoomMs = 30 * 60_000, messagesPerSecond = 20 } = options;
  const rooms = new Map<string, Room>();
  const emptySince = new Map<string, number>();
  const failedJoins = new Map<string, number>();
  const unsaved = new Set<Room>();

  const deps: RoomDeps = {
    random32,
    newId: () => crypto.randomUUID(),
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

  /** A new connection, from the given network address. */
  const connect = (wire: Wire, ip: string) => {
    let seat: { room: Room; playerId: string } | null = null;
    let budget = messagesPerSecond;
    let budgetAt = Date.now();

    const send = (message: ServerMessage) => {
      wire.send(JSON.stringify(message));
      if (message.t === 'closed') {
        seat = null;
        wire.close();
      }
    };
    const refuse = (error: RoomErrorCode) => send({ t: 'error', error });

    /** The connection is gone, for whatever reason. */
    const close = () => {
      const old = seat;
      seat = null;
      old?.room.disconnect(old.playerId, send);
      save();
    };

    /** Takes one message as it arrived. Null stands for anything that is not text. */
    const receive = (text: string | null) => {
      const now = Date.now();
      budget = Math.min(messagesPerSecond, budget + ((now - budgetAt) / 1000) * messagesPerSecond);
      budgetAt = now;
      if (budget < 1) return refuse('TOO_FAST');
      budget -= 1;

      const message = text === null ? null : parseMessage(text);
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
    };

    return { receive, close };
  };

  /** Call about every 10 seconds. */
  const removeEmptyRooms = () => {
    for (const [code, since] of emptySince) {
      const room = rooms.get(code);
      if (room && Date.now() - since > emptyRoomMs) removeRoom(room);
    }
  };

  return {
    rooms,
    connect,
    /** Call a few times a second, to keep AI moves and timeouts. */
    save,
    saveAll() {
      for (const room of rooms.values()) unsaved.add(room);
      save();
    },
    removeEmptyRooms,
    /** Call every minute. */
    forgetFailedJoins: () => failedJoins.clear(),
  };
}
