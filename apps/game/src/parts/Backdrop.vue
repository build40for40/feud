<script setup lang="ts">
import { computed } from 'vue'

import { backdropUrl } from '../game/styles'
import type { StyleId } from '../game/styles'

const props = defineProps<{ look: StyleId; still?: boolean }>()
const image = computed(() => `url("${backdropUrl(props.look)}")`)
</script>

<template>
  <div class="backdrop" aria-hidden="true"><div :class="['paint', { still }]" :style="{ backgroundImage: image }" /></div>
</template>

<style scoped>
.backdrop { position: absolute; inset: 0; overflow: hidden; }
.paint {
  position: absolute;
  inset: -8%;
  background-position: center;
  background-size: cover;
  animation: drift 22s ease-in-out infinite alternate;
}
.still { animation: none; inset: 0; }
@keyframes drift {
  from { transform: translate(-3%, -2%) scale(1.02); }
  to { transform: translate(3%, 2%) scale(1.14); }
}
</style>
