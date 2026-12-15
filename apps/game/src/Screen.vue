<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { renderSVG } from 'uqr'

import { leaders } from './game/engine'
import type { Effect, Team } from './game/engine'
import Backdrop from './parts/Backdrop.vue'
import Logo from './parts/Logo.vue'
import TeamName from './parts/TeamName.vue'
import { base, links, useRoom } from './room'
import { soundOn, sounds, unlockSound } from './sounds'

const props = defineProps<{ code: string }>()

const strikes = ref(0)
let strikeTimer: ReturnType<typeof setTimeout> | undefined

function onEffects(effects: Effect[]) {
  for (const effect of effects) {
    sounds[effect.kind]()
    if (effect.kind === 'strike') {
      strikes.value = effect.count
      clearTimeout(strikeTimer)
      strikeTimer = setTimeout(() => (strikes.value = 0), 1700)
    }
  }
}

const { view, gone, online, now } = useRoom(props.code, 'screen', undefined, onEffects)
void unlockSound().catch(() => {})

const joinAt = base.replace(/^https?:\/\//, '').replace(/\/$/, '')
const qr = renderSVG(links.join(props.code), { border: 1 })

const teams = computed(() => view.value?.teams ?? [])
const players = computed(() => view.value?.players ?? [])
const round = computed(() => view.value?.round ?? null)
const faceoff = computed(() => (round.value?.stage === 'faceoff' ? round.value.faceoff : null))
const find = (id: string | null | undefined) => teams.value.find((team) => team.id === id) ?? null
const on = (team: Team) => players.value.filter((player) => player.teamId === team.id)
const waiting = computed(() => players.value.filter((player) => !player.teamId))

const left = computed(() => find(round.value?.teams[0]))
const right = computed(() => find(round.value?.teams[1]))
const others = computed(() => teams.value.filter((team) => !round.value?.teams.includes(team.id)))

const countdown = computed(() => (faceoff.value ? Math.ceil((faceoff.value.openAt - now.value) / 1000) : 0))
const questionUp = computed(() => !!round.value?.question && countdown.value <= 0)
watch([() => faceoff.value?.id, countdown], ([id, count], [oldId, oldCount]) => {
  if (!id) return
  if (count > 0 && count <= 3 && (count !== oldCount || id !== oldId)) sounds.tick()
  if (count <= 0 && id === oldId && oldCount > 0) sounds.open()
})

const order = computed(() =>
  (faceoff.value?.buzzes ?? []).map((buzz, index, all) => {
    const player = players.value.find((each) => each.id === buzz.playerId)
    return { id: buzz.playerId, name: player?.name ?? 'Somebody', team: find(player?.teamId), gap: buzz.ms - all[0]!.ms, ms: buzz.ms, index }
  }),
)
/** The result sits over the board until the first answer goes up. */
const showOrder = computed(() => !!faceoff.value?.settled && !round.value?.board.some(Boolean))
const up = computed(() =>
  (faceoff.value?.contestants ?? []).map((id) => players.value.find((player) => player.id === id)).filter((player) => !!player),
)

/** Where the seam between the two teams sits. It leans towards whoever isn't in charge. */
const seam = computed(() => {
  if (!right.value) return 100
  const boss =
    round.value?.stage === 'over'
      ? round.value.winner
      : round.value?.stage === 'steal'
        ? round.value.teams.find((id) => id !== round.value!.control)
        : (round.value?.control ?? (showOrder.value ? order.value[0]?.team?.id : null))
  return boss === left.value?.id ? 82 : boss === right.value.id ? 18 : 50
})

const rows = computed(() => {
  const count = round.value?.board.length ?? 0
  return count <= 4 ? count : Math.ceil(count / 2)
})
const winners = computed(() => leaders(teams.value))
const ranked = computed(() => [...teams.value].sort((a, b) => b.score - a.score))
const status = computed(() => {
  const r = round.value
  if (!r) return ''
  if (r.stage === 'steal') return `${find(r.teams.find((id) => id !== r.control))?.name} can steal`
  if (r.stage === 'over') return r.winner ? `${r.bank} points to ${find(r.winner)?.name}` : 'No points this round'
  if (r.stage === 'play') return `${find(r.control)?.name} to play`
  return ''
})
</script>

<template>
  <main v-if="gone || !view" class="stage note"><h1>{{ gone || 'Connecting.' }}</h1></main>

  <main v-else class="stage">
    <!-- Lobby and scores: every team is a full-height column. -->
    <template v-if="view.scene === 'lobby' || view.scene === 'scores'">
      <section class="columns">
        <div v-for="team in view.scene === 'scores' ? ranked : teams" :key="team.id" class="column">
          <Backdrop :look="team.style" />
          <div class="column-name"><TeamName :name="team.name" :look="team.style" stack /></div>
          <p v-if="view.scene === 'scores' || team.score" class="big-score">{{ team.score }}</p>
          <TransitionGroup tag="ul" name="pop" :class="['people', { many: on(team).length > 6 }]">
            <li v-for="player in on(team)" :key="player.id" :class="{ off: !player.online }">{{ player.name }}</li>
          </TransitionGroup>
        </div>
      </section>
      <footer class="base">
        <template v-if="view.scene === 'lobby'">
          <div class="qr" aria-hidden="true" v-html="qr" />
          <p class="how">Join on your phone at <strong>{{ joinAt }}</strong></p>
          <p class="code"><span class="sr">Room code </span>{{ code }}</p>
          <TransitionGroup v-if="waiting.length" tag="ul" name="pop" class="waiting" aria-label="Waiting for a team">
            <li v-for="player in waiting" :key="player.id">{{ player.name }}</li>
          </TransitionGroup>
        </template>
        <p v-else class="how scores-title">The scores so far</p>
        <Logo class="brand" />
      </footer>
    </template>

    <!-- The winner. -->
    <template v-else-if="view.scene === 'winner'">
      <section class="columns">
        <div v-for="team in winners" :key="team.id" class="column champion">
          <Backdrop :look="team.style" />
          <p class="crown">{{ winners.length > 1 ? "It's a draw" : 'Your champions' }}</p>
          <div class="champion-name"><TeamName :name="team.name" :look="team.style" :stack="winners.length > 1" /></div>
          <p class="big-score">{{ team.score }} points</p>
          <p class="roll">{{ on(team).map((player) => player.name).join(', ') }}</p>
        </div>
      </section>
      <footer class="base"><p class="how scores-title">Thanks for playing</p><Logo class="brand" /></footer>
    </template>

    <!-- A round. -->
    <template v-else-if="round && left">
      <div class="half"><Backdrop :look="left.style" /></div>
      <div v-if="right" class="half second" :style="{ '--seam': `${seam}%` }"><Backdrop :look="right.style" /></div>

      <section v-if="round.stage === 'ready'" :class="['splash', { solo: !right }]">
        <div class="splash-name"><TeamName :name="left.name" :look="left.style" stack /></div>
        <p v-if="right" class="versus">vs</p>
        <div v-if="right" class="splash-name"><TeamName :name="right.name" :look="right.style" stack /></div>
        <p class="round-number">Round {{ round.number }}</p>
      </section>

      <section v-else class="play">
        <h1 v-if="questionUp" class="question">{{ round.question }}</h1>
        <h1 v-else class="question waiting-question">Buzzers ready</h1>

        <div :class="['side', { boss: round.control === left.id && round.stage === 'play' }]">
          <div class="side-name"><TeamName :name="left.name" :look="left.style" stack /></div>
          <p class="side-score">{{ left.score }}</p>
        </div>

        <div class="centre">
          <div v-if="!questionUp" class="count" aria-live="assertive"><span :key="countdown">{{ Math.min(3, countdown) }}</span></div>
          <ol v-else-if="showOrder" :class="['order', { long: order.length > 3 }]">
            <li v-for="entry in order" :key="entry.id" :class="{ winner: entry.index === 0 }" :style="{ '--n': entry.index }">
              <span class="place">{{ entry.index + 1 }}</span>
              <span class="who">{{ entry.name }}<small v-if="entry.team">{{ entry.team.name }}</small></span>
              <span class="time">{{ entry.index ? `+${(entry.gap / 1000).toFixed(2)}s` : `${(entry.ms / 1000).toFixed(2)}s` }}</span>
            </li>
          </ol>
          <ol v-else class="board" :style="{ '--rows': rows, '--columns': round.board.length > 4 ? 2 : 1 }">
            <li v-for="(answer, index) in round.board" :key="index" :class="['tile', { up: answer }]">
              <div class="flip">
                <div class="face front" :aria-hidden="!!answer"><span>{{ index + 1 }}</span></div>
                <div class="face back">
                  <template v-if="answer"><span class="words" :style="{ '--long': Math.max(1, answer.text.length / (round.board.length > 4 ? 20 : 34)) }">{{ answer.text }}</span><span class="points">{{ answer.points }}</span></template>
                </div>
              </div>
            </li>
          </ol>
        </div>

        <div v-if="right" :class="['side', { boss: round.control === right.id && round.stage === 'play' }]">
          <div class="side-name"><TeamName :name="right.name" :look="right.style" stack /></div>
          <p class="side-score">{{ right.score }}</p>
        </div>
        <div v-else class="side" />
      </section>

      <footer v-if="round.stage !== 'ready'" class="base">
        <template v-if="faceoff && !showOrder && !round.board.some(Boolean)">
          <p class="how">On the buzzers: <strong>{{ up.length > 4 ? `${up.length} players` : up.map((player) => player!.name).join(' and ') }}</strong></p>
        </template>
        <template v-else>
          <p class="bank"><strong>{{ round.bank }}</strong> in the bank</p>
          <p v-if="round.strikes && round.stage !== 'over'" class="marks" :aria-label="`${round.strikes} strikes`"><span v-for="n in round.strikes" :key="n" class="x" /></p>
          <p class="how">{{ status }}</p>
        </template>
        <ul class="others"><li v-for="team in others" :key="team.id">{{ team.name }} <strong>{{ team.score }}</strong></li></ul>
        <Logo class="brand" />
      </footer>
    </template>

    <div v-if="strikes" :key="strikes" class="strike" role="alert" aria-label="Wrong"><span v-for="n in strikes" :key="n" class="x" /></div>
    <button v-if="!soundOn" class="sound" @click="unlockSound">Click to turn the sound on</button>
    <p v-if="!online" class="lost" role="status">Reconnecting</p>
  </main>
</template>

<style scoped>
/* One unit that follows whichever side of the window is tighter, so the stage fits any shared tab. */
.stage {
  --u: min(1vw, 1.7778vh);
  position: relative;
  isolation: isolate;
  height: 100dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--ink);
  font-size: calc(1.5 * var(--u));
}
.note { color: var(--paper); align-items: center; justify-content: center; font-size: 2rem; padding: 20px; text-align: center; }
strong { font-weight: 800; }

