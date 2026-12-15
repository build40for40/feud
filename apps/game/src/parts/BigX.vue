<script setup lang="ts">
/** The big X, cut and shifted through the middle like The Companion's C. Set --size on it or a parent. */
defineProps<{ count: number }>()
</script>

<template><span v-for="n in count" :key="n" class="x" /></template>

<style scoped>
.x { position: relative; width: var(--size); height: var(--size); display: block; flex: none; background: linear-gradient(var(--wrong) 0 0) 64% 50% / 45% 16.5% no-repeat; }
.x::before, .x::after { content: ''; position: absolute; inset: 0; background: var(--wrong); }
.x::before { clip-path: polygon(0 0, 30% 0, 50% 31%, 70% 0, 100% 0, 72.6% 42%, 27.4% 42%); }
.x::after { clip-path: polygon(27.4% 58%, 72.6% 58%, 100% 100%, 70% 100%, 50% 69%, 30% 100%, 0 100%); }
</style>
