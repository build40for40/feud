<script setup lang="ts">
import { vFit } from './fit'

/** A grid of up to ten tiles. One with no words yet shows its place number and flips over when it gets them. */
export interface Cell {
  text: string | null
  /** Null shows a question mark. */
  number: string | null
  bad?: boolean
}

defineProps<{ cells: Cell[] }>()
</script>

<template>
  <ol class="board" :style="{ '--rows': cells.length <= 4 ? cells.length : Math.ceil(cells.length / 2), '--columns': cells.length > 4 ? 2 : 1 }">
    <li v-for="(cell, index) in cells" :key="index" :class="['tile', { up: cell.text !== null, bad: cell.bad }]">
      <div class="flip">
        <div class="face front" :aria-hidden="cell.text !== null"><span>{{ index + 1 }}</span></div>
        <div class="face back">
          <template v-if="cell.text !== null">
            <span class="words"><span v-fit>{{ cell.text }}</span></span>
            <span :key="cell.number ?? '?'" :class="['number', { hidden: cell.number === null }]" :style="{ '--long': (cell.number ?? '').length / 5 }"><span v-fit>{{ cell.number ?? '?' }}</span></span>
          </template>
        </div>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.board { height: 100%; min-height: 0; display: grid; grid-template: repeat(var(--rows), minmax(0, calc(9 * var(--u)))) / repeat(var(--columns), minmax(0, 1fr)); grid-auto-flow: column; align-content: center; gap: calc(0.8 * var(--u)); }
.tile { perspective: calc(90 * var(--u)); min-height: 0; container-type: size; }
.flip { position: relative; height: 100%; transform-style: preserve-3d; transition: transform 0.6s cubic-bezier(0.5, 0, 0.2, 1.25); }
.tile.up .flip { transform: rotateX(180deg); }
.face { position: absolute; inset: 0; display: flex; align-items: center; border-radius: calc(0.6 * var(--u)); border: calc(0.22 * var(--u)) solid var(--edge); background: linear-gradient(var(--panel), var(--panel-low)); color: #fff; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; }
.front { justify-content: center; }
.front span { display: grid; place-items: center; height: 76%; aspect-ratio: 1.7; border-radius: 50%; background: var(--glass); color: #fff; font: 800 min(calc(3.8 * var(--u)), 52cqh) / 1 var(--body); }
.back { transform: rotateX(180deg); }
.words { flex: 1; align-self: stretch; min-width: 0; display: flex; align-items: center; padding: calc(0.5 * var(--u)) calc(1.3 * var(--u)); font-weight: 750; line-height: 1.05; }
.words span { width: 100%; font-size: calc(var(--fit, 1) * min(calc(3 * var(--u)), 38cqh)); }
.number { flex: none; align-self: stretch; display: grid; place-items: center; min-width: calc(6.4 * var(--u)); max-width: 52%; padding: 0 calc(1 * var(--u)); background: var(--glass); color: var(--bulb); font: 800 min(calc(3.7 * var(--u) / clamp(1, var(--long), 2.2)), 66cqh) / 1 var(--body); white-space: nowrap; animation: pop 0.4s cubic-bezier(0.2, 1.8, 0.4, 1); }
.number span { font-size: calc(var(--fit, 1) * 1em); }
.number.hidden { color: #b9c4ff; animation: none; }
.bad .back { background: var(--wrong); border-color: #ff9aa5; }
.bad .number { background: #fff; color: var(--wrong); }
@keyframes pop { from { transform: scale(0.4); } }
</style>
