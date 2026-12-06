import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
import Card from '../components/Card'
import { DriverCutout, DriverFace } from '../components/DriverPhoto'
import { loadH2H, loadStandings } from '../lib/data'
import {
  better,
  constructorOf,
  divergingTop,
  driverDuel,
  inkOn,
  lastSeen,
  pairsOf,
  pointsByRound,
  raced,
  sideColors,
  teamCode,
  teamColors,
  teamDuel,
  teamKey,
  teamLogoUrl,
  teamShort,
  teamsInOrder,
  tugShare,
  type DriverDuel,
  type H2HMode,
  type Side,
  type Stat,
  type TeamDuel,
} from '../lib/h2h'
import { routeHref, useAsync } from '../lib/route'
import type { DataIndex, Standings } from '../types/data'
import { locale, ord, t } from '../lib/i18n'

/** Troca de confronto pelo endereço (links compartilháveis). */
function navigate(href: string) {
  window.location.hash = href
}

/** Pontos acumulados GP a GP. */
function cumulative<T extends { a: number; b: number }>(rows: T[]): (T & { ca: number; cb: number })[] {
  const out: (T & { ca: number; cb: number })[] = []
  for (const x of rows) {
    const prev = out[out.length - 1]
    out.push({ ...x, ca: (prev?.ca ?? 0) + x.a, cb: (prev?.cb ?? 0) + x.b })
  }
  return out
}

const nf = (d: number) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d })
const fmt = (v: number, d = 3) => nf(d).format(v)
const short = (name: string) => name.replace(/ Grand Prix$/, '')

function formatStat(s: Stat, v: number | null): string {
  if (v == null) return '–'
  if (s.format === 'dec1') return fmt(v, 1)
  if (s.format === 'signed1') return (v > 0 ? '+' : '') + fmt(v, 1)
  return fmt(v, 0)
}

const MODES: { mode: H2HMode; label: string; icon: ReactNode }[] = [
  {
    mode: 'mates',
    get label() {
      return t('Companheiros', 'Teammates')
    },
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="8" cy="8" r="3.2" />
        <circle cx="16" cy="8" r="3.2" />
        <path d="M2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M10.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      </svg>
    ),
  },
  {
    mode: 'drivers',
    get label() {
      return t('Pilotos', 'Drivers')
    },
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" />
      </svg>
    ),
  },
  {
    mode: 'teams',
    get label() {
      return t('Equipes', 'Teams')
    },
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M4 21V4M4 4h12l-2 4 2 4H4" />
      </svg>
    ),
  },
]

