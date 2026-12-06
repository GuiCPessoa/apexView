import type { CSSProperties, ReactNode } from 'react'
import logoIcon from '../assets/logo-icon.png'
import { driverPhotoUrl } from '../lib/h2h'
import { t } from '../lib/i18n'
import { SESSION_LABEL } from '../lib/session'
import {
  STORY_H,
  STORY_W,
  brakeRuns,
  cornerLabels,
  lastName,
  sectorsData,
  storyDate,
  storyEvent,
  storyGap,
  storyNum,
  storyTime,
  timesRows,
  type DuelLine,
  type StoryTrace,
} from '../lib/stories'
import type { Corner, DriverResult, Lap, SessionMeta } from '../types/data'

// Imagens 1080 x 1920 para stories (desenhadas em tamanho real; a janela mostra reduzido e
// components/StoryShare.tsx transforma em PNG). Classes com prefixo st- para não herdar o CSS do site.

const SITE = 'apexview-peach.vercel.app'
const PURPLE = '#c084fc'
const TYRE: Record<string, string> = { SOFT: '#ff3b30', MEDIUM: '#ffd60a', HARD: '#f2f2f2', INTERMEDIATE: '#39b54a', WET: '#2f7bff' }
const LETTER: Record<string, string> = { SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTERMEDIATE: 'I', WET: 'W' }

const kickerOf = (meta: SessionMeta, extra?: string) =>
  [storyEvent(meta.eventName), SESSION_LABEL[meta.session] ?? meta.sessionName, extra].filter(Boolean).join(' · ')

function Frame({ meta, kicker, title, sub, small, children }: { meta: SessionMeta; kicker: string; title: ReactNode; sub?: ReactNode; small?: boolean; children: ReactNode }) {
  return (
    <div className="story" style={{ width: STORY_W, height: STORY_H }}>
      <div className="st-top">
        <div className="st-brand">
          <img src={logoIcon} alt="" />
          <b>
            apex<span>View</span>
          </b>
        </div>
        <div className="st-date">{storyDate(meta.sessionDate)}</div>
      </div>
      <div className="st-head">
        <div className="st-kicker">{kicker}</div>
        <h2 className={`st-title ${small ? 'small' : ''}`}>{title}</h2>
        {sub && <p className="st-sub">{sub}</p>}
      </div>
      {children}
      <div className="st-foot">
        <b>{SITE}</b>
        <span>{t('Dados: FastF1', 'Data: FastF1')}</span>
      </div>
    </div>
  )
}

/** Foto do piloto (some se o piloto não tiver foto). */
function Photo({ code, style }: { code: string; style: CSSProperties }) {
  return <img className="st-photo" src={driverPhotoUrl(code)} alt="" style={style} onError={(e) => (e.currentTarget.style.display = 'none')} />
}

const Dot = ({ color }: { color: string }) => <i className="st-dot" style={{ background: color }} />

function Tyre({ compound }: { compound: string | null }) {
  if (!compound) return null
  const c = TYRE[compound] ?? '#888'
  return (
    <i className="st-tyre" style={{ borderColor: c, color: c }}>
      {LETTER[compound] ?? '?'}
    </i>
  )
}

// ---------- 1 · Tempos / Classificação ----------

