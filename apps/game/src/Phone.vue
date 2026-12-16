<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { leaders } from './game/engine'
import type { AverageView } from './game/formats/average'
import { readNumber } from './game/numbers'
import { STYLES } from './game/styles'
import Backdrop from './parts/Backdrop.vue'
import Logo from './parts/Logo.vue'
import Marquee from './parts/Marquee.vue'
import TeamName from './parts/TeamName.vue'
import { storage, useRoom } from './room'

const props = defineProps<{ code: string }>()

/** A tap before the buzzers open costs half a second, so hammering the button doesn't pay. */
const PENALTY_MS = 500

const token = storage.get('feud-player') ?? crypto.randomUUID()
storage.set('feud-player', token)

const { view, error, gone, online, now, serverNow, tell } = useRoom(props.code, 'player', token)
const typed = ref(storage.get('feud-name') ?? '')
const renaming = ref(false)

const me = computed(() => view.value?.players.find((player) => player.id === view.value?.me) ?? null)
const team = computed(() => view.value?.teams.find((each) => each.id === me.value?.teamId) ?? null)
const mates = computed(() => (view.value?.players ?? []).filter((player) => team.value && player.teamId === team.value.id && player.id !== me.value?.id))
const round = computed(() => view.value?.round ?? null)
const buzzer = computed(() => view.value?.buzzer ?? null)
const mine = computed(() => !!me.value && !!buzzer.value?.contestants.includes(me.value.id))
const questionUp = computed(() => !!round.value?.question && round.value.showAt !== null && now.value >= round.value.showAt)
const playing = computed(() => !!team.value && !!round.value?.teams.includes(team.value.id))
const won = computed(() => view.value?.scene === 'winner' && !!team.value && leaders(view.value.teams).some((each) => each.id === team.value!.id))

function join() {
  const name = typed.value.trim()
  if (!name) return
  storage.set('feud-name', name)
  if (tell({ t: 'join', name })) renaming.value = false
}

// The secret guess, for rounds that want a number from everybody.
const guessing = computed(() => {
  const data = round.value?.format === 'average' && playing.value && questionUp.value ? (round.value.data as AverageView | null) : null
  return data?.open ? round.value!.id : null
})
const guessed = ref('')
const changing = ref(false)
const number = computed(() => readNumber(guessed.value)?.value ?? null)
const sent = computed(() => view.value?.myGuess ?? null)
watch(guessing, () => {
  guessed.value = ''
  changing.value = false
})
function sendGuess() {
  if (number.value === null || !guessing.value) return
  if (tell({ t: 'guess', roundId: guessing.value, value: number.value })) changing.value = false
}

// The buzzer. Everything here is measured on this phone's own clock, from the moment it opened on this phone.
const open = ref(false)
const count = ref(0)
const tapped = ref<number | null>(null)
const early = ref(false)
let openAt = 0
let frame = 0

watch(
  () => (mine.value ? buzzer.value!.id : null),
  (id) => {
    cancelAnimationFrame(frame)
    open.value = false
    tapped.value = null
    early.value = false
    if (!id) return
    // If the message was held up, the clock starts when it got here, not when it should have.
    openAt = performance.now() + Math.max(0, buzzer.value!.openAt - serverNow())
    const step = () => {
      const left = openAt - performance.now()
      count.value = Math.ceil(left / 1000)
      open.value = left <= (early.value ? -PENALTY_MS : 0)
      if (!open.value) frame = requestAnimationFrame(step)
    }
    step()
  },
)

function tap() {
  if (!mine.value || tapped.value !== null || buzzer.value?.buzzes.length) return
  if (!open.value) {
    early.value = true
    return
  }
  const ms = performance.now() - openAt
  if (!tell({ t: 'buzz', id: buzzer.value!.id, ms })) return
  tapped.value = ms
  navigator.vibrate?.(60)
}

