<script setup lang="ts">
import { computed } from 'vue'

import type { FeudView } from '../game/formats/feud'
import type { View } from '../game/protocol'
import BigX from '../parts/BigX.vue'

const props = defineProps<{ view: View }>()
const round = computed(() => props.view.round!)
const data = computed(() => round.value.data as FeudView)
const name = (id: string | null) => props.view.teams.find((team) => team.id === id)?.name
const status = computed(() => {
  const { stage, winner, bank } = data.value
  if (stage === 'steal') return round.value.teams.length === 2 ? `${name(round.value.lead)} can steal` : 'Who can steal it?'
  if (stage === 'over') return winner ? `${bank} points to ${name(winner)}` : 'No points this round'
  if (stage === 'play') return `${name(round.value.control)} to play`
  return ''
})
</script>

<template>
  <p class="bank"><strong>{{ data.bank }}</strong> in the bank</p>
  <p v-if="data.strikes && data.stage !== 'over'" class="marks" :aria-label="`${data.strikes} strikes`"><BigX :count="data.strikes" /></p>
  <p class="how">{{ status }}</p>
</template>

<style scoped>
.bank { display: flex; align-items: center; gap: 0.5em; }
.bank strong { font: 800 calc(4.2 * var(--u)) / 1 var(--body); }
.marks { display: flex; gap: calc(0.5 * var(--u)); --size: calc(3.6 * var(--u)); }
</style>
