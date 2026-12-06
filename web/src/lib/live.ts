import { useCallback, useEffect, useRef, useState } from 'react'
import type { LiveAccount, LiveCatalog, LiveDriver, LiveSnapshot } from '../types/live'
import { t } from './i18n'

/** Endereço do backend local. Pode ser trocado com VITE_LIVE_URL no .env.local do web/. */
export const LIVE_URL: string = import.meta.env.VITE_LIVE_URL ?? 'ws://127.0.0.1:8000/ws'

/** Versão do protocolo pedida ao servidor: da 2 em diante, os pilotos vêm só com o que mudou. */
export const PROTOCOL = 2

/** Endereço do WebSocket com a versão do protocolo (?v=2). */
export function socketUrl(base: string): string {
  try {
    const url = new URL(base)
    url.searchParams.set('v', String(PROTOCOL))
    return url.toString()
  } catch {
    return base
  }
}

// ---------- Reconexão ----------

/** Espera antes de cada nova tentativa: 2, 4, 8… até 60 s. Zera quando conecta. */
export const RECONNECT_MIN_MS = 2000
export const RECONNECT_MAX_MS = 60_000
export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** Math.max(0, attempt))
}

/** O backend roda no computador de quem usa (127.0.0.1)? */
export function isLoopback(url: string): boolean {
  try {
    return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname)
  } catch {
    return false
  }
}

const AUTO_CONNECT_KEY = 'apexview.live.connect'

/**
 * Conecta sozinho? No site local, sempre. No publicado, o backend fica no computador de quem abre
 * o site: só depois de a pessoa pedir uma vez (fica lembrado neste navegador). Sem isso, todo
 * visitante tentaria 127.0.0.1 sem parar (e o Chrome pode pedir permissão de rede local).
 */
export function autoConnect(pageHost: string, liveUrl: string, remembered: boolean): boolean {
  return remembered || !isLoopback(liveUrl) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(pageHost)
}

function rememberedConnect(): boolean {
  try {
    return localStorage.getItem(AUTO_CONNECT_KEY) === '1'
  } catch {
    return false
  }
}

function rememberConnect(): void {
  try {
    localStorage.setItem(AUTO_CONNECT_KEY, '1')
  } catch {
    // modo privado: só vale nesta visita
  }
}

/** Sem o horário do feed andar por mais que isto (ao vivo), a tela avisa que os dados pararam. */
export const STALE_AFTER_S = 15

// ---------- Conta F1 TV ----------

/** Com menos que isto até vencer, a aba Ao vivo sugere renovar o login. */
export const EXPIRING_SOON_S = 24 * 3600

export type AccountKind = 'ok' | 'expiring' | 'off'

export function accountKind(account: LiveAccount, nowSec: number): AccountKind {
  if (!account.connected || account.expires == null || account.expires <= nowSec) return 'off'
  return account.expires - nowSec < EXPIRING_SOON_S ? 'expiring' : 'ok'
}