function key(event: KeyboardEvent) {
  if (!mine.value || event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return
  event.preventDefault()
  tap()
}

const place = computed(() => (buzzer.value?.settled ? buzzer.value.buzzes.findIndex((each) => each.playerId === me.value?.id) : -1))
const PLACES = ['First!', 'Second', 'Third', 'Fourth', 'Fifth']
const verdict = computed(() => {
  if (place.value >= 0) return PLACES[place.value] ?? `Number ${place.value + 1}`
  if (tapped.value !== null) return 'Buzzed!'
  if (buzzer.value?.settled) return 'Too slow'
  return ''
})
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} seconds`

// Keep the screen awake: a sleeping phone is a missed face-off.
let lock: WakeLockSentinel | null = null
async function stayAwake() {
  if (document.visibilityState !== 'visible') return
  try {
    lock = await navigator.wakeLock?.request('screen')
  } catch {
    // Low battery mode says no. They'll have to keep tapping.
  }
}
onMounted(() => {
  void stayAwake()
  document.addEventListener('visibilitychange', stayAwake)
  addEventListener('keydown', key)
})
onUnmounted(() => {
  cancelAnimationFrame(frame)
  document.removeEventListener('visibilitychange', stayAwake)
  removeEventListener('keydown', key)
  void lock?.release()
})
</script>

<template>
  <main v-if="gone" class="show plain">
    <Marquee text="Fan Feud" big />
    <h1>{{ gone }}</h1>
    <a class="btn main wide" href="?">Try another code</a>
    <Logo class="brand" />
  </main>

  <main v-else-if="!view" class="show plain"><p>Connecting to {{ code }}.</p></main>

  <main v-else-if="!me || renaming" class="show plain">
    <Marquee text="Fan Feud" big />
    <form @submit.prevent="join">
      <h2>{{ me ? 'Change your name' : "What's your name?" }}</h2>
      <label class="sr" for="name">Your name</label>
      <input id="name" v-model="typed" class="field big" maxlength="20" autocomplete="given-name" />
      <button class="btn main wide" type="submit" :disabled="!typed.trim()">{{ me ? 'Save name' : 'Join the game' }}</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <Logo class="brand" />
  </main>

  <main v-else :class="['show', 'phone', { lit: team }]">
    <Backdrop v-if="team" :look="team.style" />

    <header>
      <button class="me" @click="renaming = true"><span class="sr">Change your name, </span>{{ me.name }}</button>
      <span v-if="!online" class="off" role="status">Reconnecting</span>
      <span v-else-if="team" class="score">{{ team.score }} points</span>
    </header>

    <template v-if="mine && buzzer">
      <p class="question" aria-live="polite">
        <template v-if="questionUp">{{ round!.question }}</template>
        <template v-else-if="early">Too early! That costs you half a second.</template>
        <template v-else>{{ open || tapped !== null ? 'Hit it!' : "You're up. Wait for it." }}</template>
      </p>
      <button
        :class="['buzzer', { open, done: tapped !== null || buzzer.settled, first: place === 0 }]"
        :aria-disabled="!open"
        @pointerdown.prevent="tap"
        @contextmenu.prevent
      >
        <span v-if="verdict">{{ verdict }}</span>
        <span v-else-if="open">Buzz!</span>
        <span v-else-if="count > 0" class="count">{{ Math.min(3, count) }}</span>
        <span v-else>Wait</span>
      </button>
      <p class="under" role="status">
        <template v-if="place >= 0">{{ seconds(buzzer.buzzes[place]!.ms) }}. {{ place === 0 ? 'Say your answer!' : '' }}</template>
        <template v-else-if="tapped !== null">{{ seconds(tapped) }}. Checking who was first.</template>
      </p>
    </template>

    <form v-else-if="guessing" class="guess" @submit.prevent="sendGuess">
      <p class="question">{{ round!.question }}</p>
      <template v-if="sent === null || changing">
        <label for="guess">Your secret guess</label>
        <input id="guess" v-model="guessed" class="field number" inputmode="decimal" autocomplete="off" maxlength="18" />
        <p v-if="guessed && number === null" class="tip">That needs to be a number.</p>
        <button class="btn main wide" type="submit" :disabled="number === null">Send my guess</button>
      </template>
      <template v-else>
        <p class="you">Your guess is in</p>
        <p class="sent">{{ sent.toLocaleString('en-GB', { maximumFractionDigits: 6 }) }}</p>
        <button class="btn wide" type="button" @click="changing = true">Change it</button>
      </template>
    </form>

    <template v-else>
      <div class="middle">
        <template v-if="team">
          <p class="you">{{ won ? 'You won!' : "You're on team" }}</p>
          <div class="name"><TeamName :name="team.name" :look="team.style" stack /></div>
          <p v-if="mates.length" class="mates">with {{ mates.map((mate) => mate.name).join(', ') }}</p>
        </template>
        <template v-else>
          <Marquee :text="`You're in, ${me.name}!`" />
          <p class="wait">The host is picking teams. Your phone will change colour when you have one.</p>
        </template>
      </div>
      <p v-if="questionUp && round" class="question small">{{ round.question }}</p>
      <p v-else-if="round && round.showAt === null && playing" class="question small">Your team is up. Get ready.</p>
      <p class="hint">
        {{ team ? 'Keep this page open. It turns into your buzzer when it\'s your turn.' : '' }}
      </p>
    </template>
    <p v-if="error" class="toast" role="alert">{{ error }}</p>
    <span v-if="team" class="sr">{{ STYLES[team.style].name }} colours</span>
  </main>
