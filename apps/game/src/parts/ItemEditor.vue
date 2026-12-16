<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'

import type { Item } from '../game/engine'
import { FORMATS } from '../game/formats'
import { rank, total } from '../game/formats/feud'
import { MAX_ENTRIES } from '../game/formats/format'
import { readNumber, showNumber } from '../game/numbers'
import { pictureUrl } from '../room'
import PicturePicker from './PicturePicker.vue'
import { useDrag } from './drag'

/** Types in one round of any format. */
const props = defineProps<{ item: Item; code: string; hostKey: string }>()
const emit = defineEmits<{ save: [item: Item]; cancel: [] }>()

const label = props.item.format === 'final' ? 'The final' : FORMATS[props.item.format].label
const board = props.item.format === 'feud' || props.item.format === 'danger'
let lastLine = 0
const newLine = (text = '', number = '', picture = '') => ({ id: String(++lastLine), text, number, picture })
const draft = reactive({
  text: props.item.text,
  trap: props.item.format === 'danger' ? props.item.trap : true,
  shuffle: props.item.format === 'danger' ? props.item.shuffle !== false : true,
  answer: props.item.format === 'average' && props.item.text ? showNumber(props.item.answer) : '',
  picture: 'picture' in props.item ? (props.item.picture ?? '') : '',
  lines: 'entries' in props.item ? props.item.entries.map((entry) => newLine(entry.text, showNumber(entry), 'picture' in entry ? entry.picture : '')) : [],
})
while (board && draft.lines.length < 4) draft.lines.push(newLine())

/** A feud always goes by points, so only a danger board has an order to choose. */
const sortable = props.item.format === 'danger'
function place(id: string, before: string | null) {
  const from = draft.lines.findIndex((line) => line.id === id)
  const next = draft.lines[from + 1]?.id ?? null
  if (from < 0 || before === id || before === next) return
  const [line] = draft.lines.splice(from, 1)
  draft.lines.splice(before ? draft.lines.findIndex((each) => each.id === before) : draft.lines.length, 0, line!)
  draft.shuffle = false
}
const { held, drop, grab } = useDrag((_, id, { before }) => place(id, before))
/** The arrow keys do the same job as dragging. */
async function nudge(event: KeyboardEvent, index: number, by: -1 | 1) {
  const grip = event.currentTarget as HTMLElement
  if (by < 0 ? index === 0 : index === draft.lines.length - 1) return
  place(draft.lines[index]!.id, draft.lines[by < 0 ? index - 1 : index + 2]?.id ?? null)
  await nextTick()
  grip.focus()
}

