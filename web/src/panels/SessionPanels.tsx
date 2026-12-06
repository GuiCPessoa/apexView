// Blocos da tela Sessões em grade (a mesma linguagem do Ao vivo, para sessões já terminadas):
// A sessão · B/C pilotos em foco · F duelo · G destaques.
import { useMemo, type ReactNode } from 'react'
import SessionPicker from '../components/SessionPicker'
import { DuelStory } from '../components/Story'
import { ShareStory } from '../components/StoryShare'
import { formatGap, formatLapTime, formatPoints } from '../lib/data'
import { winner } from '../lib/duel'
import { pitStops, totalLaps } from '../lib/race'
import { SESSION_LABEL, rankingByBestLap, type RankingRow } from '../lib/session'
import {
  bestLap,
  bestSectors,
  cleanPace,
  compoundsUsed,
  duelSeries,
  finishes,
  isClassified,
  lapsLed,
  pitSummary,
  topSpeed,
  type Finish,
} from '../lib/sessionSummary'
import { duelLines, storyFile } from '../lib/stories'
import { fastestLap } from '../lib/telemetry'
import type { DataIndex, DriverResult, Lap, SessionIndexEntry, SessionMeta } from '../types/data'
import { Box, DuelSpark } from './LivePanels'
import { TyreBadge } from './ResultsPanels'
import { locale, t } from '../lib/i18n'

export type SessionKind = 'race' | 'quali' | 'practice'

export function sessionKind(meta: SessionMeta): SessionKind {
  if (meta.session === 'R' || meta.session === 'S') return 'race'
  if (meta.session === 'Q' || meta.session === 'SQ') return 'quali'
  return 'practice'
}

/** Dados por piloto calculados uma vez para os cartões e o duelo. */
export interface SessionFacts {
  kind: SessionKind
  results: DriverResult[]
  laps: Lap[]
  by: Map<string, DriverResult>
  finish: Map<string, Finish>
  ranking: RankingRow[]
}

export function useSessionFacts(meta: SessionMeta, results: DriverResult[], laps: Lap[]): SessionFacts {
  return useMemo(() => {
    const kind = sessionKind(meta)
    return {
      kind,
      results,
      laps,
      by: new Map(results.map((r) => [r.driver, r])),
      finish: kind === 'race' ? finishes(laps, results) : new Map(),
      ranking: rankingByBestLap(laps, results.map((r) => r.driver)),
    }
  }, [meta, results, laps])
}

const lastName = (r: DriverResult | undefined, driver: string) => (r?.fullName ?? driver).split(' ').slice(-1)[0]
const s3 = (v: number) => v.toFixed(3)

// ---------- A · sessão ----------

export function SessionBox({ meta, index, entry, laps }: { meta: SessionMeta; index: DataIndex; entry: SessionIndexEntry; laps: Lap[] }) {
  const n = sessionKind(meta) === 'race' ? totalLaps(laps) : 0
  return (
    <section className="lv-box ss-ses">
      <SessionPicker index={index} current={entry} />
      <span className="kicker">
        {t('Rodada', 'Round')} {meta.round} · {SESSION_LABEL[meta.session] ?? meta.sessionName}
      </span>
      <h1>{meta.eventName}</h1>
      <p className="muted">
        {meta.location}, {meta.country}
        {meta.sessionDate && ` · ${new Date(meta.sessionDate).toLocaleDateString(locale())}`}
        {n > 0 && ` · ${t(`${n} voltas`, `${n} laps`)}`}
      </p>
    </section>
  )
}

// ---------- B, C · pilotos em foco ----------

function Kv({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div>
      <span className="lbl">{k}</span>
      <b>{children}</b>
    </div>
  )
}

function Tyres({ list }: { list: string[] }) {
  if (list.length === 0) return <>—</>
  return (
    <span className="ss-tyres">
      {list.map((c, i) => (
        <TyreBadge key={i} compound={c} />
      ))}
    </span>
  )
}

