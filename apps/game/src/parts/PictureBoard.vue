<script setup lang="ts">
import { computed } from 'vue'

import { vFit } from './fit'

/** A grid of up to ten square pictures, each with its name and number underneath. */
const props = defineProps<{ cells: { text: string; picture: string | null; number: string | null; bad?: boolean }[] }>()
const columns = computed(() => {
  const count = props.cells.length
  return count <= 3 ? count : Math.ceil(count / 2)
})
</script>

<template>
  <ol class="pictures" :style="{ '--columns': columns, '--rows': Math.ceil(cells.length / columns) }">
    <li v-for="(cell, index) in cells" :key="index" :class="['card', { bad: cell.bad }]">
      <div class="window">
        <img v-if="cell.picture" :src="cell.picture" alt="" />
        <span v-else class="letter" aria-hidden="true">{{ cell.text[0] }}</span>
      </div>
      <p class="name"><span v-fit>{{ cell.text }}</span></p>
      <p :key="cell.number ?? '?'" :class="['number', { hidden: cell.number === null }]"><span v-fit>{{ cell.number ?? '?' }}</span></p>
    </li>
  </ol>
</template>

<style scoped>
.pictures { height: 100%; min-height: 0; display: grid; grid-template: repeat(var(--rows), minmax(0, 1fr)) / repeat(var(--columns), minmax(0, 1fr)); gap: calc(0.8 * var(--u)); }
.card { min-width: 0; min-height: 0; display: grid; grid-template: minmax(0, 1fr) calc(3.5 * var(--u)) calc(3.6 * var(--u)) / minmax(0, 1fr); border: calc(0.22 * var(--u)) solid var(--edge); border-radius: calc(0.6 * var(--u)); background: linear-gradient(var(--panel), var(--panel-low)); color: #fff; text-align: center; overflow: hidden; }
.window { min-height: 0; container-type: size; display: grid; place-items: center; }
.window > * { width: min(100cqw, 100cqh); aspect-ratio: 1; }
.window img { display: block; object-fit: cover; }
.letter { display: grid; place-items: center; background: var(--glass); color: #b9c4ff; font: 800 calc(7 * var(--u)) / 1 var(--body); text-transform: uppercase; }
.name { min-height: 0; display: grid; place-items: center; padding: calc(0.2 * var(--u)) calc(0.5 * var(--u)); font-weight: 750; line-height: 1.02; }
.name span { font-size: calc(var(--fit, 1) * 2.1 * var(--u)); }
.number { display: grid; place-items: center; background: var(--glass); color: var(--bulb); padding: 0 calc(0.4 * var(--u)); font: 800 calc(2.9 * var(--u)) / 1 var(--body); white-space: nowrap; animation: pop 0.4s cubic-bezier(0.2, 1.8, 0.4, 1); }
.number span { font-size: calc(var(--fit, 1) * 1em); }
.number.hidden { color: #b9c4ff; animation: none; }
.bad { background: var(--wrong); border-color: #ff9aa5; }
.bad .window { position: relative; }
.bad .window::after { content: ''; position: absolute; inset: 0; width: 100%; aspect-ratio: auto; background: var(--wrong); opacity: 0.45; }
.bad .number { background: #fff; color: var(--wrong); }
@keyframes pop { from { transform: scale(0.4); } }
</style>
