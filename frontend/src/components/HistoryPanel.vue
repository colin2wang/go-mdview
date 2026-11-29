<script setup lang="ts">
import { computed, ref } from 'vue'
import { store, openEntry, clearHistory, removeHistory, toggleFavorite } from '../store'
import { showMenu } from '../context-menu'
import { getApi } from '../api'
import { t } from '../i18n'
import PanelShell from './PanelShell.vue'
import EntryRow from './EntryRow.vue'

const q = ref('')
const list = computed(() => {
  const kw = q.value.trim().toLowerCase()
  const arr = store.history
  return kw ? arr.filter((e) => e.name.toLowerCase().includes(kw) || e.dir.toLowerCase().includes(kw)) : arr
})

function relTime(ts: number): string {
  if (!ts) return ''
  const diff = Math.floor(Date.now() / 1000 - ts)
  if (diff < 60) return t('time.now')
  if (diff < 3600) return t('time.minAgo', { n: Math.floor(diff / 60) })
  if (diff < 86400) return t('time.hourAgo', { n: Math.floor(diff / 3600) })
  if (diff < 7 * 86400) return t('time.dayAgo', { n: Math.floor(diff / 86400) })
  const d = new Date(ts * 1000)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function clear() {
  if (window.confirm(t('hist.clearConfirm'))) void clearHistory()
}

async function menu(e: MouseEvent, path: string) {
  const api = await getApi()
  const fav = store.favorites.some((f) => f.path === path)
  showMenu(e.clientX, e.clientY, [
    { label: t('menu.open'), action: () => openEntry(path) },
    { label: fav ? t('menu.unfav') : t('menu.fav'), action: () => toggleFavorite(path) },
    { label: t('menu.copyPath'), action: () => copyPath(path) },
    { label: t('menu.reveal'), action: () => api.RevealInShell(path) },
    { label: t('menu.removeHistory'), danger: true, action: () => void removeHistory(path) }
  ])
}

async function toastCopy() {
  const { toast } = await import('../store')
  toast(t('toast.copiedPath'))
}
function copyPath(path: string) {
  getApi().then((api) => api.CopyText(path)).then(() => toastCopy())
}
</script>

<template>
  <div class="panel" data-testid="history-panel">
    <PanelShell :title="t('hist.title')">
      <template #tools>
        <button class="link-btn" data-testid="history-clear" @click="clear">{{ t('hist.clear') }}</button>
      </template>
    </PanelShell>
    <input
      v-if="store.history.length"
      v-model="q"
      class="search-input"
      type="search"
      :placeholder="t('hist.search')"
      data-testid="history-search"
    />
    <p v-if="!list.length" class="panel-empty">{{ q.trim() ? t('hist.noMatch') : t('hist.empty') }}</p>
    <ul v-else class="entry-list">
      <li v-for="e in list" :key="e.path">
        <EntryRow
          :name="e.name"
          :dir="e.dir"
          :title="e.path"
          :dead="!e.exists"
          :current="store.current?.path === e.path"
          @activate="openEntry(e.path)"
          @menu="menu($event, e.path)"
        >
          <template #sub>
            <span class="entry-time">{{ relTime(e.openedAt) }}</span>
          </template>
        </EntryRow>
      </li>
    </ul>
  </div>
</template>
