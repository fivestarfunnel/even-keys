import { expect, it } from 'vitest'
import { evenBids, setBid } from '../src/lib/balance'
import { random } from './helpers'

const sum = (b: Record<string, number>) => Object.values(b).reduce((a, c) => a + c, 0)

it('starts even and exact', () => {
  expect(evenBids(['a', 'b', 'c'], 1000)).toEqual({ a: 334, b: 333, c: 333 })
})

it('always adds up to the rent and never goes below zero', () => {
  const next = random(3)
  const ids = ['a', 'b', 'c', 'd', 'e']
  let bids = evenBids(ids, 2950)
  let touched: string[] = []
  for (let i = 0; i < 5000; i++) {
    const id = ids[Math.floor(next() * 5)]!
    bids = setBid(bids, touched, id, next() * 3600 - 300, 2950)
    touched = [...touched.filter((t) => t !== id), id]
    expect(sum(bids)).toBe(2950)
    expect(Math.min(...Object.values(bids))).toBeGreaterThanOrEqual(0)
  }
})

it('leaves the rooms you already set alone while others can give way', () => {
  const start = evenBids(['a', 'b', 'c', 'd'], 2000)
  const one = setBid(start, [], 'a', 800, 2000)
  expect(one).toEqual({ a: 800, b: 400, c: 400, d: 400 })
  expect(setBid(one, ['a'], 'b', 600, 2000)).toEqual({ a: 800, b: 600, c: 300, d: 300 })
})

it('treats a non-number as zero', () => {
  expect(sum(setBid(evenBids(['a', 'b'], 100), [], 'a', Number.NaN, 100))).toBe(100)
})