export default function H2HView({ index, mode, pick }: { index: DataIndex; mode: H2HMode; pick: string | null }) {
  const year = index.seasons.length ? index.seasons[index.seasons.length - 1].year : null
  const { data, error } = useAsync(
    year ? () => Promise.all([loadH2H(year), loadStandings(year).catch(() => null)]) : null,
    [year],
  )
  const [pair, setPair] = useState<{ team: string; i: number } | null>(null)
  const [table, setTable] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)

  if (!year) return <p className="notice">{t('Nenhuma temporada exportada.', 'No season exported.')}</p>
  if (error) return <p className="notice error">{error}</p>
  if (!data) return <p className="notice">{t('Carregando…', 'Loading…')}</p>
  const [h2h, standings] = data
  if (!h2h || !h2h.rounds.length)
    return (
      <p className="notice">
        {t(`Ainda não há corridas de ${year} para comparar. Rode`, `No ${year} races to compare yet. Run`)} <code>python export_session.py {year} …</code>{' '}
        {t('em', 'in')} <code>pipeline/</code>.
      </p>
    )

  const seen = lastSeen(h2h)
  const colors = teamColors(h2h)
  const constructors = standings?.constructors ?? []
  const teams = teamsInOrder(h2h, constructors)
  const pts = pointsByRound(standings)
  const driverPts = Object.fromEntries((standings?.drivers ?? []).map((d) => [d.driver, d.points]))
  const driverPos = Object.fromEntries((standings?.drivers ?? []).map((d) => [d.driver, d.position ?? 99]))
  const driverList = Object.keys(seen).sort((x, y) => (driverPos[x] ?? 99) - (driverPos[y] ?? 99) || x.localeCompare(y))
  const go = (m: H2HMode, p: string | null) => navigate(routeHref({ view: 'h2h', mode: m, pick: p }))
  const raceSession = (round: number) =>
    index.sessions.find((s) => s.year === year && s.round === round && s.session === 'R')?.path ?? null

  // ---------- quem está em cada lado ----------
  let detail: ReactNode
  let selector: ReactNode
  if (mode === 'teams') {
    const [ka, kb] = (pick ?? '').split('-')
    const A = teams.find((t) => teamKey(t) === ka) ?? teams[0]
    let B = teams.find((t) => teamKey(t) === kb) ?? teams.find((t) => t !== A) ?? A
    if (B === A) B = teams.find((t) => t !== A) ?? A
    const set = (a: string, b: string) => go('teams', `${teamKey(a)}-${teamKey(b)}`)
    selector = (
      <Pickers
        labelA={t('Equipe A', 'Team A')}
        labelB={t('Equipe B', 'Team B')}
        a={A}
        b={B}
        options={teams.map((t) => ({ value: t, label: teamShort(t) }))}
        colorA={colors[A]}
        colorB={sideColors(colors[A], colors[B])[1]}
        onChange={(a, b) => set(a, b === a ? (teams.find((t) => t !== a) ?? b) : b)}
      />
    )
    const d = teamDuel(h2h, A, B, pts)
    const drivers = (t: string) => [...new Set(h2h.rounds.flatMap((r) => Object.keys(r.race).filter((k) => r.race[k].team === t)))].join(' · ')
    const meta = (t: string) => {
      const c = constructorOf(t, constructors)
      return c ? (
        <>
          <b>{ord(c.position)}</b> · {fmt(c.points, 0)} pts
        </>
      ) : null
    }
    detail = (
      <Detail
        kind="teams"
        A={teamShort(A)}
        B={teamShort(B)}
        colorA={colors[A]}
        colorB={colors[B]}
        duel={d}
        head={{
          left: { code: teamShort(A), name: drivers(A), meta: meta(A), mark: <TeamMark team={A} color={colors[A]} size={58} /> },
          right: { code: teamShort(B), name: drivers(B), meta: meta(B), mark: <TeamMark team={B} color={colors[B]} size={58} /> },
        }}
        table={table}
        onTable={() => setTable(!table)}
        raceSession={raceSession}
      />
    )
  } else {
    let a: string
    let b: string
    let pairs: ReturnType<typeof pairsOf> | null = null
    let team: string | null = null
    if (mode === 'mates') {
      team = teams.find((t) => teamKey(t) === pick) ?? teams[0]
      pairs = pairsOf(h2h, team, driverPts)
      const i = pair?.team === team ? pair.i : 0
      const p = pairs[i] ?? pairs[0]
      a = p.a
      b = p.b
      selector = (
        <MatesGrid
          h2h={h2h}
          teams={teams}
          selected={team}
          colors={colors}
          points={driverPts}
          pts={pts}
          constructors={constructors}
          onPick={(t) => {
            go('mates', teamKey(t))
            setPair(null)
            requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
          }}
        />
      )
    } else {
      const [pa, pb] = (pick ?? '').split('-')
      a = seen[pa] ? pa : driverList[0]
      b = seen[pb] && pb !== a ? pb : (driverList.find((x) => x !== a) ?? a)
      selector = (
        <Pickers
          labelA={t('Piloto A', 'Driver A')}
          labelB={t('Piloto B', 'Driver B')}
          a={a}
          b={b}
          groups={teams.map((t) => ({
            label: teamShort(t),
            options: driverList.filter((d) => seen[d].team === t).map((d) => ({ value: d, label: `${d} · ${seen[d].name}` })),
          }))}
          colorA={seen[a].color}
          colorB={sideColors(seen[a].color, seen[b].color)[1]}
          onChange={(x, y) => go('drivers', `${x}-${y === x ? (driverList.find((k) => k !== x) ?? y) : y}`)}
        />
      )
    }
    const same = seen[a].team === seen[b].team
    const d = driverDuel(h2h, a, b, pts)
    const meta = (x: string) => {
      const s = standings?.drivers.find((y) => y.driver === x)
      return (
        <>
          {s && (
            <>
              <b>{ord(s.position)}</b> · {fmt(s.points, 0)} pts ·{' '}
            </>
          )}
          {teamShort(seen[x].team)}
          {seen[x].number ? ` #${seen[x].number}` : ''}
        </>
      )
    }
    detail = (
      <Detail
        kind="drivers"
        A={a}
        B={b}
        colorA={seen[a].color}
        colorB={seen[b].color}
        duel={d}
        head={{
          left: {
            code: a,
            name: seen[a].name,
            meta: meta(a),
            photo: a,
            mark: same ? undefined : <TeamMark team={seen[a].team} color={seen[a].color} size={44} />,
          },
          right: {
            code: b,
            name: seen[b].name,
            meta: meta(b),
            photo: b,
            mark: same ? undefined : <TeamMark team={seen[b].team} color={seen[b].color} size={44} />,
          },
          center: same ? <TeamMark team={seen[a].team} color={seen[a].color} size={64} /> : undefined,
          pairs:
            pairs && pairs.length > 1 && team ? (
              <span className="h2h-pairs">
                {pairs.map((p, i) => (
                  <button
                    key={`${p.a}-${p.b}`}
                    type="button"
                    className={`h2h-chip ${p.a === a && p.b === b ? 'on' : ''}`}
                    onClick={() => setPair({ team: team!, i })}
                  >
                    {p.a} × {p.b} · {p.rounds} GP{p.rounds > 1 ? 's' : ''}
                  </button>
                ))}
              </span>
            ) : undefined,
        }}
        table={table}
        onTable={() => setTable(!table)}
        raceSession={raceSession}
      />
    )
  }

  // a última corrida exportada (o campeonato do Jolpica pode fechar a rodada horas depois)
  const lastRaced = [...h2h.rounds].reverse().find(raced)
  const afterRound = Math.max(standings?.afterRound ?? 0, lastRaced?.round ?? 0)
  const weekend = h2h.rounds[h2h.rounds.length - 1]
  const inProgress = weekend && !raced(weekend) ? short(weekend.eventName) : null
  return (
    <section className="h2h-page">
      <div className="hero">
        <div className="hero-title">
          <span className="kicker">
            <span className="muted">
              {t('Temporada', 'Season')} {year} ·{' '}
            </span>
            {t(`após ${afterRound} rodadas`, `after ${afterRound} rounds`)}
            {inProgress && <span className="muted"> · {t(`com a classificação de ${inProgress}`, `plus ${inProgress} qualifying`)}</span>}
          </span>
          <h1>Head to head</h1>
          <p>
            {t(
              'Quem leva a melhor: companheiros de equipe, dois pilotos quaisquer do grid ou duas equipes. Só contam os GPs que os dois lados disputaram.',
              'Who comes out on top: teammates, any two drivers on the grid or two teams. Only the Grands Prix both sides took part in count.',
            )}
          </p>
        </div>
        <nav className="h2h-modes" aria-label={t('Tipo de confronto', 'Matchup type')}>
          {MODES.map((m) => (
            <a key={m.mode} href={routeHref({ view: 'h2h', mode: m.mode, pick: null })} className={mode === m.mode ? 'on' : undefined} aria-current={mode === m.mode ? 'page' : undefined}>
              {m.icon}
              {m.label}
            </a>
          ))}
        </nav>
      </div>
      {selector}
      <div ref={detailRef} className="h2h-anchor">
        {detail}
      </div>
      <p className="foot">
        {t(
          'Dados: FastF1 (classificações e corridas exportadas) e Jolpica-F1 (pontos com sprints). Ritmo de corrida = mediana das voltas limpas (sem a 1ª volta, entradas e saídas dos boxes e bandeiras).',
          'Data: FastF1 (exported qualifying sessions and races) and Jolpica-F1 (points incl. sprints). Race pace = median of clean laps (excluding lap 1, pit in/out laps and flags).',
        )}
      </p>
    </section>
  )
}

