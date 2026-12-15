<script setup lang="ts">
import { computed } from 'vue'

import type { FreestyleView } from '../game/formats/freestyle'
import type { View } from '../game/protocol'

const props = defineProps<{ view: View }>()
const text = computed(() => (props.view.round!.data as FreestyleView).text)
</script>

<template><div class="words"><h1 :key="text" :style="{ '--long': Math.max(1, Math.sqrt(text.length / 26)) }">{{ text }}</h1></div></template>

<style scoped>
.words { display: grid; place-items: center; min-height: 0; }
h1 { padding: calc(2.4 * var(--u)) calc(3.4 * var(--u)); border-radius: calc(0.7 * var(--u)); background: var(--paper); font-size: calc(7 * var(--u) / var(--long)); text-align: center; animation: land 0.45s cubic-bezier(0.2, 1.4, 0.4, 1); }
@keyframes land { from { transform: scale(1.3); opacity: 0; } }
</style>
