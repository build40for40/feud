import { onUnmounted, ref, shallowRef } from 'vue'

import type { Action, Effect } from './game/engine'
import { PROTOCOL } from './game/protocol'
import type { FromRoom, Role, ToRoom, View } from './game/protocol'

const API = `${import.meta.env.BASE_URL}api/rooms`

export async function createRoom() {
  const response = await fetch(API, { method: 'POST' })
  const data = (await response.json().catch(() => null)) as { code: string; hostKey: string; error?: string } | null
  if (!response.ok || !data) throw new Error(data?.error ?? "The game didn't answer. Check your connection.")
  return data
}

/** Keeps a picture with the room, and gives back the id to put on an answer. */
export async function addPicture(code: string, hostKey: string, picture: Blob) {
  const response = await fetch(`${API}/${code}/pictures`, { method: 'POST', headers: { authorization: `Bearer ${hostKey}`, 'content-type': 'image/jpeg' }, body: picture }).catch(() => null)
  const data = (await response?.json().catch(() => null)) as { id?: string; error?: string } | null | undefined
  if (!data?.id) throw new Error(data?.error ?? "The picture didn't upload. Check your connection and try again.")
  return data.id
}

export const pictureUrl = (code: string, id: string) => `${API}/${code}/pictures/${id}`

/** Stays connected to one room, and knows what time the room thinks it is. */
export function useRoom(code: string, role: Role, key?: string, onEffects?: (effects: Effect[]) => void) {
  const view = shallowRef<View | null>(null)
  const error = ref('')
  const gone = ref('')
  const online = ref(false)
  /** Room time, moving along for countdowns. */
  const now = ref(Date.now())

  let socket: WebSocket | null = null
  let retry = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let errorTimer: ReturnType<typeof setTimeout> | undefined
  let closed = false
  let heard = 0
  /** The quickest round trips say the most about how far apart the two clocks are. */
  let samples: { trip: number; offset: number }[] = []
  let offset = Date.now() - performance.now()

  const serverNow = () => performance.now() + offset

  function tell(message: ToRoom) {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(message))
    return true
  }

  function connect() {
    if (closed) return
    const mine = new WebSocket(`${location.origin.replace(/^http/, 'ws')}${API}/${code}`)
    socket = mine
    heard = performance.now()
    mine.onopen = () => {
      retry = 0
      samples = []
      tell({ t: 'hello', role, key })
      for (let i = 0; i < 8; i++) setTimeout(ping, i * 120)
    }
    mine.onmessage = ({ data }) => {
      heard = performance.now()
      const message = JSON.parse(data as string) as FromRoom
      if (message.t === 'view') {
        // The game was updated while this page was open. Once is enough, in case the new page isn't out yet.
        if (message.view.v > PROTOCOL && sessionStorage.getItem('feud-reload') !== `${message.view.v}`) {
          sessionStorage.setItem('feud-reload', `${message.view.v}`)
          location.reload()
          return
        }
        view.value = message.view
        online.value = true
      } else if (message.t === 'pong') {
        const trip = performance.now() - message.c
        samples = [...samples, { trip, offset: message.s - (message.c + trip / 2) }].slice(-16)
        offset = samples.reduce((best, sample) => (sample.trip < best.trip ? sample : best)).offset
      } else if (message.t === 'fx') {
        onEffects?.(message.effects)
      } else if (message.t === 'error') {
        error.value = message.message
        clearTimeout(errorTimer)
        errorTimer = setTimeout(() => (error.value = ''), 5000)
      } else {
        gone.value = message.message
        closed = true
        mine.close()
      }
    }
    mine.onclose = () => {
      if (socket !== mine) return
      online.value = false
      if (!closed) timer = setTimeout(connect, Math.min(4000, 300 * 2 ** retry++))
    }
  }

  function ping() {
    tell({ t: 'ping', c: performance.now() })
  }

  function reconnect() {
    clearTimeout(timer)
    const old = socket
    socket = null
    old?.close()
    online.value = false
    connect()
  }

  /** Phones quietly drop connections when they sleep, so check as soon as they wake. */
  function wake() {
    if (document.visibilityState !== 'visible' || closed) return
    if (socket?.readyState !== WebSocket.OPEN) reconnect()
    else ping()
  }

  connect()
  const beat = setInterval(() => {
    if (closed) return
    if (performance.now() - heard > 12_000) reconnect()
    else ping()
  }, 4000)
  const clock = setInterval(() => (now.value = serverNow()), 100)
  document.addEventListener('visibilitychange', wake)
  onUnmounted(() => {
    closed = true
    clearInterval(beat)
    clearInterval(clock)
    clearTimeout(timer)
    clearTimeout(errorTimer)
    document.removeEventListener('visibilitychange', wake)
    socket?.close()
  })

  function act(action: Action) {
    if (!tell({ t: 'do', action })) error.value = 'Reconnecting. Try that again in a second.'
  }

  return { view, error, gone, online, now, serverNow, tell, act }
}

/** localStorage can be blocked, so reads and writes never throw. */
export const storage = {
  get(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // The game still works for this visit without it.
    }
  },
}

export const base = `${location.origin}${import.meta.env.BASE_URL}`
export const links = {
  join: (code: string) => `${base}?room=${code}`,
  screen: (code: string) => `${base}?screen=${code}`,
  /** The key goes after the #, which browsers never send to a server. */
  host: (code: string, key: string) => `${base}?host=${code}#${key}`,
  backgrounds: (code: string, teamId?: string) => `${base}?backgrounds=${code}${teamId ? `&team=${teamId}` : ''}`,
}
