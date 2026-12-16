<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Item, Played } from '../game/engine'
import { FORMATS, FORMAT_IDS, nameOf } from '../game/formats'
import type { FormatId } from '../game/formats'
import { total } from '../game/formats/feud'
import { showNumber } from '../game/numbers'
import { parsePaste } from '../game/paste'
import type { Draft } from '../game/paste'
import { pictureUrl } from '../room'
import ItemEditor from './ItemEditor.vue'

const props = defineProps<{ items: Item[]; history: Played[]; code: string; hostKey: string }>()
const emit = defineEmits<{ save: [items: Item[]] }>()

const newId = () => crypto.randomUUID().slice(0, 8)
const pasted = ref('')
const parsed = computed(() => (pasted.value.trim() ? parsePaste(pasted.value) : null))
const editing = ref<Item | null>(null)
const played = (item: Item) => props.history.some((past) => past.itemId === item.id)
const label = (item: Item | Draft) => (item.format === 'final' ? 'Final starts here' : nameOf({ ...item, id: '' }) + (item.format === 'feud' ? `, ${total(item.entries)} points` : ''))

function add() {
  if (!parsed.value) return
  emit('save', [...props.items, ...parsed.value.drafts.map((draft) => ({ ...draft, id: newId() }) as Item)])
  pasted.value = ''
}
const write = (format: FormatId) => (editing.value = { ...FORMATS[format].blank(), id: newId() } as Item)
const addFinal = () => emit('save', [...props.items, { id: newId(), format: 'final', text: 'The final' }])

function save(item: Item) {
  emit('save', props.items.some((each) => each.id === item.id) ? props.items.map((each) => (each.id === item.id ? item : each)) : [...props.items, item])
  editing.value = null
}
function shift(index: number, by: number) {
  const items = [...props.items]
  const [item] = items.splice(index, 1)
  items.splice(index + by, 0, item!)
  emit('save', items)
}
function remove(item: Item) {
  if (confirm(`Delete "${item.text}"?`)) emit('save', props.items.filter((each) => each.id !== item.id))
}
function clear() {
  if (confirm('Delete every round in the running order? This can\'t be undone.')) emit('save', [])
}
</script>

<template>
  <ItemEditor v-if="editing" :key="editing.id" :item="editing" :code="code" :host-key="hostKey" @save="save" @cancel="editing = null" />

  <div v-else class="stack">
    <div class="row between"><h1>Running order</h1><button v-if="items.length" class="btn quiet" @click="clear">Clear it</button></div>
    <p v-if="!items.length" class="soft">Nothing yet. Paste your rounds or write one below.</p>
    <ol class="list">
      <li v-for="(item, index) in items" :key="item.id" :class="{ final: item.format === 'final', done: played(item) }">
        <div class="row top">
          <div class="what"><strong>{{ item.text }}</strong><span>{{ label(item) }}{{ played(item) ? ', played' : '' }}</span></div>
          <button class="btn quiet square" :disabled="index === 0" :aria-label="`Move ${item.text} up`" @click="shift(index, -1)">↑</button>
          <button class="btn quiet square" :disabled="index === items.length - 1" :aria-label="`Move ${item.text} down`" @click="shift(index, 1)">↓</button>
        </div>
        <details>
          <summary>{{ item.format === 'final' || item.format === 'freestyle' ? 'Change' : 'Answers' }}</summary>
          <ol v-if="'entries' in item" class="entries"><li v-for="(entry, place) in item.entries" :key="place"><img v-if="'picture' in entry && entry.picture" class="thumb" :src="pictureUrl(code, entry.picture)" alt="" loading="lazy" /><span>{{ entry.text }}</span><b>{{ showNumber(entry) }}</b></li></ol>
          <p v-if="item.format === 'average'"><b>{{ showNumber(item.answer) }}</b></p>
          <img v-if="'picture' in item && item.picture" class="round-picture" :src="pictureUrl(code, item.picture)" alt="" loading="lazy" />
          <div class="row"><button class="btn quiet" @click="editing = item">Edit</button><button class="btn quiet" @click="remove(item)">Delete</button></div>
        </details>
      </li>
    </ol>

    <h2>Write a round</h2>
    <div class="chips">
      <button v-for="id in FORMAT_IDS" :key="id" class="btn" @click="write(id)">{{ FORMATS[id].label }}</button>
      <button class="btn quiet" @click="addFinal">Final starts here</button>
    </div>

    <h2><label for="paste">Paste from your sheet</label></h2>
    <p class="soft">Four columns: format, question, answer, number. Formats are Feud, Danger, Climb, Average, Freestyle and Final.</p>
    <textarea id="paste" v-model="pasted" class="field" rows="4" spellcheck="false" />
    <template v-if="parsed">
      <p v-for="problem in parsed.problems" :key="problem" class="error">{{ problem }}</p>
      <div v-for="(draft, index) in parsed.drafts" :key="index" class="preview">
        <strong>{{ draft.text }}</strong> <span class="soft">{{ label(draft) }}</span>
        <ol v-if="'entries' in draft" class="entries"><li v-for="(entry, place) in draft.entries" :key="place"><span>{{ entry.text }}</span><b>{{ showNumber(entry) }}</b></li></ol>
        <p v-if="draft.format === 'average'"><b>{{ showNumber(draft.answer) }}</b></p>
      </div>
      <button class="btn main" :disabled="!parsed.drafts.length || !!parsed.problems.length" @click="add">Add {{ parsed.drafts.length }} to the running order</button>
    </template>
  </div>
</template>

<style scoped>
h1 { font-size: 1.8rem; }
h2 { margin-top: 18px; font-size: 1.4rem; }
.between { justify-content: space-between; }
textarea { font-size: 0.9rem; }
.list > li { padding: 10px 0; border-top: 2px solid var(--shade); }
.list > .final { margin: 6px 0; padding: 12px; border: 0; border-radius: 8px; background: var(--ink); color: var(--paper); }
.final summary { color: var(--paper); }
.done .what { opacity: 0.55; }
.what { flex: 1; min-width: 0; display: grid; overflow-wrap: anywhere; }
.what span { font-size: 0.95rem; }
.square { min-width: 44px; padding: 6px; }
summary { min-height: 32px; display: inline-flex; align-items: center; cursor: pointer; color: var(--soft); text-decoration: underline; text-underline-offset: 3px; }
details .row { margin-top: 8px; }
.entries li { display: flex; align-items: center; gap: 12px; padding: 3px 0; }
.entries b { margin-left: auto; }
.round-picture { display: block; max-width: 160px; max-height: 110px; margin-top: 8px; border-radius: 8px; }
.preview { padding: 10px 0; border-top: 2px solid var(--shade); }
</style>
