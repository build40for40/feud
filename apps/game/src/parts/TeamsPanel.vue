<script setup lang="ts">
import { computed, ref } from 'vue'

import type { RemoteProps } from '../formats/remote'
import type { Team } from '../game/engine'
import type { PlayerView } from '../game/protocol'
import { STYLES, STYLE_IDS } from '../game/styles'
import type { StyleId } from '../game/styles'
import { links } from '../room'
import { useDrag } from './drag'

const props = defineProps<RemoteProps & { code: string; hostKey: string }>()

const teams = computed(() => props.view.teams)
const players = computed(() => props.view.players)
const on = (id: string | null) => players.value.filter((player) => player.teamId === id)
/** Everybody in a list, with the people who haven't got a team first. */
const groups = computed(() => [{ team: null, people: on(null) }, ...teams.value.map((team) => ({ team, people: on(team.id) }))])

const { held, drop, grab } = useDrag((kind, id, { list, before }) => {
  if (kind === 'team') props.act({ do: 'moveTeam', teamId: id, before })
  else props.act({ do: 'seat', playerId: id, teamId: list || null, before })
})
const lands = (kind: string, list: string, before: string | null) =>
  held.value?.kind === kind && drop.value?.list === list && drop.value.before === before

/** The arrow keys do the same job as dragging. */
function nudge(list: { id: string }[], id: string, by: -1 | 1, go: (before: string | null) => void) {
  const at = list.findIndex((each) => each.id === id)
  if (by < 0 ? at > 0 : at < list.length - 1) go(list[by < 0 ? at - 1 : at + 2]?.id ?? null)
}
const nudgePlayer = (player: PlayerView, by: -1 | 1) =>
  nudge(on(player.teamId), player.id, by, (before) => props.act({ do: 'seat', playerId: player.id, teamId: player.teamId, before }))
const nudgeTeam = (team: Team, by: -1 | 1) => nudge(teams.value, team.id, by, (before) => props.act({ do: 'moveTeam', teamId: team.id, before }))

const seat = (playerId: string, value: string) => props.act({ do: 'seat', playerId, teamId: value || null, before: null })
function setScore(team: Team, value: string) {
  const score = Number(value)
  if (value.trim() && Number.isInteger(score)) props.act({ do: 'score', teamId: team.id, score })
}
function removeTeam(team: Team) {
  if (!on(team.id).length || confirm(`Remove ${team.name}? Its players go back to waiting.`)) props.act({ do: 'removeTeam', teamId: team.id })
}
function removePlayer(id: string, name: string) {
  if (confirm(`Remove ${name} from the game?`)) props.act({ do: 'removePlayer', playerId: id })
}

const copied = ref('')
async function copy(what: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = what
    setTimeout(() => (copied.value = ''), 2000)
  } catch {
    prompt('Copy this link', text)
  }
}
</script>

