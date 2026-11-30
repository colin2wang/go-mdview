import { describe, expect, it } from 'vitest'
import createDOMPurify from 'dompurify'
import { JSDOM } from 'jsdom'
import mockSampleUrl from '../assets/mock-sample.svg'
import indexHtml from '../../index.html?raw'
import sanitizeConfig from '../sanitize-config.json'
import styleMdCss from '../style-md.css?raw'
import styleCss from '../style.css?raw'
import { CODE_MAX_CSS_VARS, defaultSettings } from '../types'
import { parseSettings } from '../api'
import { preprocess, resolveImgHref } from '../markdown'
import { parseMarkdown, toMermaidMindmap } from '../mindmap-model'
import { inlinePeleVars, svgToString, PELE_CSS_VARS } from '../svg-export'
import { countPreviewText, countStats } from '../stats'
import {
  BENIGN_CASES,
  BYPASS_CASES,
  DANGEROUS_SUBSTRINGS,
  HOSTILE_CASES,
  REMOTE_PATTERN_CASES
} from '../sanitize-cases.js'
import {
  createState,
  remoteAllowed,
  sanitizeWith,
  splitConfig,
  stripSvgExternalRefs
} from '../sanitize-common.js'
import { interpIn } from '../sync'

const parts = splitConfig(sanitizeConfig as Record<string, any>)
// In browser builds the dompurify default export is bound to window; in Node/Vitest it is a factory function.
const DOMPurify: any =
  typeof (createDOMPurify as any).sanitize === 'function'
    ? createDOMPurify
    : (createDOMPurify as any)(new JSDOM('').window)
const sanitize = (html: string): string =>
  sanitizeWith(DOMPurify, parts, html, createState(true, '', () => '', 'blocked'))

describe('preprocess', () => {
  it('摘除脚注定义、保留围栏里的 #', () => {
    const r = preprocess('# 标题 [^1]\n\n[^1]: 注释\n\n```sh\n# 不是标题\n```\n')
    expect(r.md).not.toContain('[^1]:')
    expect(r.md).toContain('# 不是标题')
    expect(r.footnotes).toHaveLength(1)
    expect(r.lineMap.length).toBeGreaterThan(0)
  })

  it('wiki 链接支持路径、锚点与别名，行内代码不参与改写', () => {
    const r = preprocess('[[folder/note#head|别名]] 与 `[[raw]]`\n')
    expect(r.md).toContain('data-wiki="folder/note"')
    expect(r.md).toContain('data-anchor="head"')
    expect(r.md).toContain('别名')
    expect(r.md).toContain('`[[raw]]`')
  })

  it('本地图片映射到 /mdimg 回放路由', () => {
    window._wails = {}
    try {
      expect(resolveImgHref('cover.png', 'D:/docs')).toMatch(/^\/mdimg\/[0-9a-f]+\/cover\.png$/)
    } finally {
      delete window._wails
    }
  })

  it('浏览器模式无回放路由时回退到内置示例图', () => {
    expect(resolveImgHref('cover.png', 'D:/docs')).toBe(mockSampleUrl)
  })
})

describe('parseSettings', () => {
  it('枚举字段非法时回退默认值，其余字段按类型收窄', () => {
    const parsed = parseSettings({
      ...defaultSettings,
      viewMode: 'bogus',
      fontSize: 'big',
      theme: 'dark',
      pinned: true
    })
    expect(parsed.viewMode).toBe('render')
    expect(parsed.fontSize).toBe(defaultSettings.fontSize)
    expect(parsed.theme).toBe('dark')
    expect(parsed.pinned).toBe(true)
  })

  it('非对象输入返回完整默认设置', () => {
    expect(parseSettings(null)).toEqual(defaultSettings)
    expect(parseSettings(42)).toEqual(defaultSettings)
  })
})

describe('mindmap', () => {
  it('围栏代码块里的 # 注释不生成节点', () => {
    const root = parseMarkdown('# 根\n\n```sh\n# 假节点\n```\n\n## 真节点\n')
    const labels = JSON.stringify(root, (key, value) => (key === 'parent' ? undefined : value))
    expect(labels).not.toContain('假节点')
    expect(labels).toContain('真节点')
  })

  it('标题树序列化为带引号与备注的 Mermaid mindmap 文本', () => {
    const root = parseMarkdown('# Root\n\n> a note\n\n## Child [x] (y)\n')
    const text = toMermaidMindmap(root)
    expect(text.startsWith('mindmap\n')).toBe(true)
    expect(text).toContain('["Root')
    expect(text).toContain('· a note')
    expect(text).toContain('Child [x] (y)')
    expect(text).toContain('\\n') // notes become Pele tspan line breaks

    const wrapped = toMermaidMindmap(root, { maxLen: 8 })
    expect(wrapped).toContain('\\n')
  })

  it('折叠层级只输出指定深度内的节点', () => {
    const root = parseMarkdown('# R\n## A\n### A1\n## B\n')
    const text = toMermaidMindmap(root, { maxDepth: 1 })
    expect(text).toContain('A')
    expect(text).toContain('B')
    expect(text).not.toContain('A1')
  })
})

