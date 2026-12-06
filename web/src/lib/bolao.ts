// Bolão: tipos dos documentos do Firestore, regras de pontuação, capacetes e o estado do palpite.
// Tudo puro (sem Firebase), para testar; o acesso ao banco fica em bolaoStore.ts e a tela em
// views/BolaoView.tsx. A pontuação oficial é calculada pelo robô (pipeline/bolao.py) com as
// mesmas regras: mudou aqui, mude lá.
import { locale, t } from './i18n'

// ---------- documentos do Firestore ----------

export interface GridEntry {
  driver: string
  name: string
  team: string
  teamKey: string
  color: string
}

export interface TeamEntry {
  key: string
  name: string
  color: string
  drivers: string[]
}

export interface RaceResult {
  top10: string[]
  pole: string | null
  fl: string | null
  /** null: a sessão não trouxe as bandeiras (a pergunta não vale ponto para ninguém) */
  sc: boolean | null
  dnf: number
  teamPoints: Record<string, number>
  teamWinners: string[]
}

/** races/{id}: "2027-01" ou, nas rodadas de teste, "teste-2026-21". */
export interface Race {
  id: string
  season: string
  year: number
  round: number
  name: string
  locality: string | null
  country: string | null
  /** os palpites fecham aqui (início da classificação), em ms */
  lockAt: number
  raceAt: number
  test: boolean
  status: 'open' | 'scored'
  grid: GridEntry[]
  teams: TeamEntry[]
  result: RaceResult | null
}

/** races/{id}/picks/{uid} */
export interface Pick {
  top10: (string | null)[]
  sc: boolean | null
  /** 0, 1, 2 ou 3 (= 3 ou mais) */
  dnf: number | null
  pole: string | null
  fl: string | null
  team: string | null
}

export interface Profile {
  nick: string
  color: string
  photo: string | null
}

export type GotKey = 'podium' | 'order' | 'top10' | 'sc' | 'pole' | 'fl' | 'dnf' | 'team'

export interface PlayerRound {
  total: number
  got: Record<GotKey, number>
  order: boolean
  grid: boolean
  zebra: number
}

/** scores/{escopo}/rounds/{id} */
export interface RoundScore {
  id: string
  round: number
  name: string
  year: number
  result: RaceResult
  players: Record<string, PlayerRound>
  crowd: {
    winner?: [string, number][]
    pole?: [string, number][]
    team?: [string, number][]
    sc?: number
    podium?: number
  }
  count: number
  best: number
  max: number
}

export interface RankRow {
  uid: string
  nick: string
  color: string
  total: number
  podiums: number
  gps: number
  rank: number
  prev: number | null
  last: number | null
  rounds: Record<string, number>
  champ?: number
}

/** scores/{escopo}: ranking da temporada */
export interface SeasonTable {
  scope: string
  test: boolean
  roundsTotal: number
  rounds: { id: string; round: number; name: string; best: number; count: number }[]
  players: RankRow[]
  champ: { driver: string; team: string } | null
}

/** seasons/{escopo}: palpite de campeões */
export interface Season {
  season: string
  year: number
  test: boolean
  champLockAt: number
  grid: GridEntry[]
  teams: TeamEntry[]
  result: { driver: string; team: string; bonus: Record<string, number> } | null
}

export interface ChampPick {
  driver: string | null
  team: string | null
}

export type SpecialKey =
  | 'lenda'
  | 'podio'
  | 'pole'
  | 'presenca'
  | 'visionario'
  | 'grid'
  | 'zebra'
  | 'rodada'
  | 'embalado'
  | 'chefe'
  | 'veterano'

export interface CareerPlayer {
  pts: number
  seasons: { scope: string; label: string; pts: number; gps: number; of: number }[]
  got: Record<SpecialKey, number>
}

/** scores/career (ou career-teste) */
export interface Career {
  players: Record<string, CareerPlayer>
}

// ---------- regras ----------

export const RULES = {
  podiumExact: 10,
  podiumOther: 5,
  podiumOrder: 10,
  top10In: 2,
  top10Exact: 1,
  sc: 3,
  pole: 5,
  fl: 3,
  dnf: 3,
  team: 4,
} as const

