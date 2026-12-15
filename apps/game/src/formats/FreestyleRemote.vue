<script setup lang="ts">
import { computed, ref } from 'vue'

import type { FreestyleState } from '../game/formats/freestyle'
import TurnPicker from './TurnPicker.vue'
import { mover } from './remote'
import type { RemoteProps } from './remote'

const props = defineProps<RemoteProps>()
const move = mover(props)
const now = computed(() => (props.view.host!.round!.state as FreestyleState).text)
const text = ref(now.value)
</script>

<template>
  <form class="stack" @submit.prevent="move({ kind: 'text', text })">
    <label for="words"><strong>On the big screen</strong></label>
    <textarea id="words" v-model="text" class="field" rows="3" maxlength="200" />
    <button class="btn main" type="submit" :disabled="!text.trim() || text.trim() === now">Put it up</button>
    <TurnPicker :view="view" :act="act" />
  </form>
</template>
