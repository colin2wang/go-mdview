import type { Api, } from './api'
import type { AssocState, Entry, FileContent, MNode, Settings } from './types'
import { DEMO_MD, DEMO_IMAGE_SVG, fileBase, fileToDir, mockTree } from './demo'

/**
 * Mock implementation for browser/headless runs: in-memory state with
 * shape-compatible returns. api.ts switches here automatically when
 * window._wails is absent.
 */

// Demo path in mock mode: placeholder directory, no real user directories in the repo
const DEMO_DIR = 'C:\\demo\\vault\\Java'

const state = {
  settings: {
    theme: 'light',
    fontSize: 16,
    codeWrap: false,
    lineNo: true,
    codeBlockLineNo: true,
    sidebarWidth: 280,
    lastFolder: DEMO_DIR,
    lastFile: '',
    pinned: false,
    viewMode: 'render',
    language: 'zh-CN',
    autoReload: true,
    blockRemote: true,
    remoteAllow: '',
    useYaml: false,
    mmMaxLen: 20,
    codeMaxLines: 20,
    mermaidEngine: 'pele',
    mindmapEngine: 'pele',
    mindmapLayout: 'balanced',
    mindmapLine: 'curve',
    mindmapTheme: 'rainbow',
    winW: 0,
    winH: 0,
    winX: 0,
    winY: 0,
    winMax: false
  } as Settings,
  history: [] as Entry[],
  favorites: [] as Entry[],
  openEvents: [] as string[],
  saved: {} as Record<string, string>
}

// No registry exists in browser/mock mode; association state is simulated in memory
export const mockAssoc: AssocState = {
  supported: false,
  exePath: '',
  associated: false,
  owner: '',
  message: '浏览器模式不支持文件关联'
}

function mdPath(title: string): string {
  return `${DEMO_DIR}\\${title}`
}

function fakeContent(path: string): FileContent {
  const name = fileBase(path)
  const body = name.startsWith('16-') || name.includes('JVM 与性能调优')
    ? DEMO_MD
    : `# ${name.replace(/\.md$/i, '')}\n\n> [!TIP]\n> 这是 Mock 模式下的占位笔记。\n\n## 要点\n\n- 列表项一\n- 列表项二 \`code\`\n\n| 列A | 列B |\n| --- | --- |\n| 1 | 2 |\n`
  return {
    path,
    name,
    dir: fileToDir(path),
    content: body,
    encoding: 'utf-8',
    size: body.length,
    modTime: Date.now() - 86400000
  }
}

export const mockApi: Api = {
  GetStartupFile: async () => '',
  BuildInfo: async () => 'dev',
  OpenFolderDialog: async () => state.settings.lastFolder,
  OpenFileDialog: async () => mdPath('16-JVM 与性能调优.md'),
  ListTree: async (_dir) => mockTree() as unknown as MNode[],
  RefreshTree: async (_dir) => mockTree() as unknown as MNode[],
  ReadMarkdown: async (path) => fakeContent(path),
    SaveMarkdown: async (path, content) => {
    const fc = fakeContent(path)
    state.saved[path] = content
    return { ...fc, content, size: content.length, modTime: Date.now() }
  },
  AllowImageDir: async () => {},
  SetDraftDirty: async () => {},
  FindByTitle: async (_root, title) => mdPath(title.endsWith('.md') ? title : title + '.md'),
  FindByTitles: async (_root, title) => [mdPath(title.endsWith('.md') ? title : title + '.md')],
  StatFile: async () => true,
  GetHistory: async () => [...state.history],
  PushHistory: async (path) => {
    state.history = state.history.filter((e) => e.path !== path)
    state.history.unshift({
      path,
      name: fileBase(path),
      dir: fileToDir(path),
      exists: true,
      openedAt: Math.floor(Date.now() / 1000)
    })
  },
  RemoveHistory: async (path) => {
    state.history = state.history.filter((e) => e.path !== path)
  },
  ClearHistory: async () => {
    state.history = []
  },
  GetFavorites: async () => [...state.favorites],
  ToggleFavorite: async (path) => {
    const i = state.favorites.findIndex((e) => e.path === path)
    if (i >= 0) {
      state.favorites.splice(i, 1)
      return false
    }
    state.favorites.push({
      path,
      name: fileBase(path),
      dir: fileToDir(path),
      exists: true,
      openedAt: Math.floor(Date.now() / 1000)
    })
    return true
  },
  GetSettings: async () => ({ ...state.settings }),
  GetLastError: async () => '',
  SaveSettings: async (s) => {
    state.settings = { ...s }
    return { ...state.settings }
  },
  SetTheme: async (t) => {
    state.settings.theme = t
  },
  WindowPin: async (b) => {
    state.settings.pinned = b
  },
  WindowMin: async () => undefined,
  WindowMaxToggle: async () => undefined,
  WindowClose: async () => undefined,
  RestartApp: async () => undefined,
  WindowFullscreenToggle: async () => undefined,
  SetWindowTitle: async () => {
    document.title = String(document.title) // no-op, keeps assertions possible
  },
  RevealInShell: async () => undefined,
  SaveHtmlDialog: async (_t, _h, name) => `mock://${name}`,
  SaveSvgDialog: async (_t, _c, name) => `mock://${name}`,
  SaveImageDialog: async (name) => `mock://${name}`,
  CopyText: async (t) => {
    try {
      await navigator.clipboard.writeText(t)
    } catch {
      /* ignored in headless environments */
    }
  },
  CopyImage: async (dataURL) => {
    try {
      const blob = await (await fetch(dataURL)).blob()
      const Ctor = (
        window as unknown as { ClipboardItem?: new (items: Record<string, Blob>) => ClipboardItem }
      ).ClipboardItem
      if (Ctor && navigator.clipboard?.write) {
        await navigator.clipboard.write([new Ctor({ 'image/png': blob })])
      }
    } catch {
      /* ignored in headless environments */
    }
  },
  OpenExternalURL: async (url) => {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer')
  },
  GetAssocState: async () => ({ ...mockAssoc }),
  AssociateMd: async () => {
    mockAssoc.associated = true
    mockAssoc.owner = 'mdview'
  },
  UnassociateMd: async () => {
    mockAssoc.associated = false
    mockAssoc.owner = ''
  }
}

// Lets headless tests dispatch "open by drag" events
export function dispatchMockOpenFile(path: string) {
  state.openEvents.push(path)
  window.dispatchEvent(new CustomEvent('mdv:mock-openfile', { detail: path }))
}

// Built-in sample image: maps assets/sample.svg in demo.md to a data URI
export function mockImageHref(): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(DEMO_IMAGE_SVG)
}

export const mockState = state
