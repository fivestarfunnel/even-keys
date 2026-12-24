import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Amplify sets these two for every build of an app with a backend. Both are
// safe in a browser: the key only opens the six functions in migrations/.
const url = process.env.AMPLIFY_BACKEND_URL ?? ''
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''

/** A static site on Amplify can't set response headers, so the policy goes in the page. */
function contentSecurityPolicy(): Plugin {
  const connect = ["'self'", url && new URL(url).origin].filter(Boolean).join(' ')
  const policy = `default-src 'self'; connect-src ${connect}; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'`
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
    ],
  }
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(url),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(key),
  },
})
