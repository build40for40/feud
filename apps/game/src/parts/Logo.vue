<script setup lang="ts">
import mark from '@branding/the-companion/mark.svg?raw'
import wordmark from '@branding/the-companion/wordmark.svg?raw'

defineProps<{ small?: boolean }>()
</script>

<template>
  <!-- Our own files from the branding folder, so the HTML is safe. -->
  <span class="logo" role="img" aria-label="The Companion" v-html="small ? mark : wordmark" />
</template>

<style scoped>
.logo { display: inline-block; line-height: 0; }
.logo :deep(svg) { display: block; width: 100%; height: auto; }
</style>
