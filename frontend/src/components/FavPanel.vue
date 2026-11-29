<script setup lang="ts">
import { store, openEntry, toggleFavorite } from '../store'
import { showMenu } from '../context-menu'
import { getApi } from '../api'
import { t } from '../i18n'
import PanelShell from './PanelShell.vue'
import EntryRow from './EntryRow.vue'

async function menu(e: MouseEvent, path: string) {
  const api = await getApi()
  const fav = store.favorites.some((f) => f.path === path)
  showMenu(e.clientX, e.clientY, [
    { label: t('menu.open'), action: () => openEntry(path) },
    { label: fav ? t('menu.unfav') : t('menu.fav'), action: () => toggleFavorite(path) },
    {
      label: t('menu.copyPath'),
      action: async () => {
        await api.CopyText(path)
        const { toast } = await import('../store')
        toast(t('toast.copiedPath'))
      }
    },
    { label: t('menu.reveal'), action: () => api.RevealInShell(path) }
  ])
}
</script>

<template>
  <div class="panel" data-testid="fav-panel">
    <PanelShell :title="t('fav.title')" />
    <p v-if="!store.favorites.length" class="panel-empty">
      {{ t('fav.empty') }}<br /><span class="panel-empty-sub">{{ t('fav.emptySub') }}</span>
    </p>
    <ul v-else class="entry-list">
      <li v-for="e in store.favorites" :key="e.path">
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
            <button class="star-btn on" :title="t('fav.unstar')" @click.stop="toggleFavorite(e.path)">★</button>
          </template>
        </EntryRow>
      </li>
    </ul>
  </div>
</template>