export const MAX_PER_RACE =
  RULES.podiumExact * 3 +
  RULES.podiumOrder +
  (RULES.top10In + RULES.top10Exact) * 10 +
  RULES.sc +
  RULES.pole +
  RULES.fl +
  RULES.dnf +
  RULES.team

export const CHAMP_POINTS = 50
export const DNF_MAX = 3

/** Linhas do quadro "Quanto vale". */
export const ruleRows = (): [string, string][] => [
  [t('Posição exata no pódio', 'Exact podium position'), t(`${RULES.podiumExact} cada`, `${RULES.podiumExact} each`)],
  [t('No pódio, outra posição', 'On the podium, other position'), String(RULES.podiumOther)],
  [t('Pódio na ordem exata', 'Podium in exact order'), `+${RULES.podiumOrder}`],
  [t('Piloto certo entre os 10', 'Right driver in the top 10'), t(`${RULES.top10In} cada`, `${RULES.top10In} each`)],
  [t('… e na posição exata', '… in the exact position'), `+${RULES.top10Exact}`],
  [t('Safety car', 'Safety car'), String(RULES.sc)],
  [t('Pole position', 'Pole position'), String(RULES.pole)],
  [t('Volta mais rápida', 'Fastest lap'), String(RULES.fl)],
  [t('Abandonos', 'Retirements'), String(RULES.dnf)],
  [t('Equipe que mais pontua', 'Top-scoring team'), String(RULES.team)],
]

export interface ScoreRow {
  key: GotKey
  label: string
  got: number
  why: string
}

const dnfText = (n: number | null) => (n == null ? '—' : n >= DNF_MAX ? `${DNF_MAX}+` : String(n))
const yesNo = (v: boolean | null) => (v == null ? '—' : v ? t('sim', 'yes') : t('não', 'no'))

/** Pontos de um palpite, pergunta por pergunta (as mesmas regras do robô). */
export function scorePick(pick: Pick, result: RaceResult, teamName: (key: string) => string = (k) => k): { rows: ScoreRow[]; total: number } {
  const top = [...pick.top10.slice(0, 10), ...Array(Math.max(0, 10 - pick.top10.length)).fill(null)] as (string | null)[]
  const real = result.top10
  let podium = 0
  top.slice(0, 3).forEach((d, i) => {
    if (!d) return
    if (real[i] === d) podium += RULES.podiumExact
    else if (real.slice(0, 3).includes(d)) podium += RULES.podiumOther
  })
  const order = top.slice(0, 3).every((d, i) => d && real[i] === d)
  const inside = top.filter((d) => d && real.includes(d)).length
  const exact = top.filter((d, i) => d && real[i] === d).length
  const scHit = pick.sc != null && result.sc != null && pick.sc === result.sc
  const dnfHit = pick.dnf != null && Math.min(pick.dnf, DNF_MAX) === Math.min(result.dnf, DNF_MAX)
  const teamHit = !!pick.team && result.teamWinners.includes(pick.team)
  const best = result.teamWinners.length ? result.teamPoints[result.teamWinners[0]] : 0
  const you = t('você', 'you')
  const rows: ScoreRow[] = [
    { key: 'podium', label: t('Pódio', 'Podium'), got: podium, why: podium ? t('posições certas e pilotos no pódio', 'right positions and drivers on the podium') : t('nenhum acerto', 'no hits') },
    { key: 'order', label: t('Pódio na ordem exata', 'Podium in exact order'), got: order ? RULES.podiumOrder : 0, why: order ? t('acertou os 3 na ordem', 'all 3 in order') : t('ordem diferente', 'different order') },
    {
      key: 'top10',
      label: t('Entre os 10', 'Top 10'),
      got: inside * RULES.top10In + exact * RULES.top10Exact,
      why: t(`${inside} de 10 pilotos · ${exact} na posição exata`, `${inside} of 10 drivers · ${exact} in the exact position`),
    },
    { key: 'sc', label: t('Safety car', 'Safety car'), got: scHit ? RULES.sc : 0, why: `${you}: ${yesNo(pick.sc)} · ${t('teve', 'actual')}: ${yesNo(result.sc)}` },
    { key: 'pole', label: t('Pole position', 'Pole position'), got: pick.pole && pick.pole === result.pole ? RULES.pole : 0, why: `${you}: ${pick.pole ?? '—'} · ${t('foi', 'actual')}: ${result.pole ?? '—'}` },
    { key: 'fl', label: t('Volta mais rápida', 'Fastest lap'), got: pick.fl && pick.fl === result.fl ? RULES.fl : 0, why: `${you}: ${pick.fl ?? '—'} · ${t('foi', 'actual')}: ${result.fl ?? '—'}` },
    { key: 'dnf', label: t('Abandonos', 'Retirements'), got: dnfHit ? RULES.dnf : 0, why: `${you}: ${dnfText(pick.dnf)} · ${t('foram', 'actual')}: ${dnfText(result.dnf)}` },
    {
      key: 'team',
      label: t('Equipe que mais pontua', 'Top-scoring team'),
      got: teamHit ? RULES.team : 0,
      why: `${you}: ${pick.team ? teamName(pick.team) : '—'} · ${t('foi', 'actual')}: ${result.teamWinners.map(teamName).join(t(' e ', ' and '))} (${best} pts)`,
    },
  ]
  return { rows, total: rows.reduce((s, r) => s + r.got, 0) }
}

