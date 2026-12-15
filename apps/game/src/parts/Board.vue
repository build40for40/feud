<script setup lang="ts">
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
            <span class="words" :style="{ '--long': cell.text.length / (cells.length > 8 ? 15 : cells.length > 4 ? 20 : 34) }">{{ cell.text }}</span>
            <span :key="cell.number ?? '?'" :class="['number', { hidden: cell.number === null }]" :style="{ '--long': (cell.number ?? '').length / 5 }">{{ cell.number ?? '?' }}</span>
          </template>
        </div>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.board { height: 100%; min-height: 0; display: grid; grid-template: repeat(var(--rows), minmax(0, calc(9 * var(--u)))) / repeat(var(--columns), minmax(0, 1fr)); grid-auto-flow: column; align-content: center; gap: calc(0.9 * var(--u)); }
.tile { perspective: calc(90 * var(--u)); min-height: 0; }
.flip { position: relative; height: 100%; transform-style: preserve-3d; transition: transform 0.6s cubic-bezier(0.5, 0, 0.2, 1.25); }
.tile.up .flip { transform: rotateX(180deg); }
.face { position: absolute; inset: 0; display: flex; align-items: center; border-radius: calc(0.7 * var(--u)); backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; }
.front { justify-content: center; background: var(--ink); color: var(--paper); font: 800 calc(4 * var(--u)) / 1 var(--body); }
.back { transform: rotateX(180deg); background: var(--paper); color: var(--ink); }
.words { flex: 1; min-width: 0; padding: 0 calc(1.4 * var(--u)); font-weight: 750; font-size: calc(2.9 * var(--u) / clamp(1, var(--long), 1.6)); line-height: 1.05; }
.number { flex: none; align-self: stretch; display: grid; place-items: center; min-width: calc(6.4 * var(--u)); max-width: 52%; padding: 0 calc(1 * var(--u)); background: var(--ink); color: var(--paper); font: 800 calc(3.5 * var(--u) / clamp(1, var(--long), 2.2)) / 1 var(--body); white-space: nowrap; animation: pop 0.4s cubic-bezier(0.2, 1.8, 0.4, 1); }
.number.hidden { background: var(--shade); color: var(--soft); animation: none; }
.bad .back { background: var(--wrong); color: #fff; }
.bad .number { background: #fff; color: var(--wrong); }
@keyframes pop { from { transform: scale(0.4); } }
</style>
