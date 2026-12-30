import { TRUMP, type Card, type PlayerView, type Suit } from '@burst/game-engine';

/** What a careful player remembers from their own hand and the public tricks of this round. */
export class Memory {
  private readonly known = new Set<string>();
  private readonly voids = new Map<number, Set<Suit>>();

  constructor(private readonly view: PlayerView) {
    view.hand.forEach((c) => this.known.add(c.id));
    for (const trick of [...view.completedTricks.map((t) => t.plays), view.currentTrick]) {
      const lead = trick[0]?.card.suit;
      for (const { playerIndex, card } of trick) {
        this.known.add(card.id);
        if (card.suit !== lead) {
          if (!this.voids.has(playerIndex)) this.voids.set(playerIndex, new Set());
          this.voids.get(playerIndex)!.add(lead!);
        }
      }
    }
  }

  /** Higher cards of the same suit that are neither seen nor held. */
  higherUnseen(card: Card): number {
    let count = 0;
    for (let rank = card.rank + 1; rank <= 14; rank++)
      if (!this.known.has(`${card.suit}${rank}`)) count++;
    return count;
  }

  isVoid(player: number, suit: Suit): boolean {
    return this.voids.get(player)?.has(suit) ?? false;
  }

  /** An opponent is void in this side suit and may still hold a Heart. */
  ruffRisk(suit: Suit): boolean {
    return (
      suit !== TRUMP &&
      this.view.players.some(
        (_, i) => i !== this.view.myIndex && this.isVoid(i, suit) && !this.isVoid(i, TRUMP),
      )
    );
  }

  isMaster(card: Card): boolean {
    return this.higherUnseen(card) === 0 && !this.ruffRisk(card.suit);
  }
}