/** Pontos de uma posição do palpite (só pódio e top 10), para marcar acerto/erro na comparação. */
export function slotPoints(d: string, i: number, real: string[]): { pts: number; kind: 'hit' | 'near' | 'miss' } {
  const exact = real[i] === d
  const inside = real.includes(d)
  let pts = (inside ? RULES.top10In : 0) + (exact ? RULES.top10Exact : 0)
  if (i < 3) pts += exact ? RULES.podiumExact : real.slice(0, 3).includes(d) ? RULES.podiumOther : 0
  return { pts, kind: exact ? 'hit' : inside ? 'near' : 'miss' }
}

// ---------- capacetes ----------

export interface Tier {
  key: string
  name: string
  min: number
  color: string
}

export const TIERS: Tier[] = [
  { key: 'bronze', name: 'Bronze', min: 0, color: '#c98a52' },
  { key: 'prata', name: 'Prata', min: 400, color: '#c3cad2' },
  { key: 'ouro', name: 'Ouro', min: 900, color: '#f2c230' },
  { key: 'platina', name: 'Platina', min: 1500, color: '#bfe0ea' },
  { key: 'diamante', name: 'Diamante', min: 2200, color: '#47bdf5' },
  { key: 'prismatico', name: 'Prismático', min: 3000, color: '#b58cff' },
  { key: 'campeao', name: 'Campeão', min: 4000, color: '#e10600' },
]

const TIER_EN: Record<string, string> = {
  bronze: 'Bronze',
  prata: 'Silver',
  ouro: 'Gold',
  platina: 'Platinum',
  diamante: 'Diamond',
  prismatico: 'Prismatic',
  campeao: 'Champion',
}
export const tierName = (tier: Tier) => t(tier.name, TIER_EN[tier.key] ?? tier.name)

/** Nível pela pontuação da conta (soma das temporadas; nunca diminui). */
export const tierOf = (pts: number): Tier => TIERS.filter((x) => pts >= x.min).at(-1) ?? TIERS[0]
export const nextTier = (pts: number): Tier | null => TIERS.find((x) => x.min > pts) ?? null

export interface Special {
  key: SpecialKey
  name: string
  rule: string
  unit: string
  goal: number
  sub?: string
  feat?: boolean
}

export const SPECIAL_KEYS: SpecialKey[] = ['lenda', 'podio', 'pole', 'presenca', 'visionario', 'grid', 'zebra', 'rodada', 'embalado', 'chefe', 'veterano']