/** Tempo até vencer, curto: "5 h", "40 min". */
export function formatRemaining(seconds: number): string {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} h`
  return `${Math.max(1, Math.floor(seconds / 60))} min`
}

/** "20/11 às 21:14" no fuso de quem vê. */
export function formatExpiry(epochSec: number): string {
  const d = new Date(epochSec * 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${t('às', 'at')} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/**
 * Página de login servida pelo backend (mesmo endereço do WebSocket, em http).
 * `from` é a origem do site, para o botão "Voltar ao apexView" da página.
 */
export function loginUrl(liveUrl: string, from?: string): string | null {
  try {
    const url = new URL(liveUrl)
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:'
    url.pathname = '/login'
    url.search = from ? `?from=${encodeURIComponent(from)}` : ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

/** Atrasos oferecidos na aba Ao vivo (s), para sincronizar com a TV. */
export const DELAY_OPTIONS = [0, 5, 10, 15, 20, 30, 45, 60] as const
/** Folga além do atraso: o que fica guardado por inteiro e o que sobra no histórico. */
export const DELAY_MARGIN_MS = 5000
/** Histórico guardado: o maior atraso mais a folga (trocar o atraso não esvazia a tela). */
const KEEP_MS = Math.max(...DELAY_OPTIONS) * 1000 + DELAY_MARGIN_MS

/**
 * Guarda os snapshots recebidos para mostrá-los com atraso (sincronizar com a TV,
 * que costuma vir alguns segundos atrás do feed).
 *
 * Guarda `keepMs` de histórico, mas só os últimos `atraso + DELAY_MARGIN_MS` por inteiro: os mais
 * antigos passam por `lighten` (no ao vivo, perdem a telemetria da volta, a parte pesada), porque
 * só voltam à tela se o atraso aumentar.
 */
export class DelayBuffer<T> {
  private items: { at: number; value: T; light: boolean }[] = []
  private keepMs: number
  private lighten: ((value: T) => T) | null

  constructor(keepMs = KEEP_MS, lighten: ((value: T) => T) | null = null) {
    this.keepMs = keepMs
    this.lighten = lighten
  }

  push(value: T, at: number, delayMs = 0): void {
    this.items.push({ at, value, light: false })
    const cutoff = at - this.keepMs
    let drop = 0
    while (drop < this.items.length - 1 && this.items[drop].at < cutoff) drop++
    if (drop) this.items.splice(0, drop)
    if (this.lighten) {
      // de trás para frente: para no primeiro já aliviado (os anteriores também estão)
      const heavyFrom = at - delayMs - DELAY_MARGIN_MS
      for (let i = this.items.length - 1; i >= 0; i--) {
        const item = this.items[i]
        if (item.at >= heavyFrom) continue
        if (item.light) break
        item.value = this.lighten(item.value)
        item.light = true
      }
    }
  }

  /** Último valor recebido até `now - delayMs` (ou o mais antigo, se o atraso ainda não encheu). */
  at(now: number, delayMs: number): T | null {
    if (this.items.length === 0) return null
    const target = now - delayMs
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].at <= target) return this.items[i].value
    }
    return this.items[0].value
  }

  /**
   * Quando (no relógio de `now`) o próximo valor deve aparecer com este atraso; null se o mais
   * novo já está na tela. Serve para mostrar cada snapshot no seu instante, sem relógio fixo.
   */
  nextAt(now: number, delayMs: number): number | null {
    const target = now - delayMs
    for (const item of this.items) {
      if (item.at > target) return item.at + delayMs
    }
    return null
  }

  get size(): number {
    return this.items.length
  }

  clear(): void {
    this.items = []
  }
}

/** Snapshot sem a telemetria da volta, para o histórico do atraso. */
export function withoutTraces(snap: LiveSnapshot): LiveSnapshot {
  if (snap.traces === undefined) return snap
  const { traces: _traces, ...rest } = snap
  return rest
}

/**
 * Campos que o servidor só manda quando mudam (a telemetria da volta, 1 vez por segundo; o
 * histórico do duelo, só no snapshot completo).
 */
const STICKY_KEYS = ['outline', 'raceControl', 'weatherHistory', 'traces', 'dominance', 'lapGaps'] as const
export type StickyFields = Required<Pick<LiveSnapshot, (typeof STICKY_KEYS)[number]>>
export const emptySticky = (): StickyFields => ({ outline: null, raceControl: [], weatherHistory: [], traces: {}, dominance: null, lapGaps: {} })

/**
 * Completa um snapshot com os últimos valores recebidos dos campos que só vêm quando mudam
 * (traçado, mensagens da direção de prova, histórico do clima) e guarda os que vieram em `last`.
 */
export function withSticky(snap: LiveSnapshot, last: StickyFields): LiveSnapshot {
  const out = { ...snap }
  for (const key of STICKY_KEYS) {
    if (key in snap && snap[key] !== undefined) (last as Record<string, unknown>)[key] = snap[key]
    ;(out as Record<string, unknown>)[key] = last[key]
  }
  return out
}

/**
 * Completa os pilotos: no protocolo 2, cada um vem só com a sigla e o que mudou desde o envio
 * anterior. `last` guarda o último estado inteiro de cada piloto; o snapshot completo (`full`)
 * recomeça do zero. A lista recebida tem todos os pilotos, na ordem da torre.
 */
export function withDrivers(snap: LiveSnapshot, last: Map<string, LiveDriver>): LiveSnapshot {
  if (snap.full) last.clear()
  const seen = new Set<string>()
  const drivers = snap.drivers.map((row) => {
    const prev = last.get(row.driver)
    const d = prev ? { ...prev, ...row } : row
    last.set(row.driver, d)
    seen.add(row.driver)
    return d
  })
  for (const key of [...last.keys()]) if (!seen.has(key)) last.delete(key)
  return { ...snap, drivers }
}

/** "+1.234" -> "+1.234"; "LAP 34" -> "Volta 34"; "1 L" -> "+1 V". */
export function formatLiveGap(text: string | null): string {
  if (!text) return ''
  const lap = /^LAP (\d+)$/i.exec(text)
  if (lap) return `${t('Volta', 'Lap')} ${lap[1]}`
  const lapped = /^(\d+) LAPS?$|^(\d+) L$/i.exec(text)
  if (lapped) return `+${lapped[1] ?? lapped[2]} ${t('V', 'L')}`
  return text
}

/**
 * Pontos (x, y em pixels, em sequência) de um canal ao longo da volta: x = distância, y invertido
 * (0 no topo). Com `step`, desenha degraus (canal liga/desliga, como o freio).
 */
export function tracePoints(
  d: number[],
  values: number[],
  xMax: number,
  yMin: number,
  yMax: number,
  width: number,
  height: number,
  step = false,
): number[] {
  const X = (v: number) => (Math.min(v, xMax) / xMax) * width
  const Y = (v: number) => height - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * height
  const out: number[] = []
  for (let i = 0; i < d.length; i++) {
    const x = X(d[i])
    const y = Y(values[i])
    if (step && i > 0) out.push(x, out[out.length - 1]) // anda na horizontal antes de subir/descer
    out.push(x, y)
  }
  return out
}

/** Identifica o que está passando (ao vivo ou qual gravação): trocou, os cartões recomeçam. */
export function sourceKey(snap: LiveSnapshot): string {
  return `${snap.source.mode}:${snap.source.selected ?? ''}`
}

/**
 * Como `sourceKey`, mais o pulo na gravação (`generation`). Quando muda, o histórico guardado
 * para o atraso é descartado: só nessa hora, com o novo instante já em mãos, e não no clique
 * (senão a tela fica sem snapshot até o servidor terminar o pulo).
 */
export function bufferKey(snap: LiveSnapshot): string {
  return `${sourceKey(snap)}:${snap.source.generation ?? 0}`
}

export type LiveStatus = 'connecting' | 'open' | 'closed' | 'off'

/**
 * Conecta ao backend e reconecta sozinho. Devolve o snapshot a mostrar (com atraso),
 * o estado da conexão e uma função para mandar comandos (controles da simulação).
 *
 * Reconexão: espera crescente (2, 4, 8… até 60 s) e nenhuma tentativa com a aba escondida; ao
 * voltar para a aba, tenta na hora. No site publicado, só conecta depois de `connect()`.
 */
export function useLiveFeed(delayS: number) {
  const [enabled, setEnabled] = useState(() =>
    typeof window === 'undefined' ? true : autoConnect(window.location.hostname, LIVE_URL, rememberedConnect()),
  )
  const [status, setStatus] = useState<LiveStatus>(enabled ? 'connecting' : 'off')
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null)
  const [catalog, setCatalog] = useState<LiveCatalog | null>(null)
  const [retryAt, setRetryAt] = useState<number | null>(null)
  const [staleS, setStaleS] = useState(0)
  const lastKey = useRef<string | null>(null)
  const buffer = useRef(new DelayBuffer<LiveSnapshot>(undefined, withoutTraces))
  const reschedule = useRef<() => void>(() => undefined)
  const retryNow = useRef<() => void>(() => undefined)
  const sticky = useRef<StickyFields>(emptySticky())
  const drivers = useRef(new Map<string, LiveDriver>())
  const socket = useRef<WebSocket | null>(null)
  const delayRef = useRef(delayS)
  const traceDrivers = useRef<string[]>([])

  useEffect(() => {
    delayRef.current = delayS
    reschedule.current() // mudou o atraso: mostra já o instante certo e reagenda o próximo
  }, [delayS])

  useEffect(() => {
    if (!enabled) return
    let closed = false
    let retry = 0
    let attempt = 0
    // horário do feed mais novo e quando ele andou pela última vez (dados parados)
    let feedTime = 0
    let advancedAt = Date.now()
    // Cada snapshot aparece no seu instante (chegada + atraso). Sem atraso, na hora em que chega.
    // Um relógio fixo de 250 ms contra envios de ~250–270 ms repetia um snapshot e pulava o seguinte,
    // e os carros paravam meio segundo no mapa.
    let timer = 0
    const show = () => {
      timer = 0
      const now = Date.now()
      const delayMs = delayRef.current * 1000
      setSnapshot(buffer.current.at(now, delayMs))
      const next = buffer.current.nextAt(now, delayMs)
      if (next != null) timer = window.setTimeout(show, Math.max(0, next - now))
    }
    const restart = () => {
      window.clearTimeout(timer)
      show()
    }
    reschedule.current = restart
    const staleTimer = window.setInterval(() => {
      const s = Math.floor((Date.now() - advancedAt) / 1000)
      setStaleS(socket.current?.readyState === WebSocket.OPEN && s >= STALE_AFTER_S ? s : 0)
    }, 1000)
    const schedule = () => {
      const wait = reconnectDelay(attempt++)
      setRetryAt(Date.now() + wait)
      retry = window.setTimeout(connect, wait)
    }
    const connect = () => {
      retry = 0
      setRetryAt(null)
      if (document.hidden) return // aba escondida: tenta quando ela voltar (visibilitychange)
      setStatus('connecting')
      const ws = new WebSocket(socketUrl(LIVE_URL))
      socket.current = ws
      ws.onopen = () => {
        attempt = 0
        advancedAt = Date.now()
        setStatus('open')
        if (traceDrivers.current.length) ws.send(JSON.stringify({ cmd: 'traces', drivers: traceDrivers.current }))
      }
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data) as LiveSnapshot | LiveCatalog
          if (msg.type === 'catalog') {
            setCatalog(msg)
            return
          }
          const snap = withDrivers(msg, drivers.current)
          if (snap.time > feedTime) {
            feedTime = snap.time
            advancedAt = Date.now()
          }
          const key = bufferKey(snap)
          const changed = key !== lastKey.current
          if (changed) {
            // trocou de sessão ou pulou na gravação: o atraso não deve mostrar o instante anterior
            buffer.current.clear()
            sticky.current.traces = {} // telemetria da sessão (ou do instante) anterior não vale mais
            lastKey.current = key
            feedTime = snap.time
          }
          buffer.current.push(withSticky(snap, sticky.current), Date.now(), delayRef.current * 1000)
          if (changed) restart()
          else if (!timer) show()
        } catch {
          // mensagem inválida: ignora
        }
      }
      ws.onclose = () => {
        // só limpa se ainda for o socket atual (um socket antigo pode fechar depois do novo abrir)
        if (socket.current === ws) socket.current = null
        if (closed) return
        setStatus('closed')
        schedule()
      }
    }
    retryNow.current = () => {
      if (socket.current) return
      window.clearTimeout(retry)
      attempt = 0
      connect()
    }
    const onVisible = () => {
      if (!document.hidden && !socket.current) retryNow.current()
    }
    document.addEventListener('visibilitychange', onVisible)
    connect()
    return () => {
      closed = true
      reschedule.current = () => undefined
      retryNow.current = () => undefined
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(retry)
      window.clearTimeout(timer)
      window.clearInterval(staleTimer)
      socket.current?.close()
    }
  }, [enabled])

  /** Site publicado: conecta ao backend deste computador (e lembra a escolha). */
  const connect = useCallback(() => {
    rememberConnect()
    setStatus('connecting')
    setEnabled(true)
  }, [])

  /** Tenta de novo agora, sem esperar a próxima tentativa. */
  const retry = useCallback(() => retryNow.current(), [])

  const send = (cmd: Record<string, unknown>) => {
    socket.current?.send(JSON.stringify(cmd))
  }

  /** Pilotos cujos traços de volta o servidor deve mandar (telemetria ao vivo). */
  const requestTraces = useCallback((drivers: string[]) => {
    traceDrivers.current = drivers
    if (socket.current?.readyState === WebSocket.OPEN) {
      socket.current.send(JSON.stringify({ cmd: 'traces', drivers }))
    }
  }, [])

  /** Pede a lista de sessões de um ano (chega em `catalog`). */
  const requestCatalog = useCallback((year: number | null) => {
    if (socket.current?.readyState === WebSocket.OPEN) {
      socket.current.send(JSON.stringify({ cmd: 'catalog', year }))
    }
  }, [])

  return { status, snapshot, send, requestTraces, catalog, requestCatalog, retryAt, staleS, connect, retry }
}
