<script setup lang="ts">
import { computed, ref } from 'vue'

import { chip, teamOf } from '../formats/remote'
import type { RemoteProps } from '../formats/remote'

const props = defineProps<RemoteProps & { now: number }>()

const teams = computed(() => props.view.teams.filter((team) => !props.view.round || props.view.round.teams.includes(team.id)))
const on = (id: string) => props.view.players.filter((player) => player.teamId === id)
/** One from each team: whoever is here and has had the fewest goes. */
const fair = () =>
  teams.value.flatMap(({ id }) => {
    const [first] = [...on(id)].sort((a, b) => Number(b.online) - Number(a.online) || a.turns - b.turns)
    return first ? [first.id] : []
  })
const picked = ref<string[]>(fair())
const toggle = (id: string) => (picked.value = picked.value.includes(id) ? picked.value.filter((each) => each !== id) : [...picked.value, id])
const everyone = () => (picked.value = teams.value.flatMap(({ id }) => on(id).map((player) => player.id)))

const buzzer = computed(() => props.view.buzzer)
const counting = computed(() => !!buzzer.value?.up && props.now < buzzer.value.openAt)
const order = computed(() =>
  (buzzer.value?.buzzes ?? []).map((buzz) => {
    const player = props.view.players.find((each) => each.id === buzz.playerId)
    return { id: buzz.playerId, name: player?.name ?? 'Somebody', teamId: player?.teamId, time: (buzz.ms / 1000).toFixed(2) }
  }),
)
</script>

<template>
  <div class="stack">
    <template v-if="buzzer?.up || order.length">
      <p v-if="!order.length" role="status"><strong>{{ counting ? 'Counting down.' : 'Buzzers are open.' }}</strong></p>
      <ol class="order"><li v-for="entry in order" :key="entry.id"><b :style="chip(view, entry.teamId)">{{ entry.name }}</b> {{ entry.time }}s</li></ol>
      <div class="chips">
        <button v-if="buzzer?.up" class="btn" @click="act({ do: 'clearBuzzer' })">{{ order.length ? 'Take it off the screen' : 'Cancel' }}</button>
        <button class="btn quiet" :disabled="counting" @click="act({ do: 'arm', contestants: buzzer!.contestants, again: true })">Same people, buzz again</button>
      </div>
    </template>
    <template v-if="!buzzer?.up">
      <fieldset v-for="team in teams" :key="team.id">
        <legend>{{ teamOf(view, team.id)?.name }}</legend>
        <div class="chips">
          <button v-for="player in on(team.id)" :key="player.id" class="btn" :aria-pressed="picked.includes(player.id)" :style="picked.includes(player.id) ? chip(view, team.id) : {}" @click="toggle(player.id)">{{ player.name }}{{ player.online ? '' : ' (offline)' }}</button>
          <p v-if="!on(team.id).length" class="soft">Nobody on this team.</p>
        </div>
      </fieldset>
      <div class="row">
        <button class="btn main grow" :disabled="!picked.length" @click="act({ do: 'arm', contestants: picked })">Start the countdown</button>
        <button class="btn quiet" @click="everyone">Pick everyone</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.grow { flex: 1; }
.order li { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 1.15rem; }
.order b { padding: 4px 12px; border-radius: 8px; background: var(--ink); color: var(--paper); }
</style>