export const specials = (): Special[] => [
  {
    key: 'lenda',
    name: t('Lenda', 'Legend'),
    sub: t('Capacete dourado', 'Golden helmet'),
    rule: t('Acerte mais de 20 voltas mais rápidas.', 'Call more than 20 fastest laps.'),
    goal: 21,
    unit: t('voltas mais rápidas acertadas', 'fastest laps called'),
    feat: true,
  },
  { key: 'podio', name: t('Pódio perfeito', 'Perfect podium'), rule: t('Acerte os 3 do pódio na ordem exata.', 'Call the podium in the exact order.'), goal: 1, unit: t('pódio na ordem', 'podium in order') },
  { key: 'pole', name: t('Rei da pole', 'Pole king'), rule: t('Acerte 10 poles.', 'Call 10 poles.'), goal: 10, unit: 'poles' },
  {
    key: 'presenca',
    name: t('Presença total', 'Perfect attendance'),
    rule: t('Palpite em todos os GPs de uma temporada.', 'Pick every Grand Prix of a season.'),
    goal: 1,
    unit: t('temporada completa', 'full season'),
  },
  {
    key: 'visionario',
    name: t('Visionário', 'Visionary'),
    rule: t('Acerte o campeão de pilotos ou de construtores.', "Call the drivers' or constructors' champion."),
    goal: 1,
    unit: t('campeão', 'champion'),
  },
  {
    key: 'grid',
    name: t('Grid perfeito', 'Perfect grid'),
    rule: t('Acerte o top 10 inteiro na ordem exata. O mais raro de todos.', 'Call the whole top 10 in the exact order. The rarest of all.'),
    goal: 1,
    unit: t('top 10 na ordem', 'top 10 in order'),
  },
  {
    key: 'zebra',
    name: t('Zebra', 'Underdog'),
    rule: t('Acerte no pódio um piloto que menos de 10% da galera escolheu.', 'Put on the podium a driver fewer than 10% of players picked.'),
    goal: 3,
    unit: t('zebras no pódio', 'underdogs on the podium'),
  },
  {
    key: 'rodada',
    name: t('Dono da rodada', 'Round winner'),
    rule: t('Faça a maior pontuação da galera em um GP.', 'Top the scores in a Grand Prix.'),
    goal: 3,
    unit: t('GPs em 1º', 'GPs on top'),
  },
  {
    key: 'embalado',
    name: t('Embalado', 'On a roll'),
    rule: t('Faça 50 pts ou mais em 3 GPs seguidos.', 'Score 50+ points in 3 Grands Prix in a row.'),
    goal: 3,
    unit: t('GPs seguidos com 50+', 'GPs in a row with 50+'),
  },
  {
    key: 'chefe',
    name: t('Chefe de equipe', 'Team principal'),
    rule: t('Acerte 10 vezes a equipe que mais pontua.', 'Call the top-scoring team 10 times.'),
    goal: 10,
    unit: t('equipes acertadas', 'teams called'),
  },
  {
    key: 'veterano',
    name: t('Veterano', 'Veteran'),
    rule: t('Complete 3 temporadas com palpite em pelo menos 20 GPs cada.', 'Complete 3 seasons with picks in at least 20 Grands Prix each.'),
    goal: 3,
    unit: t('temporadas completas', 'full seasons'),
  },
]

const GOAL: Record<SpecialKey, number> = { lenda: 21, podio: 1, pole: 10, presenca: 1, visionario: 1, grid: 1, zebra: 3, rodada: 3, embalado: 3, chefe: 10, veterano: 3 }

/** Especiais já conquistados, na ordem da lista. */
export const earned = (got: Partial<Record<SpecialKey, number>> | undefined): SpecialKey[] =>
  got ? SPECIAL_KEYS.filter((k) => (got[k] ?? 0) >= GOAL[k]) : []

export const helmetUrl = (key: string) => `${import.meta.env.BASE_URL}bolao/${key}.webp`

// ---------- palpite ----------

export const emptyPick = (): Pick => ({ top10: Array(10).fill(null), sc: null, dnf: null, pole: null, fl: null, team: null })

/** Palpite lido do banco (campos que faltam viram vazios). */
export function normalizePick(raw: Partial<Pick> | null | undefined): Pick {
  const base = emptyPick()
  if (!raw) return base
  const top = Array.isArray(raw.top10) ? raw.top10.slice(0, 10) : []
  return {
    top10: base.top10.map((_, i) => (typeof top[i] === 'string' ? (top[i] as string) : null)),
    sc: typeof raw.sc === 'boolean' ? raw.sc : null,
    dnf: typeof raw.dnf === 'number' ? Math.min(raw.dnf, DNF_MAX) : null,
    pole: raw.pole ?? null,
    fl: raw.fl ?? null,
    team: raw.team ?? null,
  }
}

