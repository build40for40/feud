<script setup lang="ts">
import { computed } from 'vue'

import type { FeudView } from '../game/formats/feud'
import type { View } from '../game/protocol'
import Board from '../parts/Board.vue'

const props = defineProps<{ view: View }>()
const data = computed(() => props.view.round!.data as FeudView)
const cells = computed(() => data.value.board.map((entry) => ({ text: entry?.text ?? null, number: entry ? `${entry.value}` : null })))
</script>

<template><Board :cells="cells" /></template>
