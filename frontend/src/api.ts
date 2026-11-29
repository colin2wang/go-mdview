import type { MNode, FileContent, Entry, Settings, AssocState } from './types'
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

export function isDesktop(): boolean {
  return typeof window !== 'undefined' && (window as any)._wails !== undefined
}

function desktopApi(): Api {
  const api: Api = {
    ...App,
    // Settings round-trips through Go-side normalization with typed overrides.
    GetSettings: async () => (await App.GetSettings()) as unknown as Settings,
    SaveSettings: async (s) => (await App.SaveSettings(s)) as unknown as Settings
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
