<script setup lang="ts">
import { inject, computed } from 'vue'
import { store, openEntry, toggleFavorite } from '../store'
import { showMenu } from '../context-menu'
import { getApi } from '../api'
import { t } from '../i18n'
import { ICON_CHEV, ICON_FOLDER, ICON_DOC } from '../icons'
import type { MNode } from '../types'

/**
 * 文件树递归节点：目录可无限层级展开（替代旧版写死 3 层的模板）。
 * 展开状态由父级 FilesPanel 统一持有，便于“当前文件”自动展开祖先链。
 */
const props = defineProps<{ node: MNode }>()

const expand = inject<{ isExpanded: (p: string) => boolean; toggle: (p: string) => void }>('treeExpand')!

const isOpen = () => expand.isExpanded(props.node.path)

const chevIcon = computed(() => ICON_CHEV(isOpen()))

async function menu(e: MouseEvent, node: MNode) {
  const api = await getApi()
  const fav = store.favorites.some((f) => f.path === node.path)
  const items = [
    ...(!node.isDir && !supported(node) ? [] : [{ label: t('menu.open'), action: () => openEntry(node.path) }]),
    { label: fav ? t('menu.unfav') : t('menu.fav'), action: () => toggleFavorite(node.path) },
    {
      label: t('menu.copyPath'),
      action: async () => {
        await api.CopyText(node.path)
        const { toast } = await import('../store')
        toast(t('toast.copiedPath'))
      }
    }
  ]
  if (!node.isDir) items.push({ label: t('menu.reveal'), action: () => api.RevealInShell(node.path) })
  showMenu(e.clientX, e.clientY, items)
}

/** 是否支持预览（目录恒为 true；旧数据无 supported 字段时按可预览处理） */
function supported(node: MNode): boolean {
  return node.isDir || node.supported !== false
}
</script>

<template>
  <li>
    <!-- 目录 -->
    <button
      v-if="node.isDir"
      type="button"
      class="tree-row dir"
      :title="node.path"
      :aria-expanded="isOpen()"
      @click="expand.toggle(node.path)"
      @contextmenu.prevent="menu($event, node)"
    >
      <span class="ico" v-html="chevIcon"></span>
      <span class="ico" v-html="ICON_FOLDER"></span>
      <span class="tree-name">{{ node.name }}</span>
    </button>
    <!-- 文件 -->
    <button
      v-else
      type="button"
      class="tree-row file"
      :class="{ current: store.current?.path === node.path, unsupported: !supported(node) }"
      :title="node.path"
      @click="supported(node) && openEntry(node.path)"
      @contextmenu.prevent="menu($event, node)"
    >
      <span class="ico" v-html="ICON_DOC"></span>
      <span class="tree-name">{{ node.name }}</span>
      <span v-if="!supported(node)" class="no-preview">{{ t('tree.noPreview') }}</span>
      <span v-else-if="store.current?.path === node.path" class="cur-badge">{{ t('tree.current') }}</span>
    </button>

    <ul v-if="node.isDir && isOpen()" class="tree-sub">
      <TreeItem v-for="c in node.children ?? []" :key="c.path" :node="c" />
    </ul>
  </li>
</template>
