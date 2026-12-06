// Tela H2H (head to head): confrontos entre companheiros de equipe, dois pilotos quaisquer ou
// duas equipes, a partir de data/{ano}/h2h.json. Só contam os GPs que os dois lados disputaram.
import type { ConstructorStanding, H2HFile, H2HQuali, H2HRace, H2HRound, Standings } from '../types/data'
import { t } from './i18n'

export type Side = 'a' | 'b'
export type { H2HMode } from './route'

const DNF = new Set(['Retired', 'Did not start', 'Disqualified', 'Did not finish'])
export const isDnf = (status: string | null | undefined) => status != null && DNF.has(status)

export function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((p, q) => p - q)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null)

// ---------- equipes ----------

/** Nome da equipe no FastF1 -> chave curta (arquivos de logotipo, links). */
const TEAM_KEY: Record<string, string> = {
  Mercedes: 'mercedes',
  Ferrari: 'ferrari',
  'Red Bull Racing': 'redbull',
  McLaren: 'mclaren',
  'Racing Bulls': 'racingbulls',
  RB: 'racingbulls',
  Alpine: 'alpine',
  'Haas F1 Team': 'haas',
  Audi: 'audi',
  'Kick Sauber': 'audi',
  Williams: 'williams',
  'Aston Martin': 'astonmartin',
  Cadillac: 'cadillac',
}
/** constructorId do Jolpica -> mesma chave. */
const JOLPICA_KEY: Record<string, string> = { red_bull: 'redbull', rb: 'racingbulls', aston_martin: 'astonmartin', sauber: 'audi' }
const TEAM_SHORT: Record<string, string> = { 'Red Bull Racing': 'Red Bull', 'Haas F1 Team': 'Haas' }
/** Sigla do emblema usado quando falta o logotipo. */
const TEAM_CODE: Record<string, string> = {
  mercedes: 'MER',
  ferrari: 'FER',
  redbull: 'RBR',
  mclaren: 'MCL',
  racingbulls: 'RCB',
  alpine: 'ALP',
  haas: 'HAA',
  audi: 'AUD',
  williams: 'WIL',
  astonmartin: 'AMR',
  cadillac: 'CAD',
}
/** Logotipos preparados por pipeline/prepare_images.py em web/public/teams/. */
const TEAM_LOGO: Record<string, string> = {
  mercedes: 'mercedes.webp',
  ferrari: 'ferrari.webp',
  redbull: 'redbull.webp',
  mclaren: 'mclaren.webp',
  racingbulls: 'racingbulls.webp',
  alpine: 'alpine.webp',
  haas: 'haas.webp',
  audi: 'audi.webp',
  williams: 'williams.webp',
  astonmartin: 'astonmartin.webp',
  cadillac: 'cadillac.webp',
}

export const teamKey = (team: string) => TEAM_KEY[team] ?? team.toLowerCase().replace(/[^a-z0-9]+/g, '')
export const teamShort = (team: string) => TEAM_SHORT[team] ?? team
export const teamCode = (team: string) => TEAM_CODE[teamKey(team)] ?? team.slice(0, 3).toUpperCase()
export const constructorKey = (c: ConstructorStanding) => JOLPICA_KEY[c.constructorId] ?? c.constructorId

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
export const teamLogoUrl = (team: string): string | null => {
  const file = TEAM_LOGO[teamKey(team)]
  return file ? asset(`teams/${file}`) : null
}
/** Foto do piloto (web/public/drivers/{SIGLA}.avif); quem não tem foto cai no erro do <img>. */
export const driverPhotoUrl = (code: string) => asset(`drivers/${code}.avif`)

export interface DriverInfo {
  team: string
  color: string
  name: string
  number: string | null
}

type Entrant = Pick<H2HRace, 'team' | 'teamColor' | 'name' | 'number'>

/** Quem disputou a rodada, com equipe, cor, nome e número: da corrida ou, no fim de semana em
 * andamento (ainda sem corrida), da classificação. */
