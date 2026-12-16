<script setup lang="ts">
import { ref } from 'vue'

import { isRoomCode } from './game/protocol'
import Logo from './parts/Logo.vue'
import Marquee from './parts/Marquee.vue'
import { createRoom, links, storage } from './room'

const typed = ref('')
const error = ref('')
const busy = ref(false)

/** The last game hosted from this browser, so a closed tab isn't a lost show. */
const last = (() => {
  const [code = '', key = ''] = (storage.get('feud-host') ?? '').split('#')
  return isRoomCode(code) && key ? { code, key } : null
})()

function join() {
  const code = typed.value.trim().toUpperCase()
  if (!isRoomCode(code)) {
    error.value = "A room code is four letters. It's on the big screen."
    return
  }
  location.href = links.join(code)
}

async function host() {
  busy.value = true
  error.value = ''
  try {
    const { code, hostKey } = await createRoom()
    storage.set('feud-host', `${code}#${hostKey}`)
    location.href = links.host(code, hostKey)
  } catch (problem) {
    error.value = problem instanceof Error ? problem.message : 'Something went wrong. Try again.'
    busy.value = false
  }
}
</script>

<template>
  <main class="show home">
    <Marquee text="Fan Feud" big />
    <p class="lead">We asked the fans. Now guess what they said.</p>

    <form class="join" @submit.prevent="join">
      <label for="code">Room code</label>
      <input id="code" v-model="typed" class="field code" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" />
      <button class="btn main wide" type="submit">Join the game</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>

    <div class="host">
      <p>Running the show?</p>
      <a v-if="last" class="btn" :href="links.host(last.code, last.key)">Go back to game {{ last.code }}</a>
      <button class="btn" :disabled="busy" @click="host">Host a new game</button>
    </div>
    <Logo class="brand" />
  </main>
</template>

<style scoped>
.home { display: flex; flex-direction: column; padding: 44px max(20px, calc(50% - 12rem)) 32px; text-align: center; }
.lead { margin-top: 22px; font-size: 1.3rem; font-weight: 600; line-height: 1.3; text-wrap: balance; }
.join { margin-top: 32px; display: grid; gap: 12px; }
label { font-size: 1.15rem; font-weight: 700; }
.code.field { min-height: 92px; color: var(--bulb); font-size: 3.4rem; line-height: 1; font-weight: 800; letter-spacing: 0.16em; text-indent: 0.16em; text-align: center; text-transform: uppercase; }
.host { margin: 40px 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.host p { width: 100%; font-weight: 600; }
.brand { width: 150px; margin: auto auto 0; }
</style>
