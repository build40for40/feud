<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'

import { MAX_PICTURE_BYTES, PICTURE_SIZE, ROUND_PICTURE_SIZE } from '../game/pictures'
import { addPicture } from '../room'

/** Chooses a picture and crops it: square for an answer, or in its own shape for a whole round. */
const props = defineProps<{ code: string; hostKey: string; name: string; current: string | null; square?: boolean }>()
const emit = defineEmits<{ picked: [id: string]; remove: []; close: [] }>()

const dialog = ref<HTMLDialogElement>()
const frame = ref<HTMLElement>()
const chooser = ref<HTMLInputElement>()
const image = shallowRef<HTMLImageElement | null>(null)
const error = ref('')
const busy = ref(false)
/** Where the middle of the frame sits on the picture, from 0 to 1 each way, and how far in it is. */
const crop = reactive({ x: 0.5, y: 0.5, zoom: 1 })

/** How wide the frame is for its height. */
const ratio = computed(() => (props.square || !image.value ? 1 : image.value.naturalWidth / image.value.naturalHeight))
/** The picture's size in frames, at zoom 1, when it just fills the frame. */
const shape = computed(() => {
  const { naturalWidth: width = 1, naturalHeight: height = 1 } = image.value ?? {}
  if (!props.square) return { width: 1, height: 1 }
  const short = Math.min(width, height)
  return { width: width / short, height: height / short }
})
/** Far enough out to see all of it. */
const furthest = computed(() => 1 / Math.max(shape.value.width, shape.value.height))
const size = computed(() => ({ width: shape.value.width * crop.zoom, height: shape.value.height * crop.zoom }))
const corner = computed(() => ({ x: 0.5 - crop.x * size.value.width, y: 0.5 - crop.y * size.value.height }))

/** Never lets an edge into the frame unless the whole side fits inside it. */
function settle() {
  crop.zoom = Math.min(5, Math.max(furthest.value, crop.zoom))
  const keep = (at: number, length: number) => (length <= 1 ? 0.5 : Math.min(1 - 0.5 / length, Math.max(0.5 / length, at)))
  crop.x = keep(crop.x, size.value.width)
  crop.y = keep(crop.y, size.value.height)
}
function zoomTo(zoom: number) {
  crop.zoom = zoom
  settle()
}

let url = ''
function forget() {
  if (url) URL.revokeObjectURL(url)
  url = ''
}
async function open(file: File | null | undefined) {
  if (!file) return
  error.value = ''
  const next = new Image()
  const nextUrl = URL.createObjectURL(file)
  next.src = nextUrl
  try {
    await next.decode()
    if (!next.naturalWidth) throw new Error('No size')
  } catch {
    URL.revokeObjectURL(nextUrl)
    error.value = "That picture didn't open. Try a JPG or PNG."
    return
  }
  forget()
  url = nextUrl
  image.value = next
  Object.assign(crop, { x: 0.5, y: 0.5, zoom: 1 })
}
const firstPicture = (files: FileList | undefined) => [...(files ?? [])].find((file) => file.type.startsWith('image/'))
function chosen() {
  void open(chooser.value?.files?.[0])
  chooser.value!.value = ''
}
function paste(event: ClipboardEvent) {
  const file = firstPicture(event.clipboardData?.files)
  if (!file) {
    error.value = "There's no picture on the clipboard. Copy the picture itself, not its link."
    return
  }
  event.preventDefault()
  void open(file)
}
function dropped(event: DragEvent) {
  const file = firstPicture(event.dataTransfer?.files)
  if (file) void open(file)
  else error.value = "That one can't be dragged in. Copy it and paste it here instead."
}

/** One finger moves it, two zoom it. */
const fingers = new Map<number, { x: number; y: number }>()
const gap = () => {
  const [a, b] = [...fingers.values()]
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
}
function down(event: PointerEvent) {
  if (!image.value) return
  frame.value!.setPointerCapture(event.pointerId)
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
}
function move(event: PointerEvent) {
  const last = fingers.get(event.pointerId)
  if (!last) return
  const before = gap()
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (before) crop.zoom *= gap() / before
  const { clientWidth, clientHeight } = frame.value!
  crop.x -= (event.clientX - last.x) / clientWidth / fingers.size / size.value.width
  crop.y -= (event.clientY - last.y) / clientHeight / fingers.size / size.value.height
  settle()
}
const up = (event: PointerEvent) => fingers.delete(event.pointerId)
function nudge(event: KeyboardEvent) {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
  if (!by || !image.value) return
  event.preventDefault()
  crop.x -= (by[0]! * 0.02) / size.value.width
  crop.y -= (by[1]! * 0.02) / size.value.height
  settle()
}

