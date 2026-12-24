/**
 * Fair rent division.
 *
 * Each person says what every room is worth to them, and their numbers add up
 * to the rent. We want one room and one price each, such that nobody would
 * rather have someone else's room at that person's price ("envy-free"), and,
 * among all such answers, the one that leaves the least happy person as happy
 * as possible ("maximin").
 *
 *   1. Give out the rooms so the total worth is as high as it can be.
 *   2. Let gap(i, j) be how much more j's room is worth to i than to j. For i
 *      not to envy j, i must come out ahead of j by at least gap(i, j).
 *   3. Take the longest chain of gaps starting at each person, L(i). No answer
 *      can leave i less than L(i) above the worst-off person, and setting
 *      everyone exactly L(i) above is always allowed. So that is the answer.
 *
 * Step 3 replaces a linear program with one Floyd-Warshall pass, which is why
 * the same algorithm fits in a small SQL function (migrations/, fair_split).
 * Background: Gal, Mash, Procaccia and Zick, "Which Is the Fairest (Rent
 * Division) of Them All?", 2016.
 */

export interface Split {
  /** rooms[i] is the index of person i's room. */
  rooms: number[]
  /** cents[i] is what person i pays. The list adds up to the rent exactly. */
  cents: number[]
  evenSplitSwaps: number
}

/** worth[i][r]: what room r is worth to person i, in whole dollars. */
export function fairSplit(worth: number[][], rent: number): Split {
  const n = worth.length
  if (n < 1 || worth.some((row) => row.length !== n)) throw new Error('One room per person is needed')
  if (worth.some((row) => row.reduce((a, b) => a + b, 0) !== rent)) throw new Error('Bids must add up to the rent')

  const v = worth.map((row) => row.map((d) => d * 100))
  const total = rent * 100
  const rooms = bestRooms(v)

  // chain[i][j]: the longest chain of gaps from i to j.
  const chain = v.map((row, i) => rooms.map((r, j) => (i === j ? 0 : row[r]! - v[j]![r]!)))
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) chain[i]![j] = Math.max(chain[i]![j]!, chain[i]![k]! + chain[k]![j]!)
  const lead = chain.map((row) => Math.max(...row))

  // Work in n-ths of a cent so the arithmetic stays exact, then hand the few
  // left-over cents to the first people on the list.
  const surplus = rooms.reduce((sum, r, i) => sum + v[i]![r]! - lead[i]!, 0) - total
  const parts = rooms.map((r, i) => n * (v[i]![r]! - lead[i]!) - surplus)
  const cents = parts.map((p) => Math.floor(p / n))
  const spare = total - cents.reduce((a, b) => a + b, 0)
  for (let i = 0; i < spare; i++) cents[i]!++

  return { rooms, cents, evenSplitSwaps: v.filter((row, i) => Math.max(...row) > row[rooms[i]!]!).length }
}

/** The room for each person that makes the total worth largest (subset DP). */
function bestRooms(v: number[][]): number[] {
  const n = v.length
  const best = new Array<number>(1 << n).fill(-1)
  const pick = new Array<number>(1 << n).fill(-1)
  best[0] = 0
  for (let mask = 1; mask < 1 << n; mask++) {
    const person = popcount(mask) - 1
    for (let r = 0; r < n; r++) {
      if (!(mask & (1 << r))) continue
      const value = best[mask ^ (1 << r)]! + v[person]![r]!
      if (value > best[mask]!) {
        best[mask] = value
        pick[mask] = r
      }
    }
  }
  const rooms = new Array<number>(n)
  for (let mask = (1 << n) - 1, i = n - 1; i >= 0; i--) {
    rooms[i] = pick[mask]!
    mask ^= 1 << pick[mask]!
  }
  return rooms
}

function popcount(x: number): number {
  let c = 0
  for (; x; x &= x - 1) c++
  return c
}

/**
 * The number of (person, other room) pairs where a swap would leave the person
 * better off. Splitting a rent into whole cents can shift a tie by one cent, so
 * a gain of a single cent is a tie, not a reason to swap.
 */
export function wantedSwaps(worth: number[][], split: Pick<Split, 'rooms' | 'cents'>): number {
  const priceOf = new Map(split.rooms.map((r, i) => [r, split.cents[i]!]))
  let swaps = 0
  worth.forEach((row, i) => {
    const mine = row[split.rooms[i]!]! * 100 - split.cents[i]!
    row.forEach((d, r) => {
      if (d * 100 - priceOf.get(r)! > mine + 1) swaps++
    })
  })
  return swaps
}
