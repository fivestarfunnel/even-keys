import { useEffect, useRef, useState } from 'react'
import { Alert } from '../components/Alert'
import { Answer, Proof } from '../components/Answer'
import { BidSheet } from '../components/BidSheet'
import { CopyButton } from '../components/CopyButton'
import { FloorPlan } from '../components/FloorPlan'
import { Tag, toneOf } from '../components/person'
import { loadShared } from '../data'
import type { SharedStore } from '../data/shared'
import { messageOf } from '../data/store'
import { dollars } from '../lib/money'
import type { House } from '../lib/types'
import { go, linkTo } from '../router'
import { DeleteButton } from './LocalHouse'

const POLL = 5_000
/** After this long the page stops asking. A database nobody is using can go to sleep, which is what keeps this free. */
const PATIENCE = 10 * 60_000

/** One link, and everyone on their own phone. */
export function SharedHouse({ house, onChange }: { house: House; onChange: (h: House) => void }) {
  const [error, setError] = useState('')
  const [idle, setIdle] = useState(false)
  const settledOnArrival = useRef(house.result !== null)
  const { code, seats, me } = house
  const mySeat = seats.find((s) => s.id === me)
  const waiting = !house.result && (!mySeat || mySeat.sealed)
  const invite = `${location.origin}${location.pathname}${linkTo('shared', code)}`

  const run = async (action: (store: SharedStore) => Promise<House | void>) => {
    setError('')
    try {
      const next = await action(await loadShared())
      if (next) onChange(next)
    } catch (e) {
      setError(messageOf(e))
    }
  }

  useEffect(() => {
    if (!waiting || idle) return
    const until = Date.now() + PATIENCE
    const check = async () => {
      if (document.hidden) return
      if (Date.now() > until) return setIdle(true)
      try {
        onChange(await (await loadShared()).get(code))
        setError('')
      } catch (e) {
        setError(messageOf(e))
      }
    }
    const timer = setInterval(check, POLL)
    // A phone that was locked catches up the moment it wakes.
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [waiting, idle, code, onChange])

  if (house.result)
    return (
      <Answer house={house} reveal={!settledOnArrival.current}>
        <section className="private no-print">
          {me && house.myBids ? (
            <Proof house={house} seatId={me} bids={house.myBids} />
          ) : (
            <p className="aside">To see why it's fair to you, open this link in the browser you sealed your numbers in.</p>
          )}
          {error && <Alert>{error}</Alert>}
          {house.isOwner && (
            <div className="actions end">
              <DeleteButton onDelete={() => run(async (s) => { await s.remove(code); go('#/') })} />
            </div>
          )}
        </section>
      </Answer>
    )

  if (mySeat && !mySeat.sealed)
    return (
      <BidSheet
        house={house}
        seat={mySeat}
        onSeal={async (bids) => {
          onChange(await (await loadShared()).seal(code, mySeat.id, bids))
          scrollTo(0, 0)
        }}
      />
    )

  const left = seats.filter((s) => !s.sealed)
  return (
    <section className="handover">
      <div>
        {mySeat ? (
          <>
            <h1>Sealed. Now we wait for {left.length === 1 ? left[0]!.name : `${left.length} more`}.</h1>
            <p className="lead">This page opens by itself when the last person seals. You can close it and come back to the same link in this browser.</p>
          </>
        ) : (
          <>
            <h1>{house.name}</h1>
            <p className="lead">{dollars(house.rent)} a month between {seats.length} of you. Pick your name to say, in private, what each room is worth to you.</p>
          </>
        )}
        <ul className="roll">
          {seats.map((s, i) => (
            <li key={s.id} style={toneOf(i)}>
              <Tag name={s.name} index={i} />
              {!mySeat && !s.claimed ? (
                <button className="button second small" onClick={() => run((store) => store.claim(code, s.id))}>That's me</button>
              ) : (
                <span>
                  {s.sealed ? 'Sealed' : s.claimed ? 'Choosing' : 'Not here yet'}
                  {house.isOwner && s.claimed && s.id !== me && (
                    <button className="link" onClick={() => run((store) => store.release(code, s.id))} aria-label={`Free ${s.name}'s place and erase their numbers`}>Free this place</button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
        {error && <Alert>{error}</Alert>}
        <div className="actions">
          <CopyButton className={mySeat || house.isOwner ? 'button' : 'button second'} text={invite} label="Copy the invite link" done="Link copied" />
          {idle && <button className="button second" onClick={() => { setIdle(false); void run((s) => s.get(code)) }}>Check again</button>}
        </div>
        {house.isOwner && seats.some((s) => s.claimed && s.id !== me) && <p className="aside spaced">Free a place if someone lost their phone or picked the wrong name. It erases their numbers without showing them to you.</p>}
        {house.isOwner && <p className="spaced"><DeleteButton onDelete={() => run(async (s) => { await s.remove(code); go('#/') })} /></p>}
      </div>
      <FloorPlan rooms={house.rooms} />
    </section>
  )
}
