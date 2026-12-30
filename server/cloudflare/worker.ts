import type { RoomSnapshot } from '@burst/room';
import { createHub, type Store } from '../src/hub';

/** The small part of Cloudflare's runtime used here. */
interface Socket {
  accept(): void;
  send(text: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'message', run: (event: { data: unknown }) => void): void;
  addEventListener(type: 'close' | 'error', run: () => void): void;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
interface Sql {
  exec(query: string, ...values: (string | number)[]): { toArray(): Record<string, string | number>[] };
}
interface Tables {
  idFromName(name: string): unknown;
  get(id: unknown, options?: { locationHint: string }): { fetch(request: Request): Promise<Response> };
}

const EMPTY_ROOM_MS = 30 * 60_000;
/** The game sends something every 5 seconds, so a silent player is gone. */
const SILENCE_MS = 25_000;

class SqlStore implements Store {
  constructor(private readonly sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, at INTEGER, data TEXT) WITHOUT ROWID');
  }
  save(snapshot: RoomSnapshot) {
    this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)', snapshot.code, Date.now(), JSON.stringify(snapshot));
  }
  remove(code: string) {
    this.sql.exec('DELETE FROM rooms WHERE code = ?', code);
  }
  loadAll(): RoomSnapshot[] {
    this.sql.exec('DELETE FROM rooms WHERE at < ?', Date.now() - EMPTY_ROOM_MS);
    return this.sql
      .exec('SELECT data FROM rooms')
      .toArray()
      .map((row) => JSON.parse(String(row.data)) as RoomSnapshot)
      .filter((saved) => saved.schema === 1);
  }
}

/**
 * Every room lives in one object. The free plan allows one object to run all day, and far more
 * players than a group of friends. Cloudflare stops it when nobody is connected.
 */
export class Burst {
  private readonly hub;
  private readonly heard = new Map<Socket, { at: number; drop: () => void }>();
  private timers: ReturnType<typeof setInterval>[] = [];

  constructor(state: { storage: { sql: Sql } }) {
    this.hub = createHub({ store: new SqlStore(state.storage.sql), emptyRoomMs: EMPTY_ROOM_MS });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response(null, { status: 426 });
    const { 0: theirs, 1: socket } = new WebSocketPair();
    socket.accept();
    const player = this.hub.connect(
      {
        send: (text) => {
          try {
            socket.send(text);
          } catch {
            // Already closed. The close event follows.
          }
        },
        close: () => socket.close(1000),
      },
      request.headers.get('cf-connecting-ip') ?? '',
    );
    const drop = () => {
      if (!this.heard.delete(socket)) return;
      try {
        socket.close(1000);
      } catch {
        // Already closed
      }
      player.close();
      if (this.heard.size === 0) this.rest();
    };
    this.heard.set(socket, { at: Date.now(), drop });
    socket.addEventListener('close', drop);
    socket.addEventListener('error', drop);
    socket.addEventListener('message', ({ data }) => {
      const entry = this.heard.get(socket);
      if (!entry) return;
      entry.at = Date.now();
      player.receive(typeof data === 'string' && data.length <= 4096 ? data : null);
    });
    this.work();
    return new Response(null, { status: 101, webSocket: theirs } as ResponseInit);
  }

  private work() {
    if (this.timers.length) return;
    this.timers = [
      setInterval(this.hub.save, 250), // Picks up AI moves and timeouts
      setInterval(this.hub.forgetFailedJoins, 60_000),
      setInterval(() => {
        for (const { at, drop } of [...this.heard.values()]) if (Date.now() - at > SILENCE_MS) drop();
        this.hub.removeEmptyRooms();
      }, 10_000),
    ];
  }

  /** Nobody is connected, so games are paused and saved. Running on would only use up the free plan. */
  private rest() {
    this.hub.save();
    this.timers.forEach(clearInterval);
    this.timers = [];
  }
}

export default {
  fetch(request: Request, env: { BURST: Tables }): Response | Promise<Response> {
    // Everything else is a file of the browser version, which Cloudflare serves by itself.
    if (new URL(request.url).pathname !== '/ws') return new Response('ok');
    return env.BURST.get(env.BURST.idFromName('main'), { locationHint: 'apac' }).fetch(request);
  },
};
