<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'

import Home from './Home.vue'
import { isRoomCode } from './game/protocol'

const Screen = defineAsyncComponent(() => import('./Screen.vue'))
const Host = defineAsyncComponent(() => import('./Host.vue'))
const Phone = defineAsyncComponent(() => import('./Phone.vue'))
const Backgrounds = defineAsyncComponent(() => import('./Backgrounds.vue'))

const query = new URLSearchParams(location.search)
const code = (name: string) => {
  const value = (query.get(name) ?? '').toUpperCase()
  return isRoomCode(value) ? value : ''
}
const hostKey = ref(location.hash.slice(1))
</script>

<template>
  <Screen v-if="code('screen')" :code="code('screen')" />
  <Host v-else-if="code('host')" :code="code('host')" :host-key="hostKey" />
  <Phone v-else-if="code('room')" :code="code('room')" />
  <Backgrounds v-else-if="code('backgrounds')" :code="code('backgrounds')" :team-id="query.get('team')" />
  <Home v-else />
</template>
