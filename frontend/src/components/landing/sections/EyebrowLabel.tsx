/** Rótulo pequeno acima de cada título de seção, com um triângulo ao lado —
 * mesmo formato da "tenda"/montanha da logo, repetido como marca discreta
 * ao longo da página (ver HeroSection.tsx pro mesmo motivo no rodapé do Hero). */
export function EyebrowLabel({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2" style={{ color }}>
      <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path d="M5 0L10 10H0L5 0Z" fill={color} />
      </svg>
      {children}
    </p>
  )
}
