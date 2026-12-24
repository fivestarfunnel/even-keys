/** Houses where everyone uses their own phone. Talks to the six functions in migrations/. */
import { createClient } from '@aws-amplifygen3/backend-client-js'
import type { House } from '../lib/types'
import { forgetHouse, keepSecret, newSecret, remember, secretFor } from './device'
import { StoreError, toStoreError, type Store } from './store'

let client: ReturnType<typeof createClient> | undefined
const backend = () =>
  (client ??= createClient(import.meta.env.AMPLIFY_BACKEND_URL, import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY, {
    db: { timeout: 20_000 }, // A sleeping database takes a few seconds to wake.
    // Nobody signs in, so there is no session to look for or to share between tabs.
    auth: { authMode: 'token', crossTabSync: false },
  }))

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let answer: { data: unknown; error: { message?: string } | null }
  try {
    answer = await backend().rpc(fn, args)
  } catch {
    throw new StoreError('UNREACHABLE')
  }
  if (answer.error) throw toStoreError(answer.error.message ?? '')
  return answer.data as T
}

async function house(fn: string, args: Record<string, unknown>): Promise<House> {
  const h = { ...(await call<Omit<House, 'mode'>>(fn, args)), mode: 'shared' as const }
  remember({ code: h.code, mode: 'shared', name: h.name })
  return h
}

export interface SharedStore extends Store {
  claim(code: string, seatId: string): Promise<House>
  release(code: string, seatId: string): Promise<House>
}

export const shared: SharedStore = {
  async create({ name, rent, rooms, people }) {
    const secret = newSecret()
    const h = await house('create_house', { p_name: name, p_rent: rent, p_rooms: rooms, p_people: people, p_secret: secret })
    keepSecret(h.code, secret)
    return h
  },
  get: (code) => house('get_house', { p_code: code, p_secret: secretFor(code) }),
  async claim(code, seatId) {
    const secret = secretFor(code) ?? newSecret()
    keepSecret(code, secret) // First, so a browser that can't store it never takes a seat it would lose.
    return house('claim_seat', { p_code: code, p_seat: seatId, p_secret: secret })
  },
  seal: (code, _seatId, bids) => house('seal_bids', { p_code: code, p_secret: secretFor(code), p_bids: bids }),
  release: (code, seatId) => house('release_seat', { p_code: code, p_seat: seatId, p_secret: secretFor(code) }),
  async remove(code) {
    await call('delete_house', { p_code: code, p_secret: secretFor(code) })
    forgetHouse(code)
  },
}