const filled = computed(() => draft.lines.filter((line) => line.text.trim() || line.number.trim() || line.picture))
const entries = computed(() =>
  filled.value.flatMap((line) => {
    const amount = readNumber(line.number)
    return line.text.trim() && amount ? [{ text: line.text.trim(), ...amount, ...(line.picture && { picture: line.picture }) }] : []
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
/** One picture for the whole round. A feud has none, and a danger board has one for each answer instead. */
const illustrated = props.item.format === 'average' || props.item.format === 'freestyle'
/** What a picture is being chosen for: a line, or the round. */
const picturing = ref<string | null>(null)
const pictured = computed(() => picturing.value === 'round' ? draft : draft.lines.find((line) => line.id === picturing.value))
function setPicture(id: string) {
  if (pictured.value) pictured.value.picture = id
  picturing.value = null
}

const sum = computed(() => total(entries.value))

function save() {
  if (problem.value) return
  const base = { id: props.item.id, text: draft.text.trim() }
  const picture = draft.picture ? { picture: draft.picture } : {}
  if (props.item.format === 'feud') emit('save', { ...base, format: 'feud', entries: rank(entries.value) })
  else if (props.item.format === 'danger') emit('save', { ...base, format: 'danger', entries: entries.value, trap: draft.trap, shuffle: draft.shuffle })
  else if (props.item.format === 'average') emit('save', { ...base, format: 'average', answer: answer.value!, ...picture })
  else if (props.item.format === 'freestyle') emit('save', { ...base, format: 'freestyle', ...picture })
  else emit('save', { ...base, format: props.item.format })
}
</script>

<template>
  <form :class="['stack', { dragging: held }]" @submit.prevent="save">
    <h1>{{ label }}</h1>
    <label class="stack tight">{{ item.format === 'final' ? 'Title' : item.format === 'freestyle' ? 'What goes on the screen' : 'Question' }}<input v-model="draft.text" class="field" maxlength="200" :placeholder="item.format === 'final' ? 'The final' : ''" /></label>
    <template v-if="board">
      <p v-if="sortable" class="soft">Drag the dots to change the order. Tap a square to add a picture.</p>
      <div class="stack lines" data-list="answer" data-list-id="answers">
        <div v-for="(line, index) in draft.lines" :key="line.id" :data-drag-id="line.id" :class="['row', 'line', { held: held?.id === line.id, above: held && drop?.before === line.id, below: held && drop && !drop.before && index === draft.lines.length - 1 }]">
          <button v-if="sortable" type="button" class="grip" :aria-label="`Move ${line.text || `answer ${index + 1}`}. Drag, or use the up and down arrow keys.`" @pointerdown="grab($event, 'answer', line.id, line.text || `Answer ${index + 1}`)" @keydown.up.prevent="nudge($event, index, -1)" @keydown.down.prevent="nudge($event, index, 1)" />
          <button v-if="sortable" type="button" class="picture" :aria-label="`${line.picture ? 'Change' : 'Add'} the picture for ${line.text || `answer ${index + 1}`}`" @click="picturing = line.id">
            <img v-if="line.picture" :src="pictureUrl(code, line.picture)" alt="" />
            <svg v-else viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m4 18 5.5-5 3.5 3 3-2.5 4.5 4" /></svg>
          </button>
          <input v-model="line.text" class="field" maxlength="60" :aria-label="`Answer ${index + 1}`" :placeholder="`Answer ${index + 1}`" />
          <input v-model="line.number" class="field number" :aria-label="`${item.format === 'feud' ? 'Points' : 'Number'} for answer ${index + 1}`" :placeholder="item.format === 'feud' ? 'Points' : 'Number'" maxlength="20" />
        </div>
      </div>
      <button v-if="draft.lines.length < MAX_ENTRIES" type="button" class="btn quiet" @click="draft.lines.push(newLine())">Add an answer</button>
    </template>
    <label v-if="item.format === 'average'" class="stack tight">The real answer<input v-model="draft.answer" class="field" maxlength="20" inputmode="decimal" /></label>
    <div v-if="illustrated" class="row">
      <button type="button" class="picture large" :aria-label="`${draft.picture ? 'Change' : 'Add'} the picture for this round`" @click="picturing = 'round'">
        <img v-if="draft.picture" :src="pictureUrl(code, draft.picture)" alt="" />
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m4 18 5.5-5 3.5 3 3-2.5 4.5 4" /></svg>
      </button>
      <p class="soft">{{ draft.picture ? 'Tap the picture to change or remove it.' : 'Tap the box to add a picture, or leave it out.' }}</p>
    </div>
    <label v-if="sortable" class="check"><input v-model="draft.shuffle" type="checkbox" /> Mix up the order when the round starts. Untick it to keep yours.</label>
    <label v-if="item.format === 'danger'" class="check"><input v-model="draft.trap" type="checkbox" /> The lowest is the trap. Untick it for the climb.</label>
    <p v-if="item.format === 'feud'">Adds up to <strong>{{ sum }}</strong>. The board goes from most points to least, whatever order you type them in.</p>
    <p v-if="problem" class="soft">{{ problem }}</p>

    <div class="row">
      <button class="btn main" type="submit" :disabled="!!problem">Save</button>
      <button class="btn quiet" type="button" @click="emit('cancel')">Cancel</button>
    </div>
    <p v-if="held" class="ghost" aria-hidden="true" :style="{ transform: `translate(${held.x + 14}px, ${held.y - 22}px)` }">{{ held.label }}</p>
  </form>
  <PicturePicker v-if="pictured" :key="picturing!" :square="picturing !== 'round'" :code="code" :host-key="hostKey" :name="picturing === 'round' ? 'this round' : pictured.text || 'this answer'" :current="pictured.picture ? pictureUrl(code, pictured.picture) : null" @picked="setPicture" @remove="setPicture('')" @close="picturing = null" />
</template>

<style scoped>
h1 { font-size: 1.7rem; }
.dragging { user-select: none; -webkit-user-select: none; cursor: grabbing; }
.line { position: relative; }
.line.held { opacity: 0.35; }
.above::before, .below::after { content: ''; position: absolute; z-index: 1; left: 0; right: 0; height: 4px; border-radius: 2px; background: var(--action); }
.above::before { top: -8px; }
.below::after { bottom: -8px; }
.tight { gap: 4px; font-weight: 650; }
.number { width: 112px; flex: none; }
.picture { flex: none; width: 46px; height: 46px; padding: 0; border: 2px dashed var(--line); border-radius: 8px; background: none; overflow: hidden; cursor: pointer; }
.picture.large { width: 96px; height: 72px; }
.picture:has(img) { border-style: solid; }
.picture img { display: block; width: 100%; height: 100%; object-fit: cover; }
.picture.large img { object-fit: contain; }
.picture svg { display: block; width: 24px; margin: auto; fill: none; stroke: var(--soft); stroke-width: 1.8; stroke-linejoin: round; }
@media (max-width: 480px) { .picture ~ .number { width: 96px; padding-inline: 8px; } }
.check { display: flex; gap: 12px; align-items: center; min-height: 44px; }
.check input { width: 22px; height: 22px; accent-color: var(--ink); flex: none; }
</style>
