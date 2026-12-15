<script setup lang="ts">
import type { Team } from '../game/engine'
import Backdrop from './Backdrop.vue'
import TeamName from './TeamName.vue'

/** Where a team stands: its powers on the front, its score in the window underneath. */
defineProps<{ team: Team; lead?: boolean; dim?: boolean; /** Short and wide, for when there are a lot of them. */ low?: boolean; score?: boolean }>()
</script>

<template>
  <div :class="['podium', { lead, dim, low }]">
    <div class="front">
      <Backdrop :look="team.style" still />
      <div class="name"><TeamName :name="team.name" :look="team.style" :stack="!low" /></div>
      <slot />
    </div>
    <p v-if="score" class="score"><span :key="team.score">{{ team.score.toLocaleString('en-GB') }}</span></p>
  </div>
</template>

<style scoped>
.podium { position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: calc(0.7 * var(--u)); border-radius: calc(1.6 * var(--u)); background: var(--hull); box-shadow: 0 calc(0.6 * var(--u)) calc(2 * var(--u)) rgb(0 0 0 / 0.5); transition: transform 0.5s cubic-bezier(0.2, 1.3, 0.4, 1), filter 0.5s; }
.front { position: relative; flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; align-items: center; gap: calc(1 * var(--u)); padding: calc(1 * var(--u)) calc(0.6 * var(--u)); border-radius: calc(1 * var(--u)) calc(1 * var(--u)) 0 0; color: #fff; }
.front:last-child { border-radius: calc(1 * var(--u)); }
.front > :not(.backdrop) { position: relative; }
.name { width: 100%; height: calc(13 * var(--u)); flex: 0 1 auto; margin: auto 0; min-height: calc(4 * var(--u)); }
.score { flex: none; display: grid; place-items: center; height: calc(8 * var(--u)); border-radius: 0 0 calc(1 * var(--u)) calc(1 * var(--u)); background: var(--glass); color: var(--bulb); font: 800 calc(5.6 * var(--u)) / 1 var(--body); overflow: hidden; }
.score span { animation: bump 0.45s cubic-bezier(0.2, 1.8, 0.4, 1); }
@keyframes bump { from { transform: scale(1.6); } }
.lead { transform: translateY(calc(-1 * var(--u))) scale(1.05); background: var(--bulb); box-shadow: 0 0 calc(3 * var(--u)) var(--bulb); z-index: 1; }
.dim { filter: brightness(0.72) saturate(0.85); }

.low { flex-direction: row; padding: calc(0.45 * var(--u)); border-radius: calc(1 * var(--u)); }
.low .front { border-radius: calc(0.7 * var(--u)) 0 0 calc(0.7 * var(--u)); padding: calc(0.3 * var(--u)); justify-content: center; }
.low .name { height: 100%; min-height: 0; margin: 0; }
.low .score { width: 34%; height: auto; border-radius: 0 calc(0.7 * var(--u)) calc(0.7 * var(--u)) 0; font-size: calc(2.6 * var(--u)); }
.low.lead { transform: scale(1.05); }
</style>
