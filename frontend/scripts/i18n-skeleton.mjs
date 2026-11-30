#!/usr/bin/env node
/**
 * i18n skeleton generator: compares the zh-CN baseline dictionary in
 * src/locales/zh-CN.ts against en/ja/de and prints skeleton entries for
 * missing keys (zh-CN text as a comment, empty target value) so translators
 * only fill in translations. Run: node scripts/i18n-skeleton.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'locales')

/** Extracts the `const dict = { ... }` section body of one locale file. */
function section(name) {
  const src = readFileSync(join(root, `${name}.ts`), 'utf8')
  const open = src.indexOf('{')
  if (open < 0) throw new Error(`dictionary "${name}" not found`)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return src.slice(open + 1, i)
    }
  }
  throw new Error(`unbalanced braces in "${name}"`)
}

const LINE_RE = /^\s*'((?:[^'\\]|\\.)+)':\s*'((?:[^'\\]|\\.)*)',?\s*$/gm

/** Parses a dictionary body into an ordered key -> value map. */
function parseDict(name) {
  const map = new Map()
  for (const m of section(name).matchAll(LINE_RE)) map.set(m[1], m[2])
  return map
}

const baseline = parseDict('zh-CN')
const targets = { en: parseDict('en'), ja: parseDict('ja'), de: parseDict('de') }

let missing = 0
for (const [lang, dict] of Object.entries(targets)) {
  const gaps = [...baseline.keys()].filter((k) => !dict.has(k))
  if (!gaps.length) continue
  missing += gaps.length
  console.log(`\n// ---- ${lang}: ${gaps.length} missing ----`)
  console.log(`// paste into "const dict = {" in src/locales/${lang}.ts`)
  for (const k of gaps) {
    console.log(`  '${k}': '', // ${baseline.get(k)}`)
  }
}
if (!missing) console.log('i18n: all dictionaries complete, nothing to do.')
else process.exitCode = 1
