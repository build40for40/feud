<script setup lang="ts">
import { computed } from 'vue'

import type { DangerView } from '../game/formats/danger'
import { showNumber } from '../game/numbers'
import type { View } from '../game/protocol'
import Board from '../parts/Board.vue'
import PictureBoard from '../parts/PictureBoard.vue'
import { pictureUrl } from '../room'

const props = defineProps<{ view: View }>()
const cells = computed(() =>
  (props.view.round!.data as DangerView).board.map(({ text, picture, number, trap }) => ({
    text,
    picture: picture && pictureUrl(props.view.code, picture),
    number: number && showNumber(number),
    bad: trap,
  })),
)
/** One picture is enough to switch. The rest show their first letter. */
const pictured = computed(() => cells.value.some((cell) => cell.picture))
</script>

<template><PictureBoard v-if="pictured" :cells="cells" /><Board v-else :cells="cells" /></template>
