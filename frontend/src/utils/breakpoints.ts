/**
 * Breakpoint `lg` do Tailwind (1024px) — fonte única pro JS que precisa saber
 * se a sidebar é fixa (desktop) ou drawer sobreposto (celular/tablet).
 * matchMedia usa a mesma régua das media queries do CSS (sem a barra de
 * rolagem), diferente de window.innerWidth.
 */
export const LG_MEDIA_QUERY = '(min-width: 1024px)'

export function isLgViewport(): boolean {
  return window.matchMedia(LG_MEDIA_QUERY).matches
}
