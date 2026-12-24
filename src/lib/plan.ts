import type { Room } from './types'

/**
 * Lays rooms out as a believable floor plan: two rows either side of a hall,
 * each room drawn in proportion to its size, plus the space everyone shares.
 * Works along the hall (m) and across it (c), then turns the result to suit the
 * screen: the hall runs left to right on a wide one and top to bottom on a phone.
 */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface PlacedRoom {
  room: Room
  box: Box
  door: { gap: string; leaf: string; swing: string; at: [number, number] }
  window: string
  closet: Box | null
  bath: Box | null
  balcony: Box | null
}
export interface Plan {
  width: number
  height: number
  house: Box
  hall: Box
  shared: Box
  frontDoor: { gap: string; leaf: string; swing: string }
  rooms: PlacedRoom[]
}

const EDGE = 26 // Space outside the walls, wide enough for a balcony.
const HALL = 40
const DOOR = 28

export function layOut(rooms: Room[], width: number): Plan {
  const tall = width < 540
  const shared = { size: Math.max(120, rooms.reduce((s, r) => s + r.size, 0) / rooms.length) }
  const [first, second] = halves(rooms, shared.size)

  const across = tall ? width - EDGE * 2 : Math.max(330, Math.min(440, width * 0.56))
  const most = Math.max(first.length, second.length + 1)
  const along = tall ? Math.max(300, most * 138) : width - EDGE * 2
  const sizes = [first.reduce((s, r) => s + r.size, 0), second.reduce((s, r) => s + r.size, shared.size)] as const
  const share = tall ? 0.5 : Math.min(0.58, Math.max(0.42, sizes[0] / (sizes[0] + sizes[1])))
  const depth = [(across - HALL) * share, (across - HALL) * (1 - share)] as const

  const box = (m: number, c: number, dm: number, dc: number): Box =>
    tall ? { x: EDGE + c, y: EDGE + m, w: dc, h: dm } : { x: EDGE + m, y: EDGE + c, w: dm, h: dc }
  const at = (m: number, c: number): [number, number] => (tall ? [EDGE + c, EDGE + m] : [EDGE + m, EDGE + c])
  const line = (...points: [number, number][]) => 'M' + points.map(([m, c]) => at(m, c).join(' ')).join('L')

  const placed = new Map<string, PlacedRoom>()
  let sharedBox = box(0, 0, 0, 0)

  ;[first, second].forEach((row, side) => {
    const near = side === 0 ? depth[0] : depth[0] + HALL // The wall on the hall.
    const out = side === 0 ? 0 : across // The outside wall.
    const into = side === 0 ? -1 : 1 // From the hall into the room.
    const lengths = fit([...row.map((r) => r.size), ...(side === 1 ? [shared.size] : [])], along)
    let m = 0
    lengths.forEach((length, i) => {
      const c = side === 0 ? 0 : near
      const whole = box(m, c, length, depth[side]!)
      const room = row[i]
      if (!room) {
        sharedBox = whole
        return
      }
      const d = m + 16
      const small = Math.min(38, length * (tall ? 0.2 : 0.27), depth[side]! * 0.32)
      const glass = Math.min(length - 34, length * (room.features.includes('light') ? 0.74 : 0.36))
      const g = m + (length - glass) / 2
      const corner = (dm: number, dc: number, outside: boolean) =>
        box(m + length - dm, outside === (side === 0) ? c : c + depth[side]! - dc, dm, dc)
      placed.set(room.id, {
        room,
        box: whole,
        door: {
          gap: line([d, near], [d + DOOR, near]),
          leaf: line([d, near], [d, near + into * DOOR]),
          swing: `M${at(d, near + into * DOOR).join(' ')}A${DOOR} ${DOOR} 0 0 ${(side === 0) !== tall ? 1 : 0} ${at(d + DOOR, near).join(' ')}`,
          at: at(d + DOOR / 2, near),
        },
        window: line([g, out], [g + glass, out]),
        closet: room.features.includes('closet') ? corner(small * 1.5, small * 0.6, false) : null,
        bath: room.features.includes('bath') ? corner(small * 1.15, small * 1.15, true) : null,
        balcony: room.features.includes('balcony')
          ? box(m + length * 0.18, side === 0 ? -19 : across + 3, length * 0.64, 16)
          : null,
      })
      m += length
    })
  })

  const mid = depth[0] + HALL / 2
  return {
    width: tall ? width : along + EDGE * 2,
    height: (tall ? along : across) + EDGE * 2,
    house: box(0, 0, along, across),
    hall: box(0, depth[0], along, HALL),
    shared: sharedBox,
    frontDoor: {
      gap: line([0, mid - DOOR / 2], [0, mid + DOOR / 2]),
      leaf: line([0, mid - DOOR / 2], [DOOR, mid - DOOR / 2]),
      swing: `M${at(DOOR, mid - DOOR / 2).join(' ')}A${DOOR} ${DOOR} 0 0 ${tall ? 0 : 1} ${at(0, mid + DOOR / 2).join(' ')}`,
    },
    rooms: rooms.map((r) => placed.get(r.id)!),
  }
}

/** Splits rooms into two rows of close to equal area. The shared space joins the second. */
function halves(rooms: Room[], shared: number): [Room[], Room[]] {
  let best: [Room[], Room[]] = [rooms, []]
  let gap = Infinity
  for (let mask = 1; mask < 1 << rooms.length; mask++) {
    const a = rooms.filter((_, i) => mask & (1 << i))
    const b = rooms.filter((_, i) => !(mask & (1 << i)))
    const sum = (rs: Room[]) => rs.reduce((s, r) => s + r.size, 0)
    // Rows with a similar number of rooms are easier to label than rows of exactly equal area.
    const cost = Math.abs(sum(a) - sum(b) - shared) + Math.abs(a.length - b.length - 1) * shared * 0.6
    if (cost < gap) {
      gap = cost
      best = [a, b]
    }
  }
  return best
}

/** Shares a length out by size, but never makes a room too short to label. */
function fit(sizes: number[], length: number): number[] {
  const least = (length / sizes.length) * 0.8
  const total = sizes.reduce((a, b) => a + b, 0)
  const raw = sizes.map((s) => Math.max(least, (s / total) * length))
  const over = raw.reduce((a, b) => a + b, 0) - length
  const room = raw.reduce((s, l) => s + l - least, 0)
  return raw.map((l) => (room > 0 ? l - (over * (l - least)) / room : length / sizes.length))
}
