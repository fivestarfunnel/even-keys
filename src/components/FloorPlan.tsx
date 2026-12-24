import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { layOut, type Box } from '../lib/plan'
import { dollars } from '../lib/money'
import type { Bids, Room } from '../lib/types'
import { Hatching, toneOf } from './person'

export interface Occupant {
  index: number
  name: string
  price: string
  note?: string
}

interface Props {
  rooms: Room[]
  /** Room id to the person living there. Leave out while nobody has a room. */
  occupants?: Record<string, Occupant>
  /** Colour the rooms in one after another. */
  reveal?: boolean
  /** One person's numbers so far: the more a room is worth to them, the deeper its colour. */
  worth?: { index: number; bids: Bids }
}

/** A drawing of the house. Hidden from screen readers: whatever it shows is also in text beside it. */
export function FloorPlan({ rooms, occupants, reveal = false, worth }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const id = useId()

  useLayoutEffect(() => {
    const el = frame.current!
    const measure = () => setWidth(Math.floor(el.clientWidth))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const plan = useMemo(() => (width > 0 ? layOut(rooms, width) : null), [rooms, width])

  const most = worth ? Math.max(1, ...Object.values(worth.bids)) : 1

  return (
    <div className="plan" ref={frame} aria-hidden="true">
      {plan && (
        <div className="plan-sheet" style={{ width: plan.width, height: plan.height }}>
          <svg width={plan.width} height={plan.height}>
            <Hatching id={id} />
            <Rect box={plan.house} className="floor" />
            <Rect box={plan.shared} className="commons" />
            <Rect box={plan.hall} className="hall" />
            {worth &&
              plan.rooms.map(({ room, box }) => (
                <Rect key={room.id} box={box} className="heat" style={{ ...toneOf(worth.index), opacity: 0.04 + 0.5 * (worth.bids[room.id]! / most) ** 2 }} />
              ))}
            {plan.rooms.map(({ room, box, door }, i) => {
              const who = occupants?.[room.id]
              if (!who) return null
              const reach = Math.hypot(box.w, box.h) * 1.15
              return (
                <g
                  key={`${room.id}-${who.index}`}
                  className={reveal ? 'fill reveal' : 'fill'}
                  style={{ ...toneOf(who.index), '--order': i, '--at': `${door.at[0] - box.x}px ${door.at[1] - box.y}px`, '--reach': `${reach}px` } as React.CSSProperties}
                >
                  <Rect box={box} className="tone" />
                  <Rect box={box} fill={`url(#${id}-${who.index})`} />
                </g>
              )
            })}
            {plan.rooms.map(({ room, box, closet, bath, balcony }) => (
              <g key={room.id}>
                {balcony && <Rect box={balcony} className="balcony" />}
                {closet && <Rect box={closet} className="fixture" />}
                {closet && <path className="rail" d={rail(closet)} />}
                {bath && <Rect box={bath} className="fixture" />}
                {bath && <circle className="basin" cx={bath.x + bath.w / 2} cy={bath.y + bath.h / 2} r={Math.min(bath.w, bath.h) * 0.27} />}
                <Rect box={box} className="wall" />
              </g>
            ))}
            <Rect box={plan.shared} className="wall" />
            <Rect box={plan.house} className="outer" />
            {plan.rooms.map(({ room, door, window }) => (
              <g key={room.id}>
                <path d={door.gap} className="gap" />
                <path d={door.leaf} className="leaf" />
                <path d={door.swing} className="swing" />
                <path d={window} className="glass-gap" />
                <path d={window} className="glass" />
              </g>
            ))}
            <path d={plan.frontDoor.gap} className="gap wide" />
            <path d={plan.frontDoor.leaf} className="leaf" />
            <path d={plan.frontDoor.swing} className="swing" />
          </svg>
          {plan.rooms.map(({ room, box }, i) => {
            const who = occupants?.[room.id]
            return (
              <div
                key={`${room.id}-${who?.index}`}
                className={`room-label${who ? ' lived-in' : ''}${reveal && who ? ' reveal' : ''}`}
                style={{ left: box.x, top: box.y, width: box.w, height: box.h, ...(who && toneOf(who.index)), '--order': i } as React.CSSProperties}
              >
                <span className="room-name">{room.name || 'Unnamed'}</span>
                {who ? (
                  <>
                    <span className="room-price">{who.price}</span>
                    <span className="room-person">{who.note ?? who.name}</span>
                  </>
                ) : worth ? (
                  <span className="room-price">{dollars(worth.bids[room.id]!)}</span>
                ) : (
                  <span className="room-size">{room.size} sq ft</span>
                )}
              </div>
            )
          })}
          <div className="room-label commons-label" style={{ left: plan.shared.x, top: plan.shared.y, width: plan.shared.w, height: plan.shared.h }}>
            <span>Kitchen and living, shared</span>
          </div>
        </div>
      )}
    </div>
  )
}

function Rect({ box, ...rest }: { box: Box } & React.SVGProps<SVGRectElement>) {
  return <rect x={box.x} y={box.y} width={box.w} height={box.h} {...rest} />
}

const rail = (b: Box) =>
  b.w > b.h
    ? `M${b.x + 4} ${b.y + b.h / 2}H${b.x + b.w - 4}`
    : `M${b.x + b.w / 2} ${b.y + 4}V${b.y + b.h - 4}`
