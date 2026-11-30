/**
 * mindmap.ts — Pele-backed mind-map view.
 *
 * Parsing lives in mindmap-model.ts; drawing is delegated to Pele's built-in
 * `mindmap` renderer (same dynamic-load + `sanitizePeleSvg` pipeline as diagram
 * cards). This file only serialises the tree, mounts the sanitized SVG and
 * supplies fit/zoom/notes/collapse/export on top of it.
 */
import { sanitizePeleSvg } from './markdown'
import { svgToString } from './svg-export'
import { ensurePele } from './vendor'
import { countNodes, parseMarkdown, toMermaidMindmap, type MindNode } from './mindmap-model'

export interface MindMapController {
  fit(): void
  zoomIn(): void
  zoomOut(): void
  toggleNotes(): boolean
  /** Keeps nodes with depth <= level (0 = root only, 1 = root + branches). */
  collapseTo(level: number): void
  expandAll(): void
  load(markdown: string): void
  setDark(dark: boolean): void
  setMaxLen(n: number): void
  /** Applies Settings.mindmapTheme; engines that style via CSS variables may not implement it. */
  setTheme?(theme: string): void
  /** Applies Settings.mindmapLayout; only the markmap engine has switchable layouts. */
  setLayout?(name: string): void
  /** Standalone SVG string with effective colours inlined (already sanitized). */
  exportSvg(): string
  /** Live SVG element in the DOM, for rasterization that must match the view. */
  getSvgElement(): SVGSVGElement | null
  nodeCount(): number
  destroy(): void
}

export interface MindMapOptions {
  dark?: boolean
  maxLen?: number
  /** Settings.mindmapTheme: rainbow | mono | pastel | gray. */
  theme?: string
  /** Settings.mindmapLayout (legacy values); only the markmap engine consumes it. */
  layout?: string
}

const PAD = 48

