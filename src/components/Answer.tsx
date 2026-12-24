import { cents, dollars } from '../lib/money'
import type { Bids, House } from '../lib/types'
import { CopyButton } from './CopyButton'
import { FloorPlan, type Occupant } from './FloorPlan'
import { Tag, toneOf } from './person'

/** Who lives where, for how much, and why nobody would swap. */
export function Answer({ house, reveal, children }: { house: House; reveal: boolean; children?: React.ReactNode }) {
  const { seats, rooms, assignments, evenSplitSwaps } = { ...house, ...house.result! }
  const lines = assignments.map((a) => ({
    seat: seats.find((s) => s.id === a.seatId)!,
    index: seats.findIndex((s) => s.id === a.seatId),
    room: rooms.find((r) => r.id === a.roomId)!,
    cents: a.cents,
  }))
  const occupants: Record<string, Occupant> = Object.fromEntries(
    lines.map((l) => [l.room.id, { index: l.index, name: l.seat.name, price: cents(l.cents) }]),
  )
  const below = lines.filter((l) => l.cents < 0)
  const summary = [
    `${house.name}, ${dollars(house.rent)} a month`,
    ...lines.map((l) => `${l.seat.name}: ${l.room.name}, ${cents(l.cents)}`),
    'Worked out with Even Keys from sealed numbers. Nobody would rather swap.',
  ].join('\n')

  return (
    <article className="answer">
      <h1>Nobody would swap</h1>
      <p className="lead">
        At these rents, everyone's own room is the best deal in the house for them, going by the numbers they sealed.{' '}
        {evenSplitSwaps > 0
          ? `If you'd each paid the same, ${evenSplitSwaps === 1 ? 'one of you' : `${evenSplitSwaps} of you`} would have wanted someone else's room.`
          : 'An equal split would have kept the peace here too. This one also does the most for whoever comes out least ahead.'}
      </p>
      <div className="answer-body">
        <FloorPlan rooms={rooms} occupants={occupants} reveal={reveal} />
        <div className="ledger">
          <table>
            <caption>{house.name}</caption>
            <thead className="sr"><tr><th>Person</th><th>Room</th><th>Rent each month</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.seat.id} style={toneOf(l.index)}>
                  <th scope="row"><Tag name={l.seat.name} index={l.index} /></th>
                  <td>{l.room.name}</td>
                  <td className="num">{cents(l.cents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" colSpan={2}>Rent in full</th><td className="num">{dollars(house.rent)}</td></tr></tfoot>
          </table>
          {below.map((l) => (
            <p key={l.seat.id} className="aside">
              {l.room.name} is so unpopular that its fair rent is below zero: the others chip in {cents(-l.cents)} a month so {l.seat.name} will take it.
            </p>
          ))}
          <div className="actions no-print">
            <CopyButton text={summary} label="Copy for the group chat" done="Copied" />
            <button className="button second" onClick={() => print()}>Print it</button>
          </div>
        </div>
      </div>
      {children}
    </article>
  )
}

/** The private proof: one person's own numbers against everyone's rent. */
export function Proof({ house, seatId, bids }: { house: House; seatId: string; bids: Bids }) {
  const index = house.seats.findIndex((s) => s.id === seatId)
  const rows = house.result!.assignments
    .map((a) => {
      const worth = bids[a.roomId]! * 100
      return { room: house.rooms.find((r) => r.id === a.roomId)!, worth, rent: a.cents, left: worth - a.cents, mine: a.seatId === seatId }
    })
    .sort((a, b) => Number(b.mine) - Number(a.mine) || b.left - a.left)
  const mine = rows[0]!
  const tie = rows.some((r) => !r.mine && r.left >= mine.left - 1)

  return (
    <div className="proof" style={toneOf(index)}>
      <h2>Why this is fair to {house.seats[index]!.name}</h2>
      <p>
        {mine.left > 1
          ? `You said ${mine.room.name} was worth ${cents(mine.worth)}. ${mine.rent < 0 ? `The others pay you ${cents(-mine.rent)}` : `You pay ${cents(mine.rent)}`}, so you come out ${cents(mine.left)} ahead. `
          : `You pay just what you said ${mine.room.name} was worth. `}
        {tie ? 'No other room does better for you; the closest is a tie.' : 'Every other room would be a worse deal.'}
      </p>
      <div className="scroll">
        <table>
          <thead><tr><th>Room</th><th className="num">Worth to you</th><th className="num">Its rent</th><th className="num">You'd be ahead by</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.room.id} className={r.mine ? 'mine' : ''}>
                <th scope="row">{r.room.name}{r.mine && <span className="yours"> yours</span>}</th>
                <td className="num">{cents(r.worth)}</td>
                <td className="num">{cents(r.rent)}</td>
                <td className="num">{cents(r.left)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
