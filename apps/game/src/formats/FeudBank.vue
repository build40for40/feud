<script setup lang="ts">
import { computed } from 'vue'

import type { FeudView } from '../game/formats/feud'
import type { View } from '../game/protocol'

/** The points up for grabs, in the window over the board. */
const props = defineProps<{ view: View }>()
const bank = computed(() => (props.view.round!.data as FeudView).bank)
</script>

<template><span :key="bank" class="sum">{{ bank }}<span class="sr"> points in the bank</span></span></template>

<style scoped>
.sum { animation: bump 0.45s cubic-bezier(0.2, 1.8, 0.4, 1); }
@keyframes bump { from { transform: scale(1.5); } }
</style>
