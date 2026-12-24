import { useMemo, useState } from 'react'
import { FloorPlan, type Occupant } from '../components/FloorPlan'
import { recents } from '../data/device'
import { startSample, SAMPLE_CODE } from '../data/local'
import { messageOf } from '../data/store'
import { Alert } from '../components/Alert'
import { fairSplit } from '../lib/fair'
import { cents, dollars } from '../lib/money'
import { sampleHouse, sampleWorth } from '../lib/sample'
import { go, linkTo } from '../router'

export function Home() {
  const [error, setError] = useState('')
  const saved = useMemo(() => recents(), [])

  const trySample = () => {
    try {
      startSample(sampleHouse, sampleWorth)
      go(linkTo('local', SAMPLE_CODE))
    } catch (e) {
      setError(messageOf(e))
    }
  }

  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <h1>Split the rent so nobody wants to swap</h1>
          <p className="lead">
            The rooms aren't equal, so an equal split isn't fair. Everyone privately says what each room is worth to them. Even Keys
            hands out the rooms and sets each rent so that nobody would trade places.
          </p>
          <div className="actions">
            <button className="button" onClick={trySample}>Try it as Sam</button>
            <a className="button second" href="#/new">Set up your house</a>
          </div>
          <p className="aside">Sam's three housemates have already sealed their numbers. It takes under a minute.</p>
          {error && <Alert>{error}</Alert>}
        </div>
        <Comparison />
      </section>

      {saved.length > 0 && (
        <section className="recent">
          <h2>Your houses</h2>
          <ul>
            {saved.map((r) => (
              <li key={r.code}>
                <a href={linkTo(r.mode, r.code)}>{r.name}</a>
                <span>{r.mode === 'local' ? 'On this phone or computer' : 'Shared by link'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="steps">
        <h2>From “I want that room” to keys in hand</h2>
        <ol>
          <li><h3>Draw the house</h3><p>Name the rooms and the people, and put in the rent. Send one link to everyone, or pass one phone around.</p></li>
          <li><h3>Seal your numbers</h3><p>Each person spreads the rent across the rooms by what they'd be worth to them. Nobody sees anyone else's.</p></li>
          <li><h3>Open it together</h3><p>When the last person seals, the rooms fill in. Everyone can check, in private, why their deal is their best one.</p></li>
        </ol>
      </section>

      <section className="promises">
        <h2>What you can hold it to</h2>
        <dl>
          <div><dt>Nobody would swap</dt><dd>Given what you sealed, no other room at its rent is a better deal for you than your own, to the cent.</dd></div>
          <div><dt>Nobody overpays</dt><dd>You never pay more for your room than you said it was worth to you.</dd></div>
          <div><dt>The least lucky person is looked after</dt><dd>Many splits keep the first two promises. Even Keys picks the one that leaves the worst-off person as far ahead as possible.</dd></div>
          <div><dt>Sealed stays sealed</dt><dd>With a shared link, your numbers go into a database no housemate can read, whoever set it up included. It works out the answer itself and gives back only the rooms and rents.</dd></div>
        </dl>
      </section>

      <section className="questions">
        <h2>Fair questions</h2>
        <details><summary>What if two of us want the same room?</summary><p>Then its rent goes up and the other rooms get cheaper, until one of you is just as happy elsewhere. That's the whole trick: wanting a room is fine, and the price of wanting it goes to the people who gave it up.</p></details>
        <details><summary>Could someone lie to pay less?</summary><p>They can try, but they can't see your numbers, so they're guessing. Aim too low and they lose the room they wanted. The promises above hold for what each person sealed, so honest numbers are what protect you.</p></details>
        <details><summary>What about a couple, or someone on a tight budget?</summary><p>A couple sharing a room counts as one person here and splits that room's rent between them. If money is tight, put less on the pricier rooms: you'll never be charged more for a room than the number you gave it.</p></details>
        <details><summary>Where does the method come from?</summary><p>Economists call it envy-free rent division. The rule for choosing the kindest of the fair answers comes from a 2016 paper by Gal, Mash, Procaccia and Zick, “Which Is the Fairest (Rent Division) of Them All?”</p></details>
      </section>
    </>
  )
}

/** The idea in one picture: the same house, split evenly and split fairly. */
function Comparison() {
  const [fair, setFair] = useState(false)
  const rooms = useMemo(() => sampleHouse.rooms.map((r, i) => ({ ...r, id: `room-${i}` })), [])
  const split = useMemo(() => fairSplit(sampleWorth, sampleHouse.rent), [])
  const even = (sampleHouse.rent * 100) / rooms.length

  const occupants: Record<string, Occupant> = {}
  split.rooms.forEach((r, i) => {
    const line = sampleWorth[i]!
    const dream = line.indexOf(Math.max(...line))
    const name = sampleHouse.people[i]!
    occupants[`room-${r}`] = {
      index: i,
      name,
      price: cents(fair ? split.cents[i]! : even),
      note: !fair && dream !== r ? `${name} wants ${rooms[dream]!.name}` : name,
    }
  })

  return (
    <figure className="comparison">
      <div className="switch" role="group" aria-label="How the rent is split">
        <button aria-pressed={!fair} onClick={() => setFair(false)}>Split evenly</button>
        <button aria-pressed={fair} onClick={() => setFair(true)}>Split fairly</button>
      </div>
      <FloorPlan rooms={rooms} occupants={occupants} />
      <figcaption aria-live="polite">
        {fair ? (
          <><strong>Nobody would swap.</strong> Front room costs more, Box room costs less, and it still adds up to {dollars(sampleHouse.rent)}.</>
        ) : (
          <><strong>{split.evenSplitSwaps} of 4 would swap.</strong> Everyone pays {cents(even)}, and Theo and Sam both wish they had Front room.</>
        )}
      </figcaption>
    </figure>
  )
}
