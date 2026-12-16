<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'

import { drawBackground } from './background'
import Logo from './parts/Logo.vue'
import { useRoom } from './room'

const props = defineProps<{ code: string; teamId: string | null }>()
const { view, gone } = useRoom(props.code, 'screen')

const teams = computed(() => {
  const all = view.value?.teams ?? []
  const one = all.filter((team) => team.id === props.teamId)
  return one.length ? one : all
})
const pictures = ref<Record<string, string>>({})
const error = ref('')

watch(
  () => JSON.stringify(teams.value.map(({ id, name, style }) => [id, name, style])),
  async () => {
    try {
      for (const { id, name, style } of teams.value) {
        const url = URL.createObjectURL(await drawBackground(name, style))
        if (pictures.value[id]) URL.revokeObjectURL(pictures.value[id])
        pictures.value[id] = url
      }
    } catch (problem) {
      error.value = problem instanceof Error ? problem.message : "The picture didn't load."
    }
  },
)
onUnmounted(() => Object.values(pictures.value).forEach((url) => URL.revokeObjectURL(url)))

const fileName = (name: string) => `team-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'background'}.jpg`
</script>

<template>
  <main class="show page">
    <Logo class="brand" />
    <h1>{{ gone || 'Your team background' }}</h1>
    <ol v-if="!gone" class="steps">
      <li>Download your team's picture on the computer you're using for the call.</li>
      <li>In Google Meet, open Backgrounds and effects and upload it.</li>
      <li>The words look backwards to you. Everyone else sees them the right way round.</li>
    </ol>
    <p v-if="error" class="error" role="alert">{{ error }} Reload the page to try again.</p>
    <section v-for="team in teams" :key="team.id" class="one">
      <img v-if="pictures[team.id]" :src="pictures[team.id]" :alt="`Background for team ${team.name}`" width="1920" height="1080" />
      <div v-else class="blank" />
      <a v-if="pictures[team.id]" class="btn main" :href="pictures[team.id]" :download="fileName(team.name)">Download {{ team.name }}</a>
    </section>
  </main>
</template>

<style scoped>
.page { padding: 32px max(18px, calc(50% - 22rem)) 60px; display: grid; align-content: start; gap: 20px; }
.brand { width: 150px; }
h1 { font-size: clamp(2rem, 8vw, 3rem); }
.steps { list-style: decimal; padding-left: 1.3em; display: grid; gap: 4px; }
.one { display: grid; gap: 12px; justify-items: start; margin-top: 12px; }
img, .blank { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; border-radius: 10px; background: var(--glass); }
</style>