export function entrants(r: H2HRound): Record<string, Entrant> {
  const out: Record<string, Entrant> = {}
  for (const [d, q] of Object.entries(r.quali))
    if (q.team) out[d] = { team: q.team, teamColor: q.teamColor ?? null, name: q.name ?? null, number: q.number ?? null }
  for (const [d, x] of Object.entries(r.race)) out[d] = x
  return out
}

/** A corrida da rodada já foi exportada. */
export const raced = (r: H2HRound) => Object.keys(r.race).length > 0

/** Equipe, cor, nome e número de cada piloto na última rodada em que apareceu. */
export function lastSeen(file: H2HFile): Record<string, DriverInfo> {
  const out: Record<string, DriverInfo> = {}
  for (const r of file.rounds)
    for (const [d, x] of Object.entries(entrants(r)))
      out[d] = { team: x.team ?? '?', color: x.teamColor ?? '#8b8b97', name: x.name ?? d, number: x.number }
  return out
}

/** Cor de cada equipe (a da última rodada). */
export function teamColors(file: H2HFile): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of file.rounds) for (const x of Object.values(entrants(r))) if (x.team && x.teamColor) out[x.team] = x.teamColor
  return out
}

/** Equipes da temporada, na ordem do campeonato de construtores (as sem posição vão para o fim). */
export function teamsInOrder(file: H2HFile, constructors: ConstructorStanding[] = []): string[] {
  const teams = [...new Set(file.rounds.flatMap((r) => Object.values(entrants(r)).map((x) => x.team).filter((t): t is string => !!t)))]
  const pos = new Map(constructors.map((c) => [constructorKey(c), c.position ?? 99]))
  return teams.sort((x, y) => (pos.get(teamKey(x)) ?? 99) - (pos.get(teamKey(y)) ?? 99) || x.localeCompare(y))
}

export const constructorOf = (team: string, constructors: ConstructorStanding[] = []) =>
  constructors.find((c) => constructorKey(c) === teamKey(team)) ?? null

const driversOf = (r: H2HRound, team: string) => {
  const all = entrants(r)
  return Object.keys(all).filter((d) => all[d].team === team)
}

export interface Pair {
  a: string
  b: string
  /** GPs em que os dois foram companheiros */
  rounds: number
}

/** Duplas de companheiros de uma equipe na temporada (a mais frequente primeiro). Em cada dupla, o
 * piloto com mais pontos no campeonato fica no lado A. */
export function pairsOf(file: H2HFile, team: string, points: Record<string, number> = {}): Pair[] {
  const pairs = new Map<string, Pair>()
  for (const r of file.rounds) {
    const ds = driversOf(r, team)
    if (ds.length !== 2) continue
    ds.sort((x, y) => (points[y] ?? 0) - (points[x] ?? 0) || x.localeCompare(y))
    const key = ds.join('-')
    const p = pairs.get(key) ?? { a: ds[0], b: ds[1], rounds: 0 }
    p.rounds++
    pairs.set(key, p)
  }
  return [...pairs.values()].sort((x, y) => y.rounds - x.rounds)
}

// ---------- pontos ----------

/** Pontos de cada piloto em cada rodada (corrida + sprint), a partir do acumulado do Jolpica. */
export function pointsByRound(standings: Standings | null): Record<string, Record<number, number>> {
  const out: Record<string, Record<number, number>> = {}
  const h = standings?.history
  if (!h) return out
  for (const [d, arr] of Object.entries(h.points)) {
    out[d] = {}
    h.rounds.forEach((rnd, i) => (out[d][rnd] = arr[i] - (i ? arr[i - 1] : 0)))
  }
  return out
}

/** Pontos do piloto na rodada (corrida + sprint): os do campeonato quando o Jolpica já fechou a
 * rodada; antes disso, os dos resultados exportados (que sobem junto com a sessão). */
