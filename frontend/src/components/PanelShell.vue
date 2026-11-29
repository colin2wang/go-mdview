<script setup lang="ts">
/** Shared sidebar panel frame: header row with title and optional tools slot. */
defineProps<{ title: string }>()
</script>

<template>
  <div class="panel-head">
    <span class="panel-title">{{ title }}</span>
    <slot name="tools" />
  </div>
</template>
