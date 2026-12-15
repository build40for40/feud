<script setup lang="ts">
import { computed } from 'vue'

import type { View } from '../game/protocol'

/** The countdown, then who was first. Works over any round, or over the lobby. */
const props = defineProps<{ view: View; countdown: number }>()

const order = computed(() =>
  (props.view.buzzer?.buzzes ?? []).map((buzz, index, all) => {
    const player = props.view.players.find((each) => each.id === buzz.playerId)
    return {
      id: buzz.playerId,
      name: player?.name ?? 'Somebody',
      team: props.view.teams.find((team) => team.id === player?.teamId)?.name,
      time: index ? `+${((buzz.ms - all[0]!.ms) / 1000).toFixed(2)}s` : `${(buzz.ms / 1000).toFixed(2)}s`,
      index,
    }
  }),
)
</script>

<template>
  <div v-if="countdown > 0" class="count" aria-live="assertive"><span :key="countdown">{{ Math.min(3, countdown) }}</span></div>
  <ol v-else-if="order.length" :class="['order', { long: order.length > 3 }]">
    <li v-for="entry in order" :key="entry.id" :class="{ winner: entry.index === 0 }" :style="{ '--n': entry.index }">
      <span class="place">{{ entry.index + 1 }}</span>
      <span class="who">{{ entry.name }}<small v-if="entry.team">{{ entry.team }}</small></span>
      <span class="time">{{ entry.time }}</span>
    </li>
  </ol>
  <p v-else class="open">Buzz!</p>
</template>

<style scoped>
.count, .open { display: grid; place-items: center; min-height: 0; }
.count span { display: grid; place-items: center; height: min(100%, calc(25 * var(--u))); aspect-ratio: 1; border-radius: 50%; border: calc(1 * var(--u)) dotted var(--bulb); color: #fff; font: 800 calc(16 * var(--u)) / 1 var(--body); animation: thump 0.95s ease-out; }
.open { color: var(--bulb); font: 800 calc(13 * var(--u)) / 1 var(--body); }
@keyframes thump { from { transform: scale(1.35); } 35% { transform: scale(1); } }
.order { display: grid; align-content: center; gap: calc(1 * var(--u)); width: 100%; }
.order li { display: flex; align-items: center; gap: calc(1.6 * var(--u)); padding: calc(1 * var(--u)) calc(2 * var(--u)); border-radius: calc(0.7 * var(--u)); border: calc(0.22 * var(--u)) solid var(--edge); background: linear-gradient(var(--panel), var(--panel-low)); color: #fff; font-size: calc(2.6 * var(--u)); font-weight: 750; animation: land 0.4s backwards; animation-delay: calc(var(--n) * 0.12s); }
.order .winner { background: var(--bulb); border-color: #fff; color: var(--glass); font-size: calc(4.6 * var(--u)); padding-block: calc(1.8 * var(--u)); }
.order.long { grid-template-columns: 1fr 1fr; gap: calc(0.5 * var(--u)); }
.order.long li { font-size: calc(1.6 * var(--u)); padding-block: calc(0.25 * var(--u)); }
.order.long .winner { grid-column: 1 / -1; font-size: calc(3 * var(--u)); }
@keyframes land { from { transform: scale(1.5); opacity: 0; } }
.place { font-weight: 800; }
.who { flex: 1; min-width: 0; line-height: 1.1; }
.who small { display: block; font-size: 0.5em; font-weight: 600; }
.time { font-variant-numeric: tabular-nums; font-size: 0.75em; }
</style>
