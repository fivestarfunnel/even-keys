/**
 * Runs the real migration in a real Postgres (PGlite, in this process), as the
 * same `anon` role the Data API uses. No Docker and no AWS account needed.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { fairSplit } from '../src/lib/fair'
import type { House } from '../src/lib/types'
import { random, randomWorth } from './helpers'

const secret = (who: string) => who.padEnd(43, 'x')
const migrations = new URL('../migrations/', import.meta.url)
let db: PGlite

/** Calls a function the way the Data API does: as `anon`, with nothing but its arguments. */
async function rpc<T = House>(fn: string, ...args: unknown[]): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec('set local role anon')
    const marks = args.map((_, i) => `$${i + 1}`).join(', ')
    const { rows } = await tx.query<{ out: T }>(`select public.${fn}(${marks}) as out`, args)
    return rows[0]!.out
  })
}

const rooms = ['Front', 'Garden', 'Attic'].map((name) => ({ name, size: 120, features: ['light'] }))
const people = ['Maya', 'Theo', 'Priya']
const newHouse = (owner = 'owner') => rpc('create_house', 'Alder St', 3000, rooms, people, secret(owner))
const bidsFor = (h: House, line: number[]) => Object.fromEntries(h.rooms.map((r, i) => [r.id, line[i]!]))

beforeAll(async () => {
  db = await PGlite.create()
  // What the Amplify backend provides before any migration runs.
  await db.exec('create role anon; create role authenticated; grant usage on schema public to anon, authenticated;')
  for (const file of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
    expect(file).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/)
    await db.exec(readFileSync(new URL(file, migrations), 'utf8'))
  }
}, 60_000)

describe('the referee', () => {
  it('works out the same split as the browser, to the cent', async () => {
    const next = random(21)
    for (let run = 0; run < 250; run++) {
      const n = 2 + (run % 5)
      const rent = 500 + Math.floor(next() * 6000)
      const worth = randomWorth(next, n, rent)
      const { rows } = await db.query<{ s: ReturnType<typeof fairSplit> }>('select private.fair_split($1::int[], $2) as s', [worth, rent])
      const mine = fairSplit(worth, rent)
      expect(rows[0]!.s).toEqual({ ...mine, rooms: mine.rooms.map((r) => r + 1) })
    }
  })

  it('runs a whole house from invite to answer', async () => {
    let h = await newHouse()
    expect(h).toMatchObject({ name: 'Alder St', rent: 3000, me: null, isOwner: true, result: null })
    expect(h.code).toMatch(/^[2-9a-z]{10}$/)
    const worth = [[1200, 1000, 800], [1300, 900, 800], [900, 900, 1200]]
    for (const [i, name] of people.entries()) {
      await rpc('claim_seat', h.code, h.seats[i]!.id, secret(name))
      const after = await rpc('seal_bids', h.code, secret(name), bidsFor(h, worth[i]!))
      expect(after.result === null).toBe(i < 2)
    }
    h = await rpc('get_house', h.code, null)
    const mine = fairSplit(worth, 3000)
    expect(h.result!.assignments.map((a) => a.cents)).toEqual(mine.cents)
    expect(h.result!.assignments.map((a) => h.rooms.findIndex((r) => r.id === a.roomId))).toEqual(mine.rooms)
    expect(h.result!.evenSplitSwaps).toBe(mine.evenSplitSwaps)
  })
})

describe('sealed means sealed', () => {
  it('gives the public key no way into any table', async () => {
    for (const table of ['houses', 'rooms', 'seats', 'bids'])
      for (const role of ['anon', 'authenticated'])
        await expect(
          db.transaction(async (tx) => {
            await tx.exec(`set local role ${role}`)
            await tx.query(`select * from public.${table}`)
          }),
        ).rejects.toThrow(/permission denied/)
  })

  it('gives the public key no way to call a private helper', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec('set local role anon')
        await tx.query(`select private.hash('x')`)
      }),
    ).rejects.toThrow(/permission denied/)
  })

  it("never shows one person another's bids, before or after, even to the owner", async () => {
    const h = await newHouse()
    const lines = [[1201, 999, 800], [1303, 897, 800], [901, 898, 1201]]
    for (const [i, name] of people.entries()) {
      await rpc('claim_seat', h.code, h.seats[i]!.id, secret(name))
      await rpc('seal_bids', h.code, secret(name), bidsFor(h, lines[i]!))
      const own = await rpc('get_house', h.code, secret(name))
      expect(Object.values(own.myBids!).sort()).toEqual([...lines[i]!].sort())
      for (const viewer of [null, secret('owner'), secret('stranger')]) {
        const seen = await rpc('get_house', h.code, viewer)
        expect(seen.myBids).toBeNull()
        expect(JSON.stringify(seen)).not.toMatch(/1201|1303|897|898|hash/)
      }
    }
  })
})

