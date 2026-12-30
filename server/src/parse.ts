import type { ClientMessage } from '@burst/room';

const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const whole = (v: unknown): v is number => Number.isSafeInteger(v);

/** Returns null for anything that is not a well-formed message. */
export function parseMessage(raw: string): ClientMessage | null {
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  switch (m.t) {
    case 'create':
      return whole(m.v) && text(m.name, 200) ? { t: 'create', v: m.v, name: m.name } : null;
    case 'join':
      return whole(m.v) && text(m.name, 200) && text(m.code, 40)
        ? { t: 'join', v: m.v, code: m.code, name: m.name }
        : null;
    case 'resume':
      return whole(m.v) && text(m.code, 40) && text(m.token, 200)
        ? { t: 'resume', v: m.v, code: m.code, token: m.token }
        : null;
    case 'seats':
      return whole(m.seats) ? { t: 'seats', seats: m.seats } : null;
    case 'kick':
      return text(m.playerId, 100) ? { t: 'kick', playerId: m.playerId } : null;
    case 'ready':
      return whole(m.round) ? { t: 'ready', round: m.round } : null;
    case 'action': {
      const a = m.action;
      if (!text(m.actionId, 100) || !whole(m.version) || typeof a !== 'object' || a === null)
        return null;
      const base = { t: 'action', actionId: m.actionId, version: m.version } as const;
      if (a.type === 'BID' && whole(a.bid)) return { ...base, action: { type: 'BID', bid: a.bid } };
      if (a.type === 'PLAY' && text(a.cardId, 5))
        return { ...base, action: { type: 'PLAY', cardId: a.cardId } };
      return null;
    }
    case 'start':
    case 'back':
    case 'again':
    case 'leave':
    case 'ping':
      return { t: m.t };
    default:
      return null;
  }
}
