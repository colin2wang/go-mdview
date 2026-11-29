<script setup lang="ts">
/**
 * Shared entry row for sidebar lists (history/favorites): name + dir subline
 * with a slot for row-end extras (relative time, star button).
 */
defineProps<{
  name: string
  dir: string
  title?: string
  dead?: boolean
  current?: boolean
}>()

const emit = defineEmits<{
  activate: []
  menu: [e: MouseEvent]
}>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('activate')
  }
}
</script>

<template>
  <div
    class="entry"
    role="button"
    tabindex="0"
    :class="{ dead, current }"
    :title="title"
    @click="emit('activate')"
    @keydown="onKeydown"
    @contextmenu.prevent="emit('menu', $event)"
  >
    <span class="entry-name">{{ name }}</span>
    <span class="entry-sub">
      <span class="entry-dir">{{ dir }}</span>
      <slot name="sub" />
    </span>
  </div>
</template>