describe('refusals', () => {
  it('turns bad requests away', async () => {
    const h = await newHouse()
    const [maya, theo] = h.seats
    await expect(rpc('get_house', 'nope', null)).rejects.toThrow('HOUSE_NOT_FOUND')
    await expect(rpc('claim_seat', h.code, maya!.id, 'short')).rejects.toThrow('BAD_REQUEST')
    await rpc('claim_seat', h.code, maya!.id, secret('Maya'))
    await expect(rpc('claim_seat', h.code, maya!.id, secret('Eve'))).rejects.toThrow('SEAT_TAKEN')
    await expect(rpc('claim_seat', h.code, theo!.id, secret('Maya'))).rejects.toThrow('ALREADY_SEATED')
    await expect(rpc('seal_bids', h.code, secret('Eve'), {})).rejects.toThrow('NOT_SEATED')
    await expect(rpc('seal_bids', h.code, secret('Maya'), bidsFor(h, [1000, 1000, 999]))).rejects.toThrow('BIDS_DONT_ADD_UP')
    await expect(rpc('seal_bids', h.code, secret('Maya'), bidsFor(h, [4000, -500, -500]))).rejects.toThrow('BAD_REQUEST')
    await expect(rpc('seal_bids', h.code, secret('Maya'), {})).rejects.toThrow('BAD_REQUEST')
    await rpc('seal_bids', h.code, secret('Maya'), bidsFor(h, [1000, 1000, 1000]))
    await expect(rpc('seal_bids', h.code, secret('Maya'), bidsFor(h, [3000, 0, 0]))).rejects.toThrow('ALREADY_SEALED')
    await expect(rpc('release_seat', h.code, maya!.id, secret('Maya'))).rejects.toThrow('NOT_OWNER')
    await expect(rpc('delete_house', h.code, secret('Maya'))).rejects.toThrow('NOT_OWNER')
  })

  it('checks a new house', async () => {
    const make = (name: string, rent: number, r: unknown, p: unknown) => rpc('create_house', name, rent, r, p, secret('o'))
    await expect(make('', 3000, rooms, people)).rejects.toThrow('BAD_REQUEST')
    await expect(make('A', 5, rooms, people)).rejects.toThrow('BAD_REQUEST')
    await expect(make('A', 3000, rooms.slice(1), people)).rejects.toThrow('BAD_REQUEST')
    await expect(make('A', 3000, rooms, ['Maya', 'maya ', 'Theo'])).rejects.toThrow('BAD_REQUEST')
    await expect(make('A', 3000, [{ name: 'x', size: 'big' }, ...rooms.slice(1)], people)).rejects.toThrow('BAD_REQUEST')
  })

  it('lets the owner free a seat, which destroys its bids', async () => {
    const h = await newHouse()
    await rpc('claim_seat', h.code, h.seats[0]!.id, secret('Maya'))
    await rpc('seal_bids', h.code, secret('Maya'), bidsFor(h, [1000, 1000, 1000]))
    const freed = await rpc('release_seat', h.code, h.seats[0]!.id, secret('owner'))
    expect(freed.seats[0]).toMatchObject({ claimed: false, sealed: false })
    expect((await rpc('get_house', h.code, secret('Maya'))).myBids).toBeNull()
  })

  it('clears away houses after 60 days, and lets the owner delete one now', async () => {
    const old = await newHouse()
    await db.query(`update public.houses set created_at = now() - interval '61 days' where code = $1`, [old.code])
    const h = await newHouse()
    await expect(rpc('get_house', old.code, null)).rejects.toThrow('HOUSE_NOT_FOUND')
    expect(await rpc<boolean>('delete_house', h.code, secret('owner'))).toBe(true)
    await expect(rpc('get_house', h.code, null)).rejects.toThrow('HOUSE_NOT_FOUND')
  })
})
