import type { Bids, House, NewHouse } from '../lib/types'

export interface Store {
  create(house: NewHouse): Promise<House>
  get(code: string): Promise<House>
  seal(code: string, seatId: string, bids: Bids): Promise<House>
  remove(code: string): Promise<void>
}

const MESSAGES = {
  HOUSE_NOT_FOUND: "We can't find that house. The link may be cut short, or the house may have been deleted. Houses are cleared after 60 days.",
  SEAT_TAKEN: 'Someone just took that name. If it should be yours, ask whoever set the house up to free it.',
  ALREADY_SEATED: "You've already picked a name in this house.",
  NOT_SEATED: 'Your place in this house was freed. Pick your name again to continue.',
  ALREADY_SEALED: 'Your numbers are already sealed.',
  ALREADY_SETTLED: 'This house is already settled, so nothing can change.',
  NOT_OWNER: 'Only the person who set the house up can do that, from the same browser.',
  BIDS_DONT_ADD_UP: "Your numbers don't add up to the rent. Reload the page and try again.",
  BAD_REQUEST: "Something in there isn't right. Check the names, sizes and rent.",
  BUSY: 'A lot of houses are being set up right now. Try again in a few minutes.',
  STORAGE_FULL: "This browser won't let us save anything. Private browsing or full storage can cause that.",
  UNREACHABLE: "We can't reach the house right now. Check your connection and try again.",
} as const

export type Problem = keyof typeof MESSAGES

export class StoreError extends Error {
  readonly problem: Problem
  constructor(problem: Problem) {
    super(MESSAGES[problem])
    this.problem = problem
  }
}

export function toStoreError(text: string): StoreError {
  const known = (Object.keys(MESSAGES) as Problem[]).find((k) => text.includes(k))
  return new StoreError(known ?? 'UNREACHABLE')
}

export const messageOf = (e: unknown) => (e instanceof StoreError ? e : new StoreError('UNREACHABLE')).message
