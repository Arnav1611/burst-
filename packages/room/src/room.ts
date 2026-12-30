import { chooseBid, chooseCard } from '@burst/bot-engine';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  applyAction,
  createDeck,
  getPlayerVisibleState,
  initializeGame,
  randomInt,
  shuffle,
  type GameAction,
  type GameState,
  type Random32,
} from '@burst/game-engine';
import type { ClientMessage, RoomErrorCode, RoomView, ServerMessage } from './protocol';

export interface RoomTimings {
  deal: number;
  aiBid: number;
  aiPlay: number;
  collect: number;
  /** Longest pause on the round results */
  roundBreak: number;
  /** How long a connected person may think */
  turn: number;
  /** How long to wait for someone whose connection dropped */
  reconnect: number;
}

/** The first four match the offline controller in GAME_LOGIC.md, section 10. */
export const DEFAULT_TIMINGS: RoomTimings = {
  deal: 250,
  aiBid: 650,
  aiPlay: 600,
  collect: 1400,
  roundBreak: 20_000,
  turn: 45_000,
  reconnect: 20_000,
};

const AI_NAMES = ['Mira', 'Kabir', 'Tara', 'Dev', 'Anaya', 'Rohan', 'Isha', 'Neel', 'Zoya', 'Arjun',
  'Leela', 'Vikram', 'Nisha', 'Farhan', 'Priya'];
const REMEMBERED_ACTIONS = 20;

interface Member {
  id: string;
  name: string;
  /** Proves on reconnection that this is the same person. Never sent to anyone else. */
  token: string;
  isAI: boolean;
  away: boolean;
  acks: Extract<ServerMessage, { t: 'ack' }>[];
}

export interface RoomSnapshot {
  schema: 1;
  code: string;
  status: RoomView['status'];
  seats: number;
  hostId: string;
  members: Member[];
  game: GameState | null;
}

export interface RoomDeps {
  random32: Random32;
  newId: () => string;
  timings?: Partial<RoomTimings>;
  /** Called after every change worth saving. */
  onChange?: (room: Room) => void;
}

type Send = (message: ServerMessage) => void;

/**
 * One table of players. It owns the only real copy of the game, runs the timers and AI, and gives
 * each person their own view. It knows nothing about sockets or files.
 */
export class Room {
  readonly code: string;
  private status: RoomView['status'] = 'lobby';
  private seats = MIN_PLAYERS;
  private hostId = '';
  private members: Member[] = [];
  private game: GameState | null = null;

  private readonly links = new Map<string, Send>();
  private readonly ready = new Set<string>();
  private readonly timings: RoomTimings;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** The wait in progress. The same wait keeps its deadline when other things change. */
  private wait: { key: string; endsAt: number; visible: boolean } | null = null;

  constructor(code: string, private readonly deps: RoomDeps, saved?: RoomSnapshot) {
    this.code = code;
    this.timings = { ...DEFAULT_TIMINGS, ...deps.timings };
    if (saved) {
      this.status = saved.status;
      this.seats = saved.seats;
      this.hostId = saved.hostId;
      this.members = saved.members;
      this.game = saved.game;
    }
  }

  // ---- People -----------------------------------------------------------------------------

  join(name: string, send: Send): { playerId: string } | { error: RoomErrorCode } {
    if (this.status !== 'lobby') return { error: 'GAME_STARTED' };
    if (this.members.length >= MAX_PLAYERS) return { error: 'ROOM_FULL' };
    if (this.members.length >= this.seats) return { error: 'ROOM_FULL' };
    const member: Member = {
      id: this.deps.newId(),
      name: this.freeName(name),
      token: this.deps.newId() + this.deps.newId(),
      isAI: false,
      away: false,
      acks: [],
    };
    this.members.push(member);
    if (!this.hostId) this.hostId = member.id;
    this.connect(member, send);
    return { playerId: member.id };
  }

  resume(token: string, send: Send): { playerId: string } | { error: RoomErrorCode } {
    const member = this.members.find((m) => !m.isAI && m.token === token);
    if (!member) return { error: 'SEAT_LOST' };
    this.links.get(member.id)?.({ t: 'closed', reason: 'replaced' });
    this.connect(member, send);
    return { playerId: member.id };
  }

  /** The connection dropped. In a game the seat is kept; in the lobby it is kept for a while. */
  disconnect(playerId: string, send: Send): void {
    if (this.links.get(playerId) !== send) return; // Already replaced by a newer connection
    this.links.delete(playerId);
    this.passHostOn();
    this.changed();
  }

