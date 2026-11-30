/**
 * Lightweight i18n: language state plus the t() lookup helper.
 * No vue-i18n; the zh-CN baseline dictionary is bundled statically and the
 * other three languages are lazy-loaded from src/locales on first use,
 * falling back to Chinese until their chunk arrives. Language switching is
 * written by store.applySettings via setLang(); t() reads lang.value (and the
 * dictionary revision) internally, so usages in templates and computeds
 * re-render automatically when a dictionary finishes loading.
 */
import { ref } from 'vue'
import zhCN from './locales/zh-CN'

export type Lang = 'zh-CN' | 'en' | 'ja' | 'de'

export const LANGS: { key: Lang; label: string }[] = [
  { key: 'zh-CN', label: '中文' },
  { key: 'en', label: 'English' },
  { key: 'ja', label: '日本語' },
  { key: 'de', label: 'Deutsch' }
]

const lang = ref<Lang>('zh-CN')
/** Bumped when a lazy dictionary finishes loading so t() users re-render. */
const dictRev = ref(0)

type Dict = Record<string, string>
type I18nKey = keyof typeof zhCN

const loaded: Partial<Record<Lang, Dict>> = { 'zh-CN': zhCN as Dict }

const loaders: Record<Exclude<Lang, 'zh-CN'>, () => Promise<{ default: Dict }>> = {
  en: () => import('./locales/en'),
  ja: () => import('./locales/ja'),
  de: () => import('./locales/de')
}

const inflight = new Map<Lang, Promise<void>>()

/** Loads a lazy dictionary once; failures keep the Chinese fallback and retry on the next switch. */
export function ensureDict(l: Lang): Promise<void> | undefined {
  if (l === 'zh-CN' || loaded[l]) return undefined
  let p = inflight.get(l)
  if (!p) {
    p = loaders[l]()
      .then((m) => {
        loaded[l] = m.default
        dictRev.value++
      })
      .catch(() => {})
    inflight.set(l, p)
  }
  return p
}

export function getLang(): Lang {
  return lang.value
}

export function setLang(v: string | undefined) {
  const next = (LANGS.some((l) => l.key === v) ? v : 'zh-CN') as Lang
  lang.value = next
  document.documentElement.lang = next
  void ensureDict(next)
}

export const I18N_KEYS = Object.keys(zhCN) as I18nKey[]

/** Lookup: {name} placeholders are replaced with params; a missing key falls back to Chinese, then to the key itself. */
const paramReCache = new Map<string, RegExp>()

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Replaces `{name}` placeholders; placeholder names match literally, so regex metacharacters like dots never mis-hit. */
export function formatParams(template: string, params: Record<string, string | number>): string {
  const namePattern = Object.keys(params).map(escapeRegExp).join('|')
  if (!namePattern) return template
  let re = paramReCache.get(namePattern)
  if (!re) {
    re = new RegExp(`\\{(${namePattern})\\}`, 'g')
    paramReCache.set(namePattern, re)
  }
  return template.replace(re, (m, k: string) => String(params[k] ?? m))
}

export function t(key: string, params?: Record<string, string | number>): string {
  void dictRev.value // reactive dependency: re-evaluate when a lazy dictionary arrives
  const s = (loaded[lang.value] as Dict | undefined)?.[key] ?? (zhCN as Dict)[key] ?? key
  return params ? formatParams(s, params) : s
}
