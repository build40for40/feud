<script setup lang="ts">
import { computed } from 'vue'

import type { AverageView } from '../game/formats/average'
import { showAverage, showNumber } from '../game/numbers'
import type { View } from '../game/protocol'
import Backdrop from '../parts/Backdrop.vue'
import TeamName from '../parts/TeamName.vue'
import { pictureUrl } from '../room'

const props = defineProps<{ view: View }>()
const data = computed(() => props.view.round!.data as AverageView)
const playing = computed(() => props.view.players.filter((player) => player.teamId && props.view.round!.teams.includes(player.teamId)))
const rows = computed(() =>
  (data.value.teams ?? []).map((row) => ({ ...row, team: props.view.teams.find((team) => team.id === row.teamId)! })).filter((row) => row.team),
)
</script>

<template>
  <div v-if="!data.teams" :class="['guesses', { pictured: data.picture }]">
    <img v-if="data.picture" :src="pictureUrl(view.code, data.picture)" alt="" />
    <p class="tally"><strong>{{ data.guessed.length }}</strong> of {{ playing.length }} guesses in</p>
    <ul class="names">
      <li v-for="player in playing" :key="player.id" :class="{ in: data.guessed.includes(player.id) }">{{ player.name }}</li>
    </ul>
  </div>
  <div v-else class="results">
    <p :key="data.answer ? 'up' : 'down'" :class="['answer', { up: data.answer }]"><span>The answer</span><strong>{{ data.answer ? showNumber(data.answer) : '?' }}</strong></p>
    <ul :class="{ many: rows.length > 4 }">
      <li v-for="row in rows" :key="row.teamId" :class="{ closest: row.closest, lost: data.answer && !row.closest }">
        <div class="plate"><Backdrop :look="row.team.style" still /><div class="plate-name"><TeamName :name="row.team.name" :look="row.team.style" /></div></div>
        <span class="value">{{ row.average === null ? 'No guesses' : showAverage(row.average) }}</span>
        <span v-if="row.closest" class="crown">Closest!</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.guesses { display: grid; align-content: center; justify-items: center; gap: calc(2 * var(--u)); min-height: 0; }
.tally { padding: calc(0.8 * var(--u)) calc(2.4 * var(--u)); border-radius: calc(0.7 * var(--u)); color: #fff; font-size: calc(3 * var(--u)); font-weight: 650; }
.tally strong { color: var(--bulb); font-size: calc(6 * var(--u)); font-weight: 800; }
.names { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(0.7 * var(--u)); }
.names li { padding: calc(0.35 * var(--u)) calc(1.1 * var(--u)); border-radius: calc(0.5 * var(--u)); background: var(--hull); color: #b9c4ff; font-size: calc(1.7 * var(--u)); font-weight: 700; }
.names .in { background: var(--paper); color: var(--ink); }
/* The picture takes the room, and the count squeezes in underneath. */
.pictured { grid-template: minmax(0, 1fr) auto / auto minmax(0, 1fr); align-content: stretch; align-items: center; gap: calc(1 * var(--u)) calc(1.4 * var(--u)); }
.pictured img { grid-column: 1 / -1; display: block; width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.pictured .tally { padding: 0; font-size: calc(1.8 * var(--u)); white-space: nowrap; }
.pictured .tally strong { font-size: calc(3 * var(--u)); }
.pictured .names { justify-content: flex-start; justify-self: start; gap: calc(0.4 * var(--u)); }
.pictured .names li { padding: calc(0.2 * var(--u)) calc(0.7 * var(--u)); font-size: calc(1.3 * var(--u)); }
.results { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: calc(1.2 * var(--u)); min-height: 0; }
.answer { display: flex; align-items: center; justify-content: center; gap: calc(2 * var(--u)); padding: calc(0.7 * var(--u)) calc(2 * var(--u)); border-radius: calc(0.7 * var(--u)); border: calc(0.22 * var(--u)) solid var(--bulb); color: #fff; background: none; font-size: calc(2.2 * var(--u)); }
.answer.up { animation: pop 0.45s cubic-bezier(0.2, 1.8, 0.4, 1); }
.answer strong { color: var(--bulb); font-size: calc(5 * var(--u)); line-height: 1; font-weight: 800; }
@keyframes pop { from { transform: scale(0.4); } }
.results ul { display: grid; grid-auto-rows: minmax(0, calc(8 * var(--u))); align-content: center; gap: calc(0.8 * var(--u)); min-height: 0; }
.results .many { grid-template-columns: 1fr 1fr; }
.results li { display: flex; align-items: center; gap: calc(1.6 * var(--u)); border-radius: calc(0.7 * var(--u)); border: calc(0.22 * var(--u)) solid var(--edge); background: linear-gradient(var(--panel), var(--panel-low)); color: #fff; overflow: hidden; }
.plate { position: relative; width: 45%; height: 100%; overflow: hidden; }
.plate-name { position: relative; height: 100%; padding: calc(0.6 * var(--u)) calc(1 * var(--u)); }
.value { font-size: calc(4 * var(--u)); font-weight: 800; line-height: 1; }
.many .value { font-size: calc(2.4 * var(--u)); }
.crown { margin-left: auto; padding-right: calc(1.6 * var(--u)); color: var(--bulb); font: 800 calc(2.6 * var(--u)) / 1 var(--body); }
.many .crown { font-size: calc(1.6 * var(--u)); }
.results .closest { outline: calc(0.5 * var(--u)) solid var(--bulb); box-shadow: 0 0 calc(3 * var(--u)) var(--bulb); }
.lost .plate { filter: brightness(0.55) saturate(0.6); }
.results .lost { background: var(--hull); }
.lost .value { color: #b9c4ff; }
</style>