  leave(playerId: string, reason: 'left' | 'kicked' = 'left'): void {
    const member = this.members.find((m) => m.id === playerId);
    if (!member || member.isAI) return;
    this.links.get(playerId)?.({ t: 'closed', reason });
    this.links.delete(playerId);
    this.ready.delete(playerId);
    if (this.status === 'playing') {
      // The others keep their game: the AI takes the seat for good.
      member.isAI = true;
      member.away = false;
      member.token = '';
      member.acks = [];
    } else {
      this.members = this.members.filter((m) => m !== member);
    }
    this.passHostOn();
    this.changed();
  }

  get hasPeople(): boolean {
    return this.members.some((m) => !m.isAI);
  }
  get connectedCount(): number {
    return this.links.size;
  }

  /** Stop everything and tell whoever is left. */
  close(): void {
    this.clearTimer();
    for (const send of this.links.values()) send({ t: 'closed', reason: 'expired' });
    this.links.clear();
  }

  // ---- Messages ---------------------------------------------------------------------------

  handle(playerId: string, message: ClientMessage): void {
    const member = this.members.find((m) => m.id === playerId && !m.isAI);
    const send = this.links.get(playerId);
    if (!member || !send) return;
    const refuse = (error: RoomErrorCode) => send({ t: 'error', error });
    const isHost = playerId === this.hostId;

    switch (message.t) {
      case 'seats': {
        const { seats } = message;
        if (!isHost) return refuse('NOT_HOST');
        if (this.status !== 'lobby') return refuse('NOT_NOW');
        if (!Number.isInteger(seats) || seats < MIN_PLAYERS || seats > MAX_PLAYERS)
          return refuse('BAD_MESSAGE');
        if (seats < this.members.length) return refuse('NOT_NOW');
        this.seats = seats;
        return this.changed();
      }
      case 'kick':
        if (!isHost) return refuse('NOT_HOST');
        if (this.status !== 'lobby' || message.playerId === playerId) return refuse('NOT_NOW');
        return this.leave(message.playerId, 'kicked');
      case 'start':
        if (!isHost) return refuse('NOT_HOST');
        if (this.status !== 'lobby') return refuse('NOT_NOW');
        return this.start();
      case 'again':
        if (!isHost) return refuse('NOT_HOST');
        if (this.status !== 'finished') return refuse('NOT_NOW');
        this.status = 'lobby';
        this.game = null;
        this.ready.clear();
        this.members = this.members.filter((m) => !m.isAI);
        this.members.forEach((m) => (m.away = false));
        return this.changed();
      case 'action':
        return this.act(member, send, message);
      case 'ready':
        if (this.game?.phase !== 'ROUND_COMPLETE' || message.round !== this.game.round) return;
        this.ready.add(playerId);
        member.away = false;
        return this.changed();
      case 'back':
        if (!member.away) return;
        member.away = false;
        return this.changed();
      case 'leave':
        return this.leave(playerId);
      default:
        return refuse('BAD_MESSAGE');
    }
  }

  private act(member: Member, send: Send, message: Extract<ClientMessage, { t: 'action' }>): void {
    const repeat = member.acks.find((a) => a.actionId === message.actionId);
    if (repeat) return send(repeat);

    let error: Extract<ServerMessage, { t: 'ack' }>['error'] = 'WRONG_PHASE';
    if (this.game && this.status === 'playing') {
      if (message.version !== this.game.version) error = 'STALE';
      else {
        // Built field by field: the player id always comes from the connection.
        const action: GameAction =
          message.action.type === 'BID'
            ? { type: 'BID', playerId: member.id, bid: message.action.bid }
            : { type: 'PLAY', playerId: member.id, cardId: message.action.cardId };
        const result = applyAction(this.game, action);
        error = result.ok ? null : result.error;
        if (result.ok) {
          this.game = result.state;
          member.away = false;
        }
      }
    }
    const ack = { t: 'ack', actionId: message.actionId, error } as const;
    member.acks = [...member.acks, ack].slice(-REMEMBERED_ACTIONS);
    send(ack);
    if (error === null) this.changed();
    else this.sendState(member.id);
  }

  // ---- Game flow --------------------------------------------------------------------------

  private start(): void {
    while (this.members.length < this.seats) {
      const free = AI_NAMES.filter((n) => !this.nameTaken(n));
      this.members.push({
        id: this.deps.newId(),
        name: free[0] ?? this.freeName('AI'),
        token: '',
        isAI: true,
        away: false,
        acks: [],
      });
    }
    this.game = initializeGame(this.members, randomInt(this.members.length, this.deps.random32));
    this.status = 'playing';
    this.changed();
  }

