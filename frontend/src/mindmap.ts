/* =====================================================================
 * mindmap.ts — Markdown → XMind-style mind map (zero dependencies, single file)
 *   • Parses # ~ ###### heading levels; > blockquotes become node notes
 *   • Left/right balanced layout + Bezier organic edges + four node styles
 *   • Browser: wheel zoom / drag / click to collapse / export SVG, PNG
 *   • Light/dark themes: text and pale fills follow the theme
 * Pure rendering and interaction layer; toolbar buttons live in MindMap.vue.
 * ===================================================================== */
import { t } from './i18n'

/* ---------------- Types ---------------- */
export interface MindNode {
  id: string
  title: string
  notes: string[] // > quote content
  depth: number // root=0, ##=1, ###=2, ####=3 ...
  parent: MindNode | null
  children: MindNode[]
  collapsed: boolean
  color: string // branch color
  side: 0 | 1 | -1 // 0=unassigned 1=right -1=left
  /* layout result */
  x: number
  y: number
  w: number
  h: number
  extent: number // vertical height occupied by the subtree
  wex: number // horizontal width occupied by the subtree (tree-down layout)
  titleLines: string[]
  noteLines: string[]
}
export interface MindMapController {
  fit(): void
  zoomIn(): void
  zoomOut(): void
  toggleNotes(): boolean
  collapseTo(level: number): void
  expandAll(): void
  load(markdown: string): void
  setDark(dark: boolean): void
  /** Switches the edge line style (no layout recompute). */
  setEdgeStyle(s: MmEdgeStyle): void
  /** Switches the branch color theme (no layout recompute). */
  setTheme(th: MmTheme): void
  /** Switches the layout engine and re-lays out with fit(). */
  setLayout(l: MmLayout): void
  /** Updates the per-line max character count (mmMaxLen setting) and re-lays out. */
  setMaxLen(n: number): void
  /** Exports as a standalone SVG document string (with background rectangle). */
  exportSvg(): string
  nodeCount(): number
  /** Releases window-level listeners and the ResizeObserver (call on component unmount). */
  destroy(): void
}
/* ---------------- Style variants ---------------- */
export type MmEdgeStyle = 'curve' | 'elbow' | 'straight' | 'sharp'
export type MmTheme = 'rainbow' | 'mono' | 'pastel' | 'gray'
export type MmLayout = 'balanced' | 'right' | 'tree-down' | 'outline'
/* ---------------- Configuration ---------------- */
const CFG = {
  font: `"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", sans-serif`,
  palette: ['#4F6DF5', '#00A8A8', '#E8574F', '#F59E0B', '#8B5CF6',
    '#EC4899', '#22A55B', '#0EA5E9', '#D97706', '#64748B'],
  hGapRoot: 76, // horizontal gap root → level-1 branches
  hGap: 38, // horizontal gap between other levels
  vGapBranch: 28, // vertical gap between level-1 branches
  vGap: 10, // vertical gap between other siblings
  strokeW: [3.4, 2.2, 1.6, 1.2], // edge width (by parent depth)
  style: [ // per-depth structural style (colors resolved at render time)
    /* 0 root      */ { size: 20, weight: 700, maxW: 400, padX: 26, padY: 18, lh: 30, noteSize: 11.5, noteLh: 17 },
    /* 1 branch    */ { size: 15, weight: 700, maxW: 240, padX: 15, padY: 10, lh: 21, noteSize: 11, noteLh: 15 },
    /* 2 level 2   */ { size: 13.5, weight: 600, maxW: 190, padX: 12, padY: 8, lh: 19, noteSize: 11, noteLh: 15 },
    /* 3 level 3   */ { size: 12.5, weight: 600, maxW: 170, padX: 5, padY: 4, lh: 17, noteSize: 10.5, noteLh: 14 },
    /* ≥4          */ { size: 12, weight: 400, maxW: 155, padX: 5, padY: 4, lh: 16, noteSize: 10.5, noteLh: 14 },
  ],
}
const styleOf = (d: number) => CFG.style[Math.min(d, CFG.style.length - 1)]
const r = (v: number): number => Math.round(v * 10) / 10
const DEFS = `
  <linearGradient id="mmRoot" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#6366F1"/><stop offset="1" stop-color="#4338CA"/>
  </linearGradient>
  <filter id="mmShadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#1E1B4B" flood-opacity="0.25"/>
  </filter>
  <filter id="mmShadowSm" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#0F172A" flood-opacity="0.16"/>
  </filter>`
