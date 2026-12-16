import type { Directive } from 'vue'

const watchers = new WeakMap<HTMLElement, ResizeObserver>()

/** Shrinks until the words fit inside the box around them. The font size has to be multiplied by `--fit`. */
function fit(words: HTMLElement) {
  const box = words.parentElement
  if (!box?.clientWidth) return
  const { paddingTop, paddingBottom, paddingLeft, paddingRight } = getComputedStyle(box)
  const width = box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) + 1
  const height = box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom) + 1
  for (let size = 1; size >= 0.25; size -= 0.04) {
    words.style.setProperty('--fit', size.toFixed(2))
    if (words.offsetHeight <= height && Math.max(words.scrollWidth, words.offsetWidth) <= width) return
  }
}

/** Goes on the words, which need a box of their own to fit in. */
export const vFit: Directive<HTMLElement> = {
  mounted(words) {
    fit(words)
    // The box changes with the window, and when a long number turns up beside it.
    const watcher = new ResizeObserver(() => fit(words))
    watcher.observe(words.parentElement!)
    watchers.set(words, watcher)
    void document.fonts.ready.then(() => fit(words))
  },
  updated: fit,
  unmounted(words) {
    watchers.get(words)?.disconnect()
  },
}
