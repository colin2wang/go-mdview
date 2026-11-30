import { describe, expect, it } from 'vitest'
import { LANGS, formatParams, setLang, t } from '../i18n'
import zhCN from '../locales/zh-CN'
import en from '../locales/en'
import ja from '../locales/ja'
import de from '../locales/de'

const DICTS: Record<string, Record<string, string>> = {
  'zh-CN': zhCN as Record<string, string>,
  en: en as Record<string, string>,
  ja: ja as Record<string, string>,
  de: de as Record<string, string>
}

describe('i18n', () => {
  it('四语词典的 key 集合与中文基准完全一致', () => {
    for (const { key } of LANGS) {
      expect(Object.keys(DICTS[key]).sort(), key).toEqual(Object.keys(zhCN).sort())
    }
  })

  it('占位符中的正则元字符按字面量匹配', () => {
    expect(formatParams('文件 {file.name} 已保存', { 'file.name': 'notes/a.md' })).toBe('文件 notes/a.md 已保存')
    expect(formatParams('{fileXname}', { 'file.name': 'notes/a.md' })).toBe('{fileXname}')
  })

  it('取词助手能替换现有占位符', () => {
    setLang('zh-CN')
    expect(t('files.previewCount', { n: 3, m: 10 })).toBe('3 / 10 个文件可预览')
  })
})
