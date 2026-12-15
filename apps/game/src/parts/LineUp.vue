<script setup lang="ts">
import { computed } from 'vue'

import { chip, teamOf } from '../formats/remote'
import type { View } from '../game/protocol'

/** Who is on which team, for a host who can't be expected to remember. */
const props = defineProps<{ view: View }>()

const first = computed(() => (props.view.buzzer?.settled ? props.view.buzzer.buzzes[0]?.playerId : undefined))
const teams = computed(() =>
  props.view.round!.teams.flatMap((id) => {
    const team = teamOf(props.view, id)
    return team ? [{ ...team, people: props.view.players.filter((player) => player.teamId === id) }] : []
  }),
)
</script>

<template>
  <ul :class="['line-up', { one: teams.length === 1 }]" aria-label="Who's on which team">
    <li v-for="team in teams" :key="team.id" :class="{ lead: view.round!.lead === team.id }" :style="chip(view, team.id)">
      <strong>{{ team.name }}</strong>
      <p v-if="team.people.length">
        <template v-for="(player, index) in team.people" :key="player.id"><template v-if="index">, </template><mark v-if="player.id === first">{{ player.name }}<span class="sr"> buzzed first</span></mark><template v-else>{{ player.name }}</template></template>
      </p>
      <p v-else>Nobody yet</p>
    </li>
  </ul>
</template>

<style scoped>
/* Sits under the tabs, so it's there however far down the round goes. */
.line-up { position: sticky; top: 47px; z-index: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; max-height: 30dvh; margin: 0 -16px; padding: 6px 16px; overflow-y: auto; background: var(--paper); }
.one { grid-template-columns: 1fr; }
li { padding: 5px 10px; border-radius: 8px; border: 3px solid transparent; background-clip: padding-box; line-height: 1.25; overflow-wrap: anywhere; }
/* Whoever's in charge of the round. */
.line-up .lead { border-color: var(--ink) !important; }
strong { font-weight: 800; }
p { font-size: 0.95rem; }
mark { padding: 0 5px; border-radius: 4px; background: var(--paper); color: var(--ink); font-weight: 750; }
</style>
