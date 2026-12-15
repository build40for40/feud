<script setup lang="ts">
import { computed, ref } from 'vue'

import { fairPick } from '../formats/cue'
import { chip } from '../formats/remote'
import type { RemoteProps } from '../formats/remote'
import PickPeople from './PickPeople.vue'

const props = defineProps<RemoteProps & { now: number }>()

const picked = ref<string[]>(fairPick(props.view))

const buzzer = computed(() => props.view.buzzer)
const counting = computed(() => !!buzzer.value?.up && props.now < buzzer.value.openAt)
const order = computed(() =>
  (buzzer.value?.buzzes ?? []).map((buzz) => {
    const player = props.view.players.find((each) => each.id === buzz.playerId)
    return { id: buzz.playerId, name: player?.name ?? 'Somebody', teamId: player?.teamId, time: (buzz.ms / 1000).toFixed(2) }
  }),
)
</script>

<template>
  <div class="stack">
    <template v-if="buzzer?.up || order.length">
      <p v-if="!order.length" role="status"><strong>{{ counting ? 'Counting down.' : 'Buzzers are open.' }}</strong></p>
      <ol class="order"><li v-for="entry in order" :key="entry.id"><b :style="chip(view, entry.teamId)">{{ entry.name }}</b> {{ entry.time }}s</li></ol>
      <div class="chips">
        <button v-if="buzzer?.up" class="btn" @click="act({ do: 'clearBuzzer' })">{{ order.length ? 'Take it off the screen' : 'Cancel' }}</button>
        <button class="btn quiet" :disabled="counting" @click="act({ do: 'arm', contestants: buzzer!.contestants, again: true })">Same people, buzz again</button>
      </div>
    </template>
    <template v-if="!buzzer?.up">
      <PickPeople v-model="picked" :view="view" />
      <button class="btn main" :disabled="!picked.length" @click="act({ do: 'arm', contestants: picked })">Start the countdown</button>
    </template>
  </div>
</template>

<style scoped>
.order li { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 1.15rem; }
.order b { padding: 4px 12px; border-radius: 8px; background: var(--ink); color: var(--paper); }
</style>
