<script setup lang="ts">
/** The lit sign over the stage. It says the name of the show, or whatever is happening. */
defineProps<{ text: string; big?: boolean }>()
</script>

<template>
  <h1 :key="text" :class="['marquee', { big }]" :style="{ '--long': Math.max(1, text.length / (big ? 14 : 22)) }"><span>{{ text }}</span></h1>
</template>

<style scoped>
.marquee { position: relative; justify-self: center; width: fit-content; max-width: 94%; margin: 0 auto; padding: calc(1.9 * var(--u)) calc(4.2 * var(--u)); border-radius: calc(2.4 * var(--u)); background: var(--hull); color: #fff; text-align: center; font-weight: 800; line-height: 1.04; font-size: calc(4.6 * var(--u) / var(--long)); box-shadow: 0 calc(0.6 * var(--u)) calc(2.4 * var(--u)) rgb(0 0 0 / 0.5); }
.big { font-size: calc(9 * var(--u) / var(--long)); padding: calc(2.2 * var(--u)) calc(5 * var(--u)) calc(2.6 * var(--u)); animation: arrive 0.9s cubic-bezier(0.2, 1.3, 0.4, 1); }
/* A ring of bulbs. */
.marquee::before { content: ''; position: absolute; inset: calc(0.5 * var(--u)); border: calc(0.6 * var(--u)) dotted var(--bulb); border-radius: calc(1.9 * var(--u)); animation: glow 1.4s steps(2, jump-none) infinite; }
.marquee span { position: relative; }
@keyframes glow { 50% { opacity: 0.55; } }
@keyframes arrive { from { transform: scale(1.7); opacity: 0; } }
</style>
