// Cores do painel por arena (Configurações → Estabelecimento → Aparência).
//
// Uma função só (resolveTheme) transforma as 3 cores escolhidas na paleta final de cada modo (claro e
// escuro), já com as correções de leitura. Ela alimenta o tema do sistema (CSS variables num <style> no
// <head>, que sobrescreve index.css) e a prévia da tela de Aparência — o que a prévia mostra é o que o
// sistema aplica.
//
// - primária: paleta da marca (classes orange-* / primary-*), botões, links e item selecionado do menu;
// - secundária: fundo do menu lateral;
// - terceira: cor de apoio dos gráficos.
//
// Correções automáticas (para nenhuma combinação ficar ilegível):
// - texto sobre a primária: branco ou escuro, o que tiver mais contraste (--brand-fg);
// - links: escurecidos/clareados até lerem bem sobre o fundo de cada modo;
// - item selecionado do menu: se a primária some sobre a cor do menu, usa um tom dela que apareça;
// - texto do menu: claro em menu escuro e escuro em menu claro.

export interface ArenaBrand {
  primary: string | null
  secondary: string | null
  tertiary: string | null
}

export type Rgb = [number, number, number]
export type ThemeMode = 'light' | 'dark'

const STYLE_ID = 'arena-theme'
const STORAGE_KEY = 'arenahub:arena-theme'

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
const INK: Rgb = [17, 24, 39] // texto escuro padrão do sistema

/** Cores padrão do ArenaHub (as mesmas de index.css). */
export const DEFAULT_BRAND = { primary: '#B80000', secondary: '#111827', tertiary: '#4338CA' } as const

// Tokens neutros de cada modo (index.css) — fundo da tela e dos cartões não mudam com a arena.
const BASE: Record<ThemeMode, { background: Rgb; surface: Rgb; surfaceHover: Rgb; border: Rgb; fg: Rgb; fgMuted: Rgb }> = {
  light: { background: [247, 247, 248], surface: [255, 255, 255], surfaceHover: [241, 241, 243], border: [231, 231, 234], fg: [17, 24, 39], fgMuted: [75, 85, 99] },
  dark: { background: [11, 11, 13], surface: [20, 20, 23], surfaceHover: [28, 28, 33], border: [38, 38, 43], fg: [243, 244, 246], fgMuted: [156, 163, 175] },
}

export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mistura `rgb` com `target` (0 = só rgb, 1 = só target). */
export function mix(rgb: Rgb, target: Rgb, amount: number): Rgb {
  return rgb.map((c, i) => Math.round(c + (target[i] - c) * amount)) as Rgb
}

/** Luminância relativa (WCAG), 0 = preto, 1 = branco. */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Contraste WCAG entre duas cores (1 a 21). 4.5 = texto normal legível; 3 = elementos grandes. */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Texto (branco ou escuro) que lê melhor sobre `bg`. */
export function readableOn(bg: Rgb): Rgb {
  return contrast(bg, WHITE) >= contrast(bg, INK) ? WHITE : INK
}

/** Tom de `color` que alcança `min` de contraste com `bg`, puxando para branco ou preto (o lado que se afasta do fundo). */
function ensureContrast(color: Rgb, bg: Rgb, min: number): Rgb {
  if (contrast(color, bg) >= min) return color
  const target = luminance(bg) > 0.4 ? BLACK : WHITE
  for (let amount = 0.08; amount <= 1; amount += 0.08) {
    const candidate = mix(color, target, amount)
    if (contrast(candidate, bg) >= min) return candidate
  }
  return target
}

// Tons da paleta: claros misturando com branco, escuros com preto (o 500 é a própria cor).
const SHADES: [number, Rgb, number][] = [
  [50, WHITE, 0.94], [100, WHITE, 0.86], [200, WHITE, 0.7], [300, WHITE, 0.48], [400, WHITE, 0.24],
  [600, BLACK, 0.14], [700, BLACK, 0.24], [800, BLACK, 0.38], [900, BLACK, 0.52],
]

/** Paleta final de um modo, já corrigida. */
export interface ResolvedTheme {
  mode: ThemeMode
  base: (typeof BASE)[ThemeMode]
  primary: Rgb
  brandScale: Record<number, Rgb>
  /** Texto sobre a primária. */
  onPrimary: Rgb
  primaryHover: Rgb
  link: Rgb
  primarySoft: Rgb
  primarySoftFg: Rgb
  rail: Rgb
  rail2: Rgb
  railFg: Rgb
  railMuted: Rgb
  /** Fundo e texto do item selecionado do menu. */
  navActive: Rgb
  navActiveFg: Rgb
  chart2: Rgb
}

