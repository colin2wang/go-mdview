<script setup lang="ts">
import { computed, provide, ref, watch } from 'vue'
import { store, openFolder, refreshTree, countMd } from '../store'
import { t } from '../i18n'
import type { MNode } from '../types'
import TreeItem from './TreeItem.vue'
import PanelShell from './PanelShell.vue'
import { ICON_FOLDER_OPEN, ICON_REFRESH, ICON_COLLAPSE } from '../icons'

const expanded = ref<Set<string>>(new Set())

const rootPath = computed(() => store.rootName || store.settings?.lastFolder || '')

function isExpanded(p: string): boolean {
  return expanded.value.has(p)
}
function toggle(p: string) {
  const s = new Set(expanded.value)
  if (s.has(p)) s.delete(p)
  else s.add(p)
  expanded.value = s
}
function collapseAll() {
  expanded.value = new Set()
}
function sepOf(p: string): string {
  return p.includes('\\') && !p.includes('/') ? '\\' : '/'
}
function ancestorsOf(p: string): string[] {
  const sep = sepOf(p)
  const parts = p.split(/[\\/]/)
  const out: string[] = []
  let acc = ''
  for (let i = 0; i < parts.length - 1; i++) {
    acc = acc ? acc + sep + parts[i] : parts[i]
    out.push(acc)
  }
  return out
}

// 递归子组件通过 inject 共享展开状态
provide('treeExpand', { isExpanded, toggle })

watch(
  () => store.current?.path,
  (p) => {
    if (!p) return
    const s = new Set(expanded.value)
    let changed = false
    for (const a of ancestorsOf(p)) {
      if (!s.has(a)) {
        s.add(a)
        changed = true
      }
    }
    if (changed) expanded.value = s
  }
)

function countAll(nodes: MNode[]): number {
  let n = 0
  for (const x of nodes) n += x.isDir ? countAll(x.children ?? []) : 1
  return n
}
</script>

<template>
  <div class="panel files-panel" data-testid="files-panel">
    <PanelShell :title="rootPath.split(/[\\/]/).pop() || t('files.none')">
      <template #tools>
        <span class="panel-tools">
          <button class="icon-btn" :title="t('files.openFolder')" data-testid="files-open-folder" @click="openFolder">
            <span class="ico" v-html="ICON_FOLDER_OPEN"></span>
          </button>
          <button class="icon-btn" :title="t('files.refresh')" data-testid="files-refresh" @click="refreshTree">
            <span class="ico" v-html="ICON_REFRESH"></span>
          </button>
          <button class="icon-btn" :title="t('files.collapse')" data-testid="files-collapse" @click="collapseAll">
            <span class="ico" v-html="ICON_COLLAPSE"></span>
          </button>
        </span>
      </template>
    </PanelShell>

    <p v-if="!store.tree.length" class="panel-empty">
      {{ t('files.pickFolder') }}<br />
      <button class="link-btn" @click="openFolder">{{ t('empty.openFolder') }}</button>
    </p>

    <ul v-else class="tree" data-testid="file-tree">
      <TreeItem v-for="node in store.tree" :key="node.path" :node="node" />
    </ul>

    <div class="panel-foot" v-if="store.tree.length">{{ t('files.previewCount', { n: countMd(store.tree), m: countAll(store.tree) }) }}</div>
  </div>
</template>
