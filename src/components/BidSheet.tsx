import { useId, useState } from 'react'
import { messageOf } from '../data/store'
import { evenBids, setBid } from '../lib/balance'
import { dollars } from '../lib/money'
import type { Bids, House, Seat } from '../lib/types'
import { Alert } from './Alert'
import { describe } from './features'
import { FloorPlan } from './FloorPlan'
import { toneOf } from './person'

/** One person divides the rent between the rooms. The total can't leave the rent, so there is no sum to get wrong. */
export function BidSheet({ house, seat, onSeal }: { house: House; seat: Seat; onSeal: (bids: Bids) => Promise<void> }) {
  const { rooms, rent } = house
  const [bids, setBids] = useState(() => evenBids(rooms.map((r) => r.id), rent))
  const [touched, setTouched] = useState<string[]>([])
  const [typing, setTyping] = useState<{ id: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = useId()
  const index = house.seats.indexOf(seat)

  const change = (roomId: string, value: number) => {
    setBids((b) => setBid(b, touched, roomId, value, rent))
    setTouched((t) => [...t.filter((x) => x !== roomId), roomId])
  }
  const finishTyping = () => {
    if (typing) change(typing.id, Number(typing.text.replace(/[^\d.]/g, '')))
    setTyping(null)
  }
  const seal = async () => {
    setBusy(true)
    setError('')
    try {
      await onSeal(bids)
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }

  const textOf = (roomId: string) => (typing?.id === roomId ? typing.text : String(bids[roomId]))
  const ranked = [...rooms].sort((a, b) => bids[b.id]! - bids[a.id]!)
  const [top, bottom] = [ranked[0]!, ranked.at(-1)!]
  const same = bids[top.id]! - bids[bottom.id]! <= 1

  return (
    <section className="bid" style={toneOf(index)}>
      <div>
        <h1>{seat.name}, what is each room worth to you?</h1>
        <p className="lead">
          Imagine you could end up in any of them. Put more on the rooms you'd love and less on the ones you'd only take cheaply. The
          total always stays at {dollars(rent)}.
        </p>
        <div className="sheet">
          <ul className="bid-rows">
            {rooms.map((room) => (
              <li key={room.id}>
                <div className="bid-room">
                  <strong id={`${id}${room.id}`}>{room.name}</strong>
                  <span>{describe(room)}</span>
                </div>
                <span className="money-field">
                  <span aria-hidden="true">$</span>
                  <input
                    inputMode="numeric"
                    aria-label={`${room.name}, dollars a month`}
                    value={textOf(room.id)}
                    style={{ width: `${Math.max(2, textOf(room.id).length) + 0.3}ch` }}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setTyping({ id: room.id, text: e.target.value })}
                    onBlur={finishTyping}
                    onKeyDown={(e) => e.key === 'Enter' && finishTyping()}
                  />
                </span>
                <input
                  type="range"
                  min={0}
                  max={rent}
                  step={5}
                  value={bids[room.id]}
                  aria-labelledby={`${id}${room.id}`}
                  aria-valuetext={dollars(bids[room.id]!)}
                  style={{ '--fill': `${(bids[room.id]! / rent) * 100}%` } as React.CSSProperties}
                  onChange={(e) => change(room.id, Number(e.target.value))}
                />
              </li>
            ))}
          </ul>
          <p className="reading" aria-live="polite">
            {same
              ? "Right now you're saying every room is as good as any other to you."
              : `You're saying ${top.name} at ${dollars(bids[top.id]!)} and ${bottom.name} at ${dollars(bids[bottom.id]!)} would be equally good deals.`}
          </p>
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="actions">
          <button className="button" onClick={seal} disabled={busy}>{busy ? 'Sealing…' : 'Seal my numbers'}</button>
          <p className="aside">
            {house.mode === 'shared' ? 'Nobody else will ever see these, not even whoever set this up.' : 'Nobody else is shown these.'}{' '}
            Once sealed, they can't be changed.
          </p>
        </div>
      </div>
      <aside className="bid-plan">
        <FloorPlan rooms={rooms} worth={{ index, bids }} />
      </aside>
    </section>
  )
}
