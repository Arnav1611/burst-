import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CardId, GameError, PlayerView } from '@burst/game-engine';
import {
  PROTOCOL_VERSION,
  cleanCode,
  cleanName,
  type ClientMessage,
  type RoomErrorCode,
  type RoomView,
  type ServerMessage,
} from '@burst/room';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { SOCKET_URL } from './server-url';

const NAME_KEY = 'burst.name';
const SHADE_KEY = 'burst.shade';
const SEAT_KEY = 'burst.seat';
const PING_EVERY = 5_000;
const SILENCE_LIMIT = 12_000;
const CONNECT_LIMIT = 8_000;

/** Shade of the hand that holds your cards. Only you see it, so it stays on this device. */
export const HAND_SHADES = ['light', 'medium', 'dark'] as const;
export type HandShade = (typeof HAND_SHADES)[number];

export interface BurstState {
  /** False until the saved name and seat are read */
  loaded: boolean;
  name: string;
  shade: HandShade;
  /** Joining: waiting for the first answer. Lost: reconnecting to a room we have a seat in. */
  link: 'idle' | 'joining' | 'live' | 'lost';
  room: RoomView | null;
  game: PlayerView | null;
  /** Local clock time at which the current wait ends */
  deadline: number | null;
  /** A move was sent and has not been answered yet */
  sending: boolean;
  notice: { id: number; text: string } | null;
}

type Action = Extract<ClientMessage, { t: 'action' }>;
type Entry = Extract<ClientMessage, { t: 'create' | 'join' | 'resume' }>;

const ERRORS: Record<RoomErrorCode | GameError | 'STALE', string> = {
  BAD_MESSAGE: 'Something went wrong. Please try again.',
  UPDATE_REQUIRED: 'Please update Burst to play online.',
  BAD_NAME: 'Please enter your name first.',
  ROOM_NOT_FOUND: 'No room has that code. Check it and try again.',
  ROOM_FULL: 'That room is full.',
  GAME_STARTED: 'That game has already started.',
  SEAT_LOST: 'That game has ended.',
  NOT_HOST: 'Only the host can do that.',
  NOT_NOW: 'That is not possible right now.',
  TOO_MANY_ROOMS: 'The server is full. Please try again later.',
  TOO_FAST: 'Too many tries. Wait a minute and try again.',
  WRONG_PHASE: 'That move came too late.',
  STALE: 'That move came too late.',
  NOT_YOUR_TURN: 'It is not your turn.',
  INVALID_BID: 'That bid is not allowed.',
  FORBIDDEN_BID: 'That bid would make the total equal the tricks.',
  CARD_NOT_IN_HAND: 'You no longer hold that card.',
  MUST_FOLLOW_SUIT: 'You must follow the leading suit.',
  INVALID_DECK: 'Something went wrong. Please try again.',
};

const CLOSED: Record<Extract<ServerMessage, { t: 'closed' }>['reason'], string | null> = {
  left: null,
  kicked: 'The host removed you from the room.',
  replaced: 'You opened this game on another screen.',
  expired: 'The room was closed.',
};

/** Talks to the server and holds everything the screens show. */
class Connection {
  private state: BurstState = {
    loaded: false, name: '', shade: 'light', link: 'idle', room: null, game: null, deadline: null, sending: false, notice: null,
  };
  private readonly listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private seat: { code: string; token: string } | null = null;
  private pending: Action | null = null;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private watch: ReturnType<typeof setInterval> | undefined;
  private lastHeard = 0;
  private noticeId = 0;
  private actionCount = 0;
  private readonly actionPrefix = Math.random().toString(36).slice(2);

