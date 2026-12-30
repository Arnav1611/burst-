/** Where things sit on the table, in percent of its width and height. Index 0 is the player to your left. */
export interface SeatSpot {
  x: number;
  y: number;
}

const SPOTS: Record<number, SeatSpot[]> = {
  3: [
    { x: 15.5, y: 18.8 },
    { x: 50, y: 13.4 },
    { x: 84.5, y: 18.8 },
  ],
  4: [
    { x: 13, y: 23.5 },
    { x: 36, y: 14 },
    { x: 64, y: 14 },
    { x: 87, y: 23.5 },
  ],
  5: [
    { x: 12, y: 33 },
    { x: 20, y: 18.5 },
    { x: 50, y: 13.4 },
    { x: 80, y: 18.5 },
    { x: 88, y: 33 },
  ],
  6: [
    { x: 11.5, y: 37 },
    { x: 13, y: 23 },
    { x: 37, y: 13.8 },
    { x: 63, y: 13.8 },
    { x: 87, y: 23 },
    { x: 88.5, y: 37 },
  ],
  7: [
    { x: 11.5, y: 44 },
    { x: 11.5, y: 31 },
    { x: 22, y: 18 },
    { x: 50, y: 13.4 },
    { x: 78, y: 18 },
    { x: 88.5, y: 31 },
    { x: 88.5, y: 44 },
  ],
};
export const seatSpots = (opponents: number): SeatSpot[] => SPOTS[opponents]!;

/** Place in the ring for the card of the player `step` seats clockwise from you (0 is you). */
export function trickSpot(step: number, players: number): { x: number; y: number; tilt: number } {
  if (step === 0) return { x: 48, y: 57.5, tilt: 10 };
  const opponents = players - 1;
  const spread = 60 + (opponents - 3) * 10;
  const angle = -spread + ((step - 1) * 2 * spread) / (opponents - 1);
  const rad = (angle * Math.PI) / 180;
  const tilts = [-52, -12, 40];
  return {
    x: 50 + Math.sin(rad) * (opponents > 4 ? 23 : 21.5),
    y: 48.3 - Math.cos(rad) * (opponents > 4 ? 12 : 10.6),
    tilt: opponents === 3 ? tilts[step - 1]! : angle * 0.45,
  };
}
