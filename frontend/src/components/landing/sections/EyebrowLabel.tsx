/** Rótulo pequeno acima de cada título de seção, com um triângulo ao lado —
 * mesmo formato da "tenda"/montanha da logo, repetido como marca discreta
 * ao longo da página (ver HeroSection.tsx pro mesmo motivo no rodapé do Hero). */
import { TriIcon } from './TriIcon'

export function EyebrowLabel({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <p
      className="flex items-center uppercase"
      style={{ color, gap: '.5rem', fontSize: '.82rem', fontWeight: 600, letterSpacing: '.18em', marginBottom: '.5rem' }}
    >
      <TriIcon color={color} />
      {children}
    </p>
  )
}