export function roundPoints(r: H2HRound, driver: string, pts: Record<string, Record<number, number>> = {}): number {
  return pts[driver]?.[r.round] ?? (r.race[driver]?.points ?? 0) + (r.sprint?.[driver]?.points ?? 0)
}

// ---------- confronto entre pilotos ----------

export interface QualiGap {
  /** segundos; negativo = lado A mais rápido */
  gap: number
  /** último Q que os dois disputaram */
  seg: 'Q1' | 'Q2' | 'Q3'
}

export function qualiGap(qa: H2HQuali, qb: H2HQuali): QualiGap | null {
  for (const seg of ['q3', 'q2', 'q1'] as const) {
    const x = qa[seg]
    const y = qb[seg]
    if (x != null && y != null) return { gap: Math.round((x - y) * 1000) / 1000, seg: seg.toUpperCase() as QualiGap['seg'] }
  }
  return null
}

export interface DriverRow {
  round: number
  eventName: string
  /** a corrida já aconteceu (no fim de semana em andamento, só a classificação conta) */
  raced: boolean
  ra: H2HRace | null
  rb: H2HRace | null
  qa: H2HQuali | null
  qb: H2HQuali | null
  /** quem largou na frente / terminou na frente */
  q: Side | null
  r: Side | null
  qgap: QualiGap | null
  dnfA: boolean
  dnfB: boolean
  /** ritmo de corrida, s/volta; negativo = A mais rápido */
  pace: number | null
  ptsA: number
  ptsB: number
}

export interface Stat {
  key: string
  sub?: string
  a: number | null
  b: number | null
  /** menor é melhor (posição média, abandonos) */
  lower?: boolean
  format?: 'int' | 'dec1' | 'signed1'
}

export interface DriverDuel {
  rows: DriverRow[]
  stats: Stat[]
  qgap: number | null
  qgapN: number
  pace: number | null
  paceN: number
}

const ahead = (pa: number | null, pb: number | null): Side | null => {
  if (pa == null && pb == null) return null
  if (pa == null) return 'b'
  if (pb == null) return 'a'
  return pa < pb ? 'a' : pa > pb ? 'b' : null
}
const diff = (x: number | undefined, y: number | undefined) => (x != null && y != null ? Math.round((x - y) * 1000) / 1000 : null)

