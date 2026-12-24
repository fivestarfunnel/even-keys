export type Feature = 'bath' | 'closet' | 'balcony' | 'light'

export interface Room {
  id: string
  name: string
  /** Floor area in square feet. Only used to draw the plan, never to set a price. */
  size: number
  features: Feature[]
}

export interface Seat {
  id: string
  name: string
  claimed: boolean
  sealed: boolean
}

export interface Assignment {
  seatId: string
  roomId: string
  /** Monthly rent in cents. */
  cents: number
}

export interface Result {
  assignments: Assignment[]
  /** How many people would rather have another room if everyone paid the same. */
  evenSplitSwaps: number
}

/** Room id to whole dollars. */
export type Bids = Record<string, number>

export interface House {
  code: string
  mode: 'local' | 'shared'
  name: string
  /** Monthly rent in whole dollars. */
  rent: number
  rooms: Room[]
  seats: Seat[]
  me: string | null
  isOwner: boolean
  myBids: Bids | null
  result: Result | null
}

export interface NewHouse {
  name: string
  rent: number
  rooms: Omit<Room, 'id'>[]
  people: string[]
}

export const LIMITS = { minPeople: 2, maxPeople: 6, minRent: 100, maxRent: 50_000, name: 40 } as const
