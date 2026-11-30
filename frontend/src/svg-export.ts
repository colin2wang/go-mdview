/**
 * svg-export.ts — single source for rasterizing / serializing sanitized SVG.
 *
 * Pele colours come from CSS variables (including `--pele-series-*` for mind
 * map branch lines). A detached SVG loaded as an image has no access to page
 * CSS, so every effective variable must be inlined onto the cloned root before
 * rasterization — otherwise exported/copied images silently use fallback
 * colours and differ from what the user sees. The transparent background is
 * filled with the app background so viewers that render alpha as black don't
 * produce a dark image.
 */
export const PELE_CSS_VARS = [
  '--pele-bg', '--pele-fg', '--pele-fg-on-light', '--pele-fg-on-dark',
  '--pele-muted', '--pele-line', '--pele-surface',
  '--pele-surface-alt', '--pele-border', '--pele-accent', '--pele-critical',
  '--pele-error', '--pele-font', '--pele-font-mono', '--pele-radius',
  '--pele-title-weight', '--pele-heading-weight', '--pele-bold-weight'
]
for (let i = 1; i <= 8; i++) PELE_CSS_VARS.push(`--pele-series-${i}`)

export interface RasterOptions {
  /** Transform applied to the clone before inlining (e.g. foreignObject rewrite). */
  transform?: (clone: SVGSVGElement) => void
  width?: number
  height?: number
  scale?: number
  bgColor?: string
}

/** Inlines every effective Pele variable from the live SVG onto the clone. */
export function inlinePeleVars(source: SVGSVGElement, clone: SVGSVGElement): void {
  const cs = getComputedStyle(source)
  const css: string[] = []
  for (const name of PELE_CSS_VARS) {
    const v = cs.getPropertyValue(name).trim()
    if (v) css.push(`${name}:${v}`)
  }
  const font = cs.fontFamily.trim()
  if (font) css.push(`font-family:${font}`)
  if (css.length) clone.setAttribute('style', `${clone.getAttribute('style') ?? ''};${css.join(';')}`)
}

/** Serializes the live SVG to a standalone string with effective colours inlined. */
export function svgToString(source: SVGSVGElement): string {
  const clone = source.cloneNode(true) as SVGSVGElement
  inlinePeleVars(source, clone)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return new XMLSerializer().serializeToString(clone)
}

/** Rasterizes a live, sanitized SVG to a PNG data URL with background filled. */
export async function rasterizeSvg(source: SVGSVGElement, opts: RasterOptions = {}): Promise<string> {
  const clone = source.cloneNode(true) as SVGSVGElement
  opts.transform?.(clone)
  inlinePeleVars(source, clone)

  const rect = source.getBoundingClientRect()
  const w = Math.max(1, Math.round(opts.width ?? (rect.width || parseFloat(source.getAttribute('width') || '') || 800)))
  const h = Math.max(1, Math.round(opts.height ?? (rect.height || parseFloat(source.getAttribute('height') || '') || 600)))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(w))
  clone.setAttribute('height', String(h))

  const xml = new XMLSerializer().serializeToString(clone)
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('svg rasterize failed'))
      img.src = url
    })
    const scale = opts.scale ?? Math.min(3, window.devicePixelRatio || 1)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')
    ctx.scale(scale, scale)
    ctx.fillStyle = opts.bgColor || getComputedStyle(document.documentElement).getPropertyValue('--md-bg').trim() || '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
