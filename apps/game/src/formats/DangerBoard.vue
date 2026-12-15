<script setup lang="ts">
import { computed } from 'vue'

import type { DangerView } from '../game/formats/danger'
import { showNumber } from '../game/numbers'
import type { View } from '../game/protocol'
import Board from '../parts/Board.vue'

const props = defineProps<{ view: View }>()
const cells = computed(() =>
  (props.view.round!.data as DangerView).board.map(({ text, number, trap }) => ({ text, number: number && showNumber(number), bad: trap })),
)
</script>

<template><Board :cells="cells" /></template>
