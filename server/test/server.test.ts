import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PlayerView } from '@burst/game-engine';
import type { ClientMessage, RoomTimings, RoomView, ServerMessage } from '@burst/room';
import { PROTOCOL_VERSION } from '@burst/room';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer } from '../src/server';

const FAST: RoomTimings = { deal: 1, aiBid: 1, aiPlay: 1, collect: 1, roundBreak: 3000, turn: 3000, reconnect: 3000 };
let dir: string;
let server: Awaited<ReturnType<typeof startServer>>;
let clients: Client[] = [];

const boot = (timings: Partial<RoomTimings> = {}, port = 0) =>
  startServer({ port, dataDir: dir, webDir: join(dir, 'web'), timings: { ...FAST, ...timings }, messagesPerSecond: 2000 });

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'burst-'));
  server = await boot();
});
afterEach(async () => {
  clients.forEach((c) => c.ws.terminate());
  clients = [];
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
});

class Client {
  log: ServerMessage[] = [];
  raw: string[] = [];
  room!: RoomView;
  game: PlayerView | null = null;
  code = '';
  token = '';
  id = '';
  auto = false;
  private n = 0;
  constructor(readonly ws: WebSocket) {
    clients.push(this);
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      this.log.push(m);
      if (m.t === 'joined') [this.code, this.token, this.id] = [m.code, m.token, m.playerId];
      if (m.t === 'state') {
        this.raw.push(d.toString());
        this.room = m.room;
        this.game = m.game;
        if (this.auto) this.move();
      }
    });
  }
  static async open() {
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const c = new Client(ws);
    await new Promise((r, j) => ws.once('open', r).once('error', j));
    return c;
  }
  send(m: ClientMessage) {
    this.ws.send(JSON.stringify(m));
  }
  action(action: Extract<ClientMessage, { t: 'action' }>['action'], actionId = `${this.id}-${this.n++}`) {
    this.send({ t: 'action', actionId, version: this.game!.version, action });
  }
  move() {
    const g = this.game;
    if (!g) return;
    if (g.legalBids.length) this.action({ type: 'BID', bid: g.legalBids[0]! });
    else if (g.legalCardIds.length) this.action({ type: 'PLAY', cardId: g.legalCardIds[0]! });
    else if (g.phase === 'ROUND_COMPLETE' && !this.room.members.find((m) => m.id === this.id)!.ready)
      this.send({ t: 'ready', round: g.round });
  }
  async until(test: (c: Client) => unknown, what: string, ms = 5000) {
    const end = Date.now() + ms;
    while (!test(this)) {
      if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
      await new Promise((r) => setTimeout(r, 3));
    }
  }
  error = (e: string) => this.log.some((m) => m.t === 'error' && m.error === e);
}

async function table(names: string[]) {
  const host = await Client.open();
  host.send({ t: 'create', v: 1, name: names[0]! });
  await host.until((c) => c.room, 'room');
  const all = [host];
  for (const name of names.slice(1)) {
    const c = await Client.open();
    c.send({ t: 'join', v: 1, code: host.code.toLowerCase(), name });
    await c.until((x) => x.room, 'join');
    all.push(c);
  }
  return all;
}
const myTurn = (c: Client) => c.game && (c.game.legalBids.length || c.game.legalCardIds.length);

