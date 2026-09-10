// Triângulo decorativo reaproveitado em toda a Landing Page (eyebrows, bullets
// de lista, marquee) — mesmo símbolo único (<symbol id="tri">) e mesmo
// tamanho (11x11) da referência visual, em vez de vários SVGs ad-hoc.
export function TriIcon({ color, className }: { color: string; className?: string }) {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true" className={className} style={{ flex: 'none' }}>
      <path d="M8 2 15 14H1z" fill={color} />
    </svg>
  )
}
