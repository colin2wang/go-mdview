/**
 * Unified entry point for render libraries: all npm dependencies imported as
 * ESM and bundled by Vite into dist/assets. Large libraries use dynamic
 * imports for on-demand loading; failures are not cached so the next access
 * retries. The highlight.js themes are installed as one style node and
 * switched by the data-theme attribute.
 */
import githubLightCss from 'highlight.js/styles/github.css?raw'
import githubDarkCss from 'highlight.js/styles/github-dark.css?raw'

const loaded = new Map<string, Promise<any>>()

function once<T>(key: string, factory: () => Promise<T>): Promise<T> {
  let p = loaded.get(key) as Promise<T> | undefined
  if (!p) {
    p = factory().catch((e) => {
      loaded.delete(key)
      throw e
    })
    loaded.set(key, p)
  }
  return p
}

// ---------- highlight.js ----------
export function ensureHljs(): Promise<any> {
  return once('hljs', async () => {
    const mod = await import('highlight.js/lib/common')
    return mod.default
  })
}

/** Code highlighting (highlights when hljs is available, plain escaping otherwise). */
export async function highlightCode(code: string, lang: string): Promise<string> {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  try {
    const hljs = await ensureHljs()
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
    }
    if (lang) return esc(code)
    return esc(code)
  } catch {
    return esc(code)
  }
}

// ---------- marked ----------
/** Returns a fresh instance per render, avoiding cross-call accumulation via marked.use(). */
export async function freshMarked(): Promise<any> {
  const { Marked } = await once('marked', () => import('marked'))
  return new Marked()
}

// ---------- KaTeX ----------
interface KatexBundle {
  katex: any
  renderMathInElement: (el: Element, options?: Record<string, any>) => void
}

export function ensureKatex(): Promise<KatexBundle> {
  return once('katex', async () => {
    await import('katex/dist/katex.min.css')
    const [katexMod, autoRenderMod] = await Promise.all([
      import('katex'),
      import('katex/contrib/auto-render')
    ])
    return { katex: katexMod.default, renderMathInElement: autoRenderMod.default }
  })
}

export function maybeMath(html: string): boolean {
  return /\$[^$\n]+\$|\\\(|\\\[|\$\$/.test(html)
}

// ---------- Mermaid ----------
/** Mermaid.js v11's ESM entry is a default export. */
export function ensureMermaid(): Promise<any> {
  return once('mermaid', async () => {
    const mod = await import('mermaid')
    return mod.default
  })
}

// ---------- Pele ----------
/** Pele's ESM entry has only the named export render, no default. */
export function ensurePele(): Promise<any> {
  return once('pele', async () => {
    const mod = await import('pele')
    if (typeof mod.render !== 'function') throw new Error('pele unavailable')
    return mod
  })
}

// ---------- highlight.js dual theme ----------
// Both theme files are bundled once and installed as a single style node; the
// dark rules are scoped under [data-theme='dark'] so switching themes is pure
// CSS (the attribute on <html>) with no re-injection on theme change.
/** Prefixes every selector of a flat hljs theme file with the dark scope. */
function scopeDark(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([^{}]+)\{([^{}]*)\}/g, (_m, sel: string, body: string) => {
      const scoped = sel
        .split(',')
        .map((s) => `[data-theme='dark'] ${s.trim()}`)
        .join(', ')
      return `${scoped}{${body}}`
    })
}

/** Installs the merged hljs theme once; theme switching is driven by the data-theme attribute. */
export function setHljsTheme(_theme?: string): void {
  if (document.getElementById('mdv-hljs')) return
  const style = document.createElement('style')
  style.id = 'mdv-hljs'
  style.textContent = githubLightCss + '\n' + scopeDark(githubDarkCss)
  document.head.appendChild(style)
}
