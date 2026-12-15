<script setup lang="ts">
import { computed, ref } from 'vue'

import { chip } from '../formats/remote'
import type { RemoteProps } from '../formats/remote'

defineProps<RemoteProps>()
const QUICK = [10, 50, 100]
const picked = ref(50)
const typed = ref('')
const amount = computed(() => {
  const own = Number(typed.value)
  return typed.value.trim() ? (Number.isInteger(own) && own > 0 ? own : 0) : picked.value
})
function quick(value: number) {
  picked.value = value
  typed.value = ''
}
</script>

<template>
  <div class="stack">
    <div class="row">
      <button v-for="value in QUICK" :key="value" class="btn grow" :class="{ main: !typed && picked === value }" :aria-pressed="!typed && picked === value" @click="quick(value)">{{ value }}</button>
      <input v-model="typed" class="field other" inputmode="numeric" maxlength="6" placeholder="Other" aria-label="Another number of points" />
    </div>
    <div v-for="team in view.teams" :key="team.id" class="row">
      <button class="btn step" :disabled="!amount" :aria-label="`Take ${amount} from ${team.name}`" @click="act({ do: 'points', teamId: team.id, points: -amount })">−{{ amount || '' }}</button>
      <p class="team">{{ team.name }} <strong>{{ team.score }}</strong></p>
      <button class="btn step" :disabled="!amount" :style="chip(view, team.id)" :aria-label="`Give ${amount} to ${team.name}`" @click="act({ do: 'points', teamId: team.id, points: amount })">+{{ amount || '' }}</button>
    </div>
  </div>
</template>

<style scoped>
.grow { flex: 1; }
.other { width: 92px; flex: none; text-align: center; }
.team { flex: 1; min-width: 0; text-align: center; line-height: 1.2; overflow-wrap: anywhere; }
.step { min-width: 84px; padding-inline: 8px; }
</style>
