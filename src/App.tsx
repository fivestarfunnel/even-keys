import { Component, useEffect, useRef, type ReactNode } from 'react'
import { KeyMark } from './components/KeyMark'
import { Home } from './pages/Home'
import { HousePage } from './pages/HousePage'
import { NewHousePage } from './pages/NewHousePage'
import { parse, useHash } from './router'

export function App() {
  const hash = useHash()
  const route = parse(hash)
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)

  // A new page starts at the top, and screen readers start at its heading.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [hash])

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>
        Skip to the page
      </a>
      <header className="top">
        <a className="brand" href="#/">
          <KeyMark /> Even Keys
        </a>
        {route.page !== 'new' && <a className="quiet" href="#/new">Set up a house</a>}
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <Boundary key={hash}>
          {route.page === 'home' && <Home />}
          {route.page === 'new' && <NewHousePage />}
          {route.page === 'house' && <HousePage key={route.mode + route.code} mode={route.mode} code={route.code} />}
          {route.page === 'missing' && (
            <section className="narrow">
              <h1>There's no room behind this door</h1>
              <p className="lead">That address doesn't lead anywhere. If someone sent it to you, check that the whole link came through.</p>
              <p><a className="button" href="#/">Go to the front page</a></p>
            </section>
          )}
        </Boundary>
      </main>
      <footer className="foot">
        <p>Even Keys is free and open source. No accounts, no ads, no tracking.</p>
      </footer>
    </>
  )
}

class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  override render() {
    if (!this.state.broken) return this.props.children
    return (
      <section className="narrow">
        <h1>Something broke on our side</h1>
        <p className="lead">Sealed numbers are safe. Reloading usually fixes this.</p>
        <p><button className="button" onClick={() => location.reload()}>Reload the page</button></p>
      </section>
    )
  }
}