export const pickComplete = (p: Pick) => p.top10.every(Boolean)

/** Respostas dadas, de 15 (10 posições + 5 perguntas). */
export const pickFilled = (p: Pick) =>
  p.top10.filter(Boolean).length + [p.sc, p.dnf, p.pole, p.fl, p.team].filter((v) => v != null && v !== '').length

/**
 * Toque num piloto do grid: se já está no palpite, sai (e a vaga dele vira o alvo); senão entra
 * na vaga marcada ou na primeira vazia. Devolve null quando as 10 vagas estão cheias.
 */
export function toggleDriver(top10: (string | null)[], target: number | null, d: string): { top10: (string | null)[]; target: number | null } | null {
  const next = [...top10]
  const at = next.indexOf(d)
  if (at >= 0) {
    next[at] = null
    return { top10: next, target: at }
  }
  const i = target != null && !next[target] ? target : next.indexOf(null)
  if (i < 0) return null
  next[i] = d
  return { top10: next, target: null }
}

/** Troca a posição i com a de cima (-1) ou a de baixo (+1). */
export function moveSlot(top10: (string | null)[], i: number, dir: -1 | 1): (string | null)[] {
  const j = i + dir
  if (j < 0 || j >= top10.length) return top10
  const next = [...top10]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

// ---------- corrida da vez ----------

/**
 * Corrida mostrada no Palpite: a próxima ainda aberta (a que fecha primeiro); sem nenhuma aberta,
 * a última que fechou.
 */
export function currentRace(races: Race[], now: number): Race | null {
  const open = races.filter((r) => r.lockAt > now).sort((a, b) => a.lockAt - b.lockAt)
  if (open.length) return open[0]
  return [...races].sort((a, b) => b.lockAt - a.lockAt)[0] ?? null
}

/** "2d 04h 09m 07s" até o fechamento. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d}d ${pad(Math.floor(s / 3600) % 24)}h ${pad(Math.floor(s / 60) % 60)}m ${pad(s % 60)}s`
}

export const fmtWhen = (ms: number) =>
  new Date(ms).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export const fmtNum = (n: number) => n.toLocaleString(locale())

// ---------- perfil ----------

export const NICK = /^[A-Za-z0-9._]{3,20}$/
export const AVATAR_COLORS = ['#f5c400', '#00D7B6', '#ED1131', '#F47600', '#4781D7', '#6C98FF', '#34d399', '#c084fc']
export const AVATAR_PX = 256
export const PHOTO_MAX_MB = 5
/** limite das regras do Firestore para a foto (data URL) */
export const PHOTO_MAX_CHARS = 120000

/** Mensagem sobre o apelido digitado; null = válido no formato. */
export function nickProblem(v: string): string | null {
  if (!v) return t('3 a 20 caracteres: letras, números, ponto e _', '3 to 20 characters: letters, numbers, dot and _')
  if (v.length < 3) return t('Use pelo menos 3 caracteres.', 'Use at least 3 characters.')
  if (v.length > 20) return t('Use no máximo 20 caracteres.', 'Use at most 20 characters.')
  if (!NICK.test(v)) return t('Só letras sem acento, números, ponto e _.', 'Only unaccented letters, numbers, dot and _.')
  return null
}

/** Nome curto do GP ("Abu Dhabi Grand Prix" → "Abu Dhabi"). */
export const shortName = (name: string) => name.replace(/\s*Grand Prix$/i, '').replace(/^Grande Prêmio (d[aoe]s?\s)?/i, '')

/** Pilotos do grid pela sigla. */
export const gridMap = (grid: GridEntry[]): Record<string, GridEntry> => Object.fromEntries(grid.map((g) => [g.driver, g]))

/** Apelido sugerido a partir do nome da conta (sem acentos e espaços). */
export function suggestNick(name: string | null): string {
  const base = (name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
  return base && base.length >= 3 ? base.slice(0, 16) : ''
}