export function SessionDriverCard({
  driver,
  slot,
  color,
  facts,
}: {
  driver: string | null
  slot: 'A' | 'B'
  color: string
  facts: SessionFacts
}) {
  const area = slot === 'A' ? 'ss-drv-a' : 'ss-drv-b'
  if (!driver) {
    return (
      <Box title={`${t('Piloto', 'Driver')} ${slot}`} className={`lv-drv ${area}`}>
        <p className="muted">{t('Clique num piloto no resultado, no mapa ou nos gráficos.', 'Click a driver in the results, on the map or in the charts.')}</p>
      </Box>
    )
  }
  const { kind, laps, by, finish, ranking } = facts
  const r = by.get(driver)
  const rank = ranking.findIndex((x) => x.driver === driver)
  const row = ranking[rank]
  const best = bestLap(laps, driver)

  let pos: ReactNode
  let sub: ReactNode = null
  let kv: ReactNode
  if (kind === 'race') {
    const classified = r != null && isClassified(r)
    pos = classified ? `P${r!.position}` : <span className="drv-out">{t('Abandono', 'Retired')}</span>
    const grid = r?.gridPosition
    const gained = classified && grid ? grid - r!.position! : null
    sub =
      grid === 0 ? (
        t('largou do pit', 'started from the pit lane')
      ) : grid ? (
        <>
          {t('largou', 'started')} P{grid}{' '}
          {gained != null && (
            <span className={gained > 0 ? 'up' : gained < 0 ? 'down' : ''}>
              {gained > 0 ? `▲${gained}` : gained < 0 ? `▼${-gained}` : '='}
            </span>
          )}
        </>
      ) : null
    kv = (
      <>
        <Kv k={t('Chegada', 'Finish')}>
          <span className="mono">{finish.get(driver)?.label ?? '—'}</span>
        </Kv>
        <Kv k={t('Melhor', 'Best')}>
          <span className="mono">{formatLapTime(best?.lapTime ?? null)}</span>
        </Kv>
        <Kv k={t('Liderou', 'Led')}>
          {lapsLed(laps, driver)} {t('v', 'laps')}
        </Kv>
        <Kv k={t('Pneus', 'Tyres')}>
          <Tyres list={compoundsUsed(laps, driver)} />
        </Kv>
        <Kv k={t('Ritmo', 'Pace')}>
          <span className="mono">{formatLapTime(cleanPace(laps, driver))}</span>
        </Kv>
        <Kv k={t('Pontos', 'Points')}>{r?.points ? `+${formatPoints(r.points)}` : '0'}</Kv>
      </>
    )
  } else if (kind === 'quali') {
    pos = r?.position ? `P${r.position}` : '—'
    const time = (x: DriverResult | undefined) => (x ? (x.q3 ?? x.q2 ?? x.q1 ?? null) : null)
    const pole = facts.results.find((x) => x.position === 1)
    const gap = r && pole && r !== pole && time(r) != null && time(pole) != null ? time(r)! - time(pole)! : null
    sub = r?.position === 1 ? 'pole position' : gap != null ? `${formatGap(gap)} ${t('da pole', 'to pole')}` : null
    kv = (
      <>
        <Kv k="Q1">
          <span className="mono">{formatLapTime(r?.q1 ?? null)}</span>
        </Kv>
        <Kv k="Q2">
          <span className="mono">{formatLapTime(r?.q2 ?? null)}</span>
        </Kv>
        <Kv k="Q3">
          <span className="mono">{formatLapTime(r?.q3 ?? null)}</span>
        </Kv>
        <Kv k="Ideal">
          <span className="mono">{formatLapTime(row?.ideal ?? null)}</span>
        </Kv>
        <Kv k={t('Reta', 'Speed trap')}>{topSpeed(laps, driver) ?? '—'}</Kv>
        <Kv k={t('Voltas', 'Laps')}>{row?.laps ?? 0}</Kv>
      </>
    )
  } else {
    pos = rank >= 0 && row?.best ? `P${rank + 1}` : '—'
    sub = rank === 0 ? t('mais rápido', 'fastest') : row?.gap != null ? `${formatGap(row.gap)} ${t('do 1º', 'to P1')}` : null
    kv = (
      <>
        <Kv k={t('Melhor', 'Best')}>
          <span className="mono">{formatLapTime(best?.lapTime ?? null)}</span>
        </Kv>
        <Kv k="Ideal">
          <span className="mono">{formatLapTime(row?.ideal ?? null)}</span>
        </Kv>
        <Kv k={t('Voltas', 'Laps')}>{row?.laps ?? 0}</Kv>
        <Kv k={t('Pneus', 'Tyres')}>
          <Tyres list={compoundsUsed(laps, driver)} />
        </Kv>
        <Kv k={t('Ritmo', 'Pace')}>
          <span className="mono">{formatLapTime(cleanPace(laps, driver))}</span>
        </Kv>
        <Kv k={t('Reta', 'Speed trap')}>{topSpeed(laps, driver) ?? '—'}</Kv>
      </>
    )
  }

  return (
    <section className={`lv-box lv-drv ${area}`} style={{ borderTopColor: color }}>
      <div className="drv-top">
        <div className="drv-id">
          <div className="drv-name" style={{ color }}>
            {lastName(r, driver)}
          </div>
          <div className="drv-team">
            {r?.number ? `#${r.number} · ` : ''}
            {r?.team ?? ''}
          </div>
        </div>
        <div className="ss-pos">
          <div className="drv-pos">
            <span className="drv-slot" style={{ background: color }}>
              {slot}
            </span>
            {pos}
          </div>
          {sub && <small>{sub}</small>}
        </div>
      </div>
      <div className="drv-kv ss-kv">{kv}</div>
    </section>
  )
}