describe('svg-export', () => {
  it('Pele 变量清单覆盖 series 与字体，避免导出回退到默认配色', () => {
    expect(PELE_CSS_VARS).toContain('--pele-series-1')
    expect(PELE_CSS_VARS).toContain('--pele-series-8')
    expect(PELE_CSS_VARS).toContain('--pele-surface')
    expect(PELE_CSS_VARS).toContain('--pele-font')
  })

  it('PELE_CSS_VARS 清单与 style.css 的声明一致（缺声明导出即丢色）', () => {
    for (const v of PELE_CSS_VARS) {
      expect(styleCss.includes(`${v}:`), v).toBe(true)
    }
  })

  it('序列化时把实时 SVG 上生效的 Pele 变量内联到副本', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.setProperty('--pele-series-1', '#abc123')
    svg.style.setProperty('--pele-surface', '#123456')
    document.body.appendChild(svg)
    try {
      const out = svgToString(svg)
      expect(out).toContain('--pele-series-1:#abc123')
      expect(out).toContain('--pele-surface:#123456')
    } finally {
      svg.remove()
    }
  })

  it('inlinePeleVars 只写入有值的变量，不污染空声明', () => {
    const source = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    source.style.setProperty('--pele-accent', '#ff0000')
    const clone = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    inlinePeleVars(source, clone)
    expect(clone.getAttribute('style')).toContain('--pele-accent:#ff0000')
    expect(clone.getAttribute('style')).not.toContain('--pele-series-1:')
  })
})

describe('stats', () => {
  it('中文按字计词', () => {
    expect(countStats('你好世界 hello').words).toBe(5)
  })

  it('隐藏元素、按钮与 SVG 不计入预览字数', () => {
    const el = document.createElement('div')
    el.innerHTML = '<p>可见文字</p><button>按钮</button><svg>文本</svg><span style="display:none">隐藏</span>'
    expect(countPreviewText(el)).toBe(4)
  })
})

describe('sanitize-common', () => {
  it('共享用例：恶意与绕过 payload 全部被净化', () => {
    for (const [input, name] of [...HOSTILE_CASES, ...BYPASS_CASES]) {
      const got = sanitize(input).toLowerCase()
      expect(DANGEROUS_SUBSTRINGS.filter((s) => got.includes(s)), name).toEqual([])
    }
  })

  it('共享用例：良性内容保留', () => {
    for (const [input, needle, name] of BENIGN_CASES) {
      expect(sanitize(input).toLowerCase(), name).toContain(needle.toLowerCase())
    }
  })

  it('远程白名单边界与绕过向量与构建期脚本同源', () => {
    for (const [href, allow, expected, name] of REMOTE_PATTERN_CASES) {
      expect(remoteAllowed(href, allow), name).toBe(expected)
    }
  })

  it('SVG 远程与 data: 引用被剥离，本地锚点保留', () => {
    const s = stripSvgExternalRefs('<svg><image href="data:image/svg+xml,x"/><use xlink:href="https://evil.tld/a"/><image href="#local"/></svg>')
    expect(s).not.toContain('data:')
    expect(s).not.toContain('evil.tld')
    expect(s).toContain('#local')
  })
})

describe('sync interpIn', () => {
  const pts = [
    { y: 0, s: 0, line: 0 },
    { y: 100, s: 80, line: 4 },
    { y: 300, s: 200, line: 10 },
    { y: 900, s: 480, line: Number.MAX_SAFE_INTEGER }
  ]

  it('段内线性插值', () => {
    expect(interpIn(pts, 200, 'y', 's')).toBe(140)
  })

  it('端点外推', () => {
    expect(interpIn(pts, -50, 'y', 's')).toBe(-40)
    expect(interpIn(pts, 1200, 'y', 's')).toBe(620)
  })

  it('退化段不除零', () => {
    const d = [
      { y: 0, s: 0, line: 0 },
      { y: 100, s: 100, line: 3 },
      { y: 100, s: 140, line: 4 }
    ]
    expect(interpIn(d, 150, 'y', 's')).toBe(100)
  })

  it('点表不足返回 null', () => {
    expect(interpIn([], 5, 'y', 's')).toBeNull()
    expect(interpIn([{ y: 0, s: 0, line: 0 }], 5, 'y', 's')).toBeNull()
  })
})

describe('渲染区代码块最大行数', () => {
  const css = styleMdCss

  it('图形卡片源码视图与错误提示都受行数变量约束', () => {
    const srcRule = css.match(/\.md-article \.md-diagram-code\s*\{([^}]*)\}/)?.[1] ?? ''
    const hintRule = css.match(/\.md-article \.md-diagram-src-code\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(srcRule).toContain('max-height: var(--code-max-h-diagram, none)')
    expect(srcRule).toContain('overflow-y: auto')
    expect(hintRule).toContain('max-height: var(--code-max-h-dia, none)')
  })

  it('applySettings 与样式表共享同一组代码行数 CSS 变量', () => {
    expect(CODE_MAX_CSS_VARS).toEqual(['--code-max-h', '--code-max-h-dia', '--code-max-h-diagram'])
    for (const name of CODE_MAX_CSS_VARS) {
      expect(css).toContain(name)
    }
  })
})

describe('CSP', () => {
  it('img-src 不阻断设置放行的远程图片', () => {
    const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(indexHtml)?.[1] ?? ''
    const imgSrc = meta.split(';').map((s) => s.trim()).find((s) => s.startsWith('img-src ')) ?? ''
    expect(imgSrc).toContain('http:')
    expect(imgSrc).toContain('https:')
    expect(imgSrc).toContain('data:')
  })
})
