import { useMemo, useRef, useState } from 'react'
import { Alert } from '../components/Alert'
import { FEATURES } from '../components/features'
import { FloorPlan } from '../components/FloorPlan'
import { toneOf } from '../components/person'
import { canShare, loadShared } from '../data'
import { local } from '../data/local'
import { messageOf } from '../data/store'
import { dollars } from '../lib/money'
import { LIMITS, type Feature } from '../lib/types'
import { go, linkTo } from '../router'

interface Draft {
  name: string
  rent: string
  rooms: { name: string; size: string; features: Feature[] }[]
  people: string[]
}

const blank: Draft = {
  name: '',
  rent: '',
  rooms: [
    { name: 'Big room', size: '180', features: [] },
    { name: 'Middle room', size: '140', features: [] },
    { name: 'Small room', size: '95', features: [] },
  ],
  people: ['', '', ''],
}

/** Field name to what is wrong with it. */
function check(d: Draft): Record<string, string> {
  const wrong: Record<string, string> = {}
  const rent = Number(d.rent.replace(/[$,\s]/g, ''))
  if (!d.name.trim()) wrong.name = 'Give the house a name, like its street.'
  if (!d.rent.trim()) wrong.rent = 'What is the rent for the whole place?'
  else if (!Number.isInteger(rent) || rent < LIMITS.minRent || rent > LIMITS.maxRent)
    wrong.rent = `Use whole dollars, from ${dollars(LIMITS.minRent)} to ${dollars(LIMITS.maxRent)}.`
  const seen = (list: string[], i: number) => list.findIndex((x) => x.trim().toLowerCase() === list[i]!.trim().toLowerCase()) < i
  d.people.forEach((p, i) => {
    if (!p.trim()) wrong[`person-${i}`] = 'Who is this?'
    else if (seen(d.people, i)) wrong[`person-${i}`] = 'Two people have this name. Add an initial.'
  })
  const names = d.rooms.map((r) => r.name)
  d.rooms.forEach((r, i) => {
    const size = Number(r.size)
    if (!r.name.trim()) wrong[`room-${i}`] = 'Name this room.'
    else if (seen(names, i)) wrong[`room-${i}`] = 'Two rooms have this name.'
    if (!Number.isInteger(size) || size < 20 || size > 2000) wrong[`size-${i}`] = '20 to 2,000'
  })
  return wrong
}

