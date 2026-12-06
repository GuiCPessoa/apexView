// Stories para redes sociais (1080 x 1920): os dados de cada imagem, montados com as mesmas regras
// dos cartões da tela de sessões (Tempos/Classificação, Duelo na melhor volta, Telemetria e Melhores
// voltas e setores). Tudo puro, para testar; o desenho fica em components/Story.tsx.
import type { Corner, DriverResult, Lap } from '../types/data'
import { formatLapTime } from './data'
import { winner } from './duel'
import { getLang, locale, t } from './i18n'
import { rankingByBestLap, reachedSegment, sessionBestSectors } from './session'
import { bestLap, bestSectors, topSpeed } from './sessionSummary'
import type { Comparison } from './telemetry'

export const STORY_W = 1080
export const STORY_H = 1920

// ---------- textos ----------

/** Decimal no idioma do site: vírgula em português, ponto em inglês. */
const dec = (s: string) => (getLang() === 'pt' ? s.replace('.', ',') : s)
export const storyTime = (s: number | null) => dec(formatLapTime(s))
export const storyNum = (v: number, digits = 3) => dec(v.toFixed(digits))
export const storyGap = (v: number | null) => (v == null ? '—' : v === 0 ? '' : `+${storyNum(v)}`)

/** "GP Abu Dhabi" / "Abu Dhabi GP" (sem inventar preposição para cada país). */
export function storyEvent(eventName: string): string {
  const name = eventName.replace(/ Grand Prix$/, '')
  return t(`GP ${name}`, `${name} GP`)
}

export function storyDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '').replace(/ de /g, ' ')
}

export const lastName = (r: Pick<DriverResult, 'fullName' | 'driver'> | undefined, code: string) =>
  (r?.fullName ?? code).split(' ').slice(-1)[0]

/** Nome do arquivo: apexview-2026-r23-fp3-tempos.png */
export function storyFile(year: number, round: number, session: string, what: string): string {
  return `apexview-${year}-r${round}-${session.toLowerCase()}-${what}.png`
}

// ---------- Tempos / Classificação ----------

export interface TimesRow {
  pos: number
  driver: string
  color: string
  time: number | null
  gap: number | null
  compound: string | null
  laps: number
}

/** Treinos: ordem pela melhor volta válida. Classificação: ordem oficial, com o tempo do último Q
 * que o piloto disputou e a diferença para a pole (como a tabela da tela). */
export function timesRows(kind: 'quali' | 'practice', results: DriverResult[], laps: Lap[]): TimesRow[] {
  const ranking = rankingByBestLap(laps, results.map((r) => r.driver))
  const rank = new Map(ranking.map((r) => [r.driver, r]))
  const color = (d: string) => results.find((r) => r.driver === d)?.teamColor ?? '#8b8b97'
  if (kind === 'practice')
    return ranking
      .filter((r) => r.best)
      .map((r, i) => ({ pos: i + 1, driver: r.driver, color: color(r.driver), time: r.best!.lapTime, gap: r.gap, compound: r.best!.compound, laps: r.laps }))
  const sorted = [...results].filter((r) => r.position != null).sort((a, b) => a.position! - b.position!)
  const own = (r: DriverResult) => {
    const seg = reachedSegment(r)
    return seg === 3 ? r.q3 : seg === 2 ? r.q2 : r.q1
  }
  const pole = sorted.length ? own(sorted[0]) : null
  return sorted.map((r) => {
    const time = own(r)
    const x = rank.get(r.driver)
    return {
      pos: r.position!,
      driver: r.driver,
      color: r.teamColor ?? '#8b8b97',
      time,
      gap: time != null && pole != null ? Math.round((time - pole) * 1000) / 1000 : null,
      compound: x?.best?.compound ?? null,
      laps: x?.laps ?? 0,
    }
  })
}

// ---------- Melhores voltas e setores ----------

export interface SectorsRow {
  pos: number
  driver: string
  color: string
  best: number | null
  sectors: [number | null, number | null, number | null]
  ideal: number | null
}

