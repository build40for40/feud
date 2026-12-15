<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { MAX_STRIKES, otherTeam, suggestTeams } from './game/engine'
import type { Team } from './game/engine'
import { STYLES, STYLE_IDS } from './game/styles'
import type { StyleId } from './game/styles'
import Questions from './parts/Questions.vue'
import { links, storage, useRoom } from './room'

const props = defineProps<{ code: string; hostKey: string }>()
const { view, error, gone, online, now, act } = useRoom(props.code, 'host', props.hostKey)

type Tab = 'game' | 'teams' | 'questions'
const tab = ref<Tab>('teams')
const TABS: [Tab, string][] = [['game', 'Game'], ['teams', 'Teams'], ['questions', 'Questions']]
watch(view, (next, before) => {
  if (!next?.host || before) return
  storage.set('feud-host', `${props.code}#${props.hostKey}`)
  if (next.round || next.host.history.length) tab.value = 'game'
})

const teams = computed(() => view.value?.teams ?? [])
const players = computed(() => view.value?.players ?? [])
const round = computed(() => view.value?.round ?? null)
const host = computed(() => view.value?.host ?? null)
const played = computed(() => host.value?.history.map((past) => past.questionId) ?? [])
const find = (id: string | null | undefined) => teams.value.find((team) => team.id === id) ?? null
const on = (id: string) => players.value.filter((player) => player.teamId === id)
const waiting = computed(() => players.value.filter((player) => !player.teamId))

// Setting up the next round. Everything starts on a sensible pick the host can change.
const questionId = ref('')
const picked = ref<string[]>([])
const between = computed(() => !round.value)
watch(
  () => [between.value, host.value?.questions.length, teams.value.length, host.value?.history.length],
  () => {
    if (!host.value || !between.value) return
    const left = host.value.questions.filter((question) => !played.value.includes(question.id))
    if (!left.some((question) => question.id === questionId.value)) questionId.value = left[0]?.id ?? ''
    picked.value = suggestTeams(teams.value, host.value.history)
  },
  { immediate: true },
)
function toggleTeam(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter((each) => each !== id) : [...picked.value, id].slice(-2)
}
const topTwo = () => (picked.value = [...teams.value].sort((a, b) => b.score - a.score).slice(0, 2).map((team) => team.id))

// Choosing who buzzes: whoever has had the fewest turns, and is here.
const up = ref<string[]>([])
watch(
  () => (round.value ? `${round.value.number}${round.value.stage === 'ready'}` : ''),
  () => {
    if (round.value?.stage !== 'ready') return
    up.value = round.value.teams.flatMap((id) => {
      const [first] = [...on(id)].sort((a, b) => Number(b.online) - Number(a.online) || a.turns - b.turns)
      return first ? [first.id] : []
    })
  },
)
const toggleUp = (id: string) => (up.value = up.value.includes(id) ? up.value.filter((each) => each !== id) : [...up.value, id])

const faceoff = computed(() => (round.value?.stage === 'faceoff' ? round.value.faceoff : null))
const counting = computed(() => !!faceoff.value && now.value < faceoff.value.openAt)
const order = computed(() =>
  (faceoff.value?.buzzes ?? []).map((buzz) => {
    const player = players.value.find((each) => each.id === buzz.playerId)
    return { id: buzz.playerId, ms: buzz.ms, name: player?.name ?? 'Somebody', team: find(player?.teamId) }
  }),
)
const board = computed(() => (host.value?.answers ?? []).map((answer, index) => ({ ...answer, up: !!round.value?.board[index] })))

