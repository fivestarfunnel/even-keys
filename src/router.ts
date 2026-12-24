import { useSyncExternalStore } from 'react'

/**
 * Addresses live after the "#". An invite code is a kind of key, and a browser
 * never sends that part of an address to a server, so it stays out of logs.
 */
export type Route =
  | { page: 'home' }
  | { page: 'new' }
  | { page: 'house'; mode: 'local' | 'shared'; code: string }
  | { page: 'missing' }

export function parse(hash: string): Route {
  const [kind = '', code = '', extra] = hash.replace(/^#?\/?/, '').split('/')
  if (extra === undefined) {
    if (kind === '') return { page: 'home' }
    if (kind === 'new' && !code) return { page: 'new' }
    if ((kind === 'h' || kind === 'phone') && /^[a-z0-9]{4,12}$/.test(code))
      return { page: 'house', mode: kind === 'h' ? 'shared' : 'local', code }
  }
  return { page: 'missing' }
}

export const linkTo = (mode: 'local' | 'shared', code: string) => `#/${mode === 'shared' ? 'h' : 'phone'}/${code}`
export const go = (hash: string) => void (location.hash = hash)

const listen = (onChange: () => void) => {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}
export const useHash = () => useSyncExternalStore(listen, () => location.hash)
