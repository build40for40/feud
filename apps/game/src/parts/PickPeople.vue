<script setup lang="ts">
import { computed } from 'vue'

import { chip } from '../formats/remote'
import type { View } from '../game/protocol'

/** Choosing who goes on the buzzers, by team. */
const props = defineProps<{ view: View }>()
const picked = defineModel<string[]>({ required: true })

const teams = computed(() => props.view.teams.filter((team) => !props.view.round || props.view.round.teams.includes(team.id)))
const on = (id: string) => props.view.players.filter((player) => player.teamId === id)
const toggle = (id: string) => (picked.value = picked.value.includes(id) ? picked.value.filter((each) => each !== id) : [...picked.value, id])
const everyone = () => (picked.value = teams.value.flatMap(({ id }) => on(id).map((player) => player.id)))
</script>

<template>
  <div class="stack">
    <fieldset v-for="team in teams" :key="team.id">
      <legend>{{ team.name }} on the buzzer</legend>
      <div class="chips">
        <button v-for="player in on(team.id)" :key="player.id" class="btn" :aria-pressed="picked.includes(player.id)" :style="picked.includes(player.id) ? chip(view, team.id) : {}" @click="toggle(player.id)">{{ player.name }}{{ player.online ? '' : ' (offline)' }}</button>
        <p v-if="!on(team.id).length" class="soft">Nobody on this team.</p>
      </div>
    </fieldset>
    <div class="chips"><button class="btn quiet" @click="everyone">Put everyone on</button></div>
  </div>
</template>
