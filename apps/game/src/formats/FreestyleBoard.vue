<script setup lang="ts">
import { computed } from 'vue'

import type { FreestyleView } from '../game/formats/freestyle'
import type { View } from '../game/protocol'
import { pictureUrl } from '../room'

const props = defineProps<{ view: View }>()
const data = computed(() => props.view.round!.data as FreestyleView)
const text = computed(() => data.value.text)
</script>

<template>
  <div :class="['words', { pictured: data.picture }]">
    <img v-if="data.picture" :src="pictureUrl(view.code, data.picture)" alt="" />
    <h1 :key="text" :style="{ '--long': Math.max(1, Math.sqrt(text.length / 26)) }">{{ text }}</h1>
  </div>
</template>

<style scoped>
.words { display: grid; place-items: center; min-height: 0; }
h1 { color: #fff; font-size: calc(7 * var(--u) / var(--long)); line-height: 1.08; text-align: center; animation: land 0.45s cubic-bezier(0.2, 1.4, 0.4, 1); }
.pictured { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); gap: calc(1 * var(--u)); }
.pictured img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.pictured h1 { font-size: calc(3.8 * var(--u) / var(--long)); }
@keyframes land { from { transform: scale(1.3); opacity: 0; } }
</style>
