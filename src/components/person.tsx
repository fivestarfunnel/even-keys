/** In this app a colour always means a person, and every colour has its own hatching too. */
export const toneOf = (index: number) => ({ '--tone': `var(--p${index})`, '--on-tone': `var(--on-p${index})` }) as React.CSSProperties

export function Tag({ name, index }: { name: string; index: number }) {
  return (
    <span className="tag" style={toneOf(index)}>
      <span className="tag-swatch" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
      {name}
    </span>
  )
}

const HATCH = [
  'M0 10L10 0',
  'M0 5H10',
  'M0 0L10 10',
  'M5 0V10',
  'M0 10L10 0M0 0L10 10',
  'M5 4V6M4 5H6',
]

export function Hatching({ id }: { id: string }) {
  return (
    <defs>
      {HATCH.map((d, i) => (
        <pattern key={i} id={`${id}-${i}`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d={d} stroke={`var(--on-p${i})`} strokeWidth="1.1" opacity=".2" />
        </pattern>
      ))}
    </defs>
  )
}