</template>

<style scoped>
.plain { display: flex; flex-direction: column; gap: 32px; padding: 44px max(20px, calc(50% - 12rem)) 32px; text-align: center; }
.plain form { display: grid; gap: 14px; }
.plain > h1:not(.marquee), .plain h2 { font-size: 1.8rem; }
.brand { width: 150px; margin: auto auto 0; }
.big.field { min-height: 68px; font-size: 1.7rem; font-weight: 750; text-align: center; }
.phone {
  padding: max(14px, env(safe-area-inset-top)) 18px max(18px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
}
.phone > :not(.backdrop, .sr) { position: relative; z-index: 1; }
.backdrop { z-index: 0; }
header { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-weight: 700; }
.me, .score, .off { min-height: 44px; display: inline-flex; align-items: center; padding: 0 14px; border: 0; border-radius: 10px; background: var(--glass); color: #fff; }
.score { color: var(--bulb); font-weight: 800; }
.off { background: var(--wrong); color: #fff; }
.middle { flex: 1; display: grid; align-content: center; justify-items: center; gap: 10px; text-align: center; width: 100%; }
.wait { max-width: 20rem; margin-top: 14px; font-size: 1.15rem; font-weight: 600; text-wrap: balance; }
.lit .middle { text-shadow: 0 1px 10px rgb(0 0 0 / 0.65); }
.you { font-size: 1.25rem; font-weight: 700; }
.name { width: 100%; height: min(22dvh, 180px); }
.mates { font-size: 1.1rem; font-weight: 600; max-width: 22rem; }
.question { margin-top: 14px; padding: 14px 16px; border-radius: 12px; background: var(--glass); font: 750 1.4rem/1.2 var(--body); text-align: center; min-height: 5.2rem; display: grid; place-content: center; }
.question.small { font-size: 1.15rem; min-height: 0; }
.hint { margin-top: 12px; text-align: center; font-size: 0.95rem; font-weight: 600; }
.lit .hint { text-shadow: 0 1px 8px rgb(0 0 0 / 0.75); }
/* A dome in a ring of bulbs, like the sign. The bulbs go out when it's too late to tap. */
.buzzer {
  position: relative;
  flex: none;
  margin: auto;
  width: min(86vw, 52dvh);
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--hull);
  color: #fff;
  font: 800 clamp(2.2rem, 13vw, 3.6rem)/1 var(--body);
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.6);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.buzzer::before { content: ''; position: absolute; inset: 7px; border: 8px dotted var(--bulb); border-radius: 50%; }
.buzzer > span { position: absolute; inset: 24px 24px 34px; display: grid; place-items: center; border-radius: 50%; background: #56557c; box-shadow: 0 10px 0 var(--glass); }
.buzzer .count { font-size: clamp(6rem, 36vw, 10rem); }
.buzzer.open > span { background: var(--wrong); }
.buzzer.open:active > span, .buzzer.done > span { transform: translateY(8px); box-shadow: 0 2px 0 var(--glass); }
.buzzer.done > span { background: #56557c; }
.buzzer.done:not(.first)::before { opacity: 0.35; }
.buzzer.first > span { background: var(--bulb); color: var(--glass); }
.under { min-height: 3.2rem; display: grid; place-content: center; text-align: center; font-weight: 750; font-size: 1.15rem; text-shadow: 0 1px 8px rgb(0 0 0 / 0.8); }
.guess { flex: 1; display: grid; align-content: center; justify-items: center; gap: 14px; text-align: center; text-shadow: 0 1px 8px rgb(0 0 0 / 0.75); }
.guess .question { width: 100%; text-shadow: none; }
.guess label { font-weight: 700; font-size: 1.15rem; }
.guess .btn { text-shadow: none; }
.number.field { color: var(--bulb); min-height: 84px; font-size: 2.6rem; font-weight: 800; text-align: center; text-shadow: none; }
.sent { font-size: 4rem; line-height: 1; font-weight: 800; overflow-wrap: anywhere; }
.tip { font-weight: 700; }
.toast { padding: 10px 14px; border-radius: 8px; background: var(--wrong); color: #fff; font-weight: 650; }
</style>
