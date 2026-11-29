#!/usr/bin/env node
/**
 * i18n skeleton generator: compares the zh-CN baseline dictionary in
 * src/i18n.ts against en/ja/de and prints skeleton entries for missing keys
 * (zh-CN text as a comment, empty target value) so translators only fill in
 * translations. Run: node scripts/i18n-skeleton.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(root, 'src', 'i18n.ts'), 'utf8')

/** Extracts `const <name> = { ... }` section body for one dictionary. */
function section(name) {
  const start = src.indexOf(`const ${name} = {`)
  if (start < 0) throw new Error(`dictionary "${name}" not found`)
  const open = src.indexOf('{', start)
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
  const body = section(name)
  const map = new Map()
  for (const m of body.matchAll(LINE_RE)) map.set(m[1], m[2])
  return map
}

const baseline = parseDict('zhCN')
const targets = { en: parseDict('en'), ja: parseDict('ja'), de: parseDict('de') }

let missing = 0
for (const [lang, dict] of Object.entries(targets)) {
  const gaps = [...baseline.keys()].filter((k) => !dict.has(k))
  if (!gaps.length) continue
  missing += gaps.length
  console.log(`\n// ---- ${lang}: ${gaps.length} missing ----`)
  console.log(`// paste into "const ${lang} = {" in src/i18n.ts`)
  for (const k of gaps) {
    console.log(`  '${k}': '', // ${baseline.get(k)}`)
  }
}
if (!missing) console.log('i18n: all dictionaries complete, nothing to do.')
else process.exitCode = 1