.columns { flex: 1; display: flex; min-height: 0; }
.column {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(1.2 * var(--u));
  padding: calc(2.4 * var(--u)) calc(1.4 * var(--u));
  color: #fff;
}
.column > :not(.backdrop) { position: relative; }
.column-name { width: 100%; height: calc(15 * var(--u)); flex: none; }
.big-score { font: 800 calc(5.4 * var(--u)) / 1 var(--body); text-shadow: 0 calc(0.2 * var(--u)) calc(1.4 * var(--u)) rgb(0 0 0 / 0.6); }
.people { display: grid; gap: calc(0.6 * var(--u)); width: 100%; justify-items: center; align-content: start; }
.people.many { grid-template-columns: 1fr 1fr; }
.people li, .waiting li {
  max-width: 100%;
  padding: calc(0.35 * var(--u)) calc(1.1 * var(--u));
  border-radius: calc(0.5 * var(--u));
  background: var(--paper);
  color: var(--ink);
  font-size: calc(1.75 * var(--u));
  font-weight: 700;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.people .off { opacity: 0.55; }
.pop-enter-active { transition: transform 0.35s cubic-bezier(0.2, 1.8, 0.4, 1); }
.pop-enter-from { transform: scale(0.3); }

.base {
  position: relative;
  z-index: 3;
  flex: none;
  min-height: calc(6.4 * var(--u));
  display: flex;
  align-items: center;
  gap: calc(2 * var(--u));
  padding: calc(0.8 * var(--u)) calc(2 * var(--u));
  background: var(--paper);
  color: var(--ink);
}
.base .brand { width: calc(12 * var(--u)); margin-left: auto; flex: none; }
.qr { width: calc(9.5 * var(--u)); flex: none; }
.qr :deep(svg) { display: block; width: 100%; height: auto; }
.how { font-size: calc(1.9 * var(--u)); }
.scores-title { font-family: var(--display); font-size: calc(2.8 * var(--u)); }
.code { font-size: calc(6.4 * var(--u)); line-height: 1; font-weight: 800; letter-spacing: 0.08em; }
.waiting { display: flex; flex-wrap: wrap; gap: calc(0.5 * var(--u)); max-height: calc(9 * var(--u)); overflow: hidden; }
.waiting li { background: var(--ink); color: var(--paper); font-size: calc(1.4 * var(--u)); }

.champion { justify-content: center; text-align: center; }
.champion-name { width: 100%; height: calc(22 * var(--u)); }
.crown { font: 400 calc(3.4 * var(--u)) / 1 var(--display); text-shadow: 0 0 calc(1.4 * var(--u)) rgb(0 0 0 / 0.6); }
.roll { font-size: calc(2.2 * var(--u)); font-weight: 700; max-width: 40em; text-shadow: 0 0 calc(1 * var(--u)) rgb(0 0 0 / 0.8); }

/* The two teams light the whole stage, and the seam moves with the game. */
.half { position: absolute; inset: 0; z-index: 0; }
@property --seam { syntax: '<percentage>'; inherits: true; initial-value: 50%; }
.second { clip-path: polygon(calc(var(--seam) + 5%) 0, 110% 0, 110% 100%, calc(var(--seam) - 5%) 100%); transition: --seam 0.7s cubic-bezier(0.7, 0, 0.2, 1); }

.splash { position: relative; z-index: 1; flex: 1; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: calc(3 * var(--u)); gap: calc(2 * var(--u)); }
.splash.solo { grid-template-columns: 1fr; }
.splash-name { height: calc(26 * var(--u)); min-width: 0; animation: land 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) backwards; }
.splash-name:nth-of-type(3), .versus + .splash-name { animation-delay: 0.15s; }
@keyframes land { from { transform: scale(1.5); opacity: 0; } }
.versus { display: grid; place-items: center; width: calc(9 * var(--u)); aspect-ratio: 1; border-radius: 50%; background: var(--paper); color: var(--ink); font: 400 calc(4.2 * var(--u)) / 1 var(--display); }
.round-number { position: absolute; inset: auto 0 calc(5 * var(--u)); text-align: center; color: #fff; font: 400 calc(3.4 * var(--u)) / 1 var(--display); text-shadow: 0 0 calc(1.2 * var(--u)) rgb(0 0 0 / 0.7); }

.play {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template: auto minmax(0, 1fr) / calc(17 * var(--u)) minmax(0, 1fr) calc(17 * var(--u));
  gap: calc(1.8 * var(--u)) calc(1.6 * var(--u));
  padding: calc(1.8 * var(--u));
}
.question {
  grid-column: 1 / -1;
  justify-self: center;
  max-width: 96%;
  padding: calc(1.1 * var(--u)) calc(2.6 * var(--u));
  border-radius: calc(0.7 * var(--u));
  background: var(--paper);
  font-size: calc(3.1 * var(--u));
  text-align: center;
}
.side { display: grid; grid-template-rows: calc(13 * var(--u)) auto; align-content: center; gap: calc(1 * var(--u)); text-align: center; color: #fff; transition: transform 0.5s; }
.side.boss { transform: scale(1.12); }
.side-name { min-width: 0; }
.side-score { font: 800 calc(6.4 * var(--u)) / 1 var(--body); text-shadow: 0 calc(0.2 * var(--u)) calc(1.4 * var(--u)) rgb(0 0 0 / 0.65); }
.centre { min-height: 0; min-width: 0; display: grid; grid-template-rows: minmax(0, 1fr); }

.board { height: 100%; min-height: 0; display: grid; grid-template: repeat(var(--rows), minmax(0, calc(9 * var(--u)))) / repeat(var(--columns), minmax(0, 1fr)); grid-auto-flow: column; align-content: center; gap: calc(0.9 * var(--u)); }
.tile { perspective: calc(90 * var(--u)); min-height: 0; }
.flip { position: relative; height: 100%; transform-style: preserve-3d; transition: transform 0.6s cubic-bezier(0.5, 0, 0.2, 1.25); }
.tile.up .flip { transform: rotateX(180deg); }
.face { position: absolute; inset: 0; display: flex; align-items: center; border-radius: calc(0.7 * var(--u)); backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; }
.front { justify-content: center; background: var(--ink); color: var(--paper); font: 800 calc(4 * var(--u)) / 1 var(--body); }
.back { transform: rotateX(180deg); background: var(--paper); color: var(--ink); }
.words { flex: 1; min-width: 0; padding: 0 calc(1.4 * var(--u)); font-weight: 750; font-size: calc(2.9 * var(--u) / clamp(1, var(--long), 1.6)); line-height: 1.05; }
.points { flex: none; align-self: stretch; display: grid; place-items: center; min-width: calc(6.4 * var(--u)); padding: 0 calc(0.8 * var(--u)); background: var(--ink); color: var(--paper); font: 800 calc(3.5 * var(--u)) / 1 var(--body); }

.count { display: grid; place-items: center; }
.count span { display: grid; place-items: center; width: calc(25 * var(--u)); aspect-ratio: 1; border-radius: 50%; background: var(--paper); color: var(--ink); font: 800 calc(18 * var(--u)) / 1 var(--body); animation: thump 0.95s ease-out; }
@keyframes thump { from { transform: scale(1.35); } 35% { transform: scale(1); } }
.order { display: grid; align-content: center; gap: calc(1 * var(--u)); }
.order li { display: flex; align-items: center; gap: calc(1.6 * var(--u)); padding: calc(1 * var(--u)) calc(2 * var(--u)); border-radius: calc(0.7 * var(--u)); background: var(--ink); color: var(--paper); font-size: calc(2.6 * var(--u)); font-weight: 750; animation: land 0.4s backwards; animation-delay: calc(var(--n) * 0.12s); }
.order .winner { background: var(--paper); color: var(--ink); font-size: calc(4.6 * var(--u)); padding-block: calc(1.8 * var(--u)); }
.order.long li { font-size: calc(1.7 * var(--u)); padding-block: calc(0.35 * var(--u)); }
.order.long .winner { font-size: calc(3 * var(--u)); }
.order.long { grid-template-columns: 1fr 1fr; gap: calc(0.5 * var(--u)); }
.order.long .winner { grid-column: 1 / -1; }
.place { font-weight: 800; }
.who { flex: 1; min-width: 0; line-height: 1.1; }
.who small { display: block; font-size: 0.5em; font-weight: 600; }
.time { font-variant-numeric: tabular-nums; font-size: 0.75em; }

.bank { font-size: calc(1.9 * var(--u)); display: flex; align-items: center; gap: 0.5em; }
.bank strong { font: 800 calc(4.2 * var(--u)) / 1 var(--body); }
.others { display: flex; gap: calc(1.6 * var(--u)); margin-left: auto; font-size: calc(1.5 * var(--u)); }
.others + .brand { margin-left: 0; }
.marks { display: flex; gap: calc(0.5 * var(--u)); --size: calc(3.6 * var(--u)); }

/* The big X is cut and shifted through the middle, like The Companion's C. */
.x { position: relative; width: var(--size); height: var(--size); display: block; flex: none; }
.x::before, .x::after { content: ''; position: absolute; inset: 0; background: var(--wrong); }
.x::before { clip-path: polygon(0 0, 30% 0, 50% 31%, 70% 0, 100% 0, 72.6% 42%, 27.4% 42%); }
.x::after { clip-path: polygon(27.4% 58%, 72.6% 58%, 100% 100%, 70% 100%, 50% 69%, 30% 100%, 0 100%); }
.x { background: linear-gradient(var(--wrong) 0 0) 64% 50% / 45% 16.5% no-repeat; }
.strike { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; gap: calc(3 * var(--u)); background: rgb(29 29 27 / 0.72); --size: calc(27 * var(--u)); animation: slam 0.28s cubic-bezier(0.2, 1.6, 0.4, 1); }
@keyframes slam { from { transform: scale(1.7); opacity: 0; } }
.strike .x { filter: drop-shadow(0 0 calc(0.35 * var(--u)) #fff); }

.sound { position: absolute; z-index: 12; top: calc(1.6 * var(--u)); left: 50%; transform: translateX(-50%); min-height: 48px; padding: 10px 22px; border: 0; border-radius: 8px; background: var(--action); color: #fff; font-weight: 700; font-size: max(16px, calc(1.6 * var(--u))); }
.lost { position: absolute; z-index: 12; top: 12px; right: 12px; padding: 8px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 700; }
</style>