export function driverDuel(file: H2HFile, a: string, b: string, pts: Record<string, Record<number, number>> = {}): DriverDuel {
  const rows: DriverRow[] = []
  for (const r of file.rounds) {
    const ra = r.race[a] ?? null
    const rb = r.race[b] ?? null
    const qa = r.quali[a] ?? null
    const qb = r.quali[b] ?? null
    const both = !!(ra && rb)
    // sem corrida ainda, a rodada entra se os dois disputaram a classificação
    if (!both && (raced(r) || !qa || !qb)) continue
    rows.push({
      round: r.round,
      eventName: r.eventName,
      raced: both,
      ra,
      rb,
      qa,
      qb,
      q: qa && qb ? ahead(qa.pos, qb.pos) : null,
      r: ra && rb ? ahead(ra.pos, rb.pos) : null,
      qgap: qa && qb ? qualiGap(qa, qb) : null,
      dnfA: !!ra && isDnf(ra.status),
      dnfB: !!rb && isDnf(rb.status),
      pace: diff(r.pace[a], r.pace[b]),
      ptsA: roundPoints(r, a, pts),
      ptsB: roundPoints(r, b, pts),
    })
  }
  const count = (f: (x: DriverRow) => boolean) => rows.filter(f).length
  const sum = (f: (x: DriverRow) => number) => rows.reduce((t, x) => t + f(x), 0)
  const racedRows = rows.filter((x) => x.raced)
  const finishes = (s: Side) =>
    racedRows.filter((x) => !(s === 'a' ? x.dnfA : x.dnfB)).map((x) => (s === 'a' ? x.ra : x.rb)?.pos).filter((p): p is number => p != null)
  const grids = (s: Side) => rows.map((x) => (s === 'a' ? x.qa : x.qb)?.pos).filter((p): p is number => p != null)
  const gained = (s: Side) =>
    racedRows
      .filter((x) => !(s === 'a' ? x.dnfA : x.dnfB))
      .map((x) => (s === 'a' ? x.ra : x.rb))
      .filter((y): y is H2HRace => y != null && y.grid != null && y.grid > 0 && y.pos != null)
      .map((y) => y.grid! - y.pos!)
  const finished = (y: H2HRace | null): y is H2HRace => y != null && !isDnf(y.status)
  const gaps = rows.map((x) => x.qgap?.gap).filter((g): g is number => g != null)
  const paces = rows.map((x) => x.pace).filter((p): p is number => p != null)
  return {
    rows,
    stats: [
      { key: t('Classificação', 'Qualifying'), sub: t('quem largou na frente', 'who started ahead'), a: count((x) => x.q === 'a'), b: count((x) => x.q === 'b') },
      { key: t('Corrida', 'Race'), sub: t('quem terminou na frente', 'who finished ahead'), a: count((x) => x.r === 'a'), b: count((x) => x.r === 'b') },
      { key: t('Pontos', 'Points'), sub: t('com sprints', 'incl. sprints'), a: sum((x) => x.ptsA), b: sum((x) => x.ptsB) },
      { key: t('Vitórias', 'Wins'), a: count((x) => finished(x.ra) && x.ra.pos === 1), b: count((x) => finished(x.rb) && x.rb.pos === 1) },
      { key: t('Pódios', 'Podiums'), a: count((x) => finished(x.ra) && (x.ra.pos ?? 99) <= 3), b: count((x) => finished(x.rb) && (x.rb.pos ?? 99) <= 3) },
      { key: 'Poles', a: count((x) => x.qa?.pos === 1), b: count((x) => x.qb?.pos === 1) },
      { key: t('Posição média no grid', 'Average grid position'), a: mean(grids('a')), b: mean(grids('b')), lower: true, format: 'dec1' },
      { key: t('Chegada média', 'Average finish'), sub: t('sem abandonos', 'excl. retirements'), a: mean(finishes('a')), b: mean(finishes('b')), lower: true, format: 'dec1' },
      { key: t('Posições ganhas', 'Positions gained'), sub: t('média por corrida', 'average per race'), a: mean(gained('a')), b: mean(gained('b')), format: 'signed1' },
      { key: t('Abandonos', 'Retirements'), a: count((x) => x.dnfA), b: count((x) => x.dnfB), lower: true },
    ],
    qgap: median(gaps),
    qgapN: gaps.length,
    pace: median(paces),
    paceN: paces.length,
  }
}

// ---------- confronto entre equipes ----------

export interface TeamRound {
  drivers: string[]
  /** a corrida já aconteceu */
  raced: boolean
  bestQ: number | null
  bestR: number | null
  points: number
  /** os dois carros nos pontos */
  both: boolean
  dnf: number
  podiums: number
  win: boolean
  pole: boolean
  /** ritmo do carro mais rápido da equipe */
  pace: number | null
}

export function teamRound(r: H2HRound, team: string, pts: Record<string, Record<number, number>> = {}): TeamRound | null {
  const ds = driversOf(r, team)
  if (!ds.length) return null
  const qs = ds.map((d) => r.quali[d]?.pos).filter((p): p is number => p != null)
  const rs = ds.map((d) => r.race[d]?.pos).filter((p): p is number => p != null)
  const paces = ds.map((d) => r.pace[d]).filter((p): p is number => p != null)
  const finished = (d: string) => !!r.race[d] && !isDnf(r.race[d].status)
  return {
    drivers: ds,
    raced: raced(r),
    bestQ: qs.length ? Math.min(...qs) : null,
    bestR: rs.length ? Math.min(...rs) : null,
    points: ds.reduce((t, d) => t + roundPoints(r, d, pts), 0),
    both: raced(r) && ds.length >= 2 && ds.every((d) => (r.race[d]?.points ?? 0) > 0),
    dnf: ds.filter((d) => r.race[d] && isDnf(r.race[d].status)).length,
    podiums: ds.filter((d) => finished(d) && (r.race[d].pos ?? 99) <= 3).length,
    win: ds.some((d) => finished(d) && r.race[d].pos === 1),
    pole: ds.some((d) => r.quali[d]?.pos === 1),
    pace: paces.length ? Math.min(...paces) : null,
  }
}

