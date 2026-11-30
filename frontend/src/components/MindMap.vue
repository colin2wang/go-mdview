<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMindMap, type MindMapController } from '../mindmap'
import { createMarkmap } from '../mindmap-markmap'
import { rasterizeSvg } from '../svg-export'
import { getApi } from '../api'
import { t } from '../i18n'
import { store, patchSettings, toast } from '../store'
import type { MindmapEngine, Settings } from '../types'

const props = defineProps<{
  markdown: string
  dark: boolean
  name: string
  maxLen: number
  theme?: string
  engine?: string
}>()

const containerEl = ref<HTMLElement | null>(null)
let ctrl: MindMapController | null = null
const notesOn = ref(true)
/** Current fold depth: 'all' = fully expanded, 1 = root + branches, … */
const foldLevel = ref<'all' | 1 | 2 | 3 | 4>('all')

/** Builds the controller for the selected view engine (recreates on engine change). */
function create() {
  ctrl?.destroy()
  ctrl = null
  foldLevel.value = 'all'
  if (!containerEl.value) return
  const opts = { dark: props.dark, maxLen: props.maxLen, theme: props.theme, layout: store.settings?.mindmapLayout }

  ctrl =
    props.engine === 'markmap'
      ? createMarkmap(containerEl.value, props.markdown, opts)
      : createMindMap(containerEl.value, props.markdown, opts)
}

onMounted(() => {
  create()
  notesOn.value = true
})
onBeforeUnmount(() => {
  ctrl?.destroy()
  ctrl = null
})

watch(
  () => props.markdown,
  (md) => ctrl?.load(md)
)
watch(
  () => props.dark,
  (d) => ctrl?.setDark(d)
)
watch(
  () => props.maxLen,
  (n) => ctrl?.setMaxLen(n)
)
watch(
  () => props.theme,
  (v) => ctrl?.setTheme?.(v ?? 'rainbow')
)
// 布局只有 markmap 引擎支持：pele 的布局固定，设置变化时静默忽略
watch(
  () => store.settings?.mindmapLayout,
  (v) => ctrl?.setLayout?.(v ?? 'balanced')
)
watch(
  () => props.engine,
  () => {
    create()
    notesOn.value = true
  }
)
function fit() {
  ctrl?.fit()
}
function zoomIn() {
  ctrl?.zoomIn()
}
function zoomOut() {
  ctrl?.zoomOut()
}
function toggleNotes() {
  if (!ctrl) return
  notesOn.value = ctrl.toggleNotes()
}
function collapse() {
  setFold(1) // root + 一级分支
}
function expand() {
  setFold('all')
}
/** Applies a fold depth to the active engine and keeps the toolbar in sync. */
function setFold(v: 'all' | 1 | 2 | 3 | 4) {
  foldLevel.value = v
  if (!ctrl) return
  if (v === 'all') ctrl.expandAll()
  else ctrl.collapseTo(v)
}
function onFoldChange(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  setFold(value === 'all' ? 'all' : ((Number(value) || 1) as 1 | 2 | 3 | 4))
}
/** Engine and style selects write the global settings; props watch and apply the change. */
function onEngineChange(e: Event) {
  void patchSettings({ mindmapEngine: (e.target as HTMLSelectElement).value as MindmapEngine })
}
function onStyleChange(e: Event) {
  void patchSettings({ mindmapTheme: (e.target as HTMLSelectElement).value as Settings['mindmapTheme'] })
}
function onLayoutChange(e: Event) {
  void patchSettings({ mindmapLayout: (e.target as HTMLSelectElement).value as Settings['mindmapLayout'] })
}
async function exportSvg() {
  if (!ctrl) return
  const svg = ctrl.exportSvg()
  try {
    const api = await getApi()
    const name = props.name.replace(/\.md$/i, '')
    const out = await api.SaveSvgDialog(name, svg, name + '.svg')
    if (out) toast(t('toast.exported', { name: out.split(/[\\/]/).pop() ?? out }))
  } catch (e) {
    toast(t('toast.opFailed', { e: String(e) }), 'error')
  }
}
/** Rasterizes the live mindmap SVG at 2x with the app background filled. */
async function pngDataUrl(): Promise<string> {
  const svg = ctrl?.getSvgElement()
  if (!svg) throw new Error('no mindmap svg')
  // The stage is CSS-transformed for zoom; use intrinsic size, not getBoundingClientRect.
  const w = parseFloat(svg.getAttribute('width') || '') || 1200
  const h = parseFloat(svg.getAttribute('height') || '') || 800
  return rasterizeSvg(svg, { width: w, height: h, scale: 2 })
}
async function exportPng() {
  if (!ctrl) return
  try {
    const dataUrl = await pngDataUrl()
    const api = await getApi()
    const name = props.name.replace(/\.md$/i, '')
    const out = await api.SaveImageDialog(name + '.png', dataUrl)
    if (out) toast(t('toast.exported', { name: out.split(/[\\/]/).pop() ?? out }))
  } catch (e) {
    toast(t('toast.opFailed', { e: String(e) }), 'error')
  }
}
async function copySvg() {
  if (!ctrl) return
  try {
    const api = await getApi()
    await api.CopyImage(await pngDataUrl())
    toast(t('toast.imageCopied'))
  } catch (e) {
    toast(t('toast.opFailed', { e: String(e) }), 'error')
  }
}
</script>

