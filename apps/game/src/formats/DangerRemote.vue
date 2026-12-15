<script setup lang="ts">
import { computed } from 'vue'

import type { DangerItem, DangerState } from '../game/formats/danger'
import { showNumber } from '../game/numbers'
import TurnPicker from './TurnPicker.vue'
import { mover } from './remote'
import type { RemoteProps } from './remote'

const props = defineProps<RemoteProps>()
const move = mover(props)
const item = computed(() => props.view.host!.round!.item as DangerItem)
const state = computed(() => props.view.host!.round!.state as DangerState)
const lowest = computed(() => Math.min(...item.value.entries.map((entry) => entry.value)))
</script>

<template>
  <div class="stack">
    <p class="hint" role="status">
      {{ state.sprung ? 'They found the trap. Call the penalty, then use Points.' : state.trap ? 'Tap what they pick. The lowest sets off the big X.' : 'Tap what they pick. Nothing is a trap, you call who is out.' }}
    </p>
    <!-- In the same order as the big screen. -->
    <div class="answers">
      <button v-for="(index, place) in state.order" :key="index" :class="['answer', { up: state.revealed.includes(index), trap: state.trap && item.entries[index]!.value === lowest }]" :disabled="state.revealed.includes(index)" @click="move({ kind: 'reveal', index })">
        <span class="place">{{ place + 1 }}</span><span class="text">{{ item.entries[index]!.text }}</span><b>{{ showNumber(item.entries[index]!) }}</b>
      </button>
    </div>
    <TurnPicker :view="view" :act="act" />
    <div class="chips">
      <button class="btn quiet" :disabled="state.revealed.length === item.entries.length" @click="move({ kind: 'rest' })">Show the rest</button>
      <button class="btn quiet" @click="move({ kind: 'trap', on: !state.trap })">{{ state.trap ? 'Turn the trap off, for the climb' : 'Turn the trap on' }}</button>
    </div>
  </div>
</template>

<style scoped>
.hint { font-weight: 650; }
.trap { border-color: var(--wrong); }
.trap b { color: var(--wrong); }
</style>
