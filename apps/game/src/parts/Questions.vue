<script setup lang="ts">
import { computed, ref } from 'vue'

import { MAX_ANSWERS, ROUND_POINTS, parsePaste, scale, total } from '../game/questions'
import type { Question } from '../game/questions'

const props = defineProps<{ questions: Question[]; played: string[] }>()
const emit = defineEmits<{ save: [questions: Question[]] }>()

const pasted = ref('')
const parsed = computed(() => (pasted.value.trim() ? parsePaste(pasted.value) : null))
const ready = computed(() => !!parsed.value?.questions.length && !parsed.value.problems.length)
const draft = ref<Question | null>(null)

const newId = () => crypto.randomUUID().slice(0, 8)
/** Counts and half points become whole points that add up to 100. */
const fit = (question: Omit<Question, 'id'>) => {
  const exact = total(question.answers) === ROUND_POINTS && question.answers.every((answer) => Number.isInteger(answer.points))
  return exact ? question.answers : scale(question.answers)
}

function add() {
  if (!parsed.value) return
  emit('save', [...props.questions, ...parsed.value.questions.map((question) => ({ id: newId(), text: question.text, answers: fit(question) }))])
  pasted.value = ''
}

const edit = (question?: Question) =>
  (draft.value = question ? structuredClone(JSON.parse(JSON.stringify(question)) as Question) : { id: newId(), text: '', answers: Array.from({ length: 5 }, () => ({ text: '', points: 0 })) })
const filled = computed(() => draft.value?.answers.filter((answer) => answer.text.trim()) ?? [])
const sum = computed(() => total(filled.value.map((answer) => ({ ...answer, points: Number(answer.points) || 0 }))))

function saveDraft() {
  if (!draft.value) return
  const done = { id: draft.value.id, text: draft.value.text, answers: filled.value.map((answer) => ({ text: answer.text, points: Number(answer.points) || 0 })) }
  done.answers = fit(done)
  const known = props.questions.some((question) => question.id === done.id)
  emit('save', known ? props.questions.map((question) => (question.id === done.id ? done : question)) : [...props.questions, done])
  draft.value = null
}

function remove(question: Question) {
  if (confirm(`Delete "${question.text}"?`)) emit('save', props.questions.filter((each) => each.id !== question.id))
}
</script>

<template>
  <div class="questions">
    <form v-if="draft" class="editor" @submit.prevent="saveDraft">
      <label>Question <input v-model="draft.text" class="field" maxlength="200" /></label>
      <div v-for="(answer, index) in draft.answers" :key="index" class="line">
        <input v-model="answer.text" class="field" maxlength="60" :aria-label="`Answer ${index + 1}`" :placeholder="`Answer ${index + 1}`" />
        <input v-model.number="answer.points" class="field number" type="number" min="0" inputmode="numeric" :aria-label="`Points for answer ${index + 1}`" />
      </div>
      <button v-if="draft.answers.length < MAX_ANSWERS" type="button" class="btn quiet" @click="draft.answers.push({ text: '', points: 0 })">Add an answer</button>
      <p>{{ sum === ROUND_POINTS ? 'Adds up to 100.' : `Adds up to ${sum}. Saving scales it to 100.` }}</p>
      <div class="line">
        <button class="btn main" type="submit" :disabled="!draft.text.trim() || !filled.length || !sum">Save question</button>
        <button class="btn quiet" type="button" @click="draft = null">Cancel</button>
      </div>
    </form>

    <template v-else>
      <label for="paste"><strong>Paste from your sheet</strong></label>
      <p class="soft">Three columns: question, answer, points. Points can be raw counts, they get scaled to 100.</p>
      <textarea id="paste" v-model="pasted" class="field" rows="4" spellcheck="false" />
      <template v-if="parsed">
        <p v-for="problem in parsed.problems" :key="problem" class="error">{{ problem }}</p>
        <div v-for="question in parsed.questions" :key="question.text" class="preview">
          <strong>{{ question.text }}</strong>
          <span class="soft">{{ total(question.answers) === ROUND_POINTS ? 'Adds up to 100' : `Adds up to ${total(question.answers)}, scaled to 100` }}</span>
          <ol><li v-for="(answer, index) in fit(question)" :key="index"><span>{{ answer.text }}</span><b>{{ answer.points }}</b></li></ol>
        </div>
        <button class="btn main" :disabled="!ready" @click="add">Add {{ parsed.questions.length }} {{ parsed.questions.length === 1 ? 'question' : 'questions' }}</button>
      </template>
      <button class="btn" @click="edit()">Write one by hand</button>

      <h2>{{ questions.length ? `${questions.length} in this game` : 'No questions yet' }}</h2>
      <details v-for="question in questions" :key="question.id" class="preview">
        <summary>{{ question.text }} <span class="soft">{{ question.answers.length }} {{ question.answers.length === 1 ? 'answer' : 'answers' }}{{ played.includes(question.id) ? ', played' : '' }}</span></summary>
        <ol><li v-for="(answer, index) in question.answers" :key="index"><span>{{ answer.text }}</span><b>{{ answer.points }}</b></li></ol>
        <div class="line"><button class="btn quiet" @click="edit(question)">Edit</button><button class="btn quiet" @click="remove(question)">Delete</button></div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.questions, .editor { display: grid; gap: 12px; }
label { display: grid; gap: 4px; font-weight: 650; }
textarea { font-size: 0.9rem; }
h2 { margin-top: 20px; font-size: 1.5rem; }
.line { display: flex; gap: 8px; }
.number { width: 84px; flex: none; }
.preview { padding: 12px 0; border-top: 2px solid var(--shade); display: grid; gap: 6px; }
.preview li { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; }
.preview .line { margin-top: 8px; }
summary { cursor: pointer; font-weight: 650; min-height: 32px; }
summary .soft { font-weight: 400; }
</style>
