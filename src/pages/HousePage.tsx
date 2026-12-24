import { useCallback, useEffect, useState } from 'react'
import { Alert } from '../components/Alert'
import { canShare, loadShared } from '../data'
import { remember } from '../data/device'
import { local, SAMPLE_CODE } from '../data/local'
import { messageOf } from '../data/store'
import type { House } from '../lib/types'
import { LocalHouse } from './LocalHouse'
import { SharedHouse } from './SharedHouse'

/** Loads a house, then hands over to the page for how it is being settled. */
export function HousePage({ mode, code }: { mode: 'local' | 'shared'; code: string }) {
  const [house, setHouse] = useState<House | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      if (mode === 'shared' && !canShare) {
        setError("This copy of Even Keys has no database behind it, so shared links don't work here.")
        return
      }
      const found = await (mode === 'local' ? local : await loadShared()).get(code)
      if (mode === 'local' && code !== SAMPLE_CODE) remember({ code, mode, name: found.name })
      setHouse(found)
    } catch (e) {
      setError(messageOf(e))
    }
  }, [mode, code])

  useEffect(() => void load(), [load])

  useEffect(() => {
    if (house) document.title = `${house.name} · Even Keys`
    return () => void (document.title = 'Even Keys: split the rent so nobody wants to swap')
  }, [house?.name])

  if (error)
    return (
      <section className="narrow">
        <h1>We couldn't open that house</h1>
        <Alert>{error}</Alert>
        <div className="actions">
          <button className="button" onClick={load}>Try again</button>
          <a className="button second" href="#/new">Set up a house</a>
        </div>
      </section>
    )
  if (!house) return <p className="loading" role="status">Opening the house…</p>
  return mode === 'local' ? <LocalHouse house={house} onChange={setHouse} /> : <SharedHouse house={house} onChange={setHouse} />
}