export interface TeamRow {
  round: number
  eventName: string
  /** a corrida já aconteceu */
  raced: boolean
  ta: TeamRound
  tb: TeamRound
  q: Side | null
  r: Side | null
  /** posições de vantagem do melhor carro no grid; negativo = A à frente */
  grid: number | null
  pace: number | null
  ptsA: number
  ptsB: number
}

export interface TeamDuel {
  rows: TeamRow[]
  stats: Stat[]
  grid: number | null
  pace: number | null
  paceN: number
}

export function teamDuel(file: H2HFile, A: string, B: string, pts: Record<string, Record<number, number>> = {}): TeamDuel {
  const rows: TeamRow[] = []
  for (const r of file.rounds) {
    const ta = teamRound(r, A, pts)
    const tb = teamRound(r, B, pts)
    if (!ta || !tb) continue
    rows.push({
      round: r.round,
      eventName: r.eventName,
      raced: ta.raced,
      ta,
      tb,
      q: ta.bestQ != null && tb.bestQ != null ? ahead(ta.bestQ, tb.bestQ) : null,
      r: ahead(ta.bestR, tb.bestR),
      grid: ta.bestQ != null && tb.bestQ != null ? ta.bestQ - tb.bestQ : null,
      pace: ta.pace != null && tb.pace != null ? Math.round((ta.pace - tb.pace) * 1000) / 1000 : null,
      ptsA: ta.points,
      ptsB: tb.points,
    })
  }
  const count = (f: (x: TeamRow) => boolean) => rows.filter(f).length
  const sum = (f: (x: TeamRow) => number) => rows.reduce((t, x) => t + f(x), 0)
  const grids = rows.map((x) => x.grid).filter((g): g is number => g != null)
  const paces = rows.map((x) => x.pace).filter((p): p is number => p != null)
  return {
    rows,
    stats: [
      { key: t('Classificação', 'Qualifying'), sub: t('melhor carro no grid', 'best car on the grid'), a: count((x) => x.q === 'a'), b: count((x) => x.q === 'b') },
      { key: t('Corrida', 'Race'), sub: t('melhor carro na chegada', 'best car at the finish'), a: count((x) => x.r === 'a'), b: count((x) => x.r === 'b') },
      { key: t('Pontos', 'Points'), sub: t('com sprints', 'incl. sprints'), a: sum((x) => x.ptsA), b: sum((x) => x.ptsB) },
      { key: t('Vitórias', 'Wins'), a: count((x) => x.ta.win), b: count((x) => x.tb.win) },
      { key: t('Pódios', 'Podiums'), a: sum((x) => x.ta.podiums), b: sum((x) => x.tb.podiums) },
      { key: 'Poles', a: count((x) => x.ta.pole), b: count((x) => x.tb.pole) },
      {
        key: t('Melhor posição média no grid', 'Best average grid position'),
        a: mean(rows.map((x) => x.ta.bestQ).filter((p): p is number => p != null)),
        b: mean(rows.map((x) => x.tb.bestQ).filter((p): p is number => p != null)),
        lower: true,
        format: 'dec1',
      },
      { key: t('Os dois carros nos pontos', 'Both cars in the points'), a: count((x) => x.ta.both), b: count((x) => x.tb.both) },
      { key: t('Abandonos', 'Retirements'), a: sum((x) => x.ta.dnf), b: sum((x) => x.tb.dnf), lower: true },
    ],
    grid: mean(grids),
    pace: median(paces),
    paceN: paces.length,
  }
}

