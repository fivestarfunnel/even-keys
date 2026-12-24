import type { Bids } from './types'

/** An even starting point in whole dollars that adds up to the rent. */
export function evenBids(roomIds: string[], rent: number): Bids {
  const base = Math.floor(rent / roomIds.length)
  const spare = rent - base * roomIds.length
  return Object.fromEntries(roomIds.map((id, i) => [id, base + (i < spare ? 1 : 0)]))
}

/**
 * Sets one room and moves the difference onto the others, so the total never
 * leaves the rent. Rooms the person hasn't set yet give way first, then the
 * ones they set longest ago, so a number you just chose stays where you put it.
 *
 * `touched` lists room ids from the oldest change to the newest.
 */
export function setBid(bids: Bids, touched: string[], id: string, wanted: number, rent: number): Bids {
  const value = Math.min(rent, Math.max(0, Math.round(wanted) || 0))
  const next: Bids = { ...bids, [id]: value }
  const others = Object.keys(bids).filter((k) => k !== id)
  const fresh = others.filter((k) => !touched.includes(k))
  const groups = [fresh, ...touched.filter((k) => k !== id && k in bids).map((k) => [k])].filter((g) => g.length)

  let left = rent - value - others.reduce((sum, k) => sum + bids[k]!, 0)
  for (const group of groups) {
    if (left === 0) break
    left = spread(next, group, left)
  }
  return next
}

/** Adds `amount` across `ids` in proportion to their size, never below zero. Returns what didn't fit. */
function spread(bids: Bids, ids: string[], amount: number): number {
  const sum = ids.reduce((s, k) => s + bids[k]!, 0)
  const target = Math.max(0, sum + amount)
  const shares = ids.map((k) => (sum > 0 ? (bids[k]! / sum) * target : target / ids.length))
  ids.forEach((k, i) => (bids[k] = Math.floor(shares[i]!)))
  let spare = target - ids.reduce((s, k) => s + bids[k]!, 0)
  const byRemainder = ids.map((k, i) => ({ k, rest: shares[i]! % 1 })).sort((a, b) => b.rest - a.rest)
  for (const { k } of byRemainder) {
    if (spare-- <= 0) break
    bids[k]!++
  }
  return sum + amount - target
}