<template>
  <div class="mindmap-view">
    <header class="pane-head mm-head">
      <span class="pane-tag mm-tag">{{ t('mm.title') }}</span>
      <select class="mm-select" :title="t('set.mindmapEngine')" :value="store.settings?.mindmapEngine ?? 'pele'" @change="onEngineChange">
        <option value="pele">Pele</option>
        <option value="markmap">Markmap</option>
      </select>
      <select class="mm-select" :title="t('mm.theme.tip')" :value="store.settings?.mindmapTheme ?? 'rainbow'" @change="onStyleChange">
        <option v-for="th in ['rainbow', 'mono', 'pastel', 'gray']" :key="th" :value="th">{{ t('mm.theme.' + th) }}</option>
      </select>
      <select
        v-if="props.engine === 'markmap'"
        class="mm-select"
        :title="t('mm.layout.tip')"
        :value="store.settings?.mindmapLayout ?? 'balanced'"
        @change="onLayoutChange"
      >
        <option value="balanced">{{ t('mm.layout.balanced') }}</option>
        <option value="right">{{ t('mm.layout.right') }}</option>
        <option value="tree-down">{{ t('mm.layout.treeDown') }}</option>
      </select>
      <span class="pane-grow"></span>
      <div class="mm-tools" role="toolbar">
        <button class="mm-btn" :title="t('mm.fit.tip')" @click="fit">{{ t('mm.fit') }}</button>
        <button class="mm-btn" :title="t('mm.zoomIn.tip')" @click="zoomIn">＋</button>
        <button class="mm-btn" :title="t('mm.zoomOut.tip')" @click="zoomOut">－</button>
        <button class="mm-btn" :class="{ on: notesOn }" :title="t('mm.notes.tip')" @click="toggleNotes">
          {{ t('mm.notes') }}
        </button>
        <button class="mm-btn" :class="{ on: foldLevel !== 'all' }" :title="t('mm.collapse.tip')" @click="collapse">{{ t('mm.collapse') }}</button>
        <button class="mm-btn" :disabled="foldLevel === 'all'" :title="t('mm.expand.tip')" @click="expand">{{ t('mm.expand') }}</button>
        <select
          class="mm-select"
          :title="t('mm.foldLevel.tip')"
          :value="String(foldLevel)"
          @change="onFoldChange"
        >
          <option value="all">{{ t('mm.levelAll') }}</option>
          <option v-for="lv in [1, 2, 3, 4]" :key="lv" :value="String(lv)">{{ t('mm.levelN', { n: lv }) }}</option>
        </select>
        <span class="mm-sep"></span>
        <button class="mm-btn" :title="t('mm.exportSvg.tip')" @click="exportSvg">{{ t('mm.exportSvg') }}</button>
        <button class="mm-btn" :title="t('mm.exportPng.tip')" @click="exportPng">{{ t('mm.exportPng') }}</button>
        <button class="mm-btn" :title="t('mm.copy.tip')" @click="copySvg">{{ t('mm.copy') }}</button>
      </div>
    </header>
    <!-- 画布容器：mindmap.ts 在此内创建 svg 并处理滚轮/拖拽/点击 -->
    <div ref="containerEl" class="mm-canvas mm-container" :data-mm-theme="theme" data-testid="mindmap-canvas"></div>
  </div>
</template>
