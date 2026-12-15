import { DurableObject } from 'cloudflare:workers'

import { RuleError, act, buzz, createGame, guess, join, settle } from '../src/game/engine'
import type { Effect, Game } from '../src/game/engine'
import { isRoomCode, roomCode, viewFor } from '../src/game/protocol'
import type { FromRoom, Role, ToRoom } from '../src/game/protocol'
import { upgrade } from '../src/game/upgrade'

interface Env {
  ROOM: DurableObjectNamespace<Room>
}

const API = '/feud/play/api/rooms'
const DAY_MS = 24 * 60 * 60 * 1000
/** Rooms hold people's names, so they delete themselves a year after they were last used. */
const KEEP_MS = 365 * DAY_MS
/** The first version only kept them this long, and its alarms are still set. */
const OLD_KEEP_MS = 30 * DAY_MS
const MAX_SOCKETS = 150
const MAX_MESSAGE = 200_000

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith(API)) return new Response('Not found', { status: 404 })
    const code = pathname.slice(API.length).replace(/^\//, '')

    if (!code) {
      if (request.method !== 'POST') return new Response('Not found', { status: 404 })
      // Four letters collide now and then, so try a few before giving up.
      for (let attempt = 0; attempt < 8; attempt++) {
        const fresh = roomCode()
        const hostKey = await env.ROOM.get(env.ROOM.idFromName(fresh)).create(fresh)
        if (hostKey) return Response.json({ code: fresh, hostKey })
      }
      return Response.json({ error: 'Every room is busy. Try again in a moment.' }, { status: 503 })
    }

    if (!isRoomCode(code)) return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request)
  },
} satisfies ExportedHandler<Env>

interface Saved {
  game: Game
  hostKey: string
  /** Each phone's private token, and the public player id it plays as. */
  tokens: Record<string, string>
  /** Missing on rooms nobody has touched since the first version. */
  lastUsed?: number
}

/** Who is on the other end of a socket. Kept on the socket itself so it survives the room going to sleep. */
interface Seat {
  role: Role
  token?: string
}

const newId = () => crypto.randomUUID().slice(0, 8)