export function TimesStory({ meta, results, laps }: { meta: SessionMeta; results: DriverResult[]; laps: Lap[] }) {
  const quali = meta.session === 'Q' || meta.session === 'SQ'
  const rows = timesRows(quali ? 'quali' : 'practice', results, laps)
  const by = new Map(results.map((r) => [r.driver, r]))
  const p1 = rows[0]
  const p2 = rows[1]
  const n1 = p1 ? lastName(by.get(p1.driver), p1.driver) : ''
  return (
    <Frame
      meta={meta}
      kicker={kickerOf(meta)}
      title={
        quali ? (
          <>
            {t('Pole de', 'Pole for')}
            <br />
            {n1}
          </>
        ) : (
          <>
            {n1}
            <br />
            {t('o mais rápido', 'fastest')}
          </>
        )
      }
      sub={p1 && `${storyTime(p1.time)}${p2 ? ` · ${lastName(by.get(p2.driver), p2.driver)} ${storyGap(p2.gap)} s` : ''}`}
    >
      {p1 && <Photo code={p1.driver} style={{ right: -60, top: 200, height: 560 }} />}
      <div className="st-fade" style={{ top: 470, height: 260 }} />
      <div className="st-card st-tbl st-times" style={{ top: 660 }}>
        <div className="st-th">
          <span>Pos</span>
          <span>{t('Piloto', 'Driver')}</span>
          <span>{quali ? t('Tempo', 'Time') : t('Melhor volta', 'Best lap')}</span>
          <span>{t('Dif.', 'Gap')}</span>
          <span>{t('Pneu', 'Tyre')}</span>
          <span>{t('Voltas', 'Laps')}</span>
        </div>
        {rows.slice(0, 22).map((r, i) => (
          <div key={r.driver} className={`st-tr ${i < 2 ? `top${i + 1}` : ''}`}>
            <b className="st-pos">{r.pos}</b>
            <span className="st-drv">
              <i style={{ background: r.color }} />
              {r.driver}
            </span>
            <span className="st-num" style={i === 0 ? { color: PURPLE, fontWeight: 900 } : undefined}>
              {storyTime(r.time)}
            </span>
            <span className="st-num st-muted">{storyGap(r.gap)}</span>
            <span className="st-c">
              <Tyre compound={r.compound} />
            </span>
            <span className="st-num st-muted">{r.laps}</span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

// ---------- 2 · Duelo na melhor volta ----------

export function DuelStory({
  meta,
  results,
  a,
  b,
  colors,
  labels,
  lines,
}: {
  meta: SessionMeta
  results: DriverResult[]
  a: string
  b: string
  colors: [string, string]
  /** posição de cada um (P1, P2...) */
  labels: [string, string]
  lines: DuelLine[]
}) {
  const by = new Map(results.map((r) => [r.driver, r]))
  const [ca, cb] = colors
  const best = lines[0]
  const gap = best.a != null && best.b != null ? best.b - best.a : null
  const ahead = gap == null ? null : gap >= 0 ? a : b
  const show = (l: DuelLine, v: number | null) =>
    v == null ? '—' : l.kind === 'time' ? storyTime(v) : l.kind === 'sector' ? storyNum(v) : l.kind === 'speed' ? `${v} km/h` : String(v)
  return (
    <Frame
      meta={meta}
      kicker={kickerOf(meta)}
      title={
        <>
          {lastName(by.get(a), a)}
          <br />
          <span className="st-muted">×</span> {lastName(by.get(b), b)}
        </>
      }
      sub={t('Duelo na melhor volta', 'Best lap duel')}
    >
      <Photo code={a} style={{ left: -20, top: 560, height: 450 }} />
      <Photo code={b} style={{ right: -20, top: 560, height: 450 }} />
      <div className="st-fade" style={{ top: 720, height: 280 }} />
      {gap != null && (
        <div className="st-gap" style={{ top: 610 }}>
          <span>{t('diferença na melhor volta', 'gap on best lap')}</span>
          <b>
            {storyNum(Math.abs(gap))}
            <small> s</small>
          </b>
          <span>
            <Dot color={ahead === a ? ca : cb} />
            {ahead} {t('na frente', 'ahead')}
          </span>
        </div>
      )}
      <div className="st-card st-duel" style={{ top: 990 }}>
        <div className="st-dh">
          <b style={{ color: ca }}>
            {a} <small>{labels[0]}</small>
          </b>
          <span />
          <b style={{ color: cb, textAlign: 'right' }}>
            <small>{labels[1]}</small> {b}
          </b>
        </div>
        {lines.map((l) => (
          <div key={l.key} className="st-dl">
            <span className={l.win === 'a' ? 'win' : ''} style={l.win === 'a' ? { color: ca } : undefined}>
              {show(l, l.a)}
            </span>
            <em>{l.key}</em>
            <span className={l.win === 'b' ? 'win' : ''} style={{ textAlign: 'right', ...(l.win === 'b' ? { color: cb } : {}) }}>
              {show(l, l.b)}
            </span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

// ---------- 3 · Telemetria ----------

const W = 920
const L = 90
const R = 20

function Chart({
  trace,
  h,
  lo,
  hi,
  ticks,
  lines,
  corners,
  zero,
  fill,
  step,
  fmt,
}: {
  trace: StoryTrace
  h: number
  lo: number
  hi: number
  ticks: number[]
  lines: [number[], string, number][]
  corners?: Corner[]
  zero?: boolean
  fill?: [number[], string]
  step?: boolean
  fmt?: (v: number) => string
}) {
  const T = 16
  const B = 12
  const x = (d: number) => L + (d / (trace.length || 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (h - T - B)
  const path = (arr: number[]) =>
    arr.map((v, i) => (i === 0 ? `M${x(trace.d[0]).toFixed(1)},${y(v).toFixed(1)}` : step ? `H${x(trace.d[i]).toFixed(1)}V${y(v).toFixed(1)}` : `L${x(trace.d[i]).toFixed(1)},${y(v).toFixed(1)}`)).join('')
  return (
    <svg viewBox={`0 0 ${W} ${h}`} xmlns="http://www.w3.org/2000/svg">
      {corners &&
        cornerLabels(corners, x).map((c) => (
          <g key={c.label}>
            <line x1={c.x} x2={c.x} y1={T} y2={h - B} stroke="rgba(255,255,255,.14)" strokeWidth={2} strokeDasharray="6 8" />
            {c.show && (
              <text x={c.x} y={T - 2} textAnchor="middle" fontSize={22} fontWeight={700} fill="#8b8b97">
                {c.label}
              </text>
            )}
          </g>
        ))}
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={`rgba(255,255,255,${v === 0 && zero ? 0.3 : 0.07})`} strokeWidth={2} />
          <text x={L - 14} y={y(v) + 8} textAnchor="end" fontSize={24} fontWeight={700} fill="#6b6b76">
            {fmt ? fmt(v) : v}
          </text>
        </g>
      ))}
      {fill && <path d={`${path(fill[0])}L${x(trace.length)},${y(0)}L${x(0)},${y(0)}Z`} fill={fill[1]} opacity={0.16} />}
      {lines.map(([arr, c, w], i) => (
        <path key={i} d={path(arr)} fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round" />
      ))}
    </svg>
  )
}

function BrakeBands({ trace, rows }: { trace: StoryTrace; rows: [number[], string, string][] }) {
  const x = (d: number) => L + (d / (trace.length || 1)) * (W - L - R)
  const rowH = 34
  const h = rows.length * 50 - 4
  return (
    <svg viewBox={`0 0 ${W} ${h}`} xmlns="http://www.w3.org/2000/svg">
      {rows.map(([brake, color, label], r) => {
        const top = 6 + r * 50
        return (
          <g key={label}>
            <text x={L - 14} y={top + 26} textAnchor="end" fontSize={24} fontWeight={900} fill={color}>
              {label}
            </text>
            <rect x={L} y={top} width={W - L - R} height={rowH} rx={6} fill="rgba(255,255,255,.05)" />
            {brakeRuns(brake).map(([s, e]) => {
              const a = x(trace.d[s])
              const b = x(trace.d[e]) + 2
              return <rect key={s} x={a} y={top} width={Math.max(3, b - a)} height={rowH} rx={4} fill={color} />
            })}
          </g>
        )
      })}
    </svg>
  )
}

export function TelemetryStory({
  meta,
  results,
  trace,
  a,
  b,
  colors,
  lapA,
  lapB,
  corners,
}: {
  meta: SessionMeta
  results: DriverResult[]
  trace: StoryTrace
  a: string
  b: string | null
  colors: [string, string]
  lapA: { n: number | null; time: number | null }
  lapB: { n: number | null; time: number | null } | null
  corners: Corner[]
}) {
  const by = new Map(results.map((r) => [r.driver, r]))
  const [ca, cb] = colors
  const delta = trace.delta
  // diferença final: a dos tempos oficiais (a grade termina alguns metros antes do fim da volta)
  const end = lapB?.time != null && lapA.time != null ? Math.round((lapB.time - lapA.time) * 1000) / 1000 : (delta?.[delta.length - 1] ?? null)
  const faster = end == null || !b ? a : end >= 0 ? a : b
  const top = delta ? Math.max(0.3, Math.ceil(Math.max(...delta.map(Math.abs)) * 10) / 10) : 0.3
  const L_ = t('V', 'L')
  const title =
    b && end != null ? (
      <>
        {t(`Onde ${lastName(by.get(faster), faster)}`, `Where ${lastName(by.get(faster), faster)}`)}
        <br />
        {t('ganhou ', 'gained ')}
        <em style={{ color: faster === a ? ca : cb }}>{storyNum(Math.abs(end))} s</em>
      </>
    ) : (
      <>
        {t(`Volta de ${lastName(by.get(a), a)}`, `${lastName(by.get(a), a)}’s lap`)}
        <br />
        <em style={{ color: ca }}>{storyTime(lapA.time)}</em>
      </>
    )
  const sub = b && lapB ? `${a} ${L_}${lapA.n ?? '?'} × ${b} ${L_}${lapB.n ?? '?'}` : `${a} ${L_}${lapA.n ?? '?'}`
  const pair = <T,>(fa: T, fb: T | undefined): T[] => (b && fb !== undefined ? [fb, fa] : [fa])
  return (
    <Frame meta={meta} kicker={kickerOf(meta, t('Telemetria', 'Telemetry'))} title={title} sub={sub} small>
      <div className="st-card st-tel" style={{ top: 524 }}>
        <div className="st-lg">
          <span>
            <Dot color={ca} />
            <b>{a}</b> {storyTime(lapA.time)}
          </span>
          {b && lapB && (
            <span>
              <Dot color={cb} />
              <b>{b}</b> {storyTime(lapB.time)}
            </span>
          )}
        </div>
        {delta && b && (
          <>
            <div className="st-ch">
              {t('Diferença', 'Delta')} <small>{t(`acima de 0 = ${b} atrás`, `above 0 = ${b} behind`)}</small>
            </div>
            <Chart
              trace={trace}
              h={180}
              lo={-top}
              hi={top}
              ticks={[-top / 2, 0, top / 2]}
              lines={[[delta, cb, 5]]}
              zero
              fill={[delta, cb]}
              fmt={(v) => (v === 0 ? '0' : storyNum(v, 2).replace('-', '−'))}
            />
          </>
        )}
        <div className="st-ch">
          {t('Velocidade', 'Speed')} <small>{t('km/h · curvas numeradas', 'km/h · numbered corners')}</small>
        </div>
        <Chart
          trace={trace}
          h={b ? 360 : 520}
          lo={50}
          hi={340}
          ticks={[100, 200, 300]}
          lines={pair<[number[], string, number]>([trace.a.speed, ca, 5], trace.b ? [trace.b.speed, cb, 5] : undefined)}
          corners={corners}
        />
        <div className="st-ch">
          {t('Acelerador', 'Throttle')} <small>%</small>
        </div>
        <Chart
          trace={trace}
          h={140}
          lo={0}
          hi={100}
          ticks={[0, 100]}
          lines={pair<[number[], string, number]>([trace.a.throttle, ca, 4], trace.b ? [trace.b.throttle, cb, 4] : undefined)}
        />
        <div className="st-ch">
          {t('Freio', 'Brake')} <small>{t('trechos freando', 'braking zones')}</small>
        </div>
        <BrakeBands trace={trace} rows={[[trace.a.brake, ca, a], ...(b && trace.b ? [[trace.b.brake, cb, b] as [number[], string, string]] : [])]} />
        <div className="st-ch">{t('Marcha', 'Gear')}</div>
        <Chart
          trace={trace}
          h={150}
          lo={1}
          hi={8}
          ticks={[2, 4, 6, 8]}
          lines={pair<[number[], string, number]>([trace.a.gear, ca, 4], trace.b ? [trace.b.gear, cb, 4] : undefined)}
          step
        />
      </div>
    </Frame>
  )
}

// ---------- 4 · Melhores voltas e setores ----------

export function SectorsStory({ meta, results, laps }: { meta: SessionMeta; results: DriverResult[]; laps: Lap[] }) {
  const s = sectorsData(results, laps)
  const purple = (on: boolean) => (on ? { color: PURPLE, fontWeight: 900 } : undefined)
  return (
    <Frame
      meta={meta}
      kicker={kickerOf(meta)}
      title={
        <>
          {t('Melhores voltas', 'Best laps')}
          <br />
          {t('e setores', 'and sectors')}
        </>
      }
      sub={s.ideal != null ? t(`Volta ideal da sessão: ${storyTime(s.ideal)}`, `Session ideal lap: ${storyTime(s.ideal)}`) : undefined}
    >
      <div className="st-card st-tbl st-sectors" style={{ top: 640 }}>
        <div className="st-card-h">
          {t('Melhor de cada piloto', 'Each driver’s best')}
          <small>
            <Dot color={PURPLE} />
            {t('melhor da sessão', 'session best')}
          </small>
        </div>
        <div className="st-th">
          <span>Pos</span>
          <span>{t('Piloto', 'Driver')}</span>
          <span>{t('Melhor', 'Best')}</span>
          <span>S1</span>
          <span>S2</span>
          <span>S3</span>
          <span>{t('Ideal', 'Ideal')}</span>
        </div>
        {s.rows.slice(0, 22).map((r) => (
          <div key={r.driver} className="st-tr">
            <b className="st-pos">{r.pos}</b>
            <span className="st-drv">
              <i style={{ background: r.color }} />
              {r.driver}
            </span>
            <span className="st-num" style={purple(r.best === s.fastest)}>
              {storyTime(r.best)}
            </span>
            {r.sectors.map((v, i) => (
              <span key={i} className="st-num" style={purple(v != null && v === s.sessionBest[i])}>
                {v == null ? '—' : storyNum(v)}
              </span>
            ))}
            <span className="st-num st-muted">{storyTime(r.ideal)}</span>
          </div>
        ))}
      </div>
    </Frame>
  )
}