// ---------- F · duelo ----------

export function SessionDuel({
  meta,
  a,
  b,
  colors,
  facts,
}: {
  meta: SessionMeta
  a: string | null
  b: string | null
  colors: [string, string]
  facts: SessionFacts
}) {
  const { kind, laps, by } = facts
  const isRace = kind === 'race'
  const series = useMemo(() => (isRace && a && b ? duelSeries(laps, a, b) : []), [isRace, laps, a, b])
  const title = isRace ? t('Duelo na corrida', 'Race duel') : t('Duelo na melhor volta', 'Best lap duel')
  if (!a || !b) {
    return (
      <Box title={title} className="ss-duel" id="duel" help="ultrapassagem">
        <p className="muted">{t('Escolha dois pilotos para comparar.', 'Pick two drivers to compare.')}</p>
      </Box>
    )
  }
  const [ca, cb] = colors
  const bestA = bestLap(laps, a)
  const bestB = bestLap(laps, b)
  const last = series[series.length - 1]
  const gap = isRace ? (last?.[1] ?? null) : bestA?.lapTime != null && bestB?.lapTime != null ? bestB.lapTime - bestA.lapTime : null
  const ahead = gap == null ? null : gap >= 0 ? a : b
  const aheadLaps = isRace && ahead ? series.filter(([, v]) => (ahead === a ? v > 0 : v < 0)).length : 0
  const total = totalLaps(laps)

  const row = (k: string, va: number | null | undefined, vb: number | null | undefined, fmt: (v: number) => string, higher = false) => {
    const w = winner(va, vb, higher)
    return (
      <tr key={k}>
        <td className={w === 'a' ? 'win' : 'muted'} style={w === 'a' ? { color: ca } : undefined}>
          {va == null ? '—' : fmt(va)}
        </td>
        <td className="k">{k}</td>
        <td className={w === 'b' ? 'win' : 'muted'} style={w === 'b' ? { color: cb } : undefined}>
          {vb == null ? '—' : fmt(vb)}
        </td>
      </tr>
    )
  }
  const label = (d: string) => {
    const r = by.get(d)
    if (isRace) return r && isClassified(r) ? `P${r.position}` : t('AB', 'DNF')
    const rank = facts.ranking.findIndex((x) => x.driver === d)
    return kind === 'quali' ? (r?.position ? `P${r.position}` : '—') : rank >= 0 ? `P${rank + 1}` : '—'
  }

  let table: ReactNode
  if (isRace) {
    const pa = pitSummary(laps, a)
    const pb = pitSummary(laps, b)
    const stops = (p: { laps: number[] }) => (p.laps.length ? p.laps.map((l) => `${t('V', 'L')}${l}`).join(' ') : '—')
    table = (
      <>
        {row(t('Ritmo', 'Pace'), cleanPace(laps, a), cleanPace(laps, b), formatLapTime)}
        {row(t('Melhor', 'Best'), bestA?.lapTime, bestB?.lapTime, formatLapTime)}
        {row(t('Parada', 'Pit time'), pa.total, pb.total, (v) => `${v.toFixed(1)} s`)}
        {row(t('Reta', 'Speed trap'), topSpeed(laps, a), topSpeed(laps, b), String, true)}
        <tr>
          <td className="muted">{stops(pa)}</td>
          <td className="k">{t('Parou na', 'Pitted on')}</td>
          <td className="muted">{stops(pb)}</td>
        </tr>
      </>
    )
  } else {
    const [a1, a2, a3] = bestSectors(laps, a)
    const [b1, b2, b3] = bestSectors(laps, b)
    const count = (d: string) => facts.ranking.find((x) => x.driver === d)?.laps ?? null
    table = (
      <>
        {row(t('Melhor', 'Best'), bestA?.lapTime, bestB?.lapTime, formatLapTime)}
        {row('S1', a1, b1, s3)}
        {row('S2', a2, b2, s3)}
        {row('S3', a3, b3, s3)}
        {row(t('Reta', 'Speed trap'), topSpeed(laps, a), topSpeed(laps, b), String, true)}
        {row(t('Voltas', 'Laps'), count(a), count(b), String, true)}
      </>
    )
  }

  // story para redes sociais: só no duelo na melhor volta (treinos e classificação)
  const share =
    !isRace && gap != null ? (
      <ShareStory
        label={title}
        file={storyFile(meta.year, meta.round, meta.session, 'duelo')}
        render={() => (
          <DuelStory meta={meta} results={facts.results} a={a} b={b} colors={[ca, cb]} labels={[label(a), label(b)]} lines={duelLines(laps, a, b)} />
        )}
      />
    ) : undefined

  return (
    <Box title={title} className="ss-duel" id="duel" help="ultrapassagem">
      <div className="duel-vs">
        <span style={{ color: ca }}>
          {a} <em>{label(a)}</em>
        </span>
        <em>×</em>
        <span style={{ color: cb }}>
          <em>{label(b)}</em> {b}
        </span>
      </div>
      <div className="duel-gap mono">
        {gap == null ? '—' : s3(Math.abs(gap))}
        <small> s</small>
      </div>
      <div className="duel-sub">
        {gap == null ? (
          isRace ? t('sem volta completada pelos dois', 'no lap completed by both') : t('sem volta válida dos dois', 'no valid lap from both')
        ) : (
          <>
            {isRace
              ? last[0] < total
                ? t(`diferença na volta ${last[0]}`, `gap on lap ${last[0]}`)
                : t('diferença na bandeirada', 'gap at the flag')
              : t('diferença na melhor volta', 'best lap gap')}
            {' · '}
            <b style={{ color: ahead === a ? ca : cb }}>{ahead}</b> {t('na frente', 'ahead')}
            {isRace && t(` em ${aheadLaps} de ${series.length} voltas`, ` on ${aheadLaps} of ${series.length} laps`)}
          </>
        )}
      </div>
      {isRace && <DuelSpark series={series} color={cb} />}
      <table className="duel-table">
        <tbody>{table}</tbody>
      </table>
      {share && <div className="duel-share">{share}</div>}
    </Box>
  )
}

