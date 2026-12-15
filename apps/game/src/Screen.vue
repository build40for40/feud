<script setup lang="ts">
import { renderSVG } from 'uqr'
import { computed, ref, watch } from 'vue'

import { BOARDS } from './formats/boards'
import { leaders } from './game/engine'
import type { Effect, Team } from './game/engine'
import BigX from './parts/BigX.vue'
import BuzzerStage from './parts/BuzzerStage.vue'
import Logo from './parts/Logo.vue'
import Marquee from './parts/Marquee.vue'
import Podium from './parts/Podium.vue'
import { STYLES } from './game/styles'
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
/** The spotlights take the colours of the first and last team on stage. */
const beams = computed(() => {
  const all = playing.value.length ? playing.value : view.value?.scene === 'winner' ? winners.value : teams.value
  const color = (team: Team | undefined) => (team ? STYLES[team.style].solid : 'transparent')
  return { '--left': color(all[0]), '--right': color(all[all.length - 1]) }
})
const title = computed(() => {
  const scene = view.value?.scene
  if (scene === 'final') return view.value!.finalText
  if (scene === 'winner') return winners.value.length > 1 ? "It's a draw!" : 'Your champions!'
  return scene === 'scores' ? 'The scores so far' : 'Fan Feud'
})
const standing = computed(() => (view.value?.scene === 'lobby' ? teams.value : view.value?.scene === 'winner' ? winners.value : ranked.value))
</script>

