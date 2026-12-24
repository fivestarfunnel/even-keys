import type { Feature, Room } from '../lib/types'

export const FEATURES: [Feature, string][] = [
  ['bath', 'Own bathroom'],
  ['closet', 'Big closet'],
  ['balcony', 'Balcony'],
  ['light', 'Big windows'],
]

export const describe = (room: Pick<Room, 'size' | 'features'>) =>
  [`${room.size} sq ft`, ...FEATURES.filter(([f]) => room.features.includes(f)).map(([, label]) => label.toLowerCase())].join(', ')
