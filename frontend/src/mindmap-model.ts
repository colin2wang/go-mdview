/**
 * mindmap-model.ts — Markdown → mind map tree → Mermaid mindmap text.
 *
 * This is the only parsing layer used by the mind-map view: it turns headings
 * (`#`~`######`) and `>` blockquote notes into a pure tree, then serialises
 * that tree into Mermaid `mindmap` syntax for the shared Pele render pipeline.
 * Layout/drawing/interaction live in mindmap.ts (Pele adapter), not here.
 */
import { t } from './i18n'

export interface MindNode {
  id: string
  title: string
  /** `>` quote lines following the heading. */
  notes: string[]
  depth: number // root = 0
  parent: MindNode | null
  children: MindNode[]
}

export interface MindmapTextOptions {
  /** Keep note lines as extra label lines. Default true. */
  showNotes?: boolean
  /** Only include nodes whose depth <= maxDepth (collapse to N levels). */
  maxDepth?: number
  /** Hard-wrap label lines at this many characters (mmMaxLen). 0 = no wrap. */
  maxLen?: number
}

let uid = 0
function mkNode(title: string, depth: number, parent: MindNode | null): MindNode {
  return { id: 'n' + uid++, title, notes: [], depth, parent, children: [] }
}

/** Parses headings (fence-aware) and `>` notes into a tree. */
export function parseMarkdown(markdown: string): MindNode {
  uid = 0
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
      continue // `#` inside fenced code is not a heading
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
    const q = /^>\s?(.*)$/.exec(line)
    if (q) {
      const note = q[1].trim()
      if (note) current.notes.push(note)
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

/** Counts every node in the tree (including collapsed ones). */
export function countNodes(root: MindNode): number {
  return 1 + root.children.reduce((sum, c) => sum + countNodes(c), 0)
}

/** Escapes one label line for a quoted Mermaid mindmap node label. */
function escapeLabel(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Wraps a line at `max` characters, hard-splitting unbreakable words. */
function wrapLine(text: string, max: number): string[] {
  if (max <= 0 || text.length <= max) return [text]
  const out: string[] = []
  let rest = text
  while (rest.length > max) {
    let cut = rest.lastIndexOf(' ', max)
    if (cut < Math.max(1, max - Math.floor(max / 3))) cut = max // hard-split long words
    out.push(rest.slice(0, cut).trimEnd())
    rest = rest.slice(cut).trimStart()
  }
  if (rest) out.push(rest)
  return out.length ? out : ['']
}

/**
 * Serialises the tree to Mermaid `mindmap` text.
 * Every label uses `id["..."]` so parentheses/brackets in headings cannot be
 * parsed as shape markers; `\n` (literal backslash+n) becomes a `<tspan>` line
 * break in Pele. Notes are appended as `·`-prefixed label lines.
 */
export function toMermaidMindmap(root: MindNode, opts: MindmapTextOptions = {}): string {
  const maxLen = Math.max(0, Math.floor(opts.maxLen ?? 0))
  const showNotes = opts.showNotes !== false
  const maxDepth = opts.maxDepth ?? Infinity
  const lines = ['mindmap']
  const walk = (n: MindNode, depth: number): void => {
    if (depth > maxDepth) return
    const labelLines = wrapLine(n.title, maxLen)
    if (showNotes) {
      for (const note of n.notes) labelLines.push(...wrapLine('· ' + note, maxLen))
    }
    const label = labelLines.map(escapeLabel).join('\\n')
    lines.push(`${'  '.repeat(depth + 1)}${n.id}["${label}"]`)
    for (const c of n.children) walk(c, depth + 1)
  }
  walk(root, 0)
  return lines.join('\n')
}
