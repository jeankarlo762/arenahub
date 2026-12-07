import type { ArenaBrand, Rgb } from './arenaTheme'

// "Usar as cores da logo" (Configurações → Estabelecimento → Aparência): lê a logo da arena e sugere as
// três cores do painel. A sugestão passa pela mesma prévia e pelas mesmas correções de leitura de
// qualquer outra escolha — aqui só decidimos QUAIS cores da logo fazem cada papel:
// - primária: a cor mais presente E mais viva (a "cor da marca");
// - terceira: outra cor viva da logo, de matiz bem diferente; sem ela, a complementar da primária;
// - secundária (menu): um escuro da própria logo, se ela tiver; senão um escuro puxado para o tom da primária.

interface Hsl { h: number; s: number; l: number }

export function rgbToHsl([r, g, b]: Rgb): Hsl {
  const rn = r / 255, gn = g / 255, bn = b / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4
  h *= 60
  return { h, s, l }
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

export const rgbToHex = (rgb: Rgb) => '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

interface Bucket { rgb: Rgb; count: number; hsl: Hsl }

/** Agrupa os pixels visíveis em cores parecidas (16 níveis por canal) e devolve a média de cada grupo. */
export function bucketPixels(data: Uint8ClampedArray): Bucket[] {
  const sums = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue // transparente / borda serrilhada
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const acc = sums.get(key) ?? [0, 0, 0, 0]
    acc[0] += r; acc[1] += g; acc[2] += b; acc[3] += 1
    sums.set(key, acc)
  }
  return [...sums.values()]
    .map(([r, g, b, n]) => {
      const rgb: Rgb = [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
      return { rgb, count: n, hsl: rgbToHsl(rgb) }
    })
    .sort((a, b) => b.count - a.count)
}

/** Escolhe as três cores a partir dos grupos de cor da logo. */
export function paletteFromBuckets(buckets: Bucket[]): ArenaBrand {
  const total = buckets.reduce((acc, b) => acc + b.count, 0) || 1
  // Fundo branco/quase branco da logo não é cor da marca.
  const visible = buckets.filter((b) => b.hsl.l < 0.93)
  const vivid = visible.filter((b) => b.hsl.s >= 0.28 && b.hsl.l >= 0.18 && b.hsl.l <= 0.78 && b.count / total >= 0.01)

  const score = (b: Bucket) => b.count * (0.35 + b.hsl.s)
  const primaryBucket = [...vivid].sort((a, b) => score(b) - score(a))[0]
    // Logo monocromática: a cor (escura) mais presente.
    ?? visible[0]
  if (!primaryBucket) return { primary: null, secondary: null, tertiary: null }
  const primaryHsl = primaryBucket.hsl

  const tertiaryBucket = [...vivid]
    .filter((b) => hueDistance(b.hsl.h, primaryHsl.h) >= 40)
    .sort((a, b) => score(b) - score(a))[0]
  const tertiary: Rgb = tertiaryBucket
    ? tertiaryBucket.rgb
    : hslToRgb({ h: (primaryHsl.h + 150) % 360, s: Math.max(0.45, Math.min(0.75, primaryHsl.s)), l: 0.45 })

  const darkBucket = visible.find((b) => b.hsl.l < 0.22 && b.count / total >= 0.04 && b !== primaryBucket)
  const secondary: Rgb = darkBucket
    ? darkBucket.rgb
    : hslToRgb({ h: primaryHsl.h, s: Math.min(0.45, primaryHsl.s * 0.5), l: 0.12 })

  return { primary: rgbToHex(primaryBucket.rgb), secondary: rgbToHex(secondary), tertiary: rgbToHex(tertiary) }
}

/** Baixa a logo, reduz para 72px e sugere as cores. */
export async function paletteFromLogo(url: string): Promise<ArenaBrand> {
  const res = await fetch(url)
  if (!res.ok) throw new Error('Não foi possível abrir a logo')
  const objectUrl = URL.createObjectURL(await res.blob())
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('A logo não é uma imagem válida'))
      image.src = objectUrl
    })
    const size = 72
    const scale = Math.min(1, size / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Não foi possível ler a logo')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return paletteFromBuckets(bucketPixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data))
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