  constructor() {
    void this.load();
    AppState.addEventListener('change', (s) => {
      // Phones freeze sockets in the background, so check at once on return.
      if (s !== 'active' || !this.seat) return;
      if (this.state.link === 'lost') this.open({ t: 'resume', v: PROTOCOL_VERSION, ...this.seat });
      else this.send({ t: 'ping' });
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  get = () => this.state;
  private set(changes: Partial<BurstState>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((l) => l());
  }

  private async load() {
    try {
      const [name, shade, seat] = await Promise.all([NAME_KEY, SHADE_KEY, SEAT_KEY].map((key) => AsyncStorage.getItem(key)));
      this.set({ name: name ?? '', shade: HAND_SHADES.find((s) => s === shade) ?? 'light' });
      if (seat) this.seat = JSON.parse(seat);
    } catch {
      this.seat = null; // Unreadable storage only costs the saved name and seat
    }
    this.set({ loaded: true, link: this.seat ? 'lost' : 'idle' });
    if (this.seat) this.open({ t: 'resume', v: PROTOCOL_VERSION, ...this.seat });
  }

  // ---- What the screens can do ------------------------------------------------------------

  notify = (text: string) => this.set({ notice: { id: ++this.noticeId, text } });

  setName = (name: string) => {
    this.set({ name });
    AsyncStorage.setItem(NAME_KEY, name).catch(() => {});
  };

  setShade = (shade: HandShade) => {
    this.set({ shade });
    AsyncStorage.setItem(SHADE_KEY, shade).catch(() => {});
  };

  createRoom = () => {
    const name = cleanName(this.state.name);
    if (!name) return this.notify(ERRORS.BAD_NAME);
    this.enter({ t: 'create', v: PROTOCOL_VERSION, name });
  };

  joinRoom = (code: string) => {
    const name = cleanName(this.state.name);
    if (!name) return this.notify(ERRORS.BAD_NAME);
    this.enter({ t: 'join', v: PROTOCOL_VERSION, name, code: cleanCode(code) });
  };

  private enter(entry: Entry) {
    if (this.state.link === 'joining') return;
    this.retries = 0;
    this.set({ link: 'joining' });
    this.open(entry);
  }

  bid = (bid: number) => this.act({ type: 'BID', bid });
  play = (cardId: CardId) => this.act({ type: 'PLAY', cardId });
  private act(action: Action['action']) {
    if (this.pending || !this.state.game) return;
    this.pending = {
      t: 'action',
      actionId: `${this.actionPrefix}-${++this.actionCount}`,
      version: this.state.game.version,
      action,
    };
    this.set({ sending: true });
    this.send(this.pending);
  }

  setSeats = (seats: number) => this.send({ t: 'seats', seats });
  kick = (playerId: string) => this.send({ t: 'kick', playerId });
  start = () => this.send({ t: 'start' });
  again = () => this.send({ t: 'again' });
  back = () => this.send({ t: 'back' });
  ready = () => this.state.game && this.send({ t: 'ready', round: this.state.game.round });

  /** Always gets you home, even with no connection. */
  leave = () => {
    this.send({ t: 'leave' });
    this.forget();
  };

  // ---- Socket -----------------------------------------------------------------------------

  private send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private open(entry: Entry) {
    this.drop();
    const socket = new WebSocket(SOCKET_URL);
    this.socket = socket;
    this.lastHeard = Date.now();
    let opened = false;

    socket.onopen = () => {
      opened = true;
      this.lastHeard = Date.now();
      socket.send(JSON.stringify(entry));
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      this.lastHeard = Date.now();
      this.receive(JSON.parse(String(event.data)) as ServerMessage);
    };
    socket.onclose = () => this.socket === socket && this.lost();
    this.watch = setInterval(() => {
      const silence = Date.now() - this.lastHeard;
      if (silence > (opened ? SILENCE_LIMIT : CONNECT_LIMIT)) this.lost();
      else if (opened) this.send({ t: 'ping' });
    }, PING_EVERY);
  }

  private drop() {
    clearInterval(this.watch);
    clearTimeout(this.retryTimer);
    const old = this.socket;
    this.socket = null;
    old?.close();
  }

  private lost() {
    this.drop();
    if (!this.seat) {
      this.set({ link: 'idle' });
      return this.notify('Could not reach the server. Check your connection and try again.');
    }
    const seat = this.seat;
    this.set({ link: 'lost' });
    const wait = Math.min(8000, 500 * 2 ** this.retries++) * (0.75 + Math.random() / 2);
    this.retryTimer = setTimeout(() => this.open({ t: 'resume', v: PROTOCOL_VERSION, ...seat }), wait);
  }

  private forget(notice?: string | null) {
    this.drop();
    this.seat = null;
    this.pending = null;
    AsyncStorage.removeItem(SEAT_KEY).catch(() => {});
    this.set({ link: 'idle', room: null, game: null, deadline: null, sending: false });
    if (notice) this.notify(notice);
  }

  private receive(message: ServerMessage) {
    switch (message.t) {
      case 'joined':
        this.seat = { code: message.code, token: message.token };
        this.retries = 0;
        AsyncStorage.setItem(SEAT_KEY, JSON.stringify(this.seat)).catch(() => {});
        // The answer to this move may have been lost. The same id is never played twice.
        if (this.pending) this.send(this.pending);
        return this.set({ link: 'live' });
      case 'state':
        return this.set({
          room: message.room,
          game: message.game,
          deadline: message.room.timeLeft === null ? null : Date.now() + message.room.timeLeft,
        });
      case 'ack':
        if (message.actionId !== this.pending?.actionId) return;
        this.pending = null;
        this.set({ sending: false });
        if (message.error) this.notify(ERRORS[message.error]);
        return;
      case 'error':
        if (message.error === 'SEAT_LOST' || message.error === 'UPDATE_REQUIRED')
          return this.forget(ERRORS[message.error]);
        if (this.state.link === 'joining') {
          this.drop();
          this.set({ link: 'idle' });
        }
        if (this.state.link === 'lost') return this.lost(); // Not let back in yet, so try later
        return this.notify(ERRORS[message.error]);
      case 'closed':
        return this.forget(CLOSED[message.reason]);
      case 'pong':
    }
  }
}

export const connection = new Connection();
export const useConnection = () =>
  useSyncExternalStore(connection.subscribe, connection.get, connection.get);
