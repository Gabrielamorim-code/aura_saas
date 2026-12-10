export interface LogoPalette {
  primary: string
  secondary: string
  primaryHsl: string
  secondaryHsl: string
  primaryForeground: string
  background: 'LIGHT' | 'DARK'
}

export interface ProcessedLogo {
  dataUrl: string
  palette: LogoPalette
}

interface HslColor {
  h: number
  s: number
  l: number
}

interface ColorBucket {
  count: number
  saturation: number
  hue: number
  lightness: number
  score: number
}

function rgbToHsl(red: number, green: number, blue: number): HslColor {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let hue = 0
  const lightness = (max + min) / 2
  let saturation = 0

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1))
    switch (max) {
      case r:
        hue = ((g - b) / delta) % 6
        break
      case g:
        hue = (b - r) / delta + 2
        break
      default:
        hue = (r - g) / delta + 4
    }
    hue *= 60
    if (hue < 0) hue += 360
  }

  return { h: hue, s: saturation * 100, l: lightness * 100 }
}

function hslToString({ h, s, l }: HslColor) {
  return `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`
}

function hslToHex({ h, s, l }: HslColor) {
  const hue = ((h % 360) + 360) % 360
  const saturation = Math.min(100, Math.max(0, s)) / 100
  const lightness = Math.min(100, Math.max(0, l)) / 100
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const section = hue / 60
  const secondary = chroma * (1 - Math.abs((section % 2) - 1))
  const offset = lightness - chroma / 2
  let rgb: [number, number, number]

  if (section < 1) rgb = [chroma, secondary, 0]
  else if (section < 2) rgb = [secondary, chroma, 0]
  else if (section < 3) rgb = [0, chroma, secondary]
  else if (section < 4) rgb = [0, secondary, chroma]
  else if (section < 5) rgb = [secondary, 0, chroma]
  else rgb = [chroma, 0, secondary]

  return `#${rgb.map((value) => Math.round((value + offset) * 255).toString(16).padStart(2, '0')).join('')}`
}

function hexToHsl(hex: string): HslColor | null {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!match) return null
  return rgbToHsl(
    Number.parseInt(match[1], 16),
    Number.parseInt(match[2], 16),
    Number.parseInt(match[3], 16),
  )
}

