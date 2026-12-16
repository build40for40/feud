<script setup lang="ts">
import { computed } from 'vue'

import type { DangerItem, DangerState } from '../game/formats/danger'
import { showNumber } from '../game/numbers'
import { pictureUrl } from '../room'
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
    <!-- In the same order as the big screen. -->
    <div class="answers">
      <button v-for="(index, place) in state.order" :key="index" :class="['answer', { up: state.revealed.includes(index), trap: state.trap && item.entries[index]!.value === lowest }]" :disabled="state.revealed.includes(index)" @click="move({ kind: 'reveal', index })">
        <span class="place">{{ place + 1 }}</span><img v-if="item.entries[index]!.picture" class="thumb" :src="pictureUrl(view.code, item.entries[index]!.picture!)" alt="" /><span class="text">{{ item.entries[index]!.text }}</span><b>{{ showNumber(item.entries[index]!) }}</b>
      </button>
    </div>
    <details class="more">
      <summary>Change whose turn it is, or the trap</summary>
      <div class="stack">
        <TurnPicker :view="view" :act="act" />
        <div class="chips">
          <button class="btn quiet" :disabled="state.revealed.length === item.entries.length" @click="move({ kind: 'rest' })">Show the rest</button>
          <button class="btn quiet" @click="move({ kind: 'trap', on: !state.trap })">{{ state.trap ? 'Turn the trap off, for the climb' : 'Turn the trap on' }}</button>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.trap { border-color: var(--wrong); }
.trap b { color: var(--wrong); }
</style>
