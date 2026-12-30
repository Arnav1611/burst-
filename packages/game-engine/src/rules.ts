import { TRUMP, type Card } from './cards';
import type { PlayedCard } from './types';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;

export const initialCards = (players: number): number => Math.floor(52 / players);
export const cardsInRound = (players: number, round: number): number =>
  initialCards(players) - round + 1;

/** The bid that would make the total equal the tricks, or null when none is ruled out. */
export function forbiddenBid(
  bids: readonly (number | null)[],
  seat: number,
  dealerIndex: number,
  cardsPerPlayer: number,
): number | null {
  if (seat !== dealerIndex) return null;
  const others = bids.reduce<number>((sum, bid, i) => (i === seat ? sum : sum + (bid ?? 0)), 0);
  const forbidden = cardsPerPlayer - others;
  return forbidden >= 0 ? forbidden : null;
}

export function getLegalBids(
  bids: readonly (number | null)[],
  seat: number,
  dealerIndex: number,
  cardsPerPlayer: number,
): number[] {
  const forbidden = forbiddenBid(bids, seat, dealerIndex, cardsPerPlayer);
  return Array.from({ length: cardsPerPlayer + 1 }, (_, bid) => bid).filter((b) => b !== forbidden);
}

export function getLegalCards(hand: readonly Card[], trick: readonly PlayedCard[]): Card[] {
  const lead = trick[0]?.card.suit;
  const following = hand.filter((c) => c.suit === lead);
  return following.length > 0 ? following : [...hand];
}

/** Does card `c` beat the current best card `b`? */
export const beats = (c: Card, b: Card): boolean =>
  c.suit === b.suit ? c.rank > b.rank : c.suit === TRUMP;

export function trickWinner(trick: readonly PlayedCard[]): PlayedCard {
  if (trick.length === 0) throw new Error('An empty trick has no winner');
  return trick.reduce((best, play) => (beats(play.card, best.card) ? play : best));
}

export const roundScore = (bid: number, tricksWon: number): number =>
  tricksWon === bid ? 11 * bid + 10 : 0;

/** Seats that share the highest total. There is no tiebreaker. */
export function getWinners(players: readonly { totalScore: number }[]): number[] {
  const best = Math.max(...players.map((p) => p.totalScore));
  return players.flatMap((p, i) => (p.totalScore === best ? [i] : []));
}
