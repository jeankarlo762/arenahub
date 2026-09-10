import { HeroSection } from './HeroSection'
import { AboutSection } from './AboutSection'
import { MarqueeStripSection } from './MarqueeStripSection'
import { DifferentialsSection } from './DifferentialsSection'
import { CourtsHighlightSection } from './CourtsHighlightSection'
import { TestimonialsSection } from './TestimonialsSection'
import { GallerySection } from './GallerySection'
import { ContactSection } from './ContactSection'
import type { LandingSectionsContent } from './types'

/** Composição das seções — usada tanto pelo preview do editor quanto pela
 * página pública, pra nunca divergirem entre si (ver types.ts). Ordem segue
 * o protótipo original: Hero → Sobre → (faixa decorativa) → Diferenciais →
 * Quadras → Depoimentos → Galeria → Contato. Só existe UM caminho de reserva
 * reforçado na página
 * inteira: o botão do Hero + o WhatsApp flutuante (ambos sempre visíveis) —
 * de propósito não duplicamos call-to-action no meio do scroll, fica
 * repetitivo. Fundos alternam creme/tom da cor da arena entre seções pra
 * dar respiro visual — cada seção já cuida do próprio fundo (ver comentário
 * em cada arquivo), então aqui é só empilhar. `.landing-page-scope`
 * (index.css) aplica a fonte e o fundo creme só da landing page, sem afetar
 * o resto do painel. */
export function LandingPageView({ content }: { content: LandingSectionsContent }) {
  return (
    <div className="relative landing-page-scope">
      <HeroSection content={content} />
      <AboutSection content={content} />
      <MarqueeStripSection content={content} />
      <DifferentialsSection content={content} />
      <CourtsHighlightSection content={content} />
      <TestimonialsSection content={content} />
      <GallerySection content={content} />
      <ContactSection content={content} />
    </div>
  )
}