export function resolveTheme(brand: ArenaBrand, mode: ThemeMode): ResolvedTheme {
  const base = BASE[mode]
  const primary = hexToRgb(brand.primary ?? '') ?? (hexToRgb(DEFAULT_BRAND.primary) as Rgb)

  const brandScale: Record<number, Rgb> = { 500: primary }
  for (const [step, target, amount] of SHADES) brandScale[step] = mix(primary, target, amount)

  const onPrimary = readableOn(primary)
  // Hover vai na direção oposta ao texto, para o texto continuar legível.
  const primaryHover = mix(primary, onPrimary === WHITE ? BLACK : WHITE, 0.14)
  const link = ensureContrast(mode === 'dark' ? mix(primary, WHITE, 0.35) : primary, base.surface, 4.5)
  const primarySoft = mode === 'dark' ? mix(primary, base.surface, 0.78) : mix(primary, WHITE, 0.92)
  const primarySoftFg = ensureContrast(mode === 'dark' ? mix(primary, WHITE, 0.6) : mix(primary, BLACK, 0.3), primarySoft, 4.5)

  // Menu lateral: a cor escolhida vale nos dois modos; sem escolha, o padrão de cada modo.
  const secondary = hexToRgb(brand.secondary ?? '')
  const rail: Rgb = secondary ?? (mode === 'dark' ? [15, 15, 18] : [17, 24, 39])
  const lightRail = luminance(rail) > 0.4
  const rail2 = mix(rail, lightRail ? BLACK : WHITE, lightRail ? 0.07 : 0.1)
  const railFg: Rgb = lightRail ? [31, 41, 55] : [209, 213, 219]
  const railMuted: Rgb = lightRail ? [92, 100, 114] : [150, 156, 167]

  // Item selecionado: precisa se destacar do menu (contraste mínimo 1.8 entre os dois fundos).
  const navActive = contrast(primary, rail) >= 1.8 ? primary : ensureContrast(primary, rail, 1.8)
  const navActiveFg = readableOn(navActive)

  const tertiary = hexToRgb(brand.tertiary ?? '') ?? (mode === 'dark' ? ([129, 140, 248] as Rgb) : ([67, 56, 202] as Rgb))
  const chart2 = ensureContrast(tertiary, base.surface, 2.2)

  return {
    mode, base, primary, brandScale, onPrimary, primaryHover, link, primarySoft, primarySoftFg,
    rail, rail2, railFg, railMuted, navActive, navActiveFg, chart2,
  }
}

const ch = (rgb: Rgb) => rgb.join(' ')
export const css = (rgb: Rgb, alpha = 1) => (alpha === 1 ? `rgb(${rgb.join(',')})` : `rgba(${rgb.join(',')},${alpha})`)

/** CSS variables de um modo (as que index.css define e as classes do Tailwind leem). */
export function themeVariables(t: ResolvedTheme): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [step, rgb] of Object.entries(t.brandScale)) vars[`--brand-${step}`] = ch(rgb)
  Object.assign(vars, {
    '--primary': ch(t.primary),
    '--primary-hover': ch(t.primaryHover),
    '--brand-fg': ch(t.onPrimary),
    '--link': ch(t.link),
    '--primary-soft': ch(t.primarySoft),
    '--primary-soft-fg': ch(t.primarySoftFg),
    '--rail': ch(t.rail),
    '--rail-2': ch(t.rail2),
    '--rail-fg': ch(t.railFg),
    '--rail-muted': ch(t.railMuted),
    '--nav-active': ch(t.navActive),
    '--nav-active-fg': ch(t.navActiveFg),
    '--c2': ch(t.chart2),
  })
  return vars
}

const hasAny = (brand: ArenaBrand) => Boolean(brand.primary || brand.secondary || brand.tertiary)

/** CSS do tema para os dois modos (vazio se a arena usa as cores padrão). Exportado para teste. */
export function buildThemeCss(brand: ArenaBrand): string {
  if (!hasAny(brand)) return ''
  const block = (selector: string, mode: ThemeMode) =>
    `${selector} { ${Object.entries(themeVariables(resolveTheme(brand, mode))).map(([k, v]) => `${k}: ${v};`).join(' ')} }`
  return `${block(':root', 'light')}\n${block('.dark', 'dark')}`
}

export type ThemeWarningLevel = 'info' | 'warning'
export interface ThemeWarning {
  level: ThemeWarningLevel
  field: keyof ArenaBrand
  message: string
}

/** Avisos para quem está escolhendo as cores (o sistema já corrige o que dá; aqui só explica). */
export function analyzeBrand(brand: ArenaBrand): ThemeWarning[] {
  const warnings: ThemeWarning[] = []
  const light = resolveTheme(brand, 'light')
  const primary = light.primary

  if (contrast(primary, light.onPrimary) < 4.5) {
    warnings.push({
      level: 'warning',
      field: 'primary',
      message: 'Tom médio: o texto dos botões fica com pouco contraste. Um tom mais escuro ou mais claro lê melhor.',
    })
  }
  if (light.navActive.join() !== primary.join()) {
    warnings.push({
      level: 'info',
      field: 'secondary',
      message: 'A primária quase some sobre esta cor do menu, então o item selecionado usa um tom ajustado dela.',
    })
  }
  if (contrast(light.rail, light.base.background) < 1.15) {
    warnings.push({ level: 'info', field: 'secondary', message: 'O menu fica quase da cor do fundo da tela. Funciona, mas perde a separação.' })
  }
  const tertiary = hexToRgb(brand.tertiary ?? '') ?? light.chart2
  const distance = Math.hypot(...tertiary.map((c, i) => c - primary[i]))
  if (distance < 70) {
    warnings.push({ level: 'warning', field: 'tertiary', message: 'Muito parecida com a primária: as séries dos gráficos vão se confundir.' })
  }
  return warnings
}

export function applyArenaTheme(brand: ArenaBrand | null): void {
  const styles = brand ? buildThemeCss(brand) : ''
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!styles) {
    el?.remove()
  } else {
    if (!el) {
      el = document.createElement('style')
      el.id = STYLE_ID
      document.head.appendChild(el)
    }
    el.textContent = styles
  }
  try {
    if (styles && brand) localStorage.setItem(STORAGE_KEY, JSON.stringify(brand))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Sem armazenamento: só não reaproveita no próximo carregamento.
  }
}

/** Aplica o último tema conhecido (antes de o servidor responder), para não piscar o vermelho padrão. */
export function applyCachedArenaTheme(): void {
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ArenaBrand | null
    if (cached) applyArenaTheme(cached)
  } catch {
    // Cache inválido: ignora.
  }
}
