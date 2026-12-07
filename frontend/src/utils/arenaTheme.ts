// Cores do painel por arena (Configurações → Estabelecimento). Sobrescreve as CSS variables do tema
// (index.css) com um <style> no <head>:
// - primária: paleta da marca (classes orange-* / primary-*), botões, links e item ativo do menu;
// - secundária: barra lateral (rail), com texto legível por cima;
// - terceira: cor de apoio dos gráficos (--c2).
// Cor null = mantém a padrão do ArenaHub. Guardado no localStorage para a cor certa já aparecer no
// carregamento, antes da resposta do servidor.

export interface ArenaBrand {
  primary: string | null
  secondary: string | null
  tertiary: string | null
}

type Rgb = [number, number, number]

const STYLE_ID = 'arena-theme'
const STORAGE_KEY = 'arenahub:arena-theme'

export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mistura `rgb` com `target` (0 = só rgb, 1 = só target). */
function mix(rgb: Rgb, target: Rgb, amount: number): Rgb {
  return rgb.map((c, i) => Math.round(c + (target[i] - c) * amount)) as Rgb
}

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
const channels = (rgb: Rgb) => rgb.join(' ')

/** Luminância relativa (WCAG), 0 = preto, 1 = branco. */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

const isLight = (rgb: Rgb) => luminance(rgb) > 0.45

// Tons da paleta: claros misturando com branco, escuros com preto (o 500 é a própria cor).
const SHADES: [number, Rgb, number][] = [
  [50, WHITE, 0.94], [100, WHITE, 0.86], [200, WHITE, 0.7], [300, WHITE, 0.48], [400, WHITE, 0.24],
  [600, BLACK, 0.14], [700, BLACK, 0.24], [800, BLACK, 0.38], [900, BLACK, 0.52],
]

/** CSS com as variables das cores definidas (vazio se nenhuma). Exportado para teste. */
export function buildThemeCss(brand: ArenaBrand): string {
  const light: string[] = []
  const dark: string[] = []

  const primary = brand.primary ? hexToRgb(brand.primary) : null
  if (primary) {
    const vars = [`--brand-500: ${channels(primary)};`]
    for (const [step, target, amount] of SHADES) vars.push(`--brand-${step}: ${channels(mix(primary, target, amount))};`)
    vars.push(`--primary: ${channels(primary)};`)
    light.push(...vars,
      `--primary-hover: ${channels(mix(primary, BLACK, 0.14))};`,
      `--link: ${channels(primary)};`,
      `--primary-soft: ${channels(mix(primary, WHITE, 0.92))};`,
      `--primary-soft-fg: ${channels(mix(primary, BLACK, 0.3))};`)
    dark.push(...vars,
      `--primary-hover: ${channels(mix(primary, WHITE, 0.14))};`,
      `--link: ${channels(mix(primary, WHITE, 0.45))};`,
      `--primary-soft: ${channels(mix(primary, BLACK, 0.7))};`,
      `--primary-soft-fg: ${channels(mix(primary, WHITE, 0.7))};`)
  }

  const secondary = brand.secondary ? hexToRgb(brand.secondary) : null
  if (secondary) {
    const lightRail = isLight(secondary)
    const rail = [
      `--rail: ${channels(secondary)};`,
      // Faixa de destaque (hover, bordas) um pouco mais escura numa barra clara e mais clara numa escura.
      `--rail-2: ${channels(mix(secondary, lightRail ? BLACK : WHITE, 0.1))};`,
      `--rail-fg: ${lightRail ? '31 41 55' : '229 231 235'};`,
      `--rail-muted: ${lightRail ? '75 85 99' : '163 170 182'};`,
    ]
    light.push(...rail)
    dark.push(...rail)
  }

  const tertiary = brand.tertiary ? hexToRgb(brand.tertiary) : null
  if (tertiary) {
    light.push(`--c2: ${channels(tertiary)};`)
    dark.push(`--c2: ${channels(mix(tertiary, WHITE, 0.2))};`)
  }

  if (light.length === 0) return ''
  return `:root { ${light.join(' ')} }\n.dark { ${dark.join(' ')} }`
}

export function applyArenaTheme(brand: ArenaBrand | null): void {
  const css = brand ? buildThemeCss(brand) : ''
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!css) {
    el?.remove()
  } else {
    if (!el) {
      el = document.createElement('style')
      el.id = STYLE_ID
      document.head.appendChild(el)
    }
    el.textContent = css
  }
  try {
    if (css && brand) localStorage.setItem(STORAGE_KEY, JSON.stringify(brand))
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
