<script setup lang="ts">
import { computed } from 'vue'

import type { FeudItem, FeudState } from '../game/formats/feud'
import { chip, mover, teamOf } from './remote'
import type { RemoteProps } from './remote'

const props = defineProps<RemoteProps>()
const move = mover(props)
const round = computed(() => props.view.round!)
const item = computed(() => props.view.host!.round!.item as FeudItem)
const state = computed(() => props.view.host!.round!.state as FeudState)
const name = (id: string | null | undefined) => teamOf(props.view, id)?.name
</script>

<template>
  <div class="stack">
    <!-- Laid out like the big screen, so a long board fits on the phone without scrolling. -->
    <div :class="['answers', { two: item.entries.length > 5 }]" :style="{ '--rows': Math.ceil(item.entries.length / 2) }">
      <button v-for="(entry, index) in item.entries" :key="index" :class="['answer', { up: state.revealed.includes(index) }]" :disabled="state.revealed.includes(index)" @click="move({ kind: 'reveal', index })">
        <span class="place">{{ index + 1 }}</span><span class="text">{{ entry.text }}</span><b>{{ entry.value }}</b>
      </button>
    </div>
    <details class="more">
      <summary>Change who plays or who gets the points</summary>
      <div class="stack">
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
    </details>
  </div>
</template>
