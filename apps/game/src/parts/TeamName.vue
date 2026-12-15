<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import { STYLES } from '../game/styles'
import type { StyleId } from '../game/styles'

/** A team's name in its own lettering, as big as the box it's in allows. */
const props = defineProps<{ name: string; look: StyleId; /** Put each word on its own line. */ stack?: boolean; align?: 'left' | 'center' }>()

const box = ref<HTMLElement>()
const words = ref<HTMLElement>()
const size = ref(20)
const style = computed(() => STYLES[props.look])
const lines = computed(() => (props.stack ? props.name.split(' ') : [props.name]))

function fit() {
  if (!box.value || !words.value) return
  const { clientWidth: width, clientHeight: height } = box.value
  if (!width || !height) return
  const perPixel = { x: words.value.offsetWidth / size.value, y: (words.value.offsetHeight * style.value.stretch) / size.value }
  const next = Math.max(8, Math.min((width * 0.94) / perPixel.x, height / perPixel.y))
  if (Math.abs(next - size.value) > 0.5) size.value = next
}

const watcher = new ResizeObserver(fit)
onMounted(() => {
  watcher.observe(box.value!)
  void document.fonts.load(`${style.value.weight} 40px "${style.value.font}"`).then(fit)
  void document.fonts.ready.then(fit)
})
onUnmounted(() => watcher.disconnect())
watch(props, async () => {
  await nextTick()
  await document.fonts.load(`${style.value.weight} 40px "${style.value.font}"`)
  fit()
})
</script>

<template>
  <div ref="box" :class="['box', align ?? 'center']">
    <span
      ref="words"
      :class="['name', look]"
      :style="{
        fontFamily: `'${style.font}'`,
        fontWeight: style.weight,
        fontSize: `${size}px`,
        color: style.ink,
        textTransform: style.upper ? 'uppercase' : 'none',
        transform: `skewX(${style.slant}deg) scaleY(${style.stretch})`,
        textShadow: `0 0 ${style.glowSize * 0.5}em ${style.glow}, 0 0.03em ${style.glowSize}em ${style.glow}`,
      }"
    >
      <span class="sr">{{ name }}</span>
      <span v-for="(line, row) in lines" :key="row" class="line" aria-hidden="true">
        <template v-if="look === 'telepathy'"><span v-for="(letter, i) in line" :key="i" class="letter" :style="{ animationDelay: `${i * -0.22}s` }">{{ letter === ' ' ? ' ' : letter }}</span></template>
        <template v-else>{{ line }}</template>
      </span>
    </span>
  </div>
</template>

<style scoped>
.box { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; min-width: 0; }
.box.left { justify-content: flex-start; }
.name { position: relative; display: block; flex: none; white-space: nowrap; line-height: 1.12; text-align: center; padding: 0 0.12em; }
.left .name { text-align: left; }
.line { display: block; }
.letter { display: inline-block; animation: ripple 2.4s ease-in-out infinite; }
@keyframes ripple {
  0%, 100% { transform: translateY(0.05em); }
  50% { transform: translateY(-0.07em); }
}
</style>