async function use() {
  if (!image.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const canvas = document.createElement('canvas')
    const longest = props.square ? PICTURE_SIZE : ROUND_PICTURE_SIZE
    const width = (canvas.width = Math.max(1, Math.round(longest * Math.min(1, ratio.value))))
    const height = (canvas.height = Math.max(1, Math.round(longest / Math.max(1, ratio.value))))
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, width, height)
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(image.value, corner.value.x * width, corner.value.y * height, size.value.width * width, size.value.height * height)
    const squash = (quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
    let blob = await squash(0.86)
    // A busy photo can come out too big for the room to take.
    for (const quality of [0.7, 0.5, 0.3]) if (blob && blob.size > MAX_PICTURE_BYTES) blob = await squash(quality)
    if (!blob) throw new Error("That picture didn't work. Try another one.")
    emit('picked', await addPicture(props.code, props.hostKey, blob))
  } catch (problem) {
    error.value = problem instanceof Error ? problem.message : "The picture didn't upload. Try again."
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  dialog.value!.showModal()
  document.addEventListener('paste', paste)
})
onBeforeUnmount(() => {
  document.removeEventListener('paste', paste)
  forget()
})
</script>

<template>
  <dialog ref="dialog" class="picker" aria-labelledby="picker-title" @close="emit('close')" @dragover.prevent @drop.prevent="dropped">
    <div class="stack">
      <h2 id="picker-title">Picture for {{ name }}</h2>
      <div
        ref="frame"
        :class="['frame', { ready: image }]"
        :style="{ '--ratio': ratio }"
        :tabindex="image ? 0 : undefined"
        :role="image ? 'group' : undefined"
        :aria-label="image ? 'Crop. Drag, or use the arrow keys, to move the picture.' : undefined"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @wheel.prevent="image && zoomTo(crop.zoom * Math.exp(-$event.deltaY / 400))"
        @keydown="nudge"
      >
        <img v-if="image" :src="image.src" alt="" draggable="false" :style="{ left: `${corner.x * 100}%`, top: `${corner.y * 100}%`, width: `${size.width * 100}%`, height: `${size.height * 100}%` }" />
        <img v-else-if="current" :src="current" alt="" class="whole" />
        <p v-else class="soft">Choose a picture, or copy one and paste it here.</p>
      </div>
      <template v-if="image">
        <label class="zoom">Zoom<input type="range" :min="Math.log(furthest)" :max="Math.log(5)" step="0.01" :value="Math.log(crop.zoom)" @input="zoomTo(Math.exp(Number(($event.target as HTMLInputElement).value)))" /></label>
        <p class="soft">{{ square ? 'Drag the picture to center it.' : 'Zoom in to crop it, then drag to choose the part you want.' }}</p>
      </template>
      <p v-else-if="current" class="soft">To change it, choose another or paste one.</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <input ref="chooser" type="file" accept="image/*" hidden @change="chosen" />
      <div class="chips">
        <button v-if="image" type="button" class="btn main" :disabled="busy" @click="use">{{ busy ? 'Saving' : 'Use this picture' }}</button>
        <button type="button" :class="['btn', image ? 'quiet' : 'main']" @click="chooser!.click()">{{ image || current ? 'Choose another' : 'Choose a picture' }}</button>
        <button v-if="current && !image" type="button" class="btn quiet" @click="emit('remove')">Remove it</button>
        <button type="button" class="btn quiet" @click="emit('close')">Cancel</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.picker { width: min(26rem, calc(100vw - 24px)); max-height: calc(100dvh - 24px); margin: auto; padding: 18px; border: 0; border-radius: 12px; background: var(--paper); color: var(--ink); }
.picker::backdrop { background: rgb(0 0 0 / 0.55); }
h2 { font-size: 1.3rem; overflow-wrap: anywhere; }
.frame { position: relative; width: min(100%, 50dvh * var(--ratio)); margin: 0 auto; aspect-ratio: var(--ratio); display: grid; place-items: center; overflow: hidden; border: 2px dashed var(--line); border-radius: 8px; padding: 0; text-align: center; }
.frame p { padding: 24px; }
.frame.ready { border-style: solid; background: #fff; cursor: grab; touch-action: none; }
.frame.ready:active { cursor: grabbing; }
.frame img { position: absolute; max-width: none; user-select: none; -webkit-user-select: none; pointer-events: none; }
.frame .whole { inset: 0; width: 100%; height: 100%; object-fit: contain; }
.zoom { display: flex; align-items: center; gap: 12px; font-weight: 650; }
.zoom input { flex: 1; min-width: 0; height: 44px; accent-color: var(--ink); }
</style>
