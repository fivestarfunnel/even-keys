/** The key's two teeth are an equals sign. */
export function KeyMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 34 21" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <rect x="1.5" y="3.5" width="14" height="14" />
      <path d="M15.5 7H33M15.5 14H33" />
    </svg>
  )
}