export function normalizeBrandColor(value: string | null | undefined, fallback: string) {
  if (!value) return fallback
  const hexColor = hexToHsl(value)
  if (hexColor) return hslToString(hexColor)

  const hslMatch = /^hsl\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*\)$/i.exec(value)
  if (hslMatch) {
    const hue = Number(hslMatch[1])
    const saturation = Number(hslMatch[2])
    const lightness = Number(hslMatch[3])
    if ([hue, saturation, lightness].every(Number.isFinite)) {
      return hslToString({
        h: ((hue % 360) + 360) % 360,
        s: Math.min(100, Math.max(0, saturation)),
        l: Math.min(100, Math.max(0, lightness)),
      })
    }
  }

  const rawHslMatch = /^([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%$/.exec(value)
  if (rawHslMatch) {
    const hue = Number(rawHslMatch[1])
    const saturation = Number(rawHslMatch[2])
    const lightness = Number(rawHslMatch[3])
    if ([hue, saturation, lightness].every(Number.isFinite)) {
      return hslToString({
        h: ((hue % 360) + 360) % 360,
        s: Math.min(100, Math.max(0, saturation)),
        l: Math.min(100, Math.max(0, lightness)),
      })
    }
  }

  return fallback
}

export function brandColorToHex(value: string | null | undefined, fallback: string) {
  if (value && /^#[\da-f]{6}$/i.test(value)) return value
  const hsl = value?.match(/^hsl\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*\)$/i)
    ?? value?.match(/^([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%$/)
  if (!hsl) return fallback
  return hslToHex({ h: Number(hsl[1]), s: Number(hsl[2]), l: Number(hsl[3]) })
}

function relativeLuminance(red: number, green: number, blue: number) {
  const linearize = (value: number) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linearize(red) + 0.7152 * linearize(green) + 0.0722 * linearize(blue)
}

function getContrastForeground(color: HslColor) {
  const luminance = relativeLuminance(...hexToRgb(hslToHex(color)))
  const contrast = (foreground: number, background: number) =>
    (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
  const whiteContrast = contrast(1, luminance)
  const darkLuminance = relativeLuminance(9, 9, 11)
  const darkContrast = contrast(luminance, darkLuminance)
  return whiteContrast >= darkContrast ? '0 0% 100%' : '240 10% 4%'
}

export function getBrandForeground(value: string | null | undefined, fallback: string) {
  const color = hexToHsl(brandColorToHex(value, fallback))
  return color ? getContrastForeground(color) : '240 10% 4%'
}

function hexToRgb(hex: string): [number, number, number] {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!match) return [0, 0, 0]
  return [
    Number.parseInt(match[1], 16),
    Number.parseInt(match[2], 16),
    Number.parseInt(match[3], 16),
  ]
}

function colorDistance(a: ColorBucket, b: ColorBucket) {
  const hueDistance = Math.min(Math.abs(a.hue - b.hue), 360 - Math.abs(a.hue - b.hue))
  return hueDistance / 180 + Math.abs(a.lightness - b.lightness) / 100 + Math.abs(a.saturation - b.saturation) / 100
}

function createPalette(pixels: Uint8ClampedArray): LogoPalette {
  const buckets = new Map<string, ColorBucket>()
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index]
    const green = pixels[index + 1]
    const blue = pixels[index + 2]
    if (pixels[index + 3] < 128 || (red > 248 && green > 248 && blue > 248) || (red < 8 && green < 8 && blue < 8)) continue

    const hsl = rgbToHsl(red, green, blue)
    const hueBin = Math.floor(hsl.h / 24)
    const saturationBin = Math.floor(hsl.s / 20)
    const lightnessBin = Math.floor(hsl.l / 20)
    const key = `${hueBin}:${saturationBin}:${lightnessBin}`
    const bucket = buckets.get(key) ?? {
      count: 0,
      saturation: 0,
      hue: 0,
      lightness: 0,
      score: 0,
    }
    bucket.count += 1
    bucket.saturation += hsl.s
    bucket.hue += hsl.h
    bucket.lightness += hsl.l
    bucket.score = bucket.count * (0.65 + bucket.saturation / bucket.count / 100 * 0.7)
    buckets.set(key, bucket)
  }

  const ranked = [...buckets.values()].sort((a, b) => b.score - a.score)
  const primaryBucket = ranked[0]
  if (!primaryBucket) {
    const primary = { h: 43, s: 62, l: 55 }
    const secondary = { h: 73, s: 48, l: 48 }
    return {
      primary: hslToHex(primary),
      secondary: hslToHex(secondary),
      primaryHsl: hslToString(primary),
      secondaryHsl: hslToString(secondary),
      primaryForeground: getContrastForeground(primary),
      background: 'LIGHT',
    }
  }

  const primary: HslColor = {
    h: primaryBucket.hue / primaryBucket.count,
    s: primaryBucket.saturation / primaryBucket.count,
    l: primaryBucket.lightness / primaryBucket.count,
  }
  const primaryAverage = {
    ...primaryBucket,
    hue: primary.h,
    saturation: primary.s,
    lightness: primary.l,
  }
  const secondaryBucket = ranked.find((bucket) => colorDistance(primaryAverage, {
    ...bucket,
    hue: bucket.hue / bucket.count,
    saturation: bucket.saturation / bucket.count,
    lightness: bucket.lightness / bucket.count,
  }) >= 0.45)
  const secondary = secondaryBucket
    ? {
        h: secondaryBucket.hue / secondaryBucket.count,
        s: secondaryBucket.saturation / secondaryBucket.count,
        l: secondaryBucket.lightness / secondaryBucket.count,
      }
    : {
        h: (primary.h + 32) % 360,
        s: Math.max(35, Math.min(72, primary.s)),
        l: primary.l > 58 ? primary.l - 20 : Math.min(78, primary.l + 22),
      }

  return {
    primary: hslToHex(primary),
    secondary: hslToHex(secondary),
    primaryHsl: hslToString(primary),
    secondaryHsl: hslToString(secondary),
    primaryForeground: getContrastForeground(primary),
    background: primary.l > 62 ? 'DARK' : 'LIGHT',
  }
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'))
    image.src = source
  })
}

function canvasToDataUrl(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Não foi possível otimizar a logo selecionada.'))
        return
      }
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Não foi possível preparar a logo para envio.'))
      reader.onerror = () => reject(new Error('Não foi possível preparar a logo para envio.'))
      reader.readAsDataURL(blob)
    }, type, quality)
  })
}

export async function processLogoFile(file: File): Promise<ProcessedLogo> {
  const supportedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!supportedTypes.includes(file.type)) {
    throw new Error('Selecione uma imagem PNG, JPG ou WEBP.')
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('A imagem deve ter no máximo 10 MB.')
  }

  const source = URL.createObjectURL(file)
  try {
    const image = await loadImage(source)
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('A imagem selecionada está vazia.')
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Seu navegador não conseguiu processar a imagem.')
    context.drawImage(image, 0, 0, width, height)
    const palette = createPalette(context.getImageData(0, 0, width, height).data)

    let dataUrl = await canvasToDataUrl(canvas, 'image/png')
    if (dataUrl.length > 820_000) {
      dataUrl = await canvasToDataUrl(canvas, 'image/webp', 0.9)
    }
    if (dataUrl.length > 820_000) {
      dataUrl = await canvasToDataUrl(canvas, 'image/webp', 0.75)
    }
    if (dataUrl.length > 850_000) {
      throw new Error('A imagem otimizada excede o limite de 600 KB. Escolha uma imagem menor.')
    }

    return { dataUrl, palette }
  } finally {
    URL.revokeObjectURL(source)
  }
}
