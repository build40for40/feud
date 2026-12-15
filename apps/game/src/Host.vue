<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { REMOTES } from './formats/remotes'
import { chip } from './formats/remote'
import { nextItem, suggestPair } from './game/engine'
import type { Item, Team } from './game/engine'
import { FORMATS, nameOf } from './game/formats'
import { STYLES, STYLE_IDS } from './game/styles'
import type { StyleId } from './game/styles'
import BuzzerPanel from './parts/BuzzerPanel.vue'
import PointsPanel from './parts/PointsPanel.vue'
import RunningOrder from './parts/RunningOrder.vue'
import { links, storage, useRoom } from './room'

const props = defineProps<{ code: string; hostKey: string }>()
const { view, error, gone, online, now, act } = useRoom(props.code, 'host', props.hostKey)

type Tab = 'game' | 'teams' | 'rounds'
const tab = ref<Tab>('teams')
const TABS: [Tab, string][] = [['game', 'Game'], ['teams', 'Teams'], ['rounds', 'Rounds']]
/** The panel open above the dock, on top of whatever else is going on. */
const panel = ref<'points' | 'buzzer' | null>(null)
const toggle = (which: 'points' | 'buzzer') => (panel.value = panel.value === which ? null : which)

watch(view, (next, before) => {
  if (!next?.host || before) return
  storage.set('feud-host', `${props.code}#${props.hostKey}`)
  if (next.round || next.host.history.length) tab.value = 'game'
})

const teams = computed(() => view.value?.teams ?? [])
const players = computed(() => view.value?.players ?? [])
const round = computed(() => view.value?.round ?? null)
const host = computed(() => view.value?.host ?? null)
const on = (id: string) => players.value.filter((player) => player.teamId === id)
const waiting = computed(() => players.value.filter((player) => !player.teamId))
const isPlayed = (item: Item) => !!host.value?.history.some((past) => past.itemId === item.id)
const label = (item: Item) => (item.format === 'final' ? 'Final starts here' : nameOf(item))

// What's next. It follows the running order until the host taps something else.
const nextId = ref('')
const picked = ref<string[]>([])
const next = computed(() => host.value?.items.find((item) => item.id === nextId.value) ?? null)
function suggestTeams() {
  if (!next.value || next.value.format === 'final' || !host.value) return
  picked.value = FORMATS[next.value.format].suits === 'pair' ? suggestPair(teams.value, host.value.history) : teams.value.map((team) => team.id)
}
watch(
  () => [host.value?.history.length, host.value?.items.map((item) => item.id).join()],
  ([length], [oldLength]) => {
    if (!host.value) return
    if (length !== oldLength || !next.value) nextId.value = nextItem(host.value.items, host.value.history)?.id ?? ''
  },
)
watch(() => [nextId.value, teams.value.map((team) => team.id).join(), host.value?.history.length], suggestTeams)
const toggleTeam = (id: string) => (picked.value = picked.value.includes(id) ? picked.value.filter((each) => each !== id) : [...picked.value, id])
const topTwo = () => (picked.value = [...teams.value].sort((a, b) => b.score - a.score).slice(0, 2).map((team) => team.id))

function startNext() {
  act({ do: 'start', itemId: nextId.value, teams: picked.value })
  panel.value = null
  scrollTo({ top: 0 })
}