/** Who the rules say should get the points, if it ended right now. */
const favourite = computed(() => {
  const r = round.value
  if (!r?.control) return null
  if (r.teams.length === 1) return r.control
  if (board.value.every((answer) => answer.up) && r.stage === 'play') return r.control
  return null
})
const instruction = computed(() => {
  const r = round.value
  if (!r) return ''
  if (counting.value) return 'Counting down. Read the question out when it appears.'
  if (r.stage === 'faceoff' && !faceoff.value!.settled) return 'Buzzers are open.'
  if (r.stage === 'faceoff') return 'Take their answer. Tap it if it\'s on the board, or tap Wrong. Then choose who plays.'
  if (r.stage === 'steal') return `Three strikes. ${find(otherTeam(r, r.control))?.name} get one guess. If it's on the board, tap it and give them the points. If not, ${find(r.control)?.name} keep them.`
  if (r.stage === 'play' && r.strikes >= MAX_STRIKES) return 'Three strikes, so that\'s the end of the round.'
  if (r.stage === 'play') return `${find(r.control)?.name} are guessing.`
  return 'Round over. Tap any answers nobody got.'
})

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
function reset() {
  if (confirm('Start again? Scores go back to zero. Teams, players and questions stay.')) act({ do: 'reset' })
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
const chip = (team: Team | null) => (team ? { background: STYLES[team.style].solid, borderColor: STYLES[team.style].solid, color: '#fff' } : {})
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
      <button v-for="[id, label] in TABS" :key="id" :aria-current="tab === id ? 'page' : undefined" @click="tab = id">{{ label }}</button>
    </nav>
    <p v-if="!online" class="bar" role="status">Reconnecting</p>
    <p v-else-if="error" class="bar" role="alert">{{ error }}</p>

    <!-- Game -->
    <section v-if="tab === 'game' && !round" class="part">
      <template v-if="host.questions.length">
        <h1>Round {{ host.history.length + 1 }}</h1>
        <fieldset>
          <legend>Who's playing?</legend>
          <div class="chips">
            <button v-for="team in teams" :key="team.id" class="btn" :aria-pressed="picked.includes(team.id)" :style="picked.includes(team.id) ? chip(team) : {}" @click="toggleTeam(team.id)">{{ team.name }}, {{ team.score }}</button>
            <button v-if="teams.length > 2 && host.history.length" class="btn quiet" @click="topTwo">Top two, for the final</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Which question?</legend>
          <label v-for="question in host.questions" :key="question.id" class="pick">
            <input v-model="questionId" type="radio" name="question" :value="question.id" />
            <span>{{ question.text }} <span class="soft">{{ question.answers.length }} {{ question.answers.length === 1 ? 'answer' : 'answers' }}{{ played.includes(question.id) ? ', played' : '' }}</span></span>
          </label>
        </fieldset>
        <button class="btn main wide" :disabled="!picked.length || !questionId" @click="act({ do: 'startRound', questionId, teams: picked })">Bring the teams up</button>
      </template>
      <template v-else>
        <h1>Add your questions first</h1>
        <button class="btn main" @click="tab = 'questions'">Go to questions</button>
      </template>
      <div class="chips end">
        <button class="btn quiet" :aria-pressed="view.scene === 'lobby'" @click="act({ do: 'scene', scene: 'lobby' })">Show the lobby</button>
        <button class="btn quiet" :aria-pressed="view.scene === 'scores'" @click="act({ do: 'scene', scene: 'scores' })">Show the scores</button>
        <button class="btn quiet" :aria-pressed="view.scene === 'winner'" @click="act({ do: 'scene', scene: 'winner' })">Crown the winner</button>
        <button class="btn quiet" @click="reset">Start again</button>
      </div>
    </section>

    <section v-else-if="tab === 'game' && round" class="part">
      <p class="soft">Round {{ round.number }}</p>
      <h1>{{ host.questionText }}</h1>

      <template v-if="round.stage === 'ready'">
        <p>Nobody can see the question yet.</p>
        <fieldset v-for="id in round.teams" :key="id">
          <legend>On the buzzer for {{ find(id)?.name }}</legend>
          <div class="chips">
            <button v-for="player in on(id)" :key="player.id" class="btn" :aria-pressed="up.includes(player.id)" :style="up.includes(player.id) ? chip(find(id)) : {}" @click="toggleUp(player.id)">{{ player.name }}{{ player.online ? '' : ' (offline)' }}</button>
            <p v-if="!on(id).length" class="soft">Nobody on this team yet.</p>
          </div>
        </fieldset>
        <button class="btn main wide" :disabled="!up.length" @click="act({ do: 'arm', contestants: up })">Start the countdown</button>
        <div class="chips"><button v-for="id in round.teams" :key="id" class="btn quiet" @click="act({ do: 'play', teamId: id })">Skip the buzzer, {{ find(id)?.name }} play</button></div>
      </template>

      <template v-else>
        <p class="instruction" role="status">{{ instruction }}</p>
        <ol v-if="order.length" class="order">
          <li v-for="entry in order" :key="entry.id"><b :style="chip(entry.team)">{{ entry.name }}</b> {{ (entry.ms / 1000).toFixed(2) }}s</li>
        </ol>

        <div class="answers">
          <button v-for="(answer, index) in board" :key="index" :class="['answer', { up: answer.up }]" :disabled="answer.up || counting" @click="act({ do: 'reveal', index })">
            <span class="number">{{ index + 1 }}</span><span class="text">{{ answer.text }}</span><b>{{ answer.points }}</b>
          </button>
        </div>

        <template v-if="round.stage !== 'over'">
          <button class="btn wrong wide big" :disabled="counting || (round.stage === 'play' && round.strikes >= MAX_STRIKES)" @click="act({ do: 'strike' })">
            Wrong{{ round.stage === 'play' ? `, strike ${Math.min(MAX_STRIKES, round.strikes + 1)}` : '' }}
          </button>
          <template v-if="round.stage === 'faceoff'">
            <div class="chips">
              <button v-for="id in round.teams" :key="id" class="btn" :style="chip(find(id))" :disabled="counting" @click="act({ do: 'play', teamId: id })">{{ find(id)?.name }} play</button>
              <button class="btn quiet" :disabled="counting" @click="act({ do: 'arm', contestants: round.faceoff!.contestants })">Buzz again</button>
            </div>
          </template>
          <fieldset v-else>
            <legend>Give the {{ round.bank }} points to</legend>
            <div class="chips">
              <button v-for="id in round.teams" :key="id" :class="['btn', { favourite: favourite === id }]" :style="chip(find(id))" @click="act({ do: 'award', teamId: id })">{{ find(id)?.name }}</button>
              <button class="btn quiet" @click="act({ do: 'award', teamId: null })">Nobody</button>
            </div>
          </fieldset>
        </template>
        <button v-else class="btn main wide big" @click="act({ do: 'scene', scene: 'scores' })">Show the scores</button>
      </template>
    </section>

    <!-- Teams -->
    <section v-else-if="tab === 'teams'" class="part">
      <div class="chips">
        <button class="btn" @click="copy('join', links.join(code))">{{ copied === 'join' ? 'Copied' : 'Copy the join link' }}</button>
        <button class="btn" @click="copy('remote', links.host(code, hostKey))">{{ copied === 'remote' ? 'Copied' : 'Copy this remote, for you only' }}</button>
        <button class="btn" @click="act({ do: 'testSound' })">Test the bell</button>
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

    <!-- Questions -->
    <section v-else class="part"><Questions :questions="host.questions" :played="played" @save="act({ do: 'questions', questions: $event })" /></section>
  </main>
</template>

<style scoped>
.host { max-width: 40rem; margin: 0 auto; padding: 12px 16px 64px; }
header { display: flex; align-items: center; gap: 8px; }
.room { font-size: 1.6rem; font-weight: 800; letter-spacing: 0.06em; margin-right: auto; }
header .btn { font-size: 0.95rem; padding: 6px 12px; }
nav { position: sticky; top: 0; z-index: 2; display: grid; grid-template-columns: repeat(3, 1fr); margin: 12px -16px 0; background: var(--paper); border-bottom: 2px solid var(--ink); }
nav button { min-height: 48px; border: 0; background: none; font-weight: 650; }
nav button[aria-current] { background: var(--ink); color: var(--paper); }
.bar { margin: 12px 0 0; padding: 10px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 650; }
.part { display: grid; gap: 16px; padding-top: 20px; }
.part > *, fieldset { min-width: 0; }
h1 { font-size: 1.8rem; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; margin-bottom: 8px; font-weight: 650; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.end { margin-top: 20px; padding-top: 20px; border-top: 2px solid var(--shade); }
.btn[aria-pressed='true'].quiet { border-color: var(--ink); }
.pick { display: flex; gap: 12px; align-items: baseline; padding: 11px 0; border-bottom: 2px solid var(--shade); }
.pick input { width: 20px; height: 20px; accent-color: var(--ink); flex: none; transform: translateY(4px); }
.instruction { font-weight: 650; }
.order li { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 1.2rem; }
.order b { padding: 4px 12px; border-radius: 8px; background: var(--ink); color: var(--paper); }
.answers { display: grid; gap: 8px; }
.answer { display: flex; align-items: center; gap: 14px; min-height: 56px; padding: 8px 16px; border: 2px solid var(--ink); border-radius: 8px; background: var(--paper); text-align: left; font-size: 1.15rem; font-weight: 650; }
.answer .text { flex: 1; min-width: 0; }
.answer .number { color: var(--soft); min-width: 1.2em; }
.answer.up { background: var(--shade); border-color: var(--shade); opacity: 1; }
.answer.up .text { text-decoration: line-through; }
.big { min-height: 60px; font-size: 1.25rem; }
.favourite { outline: 3px solid var(--ink); outline-offset: 2px; }
.title { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; }
.people li { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 11rem) auto; align-items: center; gap: 10px; padding: 5px 0; }
.who { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--soft); }
.dot.on { background: #16803c; border-color: #16803c; }
.small { min-width: 44px; padding: 6px; }
.team { display: grid; gap: 10px; padding: 14px; border: 2px solid; border-left-width: 12px; border-radius: 8px; }
.team label { display: grid; gap: 4px; font-weight: 650; font-size: 0.95rem; }
.pair { display: grid; grid-template-columns: 1fr 7rem; gap: 10px; }
</style>
