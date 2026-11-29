<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMindMap, type MmEdgeStyle, type MmLayout, type MmTheme, type MindMapController } from '../mindmap'
import { getApi } from '../api'
import { t } from '../i18n'
import { patchSettings, store, toast } from '../store'

const props = defineProps<{
  markdown: string
  dark: boolean
  name: string
  maxLen: number
  layout: MmLayout
  edge: MmEdgeStyle
  theme: MmTheme
}>()

const containerEl = ref<HTMLElement | null>(null)
let ctrl: MindMapController | null = null
const notesOn = ref(true)

onMounted(() => {
  if (containerEl.value) {
    ctrl = createMindMap(containerEl.value, props.markdown, {
      dark: props.dark,
      maxLen: props.maxLen,
      layout: props.layout,
      edge: props.edge,
      theme: props.theme
    })
    notesOn.value = true
  }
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
  () => props.layout,
  (v) => ctrl?.setLayout(v)
)
watch(
  () => props.edge,
  (v) => ctrl?.setEdgeStyle(v)
)
watch(
  () => props.theme,
  (v) => ctrl?.setTheme(v)
)

function setLayout(e: Event) {
  void patchSettings({ mindmapLayout: (e.target as HTMLSelectElement).value as MmLayout })
}
function setEdge(e: Event) {
  void patchSettings({ mindmapLine: (e.target as HTMLSelectElement).value as MmEdgeStyle })
}
function setTheme(e: Event) {
  void patchSettings({ mindmapTheme: (e.target as HTMLSelectElement).value as MmTheme })
}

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
  ctrl?.collapseTo(2)
}
function expand() {
  ctrl?.expandAll()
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
/** Rasterizes an SVG string to a 2x PNG data URL (mindmap SVGs contain no foreignObject, canvas stays clean). */
async function svgToPngDataUrl(svg: string): Promise<string> {
  const img = new Image()
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('svg decode failed'))
      img.src = url
    })
    const bw = img.width || 1200
    const bh = img.height || 800
    const scale = 2 // 2x 提升清晰度
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bw * scale))
    canvas.height = Math.max(1, Math.round(bh * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    // drawImage/toDataURL 抛错时也要释放，否则 blob URL 泄漏
    URL.revokeObjectURL(url)
  }
}
async function exportPng() {
  if (!ctrl) return
  try {
    const dataUrl = await svgToPngDataUrl(ctrl.exportSvg())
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
    await api.CopyImage(await svgToPngDataUrl(ctrl.exportSvg()))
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
      <span class="pane-grow"></span>
      <div class="mm-tools" role="toolbar">
        <select
          class="mm-select"
          data-testid="mm-layout"
          :title="t('mm.layout.tip')"
          :value="store.settings?.mindmapLayout ?? 'balanced'"
          @change="setLayout"
        >
          <option value="balanced">{{ t('mm.layout.balanced') }}</option>
          <option value="right">{{ t('mm.layout.right') }}</option>
          <option value="tree-down">{{ t('mm.layout.treeDown') }}</option>
          <option value="outline">{{ t('mm.layout.outline') }}</option>
        </select>
        <select
          class="mm-select"
          data-testid="mm-line"
          :title="t('mm.line.tip')"
          :value="store.settings?.mindmapLine ?? 'curve'"
          @change="setEdge"
        >
          <option value="curve">{{ t('mm.line.curve') }}</option>
          <option value="elbow">{{ t('mm.line.elbow') }}</option>
          <option value="straight">{{ t('mm.line.straight') }}</option>
          <option value="sharp">{{ t('mm.line.sharp') }}</option>
        </select>
        <select
          class="mm-select"
          data-testid="mm-theme"
          :title="t('mm.theme.tip')"
          :value="store.settings?.mindmapTheme ?? 'rainbow'"
          @change="setTheme"
        >
          <option value="rainbow">{{ t('mm.theme.rainbow') }}</option>
          <option value="mono">{{ t('mm.theme.mono') }}</option>
          <option value="pastel">{{ t('mm.theme.pastel') }}</option>
          <option value="gray">{{ t('mm.theme.gray') }}</option>
        </select>
        <span class="mm-sep"></span>
        <button class="mm-btn" :title="t('mm.fit.tip')" @click="fit">{{ t('mm.fit') }}</button>
        <button class="mm-btn" :title="t('mm.zoomIn.tip')" @click="zoomIn">＋</button>
        <button class="mm-btn" :title="t('mm.zoomOut.tip')" @click="zoomOut">－</button>
        <button class="mm-btn" :class="{ on: notesOn }" :title="t('mm.notes.tip')" @click="toggleNotes">
          {{ t('mm.notes') }}
        </button>
        <button class="mm-btn" :title="t('mm.collapse.tip')" @click="collapse">{{ t('mm.collapse') }}</button>
        <button class="mm-btn" :title="t('mm.expand.tip')" @click="expand">{{ t('mm.expand') }}</button>
        <span class="mm-sep"></span>
        <button class="mm-btn" :title="t('mm.exportSvg.tip')" @click="exportSvg">{{ t('mm.exportSvg') }}</button>
        <button class="mm-btn" :title="t('mm.exportPng.tip')" @click="exportPng">{{ t('mm.exportPng') }}</button>
        <button class="mm-btn" :title="t('mm.copy.tip')" @click="copySvg">{{ t('mm.copy') }}</button>
      </div>
    </header>
    <!-- 画布容器：mindmap.ts 在此内创建 svg 并处理滚轮/拖拽/点击 -->
    <div ref="containerEl" class="mm-canvas" data-testid="mindmap-canvas"></div>
  </div>
</template>