// ---------- imagens ----------

/** Logotipo da equipe (transparente); sem logotipo, um emblema com a sigla na cor da equipe. */
function TeamMark(props: { team: string; color: string; size: number }) {
  return <TeamMarkInner key={props.team} {...props} />
}

function TeamMarkInner({ team, color, size }: { team: string; color: string; size: number }) {
  const url = teamLogoUrl(team)
  const [failed, setFailed] = useState(false)
  if (url && !failed)
    return (
      <span className="h2h-logo" style={{ width: Math.round(size * 1.3), height: size, padding: Math.max(2, Math.round(size * 0.07)) }}>
        <img src={url} alt={teamShort(team)} onError={() => setFailed(true)} />
      </span>
    )
  const ink = inkOn(color)
  return (
    <svg className="h2h-emb" width={Math.round((size * 56) / 48)} height={size} viewBox="0 0 56 48" role="img" aria-label={teamShort(team)}>
      <path d="M15 2h26l13 22-13 22H15L2 24z" fill={color} />
      <path d="M17.3 6h21.4l10.7 18-10.7 18H17.3L6.6 24z" fill="none" stroke={ink} strokeOpacity=".3" strokeWidth="1.4" />
      <text x="28" y="29.5" textAnchor="middle" fill={ink}>
        {teamCode(team)}
      </text>
    </svg>
  )
}

// ---------- seleção ----------

function Tug({ share, ca, cb }: { share: number; ca?: string; cb?: string }) {
  const pa = Math.max(0, Math.min(100, share * 100))
  return (
    <span className="h2h-tug" style={{ '--ca': ca, '--cb': cb } as CSSProperties} aria-hidden="true">
      <i style={{ width: `${pa}%` }} />
      <i style={{ width: `${100 - pa}%` }} />
    </span>
  )
}

