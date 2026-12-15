<script setup lang="ts">
import { renderSVG } from 'uqr'
import { computed, ref, watch } from 'vue'

import { BOARDS } from './formats/boards'
import { leaders } from './game/engine'
import type { Effect, Team } from './game/engine'
import Backdrop from './parts/Backdrop.vue'
import BigX from './parts/BigX.vue'
import BuzzerStage from './parts/BuzzerStage.vue'
import Logo from './parts/Logo.vue'
import TeamName from './parts/TeamName.vue'
import { base, links, useRoom } from './room'
import { soundOn, sounds, unlockSound } from './sounds'

const props = defineProps<{ code: string }>()

const strikes = ref(0)
/** Counts up so the same X twice in a row still slams in twice. */
const slam = ref(0)
let strikeTimer: ReturnType<typeof setTimeout> | undefined

function onEffects(effects: Effect[]) {
  for (const effect of effects) {
    sounds[effect.kind]()
    if (effect.kind === 'strike') {
      strikes.value = effect.count
      slam.value++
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
const find = (id: string | null | undefined) => teams.value.find((team) => team.id === id) ?? null
const on = (team: Team) => players.value.filter((player) => player.teamId === team.id)
const waiting = computed(() => players.value.filter((player) => !player.teamId))
const ranked = computed(() => [...teams.value].sort((a, b) => b.score - a.score))
const winners = computed(() => leaders(teams.value))

const buzzer = computed(() => view.value?.buzzer ?? null)
const countdown = computed(() => (buzzer.value ? Math.ceil((buzzer.value.openAt - now.value) / 1000) : 0))
watch([() => buzzer.value?.id, countdown], ([id, count], [oldId, oldCount]) => {
  if (!id) return
  if (count > 0 && count <= 3 && (count !== oldCount || id !== oldId)) sounds.tick()
  if (count <= 0 && id === oldId && oldCount > 0) sounds.open()
})
const up = computed(() => (buzzer.value?.contestants ?? []).flatMap((id) => players.value.find((player) => player.id === id)?.name ?? []))
/** In a round, the buzzer takes over the board while it counts down and when there's a result to show. */
const buzzing = computed(() => !!buzzer.value && (countdown.value > 0 || buzzer.value.settled))

const playing = computed(() => (round.value?.teams ?? []).map(find).filter((team) => !!team))
const others = computed(() => teams.value.filter((team) => !round.value?.teams.includes(team.id)))
const shown = computed(() => !!round.value && round.value.showAt !== null)
const questionUp = computed(() => shown.value && now.value >= round.value!.showAt!)
const ui = computed(() => (round.value ? BOARDS[round.value.format] : null))
const pair = computed(() => playing.value.length <= 2)

/** Who the stage lights up for: the team in charge, or whoever just won the buzzer. */
const lead = computed(() => {
  const first = players.value.find((player) => player.id === buzzer.value?.buzzes[0]?.playerId)
  return (buzzer.value?.settled && first?.teamId) || round.value?.lead || null
})
/** Where the seam between two teams sits. It leans away from whoever is in charge. */
const seam = computed(() => {
  if (playing.value.length < 2) return 100
  return lead.value === playing.value[0]!.id ? 82 : lead.value === playing.value[1]!.id ? 18 : 50
})
</script>

<template>
  <main v-if="gone || !view" class="stage note"><h1>{{ gone || 'Connecting.' }}</h1></main>

  <main v-else class="stage">
    <!-- Between rounds, every team is a full-height column. -->
    <template v-if="view.scene !== 'round' && view.scene !== 'winner'">
      <h1 v-if="view.scene === 'final'" class="final">{{ view.finalText }}</h1>
      <section :class="['columns', { tight: view.scene === 'final' }]">
        <div v-for="team in view.scene === 'lobby' ? teams : ranked" :key="team.id" class="column">
          <Backdrop :look="team.style" />
          <div class="column-name"><TeamName :name="team.name" :look="team.style" stack /></div>
          <p v-if="view.scene !== 'lobby' || team.score" :key="team.score" class="big-score">{{ team.score }}</p>
          <TransitionGroup tag="ul" name="pop" :class="['people', { many: on(team).length > (view.scene === 'final' ? 3 : 6) }]">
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
        <p v-else class="how scores-title">{{ view.scene === 'final' ? 'Going into the final' : 'The scores so far' }}</p>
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

    <!-- A round. Two teams split the stage down a seam, more than two share it in columns. -->
    <template v-else-if="round && playing.length">
      <template v-if="pair">
        <div class="half"><Backdrop :look="playing[0]!.style" /></div>
        <div v-if="playing[1]" class="half second" :style="{ '--seam': `${seam}%` }"><Backdrop :look="playing[1].style" /></div>
      </template>
      <div v-else class="half strips">
        <div v-for="team in playing" :key="team.id" :class="['strip', { lead: lead === team.id }]"><Backdrop :look="team.style" /></div>
      </div>

      <section v-if="!shown && !buzzing" :class="['splash', { solo: playing.length === 1, crowd: !pair }]" :style="{ '--teams': playing.length }">
        <template v-for="(team, index) in playing" :key="team.id">
          <p v-if="index === 1 && pair" class="versus">vs</p>
          <div class="splash-name" :style="{ '--n': index }"><TeamName :name="team.name" :look="team.style" stack /></div>
        </template>
        <p class="round-title">Round {{ round.number }}: {{ round.label }}</p>
      </section>

      <section v-else :class="['play', { crowd: !pair }]">
        <h1 v-if="!questionUp" class="question">{{ buzzing && countdown > 0 ? 'Buzzers ready' : round.label }}</h1>
        <h1 v-else-if="!ui!.ownTitle" class="question">{{ round.question }}</h1>

        <div v-if="pair" :class="['side', { boss: lead === playing[0]!.id && playing[1] }]">
          <div class="side-name"><TeamName :name="playing[0]!.name" :look="playing[0]!.style" stack /></div>
          <p :key="playing[0]!.score" class="side-score">{{ playing[0]!.score }}</p>
        </div>
        <div class="centre">
          <BuzzerStage v-if="buzzing" :view="view" :countdown="countdown" />
          <component :is="ui!.board" v-else-if="questionUp && round.data" :view="view" />
        </div>
        <template v-if="pair">
          <div v-if="playing[1]" :class="['side', { boss: lead === playing[1].id }]">
            <div class="side-name"><TeamName :name="playing[1].name" :look="playing[1].style" stack /></div>
            <p :key="playing[1].score" class="side-score">{{ playing[1].score }}</p>
          </div>
          <div v-else class="side" />
        </template>
        <ul v-else class="table">
          <li v-for="team in playing" :key="team.id" :class="{ lead: lead === team.id }">
            <div class="table-name"><TeamName :name="team.name" :look="team.style" /></div>
            <p :key="team.score" class="table-score">{{ team.score }}</p>
          </li>
        </ul>
      </section>

      <footer v-if="shown || buzzing" class="base">
        <p v-if="buzzer && !buzzer.settled" class="how">On the buzzers: <strong>{{ up.length > 4 ? `${up.length} players` : up.join(', ') }}</strong></p>
        <component :is="ui!.foot" v-else-if="ui!.foot && round.data" :view="view" />
        <p v-else class="how">Round {{ round.number }}: {{ round.label }}</p>
        <ul class="others"><li v-for="team in others" :key="team.id">{{ team.name }} <strong>{{ team.score }}</strong></li></ul>
        <Logo class="brand" />
      </footer>
    </template>

    <!-- The buzzer with no round on. -->
    <section v-if="buzzer && !round" class="over"><BuzzerStage :view="view" :countdown="countdown" /></section>

    <div v-if="strikes" :key="slam" class="strike" role="alert" aria-label="Wrong"><BigX :count="strikes" /></div>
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
.tight .column { gap: calc(0.8 * var(--u)); padding-block: calc(1.4 * var(--u)); }
.tight .column-name { height: calc(8 * var(--u)); }
.tight .people { gap: calc(0.4 * var(--u)); }
.tight .people li { font-size: calc(1.5 * var(--u)); }
.big-score, .side-score, .table-score { animation: bump 0.45s cubic-bezier(0.2, 1.8, 0.4, 1); }
@keyframes bump { from { transform: scale(1.6); } }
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

.final { flex: none; padding: calc(2 * var(--u)) calc(3 * var(--u)) calc(2.6 * var(--u)); background: var(--ink); color: var(--paper); text-align: center; font-size: calc(11 * var(--u)); line-height: 1; animation: arrive 1.9s cubic-bezier(0.2, 0.9, 0.2, 1); }
@keyframes arrive { from { transform: scale(2.6); opacity: 0; } 60% { opacity: 1; } }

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
  font-size: calc(1.9 * var(--u));
}
.base .brand { width: calc(12 * var(--u)); margin-left: auto; flex: none; }
.qr { width: calc(9.5 * var(--u)); flex: none; }
.qr :deep(svg) { display: block; width: 100%; height: auto; }
.scores-title { font-family: var(--display); font-size: calc(2.8 * var(--u)); }
.code { font-size: calc(6.4 * var(--u)); line-height: 1; font-weight: 800; letter-spacing: 0.08em; }
.waiting { display: flex; flex-wrap: wrap; gap: calc(0.5 * var(--u)); max-height: calc(9 * var(--u)); overflow: hidden; }
.waiting li { background: var(--ink); color: var(--paper); font-size: calc(1.4 * var(--u)); }

.champion { justify-content: center; text-align: center; }
.champion-name { width: 100%; height: calc(22 * var(--u)); }
.crown { font: 400 calc(3.4 * var(--u)) / 1 var(--display); text-shadow: 0 0 calc(1.4 * var(--u)) rgb(0 0 0 / 0.6); }
.roll { font-size: calc(2.2 * var(--u)); font-weight: 700; max-width: 40em; text-shadow: 0 0 calc(1 * var(--u)) rgb(0 0 0 / 0.8); }

/* The teams light the whole stage, and the light moves with the game. */
.half { position: absolute; inset: 0; z-index: 0; }
@property --seam { syntax: '<percentage>'; inherits: true; initial-value: 50%; }
.second { clip-path: polygon(calc(var(--seam) + 5%) 0, 110% 0, 110% 100%, calc(var(--seam) - 5%) 100%); transition: --seam 0.7s cubic-bezier(0.7, 0, 0.2, 1); }
.strips { display: flex; }
.strip { position: relative; flex: 1 1 0; overflow: hidden; transition: flex-grow 0.7s cubic-bezier(0.7, 0, 0.2, 1); }
.strip.lead { flex-grow: 5; }

.splash { position: relative; z-index: 1; flex: 1; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: calc(3 * var(--u)); gap: calc(2 * var(--u)); }
.splash.solo { grid-template-columns: 1fr; }
.splash.crowd { grid-template-columns: repeat(var(--teams), minmax(0, 1fr)); padding-inline: 0; gap: 0; }
.splash-name { height: calc(26 * var(--u)); min-width: 0; padding: 0 calc(1 * var(--u)); animation: land 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) backwards; animation-delay: calc(var(--n) * 0.13s); }
@keyframes land { from { transform: scale(1.5); opacity: 0; } }
.versus { display: grid; place-items: center; width: calc(9 * var(--u)); aspect-ratio: 1; border-radius: 50%; background: var(--paper); color: var(--ink); font: 400 calc(4.2 * var(--u)) / 1 var(--display); }
.round-title { position: absolute; inset: auto 0 calc(4 * var(--u)); width: fit-content; margin: 0 auto; padding: calc(0.6 * var(--u)) calc(2 * var(--u)); border-radius: calc(0.7 * var(--u)); background: var(--paper); color: var(--ink); font: 650 calc(3 * var(--u)) / 1.1 var(--body); }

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
.play.crowd { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); gap: calc(1.2 * var(--u)); padding-inline: 0; padding-bottom: 0; }
.crowd .centre, .crowd .question { width: calc(76 * var(--u)); max-width: 94%; justify-self: center; }
.crowd .question { width: auto; }
.question {
  grid-column: 1 / -1;
  grid-row: 1;
  justify-self: center;
  max-width: 96%;
  padding: calc(1.1 * var(--u)) calc(2.6 * var(--u));
  border-radius: calc(0.7 * var(--u));
  background: var(--paper);
  font-size: calc(3.1 * var(--u));
  text-align: center;
}
.side, .centre { grid-row: 2; }
.side { display: grid; grid-template-rows: calc(13 * var(--u)) auto; align-content: center; gap: calc(1 * var(--u)); text-align: center; color: #fff; transition: transform 0.5s; }
.side.boss { transform: scale(1.12); }
.side-name { min-width: 0; }
.side-score { font: 800 calc(6.4 * var(--u)) / 1 var(--body); text-shadow: 0 calc(0.2 * var(--u)) calc(1.4 * var(--u)) rgb(0 0 0 / 0.65); }
.centre { min-height: 0; min-width: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
.table { grid-row: 3; display: flex; color: #fff; }
.table li { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: calc(0.3 * var(--u)); padding: calc(0.6 * var(--u)) 0 calc(0.8 * var(--u)); background: rgb(29 29 27 / 0.45); transition: flex-grow 0.7s cubic-bezier(0.7, 0, 0.2, 1), background 0.4s; }
.table .lead { flex-grow: 5; background: rgb(29 29 27 / 0.75); }
.table-name { width: 100%; height: calc(3.6 * var(--u)); padding-inline: calc(0.8 * var(--u)); }
.table-score { font: 800 calc(3.2 * var(--u)) / 1 var(--body); }

.others { display: flex; gap: calc(1.6 * var(--u)); margin-left: auto; font-size: calc(1.5 * var(--u)); }
.others + .brand { margin-left: 0; }

.over { position: absolute; inset: 0; z-index: 8; display: grid; grid-template-rows: minmax(0, 1fr); padding: calc(6 * var(--u)) calc(18 * var(--u)); background: rgb(29 29 27 / 0.72); }
.strike { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; gap: calc(3 * var(--u)); background: rgb(29 29 27 / 0.72); --size: calc(27 * var(--u)); animation: slam 0.28s cubic-bezier(0.2, 1.6, 0.4, 1); }
@keyframes slam { from { transform: scale(1.7); opacity: 0; } }
.strike :deep(.x) { filter: drop-shadow(0 0 calc(0.35 * var(--u)) #fff); }

.sound { position: absolute; z-index: 12; top: calc(1.6 * var(--u)); left: 50%; transform: translateX(-50%); min-height: 48px; padding: 10px 22px; border: 0; border-radius: 8px; background: var(--action); color: #fff; font-weight: 700; font-size: max(16px, calc(1.6 * var(--u))); }
.lost { position: absolute; z-index: 12; top: 12px; right: 12px; padding: 8px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 700; }
</style>
