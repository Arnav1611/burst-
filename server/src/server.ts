import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { RoomTimings } from '@burst/room';
import { WebSocket, WebSocketServer } from 'ws';
import { createHub } from './hub';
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

/** Burst on any computer or host that runs Node. */
export async function startServer(options: ServerOptions) {
  const { heartbeatMs = 10_000 } = options;
  const hub = createHub({ ...options, store: new RoomStore(options.dataDir) });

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
    const player = hub.connect(
      {
        send: (text) => void (socket.readyState === WebSocket.OPEN && socket.send(text)),
        close: () => socket.close(1000),
      },
      ip,
    );
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('error', () => socket.terminate());
    socket.on('close', player.close);
    socket.on('message', (data, isBinary) => {
      alive.add(socket);
      player.receive(isBinary ? null : data.toString());
    });
  });

  const intervals = [
    setInterval(hub.save, 250), // Picks up AI moves and timeouts
    setInterval(hub.forgetFailedJoins, 60_000),
    setInterval(() => {
      for (const socket of wss.clients) {
        if (!alive.delete(socket)) socket.terminate();
        else socket.ping();
      }
      hub.removeEmptyRooms();
    }, heartbeatMs),
  ];

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, resolve);
  });

  return {
    port: (http.address() as AddressInfo).port,
    rooms: hub.rooms,
    /** Saves every game first, so players can reconnect to the next server process. */
    async stop() {
      intervals.forEach(clearInterval);
      hub.saveAll();
      for (const socket of wss.clients) socket.terminate();
      const closed = new Promise((resolve) => http.close(resolve));
      http.closeAllConnections(); // Browsers keep spare connections open, which would delay the exit
      await closed;
    },
  };
}
