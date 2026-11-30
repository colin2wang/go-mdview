/**
 * mindmap-markmap.ts — @markmap/view-backed mind-map view.
 *
 * An alternative engine to the Pele adapter in mindmap.ts: markmap parses the
 * Markdown itself and owns folding (per-node, animated), zoom/pan and theme
 * tokens. This adapter exposes the same MindMapController surface so
 * MindMap.vue can switch engines from the settings dialog.
 */
import { parse } from '@markmap/parse'
import { Markmap, type ViewOptions } from '@markmap/view'
import { createClassicTheme, orgChartLayout, toSVGString, treeLayout, twoSidedLayout } from '@markmap/render'
import type { MindMapController, MindMapOptions } from './mindmap'
import { sanitizeMarkmapSvg } from './markdown'
import { countNodes, parseMarkdown } from './mindmap-model'

/** Branch palettes for Settings.mindmapTheme: rainbow keeps the default d3 palette. */
const THEME_COLORS: Record<string, string[] | undefined> = {
  rainbow: undefined,
  mono: ['#2563eb', '#1d4ed8', '#3b82f6', '#60a5fa', '#93c5fd', '#1e3a8a', '#bfdbfe', '#dbeafe'],
  pastel: ['#a5b4fc', '#99e5d9', '#fca5a5', '#fcd34d', '#c4b5fd', '#f9a8d4', '#86efac', '#7dd3fc'],
  gray: ['#334155', '#475569', '#64748b', '#94a3b8', '#a8b2bd', '#c2cad3', '#dde3ea', '#64748b']
}

/**
 * Settings.mindmapLayout (legacy self-drawn values) mapped onto markmap's
 * built-in layouts: balanced→two-sided, right→tree, tree-down/outline→org-chart.
 */
const LAYOUTS: Record<string, ViewOptions['layout']> = {
  balanced: twoSidedLayout,
  right: treeLayout,
  'tree-down': orgChartLayout,
  outline: orgChartLayout
}

export function createMarkmap(
  container: HTMLElement,
  markdown: string,
  opts: MindMapOptions = {}
): MindMapController {
  let dark = !!opts.dark
  let maxLen = typeof opts.maxLen === 'number' && opts.maxLen >= 8 ? Math.min(opts.maxLen, 60) : 20
  let showNotes = true
  let destroyed = false

  container.classList.add('mm-container')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('mm-markmap-svg')
  container.appendChild(svg)

  let theme = opts.theme ?? 'rainbow'
  let layoutName = opts.layout ?? 'balanced'
  const options: ViewOptions = {
    theme: createClassicTheme({ color: THEME_COLORS[theme] }),
    layout: LAYOUTS[layoutName],
    zoom: true,
    pan: true,
    colorScheme: dark ? 'dark' : 'light',
    // mind map max line length in chars → approximate wrap width in px
    wrapWidth: maxLen * 16,
    duration: 200
  }

  const buildTree = (md: string) => parseMarkdown(md)
  // markmap parses the Markdown itself (headings, lists, notes); the local
  // parseMarkdown tree is kept only for nodeCount parity with the Pele engine.
  let root = buildTree(markdown)
  let mm: Markmap | null = null
  try {
    mm = Markmap.create(svg, parse(markdown).root, options)
  } catch {
    // A broken parse leaves the canvas empty; the error surfaces in export/copy.
    mm = null
  }

  return {
    fit: () => mm?.fit(),
    zoomIn: () => mm?.zoomIn(),
    zoomOut: () => mm?.zoomOut(),
    toggleNotes: () => {
      showNotes = !showNotes
      // markmap shows notes as popovers per node; a global toggle can only hide.
      if (!showNotes) mm?.closeNotes()
      return showNotes
    },
    collapseTo: (level: number) => {
      // Same semantics as the Pele adapter: keep nodes with depth <= level.
      mm?.foldToLevel(Math.max(0, Math.floor(level)))
    },
    expandAll: () => {
      mm?.expandAll()
    },
    load: (md: string) => {
      root = buildTree(md)
      // setTree keeps fold state for ids that still exist across edits.
      mm?.setTree(parse(md).root)
    },
    setDark: (value: boolean) => {
      if (dark === value || !mm) return
      dark = value
      mm.setOptions({ ...mm.options, colorScheme: value ? 'dark' : 'light' })
    },
    setMaxLen: (n: number) => {
      if (!Number.isFinite(n) || !mm) return
      const next = Math.min(60, Math.max(8, Math.round(n)))
      if (next === maxLen) return
      maxLen = next
      mm.setOptions({ ...mm.options, wrapWidth: maxLen * 16 })
    },
    setTheme: (value: string) => {
      if (!mm || value === theme) return
      theme = value
      mm.setOptions({ ...mm.options, theme: createClassicTheme({ color: THEME_COLORS[value] }) })
    },
    setLayout: (value: string) => {
      if (!mm || value === layoutName || !LAYOUTS[value]) return
      layoutName = value
      mm.setOptions({ ...mm.options, layout: LAYOUTS[value] })
    },
    exportSvg: () => {
      if (!mm?.result) return ''
      // Same controlled outlet as Mermaid cards: keeps foreignObject text,
      // strips url()-bearing styles. markmap sanitizes node content itself
      // (hast-util-sanitize); this guards the document as a whole.
      return sanitizeMarkmapSvg(toSVGString(mm.result))
    },
    getSvgElement: () => (destroyed ? null : (svg.querySelector('svg') ?? svg)),
    nodeCount: () => countNodes(root),
    destroy: () => {
      destroyed = true
      mm?.destroy()
      mm = null
      svg.remove()
      container.classList.remove('mm-container')
    }
  }
}
