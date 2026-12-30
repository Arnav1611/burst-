import type { Card } from './cards';

/** Returns a uniform integer from 0 to 2^32 - 1. */
export type Random32 = () => number;

/** Uniform integer from 0 to n - 1. Rejects the leftover range so no result is favoured. */
export function randomInt(n: number, random32: Random32): number {
  const limit = 2 ** 32 - (2 ** 32 % n);
  let value = random32();
  while (value >= limit) value = random32();
  return value % n;
}

/** Fisher-Yates. Returns a new array. */
export function shuffle(deck: readonly Card[], random32: Random32): Card[] {
  const out = [...deck];
  for (let i = out.length - 1; i >= 1; i--) {
    const j = randomInt(i + 1, random32);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Seeded generator for tests, so a failing game can be replayed. */
export function mulberry32(seed: number): Random32 {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}
