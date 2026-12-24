/** Houses settled by passing one phone around. Everything stays in this browser. */
import { fairSplit } from '../lib/fair'
import type { Bids, House, NewHouse } from '../lib/types'
import { forget, forgetHouse, read, remember, write } from './device'
import { StoreError, type Store } from './store'

interface Saved {
  house: House
  bids: Record<string, Bids>
}

const load = (code: string): Saved => {
  const saved = read<Saved>(`house.${code}`)
  if (!saved?.house) throw new StoreError('HOUSE_NOT_FOUND')
  return saved
}

function save(code: string, { name, rent, rooms, people }: NewHouse): House {
  const house: House = {
    code,
    mode: 'local',
    name,
    rent,
    rooms: rooms.map((r, i) => ({ ...r, id: `room-${i}` })),
    seats: people.map((p, i) => ({ id: `seat-${i}`, name: p, claimed: true, sealed: false })),
    me: null,
    isOwner: true,
    myBids: null,
    result: null,
  }
  write(`house.${code}`, { house, bids: {} } satisfies Saved)
  return house
}

function seal(code: string, seatId: string, mine: Bids): House {
  const { house, bids } = load(code)
  const all = { ...bids, [seatId]: mine }
  const seats = house.seats.map((s) => (s.id === seatId ? { ...s, sealed: true } : s))
  const next: House = { ...house, seats }
  if (seats.every((s) => s.sealed)) {
    const worth = seats.map((s) => house.rooms.map((r) => all[s.id]![r.id]!))
    const split = fairSplit(worth, house.rent)
    next.result = {
      evenSplitSwaps: split.evenSplitSwaps,
      assignments: seats.map((s, i) => ({ seatId: s.id, roomId: house.rooms[split.rooms[i]!]!.id, cents: split.cents[i]! })),
    }
  }
  write(`house.${code}`, { house: next, bids: all } satisfies Saved)
  return next
}

export const local: Store = {
  async create(draft) {
    const house = save(Math.random().toString(36).slice(2, 10), draft)
    remember({ code: house.code, mode: 'local', name: house.name })
    return house
  },
  get: async (code) => load(code).house,
  seal: async (code, seatId, bids) => seal(code, seatId, bids),
  async remove(code) {
    forget(`house.${code}`)
    forgetHouse(code)
  },
}

/** One person's own numbers, for the "why this is fair to you" table. */
export const localBids = (code: string, seatId: string): Bids | null => read<Saved>(`house.${code}`)?.bids[seatId] ?? null

export const SAMPLE_CODE = 'sample'

/** A house where everyone but Sam has already sealed their numbers. */
export function startSample(house: NewHouse, worth: number[][]): House {
  let sample = save(SAMPLE_CODE, house)
  worth.slice(0, -1).forEach((line, i) => {
    sample = seal(SAMPLE_CODE, `seat-${i}`, Object.fromEntries(line.map((d, r) => [`room-${r}`, d])))
  })
  return sample
}
