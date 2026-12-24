/** A small seeded generator, so a failing case can be run again. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** One row of whole-dollar bids per person, each adding up to the rent. */
export function randomWorth(next: () => number, n: number, rent: number): number[][] {
  return Array.from({ length: n }, () => {
    const cuts = Array.from({ length: n - 1 }, () => Math.floor(next() * (rent + 1))).sort((a, b) => a - b)
    return [...cuts, rent].map((c, i) => c - (i ? cuts[i - 1]! : 0))
  })
}
