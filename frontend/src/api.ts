import type { MNode, FileContent, Entry, Settings, AssocState, ViewMode, MermaidEngine, MindmapEngine } from './types'
import { defaultSettings } from './types'
import * as App from '../bindings/mdview/internal/app/app.js'

/**
 * Backend interface consumed by the frontend, grouped by domain. On the desktop
 * it is provided by the wails3-generated bindings
 * (frontend/bindings/mdview/internal/app); in browser tests mock.ts supplies
 * a shape-compatible implementation.
 */

export interface FileApi {
  GetStartupFile(): Promise<string>
  BuildInfo(): Promise<string>
  OpenFolderDialog(): Promise<string>
  OpenFileDialog(): Promise<string>
  ListTree(dir: string): Promise<MNode[]>
  RefreshTree(dir: string): Promise<MNode[]>
  ReadMarkdown(path: string): Promise<FileContent>
  SaveMarkdown(path: string, content: string, encoding: string): Promise<FileContent>
  AllowImageDir(dir: string): Promise<void>
  SetDraftDirty(dirty: boolean): Promise<void>
  FindByTitle(root: string, title: string): Promise<string>
  FindByTitles(root: string, title: string): Promise<string[]>
  StatFile(path: string): Promise<boolean>
  RevealInShell(path: string): Promise<void>
}

export interface HistoryApi {
  GetHistory(): Promise<Entry[]>
  PushHistory(path: string): Promise<void>
  ClearHistory(): Promise<void>
  RemoveHistory(path: string): Promise<void>
  GetFavorites(): Promise<Entry[]>
  ToggleFavorite(path: string): Promise<boolean>
}

export interface SettingsApi {
  GetSettings(): Promise<Settings>
  SaveSettings(s: Settings): Promise<Settings>
  GetLastError(): Promise<string>
  SetTheme(theme: string): Promise<void>
}

export interface WindowApi {
  WindowPin(pin: boolean): Promise<void>
  WindowMin(): Promise<void>
  WindowMaxToggle(): Promise<void>
  WindowClose(): Promise<void>
  RestartApp(): Promise<void>
  WindowFullscreenToggle(): Promise<void>
  SetWindowTitle(title: string): Promise<void>
}

export interface ExportApi {
  SaveHtmlDialog(title: string, html: string, defaultName: string): Promise<string>
  SaveSvgDialog(title: string, content: string, defaultName: string): Promise<string>
  SaveImageDialog(defaultName: string, dataURL: string): Promise<string>
  CopyText(text: string): Promise<void>
  CopyImage(dataURL: string): Promise<void>
  OpenExternalURL(url: string): Promise<void>
}

export interface AssocApi {
  GetAssocState(): Promise<AssocState>
  AssociateMd(): Promise<void>
  UnassociateMd(): Promise<void>
}

export interface Api extends FileApi, HistoryApi, SettingsApi, WindowApi, ExportApi, AssocApi {}

const VIEW_MODES: readonly ViewMode[] = ['render', 'source', 'split', 'mindmap']
const ENGINES: readonly MermaidEngine[] = ['mermaid', 'pele']
const MM_ENGINES: readonly MindmapEngine[] = ['pele', 'markmap']
const MM_LAYOUTS: readonly Settings['mindmapLayout'][] = ['balanced', 'right', 'tree-down', 'outline']
const MM_LINES: readonly Settings['mindmapLine'][] = ['curve', 'elbow', 'straight', 'sharp']
const MM_THEMES: readonly Settings['mindmapTheme'][] = ['rainbow', 'mono', 'pastel', 'gray']

/**
 * Runtime narrowing for the Wails binding payload. Generated bindings expose
 * enum/union fields as plain `string`; asserting them to Settings silently
 * bypasses type checking. Validate every field and fall back to defaults so a
 * stale/invalid payload cannot leak bad values into the app.
 */
export function parseSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') return { ...defaultSettings }
  const r = raw as Record<string, unknown>
  const d = defaultSettings
  const str = (k: keyof Settings, fallback: string) =>
    typeof r[k] === 'string' ? (r[k] as string) : fallback
  const num = (k: keyof Settings, fallback: number) =>
    typeof r[k] === 'number' && Number.isFinite(r[k]) ? (r[k] as number) : fallback
  const bool = (k: keyof Settings, fallback: boolean) =>
    typeof r[k] === 'boolean' ? (r[k] as boolean) : fallback
  const oneOf = <T extends string>(k: keyof Settings, values: readonly T[], fallback: T): T =>
    values.includes(r[k] as T) ? (r[k] as T) : fallback
  return {
    theme: str('theme', d.theme),
    fontSize: num('fontSize', d.fontSize),
    codeWrap: bool('codeWrap', d.codeWrap),
    lineNo: bool('lineNo', d.lineNo),
    codeBlockLineNo: bool('codeBlockLineNo', d.codeBlockLineNo),
    sidebarWidth: num('sidebarWidth', d.sidebarWidth),
    lastFolder: str('lastFolder', d.lastFolder),
    lastFile: str('lastFile', d.lastFile),
    pinned: bool('pinned', d.pinned),
    viewMode: oneOf('viewMode', VIEW_MODES, d.viewMode),
    language: str('language', d.language),
    autoReload: bool('autoReload', d.autoReload),
    blockRemote: bool('blockRemote', d.blockRemote),
    remoteAllow: str('remoteAllow', d.remoteAllow),
    useYaml: bool('useYaml', d.useYaml),
    mmMaxLen: num('mmMaxLen', d.mmMaxLen),
    codeMaxLines: num('codeMaxLines', d.codeMaxLines),
    mermaidEngine: oneOf('mermaidEngine', ENGINES, d.mermaidEngine),
    mindmapEngine: oneOf('mindmapEngine', MM_ENGINES, d.mindmapEngine),
    mindmapLayout: oneOf('mindmapLayout', MM_LAYOUTS, d.mindmapLayout),
    mindmapLine: oneOf('mindmapLine', MM_LINES, d.mindmapLine),
    mindmapTheme: oneOf('mindmapTheme', MM_THEMES, d.mindmapTheme),
    winW: num('winW', d.winW),
    winH: num('winH', d.winH),
    winX: num('winX', d.winX),
    winY: num('winY', d.winY),
    winMax: bool('winMax', d.winMax)
  }
}

export function isDesktop(): boolean {
  return typeof window !== 'undefined' && (window as any)._wails !== undefined
}

/** Desktop API: statically imported bindings spread into one Api object. */
function desktopApi(): Api {
  const api: Api = {
    ...App,
    // Settings round-trips through Go-side normalization with a runtime guard.
    GetSettings: async () => parseSettings(await App.GetSettings()),
    SaveSettings: async (s) => parseSettings(await App.SaveSettings(s))
  }
  if (import.meta.env.DEV) {
    const binding = App as unknown as Record<string, unknown>
    for (const name of Object.keys(api) as (keyof Api)[]) {
      if (typeof binding[name] !== 'function') console.error(`[api] 缺失 Wails 绑定: ${String(name)}`)
    }
  }
  return api
}

let current: Api | null = null

export async function getApi(): Promise<Api> {
  if (current) return current
  if (isDesktop()) {
    current = desktopApi()
  } else if (import.meta.env.DEV) {
    current = (await import('./mock')).mockApi
  } else {
    throw new Error('Wails runtime not detected')
  }
  return current
}