describe('rooms', () => {
  it('lets people join by code and keeps the host in charge', async () => {
    const [host, guest] = (await table(['Arnav', 'arnav'])) as [Client, Client];
    await host.until((c) => c.room.members.length === 2, 'second member');
    expect(host.room.members.map((m) => m.name)).toEqual(['Arnav', 'arnav 2']);
    guest.send({ t: 'start' });
    await guest.until((c) => c.error('NOT_HOST'), 'refusal');
    host.send({ t: 'seats', seats: 6 });
    await guest.until((c) => c.room.seats === 6, 'seats');
    host.send({ t: 'kick', playerId: guest.id });
    await guest.until((c) => c.log.some((m) => m.t === 'closed' && m.reason === 'kicked'), 'kick');
    expect(JSON.stringify(host.log)).not.toContain(guest.token);
  });

  it('refuses bad input', async () => {
    const c = await Client.open();
    c.ws.send('nonsense');
    c.ws.send('{"t":"action","action":null}');
    await c.until((x) => x.error('BAD_MESSAGE'), 'bad message');
    c.send({ t: 'join', v: 1, code: 'ZZZZZ', name: 'x' });
    await c.until((x) => x.error('ROOM_NOT_FOUND'), 'not found');
    c.send({ t: 'create', v: 1, name: '  \u200b ' });
    await c.until((x) => x.error('BAD_NAME'), 'bad name');
    c.send({ t: 'create', v: 99, name: 'x' });
    await c.until((x) => x.error('UPDATE_REQUIRED'), 'update');
    const [host] = (await table(['A', 'B', 'C', 'D'])) as [Client];
    c.send({ t: 'join', v: 1, code: host.code, name: 'E' });
    await c.until((x) => x.error('ROOM_FULL'), 'full');
    host.send({ t: 'start' });
    await host.until((x) => x.game, 'game');
    c.send({ t: 'join', v: 1, code: host.code, name: 'E' });
    await c.until((x) => x.error('GAME_STARTED'), 'started');
  });
});