export function sectorsData(results: DriverResult[], laps: Lap[]) {
  const ranking = rankingByBestLap(laps, results.map((r) => r.driver)).filter((r) => r.best)
  const color = (d: string) => results.find((r) => r.driver === d)?.teamColor ?? '#8b8b97'
  const sessionBest = sessionBestSectors(ranking)
  const rows: SectorsRow[] = ranking.map((r, i) => ({ pos: i + 1, driver: r.driver, color: color(r.driver), best: r.best!.lapTime, sectors: r.bestSectors, ideal: r.ideal }))
  const ideal = sessionBest.every((s) => s != null) ? Math.round((sessionBest[0]! + sessionBest[1]! + sessionBest[2]!) * 1000) / 1000 : null
  return { rows, sessionBest, ideal, fastest: rows[0]?.best ?? null }
}

// ---------- Duelo na melhor volta ----------

export interface DuelLine {
  key: string
  a: number | null
  b: number | null
  /** quem leva a linha (null = empate ou sem dado) */
  win: 'a' | 'b' | null
  kind: 'time' | 'sector' | 'speed' | 'count'
}

/** As mesmas linhas do cartão Duelo na melhor volta (treinos e classificação). */
export function duelLines(laps: Lap[], a: string, b: string): DuelLine[] {
  const [a1, a2, a3] = bestSectors(laps, a)
  const [b1, b2, b3] = bestSectors(laps, b)
  const count = (d: string) => laps.filter((l) => l.driver === d && l.lapTime != null).length
  const line = (key: string, va: number | null, vb: number | null, kind: DuelLine['kind'], higher = false): DuelLine => ({
    key,
    a: va,
    b: vb,
    win: winner(va, vb, higher),
    kind,
  })
  return [
    line(t('Melhor volta', 'Best lap'), bestLap(laps, a)?.lapTime ?? null, bestLap(laps, b)?.lapTime ?? null, 'time'),
    line('S1', a1, b1, 'sector'),
    line('S2', a2, b2, 'sector'),
    line('S3', a3, b3, 'sector'),
    line(t('Reta', 'Speed trap'), topSpeed(laps, a), topSpeed(laps, b), 'speed', true),
    line(t('Voltas', 'Laps'), count(a), count(b), 'count', true),
  ]
}

// ---------- Telemetria ----------

export interface StoryTrace {
  d: number[]
  length: number
  delta: number[] | null
  a: { speed: number[]; throttle: number[]; brake: number[]; gear: number[] }
  b: { speed: number[]; throttle: number[]; brake: number[]; gear: number[] } | null
}

/** A comparação do painel (um ponto a cada 5 m), reduzida para ~`points` pontos: o suficiente para
 * a imagem e leve para o SVG. */
export function storyTrace(c: Comparison, points = 700): StoryTrace {
  const step = Math.max(1, Math.ceil(c.d.length / points))
  const pick = <T,>(xs: T[]) => xs.filter((_, i) => i % step === 0 || i === xs.length - 1)
  const channels = (x: Comparison['a']) => ({ speed: pick(x.speed), throttle: pick(x.throttle), brake: pick(x.brake), gear: pick(x.gear) })
  return {
    d: pick(c.d),
    length: c.d[c.d.length - 1] ?? 0,
    delta: c.delta ? pick(c.delta) : null,
    a: channels(c.a),
    b: c.b ? channels(c.b) : null,
  }
}

/** Trechos com freio acionado, como pares [início, fim] de índices. */
export function brakeRuns(brake: number[]): [number, number][] {
  const runs: [number, number][] = []
  let start: number | null = null
  brake.forEach((v, i) => {
    if (v > 0.5 && start == null) start = i
    if ((v <= 0.5 || i === brake.length - 1) && start != null) {
      runs.push([start, v > 0.5 ? i : i - 1])
      start = null
    }
  })
  return runs
}

/** Números de curva que cabem sem encostar no anterior (`minGap` em pixels da imagem). */
export function cornerLabels(corners: Corner[], x: (d: number) => number, minGap = 34): { label: string; x: number; show: boolean }[] {
  let last = -Infinity
  return corners.map((c) => {
    const px = x(c.distance)
    const show = px - last >= minGap
    if (show) last = px
    return { label: `${c.number}${c.letter ?? ''}`, x: px, show }
  })
}
