import type { CardId, GameError, PlayerView } from '@burst/game-engine';

/** Raise this when an old app can no longer talk to a new server. */
export const PROTOCOL_VERSION = 1;
export const CODE_LENGTH = 5;
/** No I, L, O, U, 0 or 1, so a code is easy to read aloud and never spells much. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const MAX_NAME_LENGTH = 14;

export type ClientMessage =
  | { t: 'create'; v: number; name: string }
  | { t: 'join'; v: number; code: string; name: string }
  | { t: 'resume'; v: number; code: string; token: string }
  | { t: 'seats'; seats: number }
  | { t: 'kick'; playerId: string }
  | { t: 'start' }
  | {
      t: 'action';
      /** Made by the client. Sending the same id again never plays twice. */
      actionId: string;
      /** The game version the player was looking at when they tapped. */
      version: number;
      action: { type: 'BID'; bid: number } | { type: 'PLAY'; cardId: CardId };
    }
  | { t: 'ready'; round: number }
  | { t: 'back' }
  | { t: 'again' }
  | { t: 'leave' }
  | { t: 'ping' };

export type RoomErrorCode =
  | 'BAD_MESSAGE'
  | 'UPDATE_REQUIRED'
  | 'BAD_NAME'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'GAME_STARTED'
  | 'SEAT_LOST'
  | 'NOT_HOST'
  | 'NOT_NOW'
  | 'TOO_MANY_ROOMS'
  | 'TOO_FAST';

export type ServerMessage =
  | { t: 'joined'; code: string; playerId: string; token: string }
  | { t: 'state'; room: RoomView; game: PlayerView | null }
  | { t: 'ack'; actionId: string; error: GameError | 'STALE' | null }
  | { t: 'error'; error: RoomErrorCode }
  /** The server has let go of this player. Do not reconnect. */
  | { t: 'closed'; reason: 'left' | 'kicked' | 'replaced' | 'expired' }
  | { t: 'pong' };

export interface RoomView {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  seats: number;
  hostId: string;
  you: string;
  members: {
    id: string;
    name: string;
    isAI: boolean;
    connected: boolean;
    /** The AI is playing this person's cards until they come back. */
    away: boolean;
    ready: boolean;
  }[];
  /** Milliseconds left for the player whose turn it is, or for the pause between rounds. */
  timeLeft: number | null;
}

export const cleanName = (name: unknown): string =>
  typeof name === 'string'
    ? Array.from(name.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim())
        .slice(0, MAX_NAME_LENGTH)
        .join('')
        .trim()
    : '';

export const cleanCode = (code: unknown): string =>
  typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