function MatesGrid({
  h2h,
  teams,
  selected,
  colors,
  points,
  pts,
  constructors,
  onPick,
}: {
  h2h: Parameters<typeof pairsOf>[0]
  teams: string[]
  selected: string
  colors: Record<string, string>
  points: Record<string, number>
  pts: ReturnType<typeof pointsByRound>
  constructors: Standings['constructors']
  onPick: (team: string) => void
}) {
  return (
    <div className="h2h-duels">
      {teams.map((team) => {
        const pairs = pairsOf(h2h, team, points)
        if (!pairs.length) return null
        const p = pairs[0]
        const d = driverDuel(h2h, p.a, p.b, pts)
        const [q, r, pt] = d.stats
        const [ca, cb] = sideColors(colors[team], colors[team])
        const c = constructorOf(team, constructors)
        return (
          <button
            key={team}
            type="button"
            className={`h2h-duel ${team === selected ? 'on' : ''}`}
            style={{ '--tc': colors[team], '--ca': ca, '--cb': cb } as CSSProperties}
            onClick={() => onPick(team)}
            aria-pressed={team === selected}
          >
            <span className="h2h-duel-team">
              {teamShort(team)}
              {c?.position && (
                <span className="pos">
                  {ord(c.position)}
                  <span className="long"> {t('construtores', 'constructors')}</span>
                </span>
              )}
            </span>
            <span className="h2h-duel-names">
              <span className="dn">
                <DriverFace code={p.a} className="h2h-av" ring={ca} />
                <b>{p.a}</b>
              </span>
              <TeamMark team={team} color={colors[team]} size={38} />
              <span className="dn r">
                <b>{p.b}</b>
                <DriverFace code={p.b} className="h2h-av" ring={cb} />
              </span>
            </span>
            {[q, r].map((s) => (
              <span key={s.key} className="h2h-duel-row">
                <small>{s.key}</small>
                <span className={`n ${better(s) === 'b' ? 'lose' : ''}`}>{s.a}</span>
                <Tug share={tugShare(s)} />
                <span className={`n ${better(s) === 'a' ? 'lose' : ''}`}>{s.b}</span>
              </span>
            ))}
            <span className="h2h-duel-foot">
              <span>
                {t('Pontos', 'Points')} <b>{fmt(pt.a ?? 0, 0)}</b> × <b>{fmt(pt.b ?? 0, 0)}</b>
              </span>
              {d.qgap != null && (
                <span>
                  Quali <b>{d.qgap < 0 ? p.a : p.b}</b> {fmt(Math.abs(d.qgap))} s
                </span>
              )}
              {pairs.length > 1 && (
                <span className="also">
                  {t('também', 'also')} {pairs.slice(1).map((x) => `${x.a} × ${x.b} (${x.rounds} GP${x.rounds > 1 ? 's' : ''})`).join(', ')}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

interface Option {
  value: string
  label: string
}

function Pickers({
  labelA,
  labelB,
  a,
  b,
  options,
  groups,
  colorA,
  colorB,
  onChange,
}: {
  labelA: string
  labelB: string
  a: string
  b: string
  options?: Option[]
  groups?: { label: string; options: Option[] }[]
  colorA: string
  colorB: string
  onChange: (a: string, b: string) => void
}) {
  const opts = () =>
    groups
      ? groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))
      : options!.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))
  return (
    <div className="h2h-pickers">
      <label className="h2h-picker" style={{ '--pc': colorA } as CSSProperties}>
        <span>{labelA}</span>
        <select value={a} onChange={(e) => onChange(e.target.value, b)}>
          {opts()}
        </select>
      </label>
      <button type="button" className="h2h-swap" aria-label={t('Trocar os lados', 'Swap sides')} onClick={() => onChange(b, a)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 8h14l-3-3M20 16H6l3 3" />
        </svg>
      </button>
      <label className="h2h-picker" style={{ '--pc': colorB } as CSSProperties}>
        <span>{labelB}</span>
        <select value={b} onChange={(e) => onChange(a, e.target.value)}>
          {opts()}
        </select>
      </label>
    </div>
  )
}

// ---------- confronto ----------

interface HeadSide {
  code: string
  name: string
  meta: ReactNode
  photo?: string
  mark?: ReactNode
}

type DetailProps = {
  A: string
  B: string
  colorA: string
  colorB: string
  head: { left: HeadSide; right: HeadSide; center?: ReactNode; pairs?: ReactNode }
  table: boolean
  onTable: () => void
  raceSession: (round: number) => string | null
} & ({ kind: 'drivers'; duel: DriverDuel } | { kind: 'teams'; duel: TeamDuel })

function Detail(props: DetailProps) {
  const { A, B, head, table, onTable, raceSession } = props
  const [ca, cb] = sideColors(props.colorA, props.colorB)
  const [q, r] = props.duel.stats
  const tip = useTip()
  const rows = props.duel.rows
  const photos = !!(head.left.photo || head.right.photo)
  return (
    <div className="dash h2h-detail" style={{ '--a': ca, '--b': cb } as CSSProperties}>
      <section className={`card span-12 h2h-faceoff ${photos ? 'photos' : ''}`}>
        {(['left', 'right'] as const).map((side) => {
          const h = head[side]
          return (
            <div key={side} className={`fo-side ${side}`} style={{ order: side === 'left' ? 0 : 2 }}>
              {h.photo && <DriverCutout code={h.photo} className="h2h-photo" />}
              <div className="fo-text">
                <span className="fo-head">
                  {h.mark}
                  <span className="fo-code">{h.code}</span>
                </span>
                <span className="fo-name">{h.name}</span>
                <span className="fo-meta">{h.meta}</span>
              </div>
            </div>
          )
        })}
        <div className="fo-mid" style={{ order: 1 }}>
          {head.center}
          <span className="fo-vs">VS</span>
          <span className="fo-score" title={t('Duelos vencidos: classificação + corrida', 'Duels won: qualifying + race')}>
            <span>{(q.a ?? 0) + (r.a ?? 0)}</span>
            <span className="sep">–</span>
            <span>{(q.b ?? 0) + (r.b ?? 0)}</span>
          </span>
          <span className="fo-sub">
            {t('duelos vencidos (classificação + corrida)', 'duels won (qualifying + race)')}
            <br />
            {t(`${rows.length} GPs juntos`, `${rows.length} GPs together`)}
          </span>
          {head.pairs}
        </div>
      </section>

      <Card title={t('Placar', 'Scoreboard')} span={6} aside={t(`${A} à esquerda · ${B} à direita`, `${A} left · ${B} right`)}>
        <div className="h2h-score">
          {props.duel.stats.map((s) => {
            const w = better(s)
            return (
              <div key={s.key} className="srow">
                <span className="lbl">
                  {s.key}
                  {s.sub && <small> · {s.sub}</small>}
                </span>
                <span className={`va ${w === 'b' ? 'lose' : ''}`}>{formatStat(s, s.a)}</span>
                <Tug share={tugShare(s)} />
                <span className={`vb ${w === 'a' ? 'lose' : ''}`}>{formatStat(s, s.b)}</span>
              </div>
            )
          })}
        </div>
      </Card>

      <Card title={t('Diferença de ritmo', 'Pace gap')} span={6}>
        <div className="h2h-deltas">
          {props.kind === 'drivers' ? (
            <DeltaTile label={t('Classificação', 'Qualifying')} v={props.duel.qgap} n={props.duel.qgapN} A={A} B={B} unit="s" what={t('mais rápido', 'faster')} />
          ) : (
            <DeltaTile
              label={t('Melhor carro no grid', 'Best car on the grid')}
              v={props.duel.grid}
              n={props.duel.rows.filter((x) => x.grid != null).length}
              A={A}
              B={B}
              unit={t('posições', 'places')}
              what={t('larga à frente', 'starts ahead')}
              dec={1}
              how={t('média', 'average')}
            />
          )}
          <DeltaTile label={t('Corrida (por volta)', 'Race (per lap)')} v={props.duel.pace} n={props.duel.paceN} A={A} B={B} unit="s" what={t('mais rápido', 'faster')} />
        </div>
        {props.kind === 'drivers' ? (
          <Diverging
            data={props.duel.rows.map((x) => ({ round: x.round, name: short(x.eventName), v: x.qgap?.gap ?? null, note: x.qgap?.seg }))}
            A={A}
            B={B}
            cap={1.2}
            label={t('Classificação', 'Qualifying')}
            tip={tip}
          />
        ) : (
          <Diverging
            data={props.duel.rows.map((x) => ({ round: x.round, name: short(x.eventName), v: x.grid }))}
            A={A}
            B={B}
            cap={20}
            integer
            unit={t('pos.', 'pl.')}
            word={t('à frente', 'ahead')}
            label={t('Melhor no grid', 'Best on the grid')}
            tip={tip}
          />
        )}
        <p className="note">
          {props.kind === 'drivers'
            ? t(
                'Barras: diferença na classificação em cada GP, no último Q que os dois disputaram.',
                'Bars: qualifying gap at each GP, in the last Q session both took part in.',
              )
            : t(
                'Barras: quantas posições o melhor carro de cada equipe largou à frente, por GP.',
                'Bars: how many places ahead each team’s best car started, per GP.',
              )}
        </p>
      </Card>

      <Card
        title={t('Rodada a rodada', 'Round by round')}
        span={12}
        aside={
          <>
            <span className="muted">{t('cor de quem ficou na frente', 'colour of whoever finished ahead')}</span>
            <button type="button" className="h2h-tbl" aria-expanded={table} onClick={onTable}>
              {table ? t('Esconder tabela', 'Hide table') : t('Ver tabela', 'Show table')}
            </button>
          </>
        }
      >
        <Strip {...props} tip={tip} />
        <div className="h2h-legend">
          <span>
            <i className="who a" />
            <b>{A}</b> {t('na frente', 'ahead')}
          </span>
          <span>
            <i className="who b" />
            <b>{B}</b> {t('na frente', 'ahead')}
          </span>
          {props.kind === 'drivers' && <span>{t('× = o outro abandonou', '× = the other one retired')}</span>}
          <span>{t(`${rows.length} GPs em comum`, `${rows.length} GPs in common`)}</span>
        </div>
        {table && <RoundsTable {...props} raceSession={raceSession} />}
      </Card>

      <Card title={t('Ritmo de corrida', 'Race pace')} span={6} aside={t('diferença por volta, s', 'gap per lap, s')}>
        <Diverging
          data={rows.map((x) => ({ round: x.round, name: short(x.eventName), v: x.pace }))}
          A={A}
          B={B}
          cap={1.5}
          label={t('Ritmo', 'Pace')}
          tip={tip}
        />
      </Card>
      <Card title={t('Pontos na temporada', 'Season points')} span={6} aside={t('acumulado nos GPs juntos', 'cumulative over shared GPs')}>
        <PointsChart rows={rows.map((x) => ({ round: x.round, name: short(x.eventName), a: x.ptsA, b: x.ptsB }))} A={A} B={B} tip={tip} />
      </Card>
      {tip.node}
    </div>
  )
}

function DeltaTile(p: { label: string; v: number | null; n: number; A: string; B: string; unit: string; what: string; dec?: number; how?: string }) {
  if (p.v == null || p.n === 0)
    return (
      <div className="h2h-delta">
        <div className="l">{p.label}</div>
        <div className="v">–</div>
        <div className="s">{t('sem dados suficientes', 'not enough data')}</div>
      </div>
    )
  const w: Side = p.v < 0 ? 'a' : 'b'
  return (
    <div className="h2h-delta">
      <div className="l">{p.label}</div>
      <div className="v">
        {fmt(Math.abs(p.v), p.dec ?? 3)}
        <small> {p.unit}</small>
      </div>
      <div className="s">
        <i className={`who ${w}`} />
        <b>{w === 'a' ? p.A : p.B}</b> {p.what} · {p.how ?? 'mediana'} de {p.n} GPs
      </div>
    </div>
  )
}

function Strip(props: DetailProps & { tip: Tip }) {
  const { A, B, tip } = props
  const rows = props.duel.rows as { round: number; eventName: string; raced: boolean; q: Side | null; r: Side | null }[]
  const info = (i: number, k: 'q' | 'r'): ReactNode => {
    if (k === 'r' && !rows[i].raced) return <Row l={t('corrida ainda não disputada', 'race not run yet')} v="" />
    if (props.kind === 'drivers') {
      const x = props.duel.rows[i]
      if (k === 'q')
        return x.qa && x.qb ? (
          <>
            <Row l={A} v={`${ord(x.qa.pos ?? '–')}`} />
            <Row l={B} v={`${ord(x.qb.pos ?? '–')}`} />
            {x.qgap && <Row l={`${t('Diferença', 'Gap')} (${x.qgap.seg})`} v={`${fmt(Math.abs(x.qgap.gap))} s`} />}
          </>
        ) : (
          <Row l={t('sem classificação', 'no qualifying')} v="" />
        )
      return (
        <>
          <Row l={A} v={x.dnfA ? t('abandonou', 'retired') : ord(x.ra?.pos ?? '–')} />
          <Row l={B} v={x.dnfB ? t('abandonou', 'retired') : ord(x.rb?.pos ?? '–')} />
        </>
      )
    }
    const x = props.duel.rows[i]
    const key = k === 'q' ? 'bestQ' : 'bestR'
    return (
      <>
        <Row l={A} v={`${ord(x.ta[key] ?? '–')}`} />
        <Row l={B} v={`${ord(x.tb[key] ?? '–')}`} />
      </>
    )
  }
  const loserDnf = (i: number) => props.kind === 'drivers' && (props.duel.rows[i].r === 'a' ? props.duel.rows[i].dnfB : props.duel.rows[i].dnfA)
  const qLabel = props.kind === 'drivers' ? t('Classificação', 'Qualifying') : t('Melhor no grid', 'Best on the grid')
  const rLabel = props.kind === 'drivers' ? t('Corrida', 'Race') : t('Melhor na chegada', 'Best at the finish')
  const cell = (i: number, k: 'q' | 'r') => {
    const x = rows[i]
    const w = x[k]
    return (
      <span
        key={`${k}${x.round}`}
        className={`h2h-cell ${w ?? 'none'} ${k === 'r' && !x.raced ? 'pending' : ''} ${k === 'r' && w && loserDnf(i) ? 'dnf' : ''}`}
        onMouseMove={(e) => tip.show(e, `R${x.round} · ${short(x.eventName)} · ${k === 'q' ? qLabel : rLabel}`, info(i, k))}
        onMouseLeave={tip.hide}
      />
    )
  }
  return (
    <div className="h2h-strip-wrap">
      <div className="h2h-strip" style={{ '--n': rows.length } as CSSProperties} role="img" aria-label={t(`Rodada a rodada: ${A} contra ${B}`, `Round by round: ${A} vs ${B}`)}>
        <span />
        {rows.map((x) => (
          <span key={x.round} className="rn">
            {x.round}
          </span>
        ))}
        <span className="rl">{props.kind === 'drivers' ? t('Classif.', 'Quali') : 'Grid'}</span>
        {rows.map((_, i) => cell(i, 'q'))}
        <span className="rl">{t('Corrida', 'Race')}</span>
        {rows.map((_, i) => cell(i, 'r'))}
      </div>
    </div>
  )
}

function RoundsTable(props: DetailProps) {
  const link = (round: number) => {
    const path = props.raceSession(round)
    return path ? <a href={routeHref({ view: 'session', path })}>{t('Corrida', 'Race')} →</a> : null
  }
  const signed = (v: number | null, unit = ' s', d = 3) => (v == null ? '–' : `${v < 0 ? '−' : '+'}${fmt(Math.abs(v), d)}${unit}`)
  return (
    <div className="h2h-strip-wrap">
      <table className="h2h-rounds">
        <thead>
          <tr>
            <th>GP</th>
            <th>{props.kind === 'drivers' ? t('Classificação', 'Qualifying') : t('Melhor no grid', 'Best on the grid')}</th>
            <th>{props.kind === 'drivers' ? t('Corrida', 'Race') : t('Melhor na chegada', 'Best at the finish')}</th>
            <th>{t('Ritmo', 'Pace')}</th>
            <th>{t('Pontos', 'Points')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {props.kind === 'drivers'
            ? props.duel.rows.map((x) => (
                <tr key={x.round}>
                  <td>
                    R{x.round} · {short(x.eventName)}
                  </td>
                  <td className={x.q === 'a' ? 'w' : undefined}>
                    {x.qa && x.qb ? `${ord(x.qa.pos ?? '–')} × ${ord(x.qb.pos ?? '–')}` : '–'}
                    {x.qgap && <span className="muted"> ({signed(x.qgap.gap)} {x.qgap.seg})</span>}
                  </td>
                  <td className={x.r === 'a' ? 'w' : undefined}>
                    {x.raced ? (
                      <>
                        {x.dnfA ? t('Aband.', 'DNF') : ord(x.ra?.pos ?? '–')} × {x.dnfB ? t('Aband.', 'DNF') : ord(x.rb?.pos ?? '–')}
                      </>
                    ) : (
                      <span className="muted">{t('a disputar', 'to be run')}</span>
                    )}
                  </td>
                  <td>{signed(x.pace)}</td>
                  <td>
                    {fmt(x.ptsA, 0)} × {fmt(x.ptsB, 0)}
                  </td>
                  <td>{link(x.round)}</td>
                </tr>
              ))
            : props.duel.rows.map((x) => (
                <tr key={x.round}>
                  <td>
                    R{x.round} · {short(x.eventName)}
                  </td>
                  <td className={x.q === 'a' ? 'w' : undefined}>
                    {ord(x.ta.bestQ ?? '–')} × {ord(x.tb.bestQ ?? '–')}
                  </td>
                  <td className={x.r === 'a' ? 'w' : undefined}>
                    {x.raced ? `${ord(x.ta.bestR ?? '–')} × ${ord(x.tb.bestR ?? '–')}` : <span className="muted">{t('a disputar', 'to be run')}</span>}
                  </td>
                  <td>{signed(x.pace)}</td>
                  <td>
                    {fmt(x.ptsA, 0)} × {fmt(x.ptsB, 0)}
                  </td>
                  <td>{link(x.round)}</td>
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------- dica e gráficos ----------

interface Tip {
  show: (e: ReactMouseEvent, title: string, body: ReactNode) => void
  hide: () => void
  node: ReactNode
}

function Row({ l, v }: { l: string; v: string }) {
  return (
    <div className="r">
      {l}
      <b>{v}</b>
    </div>
  )
}

function useTip(): Tip {
  const [state, setState] = useState<{ x: number; y: number; title: string; body: ReactNode } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    if (!state || !ref.current) return
    const w = ref.current.offsetWidth
    const h = ref.current.offsetHeight
    let x = state.x + 14
    let y = state.y + 14
    if (x + w > window.innerWidth - 8) x = state.x - w - 14
    if (y + h > window.innerHeight - 8) y = state.y - h - 14
    setPos({ left: Math.max(8, x), top: Math.max(8, y) })
  }, [state])
  return {
    show: (e, title, body) => setState({ x: e.clientX, y: e.clientY, title, body }),
    hide: () => setState(null),
    node: state && (
      <div ref={ref} className="h2h-tip" style={pos ?? { left: state.x + 14, top: state.y + 14 }} role="tooltip">
        <h4>{state.title}</h4>
        {state.body}
      </div>
    ),
  }
}

/** Largura do elemento, acompanhando a tela (os gráficos desenham na largura real). */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(560)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

function Diverging({
  data,
  A,
  B,
  cap,
  label,
  tip,
  integer = false,
  unit = 's',
  word = t('mais rápido', 'faster'),
}: {
  data: { round: number; name: string; v: number | null; note?: string }[]
  A: string
  B: string
  cap: number
  label: string
  tip: Tip
  integer?: boolean
  unit?: string
  word?: string
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const vals = data.map((x) => x.v).filter((v): v is number => v != null)
  if (!vals.length)
    return (
      <div ref={ref} className="h2h-chart">
        <p className="note">{t('Sem dados suficientes.', 'Not enough data.')}</p>
      </div>
    )
  const H = 224
  const L = 40
  const R = 8
  const T = 18
  const Bt = 36
  const { top, step } = divergingTop(vals, cap, integer)
  const y = (v: number) => T + ((top - v) / (2 * top)) * (H - T - Bt)
  const bw = (W - L - R) / data.length
  const ticks: number[] = []
  for (let v = -top; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000)
  const dec = integer ? 0 : step >= 0.5 ? 1 : 2
  return (
    <div ref={ref} className="h2h-chart" onMouseLeave={tip.hide}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t(`${label}: ${A} contra ${B}, por GP`, `${label}: ${A} vs ${B}, per GP`)}>
        <g className="grid">
          {ticks.map((v) => (
            <line key={v} x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
          ))}
        </g>
        {ticks
          .filter((_, i) => i % 2 === 0 || ticks.length < 6)
          .map((v) => (
            <text key={v} x={L - 6} y={y(v) + 4} textAnchor="end">
              {v === 0 ? '0' : fmt(Math.abs(v), dec)}
            </text>
          ))}
        <line className="zero" x1={L} x2={W - R} y1={y(0)} y2={y(0)} />
        <text className="side" x={L + 4} y={T - 6}>
          ▲ {A} {word}
        </text>
        <text className="side" x={L + 4} y={H - 4}>
          ▼ {B} {word}
        </text>
        {data.map((x, i) => {
          const cx = L + i * bw
          let bar: ReactNode = null
          if (x.v != null) {
            const v = Math.max(-top, Math.min(top, -x.v)) // negativo = A à frente -> barra para cima
            const y0 = y(0)
            const h = Math.max(1.5, Math.abs(y(v) - y0))
            const up = v > 0
            const bwi = Math.max(3, bw - 4)
            const rr = Math.min(3, bwi / 2, h)
            const x0 = cx + (bw - bwi) / 2
            const yy = up ? y0 - h : y0
            const d = up
              ? `M${x0},${y0} V${yy + rr} Q${x0},${yy} ${x0 + rr},${yy} H${x0 + bwi - rr} Q${x0 + bwi},${yy} ${x0 + bwi},${yy + rr} V${y0} Z`
              : `M${x0},${y0} V${yy + h - rr} Q${x0},${yy + h} ${x0 + rr},${yy + h} H${x0 + bwi - rr} Q${x0 + bwi},${yy + h} ${x0 + bwi},${yy + h - rr} V${y0} Z`
            bar = (
              <>
                <path d={d} fill={up ? 'var(--a)' : 'var(--b)'} />
                {Math.abs(x.v) > top && (
                  <text x={cx + bw / 2} y={up ? yy - 3 : yy + h + 10} textAnchor="middle" className="clip">
                    ›
                  </text>
                )}
              </>
            )
          }
          return (
            <g key={x.round}>
              {bar}
              {data.length <= 24 && (
                <text x={cx + bw / 2} y={H - Bt + 13} textAnchor="middle" className="rnd">
                  {x.round}
                </text>
              )}
              <rect
                className="hit"
                x={cx}
                y={T}
                width={bw}
                height={H - T - Bt}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    `R${x.round} · ${x.name}`,
                    x.v == null ? (
                      <Row l={t('sem dado', 'no data')} v="" />
                    ) : (
                      <Row l={`${label}${x.note ? ` (${x.note})` : ''}`} v={`${x.v < 0 ? A : B} ${fmt(Math.abs(x.v), integer ? 0 : 3)} ${unit}`} />
                    ),
                  )
                }
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function PointsChart({ rows, A, B, tip }: { rows: { round: number; name: string; a: number; b: number }[]; A: string; B: string; tip: Tip }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 210
  const L = 40
  const R = 48
  const T = 12
  const Bt = 22
  const pts = cumulative(rows)
  const sa = pts.length ? pts[pts.length - 1].ca : 0
  const sb = pts.length ? pts[pts.length - 1].cb : 0
  const n = pts.length
  if (!n)
    return (
      <div ref={ref} className="h2h-chart">
        <p className="note">{t('Sem dados suficientes.', 'Not enough data.')}</p>
      </div>
    )
  const max = Math.max(10, sa, sb)
  const step = max > 300 ? 100 : max > 120 ? 50 : max > 50 ? 20 : 10
  const top = Math.ceil(max / step) * step
  const x = (i: number) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : 0)
  const y = (v: number) => T + (1 - v / top) * (H - T - Bt)
  const line = (k: 'ca' | 'cb') => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('')
  const ticks: number[] = []
  for (let v = 0; v <= top; v += step) ticks.push(v)
  let ya = y(sa) + 4
  let yb = y(sb) + 4
  if (Math.abs(ya - yb) < 13) {
    if (ya <= yb) yb = ya + 13
    else ya = yb + 13
  }
  const onMove = (e: ReactMouseEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))))
    setHover(i)
    const p = pts[i]
    tip.show(
      e,
      t(`Após R${p.round} · ${p.name}`, `After R${p.round} · ${p.name}`),
      <>
        <Row l={A} v={fmt(p.ca, 0)} />
        <Row l={B} v={fmt(p.cb, 0)} />
      </>,
    )
  }
  return (
    <div
      ref={ref}
      className="h2h-chart"
      onMouseLeave={() => {
        setHover(null)
        tip.hide()
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t(`Pontos acumulados: ${A} ${fmt(sa, 0)}, ${B} ${fmt(sb, 0)}`, `Cumulative points: ${A} ${fmt(sa, 0)}, ${B} ${fmt(sb, 0)}`)}>
        <g className="grid">
          {ticks.map((v) => (
            <line key={v} x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
          ))}
        </g>
        {ticks.map((v) => (
          <text key={v} x={L - 6} y={y(v) + 4} textAnchor="end">
            {v}
          </text>
        ))}
        {pts.map((p, i) =>
          n <= 24 && ((i % 2 === 0 && i < n - 2) || i === n - 1) ? (
            <text key={p.round} x={x(i)} y={H - 6} textAnchor="middle" className="rnd">
              {p.round}
            </text>
          ) : null,
        )}
        <path d={line('cb')} fill="none" stroke="var(--b)" strokeWidth="2" strokeLinejoin="round" />
        <path d={line('ca')} fill="none" stroke="var(--a)" strokeWidth="2" strokeLinejoin="round" />
        <text x={W - R + 6} y={ya} className="end">
          {A}
        </text>
        <text x={W - R + 6} y={yb} className="end">
          {B}
        </text>
        {hover != null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - Bt} stroke="#55555f" />
            <circle cx={x(hover)} cy={y(pts[hover].cb)} r="4" fill="var(--b)" stroke="var(--surface)" strokeWidth="2" />
            <circle cx={x(hover)} cy={y(pts[hover].ca)} r="4" fill="var(--a)" stroke="var(--surface)" strokeWidth="2" />
          </>
        )}
        <rect className="hit" x={L} y={T} width={W - L - R} height={H - T - Bt} onMouseMove={onMove} />
      </svg>
    </div>
  )
}
