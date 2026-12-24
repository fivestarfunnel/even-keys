import { describe, expect, it } from 'vitest'
import { fairSplit, wantedSwaps } from '../src/lib/fair'
import { random, randomWorth } from './helpers'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('fairSplit', () => {
  it('keeps every promise the app makes, on 3,000 random houses', () => {
    const next = random(7)
    for (let run = 0; run < 3000; run++) {
      const n = 2 + (run % 5)
      const rent = 500 + Math.floor(next() * 6000)
      const worth = randomWorth(next, n, rent)
      const split = fairSplit(worth, rent)
      expect(new Set(split.rooms).size).toBe(n)
      expect(sum(split.cents)).toBe(rent * 100)
      expect(wantedSwaps(worth, split)).toBe(0)
      // Nobody pays more than they said their room was worth (a cent of rounding aside).
      split.rooms.forEach((r, i) => expect(split.cents[i]!).toBeLessThanOrEqual(worth[i]![r]! * 100 + 1))
    }
  })

  it('finds the best possible outcome for the worst-off person', () => {
    // Brute force over every whole-dollar price list for three rooms.
    const next = random(11)
    for (let run = 0; run < 40; run++) {
      const rent = 60
      const worth = randomWorth(next, 3, rent)
      const split = fairSplit(worth, rent)
      const worst = Math.min(...split.rooms.map((r, i) => worth[i]![r]! * 100 - split.cents[i]!))
      let best = -Infinity
      for (let a = -rent; a <= rent; a++)
        for (let b = -rent; b <= rent; b++) {
          const price = [a, b, rent - a - b]
          const left = split.rooms.map((r, i) => worth[i]![r]! - price[r]!)
          if (worth.every((row, i) => row.every((d, r) => d - price[r]! <= left[i]!))) best = Math.max(best, Math.min(...left))
        }
      expect(worst + 1).toBeGreaterThanOrEqual(best * 100)
    }
  })

  it('splits evenly when everyone feels the same about every room', () => {
    expect(fairSplit([[500, 500], [500, 500]], 1000).cents).toEqual([50000, 50000])
  })

  it('charges the same housemates different rents when they agree one room is better', () => {
    const { cents, rooms } = fairSplit([[700, 300], [700, 300]], 1000)
    expect(cents[rooms.indexOf(0)]).toBe(70000)
    expect(cents[rooms.indexOf(1)]).toBe(30000)
  })

  it('can price an unwanted room below zero, and says so', () => {
    const worth = [[36, 34, 30, 0], [31, 36, 33, 0], [34, 30, 36, 0], [32, 33, 35, 0]].map((r) => r.map((x) => x * 10))
    const split = fairSplit(worth, 1000)
    expect(wantedSwaps(worth, split)).toBe(0)
    expect(Math.min(...split.cents)).toBeLessThan(0)
  })

  it('refuses bids that do not add up', () => {
    expect(() => fairSplit([[500, 400], [500, 500]], 1000)).toThrow()
  })
})
