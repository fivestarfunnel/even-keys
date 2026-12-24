import { useState } from 'react'
import { Answer, Proof } from '../components/Answer'
import { BidSheet } from '../components/BidSheet'
import { FloorPlan } from '../components/FloorPlan'
import { Tag, toneOf } from '../components/person'
import { local, localBids, SAMPLE_CODE, startSample } from '../data/local'
import { sampleHouse, sampleWorth } from '../lib/sample'
import type { House } from '../lib/types'
import { go } from '../router'

/** One phone, passed from person to person. */
export function LocalHouse({ house, onChange }: { house: House; onChange: (h: House) => void }) {
  const sample = house.code === SAMPLE_CODE
  const [holding, setHolding] = useState(sample)
  // A house that was already settled when the page opened doesn't need the ceremony again.
  const [opened, setOpened] = useState(house.result !== null)
  const [live, setLive] = useState(false)
  const [looking, setLooking] = useState<string | null>(null)
  const next = house.seats.find((s) => !s.sealed)

  const open = () => {
    setLive(true)
    setOpened(true)
    scrollTo(0, 0)
  }

  if (next && holding)
    return (
      <>
        {sample && <p className="notice">You're Sam. Maya, Theo and Priya have already sealed their numbers.</p>}
        <BidSheet
          key={next.id}
          house={house}
          seat={next}
          onSeal={async (bids) => {
            onChange(await local.seal(house.code, next.id, bids))
            setHolding(false)
            scrollTo(0, 0)
            if (sample) open()
          }}
        />
      </>
    )

  if (!opened)
    return (
      <section className="handover">
        <div>
          <h1>{next ? `Hand it to ${next.name}` : 'Everyone is sealed. Gather round.'}</h1>
          <p className="lead">
            {next
              ? `${next.name} fills this in alone. What the last person entered is already hidden.`
              : 'Open it together and see which key is whose.'}
          </p>
          <ul className="roll">
            {house.seats.map((s, i) => (
              <li key={s.id}><Tag name={s.name} index={i} /><span>{s.sealed ? 'Sealed' : s === next ? 'Up next' : 'Waiting'}</span></li>
            ))}
          </ul>
          <div className="actions">
            {next ? (
              <button className="button" onClick={() => { setHolding(true); scrollTo(0, 0) }}>I'm {next.name}</button>
            ) : (
              <button className="button" onClick={open}>Open the envelopes</button>
            )}
          </div>
        </div>
        <FloorPlan rooms={house.rooms} />
      </section>
    )

  const bids = looking && localBids(house.code, looking)
  return (
    <Answer house={house} reveal={live}>
      <section className="private no-print">
        <h2>{sample ? 'Check it from any side' : 'Check your own deal'}</h2>
        <p>
          {sample
            ? "In a real house you'd only ever see your own numbers. This one is made up, so look at anyone's."
            : 'This shows the numbers that person sealed, so take the phone to one side first.'}
        </p>
        <div className="chips people-chips" role="group" aria-label="Whose numbers to show">
          {house.seats.map((s, i) => (
            <button key={s.id} style={toneOf(i)} aria-pressed={looking === s.id} onClick={() => setLooking(looking === s.id ? null : s.id)}>
              {sample ? s.name : `I'm ${s.name}`}
            </button>
          ))}
        </div>
        {bids && <Proof house={house} seatId={looking} bids={bids} />}
        <div className="actions end">
          {sample ? (
            <>
              <button className="button second" onClick={() => { onChange(startSample(sampleHouse, sampleWorth)); setOpened(false); setHolding(true); setLooking(null); scrollTo(0, 0) }}>
                Be Sam again
              </button>
              <a className="button" href="#/new">Set up your house</a>
            </>
          ) : (
            <DeleteButton onDelete={async () => { await local.remove(house.code); go('#/') }} />
          )}
        </div>
      </section>
    </Answer>
  )
}

/** Deleting can't be undone, so it asks once, in place. */
export function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  const [sure, setSure] = useState<boolean>()
  // Swapping the buttons would drop keyboard focus, so each one takes it over. Not on first load.
  if (!sure) return <button className="link" autoFocus={sure === false} onClick={() => setSure(true)}>Delete this house</button>
  return (
    <span className="sure" role="group" aria-label="Delete this house for good?">
      Delete it for everyone, for good?
      <button className="link bad" onClick={onDelete}>Delete</button>
      <button className="link" autoFocus onClick={() => setSure(false)}>Keep it</button>
    </span>
  )
}