<template>
  <main v-if="gone || !view" class="stage note"><h1>{{ gone || 'Connecting.' }}</h1></main>

  <main v-else class="stage" :style="beams">
    <!-- Between rounds: the sign, and every team on its podium. -->
    <template v-if="view.scene !== 'round'">
      <header class="sign"><Marquee :text="title" big /></header>
      <section :class="['line', view.scene, { packed: standing.length > 4 }]">
        <Podium v-for="team in standing" :key="team.id" :team="team" :score="view.scene !== 'lobby' || !!team.score">
          <TransitionGroup tag="ul" name="pop" :class="['people', { many: on(team).length > (view.scene === 'lobby' && standing.length < 5 ? 5 : 3) }]">
            <li v-for="player in on(team)" :key="player.id" :class="{ off: !player.online }">{{ player.name }}</li>
          </TransitionGroup>
        </Podium>
      </section>
      <footer v-if="view.scene === 'lobby'" class="base join">
        <div class="qr" aria-hidden="true" v-html="qr" />
        <p>Playing? Join on your phone at <strong>{{ joinAt }}</strong></p>
        <p class="code"><span class="sr">Room code </span>{{ code }}</p>
        <TransitionGroup v-if="waiting.length" tag="ul" name="pop" class="waiting" aria-label="Waiting for a team">
          <li v-for="player in waiting" :key="player.id">{{ player.name }}</li>
        </TransitionGroup>
        <Logo class="brand" />
      </footer>
      <footer v-else class="base"><p>{{ view.scene === 'winner' ? 'Thanks for playing' : 'Fan Feud' }}</p><Logo class="brand" /></footer>
    </template>

    <!-- A round: the board in the middle, with a podium each side for two teams or a row underneath for more. -->
    <template v-else-if="round && playing.length">
      <template v-if="!shown && !buzzing">
        <header class="sign"><Marquee :text="`Round ${round.number}: ${round.label}`" big /></header>
        <section :class="['line', 'versus', { packed: playing.length > 4 }]">
          <template v-for="(team, index) in playing" :key="team.id">
            <p v-if="index === 1 && pair" class="vs">vs</p>
            <Podium class="enter" :style="{ '--n': index }" :team="team" score />
          </template>
        </section>
      </template>

      <section v-else :class="['play', { crowd: !pair }]">
        <h1 class="question" :style="{ '--long': Math.max(1, Math.sqrt((questionUp ? (round.question ?? '').length : 1) / 56)) }">{{ !questionUp ? (buzzing && countdown > 0 ? 'Buzzers ready' : round.label) : ui!.ownTitle ? round.label : round.question }}</h1>
        <Podium v-if="pair" class="side" :team="playing[0]!" score :lead="lead === playing[0]!.id && !!playing[1]" :dim="!!lead && lead !== playing[0]!.id" />
        <div :class="['set', { banked: ui!.bank && round.data && questionUp }]">
          <p v-if="ui!.bank && round.data && questionUp" class="bank"><component :is="ui!.bank" :view="view" /></p>
          <div class="glass">
            <BuzzerStage v-if="buzzing" :view="view" :countdown="countdown" />
            <component :is="ui!.board" v-else-if="questionUp && round.data" :view="view" />
          </div>
        </div>
        <Podium v-if="pair && playing[1]" class="side" :team="playing[1]" score :lead="lead === playing[1].id" :dim="!!lead && lead !== playing[1].id" />
        <div v-if="!pair" class="table">
          <Podium v-for="team in playing" :key="team.id" :team="team" score low :lead="lead === team.id" :dim="!!lead && lead !== team.id" />
        </div>
      </section>

      <footer class="base">
        <p v-if="!shown && !buzzing">{{ playing.length > 2 ? 'Everyone plays' : 'Teams, take your places' }}</p>
        <p v-else-if="buzzer && !buzzer.settled">On the buzzers: <strong>{{ up.length > 4 ? `${up.length} players` : up.join(', ') }}</strong></p>
        <component :is="ui!.foot" v-else-if="ui!.foot && round.data" :view="view" />
        <p v-else>Round {{ round.number }}: {{ round.label }}</p>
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
  --night: #0c0a2c;
  --hull: #2a2478;
  --glass: #07061c;
  --panel: #2a50ea;
  --panel-low: #1730a8;
  --edge: #8fa6ff;
  --bulb: #ffd05c;
  position: relative;
  isolation: isolate;
  height: 100dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--night);
  color: #fff;
  font-size: calc(1.5 * var(--u));
}
/* Two spotlights in the teams' colours, and the floor they land on. */
.stage::before, .stage::after { content: ''; position: absolute; inset: 0; z-index: -1; }
.stage::before {
  background:
    conic-gradient(from 142deg at 22% -12%, transparent, var(--left) 14deg, transparent 34deg),
    conic-gradient(from 184deg at 78% -12%, transparent, var(--right) 20deg, transparent 34deg);
  opacity: 0.75;
}
.stage::after { top: auto; height: 34%; background: radial-gradient(60% 100% at 50% 100%, #4a3fd0, transparent); }
.note { align-items: center; justify-content: center; font-size: 2rem; padding: 20px; text-align: center; }
strong { font-weight: 800; }

.sign { flex: none; padding: calc(2.2 * var(--u)) calc(2 * var(--u)) 0; }
.line { flex: 1; min-height: 0; display: flex; justify-content: center; align-items: stretch; gap: calc(2 * var(--u)); padding: calc(2.2 * var(--u)) calc(3 * var(--u)) calc(1.8 * var(--u)); }
.line > .podium { flex: 1 1 0; max-width: calc(30 * var(--u)); }
.packed { gap: calc(1 * var(--u)); padding-inline: calc(1.6 * var(--u)); }
.winner > .podium { max-width: calc(56 * var(--u)); background: var(--bulb); box-shadow: 0 0 calc(5 * var(--u)) var(--bulb); }
.versus > .podium { max-width: calc(36 * var(--u)); }
.vs { align-self: center; flex: none; display: grid; place-items: center; width: calc(9 * var(--u)); aspect-ratio: 1; border-radius: 50%; background: var(--bulb); color: var(--glass); font: 800 calc(4 * var(--u)) / 1 var(--body); }
.enter { animation: land 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) backwards; animation-delay: calc(var(--n) * 0.13s); }
@keyframes land { from { transform: scale(1.4); opacity: 0; } }
.people { display: flex; flex-wrap: wrap; justify-content: center; align-content: center; gap: calc(0.5 * var(--u)); width: 100%; margin-bottom: auto; }
.people li, .waiting li { max-width: 100%; padding: calc(0.3 * var(--u)) calc(1 * var(--u)); border-radius: calc(0.5 * var(--u)); background: var(--glass); color: #fff; font-size: calc(1.8 * var(--u)); font-weight: 700; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.people.many li { font-size: calc(1.45 * var(--u)); padding-inline: calc(0.7 * var(--u)); }
.people .off { opacity: 0.6; }
.pop-enter-active { transition: transform 0.35s cubic-bezier(0.2, 1.8, 0.4, 1); }
.pop-enter-from { transform: scale(0.3); }

.base { position: relative; z-index: 3; flex: none; min-height: calc(5 * var(--u)); display: flex; align-items: center; gap: calc(2 * var(--u)); padding: calc(0.6 * var(--u)) calc(2 * var(--u)); background: var(--glass); font-size: calc(1.9 * var(--u)); font-weight: 600; }
.base .brand { width: calc(11 * var(--u)); margin-left: auto; flex: none; }
.join { font-size: calc(2.1 * var(--u)); }
.qr { width: calc(9.5 * var(--u)); flex: none; padding: calc(0.3 * var(--u)); border-radius: calc(0.5 * var(--u)); background: #fff; }
.qr :deep(svg) { display: block; width: 100%; height: auto; }
.code { color: var(--bulb); font-size: calc(6.4 * var(--u)); line-height: 1; font-weight: 800; letter-spacing: 0.08em; }
.waiting { display: flex; flex-wrap: wrap; gap: calc(0.5 * var(--u)); max-height: calc(9 * var(--u)); overflow: hidden; }
.waiting li { background: var(--hull); font-size: calc(1.4 * var(--u)); }
.others { display: flex; gap: calc(1.6 * var(--u)); margin-left: auto; font-size: calc(1.4 * var(--u)); white-space: nowrap; }
.others + .brand { margin-left: 0; }

.play { position: relative; z-index: 1; flex: 1; min-height: 0; display: grid; grid-template: auto minmax(0, 1fr) / calc(18 * var(--u)) minmax(0, 1fr) calc(18 * var(--u)); gap: calc(1.4 * var(--u)) calc(1.8 * var(--u)); padding: calc(1.5 * var(--u)) calc(1.8 * var(--u)); }
.question { grid-column: 1 / -1; justify-self: center; max-width: 96%; padding: calc(0.4 * var(--u)) calc(2 * var(--u)); font-size: calc(3.7 * var(--u) / var(--long)); font-weight: 780; text-align: center; text-shadow: 0 0 calc(1.4 * var(--u)) var(--night), 0 0 calc(0.5 * var(--u)) var(--night); }
.side { align-self: center; height: min(100%, calc(31 * var(--u))); }
.set { position: relative; grid-column: 2; min-width: 0; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); padding: calc(1.7 * var(--u)); border-radius: calc(3 * var(--u)); background: var(--hull); box-shadow: 0 calc(0.8 * var(--u)) calc(3 * var(--u)) rgb(0 0 0 / 0.6); }
.set::before { content: ''; position: absolute; inset: calc(0.55 * var(--u)); border: calc(0.62 * var(--u)) dotted var(--bulb); border-radius: calc(2.5 * var(--u)); }
.glass { position: relative; min-width: 0; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); padding: calc(1.3 * var(--u)); border-radius: calc(1.6 * var(--u)); background: var(--glass); }
.banked { margin-top: calc(2.4 * var(--u)); }
.banked .glass { padding-top: calc(3 * var(--u)); }
.bank { position: absolute; z-index: 2; left: 50%; top: calc(-2.6 * var(--u)); transform: translateX(-50%); display: grid; place-items: center; min-width: calc(13 * var(--u)); height: calc(6.6 * var(--u)); padding: 0 calc(1.6 * var(--u)); border: calc(0.7 * var(--u)) solid var(--hull); border-radius: calc(1.6 * var(--u)); background: var(--glass); color: var(--bulb); font: 800 calc(5 * var(--u)) / 1 var(--body); }
.crowd { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); }
.crowd .set { grid-column: 1; width: calc(80 * var(--u)); max-width: 100%; justify-self: center; }
.table { display: flex; justify-content: center; gap: calc(0.9 * var(--u)); height: calc(6.4 * var(--u)); }
.table > .podium { flex: 1 1 0; max-width: calc(26 * var(--u)); }

.over { position: absolute; inset: 0; z-index: 8; display: grid; grid-template-rows: minmax(0, 1fr); padding: calc(6 * var(--u)) calc(18 * var(--u)); background: rgb(7 6 28 / 0.8); }
.strike { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; gap: calc(3 * var(--u)); background: rgb(7 6 28 / 0.8); --size: calc(27 * var(--u)); animation: slam 0.28s cubic-bezier(0.2, 1.6, 0.4, 1); }
@keyframes slam { from { transform: scale(1.7); opacity: 0; } }
.strike :deep(.x) { filter: drop-shadow(0 0 calc(0.35 * var(--u)) #fff); }

.sound { position: absolute; z-index: 12; top: calc(1.6 * var(--u)); left: 50%; transform: translateX(-50%); min-height: 48px; padding: 10px 22px; border: 0; border-radius: 8px; background: var(--action); color: #fff; font-weight: 700; font-size: max(16px, calc(1.6 * var(--u))); }
.lost { position: absolute; z-index: 12; top: 12px; right: 12px; padding: 8px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 700; }
</style>