export class Room extends DurableObject<Env> {
  private saved: Saved | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<Saved>('room')
      this.saved = saved ? { ...saved, game: upgrade(saved.game) } : null
    })
  }

  /** Opens this room. Returns the host key, or null when the code is taken. */
  async create(code: string): Promise<string | null> {
    if (this.saved) return null
    this.saved = { game: createGame(code, newId), hostKey: crypto.randomUUID(), tokens: {} }
    await this.save()
    return this.saved.hostKey
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    if (!this.saved || this.ctx.getWebSockets().length >= MAX_SOCKETS) {
      // A browser can't read why a socket was refused, so accept it and say so.
      server.accept()
      server.send(JSON.stringify({ t: 'gone', message: this.saved ? 'This room is full.' : "There's no game with that code." } satisfies FromRoom))
      server.close(1000)
    } else {
      this.ctx.acceptWebSocket(server)
    }
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE || !this.saved) return
    let message: ToRoom
    try {
      message = JSON.parse(raw) as ToRoom
    } catch {
      return
    }
    try {
      await this.receive(socket, message)
    } catch (problem) {
      if (!(problem instanceof RuleError)) console.error(problem)
      const text = problem instanceof RuleError ? problem.message : "That didn't work. Try again."
      this.send(socket, { t: 'error', message: text })
    }
  }

  private async receive(socket: WebSocket, message: ToRoom) {
    const saved = this.saved!
    const { game } = saved
    if (message.t === 'ping') {
      this.send(socket, { t: 'pong', c: message.c, s: Date.now() })
      // A spare chance to settle, in case the room restarted while it was waiting.
      if (settle(game, Date.now())) await this.settled()
      return
    }

    if (message.t === 'hello') {
      const key = typeof message.key === 'string' ? message.key.slice(0, 64) : ''
      if (message.role === 'host' && key !== saved.hostKey) {
        this.send(socket, { t: 'gone', message: "That host link isn't right. Use the one you got when you made the game." })
        return
      }
      const role: Role = message.role === 'host' || message.role === 'player' ? message.role : 'screen'
      socket.serializeAttachment({ role, token: role === 'player' ? key : undefined } satisfies Seat)
      if (role === 'player' && this.playerId(key)) this.broadcast()
      else this.sendView(socket, this.online())
      return
    }

    const seat = socket.deserializeAttachment() as Seat | null
    if (!seat) return

    if (message.t === 'join' && seat.role === 'player' && seat.token && seat.token.length >= 16) {
      const id = this.playerId(seat.token) ?? newId()
      join(game, id, message.name)
      saved.tokens[seat.token] = id
      await this.save()
      this.broadcast()
    } else if (message.t === 'buzz' && seat.role === 'player') {
      const id = this.playerId(seat.token)
      if (!id || !buzz(game, id, message.id, message.ms, Date.now())) return
      if (settle(game, Date.now())) {
        await this.settled()
      } else {
        await this.save()
        const wait = (game.buzzer?.settleAt ?? 0) - Date.now()
        if (game.buzzer?.settled) this.broadcast()
        else setTimeout(() => void (settle(game, Date.now()) && this.settled()), Math.max(0, wait) + 5)
      }
    } else if (message.t === 'guess' && seat.role === 'player') {
      const id = this.playerId(seat.token)
      if (!id) return
      guess(game, id, message.roundId, message.value)
      await this.save()
      this.broadcast()
    } else if (message.t === 'do' && seat.role === 'host') {
      const effects = act(game, message.action, Date.now(), newId)
      await this.save()
      this.broadcast(effects)
    }
  }

  async webSocketClose(socket: WebSocket) {
    this.left(socket)
  }

  async webSocketError(socket: WebSocket) {
    this.left(socket)
  }

  /** Clears the room away once nobody has touched it for a year. */
  async alarm() {
    const lastUsed = this.saved?.lastUsed ?? Date.now() - OLD_KEEP_MS
    if (this.saved && Date.now() < lastUsed + KEEP_MS) {
      // Remember the guess, so an old room isn't given a fresh year every time this runs.
      this.saved.lastUsed = lastUsed
      await this.ctx.storage.put('room', this.saved)
      await this.ctx.storage.setAlarm(lastUsed + KEEP_MS)
      return
    }
    await this.ctx.storage.deleteAll()
    this.saved = null
    for (const socket of this.ctx.getWebSockets()) {
      this.send(socket, { t: 'gone', message: 'This game has been cleared away. Start a new one.' })
      socket.close(1000)
    }
  }

  private left(socket: WebSocket) {
    const seat = socket.deserializeAttachment() as Seat | null
    if (this.saved && seat?.role === 'player') this.broadcast([], socket)
  }

  private async settled() {
    await this.save()
    this.broadcast([{ kind: 'buzz' }])
  }

  private playerId(token: string | undefined): string | null {
    const id = token ? this.saved?.tokens[token] : undefined
    return id && this.saved!.game.players.some((player) => player.id === id) ? id : null
  }

  private online(except?: WebSocket): Set<string> {
    const ids = new Set<string>()
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === except) continue
      const id = this.playerId((socket.deserializeAttachment() as Seat | null)?.token)
      if (id) ids.add(id)
    }
    return ids
  }

  private async save() {
    if (this.saved) this.saved.lastUsed = Date.now()
    await this.ctx.storage.put('room', this.saved)
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS)
  }

  private broadcast(effects: Effect[] = [], except?: WebSocket) {
    const online = this.online(except)
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === except) continue
      this.sendView(socket, online)
      if (effects.length) this.send(socket, { t: 'fx', effects })
    }
  }

  private sendView(socket: WebSocket, online: Set<string>) {
    const seat = socket.deserializeAttachment() as Seat | null
    if (!seat || !this.saved) return
    this.send(socket, { t: 'view', view: viewFor(this.saved.game, seat.role, this.playerId(seat.token), online) })
  }

  private send(socket: WebSocket, message: FromRoom) {
    try {
      socket.send(JSON.stringify(message))
    } catch {
      // It closed while we were talking. Its close event tidies up.
    }
  }
}