// ---------- G · destaques ----------

interface Stat {
  label: string
  value: ReactNode
  sub: ReactNode
}

const bar = (r: DriverResult | undefined) => <i style={{ background: r?.teamColor ?? 'var(--muted)' }} />

function raceStats(results: DriverResult[], laps: Lap[]): Stat[] {
  const sorted = [...results].sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
  const winnerRow = sorted[0]
  const fl = fastestLap(laps)
  const gained = results
    .filter((r) => r.position != null && r.gridPosition && isClassified(r))
    .map((r) => ({ r, delta: r.gridPosition! - r.position! }))
    .sort((a, b) => b.delta - a.delta)[0]
  const stops = pitStops(laps, results.map((r) => r.driver)).filter((s) => s.pitLaneTime != null)
  const quickest = [...stops].sort((a, b) => a.pitLaneTime! - b.pitLaneTime!)[0]
  const by = new Map(results.map((r) => [r.driver, r]))

  const out: Stat[] = []
  if (winnerRow) out.push({ label: t('Vencedor', 'Winner'), value: <>{bar(winnerRow)}{winnerRow.driver}</>, sub: winnerRow.team })
  if (fl)
    out.push({
      label: t('Volta mais rápida', 'Fastest lap'),
      value: <span className="fastest mono">{formatLapTime(fl.lapTime)}</span>,
      sub: `${fl.driver} · ${t('volta', 'lap')} ${fl.lap}`,
    })
  if (gained && gained.delta > 0)
    out.push({
      label: t('Maior recuperação', 'Biggest climber'),
      value: <>{bar(gained.r)}{gained.r.driver} <span className="up">+{gained.delta}</span></>,
      sub: `P${gained.r.gridPosition} → P${gained.r.position}`,
    })
  out.push({
    label: t('Pit mais rápido', 'Fastest pit stop'),
    value: quickest ? <>{bar(by.get(quickest.driver))}<span className="mono">{quickest.pitLaneTime!.toFixed(1)} s</span></> : '—',
    sub: quickest
      ? `${quickest.driver} · ${t('volta', 'lap')} ${quickest.lap} · ${t(`${stops.length} paradas`, `${stops.length} stops`)}`
      : t(`${stops.length} paradas`, `${stops.length} stops`),
  })
  return out
}

