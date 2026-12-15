<script setup lang="ts">
import { ref } from 'vue'

import { isRoomCode } from './game/protocol'
import Logo from './parts/Logo.vue'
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
  <main class="home">
    <Logo class="brand" />
    <h1>Fan Feud</h1>
    <p class="lead">We asked the fans. Now guess what they said.</p>

    <form class="join" @submit.prevent="join">
      <label for="code">Room code</label>
      <input id="code" v-model="typed" class="field code" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" />
      <button class="btn main wide" type="submit">Join the game</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>

    <div class="host">
      <p class="soft">Running the show?</p>
      <a v-if="last" class="btn" :href="links.host(last.code, last.key)">Go back to game {{ last.code }}</a>
      <button class="btn" :disabled="busy" @click="host">Host a new game</button>
    </div>
  </main>
</template>

<style scoped>
.home { max-width: 26rem; margin: 0 auto; padding: 40px 20px 56px; }
.brand { width: 168px; }
h1 { margin-top: 44px; font-size: clamp(3.4rem, 18vw, 5rem); letter-spacing: -0.02em; line-height: 0.95; }
.lead { margin-top: 14px; font-size: 1.2rem; }
.join { margin-top: 36px; display: grid; gap: 10px; }
label { font-weight: 650; }
.code { font-size: 2.4rem; font-weight: 800; letter-spacing: 0.28em; text-indent: 0.28em; text-align: center; text-transform: uppercase; }
.host { margin-top: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.host p { width: 100%; }
</style>
