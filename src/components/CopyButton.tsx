import { useEffect, useState } from 'react'

/** Copies text. If the browser refuses, it shows the text so it can be copied by hand. */
export function CopyButton({ text, label, done, className = 'button' }: { text: string; label: string; done: string; className?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'blocked'>('idle')
  useEffect(() => {
    if (state !== 'done') return
    const t = setTimeout(() => setState('idle'), 2500)
    return () => clearTimeout(t)
  }, [state])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('done')
    } catch {
      setState('blocked')
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={copy}>
        <span aria-live="polite">{state === 'done' ? done : label}</span>
      </button>
      {state === 'blocked' && (
        <label className="copy-by-hand">
          Your browser blocked copying. Select this instead:
          <textarea readOnly rows={Math.min(8, text.split('\n').length)} value={text} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