export function createMindMap(
  container: HTMLElement,
  markdown: string,
  opts: MindMapOptions = {}
): MindMapController {
  let root: MindNode = parseMarkdown(markdown)
  let dark = !!opts.dark
  let showNotes = true
  let maxDepth = Infinity
  let maxLen = typeof opts.maxLen === 'number' && opts.maxLen >= 8 ? Math.min(opts.maxLen, 60) : 20
  let lastSvg = ''
  let naturalW = 0
  let naturalH = 0
  let renderSeq = 0
  let destroyed = false
  /** Whether the user zoomed/panned; set to keep the view across re-renders. */
  let userMoved = false

  container.classList.add('mm-container')
  const viewport = document.createElement('div')
  viewport.className = 'mm-svg'
  const stage = document.createElement('div')
  stage.className = 'mm-stage'
  viewport.appendChild(stage)
  container.appendChild(viewport)

  const view = { x: 0, y: 0, k: 1 }
  const apply = () => {
    stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`
  }
  apply()

  function fit(): void {
    const rect = viewport.getBoundingClientRect()
    if (!rect.width || !rect.height || !naturalW || !naturalH) return
    const k = Math.min(rect.width / (naturalW + PAD * 2), rect.height / (naturalH + PAD * 2), 1.25)
    view.k = k > 0 ? k : 0.05
    view.x = rect.width / 2 - view.k * naturalW / 2
    view.y = rect.height / 2 - view.k * naturalH / 2
    apply()
  }

  function zoomBy(f: number): void {
    const rect = viewport.getBoundingClientRect()
    const cx = rect.width / 2,
      cy = rect.height / 2
    const k = Math.min(4, Math.max(0.05, view.k * f))
    view.x = cx - (cx - view.x) * (k / view.k)
    view.y = cy - (cy - view.y) * (k / view.k)
    view.k = k
    apply()
  }

  function showError(message: string): void {
    lastSvg = ''
    naturalW = 0
    naturalH = 0
    stage.replaceChildren(document.createTextNode(message))
  }

  async function render(): Promise<void> {
    const seq = ++renderSeq
    const text = toMermaidMindmap(root, { showNotes, maxDepth, maxLen })
    try {
      const pele = await ensurePele()
      if (destroyed || seq !== renderSeq) return
      if (typeof pele.supports === 'function' && !pele.supports(text)) {
        showError('Mindmap is not supported by the diagram engine.')
        return
      }
      const fontFamily = getComputedStyle(container).fontFamily || 'sans-serif'
      const res = pele.render(text, {
        fontFamily,
        idPrefix: `mdv-mm-${seq}`,
        links: false,
        images: false
      })
      if (!res || typeof res.svg !== 'string') throw new Error('Pele returned no SVG')
      if (destroyed || seq !== renderSeq) return
      const svg = sanitizePeleSvg(res.svg)
      lastSvg = svg
      naturalW = Number(res.width) || 0
      naturalH = Number(res.height) || 0
      stage.innerHTML = svg
      // Keep the user's zoom/pan across fold/notes re-renders; only auto-fit while untouched.
      if (!userMoved) requestAnimationFrame(fit)
    } catch (e) {
      if (destroyed || seq !== renderSeq) return
      showError(e instanceof Error ? e.message : String(e))
    }
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    userMoved = true
    const rect = viewport.getBoundingClientRect()
    const px = e.clientX - rect.left,
      py = e.clientY - rect.top
    const k = Math.min(4, Math.max(0.05, view.k * Math.exp(-e.deltaY * 0.0013)))
    view.x = px - (px - view.x) * (k / view.k)
    view.y = py - (py - view.y) * (k / view.k)
    view.k = k
    apply()
  }
  viewport.addEventListener('wheel', onWheel, { passive: false })

  const drag = { on: false, sx: 0, sy: 0 }
  const onDown = (e: PointerEvent) => {
    drag.on = true
    userMoved = true
    drag.sx = e.clientX
    drag.sy = e.clientY
  }
  const onMove = (e: PointerEvent) => {
    if (!drag.on) return
    view.x += e.clientX - drag.sx
    view.y += e.clientY - drag.sy
    drag.sx = e.clientX
    drag.sy = e.clientY
    apply()
  }
  const onUp = () => {
    drag.on = false
  }
  viewport.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)

  let sized = false
  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const rect = viewport.getBoundingClientRect()
          if (!sized && rect.width > 0 && rect.height > 0) {
            sized = true
            fit()
          }
        })
      : null
  ro?.observe(container)

  void render()

  return {
    fit,
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    toggleNotes: () => {
      showNotes = !showNotes
      void render()
      return showNotes
    },
    collapseTo: (level: number) => {
      maxDepth = Math.max(0, Math.floor(level))
      void render()
    },
    expandAll: () => {
      maxDepth = Infinity
      userMoved = false // back to the full tree: re-fit so everything is visible
      void render()
    },
    load: (md: string) => {
      root = parseMarkdown(md)
      void render()
    },
    setDark: (value: boolean) => {
      if (dark === value) return
      dark = value
      // Pele colours are CSS variables resolved from the DOM; a re-render keeps
      // the live SVG and future exports on the same theme.
      void render()
    },
    setMaxLen: (n: number) => {
      if (!Number.isFinite(n)) return
      const next = Math.min(60, Math.max(8, Math.round(n)))
      if (next === maxLen) return
      maxLen = next
      void render()
    },
    exportSvg: () => {
      const svg = stage.querySelector('svg') as SVGSVGElement | null
      return svg ? svgToString(svg) : lastSvg
    },
    getSvgElement: () => stage.querySelector('svg') as SVGSVGElement | null,
    nodeCount: () => countNodes(root),
    destroy: () => {
      destroyed = true
      renderSeq++
      viewport.removeEventListener('wheel', onWheel)
      viewport.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      ro?.disconnect()
      viewport.remove()
      container.classList.remove('mm-container')
    }
  }
}
