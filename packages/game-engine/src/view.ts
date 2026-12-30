import { getLegalBids, getLegalCards } from './rules';
import type { GameState, PlayerView } from './types';

/**
 * What one player is allowed to see. Fields are copied one by one, so a secret field added to
 * GameState later is not exposed by accident.
 */
export function getPlayerVisibleState(state: GameState, playerId: string): PlayerView {
  const me = state.players.findIndex((p) => p.id === playerId);
  if (me < 0) throw new Error('Not a player in this game');
  const myTurn = state.turnIndex === me;
  const hand = state.hands[me]!;
  return {
    version: state.version,
    phase: state.phase,
    myIndex: me,
    players: state.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      totalScore: p.totalScore,
      cardCount: state.hands[i]!.length,
    })),
    round: state.round,
    totalRounds: state.totalRounds,
    cardsPerPlayer: state.cardsPerPlayer,
    dealerIndex: state.dealerIndex,
    turnIndex: state.turnIndex,
    hand,
    bids: state.bids,
    tricksWon: state.tricksWon,
    currentTrick: state.currentTrick,
    completedTricks: state.completedTricks,
    history: state.history,
    legalBids:
      myTurn && state.phase === 'BIDDING'
        ? getLegalBids(state.bids, me, state.dealerIndex, state.cardsPerPlayer)
        : [],
    legalCardIds:
      myTurn && state.phase === 'PLAYING_TRICK'
        ? getLegalCards(hand, state.currentTrick).map((c) => c.id)
        : [],
  };
}
