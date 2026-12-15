<script setup lang="ts">
import { computed } from 'vue'

import { averages } from '../game/formats/average'
import type { AverageItem, AverageState } from '../game/formats/average'
import { showAverage, showNumber } from '../game/numbers'
import { mover, teamOf } from './remote'
import type { RemoteProps } from './remote'

const props = defineProps<RemoteProps>()
const move = mover(props)
const live = computed(() => props.view.host!.round!)
const item = computed(() => live.value.item as AverageItem)
const state = computed(() => live.value.state as AverageState)
const playing = computed(() =>
  props.view.players.flatMap(({ id, name, teamId }) => (teamId && props.view.round!.teams.includes(teamId) ? [{ id, name, teamId }] : [])),
)
const rows = computed(() => averages(props.view.round!.teams, playing.value, live.value.guesses, item.value.answer.value))
const guessesOf = (teamId: string) =>
  playing.value.filter((player) => player.teamId === teamId && player.id in live.value.guesses).map((player) => `${player.name} ${showNumber({ value: live.value.guesses[player.id]! })}`)
</script>

<template>
  <div class="stack">
    <p>The answer is <strong>{{ showNumber(item.answer) }}</strong>.{{ state.answer ? '' : ' Only you can see it.' }}</p>
    <ul class="rows">
      <li v-for="row in rows" :key="row.teamId">
        <p class="line"><strong>{{ teamOf(view, row.teamId)?.name }}</strong><span v-if="row.closest" class="closest">closest</span><b>{{ row.average === null ? 'no guesses' : showAverage(row.average) }}</b></p>
        <p class="soft">{{ guessesOf(row.teamId).join(', ') }}</p>
      </li>
    </ul>
    <button v-if="state.averages" class="btn quiet" @click="move({ kind: 'reopen' })">Let them guess again</button>
  </div>
</template>

<style scoped>
.rows li { padding: 10px 0; border-top: 2px solid var(--shade); }
.line { display: flex; gap: 10px; align-items: baseline; }
.line b { margin-left: auto; font-size: 1.2rem; }
.closest { padding: 1px 8px; border-radius: 6px; background: var(--ink); color: var(--paper); font-size: 0.9rem; font-weight: 650; }
</style>
