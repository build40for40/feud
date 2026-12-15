<script setup lang="ts">
import { computed, reactive } from 'vue'

import type { Item } from '../game/engine'
import { FORMATS } from '../game/formats'
import { rank, total } from '../game/formats/feud'
import { MAX_ENTRIES } from '../game/formats/format'
import { readNumber, showNumber } from '../game/numbers'

/** Types in one round of any format. */
const props = defineProps<{ item: Item }>()
const emit = defineEmits<{ save: [item: Item]; cancel: [] }>()

const label = props.item.format === 'final' ? 'The final' : FORMATS[props.item.format].label
const board = props.item.format === 'feud' || props.item.format === 'danger'
const draft = reactive({
  text: props.item.text,
  trap: props.item.format === 'danger' ? props.item.trap : true,
  answer: props.item.format === 'average' && props.item.text ? showNumber(props.item.answer) : '',
  lines: 'entries' in props.item ? props.item.entries.map((entry) => ({ text: entry.text, number: showNumber(entry) })) : [],
})
while (board && draft.lines.length < 4) draft.lines.push({ text: '', number: '' })

const filled = computed(() => draft.lines.filter((line) => line.text.trim() || line.number.trim()))
const entries = computed(() =>
  filled.value.flatMap((line) => {
    const amount = readNumber(line.number)
    return line.text.trim() && amount ? [{ text: line.text.trim(), ...amount }] : []
  }),
)
const answer = computed(() => readNumber(draft.answer))
const problem = computed(() => {
  if (!draft.text.trim() && props.item.format !== 'final') return props.item.format === 'freestyle' ? 'Type what goes on the screen.' : 'Type the question.'
  if (board && !filled.value.length) return 'Add at least one answer.'
  if (board && entries.value.length < filled.value.length) return 'Every answer needs words and a number.'
  if (props.item.format === 'feud' && entries.value.some((entry) => entry.value <= 0)) return 'Points have to be more than zero.'
  if (props.item.format === 'feud' && entries.value.some((entry) => !Number.isInteger(entry.value))) return 'Points have to be whole numbers.'
  if (props.item.format === 'average' && !answer.value) return 'Type the real answer, as a number.'
  return ''
})
const sum = computed(() => total(entries.value))

function save() {
  if (problem.value) return
  const base = { id: props.item.id, text: draft.text.trim() }
  if (props.item.format === 'feud') emit('save', { ...base, format: 'feud', entries: rank(entries.value) })
  else if (props.item.format === 'danger') emit('save', { ...base, format: 'danger', entries: entries.value, trap: draft.trap })
  else if (props.item.format === 'average') emit('save', { ...base, format: 'average', answer: answer.value! })
  else emit('save', { ...base, format: props.item.format })
}
</script>

<template>
  <form class="stack" @submit.prevent="save">
    <h1>{{ label }}</h1>
    <label class="stack tight">{{ item.format === 'final' ? 'Title' : item.format === 'freestyle' ? 'What goes on the screen' : 'Question' }}<input v-model="draft.text" class="field" maxlength="200" :placeholder="item.format === 'final' ? 'The final' : ''" /></label>
    <template v-if="board">
      <div v-for="(line, index) in draft.lines" :key="index" class="row">
        <input v-model="line.text" class="field" maxlength="60" :aria-label="`Answer ${index + 1}`" :placeholder="`Answer ${index + 1}`" />
        <input v-model="line.number" class="field number" :aria-label="`${item.format === 'feud' ? 'Points' : 'Number'} for answer ${index + 1}`" :placeholder="item.format === 'feud' ? 'Points' : 'Number'" maxlength="20" />
      </div>
      <button v-if="draft.lines.length < MAX_ENTRIES" type="button" class="btn quiet" @click="draft.lines.push({ text: '', number: '' })">Add an answer</button>
    </template>
    <label v-if="item.format === 'average'" class="stack tight">The real answer<input v-model="draft.answer" class="field" maxlength="20" inputmode="decimal" /></label>
    <label v-if="item.format === 'danger'" class="check"><input v-model="draft.trap" type="checkbox" /> The lowest is the trap. Untick it for the climb.</label>
    <p v-if="item.format === 'feud'">Adds up to <strong>{{ sum }}</strong>.</p>
    <p v-if="problem" class="soft">{{ problem }}</p>

    <div class="row">
      <button class="btn main" type="submit" :disabled="!!problem">Save</button>
      <button class="btn quiet" type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
h1 { font-size: 1.7rem; }
.tight { gap: 4px; font-weight: 650; }
.number { width: 112px; flex: none; }
.check { display: flex; gap: 12px; align-items: center; min-height: 44px; }
.check input { width: 22px; height: 22px; accent-color: var(--ink); flex: none; }
</style>