  /** What the game is waiting for right now, and what happens when the wait is over. */
  private next(): { key: string; ms: number; visible: boolean; run: () => void } | null {
    const game = this.game;
    // With nobody watching, the game pauses instead of playing itself out.
    if (!game || this.status !== 'playing' || this.links.size === 0) return null;
    const step = (ms: number, makeAction: () => GameAction) => ({
      key: `${game.version}`,
      ms,
      visible: false,
      run: () => this.advance(makeAction()),
    });

    switch (game.phase) {
      case 'DEALING':
        return step(this.timings.deal, () => ({
          type: 'DEAL',
          deck: shuffle(createDeck(), this.deps.random32),
        }));
      case 'TRICK_COMPLETE':
        return step(this.timings.collect, () => ({ type: 'COLLECT_TRICK' }));
      case 'ROUND_COMPLETE': {
        const waitingFor = this.members.filter(
          (m) => this.links.has(m.id) && !m.away && !this.ready.has(m.id),
        );
        const run = () => {
          this.ready.clear();
          this.advance({ type: 'NEXT_ROUND' });
        };
        return waitingFor.length === 0
          ? { key: `${game.version}:go`, ms: 0, visible: false, run }
          : { key: `${game.version}`, ms: this.timings.roundBreak, visible: true, run };
      }
      case 'BIDDING':
      case 'PLAYING_TRICK': {
        const member = this.members[game.turnIndex]!;
        const aiPlays = () => this.advance(this.aiAction(member.id));
        if (member.isAI || member.away) {
          const ms = game.phase === 'BIDDING' ? this.timings.aiBid : this.timings.aiPlay;
          return { key: `${game.version}:ai`, ms, visible: false, run: aiPlays };
        }
        const connected = this.links.has(member.id);
        return {
          key: `${game.version}:${connected ? 'turn' : 'reconnect'}`,
          ms: connected ? this.timings.turn : this.timings.reconnect,
          visible: true,
          run: () => {
            // From here the AI plays for them at its own pace until they tap "I'm back".
            member.away = true;
            aiPlays();
          },
        };
      }
      default:
        return null;
    }
  }

  private aiAction(playerId: string): GameAction {
    const view = getPlayerVisibleState(this.game!, playerId); // The AI sees no more than a person
    return view.phase === 'BIDDING'
      ? { type: 'BID', playerId, bid: chooseBid(view) }
      : { type: 'PLAY', playerId, cardId: chooseCard(view).id };
  }

  private advance(action: GameAction): void {
    const result = applyAction(this.game!, action);
    if (!result.ok) throw new Error(`The room made an illegal move: ${result.error}`);
    this.game = result.state;
    this.changed();
  }

  private changed(): void {
    if (this.game?.phase === 'GAME_COMPLETE') this.status = 'finished';
    this.schedule();
    this.members.forEach((m) => this.sendState(m.id));
    this.deps.onChange?.(this);
  }

  private schedule(): void {
    const next = this.next();
    if (next && this.wait?.key === next.key && this.timer) return;
    this.clearTimer();
    if (!next) return;
    this.wait = { key: next.key, endsAt: Date.now() + next.ms, visible: next.visible };
    this.timer = setTimeout(() => {
      this.timer = null;
      next.run();
    }, next.ms);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.wait = null;
  }

  // ---- Helpers ----------------------------------------------------------------------------

  private connect(member: Member, send: Send): void {
    this.links.set(member.id, send);
    member.away = false;
    this.passHostOn();
    send({ t: 'joined', code: this.code, playerId: member.id, token: member.token });
    this.changed();
  }

  /** The host must be someone who is here, or nobody could start the game. */
  private passHostOn(): void {
    if (this.links.has(this.hostId)) return;
    const heir = this.members.find((m) => this.links.has(m.id));
    if (heir) this.hostId = heir.id;
    else if (!this.members.some((m) => m.id === this.hostId && !m.isAI))
      this.hostId = this.members.find((m) => !m.isAI)?.id ?? '';
  }

  private nameTaken(name: string): boolean {
    return this.members.some((m) => m.name.toLowerCase() === name.toLowerCase());
  }
  private freeName(name: string): string {
    let result = name;
    for (let i = 2; this.nameTaken(result); i++) result = `${name} ${i}`;
    return result;
  }

  private sendState(playerId: string): void {
    this.links.get(playerId)?.({
      t: 'state',
      room: this.viewFor(playerId),
      game: this.game && getPlayerVisibleState(this.game, playerId),
    });
  }

  private viewFor(playerId: string): RoomView {
    return {
      code: this.code,
      status: this.status,
      seats: this.seats,
      hostId: this.hostId,
      you: playerId,
      members: this.members.map((m) => ({
        id: m.id,
        name: m.name,
        isAI: m.isAI,
        connected: m.isAI || this.links.has(m.id),
        away: m.away,
        ready: this.ready.has(m.id),
      })),
      timeLeft: this.wait?.visible ? Math.max(0, this.wait.endsAt - Date.now()) : null,
    };
  }

  snapshot(): RoomSnapshot {
    const { code, status, seats, hostId, members, game } = this;
    return { schema: 1, code, status, seats, hostId, members, game };
  }
}