/** Quem leva a melhor num número do placar (null = empate ou sem dado). */
export function better(s: Stat): Side | null {
  if (s.a == null || s.b == null || s.a === s.b) return null
  return (s.lower ? s.a < s.b : s.a > s.b) ? 'a' : 'b'
}

/** Fração da barra do placar que fica com o lado A (0 a 1). */
export function tugShare(s: Stat): number {
  let a = s.a ?? 0
  let b = s.b ?? 0
  if (s.format === 'signed1') {
    // posições ganhas podem ser negativas: desloca os dois para o positivo
    const shift = Math.max(0, -Math.min(a, b)) + 1
    a += shift
    b += shift
  }
  if (s.lower) [a, b] = [b, a]
  const t = Math.abs(a) + Math.abs(b)
  return t ? Math.abs(a) / t : 0.5
}

// ---------- cores dos dois lados ----------
// Cada lado usa a cor da equipe. Se as duas cores ficarem difíceis de separar (companheiros de
// equipe, Ferrari x Audi...), o lado B fica amarelo, como a câmera do 2º piloto na TV; branco quando
// a própria cor da equipe já é parecida com amarelo (McLaren). "Difícil" = distância OKLab (×100)
// < 15 para visão normal ou < 8 simulando daltonismo (protan/deutan, Machado 2009).

export const PARTNER = '#f5c400'
export const PARTNER_ALT = '#ececf0'

const toLin = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
const CVD = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
}
function oklab([r, g, b]: number[]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** Distância OKLab ×100 entre duas cores, com visão normal ou simulando daltonismo. */
export function deltaE(h1: string, h2: string, kind?: keyof typeof CVD): number {
  const sim = (h: string) => {
    const v = toLin(h)
    if (!kind) return v
    return CVD[kind].map((row) => Math.max(0, Math.min(1, row[0] * v[0] + row[1] * v[1] + row[2] * v[2])))
  }
  const a = oklab(sim(h1))
  const b = oklab(sim(h2))
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

const cvdDelta = (a: string, b: string) => Math.min(deltaE(a, b, 'protan'), deltaE(a, b, 'deutan'))
const HEX = /^#[0-9a-f]{6}$/i
export const tooClose = (a: string, b: string) => deltaE(a, b) < 15 || cvdDelta(a, b) < 8
const partnerFor = (a: string) => (deltaE(a, PARTNER) >= 20 && cvdDelta(a, PARTNER) >= 12 ? PARTNER : PARTNER_ALT)

/** Cores dos lados A e B. */
export function sideColors(ca: string, cb: string): [string, string] {
  if (!HEX.test(ca) || !HEX.test(cb)) return [ca, cb]
  return [ca, tooClose(ca, cb) ? partnerFor(ca) : cb]
}

/** Tinta (preta ou branca) de maior contraste sobre uma cor. */
export function inkOn(hex: string): string {
  if (!HEX.test(hex)) return '#ffffff'
  const L = toLin(hex).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0)
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0a0a0c' : '#ffffff'
}

// ---------- escala dos gráficos ----------

/** Topo da escala simétrica de um gráfico de barras divergentes: segue o GP típico (percentil 90),
 * para um GP fora da curva não achatar os outros; o que passar é cortado e marcado. */
export function divergingTop(values: number[], cap: number, integer = false): { top: number; step: number } {
  const abs = values.map(Math.abs).sort((p, q) => p - q)
  if (!abs.length) return { top: 1, step: 0.5 }
  const robust = abs[Math.max(0, Math.ceil(abs.length * 0.9) - 1)]
  const max = Math.min(cap, Math.max(integer ? 1 : 0.1, robust * 1.25))
  const step = integer ? (max > 10 ? 5 : max > 4 ? 2 : 1) : max > 1 ? 0.5 : max > 0.5 ? 0.25 : max > 0.2 ? 0.1 : 0.05
  return { top: Math.round(Math.ceil(max / step - 1e-9) * step * 1000) / 1000, step }
}