const seat = (playerId: string, value: string) => act({ do: 'seat', playerId, teamId: value || null })
function setScore(team: Team, value: string) {
  const score = Number(value)
  if (value.trim() && Number.isInteger(score)) act({ do: 'score', teamId: team.id, score })
}
function removeTeam(team: Team) {
  if (!on(team.id).length || confirm(`Remove ${team.name}? Its players go back to waiting.`)) act({ do: 'removeTeam', teamId: team.id })
}
function removePlayer(id: string, name: string) {
  if (confirm(`Remove ${name} from the game?`)) act({ do: 'removePlayer', playerId: id })
}
function newNight() {
  if (confirm('Start a new night? Scores go back to zero and every round counts as unplayed. Teams, players and the running order stay.')) act({ do: 'newNight' })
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
  <main v-if="gone" class="host"><h1>{{ gone }}</h1><a class="btn" href="?">Go to the front page</a></main>
  <main v-else-if="!view || !host" class="host"><p>Connecting to {{ code }}.</p></main>

  <main v-else class="host">
    <header>
      <p class="room">{{ code }}</p>
      <a class="btn" :href="links.screen(code)" target="_blank" rel="noopener">Open the big screen</a>
      <button class="btn" :disabled="!host.canUndo" @click="act({ do: 'undo' })">Undo</button>
    </header>
    <nav aria-label="Host remote">
      <button v-for="[id, name] in TABS" :key="id" :aria-current="tab === id ? 'page' : undefined" @click="tab = id">{{ name }}</button>
    </nav>
    <p v-if="!online" class="bar" role="status">Reconnecting</p>
    <p v-else-if="error" class="bar" role="alert">{{ error }}</p>

    <!-- Game -->
    <section v-if="tab === 'game'" class="part">
      <div v-if="round && host.round" class="stack live">
        <div>
          <p class="soft">Round {{ round.number }}, {{ round.label }}</p>
          <h1>{{ host.round.item.text }}</h1>
        </div>
        <template v-if="round.showAt === null">
          <p>Only you can see the question so far.</p>
          <button v-if="FORMATS[round.format].buzzerShows" class="btn main wide" @click="panel = 'buzzer'">Choose who buzzes</button>
          <button :class="['btn', 'wide', { main: !FORMATS[round.format].buzzerShows }]" @click="act({ do: 'show' })">{{ FORMATS[round.format].buzzerShows ? 'Show it without the buzzer' : 'Show it to everyone' }}</button>
        </template>
        <component :is="REMOTES[round.format]" v-else :key="round.id" :view="view" :act="act" />
      </div>

      <div v-if="host.items.length" :class="['stack', { after: round }]">
        <h2>{{ round ? 'Up next' : view.scene === 'final' ? 'The final. Up next' : 'Up next' }}</h2>
        <template v-if="next">
          <p><strong>{{ next.text }}</strong><br /><span class="soft">{{ label(next) }}{{ next.format === 'final' ? '. Shows the title and the scores.' : `. ${FORMATS[next.format].blurb}` }}</span></p>
          <fieldset v-if="next.format !== 'final'">
            <legend>Who's playing?</legend>
            <div class="chips">
              <button v-for="team in teams" :key="team.id" class="btn" :aria-pressed="picked.includes(team.id)" :style="picked.includes(team.id) ? chip(view, team.id) : {}" @click="toggleTeam(team.id)">{{ team.name }}, {{ team.score }}</button>
              <template v-if="teams.length > 2">
                <button class="btn quiet" @click="picked = teams.map((team) => team.id)">All teams</button>
                <button class="btn quiet" @click="topTwo">Top two</button>
              </template>
            </div>
          </fieldset>
          <button :class="['btn', 'wide', { main: !round }]" :disabled="next.format !== 'final' && !picked.length" @click="startNext">{{ next.format === 'final' ? 'Start the final' : round ? 'Leave this round and start it' : 'Bring the teams up' }}</button>
        </template>
        <p v-else>That's the whole running order. Tap one below to play it again, or add a spare in Rounds.</p>
        <details :open="!next || undefined">
          <summary>Jump to another round</summary>
          <ol class="jump">
            <li v-for="item in host.items" :key="item.id">
              <button :aria-pressed="item.id === nextId" :class="{ done: isPlayed(item), final: item.format === 'final' }" @click="nextId = item.id">{{ item.text }}<span>{{ label(item) }}{{ isPlayed(item) ? ', played' : '' }}</span></button>
            </li>
          </ol>
        </details>
      </div>
      <div v-else-if="!round" class="stack">
        <h1>Add some rounds first</h1>
        <button class="btn main" @click="tab = 'rounds'">Go to rounds</button>
      </div>

      <div class="stack after">
        <h2>{{ round ? 'Leave the round' : 'On the big screen' }}</h2>
        <div class="chips">
          <button class="btn quiet" :aria-pressed="view.scene === 'scores'" @click="act({ do: 'scene', scene: 'scores' })">Show the scores</button>
          <button class="btn quiet" :aria-pressed="view.scene === 'lobby'" @click="act({ do: 'scene', scene: 'lobby' })">Show the lobby</button>
          <button class="btn quiet" :aria-pressed="view.scene === 'winner'" @click="act({ do: 'scene', scene: 'winner' })">Crown the winner</button>
          <button class="btn quiet" @click="newNight">Start a new night</button>
        </div>
      </div>
    </section>

    <!-- Teams -->
    <section v-else-if="tab === 'teams'" class="part">
      <div class="chips">
        <button class="btn" @click="copy('join', links.join(code))">{{ copied === 'join' ? 'Copied' : 'Copy the join link' }}</button>
        <button class="btn" @click="copy('remote', links.host(code, hostKey))">{{ copied === 'remote' ? 'Copied' : 'Copy this remote, for you only' }}</button>
      </div>

      <div class="title"><h1>Players</h1><button class="btn" :disabled="!players.length" @click="act({ do: 'shuffle' })">Shuffle into teams</button></div>
      <p v-if="!players.length" class="soft">Nobody yet. They appear here as they join.</p>
      <p v-else-if="waiting.length">{{ waiting.length }} waiting for a team.</p>
      <ul class="people">
        <li v-for="player in [...waiting, ...players.filter((each) => each.teamId)]" :key="player.id">
          <span :class="['dot', { on: player.online }]" :title="player.online ? 'Connected' : 'Offline'" />
          <span class="who">{{ player.name }}</span>
          <select class="field" :value="player.teamId ?? ''" :aria-label="`Team for ${player.name}`" @change="seat(player.id, ($event.target as HTMLSelectElement).value)">
            <option value="">No team</option>
            <option v-for="team in teams" :key="team.id" :value="team.id">{{ team.name }}</option>
          </select>
          <button class="btn quiet small" :aria-label="`Remove ${player.name}`" @click="removePlayer(player.id, player.name)">✕</button>
        </li>
      </ul>

      <div class="title"><h1>Teams</h1><button class="btn" @click="act({ do: 'addTeam' })">Add a team</button></div>
      <div v-for="team in teams" :key="team.id" class="team" :style="{ borderColor: STYLES[team.style].solid }">
        <label>Name <input class="field" :value="team.name" maxlength="24" @change="act({ do: 'editTeam', teamId: team.id, name: ($event.target as HTMLInputElement).value })" /></label>
        <div class="pair">
          <label>Look
            <select class="field" :value="team.style" @change="act({ do: 'editTeam', teamId: team.id, style: ($event.target as HTMLSelectElement).value as StyleId })">
              <option v-for="id in STYLE_IDS" :key="id" :value="id">{{ STYLES[id].name }}</option>
            </select>
          </label>
          <label>Score <input class="field" type="number" :value="team.score" @change="setScore(team, ($event.target as HTMLInputElement).value)" /></label>
        </div>
        <p class="soft">{{ on(team.id).map((player) => player.name).join(', ') || 'Nobody yet' }}</p>
        <div class="chips">
          <button class="btn quiet" @click="copy(team.id, links.backgrounds(code, team.id))">{{ copied === team.id ? 'Copied' : 'Copy background link' }}</button>
          <button v-if="teams.length > 1" class="btn quiet" @click="removeTeam(team)">Remove</button>
        </div>
      </div>
    </section>

    <!-- Rounds -->
    <section v-else class="part"><RunningOrder :items="host.items" :history="host.history" @save="act({ do: 'items', items: $event })" /></section>

    <!-- Always there, whatever else is happening. -->
    <aside class="dock" aria-label="Controls">
      <div v-if="panel" class="panel">
        <PointsPanel v-if="panel === 'points'" :view="view" :act="act" />
        <BuzzerPanel v-else :key="round?.id" :view="view" :act="act" :now="now" />
      </div>
      <div class="keys">
        <button :aria-expanded="panel === 'points'" @click="toggle('points')">Points</button>
        <button :aria-expanded="panel === 'buzzer'" @click="toggle('buzzer')">Buzzer</button>
        <button @click="act({ do: 'sound', kind: 'reveal' })">Bell</button>
        <button class="x" @click="act({ do: 'sound', kind: 'strike' })">Big X</button>
      </div>
    </aside>
  </main>
</template>

<style scoped>
.host { max-width: 40rem; margin: 0 auto; padding: 12px 16px 120px; }
header { display: flex; align-items: center; gap: 8px; }
.room { font-size: 1.6rem; font-weight: 800; letter-spacing: 0.06em; margin-right: auto; }
header .btn { font-size: 0.95rem; padding: 6px 12px; }
nav { position: sticky; top: 0; z-index: 2; display: grid; grid-template-columns: repeat(3, 1fr); margin: 12px -16px 0; background: var(--paper); border-bottom: 2px solid var(--ink); }
nav button { min-height: 48px; border: 0; background: none; font-weight: 650; }
nav button[aria-current] { background: var(--ink); color: var(--paper); }
.bar { margin: 12px 0 0; padding: 10px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 650; }
.part { display: grid; gap: 16px; padding-top: 18px; }
.part > * { min-width: 0; }
h1 { font-size: 1.7rem; }
h2 { font-size: 1.4rem; }
.after { margin-top: 14px; padding-top: 18px; border-top: 2px solid var(--ink); }
.btn[aria-pressed='true'].quiet { border-color: var(--ink); }
summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.jump button { width: 100%; min-height: 52px; padding: 8px 12px; display: grid; border: 2px solid transparent; border-bottom-color: var(--shade); background: none; text-align: left; font-weight: 650; overflow-wrap: anywhere; }
.jump span { font-weight: 400; font-size: 0.95rem; }
.jump .done { color: var(--soft); }
.jump .final { background: var(--ink); color: var(--paper); border-radius: 8px; }
.jump button[aria-pressed='true'] { border-color: var(--action); border-radius: 8px; }
.title { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; }
.people li { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 11rem) auto; align-items: center; gap: 10px; padding: 5px 0; }
.who { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--soft); }
.dot.on { background: #16803c; border-color: #16803c; }
.small { min-width: 44px; padding: 6px; }
.team { display: grid; gap: 10px; padding: 14px; border: 2px solid; border-left-width: 12px; border-radius: 8px; }
.team label { display: grid; gap: 4px; font-weight: 650; font-size: 0.95rem; }
.pair { display: grid; grid-template-columns: 1fr 7rem; gap: 10px; }
.dock { position: fixed; z-index: 5; inset: auto 0 0; max-width: 40rem; margin: 0 auto; background: var(--paper); border-top: 2px solid var(--ink); padding-bottom: env(safe-area-inset-bottom); }
.panel { max-height: 62dvh; overflow-y: auto; padding: 14px 16px; border-bottom: 2px solid var(--shade); }
.keys { display: grid; grid-template-columns: repeat(4, 1fr); }
.keys button { min-height: 58px; border: 0; background: none; font-weight: 700; }
.keys button:active { background: var(--shade); }
.keys button[aria-expanded='true'] { background: var(--ink); color: var(--paper); }
.keys .x { color: var(--wrong); }
</style>