export function NewHousePage() {
  const [draft, setDraft] = useState(blank)
  const [together, setTogether] = useState(!canShare)
  const [wrong, setWrong] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const count = draft.people.length

  const edit = (patch: Partial<Draft>, field: string) => {
    setDraft((d) => ({ ...d, ...patch }))
    setWrong(({ [field]: _, ...rest }) => rest)
  }
  const editRoom = (i: number, patch: Partial<Draft['rooms'][number]>, field: string) =>
    edit({ rooms: draft.rooms.map((r, k) => (k === i ? { ...r, ...patch } : r)) }, field)

  const resize = (n: number) => {
    setWrong({})
    setDraft((d) => ({
      ...d,
      people: Array.from({ length: n }, (_, i) => d.people[i] ?? ''),
      rooms: Array.from({ length: n }, (_, i) => d.rooms[i] ?? { name: `Room ${i + 1}`, size: '120', features: [] }),
    }))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found = check(draft)
    setWrong(found)
    setError('')
    if (Object.keys(found).length) {
      // Focus the first problem in page order, once React has marked it.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    try {
      const store = together ? local : await loadShared()
      const house = await store.create({
        name: draft.name.trim(),
        rent: Number(draft.rent.replace(/[$,\s]/g, '')),
        rooms: draft.rooms.map((r) => ({ name: r.name.trim(), size: Number(r.size), features: r.features })),
        people: draft.people.map((p) => p.trim()),
      })
      go(linkTo(house.mode, house.code))
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }

  const sketch = useMemo(
    () => draft.rooms.map((r, i) => ({ id: `room-${i}`, name: r.name, features: r.features, size: Math.min(2000, Math.max(20, Number(r.size) || 100)) })),
    [draft.rooms],
  )
  const field = (name: string) => ({
    id: name,
    'aria-invalid': name in wrong,
    'aria-describedby': name in wrong ? `${name}-wrong` : undefined,
  })
  const Wrong = (name: string) => name in wrong && <span className="wrong" id={`${name}-wrong`}>{wrong[name]}</span>

  return (
    <div className="setup">
      <h1>Set up your house</h1>
      <form ref={form} onSubmit={submit} noValidate>
        <div className="pair">
          <p className="field">
            <label htmlFor="name">House name</label>
            <input {...field('name')} value={draft.name} maxLength={LIMITS.name} placeholder="14 Alder Street" onChange={(e) => edit({ name: e.target.value }, 'name')} />
            {Wrong('name')}
          </p>
          <p className="field">
            <label htmlFor="rent">Rent each month, in dollars</label>
            <input {...field('rent')} value={draft.rent} inputMode="numeric" placeholder="2950" onChange={(e) => edit({ rent: e.target.value }, 'rent')} />
            {Wrong('rent')}
          </p>
        </div>

        <fieldset>
          <legend>Who's moving in?</legend>
          <div className="stepper">
            <button type="button" aria-label="One person fewer" disabled={count <= LIMITS.minPeople} onClick={() => resize(count - 1)}>−</button>
            <output aria-live="polite">{count} people, {count} rooms</output>
            <button type="button" aria-label="One person more" disabled={count >= LIMITS.maxPeople} onClick={() => resize(count + 1)}>+</button>
          </div>
          <div className="people">
            {draft.people.map((p, i) => (
              <p className="field" key={i} style={toneOf(i)}>
                <label className="sr" htmlFor={`person-${i}`}>Person {i + 1}</label>
                <input {...field(`person-${i}`)} className="toned" value={p} maxLength={LIMITS.name} autoComplete="off" placeholder={`Person ${i + 1}`}
                  onChange={(e) => edit({ people: draft.people.map((x, k) => (k === i ? e.target.value : x)) }, `person-${i}`)} />
                {Wrong(`person-${i}`)}
              </p>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>The rooms</legend>
          <p className="aside">Sizes can be a guess. They only shape the drawing; your numbers set the rents.</p>
          <ul className="rooms">
            {draft.rooms.map((r, i) => (
              <li key={i}>
                <div className="pair uneven">
                  <p className="field">
                    <label htmlFor={`room-${i}`}>Room {i + 1}</label>
                    <input {...field(`room-${i}`)} value={r.name} maxLength={LIMITS.name} onChange={(e) => editRoom(i, { name: e.target.value }, `room-${i}`)} />
                    {Wrong(`room-${i}`)}
                  </p>
                  <p className="field">
                    <label htmlFor={`size-${i}`}>Sq ft</label>
                    <input {...field(`size-${i}`)} value={r.size} inputMode="numeric" onChange={(e) => editRoom(i, { size: e.target.value }, `size-${i}`)} />
                    {Wrong(`size-${i}`)}
                  </p>
                </div>
                <div className="chips" role="group" aria-label={`What ${r.name || `room ${i + 1}`} has`}>
                  {FEATURES.map(([f, label]) => (
                    <button type="button" key={f} aria-pressed={r.features.includes(f)}
                      onClick={() => editRoom(i, { features: r.features.includes(f) ? r.features.filter((x) => x !== f) : [...r.features, f] }, '')}>
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </fieldset>

        <fieldset>
          <legend>How will everyone answer?</legend>
          <label className="choice">
            <input type="radio" name="how" checked={!together} disabled={!canShare} onChange={() => setTogether(false)} />
            <span><strong>Each on their own phone</strong>{canShare ? 'You get one link to send to the group.' : "Not switched on in this copy of the app, which has no database behind it."}</span>
          </label>
          <label className="choice">
            <input type="radio" name="how" checked={together} onChange={() => setTogether(true)} />
            <span><strong>Pass this one around</strong>Good when you're all in the room. Nothing leaves this device.</span>
          </label>
        </fieldset>

        {error && (
          <Alert>
            {error}
            {!together && <button type="button" className="link" onClick={() => { setTogether(true); setError('') }}>Pass this phone around instead</button>}
          </Alert>
        )}
        {Object.keys(wrong).length > 0 && <p className="wrong" role="alert">A few things above still need a look.</p>}
        <button className="button" disabled={busy}>{busy ? 'Setting up…' : 'Create the house'}</button>
      </form>

      <aside className="setup-plan">
        <FloorPlan rooms={sketch} />
      </aside>
    </div>
  )
}