describe('games', () => {
  it.each([4, 6, 8])('%i people finish a whole game and agree on the result', async (n) => {
    const all = await table(['A', 'B', 'C', 'D']);
    const host = all[0]!;
    host.send({ t: 'seats', seats: n });
    await host.until((c) => c.room.seats === n, 'seats');
    for (let i = 4; i < n; i++) {
      const c = await Client.open();
      c.send({ t: 'join', v: 1, code: host.code, name: `P${i}` });
      await c.until((x) => x.room, 'join');
      all.push(c);
    }
    all.forEach((c) => (c.auto = true));
    host.send({ t: 'start' });
    await Promise.all(all.map((c) => c.until((x) => x.room.status === 'finished', 'the end', 40_000)));
    expect(all.flatMap((c) => c.log).filter((m) => m.t === 'ack' && m.error)).toEqual([]);
    for (const c of all) expect(c.game!.history).toEqual(host.game!.history);
    expect(host.game!.history).toHaveLength(Math.floor(52 / n));

    host.auto = false;
    host.send({ t: 'again' });
    await host.until((c) => c.room.status === 'lobby' && c.game === null, 'rematch');
    expect(host.room.members).toHaveLength(n);
  }, 60_000);

  it('fills empty seats with AI and never sends a hidden card', async () => {
    const [host] = (await table(['Solo'])) as [Client];
    host.auto = true;
    host.send({ t: 'start' });
    await host.until((c) => c.game?.phase === 'ROUND_COMPLETE', 'round one', 20_000);
    expect(host.room.members.filter((m) => m.isAI)).toHaveLength(3);
    // Every card id in a message must be in my hand or face up on the table.
    for (const raw of host.raw) {
      const g = JSON.parse(raw).game as PlayerView | null;
      if (!g) continue;
      const open = new Set([...g.hand, ...g.currentTrick.map((p) => p.card), ...g.completedTricks.flatMap((t) => t.plays.map((p) => p.card))].map((c) => c.id));
      for (const [, id] of raw.matchAll(/"([SHDC]\d{1,2})"/g)) expect(open).toContain(id);
    }
  }, 30_000);

  it('ignores a repeated action and refuses a stale or illegal one', async () => {
    const [host] = (await table(['Solo'])) as [Client];
    host.send({ t: 'start' });
    await host.until(myTurn, 'my turn');
    const v = host.game!.version;
    const bid = { type: 'BID', bid: host.game!.legalBids[1]! } as const;
    const acks = (id: string) => host.log.filter((m) => m.t === 'ack' && m.actionId === id);
    host.action({ type: 'BID', bid: 99 }, 'bad');
    await host.until(() => acks('bad').length, 'refusal');
    expect(acks('bad')[0]).toMatchObject({ error: 'INVALID_BID' });
    expect(host.game!.version).toBe(v);
    const twice: ClientMessage = { t: 'action', actionId: 'x', version: v, action: bid };
    host.send(twice);
    host.send(twice);
    host.send({ ...twice, actionId: 'y' });
    await host.until(() => acks('x').length === 2 && acks('y').length, 'acks');
    expect(acks('x').map((a) => a.t === 'ack' && a.error)).toEqual([null, null]);
    expect(acks('y')[0]).toMatchObject({ error: 'STALE' });
  });

  it('keeps a seat through a dropped connection, and the AI covers for a long absence', async () => {
    await server.stop();
    server = await boot({ reconnect: 30 });
    const [a, b] = (await table(['A', 'B'])) as [Client, Client];
    a.auto = true;
    a.send({ t: 'start' });
    await b.until(myTurn, "B's turn");
    const v = b.game!.version;
    b.ws.terminate();
    await a.until((c) => c.room.members[1]!.away, 'B away');
    await a.until((c) => c.game!.version > v + 8, 'the game to move on');
    const again = await Client.open();
    again.send({ t: 'resume', v: 1, code: b.code, token: b.token });
    await again.until((c) => c.game, 'resume');
    expect(again.id).toBe(b.id);
    expect(again.game!.myIndex).toBe(1);
    expect(again.room.members[1]).toMatchObject({ away: false, connected: true });
  });

  it('plays for someone who runs out of time, until they come back', async () => {
    await server.stop();
    server = await boot({ turn: 40 });
    const [a] = (await table(['A'])) as [Client];
    a.send({ t: 'start' });
    await a.until((c) => c.room.members[0]!.away, 'away');
    a.send({ t: 'back' });
    await a.until((c) => !c.room.members[0]!.away, 'back');
  });

  it('hands a leaver\'s seat to the AI and passes the host on', async () => {
    const [a, b] = (await table(['A', 'B'])) as [Client, Client];
    b.auto = true;
    a.send({ t: 'start' });
    await b.until((c) => c.game, 'game');
    a.send({ t: 'leave' });
    await b.until((c) => c.room.members[0]!.isAI && c.room.hostId === b.id, 'handover');
    await b.until((c) => c.game!.round > 1, 'the next round', 15_000);
  }, 20_000);

  it('survives a server restart', async () => {
    const [a] = (await table(['A'])) as [Client];
    a.send({ t: 'start' });
    await a.until(myTurn, 'my turn');
    const before = a.game!;
    await server.stop();
    writeFileSync(join(dir, 'BROKEN.json'), '{');
    server = await boot();
    expect(readdirSync(dir)).not.toContain('BROKEN.json');
    const again = await Client.open();
    again.send({ t: 'resume', v: 1, code: a.code, token: a.token });
    await again.until((c) => c.game, 'resume');
    expect(again.game).toEqual(before);
  });

  it('deletes the room when the last person leaves', async () => {
    const [a] = (await table(['A'])) as [Client];
    a.send({ t: 'start' });
    await a.until((c) => c.game, 'game');
    a.send({ t: 'leave' });
    await a.until(() => server.rooms.size === 0, 'cleanup');
    expect(readdirSync(dir)).toEqual([]);
  });

  it('counts wrong room codes per player behind a proxy', async () => {
    const proxied = await startServer({ port: 0, dataDir: join(dir, 'proxied'), webDir: dir, clientIpHeader: 'CF-Connecting-IP' });
    const guess = (ip: string) =>
      new Promise<string>((resolve) => {
        const ws = new WebSocket(`ws://localhost:${proxied.port}/ws`, { headers: { 'cf-connecting-ip': ip } });
        ws.on('open', () => ws.send(JSON.stringify({ t: 'join', v: PROTOCOL_VERSION, name: 'A', code: 'ZZZZZ' })));
        ws.on('message', (d) => (ws.close(), resolve(JSON.parse(d.toString()).error)));
      });
    for (let i = 0; i < 15; i++) expect(await guess('1.1.1.1')).toBe('ROOM_NOT_FOUND');
    expect(await guess('1.1.1.1')).toBe('TOO_FAST');
    expect(await guess('2.2.2.2')).toBe('ROOM_NOT_FOUND');
    await proxied.stop();
  });
});
