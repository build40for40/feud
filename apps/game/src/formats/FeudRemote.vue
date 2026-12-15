<script setup lang="ts">
import { computed } from 'vue'

import { MAX_STRIKES } from '../game/formats/feud'
import type { FeudItem, FeudState } from '../game/formats/feud'
import { chip, mover, teamOf } from './remote'
import type { RemoteProps } from './remote'

const props = defineProps<RemoteProps>()
const move = mover(props)
const round = computed(() => props.view.round!)
const item = computed(() => props.view.host!.round!.item as FeudItem)
const state = computed(() => props.view.host!.round!.state as FeudState)
const name = (id: string | null | undefined) => teamOf(props.view, id)?.name

const hint = computed(() => {
  const { stage, strikes } = state.value
  if (stage === 'faceoff') return "Take their answer. Tap it if it's on the board, or tap Wrong. Then choose who plays."
  if (stage === 'steal') {
    const who = round.value.teams.length === 2 ? `${name(round.value.lead)} get` : 'The other teams get'
    return `Three strikes. ${who} one guess. If it's on the board, tap it and give them the points. If not, ${name(round.value.control)} keep them.`
  }
  if (stage === 'play') return strikes >= MAX_STRIKES ? "Three strikes, so that's the end of the round." : `${name(round.value.control)} are guessing.`
  return 'Round over. Tap any answers nobody got.'
})
</script>

<template>
  <div class="stack">
    <p class="hint" role="status">{{ hint }}</p>
    <div class="answers">
      <button v-for="(entry, index) in item.entries" :key="index" :class="['answer', { up: state.revealed.includes(index) }]" :disabled="state.revealed.includes(index)" @click="move({ kind: 'reveal', index })">
        <span class="place">{{ index + 1 }}</span><span class="text">{{ entry.text }}</span><b>{{ entry.value }}</b>
      </button>
    </div>
    <button v-if="state.stage !== 'over'" class="btn wrong wide big" @click="move({ kind: 'strike' })">
      Wrong{{ state.stage === 'play' ? `, strike ${Math.min(MAX_STRIKES, state.strikes + 1)}` : '' }}
    </button>
    <fieldset>
      <legend>Who plays the board?</legend>
      <div class="chips">
        <button v-for="id in round.teams" :key="id" class="btn" :aria-pressed="round.control === id" :style="round.control === id ? chip(view, id) : {}" @click="move({ kind: 'play', teamId: id })">{{ name(id) }}</button>
      </div>
    </fieldset>
    <fieldset v-if="state.stage !== 'over'">
      <legend>Give the {{ state.bank }} points to</legend>
      <div class="chips">
        <button v-for="id in round.teams" :key="id" class="btn" :style="chip(view, id)" @click="move({ kind: 'award', teamId: id })">{{ name(id) }}</button>
        <button class="btn quiet" @click="move({ kind: 'award', teamId: null })">Nobody</button>
      </div>
    </fieldset>
  </div>
</template>

<style scoped>
.hint { font-weight: 650; }
.big { min-height: 58px; font-size: 1.2rem; }
</style>
