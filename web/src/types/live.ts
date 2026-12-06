// Snapshot do modo ao vivo, enviado pelo backend local (live/server.py) por WebSocket.
// Formato documentado em docs/data-format.md ("Modo ao vivo").

import type { RaceControlMessage, WeatherSample } from './data'

export type LiveTrackStatus = 'green' | 'yellow' | 'sc' | 'red' | 'vsc' | 'vsc_ending' | 'unknown'

export interface LiveTimed {
  time: number // segundos
  best: 'overall' | 'personal' | null // roxo (melhor da sessão) ou verde (melhor do piloto)
}

/** Setor da torre: tempo do setor nesta volta (null no meio dela), o da volta anterior e os mini setores. */
export interface LiveSector {
  time: number | null
  best: 'overall' | 'personal' | null
  previous: number | null
  /** Status de cada mini setor: 2048 amarelo, 2049 verde, 2051 roxo, 2064 box, 0 ainda não passou. */
  segments: number[]
}

/** Velocidade máxima na reta (radar "ST" da F1), em km/h. */
export interface LiveSpeedTrap {
  value: number
  best: 'overall' | 'personal' | null
}

/**
 * Domínio da pista: para cada mini setor oficial (na ordem da volta), quem tem o melhor tempo da
 * sessão e onde ele termina (posição em metros; null enquanto ninguém passou por ali).
 */
export interface LiveDominance {
  sizes: number[] // mini setores por setor, ex.: [6, 7, 10]
  owners: (string | null)[]
  ends: ([number, number] | null)[]
}

export interface LiveDriver {
  driver: string // sigla de 3 letras
  number: string
  fullName: string | null
  team: string | null
  teamColor: string | null
  position: number | null
  line: number | null
  gap: string | null // texto do feed: "+1.234", "1 L", "LAP 34"
  interval: string | null
  lastLap: LiveTimed | null
  bestLap: LiveTimed | null
  sectors: (LiveSector | null)[]
  topSpeed?: LiveSpeedTrap | null // ausente em backends antigos
  laps: number | null
  pits: number | null
  inPit: boolean
  pitOut: boolean
  retired: boolean
  stopped: boolean
  knockedOut: boolean
  compound: string | null
  tyreAge: number | null
  newTyre: boolean | null
  x: number | null // metros
  y: number | null
  speed: number | null // km/h
  rpm: number | null
  gear: number | null
  throttle: number | null // %
  brake: number | null // 0 ou 100
  drs: boolean
}

/** Sessão do calendário (modo automático). */
export interface LiveScheduled {
  label: string // "Las Vegas Grand Prix · Treino 1"
  event: string
  code: string // FP1, Q, R...
  start: string // ISO UTC
}

/** Conta F1 TV conectada no backend: token válido e quando vence (epoch UTC em s). */
export interface LiveAccount {
  connected: boolean
  expires: number | null
}

export interface LiveSource {
  mode: 'live' | 'replay' | 'idle'
  error: string | null
  auto?: boolean // o servidor liga o ao vivo sozinho no horário das sessões
  canChoose?: boolean // fora do ao vivo, o site pode escolher a sessão
  selected?: string | null // sessão em simulação (caminho no arquivo da F1)
  loading?: { path: string; label: string; done: number; total: number } | null // baixando do arquivo
  liveSession?: LiveScheduled | null
  nextLive?: LiveScheduled | null
  account?: LiveAccount // conta F1 TV do backend (ausente em backends antigos)
  recording?: string | null
  speed?: number
  paused?: boolean
  elapsed?: number // s desde o início da gravação
  generation?: number // sobe a cada pulo na gravação já aplicado pelo servidor
  duration?: number
}

/** Canais de uma volta por distância (m desde a linha de chegada), amostras do carro (~4 Hz). */
export interface LiveTrace {
  lap: number
  d: number[]
  speed: number[] // km/h
  throttle: number[] // %
  brake: number[] // 1/0
}

export interface LiveSnapshot {
  type: 'snapshot'
  /** Snapshot completo (ao conectar, ao trocar de sessão ou depois de um envio pulado). */
  full?: boolean
  time: number // epoch UTC (s) do feed
  session: {
    meeting: string | null
    location: string | null
    country: string | null
    circuit: string | null
    name: string | null
    type: string | null
    start: string | null
    status: string | null
  }
  lap: { current: number | null; total: number | null }
  clock: { remaining: number | null; running: boolean } | null
  trackStatus: LiveTrackStatus | null
  weather: Omit<WeatherSample, 'time'> | null
  /** Amostras de clima da sessão (time = epoch UTC). Ausente = igual ao último recebido. */
  weatherHistory?: WeatherSample[]
  /**
   * No protocolo 2 (ws://…/ws?v=2), fora do snapshot completo cada piloto vem só com a sigla e o
   * que mudou; o site completa com o último estado (`withDrivers`). Depois disso, inteiros.
   */
  drivers: LiveDriver[]
  /** Por sigla, [volta, diferença para o líder (s)] das voltas já vistas. Só no snapshot completo. */
  lapGaps?: Record<string, [number, number][]>
  /** Todas as mensagens da direção de prova, em ordem (time = epoch UTC). Ausente = igual ao último recebido. */
  raceControl?: RaceControlMessage[]
  /** Traçado (metros). Ausente = igual ao último recebido; null = ainda não montado. */
  outline?: [number, number][] | null
  /** Domínio da pista. Ausente = igual ao último recebido; null = sem mini setores no feed. */
  dominance?: LiveDominance | null
  source: LiveSource
  /**
   * Só para os pilotos pedidos com {"cmd": "traces"}: volta atual (até o instante mostrado) e a anterior.
   * Vem 1 vez por segundo (e logo depois de trocar os pilotos); nos outros snapshots o site repete a última.
   */
  traces?: Record<string, { current: LiveTrace | null; previous: LiveTrace | null }>
}

/** Sessões que dá para simular, resposta a {"cmd": "catalog", "year": ...}. */
export interface LiveCatalogSession {
  name: string | null // "Race", "Qualifying", "Practice 1"...
  type: string | null
  path: string
  start: string | null // ISO UTC
  recorded: boolean // já baixada em live/recordings/
}

export interface LiveMeeting {
  number: number | null
  name: string | null
  location: string | null
  country: string | null
  sessions: LiveCatalogSession[]
}

export interface LiveCatalog {
  type: 'catalog'
  year: number
  years: number[]
  meetings: LiveMeeting[]
  error: string | null
}
