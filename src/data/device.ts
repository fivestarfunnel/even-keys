/** What this browser remembers: its secret for each shared house, and which houses it has opened. */
import { StoreError } from './store'

export interface Recent {
  code: string
  mode: 'local' | 'shared'
  name: string
}

const PREFIX = 'even-keys.'

export function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    throw new StoreError('STORAGE_FULL')
  }
}

export function forget(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Nothing was stored, so there is nothing to remove.
  }
}

/** 256 random bits. The database only ever keeps a hash of this. */
export function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export const secretFor = (code: string) => read<string>(`secret.${code}`)
export const keepSecret = (code: string, secret: string) => write(`secret.${code}`, secret)

export const recents = () => read<Recent[]>('recent') ?? []

export function remember(entry: Recent): void {
  try {
    write('recent', [entry, ...recents().filter((r) => r.code !== entry.code)].slice(0, 6))
  } catch {
    // The list is a convenience; the house still works without it.
  }
}

export function forgetHouse(code: string): void {
  forget(`secret.${code}`)
  try {
    write('recent', recents().filter((r) => r.code !== code))
  } catch {
    // As above.
  }
}
