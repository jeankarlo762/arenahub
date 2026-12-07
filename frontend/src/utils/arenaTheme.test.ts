import { describe, expect, it } from 'vitest'
import { analyzeBrand, buildThemeCss, contrast, hexToRgb, resolveTheme } from './arenaTheme'
import { bucketPixels, paletteFromBuckets } from './logoPalette'

const NONE = { primary: null, secondary: null, tertiary: null }

describe('resolveTheme', () => {
  it('sem cores escolhidas não gera CSS (o padrão de index.css vale)', () => {
    expect(buildThemeCss(NONE)).toBe('')
  })

  it('texto escuro sobre primária clara e branco sobre primária escura', () => {
    expect(resolveTheme({ ...NONE, primary: '#FACC15' }, 'light').onPrimary).toEqual([17, 24, 39])
    expect(resolveTheme({ ...NONE, primary: '#1D4ED8' }, 'light').onPrimary).toEqual([255, 255, 255])
  })

  it('links sempre legíveis sobre os cartões, nos dois modos', () => {
    for (const primary of ['#FACC15', '#000000', '#B80000', '#22D3EE']) {
      for (const mode of ['light', 'dark'] as const) {
        const t = resolveTheme({ ...NONE, primary }, mode)
        expect(contrast(t.link, t.base.surface)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('item selecionado do menu aparece mesmo com primária igual ao menu', () => {
    const t = resolveTheme({ ...NONE, primary: '#111827', secondary: '#111827' }, 'light')
    expect(contrast(t.navActive, t.rail)).toBeGreaterThanOrEqual(1.8)
    expect(contrast(t.navActive, t.navActiveFg)).toBeGreaterThanOrEqual(4.5)
  })

  it('texto do menu claro em menu escuro e escuro em menu claro', () => {
    expect(contrast(resolveTheme({ ...NONE, secondary: '#F4EAD5' }, 'light').railFg, hexToRgb('#F4EAD5')!)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(resolveTheme({ ...NONE, secondary: '#0B1020' }, 'light').railFg, hexToRgb('#0B1020')!)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('analyzeBrand', () => {
  it('avisa quando a terceira cor é quase a primária', () => {
    expect(analyzeBrand({ primary: '#1D4ED8', secondary: null, tertiary: '#1E40AF' }).some((w) => w.field === 'tertiary')).toBe(true)
  })

  it('sem avisos para o padrão do ArenaHub', () => {
    expect(analyzeBrand(NONE)).toEqual([])
  })
})

describe('cores da logo', () => {
  /** Imagem RGBA com blocos de cor: [cor, quantidade de pixels]. */
  function pixels(blocks: [[number, number, number], number][]): Uint8ClampedArray {
    const out: number[] = []
    for (const [[r, g, b], n] of blocks) for (let i = 0; i < n; i++) out.push(r, g, b, 255)
    return new Uint8ClampedArray(out)
  }

  it('fundo branco não vira cor; a cor viva mais presente é a primária', () => {
    const brand = paletteFromBuckets(bucketPixels(pixels([[[255, 255, 255], 600], [[21, 128, 61], 300], [[234, 179, 8], 80]])))
    expect(brand.primary).toBe('#15803D')
    expect(brand.tertiary).toBe('#EAB308')
    // Sem escuro na logo: menu num verde bem escuro, do mesmo tom.
    const menu = hexToRgb(brand.secondary!)!
    expect(menu[1]).toBeGreaterThan(menu[0])
  })

  it('usa o escuro da própria logo no menu quando ela tem', () => {
    const brand = paletteFromBuckets(bucketPixels(pixels([[[10, 20, 40], 400], [[220, 38, 38], 200]])))
    expect(brand.primary).toBe('#DC2626')
    expect(brand.secondary).toBe('#0A1428')
  })

  it('logo só branca: não sugere nada', () => {
    expect(paletteFromBuckets(bucketPixels(pixels([[[255, 255, 255], 100]]))).primary).toBeNull()
  })
})