<template>
  <section :class="{ dragging: held, folded: held?.kind === 'team' }">
    <div class="chips">
      <button class="btn" @click="copy('join', links.join(code))">{{ copied === 'join' ? 'Copied' : 'Copy the join link' }}</button>
      <button class="btn" @click="copy('remote', links.host(code, hostKey))">{{ copied === 'remote' ? 'Copied' : 'Copy this remote, for you only' }}</button>
    </div>

    <div class="title">
      <h1>Teams</h1>
      <div class="chips">
        <button class="btn" :disabled="!players.length" @click="act({ do: 'shuffle' })">Shuffle</button>
        <button class="btn" @click="act({ do: 'addTeam' })">Add a team</button>
      </div>
    </div>
    <p class="soft">Drag the dots to move people and teams. Whoever is higher up gets suggested for the buzzer first.</p>

    <div class="cards" data-list="team" data-list-id="">
      <div
        v-for="{ team, people } in groups"
        v-show="team || people.length || !players.length || held?.kind === 'player'"
        :key="team?.id ?? ''"
        :data-drag-id="team?.id"
        :class="['card', { loose: !team, held: team && held?.id === team.id, above: team && lands('team', '', team.id), below: team && team === teams[teams.length - 1] && lands('team', '', null), target: held?.kind === 'player' && drop?.list === (team?.id ?? '') }]"
        :style="team ? { borderColor: STYLES[team.style].solid } : {}"
      >
        <div class="head">
          <button v-if="team" class="grip" :aria-label="`Move ${team.name}. Drag, or use the up and down arrow keys.`" @pointerdown="grab($event, 'team', team.id, team.name)" @keydown.up.prevent="nudgeTeam(team, -1)" @keydown.down.prevent="nudgeTeam(team, 1)" />
          <h2>{{ team?.name ?? 'Waiting for a team' }}</h2>
          <strong v-if="team">{{ team.score }}</strong>
        </div>

        <ul class="people" data-list="player" :data-list-id="team?.id ?? ''">
          <li
            v-for="player in people"
            :key="player.id"
            :data-drag-id="player.id"
            :class="{ held: held?.id === player.id, above: lands('player', team?.id ?? '', player.id) }"
          >
            <button class="grip" :aria-label="`Move ${player.name}. Drag, or use the up and down arrow keys.`" @pointerdown="grab($event, 'player', player.id, player.name)" @keydown.up.prevent="nudgePlayer(player, -1)" @keydown.down.prevent="nudgePlayer(player, 1)" />
            <span :class="['dot', { on: player.online }]" :title="player.online ? 'Connected' : 'Offline'" />
            <span class="who">{{ player.name }}</span>
            <select class="field" :value="player.teamId ?? ''" :aria-label="`Team for ${player.name}`" @change="seat(player.id, ($event.target as HTMLSelectElement).value)">
              <option value="">No team</option>
              <option v-for="each in teams" :key="each.id" :value="each.id">{{ each.name }}</option>
            </select>
            <button class="btn quiet small" :aria-label="`Remove ${player.name}`" @click="removePlayer(player.id, player.name)">✕</button>
          </li>
          <li v-if="!people.length" :class="['soft', 'empty']">{{ players.length ? 'Nobody yet. Drag someone here.' : 'Nobody yet. They appear here as they join.' }}</li>
          <li v-else-if="lands('player', team?.id ?? '', null)" class="end" aria-hidden="true" />
        </ul>

        <details v-if="team">
          <summary>Name, look and score</summary>
          <div class="edit">
            <label>Name <input class="field" :value="team.name" maxlength="24" @change="act({ do: 'editTeam', teamId: team.id, name: ($event.target as HTMLInputElement).value })" /></label>
            <div class="pair">
              <label>Look
                <select class="field" :value="team.style" @change="act({ do: 'editTeam', teamId: team.id, style: ($event.target as HTMLSelectElement).value as StyleId })">
                  <option v-for="id in STYLE_IDS" :key="id" :value="id">{{ STYLES[id].name }}</option>
                </select>
              </label>
              <label>Score <input class="field" type="number" :value="team.score" @change="setScore(team, ($event.target as HTMLInputElement).value)" /></label>
            </div>
            <div class="chips">
              <button class="btn quiet" @click="copy(team.id, links.backgrounds(code, team.id))">{{ copied === team.id ? 'Copied' : 'Copy background link' }}</button>
              <button v-if="teams.length > 1" class="btn quiet" @click="removeTeam(team)">Remove</button>
            </div>
          </div>
        </details>
      </div>
    </div>

    <p v-if="held" class="ghost" aria-hidden="true" :style="{ transform: `translate(${held.x + 14}px, ${held.y - 22}px)` }">{{ held.label }}</p>
  </section>
</template>

<style scoped>
h1 { font-size: 1.7rem; }
h2 { flex: 1; min-width: 0; font-size: 1.3rem; overflow-wrap: anywhere; }
.title { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 8px; }
.dragging { user-select: none; -webkit-user-select: none; cursor: grabbing; }
.cards { display: grid; gap: 14px; }
.card { position: relative; min-width: 0; padding: 8px 12px 10px; border: 2px solid var(--soft); border-left-width: 12px; border-radius: 8px; background: var(--paper); }
.card.loose { border-style: dashed; border-left-width: 2px; }
.card.target { background: var(--shade); }
.head { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.head strong { font-size: 1.3rem; font-weight: 800; }
.folded .people, .folded details, .folded .loose { display: none; }
.people li { position: relative; display: grid; grid-template-columns: auto auto minmax(0, 1fr) minmax(0, 9rem) auto; align-items: center; gap: 8px; padding: 3px 0; }
.people .empty { display: block; padding: 8px 0; }
.who { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--soft); }
.dot.on { background: #16803c; border-color: #16803c; }
.small { min-width: 44px; padding: 6px; }
/* Six dots. Dragging starts here only, so the rest of the page still scrolls. */
.grip { flex: none; width: 32px; height: 44px; margin-left: -6px; border: 0; border-radius: 6px; background: radial-gradient(circle, var(--soft) 2px, transparent 2.6px) 0 0 / 8px 8px content-box; padding: 10px 8px; cursor: grab; touch-action: none; }
.held { opacity: 0.35; }
.above::before, .below::after, .end::before { content: ''; position: absolute; z-index: 1; left: 0; right: 0; height: 4px; border-radius: 2px; background: var(--action); }
li.above::before { top: -2px; }
.people .end { display: block; padding: 0; height: 0; }
.end::before { top: -2px; }
.card.above::before { top: -11px; left: -12px; }
.card.below::after { bottom: -11px; left: -12px; }
summary { min-height: 40px; display: inline-flex; align-items: center; cursor: pointer; color: var(--soft); text-decoration: underline; text-underline-offset: 3px; }
.edit { display: grid; gap: 10px; padding-bottom: 4px; }
.edit label { display: grid; gap: 4px; font-weight: 650; font-size: 0.95rem; }
.pair { display: grid; grid-template-columns: 1fr 7rem; gap: 10px; }
.ghost { position: fixed; z-index: 20; inset: 0 auto auto 0; max-width: 70vw; padding: 8px 14px; border-radius: 8px; background: var(--ink); color: var(--paper); font-weight: 700; pointer-events: none; }
</style>