/* ---------------- Theme colors ---------------- */
const COL_LIGHT = ['#ffffff', '#ffffff', '#1f2937', '#334155', '#64748b']
const NOTE_LIGHT = ['#c7d2fe', 'rgba(255,255,255,.88)', '#64748b', '#94a3b8', '#a3adb8']
const COL_DARK = ['#ffffff', '#ffffff', '#e5e7eb', '#cbd5e1', '#94a3b8']
const NOTE_DARK = ['#c7d2fe', 'rgba(255,255,255,.9)', '#94a3b8', '#64748b', '#475569']
const textColor = (d: number, dark: boolean) => (dark ? COL_DARK : COL_LIGHT)[Math.min(d, 4)]
const noteColor = (d: number, dark: boolean) => (dark ? NOTE_DARK : NOTE_LIGHT)[Math.min(d, 4)]
const FILL_OPACITY = (dark: boolean) => (dark ? 0.2 : 0.12)
const BG_COLOR = (dark: boolean) => (dark ? '#0f172a' : '#ffffff')
/* ---------------- Edge / theme / layout state ----------------
 * Module-level like MAX_CHARS; reset on every createMindMap call. */
let EDGE_STYLE: MmEdgeStyle = 'curve'
let MM_THEME: MmTheme = 'rainbow'
let MM_LAYOUT: MmLayout = 'balanced'
/** Branch color palettes per color theme, indexed by level-1 branch order. */
const THEMES: Record<MmTheme, string[]> = {
  rainbow: CFG.palette,
  mono: ['#2563EB', '#3B82F6', '#60A5FA', '#1D4ED8', '#93C5FD', '#4F6DF5', '#38BDF8', '#6366F1', '#7C8CF8', '#64748B'],
  pastel: ['#F9A8D4', '#FCD34D', '#A7F3D0', '#93C5FD', '#C4B5FD', '#FCA5A5', '#99F6E4', '#FDBA74', '#D8B4FE', '#A3E635'],
  gray: ['#334155', '#475569', '#64748B', '#94A3B8', '#1E293B', '#6B7280', '#9CA3AF', '#4B5563', '#374151', '#111827']
}
const activePalette = (): string[] => THEMES[MM_THEME]
const VALID_EDGE = new Set<MmEdgeStyle>(['curve', 'elbow', 'straight', 'sharp'])
const VALID_THEME = new Set<MmTheme>(['rainbow', 'mono', 'pastel', 'gray'])
const VALID_LAYOUT = new Set<MmLayout>(['balanced', 'right', 'tree-down', 'outline'])
/* ---------------- Text measurement and wrapping ---------------- */
const CJK_RE = /[⺀-⻿一-鿿぀-ヿ㄰-ㆿ㐀-䶿가-힯豈-﫿ぁ-んァ-ヶ　-〿＀-￯]/
const isCJK = (ch: string) => CJK_RE.test(ch)
class Ruler {
  private ctx: CanvasRenderingContext2D | null = null
  constructor() {
    try {
      if (typeof document !== 'undefined')
        this.ctx = document.createElement('canvas').getContext('2d')
    } catch {
      /* ignore */
    }
  }
  width(text: string, size: number, weight = 400): number {
    if (this.ctx) {
      this.ctx.font = `${weight} ${size}px ${CFG.font}`
      return this.ctx.measureText(text).width
    }
    let w = 0 // heuristic estimate when canvas is unavailable
    for (const ch of text) w += isCJK(ch) ? size : size * 0.55
    return w
  }
}
const ruler = new Ruler()
/** Per-line max characters for nodes/notes; unbreakable words beyond it (NEW/RUNNABLE/BLOCKED/…) hard-wrap.
 *  Driven by the mmMaxLen setting, reset on every createMindMap(opts.maxLen) —
 *  it must be rewritten even when no maxLen is passed, otherwise the previous
 *  instance's value leaks into instances without maxLen. */
