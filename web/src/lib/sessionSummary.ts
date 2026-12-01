// Resumo por piloto de uma sessão já terminada: cartões dos pilotos em foco e duelo da tela Sessões.
import type { DriverResult, Lap } from '../types/data'
import { gapsByLap, pitStops } from './race'
import { isValidLap } from './session'
import { t } from './i18n'

export const isClassified = (r: DriverResult) => /^\d+$/.test(r.classifiedPosition ?? '')

/** Status de pista com safety car, VSC ou bandeira vermelha. */
const NEUTRALIZED = /[4567]/

export interface Finish {
  /** "Vencedor", "+0.639", "+1 V" ou "Abandono" */
  label: string
  /** diferença para o vencedor em s (só para quem terminou na mesma volta) */
  seconds: number | null
}

/** Chegada de cada piloto: diferença para o vencedor na bandeirada, voltas atrás ou abandono. */
export function finishes(laps: Lap[], results: DriverResult[]): Map<string, Finish> {
  const ends = new Map<string, Map<number, number>>()
  for (const l of laps) {
    if (l.lap == null || l.endTime == null) continue
    if (!ends.has(l.driver)) ends.set(l.driver, new Map())
    ends.get(l.driver)!.set(l.lap, l.endTime)
  }
  const lastLap = (d: string) => Math.max(0, ...(ends.get(d)?.keys() ?? []))
  const winner = results.find((r) => r.position === 1)
  const out = new Map<string, Finish>()
  if (!winner) return out
  const total = lastLap(winner.driver)
  const winnerEnd = ends.get(winner.driver)?.get(total)
  for (const r of results) {
    if (r.driver === winner.driver) out.set(r.driver, { label: t('Vencedor', 'Winner'), seconds: 0 })
    else if (!isClassified(r)) out.set(r.driver, { label: t('Abandono', 'Retired'), seconds: null })
    else {
      const n = lastLap(r.driver)
      const end = ends.get(r.driver)?.get(total)
      if (n < total) out.set(r.driver, { label: `+${total - n} ${t('V', 'L')}`, seconds: null })
      else if (end != null && winnerEnd != null) {
        const s = Math.round((end - winnerEnd) * 1000) / 1000
        out.set(r.driver, { label: `+${s.toFixed(3)}`, seconds: s })
      } else out.set(r.driver, { label: '—', seconds: null })
    }
  }
  return out
}

/** Voltas que o piloto terminou em 1º. */
export function lapsLed(laps: Lap[], driver: string): number {
  return laps.filter((l) => l.driver === driver && l.position === 1).length
}

/** Compostos usados, na ordem dos stints (sem repetir stints seguidos do mesmo composto). */
export function compoundsUsed(laps: Lap[], driver: string): string[] {
  const out: string[] = []
  const seen = new Set<number>()
  for (const l of [...laps].filter((x) => x.driver === driver).sort((a, b) => (a.lap ?? 0) - (b.lap ?? 0))) {
    if (!l.compound || l.stint == null || seen.has(l.stint)) continue
    seen.add(l.stint)
    out.push(l.compound)
  }
  return out
}

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Ritmo: mediana das voltas limpas (sem 1ª volta, boxes, safety car/VSC/vermelha nem volta anulada). */
export function cleanPace(laps: Lap[], driver: string): number | null {
  const clean = laps.filter(
    (l) =>
      l.driver === driver &&
      isValidLap(l) &&
      l.lap !== 1 &&
      !l.pitIn &&
      !l.pitOut &&
      !NEUTRALIZED.test(l.trackStatus ?? ''),
  )
  const m = median(clean.map((l) => l.lapTime!))
  return m == null ? null : Math.round(m * 1000) / 1000
}

/** Maior velocidade no speed trap. */
export function topSpeed(laps: Lap[], driver: string): number | null {
  let m: number | null = null
  for (const l of laps) if (l.driver === driver && l.speedTrap != null && (m == null || l.speedTrap > m)) m = l.speedTrap
  return m
}

/** Melhor volta válida do piloto. */
export function bestLap(laps: Lap[], driver: string): Lap | null {
  return laps.filter((l) => l.driver === driver && isValidLap(l)).reduce<Lap | null>((b, l) => (!b || l.lapTime! < b.lapTime! ? l : b), null)
}

/** Melhor setor 1, 2 e 3 do piloto (voltas válidas). */
export function bestSectors(laps: Lap[], driver: string): [number | null, number | null, number | null] {
  const mine = laps.filter((l) => l.driver === driver && isValidLap(l))
  const min = (k: 'sector1' | 'sector2' | 'sector3') =>
    mine.reduce<number | null>((m, l) => (l[k] != null && (m == null || l[k]! < m) ? l[k] : m), null)
  return [min('sector1'), min('sector2'), min('sector3')]
}

export interface PitSummary {
  /** soma do tempo no pit lane (s) */
  total: number | null
  laps: number[]
}

export function pitSummary(laps: Lap[], driver: string): PitSummary {
  const stops = pitStops(laps, [driver])
  const times = stops.map((s) => s.pitLaneTime).filter((t): t is number => t != null)
  return {
    total: times.length ? Math.round(times.reduce((a, b) => a + b, 0) * 10) / 10 : null,
    laps: stops.map((s) => s.lap),
  }
}

/** Diferença de B para A ao fim de cada volta (positivo: B atrás). Só voltas que os dois completaram. */
export function duelSeries(laps: Lap[], a: string, b: string): [number, number][] {
  const gaps = gapsByLap(laps, [a, b])
  const ga = gaps.get(a) ?? []
  const gb = gaps.get(b) ?? []
  const out: [number, number][] = []
  for (let lap = 1; lap < ga.length; lap++) {
    if (ga[lap] != null && gb[lap] != null) out.push([lap, Math.round((gb[lap]! - ga[lap]!) * 1000) / 1000])
  }
  return out
}

/** Os dois pilotos mostrados nos cartões: os em foco, completados pelos primeiros colocados. */
export function shownPair(focus: string[], results: DriverResult[]): [string | null, string | null] {
  const ordered = [...results].sort((x, y) => (x.position ?? 99) - (y.position ?? 99)).map((r) => r.driver)
  const unique = [...new Set([...focus, ...ordered])]
  return [unique[0] ?? null, unique[1] ?? null]
}