function qualiStats(results: DriverResult[], laps: Lap[]): Stat[] {
  const sorted = [...results].sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
  const time = (r: DriverResult | undefined) => (r ? (r.q3 ?? r.q2 ?? r.q1 ?? null) : null)
  const [pole, second] = sorted
  const ranking = rankingByBestLap(laps, results.map((r) => r.driver))
  const top = ranking.filter((r) => r.topSpeed != null).sort((a, b) => b.topSpeed! - a.topSpeed!)[0]
  const by = new Map(results.map((r) => [r.driver, r]))
  const out: Stat[] = []
  if (pole) out.push({ label: 'Pole position', value: <>{bar(pole)}{pole.driver}</>, sub: formatLapTime(time(pole)) })
  if (second && time(second) != null && time(pole) != null)
    out.push({ label: t('2º no grid', 'P2 on the grid'), value: <>{bar(second)}{second.driver}</>, sub: formatGap(time(second)! - time(pole)!) })
  if (top) out.push({ label: t('Velocidade máxima', 'Top speed'), value: <>{bar(by.get(top.driver))}{top.topSpeed} km/h</>, sub: top.driver })
  out.push({ label: t('Voltas anuladas', 'Deleted laps'), value: laps.filter((l) => l.deleted).length, sub: t('limites de pista e outras', 'track limits and other reasons') })
  return out
}

function practiceStats(results: DriverResult[], laps: Lap[]): Stat[] {
  const by = new Map(results.map((r) => [r.driver, r]))
  const ranking = rankingByBestLap(laps, results.map((r) => r.driver))
  const first = ranking[0]
  const most = [...ranking].sort((a, b) => b.laps - a.laps)[0]
  const top = ranking.filter((r) => r.topSpeed != null).sort((a, b) => b.topSpeed! - a.topSpeed!)[0]
  const out: Stat[] = []
  if (first?.best)
    out.push({ label: t('Mais rápido', 'Fastest'), value: <>{bar(by.get(first.driver))}{first.driver}</>, sub: formatLapTime(first.best.lapTime) })
  if (most) out.push({ label: t('Mais voltas', 'Most laps'), value: <>{bar(by.get(most.driver))}{most.driver}</>, sub: t(`${most.laps} voltas`, `${most.laps} laps`) })
  if (top) out.push({ label: t('Velocidade máxima', 'Top speed'), value: <>{bar(by.get(top.driver))}{top.topSpeed} km/h</>, sub: top.driver })
  out.push({ label: t('Voltas cronometradas', 'Timed laps'), value: laps.filter((l) => l.lapTime != null).length, sub: t('todos os pilotos', 'all drivers') })
  return out
}

export function Highlights({ kind, results, laps }: { kind: SessionKind; results: DriverResult[]; laps: Lap[] }) {
  const stats = useMemo(
    () => (kind === 'race' ? raceStats(results, laps) : kind === 'quali' ? qualiStats(results, laps) : practiceStats(results, laps)),
    [kind, results, laps],
  )
  return (
    <Box title={t('Destaques', 'Highlights')} className="ss-hl" id="highlights" help="numeros">
      <div className="ss-hl-grid">
        {stats.map((s) => (
          <div key={s.label}>
            <span className="lbl">{s.label}</span>
            <b>{s.value}</b>
            <small>{s.sub}</small>
          </div>
        ))}
      </div>
    </Box>
  )
}