const DEFAULT_MAX_CHARS = 20
let MAX_CHARS = DEFAULT_MAX_CHARS
/** Word wrap: CJK breaks per character, latin per word, words beyond MAX_CHARS characters hard-wrap */
function wrapText(text: string, maxW: number, size: number, weight: number): string[] {
  const lines: string[] = []
  let line = '', lw = 0, word = '', wordW = 0
  const flushWord = () => {
    if (!word) return
    if (line && lw + wordW > maxW) {
      lines.push(line.trimEnd())
      line = ''
      lw = 0
    }
    line += word
    lw += wordW
    word = ''
    wordW = 0
  }
  for (const ch of text) {
    if (isCJK(ch)) {
      flushWord()
      const cw = ruler.width(ch, size, weight)
      if (line && lw + cw > maxW) {
        lines.push(line.trimEnd())
        line = ''
        lw = 0
      }
      line += ch
      lw += cw
    } else if (/\s/.test(ch)) {
      flushWord()
      const sw = ruler.width(' ', size, weight)
      if (line && lw + sw <= maxW) {
        line += ' '
        lw += sw
      }
    } else {
      const cw = ruler.width(ch, size, weight)
      const fitsNow = line ? lw + wordW + cw <= maxW : wordW + cw <= maxW
      if (word.length + 1 > MAX_CHARS || !fitsNow) flushWord()
      word += ch
      wordW += cw
    }
  }
  flushWord()
  if (line) lines.push(line.trimEnd())
  return lines.length ? lines : ['']
}
/* ---------------- Markdown parsing ---------------- */
let __uid = 0
function mkNode(title: string, depth: number, parent: MindNode | null): MindNode {
  return {
    id: 'n' + __uid++,
    title,
    notes: [],
    depth,
    parent,
    children: [],
    collapsed: false,
    color: CFG.palette[0],
    side: 0,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    extent: 0,
    wex: 0,
    titleLines: [],
    noteLines: [],
  }
}
export function parseMarkdown(markdown: string): MindNode {
  const root = mkNode(t('mm.untitled'), 0, null)
  const stack: MindNode[] = [root]
  let current: MindNode = root
  let rootFilled = false
  let inFence = false
  let fenceMark = ''
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd()
    const fm = /^\s*(```|~~~)/.exec(line)
    if (fm) {
      if (!inFence) {
        inFence = true
        fenceMark = fm[1]
      } else if (line.trim().startsWith(fenceMark)) {
        inFence = false
      }
      continue // # comments inside fenced code are not headings
    }
    if (inFence) continue
    const h = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (h) {
      const depth = h[1].length - 1 // # → 0
      if (depth === 0 && !rootFilled) {
        root.title = h[2]
        rootFilled = true
        current = root
        continue
      }
      const node = mkNode(h[2], depth, null)
      while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop()
      const parent = stack[stack.length - 1]
      node.parent = parent
      parent.children.push(node)
      stack.push(node)
      current = node
      continue
    }
    const q = /^>\s?(.*)$/.exec(line) // > quote → note of the current node
    if (q) {
      const t = q[1].trim()
      if (t) current.notes.push(t)
    }
  }
  if (!rootFilled && root.children.length === 1 && !root.notes.length) {
    const real = root.children[0]
    real.parent = null
    fixDepths(real, 0)
    return real
  }
  fixDepths(root, 0)
  return root
}
function fixDepths(n: MindNode, d: number): void {
  n.depth = d
  n.children.forEach((c) => fixDepths(c, d + 1))
}
/* ---------------- Layout ---------------- */
function measureNode(n: MindNode, showNotes: boolean): void {
  const st = styleOf(n.depth)
  n.titleLines = wrapText(n.title, st.maxW, st.size, st.weight)
  n.noteLines = showNotes && n.notes.length
    ? wrapText(n.notes.filter(Boolean).join(' · '), st.maxW, st.noteSize, 400)
    : []
  let textW = 0
  for (const l of n.titleLines) textW = Math.max(textW, ruler.width(l, st.size, st.weight))
  for (const l of n.noteLines) textW = Math.max(textW, ruler.width(l, st.noteSize, 400))
  const bodyH =
    n.titleLines.length * st.lh +
    (n.noteLines.length ? 4 + n.noteLines.length * st.noteLh : 0)
  n.w = Math.ceil(textW + st.padX * 2)
  n.h = Math.ceil(bodyH + st.padY * 2)
}
function extentOf(n: MindNode): number {
  if (n.collapsed || n.children.length === 0) {
    n.extent = n.h
    return n.h
  }
  let sum = 0
  for (const c of n.children) sum += extentOf(c)
  const gap = n.depth === 0 ? CFG.vGapBranch : CFG.vGap
  n.extent = Math.max(n.h, sum + gap * (n.children.length - 1))
  return n.extent
}
function place(n: MindNode, leftX: number, side: 1 | -1, centerY: number): void {
  n.side = side
  n.x = leftX
  n.y = centerY - n.h / 2
  if (n.collapsed || n.children.length === 0) return
  const gap = n.depth === 0 ? CFG.vGapBranch : CFG.vGap
  const hgap = n.depth === 0 ? CFG.hGapRoot : CFG.hGap
  let top = centerY - n.extent / 2
  for (const c of n.children) {
    const cx = side === 1 ? n.x + n.w + hgap : n.x - hgap - c.w
    place(c, cx, side, top + c.extent / 2)
    top += c.extent + gap
  }
}
function paintChildren(n: MindNode, color: string): void {
  n.children.forEach((c) => {
    c.color = color
    paintChildren(c, color)
  })
}
function layoutTree(root: MindNode, showNotes: boolean): void {
  const measureAll = (n: MindNode) => {
    measureNode(n, showNotes)
    n.children.forEach(measureAll)
  }
  measureAll(root)
  // Level-1 branches: coloring + greedy left/right balancing (stable after first assignment to avoid jumps on collapse)
  let sumR = 0,
    sumL = 0
  for (let i = 0; i < root.children.length; i++) {
    const b = root.children[i]
    const pal = activePalette()
    b.color = pal[i % pal.length]
    paintChildren(b, b.color)
    if (MM_LAYOUT === 'tree-down') {
      extentW(b)
      continue
    }
    const e = extentOf(b)
    if (MM_LAYOUT === 'right' || MM_LAYOUT === 'outline') {
      b.side = 1
      continue
    }
    if (b.side === 0) {
      if (sumR <= sumL) {
        b.side = 1
        sumR += e + CFG.vGapBranch
      } else {
        b.side = -1
        sumL += e + CFG.vGapBranch
      }
    }
  }
  if (MM_LAYOUT === 'tree-down') {
    placeDown(root, 0, -root.h / 2)
    return
  }
  if (MM_LAYOUT === 'outline') {
    placeOutline(root, 0, 0)
    return
  }
  root.x = -root.w / 2
  root.y = -root.h / 2
  root.side = 1
  for (const side of [1, -1] as const) {
    const bs = root.children.filter((b) => b.side === side)
    if (!bs.length) continue
    const total = bs.reduce((a, b) => a + b.extent, 0) + CFG.vGapBranch * (bs.length - 1)
    let top = -total / 2
    for (const b of bs) {
      const x = side === 1 ? root.x + root.w + CFG.hGapRoot : root.x - CFG.hGapRoot - b.w
      place(b, x, side, top + b.extent / 2)
      top += b.extent + CFG.vGapBranch
    }
  }
}
/** Horizontal width occupied by the subtree, stored in n.wex (tree-down layout). */
function extentW(n: MindNode): number {
  if (n.collapsed || n.children.length === 0) {
    n.wex = n.w
    return n.w
  }
  let sum = 0
  for (const c of n.children) sum += extentW(c)
  const total = sum + CFG.hGap * (n.children.length - 1)
  n.wex = Math.max(n.w, total)
  return n.wex
}
/** Tree-down layout: root on top, children spread left→right below their parent. */
function placeDown(n: MindNode, cx: number, top: number): void {
  n.x = cx - n.w / 2
  n.y = top
  n.side = 1
  if (n.collapsed || n.children.length === 0) return
  const gapY = n.depth === 0 ? CFG.hGapRoot : CFG.hGap
  let left = cx - n.wex / 2
  for (const c of n.children) {
    placeDown(c, left + c.wex / 2, top + n.h + gapY)
    left += c.wex + CFG.hGap
  }
}
/** Outline layout: indented list, every child one indent step right of and below its parent. */
function placeOutline(n: MindNode, indentX: number, top: number): number {
  n.x = indentX
  n.y = top
  n.side = 1
  let bottom = top + n.h + CFG.vGap
  if (n.collapsed || n.children.length === 0) return bottom
  const step = n.depth === 0 ? CFG.hGapRoot : CFG.hGap
  for (const c of n.children) bottom = placeOutline(c, indentX + step, bottom)
  return bottom
}
function treeBounds(root: MindNode) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  const walk = (n: MindNode) => {
    minX = Math.min(minX, n.x)
    minY = Math.min(minY, n.y)
    maxX = Math.max(maxX, n.x + n.w)
    maxY = Math.max(maxY, n.y + n.h)
    if (!n.collapsed) n.children.forEach(walk)
  }
  walk(root)
  return { minX, minY, w: maxX - minX, h: maxY - minY }
}
/* ---------------- SVG rendering ---------------- */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c])
/**
 * Builds the edge path between a parent anchor and a child anchor in the
 * current edge style. `vertical` selects top/bottom anchors (tree-down layout),
 * otherwise left/right anchors.
 */
function edgeD(sx: number, sy: number, ex: number, ey: number, dir: 1 | -1, vertical: boolean): string {
  if (EDGE_STYLE === 'straight') return `M ${r(sx)} ${r(sy)} L ${r(ex)} ${r(ey)}`
  if (EDGE_STYLE === 'sharp') {
    const mx = (sx + ex) / 2
    const my = (sy + ey) / 2
    return vertical
      ? `M ${r(sx)} ${r(sy)} L ${r(sx)} ${r(my)} L ${r(ex)} ${r(my)} L ${r(ex)} ${r(ey)}`
      : `M ${r(sx)} ${r(sy)} L ${r(mx)} ${r(sy)} L ${r(mx)} ${r(ey)} L ${r(ex)} ${r(ey)}`
  }
  if (EDGE_STYLE === 'elbow') {
    const k = 10
    if (vertical) {
      const my = (sy + ey) / 2
      const kk = Math.min(k, Math.abs(ey - sy) / 2, Math.abs(ex - sx) / 2)
      const dx = Math.sign(ex - sx) * kk
      const dy = Math.sign(ey - my) * kk
      return `M ${r(sx)} ${r(sy)} L ${r(sx)} ${r(my - dy)} Q ${r(sx)} ${r(my)} ${r(sx + dx)} ${r(my)} L ${r(ex - dx)} ${r(my)} Q ${r(ex)} ${r(my)} ${r(ex)} ${r(my + dy)} L ${r(ex)} ${r(ey)}`
    }
    const mx = (sx + ex) / 2
    const kk = Math.min(k, Math.abs(ex - sx) / 2, Math.abs(ey - sy) / 2)
    const dy = Math.sign(ey - sy) * kk
    const dx = Math.sign(ex - mx) * kk
    return `M ${r(sx)} ${r(sy)} L ${r(mx - dx)} ${r(sy)} Q ${r(mx)} ${r(sy)} ${r(mx)} ${r(sy + dy)} L ${r(mx)} ${r(ey - dy)} Q ${r(mx)} ${r(ey)} ${r(mx + dx)} ${r(ey)} L ${r(ex)} ${r(ey)}`
  }
  // curve (default)
  if (vertical) {
    const k = Math.min(Math.abs(ey - sy) * 0.55, 70)
    return `M ${r(sx)} ${r(sy)} C ${r(sx)} ${r(sy + k)} ${r(ex)} ${r(ey - k)} ${r(ex)} ${r(ey)}`
  }
  const k = Math.min(Math.abs(ex - sx) * 0.55, 70)
  return dir === 1
    ? `M ${r(sx)} ${r(sy)} C ${r(sx + k)} ${r(sy)} ${r(ex - k)} ${r(ey)} ${r(ex)} ${r(ey)}`
    : `M ${r(sx)} ${r(sy)} C ${r(sx - k)} ${r(sy)} ${r(ex + k)} ${r(ey)} ${r(ex)} ${r(ey)}`
}
function collectEdges(n: MindNode, out: string[]): void {
  if (n.collapsed) return
  const down = MM_LAYOUT === 'tree-down'
  const outline = MM_LAYOUT === 'outline'
  for (const c of n.children) {
    const dir = c.side === -1 ? -1 : 1
    const sx = outline ? n.x : down ? n.x + n.w / 2 : dir === 1 ? n.x + n.w : n.x
    const sy = outline ? n.y + n.h : down ? n.y + n.h : n.y + n.h / 2
    const ex = outline ? c.x : down ? c.x + c.w / 2 : dir === 1 ? c.x : c.x + c.w
    const ey = outline ? c.y + c.h / 2 : down ? c.y : c.y + c.h / 2
    const w = CFG.strokeW[Math.min(n.depth, CFG.strokeW.length - 1)]
    out.push(
      `<path d="${edgeD(sx, sy, ex, ey, dir as 1 | -1, down || outline)}" fill="none" stroke="${c.color}" stroke-width="${w}" stroke-linecap="round"/>`
    )
    collectEdges(c, out)
  }
}
function nodeSvg(n: MindNode, dark: boolean): string {
  const st = styleOf(n.depth)
  const clickable = n.children.length > 0
  const s: string[] = []
  s.push(`<g class="mm-node${clickable ? ' mm-clickable' : ''}" data-id="${n.id}">`)
  if (clickable) s.push(`<title>${esc(n.title)} · ${t(n.collapsed ? 'mm.clickExpand' : 'mm.clickCollapse')}</title>`)
  const x = r(n.x),
    y = r(n.y),
    w = r(n.w),
    h = r(n.h)
  if (n.depth === 0) {
    s.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r(
        Math.min(30, n.h / 2)
      )}" fill="url(#mmRoot)" filter="url(#mmShadow)"/>`
    )
  } else if (n.depth === 1) {
    s.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${n.color}" filter="url(#mmShadowSm)"/>`
    )
  } else if (n.depth === 2) {
    s.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${n.color}" fill-opacity="${FILL_OPACITY(
        dark
      )}" stroke="${n.color}" stroke-opacity="0.45"/>`
    )
  } else {
    s.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"/>`)
  }
  const centered = n.depth <= 1
  const tx = centered ? n.x + n.w / 2 : n.x + st.padX
  const anchor = centered ? 'middle' : 'start'
  for (let i = 0; i < n.titleLines.length; i++) {
    const by = n.y + st.padY + i * st.lh + st.lh / 2 + st.size * 0.35
    s.push(
      `<text x="${r(tx)}" y="${r(by)}" text-anchor="${anchor}" font-size="${st.size}" font-weight="${st.weight}" fill="${textColor(
        n.depth,
        dark
      )}">${esc(n.titleLines[i])}</text>`
    )
  }
  if (n.noteLines.length) {
    const top = n.y + st.padY + n.titleLines.length * st.lh + 4
    for (let j = 0; j < n.noteLines.length; j++) {
      const by = top + j * st.noteLh + st.noteLh / 2 + st.noteSize * 0.35
      s.push(
        `<text x="${r(tx)}" y="${r(by)}" text-anchor="${anchor}" font-size="${st.noteSize}" fill="${noteColor(
          n.depth,
          dark
        )}">${esc(n.noteLines[j])}</text>`
      )
    }
  }
  if (n.depth === 3) {
    let tw = 0
    for (const l of n.titleLines) tw = Math.max(tw, ruler.width(l, st.size, st.weight))
    if (tw > 0) {
      const uy = n.y + st.padY + n.titleLines.length * st.lh - 2.5
      s.push(
        `<line x1="${r(n.x + st.padX)}" y1="${r(uy)}" x2="${r(
          n.x + st.padX + tw
        )}" y2="${r(uy)}" stroke="${n.color}" stroke-opacity="0.6" stroke-width="1.6" stroke-linecap="round"/>`
      )
    }
  }
  if (clickable && (n.collapsed || n.depth <= 1)) {
    let bx: number,
      byy: number
    if (n.depth === 0) {
      bx = n.x + n.w / 2
      byy = n.y + n.h + 15
    } else {
      bx = n.side === 1 ? n.x + n.w + 11 : n.x - 11
      byy = n.y + n.h / 2
    }
    const isCount = n.collapsed && n.children.length <= 9
    const label = n.collapsed ? (isCount ? `+${n.children.length}` : '+') : '−'
    s.push(
      `<circle cx="${r(bx)}" cy="${r(byy)}" r="9" fill="#fff" stroke="${n.color}" stroke-width="1.5"/>` +
        `<text x="${r(bx)}" y="${r(byy + 3.5)}" text-anchor="middle" font-size="${
          isCount ? 9.5 : 13
        }" font-weight="700" fill="${n.color}">${label}</text>`
    )
  }
  s.push('</g>')
  return s.join('')
}
function collectNodes(n: MindNode, out: string[], dark: boolean): void {
  out.push(nodeSvg(n, dark))
  if (!n.collapsed) n.children.forEach((c) => collectNodes(c, out, dark))
}
function partsOf(root: MindNode, showNotes: boolean, dark: boolean) {
  layoutTree(root, showNotes)
  const edges: string[] = [],
    nodes: string[] = []
  collectEdges(root, edges)
  collectNodes(root, nodes, dark)
  return { edges, nodes }
}
/** Builds a standalone SVG document string (with background, usable for export / PNG conversion). */
export function renderSvgDocument(root: MindNode, showNotes = true, dark = false): string {
  const { edges, nodes } = partsOf(root, showNotes, dark)
  const b = treeBounds(root)
  const pad = 48
  const vw = r(b.w + pad * 2),
    vh = r(b.h + pad * 2)
  const x0 = r(b.minX - pad),
    y0 = r(b.minY - pad)
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${x0} ${y0} ${vw} ${vh}" font-family="${CFG.font.replace(
    /"/g,
    "'"
  )}">
<defs>${DEFS}</defs>
<rect x="${x0}" y="${y0}" width="${vw}" height="${vh}" fill="${BG_COLOR(dark)}"/>
${edges.join('')}${nodes.join('')}
</svg>`
}
/* ---------------- Browser interactive version ---------------- */
function walkAll(n: MindNode, fn: (n: MindNode) => void): void {
  fn(n)
  n.children.forEach((c) => walkAll(c, fn))
}
function findNode(root: MindNode, id: string): MindNode | null {
  let res: MindNode | null = null
  walkAll(root, (n) => {
    if (n.id === id) res = n
  })
  return res
}
function countNodes(n: MindNode): number {
  let c = 1
  n.children.forEach((ch) => (c += countNodes(ch)))
  return c
}
/**
 * Mounts the mind map inside container. The toolbar is implemented externally
 * (MindMap.vue) through the returned methods. dark controls the palette;
 * load() re-parses the document; setDark() re-renders after a theme switch.
 */
export function createMindMap(
  container: HTMLElement,
  markdown: string,
  opts: {
    dark?: boolean
    maxLen?: number
    edge?: MmEdgeStyle
    theme?: MmTheme
    layout?: MmLayout
  } = {}
): MindMapController {
  container.classList.add('mm-container')
  if (opts.maxLen && opts.maxLen >= 8) MAX_CHARS = Math.min(opts.maxLen, 60)
  else MAX_CHARS = DEFAULT_MAX_CHARS // explicit reset: never inherit the previous instance's maxLen
  EDGE_STYLE = VALID_EDGE.has(opts.edge ?? 'curve') ? (opts.edge as MmEdgeStyle) : 'curve'
  MM_THEME = VALID_THEME.has(opts.theme ?? 'rainbow') ? (opts.theme as MmTheme) : 'rainbow'
  MM_LAYOUT = VALID_LAYOUT.has(opts.layout ?? 'balanced') ? (opts.layout as MmLayout) : 'balanced'
  __uid = 0 // ids only need to be unique within the instance; one map instance per window, so reset deterministically
  let root = parseMarkdown(markdown)
  let DARK = !!opts.dark
  let showNotes = true
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'mm-svg')
  container.appendChild(svg)
  svg.innerHTML = `<defs>${DEFS}</defs><g class="mm-content"></g>`
  const content = svg.querySelector('.mm-content') as SVGGElement
  content.setAttribute('font-family', CFG.font)
  const view = { x: 0, y: 0, k: 1 }
  const apply = () =>
    content.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`)
  function draw(): void {
    const { edges, nodes } = partsOf(root, showNotes, DARK)
    content.innerHTML = edges.join('') + nodes.join('')
    apply()
  }
  function fit(): void {
    const b = treeBounds(root)
    const rect = svg.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const k = Math.min(rect.width / (b.w + 80), rect.height / (b.h + 80), 1.25)
    view.k = k
    view.x = rect.width / 2 - k * (b.minX + b.w / 2)
    view.y = rect.height / 2 - k * (b.minY + b.h / 2)
    apply()
  }
  function zoomBy(f: number): void {
    const rect = svg.getBoundingClientRect()
    const cx = rect.width / 2,
      cy = rect.height / 2
    const k = Math.min(4, Math.max(0.05, view.k * f))
    view.x = cx - (cx - view.x) * (k / view.k)
    view.y = cy - (cy - view.y) * (k / view.k)
    view.k = k
    apply()
  }
  svg.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const px = e.clientX - rect.left,
        py = e.clientY - rect.top
      const k = Math.min(4, Math.max(0.05, view.k * Math.exp(-e.deltaY * 0.0013)))
      view.x = px - (px - view.x) * (k / view.k)
      view.y = py - (py - view.y) * (k / view.k)
      view.k = k
      apply()
    },
    { passive: false }
  )
  const drag = { on: false, sx: 0, sy: 0, dist: 0 }
  svg.addEventListener('pointerdown', (e: PointerEvent) => {
    drag.on = true
    drag.sx = e.clientX
    drag.sy = e.clientY
    drag.dist = 0
  })
  const onMove = (e: PointerEvent) => {
    if (!drag.on) return
    const dx = e.clientX - drag.sx,
      dy = e.clientY - drag.sy
    drag.dist += Math.abs(dx) + Math.abs(dy)
    view.x += dx
    view.y += dy
    drag.sx = e.clientX
    drag.sy = e.clientY
    apply()
  }
  window.addEventListener('pointermove', onMove)
  const onUp = (e: PointerEvent) => {
    if (!drag.on) return
    drag.on = false
    if (drag.dist < 6) {
      const el = (e.target as Element | null)?.closest('[data-id]')
      if (el) {
        const n = findNode(root, el.getAttribute('data-id') as string)
        if (n && n.children.length) {
          n.collapsed = !n.collapsed
          draw()
        }
      }
    }
  }
  window.addEventListener('pointerup', onUp)
  // Fit only after the container first reports a non-zero size: flex layout may still be settling at mount (fit exits early at zero height)
  let sized = false
  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const rect = svg.getBoundingClientRect()
          if (!sized && rect.width > 0 && rect.height > 0) {
            sized = true
            fit()
          }
        })
      : null
  ro?.observe(container)
  const cleanup = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    ro?.disconnect()
  }
  draw()
  requestAnimationFrame(fit)
  return {
    fit,
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    toggleNotes: () => {
      showNotes = !showNotes
      draw()
      return showNotes
    },
    collapseTo: (lv: number) => {
      walkAll(root, (n) => {
        n.collapsed = n.depth >= lv && n.children.length > 0
      })
      draw()
    },
    expandAll: () => {
      walkAll(root, (n) => {
        n.collapsed = false
      })
      draw()
    },
    load: (md: string) => {
      root = parseMarkdown(md)
      draw()
      fit()
    },
    setDark: (dark: boolean) => {
      DARK = dark
      draw()
    },
    setEdgeStyle: (s: MmEdgeStyle) => {
      if (!VALID_EDGE.has(s)) return
      EDGE_STYLE = s
      draw()
    },
    setTheme: (th: MmTheme) => {
      if (!VALID_THEME.has(th)) return
      MM_THEME = th
      draw()
    },
    setLayout: (l: MmLayout) => {
      if (!VALID_LAYOUT.has(l)) return
      MM_LAYOUT = l
      // Previous layouts may have pinned every level-1 branch to one side;
      // clear sides so balanced re-runs its left/right assignment.
      walkAll(root, (n) => {
        n.side = 0
      })
      draw()
      fit()
    },
    setMaxLen: (n: number) => {
      if (!Number.isFinite(n)) return
      MAX_CHARS = Math.min(60, Math.max(8, Math.round(n)))
      draw()
      fit()
    },
    exportSvg: () => renderSvgDocument(root, showNotes, DARK),
    nodeCount: () => countNodes(root),
    destroy: cleanup,
  }
}
