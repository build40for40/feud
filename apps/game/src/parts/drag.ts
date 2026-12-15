import { nextTick, onBeforeUnmount, ref } from 'vue'

export interface Drop {
  /** The list it would land in. */
  list: string
  /** What it would land in front of, or null for the end. */
  before: string | null
}

/**
 * Dragging by a handle, with a finger or a mouse, between lists and within them.
 * Lists carry `data-list="<kind>"` and `data-list-id`, and the things in them `data-drag-id`.
 */
export function useDrag(onDrop: (kind: string, id: string, drop: Drop) => void) {
  const held = ref<{ kind: string; id: string; label: string; x: number; y: number } | null>(null)
  const drop = ref<Drop | null>(null)
  let frame = 0

  function aim() {
    const now = held.value
    if (!now) return
    let best: HTMLElement | null = null
    let nearest = Infinity
    for (const list of document.querySelectorAll<HTMLElement>(`[data-list="${now.kind}"]`)) {
      const { top, bottom } = list.getBoundingClientRect()
      const away = Math.max(top - now.y, now.y - bottom, 0)
      if (away < nearest) {
        nearest = away
        best = list
      }
    }
    if (!best) return
    const before = [...best.querySelectorAll<HTMLElement>(':scope > [data-drag-id]')].find((each) => {
      const { top, height } = each.getBoundingClientRect()
      return each.dataset.dragId !== now.id && now.y < top + height / 2
    })
    drop.value = { list: best.dataset.listId ?? '', before: before?.dataset.dragId ?? null }
  }

  /** Scrolls when the pointer is near the top or bottom, so far away teams can be reached. */
  function tick() {
    if (!held.value) return
    const { y } = held.value
    const push = y < 110 ? y - 110 : y > innerHeight - 130 ? y - (innerHeight - 130) : 0
    if (push) scrollBy(0, Math.max(-14, Math.min(14, push / 5)))
    aim()
    frame = requestAnimationFrame(tick)
  }

  function move(event: PointerEvent) {
    if (held.value) held.value = { ...held.value, x: event.clientX, y: event.clientY }
  }
  function stop() {
    cancelAnimationFrame(frame)
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', finish)
    removeEventListener('pointercancel', stop)
    removeEventListener('keydown', escape)
    held.value = null
    drop.value = null
  }
  function finish() {
    aim()
    const [now, target] = [held.value, drop.value]
    stop()
    if (now && target) onDrop(now.kind, now.id, target)
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape') stop()
  }

  async function grab(event: PointerEvent, kind: string, id: string, label: string) {
    if (event.button !== 0 || held.value) return
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    const top = handle.getBoundingClientRect().top
    held.value = { kind, id, label, x: event.clientX, y: event.clientY }
    addEventListener('pointermove', move)
    addEventListener('pointerup', finish)
    addEventListener('pointercancel', stop)
    addEventListener('keydown', escape)
    // The page may fold things away for the drag, so keep the handle where the finger is.
    await nextTick()
    scrollBy(0, handle.getBoundingClientRect().top - top)
    frame = requestAnimationFrame(tick)
  }

  onBeforeUnmount(stop)
  return { held, drop, grab }
}
