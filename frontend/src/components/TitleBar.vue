<script setup lang="ts">
import { computed } from 'vue'
import { store, togglePin, setViewMode, confirmDiscard, navBack, navForward } from '../store'
import { getApi } from '../api'
import { t } from '../i18n'
import type { ViewMode } from '../types'
import AppIcon from './AppIcon.vue'
import {
  ICON_NAV_BACK,
  ICON_NAV_FORWARD,
  ICON_SETTINGS,
  ICON_FULLSCREEN,
  ICON_PIN,
  ICON_MINIMIZE,
  ICON_MAXIMIZE,
  ICON_CLOSE
} from '../icons'

const modes = computed<{ key: ViewMode; label: string; title: string }[]>(() => [
  { key: 'source', label: t('mode.source'), title: t('mode.source.tip') },
  { key: 'render', label: t('mode.render'), title: t('mode.render.tip') },
  { key: 'split', label: t('mode.split'), title: t('mode.split.tip') },
  { key: 'mindmap', label: t('mode.mindmap'), title: t('mode.mindmap.tip') }
])

const title = computed(() => {
  if (store.current) return `${store.current.path} - mdview`
  return 'mdview'
})

async function min() {
  if (store.desktop) (await getApi()).WindowMin()
}
async function maxToggle() {
  if (store.desktop) (await getApi()).WindowMaxToggle()
}
async function close() {
  if (!store.desktop) return
  if (!(await confirmDiscard('close'))) return
  const api = await getApi()
  await api.SetDraftDirty(false)
  api.WindowClose()
}
async function fullscreen() {
  if (store.desktop) (await getApi()).WindowFullscreenToggle()
}
async function pin() {
  await togglePin()
}
function openSettings() {
  store.settingsOpen = true
}
function dblMax(e: MouseEvent) {
  // 双击落在按钮等交互控件上不算双击标题栏，避免误触发最大化/还原
  if ((e.target as Element | null)?.closest('button, input, select, a, [role]')) return
  if (store.desktop) maxToggle()
}
</script>

<template>
  <header class="titlebar" data-testid="titlebar" @dblclick="dblMax">
    <div class="tb-left">
      <span class="tb-icon" aria-hidden="true">
        <AppIcon :size="17" />
      </span>
      <span class="tb-title" :title="title" data-testid="win-title">{{ title }}</span>
    </div>
    <div class="tb-btns">
      <button
        class="tb-btn tb-nav"
        :title="t('tip.navBack')"
        :disabled="!store.desktop || !store.navBack.length"
        data-testid="btn-nav-back"
        @click="navBack()"
      >
        <span class="ico" v-html="ICON_NAV_BACK"></span>
      </button>
      <button
        class="tb-btn tb-nav"
        :title="t('tip.navForward')"
        :disabled="!store.desktop || !store.navForward.length"
        data-testid="btn-nav-forward"
        @click="navForward()"
      >
        <span class="ico" v-html="ICON_NAV_FORWARD"></span>
      </button>
      <span class="tb-mode" role="radiogroup" :aria-label="t('aria.viewMode')">
        <button
          v-for="m in modes"
          :key="m.key"
          class="tb-mode-btn"
          :class="{ on: store.viewMode === m.key }"
          :disabled="!store.current || (m.key === 'mindmap' && store.currentKind !== 'markdown')"
          role="radio"
          :aria-checked="store.viewMode === m.key"
          :title="m.title"
          :data-testid="'btn-mode-' + m.key"
          @click="setViewMode(m.key)"
        >
          {{ m.label }}
        </button>
      </span>
      <button class="tb-btn" :title="t('tip.settings')" data-testid="btn-settings" @click="openSettings">
        <span class="ico" v-html="ICON_SETTINGS"></span>
      </button>
      <button class="tb-btn" :title="t('tip.fullscreen')" data-testid="btn-fullscreen" @click="fullscreen">
        <span class="ico" v-html="ICON_FULLSCREEN"></span>
      </button>
      <button
        class="tb-btn"
        :class="{ 'pin-on': store.settings?.pinned }"
        :title="store.settings?.pinned ? t('tip.unpin') : t('tip.pin')"
        data-testid="btn-pin"
        @click="pin"
      >
        <span class="ico" v-html="ICON_PIN"></span>
      </button>
      <span class="tb-sep"></span>
      <button class="tb-btn" :title="t('tip.min')" data-testid="btn-min" @click="min">
        <span class="ico" v-html="ICON_MINIMIZE"></span>
      </button>
      <button class="tb-btn" :title="t('tip.max')" data-testid="btn-max" @click="maxToggle">
        <span class="ico" v-html="ICON_MAXIMIZE"></span>
      </button>
      <button class="tb-btn tb-close" :title="t('tip.close')" data-testid="btn-close" @click="close">
        <span class="ico" v-html="ICON_CLOSE"></span>
      </button>
    </div>
  </header>
</template>
