import type { SharedStore } from './shared'

/** False when the app was built without an Amplify backend. Passing one phone around still works. */
export const canShare = Boolean(import.meta.env.AMPLIFY_BACKEND_URL)

/** Loaded on demand, so the front page doesn't carry the client library. */
export const loadShared = async (): Promise<SharedStore> => (await import('./shared')).shared
