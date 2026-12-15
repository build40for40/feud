<script setup lang="ts">
import type { Cue, CueButton } from '../formats/cue'
import { chip } from '../formats/remote'
import type { View } from '../game/protocol'

/** What to do next, where a thumb can reach it. */
defineProps<{ view: View; cue: Cue }>()
defineEmits<{ press: [button: CueButton] }>()
</script>

<template>
  <div class="cue">
    <p role="status">{{ cue.say }}</p>
    <div class="buttons">
      <button
        v-for="button in cue.buttons"
        :key="button.label"
        :class="['btn', button.look, { small: button.small }]"
        :style="button.look === 'main' && button.team ? chip(view, button.team) : {}"
        :aria-label="button.spoken"
        @click="$emit('press', button)"
      >{{ button.label }}</button>
    </div>
  </div>
</template>

<style scoped>
.cue { display: grid; gap: 10px; padding: 12px 16px 14px; background: var(--shade); border-bottom: 2px solid var(--line); }
p { font-size: 1.2rem; font-weight: 750; line-height: 1.25; text-wrap: balance; }
.buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.btn { flex: 1 1 100%; min-height: 48px; }
.btn.small { flex: 1 1 28%; padding-inline: 8px; }
/* Side by side, the obvious one gets more of the row. */
.main.small { flex-grow: 2; }
.main, .wrong { min-height: 60px; font-size: 1.2rem; font-weight: 750; }
</style>
